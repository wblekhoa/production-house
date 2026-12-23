// PH feedback queue (MF-PUB-051, owner 2026-11-11 "Lưu + vẫn copy được"). The owner's notes for the AI (feedback basket,
// MF-PUB-045) saved in one studio file, so an AI session can read them without a paste and answer each one.
//
// The file is an append-only log, one JSON event per line. Nobody rewrites it, so the two writers cannot lose each
// other's lines: the PH server appends the owner's events (`note`, `drop`), an AI appends only `outcome`.
// What is live is worked out when read: per subject the latest note, unless a drop names it; its state is the latest
// outcome that names that note's id (a note the owner rewrote has a new id, so an old answer no longer applies).
//
// Two lanes, decided by the entry point and never by the payload: `saveOwnerEvent` is called only by the guarded PH
// route (the loopback review session), `saveAgentOutcome` only by the CLI. A line with the wrong `by` for its `op` is
// dropped when read. This is a convention between tools, not a lock: anything that can write files in the repo can
// append a line by hand (docs/product/logic/publish.md, MF-PUB-051).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NOTE_KINDS, NOTE_LIMIT, REPORT_LIMIT, feedbackEntry, postSubject, videoSubject, subjectChanges, watchedFields, watchedFacts } from '../projector/feedback-basket.mjs';
import { resolveContained } from '../lib/paths.mjs';
import { readPublishing, buildSchedule } from './publishing.mjs';
import { loadCatalogView } from './catalog-view.mjs';

export const QUEUE_FILE = 'shared/production-house/feedback-queue.jsonl';
/** Live notes the queue holds. A note on a subject already in the queue replaces it and always fits. */
export const QUEUE_LIMIT = 100;
const FILE_LIMIT = 4 * 1024 * 1024;
const OUTCOMES = ['handled', 'needs-owner'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const only = (input, fields) => Object.keys(input).every(k => fields.includes(k));
const queueError = (code, message = code) => Object.assign(new Error(message), { code });

/**
 * The checkout whose queue an agent must read. A linked git worktree has its own copy of every file, and the queue is
 * written where the PH server runs: the main checkout. From a worktree this returns the main checkout; anywhere else,
 * `root` itself.
 */
export function queueRoot(root) {
  const dotGit = path.join(root, '.git');
  try { if (!fs.lstatSync(dotGit).isFile()) return root; } catch { return root; }
  const gitDir = /^gitdir:\s*(.+)$/mu.exec(fs.readFileSync(dotGit, 'utf8'))?.[1];
  const parts = gitDir ? path.resolve(root, gitDir.trim()).split(path.sep) : [];   // <main>/.git/worktrees/<name>
  const at = parts.lastIndexOf('worktrees');
  if (at < 2 || parts[at - 1] !== '.git') return root;
  const main = parts.slice(0, at - 1).join(path.sep);
  return fs.existsSync(path.join(main, '.git')) ? main : root;
}

/** The queue file, with every folder on the way checked (a real folder, never a link). Null when it does not exist yet. */
function queuePath(root, create = false) {
  let at = root;
  for (const part of path.dirname(QUEUE_FILE).split('/')) {
    at = path.join(at, part);
    if (!fs.existsSync(at)) { if (!create) return null; fs.mkdirSync(at); }
    const s = fs.lstatSync(at);
    if (!s.isDirectory() || s.isSymbolicLink()) throw queueError('queue_unsafe');
  }
  const file = path.join(at, path.basename(QUEUE_FILE));
  let s = null; try { s = fs.lstatSync(file); } catch { /* not written yet */ }
  if (s && (!s.isFile() || s.isSymbolicLink())) throw queueError('queue_unsafe');
  return s || create ? file : null;
}

function validEvent(e) {
  if (!plain(e) || e.v !== 1 || !uuid.test(e.id ?? '') || typeof e.at !== 'string') return false;
  if (e.op === 'note') {
    return e.by === 'owner' && typeof e.key === 'string' && (NOTE_KINDS[e.type] ?? []).some(k => k.id === e.kind)
      && typeof e.text === 'string' && e.text.length <= NOTE_LIMIT && plain(e.subject) && typeof e.subject.title === 'string'
      && e.subject.key === e.key && plain(e.production) && typeof e.production.ownerPath === 'string'
      && (e.seen === undefined || (plain(e.seen) && Object.values(e.seen).every(v => typeof v === 'string')));
  }
  if (e.op === 'drop') return e.by === 'owner' && Array.isArray(e.notes) && e.notes.every(id => uuid.test(id ?? ''));
  if (e.op === 'outcome') return e.by === 'ai' && uuid.test(e.note ?? '') && OUTCOMES.includes(e.state) && typeof e.report === 'string' && e.report.length > 0 && e.report.length <= REPORT_LIMIT;
  return false;
}

/** Every readable event in file order. A line that is not a valid event is counted, never fatal; a repeated id is a replay and the first one stands. */
function readEvents(root) {
  const file = queuePath(root);
  if (!file) return { events: [], rejected: 0 };
  if (fs.statSync(file).size > FILE_LIMIT) throw queueError('queue_too_large');
  const events = [], seen = new Set();
  let rejected = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let e = null; try { e = JSON.parse(line); } catch { /* counted below */ }
    if (!validEvent(e)) { rejected += 1; continue; }
    if (seen.has(e.id)) continue;
    seen.add(e.id); events.push(e);
  }
  return { events, rejected };
}

/** The live notes: per subject the latest note, unless dropped; state from the latest outcome naming that note. */
function fold(events) {
  const latest = new Map(), dropped = new Set(), outcome = new Map();
  for (const e of events) {
    if (e.op === 'note') latest.set(e.key, e);
    else if (e.op === 'drop') for (const id of e.notes) dropped.add(id);
    else outcome.set(e.note, e);
  }
  return [...latest.values()].filter(n => !dropped.has(n.id)).map(n => {
    const o = outcome.get(n.id);
    return { ...n, state: o?.state ?? 'open', report: o?.report ?? '', reportedAt: o?.at ?? '' };
  });
}

function append(root, event) {
  const file = queuePath(root, true);
  const line = `${JSON.stringify(event)}\n`;
  // A file someone edited by hand may not end with a newline: never glue a new event onto its last line.
  let glue = '', size = 0;
  try { size = fs.statSync(file).size; if (size) { const fd = fs.openSync(file, 'r'); try { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) glue = '\n'; } finally { fs.closeSync(fd); } } } catch { /* new file */ }
  // Refused before the write: a line that took the file past the limit would make every later read fail.
  if (size + Buffer.byteLength(glue + line) > FILE_LIMIT) throw queueError('queue_too_large');
  fs.appendFileSync(file, glue + line, 'utf8');
}

/** A video folder named by a line of the file or by the catalog: a real folder inside the studio, links resolved. */
function ownerRootOf(root, ownerPath) {
  try {
    const at = resolveContained(root, String(ownerPath ?? ''));
    return at !== fs.realpathSync(root) && fs.statSync(at).isDirectory() ? at : null;
  } catch { return null; }
}

/**
 * What the owner had on screen when writing the note: the time and the watched facts, as the browser reports them.
 * It is the browser's word, so it is kept apart from `subject` (which the server reads itself), holds only the watched
 * fields as short strings, and is used for one thing: comparing with the subject read later. A fact the page did not
 * send is the one read here; a time in the future is the time of saving. Null when `written` is not well formed.
 */
function seenFacts(written, subject, now) {
  const base = { at: now.toISOString(), ...watchedFacts(subject) };
  if (written === undefined) return base;
  if (!plain(written) || !only(written, ['at', ...watchedFields(subject.type)]) || Object.values(written).some(v => typeof v !== 'string' || v.length > 120)) return null;
  const t = written.at === undefined ? now.getTime() : Date.parse(written.at);
  if (Number.isNaN(t)) return null;
  return { ...base, ...written, at: new Date(Math.min(t, now.getTime())).toISOString() };
}

/**
 * The facts of one subject as PH reads them now, built from the plan and the catalog by the same code the pages use
 * (`buildSchedule`, `loadCatalogView`), so a saved note carries exactly what the copied prompt would have carried.
 * `production` = { key, ownerPath, productionId, title }. Null when the video folder or the post is gone.
 */
export function currentSubject(root, { type, production, routeId = '' }, now = new Date(), cache = new Map()) {
  const ownerRoot = ownerRootOf(root, production?.ownerPath);
  if (!ownerRoot) return null;
  // `cache` lasts one read of the queue: several notes on one video read its plan and its catalog row once.
  const once = (key, read) => { if (!cache.has(key)) cache.set(key, read()); return cache.get(key); };
  if (type === 'post') {
    const publishing = once(`plan:${ownerRoot}`, () => readPublishing({ ownerRoot, now }));
    const posts = buildSchedule({ productions: [{ ...production, publishing }], now }).posts.filter(p => p.routeId === routeId);
    return posts.length === 1 ? postSubject(posts[0]) : null;
  }
  if (type !== 'video') return null;
  const view = once(`row:${production.key}`, () => loadCatalogView({ root, entries: [{ key: production.key, production }], now }));
  const row = view.videos[0];
  return row ? videoSubject(row, view.stages[row.stage]?.stored ?? '') : null;
}

/**
 * The queue as PH and the CLI show it: live notes with their state and, for a note the AI has not finished, what
 * changed about its subject since the owner wrote it (`changed`, see `subjectChanges`): what the owner saw then (`seen`,
 * or the subject as saved for a line without it) against the subject read now.
 */
export function readQueue(root, { now = new Date() } = {}) {
  const { events, rejected } = readEvents(root);
  const cache = new Map();
  const notes = fold(events).map(({ production, routeId, v, op, by, seen, ...n }) => {
    const { at: writtenAt = n.at, ...facts } = seen ?? {};
    return { ...n, writtenAt, changed: n.state === 'handled' ? [] : subjectChanges({ ...n.subject, ...facts }, currentSubject(root, { type: n.type, production, routeId }, now, cache)) };
  });
  const count = state => notes.filter(n => n.state === state).length;
  return { schemaVersion: 1, authoritative: false, file: QUEUE_FILE, notes, rejected,
    counts: { open: count('open'), handled: count('handled'), 'needs-owner': count('needs-owner') } };
}

const refuse = (status, code, message) => ({ status, body: { code, ...(message ? { message } : {}) } });
/**
 * The owner's lane (the PH route). `input` names things by id only: { op: 'note', eventId, type, productionKey,
 * routeId?, kind, text, written? } or { op: 'drop', eventId, notes: [note ids] }. Titles, folders, times and states are
 * read here, never taken from the browser; `written` (see `seenFacts`) is the one thing kept from it, apart. `production(key)` looks a video up in the server's catalog index.
 * Returns { status, body }; on success the body is the queue (readQueue).
 */
export function saveOwnerEvent(root, input, { production = () => null, now = new Date() } = {}) {
  if (!plain(input) || !uuid.test(input.eventId ?? '')) return refuse(400, 'invalid_input');
  const { events } = readEvents(root);
  const replay = events.some(e => e.id === input.eventId);
  if (input.op === 'drop') {
    if (!only(input, ['op', 'eventId', 'notes']) || !Array.isArray(input.notes) || !input.notes.length || input.notes.length > QUEUE_LIMIT
      || new Set(input.notes).size !== input.notes.length || !input.notes.every(id => uuid.test(id ?? ''))) return refuse(400, 'invalid_input');
    if (!replay) append(root, { v: 1, id: input.eventId, op: 'drop', at: now.toISOString(), by: 'owner', notes: input.notes });
    return { status: 200, body: readQueue(root, { now }) };
  }
  if (input.op !== 'note' || !only(input, ['op', 'eventId', 'type', 'productionKey', 'routeId', 'kind', 'text', 'written'])
    || !['post', 'video'].includes(input.type) || typeof input.kind !== 'string' || typeof input.text !== 'string'
    || (input.type === 'post' ? typeof input.routeId !== 'string' || !input.routeId : input.routeId !== undefined)) return refuse(400, 'invalid_input');
  if (input.text.trim().length > NOTE_LIMIT) return refuse(400, 'note_too_long', `This note is longer than ${NOTE_LIMIT} characters.`);
  const found = typeof input.productionKey === 'string' ? production(input.productionKey) : null;
  if (!found || typeof found.ownerPath !== 'string') return refuse(404, 'unknown_video', 'This video was not found.');
  const meta = { key: input.productionKey, ownerPath: found.ownerPath, productionId: found.productionId ?? '', title: found.title || found.slug || '' };
  const subject = currentSubject(root, { type: input.type, production: meta, routeId: input.routeId }, now);
  if (!subject) return refuse(404, 'unknown_subject', input.type === 'post' ? 'This post was not found.' : 'This video was not found.');
  const entry = feedbackEntry(subject, input.kind, input.text, now);
  if (!entry) return refuse(400, 'invalid_note', 'Write a note before adding it.');
  const seen = seenFacts(input.written, subject, now);
  if (!seen) return refuse(400, 'invalid_input');
  if (!replay) {
    const live = fold(events);
    if (live.length >= QUEUE_LIMIT && !live.some(n => n.key === entry.key)) return refuse(409, 'queue_full', `The basket is full (${QUEUE_LIMIT} notes). Remove some that AI has handled.`);
    append(root, { v: 1, id: input.eventId, op: 'note', at: entry.at, by: 'owner', key: entry.key, type: entry.type, kind: entry.kind, text: entry.text,
      routeId: input.routeId ?? '', production: meta, subject, seen });
  }
  return { status: 200, body: readQueue(root, { now }) };
}

/**
 * The AI's lane (the CLI). It records what happened to one live note and nothing else: it cannot add, change or drop a
 * note, and marking a "Duyệt được" note handled approves nothing by itself. `id` = the note id or its first 8+ characters.
 */
export function saveAgentOutcome(root, { id, state, report }, now = new Date()) {
  if (!OUTCOMES.includes(state)) throw queueError('invalid_outcome');
  const text = typeof report === 'string' ? report.trim() : '';
  if (!text) throw queueError('report_required', 'Say what was done (or what the owner must decide) with --note.');
  if (text.length > REPORT_LIMIT) throw queueError('report_too_long', `The note is longer than ${REPORT_LIMIT} characters.`);
  const wanted = String(id ?? '').toLowerCase();
  const matches = wanted.length >= 8 ? fold(readEvents(root).events).filter(n => n.id.startsWith(wanted)) : [];
  if (matches.length !== 1) throw queueError(matches.length ? 'ambiguous_note' : 'unknown_note', matches.length ? 'More than one note starts with this id.' : 'No live note has this id (it may have been rewritten or removed by the owner).');
  append(root, { v: 1, id: crypto.randomUUID(), op: 'outcome', at: now.toISOString(), by: 'ai', note: matches[0].id, state, report: text });
  return readQueue(root, { now }).notes.find(n => n.id === matches[0].id);
}
