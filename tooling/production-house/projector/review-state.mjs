// Which saved event counts as "the review" for an item.
//
// Only a person decides. An AI proposal is a separate kind of record: it must never be read as a
// decision, and it must never displace one. Events written before the actor lane carry no `kind`
// and were always human, so an absent `kind` reads as human.
//
// This lives apart from workspace-app.mjs so the rule is testable on its own. An independent review
// on 2026-09-04 found that resolving review state as "newest non-stale event" let an agent proposal
// silently flip a reviewed frame back to unreviewed and change the review form's default.

// `approve` (2026-10-01) is the human approval of one exact revision, separate from "seen". It has no
// side effect inside PH: generation, file moves and registry writes stay with the tools that read it.
// Never relabel `review-pass` as approval; that would change the meaning of every event already saved.
export const decisionLabels = { 'review-pass': 'Đã xem', approve: 'Duyệt', 'needs-fix': 'Cần sửa', hold: 'Tạm giữ' };
// Decisions that close an item's review; needs-fix and hold stay open until a later decision.
export const resolvedDecisions = ['review-pass', 'approve'];

// Quick reasons toggle one bullet line in the note. The frame wording comes from the legacy Theory
// boards (V2/V4); the rest is the shared production vocabulary.
export const quickReasons = {
  'review-pass': ['Đúng ý, giữ nguyên.', 'Minh họa rõ và đúng ý.', 'Phụ đề và nội dung chính nằm đúng safe zone.'],
  approve: ['Đúng canon nhân vật và bối cảnh.', 'Duyệt dùng làm reference.', 'Duyệt cho bước tiếp theo.'],
  'needs-fix': ['Sai canon nhân vật (mặt, tóc, trang phục).', 'Sai bối cảnh hoặc đạo cụ.', 'Bố cục hoặc góc máy chưa đúng ý đồ.',
    'Chuyển động hoặc diễn xuất chưa tự nhiên.', 'Nội dung minh họa còn quá nhiều chi tiết cùng lúc.', 'Chữ trong khung hình còn dày.'],
  hold: ['Cần chờ giọng thật để duyệt timing.', 'Chờ owner quyết định hướng đi.', 'Chờ asset hoặc reference còn thiếu.', 'Cần so với bản khác trước khi quyết.'],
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
  if (event?.kind === 'human-note') return 'Ghi chú chung';
  if (event?.kind === 'run-receipt') return `Lần chạy · ${event.run?.actionId ?? '?'} · ${{ succeeded: 'xong', failed: 'lỗi', cancelled: 'đã dừng' }[event.run?.status] ?? 'không rõ'}`;
  if (event?.kind === 'spend-approval') return 'Duyệt chi tiền';
  if (event?.kind === 'checkpoint') return 'Checkpoint của người duyệt';
  if (event?.kind === 'run-cancel') return 'Yêu cầu dừng lần chạy';
  if (!isHumanDecision(event)) return 'AI đề xuất · chờ người duyệt';
  return decisionLabels[event?.decision] ?? 'Chưa review';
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
    ...(!latest ? { note: complete ? 'Chưa verify toàn production ở revision này; chạy production-house verify không kèm --stage.'
      : 'Lịch sử feedback chưa đầy đủ; không thể xác nhận audit hiện hành.' } : {}),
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
    ...(!complete ? { note: 'Lịch sử chưa đầy đủ; số việc chờ xử lý có thể chưa đầy đủ.' } : {}),
  };
}
