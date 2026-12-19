import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { win32 as path } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import test from 'node:test';
import { composeWorkerProof } from './worker-proof-entry.mjs';
import { selectWorkerProof } from './worker-proof-gate.mjs';

const root = 'C:\\Users\\TafX123456789abc\\TahtiapuriNative\\desktop-app-' + '5'.repeat(32);
const digest = value => createHash('sha256').update(value, 'ascii').digest('hex');
const pin = digest(root);
const original = Buffer.from('globalThis.finish();\n');
const entries = {
  backend: ['native-backend\\sessions\\run-' + 'a'.repeat(32), 'backend/dist/runtime/stdio-backend.js'],
  mcp: ['mcp\\native-session-reserved\\worker', 'mcp-worker.mjs'],
};

// Evaluate the actual assembled entry. No access to files, sockets, a host
// process or an application module. Only the two denied loopback peers exist.
async function exercise(role, image, url, fault) {
  const events = [];
  const context = createContext({ process: { execPath: image, platform: 'win32', pid: 177 },
    finish: () => events.push('entry'), Buffer, URL, setTimeout, clearTimeout });
  const entry = new SourceTextModule(composeWorkerProof(role, original, pin).toString(), {
    context, initializeImportMeta: meta => { meta.url = url; },
  });
  const io = {
    readFile: async () => '{"type":"module","private":true}\n',
    unlink: async () => events.push('scratch-removed'),
    open: async (target, flags) => {
      if (typeof flags === 'number') {
        events.push('denied');
        throw Object.assign(new Error('probe'), { code: fault === 'file' ? 'ENOENT' : 'EACCES' });
      }
      if (flags === 'wx+') {
        let data;
        return { writeFile: async bytes => { data = bytes; },
          read: async bytes => ({ bytesRead: data.copy(bytes) }), close: async () => {} };
      }
      assert.equal(flags, 'wx');
      assert.equal(target, selectWorkerProof(role, pin, image, url));
      if (fault === 'collision') throw Error('EEXIST');
      return {
        writeFile: async text => {
          if (fault === 'write') throw Error('write');
          assert.equal(text, 'T09-ROLE/1 ' + role + ' 177 ' + pin + '\n');
          events.push('receipt');
        },
        close: async () => {
          events.push('closed');
          if (fault === 'close') throw Error('close');
        },
      };
    },
  };
  const { EventEmitter } = await import('node:events');
  class Socket extends EventEmitter {
    connect({ host, family, port }) {
      assert.equal(host, family === 4 ? '127.0.0.1' : '::1');
      assert.equal(port, 33444);
      events.push('connect-' + family);
      this.emit('error', { address: host, port, syscall: 'connect',
        code: fault === 'network' ? 'ECONNREFUSED' : 'EPERM' });
    }
    destroy() { this.emit('close'); }
  }
  await entry.link(async name => {
    const api = name === 'node:fs/promises' ? io : name === 'node:net' ? { Socket } :
      name === 'node:fs' ? { constants: { O_RDONLY: 0, O_WRONLY: 1 } } :
      name === 'node:crypto' ? { createHash } : name === 'node:path' ? { win32: path } :
      name === 'node:url' ? await import('node:url') : assert.fail('Unexpected module');
    return new SyntheticModule(Object.keys(api), function () {
      for (const [k,v] of Object.entries(api)) this.setExport(k,v);
    }, { context });
  });
  try { await entry.evaluate({ timeout: 500 }); } catch (error) { return { error, events }; }
  return { events };
}

for (const [role, [suffix, leaf]] of Object.entries(entries)) {
  const session = path.join(root, 'data', suffix);
  const image = path.join(session, 'package', 'node.exe');
  const url = pathToFileURL(path.join(session, 'package', leaf), { windows: true }).href;
  test(role + ' binds both image and entry to the selected root', () => {
    assert.equal(selectWorkerProof(role, pin, image, url), path.join(session, 'scratch', 'role-proof.txt'));
    for (const wrong of [image + '.old', image + '\n', image.replace(suffix, 'wrong')])
      assert.throws(() => selectWorkerProof(role, pin, wrong, url));
    for (const wrong of [url + '?mode=access', url + '#x', url.replace('package', 'other')])
      assert.throws(() => selectWorkerProof(role, pin, image, wrong));
    assert.throws(() => selectWorkerProof(role === 'backend' ? 'mcp' : 'backend', pin, image, url));
  });
  test(role + ' no test I/O under a different account, package or field path', async () => {
    for (const other of [root.replace('abc', 'abd'), root.slice(0,-1) + '6',
      'C:\\Program Files\\TahtiapuriProof-12345678-9abc-4def-8abc-123456789abc\\payload',
      'D:\\Users\\TafX123456789abc\\TahtiapuriNative\\desktop-app-' + '5'.repeat(32)]) {
      const actual = image.replace(root, other);
      assert.deepEqual(await exercise(role, actual, url), { events: ['entry'] });
    }
  });
  test(role + ' original entry starts after both denials and a closed proof', async () => {
    assert.deepEqual(await exercise(role, image, url), { events: ['denied','denied','denied',
      'scratch-removed','connect-4','connect-6','receipt','closed','entry'] });
  });
  for (const fault of ['file','network','collision','write','close']) {
    test(role + ' ' + fault + ' cannot complete the worker startup', async () => {
      const { error, events } = await exercise(role, image, url, fault);
      assert.ok(error);
      assert.ok(!events.includes('entry'));
      assert.equal(events.includes('closed'), ['write','close'].includes(fault));
      assert.equal(events.includes('receipt'), fault === 'close');
    });
  }
}

test('only fixed roles, unmodified entries and canonical digests are composable', () => {
  for (const wrong of ['', 'A'.repeat(64), pin + '\n', undefined, '";process.exit()'])
    assert.throws(() => composeWorkerProof('mcp', original, wrong));
  for (const role of ['model', 'MCP', {}, null])
    assert.throws(() => composeWorkerProof(role, original, pin));
  const made = composeWorkerProof('mcp', original, pin);
  assert.ok(made.subarray(-original.length).equals(original));
  for (const wrong of [made, Buffer.alloc(0), Buffer.from('#!node'), 'text'])
    assert.throws(() => composeWorkerProof('mcp', wrong, pin));
});
