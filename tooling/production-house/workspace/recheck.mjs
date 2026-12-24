// Compatibility helpers for historical records. No provider commands run from data folders.
import fs from 'node:fs';
import path from 'node:path';
import { acquireLock, ROOT as PUBLISH_ROOT } from '../../publish/lib/core.mjs';
import { NEVER_POST } from './publishing.mjs';

/** Posts asked per click: one provider call each, and Buffer limits calls per window. The rest waits for the next click. */
export const RECHECK_LIMIT = 10;
/** A route id TakeGrain is willing to hand to the collector as an argument (it is read from a plan file, so it is checked). */
export const ROUTE_ID = /^[a-z0-9][a-z0-9._-]{0,119}$/iu;
const RATE_LIMIT = /rate limit|too many requests/iu;

/**
 * The lock tooling/publish's run-due takes before it sends posts and saves plans (the 15-minute LaunchAgent goes through
 * it). Throws when another process holds it; returns the release function. One name, one lock file, one owner: TakeGrain takes
 * the publish tool's own lock and never keeps a second one. The lock file lives in the checkout this code runs from, so
 * a TakeGrain pointed at another folder (`--root`) would lock the wrong place: that is refused (`code: 'wrong_root'`).
 */
export function publishLock(root) {
  if (fs.realpathSync(PUBLISH_ROOT) !== fs.realpathSync(root)) throw Object.assign(new Error('TakeGrain does not run from the folder it serves'), { code: 'wrong_root' });
  return acquireLock('publish-run-due');
}

/**
 * Which posts one click asks about: status `unconfirmed` (MF-STA-002), longest overdue first, at most `limit`, grouped
 * per video. `productions` = [{ key, ownerPath, ownerRoot, publishing }] with `publishing` from readPublishing. Frozen
 * former-employer videos (projects/legacy/) are never asked about, as they never get a to-do.
 * `waiting` counts the posts that can be asked. `unreachable` counts the ones that cannot: the collector's `--route`
 * matches a post's route id or its platform, so an id that is not a plain id, or that names more than one post of its
 * plan (a second post with the same id, or a post whose platform is that word), would ask about the wrong post.
 */
export function recheckTargets(productions, { only = null, limit = RECHECK_LIMIT } = {}) {
  const waiting = [];
  let unreachable = 0;
  for (const production of productions) {
    if (only && production.key !== only) continue;
    if (NEVER_POST.some(prefix => String(production.ownerPath ?? '').startsWith(prefix))) continue;
    const posts = production.publishing?.posts ?? [];
    const names = id => posts.filter(p => p.routeId === id || p.platform === id).length;
    for (const post of posts) {
      if (post.status !== 'unconfirmed') continue;
      if (!ROUTE_ID.test(post.routeId ?? '') || names(post.routeId) !== 1) { unreachable += 1; continue; }
      waiting.push({ production, routeId: post.routeId, due: Date.parse(post.schedule ?? '') || 0 });
    }
  }
  waiting.sort((a, b) => a.due - b.due);
  const byVideo = new Map();
  for (const { production, routeId } of waiting.slice(0, limit)) {
    if (!byVideo.has(production.key)) byVideo.set(production.key, { key: production.key, ownerRoot: production.ownerRoot, routes: [] });
    byVideo.get(production.key).routes.push(routeId);
  }
  const targets = [...byVideo.values()];
  return { targets, picked: targets.reduce((sum, t) => sum + t.routes.length, 0), waiting: waiting.length, unreachable };
}

// Historical plans are read-only. Only the independent channels route contacts providers.
export async function runCollector() { throw Error('Use channels sync.'); }

/**
 * Run one click. `read(target)` re-reads that video's posts after the tool wrote (readPublishing), so the counts are the
 * statuses the pages will show, never the tool's own words. Stops at the first rate-limit answer, and at the first video
 * the tool could not finish (`halted`): the caller holds the publish lock for the whole run, so a tool that hangs or
 * breaks must not be tried again for every remaining video.
 * Returns { checked, published, stuck, failed, unanswered, limited, halted } in posts.
 */
export async function runRecheck({ root, targets, runner = runCollector, read }) {
  const out = { checked: 0, published: 0, stuck: 0, failed: 0, unanswered: 0, limited: false, halted: false };
  for (const target of targets) {
    let report = null;
    try { report = await runner({ root, projectDir: target.ownerRoot, routes: [...target.routes] }); } catch { out.halted = true; }
    const after = new Map((read(target)?.posts ?? []).map(p => [p.routeId, p.status]));
    for (const routeId of target.routes) {
      const status = after.get(routeId);
      out.checked += 1;
      if (status === 'published') out.published += 1;
      else if (status === 'stuck') out.stuck += 1;
      else if (status === 'failed') out.failed += 1;
      else out.unanswered += 1;
    }
    if (out.halted) break;
    if ((report?.results ?? []).some(r => RATE_LIMIT.test(String(r?.error ?? '')))) { out.limited = true; break; }
  }
  return out;
}
