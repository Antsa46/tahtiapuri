import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fixtureTools, offlinePackageFixture as fixture } from './weather-offline-package.fixture.mjs';
import { finalManifest, requestHeader, reservationHeader } from './weather-offline-build-review.mjs';
import { attemptPayloadCatalog } from './weather-payload-catalog.mjs';
import { verifySyntheticRequestEvidence } from './weather-payload-results.mjs';
import { offlineActiveOwnerPackage, offlineAttemptOwnerPackages, offlineOwnerPackages, offlineRequestBasis, offlineRequestPackages,
  offlineReservedRequestPackages, offlineSyntheticRequestPackages, offlineWeatherPackage,
  verifyReservedGuestRuns } from './weather-offline-package.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const ref = value => ({ sha256: hash(value) });
const reject = ({ data, trusted }) => assert.throws(() => offlineWeatherPackage(data, trusted),
  /^Error: Invalid offline weather package\.$/);
const owner = 'origin-guest.exe', host = 'weather-field-host.exe', peer = 'account-field.exe';
const worker = 'desktop-fmi-worker.exe', broker = 'weather-role-broker.exe', desktop = 'desktop-launcher.exe';

function requestFixture(request, edit = () => {}, options = {}) {
  return fixture(({ plan }) => { if (plan) edit(plan); }, { request, ...options });
}

function syntheticOrdered(edit = () => {}, embedded = 1) {
  const grantId = '55555555000040008000000000000000';
  const start = { grantId, fixtureSha256: hash('synthetic fixture') };
  let payload;
  const ordered = fixture(({ raw, plan }) => {
    if (raw) {
      payload = raw[owner].toString().slice(-64);
      raw[owner] = Buffer.concat([raw[owner], Buffer.from(grantId.repeat(embedded))]);
      raw[host].write(hash(raw[owner]), 0, 'ascii');
    }
    if (!plan) return;
    const ids = { attempt: plan.attempt, sandboxId: plan.sandboxId, route: '01234567-89ab-4cde-8fed-0123456789ab' };
    start.ids = Buffer.from(JSON.stringify(ids, null, 2));
    start.idsSha256 = hash(start.ids);
    const source = { path: 'tests/e2e/isolation/native/weather-offline-start-receipt.cs', sha256: start.fixtureSha256 };
    plan.preparation = [{ path: 'trial/ids.json', sha256: start.idsSha256 }, { ...source }];
    const images = [owner, host, desktop, broker, worker, peer].map(name => plan.files[name][0].sha256);
    const manifest = plan.attempt.replaceAll('-', '') + '67452301ab89de4c8fed0123456789ab' + images.join('') + payload;
    plan.startReceipt = { grantId, manifest, fixture: source, synthetic: true, originalDecision: false };
    edit(plan.startReceipt, plan, start);
  }, { request: 'ordered' });
  return { ordered, start };
}

test('only the synthetic reader pairs an ordered start plan with a separate receipt-free cancellation', () => {
  const { ordered, start } = syntheticOrdered(), cancel = requestFixture('cancel');
  const pair = offlineSyntheticRequestPackages(ordered, cancel, fixtureTools, start);
  assert.deepEqual(pair, { scope: 'offline-synthetic-request-pair', ordered: ordered.trusted.plan,
    cancellation: cancel.trusted.plan, reader: ordered.trusted.reader, payload: ordered.trusted.payload,
    originalDecisionProven: false });
  assert.ok(Object.isFrozen(pair));
  assert.throws(() => offlineRequestPackages(ordered, cancel, fixtureTools), /Invalid offline/);
  assert.throws(() => offlineSyntheticRequestPackages(ordered, cancel, fixtureTools), /Invalid offline/);
  const verify = (a, b) => offlineSyntheticRequestPackages(a, b, fixtureTools, start);
  assert.throws(() => verify(requestFixture('ordered'), cancel), /Invalid offline/);
  assert.throws(() => verify(cancel, ordered), /Invalid offline/);
  for (const edit of [
    p => { p.startReceipt = JSON.parse(ordered.data.plan).startReceipt; },
    p => { p.attempt = JSON.parse(start.ids).attempt; }, p => { p.sandboxId = JSON.parse(start.ids).route; },
    p => { p.cancelReply.dnsPermit = true; }, p => { p.cancelReply.forecastPermit = true; },
    p => { p.cancelReply.stage = 'after-signal'; }, p => { p.network = true; },
  ]) assert.throws(() => verify(ordered, requestFixture('cancel', edit)), /Invalid offline/);
  assert.throws(() => verify(ordered, requestFixture('cancel', undefined, { model: 'other' })), /Invalid offline/);
});

test('synthetic start needs the independent grant, preparation, Windows route, six images and catalog', () => {
  const cancel = requestFixture('cancel');
  const rejectStart = ({ ordered, start }) => assert.throws(
    () => offlineSyntheticRequestPackages(ordered, cancel, fixtureTools, start),
    /^Error: Invalid offline weather package\.$/);
  for (const count of [0, 2]) rejectStart(syntheticOrdered(undefined, count));
  for (const edit of [
    r => { r.synthetic = 1; }, r => { r.originalDecision = true; }, r => { r.extra = true; },
    r => { r.grantId = '66666666000040008000000000000000'; }, r => { r.fixture.path = 'other'; },
    r => { r.fixture.sha256 = hash('other'); }, r => { r.fixture.extra = 1; },
    (r, p) => { p.preparation.pop(); }, (r, p) => { p.preparation.push(r.fixture); },
    (r, p) => { p.preparation[0].sha256 = hash('other'); }, (r, p) => { p.network = true; },
    (r, p, s) => { s.ids = Buffer.from('private parse error'); s.idsSha256 = hash(s.ids); },
    (r, p, s) => {
      const ids = JSON.parse(s.ids);
      ids.sandboxId = '77777777-0000-4000-8000-000000000000';
      s.ids = Buffer.from(JSON.stringify(ids, null, 2));
      s.idsSha256 = hash(s.ids);
      p.preparation[0].sha256 = s.idsSha256;
    },
    (r, p, s) => { s.ids[0] ^= 1; }, (r, p, s) => { s.fixtureSha256 = hash('different'); },
    r => { r.manifest = r.manifest.replace('67452301ab89de4c', '0123456789ab4cde'); },
    ...[0, 32, 64, 128, 192, 256, 320, 384, 448].map(i => r => {
      r.manifest = r.manifest.slice(0, i) + (r.manifest[i] === 'a' ? 'b' : 'a') + r.manifest.slice(i + 1);
    }),
  ]) rejectStart(syntheticOrdered(edit));
});

function basisInputs({ data: { payload, files, builds }, trusted }) {
  const data = { payload, files: Object.fromEntries([desktop, worker, broker, peer].map(name => [name, files[name][0]])),
    builds: Object.fromEntries([worker, broker, peer].map(name => [name, builds[name]])) };
  return [data, { payload: trusted.payload, workerBuild: hash(builds[worker]), brokerBuild: hash(builds[broker]),
    peerBuild: hash(builds[peer]) }, fixtureTools];
}

test('pre-build basis binds the delivered images, package and independent compile receipts', () => {
  const [data, trusted] = basisInputs(requestFixture('ordered'));
  const { files, builds } = data;
  const basis = offlineRequestBasis(data, trusted, fixtureTools);
  assert.deepEqual(basis, { ...trusted, desktop: hash(files[desktop]), worker: hash(files[worker]),
    broker: hash(files[broker]), peer: hash(files[peer]) });
  assert.ok(Object.isFrozen(basis));
  const refuse = (input, pins = trusted, tools = fixtureTools) => assert.throws(
    () => offlineRequestBasis(input, pins, tools), /^Error: Invalid offline weather package\.$/);
  for (const key of Object.keys(trusted)) refuse(data, { ...trusted, [key]: hash('other') });
  for (const name of Object.keys(files)) refuse({ ...data, files: { ...files, [name]: Buffer.from('other') } });
  for (const name of Object.keys(builds)) {
    refuse({ ...data, builds: { ...builds, [name]: builds[name === peer ? worker : peer] } });
  }
  refuse({ ...data, files: { ...files, [host]: files[desktop] } });
  refuse(data, trusted, { ...fixtureTools, compilerSha256: hash('other') });
  const malformed = Buffer.from('private parse error');
  refuse({ ...data, builds: { ...builds, [peer]: malformed } }, { ...trusted, peerBuild: hash(malformed) });
  // All role receipts and internal links match, but the application pins a different worker.
  const { payload } = data;
  const pins = JSON.parse(payload.pins.bytes), build = JSON.parse(payload.build.bytes);
  pins.files[0].sha256 = hash('other worker');
  payload.pins.bytes = Buffer.from(JSON.stringify(pins));
  build.package.sha256 = payload.pins.sha256 = hash(payload.pins.bytes);
  payload.build.bytes = Buffer.from(JSON.stringify(build));
  payload.build.sha256 = hash(payload.build.bytes);
  refuse(data, { ...trusted, payload: attemptPayloadCatalog(payload, fixtureTools).sha256 });
});

function reservedRequest(request, options = {}) {
  const basis = offlineRequestBasis(...basisInputs(requestFixture(request, undefined, { model: options.model })));
  const first = request === 'ordered';
  const id = digit => digit.repeat(8) + '000040008000000000000000';
  const grant = options.grant ?? id(first ? '5' : '6');
  const identity = role => hash((options.volume ?? request) + role).slice(0, 48);
  const decision = grant + identity('decision');
  const route = '67452301ab89de4c8fed0123456789ab';
  const pins = { attempt: options.attempt ?? id(first ? '1' : '2'), route, desktop: basis.desktop,
    broker: basis.broker, worker: basis.worker, peer: basis.peer, payload: basis.payload };
  const record = grant + (options.receipt ?? identity('receipt')) + pins.attempt + identity('origin') +
    identity('journal') + route + pins.desktop + pins.broker + pins.worker + pins.peer + pins.payload;
  const input = fixture(({ raw, rows, plan }) => {
    if (raw) {
      raw[owner] = Buffer.concat([raw[owner], Buffer.from(grant.repeat(options.embedded ?? 1))]);
      raw[host].write(hash(raw[owner]), 0, 'ascii');
    }
    if (rows) {
      const render = options.legacyHeader ? reservationHeader : requestHeader;
      const header = Buffer.from(render(record, pins, decision));
      const source = { path: 'trial/weather-offline-s2-plan.h', bytes: header.length, ...ref(header) };
      rows[owner].sourceFiles.push(source);
      options.editHeader?.(source, rows);
    }
    if (plan) {
      plan.attempt = pins.attempt.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
      plan.requestReceipt = { define: 'TAHTIAPURI_OFFLINE_REQUEST_RECEIPT',
        manifest: finalManifest(record, pins, plan.files[owner][0].sha256, plan.files[host][0].sha256) };
      options.editPlan?.(plan);
    }
  }, { request, model: options.model });
  return { input, reservation: { record, route, basis, decision } };
}

function guestEvidence({ input, reservation }, ordered) {
  const plan = JSON.parse(input.data.plan);
  const { attempt, sandboxId } = plan;
  const ids = { attempt, sandboxId };
  const { record, decision } = reservation;
  const review = plan.requestReceipt.manifest;
  const receipt = record.slice(32, 80);
  const { files, directories, sha256 } = attemptPayloadCatalog(input.data.payload, fixtureTools);
  const trusted = { ...ids, admin: hash('app' + attempt), inputs: hash('input' + attempt), driver: hash('driver' + attempt) };
  const data = {};
  const put = (key, value) => {
    data[key] = Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));
    trusted[key] = hash(data[key]);
  };
  const script = "attempt='" + attempt + "'\n$id='" + sandboxId + "'";
  put('config', '<Configuration><Networking>Disable</Networking><Test>' + attempt + '</Test></Configuration>');
  put('monitor', [script, trusted.driver, trusted.inputs, trusted.admin].join('\n'));
  put('postScript', script);
  put('handoff', decision + record);
  put('reviews', review + review);
  const header = JSON.parse(input.data.builds[owner]).sourceFiles.at(-1).sha256;
  put('host', { ...ids, mode: 's4', availableKiB: 12582912, memoryMiB: 9216, adminPin: trusted.admin, started: true,
    guestClosed: true, receiptSeen: true, header, beginMs: 1, launcherMs: 2, supervisorMs: 3, reviewMs: 4,
    guestStage: 'complete', control: 's4', safeStopVerified: true, guestVerified: true, stopExit: 0,
    stopTimedOut: false, absentAfterStop: true });
  put('observer', { ...ids, driverPin: trusted.driver, inputsPin: trusted.inputs, ok: true, submitted: true,
    ownerClosed: true, driverExit: 0, connectClosed: true, connectExit: 0, connectStreams: true, guestAbsent: true,
    lockFree: true, streamsClosed: true, hostPin: trusted.host, receiptsBound: true, durationMs: 5 });
  put('post', { ...ids, sameGuestAbsent: true, trialLockFree: true, checkedUtc: '2024-01-01T10:00:00.0000000Z' });
  const seed = { exit: 0, beforeInput: '1/1/0', prefix: 3, total: 1, firstCounts: '1/0/0', lastCounts: '1/0/0',
    writer: 0, pid: 1, birth: '600000000000000001', stage: 'seed' };
  const prepare = { ...seed, pid: 2, birth: '600000000000000002', stage: 'prepare',
    held: true, beforePlan: '1/1/0', beforeReview: '1/1/0' };
  const path = { fresh: true, protected: true, catalogInitiallyFree: true, startupReleased: true, enrolled: true,
    catalogHeldAtEnrollment: true, disabledAtEnrollment: true, ownerAccessGranted: true, requestAbsentBefore: true,
    peersReserved: true, catalogHeldAtReservation: true, requestAbsentAtL: true, ownerTransferred: true,
    childReadBack: true, requestObservedAfterL: true, ownerAccessRevoked: true, requestRemovalObserved: true,
    chainVerified: true, boundCaller: true, stage: 'complete', processClosed: true, noRemainingImage: true,
    ownedProfileDeleted: true, profileKeyGone: true, profileHiveGone: true, profileCopyGone: true,
    profileAbsent: true, accountRemoved: true, proofRootReleased: true, closeAbsent: true,
    ...(ordered ? { code: 0, closeObserved: true, coordinatorClosed: true, orderedReturnVerified: true }
      : { code: 2734, noClosePublished: true, coordinatorCancelled: true, replyCancellationVerified: true }) };
  put('guest', { ...ids, schema: 3, purpose: 'tahtiapuri-offline-s4', stage: 'complete', negative: false,
    electron: ordered ? 'ordered-request' : 'cancel-request', children: [seed, prepare], payload: sha256,
    payloadFiles: files, payloadDirectories: directories, settingChanged: false, rejection: '', receipt,
    decision, roots: record.slice(112, 208), review, response: 'published ' + receipt, decisionIssued: true,
    receiptBytes: 728, published: true, pending: false, pins: 7, [ordered ? 'ordered' : 'cancellation']: path,
    spentBytes: 734, handlesClosed: true, timestampUtc: '2024-01-01T09:59:59.0000000Z' });
  return { data, trusted };
}

function repeatedIds(options = {}) {
  const a = reservedRequest('ordered');
  const b = reservedRequest('cancel', { volume: 'ordered', ...options });
  const reservations = { ordered: a.reservation, cancellation: b.reservation };
  const evidence = { ordered: guestEvidence(a, true), cancellation: guestEvidence(b, false) };
  const args = [a.input, b.input, fixtureTools, reservations];
  const assess = (value = evidence) => verifyReservedGuestRuns(...args, value);
  return { args, assess, evidence };
}

test('repeated file identities need two supervised lifecycles and never pass the package comparator', () => {
  const { args, assess, evidence } = repeatedIds();
  const invalid = /^Error: Invalid offline weather package\.$/;
  assert.throws(() => offlineReservedRequestPackages(...args), invalid);
  assert.deepEqual(assess(), { scope: 'offline-separate-guest-lifecycles', payload: args[0].trusted.payload,
    ordered: 'closed', cancellation: 'before-signal', packagePairProven: false });
  assert.throws(() => offlineReservedRequestPackages(...args), invalid);
  assert.throws(() => assess({ ...evidence, cancellation: evidence.ordered }), invalid);
  const first = JSON.parse(args[0].data.plan);
  assert.throws(() => repeatedIds({ editPlan: p => { p.sandboxId = first.sandboxId; } }).assess(), invalid);
  assert.throws(() => repeatedIds({ attempt: first.attempt.replaceAll('-', '') }).assess(), invalid);
  assert.throws(() => repeatedIds({ grant: args[3].ordered.record.slice(0, 32) }).assess(), invalid);
  assert.throws(() => repeatedIds({ model: 'other' }).assess(), invalid);
  for (const [key, bytes] of Object.entries(evidence.ordered.data)) {
    const { data, trusted } = evidence.ordered;
    for (const value of [undefined, Buffer.from(bytes).fill(0, 0, 1), evidence.cancellation.data[key]]) {
      const altered = { ...data, [key]: value };
      assert.throws(() => assess({ ...evidence, ordered: { data: altered, trusted } }), invalid);
    }
  }
});

test('repinned but inconsistent lifecycles cannot stand in for the supervised original request', () => {
  const { assess, evidence } = repeatedIds();
  for (const role of ['ordered', 'cancellation']) {
    function rejectChange(key, change) {
      const { data, trusted } = evidence[role];
      const edited = { data: { ...data }, trusted: { ...trusted } };
      function replace(name, bytes) {
        edited.data[name] = bytes;
        edited.trusted[name] = hash(bytes);
      }
      const doc = JSON.parse(data[key]);
      change(doc);
      replace(key, Buffer.from(JSON.stringify(doc)));
      if (key === 'host') {
        replace('observer', Buffer.from(JSON.stringify({ ...JSON.parse(data.observer), hostPin: edited.trusted.host })));
      }
      assert.throws(() => assess({ ...evidence, [role]: edited }), /^Error: Invalid offline weather package\.$/);
    }
    for (const [key, changes] of Object.entries({
      host: { started: false, guestClosed: false, stopTimedOut: true, reviewMs: 2, header: hash('other') },
      post: { sameGuestAbsent: false, trialLockFree: false, checkedUtc: 'invalid' },
      observer: { submitted: false, hostPin: hash('other'), guestAbsent: false, connectClosed: false, observerRecovery: true },
      guest: { pending: true, spentBytes: 728, handlesClosed: false, receipt: '0'.repeat(48), review: '', decision: '' },
    })) {
      for (const [name, value] of Object.entries(changes)) rejectChange(key, doc => { doc[name] = value; });
      rejectChange(key, doc => { doc.sandboxId = evidence[role].trusted.attempt; });
    }
    rejectChange('guest', doc => { doc.children[1].held = false; });
    for (const key of ['requestObservedAfterL', 'requestRemovalObserved', 'processClosed', 'accountRemoved',
      'profileHiveGone', 'profileAbsent', role === 'ordered' ? 'closeObserved' : 'noClosePublished']) {
      rejectChange('guest', doc => { doc[role][key] = false; });
    }
    rejectChange('guest', doc => { doc[role].code = role === 'ordered' ? 2734 : 0; });
  }
});

test('reserved requests share a delivery and may use the same route in distinct guests', () => {
  const { input: ordered, reservation: a } = reservedRequest('ordered');
  const { input: cancellation, reservation: b } = reservedRequest('cancel');
  const reservations = { ordered: a, cancellation: b };
  const verify = pins => offlineReservedRequestPackages(ordered, cancellation, fixtureTools, pins);
  const result = verify(reservations);
  assert.deepEqual(result, { scope: 'offline-reserved-request-pair', ordered: ordered.trusted.plan,
    cancellation: cancellation.trusted.plan, reader: ordered.trusted.reader, payload: ordered.trusted.payload,
    originalDecisionProven: false });
  assert.ok(Object.isFrozen(result));
  const invalid = /^Error: Invalid offline weather package\.$/;
  const alternate = offlineRequestBasis(...basisInputs(requestFixture('ordered', undefined, { brokerText: 'other' })));
  assert.equal(alternate.payload, a.basis.payload);
  assert.notEqual(alternate.broker, a.basis.broker);
  assert.throws(() => verify({ ...reservations, ordered: { ...a, basis: alternate } }), invalid);
  for (const [role, item] of Object.entries(reservations)) {
    const { record, route, basis, decision } = item;
    assert.throws(() => verify({ ...reservations, [role]: { record, route, decision } }), invalid);
    assert.throws(() => verify({ ...reservations, [role]: { record, route, basis } }), invalid);
    assert.throws(() => verify({ ...reservations, [role]: { ...item, decision: item === a ? b.decision : a.decision } }), invalid);
    for (const key of Object.keys(basis)) {
      const changed = { ...basis, [key]: hash('other') };
      assert.throws(() => verify({ ...reservations, [role]: { ...item, basis: changed } }), invalid);
    }
  }
  assert.throws(() => offlineRequestPackages(ordered, cancellation, fixtureTools), invalid);
  assert.throws(() => offlineSyntheticRequestPackages(ordered, cancellation, fixtureTools, syntheticOrdered().start), invalid);
  const legacy = syntheticOrdered().ordered;
  assert.throws(() => offlineReservedRequestPackages(legacy, cancellation, fixtureTools, reservations), invalid);
  assert.throws(() => offlineReservedRequestPackages(ordered, requestFixture('cancel'), fixtureTools, reservations), invalid);
  assert.throws(() => offlineReservedRequestPackages(cancellation, ordered, fixtureTools, reservations), invalid);
  assert.throws(() => offlineReservedRequestPackages(ordered, ordered, fixtureTools, reservations), invalid);
  for (const pins of [undefined, { ordered: a }, { ordered: b, cancellation: a }, { ordered: a, cancellation: a },
    { ...reservations, ordered: { ...a, record: a.record.slice(1) } },
    { ...reservations, cancellation: { ...b, route: '0123456789ab4cde8fed0123456789ab' } }])
    assert.throws(() => verify(pins), invalid);
});

test('repinned packages require independent reservations, one owner header and exact final manifests', () => {
  const { input: ordered, reservation: a } = reservedRequest('ordered');
  const first = JSON.parse(ordered.data.plan);
  const header = JSON.parse(ordered.data.builds[owner]).sourceFiles.at(-1);
  const rejectCancel = options => {
    const { input, reservation } = reservedRequest('cancel', options);
    assert.throws(() => offlineReservedRequestPackages(ordered, input, fixtureTools,
      { ordered: a, cancellation: reservation }), /^Error: Invalid offline weather package\.$/);
  };
  for (const options of [{ grant: a.record.slice(0, 32) }, { receipt: a.record.slice(32, 80) },
    { attempt: a.record.slice(80, 112) }, { model: 'other' }, { embedded: 0 }, { embedded: 2 }]) rejectCancel(options);
  rejectCancel({ legacyHeader: true });
  // The peer is trial-specific, so pairwise comparisons alone cannot catch a rebuilt receipt.
  rejectCancel({ editHeader(_, rows) { rows[peer].sourceFiles.push(ref('later input')); } });
  // One source entry cannot double as the recovery and reservation headers.
  let reservationDigest;
  rejectCancel({
    editHeader(source, rows) {
      reservationDigest = source.sha256;
      rows[owner].sourceFiles = [source];
    },
    editPlan(plan) { plan.cancelReply.recoveryHeader = reservationDigest; },
  });
  for (const editHeader of [
    (s, rows) => { rows[owner].sourceFiles.pop(); }, s => Object.assign(s, header),
    s => { s.bytes++; }, s => { s.path = 'trial/other.h'; }, s => { s.extra = true; },
    s => { s.path = '../weather-offline-s2-plan.h'; },
    ...[owner, host, peer, worker, broker].map(name => (s, rows) => rows[name].sourceFiles.push(s)),
  ]) rejectCancel({ editHeader });
  for (const editPlan of [
    p => { p.sandboxId = first.sandboxId; }, p => { delete p.requestReceipt; },
    p => { p.startReceipt = p.requestReceipt; }, p => { p.requestReceipt.extra = true; },
    p => { p.requestReceipt.define = 'other'; }, p => { p.requestReceipt.manifest = first.requestReceipt.manifest; },
    ...[0, 32, 64, 128, 192, 256, 320, 384, 448].map(i => p => {
      const value = p.requestReceipt.manifest;
      p.requestReceipt.manifest = value.slice(0, i) + (value[i] === 'a' ? 'b' : 'a') + value.slice(i + 1);
    }),
  ]) rejectCancel({ editPlan });
});

function requestEvidence({ data: { plan: inputs } }, startedMs, change = {}) {
  const plan = JSON.parse(inputs), { attempt, sandboxId } = plan;
  const ids = { attempt, sandboxId }, closedMs = startedMs + 2000, monitor = change.monitor ?? hash(attempt);
  const utc = ms => new Date(ms).toISOString().replace('Z', '0000Z');
  const json = (value, end = '') => Buffer.from(JSON.stringify(value) + end);
  const outcome = plan.startReceipt
    ? { purpose: 'tahtiapuri-offline-ordered-close', code: 0, closeObserved: true, coordinatorClosed: true,
      orderedReturnVerified: true, wrongRouteRejected: true, startReceiptReady: true, startReceiptTaken: true,
      startReceiptSpent: true, startReceiptRemoved: true, startReceiptReleased: true }
    : { purpose: 'tahtiapuri-offline-cancel-reply', code: 2734, noClosePublished: true,
      coordinatorCancelled: true, replyCancellationVerified: true };
  const guest = json({ ...ids, ...outcome, schema: 1, stage: 'complete', timestampUtc: utc(startedMs + 1000),
    fresh: true, protected: true, catalogInitiallyFree: true, startupReleased: true, enrolled: true,
    catalogHeldAtEnrollment: true, disabledAtEnrollment: true, ownerAccessGranted: true, requestAbsentBefore: true,
    peersReserved: true, catalogHeldAtReservation: true, requestAbsentAtL: true, ownerTransferred: true,
    childReadBack: true, requestObservedAfterL: true, ownerAccessRevoked: true, requestRemovalObserved: true,
    chainVerified: true, boundCaller: true, recoveryComplete: true, baselineAbsent: true, processClosed: true,
    noRemainingImage: true, removed: true, requestLocked: true, requestRemoved: true, slotsRemoved: true,
    controlFilesRemoved: true, ownedProfileDeleted: true, profileKeyGone: true, profileHiveGone: true,
    profileCopyGone: true, profileAbsent: true, accountRemoved: true, proofRootReleased: true, closeAbsent: true,
    ...change.guest });
  const host = json({ ...ids, mode: 'authority', control: plan.control, availableKiB: 12582912, memoryMiB: 9216,
    adminPin: plan.guest.sha256, started: true, guestClosed: true, receiptSeen: true, guestStage: 'complete',
    guestVerified: true, guestPin: hash(guest), cleanupVerified: true, stopExit: 0, stopTimedOut: false,
    absentAfterStop: true, ...change.host });
  const observer = json({ attempt, seenId: sandboxId, driverPin: plan.host.sha256, inputsPin: hash(inputs),
    hostPin: hash(host), guestPin: hash(guest), ok: true, submitted: true, requestMs: 1, acceptedMs: 2,
    callerEndMs: 3, pendingMs: 4, ownerEndMs: 5, durationMs: 6, callerExit: 47, pendingAfterExit: true,
    callerClosed: true, ownerClosed: true, driverExit: 0, connectClosed: true, connectExit: 0,
    connectStreams: true, guestAbsent: true, lockFree: true, streamsClosed: true, receiptsBound: true,
    ...change.observer });
  const outer = json({ ...ids, monitorPin: monitor, recovered: false, settled: true, startMs: startedMs,
    monitorExit: 0, streamsClosed: true, verified: true, monitorClosed: true, endMs: closedMs, ...change.outer });
  const postRaw = json({ ...ids, sameGuestAbsent: true, trialLockFree: true, checkedUtc: utc(closedMs + 100),
    ...change.postRaw }, '\r\n');
  const data = { inputs, host, guest, observer, outer, postRaw };
  const trusted = { sandboxId, monitor, startedMs, closedMs };
  for (const [key, bytes] of Object.entries(data)) trusted[key] = hash(bytes);
  return { data, trusted };
}

test('repinned request results require separate monitored guests and a spent receipt only for ordered closure', () => {
  const { ordered, start } = syntheticOrdered(), cancel = requestFixture('cancel');
  const packages = offlineSyntheticRequestPackages(ordered, cancel, fixtureTools, start);
  const t = Date.UTC(2024, 0, 1);
  const run = (a, b) => verifySyntheticRequestEvidence(a.data, b.data,
    { packages, ordered: a.trusted, cancellation: b.trusted });
  const expected = { scope: 'offline-synthetic-request-results', payload: packages.payload, guests: 2,
    syntheticReceiptSpent: true, cancelledBeforeSignal: true, originalDecisionProven: false, hostRecoveryProven: false };
  const first = requestEvidence(ordered, t), second = requestEvidence(cancel, t + 3000);
  assert.deepEqual(run(first, second), expected);
  assert.deepEqual(run(requestEvidence(ordered, t + 3000), requestEvidence(cancel, t)), expected);
  const rejectPair = (a, b) => assert.throws(() => run(a, b), /Invalid offline/);
  rejectPair(second, first);
  rejectPair(first, requestEvidence(cancel, t + 2050));
  for (const change of [{ guest: { startReceiptSpent: false } }, { guest: { wrongRouteRejected: false } },
    { host: { cleanupVerified: false } }, { observer: { guestPin: second.trusted.guest } }])
    rejectPair(requestEvidence(ordered, t, change), second);
  for (const change of [{ guest: { startReceiptSpent: true } }, { guest: { noClosePublished: false } },
    { guest: { code: 0 } }, { outer: { monitorClosed: false } }, { postRaw: { trialLockFree: false } },
    { monitor: first.trusted.monitor }]) rejectPair(first, requestEvidence(cancel, t + 3000, change));
});

test('ordered and before-signal packages compare only as two distinct offline request attempts', () => {
  const ordered = requestFixture('ordered'), cancel = requestFixture('cancel');
  const comparison = offlineRequestPackages(ordered, cancel, fixtureTools);
  assert.deepEqual(comparison, { scope: 'offline-comparison', ordered: ordered.trusted.plan,
    cancellation: cancel.trusted.plan, reader: ordered.trusted.reader, payload: ordered.trusted.payload });
  assert.ok(Object.isFrozen(comparison));
  for (const [a, b] of [[cancel, ordered], [ordered, ordered], [cancel, cancel], [fixture(), cancel], [ordered, fixture()]]) {
    assert.throws(() => offlineRequestPackages(a, b, fixtureTools), /Invalid offline/);
  }
  for (const input of [ordered, cancel]) {
    reject(input);
    assert.throws(() => offlineActiveOwnerPackage(input.data, input.trusted), /Invalid offline/);
  }
  assert.throws(() => offlineOwnerPackages(ordered, cancel), /Invalid offline/);
  assert.throws(() => offlineRequestPackages(ordered, cancel), /Invalid offline/);
  assert.throws(() => offlineRequestPackages(ordered, cancel,
    { ...fixtureTools, compilerSha256: hash('other compiler') }), /Invalid offline/);
});

test('request comparison rejects changed controls and reused identities even under new plan pins', () => {
  const ordered = requestFixture('ordered'), cancel = requestFixture('cancel');
  const first = JSON.parse(ordered.data.plan);
  for (const edit of [
    p => { p.heldForecast.witnessLoss = true; }, p => { p.heldForecast.stage = 'last-owner-after-permit-release'; },
    p => { p.heldForecast.dnsDefine = p.heldForecast.define; }, p => { p.heldForecast.dnsAnswer = 'live'; },
    p => { p.heldForecast.permit = 'any'; }, p => { p.heldForecast.traffic = true; },
    p => { p.heldForecast.observationHeader = hash('witness'); }, p => { p.cancelReply = {}; },
  ]) assert.throws(() => offlineRequestPackages(requestFixture('ordered', edit), cancel, fixtureTools), /Invalid offline/);
  for (const edit of [
    p => { p.scope = 'other'; }, p => { p.network = true; }, p => { p.control = 'other'; },
    p => { p.cancelReply.stage = 'after-signal'; }, p => { p.cancelReply.define = first.heldForecast.define; },
    p => { p.cancelReply.rolesHeld = false; }, p => { p.cancelReply.dnsPermit = true; },
    p => { p.cancelReply.forecastPermit = true; }, p => { p.heldForecast = first.heldForecast; },
    p => { p.cancelReply.completionInput = hash('other'); }, p => { p.arguments[4] = hash('other'); },
    p => { p.attempt = first.attempt; }, p => { p.sandboxId = first.sandboxId; },
    p => { p.attempt = first.sandboxId; }, p => { p.sandboxId = p.attempt; }, p => { p.attempt = 'invalid'; },
  ]) assert.throws(() => offlineRequestPackages(ordered, requestFixture('cancel', edit), fixtureTools), /Invalid offline/);
});

test('request comparison rejects independently rebuilt substitutes and cross-wired trial artifacts', () => {
  const ordered = requestFixture('ordered');
  for (const options of [{ readerText: 'other' }, { model: 'other' }, { brokerText: 'other' }, { copyText: 'other' }]) {
    const changed = requestFixture('cancel', undefined, options);
    assert.throws(() => offlineRequestPackages(ordered, changed, fixtureTools), /Invalid offline/);
  }
  for (const key of ['plan', 'proof', 'files', 'builds']) {
    const cancel = requestFixture('cancel');
    cancel.data[key] = ordered.data[key];
    assert.throws(() => offlineRequestPackages(ordered, cancel, fixtureTools), /Invalid offline/);
  }
});

test('equal claims cannot replace the recomputed catalog or independently pinned manifest bytes', () => {
  for (const change of [
    input => { input.trusted.payload = hash('same unrelated catalog'); },
    input => { input.trusted.reader = hash('same unrelated reader'); },
    input => { input.data.payload.sdk.bytes[0] = 0; },
    input => {
      const bytes = Buffer.concat([input.data.payload.pins.bytes, Buffer.from('\n')]);
      input.data.payload.pins = { bytes, ...ref(bytes) };
    },
  ]) {
    const ordered = requestFixture('ordered'), cancel = requestFixture('cancel');
    change(ordered);
    change(cancel);
    assert.throws(() => offlineRequestPackages(ordered, cancel, fixtureTools), /Invalid offline/);
  }
});

test('relabeling and repinning request packages cannot turn them into owner-loss evidence', () => {
  const control = requestFixture('ordered', plan => Object.assign(plan.heldForecast,
    { witnessLoss: true, stage: 'last-owner-after-permit-release' }));
  const observation = hash('synthetic observation');
  const interruption = fixture(({ plan, rows }) => {
    if (rows) rows[owner].sourceFiles.push({ sha256: observation });
    if (plan) Object.assign(plan.heldForecast,
      { stage: 'last-owner-before-forecast-ack', observationHeader: observation });
  }, { request: 'ordered', attempt: 'other' });
  interruption.trusted.observation = observation;
  reject(control);
  assert.throws(() => offlineActiveOwnerPackage(interruption.data, interruption.trusted), /Invalid offline/);
  assert.throws(() => offlineOwnerPackages(control, interruption), /Invalid offline/);
});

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

test('direct owner pair requires the current catalog and both distinct held stop plans', () => {
  const observation = hash('owner observation'), retainedReader = hash('journal reader');
  const active = (edit = () => {}) => {
    const item = fixture(({ rows, heldForecast, plan }) => {
      if (heldForecast) Object.assign(heldForecast, { witnessLoss: false, stage: 'last-owner-before-forecast-ack',
        observationHeader: observation, retainedReader });
      if (rows) rows[owner].sourceFiles.push({ sha256: observation }, { sha256: retainedReader });
      if (plan) edit(plan);
    }, { request: 'before-ack' });
    Object.assign(item.trusted, { observation, retainedReader });
    return item;
  };
  const before = requestFixture('after-release'), after = active();
  const pair = offlineAttemptOwnerPackages(before, after, fixtureTools);
  assert.deepEqual(pair, { scope: 'offline-attempt-owner-pair', payload: after.trusted.payload,
    control: before.trusted.plan, interruption: after.trusted.plan, observation, retainedReader });
  assert.ok(Object.isFrozen(pair));
  const verify = (a, b) => offlineAttemptOwnerPackages(a, b, fixtureTools);
  assert.throws(() => offlineOwnerPackages(before, after), /Invalid offline/);
  assert.throws(() => offlineAttemptOwnerPackages(before, after), /Invalid offline/);
  assert.throws(() => verify(fixture(), after), /Invalid offline/);
  assert.throws(() => verify(after, before), /Invalid offline/);
  assert.throws(() => verify(requestFixture('ordered'), after), /Invalid offline/);
  assert.throws(() => verify(before, requestFixture('cancel')), /Invalid offline/);
  for (const edit of [
    plan => { plan.overlay = hash('legacy'); }, plan => { plan.network = true; },
    plan => { plan.heldForecast.witnessLoss = true; }, plan => { delete plan.heldForecast.retainedReader; },
    plan => { plan.heldForecast.observationHeader = retainedReader; },
    plan => { plan.heldForecast.completionInput = hash('other'); },
    plan => { plan.attempt = JSON.parse(before.data.plan).sandboxId; },
  ]) assert.throws(() => verify(before, active(edit)), /Invalid offline/);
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
