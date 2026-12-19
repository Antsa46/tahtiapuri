// Only composed into the disposable T09 worker entries. The test owner
// separately proves the guest configuration, path, processes and listeners.
// Matching a path is a selector for this fixture, not evidence of isolation.
import { createHash as roleProofHash } from 'node:crypto';
import { win32 as roleProofPath } from 'node:path';
import { pathToFileURL as roleProofUrl } from 'node:url';
import { open as roleProofOpen } from 'node:fs/promises';

export function selectWorkerProof(role, pin, image, url) {
  if ((role !== 'backend' && role !== 'mcp') || typeof pin !== 'string' ||
      pin.length !== 64 || /[^a-f0-9]/.test(pin)) throw Error('Invalid role proof binding');
  if (typeof image !== 'string' || typeof url !== 'string') return undefined;
  const root = /^C:\\Users\\TafX[a-f0-9]{12}\\TahtiapuriNative\\desktop-app-[a-f0-9]{32}(?=\\data\\)/.exec(image)?.[0];
  if (!root || roleProofHash('sha256').update(root, 'ascii').digest('hex') !== pin) return undefined;
  const session = image.slice(root.length);
  const expected = role === 'backend'
    ? /^\\data\\native-backend\\sessions\\run-[a-f0-9]{32}\\package\\node\.exe$/
    : /^\\data\\mcp\\native-session-reserved\\worker\\package\\node\.exe$/;
  if (!expected.test(session)) throw Error('Unexpected role proof session');
  const packageDir = roleProofPath.dirname(image);
  const entry = roleProofPath.join(packageDir, role === 'backend' ? 'backend/dist/runtime/stdio-backend.js' : 'mcp-worker.mjs');
  if (roleProofUrl(entry, { windows: true }).href !== url) throw Error('Unexpected role proof entry');
  return roleProofPath.join(roleProofPath.dirname(packageDir), 'scratch', 'role-proof.txt');
}

export async function runWorkerProof(role, pin, image, url, probeFiles, probeSockets) {
  const target = selectWorkerProof(role, pin, image, url);
  if (!target) return;
  await probeFiles(role);
  await probeSockets();
  // The trusted observer checks this while both workers are alive. The
  // original broker removes its session tree only after verified Job zero.
  const file = await roleProofOpen(target, 'wx');
  try {
    await file.writeFile('T09-ROLE/1 ' + role + ' ' + process.pid + ' ' + pin + '\n', 'ascii');
  } finally {
    await file.close();
  }
}
