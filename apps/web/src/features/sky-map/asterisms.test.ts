import { expect, it } from "vitest";
import type { SkyObject } from "@tahtiapuri/validation/sky";
import catalog from "../../../../../resources/catalogs/stars.json?raw";
import { asterismNames, asterismSegments } from "./asterisms.js";
import { mapPoints } from "./projection.js";

function star(id: number, altitudeDeg = 45, azimuthDeg = 0, atUtc = "2026-01-01T00:00:00Z"): SkyObject {
  const sourceId = "hyg-v41-naked-eye-v1";
  return {
    id: `hyg-${id}`, name: "Tähti", kind: "star", atUtc, sourceId,
    equatorial: { raHours: 0, decDeg: 0, frame: "true-equator-of-date", origin: "stellar-direction" },
    horizontal: { altitudeDeg, azimuthDeg, direction: null, refraction: "none",
      horizon: altitudeDeg < 0 ? "below" : altitudeDeg === 0 ? "on" : "above" },
    magnitude: { value: 2, kind: "catalog-v", sourceId },
  };
}

it("connects exactly the intended stars in the local HYG catalog", () => {
  const { columns, stars } = JSON.parse(catalog) as { columns: string[]; stars: [number, string, ...unknown[]][] };
  expect(columns.slice(0, 2)).toEqual(["hygId", "name"]);
  const points = mapPoints(stars.map(([id, name]) => ({ ...star(id), name })));
  expect(asterismNames).toEqual(["Otava", "Orionin vyö", "Kesäkolmio"]);
  expect(asterismSegments(points).map(({ name, from, to }) => [name, from.object.name, to.object.name])).toEqual([
    ["Otava", "Dubhe", "Merak"],
    ["Otava", "Merak", "Phecda"],
    ["Otava", "Phecda", "Megrez"],
    ["Otava", "Megrez", "Dubhe"],
    ["Otava", "Megrez", "Alioth"],
    ["Otava", "Alioth", "Mizar"],
    ["Otava", "Mizar", "Alkaid"],
    ["Orionin vyö", "Mintaka", "Alnilam"],
    ["Orionin vyö", "Alnilam", "Alnitak"],
    ["Kesäkolmio", "Vega", "Deneb"],
    ["Kesäkolmio", "Deneb", "Altair"],
    ["Kesäkolmio", "Altair", "Vega"],
  ]);
});

it("does not bridge a missing star or substitute a namesake", () => {
  expect(asterismSegments(mapPoints([star(25865), { ...star(88), name: "Alnilam" }, star(26662)]))).toEqual([]);
});

it("keeps a star on the horizon but breaks the path just below it", () => {
  const belt = (altitude: number) => mapPoints([star(25865), star(26246, altitude), star(26662)]);
  expect(asterismSegments(belt(0))).toHaveLength(2);
  expect(asterismSegments(belt(-1e-9))).toEqual([]);
});

it("uses the current projected endpoints after time and place changes", () => {
  // Synthetic horizontal coordinates supplied by each new map snapshot.
  for (const [atUtc, altitude, azimuth] of [
    ["2026-01-01T00:00:00Z", 35, 90],
    ["2026-01-01T01:00:00Z", 42, 105],
    ["2026-01-01T01:00:00Z", 12, 210],
  ] as const) {
    const points = mapPoints([star(53754, altitude, azimuth, atUtc), star(53905, altitude + 5, azimuth, atUtc)]);
    const segments = asterismSegments(points);
    expect(segments).toHaveLength(1);
    expect(segments[0]!.from).toBe(points[1]);
    expect(segments[0]!.to).toBe(points[0]);
  }
});
