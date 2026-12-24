// UI showcase library (shared/showcase/library.json, map: docs/SHOWCASE-LIBRARY.md): presentation patterns for product
// UI (device angles, grounds, crops) and the still references we learned them from. Read-only: stills show their local
// copy through /production-house/showcase-media; pending references (download not approved yet) show no image and are
// never fetched from their CDN here. Only the presentation grammar is studied, never the creator's content or colours.
// Vocabulary checks (needs, tags, video refs) stay in `node tooling/showcase/library.mjs audit`; labels come from the
// video knowledge snapshot when it is there.
import { knowledgeEndpoint } from './knowledge-library.mjs';
import { SHOWCASE_JOBS, showcaseJob } from './library-jobs.mjs';
import { countText, itemText, labelWords, libraryHead } from './library-groups.mjs';
import { dataText, plural, t } from './i18n.mjs';
import { closePickers, createCheckGroup, metricRow, pinBar, skeleton, leadIcon } from './ui-states.mjs';
export const showcaseSource = 'shared/showcase/library.json';
export const showcaseEndpoint = '/production-house/guides/showcase.json';
const sourceHosts = new Set(['dribbble.com', 'www.behance.net', 'behance.net', 'www.instagram.com', 'www.youtube.com', 'vimeo.com', 'land-book.com', 'www.awwwards.com', 'godly.website', 'mobbin.com']);
const idPattern = /^[a-z0-9][a-z0-9-]{2,60}$/;
/** Workflow state of a reference: a small rail group, not the chips (owner 2026-11-11: chips are jobs). */
const STATUS = [['saved', t('Image saved')], ['pending', t('Waiting for approval')]];

export function safeShowcaseUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !sourceHosts.has(url.hostname) || url.port || url.username || url.password) throw Error('Unsafe showcase URL');
  return url.href;
}
export function showcaseMediaUrl(id) { return '/production-house/showcase-media?' + new URLSearchParams({ id }); }

export function validateShowcase(data) {
  if (data?.schemaVersion !== 1 || ![data.patterns, data.stills, data.pending].every(Array.isArray) || data.patterns.length > 200 || data.stills.length + data.pending.length > 1000) throw Error('Invalid showcase library');
  const str = (s, max = 2400) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
  const strs = a => a === undefined || (Array.isArray(a) && a.length <= 30 && a.every(s => str(s)));
  const ids = new Set();
  const own = id => { if (!idPattern.test(id ?? '') || ids.has(id)) throw Error('Invalid showcase identity'); ids.add(id); };
  for (const p of data.patterns) {
    own(p?.id);
    if (!str(p.title, 200) || !str(p.summary) || !str(p.useWhen) || !strs(p.needs) || !strs(p.tags) || !strs(p.recipe) || !strs(p.refs)) throw Error(`Undescribed pattern ${p.id}`);
  }
  const patternIds = new Set(data.patterns.map(p => p.id));
  for (const [list, saved] of [[data.stills, true], [data.pending, false]]) for (const r of list) {
    own(r?.id);
    if (!str(r.title, 300) || !str(r.creator, 200) || !Array.isArray(r.patterns) || !r.patterns.length || !r.patterns.every(p => patternIds.has(p))) throw Error(`Unfiled reference ${r.id}`);
    if (!strs(r.tags) || !strs(r.useFor) || !strs(r.effects)) throw Error(`Invalid lists ${r.id}`);
    safeShowcaseUrl(r.sourceUrl);
    if (saved && (!/^media\/[a-z0-9-]+\.(jpg|png|webp)$/.test(r.localFile ?? '') || !r.localFile.startsWith(`media/${r.id}.`))) throw Error(`Invalid media path ${r.id}`);
  }
  return data;
}

const normalize = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
/** Every reference (saved first) with its status and the needs and tags it reaches through its patterns. */
export function showcaseEntries(data) {
  const byId = new Map(data.patterns.map(p => [p.id, p]));
  return [...data.stills.map(r => [r, 'saved']), ...data.pending.map(r => [r, 'pending'])].map(([r, status]) => {
    const pats = r.patterns.map(id => byId.get(id));
    return { ...r, status, job: showcaseJob(r.patterns[0]), needs: [...new Set([...(r.category ? [r.category] : []), ...pats.flatMap(p => p.needs ?? [])])], allTags: [...new Set([...(r.tags ?? []), ...pats.flatMap(p => p.tags ?? [])])] };
  });
}
// pattern / need / tag take one id or a list (rail ticks: any of them within a group, the groups combine).
const anyOf = (want, have) => { const list = [want].flat().filter(Boolean); return !list.length || list.some(x => have.includes(x)); };
export function searchShowcase(data, { query = '', pattern = '', need = '', tag = '', status = '', job = '' } = {}) {
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  const title = id => data.patterns.find(p => p.id === id)?.title ?? '';
  // accent-insensitive whole-word prefix match, so "kinh" finds "kính" and "nghieng" finds "nghiêng"
  return showcaseEntries(data).filter(r => {
    if (!anyOf(pattern, r.patterns) || !anyOf(need, r.needs) || !anyOf(tag, r.allTags) || !anyOf(status, [r.status]) || (job && r.job !== job)) return false;
    const words = normalize([r.title, r.creator, r.summary, r.lesson, r.note, ...r.patterns.flatMap(id => labelWords(title(id), query)), ...(r.useFor ?? []), ...(r.effects ?? []), ...r.allTags, ...Object.values(r.composition ?? {})].join(' ')).split(/[^a-z0-9]+/).filter(Boolean);
    return tokens.every(t => words.some(w => w.startsWith(t)));
  });
}
export function showcaseBrief(r, data) {
  const pats = r.patterns.map(id => data.patterns.find(p => p.id === id));
  const comp = Object.entries(r.composition ?? {}).map(([k, v]) => `- ${k}: ${itemText(v)}`), say = values => values.map(itemText).join('; ');
  return [t('Showcase reference: {0} · {1} ({2})', itemText(r.title), r.creator, r.id), t('Source: {0}', r.sourceUrl), r.localFile ? t('Saved copy: {0}', showcaseSource.replace('library.json', r.localFile)) : t('No image saved (waiting for your approval to download).'),
    ...(r.summary ? [t('Description: {0}', itemText(r.summary))] : []), `Pattern: ${pats.map(p => `${itemText(p.title)} (${p.id})`).join('; ')}`,
    ...(r.useFor?.length ? [t('Use when: {0}', say(r.useFor))] : []), ...(comp.length ? [t('Layout:'), ...comp] : []), ...(r.lesson ? [t('How to use it: {0}', itemText(r.lesson))] : []),
    t('Learn only how it is presented (layout, angle, background, emphasis). Do not copy the author’s content, colors, text or images.')].join('\n');
}
const COMPOSITION = { device: t('Device'), angle: t('Angle'), crop: t('Crop'), ground: t('Background'), depth: t('Depth'), callout: t('Accent'), type: t('Text||role'), palette: t('Color') };

export function createShowcaseLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = navigator.clipboard, onNavigate }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, unpin = null, data = null, vocab = { needs: new Map(), tags: new Map() };
  const needLabel = id => dataText(vocab.needs.get(id) ?? id), tagLabel = id => dataText(vocab.tags.get(id) ?? id);
  const patternTitle = id => dataText(itemText(data.patterns.find(p => p.id === id)?.title ?? id));
  function nav(params, delta) { const next = new URLSearchParams(params); for (const [k, v] of Object.entries(delta)) { if (v) next.set(k, v); else next.delete(k); } onNavigate('#' + next.toString()); }
  function dispose() {
    generation++; unpin?.(); closePickers();
    if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; }
    if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; }
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    if (sidebar) sidebar.hidden = false;
    root.replaceChildren(skeleton(document, { label: t('Loading the showcase library…') })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(showcaseEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const loaded = validateShowcase(await res.json());
      // labels only; the library still opens when the knowledge snapshot is missing
      const labels = await fetcher(knowledgeEndpoint, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
      if (request !== generation) return;
      data = loaded;
      vocab = { needs: new Map((labels?.needs ?? []).map(n => [n.id, n.label])), tags: new Map((labels?.tags ?? []).map(t => [t.id, t.label])) };
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (params.get('ref')) detail(params); else browse(params);
    } catch {
      if (request !== generation) return;
      data = null; root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', t('Could not load a valid showcase library (shared/showcase/library.json). Old content is not shown.'), 'empty'), leadIcon(button(t('Try again'), () => show(params)), 'refresh'));
    }
  }
  function thumb(r, cls) {
    if (r.status !== 'saved') { const ph = el('span', undefined, `${cls} showcase-placeholder`); ph.append(el('span', t('No image saved')), el('small', t('Waiting for your approval to download'))); return ph; }
    const img = el('img', undefined, cls); img.src = showcaseMediaUrl(r.id); img.alt = t('Reference image · {0}', itemText(r.title)); img.loading = 'lazy';
    img.addEventListener('error', () => { const ph = el('span', undefined, `${cls} showcase-placeholder`); ph.append(el('span', t('Image not on this computer'))); img.replaceWith(ph); }, { once: true });
    return img;
  }
  function browse(params) {
    const entries = showcaseEntries(data);
    // Left rail (owner 2026-11-11 "còn phần filter bên trái"): tick boxes like the other libraries - Pattern, Nhu cầu, Tag;
    // ticks in a group match any of them, groups combine, counts say what each row would leave, empty rows step out.
    const facets = { pattern: r => r.patterns, need: r => r.needs, tag: r => r.allTags };
    const values = {
      pattern: data.patterns.map(p => [p.id, patternTitle(p.id)]),
      need: [...new Set(entries.flatMap(r => r.needs))].map(k => [k, needLabel(k)]),
      tag: [...new Set(entries.flatMap(r => r.allTags))].sort((x, y) => tagLabel(x).localeCompare(tagLabel(y), 'vi')).map(k => [k, tagLabel(k)]),
    };
    const ticked = {};
    for (const k of Object.keys(facets)) ticked[k] = new Set((params.get(k) || '').split(',').filter(v => values[k].some(([id]) => id === v)));
    ticked.status = new Set((params.get('status') || '').split(',').filter(v => STATUS.some(([k]) => k === v)));
    // chips = the job (how the screen is presented); a reference files under its main pattern
    const jobs = SHOWCASE_JOBS.filter(j => entries.some(r => r.job === j.id));
    let job = jobs.some(j => j.id === params.get('job')) ? params.get('job') : '';
    const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = t('Search: laptop, metal, tilted, dark background, menu…'); search.setAttribute('aria-label', t('Search the showcase library'));
    const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
    const hint = el('p');
    values.status = STATUS; facets.status = r => [r.status];
    const groups = [['pattern', 'Pattern'], ['need', t('Purpose')], ['tag', 'Tag'], ['status', t('Status')]].map(([k, legend]) => {
      const g = createCheckGroup(document, { legend, entries: values[k], selected: ticked[k], onChange: () => update() });
      g.key = k; g.all = false;
      g.more = button('', () => { g.all = !g.all; update(); }, 'knowledge-filter-more'); g.fs.append(g.more);
      return g;
    });
    const rail = el('section', undefined, sidebar ? 'rail-group-section knowledge-filters' : 'knowledge-filters');
    rail.append(...groups.map(g => g.fs));
    if (sidebar) sidebar.replaceChildren(rail);
    const filters = el('div', undefined, 'knowledge-kinds ds-chip-group'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', t('Presentation'));
    for (const j of [{ id: '', label: t('All') }, ...jobs.map(j => ({ ...j, label: dataText(j.label) }))]) {
      const b = button('', () => { job = j.id; update(); }); b.dataset.job = j.id; b.className='ds-chip';
      const n = entries.filter(r => !j.id || r.job === j.id).length;
      b.append(el('span', j.label, 'ds-chip__label'), el('span', String(n), 'ds-chip__count')); b.setAttribute('aria-label', plural(n, '{1}, {0} item', '{1}, {0} items', j.label));
      filters.append(b);
    }
    const bar = el('div', undefined, 'technique-filters knowledge-bar'); bar.append(filters); // pinned like the other pages
    const patternCard = el('div');
    const cards = el('div', undefined, 'reference-grid showcase-grid');
    const query = (skip = null) => ({ query: search.value, job, ...Object.fromEntries(Object.keys(facets).map(k => [k, k === skip ? [] : [...ticked[k]]])) });
    function update() {
      const found = searchShowcase(data, query());
      count.textContent = countText(found.length, entries.length);
      for (const g of groups) {
        const left = searchShowcase(data, query(g.key)), n = new Map();
        for (const r of left) for (const v of facets[g.key](r)) n.set(v, (n.get(v) ?? 0) + 1);
        let shown = 0, hidden = 0;
        for (const r of g.rows) {
          const c = n.get(r.id) ?? 0; r.n.textContent = String(c); r.input.disabled = !c && !r.input.checked;
          const show = r.input.checked || (c > 0 && (g.all || shown < 12));
          if (show && !r.input.checked) shown++; else if (!show && c > 0) hidden++;
          r.row.hidden = !show;
        }
        g.more.textContent = g.all ? t('Show less') : t('Show {0} more', hidden); g.more.hidden = !g.all && !hidden; g.more.setAttribute('aria-expanded', String(g.all));
        g.clear.hidden = !ticked[g.key].size;
      }
      // one pattern ticked: its card (when / avoid / recipe) sits above the grid
      const p = ticked.pattern.size === 1 ? data.patterns.find(x => ticked.pattern.has(x.id)) : null;
      hint.textContent = hint.title = p ? itemText(p.summary) : t('See how product interfaces are laid out in images and video, then choose a layout for your project.');
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.job === job));
      patternCard.replaceChildren(...(p ? [patternSummary(p)] : []));
      const next = new URLSearchParams({ library: 'showcase' });
      for (const k of Object.keys(facets)) if (ticked[k].size) next.set(k, [...ticked[k]].join(','));
      for (const [k, v] of [['job', job], ['q', search.value.trim()]]) if (v) next.set(k, v);
      // keep the view linkable without re-running the router (replaceState fires no hashchange)
      const loc = globalThis.location, hist = globalThis.history;
      if (loc && hist?.replaceState && loc.hash !== '#' + next.toString()) hist.replaceState(null, '', '#' + next.toString());
      params = next;
      cards.replaceChildren();
      // inside the list: jobs in chip order, then the owner's picks first (what the studio already chose), saved before pending
      const jobRank = new Map(jobs.map((j, i) => [j.id, i]));
      found.sort((a, b) => jobRank.get(a.job) - jobRank.get(b.job) || (b.ownerPick ? 1 : 0) - (a.ownerPick ? 1 : 0) || (a.status === 'saved' ? 0 : 1) - (b.status === 'saved' ? 0 : 1));
      for (const r of found) cards.append(card(r, () => nav(params, { ref: r.id })));
      bar.hidden=!entries.length;
      if (!entries.length) cards.append(el('p',t('No presentation samples here yet.'),'empty'));
      else if (!found.length) cards.append(el('p', t('No references match. Try a shorter word or clear the filters.'), 'empty'), leadIcon(button(t('Clear search & filters'), () => {
        search.value = ''; job = ''; for (const g of groups) { ticked[g.key].clear(); g.rows.forEach(r => { r.input.checked = false; }); } update();
      }), 'filter-clear'));
    }
    search.addEventListener('input', update);
    if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
    if (!sidebar) root.append(rail);
    root.append(libraryHead(el, hint), bar, patternCard, cards); update(); unpin = pinBar(bar, filters);
  }
  // Minimal card (owner 2026-11-11, same as the other libraries): image, title, one main label (+n), and icon actions on the
  // label row: open the detail, the source outside, copy the brief for the AI. Summary, tags and the button live in the detail.
  const tipped = (control, label) => {
    const wrap = el('span', undefined, 'ph-tip-anchor'), tip = el('span', label, 'ph-tip');
    tip.setAttribute('role', 'tooltip'); tip.setAttribute('aria-hidden', 'true'); wrap.append(control, tip); wrap.tip = tip; return wrap;
  };
  const icon = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
  function card(r, open) {
    const a = el('article', undefined, 'reference-card showcase-card');
    const cover = button('', open, 'reference-cover showcase-cover'); cover.setAttribute('aria-label', t('Details: {0}', itemText(r.title)));
    if (r.status === 'saved') {
      const img = thumb(r, 'reference-cover-img');
      img.addEventListener('error', () => cover.remove(), { once: true });
      cover.append(img);
      a.append(cover);
    }
    const meta = [r.creator, r.metrics?.views ? plural(r.metrics.views, '{0} view', '{0} views') : '', r.ownerPick ? t('your pick') : '', r.videoAssets?.length ? t('has video') : ''].filter(Boolean).join(' · ');
    const title = el('h3', itemText(r.title)); title.title = meta ? `${itemText(r.title)}\n${meta}` : itemText(r.title);
    const detail = button(itemText(r.title), open, 'knowledge-title');
    title.replaceChildren(detail);
    a.append(title);
    const chips = el('div', undefined, 'knowledge-chips');
    const labels = [...(r.status === 'saved' ? [] : [t('Waiting for approval')]), ...r.patterns.map(patternTitle)];
    if (labels.length) {
      const main = el('span', labels[0], r.status === 'saved' ? 'knowledge-need' : 'knowledge-tag'); main.title = labels[0]; chips.append(main);
      if (labels.length > 1) { const more = el('span', `+${labels.length - 1}`, 'knowledge-tag'); more.title = labels.slice(1).join(' · '); chips.append(more); }
    }
    const bar = el('div', undefined, 'knowledge-icons');
    const act = (tag, label, key) => { const n = el(tag, undefined, 'knowledge-icon'); if (tag === 'button') n.type = 'button'; n.setAttribute('aria-label', label); n.append(icon(key)); return n; };
    const detailBtn = act('button', t('Details & layout'), 'arrow-right'); detailBtn.addEventListener('click', open); bar.append(tipped(detailBtn, t('Details & layout')));
    try {
      const src = act('a', t('Open the original post'), 'external'); src.href = safeShowcaseUrl(r.sourceUrl); src.target = '_blank'; src.rel = 'noopener noreferrer'; src.referrerPolicy = 'no-referrer';
      bar.append(tipped(src, t('Open the original post')));
    } catch { /* an unsafe source gets no link */ }
    const copy = act('button', t('Copy for AI: description and layout'), 'copy'), copyWrap = tipped(copy, t('Copy for AI'));
    copy.addEventListener('click', async () => {
      try { await clipboard.writeText(showcaseBrief(r, data)); copyWrap.tip.textContent = t('Copied'); } catch { copyWrap.tip.textContent = t('Clipboard not available'); }
      setTimeout(() => { copyWrap.tip.textContent = t('Copy for AI'); }, 1500);
    });
    bar.append(copyWrap);
    const row = el('div', undefined, 'knowledge-row'); row.append(chips, bar); a.append(row);
    return a;
  }
  function patternSummary(p) {
    // Two-tone card: the pattern's when/avoid in the head, the recipe and tooling in the body
    const box = el('section', undefined, 'ph-card showcase-pattern'), head = el('header', undefined, 'ph-card-head'), text = el('div'), body = el('div', undefined, 'ph-card-body');
    const when = el('p', undefined, 'ph-card-hint'); when.append(el('strong', t('Use when:||lead') + ' '), itemText(p.useWhen));
    text.append(el('h2', patternTitle(p.id)), when);
    if (p.avoidWhen) { const avoid = el('p', undefined, 'ph-card-hint'); avoid.append(el('strong', t('Avoid when:||lead') + ' '), itemText(p.avoidWhen)); text.append(avoid); }
    head.append(text);
    const ol = el('ol'); (p.recipe ?? []).forEach(s => ol.append(el('li', itemText(s)))); body.append(ol);
    if (p.tooling) { const tool = el('p', undefined, 'muted'); tool.append(t('Tool:') + ' ', el('code', p.tooling)); body.append(tool); }
    if (p.usedBy?.length) body.append(el('p', t('Used in: {0}', p.usedBy.map(u => `${u.product} (${itemText(u.where)})`).join('; ')), 'muted'));
    box.append(head, body); return box;
  }
  function detail(params) {
    // Two-tone card for the AI handoff (owner 2026-10-15): title and hint in the head, the copy action on the right.
    const handoffCard = (title, hint, action, ...content) => { const c = el('section', undefined, 'ph-card technique-handoff'), head = el('header', undefined, 'ph-card-head'), text = el('div'), actions = el('div', undefined, 'ph-card-actions'), body = el('div', undefined, 'ph-card-body'); text.append(el('h2', title)); if (hint) text.append(el('p', hint, 'ph-card-hint')); actions.append(action); head.append(text, actions); body.append(...content); c.append(head, body); return c; };
    { const back = button(t('All showcase references'), () => nav(params, { ref: '' })); back.dataset.arrow = 'back'; root.append(back); }
    const r = showcaseEntries(data).find(x => x.id === params.get('ref'));
    if (sidebar) {
      // the same tick-box Pattern group as the list: this reference's patterns ticked, a change opens the list with the ticks
      const ticked = new Set(r?.patterns ?? []);
      const g = createCheckGroup(document, { legend: 'Pattern', entries: data.patterns.map(p => [p.id, patternTitle(p.id)]), selected: ticked, onChange: () => nav(params, { ref: '', pattern: [...ticked].join(',') }) });
      g.clear.hidden = !ticked.size;
      for (const row of g.rows) row.n.textContent = String(showcaseEntries(data).filter(x => x.patterns.includes(row.id)).length);
      const rail = el('section', undefined, 'rail-group-section knowledge-filters'); rail.append(g.fs); sidebar.replaceChildren(rail);
    }
    if (!r) { const h = el('h2', t('Reference not found')); h.tabIndex = -1; root.append(h, el('p', t('TakeGrain does not show another item in its place.'), 'muted')); return; }
    const head = el('header', undefined, 'technique-detail-head');
    const h = el('h2', itemText(r.title)); h.tabIndex = -1;
    const facts = el('p', [r.creator, r.width ? `${r.width}×${r.height}` : ''].filter(Boolean).join(' · '), 'muted showcase-facts');
    if (r.metrics?.views || r.metrics?.likes) facts.append(metricRow(document, { views: r.metrics.views || null, likes: r.metrics.likes || null }));
    head.append(el('small', `${r.status === 'saved' ? t('Saved {0}', r.savedAt ?? '') : t('Waiting for your approval to download')} · ${r.id}${r.ownerPick ? ' · ' + t('your pick') : ''}`), h, facts);
    if (r.summary) head.append(el('p', itemText(r.summary)));
    root.append(head);
    // small owner screenshots are shown at most 2x their size, so a low-resolution still is not blown up to a blur
    const still = thumb(r, 'showcase-still'); if (still.tagName === 'IMG' && r.width) still.style.width = `min(100%, ${Math.min(r.width * 2, 960)}px)`;
    const stage = el('section', undefined, 'showcase-stage'); stage.append(still); root.append(stage);
    const cols = el('section', undefined, 'technique-applications');
    const use = el('article'); use.append(el('h3', t('Use when')), r.useFor?.length ? list(r.useFor) : el('p', t('Not described yet.'), 'muted'));
    const fx = el('article'); fx.append(el('h3', t('Effects')), r.effects?.length ? list(r.effects) : el('p', t('Not described yet.'), 'muted'));
    const comp = el('article'); comp.append(el('h3', t('Layout')));
    const entries = Object.entries(r.composition ?? {});
    if (entries.length) { const dl = el('dl', undefined, 'showcase-composition'); for (const [k, v] of entries) dl.append(el('dt', COMPOSITION[k] ?? k), el('dd', itemText(String(v)))); comp.append(dl); } else comp.append(el('p', t('Not described yet.'), 'muted'));
    cols.append(use, fx, comp); root.append(cols);
    // each pattern opens the list filtered by it, with its recipe on top
    const pats = el('div', undefined, 'showcase-pills'); pats.setAttribute('role', 'group'); pats.setAttribute('aria-label', t('Patterns in this reference'));
    pats.append(el('span', 'Pattern', 'showcase-pills-label'));
    for (const id of r.patterns) pats.append(button(patternTitle(id), () => nav(params, { ref: '', pattern: id })));
    root.append(pats);
    const text = el('textarea'); text.readOnly = true; text.rows = 8; text.value = showcaseBrief(r, data); text.setAttribute('aria-label', t('Showcase reference description for AI'));
    const feedback = el('p', '', 'muted'); feedback.setAttribute('role', 'status');
    const copy = leadIcon(button(t('Copy for AI'), async () => {
      try { await clipboard.writeText(text.value); feedback.textContent = t('Description and layout copied. Paste them into a task when you want to use them.'); }
      catch { feedback.textContent = t('Clipboard not available. Select the text above to copy it.'); text.focus(); text.select(); }
    }, 'button primary'), 'copy');
    root.append(handoffCard(t('Reference for AI'), t('The patterns, layout and use of this reference. Paste them into a task when you want to use them.'), copy, text, feedback));
    const more = el('details'); more.append(el('summary', t('Source, notes, what we learned')));
    const a = el('a', t('Open the original post')); a.dataset.arrow = 'external'; a.href = safeShowcaseUrl(r.sourceUrl); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; const p = el('p'); p.append(a); more.append(p);
    if (r.lesson) more.append(el('p', t('How to use it: {0}', itemText(r.lesson)), 'muted'));
    if (r.note) more.append(el('p', itemText(r.note), 'muted'));
    if (r.metrics?.source) more.append(el('p', t('Figures: {0}', itemText(r.metrics.source)), 'muted'));
    more.append(el('p', t('Source data: {0}. Saved images stay on this computer. A reference does not give you the right to reuse its images.', showcaseSource), 'muted'));
    root.append(more);
  }
  function list(items) { const ul = el('ul'); items.forEach(s => ul.append(el('li', itemText(s)))); return ul; }
  return { show, dispose };
}
