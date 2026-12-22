// Offline test only. Mirror weather-field-approval-build.h locally. The caller
// must retain the original record and independent pins across both builds.
const roles = ['desktop', 'broker', 'worker', 'peer', 'payload'];
const uuid = /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/;
const nonzero = value => /[1-9a-f]/.test(value);
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) && nonzero(value);
const distinct = values => new Set(values).size === values.length;
const identity = id => nonzero(id.slice(0, 16)) && nonzero(id.slice(16));

function review(record, expected) {
  if (typeof record !== 'string' || record.length !== 560 || /[^0-9a-f]/.test(record))
    throw new Error('approval-record');

  const grant = record.slice(0, 32);
  const receipt = record.slice(32, 80);
  const attempt = record.slice(80, 112);
  const origin = record.slice(112, 160);
  const journal = record.slice(160, 208);
  const route = record.slice(208, 240);
  const images = roles.map((_, i) => record.slice(240 + i * 64, 304 + i * 64));
  const identities = [receipt, origin, journal];
  if (!uuid.test(grant) || !uuid.test(attempt) || grant === attempt || !nonzero(route) ||
      !distinct(identities) || !identities.every(identity))
    throw new Error('approval-identity');
  if (!images.every(digest) || !distinct(images)) throw new Error('approval-image');

  const names = ['attempt', 'route', ...roles];
  const pins = [attempt, route, ...images];
  if (!expected || typeof expected !== 'object' || Reflect.ownKeys(expected).length !== names.length ||
      names.some((key, i) => Object.getOwnPropertyDescriptor(expected, key)?.value !== pins[i]))
    throw new Error('approval-pins');
  return { grant, receipt, attempt, origin, journal, route, images };
}

export function planHeader(record, expected) {
  return header(review(record, expected));
}

// The decision is the original preparer's separate 80-character record.
// Only its grant belongs in the launcher. Keep the file identity private.
function reservation(record, expected, decision) {
  const plan = review(record, expected);
  if (typeof decision !== 'string' || decision.length !== 80 || /[^0-9a-f]/.test(decision) ||
      decision.slice(0, 32) !== plan.grant || !identity(decision.slice(32)) ||
      [plan.receipt, plan.origin, plan.journal].includes(decision.slice(32)))
    throw new Error('approval-decision');
  return plan;
}

export function reservationHeader(record, expected, decision) {
  return header(reservation(record, expected, decision));
}

// Keep the separate recovery header authoritative for the in-image bytes.
// Any disagreement with the reserved plan must stop compilation.
export function requestHeader(record, expected, decision) {
  const { grant, receipt, attempt, origin, journal, route, images } = reservation(record, expected, decision);
  const names = roles.map(role => '::recovery_pins::' + role + 'Sha');
  const checks = names.map((name, i) =>
    'static_assert(sizeof(' + name + ')==65 && std::string_view(' + name + ',65)==' +
    'std::string_view("' + images[i] + '",65));\n').join('');
  return '#pragma once\n#include "weather-offline-recovery-pins.h"\n' +
    'namespace weather_field::detail::origin::ticket {\n' + checks +
    'inline const approval::BuildPlan requestPlan{{"' + grant + '","' + receipt + '"},"' +
    [attempt, origin, journal, route].join('","') + '",' + names.join(',') + '};\n}\n';
}

function header({ grant, receipt, attempt, origin, journal, route, images }) {
  const fields = [attempt, origin, journal, route, ...images].join('","');
  return '#pragma once\nnamespace weather_field::detail::origin::ticket {\n' +
    `inline const approval::BuildPlan compiledPlan{{"${grant}","${receipt}"},"${fields}"};\n}\n`;
}

export function finalManifest(record, expected, launcher, host, negative = false) {
  const { attempt, route, images } = review(record, expected);
  if (!digest(launcher) || !digest(host) || !distinct([launcher, host, ...images]))
    throw new Error('approval-image');
  if (typeof negative !== 'boolean') throw new Error('approval-mode');
  if (negative) {
    // Change only byte 64. A nonzero leading digit also works for a zero suffix.
    const occupied = new Set([launcher, host, ...images]);
    const changed = [...'123456789abcdef'].map(digit => digit + launcher.slice(1));
    launcher = changed.find(candidate => !occupied.has(candidate));
  }
  return attempt + route + launcher + host + images.join('');
}
