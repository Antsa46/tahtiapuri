import assert from 'node:assert/strict';
import test from 'node:test';
import { finalManifest, planHeader, requestHeader, reservationHeader } from './weather-offline-build-review.mjs';

const grant = '00000000000040008000000000000001';
const attempt = '0000000000004000b000000000000002';
const [receipt, origin, journal] = ['d', 'e', 'f'].map(c => '1'.repeat(16) + c.repeat(32));
const route = '9'.repeat(32);
const [desktop, broker, worker, peer, payload, launcher, host] = [...'1234567'].map(c => c.repeat(64));
const expected = { attempt, route, desktop, broker, worker, peer, payload };
const images = desktop + broker + worker + peer + payload;
const record = grant + receipt + attempt + origin + journal + route + images;
const manifest = attempt + route + launcher + host + images;

test('header matches the native BuildPlan initializer byte for byte', () => {
  const header = `#pragma once
namespace weather_field::detail::origin::ticket {
inline const approval::BuildPlan compiledPlan{{"${grant}","${receipt}"},"${attempt}","${origin}","${journal}","${route}","${desktop}","${broker}","${worker}","${peer}","${payload}"};
}
`;
  assert.equal(planHeader(record, expected), header);
  assert.equal(finalManifest(record, expected, launcher, host), manifest);
  assert.equal(manifest.length, 512);
});

test('reservation requires the same grant and a separate decision file without changing the header', () => {
  const volume = '1'.repeat(16), file = 'a'.repeat(32);
  const decision = grant + volume + file;
  for (const id of [file, 'b'.repeat(32)]) {
    assert.equal(reservationHeader(record, expected, grant + volume + id), planHeader(record, expected));
  }
  for (const bad of [undefined, null, [decision], Buffer.from(decision), decision.slice(1), decision + '\n',
    decision.toUpperCase(), decision.slice(0, -1) + 'g', attempt + volume + file,
    grant + '0'.repeat(16) + file, grant + volume + '0'.repeat(32),
    grant + receipt, grant + origin, grant + journal]) {
    for (const render of [reservationHeader, requestHeader])
      assert.throws(() => render(record, expected, bad), /^Error: approval-decision$/);
  }
});

test('a request checks both pin sources and keeps the decision file identity private', () => {
  const decision = grant + 'b'.repeat(48);
  const text = requestHeader(record, expected, decision);
  assert.equal(text, requestHeader(record, expected, grant + 'c'.repeat(48)));
  assert(!text.includes(decision.slice(32)));
  const [checks, plan] = text.split('inline const approval::BuildPlan requestPlan');
  assert.match(checks, /#include "weather-offline-recovery-pins\.h"/);
  assert.equal(checks.split('static_assert(').length, 6);
  for (const role of ['desktop', 'broker', 'worker', 'peer', 'payload']) {
    const name = '::recovery_pins::' + role + 'Sha';
    const value = expected[role];
    assert(checks.includes('static_assert(sizeof(' + name + ')==65 && std::string_view(' +
      name + ',65)==std::string_view("' + value + '",65));'));
    assert.equal(plan.split(name).length, 2);
    assert(!plan.includes(value));
    assert.throws(() => requestHeader(record, { ...expected, [role]: launcher }, decision), /approval-pins/);
  }
  assert.equal(plan.split(grant).length, 2);
});

test('rejects non-string, truncated, extended and non-hex handoffs', () => {
  for (const bad of [null, [record], Buffer.from(record), record.slice(1), record + '\n',
    record.toUpperCase(), ...['"', '\0', '\n', '\ufeff', '１', 'C:\\', '#include'].map(s => s + record.slice(s.length))]) {
    assert.throws(() => planHeader(bad, expected), /approval-record/);
    assert.throws(() => finalManifest(bad, expected, launcher, host), /approval-record/);
  }
});

test('requires separate v4 UUIDs and nonzero route, volume and file identifiers', () => {
  for (const id of [grant, attempt]) {
    for (const pos of [12, 16])
      assert.throws(() => planHeader(record.replace(id, id.slice(0, pos) + '0' + id.slice(pos + 1)), expected),
        /approval-identity/);
  }
  assert.throws(() => planHeader(record.replace(grant, attempt), expected), /approval-identity/);
  assert.throws(() => planHeader(record.replace(route, '0'.repeat(32)), expected), /approval-identity/);
  for (const id of [receipt, origin, journal]) {
    for (const bad of ['0'.repeat(16) + id.slice(16), id.slice(0, 16) + '0'.repeat(32),
      ...[receipt, origin, journal].filter(other => other !== id)])
      assert.throws(() => planHeader(record.replace(id, bad), expected), /approval-identity/);
  }
});

test('every independent pin must match at both stages, without coercion or extra fields', () => {
  const invalid = [null, Object.create(expected), { ...expected, path: 'a' }];
  for (const key of Object.keys(expected)) {
    const missing = { ...expected };
    delete missing[key];
    invalid.push(missing, { ...expected, [key]: [expected[key]] },
      { ...expected, [key]: 'a' + expected[key].slice(1) });
  }
  for (const pins of invalid) {
    assert.throws(() => planHeader(record, pins), /approval-pins/);
    assert.throws(() => finalManifest(record, pins, launcher, host), /approval-pins/);
  }
});

test('new grant or root identities change the header and never enter the manifest', () => {
  for (const id of [grant, receipt, origin, journal]) {
    const changed = record.replace(id, 'a' + id.slice(1));
    assert.notEqual(planHeader(changed, expected), planHeader(record, expected));
    assert.equal(finalManifest(changed, expected, launcher, host), manifest);
  }
});

test('refuses zero or repeated images and invalid final digests before negative mutation', () => {
  for (const bad of [desktop, '0'.repeat(64)])
    assert.throws(() => planHeader(record.replace(payload, bad), { ...expected, payload: bad }), /approval-image/);
  for (const bad of [null, [launcher], '0'.repeat(64), 'A'.repeat(64), launcher.slice(1), host + '\n',
    desktop, broker, worker, peer, payload, host]) {
    assert.throws(() => finalManifest(record, expected, bad, host, true), /approval-image/);
    assert.throws(() => finalManifest(record, expected, host, bad, true), /approval-image/);
  }
  for (const mode of [0, 1, 'false', null])
    assert.throws(() => finalManifest(record, expected, launcher, host, mode), /approval-mode/);
});

test('negative control changes only the first launcher digit and avoids all role collisions', () => {
  const compact = [...'1234567'].map(c => c + '0'.repeat(63));
  const [first, second, ...rest] = compact;
  const pins = { attempt, route, desktop: rest[0], broker: rest[1], worker: rest[2], peer: rest[3], payload: rest[4] };
  const packed = record.slice(0, 240) + rest.join('');
  const good = finalManifest(packed, pins, first, second);
  const bad = finalManifest(packed, pins, first, second, true);
  assert.match(bad, /^[0-9a-f]{512}$/);
  assert.deepEqual([...bad].flatMap((c, i) => c === good[i] ? [] : [i]), [64]);
  assert.match(bad[64], /^[89a-f]$/);
});
