import {toolRoot} from '../../../workspace.mjs';
// The action registry is shared, studio-owned data: which commands the PH runner may execute.
// A project binds arguments (paths and ids) in video.json `actionBindings`; it never supplies a
// command. Placeholders are filled with the same rule as the audit contract (audit/verify.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { compileSchema } from '../lib/schema.mjs';
import { fill } from '../audit/verify.mjs';
import { safeOwnerPath } from '../workspace/run-events.mjs';

export class RunnerError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'RunnerError';
    this.code = code;
    this.details = details;
  }
}

const schemaPath = path.resolve(import.meta.dirname, '../../../shared/video/action-registry.schema.json');
const plain = v => v && typeof v === 'object' && !Array.isArray(v);

export function loadActionRegistry(workspaceRoot) {
  const file = path.join(toolRoot(workspaceRoot), 'shared', 'video', 'action-registry.json');
  if (!fs.existsSync(file)) throw new RunnerError('REGISTRY_MISSING', 'No action registry at shared/video/action-registry.json');
  const registry = JSON.parse(fs.readFileSync(file, 'utf8'));
  const validate = compileSchema(schemaPath);
  if (!validate(registry)) {
    throw new RunnerError('REGISTRY_INVALID', `Action registry is invalid: ${validate.errors.slice(0, 3).map(e => `${e.instancePath || '$'} ${e.message}`).join('; ')}`);
  }
  const actions = new Map();
  for (const action of registry.actions) {
    if (actions.has(action.id)) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id} is declared twice`);
    const spawnLike = action.adapter !== 'promote-candidate';
    if (spawnLike && !action.command === !action.engines) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id} needs exactly one of command or engines`);
    if (!spawnLike && (action.command || action.engines)) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id} runs in-process and takes no command`);
    if ((action.mode === 'external-spend') !== Boolean(action.spend)) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id}: spend is declared exactly for external-spend actions`);
    if ((action.adapter === 'narrate') !== (action.mode === 'external-spend')) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id}: only the narrate adapter may spend`);
    actions.set(action.id, action);
  }
  for (const action of actions.values()) {
    for (const id of action.requires) if (!actions.has(id)) throw new RunnerError('REGISTRY_INVALID', `Action ${action.id} requires unknown action ${id}`);
  }
  // The requires edges must form a DAG.
  const visiting = new Set(), done = new Set();
  const visit = id => {
    if (done.has(id)) return;
    if (visiting.has(id)) throw new RunnerError('REGISTRY_INVALID', `Action requires form a cycle at ${id}`);
    visiting.add(id);
    for (const next of actions.get(id).requires) visit(next);
    visiting.delete(id); done.add(id);
  };
  for (const id of actions.keys()) visit(id);
  return { schemaVersion: registry.schemaVersion, actions };
}

// Built-in parameters read from the passport, never from a binding.
const passportParams = {
  slug: { type: 'id', passport: 'slug' },
  script: { type: 'path', passport: 'script' },
  shotPlan: { type: 'path', passport: 'shotPlan' },
  renderProfile: { type: 'id', passport: 'renderProfile' },
};
const where = (actionId, name) => Object.hasOwn(passportParams, name)
  ? `set video.json ${passportParams[name].passport}`
  : `declare it in video.json actionBindings.${actionId}.${name} (or actionBindings.defaults.${name})`;
const idPattern = /^[A-Za-z0-9._-]{1,120}$/;
const textPattern = /^[A-Za-z0-9 ,.:=_-]{1,200}$/;

function checkValue(name, type, value) {
  if (typeof value !== 'string') throw new RunnerError('ACTION_PARAM_INVALID', `Parameter ${name} must be a string`);
  if (type === 'path' && !safeOwnerPath(value)) throw new RunnerError('ACTION_PARAM_INVALID', `Parameter ${name} must be an owner-relative path inside source/, footage/, voice/ or output/: ${value}`);
  if (type === 'id' && !idPattern.test(value)) throw new RunnerError('ACTION_PARAM_INVALID', `Parameter ${name} is not a plain id: ${value}`);
  if (type === 'text' && !textPattern.test(value)) throw new RunnerError('ACTION_PARAM_INVALID', `Parameter ${name} has characters outside the allowed set: ${value}`);
  return value;
}

// Resolve one action against one production: concrete argv, owner-relative inputs and writes.
export function resolveAction({ registry, actionId, passport, ownerDir }) {
  const action = registry.actions.get(actionId);
  if (!action) throw new RunnerError('ACTION_UNKNOWN', `No action ${actionId} in the registry. Known: ${[...registry.actions.keys()].join(', ')}`);
  const bindings = plain(passport.actionBindings) ? passport.actionBindings : {};
  const own = plain(bindings[actionId]) ? bindings[actionId] : {};
  const shared = plain(bindings.defaults) ? bindings.defaults : {};
  const declared = { ...passportParams, ...(action.params ?? {}) };
  const values = {};
  for (const [name, spec] of Object.entries(declared)) {
    let value;
    if (Object.hasOwn(passportParams, name)) value = passport[spec.passport];
    else value = own[name] ?? shared[name] ?? (spec.passport ? passport[spec.passport] : undefined) ?? spec.default;
    if (value === undefined || value === null) {
      if (spec.required) throw new RunnerError('ACTION_PARAM_MISSING', `Action ${actionId} needs ${name}; ${where(actionId, name)}`);
      continue;
    }
    values[name] = { type: spec.type, value: checkValue(name, spec.type, value) };
  }
  for (const key of Object.keys(own)) if (!Object.hasOwn(declared, key)) throw new RunnerError('ACTION_PARAM_UNKNOWN', `actionBindings.${actionId}.${key} is not a parameter of ${actionId}`);

  const placeholders = { ownerDir };
  for (const [name, { type, value }] of Object.entries(values)) placeholders[name] = type === 'path' ? path.join(ownerDir, value) : value;
  let template = action.command ?? null;
  if (action.engines) {
    template = action.engines[passport.engine];
    if (!template) throw new RunnerError('ACTION_ENGINE_UNSUPPORTED', `Action ${actionId} has no command for engine ${passport.engine ?? '(none)'}`);
  }
  let argv = [];
  if (template) {
    try { argv = template.map(a => fill(a, placeholders)); }
    catch (error) {
      const missing = /\{(\w+)\}/.exec(error.message)?.[1] ?? 'a parameter';
      throw new RunnerError('ACTION_PARAM_MISSING', `Action ${actionId} needs ${missing}; ${where(actionId, missing)}`);
    }
  }
  const relative = entry => {
    if (Object.hasOwn(values, entry)) {
      if (values[entry].type !== 'path') throw new RunnerError('REGISTRY_INVALID', `${actionId}: ${entry} is not a path parameter`);
      return values[entry].value;
    }
    if (Object.hasOwn(declared, entry)) throw new RunnerError('ACTION_PARAM_MISSING', `Action ${actionId} needs ${entry}; ${where(actionId, entry)}`);
    if (!safeOwnerPath(entry)) throw new RunnerError('REGISTRY_INVALID', `${actionId}: ${entry} is neither a parameter nor an owner path`);
    return entry;
  };
  const params = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.value]));
  // The recorded argv names the production as <owner>, so a receipt is the same on a mirror or another checkout.
  const recordedArgv = argv.map(a => a.split(ownerDir).join('<owner>'));
  return { action, argv, recordedArgv, params, inputs: (action.inputs ?? []).map(relative), writes: action.writes.map(relative) };
}
