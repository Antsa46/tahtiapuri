import { canonicalUtc } from "../sky/time.js";
import type { Observer } from "../sky/types.js";

export type ForecastSite = { id: string; observer: Observer };
export type CloudSample = { atUtc: string; cloudPercent: number | null };
export type CloudForecast = {
  source: "synthetic";
  site: ForecastSite;
  issuedAtUtc: string;
  fetchedAtUtc: string;
  samples: readonly CloudSample[];
};

export function sameForecastSite(a: ForecastSite, b: ForecastSite): boolean {
  return a.id === b.id
    && a.observer.latitudeDeg === b.observer.latitudeDeg
    && a.observer.longitudeDeg === b.observer.longitudeDeg
    && a.observer.elevationMeters === b.observer.elevationMeters;
}

/** Only known samples delimit coverage. Gaps have no inferred value. */
export function cloudAt(forecast: CloudForecast, site: ForecastSite, atUtc: string, nowUtc: string) {
  if (!sameForecastSite(forecast.site, site)) return null;
  const now = canonicalUtc(nowUtc);
  const ageMs = Date.parse(now) - Date.parse(canonicalUtc(forecast.fetchedAtUtc));
  if (ageMs < 0) return null;

  const at = canonicalUtc(atUtc);
  let fromUtc: string | undefined, throughUtc: string | undefined;
  let cloudPercent: number | null = null;
  for (const sample of forecast.samples) {
    if (sample.cloudPercent === null) continue;
    const time = canonicalUtc(sample.atUtc);
    if (!fromUtc || time < fromUtc) fromUtc = time;
    if (!throughUtc || time > throughUtc) throughUtc = time;
    if (time === at) cloudPercent = sample.cloudPercent;
  }
  if (!fromUtc || !throughUtc || at < fromUtc || at > throughUtc) return null;
  return { cloudPercent, ageMs, fromUtc, throughUtc, expired: now > throughUtc };
}

export function canReplaceForecast(previous: CloudForecast | null, incoming: CloudForecast, active: ForecastSite): boolean {
  if (!sameForecastSite(incoming.site, active)) return false;
  if (!previous || !sameForecastSite(previous.site, active)) return true;
  return canonicalUtc(incoming.issuedAtUtc) >= canonicalUtc(previous.issuedAtUtc)
    && canonicalUtc(incoming.fetchedAtUtc) > canonicalUtc(previous.fetchedAtUtc);
}
