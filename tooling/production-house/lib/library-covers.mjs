// MF-LIB-022: library cards with no image of their own borrow frame 0 of the latest render of a studio video that
// provably used the item. "Provably" = the data names it: a video.json `styleRef` equal to the style's ref, a
// `recipeRef` of media-forge.recipe.<id>@x, or a move whose own files sit inside that video's folder. Nothing is
// guessed; an item with no such video gets a cover drawn in code by the page. Frames are cut locally with ffmpeg into
// a git-ignored cache (`.cache/library-covers`); no download, nothing in git.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const COVER_KINDS = ['look', 'recipe', 'move'];
const SKIP = new Set(['node_modules', 'output', 'source', 'footage', 'voice', 'publish', '.git', '.cache', '_archive']);
const isFile = file => { try { return fs.statSync(file).isFile(); } catch { return false; } };

/** Relative folders (under `root`) that hold a video.json, found below `projects/` without entering a video's own folders. */
export function videoDirs(root) {
  const found = [];
  const walk = (rel, depth) => {
    if (depth > 6) return;
    let entries; try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    if (rel && entries.some(e => e.isFile() && e.name === 'video.json')) { found.push(rel); return; }
    for (const e of entries) if (e.isDirectory() && !SKIP.has(e.name) && !e.name.startsWith('.')) walk(rel ? `${rel}/${e.name}` : e.name, depth + 1);
  };
  walk('projects', 0);
  return found;
}

/** The newest finished render of a video: its manifest `master` when the file exists, else the newest output/*.mp4. */
export function latestRender(root, dir) {
  let manifest = {}; try { manifest = JSON.parse(fs.readFileSync(path.join(root, dir, 'video.json'), 'utf8')); } catch { /* unreadable manifest: look at output/ only */ }
  const master = typeof manifest.master === 'string' ? manifest.master : '';
  if (master && !master.includes('..') && !path.isAbsolute(master) && isFile(path.join(root, dir, master))) return `${dir}/${master}`;
  let best = null;
  try {
    for (const name of fs.readdirSync(path.join(root, dir, 'output'))) {
      if (!name.endsWith('.mp4')) continue;
      const m = fs.statSync(path.join(root, dir, 'output', name)).mtimeMs;
      if (!best || m > best.m) best = { name, m };
    }
  } catch { /* no output folder */ }
  return best ? `${dir}/output/${best.name}` : null;
}

/** `kind:id` -> render path (relative) for every item the data links to a video that has a render. */
export function linkCovers(root, items) {
  const dirs = videoDirs(root), manifests = new Map(), renders = new Map();
  for (const dir of dirs) {
    try { manifests.set(dir, JSON.parse(fs.readFileSync(path.join(root, dir, 'video.json'), 'utf8'))); } catch { /* skip */ }
    const r = latestRender(root, dir); if (r) renders.set(dir, { render: r, mtime: fs.statSync(path.join(root, r)).mtimeMs });
  }
  const newest = candidates => candidates.filter(d => renders.has(d)).sort((a, b) => renders.get(b).mtime - renders.get(a).mtime)[0];
  const owning = file => { const rel = String(file).split('#')[0]; return dirs.find(d => rel.startsWith(d + '/')); };
  const out = new Map();
  for (const it of items) {
    let dir;
    if (it.kind === 'look') dir = newest(dirs.filter(d => manifests.get(d)?.styleRef === it.id));
    else if (it.kind === 'recipe') dir = newest(dirs.filter(d => String(manifests.get(d)?.recipeRef ?? '').startsWith(`media-forge.recipe.${it.id}@`)));
    else if (it.kind === 'move') dir = newest([...new Set((it.open ?? []).filter(o => o.startsWith('projects/')).map(owning).filter(Boolean))]);
    if (dir) out.set(`${it.kind}:${it.id}`, renders.get(dir).render);
  }
  return out;
}

/** Frame 0 of `render` as a JPEG in the git-ignored cache (re-cut when the render changes); null when ffmpeg fails. */
export async function coverFrame(root, render, run) {
  const source = path.join(root, render), stat = fs.statSync(source);
  const name = crypto.createHash('sha1').update(`${render}:${stat.size}:${stat.mtimeMs}`).digest('hex').slice(0, 20) + '.jpg';
  const dir = path.join(root, '.cache', 'library-covers'), file = path.join(dir, name);
  if (isFile(file)) return file;
  fs.mkdirSync(dir, { recursive: true });
  try { await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', file]); } catch { return null; }
  return isFile(file) ? file : null;
}
