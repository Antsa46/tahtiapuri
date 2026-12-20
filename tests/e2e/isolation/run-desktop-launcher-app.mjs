// Dedicated cold-start app pilot. The reviewed build selects manual window
// close or one of its fixed synthetic fixtures. No remote debugging.
// The native owner, not this Node runner, proves the original Job is empty.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import timers, { setTimeout as delay } from "node:timers/promises";

const digestPattern = /^[a-f0-9]{64}$/;
const leafPattern = /^desktop-app-[a-f0-9]{32}$/;
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const coldBootDeadlineMs = 100_000;
const cpuPilotDeadlineMs = 310_000;
const cleanupGraceMs = 2_000;
const stdoutLimit = 40_960;
const stderrLimit = 8_192;
const captureLimit = 8_192;
const identity = ["dev", "ino", "size", "mtimeMs", "ctimeMs", "nlink"];
const cpuModelPath = "model/Qwen3-4B-Q4_K_M.gguf";
const cpuModelBytes = 2_497_280_256;
const cpuModelSha256 = "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5";

const mcpCloseMarker = "packaged-mcp-close";
const mcpCloseText = "close-active-mcp\n";
const mcpSetupMs = 50_000;

function requireValue(condition, stage) {
  if (!condition) throw new Error(stage);
}

function exact(value, expected) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, field]) => Object.hasOwn(value, key) && value[key] === field);
}

async function directory(path, stage) {
  const stat = await fs.lstat(path);
  requireValue(stat.isDirectory() && !stat.isSymbolicLink() && await fs.realpath(path) === path, stage);
}

async function snapshot(path, maximumBytes, stage, captureId = false) {
  const options = captureId ? { bigint: true } : undefined;
  const initial = await fs.lstat(path, options);
  requireValue(initial.isFile() && !initial.isSymbolicLink() && initial.nlink === (captureId ? 1n : 1)
    && (!captureId || initial.ino > 0n)
    && initial.size > 0 && initial.size <= maximumBytes && await fs.realpath(path) === path, stage);
  const same = other => identity.every(field => initial[field] === other[field]) &&
    (!captureId || initial.ctimeNs === other.ctimeNs && initial.mtimeNs === other.mtimeNs);
  const file = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    requireValue(same(await file.stat(options)), stage);
    const bytes = Buffer.alloc(Number(initial.size));
    let count = 0;
    while (count < bytes.length) {
      const { bytesRead } = await file.read(bytes, count, bytes.length - count, count);
      if (!bytesRead) break;
      count += bytesRead;
    }
    requireValue(count === bytes.length && same(await file.stat(options))
      && same(await fs.lstat(path, options)) && await fs.realpath(path) === path, stage);
    return { bytes, sha256: createHash("sha256").update(bytes).digest("hex"), same,
      ...(captureId ? { fileId: initial.dev + ":" + initial.ino } : {}) };
  } finally {
    await file.close();
  }
}

async function verifyCpuWeights(build, model, profile) {
  requireValue(exact(model, { path: cpuModelPath, bytes: cpuModelBytes, sha256: cpuModelSha256 })
    && profile?.bytes === model.bytes && profile.sha256 === model.sha256, "cpu-model-pins");
  const preflightMs = 60_000;
  const deadline = performance.now() + preflightMs;
  const signal = AbortSignal.timeout(preflightMs);
  const requireLive = () => requireValue(!signal.aborted && performance.now() < deadline, "cpu-model-preflight-deadline");
  const modelDirectory = join(build, "model");
  await directory(modelDirectory, "cpu-model-directory");
  const entries = await fs.readdir(modelDirectory);
  requireValue(entries.length === 1 && entries[0] === "Qwen3-4B-Q4_K_M.gguf", "cpu-model-directory-members");
  const path = join(build, cpuModelPath);
  const before = await fs.lstat(path);
  requireValue(before.isFile() && !before.isSymbolicLink() && before.nlink === 1
    && before.size === model.bytes && await fs.realpath(path) === path, "cpu-model-file");
  const same = other => identity.every(field => other[field] === before[field]);
  requireLive();
  const file = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    requireValue(same(await file.stat()), "cpu-model-opened-identity");
    requireLive();
    const digest = createHash("sha256");
    let size = 0;
    for await (const chunk of file.createReadStream({ autoClose: false, highWaterMark: 1024 * 1024, signal })) {
      requireLive();
      size += chunk.length;
      requireValue(size <= model.bytes, "cpu-model-size");
      digest.update(chunk);
    }
    requireValue(size === model.bytes && digest.digest("hex") === model.sha256
      && same(await file.stat()) && same(await fs.lstat(path)) && await fs.realpath(path) === path, "cpu-model-digest");
  } finally { await file.close(); }
  requireLive();
  return Object.freeze({ ...model });
}

function readObject(bytes) {
  let result;
  try { result = JSON.parse(decoder.decode(bytes)); }
  catch { throw new Error("invalid-json"); }
  requireValue(result !== null && typeof result === "object" && !Array.isArray(result), "expected-json-object");
  return result;
}

function nativeFailure(record) {
  if (!record || record.type !== "desktop-launcher-receipt" || record.protocol !== 1) return null;
  let stage = "unrecognized-native-stage";
  if (typeof record.nativeStageHex === "string" && /^(?:[a-f0-9]{2}){0,96}$/.test(record.nativeStageHex)) {
    const decoded = Buffer.from(record.nativeStageHex, "hex").toString("ascii");
    if (/^[a-z0-9-]{1,96}$/.test(decoded)) stage = decoded;
    else if (decoded === "") stage = null;
  }
  return { stage, code: Number.isSafeInteger(record.nativeCode) && record.nativeCode >= 0
    && record.nativeCode <= 0xffffffff ? record.nativeCode : null };
}

const mcpCases = new Map([
  ["--cpu-mcp", { backend: "cpu", outcome: "completed" }],
  ["--cpu-mcp-cancel", { backend: "cpu", outcome: "cancelled" }],
  ["--cuda-mcp", { backend: "cuda", outcome: "completed" }],
  ["--cuda-mcp-cancel", { backend: "cuda", outcome: "cancelled" }],
]);

export function savedTestChoice(sdk, hasIsolatedCuda, requested) {
  if (requested === "--ordinary-cuda") {
    requireValue(sdk === "combined", "saved-cuda-without-ordinary-sdk");
    return "ordinary-cuda";
  }
  if (sdk && !requested) return "ordinary-cpu";
  requireValue(hasIsolatedCuda, "saved-cuda-without-runtime");
  return "isolated-cuda";
}

export function savedInferenceKind(saved, extra, requestCuda) {
  if (!saved || extra.length !== 1) return undefined;
  if (extra[0] === "--infer") return "single";
  if (extra[0] === "--infer-retry" && requestCuda === "--isolated-cuda") return "retry";
  return undefined;
}

// The guest owner verifies isolation and the standard account before invoking
// this runner. Never select the guest path from a package or its manifest.
const guestId = "tahtiapuri-desktop-launcher-app-attempt-forecast-v1";
const cpuCudaScenario = "isolated-cpu-cuda-reopen";
const stopReopenScenario = "forced-stop-reopen";
const cudaStopScenario = "forced-stop-cuda";
const cudaStopScope = "packaged-saved-forced-stop-cuda";
const stopScenarios = new Set(["forced-stop", stopReopenScenario, cudaStopScenario]);
export function offlineGuestOptions(args, root, account) {
  if (args[0] !== "--offline-guest") return undefined;
  const [, attempt, scenario, launcher, packagePins, entry, weather, sdk, leaf, manifest, mode, ...extra] = args;
  requireValue(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(attempt) &&
    leafPattern.test(leaf) && [manifest, launcher, packagePins, entry, weather, sdk].every(pin => digestPattern.test(pin)),
  "offline-guest-pins");
  const user = "TafX" + attempt.replaceAll("-", "").slice(0, 12);
  requireValue(account.username.toLowerCase() === user.toLowerCase() &&
    root.toLowerCase() === ("C:\\Users\\" + user).toLowerCase() && account.homedir.toLowerCase() === root.toLowerCase(),
  "offline-guest-account");
  const first = mode === "--saved-first";
  const guest = { attempt, scenario, launcher, packagePins, entry, weather, sdk, leaf, manifest };
  if (scenario === "isolated-start-close") {
    requireValue(first && extra.length === 0, "offline-guest-case");
    return guest;
  }
  if (scenario === "isolated-cpu-retry" || scenario === "isolated-cpu-reopen") {
    const reopen = scenario === "isolated-cpu-reopen" && mode === "--saved-reopen";
    requireValue((first || reopen) && extra.length === 1 && extra[0] === "--infer-retry", "offline-guest-case");
    return guest;
  }
  const expected = scenario === "same-isolated-retry" || scenario === cpuCudaScenario ? ["--infer-retry"]
    : scenario === "owner-reopen" ? ["--infer", first ? "--disconnect-owner" : "--after-disconnect"]
    : scenario === stopReopenScenario && !first ? ["--infer-retry"]
    : first && stopScenarios.has(scenario) ? ["--infer", "--stop-owner"]
    : scenario === "missing-model" && first ? ["--infer"]
    : scenario === "mcp-session" && first ? ["--mcp-session"] : undefined;
  requireValue((first || mode === "--saved-reopen") && expected && extra.length === expected.length + 1 &&
    expected.every((flag, i) => extra[i] === flag) && extra.at(-1) === "--isolated-cuda", "offline-guest-case");
  return guest;
}

export async function verifyFirstPreference(build, required, cudaStop = false) {
  const state = join(build, "desktop-state");
  if (required || cudaStop) await directory(state, "desktop-state-directory");
  await requireAbsent(join(state, "model-execution.v1"), "unexpected-first-setting");
  // Only the single CUDA Stop starts with the isolated CUDA preference.
  try {
    const legacy = await snapshot(join(build, "model-execution.v1"), 32, "legacy-test-choice");
    requireValue(legacy.bytes.equals(Buffer.from(cudaStop ? "isolated-cuda\n" : "isolated-cpu\n")), "legacy-test-choice");
  } catch (error) {
    if (required || cudaStop || error.code !== "ENOENT") throw error;
  }
}

export function checkGuestPackage(guest, value, mainPin, main, weatherPin, sdkDigest, combinedRuntime) {
  requireValue(value.id === guestId && combinedRuntime && value.launcher.sha256 === guest.launcher &&
    value.package.sha256 === guest.packagePins && value.ordinaryCuda?.manifestSha256 === guest.sdk &&
    sdkDigest === guest.sdk && weatherPin.sha256 === guest.weather && main.sha256 === guest.entry &&
    exact(mainPin, { path: "electron-main.mjs", bytes: main.bytes.length, sha256: guest.entry }),
  "offline-guest-package");
}

async function verifyBuild(root, leaf, approvedDigest, mode, inferSaved, requestCuda, savedMcp, savedRetry, recoverOwner, guest) {
  const native = join(root, "TahtiapuriNative");
  const build = join(native, leaf);
  for (const path of [root, native, build]) await directory(path, "build-path");
  const manifest = await snapshot(join(build, "build-manifest.json"), 65_536, "build-receipt-file");
  requireValue(manifest.sha256 === approvedDigest, "build-receipt-digest");
  const value = readObject(manifest.bytes);
  const ids = {
    "--saved-first": "tahtiapuri-desktop-launcher-app-saved-execution-v1",
    "--saved-reopen": "tahtiapuri-desktop-launcher-app-saved-execution-v1",
    "--operator-present": "tahtiapuri-desktop-launcher-app-pilot-v1",
    "--auto-close": "tahtiapuri-desktop-launcher-app-auto-close-v1",
    "--cpu-retry": "tahtiapuri-desktop-launcher-app-cpu-retry-v1",
    "--cuda-retry": "tahtiapuri-desktop-launcher-app-cuda-retry-v1",
    "--cuda": "tahtiapuri-desktop-launcher-app-cuda-v1",
    "--cpu": "tahtiapuri-desktop-launcher-app-cpu-v1",
    "--mcp": "tahtiapuri-desktop-launcher-app-mcp-v1",
  };
  const mcpCase = mcpCases.get(mode);
  const expectedId = mcpCase ? `tahtiapuri-desktop-launcher-app-${mcpCase.backend}-mcp-v1` : ids[mode];
  const saved = mode === "--saved-first" || mode === "--saved-reopen";
  const sharedForecast = saved && value.id === "tahtiapuri-desktop-launcher-app-saved-forecast-v1";
  requireValue(value.schema === 1 && (guest ? value.id === guestId : value.id === expectedId || sharedForecast)
    && value.scope === "compile-only" && value.compileExitCode === 0 && value.data === "data"
    && value.launcher?.path === "desktop-launcher.exe" && value.package?.path === "package"
    && value.package.manifest === "package-pins.json" && digestPattern.test(value.sourceApprovalSha256)
    && digestPattern.test(value.appPayloadSha256) && digestPattern.test(value.launcher.sha256) && digestPattern.test(value.package.sha256),
  "build-receipt-fields");
  if (savedMcp) requireValue((guest || sharedForecast) && mode === "--saved-first", "saved-mcp-package");
  const launcher = join(build, value.launcher.path);
  const executable = await snapshot(launcher, 32 * 1024 * 1024, "launcher-file");
  requireValue(executable.sha256 === value.launcher.sha256 && executable.bytes.length === value.launcher.bytes
    && executable.bytes[0] === 0x4d && executable.bytes[1] === 0x5a, "launcher-digest");
  const pins = await snapshot(join(build, value.package.manifest), 131_072, "package-pins-file");
  requireValue(pins.sha256 === value.package.sha256, "package-pins-digest");
  const pinSet = readObject(pins.bytes);
  requireValue(pinSet.schema === 1 && Array.isArray(pinSet.files) && pinSet.files.length >= 5
    && pinSet.files.length <= 256, "package-pins-shape");
  const names = new Map();
  let packageBytes = 0;
  const cuda = mode === "--cuda" || mode === "--cuda-retry" || mcpCase?.backend === "cuda";
  const combinedRuntime = pinSet.files.some(entry => entry?.path === "native/model-cuda/runtime.json");
  requireValue(!cuda || combinedRuntime, "cuda-mode-without-runtime");
  let cudaLibraries = 0;
  const cudaDirectory = "native/model-cuda/bin/";
  const cudaNames = new Set(["cublas64_12.dll","cublasLt64_12.dll","cudart64_12.dll","ggml-base.dll",
    "ggml-cpu-x64.dll","ggml-cuda.dll","ggml.dll","libomp.dll","llama.dll","msvcp140.dll","vcruntime140.dll","vcruntime140_1.dll"]);
  let cudaBytes = 0;
  for (const entry of pinSet.files) {
    const cudaLibrary = combinedRuntime && typeof entry?.path === "string" && entry.path.startsWith(cudaDirectory)
      && cudaNames.has(entry.path.slice(cudaDirectory.length));
    if (cudaLibrary) { cudaLibraries++; cudaBytes += entry.bytes; }
    requireValue(entry && typeof entry.path === "string" && entry.path.length <= 240
      && entry.path.split("/").every(part => part === "@tahtiapuri" || /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) && !part.endsWith("."))
      && !names.has(entry.path.toLowerCase()) && digestPattern.test(entry.sha256)
      && Number.isSafeInteger(entry.bytes) && entry.bytes > 0 && (cudaLibrary || entry.bytes <= 268_435_456
        && (packageBytes += entry.bytes) <= 671_088_640), "package-pin");
    names.set(entry.path.toLowerCase(), entry);
  }
  requireValue(!combinedRuntime || (cudaLibraries === 12 && cudaBytes === 1_189_005_728), "cuda-package-library-count");
  const packageRoot = join(build, "package");
  const data = join(build, "data");
  for (const path of [packageRoot, join(packageRoot, "electron"), data]) await directory(path, "package-path");
  for (const path of ["node.exe", "launch.mjs", "electron-main.mjs", "package.json", "electron/electron.exe"]) {
    const entry = names.get(path);
    const file = join(packageRoot, path);
    const info = await fs.lstat(file);
    requireValue(entry?.path === path && info.isFile() && !info.isSymbolicLink() && info.nlink === 1
      && info.size === entry.bytes && await fs.realpath(file) === file, "package-required-file");
  }
  const ordinaryCpu = Object.hasOwn(value, "ordinaryCpu");
  if (ordinaryCpu) requireValue(saved && exact(value.ordinaryCpu, { path: "ordinary-cpu-sdk",
    manifestSha256: "5f8086922de9cd4bc90660410f2dcc5f7f7f0c8eca0e061115adac671edab17b" }), "ordinary-sdk-receipt");
  const ordinaryCuda = Object.hasOwn(value, "ordinaryCuda");
  if (ordinaryCuda) requireValue(saved && !ordinaryCpu && exact(value.ordinaryCuda, { path: "ordinary-sdk",
    manifestSha256: "da331bb9629a6aa0502e87dc8d8356d58535114e75714f20a4e0d6d4887870f1" }), "ordinary-cuda-sdk-receipt");
  const sdk = ordinaryCuda ? "combined" : ordinaryCpu ? "cpu" : undefined;
  const startClose = guest?.scenario === "isolated-start-close";
  // All pairs start from the CPU delivery. savedChoice is the preference
  // expected after the first window closes and throughout the second run.
  const stopPair = guest?.scenario === stopReopenScenario;
  const cudaStop = guest?.scenario === cudaStopScenario;
  const resumeStop = stopPair && mode === "--saved-reopen";
  const cpuToCuda = guest?.scenario === cpuCudaScenario || resumeStop;
  const cpuReopen = guest?.scenario === "isolated-cpu-reopen" || cpuToCuda;
  const cpuRetry = guest?.scenario === "isolated-cpu-retry" || cpuReopen;
  const savedChoice = startClose || (cpuRetry && !cpuToCuda) ? "isolated-cpu"
    : saved ? savedTestChoice(sdk, combinedRuntime, requestCuda) : undefined;
  let firstInterruption, firstCpuDigest;
  if (mode === "--saved-reopen") {
    if (cpuReopen) await directory(join(build, "app-run-first"), "first-run-directory");
    const result = await snapshot(join(build, "app-run-first/result.json"), 131072, "first-result");
    const first = readObject(result.bytes);
    if (cpuReopen) firstCpuDigest = result.sha256;
    if (guest) requireValue(exact(first.offlineGuest, guest), "offline-guest-first-run");
    const scope = resumeStop ? "packaged-saved-forced-stop" : recoverOwner ? "packaged-saved-owner-eof" : "packaged-saved-first";
    requireValue(first.scope === scope && first.passed === true && first.savedChoice === savedChoice && (first.savedInference === true) === inferSaved
      && (resumeStop ? !Object.hasOwn(first, "savedInferenceRetry") : (first.savedInferenceRetry === true) === savedRetry)
      && first.buildManifestSha256 === approvedDigest, "first-run-unproved");
    if (recoverOwner) {
      validateNative(first.nativeReceipt, executable.sha256, 16, 2 * 1024 ** 3, true);
      requireValue(first.jobCleanup === "empty-observed" && !first.forced && first.close?.code === 1 &&
        first.data?.browserProfileRemoved === true && first.data.sessionLockRemoved === true &&
        first.data.mcpRootAbsent === true, "previous-interruption-unverified");
      firstInterruption = first.data;
    }
  } else requireValue((await fs.readdir(data)).length === 0, "data-not-empty");
  if (saved) {
    if (mode === "--saved-first") await verifyFirstPreference(build, startClose || cpuRetry || stopPair, cudaStop);
    if (!resumeStop) await requireAbsent(join(build, "desktop-state", "browser-session"), "browser-profile-present");
    await requireAbsent(join(build, "desktop-state", "desktop-session.lock"), "session-owner-present");
  }
  const approvalPath = "desktop-app-approval.json";
  const approvalFile = await snapshot(join(packageRoot, approvalPath), 16_384, "app-approval-file");
  requireValue(names.get(approvalPath)?.sha256 === approvalFile.sha256
    && names.get(approvalPath)?.bytes === approvalFile.bytes.length, "app-approval-pin");
  const approval = readObject(approvalFile.bytes);
  const weatherPath = "native/weather/desktop-fmi-worker.exe";
  const weatherImage = await snapshot(join(packageRoot, weatherPath), 512 * 1024, "weather-image-file");
  const weatherPin = { bytes: weatherImage.bytes.length, sha256: weatherImage.sha256 };
  requireValue(approval.schema === (combinedRuntime ? 3 : 2) && exact(approval.weather, weatherPin) &&
    exact(names.get(weatherPath), { path: weatherPath, ...weatherPin }), "weather-approval-pin");
  if (guest) {
    const main = await snapshot(join(packageRoot, "electron-main.mjs"), 65_536, "offline-guest-entry");
    const sdkFile = await snapshot(join(build, "sdk-manifest.json"), 131_072, "offline-guest-sdk");
    checkGuestPackage(guest, value, names.get("electron-main.mjs"), main, weatherPin, sdkFile.sha256, combinedRuntime);
  }
  const backendPath = "native/backend/runtime-descriptor.json";
  const backend = await snapshot(join(packageRoot, backendPath), 65_536, "backend-descriptor-file");
  requireValue(names.get(backendPath)?.sha256 === backend.sha256
    && names.get(backendPath)?.bytes === backend.bytes.length, "backend-descriptor-pin");
  const descriptor = readObject(backend.bytes);
  requireValue(descriptor.schema === 1 && descriptor.protocol === 2
    && descriptor.id === "tahtiapuri-native-backend-v2" && digestPattern.test(descriptor.package?.digest),
  "backend-descriptor-fields");
  if (combinedRuntime) {
    const path = "native/model-cuda/runtime.json";
    const manifest = await snapshot(join(packageRoot, path), 65_536, "cuda-model-runtime");
    requireValue(names.get(path)?.sha256 === manifest.sha256 && exact(approval.cuda, { manifestSha256: manifest.sha256 })
      && readObject(manifest.bytes).id === "tahtiapuri-native-cuda-v1", "cuda-model-runtime-pin");
  }
  const retry = mode === "--cpu-retry" || mode === "--cuda-retry";
  const mcpModel = mcpCase?.outcome;
  const cpuModel = (mode === "--cpu" || cuda || retry || mcpModel || saved) ? await verifyCpuWeights(build, value.model, approval.cpu?.profile) : undefined;
  requireValue(cpuModel || !Object.hasOwn(value, "model"), "unexpected-model-provision");
  return { build, launcher, data, weatherPin, cpuModel, retry, cuda, saved, ordinarySdk: Boolean(sdk), savedChoice, inferSaved, savedRetry, reopen: mode === "--saved-reopen", backendPackageDigest: descriptor.package.digest,
    startClose, cpuRetry, exerciseMcp: mode === "--mcp" || !!mcpModel || savedMcp, savedMcp, mcpModel, sourceApprovalSha256: value.sourceApprovalSha256, appPayloadSha256: value.appPayloadSha256,
    firstInterruption, cpuReopen, cpuToCuda, stopPair, cudaStop, firstCpuDigest, launcherIdentity: executable.same, launcherSha256: executable.sha256, pinsSha256: pins.sha256 };
}

function validateApp(hex, supervisorStop = false) {
  const expectedExit = supervisorStop ? 1 : 0;
  requireValue(typeof hex === "string" && hex.length <= captureLimit * 2
    && /^(?:[a-f0-9]{2})+$/.test(hex), "app-capture");
  const bytes = Buffer.from(hex, "hex");
  requireValue(/^[^\r\n]+\r?\n$/.test(decoder.decode(bytes)), "app-line");
  const result = readObject(bytes);
  const { exit, close, stdoutBytes, stderrBytes, ...state } = result;
  requireValue(exact(state, {
    type: "packaged-electron-owner", protocol: 1, spawned: true, admitted: true, ready: true,
    disconnected: true, stdoutEof: true, stderrEof: true, forced: false, stage: supervisorStop ? "supervisor-stop" : null,
  }) && exact(exit, { code: expectedExit, signal: null }) && exact(close, { code: expectedExit, signal: null })
    && [stdoutBytes, stderrBytes].every(count => Number.isSafeInteger(count) && count >= 0 && count <= 65_536),
  "app-terminal-proof");
  return result;
}

async function requireAbsent(path, stage) {
  let absent = false;
  try { await fs.lstat(path); }
  catch (error) { if (error.code !== "ENOENT") throw error; absent = true; }
  requireValue(absent, stage);
}

async function requireRecoveryComplete(build) {
  const state = join(build, "desktop-state");
  await requireAbsent(join(state, "model-stage.v1"), "model-stage-after-close");
  await requireAbsent(join(state, "model-stop.v1"), "model-stop-after-close");
}

export async function validateModelReply(data, retry, cuda) {
  const backend = cuda ? "cuda" : "cpu";
  const modelReplyFile = `packaged-${backend}-result.json`;
  const receipt = await snapshot(join(data, modelReplyFile), retry ? 2048 : 1024, "cpu-response-file");
  requireValue(/^[^\r\n]+\n$/.test(decoder.decode(receipt.bytes)), "cpu-response-encoding");
  const record = readObject(receipt.bytes);
  const { jobId, text, info } = record;
  const shape = { type: `packaged-desktop-${backend}-result`, protocol: retry ? (cuda ? 3 : 2) : 1, jobId, text, info };
  if (retry) {
    const { cancelledJobId, terminals } = record;
    requireValue(typeof cancelledJobId === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(cancelledJobId)
      && cancelledJobId !== jobId && Array.isArray(terminals) && terminals.length === 2, "cpu-retry-jobs");
    const base = { launched: true, passed: true, jobEmpty: true, profileDeleted: true, watchdogReason: 0,
      failure: "", nativeErrorCode: 0, brokerExitCode: 0 };
    requireValue(exact(terminals[0], { ...base, ...(cuda ? { jobId: cancelledJobId } : {}), publicError: "CANCELLED", decodeAborted: true })
      && exact(terminals[1], { ...base, ...(cuda ? { jobId } : {}), publicError: null, decodeAborted: false }), "cpu-retry-native-receipts");
    Object.assign(shape, { cancelledJobId, terminals });
  }
  requireValue(exact(record, shape)
    && typeof jobId === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(jobId)
    && typeof text === "string" && /^Jupiter\.?$/.test(text) && info !== null && typeof info === "object"
    && exact(info, { backend, gpuLayers: cuda ? 2 : 0, contextSize: 4096, engineVersion: `llama.cpp-v0.9.0-${backend}`,
      modelId: "qwen3-4b-q4-k-m", loadMs: info.loadMs, generationMs: info.generationMs })
    && [info.loadMs, info.generationMs].every(value => Number.isFinite(value) && value >= 0), "cpu-response-content");
  return { replySha256: receipt.sha256, ...(retry ? { nativeDecodeAborted: true, secondReplyCompleted: true } : {}) };
}

const mcpModelMarker = { completed: "probe-completed\n", cancelled: "cancel-active-probe\n" };
const mcpPeerClosed = "packaged-mcp-peer-closed";
const mcpPeerClosedText = "mcp-peer-closed\n";

async function publishMarker(path, content) {
  await requireAbsent(path, "mcp-marker-already-published");
  await fs.writeFile(path + ".pending", content, { flag: "wx" });
  await fs.rename(path + ".pending", path);
}

// Wait from the previous reply, including the first observation after
// cancellation. Recheck the monotonic clock when a timer wakes up early.
async function waitForStatusPoll() {
  const until = performance.now() + 500;
  for (;;) {
    const remaining = until - performance.now();
    if (remaining <= 0) return;
    await timers.setTimeout(Math.ceil(remaining));
  }
}

async function exerciseMcpModel(peer, expected, backend) {
  const prompt = expected === "completed" ? "Vastaa vain yhdellä sanalla: Jupiter" : "Kuvaile Jupiterin kuita.";
  const target = expected === "completed" ? "completed" : "running";
  const deadline = performance.now() + 190_000;
  const submitted = await peer.submitProbe(prompt, backend);
  const jobId = submitted?.job?.id;
  requireValue(submitted?.ok === true && typeof jobId === "string" &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(jobId), "mcp-model-submit");
  let computing = false;
  while (performance.now() < deadline) {
    await waitForStatusPoll();
    if (performance.now() >= deadline) break;
    const result = await peer.getProbe(jobId);
    const job = result?.job;
    requireValue(result?.ok === true && job?.id === jobId, "mcp-model-identity");
    if (job.state === "running") computing = true;
    if (job.state === target) {
      if (expected === "completed") {
        const { info } = job;
        requireValue(job.error === null && typeof job.text === "string" && /^Jupiter\.?$/.test(job.text)
          && info !== null && typeof info === "object"
          && exact(info, { backend, gpuLayers: backend === "cuda" ? 2 : 0, contextSize: 4096, engineVersion: `llama.cpp-v0.9.0-${backend}`,
            modelId: "qwen3-4b-q4-k-m", loadMs: info.loadMs, generationMs: info.generationMs })
          && [info.loadMs, info.generationMs].every(value => Number.isFinite(value) && value >= 0), "mcp-model-answer");
        return { jobId, completed: true, modelId: info.modelId, computingObserved: computing };
      }
      return { jobId, completed: false, computingObserved: true };
    }
    requireValue(["queued", "loading", "running"].includes(job.state), "mcp-model-failed");
  }
  throw new Error("mcp-model-deadline");
}

export async function cancelAndRepeatProbe(peer) {
  const running = await exerciseMcpModel(peer, "cancelled", "cpu");
  const cancelled = await peer.cancelProbe(running.jobId);
  await waitForStatusPoll();
  const observed = await peer.getProbe(running.jobId);
  for (const result of [cancelled, observed]) {
    requireValue(result?.ok === true && result.job?.id === running.jobId &&
      result.job.state === "cancelled" && result.job.error === "CANCELLED" &&
      result.job.text === "", "mcp-model-cancel");
  }
  await waitForStatusPoll();
  const engineVersionAfterCancellation = await peer.verifyEngineVersion(null);
  const next = await exerciseMcpModel(peer, "completed", "cpu");
  requireValue(next.jobId !== running.jobId, "mcp-model-reused");
  return { ...next, cancelledJobId: running.jobId, cancelledWhileRunning: true, engineVersionAfterCancellation };
}

async function verifyMcpThroughClose(approved, evidence) {
  let stage = "mcp-test-support";
  let peer;
  try {
    const { openNativeMcpPeer, withinNativeCase } = await import("./native-mcp-peer.ts");
    stage = "mcp-bootstrap";
    const control = join(approved.data, "mcp", "main-bootstrap.bin");
    const deadline = performance.now() + mcpSetupMs;
    for (;;) {
      requireValue(performance.now() < deadline, "mcp-bootstrap-deadline");
      const info = await fs.lstat(control).catch(error => {
        if (error.code !== "ENOENT") throw error;
      });
      if (info) {
        requireValue(info.isFile() && !info.isSymbolicLink() && info.nlink === 1 && await fs.realpath(control) === control,
          "mcp-bootstrap-identity");
        break;
      }
      await delay(100);
    }
    stage = "mcp-status";
    peer = openNativeMcpPeer(join(approved.build, "package", "native", "mcp"), control);
    const remaining = deadline - performance.now();
    requireValue(remaining > 0, "mcp-status-deadline");
    const initialEngineVersion = await withinNativeCase(peer.verifyStatus(), remaining, "packaged MCP status");
    peer.requireOpen();
    const backend = approved.cuda && !approved.savedMcp ? "cuda" : "cpu";
    let model;
    if (approved.savedMcp) {
      stage = "mcp-model-cancel-retry";
      model = await cancelAndRepeatProbe(peer);
    } else if (approved.mcpModel) {
      stage = "mcp-model";
      try { model = await exerciseMcpModel(peer, approved.mcpModel, backend); }
      catch (error) {
        if (typeof error?.message === "string" && /^mcp-model-[a-z]+$/.test(error.message)) stage = error.message;
        throw error;
      }
    }
    if (model?.completed) {
      stage = "mcp-model-version";
      await waitForStatusPoll();
      model.engineVersion = await peer.verifyEngineVersion(`llama.cpp-v0.9.0-${backend}`);
    }
    stage = "mcp-close-marker";
    const marker = join(approved.data, mcpCloseMarker);
    peer.requireOpen();
    await publishMarker(marker, approved.mcpModel ? mcpModelMarker[approved.mcpModel] : mcpCloseText);
    stage = "mcp-original-close";
    const terminal = await peer.verifyClose(approved.mcpModel ? 35_000 : 15_000);
    if (approved.mcpModel || approved.savedMcp) await publishMarker(join(approved.data, mcpPeerClosed), mcpPeerClosedText);
    return { toolsVerified: true, connectedBeforeClose: true, initialEngineVersion, ...terminal, ...(model ? { model } : {}) };
  } catch {
    let cleanupUnproved = false;
    if (peer) {
      try { await peer.closeAfterFailure(); }
      catch { cleanupUnproved = true; }
    }
    evidence.mcpFailure = { stage, cleanupUnproved, original: peer?.observe() ?? null };
    throw new Error(stage);
  }
}

// Observe only the terminal and interrupted subset of backend-journal-codec.h.
// The native recovery owner still verifies Windows identities and the derived SID.
async function readBackendState(approved, interrupted, pendingRun) {
  const data = approved.data;
  for (const path of [data, join(data, "backend-state"), join(data, "backend-state/control")])
    await directory(path, "backend-control-directory");
  const journal = await snapshot(join(data, "backend-state/control/recovery.journal"), 4096, "backend-journal");
  requireValue([...journal.bytes].every(byte => byte === 10 || byte >= 32 && byte <= 126)
    && journal.bytes.at(-1) === 10, "backend-journal-encoding");
  const lines = journal.bytes.toString("ascii").slice(0, -1).split("\n");
  requireValue(lines.length === 18 && lines[0] === "TAHTIAPURI_BACKEND_JOURNAL_V2"
    && lines[1] === approved.backendPackageDigest && digestPattern.test(lines[17])
    && lines[17] === createHash("sha256").update(journal.bytes.subarray(0, journal.bytes.length - 65)).digest("hex"),
  "backend-journal-binding");
  const marker = await snapshot(join(data, "backend-state/control/owner.marker"), 1024, "backend-owner");
  requireValue([...marker.bytes].every(byte => byte === 10 || byte >= 32 && byte <= 126)
    && marker.bytes.at(-1) === 10, "backend-owner-encoding");
  const owner = marker.bytes.toString("ascii").slice(0, -1).split("\n");
  requireValue(owner.length === 4 && owner[0] === "TAHTIAPURI_BACKEND_STATE_V1"
    && /^S-\d+(?:-\d+)+$/.test(owner[1]) && /^[a-f0-9]{24}$/.test(owner[2]) && /^[a-f0-9]{24}$/.test(owner[3])
    && lines.slice(2, 5).every((value, index) => value === owner[index + 1])
    && lines[5] === "OWNER_SYSTEM_PROTECTED_MEDIUM_V1" && lines[6] === "CREATION_JOB_LIST_GLOBAL_V1",
  "backend-owner-binding");
  const phase = lines[7];
  const pending = pendingRun !== undefined;
  if (pending) requireValue(interrupted && phase === "PROFILE_DELETED" && lines[8] === pendingRun, "stop-backend-session");
  const sessions = join(data, "native-backend/sessions");
  for (const path of [join(data, "native-backend"), sessions]) await directory(path, "backend-sessions-directory");
  const children = await fs.readdir(sessions);
  let sessionDigest = null;
  if (phase === "CLEAN") {
    requireValue(lines[12] === "NONE" && lines[14] === "NONE" &&
      [8, 9, 10, 11, 13, 15, 16].every(index => lines[index] === "-"), "backend-not-clean");
    requireValue(children.length === 0, "backend-sessions-remain");
  } else {
    requireValue(interrupted && (pending || phase === "RUNNING" || phase === "CLOSING"), "backend-not-clean");
    const run = lines[8], identity = lines[11];
    const tag = createHash("sha256").update(owner[1]).digest("hex").slice(0, 16);
    requireValue(/^[a-f0-9]{32}$/.test(run) && /^[a-f0-9]{24}$/.test(identity) &&
      lines[9] === "Global\\Tahtiapuri.Backend." + tag + "." + run &&
      lines[10] === "tahtiapuri.backend." + tag.slice(0, 8) + "." + run &&
      lines[12] === (pending ? "DELETED" : "OWNED") && /^S-1-15-2(?:-(?:0|[1-9]\d{0,9})){7}$/.test(lines[13]) &&
      lines[13].split("-").slice(4).every(part => Number(part) <= 0xffffffff) &&
      lines[14] === "RECORDED" && /^[1-9]\d{0,9}$/.test(lines[15]) && Number(lines[15]) <= 0xffffffff &&
      /^[a-f0-9]{16}$/.test(lines[16]) && lines[16] !== "0".repeat(16), "backend-active-record");
    requireValue(children.length === 1 && children[0] === "run-" + run, "backend-session-binding");
    await directory(join(sessions, children[0]), "backend-session-directory");
    const binding = pending
      ? ["TAHTIAPURI_DESKTOP_BACKEND_SESSION_V1", run, identity, lines[15], lines[16], ""].join("\n")
      : run + "\n" + identity;
    sessionDigest = createHash("sha256").update(binding).digest("hex");
  }
  return { backendPhase: phase, ...(pending ? { backendProfile: lines[12], backendProcess: lines[14] } : {}),
    ...(approved.ownerStop || pending ? {
      backendJournalSha256: journal.sha256, backendOwnerSha256: marker.sha256, backendSessionSha256: sessionDigest,
    } : {}) };
}

export async function assertCleanBackend(approved, observed) {
  const clean = await readBackendState(approved, false);
  if (approved.ownerStop || observed !== undefined) {
    requireValue(approved.ownerStop === true && observed && clean.backendJournalSha256 === observed.backendJournalSha256 &&
      clean.backendOwnerSha256 === observed.backendOwnerSha256, "forced-stop-backend-changed");
  }
}

async function savedModelState(data, used) {
  const work = join(data, "native-model");
  if (used) {
    await directory(work, "model-work-directory");
    requireValue((await fs.readdir(work)).length === 0, "model-work-remains");
    return { modelWorkEmpty: true };
  }
  await requireAbsent(work, "unexpected-model-state");
  return { modelStageAbsent: true };
}

async function verifyEmptyPlaces(data) {
  const backendData = join(data, "backend-state/data");
  await directory(backendData, "backend-data-directory");
  // Migration reserves the legacy source and publishes the same empty envelope.
  const state = { revision: 0, places: [], activePlaceId: null };
  const sha256 = createHash("sha256").update(JSON.stringify(state)).digest("hex");
  const empty = Buffer.from(JSON.stringify({ schemaVersion: 1, state, sha256 }) + "\n");
  for (const root of [data, backendData]) {
    const observing = join(root, "observing");
    await directory(observing, "observing-directory");
    const entries = await fs.readdir(observing);
    requireValue(entries.length === 1 && entries[0] === "places.json", "unexpected-observing-members");
    const places = await snapshot(join(observing, "places.json"), 32768, "observing-envelope");
    requireValue(places.bytes.equals(empty), "unexpected-observing-state");
  }
}

export async function validateData(approved, mcpJobId) {
  const data = approved.data;
  await assertCleanBackend(approved);
  let mcp;
  if (approved.exerciseMcp) {
    const controlRoot = join(data, "mcp");
    await directory(controlRoot, "mcp-release-directory");
    const expected = ["native-session-clean-release.bin", "native-session-clean-released.bin",
      "native-session.bin", "native-session.lease"];
    requireValue((await fs.readdir(controlRoot)).sort().join("\n") === expected.join("\n"), "mcp-release-members");
    for (const name of expected) await snapshot(join(controlRoot, name), 65_536, "mcp-release-file");
    const marker = await snapshot(join(data, mcpCloseMarker), 64, "mcp-close-marker");
    requireValue(marker.bytes.equals(Buffer.from(approved.mcpModel ? mcpModelMarker[approved.mcpModel] : mcpCloseText)), "mcp-close-marker-bytes");
    await requireAbsent(join(data, mcpCloseMarker + ".pending"), "mcp-close-pending");
    mcp = { mcpReleaseFilesVerified: true };
  } else {
    await requireAbsent(join(data, "mcp"), "unexpected-mcp-state");
    mcp = { mcpRootAbsent: true };
  }
  const closed = { backendPhase: "CLEAN", backendSessionsEmpty: true, ...mcp };
  if (approved.saved) {
    if (approved.startClose || approved.cpuRetry) {
      const inference = approved.cpuRetry
        ? !approved.startClose && approved.inferSaved === true && approved.savedRetry === true
        : !approved.inferSaved && !approved.savedRetry;
      const choice = approved.cpuToCuda ? "isolated-cuda" : "isolated-cpu";
      requireValue(approved.savedChoice === choice && (!approved.cpuToCuda || approved.cpuReopen) &&
        (!approved.reopen || approved.cpuReopen) &&
        (!approved.cpuReopen || approved.cpuRetry) && inference &&
        !approved.exerciseMcp && !approved.savedMcp && !approved.mcpModel, "unexpected-start-close-mode");
      await directory(join(approved.build, "desktop-state"), "desktop-state-directory");
    }
    await requireAbsent(join(approved.build, "desktop-state", "browser-session"), "browser-profile-after-close");
    await requireAbsent(join(approved.build, "desktop-state", "desktop-session.lock"), "session-lock-after-close");
    await requireRecoveryComplete(approved.build);
    const mode = await snapshot(join(approved.build, "desktop-state", "model-execution.v1"), 32, "saved-choice");
    requireValue(mode.bytes.equals(Buffer.from(approved.savedChoice + "\n")), "saved-choice");
    if (approved.startClose || approved.cpuRetry) {
      await verifyEmptyPlaces(data);
      const model = await savedModelState(data, approved.cpuRetry);
      for (const leaf of ["packaged-cpu-result.json", "packaged-cuda-result.json", mcpCloseMarker, mcpPeerClosed])
        await requireAbsent(join(data, leaf), "unexpected-start-close-output");
      await requireAbsent(join(approved.build, "app-run-first/ui-failed"), "start-close-ui-failed");
      if (approved.reopen) await requireAbsent(join(approved.build, "app-run-reopen/ui-failed"), "reopen-ui-failed");
      return { ...closed, browserProfileRemoved: true, observingEmpty: true, ...model };
    }
    const observing = await snapshot(join(data, "backend-state/data/observing/places.json"), 32768, "saved-observing");
    const envelope = readObject(observing.bytes);
    const state = envelope.state;
    const site = state?.places?.[0];
    requireValue(envelope.schemaVersion === 1 && Array.isArray(state?.places) && state.places.length === 1 &&
      state.revision === 1 && typeof site?.id === "string" && site.id.startsWith("site-") && state.activePlaceId === site.id &&
      site.name === "Synteettinen nollapiste" && site.timeZone === "UTC" &&
      exact(site.observer, { latitudeDeg: 0, longitudeDeg: 0, elevationMeters: 0 }) &&
      envelope.sha256 === createHash("sha256").update(JSON.stringify(state)).digest("hex"), "saved-observing-content");
    const stateProof = { ...closed, browserProfileRemoved: true, observingSha256: observing.sha256 };
    return { ...stateProof, ...await savedModelState(data, approved.inferSaved || approved.savedMcp) };
  }
  if (!approved.cpuModel) {
    await requireAbsent(join(data, "native-model"), "unexpected-model-state");
    await requireAbsent(join(data, "packaged-cpu-result.json"), "unexpected-model-response");
    await requireAbsent(join(data, "packaged-cuda-result.json"), "unexpected-model-response");
    return { ...closed, modelStageAbsent: true };
  }
  const modelWork = join(data, "native-model");
  await directory(modelWork, "model-work-directory");
  requireValue((await fs.readdir(modelWork)).length === 0, "model-work-remains");
  if (!approved.mcpModel) return { ...closed, modelWorkEmpty: true, ...await validateModelReply(data, approved.retry, approved.cuda) };
  const peerClosed = await snapshot(join(data, mcpPeerClosed), 64, "mcp-peer-closed-marker");
  requireValue(peerClosed.bytes.equals(Buffer.from(mcpPeerClosedText)), "mcp-peer-closed-marker-bytes");
  await requireAbsent(join(data, mcpPeerClosed + ".pending"), "mcp-peer-closed-pending");
  const backend = approved.cuda ? "cuda" : "cpu";
  const receipt = await snapshot(join(data, `packaged-${backend}-mcp-result.json`), 2048, "mcp-model-terminal");
  const decodeAborted = validateMcpTerminal(readObject(receipt.bytes), backend, approved.mcpModel, mcpJobId);
  return { ...closed, weatherRefusedWithoutGrant: true, modelWorkEmpty: true, modelTerminalSha256: receipt.sha256, developmentDisabled: true, decodeAborted };
}

export function validateMcpTerminal(parsed, backend, outcome, mcpJobId) {
  const cuda = backend === "cuda";
  const cancelled = outcome === "cancelled";
  requireValue(!cuda || typeof mcpJobId === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(mcpJobId),
    "mcp-model-terminal-job");
  requireValue(exact(parsed, { type: `packaged-${backend}-mcp-terminal`, protocol: cuda ? 3 : 2,
      ...(cuda ? { jobId: mcpJobId } : {}), expected: outcome, terminal: parsed.terminal,
      weather: parsed.weather })
    && exact(parsed.weather, { exit: 77, closed: true, stdoutBytes: 0, stderrBytes: 0 })
    && exact(parsed.terminal, { launched: true, passed: true, jobEmpty: true, profileDeleted: true, watchdogReason: 0,
      failure: "", nativeErrorCode: 0, brokerExitCode: 0, publicError: cancelled ? "CANCELLED" : null, decodeAborted: cancelled }),
  "mcp-model-terminal-evidence");
  return cancelled;
}

export function validateNative(result, approvedImageHash, processLimit, sdkCommitLimit, ownerEof = false) {
  const { stdoutHex, totalProcesses, peakCommitBytes, imageLinks, imageSha256, ...proof } = result;
  const cooperative = ownerEof && proof.terminationRequested === false;
  requireValue(exact(proof, {
    ...(sdkCommitLimit === undefined ? {} : { jobCommitLimit: sdkCommitLimit }),
    type: "desktop-launcher-receipt", protocol: 1, complete: true, normal: !ownerEof, failure: ownerEof ? 5 : 0,
    creation: 3, nodeSignaled: true, nodeExitCode: cooperative ? 1 : ownerEof ? 42 : 0, activeProcesses: 0, stdoutEof: true,
    stderrEof: true, ownerReaderStopped: true, writerStopped: true, watchdogStopped: true,
    terminationRequested: ownerEof && !cooperative, terminationSucceeded: ownerEof && !cooperative, stderrHex: "", nativeStageHex: "", nativeCode: 0,
  }) && Number.isSafeInteger(totalProcesses) && totalProcesses >= 1 && totalProcesses < processLimit
    && Number.isSafeInteger(peakCommitBytes) && peakCommitBytes > 0 && peakCommitBytes < (sdkCommitLimit ?? 2 * 1024 ** 3) * 3 / 4
    && Number.isSafeInteger(imageLinks) && imageLinks === 1 && imageSha256 === approvedImageHash,
  "native-terminal-proof");
  if (cooperative) {
    validateApp(stdoutHex, true);
    return { ownerEof: true, originalJobEmpty: true, cooperative: true };
  }
  if (ownerEof) {
    // The launcher killed its Job before the application could emit a normal close receipt.
    requireValue(typeof stdoutHex === "string" && /^(?:[0-9a-f]{2})*$/.test(stdoutHex), "owner-eof-output");
    return { ownerEof: true, originalJobEmpty: true };
  }
  return validateApp(stdoutHex);
}

// The guest owner checks the UI and original runner process before dispatch.
// Reconcile the first launcher's own proof against this launch and live state.
export function validateCpuFirstRun(first, next, state) {
  const scenario = next.offlineGuest?.scenario;
  const pending = scenario === stopReopenScenario;
  const choice = scenario === cpuCudaScenario || pending ? "isolated-cuda" : "isolated-cpu";
  const expectedFirst = pending
    ? first.scope === "packaged-saved-forced-stop" && !Object.hasOwn(first, "savedInferenceRetry") &&
      first.residualState === "retry-pending" && first.originalCpuStage === state.stageIdentity &&
      state.backendPhase === "PROFILE_DELETED" && state.backendProfile === "DELETED" && state.backendProcess === "RECORDED" &&
      next.savedInference === true && next.savedInferenceRetry === true
    : first.scope === "packaged-saved-first" && first.savedInferenceRetry === true &&
      (scenario === "isolated-cpu-reopen" || scenario === cpuCudaScenario);
  requireValue(first.schema === 1 && expectedFirst && next.scope === "packaged-saved-reopen" &&
    first.savedChoice === choice && next.savedChoice === choice && first.savedInference === true &&
    first.operatorConfirmed === true && first.passed === true, "cpu-first-scope");
  for (const key of ["offlineGuest", "buildManifestSha256", "launcherSha256", "packagePinsSha256",
    "sourceApprovalSha256", "appPayloadSha256", "modelPin", "weatherPin"]) {
    requireValue(Object.hasOwn(next, key) && isDeepStrictEqual(first[key], next[key]), "cpu-first-binding");
  }
  const completed = ["application", "data", "stdoutHex", "stderrHex", "nativeReceipt", "nativeFailure"];
  if (pending) completed.push("ownerStopRequestedMs", "originalCpuStage", "residualState");
  requireValue(Object.keys(first).every(key => Object.hasOwn(next, key) || completed.includes(key)) &&
    exact(first.data, state) && first.firstFailure === null && first.forced === false &&
    first.killReturned === null && first.cleanupUnknown === false && first.jobCleanup === "empty-observed" &&
    first.stdoutEof === true && first.stderrEof === true && first.firstStderrMs === null && first.stderrHex === "" &&
    exact(first.nativeFailure, pending ? { stage: "session-remove", code: 32 } : { stage: null, code: 0 }), "cpu-first-cleanup");
  const times = [first.spawnedMs, first.firstStdoutMs, first.readyMs, first.nativeReceiptMs, first.close?.ms];
  requireValue(times.every((ms, i) => Number.isSafeInteger(ms) && ms >= (i ? times[i - 1] : 0) && ms < cpuPilotDeadlineMs) &&
    Number.isSafeInteger(first.exit?.ms) && first.exit.ms >= 0 && first.exit.ms <= first.close.ms &&
    [first.exit, first.close].every(event => event.code === (pending ? 1 : 0) && event.signal === null) &&
    Array.isArray(first.frames) && first.frames.length >= 1 && first.frames.length <= 64 &&
    first.frames.every((frame, i) => frame.sequence === i + 1 &&
      frame.operation === (i === 0 ? 1 : pending && i === first.frames.length - 1 ? 3 : 2) &&
      frame.succeeded === true && Number.isSafeInteger(frame.sentMs) && Number.isSafeInteger(frame.callbackMs) &&
      frame.sentMs >= (i ? first.frames[i - 1].sentMs : first.readyMs) && frame.sentMs <= first.nativeReceiptMs &&
      frame.callbackMs >= frame.sentMs && frame.callbackMs <= first.close.ms), "cpu-first-close");
  const app = pending ? validateForcedStop(first.nativeReceipt, next.launcherSha256, first)
    : validateNative(first.nativeReceipt, next.launcherSha256, 22, 2 * 1024 ** 3);
  const ready = '{"type":"desktop-launcher-ready","protocol":1}\n';
  const output = Buffer.from(ready + JSON.stringify(first.nativeReceipt) + "\n");
  requireValue(isDeepStrictEqual(app, first.application) && output.length <= stdoutLimit &&
    (pending || Buffer.from(JSON.stringify(app) + "\n").toString("hex") === first.nativeReceipt.stdoutHex) &&
    output.toString("hex") === first.stdoutHex, "cpu-first-output");
}

function originalStopStage(evidence) {
  if (evidence.offlineGuest?.scenario === cudaStopScenario) {
    requireValue(evidence.scope === cudaStopScope && evidence.savedChoice === "isolated-cuda" &&
      evidence.savedInference === true && !Object.hasOwn(evidence, "savedInferenceRetry") &&
      !Object.hasOwn(evidence, "originalCpuStage"), "forced-stop-cuda-binding");
    return evidence.originalCudaStage;
  }
  requireValue(evidence.scope !== cudaStopScope && !Object.hasOwn(evidence, "originalCudaStage"), "forced-stop-cpu-binding");
  return evidence.originalCpuStage;
}

// A successful native stop is a failed application run, never an owner EOF.
// Require the original launcher's terminal proof before inspecting leftover data.
export function validateForcedStop(result, launcher, evidence) {
  const { totalProcesses, peakCommitBytes, ...proof } = result;
  const pending = evidence.offlineGuest?.scenario === stopReopenScenario && evidence.scope === "packaged-saved-forced-stop";
  const limit = 2 * 1024 ** 3;
  requireValue(exact(proof, {
    type: "desktop-launcher-receipt", protocol: 1, complete: true, normal: false, failure: 6,
    creation: 3, nodeSignaled: true, nodeExitCode: 42, activeProcesses: 0, stdoutEof: true,
    stderrEof: true, ownerReaderStopped: true, writerStopped: true, watchdogStopped: true,
    terminationRequested: true, terminationSucceeded: true,
    nativeStageHex: pending ? Buffer.from("session-remove").toString("hex") : "", nativeCode: pending ? 32 : 0,
    stdoutHex: "", stderrHex: "", imageLinks: 1, imageSha256: launcher, jobCommitLimit: limit,
  }) && Number.isSafeInteger(totalProcesses) && totalProcesses > 0 && totalProcesses < 16
    && Number.isSafeInteger(peakCommitBytes) && peakCommitBytes > 0 && peakCommitBytes < limit * 3 / 4,
  "forced-stop-native-proof");
  const frames = evidence.frames, stop = frames.at(-1);
  requireValue(evidence.forced === false && evidence.killReturned === null && evidence.cleanupUnknown === false &&
    evidence.firstFailure === null && evidence.ownerEofRequestedMs === undefined && evidence.ownerInputFinishedMs === undefined &&
    digestPattern.test(originalStopStage(evidence)) && frames.length >= 2 && frames.length <= 64 &&
    frames.every((frame, i) => frame.sequence === i + 1 && frame.succeeded === true &&
      Number.isSafeInteger(frame.sentMs) && Number.isSafeInteger(frame.callbackMs) &&
      frame.sentMs >= (i === 0 ? evidence.readyMs : frames[i - 1].sentMs) &&
      frame.sentMs <= frame.callbackMs && frame.callbackMs <= evidence.close.ms &&
      frame.operation === (i === 0 ? 1 : i === frames.length - 1 ? 3 : 2)) &&
    [evidence.readyMs, evidence.ownerStopRequestedMs, stop.sentMs, evidence.nativeReceiptMs, evidence.close.ms]
      .every(time => Number.isSafeInteger(time) && time >= 0) &&
    evidence.nativeReceiptMs <= evidence.close.ms &&
    evidence.readyMs <= evidence.ownerStopRequestedMs && evidence.ownerStopRequestedMs <= stop.sentMs &&
    stop.sentMs <= evidence.nativeReceiptMs, "forced-stop-order");
  return { ownerStop: true, originalJobEmpty: true };
}

// Read-only evidence about the isolated stage. A missing receipt is
// inconclusive: Windows can create the profile before its receipt is written.
export async function inspectInterruptedModel(work, cuda = false) {
  const key = cuda ? "cudaProfileReceipt" : "cpuProfileReceipt";
  await directory(work, "model-work-directory");
  const entries = await fs.opendir(work);
  let stage;
  for await (const entry of entries) {
    requireValue(!stage && entry.isDirectory() && /^[a-f0-9]{32}$/.test(entry.name), "unexpected-retained-model-stage");
    stage = entry.name;
  }
  if (!stage) return { retainedModelStages: 0, [key]: "absent", stageIdentity: null };
  const path = join(work, stage);
  await directory(path, "retained-stage-directory");
  const info = await fs.lstat(path, { bigint: true });
  requireValue(info.isDirectory() && info.ino > 0n, "retained-stage-identity");
  const stageIdentity = createHash("sha256").update([stage, info.dev, info.ino].join("/")).digest("hex");
  let profile = "absent";
  try {
    const receipt = await snapshot(join(path, "profile.receipt"), 128, "retained-profile-receipt");
    const prefix = cuda ? "tahtiapuri.cuda." : "tahtiapuri.model.";
    requireValue(receipt.bytes.equals(Buffer.from(prefix + stage)), "retained-profile-mismatch");
    profile = "recorded";
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await directory(path, "retained-stage-directory");
  const after = await fs.lstat(path, { bigint: true });
  requireValue(info.dev === after.dev && info.ino === after.ino, "retained-stage-changed");
  return { retainedModelStages: 1, [key]: profile, stageIdentity };
}

const stopDigest = bytes => createHash("sha256").update(bytes).digest("hex");

// The standard guest user holds this existing file without delete sharing.
// Compare the opened file's full-width Windows identity, even for equal bytes.
export async function inspectStopMarker(approved, afterExit = false) {
  const runtime = join(approved.data, "native-backend"), sessions = join(runtime, "sessions");
  for (const path of [approved.data, runtime, sessions]) await directory(path, "stop-backend-directory");
  const entries = await fs.readdir(sessions);
  requireValue(entries.length === 1 && /^run-[a-f0-9]{32}$/.test(entries[0]), "stop-backend-session");
  const root = join(sessions, entries[0]), run = entries[0].slice(4);
  await directory(root, "stop-backend-directory");
  if (afterExit) requireValue(isDeepStrictEqual(await fs.readdir(root), ["owner.marker"]), "stop-session-remains");
  const marker = await snapshot(join(root, "owner.marker"), 128, "stop-backend-marker", true);
  requireValue(marker.bytes.equals(Buffer.from(["TAHTIAPURI_BACKEND_SESSION_V1", run,
    approved.backendPackageDigest, ""].join("\n"))), "stop-backend-marker");
  return { run, markerSha256: marker.sha256, markerIdentity: stopDigest(marker.fileId) };
}

async function requireCudaSetting(desktop) {
  await directory(desktop, "desktop-state-directory");
  const mode = await snapshot(join(desktop, "model-execution.v1"), 32, "saved-choice");
  requireValue(mode.bytes.equals(Buffer.from("isolated-cuda\n")), "saved-choice");
}

async function readPublishedStage(desktop, work, model, cuda = false) {
  const browser = join(desktop, "browser-session");
  await directory(browser, "stop-browser");
  const browserInfo = await fs.lstat(browser, { bigint: true });
  const browserId = browserInfo.dev + ":" + browserInfo.ino;
  const workInfo = await fs.lstat(work, { bigint: true });
  const stage = await snapshot(join(desktop, "model-stage.v1"), 4096, "stop-stage", true);
  const fields = stage.bytes.toString("latin1").split("\n");
  // Six header fields, the launcher's fixed member layout, then a trailing newline.
  const end = 6 + (cuda ? 21 : 9);
  requireValue((cuda ? model.cudaProfileReceipt : model.cpuProfileReceipt) === "recorded" &&
    fields.length === end + 1 && fields[end] === "" && fields[0] === "TAHTIAPURI_MODEL_STAGE_V1" &&
    fields[1] === (cuda ? "cuda" : "cpu") && /^[a-f0-9]{32}$/.test(fields[2]) &&
    fields[3] === browserId && fields[4] === workInfo.dev + ":" + workInfo.ino &&
    fields.slice(3, end).every(id => /^\d+:[1-9]\d*$/.test(id)) &&
    stopDigest(fields[2] + "/" + fields[5].replace(":", "/")) === model.stageIdentity, "stop-stage-binding");
  return { stage, fields, browserId };
}

export async function inspectRunningModel(approved) {
  const work = join(approved.data, "native-model");
  const model = await inspectInterruptedModel(work, approved.cudaStop);
  if (!approved.cudaStop) return model.cpuProfileReceipt === "recorded" ? model.stageIdentity : undefined;
  if (model.cudaProfileReceipt !== "recorded") return;
  requireValue(approved.ownerStop && approved.savedChoice === "isolated-cuda", "forced-stop-cuda-binding");
  const desktop = join(approved.build, "desktop-state");
  await requireCudaSetting(desktop);
  await readPublishedStage(desktop, work, model, true);
  return model.stageIdentity;
}

// The native launcher independently authenticates the whole tree before retry.
// Read the pending records after close and again just before the second spawn.
export async function observePendingStop(approved, original) {
  const desktop = join(approved.build, "desktop-state");
  await requireCudaSetting(desktop);
  await requireAbsent(join(desktop, "desktop-session.lock"), "interrupted-lock-present");
  await requireAbsent(join(approved.data, "mcp"), "unexpected-mcp-state");
  const { run, markerSha256, markerIdentity } = await inspectStopMarker(approved, true);
  requireValue(original?.markerSha256 === markerSha256 && original.markerIdentity === markerIdentity,
    "stop-marker-changed");
  const backend = await readBackendState(approved, true, run);
  await verifyEmptyPlaces(approved.data);
  const work = join(approved.data, "native-model");
  const model = await inspectInterruptedModel(work);
  const { stage, fields, browserId } = await readPublishedStage(desktop, work, model);
  const profile = await snapshot(join(work, fields[2], "profile.receipt"), 128, "stop-profile", true);
  const stop = await snapshot(join(desktop, "model-stop.v1"), 4096, "stop-witness");
  const header = stop.bytes.toString("latin1").split("\n", 7);
  const body = Buffer.concat([Buffer.from(header.join("\n") + "\n"), stage.bytes]);
  requireValue(header[0] === "TAHTIAPURI_MODEL_STOP_V1" && digestPattern.test(header[1]) &&
    header[2] === stage.fileId && header[3] === profile.fileId && /^\d+:[1-9]\d*$/.test(header[4]) &&
    profile.bytes.equals(Buffer.from("tahtiapuri.model." + fields[2])) &&
    digestPattern.test(header[5]) && header[6] === backend.backendSessionSha256 &&
    stop.bytes.equals(Buffer.concat([body, Buffer.from(stopDigest(body) + "\n")])), "stop-witness-binding");
  return { ...backend, ...model, markerSha256, markerIdentity, browserIdentity: stopDigest(browserId),
    stageSha256: stage.sha256, stopSha256: stop.sha256, browserProfileRemoved: false,
    mcpRootAbsent: true, sessionLockRemoved: true, backendSessionsEmpty: false, observingEmpty: true };
}

export async function observeInterruptedData(approved) {
  await requireAbsent(join(approved.data, "mcp"), "unexpected-mcp-state");
  if (approved.ownerStop) await requireRecoveryComplete(approved.build);
  await requireAbsent(join(approved.build, "desktop-state", "browser-session"), "interrupted-browser-present");
  await requireAbsent(join(approved.build, "desktop-state", "desktop-session.lock"), "interrupted-lock-present");
  if (approved.cudaStop) {
    await requireCudaSetting(join(approved.build, "desktop-state"));
    await verifyEmptyPlaces(approved.data);
  }
  const model = await inspectInterruptedModel(join(approved.data, "native-model"), approved.cudaStop);
  const backend = await readBackendState(approved, true);
  return { mcpRootAbsent: true, browserProfileRemoved: true, sessionLockRemoved: true, ...model, ...backend,
    ...(approved.cudaStop ? { observingEmpty: true } : {}) };
}

// An empty native Job says nothing about retained data. The caller must still
// recheck the backend before it can record a clean shutdown.
export function validateForcedStopResidual(evidence) {
  const { data } = evidence;
  const original = originalStopStage(evidence);
  requireValue(typeof original === "string" && digestPattern.test(original) && data &&
    (data.retainedModelStages === 0 ? data.stageIdentity === null : data.stageIdentity === original),
  "forced-stop-stage-identity");
  evidence.residualState = "requires-review";
  const absent = evidence.scope === cudaStopScope
    ? data.cudaProfileReceipt === "absent" && data.observingEmpty === true && !Object.hasOwn(data, "cpuProfileReceipt")
    : data.cpuProfileReceipt === "absent" && !Object.hasOwn(data, "cudaProfileReceipt");
  requireValue(data.retainedModelStages === 0 && absent &&
    data.browserProfileRemoved === true && data.sessionLockRemoved === true && data.mcpRootAbsent === true &&
    data.backendPhase === "CLEAN" && data.backendSessionSha256 === null &&
    [data.backendJournalSha256, data.backendOwnerSha256].every(pin => typeof pin === "string" && digestPattern.test(pin)),
  "forced-stop-residual-state");
}

async function execute(approved, evidence) {
  const runnerDeadlineMs = approved.cpuModel ? cpuPilotDeadlineMs : coldBootDeadlineMs;
  const heartbeatMs = approved.cpuModel ? 5_000 : 2_000;
  const origin = performance.now();
  const offset = () => Math.round(performance.now() - origin);
  let child;
  let ready = false;
  let final, weatherChallenge;
  let sequence = 0;
  let heartbeat;
  let ownerMarkerTimer;
  let mcpTask;
  let deadline;
  let grace;
  let output = Buffer.alloc(0);
  let errors = Buffer.alloc(0);
  let parsed = 0;
  let close;
  let closed;
  const fail = stage => { evidence.firstFailure ??= { stage, ms: offset() }; };
  const stopHeartbeat = () => { clearInterval(heartbeat); clearInterval(ownerMarkerTimer); };

  const runRoot = join(approved.build, "app-run-first");
  async function checkStopControls() {
    await requireAbsent(join(runRoot, "ui-failed"), "forced-stop-ui-failed");
    await requireAbsent(join(runRoot, "disconnect-after-running"), "forced-stop-conflicting-marker");
  }

  function send(operation) {
    if (evidence.ownerStopRequestedMs !== undefined) return;
    if (final || evidence.exit || evidence.firstFailure || evidence.ownerEofRequestedMs !== undefined) return;
    if (!child.stdin.writable || sequence >= 64) { fail("owner-frame-state"); stopHeartbeat(); return; }
    const frame = Buffer.alloc(16);
    frame.write("TDLOWN1", "ascii");
    frame.writeUInt32LE(++sequence, 8);
    frame[12] = operation;
    const event = { sequence, operation, sentMs: offset(), callbackMs: null, succeeded: null };
    evidence.frames.push(event);
    try {
      child.stdin.write(frame, error => {
        event.callbackMs = offset();
        event.succeeded = !error;
        if (error) { fail("owner-frame-write"); stopHeartbeat(); }
      });
    } catch {
      fail("owner-frame-write");
      stopHeartbeat();
    }
  }

  let checkingOwner = false;
  let originalMarker;
  async function checkOwnerDisconnect() {
    if (evidence.ownerStopRequestedMs !== undefined || checkingOwner || final || evidence.exit || evidence.firstFailure || evidence.ownerEofRequestedMs !== undefined) return;
    checkingOwner = true;
    try {
      const name = approved.ownerStop ? "stop-after-running" : "disconnect-after-running";
      const file = join(runRoot, name);
      const marker = await snapshot(file, 32, approved.ownerStop ? "forced-stop-marker" : "owner-eof-marker");
      requireValue(marker.bytes.equals(Buffer.from(name + "\n")), approved.ownerStop ? "forced-stop-marker-bytes" : "owner-eof-marker-bytes");
      // The visible running state starts before native model preparation is complete.
      // Wait until the selected isolated broker has recorded its own profile.
      let modelStage;
      try { modelStage = await inspectRunningModel(approved); }
      catch (error) {
        if (error.code === "EBUSY") return;
        throw error;
      }
      if (!modelStage) return;
      if (approved.ownerStop) {
        await checkStopControls();
        if (approved.stopPair) originalMarker = await inspectStopMarker(approved);
        requireValue(marker.same(await fs.lstat(file)), "forced-stop-marker-changed");
      }
      if (final || evidence.exit || evidence.firstFailure) return;
      stopHeartbeat();
      if (approved.cudaStop) evidence.originalCudaStage = modelStage;
      else evidence.originalCpuStage = modelStage;
      if (approved.ownerStop) {
        const requested = offset();
        send(3); // Keep stdin open through the terminal receipt.
        evidence.ownerStopRequestedMs = requested;
        return;
      }
      evidence.ownerEofRequestedMs = offset();
      child.stdin.end(() => { evidence.ownerInputFinishedMs = offset(); });
    } catch (error) {
      if (error.code !== "ENOENT") { fail(approved.ownerStop ? "forced-stop-marker-read" : "owner-eof-marker-read"); stopHeartbeat(); }
    } finally { checkingOwner = false; }
  }

  function exerciseMcp() {
    mcpTask = verifyMcpThroughClose(approved, evidence).then(
      receipt => { evidence.mcpPeer = receipt; }, error => fail(error.message));
  }

  function consume(line) {
    if (evidence.firstFailure && final) return;
    try {
      const record = readObject(line);
      if (!ready && !final && exact(record, { type: "desktop-launcher-ready", protocol: 1 })) {
        ready = true;
        evidence.readyMs = offset();
        console.log(JSON.stringify({ progress: "native-launcher-ready", action: approved.cudaStop
          ? "Wait for the guest UI driver to confirm CUDA inference. Do not close the window." : approved.ownerStop
          ? "Wait for the guest UI driver to confirm CPU inference. Do not close the window." : evidence.operatorConfirmed
          ? "Close the ordinary application window after it becomes visible."
          : approved.cpuModel ? "The test fixture runs one local model prompt before closing." : "The test fixture closes its own window." }));
        send(1);
        if (!evidence.firstFailure) heartbeat = setInterval(() => {
          if (!approved.saved) { send(2); return; }
          const stopFile = join(approved.build, approved.reopen ? "app-run-reopen" : "app-run-first", "ui-failed");
          fs.lstat(stopFile).then(() => {
            if (approved.ownerStop) { fail("forced-stop-ui-failed"); stopHeartbeat(); }
            else if (!final) { stopHeartbeat(); send(3); }
          }, error => {
            if (error.code === "ENOENT") send(2);
            else { fail("ui-driver-stop-check"); stopHeartbeat(); }
          });
        }, heartbeatMs);
        if ((approved.ownerEof || approved.ownerStop) && !evidence.firstFailure) ownerMarkerTimer = setInterval(() => { void checkOwnerDisconnect(); }, 100);
        if (approved.exerciseMcp && !approved.mcpModel) exerciseMcp();
      } else if (approved.mcpModel && ready && !final && !evidence.firstFailure && evidence.weatherIntentMs === undefined &&
          exact(record, { type: "desktop-weather-request", protocol: 1, challenge: record.challenge }) &&
          typeof record.challenge === "string" && /^57[0-9a-f]{30}$/.test(record.challenge)) {
        weatherChallenge = record.challenge;
        evidence.weatherIntentMs = offset();
        child.stdin.write(Buffer.from(record.challenge, "hex"), error => {
          if (error) { fail("weather-receipt-write"); return; }
          evidence.weatherReceiptMs = offset();

        });
      } else if (approved.mcpModel && ready && !final && !evidence.firstFailure && weatherChallenge &&
          evidence.weatherConfirmedMs === undefined && exact(record, { type: "desktop-weather-confirmed", protocol: 1,
            challenge: weatherChallenge, expiresAt: record.expiresAt }) && Number.isSafeInteger(record.expiresAt) && record.expiresAt > 0) {
        evidence.weatherConfirmedMs = offset();
        exerciseMcp();
      } else if (!final && record.type === "desktop-launcher-receipt" && record.protocol === 1) {
        final = record;
        evidence.nativeReceiptMs = offset();
        stopHeartbeat();
      } else {
        fail("unexpected-native-record");
        stopHeartbeat();
      }
    } catch {
      fail("invalid-native-record");
      stopHeartbeat();
    }
  }

  try {
    const systemRoot = process.env.SystemRoot;
    requireValue(typeof systemRoot === "string" && /^[a-zA-Z]:\\/.test(systemRoot), "windows-root");
    const environment = { SystemRoot: systemRoot, WINDIR: systemRoot, PATH: join(systemRoot, "System32") };
    if (approved.firstInterruption) {
      evidence.recoveryBefore = await observeInterruptedData(approved);
      requireValue(exact(evidence.recoveryBefore, approved.firstInterruption), "interrupted-state-changed");
    } else if (approved.reopen) {
      if (approved.stopPair) await checkStopControls();
      const state = approved.stopPair ? undefined : await validateData(approved);
      if (approved.cpuReopen) {
        const result = await snapshot(join(approved.build, "app-run-first/result.json"), 131072, "first-result");
        requireValue(result.sha256 === approved.firstCpuDigest, "first-run-changed");
        const first = readObject(result.bytes);
        validateCpuFirstRun(first, evidence, approved.stopPair ? await observePendingStop(approved, first.data) : state);
      }
    } else requireValue((await fs.readdir(approved.data)).length === 0, "data-changed");
    requireValue(approved.launcherIdentity(await fs.lstat(approved.launcher))
      && await fs.realpath(approved.launcher) === approved.launcher, "launcher-changed");
    child = spawn(approved.launcher, [approved.launcherSha256], {
      cwd: approved.build, env: environment, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: false,
    });
    closed = new Promise(resolve => {
      child.once("close", (code, signal) => { close = { code, signal, ms: offset() }; resolve(); });
    });
    child.once("spawn", () => { evidence.spawnedMs = offset(); });
    child.on("error", () => { fail("launcher-process"); stopHeartbeat(); });
    child.once("exit", (code, signal) => { evidence.exit = { code, signal, ms: offset() }; stopHeartbeat(); });
    child.stdin.on("error", () => { fail("owner-input-error"); stopHeartbeat(); });
    child.stdout.on("data", chunk => {
      evidence.firstStdoutMs ??= offset();
      const remaining = stdoutLimit - output.length;
      output = Buffer.concat([output, chunk.subarray(0, remaining)]);
      if (chunk.length > remaining) { fail("launcher-stdout-limit"); stopHeartbeat(); }
      for (let end; (end = output.indexOf(0x0a, parsed)) >= 0;) {
        consume(output.subarray(parsed, end));
        parsed = end + 1;
      }
    });
    child.stderr.on("data", chunk => {
      evidence.firstStderrMs ??= offset();
      const remaining = stderrLimit - errors.length;
      errors = Buffer.concat([errors, chunk.subarray(0, remaining)]);
      if (chunk.length > remaining) { fail("launcher-stderr-limit"); stopHeartbeat(); }
    });
    child.stdout.once("end", () => { evidence.stdoutEof = true; });
    child.stderr.once("end", () => { evidence.stderrEof = true; });
    child.stdout.on("error", () => { fail("launcher-stdout-error"); stopHeartbeat(); });
    child.stderr.on("error", () => { fail("launcher-stderr-error"); stopHeartbeat(); });

    await Promise.race([closed, new Promise(resolve => {
      deadline = setTimeout(() => { fail("launcher-deadline"); resolve(); }, Math.max(0, runnerDeadlineMs - offset()));
    })]);
    stopHeartbeat();
    if (!approved.ownerStop && !close && !evidence.exit && child.pid !== undefined) {
      evidence.forced = true;
      try { evidence.killReturned = child.kill(); }
      catch { evidence.killReturned = false; }
    }
    if (!close) {
      await Promise.race([closed, new Promise(resolve => { grace = setTimeout(resolve, cleanupGraceMs); })]);
      if (!close) {
        evidence.cleanupUnknown = true;
        fail("launcher-close-unobserved");
        child.unref();
      }
    }
    if (close && close.ms >= runnerDeadlineMs) fail("launcher-deadline");
    if (parsed !== output.length) fail("launcher-stdout-partial-line");
    if (errors.length) fail("launcher-stderr");
    if (!ready || !final || evidence.spawnedMs === null || !evidence.stdoutEof || !evidence.stderrEof
      || ![evidence.exit, close].every(event => event?.code === (approved.ownerEof || approved.ownerStop ? 1 : 0) && event.signal === null)
      || evidence.frames[0]?.operation !== 1 || !evidence.frames.every(frame => frame.succeeded === true)) {
      fail("launcher-terminal-observation");
    }
    if (mcpTask) await mcpTask;
    if (!evidence.firstFailure) {
      if (approved.mcpModel) requireValue(evidence.weatherReceiptMs !== undefined && evidence.weatherConfirmedMs !== undefined, "missing-weather-receipt");
      if (approved.exerciseMcp) requireValue(evidence.mcpPeer, "mcp-peer-proof");
      const sdkCommitLimit = approved.ordinarySdk ? (approved.reopen && ["ordinary-cpu", "ordinary-cuda"].includes(approved.savedChoice) ? 6 : 2) * 1024 ** 3 : undefined;
      // These are scenario ceilings. A saved UI run with MCP off still has the smaller baseline.
      const processLimit = approved.savedMcp ? 40 : approved.mcpModel ? 34 : approved.exerciseMcp ? 32 : (approved.retry || approved.savedRetry) ? 22 : 16;
      if (approved.ownerStop) {
        await checkStopControls();
        evidence.application = validateForcedStop(final, approved.launcherSha256, { ...evidence, close });
        evidence.residualState = "unverified";
        if (approved.stopPair) {
          evidence.data = await observePendingStop(approved, originalMarker);
          requireValue(evidence.data.stageIdentity === evidence.originalCpuStage, "forced-stop-stage-identity");
          evidence.residualState = "retry-pending";
          return;
        }
        evidence.data = await observeInterruptedData(approved);
        validateForcedStopResidual(evidence);
        await assertCleanBackend(approved, evidence.data);
        evidence.data.backendSessionsEmpty = true;
        evidence.residualState = "no-retained-stage";
        return;
      }
      evidence.application = validateNative(final, approved.launcherSha256, processLimit, sdkCommitLimit, approved.ownerEof);
      if (approved.ownerEof) {
        requireValue(digestPattern.test(evidence.originalCpuStage ?? "") && Number.isFinite(evidence.ownerEofRequestedMs) && Number.isFinite(evidence.ownerInputFinishedMs)
          && evidence.readyMs <= evidence.ownerEofRequestedMs && evidence.ownerEofRequestedMs <= evidence.nativeReceiptMs,
        "owner-eof-order");
        evidence.data = await observeInterruptedData(approved);
        requireValue(evidence.data.retainedModelStages === 0 || evidence.data.stageIdentity === evidence.originalCpuStage,
          "interrupted-stage-identity");
        if (evidence.application.cooperative) {
          requireValue(evidence.data.retainedModelStages === 0 && evidence.data.backendPhase === "CLEAN",
            "cooperative-stop-left-state");
        }
      } else evidence.data = await validateData(approved, evidence.mcpPeer?.model?.jobId);
    }
  } catch (error) {
    fail(error.code ?? error.message);
    stopHeartbeat();
    if (child && !close) {
      if (!approved.ownerStop && !evidence.exit) {
        evidence.forced = true;
        try { evidence.killReturned = child.kill(); } catch { evidence.killReturned = false; }
      }
      await Promise.race([closed, new Promise(resolve => { grace = setTimeout(resolve, cleanupGraceMs); })]);
      if (!close) { evidence.cleanupUnknown = true; child.unref(); }
    }
  } finally {
    stopHeartbeat();
    clearTimeout(deadline);
    clearTimeout(grace);
    const jobEmpty = close && evidence.stdoutEof && final?.complete === true && final.activeProcesses === 0;
    // Closing the launcher, even after KillOnJobClose, is distinct from observing an empty Job.
    if (child) evidence.jobCleanup = jobEmpty ? "empty-observed" : "unknown";
    child?.stdin.destroy();
    child?.stdout.destroy();
    child?.stderr.destroy();
    evidence.close = close ?? null;
    evidence.stdoutHex = output.toString("hex");
    evidence.stderrHex = errors.toString("hex");
    evidence.nativeReceipt = final ?? null;
    evidence.nativeFailure = nativeFailure(final);
    evidence.passed = evidence.firstFailure === null && !evidence.forced && !evidence.cleanupUnknown;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const root = homedir();
  const guest = args[0] === "--offline-guest" ? offlineGuestOptions(args, root, userInfo()) : undefined;
  const [leaf, expectedReceiptDigest, mode, ...extra] = guest ? args.slice(8) : args;
  const saved = mode === "--saved-first" || mode === "--saved-reopen";
  const requestCuda = saved && ["--isolated-cuda", "--ordinary-cuda"].includes(extra.at(-1)) ? extra.pop() : undefined;
  const ownerEof = mode === "--saved-first" && requestCuda === "--isolated-cuda" &&
    extra.length === 2 && extra[0] === "--infer" && extra[1] === "--disconnect-owner";
  const recoverOwner = mode === "--saved-reopen" && requestCuda === "--isolated-cuda" &&
    extra.length === 2 && extra[0] === "--infer" && extra[1] === "--after-disconnect";
  const ownerStop = mode === "--saved-first" && stopScenarios.has(guest?.scenario);
  if (ownerEof || recoverOwner || ownerStop) extra.pop();
  // Only offlineGuestOptions admits the CPU-only retry, never the general saved CLI.
  const inferenceKind = guest?.scenario === "isolated-cpu-retry" || guest?.scenario === "isolated-cpu-reopen"
    ? "retry" : savedInferenceKind(saved, extra, requestCuda);
  const inferSaved = inferenceKind !== undefined;
  const savedRetry = inferenceKind === "retry";
  const savedMcp = mode === "--saved-first" && extra.length === 1 && extra[0] === "--mcp-session";
  const operator = mode === "--operator-present" || saved;
  const combined = mcpCases.has(mode);
  const nodeVersion = combined || savedMcp ? "v24.22.3" : "v24.22.2";
  requireValue(process.platform === "win32" && process.arch === "x64" && process.version === nodeVersion
    && !process.versions.electron && leafPattern.test(leaf) && digestPattern.test(expectedReceiptDigest)
    && (operator || mode === "--auto-close" || mode === "--cpu" || mode === "--cuda" || mode === "--cuda-retry" || mode === "--cpu-retry" || mode === "--mcp"
      || combined) && (extra.length === 0 || inferSaved || savedMcp),
  "Expected a pinned Windows x64 app pilot and its matching close mode.");
  const approved = await verifyBuild(root, leaf, expectedReceiptDigest, mode, inferSaved, requestCuda, savedMcp, savedRetry, recoverOwner, guest);
  const run = join(approved.build, saved ? (mode === "--saved-first" ? "app-run-first" : "app-run-reopen") : "app-run");
  await fs.mkdir(run); // Exclusive attempt marker, including interrupted/failed runs.
  const evidence = {
    schema: 1, scope: approved.cudaStop ? cudaStopScope : ownerStop ? "packaged-saved-forced-stop" : ownerEof ? "packaged-saved-owner-eof" : recoverOwner ? "packaged-saved-after-owner-eof" : saved ? "packaged-" + mode.slice(2) : approved.mcpModel ? `packaged-app-${approved.cuda ? "cuda" : "cpu"}-mcp-${approved.mcpModel}` : approved.cuda && approved.retry ? "packaged-app-cuda-cancel-retry" : approved.cuda ? "packaged-app-cold-start-cuda" : approved.retry ? "packaged-app-cpu-cancel-retry" : approved.cpuModel ? "packaged-app-cold-start-cpu" : operator
      ? "packaged-app-cold-start-operator-close" : approved.exerciseMcp
      ? "packaged-app-active-mcp-close" : "packaged-app-cold-start-auto-close",
    ...(guest ? { offlineGuest: guest } : {}),
    ...(approved.cpuModel ? { modelPin: approved.cpuModel } : {}),
    ...(saved ? { savedChoice: approved.savedChoice } : {}),
    ...(inferSaved ? { savedInference: true } : {}),
    ...(savedRetry ? { savedInferenceRetry: true } : {}),
    ...(savedMcp ? { savedMcpSession: true } : {}),
    operatorConfirmed: operator, startedAt: new Date().toISOString(), buildManifestSha256: expectedReceiptDigest,
    launcherSha256: approved.launcherSha256, packagePinsSha256: approved.pinsSha256, weatherPin: approved.weatherPin,
    sourceApprovalSha256: approved.sourceApprovalSha256, appPayloadSha256: approved.appPayloadSha256,
    spawnedMs: null, firstStdoutMs: null, firstStderrMs: null, readyMs: null,
    nativeReceiptMs: null, firstFailure: null, frames: [], exit: null, close: null, stdoutEof: false, stderrEof: false,
    forced: false, killReturned: null, cleanupUnknown: false, jobCleanup: "not-started", passed: false,
  };
  await fs.writeFile(join(run, "started.json"), JSON.stringify(evidence) + "\n", { flag: "wx" });
  await execute({ ...approved, ownerEof, ownerStop }, evidence);
  await fs.writeFile(join(run, "result.json"), JSON.stringify(evidence, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ passed: evidence.passed, stage: evidence.firstFailure?.stage ?? null,
    nativeStage: evidence.nativeFailure?.stage ?? null, nativeCode: evidence.nativeFailure?.code ?? null }));
  process.exitCode = evidence.passed ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); }
  catch (error) {
    console.error(error.code ? "desktop app runner failed: " + error.code : error.message);
    process.exitCode = 1;
  }
}
