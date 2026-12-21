import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { access, writeFile } from "node:fs/promises";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const load = (path: string) => import(pathToFileURL(resolve(root, path)).href);
export async function observingFixture(mode: "save-fail" | "sky-hold" | "example-weather" | "expired-weather") {
  const [{ createBackend }, { PlacesService }, { JsonPlacesRepository }, { createSky }, { SkyQueries }] = await Promise.all([
    load("apps/backend/dist/composition/create-backend.js"), load("apps/backend/dist/modules/observing/application/places-service.js"),
    load("apps/backend/dist/modules/observing/adapters/json-places-repository.js"), load("apps/backend/dist/composition/create-sky.js"), load("apps/backend/dist/modules/sky/application/sky-queries.js"),
  ]);
  const port = (process as NodeJS.Process & { parentPort: { postMessage(m: unknown): void; on(event: "message", listener: (e: { data: unknown }) => void): void } }).parentPort;
  class HeldSky extends SkyQueries {
    constructor(service: unknown) { super(service); }
    private held = false;
    private selectionFailed = false;
    async select(input: unknown) {
      const request = input as { followUp?: string; observation?: { atUtc?: string } };
      if (mode === "sky-hold" && request.followUp && !this.held) {
        this.held = true;
        const answer = await super.select(input);
        if (!answer.ok || answer.selection.object.id !== "Jupiter" || answer.selection.context.atUtc !== "2024-03-31T02:30:00.000Z") {
          throw new Error("Missing synthetic follow-up result");
        }
        await writeFile("follow-up-held", "synthetic");
        const deadline = Date.now() + 3000;
        while (Date.now() < deadline) {
          if (await access("release-follow-up").then(() => true, () => false)) {
            await writeFile("follow-up-returned", "Jupiter +2h");
            return answer;
          }
          await new Promise<void>(resolve => setTimeout(resolve, 10));
        }
        throw new Error("Synthetic follow-up timed out");
      }
      if (mode === "sky-hold" && !request.followUp && !this.selectionFailed
          && request.observation?.atUtc === "2024-03-31T02:30:00.000Z") {
        this.selectionFailed = true;
        return { ok: false, code: "UNAVAILABLE" };
      }
      return super.select(input);
    }
    async snapshot(input: unknown) {
      const result = await super.snapshot(input);
      if (mode === "sky-hold" && (input as { atUtc?: string })?.atUtc === "2024-03-31T01:30:00.000Z") {
        await writeFile("sky-held", "synthetic");
        const limit = Date.now() + 2000;
        for (;;) {
          try { await access("release-sky"); break; } catch { if (Date.now() >= limit) throw new Error("Synthetic barrier timed out"); }
          await new Promise<void>(resolve => setTimeout(resolve, 10));
        }
      }
      return result;
    }
  }
  const repository = mode === "save-fail" ? new JsonPlacesRepository(process.cwd(), async () => { throw new Error("synthetic rename failure"); }) : new JsonPlacesRepository(process.cwd());
  const example = mode === "example-weather" || mode === "expired-weather" ? await exampleWeather(mode === "expired-weather") : undefined;
  const endpoint = createBackend({ observing: new PlacesService(repository, Date.now, example), sky: new HeldSky(createSky(resolve(root, "resources/catalogs"))), send: (m: unknown) => port.postMessage(m), stop: () => process.exit(0), now: () => Date.now() });
  port.on("message", event => { endpoint.receive(event.data); });
}

async function exampleWeather(expired: boolean) {
  const { ObservingDocument } = await load("apps/backend/dist/modules/observing/adapters/json-places-repository.js");
  const { initialSettings, isExampleSettings, createExampleWeather } = await load("apps/backend/dist/modules/weather/application/example-weather.js");
  const { readExampleSeries } = await load("apps/backend/dist/modules/weather/adapters/example-cloud-series.js");
  const store = new ObservingDocument(process.cwd(), "example-weather", initialSettings, isExampleSettings);
  const atUtc = "2024-03-31T18:00:00.000Z";
  const throughUtc = "2024-03-31T19:00:00.000Z";
  const saved = await store.load().catch(() => null);
  const last = saved?.state.forecasts.map((item: { fetchedAtUtc: string }) => Date.parse(item.fetchedAtUtc)) ?? [];
  let time = Math.max(Date.UTC(2024, 2, 31, 17), ...last);
  const clock = () => ({ atUtc, nowUtc: expired ? "2024-03-31T21:00:00.000Z"
    : new Date(time += 60_000).toISOString() });
  return createExampleWeather(store, (site: { id: string; observer: { latitudeDeg: number } }, fetchedAtUtc: string) => {
    const bytes = Buffer.from(JSON.stringify({
      source: "synthetic", placeId: site.id, observer: site.observer, issuedAtUtc: "2024-03-31T16:00:00Z",
      parameter: "TotalCloudCover", unit: "percent",
      points: [{ atUtc, value: site.observer.latitudeDeg === 60 ? 0 : 80 }, { atUtc: throughUtc, value: 30 }],
    }));
    return readExampleSeries(bytes, { site, fromUtc: atUtc, throughUtc, fetchedAtUtc }, expired ? 0 : performance.now() + 50);
  }, clock);
}
