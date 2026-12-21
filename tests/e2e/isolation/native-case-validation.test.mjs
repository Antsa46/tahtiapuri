import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correlationFixture } from './etw-correlation.fixture.mjs';
import { validateNativeCase } from './native-case-validation.mjs';

const validate = (trial, observe = false) => validateNativeCase(trial.records, trial.mode,
  trial.counts, trial.accepted, false, observe, { endpoints: trial.endpoints });
const detail = trial => trial.records.find(row => row.type === 'network-detail');
function denials() {
  const trial = correlationFixture().cases[1];
  for (const row of trial.records) {
    if (row.type === 'network-detail') row.stage = row.name.startsWith('tcp') ? 'connect' : 'send';
    if (row.code === 10060) row.code = 10013;
  }
  return trial;
}

test('probe-only direct denial requires both families in both processes and the right operation', () => {
  const trial = denials();
  detail(trial).stage = 'connect-result';
  const direct = validate(trial);
  assert.equal(direct.network.length, 8);
  assert.equal(direct.networkVerified, true);
  assert.equal(validate(trial, true).networkVerified, false);
  for (const [stage, evidence] of [['socket', 'socket-access-denied'], ['bind', 'bind-failed-before-connect'],
    ...['connect-query', 'connect-select', 'send', 'receive', undefined].map(s => [s, 'denial-stage-unconfirmed'])]) {
    detail(trial).stage = stage;
    const result = validate(trial);
    assert.equal(result.networkVerified, false);
    assert.equal(result.network[0].evidence, evidence);
  }
  const timed = validate(correlationFixture().cases[1]);
  assert(timed.network.every(row => row.evidence === 'timeout-unresolved'));
  assert.equal(timed.networkVerified, false);
});

test('a UDP connect error cannot stand in for a denied datagram send', () => {
  const trial = denials();
  trial.records.find(row => row.type === 'network-detail' && row.name === 'udp6').stage = 'connect';
  assert.equal(validate(trial).networkVerified, false);
});

test('primary diagnostics cannot stand in for the complete probe', () => {
  const { records, mode, counts, accepted, endpoints } = denials();
  const primary = records.filter(r => r.phase !== 'descendant' && r.type !== 'descendant');
  const result = validateNativeCase(primary, mode, counts, accepted, true, false, { endpoints });
  assert.equal(result.network.length, 4);
  assert.equal(result.networkVerified, false);
  assert.throws(() => validateNativeCase(primary, mode, counts, accepted, false, false, { endpoints }));
  assert.throws(() => validateNativeCase(records, mode, {}, accepted, false, false, { endpoints }));
});

test('failed startup is reported once per phase and leaves all its network operations unattempted', () => {
  const trial = denials();
  const dropped = detail(trial);
  trial.records = trial.records.filter(row => row.phase !== 'primary' || row.type !== 'network-detail');
  for (const row of trial.records) {
    if (row.phase === 'primary' && row.code === 10013) Object.assign(row, { attempted: false, code: 10107 });
  }
  assert.throws(() => validate(trial));
  trial.records.push({ type: 'network-startup', phase: 'primary', code: 10107 });
  const result = validate(trial);
  assert.equal(result.networkVerified, false);
  assert.equal(result.network.filter(row => row.evidence === 'startup-unavailable').length, 4);
  trial.records.push(dropped);
  assert.throws(() => validate(trial));
});

test('network details cannot be omitted, duplicated or borrowed from another process or family', () => {
  for (const change of [
    (rows, d) => rows.splice(rows.indexOf(d), 1),
    (rows, d) => rows.push({ ...d }),
    rows => rows.push({ ...rows.find(r => r.type === 'operation' && r.name === 'tcp4') }),
    rows => rows.push({ type: 'network-startup', phase: 'primary', code: 10107 }),
    (rows, d) => d.pid++, (rows, d) => d.code++, (rows, d) => { d.ok = true; },
    (rows, d) => { d.remoteAddress = '::1'; }, (rows, d) => { d.protocol = 17; },
    (rows, d) => d.remotePort++,
    rows => rows.find(r => r.type === 'launched').pid++,
    rows => rows.find(r => r.type === 'descendant').pid++,
  ]) {
    const trial = denials();
    change(trial.records, detail(trial));
    assert.throws(() => validate(trial));
  }
});
