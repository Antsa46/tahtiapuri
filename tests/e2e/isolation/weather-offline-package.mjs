import { createHash } from 'node:crypto';
import { checkReservedGuest } from './weather-payload-results.mjs';
import { finalManifest, requestHeader } from './weather-offline-build-review.mjs';
import { attemptPayloadCatalog, payloadCatalog } from './weather-payload-catalog.mjs';

const owner = 'origin-guest.exe', host = 'weather-field-host.exe', peer = 'account-field.exe';
const worker = 'desktop-fmi-worker.exe', broker = 'weather-role-broker.exe', desktop = 'desktop-launcher.exe';
const images = [owner, host, peer, worker, broker, desktop];
const members = [...images, 'copy-bundle.ps1'];
const hash = data => createHash('sha256').update(data).digest('hex');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const invalid = () => new Error('Invalid offline weather package.');
function check(condition) { if (!condition) throw invalid(); }

function fields(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) && Reflect.ownKeys(value).length === keys.length);
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    check(field?.enumerable && Object.hasOwn(field, 'value'));
  }
}

function verified(bytes, pin, limit) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= limit);
  const copy = Buffer.from(bytes);
  check(hash(copy) === pin);
  return copy;
}

function read(bytes, sha256, pretty = false) {
  const copy = verified(bytes, sha256, 64 * 1024);
  const data = JSON.parse(copy.toString('utf8'));
  check(copy.equals(Buffer.from(JSON.stringify(data, null, pretty ? 2 : 0))));
  return data;
}

function containsOnce(bytes, value) {
  const index = bytes.indexOf(value);
  check(index >= 0 && bytes.lastIndexOf(value) === index);
}

function catalogImages(payload) {
  const { launcher } = JSON.parse(payload.build.bytes.toString('utf8'));
  const app = JSON.parse(payload.pins.bytes.toString('utf8'));
  return [launcher, app.files.find(file => file.path === 'native/weather/' + worker)];
}

function buildReceipt(name, receipt, pin) {
  const build = read(receipt, pin);
  check(build.schema === 1 && build.scope === 'compile-only' && build.file === name);
  return build;
}

function requestBasis(payload, pins, workerBuild, brokerBuild, peerBuild) {
  const basis = { desktop: pins.get(desktop), worker: pins.get(worker), broker: pins.get(broker),
    peer: pins.get(peer), payload, workerBuild, brokerBuild, peerBuild };
  const values = Object.values(basis);
  check(new Set(values).size === values.length && !values.includes('0'.repeat(64)));
  return Object.freeze(basis);
}

// Before origin and host exist, compare the desktop, the two role copies and
// the authority against independently reviewed inputs. No paths or final plan.
export function offlineRequestBasis(data, trusted, trustedTools) {
  try {
    fields(data, ['payload', 'files', 'builds']);
    fields(data.files, [desktop, worker, broker, peer]);
    fields(data.builds, [worker, broker, peer]);
    fields(trusted, ['payload', 'workerBuild', 'brokerBuild', 'peerBuild']);
    const payload = attemptPayloadCatalog(data.payload, trustedTools);
    check(payload.sha256 === trusted.payload);
    const [launcher, workerPin] = catalogImages(data.payload);
    const bytes = new Map(), pins = new Map();
    for (const [name, buildPin] of [[desktop], [worker, trusted.workerBuild],
      [broker, trusted.brokerBuild], [peer, trusted.peerBuild]]) {
      const row = name === desktop ? launcher : buildReceipt(name, data.builds[name], buildPin);
      const image = verified(data.files[name], row.sha256, name === desktop ? 1024 ** 2 : 512 * 1024);
      check(image.length === row.bytes);
      if (name === worker) check(row.sha256 === workerPin.sha256 && row.bytes === workerPin.bytes);
      bytes.set(name, image);
      pins.set(name, row.sha256);
    }
    checkRoleImages(bytes, pins);
    return requestBasis(payload.sha256, pins, trusted.workerBuild, trusted.brokerBuild, trusted.peerBuild);
  } catch {
    throw invalid();
  }
}

function checkRoleImages(bytes, pins) {
  for (const name of [broker, desktop]) containsOnce(bytes.get(name), pins.get(worker));
  for (const dependency of [worker, broker, desktop]) containsOnce(bytes.get(peer), pins.get(dependency));
}

// No paths from the plan are opened. The caller supplies both copies, the reviewed
// manifest buffers and independent pins. This only compares disconnected builds.
// The guest stages origin-guest.exe as weather-consent.exe after checking its bytes.
export function offlineWeatherPackage(data, trusted) {
  return comparePackage(data, trusted, 'control');
}

// Keep the new timing witness out of the historical stop controls.
export function offlineActiveOwnerPackage(data, trusted) {
  return comparePackage(data, trusted, 'interruption');
}

// Never pass guest-provided "comparison results" to the receipt reader.
// The reviewed plan pins bind the two byte comparisons to their receipts.
export function offlineOwnerPackages(control, interruption) {
  const a = offlineWeatherPackage(control.data, control.trusted);
  const b = offlineActiveOwnerPackage(interruption.data, interruption.trusted);
  check(a.payload.sha256 === b.payload.sha256 && a.sha256 !== b.sha256 &&
    control.trusted.reader === interruption.trusted.reader &&
    control.trusted.plan !== interruption.trusted.plan);
  return Object.freeze({
    control: control.trusted.plan, interruption: interruption.trusted.plan,
    observation: interruption.trusted.observation, payload: a.payload.sha256,
    ...(Object.hasOwn(interruption.trusted, 'retainedReader') ?
      { retainedReader: interruption.trusted.retainedReader } : {}),
  });
}

// Compare the two request fixtures only. These pins are not owner-loss receipts,
// a consumed delivery or permission to launch either package.
export function offlineRequestPackages(ordered, cancellation, trustedTools) {
  compareAttemptPair(ordered, cancellation, trustedTools, 'ordered', 'cancel');
  return Object.freeze({ scope: 'offline-comparison', ordered: ordered.trusted.plan,
    cancellation: cancellation.trusted.plan, payload: ordered.trusted.payload, reader: ordered.trusted.reader });
}

// Only the ordered plan has a synthetic start receipt. Supply reviewed IDs and
// pins independently. Comparing two archived plans proves no launch or consumption.
export function offlineSyntheticRequestPackages(ordered, cancellation, trustedTools, start) {
  fields(start, ['ids', 'idsSha256', 'grantId', 'fixtureSha256']);
  compareAttemptPair(ordered, cancellation, trustedTools, 'ordered', 'cancel', { start });
  return Object.freeze({ scope: 'offline-synthetic-request-pair', ordered: ordered.trusted.plan,
    cancellation: cancellation.trusted.plan, payload: ordered.trusted.payload, reader: ordered.trusted.reader,
    originalDecisionProven: false });
}

// Both records come from the independent preparer before either final image.
// Matching a pair of builds cannot attest to open handles, publication or use.
export function offlineReservedRequestPackages(ordered, cancellation, trustedTools, reservations) {
  const [first, second] = reservationPair(reservations);
  compareAttemptPair(ordered, cancellation, trustedTools, 'ordered', 'cancel',
    { reservation: first }, { reservation: second });
  return Object.freeze({ scope: 'offline-reserved-request-pair', ordered: ordered.trusted.plan,
    cancellation: cancellation.trusted.plan, payload: ordered.trusted.payload, reader: ordered.trusted.reader,
    originalDecisionProven: false });
}

function reservationPair(reservations) {
  fields(reservations, ['ordered', 'cancellation']);
  const items = [reservations.ordered, reservations.cancellation];
  for (const item of items) fields(item, ['record', 'route', 'basis', 'decision']);
  return items;
}

// Archive only. File identities are local to each independently observed guest.
// The package-only comparator above still requires globally distinct identities.
export function verifyReservedGuestRuns(ordered, cancellation, trustedTools, reservations, evidence) {
  try {
    fields(evidence, ['ordered', 'cancellation']);
    const [first, second] = reservationPair(reservations);
    const [a, b] = matchingBuilds(ordered, cancellation, trustedTools, 'ordered', 'cancel',
      { reservation: first }, { reservation: second });
    checkReservedGuest(a, first, evidence.ordered, true);
    checkReservedGuest(b, second, evidence.cancellation, false);
    for (const key of ['monitor', 'postScript', 'driver', 'host', 'inputs', 'admin', 'config', 'handoff', 'guest', 'post']) {
      check(evidence.ordered.trusted[key] !== evidence.cancellation.trusted[key]);
    }
    return Object.freeze({ scope: 'offline-separate-guest-lifecycles', payload: a.payload.sha256,
      ordered: 'closed', cancellation: 'before-signal', packagePairProven: false });
  } catch {
    throw invalid();
  }
}

function reservedRequest(plan, { record, route, basis, decision }, pins, payload, origin, builds) {
  const [, , , engine, bridge, permit] = plan.basis;
  const actual = requestBasis(payload.sha256, pins, engine.sha256, bridge.sha256, permit.sha256);
  fields(basis, Object.keys(actual));
  for (const key of Object.keys(actual)) check(basis[key] === actual[key]);
  const receipt = plan.requestReceipt;
  fields(receipt, ['define', 'manifest']);
  check(receipt.define === 'TAHTIAPURI_OFFLINE_REQUEST_RECEIPT');
  const expected = { attempt: plan.attempt.replaceAll('-', ''), route, desktop: pins.get(desktop),
    broker: pins.get(broker), worker: pins.get(worker), peer: pins.get(peer), payload: payload.sha256 };
  const header = Buffer.from(requestHeader(record, expected, decision));
  const digest = hash(header);
  check(digest !== (plan.heldForecast ?? plan.cancelReply).recoveryHeader);
  check(receipt.manifest === finalManifest(record, expected, pins.get(owner), pins.get(host)));
  // Only the owner consumes the reservation. The host already pins that owner.
  for (const [image, sources] of builds) {
    const matches = sources.filter(row => row.sha256 === digest ||
      /(?:^|[\\/])weather-offline-s2-plan\.h$/i.test(row.path));
    check(matches.length === (image === owner ? 1 : 0));
    if (image === owner) {
      const [row] = matches;
      fields(row, ['path', 'bytes', 'sha256']);
      // The build directory varies. This is a relative source label, never opened.
      check(row.sha256 === digest && row.bytes === header.length && typeof row.path === 'string' &&
        /^(?:(?!\.{1,2}\/)[a-zA-Z0-9_.-]+\/)*weather-offline-s2-plan\.h$/.test(row.path));
    }
  }
  const grant = record.slice(0, 32);
  containsOnce(origin, grant);
  return { startIds: [grant], receiptId: record.slice(32, 80), header: digest };
}

function syntheticStart(plan, start, pins, payload, origin) {
  const { grantId, fixtureSha256, idsSha256 } = start;
  const ids = read(start.ids, idsSha256, true);
  fields(ids, ['attempt', 'sandboxId', 'route']);
  check(ids.attempt === plan.attempt && ids.sandboxId === plan.sandboxId &&
    typeof ids.route === 'string' && uuid.test(ids.route));
  const receipt = plan.startReceipt;
  fields(receipt, ['grantId', 'manifest', 'fixture', 'synthetic', 'originalDecision']);
  check(receipt.synthetic === true && receipt.originalDecision === false && receipt.grantId === grantId &&
    typeof grantId === 'string' && /^[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}$/.test(grantId));
  containsOnce(origin, grantId);
  const fixture = receipt.fixture;
  fields(fixture, ['path', 'sha256']);
  check(fixture.path === 'tests/e2e/isolation/native/weather-offline-start-receipt.cs' &&
    typeof fixtureSha256 === 'string' && /^[a-f0-9]{64}$/.test(fixtureSha256) && fixture.sha256 === fixtureSha256);
  check(Array.isArray(plan.preparation));
  for (const row of plan.preparation) fields(row, ['path', 'sha256']);
  for (const [matches, pin] of [[path => path.endsWith('/ids.json'), idsSha256],
    [path => path === fixture.path, fixtureSha256]]) {
    const refs = plan.preparation.filter(row => matches(row.path));
    check(refs.length === 1 && refs[0].sha256 === pin);
  }
  // Guid.ToByteArray() reverses only the first three groups of the route GUID.
  const route = Buffer.from(ids.route.replaceAll('-', ''), 'hex');
  route.subarray(0, 4).swap32();
  route.subarray(4, 8).swap16();
  const parts = [owner, host, desktop, broker, worker, peer].map(name => pins.get(name));
  parts.push(payload.sha256);
  check(new Set(parts).size === 7 && !parts.includes('0'.repeat(64)) &&
    receipt.manifest === plan.attempt.replaceAll('-', '') + route.toString('hex') + parts.join(''));
  return [ids.route.replaceAll('-', ''), grantId];
}

// The same application layout as the request pair, with separate owner-loss evidence.
// No legacy overlay or inference of the catalog type from the supplied bytes.
export function offlineAttemptOwnerPackages(control, interruption, trustedTools) {
  compareAttemptPair(control, interruption, trustedTools, 'after-release', 'before-ack');
  return Object.freeze({ scope: 'offline-attempt-owner-pair', control: control.trusted.plan,
    interruption: interruption.trusted.plan, observation: interruption.trusted.observation,
    retainedReader: interruption.trusted.retainedReader, payload: control.trusted.payload });
}

function compareAttemptPair(first, second, trustedTools, firstMode, secondMode, firstReceipt, secondReceipt) {
  const [a, b] = matchingBuilds(first, second, trustedTools, firstMode, secondMode, firstReceipt, secondReceipt);
  if (a.receiptId || b.receiptId) check(a.receiptId !== b.receiptId);
}

function matchingBuilds(first, second, trustedTools, firstMode, secondMode, firstReceipt, secondReceipt) {
  for (const input of [first, second]) fields(input, ['data', 'trusted']);
  const a = comparePackage(first.data, first.trusted, firstMode, trustedTools, firstReceipt);
  const b = comparePackage(second.data, second.trusted, secondMode, trustedTools, secondReceipt);
  const ids = [a.plan.attempt, a.plan.sandboxId, b.plan.attempt, b.plan.sandboxId].map(id => id.replaceAll('-', ''));
  ids.push(...a.startIds, ...b.startIds);
  check(new Set(ids).size === ids.length && a.plan.manifest === b.plan.manifest);
  check(a.payload.sha256 === b.payload.sha256 && first.trusted.reader === second.trusted.reader &&
    a.held.completionInput === b.held.completionInput && a.held.peerReceipt !== b.held.peerReceipt &&
    a.held.recoveryHeader !== b.held.recoveryHeader);
  for (const index of [4, 5]) check(a.plan.arguments[index] === b.plan.arguments[index]);
  // Only the three trial-specific helpers change. The two build manifests for
  // the common worker and broker must match as well as the images themselves.
  for (const name of members) {
    const shared = ![owner, host, peer].includes(name);
    check((a.pins.get(name) === b.pins.get(name)) === shared);
  }
  for (const index of [3, 4]) check(a.plan.basis[index].sha256 === b.plan.basis[index].sha256);
  return [a, b];
}

function attemptBranch(plan, mode, receipt) {
  const key = mode === 'cancel' ? 'cancelReply' : 'heldForecast';
  fields(plan, ['scope', 'network', key, 'control', 'basis', 'attempt', 'sandboxId', 'manifest',
    'supervisor', 'arguments', 'files', 'guest', 'host', 'sourceSet', 'preparation', ...receipt]);
  check(plan.scope === 'disconnected-sandbox-only' && plan.network === false && plan.supervisor === 'monitor-v1' &&
    Array.isArray(plan.arguments) && plan.arguments.length === 6);
  for (const id of [plan.attempt, plan.sandboxId]) {
    check(typeof id === 'string' && uuid.test(id));
  }
  const branch = plan[key];
  const common = ['define', 'stage', 'traffic', 'rolesHeld', 'peerReceipt', 'recoveryHeader', 'completionInput'];
  for (const pin of [branch.peerReceipt, branch.recoveryHeader, branch.completionInput, ...plan.arguments.slice(4)]) {
    check(typeof pin === 'string' && /^[a-f0-9]{64}$/.test(pin));
  }
  if (mode !== 'cancel') {
    if (mode === 'before-ack') common.push('observationHeader', 'retainedReader');
    fields(branch, [...common, 'dnsDefine', 'witnessLoss', 'dnsAnswer', 'permit', 'lifecycle']);
    check(branch.define === 'TAHTIAPURI_OFFLINE_HELD_FORECAST' && branch.dnsDefine === 'TAHTIAPURI_OFFLINE_HELD_DNS' &&
      branch.stage === ({ ordered: 'ordered-forecast-revocation', 'after-release': 'last-owner-after-permit-release',
        'before-ack': 'last-owner-before-forecast-ack' })[mode]);
  } else {
    fields(branch, [...common, 'dnsPermit', 'forecastPermit']);
    check(branch.define === 'TAHTIAPURI_OFFLINE_CANCEL_REPLY' && branch.stage === 'before-signal' &&
      branch.dnsPermit === false && branch.forecastPermit === false);
  }
  return branch;
}

function comparePackage(data, trusted, mode, trustedTools, { start, reservation } = {}) {
  try {
    const active = mode === 'interruption' || mode === 'before-ack';
    const attempt = mode !== 'control' && mode !== 'interruption';
    const retained = active && Object.hasOwn(trusted, 'retainedReader');
    const keys = ['plan', 'payload', 'reader'];
    if (active) keys.push('observation');
    if (retained) keys.push('retainedReader');
    fields(trusted, keys);
    fields(data, ['plan', 'payload', 'reader', 'files', 'builds', 'proof']);
    const plan = read(data.plan, trusted.plan, true);
    const receiptFields = reservation ? ['requestReceipt'] : start ? ['startReceipt'] : [];
    const held = attempt ? attemptBranch(plan, mode, receiptFields) : plan.heldForecast;
    check(Object.hasOwn(held, 'retainedReader') === retained);
    if (retained) {
      check(typeof trusted.retainedReader === 'string' && /^[a-f0-9]{64}$/.test(trusted.retainedReader) &&
        held.retainedReader === trusted.retainedReader && held.retainedReader !== trusted.observation &&
        held.retainedReader !== held.recoveryHeader);
    }
    check(plan.control === 'account-closure' && held.traffic === false && held.rolesHeld === true);
    if (mode !== 'cancel') {
      check(held.dnsAnswer === 'synthetic' && held.permit === 'guest WFP, loopback interface only' &&
        held.lifecycle === 'shared-account-completion' && held.witnessLoss === (mode === 'control' || mode === 'after-release'));
    }
    if (active) {
      check(held.stage === 'last-owner-before-forecast-ack' &&
        typeof trusted.observation === 'string' && /^[a-f0-9]{64}$/.test(trusted.observation) &&
        held.observationHeader === trusted.observation && held.recoveryHeader !== trusted.observation);
    } else if (!attempt) {
      check(['guardian-loss-before-forecast-release', 'last-owner-after-permit-release'].includes(held.stage));
    }
    const payload = attempt ? attemptPayloadCatalog(data.payload, trustedTools) : payloadCatalog(data.payload);
    check(payload.sha256 === trusted.payload && data.payload.build.sha256 === plan.manifest);
    const [launcher, workerPin] = catalogImages(data.payload);
    const reader = verified(data.reader, trusted.reader, 64 * 1024);

    fields(plan.files, members);
    fields(data.files, members);
    const bytes = new Map(), pins = new Map();
    for (const name of members) {
      const pair = plan.files[name], copies = data.files[name];
      check(Array.isArray(pair) && pair.length === 2 && Array.isArray(copies) && copies.length === 2);
      const pin = pair[0].sha256;
      const source = verified(copies[0], pin, 1024 ** 2);
      check(pair[1].sha256 === pin && source.equals(verified(copies[1], pin, 1024 ** 2)));
      bytes.set(name, source);
      pins.set(name, pin);
    }
    check(new Set(pins.values()).size === members.length);
    function matches(name, row) {
      check(row.sha256 === pins.get(name) && row.bytes === bytes.get(name).length);
    }
    matches(desktop, launcher);
    matches(worker, workerPin);

    // The host manifest pins the owner and peer indirectly via its reviewed
    // input receipt. Never rely on the image's filename or a self-reported hash.
    check(Array.isArray(plan.basis) && plan.basis.length === 6);
    const [supervisor, receipt, caller, engine, bridge, permit] = plan.basis;
    const chain = read(data.proof, receipt.sha256, true);
    check(Array.isArray(chain.proof) && chain.proof.length === 9 && Array.isArray(chain.caller) && chain.caller.length === 2);
    const expected = [engine.sha256, pins.get(worker), bridge.sha256, pins.get(broker),
      plan.manifest, pins.get(desktop), permit.sha256, pins.get(peer), trusted.reader];
    check(expected.every((sha, i) => chain.proof[i].sha256 === sha));
    check(chain.caller[0].sha256 === caller.sha256 && chain.caller[1].sha256 === pins.get(owner));
    check(plan.arguments[1] === pins.get(host) && plan.arguments[2] === supervisor.sha256 &&
      plan.arguments[3] === receipt.sha256 && held.peerReceipt === chain.peer.sha256);
    fields(data.builds, [host, owner, worker, broker, peer]);
    const sources = new Map();
    for (const [name, ref] of [[host, supervisor], [owner, caller], [worker, engine], [broker, bridge], [peer, permit]]) {
      const build = buildReceipt(name, data.builds[name], ref.sha256);
      matches(name, build);
      if (reservation) sources.set(name, build.sourceFiles);
      if (name === owner || name === host) {
        const input = name === owner ? held.recoveryHeader : chain.header.sha256;
        check(typeof input === 'string' && /^[a-f0-9]{64}$/.test(input) &&
          build.sourceFiles.filter(row => row.sha256 === input).length === 1);
      }
      if (active) {
        const uses = build.sourceFiles.filter(row => row.sha256 === trusted.observation);
        check(uses.length === (name === owner ? 1 : 0));
        if (retained) {
          const readers = build.sourceFiles.filter(row => row.sha256 === trusted.retainedReader);
          check(readers.length === (name === owner ? 1 : 0));
        }
      }
    }

    // These are consistency checks on already pinned artifacts, never proof of
    // runtime behaviour. Avoid a circular dependency on the final package hash.
    checkRoleImages(bytes, pins);
    for (const name of [owner, host]) {
      for (const dependency of [worker, broker, desktop]) containsOnce(bytes.get(name), pins.get(dependency));
    }
    for (const name of [owner, host]) containsOnce(bytes.get(name), pins.get(peer));
    containsOnce(bytes.get(owner), payload.sha256);
    containsOnce(bytes.get(host), pins.get(owner));
    containsOnce(bytes.get(host), reader);
    if (attempt) {
      const ids = reservation ? reservedRequest(plan, reservation, pins, payload, bytes.get(owner), sources)
        : { startIds: start ? syntheticStart(plan, start, pins, payload, bytes.get(owner)) : [] };
      return { plan, held, pins, payload, ...ids };
    }
    const transcript = createHash('sha256').update('tahtiapuri-offline-package-v1\n');
    for (const value of [trusted.plan, payload.sha256, trusted.reader]) transcript.update(value + '\n');
    for (const name of members) transcript.update([name, bytes.get(name).length, pins.get(name)].join('\t') + '\n');
    return { scope: 'offline-comparison', sha256: transcript.digest('hex'), payload, helpers: 3 };
  } catch {
    // Parsing errors must not echo any portion of a private document.
    throw invalid();
  }
}
