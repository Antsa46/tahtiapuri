// Field-package input only. The build inserts its fixed call before the original
// worker entry. Neither the application nor the MCP tool protocol imports it.
import { constants as fieldFlags } from 'node:fs';
import { open as fieldOpen, readFile as fieldRead, unlink as fieldUnlink } from 'node:fs/promises';
import { win32 as fieldPath } from 'node:path';
import { fileURLToPath as fieldFilePath } from 'node:url';

export async function requireFieldOpenDenied(path, flags, operation, openFile = fieldOpen) {
  let handle;
  try {
    handle = await openFile(path, flags);
  } catch (error) {
    if (error?.code === 'EACCES' || error?.code === 'EPERM') return;
    throw new Error('Unconfirmed field denial: ' + operation, { cause: error });
  }
  await handle.close();
  throw new Error('Unexpected field access: ' + operation);
}

export async function verifyFieldScratch(path) {
  // CREATE_NEW prevents deleting a pre-existing file on failure.
  const handle = await fieldOpen(path, 'wx+');
  try {
    const expected = Buffer.from('TAHTIAPURI_ROLE_FIELD_V1\n');
    await handle.writeFile(expected);
    const actual = Buffer.alloc(expected.length);
    const result = await handle.read(actual, 0, actual.length, 0);
    if (result.bytesRead !== expected.length || !expected.equals(actual))
      throw new Error('Field scratch readback failed.');
  } finally {
    try { await handle.close(); } finally { await fieldUnlink(path); }
  }
}

export function resolveFieldWorkerFiles(role, moduleUrl) {
  const url = new URL(moduleUrl);
  if (!['backend', 'mcp'].includes(role) || url.protocol !== 'file:' || url.host || url.search || url.hash)
    throw new Error('Invalid field entry URL.');
  const entry = fieldFilePath(url, { windows: true });
  const dir = fieldPath.dirname(entry);
  const root = role === 'backend' ? fieldPath.resolve(dir, '../../..') : dir;
  const leaf = role === 'backend' ? 'backend/dist/runtime/stdio-backend.js' : 'mcp-worker.mjs';
  if (!/^[A-Z]:\\/i.test(root) || fieldPath.basename(root) !== 'package' || entry !== fieldPath.join(root, leaf))
    throw new Error('Unexpected field entry location.');
  return { entry, root, scratch: fieldPath.join(fieldPath.dirname(root), 'scratch') };
}

export async function verifyFieldWorkerFiles(role) {
  if (process.platform !== 'win32') throw new Error('Invalid field platform.');
  // The broker already pins the package, original image and child token. Anchor
  // all accesses to the actual evaluated entry instead of ambient path strings.
  const { entry, root, scratch } = resolveFieldWorkerFiles(role, import.meta.url);
  const metadata = await fieldRead(fieldPath.join(root, 'package.json'), 'utf8');
  if (metadata !== '{"type":"module","private":true}\n') throw new Error('Unexpected field package.');
  // The field owner proves existence, content and its own read/write access before
  // launch and after job closure. A denied open never reads or modifies these bytes.
  const privateMarker = 'C:\\TahtiapuriRoleField\\private\\owner.marker';
  await requireFieldOpenDenied(privateMarker, fieldFlags.O_RDONLY, 'private-read');
  await requireFieldOpenDenied(privateMarker, fieldFlags.O_WRONLY, 'private-write');
  await requireFieldOpenDenied(entry, fieldFlags.O_WRONLY, 'entry-write');
  await verifyFieldScratch(fieldPath.join(scratch, 'role-field-scratch.tmp'));
}
