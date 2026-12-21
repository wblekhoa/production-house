import fs from "node:fs";
import path from "node:path";
import { adaptPassportLegacy } from "../adapters/passport-legacy.mjs";
import {
  adaptPassportV2,
  inferredVariantFields,
  mapPassportStatus,
  passportAdapterMetadata,
} from "../adapters/passport-v2.mjs";
import { sha256HexBytes } from "../lib/hash.mjs";
import { resolveContained } from "../lib/paths.mjs";
import { compileSchema } from "../lib/schema.mjs";

const normalizedSourcePath = (workspaceRoot, realSourcePath) =>
  path.relative(fs.realpathSync(workspaceRoot), realSourcePath).split(path.sep).join("/");
const sortedUnique = (values) => [...new Set(values)].sort((left, right) => left.localeCompare(right));
const isPassportObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function schemaFindings(errors, sourcePath) {
  return [...(errors ?? [])]
    .map((error) => ({
      code: "passport_schema_invalid",
      path: sourcePath,
      pointer: error.instancePath ?? "",
      keyword: error.keyword ?? "unknown",
      message: error.message ?? "Schema validation failed.",
      blocking: true,
    }))
    .sort((left, right) =>
      [left.pointer, left.keyword, left.message].join("\0").localeCompare(
        [right.pointer, right.keyword, right.message].join("\0"),
      ),
    );
}

function passportLimitations(classification, manifest) {
  if (classification === "invalid-json") return ["graph_record_unavailable"];
  const limitations = inferredVariantFields(manifest, classification).map(
    (field) => `inferred_field:${field}`,
  );
  if (!isPassportObject(manifest)) limitations.push("passport_root_not_object");
  if (classification === "legacy") limitations.push("legacy_source_format");
  if (mapPassportStatus(manifest?.status) === "draft" && !["planning", "draft", "draft-review"].includes(manifest?.status)) {
    limitations.push("passport_status_unmapped");
  }
  if (
    manifest?.rights === null ||
    typeof manifest?.rights !== "object" ||
    Array.isArray(manifest.rights)
  ) {
    limitations.push("rights_unknown");
  }
  limitations.push("reuse_scope_conservative");
  return sortedUnique(limitations);
}

export function readAndClassifyPassport({ workspaceRoot, sourcePath, schema }) {
  const realSourcePath = resolveContained(workspaceRoot, sourcePath);
  const stableSourcePath = normalizedSourcePath(workspaceRoot, realSourcePath);
  const rawBytes = fs.readFileSync(realSourcePath);
  const sourceSha256 = sha256HexBytes(rawBytes);

  let manifest;
  let parseError = null;
  try {
    manifest = JSON.parse(rawBytes.toString("utf8"));
  } catch (error) {
    parseError = { name: error.name, message: error.message };
    manifest = null;
  }

  let classification;
  let findings = [];
  if (parseError !== null) {
    classification = "invalid-json";
    findings = [
      {
        code: "passport_invalid_json",
        path: stableSourcePath,
        pointer: null,
        keyword: null,
        message: parseError.message,
        blocking: true,
      },
    ];
  } else if (!isPassportObject(manifest)) {
    classification = "legacy";
    findings = [
      {
        code: "passport_root_not_object",
        path: stableSourcePath,
        pointer: "",
        keyword: "type",
        message: "Passport root must be a JSON object.",
        blocking: true,
      },
    ];
  } else if (manifest?.schemaVersion !== 2) {
    classification = "legacy";
  } else {
    const validateVideoV2 = typeof schema === "function" ? schema : compileSchema(schema);
    if (validateVideoV2(manifest)) {
      classification = "valid-v2";
    } else {
      classification = "partial-v2";
      findings = schemaFindings(validateVideoV2.errors, stableSourcePath);
    }
  }

  return {
    classification,
    manifest,
    parseError,
    findings,
    limitations: passportLimitations(classification, manifest),
    sourcePath: stableSourcePath,
    sourceSha256,
  };
}

export function adaptPassport(classifiedPassport) {
  if (classifiedPassport.classification === "invalid-json") {
    return {
      authoritative: false,
      production: null,
      variants: [],
      adapter: passportAdapterMetadata("invalid-json"),
    };
  }
  if (classifiedPassport.classification === "legacy") {
    return adaptPassportLegacy(classifiedPassport);
  }
  if (["valid-v2", "partial-v2"].includes(classifiedPassport.classification)) {
    return adaptPassportV2(classifiedPassport);
  }
  throw new TypeError(`Unsupported passport classification: ${classifiedPassport.classification}`);
}
