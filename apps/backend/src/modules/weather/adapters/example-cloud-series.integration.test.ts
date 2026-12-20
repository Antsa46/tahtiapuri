import { expect, it } from "vitest";
import { canReplaceForecast, cloudAt } from "@tahtiapuri/domain";
import { readExampleSeries } from "./example-cloud-series.js";

const observer = { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 };
const placeId = "site-00000000-0000-4000-8000-000000000001";
const site = { id: placeId, observer };
const at = (hours: number) => new Date(Date.UTC(2024, 9, 27, hours)).toISOString();
const request = { site, fromUtc: at(0), throughUtc: at(4), fetchedAtUtc: at(0) };
const point = (index: number, value: number | null) => ({ atUtc: at(index), value });
const example = {
  source: "synthetic", placeId, observer, issuedAtUtc: at(-1), parameter: "TotalCloudCover", unit: "percent",
  points: [point(0, 0), point(1, null), point(3, 37.5), point(4, 100)],
};
const encode = (input: unknown) => Buffer.from(JSON.stringify(input));
const read = (input: unknown, target = request) => readExampleSeries(encode(input), target, 501, () => 500);
const invalid = { ok: false, code: "INVALID_FORECAST" };

it("keeps the forecast tied to the requested place and the two distinct UTC hours across a clock change", () => {
  const result = read(example);
  if (!result.ok) throw new Error(result.code);
  const forecast = result.forecast;
  expect(forecast).toMatchObject({ source: "synthetic", site, issuedAtUtc: at(-1), fetchedAtUtc: at(0) });
  expect(forecast.site.observer).not.toBe(observer);
  expect(cloudAt(forecast, site, at(0), at(0))?.cloudPercent).toBe(0);
  expect(cloudAt(forecast, site, at(1), at(0))?.cloudPercent).toBeNull();
  expect(cloudAt(forecast, site, at(2), at(0))?.cloudPercent).toBeNull();
  expect(cloudAt(forecast, site, at(3), at(0))?.cloudPercent).toBe(37.5);
  expect(cloudAt(forecast, site, at(4), at(5))).toMatchObject({ cloudPercent: 100, expired: true });
  expect(cloudAt(forecast, site, at(5), at(0))).toBeNull();
  const later = read({ ...example, issuedAtUtc: at(0) }, { ...request, fetchedAtUtc: at(1) });
  if (!later.ok) throw new Error(later.code);
  expect(canReplaceForecast(forecast, later.forecast, site)).toBe(true);
  expect(canReplaceForecast(later.forecast, forecast, site)).toBe(false);
});

it.each([
  { placeId: "site-00000000-0000-4000-8000-000000000002" }, { observer: { ...observer, latitudeDeg: 70, longitudeDeg: 20 } },
  { observer: { ...observer, elevationMeters: 5 } }, { issuedAtUtc: at(1) }, { source: "live" },
  { unit: "fraction" }, { parameter: "Temperature" }, { text: "ignored" }, { points: [] }, { points: [point(2, null)] },
  { points: [point(0, -0.1)] }, { points: [point(0, 101)] }, { points: [{ ...point(0, 1), value: "30" }] },
  { points: [point(0, 1), point(0, 2)] }, { points: [point(1, 1), point(0, 2)] },
  { points: [point(-1, 1)] }, { points: [point(5, 1)] }, { points: [{ atUtc: "2024-02-31T00:00:00Z", value: 1 }] },
  { points: [{ atUtc: "2024-10-27T00:01:00Z", value: 0 }] }, { points: [{ ...point(2, 1), extra: 0 }] },
])("rejects a mismatched or invalid series %#", change => {
  expect(read({ ...example, ...change })).toEqual(invalid);
});

it("bounds both the request span and the sample count", () => {
  const input = { ...example, points: Array.from({ length: 48 }, (_, index) => point(index, 50)) };
  const twoDays = { ...request, throughUtc: at(47) };
  expect(read(input, twoDays).ok).toBe(true);
  expect(read(input, { ...twoDays, throughUtc: at(48) })).toEqual(invalid);
  expect(read({ ...input, points: [...input.points, point(48, 1)] }, twoDays)).toEqual(invalid);
  expect(read(example, { ...request, throughUtc: at(-1) })).toEqual(invalid);
});

it("requires bounded canonical UTF-8 data with no duplicate keys or extra document", () => {
  const json = JSON.stringify(example);
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(8193), Buffer.from([255]), Buffer.from(json.slice(1)), Buffer.from(json + json),
    Buffer.from(json.replace('"value":0', '"value":100,"value":0')), Buffer.from(json.replace('"value":0', '"value":1e-999'))]) {
    expect(readExampleSeries(bytes, request, 10, () => 0)).toEqual(invalid);
  }
});

it("checks the caller deadline and the local elapsed budget before returning a result", () => {
  const timeout = { ok: false, code: "TIMEOUT" };
  const bytes = encode(example);
  expect(readExampleSeries(bytes, request, 10, () => 10)).toEqual(timeout);
  expect(readExampleSeries(bytes, request, Infinity, () => 0)).toEqual(timeout);
  let time = 0;
  expect(readExampleSeries(bytes, request, 25, () => time += 5)).toEqual(timeout);
  time = 0;
  expect(readExampleSeries(bytes, request, 500, () => time += 10)).toEqual(timeout);
  time = 50;
  expect(readExampleSeries(bytes, request, 100, () => time--)).toEqual(timeout);
});
