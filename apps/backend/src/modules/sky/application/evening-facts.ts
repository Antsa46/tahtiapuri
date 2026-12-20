import { compassDirection, geometricHorizon, type CompassDirection, type ObservationContext, type SkyObject } from "@tahtiapuri/domain";
import { solarNames, type SolarSystem } from "../ports/sky-calculator.js";

const directions: Record<CompassDirection, string> = {
  N: "pohjoisessa", NE: "koillisessa", E: "idässä", SE: "kaakossa",
  S: "etelässä", SW: "lounaassa", W: "lännessä", NW: "luoteessa",
};
const nakedEyePlanets = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"] as const;

function validPosition({ horizontal, magnitude }: SkyObject): boolean {
  const { altitudeDeg, azimuthDeg, direction, horizon } = horizontal;
  return Number.isFinite(altitudeDeg) && Math.abs(altitudeDeg) <= 90 && horizon === geometricHorizon(altitudeDeg)
    && (azimuthDeg === null
      ? direction === null && Math.abs(Math.abs(altitudeDeg) - 90) < 1e-7
      : Number.isFinite(azimuthDeg) && azimuthDeg >= 0 && azimuthDeg < 360 && direction === compassDirection(azimuthDeg))
    && (magnitude.value === null || (Number.isFinite(magnitude.value) && Math.abs(magnitude.value) <= 40));
}

function position({ horizontal: { altitudeDeg, direction, horizon } }: SkyObject): string {
  const bearing = direction === null ? "" : directions[direction] + ", ";
  if (horizon === "on") return bearing + "horisontissa";
  const degrees = Math.abs(altitudeDeg);
  const height = degrees < 0.1 ? "alle 0,1" : degrees.toFixed(1).replace(".", ",");
  return bearing + height + "° horisontin " + (horizon === "above" ? "yläpuolella" : "alapuolella");
}

/** Project only calculated numbers and fixed vocabulary, never object names or source metadata. */
export function eveningFacts(context: ObservationContext, { objects, moon }: SolarSystem): string | null {
  const sun = objects.find(o => o.id === "Sun"), lunar = objects.find(o => o.id === "Moon");
  if (!sun || !lunar || !validPosition(sun) || !validPosition(lunar)
    || sun.atUtc !== context.atUtc || lunar.atUtc !== context.atUtc || moon.atUtc !== context.atUtc
    || !Number.isFinite(moon.illuminatedFraction) || moon.illuminatedFraction < 0 || moon.illuminatedFraction > 1) return null;

  const planets = [];
  for (const id of nakedEyePlanets) {
    const body = objects.find(o => o.id === id);
    if (!body) continue;
    if (body.atUtc !== context.atUtc || !validPosition(body)) return null;
    if (body.horizontal.horizon === "above" && body.magnitude.value !== null) {
      planets.push({ id, body, magnitude: body.magnitude.value });
    }
  }
  planets.sort((a, b) => a.magnitude - b.magnitude);
  const brightest = planets[0];

  const date = context.localTime.slice(0, 10).split("-").reverse().join(".");
  const time = context.localTime.slice(11, 16);
  return [
    `${date} klo ${time}.`,
    `Kuu on ${position(lunar)}. Kuusta on valaistu ${Math.round(moon.illuminatedFraction * 100)} %.`,
    brightest ? `${solarNames[brightest.id]} on ${position(brightest.body)}.` : "Ei planeettaehdotusta.",
  ].join("\n");
}
