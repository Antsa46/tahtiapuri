import { createHash } from 'node:crypto';
import { parseActiveOwnerLine } from './weather-active-owner-output.mjs';

const shared = ['origin-guest.exe', 'desktop-launcher.exe', 'copy-bundle.ps1'];
const roles = ['weather-field-host.exe', 'desktop-fmi-worker.exe', 'weather-role-broker.exe', 'account-field.exe'];
const cancellation = [
  'cancelClosed', 'staleRefused', 'extraRefused', 'eofRefused', 'deadlineRefused',
  'noEnrollment', 'lockVerified', 'noRequest',
];
const closure = [
  'chainVerified', 'slotsRemoved', 'enrolled', 'disabledAtEnrollment',
  'heldGuardClosed', 'beforeJVerified', 'ownerAccessGranted', 'ownerAccessRevoked', 'recoveryComplete',
  'baselineAbsent', 'processClosed', 'ownedProfileDeleted', 'profileKeyGone', 'profileHiveGone',
  'profileCopyGone', 'profileAbsent', 'accountRemoved', 'requestAbsentBefore', 'requestLocked',
  'requestRemoved', 'closeAbsent', 'requestAbsentAtL', 'requestObservedAfterL', 'requestRemovalObserved',
  'peersReserved', 'boundCaller', 'removed',
];
const ownerStart = ['startupReleased', 'catalogInitiallyFree'];
const ownerClosure = [...ownerStart, 'catalogHeldAtEnrollment', 'catalogHeldAtReservation', ...closure];
const ownerRefusal = [
  ...ownerStart, 'digestRefused', 'noEnrollment', 'catalogReleased',
  'processClosed', 'removed', 'slotsRemoved', 'closeAbsent',
];
const privateRefusal = [
  ...ownerStart, 'enrolled', 'disabledAtEnrollment', 'catalogHeldAtEnrollment', 'ownerAccessGranted',
  'requestAbsentBefore', 'peersReserved', 'catalogHeldAtReservation', 'privateRestricted',
  'requestAbsentAtL', 'privateRefused', 'ownerAccessRevoked', 'disabledAfterRefusal',
  'reservationOnly', 'processClosed', 'removed', 'closeAbsent',
];
const privateRecovery = [
  ...privateRefusal, 'slotsRemoved', 'reservationClosed', 'recoveryComplete', 'baselineAbsent',
  'profileKeyGone', 'profileHiveGone', 'profileCopyGone', 'profileAbsent', 'accountRemoved',
];

function check(condition) {
  if (!condition) throw new Error('Invalid offline payload trial pair.');
}

function digest(value) {
  check(typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
  return value;
}

function identity(value) {
  check(typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value));
  return value;
}

// Pins come from the separate per-run verification, never from the guest.
function pinned(bytes, expected, limit) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= limit);
  const copy = Buffer.from(bytes);
  check(createHash('sha256').update(copy).digest('hex') === digest(expected));
  return copy;
}

function read(bytes, expected, plan = false, terminator = '') {
  const copy = pinned(bytes, expected, plan ? 16384 : 4096);
  let value;
  try {
    value = JSON.parse(copy.toString('utf8'));
  } catch {
    // Do not leak a fragment of a private receipt in a parser diagnostic.
    check(false);
  }
  check(value && typeof value === 'object' && !Array.isArray(value));
  check(copy.equals(Buffer.from(JSON.stringify(value, null, plan ? 2 : 0) + terminator)));
  return value;
}

function instant(value) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z$/.test(value));
  const ms = Date.parse(value);
  check(Number.isFinite(ms) && new Date(ms).toISOString() === value.slice(0, 23) + 'Z');
  return ms;
}

function exact(record, fields) {
  check(Object.keys(record).length === Object.keys(fields).length);
  for (const [name, value] of Object.entries(fields)) {
    check(Object.hasOwn(record, name) && record[name] === value);
  }
}

function authenticatedTrial(data, trusted, control, hostResult, direct = false) {
  const plan = read(data.inputs, trusted.inputs, true);
  const host = read(data.host, trusted.host);
  const guest = read(data.guest, trusted.guest);
  const attempt = identity(plan.attempt);
  const sandboxId = identity(host.sandboxId);
  check(attempt !== sandboxId && plan.control === control);
  // Only the direct trials and monitored owner stops have a connection monitor.
  // Neither the pinned plan nor the trusted ID can opt out of the other.
  const monitored = plan.scope === 'disconnected-sandbox-only';
  check(monitored === Object.hasOwn(trusted, 'sandboxId'));
  if (direct) check(monitored && !Object.hasOwn(plan, 'overlay'));
  if (monitored) {
    check(hostResult === 'safeStopVerified' || hostResult === 'activeStopVerified' ||
      (direct && control === 'account-closure' && hostResult === 'cleanupVerified'));
    check(plan.supervisor === 'monitor-v1' && plan.network === false &&
      plan.sandboxId === sandboxId && trusted.sandboxId === sandboxId);
  }
  const availableKiB = host.availableKiB;
  check(Number.isSafeInteger(availableKiB) && availableKiB >= 12 * 1024 ** 2);
  exact(host, {
    attempt, sandboxId, mode: 'authority', availableKiB, memoryMiB: 9216,
    adminPin: digest(plan.guest.sha256), started: true, guestClosed: true,
    receiptSeen: true, guestStage: 'complete', control, guestVerified: true,
    ...(direct ? { guestPin: trusted.guest } : {}),
    [hostResult]: true,
    stopExit: 0, stopTimedOut: false,
    ...(monitored ? { absentAfterStop: true } :
      { connectClosed: true, connectExit: 0, absentAfterConnect: true }),
  });
  const timestampUtc = guest.timestampUtc;
  const at = instant(timestampUtc);
  // Host time bounds are whole milliseconds. Reject either edge because
  // truncating the guest's finer timestamp could hide the event ordering.
  check(Number.isSafeInteger(trusted.startedMs) && Number.isSafeInteger(trusted.closedMs) &&
    trusted.startedMs < at && at < trusted.closedMs);
  const names = control === 'payload-cancellation' ? shared : [...shared, ...roles];
  check(Object.keys(plan.files).length === names.length);
  for (const name of names) {
    const pair = plan.files[name];
    check(Array.isArray(pair) && pair.length === 2 && digest(pair[0].sha256) === pair[1].sha256);
  }
  return { plan, guest, attempt, sandboxId, timestampUtc, monitored };
}

function trial(data, trusted, control, flags) {
  const discard = control === 'private-refusal';
  const { plan, guest, attempt, sandboxId, timestampUtc } = authenticatedTrial(
    data, trusted, control, discard ? 'denialVerified' : 'cleanupVerified',
  );
  const recovered = control === 'private-recovery';
  const profile = {};
  if (recovered) {
    check(typeof guest.ownedProfileDeleted === 'boolean');
    profile.ownedProfileDeleted = guest.ownedProfileDeleted;
    profile.profileNotCreated = !guest.ownedProfileDeleted;
  }
  const refusalCode = discard || control === 'owner-refusal' ? 1 : 0;
  exact(guest, {
    schema: 1, purpose: 'tahtiapuri-offline-' + control, stage: 'complete',
    code: recovered ? 2713 : refusalCode,
    attempt, sandboxId, timestampUtc, fresh: true, protected: true, noRemainingImage: true,
    ...(discard ? {} : { controlFilesRemoved: true }), ...profile,
    proofRootReleased: true, ...Object.fromEntries(flags.map(key => [key, true])),
  });
  return { plan, sandboxId };
}

// The two stopping points have distinct plans, host verdicts and native
// outcomes. Both require the original journal and disposal of the guest.
function ownerStop(data, trusted, active, profiled = false, direct = false) {
  const { plan, guest, attempt, sandboxId, timestampUtc, monitored } = authenticatedTrial(
    data, trusted, 'account-closure', active ? 'activeStopVerified' : 'safeStopVerified', direct,
  );
  // Historical receipts predate all four fields. Reject partial upgrades.
  if (!monitored) {
    for (const key of ['scope', 'supervisor', 'sandboxId', 'network']) check(!Object.hasOwn(plan, key));
  }
  const held = plan.heldForecast;
  const stage = active ? 'last-owner-before-forecast-ack' : 'last-owner-after-permit-release';
  check(held?.stage === stage && held.witnessLoss === !active &&
    held.traffic === false && held.rolesHeld === true && held.dnsAnswer === 'synthetic' &&
    held.permit === 'guest WFP, loopback interface only' && held.lifecycle === 'shared-account-completion');
  digest(plan.manifest);
  digest(plan.sourceSet);
  if (!direct) digest(plan.overlay);
  const outcome = active ? {
    schema: 2, purpose: 'tahtiapuri-offline-active-owner', code: 2814,
    witnessPin: digest(trusted.witness), deliveryAbsent: true, originalGroupEmpty: true,
  } : {
    schema: 1, purpose: 'tahtiapuri-offline-last-owner', code: 2794,
    guardianInterrupted: true, guardianLossVerified: true,
  };
  // Only the pinned guest in this comparison reads its original account's
  // profile on both sides of the refused restart. Neither state proves removal.
  if (profiled) {
    check(monitored && ['absent', 'retained-unloaded'].includes(guest.profileState));
    Object.assign(outcome, { schema: 3, profileBefore: guest.profileState, profileState: guest.profileState });
  }
  // ACL text is diagnostic. The structural access check must succeed independently.
  check(typeof guest.aclTextMatch === 'boolean');
  exact(guest, {
    ...outcome, stage: 'complete',
    attempt, sandboxId, timestampUtc, fresh: true, protected: true, catalogInitiallyFree: true,
    startupReleased: true, enrolled: true, catalogHeldAtEnrollment: true, disabledAtEnrollment: true,
    ownerAccessGranted: true, requestAbsentBefore: true, peersReserved: true, catalogHeldAtReservation: true,
    requestAbsentAtL: true, ownerTransferred: true, childReadBack: true, requestObservedAfterL: true,
    noClosePublished: true, lastOwnerStopped: true, chainVerified: true, boundCaller: true,
    usedAccountClosed: true,
    aclTextMatch: guest.aclTextMatch, restartRefused: true, journalUnchanged: true,
    accessUnchanged: true, requestRetained: true, processClosed: true, noRemainingImage: true,
    proofRootReleased: true, closeAbsent: true,
  });
  const durationMs = observerDuration(data, trusted, { attempt, sandboxId, plan, monitored }, active || direct);
  return { attempt, sandboxId, plan, guest, monitored, durationMs, profileState: guest.profileState };
}

function observerDuration(data, trusted, { attempt, sandboxId, plan, monitored }, bindGuest) {
  const observer = read(data.observer, trusted.observer);
  const times = ['requestMs', 'acceptedMs', 'callerEndMs', 'pendingMs', 'ownerEndMs', 'durationMs'];
  let previous = -1;
  for (const key of times) {
    check(Number.isSafeInteger(observer[key]) && observer[key] > previous);
    previous = observer[key];
  }
  exact(observer, {
    attempt, driverPin: digest(plan.host.sha256), inputsPin: trusted.inputs, hostPin: trusted.host,
    seenId: sandboxId, ok: true, callerExit: 47, pendingAfterExit: true, callerClosed: true,
    ownerClosed: true, driverExit: 0, guestAbsent: true, lockFree: true, streamsClosed: true,
    receiptsBound: true, ...Object.fromEntries(times.map(key => [key, observer[key]])),
    ...(monitored ? { submitted: true, connectClosed: true, connectExit: 0, connectStreams: true } : {}),
    ...(bindGuest ? { guestPin: trusted.guest } : {}),
  });
  return observer.durationMs;
}

// The guardian stops during the held forecast. The last owner stops later,
// after permit release. Only disposal of this particular guest is attested.
export function verifyLastOwnerStop(data, trusted) {
  ownerStop(data, trusted, false);
  return { restartRefused: true, requestRetained: true, recovery: 'guest-disposal' };
}

export function verifyProfiledLastOwnerStop(data, trusted) {
  const trial = ownerStop(data, trusted, false, true);
  monitorClosure(trial, data, trusted);
  return { restartRefused: true, requestRetained: true, recovery: 'guest-disposal', profileState: trial.profileState };
}

// Consume the independent read-only creator's observation. Its native
// clock and OS checks must run in the guest. Host elapsed time cannot
// stand in for permission lifetime, nor does this grant permission to run.
export function verifyActiveOwnerStop(data, trusted) {
  const trial = activeOwnerStop(data, trusted);
  // A v2 observation is only meaningful with the paired build, raw
  // creator stream and independent shutdown receipts.
  check(!Object.hasOwn(trial.plan.heldForecast, 'retainedReader'));
  return trial.result;
}

function activeOwnerStop(data, trusted, profiled = false, direct = false) {
  const trial = ownerStop(data, trusted, true, profiled, direct);
  const { attempt, sandboxId, plan } = trial;
  check(plan.heldForecast.observationHeader === digest(trusted.observation));
  const witness = read(data.witness, trusted.witness);
  const { activeMs, stoppedMs, withdrawnMs, limitMs } = witness;
  for (const t of [activeMs, stoppedMs, withdrawnMs, limitMs]) check(Number.isSafeInteger(t));
  // Consecutive samples may share a Windows tick. The native reader
  // enforces the event sequence, even if the elapsed offsets are equal.
  check(0 <= activeMs && activeMs <= stoppedMs && stoppedMs <= withdrawnMs &&
    withdrawnMs < limitMs && limitMs <= 2500 - 2 * 32);
  exact(witness, {
    schema: 1, purpose: 'tahtiapuri-offline-active-observation', attempt, sandboxId,
    creatorPin: plan.files['origin-guest.exe'][0].sha256,
    stage: plan.heldForecast.stage, ownerExit: 2812, limitedCallerExit: 2813,
    originalOwner: true, originalAccount: true, sameRoute: true, originalBlockPair: true,
    lookupWithdrawn: true, forecastHeld: true, originalForecast: true, bothPermitsGone: true,
    blocksRechecked: true, accountDisabled: true, beforeAck: true, forcedByCreator: false,
    activeMs, stoppedMs, withdrawnMs, limitMs,
  });
  const post = read(data.post, trusted.post);
  exact(post, {
    attempt, sandboxId, observerPin: trusted.observer, guestPin: trusted.guest,
    sameGuestAbsent: true, trialLockFree: true, connectClosed: true,
  });
  return { ...trial, witness, result: { restartRefused: true, requestRetained: true, recovery: 'guest-disposal',
    stage: plan.heldForecast.stage, withdrawnMs, limitMs } };
}

// Only the Windows monitor brackets the guest. The post-check is a second
// Windows process. Never compare its timestamp with a WSL capture timestamp.
function monitorClosure(trial, data, trusted) {
  const { attempt, sandboxId, durationMs } = trial;
  const { startedMs, closedMs } = trusted;
  exact(read(data.outer, trusted.outer), {
    attempt, sandboxId, monitorPin: digest(trusted.monitor), recovered: false, settled: true,
    startMs: startedMs, monitorExit: 0, streamsClosed: true, verified: true,
    monitorClosed: true, endMs: closedMs,
  });
  check(durationMs <= closedMs - startedMs);
  const post = read(data.postRaw, trusted.postRaw, false, '\r\n');
  exact(post, { attempt, sandboxId, sameGuestAbsent: true, trialLockFree: true, checkedUtc: post.checkedUtc });
  const checkedMs = instant(post.checkedUtc);
  check(checkedMs > closedMs);
  return checkedMs;
}

function requestFlags(ordered) {
  return {
    stage: 'complete', code: ordered ? 0 : 2734, fresh: true, protected: true, catalogInitiallyFree: true,
    startupReleased: true, enrolled: true, catalogHeldAtEnrollment: true, disabledAtEnrollment: true,
    ownerAccessGranted: true, requestAbsentBefore: true, peersReserved: true, catalogHeldAtReservation: true,
    requestAbsentAtL: true, ownerTransferred: true, childReadBack: true, requestObservedAfterL: true,
    ownerAccessRevoked: true, requestRemovalObserved: true, chainVerified: true, boundCaller: true,
    processClosed: true, noRemainingImage: true, ownedProfileDeleted: true, profileKeyGone: true,
    profileHiveGone: true, profileCopyGone: true, profileAbsent: true, accountRemoved: true,
    proofRootReleased: true, closeAbsent: true,
    ...(ordered ? { closeObserved: true, coordinatorClosed: true, orderedReturnVerified: true }
      : { noClosePublished: true, coordinatorCancelled: true, replyCancellationVerified: true }),
  };
}

// The archive caller independently reviews and pins the run-specific monitor
// and post-check scripts. Never execute them or derive these pins from a plan.
function checkGuestMonitor(data, trusted, ids, header) {
  const { attempt, sandboxId } = ids;
  const observer = read(data.observer, trusted.observer);
  const host = read(data.host, trusted.host);
  const post = read(data.post, trusted.post);
  // The exact configuration belongs to the reviewed inputs. Neither a plan
  // flag nor a monitor script supplied by the guest establishes disconnection.
  const config = pinned(data.config, trusted.config, 8192).toString('utf8');
  check(config.split('<Networking').length === 2 && config.includes('<Networking>Disable</Networking>'));
  const monitor = pinned(data.monitor, trusted.monitor, 32768).toString('utf8');
  const script = pinned(data.postScript, trusted.postScript, 16384).toString('utf8');
  for (const text of [monitor, script]) {
    check(text.includes("attempt='" + attempt + "'") && text.includes("$id='" + sandboxId + "'"));
  }
  for (const pin of [trusted.driver, trusted.inputs, trusted.admin]) check(monitor.includes(digest(pin)));
  const { durationMs } = observer;
  exact(observer, {
    ...ids, driverPin: trusted.driver, inputsPin: trusted.inputs, ok: true, submitted: true, ownerClosed: true,
    driverExit: 0, connectClosed: true, connectExit: 0, connectStreams: true, guestAbsent: true, lockFree: true,
    streamsClosed: true, hostPin: trusted.host, receiptsBound: true, durationMs,
  });
  const { availableKiB, beginMs, launcherMs, supervisorMs, reviewMs } = host;
  check(Number.isSafeInteger(availableKiB) && availableKiB >= 12 * 1024 ** 2);
  check([beginMs, launcherMs, supervisorMs, reviewMs, durationMs].every(Number.isSafeInteger));
  check(0 < beginMs && beginMs < launcherMs && launcherMs < supervisorMs && supervisorMs <= reviewMs &&
    reviewMs < durationMs && reviewMs - beginMs < 205000);
  exact(host, {
    ...ids, mode: 's4', availableKiB, memoryMiB: 9216, adminPin: trusted.admin, started: true, guestClosed: true,
    receiptSeen: true, header, beginMs, launcherMs, supervisorMs, reviewMs, guestStage: 'complete', control: 's4',
    safeStopVerified: true, guestVerified: true, stopExit: 0, stopTimedOut: false, absentAfterStop: true,
  });
  exact(post, { ...ids, sameGuestAbsent: true, trialLockFree: true, checkedUtc: post.checkedUtc });
  instant(post.checkedUtc);
}

function preparation(children) {
  check(Array.isArray(children) && children.length === 2);
  for (const [i, child] of children.entries()) {
    const { pid, birth } = child;
    check(Number.isSafeInteger(pid) && pid > 0 && typeof birth === 'string' && /^[1-9][0-9]{17}$/.test(birth));
    exact(child, { pid, birth, exit: 0, writer: 0, prefix: 3, total: 1, beforeInput: '1/1/0',
      firstCounts: '1/0/0', lastCounts: '1/0/0', ...(i === 0 ? { stage: 'seed' }
        : { stage: 'prepare', held: true, beforePlan: '1/1/0', beforeReview: '1/1/0' }) });
  }
  check(children[0].birth < children[1].birth);
  return children;
}

// S4 lacks an outer wall-clock receipt. Verify only one monitored lifetime,
// using its original reservation, both build reviews and the recorded result.
export function checkReservedGuest(build, { decision, record }, { data, trusted }, ordered) {
  const { plan, header, payload, receiptId } = build;
  const ids = { attempt: identity(trusted.attempt), sandboxId: identity(trusted.sandboxId) };
  check(ids.attempt === plan.attempt && ids.sandboxId === plan.sandboxId);
  checkGuestMonitor(data, trusted, ids, header);
  const review = plan.requestReceipt.manifest;
  check(pinned(data.handoff, trusted.handoff, 640).equals(Buffer.from(decision + record)));
  check(pinned(data.reviews, trusted.reviews, 1024).equals(Buffer.from(review + review)));
  const guest = read(data.guest, trusted.guest);
  const key = ordered ? 'ordered' : 'cancellation';
  exact(guest[key], requestFlags(ordered));
  exact(guest, {
    ...ids, schema: 3, purpose: 'tahtiapuri-offline-s4', stage: 'complete', negative: false,
    electron: ordered ? 'ordered-request' : 'cancel-request', children: preparation(guest.children),
    payload: payload.sha256, payloadFiles: payload.files, payloadDirectories: payload.directories,
    settingChanged: false, rejection: '', receipt: receiptId, decision, roots: record.slice(112, 208), review,
    response: 'published ' + receiptId, decisionIssued: true, receiptBytes: 728, published: true,
    pending: false, pins: 7, [key]: guest[key], spentBytes: 734, handlesClosed: true, timestampUtc: guest.timestampUtc,
  });
  instant(guest.timestampUtc);
}

function requestOutcome(data, trusted, ordered, payload) {
  const trial = authenticatedTrial(data, trusted, 'account-closure', 'cleanupVerified', true);
  const { plan, attempt, sandboxId, timestampUtc, guest } = trial;
  const branch = ordered ? plan.heldForecast : plan.cancelReply;
  check(branch?.rolesHeld === true && branch.traffic === false);
  if (ordered) {
    check(branch.stage === 'ordered-forecast-revocation' && !Object.hasOwn(plan, 'cancelReply') &&
      plan.startReceipt?.synthetic === true && plan.startReceipt.originalDecision === false &&
      plan.startReceipt.manifest.endsWith(payload));
  } else {
    check(branch.stage === 'before-signal' && branch.dnsPermit === false && branch.forecastPermit === false &&
      !Object.hasOwn(plan, 'heldForecast') && !Object.hasOwn(plan, 'startReceipt'));
  }
  const purpose = ordered ? 'tahtiapuri-offline-ordered-close' : 'tahtiapuri-offline-cancel-reply';
  exact(guest, {
    schema: 1, purpose, attempt, sandboxId, timestampUtc, ...requestFlags(ordered),
    recoveryComplete: true, baselineAbsent: true, removed: true, requestLocked: true, requestRemoved: true,
    slotsRemoved: true, controlFilesRemoved: true,
    ...(ordered ? { wrongRouteRejected: true, startReceiptReady: true, startReceiptTaken: true,
      startReceiptSpent: true, startReceiptReleased: true, startReceiptRemoved: true } : {}),
  });
  const durationMs = observerDuration(data, trusted, trial, true);
  const checked = monitorClosure({ ...trial, durationMs }, data, trusted);
  return { attempt, sandboxId, manifest: digest(plan.manifest), checked };
}

// Supply the independently verified offlineSyntheticRequestPackages result.
// The cancellation and ordered run are separate attempts, in either time order.
export function verifySyntheticRequestEvidence(ordered, cancellation, trusted) {
  const { packages, ordered: a, cancellation: b } = trusted;
  const payload = digest(packages.payload);
  exact(packages, { scope: 'offline-synthetic-request-pair', ordered: digest(a.inputs),
    cancellation: digest(b.inputs), payload, reader: digest(packages.reader), originalDecisionProven: false });
  check(a.inputs !== b.inputs && a.monitor !== b.monitor);
  const first = requestOutcome(ordered, a, true, payload);
  const second = requestOutcome(cancellation, b, false, payload);
  check(first.manifest === second.manifest && first.attempt !== second.attempt && first.sandboxId !== second.sandboxId);
  check(first.checked < b.startedMs || second.checked < a.startedMs);
  return { scope: 'offline-synthetic-request-results', payload, guests: 2, syntheticReceiptSpent: true,
    cancelledBeforeSignal: true, originalDecisionProven: false, hostRecoveryProven: false };
}

function monitoredPair(before, after, control, interruption, trusted, version) {
  check(trusted.control.monitor !== trusted.interruption.monitor);
  const checkedMs = monitorClosure(before, control, trusted.control);
  check(checkedMs < trusted.interruption.startedMs);
  monitorClosure(after, interruption, trusted.interruption);
  const bytes = pinned(interruption.creatorOutput, trusted.interruption.creatorOutput, 36);
  const offsets = parseActiveOwnerLine(bytes, version);
  for (const [key, value] of Object.entries(offsets)) check(value === after.witness[key]);
}

// Different from a paired control running twice with the same lease.
// Each trial needs its own reviewed package and a fresh helper trio.
export function verifyOwnerStopComparison(control, interruption, trusted) {
  return compareStops(control, interruption, trusted, 1).pair;
}

// An explicit entry point stops an old record or a missing version pin
// from silently turning the retained-journal check into a v1 replay.
export function verifyRetainedOwnerStopComparison(control, interruption, trusted) {
  return compareStops(control, interruption, trusted, 2).pair;
}

export function verifyProfiledOwnerStopComparison(control, interruption, trusted) {
  // Guest schema 3 adds profile evidence. The native timing frame remains v2.
  return compareStops(control, interruption, trusted, 2, true).pair;
}

// The control is not a stand-alone trial. Require the complete, externally
// checked pair before trusting its shutdown as the first half of a comparison.
function requireAttemptPair(packages, controlInputs) {
  check(packages?.scope === 'offline-attempt-owner-pair');
  const keys = ['control', 'interruption', 'observation', 'retainedReader', 'payload'];
  check(Object.keys(packages).length === keys.length + 1 && Object.hasOwn(packages, 'scope'));
  const pins = keys.map(key => {
    check(Object.hasOwn(packages, key));
    return digest(packages[key]);
  });
  check(new Set(pins).size === pins.length && packages.control === controlInputs);
}

export function verifyAttemptControlStop(data, trusted, packages) {
  requireAttemptPair(packages, trusted.inputs);
  const trial = ownerStop(data, trusted, false, true, true);
  monitorClosure(trial, data, trusted);
  return { restartRefused: true, requestRetained: true, recovery: 'guest-disposal', profileState: trial.profileState };
}

export function verifyAttemptOwnerStopComparison(control, interruption, trusted) {
  return verifyAttemptRecoveryEvidence(control, interruption, trusted).pair;
}

// Only the interrupted guest had a live permit witness. Its creator still
// held the original references. No receipt here identifies host resources
// for a replacement owner after those references have been lost.
export function verifyAttemptRecoveryEvidence(control, interruption, trusted) {
  requireAttemptPair(trusted.packages, trusted.control.inputs);
  const { pair, after } = compareStops(control, interruption, trusted, 2, true, true);
  const { guest, witness } = after;
  return {
    pair,
    guest: {
      stage: witness.stage,
      bothPermitsGone: witness.bothPermitsGone,
      originalBlocksRetained: witness.originalBlockPair && witness.blocksRechecked,
      originalGroupEmpty: guest.originalGroupEmpty,
      accountDisabled: witness.accountDisabled && guest.usedAccountClosed,
      profileState: guest.profileState,
      journalUnchanged: guest.journalUnchanged,
      accessUnchanged: guest.accessUnchanged,
      requestRetained: guest.requestRetained,
      restartRefused: guest.restartRefused,
    },
    host: {
      recoveryVerified: false, cleanupAuthorized: false, redeliveryAllowed: false,
      missing: [
        'trusted-baseline-outside-run-roots', 'original-resource-identities',
        'both-permits-absent', 'original-blocks-retained', 'processes-closed',
        'account-removed', 'profile-absent', 'owned-files-removed',
      ],
    },
  };
}

function compareStops(control, interruption, trusted, version, profiled = false, direct = false) {
  const packages = trusted.packages;
  if (!direct) check(packages && !Object.hasOwn(packages, 'scope'));
  check(packages && packages.control === trusted.control.inputs &&
    packages.interruption === trusted.interruption.inputs &&
    packages.observation === trusted.interruption.observation);
  const payload = digest(packages.payload);
  const before = ownerStop(control, trusted.control, false, profiled, direct);
  const after = activeOwnerStop(interruption, trusted.interruption, profiled, direct);
  check(before.monitored === after.monitored);
  const retained = version === 2;
  check(!Object.hasOwn(before.plan.heldForecast, 'retainedReader'));
  for (const source of [packages, trusted.interruption, after.plan.heldForecast])
    check(Object.hasOwn(source, 'retainedReader') === retained);
  if (retained) {
    const reader = digest(packages.retainedReader);
    check(before.monitored && reader !== packages.observation && reader !== after.plan.heldForecast.recoveryHeader &&
      reader === trusted.interruption.retainedReader && reader === after.plan.heldForecast.retainedReader);
  }
  if (before.monitored) monitoredPair(before, after, control, interruption, trusted, version);
  check(new Set([before.attempt, before.sandboxId, after.attempt, after.sandboxId]).size === 4);
  check(trusted.control.closedMs < trusted.interruption.startedMs);
  const a = before.plan, b = after.plan;
  check(a.manifest === b.manifest);
  if (!direct) check(a.overlay === b.overlay);
  for (const key of ['guest', 'host']) check(a[key].sha256 !== b[key].sha256);
  const variable = ['origin-guest.exe', 'weather-field-host.exe', 'account-field.exe'];
  const fixed = ['copy-bundle.ps1', 'desktop-launcher.exe', 'desktop-fmi-worker.exe', 'weather-role-broker.exe'];
  const pins = fixed.map(key => a.files[key][0].sha256);
  for (const key of fixed) check(a.files[key][0].sha256 === b.files[key][0].sha256);
  for (const key of variable) pins.push(a.files[key][0].sha256, b.files[key][0].sha256);
  check(new Set(pins).size === pins.length);
  const pair = { control: 'last-owner-after-permit-release', interruption: after.result, guests: 2, payload,
    ...(profiled ? { profiles: { control: before.profileState, interruption: after.profileState } } : {}),
    ...(retained ? { retainedJournalReadBack: true } : {}) };
  return { pair, after };
}

// Only compare already verified runs. The host records closedMs after checking
// the guest is absent and the connection has ended. Guest timestamps alone
// cannot establish that the two disposable environments never overlapped.
function sameBuild(first, second, before, after, names) {
  check(first.sandboxId !== second.sandboxId && before.closedMs < after.startedMs);
  const a = first.plan;
  const b = second.plan;
  check(a.attempt === b.attempt && a.guest.sha256 !== b.guest.sha256);
  for (const key of ['manifest', 'overlay', 'sourceSet']) check(digest(a[key]) === b[key]);
  for (const name of names) check(a.files[name][0].sha256 === b.files[name][0].sha256);
}

export function verifyPayloadPair(cancel, proceed, trusted) {
  const first = trial(cancel, trusted.cancel, 'payload-cancellation', cancellation);
  const second = trial(proceed, trusted.proceed, 'account-closure', ['preflightReleased', ...closure]);
  sameBuild(first, second, trusted.cancel, trusted.proceed, shared);
  return { controls: 5, packageTrials: 1, guests: 2 };
}

// Unlike the creator-only control, both guests receive every role image.
// One altered fixture must be refused by the authenticated owner itself.
export function verifyOwnerPayloadPair(intact, altered, trusted) {
  const first = trial(intact, trusted.intact, 'account-closure', ownerClosure);
  const second = trial(altered, trusted.altered, 'owner-refusal', ownerRefusal);
  sameBuild(first, second, trusted.intact, trusted.altered, [...shared, ...roles]);
  return { controls: 1, packageTrials: 1, guests: 2 };
}

export function verifyPrivatePayloadPair(intact, restricted, trusted) {
  const first = trial(intact, trusted.intact, 'account-closure', ownerClosure);
  const second = trial(restricted, trusted.restricted, 'private-refusal', privateRefusal);
  sameBuild(first, second, trusted.intact, trusted.restricted, [...shared, ...roles]);
  return { controls: 1, packageTrials: 1, guests: 2, recovery: 'guest-disposal' };
}

function recoveredPair(intact, restricted, trusted, additional) {
  const first = trial(intact, trusted.intact, 'account-closure', [...ownerClosure, ...additional]);
  const second = trial(restricted, trusted.restricted, 'private-recovery', [...privateRecovery, ...additional]);
  sameBuild(first, second, trusted.intact, trusted.restricted, [...shared, ...roles]);
  return { controls: 1, packageTrials: 1, guests: 2, recovery: 'verified-before-disposal' };
}

export function verifyRecoveredPayloadPair(intact, restricted, trusted) {
  return recoveredPair(intact, restricted, trusted, []);
}

export function verifyTransferredPayloadPair(intact, restricted, trusted) {
  const pair = recoveredPair(intact, restricted, trusted, ['ownerTransferred', 'childReadBack']);
  return { ...pair, transfer: 'owner' };
}
