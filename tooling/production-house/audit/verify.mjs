import {commandFor,toolRoot,trusted} from '../../../workspace.mjs';
// The audit contract turns "did we check?" into a receipt an agent can act on without a person.
// Three evaluators only: a deterministic gate command, a passport field check, and a workspace
// check. Status follows the legacy Adaptive Quality Contract: hard fail or critical unknown blocks,
// any other miss improves, nothing is lowered to obtain READY.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { latestDecision, isHumanDecision, decisionLabels, resolvedDecisions } from '../projector/review-state.mjs';
import { hashCanonicalHex, sha256FileHex } from '../lib/hash.mjs';

const statuses = new Set(['pass', 'at_risk', 'fail', 'unknown', 'not_applicable']);
const plain = v => v && typeof v === 'object' && !Array.isArray(v);

// Bind the loaded evaluator/review semantics, not just a version label. A long-lived server must
// restart after these files change; it cannot stamp evidence with disk bytes it has not loaded.
const evaluatorFiles = ['../audit/verify.mjs', '../projector/review-state.mjs', '../workspace/model.mjs', '../lib/hash.mjs'];
const evaluatorHash = () => hashCanonicalHex(evaluatorFiles.map(file => [file, sha256FileHex(path.resolve(import.meta.dirname, file))]));
const loadedEvaluatorHash = evaluatorHash();

export function auditContext({ contract, events = [], eventStore = null }) {
  if (eventStore?.truncated || eventStore?.rejected?.length) throw new Error('Incomplete feedback history; audit readiness is unverified');
  if (evaluatorHash() !== loadedEvaluatorHash) throw new Error('Audit evaluator changed on disk; restart the process before verify');
  return {
    schemaVersion: 1, contractHash: hashCanonicalHex(contract), evaluatorHash: loadedEvaluatorHash,
    // Preserve review order, including stale/legacy decisions. Proposals and receipts never decide
    // readiness and are excluded so writing an audit does not invalidate its own evidence.
    feedbackHash: hashCanonicalHex((eventStore?.events ?? events).filter(isHumanDecision)),
  };
}

export function loadAuditContract(workspaceRoot) {
  const file = path.join(toolRoot(workspaceRoot), 'shared', 'video', 'audit-contract.json');
  if (!fs.existsSync(file)) throw new Error('No audit contract at shared/video/audit-contract.json');
  const contract = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (contract.schemaVersion !== 1 || !plain(contract.recipes)) throw new Error('Audit contract must be schemaVersion 1 with a recipes map');
  for (const [recipe, entry] of Object.entries(contract.recipes)) {
    if (!Array.isArray(entry.criteria)) throw new Error(`Recipe ${recipe} has no criteria array`);
    const ids = new Set();
    for (const c of entry.criteria) {
      if (typeof c.id !== 'string' || ids.has(c.id)) throw new Error(`Recipe ${recipe} has a missing or repeated criterion id`);
      ids.add(c.id);
      if (!['deterministic', 'passport', 'workspace'].includes(c.evaluator)) throw new Error(`Criterion ${c.id} has an unsupported evaluator`);
      if (c.evaluator === 'deterministic' && !Array.isArray(c.gate?.command)) throw new Error(`Criterion ${c.id} needs gate.command`);
    }
  }
  return contract;
}

export function selectCriteria(contract, recipeId, stage = null) {
  const entry = contract.recipes[recipeId];
  if (!entry) throw new Error(`No audit contract for recipe ${recipeId}`);
  const criteria = entry.criteria.filter(c => stage === null || c.stage === stage);
  if (!criteria.length) throw new Error(`No audit criteria for recipe ${recipeId}${stage === null ? '' : ` at stage ${JSON.stringify(stage)}`}. Available stages: ${[...new Set(entry.criteria.map(c => c.stage))].join(' | ') || '(none)'}`);
  return criteria;
}

function applicable(criterion, passport) {
  const when = criterion.applicableWhen;
  if (!when) return { ok: true };
  if (when.passport) {
    const present = passport[when.passport] !== undefined && passport[when.passport] !== null;
    return present ? { ok: true } : { ok: false, reason: `not applicable: passport.${when.passport} is absent` };
  }
  return { ok: true };
}

function evaluatePassport(check, passport) {
  if (!plain(check) || typeof check.field !== 'string') return { status: 'unknown', evidence: 'malformed passport check' };
  const value = passport[check.field];
  const shown = `${check.field} = ${JSON.stringify(value ?? null)}`;
  if (check.present !== undefined) {
    const present = value !== undefined && value !== null;
    return { status: present === check.present ? 'pass' : 'fail', evidence: shown };
  }
  if (Array.isArray(check.equals)) {
    return { status: check.equals.includes(value) ? 'pass' : 'fail', evidence: `${shown}; accepted: ${check.equals.join(' | ')}` };
  }
  if (check.declaredAudits) {
    const declared = Object.entries(plain(value) ? value : {}).filter(([k, v]) => /(Audit|Lint|Inspect)$/.test(k) && typeof v === 'string');
    if (!declared.length) return { status: 'unknown', evidence: 'no audits declared in video.json.qa' };
    // A string that says "pass" is a claim. Until a gate reproduces it, it stays at risk.
    return { status: 'at_risk', evidence: `${declared.length} audits declared as prose and not reproduced by a gate: ${declared.map(([k]) => k).join(', ')}` };
  }
  return { status: 'unknown', evidence: 'unsupported passport check' };
}

function evaluateWorkspace(check, workspace, events) {
  if (check === 'frames-have-current-decision' || check === 'frames-have-no-unresolved-decision') {
    const frames = workspace.items.filter(i => i.kind === 'frames');
    if (!frames.length) return { status: 'unknown', evidence: 'no frames declared for this production' };
    // Reuse the review projection's newest-current-human rule; proposals never close a request.
    const decisions = frames.map(f => ({ id: f.id, decision: latestDecision(events, f.id)?.decision }));
    const decided = decisions.filter(f => Object.hasOwn(decisionLabels, f.decision ?? ''));
    if (check === 'frames-have-no-unresolved-decision') {
      const unresolved = decided.filter(f => !resolvedDecisions.includes(f.decision));
      if (unresolved.length) return { status: 'fail', evidence: `${unresolved.length}/${frames.length} frames have unresolved review decisions: ${unresolved.map(f => `${f.id} (${f.decision})`).join(', ')}` };
      if (decided.length !== frames.length) return { status: 'unknown', evidence: `${frames.length - decided.length}/${frames.length} frames have no valid current human decision; resolution is unverified` };
      return { status: 'pass', evidence: `${frames.length}/${frames.length} frames have current review-pass or approve decisions; no unresolved needs-fix or hold` };
    }
    const status = decided.length === frames.length ? 'pass' : decided.length ? 'at_risk' : 'fail';
    return { status, evidence: `${decided.length}/${frames.length} frames carry a current human decision` };
  }
  return { status: 'unknown', evidence: `unsupported workspace check ${String(check)}` };
}

export function fill(argument, placeholders) {
  return argument.replace(/\{(\w+)\}/g, (_, key) => {
    if (!Object.hasOwn(placeholders, key)) throw new Error(`Unknown placeholder {${key}} in audit contract`);
    return placeholders[key];
  });
}

function runGate(gate, workspaceRoot, placeholders) {
  // PH-DATA-001. Composition QA can run project scripts and update approval reports.
  if (gate.command[1]==='tooling/video/qa.mjs' && !trusted(workspaceRoot)) {
    return {status:'unknown',evidence:'Composition QA requires an explicitly trusted studio. No workspace scripts ran.'};
  }
  const [command, ...args] = commandFor(workspaceRoot,gate.command.map(a => fill(a, placeholders)));
  const started = Date.now();
  // No shell: the contract is data, not a script. Bounded time and output.
  const result = spawnSync(command, args, { cwd: workspaceRoot, encoding: 'utf8', shell: false, timeout: gate.timeoutMs ?? 120_000, maxBuffer: 4 * 1024 * 1024 });
  const expected = gate.pass?.exitCode ?? 0;
  let output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  try {
    const report = JSON.parse(result.stdout);
    if (Array.isArray(report?.findings) && report.findings.length) {
      // Keep actionable findings ahead of long input metadata in the bounded evidence excerpt.
      const findings = report.findings.filter(plain).sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'));
      if (findings.length) output = findings.slice(0, 3).map(f => `${f.code ?? 'finding'} at ${f.path ?? '$'}: ${f.message ?? ''}`).join(' | ');
    }
  } catch { /* Non-JSON commands retain the existing text excerpt. */ }
  output = output.trim().replace(/\s+/g, ' ').slice(0, 300);
  const line = `${[command, ...args].map(a => a.startsWith(workspaceRoot) ? path.relative(workspaceRoot, a) : a).join(' ')}`;
  if (result.error) return { status: 'unknown', evidence: `${line} → ${result.error.code ?? result.error.message} after ${Date.now() - started}ms` };
  return { status: result.status === expected ? 'pass' : 'fail', evidence: `${line} → exit ${result.status} in ${Date.now() - started}ms${output ? `; ${output}` : ''}` };
}

export function rankGap(result) {
  if (result.hard && result.status === 'fail') return 0;
  if (result.critical && result.status === 'unknown') return 1;
  if (result.status === 'fail') return 2;
  if (result.status === 'at_risk') return 3;
  if (result.status === 'unknown') return 4;
  return 9;
}

export function evaluateProduction({ workspaceRoot, workspace, events = [], eventStore = null, passport, contract, stage = null }) {
  const context = auditContext({ contract, events, eventStore });
  events = eventStore?.events ?? events;
  const criteria = selectCriteria(contract, workspace.recipe.id, stage);
  const ownerDir = path.join(workspaceRoot, workspace.production.ownerPath);
  const placeholders = {
    ownerDir,
    script: typeof passport.script === 'string' ? path.join(ownerDir, passport.script) : '',
    renderProfile: typeof passport.renderProfile === 'string' ? passport.renderProfile : '',
    shotPlan: typeof passport.shotPlan === 'string' ? path.join(ownerDir, passport.shotPlan) : '',
  };
  const results = criteria.map((c, order) => {
    // Contract order is pipeline order, so ties among equally severe gaps resolve to the earliest stage.
    const base = { id: c.id, stage: c.stage, title: c.title ?? c.id, evaluator: c.evaluator, hard: c.hard === true, critical: c.critical === true, order };
    const gate = applicable(c, passport);
    if (!gate.ok) return { ...base, status: 'not_applicable', evidence: gate.reason };
    let outcome;
    if (c.evaluator === 'passport') outcome = evaluatePassport(c.check, passport);
    else if (c.evaluator === 'workspace') outcome = evaluateWorkspace(c.check, workspace, events);
    else outcome = runGate(c.gate, workspaceRoot, placeholders);
    if (!statuses.has(outcome.status)) outcome = { status: 'unknown', evidence: `evaluator returned ${outcome.status}` };
    return { ...base, ...outcome };
  });
  const active = results.filter(r => r.status !== 'not_applicable');
  if (!active.length) throw new Error(`No applicable audit criteria for recipe ${workspace.recipe.id}${stage === null ? '' : ` at stage ${JSON.stringify(stage)}`}; readiness is not evaluated. ${results.map(r => `${r.id}: ${r.evidence}`).join('; ')}`);
  const blocked = active.some(r => (r.hard && r.status === 'fail') || (r.critical && r.status === 'unknown'));
  const improve = active.some(r => r.status !== 'pass');
  const status = blocked ? 'BLOCKED' : improve ? 'IMPROVE' : 'READY';
  const gaps = active.filter(r => rankGap(r) < 9).sort((a, b) => rankGap(a) - rankGap(b) || a.order - b.order)
    .map(g => ({ id: g.id, stage: g.stage, status: g.status, hard: g.hard, critical: g.critical, evidence: g.evidence }));
  return {
    schemaVersion: 1, recipe: workspace.recipe.id, stage, context,
    scope: { type: stage === null ? 'production' : 'stage', stage }, inputHash: workspace.inputHash, status,
    counts: { total: results.length, active: active.length, pass: active.filter(r => r.status === 'pass').length, gaps: gaps.length },
    criteria: results, gaps,
    nextBest: gaps[0] ? { id: gaps[0].id, stage: gaps[0].stage, status: gaps[0].status, why: gaps[0].evidence } : null,
  };
}
