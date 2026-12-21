import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './core.mjs';

// MF-PUB-026: owner correction2026-10-27, two videos TOTAL per feed/week, one topic.
export const MAX_PER_FEED_WEEK = 2;
export const UNKNOWN_TOPIC = 'unknown';

// Reuse series canon; never infer a new topic from a title/caption or one bucket per video.
export function scheduleTopic(projectDir, { root = ROOT } = {}) {
  if (!projectDir) return UNKNOWN_TOPIC;
  try {
    const file = path.join(projectDir, 'video.json');
    const stat = fs.lstatSync(file);
    if (stat.isFile() && !stat.isSymbolicLink() && stat.size <= 2_000_000) {
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      const match = typeof manifest.series?.plan === 'string'
        && manifest.series.plan.match(/^shared\/content-library\/series\/([a-z0-9][a-z0-9-]*)\/[^/]+\.md$/);
      if (match) return `series:${match[1]}`;
    }
  } catch { /* Missing/invalid metadata stays conservative. */ }
  const parent = path.basename(path.dirname(projectDir));
  if (/^[a-z0-9][a-z0-9-]*$/.test(parent)) {
    try {
      if (fs.statSync(path.join(root, 'shared/content-library/series', parent)).isDirectory()) return `series:${parent}`;
    } catch { /* Not a known series. */ }
  }
  return UNKNOWN_TOPIC;
}

export function scheduleFeed(post) {
  return JSON.stringify([post.platform || '', post.account || '', post.postSurface ?? post.surface ?? '']);
}

export function scheduleWeek(value, offsetMin = 420) {
  const d = new Date(new Date(value).getTime() + offsetMin * 60_000);
  if (!Number.isFinite(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function feedWeekKey(post, value, offsetMin = 420) {
  return JSON.stringify([scheduleFeed(post), scheduleWeek(value, offsetMin)]);
}

// Counts include the candidate when proposing a slot. Unknown is one shared topic bucket.
export function weeklyScheduleIssue(topics) {
  if (topics.length > MAX_PER_FEED_WEEK) return 'capacity';
  if (new Set(topics).size > 1) return 'mixed-topics';
  return null;
}
