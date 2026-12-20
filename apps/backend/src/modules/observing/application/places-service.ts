import { randomUUID } from "node:crypto";
import { canonicalPlaceDraft, MAX_PLACES, type Place, type PlacesState } from "@tahtiapuri/domain";
import { isObservingInput, type ObservingOperation, type ObservingResult, type PlaceSave, type PlaceChoice, type WeatherChoice, type ExampleWeatherView } from "@tahtiapuri/validation/observing";
import { PlacesStorageError, type PlacesRepository } from "../ports/places-repository.js";
type WeatherAction = WeatherChoice["action"] | "read" | "placesChanged";
type ExampleWeather = (state: PlacesState, action: WeatherAction, canCommit: () => boolean) => Promise<ExampleWeatherView>;
export class PlacesService {
  private closing = false;
  private pending: Promise<ObservingResult> | null = null;
  constructor(private readonly repository: PlacesRepository, private readonly now: () => number = Date.now,
    private readonly exampleWeather?: ExampleWeather) {}
  execute(operation: ObservingOperation, input: unknown, expiresAtUnixMs: number): Promise<ObservingResult> {
    if (!isObservingInput(operation, input)) return Promise.resolve({ ok: false, code: "INVALID_INPUT" });
    if (operation === "observing.weather" && !this.exampleWeather) return Promise.resolve({ ok: false, code: "UNAVAILABLE" });
    if (this.closing || this.now() >= expiresAtUnixMs) return Promise.resolve({ ok: false, code: "UNAVAILABLE" });
    if (this.pending) return Promise.resolve({ ok: false, code: "BUSY" });
    const task = this.run(operation, input, expiresAtUnixMs);
    this.pending = task;
    void task.finally(() => { if (this.pending === task) this.pending = null; });
    return task;
  }
  private async run(operation: ObservingOperation, input: unknown, deadline: number): Promise<ObservingResult> {
    try {
      const loaded = await this.repository.load(), previous = loaded.state;
      const canCommit = () => !this.closing && this.now() < deadline;
      const result = async (state: PlacesState, action: WeatherAction): Promise<ObservingResult> => {
        if (!this.exampleWeather) return { ok: true, state };
        try { return { ok: true, state, weather: await this.exampleWeather(state, action, canCommit) }; }
        catch { return { ok: true, state, weather: { source: "synthetic", mode: "unknown", status: "unavailable", forecast: null } }; }
      };
      if (operation === "observing.read") return result(previous, "read");
      const request = input as PlaceSave | PlaceChoice;
      if (request.expectedRevision !== previous.revision) return { ok: false, code: "CONFLICT" };
      if (operation === "observing.weather") return result(previous, (input as WeatherChoice).action);
      if (previous.revision >= 2_147_483_646) return { ok: false, code: "LIMIT_REACHED" };
      let state: PlacesState;
      if (operation === "observing.save") {
        const save = input as PlaceSave, draft = canonicalPlaceDraft(save.place);
        if (save.id !== null && !previous.places.some(p => p.id === save.id)) return { ok: false, code: "INVALID_INPUT" };
        if (save.id === null && previous.places.length >= MAX_PLACES) return { ok: false, code: "LIMIT_REACHED" };
        if (previous.places.some(p => p.id !== save.id && p.name.toLocaleLowerCase("fi") === draft.name.toLocaleLowerCase("fi"))) return { ok: false, code: "DUPLICATE_NAME" };
        const place: Place = { id: save.id ?? "site-" + randomUUID(), ...draft };
        state = { revision: previous.revision + 1, places: save.id ? previous.places.map(p => p.id === place.id ? place : p) : [...previous.places, place], activePlaceId: place.id };
      } else {
        const choice = input as PlaceChoice;
        if (!previous.places.some(p => p.id === choice.id)) return { ok: false, code: "INVALID_INPUT" };
        state = operation === "observing.activate" ? { ...previous, revision: previous.revision + 1, activePlaceId: choice.id }
          : { revision: previous.revision + 1, places: previous.places.filter(p => p.id !== choice.id), activePlaceId: previous.activePlaceId === choice.id ? null : previous.activePlaceId };
      }
      await this.repository.save(state, loaded.token, canCommit);
      return result(state, "placesChanged");
    } catch (error) { return { ok: false, code: error instanceof PlacesStorageError ? error.code : operation === "observing.read" ? "READ_FAILED" : "SAVE_FAILED" }; }
  }
  async close(): Promise<void> { this.closing = true; await this.pending; }
}
