// Run events: what the runner did (agent lane) and what the person allowed it to do (human lane).
// They live in the same create-only event store as review feedback, but they never carry a review
// decision, so the decision projection, the audit feedbackHash and latestDecision ignore them.
//
// Freshness is not the workspace inputHash. Each event binds the exact files it was about
// (`bindings`: owner-relative path + sha256, file or directory tree) and goes stale when one of
// them moves. That is what lets the runner skip a step whose inputs have not changed, and what
// ties a spend approval to the exact lines.json and a checkpoint to the exact render.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Which lane may write which kind. The lane is chosen by the entry point, never by the payload.
export const runEventLanes = {
  'run-receipt': ['agent-work'],
  'run-cancel': ['agent-work', 'human-review'],
  'spend-approval': ['human-review'],
  checkpoint: ['human-review'],
};
export const runEventKinds = Object.keys(runEventLanes);
export const isRunEvent = event => Object.hasOwn(runEventLanes, event?.kind ?? '');

const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const hex = /^[a-f0-9]{64}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const runStatuses = ['succeeded', 'failed', 'cancelled'];

// Owner-relative and inside the production's own working areas. No traversal, no dotfiles.
export function safeOwnerPath(value) {
  if (typeof value !== 'string' || !value || value.length > 400 || path.isAbsolute(value) || value.includes('\\')) return false;
  const parts = value.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.startsWith('.'))) return false;
  return ['source', 'footage', 'voice', 'output', 'video.json', '_archive'].includes(parts[0]);
}

// A stat-keyed cache: the event store is re-read on every workspace request, and bindings can name
// a whole composition directory. Unchanged files are not re-hashed.
const fileCache = new Map();
function hashFileCached(file) {
  const stat = fs.statSync(file);
  const key = `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}`;
  const cached = fileCache.get(file);
  if (cached?.key === key) return cached.sha256;
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  fileCache.set(file, { key, sha256 });
  return sha256;
}
const skipInTree = name => name.startsWith('.') || name === 'node_modules' || name === '_archive';
// A directory is hashed as its sorted list of (relative path, file hash). Symlinks are refused.
export function hashPath(absolute) {
  const stat = fs.lstatSync(absolute);
  if (stat.isSymbolicLink()) throw new Error(`Symlink is not hashable: ${absolute}`);
  if (stat.isFile()) return { type: 'file', sha256: hashFileCached(absolute) };
  if (!stat.isDirectory()) throw new Error(`Not a file or directory: ${absolute}`);
  const entries = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (skipInTree(entry.name) || entry.isSymbolicLink()) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else if (entry.isFile()) entries.push([rel, hashFileCached(path.join(dir, entry.name))]);
    }
  };
  walk(absolute, '');
  return { type: 'dir', sha256: crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex'), files: entries.length };
}

// The current state of one binding; `null` sha256 means it does not exist.
export function bindPath(ownerDir, relative) {
  if (!safeOwnerPath(relative)) throw new Error(`Unsafe binding path: ${relative}`);
  const absolute = path.join(ownerDir, relative);
  if (!fs.existsSync(absolute)) return { path: relative, type: 'missing', sha256: null };
  const { type, sha256 } = hashPath(absolute);
  return { path: relative, type, sha256 };
}

export function bindingsAreStale(ownerDir, bindings) {
  if (!Array.isArray(bindings) || !bindings.length) return true;
  try {
    return bindings.some(b => bindPath(ownerDir, b.path).sha256 !== b.sha256);
  } catch {
    return true;
  }
}

function validBindings(bindings, { allowEmpty = false } = {}) {
  if (!Array.isArray(bindings) || bindings.length > 50 || (!allowEmpty && !bindings.length)) return false;
  return bindings.every(b => plain(b) && safeOwnerPath(b.path) && ['file', 'dir', 'missing'].includes(b.type)
    && (b.type === 'missing' ? b.sha256 === null : hex.test(b.sha256 ?? '')));
}

// Structural validation shared by the writer and the reader. Returns an error message or null.
export function runEventProblem(kind, body, bindings) {
  if (!plain(body)) return 'Run event body must be an object';
  if (kind === 'run-receipt') {
    if (typeof body.actionId !== 'string' || !uuid.test(body.runId ?? '')) return 'Run receipt needs actionId and runId';
    if (!['report-only', 'local-write', 'external-spend'].includes(body.mode)) return 'Run receipt mode is invalid';
    if (!runStatuses.includes(body.status)) return 'Run receipt status is invalid';
    if (!Array.isArray(body.argv) || body.argv.some(a => typeof a !== 'string')) return 'Run receipt argv is invalid';
    if (!hex.test(body.inputHash ?? '') || !hex.test(body.logSha256 ?? '')) return 'Run receipt needs inputHash and logSha256';
    if (!validBindings(body.outputsBefore, { allowEmpty: true }) || !validBindings(body.outputsAfter, { allowEmpty: true })) return 'Run receipt outputs are invalid';
    if (!validBindings(bindings, { allowEmpty: true })) return 'Run receipt bindings are invalid';
    return null;
  }
  if (kind === 'run-cancel') {
    if (!uuid.test(body.runId ?? '')) return 'Cancel needs a runId';
    return Array.isArray(bindings) && bindings.length === 0 ? null : 'Cancel carries no bindings';
  }
  if (kind === 'spend-approval') {
    if (typeof body.actionId !== 'string') return 'Spend approval names an action';
    if (!plain(body.ceiling) || !['characters', 'credits'].includes(body.ceiling.unit) || !Number.isInteger(body.ceiling.max) || body.ceiling.max < 1 || body.ceiling.max > 1_000_000) return 'Spend approval needs a positive integer ceiling';
    if (!validBindings(bindings) || bindings.length !== 1 || bindings[0].type !== 'file') return 'Spend approval binds exactly one input file';
    return null;
  }
  if (kind === 'checkpoint') {
    if (body.gate !== 'promote-candidate') return 'Unknown checkpoint gate';
    if (!validBindings(bindings) || bindings.length !== 1 || bindings[0].type !== 'file' || !bindings[0].path.startsWith('output/')) return 'Checkpoint binds exactly one render in output/';
    return null;
  }
  return 'Unknown run event kind';
}
