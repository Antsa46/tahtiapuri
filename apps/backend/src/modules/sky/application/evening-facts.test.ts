import { expect, it } from "vitest";
import { observationContext, type SkyObject } from "@tahtiapuri/domain";
import { eveningFacts } from "./evening-facts.js";

const context = observationContext({
  atUtc: "2024-03-31T18:00:00Z", timeZone: "Europe/Helsinki",
  observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 },
});
const moon = { atUtc: context.atUtc, illuminatedFraction: 0.456, phaseAngleDeg: 95, phaseLongitudeDeg: 85, sourceId: "private" };
function body(id: string, value: number | null, altitudeDeg = 10): SkyObject {
  return {
    id, name: "private-name", kind: id === "Sun" ? "sun" : id === "Moon" ? "moon" : "planet",
    atUtc: context.atUtc, sourceId: "private",
    equatorial: { raHours: 0, decDeg: 0, frame: "true-equator-of-date", origin: "topocentric" },
    horizontal: { azimuthDeg: 90, direction: "E", altitudeDeg, refraction: "none",
      horizon: altitudeDeg > 0 ? "above" : altitudeDeg < 0 ? "below" : "on" },
    magnitude: { value, sourceId: "private", kind: "geocentric-visual-model" },
  };
}
const required = [body("Sun", -26, -0.01), body("Moon", -12, 0)];

it("chooses the brightest naked-eye planet and uses only fixed names", () => {
  const objects = [...required, body("Saturn", 1), body("Jupiter", -2), body("Venus", -4), body("Mars", -1),
    body("Mercury", null), body("Uranus", -5), body("Neptune", -6)];
  const facts = eveningFacts(context, { objects, moon });
  expect(facts).toContain("Kuu on idässä, horisontissa. Kuusta on valaistu 46 %.");
  expect(facts).toContain("Venus on idässä, 10,0°");
  expect(facts).not.toMatch(/Saturnus|Merkurius|Uranus|Neptunus|Jupiter|Mars|private|Mercury|Moon|Sun/);
});

it("omits planets on or below the horizon or without brightness, and rejects inconsistent lunar data", () => {
  const objects = [...required, body("Mercury", null), body("Jupiter", -2, 0), body("Venus", -4, -0.01)];
  const facts = eveningFacts(context, { objects, moon });
  expect(facts).toContain("Kuu");
  expect(facts).not.toMatch(/Merkurius|Jupiter|Venus/);
  expect(eveningFacts(context, { objects, moon: { ...moon, atUtc: "2024-03-31T00:00:00Z" } })).toBeNull();
  expect(eveningFacts(context, { objects, moon: { ...moon, illuminatedFraction: NaN } })).toBeNull();
});

it("rejects invalid numbers and contradictory horizon or direction data before formatting", () => {
  const wrongHorizon = body("Venus", -4, -1);
  wrongHorizon.horizontal.horizon = "above";
  const wrongDirection = body("Mars", -1);
  wrongDirection.horizontal.direction = "W";
  const wrongAzimuth = body("Saturn", 1);
  wrongAzimuth.horizontal.azimuthDeg = Infinity;
  for (const invalid of [body("Sun", -26, NaN), body("Moon", -12, 91), body("Jupiter", Infinity),
    wrongHorizon, wrongDirection, wrongAzimuth]) {
    expect(eveningFacts(context, { objects: [invalid, ...required.filter(item => item.id !== invalid.id)], moon })).toBeNull();
  }
});
