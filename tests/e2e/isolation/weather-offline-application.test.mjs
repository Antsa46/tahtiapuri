import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { generateRuntimePins, NODE, RUNTIME_PATHS, runtimeManifestBytes } from '../../../scripts/native/collect-backend-runtime.mjs';
import { composeWorkerProof } from './worker-proof-entry.mjs';
import { attemptCudaPayloadCatalog, attemptPayloadCatalog, payloadCatalog } from './weather-payload-catalog.mjs';
import { attemptApplication, attemptCompilerInputs, offlineApplication, originalWorkerApplication, originalPeerComparison } from './weather-offline-application.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const pin = bytes => ({ bytes: bytes.length, sha256: hash(bytes) });
const input = bytes => ({ bytes, sha256: hash(bytes) });
const file = (path, body = Buffer.from(path)) => ({ path, ...pin(body) });
const expected = /^Error: Invalid offline application comparison\.$/;

// Recreate the outer hashes even when an inner relationship is deliberately wrong.
function fixture(edit = () => {}, originals = false) {
  const proofRoot = hash('proof');
  const libraries = ['cublas64_12.dll', 'cublasLt64_12.dll', 'cudart64_12.dll', 'ggml-base.dll',
    'ggml-cpu-x64.dll', 'ggml-cuda.dll', 'ggml.dll', 'libomp.dll', 'llama.dll', 'msvcp140.dll',
    'vcruntime140.dll', 'vcruntime140_1.dll'];
  const data = Object.fromEntries(['entry', 'launcher', 'worker', 'backend', 'mcp'].map(k => [k, Buffer.from(k)]));
  const files = [file('electron-main.mjs', data.entry), file('native/weather/desktop-fmi-worker.exe', data.worker)];
  const shared = 'node_modules/@tahtiapuri/validation/dist/assistant.js';
  files.push(file(shared), file('native/backend/package/' + shared, Buffer.from(shared)));
  for (const [role, entry] of [['backend', 'backend/dist/runtime/stdio-backend.js'], ['mcp', 'mcp-worker.mjs']]) {
    const bytes = originals ? data[role] : composeWorkerProof(role, data[role], proofRoot);
    if (!originals) data[role + 'Combined'] = bytes;
    files.push(file('native/' + role + '/package/' + entry, bytes));
  }
  const profile = { ...pin(Buffer.from('model')), templateSha256: hash('template') };
  const approval = { schema: 3, weather: pin(data.worker) };
  for (const role of ['backend', 'mcp']) {
    const descriptor = file('native/' + role + '/runtime-descriptor.json');
    files.push(descriptor);
    approval[role] = { descriptorSha256: descriptor.sha256 };
  }
  const compiled = {};
  for (const name of ['launch-worker', 'launch-worker-core', 'launch-worker-config',
    'launch-gate', 'recovery-grant', 'directory-grant']) {
    const key = 'native-' + name + '.js';
    const row = file('apps/desktop/dist/main/' + key);
    compiled[key] = { bytes: row.bytes, sha256: row.sha256 };
    files.push(row);
  }
  approval.mcp.compiled = compiled;
  approval.mcp.recoveryApproval = { descriptorSha256: approval.mcp.descriptorSha256, protocol: 'THREC001' };
  const model = file('model/mock.gguf', Buffer.from('model'));
  for (const [role, prefix, id] of [['cpu', 'native/model/', 'tahtiapuri-native-cpu-static-v1'],
    ['cuda', 'native/model-cuda/', 'tahtiapuri-native-cuda-v1']]) {
    const runtime = { schema: 1, id, revision: 'cd959bae99ff4bed22bef2604f45241c09bbb8c8', model: profile, files: {} };
    for (const name of ['model-worker.exe', 'model-broker.exe', ...(role === 'cuda' ? libraries : [])]) {
      const row = file(prefix + 'bin/' + name);
      files.push(row);
      runtime.files[name] = { bytes: row.bytes, sha256: row.sha256 };
    }
    edit(role, runtime);
    data[role] = json(runtime);
    files.push(file(prefix + 'runtime.json', data[role]));
    approval[role] = { manifestSha256: hash(data[role]) };
  }
  approval.cpu.profile = profile;
  edit('approval', approval);
  data.approval = json(approval);
  files.push(file('desktop-app-approval.json', data.approval));
  edit('files', files, data);
  const sdk = { schema: 1, files: [file('sdk.bin')], profile: 'ordinary-cpu-cuda-win-x64',
    cpuManifestSha256: hash('cpu'), supplementManifestSha256: hash('cuda') };
  const lines = ['#pragma once', 'namespace desktop_launcher {'];
  for (const [key, values] of [['packagePins', files], ['ordinarySdkPins', sdk.files],
    ['cudaLibraryPins', files.filter(row => row.path.endsWith('.dll'))]]) {
    lines.push('inline constexpr PackagePin ' + key + '[] = {');
    for (const row of values) lines.push('    {L"' + row.path + '","' + row.sha256 + '",' + row.bytes + 'ULL},');
    lines.push('};');
  }
  edit('header', lines);
  data.header = Buffer.from([...lines, '}'].join('\n'));
  const source = { schema: 1, file: 'desktop-launcher.exe', scope: 'compile-only', compiler: 'test', sdk: 'test',
    sourceFiles: [file('build/desktop-launcher-pins.h', data.header)], ...pin(data.launcher) };
  edit('source', source);
  data.source = json(source);
  const pins = input(json({ schema: 1, files }));
  const id = originals ? 'tahtiapuri-original-workers-comparison-v1' : 'tahtiapuri-offline-selected-route-package-v1';
  const app = { schema: 1, id, model,
    launcher: { file: source.file, build: 'launcher-' + '1'.repeat(32), ...pin(data.launcher) },
    compileExitCode: 0, sourceManifestSha256: hash(data.source), baseManifestSha256: hash('base'),
    packagePinsSha256: pins.sha256 };
  edit('app', app);
  data.payload = { build: input(json(app)), pins, sdk: input(json(sdk)) };
  const trusted = { catalog: payloadCatalog(data.payload).sha256, base: hash('base'), source: hash(data.source),
    entry: hash(data.entry), approval: hash(data.approval), weather: hash(data.worker),
    ...(originals ? { pins: pins.sha256 } : { proofRoot }),
    backend: hash(data.backend), mcp: hash(data.mcp) };
  return { data, trusted };
}

function attemptFixture(edit) {
  const { data, trusted } = fixture(edit, true);
  const { model } = JSON.parse(data.payload.build.bytes);
  const tools = { compilerVersion: '12.3.45678', sdkVersion: '10.1.23456.7',
    compilerSha256: hash('compiler'), linkerSha256: hash('linker') };
  delete data.source;
  delete trusted.base;
  const build = { schema: 1, id: 'tahtiapuri-desktop-launcher-app-attempt-forecast-v1', scope: 'compile-only',
    sourceApprovalSha256: hash('source'), appPayloadSha256: hash('payload'),
    compiler: { sha256: tools.compilerSha256, version: tools.compilerVersion },
    linker: { sha256: tools.linkerSha256 }, sdk: tools.sdkVersion, compileExitCode: 0,
    launcher: { path: 'desktop-launcher.exe', ...pin(data.launcher) },
    package: { path: 'package', manifest: 'package-pins.json', sha256: data.payload.pins.sha256 },
    data: 'data', ordinaryCuda: { path: 'ordinary-sdk', manifestSha256: data.payload.sdk.sha256 }, model };
  data.payload.build = input(json(build));
  Object.assign(trusted, { source: hash('source'), payload: hash('payload'), template: hash('template'),
    manifest: data.payload.build.sha256, catalog: attemptPayloadCatalog(data.payload, tools).sha256,
    cudaCatalog: attemptCudaPayloadCatalog(data.payload, tools).sha256 });
  return { data, trusted, tools };
}

function compilerFixture() {
  const root = 'X:\\test builds\\desktop-app-' + '7'.repeat(32);
  const compilerInclude = 'X:\\Compiler\\MSVC\\12.3.45678\\include';
  const sdkInclude = 'X:\\SDK\\Include\\10.1.23456.7';
  const main = 'apps/desktop/native/desktop-launcher.cpp';
  const files = { [main]: hash('cpp'), 'packages/native/common.h': hash('common') };
  const source = hash(Object.entries(files).map(([k, v]) => v + '  ' + k + '\n').join(''));
  const manifest = { schema: 1, protocol: 2, node: NODE, files: RUNTIME_PATHS.map(path => ({
    path, sha256: path === 'node.exe' ? NODE.executableSha256 : hash(path), bytes: 1 })) };
  const backendManifest = runtimeManifestBytes(manifest);
  const prefix = 'native/backend/package/';
  const { data, tools } = attemptFixture((role, list) => {
    if (role !== 'files') return;
    const rows = list.filter(f => !f.path.startsWith(prefix));
    list.splice(0, list.length, ...rows, ...manifest.files.map(f => ({ ...f, path: prefix + f.path })),
      file(prefix + 'runtime-manifest.json', backendManifest));
  });
  const payload = data.payload;
  const app = JSON.parse(payload.build.bytes);
  payload.build = input(json({ ...app, sourceApprovalSha256: source }));
  const report = { Version: '1.2', Data: {
    Source: root + '\\work\\source\\' + main.replaceAll('/', '\\'), ProvidedModule: '',
    Includes: [root + '\\work\\source\\packages\\native\\common.h', root + '\\include\\desktop-launcher-pins.h',
      root + '\\include\\backend-runtime-pins.h', compilerInclude + '\\vector', sdkInclude + '\\um\\Windows.h',
      compilerInclude + '\\vector'], ImportedModules: [], ImportedHeaderUnits: [] } };
  const inputs = { sources: json({ approvalSha256: source, files }), header: data.header, backendManifest,
    backendHeader: Buffer.from(generateRuntimePins(manifest)), dependencies: Buffer.from(JSON.stringify(report, null, 4)) };
  return { payload, tools, reference: { root, compilerInclude, sdkInclude, source }, inputs, report };
}

test('compiler readback matches both headers and all native inputs without exposing local paths', () => {
  const { payload, tools, reference, inputs, report } = compilerFixture();
  const expected = { build: 'desktop-app-' + '7'.repeat(32), launcherHeaderSha256: hash(inputs.header),
    backendHeaderSha256: hash(inputs.backendHeader), dependenciesSha256: hash(inputs.dependencies) };
  assert.deepEqual(attemptCompilerInputs(payload, tools, reference, inputs), expected);
  report.Data.Includes = report.Data.Includes.map(x => x.toLowerCase());
  const dependencies = Buffer.from(JSON.stringify(report, null, 4).replaceAll('\n', '\r\n'));
  assert.deepEqual(attemptCompilerInputs(payload, tools, reference, { ...inputs, dependencies }),
    { ...expected, dependenciesSha256: hash(dependencies) });
});

test('compiler readback rejects a mixed build, another source, missing or ambiguous dependencies', () => {
  const { payload, tools, reference, inputs, report } = compilerFixture();
  const reject = (patch, ref = reference) =>
    assert.throws(() => attemptCompilerInputs(payload, tools, ref, { ...inputs, ...patch }), expected);
  for (const key of Object.keys(inputs)) reject({ [key]: inputs[key].subarray(1) });
  for (const key of Object.keys(reference)) reject({}, { ...reference, [key]: reference[key] + 'x' });
  for (const edit of [
    d => { d.Source += '.other'; }, d => d.Includes.shift(), d => d.Includes.splice(2, 1),
    d => d.Includes.push(d.Includes[1].toUpperCase()), d => d.Includes.push(d.Includes[0]),
    d => d.Includes.push(reference.compilerInclude + '\\desktop-launcher-pins.h'),
    d => d.Includes.push(reference.sdkInclude + '\\um\\..\\other.h'),
    d => d.Includes.push(reference.sdkInclude + '\\um2\\other.h'), d => d.Includes.push('other.h'),
    d => d.Includes.push(reference.root + '\\extra.h'), d => d.ImportedModules.push('unknown'),
    d => { d.ProvidedModule = 'unlisted'; }, d => { d.extra = true; },
  ]) {
    const changed = structuredClone(report);
    edit(changed.Data);
    reject({ dependencies: Buffer.from(JSON.stringify(changed, null, 4)) });
  }
  reject({ dependencies: Buffer.from(inputs.dependencies.toString().replace('"Data":', '"Data": {}, "Data":')) });
  const sources = JSON.parse(inputs.sources);
  sources.files['packages/native/common.h'] = hash('another');
  reject({ sources: json(sources) });
});

test('compile-only comparison binds both delivery modes and cannot substitute for either worker proof', () => {
  const { data, trusted, tools } = attemptFixture();
  const result = attemptApplication(data, trusted, tools);
  assert.equal(result.scope, 'attempt-application-comparison');
  assert.equal(result.catalog.sha256, trusted.catalog);
  assert.equal(result.cudaCatalog.sha256, trusted.cudaCatalog);
  assert.notEqual(trusted.catalog, trusted.cudaCatalog);
  assert.throws(() => offlineApplication(data, trusted), expected);
  assert.throws(() => originalWorkerApplication(data, trusted), expected);
  for (const originals of [false, true]) {
    const other = fixture(undefined, originals);
    assert.throws(() => attemptApplication({ ...data, payload: other.data.payload }, trusted, tools), expected);
  }
});

test('compile-only comparison rejects every replaced reference and component', () => {
  const { data, trusted, tools } = attemptFixture();
  for (const key of Object.keys(trusted)) {
    assert.throws(() => attemptApplication(data, { ...trusted, [key]: hash('other') }, tools), expected, key);
  }
  for (const key of Object.keys(data).filter(key => key !== 'payload')) {
    assert.throws(() => attemptApplication({ ...data, [key]: Buffer.from('other') }, trusted, tools), expected, key);
  }
  assert.throws(() => attemptApplication(data, trusted, { ...tools, linkerSha256: hash('other') }), expected);
  assert.throws(() => attemptApplication({ ...data, source: Buffer.from('unexpected') }, trusted, tools), expected);
});

test('compile-only comparison rejects inconsistent runtime pins even after outer hashes are refreshed', () => {
  for (const role of ['cpu', 'cuda']) {
    for (const name of ['model-broker.exe', 'model-worker.exe']) {
      const { data, trusted, tools } = attemptFixture((phase, runtime) => {
        if (phase === role) runtime.files[name].sha256 = hash('another build');
      });
      assert.throws(() => attemptApplication(data, trusted, tools), expected, role + '/' + name);
    }
  }
});

function peerFixture(edit = () => {}) {
  const app = fixture((phase, files, data) => {
    if (phase === 'files') data.launcher = Buffer.from('launcher/' + hash(data.worker));
  }, true);
  const route = Buffer.from('selected'), request = Buffer.from('fixed');
  const routeRow = () => file('inputs/weather-field-interface.h', route);
  const { worker, launcher } = app.data;
  const broker = Buffer.from('broker/' + hash(worker));
  const images = { worker, broker, desktop: launcher };
  const makePin = ([role, image]) => [
    'inline constexpr UINT64 ' + role + 'Bytes = ' + image.length + ';',
    'inline constexpr char ' + role + 'Sha[] = "' + hash(image) + '";',
  ].join('\n');
  const attempt = '123456789abc4def8123456789abcdef';
  const parts = {
    workerHeader: Buffer.from(['#pragma once', 'namespace live_pins {', makePin(['worker', worker]), '}', ''].join('\n')),
    header: Buffer.from(['#pragma once', 'namespace peer_pins {',
      'inline constexpr weather_field::AccountKeys::Lease lease{18,52,86,120,154,188,77,239,129,35,69,103,137,171,205,239};',
      ...Object.entries(images).map(makePin), '}', ''].join('\n')),
    peer: Buffer.from(Object.values(images).map(hash).join('/')),
    broker,
  };
  edit('images', parts);
  const { workerHeader, header, peer } = parts;
  function manifest(name, bytes, ...rows) {
    const build = { schema: 1, file: name, scope: 'compile-only', compiler: 'test', sdk: 'test',
      sourceFiles: [routeRow(), ...rows], ...pin(bytes) };
    edit(name, build);
    return json(build);
  }
  const weather = { data: { route, request, workerHeader, broker: parts.broker,
    workerSource: manifest('desktop-fmi-worker.exe', worker, file('native/weather-request.h', request)),
    brokerSource: manifest('weather-role-broker.exe', parts.broker, file('inputs/weather-field-worker-pin.h', workerHeader)),
  } };
  weather.trusted = Object.fromEntries(Object.entries(weather.data)
    .filter(([k]) => k !== 'workerHeader').map(([k, b]) => [k, hash(b)]));
  const source = manifest('account-field.exe', peer, file('inputs/weather-field-peer-pins.h', header));
  return { app, weather, data: { peer, source, header }, trusted: { source: hash(source), peer: hash(peer), attempt } };
}

test('rechecks the original application before comparing peer inputs, without issuing an approval', () => {
  const { app, weather, data, trusted } = peerFixture();
  const result = originalPeerComparison(app, weather, data, trusted);
  assert.deepEqual(result, { scope: 'original-peer-comparison', payload: app.trusted.catalog,
    desktop: hash(app.data.launcher), broker: weather.trusted.broker, worker: app.trusted.weather, peer: trusted.peer });
  assert.throws(() => originalPeerComparison(fixture(), weather, data, trusted), expected);
  assert.throws(() => originalPeerComparison(result, weather, data, trusted), expected);
  for (const [group, part] of [[weather, 'data'], [weather, 'trusted'], [{ data }, 'data'], [{ trusted }, 'trusted']]) {
    const fields = group[part];
    for (const key of Object.keys(fields)) {
      const current = fields[key];
      fields[key] = part === 'data' ? Buffer.from('other') : key === 'attempt' ?
        '123456789abc4def8123456789abcdee' : hash('other');
      assert.throws(() => originalPeerComparison(app, weather, data, trusted), expected);
      fields[key] = current;
    }
  }
});

test('rejects internally inconsistent peer inputs even with recalculated outer hashes', () => {
  function reject(stage, edit) {
    const { app, weather, data, trusted } = peerFixture((name, value) => { if (name === stage) edit(value); });
    assert.throws(() => originalPeerComparison(app, weather, data, trusted), expected);
  }
  for (const stage of ['desktop-fmi-worker.exe', 'weather-role-broker.exe', 'account-field.exe']) {
    reject(stage, build => { build.sourceFiles[0].sha256 = hash('previous route'); });
    reject(stage, build => { build.sourceFiles[1].bytes++; });
    reject(stage, build => { build.sourceFiles.push({ ...build.sourceFiles[0], path: 'other/weather-field-interface.h' }); });
    reject(stage, build => { build.compiler = 'other'; });
    reject(stage, build => { build.scope = 'live'; });
    reject(stage, build => { build.file = 'other.exe'; });
    reject(stage, build => { build.bytes++; });
  }
  for (const key of ['workerHeader', 'header', 'peer', 'broker']) {
    reject('images', parts => { parts[key] = Buffer.from('other'); });
  }
  for (const index of [0, 1, 2]) {
    reject('images', parts => {
      const pins = parts.peer.toString().split('/');
      pins[index] = hash('old');
      parts.peer = Buffer.from(pins.join('/'));
    });
    reject('images', parts => {
      const pins = parts.peer.toString().split('/');
      parts.peer = Buffer.from([...pins, pins[index]].join('/'));
    });
  }
});

test('requires a separate identity and independent package pins for the original workers', () => {
  const { data, trusted } = fixture(undefined, true);
  const proof = fixture();
  assert.deepEqual(originalWorkerApplication(data, trusted), {
    scope: 'original-workers-comparison', catalog: payloadCatalog(data.payload),
    buildManifestSha256: data.payload.build.sha256, launcherSha256: hash(data.launcher),
    sourceManifestSha256: trusted.source, packagePinsSha256: trusted.pins, weatherPin: pin(data.worker),
  });
  assert.throws(() => offlineApplication(data, trusted), expected);
  assert.throws(() => originalWorkerApplication(proof.data, proof.trusted), expected);
  for (const key of Object.keys(trusted)) {
    assert.throws(() => originalWorkerApplication(data, { ...trusted, [key]: hash('other') }), expected);
  }
  for (const key of Object.keys(data)) {
    assert.throws(() => originalWorkerApplication({ ...data, [key]: Buffer.from('other') }, trusted), expected);
  }
  assert.throws(() => originalWorkerApplication(data, { ...trusted, proofRoot: hash('proof') }), expected);
  assert.throws(() => originalWorkerApplication({ ...data, mcpCombined: proof.data.mcpCombined }, trusted), expected);
});

test('rejects rehashed comparison packages with measurement code or a different main entry', () => {
  const proof = fixture();
  for (const [suffix, bytes] of [
    ['stdio-backend.js', proof.data.backendCombined], ['mcp-worker.mjs', proof.data.mcpCombined],
    ['electron-main.mjs', Buffer.from('different entry')],
  ]) {
    const { data, trusted } = fixture((phase, files) => {
      if (phase === 'files') Object.assign(files.find(row => row.path.endsWith(suffix)), pin(bytes));
    }, true);
    assert.throws(() => originalWorkerApplication(data, trusted), expected);
  }
  for (const id of ['tahtiapuri-offline-selected-route-package-v1', 'tahtiapuri-desktop-launcher-app-saved-forecast-v1']) {
    const { data, trusted } = fixture((phase, app) => { if (phase === 'app') app.id = id; }, true);
    assert.throws(() => originalWorkerApplication(data, trusted), expected);
  }
});

test('binds compile-only identities without emitting a launch or source approval', () => {
  const { data, trusted } = fixture();
  assert.deepEqual(offlineApplication(data, trusted), {
    scope: 'offline-comparison', catalog: payloadCatalog(data.payload), buildManifestSha256: data.payload.build.sha256,
    launcherSha256: hash(data.launcher), sourceManifestSha256: trusted.source,
    packagePinsSha256: data.payload.pins.sha256, weatherPin: pin(data.worker),
  });
  for (const key of Object.keys(trusted)) {
    assert.throws(() => offlineApplication(data, { ...trusted, [key]: hash('other') }), expected);
  }
  for (const key of Object.keys(data)) {
    assert.throws(() => offlineApplication({ ...data, [key]: Buffer.from('private') }, trusted), expected);
  }
  assert.throws(() => offlineApplication(data, { ...trusted, sourceApprovalSha256: trusted.source }), expected);
});

test('refuses a shared but unapproved revision and a replacement library even when both manifests agree', () => {
  for (const replaceLibrary of [false, true]) {
    const { data, trusted } = fixture((stage, value) => {
      if (!replaceLibrary && ['cpu', 'cuda'].includes(stage)) value.revision = 'b'.repeat(40);
      if (replaceLibrary && stage === 'cuda') {
        value.files['other.dll'] = value.files['llama.dll'];
        delete value.files['llama.dll'];
      }
      if (replaceLibrary && stage === 'files') {
        value.find(row => row.path.endsWith('/llama.dll')).path = 'native/model-cuda/bin/other.dll';
      }
    });
    assert.throws(() => offlineApplication(data, trusted), expected);
  }
});

for (const [stage, name, change] of [
  ['source', 'launcher size', s => s.bytes++],
  ['source', 'ambiguous header', s => s.sourceFiles.push(s.sourceFiles[0])],
  ['source', 'execution receipt', s => s.scope = 'other'],
  ['app', 'unrelated package', a => a.id = 'alternate'],
  ['app', 'model identity', a => a.model.sha256 = hash('old')],
  ['header', 'SDK table', lines => lines.splice(lines.findIndex(line => line.includes('sdk.bin')), 1)],
  ['header', 'CUDA table', lines => lines.splice(lines.findLastIndex(line => line.includes('llama.dll')), 1)],
  ['cuda', 'runtime revision', v => v.revision = 'b'.repeat(40)],
  ['cpu', 'unrelated CPU image', v => v.files['unrelated.exe'] = pin(Buffer.from('other'))],
  ['source', 'unknown header attribute', s => s.sourceFiles[0].extra = 1],
  ['approval', 'extra MCP field', a => a.mcp.extra = 'other'],
  ['approval', 'model template', a => a.cpu.profile.templateSha256 = 'invalid'],
  ['files', 'backend validator', files => files.find(f => f.path.startsWith('native/backend/package/node_modules/')).bytes++],
  ['cpu', 'CPU worker', v => v.files['model-worker.exe'].bytes++],
  ['cuda', 'CUDA library', v => delete v.files['llama.dll']],
  ['approval', 'MCP recovery', a => a.mcp.recoveryApproval.descriptorSha256 = hash('stale')],
  ['approval', 'compiled worker', a => delete a.mcp.compiled['native-launch-gate.js']],
  ['approval', 'backend descriptor', a => a.backend.descriptorSha256 = hash('old')],
  ['approval', 'weather worker', a => a.weather.bytes++],
  ['files', 'recomposed MCP entry from the wrong root', (files, data) => {
    data.mcpCombined = composeWorkerProof('mcp', data.mcp, hash('old'));
    Object.assign(files.find(f => f.path.endsWith('mcp-worker.mjs')), pin(data.mcpCombined));
  }],
  ['files', 'backend with no proof', (files, data) => {
    data.backendCombined = data.backend;
    Object.assign(files.find(f => f.path.endsWith('stdio-backend.js')), pin(data.backend));
  }],
]) {
  test('refuses repinned input with mismatched ' + name, () => {
    const { data, trusted } = fixture((phase, ...args) => { if (stage === phase) change(...args); });
    assert.throws(() => offlineApplication(data, trusted), expected);
  });
}
