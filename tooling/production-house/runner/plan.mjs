// Which steps still need to run. A step whose newest succeeded receipt is still current (its bound
// inputs and outputs are byte-identical) is done; that is what makes a production resumable after a
// failure or a stop: run again and only the missing steps execute.
import { resolveAction, RunnerError } from './registry.mjs';

// Newest first, as the event store returns them.
export function receiptsFor(events, actionId) {
  return (events ?? []).filter(e => e.kind === 'run-receipt' && e.run?.actionId === actionId);
}

export function currentReceipt(events, actionId, argv = null) {
  const sameCall = e => argv === null || JSON.stringify(e.run.argv) === JSON.stringify(argv);
  return receiptsFor(events, actionId).find(e => e.run.status === 'succeeded' && !e.stale && sameCall(e)) ?? null;
}

// A step with no bound files (a studio-wide audit) can never be proven current, so it always runs.
export const isResumable = resolved => resolved.inputs.length + resolved.writes.length > 0;

export function stepState({ registry, actionId, passport, ownerDir, events }) {
  let resolved;
  try { resolved = resolveAction({ registry, actionId, passport, ownerDir }); }
  catch (error) {
    if (error instanceof RunnerError) return { actionId, state: 'unbound', reason: error.message };
    throw error;
  }
  const done = isResumable(resolved) ? currentReceipt(events, actionId, resolved.recordedArgv) : null;
  if (done) return { actionId, state: 'current', receiptId: done.id, resolved };
  const last = receiptsFor(events, actionId)[0] ?? null;
  // A step with no bound files always runs again; show how its last run ended, never "stale".
  if (!isResumable(resolved) && last) return { actionId, state: last.run.status === 'succeeded' ? 'ran' : last.run.status, receiptId: last.id, resolved };
  return { actionId, state: last ? (last.run.status === 'succeeded' ? 'stale' : last.run.status) : 'never', receiptId: last?.id ?? null, resolved };
}

// Every predecessor of an action, in dependency order, then the action itself.
export function dependencyOrder(registry, actionId) {
  const order = [], seen = new Set();
  const visit = id => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const next of registry.actions.get(id).requires) visit(next);
    order.push(id);
  };
  visit(actionId);
  return order;
}

// The requires edges of one action that are not satisfied by a current receipt.
export function unmetRequirements({ registry, actionId, passport, ownerDir, events }) {
  return registry.actions.get(actionId).requires
    .map(id => stepState({ registry, actionId: id, passport, ownerDir, events }))
    .filter(step => step.state !== 'current');
}

// `run --next`: the action that fixes the audit's top gap. When that action's predecessors are not
// current, the first missing predecessor is the next step instead.
export function nextAction({ registry, audit, passport, ownerDir, events }) {
  const gap = audit?.nextBest;
  if (!gap) return { actionId: null, reason: 'The audit has no open gap.' };
  const fixers = [...registry.actions.values()].filter(a => (a.fixes ?? []).includes(gap.id));
  if (!fixers.length) return { actionId: null, gap, reason: `No registered action fixes ${gap.id}; it needs a person or a manual step.` };
  // Prefer a fixer that is not already current; a current one cannot close the gap by running again.
  for (const fixer of fixers) {
    for (const id of dependencyOrder(registry, fixer.id)) {
      const step = stepState({ registry, actionId: id, passport, ownerDir, events });
      if (step.state === 'unbound') return { actionId: null, gap, reason: step.reason, blockedAt: id };
      if (step.state !== 'current') return { actionId: id, gap, via: fixer.id };
    }
  }
  return { actionId: null, gap, reason: `Every action that fixes ${gap.id} is already current; the gap needs a person (approval, checkpoint or manual work).` };
}
