import { expect, it } from "vitest";
import { canReplaceForecast, cloudAt, type CloudForecast, type ForecastSite } from "./cloud-forecast.js";

const site: ForecastSite = { id: "a", observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 } };
const moved = { ...site, observer: { latitudeDeg: 70, longitudeDeg: 20, elevationMeters: 0 } };
const hour = (value: number) => `2024-01-01T${value}:00:00.000Z`;
const forecast: CloudForecast = {
  source: "synthetic", site, issuedAtUtc: hour(10), fetchedAtUtc: hour(12),
  samples: [
    { atUtc: hour(13), cloudPercent: null },
    { atUtc: hour(14), cloudPercent: 0 },
    { atUtc: hour(15), cloudPercent: null },
    { atUtc: hour(17), cloudPercent: 100 },
    { atUtc: hour(18), cloudPercent: null }
  ]
};

it("reports fetch age and inclusive coverage between known samples", () => {
  expect(cloudAt(forecast, site, "2024-01-01T14:00:00Z", hour(13))).toEqual({
    cloudPercent: 0, ageMs: 3_600_000, expired: false,
    fromUtc: "2024-01-01T14:00:00.000Z", throughUtc: "2024-01-01T17:00:00.000Z"
  });
  expect(cloudAt(forecast, site, hour(17), hour(17))).toMatchObject({ cloudPercent: 100, expired: false });
  expect(cloudAt(forecast, site, hour(14), "2024-01-01T17:00:00.001Z")).toMatchObject({ cloudPercent: 0, expired: true });
});

it("leaves explicit and absent samples unknown without interpolation", () => {
  for (const at of [hour(15), hour(16), "2024-01-01T14:30:00Z"]) {
    expect(cloudAt(forecast, site, at, hour(12))).toMatchObject({ cloudPercent: null, ageMs: 0 });
  }
});

it("returns no forecast outside useful coverage or before the fetch", () => {
  for (const at of [hour(13), hour(18)]) expect(cloudAt(forecast, site, at, hour(12))).toBeNull();
  expect(cloudAt(forecast, site, hour(14), hour(11))).toBeNull();
  const missing = { ...forecast, samples: [{ atUtc: hour(14), cloudPercent: null }] };
  expect(cloudAt(missing, site, hour(14), hour(12))).toBeNull();
});

it("binds both lookup and replacement to the active site and its coordinates", () => {
  for (const active of [{ ...site, id: "b" }, moved, { ...site, observer: { ...site.observer, elevationMeters: 5 } }]) {
    expect(cloudAt(forecast, active, hour(14), hour(12))).toBeNull();
    expect(canReplaceForecast(null, forecast, active)).toBe(false);
    expect(canReplaceForecast(forecast, { ...forecast, site: active }, active)).toBe(true);
  }
});

it("requires a strictly later fetch without an older issue", () => {
  expect(canReplaceForecast(null, forecast, site)).toBe(true);
  expect(canReplaceForecast(forecast, { ...forecast, fetchedAtUtc: hour(13) }, site)).toBe(true);
  const newer = { ...forecast, issuedAtUtc: hour(11), fetchedAtUtc: hour(13) };
  expect(canReplaceForecast(forecast, newer, site)).toBe(true);
  expect(canReplaceForecast(newer, { ...forecast, fetchedAtUtc: hour(14) }, site)).toBe(false);
  for (const fetchedAtUtc of [hour(11), "2024-01-01T12:00:00Z"]) {
    expect(canReplaceForecast(forecast, { ...newer, fetchedAtUtc }, site)).toBe(false);
  }
});
