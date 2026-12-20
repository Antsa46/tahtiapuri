import { observationContext, ObservationError, resolveLocalTime } from "./time.js";
import type { ObservationContext, ObservationRequest } from "./types.js";

/** One local evening on the selected calendar day, never a fixed UTC duration. */
export function eveningContext(request: ObservationRequest): ObservationContext {
  const selected = observationContext(request);
  const localTime = selected.localTime.slice(0, 10) + "T21:00:00";
  if (selected.localTime >= localTime) return selected;

  // Sample both sides of any IANA transition around 21:00, including non-hour
  // offsets. A probe can fall outside the domain's supported UTC years.
  const offsets = new Set([selected.utcOffsetMinutes]);
  const wall = Date.parse(localTime + "Z");
  for (const hours of [-14, 14]) {
    const atUtc = new Date(wall + hours * 3_600_000).toISOString();
    try { offsets.add(observationContext({ ...selected, atUtc }).utcOffsetMinutes); }
    catch (error) {
      if (!(error instanceof ObservationError && error.code === "INVALID_TIME")) throw error;
    }
  }

  const matches: string[] = [];
  for (const offset of offsets) {
    try { matches.push(resolveLocalTime(localTime, selected.timeZone, offset)); }
    catch (error) {
      if (!(error instanceof ObservationError && (error.code === "INVALID_LOCAL_TIME" || error.code === "INVALID_TIME"))) throw error;
    }
  }
  if (matches.length !== 1) throw new ObservationError("INVALID_LOCAL_TIME");
  return observationContext({ ...selected, atUtc: matches[0]! });
}
