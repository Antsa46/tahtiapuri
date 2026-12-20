import { canonicalUtc, validateObserver, type CloudForecast, type CloudSample, type ForecastSite } from "@tahtiapuri/domain";
import { isPlaceId } from "@tahtiapuri/validation/observing";
import { exactKeys, isRecord } from "@tahtiapuri/validation/public";

const hour = 3_600_000;
const maxBytes = 8192;
const maxHours = 48;
const maxDurationMs = 50;

/** The owner supplies the place, requested inclusive window and receipt time. */
type ForecastRequest = { site: ForecastSite; fromUtc: string; throughUtc: string; fetchedAtUtc: string };
type Result = { ok: true; forecast: CloudForecast } | { ok: false; code: "INVALID_FORECAST" | "TIMEOUT" };
const invalid = { ok: false, code: "INVALID_FORECAST" } as const;
const timeout = { ok: false, code: "TIMEOUT" } as const;

/** Only the local, canonical JSON example format. Never an FMI wire decoder. */
export function readExampleSeries(bytes: Uint8Array, request: ForecastRequest, deadline: number,
  now: () => number = performance.now.bind(performance)): Result {
  const start = now();
  const until = Math.min(start + maxDurationMs, deadline);
  const expired = () => {
    const time = now();
    return !(time >= start && time < until);
  };
  if (!Number.isFinite(deadline) || expired()) return timeout;
  if (!bytes.byteLength || bytes.byteLength > maxBytes) return invalid;
  try {
    const from = Date.parse(canonicalUtc(request.fromUtc));
    const through = Date.parse(canonicalUtc(request.throughUtc));
    const fetchedAtUtc = canonicalUtc(request.fetchedAtUtc);
    if (from % hour || through % hour || through < from || through - from >= maxHours * hour) return invalid;
    const observer = validateObserver(request.site.observer);
    const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const input: unknown = JSON.parse(raw);
    if (expired()) return timeout;
    if (!isRecord(input) || !exactKeys(input, ["source", "placeId", "observer", "issuedAtUtc", "parameter", "unit", "points"])
      || input.source !== "synthetic" || input.parameter !== "TotalCloudCover" || input.unit !== "percent"
      || !isPlaceId(input.placeId) || input.placeId !== request.site.id || !isRecord(input.observer)
      || !exactKeys(input.observer, ["latitudeDeg", "longitudeDeg", "elevationMeters"])
      || input.observer.latitudeDeg !== observer.latitudeDeg || input.observer.longitudeDeg !== observer.longitudeDeg
      || input.observer.elevationMeters !== observer.elevationMeters || typeof input.issuedAtUtc !== "string"
      || !Array.isArray(input.points) || !input.points.length || input.points.length > maxHours) return invalid;
    const issuedAtUtc = canonicalUtc(input.issuedAtUtc);
    if (issuedAtUtc > fetchedAtUtc) return invalid;
    const samples: CloudSample[] = [];
    let previous = -Infinity;
    for (const point of input.points) {
      if (expired()) return timeout;
      if (!isRecord(point) || !exactKeys(point, ["atUtc", "value"]) || typeof point.atUtc !== "string") return invalid;
      const atUtc = canonicalUtc(point.atUtc), time = Date.parse(atUtc);
      if (time % hour || time < from || time > through || time <= previous || atUtc < issuedAtUtc) return invalid;
      const value = point.value;
      if (value !== null && (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100)) return invalid;
      samples.push({ atUtc, cloudPercent: value });
      previous = time;
    }
    // Compare only after bounding the structure. Reject duplicate keys and lossy numeric conversions.
    if (!samples.some(sample => sample.cloudPercent !== null) || JSON.stringify(input) !== raw) return invalid;
    if (expired()) return timeout;
    return { ok: true, forecast: { source: "synthetic", site: { id: input.placeId, observer }, issuedAtUtc, fetchedAtUtc, samples } };
  } catch {
    return invalid;
  }
}
