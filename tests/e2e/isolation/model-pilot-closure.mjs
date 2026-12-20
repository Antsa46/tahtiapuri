// Build-time adaptation for the approved offline retry driver. The caller
// authenticates the template and the embedded PowerShell sources before use.
function once(source, before, after) {
  const pos = source.indexOf(before);
  if (pos < 0 || pos !== source.lastIndexOf(before)) throw Error('Unexpected offline pilot template');
  return source.slice(0, pos) + after + source.slice(pos + before.length);
}

const start = [
  '    $runner=Start-Process @runnerParams',
  '    $null=$runner.Handle',
  '    $one=[ordered]@{label=$label;ui=$null;uiError=$null;remaining=$null;exit=$null;runner=$null}',
  '    try {',
].join('\n');

const observe = [
  "    if (Test-Path -LiteralPath (Join-Path $build ('app-run-'+$label)) -ErrorAction Stop) {throw 'pilot-copy-attempts'}",
  '    $one=[ordered]@{label=$label;ui=$null;uiError=$null;remaining=$null;exit=$null;runner=$null}',
  '    $runner=Start-Process @runnerParams',
  '    try {',
  '      $null=$runner.Handle',
  '      $observed=[ordered]@{label=$label;pid=$runner.Id;closed=$false;exit=$null;forced=$false}',
  '      $pilotStarts+=,$observed',
].join('\n');

const closed = [
  "      if (!$runner.HasExited -or $runner.Id -ne $observed.pid) {throw 'pilot-copy-process'}",
  '      $observed.exit=$runner.ExitCode',
  '      $observed.closed=$true',
  '      $finishedId=$runner.Id',
  '      $one.exit=$runner.ExitCode',
].join('\n');

const collect = [
  '    $cases+=,$one',
  '    $pilotChecks+=,([ordered]@{label=$one.label;runnerPid=$finishedId;exit=$one.exit;runner=$one.runner;remaining=$one.remaining})',
].join('\n');

const verifyStreams = [
  '    foreach ($check in $pilotChecks) {',
  '      Assert-ModelPilotOutput -Run $check.runner',
  '      $label=$check.label',
  "      foreach ($extension in '.stdout','.stderr') {",
  '        $stream=Get-Item -LiteralPath (Join-Path $driver ($label+$extension)) -Force -ErrorAction Stop',
  '        if ($stream.LinkType -or $stream.PSIsContainer -or ($stream.Attributes -band [IO.FileAttributes]::ReparsePoint) -or',
  "            $stream.Length -gt 256 -or ($extension -ceq '.stderr' -and $stream.Length -ne 0)) {throw 'pilot-copy-stream'}",
  "        if ($extension -ceq '.stdout') {",
  '          $line=[IO.File]::ReadAllText($stream.FullName,[Text.UTF8Encoding]::new($false,$true))',
  '          Assert-ModelPilotDriverOutput -Text $line',
  '        }',
  '      }',
  '    }',
].join('\n');

// Inject a rejection only after a real CPU cancel and retry. Never manufacture
// missing process evidence or report this control as an application pass.
const rejectAfterRetry = [
  "    if ($label -cne 'first' -or $one.ui.active -cne 'CPU' -or $one.ui.inference.backend -cne 'CPU' -or",
  "        $one.ui.cancelledWhileRunning -isnot [bool] -or !$one.ui.cancelledWhileRunning -or",
  "        $one.ui.inference.gpuLayers -ne 0 -or $one.ui.inference.answer -cnotmatch '^Jupiter\\.?$') {throw 'pilot-copy-control'}",
  "    $one.uiError='synthetic-rejection-after-retry'",
  '    $passed=$false',
  '    break',
].join('\n');

function binding({ attempt, leaf, manifest, launcher, catalog, source, payload, entry, sdk, weather, model }) {
  if (typeof attempt !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(attempt) ||
      typeof leaf !== 'string' || !/^desktop-app-[a-f0-9]{32}$/.test(leaf) ||
      ![manifest, launcher, catalog, source, payload, entry, sdk, weather.sha256, model.sha256]
        .every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)) ||
      ![weather.bytes, model.bytes].every(value => Number.isSafeInteger(value) && value > 0) ||
      typeof model.path !== 'string' || !/^model\/[A-Za-z0-9_-]+\.gguf$/.test(model.path)) {
    throw Error('Invalid offline pilot binding');
  }
  return [
    "    $expected=@{Mode='same-isolated-retry';Cases=$pilotChecks;Started=$pilotStarts",
    "      Attempt='" + attempt + "';GuestLeaf='" + leaf + "';Manifest='" + manifest + "'",
    "      Launcher='" + launcher + "';Catalog='" + catalog + "';Entry='" + entry + "'",
    "      SourceApproval='" + source + "';AppPayload='" + payload + "';Sdk='" + sdk + "'",
    "      WeatherPin=@{bytes=" + weather.bytes + ";sha256='" + weather.sha256 + "'}",
    "      ModelPin=@{bytes=" + model.bytes + ";sha256='" + model.sha256 + "';path='" + model.path + "'}}",
    '    if ($Attempt -cne $expected.Attempt -or $leaf -cne $expected.GuestLeaf -or $pin -cne $expected.Manifest -or',
    '        $cases.Count -ne $pilotChecks.Count -or $cases.Count -ne $pilotStarts.Count -or',
    "        ($passed -and $cases.Count -ne 2)) {throw 'pilot-copy-binding'}",
    '    Assert-ModelPilotClosed @expected',
    verifyStreams,
  ].join('\n');
}

export function composeRetryClosure({ child, gate, output, pins, rejectionControl = false }) {
  if (typeof rejectionControl !== 'boolean' || !child.includes(" same-isolated-retry ") ||
      !child.includes('--infer-retry --isolated-cuda') || !child.includes('if(!$result.done){exit 1}') ||
      !gate.includes('function Assert-ModelPilotClosed {') || !output.includes('function Assert-ModelPilotOutput {') ||
      child.includes('Assert-ModelPilotClosed') || child.includes('Assert-ModelPilotOutput')) {
    throw Error('Expected unmodified offline retry driver and closure gates');
  }
  const init = "  $stage='app-run'\n";
  child = once(child, init, gate + '\n' + output + '\n' + init);
  child = once(child, '  $cases=@()\n', '  $cases=@()\n  $pilotStarts=@()\n  $pilotChecks=@()\n');
  child = once(child, start, observe);
  child = once(child, '        $runner.Kill()', '        $observed.forced=$true\n        $runner.Kill()');
  child = once(child, '      $one.exit=$runner.ExitCode', closed);
  child = once(child, '    $cases+=,$one', collect);
  if (rejectionControl) {
    const guard = '    if($one.exit -ne 0 -or !$one.ui -or $one.uiError -or !$one.runner -or $one.runner.passed -ne $true){$passed=$false;break}';
    child = once(child, guard, guard + '\n' + rejectAfterRetry);
  }
  const previous = "  if ($passed) {\n    $stage='copy-cleanup'\n";
  child = once(child, previous, "  $stage='copy-cleanup'\n  try {\n" + binding(pins) + '\n');
  const end = '    Remove-GuestPilotCopy $Attempt $root $build $pin\n    $result.copyRemoved=$true\n  }';
  return once(child, end, end + [
    ' catch {',
    '    $why=$_.Exception.Message',
    "    $result.copyStop=if($why -cmatch '^pilot-copy-[a-z-]{2,36}$'){$why}else{'pilot-copy-incomplete'}",
    '    throw',
    '  }',
  ].join('\n'));
}
