import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, realpath, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import timers from "node:timers/promises";
import {
  assertCleanBackend, observeInterruptedData, validateForcedStop, validateForcedStopResidual,
  verifyFirstPreference, validateData, validateCpuFirstRun, inspectStopMarker, observePendingStop,
  checkGuestPackage, offlineGuestOptions, cancelAndRepeatProbe, inspectInterruptedModel, inspectRunningModel,
  validateNative, savedInferenceKind, savedTestChoice, validateMcpTerminal, validateModelReply,
} from "./run-desktop-launcher-app.mjs";

const cancelledJobId = "00000000-0000-4000-8000-000000000001";
const jobId = "00000000-0000-4000-8000-000000000002";

test("the cancelled probe and its replacement share the status polling limit", async t => {
  let now = 0, cancelled = false, submitted = 0;
  const reads = [];
  t.mock.method(performance, "now", () => now);
  const waits = [];
  t.mock.method(timers, "setTimeout", async ms => {
    waits.push(ms);
    now += ms === 500 ? 499 : ms; // Wake the first timer a millisecond early.
    assert.ok(waits.length <= 8);
  });
  const reply = (id, state, extra = {}) => ({ ok: true, job: { id, state, ...extra } });
  const stopped = reply(cancelledJobId, "cancelled", { error: "CANCELLED", text: "" });
  const peer = {
    submitProbe() { return reply(++submitted === 1 ? cancelledJobId : jobId, "queued"); },
    getProbe(id) {
      reads.push(now);
      if (id === cancelledJobId) return cancelled ? stopped : reply(id, "running");
      return reply(id, "completed", { error: null, text: "Jupiter", info: { backend: "cpu", gpuLayers: 0,
        contextSize: 4096, engineVersion: "llama.cpp-v0.9.0-cpu", modelId: "qwen3-4b-q4-k-m",
        loadMs: 1, generationMs: 1 } });
    },
    cancelProbe(id) {
      assert.equal(id, cancelledJobId);
      assert.equal(now, 500);
      cancelled = true;
      return stopped;
    },
    verifyEngineVersion(version) { reads.push(now); return version; },
  };
  assert.equal((await cancelAndRepeatProbe(peer)).jobId, jobId);
  assert.deepEqual(reads, [500, 1000, 1500, 2000]);
  assert.deepEqual(waits, [500, 1, 500, 1, 500, 1, 500, 1]);
});

function retryReceipt(backend) {
  const cuda = backend === "cuda";
  const terminal = { launched: true, passed: true, jobEmpty: true, profileDeleted: true, watchdogReason: 0,
    failure: "", nativeErrorCode: 0, brokerExitCode: 0 };
  return {
    type: `packaged-desktop-${backend}-result`, protocol: cuda ? 3 : 2, cancelledJobId, jobId, text: "Jupiter",
    info: { backend, gpuLayers: cuda ? 2 : 0, contextSize: 4096, engineVersion: `llama.cpp-v0.9.0-${backend}`,
      modelId: "qwen3-4b-q4-k-m", loadMs: 42, generationMs: 2 },
    terminals: [
      { ...terminal, ...(cuda ? { jobId: cancelledJobId } : {}), publicError: "CANCELLED", decodeAborted: true },
      { ...terminal, ...(cuda ? { jobId } : {}), publicError: null, decodeAborted: false },
    ],
  };
}

async function validate(t, backend, receipt) {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "tahtiapuri-retry-")));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, `packaged-${backend}-result.json`), JSON.stringify(receipt) + "\n");
  return validateModelReply(directory, true, backend === "cuda");
}

for (const backend of ["cuda", "cpu"]) {
  test(`accepts the ${backend} retry receipt with its original schema`, async t => {
    const result = await validate(t, backend, retryReceipt(backend));
    assert.equal(result.nativeDecodeAborted, true);
    assert.equal(result.secondReplyCompleted, true);
  });
}
test("rejects two valid native receipts attributed to the opposite GPU jobs", async t => {
  const receipt = retryReceipt("cuda");
  receipt.terminals[0].jobId = jobId;
  receipt.terminals[1].jobId = cancelledJobId;
  await assert.rejects(validate(t, "cuda", receipt), /cpu-retry-native-receipts/);
});
test("rejects a public cancellation without native decode cancellation", async t => {
  const receipt = retryReceipt("cuda");
  receipt.terminals[0].decodeAborted = false;
  await assert.rejects(validate(t, "cuda", receipt), /cpu-retry-native-receipts/);
});

test("binds the MCP peer's job to the GPU terminal on completion and cancellation", () => {
  for (const [outcome, aborted] of [["completed", false], ["cancelled", true]]) {
    const terminal = { ...retryReceipt("cpu").terminals[aborted ? 0 : 1] };
    const weather = { exit: 77, closed: true, stdoutBytes: 0, stderrBytes: 0 };
    const gpu = { type: "packaged-cuda-mcp-terminal", protocol: 3, jobId, expected: outcome, terminal, weather };
    assert.equal(validateMcpTerminal(gpu, "cuda", outcome, jobId), aborted);
    assert.throws(() => validateMcpTerminal(gpu, "cuda", outcome, cancelledJobId), /mcp-model-terminal-evidence/);
    assert.throws(() => validateMcpTerminal(gpu, "cuda", outcome, undefined), /mcp-model-terminal-job/);
    const cpu = { type: "packaged-cpu-mcp-terminal", protocol: 2, expected: outcome, terminal, weather };
    assert.equal(validateMcpTerminal(cpu, "cpu", outcome, jobId), aborted);
    assert.throws(() => validateMcpTerminal(cpu, "cuda", outcome, jobId), /mcp-model-terminal-evidence/);
  }
});

test("can verify the isolated CUDA choice with the ordinary SDK installed", () => {
  assert.equal(savedTestChoice("cpu", true, "--isolated-cuda"), "isolated-cuda");
  assert.equal(savedTestChoice("cpu", true), "ordinary-cpu");
  assert.equal(savedTestChoice(undefined, true), "isolated-cuda");
  assert.throws(() => savedTestChoice("cpu", false, "--isolated-cuda"), /saved-cuda-without-runtime/);
});

test("ordinary CUDA field requires the enrolled combined SDK", () => {
  assert.equal(savedTestChoice("combined", false, "--ordinary-cuda"), "ordinary-cuda");
  assert.equal(savedTestChoice("combined", true, "--isolated-cuda"), "isolated-cuda");
  assert.throws(() => savedTestChoice("cpu", true, "--ordinary-cuda"), /without-ordinary-sdk/);
  assert.throws(() => savedTestChoice(undefined, true, "--ordinary-cuda"), /without-ordinary-sdk/);
});

test("only the explicit isolated two-request UI case uses the retry receipt", () => {
  assert.equal(savedInferenceKind(true, ["--infer-retry"], "--isolated-cuda"), "retry");
  assert.equal(savedInferenceKind(true, ["--infer"], "--isolated-cuda"), "single");
  assert.equal(savedInferenceKind(true, ["--infer"], undefined), "single");
  for (const request of [undefined, "--ordinary-cuda"]) {
    assert.equal(savedInferenceKind(true, ["--infer-retry"], request), undefined);
  }
  assert.equal(savedInferenceKind(false, ["--infer-retry"], "--isolated-cuda"), undefined);
  assert.equal(savedInferenceKind(true, ["--infer-retry", "--infer"], "--isolated-cuda"), undefined);
});

test("owner EOF requires original terminated Job evidence and a distinct launcher outcome", () => {
  const sha = "a".repeat(64), limit = 2 * 1024 ** 3;
  const receipt = {
    type: "desktop-launcher-receipt", protocol: 1, complete: true, normal: false, failure: 5,
    creation: 3, nodeSignaled: true, nodeExitCode: 42, activeProcesses: 0, stdoutEof: true,
    stderrEof: true, ownerReaderStopped: true, writerStopped: true, watchdogStopped: true,
    terminationRequested: true, terminationSucceeded: true, stderrHex: "", nativeStageHex: "", nativeCode: 0,
    stdoutHex: "", totalProcesses: 15, peakCommitBytes: 1024, imageLinks: 1, imageSha256: sha, jobCommitLimit: limit,
  };
  assert.deepEqual(validateNative(receipt, sha, 16, limit, true), { ownerEof: true, originalJobEmpty: true });
  assert.throws(() => validateNative(receipt, sha, 16, limit));
  for (const change of [{ failure: 4 }, { failure: 6 }, { normal: true }, { nodeExitCode: 0 },
    { activeProcesses: 1 }, { stderrEof: false }, { terminationSucceeded: false }, { imageSha256: "b".repeat(64) }]) {
    assert.throws(() => validateNative({ ...receipt, ...change }, sha, 16, limit, true));
  }
  const end = { code: 1, signal: null };
  const stopped = { type: "packaged-electron-owner", protocol: 1, ready: true, spawned: true, admitted: true,
    stdoutEof: true, stderrEof: true, disconnected: true, stdoutBytes: 0, stderrBytes: 0,
    exit: end, close: end, forced: false, stage: "supervisor-stop" };
  const hex = record => Buffer.from(JSON.stringify(record) + "\n").toString("hex");
  const graceful = { ...receipt, nodeExitCode: 1, terminationRequested: false, terminationSucceeded: false, stdoutHex: hex(stopped) };
  assert.deepEqual(validateNative(graceful, sha, 16, limit, true), { ownerEof: true, originalJobEmpty: true, cooperative: true });
  for (const change of [{ stage: null }, { close: null }, { forced: true }, { disconnected: false }]) {
    assert.throws(() => validateNative({ ...graceful, stdoutHex: hex({ ...stopped, ...change }) }, sha, 16, limit, true));
  }
});

test("interrupted CPU stage distinguishes matching, absent and foreign profile receipts", async t => {
  const work = await realpath(await mkdtemp(join(tmpdir(), "tahti-interrupted-model-")));
  t.after(() => rm(work, { recursive: true, force: true }));
  assert.deepEqual(await inspectInterruptedModel(work), { retainedModelStages: 0, cpuProfileReceipt: "absent", stageIdentity: null });
  const stage = "a".repeat(32);
  const root = join(work, stage);
  await mkdir(root);
  const absent = await inspectInterruptedModel(work);
  assert.equal(absent.retainedModelStages, 1);
  assert.equal(absent.cpuProfileReceipt, "absent");
  assert.match(absent.stageIdentity, /^[a-f0-9]{64}$/);
  const receipt = join(root, "profile.receipt");
  await writeFile(receipt, "tahtiapuri.model." + stage);
  assert.deepEqual(await inspectInterruptedModel(work), { ...absent, cpuProfileReceipt: "recorded" });
  await writeFile(receipt, "tahtiapuri.model." + "b".repeat(32));
  await assert.rejects(inspectInterruptedModel(work), /retained-profile-mismatch/);
  await mkdir(join(work, "c".repeat(32)));
  await assert.rejects(inspectInterruptedModel(work), /unexpected-retained-model-stage/);
});

const guestAccount = { username: "TafX000000000000", homedir: "C:\\Users\\TafX000000000000" };
const guestArgs = (scenario, mode, ...flags) => [
  "--offline-guest", jobId, scenario, ...["a", "b", "c", "d", "e"].map(x => x.repeat(64)),
  "desktop-app-" + "0".repeat(32), "f".repeat(64), mode, ...flags, "--isolated-cuda",
];
const guestOptions = args => offlineGuestOptions(args, guestAccount.homedir, guestAccount);

test("isolated start and close accepts only a first guest launch without options", () => {
  const args = guestArgs("isolated-start-close", "--saved-first").slice(0, -1);
  assert.equal(guestOptions(args).scenario, "isolated-start-close");
  for (const mode of ["--saved-reopen", "--auto-close", "--operator-present", "--cpu", "--mcp"])
    assert.throws(() => guestOptions(args.with(10, mode)), /offline-guest-case/);
  for (const flag of ["--infer", "--infer-retry", "--isolated-cuda", "--ordinary-cuda", "--mcp-session",
    "--stop-owner", "--disconnect-owner", "--after-disconnect", "--isolated-cpu", ""])
    assert.throws(() => guestOptions([...args, flag]), /offline-guest-case/);
  assert.throws(() => guestOptions(args.with(3, "invalid")), /offline-guest-pins/);
  assert.throws(() => guestOptions(args.with(1, "1" + jobId.slice(1))), /offline-guest-account/);
});

test("the CPU retry is exclusive to a pinned first offline guest run", () => {
  const args = guestArgs("isolated-cpu-retry", "--saved-first", "--infer-retry").slice(0, -1);
  assert.equal(guestOptions(args).scenario, "isolated-cpu-retry");
  assert.equal(guestOptions(args.slice(8)), undefined);
  assert.equal(savedInferenceKind(true, args.slice(11), undefined), undefined);
  for (const index of [1, 3, 4, 5, 6, 7, 8, 9])
    assert.throws(() => guestOptions(args.with(index, "invalid")), /offline-guest-pins/);
  assert.throws(() => guestOptions(args.with(1, "1" + jobId.slice(1))), /offline-guest-account/);
  for (const scenario of ["isolated-start-close", "same-isolated-retry", "missing-model", "owner-reopen", "mcp-session"])
    assert.throws(() => guestOptions(args.with(2, scenario)), /offline-guest-case/);
  for (const mode of ["--saved-reopen", "--cpu-retry", "--auto-close", "--operator-present"])
    assert.throws(() => guestOptions(args.with(10, mode)), /offline-guest-case/);
  assert.throws(() => guestOptions(args.slice(0, -1)), /offline-guest-case/);
  for (const flag of ["--infer", "--isolated-cuda", "--ordinary-cuda", "--mcp-session", "--stop-owner",
    "--disconnect-owner", "--after-disconnect", "--isolated-cpu", ""]) {
    assert.throws(() => guestOptions(args.with(-1, flag)), /offline-guest-case/);
    assert.throws(() => guestOptions([...args, flag]), /offline-guest-case/);
  }
  assert.throws(() => guestOptions([...args, "--infer-retry"]), /offline-guest-case/);
});

test("only the dedicated CPU reopen pair accepts two pinned CPU retries", () => {
  for (const mode of ["--saved-first", "--saved-reopen"]) {
    const args = guestArgs("isolated-cpu-reopen", mode, "--infer-retry").slice(0, -1);
    assert.equal(guestOptions(args).scenario, "isolated-cpu-reopen");
    assert.equal(savedInferenceKind(true, args.slice(11), undefined), undefined);
    for (const invalid of [args.slice(0, -1), args.with(10, "--cpu-retry"), args.with(-1, "--infer"),
      args.with(-1, "--mcp-session"), [...args, "--isolated-cuda"], [...args, "--infer-retry"]])
      assert.throws(() => guestOptions(invalid), /offline-guest-case/);
    assert.throws(() => guestOptions(args.with(9, "bad")), /offline-guest-pins/);
  }
});

test("the CPU to CUDA guest pair requires both retry and isolated CUDA flags in order", () => {
  for (const mode of ["--saved-first", "--saved-reopen"]) {
    const args = guestArgs("isolated-cpu-cuda-reopen", mode, "--infer-retry");
    assert.equal(guestOptions(args).scenario, "isolated-cpu-cuda-reopen");
    for (const invalid of [args.slice(0, -1), args.toSpliced(11, 1), args.with(10, "--cuda-retry"),
      args.with(11, "--infer"), args.with(11, "--mcp-session"), args.with(-1, "--ordinary-cuda"),
      args.with(11, "--isolated-cuda").with(-1, "--infer-retry"), [...args, "--isolated-cuda"],
      args.with(2, "isolated-cpu-reopen"), args.with(2, "isolated-cpu-retry")])
      assert.throws(() => guestOptions(invalid), /offline-guest-case/);
    assert.throws(() => guestOptions(args.with(9, "bad")), /offline-guest-pins/);
  }
});

test("CPU reopen checks the first launcher's normal close, unaltered pins and live state", () => {
  const offlineGuest = guestOptions(guestArgs("isolated-cpu-reopen", "--saved-first", "--infer-retry").slice(0, -1));
  const end = { code: 0, signal: null };
  const application = { type: "packaged-electron-owner", protocol: 1, ready: true, spawned: true, admitted: true,
    stdoutEof: true, stderrEof: true, disconnected: true, stdoutBytes: 0, stderrBytes: 0,
    exit: end, close: end, forced: false, stage: null };
  const line = record => Buffer.from(JSON.stringify(record) + "\n").toString("hex");
  const nativeReceipt = {
    type: "desktop-launcher-receipt", protocol: 1, complete: true, normal: true, failure: 0,
    creation: 3, nodeSignaled: true, nodeExitCode: 0, activeProcesses: 0, stdoutEof: true, stderrEof: true,
    ownerReaderStopped: true, writerStopped: true, watchdogStopped: true, terminationRequested: false,
    terminationSucceeded: false, stderrHex: "", nativeStageHex: "", nativeCode: 0, stdoutHex: line(application),
    totalProcesses: 20, peakCommitBytes: 1024, imageLinks: 1, imageSha256: offlineGuest.launcher, jobCommitLimit: 2 * 1024 ** 3,
  };
  const state = { backendPhase: "CLEAN", backendSessionsEmpty: true, browserProfileRemoved: true,
    mcpRootAbsent: true, observingEmpty: true, modelWorkEmpty: true };
  const next = {
    schema: 1, scope: "packaged-saved-reopen", offlineGuest, savedChoice: "isolated-cpu", savedInference: true,
    savedInferenceRetry: true, operatorConfirmed: true, buildManifestSha256: offlineGuest.manifest,
    launcherSha256: offlineGuest.launcher, packagePinsSha256: offlineGuest.packagePins,
    sourceApprovalSha256: "1".repeat(64), appPayloadSha256: "2".repeat(64),
    modelPin: { sha256: "3".repeat(64) }, weatherPin: { sha256: offlineGuest.weather },
    spawnedMs: null, firstStdoutMs: null, firstStderrMs: null, readyMs: null, nativeReceiptMs: null,
    firstFailure: null, frames: [], exit: null, close: null, stdoutEof: false, stderrEof: false,
    forced: false, killReturned: null, cleanupUnknown: false, jobCleanup: "not-started", passed: false,
  };
  const first = { ...next, scope: "packaged-saved-first", passed: true, stdoutEof: true, stderrEof: true,
    spawnedMs: 1, firstStdoutMs: 2, readyMs: 3, nativeReceiptMs: 6, jobCleanup: "empty-observed",
    frames: [{ sequence: 1, operation: 1, sentMs: 4, callbackMs: 5, succeeded: true }],
    exit: { ...end, ms: 7 }, close: { ...end, ms: 8 }, data: state, application, nativeReceipt,
    nativeFailure: { stage: null, code: 0 }, stderrHex: "",
    stdoutHex: line({ type: "desktop-launcher-ready", protocol: 1 }) + line(nativeReceipt) };
  validateCpuFirstRun(first, next, state);
  const cuda = { offlineGuest: guestOptions(guestArgs("isolated-cpu-cuda-reopen", "--saved-reopen", "--infer-retry")),
    savedChoice: "isolated-cuda" };
  const firstCuda = { ...first, ...cuda }, nextCuda = { ...next, ...cuda };
  validateCpuFirstRun(firstCuda, nextCuda, state);
  for (const [before, after] of [
    [first, nextCuda], [firstCuda, next], [{ ...firstCuda, savedChoice: "isolated-cpu" }, nextCuda],
    [firstCuda, { ...nextCuda, savedChoice: "isolated-cpu" }],
    [{ ...firstCuda, offlineGuest: { ...cuda.offlineGuest, scenario: "same-isolated-retry" } }, nextCuda],
    [{ ...firstCuda, jobCleanup: "unknown" }, nextCuda],
  ]) assert.throws(() => validateCpuFirstRun(before, after, state));
  for (const change of [{ scope: next.scope }, { passed: false }, { savedInferenceRetry: false },
    { savedChoice: "isolated-cuda" }, { savedMcpSession: false }, { forced: true }, { stdoutEof: false },
    { jobCleanup: "unknown" }, { cleanupUnknown: true }, { close: { ...first.close, code: 1 } },
    { frames: [{ ...first.frames[0], operation: 3 }] }, { nativeReceipt: { ...nativeReceipt, activeProcesses: 1 } },
    { application: { ...application, forced: true } }, { stdoutHex: line(nativeReceipt) },
    { offlineGuest: { ...offlineGuest, scenario: "isolated-cpu-retry" } }, { modelPin: {} }, { weatherPin: {} },
    { sourceApprovalSha256: "4".repeat(64) }, { appPayloadSha256: "5".repeat(64) }])
    assert.throws(() => validateCpuFirstRun({ ...first, ...change }, next, state));
  assert.throws(() => validateCpuFirstRun(first, next, { ...state, modelWorkEmpty: false }), /cpu-first-cleanup/);
});

test("the first CPU lifecycle launch requires the exact legacy preference and no prior setting", async t => {
  const build = await realpath(await mkdtemp(join(tmpdir(), "tahtiapuri-cpu-preference-")));
  t.after(() => rm(build, { recursive: true, force: true }));
  await mkdir(join(build, "desktop-state"));
  const file = join(build, "model-execution.v1");
  await verifyFirstPreference(build, false);
  await assert.rejects(verifyFirstPreference(build, true), { code: "ENOENT" });
  await assert.rejects(verifyFirstPreference(build, false, true), { code: "ENOENT" });
  for (const value of ["ordinary-cpu\n", "isolated-cuda\n", "isolated-cpu", "isolated-cpu\r\n"]) {
    await writeFile(file, value);
    await assert.rejects(verifyFirstPreference(build, true), /legacy-test-choice/);
  }
  await writeFile(file, "isolated-cpu\n");
  await verifyFirstPreference(build, true);
  await assert.rejects(verifyFirstPreference(build, false, true), /legacy-test-choice/);
  await writeFile(file, "isolated-cuda\n");
  await verifyFirstPreference(build, false, true);
  await writeFile(file, "isolated-cpu\n");
  await writeFile(join(build, "desktop-state/model-execution.v1"), "isolated-cpu\n");
  await assert.rejects(verifyFirstPreference(build, true), /unexpected-first-setting/);
});

test("offline guest opt-in binds the temporary account and isolated cases", () => {
  const cases = [
    ["same-isolated-retry", "--saved-first", "--infer-retry"],
    ["same-isolated-retry", "--saved-reopen", "--infer-retry"],
    ["owner-reopen", "--saved-first", "--infer", "--disconnect-owner"],
    ["owner-reopen", "--saved-reopen", "--infer", "--after-disconnect"],
    ["mcp-session", "--saved-first", "--mcp-session"],
    ["missing-model", "--saved-first", "--infer"],
  ];
  for (const [scenario, mode, ...flags] of cases) {
    const args = guestArgs(scenario, mode, ...flags);
    const first = guestOptions(args);
    assert.equal(first.scenario, scenario);
    assert.equal(first.attempt, jobId);
    assert.equal(guestOptions(args.slice(8)), undefined);
    for (const index of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      assert.throws(() => guestOptions(args.with(index, "invalid")), /offline-guest/);
    }
    assert.throws(() => guestOptions(args.with(-1, "--ordinary-cuda")), /offline-guest-case/);
    assert.throws(() => guestOptions([...args, "--isolated-cuda"]), /offline-guest-case/);
    assert.throws(() => guestOptions(args.with(1, "1" + jobId.slice(1))), /offline-guest-account/);
    assert.throws(() => offlineGuestOptions(args, "C:\\Users\\other", guestAccount), /offline-guest-account/);
  }
  for (const invalid of [
    ["mcp-session", "--saved-reopen", "--mcp-session"],
    ["owner-reopen", "--saved-reopen", "--infer", "--disconnect-owner"],
    ["owner-reopen", "--saved-first", "--infer", "--after-disconnect"],
    ["same-isolated-retry", "--saved-first", "--mcp-session"],
    ["same-isolated-retry", "--saved-first", "--infer"],
    ["missing-model", "--saved-reopen", "--infer"],
    ["missing-model", "--saved-first", "--infer-retry"],
    ["missing-model", "--saved-first", "--infer", "--stop-owner"],
  ]) assert.throws(() => guestOptions(guestArgs(...invalid)), /offline-guest-case/);
});

test("offline guest pins independently bind the combined build, Main, SDK and weather", () => {
  const guest = guestOptions(guestArgs("mcp-session", "--saved-first", "--mcp-session"));
  const value = { id: "tahtiapuri-desktop-launcher-app-attempt-forecast-v1",
    launcher: { sha256: guest.launcher }, package: { sha256: guest.packagePins },
    ordinaryCuda: { manifestSha256: guest.sdk } };
  const entry = { path: "electron-main.mjs", bytes: 42, sha256: guest.entry };
  const args = [guest, value, entry, { bytes: Buffer.alloc(42), sha256: guest.entry },
    { sha256: guest.weather }, guest.sdk, true];
  checkGuestPackage(...args);
  const old = "0".repeat(64);
  for (const name of ["entry", "launcher", "packagePins", "weather", "sdk"]) {
    assert.throws(() => checkGuestPackage(...args.with(0, { ...guest, [name]: old })), /offline-guest-package/);
  }
  for (const [index, replacement] of [
    [1, { ...value, id: "tahtiapuri-desktop-launcher-app-saved-forecast-v1" }],
    [1, { ...value, ordinaryCuda: undefined }], [2, { ...entry, bytes: 43 }],
    [2, { ...entry, sha256: old }], [3, { ...args[3], sha256: old }], [5, old], [6, false],
  ]) assert.throws(() => checkGuestPackage(...args.with(index, replacement)), /offline-guest-package/);
});

const backendHash = value => createHash("sha256").update(value).digest("hex");

async function backendFixture(t) {
  const data = await realpath(await mkdtemp(join(tmpdir(), "tahtiapuri-backend-close-")));
  t.after(() => rm(data, { recursive: true, force: true }));
  const control = join(data, "backend-state", "control");
  const sessions = join(data, "native-backend", "sessions");
  await mkdir(control, { recursive: true });
  await mkdir(sessions, { recursive: true });
  await mkdir(join(data, "native-model"));
  const owner = ["S-1-5-21-1", "a".repeat(24), "b".repeat(24)];
  const approved = { data, build: data, backendPackageDigest: "c".repeat(64) };
  const marker = join(control, "owner.marker");
  const encoded = ["TAHTIAPURI_BACKEND_STATE_V1", ...owner, ""].join("\n");
  await writeFile(marker, encoded);
  const writeJournal = async fields => {
    const prefix = ["TAHTIAPURI_BACKEND_JOURNAL_V2", approved.backendPackageDigest, ...owner,
      "OWNER_SYSTEM_PROTECTED_MEDIUM_V1", "CREATION_JOB_LIST_GLOBAL_V1", ...fields, ""].join("\n");
    const text = prefix + backendHash(prefix) + "\n";
    await writeFile(join(control, "recovery.journal"), text);
    return backendHash(text);
  };
  return { approved, owner, sessions, marker, encoded, writeJournal };
}

async function writeEmptyPlaces(data) {
  const state = '{"revision":0,"places":[],"activePlaceId":null}';
  const empty = '{"schemaVersion":1,"state":' + state + ',"sha256":"' + backendHash(state) + '"}\n';
  const paths = ["observing", "backend-state/data/observing"].map(path => join(data, path));
  for (const path of paths) {
    await mkdir(path, { recursive: true });
    await writeFile(join(path, "places.json"), empty);
  }
  return { paths, empty };
}

async function checkCpuShutdown(t, cpuRetry, reopen = false, cpuToCuda = false) {
  const { approved, writeJournal } = await backendFixture(t);
  const { data } = approved;
  await writeJournal(["CLEAN", "-", "-", "-", "-", "NONE", "-", "NONE", "-", "-"]);
  if (!cpuRetry) await rm(join(data, "native-model"), { recursive: true });
  await mkdir(join(data, "desktop-state"));
  const mode = join(data, "desktop-state/model-execution.v1");
  const savedChoice = cpuToCuda ? "isolated-cuda" : "isolated-cpu";
  await writeFile(mode, savedChoice + "\n");
  const { paths, empty } = await writeEmptyPlaces(data);
  const request = { ...approved, saved: true, startClose: !cpuRetry, cpuRetry, reopen, cpuToCuda,
    cpuReopen: reopen || cpuToCuda, inferSaved: cpuRetry, savedRetry: cpuRetry, savedChoice };
  assert.deepEqual(await validateData(request), { backendPhase: "CLEAN", backendSessionsEmpty: true,
    mcpRootAbsent: true, browserProfileRemoved: true, observingEmpty: true,
    ...(cpuRetry ? { modelWorkEmpty: true } : { modelStageAbsent: true }) });
  for (const flags of [{ inferSaved: !cpuRetry }, { savedRetry: !cpuRetry }, { reopen: true, cpuReopen: false },
    { savedMcp: true }, { startClose: true, cpuRetry: true }])
    await assert.rejects(validateData({ ...request, ...flags }), /unexpected-start-close-mode/);
  if (cpuRetry) {
    await rm(join(data, "native-model"), { recursive: true });
    await assert.rejects(validateData(request), { code: "ENOENT" });
    await mkdir(join(data, "native-model"));
  }
  for (const path of paths) {
    const file = join(path, "places.json");
    await rm(file);
    await assert.rejects(validateData(request), /unexpected-observing-members/);
    await writeFile(file, empty.replace('"revision":0', '"revision":1'));
    await assert.rejects(validateData(request), /unexpected-observing-state/);
    await writeFile(file, empty);
  }
  for (const [path, reason] of [
    ["native-backend/sessions/left", /backend-sessions-remain/],
    cpuRetry ? ["native-model/left", /model-work-remains/] : ["native-model", /unexpected-model-state/],
    ["packaged-cpu-result.json", /unexpected-start-close-output/],
    ["mcp", /unexpected-mcp-state/], ["desktop-state/browser-session", /browser-profile-after-close/],
    ["desktop-state/model-stage.v1", /model-stage-after-close/], ["desktop-state/model-stop.v1", /model-stop-after-close/],
    ["desktop-state/desktop-session.lock", /session-lock-after-close/], ["packaged-mcp-close", /unexpected-start-close-output/],
    ["app-run-first/ui-failed", /start-close-ui-failed/],
    ...(reopen ? [["app-run-reopen/ui-failed", /reopen-ui-failed/]] : []),
  ]) {
    await mkdir(join(data, path), { recursive: true });
    await assert.rejects(validateData(request), reason);
    await rm(join(data, path), { recursive: true });
  }
  const wrongChoice = cpuToCuda ? "isolated-cpu" : "isolated-cuda";
  await writeFile(mode, wrongChoice + "\n");
  await assert.rejects(validateData(request), /saved-choice/);
  await assert.rejects(validateData({ ...request, savedChoice: wrongChoice }), /unexpected-start-close-mode/);
}

test("CPU start and close requires both untouched migration envelopes and no active session or model",
  t => checkCpuShutdown(t, false));
test("CPU retry requires untouched migration envelopes and an empty model work directory",
  t => checkCpuShutdown(t, true));
test("CPU reopen checks both UI failure markers and requires the same clean state",
  t => checkCpuShutdown(t, true, true));
test("CPU to CUDA requires the new preference already at first close and no places",
  t => checkCpuShutdown(t, true, false, true));
test("CUDA reopen requires the same isolated preference, clean state and both UI markers absent",
  t => checkCpuShutdown(t, true, true, true));

test("CLEAN requires the original owner, empty fields and no sessions even after owner EOF", async t => {
  const { approved, owner, sessions, marker, encoded, writeJournal } = await backendFixture(t);
  const clean = ["CLEAN", "-", "-", "-", "-", "NONE", "-", "NONE", "-", "-"];
  const digest = await writeJournal(clean);
  await assertCleanBackend(approved);
  const state = await observeInterruptedData(approved);
  assert.deepEqual(Object.keys(state).filter(key => key.startsWith("backend")), ["backendPhase"]);
  const forced = { ...approved, ownerStop: true };
  const stopped = await observeInterruptedData(forced);
  const desktop = join(forced.build, "desktop-state");
  await mkdir(desktop);
  for (const kind of ["model-stage", "model-stop"]) {
    const file = join(desktop, kind + ".v1");
    await writeFile(file, "unfinished");
    await assert.rejects(observeInterruptedData(forced), new RegExp(kind + "-after-close"));
    await rm(file);
  }
  assert.deepEqual(stopped, { ...state,
    backendJournalSha256: digest, backendOwnerSha256: backendHash(encoded), backendSessionSha256: null });
  const evidence = { originalCpuStage: "a".repeat(64), data: stopped, residualState: "unverified" };
  validateForcedStopResidual(evidence);
  assert.equal(evidence.residualState, "requires-review");
  await assertCleanBackend(forced, stopped);
  await assert.rejects(assertCleanBackend(forced), /forced-stop-backend-changed/);
  for (const key of ["backendJournalSha256", "backendOwnerSha256"]) {
    await assert.rejects(assertCleanBackend(forced, { ...stopped, [key]: "f".repeat(64) }), /forced-stop-backend-changed/);
  }
  await writeFile(marker, encoded.replace(owner[2], "d".repeat(24)));
  await assert.rejects(assertCleanBackend(forced, stopped), /backend-owner-binding/);
  assert.equal(evidence.residualState, "requires-review");
  await assert.rejects(observeInterruptedData(approved), /backend-owner-binding/);
  // The second read is internally consistent, but belongs to a different owner.
  const originalOwner = owner[2];
  owner[2] = "d".repeat(24);
  await writeJournal(clean);
  await assert.rejects(assertCleanBackend(forced, stopped), /forced-stop-backend-changed/);
  owner[2] = originalOwner;
  await writeFile(marker, encoded);
  for (let i = 1; i < clean.length; i++) {
    await writeJournal(clean.with(i, "unexpected"));
    await assert.rejects(observeInterruptedData(approved), /backend-not-clean/);
  }
  await writeJournal(clean);
  await mkdir(join(sessions, "remaining"));
  await assert.rejects(assertCleanBackend(approved), /backend-sessions-remain/);
  await assert.rejects(observeInterruptedData(approved), /backend-sessions-remain/);
});

test("interrupted backend binds active V2 fields and reports only forced-stop digests", async t => {
  const { approved, owner, sessions, encoded, marker, writeJournal } = await backendFixture(t);
  const forced = { ...approved, ownerStop: true };
  const tag = backendHash(owner[0]).slice(0, 16), run = "d".repeat(32), id = "e".repeat(24);
  const active = ["RUNNING", run, "Global\\Tahtiapuri.Backend." + tag + "." + run,
    "tahtiapuri.backend." + tag.slice(0, 8) + "." + run, id, "OWNED", "S-1-15-2-1-2-3-4-5-6-7",
    "RECORDED", "123", "0000000000000001"];
  await writeJournal(active);
  await assert.rejects(observeInterruptedData(forced), /backend-session-binding/);
  await mkdir(join(sessions, "run-" + run));
  for (const phase of ["RUNNING", "CLOSING"]) {
    const digest = await writeJournal(active.with(0, phase));
    await assert.rejects(assertCleanBackend(forced), /backend-not-clean/);
    const state = await observeInterruptedData(approved);
    assert.equal(state.backendPhase, phase);
    assert.deepEqual(Object.keys(state).filter(key => key.startsWith("backend")), ["backendPhase"]);
    assert.deepEqual(await observeInterruptedData(forced), { ...state, backendJournalSha256: digest,
      backendOwnerSha256: backendHash(encoded), backendSessionSha256: backendHash(run + "\n" + id) });
  }
  for (const [i, change] of [[0, "CLEAN"], [0, "PREPARED"], [1, "-"], [2, active[2] + "0"],
    [3, active[3] + "0"], [4, "-"], [5, "DELETED"], [6, "S-1-15-2-1-2-3-4-5-6-4294967296"],
    [7, "NONE"], [8, "01"], [8, "4294967296"], [9, "0".repeat(16)], [9, "F".repeat(16)]]) {
    await writeJournal(active.with(i, change));
    await assert.rejects(observeInterruptedData(forced), /backend-(active-record|not-clean)/);
  }
  await writeJournal(active);
  await writeFile(marker, encoded.replace(owner[1], "f".repeat(24)));
  await assert.rejects(observeInterruptedData(forced), /backend-owner-binding/);
  await writeFile(marker, encoded);
  await mkdir(join(sessions, "foreign"));
  await assert.rejects(observeInterruptedData(forced), /backend-session-binding/);
});

for (const scenario of ["forced-stop", "forced-stop-cuda"]) test(scenario + " requires its own first isolated guest inference", () => {
  const args = guestArgs(scenario, "--saved-first", "--infer", "--stop-owner");
  assert.equal(guestOptions(args).scenario, scenario);
  assert.equal(guestOptions(args.slice(8)), undefined);
  assert.equal(savedInferenceKind(true, ["--infer", "--stop-owner"], "--isolated-cuda"), undefined);
  for (const [index, flag] of [[2, "owner-reopen"], [10, "--saved-reopen"], [11, "--infer-retry"],
    [12, "--disconnect-owner"], [12, "--mcp-session"], [13, "--ordinary-cuda"]]) {
    assert.throws(() => guestOptions(args.with(index, flag)), /offline-guest-case/);
  }
  assert.throws(() => guestOptions(args.toSpliced(12, 1)), /offline-guest-case/);
});

test("an empty forced-stop Job cannot hide retained model data or an active backend", () => {
  const originalCpuStage = "a".repeat(64);
  const clean = { retainedModelStages: 0, stageIdentity: null, cpuProfileReceipt: "absent",
    browserProfileRemoved: true, sessionLockRemoved: true, mcpRootAbsent: true, backendPhase: "CLEAN",
    backendJournalSha256: "b".repeat(64), backendOwnerSha256: "c".repeat(64), backendSessionSha256: null };
  const proof = change => ({ originalCpuStage, residualState: "unverified",
    application: { ownerStop: true, originalJobEmpty: true }, data: { ...clean, ...change } });
  const observed = proof();
  validateForcedStopResidual(observed);
  assert.equal(observed.residualState, "requires-review");
  assert.equal(observed.data.backendSessionsEmpty, undefined);
  for (const invalid of [{ ...proof(), originalCpuStage: undefined }, proof({ stageIdentity: originalCpuStage }),
    proof({ retainedModelStages: 1, stageIdentity: "d".repeat(64), backendPhase: "RUNNING" })]) {
    assert.throws(() => validateForcedStopResidual(invalid), /forced-stop-stage-identity/);
    assert.equal(invalid.residualState, "unverified");
  }
  for (const change of [{ retainedModelStages: 1, stageIdentity: originalCpuStage }, { backendPhase: "RUNNING" },
    { backendSessionSha256: "d".repeat(64) }, { backendJournalSha256: "invalid" }, { backendOwnerSha256: undefined },
    { cpuProfileReceipt: "recorded" }, { browserProfileRemoved: false }, { sessionLockRemoved: false }, { mcpRootAbsent: false }]) {
    const invalid = proof(change);
    assert.throws(() => validateForcedStopResidual(invalid), /forced-stop-residual-state/);
    assert.equal(invalid.residualState, "requires-review");
  }
});

function forcedStopFixture() {
  const sha = "a".repeat(64), limit = 2 * 1024 ** 3;
  const receipt = {
    type: "desktop-launcher-receipt", protocol: 1, complete: true, normal: false, failure: 6,
    creation: 3, nodeSignaled: true, nodeExitCode: 42, activeProcesses: 0, stdoutEof: true,
    stderrEof: true, ownerReaderStopped: true, writerStopped: true, watchdogStopped: true,
    terminationRequested: true, terminationSucceeded: true, stderrHex: "", nativeStageHex: "", nativeCode: 0,
    stdoutHex: "", totalProcesses: 15, peakCommitBytes: 1024, imageLinks: 1, imageSha256: sha, jobCommitLimit: limit,
  };
  const frames = [1, 2, 3].map((operation, i) => ({ operation, sequence: i + 1, sentMs: i + 1, callbackMs: i + 1, succeeded: true }));
  const proof = { originalCpuStage: "b".repeat(64), readyMs: 1, ownerStopRequestedMs: 3, nativeReceiptMs: 4,
    frames, close: { ms: 5 }, forced: false, killReturned: null, cleanupUnknown: false, firstFailure: null };
  return { sha, limit, receipt, frames, proof };
}

test("forced-stop requires the original terminal proof and one successful stop after start", () => {
  const { sha, limit, receipt, frames, proof } = forcedStopFixture();
  assert.deepEqual(validateForcedStop(receipt, sha, proof), { ownerStop: true, originalJobEmpty: true });
  assert.throws(() => validateNative(receipt, sha, 16, limit, true));
  assert.throws(() => validateNative(receipt, sha, 16, limit));
  for (const key of Object.keys(receipt)) {
    const incomplete = { ...receipt };
    delete incomplete[key];
    assert.throws(() => validateForcedStop(incomplete, sha, proof), /forced-stop-native-proof/);
  }
  for (const change of [{ failure: 5 }, { failure: 9 }, { activeProcesses: 1 }, { nodeExitCode: 1 },
    { terminationRequested: false }, { terminationSucceeded: false }, { imageSha256: "b".repeat(64) },
    { stderrEof: false }, { nativeCode: 5 }, { stdoutHex: "42" }, { totalProcesses: 16 }]) {
    assert.throws(() => validateForcedStop({ ...receipt, ...change }, sha, proof), /forced-stop-native-proof/);
  }
  for (const change of [{ forced: true }, { firstFailure: { stage: "forced-stop-ui-failed" } },
    { close: { ms: 3 } }, { frames: frames.with(1, { ...frames[1], callbackMs: 1 }) },
    { frames: frames.with(2, { ...frames[2], callbackMs: 6 }) },
    { killReturned: false }, { cleanupUnknown: true }, { originalCpuStage: null }, { ownerEofRequestedMs: 1 },
    { ownerInputFinishedMs: 2 }, { nativeReceiptMs: 2 }, { frames: frames.slice(0, 2) },
    { frames: frames.with(1, { ...frames[1], operation: 3 }) }, { frames: frames.with(2, { ...frames[2], succeeded: false }) }]) {
    assert.throws(() => validateForcedStop(receipt, sha, { ...proof, ...change }), /forced-stop-order/);
  }
});

test("only the offline forced-stop-reopen pair accepts a first Stop and second CUDA retry", () => {
  const first = guestArgs("forced-stop-reopen", "--saved-first", "--infer", "--stop-owner");
  const next = guestArgs("forced-stop-reopen", "--saved-reopen", "--infer-retry");
  assert.deepEqual(guestOptions(first), guestOptions(next));
  for (const bad of [first.with(10, "--saved-reopen"), next.with(10, "--saved-first"),
    first.with(12, "--disconnect-owner"), next.with(11, "--mcp-session"), next.with(2, "forced-stop"),
    first.slice(0, -1), next.slice(0, -1), next.with(12, "--ordinary-cuda")]) {
    assert.throws(() => guestOptions(bad), /offline-guest-case/);
  }
});

async function publishedStage(data, cuda = false) {
  const desktop = join(data, "desktop-state"), browser = join(desktop, "browser-session");
  await mkdir(browser, { recursive: true });
  await writeFile(join(desktop, "model-execution.v1"), "isolated-cuda\n");
  const nonce = "9".repeat(32), work = join(data, "native-model"), stage = join(work, nonce);
  await mkdir(stage);
  const profile = join(stage, "profile.receipt");
  await writeFile(profile, (cuda ? "tahtiapuri.cuda." : "tahtiapuri.model.") + nonce);
  const fileId = async path => {
    const info = await lstat(path, { bigint: true });
    return info.dev + ":" + info.ino;
  };
  const ticket = join(desktop, "model-stage.v1");
  const record = ["TAHTIAPURI_MODEL_STAGE_V1", cuda ? "cuda" : "cpu", nonce, await fileId(browser), await fileId(work),
    await fileId(stage), ...Array.from({ length: cuda ? 21 : 9 }, (_, i) => "1:" + (i + 1)), ""].join("\n");
  await writeFile(ticket, record);
  return { desktop, browser, nonce, stage, profile, fileId, ticket, record };
}

test("CUDA Stop requires the selected active CUDA stage and leaves no retained profile or state", async t => {
  const { approved, writeJournal } = await backendFixture(t);
  const { data } = approved;
  const savedChoice = "isolated-cuda";
  const request = { ...approved, ownerStop: true, cudaStop: true, savedChoice };
  const { desktop, browser, nonce, stage, profile, fileId, ticket, record } = await publishedStage(data, true);
  const mode = join(desktop, "model-execution.v1");
  const originalCudaStage = await inspectRunningModel(request);
  assert.equal(originalCudaStage, backendHash(nonce + "/" + (await fileId(stage)).replace(":", "/")));
  await writeFile(mode, "isolated-cpu\n");
  await assert.rejects(inspectRunningModel(request), /saved-choice/);
  await writeFile(mode, "isolated-cuda\n");
  for (const [field, value] of [[1, "cpu"], [2, "f".repeat(32)], [3, "1:111"], [4, "1:112"], [5, "1:113"], [26, ""]]) {
    await writeFile(ticket, record.split("\n").with(field, value).join("\n"));
    await assert.rejects(inspectRunningModel(request), /stop-stage-binding/);
  }
  await writeFile(ticket, record);
  await writeFile(profile, "tahtiapuri.model." + nonce);
  await assert.rejects(inspectRunningModel(request), /retained-profile-mismatch/);
  await rm(profile);
  assert.equal(await inspectRunningModel(request), undefined);

  const { sha, receipt, proof: { originalCpuStage, ...proof } } = forcedStopFixture();
  const offlineGuest = guestOptions(guestArgs("forced-stop-cuda", "--saved-first", "--infer", "--stop-owner"));
  const evidence = { ...proof, offlineGuest, scope: "packaged-saved-forced-stop-cuda",
    savedChoice, savedInference: true, originalCudaStage };
  assert.deepEqual(validateForcedStop(receipt, sha, evidence), { ownerStop: true, originalJobEmpty: true });
  for (const change of [{ originalCpuStage }, { originalCudaStage: null }, { scope: "packaged-saved-forced-stop" },
    { savedChoice: "isolated-cpu" }, { savedInferenceRetry: true }, { offlineGuest: undefined }]) {
    assert.throws(() => validateForcedStop(receipt, sha, { ...evidence, ...change }), /forced-stop-/);
  }
  await writeJournal(["CLEAN", "-", "-", "-", "-", "NONE", "-", "NONE", "-", "-"]);
  const { paths, empty } = await writeEmptyPlaces(data);
  await assert.rejects(observeInterruptedData(request), /model-stage-after-close/);
  await rm(ticket);
  await rm(browser, { recursive: true });
  const retained = await observeInterruptedData(request);
  assert.throws(() => validateForcedStopResidual({ ...evidence, data: retained }), /forced-stop-residual-state/);
  await rm(stage, { recursive: true });
  const clean = await observeInterruptedData(request);
  assert.equal(clean.cudaProfileReceipt, "absent");
  assert.equal(clean.observingEmpty, true);
  validateForcedStopResidual({ ...evidence, data: clean });
  await assertCleanBackend(request, clean);
  for (const change of [{ cpuProfileReceipt: "absent" }, { cudaProfileReceipt: "recorded" }, { observingEmpty: false }]) {
    assert.throws(() => validateForcedStopResidual({ ...evidence, data: { ...clean, ...change } }), /forced-stop-residual-state/);
  }
  for (const path of paths) {
    await writeFile(join(path, "places.json"), "{}\n");
    await assert.rejects(observeInterruptedData(request), /unexpected-observing-state/);
    await writeFile(join(path, "places.json"), empty);
  }
});

async function pendingStopFixture(t) {
  const { approved, owner, sessions, writeJournal } = await backendFixture(t);
  const { data } = approved;
  const { paths, empty } = await writeEmptyPlaces(data);
  const tag = backendHash(owner[0]).slice(0, 16), run = "7".repeat(32), id = "8".repeat(24);
  const fields = ["PROFILE_DELETED", run, "Global\\Tahtiapuri.Backend." + tag + "." + run,
    "tahtiapuri.backend." + tag.slice(0, 8) + "." + run, id, "DELETED", "S-1-15-2-1-2-3-4-5-6-7",
    "RECORDED", "123", "0000000000000001"];
  await writeJournal(fields);
  const root = join(sessions, "run-" + run), marker = join(root, "owner.marker");
  await mkdir(root);
  const content = "TAHTIAPURI_BACKEND_SESSION_V1\n" + run + "\n" + approved.backendPackageDigest + "\n";
  await writeFile(marker, content);
  const { desktop, profile, fileId, ticket, record } = await publishedStage(data);
  const witness = join(desktop, "model-stop.v1");
  const session = backendHash(["TAHTIAPURI_DESKTOP_BACKEND_SESSION_V1", run, id, fields[8], fields[9], ""].join("\n"));
  const body = ["TAHTIAPURI_MODEL_STOP_V1", "a".repeat(64), await fileId(ticket), await fileId(profile),
    "1:10", "b".repeat(64), session, record].join("\n");
  await writeFile(witness, body + backendHash(body) + "\n");
  const original = await inspectStopMarker(approved);
  const observe = () => observePendingStop(approved, original);
  return { approved, observe, original, content, marker, desktop, witness, body, paths, empty, fields, writeJournal };
}

test("pending Stop requires unchanged session marker identity, journal, browser, records and both empty places", async t => {
  const { approved, observe, original, content, marker, desktop, witness, body, paths, empty, fields, writeJournal } = await pendingStopFixture(t);
  const state = await observe();
  assert.deepEqual(await observePendingStop(approved, state), state);
  assert.equal(state.markerSha256, backendHash(content));
  assert.equal(state.markerIdentity, original.markerIdentity);
  assert.equal(state.backendPhase, "PROFILE_DELETED");
  assert.equal(state.cpuProfileReceipt, "recorded");
  await assert.rejects(observeInterruptedData({ ...approved, ownerStop: true }), /model-stage-after-close/);
  await assert.rejects(assertCleanBackend(approved), /backend-not-clean/);
  for (const [field, value] of [[0, "CLEAN"], [0, "RUNNING"], [1, "0".repeat(32)], [5, "OWNED"],
    [7, "NONE"], [8, "456"]]) {
    await writeJournal(fields.with(field, value));
    await assert.rejects(observe(), /stop-backend-session|backend-active-record|stop-witness-binding/);
  }
  await writeJournal(fields);
  for (const path of paths) {
    await writeFile(join(path, "places.json"), "{}\n");
    await assert.rejects(observe(), /unexpected-observing-state/);
    await writeFile(join(path, "places.json"), empty);
  }
  for (const file of [join(desktop, "desktop-session.lock"), join(marker, "../extra"), join(approved.data, "mcp")]) {
    await writeFile(file, "held");
    await assert.rejects(observe(), /interrupted-lock-present|stop-session-remains|unexpected-mcp-state/);
    await rm(file);
  }
  await writeFile(witness, body + "0".repeat(64) + "\n");
  await assert.rejects(observe(), /stop-witness-binding/);
  await writeFile(witness, body + backendHash(body) + "\n");
  const browser = join(desktop, "browser-session");
  await rename(browser, browser + "-saved");
  await assert.rejects(observe(), { code: "ENOENT" });
  await mkdir(browser);
  await assert.rejects(observe(), /stop-stage-binding/);
  await rm(browser, { recursive: true });
  await rename(browser + "-saved", browser);
  await rename(marker, join(desktop, "saved-marker"));
  await writeFile(marker, content);
  await assert.rejects(observe(), /stop-marker-changed/);
});

test("reopen reconciles the precise session removal failure against the same package and pending state", async t => {
  const { receipt, proof } = forcedStopFixture();
  const offlineGuest = guestOptions(guestArgs("forced-stop-reopen", "--saved-first", "--infer", "--stop-owner"));
  const binding = { schema: 1, operatorConfirmed: true, offlineGuest, savedChoice: "isolated-cuda", savedInference: true,
    buildManifestSha256: offlineGuest.manifest, launcherSha256: offlineGuest.launcher, packagePinsSha256: offlineGuest.packagePins,
    sourceApprovalSha256: "1".repeat(64), appPayloadSha256: "2".repeat(64),
    modelPin: { sha256: "3".repeat(64) }, weatherPin: { sha256: offlineGuest.weather } };
  const nativeReceipt = { ...receipt, nativeStageHex: Buffer.from("session-remove").toString("hex"), nativeCode: 32 };
  const { observe } = await pendingStopFixture(t);
  const data = await observe();
  const first = { ...binding, ...proof, originalCpuStage: data.stageIdentity, scope: "packaged-saved-forced-stop", passed: true,
    spawnedMs: 0, firstStdoutMs: 1, firstStderrMs: null, stdoutEof: true, stderrEof: true,
    exit: { code: 1, signal: null, ms: 5 }, close: { code: 1, signal: null, ms: 6 },
    jobCleanup: "empty-observed", residualState: "retry-pending", data,
    application: { ownerStop: true, originalJobEmpty: true }, nativeReceipt,
    nativeFailure: { stage: "session-remove", code: 32 }, stderrHex: "",
    stdoutHex: Buffer.from('{"type":"desktop-launcher-ready","protocol":1}\n' + JSON.stringify(nativeReceipt) + "\n").toString("hex") };
  const next = { ...binding, scope: "packaged-saved-reopen", savedInferenceRetry: true,
    spawnedMs: null, firstStdoutMs: null, firstStderrMs: null, stdoutEof: false, stderrEof: false,
    readyMs: null, nativeReceiptMs: null, firstFailure: null, frames: [], exit: null, close: null,
    forced: false, killReturned: null, cleanupUnknown: false, jobCleanup: "not-started", passed: false };
  validateCpuFirstRun(first, next, data);
  assert.throws(() => validateForcedStop(nativeReceipt, offlineGuest.launcher, proof), /forced-stop-native-proof/);
  for (const mutation of [{ nativeReceipt: receipt }, { nativeReceipt: { ...nativeReceipt, nativeCode: 5 } },
    { nativeReceipt: { ...nativeReceipt, activeProcesses: 1 } }, { nativeReceipt: { ...nativeReceipt, nativeStageHex: "" } },
    { jobCleanup: "unknown" }, { residualState: "no-retained-stage" }, { originalCpuStage: "9".repeat(64) },
    { savedInferenceRetry: true }, { savedChoice: "isolated-cpu" }, { launcherSha256: "9".repeat(64) },
    { offlineGuest: { ...offlineGuest, attempt: cancelledJobId } }, { stdoutHex: "" }, { savedMcpSession: true }]) {
    assert.throws(() => validateCpuFirstRun({ ...first, ...mutation }, next, data));
  }
  assert.throws(() => validateCpuFirstRun(first, next, { ...data, markerIdentity: "5".repeat(64) }), /cpu-first-cleanup/);
});
