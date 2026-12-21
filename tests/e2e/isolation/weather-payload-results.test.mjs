import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fixtureTools, offlinePackageFixture } from './weather-offline-package.fixture.mjs';
import { offlineAttemptOwnerPackages, offlineOwnerPackages } from './weather-offline-package.mjs';
import {
  verifyOwnerPayloadPair, verifyPayloadPair, verifyPrivatePayloadPair, verifyRecoveredPayloadPair,
  verifyActiveOwnerStop, verifyLastOwnerStop, verifyOwnerStopComparison, verifyRetainedOwnerStopComparison,
  verifyProfiledLastOwnerStop, verifyProfiledOwnerStopComparison, verifyTransferredPayloadPair,
  verifyAttemptControlStop, verifyAttemptOwnerStopComparison, verifyAttemptRecoveryEvidence,
} from './weather-payload-results.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const start = Date.UTC(2024, 0, 1);

function fixture(proceed) {
  const attempt = id(1), sandboxId = id(proceed ? 3 : 2);
  const control = proceed ? 'account-closure' : 'payload-cancellation';
  const names = ['origin-guest.exe', 'copy-bundle.ps1', 'desktop-launcher.exe'];
  if (proceed) names.push('account-field.exe', 'weather-field-host.exe', 'desktop-fmi-worker.exe', 'weather-role-broker.exe');
  const files = Object.fromEntries(names.map(name => [name, [{ sha256: hash(name) }, { sha256: hash(name) }]]));
  const adminPin = hash(control);
  const inputs = { attempt, control, files, guest: { sha256: adminPin },
    manifest: hash('app'), overlay: hash('overlay'), sourceSet: hash('source') };
  const host = { attempt, sandboxId, mode: 'authority', control, adminPin, availableKiB: 12582912,
    memoryMiB: 9216, started: true, guestClosed: true, connectClosed: true, receiptSeen: true,
    guestStage: 'complete', cleanupVerified: true, guestVerified: true, stopExit: 0,
    stopTimedOut: false, connectExit: 0, absentAfterConnect: true };
  const guest = { schema: 1, purpose: 'tahtiapuri-offline-' + control, stage: 'complete', code: 0,
    attempt, sandboxId, fresh: true, protected: true, noRemainingImage: true, controlFilesRemoved: true,
    proofRootReleased: true, timestampUtc: '2024-01-01T00:00:0' + (proceed ? 4 : 1) + '.0123456Z' };
  const fields = proceed
    ? 'enrolled disabledAtEnrollment preflightReleased requestAbsentBefore peersReserved requestAbsentAtL ' +
      'requestObservedAfterL requestRemovalObserved chainVerified boundCaller heldGuardClosed beforeJVerified ' +
      'ownerAccessGranted ownerAccessRevoked recoveryComplete baselineAbsent processClosed removed requestLocked ' +
      'requestRemoved slotsRemoved ownedProfileDeleted profileKeyGone profileHiveGone profileCopyGone profileAbsent ' +
      'accountRemoved closeAbsent'
    : 'cancelClosed staleRefused extraRefused eofRefused deadlineRefused noEnrollment lockVerified noRequest';
  for (const field of fields.split(' ')) guest[field] = true;
  return { inputs, host, guest };
}

function encode(item) {
  return Object.fromEntries(Object.entries(item).map(([name, value]) =>
    [name, Buffer.from(JSON.stringify(value, null, name === 'inputs' ? 2 : 0))]));
}

function pins(data, offset) {
  return { startedMs: start + offset, closedMs: start + offset + 2000,
    inputs: hash(data.inputs), host: hash(data.host), guest: hash(data.guest) };
}

function stopFixture() {
  const { inputs, host, guest } = fixture(true);
  inputs.host = { sha256: hash('driver') };
  inputs.heldForecast = {
    stage: 'last-owner-after-permit-release', witnessLoss: true, traffic: false, rolesHeld: true,
    dnsAnswer: 'synthetic', permit: 'guest WFP, loopback interface only', lifecycle: 'shared-account-completion',
  };
  delete host.cleanupVerified;
  host.safeStopVerified = true;
  const proof = {
    schema: 1, purpose: 'tahtiapuri-offline-last-owner', stage: 'complete', code: 2794,
    attempt: inputs.attempt, sandboxId: host.sandboxId, timestampUtc: guest.timestampUtc, aclTextMatch: false,
  };
  const flags = 'fresh protected catalogInitiallyFree startupReleased enrolled catalogHeldAtEnrollment ' +
    'disabledAtEnrollment ownerAccessGranted requestAbsentBefore peersReserved catalogHeldAtReservation ' +
    'requestAbsentAtL ownerTransferred childReadBack requestObservedAfterL noClosePublished lastOwnerStopped ' +
    'chainVerified boundCaller guardianInterrupted guardianLossVerified usedAccountClosed restartRefused ' +
    'journalUnchanged accessUnchanged requestRetained processClosed noRemainingImage proofRootReleased closeAbsent';
  for (const key of flags.split(' ')) proof[key] = true;
  const observer = {
    attempt: inputs.attempt, seenId: host.sandboxId, driverPin: inputs.host.sha256, ok: true,
    requestMs: 1, acceptedMs: 2, callerEndMs: 3, pendingMs: 4, ownerEndMs: 5, durationMs: 6,
    callerExit: 47, pendingAfterExit: true, callerClosed: true, ownerClosed: true, driverExit: 0,
    guestAbsent: true, lockFree: true, streamsClosed: true, receiptsBound: true,
  };
  return { inputs, host, guest: proof, observer };
}

function stopBytes(item, offset = 3000, direct = false) {
  const data = encode(item);
  const trusted = pins(data, offset);
  if (item.witness) {
    trusted.observation = hash('observation header');
    trusted.witness = hash(data.witness);
    data.guest = Buffer.from(JSON.stringify({ witnessPin: trusted.witness, ...item.guest }));
    trusted.guest = hash(data.guest);
  }
  if (direct) {
    data.host = Buffer.from(JSON.stringify({ guestPin: trusted.guest, ...item.host }));
    trusted.host = hash(data.host);
  }
  data.observer = Buffer.from(JSON.stringify({
    inputsPin: trusted.inputs, hostPin: trusted.host,
    ...(item.witness || direct ? { guestPin: trusted.guest } : {}), ...item.observer,
  }));
  trusted.observer = hash(data.observer);
  if (item.post) {
    data.post = Buffer.from(JSON.stringify({
      observerPin: trusted.observer, guestPin: trusted.guest, ...item.post,
    }));
    trusted.post = hash(data.post);
  }
  return { data, trusted };
}

function stopRun(item, change = () => {}, verify = verifyLastOwnerStop) {
  const { data, trusted } = stopBytes(item);
  change(data, trusted);
  return verify(data, trusted);
}

function activeFixture() {
  const item = stopFixture();
  const { inputs, host, guest } = item;
  const stage = 'last-owner-before-forecast-ack';
  Object.assign(inputs.heldForecast, { stage, witnessLoss: false, observationHeader: hash('observation header') });
  delete host.safeStopVerified;
  host.activeStopVerified = true;
  delete guest.guardianInterrupted;
  delete guest.guardianLossVerified;
  Object.assign(guest, { schema: 2, purpose: 'tahtiapuri-offline-active-owner', code: 2814,
    deliveryAbsent: true, originalGroupEmpty: true });
  const ids = { attempt: guest.attempt, sandboxId: guest.sandboxId };
  item.witness = {
    schema: 1, purpose: 'tahtiapuri-offline-active-observation', ...ids,
    creatorPin: hash('origin-guest.exe'), stage, ownerExit: 2812, limitedCallerExit: 2813,
    originalOwner: true, originalAccount: true, sameRoute: true, originalBlockPair: true,
    lookupWithdrawn: true, forecastHeld: true, originalForecast: true, bothPermitsGone: true,
    blocksRechecked: true, accountDisabled: true, beforeAck: true, forcedByCreator: false,
    activeMs: 16, stoppedMs: 32, withdrawnMs: 64, limitMs: 1100,
  };
  item.post = { ...ids, sameGuestAbsent: true, trialLockFree: true, connectClosed: true };
  return item;
}

const activeRun = (item, change) => stopRun(item, change, verifyActiveOwnerStop);

test('independent before-ack receipt is distinct from a stop after withdrawal', () => {
  assert.deepEqual(activeRun(activeFixture()), {
    restartRefused: true, requestRetained: true, recovery: 'guest-disposal',
    stage: 'last-owner-before-forecast-ack', withdrawnMs: 64, limitMs: 1100,
  });
  assert.throws(() => activeRun(stopFixture()), /Invalid offline/);
  assert.throws(() => stopRun(activeFixture()), /Invalid offline/);
  for (const edit of [
    x => { x.inputs.heldForecast.witnessLoss = true; },
    x => { x.inputs.heldForecast.observationHeader = hash('other'); },
    x => { x.inputs.heldForecast.stage = 'last-owner-after-permit-release'; },
    x => { x.inputs.heldForecast.traffic = true; },
    x => { x.guest.code = 2794; }, x => { x.guest.guardianInterrupted = true; },
    x => { x.witness.ownerExit = 2792; }, x => { x.witness.limitedCallerExit = 2793; },
    x => { x.guest.accountRemoved = true; }, x => { x.host.cleanupVerified = true; },
    x => { x.witness.creatorPin = hash('other'); }, x => { x.witness.attempt = id(7); },
    x => { x.witness.sandboxId = id(4); }, x => { x.post.sandboxId = id(8); },
    x => { x.post.attempt = id(6); }, x => { x.post.observerPin = hash('other'); },
    x => { x.guest.witnessPin = hash('other'); }, x => { x.observer.guestPin = hash('other'); },
    x => { x.post.guestPin = hash('other'); }, x => { x.post.extra = false; },
  ]) {
    const item = activeFixture();
    edit(item);
    assert.throws(() => activeRun(item), /Invalid offline/);
  }
});

test('loss observations must complete before the original limit, even with fresh pins', () => {
  const equal = activeFixture();
  Object.assign(equal.witness, { activeMs: 0, stoppedMs: 0, withdrawnMs: 0, limitMs: 1 });
  assert.equal(activeRun(equal).withdrawnMs, 0);
  const last = activeFixture();
  Object.assign(last.witness, { withdrawnMs: 2435, limitMs: 2436 });
  assert.equal(activeRun(last).withdrawnMs, 2435);
  for (const patch of [
    { activeMs: -1 }, { stoppedMs: 15 }, { withdrawnMs: 31 }, { activeMs: 0.1 },
    { stoppedMs: '32' }, { withdrawnMs: null }, { withdrawnMs: 1100 }, { limitMs: 63 },
    { limitMs: 2437 }, { limitMs: 5000 }, { limitMs: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    const item = activeFixture();
    Object.assign(item.witness, patch);
    assert.throws(() => activeRun(item), /Invalid offline/);
  }
});

test('active stop requires structural access verification independently of diagnostic ACL text', () => {
  const item = activeFixture();
  item.guest.aclTextMatch = true;
  assert.equal(activeRun(item).recovery, 'guest-disposal');
  item.guest.accessUnchanged = false;
  assert.throws(() => activeRun(item), /Invalid offline/);
  item.guest.accessUnchanged = true;
  item.guest.aclTextMatch = 1;
  assert.throws(() => activeRun(item), /Invalid offline/);
});

test('every required observation and closure flag is checked on the active path', () => {
  for (const [part, record] of Object.entries(activeFixture())) {
    for (const [key, value] of Object.entries(record)) {
      if (typeof value !== 'boolean' || (part === 'guest' && key === 'aclTextMatch')) continue;
      const item = activeFixture();
      item[part][key] = !value;
      assert.throws(() => activeRun(item), /Invalid offline/, part + '.' + key);
    }
  }
  for (const part of ['witness', 'post']) {
    for (const key of Object.keys(activeFixture()[part])) {
      const item = activeFixture();
      delete item[part][key];
      assert.throws(() => activeRun(item), /Invalid offline/, part + '.' + key);
    }
    assert.throws(() => activeRun(activeFixture(), data => { delete data[part]; }), /Invalid offline/);
    assert.throws(() => activeRun(activeFixture(), (_, trusted) => { trusted[part] = hash('stale'); }), /Invalid offline/);
  }
});

function useMonitor({ inputs, host, observer }, sandboxId) {
  Object.assign(inputs, { scope: 'disconnected-sandbox-only', sandboxId, supervisor: 'monitor-v1', network: false });
  delete host.connectClosed;
  delete host.connectExit;
  delete host.absentAfterConnect;
  host.absentAfterStop = true;
  Object.assign(observer, { submitted: true, connectClosed: true, connectExit: 0, connectStreams: true });
}

function monitoredRun(active, edit = () => {}, changeTrust = () => {}) {
  const item = active ? activeFixture() : stopFixture();
  useMonitor(item, id(3));
  edit(item);
  return (active ? activeRun : stopRun)(item, (_, trusted) => {
    trusted.sandboxId = id(3);
    changeTrust(trusted);
  });
}

test('disconnected owner stops bind the planned guest to an independent trusted ID', () => {
  for (const active of [false, true]) {
    const make = active ? activeFixture : stopFixture;
    const run = active ? activeRun : stopRun;
    assert.deepEqual(monitoredRun(active), run(make()));
    for (const change of [
      t => { delete t.sandboxId; }, t => { t.sandboxId = undefined; }, t => { t.sandboxId = id(4); },
    ]) assert.throws(() => monitoredRun(active, undefined, change), /Invalid offline/);
    assert.throws(() => run(make(), (_, t) => { t.sandboxId = id(3); }), /Invalid offline/);
    for (const [key, wrong] of Object.entries({
      scope: 'other', supervisor: 'monitor-v2', network: 0, sandboxId: id(4),
    })) {
      assert.throws(() => monitoredRun(active, x => { delete x.inputs[key]; }), /Invalid offline/, key);
      assert.throws(() => monitoredRun(active, x => { x.inputs[key] = wrong; }), /Invalid offline/, key);
      const historical = make();
      historical.inputs[key] = key === 'scope' ? 'disconnected-sandbox-only' : wrong;
      assert.throws(() => run(historical), /Invalid offline/, key);
    }
    for (const edit of [
      x => { x.inputs.network = true; }, x => { x.host.sandboxId = id(4); },
      x => { x.guest.sandboxId = id(4); }, x => { x.observer.seenId = id(4); },
    ]) assert.throws(() => monitoredRun(active, edit), /Invalid offline/);
  }
});

test('only the monitor can attest to a clean connection close, without fallback or extra fields', () => {
  for (const active of [false, true]) {
    for (const [part, fields] of Object.entries({
      host: ['absentAfterStop'], observer: ['submitted', 'connectClosed', 'connectExit', 'connectStreams'],
    })) {
      for (const key of fields) {
        const label = part + '.' + key;
        assert.throws(() => monitoredRun(active, x => { delete x[part][key]; }), /Invalid offline/, label);
        for (const bad of [false, 1, '0', 'true', null]) {
          assert.throws(() => monitoredRun(active, x => { x[part][key] = bad; }), /Invalid offline/, label);
        }
      }
      for (const key of ['fallbackStop', 'error', 'unexpected']) {
        assert.throws(() => monitoredRun(active, x => { x[part][key] = false; }), /Invalid offline/, key);
      }
    }
    for (const key of ['connectClosed', 'connectExit', 'absentAfterConnect']) {
      assert.throws(() => monitoredRun(active, x => { x.host[key] = key === 'connectExit' ? 0 : true; }), /Invalid offline/);
    }
    assert.throws(() => monitoredRun(active, x => { x.observer.absentAfterStop = true; }), /Invalid offline/);
  }
  for (const edit of [
    x => { x.observer.guestPin = hash('stale'); }, x => { x.witness.sandboxId = id(4); },
    x => { x.post.sandboxId = id(4); }, x => { x.post.connectClosed = false; },
    x => { x.post.observerPin = hash('stale'); }, x => { x.post.guestPin = hash('stale'); },
  ]) assert.throws(() => monitoredRun(true, edit), /Invalid offline/);
});

const windowsUtc = ms => new Date(ms).toISOString().replace('Z', '0000Z');

function bindEvidence(run, key, bytes) {
  run.data[key] = bytes;
  run.trusted[key] = hash(bytes);
}

function addMonitorEvidence(run, role, attempt, sandboxId) {
  const { startedMs, closedMs } = run.trusted;
  const monitorPin = hash(role + ' monitor script');
  Object.assign(run.trusted, { sandboxId, monitor: monitorPin });
  bindEvidence(run, 'outer', Buffer.from(JSON.stringify({
    attempt, sandboxId, monitorPin, recovered: false, settled: true, startMs: startedMs,
    monitorExit: 0, streamsClosed: true, verified: true, monitorClosed: true, endMs: closedMs,
  })));
  bindEvidence(run, 'postRaw', Buffer.from(JSON.stringify({
    attempt, sandboxId, sameGuestAbsent: true, trialLockFree: true, checkedUtc: windowsUtc(closedMs + 100),
  }) + '\r\n'));
  if (role === 'interruption') bindEvidence(run, 'creatorOutput', Buffer.from('active-owner-v1 16 32 64 1100\n'));
}

function compareStops(edit, changeTrust = () => {}, monitored = {}, retained = false,
                      verify = verifyOwnerStopComparison, direct = false) {
  const control = stopFixture(), interruption = activeFixture();
  control.guest.timestampUtc = '2024-01-01T00:00:01.0123456Z';
  const { inputs, guest, host, observer, post, witness } = interruption;
  if (retained) inputs.heldForecast.retainedReader = hash('retained creator reader');
  const ids = { attempt: id(6), sandboxId: id(7) };
  inputs.attempt = ids.attempt;
  for (const part of [host, guest, post, witness]) Object.assign(part, ids);
  Object.assign(observer, { attempt: ids.attempt, seenId: ids.sandboxId });
  inputs.guest.sha256 = host.adminPin = hash('active guest');
  inputs.host.sha256 = observer.driverPin = hash('active host');
  inputs.sourceSet = hash('active sources');
  const packageFor = item => {
    const active = item === interruption;
    const result = offlinePackageFixture(({ phase, heldForecast, rows, plan }) => {
      if (phase === 'images') Object.assign(heldForecast, item.inputs.heldForecast);
      if (phase === 'builds' && active) {
        rows['origin-guest.exe'].sourceFiles.push({ sha256: item.inputs.heldForecast.observationHeader });
        if (retained) rows['origin-guest.exe'].sourceFiles.push({ sha256: inputs.heldForecast.retainedReader });
      }
      if (phase === 'plan') {
        const { attempt, guest, host, sourceSet, overlay } = item.inputs;
        Object.assign(plan, { attempt, guest, host, sourceSet });
        if (!direct) plan.overlay = overlay;
        item.inputs = plan;
        const sandboxId = active ? monitored.interruption : monitored.control;
        if (sandboxId) useMonitor(item, sandboxId);
      }
    }, { attempt: item.inputs.attempt, request: direct ? (active ? 'before-ack' : 'after-release') : '' });
    if (active) result.trusted.observation = item.inputs.heldForecast.observationHeader;
    if (active && retained) result.trusted.retainedReader = inputs.heldForecast.retainedReader;
    return result;
  };
  const before = packageFor(control), after = packageFor(interruption);
  const packages = direct ? offlineAttemptOwnerPackages(before, after, fixtureTools) : offlineOwnerPackages(before, after);
  witness.creatorPin = interruption.inputs.files['origin-guest.exe'][0].sha256;
  edit?.(interruption, control);
  const first = stopBytes(control, 0, direct), second = stopBytes(interruption, 3000, direct);
  // For negative semantic cases re-pin both modified plans so the
  // assertion exercises the field comparison rather than just the hash.
  const trusted = { control: first.trusted, interruption: second.trusted,
    packages: edit ? { ...packages, control: first.trusted.inputs, interruption: second.trusted.inputs } : packages };
  const runs = { control: first, interruption: second };
  if (retained) second.trusted.retainedReader = inputs.heldForecast.retainedReader;
  for (const [role, sandboxId] of Object.entries(monitored)) {
    const item = role === 'control' ? control : interruption;
    addMonitorEvidence(runs[role], role, item.inputs.attempt, sandboxId);
  }
  if (retained && monitored.interruption)
    bindEvidence(second, 'creatorOutput', Buffer.from('active-owner-v2 16 32 64 1100\n'));
  changeTrust(trusted, runs);
  return verify(first.data, second.data, trusted);
}

test('only paired v2 evidence with the independently pinned reader attests to the later journal read', () => {
  const both = { control: id(3), interruption: id(7) };
  const run = (change, monitored = both) =>
    compareStops(undefined, change, monitored, true, verifyRetainedOwnerStopComparison);
  assert.deepEqual(run(), { ...compareStops(), retainedJournalReadBack: true });
  assert.throws(() => run(undefined, {}), /Invalid offline/);
  assert.throws(() => compareStops(undefined, undefined, both, true), /Invalid offline/);
  assert.throws(() => compareStops(undefined, undefined, both, false, verifyRetainedOwnerStopComparison),
    /Invalid offline/);
  for (const role of ['packages', 'interruption']) {
    for (const value of [undefined, hash('different reader'), hash('observation header')]) {
      assert.throws(() => run(trusted => {
        const copy = { ...trusted[role], retainedReader: value };
        if (value === undefined) delete copy.retainedReader;
        trusted[role] = copy;
      }), /Invalid offline/);
    }
  }
  for (const line of ['active-owner-v1 16 32 64 1100\n', 'active-owner-v2 16 32 65 1100\n']) {
    assert.throws(() => run((_, runs) => bindEvidence(runs.interruption, 'creatorOutput', Buffer.from(line))),
      /Invalid (active owner|offline)/);
  }
  const single = activeFixture();
  single.inputs.heldForecast.retainedReader = hash('retained creator reader');
  assert.throws(() => activeRun(single), /Invalid offline/);
});

test('profile evidence is mandatory and stable across each refused restart, independent of the other run', () => {
  const both = { control: id(3), interruption: id(7) };
  const run = (edit, verify = verifyProfiledOwnerStopComparison, change) =>
    compareStops((interruption, control) => {
      for (const [item, state] of [[control, 'absent'], [interruption, 'retained-unloaded']]) {
        Object.assign(item.guest, { schema: 3, profileBefore: state, profileState: state });
      }
      edit?.({ control: control.guest, interruption: interruption.guest });
    }, change, both, true, verify);
  const first = (data, _, trusted) => verifyProfiledLastOwnerStop(data, trusted.control);
  assert.equal(run(undefined, first).profileState, 'absent');
  assert.deepEqual(run().profiles, { control: 'absent', interruption: 'retained-unloaded' });
  assert.throws(() => run(undefined, verifyRetainedOwnerStopComparison), /Invalid offline/);
  assert.throws(() => compareStops(undefined, undefined, both, true, verifyProfiledOwnerStopComparison),
    /Invalid offline/);
  assert.throws(() => run(undefined, first, t => { delete t.control.postRaw; }), /Invalid offline/);
  for (const role of Object.keys(both)) {
    for (const change of [
      g => { delete g.profileBefore; }, g => { delete g.profileState; },
      g => { g.profileBefore = g.profileState === 'absent' ? 'retained-unloaded' : 'absent'; },
      g => { g.schema = 2; }, g => { g.profileState = g.profileBefore = 'unknown'; },
      g => { g.profileState = g.profileBefore = ['absent']; },
    ]) assert.throws(() => run(items => change(items[role])), /Invalid offline/);
  }
});

function attemptPair(edit, change, verify = verifyAttemptOwnerStopComparison) {
  return compareStops((after, before) => {
    for (const trial of [before, after]) Object.assign(trial.guest,
      { schema: 3, profileBefore: 'retained-unloaded', profileState: 'retained-unloaded' });
    edit?.({ before, after });
  }, change, { control: id(3), interruption: id(7) }, true, verify, true);
}

test('active guest observations cannot authorize host cleanup or another delivery', () => {
  const run = edit => attemptPair(edit, undefined, verifyAttemptRecoveryEvidence);
  const { pair, guest, host } = run();
  assert.deepEqual(pair, attemptPair());
  assert.deepEqual(guest, {
    stage: 'last-owner-before-forecast-ack', bothPermitsGone: true, originalBlocksRetained: true,
    originalGroupEmpty: true, accountDisabled: true, profileState: 'retained-unloaded',
    journalUnchanged: true, accessUnchanged: true, requestRetained: true, restartRefused: true,
  });
  assert.deepEqual(host, {
    recoveryVerified: false, cleanupAuthorized: false, redeliveryAllowed: false,
    missing: [
      'trusted-baseline-outside-run-roots', 'original-resource-identities',
      'both-permits-absent', 'original-blocks-retained', 'processes-closed',
      'account-removed', 'profile-absent', 'owned-files-removed',
    ],
  });
  const absent = run(({ after }) => { after.guest.profileBefore = after.guest.profileState = 'absent'; });
  assert.equal(absent.guest.profileState, 'absent');
  assert.deepEqual(absent.host, host);
});

test('recovery evidence needs both pinned trials and rejects contradictory or extra claims', () => {
  const run = (edit, change) => attemptPair(edit, change, verifyAttemptRecoveryEvidence);
  for (const key of ['originalBlockPair', 'bothPermitsGone', 'blocksRechecked', 'accountDisabled']) {
    assert.throws(() => run(({ after }) => { after.witness[key] = false; }), /Invalid offline/, key);
  }
  for (const edit of [
    ({ before }) => { before.guest.restartRefused = false; },
    ({ after }) => { after.guest.requestRetained = false; },
    ({ after }) => { after.guest.journalUnchanged = false; },
    ({ after }) => { after.guest.originalGroupEmpty = false; },
    ({ after }) => { after.guest.accountRemoved = true; },
    ({ after }) => { after.host.recoveryVerified = true; },
  ]) assert.throws(() => run(edit), /Invalid offline/);
  assert.throws(() => run(undefined, t => { delete t.control.postRaw; }), /Invalid offline/);
});

test('direct package receipts bind both observers and hosts to the actual guest bytes', () => {
  const run = attemptPair;
  const first = (data, _, trusted) => verifyAttemptControlStop(data, trusted.control, trusted.packages);
  assert.equal(run(undefined, undefined, first).profileState, 'retained-unloaded');
  assert.deepEqual(run().profiles, { control: 'retained-unloaded', interruption: 'retained-unloaded' });
  assert.throws(() => run(undefined, undefined, verifyProfiledOwnerStopComparison), /Invalid offline/);
  for (const label of ['before', 'after']) {
    for (const key of ['host', 'observer']) {
      for (const pin of [undefined, hash('other guest')]) {
        assert.throws(() => run(runs => { runs[label][key].guestPin = pin; }), /Invalid offline/);
      }
    }
    for (const edit of [
      x => { x.inputs.overlay = hash('historical'); }, x => { x.guest.profileState = 'unknown'; },
      x => { x.guest.usedAccountClosed = false; }, x => { x.guest.accessUnchanged = false; },
      x => { x.observer.guestAbsent = false; }, x => { x.host.guestClosed = false; },
    ]) assert.throws(() => run(runs => edit(runs[label])), /Invalid offline/);
  }
  for (const verify of [first, verifyAttemptOwnerStopComparison]) {
    for (const key of ['interruption', 'observation', 'retainedReader', 'payload']) {
      for (const value of [undefined, 'incomplete', 'control']) {
        assert.throws(() => run(undefined, t => {
          t.packages = { ...t.packages, [key]: value === 'control' ? t.packages.control : value };
          if (value === undefined) delete t.packages[key];
        }, verify), /Invalid offline/);
      }
    }
    for (const edit of [
      t => { t.packages = { scope: t.packages.scope, control: t.packages.control }; },
      t => { t.packages = { ...t.packages, overlay: hash('legacy') }; },
      t => { t.packages = { ...t.packages, scope: undefined }; },
      t => { t.packages = { ...t.packages, control: t.interruption.inputs }; },
      t => { delete t.control.postRaw; },
    ]) assert.throws(() => run(undefined, edit, verify), /Invalid offline/);
  }
});

test('a pair cannot mix historical and monitor-owned connections in either order', () => {
  const both = { control: id(3), interruption: id(7) };
  assert.deepEqual(compareStops(undefined, undefined, both), compareStops());
  for (const [role, sandboxId] of Object.entries(both)) {
    assert.throws(() => compareStops(undefined, undefined, { [role]: sandboxId }), /Invalid offline/);
    assert.throws(() => compareStops(undefined, t => { delete t[role].sandboxId; }, both), /Invalid offline/);
  }
});

function monitoredPair(change) {
  return compareStops(undefined, (_, runs) => change(runs), { control: id(3), interruption: id(7) });
}

// Keep the updated bytes authenticated so each case reaches its semantic check.
function reviseEvidence(run, key, fields) {
  const record = JSON.parse(run.data[key].toString('utf8'));
  Object.assign(record, fields);
  bindEvidence(run, key, Buffer.from(JSON.stringify(record) + (key === 'postRaw' ? '\r\n' : '')));
}

test('both monitored runs require their own original evidence and independently pinned monitor', () => {
  for (const role of ['control', 'interruption']) {
    const keys = role === 'control' ? ['outer', 'postRaw'] : ['outer', 'postRaw', 'creatorOutput'];
    for (const key of keys) {
      for (const part of ['data', 'trusted']) {
        assert.throws(() => monitoredPair(runs => { delete runs[role][part][key]; }), /Invalid offline/, role + '.' + key);
      }
      assert.throws(() => monitoredPair(runs => { runs[role].trusted[key] = hash('stale'); }), /Invalid offline/);
    }
    assert.throws(() => monitoredPair(runs => { delete runs[role].trusted.monitor; }), /Invalid offline/);
    for (const key of ['outer', 'postRaw']) {
      assert.throws(() => monitoredPair(runs => {
        const other = role === 'control' ? 'interruption' : 'control';
        bindEvidence(runs[role], key, runs[other].data[key]);
      }), /Invalid offline/);
    }
  }
  assert.throws(() => monitoredPair(({ control, interruption }) => {
    interruption.trusted.monitor = control.trusted.monitor;
    reviseEvidence(interruption, 'outer', { monitorPin: control.trusted.monitor });
  }), /Invalid offline/);
});

test('a re-pinned recovery, incomplete closure or mismatched Windows readback fails either run', () => {
  for (const role of ['control', 'interruption']) {
    for (const [key, changes] of Object.entries({
      outer: { attempt: id(8), sandboxId: id(9), monitorPin: hash('other'), monitorExit: 1,
        recovered: true, settled: false, streamsClosed: false, verified: 1, monitorClosed: undefined, forced: false },
      postRaw: { attempt: id(8), sandboxId: id(9), sameGuestAbsent: false, trialLockFree: 1,
        checkedUtc: undefined, unexpected: false },
    })) {
      for (const [field, value] of Object.entries(changes)) {
        assert.throws(() => monitoredPair(runs => reviseEvidence(runs[role], key, { [field]: value })),
          /Invalid offline/, role + '.' + key + '.' + field);
      }
    }
    for (const ending of ['', '\n', '\r\n\r\n']) {
      assert.throws(() => monitoredPair(runs => {
        const run = runs[role];
        bindEvidence(run, 'postRaw', Buffer.from(run.data.postRaw.toString().slice(0, -2) + ending));
      }), /Invalid offline/);
    }
  }
});

test('Windows readbacks are strictly after closure and the first precedes the second start', () => {
  for (const role of ['control', 'interruption']) {
    const duration = ms => compareStops((interruption, control) => {
      (role === 'control' ? control : interruption).observer.durationMs = ms;
    }, undefined, { control: id(3), interruption: id(7) });
    assert.equal(duration(2000).guests, 2);
    assert.throws(() => duration(2001), /Invalid offline/);
    for (const field of ['startMs', 'endMs']) {
      assert.throws(() => monitoredPair(runs => {
        const run = runs[role];
        const edge = field === 'startMs' ? run.trusted.startedMs : run.trusted.closedMs;
        reviseEvidence(run, 'outer', { [field]: edge + 1 });
      }), /Invalid offline/);
    }
    for (const shift of [0, -1]) {
      assert.throws(() => monitoredPair(runs => {
        const run = runs[role];
        reviseEvidence(run, 'postRaw', { checkedUtc: windowsUtc(run.trusted.closedMs + shift) });
      }), /Invalid offline/);
    }
  }
  const gap = shift => monitoredPair(({ control, interruption }) => {
    reviseEvidence(control, 'postRaw', { checkedUtc: windowsUtc(interruption.trusted.startedMs + shift) });
  });
  assert.equal(gap(-1).guests, 2);
  for (const shift of [0, 1]) assert.throws(() => gap(shift), /Invalid offline/);
});

test('the original creator bytes must agree with all four independent witness offsets', () => {
  const sameTick = compareStops(x => { x.witness.withdrawnMs = 32; }, (_, { interruption }) => {
    bindEvidence(interruption, 'creatorOutput', Buffer.from('active-owner-v1 16 32 32 1100\n'));
  }, { control: id(3), interruption: id(7) });
  assert.equal(sameTick.interruption.withdrawnMs, 32);
  for (const row of ['15 32 64 1100', '16 33 64 1100', '16 32 65 1100', '16 32 64 1101', '16 32 64 1100\r']) {
    assert.throws(() => monitoredPair(({ interruption }) => {
      bindEvidence(interruption, 'creatorOutput', Buffer.from('active-owner-v1 ' + row + '\n'));
    }), /Invalid (offline|active owner output)/, row);
  }
});

test('compare fresh attempts on the same application without conflating the two recoveries', () => {
  const pair = compareStops();
  assert.equal(pair.guests, 2);
  assert.equal(pair.control, 'last-owner-after-permit-release');
  assert.equal(pair.interruption.stage, 'last-owner-before-forecast-ack');
  assert.equal(pair.interruption.recovery, 'guest-disposal');
  assert.equal(pair.payload, offlinePackageFixture().trusted.payload);
  for (const key of ['control', 'interruption', 'observation']) {
    assert.throws(() => compareStops(undefined, t => { t.packages = { ...t.packages, [key]: hash('other') }; }), /Invalid offline/);
  }
  assert.throws(() => compareStops(undefined, t => { delete t.packages; }), /Invalid offline/);
  for (const key of ['manifest', 'overlay']) {
    assert.throws(() => compareStops(x => { x.inputs[key] = hash('different'); }), /Invalid offline/);
  }
  assert.throws(() => compareStops((x, y) => {
    x.inputs.host.sha256 = x.observer.driverPin = y.inputs.host.sha256;
  }), /Invalid offline/);
  assert.throws(() => compareStops((x, y) => {
    x.inputs.guest.sha256 = x.host.adminPin = y.inputs.guest.sha256;
  }), /Invalid offline/);
  for (const name of Object.keys(activeFixture().inputs.files)) {
    assert.throws(() => compareStops((current, control) => {
      const file = current.inputs.files[name];
      const other = control.inputs.files[name];
      const replacement = file[0].sha256 === other[0].sha256 ? hash('changed') : other[0].sha256;
      for (const copy of file) copy.sha256 = replacement;
      current.witness.creatorPin = current.inputs.files['origin-guest.exe'][0].sha256;
    }), /Invalid offline/, name);
  }
  for (const key of ['attempt', 'sandboxId']) {
    for (const other of ['attempt', 'sandboxId']) {
      assert.throws(() => compareStops((x, y) => {
        const duplicate = y.guest[other];
        for (const part of [x.guest, x.host, x.witness, x.post]) part[key] = duplicate;
        if (key === 'attempt') x.observer.attempt = x.inputs.attempt = duplicate;
        else x.observer.seenId = duplicate;
      }), /Invalid offline/);
    }
  }
  for (const overlap of [0, 1]) {
    assert.throws(() => compareStops(undefined, t => {
      t.control.closedMs = t.interruption.startedMs + overlap;
    }), /Invalid offline/);
  }
});

test('last owner loss proves refusal and disposal without claiming account removal', () => {
  for (const text of [true, false]) {
    const item = stopFixture();
    item.guest.aclTextMatch = text;
    assert.deepEqual(stopRun(item), { restartRefused: true, requestRetained: true, recovery: 'guest-disposal' });
  }
});

test('every positive stop and observation flag is required even with freshly pinned receipts', () => {
  for (const [part, record] of Object.entries(stopFixture())) {
    for (const [key, value] of Object.entries(record)) {
      if (value !== true) continue;
      const item = stopFixture();
      item[part][key] = false;
      assert.throws(() => stopRun(item), /Invalid offline/, part + '.' + key);
    }
  }
});

test('rejects a different phase, mixed observations, ambiguous cleanup or missing file', () => {
  for (const edit of [
    x => { x.inputs.heldForecast.traffic = true; },
    x => { x.inputs.heldForecast.stage = 'during-permit'; },
    x => { x.inputs.heldForecast.witnessLoss = false; },
    x => { x.inputs.files['origin-guest.exe'][1].sha256 = hash('other'); },
    x => { delete x.inputs.files['account-field.exe']; },
    x => { x.guest.purpose = 'tahtiapuri-offline-account-closure'; },
    x => { x.guest.code = 0; }, x => { x.guest.aclTextMatch = 1; },
    x => { x.guest.accountRemoved = true; }, x => { x.host.cleanupVerified = true; },
    x => { x.guest.timestampUtc = '2024-01-01T00:00:05.0000000Z'; },
    x => { x.observer.seenId = id(4); }, x => { x.observer.attempt = id(5); },
    ...['hostPin', 'driverPin', 'inputsPin'].map(k => x => { x.observer[k] = hash('different'); }),
    x => { x.observer.pendingMs = x.observer.callerEndMs; }, x => { x.observer.callerExit = 0; },
    x => { x.observer.driverExit = 1; }, x => { x.observer.callerForced = true; },
  ]) {
    const item = stopFixture();
    edit(item);
    assert.throws(() => stopRun(item), /Invalid offline/);
  }
  for (const key of ['host', 'inputs', 'observer', 'guest']) {
    assert.throws(() => stopRun(stopFixture(), (_, trusted) => { trusted[key] = hash(key); }), /Invalid offline/);
  }
});

function run(edit = () => {}, alter = () => {}) {
  const first = fixture(false), second = fixture(true);
  edit(first, second);
  const cancel = encode(first), proceed = encode(second);
  const trusted = { cancel: pins(cancel, 0), proceed: pins(proceed, 3000) };
  alter(cancel, proceed, trusted);
  return verifyPayloadPair(cancel, proceed, trusted);
}

test('counts five controls separately from a single package run', () => {
  assert.deepEqual(run(), { controls: 5, packageTrials: 1, guests: 2 });
});

function ownerFixtures() {
  const intact = fixture(true), altered = fixture(false);
  delete intact.guest.preflightReleased;
  Object.assign(intact.guest, {
    startupReleased: true, catalogInitiallyFree: true, catalogHeldAtEnrollment: true,
    catalogHeldAtReservation: true, timestampUtc: '2024-01-01T00:00:01.0123456Z',
  });
  altered.inputs.files = structuredClone(intact.inputs.files);
  altered.inputs.control = altered.host.control = 'owner-refusal';
  altered.inputs.guest.sha256 = altered.host.adminPin = hash('refusal');
  altered.guest = {
    schema: 1, purpose: 'tahtiapuri-offline-owner-refusal', code: 1, stage: 'complete',
    attempt: id(1), sandboxId: id(2), timestampUtc: '2024-01-01T00:00:04.0123456Z',
    fresh: true, protected: true, startupReleased: true, catalogInitiallyFree: true,
    digestRefused: true, noEnrollment: true, catalogReleased: true, processClosed: true,
    slotsRemoved: true, noRemainingImage: true, removed: true, controlFilesRemoved: true,
    proofRootReleased: true, closeAbsent: true,
  };
  return { intact, altered };
}

function ownerRun(edit = () => {}, alter = () => {}) {
  const { intact, altered } = ownerFixtures();
  edit(intact, altered);
  const a = encode(intact), b = encode(altered);
  const trusted = { intact: pins(a, 0), altered: pins(b, 3000) };
  alter(trusted);
  return verifyOwnerPayloadPair(a, b, trusted);
}

function privateRun(edit = () => {}, verify = verifyPrivatePayloadPair) {
  const { intact, altered } = ownerFixtures();
  const { inputs, host, guest } = altered;
  inputs.control = host.control = 'private-refusal';
  guest.purpose = 'tahtiapuri-offline-private-refusal';
  delete host.cleanupVerified;
  host.denialVerified = true;
  for (const key of ['digestRefused', 'noEnrollment', 'catalogReleased', 'slotsRemoved', 'controlFilesRemoved']) {
    delete guest[key];
  }
  Object.assign(guest, {
    enrolled: true, disabledAtEnrollment: true, catalogHeldAtEnrollment: true, ownerAccessGranted: true,
    requestAbsentBefore: true, peersReserved: true, catalogHeldAtReservation: true, privateRestricted: true,
    requestAbsentAtL: true, privateRefused: true, ownerAccessRevoked: true, disabledAfterRefusal: true,
    reservationOnly: true,
  });
  edit(altered, intact);
  const a = encode(intact), b = encode(altered);
  return verify(a, b, { intact: pins(a, 0), restricted: pins(b, 3000) });
}

function recoveredRun(edit = () => {}, verify = verifyRecoveredPayloadPair) {
  return privateRun((b, a) => {
    b.inputs.control = b.host.control = 'private-recovery';
    b.inputs.guest.sha256 = b.host.adminPin = hash('recovery');
    delete b.host.denialVerified;
    b.host.cleanupVerified = true;
    Object.assign(b.guest, {
      purpose: 'tahtiapuri-offline-private-recovery', code: 2713, slotsRemoved: true,
      controlFilesRemoved: true, reservationClosed: true, recoveryComplete: true, baselineAbsent: true,
      profileKeyGone: true, profileHiveGone: true, profileCopyGone: true, profileAbsent: true,
      accountRemoved: true, ownedProfileDeleted: false, profileNotCreated: true,
    });
    edit(b, a);
  }, verify);
}

test('requires a precise post-enrollment refusal and disposal of the second guest', () => {
  assert.deepEqual(privateRun(), { controls: 1, packageTrials: 1, guests: 2, recovery: 'guest-disposal' });
  for (const key of ['privateRestricted', 'privateRefused', 'reservationOnly', 'disabledAfterRefusal',
    'ownerAccessRevoked', 'requestAbsentAtL', 'closeAbsent', 'proofRootReleased']) {
    assert.throws(() => privateRun(b => { delete b.guest[key]; }));
  }
  for (const key of ['denialVerified', 'guestClosed', 'connectClosed', 'absentAfterConnect']) {
    assert.throws(() => privateRun(b => { b.host[key] = false; }));
  }
  assert.throws(() => privateRun(b => { b.inputs.sourceSet = hash('other'); }));
  assert.throws(() => privateRun(b => { b.guest.code = 0; }));
});

test('never credits a discarded guest with account recovery or a released request', () => {
  for (const key of ['accountRemoved', 'controlFilesRemoved', 'profileAbsent', 'recoveryComplete',
    'baselineAbsent', 'requestObservedAfterL', 'noEnrollment', 'digestRefused']) {
    assert.throws(() => privateRun(b => { b.guest[key] = true; }));
  }
  assert.throws(() => privateRun(b => { b.host.cleanupVerified = true; }));
});

test('requires one explicit profile outcome before guest disposal', () => {
  const verified = { controls: 1, packageTrials: 1, guests: 2, recovery: 'verified-before-disposal' };
  assert.deepEqual(recoveredRun(), verified);
  assert.deepEqual(recoveredRun(b => {
    b.guest.ownedProfileDeleted = true;
    b.guest.profileNotCreated = false;
  }), verified);
  for (const key of ['ownedProfileDeleted', 'profileNotCreated']) {
    assert.throws(() => recoveredRun(b => { delete b.guest[key]; }));
    for (const value of [0, 1, 'false', null]) {
      assert.throws(() => recoveredRun(b => { b.guest[key] = value; }));
    }
  }
  for (const value of [true, false]) {
    assert.throws(() => recoveredRun(b => { b.guest.ownedProfileDeleted = b.guest.profileNotCreated = value; }));
  }
});

test('distinguishes verified in-guest recovery from disposal and requires the same seven inputs', () => {
  assert.throws(() => privateRun(undefined, verifyRecoveredPayloadPair));
  assert.throws(() => recoveredRun(undefined, verifyPrivatePayloadPair));
  for (const field of ['slotsRemoved', 'controlFilesRemoved', 'reservationClosed', 'recoveryComplete',
    'baselineAbsent', 'profileKeyGone', 'profileHiveGone', 'profileCopyGone', 'profileAbsent', 'accountRemoved',
    'privateRefused', 'disabledAfterRefusal', 'reservationOnly', 'ownerAccessRevoked']) {
    assert.throws(() => recoveredRun(b => { delete b.guest[field]; }));
    assert.throws(() => recoveredRun(b => { b.guest[field] = false; }));
  }
  for (const code of [0, 1, 2712, '2713']) assert.throws(() => recoveredRun(b => { b.guest.code = code; }));
  assert.throws(() => recoveredRun(b => { b.host.denialVerified = true; }));
  assert.throws(() => recoveredRun(b => { delete b.host.cleanupVerified; }));
  assert.throws(() => recoveredRun((b, a) => { a.guest.beforeJVerified = false; }));
  for (const name of Object.keys(fixture(true).inputs.files)) {
    assert.throws(() => recoveredRun(b => { for (const entry of b.inputs.files[name]) entry.sha256 = hash('other'); }));
  }
});

function transferredRun(edit = () => {}, verify = verifyTransferredPayloadPair) {
  return recoveredRun((restricted, intact) => {
    for (const { guest } of [intact, restricted]) {
      guest.ownerTransferred = true;
      guest.childReadBack = true;
    }
    edit(restricted, intact);
  }, verify);
}

test('requires owner transfer and child readback in both runs and rejects mixed receipt versions', () => {
  assert.deepEqual(transferredRun(), {
    controls: 1, packageTrials: 1, guests: 2, recovery: 'verified-before-disposal', transfer: 'owner',
  });
  assert.throws(() => recoveredRun(undefined, verifyTransferredPayloadPair));
  assert.throws(() => transferredRun(undefined, verifyRecoveredPayloadPair));
  for (const index of [0, 1]) {
    const mixed = (...runs) => {
      delete runs[index].guest.ownerTransferred;
      delete runs[index].guest.childReadBack;
    };
    assert.throws(() => transferredRun(mixed));
    assert.throws(() => transferredRun(mixed, verifyRecoveredPayloadPair));
    for (const key of ['ownerTransferred', 'childReadBack']) {
      assert.throws(() => transferredRun((...runs) => { delete runs[index].guest[key]; }));
      for (const value of [false, 1, 'true', null]) {
        assert.throws(() => transferredRun((...runs) => { runs[index].guest[key] = value; }));
      }
    }
  }
});

test('transfer does not replace account recovery, guest closure or the seven-file comparison', () => {
  assert.throws(() => transferredRun(b => { delete b.guest.baselineAbsent; }));
  assert.throws(() => transferredRun(b => { b.guest.code = 1; }));
  assert.throws(() => transferredRun(b => { b.guest.ownedProfileDeleted = true; }));
  assert.throws(() => transferredRun(b => { b.host.cleanupVerified = false; }));
  assert.throws(() => transferredRun((b, a) => { delete a.guest.beforeJVerified; }));
  for (const name of Object.keys(fixture(true).inputs.files)) {
    assert.throws(() => transferredRun(b => { for (const entry of b.inputs.files[name]) entry.sha256 = hash('other'); }));
  }
});

test('requires a separate owner refusal with the same seven verified inputs', () => {
  assert.deepEqual(ownerRun(), { controls: 1, packageTrials: 1, guests: 2 });
  for (const name of Object.keys(fixture(true).inputs.files)) {
    assert.throws(() => ownerRun((a, b) => {
      for (const entry of b.inputs.files[name]) entry.sha256 = hash('different');
    }));
  }
  assert.throws(() => ownerRun((a, b) => { a.host.sandboxId = a.guest.sandboxId = b.host.sandboxId; }));
  assert.throws(() => ownerRun(undefined, t => { t.altered.startedMs = t.intact.closedMs; }));
});

test('an early startup receipt, error exit or incomplete cleanup cannot establish an owner check', () => {
  for (const key of ['catalogInitiallyFree', 'startupReleased', 'catalogHeldAtEnrollment', 'catalogHeldAtReservation']) {
    assert.throws(() => ownerRun(a => { a.guest[key] = false; }));
  }
  for (const key of ['catalogReleased', 'digestRefused', 'noEnrollment', 'processClosed', 'slotsRemoved']) {
    assert.throws(() => ownerRun((a, b) => { delete b.guest[key]; }));
  }
  for (const code of [0, 2, 1223, '1']) {
    assert.throws(() => ownerRun((a, b) => { b.guest.code = code; }));
  }
  assert.throws(() => ownerRun((a, b) => { b.guest.enrolled = true; }));
  assert.throws(() => ownerRun(a => { a.guest.preflightReleased = true; }));
});

test('requires a distinct millisecond on both sides of each guest receipt', () => {
  for (const [runName, offset] of [['cancel', 1012], ['proceed', 4012]]) {
    const withBounds = (before, after) => run(undefined, (a, b, t) => {
      t[runName].startedMs = start + offset - before;
      t[runName].closedMs = start + offset + after;
    });
    assert.doesNotThrow(() => withBounds(1, 1));
    for (const shift of [0, -1, 0.1]) {
      assert.throws(() => withBounds(shift, 1));
      assert.throws(() => withBounds(1, shift));
    }
  }
});

test('rejects mismatched builds, different attempts and reused or overlapping guests', () => {
  for (const key of ['manifest', 'overlay', 'sourceSet']) {
    assert.throws(() => run(a => { a.inputs[key] = hash('another'); }));
  }
  for (const file of Object.keys(fixture(false).inputs.files)) {
    assert.throws(() => run(a => { for (const row of a.inputs.files[file]) row.sha256 = hash('another'); }));
  }
  for (const edit of [
    (a, b) => { a.host.sandboxId = a.guest.sandboxId = b.host.sandboxId; },
    a => { a.inputs.attempt = a.host.attempt = a.guest.attempt = id(4); },
    (a, b) => { a.inputs.guest.sha256 = a.host.adminPin = b.host.adminPin; },
    (a, b) => { a.inputs.files['account-field.exe'] = b.inputs.files['account-field.exe']; },
    (a, b) => { b.inputs.files['desktop-fmi-worker.exe'][1].sha256 = hash('changed'); },
    a => { a.host.availableKiB--; },
    a => { a.guest.timestampUtc = '2024-01-01T00:00:04.0123456Z'; },
    a => { a.guest.timestampUtc = '2024-02-31T00:00:01.0123456Z'; },
  ]) assert.throws(() => run(edit));
  for (const shift of [0, 1]) {
    assert.throws(() => run(undefined, (a, b, t) => { t.cancel.closedMs = t.proceed.startedMs + shift; }));
  }
});

test('requires every receipt field, including cleanup and refusal observations', () => {
  for (const proceed of [true, false]) {
    for (const part of ['host', 'guest']) {
      const fields = fixture(proceed)[part];
      for (const key of Object.keys(fields)) {
        const modify = change => run((a, b) => change((proceed ? b : a)[part]));
        assert.throws(() => modify(row => { delete row[key]; }), key);
        if (fields[key] === true) {
          for (const invalid of [false, 1, 'true']) assert.throws(() => modify(row => { row[key] = invalid; }), key);
        }
      }
      assert.throws(() => run((a, b) => { (proceed ? b : a)[part].error = ''; }));
    }
  }
});

test('rejects changed bytes, duplicate keys and oversized or malformed private data', () => {
  for (const part of ['inputs', 'host', 'guest']) {
    assert.throws(() => run(undefined, a => { a[part][0] ^= 1; }));
  }
  for (const bad of [Buffer.alloc(4097), Buffer.from('{"name":"private-sample"'), Buffer.from([0xff]),
    Buffer.from(encode(fixture(false)).guest.toString().replace('{', '{"code":0,'))]) {
    assert.throws(() => run(undefined, (a, b, t) => {
      a.guest = bad;
      t.cancel.guest = hash(bad);
    }), { message: 'Invalid offline payload trial pair.' });
  }
});
