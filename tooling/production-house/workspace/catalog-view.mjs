// "Tất cả video" (MF-CAT-001…): one read-only view of every video for lookup and progress — series, format, channels,
// stage + next step, owner to-dos, views, series progress, channel cadence vs target, campaigns. Owner decisions
// 2026-11-11 (docs/product/decisions.md). Nothing here writes; the publish plan stays owned by tooling/publish.
import fs from 'node:fs';
import path from 'node:path';
import { readPublishing } from './publishing.mjs';
import { latestRender } from '../lib/library-covers.mjs';
import { STAGES, ACTIONS, ACTION_ORDER, REVIEW_STATUS, videoStage, postCounts, sortActions, actionLine, actionMarks } from '../projector/status.mjs';

const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const NEVER_POST = ['projects/legacy/'];
const DAY = 86_400_000;
const LIBRARY = 'shared/content-library/series';
const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const exists = file => { try { fs.statSync(file); return true; } catch { return false; } };

// ---- Format: the 8 formats of the media-forge CLAUDE.md table (owner 2026-10-15), from styleRef first, then contentType.
export const FORMATS = {
  'cinematic-explainer': 'Cinematic explainer', 'modern-kinetic': 'Modern Kinetic', 'modern-ui': 'Modern UI',
  editorial: 'Editorial', testimonial: 'Testimonial', 'ai-cinematic': 'AI film', 'website-walkthrough': 'Website walkthrough',
  'narrated-comic': 'Narrated comic', other: 'Other',
};
const BY_STYLE = [['modern-kinetic', 'modern-kinetic'], ['live-testimonial', 'testimonial'], ['modern-ui-screen-first', 'modern-ui'], ['editorial-collage', 'editorial']];
const BY_TYPE = {
  'voice-essay': 'cinematic-explainer', 'audio-fiction': 'narrated-comic', 'audio-fiction-pilot': 'narrated-comic',
  'website-walkthrough': 'website-walkthrough', explainer: 'modern-kinetic', 'concept-explainer': 'modern-kinetic',
  'product-onboarding': 'modern-ui', 'modern-ui': 'modern-ui', 'feature-showcase': 'modern-ui', 'product-explainer': 'modern-ui',
  'design-tutorial': 'modern-ui', 'character-narrative': 'ai-cinematic',
};
export function videoFormat(manifest = {}) {
  const style = String(manifest.styleRef ?? '');
  for (const [needle, id] of BY_STYLE) if (style.includes(needle)) return id;
  if (manifest.contentType === 'social-story') return /testimonial/.test(style) ? 'testimonial' : 'ai-cinematic';
  return BY_TYPE[manifest.contentType] ?? 'other';
}

// ---- Stage and owner to-dos: the labels, the order and the post rules live in projector/status.mjs (MF-STA-001), one
// table for the whole app. This file adds the facts only a video has: its render, its master, its open questions.
export { STAGES, videoStage };
export const TODO_KINDS = Object.fromEntries(ACTION_ORDER.map(id => [id, ACTIONS[id].label]));
// Frozen former-employer content (projects/legacy/) is never posted and asks nothing of the owner: no to-do of any kind.
// "AI đang hỏi" = an agent proposal (PH `propose`) from the last 7 days with no human-review answer, on a video not yet
// scheduled or posted, or a video marked paused. Older proposals were answered in chat (real data 11/11: progress notes on
// already-scheduled videos), and video.json `holds` are standing "never reuse" rules, so neither counts.
const QUESTION_WINDOW_MS = 7 * DAY;
export function videoTodos(video, now = new Date()) { return videoStatus(video, now).todos; }
/** Stage, owner to-dos in priority order, posts counted per to-do, and the card line (MF-STA-004). */
export function videoStatus({ ownerPath, posts = [], status, hasRender, hasVoice, hasMaster, openQuestions = [], publishError = null }, now = new Date()) {
  const live = posts.filter(p => p.state !== 'rejected');
  const stage = videoStage({ posts: live, status, hasRender, hasVoice }, now);
  if (NEVER_POST.some(prefix => ownerPath.startsWith(prefix))) return { stage, todos: [], counts: {}, line: null, marks: [] };
  const t = now.getTime();
  const counts = postCounts(live, now);
  const out = Object.keys(counts).filter(k => k !== 'unconfirmed');
  if (publishError) out.push('plan-error');
  const committed = live.some(p => ['published', 'scheduled', 'approved', 'failed'].includes(p.state));
  if (REVIEW_STATUS.has(status) && hasRender && !committed) out.push('watch-render');
  if (hasMaster && !live.length && !publishError) out.push('no-plan');
  const asking = !committed && openQuestions.some(at => t - Date.parse(at) <= QUESTION_WINDOW_MS);
  if (asking || status === 'paused') out.push('question');
  const todos = sortActions(out);
  return { stage, todos, counts, line: actionLine(todos, counts), marks: actionMarks(todos, counts) };
}

// Agent proposals still waiting for the owner (their createdAt): read-only scan of the PH event folder (workspace/model.mjs).
const EVENTS = ['source', 'qa', 'production-house-workspace', 'events'];
export function openAgentQuestions(ownerRoot) {
  let names = [];
  try { names = fs.readdirSync(path.join(ownerRoot, ...EVENTS)).filter(n => n.endsWith('.json')); } catch { return []; }
  const events = names.map(n => readJson(path.join(ownerRoot, ...EVENTS, n))).filter(e => e && typeof e === 'object');
  const human = events.filter(e => e.actor === 'human-review');
  return events.filter(e => e.kind === 'agent-proposal' && !human.some(h => h.respondsTo === e.id
    || (h.itemId === e.itemId && String(h.createdAt ?? '') > String(e.createdAt ?? '')))).map(e => String(e.createdAt ?? ''));
}

// ---- Series: series.json up the tree → video.json series → content-library parent folder → story folder → demo-ui → Lẻ.
const stripSuffix = title => String(title ?? '').replace(/\s+·\s+series\b.*$/i, '').trim();
const humanize = id => id.replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
function libraryTitle(root, id) {
  try { return stripSuffix(fs.readFileSync(path.join(root, LIBRARY, id, 'README.md'), 'utf8').match(/^#\s+(.+)$/m)?.[1]) || null; } catch { return null; }
}
export function resolveSeries(root, ownerPath, manifest = {}) {
  const parts = ownerPath.split('/');
  for (let i = parts.length - 1; i >= 1; i--) {
    const file = path.join(root, ...parts.slice(0, i), 'series.json');
    const doc = exists(file) && readJson(file);
    if (doc?.id) return { id: doc.id, title: doc.title || humanize(doc.id), file: [...parts.slice(0, i), 'series.json'].join('/') };
  }
  const s = manifest.series;
  // A content-library series keeps its series.json beside its README/PLAN (the video folders can hold other series).
  const library = id => {
    const file = `${LIBRARY}/${id}/series.json`;
    return { id, title: libraryTitle(root, id) ?? humanize(id), ...(exists(path.join(root, file)) ? { file } : {}) };
  };
  const plan = typeof s === 'object' && s ? String(s.plan ?? '').match(new RegExp(`^${LIBRARY}/([^/]+)/`))?.[1] : null;
  if (plan) return library(plan);
  for (let i = parts.length - 2; i >= 1; i--) {
    if (exists(path.join(root, LIBRARY, parts[i]))) return library(parts[i]);
  }
  if (parts[1] === 'demo-series' && parts.length >= 4) {
    const id = typeof s === 'string' && s ? s : parts[2];
    return { id, title: null };
  }
  if (parts[1] === 'demo-ui') return { id: 'demo-ui', title: 'demo-ui' };
  return { id: 'le', title: 'Single' };
}
// Episode: manifest number, else the folder name `tap-NN` or a leading `NN-` (token shorts "01-design-token-…").
// `youtube-NN-…` long cuts are numbered on their own list, so they stay unnumbered rather than collide with the shorts.
const episodeOf = (manifest, ownerPath) => {
  const e = typeof manifest.series === 'object' && manifest.series ? manifest.series.episode : manifest.episode;
  if (Number.isInteger(e)) return e;
  const m = ownerPath.match(/\/(?:tap-(\d+)|(\d{2})-[^/]+)$/);
  return m ? Number(m[1] ?? m[2]) : null;
};
// Drafts and compilations never count as an episode made or posted: pilots, pre-split `episode-NN`, `full-story-NN`.
const NOT_AN_EPISODE = /\/(?:full-story-\d+|episode-\d+|pilot[^/]*)$/;

// ---- Week maths in Vietnam time (+07, Monday start), like posting-rules.
const dayKey = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
export function weekStart(ms) {
  const day = dayKey(ms);
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return dayKey(Date.parse(`${day}T00:00:00Z`) - dow * DAY);
}
const postTime = p => Date.parse(p.state === 'published' ? (p.postedAt ?? p.schedule ?? '') : (p.schedule ?? ''));
const matches = (rule, p) => Object.entries(rule ?? {}).every(([k, v]) => (k === 'surface' ? p.surface : p[k]) === v);

// ---- Facts for one video (filesystem reads only).
const AUDIO = /\.(wav|mp3|m4a|aac|flac)$/i;
function hasAudio(dir) { try { return fs.readdirSync(dir).some(n => AUDIO.test(n)); } catch { return false; } }
export function readVideoFacts(root, production, now = new Date()) {
  const ownerRoot = path.join(root, production.ownerPath);
  const manifest = readJson(path.join(ownerRoot, 'video.json')) ?? {};
  const publishing = readPublishing({ ownerRoot, now });
  const render = latestRender(root, production.ownerPath);
  const master = typeof manifest.master === 'string' && manifest.master && exists(path.join(ownerRoot, manifest.master));
  return {
    ownerPath: production.ownerPath, productionId: production.productionId, title: production.title || production.slug,
    status: typeof manifest.status === 'string' ? manifest.status : production.status ?? null, manifest,
    posts: publishing?.posts ?? [], publishError: publishing?.error ?? null, topic: publishing?.topic ?? null, render,
    openQuestions: openAgentQuestions(ownerRoot),
    renderTime: render ? fs.statSync(path.join(root, render)).mtimeMs : null,
    hasRender: Boolean(render), hasMaster: Boolean(master), hasVoice: hasAudio(path.join(ownerRoot, 'voice')),
    series: resolveSeries(root, production.ownerPath, manifest),
  };
}

// ---- The pure part: facts in, page data out.
export function buildCatalogView({ videos, seriesPlans = {}, targets = [], campaigns = [], now = new Date() }) {
  const t = now.getTime();
  const thisWeek = weekStart(t);
  const rows = videos.map(v => {
    const { stage, todos, counts } = videoStatus(v, now);
    const posts = v.posts.filter(p => p.state !== 'rejected');
    const views = posts.reduce((sum, p) => sum + (p.metrics?.views ?? 0), 0);
    const dated = posts.map(p => ({ p, at: postTime(p) })).filter(x => Number.isFinite(x.at)).sort((a, b) => a.at - b.at);
    const channels = [...new Map(posts.map(p => [`${p.platform}|${p.account}|${p.surface ?? ''}`,
      { platform: p.platform, account: p.account, surface: p.surface ?? null, state: p.state }])).values()];
    return {
      key: v.key, ownerPath: v.ownerPath, title: v.title, project: v.ownerPath.split('/')[1] ?? null,
      series: v.series.id, episode: episodeOf(v.manifest, v.ownerPath), format: videoFormat(v.manifest),
      stage, todos, counts, line: null, marks: [], channels, views: posts.some(p => p.metrics) ? views : null,
      postedAt: dated.find(x => x.p.state === 'published')?.at ?? null, firstPostAt: dated[0]?.at ?? null,
      // Timeline week (+07 Monday, as cadence): first published post, else the earliest dated post; null = no date yet.
      postWeek: (t0 => (t0 === undefined ? null : weekStart(t0)))(dated.find(x => x.p.state === 'published')?.at ?? dated[0]?.at),
      hasCover: v.hasRender, renderTime: v.renderTime ?? null,
    };
  });

  // Series groups: title from the source, story titles from the episode title ("Thẻ Đen - Tập 1: …" → "Thẻ Đen").
  const groups = new Map();
  for (const [i, v] of videos.entries()) {
    const id = v.series.id;
    if (!groups.has(id)) groups.set(id, { id, title: v.series.title, videos: [], episodes: new Set(), posted: new Set(), loose: new Set(), loosePosted: new Set() });
    const g = groups.get(id), row = rows[i];
    g.videos.push(row.key);
    if (NOT_AN_EPISODE.test(v.ownerPath)) continue;
    if (!g.title) g.title = String(v.title).split(/\s+-\s+Tập\s+\d+/i)[0].trim() || humanize(id);
    // Numbered videos count by episode; unnumbered ones (YouTube long cuts of an episode) count only in a series with no
    // numbers at all (demo-ui), so "11/12 tập" is never inflated by a second cut of the same episode.
    const [made, posted, ep] = row.episode === null ? [g.loose, g.loosePosted, v.ownerPath] : [g.episodes, g.posted, row.episode];
    if (row.episode !== null) g.numbered = true;
    if (v.hasRender) made.add(ep);
    if (row.stage === 'da-dang') posted.add(ep);
  }
  const series = [...groups.values()].map(g => ({
    id: g.id, title: g.title || humanize(g.id), count: g.videos.length,
    made: (g.numbered ? g.episodes : g.loose).size, posted: (g.numbered ? g.posted : g.loosePosted).size,
    planned: Number.isInteger(seriesPlans[g.id]) ? seriesPlans[g.id] : null,
    latest: Math.max(0, ...g.videos.map(k => rows.find(r => r.key === k)?.renderTime ?? 0)),
  })).sort((a, b) => (a.id === 'le') - (b.id === 'le') || b.latest - a.latest || a.title.localeCompare(b.title, 'vi'));

  // Channel cadence this week: published + scheduled/approved posts dated inside the +07 week, against the target.
  // The owner counts videos, not posts ("2 video mỗi chủ đề mỗi tuần"): one video on the feed and in a group counts once.
  // Topic = the publishing topic (publish/lib/schedule-topics.mjs), the same one Lịch đăng uses, not the catalog series.
  const allPosts = videos.flatMap(v => v.posts.filter(p => p.state !== 'rejected').map(p => ({ ...p, video: v.key, topic: v.topic ?? v.series.id })));
  const inWeek = p => { const at = postTime(p); return Number.isFinite(at) && weekStart(at) === thisWeek && ['published', 'scheduled', 'approved'].includes(p.state); };
  const cadence = targets.map(target => {
    const own = allPosts.filter(p => matches(target.match, p) && inWeek(p));
    const ids = new Set(own.map(p => p.video));
    const perTopic = {};
    for (const p of own) (perTopic[p.topic] ??= new Set()).add(p.video);
    return { label: target.label, match: target.match, perTopic: 'perTopicPerWeek' in target, perWeek: target.perWeek ?? null, perTopicPerWeek: target.perTopicPerWeek ?? null,
      count: ids.size, posted: new Set(own.filter(p => p.state === 'published').map(p => p.video)).size,
      topics: Object.fromEntries(Object.entries(perTopic).map(([k, s]) => [k, s.size])) };
  });

  // Campaigns: each (video × campaign channel) is posted / scheduled / missing; planned items without a video are missing.
  const byPath = new Map(videos.map((v, i) => [v.ownerPath, { v, row: rows[i] }]));
  const campaignRows = campaigns.map(normalizeCampaign).filter(Boolean).map(c => {
    let posted = 0, scheduled = 0, missing = 0;
    const channelsOf = Math.max(1, c.channels.length);
    const members = c.videos.map(p => byPath.get(p)).filter(Boolean);
    // A listed video the catalog does not know (moved, renamed, not made yet) is missing on every campaign channel.
    missing += (c.videos.length - members.length) * channelsOf;
    const short = new Set();
    for (const m of members) for (const ch of c.channels) {
      const hit = m.v.posts.filter(p => p.state !== 'rejected' && matches(ch, p));
      if (hit.some(p => p.state === 'published')) posted++;
      else if (hit.some(p => p.state === 'scheduled' || p.state === 'approved')) scheduled++;
      else { missing++; short.add(m); }
    }
    missing += c.planned.length * channelsOf;
    const ends = Date.parse(`${c.end}T23:59:59+07:00`);
    const ending = c.status === 'approved' && missing > 0 && Number.isFinite(ends) && ends >= t && ends - t <= 7 * DAY;
    // Only the member videos still short of a post carry the to-do; the to-do count is per campaign (below).
    if (ending) for (const { row } of short) if (!row.todos.includes('campaign-ending')) row.todos = sortActions([...row.todos, 'campaign-ending']);
    return { id: c.id, title: c.title, goal: c.goal ?? null, start: c.start, end: c.end, status: c.status,
      videos: members.map(m => m.row.key), planned: c.planned.map(p => p.title), posted, scheduled, missing, ending };
  });

  // The card's marks (and their text fallback) are written last: a campaign can add a to-do to a video above.
  for (const row of rows) { row.line = actionLine(row.todos, row.counts); row.marks = actionMarks(row.todos, row.counts); }
  const unconfirmed = rows.reduce((sum, r) => sum + (r.counts.unconfirmed ?? 0), 0);
  const todos = Object.fromEntries(Object.keys(TODO_KINDS).map(k => [k, rows.filter(r => r.todos.includes(k)).length]));
  todos['campaign-ending'] = campaignRows.filter(c => c.ending).length;
  return { schemaVersion: 1, authoritative: false, generatedAt: now.toISOString(), week: thisWeek,
    formats: FORMATS, stages: STAGES, todoKinds: TODO_KINDS, videos: rows, series, cadence, campaigns: campaignRows, todos, unconfirmed };
}

// Campaign files are drafted by the AI by hand, so a wrong shape is dropped here instead of breaking the whole page.
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function normalizeCampaign(c) {
  if (!isObj(c) || typeof c.id !== 'string' || !c.id || typeof c.title !== 'string') return null;
  const list = (x, ok) => (x === undefined ? [] : Array.isArray(x) && x.every(ok) ? x : null);
  const videos = list(c.videos, p => typeof p === 'string'), channels = list(c.channels, isObj), planned = list(c.planned, isObj);
  return videos && channels && planned ? { ...c, videos, channels, planned } : null;
}

// ---- Loader: catalog + files → view. Targets/campaigns/series plans are optional files; a bad file is skipped, not fatal.
export function loadCatalogView({ root, entries, now = new Date() }) {
  const videos = entries.map(({ key, production }) => ({ key, ...readVideoFacts(root, production, now) }));
  const targets = readJson(path.join(root, 'shared/publishing/channel-targets.json'))?.channels ?? [];
  const dir = path.join(root, 'shared/publishing/campaign-plans');
  let campaigns = [];
  try { campaigns = fs.readdirSync(dir).filter(n => n.endsWith('.json')).map(n => readJson(path.join(dir, n))); } catch { /* none yet */ }
  const seriesPlans = {};
  for (const v of videos) if (v.series.file && !(v.series.id in seriesPlans)) {
    const planned = readJson(path.join(root, v.series.file))?.planned;
    if (Number.isInteger(planned)) seriesPlans[v.series.id] = planned;
  }
  return buildCatalogView({ videos, seriesPlans, targets: Array.isArray(targets) ? targets : [], campaigns, now });
}

// ---- Channel target edit (MF-CAT-015, owner 2026-11-11 "Tôi muốn tự đặt chỉ tiêu từng kênh trong PH").
// Only an existing row (exact `match`) changes, only its own target field (Facebook counts per topic), a whole number
// 0-100 or null (= "chỉ đếm"). The row's line is rewritten in the file's own style; every other byte stays; temp + rename.
export const TARGETS_FILE = 'shared/publishing/channel-targets.json';
const sameMatch = (a, b) => a && b && typeof a === 'object' && typeof b === 'object'
  && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]);
const inline = v => (v && typeof v === 'object' && !Array.isArray(v)
  ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')}}` : JSON.stringify(v));
export function saveChannelTarget(root, input, now = new Date()) {
  if (!input || typeof input !== 'object' || Object.keys(input).some(k => !['match', 'value'].includes(k))) return { status: 400, body: { code: 'invalid_target' } };
  const { match, value } = input;
  if (!(value === null || (Number.isInteger(value) && value >= 0 && value <= 100))) return { status: 400, body: { code: 'invalid_target', message: 'A target is a whole number from 0 to 100, or empty.' } };
  const file = path.join(root, TARGETS_FILE);
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return { status: 404, body: { code: 'targets_missing' } }; }
  const lines = text.split('\n');
  const parse = l => { try { return JSON.parse(l.trim().replace(/,$/, '')); } catch { return null; } };
  const i = lines.findIndex(l => sameMatch(parse(l)?.match, match));
  if (i < 0) return { status: 404, body: { code: 'unknown_channel' } };
  const row = parse(lines[i]);
  const field = 'perTopicPerWeek' in row ? 'perTopicPerWeek' : 'perWeek';
  const next = { ...row, [field]: value, source: `owner ${new Date(now.getTime() + 7 * 3600e3).toISOString().slice(0, 10)} in TakeGrain` };
  lines[i] = lines[i].match(/^\s*/)[0] + inline(next) + (lines[i].trimEnd().endsWith(',') ? ',' : '');
  const out = lines.join('\n');
  try { JSON.parse(out); } catch { return { status: 500, body: { code: 'targets_unwritable' } }; }
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, out); fs.renameSync(tmp, file);
  return { status: 200, body: { label: row.label, field, value } };
}
