import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { attemptCudaPayloadCatalog, attemptPayloadCatalog, payloadCatalog } from './weather-payload-catalog.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
function pin(text) {
  const bytes = Buffer.from(text);
  return { bytes, sha256: hash(bytes) };
}
const file = path => ({ path, bytes: 1, sha256: hash('x') });
const GiB = 2 ** 30;
const attemptId = 'tahtiapuri-desktop-launcher-app-attempt-forecast-v1';
const trusted = Object.freeze({ compilerVersion: '12.3.45678', sdkVersion: '10.1.23456.7',
  compilerSha256: hash('compiler'), linkerSha256: hash('linker') });
const attempt = inputs => attemptPayloadCatalog(inputs, trusted);
const cudaAttempt = inputs => attemptCudaPayloadCatalog(inputs, trusted);
function manifests() {
  const pins = { schema: 1, files: [file('z.bin'), file('A/a')] };
  const sdk = { schema: 1, profile: 'ordinary-cpu-cuda-win-x64',
    cpuManifestSha256: hash('cpu'), supplementManifestSha256: hash('cuda'), files: [file('b')] };
  return { pins, sdk };
}
function fixture(edit = () => {}) {
  const { pins, sdk } = manifests();
  const build = { id: 'fixture', schema: 1, compileExitCode: 0,
    baseManifestSha256: hash('base'), sourceManifestSha256: hash('source'),
    launcher: { file: 'desktop-launcher.exe', bytes: 1, sha256: hash('L'), build: 'launcher-' + 'a'.repeat(32) },
    model: file('model/mock.gguf') };
  edit({ pins, sdk, build });
  const frozen = pin(JSON.stringify(pins));
  build.packagePinsSha256 ??= frozen.sha256;
  return { build: pin(JSON.stringify(build)), pins: frozen, sdk: pin(JSON.stringify(sdk) + '\n') };
}

function attemptFixture(edit = () => {}) {
  const { pins, sdk } = manifests();
  const build = { schema: 1, id: attemptId, scope: 'compile-only', sourceApprovalSha256: hash('review'),
    compiler: { sha256: hash('compiler'), version: '12.3.45678' }, linker: { sha256: hash('linker') },
    sdk: '10.1.23456.7', compileExitCode: 0,
    launcher: { path: 'desktop-launcher.exe', sha256: hash('L'), bytes: 1 },
    package: { path: 'package', manifest: 'package-pins.json' }, data: 'data',
    appPayloadSha256: hash('payload'), model: file('model/mock.gguf'), ordinaryCuda: { path: 'ordinary-sdk' } };
  edit({ pins, sdk, build });
  const packages = pin(JSON.stringify(pins));
  const runtime = pin(JSON.stringify(sdk) + '\n');
  build.package.sha256 = packages.sha256;
  build.ordinaryCuda.manifestSha256 = runtime.sha256;
  return { build: pin(JSON.stringify(build, null, 2) + '\r\n'), pins: packages, sdk: runtime };
}

function checkTranscript(catalog, inputs, mode = 'isolated-cpu\n', modeBytes = 13) {
  const { build, sdk, pins } = inputs;
  const rows = [
    'tahtiapuri-payload-v1', 'D\t',
    ['F', 'build-manifest.json', build.bytes.length, build.sha256].join('\t'),
    'D\tdata', 'F\tdesktop-launcher.exe\t1\t' + hash('L'), 'D\tdesktop-state', 'D\tmodel',
    ['F', 'model-execution.v1', modeBytes, hash(mode)].join('\t'), 'F\tmodel/mock.gguf\t1\t' + hash('x'),
    'D\tordinary-sdk', 'F\tordinary-sdk/b\t1\t' + hash('x'), 'D\tpackage',
    ['F', 'package-pins.json', pins.bytes.length, pins.sha256].join('\t'),
    'D\tpackage/A', 'F\tpackage/A/a\t1\t' + hash('x'), 'F\tpackage/z.bin\t1\t' + hash('x'),
    ['F', 'sdk-manifest.json', sdk.bytes.length, sdk.sha256].join('\t'), ''
  ];
  assert.deepEqual(catalog(inputs), { sha256: hash(rows.join('\n')), files: 9, directories: 7,
    bytes: build.bytes.length + sdk.bytes.length + pins.bytes.length + 5 + modeBytes });
  assert.deepEqual(catalog({ sdk, build, pins }), catalog(inputs));
}

test('matches the independent ASCII transcript including root, empty state and exact manifest bytes', () => {
  const inputs = fixture();
  checkTranscript(payloadCatalog, inputs);
  // Sorted entries cannot erase changes to a manifest file itself.
  const other = fixture(({ pins }) => pins.files.reverse());
  assert.notEqual(payloadCatalog(other).sha256, payloadCatalog(inputs).sha256);
});

test('the caller selects the compile-only catalog and neither schema accepts the other', () => {
  const inputs = attemptFixture();
  checkTranscript(attempt, inputs);
  assert.throws(() => payloadCatalog(inputs));
  assert.throws(() => attempt(fixture()));
  const relabeled = fixture(({ build }) => { build.id = attemptId; });
  assert.throws(() => payloadCatalog(relabeled));
  assert.throws(() => attempt(relabeled));
  for (const edit of [
    ({ build }) => { build.id = 'fixture'; },
    ({ build }) => { build.scope = 'run'; },
    ({ build }) => { build.compileExitCode = 1; },
    ({ build }) => { build.compiler.version = '12.3.45679'; },
    ({ build }) => { build.sdk = '10.1.23456.8'; },
    ({ build }) => { build.launcher.path = 'other.exe'; },
    ({ build }) => { build.package.path = 'ordinary-sdk'; },
    ({ build }) => { build.package.manifest = 'sdk-manifest.json'; },
    ({ build }) => { build.data = 'desktop-state'; },
    ({ build }) => { build.ordinaryCuda.path = 'package'; },
    ({ build }) => { build.model.path = 'data/m.gguf'; },
    ({ build }) => { build.sourceApprovalSha256 = 'unverified'; },
    ({ build }) => { build.appPayloadSha256 = 'not-a-digest'; },
    ({ build }) => { build.compiler.sha256 = '1'.repeat(63); },
    ({ build }) => { build.linker.sha256 = 'F'.repeat(64); },
    ({ build }) => { build.packagePinsSha256 = hash('legacy'); },
    ({ build }) => { build.launcher.file = build.launcher.path; },
    ({ build }) => { build.linker.version = build.compiler.version; },
    ({ build }) => { delete build.compiler; },
    ({ sdk }) => { sdk.profile = 'other'; },
    ({ pins }) => { pins.files.push(file('Z.bin')); },
    ({ sdk }) => { sdk.files.push(file('../escape')); },
  ]) assert.throws(() => attempt(attemptFixture(edit)), /Invalid weather payload/);
});

test('only the caller selects isolated CUDA for the same compile-only manifests', () => {
  const inputs = attemptFixture();
  checkTranscript(cudaAttempt, inputs, 'isolated-cuda\n', 14);
  assert.notEqual(cudaAttempt(inputs).sha256, attempt(inputs).sha256);
  assert.throws(() => cudaAttempt(fixture()));
  assert.throws(() => attemptCudaPayloadCatalog(inputs));
  assert.throws(() => attemptCudaPayloadCatalog(inputs, { ...trusted, linkerSha256: hash('other') }));
  for (const mode of ['isolated-cpu', 'isolated-cuda', 'ordinary-cuda']) {
    const selfSelected = attemptFixture(({ build }) => { build.mode = mode; });
    for (const catalog of [attempt, cudaAttempt]) {
      assert.throws(() => catalog(selfSelected), /Invalid weather payload/);
      assert.throws(() => catalog({ ...inputs, mode }), /Invalid weather payload/);
    }
  }
});

test('compile-only tools require an independent, role-specific version and digest match', () => {
  const inputs = attemptFixture();
  assert.throws(() => attemptPayloadCatalog(inputs));
  for (const changes of [
    { compilerVersion: '12.3.45679' }, { sdkVersion: '10.1.23456.8' },
    { compilerSha256: hash('other compiler') }, { linkerSha256: hash('other linker') },
    { compilerSha256: trusted.linkerSha256, linkerSha256: trusted.compilerSha256 }, { extra: true },
  ]) assert.throws(() => attemptPayloadCatalog(inputs, { ...trusted, ...changes }));
  for (const changes of [
    { compilerVersion: '12.3' }, { sdkVersion: '11.1.23456.7' },
    { compilerSha256: 'A'.repeat(64) }, { linkerSha256: trusted.compilerSha256 },
  ]) {
    const tools = { ...trusted, ...changes };
    const invalid = attemptFixture(({ build }) => {
      build.compiler = { version: tools.compilerVersion, sha256: tools.compilerSha256 };
      build.linker.sha256 = tools.linkerSha256;
      build.sdk = tools.sdkVersion;
    });
    assert.throws(() => attemptPayloadCatalog(invalid, tools));
  }
});

test('compile-only references bind the exact external bytes even with fresh external digests', () => {
  const inputs = attemptFixture();
  const other = attemptFixture(({ pins, sdk }) => {
    pins.files.reverse();
    sdk.files[0].sha256 = hash('different SDK');
  });
  assert.notEqual(attempt(inputs).sha256, attempt(other).sha256);
  for (const key of ['build', 'pins', 'sdk']) {
    assert.throws(() => attempt({ ...inputs, [key]: other[key] }));
    const altered = attemptFixture();
    altered[key].bytes[0] = 0;
    assert.throws(() => attempt(altered), /Invalid weather payload/);
  }
  for (const key of ['pins', 'sdk']) {
    const changed = pin(inputs[key].bytes.toString() + '\n');
    assert.throws(() => attempt({ ...inputs, [key]: changed }));
  }
  const duplicate = pin(inputs.build.bytes.toString().replace('{', '{"scope":"compile-only",'));
  assert.throws(() => attempt({ ...inputs, build: duplicate }));
});

test('authenticates all inputs before parsing and rejects missing, extra and duplicate keys', () => {
  for (const key of ['build', 'pins', 'sdk']) {
    const inputs = fixture();
    inputs[key].bytes[0] = 0;
    assert.throws(() => payloadCatalog(inputs), /Invalid weather payload/);
    assert.throws(() => payloadCatalog({ ...inputs, [key]: undefined }));
  }
  const inputs = fixture();
  const badBuild = inputs.build.bytes.toString().replace('{', '{"schema":1,');
  assert.throws(() => payloadCatalog({ ...inputs, build: pin(badBuild) }));
  assert.throws(() => payloadCatalog({ ...inputs, extra: true }));
  for (const edit of [
    ({ build }) => { build.packagePinsSha256 = hash('wrong'); },
    ({ build }) => { build.compileExitCode = 1; },
    ({ build }) => { build.launcher.file = 'other.exe'; },
    ({ build }) => { build.model.path = 'data/m.gguf'; },
    ({ build }) => { build.model.extra = true; },
    ({ pins }) => { pins.schema = '1'; },
    ({ pins }) => { pins.files = []; },
    ({ sdk }) => { sdk.files = {}; },
    ({ sdk }) => { sdk.files[0].sha256 = 'A'.repeat(64); },
    ({ sdk }) => { sdk.files[0].directory = true; },
    ({ sdk }) => { delete sdk.profile; },
  ]) assert.throws(() => payloadCatalog(fixture(edit)));
});

test('rejects file and directory aliases, traversal, reserved names and out-of-scope packages', () => {
  for (const path of ['z.bin', 'Z.bin', 'A', 'a/b', 'A/a/b', 'z.bin/x', '', '.', '..', 'a//x', '/file', 'dir/',
    'foo./bar', 'x\\y', 'x:y', 'nul.txt', 'x/PrN.dll', 'LPT1', 'CON', 'aux', 'CoM9', 'a ', 'ä', 'a\tb', 'a\n',
    'a'.repeat(97), 'a/'.repeat(11) + 'b', ('a'.repeat(80) + '/').repeat(3) + 'b',
    '@tahtiapuri/a/b', 'node_modules/@tahtiapuri/x', 'node_modules/@node-llama-cpp/x/y', null, 2]) {
    assert.throws(() => payloadCatalog(fixture(({ pins }) => pins.files.push(file(path)))));
  }
  for (const path of ['lib/node_modules/@tinyhttp/x/y', 'node_modules/@unknown/x/y', 'other/@tahtiapuri/x/y']) {
    assert.throws(() => payloadCatalog(fixture(({ sdk }) => sdk.files.push(file(path)))));
  }
  const valid = fixture(({ pins, sdk }) => {
    pins.files.push(file('lib/node_modules/@tahtiapuri/api/x'));
    for (const scope of ['huggingface', 'kwsites', 'node-llama-cpp', 'simple-git', 'tinyhttp']) {
      sdk.files.push(file('node_modules/@' + scope + '/core/x'));
    }
  });
  assert.equal(payloadCatalog(valid).files, 15);
});

function checkLimits(catalog, makeInputs) {
  for (const bytes of [null, '1', 0, -1, 0.1, 4 * GiB + 1]) {
    assert.throws(() => catalog(makeInputs(({ sdk }) => { sdk.files[0].bytes = bytes; })));
  }
  const maxFile = makeInputs(({ build }) => { build.model.bytes = 4 * GiB; });
  assert.ok(catalog(maxFile).bytes > 4 * GiB);
  assert.throws(() => catalog(makeInputs(({ pins }) => {
    for (const member of pins.files) member.bytes = 4 * GiB;
  })));
  function sized(count, directory) {
    return makeInputs(({ pins }) => {
      pins.files = Array.from({ length: count }, (_, n) => file('f' + n + (directory ? '/a' : '')));
    });
  }
  assert.equal(catalog(sized(1529, false)).files, 1536);
  assert.throws(() => catalog(sized(1530, false)));
  assert.equal(catalog(sized(506, true)).directories, 512);
  assert.throws(() => catalog(sized(507, true)));
}

test('bounds bytes, file count and directory count including generated entries', () => {
  checkLimits(payloadCatalog, fixture);
});

test('compile-only inputs share all file, directory and size limits', () => {
  checkLimits(attempt, attemptFixture);
});
