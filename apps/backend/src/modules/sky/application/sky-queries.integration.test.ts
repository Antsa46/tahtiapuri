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
