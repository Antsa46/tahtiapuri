import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { admitPackagedDesktop, type PackagedDesktopPeer } from "./packaged-desktop-admission.js";

const nonce = "a".repeat(32);
const message = (type: string, value = nonce) => ({ type, protocol: 1, nonce: value });
class Peer extends EventEmitter implements PackagedDesktopPeer {
  connected = true;
  writes: { value: unknown; callback: (error?: unknown) => void }[] = [];
  send(value: unknown, callback: (error?: unknown) => void) { this.writes.push({ value, callback }); return true; }
  disconnect() { this.connected = false; this.emit("disconnect"); }
}
const handles: ReturnType<typeof admitPackagedDesktop>[] = [];
function setup(peer = new Peer(), deadline = 6000, now = () => Date.now()) {
  const admitted = vi.fn(), failed = vi.fn(), peerLost = vi.fn();
  const handle = admitPackagedDesktop(peer, { deadline, now, admitted, failed, peerLost });
  handles.push(handle);
  return { peer, admitted, failed, peerLost, handle };
}
function reply(f: ReturnType<typeof setup>) {
  f.peer.emit("message", message("challenge"));
  expect(f.peer.writes[0]!.value).toEqual(message("reply"));
  f.peer.writes[0]!.callback();
}
function approve(f: ReturnType<typeof setup>) {
  reply(f); f.peer.emit("message", message("approve"));
  expect(f.peer.writes[1]!.value).toEqual(message("approved"));
  f.peer.writes[1]!.callback();
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(() => { for (const handle of handles.splice(0)) handle.dispose(); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });

it("admits once after both completed sends and retains original peer liveness", () => {
  const f = setup(); approve(f);
  expect(f.admitted).toHaveBeenCalledOnce(); expect(f.failed).not.toHaveBeenCalled();
  expect(f.peer.listenerCount("disconnect")).toBe(1);
  vi.advanceTimersByTime(10000);
  expect(f.peerLost).not.toHaveBeenCalled();
  f.peer.disconnect();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("peer-closed");
  f.peer.emit("message", message("challenge"));
  expect(f.admitted).toHaveBeenCalledOnce();
  f.handle.dispose(); expect(f.peer.eventNames()).toEqual([]);
});
it("waits when approval arrives before the reply send callback", () => {
  const f = setup(); f.peer.emit("message", message("challenge"));
  f.peer.emit("message", message("approve"));
  expect(f.peer.writes).toHaveLength(1); expect(f.admitted).not.toHaveBeenCalled();
  f.peer.writes[0]!.callback(); expect(f.peer.writes).toHaveLength(2);
  expect(f.admitted).not.toHaveBeenCalled(); f.peer.writes[1]!.callback();
  expect(f.admitted).toHaveBeenCalledOnce();
});
it("does not grant through a synchronous callback followed by a throwing send", () => {
  const peer = new Peer(), f = setup(peer);
  peer.send = (_value, callback) => { callback(); throw new Error("dispatch failed after callback"); };
  peer.emit("message", message("challenge"));
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("send-failed"); expect(f.admitted).not.toHaveBeenCalled();
});
it("handles synchronous send completion without granting until approve", () => {
  const peer = new Peer(), f = setup(peer);
  peer.send = (value, callback) => { peer.writes.push({ value, callback }); callback(); return true; };
  peer.emit("message", message("challenge")); expect(f.admitted).not.toHaveBeenCalled();
  peer.emit("message", message("approve")); expect(f.admitted).toHaveBeenCalledOnce();
  peer.writes[1]!.callback(); expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("protocol");
});
it("does not grant when the acknowledgement send throws after its callback", () => {
  const f = setup(); reply(f);
  f.peer.send = (_value, callback) => { callback(); throw new Error("ack failed after callback"); };
  f.peer.emit("message", message("approve"));
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("send-failed"); expect(f.admitted).not.toHaveBeenCalled();
});
it("routes a startup callback failure to owned shutdown and never grants twice", () => {
  const f = setup(); f.admitted.mockImplementation(() => { throw new Error("startup"); });
  approve(f);
  expect(f.admitted).toHaveBeenCalledOnce(); expect(f.failed).not.toHaveBeenCalled();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("startup-failed");
  f.peer.disconnect(); expect(f.peerLost).toHaveBeenCalledOnce();
});
it.each(["before-challenge", "reply-pending", "before-approve", "ack-pending"])("rejects pre-admission disconnect: %s", stage => {
  const f = setup();
  if (stage !== "before-challenge") f.peer.emit("message", message("challenge"));
  if (stage === "before-approve" || stage === "ack-pending") f.peer.writes[0]!.callback();
  if (stage === "ack-pending") f.peer.emit("message", message("approve"));
  f.peer.disconnect(); for (const write of f.peer.writes) write.callback();
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("peer-closed");
  expect(f.admitted).not.toHaveBeenCalled(); expect(f.peerLost).not.toHaveBeenCalled();
});
it.each([
  { ...message("challenge"), extra: 1 }, { ...message("challenge"), protocol: "1" },
  message("challenge", "A".repeat(32)), message("challenge", "a".repeat(33)), message("reply"),
  Object.create(message("challenge")), Object.assign(Object.create({ foreign: true }), message("challenge")),
  [message("challenge")], null,
])("rejects non-exact frames", value => {
  const f = setup(); f.peer.emit("message", value);
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("protocol"); expect(f.peer.writes).toHaveLength(0);
});
it("rejects getters without invoking them and rejects symbol fields", () => {
  const getter = vi.fn(() => "challenge"), value = { protocol: 1, nonce };
  Object.defineProperty(value, "type", { get: getter, enumerable: true });
  const f = setup(); f.peer.emit("message", value);
  expect(getter).not.toHaveBeenCalled(); expect(f.failed).toHaveBeenCalledWith("protocol");
  const other = setup(); other.peer.emit("message", { ...message("challenge"), [Symbol("extra")]: true });
  expect(other.failed).toHaveBeenCalledWith("protocol");
});
it.each([{}, false, 0, "handle"])("rejects any supplied IPC handle", handle => {
  const f = setup(); f.peer.emit("message", message("challenge"), handle);
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("protocol"); expect(f.peer.writes).toHaveLength(0);
});
it("rejects premature approval, repeated challenge, foreign nonce and repeated approval", () => {
  const first = setup(); first.peer.emit("message", message("approve"));
  expect(first.failed).toHaveBeenCalledWith("protocol");
  const second = setup(); reply(second); second.peer.emit("message", message("challenge"));
  expect(second.failed).toHaveBeenCalledWith("protocol");
  const third = setup(); reply(third); third.peer.emit("message", message("approve", "b".repeat(32)));
  expect(third.failed).toHaveBeenCalledWith("protocol");
  const fourth = setup(); reply(fourth); fourth.peer.emit("message", message("approve"));
  fourth.peer.emit("message", message("approve")); fourth.peer.writes[1]!.callback();
  expect(fourth.failed).toHaveBeenCalledWith("protocol"); expect(fourth.admitted).not.toHaveBeenCalled();
});
it("expires pending sends and ignores their late success", () => {
  const f = setup(); reply(f); f.peer.emit("message", message("approve"));
  vi.advanceTimersByTime(6000); f.peer.writes[1]!.callback();
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("deadline"); expect(f.admitted).not.toHaveBeenCalled();
});
it("checks the clock at acknowledgement even before the timer callback", () => {
  let now = 0; const f = setup(new Peer(), 6000, () => now);
  reply(f); f.peer.emit("message", message("approve")); now = 6000; f.peer.writes[1]!.callback();
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("deadline"); expect(f.admitted).not.toHaveBeenCalled();
});
it("rejects clock regression and unavailable or overlong admission", () => {
  let now = 1; const f = setup(new Peer(), 6000, () => now); now = 0;
  f.peer.emit("message", message("challenge")); expect(f.failed).toHaveBeenCalledWith("clock");
  const peer = new Peer(); peer.connected = false;
  expect(setup(peer).failed).toHaveBeenCalledWith("ipc-unavailable");
  expect(setup(new Peer(), 6001).failed).toHaveBeenCalledWith("deadline");
});
it("routes send errors and peer errors without granting", () => {
  const f = setup(); f.peer.emit("message", message("challenge")); f.peer.writes[0]!.callback(new Error("write"));
  f.peer.emit("error", new Error("late")); expect(f.failed).toHaveBeenCalledExactlyOnceWith("send-failed");
  const other = setup(); other.peer.emit("error", new Error("ipc"));
  expect(other.failed).toHaveBeenCalledExactlyOnceWith("ipc-error");
});
it("cancels pending admission before a delayed approval acknowledgement can start Main", () => {
  const f = setup();
  reply(f);
  f.peer.emit("message", message("approve"));
  f.peer.emit("message", message("cancel"));
  f.peer.writes[1]!.callback();
  f.peer.disconnect();
  expect(f.failed).toHaveBeenCalledExactlyOnceWith("cancelled");
  expect(f.admitted).not.toHaveBeenCalled();
  expect(f.peerLost).not.toHaveBeenCalled();
});
it("cancels an already-owning Main exactly once over its original peer", () => {
  const f = setup();
  approve(f);
  f.peer.emit("message", message("cancel"));
  f.peer.emit("message", message("cancel"));
  f.peer.disconnect();
  expect(f.admitted).toHaveBeenCalledOnce();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("cancelled");
  expect(f.failed).not.toHaveBeenCalled();
  expect(f.handle.ready()).toBe(false);
});
it("requires the challenged session and no handle for wire cancellation", () => {
  const first = setup();
  first.peer.emit("message", message("cancel"));
  expect(first.failed).toHaveBeenCalledExactlyOnceWith("protocol");
  const second = setup();
  reply(second);
  second.peer.emit("message", message("cancel", "b".repeat(32)));
  expect(second.failed).toHaveBeenCalledExactlyOnceWith("protocol");
  const third = setup();
  reply(third);
  third.peer.emit("message", message("cancel"), {});
  expect(third.failed).toHaveBeenCalledExactlyOnceWith("protocol");
});
it("revokes on cancellation and removes all listeners only during explicit teardown", () => {
  const f = setup(); approve(f); f.handle.cancel();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("cancelled");
  f.handle.dispose(); f.handle.dispose(); expect(f.peer.eventNames()).toEqual([]);
  expect(f.handle.status()).toEqual({ admitted: true, failure: "cancelled", disposed: true });
});
it("silently disposes during normal owner teardown without a synthetic peer loss", () => {
  const f = setup(); approve(f); f.handle.dispose();
  expect(f.failed).not.toHaveBeenCalled(); expect(f.peerLost).not.toHaveBeenCalled();
  expect(f.handle.status()).toEqual({ admitted: true, failure: null, disposed: true });
  expect(f.peer.eventNames()).toEqual([]);
});


it("sends a single nonce-bound readiness frame only after admission", () => {
  const f = setup();
  expect(f.handle.ready()).toBe(false);
  approve(f);
  expect(f.handle.ready()).toBe(true);
  expect(f.handle.ready()).toBe(false);
  expect(f.peer.writes.map(write => write.value)).toEqual([message("reply"), message("approved"), message("ready")]);
  f.peer.writes[2]!.callback();
  expect(f.peerLost).not.toHaveBeenCalled();
});

it("routes a late readiness write error to the admitted owner's shutdown", () => {
  const f = setup();
  approve(f);
  expect(f.handle.ready()).toBe(true);
  f.peer.writes[2]!.callback(new Error("Synthetic ready send error"));
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("send-failed");
  expect(f.failed).not.toHaveBeenCalled();
});

it("requires both the nonce-bound observation and successful original write", async () => {
  const f = setup();
  expect(await f.handle.requestWeather()).toBe(false);
  approve(f);
  expect(await f.handle.requestWeather()).toBe(false);
  expect(f.handle.ready()).toBe(true);
  f.peer.writes[2]!.callback();
  const result = f.handle.requestWeather();
  expect(f.peer.writes[3]!.value).toEqual(message("request-weather"));
  expect(await f.handle.requestWeather()).toBe(false);
  f.peer.emit("message", message("weather-observed"));
  let settled = false;
  void result.then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);
  f.peer.writes[3]!.callback();
  expect(f.peer.writes[4]!.value).toEqual(message("confirm-weather"));
  expect(settled).toBe(false);
  f.peer.writes[4]!.callback();
  expect(await result).toBe(true);
  f.peer.emit("message", message("weather-observed"));
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("protocol");
});

it.each(["disconnect", "dispose", "deadline", "wrong-nonce", "write-failed", "handle"])(
  "terminates the pending weather observation on %s", async mode => {
    const f = setup(); approve(f); f.handle.ready();
    const result = f.handle.requestWeather();
    if (mode === "disconnect") f.peer.disconnect();
    if (mode === "dispose") f.handle.dispose();
    if (mode === "deadline") vi.advanceTimersByTime(6000);
    if (mode === "wrong-nonce") f.peer.emit("message", message("weather-observed", "0".repeat(32)));
    if (mode === "write-failed") f.peer.writes[3]!.callback(new Error("synthetic failure"));
    if (mode === "handle") f.peer.emit("message", message("weather-observed"), {});
    expect(await result).toBe(false);
    expect(await f.handle.requestWeather()).toBe(false);
  });

it("rejects a failed confirmation write after receiving the original observation", async () => {
  const f = setup(); approve(f); f.handle.ready();
  const result = f.handle.requestWeather();
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  f.peer.writes[4]!.callback(new Error("closed"));
  expect(await result).toBe(false);
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("send-failed");
});

it("expires an observed request while its confirmation write is outstanding", async () => {
  let clock = 0;
  const f = setup(new Peer(), 6_000, () => clock);
  approve(f); f.handle.ready();
  const result = f.handle.requestWeather();
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  clock = 6_000;
  f.peer.writes[4]!.callback();
  expect(await result).toBe(false);
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("deadline");
});

it("keeps a forecast pending through consent and delivers the original offline result once", async () => {
  const f = setup(); approve(f); f.handle.ready();
  const result = f.handle.requestForecast();
  expect(f.peer.writes[3]!.value).toEqual(message("request-forecast"));
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  expect(f.peer.writes[4]!.value).toEqual(message("confirm-weather"));
  // The result can arrive before the local confirm send callback.
  f.peer.emit("message", message("weather-unavailable"));
  expect(f.peer.writes).toHaveLength(5);
  f.peer.writes[4]!.callback();
  expect(f.peer.writes[5]!.value).toEqual(message("forecast-received"));
  f.peer.writes[5]!.callback();
  expect(await result).toBe("unavailable");
  expect(await f.handle.requestForecast()).toBeUndefined();
  expect(f.peerLost).not.toHaveBeenCalled();
  f.peer.emit("message", message("weather-unavailable"));
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("protocol");
});

it.each(["early", "wrong-nonce", "closed", "deadline", "send-error"])(
  "does not report delivered weather after %s", async stage => {
    const f = setup(); approve(f); f.handle.ready();
    const result = f.handle.requestForecast();
    f.peer.writes[3]!.callback();
    if (stage !== "early") {
      f.peer.emit("message", message("weather-observed"));
      f.peer.writes[4]!.callback();
    }
    if (stage === "closed") f.peer.disconnect();
    else if (stage === "deadline") vi.advanceTimersByTime(6000);
    else {
      f.peer.emit("message", message("weather-unavailable", stage === "wrong-nonce" ? "b".repeat(32) : nonce));
      if (stage === "send-error") f.peer.writes[5]!.callback(new Error("closed"));
    }
    expect(await result).toBeUndefined();
    expect(f.peerLost).toHaveBeenCalledOnce();
  });

const windowFields = { issuedAtUnixMs: 1, expiresAtUnixMs: 2501 };
it("delivers bounded verified metadata from the original IPC session", async () => {
  const f = setup(); approve(f); f.handle.ready();
  const result = f.handle.requestForecast();
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  const sha256 = "0123456789abcdef".repeat(4);
  vi.setSystemTime(2500);
  f.peer.emit("message", { ...message("weather-verified"), bytes: 8192, sha256, ...windowFields });
  f.peer.writes[4]!.callback();
  expect(f.peer.writes[5]!.value).toEqual(message("forecast-received"));
  f.peer.writes[5]!.callback();
  const receipt = await result;
  expect(receipt).toEqual({bytes: 8192, sha256});
  expect(Object.isFrozen(receipt)).toBe(true);
});

it.each(["before", "after"])("discards a verified forecast on peer cancellation %s the forecast-received callback", async stage => {
  const f = setup(); approve(f); f.handle.ready();
  const result = f.handle.requestForecast();
  const settled = vi.fn();
  void result.then(settled);
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  f.peer.writes[4]!.callback();
  vi.setSystemTime(100);
  f.peer.emit("message", { ...message("weather-verified"), ...windowFields, bytes: 5, sha256: "c".repeat(64) });
  const delivery = f.peer.writes[5]!;
  expect(delivery.value).toEqual(message("forecast-received"));
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).not.toHaveBeenCalled();
  expect(f.peerLost).not.toHaveBeenCalled();

  // Keep both events in the same turn, before requestForecast resumes.
  if (stage === "after") delivery.callback();
  f.peer.emit("message", message("cancel"));
  if (stage === "before") delivery.callback();
  expect(await result).toBeUndefined();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("cancelled");
  expect(f.peer.writes).toHaveLength(6);
});

it.each(["receive", "confirm", "ack", "return", "wall", "monotonic"])("discards a delayed receipt at %s", async stage => {
  let tick = 0;
  const f = setup(new Peer(),6000,() => tick); approve(f); f.handle.ready();
  const result = f.handle.requestForecast();
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  vi.setSystemTime(stage === "receive" ? 2501 : 2499);
  f.peer.emit("message", { ...message("weather-verified"), ...windowFields, bytes: 5, sha256: "c".repeat(64) });
  if (stage === "confirm") vi.setSystemTime(2501);
  if (stage === "wall") vi.setSystemTime(2498);
  if (stage === "monotonic") tick = 2;
  f.peer.writes[4]!.callback();
  if (stage === "ack" || stage === "return") {
    if (stage === "ack") vi.setSystemTime(2501);
    f.peer.writes[5]!.callback();
    if (stage === "return") vi.setSystemTime(2501);
  } else expect(f.peer.writes).toHaveLength(5);
  expect(await result).toBeUndefined();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("deadline");
});

it.each([{bytes: 0}, {bytes: 8193}, {bytes: 1.5}, {sha256: "f".repeat(63)},
  {issuedAtUnixMs: undefined}, {expiresAtUnixMs: "5"}, {issuedAtUnixMs: 0}, {expiresAtUnixMs: 1},
  {expiresAtUnixMs: 2502}, {expiresAtUnixMs: 4.5}, {issuedAtUnixMs: 1.5}, {expiresAtUnixMs: Infinity},
  {nonce: "b".repeat(32)}, {extra: true}])("rejects malformed or unrelated receipt %j", async fields => {
  const f = setup(); approve(f); f.handle.ready();
  const result = f.handle.requestForecast();
  f.peer.writes[3]!.callback();
  f.peer.emit("message", message("weather-observed"));
  f.peer.writes[4]!.callback();
  f.peer.emit("message", { ...message("weather-verified"), ...windowFields, bytes: 1, sha256: "f".repeat(64), ...fields });
  expect(await result).toBeUndefined();
  expect(f.peerLost).toHaveBeenCalledExactlyOnceWith("protocol");
});
