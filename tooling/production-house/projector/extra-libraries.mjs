// Two small read-only libraries added by the 2026-11-10 regroup (docs/product/decisions.md "PH video libraries"):
// - Âm thanh: music beds (shared/video/music-beds.json). Licensed file beds play in place (served from
//   universal-assets/bg-music only when the bed lists that file); in-app beds show what to search in the app.
//   Also every SFX on this machine (universal-assets/sound-effect/index.json, MF-LIB-020) with filters; when that local
//   index is missing, the SFX with a source line (shared/video/sfx.json) grouped by on-screen event.
// - Phong cách · Hệ thống: the style registry (shared/video/style-registry.json), the looks `video:brief` picks from.
// Neither view edits a store; the AI reads the same data with `node tooling/video/find.mjs <words> --kind music`
// and `npm run video:brief`.
import { createCheckGroup, skeleton } from './ui-states.mjs';
import { SOUND_JOBS, soundJob } from './library-jobs.mjs';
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
  if (/^NOT STATED/i.test(l)) return 'Chưa rõ giấy phép';
  if (/^CC0/i.test(l)) return 'CC0';
  if (/mixkit/i.test(l)) return 'Mixkit';
  if (/^tự làm/i.test(l)) return 'Tự làm';
  if (/tạo trên|tự tạo/i.test(l)) return 'Tạo trên tài khoản owner';
  return 'Khác';
}
export const DURATION_BUCKETS = [['short', 'Dưới 0,3 s', 0, 0.3], ['tick', '0,3-1 s', 0.3, 1], ['mid', '1-3 s', 1, 3], ['long', 'Từ 3 s', 3, Infinity]];
export const durationBucket = seconds => DURATION_BUCKETS.find(([, , lo, hi]) => seconds >= lo && seconds < hi)?.[0] ?? 'long';
/** "Kho chính" for a file at the top of universal-assets/sound-effect, else its pack (cc0-packs/<pack>/…) or folder. */
export function sfxSource(path) {
  const parts = String(path ?? '').split('/');
  if (parts.length === 1) return 'Kho chính';
  return parts[0] === 'cc0-packs' && parts.length > 2 ? parts[1] : parts[0];
}
// Rail groups in this order; each is a URL key too (`#library=sound&category=whoosh,ui&duration=short`). No Nguồn group:
// the main chips are jobs, not sources (owner 2026-11-11 "Bỏ lọc Nguồn khỏi rail"); the source shows on hover only.
export const SFX_FILTERS = [['category', 'Loại'], ['event', 'Chuyển động'], ['duration', 'Độ dài'], ['licence', 'Giấy phép']];
// Vietnamese names for the index.json categories (the data keeps its own ids; tooling/sfx owns them).
export const SFX_CATEGORY_LABELS = { whoosh: 'Whoosh, chuyển cảnh', impact: 'Va chạm', hit: 'Đánh, gõ', boom: 'Boom', riser: 'Riser, dồn lên', ui: 'UI', click: 'Click', typing: 'Gõ phím', glitch: 'Glitch, nhiễu', scifi: 'Sci-fi, máy móc', chime: 'Chime', bell: 'Chuông', magic: 'Phép màu, lấp lánh', pop: 'Pop', ambience: 'Không khí', paper: 'Giấy, lật trang', foley: 'Tiếng đời thường', cartoon: 'Hoạt hình', voice: 'Giọng, tiếng người', music: 'Nhạc ngắn', nature: 'Thiên nhiên', default: 'Chưa phân loại', 'khác': 'Khác' };
export const sfxCategoryLabel = id => SFX_CATEGORY_LABELS[id] ?? id;
/** One row per library sound with its filter values; events come from sfx.json, joined by file path. */
export function sfxRows(library, sfx) {
  const eventsByPath = new Map((sfx?.sounds ?? []).map(s => [s.file.replace(/^universal-assets\/sound-effect\//, ''), s.events ?? []]));
  const eventTitle = id => sfx?.events?.find(e => e.id === id)?.title ?? id;
  const rows = library.sounds.map(s => {
    const events = eventsByPath.get(s.path) ?? [];
    const facets = { event: events.length ? events : ['none'], category: [s.category || 'khác'], duration: [durationBucket(s.duration_s)], licence: [licenceGroup(s.licence)], source: [sfxSource(s.path)] };
    return { sound: s, job: soundJob(s, events), facets, events: events.map(eventTitle), text: [s.title, s.description, s.vi, s.avoid, s.category, s.licence, facets.source[0], ...events.map(eventTitle)] };
  });
  // Sounds an event names first (they were picked for a job), then the main store, then the packs, and sounds whose licence
  // is not stated last (MF-LIB-026); index order inside.
  const rank = r => (r.facets.licence[0] === 'Chưa rõ giấy phép' ? 3 : r.facets.event[0] !== 'none' ? 0 : r.facets.source[0] === 'Kho chính' ? 1 : 2);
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
const statusLabel = { approved: 'Đã duyệt', candidate: 'Đang thử', draft: 'Bản nháp' };
const normalize = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const matches = (query, texts) => { const tokens = normalize(query).trim().split(/\s+/).filter(Boolean); const hay = normalize(texts.join(' ')); return tokens.every(t => hay.includes(t)); };

const bedText = b => [b.title, b.mood, b.search, b.note, ...(b.fits ?? []), ...(b.tags ?? [])];
const soundText = s => [s.id, s.source, s.license];
const eventsOf = (s, sfx) => sfx.events.filter(e => s.events.includes(e.id));
const soundMatches = (s, sfx, query) => matches(query, [...soundText(s), ...eventsOf(s, sfx).map(e => e.title)]) || eventsOf(s, sfx).some(e => matches(query, [e.title, e.place]));
/** How many beds and effects the sound page lists for the same words. */
export function searchSounds({ beds, library, sfx }, query) {
  const effects = library?.sounds?.length ? filterSfx(sfxRows(library, sfx), { query }).length : (sfx?.sounds ?? []).filter(s => soundMatches(s, sfx, query)).length;
  return (beds?.beds ?? []).filter(b => matches(query, bedText(b))).length + effects;
}

function makeView({ root, sidebar = null, headerControls, document, fetcher, endpoint, validate, extra = null, loadingText, errorText, placeholder, setup = null, render }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0;
  function dispose() {
    generation++;
    root.querySelectorAll?.('audio').forEach(a => a.pause?.());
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
      const head = el('section', undefined, 'ph-card is-empty library-head'), h = el('header', undefined, 'ph-card-head'), text = el('div'), title = el('h2'), badge = el('span', '', 'ph-badge'), hint = el('p', '', 'ph-card-hint');
      text.append(title, hint); h.append(text); head.dataset.body = 'flat'; head.append(h);
      // `setup` builds what lives through every keystroke (the rail, the store chips) once per show; render only refreshes it.
      const ctx = setup ? setup({ data, params, el, button, sidebar, update: () => update() }) : {};
      root.append(head, ...(ctx.before ?? []), results);
      const update = () => {
        const shown = render({ data, query: search.value, results, el, title, hint, update, ctx });
        title.append(badge); badge.textContent = String(shown.found); count.textContent = `${shown.found} / ${shown.total} mục`;
      };
      search.addEventListener('input', update); update();
    } catch {
      if (request !== generation) return;
      root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', errorText, 'empty'), button('Thử tải lại', () => show(params)));
    }
  }
  return { show, dispose };
}

export function createSoundLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, studio = false }) {
  const win = document.defaultView;
  return makeView({ root, sidebar, headerControls, document, fetcher, endpoint: musicBedsEndpoint, validate: validateMusicBeds,
    extra: [{ key: 'sfx', endpoint: sfxEndpoint, validate: validateSfx }, { key: 'library', endpoint: sfxLibraryEndpoint, validate: validateSfxLibrary }],
    loadingText: 'Đang đọc thư viện âm thanh…', errorText: 'Chưa tải được thư viện âm thanh hợp lệ (shared/video/music-beds.json). Nội dung cũ không được hiển thị.',
    placeholder: 'Tìm: buồn, piano, whoosh, click, riser…',
    // The rail (same checkbox groups as Tham khảo / Kỹ thuật) and the store chips, built once; state comes from the hash.
    setup({ data, params, el, button, sidebar, update }) {
      const rows = data.library ? sfxRows(data.library, data.sfx) : [];
      const list = key => (params.get(key) ?? '').split(',').filter(Boolean);
      const filters = Object.fromEntries(SFX_FILTERS.map(([key]) => [key, new Set(list(key))]));
      const eventTitles = new Map((data.sfx?.events ?? []).map(e => [e.id, e.title]));
      const valueTitle = (k, v) => k === 'event' ? (v === 'none' ? 'Chưa xếp theo chuyển động' : eventTitles.get(v) ?? v)
        : k === 'duration' ? DURATION_BUCKETS.find(d => d[0] === v)?.[1] ?? v : k === 'category' ? sfxCategoryLabel(v) : v;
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
      const stores = el('div', undefined, 'knowledge-kinds ds-chip-group'); stores.setAttribute('role', 'group'); stores.setAttribute('aria-label', 'Việc của âm');
      const jobIds = SOUND_JOBS.map(j => j.id), asked = params.get('job') ?? (params.get('store') === 'beds' ? 'music' : '');
      const state = { rows, filters, groups, valueTitle, job: jobIds.includes(asked) ? asked : '', limit: SFX_PAGE, key: '', stores };
      const fallback = rows.length ? [] : (data.sfx?.sounds ?? []).map(s => soundJob({}, s.events));
      const jobCount = id => (id === 'music' ? data.beds.length : 0) + (rows.length ? rows.filter(r => r.job === id).length : fallback.filter(j => j === id).length);
      for (const [k, name, n] of [['', 'Tất cả', data.beds.length + (rows.length || data.sfx?.sounds.length || 0)], ...SOUND_JOBS.map(j => [j.id, j.label, jobCount(j.id)]).filter(([, , n]) => n)]) {
        const b = button('', () => { state.job = k; update(); }); b.dataset.kind = k;
        b.append(el('span', name,'ds-chip__label'), el('span', String(n), 'ds-chip__count')); b.setAttribute('aria-label', `${name}, ${n} mục`);
        b.className='ds-chip'; stores.append(b);
      }
      const bar = el('div', undefined, 'technique-filters knowledge-bar'); bar.append(stores); // pinned like the other pages
      bar.hidden = !data.beds.length && !rows.length && !data.sfx?.sounds?.length;
      state.before = sidebar ? [bar] : [bar, rail];
      return state;
    },
    render({ data, query, results, el, title, hint, update, ctx }) {
      title.textContent = 'Âm thanh ';
      hint.textContent = hint.title = 'Nhạc nền và SFX có giấy phép nghe thử ngay. Bài có bản quyền không trộn vào mp4: gắn trong app khi đăng, ở 10-20% âm lượng.';
      const player = (src, label, missing) => {
        const audio = el('audio', undefined, 'sound-player'); audio.controls = true; audio.preload = 'none'; audio.src = src; audio.setAttribute('aria-label', 'Nghe thử ' + label);
        audio.addEventListener('error', () => { audio.replaceWith(el('p', missing, 'muted')); }, { once: true });
        audio.addEventListener('play', () => results.querySelectorAll('audio').forEach(o => { if (o !== audio) o.pause(); }));
        return audio;
      };
      const group = (label, cards, note) => {
        const section = el('section', undefined, 'knowledge-group'); section.append(el('h3', `${label} · ${cards.length}`));
        if (note) { const p = el('p', note, 'muted sound-group-note'); p.title = note; section.append(p); }
        const list = el('div', undefined, 'knowledge-list'); list.append(...cards); section.append(list); results.append(section);
      };
      const state = ctx, ticked = SFX_FILTERS.some(([k]) => state.filters[k].size);
      // Music beds carry none of the SFX tags: they show under Tất cả / Nhạc nền while no rail box is ticked.
      const bedsOn = (!state.job || state.job === 'music') && !ticked;
      const found = bedsOn ? data.beds.filter(b => matches(query, bedText(b))) : [];
      results.replaceChildren();
      for (const [use, label] of [['file', 'Nhạc nền có giấy phép'], ['in-app', 'Nhạc gắn trong app khi đăng']]) {
        const beds = found.filter(b => b.use === use); if (!beds.length) continue;
        group(label, beds.map(b => {
          const a = el('article', undefined, 'knowledge-card sound-card');
          const head = el('div', undefined, 'knowledge-head'); head.append(el('h4', b.title), el('p', b.mood ?? '', 'knowledge-meta')); a.append(head);
          if (b.use === 'file') a.append(player(musicBedUrl(b.id), b.title, 'Máy này chưa có file nhạc (universal-assets/bg-music).'));
          else if (b.search) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', 'Tìm trong app: '), b.search); a.append(p); }
          if (b.fits?.length) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', 'Hợp: '), b.fits.join(' · ')); p.title = b.fits.join(' · '); a.append(p); }
          if (b.avoid?.length) { const p = el('p', undefined, 'knowledge-note'); p.append(el('strong', 'Tránh: '), b.avoid.join(' · ')); p.title = b.avoid.join(' · '); a.append(p); }
          return a;
        }));
      }
      const sfx = data.sfx;
      const soundMissing = 'Máy này chưa có file (universal-assets/sound-effect).';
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
        g.more.textContent = g.all ? 'Thu gọn' : `Xem thêm ${hidden}`; g.more.hidden = !g.all && !hidden; g.more.setAttribute('aria-expanded', String(g.all));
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
        section.append(el('h3', `SFX · ${shown.length === rows.length ? rows.length : `${shown.length} / ${rows.length}`}`));
        const list = el('div', undefined, 'knowledge-list');
        // Card: title, one quiet meta line, then one main tag (its on-screen event, else its kind) and "+n", as on the other pages.
        list.append(...shown.slice(0, state.limit).map(r => {
          const s = r.sound, a = el('article', undefined, 'knowledge-card sound-card');
          const head = el('div', undefined, 'knowledge-head');
          // Licence and source live in the hover detail and the rail, not on the card (owner 11/11 "phần nguồn này không cần để ra ngoài").
          const meta = el('p', `${s.duration_s.toFixed(1).replace('.', ',')} s`, 'knowledge-meta');
          meta.title = `${r.facets.licence[0]} · ${r.facets.source[0]}\n${s.licence}\n${s.path}`;
          head.append(el('h4', s.title), meta); a.append(head);
          // descriptions.json (owner 11/11): what it sounds like and when to use it; "tránh" on hover
          if (s.vi) { const note = el('p', s.vi, 'knowledge-note'); note.title = s.avoid ? `${s.vi}\nTránh: ${s.avoid}` : s.vi; a.append(note); }
          const labels = [...r.events.map(t => [t, 'knowledge-need']), [sfxCategoryLabel(s.category || 'khác'), 'knowledge-tag']];
          const chips = el('div', undefined, 'knowledge-chips');
          const main = el('span', labels[0][0], labels[0][1]); main.title = labels[0][0]; chips.append(main);
          if (labels.length > 1) { const more = el('span', `+${labels.length - 1}`, 'knowledge-tag'); more.title = labels.slice(1).map(([t]) => t).join(' · '); chips.append(more); }
          a.append(chips, player(sfxUrl(s.id), s.title, soundMissing));
          return a;
        }));
        section.append(list);
        if (shown.length > state.limit) {
          const more = el('button', `Xem thêm ${Math.min(SFX_PAGE, shown.length - state.limit)} âm (còn ${shown.length - state.limit})`, 'button sfx-more'); more.type = 'button';
          more.addEventListener('click', () => { state.limit += SFX_PAGE; update(); }); section.append(more);
        }
        if (shown.length) results.append(section);
        if (sfx?.unsourced?.length && !query.trim() && !ticked) results.append(el('p', `${sfx.unsourced.length} file SFX chưa rõ nguồn không hiện ở đây (danh sách trong universal-assets/sound-effect/SOURCES.md).`, 'muted'));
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
          const list = e.sounds.map(id => sounds.find(s => s.id === id)).filter(s => s && inJob(s) && (hit(s) || matches(query, [e.title, e.place])));
          if (list.length) group(`SFX · ${e.title}`, list.map(soundCard), e.place);
        }
        const rest = sounds.filter(s => !s.events.length && hit(s));
        if (rest.length) group('SFX · Chưa xếp theo chuyển động', rest.map(soundCard), 'Có nguồn và giấy phép, chưa nằm trong bảng chọn âm của SOURCES.md.');
        sfxFound = sounds.filter(s => hit(s) || inJob(s) && s.events.some(id => { const e = sfx.events.find(x => x.id === id); return e && matches(query, [e.title, e.place]); })).length;
        if(sounds.length) results.append(el('p', `Đang hiện ${sounds.length} SFX có nguồn.${studio ? ' Cả kho (kèm các gói CC0, lọc theo loại, độ dài, giấy phép) cần chỉ mục máy này: chạy npm run sfx:index rồi tải lại trang.' : ''}`, 'muted'));
      } else results.append(el('p', 'Chưa tải được danh sách SFX (shared/video/sfx.json).', 'muted'));
      if (!data.beds.length && !sfxTotal && !rows.length && !sfx?.sounds?.length) {
        results.append(el('p','Chưa có nhạc nền hoặc hiệu ứng âm thanh trong kho này.','empty'));
      } else if (!found.length && !sfxFound) results.append(el('p', ticked ? 'Không có âm khớp các ô đã chọn. Bỏ bớt một ô ở cột trái.' : 'Không có âm khớp. Thử từ ngắn hơn.', 'empty'));
      return { found: found.length + sfxFound, total: data.beds.length + (sfxTotal || rows.length || sfx?.sounds.length || 0) };
    } });
}

export function createStyleRegistryLibrary({ root, headerControls = null, document, fetcher = fetch }) {
  return makeView({ root, headerControls, document, fetcher, endpoint: styleRegistryEndpoint, validate: validateStyleRegistry,
    loadingText: 'Đang đọc style hệ thống…', errorText: 'Chưa tải được style hệ thống hợp lệ (shared/video/style-registry.json). Nội dung cũ không được hiển thị.',
    placeholder: 'Tìm style: editorial, UI, cinematic…',
    render({ data, query, results, el, title, hint }) {
      title.textContent = 'Style hệ thống ';
      hint.textContent = 'Các look video:brief chọn được cho video mới. Nhãn cho biết style đã duyệt hay đang thử.';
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
        if (s.manifest) { const d = el('details', undefined, 'knowledge-fold'); const ul = el('ul'), li = el('li'); li.append(el('code', s.manifest)); ul.append(li); d.append(el('summary', 'Đường dẫn cho AI'), ul); a.append(d); }
        list.append(a);
      }
      results.append(list);
      if (!found.length) results.append(el('p', 'Không có style khớp. Thử từ ngắn hơn.', 'empty'));
      return { found: found.length, total: data.styles.length };
    } });
}
