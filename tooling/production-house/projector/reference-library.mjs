// Reference video library (shared/video/references): videos we learn from, sorted by need (category), each with a
// summary, use cases and the effects it contains. Read-only: it plays local copies and links to the source; it never
// downloads, approves or turns a reference into canon. Only the grammar is studied, never the creator's content.
import { skeleton, leadIcon, closeButton, afterLeave } from './ui-states.mjs';
import { countText, itemText, labelWords, libraryHead } from './library-groups.mjs';
import { dataText, t } from './i18n.mjs';
export const referenceSource = 'shared/video/references/references.json';
export const referenceEndpoint = '/production-house/guides/references.json';
const hosts = new Set(['www.instagram.com', 'www.tiktok.com', 'www.facebook.com', 'www.youtube.com', 'youtu.be', 'vimeo.com', 'www.bilibili.com']);
const idPattern = /^[a-z0-9][a-z0-9-]{2,60}$/;

export function safeReferenceUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) throw Error('Unsafe reference URL');
  return url.href;
}
export function mediaUrl(id, kind) {
  return '/production-house/reference-media?' + new URLSearchParams({ id, kind });
}
export function validateReferences(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.categories) || !Array.isArray(data.references) || data.references.length > 500) throw Error('Invalid reference library');
  const str = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 2400;
  const list = a => Array.isArray(a) && a.length > 0 && a.length <= 30 && a.every(str);
  const cats = new Set();
  for (const c of data.categories) {
    if (!/^[a-z][a-z0-9-]{1,40}$/.test(c?.id ?? '') || cats.has(c.id) || !str(c.label) || !str(c.need)) throw Error('Invalid category');
    cats.add(c.id);
  }
  const ids = new Set();
  for (const r of data.references) {
    if (!idPattern.test(r?.id ?? '') || ids.has(r.id)) throw Error('Invalid reference identity');
    ids.add(r.id);
    if (!str(r.title) || !str(r.summary) || !cats.has(r.category) || !list(r.useFor) || !list(r.effects)) throw Error(`Unsorted reference ${r.id}`);
    if (r.localFile !== `media/${r.id}.mp4` || (r.contactSheet != null && r.contactSheet !== `media/${r.id}-contact.jpg`)) throw Error(`Invalid media path ${r.id}`);
    if (!/^[a-f0-9]{64}$/.test(r.sha256 ?? '') || ![r.width, r.height, r.fps, r.durationSeconds].every(n => Number.isFinite(n) && n > 0)) throw Error(`Invalid media facts ${r.id}`);
    safeReferenceUrl(r.sourceUrl);
    if (r.tags !== undefined && !(Array.isArray(r.tags) && r.tags.every(str))) throw Error(`Invalid tags ${r.id}`);
  }
  return data;
}
const normalize = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export function searchReferences(data, query = '', category = '') {
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  const label = id => data.categories.find(c => c.id === id)?.label ?? '';
  // whole-word prefix match, so "hat" finds "hạt" but not "chat"
  return data.references.filter(r => {
    if (category && r.category !== category) return false;
    const words = normalize([r.title, r.creator ?? '', r.summary, ...labelWords(label(r.category), query), ...r.useFor, ...r.effects, ...(r.tags ?? [])].join(' ')).split(/[^a-z0-9]+/).filter(Boolean);
    return tokens.every(t => words.some(w => w.startsWith(t)));
  });
}
// One lightbox per page for every library card: a video is fetched only when someone opens it, and closing the
// lightbox drops the source so the download stops. Lists never load videos on their own (2026-10-07).
const lightboxes = new WeakMap();
export function closeVideoLightbox(document) { const d = lightboxes.get(document); if (d?.open) d.close(); }
export function openVideoLightbox(document, { title, meta = '', src, embed = '', errorText = t('Could not play this video.'), detailLabel = '', onDetail = null }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn) => { const b = el('button', text, 'button'); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let dialog = lightboxes.get(document);
  if (!dialog) {
    dialog = el('dialog', undefined, 'zoom-dialog reference-lightbox');
    dialog.addEventListener('close', () => {
      const shown = [...dialog.children], v = dialog.querySelector('video'); if (dialog.open) return; // already showing the next video
      v?.pause?.();
      afterLeave(dialog, () => { if (v) { v.removeAttribute('src'); v.load?.(); } for (const n of shown) n.remove(); });
    });
    // a click on the dimmed backdrop (the dialog box itself, outside its content) closes it
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    document.body.append(dialog); lightboxes.set(document, dialog);
  }
  const head = el('div', undefined, 'dialog-head');
  const text = el('div', undefined, 'reference-lightbox-title');
  const h = el('h2', title); h.id = 'video-lightbox-heading';
  text.append(h); if (meta) text.append(el('p', meta, 'muted'));
  const actions = el('div', undefined, 'button-row');
  if (onDetail) actions.append(button(detailLabel, () => { dialog.close(); onDetail(); }));
  actions.append(closeButton(document, () => dialog.close()));
  head.append(text, actions);
  const stage = el('div', undefined, 'reference-lightbox-stage');
  // an embed (the original post's player page) plays in a frame instead of a <video>
  const video = embed ? el('iframe', undefined, 'reference-lightbox-embed') : el('video', undefined, 'reference-lightbox-video');
  if (embed) { video.src = embed; video.title = 'Video · ' + title; video.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; video.allowFullscreen = true; video.referrerPolicy = 'no-referrer'; stage.append(video); }
  else {
  video.controls = true; video.autoplay = true; video.playsInline = true; video.preload = 'auto'; video.src = src; video.setAttribute('aria-label', 'Video · ' + title);
  video.addEventListener('error', () => { stage.replaceChildren(el('p', errorText, 'reference-lightbox-error')); }, { once: true });
  stage.append(video);
  }
  dialog.setAttribute('aria-labelledby', h.id);
  if (dialog.open) dialog.close();
  dialog.replaceChildren(head, stage);
  dialog.showModal(); video.focus?.();
  return dialog;
}
const duration = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export function referenceBrief(r, data) {
  const cat = dataText(data.categories.find(c => c.id === r.category)?.label), say = values => values.map(itemText);
  return [t('Reference video: {0} ({1})', itemText(r.title), r.id), t('Group: {0}', cat), t('Source: {0}', r.sourceUrl), t('Saved copy: {0}', 'shared/video/references/' + r.localFile), t('Description: {0}', itemText(r.summary)),
    t('Use when: {0}', say(r.useFor).join('; ')), t('Effects:'), ...say(r.effects).map(e => `- ${e}`),
    t('Learn only how it moves. Do not copy the author’s content, colors, logo or signature.')].join('\n');
}

export function createReferenceLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = navigator.clipboard, onNavigate }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, data = null;
  const heading = text => { const h = el('h2', text); h.tabIndex = -1; return h; };
  const label = id => dataText(data.categories.find(c => c.id === id)?.label ?? id);
  function nav(params, delta) { const next = new URLSearchParams(params); for (const [k, v] of Object.entries(delta)) { if (v) next.set(k, v); else next.delete(k); } onNavigate('#' + next.toString()); }
  function dispose() {
    generation++;
    root.querySelectorAll?.('video').forEach(v => v.pause?.());
    closeVideoLightbox(document);
    if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; }
    if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; }
  }
  function poster(r, cls) {
    const img = el('img', undefined, cls); img.src = mediaUrl(r.id, 'sheet'); img.alt = `Contact sheet · ${itemText(r.title)}`; img.loading = 'lazy';
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    return img;
  }
  function categoryFilters(selected, onSelect) {
    const filters = el('div', undefined, sidebar ? 'rail-technique-groups' : 'technique-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', t('Reference video groups'));
    for (const [key, title] of [['', t('All')], ...data.categories.filter(c => data.references.some(r => r.category === c.id)).map(c => [c.id, dataText(c.label)])]) {
      const b = button(title, () => onSelect(key), sidebar ? 'rail-nav-item' : 'button'); b.dataset.group = key;
      b.setAttribute('aria-pressed', String(key === selected));
      if (sidebar) { b.textContent = ''; b.setAttribute('aria-label', title); const label = el('span', title, 'rail-nav-label'); label.title = title; b.append(label, el('span', String(data.references.filter(r => !key || r.category === key).length), 'rail-count')); }
      filters.append(b);
    }
    if (sidebar) { const section = el('section', undefined, 'rail-group-section'); section.append(el('p', t('Grouped by purpose'), 'rail-section-label'), filters); sidebar.replaceChildren(section); }
    return filters;
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    if (sidebar) sidebar.hidden = false;
    root.replaceChildren(skeleton(document, { label: t('Loading references…') })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(referenceEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const loaded = validateReferences(await res.json()); if (request !== generation) return; data = loaded;
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (params.get('ref')) detail(params); else browse(params);
    } catch {
      if (request !== generation) return;
      data = null; root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', t('Could not load a valid reference library. Old content is not shown.'), 'empty'), leadIcon(button(t('Try again'), () => show(params)), 'refresh'));
    }
  }
  function browse(params) {
    const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = t('Search by purpose or effect: glow, particles, 3D, meme…'); search.setAttribute('aria-label', t('Search reference videos'));
    let category = data.categories.some(c => c.id === params.get('group')) ? params.get('group') : '';
    const filters = categoryFilters(category, key => { category = key; update(); });
    const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
    const cards = el('div', undefined, 'reference-grid');
    const hint = el('p');
    function update() {
      const results = searchReferences(data, search.value, category); count.textContent = countText(results.length, data.references.length);
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.group === category));
      hint.textContent = category ? dataText(data.categories.find(c => c.id === category).need) : t('Reference videos sorted by purpose. Learn only how they move. Do not copy the author’s content, colors or signature.');
      cards.replaceChildren();
      for (const r of results) {
        const open = () => nav(params, { ref: r.id, q: search.value, group: category });
        const card = el('article', undefined, 'reference-card');
        // The cover opens the local copy large in a lightbox, without leaving the list; the detail page stays one
        // button away for effects, look and the AI brief.
        const cover = button('', () => openLightbox(r, open), 'reference-cover'); cover.setAttribute('aria-label', t('Play video: {0}', itemText(r.title)));
        cover.append(poster(r, 'reference-cover-img'), el('span', undefined, 'reference-play'));
        const meta = `${label(r.category)} · ${r.width >= r.height ? '16:9' : '9:16'} · ${duration(r.durationSeconds)}${r.look?.theme ? ' · ' + itemText(r.look.theme) : ''}`;
        card.append(cover, el('small', meta), el('h3', itemText(r.title)), el('p', r.creator ?? '', 'muted'), el('p', itemText(r.summary)));
        if (r.tags?.length) { const tags = el('p', undefined, 'reference-tags'); r.tags.slice(0, 6).forEach(tag => tags.append(el('span', itemText(tag)))); card.append(tags); }
        card.append(button(t('Details & effects'), open));
        cards.append(card);
      }
      if (!results.length) cards.append(el('p', t('No videos match. Try a shorter word or clear the filters.'), 'empty'), leadIcon(button(t('Clear search & filters'), () => { search.value = ''; category = ''; update(); }), 'filter-clear'));
    }
    search.addEventListener('input', update);
    if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
    if (!sidebar) root.append(filters);
    root.append(libraryHead(el, hint), cards); update();
  }
  function detail(params) {
    // Two-tone card for the AI handoff (owner 2026-10-15): title and hint in the head, the copy action on the right.
    const handoffCard = (title, hint, action, ...content) => { const card = el('section', undefined, 'ph-card technique-handoff'), head = el('header', undefined, 'ph-card-head'), text = el('div'), actions = el('div', undefined, 'ph-card-actions'), body = el('div', undefined, 'ph-card-body'); text.append(el('h2', title)); if (hint) text.append(el('p', hint, 'ph-card-hint')); actions.append(action); head.append(text, actions); body.append(...content); card.append(head, body); return card; };
    { const back = button(t('All reference videos'), () => nav(params, { ref: '' })); back.dataset.arrow = 'back'; root.append(back); }
    const r = data.references.find(x => x.id === params.get('ref'));
    if (sidebar) categoryFilters(r?.category || '', group => nav(params, { ref: '', group }));
    if (!r) { root.append(heading(t('Reference video not found')), el('p', t('TakeGrain does not show another item in its place.'), 'muted')); return; }
    const head = el('header', undefined, 'technique-detail-head');
    head.append(el('small', `${label(r.category)} · ${r.id} · ${t('saved {0}', r.savedAt ?? '')}`), heading(itemText(r.title)), el('p', `${r.creator ?? ''} · ${r.width}×${r.height} · ${r.fps} fps · ${duration(r.durationSeconds)}`, 'muted'), el('p', itemText(r.summary)));
    root.append(head);
    const stage = el('section', undefined, 'reference-stage');
    const video = el('video', undefined, r.width >= r.height ? 'reference-video wide' : 'reference-video tall');
    video.controls = true; video.preload = 'metadata'; video.playsInline = true; video.src = mediaUrl(r.id, 'video'); video.setAttribute('aria-label', t('Reference video {0}', itemText(r.title)));
    video.addEventListener('error', () => { video.replaceWith(el('p', t('Could not play the saved copy. The file is missing from shared/video/references/media, or this browser does not support its codec. Open the original source below.'), 'empty')); }, { once: true });
    stage.append(video); root.append(stage);
    const cols = el('section', undefined, 'technique-applications');
    const use = el('article'); use.append(el('h3', t('Use when')), list(r.useFor));
    const fx = el('article'); fx.append(el('h3', t('Effects')), list(r.effects));
    const look = el('article'); look.append(el('h3', t('Look & pace')));
    if (r.look) look.append(el('p', t('Color: {0}', itemText(r.look.theme))), el('p', t('Format: {0}', itemText(r.look.format))), el('p', t('Pace: {0}', itemText(r.look.pace))));
    if (r.tags?.length) { const tags = el('p', undefined, 'reference-tags'); r.tags.forEach(tag => tags.append(el('span', itemText(tag)))); look.append(tags); }
    cols.append(use, fx, look); root.append(cols);
    const text = el('textarea'); text.readOnly = true; text.rows = 7; text.value = referenceBrief(r, data); text.setAttribute('aria-label', t('Reference video description for AI'));
    const feedback = el('p', '', 'muted'); feedback.setAttribute('role', 'status');
    const copy = leadIcon(button(t('Copy for AI'), async () => {
      try { await clipboard.writeText(text.value); feedback.textContent = t('Description and effects copied. Paste them into a task when you want to use them.'); }
      catch { feedback.textContent = t('Clipboard not available. Select the text above to copy it.'); text.focus(); text.select(); }
    }, 'button primary'), 'copy');
    root.append(handoffCard(t('Reference for AI'), t('The description and effects of this video. Paste them into a task when you want to use them.'), copy, text, feedback));
    const more = el('details'); more.append(el('summary', t('Source, contact sheet, what we learned')));
    const a = el('a', t('Open the original source')); a.dataset.arrow = 'external'; a.href = safeReferenceUrl(r.sourceUrl); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; const p = el('p'); p.append(a); more.append(p);
    if (r.learned) more.append(el('p', t('What we learned: {0}', itemText(r.learned)), 'muted'));
    if (r.usedBy?.length) more.append(el('p', t('Used by: {0}', r.usedBy.join(', ')), 'muted'));
    if (r.note) more.append(el('p', itemText(r.note), 'muted'));
    if (r.contactSheet) more.append(poster(r, 'reference-sheet'));
    more.append(el('p', t('Source data: {0}. Saved copies stay on this computer. A reference does not give you the right to reuse its images.', referenceSource), 'muted'));
    root.append(more);
  }
  function openLightbox(r, openDetail) {
    root.querySelectorAll?.('video').forEach(v => v.pause?.());
    openVideoLightbox(document, { title: itemText(r.title), meta: `${label(r.category)} · ${r.creator ?? ''} · ${r.width}×${r.height} · ${duration(r.durationSeconds)}`,
      src: mediaUrl(r.id, 'video'), errorText: t('Could not play the copy on this computer (missing file or codec). Open the details to see the original source.'), detailLabel: t('Details & effects'), onDetail: openDetail });
  }
  function list(items) { const ul = el('ul'); items.forEach(s => ul.append(el('li', itemText(s)))); return ul; }
  return { show, dispose };
}
