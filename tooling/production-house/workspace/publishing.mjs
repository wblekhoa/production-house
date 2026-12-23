import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
// The publish plan is owned by tooling/publish (Media Studio). PH only reads it, never writes it, and never
// folds it into the workspace input hash: rescheduling a post must not stale review feedback.
import { isPostPublished, postBody, postContent, hashtagsToText } from '../../publish/lib/core.mjs';
import { isLinkedInTextPost } from '../../publish/lib/text-post.mjs';
import { scheduleTopic, UNKNOWN_TOPIC, MAX_PER_FEED_WEEK } from '../../publish/lib/schedule-topics.mjs';
import { loadPostingRules, ruleFor, scheduleIssues, feedKey, channelKey, scheduleLocal, reservesSchedule } from './posting-rules.mjs';
import { OVERDUE_GRACE_MS, postStatus, postWarning, videoStage } from '../projector/status.mjs';

const PLAN = ['publish', 'publish-plan.json'];
const MAX_BYTES = 2_000_000;
const text = (value, limit = 400) => (typeof value === 'string' && value ? value.slice(0, limit) : null);
const count = value => (Number.isFinite(value) ? value : null);

// Safe read: the publish directory and the plan must be real files inside the owner, not symlinks.
function readPlan(ownerRoot) {
  let at = ownerRoot;
  for (const part of PLAN) {
    at = path.join(at, part);
    let stat;
    try { stat = fs.lstatSync(at); } catch (error) { if (error.code === 'ENOENT') return { plan: null }; return { error: 'publish_plan_unreadable' }; }
    if (stat.isSymbolicLink()) return { error: 'publish_plan_refused_symlink' };
    if (part === PLAN.at(-1) && (!stat.isFile() || stat.size > MAX_BYTES)) return { error: 'publish_plan_unreadable' };
  }
  try { return { plan: JSON.parse(fs.readFileSync(at, 'utf8')) }; } catch { return { error: 'publish_plan_invalid' }; }
}

// Posted video files (plan.variants[id].file, e.g. publish/variants/vi-9x16.mp4): read-only, only a declared variant whose
// path matches this shape and resolves to a real file inside the owner (no symlinked segment). Never part of inputHash.
const VARIANT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const VARIANT_FILE = /^publish\/variants\/[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(mp4|mov|webm)$/;
const VIDEO_TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
function realFile(ownerRoot, rel) {
  let at = ownerRoot;
  for (const part of rel.split('/')) {
    at = path.join(at, part);
    try { if (fs.lstatSync(at).isSymbolicLink()) return null; } catch { return null; }
  }
  const stat = fs.statSync(at);
  return stat.isFile() ? { file: at, size: stat.size } : null;
}
const declaredVariants = plan => Object.entries(plan?.variants && typeof plan.variants === 'object' ? plan.variants : {})
  .filter(([id, v]) => VARIANT_ID.test(id) && typeof v?.file === 'string' && VARIANT_FILE.test(v.file)).slice(0, 12);
/** One posted video file for the PH player, or null when it is not declared, not shaped right, missing or symlinked. */
export function publishVariant({ ownerRoot, variant }) {
  if (!VARIANT_ID.test(variant ?? '')) return null;
  const { plan } = readPlan(ownerRoot);
  const entry = declaredVariants(plan).find(([id]) => id === variant);
  const media = entry && realFile(ownerRoot, entry[1].file);
  return media ? { ...media, mime: VIDEO_TYPES[entry[1].file.split('.').pop()] } : null;
}

// Files the owner uses to post by hand (owner 2026-10-22: "viết rõ path của file trong lịch"): absolute paths of the
// video (the output/ master the variant links to; for Facebook the < 100 MB cut "*.fb100.mp4" when it exists), its
// captions and thumbnail in the post language, and the platform package. Read-only; only real files are listed.
function outputFiles(ownerRoot) {
  try { return fs.readdirSync(path.join(ownerRoot, 'output'), { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name); } catch { return []; }
}
function postFiles(ownerRoot, plan, post, names) {
  const files = [];
  const add = (label, file) => { if (file && fs.existsSync(file)) files.push({ label, path: file,
    id: crypto.createHash('sha256').update(path.relative(ownerRoot, file)).digest('hex') }); };
  if (isLinkedInTextPost(post)) {
    const source = plan.variants?.[post.variant];
    if (source?.type === 'text' && source.language === 'en' && source.file === 'publish/linkedin-text.en.txt') {
      const safe = realFile(ownerRoot, source.file);
      if (safe) add('English text', safe.file);
    }
    return files;
  }
  const entry = declaredVariants(plan).find(([id]) => id === post.variant);
  const variant = entry && realFile(ownerRoot, entry[1].file);
  let video = variant?.file ?? null, stem = null;
  if (variant) {
    const ino = fs.statSync(variant.file).ino;
    const twin = names.find(n => /\.(mp4|mov)$/.test(n) && fs.statSync(path.join(ownerRoot, 'output', n)).ino === ino);
    if (twin) { video = path.join(ownerRoot, 'output', twin); stem = twin.replace(/\.(mp4|mov)$/, ''); }
  }
  const small = stem && post.platform === 'facebook' && names.find(n => n === `${stem}.fb100.mp4`);
  add(small ? 'Video (under 100 MB for Facebook)' : 'Video', small ? path.join(ownerRoot, 'output', small) : video);
  if (stem) {
    const lang = String(post.variant ?? '').split('-')[0] || 'vi';
    const base = stem.replace(/\.(en|vi)$/, '');
    add('Captions', path.join(ownerRoot, 'output', `${base}.${lang}.srt`));
    const thumbs = [`${base}.${lang}.thumbnail.png`, `${base}.thumbnail.png`];
    add('Thumbnail', path.join(ownerRoot, 'output', thumbs.find(t => names.includes(t)) ?? thumbs[1]));
  }
  const kind = { 'youtube-shorts': 'YOUTUBE', linkedin: 'LINKEDIN' }[post.platform];
  if (kind && post.postSurface === 'long-video') {
    let pkgs = [];
    // An English post on YouTube takes the English package (YOUTUBE-EN-PACKAGE-*) when there is one.
    const en = String(post.variant ?? '').startsWith('en-') && kind === 'YOUTUBE';
    try { pkgs = fs.readdirSync(path.join(ownerRoot, 'publish')).filter(n => n.startsWith(`${kind}-${en ? 'EN-' : ''}PACKAGE-`) && n.endsWith('.md')).sort(); } catch { /* none */ }
    if (pkgs.length) add('Posting package', path.join(ownerRoot, 'publish', pkgs.at(-1)));
  }
  return files;
}

// One state per post, in the order a reader cares about. "published" uses the publish tooling's own rule.
/**
 * The provider's last answer about THIS send, or nothing. Same three checks as tooling/publish
 * (`currentProviderStatus` in lib/core.mjs): an answer from another provider, about another provider post, or older than
 * the last submit belongs to an earlier send and says nothing about this one.
 */
export function providerAnswer(post) {
  const latest = post?.providerStatusLatest;
  const stale = !latest || (latest.provider && latest.provider !== post.provider)
    || (latest.providerPostId && latest.providerPostId !== post.providerPostId)
    || (latest.date && post.submittedAt && Date.parse(latest.date) < Date.parse(post.submittedAt));
  return stale ? { providerStatus: null, checkedAt: null }
    : { providerStatus: text(String(latest.status ?? '').toLowerCase(), 40), checkedAt: text(latest.date, 40) };
}

export function postState(post) {
  if (isPostPublished(post)) return 'published';
  if (post.publishStatus === 'failed') return 'failed';
  if (post.approval === 'rejected') return 'rejected';
  if (post.providerPostId && post.schedule) return 'scheduled';
  // MF-PUB-053: a verified native schedule is separate from a Buffer provider id.
  if (isLinkedInTextPost(post) && post.provider === 'manual' && post.mode === 'manual'
    && post.publishStatus === 'submitted' && post.nativeSchedule?.provider === 'linkedin-native-ui'
    && post.nativeSchedule.status === 'scheduled' && post.nativeSchedule.scheduledAt === post.schedule
    && Number.isFinite(Date.parse(post.nativeSchedule.confirmedAt))) return 'scheduled';
  if (post.approval === 'approved') return 'approved';
  return 'draft';
}

export function readPublishing({ ownerRoot, now = new Date() }) {
  const { plan, error } = readPlan(ownerRoot);
  if (error) return { source: PLAN.join('/'), error, posts: [], summary: null };
  if (!plan || !Array.isArray(plan.posts)) return null;
  const names = outputFiles(ownerRoot);
  const posts = plan.posts.slice(0, 50).filter(p => p && typeof p === 'object').map(post => {
    const metrics = post.metricsLatest && typeof post.metricsLatest === 'object' ? post.metricsLatest : null;
    return {
      routeId: text(post.routeId, 120), platform: text(post.platform, 40), account: text(post.account, 80),
      language: text(post.language, 10), variant: text(post.variant, 20), mode: text(post.mode, 20), surface: text(post.postSurface, 40),
      scheduleReserved: reservesSchedule(post), state: postState(post), approval: text(post.approval, 20), schedule: text(post.schedule, 40),
      postedAt: text(post.postedAt, 40), url: text(post.url ?? post.providerStatusLatest?.url, 500),
      providerPostId: text(post.providerPostId, 80), provider: text(post.provider, 20), error: post.publishStatus === 'failed' ? text(post.lastError, 300) : null,
      caption: text(post.caption ?? post.description, 600),
      // Full copy for the Lịch đăng post detail: exactly what the publish tool sends (body + hashtags), its own join.
      postTitle: text(post.title, 300), body: text(postBody(post), 8000), hashtags: text(hashtagsToText(post.hashtags), 1000),
      content: text(postContent(post), 9000),
      files: postFiles(ownerRoot, plan, post, names),
      // The provider's last answer and when it was asked: what tells "sent, not confirmed" from "asked, still not out".
      ...providerAnswer(post),
      metrics: metrics ? { views: count(metrics.views), likes: count(metrics.likes), comments: count(metrics.comments), date: text(metrics.date, 40) } : null,
    };
  });
  // MF-STA-002: the status every page shows, derived from the stored state, the time and the provider's last answer.
  for (const post of posts) post.status = postStatus(post, now);
  const variants = declaredVariants(plan).map(([id, v]) => ({ id, file: v.file, available: Boolean(realFile(ownerRoot, v.file)),
    posted: posts.some(p => p.variant === id && p.state === 'published') }));
  const by = state => posts.filter(p => p.state === state).length;
  const upcoming = posts.filter(p => p.state === 'scheduled' && p.schedule && Date.parse(p.schedule) >= now.getTime())
    .map(p => p.schedule).sort()[0] ?? null;
  return {
    source: PLAN.join('/'), error: null, authoritative: false, topic: scheduleTopic(ownerRoot), posts, variants,
    summary: { total: posts.length, published: by('published'), scheduled: by('scheduled'), approved: by('approved'),
      draft: by('draft'), failed: by('failed'), rejected: by('rejected'), nextSchedule: upcoming,
      unconfirmed: posts.filter(p => p.status === 'unconfirmed').length },
  };
}

// Small poster for a schedule card so the owner knows which video it is (owner 2026-11-10): the post's thumbnail file when
// there is one, else a frame of its video, scaled to a 480 px JPEG and cached outside the repo. Read-only, null when none.
const thumbCache = path.join(os.tmpdir(), 'ph-schedule-thumbs');
export async function scheduleThumbnail({ ownerRoot, routeId, run = promisify(execFile) }) {
  if (typeof routeId !== 'string') return null;
  const posts = readPublishing({ ownerRoot })?.posts?.filter(p => p.routeId === routeId) ?? [];
  if (posts.length !== 1) return null;
  const pick = ['Thumbnail', 'Video'].map(l => posts[0].files?.find(f => f.label.startsWith(l))).find(Boolean);
  if (!pick) return null;
  const real = realFile(ownerRoot, path.relative(ownerRoot, pick.path));
  if (!real) return null;
  const st = fs.statSync(real.file);
  const out = path.join(thumbCache, crypto.createHash('sha256').update(`${real.file}|${st.size}|${st.mtimeMs}|480`).digest('hex') + '.jpg');
  if (fs.existsSync(out)) return out;
  fs.mkdirSync(thumbCache, { recursive: true });
  const isVideo = /\.(mp4|mov|webm)$/i.test(real.file);
  const args = ['-v', 'error', '-y', ...(isVideo ? ['-ss', '1'] : []), '-i', real.file, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', out];
  try { await run('ffmpeg', args, { timeout: 20_000 }); } catch { return null; }
  return fs.existsSync(out) ? out : null;
}

// MF-PUB-038: native actions resolve only a current declared posting file, never a client-supplied path.
export function publishingFile({ ownerRoot, routeId, fileId }) {
  if (typeof routeId !== 'string' || !/^[a-f0-9]{64}$/.test(fileId ?? '')) return null;
  const posts = readPublishing({ ownerRoot })?.posts?.filter(p => p.routeId === routeId) ?? [];
  if (posts.length !== 1) return null;
  const item = posts[0].files?.find(f => f.id === fileId);
  if (!item) return null;
  const relative = path.relative(ownerRoot, item.path);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)
    || !/\.(mp4|mov|webm|srt|vtt|png|jpg|jpeg|webp|md|txt|pdf)$/i.test(relative)) return null;
  try { return realFile(ownerRoot, relative)?.file ?? null; } catch { return null; }
}

// ---- Studio schedule: every post of every video on one calendar, plus the checks that stop a miss or a double post.
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
// Work hours (Mon-Fri 09:00-17:00 +07, owner 2026-10-14), per-day and per-week limits now come from the channel rule
// (shared/publishing/posting-rules.json, owner 2026-11-03): each content type has its own limits.
// Never posted (owner rule): former-employer content stays out of the "finished but not posted" list.
export const NEVER_POST = ['projects/legacy/'];
const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
const weekdays = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Calendar day (YYYY-MM-DD), ISO weekday (1 = Monday) and minutes after midnight in Vietnam time. */
export function localTime(iso) {
  const ms = Date.parse(iso ?? '');
  if (!Number.isFinite(ms)) return null;
  const p = Object.fromEntries(parts.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, weekday: weekdays[p.weekday], minutes: Number(p.hour) * 60 + Number(p.minute), time: `${p.hour}:${p.minute}` };
}

/** True when video.json names a master: the video is finished and could be posted. */
export function readMaster(ownerRoot) {
  const at = path.join(ownerRoot, 'video.json');
  try {
    const stat = fs.lstatSync(at);
    if (!stat.isFile() || stat.size > MAX_BYTES) return false;
    return Boolean(JSON.parse(fs.readFileSync(at, 'utf8')).master);
  } catch { return false; }
}

/** The free-text `status` of video.json, for the stage of a finished video (same read rule as readMaster). */
export function readDeclaredStatus(ownerRoot) {
  const at = path.join(ownerRoot, 'video.json');
  try {
    const stat = fs.lstatSync(at);
    if (!stat.isFile() || stat.size > MAX_BYTES) return null;
    const status = JSON.parse(fs.readFileSync(at, 'utf8')).status;
    return typeof status === 'string' ? status.slice(0, 40) : null;
  } catch { return null; }
}

/**
 * productions: [{ key, productionId, ownerPath, title, publishing, master, status }]. Read-only: it reports, never fixes.
 * Checks: failed sends, missed schedules, the same video twice on one channel, two posts on one channel the same day,
 * work posts outside working hours, and finished videos with nothing posted or scheduled.
 */
export const MAX_PER_WEEK = MAX_PER_FEED_WEEK;
/** Monday (YYYY-MM-DD) of the week a local YYYY-MM-DD day falls in. */
export function mondayOfDay(day) {
  const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function buildSchedule({ productions, now = new Date(), rules = loadPostingRules() }) {
  const posts = [], warnings = [], undated = [], unposted = [];
  const frozen = new Set(); // projects/legacy/: never asked about, so never counted for "Kiểm lại"
  for (const production of productions) {
    const { key, productionId, title } = production;
    if (NEVER_POST.some(prefix => production.ownerPath?.startsWith(prefix))) frozen.add(key);
    const list = production.publishing?.posts ?? [];
    for (const post of list) {
      const when = post.state === 'published' ? (post.postedAt ?? post.schedule) : post.schedule;
      const local = localTime(when);
      const rule = ruleFor(rules, post);
      // One clock for the whole calendar: the status is worked out again here with the schedule's own `now`.
      const item = { ...post, status: postStatus(post, now), ruleKind: rule.kind, ruleLabel: rule.label, key, productionId, title, topic: production.publishing?.topic || UNKNOWN_TOPIC, channel: `${post.platform ?? '?'}:${post.account ?? '?'}`, when: local ? when : null, day: local?.day ?? null, time: local?.time ?? null };
      posts.push(item);
      if (!local && !['published', 'rejected', 'failed'].includes(post.state)) undated.push(item);
    }
    if (production.master && !NEVER_POST.some(prefix => production.ownerPath?.startsWith(prefix))
      && !list.some(p => p.state === 'published' || p.state === 'scheduled')) {
      // A plan whose posts wait for the owner's approval is 'awaiting-approval' (often with a proposed time already).
      const waiting = list.filter(p => p.state === 'draft' && p.approval !== 'approved' && p.approval !== 'rejected').length;
      // `stage` = where the video is, in the words of its card (a master exists, so it is at least rendered).
      const live = list.filter(p => p.state !== 'rejected');
      unposted.push({ key, productionId, title, stage: videoStage({ posts: live.map(p => ({ ...p, status: postStatus(p, now) })), status: production.status, hasRender: true }, now), reason: !production.publishing ? 'no-plan' : waiting ? 'awaiting-approval' : 'not-scheduled', pending: list.filter(p => p.state !== 'rejected').length, waiting });
    }
  }
  const warn = (kind, level, items, message) => warnings.push({ kind, level, message, posts: items.map(p => ({ key: p.key, title: p.title, channel: p.channel, routeId: p.routeId, when: p.when, state: p.state })) });
  for (const p of posts) {
    // MF-STA-003: one warning per late or refused post, filed under its cause (the post status). A post sent to the
    // provider and not yet asked about is a note, not a problem: "Kiểm lại" settles it.
    const status = p.status, issue = postWarning(p, status);
    if (issue) warn(status, issue.level, [p], issue.message);
    // A past draft (often a hand-posted route) was simply never done.
    else if (status === 'draft' && p.when && Date.parse(p.when) < now.getTime() - OVERDUE_GRACE_MS) warn('overdue', 'note', [p], 'Draft past its time, not posted');
  }
  // Only committed posts can collide; drafts (e.g. a manual Facebook route waiting for a choice) are not yet a plan.
  const active = posts.filter(p => p.state === 'published' || p.state === 'scheduled' || p.state === 'approved');
  const groups = by => active.reduce((map, p) => { const k = by(p); if (k) map.set(k, [...(map.get(k) ?? []), p]); return map; }, new Map());
  for (const items of groups(p => `${p.productionId}|${p.channel}|${p.surface ?? ''}`).values()) {
    if (items.length > 1) warn('duplicate', 'warn', items, 'One video has more than one post on this channel');
  }
  // MF-PUB-036: the same checks as suggestions and caption audit, including dated drafts.
  // Rejection alone cannot cancel a remote job. Preserve such reservations in capacity checks.
  const planned = posts.filter(p => p.day && (p.scheduleReserved ?? reservesSchedule(p)));
  const entries = planned.map(post => ({post, when:post.when, topic:post.topic}));
  const emitted = new Set();
  for (const p of planned) {
    if (p.state === 'published') continue;
    const rule = ruleFor(rules, p), local = scheduleLocal(p.when);
    for (const issue of scheduleIssues(rules, p, p.when, entries)) {
      const weekly = ['capacity','mixed-topics'].includes(issue);
      const slot = issue === 'same-slot';
      const daily = issue === 'same-day';
      const timing = ['off-day','off-slot','off-hours','spacing'].includes(issue);
      if (timing && Date.parse(p.when) < now.getTime()) continue;
      // Work-hour warnings already explain a professional weekend; avoid a duplicate off-day warning.
      if (issue === 'off-day' && rule.workHours && [0,6].includes(local.weekday)) continue;
      const key = JSON.stringify([issue, weekly ? [feedKey(p),local.week] : daily ? [channelKey(p),local.day] : slot ? [feedKey(p),Date.parse(p.when)] : [p.key,p.routeId,p.when]]);
      if (emitted.has(key)) continue;
      emitted.add(key);
      const items = weekly ? planned.filter(q => feedKey(q) === feedKey(p) && scheduleLocal(q.when).week === local.week)
        : slot ? planned.filter(q => feedKey(q) === feedKey(p) && Date.parse(q.when) === Date.parse(p.when))
        : daily ? planned.filter(q => channelKey(q) === channelKey(p) && q.day === p.day) : [p];
      const messages = {
        'same-slot': 'Several posts share one time slot in the same feed',
        capacity: rule.maxPerTopicPerWeek ? `Over this channel’s weekly limit for one topic: ${rule.maxPerTopicPerWeek}` : `Over this channel’s weekly limit for all videos: ${rule.maxPerWeek}`,
        'mixed-topics': rule.maxTopicsPerWeek ? `Over this channel’s weekly limit for topics: ${rule.maxTopicsPerWeek}` : 'This channel posts one topic a week',
        'same-day': `Over this channel’s daily limit for posts: ${rule.maxPerDay}`,
        'off-day': 'This day is not in the channel’s schedule',
        'off-slot': `This channel posts at ${(rule.times || []).join(' and ')} (Vietnam time)`,
        'off-hours': 'Outside work hours (Monday to Friday, 09:00-17:00)',
        spacing: `Too close to another post in the same feed. Minimum gap: ${rule.minSpacingHours} h`
      };
      warn(weekly ? 'too-many' : issue, 'warn', items, messages[issue]);
    }
  }
  posts.sort((a, b) => String(a.when ?? '').localeCompare(String(b.when ?? '')));
  const upcoming = posts.filter(p => p.state === 'scheduled' && p.when && Date.parse(p.when) >= now.getTime()).length;
  return {
    schemaVersion: 1, authoritative: false, generatedAt: now.toISOString(), timeZone: TIME_ZONE,
    today: localTime(now.toISOString()).day, posts, warnings, undated, unposted,
    summary: { published: posts.filter(p => p.state === 'published').length, upcoming, unconfirmed: posts.filter(p => p.status === 'unconfirmed' && !frozen.has(p.key)).length, warnings: warnings.filter(w => w.level === 'warn').length, notes: warnings.filter(w => w.level === 'note').length, unposted: unposted.length },
  };
}
