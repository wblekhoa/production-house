// PH feedback basket (MF-PUB-045, owner 2026-11-11): notes on posts and videos, gathered in one basket and copied as one
// prompt for an AI agent. This module is the logic only: pure functions, no DOM and no storage access. The UI
// (feedback-basket-ui.mjs) owns both. Phase 2 (MF-PUB-051): the same notes are saved in a queue file the AI reads
// (workspace/feedback-queue.mjs); the note states, the "changed since the note" rule and the prompt text stay here.
import { t, dataText } from './i18n.mjs';

export const FEEDBACK_KEY = 'ph-feedback-basket';
export const NOTE_LIMIT = 600;
export const REPORT_LIMIT = 600;

/** Where a saved note stands. `local` = only in this browser (the queue could not be reached). Tones as in status.mjs. */
export const NOTE_STATES = {
  open: { label: t('Waiting for AI'), tone: 'active' },
  handled: { label: t('Handled by AI'), tone: 'done' },
  'needs-owner': { label: t('AI needs you'), tone: 'held' },
  local: { label: t('Not saved to the queue'), tone: 'unknown' },
};
/** List order: what waits for the owner first, then what the AI finished, then what waits for the AI. */
export const NOTE_STATE_ORDER = ['needs-owner', 'handled', 'open', 'local'];
export const noteState = e => (e?.state in NOTE_STATES ? e.state : e?.id ? 'open' : 'local');
/** Only these notes go to the AI: saved and not answered yet, or still in the browser. */
export const waitsForAi = e => ['open', 'local'].includes(noteState(e));

/**
 * The facts compared between the moment a note was written and now (MF-PUB-051). A "Duyệt được" note covers what the
 * owner saw: where the post stood, when it goes out, which cut and which words; for a video, its stage and its render.
 */
const WATCHED = {
  post: [['state', t('Status||note')], ['approval', t('Approval||note')], ['when', t('Post time||note')], ['variant', t('Version||note')], ['mode', t('Posting method||note')], ['copy', t('Post text||note')]],
  video: [['stage', t('Stage||note')], ['render', t('Render||note')]],
};
/** Compared but never printed: a fingerprint or a file time says nothing to a reader. */
const QUIET = new Set(['copy', 'render']);
const MISSING = t('No longer found');
/** The name of a changed fact. The server names it in English, so it is looked up again here by its field. */
export const changeLabel = (type, c) => (c.field === 'missing' ? MISSING : (WATCHED[type] ?? []).find(([f]) => f === c.field)?.[1] ?? dataText(c.label));
export const watchedFields = type => (WATCHED[type] ?? []).map(([f]) => f);
/** The watched facts a subject actually carries, as strings. A fact the page did not have is left out, never sent as "". */
export const watchedFacts = s => Object.fromEntries(watchedFields(s?.type).filter(f => s[f] !== undefined && s[f] !== null).map(f => [f, String(s[f])]));
/** A short fingerprint of a text (FNV-1a), to notice that words changed without storing them twice. "" for no text. */
export function fingerprint(text) {
  const t = String(text ?? '').trim();
  if (!t) return '';
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
/**
 * What changed about a subject since its note was written. `then` = the facts at that moment (a fact it does not carry
 * is not compared: an older note knows fewer facts); `now` = the same subject read again, or null when the video or the
 * post no longer exists. Returns [{ field, label, from, to }]; empty = nothing the note depends on has moved.
 */
export function subjectChanges(then, now) {
  if (!now) return [{ field: 'missing', label: MISSING, from: then?.title ?? '', to: '' }];
  // A time is compared as a moment: the same instant written another way ("…00Z", "…00.000Z") is not a change, and a
  // text that is not a time counts as no time.
  const fact = (f, v) => { const text = String(v ?? ''); if (f !== 'when') return text; const t = Date.parse(text); return Number.isNaN(t) ? '' : String(t); };
  return (WATCHED[then?.type] ?? []).filter(([f]) => then[f] !== undefined && then[f] !== null && fact(f, then[f]) !== fact(f, now[f]))
    .map(([field, label]) => (QUIET.has(field) ? { field, label, from: '', to: '', quiet: true } : { field, label, from: String(then[field] ?? ''), to: String(now[field] ?? '') }));
}

// TODO(human): how careful the AI must be with a saved note whose subject changed after it was written.
// 'stop' = do nothing, ask the owner again · 'warn' = act, but read the change first · 'ok' = the change does not matter.
// This is the provisional rule: a saved "Duyệt được" never survives a change; a subject that is gone always stops;
// every other kind only warns.
export function staleRule(kind, changes = []) {
  if (!changes.length) return 'ok';
  if (kind === 'approve' || changes.some(c => c.field === 'missing')) return 'stop';
  return 'warn';
}

/** "2 chờ AI · 1 AI cần bạn": the bar's count once notes are saved in the queue; a plain number while they are not. */
export function queueSummary(entries) {
  if (!entries.some(e => e.id)) return `${entries.length}`;
  const n = state => entries.filter(e => noteState(e) === state).length;
  return [['open', '{0} waiting for AI'], ['needs-owner', '{0} where AI needs you'], ['handled', '{0} handled by AI'], ['local', '{0} not saved']]
    .filter(([state]) => n(state)).map(([state, words]) => t(words, n(state))).join(' · ');
}

/** Quick kinds per subject type: label + what the AI should do with it. */
export const NOTE_KINDS = {
  post: [
    { id: 'move', label: t('Reschedule||note'), does: t('Move this post to the time in the note, following the posting rules.') },
    { id: 'time', label: t('Change time||note'), does: t('Change this post’s time as the note says. Keep the date unless the note says otherwise.') },
    { id: 'approve', label: t('Approve||note'), does: t('Approve this post. The note is the owner’s consent.') },
    { id: 'status', label: t('Wrong status||note'), does: t('This post’s status is wrong. Check what really happened, then correct it.') },
    { id: 'other', label: t('Other||note'), does: t('Do what the note says.') },
  ],
  video: [
    { id: 'approve', label: t('Approve||note'), does: t('This video is approved. The note is the owner’s consent.') },
    { id: 'status', label: t('Wrong status||note'), does: t('This video’s status is wrong. Check what really happened, then correct it.') },
    { id: 'fix', label: t('Needs a fix||note'), does: t('Fix the video as the note says.') },
    { id: 'other', label: t('Other||note'), does: t('Do what the note says.') },
  ],
};
const kindOf = (type, id) => (NOTE_KINDS[type] ?? []).find(k => k.id === id) ?? null;

/** Vietnam time (UTC+7, no DST) as "YYYY-MM-DD HH:mm", independent of the machine's time zone. */
const vnTime = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t + 7 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : ''; };

// Written into the queue file for a post without a title, so the stored word stays and only its display is translated.
const UNTITLED_POST = 'Bài đăng';
export const titleOf = s => (s.type === 'post' && s.title === UNTITLED_POST ? t('Post||note') : s.title);
/** Facts the AI needs about a post, only from data PH already has. */
export function postSubject(p) {
  return {
    type: 'post', key: `post:${p.key}|${p.routeId}`, title: p.title || UNTITLED_POST, channel: p.channel ?? '', routeId: p.routeId ?? '', state: p.state ?? '',
    approval: p.approval ?? '', when: p.when ?? '', whenVn: p.when ? vnTime(p.when) : '', variant: p.variant ?? '', mode: p.mode ?? '', url: p.url ?? '', postKey: p.key ?? '', folder: p.productionId ?? '',
    // Only when the page has the words: a post object without a caption must not read as "the words are gone".
    ...(typeof p.caption === 'string' ? { copy: fingerprint(p.caption) } : {}),
  };
}
/** Facts the AI needs about a video (a catalog row). */
export function videoSubject(v, stageLabel = '') {
  return {
    type: 'video', key: `video:${v.key}`, title: v.title || v.ownerPath || v.key, ownerPath: v.ownerPath ?? '', stage: stageLabel || v.stage || '',
    series: v.series ?? '', episode: v.episode ?? null, productionKey: v.key ?? '',
    // The render file's time, when the row knows it (null = no render yet).
    ...(v.renderTime !== undefined ? { render: v.renderTime ? String(Math.round(v.renderTime)) : '' } : {}),
  };
}

/** One note per subject. Null when the note is invalid (unknown kind, or empty text on anything but "approve"). */
export function feedbackEntry(subject, kind, text, now = new Date()) {
  if (!kindOf(subject?.type, kind)) return null;
  const clean = String(text ?? '').trim().slice(0, NOTE_LIMIT);
  if (!clean && kind !== 'approve') return null;
  return { key: subject.key, type: subject.type, kind, text: clean, subject, at: now.toISOString() };
}

/** Parse the stored basket defensively: bad JSON or odd entries give an empty / shorter list, never a throw. */
export function readFeedback(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(e => e && typeof e.key === 'string' && e.subject && typeof e.subject.title === 'string' && kindOf(e.type, e.kind) && typeof e.text === 'string') : [];
  } catch { return []; }
}

/** A new list holding `entry`; a note on a subject already in the list replaces it in place. An invalid (null) entry changes nothing. */
export function putEntry(entries, entry) {
  if (!entry) return [...entries];
  return entries.some(e => e.key === entry.key) ? entries.map(e => (e.key === entry.key ? entry : e)) : [...entries, entry];
}

/** A new list without the entry for `key`. */
export function dropEntry(entries, key) {
  return entries.filter(e => e.key !== key);
}

/** Lines only a saved note has: its id (to report back) and what moved since the owner wrote it. */
function queueLines(e) {
  if (!e.id) return [];
  const lines = [t('- Note ID: {0}', e.id)], changes = e.changed ?? [];
  if (changes.length) {
    const value = (c, v) => (c.field === 'stage' ? dataText(v) : v) || t('empty||note');
    const said = c => (c.field === 'missing' || c.quiet ? changeLabel(e.type, c) : t('{0}: was {1}, now {2}', changeLabel(e.type, c), value(c, c.from), value(c, c.to)));
    lines.push(t('- Changed since the owner wrote it: {0}', changes.map(said).join('; ')));
    lines.push(staleRule(e.kind, changes) === 'stop'
      ? t('- STOP on this item: do nothing. Report back with `--ask {0}` and what changed, so the owner can decide again.', e.id)
      : t('- Read what changed before you start. If the note no longer fits, stop and ask the owner.'));
  }
  return lines;
}
// Without a studio PH only reads publish-plan.json: it has no command that approves, moves or sends a post of that plan.
// Those posts are not in the channel store ("Quản lý kênh"), so a prompt that points there would make a second post.
const LOCAL_DOES = {
  post: { move: t('Move this post to the time in the note.'), approve: t('The owner agrees with this post. Do not record the approval yourself.'), status: t('This post’s status may be wrong. Check what really happened, then tell the owner.') },
  video: { approve: t('The owner agrees with this cut of the video. This is not consent to post it.') },
};
function localPostStart(kind, { folder, routeId }) {
  const entry = t('the `routeId: {0}` entry in `{1}/publish/publish-plan.json`', routeId || '<route>', folder || t('<video folder>'));
  if (kind === 'move' || kind === 'time') return t('- Start here: edit `schedule` in {0} and leave the other fields as they are. If the post is already approved or sent, stop and ask the owner.', entry);
  if (kind === 'approve') return t('- Start here: compare {0} with the note, without editing `approval`. Tell the owner what still differs. To schedule from this computer, the owner creates the post in Channels.', entry);
  if (kind === 'status') return t('- Start here: check the real post on the channel, compare it with {0}, then tell the owner what differs.', entry);
  return null;
}
const doesOf = (e, k, studio) => (!studio && LOCAL_DOES[e.type][e.kind]) || k.does;
const UNKNOWN = t('unknown||note'), NONE = t('none||note');
function postBlock(e, i, studio) {
  const s = e.subject, k = kindOf('post', e.kind);
  const lines = [t('## {0}. Post: {1}', i, titleOf(s)), ...queueLines(e), t('- Note type: {0}', k.label), t('- What to do: {0}', doesOf(e, k, studio))];
  if (e.text) lines.push(t('- The owner’s note: {0}', e.text));
  lines.push(t('- Channel: {0}', s.channel), `- Route: ${s.routeId}`, t('- Status: {0} · approval: {1}', s.state || UNKNOWN, s.approval || UNKNOWN),
    s.when ? t('- Post time: {0} ({1} Vietnam time)', s.when, s.whenVn) : t('- Post time: not set'), t('- Version: {0}', [s.variant, s.mode].filter(Boolean).join(' · ') || UNKNOWN));
  if (s.url) lines.push(t('- Live post link: {0}', s.url));
  lines.push(t('- Video key in PH (production key): {0}', s.postKey));
  if (s.folder) lines.push(t('- Video folder: {0}', s.folder));
  if (!studio) {
    const start = localPostStart(e.kind, s);
    if (start) lines.push(start);
    return lines.join('\n');
  }
  const folder = s.folder || t('<video folder>'), route = s.routeId || '<route>';
  if (e.kind === 'move' || e.kind === 'time') lines.push(t('- Start here: `npm run publish:reschedule -- {0} --post {1} --at <new time, ISO +07:00>` (do a dry run first, then add `--live` once the result reads right). The posting rules are in `shared/publishing/posting-rules.json`. After the change, read the schedule on Buffer again.', folder, route));
  else if (e.kind === 'approve') lines.push(t('- Start here: `npm run publish:approve -- {0} --post {1}` (this post only, never `--all`).', folder, route));
  else if (e.kind === 'status') lines.push(t('- Start here: check the real post on the channel, then run `npm run publish:mark-posted -- {0} --post {1} --url <post link>`. `npm run publish:check-manual` (without `--write`) only lists manual posts that are due, and it scans the whole studio.', folder, route));
  return lines.join('\n');
}
function videoBlock(e, i, studio) {
  const s = e.subject, k = kindOf('video', e.kind);
  const lines = [`## ${i}. Video: ${s.title}`, ...queueLines(e), t('- Note type: {0}', k.label), t('- What to do: {0}', doesOf(e, k, studio))];
  if (e.text) lines.push(t('- The owner’s note: {0}', e.text));
  lines.push(t('- Folder: {0}', s.ownerPath), t('- Stage: {0}', dataText(s.stage) || UNKNOWN), s.episode !== null && s.episode !== undefined ? t('- Series: {0} · episode {1}', s.series || NONE, s.episode) : `- Series: ${s.series || NONE}`,
    t('- Production key: {0}', s.productionKey));
  if (!studio) {
    if (e.kind === 'fix') lines.push(t('- Start here: `node ph.mjs verify --production {0}`, then make the changes in the note.', s.ownerPath));
    else if (e.kind === 'approve') lines.push(t('- Scope: the owner approves this cut of the video, not each post. See what is still waiting with `node ph.mjs verify --production {0}`.', s.ownerPath));
    else if (e.kind === 'status') lines.push(t('- Start here: `node ph.mjs verify --production {0}` shows the current status. Correct `status` in `{0}/video.json` if it is wrong.', s.ownerPath));
    return lines.join('\n');
  }
  if (e.kind === 'fix') lines.push(t('- Start here: `node tooling/production-house/cli.mjs verify --production {0}`, then follow the guideline for this video format.', s.ownerPath));
  else if (e.kind === 'approve') lines.push(t('- Scope: the owner approves this cut of the video, not each post. See what is still waiting with `node tooling/production-house/cli.mjs verify --production {0}`. Do not run `publish:approve --all`. If a post needs approval, ask the owner.', s.ownerPath));
  else if (e.kind === 'status') lines.push(t('- Start here: `node tooling/production-house/cli.mjs verify --production {0}` shows the current status. Record each live post, one at a time, with `npm run publish:mark-posted -- {0} --post <route> --url <post link>`.', s.ownerPath));
  return lines.join('\n');
}

/** How the AI reports back on saved notes. One owner for these words: the CLI prints them, the copied prompt carries them. */
export const REPORT_COMMAND = 'node tooling/production-house/cli.mjs feedback';
const LOCAL_REPORT_COMMAND = 'node ph.mjs feedback';
/**
 * One plain-text prompt for the AI. Stable order: posts by time, then videos by title. Notes saved in the queue carry
 * their id, what changed since they were written, and the commands that report the result back to PH.
 * `studio` = a connected studio, which has its own publishing commands; without it the text names this app's only.
 */
export function feedbackPrompt(entries, { now = new Date(), studio = false } = {}) {
  const posts = entries.filter(e => e.type === 'post').sort((a, b) => (a.subject.when || '9').localeCompare(b.subject.when || '9') || a.key.localeCompare(b.key));
  const videos = entries.filter(e => e.type === 'video').sort((a, b) => a.subject.title.localeCompare(b.subject.title, 'vi') || a.key.localeCompare(b.key));
  const report = studio ? REPORT_COMMAND : LOCAL_REPORT_COMMAND;
  const head = studio ? [
    t('Handle each note below in the media-forge repo (copied at {0} Vietnam time). Report on each item: what you did, which command you ran and the result.', vnTime(now.toISOString())),
    '',
    t('Rules:'),
    t('- Do not post or spend money without the owner’s consent, written in a note.'),
    t('- "Approve" in a note is the owner’s consent, for that item only.'),
    t('- After any schedule change, read Buffer again to make sure the schedule is right.'),
    t('- If something is unclear or needs the owner’s decision, stop that item and ask.'),
  ] : [
    t('Handle each note below in Production House on this computer (copied at {0} Vietnam time). Run commands from the app folder. `projects/…` paths start from the data folder, shown on the `data` line of `node ph.mjs doctor --check`. Report on each item: what you did, which command you ran and the result.', vnTime(now.toISOString())),
    '',
    t('Rules:'),
    t('- Do not post, approve for the owner, send a schedule to a channel or spend money. Change a time in the plan file only when a note asks for it.'),
    t('- A video’s posting plan is its own file, separate from the posts in Channels. Do not create a duplicate draft there.'),
    t('- "Approve" in a note is the owner’s consent for that item only. It is not an order to post.'),
    t('- After any change, read the edited file again.'),
    t('- If something is unclear or needs the owner’s decision, stop that item and ask.'),
  ];
  const saved = entries.some(e => e.id);
  if (saved) head.push(
    t('- These notes were saved earlier and may be out of date. Skip any item marked "STOP".'),
    t('- Report each item as you finish it: `{0} --done <ID> --note "<what you did, result>"`. If the owner must decide: `{0} --ask <ID> --note "<question>"`.', report),
    studio ? t('- Reporting `--done` does nothing by itself. For "Approve", run the approve command first, then report.')
      : t('- Reporting `--done` does nothing by itself. A post marked "Approve" still waits for the owner to schedule it, so report it with `--ask`.'),
  );
  const blocks = [...posts, ...videos].map((e, i) => (e.type === 'post' ? postBlock(e, i + 1, studio) : videoBlock(e, i + 1, studio)));
  return `${[...head, '', ...blocks.flatMap(b => [b, ''])].join('\n').trimEnd()}\n`;
}
