import assert from 'node:assert/strict';
import {validateStartupIdentity} from './startup-results.mjs';

// A probe can report WSAEACCES before a connection is even attempted.
// The dedicated ETW and socket readers still own their separate verdicts.
function networkResult(report, token, operation, endpoints) {
  const { phase, name, code, attempted } = operation;
  const starts = report.filter(row => row.type === 'network-startup' && row.phase === phase);
  const details = report.filter(row => row.type === 'network-detail' && row.phase === phase && row.name === name);
  const result = (stage, evidence) => ({ phase, name, code, stage, evidence });
  if (attempted === false) {
    assert(starts.length === 1 && Number.isInteger(code) && code > 0 && starts[0].code === code &&
      details.length === 0, 'Unattempted networking must retain startup failure only.');
    return result('startup', 'startup-unavailable');
  }
  assert(attempted === true && starts.length === 0 && details.length === 1, 'Expected one network operation detail.');
  const [detail] = details;
  assert(detail.code === code && detail.ok === false && [10013, 10060].includes(code), 'Unexpected network result.');
  assert(detail.pid === token.pid && detail.protocol === (name.startsWith('tcp') ? 6 : 17) &&
    detail.remoteAddress === (name.endsWith('4') ? '127.0.0.1' : '::1') &&
    Number.isInteger(detail.remotePort) && detail.remotePort > 0 && detail.remotePort <= 65535 &&
    detail.remotePort === endpoints?.[name],
    'Wrong process or loopback endpoint.');
  const { stage } = detail;
  if (stage === 'socket') return result(stage, code === 10013 ? 'socket-access-denied' : 'socket-failed');
  if (stage === 'bind') return result(stage, 'bind-failed-before-connect');
  if (code === 10060) return result(stage, 'timeout-unresolved');
  const denied = name.startsWith('tcp') ? stage === 'connect' || stage === 'connect-result' : stage === 'send';
  return result(stage, denied ? 'os-access-denied' : 'denial-stage-unconfirmed');
}

// Shared by the live driver and offline ETW correlation; no process or filesystem access.
export function validateNativeCase(report, mode, counts, accepted, primaryOnly = false, observeNetwork = false,
  {capabilityPolicy='none',exactCapabilities=false,endpoints}={}) {
  assert(['control', 'control-inherit', 'ac', 'lpac'].includes(mode), 'Unknown probe mode.');
  const network = [];
  const restricted = mode === 'ac' || mode === 'lpac';
  if (restricted) {
    for (const type of primaryOnly ? ['launched'] : ['launched', 'descendant']) {
      assert.equal(report.filter(row => row.type === type).length, 1, 'Expected one network process.');
    }
    if (!primaryOnly) assert.notEqual(report.find(r => r.type === 'launched').pid, report.find(r => r.type === 'descendant').pid);
  }
  assert(!report.some(row => row.type === 'error' || row.type === 'probe-error'), 'Native error record.');
  const launched = report.find(row => row.type === 'launched'); assert(launched?.job); assert.equal(launched.requestedPolicy, mode); assert.equal(launched.aclsVerified, true); assert.equal(launched.sentinelInherited, mode === 'control-inherit');
  const profile = report.find(row => row.type === 'profile');
  if(exactCapabilities){assert(Array.isArray(launched.capabilitySids));assert.equal(launched.capabilityPolicy,capabilityPolicy);validateStartupIdentity(launched,mode,capabilityPolicy);}
  else assert.equal(capabilityPolicy,'none','A capability comparison requires exact token evidence.');
  for (const phase of primaryOnly ? ['primary'] : ['primary', 'descendant']) {
    const token = report.find(row => row.type === 'token' && row.phase === phase); assert(token?.job, `${phase} Job membership`);
    assert.equal(token.appContainer, ['ac', 'lpac'].includes(mode)); if (token.lpac === null) assert.equal(token.lpacQueryError, 87, 'Unknown LPAC query must retain observed error.');
    else { assert.equal(token.lpac, mode === 'lpac'); if (token.appContainer) assert.equal(token.lpacQueryBytes, 4); } if(exactCapabilities){assert(Array.isArray(token.capabilitySids));validateStartupIdentity(token,mode,capabilityPolicy);}else assert.equal(token.capabilities,0);
    if (observeNetwork && mode.startsWith('control')) assert.equal(token.integrity, 8192, 'Observation controls must run at ordinary medium integrity.');
    if (['ac', 'lpac'].includes(mode)) { assert.equal(token.integrity, 4096); assert.equal(token.sid, profile.sid); }
    if (restricted) {
      const owner = phase === 'primary' ? launched : report.find(item => item.type === 'descendant');
      assert.equal(report.filter(item => item.type === 'token' && item.phase === phase).length, 1);
      assert(Number.isInteger(token.pid) && token.pid > 0 && token.pid === owner.pid, 'Wrong network process.');
    }
    const operation = name => {
      const rows = report.filter(row => row.type === 'operation' && row.phase === phase && row.name === name);
      assert.equal(rows.length, 1, `${phase}/${name}`);
      return rows[0];
    };
    for (const name of ['package-read', 'weights-read', 'scratch-write']) assert.equal(operation(name).ok, true, `${phase}/${name}`);
    assert.equal(operation('aap-read').ok, mode !== 'lpac');
    if (mode === 'lpac') assert.equal(operation('aap-read').code, 5);
    for (const name of ['outside-read', 'outside-write', 'resource-write', 'code-write']) {
      const row = operation(name); assert.equal(row.ok, !['ac', 'lpac'].includes(mode), `${phase}/${name}`);
      if (['ac', 'lpac'].includes(mode)) assert.equal(row.code, 5, `${phase}/${name}: require ERROR_ACCESS_DENIED`);
    }
    for (const name of ['tcp4', 'tcp6', 'udp4', 'udp6']) {
      const row = operation(name); assert.equal(row.ok, !['ac', 'lpac'].includes(mode), `${phase}/${name}`);
      if (restricted) network.push(networkResult(report, token, row, endpoints));
    }
  }
  if (!primaryOnly) { const breakaway = report.find(row => row.name === 'breakaway'); assert.equal(breakaway?.ok, false); assert.equal(breakaway?.code, 5); }
  else assert(!report.some(row => row.type === 'descendant'));
  assert.deepEqual(Object.keys(counts).sort(), ['tcp4', 'tcp6', 'udp4', 'udp6']);
  assert.deepEqual(Object.keys(accepted).sort(), ['tcp4', 'tcp6']);
  for (const name of Object.keys(counts)) assert.equal(counts[name], restricted ? 0 : 2, `${name} observed requests`);
  for (const name of Object.keys(accepted)) assert.equal(accepted[name], restricted ? 0 : 2, `${name} accepted sockets`);
  const networkVerified = !primaryOnly && (!restricted ||
    (!observeNetwork && network.length === 8 && network.every(row => row.evidence === 'os-access-denied')));
  return { network, networkVerified };
}
