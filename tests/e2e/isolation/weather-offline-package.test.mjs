import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { offlinePackageFixture as fixture } from './weather-offline-package.fixture.mjs';
import { offlineActiveOwnerPackage, offlineOwnerPackages, offlineWeatherPackage } from './weather-offline-package.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const ref = value => ({ sha256: hash(value) });
const reject = ({ data, trusted }) => assert.throws(() => offlineWeatherPackage(data, trusted),
  /^Error: Invalid offline weather package\.$/);
const owner = 'origin-guest.exe', host = 'weather-field-host.exe', peer = 'account-field.exe';
const worker = 'desktop-fmi-worker.exe', broker = 'weather-role-broker.exe', desktop = 'desktop-launcher.exe';

test('binds the three offline helpers and application to a reproducible comparison only', () => {
  const { data, trusted } = fixture();
  const report = offlineWeatherPackage(data, trusted);
  assert.deepEqual(report, offlineWeatherPackage(data, trusted));
  assert.equal(report.helpers, 3);
  assert.equal(report.scope, 'offline-comparison');
  assert.equal(report.payload.sha256, trusted.payload);
  assert.match(report.sha256, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(report), /synthetic|\.exe|inputs/);
});

test('active interruption binds a separate timing witness to the owner build only', () => {
  const observation = hash('observation header');
  const current = (alter = () => {}) => {
    const { data, trusted } = fixture(parts => {
      if (parts.phase === 'images') Object.assign(parts.heldForecast, {
        witnessLoss: false, stage: 'last-owner-before-forecast-ack', observationHeader: observation,
      });
      if (parts.phase === 'builds') parts.rows[owner].sourceFiles.push({ sha256: observation });
      alter(parts);
    });
    return { data, trusted: { ...trusted, observation } };
  };
  const { data, trusted } = current();
  assert.equal(offlineActiveOwnerPackage(data, trusted).scope, 'offline-comparison');
  const legacyPins = { plan: trusted.plan, payload: trusted.payload, reader: trusted.reader };
  reject({ data, trusted: legacyPins });
  const old = fixture();
  const pair = offlineOwnerPackages(old, { data, trusted });
  assert.deepEqual(pair, { control: old.trusted.plan, interruption: trusted.plan,
    observation, payload: old.trusted.payload });
  assert.ok(Object.isFrozen(pair));
  for (const change of [{ readerText: 'other reader' }, { model: 'v' }]) {
    const different = fixture(undefined, change);
    assert.equal(offlineWeatherPackage(different.data, different.trusted).scope, 'offline-comparison');
    assert.throws(() => offlineOwnerPackages(different, { data, trusted }), /Invalid offline/);
  }
  assert.throws(() => offlineOwnerPackages({ data, trusted }, old), /Invalid offline/);
  assert.throws(() => offlineActiveOwnerPackage(old.data, { ...old.trusted, observation }), /Invalid offline/);
  for (const edit of [
    ({ rows }) => { if (rows) rows[owner].sourceFiles.pop(); },
    ({ rows }) => { if (rows) rows[owner].sourceFiles.push({ sha256: observation }); },
    ...[host, peer, worker, broker].map(name =>
      ({ rows }) => { if (rows) rows[name].sourceFiles.push({ sha256: observation }); }),
    ({ heldForecast: h }) => { if (h) h.observationHeader = hash('other'); },
    ({ heldForecast: h }) => { if (h) h.witnessLoss = true; },
    ({ heldForecast: h }) => { if (h) h.stage = 'last-owner-after-permit-release'; },
  ]) {
    const sample = current(edit);
    assert.throws(() => offlineActiveOwnerPackage(sample.data, sample.trusted), /Invalid offline/);
  }
});

test('the retained journal reader belongs to the reviewed creator alone', () => {
  const observation = hash('observation'), retainedReader = hash('retained');
  const sample = (change = () => {}) => {
    const { data, trusted } = fixture(parts => {
      if (parts.phase === 'images') Object.assign(parts.heldForecast, {
        witnessLoss: false, stage: 'last-owner-before-forecast-ack', observationHeader: observation, retainedReader,
      });
      if (parts.phase === 'builds') parts.rows[owner].sourceFiles.push(
        { sha256: observation }, { sha256: retainedReader });
      change(parts);
    });
    return { data, trusted: { ...trusted, observation, retainedReader } };
  };
  const compare = input => offlineOwnerPackages(fixture(), input);
  assert.equal(compare(sample()).retainedReader, retainedReader);
  for (const alter of [
    ({ rows }) => { if (rows) rows[owner].sourceFiles.pop(); },
    ({ heldForecast }) => { if (heldForecast) delete heldForecast.retainedReader; },
    ({ heldForecast }) => { if (heldForecast) heldForecast.retainedReader = observation; },
    ...[owner, host, peer, worker, broker].map(name =>
      ({ rows }) => { if (rows) rows[name].sourceFiles.push({ sha256: retainedReader }); }),
  ]) assert.throws(() => compare(sample(alter)), /Invalid offline/);
  const missing = sample();
  delete missing.trusted.retainedReader;
  assert.throws(() => compare(missing), /Invalid offline/);
});

test('rejects a missing, substituted, oversized, duplicate or extra package member', () => {
  for (const name of Object.keys(fixture().data.files)) {
    const input = fixture();
    delete input.data.files[name];
    reject(input);
    for (const index of [0, 1]) {
      const bad = fixture();
      bad.data.files[name][index][0] ^= 1;
      reject(bad);
    }
  }
  for (const edit of [
    raw => { raw[host] = Buffer.alloc(1024 ** 2 + 1); },
    raw => { raw[host] = raw[owner]; },
    raw => { raw['weather-consent.exe'] = raw[owner]; },
    raw => { raw[host] = Buffer.concat([raw[host], Buffer.from(hash(raw[owner]))]); },
    raw => { raw[host] = Buffer.concat([raw[host], Buffer.from('synthetic reader')]); },
    raw => { raw[host].fill(0); },
    raw => { raw[worker] = Buffer.from('other worker'); },
    raw => { raw[desktop] = Buffer.from('other launcher'); },
    raw => { raw[peer][0] ^= 1; },
  ]) reject(fixture(({ phase, raw }) => { if (phase === 'images') edit(raw); }));
});

test('rejects wrong roles, sources, size, proof dependencies and non-offline plans even when rehashed', () => {
  for (const edit of [
    rows => { rows[host].file = owner; },
    rows => { rows[owner].bytes++; },
    rows => { rows[peer].scope = 'field'; },
    rows => { rows[broker].sha256 = hash('other'); },
    rows => { rows[owner].sourceFiles = []; },
    rows => { rows[host].sourceFiles.push(rows[host].sourceFiles[0]); },
  ]) reject(fixture(({ phase, rows }) => { if (phase === 'builds') edit(rows); }));
  for (const edit of [
    c => { c.peer = ref('wrong'); }, c => { c.header = ref('other header'); },
    c => { c.caller.reverse(); }, c => { c.proof.reverse(); }, c => { c.proof.pop(); },
  ]) reject(fixture(({ phase, chain }) => { if (phase === 'proof') edit(chain); }));
  for (const edit of [
    p => { p.manifest = hash('other'); }, p => { p.heldForecast.traffic = true; },
    p => { p.heldForecast.stage = 'field'; }, p => { p.heldForecast.permit = 'other'; },
    p => { p.arguments[1] = hash('other'); }, p => { p.basis.reverse(); },
    p => { p.files[peer].pop(); }, p => { p.files[host].push(ref('extra')); },
    p => { p.files[host][0] = ref('mismatch'); },
  ]) reject(fixture(({ phase, plan }) => { if (phase === 'plan') edit(plan); }));
});

test('rejects stale approvals, duplicate keys and private parse errors without echoing input', () => {
  for (const key of ['plan', 'reader', 'payload']) {
    const value = fixture();
    value.trusted[key] = hash('other');
    reject(value);
  }
  for (const bad of [Buffer.from('private data'), Buffer.from('{"schema":1,"schema":1}')]) {
    const value = fixture();
    value.data.plan = bad;
    value.trusted.plan = hash(bad);
    reject(value);
  }
});
