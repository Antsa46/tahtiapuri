import { createHash } from 'node:crypto';

const GiB = 2 ** 30;
const mode = Buffer.from('isolated-cpu\n');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sdkScopes = new Set(['@huggingface', '@kwsites', '@node-llama-cpp', '@simple-git', '@tinyhttp']);

function requireValid(condition) {
  if (!condition) throw new Error('Invalid weather payload catalog.');
}

function record(value, fields) {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value));
  const keys = fields.split(' ');
  requireValid(Reflect.ownKeys(value).length === keys.length);
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    requireValid(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'));
  }
}

function digest(value) {
  requireValid(typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
}

function verified(input) {
  record(input, 'bytes sha256');
  digest(input.sha256);
  requireValid(Buffer.isBuffer(input.bytes) && input.bytes.length > 0 && input.bytes.length <= 1024 ** 2);
  const bytes = Buffer.from(input.bytes);
  requireValid(hash(bytes) === input.sha256);
  return { bytes: bytes.length, sha256: input.sha256, content: bytes };
}

function manifest(input) {
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input.content);
  const data = JSON.parse(raw);
  // Every permitted key and string value is ASCII without whitespace.
  // Round-trip before use to reject duplicate keys and ambiguous numbers.
  requireValid(data?.schema === 1 && JSON.stringify(data) === raw.replace(/[ \n\r\t]/g, ''));
  return data;
}

function checkPath(path) {
  requireValid(typeof path === 'string' && path.length <= 240);
  const parts = path.split('/');
  requireValid(parts.length <= 12);
  for (const [index, part] of parts.entries()) {
    if (part.startsWith('@')) {
      requireValid(parts[index - 1] === 'node_modules' && parts.length >= index + 3 &&
        (part === '@tahtiapuri' || (index === 2 && parts[0] === 'ordinary-sdk' && sdkScopes.has(part))));
      continue;
    }
    requireValid(part.length <= 96 && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part) &&
      !part.endsWith('.') && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
  }
  return parts;
}

// Inputs are the exact reviewed manifest bytes and their independently pinned digests.
// No file paths are resolved, no files opened and no privileges acquired here.
export function payloadCatalog(inputs) {
  record(inputs, 'build pins sdk');
  const build = verified(inputs.build);
  const pins = verified(inputs.pins);
  const sdk = verified(inputs.sdk);
  const app = manifest(build);
  const packages = manifest(pins);
  const runtime = manifest(sdk);
  record(app, 'id schema baseManifestSha256 model compileExitCode launcher sourceManifestSha256 packagePinsSha256');
  record(app.launcher, 'build file bytes sha256');
  record(app.model, 'path bytes sha256');
  record(packages, 'schema files');
  record(runtime, 'schema profile cpuManifestSha256 supplementManifestSha256 files');
  requireValid(typeof app.id === 'string' && /^[a-z0-9-]{1,96}$/.test(app.id) && app.compileExitCode === 0 &&
    app.packagePinsSha256 === pins.sha256 && app.launcher.file === 'desktop-launcher.exe' &&
    typeof app.launcher.build === 'string' && /^launcher-[a-f0-9]{32}$/.test(app.launcher.build) &&
    typeof app.model.path === 'string' && /^model\/[^/]+\.gguf$/.test(app.model.path) &&
    runtime.profile === 'ordinary-cpu-cuda-win-x64');
  for (const value of [app.baseManifestSha256, app.sourceManifestSha256,
    runtime.cpuManifestSha256, runtime.supplementManifestSha256]) digest(value);

  const rows = new Map();
  const names = new Set();
  let files = 0, directories = 0, bytes = 0;
  function add(path, entry) {
    if (!entry && rows.get(path) === 'D\t' + path + '\n') return;
    const folded = path.toLowerCase();
    requireValid(!names.has(folded));
    names.add(folded);
    if (!entry) {
      requireValid(++directories <= 512);
      rows.set(path, 'D\t' + path + '\n');
      return;
    }
    digest(entry.sha256);
    requireValid(Number.isSafeInteger(entry.bytes) && entry.bytes > 0 && entry.bytes <= 4 * GiB);
    bytes += entry.bytes;
    requireValid(++files <= 1536 && bytes <= 8 * GiB);
    rows.set(path, ['F', path, entry.bytes, entry.sha256].join('\t') + '\n');
  }
  function addFile(path, entry) {
    const parts = checkPath(path);
    for (let count = 1; count < parts.length; count++) add(parts.slice(0, count).join('/'));
    add(path, entry);
  }
  for (const path of ['', 'data', 'desktop-state']) add(path);
  add('build-manifest.json', build);
  add('package-pins.json', pins);
  add('sdk-manifest.json', sdk);
  add(app.launcher.file, app.launcher);
  add('model-execution.v1', { bytes: mode.length, sha256: hash(mode) });
  addFile(app.model.path, app.model);
  for (const [prefix, list] of [['package/', packages.files], ['ordinary-sdk/', runtime.files]]) {
    requireValid(Array.isArray(list) && list.length > 0 && list.length <= 1536);
    for (const file of list) {
      record(file, 'path bytes sha256');
      requireValid(typeof file.path === 'string');
      addFile(prefix + file.path, file);
    }
  }
  // Default order equals byte order on the accepted ASCII subset.
  const transcript = createHash('sha256').update('tahtiapuri-payload-v1\n');
  for (const path of [...rows.keys()].sort()) transcript.update(rows.get(path), 'ascii');
  return { sha256: transcript.digest('hex'), files, directories, bytes };
}
