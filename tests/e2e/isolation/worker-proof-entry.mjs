// Build input only. Keep the approved worker intact after the fixed checks.
import { readFileSync } from 'node:fs';

const sources = [
  'worker-file-boundary-field.mjs',
  'worker-loopback-field.mjs',
  'worker-proof-gate.mjs',
].map(name => readFileSync(new URL(name, import.meta.url)));

export function composeWorkerProof(role, original, buildRootSha256) {
  if ((role !== 'backend' && role !== 'mcp') || !Buffer.isBuffer(original) ||
      !original.length || original.includes('runWorkerProof') || original.includes('verifyFieldWorkerFiles') ||
      original.subarray(0, 2).toString() === '#!' || typeof buildRootSha256 !== 'string' ||
      buildRootSha256.length !== 64 || /[^a-f0-9]/.test(buildRootSha256)) throw Error('Invalid role proof input');
  const call = '\nawait runWorkerProof("' + role + '","' + buildRootSha256 +
    '",process.execPath,import.meta.url,verifyFieldWorkerFiles,verifyFieldWorkerLoopback);\n';
  return Buffer.concat([...sources, Buffer.from(call), original]);
}
