import { canReplaceForecast, canonicalUtc, cloudAt, type CloudForecast, type ForecastSite,
  type PlacesState, MAX_PLACES, sameForecastSite, validateObserver } from "@tahtiapuri/domain";
import { isPlaceId, type ExampleWeatherView, type WeatherChoice } from "@tahtiapuri/validation/observing";
import { exactKeys, isRecord } from "@tahtiapuri/validation/public";

type Settings = { mode: "manual" | "automatic"; forecasts: readonly CloudForecast[] };
type Storage = {
  load(): Promise<{ state: Settings; token: string | null }>;
  save(state: Settings, token: string | null, canCommit: () => boolean): Promise<void>;
};
type ForecastResult = { ok: true; forecast: CloudForecast } | { ok: false; code: "INVALID_FORECAST" | "TIMEOUT" };
type ExampleSource = (site: ForecastSite, fetchedAtUtc: string) => ForecastResult;
type Action = WeatherChoice["action"] | "read" | "placesChanged";

export const initialSettings = (): Settings => ({ mode: "manual", forecasts: [] });

/** Revalidate the compact, normalized cache independently of the example wire format. */
export function isExampleSettings(value: unknown): value is Settings {
  if (!isRecord(value) || !exactKeys(value, ["mode", "forecasts"])
    || (value.mode !== "manual" && value.mode !== "automatic") || !Array.isArray(value.forecasts)
    || value.forecasts.length > MAX_PLACES) return false;
  const ids = new Set<string>();
  try {
    for (const f of value.forecasts) {
      if (!isRecord(f) || !exactKeys(f, ["source", "site", "issuedAtUtc", "fetchedAtUtc", "samples"])
        || f.source !== "synthetic" || !isRecord(f.site) || !exactKeys(f.site, ["id", "observer"])
        || !isPlaceId(f.site.id) || ids.has(f.site.id) || !isRecord(f.site.observer)
        || typeof f.issuedAtUtc !== "string" || canonicalUtc(f.issuedAtUtc) !== f.issuedAtUtc
        || typeof f.fetchedAtUtc !== "string" || canonicalUtc(f.fetchedAtUtc) !== f.fetchedAtUtc
        || f.issuedAtUtc > f.fetchedAtUtc || !Array.isArray(f.samples) || !f.samples.length || f.samples.length > 48) return false;
      ids.add(f.site.id);
      validateObserver(f.site.observer as ForecastSite["observer"]);
      let first = Infinity, last = -Infinity, known = false;
      for (const point of f.samples) {
        if (!isRecord(point) || !exactKeys(point, ["atUtc", "cloudPercent"]) || typeof point.atUtc !== "string"
          || canonicalUtc(point.atUtc) !== point.atUtc || point.atUtc < f.issuedAtUtc) return false;
        const time = Date.parse(point.atUtc);
        first = Math.min(first, time);
        if (time % 3_600_000 || time <= last || time - first >= 48 * 3_600_000) return false;
        last = time;
        if (point.cloudPercent === null) continue;
        if (typeof point.cloudPercent !== "number" || !(point.cloudPercent >= 0 && point.cloudPercent <= 100)) return false;
        known = true;
      }
      if (!known) return false;
    }
    return true;
  } catch { return false; }
}

/** A new session is created only by the offline test composition. */
export function createExampleWeather(store: Storage, source: ExampleSource, clock: () => { nowUtc: string; atUtc: string }) {
  let first = true;
  return async (places: PlacesState, action: Action, canCommit: () => boolean): Promise<ExampleWeatherView> => {
    const startup = first && action === "read";
    first = false;
    const { state, token } = await store.load();
    const mode = action === "manual" || action === "automatic" ? action : state.mode;
    const { nowUtc, atUtc } = clock();
    const active = places.places.find(p => p.id === places.activePlaceId);
    const forecasts = state.forecasts.filter(f => places.places.some(p => sameForecastSite(f.site, p)));
    let selected = forecasts.find(f => f.site.id === active?.id);
    let status: ExampleWeatherView["status"] = "cached";
    if (active && (action === "refresh" || startup && mode === "automatic") && canCommit()) {
      const site = { id: active.id, observer: { ...active.observer } };
      const result = source(site, nowUtc);
      if (!result.ok) status = result.code === "TIMEOUT" ? "timeout" : "invalid";
      else if (isExampleSettings({ mode, forecasts: [result.forecast] }) && result.forecast.fetchedAtUtc === nowUtc
        && canReplaceForecast(selected ?? null, result.forecast, site) && cloudAt(result.forecast, site, atUtc, nowUtc)?.cloudPercent != null) {
        if (selected) forecasts.splice(forecasts.indexOf(selected), 1);
        selected = result.forecast;
        forecasts.push(selected);
        status = "updated";
      } else status = "invalid";
    }
    if (mode !== state.mode || forecasts.length !== state.forecasts.length || status === "updated") {
      await store.save({ mode, forecasts }, token, canCommit);
    }
    const point = active && selected ? cloudAt(selected, active, atUtc, nowUtc) : null;
    const forecast = selected && point ? { ...point, atUtc, issuedAtUtc: selected.issuedAtUtc, fetchedAtUtc: selected.fetchedAtUtc } : null;
    return { source: "synthetic", mode, status: !forecast && status === "cached" ? "missing" : status, forecast };
  };
}
