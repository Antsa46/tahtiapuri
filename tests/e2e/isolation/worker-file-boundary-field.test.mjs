import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requireFieldOpenDenied, verifyFieldScratch, resolveFieldWorkerFiles } from './worker-file-boundary-field.mjs';

for (const code of ['EACCES', 'EPERM', 'ENOENT', 'EBUSY', 'EINVAL']) {
  test('classifies ' + code + ' during the open', async () => {
    const result = requireFieldOpenDenied('fixture', constants.O_WRONLY, 'write', async (path, flags) => {
      assert.equal(path, 'fixture');
      assert.equal(flags, constants.O_WRONLY);
      throw Object.assign(new Error('fixture'), { code });
    });
    if (['EACCES', 'EPERM'].includes(code)) await result;
    else await assert.rejects(result, /Unconfirmed field denial/);
  });
}

test('unexpected write access fails without altering the file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'tahtiapuri-field-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'private');
  await writeFile(file, 'original');
  await assert.rejects(requireFieldOpenDenied(file, constants.O_WRONLY, 'private-write'), /Unexpected field access/);
  assert.equal(await readFile(file, 'utf8'), 'original');
});

test('scratch is read back and removed, and an existing file survives a collision', async t => {
  const root = await mkdtemp(join(tmpdir(), 'tahtiapuri-field-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'scratch');
  await verifyFieldScratch(file);
  assert.deepEqual(await readdir(root), []);
  await writeFile(file, 'existing');
  await assert.rejects(verifyFieldScratch(file), { code: 'EEXIST' });
  assert.equal(await readFile(file, 'utf8'), 'existing');
});

test('both fixed entry URLs locate the sibling scratch directory without process settings', () => {
  for (const [role, leaf] of [['backend', 'backend/dist/runtime/stdio-backend.js'], ['mcp', 'mcp-worker.mjs']]) {
    const paths = resolveFieldWorkerFiles(role, 'file:///C:/Test%20case/package/' + leaf);
    assert.equal(paths.scratch, 'C:\\Test case\\scratch');
    assert.equal(paths.root, 'C:\\Test case\\package');
    assert.equal(paths.entry, paths.root + '\\' + leaf.replaceAll('/', '\\'));
  }
});

test('rejects remote, redirected role, extra URL parameters and wrong package names', () => {
  for (const url of ['file://server/share/package/mcp-worker.mjs', 'https://host/package/mcp-worker.mjs',
    'file:///C:/test/package/mcp-worker.mjs?role=x', 'file:///C:/test/package/mcp-worker.mjs#value',
    'file:///C:/test/other/mcp-worker.mjs', 'file:///C:/test/package/backend/dist/runtime/stdio-backend.js'])
    assert.throws(() => resolveFieldWorkerFiles('mcp', url));
});
