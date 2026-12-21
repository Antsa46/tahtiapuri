import { expect, it, vi } from "vitest";
import { eveningContext, type StarCatalog } from "@tahtiapuri/domain";
import { AstronomyCalculator } from "../adapters/astronomy-calculator.js";
import { SkyQueries } from "./sky-queries.js";
import { SkyService } from "./sky-service.js";

const request = {
  atUtc: "2024-03-31T00:30:00Z", timeZone: "Europe/Helsinki",
  observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 },
};
const catalog: StarCatalog = {
  id: "hyg-v41-naked-eye-v1", sourceUrl: "https://example.invalid", sourceRevision: "synthetic", sha256: "synthetic",
  stars: [{ id: "hyg-1", name: "private-name", raHoursJ2000: 0, decDegJ2000: 0, magnitudeV: -1,
    positionPc: [1, 0, 0], velocityPcPerYear: [0, 0, 0], variable: false }],
};
function setup() {
  const calculator = new AstronomyCalculator();
  const solar = vi.spyOn(calculator, "solarSystem"), get = vi.fn(() => catalog);
  const service = new SkyService(calculator, { get });
  return { queries: new SkyQueries(Promise.resolve(service)), solar, get };
}

it("calculates only solar bodies at the evening instant and leaves the original map cached", async () => {
  const { queries, solar, get } = setup();
  expect(queries.evening(request)).toBeNull();
  const map = await queries.snapshot(request);
  expect(map.ok).toBe(true);
  const facts = queries.evening({ ...request, atUtc: "2024-03-31T00:30:00.000Z" });
  expect(solar).toHaveBeenCalledWith(eveningContext(request));
  expect(facts).toContain("31.03.2024 klo 21:00.");
  expect(facts).toMatch(/Kuu .*valaistu \d+ %\.\nJupiter on lännessä/);
  expect(facts).not.toMatch(/hyg|private-name|example.invalid|astronomy-engine|Helsinki|latitude|longitude|observer|2024-03-31T/);
  expect(facts!.length).toBeLessThan(950);
  expect(await queries.snapshot(request)).toBe(map);
  expect(get).toHaveBeenCalledTimes(1);
});

it("admits only the last successful map, with no free text or selection request substituting for it", async () => {
  const { queries, solar } = setup();
  const later = { ...request, atUtc: "2024-03-31T19:12:34Z" };
  await queries.snapshot(request);
  expect((await queries.select({ observation: later, objectId: "Moon" })).ok).toBe(true);
  for (const other of [
    later, { ...request, timeZone: "UTC" }, { ...request, name: "private-name" },
    { ...request, observer: { ...request.observer, latitudeDeg: 59 } },
    { ...request, observer: { ...request.observer, longitudeDeg: 26 } },
    { ...request, observer: { ...request.observer, elevationMeters: 1 } },
    { ...request, observer: { ...request.observer, text: "private-name" } },
  ]) expect(queries.evening(other)).toBeNull();
  expect(solar).not.toHaveBeenCalled();
  expect(queries.evening(request)).toContain("21:00");
  await queries.snapshot(later);
  expect(queries.evening(request)).toBeNull();
  expect(queries.evening(later)).toContain("22:12");
  expect(solar).toHaveBeenCalledTimes(1);
});

it("keeps the map available if the evening cannot be calculated", async () => {
  const { queries, solar } = setup();
  const map = await queries.snapshot(request);
  solar.mockImplementationOnce(() => { throw new Error("private-error"); });
  expect(queries.evening(request)).toBeNull();
  expect(await queries.snapshot(request)).toBe(map);
  const fold = { ...request, timeZone: "Pacific/Easter", atUtc: "2024-04-06T15:00:00Z" };
  expect((await queries.snapshot(fold)).ok).toBe(true);
  expect(queries.evening(fold)).toBeNull();
});

const target = { observation: request, objectId: "hyg-1" };
const preview = { ...target, followUp: "two-hours-later" };
const invalid = { ok: false, code: "INVALID_INPUT" };

it("previews the selected star two elapsed hours across the DST jump without changing the map or selection", async () => {
  const { queries } = setup();
  const map = await queries.snapshot(request);
  expect((await queries.select(target)).ok).toBe(true);
  const result = await queries.select(preview);
  const later = { ...request, atUtc: "2024-03-31T02:30:00.000Z" };
  expect(result).toMatchObject({ ok: true, selection: {
    context: { ...later, localTime: "2024-03-31T05:30:00", utcOffsetMinutes: 180 },
    object: { id: target.objectId, atUtc: later.atUtc },
  } });
  expect(result).toEqual(await queries.select({ ...target, observation: later }));
  expect((await queries.select({ observation: later, objectId: "Moon" })).ok).toBe(true);
  expect(await queries.select(preview)).toEqual(result);
  expect(queries.evening(later)).toBeNull();
  expect(await queries.snapshot(request)).toBe(map);
  expect(await queries.select(preview)).toEqual(invalid);
});

it("requires a successful selection on the current map and follows only the latest selected object", async () => {
  const { queries } = setup();
  expect((await queries.select(target)).ok).toBe(true);
  expect(await queries.select(preview)).toEqual(invalid);
  await queries.snapshot(request);
  expect(await queries.select(preview)).toEqual(invalid);
  expect(await queries.select({ ...target, objectId: "hyg-2" })).toEqual(invalid);
  expect(await queries.select({ ...preview, objectId: "hyg-2" })).toEqual(invalid);
  await queries.select(target);
  expect((await queries.select(preview)).ok).toBe(true);
  await queries.select({ ...target, objectId: "Moon" });
  expect(await queries.select(preview)).toEqual(invalid);
  const moon = { ...preview, objectId: "Moon" };
  expect((await queries.select(moon)).ok).toBe(true);
  const next = { ...request, atUtc: "2024-04-01T00:30:00Z" };
  await queries.snapshot(next);
  expect(await queries.select(moon)).toEqual(invalid);
  expect(await queries.select({ ...moon, observation: next })).toEqual(invalid);
});

it("rejects malformed or mismatched follow-ups before calculating a new observation", async () => {
  const { queries, get } = setup();
  await queries.snapshot(request);
  await queries.select(target);
  for (const input of [
    null, { followUp: preview.followUp, observation: request }, { objectId: target.objectId, followUp: preview.followUp },
    { ...preview, followUp: undefined }, { ...preview, followUp: "tomorrow" }, { ...preview, followUp: 2 },
    { ...preview, hours: 2 }, { ...preview, objectId: "Jupiter" }, { ...preview, objectId: "" },
    { ...preview, observation: { ...request, atUtc: "2024-03-31T00:30:01Z" } },
    { ...preview, observation: { ...request, atUtc: "invalid" } },
    { ...preview, observation: { ...request, timeZone: "UTC" } },
    { ...preview, observation: { ...request, observer: { ...request.observer, elevationMeters: 1 } } },
  ]) expect(await queries.select(input)).toEqual(invalid);
  expect(get).toHaveBeenCalledTimes(1);
  expect((await queries.select(preview)).ok).toBe(true);
});

it("rejects a preview beyond the supported UTC year without replacing the last valid map", async () => {
  const { queries, get } = setup();
  const observation = { ...request, atUtc: "2100-12-31T22:00:00Z", timeZone: "UTC" };
  const map = await queries.snapshot(observation);
  expect((await queries.select({ ...target, observation })).ok).toBe(true);
  expect(await queries.select({ ...preview, observation })).toEqual(invalid);
  expect(await queries.snapshot(observation)).toBe(map);
  expect(get).toHaveBeenCalledTimes(1);
});
