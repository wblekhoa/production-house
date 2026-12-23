// Platform logos for the posting calendar, read at runtime from WAVE's icon library (Hugeicons, solid, "Brand Logo").
// Nothing is copied into media-forge: WAVE's USAGE-BOUNDARY keeps one source asset and forbids copying SVGs or adding
// another icon package. Threads and X are not in the library yet (request: companies/design-system/inbox), so the
// calendar keeps its text mark for them. A missing WAVE checkout just means no logos, never an error.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { jakPath } = require('../../lib/jak-paths.cjs');

/** Calendar platform id -> Hugeicons Brand Logo name. */
export const brandIconNames = { tiktok: 'tiktok', instagram: 'instagram', 'youtube-shorts': 'youtube', facebook: 'facebook', linkedin: 'linkedin-02' };
/** PH UI icon key -> Hugeicons name (any category, solid). Only these keys are ever served. */
export const uiIconNames = { failed: 'alert-02', overdue: 'clock-01', duplicate: 'copy-02', copy: 'copy-02', 'same-day': 'calendar-03', 'too-many': 'calendar-03', 'off-hours': 'time-04', video: 'video-01',
  // Interface glyphs (owner 2026-10-15): disclosure/row chevron, arrows, external link, play, close.
  'chevron-right': 'arrow-right-01-round', 'arrow-left': 'arrow-left-02-round', 'arrow-right': 'arrow-right-02-round',
  caption: 'text-align-left', hashtag: 'tag-01', external: 'arrow-up-right-01-round', play: 'play', close: 'multiplication-sign', folder: 'folder-open',
  // Studio menu (owner 2026-11-10): one icon per main menu item, plus the fold toggle.
  calendar: 'calendar-03', bookmark: 'bookmark-02', brush: 'paint-brush-02', laptop: 'laptop', music: 'music-note-01', film: 'film-02', book: 'book-open-01', fold: 'unfold-less-round', unfold: 'unfold-more-round', more: 'more-horizontal',
  // Library chip bar (owner 2026-11-10): "Lưu link" opens the paste dialog.
  link: 'link-01',
  // Feedback basket (MF-PUB-045): the note button on a video card.
  note: 'bubble-chat-edit',
  // Owner to-dos on a video card (MF-STA-004, owner 2026-11-11): one icon per to-do, keys named in projector/status.mjs.
  // "Bài gửi lỗi" reuses `failed` and "quá giờ hẹn, chưa đăng" reuses `overdue`.
  'plan-error': 'file-not-found', stuck: 'pause', 'queue-full': 'hourglass', 'watch-render': 'play-circle', 'approve-posts': 'task-done-01',
  question: 'bubble-chat-question', 'no-plan': 'calendar-remove-01', 'campaign-ending': 'megaphone-01', unconfirmed: 'reload',
  // Counts shown as icon + number (owner 2026-11-13), keys named in projector/ui-states.mjs `METRIC_WORDS`.
  views: 'view', likes: 'favourite', comments: 'comment-01',
  // Action buttons (owner 2026-12-23): one icon per meaning, set with `leadIcon()` in projector/ui-states.mjs.
  search: 'search-02', plus: 'add-01', check: 'tick-02', trash: 'delete-02', refresh: 'refresh', mix: 'blend', download: 'download-04', edit: 'edit-02', zoom: 'zoom-in-area', 'filter-clear': 'filter-remove' };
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

const line = (d, width = 2.2) => `<path fill="none" stroke="#000" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const fill = d => `<path fill-rule="evenodd" d="${d}"/>`;
// Drawn here so a copy without WAVE (the public demo) still shows every icon; an icon-only button must never be blank.
const drawnIcons = {
  explore: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.9 5.1-2.9 6.9-6.9 2.9 2.9-6.9 6.9-2.9Z"/>',
  stock: '<path d="M4 3h3.5v18H4zM9 3h3.5v18H9zM14.2 4.1l3.4-.9 4 17-3.4.9z"/>',
  laptop: '<path fill-rule="evenodd" d="M5 4h14a1 1 0 0 1 1 1v11H4V5a1 1 0 0 1 1-1Zm1 2v8h12V6H6ZM2 17.5h20v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>',
  chart: '<path fill-rule="evenodd" d="M4 13h4v7H4zM10 4h4v16h-4zM16 9h4v11h-4z"/>',
  fold: line('m8 4 4 4 4-4M8 20l4-4 4 4'),
  unfold: line('m8 8 4-4 4 4M8 16l4 4 4-4'),
  video: fill('M4 5h10a2 2 0 0 1 2 2v2.6L21.5 6v12L16 14.4V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z'),
  calendar: line('M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4'),
  bookmark: fill('M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z'),
  brush: line('M20 4 10.5 13.5M9 14c-3 0-3 3.5-5.5 5 3.5 1.5 8 .5 8-2.8'),
  music: line('M9 17.5V5l11-2v12.5M9 17.5a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0ZM20 15.5a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0Z'),
  film: line('M4 4h16v16H4zM8.5 4v16M15.5 4v16M4 9h4.5M4 15h4.5M15.5 9H20M15.5 15H20', 1.8),
  book: line('M12 6.5C9.5 4.8 6.5 4.5 3 5v13.5c3.5-.5 6.5-.2 9 1.5 2.5-1.7 5.5-2 9-1.5V5c-3.5-.5-6.5-.2-9 1.5Zm0 0V20'),
  link: line('m10 14 4-4M8.5 11 6 13.5a3.5 3.5 0 0 0 5 5L13.5 16M10.5 8 13 5.5a3.5 3.5 0 0 1 5 5L15.5 13'),
  note: line('M4 5h16v11h-8l-4.5 4v-4H4zM8 10.5h8'),
  copy: line('M9 9h11v11H9zM5.5 15H4V4h11v1.5'),
  folder: line('M3 6h6l2 2.5h10V19H3z'),
  close: line('M6 6l12 12M18 6 6 18', 2.6),
  play: fill('M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z'),
  external: line('M7 17 17 7M8.5 7H17v8.5'),
  more: line('M5 12h.01M12 12h.01M19 12h.01', 3.6),
  'arrow-left': line('M20 12H4M10.5 5.5 4 12l6.5 6.5'),
  'arrow-right': line('M4 12h16M13.5 5.5 20 12l-6.5 6.5'),
  'chevron-right': line('m9 5 7 7-7 7'),
  search: line('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 20.5 20.5', 2.4),
  plus: line('M12 5v14M5 12h14', 2.6),
  check: line('m5 12.5 4.5 4.5L19 7.5', 2.6),
  trash: line('M4 6.5h16M9 6.5V4h6v2.5M6 6.5 7 20h10l1-13.5M10 11v5M14 11v5', 2),
  refresh: line('M19.5 12a7.5 7.5 0 1 1-2.3-5.4L19.5 9M19.5 4v5h-5'),
  mix: line('M15 9.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0ZM20 14.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z'),
  download: line('M12 4v11M7 10.5 12 15.5l5-5M4.5 20h15'),
  edit: line('M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19 4 20Z'),
  zoom: line('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 20.5 20.5M10.5 8v5M8 10.5h5'),
  'filter-clear': line('M3 5h15l-6 7v7l-3-2v-5zM16 14.5l5 5M21 14.5l-5 5'),
};
/** PH interface icons that need no WAVE checkout: the base every page can count on. */
export function loadUiIcons() {
  return new Map(Object.entries(drawnIcons).map(([key, shape]) => [key, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${shape}</svg>`]));
}
