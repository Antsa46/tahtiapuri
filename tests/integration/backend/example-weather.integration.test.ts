import { afterEach, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { CloudForecast, ForecastSite } from "@tahtiapuri/domain";
import { isObservingInput, isObservingResult, type ObservingResult } from "@tahtiapuri/validation/observing";
import { JsonPlacesRepository, ObservingDocument } from "../../../apps/backend/src/modules/observing/adapters/json-places-repository.js";
import { PlacesService } from "../../../apps/backend/src/modules/observing/application/places-service.js";
import { createExampleWeather, initialSettings, isExampleSettings } from "../../../apps/backend/src/modules/weather/application/example-weather.js";

const place = { name: "Synteettinen A", observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 }, timeZone: "Europe/Helsinki" };
const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const atUtc = "2024-03-31T18:00:00.000Z";
async function setup() {
  await mkdir(".artifacts/tests/t10", { recursive: true });
  const root = await mkdtemp(resolve(".artifacts/tests/t10/weather-")); roots.push(root);
  const document = new ObservingDocument(root, "example-weather", initialSettings, isExampleSettings);
  const places = new JsonPlacesRepository(root);
  let minute = 0;
  const clock = () => ({ atUtc, nowUtc: new Date(Date.UTC(2024, 2, 31, 17, minute++)).toISOString() });
  const source = vi.fn((site: ForecastSite, fetchedAtUtc: string) => {
    const forecast: CloudForecast = { site, source: "synthetic", issuedAtUtc: "2024-03-31T16:00:00.000Z", fetchedAtUtc,
      samples: [{ atUtc, cloudPercent: 0 }] };
    return { ok: true as const, forecast };
  });
  const start = () => new PlacesService(places, () => 1, createExampleWeather(document, source, clock));
  const service = start();
  await service.execute("observing.read", undefined, 2);
  const created = await service.execute("observing.save", { expectedRevision: 0, id: null, place }, 2);
  if (!created.ok || !created.state.activePlaceId) throw new Error("Missing synthetic place");
  return { start, source, places, document, service, id: created.state.activePlaceId, path: join(root, "observing", "example-weather.json") };
}
const action = (service: PlacesService, value: string) => service.execute("observing.weather", { action: value, expectedRevision: 1 }, 2);
function view(result: ObservingResult) {
  expect(isObservingResult(result)).toBe(true);
  if (!result.ok || !result.weather) throw new Error("Expected offline view");
  return result.weather;
}

it("refreshes only once per automatic startup, never on a mode change, cache miss or reread", async () => {
  const s = await setup();
  expect(view(await action(s.service, "automatic"))).toMatchObject({ mode: "automatic", status: "missing" });
  expect(s.source).not.toHaveBeenCalled();
  await s.service.close();
  const next = s.start();
  expect(view(await next.execute("observing.read", undefined, 2))).toMatchObject({ status: "updated", forecast: { cloudPercent: 0 } });
  expect(view(await next.execute("observing.read", undefined, 2)).status).toBe("cached");
  expect(view(await action(next, "manual")).mode).toBe("manual");
  await next.close();
  expect(view(await s.start().execute("observing.read", undefined, 2))).toMatchObject({ status: "cached", mode: "manual" });
  expect(s.source).toHaveBeenCalledTimes(1);
});

it("guards weather actions in both compositions and binds them to the revision", async () => {
  const s = await setup();
  const command = { action: "refresh", expectedRevision: 1 };
  for (const input of [{ ...command, extra: true }, { ...command, action: "url" }, { ...command, place }, { ...command, expectedRevision: -1 }]) {
    expect(isObservingInput("observing.weather", input)).toBe(false);
    expect(await s.service.execute("observing.weather", input, 2)).toEqual({ ok: false, code: "INVALID_INPUT" });
  }
  expect(await s.service.execute("observing.weather", { ...command, expectedRevision: 0 }, 2)).toEqual({ ok: false, code: "CONFLICT" });
  expect(await action(new PlacesService(s.places, () => 1), "refresh")).toEqual({ ok: false, code: "UNAVAILABLE" });
  expect(s.source).not.toHaveBeenCalled();
  const result = await action(s.service, "refresh");
  const weather = view(result);
  for (const patch of [{ source: "external" }, { status: "cached", forecast: null }, { path: "untrusted" },
    { forecast: { ...weather.forecast, expired: true } }, { forecast: { ...weather.forecast, cloudPercent: 101 } }]) {
    expect(isObservingResult({ ...result, weather: { ...weather, ...patch } })).toBe(false);
  }
});

it("a malformed update cannot replace the last good forecast, and deletion evicts its entry", async () => {
  const s = await setup();
  expect(view(await action(s.service, "refresh")).status).toBe("updated");
  const original = await readFile(s.path);
  const stored = (await s.document.load()).state;
  const valid = stored.forecasts[0]!;
  for (const patch of [{ samples: [] }, { source: "foreign" }, { samples: [{ atUtc, cloudPercent: 101 }] },
    { samples: [...valid.samples, ...valid.samples] }, { samples: [{ atUtc, cloudPercent: null }] }]) {
    expect(isExampleSettings({ ...stored, forecasts: [{ ...valid, ...patch }] })).toBe(false);
  }
  s.source.mockImplementationOnce((site, fetchedAtUtc) => ({ ok: true, forecast: { ...valid, site, fetchedAtUtc, samples: [] } }));
  expect(view(await action(s.service, "refresh"))).toMatchObject({ status: "invalid", forecast: { cloudPercent: 0 } });
  expect(await readFile(s.path)).toEqual(original);
  const result = await s.service.execute("observing.remove", { expectedRevision: 1, id: s.id }, 2);
  expect(view(result).forecast).toBeNull();
  expect((await s.document.load()).state.forecasts).toHaveLength(0);
});

it("closing while a preference is being saved preserves the existing state", async () => {
  const s = await setup();
  await action(s.service, "refresh");
  const original = await readFile(s.path);
  const pending = action(s.service, "automatic");
  await s.service.close();
  expect(view(await pending).status).toBe("unavailable");
  expect(await readFile(s.path)).toEqual(original);
});

it("does not claim manual mode when clearing a previously saved automatic choice fails", async () => {
  const s = await setup();
  await action(s.service, "automatic");
  const original = await readFile(s.path);
  vi.spyOn(s.document, "save").mockRejectedValueOnce(new Error("synthetic write failure"));
  const unknown = view(await action(s.service, "manual"));
  expect(unknown).toEqual({ mode: "unknown", source: "synthetic", status: "unavailable", forecast: null });
  expect(await readFile(s.path)).toEqual(original);
  expect((await s.document.load()).state.mode).toBe("automatic");
  expect(s.source).not.toHaveBeenCalled();
});
