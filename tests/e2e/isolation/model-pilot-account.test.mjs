import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { composeModelPilotAccount, requireModelPilotAccount } from './model-pilot-account.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const attempt = '12345678-9abc-4def-89ab-0123456789ab', other = '22345678-9abc-4def-89ab-0123456789ab';
const leaf = 'desktop-app-' + 'a'.repeat(32), manifest = hash('package');
const cpu = 'isolated-cpu-reopen', cuda = 'isolated-cpu-cuda-reopen';
const observer = '    public void ObserveModelAccount() {}\n';
const anchors = [
  'public sealed class OfflineRecoveryJob : IDisposable {',
  '    $result.jobInitialVerified=$true',
  "    $stage='account-desktop'",
  '        $result.jobPeakActive=[Math]::Max([uint32]$result.jobPeakActive,$guardJob.ActiveCount())',
  '    $result.retainedThroughApp=$true',
];

function scripts(mode, edit = text => text) {
  const child = edit(`  $leaf='${leaf}'\n  $pin='${manifest}'\n` +
    `@{Attempt='${attempt}';GuestLeaf='${leaf}';Manifest='${manifest}';scope='${mode}'}\n`);
  const listener = [`    $childSha='${hash(child)}'`, ...anchors, ''].join('\n');
  return { listener, observer, child, attempt, leaf, mode, manifest };
}

test('composes the account observer and reports only the selected backends', () => {
  for (const mode of [cpu, cuda]) {
    const result = composeModelPilotAccount(scripts(mode));
    assert.ok(result.includes(observer.trim()));
    assert.ok(result.includes('$guardJob.ObserveModelAccount()'));
    assert.ok(result.includes('$result.modelCpuAccount'));
    assert.equal(result.includes('$result.modelCudaAccount'), mode === cuda);
  }
});

test('requires unique exact listener lines and a matching child even after repinning', () => {
  const input = scripts(cpu);
  for (const line of input.listener.trimEnd().split('\n')) {
    for (const replacement of ['', line + '\n' + line, line + ' ']) {
      assert.throws(() => composeModelPilotAccount({ ...input, listener: input.listener.replace(line, () => replacement) }));
    }
  }
  for (const listener of [input.listener.replaceAll('\n', '\r\n'), input.listener + '# ä\n']) {
    assert.throws(() => composeModelPilotAccount({ ...input, listener }));
  }
  assert.throws(() => composeModelPilotAccount({ ...input, child: input.child + '# changed\n' }));
  for (const part of [`  $leaf='${leaf}'`, `  $pin='${manifest}'`,
    `Attempt='${attempt}';GuestLeaf='${leaf}';Manifest='${manifest}'`, `;scope='${cpu}'`]) {
    assert.throws(() => composeModelPilotAccount(scripts(cpu, text => text.replace(part, ''))));
  }
});

function verify(mode, edit = () => {}) {
  const expected = { attempt, leaf, mode, manifest };
  const cases = ['first', 'reopen'].map(label => ({ label, ui: { active: label === 'reopen' && mode === cuda ? 'CUDA' : 'CPU' },
    runner: { offlineGuest: { attempt, leaf, manifest, scenario: mode } } }));
  const report = { attempt, manifest, scope: mode, passed: true, cases };
  const preflight = { attempt, stage: 'done', baseline: true, before: true, after: true, boundBeforeRun: true,
    retainedThroughApp: true, jobInitialVerified: true, jobEmpty: true, modelCpuAccount: true };
  if (mode === cuda) preflight.modelCudaAccount = true;
  edit(preflight, report, expected);
  const desktop = Buffer.from(JSON.stringify(report));
  preflight.app ??= { sha256: hash(desktop) };
  return requireModelPilotAccount(expected, preflight, desktop);
}

test('requires the original job checks and both desktop cases for the same attempt and package', () => {
  for (const mode of [cpu, cuda]) {
    assert.equal(verify(mode), true);
    for (const key of ['baseline', 'before', 'after', 'boundBeforeRun', 'retainedThroughApp', 'jobInitialVerified',
      'jobEmpty', 'modelCpuAccount', ...(mode === cuda ? ['modelCudaAccount'] : [])]) {
      for (const value of [undefined, false, 1]) assert.throws(() => verify(mode, p => { p[key] = value; }));
    }
    for (const edit of [
      p => { p.attempt = other; }, p => { p.stage = 'pending'; }, p => { p.app = { sha256: hash('other') }; },
      (_, r) => { r.attempt = other; }, (_, r) => { r.manifest = hash('other'); }, (_, r) => { r.scope = 'other'; },
      (_, r) => { r.passed = 'true'; }, (_, r) => { r.cases.pop(); }, (_, r) => { r.cases[1].label = 'first'; },
      (_, r) => { r.cases[0].ui.active = 'CUDA'; }, (_, r) => { r.cases[1].ui.active = mode === cuda ? 'CPU' : 'CUDA'; },
      (_, r) => { r.cases[0].runner.offlineGuest.attempt = other; },
      (_, r) => { r.cases[1].runner.offlineGuest.leaf = 'desktop-app-' + 'b'.repeat(32); },
      (_, r) => { r.cases[0].runner.offlineGuest.manifest = hash('other'); },
      (_, r) => { r.cases[1].runner.offlineGuest.scenario = mode === cuda ? cpu : cuda; },
    ]) assert.throws(() => verify(mode, edit));
  }
  assert.throws(() => verify(cpu, p => { p.modelCudaAccount = true; }));
});

test('rejects unsupported modes and malformed identifiers', () => {
  for (const bad of [{ mode: 'ordinary-cpu-reopen' }, { attempt: attempt.replace('4def', '3def') },
    { attempt: attempt.toUpperCase() }, { leaf: leaf.toUpperCase() }, { manifest: manifest.slice(1) }]) {
    assert.throws(() => composeModelPilotAccount({ ...scripts(cpu), ...bad }));
    assert.throws(() => verify(cpu, (_, r, expected) => Object.assign(expected, bad)));
  }
});
