// WAVE colour tokens for Production House (owner 2026-10-15: PH greys come from WAVE). The three WAVE token files are
// read at runtime and served as ONE stylesheet, so a partial load can never leave a var pointing at an undefined one
// (that would unset the property instead of using styles.css's hex fallback). Nothing is copied into media-forge.
// The files hold only `:root` blocks (checked 2026-10-15); anything else is refused, so a WAVE change cannot slip a
// selector or a dark-mode flip into PH. Without a WAVE checkout the route 404s and styles.css falls back to its hexes.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { jakPath } = require('../../lib/jak-paths.cjs');

export const waveColorFiles = ['color-raw.css', 'color-base.css', 'color-semantic.css'];
const TOKENS_DIR = 'packages/tokens/tokens/v4';

/** Concatenated WAVE token files, or null when WAVE is missing or a file holds more than `:root` custom properties. */
function loadWaveTokenFiles(files, waveRoot) {
  if (!waveRoot) return null;
  const parts = [];
  for (const file of files) {
    let css;
    try { css = fs.readFileSync(path.join(waveRoot, TOKENS_DIR, file), 'utf8'); } catch { return null; }
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...body.matchAll(/([^{}]+)\{/g)].map(m => m[1].trim());
    if (!selectors.length || selectors.some(s => s !== ':root')) return null;
    if (/@import|url\(|expression\(/i.test(body)) return null;
    parts.push(`/* WAVE ${TOKENS_DIR}/${file} */\n${css}`);
  }
  return parts.join('\n');
}

/** Concatenated WAVE colour tokens, or null when WAVE is missing or a file holds more than `:root` custom properties. */
export function loadWaveColors({ waveRoot = jakPath('wave', { env: 'WAVE_ROOT' }) } = {}) {
  return loadWaveTokenFiles(waveColorFiles, waveRoot);
}

// Motion (owner 2026-10-15: "thêm motion, ưu tiên performance"): durations from motion.css, curves from easing.css.
// Same guard and fallback contract as the colours; styles.css keeps a literal fallback for every motion var.
export const waveMotionFiles = ['motion.css', 'easing.css'];
export function loadWaveMotion({ waveRoot = jakPath('wave', { env: 'WAVE_ROOT' }) } = {}) {
  return loadWaveTokenFiles(waveMotionFiles, waveRoot);
}
