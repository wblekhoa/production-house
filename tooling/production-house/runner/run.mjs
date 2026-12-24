import {commandFor} from '../../../workspace.mjs';
// The PH runner: executes one registered action for one production and leaves a run-receipt on the
// agent lane. It never decides anything: spend needs a human spend-approval, writing the candidate
// needs a human checkpoint, and master has no action at all.
//
// Spec §12 transaction flow: bind expected hashes → run → re-hash → append receipt. Commands run
// with spawn and no shell (same as realCommandRunner in verify/milestone.mjs).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { buildWorkspace, readFeedbackStore, createRunEvent } from '../workspace/model.mjs';
import { bindPath } from '../workspace/run-events.mjs';
import { hashCanonicalHex } from '../lib/hash.mjs';
import { loadActionRegistry, resolveAction, RunnerError } from './registry.mjs';
import { acquireWriterLock, readWriterLock, pidIsRunning } from './lock.mjs';
import { currentReceipt, isResumable, unmetRequirements, dependencyOrder, stepState } from './plan.mjs';

export const runsRelative = 'source/qa/production-house-runs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const logTailBytes = 4000;
// In-process runs can be stopped through their AbortController; other processes get SIGTERM.
const liveRuns = new Map();

function context(workspaceRoot, production) {
  const workspace = buildWorkspace({ workspaceRoot, production });
  const ownerDir = path.join(workspaceRoot, workspace.production.ownerPath);
  const passport = JSON.parse(fs.readFileSync(path.join(ownerDir, 'video.json'), 'utf8'));
  const store = readFeedbackStore({ workspaceRoot, workspace });
  return { workspace, ownerDir, passport, events: store.events, store, runsDir: path.join(ownerDir, runsRelative) };
}

function writeJsonAtomic(file, value) {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
  fs.renameSync(temp, file);
}
const snapshot = (ownerDir, paths) => paths.map(p => bindPath(ownerDir, p));
const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

// ---- spend gate -------------------------------------------------------------------------------

// Characters of every spoken line. lines.json is an array of strings, or of {text}, or {lines:[…]}.
export function estimateCharacters(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lines = Array.isArray(data) ? data : Array.isArray(data?.lines) ? data.lines : null;
  if (!lines) throw new RunnerError('SPEND_ESTIMATE_UNAVAILABLE', 'Cannot estimate spend: lines file is not an array of lines.');
  let total = 0;
  for (const line of lines) {
    const text = typeof line === 'string' ? line : typeof line?.text === 'string' ? line.text : null;
    if (text === null) throw new RunnerError('SPEND_ESTIMATE_UNAVAILABLE', 'Cannot estimate spend: a line has no text.');
    total += [...text].length;
  }
  return total;
}

function approvalConsumers(runsDir, events) {
  const used = new Map();
  for (const e of events) if (e.kind === 'run-receipt' && e.run.spendApprovalId) used.set(e.run.spendApprovalId, e.run.runId);
  // A run that crashed before writing its receipt still consumed its approval: state.json says so.
  if (fs.existsSync(runsDir)) {
    for (const name of fs.readdirSync(runsDir)) {
      const file = path.join(runsDir, name, 'state.json');
      if (!uuid.test(name) || !fs.existsSync(file)) continue;
      try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (s.spendApprovalId) used.set(s.spendApprovalId, s.runId); } catch { /* unreadable state is reported by `runs` */ }
    }
  }
  return used;
}

export function spendGate({ resolved, ownerDir, events, runsDir }) {
  const { spend } = resolved.action;
  const input = resolved.params[spend.input];
  const estimate = estimateCharacters(path.join(ownerDir, input));
  const used = approvalConsumers(runsDir, events);
  const approvals = events.filter(e => e.kind === 'spend-approval' && e.actor === 'human-review' && e.run.actionId === resolved.action.id);
  if (!approvals.length) throw new RunnerError('SPEND_APPROVAL_MISSING', `${resolved.action.id} spends money (${spend.provider ?? 'provider'}); it needs a spend approval from the owner in TakeGrain. Estimate: ${estimate} ${spend.unit}.`, { estimate });
  const bound = approvals.filter(e => e.bindings[0].path === input);
  const fresh = bound.filter(e => !e.stale);
  if (!fresh.length) throw new RunnerError('SPEND_APPROVAL_STALE', `The spend approval was given for another version of ${input}; the owner must approve the current text.`, { estimate });
  const unused = fresh.filter(e => !used.has(e.id));
  if (!unused.length) throw new RunnerError('SPEND_APPROVAL_USED', `The spend approval for ${input} was already used by run ${used.get(fresh[0].id)}; a paid step is never retried without a new approval.`, { estimate });
  const approval = unused.find(e => e.run.ceiling.unit === spend.unit && e.run.ceiling.max >= estimate);
  if (!approval) {
    const best = unused[0].run.ceiling;
    throw new RunnerError('SPEND_OVER_CEILING', `Estimate ${estimate} ${spend.unit} is over the approved ceiling ${best.max} ${best.unit}.`, { estimate, ceiling: best });
  }
  return { approval, estimate };
}

// ---- checkpoint gate ----------------------------------------------------------------------------

export function checkpointGate({ resolved, ownerDir, events }) {
  const render = resolved.params.renderOut;
  const current = bindPath(ownerDir, render);
  if (!current.sha256) throw new RunnerError('CANDIDATE_MISSING', `No render at ${render}; run render-candidate first.`);
  const checkpoint = events.find(e => e.kind === 'checkpoint' && e.actor === 'human-review' && e.run.gate === 'promote-candidate'
    && e.bindings[0].path === render && e.bindings[0].sha256 === current.sha256 && !e.stale);
  if (!checkpoint) throw new RunnerError('CHECKPOINT_MISSING', `Writing the candidate needs the owner's checkpoint in TakeGrain for ${render} at sha256 ${current.sha256.slice(0, 12)}…; the AI never promotes on its own.`);
  return { checkpoint, render: current };
}

// passport.candidate = {path, sha256}: temp file, re-read and check, then rename over video.json.
function promoteCandidate({ ownerDir, render }) {
  const file = path.join(ownerDir, 'video.json');
  const before = fs.readFileSync(file);
  const passport = JSON.parse(before.toString('utf8'));
  passport.candidate = { path: render.path, sha256: render.sha256 };
  const temp = path.join(ownerDir, `.video.json.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(temp, `${JSON.stringify(passport, null, 2)}\n`, { flag: 'wx' });
  const check = JSON.parse(fs.readFileSync(temp, 'utf8'));
  if (check.candidate?.sha256 !== render.sha256 || check.slug !== passport.slug) { fs.renameSync(temp, path.join(ownerDir, `_promote-rejected-${Date.now()}.json`)); throw new RunnerError('PROMOTE_VERIFY_FAILED', 'Temp passport did not re-read as written; video.json is unchanged.'); }
  // Someone else changed the passport while we prepared: keep theirs, leave ours beside it.
  if (sha256(fs.readFileSync(file)) !== sha256(before)) throw new RunnerError('PROMOTE_CONFLICT', `video.json changed during promote; the prepared passport is at ${path.basename(temp)}.`);
  fs.renameSync(temp, file);
  return { exitCode: 0, signal: null, output: `candidate = ${render.path} sha256 ${render.sha256}\n` };
}

// ---- narrate adapter ---------------------------------------------------------------------------

// narrate.mjs wipes voice/ before writing. Move the old take into _archive/ first: media has no git undo.
function archiveVoice(ownerDir, runId) {
  const voice = path.join(ownerDir, 'voice');
  if (!fs.existsSync(voice) || !fs.readdirSync(voice).length) return null;
  const date = new Date().toISOString().slice(0, 10);
  const target = path.join(ownerDir, '_archive', `${date}-pre-narrate-${runId.slice(0, 8)}`);
  fs.mkdirSync(target, { recursive: true });
  fs.renameSync(voice, path.join(target, 'voice'));
  return path.relative(ownerDir, path.join(target, 'voice'));
}

// ---- process ------------------------------------------------------------------------------------

// The command runs as the leader of its own process group, so stopping it stops everything it
// started (npx → node → headless Chrome), not only the first process. SIGTERM first, SIGKILL after
// a grace period. A stop requested from another process lands as a marker file in the run directory.
const killGraceMs = 5000;
export const cancelMarker = 'cancel-requested';
function signalGroup(pid, sig) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(-pid, sig); return true; }
  catch { try { process.kill(pid, sig); return true; } catch { return false; } }
}
// Puppeteer starts Chrome in its own process group, so a group signal alone misses it. Snapshot the
// descendant tree (pid/ppid only, never the environment) and signal every member and its group.
function descendants(root) {
  const result = spawnSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' });
  if (result.status !== 0) return [];
  const children = new Map();
  for (const line of result.stdout.split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (!pid) continue;
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  }
  const out = [], queue = [root];
  while (queue.length) { for (const next of children.get(queue.shift()) ?? []) { out.push(next); queue.push(next); } }
  return out;
}
function signalTree(pid, sig, known = new Set()) {
  for (const member of descendants(pid)) known.add(member);
  const ok = signalGroup(pid, sig);
  for (const member of known) { signalGroup(member, sig); }
  return ok;
}
function spawnLogged({ argv, cwd, logFile, timeoutMs, signal, onSpawn, cancelFile }) {
  return new Promise(resolve => {
    const log = fs.openSync(logFile, 'a');
    let timedOut = false, stopping = false, settled = false;
    // Only the last two snapshots (≤ ~1 s old) are kept: an accumulated list would include PIDs that
    // exited long ago and may now belong to an unrelated process. `tree` is frozen at stop time.
    let previous = [], latest = [];
    const tree = new Set();
    const child = spawn(argv[0], argv.slice(1), { cwd, shell: false, env: process.env, stdio: ['ignore', log, log], detached: true });
    const stop = reason => {
      if (stopping || settled) return;
      stopping = true;
      fs.appendFileSync(logFile, `\n[runner] stopping process group (${reason})\n`);
      for (const member of [...previous, ...latest]) tree.add(member);
      signalTree(child.pid, 'SIGTERM', tree);
      setTimeout(() => { if (!settled) signalTree(child.pid, 'SIGKILL', tree); }, killGraceMs).unref();
    };
    const timer = setTimeout(() => { timedOut = true; stop('timeout'); }, timeoutMs);
    // Keep a running record of the tree: by the time a stop arrives, a parent may already be gone and
    // its children re-parented to init, out of reach of a fresh snapshot.
    let ticks = 0;
    const watch = setInterval(() => {
      if (ticks++ % 2 === 0 && !stopping) { previous = latest; latest = descendants(child.pid); }
      if (cancelFile && fs.existsSync(cancelFile)) stop('cancel requested');
    }, 500);
    const onAbort = () => stop('aborted');
    signal?.addEventListener('abort', onAbort, { once: true });
    // If the runner itself is interrupted, take the whole group down with it, then finish the receipt.
    const onTerm = () => stop('runner interrupted');
    process.once('SIGINT', onTerm); process.once('SIGTERM', onTerm);
    onSpawn?.(child);
    const done = result => {
      if (settled) return; settled = true;
      clearTimeout(timer); clearInterval(watch);
      signal?.removeEventListener('abort', onAbort);
      process.removeListener('SIGINT', onTerm); process.removeListener('SIGTERM', onTerm);
      // Leftovers of the group (a grandchild that ignored SIGTERM) are not allowed to outlive the run.
      // A stop requested just as the process exited still cleans up the recent tree.
      if (!stopping && (signal?.aborted || (cancelFile && fs.existsSync(cancelFile)))) { stopping = true; for (const member of [...previous, ...latest]) tree.add(member); }
      if (stopping) { signalGroup(child.pid, 'SIGKILL'); for (const member of tree) if (pidIsRunning(member)) signalGroup(member, 'SIGKILL'); }
      fs.closeSync(log);
      resolve({ ...result, timedOut, stopped: stopping });
    };
    child.once('error', error => {
      fs.appendFileSync(logFile, `\n[runner] spawn error: ${error.message}\n`);
      done({ exitCode: null, signal: null, spawnError: error.code ?? error.message });
    });
    child.once('close', (code, sig) => done({ exitCode: code, signal: sig }));
  });
}

function isCancelled(events, runId) {
  return events.some(e => e.kind === 'run-cancel' && e.run.runId === runId);
}

// ---- public API ---------------------------------------------------------------------------------

// Run one action. Returns { status, runId, receipt } or { skipped } or { dryRun } — or throws a
// RunnerError when a gate refuses (nothing ran, nothing was written).
export async function startRun({ workspaceRoot, production, actionId, dryRun = false, force = false, signal = null }) {
  const registry = loadActionRegistry(workspaceRoot);
  const ctx = context(workspaceRoot, production);
  const resolved = resolveAction({ registry, actionId, passport: ctx.passport, ownerDir: ctx.ownerDir });
  const { action } = resolved;

  const unmet = unmetRequirements({ registry, actionId, passport: ctx.passport, ownerDir: ctx.ownerDir, events: ctx.events });
  if (unmet.length) throw new RunnerError('ACTION_REQUIRES', `${actionId} needs a current receipt for: ${unmet.map(s => `${s.actionId} (${s.state})`).join(', ')}.`, { unmet: unmet.map(s => s.actionId) });

  if (action.mode === 'external-spend' && force) throw new RunnerError('FORCE_FORBIDDEN', 'A paid step is never forced.');
  const done = isResumable(resolved) ? currentReceipt(ctx.events, actionId, resolved.recordedArgv) : null;
  if (done && !force) return { skipped: true, actionId, receiptId: done.id, reason: 'A succeeded receipt still matches the inputs and outputs.' };

  const spend = action.mode === 'external-spend' ? spendGate({ resolved, ...ctx }) : null;
  const gate = action.adapter === 'promote-candidate' ? checkpointGate({ resolved, ...ctx }) : null;
  const holder = readWriterLock(ctx.runsDir);
  const plan = { actionId, mode: action.mode, argv: resolved.recordedArgv, inputs: resolved.inputs, writes: resolved.writes,
    estimate: spend ? { value: spend.estimate, unit: action.spend.unit, approvalId: spend.approval.id, ceiling: spend.approval.run.ceiling } : null,
    checkpointId: gate?.checkpoint.id ?? null, writerLock: holder ? { runId: holder.runId, alive: holder.alive } : null };
  if (dryRun) return { dryRun: true, ...plan };

  const runId = crypto.randomUUID();
  const release = action.mode === 'report-only' ? () => {} : acquireWriterLock(ctx.runsDir, { runId, actionId });
  const runDir = path.join(ctx.runsDir, runId);
  const logFile = path.join(runDir, 'log.txt');
  const stateFile = path.join(runDir, 'state.json');
  const started = Date.now();
  const state = { schemaVersion: 1, runId, actionId, mode: action.mode, status: 'running', pid: process.pid, childPid: null, startedAt: new Date(started).toISOString(), endedAt: null,
    argv: plan.argv, spendApprovalId: spend?.approval.id ?? null, checkpointId: gate?.checkpoint.id ?? null, receiptId: null };
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  liveRuns.set(runId, controller);
  let result, receipt = null;
  try {
    fs.mkdirSync(runDir, { recursive: true });
    // Written before anything runs, so a crash still records that a paid approval was consumed.
    writeJsonAtomic(stateFile, state);
    fs.writeFileSync(logFile, `[runner] ${actionId} · run ${runId} · ${state.startedAt}\n[runner] argv: ${JSON.stringify(plan.argv)}\n`);
    const inputsBefore = snapshot(ctx.ownerDir, resolved.inputs);
    const outputsBefore = snapshot(ctx.ownerDir, resolved.writes);
    let archived = null;
    if (action.adapter === 'narrate') {
      archived = archiveVoice(ctx.ownerDir, runId);
      if (archived) fs.appendFileSync(logFile, `[runner] previous voice/ moved to ${archived}\n`);
    }
    if (action.adapter === 'promote-candidate') {
      try { result = { ...promoteCandidate({ ownerDir: ctx.ownerDir, render: gate.render }), timedOut: false }; }
      catch (error) { result = { exitCode: 1, signal: null, timedOut: false, output: `${error.message}\n` }; }
      fs.appendFileSync(logFile, result.output);
    } else {
      result = await spawnLogged({ argv: commandFor(workspaceRoot,resolved.argv), cwd: workspaceRoot, logFile, timeoutMs: action.timeoutMs, signal: controller.signal,
        cancelFile: path.join(runDir, cancelMarker),
        onSpawn: child => { state.childPid = child.pid ?? null; writeJsonAtomic(stateFile, state); } });
    }
    const after = context(workspaceRoot, production);
    const cancelled = controller.signal.aborted || fs.existsSync(path.join(runDir, cancelMarker)) || isCancelled(after.events, runId);
    const status = cancelled ? 'cancelled' : result.exitCode === 0 && !result.timedOut ? 'succeeded' : 'failed';
    fs.appendFileSync(logFile, `\n[runner] ${status} · exit ${result.exitCode ?? '-'}${result.signal ? ` · signal ${result.signal}` : ''}${result.timedOut ? ' · timed out' : ''} · ${Date.now() - started} ms\n`);
    const inputsAfter = snapshot(after.ownerDir, resolved.inputs);
    const outputsAfter = snapshot(after.ownerDir, resolved.writes);
    // The receipt stands while the state this step left behind is unchanged.
    const bindings = [...new Map([...inputsAfter, ...outputsAfter].map(b => [b.path, b])).values()];
    receipt = createRunEvent({ workspaceRoot, workspace: after.workspace, principal: 'agent-work', kind: 'run-receipt',
      note: `${actionId} · ${status}`, bindings,
      run: { actionId, runId, mode: action.mode, status, argv: plan.argv, inputHash: hashCanonicalHex(inputsBefore), inputsBefore, outputsBefore, outputsAfter,
        exitCode: result.exitCode ?? null, signal: result.signal ?? null, timedOut: result.timedOut, durationMs: Date.now() - started,
        logSha256: sha256(fs.readFileSync(logFile)), spendApprovalId: spend?.approval.id ?? null, estimate: plan.estimate?.value ?? null,
        checkpointId: gate?.checkpoint.id ?? null, archivedVoice: archived } });
    Object.assign(state, { status, endedAt: new Date().toISOString(), receiptId: receipt.id });
    writeJsonAtomic(stateFile, state);
    return { status, runId, actionId, receiptId: receipt.id, exitCode: result.exitCode, logTail: tail(logFile) };
  } catch (error) {
    if (fs.existsSync(runDir)) {
      Object.assign(state, { status: 'failed', endedAt: new Date().toISOString(), error: error.message });
      try { writeJsonAtomic(stateFile, state); fs.appendFileSync(logFile, `\n[runner] error: ${error.message}\n`); } catch { /* keep the original error */ }
    }
    throw error;
  } finally {
    liveRuns.delete(runId);
    signal?.removeEventListener('abort', onAbort);
    release();
  }
}

// Resume: walk the action and its predecessors in dependency order, skip every step whose receipt
// is current, run the rest, and stop at the first step that fails, is refused or is cancelled.
export async function resumeRun({ workspaceRoot, production, actionId, signal = null }) {
  const registry = loadActionRegistry(workspaceRoot);
  const steps = [];
  for (const id of dependencyOrder(registry, actionId)) {
    let outcome;
    try { outcome = await startRun({ workspaceRoot, production, actionId: id, signal }); }
    catch (error) {
      if (!(error instanceof RunnerError)) throw error;
      steps.push({ actionId: id, refused: error.code, message: error.message });
      return { completed: false, steps };
    }
    steps.push(outcome.skipped ? { actionId: id, skipped: true, receiptId: outcome.receiptId } : { actionId: id, status: outcome.status, runId: outcome.runId, receiptId: outcome.receiptId });
    if (!outcome.skipped && outcome.status !== 'succeeded') return { completed: false, steps };
  }
  return { completed: true, steps };
}

// Stop a running run. Records who asked (the entry point's lane), then stops the process.
export function cancelRun({ workspaceRoot, production, runId, principal = 'agent-work', note = '' }) {
  if (!uuid.test(runId ?? '')) throw new RunnerError('RUN_ID_INVALID', 'A run id is a UUID from `runs`.');
  const ctx = context(workspaceRoot, production);
  const stateFile = path.join(ctx.runsDir, runId, 'state.json');
  if (!fs.existsSync(stateFile)) throw new RunnerError('RUN_UNKNOWN', `No run ${runId} in this production.`);
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (state.status !== 'running') throw new RunnerError('RUN_NOT_RUNNING', `Run ${runId} is already ${state.status}.`);
  const event = createRunEvent({ workspaceRoot, workspace: ctx.workspace, principal, kind: 'run-cancel', run: { runId }, bindings: [], note });
  // The marker reaches the runner wherever it runs; the runner escalates to SIGKILL after a grace period.
  fs.writeFileSync(path.join(ctx.runsDir, runId, cancelMarker), `${event.id}\n`, { flag: 'w' });
  let stopped = false;
  const live = liveRuns.get(runId);
  if (live) { live.abort(); stopped = true; }
  // A live runner owns the stop: it knows the process tree and escalates. Signalling from here would
  // let the first process die before the runner can reach its children.
  else if (pidIsRunning(state.pid) && state.pid !== process.pid) { stopped = true; }
  else if (pidIsRunning(state.childPid)) { stopped = signalTree(state.childPid, 'SIGTERM'); }
  return { runId, cancelEventId: event.id, stopped, reason: live ? 'Aborted in process' : stopped ? 'Stop requested; the runner stops the whole process tree' : 'No live process: the run is abandoned; its receipt was never written.' };
}

function tail(file) {
  if (!fs.existsSync(file)) return '';
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, 'r');
  try {
    const length = Math.min(size, logTailBytes);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally { fs.closeSync(fd); }
}

// Every run of one production, newest first, with its live state, receipt and log tail.
export function listRuns({ workspaceRoot, production, withTail = true }) {
  const ctx = context(workspaceRoot, production);
  const receipts = new Map(ctx.events.filter(e => e.kind === 'run-receipt').map(e => [e.run.runId, e]));
  const runs = [];
  if (fs.existsSync(ctx.runsDir)) {
    for (const name of fs.readdirSync(ctx.runsDir)) {
      const file = path.join(ctx.runsDir, name, 'state.json');
      if (!uuid.test(name) || !fs.existsSync(file)) continue;
      let state;
      try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { runs.push({ runId: name, status: 'unreadable' }); continue; }
      const receipt = receipts.get(name) ?? null;
      // "running" is shown only while a real process exists; a dead runner is abandoned, not running.
      const status = state.status === 'running' && !pidIsRunning(state.pid) ? 'abandoned' : state.status;
      runs.push({ runId: name, actionId: state.actionId, mode: state.mode, status, startedAt: state.startedAt, endedAt: state.endedAt,
        receiptId: receipt?.id ?? null, receiptStale: receipt ? receipt.stale : null, cancelRequested: isCancelled(ctx.events, name),
        spendApprovalId: state.spendApprovalId ?? null, logTail: withTail ? tail(path.join(ctx.runsDir, name, 'log.txt')) : undefined });
    }
  }
  runs.sort((a, b) => String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
  const registry = loadActionRegistry(workspaceRoot);
  const steps = [...registry.actions.keys()].map(id => {
    const { resolved, ...step } = stepState({ registry, actionId: id, passport: ctx.passport, ownerDir: ctx.ownerDir, events: ctx.events });
    const action = registry.actions.get(id);
    return { ...step, title: action.title, stage: action.stage, mode: action.mode };
  });
  const pendingSpend = ctx.events.filter(e => e.kind === 'spend-approval' && !e.stale)
    .filter(e => !approvalConsumers(ctx.runsDir, ctx.events).has(e.id))
    .map(e => ({ id: e.id, actionId: e.run.actionId, ceiling: e.run.ceiling, path: e.bindings[0].path, createdAt: e.createdAt }));
  return { ownerPath: ctx.workspace.production.ownerPath, writerLock: readWriterLock(ctx.runsDir), runs, steps, unusedSpendApprovals: pendingSpend };
}

// What needs the person right now. Only real conditions: a paid step the project has bound but no
// unused approval covers; a finished, sheet-checked render waiting for the owner's checkpoint; a run
// with a live process that can be stopped. The server reads this; it never starts an action.
export function interventions({ workspaceRoot, production }) {
  const registry = loadActionRegistry(workspaceRoot);
  const ctx = context(workspaceRoot, production);
  const out = { spend: [], checkpoint: [], cancellable: [] };
  const used = approvalConsumers(ctx.runsDir, ctx.events);
  for (const action of registry.actions.values()) {
    const step = stepState({ registry, actionId: action.id, passport: ctx.passport, ownerDir: ctx.ownerDir, events: ctx.events });
    if (step.state === 'unbound' || step.state === 'current') continue;
    if (action.mode === 'external-spend') {
      const input = step.resolved.params[action.spend.input];
      const binding = bindPath(ctx.ownerDir, input);
      if (!binding.sha256) continue;
      const covered = ctx.events.some(e => e.kind === 'spend-approval' && !e.stale && !used.has(e.id) && e.run.actionId === action.id && e.bindings[0].path === input);
      if (covered) continue;
      let estimate = null, problem = null;
      try { estimate = estimateCharacters(path.join(ctx.ownerDir, input)); } catch (error) { problem = error.message; }
      out.spend.push({ actionId: action.id, title: action.title, provider: action.spend.provider ?? null, unit: action.spend.unit, estimate, problem, binding });
    }
    if (action.adapter === 'promote-candidate') {
      const unmet = unmetRequirements({ registry, actionId: action.id, passport: ctx.passport, ownerDir: ctx.ownerDir, events: ctx.events });
      const render = bindPath(ctx.ownerDir, step.resolved.params.renderOut);
      if (unmet.length || !render.sha256) continue;
      const checked = ctx.events.some(e => e.kind === 'checkpoint' && !e.stale && e.bindings[0].path === render.path && e.bindings[0].sha256 === render.sha256);
      if (!checked) out.checkpoint.push({ actionId: action.id, gate: 'promote-candidate', binding: render });
    }
  }
  if (fs.existsSync(ctx.runsDir)) {
    for (const name of fs.readdirSync(ctx.runsDir)) {
      const file = path.join(ctx.runsDir, name, 'state.json');
      if (!uuid.test(name) || !fs.existsSync(file)) continue;
      try {
        const state = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (state.status === 'running' && pidIsRunning(state.pid) && !isCancelled(ctx.events, name)) out.cancellable.push({ runId: name, actionId: state.actionId, startedAt: state.startedAt });
      } catch { /* listed as unreadable by listRuns */ }
    }
  }
  return out;
}
