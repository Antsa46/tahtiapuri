import { eveningContext, type ObservationContext } from "@tahtiapuri/domain";
import { isAssistantResult, type AssistantBridge, type ModelErrorCode } from "@tahtiapuri/validation/assistant";

type Bridge = Pick<AssistantBridge, "evening" | "get" | "cancel">;
type Result =
  | { state: "pending"; cancel: () => void }
  | { state: "cancelling" | "unconfirmed" }
  | { state: "completed"; text: string }
  | { state: "error"; code: ModelErrorCode };
export type EveningView = { source: ObservationContext; evening: ObservationContext | null } & Result;

// One instance per renderer. A new snapshot can retire a briefing, never restart it.
export function createEveningSession() {
  let started = false;
  return function attach(source: ObservationContext, bridge: Bridge | undefined, show: (view: EveningView) => void) {
    let disposed = false, finished = false, cancelling = false;
    let evening: ObservationContext | null = null;
    let id: string | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined, deadline: ReturnType<typeof setTimeout> | undefined;

    function publish(result: Result) {
      if (!disposed) show({ source, evening, ...result });
    }
    function finish(result: Result) {
      if (finished) return;
      finished = true;
      clearTimeout(poll);
      clearTimeout(deadline);
      publish(result);
    }
    async function cancelOwned() {
      if (!id || !bridge) return;
      const owned = id;
      id = undefined;
      try {
        const reply = await bridge.cancel(owned);
        if (isAssistantResult(reply) && reply.ok && reply.job.id === owned && reply.job.state === "cancelled") {
          finish({ state: "error", code: "CANCELLED" });
          return;
        }
      } catch { /* No confirmation from the owner. */ }
      finish({ state: "unconfirmed" });
    }
    function cancel() {
      if (finished || cancelling) return;
      cancelling = true;
      clearTimeout(poll);
      clearTimeout(deadline);
      deadline = setTimeout(() => finish({ state: "unconfirmed" }), 10_000);
      publish({ state: "cancelling" });
      void cancelOwned();
    }
    function fail(code: ModelErrorCode) {
      finish({ state: "error", code });
      void cancelOwned();
    }
    const { atUtc, timeZone, observer } = source;
    const input = { atUtc, timeZone, observer };
    async function request() {
      if (finished || cancelling) return;
      if (!bridge) return fail("ENGINE_UNAVAILABLE");
      const requestedId = id;
      try {
        const reply = requestedId ? await bridge.get(requestedId) : await bridge.evening(input);
        if (requestedId && (finished || cancelling)) return;
        if (!isAssistantResult(reply)) return fail("ENGINE_UNAVAILABLE");
        if (!reply.ok) return fail(reply.code);
        const job = reply.job;
        if (requestedId && job.id !== requestedId) return fail("INVALID_INPUT");
        if (job.state === "queued" || job.state === "loading" || job.state === "running") {
          id = job.id;
          // A disposal, deadline or cancellation may precede the initial IPC reply.
          if (finished || cancelling) void cancelOwned();
          else poll = setTimeout(request, 300);
        } else if (job.state === "cancelled") {
          finish({ state: "error", code: "CANCELLED" });
        } else if (cancelling) {
          finish({ state: "unconfirmed" });
        } else if (job.state === "completed" && !job.error && job.text.trim()) {
          finish({ state: "completed", text: job.text });
        } else {
          finish({ state: "error", code: job.error ?? "ENGINE_CRASHED" });
        }
      } catch {
        if (!requestedId || !cancelling) fail("ENGINE_UNAVAILABLE");
      }
    }

    // Let the map effects run and skip React StrictMode's discarded effect.
    queueMicrotask(() => {
      if (disposed || started) return;
      started = true;
      try { evening = eveningContext(input); }
      catch { return fail("INVALID_INPUT"); }
      publish({ state: "pending", cancel });
      deadline = setTimeout(() => fail("TIMEOUT"), 180_000);
      void request();
    });
    return () => {
      disposed = true;
      if (finished) return;
      finish({ state: "unconfirmed" });
      void cancelOwned();
    };
  };
}
