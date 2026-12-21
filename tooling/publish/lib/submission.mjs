import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { acquireLock, projectPaths, readJson } from './core.mjs';
import { scheduleTopic } from './schedule-topics.mjs';

const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const submissionKey = post => digest([post.account || '', post.platform || '', post.routeId || post.variant || '', post.postSurface || '']);
const submissionFile = (projectDir, post) => path.join(projectPaths(projectDir).logsPath, 'submission-intents', `${submissionKey(post)}.json`);

export function submissionReservations(projectDir) {
  const dir = path.join(projectPaths(projectDir).logsPath, 'submission-intents');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(name => name.endsWith('.json')).map(name => readJson(path.join(dir, name)))
    .filter(receipt => ['submitting', 'unknown', 'accepted'].includes(receipt.state) && receipt.reservation?.schedule);
}

// Read-only recovery: the receipt identifies the original remote job even after copy edits.
export function acceptedSubmission(projectDir, post) {
  const file = submissionFile(projectDir, post);
  if (!fs.existsSync(file)) return null;
  const receipt = readJson(file);
  if (receipt.state !== 'accepted' || !receipt.response?.id || receipt.provider !== post.provider
    || (receipt.providerProfile || '') !== (post.providerProfile || '')) return null;
  return receipt;
}

// MF-PUB-027: a durable intent survives a crash before the plan receives its remote id.
export async function submitOnce(projectDir, post, payload, send) {
  const key = submissionKey(post);
  const file = submissionFile(projectDir, post);
  const release = acquireLock(`publish-submit-${digest(path.resolve(projectDir)).slice(0,16)}-${key.slice(0,16)}`);
  const payloadHash = digest(payload);
  const persist = record => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(temporary, file);
  };
  try {
    const previous = fs.existsSync(file) ? readJson(file) : null;
    if (previous && previous.state !== 'rejected') {
      if (previous.state === 'accepted' && previous.payloadHash === payloadHash) return previous.response;
      const error = new Error(`Existing ${previous.state} submission requires reconciliation before another publish (${post.routeId || post.platform}).`);
      error.providerPostId = previous.response?.id || '';
      error.response = previous.response || null;
      error.ambiguousSubmission = true;
      throw error;
    }
    if (previous?.retryAfter && Date.parse(previous.retryAfter) > Date.now()) {
      const error = new Error(`Provider retry window has not reset (${previous.retryAfter}).`);
      error.retryAfter = previous.retryAfter;
      throw error;
    }
    const intent = {
      routeId: post.routeId || '', provider: post.provider || 'buffer', providerProfile: post.providerProfile || '', payloadHash,
      state: 'submitting', createdAt: new Date().toISOString(),
      reservation: { scheduleTopic: scheduleTopic(projectDir), account: post.account || '', platform: post.platform || '', postSurface: post.postSurface || '',
        routeId: post.routeId || '', variant: post.variant || '', schedule: payload.input?.dueAt || post.schedule || '' }
    };
    persist(intent);
    try {
      const response = await send();
      if (!response?.id) throw new Error('No remote post id; submission outcome is unknown.');
      persist({ ...intent, state: 'accepted', response, acceptedAt: new Date().toISOString() });
      return response;
    } catch (error) {
      persist({ ...intent, state: error.definitiveNonAcceptance ? 'rejected' : 'unknown', retryAfter: error.retryAfter || '', failedAt: new Date().toISOString() });
      throw error;
    }
  } finally { release(); }
}
