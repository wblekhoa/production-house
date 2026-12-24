// Platform logos for the posting calendar, read at runtime from WAVE's icon library (Hugeicons, solid, "Brand Logo").
// No logo is copied into this repo: WAVE's USAGE-BOUNDARY keeps one source asset and forbids copying SVGs or adding
// another icon package. Threads and X are not in the library yet (request: companies/design-system/inbox), so the
// calendar keeps its text mark for them. A missing WAVE checkout just means no logos, never an error.
// Interface icons are Iconsax and ship with the app (iconsax-glyphs.mjs), so every copy looks the same.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bold, linear } from './iconsax-glyphs.mjs';

const require = createRequire(import.meta.url);
const { jakPath } = require('../../lib/jak-paths.cjs');

/** Calendar platform id -> Hugeicons Brand Logo name. */
export const brandIconNames = { tiktok: 'tiktok', instagram: 'instagram', 'youtube-shorts': 'youtube', facebook: 'facebook', linkedin: 'linkedin-02' };
/** Interface icon key -> Iconsax glyph (iconsax-glyphs.mjs). Only these keys are ever served, so a copy without WAVE shows them all. */
export const uiIconNames = {
  // Interface glyphs: chevron, arrows, external link, play, close, the menu's fold toggle.
  'chevron-right': 'arrow-right-02', 'arrow-left': 'arrow-left-01', 'arrow-right': 'arrow-right-01', external: 'export-arrow-02', play: 'play', close: 'add', more: '3-dots-more', fold: 'arrow-up-02', unfold: 'arrow-down-02', 'select-arrow': 'arrow-down-02',
  // Main menu: one icon per item. These also carry a bold twin for the page you are on.
  explore: 'discover', stock: 'box', video: 'video', calendar: 'calendar', bookmark: 'bookmark', brush: 'brush', laptop: 'monitor', music: 'music', film: 'video-vertical', book: 'book-open', folder: 'folder', chart: 'chart-square',
  // Buttons: one icon per meaning, set with `leadIcon()` in projector/ui-states.mjs.
  search: 'search', plus: 'add', check: 'tick-circle', trash: 'trash', refresh: 'refresh-arrow-01', mix: 'blend', download: 'import-arrow-01', edit: 'edit-2', zoom: 'search-zoom-in-1', 'filter-clear': 'filter-remove', copy: 'copy', link: 'link-2', note: 'message-edit',
  // Posts and the calendar.
  caption: 'textalign-left', hashtag: 'hashtag', duplicate: 'copy', 'same-day': 'calendar-2', 'too-many': 'calendar-2', 'off-hours': 'clock', failed: 'danger', overdue: 'clock',
  // Owner to-dos on a video card (MF-STA-004), keys named in projector/status.mjs.
  'plan-error': 'note-remove', stuck: 'pause', 'queue-full': 'timer', 'watch-render': 'play-circle', 'approve-posts': 'task-square', question: 'message-question', 'no-plan': 'calendar-remove', 'campaign-ending': 'notification-status', unconfirmed: 'refresh-arrow-02',
  // Counts shown as icon + number, keys named in projector/ui-states.mjs `METRIC_WORDS`.
  views: 'eye', likes: 'heart', comments: 'message-text',
  // Empty states.
  'empty-inbox': 'archive', 'empty-search': 'search', 'empty-runs': 'play-circle', 'empty-checks': 'task',
};
/** Keys that also exist as `<key>-bold`: the menu shows it on the current page. */
export const selectedIcons = ['explore', 'stock', 'video', 'calendar', 'bookmark', 'brush', 'laptop', 'music', 'film', 'book', 'folder', 'chart'];
const LIBRARY = 'packages/icons-library';
const STYLE = 'solid';
// The pack is our own vendored file, but it is served as an image: refuse anything that is not plain vector markup.
const unsafeSvg = /<script|<foreignObject|\son[a-z]+\s*=|javascript:|<!ENTITY|<iframe|<image/i;

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

/** Map key -> SVG text for every key the library has. Empty map when WAVE or the pack is not available. */
export function loadBrandIcons({ waveRoot = jakPath('wave', { env: 'WAVE_ROOT' }), names = brandIconNames, category = 'Brand Logo' } = {}) {
  const icons = new Map();
  if (!waveRoot) return icons;
  const root = path.join(waveRoot, LIBRARY);
  let index;
  try { index = readJson(path.join(root, 'libraries/hugeicons/_index.json')); } catch { return icons; }
  const packs = new Map();
  for (const [platform, name] of Object.entries(names)) {
    const entry = (index.icons ?? []).find(i => String(i.name).trim() === name && i.style === STYLE && (!category || i.category === category));
    if (!entry || typeof entry.pack !== 'string' || !/^packs\/hugeicons\/solid\/[a-z0-9-]+\.json$/.test(entry.pack)) continue;
    try {
      if (!packs.has(entry.pack)) packs.set(entry.pack, readJson(path.join(root, entry.pack)));
      const svg = packs.get(entry.pack)[entry.id];
      if (typeof svg === 'string' && /^\s*<svg[\s>]/.test(svg) && svg.length < 20000 && !unsafeSvg.test(svg)) icons.set(platform, svg.trim());
    } catch { /* unreadable pack: that platform keeps its text mark */ }
  }
  return icons;
}

// Icons are painted as masks, so their own colour does not show. These few are plain pictures and carry one.
const painted = { 'select-arrow': '#2B3138', 'empty-inbox': '#64748b', 'empty-search': '#64748b', 'empty-runs': '#64748b', 'empty-checks': '#64748b' };
const handle = 'M22 22L20 20';
const shape = (key, glyph) => {
  if (key === 'close') return `<g transform="translate(12 12) rotate(45) scale(1.3) translate(-12 -12)">${glyph.replaceAll('"1.5"', '"1.25"')}</g>`; // the free set has no bare cross
  if (key === 'play') return glyph.replace('<path ', '<path fill="#000" '); // solid, so it reads on top of a picture
  // Iconsax draws the lens almost edge to edge; at 16px its handle vanishes, so the lens is smaller and the handle longer.
  if (glyph.includes(handle)) glyph = `<g transform="translate(2 2) scale(.85) translate(-2 -2)">${glyph.replace(/<path [^>]*M22 22L20 20[^>]*>/, '')}</g><path d="M22 22L15.8 15.8" stroke="#000" stroke-width="1.5" stroke-linecap="round"/>`;
  return painted[key] ? glyph.replaceAll('#000', painted[key]) : glyph;
};
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">${body}</svg>`;
/** Every interface icon, linear, plus the bold twins of the menu. */
export function loadUiIcons() {
  return new Map([
    ...Object.entries(uiIconNames).map(([key, name]) => [key, svg(shape(key, linear[name]))]),
    ...selectedIcons.map(key => [key + '-bold', svg(bold[uiIconNames[key]])]),
  ]);
}
