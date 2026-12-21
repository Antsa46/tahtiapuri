import { canonicalUtc, type ObservationRequest } from "@tahtiapuri/domain";
import { isObservationRequest, isSkySelectionRequest, type SkyResult, type SkySelectionResult } from "@tahtiapuri/validation/sky";
import type { SkyService } from "./sky-service.js";
/** One catalogue, one cached observation; no persisted observer or user history. */
export class SkyQueries {
  private readonly ready: Promise<SkyService | null>;
  private cached: { result: Extract<SkyResult, { ok: true }>; service: SkyService; selectedId?: string } | undefined;
  constructor(service: Promise<SkyService>) { this.ready = service.catch(() => null); }
  private matches(request: ObservationRequest): boolean {
    const previous = this.cached?.result.snapshot.context;
    return !!previous && canonicalUtc(request.atUtc) === previous.atUtc && request.timeZone === previous.timeZone
      && request.observer.latitudeDeg === previous.observer.latitudeDeg
      && request.observer.longitudeDeg === previous.observer.longitudeDeg
      && request.observer.elevationMeters === previous.observer.elevationMeters;
  }
  evening(request: ObservationRequest): string | null {
    try {
      if (!this.cached || !isObservationRequest(request) || !this.matches(request)) return null;
      return this.cached.service.evening(this.cached.result.snapshot);
    } catch { return null; }
  }
  snapshot(input: unknown): Promise<SkyResult> {
    return this.query(input, true);
  }
  private async query(input: unknown, updateMap: boolean): Promise<SkyResult> {
    if (!isObservationRequest(input)) return { ok: false, code: "INVALID_INPUT" };
    const service = await this.ready;
    if (!service) return { ok: false, code: "CATALOG_UNAVAILABLE" };
    try {
      const result = this.cached && this.matches(input)
        ? this.cached.result
        : { ok: true as const, snapshot: service.calculate(input) };
      if (updateMap) this.cached = { result, service };
      return result;
    } catch { return { ok: false, code: "UNAVAILABLE" }; }
  }
  async select(input: unknown): Promise<SkySelectionResult> {
    if (!isSkySelectionRequest(input)) return { ok: false, code: "INVALID_INPUT" };
    let observation = input.observation;
    if (input.followUp === "two-hours-later") {
      if (this.cached?.selectedId !== input.objectId || !this.matches(observation)) return { ok: false, code: "INVALID_INPUT" };
      const { atUtc, timeZone, observer } = this.cached.result.snapshot.context;
      observation = { atUtc: new Date(Date.parse(atUtc) + 2 * 3600000).toISOString(), timeZone, observer };
    }
    const result = await this.query(observation, false);
    if (!result.ok) return result;
    const object = result.snapshot.objects.find(o => o.id === input.objectId);
    if (!object) return { ok: false, code: "INVALID_INPUT" };
    if (!input.followUp && this.cached?.result === result) this.cached.selectedId = object.id;
    return { ok: true, selection: { context: result.snapshot.context, object, sources: result.snapshot.sources } };
  }
}
