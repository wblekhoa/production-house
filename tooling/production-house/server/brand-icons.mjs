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
  views: 'view', likes: 'favourite', comments: 'comment-01' };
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

/** PH interface icons (warning, clock, …) from the same library and rules. */
export function loadUiIcons() { return new Map([["explore","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill-rule=\"evenodd\" d=\"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.9 5.1-2.9 6.9-6.9 2.9 2.9-6.9 6.9-2.9Z\"/></svg>"],["stock","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path d=\"M4 3h3.5v18H4zM9 3h3.5v18H9zM14.2 4.1l3.4-.9 4 17-3.4.9z\"/></svg>"],["fold","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">‹</text></svg>"],["unfold","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">›</text></svg>"],["video","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">▶</text></svg>"],["calendar","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">▦</text></svg>"],["bookmark","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">⚑</text></svg>"],["brush","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">✎</text></svg>"],["laptop","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill-rule=\"evenodd\" d=\"M5 4h14a1 1 0 0 1 1 1v11H4V5a1 1 0 0 1 1-1Zm1 2v8h12V6H6ZM2 17.5h20v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z\"/></svg>"],["chart","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill-rule=\"evenodd\" d=\"M4 13h4v7H4zM10 4h4v16h-4zM16 9h4v11h-4z\"/></svg>"],["music","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">♫</text></svg>"],["film","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">▤</text></svg>"],["book","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">☷</text></svg>"],["link","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">↗</text></svg>"],["note","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">✎</text></svg>"],["copy","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">⧉</text></svg>"],["folder","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">▱</text></svg>"],["close","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">×</text></svg>"],["play","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">▶</text></svg>"],["external","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">↗</text></svg>"],["more","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">…</text></svg>"],["arrow-left","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">←</text></svg>"],["arrow-right","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">→</text></svg>"],["chevron-right","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><text x=\"12\" y=\"19\" font-size=\"21\" text-anchor=\"middle\">›</text></svg>"]]); }
