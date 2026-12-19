import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { checkFieldLoopback } from './worker-loopback-field.mjs';

class ControlSocket extends EventEmitter {
  constructor(outcome) { super(); this.outcome = outcome; }
  connect(address) {
    this.address = address;
    queueMicrotask(() => this.outcome(this, address));
  }
  destroy() {
    if (!this.closed) {
      this.closed = true;
      queueMicrotask(() => this.emit('close'));
    }
  }
}

for (const family of [4, 6]) {
  const host = family === 4 ? '127.0.0.1' : '::1';
  test('accepts a connect denial only on the fixed v' + family + ' peer and waits for close', async () => {
    const socket = new ControlSocket((s, a) => {
      assert.deepEqual(a, { host, port: 33444, family, autoSelectFamily: false });
      s.emit('error', Object.assign(new Error(), { code: 'EACCES', syscall: 'connect', address: host, port: 33444 }));
    });
    await checkFieldLoopback(family, () => socket);
    assert.equal(socket.closed, true);
  });
}

for (const override of [{code:'ECONNREFUSED'}, {code:'ETIMEDOUT'}, {code:'ENETUNREACH'},
  {syscall:'bind'}, {address:'::1'}, {port:33445}]) {
  test('rejects ' + JSON.stringify(override), async () => {
    const socket = new ControlSocket(s => s.emit('error', {
      code:'EACCES', syscall:'connect', address:'127.0.0.1', port:33444, ...override
    }));
    await assert.rejects(checkFieldLoopback(4, () => socket), /Loopback field 4/);
    assert.equal(socket.closed, true);
  });
}
test('a successful connection or an unexplained close fails the field', async () => {
  for (const event of ['connect','close']) {
    const socket = new ControlSocket(s => s.emit(event));
    await assert.rejects(checkFieldLoopback(6, () => socket), /Loopback field 6/);
  }
  assert.throws(() => checkFieldLoopback(0), RangeError);
});
