// One writer per production. Same create-exclusive pattern as acquireLock in
// tooling/publish/lib/core.mjs, minus its reclaim branch: spec §12 and §19 say an unknown or stale
// writer lease fails closed and is never force-reclaimed because a timer fired or a pid looks dead.
// The owner releases a dead holder by hand (`runs --release-lock <runId>`). Nothing is deleted:
// a released lock is moved into its run directory as evidence.
import fs from 'node:fs';
import path from 'node:path';
import { RunnerError } from './registry.mjs';

const lockName = 'writer.lock';

export function pidIsRunning(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === 'EPERM'; }
}

export function readWriterLock(runsDir) {
  const file = path.join(runsDir, lockName);
  if (!fs.existsSync(file)) return null;
  let holder;
  try { holder = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { holder = { unreadable: true }; }
  return { ...holder, alive: pidIsRunning(holder.pid), path: file };
}

export function acquireWriterLock(runsDir, { runId, actionId }) {
  fs.mkdirSync(runsDir, { recursive: true });
  const file = path.join(runsDir, lockName);
  let fd;
  try { fd = fs.openSync(file, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const holder = readWriterLock(runsDir);
    throw new RunnerError('WRITER_LOCK_HELD',
      `Production already has a writer: run ${holder?.runId ?? '?'} (${holder?.actionId ?? '?'}, pid ${holder?.pid ?? '?'}, ${holder?.alive ? 'running' : 'NOT running'}). `
      + (holder?.alive ? 'Wait for it or cancel it.' : 'The holder is gone; check `runs`, then release it by hand with `runs --release-lock <runId>`.'),
      { holder });
  }
  try { fs.writeFileSync(fd, `${JSON.stringify({ pid: process.pid, runId, actionId, startedAt: new Date().toISOString() })}\n`); }
  finally { fs.closeSync(fd); }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    moveLockInto(runsDir, runId, 'writer.lock.done');
  };
}

function moveLockInto(runsDir, runId, name) {
  const runDir = path.join(runsDir, runId);
  fs.mkdirSync(runDir, { recursive: true });
  const target = path.join(runDir, name);
  if (fs.existsSync(target)) throw new RunnerError('WRITER_LOCK_RELEASE_CONFLICT', `${target} already exists`);
  fs.renameSync(path.join(runsDir, lockName), target);
}

// Manual release: only the named run, and only when its process is gone.
export function releaseWriterLockByHand(runsDir, runId) {
  const holder = readWriterLock(runsDir);
  if (!holder) throw new RunnerError('WRITER_LOCK_ABSENT', 'No writer lock is held for this production.');
  if (holder.runId !== runId) throw new RunnerError('WRITER_LOCK_MISMATCH', `The lock is held by run ${holder.runId ?? '?'}, not ${runId}.`);
  if (holder.alive) throw new RunnerError('WRITER_LOCK_ALIVE', `Run ${runId} still has a live process (pid ${holder.pid}); cancel it instead.`);
  moveLockInto(runsDir, runId, 'writer.lock.released');
  return holder;
}
