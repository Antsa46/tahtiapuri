import { createHash } from 'node:crypto';
import { payloadCatalog } from './weather-payload-catalog.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const json = (value, pretty = false) => Buffer.from(JSON.stringify(value, null, pretty ? 2 : 0));
const ref = value => ({ sha256: hash(value) });
const pin = value => ({ bytes: value, ...ref(value) });
const entry = (path, data) => ({ path, bytes: data.length, ...ref(data) });
const owner = 'origin-guest.exe', host = 'weather-field-host.exe', peer = 'account-field.exe';
const worker = 'desktop-fmi-worker.exe', broker = 'weather-role-broker.exe', desktop = 'desktop-launcher.exe';

export function offlinePackageFixture(change = () => {}, { readerText = 'synthetic reader', model = 'm', attempt = '' } = {}) {
  const reader = Buffer.from(readerText);
  const raw = { [worker]: Buffer.from('worker'), 'copy-bundle.ps1': Buffer.from('copy') };
  raw[desktop] = Buffer.from('desktop' + hash(raw[worker]));
  raw[broker] = Buffer.from('broker' + hash(raw[worker]));
  const pins = pin(json({ schema: 1, files: [entry('native/weather/' + worker, raw[worker])] }));
  const sdk = pin(json({ schema: 1, profile: 'ordinary-cpu-cuda-win-x64', cpuManifestSha256: hash('cpu'),
    supplementManifestSha256: hash('supplement'), files: [entry('a', 'lib')] }));
  const build = pin(json({ schema: 1, id: 'guest', model: entry('model/a.gguf', model), compileExitCode: 0,
    launcher: { build: 'launcher-' + 'a'.repeat(32), file: desktop, bytes: raw[desktop].length, ...ref(raw[desktop]) },
    packagePinsSha256: pins.sha256, baseManifestSha256: hash('base'), sourceManifestSha256: hash('source') }));
  const payload = { build, pins, sdk }, catalog = payloadCatalog(payload);
  const links = [worker, broker, desktop].map(name => hash(raw[name])).join('');
  raw[peer] = Buffer.from(links + attempt);
  raw[owner] = Buffer.from(links + hash(raw[peer]) + catalog.sha256);
  raw[host] = Buffer.concat([Buffer.from(hash(raw[owner]) + links + hash(raw[peer])), reader]);
  const heldForecast = { traffic: false, rolesHeld: true, witnessLoss: true, permit: 'guest WFP, loopback interface only',
    dnsAnswer: 'synthetic', lifecycle: 'shared-account-completion', stage: 'last-owner-after-permit-release',
    recoveryHeader: hash('caller header'), peerReceipt: hash('peer receipt') };
  const chain = { header: ref('supervisor header'), peer: ref('peer receipt') };
  change({ raw, heldForecast, chain, phase: 'images' });
  const files = Object.fromEntries(Object.entries(raw).map(([name, bytes]) => [name, [bytes, Buffer.from(bytes)]]));
  const rows = Object.fromEntries([owner, host, peer, worker, broker].map(file => [file, { schema: 1,
    scope: 'compile-only', file, bytes: raw[file].length, ...ref(raw[file]),
    sourceFiles: [file === owner ? ref('caller header') : ref('supervisor header')] }]));
  change({ rows, phase: 'builds' });
  const builds = Object.fromEntries(Object.entries(rows).map(([name, row]) => [name, json(row)]));
  chain.caller = [ref(builds[owner]), ref(raw[owner])];
  chain.proof = [builds[worker], raw[worker], builds[broker], raw[broker], build.bytes, raw[desktop],
    builds[peer], raw[peer], reader].map(ref);
  change({ chain, phase: 'proof' });
  const proof = json(chain, true);
  const plan = { control: 'account-closure', heldForecast, manifest: build.sha256,
    files: Object.fromEntries(Object.entries(raw).map(([name, bytes]) => [name, [ref(bytes), ref(bytes)]])),
    arguments: ['host', hash(raw[host]), hash(builds[host]), hash(proof)],
    basis: [builds[host], proof, builds[owner], builds[worker], builds[broker], builds[peer]].map(ref) };
  change({ plan, phase: 'plan' });
  const data = { plan: json(plan, true), files, payload, reader, proof, builds };
  return { data, trusted: { plan: hash(data.plan), payload: catalog.sha256, reader: hash(reader) } };
}
