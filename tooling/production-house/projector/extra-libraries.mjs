// Two small read-only libraries added by the 2026-11-10 regroup (docs/product/decisions.md "PH video libraries"):
// - Âm thanh: music beds (shared/video/music-beds.json). Licensed file beds play in place (served from
//   universal-assets/bg-music only when the bed lists that file); in-app beds show what to search in the app.
//   Also every SFX on this machine (universal-assets/sound-effect/index.json, MF-LIB-020) with filters; when that local
//   index is missing, the SFX with a source line (shared/video/sfx.json) grouped by on-screen event.
// - Phong cách · Hệ thống: the style registry (shared/video/style-registry.json), the looks `video:brief` picks from.
// Neither view edits a store; the AI reads the same data with `node tooling/video/find.mjs <words> --kind music`
// and `npm run video:brief`.
import { countText, libraryHead } from './library-groups.mjs';
import { createCheckGroup, groupTitle, pinBar, skeleton, leadIcon } from './ui-states.mjs';
import { SOUND_JOBS, soundJob } from './library-jobs.mjs';
import { bothWays, dataText, lang, locale, plural, t } from './i18n.mjs';
import { clock, createSoundPlayer, stopSound } from './sound-player.mjs';
export const musicBedsEndpoint = '/production-house/guides/music-beds.json';
export const styleRegistryEndpoint = '/production-house/guides/style-registry.json';
export const musicBedUrl = id => '/production-house/music-bed?' + new URLSearchParams({ id });
// SFX (owner 2026-11-10 "duyệt hết"): shared/video/sfx.json, generated from universal-assets/sound-effect/SOURCES.md by
// `node tooling/video/sfx-index.mjs`; only sounds with a source line, grouped by the on-screen event they suit.
export const sfxEndpoint = '/production-house/guides/sfx.json';
export const sfxUrl = id => '/production-house/sfx?' + new URLSearchParams({ id });
const sfxId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
export function validateSfx(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.sounds) || !Array.isArray(data.events) || data.sounds.length > 2000 || data.events.length > 100) throw Error('Invalid sfx index');
  for (const s of data.sounds) {
    if (!sfxId.test(s?.id ?? '') || !/^universal-assets\/sound-effect\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(wav|mp3)$/.test(s.file ?? '') || !str(s.source ?? '', 400) || !str(s.license ?? '', 400) || !strList(s.events)) throw Error('Invalid sound');
  }
  const ids = new Set(data.sounds.map(s => s.id));
  for (const e of data.events) {
    if (!idPattern.test(e?.id ?? '') || !str(e.title, 200) || !e.title || !str(e.place ?? '', 400) || !Array.isArray(e.sounds) || !e.sounds.every(id => ids.has(id))) throw Error('Invalid sfx event');
  }
  if (!strList(data.unsourced ?? [])) throw Error('Invalid unsourced list');
  return data;
}
// The whole local SFX library (owner 2026-11-10 via "PH - Resource": "nạp những cái tài nguyên mới … build được những cái
// filter liên quan"). One source: universal-assets/sound-effect/index.json, built by `npm run sfx:index` from the same
// SOURCES.md as sfx.json; git-ignored, so a machine without it falls back to sfx.json. sfx.json still owns the events.
export const sfxLibraryEndpoint = '/production-house/guides/sfx-library.json';
export const SFX_PAGE = 48;
const libraryPath = /^[A-Za-z0-9][A-Za-z0-9 ._()-]*(\/[A-Za-z0-9][A-Za-z0-9 ._()-]*)*\.(wav|mp3|ogg|flac|m4a|aac|webm)$/;
export function validateSfxLibrary(data) {
  if (!Array.isArray(data?.sounds) || data.sounds.length > 5000) throw Error('Invalid sfx library');
  for (const s of data.sounds) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/.test(s?.id ?? '') || typeof s.path !== 'string' || s.path.length > 200 || s.path.includes('..') || !libraryPath.test(s.path)
      || !str(s.title, 300) || !s.title || !str(s.category ?? '', 60) || !str(s.description ?? '', 2000) || !str(s.licence ?? '', 600)
      || !(typeof s.duration_s === 'number' && s.duration_s >= 0 && s.duration_s < 36000)) throw Error('Invalid library sound');
  }
  return data;
}
export function licenceGroup(licence) {
  const l = String(licence ?? '');
  if (/^NOT STATED/i.test(l)) return 'unknown';
  if (/^CC0/i.test(l)) return 'cc0';
  if (/mixkit/i.test(l)) return 'mixkit';
  if (/^tự làm/i.test(l)) return 'own';
  if (/tạo trên|tự tạo/i.test(l)) return 'account';
  return 'other';
}
const LICENCES = { unknown: t('Licence unknown'), cc0: 'CC0', mixkit: 'Mixkit', own: t('Made here'), account: t('Made with your account'), other: t('Other') };
// Links saved while the address held the licence's Vietnamese name.
const OLD_LICENCES = { 'Chưa rõ giấy phép': 'unknown', CC0: 'cc0', Mixkit: 'mixkit', 'Tự làm': 'own', 'Tạo trên tài khoản owner': 'account', 'Khác': 'other' };
export const DURATION_BUCKETS = [['short', t('Under 0.3 s'), 0, 0.3], ['tick', t('0.3 to 1 s'), 0.3, 1], ['mid', t('1 to 3 s'), 1, 3], ['long', t('3 s or longer'), 3, Infinity]];
export const durationBucket = seconds => DURATION_BUCKETS.find(([, , lo, hi]) => seconds >= lo && seconds < hi)?.[0] ?? 'long';
/** "main" for a file at the top of universal-assets/sound-effect, else its pack (cc0-packs/<pack>/…) or folder. */
export function sfxSource(path) {
  const parts = String(path ?? '').split('/');
  if (parts.length === 1) return 'main';
  return parts[0] === 'cc0-packs' && parts.length > 2 ? parts[1] : parts[0];
}
// Rail groups in this order; each is a URL key too (`#library=sound&category=whoosh,ui&duration=short`). No Nguồn group:
// the main chips are jobs, not sources (owner 2026-11-11 "Bỏ lọc Nguồn khỏi rail"); the source shows on hover only.
export const SFX_FILTERS = [['category', t('Kind')], ['event', t('Movement')], ['duration', t('Length')], ['licence', t('Licence')]];
// Names for the index.json categories (the data keeps its own ids; tooling/sfx owns them).
export const SFX_CATEGORY_LABELS = { whoosh: t('Whoosh, transition'), impact: t('Impact'), hit: t('Hit, knock'), boom: 'Boom', riser: t('Riser, build-up'), ui: 'UI', click: 'Click', typing: t('Keyboard'), glitch: t('Glitch, noise'), scifi: t('Sci-fi, machines'), chime: 'Chime', bell: t('Bell'), magic: t('Magic, sparkle'), pop: 'Pop', ambience: t('Ambience'), paper: t('Paper, page turn'), foley: t('Everyday sounds'), cartoon: t('Cartoon'), voice: t('Voices, people'), music: t('Short music'), nature: t('Nature'), default: t('Not sorted||sound'), 'khác': t('Other') };
export const sfxCategoryLabel = id => SFX_CATEGORY_LABELS[id] ?? id;
const eventsByPath = sfx => new Map((sfx?.sounds ?? []).map(s => [s.file.replace(/^universal-assets\/sound-effect\//, ''), s.events ?? []]));
/** How many sounds each job holds, for the page's chips and for What’s inside. Without the local index only the sourced effects count. */
export function soundJobCounts({ beds, library, sfx }) {
  const events = eventsByPath(sfx), counts = new Map([['music', beds?.beds?.length ?? 0]]);
  const jobs = library?.sounds?.length ? library.sounds.map(s => soundJob(s, events.get(s.path))) : (sfx?.sounds ?? []).map(s => soundJob({}, s.events));
  for (const job of jobs) counts.set(job, (counts.get(job) ?? 0) + 1);
  return counts;
}
/** One row per library sound with its filter values; events come from sfx.json, joined by file path. */
export function sfxRows(library, sfx) {
  const eventsOf = eventsByPath(sfx);
  const eventTitle = id => sfx?.events?.find(e => e.id === id)?.title ?? id;
  const rows = library.sounds.map(s => {
    const events = eventsOf.get(s.path) ?? [];
    const facets = { event: events.length ? events : ['none'], category: [s.category || 'khác'], duration: [durationBucket(s.duration_s)], licence: [licenceGroup(s.licence)], source: [sfxSource(s.path)] };
    return { sound: s, job: soundJob(s, events), facets, events: events.map(eventTitle), text: [s.title, s.description, s.vi, s.avoid, s.category, s.licence, facets.source[0], ...events.map(eventTitle).flatMap(bothWays)] };
  });
  // Sounds an event names first (they were picked for a job), then the main store, then the packs, and sounds whose licence
  // is not stated last (MF-LIB-026); index order inside.
  const rank = r => (r.facets.licence[0] === 'unknown' ? 3 : r.facets.event[0] !== 'none' ? 0 : r.facets.source[0] === 'main' ? 1 : 2);
  return rows.map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([r]) => r);
}
/** Rows matching the query and every rail group except `skip` (so a group can count what each of its rows would leave).
 *  `filters[key]` is a list or Set of ticked values; ticks in one group match any of them, groups combine. */
export function filterSfx(rows, { query = '', filters = {}, skip = null, job = '' } = {}) {
  const sets = SFX_FILTERS.map(([key]) => [key, new Set(key === skip ? [] : filters[key] ?? [])]).filter(([, set]) => set.size);
  const found = rows.filter(r => (!job || r.job === job) && sets.every(([key, set]) => r.facets[key].some(v => set.has(v))) && matches(query, r.text));
  return query.trim() ? rankByWords(found, query) : found;
}
/** Search order: the whole phrase as words first, then every word as a whole word, then substring hits ("go cua" puts
 *  "gõ cửa" above "gợi ý của"). Stable, so the list order holds within a rank. */
function rankByWords(rows, query) {
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const q = normalize(query).trim().split(/\s+/).map(esc);
  const phrase = new RegExp(`(^|[^a-z0-9])${q.join('\\s+')}($|[^a-z0-9])`), each = q.map(t => new RegExp(`(^|[^a-z0-9])${t}($|[^a-z0-9])`));
  const rank = r => { const hay = normalize(r.text.join(' ')); return phrase.test(hay) ? 2 : each.every(re => re.test(hay)) ? 1 : 0; };
  return rows.map((r, i) => [rank(r), i, r]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[2]);
}
const idPattern = /^[a-z0-9][a-z0-9-]{1,60}$/;
const str = (s, max = 2000) => typeof s === 'string' && s.length <= max;
const strList = a => a === undefined || (Array.isArray(a) && a.length <= 60 && a.every(x => str(x, 400)));

export function validateMusicBeds(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.beds) || data.beds.length > 500) throw Error('Invalid music beds');
  for (const b of data.beds) {
    if (!idPattern.test(b?.id ?? '') || !str(b.title, 200) || !b.title || !['in-app', 'file'].includes(b.use)) throw Error('Invalid music bed');
    if (!str(b.mood ?? '') || !str(b.search ?? '', 200) || !str(b.note ?? '') || !strList(b.fits) || !strList(b.avoid) || !strList(b.tags)) throw Error(`Invalid text on ${b.id}`);
    if (b.use === 'file' && !/^universal-assets\/bg-music\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.mp3$/.test(b.file ?? '')) throw Error(`Invalid file on ${b.id}`);
  }
  return data;
}
export function validateStyleRegistry(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.styles) || data.styles.length > 200) throw Error('Invalid style registry');
  for (const s of data.styles) {
    if (!str(s?.ref, 120) || !s.ref || !str(s.title, 200) || !s.title || !str(s.family ?? '', 80) || !str(s.variant ?? '', 80) || !str(s.status ?? '', 40) || !str(s.manifest ?? '', 300)) throw Error('Invalid style');
  }
  return data;
}
const statusLabel = { approved: t('Approved'), candidate: t('Testing'), draft: t('Draft') };
const normalize = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const matches = (query, texts) => { const tokens = normalize(query).trim().split(/\s+/).filter(Boolean); const hay = normalize(texts.join(' ')); return tokens.every(t => hay.includes(t)); };

const bedText = b => [b.search, b.note, ...[b.title, b.mood, ...(b.fits ?? []), ...(b.tags ?? [])].filter(Boolean).flatMap(bothWays)];
const soundText = s => [s.id, s.source, s.license];
const eventsOf = (s, sfx) => sfx.events.filter(e => s.events.includes(e.id));
const soundMatches = (s, sfx, query) => matches(query, [...soundText(s), ...eventsOf(s, sfx).flatMap(e => bothWays(e.title))]) || eventsOf(s, sfx).some(e => matches(query, [e.title, e.place].filter(Boolean).flatMap(bothWays)));
/** How many beds and effects the sound page lists for the same words. */
export function searchSounds({ beds, library, sfx }, query) {
  const effects = library?.sounds?.length ? filterSfx(sfxRows(library, sfx), { query }).length : (sfx?.sounds ?? []).filter(s => soundMatches(s, sfx, query)).length;
  return (beds?.beds ?? []).filter(b => matches(query, bedText(b))).length + effects;
}

/** "air-woosh-mixkit-1489" is a file name; people read "Air woosh". The full name stays in the search and on hover. */
export function soundName(title) {
  const words = String(title).replace(/[-_](?:mixkit|reelsfx|pixabay|freesound)(?:[-_]\d+)?$/i, '').replace(/[-_]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : String(title);
}
/** The index keeps one English text for search: a licence warning, the description, then its tags and its file. Only the middle is for people. */
export function soundNote(sound) {
  if (lang === 'vi') return sound.vi ?? '';
  const text = (sound.description ?? '').replace(/^\[[^\]]*\]\s*/, '').split(' · ')[0], tags = (sound.tags ?? []).join(' ');
  return tags && text.endsWith(tags) ? text.slice(0, -tags.length).trim() : text;
}

/** A few sounds to try before opening the page: one licensed song, then effects that differ from each other. */
export function soundSamples(beds, library) {
  const sounds = library?.sounds ?? [], bed = beds?.beds?.find(b => b.use === 'file');
  const one = (id, category) => sounds.find(s => s.id === id) ?? sounds.find(s => s.category === category && licenceGroup(s.licence) !== 'unknown');
  const effects = [one('mf-air-woosh-mixkit-1489', 'whoosh'), one('mf-bell-ding-reelsfx', 'bell'), one('mf-riser-tonal-reelsfx', 'riser')].filter(Boolean);
  return [...(bed ? [{ title: dataText(bed.title), src: musicBedUrl(bed.id), seconds: null }] : []), ...effects.map(s => ({ title: soundName(s.title), src: sfxUrl(s.id), seconds: s.duration_s ?? null }))];
}

function makeView({ root, sidebar = null, headerControls, document, fetcher, endpoint, validate, extra = null, loadingText, errorText, placeholder, setup = null, render }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, unpin = null;
  function dispose() {
    generation++;
    unpin?.(); stopSound();
    if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; }
    if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; }
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    root.replaceChildren(skeleton(document, { label: loadingText })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(endpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const data = validate(await res.json());
      // Extra stores load side by side; one that fails becomes null and the page says so in place.
      for (const x of extra ? [extra].flat() : []) {
        try { const r = await fetcher(x.endpoint, { cache: 'no-store' }); if (!r.ok) throw Error('Unavailable'); data[x.key] = x.validate(await r.json()); }
        catch { data[x.key] = null; }
      }
      if (request !== generation) return;
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (sidebar) sidebar.hidden = false;
      const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = placeholder; search.setAttribute('aria-label', placeholder);
      const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
      if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
      const results = el('div', undefined, 'knowledge-results');
      const hint = el('p');
      // `setup` builds what lives through every keystroke (the rail, the store chips) once per show; render only refreshes it.
      const ctx = setup ? setup({ data, params, el, button, sidebar, update: () => update() }) : {};
      root.append(libraryHead(el, hint), ...(ctx.before ?? []), results);
      unpin = ctx.bar ? pinBar(ctx.bar, ctx.stores) : null;
      const update = () => {
        const shown = render({ data, query: search.value, results, el, hint, update, ctx });
        count.textContent = countText(shown.found, shown.total);
      };
      search.addEventListener('input', update); update();
    } catch {
      if (request !== generation) return;
      root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', errorText, 'empty'), leadIcon(button(t('Try again'), () => show(params)), 'refresh'));
    }
  }
  return { show, dispose };
}

export function createSoundLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, studio = false }) {
  const win = document.defaultView;
  return makeView({ root, sidebar, headerControls, document, fetcher, endpoint: musicBedsEndpoint, validate: validateMusicBeds,
    extra: [{ key: 'sfx', endpoint: sfxEndpoint, validate: validateSfx }, { key: 'library', endpoint: sfxLibraryEndpoint, validate: validateSfxLibrary }],
    loadingText: t('Loading sounds…'), errorText: t('The sound library could not be read (shared/video/music-beds.json).'),
    placeholder: t('Search: sad, piano, whoosh, click…'),
    // The rail (same checkbox groups as Tham khảo / Kỹ thuật) and the store chips, built once; state comes from the hash.
    setup({ data, params, el, button, sidebar, update }) {
      const rows = data.library ? sfxRows(data.library, data.sfx) : [];
      const list = key => (params.get(key) ?? '').split(',').filter(Boolean);
      const filters = Object.fromEntries(SFX_FILTERS.map(([key]) => [key, new Set(list(key).map(v => (key === 'licence' && OLD_LICENCES[v]) || v))]));
      const eventTitles = new Map((data.sfx?.events ?? []).map(e => [e.id, e.title]));
      const valueTitle = (k, v) => k === 'event' ? (v === 'none' ? t('No movement set') : dataText(eventTitles.get(v)) ?? v)
        : k === 'duration' ? DURATION_BUCKETS.find(d => d[0] === v)?.[1] ?? v : k === 'category' ? sfxCategoryLabel(v) : LICENCES[v] ?? v;
      const counts = k => { const c = new Map(); for (const r of rows) for (const v of r.facets[k]) c.set(v, (c.get(v) ?? 0) + 1); return c; };
      const groups = SFX_FILTERS.map(([k, legend]) => {
        const c = counts(k);
        const values = k === 'duration' ? DURATION_BUCKETS.map(d => d[0]).filter(v => c.has(v))
          : k === 'event' ? [...(data.sfx?.events ?? []).map(e => e.id), 'none'].filter(v => c.has(v))
            : [...c.keys()].sort((x, y) => c.get(y) - c.get(x) || x.localeCompare(y));
        for (const v of [...filters[k]]) if (!values.includes(v)) filters[k].delete(v); // a stale link value is dropped
        const g = createCheckGroup(document, { legend, entries: values.map(v => [v, valueTitle(k, v)]), selected: filters[k], onChange: update });
        g.key = k; g.all = false;
        g.more = button('', () => { g.all = !g.all; update(); }, 'knowledge-filter-more'); g.fs.append(g.more);
        return g;
      });
      const rail = el('section', undefined, sidebar ? 'rail-group-section knowledge-filters sound-filters' : 'knowledge-filters sound-filters');
      rail.append(...groups.map(g => g.fs));
      if (sidebar) sidebar.replaceChildren(rail);
      // Main chips by what the sound does, not by source (owner 2026-11-11, projector/library-jobs.mjs SOUND_JOBS):
      // Tất cả · Mở đầu & gây chú ý · Chuyển cảnh · Click & UI · Không khí · Nhạc nền theo cảm xúc · Giọng & tiếng động.
      // An old `store=beds` link opens the music job.
      const stores = el('div', undefined, 'knowledge-kinds ds-chip-group'); stores.setAttribute('role', 'group'); stores.setAttribute('aria-label', t('What the sound does'));
      const jobIds = SOUND_JOBS.map(j => j.id), asked = params.get('job') ?? (params.get('store') === 'beds' ? 'music' : '');
      const state = { rows, filters, groups, valueTitle, job: jobIds.includes(asked) ? asked : '', limit: SFX_PAGE, key: '', stores };
      const jobCounts = soundJobCounts({ beds: data, library: data.library, sfx: data.sfx });
      for (const [k, name, n] of [['', t('All'), data.beds.length + (rows.length || data.sfx?.sounds.length || 0)], ...SOUND_JOBS.map(j => [j.id, dataText(j.label), jobCounts.get(j.id) ?? 0]).filter(([, , n]) => n)]) {
        const b = button('', () => { state.job = k; update(); }); b.dataset.kind = k;
        b.append(el('span', name,'ds-chip__label'), el('span', n.toLocaleString(locale), 'ds-chip__count')); b.setAttribute('aria-label', name + ', ' + plural(n, '{0} item', '{0} items'));
        b.className='ds-chip'; stores.append(b);
      }
      const bar = el('div', undefined, 'technique-filters knowledge-bar'); bar.append(stores); // pinned like the other pages
      bar.hidden = !data.beds.length && !rows.length && !data.sfx?.sounds?.length;
      state.bar = bar; state.before = sidebar ? [bar] : [bar, rail];
      return state;
    },
    render({ data, query, results, el, hint, update, ctx }) {
      hint.textContent = t('Licensed music and effects play here. Add copyrighted songs in the app when you post, at 10 to 20% volume.');
      const player = (src, label, missing, seconds = null) => createSoundPlayer(document, { src, label, missing, seconds });
      const group = (label, cards, note) => {
        const section = el('section', undefined, 'knowledge-group'); section.append(groupTitle(document, label, cards.length));
        if (note) { const p = el('p', note, 'muted sound-group-note'); p.title = note; section.append(p); }
        const list = el('div', undefined, 'knowledge-list'); list.append(...cards); section.append(list); results.append(section);
      };
      const state = ctx, ticked = SFX_FILTERS.some(([k]) => state.filters[k].size);
      // Music beds carry none of the SFX tags: they show under Tất cả / Nhạc nền while no rail box is ticked.
      const bedsOn = (!state.job || state.job === 'music') && !ticked;
      const found = bedsOn ? data.beds.filter(b => matches(query, bedText(b))) : [];
      results.replaceChildren();
      for (const [use, label] of [['file', t('Licensed music')], ['in-app', t('Songs to add in the app when you post')]]) {
        const beds = found.filter(b => b.use === use); if (!beds.length) continue;
        group(label, beds.map(b => {
          const a = el('article', undefined, 'knowledge-card sound-card');
          const head = el('div', undefined, 'knowledge-head'); head.append(el('h4', dataText(b.title)), el('p', dataText(b.mood ?? ''), 'knowledge-meta')); a.append(head);
          if (b.use === 'file') a.append(player(musicBedUrl(b.id), dataText(b.title), t('This computer does not have the music file (universal-assets/bg-music).')));
          else if (b.search) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', t('Search in the app:') + ' '), b.search); a.append(p); }
          const advice = [[t('Best for:'), b.fits], [t('Avoid:'), b.avoid]].filter(([, list]) => list?.length);
          if (advice.length) {
            const more = el('details', undefined, 'sound-advice'); more.append(el('summary', t('When to use')));
            for (const [name, list] of advice) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', name + ' '), list.map(dataText).join(' · ')); more.append(p); }
            a.append(more);
          }
          return a;
        }));
      }
      const sfx = data.sfx;
      const soundMissing = t('This computer does not have the file (universal-assets/sound-effect).');
      let sfxFound = 0, sfxTotal = 0;
      const rows = state.rows;
      // Rail counts: each row says what it would leave with the search, the store and the other groups (beds have no tags).
      for (const g of state.groups) {
        const left = filterSfx(rows, { query, filters: state.filters, skip: g.key, job: state.job });
        const n = new Map(); for (const r of left) for (const v of r.facets[g.key]) n.set(v, (n.get(v) ?? 0) + 1);
        let shown = 0, hidden = 0;
        for (const r of g.rows) {
          const c = n.get(r.id) ?? 0; r.n.textContent = String(c); r.input.disabled = !c && !r.input.checked; r.row.classList?.toggle('is-empty', !c);
          const show = r.input.checked || (c > 0 && (g.all || shown < 12));
          if (show && !r.input.checked) shown++; else if (!show && c > 0) hidden++;
          r.row.hidden = !show;
        }
        g.more.textContent = g.all ? t('Show less') : t('Show {0} more', hidden); g.more.hidden = !g.all && !hidden; g.more.setAttribute('aria-expanded', String(g.all));
        g.clear.hidden = !state.filters[g.key].size;
      }
      for (const b of state.stores.children) b.setAttribute('aria-pressed', String(b.dataset.kind === state.job));
      // The hash keeps the job, the ticks and the search, so a link or a reload opens the same list.
      const next = new URLSearchParams({ library: 'sound' }); if (state.job) next.set('job', state.job);
      for (const [k] of SFX_FILTERS) if (state.filters[k].size) next.set(k, [...state.filters[k]].join(','));
      if (query.trim()) next.set('q', query.trim());
      if (win?.location?.hash?.startsWith('#library=sound')) win.history?.replaceState?.(null, '', '#' + next.toString());
      if (rows.length) {
        sfxTotal = rows.length;
        const key = JSON.stringify([query, state.job, SFX_FILTERS.map(([k]) => [...state.filters[k]])]); if (key !== state.key) { state.key = key; state.limit = SFX_PAGE; }
        const shown = filterSfx(rows, { query, filters: state.filters, job: state.job }); sfxFound = shown.length;
        const section = el('section', undefined, 'knowledge-group sfx-library');
        section.append(groupTitle(document, t('Sound effects'), shown.length.toLocaleString(locale)));
        const list = el('div', undefined, 'knowledge-list');
        // Card: title, one quiet meta line, then one main tag (its on-screen event, else its kind) and "+n", as on the other pages.
        list.append(...shown.slice(0, state.limit).map(r => {
          const s = r.sound, a = el('article', undefined, 'knowledge-card sound-card');
          const head = el('div', undefined, 'knowledge-head');
          // Licence and source live in the hover detail and the rail, not on the card (owner 11/11 "phần nguồn này không cần để ra ngoài").
          const name = el('h4', soundName(s.title)); name.title = [LICENCES[r.facets.licence[0]], r.facets.source[0] === 'main' ? '' : r.facets.source[0], s.licence, s.path].filter(Boolean).join('\n');
          head.append(name); a.append(head, player(sfxUrl(s.id), soundName(s.title), soundMissing, s.duration_s));
          const says = soundNote(s);
          if (says) { const note = el('p', says, 'knowledge-note'); note.title = s.avoid && lang === 'vi' ? `${says}\n${t('Avoid:')} ${s.avoid}` : says; a.append(note); }
          const labels = [...r.events.map(x => dataText(x)), sfxCategoryLabel(s.category || 'khác')];
          const kind = el('p', labels[0], 'knowledge-meta sound-kind'); kind.title = labels.join(' · '); a.append(kind);
          return a;
        }));
        section.append(list);
        if (shown.length > state.limit) {
          const more = el('button', t('Show {0} more ({1} left)', Math.min(SFX_PAGE, shown.length - state.limit), (shown.length - state.limit).toLocaleString(locale)), 'button sfx-more'); more.type = 'button';
          more.addEventListener('click', () => { state.limit += SFX_PAGE; update(); }); section.append(more);
        }
        if (shown.length) results.append(section);
        if (sfx?.unsourced?.length && !query.trim() && !ticked) results.append(el('p', t('Hidden: {0} effects with no known source (listed in universal-assets/sound-effect/SOURCES.md).', sfx.unsourced.length), 'muted'));
      } else if (sfx) {
        // No local index: the SFX with a source line, one group per on-screen event (SOURCES.md "Chọn âm theo chuyển động").
        const sounds = sfx.sounds; sfxTotal = sounds.length;
        const eventTitle = id => sfx.events.find(e => e.id === id)?.title ?? '';
        const inJob = s => !state.job || soundJob({}, s.events) === state.job;
        const hit = s => inJob(s) && matches(query, [s.id, s.source, s.license, ...s.events.map(eventTitle)]);
        const soundCard = s => {
          const a = el('article', undefined, 'knowledge-card sound-card');
          const head = el('div', undefined, 'knowledge-head'), meta = el('p', s.license, 'knowledge-meta'); meta.title = `${s.source}\n${s.license}`;
          head.append(el('h4', s.id), meta); a.append(head, player(sfxUrl(s.id), s.id, soundMissing));
          return a;
        };
        for (const e of sfx.events) {
          const list = e.sounds.map(id => sounds.find(s => s.id === id)).filter(s => s && inJob(s) && (hit(s) || matches(query, [e.title, e.place].filter(Boolean).flatMap(bothWays))));
          if (list.length) group(dataText(e.title), list.map(soundCard), dataText(e.place));
        }
        const rest = sounds.filter(s => !s.events.length && hit(s));
        if (rest.length) group(t('Effects with no movement set'), rest.map(soundCard), t('They have a source and a licence, but SOURCES.md does not say when to use them.'));
        sfxFound = sounds.filter(s => hit(s) || inJob(s) && s.events.some(id => { const e = sfx.events.find(x => x.id === id); return e && matches(query, [e.title, e.place].filter(Boolean).flatMap(bothWays)); })).length;
        if(sounds.length) results.append(el('p', studio ? t('Showing {0} effects with a source. For the whole library with filters, run npm run sfx:index and reload.', sounds.length) : t('Showing {0} effects with a source.', sounds.length), 'muted'));
      } else results.append(el('p', t('The effects list could not be read (shared/video/sfx.json).'), 'muted'));
      if (!data.beds.length && !sfxTotal && !rows.length && !sfx?.sounds?.length) {
        results.append(el('p',t('No music or sound effects here yet.'),'empty'));
      } else if (!found.length && !sfxFound) results.append(el('p', ticked ? t('No sound matches these filters. Clear one on the left.') : t('No sound matches. Try a shorter word.'), 'empty'));
      return { found: found.length + sfxFound, total: data.beds.length + (sfxTotal || rows.length || sfx?.sounds.length || 0) };
    } });
}

export function createStyleRegistryLibrary({ root, headerControls = null, document, fetcher = fetch }) {
  return makeView({ root, headerControls, document, fetcher, endpoint: styleRegistryEndpoint, validate: validateStyleRegistry,
    loadingText: t('Loading system styles…'), errorText: t('The system styles could not be read (shared/video/style-registry.json).'),
    placeholder: t('Search styles: editorial, UI, cinematic…'),
    render({ data, query, results, el, hint }) {
      hint.textContent = t('Looks that video:brief can pick for a new video. The label says if a style is approved or still being tested.');
      const found = data.styles.filter(s => matches(query, [s.title, s.family, s.variant, s.ref]));
      results.replaceChildren();
      const list = el('div', undefined, 'knowledge-list');
      for (const s of found) {
        const a = el('article', undefined, 'knowledge-card');
        const head = el('div', undefined, 'knowledge-head'); head.append(el('h4', s.title), el('p', s.ref, 'knowledge-meta')); a.append(head);
        const chips = el('div', undefined, 'knowledge-chips');
        chips.append(el('span', statusLabel[s.status] ?? s.status, s.status === 'approved' ? 'knowledge-need' : 'knowledge-tag'));
        if (s.family) chips.append(el('span', s.family, 'knowledge-tag'));
        a.append(chips);
        if (s.manifest) { const d = el('details', undefined, 'knowledge-fold'); const ul = el('ul'), li = el('li'); li.append(el('code', s.manifest)); ul.append(li); d.append(el('summary', t('Path for AI')), ul); a.append(d); }
        list.append(a);
      }
      results.append(list);
      if (!found.length) results.append(el('p', t('No style matches. Try a shorter word.'), 'empty'));
      return { found: found.length, total: data.styles.length };
    } });
}
