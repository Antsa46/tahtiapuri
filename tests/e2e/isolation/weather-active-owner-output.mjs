const longestLine = 'active-owner-v1 2435 2435 2435 2436\n'.length;
const line = /^active-owner-v([12]) ((?:[0-9]{1,4} ){3}[0-9]{1,4})\n$/;

function check(ok) {
  if (!ok) throw new Error('Invalid active owner output.');
}

// The caller authenticates the original creator and consumes the startup challenge.
// Only its remaining stdout bytes and the complete stderr stream belong here.
export function parseActiveOwnerOutput(result, version = 1) {
  check(result && typeof result === 'object' && !Array.isArray(result));
  const { stdout, stderr, stdoutEof, stderrEof, exitCode } = result;
  check(exitCode === 2814 && stdoutEof === true && stderrEof === true);
  check(Buffer.isBuffer(stderr) && stderr.length === 0);
  return parseActiveOwnerLine(stdout, version);
}

// For replay of a pinned line after the guest has already attested to
// process exit and both EOFs. This does not establish stream closure.
// The reviewed trial selects the version independently of the creator bytes.
export function parseActiveOwnerLine(stdout, version = 1) {
  check(version === 1 || version === 2);
  check(Buffer.isBuffer(stdout) && stdout.length > 0 && stdout.length <= longestLine);

  // latin1 preserves the high bit, so a non-ASCII byte cannot match an ASCII digit.
  const match = line.exec(Buffer.from(stdout).toString('latin1'));
  check(match && Number(match[1]) === version);
  const fields = match[2].split(' ');
  check(fields.every(field => field.length === 1 || field[0] !== '0'));
  const [activeMs, stoppedMs, withdrawnMs, limitMs] = fields.map(Number);
  // Match verifyActiveOwnerStop. Windows observations can share a clock tick.
  check(activeMs <= stoppedMs && stoppedMs <= withdrawnMs &&
    withdrawnMs < limitMs && limitMs <= 2500 - 2 * 32);
  return Object.freeze({ activeMs, stoppedMs, withdrawnMs, limitMs });
}
