import fs from 'node:fs';
import path from 'node:path';
import { ROOT, findPublishProjects, loadPlan, isPostPublished } from './core.mjs';
import { submissionReservations } from './submission.mjs';
import { scheduleTopic, scheduleFeed } from './schedule-topics.mjs';

// Per-channel posting limits by content type (shared/publishing/posting-rules.json, owner 2026-11-03). All schedule consumers read it.
const FILE = path.join('shared', 'publishing', 'posting-rules.json');
const FALLBACK = { default: { kind: 'other', label: 'Khác', maxPerDay: 1, maxPerWeek: null, oneTopicPerWeek: false, workHours: false }, channels: [] };
const limit = v => (Number.isInteger(v) && v > 0 ? v : null);

function normalize(entry) {
  return { kind: String(entry.kind ?? 'other'), label: String(entry.label ?? entry.kind ?? 'Khác'), maxPerDay: limit(entry.maxPerDay), maxPerWeek: limit(entry.maxPerWeek),
    oneTopicPerWeek: entry.oneTopicPerWeek === true, maxPerTopicPerWeek: limit(entry.maxPerTopicPerWeek), maxTopicsPerWeek: limit(entry.maxTopicsPerWeek), workHours: entry.workHours === true,
    days: entry.days ?? null, times: entry.times ?? null, minSpacingHours: entry.minSpacingHours ?? null, appendOnly: entry.appendOnly === true };
}

/** Missing or malformed policy must not silently authorize a different cadence. */
export function loadPostingRules({ root = ROOT, file = process.env.PUBLISH_POSTING_RULES_FILE || path.join(root, FILE) } = {}) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 200_000) throw new Error('unsafe rule file');
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    validateRules(raw);
    return parseRules(raw);
  } catch (error) { throw new Error(`Cannot load posting rules: ${error.message}`, {cause:error}); }
}

function validateRules(raw) {
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!plain(raw) || !plain(raw.default) || !Array.isArray(raw.channels)) throw new Error('invalid rule structure');
  for (const entry of [raw.default,...raw.channels]) {
    if (!plain(entry)) throw new Error('invalid rule');
    const fields = new Set(['kind','label','maxPerDay','maxPerWeek','oneTopicPerWeek','maxPerTopicPerWeek','maxTopicsPerWeek','workHours','days','times','minSpacingHours','appendOnly','match','source']);
    if (Object.keys(entry).some(key => !fields.has(key))) throw new Error('unknown rule field');
    if (['maxPerDay','maxPerWeek','oneTopicPerWeek','workHours'].some(key => !Object.hasOwn(entry,key))) throw new Error('missing rule limit');
    for (const name of ['maxPerDay','maxPerWeek','maxPerTopicPerWeek','maxTopicsPerWeek']) {
      if (entry[name] != null && !(Number.isInteger(entry[name]) && entry[name] > 0)) throw new Error(`invalid ${name}`);
    }
    for (const name of ['workHours','oneTopicPerWeek','appendOnly']) {
      if (entry[name] !== undefined && typeof entry[name] !== 'boolean') throw new Error(`invalid ${name}`);
    }
    if (entry.days != null && (!Array.isArray(entry.days) || !entry.days.length || entry.days.some(d=>!Number.isInteger(d)||d<0||d>6))) throw new Error('invalid days');
    if (entry.times != null && (!Array.isArray(entry.times) || !entry.times.length || entry.times.some(t=>typeof t!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))) throw new Error('invalid times');
    if (entry.minSpacingHours != null && !(Number.isFinite(entry.minSpacingHours) && entry.minSpacingHours >= 0)) throw new Error('invalid spacing');
  }
  for (const entry of raw.channels) {
    if (!plain(entry.match) || !Object.keys(entry.match).length || Object.entries(entry.match).some(([k,v])=>!['platform','account','surface'].includes(k)||typeof v!=='string')) throw new Error('invalid channel match');
  }
}

export function parseRules(raw) {
  const channels = (Array.isArray(raw?.channels) ? raw.channels : []).filter(c => c && typeof c.match === 'object' && c.match)
    .map(c => ({ match: { platform: c.match.platform, account: c.match.account, surface: c.match.surface }, rule: normalize(c) }));
  return { default: normalize(raw?.default ?? FALLBACK.default), channels };
}

/** The rule for one post: first entry whose declared match fields all equal the post, else the default. */
export function ruleFor(rules, post) {
  const hit = rules.channels.find(({ match }) => [['platform', post.platform], ['account', post.account], ['surface', post.postSurface ?? post.surface ?? '']]
    .every(([field, value]) => match[field] === undefined || match[field] === value));
  return hit ? hit.rule : rules.default;
}

/** 'capacity' (over maxPerWeek or maxPerTopicPerWeek), 'mixed-topics' (oneTopicPerWeek and several topics, or over maxTopicsPerWeek) or null. */
export function weeklyIssue(rule, topics) {
  if (rule.maxPerWeek !== null && topics.length > rule.maxPerWeek) return 'capacity';
  if (rule.oneTopicPerWeek && new Set(topics).size > 1) return 'mixed-topics';
  if (rule.maxPerTopicPerWeek != null && topics.some(topic => topics.filter(t => t === topic).length > rule.maxPerTopicPerWeek)) return 'capacity';
  if (rule.maxTopicsPerWeek != null && new Set(topics).size > rule.maxTopicsPerWeek) return 'mixed-topics';
  return null;
}

export const channelKey = p => JSON.stringify([p.platform || '', p.account || '']);
export const feedKey = p => JSON.stringify([p.platform || '', p.account || '', p.postSurface ?? p.surface ?? '']);
export function scheduleLocal(value) {
  const d = new Date(Date.parse(value) + 420 * 60_000);
  if (!Number.isFinite(d.getTime())) return null;
  const day = d.toISOString().slice(0, 10), time = d.toISOString().slice(11, 16), weekday = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - ((weekday + 6) % 7));
  return {day, time, weekday, week: d.toISOString().slice(0, 10)};
}

// MF-PUB-036: entries include the candidate exactly once. Same calendar checks for all three consumers.
export function scheduleIssues(rules, post, when, entries) {
  const rule = ruleFor(rules, post), local = scheduleLocal(when);
  if (!local) return ['invalid-time'];
  const issues = [];
  if (rule.days && !rule.days.includes(local.weekday)) issues.push('off-day');
  if (rule.times && !rule.times.includes(local.time)) issues.push('off-slot');
  if (rule.workHours && (local.weekday === 0 || local.weekday === 6 || local.time < '09:00' || local.time > '17:00')) issues.push('off-hours');
  const dated = entries.map(e => ({...e, local: scheduleLocal(e.when)})).filter(e => e.local);
  const daily = dated.filter(e => channelKey(e.post) === channelKey(post) && e.local.day === local.day);
  if (rule.maxPerDay !== null && daily.length > rule.maxPerDay) issues.push('same-day');
  const feed = dated.filter(e => feedKey(e.post) === feedKey(post));
  if (feed.filter(e => Date.parse(e.when) === Date.parse(when)).length > 1) issues.push('same-slot');
  const weekly = weeklyIssue(rule, feed.filter(e => e.local.week === local.week).map(e => e.topic));
  if (weekly) issues.push(weekly);
  // The caller supplies the candidate's own entry as the only identical object.
  if (rule.minSpacingHours > 0 && feed.some(e => e.post !== post && Math.abs(Date.parse(e.when) - Date.parse(when)) < rule.minSpacingHours * 3600000)) issues.push('spacing');
  return [...new Set(issues)];
}

/** Rejection is local intent, not proof of remote cancellation; failed dated posts still occupy their slot. */
export const reservesSchedule = post => Boolean((post.approval !== 'rejected' && post.state !== 'rejected')
  || post.providerPostId || post.postedAt || post.state === 'published' || ['submitted','posted'].includes(post.publishStatus));

export function calendarEntries(plan, flags = {}) {
  const currentDir = flags.calendarProjectDir || plan.__projectDir;
  const plans = [{ dir: currentDir, plan }];
  const root = flags['calendar-root'] || process.env.PUBLISH_CALENDAR_ROOT;
  for (const dir of findPublishProjects(root ? path.resolve(root) : undefined)) {
    if (currentDir && path.resolve(dir) === path.resolve(currentDir)) continue;
    plans.push({ dir, plan: loadPlan(dir) });
  }
  const entries = [];
  for (const { dir, plan: other } of plans) {
    const topic = scheduleTopic(dir);
    const add = (post, value, reservedTopic = topic, receipt = false) => {
      const date = new Date(value || '');
      if (!Number.isFinite(date.getTime())) return;
      const feed = scheduleFeed(post);
      const identity = post.routeId || post.variant || '';
      const key = JSON.stringify([dir || '', identity, feed, date.toISOString()]);
      const matches = receipt ? entries.filter(e => e.key === key) : [];
      if (matches.length) {
        for (const entry of matches) entry.topic = reservedTopic;
      } else entries.push({key, feed, date, topic: reservedTopic, post});
    };
    // Local rejection is not evidence that a provider job was cancelled.
    for (const post of other.posts || []) {
      if (reservesSchedule(post)) add(post, post.postedAt || post.schedule);
    }
    for (const receipt of dir ? submissionReservations(dir) : []) {
      if ((other.posts || []).some(post => isPostPublished(post) && post.providerPostId === receipt.response?.id)) continue;
      add(receipt.reservation, receipt.reservation.schedule, receipt.reservation.scheduleTopic || topic, true);
    }
  }
  return entries.map(({key, ...entry}) => entry);
}
