import { randomUUID } from "node:crypto";
import type { ModelEngine } from "../ports/model-engine.js";
import type { AssistantResult, ComputeBackend, JobView, ModelInput } from "@tahtiapuri/validation/assistant";
type Job = { view: JobView; input: ModelInput; owner: string; eveningFacts?: string };
const terminal = (view: JobView) => ["completed", "cancelled", "error"].includes(view.state);
export class AssistantService {
  private jobs = new Map<string, Job>();
  private queue: Job[] = [];
  private active: Job | undefined;
  private closed = false;
  private greeted = false;
  constructor(private readonly engine: ModelEngine) {}
  evening(facts: string | null, backend: ComputeBackend, requestId: string): AssistantResult {
    if (this.greeted || !facts || facts.length > 950) return { ok: false, code: "INVALID_INPUT" };
    const prompt = [
      facts,
      'Valitse iltaan sopiva tervehdys. Vastaa vain "Hei!" tai "Hyvää iltaa!". Sovellus näyttää laskentatiedot.',
    ].join("\n");
    const result = this.enqueue({ backend, prompt }, "ui", requestId, facts);
    if (result.ok) this.greeted = true;
    return result;
  }
  submit(input: ModelInput, owner = "ui"): AssistantResult {
    return this.enqueue(input, owner, randomUUID());
  }
  private enqueue(input: ModelInput, owner: string, id: string, eveningFacts?: string): AssistantResult {
    if (this.closed) return { ok: false, code: "ENGINE_UNAVAILABLE" };
    if (this.jobs.has(id)) return { ok: false, code: "INVALID_INPUT" };
    if (this.queue.length + (this.active ? 1 : 0) >= 2) return { ok: false, code: "BUSY" };
    for (const [id, job] of this.jobs) {
      if (this.jobs.size < 6) break;
      if (terminal(job.view)) this.jobs.delete(id);
    }
    const view: JobView = { id, state: "queued", text: "", error: null, info: null };
    const job: Job = { view, input, owner, ...(eveningFacts ? { eveningFacts } : {}) };
    this.jobs.set(view.id, job); this.queue.push(job); this.pump();
    return { ok: true, job: { ...view } };
  }
  get(id: string, owner = "ui"): AssistantResult {
    const job = this.jobs.get(id);
    return job?.owner === owner ? { ok: true, job: { ...job.view } } : { ok: false, code: "INVALID_INPUT" };
  }
  cancel(id: string, owner = "ui"): AssistantResult {
    const job = this.jobs.get(id);
    if (!job || job.owner !== owner) return { ok: false, code: "INVALID_INPUT" };
    if (!terminal(job.view)) {
      job.view = { ...job.view, state: "cancelled", text: "", error: "CANCELLED" };
      if (this.active === job) this.engine.cancel(id);
      else this.queue = this.queue.filter(item => item !== job);
    }
    return this.get(id, owner);
  }
  releaseOwner(owner: string) {
    for (const [id, job] of this.jobs) if (job.owner === owner) {
      this.cancel(id, owner);
      this.jobs.delete(id);
    }
  }
  dispose() {
    this.closed = true;
    for (const [id, job] of this.jobs) this.cancel(id, job.owner);
  }
  private pump() {
    if (this.active || this.closed) return;
    const job = this.queue.shift(); if (!job) return;
    this.active = job; job.view.state = "loading";
    void this.engine.run(job.view.id, job.input, () => {
      if (!terminal(job.view)) job.view.state = "running";
    }).then(reply => {
      if (terminal(job.view)) return;
      if (job.eveningFacts && !reply.error) {
        // The model owns the salutation. Only the calculator may supply sky facts.
        const greeting = /^(Hei!|Hyvää iltaa!)(?=\s|$)/u.exec(reply.text.trim())?.[1];
        job.view = greeting
          ? { ...job.view, ...reply, state: "completed", text: greeting + "\n" + job.eveningFacts }
          : { ...job.view, state: "error", error: "ENGINE_CRASHED", text: "" };
        return;
      }
      job.view = { ...job.view, ...reply, state: reply.error ? "error" : "completed" };
    }).catch(() => {
      if (!terminal(job.view)) job.view = { ...job.view, state: "error", error: "ENGINE_CRASHED" };
    }).finally(() => { this.active = undefined; this.pump(); });
  }
}
