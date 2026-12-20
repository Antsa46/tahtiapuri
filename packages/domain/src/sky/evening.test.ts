import { expect, it } from "vitest";
import { eveningContext } from "./evening.js";
import { observationContext, resolveLocalTime } from "./time.js";

const observer = { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 };
const request = { atUtc: "2024-03-31T00:30:00Z", timeZone: "Europe/Helsinki", observer };

it.each([
  ["2024-03-31T00:30:00Z", "2024-03-31T18:00:00.000Z", 180],
  ["2024-10-27T00:30:00Z", "2024-10-27T19:00:00.000Z", 120],
  ["2024-12-31T23:59:59Z", "2025-01-01T19:00:00.000Z", 120],
])("uses the local day's evening offset for %s", (atUtc, eveningUtc, utcOffsetMinutes) => {
  expect(eveningContext({ ...request, atUtc })).toEqual({
    ...request, atUtc: eveningUtc, utcOffsetMinutes, localTime: eveningUtc.slice(0, 10) + "T21:00:00",
  });
});

it("keeps an explicit instant at or after 21:00 including milliseconds", () => {
  for (const atUtc of ["2024-03-31T18:00:00Z", "2024-03-31T20:59:59.999Z"]) {
    const selected = { ...request, atUtc };
    expect(eveningContext(selected)).toEqual(observationContext(selected));
  }
});

it("uses the selected local day with a fractional offset and at the UTC year limits", () => {
  expect(eveningContext({ ...request, timeZone: "Asia/Kathmandu" }).atUtc).toBe("2024-03-31T15:15:00.000Z");
  expect(eveningContext({ ...request, atUtc: "2000-01-01T00:00:00Z", timeZone: "America/New_York" }).atUtc)
    .toBe("2000-01-01T02:00:00.000Z");
  expect(() => eveningContext({ ...request, atUtc: "2100-12-31T23:59:59Z", timeZone: "Pacific/Kiritimati" }))
    .toThrow("INVALID_LOCAL_TIME");
});

it("rejects a repeated 21:00 on Easter Island, but retains an explicitly chosen occurrence", () => {
  const island = { ...request, timeZone: "Pacific/Easter" };
  expect(() => eveningContext({ ...island, atUtc: "2024-04-06T15:00:00Z" })).toThrow("INVALID_LOCAL_TIME");
  for (const atUtc of ["2024-04-07T02:00:00Z", "2024-04-07T03:00:00Z"]) {
    const selected = { ...island, atUtc };
    expect(observationContext(selected).localTime).toBe("2024-04-06T21:00:00");
    expect(eveningContext(selected)).toEqual(observationContext(selected));
  }
});

it("keeps the unique 21:00 before the spring gap at 22:00 on Easter Island", () => {
  const island = { ...request, timeZone: "Pacific/Easter", atUtc: "2024-09-07T15:00:00Z" };
  expect(eveningContext(island)).toMatchObject({
    localTime: "2024-09-07T21:00:00", atUtc: "2024-09-08T03:00:00.000Z", utcOffsetMinutes: -360,
  });
  expect(observationContext({ ...island, atUtc: "2024-09-08T04:00:00Z" }).localTime).toBe("2024-09-07T23:00:00");
});

it("rejects the missing 21:00 on Samoa's skipped day and keeps both neighbouring evenings", () => {
  // No UTC instant can select the skipped local day. Check both actual offsets at the resolver.
  const timeZone = "Pacific/Apia";
  for (const offset of [-600, 840]) {
    expect(() => resolveLocalTime("2011-12-30T21:00:00", timeZone, offset)).toThrow("INVALID_LOCAL_TIME");
  }
  const before = eveningContext({ ...request, timeZone, atUtc: "2011-12-30T09:59:59Z" });
  const after = eveningContext({ ...request, timeZone, atUtc: "2011-12-30T10:00:00Z" });
  expect(before).toMatchObject({ localTime: "2011-12-29T23:59:59", utcOffsetMinutes: -600 });
  expect(after).toMatchObject({ localTime: "2011-12-31T21:00:00", utcOffsetMinutes: 840 });
});

it("rejects invalid input through the ordinary observation rules", () => {
  expect(() => eveningContext({ ...request, atUtc: "2024-02-31T12:00:00Z" })).toThrow("INVALID_TIME");
  expect(() => eveningContext({ ...request, timeZone: "unknown/zone" })).toThrow("INVALID_ZONE");
  expect(() => eveningContext({ ...request, observer: { ...observer, latitudeDeg: 91 } })).toThrow("INVALID_OBSERVER");
});
