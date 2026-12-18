import assert from 'node:assert/strict';
import test from 'node:test';
import { parseActiveOwnerLine, parseActiveOwnerOutput } from './weather-active-owner-output.mjs';

const valid = 'active-owner-v1 16 32 64 1100\n';
function result(text = valid) {
  return { stdout: Buffer.from(text), stderr: Buffer.alloc(0), stdoutEof: true, stderrEof: true, exitCode: 2814 };
}
function refuse(input) {
  assert.throws(() => parseActiveOwnerOutput(input), { message: 'Invalid active owner output.' });
}

test('only an explicit numeric version 2 accepts a v2 line, including on replay', () => {
  const v1 = result(), v2 = result(valid.replace('v1', 'v2'));
  const expected = { activeMs: 16, stoppedMs: 32, withdrawnMs: 64, limitMs: 1100 };
  for (const [parse, first, second] of [
    [parseActiveOwnerLine, v1.stdout, v2.stdout], [parseActiveOwnerOutput, v1, v2],
  ]) {
    assert.deepEqual(parse(first), expected);
    assert.deepEqual(parse(first, 1), expected);
    assert.deepEqual(parse(second, 2), expected);
    assert.throws(() => parse(second), /Invalid active owner output/);
    assert.throws(() => parse(second, 1), /Invalid active owner output/);
    assert.throws(() => parse(first, 2), /Invalid active owner output/);
    for (const version of [0, 3, 1.5, '1', '2', true, null]) {
      for (const input of [first, second]) assert.throws(() => parse(input, version), /Invalid active owner output/);
    }
  }
  for (const bad of [{ exitCode: 2794 }, { stdoutEof: false }, { stderrEof: false }, { stderr: Buffer.from('x') }]) {
    assert.throws(() => parseActiveOwnerOutput({ ...v2, ...bad }, 2), /Invalid active owner output/);
  }
  const unknown = result(valid.replace('v1', 'v3'));
  for (const version of [1, 2, 3]) {
    assert.throws(() => parseActiveOwnerLine(unknown.stdout, version), /Invalid active owner output/);
    assert.throws(() => parseActiveOwnerOutput(unknown, version), /Invalid active owner output/);
  }
});

test('returns only the four observed offsets and accepts equal ticks at both boundaries', () => {
  for (const [activeMs, stoppedMs, withdrawnMs, limitMs] of [
    [16, 32, 64, 1100], [0, 0, 0, 1], [1, 1, 2, 3], [1, 2, 2, 3], [2435, 2435, 2435, 2436],
  ]) {
    const data = result(`active-owner-v1 ${activeMs} ${stoppedMs} ${withdrawnMs} ${limitMs}\n`);
    assert.deepEqual(parseActiveOwnerOutput(data), { activeMs, stoppedMs, withdrawnMs, limitMs });
  }
});

test('requires both EOF observations, empty stderr and the exact creator exit', () => {
  for (const key of Object.keys(result())) {
    const data = result();
    delete data[key];
    refuse(data);
  }
  for (const [key, values] of [
    ['stdoutEof', [false, 1, 'true']], ['stderrEof', [false, 1, 'true']],
    ['stdout', [valid, new Uint8Array(Buffer.from(valid)), null]],
    ['stderr', ['', Buffer.from([0]), Buffer.from('\n'), null]],
    ['exitCode', [0, 2794, 2812, 2813, '2814', null]],
  ]) {
    for (const value of values) refuse({ ...result(), [key]: value });
  }
});

test('rejects high-bit aliases of every byte including separators and LF', () => {
  for (let i = 0; i < valid.length; ++i) {
    const data = result();
    data.stdout[i] |= 0x80;
    refuse(data);
  }
});

test('rejects malformed or repeated lines and noncanonical unsigned decimal numbers', () => {
  for (const text of [
    '', valid.trimEnd(), valid + '\n', valid + valid, valid + '\0', '\ufeff' + valid,
    'payload-start\n' + valid, valid.replace('v1', 'v2'), valid.replace('\n', '\r\n'),
    valid.replace(' ', '\t'), valid.replace(' ', '  '), valid.replace(' 32', ''), valid.replace('\n', ' 0\n'),
    ...['00', '016', '-1', '+1', '1.0', '1e1', '0x10', '10000'].map(token => valid.replace('16', token)),
    valid.replace('32', '032'), valid.replace('64', '064'), valid.replace('1100', '0110'),
  ]) refuse(result(text));
});

test('rejects reversed observations, expiry and any extension of the original limit', () => {
  for (const fields of ['2 1 3 4', '1 3 2 4', '0 0 0 0', '1 2 3 3', '1 2 3 2', '1 2 3 2437']) {
    refuse(result('active-owner-v1 ' + fields + '\n'));
  }
});
