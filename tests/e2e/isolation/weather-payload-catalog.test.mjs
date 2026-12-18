import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { payloadCatalog } from './weather-payload-catalog.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
function pin(text) {
  const bytes = Buffer.from(text);
  return { bytes, sha256: hash(bytes) };
}
const file = path => ({ path, bytes: 1, sha256: hash('x') });
const GiB = 2 ** 30;
function fixture(edit = () => {}) {
  const pins = { schema: 1, files: [file('z.bin'), file('A/a')] };
  const sdk = { schema: 1, profile: 'ordinary-cpu-cuda-win-x64',
    cpuManifestSha256: hash('cpu'), supplementManifestSha256: hash('cuda'), files: [file('b')] };
  const build = { id: 'fixture', schema: 1, compileExitCode: 0,
    baseManifestSha256: hash('base'), sourceManifestSha256: hash('source'),
    launcher: { file: 'desktop-launcher.exe', bytes: 1, sha256: hash('L'), build: 'launcher-' + 'a'.repeat(32) },
    model: file('model/mock.gguf') };
  edit({ pins, sdk, build });
  const frozen = pin(JSON.stringify(pins));
  build.packagePinsSha256 ??= frozen.sha256;
  return { build: pin(JSON.stringify(build)), pins: frozen, sdk: pin(JSON.stringify(sdk) + '\n') };
}

test('matches the independent ASCII transcript including root, empty state and exact manifest bytes', () => {
  const inputs = fixture();
  const { build, sdk, pins } = inputs;
  const rows = [
    'tahtiapuri-payload-v1', 'D\t',
    ['F', 'build-manifest.json', build.bytes.length, build.sha256].join('\t'),
    'D\tdata', 'F\tdesktop-launcher.exe\t1\t' + hash('L'), 'D\tdesktop-state', 'D\tmodel',
    'F\tmodel-execution.v1\t13\t' + hash('isolated-cpu\n'), 'F\tmodel/mock.gguf\t1\t' + hash('x'),
    'D\tordinary-sdk', 'F\tordinary-sdk/b\t1\t' + hash('x'), 'D\tpackage',
    ['F', 'package-pins.json', pins.bytes.length, pins.sha256].join('\t'),
    'D\tpackage/A', 'F\tpackage/A/a\t1\t' + hash('x'), 'F\tpackage/z.bin\t1\t' + hash('x'),
    ['F', 'sdk-manifest.json', sdk.bytes.length, sdk.sha256].join('\t'), ''
  ];
  assert.deepEqual(payloadCatalog(inputs), { sha256: hash(rows.join('\n')), files: 9, directories: 7,
    bytes: build.bytes.length + sdk.bytes.length + pins.bytes.length + 18 });
  // Sorted entries cannot erase changes to a manifest file itself.
  const other = fixture(({ pins }) => pins.files.reverse());
  assert.notEqual(payloadCatalog(other).sha256, payloadCatalog(inputs).sha256);
  assert.deepEqual(payloadCatalog({ sdk, build, pins }), payloadCatalog(inputs));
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

test('bounds bytes, file count and directory count including generated entries', () => {
  for (const bytes of [null, '1', 0, -1, 0.1, 4 * GiB + 1]) {
    assert.throws(() => payloadCatalog(fixture(({ sdk }) => { sdk.files[0].bytes = bytes; })));
  }
  const maxFile = fixture(({ build }) => { build.model.bytes = 4 * GiB; });
  assert.ok(payloadCatalog(maxFile).bytes > 4 * GiB);
  assert.throws(() => payloadCatalog(fixture(({ pins }) => {
    for (const member of pins.files) member.bytes = 4 * GiB;
  })));
  function sized(count, directory) {
    return fixture(({ pins }) => {
      pins.files = Array.from({ length: count }, (_, n) => file('f' + n + (directory ? '/a' : '')));
    });
  }
  assert.equal(payloadCatalog(sized(1529, false)).files, 1536);
  assert.throws(() => payloadCatalog(sized(1530, false)));
  assert.equal(payloadCatalog(sized(506, true)).directories, 512);
  assert.throws(() => payloadCatalog(sized(507, true)));
});
