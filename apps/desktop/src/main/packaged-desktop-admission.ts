// Fixed pre-start reasons carried by the owned Electron process exit tuple.
export const PACKAGED_ELECTRON_STARTUP_EXIT = {
  originalIpc: 64,
  environment: 65,
  directory: 66,
  approval: 67,
  composition: 68,
  admission: 69,
} as const;

type Event = "message" | "disconnect" | "error";
type Listener = (...args: unknown[]) => void;
type Frame = Readonly<{ type: "reply" | "approved" | "ready" | "request-weather" | "request-forecast" | "confirm-weather" | "forecast-received"; protocol: 1; nonce: string }>;
export interface PackagedDesktopPeer {
  readonly connected: boolean;
  on(event: Event, listener: Listener): unknown;
  removeListener(event: Event, listener: Listener): unknown;
  send(frame: Frame, callback: (error?: unknown) => void): unknown;
}
export type PackagedDesktopAdmissionFailure = "ipc-unavailable" | "protocol" | "peer-closed" | "ipc-error"
  | "send-failed" | "deadline" | "clock" | "startup-failed" | "cancelled";
export interface PackagedDesktopAdmissionOptions {
  /** Absolute monotonic deadline, at most six seconds from admission entry. */
  deadline: number;
  now?: () => number;
  admitted(): void;
  failed(reason: PackagedDesktopAdmissionFailure): void;
  peerLost(reason: PackagedDesktopAdmissionFailure): void;
}
type Write = { returned: boolean; called: boolean; ok: boolean };

type ForecastReceipt = Readonly<{ bytes: number; sha256: string }>;
type ReceiptWindow = Readonly<{ issuedAtUnixMs: number; expiresAtUnixMs: number }>;
function frame(value: unknown): { type: "challenge" | "approve" | "cancel" | "weather-observed" | "weather-unavailable" | "weather-verified"; nonce: string; receipt?: ForecastReceipt; window?: ReceiptWindow } | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== 3 && keys.length !== 7) return;
  if (!["type", "protocol", "nonce"].every(key => keys.includes(key))) return;
  const fields = Object.getOwnPropertyDescriptors(value);
  if (!["type", "protocol", "nonce"].every(key => Object.hasOwn(fields[key]!, "value"))) return;
  const type: unknown = fields.type!.value, protocol: unknown = fields.protocol!.value, nonce: unknown = fields.nonce!.value;
  if (protocol !== 1 || typeof nonce !== "string" || nonce.length !== 32 || !/^[a-f0-9]{32}$/.test(nonce)) return;
  if (type === "weather-verified") {
    if (keys.length !== 7 || !["bytes", "sha256", "issuedAtUnixMs", "expiresAtUnixMs"]
      .every(key => keys.includes(key) && Object.hasOwn(fields[key]!, "value"))) return;
    const bytes: unknown = fields.bytes!.value, sha256: unknown = fields.sha256!.value;
    const issuedAtUnixMs: unknown = fields.issuedAtUnixMs!.value, expiresAtUnixMs: unknown = fields.expiresAtUnixMs!.value;
    if (typeof issuedAtUnixMs !== "number" || !Number.isSafeInteger(issuedAtUnixMs) || issuedAtUnixMs < 1 ||
        typeof expiresAtUnixMs !== "number" || !Number.isSafeInteger(expiresAtUnixMs) ||
        expiresAtUnixMs <= issuedAtUnixMs || expiresAtUnixMs - issuedAtUnixMs > 2500) return;
    if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 8192 ||
        typeof sha256 !== "string" || sha256.length !== 64 || !/^[a-f0-9]{64}$/.test(sha256)) return;
    return { type, nonce, receipt: Object.freeze({ bytes, sha256 }), window: { issuedAtUnixMs, expiresAtUnixMs } };
  }
  if (keys.length !== 3 || (type !== "challenge" && type !== "approve" && type !== "cancel" && type !== "weather-observed" && type !== "weather-unavailable")) return;
  return { type, nonce };
}

/** Closed Main-side protocol only, not package authentication or an OS ownership
 * proof. The caller supplies one original inherited IPC peer and trusted startup
 * callbacks. No path, runtime approval, process launch or handle transfer exists
 * on this wire. Call dispose only during owner teardown; it silently detaches.
 * Use cancel to notify the owner that admission must be revoked.
 * Failure listeners remain attached until dispose so late IPC errors are handled. */
export function admitPackagedDesktop(peer: PackagedDesktopPeer, options: PackagedDesktopAdmissionOptions) {
  const { deadline, admitted: notifyAdmitted, failed: notifyFailed, peerLost: notifyLost } = options;
  const now = options.now ?? (() => performance.now());
  let last = Number.NEGATIVE_INFINITY, nonce: string | undefined;
  let approve = false, admitted = false, ready = false, disposed = false, installed = false, advancing = false;
  let weatherWrite: Write | undefined, weatherConfirm: Write | undefined, weatherObserved = false;
  let forecast = false;
  let outcome: ForecastReceipt | "unavailable" | undefined;
  let receiptWindow: ReceiptWindow | undefined, lastReceiptWall = 0;
  let delivery: Write | undefined;
  let weatherDone: ((received: boolean) => void) | undefined, weatherDeadline = 0;
  let weatherTimer: ReturnType<typeof setTimeout> | undefined;
  function settleWeather(received: boolean) {
    clearTimeout(weatherTimer);
    const done = weatherDone;
    weatherDone = undefined;
    done?.(received);
  }
  let failure: PackagedDesktopAdmissionFailure | undefined;
  let reply: Write | undefined, ack: Write | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners: [Event, Listener][] = [];

  function fail(reason: PackagedDesktopAdmissionFailure) {
    if (failure || disposed) return;
    failure = reason;
    settleWeather(false);
    clearTimeout(timer);
    // Cleanup belongs to the caller; a notification exception cannot reopen
    // admission or escape a process event callback.
    try { (admitted ? notifyLost : notifyFailed)(reason); } catch { /* Preserve the first failure. */ }
  }
  function live() {
    if (failure || disposed) return false;
    try {
      if (peer.connected !== true) { fail("peer-closed"); return false; }
      if (!admitted) {
        const current = now();
        if (!Number.isFinite(current) || current < last) { fail("clock"); return false; }
        last = current;
        if (current >= deadline) { fail("deadline"); return false; }
      }
      return true;
    } catch { fail("ipc-unavailable"); return false; }
  }
  function send(type: Frame["type"], write: Write) {
    try {
      peer.send(Object.freeze({ type, protocol: 1, nonce: nonce! }), error => {
        if (failure || disposed) return;
        if (write.called) { fail("protocol"); return; }
        write.called = true;
        write.ok = error === undefined || error === null;
        if (!write.ok) { fail("send-failed"); return; }
        advance();
      });
      write.returned = true;
    } catch { fail("send-failed"); }
  }
  function weatherIsCurrent() {
    const current = now();
    if (receiptWindow) {
      const wall = Date.now();
      if (!Number.isSafeInteger(wall) || wall < receiptWindow.issuedAtUnixMs || wall < lastReceiptWall ||
          wall >= receiptWindow.expiresAtUnixMs) { fail("deadline"); return false; }
      lastReceiptWall = wall;
      weatherDeadline = Math.min(weatherDeadline, current + (receiptWindow.expiresAtUnixMs - wall));
    }
    if (!Number.isFinite(current) || current < last || current >= weatherDeadline) {
      fail("deadline");
      return false;
    }
    last = current;
    return true;
  }
  function advance() {
    if (!installed || advancing || !live()) return;
    if (admitted) {
      if (weatherDone && weatherObserved && weatherWrite?.returned && weatherWrite.ok) {
        if (!weatherIsCurrent()) return;
        if (!weatherConfirm) {
          weatherConfirm = { returned: false, called: false, ok: false };
          send("confirm-weather", weatherConfirm);
        }
        if (!live() || !weatherConfirm.returned || !weatherConfirm.ok || !weatherIsCurrent()) return;
        if (forecast) {
          if (!outcome) return;
          if (!delivery) {
            delivery = { returned: false, called: false, ok: false };
            send("forecast-received", delivery);
          }
          if (!live() || !delivery.returned || !delivery.ok || !weatherIsCurrent()) return;
        }
        settleWeather(true);
      }
      return;
    }
    advancing = true;
    try {
      if (nonce === undefined) return;
      if (!reply) { reply = { returned: false, called: false, ok: false }; send("reply", reply); }
      if (!live() || !reply.returned || !reply.called || !reply.ok || !approve) return;
      if (!ack) { ack = { returned: false, called: false, ok: false }; send("approved", ack); }
      if (!live() || !ack.returned || !ack.called || !ack.ok) return;
      admitted = true; // Publish one-use state before a reentrant startup callback.
      clearTimeout(timer);
      try { notifyAdmitted(); } catch { fail("startup-failed"); }
    } finally { advancing = false; }
  }
  const onMessage: Listener = (value, handle) => {
    if (!live()) return;
    try {
      if (handle !== undefined && handle !== null) { fail("protocol"); return; }
      const message = frame(value);
      if (!message) { fail("protocol"); return; }
      if (message.type === "cancel" && nonce !== undefined && message.nonce === nonce) {
        fail("cancelled");
        return;
      }
      if (admitted && ready && weatherDone && !weatherObserved && message.type === "weather-observed" && message.nonce === nonce) {
        weatherObserved = true;
        advance();
        return;
      }
      if (admitted && ready && weatherDone && forecast && weatherConfirm && !outcome &&
          (message.type === "weather-unavailable" || message.type === "weather-verified") && message.nonce === nonce) {
        outcome = message.type === "weather-unavailable" ? "unavailable" : message.receipt;
        receiptWindow = message.window;
        if (!weatherIsCurrent()) return;
        advance();
        return;
      }
      if (admitted) { fail("protocol"); return; }
      if (nonce === undefined && message.type === "challenge") nonce = message.nonce;
      else if (nonce !== undefined && reply && !approve && message.type === "approve" && message.nonce === nonce) {
        // A peer may receive reply before our local send callback runs. Hold
        // approval until that original reply write has completed successfully.
        approve = true;
      } else { fail("protocol"); return; }
      advance();
    } catch { fail("protocol"); }
  };

  try {
    const current = now();
    if (!Number.isFinite(current) || !Number.isFinite(deadline) || deadline <= current || deadline - current > 6000) {
      fail("deadline");
    } else {
      last = current;
      if (peer.connected !== true) fail("ipc-unavailable");
      else {
        timer = setTimeout(() => fail("deadline"), deadline - current);
        for (const entry of [["error", () => fail("ipc-error")], ["disconnect", () => fail("peer-closed")],
          ["message", onMessage]] as [Event, Listener][]) {
          listeners.push(entry); // Retain even a listener registration which throws.
          peer.on(...entry);
          if (failure || disposed) break;
        }
        installed = !failure && !disposed;
        advance();
      }
    }
  } catch { fail("ipc-unavailable"); }

  async function requestWeather(wantForecast: boolean): Promise<boolean> {
    if (!ready || weatherWrite || !live()) return false;
    const current = now();
    if (!Number.isFinite(current) || current < last) { fail("clock"); return false; }
    last = current;
    forecast = wantForecast;
    weatherDeadline = current + 6_000;
    const observed = new Promise<boolean>(resolve => { weatherDone = resolve; });
    weatherTimer = setTimeout(() => fail("deadline"), 6_000);
    weatherWrite = { returned: false, called: false, ok: false };
    send(forecast ? "request-forecast" : "request-weather", weatherWrite);
    advance();
    return observed;
  }

  return Object.freeze({
    status: () => Object.freeze({ admitted, failure: failure ?? null, disposed }),
    cancel: () => fail("cancelled"),
    ready() {
      if (!admitted || ready || !live()) return false;
      ready = true; // Consume before sending, including reentrant failures.
      send("ready", { returned: false, called: false, ok: false });
      return live();
    },
    // The receipt proves that the outer owner saw this intent. It grants no
    // network access. The caller must still check its own lifetime on return.
    requestWeather: () => requestWeather(false),
    // A transport failure is distinguishable from a delivered offline result.
    async requestForecast(): Promise<ForecastReceipt | "unavailable" | undefined> {
      return await requestWeather(true) && live() && weatherIsCurrent() ? outcome : undefined;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      settleWeather(false);
      clearTimeout(timer);
      for (const [event, listener] of listeners) {
        try { peer.removeListener(event, listener); } catch { /* Terminal owner teardown, never admission. */ }
      }
    },
  });
}
