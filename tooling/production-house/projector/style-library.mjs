// Shared art-style library (exploration catalog). Read-only reference: frames, style DNA, production route and the
// prompt that made each frame. It never generates, approves or registers a style; official styles stay in
// shared/video/style-registry.json.
import { skeleton, leadIcon } from './ui-states.mjs';
import { countText, itemText, labelWords, libraryHead } from './library-groups.mjs';
import { bothWays, lang, t } from './i18n.mjs';
export const styleGroups = { material: t('Handmade materials'), painted: t('Hand-drawn & print'), flat: t('Flat & characters'), cinematic: t('3D & cinematic anime') };
export const styleSource = 'shared/video/art-styles.json';
export const styleEndpoint = '/production-house/guides/art-styles.json';
export const useLabels = { personal: t('Personal channel') };
const effortLabels = { S: t('Easy'), M: t('Medium'), L: t('A lot of work') };
const hosts = new Set(['dev.to', 'www.thedrum.com', 'www.remotion.dev', 'en.wikipedia.org', 'www.youtube.com', 'www.opus.pro', 'www.behance.net', 'www.itsnicethat.com', 'jackbdu.com', 'artbyren.com', 'higgsfield.ai', 'garagefarm.net']);

export function safeStyleUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) throw Error('Unsafe reference URL');
  return url.href;
}
export const bannedModel = model => /nano[\s_-]*banana/i.test(model);
export const coverFrame = s => s.frames.find(f => f.reference) ?? s.frames[0];
export function frameUrl(styleId, file) {
  return '/production-house/style-frame?' + new URLSearchParams({ style: styleId, file });
}
export function validateStyles(data) {
  if (data?.schemaVersion !== 1 || data.authority !== 'reference-only' || !Array.isArray(data.styles) || data.styles.length > 200) throw Error('Invalid style catalog');
  const str = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 2400;
  const ids = new Set();
  for (const s of data.styles) {
    if (typeof s.id !== 'string' || !/^[a-z][a-z0-9-]{1,60}$/.test(s.id) || ids.has(s.id) || !/^[1-9][0-9]{0,5}$/.test(s.revision ?? '') || !Object.hasOwn(styleGroups, s.group)) throw Error('Invalid style identity');
    ids.add(s.id);
    if (!['title', 'english', 'summary', 'texture', 'motion', 'production', 'risks', 'prompt'].every(k => str(s[k])) || !['exploration', 'candidate', 'approved'].includes(s.status)) throw Error('Invalid style content');
    if (!Object.hasOwn(effortLabels, s.effort) || !Array.isArray(s.bestFor) || !s.bestFor.length || s.bestFor.some(u => !/^[a-z][a-z0-9-]{0,70}$/.test(u))) throw Error('Invalid style usage');
    if (!Array.isArray(s.palette) || !s.palette.length || s.palette.length > 10 || s.palette.some(p => !/^#[0-9A-F]{6}$/i.test(p?.hex ?? '') || !str(p.role))) throw Error('Invalid palette');
    if (!Array.isArray(s.fonts) || !s.fonts.length || !s.fonts.every(str)) throw Error('Invalid fonts');
    if (!Array.isArray(s.frames) || !s.frames.length || s.frames.length > 8 || s.frames.some(f => !/^[a-z0-9][a-z0-9-]{0,60}\.jpg$/.test(f?.file ?? '') || !str(f.model) || !str(f.note) || typeof f.reference !== 'boolean' || (f.reference === false && !str(f.referenceBlockedReason)))) throw Error('Invalid frames');
    // Owner banned nano_banana_2 (and nano_banana_pro, which routes to it) on 2026-09-30: such frames may be shown, never offered as references.
    if (s.frames.some(f => bannedModel(f.model) && f.reference !== false)) throw Error('Banned-model frame marked as reference');
    if (!Array.isArray(s.references) || s.references.length > 8 || s.references.some(r => !str(r?.label))) throw Error('Invalid references');
    s.references.forEach(r => safeStyleUrl(r.url));
    if (!Array.isArray(s.related?.higgsfieldPresets) || !s.related.higgsfieldPresets.every(str) || !(s.related.upgradeOf === null || /^[a-z][a-z0-9-]{1,60}$/.test(s.related.upgradeOf))) throw Error('Invalid relations');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedAt ?? '')) throw Error('Invalid date');
  }
  return data;
}
/** The catalog holds a Vietnamese and an English name; each language leads with its own. */
const nameOf = s => (lang === 'vi' ? s.title : s.english), otherName = s => (lang === 'vi' ? s.english : '');
export function searchStyles(data, query = '', group = '') {
  const normalize = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  return data.styles.filter(s => (!group || s.group === group) && tokens.every(w => normalize([s.title, s.english, s.summary, ...s.related.higgsfieldPresets, ...s.bestFor.flatMap(u => labelWords(bothWays(useLabels[u] ?? u).at(-1), query))].join(' ')).includes(w)));
}

export function createStyleLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = navigator.clipboard, onNavigate }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, data = null;
  const heading = text => { const h = el('h2', text); h.tabIndex = -1; return h; };
  function nav(params, delta) { const next = new URLSearchParams(params); for (const [k, v] of Object.entries(delta)) { if (v) next.set(k, v); else next.delete(k); } onNavigate('#' + next.toString()); }
  function dispose() { generation++; if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; } if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; } }
  function image(s, f, cls) {
    const img = el('img', undefined, cls); img.src = frameUrl(s.id, f.file); img.alt = `${nameOf(s)} · ${f.model}`; img.loading = 'lazy'; img.width = 540; img.height = 960;
    img.addEventListener('error', () => { img.hidden = true; img.after(el('p', t('Could not load the sample image (the file is missing from shared/video/art-styles).'), 'empty')); }, { once: true });
    return img;
  }
  function groupFilters(selected, onSelect) {
    const filters = el('div', undefined, sidebar ? 'rail-technique-groups' : 'technique-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', t('Style groups'));
    for (const [key, title] of [['', t('All')], ...Object.entries(styleGroups)]) {
      const b = button(title, () => onSelect(key), sidebar ? 'rail-nav-item' : 'button'); b.dataset.group = key;
      b.setAttribute('aria-pressed', String(key === selected));
      if (sidebar) { b.textContent = ''; b.setAttribute('aria-label', title); const label = el('span', title, 'rail-nav-label'); label.title = title; b.append(label, el('span', String(data.styles.filter(s => !key || s.group === key).length), 'rail-count')); }
      filters.append(b);
    }
    if (sidebar) { const section = el('section', undefined, 'rail-group-section'); section.append(el('p', t('Style groups'), 'rail-section-label'), filters); sidebar.replaceChildren(section); }
    return filters;
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    if (sidebar) sidebar.hidden = false;
    root.replaceChildren(skeleton(document, { label: t('Loading styles…') })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(styleEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const loaded = validateStyles(await res.json()); if (request !== generation) return; data = loaded;
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (params.get('style')) detail(params); else browse(params);
    } catch {
      if (request !== generation) return;
      data = null; root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', t('Could not load a valid style library. Old content is not shown.'), 'empty'), leadIcon(button(t('Try again'), () => show(params)), 'refresh'));
    }
  }
  function browse(params) {
    const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = t('Search styles, materials, presets…'); search.setAttribute('aria-label', t('Search styles'));
    let group = Object.hasOwn(styleGroups, params.get('group')) ? params.get('group') : '';
    const filters = groupFilters(group, key => { group = key; update(); });
    const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
    const cards = el('div', undefined, 'style-grid');
    function update() {
      const results = searchStyles(data, search.value, group); count.textContent = countText(results.length, data.styles.length);
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.group === group));
      cards.replaceChildren();
      for (const s of results) {
        const open = () => nav(params, { style: s.id, revision: s.revision, q: search.value, group });
        const card = el('article', undefined, 'style-card');
        const first = coverFrame(s);
        const cover = button('', open, 'style-cover'); cover.setAttribute('aria-label', t('View style: {0}', nameOf(s))); cover.append(image(s, first, 'style-cover-img'));
        const swatches = el('div', undefined, 'style-swatches'); swatches.setAttribute('aria-hidden', 'true');
        s.palette.forEach(p => { const sw = el('span'); sw.style.background = p.hex; sw.title = `${p.hex} · ${itemText(p.role)}`; swatches.append(sw); });
        if (!first.reference) card.append(el('p', t('No sample image can be used as a reference yet'), 'style-blocked'));
        card.append(cover, el('small', `${styleGroups[s.group]} · ${effortLabels[s.effort]}${s.related.upgradeOf ? ' · ' + t('upgrade of {0}', s.related.upgradeOf) : ''}`), el('h3', nameOf(s)), ...(otherName(s) ? [el('p', otherName(s), 'muted')] : []), swatches, el('p', itemText(s.summary)), el('p', s.bestFor.map(u => useLabels[u] ?? u).join(' · '), 'muted'), button(t('View {0}', nameOf(s)), open));
        cards.append(card);
      }
      if (!results.length) cards.append(el('p', t('No styles match. Try a shorter word or clear the filters.'), 'empty'), leadIcon(button(t('Clear search & filters'), () => { search.value = ''; group = ''; update(); }), 'filter-clear'));
    }
    search.addEventListener('input', update);
    if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
    if (!sidebar) root.append(filters);
    root.append(libraryHead(el, t('Styles being explored, not approved. AI made the sample images to compare looks. They are not production assets.')), cards); update();
  }
  function detail(params) {
    // Two-tone card for the AI handoff (owner 2026-10-15): title and hint in the head, the copy action on the right.
    const handoffCard = (title, hint, action, ...content) => { const card = el('section', undefined, 'ph-card technique-handoff'), head = el('header', undefined, 'ph-card-head'), text = el('div'), actions = el('div', undefined, 'ph-card-actions'), body = el('div', undefined, 'ph-card-body'); text.append(el('h2', title)); if (hint) text.append(el('p', hint, 'ph-card-hint')); actions.append(action); head.append(text, actions); body.append(...content); card.append(head, body); return card; };
    { const back = button(t('All styles'), () => nav(params, { style: '', revision: '' })); back.dataset.arrow = 'back'; root.append(back); }
    const s = data.styles.find(x => x.id === params.get('style'));
    if (sidebar) groupFilters(s?.group || '', group => nav(params, { style: '', revision: '', group }));
    if (!s || (params.get('revision') && params.get('revision') !== s.revision)) {
      root.append(heading(s ? t('This style version is out of date') : t('Style not found')), el('p', t('TakeGrain does not show another item in its place.'), 'muted'));
      if (s) root.append(button(t('Open the current version'), () => nav(params, { revision: s.revision })));
      return;
    }
    const head = el('header', undefined, 'technique-detail-head');
    head.append(el('small', `${styleGroups[s.group]} · ${s.id} @ ${s.revision} · ${s.status === 'exploration' ? t('exploring') : itemText(s.status)}`), heading(nameOf(s)), ...(otherName(s) ? [el('p', otherName(s), 'muted')] : []), el('p', itemText(s.summary)));
    root.append(head);
    const frames = el('section', undefined, 'style-frames'); frames.setAttribute('aria-label', t('Sample images'));
    for (const f of s.frames) { const fig = el('figure'); fig.append(image(s, f, 'style-frame-img'), el('figcaption', `${f.model} · ${itemText(f.note)}`)); if (!f.reference) fig.append(el('p', t('Do not use as a reference: {0}', itemText(f.referenceBlockedReason)), 'style-blocked')); frames.append(fig); }
    root.append(frames);
    const dna = el('section', undefined, 'technique-applications');
    const palette = el('article'); palette.append(el('h3', t('Color palette')));
    const pl = el('ul', undefined, 'style-palette'); s.palette.forEach(p => { const li = el('li'); const sw = el('span', undefined, 'style-swatch'); sw.style.background = p.hex; li.append(sw, el('code', p.hex), el('span', ' ' + itemText(p.role))); pl.append(li); }); palette.append(pl);
    const type = el('article'); type.append(el('h3', t('Type & material')), el('p', s.fonts.join(' · ')), el('p', itemText(s.texture), 'muted'));
    const motion = el('article'); motion.append(el('h3', t('Motion')), el('p', itemText(s.motion)));
    dna.append(palette, type, motion); root.append(dna);
    const make = el('section', undefined, 'technique-prose');
    make.append(el('h3', t('How the studio makes it')), el('p', itemText(s.production)), el('p', t('Effort: {0} · Best for: {1}', effortLabels[s.effort], s.bestFor.map(u => useLabels[u] ?? u).join(', '))), el('h3', t('Risks')), el('p', itemText(s.risks)));
    if (s.related.higgsfieldPresets.length) make.append(el('h3', t('Closest Higgsfield presets')), el('p', s.related.higgsfieldPresets.join(' · ')));
    if (s.related.upgradeOf) make.append(el('p', t('Upgrade of a registered style: {0}', s.related.upgradeOf), 'muted'));
    root.append(make);
    const text = el('textarea'); text.readOnly = true; text.rows = 6; text.value = itemText(s.prompt); text.setAttribute('aria-label', t('Sample image prompt'));
    const feedback = el('p', '', 'muted'); feedback.setAttribute('role', 'status');
    const copy = leadIcon(button(t('Copy for AI'), async () => {
      try { await clipboard.writeText(text.value); feedback.textContent = t('Prompt copied. Making new images still needs its own cost approval.'); }
      catch { feedback.textContent = t('Clipboard not available. Select the prompt text to copy it.'); text.focus(); text.select(); }
    }, 'button primary'), 'copy');
    root.append(handoffCard(t('Sample image prompt'), t('Use it as a starting point. Text is always set in code, never drawn by the image model.'), copy, text, feedback));
    const sources = el('details'); sources.append(el('summary', t('Sources')), el('p', t('Source data: {0} · checked {1}.', styleSource, s.checkedAt), 'muted'));
    for (const r of s.references) { const a = el('a', itemText(r.label)); a.dataset.arrow = 'external'; a.href = safeStyleUrl(r.url); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; const p = el('p'); p.append(a); sources.append(p); }
    sources.append(el('p', t('These sources do not give you the right to reuse other people’s images.'), 'muted'));
    root.append(sources);
  }
  return { show, dispose };
}
