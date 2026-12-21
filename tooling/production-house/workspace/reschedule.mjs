// "Dời lịch" (MF-PUB-052): the server side of moving a Buffer-queued post from PH. PH decides only whether the request
// is allowed (projector/post-reschedule.mjs holds those rules); the move itself is tooling/publish's own command
// (`reschedule.mjs --live`, MF-PUB-018): Buffer editPost with the new time, read the post back, and only then save the
// plan. Nothing here writes a plan, and the arguments are built from PH's own read, never from the browser's text.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadPlan } from '../../publish/lib/core.mjs';
import { approvalSnapshotIssue } from '../../publish/lib/approval.mjs';
import { queueRoot } from './feedback-queue.mjs';

/** A PH server started inside a linked git worktree serves a copy of the plans: a move there would change Buffer and
 *  save the new time only in that copy, so the studio's own plan would keep the old time. Refused. */
export const isLinkedWorktree = root => queueRoot(root) !== root;

/** The command line, apart from the node binary. `live: false` is the tool's dry run (no provider call), for checks. */
export function rescheduleArgs({ root, projectDir, routeId, at, live = true }) {
  return [path.join(root, 'tooling/publish/reschedule.mjs'), projectDir, '--post', routeId, '--at', at, ...(live ? ['--live'] : [])];
}

/**
 * Since 2026-11-11 the tool sends Buffer the new time only, so nothing of the plan's copy reaches Buffer on a move. This
 * check stays as a guard against moving a post whose plan drifted from its approval (review sync can rewrite a caption):
 * the owner sees that first. Read-only: null when the one post named is still exactly what was approved, else
 * `{ code, detail }`. Uses the publish tool's own approval check, so both sides mean the same thing.
 */
export function approvedCopyIssue({ projectDir, routeId }) {
  const plan = loadPlan(projectDir);
  const named = (plan.posts ?? []).filter(post => post.routeId === routeId);
  if (named.length !== 1) return { code: 'not_found', detail: '' };
  if (named[0].approval !== 'approved') return { code: 'not_approved', detail: '' };
  const issue = approvalSnapshotIssue(named[0], { projectDir, plan });
  return issue ? { code: 'copy_changed', detail: issue.slice(0, 300) } : null;
}

// What the tool says when nothing was moved anywhere. Two kinds, because the owner is told which: Buffer answered no,
// or the tool stopped on its own checks before it called Buffer. Every other message may come after Buffer was edited.
export const BUFFER_SAID_NO = /^Buffer editPost failed:/u;
export const TOOL_STOPPED = /^(--at must be in the future|Choose --at|Select exactly one post|Post is already published|Post is not queued in Buffer|Buffer post not found|Buffer post is not waiting|Buffer post is due within 5 minutes|linkedin: text-only posts are retired)/u;

/**
 * Run the move. Resolves when the tool exits 0 (Buffer moved, read back, plan saved). Rejects with `refused: 'buffer'` or
 * `'tool'` when the tool's own words say nothing was moved, and with `refused: false` for everything else (a timeout, a broken
 * connection, "Buffer still shows …"): then Buffer may or may not hold the new time, and the caller must say so.
 */
export async function runRescheduleTool(input) {
  try { await promisify(execFile)(process.execPath, rescheduleArgs(input), { cwd: input.root, timeout: 120_000, maxBuffer: 1024 * 1024 }); }
  catch (error) {
    const said = String(error?.stderr ?? '').trim().split('\n').pop() ?? '';
    throw Object.assign(new Error(said || 'reschedule tool failed'), { refused: BUFFER_SAID_NO.test(said) ? 'buffer' : TOOL_STOPPED.test(said) ? 'tool' : false, said: said.slice(0, 300) });
  }
}
