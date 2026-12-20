import { expect, it, vi } from "vitest";
import { createBackend } from "../../../apps/backend/src/composition/create-backend.js";
import { createSky } from "../../../apps/backend/src/composition/create-sky.js";
import { AssistantService } from "../../../apps/backend/src/modules/assistant/application/assistant-service.js";
import { SkyQueries } from "../../../apps/backend/src/modules/sky/application/sky-queries.js";
import { isResponse, type Response } from "@tahtiapuri/validation/backend";
import { isAssistantResult, type EngineReply, type ModelInput } from "@tahtiapuri/validation/assistant";

const observation = { atUtc: "2024-03-31T00:30:00.000Z", timeZone: "Europe/Helsinki",
  observer: { latitudeDeg: 60, longitudeDeg: 25, elevationMeters: 0 } };
const input = { observation, backend: "cpu" };

it("binds the single local greeting to the last completed map and drops a cancelled reply", async () => {
  const session = "b".repeat(64), messages: unknown[] = [];
  let serial = 0;
  let resolve!: (value: EngineReply) => void;
  const pending = new Promise<EngineReply>(done => { resolve = done; });
  const run = vi.fn((_id: string, _input: ModelInput) => pending), cancel = vi.fn();
  const assistant = new AssistantService({ run, cancel });
  const sky = new SkyQueries(Promise.resolve(await createSky("resources/catalogs")));
  const endpoint = createBackend({ sky, assistant, send: m => messages.push(m), stop() {}, now: () => 1000 });
  endpoint.receive({ type: "initialize", protocol: 1, session });
  const dispatch = (operation: string, value: unknown) => endpoint.receive({
    type: "request", protocol: 1, session, id: "00000000-0000-4000-8000-" + String(++serial).padStart(12, "0"),
    expiresAtUnixMs: 2000, operation, input: value,
  });
  const greeting = (value: unknown) => {
    expect(dispatch("assistant.evening", value)).toBe(true);
    const message = messages.at(-1) as Response;
    expect(isResponse(message, session)).toBe(true);
    expect(message.operation).toBe("assistant.evening");
    return message.result;
  };
  for (const invalid of [{ observation }, { ...input, backend: "auto" }, { ...input, prompt: "extra" },
    { ...input, observation: { ...observation, name: "extra" } }]) {
    expect(dispatch("assistant.evening", invalid)).toBe(false);
  }
  const denied = { ok: false, code: "INVALID_INPUT" };
  expect(greeting(input)).toEqual(denied);
  expect(dispatch("sky.snapshot", observation)).toBe(true);
  expect(greeting(input)).toEqual({ ok: false, code: "BUSY" });
  await vi.waitFor(() => expect(messages.at(-1)).toMatchObject({ operation: "sky.snapshot", result: { ok: true } }));
  expect(greeting({ ...input, observation: { ...observation, timeZone: "UTC" } })).toEqual(denied);
  expect(run).not.toHaveBeenCalled();
  const result = greeting(input);
  const requestId = (messages.at(-1) as Response).id;
  if (!isAssistantResult(result) || !result.ok) throw new Error("Missing evening job");
  expect(greeting(input)).toEqual(denied);
  expect(run).toHaveBeenCalledTimes(1);
  const [id, modelInput] = run.mock.calls[0]!;
  expect(id).toBe(result.job.id);
  expect(id).toBe(requestId);
  expect(modelInput.backend).toBe("cpu");
  expect(modelInput.prompt).toContain("31.03.2024 klo 21:00");
  expect(modelInput.prompt).toContain("valaistu 65 %");
  expect(modelInput.prompt).toContain("Jupiter on lännessä");
  expect(modelInput.prompt).not.toMatch(/Helsinki|latitude|longitude|observer|60°|25°/);
  expect(dispatch("assistant.cancel", id)).toBe(true);
  expect(cancel).toHaveBeenCalledWith(id);
  resolve({ text: "late", error: null, info: null });
  await pending;
  expect(assistant.get(id)).toMatchObject({ job: { state: "cancelled", text: "" } });
  expect(greeting(input)).toEqual(denied);
  assistant.dispose();
});
