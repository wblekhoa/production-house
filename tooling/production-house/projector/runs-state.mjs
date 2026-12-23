// Presentation of runner state (GET /__production-house/workspace-runs). Pure: no DOM, no fetch.
// "Đang chạy" is shown only for a run the server reports as running, which it does only while the
// runner process is alive (AUDIT 2026-09-06: never show AI work that is not happening).

import { dataText, locale, t } from './i18n.mjs';

export const runStatusLabels = {
  running: t('Running'), succeeded: t('Done'), failed: t('Failed'), cancelled: t('Stopped'),
  abandoned: t('Abandoned (the process is gone)'), unreadable: t('Status cannot be read'),
};
export const stepStateLabels = {
  current: t('Up to date'), stale: t('Out of date (the source changed)'), never: t('Not run yet'), failed: t('Last run failed'),
  cancelled: t('Last run was stopped'), unbound: t('Settings not declared'), ran: t('Has run (this step always runs again)'),
};
export const modeLabels = { 'report-only': t('Check only'), 'local-write': t('Writes on this computer'), 'external-spend': t('Costs money') };

// The last meaningful log line, as progress text for a live run.
export function progressFromLog(tail) {
  const lines = String(tail ?? '').split(/\r?\n|\r/).map(l => l.trim()).filter(Boolean);
  return lines.at(-1)?.slice(0, 200) ?? '';
}

export function projectRuns(data) {
  if (!data || !Array.isArray(data.runs) || !Array.isArray(data.steps)) return { available: false };
  const active = data.runs.filter(r => r.status === 'running').map(r => ({ ...r, progress: progressFromLog(r.logTail) }));
  // Newest run per stage: runs are newest first; a step's stage comes from the registry.
  const stageOf = new Map(data.steps.map(s => [s.actionId, s.stage]));
  const titleOf = new Map(data.steps.map(s => [s.actionId, s.title]));
  const latestByStage = new Map();
  for (const run of data.runs) {
    const stage = stageOf.get(run.actionId);
    if (stage && !latestByStage.has(stage)) latestByStage.set(stage, { ...run, title: titleOf.get(run.actionId) ?? run.actionId });
  }
  const staleSteps = data.steps.filter(s => s.state === 'stale');
  const cards = data.interventions ?? { spend: [], checkpoint: [], cancellable: [] };
  const intervention = {
    spend: cards.spend ?? [], checkpoint: cards.checkpoint ?? [],
    // Only live, uncancelled runs are stoppable; the server already filtered dead processes.
    cancellable: (cards.cancellable ?? []).filter(c => active.some(r => r.runId === c.runId)),
  };
  const needsPerson = intervention.spend.length + intervention.checkpoint.length + intervention.cancellable.length > 0;
  return { available: true, active, latestByStage, staleSteps, intervention, needsPerson, writerLock: data.writerLock ?? null,
    recent: data.runs.slice(0, 8), steps: data.steps };
}

// A suggested ceiling: the estimate plus 20 %, rounded up. The person can change it.
export function suggestedCeiling(estimate) {
  return Number.isFinite(estimate) && estimate > 0 ? Math.ceil(estimate * 1.2) : null;
}

export function stageRunLine(entry) {
  if (!entry) return null;
  const when = entry.endedAt ?? entry.startedAt;
  return [t('Last run: {0}', dataText(entry.title)), runStatusLabels[entry.status] ?? entry.status, when ? new Date(when).toLocaleString(locale) : '', entry.receiptStale ? t('record out of date') : ''].filter(Boolean).join(' · ');
}
