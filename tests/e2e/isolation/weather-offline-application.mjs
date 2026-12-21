import { createHash } from 'node:crypto';
import { win32 } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { generateRuntimePins, runtimeManifestBytes } from '../../../scripts/native/collect-backend-runtime.mjs';
import { attemptCudaPayloadCatalog, attemptPayloadCatalog, payloadCatalog } from './weather-payload-catalog.mjs';
import { composeWorkerProof } from './worker-proof-entry.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const invalid = () => Error('Invalid offline application comparison.');
function check(value) { if (!value) throw invalid(); }

function fields(object, names) {
  check(object && typeof object === 'object' && !Array.isArray(object));
  const keys = names.split(' ');
  check(Reflect.ownKeys(object).length === keys.length);
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(object, key);
    check(field?.enumerable && Object.hasOwn(field, 'value'));
  }
}

function digest(bytes, expected, maximum = 2 ** 21) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= maximum && hash(bytes) === expected);
}

function match(bytes, pin, maximum) {
  digest(bytes, pin.sha256, maximum);
  check(bytes.length === pin.bytes);
}

function decode(bytes, pretty = false) {
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const object = JSON.parse(raw);
  check(JSON.stringify(object) === (pretty ? raw.replace(/[ \n\r\t]/g, '') : raw));
  return object;
}

function table(name, rows) {
  return 'inline constexpr PackagePin ' + name + '[] = {\n' +
    rows.map(row => '    {L"' + row.path + '","' + row.sha256 + '",' + row.bytes + 'ULL},\n').join('') + '};\n';
}

function launcherHeader(files, sdk) {
  const cudaRows = files.filter(row => row.path.startsWith('native/model-cuda/bin/') && row.path.endsWith('.dll'));
  return Buffer.from('#pragma once\nnamespace desktop_launcher {\n' + table('packagePins', files) +
    table('ordinarySdkPins', sdk.files) + table('cudaLibraryPins', cudaRows) + '}');
}

// Check the private compiler report against the independently selected build
// and tool roots. Never resolve a path from the report or export a local path.
function directory(path) {
  check(typeof path === 'string' && /^[a-z]:\\/i.test(path) && win32.normalize(path) === path &&
    path.slice(3).split('\\').every(part => part && !/[. ]$|[<>:"|?*\x00-\x1f]/.test(part)));
  return path.toLowerCase();
}

function checkIncludes(bytes, reference, tools, sources) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 2 ** 21);
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const report = JSON.parse(raw);
  // MSVC 1.2 writes pretty JSON. Round-trip to exclude duplicate keys
  // without deleting spaces inside legitimate Windows paths.
  check(JSON.stringify(report, null, 4) === raw.replaceAll('\r\n', '\n'));
  fields(report, 'Version Data');
  const data = report.Data;
  fields(data, 'Source ProvidedModule Includes ImportedModules ImportedHeaderUnits');
  check(report.Version === '1.2' && data.ProvidedModule === '' &&
    isDeepStrictEqual(data.ImportedModules, []) && isDeepStrictEqual(data.ImportedHeaderUnits, []) &&
    Array.isArray(data.Includes) && data.Includes.length <= 8192);

  const root = directory(reference.root);
  const build = win32.basename(reference.root);
  const vc = directory(reference.compilerInclude);
  const sdk = directory(reference.sdkInclude);
  check(/^desktop-app-[a-f0-9]{32}$/.test(build) &&
    vc.endsWith('\\msvc\\' + tools.compilerVersion + '\\include') && sdk.endsWith('\\include\\' + tools.sdkVersion));
  const system = [vc, ...['ucrt', 'um', 'shared'].map(name => sdk + '\\' + name)];
  const main = 'apps/desktop/native/desktop-launcher.cpp';
  const base = root + '\\work\\source\\';
  check(typeof data.Source === 'string' && data.Source.toLowerCase() === base + main.replaceAll('/', '\\'));
  const generated = ['desktop-launcher-pins.h', 'backend-runtime-pins.h'];
  const pending = new Set(generated.map(name => root + '\\include\\' + name));
  const native = sources.filter(name => /\.(cpp|h)$/.test(name));
  check(native.includes(main) && native.length > 1);
  for (const name of native) {
    if (name === main) continue;
    const path = base + name.toLowerCase().replaceAll('/', '\\');
    check(name.endsWith('.h') && !pending.has(path) && !generated.includes(win32.basename(path)));
    pending.add(path);
  }
  for (const include of data.Includes) {
    check(typeof include === 'string');
    const path = include.toLowerCase();
    if (pending.delete(path)) continue;
    check(!generated.includes(win32.basename(path)) && system.some(parent => {
      if (!path.startsWith(parent + '\\')) return false;
      return path.slice(parent.length + 1).split('\\').every(name => /^[a-z0-9_][a-z0-9_.-]*$/.test(name) && !name.endsWith('.'));
    }));
  }
  check(pending.size === 0);
  return build;
}

// The declaring source digest comes from the approved list, not the report.
// A successful comparison is not proof of process execution or authorization.
export function attemptCompilerInputs(payload, tools, reference, inputs) {
  try {
    fields(reference, 'root compilerInclude sdkInclude source');
    fields(inputs, 'sources header backendManifest backendHeader dependencies');
    attemptPayloadCatalog(payload, tools);
    const app = decode(payload.build.bytes, true);
    check(Buffer.isBuffer(inputs.sources) && inputs.sources.length <= 65536);
    const source = decode(inputs.sources, true);
    fields(source, 'approvalSha256 files');
    const names = Object.keys(source.files);
    check(names.length <= 512 && isDeepStrictEqual(names, [...names].sort()));
    const lines = names.map(name => {
      check(name.split('/').every(part => /^[a-zA-Z0-9_@-][a-zA-Z0-9_@.-]*$/.test(part) && !part.endsWith('.')) &&
        typeof source.files[name] === 'string' && /^[a-f0-9]{64}$/.test(source.files[name]));
      return source.files[name] + '  ' + name + '\n';
    });
    check(hash(lines.join('')) === reference.source && source.approvalSha256 === reference.source &&
      app.sourceApprovalSha256 === reference.source);
    const build = checkIncludes(inputs.dependencies, reference, tools, names);
    const { files } = decode(payload.pins.bytes, true);
    check(Buffer.isBuffer(inputs.header) && inputs.header.equals(launcherHeader(files, decode(payload.sdk.bytes, true))));
    const prefix = 'native/backend/package/';
    const backend = new Map(files.filter(f => f.path.startsWith(prefix)).map(f => [f.path.slice(prefix.length), f]));
    match(inputs.backendManifest, backend.get('runtime-manifest.json'), 65536);
    const manifest = decode(inputs.backendManifest, true);
    check(inputs.backendManifest.equals(runtimeManifestBytes(manifest)) && backend.size === manifest.files.length + 1);
    for (const file of manifest.files) {
      const row = backend.get(file.path);
      check(row.bytes === file.bytes && row.sha256 === file.sha256);
    }
    check(Buffer.isBuffer(inputs.backendHeader) && inputs.backendHeader.equals(Buffer.from(generateRuntimePins(manifest))));
    return { build, launcherHeaderSha256: hash(inputs.header), backendHeaderSha256: hash(inputs.backendHeader),
      dependenciesSha256: hash(inputs.dependencies) };
  } catch {
    throw invalid();
  }
}

function checkedSources(build) {
  const files = build.sourceFiles;
  check(Array.isArray(files) && files.length > 0);
  const names = new Set();
  for (const row of files) {
    fields(row, 'path bytes sha256');
    check(typeof row.path === 'string' && row.path.length > 0 && !names.has(row.path.toLowerCase()) &&
      Number.isSafeInteger(row.bytes) && row.bytes > 0 && typeof row.sha256 === 'string' && /^[a-f0-9]{64}$/.test(row.sha256));
    names.add(row.path.toLowerCase());
  }
  return files;
}

function compareLauncher(data, app, files, sdk) {
  match(data.launcher, app.launcher);
  digest(data.source, app.sourceManifestSha256, 65536);
  const source = decode(data.source);
  fields(source, 'schema scope file sourceFiles sdk compiler bytes sha256');
  check(source.schema === 1 && source.scope === 'compile-only' && source.file === app.launcher.file &&
    source.bytes === app.launcher.bytes && source.sha256 === app.launcher.sha256);
  const headers = checkedSources(source).filter(row => row.path.endsWith('/desktop-launcher-pins.h'));
  check(headers.length === 1);
  match(data.header, headers[0]);
  check(data.header.equals(launcherHeader(files, sdk)));
}

// The approved catalog pins the bytes of each library. Require the exact names
// and revision used by the desktop collector, including both runtime images.
const images = ['model-broker.exe', 'model-worker.exe'];
const libraries = ['cublas64_12.dll', 'cublasLt64_12.dll', 'cudart64_12.dll', 'ggml-base.dll',
  'ggml-cpu-x64.dll', 'ggml-cuda.dll', 'ggml.dll', 'libomp.dll', 'llama.dll', 'msvcp140.dll',
  'vcruntime140.dll', 'vcruntime140_1.dll'];

function compareModel(bytes, prefix, id, approval, profile, pins) {
  const manifest = pins.get(prefix + 'runtime.json');
  match(bytes, manifest, 65536);
  check(approval.manifestSha256 === manifest.sha256);
  const runtime = decode(bytes, true);
  fields(runtime, 'schema id revision model files');
  check(runtime.schema === 1 && runtime.id === id && isDeepStrictEqual(runtime.model, profile) &&
    runtime.revision === 'cd959bae99ff4bed22bef2604f45241c09bbb8c8');
  const bin = prefix + 'bin/';
  const rows = [...pins.values()].filter(row => row.path.startsWith(bin));
  const resources = prefix === 'native/model/' ? images : [...images, ...libraries];
  fields(runtime.files, resources.join(' '));
  check(rows.length === resources.length);
  for (const { path, sha256, bytes } of rows) {
    check(isDeepStrictEqual(runtime.files[path.slice(bin.length)], { bytes, sha256 }));
  }
}

function compareApproval(data, model, pins) {
  match(data.approval, pins.get('desktop-app-approval.json'), 16384);
  const approved = decode(data.approval);
  fields(approved, 'schema cpu cuda backend mcp weather');
  fields(approved.cpu, 'manifestSha256 profile');
  fields(approved.cuda, 'manifestSha256');
  fields(approved.weather, 'bytes sha256');
  fields(approved.backend, 'descriptorSha256');
  fields(approved.mcp, 'compiled descriptorSha256 recoveryApproval');
  fields(approved.mcp.recoveryApproval, 'descriptorSha256 protocol');
  const profile = approved.cpu.profile;
  fields(profile, 'bytes sha256 templateSha256');
  check(typeof profile.templateSha256 === 'string' && /^[a-f0-9]{64}$/.test(profile.templateSha256));
  check(approved.schema === 3 && model.sha256 === profile.sha256 && model.bytes === profile.bytes);
  compareModel(data.cpu, 'native/model/', 'tahtiapuri-native-cpu-static-v1', approved.cpu, profile, pins);
  compareModel(data.cuda, 'native/model-cuda/', 'tahtiapuri-native-cuda-v1', approved.cuda, profile, pins);
  const shared = 'node_modules/@tahtiapuri/validation/dist/assistant.js';
  const main = pins.get(shared), backendCopy = pins.get('native/backend/package/' + shared);
  check(main.bytes === backendCopy.bytes && main.sha256 === backendCopy.sha256);
  const { backend, mcp } = approved;
  check(backend.descriptorSha256 === pins.get('native/backend/runtime-descriptor.json').sha256 &&
    mcp.descriptorSha256 === pins.get('native/mcp/runtime-descriptor.json').sha256 &&
    mcp.recoveryApproval.descriptorSha256 === mcp.descriptorSha256 && mcp.recoveryApproval.protocol === 'THREC001');
  fields(mcp.compiled, 'native-launch-worker.js native-launch-worker-core.js native-launch-worker-config.js ' +
    'native-launch-gate.js native-recovery-grant.js native-directory-grant.js');
  for (const [file, pin] of Object.entries(mcp.compiled)) {
    const { bytes, sha256 } = pins.get('apps/desktop/dist/main/' + file);
    check(bytes <= 128 * 1024 && isDeepStrictEqual(pin, { bytes, sha256 }));
  }
  match(data.worker, approved.weather, 512 * 1024);
  match(data.worker, pins.get('native/weather/desktop-fmi-worker.exe'));
  return profile.templateSha256;
}

const entries = [['backend', 'backend/dist/runtime/stdio-backend.js'], ['mcp', 'mcp-worker.mjs']];
const proofId = 'tahtiapuri-offline-selected-route-package-v1';
const originalId = 'tahtiapuri-original-workers-comparison-v1';

function compareEntries(data, trusted, pins, proof) {
  match(data.entry, pins.get('electron-main.mjs'));
  check(hash(data.entry) === trusted.entry && hash(data.approval) === trusted.approval &&
    hash(data.worker) === trusted.weather);
  for (const [role, path] of entries) {
    const entry = data[role];
    digest(entry, trusted[role]);
    const target = pins.get('native/' + role + '/package/' + path);
    if (proof) {
      const combined = data[role + 'Combined'];
      match(combined, target);
      check(composeWorkerProof(role, entry, trusted.proofRoot).equals(combined));
    } else {
      match(entry, target);
    }
  }
}

// The compile-only desktop manifest has no launcher source manifest. Check
// both delivery modes against independent pins without granting a launch.
export function attemptApplication(data, trusted, tools) {
  try {
    fields(trusted, 'catalog cudaCatalog manifest source payload pins template entry approval weather backend mcp');
    fields(data, 'payload launcher header entry approval worker cpu cuda backend mcp');
    const catalog = attemptPayloadCatalog(data.payload, tools);
    const cudaCatalog = attemptCudaPayloadCatalog(data.payload, tools);
    check(catalog.sha256 === trusted.catalog && cudaCatalog.sha256 === trusted.cudaCatalog);
    const app = decode(data.payload.build.bytes, true);
    check(data.payload.build.sha256 === trusted.manifest && app.sourceApprovalSha256 === trusted.source &&
      app.appPayloadSha256 === trusted.payload && app.package.sha256 === trusted.pins);
    const { files } = decode(data.payload.pins.bytes, true);
    const pins = new Map(files.map(file => [file.path, file]));
    match(data.launcher, app.launcher);
    check(Buffer.isBuffer(data.header) && data.header.equals(launcherHeader(files, decode(data.payload.sdk.bytes, true))));
    check(compareApproval(data, app.model, pins) === trusted.template);
    compareEntries(data, trusted, pins, false);
    return { scope: 'attempt-application-comparison', catalog, cudaCatalog,
      buildManifestSha256: data.payload.build.sha256, launcherSha256: app.launcher.sha256,
      sourceApprovalSha256: app.sourceApprovalSha256, appPayloadSha256: app.appPayloadSha256,
      packagePinsSha256: app.package.sha256, weatherPin: { bytes: data.worker.length, sha256: trusted.weather } };
  } catch {
    throw invalid();
  }
}

// Keep the choice of evidence with the caller. Never select a weaker check from
// a field in a package being inspected.
function compareApplication(data, trusted, id) {
  try {
    const proof = id === proofId;
    fields(trusted, 'catalog source base entry approval weather backend mcp' + (proof ? ' proofRoot' : ' pins'));
    fields(data, 'payload launcher source header entry approval worker cpu cuda backend mcp' +
      (proof ? ' backendCombined mcpCombined' : ''));
    const catalog = payloadCatalog(data.payload);
    check(catalog.sha256 === trusted.catalog);
    const app = decode(data.payload.build.bytes, true);
    check(app.id === id && app.sourceManifestSha256 === trusted.source && app.baseManifestSha256 === trusted.base);
    if (!proof) check(app.packagePinsSha256 === trusted.pins);
    const { files } = decode(data.payload.pins.bytes, true);
    const pins = new Map(files.map(file => [file.path, file]));
    compareLauncher(data, app, files, decode(data.payload.sdk.bytes, true));
    compareApproval(data, app.model, pins);
    compareEntries(data, trusted, pins, proof);
    return { scope: proof ? 'offline-comparison' : 'original-workers-comparison',
      catalog, buildManifestSha256: data.payload.build.sha256,
      launcherSha256: app.launcher.sha256, sourceManifestSha256: app.sourceManifestSha256,
      packagePinsSha256: app.packagePinsSha256, weatherPin: { bytes: data.worker.length, sha256: trusted.weather } };
  } catch {
    throw invalid();
  }
}

export function offlineApplication(data, trusted) {
  return compareApplication(data, trusted, proofId);
}

// Read-only comparison. The input pins must come from the independently
// verified worker trees, before compiling a new launcher. No execution grant.
export function originalWorkerApplication(data, trusted) {
  return compareApplication(data, trusted, originalId);
}

// Compare only bytes supplied by the build owner. Never open a path from a
// manifest or turn this result into a receipt, a network grant or a launch.
function compareNative(source, manifestPin, file, image, inputs, toolchain) {
  digest(source, manifestPin, 65536);
  const build = decode(source);
  fields(build, 'schema scope file sourceFiles sdk compiler bytes sha256');
  check(build.schema === 1 && build.scope === 'compile-only' && build.file === file &&
    build.sdk === toolchain.sdk && build.compiler === toolchain.compiler);
  match(image, build, 524288);
  const files = checkedSources(build);
  for (const [name, bytes] of Object.entries(inputs)) {
    const rows = files.filter(row => row.path.endsWith('/' + name));
    check(rows.length === 1);
    match(bytes, rows[0], 65536);
  }
}

function embedded(image, sha256) {
  check(image.indexOf(sha256) >= 0 && image.indexOf(sha256) === image.lastIndexOf(sha256));
}

// Supply the selected interface and the fixed request separately from the
// three reviewed build manifests. A broker uses the worker pin at runtime.
export function originalWeatherInputs(app, data, trusted) {
  try {
    fields(data, 'workerSource brokerSource broker workerHeader route request');
    fields(trusted, 'workerSource brokerSource broker route request');
    const result = originalWorkerApplication(app.data, app.trusted);
    const { worker, launcher } = app.data;
    const toolchain = decode(app.data.source);
    const route = 'weather-field-interface.h';
    digest(data.route, trusted.route, 65536);
    digest(data.request, trusted.request, 65536);
    digest(data.broker, trusted.broker, 524288);
    compareNative(data.workerSource, trusted.workerSource, 'desktop-fmi-worker.exe', worker,
      { [route]: data.route, 'weather-request.h': data.request }, toolchain);
    compareNative(data.brokerSource, trusted.brokerSource, 'weather-role-broker.exe', data.broker,
      { [route]: data.route, 'weather-field-worker-pin.h': data.workerHeader }, toolchain);
    const images = { worker: result.weatherPin.sha256, broker: trusted.broker, desktop: result.launcherSha256 };
    check(new Set(Object.values(images)).size === 3);
    check(data.workerHeader.equals(Buffer.from('#pragma once\nnamespace live_pins {\n' +
      imagePin('worker', worker, images.worker) + '}\n')));
    for (const image of [data.broker, launcher]) embedded(image, images.worker);
    return { scope: 'original-weather-comparison', ...images, payload: result.catalog.sha256 };
  } catch {
    throw invalid();
  }
}

function imagePin(role, bytes, sha256) {
  return 'inline constexpr UINT64 ' + role + 'Bytes = ' + bytes.length + ';\n' +
    'inline constexpr char ' + role + 'Sha[] = "' + sha256 + '";\n';
}

// This comparison uses a synthetic attempt only. It cannot authorize or
// start a helper. Recheck the application itself, never a caller's summary.
export function originalPeerComparison(app, weather, data, trusted) {
  try {
    fields(data, 'source header peer');
    fields(trusted, 'source peer attempt');
    const base = originalWeatherInputs(app, weather.data, weather.trusted);
    check(typeof trusted.attempt === 'string' && /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/.test(trusted.attempt));
    digest(data.peer, trusted.peer, 524288);
    compareNative(data.source, trusted.source, 'account-field.exe', data.peer,
      { 'weather-field-interface.h': weather.data.route, 'weather-field-peer-pins.h': data.header },
      decode(app.data.source));
    const images = { worker: app.data.worker, broker: weather.data.broker, desktop: app.data.launcher };
    let expected = '#pragma once\nnamespace peer_pins {\ninline constexpr weather_field::AccountKeys::Lease lease{' +
      Buffer.from(trusted.attempt, 'hex').join(',') + '};\n';
    for (const [name, image] of Object.entries(images)) {
      check(base[name] !== trusted.peer);
      embedded(data.peer, base[name]);
      expected += imagePin(name, image, base[name]);
    }
    check(data.header.equals(Buffer.from(expected + '}\n')));
    return { ...base, scope: 'original-peer-comparison', peer: trusted.peer };
  } catch {
    throw invalid();
  }
}
