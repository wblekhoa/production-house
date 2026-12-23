// Loading skeleton for PH pages (owner 2026-11-10: loading and empty states get a fitting skeleton, never a bare line of
// text on an empty page). The skeleton draws the shape the page will have (head strip, chips, card grid / rows / week),
// so nothing jumps when the data lands. The loading sentence stays for screen readers only.
import { t, plural, bothWays } from './i18n.mjs';

export const SKELETON_LAYOUTS = ['grid', 'rows', 'week'];

export function skeleton(document, { label, layout = 'grid', count } = {}) {
  const el = (cls, tag = 'div') => { const n = document.createElement(tag); n.className = cls; return n; };
  const kind = SKELETON_LAYOUTS.includes(layout) ? layout : 'grid';
  const root = el(`ph-skeleton ph-skeleton-${kind}`, 'section');
  root.setAttribute('role', 'status'); root.setAttribute('aria-live', 'polite');
  const say = el('sr-only', 'p'); say.textContent = label || t('Loading…'); root.append(say);
  const bars = (parent, ...widths) => { for (const w of widths) { const b = el('ph-skel-bar'); if (b.style) b.style.width = w; b.setAttribute('aria-hidden', 'true'); parent.append(b); } };
  const head = el('ph-skel-head'); head.setAttribute('aria-hidden', 'true'); bars(head, '180px', 'min(520px, 70%)'); root.append(head);
  const chips = el('ph-skel-chips'); chips.setAttribute('aria-hidden', 'true');
  for (const w of ['96px', '120px', '84px', '132px']) { const c = el('ph-skel-chip'); if (c.style) c.style.width = w; chips.append(c); }
  const body = el('ph-skel-body'); body.setAttribute('aria-hidden', 'true');
  if (kind === 'grid') {
    root.append(chips);
    for (let i = 0; i < (count ?? 8); i++) { const card = el('ph-skel-card'); card.append(el('ph-skel-media')); bars(card, '72%', '44%'); body.append(card); }
  } else if (kind === 'rows') {
    for (let i = 0; i < (count ?? 8); i++) { const row = el('ph-skel-row'); bars(row, `${40 + ((i * 17) % 35)}%`, '18%'); body.append(row); }
  } else {
    root.append(chips);
    for (let i = 0; i < 7; i++) { const day = el('ph-skel-day'); bars(day, '40%'); const n = (i * 5) % 3; for (let k = 0; k <= n; k++) day.append(el('ph-skel-post')); body.append(day); }
  }
  root.append(body);
  return root;
}

const normalize = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Smart picker (owner 2026-11-10): one dropdown that adapts to its content. A short list is a plain list; from
// PICKER_SEARCH_FROM items it gains a search box; items that carry more than one `group` get group headings.
export const PICKER_SEARCH_FROM = 9;
export function pickerRows(items, query = '', { searchFrom = PICKER_SEARCH_FROM } = {}) {
  const all = Array.isArray(items) ? items.filter(i => i && typeof i.key === 'string' && i.key) : [];
  const q = normalize(query).trim();
  const hits = q ? all.filter(i => normalize([...bothWays(i.title), ...bothWays(i.group)].join(' ')).includes(q)) : all;
  const grouped = new Set(all.map(i => i.group || '')).size > 1;
  if (!grouped) return { search: all.length >= searchFrom, grouped, rows: hits, count: hits.length, total: all.length };
  const groups = new Map();
  for (const i of hits) { const g = i.group || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); }
  const rows = [...groups].flatMap(([g, list]) => [{ heading: g || t('Other||group'), count: list.length }, ...list]);
  return { search: all.length >= searchFrom, grouped, rows, count: hits.length, total: all.length };
}
let pickerSeq = 0;
const openPickers = new Set();
/** Close any picker panel still open (a page calls this when it is torn down; the panel lives on document.body). */
export function closePickers() { for (const close of [...openPickers]) close(false); }
// A filter picker passes `current` (the key now chosen): the open list marks it and starts on it, and the page shows the
// choice with `setLabel`. Rows may carry `meta` (a count) shown on the right. Keys must be non-empty ("all" gets its own key).
export function createPicker({ document, label, ariaLabel = label, items = () => [], onPick = () => {}, current = () => undefined }) {
  const win = document.defaultView, id = `ph-picker-${++pickerSeq}`;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const wrap = el('span', undefined, 'ph-picker');
  const trigger = el('button', label, 'button ph-picker-button'); trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'listbox'); trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-label', ariaLabel);
  const panel = el('div', undefined, 'ph-picker-panel'); panel.hidden = true;
  const search = el('input', undefined, 'ph-picker-search'); search.type = 'search'; search.autocomplete = 'off'; search.setAttribute('aria-controls', id);
  const list = el('div', undefined, 'ph-picker-list'); list.id = id; list.tabIndex = -1; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', ariaLabel);
  const empty = el('p', t('No matches.'), 'ph-picker-empty'); empty.hidden = true;
  panel.append(search, list, empty); wrap.append(trigger);
  let all = [], options = [], active = -1, typed = '', typedAt = 0;
  const holder = () => (search.hidden ? list : search);
  function setActive(index, scroll = true) {
    options[active]?.removeAttribute('data-active'); options[active]?.setAttribute('aria-selected', 'false');
    active = options.length ? Math.max(0, Math.min(index, options.length - 1)) : -1;
    const now = options[active];
    if (!now) { holder().removeAttribute('aria-activedescendant'); return; }
    now.dataset.active = ''; now.setAttribute('aria-selected', 'true'); holder().setAttribute('aria-activedescendant', now.id);
    if (scroll) now.scrollIntoView?.({ block: 'nearest' });
  }
  function pick(key) { close(true); onPick(key); }
  function render() {
    const view = pickerRows(all, search.value);
    search.hidden = !view.search; search.placeholder = t('Search {0} items', view.total); search.setAttribute('aria-label', search.placeholder);
    list.replaceChildren(); options = []; active = -1;
    let into = list, start = 0;
    for (const row of view.rows) {
      if (row.heading !== undefined) {
        into = el('div', undefined, 'ph-picker-group'); into.setAttribute('role', 'group'); into.setAttribute('aria-label', row.heading);
        const head = el('div', undefined, 'ph-picker-heading'); head.setAttribute('role', 'presentation'); head.append(el('span', row.heading), el('span', String(row.count), 'ph-picker-count'));
        into.append(head); list.append(into); continue;
      }
      const option = el('div', row.title, 'ph-picker-option'); if (row.meta !== undefined) option.append(el('span', String(row.meta), 'ph-picker-meta'));
      if (row.key === current()) { option.dataset.current = ''; start = options.length; }
      option.id = `${id}-${options.length}`; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
      const index = options.length;
      option.addEventListener('mousemove', () => { if (active !== index) setActive(index, false); });
      option.addEventListener('click', () => pick(row.key));
      option.dataset.key = row.key; options.push(option); into.append(option);
    }
    empty.hidden = view.count > 0; list.hidden = view.count === 0;
    list.scrollTop = 0; setActive(search.value ? 0 : start, !search.value && start > 0);
  }
  // Fixed to the window, on the side of the button with more room, never taller than that room.
  function place() {
    const box = trigger.getBoundingClientRect(), edge = 8, gap = 6;
    const above = box.top - edge - gap, below = win.innerHeight - box.bottom - edge - gap;
    const up = below < 280 && above > below;
    const width = Math.min(Math.max(box.width, 340), win.innerWidth - edge * 2);
    panel.style.width = `${Math.round(width)}px`; panel.style.maxHeight = `${Math.round(Math.max(120, Math.min(440, up ? above : below)))}px`;
    panel.style.left = `${Math.round(Math.min(Math.max(edge, box.left), win.innerWidth - width - edge))}px`;
    panel.style.top = up ? 'auto' : `${Math.round(box.bottom + gap)}px`; panel.style.bottom = up ? `${Math.round(win.innerHeight - box.top + gap)}px` : 'auto';
    panel.dataset.side = up ? 'up' : 'down';
  }
  const outside = event => { if (!panel.contains(event.target) && !wrap.contains(event.target)) close(false); };
  const moved = event => { if (event.type === 'resize' || !panel.contains(event.target)) close(false); };
  function open() {
    all = items(); search.value = ''; typed = '';
    document.body.append(panel); panel.hidden = false; trigger.setAttribute('aria-expanded', 'true');
    place(); render(); holder().focus({ preventScroll: true }); openPickers.add(close);
    document.addEventListener('mousedown', outside, true); win.addEventListener('resize', moved); win.addEventListener('scroll', moved, true);
  }
  function close(refocus) {
    if (panel.hidden) return;
    panel.hidden = true; afterLeave(panel, () => { if (panel.hidden) panel.remove(); }); trigger.setAttribute('aria-expanded', 'false'); openPickers.delete(close);
    document.removeEventListener('mousedown', outside, true); win.removeEventListener('resize', moved); win.removeEventListener('scroll', moved, true);
    if (refocus) trigger.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', () => (panel.hidden ? open() : close(true)));
  trigger.addEventListener('keydown', event => { if (panel.hidden && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); open(); } });
  search.addEventListener('input', render);
  panel.addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
    if (step) { event.preventDefault(); setActive(active + step); return; }
    if (event.key === 'Home' || event.key === 'End') { if (!search.hidden && search.value) return; event.preventDefault(); setActive(event.key === 'Home' ? 0 : options.length - 1); return; }
    if (event.key === 'Enter') { event.preventDefault(); const key = options[active]?.dataset.key; if (key) pick(key); return; }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === 'Tab') { close(true); return; }
    // No search box (short list): typing jumps to the first title that starts with the typed letters, as a native list does.
    if (search.hidden && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now(); typed = (now - typedAt > 700 ? '' : typed) + normalize(event.key); typedAt = now;
      const hit = options.findIndex(o => normalize(o.textContent).startsWith(typed));
      if (hit >= 0) setActive(hit);
    }
  });
  const setLabel = text => { trigger.textContent = text; trigger.setAttribute('aria-label', `${ariaLabel}: ${text}`); };
  // `wrap.picker` is the seam tests and the page use to read the rows and choose one without the panel.
  const api = { root: wrap, trigger, panel, open, close, setLabel, ariaLabel, items, choose: key => onPick(key) };
  wrap.picker = api;
  return api;
}

// Rail checkbox group (owner 2026-11-10 "check box cho nhu cầu và cho các tag"; Âm thanh joined it the same day, "đồng bộ
// với các trang khác"): one fieldset per facet in the left rail, ticks in a group match any of them, "Bỏ chọn" clears it.
// The page keeps the order fixed and only refreshes counts, so a row never moves under the pointer.
// `open` (optional, owner 2026-11-11 "expand/collapse các đầu mục filter"): a boolean makes the legend a toggle button with
// the WAVE chevron; a closed group keeps its ticks and names how many are on. `onToggle(open)` lets the page remember it.
export function createCheckGroup(document, { legend, entries, selected, onChange, open, onToggle }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const fs = el('fieldset', undefined, 'catalog-filter-group knowledge-filter-group'), lg = el('legend');
  const clear = el('button', t('Clear||ticks'), 'knowledge-filter-clear'); clear.type = 'button';
  clear.addEventListener('click', () => { selected.clear(); for (const r of rows) r.input.checked = false; sync(); onChange(); });
  const collapsible = typeof open === 'boolean';
  const head = collapsible ? el('button', undefined, 'filter-group-toggle') : el('span', legend);
  let isOpen = open !== false;
  const sync = () => {
    if (!collapsible) return;
    head.textContent = !isOpen && selected.size ? `${legend} · ${selected.size}` : legend;
    head.setAttribute('aria-expanded', String(isOpen));
    for (const r of rows) r.row.hidden = !isOpen;
    clear.hidden = !selected.size; // a folding rail stays quiet: "Bỏ chọn" only when something is ticked
  };
  if (collapsible) {
    head.type = 'button';
    head.addEventListener('click', () => { foldHeight(fs, () => { isOpen = !isOpen; sync(); }); onToggle?.(isOpen); });
  }
  lg.append(head, clear); fs.append(lg);
  const rows = entries.map(([id, label]) => {
    const row = el('label', undefined, 'catalog-filter-option'), input = el('input'), n = el('span', '', 'rail-count');
    input.type = 'checkbox'; input.value = id; input.checked = selected.has(id);
    input.addEventListener('change', () => { if (input.checked) selected.add(id); else selected.delete(id); sync(); onChange(); });
    // one line, the full name on hover (owner 2026-11-10)
    const name = el('span', label, 'knowledge-filter-label'); name.title = label;
    row.append(input, name, n); fs.append(row);
    return { id, row, input, n };
  });
  fs.hidden = !rows.length; // a facet with no values shows no empty group
  sync();
  return { fs, rows, clear };
}

// Counts as icon + number (owner 2026-11-13: "đổi text lượt xem, like thành dạng icon + số"). The words leave the screen
// but stay as the hover title and the accessible name, with the exact number. `icons` = the icon keys the server can
// serve (ui-icons.json): a key that is not there keeps its words, so a missing icon library never leaves a bare number.
// Without `icons` the icon is assumed, like the other glyphs of that page (post detail, Showcase detail; the video's post
// rows before the catalog has read the icon list): there a missing library leaves the number with its title only. A count that is null or undefined is left out.
export const METRIC_WORDS = { views: ['{0} view', '{0} views'], likes: ['{0} like', '{0} likes'], comments: ['{0} comment', '{0} comments'] };
export const compactCount = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.0', '')}K` : String(n));
export function metricRow(document, counts, { icons = null } = {}) {
  const row = document.createElement('span'); row.className = 'ph-metrics';
  for (const [key, value] of Object.entries(counts ?? {})) {
    if (value === null || value === undefined || !METRIC_WORDS[key]) continue;
    const n = Number(value) || 0, words = plural(n, ...METRIC_WORDS[key]);
    const item = document.createElement('span'); item.className = 'ph-metric'; item.dataset.metric = key;
    if (icons && !icons.has(key)) { item.textContent = t(METRIC_WORDS[key][n === 1 ? 0 : 1], compactCount(n)); row.append(item); continue; }
    item.setAttribute('role', 'img'); item.setAttribute('aria-label', words); item.title = words;
    const icon = document.createElement('span'); icon.className = 'ph-icon'; icon.dataset.icon = key; icon.setAttribute('aria-hidden', 'true');
    const number = document.createElement('span'); number.textContent = compactCount(n);
    item.append(icon, number); row.append(item);
  }
  return row;
}

/** Icon before a button's words. An attribute, not a child, so code that rewrites the label ("Copied") keeps the icon. */
export const leadIcon = (node, key) => { node.dataset.lead = key; return node; };
/** The one way to close a dialog or panel: an icon, named for screen readers (owner 2026-12-23).
 *  No title: the dialog focuses this button first, and the tip would cover the glyph on every open. */
export function closeButton(document, onClose, label = t('Close')) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ph-close';
  b.setAttribute('aria-label', label); b.addEventListener('click', onClose);
  return b;
}

/* Motion that CSS cannot do alone. Durations come from the --ph-* tokens. Each helper makes its change at once and only
 * dresses it: without layout (tests) or with reduced motion, the change is all that happens. */
const canMove = node => Boolean(node?.animate && node.ownerDocument?.defaultView?.matchMedia && !node.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches);
const token = (node, name) => node.ownerDocument.defaultView.getComputedStyle(node.ownerDocument.documentElement).getPropertyValue(name).trim();
function timing(node, duration, easing) {
  return { duration: parseFloat(token(node, duration)) || 200, easing: token(node, easing) || 'ease' };
}
/** Runs fn once a closed panel has finished leaving. A timer, not transitionend, which never fires under reduced motion. */
export function afterLeave(node, fn) { if (canMove(node)) node.ownerDocument.defaultView.setTimeout(fn, (parseFloat(token(node, '--ph-leave')) || 150) + 50); else fn(); }
/** Slides a box to the height that change() gives it; its rows are only covered or uncovered. */
const folds = new WeakMap();
export function foldHeight(box, change) {
  if (!canMove(box)) { change(); return; }
  const size = () => { const s = box.ownerDocument.defaultView.getComputedStyle(box); return { height: `${box.getBoundingClientRect().height}px`, marginBottom: s.marginBottom }; };
  const from = size(); folds.get(box)?.cancel(); delete box.dataset.folding;
  change();
  const to = size(); box.dataset.folding = '';
  const run = box.animate([{ ...from, overflow: 'clip' }, { ...to, overflow: 'clip' }], timing(box, '--ph-normal', '--ph-ease'));
  folds.set(box, run);
  run.onfinish = () => { delete box.dataset.folding; };
}
/** The menu folds from a list to a grid of icons: every icon travels to its new place while the box resizes around it. */
const glides = new WeakMap();
export function glideMenu(box, change) {
  if (!canMove(box)) { change(); return; }
  const win = box.ownerDocument.defaultView, parts = () => [...box.querySelectorAll('.rail-section-label, .studio-nav-toggle, .rail-nav-item')].filter(n => n.getClientRects().length);
  // an item's box changes width between the two layouts, so follow its icon: centred when folded, at the start when open
  const spot = n => {
    const r = n.getBoundingClientRect(), s = win.getComputedStyle(n);
    return { x: s.justifyContent === 'center' ? r.left + r.width / 2 - 9 : r.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth), y: r.top + r.height / 2 };
  };
  const nameOf = n => { const t = n.querySelector('.rail-nav-text, .rail-nav-label'); return t?.getClientRects().length ? t : null; };
  const seen = n => ({ ...spot(n), wide: n.getBoundingClientRect().width, named: Boolean(nameOf(n)) });
  const was = new Map(parts().map(n => [n, seen(n)])), h0 = box.getBoundingClientRect().height;
  for (const a of glides.get(box) ?? []) a.cancel();
  change();
  const move = timing(box, '--ph-slow', '--ph-ease-soft'), now = parts().map(n => [n, seen(n)]), h1 = box.getBoundingClientRect().height;
  const runs = [box.animate([{ height: `${h0}px`, overflow: 'clip' }, { height: `${h1}px`, overflow: 'clip' }], move)];
  for (const [n, to] of now) {
    const from = was.get(n);
    // words come last, once the icons have parted; the picked item's fill fades in where its size has changed
    const late = [{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }];
    if (!from) { runs.push(n.animate(late, { ...move, easing: 'linear' })); continue; }
    runs.push(n.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }], move));
    if (from.wide !== to.wide && n.getAttribute('aria-pressed') === 'true') runs.push(n.animate([{ backgroundColor: 'transparent' }, {}], { ...move, easing: 'linear' }));
    if (!from.named && to.named) runs.push(nameOf(n).animate(late, { ...move, easing: 'linear' }));
  }
  glides.set(box, runs);
}
/** A picture fades in the first time its file arrives; a list redrawn by a filter shows it at once. */
export function fadePictures(document) {
  const seen = new Set();
  document.addEventListener('load', event => {
    const img = event.target;
    if (img?.tagName !== 'IMG' || seen.has(img.currentSrc)) return;
    seen.add(img.currentSrc);
    if (canMove(img)) img.animate([{ opacity: 0 }, {}], timing(img, '--ph-normal', '--ph-ease'));
  }, true);
}

/** The filter strip that stays on top while a library scrolls: tells the page its height (group names stop under it),
 *  shows an arrow where chips run past the edge, takes a filter picked mid-list back to where the list starts, and marks
 *  the bar and the group name that are pinned right now, so they can be drawn as one sheet. */
export function pinBar(bar, row) {
  const document = bar.ownerDocument, win = document?.defaultView;
  if (!win?.ResizeObserver) return () => {};
  const behavior = () => (canMove(row) ? 'smooth' : 'instant');
  const moves = ['start', 'end'].map(to => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'knowledge-bar-move'; b.dataset.to = to; b.hidden = true;
    b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); // for the pointer only: Tab brings each chip into view
    b.addEventListener('click', () => row.scrollBy({ left: (to === 'end' ? 1 : -1) * row.clientWidth * .7, behavior: behavior() }));
    return b;
  });
  bar.append(...moves);
  const edges = () => {
    const more = { start: row.scrollLeft > 1, end: row.scrollLeft + row.clientWidth < row.scrollWidth - 1 };
    for (const b of moves) { b.hidden = !more[b.dataset.to]; bar.toggleAttribute('data-more-' + b.dataset.to, more[b.dataset.to]); }
  };
  // the row's own scroll, never scrollIntoView, which could move the page
  const reveal = (chip, how) => {
    if (!chip) return;
    const c = chip.getBoundingClientRect(), r = row.getBoundingClientRect(), fade = parseFloat(win.getComputedStyle(row).getPropertyValue('--fade')) || 0;
    if (c.left < r.left + fade || c.right > r.right - fade) row.scrollBy({ left: c.left + c.width / 2 - r.left - r.width / 2, behavior: how });
  };
  row.addEventListener('scroll', edges, { passive: true });
  // keyboard focus only: moving the row under a pressed pointer would lose the click
  row.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) reveal(event.target, 'instant'); });
  row.addEventListener('click', event => {
    const chip = event.target.closest('button'); if (!chip) return;
    reveal(chip, behavior());
    bar.style.position = 'static'; const start = bar.getBoundingClientRect().top; bar.style.position = '';
    if (start < 0) win.scrollBy({ top: start, behavior: 'instant' });
    pinned(); // the list was redrawn with new group names
  });
  const pinned = () => {
    const box = bar.getBoundingClientRect(), stuck = box.height > 0 && box.top <= .5 && win.scrollY > 0;
    let named = false;
    for (const h of bar.parentElement?.querySelectorAll('.knowledge-group > h3') ?? []) {
      const r = h.getBoundingClientRect(), on = stuck && r.height > 0 && r.top <= box.bottom + .5 && r.bottom > box.bottom;
      h.toggleAttribute('data-pinned', on); named ||= on;
    }
    bar.toggleAttribute('data-pinned', stuck); bar.toggleAttribute('data-named', named);
  };
  win.addEventListener('scroll', pinned, { passive: true });
  let first = true;
  const size = new win.ResizeObserver(() => {
    if (!bar.isConnected) return;
    bar.parentElement.style.setProperty('--anchor-top', bar.getBoundingClientRect().height + 'px'); edges(); pinned();
    if (first && row.clientWidth) { first = false; reveal(row.querySelector('[aria-pressed="true"]'), 'instant'); }
  });
  size.observe(bar, { box: 'border-box' }); size.observe(row); size.observe(bar.parentElement); // the page grows and shrinks with search and filters
  return () => { size.disconnect(); win.removeEventListener('scroll', pinned); };
}
/** A group's name with its count, quieter, beside it. */
export function groupTitle(document, name, count) {
  const h = document.createElement('h3'), n = document.createElement('span');
  h.textContent = name; n.textContent = count; h.append(' ', n);
  return h;
}
