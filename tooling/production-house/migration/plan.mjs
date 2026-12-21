import fs from "node:fs";
import path from "node:path";

import { compareUnicodeCodePoints } from "../catalog/discover.mjs";
import { sha256FileHex, sha256HexBytes } from "../lib/hash.mjs";
import { compileSchema } from "../lib/schema.mjs";
import { canonicalJson } from "../../video/orchestration/lib/canonical.mjs";

const adapterVersion = "1.0.0";
const migrationPlanSchemaRepositoryPath =
  "shared/video/schemas/production-house/migration-plan.schema.json";

export class MigrationPlanError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "MigrationPlanError";
    this.code = code;
  }
}

function compareFindings(left, right) {
  return compareUnicodeCodePoints(
    [left.code, left.path ?? "", left.pointer ?? "", left.keyword ?? "", left.message ?? ""].join("\0"),
    [right.code, right.path ?? "", right.pointer ?? "", right.keyword ?? "", right.message ?? ""].join("\0"),
  );
}

function makeFinding(code, targetPath, message, keyword = "owner-role") {
  return {
    code,
    path: targetPath,
    pointer: null,
    keyword,
    message,
    blocking: true,
  };
}

function singleOwnerRole(input) {
  const roles = input.ownerRoles.filter((role) => role !== "shared");
  return roles.length === 1 ? roles[0] : roles.length === 0 ? "shared" : "ambiguous";
}

function classifyDecision(input, production, findings) {
  const inputTypes = new Set(input.inputTypes);
  const ownerRole = singleOwnerRole(input);

  if (inputTypes.has("owner-claim-ambiguous")) {
    findings.push(makeFinding(
      "legacy_owner_role_ambiguous",
      input.path,
      "Exact input is claimed by more than one production owner and is preserved.",
    ));
    return { decision: "keep", reasonCodes: ["ambiguous_owner_preserved"] };
  }

  if (input.productionId === "shared") {
    return { decision: "keep", reasonCodes: ["shared_contract_current"] };
  }

  if (inputTypes.has("declared-review-surface")) {
    if (ownerRole === "current") {
      return { decision: "adapt", reasonCodes: ["current_review_surface_declared"] };
    }
    if (ownerRole === "previous") {
      return { decision: "archive", reasonCodes: ["previous_review_surface_explicitly_declared"] };
    }
    findings.push(makeFinding(
      "legacy_owner_role_ambiguous",
      input.path,
      "Review surface has ambiguous current/previous owner declarations and is preserved.",
    ));
    return { decision: "keep", reasonCodes: ["ambiguous_owner_preserved"] };
  }

  if (inputTypes.has("passport")) {
    if (["legacy", "partial-v2"].includes(input.classification)) {
      return {
        decision: "adapt",
        reasonCodes: [input.classification === "legacy" ? "legacy_passport" : "partial_v2_passport"],
      };
    }
    if (input.classification === "valid-v2") {
      return { decision: "keep", reasonCodes: ["current_v2_passport"] };
    }
    findings.push(makeFinding(
      "passport_owner_unresolved",
      input.path,
      "Passport classification cannot establish an executable migration owner and is preserved.",
      "classification",
    ));
    return { decision: "keep", reasonCodes: ["unresolved_passport_preserved"] };
  }

  if (inputTypes.has("production-house-launch")) {
    if (
      input.staticImportsExactPrevious === true &&
      input.staticLocalImports.length > 0 &&
      input.staticImportIssues.length === 0 &&
      ownerRole === "previous"
    ) {
      return { decision: "tombstone", reasonCodes: ["launch_imports_previous_owner_exclusively"] };
    }
    if (["ambiguous", "undeclared"].includes(ownerRole)) {
      findings.push(makeFinding(
        ownerRole === "ambiguous" ? "launch_owner_role_ambiguous" : "legacy_owner_role_undeclared",
        input.path,
        ownerRole === "ambiguous"
          ? "Launch entrypoint resolves to mixed or ambiguous owner paths and is preserved."
          : "Launch entrypoint has no exclusive current/previous owner declaration and is preserved.",
      ));
    }
    return { decision: "keep", reasonCodes: ["launch_route_preserved"] };
  }

  if (ownerRole === "undeclared" || ownerRole === "ambiguous") {
    findings.push(makeFinding(
      ownerRole === "ambiguous" ? "legacy_owner_role_ambiguous" : "legacy_owner_role_undeclared",
      input.path,
      ownerRole === "ambiguous"
        ? "PH-like input has ambiguous owner declarations and is preserved."
        : "PH-like input has no current or previous owner declaration and is preserved.",
    ));
  }

  const reasonCode = ownerRole === "current"
    ? "current_owner_preserved"
    : ownerRole === "previous"
      ? "previous_container_preserved_without_explicit_path_action"
      : "unresolved_owner_preserved";
  return { decision: "keep", reasonCodes: [reasonCode] };
}

function intendedState({ decision, input, production }) {
  const currentRoute = production?.currentOwnerPaths?.[0] ?? null;
  if (decision === "adapt") {
    return { state: "adapter-proposed", activeRoute: input.path, supersededBy: null };
  }
  if (decision === "archive") {
    return { state: "archive-proposed", activeRoute: null, supersededBy: currentRoute };
  }
  if (decision === "tombstone") {
    return { state: "tombstone-proposed", activeRoute: null, supersededBy: currentRoute };
  }
  return {
    state: "preserved",
    activeRoute: singleOwnerRole(input) === "current" ? currentRoute : null,
    supersededBy: null,
  };
}

function actionAdapter(decision, input) {
  if (decision === "adapt" && input.inputTypes.includes("passport")) {
    return { id: "media-forge.video-passport", version: adapterVersion };
  }
  if (decision === "adapt") {
    return { id: "media-forge.declared-ph-surface", version: adapterVersion };
  }
  return { id: `media-forge.migration-${decision}-proposal`, version: adapterVersion };
}

function recoveryOperation(decision) {
  if (decision === "adapt") return "restore-active-route";
  if (decision === "archive" || decision === "tombstone") return "restore-path";
  return "restore-pointer";
}

function riskTier(decision) {
  if (decision === "archive" || decision === "tombstone") return "high";
  if (decision === "adapt") return "medium";
  return "low";
}

function compileAction({ input, production, decision, reasonCodes }) {
  const intendedAfter = intendedState({ decision, input, production });
  const adapter = actionAdapter(decision, input);
  const actionSeed = [
    input.productionId,
    decision,
    input.path,
    input.kind,
    input.sha256,
    adapter.id,
    adapter.version,
  ].join("\0");
  const actionId = `phm_${sha256HexBytes(Buffer.from(actionSeed, "utf8")).slice(0, 24)}`;
  const idempotencyKey = sha256HexBytes(Buffer.from([
    "media-forge.production-house.migration.v1",
    actionId,
    input.sha256,
    canonicalJson(intendedAfter),
  ].join("\0"), "utf8"));

  return {
    actionId,
    idempotencyKey,
    productionId: input.productionId,
    decision,
    targetPath: input.path,
    before: { kind: input.kind, sha256: input.sha256 },
    intendedAfter,
    adapter,
    reasonCodes: [...new Set(reasonCodes)].sort(compareUnicodeCodePoints),
    riskTier: riskTier(decision),
    safeToApply: false,
    recovery: {
      precondition: { currentSha256: input.sha256 },
      operations: [{
        operation: recoveryOperation(decision),
        targetPath: input.path,
        expectedSha256: input.sha256,
      }],
    },
  };
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function buildMigrationPlan({ inventory, productionSelector, generatedAt }) {
  if (!inventory || typeof inventory !== "object" || !Array.isArray(inventory.inputs)) {
    throw new TypeError("inventory must be an inventoryWorkspace receipt.");
  }
  if (typeof productionSelector !== "string" || productionSelector.length === 0) {
    throw new MigrationPlanError("PRODUCTION_SELECTOR_REQUIRED", "productionSelector must be an explicit id or all.");
  }
  if (typeof generatedAt !== "string" || generatedAt.length === 0) {
    throw new TypeError("generatedAt must be a non-empty receipt timestamp string.");
  }
  if (typeof inventory.workspaceRoot !== "string" || inventory.workspaceRoot.length === 0) {
    throw new MigrationPlanError(
      "MIGRATION_WORKSPACE_REQUIRED",
      "The inventory receipt must identify its selected real workspace root.",
    );
  }

  const realWorkspaceRoot = fs.realpathSync(inventory.workspaceRoot);
  const migrationPlanSchemaPath = path.join(
    realWorkspaceRoot,
    ...migrationPlanSchemaRepositoryPath.split("/"),
  );
  const schemaInput = inventory.inputs.find((input) =>
    input.path === migrationPlanSchemaRepositoryPath && input.kind === "file");
  if (schemaInput === undefined) {
    throw new MigrationPlanError(
      "MIGRATION_SCHEMA_INPUT_MISSING",
      "The migration-plan schema read by the compiler must appear in audit inputs.",
    );
  }
  if (schemaInput.sha256 !== sha256FileHex(migrationPlanSchemaPath)) {
    throw new MigrationPlanError(
      "MIGRATION_SCHEMA_INPUT_STALE",
      "The migration-plan schema changed after inventory and must be inventoried again.",
    );
  }

  const productionById = new Map(
    (inventory.productions ?? []).map((production) => [production.productionId, production]),
  );
  if (productionSelector !== "all" && !productionById.has(productionSelector)) {
    throw new MigrationPlanError(
      "PRODUCTION_SELECTOR_UNKNOWN",
      `Unknown production selector: ${productionSelector}`,
    );
  }

  const selectedInputs = inventory.inputs.filter((input) =>
    input.productionId === "shared" ||
    productionSelector === "all" ||
    input.productionId === productionSelector ||
    input.claimantProductionIds?.includes(productionSelector));
  const findings = (inventory.findings ?? [])
    .filter((item) =>
      productionSelector === "all" ||
      item.path === null ||
      item.path === productionSelector ||
      item.path.startsWith(`${productionSelector}/`) ||
      item.path.startsWith("shared/"))
    .map((item) => structuredClone(item));
  const actions = selectedInputs.map((input) => {
    const production = productionById.get(input.productionId) ?? null;
    const classified = classifyDecision(input, production, findings);
    return compileAction({ input, production, ...classified });
  }).sort((left, right) => {
    const targetOrder = compareUnicodeCodePoints(left.targetPath, right.targetPath);
    return targetOrder === 0 ? compareUnicodeCodePoints(left.actionId, right.actionId) : targetOrder;
  });

  for (const [field, values] of [
    ["actionId", actions.map(({ actionId }) => actionId)],
    ["idempotencyKey", actions.map(({ idempotencyKey }) => idempotencyKey)],
  ]) {
    if (new Set(values).size !== values.length) {
      throw new MigrationPlanError(
        "MIGRATION_IDENTIFIER_COLLISION",
        `Duplicate ${field} is a blocking compiler error.`,
      );
    }
  }

  const plan = {
    schemaVersion: 1,
    generatedAt,
    productionSelector,
    actions,
    findings: findings.sort(compareFindings),
  };
  const validatePlan = compileSchema(migrationPlanSchemaPath);
  if (!validatePlan(plan)) {
    const error = new MigrationPlanError(
      "MIGRATION_PLAN_SCHEMA_INVALID",
      "Compiled migration plan violates the reviewed migration-plan schema.",
    );
    error.validationErrors = structuredClone(validatePlan.errors ?? []);
    throw error;
  }

  // Deliberately external only: callers may hash the returned plan, but the plan never self-hashes.
  return deepFreeze(plan);
}
