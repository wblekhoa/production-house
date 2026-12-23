// Which saved event counts as "the review" for an item.
//
// Only a person decides. An AI proposal is a separate kind of record: it must never be read as a
// decision, and it must never displace one. Events written before the actor lane carry no `kind`
// and were always human, so an absent `kind` reads as human.
//
// This lives apart from workspace-app.mjs so the rule is testable on its own. An independent review
// on 2026-09-04 found that resolving review state as "newest non-stale event" let an agent proposal
// silently flip a reviewed frame back to unreviewed and change the review form's default.

import { t } from './i18n.mjs';

// `approve` (2026-10-01) is the human approval of one exact revision, separate from "seen". It has no
// side effect inside PH: generation, file moves and registry writes stay with the tools that read it.
// Never relabel `review-pass` as approval; that would change the meaning of every event already saved.
export const decisionLabels = { 'review-pass': t('Reviewed'), approve: t('Approved||decision'), 'needs-fix': t('Needs changes'), hold: t('On hold') };
// Decisions that close an item's review; needs-fix and hold stay open until a later decision.
export const resolvedDecisions = ['review-pass', 'approve'];

// Quick reasons toggle one bullet line in the note. The frame wording comes from the legacy Theory
// boards (V2/V4); the rest is the shared production vocabulary.
export const quickReasons = {
  'review-pass': [t('As intended. Keep it.'), t('The visuals are clear and make the point.'), t('Captions and key content sit inside the safe zone.')],
  approve: [t('The characters and location match the canon.'), t('Approved as a reference.'), t('Approved for the next step.')],
  'needs-fix': [t('The character is off canon (face, hair, clothes).'), t('Wrong location or props.'), t('The composition or camera angle misses the intent.'),
    t('The movement or acting does not feel natural.'), t('The visuals show too much at once.'), t('Too much text on screen.')],
  hold: [t('Timing needs the real voice first.'), t('Waiting for the owner to choose the direction.'), t('Waiting for a missing asset or reference.'), t('Compare with another version before deciding.')],
};

export function toggleReasonLine(note, reason) {
  const line = `• ${reason}`;
  const lines = String(note ?? '').split('\n').map(value => value.trim()).filter(Boolean);
  return (lines.includes(line) ? lines.filter(value => value !== line) : [...lines, line]).join('\n');
}

export function isHumanDecision(event) {
  return (event?.kind ?? 'human-review') === 'human-review';
}

// Callers pass the list already ordered newest-first, exactly as the workspace endpoint returns it.
export function latestDecision(events, itemId) {
  return (events ?? []).find(event => event.itemId === itemId && !event.stale && isHumanDecision(event)) ?? null;
}

export function eventLabel(event) {
  if (event?.kind === 'audit-receipt') return `Audit · ${event.audit?.status ?? 'unknown'}`;
  if (event?.kind === 'human-note') return t('Shared note');
  if (event?.kind === 'run-receipt') return t('Run · {0} · {1}', event.run?.actionId ?? '?', { succeeded: t('done'), failed: t('failed'), cancelled: t('stopped') }[event.run?.status] ?? t('unknown'));
  if (event?.kind === 'spend-approval') return t('Spending approved');
  if (event?.kind === 'checkpoint') return t('Your checkpoint');
  if (event?.kind === 'run-cancel') return t('Request to stop the run');
  if (!isHumanDecision(event)) return t('AI proposal · needs your review');
  return decisionLabels[event?.decision] ?? t('Not reviewed||event');
}

// One row per declared candidate set. A PH selection is the newest current `approve` that names its
// alternatives, and it holds only while it is still that candidate's latest human decision. A choice
// recorded in the Markdown ledger before PH ("selected") is shown separately and never as a PH decision.
export function candidateSetState(candidateSets, items, events) {
  return (candidateSets ?? []).map(set => {
    const members = set.candidateIds.map(id => (items ?? []).find(item => item.id === id)).filter(Boolean);
    const memberIds = new Set(members.map(item => item.id));
    const selection = (events ?? []).find(event => event.stale === false && isHumanDecision(event) && event.decision === 'approve'
      && Array.isArray(event.alternatives) && memberIds.has(event.itemId)) ?? null;
    const holds = selection && latestDecision(events, selection.itemId)?.id === selection.id;
    const compared = holds ? new Set([selection.itemId, ...selection.alternatives]) : new Set();
    return { id: set.id, title: set.title, purpose: set.purpose, canonChecks: set.canonChecks ?? [],
      members: members.map(item => ({ id: item.id, decision: latestDecision(events, item.id)?.decision ?? null })),
      selection: holds ? { eventId: selection.id, itemId: selection.itemId, createdAt: selection.createdAt ?? null,
        newSince: members.filter(item => !compared.has(item.id)).map(item => item.id) } : null,
      ledgerSelected: members.filter(item => item.candidate?.status === 'selected').map(item => item.id) };
  });
}

// Live progress for one collection, derived from current human decisions only (never stored).
export function collectionProgress(items, events) {
  const current = (items ?? []).filter(item => item.status !== 'stale');
  const byDecision = Object.fromEntries(Object.keys(decisionLabels).map(key => [key, 0]));
  for (const item of current) {
    const decision = latestDecision(events, item.id)?.decision;
    if (Object.hasOwn(byDecision, decision ?? '')) byDecision[decision] += 1;
  }
  const decided = Object.values(byDecision).reduce((sum, count) => sum + count, 0);
  return { total: current.length, decided, remaining: current.length - decided, byDecision,
    stale: (items ?? []).length - current.length };
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const criterionStatuses = ['pass', 'fail', 'unknown', 'at_risk', 'not_applicable'];
const validCriterion = c => record(c) && typeof c.id === 'string' && typeof c.stage === 'string' && criterionStatuses.includes(c.status);
export function isAuditResult(audit) {
  return record(audit) && ['READY', 'IMPROVE', 'BLOCKED'].includes(audit.status)
    && typeof audit.recipe === 'string' && (audit.stage == null || typeof audit.stage === 'string')
    && Array.isArray(audit.criteria) && audit.criteria.every(validCriterion)
    && (audit.gaps == null || (Array.isArray(audit.gaps) && audit.gaps.every(validCriterion)))
    && (audit.nextBest == null || validCriterion(audit.nextBest));
}

const completeStore = store => !!store && store.truncated === false && Array.isArray(store.rejected) && store.rejected.length === 0;
const eventTime = event => typeof event?.createdAt === 'string' ? Date.parse(event.createdAt) : NaN;
const receiptRef = event => event ? { id: event.id, createdAt: event.createdAt } : null;
const auditScope = event => ({ type: event?.audit.stage == null ? 'production' : 'stage', stage: event?.audit.stage ?? null });

// This is evidence projection, never approval or a recipe migration. Both the agent CLI and HTTP
// workbench consume it. Stage checks cannot manufacture whole-production readiness.
export function projectAuditState({ recipe, eventStore }) {
  const complete = completeStore(eventStore) && !(eventStore.events ?? []).some(e => e.kind === 'audit-receipt' && !isAuditResult(e.audit));
  const current = complete ? (eventStore.events ?? []).filter(e => e.kind === 'audit-receipt' && e.stale === false
    && e.audit?.recipe === recipe.id && e.audit.context?.schemaVersion === 1
    && ['READY', 'IMPROVE', 'BLOCKED'].includes(e.audit.status) && Array.isArray(e.audit.criteria)
    && Number.isFinite(eventTime(e))).sort((a, b) => eventTime(b) - eventTime(a)) : [];
  // Equal timestamps do not prove a causal order; don't use UUID lexical order as a freshness vote.
  const newest = candidates => candidates.length > 1 && eventTime(candidates[0]) === eventTime(candidates[1]) ? null : candidates[0] ?? null;
  const latest = newest(current.filter(e => e.audit.stage == null));
  const rowFor = (stage, event) => {
    const criteria = event?.audit.criteria.filter(c => c.stage === stage) ?? [];
    const active = criteria.filter(c => c.status !== 'not_applicable');
    const valid = active.length > 0 && active.every(c => ['pass', 'fail', 'unknown', 'at_risk'].includes(c.status));
    const status = !valid ? null : active.some(c => (c.hard && c.status === 'fail') || (c.critical && c.status === 'unknown'))
      ? 'BLOCKED' : active.some(c => c.status !== 'pass') ? 'IMPROVE' : 'READY';
    const gaps = event?.audit.gaps?.filter(g => g.stage === stage) ?? [];
    return { stage, latest: receiptRef(event), scope: event ? auditScope(event) : null,
      status, coverage: valid ? 'evaluated' : criteria.length && !active.length ? 'not-applicable' : 'unverified',
      criteria, gaps, nextBest: gaps[0] ? { id: gaps[0].id, stage, status: gaps[0].status, why: gaps[0].evidence } : null };
  };
  const stageRows = (recipe.stages ?? []).map(stage => rowFor(stage, newest(current.filter(e =>
    (e.audit.stage === stage || e.audit.stage == null) && e.audit.criteria.some(c => c.stage === stage)))));
  const stageAudits = [...new Set(current.filter(e => e.audit.stage != null).map(e => e.audit.stage))]
    .map(stage => rowFor(stage, newest(current.filter(e => e.audit.stage === stage))));
  return {
    authoritative: false, complete, recipe: recipe.id, scope: { type: 'production', stage: null },
    latest: receiptRef(latest), status: latest?.audit.status ?? null, nextBest: latest?.audit.nextBest ?? null,
    gaps: latest?.audit.gaps ?? [], stageAudits, stageRows,
    ...(!latest ? { note: complete ? t('The whole video is not checked at this revision. Run node ph.mjs verify without --stage.')
      : t('The feedback history is incomplete, so the current check cannot be confirmed.') } : {}),
  };
}

export function projectDecisionInbox({ items, eventStore }) {
  const events = eventStore?.events ?? [];
  const complete = completeStore(eventStore) && !events.some(e => isHumanDecision(e) && !Object.hasOwn(decisionLabels, e.decision ?? ''));
  const currentItems = new Map(items.filter(i => i.status !== 'stale').map(i => [i.id, i]));
  const current = events.filter(e => !e.stale && currentItems.has(e.itemId));
  const humanDecisions = current.filter(e => isHumanDecision(e) && Object.hasOwn(decisionLabels, e.decision ?? ''));
  const row = e => ({ id: e.id, itemId: e.itemId, itemPath: currentItems.get(e.itemId)?.path ?? null,
    createdAt: e.createdAt ?? null, note: e.note ?? '', decision: e.decision ?? null, respondsTo: e.respondsTo ?? null });
  const pendingProposals = current.filter(e => e.kind === 'agent-proposal' && !(complete && humanDecisions.some(h =>
    h.itemId === e.itemId && Number.isFinite(eventTime(e)) && eventTime(h) > eventTime(e)))).map(row);
  const unresolvedDecisions = [...currentItems.keys()].map(id => latestDecision(humanDecisions, id))
    .filter(e => e && ['needs-fix', 'hold'].includes(e.decision)).map(row);
  const pending = new Set(pendingProposals.map(e => e.id));
  return { authoritative: false, complete, pendingProposals, unresolvedDecisions,
    // IDs point back to the existing event store, without copying a second event history/canon.
    historyIds: events.filter(e => !pending.has(e.id)).map(e => e.id),
    ...(!complete ? { note: t('The history is incomplete. Some open items may be missing.') } : {}),
  };
}
