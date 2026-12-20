// Test-only adapter. Admission to a second run requires the first runner's
// original closure evidence. The final cleanup still checks both runs.
export function requireCpuBeforeReopen(source) {
  const block = "  $stage='copy-cleanup'\n  try {\n";
  const end = '    foreach ($case in $cases) {';
  const after = '    if($one.exit -ne 0 -or !$one.ui -or $one.uiError -or !$one.runner -or $one.runner.passed -ne $true){$passed=$false;break}';
  const start = source.indexOf(block);
  const stop = source.indexOf(end, start);
  if (start < 0 || start !== source.lastIndexOf(block) || stop <= start ||
      source.indexOf(after) < 0 || source.indexOf(after) !== source.lastIndexOf(after) ||
      source.includes('synthetic-rejection-after-retry') || source.includes('Assert-PilotRunnersClosed')) {
    throw Error('Expected the composed offline retry driver');
  }
  const checks = source.slice(start + block.length, stop);
  const count = '($passed -and $cases.Count -ne 2)';
  if (!checks.includes(count) || !checks.includes('Assert-ModelPilotClosed @expected') ||
      !checks.includes('Assert-ModelPilotOutput -Run') || !checks.includes('Assert-ModelPilotDriverOutput -Text')) {
    throw Error('Missing closure checks');
  }
  // Factor the existing checks into one local function. The caller supplies
  // the required case count, never a flag from a worker or its output.
  const gate = 'function Assert-PilotRunnersClosed([int]$ExpectedCount) {\n' +
    checks.replace(count, '($cases.Count -ne $ExpectedCount)') + '}\n';
  const before = [
    after,
    "    if ($label -ceq 'first') {",
    '      try { Assert-PilotRunnersClosed 1 } catch { $passed=$false; break }',
    "      if ($one.ui.active -cne 'CPU' -or $one.ui.activeName -cne 'Eristetty CPU' -or",
    "          $one.ui.inference.backend -cne 'CPU' -or $one.ui.inference.gpuLayers -ne 0 -or",
    '          $one.ui.inference.contextSize -ne 4096 -or $one.ui.cancelledWhileRunning -isnot [bool] -or',
    "          !$one.ui.cancelledWhileRunning -or $one.ui.inference.answer -cnotmatch '^Jupiter\\.?$' -or",
    "          $one.runner.data.observingSha256 -cnotmatch '^[0-9a-f]{64}$') { $passed=$false; break }",
    '    }',
  ].join('\n');
  const begin = "  $stage='app-run'\n";
  if (source.indexOf(begin) < 0 || source.indexOf(begin) !== source.lastIndexOf(begin)) throw Error('Missing entry');
  return source.replace(block + checks, block +
    '    if ($passed) {Assert-PilotRunnersClosed 2} else {Assert-PilotRunnersClosed $cases.Count}\n')
    .replace(begin, () => gate + begin).replace(after, () => before);
}
