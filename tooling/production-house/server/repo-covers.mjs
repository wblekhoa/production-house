// Only the explicit capture command accesses upstream images. PH serves local JPEGs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const repoSources = new Map(Object.entries(JSON.parse(fs.readFileSync(
  new URL('../../../shared/video/repo-covers.json', import.meta.url), 'utf8'
))));
export const coverCache = path.join(os.homedir(), '.cache', 'production-house', 'repo-covers');

export function coverFile(id, directory = coverCache) {
  const entry = repoSources.get(id);
  if (!entry || !/^[a-z0-9-]+$/.test(id)) return null;
  const version = createHash('sha256').update(JSON.stringify(entry)).digest('hex').slice(0, 16);
  return path.join(directory, id + '-' + version + '.jpg');
}

export function cachedCover(id, directory) {
  const file = coverFile(id, directory);
  if (!file) return null;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size < 4 || stat.size > 1024 * 1024) return null;
    const bytes = fs.readFileSync(file);
    return bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length-2) === 0xffd9 ? bytes : null;
  } catch { return null; }
}

export function cachedRepos() {
  const entries = [];
  for (const [id, {repo}] of repoSources) {
    if (fs.existsSync(coverFile(id))) entries.push([id, repo]);
  }
  return entries;
}
