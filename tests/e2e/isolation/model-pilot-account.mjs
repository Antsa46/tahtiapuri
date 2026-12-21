import { createHash } from 'node:crypto';

// Build-time only, like model-pilot-closure. The caller pins the template,
// observer and reviewed desktop inputs before composing the guest scripts.
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const paired = 'isolated-cpu-cuda-reopen';
function check(ok) {
  if (!ok) throw Error('Unconfirmed offline model account');
}

function binding({ attempt, leaf, mode, manifest }) {
  check(typeof attempt === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4})-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(attempt) &&
    typeof leaf === 'string' && /^desktop-app-[a-f0-9]{32}$/.test(leaf) &&
    typeof manifest === 'string' && /^[a-f0-9]{64}$/.test(manifest) &&
    (mode === 'isolated-cpu-reopen' || mode === paired));
  return mode === paired;
}

function unique(text, marker) {
  const pos = text.indexOf(marker);
  check(pos !== -1 && pos === text.lastIndexOf(marker));
  return pos;
}

export function composeModelPilotAccount(input) {
  const cuda = binding(input);
  const { listener, observer, child, attempt, leaf, mode, manifest } = input;
  for (const text of [listener, observer, child]) {
    check(typeof text === 'string' && text.length > 0 && text.length <= 200000 && !/[\r\x00]/.test(text));
  }
  check(!/[^\n\t -~]/.test(listener + observer) && !observer.includes("'@") &&
    !/ObserveModelAccount|model(?:Cpu|Cuda)Account/i.test(listener));
  unique(child, "Attempt='" + attempt + "';GuestLeaf='" + leaf + "';Manifest='" + manifest + "'");
  unique(child, ";scope='" + mode + "'");
  unique('\n' + child, "\n  $leaf='" + leaf + "'\n");
  unique('\n' + child, "\n  $pin='" + manifest + "'\n");

  const lines = listener.split('\n');
  let last = -1;
  function after(anchor, extra = '') {
    const index = lines.indexOf(anchor);
    check(index > last && lines.lastIndexOf(anchor) === index);
    last = index;
    if (extra) lines[index] += '\n' + extra;
  }
  after("    $childSha='" + hash(child) + "'");
  after('public sealed class OfflineRecoveryJob : IDisposable {', observer.trimEnd());
  after('    $result.jobInitialVerified=$true', [
    "    if ($Attempt -cne '" + attempt + "' -or $userName -cne ('TafX'+$Attempt.Replace('-','').Substring(0,12))) {throw 'trial-attempt'}",
    "    $guardJob.BeginModelAccount($testSid,$userName,'" + leaf + "'," + (cuda ? '$true' : '$false') + ')',
  ].join('\n'));
  after("    $stage='account-desktop'");
  after('        $result.jobPeakActive=[Math]::Max([uint32]$result.jobPeakActive,$guardJob.ActiveCount())',
    '        $guardJob.ObserveModelAccount()');
  // No change to Drain, cleanup or the application verdict. Missing evidence
  // is a separate negative result, including after an aborted observation.
  after('    $result.retainedThroughApp=$true', [
    '    $result.modelCpuAccount=$guardJob.ModelCpuAccount',
    ...(cuda ? ['    $result.modelCudaAccount=$guardJob.ModelCudaAccount'] : []),
  ].join('\n'));
  return lines.join('\n');
}

// Additional condition after verifying the original host, guest, closure
// and delivery receipts. Never infer an account match from desktop output.
export function requireModelPilotAccount(expected, preflight, desktop) {
  const cuda = binding(expected);
  const { attempt, leaf, mode, manifest } = expected;
  check(Buffer.isBuffer(desktop) && desktop.length > 0 && desktop.length <= 160000 &&
    preflight.attempt === attempt && preflight.stage === 'done' && preflight.app?.sha256 === hash(desktop));
  for (const field of ['baseline', 'before', 'after', 'boundBeforeRun', 'retainedThroughApp',
    'jobInitialVerified', 'jobEmpty', 'modelCpuAccount', ...(cuda ? ['modelCudaAccount'] : [])]) {
    check(Object.hasOwn(preflight, field) && preflight[field] === true);
  }
  check(cuda || !Object.hasOwn(preflight, 'modelCudaAccount'));
  const report = JSON.parse(desktop.toString('utf8'));
  check(Buffer.from(JSON.stringify(report)).equals(desktop) && report.attempt === attempt &&
    report.manifest === manifest && report.scope === mode && report.passed === true &&
    Array.isArray(report.cases) && report.cases.length === 2);
  for (const [index, run] of report.cases.entries()) {
    const guest = run.runner.offlineGuest;
    check(run.label === (index ? 'reopen' : 'first') && run.ui.active === (index && cuda ? 'CUDA' : 'CPU') &&
      guest.attempt === attempt && guest.leaf === leaf && guest.manifest === manifest && guest.scenario === mode);
  }
  return true;
}
