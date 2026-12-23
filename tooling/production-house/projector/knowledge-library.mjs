// PH-DATA-001. Local browser state is private to this application and data root.
export const workspaceId=globalThis.document?.documentElement?.dataset?.workspace;
export function scopedStorage(id=workspaceId) {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const key=name=>'ph:'+id+':'+name;
  return {
    key,
    getItem:name=>globalThis.localStorage.getItem(key(name)),
    setItem:(name,value)=>globalThis.localStorage.setItem(key(name),value),
    removeItem:name=>globalThis.localStorage.removeItem(key(name))
  };
}
// Video knowledge (shared/video/knowledge.json): every video knowledge store in one view, by the shared need and tag
// vocabulary - reference videos, Prompt Motion prompts with study cards, code-made film styles, motion moves with code, cinematic techniques,
// recipes and craft resources. The same data an AI reads with `node tooling/video/find.mjs`; map:
// docs/VIDEO-KNOWLEDGE-MAP.md. Read-only: it links to sources and never edits a store.
import { closeVideoLightbox, mediaUrl, openVideoLightbox } from './reference-library.mjs';
import { countText, displayTitle, isAccented, itemLine, itemText, itemTitle, KIND_HOME, KIND_LABELS, KNOWLEDGE_SCOPES, LIBRARY_GROUPS, libraryHead, namesFile, needLabel, plainText, routeHash, SCOPE_ALIASES, splitText } from './library-groups.mjs';
import { coverFrame, frameUrl, styleEndpoint, validateStyles } from './style-library.mjs';
import { safeReturnRoute } from './technique-library.mjs';
import { styleRegistryEndpoint, validateStyleRegistry } from './extra-libraries.mjs';
import { createCheckGroup, createPicker, skeleton, leadIcon, closeButton, afterLeave } from './ui-states.mjs';
import { styleFacets, styleTraits, excludesSample, sampleMatch, validSample, directions, ideaRoutes, defaultRole, roles, composePrompt, isStyle } from './style-mix.mjs';
import { itemJob } from './library-jobs.mjs';
import { renderExplore, renderInventory, shelfCounts } from './explore-view.mjs';
import { intentLabel } from './style-intent.mjs';
import { bothWays, dataText, lang, locale, plural, t } from './i18n.mjs';
export const knowledgeSource = 'shared/video/knowledge.json';
export const knowledgeEndpoint = '/production-house/guides/video-knowledge.json';
// MF-KNOWLEDGE-001: support the music store already emitted by find.mjs; keep unknown kinds rejected.
const KIND_ORDER = ['ref', 'link', 'practice', 'prompt', 'style', 'move', 'cinematic', 'recipe', 'resource', 'music', 'sfx', 'pattern', 'still', 'technique', 'template', 'editstyle'];
// display order inside a library list; `look` (style registry) and `art` (art styles) are merged in by this view
const VIEW_ORDER = ['ref', 'link', 'prompt', 'look', 'art', 'style', 'editstyle', 'cinematic', 'move', 'recipe', 'technique', 'template', 'practice', 'resource', 'music', 'sfx', 'pattern', 'still'];
// Command-line tools read these rows too, so the status stays as stored; the chip shows it with dataText().
const lookStatus = { approved: 'Đã duyệt', candidate: 'Đang thử', draft: 'Bản nháp' };
/** Basket (step 2, owner 2026-11-10): ticked cards, copied for the AI in one go. One entry = `kind: id` + its file paths. */
export const BASKET_KEY = 'ph-knowledge-basket';
// MF-KNOWLEDGE-002. Accept a catalogue ID and frame interval, never a media path from the card.
export function kineticPreview(it) {
  const cue = it.kinetic;
  if (it.kind !== 'move' || !cue || !/^[a-z0-9][a-z0-9-]{1,80}$/.test(it.id) ||
      !Number.isSafeInteger(cue.start) || cue.start < 0 ||
      (cue.end !== null && (!Number.isSafeInteger(cue.end) || cue.end <= cue.start))) return null;
  const seconds = frame => Number((frame / 60).toFixed(6));
  return '/production-house/token-motion?id=' + it.id + '#t=' + seconds(cue.start) +
    (cue.end === null ? '' : ',' + seconds(cue.end));
}
// Browser fragment stops can lag by a timeupdate interval (longer than a short cue).
export function bindMotionRange(video, {start, end}) {
  const from = start / 60;
  const until = () => end == null ? video.duration : end / 60;
  let raf;
  function tick() {
    if (video.paused || !video.isConnected) return;
    if (video.currentTime >= until() - 1 / 120) {
      video.pause();
      video.currentTime = Math.max(from, until() - 1 / 60);
    } else raf = requestAnimationFrame(tick);
  }
  video.addEventListener('play', () => {
    if (video.currentTime < from || video.currentTime >= until() - 1 / 60 - .001) video.currentTime = from;
  });
  video.addEventListener('playing', () => { cancelAnimationFrame(raf); tick(); });
  video.addEventListener('pause', () => {
    cancelAnimationFrame(raf);
    if (video.currentTime >= until() && video.isConnected) video.currentTime = Math.max(from, until() - 1 / 60);
  });
}
/** The copy keeps what the screen leaves out: the full title, the code, the files and the links. */
export const sourcesFor = it => it.open.filter(x => !x.startsWith('#'));
export function basketEntry(it, paths = []) { return { key: `${it.kind}:${it.id}`, title: it.fullTitle ?? it.title, text: [`${it.kind}: ${it.id}`, ...(it.kinetic ? [it.extra] : []), ...paths].join('\n') }; }
export function basketText(entries) { return entries.map(e => `# ${itemText(e.title)}\n${e.text}`).join('\n\n'); }
// Sending the basket to one video (MF-LIB-012): a short list that fits the 1200-character production note. The note is
// only prefilled; the person saves it on the video's page, so the human lane stays theirs.
export const NOTE_DRAFT_KEY = 'ph-production-note-draft', NOTE_LIMIT = 1200;
export function basketNote(entries) { return [t('References from the PH library:'), ...entries.map(e => `- ${itemText(e.title)} (${e.text.split('\n', 1)[0]})`)].join('\n'); }
export function readNoteDraft(raw, key) { try { const d = JSON.parse(raw ?? 'null'); return d && d.key === key && typeof d.text === 'string' && d.text.trim() && d.text.length <= NOTE_LIMIT ? d.text : ''; } catch { return ''; } }
// "Gợi ý tham khảo" on a video page (MF-LIB-013): the needs a video's declared type points to, by the same match words
// find.mjs uses for a query (shared/video/needs.json). The type decides; the title is tried only when the type names nothing.
export const needsEndpoint = '/production-house/guides/video-needs.json';
export function suggestNeeds(needs, video, limit = 2) {
  const sorted = (Array.isArray(needs) ? needs : []).filter(n => /^[a-z][a-z0-9-]{1,40}$/.test(n?.id ?? '')).sort((a, b) => (a.matchOrder ?? 99) - (b.matchOrder ?? 99));
  const says = (n, text) => { try { return typeof n.match === 'string' && n.match.length <= 600 && new RegExp(n.match, 'i').test(text); } catch { return false; } };
  const hit = text => (text ? sorted.filter(n => n.id === text || says(n, text)) : []);
  const type = String(video?.contentType ?? '').trim().toLowerCase(), byType = hit(type);
  return (byType.length ? byType : hit(String(video?.title ?? '').trim().toLowerCase())).slice(0, limit).map(n => n.id);
}
/** Stores that hold items for one need, in the library's own store order: [kind, label, count]. */
export function needKindCounts(data, need) {
  const counts = new Map(); for (const it of data.items) if (it.needs.includes(need)) counts.set(it.kind, (counts.get(it.kind) ?? 0) + 1);
  return Object.entries(data.kinds ?? {}).filter(([k]) => counts.has(k)).map(([k, label]) => [k, dataText(label), counts.get(k)]);
}
export function readBasket(raw) {
  try { const list = JSON.parse(raw ?? '[]'); return Array.isArray(list) ? list.filter(e => e && typeof e.key === 'string' && typeof e.text === 'string' && typeof e.title === 'string').slice(0, 200) : []; }
  catch { return []; }
}
/** Card actions: up to three show as icons; more keep the first (the main action) and fold the rest into a menu. */
export const CARD_ACTION_LIMIT = 3;
export function splitCardActions(actions, limit = CARD_ACTION_LIMIT) {
  return actions.length <= limit ? { shown: actions, more: [] } : { shown: actions.slice(0, 1), more: actions.slice(1) };
}
/** Style registry rows and art styles as list items of Phong cách (read-only; their own files stay the source). */
const withJob = it => ({ ...it, job: itemJob(it) });
export function styleItems(art, registry) {
  const looks = (registry?.styles ?? []).map(s => withJob({ kind: 'look', id: s.ref, title: s.title, needs: [], tags: [], summary: [s.family, s.variant].filter(Boolean).join(' · '), status: lookStatus[s.status] ?? s.status, open: ['#library=style-registry', ...(s.manifest ? [s.manifest] : [])] }));
  const arts = (art?.styles ?? []).map(s => withJob({ kind: 'art', id: s.id, title: s.title, needs: [], tags: [], summary: s.summary, meta: s.english, status: s.status === 'approved' ? 'Đã duyệt' : s.status === 'candidate' ? 'Đang thử' : 'Thử nghiệm', image: frameUrl(s.id, coverFrame(s).file), open: ['#library=styles&style=' + encodeURIComponent(s.id), 'shared/video/art-styles.json'] }));
  return [...looks, ...arts];
}
const linkHosts = new Set(['www.prompt-motion.com', 'prompt-motion.com', 'pdoom.video', 'www.tiktok.com', 'www.instagram.com', 'www.youtube.com', 'youtu.be', 'github.com', 'helpx.adobe.com', 'theasc.com', 'linzhiqiu.github.io', 'wonderunit.com', 'dribbble.com', 'www.behance.net', 'behance.net', 'edit.trysometh.ing']);

export function validateKnowledge(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.needs) || !Array.isArray(data.tags) || !Array.isArray(data.items) || data.items.length > 5000) throw Error('Invalid knowledge snapshot');
  const str = (s, max = 4000) => typeof s === 'string' && s.length <= max;
  const ids = new Set();
  for (const n of data.needs) {
    if (!/^[a-z][a-z0-9-]{1,40}$/.test(n?.id ?? '') || ids.has(n.id) || !str(n.label) || !n.label || !str(n.need)) throw Error('Invalid need');
    ids.add(n.id);
  }
  const tagIds = new Set(data.tags.map(t => t?.id));
  // library chips by job (owner 2026-11-11, projector/library-jobs.mjs): optional { scope: [{id, label}] }, every item job must be listed
  const jobLists = data.jobs === undefined ? [] : data.jobs && typeof data.jobs === 'object' && !Array.isArray(data.jobs) ? Object.values(data.jobs) : null;
  if (!jobLists || jobLists.some(l => !Array.isArray(l) || l.some(j => !/^[a-z][a-z0-9-]{1,30}$/.test(j?.id ?? '') || !str(j.label, 60) || !j.label))) throw Error('Invalid jobs');
  const jobIds = new Set(jobLists.flat().map(j => j.id));
  for (const it of data.items) {
    if (!KIND_ORDER.includes(it?.kind) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(it.id ?? '') || !str(it.title, 300) || !it.title) throw Error('Invalid knowledge item');
    if (!Array.isArray(it.needs) || it.needs.some(n => !ids.has(n))) throw Error(`Unknown need on ${it.id}`);
    if (!Array.isArray(it.tags) || it.tags.some(t => !tagIds.has(t))) throw Error(`Unknown tag on ${it.id}`);
    if (!Array.isArray(it.open) || it.open.length > 6 || !it.open.every(o => str(o, 400))) throw Error(`Invalid links on ${it.id}`);
    if (!str(it.summary ?? '') || (it.card !== undefined && !str(it.card, 20000))) throw Error(`Invalid text on ${it.id}`);
    if (it.vi !== undefined && !str(it.vi,200)) throw Error(`Invalid description on ${it.id}`);
    if (it.fit !== undefined && !Object.values(it.fit).every(ids => Array.isArray(ids) && ids.every(id => intentLabel(id)))) throw Error(`Invalid subject or mood on ${it.id}`);
    if (it.promptText !== undefined && !str(it.promptText,8000)) throw Error('Invalid prompt text');
    if (it.sample !== undefined && !validSample(it)) throw Error('Invalid style sample');
    if (it.kinetic !== undefined && (!kineticPreview(it) || !it.extra || !str(it.extra, 240))) throw Error(`Invalid token cue on ${it.id}`);
    if (it.preview !== undefined && !previewUrl(it.preview)) throw Error(`Invalid preview on ${it.id}`);
    if (it.xPost !== undefined && !xEmbedUrl(it.xPost)) throw Error(`Invalid X post on ${it.id}`);
    if (it.thumb !== undefined && it.thumb !== true) throw Error(`Invalid thumb on ${it.id}`);
    if (it.demo !== undefined && (![true, 'audio', 'still'].includes(it.demo) || it.kind !== 'technique')) throw Error(`Invalid demo on ${it.id}`);
    if (it.era !== undefined && (it.era !== 'retro' || it.kind !== 'technique')) throw Error(`Invalid era on ${it.id}`);
    if (it.cover !== undefined && !coverUrl(it.cover)) throw Error(`Invalid cover on ${it.id}`);
    if (it.job !== undefined && !jobIds.has(it.job)) throw Error(`Unknown job on ${it.id}`);
    if ((it.category !== undefined && !str(it.category, 60)) || (it.family !== undefined && !str(it.family, 120))) throw Error(`Invalid group on ${it.id}`);
  }
  return data;
}
/** A saved link's cover: only a YouTube poster on i.ytimg.com (the one image host the page CSP allows). */
export function coverUrl(value) { return /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg$/.test(String(value ?? '')) ? value : null; }
/** Link-save input: trims, adds https:// to a bare address, and accepts only http(s) with a dotted host. */
export function linkInput(raw) {
  const value = String(raw ?? '').trim(); if (!value || value.length > 600) return null;
  try { const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : 'https://' + value); return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.href : null; } catch { return null; }
}
/** A gallery preview video: https on media.prompt-motion.com, an .mp4 path, nothing else (the page CSP allows only that host). */
export function previewUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'media.prompt-motion.com' && !url.port && !url.username && !url.password && !url.search && url.pathname.endsWith('.mp4') ? url.href : null;
  } catch { return null; }
}
/** The original X post's embed page for a status id (digits only), or null. The gallery CDN answers browsers on
 * other sites with a 3 s "the original gallery is prompt-motion.com" clip, so prompts play from the author's own post. */
export function xEmbedUrl(id) {
  return typeof id === 'string' && /^\d{5,25}$/.test(id) ? 'https://platform.twitter.com/embed/Tweet.html?' + new URLSearchParams({ id, dnt: 'true', theme: 'light' }) : null;
}
/** A prompt card's small thumbnail (local-only 320×180 JPEG, served from shared/video/motion-prompts/thumbs by id). */
export function promptThumbUrl(id) {
  return '/production-house/prompt-thumb?' + new URLSearchParams({ id });
}
/** A film style's poster thumbnail (local-only copy, served from shared/video/film-styles/posters by id). */
export function stylePosterUrl(id) {
  return '/production-house/style-poster?' + new URLSearchParams({ id });
}
/** Local frames from videos explicitly linked to a resource. */
export const libraryCoversEndpoint = '/production-house/library-covers.json';
/** A studio-rendered EditAtlas demo (tooling/video/editatlas-demo.mjs): its muted mp4 or its poster. */
export function demoUrl(id, as) { return '/production-house/editatlas-demo?' + new URLSearchParams({ id, as }); }
export function libraryCoverUrl(kind, id) { return '/production-house/library-cover?' + new URLSearchParams({ kind, id }); }
/** EditAtlas categories as the rail shows them (English, owner 2026-11-11: content stays English). */
export const CATEGORY_LABELS = { motion: 'Motion', vfx: 'VFX', broll: 'B-roll', transition: 'Transition', footage: 'Footage', audio: 'Audio', story: 'Story', editing: 'Editing', delivery: 'Delivery', captions: 'Captions', color: 'Color' };
/** A technique's full prompt lives in the EditAtlas snapshot, not in knowledge.json (2,000 prompts ≈ 1.7 MB): the detail reads it once. */
export const editatlasTechniquesEndpoint = '/production-house/guides/editatlas-techniques.json';
// PH-UI-001. Select three beats from the local 6 by 4 contact sheet of a linked lesson.
// The reference itself is resolved from the active workspace, never from a bundled path.
const lessonFrames = new Map([
  ['single-face-sheet', [5, 11, 22]],
  ['higgsfield-element-vs-soul', [12, 16, 23]],
  ['blocking-map-color-labels', [2, 14, 22]],
  ['seat-landmarks-wide-keyframe', [0, 11, 17]],
  ['hidden-cut-foreground-wipe', [10, 11, 12]],
  ['sfx-opening-high-pitch-hook', [1, 18, 21]],
  ['sfx-plausible-not-literal', [4, 9, 15]]
]);
function lessonReference(it) {
  if (it.kind !== 'practice') return null;
  for (const entry of it.open ?? []) {
    const id = entry.match(/#library=references&ref=([A-Za-z0-9][A-Za-z0-9._-]{0,80})$/)?.[1];
    if (id) return id;
  }
  return null;
}

// PH-UI-001. A workspace may reuse an identifier for a different repository.
function repoCover(it, data) {
  const repo = it.kind === 'resource' && data.repos?.get(it.id);
  if (!repo) return null;
  const prefix = 'https://github.com/' + repo.toLowerCase();
  const match = it.open?.some(link => {
    const url = safeLink(link)?.toLowerCase();
    return url === prefix || url?.startsWith(prefix + '/');
  });
  return match ? '/production-house/repo-cover.jpg?' + new URLSearchParams({id:it.id}) : null;
}

const sampleUrl = (it, as) => '/production-house/style-sample?' + new URLSearchParams({ id: it.id, as });
// The picture the item's own card shows, whatever store it comes from.
export function pictureOf(it, data) {
  const own = it.sample ? sampleUrl(it, 'poster') : it.kind === 'ref' ? mediaUrl(it.id, 'sheet')
    : kineticPreview(it) ? '/production-house/token-poster?id=' + encodeURIComponent(it.id)
    : it.kind === 'prompt' && it.thumb ? promptThumbUrl(it.id) : it.kind === 'link' ? coverUrl(it.cover) : null;
  return own ? [own] : coverSources(it, data);
}

// Use the same poster in suggestions, grid and detail. Drawings are a last resort.
export function coverSources(it, data) {
  const reference = lessonReference(it);
  const id = it.kind === 'look' ? it.id.replace(/^[^.]+\./, '').split('@')[0] : it.id;
  const art = data.artwork.has(it.kind + ':' + id)
    ? '/production-house/thumbnail.svg?' + new URLSearchParams({ kind: it.kind, id }) : null;
  const original = it.demo ? demoUrl(it.id, 'poster')
    : it.kind === 'style' && !it.sourceOnly ? stylePosterUrl(it.id)
    : data.covers.has(it.kind + ':' + it.id) ? libraryCoverUrl(it.kind, it.id) : null;
  return [it.image, original, reference && mediaUrl(reference, 'sheet'), repoCover(it, data), art].filter(Boolean);
}

// Test only the local JPEG, never an external link or the video. A near-flat frame
// (often the first instant of a fade) is less useful than a compact play action.
export function lowContrast(rgba) {
  let sum = 0, squares = 0;
  const count = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    const value = (rgba[i] + 2 * rgba[i + 1] + rgba[i + 2]) / 4;
    sum += value;
    squares += value * value;
  }
  return squares / count - (sum / count) ** 2 < 100;
}
function flatFrame(img) {
  const sample = img.ownerDocument.createElement('canvas');
  sample.width = 48; sample.height = 27;
  const ctx = sample.getContext('2d');
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, sample.width, sample.height);
  return lowContrast(ctx.getImageData(0, 0, sample.width, sample.height).data);
}
/** An https link to a known host, or null: anything else is shown as copyable text, never as a live link. */
export function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && linkHosts.has(url.hostname) && !url.port && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
/** Where one of an item's `open` entries leads: stores Production House already shows open in place (references,
 * cinematic techniques, showcase patterns and stills), https links to known hosts open outside, anything else is null
 * (shown as a path for the AI). */
export function itemLink(it, o) {
  const id = encodeURIComponent(it.id);
  if (it.kind === 'ref' && o.includes('#library=references')) return { href: '#library=references&ref=' + id, label: t('Open the full analysis'), inApp: true };
  if (it.kind === 'art' && o.startsWith('#library=styles&style=')) return { href: '#library=styles&style=' + id, label: t('See the full image set'), inApp: true };
  if (it.kind === 'look' && o === '#library=style-registry') return { href: o, label: t('See the system styles'), inApp: true };
  // a practice card links the reference video it was learned from
  const taught = it.kind === 'practice' && o.match(/#library=references&ref=([A-Za-z0-9][A-Za-z0-9._-]{0,80})$/);
  if (taught) return { href: '#library=references&ref=' + encodeURIComponent(taught[1]), label: t('Watch the video it came from'), inApp: true };
  if (it.kind === 'cinematic' && o.includes('techniques.json')) return { href: '#library=techniques&technique=' + id, label: t('Open the full demo'), inApp: true };
  if (it.kind === 'still' && o.startsWith('shared/showcase/gallery.html')) return { href: '#library=showcase&ref=' + id, label: t('See in Showcase'), inApp: true };
  if (it.kind === 'pattern' && o.startsWith('shared/showcase/gallery.html')) return { href: '#library=showcase&pattern=' + id, label: t('See in Showcase'), inApp: true };
  // a music bed opens the Âm thanh library (player or what to search in the app)
  if (it.kind === 'music') return { href: '#library=sound&q=' + encodeURIComponent(it.title), label: t('Listen in Sound'), inApp: true };
  if (it.kind === 'sfx') return { href: '#library=sound&q=' + encodeURIComponent(it.title.replace(/^SFX · /, '')), label: t('Listen in Sound'), inApp: true };
  const href = safeLink(o); if (!href) return null;
  const host = new URL(href).hostname.replace(/^www\./, '');
  return { href, label: host === 'prompt-motion.com' ? t('Open in the gallery') : t('Open {0}', host), inApp: false };
}
const normalize = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// The smart picker lives in ui-states.mjs (a leaf module every page can import); re-exported here for old callers.
export { PICKER_SEARCH_FROM, pickerRows, closePickers, createPicker } from './ui-states.mjs';
/** Order inside a job (owner 2026-11-11 forms): what the studio already uses first. Kỹ thuật: studio items, then EditAtlas
 * techniques whose FFmpeg recipe was tested, then the rest; Phong cách: system styles, then the other studio styles, then
 * EditAtlas; Kinh nghiệm: studio rules before outside sources. Other kinds rank 0 (unchanged order). */
export function libraryRank(it) {
  // a technique with a studio-rendered demo comes right after the studio's own items (owner 2026-11-11: studio-tested first)
  if (it.sample) return -1;
  if (it.kind === 'technique' && it.demo) return 0.5;
  if (['technique', 'template'].includes(it.kind)) return /FFmpeg tested/.test(it.extra ?? '') ? 1 : 2;
  return { art: 1, style: 1, editstyle: 2, resource: 1 }[it.kind] ?? 0;
}
const translated = new WeakMap(), spelled = new Map();
const spellings = label => spelled.get(label) ?? spelled.set(label, bothWays(label)).get(label);
/** The words an item shows in the other language, read once because the list searches on every key. */
function shownWords(it) {
  if (!translated.has(it)) translated.set(it, [it.title, it.summary, it.useWhen].filter(Boolean).flatMap(text => { const shown = itemText(text); return shown === text ? [] : [shown]; }).join(' '));
  return translated.get(it);
}
export function searchKnowledge(data, query = '', need = '', kind = '', tag = '', prompts = false) {
  // need and tag take one id or a list: an item filed under any of them (rail checkboxes, owner 2026-11-10)
  const list = v => (Array.isArray(v) ? v : v ? [v] : []), needs = list(need), tags = list(tag);
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  const tagNames = new Map(data.tags.map(t => [t.id, [t.id, t.label, ...(t.aliases ?? [])].join(' ')]));
  const needNames = new Map(data.needs.map(n => [n.id, n.label]));
  // English labels answer too, but never an accented query (see isAccented).
  const inEnglish = tokens.length > 0 && !isAccented(query);
  const labelsOf = x => (inEnglish ? [...spellings(x.label), ...(x.name ? [x.name] : [])] : [x.label]);
  const otherWords = inEnglish ? new Map([...data.tags, ...data.needs].map(x => [x.id, labelsOf(x).slice(1).join(' ')])) : null;
  const wordsIn = text => normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
  // a query that names a tag ("con trỏ", "biến hình", "beat sync") means that tag: items filed under it, or whose text
  // holds the whole phrase - not every item where each word appears somewhere (as find.mjs does)
  const phrase = tokens.join(' ');
  const namedTag = phrase && data.tags.find(t => [t.id, ...labelsOf(t), ...(t.aliases ?? [])].some(n => normalize(n).replace(/[^a-z0-9]+/g, ' ').trim() === phrase))?.id;
  // otherwise whole-word prefix match over title, summary, card, tag names and need labels (same rule as the reference library)
  return data.items.filter(it => {
    if (needs.length && !needs.some(n => it.needs.includes(n))) return false;
    if (kind && it.kind !== kind) return false;
    if (tags.length && !tags.some(t => it.tags.includes(t))) return false;
    if (!tokens.length) return true;
    if (it.sample && excludesSample(it,query)) return false;
    if (sampleMatch(it,phrase)) return true;
    if (prompts && it.promptIndex && tokens.every(t => it.promptIndex.includes(t))) return true;
    if (it.styleSource && [it.id,it.styleSource,it.sourceLabel].some(v=>normalize(v)===phrase)) return true;
    if (it.kinetic && it.id === phrase) return true;
    // MF-KNOWLEDGE-003. Word splitting loses punctuation in Three.js, C++ and repository or mix IDs.
    if (it.kind === 'resource' && /[a-z0-9]/.test(phrase) && /[.+\/-]/.test(phrase)) {
      const repo = it.open.find(o => o.startsWith('https://github.com/'))?.split('/blob/')[0];
      if ([it.id, it.title, it.card, repo].some(value => normalize(value).includes(phrase))) return true;
    }
    if (namedTag) return it.tags.includes(namedTag) || normalize([it.title, it.summary, it.useWhen ?? '', it.card ?? '', it.promptText ?? '', it.sourceLabel ?? ''].join(' ')).includes(phrase);
    const words = wordsIn([it.title, it.summary, it.promptText, it.sourceLabel, it.meta, ...(it.sample ? [it.id,...it.sample.keywords,...it.sample.mix] : []), ...(it.kinetic ? ['Kinetic UI', it.id, it.extra] : []), it.useWhen ?? '', it.card ?? '', ...it.tags.map(t => tagNames.get(t)), ...it.needs.map(n => needNames.get(n))].join(' '));
    if (tokens.every(t => words.some(w => w.startsWith(t)))) return true;
    if (!inEnglish) return false;
    // Two letters are too few to tell the languages apart, so they count only in the item's own words.
    const more = wordsIn([shownWords(it), ...[...it.tags, ...it.needs].map(id => otherWords.get(id))].join(' '));
    return more.length > 0 && tokens.every(t => words.some(w => w.startsWith(t)) || (t.length > 2 && more.some(w => w.startsWith(t))));
  });
}
/** Before the prompt file is read, only a technique kept in full is known to have one; an entry of the source index is not. */
export const promptReady = (it, indexed) => !!it.sample || !!it.promptIndex || !!it.promptText || (!indexed && it.kind === 'technique' && !it.sourceOnly);
/** The command an AI runs for the same view. */
export function aiCommand(query, need, kind, tag = '') {
  // kind may be one store or a comma list (a scoped library page), as find.mjs --kind accepts
  const q = String(query ?? '').replace(/["`$\\]/g, '').trim();
  return ['node tooling/video/find.mjs', q ? `"${q}"` : '', need ? `--need ${need}` : '', tag ? `--tag ${tag}` : '', kind ? `--kind ${kind}` : ''].filter(Boolean).join(' ');
}

export function createKnowledgeLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = navigator.clipboard, onNavigate, videos = () => [], saveLink = null }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  // Basket: lives in this viewer's browser (a convenience; nothing is shared or written), kept across library pages.
  const store = scopedStorage();
  let saved = null; try { saved = store?.getItem(BASKET_KEY); } catch { /* private window: the basket lasts this visit */ }
  const basket = new Map(readBasket(saved).map(e => [e.key, e]));
  const basketBar = el('div', undefined, 'knowledge-basket'); basketBar.setAttribute('role', 'region'); basketBar.setAttribute('aria-label', t('Basket of cards for AI'));
  const basketCount = el('span', '', 'knowledge-basket-count'), basketSay = el('span', '', 'knowledge-basket-say'); basketSay.setAttribute('aria-live', 'polite');
  let launchMix, refreshOpen;
  // Keep the owner's unsaved draft when switching between libraries within the same session.
  let mixIdea = '', manualDraft = null;
  const saveBasket = () => {
    try { store?.setItem(BASKET_KEY, JSON.stringify([...basket.values()])); } catch { /* not saved; still works now */ }
  };
  const syncBasket = () => {
    if (!basket.size) { mixIdea = ''; manualDraft = null; }
    // An emptied bar keeps its last look while it leaves: the mixer closing would bring Copy for AI back into it.
    const copy = basketBar.querySelector?.('.basket-copy');
    if (copy?.style) copy.style.display = basket.size || copy.getClientRects?.().length ? '' : 'none';
    saveBasket(); refreshOpen?.();
    basketBar.hidden = basket.size === 0; if (root.dataset) root.dataset.basket = basket.size ? 'on' : 'off'; if (basket.size) basketCount.textContent = plural(basket.size, 'Basket: {0} card', 'Basket: {0} cards');
    basketCount.title = [...basket.values()].map(e => itemText(e.title)).join(' · ');
    for (const box of root.querySelectorAll?.('input[data-basket]') ?? []) box.checked = basket.has(box.dataset.basket);
  };
  basketBar.append(basketCount, basketSay, leadIcon(button(t('Mix styles'), () => launchMix(), 'button primary'), 'mix'),
    leadIcon(button(t('Copy for AI'), async () => { await copyText(basketText([...basket.values()]), t => { basketSay.textContent = t; setTimeout(() => { basketSay.textContent = ''; }, 1500); }); }, 'button basket-copy'), 'copy'),
    leadIcon(button(t('Clear all'), () => { basket.clear(); syncBasket(); }, 'button'), 'trash'));
  // The video list is read when the picker is opened, so a catalog that loads later is still offered.
  const sendTo = createPicker({ document, label: t('Send to a video…'), ariaLabel: t('Send the basket to the shared note of a video'), items: videos, onPick: key => {
    const text = basketNote([...basket.values()]);
    if (text.length > NOTE_LIMIT) { basketSay.textContent = t('The basket is {0}/{1} characters. Remove some cards and send it again.', text.length, NOTE_LIMIT); return; }
    try { store?.setItem(NOTE_DRAFT_KEY, JSON.stringify({ key, text })); } catch { basketSay.textContent = t('This browser blocks saved drafts. Use Copy for AI instead.'); return; }
    onNavigate(new URLSearchParams({ production: key, view: 'feedback' }).toString());
  } });
  sendTo.root.classList.add('knowledge-basket-send');
  basketBar.insertBefore(sendTo.root, basketBar.lastChild);
  // WAVE Tooltip recipe (inverse chip above the control, on hover and keyboard focus, Escape hides it).
  const tipped = (control, label) => {
    const wrap = el('span', undefined, 'ph-tip-anchor'), tip = el('span', label, 'ph-tip');
    tip.setAttribute('role', 'tooltip'); tip.setAttribute('aria-hidden', 'true');
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') tip.dataset.dismissed = ''; });
    for (const ev of ['mouseleave', 'focusout']) wrap.addEventListener(ev, () => { delete tip.dataset.dismissed; });
    wrap.append(control, tip); wrap.tip = tip; return wrap;
  };
  const copyText = async (text, say) => {
    try { await clipboard.writeText(text); say(t('Copied')); } catch { say(t('Clipboard not available')); }
  };
  // One card action: a link (in PH or outside) or the copy-for-AI button; `row` builds a menu row instead of an icon.
  const cardAction = (x, icon, row = false) => {
    const n = el(x.to ? 'a' : 'button', undefined, row ? 'ph-menu-item' : 'knowledge-icon');
    if (x.to) { n.href = x.to.href; if (!x.to.inApp) { n.target = '_blank'; n.rel = 'noopener noreferrer'; n.referrerPolicy = 'no-referrer'; } }
    else n.type = 'button';
    n.append(icon(x.icon));
    if (row) { n.setAttribute('role', 'menuitem'); n.tabIndex = -1; n.append(el('span', x.label, 'ph-menu-label')); }
    else n.setAttribute('aria-label', x.aria ?? x.label);
    const wrap = row ? null : tipped(n, x.label);
    if (x.copy !== undefined) n.addEventListener('click', () => copyText(x.copy, text => {
      if (!wrap) return; wrap.tip.textContent = text; setTimeout(() => { wrap.tip.textContent = x.label; }, 1500);
    }));
    return wrap ?? n;
  };
  // WAVE Menu recipe: "Thêm thao tác" opens the folded actions; Escape, a pick or a click outside closes it.
  const moreActions = (items, icon) => {
    const btn = el('button', undefined, 'knowledge-icon'); btn.type = 'button';
    btn.setAttribute('aria-label', t('More actions')); btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
    btn.append(icon('more'));
    const wrap = tipped(btn, t('More actions')); wrap.classList.add('ph-menu-anchor');
    const menu = el('div', undefined, 'ph-menu'); menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', t('More actions')); menu.hidden = true;
    const rows = items.map(x => cardAction(x, icon, true)); menu.append(...rows);
    const outside = e => { if (!wrap.contains(e.target)) close(); };
    const close = (focus = false) => { if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', outside, true); if (focus) btn.focus(); };
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); document.addEventListener('click', outside, true); rows[0]?.focus(); };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    rows.forEach(r => r.addEventListener('click', () => close()));
    menu.addEventListener('keydown', e => {
      const i = rows.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus(); }
      else if (e.key === 'Tab') close();
    });
    wrap.append(menu); return wrap;
  };
  let generation = 0, data = null, detailDialog = null, barSize;
  function dispose() {
    generation++;
    barSize?.disconnect();
    root.style.removeProperty('--anchor-top');
    closeVideoLightbox(document); if (detailDialog?.open) detailDialog.close();
    if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; }
    if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; }
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    const exploring = params.get('library') === 'explore';
    if (sidebar) sidebar.hidden = exploring;
    root.replaceChildren(skeleton(document, { label: t('Loading the library…') })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(knowledgeEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const loaded = validateKnowledge(await res.json());
      // an old per-tab scope opens its library list with that store's chip pressed
      const alias = SCOPE_ALIASES[params.get('scope')];
      if (alias) { params.set('scope', alias[0]); if (!params.get('kind')) params.set('kind', alias[1]); }
      // Phong cách (and the search) also list the style registry and art styles; a store that fails to load is left out
      const scope = params.get('scope') ?? '';
      if (!KNOWLEDGE_SCOPES[scope] || scope === 'styles' || [...basket.keys()].some(k => /^(art|look):/.test(k))) {
        const get = async (url, check) => { try { const r = await fetcher(url, { cache: 'no-store' }); return r.ok ? check(await r.json()) : null; } catch { return null; } };
        const [art, registry] = await Promise.all([get(styleEndpoint, validateStyles), get(styleRegistryEndpoint, validateStyleRegistry)]);
        loaded.items = [...styleItems(art, registry), ...loaded.items];
        // never silent: the list says which store is missing (PRODUCTION-HOUSE.md "error messages are never suppressed")
        loaded.missing = [!registry && t('the system styles'), !art && t('the test drawings')].filter(Boolean);
      }
      // Only request a preview when this installation has an illustration or linked frame.
      loaded.covers = new Set(); loaded.artwork = new Set(); loaded.repos = new Map();
      try {
        const r = await fetcher(libraryCoversEndpoint, { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (Array.isArray(j?.keys)) loaded.covers = new Set(j.keys);
        if (Array.isArray(j?.artworkKeys)) loaded.artwork = new Set(j.artworkKeys);
        if (Array.isArray(j?.repos)) loaded.repos = new Map(j.repos);
      } catch { /* titles, search, and native posters remain available */ }
      loaded.needs = loaded.needs.map(n => ({ ...n, label: needLabel(n.label), name: needLabel(dataText(n.label)) }));
      loaded.kinds = { ...loaded.kinds, editstyle: KIND_LABELS.editstyle };
      for (const it of loaded.items) {
        it.fullTitle = it.title; it.title = displayTitle(it.title);
        // knowledge.json may still file the short templates under Phong cách.
        if (it.kind === 'editstyle') it.job = itemJob(it);
      }
      if (!exploring && !KNOWLEDGE_SCOPES[scope]) loaded.shelves = await shelfCounts(fetcher);
      if (request !== generation) return; data = loaded;
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (exploring) renderExplore({ root, el, button, items: loaded.items, sourcesOf: it => pictureOf(it, loaded), previewImage, onNavigate });
      else browse(params, scoped(loaded, params.get('scope')), loaded.items);
    } catch {
      if (request !== generation) return;
      data = null; root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', t('Could not read the library. Old content is not shown.'), 'empty'), leadIcon(button(t('Try again'), () => show(params)), 'refresh'));
    }
  }
  /** A scoped library page (Tham khảo online, Kinh nghiệm, …) sees only its stores; no scope = search every library (Showcase and Âm thanh answer from their own files). */
  function scoped(all, scope) {
    const kinds = KNOWLEDGE_SCOPES[scope]?.kinds;
    return kinds ? { ...all, scope, items: all.items.filter(i => kinds.includes(i.kind)) } : { ...all, scope: '', items: all.items.filter(i => !['showcase', 'sound'].includes(KIND_HOME[i.kind])) };
  }
  // PH-UI-001. Fictional graphics belong to the sample poster, never to the video or AI prompt.
  function interviewGraphics(box) {
    const layer = el('span', undefined, 'interview-graphics');
    layer.setAttribute('aria-hidden','true');
    const name = el('span',undefined,'interview-name');
    name.append(el('span',t('Student')),el('strong','Minh Anh'));
    const subtitle = el('span',undefined,'interview-subtitle');
    const [before, after] = t('At first I was {0}.', '\n').split('\n');
    subtitle.append(before,el('strong',t('too shy to speak')),after);
    layer.append(name,subtitle);
    box.append(layer);
    box.title = t('AI illustration with a made-up name and line');
  }
  function previewImage(box, sources, { playable = false, onQuiet, frames, item, keepBox = false } = {}) {
    const img = el('img', undefined, 'knowledge-poster');
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    const next = () => {
      const src = sources.shift();
      if (src) {
        if (src.includes('/repo-cover.jpg?') || src.includes('/source-poster?')) img.title = t('Image from the project on GitHub');
        if (src.includes('/thumbnail.svg?')) img.title = t('Production House technical illustration');
        img.src = src;
        return;
      }
      // In a picture grid an empty frame keeps the label in line with its neighbours.
      if (keepBox) { img.remove(); return; }
      if (!playable) { if (!box.querySelector('video')) box.remove(); return; }
      // A playable source without a poster still gets a usable, compact action.
      box.classList.add('knowledge-play-only');
      img.replaceWith(el('span', t('Preview')));
      onQuiet?.();
    };
    img.addEventListener('error', next);
    img.addEventListener('load', () => {
      // A linked video's first frame can be entirely dark. Never reject a curated film poster.
      if (onQuiet || (sources.length && img.src.includes('/library-cover?'))) {
        if (flatFrame(img)) { next(); return; }
      }
      if (item && ((item.kind === 'look' && /^media-forge\.live-testimonial(?:@|$)/.test(item.id)) ||
        (item.kind === 'recipe' && item.id === 'live-testimonial-clip')) &&
        img.getAttribute('src') === libraryCoverUrl(item.kind, item.id)) interviewGraphics(box);
      if (!frames || !img.src.includes('/reference-media?')) return;
      if (img.naturalWidth !== 1440 || Math.abs(img.naturalHeight - 1708) > 4) return;
      box.classList.add('lesson-strip');
      box.replaceChildren(...frames.map((index, i) => {
        const tile = el('span', undefined, 'lesson-frame');
        const picture = i ? img.cloneNode() : img;
        picture.style.left = -(index % 6) * 100 + '%';
        picture.style.top = -Math.floor(index / 6) * 100 + '%';
        tile.append(picture);
        return tile;
      }));
    });
    box.append(img);
    next();
  }
  function browse(params, data, allItems) {
    const visit = generation;
    const scope = data.scope, scopeKinds = KNOWLEDGE_SCOPES[scope]?.kinds ?? null;
    // opened from a video (Kỹ thuật rail): keep the way back, and hand it on to the demo pages
    const back = safeReturnRoute(params.get('return'));
    // the rail filters by checkboxes (owner 2026-11-10: "check box cho nhu cầu và cho các tag"): ticks in one group match
    // any of them, the two groups combine; links keep comma lists (`need=a,b&tag=c`)
    const ids = key => (params.get(key) ?? '').split(',').filter(Boolean);
    const needSel = new Set(ids('need').filter(id => data.needs.some(n => n.id === id)));
    const tagSel = new Set(ids('tag').filter(id => data.tags.some(t => t.id === id)));
    const kindOrder = VIEW_ORDER.filter(k => (!scopeKinds || scopeKinds.includes(k)) && data.items.some(i => i.kind === k));
    const kindName = k => dataText((scope ? KIND_LABELS[k] : null) ?? data.kinds?.[k] ?? KIND_LABELS[k] ?? k);
    let kind = kindOrder.includes(params.get('kind')) ? params.get('kind') : '';
    // a library's chips are jobs (what an item does), not stores (owner 2026-11-11: "đừng có làm theo hướng dựa theo
    // nguồn", then every library); the source shows only in the detail. The search page's chips are the libraries themselves.
    const jobOf = it => scope ? it.job : KIND_HOME[it.kind];
    const jobs = !scope ? LIBRARY_GROUPS.filter(g => data.items.some(i => jobOf(i) === g.id)) : Array.isArray(data.jobs?.[scope]) ? data.jobs[scope].filter(j => data.items.some(i => i.job === j.id)) : null;
    let job = jobs?.some(j => j.id === params.get('job')) ? params.get('job') : '';
    const jobName = id => dataText(jobs?.find(j => j.id === id)?.label ?? id);
    const tagLabel = id => dataText(data.tags.find(t => t.id === id)?.label ?? id);
    const needName = id => { const n = data.needs.find(x => x.id === id); return n ? n.name ?? dataText(n.label) : id; };
    let allTags = false;
    const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = scope ? t('Search {0}…', KNOWLEDGE_SCOPES[scope].title.toLowerCase()) : t('Search all libraries…'); search.setAttribute('aria-label', scope ? t('Search in {0}', KNOWLEDGE_SCOPES[scope].title) : t('Filter the results'));
    if (scope === 'styles') search.placeholder = t('Try “POP. in wood” or “clay”');
    const originalHint = search.placeholder;
    const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
    // one checkbox group per facet, same pattern as the video catalog filters; the order is fixed (most used first)
    // so a row never moves under the pointer, only its count changes
    const checkGroup = (legend, entries, sel) => createCheckGroup(document, { legend, entries, selected: sel, onChange: () => update() });
    const used = (key, id) => data.items.filter(i => i[key].includes(id)).length;
    const needGroup = checkGroup(t('Purpose'), data.needs.filter(n => used('needs', n.id)).map(n => [n.id, needName(n.id)]), needSel);
    const tagGroup = checkGroup('Tag', data.tags.map(t => [t.id, dataText(t.label), used('tags', t.id)]).filter(t => t[2]).sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1])), tagSel);
    const TOP_TAGS = 12, moreTags = button('', () => { allTags = !allTags; update(); }, 'knowledge-filter-more'); tagGroup.fs.append(moreTags);
    // EditAtlas techniques also file by their family (MF-LIB-025); the group shows only when the list has them. The
    // EditAtlas category group left the rail when the chips became jobs (owner 2026-11-11).
    const famSel = new Set(ids('family'));
    const facetRows = key => { const n = new Map(); for (const i of data.items) if (i[key]) n.set(i[key], (n.get(i[key]) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => [v, CATEGORY_LABELS[v] ?? v]); };
    const famGroup = checkGroup(t('Technique families'), facetRows('family'), famSel);
    let allFams = false; const moreFams = button('', () => { allFams = !allFams; update(); }, 'knowledge-filter-more'); famGroup.fs.append(moreFams);
    const availability = [];
    if (data.items.some(i => i.sample)) availability.push(['sample',t('Finished videos')]);
    if (data.items.some(i => promptReady(i, false))) availability.push(['prompt',t('Has a sample prompt')]);
    if (scope === 'styles') availability.push(['art',t('Visual studies')],['other',t('Other styles')]);
    const readySel = new Set(ids('ready').filter(id => availability.some(([v]) => v === id)));
    const readyGroup = checkGroup(t('Resources'),availability,readySel);
    const readyFor = (it,id) => id === 'sample' ? !!it.sample : id === 'prompt' ? promptReady(it, true)
      : id === 'art' ? it.kind === 'art' : !it.sample && it.kind !== 'art';
    // An idea is answered from every kind of style, wherever its library is.
    const stylePool = scope === 'styles' ? { ...data, items: allItems.filter(isStyle) } : data;
    const traits = new Map([...new Set([...data.items, ...stylePool.items])].map(it => [it, scope==='styles'?styleTraits(it):new Set()]));
    const sources = new Map();
    for (const [it,values] of traits) if (it.styleSource) {
      sources.set(it.styleSource,it.sourceLabel);
      values.add(it.styleSource);
    }
    const facets = scope==='styles' ? [...styleFacets] : [];
    if(sources.size) facets.unshift(['repo',scope==='styles'?t('Style source'):t('GitHub source'),[...sources]]);
    const styleGroups = facets.map(([key,legend,entries]) => {
      const visible = entries.filter(([id]) => data.items.some(it => traits.get(it).has(id)));
      const selected = new Set(ids(key).filter(id => visible.some(([value]) => value === id)));
      const group = createCheckGroup(document,{legend, entries:visible, selected, open:(key==='repo' && scope==='styles') || !!selected.size, onChange:() => update()});
      return {key,selected,group};
    });
    const inFacets = (i, skip) => styleGroups.every(({key,selected}) =>
      key === skip || !selected.size || [...selected].some(id => traits.get(i)?.has(id))) &&
      (skip === 'ready' || !readySel.size || [...readySel].some(id => readyFor(i,id))) && (!job || jobOf(i) === job) && (skip === 'family' || !famSel.size || famSel.has(i.family));
    const filters = el('section', undefined, sidebar ? 'rail-group-section knowledge-filters' : 'knowledge-filters');
    filters.append(readyGroup.fs,...styleGroups.map(g => g.group.fs),needGroup.fs, tagGroup.fs, famGroup.fs);
    if (sidebar) sidebar.replaceChildren(filters);
    const kinds = el('div', undefined, 'knowledge-kinds ds-chip-group'); kinds.setAttribute('role', 'group'); kinds.setAttribute('aria-label', t('Collections'));
    // one chip per store with its count: the whole library is one list, the chips narrow it (owner 2026-11-10)
    if (jobs) for (const j of ['', ...jobs.map(x => x.id)]) {
      const b = button('', () => { job = j; kind = ''; update(); }); b.dataset.job = j;
      const name = j ? jobName(j) : scope ? t('All') : t('All libraries'), n = data.items.filter(i => !j || jobOf(i) === j).length;
      b.append(el('span', name,'ds-chip__label'), el('span', n.toLocaleString(locale), 'ds-chip__count')); b.setAttribute('aria-label', plural(n, '{1}, {0} item', '{1}, {0} items', name));
      b.className = 'ds-chip'; kinds.append(b);
    }
    else for (const k of ['', ...kindOrder]) {
      const b = button('', () => { kind = k; update(); }); b.dataset.kind = k;
      const name = k ? kindName(k) : t('All'), n = data.items.filter(i => !k || i.kind === k).length;
      b.append(el('span', name,'ds-chip__label'), el('span', n.toLocaleString(locale), 'ds-chip__count')); b.setAttribute('aria-label', plural(n, '{1}, {0} item', '{1}, {0} items', name));
      b.className = 'ds-chip'; kinds.append(b);
    }
    const shortHints = {
      styles:t('Choose a sample to start, or mix several styles for one video.'),
      references:t('Save a link or choose a video to study its picture, pacing and motion.'),
      craft:t('Filter by the technique you need, then open an item to see how it is done.'),
      lessons:t('Look up tools and methods by production step, with sources to read more.')
    };
    const hint = el('p');
    // Secondary tools sit at the end of the header strip (owner 2026-11-10 "tối giản các phần thông tin phụ").
    const barIcon = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
    const feedback = el('span', '', 'knowledge-bar-say'); feedback.setAttribute('role', 'status');
    const tools = el('div', undefined, 'knowledge-bar-actions'); tools.append(feedback);
    // "Lưu link" (MF-LIB-015, owner round 3 "hai tầng"): paste a video link, it is kept with what its page says (title,
    // description, YouTube cover, a guessed need marked "tự gắn"); nothing is downloaded and no AI runs.
    // The form lives in a small dialog opened from the "Lưu link" button in the chip bar (owner 2026-11-10: "button phụ mở
    // modal dán link").
    let linkForm = null, linkDialog = null;
    if (scope === 'references' && saveLink) {
      linkForm = el('form', undefined, 'knowledge-link-save'); linkForm.noValidate = true;
      const field = el('input'); field.type = 'url'; field.placeholder = t('Paste a video link to save it (no download)'); field.setAttribute('aria-label', t('Video link to save in References')); field.autocomplete = 'off';
      const go = leadIcon(el('button', t('Save link'), 'button'), 'link'); go.type = 'submit';
      const say = el('p', '', 'muted knowledge-link-say'); say.setAttribute('role', 'status');
      linkForm.append(field, go, say);
      const lead = el('p', t('Saves only the title, description and cover that the page gives. No video is downloaded and no AI runs. The purpose is guessed from keywords and marked "auto".'), 'muted knowledge-link-lead');
      const openLink = button('', () => {
        if (!linkDialog) {
          linkDialog = el('dialog', undefined, 'ds-dialog knowledge-link-dialog'); linkDialog.setAttribute('aria-labelledby', 'knowledge-link-title');
          linkDialog.addEventListener('click', e => { if (e.target === linkDialog) linkDialog.close(); });
          const title = el('h2', t('Save a reference link')); title.id = 'knowledge-link-title';
          const head = el('div', undefined, 'dialog-head'); head.append(title, closeButton(document, () => linkDialog.close()));
          linkDialog.append(head, lead, linkForm); document.body.append(linkDialog);
        }
        say.textContent = '';
        if (!linkDialog.open) linkDialog.showModal();
        field.focus();
      }, 'button knowledge-bar-button');
      openLink.append(barIcon('link'), el('span', t('Save link')));
      tools.prepend(openLink);
      linkForm.addEventListener('submit', async event => {
        event.preventDefault();
        const url = linkInput(field.value);
        if (!url) { say.textContent = t('This link is not valid. Enter a full http(s) address.'); field.focus(); return; }
        go.disabled = true; field.disabled = true; say.textContent = t('Reading the page…');
        try {
          const r = await saveLink(url);
          const need = r.need ? needName(r.need) : '';
          say.textContent = r.status === 'duplicate' ? t('Already saved: {0}.', r.title) : [t('Saved: {0}', r.title), need && t('purpose (auto): {0}', need), r.note && dataText(r.note) + ' ' + t('Saved with the address as its name.')].filter(Boolean).join(' · ');
          if (r.status === 'added') {
            field.value = ''; const done = linkDialog; done?.close(); if (done) afterLeave(done, () => done.remove());
            const next = new URLSearchParams({ library: 'knowledge', scope: 'references', kind: 'link' }), message = say.textContent;
            await show(next); // the list's own update() writes the hash with replaceState, so no second route runs
            root.querySelector('.knowledge-bar-say')?.replaceChildren(message);
          }
        } catch (error) { say.textContent = t('Could not save: {0}', dataText(error?.message ?? t('unknown error'))); }
        finally { go.disabled = false; field.disabled = false; }
      });
    }
    // MF-KNOWLEDGE-004. Suggestions use only the active facets. A mix can span libraries.
    const proposed = el('section', undefined, 'mix-proposals');
    const editor = el('section', undefined, 'knowledge-card mix-editor');
    editor.hidden = proposed.hidden = true;
    const itemKey = it => it.kind + ':' + it.id;
    const shortTitle = it => itemTitle(it).split(' · ')[0];
    const inventory = new Map(allItems.map(it => [itemKey(it),it]));
    function useItems(choices) {
      if (detailDialog?.open) detailDialog.close();
      for (const it of choices) {
        const entry = basketEntry(it,sourcesFor(it));
        if (!basket.has(entry.key)) basket.set(entry.key,entry);
      }
      syncBasket();
      openMixer();
    }
    const IDEAS = 3;
    let ideaCount = IDEAS, ideaQuery = '';
    // The picture chosen on Khám phá leads the suggestions until the words change.
    const picked = params.get('pick'), pickedFor = search.value;
    const isPicked = r => picked && search.value === pickedFor && r.it.kind + ':' + r.it.id === picked;
    const pickedFirst = list => [...list.filter(isPicked), ...list.filter(r => !isPicked(r))];
    function drawProposals(need,tag) {
      if (ideaQuery !== search.value) { ideaQuery = search.value; ideaCount = IDEAS; }
      proposed.replaceChildren(); proposed.hidden = true;
      if (scope !== 'styles' && (scope || !search.value.trim())) return;
      if (!search.value.trim() && styleGroups.some(g=>g.key==='repo' && g.selected.size)) return;
      const pool = searchKnowledge(stylePool, '', need, kind, tag).filter(i => isStyle(i) && inFacets(i));
      const idea = search.value.trim(), ranked = pickedFirst(directions(pool,search.value,Math.max(ideaCount + 1, picked ? 48 : 0))), options = ranked.slice(0,ideaCount);
      if (!options.length) return;
      proposed.hidden = false;
      const list = el('div',undefined,'mix-grid');
      const anchor = options[0].it.sample && (!idea || options[0].direct) ? options[0].it : null, partial = options[0].partial;
      proposed.append(el('h3', anchor ? t('Start from {0}', shortTitle(anchor)) : partial ? t('Suggestions by video purpose') : idea ? t('Suggestions for your idea') : t('Suggestions to start with')));
      if (partial) proposed.append(el('p',t('Add a subject or a mood for closer suggestions.'),'muted'));
      proposed.append(list);
      for (const {it,note,role,match,why} of options) {
        const entry = el('article',undefined,'knowledge-card mix-choice'); entry.dataset.item = it.kind + ':' + it.id;
        const preview = button('',() => openDetail(it),'knowledge-media');
        preview.setAttribute('aria-label',t('Details: {0}', itemTitle(it)));
        const sources = pictureOf(it, data);
        if (sources.length) {
          entry.append(preview);
          previewImage(preview, sources, {item:it});
          // Extend a vertical sample's own colours behind the intact poster.
          if (it.sample?.format.includes('9:16')) {
            const poster = preview.querySelector('img');
            poster.addEventListener('load', () => {
              const wash = poster.cloneNode();
              wash.className = 'mix-backdrop';
              wash.setAttribute('aria-hidden', 'true');
              preview.append(wash);
            }, {once:true});
          }
        }
        const label = idea && why.length ? t('Fits because: {0}', why.join(' · ')) : it.sample ? t('Finished video') + ' · ' + itemText(it.sample.format).split(' · ')[0] : dataText(role) + (match ? ' · ' + match : '');
        const title = button(shortTitle(it),() => openDetail(it),'knowledge-title');
        const info = el('div',undefined,'knowledge-head');
        info.append(title,el('span',label,'muted'));
        const withBase = anchor && anchor !== it && !it.sample;
        const use = leadIcon(button(withBase ? t('Mix with {0}', shortTitle(anchor)) : t('Use as a template'),
          () => useItems(withBase ? [anchor,it] : [it]), it.sample ? 'button primary' : 'button'), 'mix');
        entry.append(info,el('p',it.kind === 'look' ? '' : plainText((idea && lang === 'vi' && it.vi) || note)),use);
        list.append(entry);
      }
      if (idea && ranked.length > ideaCount) {
        const more = el('div', undefined, 'button-row');
        more.append(button(t('Show more suggestions'),() => { const shown = options.length; ideaCount += IDEAS * 2; update(); proposed.querySelectorAll('.mix-choice .knowledge-title')[shown]?.focus(); }));
        proposed.append(more);
      }
    }
    const idea = el('input'); idea.type = 'text'; idea.placeholder = t('For example, keep the bounce of POP. and switch to matte painted wood');
    idea.setAttribute('aria-label',t('Request for the new video'));
    const draft = el('textarea'); draft.rows = 10; draft.setAttribute('aria-label',t('Mixed prompt'));
    const warnings = el('p','','muted'), message = el('span','','muted');
    message.setAttribute('role','status');
    const rowList = el('div',undefined,'mix-rows');
    let rows = [], handoff = '', edited = manualDraft !== null, autoIdea = '';
    idea.value = mixIdea; draft.value = manualDraft ?? '';
    const technicalPrompts = new Map();
    function buildDraft(force = false) {
      const result = composePrompt(rows,idea.value); handoff = result.sources;
      warnings.textContent = result.warnings.join(' '); warnings.hidden = !warnings.textContent;
      if (edited && !force) { message.textContent = t('Your edits are kept. Choose “Rewrite” to replace them with the new selection.'); return; }
      manualDraft = null; edited = false; draft.value = result.draft; message.textContent = '';
    }
    draft.addEventListener('input', () => { manualDraft = draft.value; edited = true; message.textContent = ''; });
    idea.addEventListener('input', () => { mixIdea = idea.value; buildDraft(); });
    const editorHead = el('div',undefined,'dialog-head');
    editorHead.append(el('h3',t('Mix styles')),button(t('Hide'),() => { editor.hidden = true; }));
    const controls = el('div',undefined,'knowledge-actions');
    controls.append(leadIcon(button(t('Copy for AI'),() => copyText([draft.value,handoff].filter(Boolean).join('\n\n'),t => { message.textContent = t; }),'button primary'), 'copy'),
      leadIcon(button(t('Rewrite'),() => buildDraft(true)), 'refresh'),message);
    editor.append(editorHead,idea,rowList,warnings,draft,controls);
    function refreshMixer() {
      rows = []; rowList.replaceChildren();
      for (const [key,entry] of basket) {
        const it = inventory.get(key);
        const line = el('div',undefined,'mix-line');
        const remove = leadIcon(button(t('Remove'), () => { basket.delete(key); syncBasket(); }), 'trash');
        remove.setAttribute('aria-label',t('Remove {0}', itemText(entry.title)));
        if (!it) { line.append(el('span',itemText(entry.title)),el('span',t('Source missing, skipped')),remove); rowList.append(line); continue; }
        const row = {it, role: roles.includes(entry.role) ? entry.role : defaultRole(it)};
        rows.push(row);
        if (it.kind === 'technique') {
          if (technicalPrompts.has(it.id)) row.note = technicalPrompts.get(it.id);
          else promptOf(it.id).then(record => {
            if (!record || visit !== generation) return;
            technicalPrompts.set(it.id, record.prompt);
            if (rows.includes(row)) { row.note = record.prompt; buildDraft(); }
          });
        }
        const picker = createPicker({document,label:dataText(row.role),ariaLabel:t('Role of {0}', itemTitle(it)),
          items:() => roles.map(key => ({key,title:dataText(key)})),current:() => row.role,
          onPick:value => { entry.role = row.role = value; picker.setLabel(dataText(value)); saveBasket(); buildDraft(); }});
        line.append(el('strong',itemTitle(it)),picker.root,remove); rowList.append(line);
      }
      editor.hidden = !basket.size;
      if (!basket.size) { edited = false; idea.value = ''; }
      buildDraft();
    }
    function openMixer() {
      if (!idea.value || idea.value === autoIdea) {
        const q = search.value.trim();
        if (q && (scope === 'styles' || !scope)) mixIdea = idea.value = autoIdea = q;
      }
      editor.hidden = false; refreshMixer();
      editor.style.scrollMarginTop = (bar.offsetHeight + 16) + 'px';
      editor.scrollIntoView({block:'start'}); idea.focus({preventScroll:true});
    }
    refreshOpen = () => {
      if (!basket.size) { edited = false; idea.value = ''; }
      if (!editor.hidden) refreshMixer();
    };
    launchMix = openMixer;
    const results = el('div', undefined, 'knowledge-results');
    let reading = false, indexed = false;
    const promptStatus = el('p','','muted'); promptStatus.hidden = true;
    promptStatus.setAttribute('role','status'); readyGroup.fs.append(promptStatus);
    async function indexPrompts() {
      reading = true; promptStatus.hidden = false; promptStatus.textContent = t('Reading prompts…');
      const entries = await loadPrompts();
      if (visit !== generation) return;
      let total = 0;
      for (const it of data.items) {
        if (it.kind !== 'technique') continue;
        const value = entries.get(it.id)?.prompt.trim();
        if (value) { it.promptIndex = normalize(it.title + ' ' + value); total++; }
      }
      indexed = true; reading = false;
      promptStatus.textContent = total || data.items.some(it=>it.promptText) ? '' : t('Prompt data is missing. Reload to try again.');
      update();
    }
    function update() {
      if (readySel.has('prompt') && !indexed && !reading && data.items.some(i => i.kind === 'technique')) void indexPrompts();
      promptStatus.hidden = !readySel.has('prompt') || !promptStatus.textContent;
      search.placeholder = readySel.has('prompt') ? t('Search sample prompts…') : originalHint;
      const need = [...needSel], tag = [...tagSel];
      // each group counts what the other filters leave (search, store, the other group)
      let matches = searchKnowledge(data, search.value, [], kind, [], readySel.has('prompt'));
      const near = scope === 'styles' && !matches.length && search.value.trim();
      if (near) matches = directions(data.items.filter(it => !kind || it.kind === kind), search.value, data.items.length).map(r => r.it);
      const needsMatch = i => !need.length || need.some(n => i.needs.includes(n));
      const tagsMatch = i => !tag.length || tag.some(t => i.tags.includes(t));
      const byNeed = matches.filter(i => inFacets(i) && needsMatch(i)), byTag = matches.filter(i => inFacets(i) && tagsMatch(i));
      const inTags = new Set(byTag), found = byNeed.filter(i => inTags.has(i));
      const base = matches.filter(i => needsMatch(i) && tagsMatch(i));
      for (const {key,group} of styleGroups) {
        for (const r of group.rows) {
          const n = base.filter(i => inFacets(i,key) && traits.get(i).has(r.id)).length;
          r.n.textContent = String(n); r.input.disabled = !n && !r.input.checked;
        }
      }
      readyGroup.clear.hidden = !readySel.size;
      for (const r of readyGroup.rows) r.n.textContent = String(base.filter(i => inFacets(i,'ready') && (r.id === 'prompt' ? promptReady(i,indexed) : readyFor(i,r.id))).length);
      let famShown = 0, famHidden = 0;
      for (const r of famGroup.rows) {
        const n = base.filter(i => i.family === r.id && inFacets(i, 'family')).length; r.n.textContent = String(n);
        const show = r.input.checked || (n > 0 && (allFams || famShown < TOP_TAGS));
        if (show && !r.input.checked) famShown++; else if (!show && n > 0) famHidden++;
        r.row.hidden = !show;
      }
      moreFams.textContent = allFams ? t('Show less') : plural(famHidden, 'Show {0} more family', 'Show {0} more families'); moreFams.hidden = !allFams && !famHidden; moreFams.setAttribute('aria-expanded', String(allFams));
      famGroup.clear.hidden = !famSel.size;
      for (const r of needGroup.rows) { const n = byTag.filter(i => i.needs.includes(r.id)).length; r.n.textContent = String(n); r.input.disabled = !n && !r.input.checked; r.row.classList.toggle('is-empty', !n); }
      // tags with no match leave the list; the first twelve show until "Xem thêm"
      let shown = 0, hiddenTags = 0;
      for (const r of tagGroup.rows) {
        const n = byNeed.filter(i => i.tags.includes(r.id)).length; r.n.textContent = String(n);
        const show = r.input.checked || (n > 0 && (allTags || shown < TOP_TAGS));
        if (show && !r.input.checked) shown++; else if (!show && n > 0) hiddenTags++;
        r.row.hidden = !show;
      }
      moreTags.textContent = allTags ? t('Show less') : plural(hiddenTags, 'Show {0} more tag', 'Show {0} more tags'); moreTags.hidden = !allTags && !hiddenTags; moreTags.setAttribute('aria-expanded', String(allTags));
      needGroup.clear.hidden = !needSel.size; tagGroup.clear.hidden = !tagSel.size;
      count.textContent = countText(found.length, data.items.length);
      kinds.querySelector('[data-clear]')?.remove();
      for (const b of kinds.children) b.setAttribute('aria-pressed', String(jobs ? b.dataset.job === job && !(kind && !job) : b.dataset.kind === kind));
      // An old link can still ask for one kind inside a library.
      if (jobs && kind) {
        const b = button(kindName(kind), () => { kind = ''; update(); search.focus(); }, 'ds-chip'), x = el('span', undefined, 'ph-icon');
        x.dataset.icon = 'close'; b.append(x); b.dataset.clear = ''; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', t('Clear filter: {0}', kindName(kind))); kinds.append(b);
      }
      const autoNote = t('Tags marked "auto" are guessed from keywords and not reviewed.');
      hint.title = need.length === 1 ? dataText(data.needs.find(n => n.id === need[0]).need) : scope ? KNOWLEDGE_SCOPES[scope].hint + ' ' + autoNote : autoNote;
      hint.textContent = need.length===1 ? hint.title : shortHints[scope] || t('Search by keyword or choose a group in the library.');
      const next = new URLSearchParams({ library: 'knowledge' }); if (scope) next.set('scope', scope); if (need.length) next.set('need', need.join(',')); if (kind) next.set('kind', kind); if (job) next.set('job', job); if (tag.length) next.set('tag', tag.join(',')); if (readySel.size) next.set('ready',[...readySel].join(',')); if (famSel.size) next.set('family', [...famSel].join(',')); if (search.value.trim()) next.set('q', search.value.trim()); if (picked && search.value === pickedFor) next.set('pick', picked); if (back) next.set('return', back);
      for (const {key,selected} of styleGroups) if (selected.size) next.set(key,[...selected].join(','));
      // keep the view linkable without re-running the router (replaceState fires no hashchange)
      const loc = globalThis.location, hist = globalThis.history;
      if (loc && hist?.replaceState && loc.hash !== '#' + next.toString()) hist.replaceState(null, '', '#' + next.toString());
      results.replaceChildren();
      const overview = !scope && !search.value.trim() && !kind && !need.length && !tag.length && !readySel.size && !famSel.size && styleGroups.every(g => !g.selected.size);
      bar.hidden = overview || !bar.children.length; if (sidebar) sidebar.hidden = overview;
      if (overview) {
        proposed.hidden = true; count.textContent = '';
        renderInventory({ root: results, el, items: data.items, shelves: data.shelves, jobs: data.jobs, sourcesOf: it => pictureOf(it, data), previewImage });
        return;
      }
      drawProposals(need,tag);
      if (scope === 'styles') hint.textContent = hint.title = t('Describe your idea to see suggestions. Pick cards from any library, then open “Mix styles” in the basket.');
      if (!proposed.hidden && (!found.length || near)) {
        const n = proposed.querySelector('.mix-grid').childElementCount;
        count.textContent = plural(n, '{0} closest suggestion', '{0} closest suggestions');
        if (near) return;
      }
      if (!scope && data.shelves && (search.value.trim() || need.length) && !job && !kind && !tag.length) {
        const line = el('p', undefined, 'search-shelves'), hits = data.shelves.find(search.value, need), unread = [];
        for (const [id, n] of Object.entries(hits)) {
          const { label, route } = LIBRARY_GROUPS.find(g => g.id === id);
          if (n === null) unread.push(label);
          if (!n) continue;
          const a = el('a', label + ' · ' + n.toLocaleString(locale), 'button');
          a.href = routeHash({ ...route, ...(search.value.trim() ? { q: search.value.trim() } : {}), ...(need.length ? { need: need.join(',') } : {}) }); a.dataset.library = id; line.append(a);
        }
        if (line.childElementCount) { line.prepend(t('Also in') + ' '); results.append(line); }
        if (unread.length) results.append(el('p', t('Could not read {0}, so nothing was searched there.', unread.join(', ')), 'muted'));
      }
      // one section per job (a library on the search page); a list without jobs shows one per store
      for (const k of jobs ? jobs.map(j => j.id) : kindOrder) {
        const group = found.filter(i => (jobs ? jobOf(i) : i.kind) === k); if (!group.length) continue;
        const section = el('section', undefined, 'knowledge-group');
        section.append(el('h3', jobs ? `${jobName(k)} · ${group.length}` : `${kindName(k)} · ${group.length}`));
        if (group.some(i => ['editstyle', 'template'].includes(i.kind))) section.append(el('p', t('Short edit templates use Production House illustrations.'), 'knowledge-credit'));
        if (group.some(i => i.kind === 'style' && !i.sample)) section.append(el('p', t('Original posters come first. Items without one use Production House illustrations.'), 'knowledge-credit'));
        if (scope === 'lessons') {
          const sources = [];
          if (group.some(i => repoCover(i, data))) sources.push(t('GitHub images'));
          if (group.some(lessonReference)) sources.push(t('frames from saved videos'));
          const note = sources.length ? t('Uses {0} first. Items without a picture use PH illustrations.', sources[1] ? t('{0} and {1}', ...sources) : sources[0]) : t('Production House technical illustrations.');
          section.append(el('p', note, 'knowledge-credit'));
        }
        const sorted = [...group].sort((a, b) => libraryRank(a) - libraryRank(b) || (b.card ? 1 : 0) - (a.card ? 1 : 0) || a.title.localeCompare(b.title));
        const visual = [], portraits = [], index = [];
        for (const it of sorted) {
          if ((it.kind === 'art' && it.image) || it.sample?.format.includes('9:16')) { portraits.push(it); continue; }
          const picture = it.sample || it.demo || it.thumb || it.kind === 'ref' || kineticPreview(it)
            || (it.kind === 'link' && coverUrl(it.cover)) || coverSources(it, data).length;
          (picture ? visual : index).push(it);
        }
        // Move unusable posters out of the grid as the lazy images load.
        const quiet = el('div', undefined, 'knowledge-list knowledge-index');
        const lookup = el('h4', undefined, 'knowledge-index-title');
        const compact = node => {
          if (!section.isConnected || !node.isConnected) return;
          quiet.append(node);
          if (!quiet.isConnected) section.append(lookup, quiet);
          lookup.textContent = t('Look up by name · {0}', quiet.childElementCount);
        };
        function addList(items, textOnly) {
          if (!items.length) return;
          const list = textOnly ? quiet : el('div', undefined, 'knowledge-list');
          list.dataset.kind = k;
          if (items === portraits) list.classList.add('knowledge-portraits');
          if (textOnly && (visual.length || portraits.length)) section.append(lookup);
          section.append(list);
          const PAGE = 48;
          let at = 0;
          const more = button('', () => appendPage(PAGE));
          section.append(more);
          function appendPage(size) {
            items.slice(at, at + size).forEach(it => list.append(card(it, false, !textOnly && it.thumb ? compact : null)));
            at = Math.min(at + size, items.length);
            if (textOnly) lookup.textContent = t('Look up by name · {0}', list.childElementCount);
            if (at >= items.length) more.remove();
            else more.textContent = t('Show {0} more · {1} left', Math.min(PAGE, items.length - at), items.length - at);
          }
          appendPage(24);
        }
        const samplesFirst = portraits.some(it => it.sample);
        if (samplesFirst) addList(portraits, false);
        addList(visual, false);
        if (!samplesFirst) addList(portraits, false);
        addList(index, true);
        results.append(section);
      }
      if (!data.items.length) {
        const blank = el('div',undefined,'empty');
        blank.append(el('strong',scope==='references'?t('No reference videos yet'):t('This library is empty'),'ph-empty-title'));
        if(scope==='references') blank.append(el('span',t('Choose “Save link” to add the first video.'),'ph-empty-hint'));
        results.append(blank);
      } else if (scope === 'styles' && !found.length && proposed.hidden && search.value.trim() && !kind && !job && !need.length && !tag.length && !readySel.size && !famSel.size && styleGroups.every(g => !g.selected.size)) {
        // PH-UI-001: words nobody filed a style under still lead somewhere.
        const blank = el('div', undefined, 'empty');
        blank.append(el('span', t('No style matches this description. Choose a direction close to your idea.')));
        for (const [i, labels] of ideaRoutes(data.items, 5).entries()) {
          const name = [t('Mood'),t('Topic')][i];
          const group = el('div', undefined, 'ds-chip-group'); group.setAttribute('role','group'); group.setAttribute('aria-label',name);
          for (const label of labels) group.append(button(label, () => { search.value = label; update(); search.focus(); }, 'ds-chip'));
          blank.append(group);
        }
        results.append(blank);
      } else if (!found.length && proposed.hidden && !results.querySelector('.search-shelves') && !(reading && readySel.has('prompt'))) results.append(el('p', t('Nothing matches. Try a shorter word or clear the filters.'), 'empty'), leadIcon(button(t('Clear search & filters'), () => { search.value = ''; needSel.clear(); tagSel.clear(); famSel.clear(); readySel.clear();
        for (const {selected,group} of styleGroups) {
          selected.clear(); group.clear.hidden = true;
          for (const r of group.rows) r.input.checked = false;
          const toggle = group.fs.querySelector('.filter-group-toggle');
          toggle.textContent = toggle.textContent.split(' · ')[0];
        }
        kind = ''; job = ''; for (const r of [...readyGroup.rows, ...needGroup.rows, ...tagGroup.rows, ...famGroup.rows]) r.input.checked = false; update(); }), 'filter-clear'));
    }
    function card(it, full = false, compact = null) {
      const a = el('article', undefined, full ? 'knowledge-card is-detail' : 'knowledge-card');
      a.dataset.kind = it.kind;
      const paths = sourcesFor(it);
      // One copy per detail: the prompt when there is one, then the codes and files an AI needs to find the source.
      const heldBack = (it, said) => [...new Set([itemText(it.summary), lang === 'vi' ? it.vi : itemLine(it), itemText(it.useWhen), itemText(it.extra)].flatMap(t => splitText(t).held))].filter(t => !it.open.includes(t) && !said.includes(t)).join('\n');
      let copyOffered = false;
      const copyForAI = say => {
        copyOffered = true;
        return leadIcon(button(t('Copy for AI'), async () => {
          const prompt = itemText(it.sample?.prompt) ?? it.promptText ?? (it.kind === 'technique' && !it.sourceOnly ? techniquePrompt(await promptOf(it.id)) : '');
          const said = prompt || itemLine(it);
          await copyText([said, heldBack(it, said), basketText([basketEntry(it, paths)])].filter(Boolean).join('\n\n'), t => { say.textContent = t; });
        }), 'copy');
      };
      // 1. the video, when there is one: a reference plays its local copy, a gallery prompt its preview (streamed,
      // never downloaded). Nothing loads until the card is opened: a reference shows its contact sheet (lazy image),
      // a prompt a quiet play tile; the click opens the shared lightbox, which fetches that one video.
      // a prompt plays from its original X post when it has one (pdoom rows only have that); the gallery mp4 is the fallback
      const embed = it.kind === 'prompt' ? xEmbedUrl(it.xPost) : null;
      const motion = kineticPreview(it);
      const src = it.sample ? sampleUrl(it,'video') : it.kind === 'ref' ? mediaUrl(it.id, 'video') : motion || embed || (it.kind === 'prompt' && it.preview ? previewUrl(it.preview) : null);
      if (src) {
        const box = el('button', undefined, 'knowledge-media'); box.type = 'button'; box.setAttribute('aria-label', t('Play video: {0}', itemTitle(it)));
        const poster = it.sample ? sampleUrl(it, 'poster') : it.kind === 'ref' ? mediaUrl(it.id, 'sheet')
          : motion ? '/production-house/token-poster?id=' + encodeURIComponent(it.id) : it.thumb ? promptThumbUrl(it.id) : null;
        previewImage(box, poster ? [poster] : [], { playable: true, onQuiet: compact ? () => compact(a) : null });
        if (motion) box.classList.add('knowledge-square');
        if (it.sample && it.sample.format.includes('9:16')) box.classList.add('knowledge-portrait');
        box.append(el('span', undefined, 'reference-play'));
        box.addEventListener('click', () => {
          const dialog = openVideoLightbox(document, { title: itemTitle(it), meta: it.sample ? itemText(it.sample.format) : motion ? 'Kinetic UI · ' + it.id : it.kind === 'ref' ? it.id : embed ? t('Original post on X · streaming') : t('Prompt Motion · preview (streaming)'), src, embed: embed || '',
          errorText: it.sample ? t('The sample film is not on this computer. You can still use the prompt and links on the card.') : motion ? t('The demo is not on this computer. Open the details to see the source code.') : it.kind === 'ref' ? t('Could not play the copy on this computer.') : t('Could not play the preview (no network, or the gallery changed its link).') });
          if (motion) bindMotionRange(dialog.querySelector('video'), it.kinetic);
        });
        a.append(box);
      } else if (it.demo) {
        // a studio-rendered demo (owner 2026-11-11 "Ảnh trên thẻ, video chạy khi rê chuột"): the poster on the card, the muted
        // video attached only while the pointer is over it; the detail plays it on a loop.
        const box = el(full ? 'div' : 'button', undefined, 'knowledge-media knowledge-still knowledge-demo');
        if (!full) { box.type = 'button'; box.setAttribute('aria-label', t('View details: {0}', itemTitle(it))); box.addEventListener('click', () => openDetail(it)); }
        previewImage(box, coverSources(it, data));
        const play = () => {
          if (box.querySelector('video')) return;
          const v = el('video', undefined, 'knowledge-poster knowledge-demo-video'); v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
          v.setAttribute('aria-hidden', 'true'); v.src = demoUrl(it.id, 'video'); v.addEventListener('error', () => v.remove(), { once: true }); box.append(v);
        };
        // 'still' = the technique makes one image (poster only); 'audio' = its sound is the point: the detail plays it with
        // sound and controls, the card stays muted
        if (it.demo === 'still') {} else if (full) { play(); if (it.demo === 'audio') { const v = box.querySelector('video'); v.muted = false; v.loop = false; v.autoplay = false; v.controls = true; v.removeAttribute('aria-hidden'); v.setAttribute('aria-label', t('Listen to the demo: {0}', itemTitle(it))); } }
        else { box.addEventListener('mouseenter', play); box.addEventListener('mouseleave', () => box.querySelector('video')?.remove()); }
        a.append(box);
      } else {
        const link = it.kind === 'link' && coverUrl(it.cover);
        const sources = link ? [link] : coverSources(it, data);
        if (sources.length) {
          const box = el(full ? 'div' : 'button', undefined, 'knowledge-media knowledge-still');
          if (!full) {
            box.type = 'button';
            box.setAttribute('aria-label', t('View details: {0}', itemTitle(it)));
            box.addEventListener('click', () => openDetail(it));
          }
          a.append(box);
          previewImage(box, sources, { item: it, frames: it.kind === 'practice' && lessonFrames.get(it.id) });
        }
      }
      // 2. what it is: title, then one quiet meta line (the group heading already names the store)
      const head = el('div', undefined, 'knowledge-head');
      // the title opens the whole card in place (every tag, the full text, paths and study card); the list stays put
      // the list shows only what a person scans (owner 2026-11-10: tối giản); ids, notes and paths are in the detail,
      // whose dialog heading is the title
      if (full) head.append(el('p', it.sample ? itemText(it.sample.format) : [kindName(it.kind), it.kind === 'art' && lang !== 'vi' ? '' : itemText(it.meta)].filter(Boolean).join(' · '), 'knowledge-meta'));
      else { const h4 = el('h4'), t = button(itemTitle(it), () => openDetail(it), 'knowledge-title'); t.setAttribute('aria-haspopup', 'dialog'); h4.append(t); head.append(h4); }
      const overview = full && it.sample ? el('div',undefined,'sample-overview') : a;
      if (overview !== a) {
        const intro = el('div',undefined,'sample-intro');
        const media = a.querySelector('.knowledge-media');
        if (media) intro.append(media);
        intro.append(overview);
        a.append(intro);
      }
      overview.append(head);
      // the list card is title + one tag (owner 2026-11-10: "bỏ luôn mô tả… chỉ để lại 1 tag chính kèm '+'"); the rest is in the detail
      if (full && motion) a.append(el('p', plainText(itemText(it.extra)), 'knowledge-summary'));
      if (full && lang !== 'vi') { const line = it.kind === 'look' ? '' : plainText(itemLine(it)); if (line) overview.append(el('p', line, 'knowledge-summary')); }
      if (full && lang === 'vi' && it.vi && it.vi !== it.summary) overview.append(el('p', plainText(it.vi), 'knowledge-summary'));
      // The short templates share one summary; their Vietnamese line says what each one is.
      if (full && lang === 'vi' && it.summary && it.kind !== 'look' && !(it.kind === 'editstyle' && it.vi)) overview.append(el('p', plainText(it.summary), 'knowledge-summary'));
      const when = full && plainText(itemText(it.useWhen));
      if (when) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', t('Use when:||lead') + ' '), when); overview.append(p); }
      if (full && (isStyle(it) || it.kind === 'technique' || it.kind === 'move' || it.styleSource)) {
        const actions = el('div',undefined,'knowledge-actions'), status = el('span','','muted');
        status.setAttribute('role','status');
        actions.append(leadIcon(button(t('Use as a template'), () => useItems([it]), 'button primary'), 'mix'));
        if (it.sample) {
          overview.append(actions);
          const section = (name, content, action) => {
            const block = el('section',undefined,'sample-section');
            const header = el('div',undefined,'sample-heading');
            header.append(el('h3',name));
            if (action) header.append(action);
            block.append(header,content);
            a.append(block);
          };
          const field = (dl,label,value) => dl.append(el('dt',label),el('dd',value));
          const copy = copyForAI(status);
          section(t('Sample prompt'),el('pre',itemText(it.sample.prompt),'knowledge-card-text'),copy);
          copy.after(status);
          const recipe = it.sample.ingredients ?? [];
          if (recipe.length) {
            const listing = el('dl');
            const restore = leadIcon(button(plural(recipe.length, 'Mix {0} card again', 'Mix {0} cards again'), () => {
              // Never replace a different mix or discard a draft silently.
              if ([...basket.keys()].some(k => !recipe.some(r => r.key === k))) {
                restore.after(status);
                status.textContent = t('The basket holds other cards. Copy your draft and clear the basket before you mix again.');
                return;
              }
              basket.clear();
              for (const {key,role} of recipe) {
                const source = inventory.get(key);
                const entry = basketEntry(source,sourcesFor(source));
                basket.set(key,{...entry,role});
              }
              detailDialog.close(); syncBasket(); openMixer();
            }), 'mix');
            for (const {role,key} of recipe) {
              const source = inventory.get(key);
              if (!source) restore.disabled = true;
              field(listing,dataText(role),source ? itemTitle(source) : t('Missing card {0}', key));
            }
            section(t('Original recipe'),listing,restore);
          }
          const guide = el('dl');
          for (const [label,text] of [[t('Keep'),it.sample.keep],[t('Can change'),it.sample.vary],[t('Check'),it.sample.test]]) {
            if (text) field(guide,label,itemText(text));
          }
          if (guide.childElementCount) section(t('When you rebuild it'),guide);
        } else if(it.promptText) {
          const d=el('details',undefined,'knowledge-fold');
          d.open=true;
          d.append(el('summary',t('Original prompt · {0}', it.sourceLabel)),el('pre',it.promptText,'knowledge-card-text'));
          actions.append(copyForAI(status),status);
          a.append(actions,d);
        } else { actions.append(copyForAI(status),status); a.append(actions); }
      }
      if (full && it.kind === 'technique' && !it.sourceOnly) {
        // the agent prompt, in English as EditAtlas wrote it (owner 2026-11-11: content stays English)
        const d = el('details', undefined, 'knowledge-fold'); d.open = true; d.append(el('summary', t('Prompt for AI (EditAtlas, in English)')));
        const pre = el('pre', t('Reading the prompt…'), 'knowledge-card-text'); d.append(pre); a.append(d);
        if (plainText(itemText(it.extra))) a.append(el('p', plainText(itemText(it.extra)), 'knowledge-meta'));
        promptOf(it.id).then(record => { pre.textContent = techniquePrompt(record) || t('Could not read the prompt. Reload the page to try again.');
        });
      }
      if (full && it.kind === 'practice' && plainText(it.extra)) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', t('Learned from') + ' '), plainText(itemText(it.extra))); a.append(p); }
      // 3. why it is here: needs (filled) then up to four tags (outlined), the rest folded into "+n"
      const chips = el('div', undefined, 'knowledge-chips');
      // chips stay one line (CSS cuts them with …); the title shows the full label on hover
      const chip = (text, cls) => { const c = el('span', text, cls); c.title = text; return c; };
      // a retro look leads the chips: use it only when the whole video takes that style (owner 2026-11-11)
      const labels = [...(it.sourceLabel ? [[it.sourceLabel, 'knowledge-need']] : []), ...(it.era === 'retro' ? [[t('Retro style'), 'knowledge-need']] : []), ...it.needs.map(n => [needName(n), 'knowledge-need']), ...(it.status ? [[dataText(it.status), it.status === lookStatus.approved ? 'knowledge-need' : 'knowledge-tag']] : []), ...it.tags.map(t => [tagLabel(t), 'knowledge-tag'])];
      const shown = full ? labels.length : 1;
      labels.slice(0, shown).forEach(([t, cls]) => chips.append(chip(t, cls)));
      if (labels.length > shown) { const more = el('span', `+${labels.length - shown}`, 'knowledge-tag'); more.title = labels.slice(shown).map(([t]) => t).join(' · '); chips.append(more); }
      if (full && it.autoTags) { const auto = el('span', t('auto'), 'knowledge-auto'); auto.title = t('Tags guessed from keywords, not reviewed'); chips.append(auto); }
      if (full && chips.children.length) {
        if (it.sample) {
          const tags = el('section',undefined,'sample-section');
          tags.append(el('h3',t('Subjects and techniques')),chips);
          a.append(tags);
        } else a.append(chips);
      }
      // 4. where to go. In the list: icon links (full page in PH, the source outside) and one icon that copies what the
      // AI needs (id + file paths), on the label row. In the detail: the same links as text, paths and the study card unfolded.
      const links = [];
      for (const o of it.open) { const to = itemLink(it, o); if (to) links.push(back && to.href.startsWith('#library=techniques&') ? { ...to, href: to.href + '&return=' + encodeURIComponent(back) } : to); }
      const icon = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
      const linkEl = to => {
        const link = el('a', to.label, 'knowledge-action'); link.href = to.href;
        if (!to.inApp) { link.dataset.arrow = 'external'; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.referrerPolicy = 'no-referrer'; }
        return link;
      };
      if (!full) {
        // List card: the labels and the action icons share one row (owner 2026-11-10: icons up beside the tags to save
        // space); every icon names itself in a tooltip; more than three actions keep the first and fold the rest into
        // "Thêm thao tác".
        const actions = [...links.map(to => ({ label: to.label, icon: to.inApp ? 'arrow-right' : 'external', to })),
          { label: t('Copy for AI'), icon: 'copy', copy: basketEntry(it, paths).text }];
        const { shown: iconActions, more: menuActions } = splitCardActions(actions);
        const bar = el('div', undefined, 'knowledge-icons');
        const entry = basketEntry(it, paths), pick = el('label', undefined, 'knowledge-pick'), box = el('input');
        box.type = 'checkbox'; box.dataset.basket = entry.key; box.checked = basket.has(entry.key); box.setAttribute('aria-label', t('Add to basket: {0}', itemTitle(it)));
        box.addEventListener('change', () => { if (box.checked) basket.set(entry.key, entry); else basket.delete(entry.key); syncBasket(); });
        pick.append(box); bar.append(tipped(pick, t('Add to basket')));
        iconActions.forEach(x => bar.append(cardAction(x, icon)));
        if (menuActions.length) bar.append(moreActions(menuActions, icon));
        const row = el('div', undefined, 'knowledge-row');
        if (chips.children.length) row.append(chips);
        row.append(bar); a.append(row);
        return a;
      }
      const foot = el('div', undefined, 'knowledge-foot');
      const actions = el('div', undefined, 'knowledge-actions'); links.forEach(to => actions.append(linkEl(to)));
      if (!copyOffered) { const say = el('span', '', 'muted'); say.setAttribute('role', 'status'); actions.append(copyForAI(say), say); }
      if (actions.children.length) foot.append(actions);
      // The source text stays word for word; one that names files is for the AI, so it starts folded.
      const card = String(it.card ?? '').split('\n').map(line => it.open.reduce((l, link) => l.endsWith(link) ? l.slice(0, -link.length).trimEnd() : l, line.trimEnd())).join('\n').trim();
      if (card && !it.sample && it.kind !== 'editstyle') {
        const d = el('details', undefined, 'knowledge-fold'), from = it.sourceLabel; d.open = !namesFile(card);
        d.append(el('summary', d.open ? (from ? t('Source notes from {0}', from) : t('Study card (in the studio’s words)')) : from ? t('Original text from {0}', from) : t('Original text (in the studio’s words)')), el('pre', from ? card : itemText(card), 'knowledge-card-text')); foot.append(d);
      }
      if (foot.children.length) { const dot = el('div', undefined, 'knowledge-divider'); dot.setAttribute('aria-hidden', 'true'); a.append(dot, foot); }
      return a;
    }
    let eaTechniques = null;
    const loadPrompts = () => {
      eaTechniques ??= fetcher(editatlasTechniquesEndpoint, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => new Map((Array.isArray(j?.techniques) ? j.techniques : []).filter(t => typeof t?.prompt === 'string').map(t => [t.slug, t]))).catch(() => new Map());
      return eaTechniques;
    };
    const techniquePrompt = t => t ? (t.parameters?.length ? `Fill in: ${t.parameters.join(', ')}\n\n` : '') + t.prompt : '';
    const promptOf = slug => loadPrompts().then(m => m.get(slug) ?? null);
    function openDetail(it) {
      if (!detailDialog) {
        detailDialog = el('dialog', undefined, 'ds-dialog knowledge-detail'); detailDialog.setAttribute('aria-labelledby', 'knowledge-detail-title');
        detailDialog.addEventListener('click', e => { if (e.target === detailDialog) detailDialog.close(); });
        document.body.append(detailDialog);
      }
      const title = el('h2', itemTitle(it)); title.id = 'knowledge-detail-title';
      const head = el('div', undefined, 'dialog-head'); head.append(title, closeButton(document, () => detailDialog.close()));
      detailDialog.replaceChildren(head, card(it, true));
      if (!detailDialog.open) detailDialog.showModal();
      detailDialog.scrollTop = 0;
    }
    search.addEventListener('input', update);
    if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
    if (!sidebar) root.append(filters);
    if (back) { const b = button(t('Back to your review'), () => onNavigate?.(back)); b.dataset.arrow = 'back'; root.append(b); }
    const missing = (data.missing ?? []).map(m => el('p', t('Could not load {0}, so this list does not include them.', m), 'muted'));
    const bar = el('div', undefined, 'technique-filters knowledge-bar'); bar.append(...(kindOrder.length > 1 ? [kinds] : []));
    bar.hidden = !bar.children.length;
    root.append(libraryHead(el, hint, tools), ...missing, bar, editor, proposed, results, basketBar); update(); syncBasket();
    // PH-UI-001. The filter chips wrap as counts, fonts or the sidebar change.
    barSize = new ResizeObserver(() => {
      if (bar.isConnected) root.style.setProperty('--anchor-top', bar.getBoundingClientRect().height + 'px');
    });
    barSize.observe(bar, {box:'border-box'});
  }
  return { show, dispose };
}
