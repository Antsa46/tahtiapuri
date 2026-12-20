import { observationContext } from "@tahtiapuri/domain";
import type { AssistantResult, JobView } from "@tahtiapuri/validation/assistant";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEveningSession, type EveningView } from "./evening-session.js";

const input = {
  atUtc: "2024-03-31T12:00:00.000Z", timeZone: "Europe/Helsinki",
  observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 },
};
const map = observationContext(input);
const id = "11111111-1111-1111-1111-111111111111";
const other = "22222222-2222-2222-2222-222222222222";
function job(state: JobView["state"], overrides: Partial<JobView> = {}): AssistantResult {
  return { ok: true, job: { id, state, text: "", info: null, error: null, ...overrides } };
}
function fixture() {
  const attach = createEveningSession();
  const views: EveningView[] = [];
  const bridge = {
    evening: vi.fn(async () => job("queued")),
    get: vi.fn(async () => job("completed", { text: "Koekatsaus" })),
    cancel: vi.fn(async () => job("cancelled", { error: "CANCELLED" })),
  };
  return {
    ...bridge, views,
    mount: (context = map) => attach(context, bridge, view => views.push(view)),
    cancelView: () => {
      const current = views.at(-1);
      if (current?.state !== "pending") throw Error("No pending briefing");
      current.cancel();
    },
  };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
afterEach(() => { vi.useRealTimers(); });

it("starts after the map effect once per window and keeps the local evening separate", async () => {
  const f = fixture();
  f.mount()(); // StrictMode effect replay
  const dispose = f.mount();
  expect(f.evening).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(300);
  expect(f.evening.mock.calls).toEqual([[input]]);
  expect(f.get.mock.calls).toEqual([[id]]);
  expect(f.views.at(-1)).toMatchObject({
    source: map, evening: { localTime: "2024-03-31T21:00:00" }, state: "completed", text: "Koekatsaus",
  });
  dispose();
  f.mount(observationContext({ ...input, timeZone: "UTC" }));
  await vi.advanceTimersByTimeAsync(300);
  expect(f.evening).toHaveBeenCalledTimes(1);
  expect(f.cancel).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(["dispose", "cancel", "timeout"])("cancels a late initial job once after %s", async reason => {
  const f = fixture();
  let resolve!: (value: AssistantResult) => void;
  f.evening.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const dispose = f.mount();
  await vi.advanceTimersByTimeAsync(0);
  if (reason === "dispose") dispose();
  if (reason === "cancel") f.cancelView();
  if (reason === "timeout") await vi.advanceTimersByTimeAsync(180_000);
  resolve(job("loading"));
  await vi.advanceTimersByTimeAsync(300);
  dispose();
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(f.get).not.toHaveBeenCalled();
  if (reason === "dispose") expect(f.views).toHaveLength(1);
  else expect(f.views.at(-1)).toMatchObject({ state: "error", code: reason === "cancel" ? "CANCELLED" : "TIMEOUT" });
  expect(vi.getTimerCount()).toBe(0);
});

it("does not claim a cancellation when the initial reply already completed", async () => {
  const f = fixture();
  let resolve!: (value: AssistantResult) => void;
  f.evening.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const dispose = f.mount();
  await vi.advanceTimersByTimeAsync(0);
  f.cancelView();
  resolve(job("completed", { text: "Myöhäinen vastaus" }));
  await vi.advanceTimersByTimeAsync(0);
  expect(f.views.at(-1)).toMatchObject({ state: "unconfirmed" });
  expect(f.cancel).not.toHaveBeenCalled();
  dispose();
});

it("does not overlap polls or publish a stale reply after a change of map", async () => {
  const f = fixture();
  let resolve!: (value: AssistantResult) => void;
  f.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const dispose = f.mount();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(f.get).toHaveBeenCalledTimes(1);
  dispose();
  f.mount(observationContext({ ...input, atUtc: "2024-03-31T13:00:00.000Z" }));
  resolve(job("completed", { text: "Vanha katsaus" }));
  await vi.advanceTimersByTimeAsync(300);
  expect(f.views).toHaveLength(1);
  expect(f.evening).toHaveBeenCalledTimes(1);
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(vi.getTimerCount()).toBe(0);
});

it("rejects foreign job ids on poll and cancels only the originally returned id", async () => {
  const f = fixture();
  f.get.mockResolvedValueOnce(job("completed", { id: other, text: "Vieraan työn teksti" }));
  f.mount();
  await vi.advanceTimersByTimeAsync(300);
  expect(f.views.at(-1)).toMatchObject({ state: "error", code: "INVALID_INPUT" });
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(vi.getTimerCount()).toBe(0);
});

it("rejects an invalid initial id without polling or cancelling it", async () => {
  const f = fixture();
  f.evening.mockResolvedValueOnce(job("running", { id: "invalid" }));
  f.mount();
  await vi.advanceTimersByTimeAsync(300);
  expect(f.views.at(-1)).toMatchObject({ state: "error" });
  expect(f.get).not.toHaveBeenCalled();
  expect(f.cancel).not.toHaveBeenCalled();
});

it("stops polling and cancels the owned job if the connection fails", async () => {
  const f = fixture();
  f.get.mockRejectedValueOnce(Error("private"));
  f.mount();
  await vi.advanceTimersByTimeAsync(300);
  expect(f.views.at(-1)).toMatchObject({ state: "error", code: "ENGINE_UNAVAILABLE" });
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(vi.getTimerCount()).toBe(0);
});

it("reports an unavailable model without retrying", async () => {
  const show = vi.fn();
  const attach = createEveningSession();
  attach(map, undefined, show);
  await vi.advanceTimersByTimeAsync(300);
  expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ state: "error", code: "ENGINE_UNAVAILABLE" }));
  expect(vi.getTimerCount()).toBe(0);
});

it("bounds a stalled poll and ignores late completion after cancellation", async () => {
  const f = fixture();
  let resolve!: (value: AssistantResult) => void;
  f.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  f.mount();
  await vi.advanceTimersByTimeAsync(180_000);
  resolve(job("completed", { text: "Myöhäinen vastaus" }));
  await vi.advanceTimersByTimeAsync(0);
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(f.views.at(-1)).toMatchObject({ state: "error", code: "TIMEOUT" });
  expect(vi.getTimerCount()).toBe(0);
});

it.each(["wrong id", "failure", "no response"])("does not confirm a cancellation with %s", async cause => {
  const f = fixture();
  if (cause === "wrong id") f.cancel.mockResolvedValueOnce(job("cancelled", { id: other }));
  if (cause === "failure") f.cancel.mockRejectedValueOnce(Error("private"));
  if (cause === "no response") f.cancel.mockReturnValueOnce(new Promise(() => {}));
  f.mount();
  await vi.advanceTimersByTimeAsync(0);
  f.cancelView();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(f.cancel.mock.calls).toEqual([[id]]);
  expect(f.views.at(-1)).toMatchObject({ state: "unconfirmed" });
  expect(vi.getTimerCount()).toBe(0);
});
