import { loadPlan } from '../../publish/lib/core.mjs';
import { approvalSnapshotIssue } from '../../publish/lib/approval.mjs';
import { queueRoot } from './feedback-queue.mjs';

/** A PH server started inside a linked git worktree serves a copy of the plans: a move there would change Buffer and
 *  save the new time only in that copy, so the studio's own plan would keep the old time. Refused. */
export const isLinkedWorktree = root => queueRoot(root) !== root;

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

export async function runRescheduleTool() { throw Error('Historical plans are read-only.'); }
