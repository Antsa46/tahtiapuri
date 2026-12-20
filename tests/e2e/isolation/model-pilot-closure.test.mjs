import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { composeRetryClosure } from './model-pilot-closure.mjs';
import { requireCpuBeforeReopen } from './model-pilot-reopen.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'ascii');
const pins = {
  attempt: '11111111-2222-4333-8444-555555555555', leaf: 'desktop-app-' + 'e'.repeat(32),
  manifest: 'a'.repeat(64), launcher: 'b'.repeat(64), catalog: 'c'.repeat(64),
  source: 'd'.repeat(64), payload: 'e'.repeat(64), entry: 'f'.repeat(64), sdk: '0'.repeat(64),
  weather: { bytes: 42, sha256: '1'.repeat(64) },
  model: { bytes: 3000000000, sha256: '2'.repeat(64), path: 'model/sample.gguf' },
};
// Build-time contract only. This fragment is never evaluated by a shell.
const child = [
  "  $stage='app-run'",
  '  $cases=@()',
  "  foreach($label in 'first','reopen'){",
  '    # same-isolated-retry --infer-retry --isolated-cuda',
  '    $runner=Start-Process @runnerParams',
  '    $null=$runner.Handle',
  '    $one=[ordered]@{label=$label;ui=$null;uiError=$null;remaining=$null;exit=$null;runner=$null}',
  '    try {',
  '      if(!$runner.WaitForExit(325000)){',
  '        $runner.Kill()',
  "        throw 'original runner forced closed'",
  '      }',
  '      $one.exit=$runner.ExitCode',
  '    } finally { $runner.Dispose() }',
  '    $cases+=,$one',
  '    if($one.exit -ne 0 -or !$one.ui -or $one.uiError -or !$one.runner -or $one.runner.passed -ne $true){$passed=$false;break}',
  '  }',
  '  # export',
  '  if ($passed) {',
  "    $stage='copy-cleanup'",
  '    foreach ($case in $cases) {',
  '      # original checks',
  '    }',
  '    Remove-GuestPilotCopy $Attempt $root $build $pin',
  '    $result.copyRemoved=$true',
  '  }',
  '  $result.done=$passed',
  'if(!$result.done){exit 1}',
].join('\n');
const inputs = { child, pins, gate: read('assert-model-pilot-closed.ps1'), output: read('assert-model-pilot-output.ps1') };

function ordered(text, fragments) {
  let pos = -1;
  for (const fragment of fragments) {
    const next = text.indexOf(fragment, pos + 1);
    assert.ok(next > pos, fragment);
    pos = next;
  }
}

test('rejection does not grant deletion, bypass output validation or become a pass', () => {
  const script = composeRetryClosure({ ...inputs, rejectionControl: true });
  ordered(script, ['$null=$runner.Handle', 'pid=$runner.Id', '$observed.forced=$true', '$runner.Kill()',
    '$observed.closed=$true', '$runner.Dispose()', 'runnerPid=$finishedId', 'synthetic-rejection-after-retry',
    '$passed=$false', '# export', 'Assert-ModelPilotClosed @expected', 'Assert-ModelPilotOutput -Run',
    'Assert-ModelPilotDriverOutput -Text', '# original checks', 'Remove-GuestPilotCopy', '$result.done=$passed']);
  assert.throws(() => requireCpuBeforeReopen(script));
});

test('each normal reopen checks the first CPU response and process closure before a second launch', () => {
  const composed = composeRetryClosure(inputs);
  const script = requireCpuBeforeReopen(composed);
  ordered(script, ['function Assert-PilotRunnersClosed', 'Assert-ModelPilotClosed @expected',
    'Assert-ModelPilotOutput -Run', 'Assert-ModelPilotDriverOutput -Text', "foreach($label in 'first','reopen')",
    '$runner.Dispose()', 'Assert-PilotRunnersClosed 1', '$one.ui.cancelledWhileRunning', 'Jupiter', '# export',
    'Assert-PilotRunnersClosed 2', '# original checks', 'Remove-GuestPilotCopy']);
  assert.equal(script.split('Remove-GuestPilotCopy').length, 2);
  assert(!script.includes('synthetic-rejection'));
  assert.throws(() => requireCpuBeforeReopen(script));
  assert.throws(() => requireCpuBeforeReopen(composed.replace('Assert-ModelPilotOutput -Run', 'missing')));
});

test('template mismatch and untrusted substitutions fail before generation', () => {
  for (const bad of [child + child, child.replace('$runner.Kill()', ''), child.replace('same-isolated-retry', 'other'),
                     child.replace('Remove-GuestPilotCopy', ''), composeRetryClosure(inputs)]) {
    assert.throws(() => composeRetryClosure({ ...inputs, child: bad }));
  }
  for (const patch of [{ attempt: pins.attempt + "'" }, { payload: pins.payload + '\n' },
    { model: { ...pins.model, path: 'model/../file.gguf' } }, { weather: { ...pins.weather, bytes: 0 } }]) {
    assert.throws(() => composeRetryClosure({ ...inputs, pins: { ...pins, ...patch } }));
  }
});
