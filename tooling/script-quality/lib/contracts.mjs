import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SCRIPT_QUALITY_SCHEMA_VERSION = 1;
export const DEFAULT_PROFILE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../shared/script-quality/profiles/media-forge.vi.v1.json",
);

const MODES = new Set(["content", "voice"]);
const FORMATS = new Set(["json", "text"]);
const BLOCKED_FLAGS = new Set(["--output", "--report", "--write", "--fix", "--in-place"]);

export function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function normalizeForComparison(value) {
  return String(value)
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("vi");
}

export function parseCliArgs(argv) {
  if (argv.some((arg) => BLOCKED_FLAGS.has(arg))) {
    throw new Error("Script Quality Gate is report-only; output/write flags are not supported.");
  }

  let sourcePath;
  let profilePath = DEFAULT_PROFILE_PATH;
  let mode;
  let format = "json";
  let failOn;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--profile") {
      profilePath = argv[++index];
    } else if (arg === "--mode") {
      mode = argv[++index];
    } else if (arg === "--format") {
      format = argv[++index];
    } else if (arg === "--fail-on") {
      failOn = argv[++index];
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!sourcePath) {
      sourcePath = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!sourcePath) throw new Error("Missing script path.");
  if (mode && !MODES.has(mode)) throw new Error(`Unsupported mode: ${mode}`);
  if (!FORMATS.has(format)) throw new Error(`Unsupported format: ${format}`);
  if (failOn && failOn !== "error") {
    throw new Error(`Unsupported --fail-on value: ${failOn}. P1 only supports "error".`);
  }

  return {
    sourcePath: path.resolve(sourcePath),
    profilePath: path.resolve(profilePath),
    mode,
    format,
    failOn,
  };
}

export function validateProfile(profile) {
  const errors = [];
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    return ["profile must be an object"];
  }
  if (profile.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (typeof profile.profileId !== "string" || !profile.profileId.trim()) {
    errors.push("profileId must be a non-empty string");
  }
  if (profile.language !== "vi") errors.push("language must be vi");

  for (const key of ["contentWordsPerSegment", "voiceWordsPerSegment"]) {
    if (!Number.isInteger(profile.budgets?.[key]) || profile.budgets[key] < 1) {
      errors.push(`budgets.${key} must be a positive integer`);
    }
  }
  for (const key of ["firstPerson", "secondPerson"]) {
    if (typeof profile.preferredVoice?.[key] !== "string" || !profile.preferredVoice[key].trim()) {
      errors.push(`preferredVoice.${key} must be a non-empty string`);
    }
  }
  if (!Array.isArray(profile.protectedTerms) || profile.protectedTerms.some((item) => typeof item !== "string")) {
    errors.push("protectedTerms must be an array of strings");
  }
  if (profile.naturalVietnamese !== undefined) {
    const nv = profile.naturalVietnamese;
    if (!Array.isArray(nv?.tells) || !Array.isArray(nv?.density)) errors.push("naturalVietnamese needs tells[] and density[]");
    for (const item of [...(nv?.tells ?? []), ...(nv?.density ?? [])]) {
      try { new RegExp(item.pattern, "giu"); } catch { errors.push(`naturalVietnamese pattern ${item.id} is not a valid regex`); }
    }
  }
  for (const key of ["fillerOpeners", "vagueIntensifiers"]) {
    if (!Array.isArray(profile.patterns?.[key]) || profile.patterns[key].some((item) => typeof item !== "string")) {
      errors.push(`patterns.${key} must be an array of strings`);
    }
  }
  return errors;
}

export function loadProfile(profilePath = DEFAULT_PROFILE_PATH) {
  if (!fs.existsSync(profilePath)) throw new Error(`Profile not found: ${profilePath}`);
  const profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
  const errors = validateProfile(profile);
  if (errors.length) throw new Error(`Invalid profile:\n- ${errors.join("\n- ")}`);
  return profile;
}

function segmentFrom(value, index, fallbackLine) {
  if (typeof value === "string") {
    return { index: index + 1, id: index + 1, line: fallbackLine, text: value };
  }
  if (value && typeof value === "object" && typeof value.text === "string") {
    return {
      index: index + 1,
      id: value.id ?? index + 1,
      line: Number.isInteger(value.line) ? value.line : fallbackLine,
      text: value.text,
    };
  }
  throw new Error(`Segment ${index + 1} must be a string or an object with a text string.`);
}

function parseJsonSource(parsed) {
  let values;
  let metadata = {};
  if (Array.isArray(parsed)) {
    values = parsed;
  } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.segments)) {
    values = parsed.segments;
    metadata = {
      fixture: parsed.fixture,
      meta: parsed.meta,
      declaredMode: parsed.fixture?.mode ?? parsed.meta?.mode,
    };
  } else {
    throw new Error("JSON input must be an array or an object with a segments array.");
  }
  return {
    segments: values.map((value, index) => segmentFrom(value, index, index + 1)),
    metadata,
  };
}

function parseTextSource(raw) {
  // content scripts in shared/content-library (*.script.md) keep their lines as "B1. …"; when present, audit only those
  const text = raw.toString("utf8");
  const bLines = [...text.matchAll(/^B(\d+)\.\s+(.+)$/gmu)];
  if (bLines.length) {
    return { segments: bLines.map((m, i) => ({ index: i + 1, id: `B${m[1]}`, line: Number(m[1]), text: m[2].trim() })), metadata: { declaredMode: "content" } };
  }
  const segments = [];
  let inFence = false;
  raw.toString("utf8").split(/\r?\n/u).forEach((lineText, lineIndex) => {
    const trimmed = lineText.trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      return;
    }
    if (inFence || !trimmed || /^#{1,6}\s/u.test(trimmed) || trimmed === "---") return;
    segments.push(segmentFrom(trimmed.replace(/^[-*]\s+/u, ""), segments.length, lineIndex + 1));
  });
  return { segments, metadata: {} };
}

export function loadScriptSource(sourcePath) {
  if (!fs.existsSync(sourcePath)) throw new Error(`Script not found: ${sourcePath}`);
  const raw = fs.readFileSync(sourcePath);
  const extension = path.extname(sourcePath).toLowerCase();
  const parsed = extension === ".json"
    ? parseJsonSource(JSON.parse(raw.toString("utf8")))
    : parseTextSource(raw);
  return {
    ...parsed,
    raw,
    sourcePath,
    sourceSha256: sha256(raw),
  };
}

export function makeFinding({
  ruleId,
  findingType,
  severity,
  confidence,
  scope = "segment",
  segment,
  excerpt,
  message,
  suggestion,
  occurrences = 1,
  falsePositiveRisk,
}) {
  return {
    ruleId,
    findingType,
    severity,
    confidence,
    scope,
    segment: segment
      ? { index: segment.index, id: segment.id, line: segment.line }
      : null,
    excerpt,
    message,
    suggestion,
    occurrences,
    falsePositiveRisk,
  };
}

export function summarizeFindings(findings) {
  const counts = { error: 0, warning: 0, preference: 0, heuristic: 0 };
  for (const finding of findings) counts[finding.severity] += 1;
  const status = counts.error > 0
    ? "needs_author_decision"
    : findings.length > 0
      ? "review_comment"
      : "no_change";
  return { status, counts, total: findings.length };
}

export function buildReport({ source, profile, mode, findings }) {
  const summary = summarizeFindings(findings);
  return {
    schemaVersion: SCRIPT_QUALITY_SCHEMA_VERSION,
    sourcePath: source.sourcePath,
    sourceSha256: source.sourceSha256,
    profileId: profile.profileId,
    language: profile.language,
    mode,
    status: summary.status,
    summary: {
      segmentCount: source.segments.length,
      findingCount: summary.total,
      bySeverity: summary.counts,
    },
    findings,
    manualChecks: [
      {
        id: "meaning-and-facts-preserved",
        required: true,
        statement: "Review confirms no claim, example, statistic, quote or opinion was invented or removed.",
      },
      {
        id: "author-voice-preserved",
        required: true,
        statement: "Review confirms any proposed edit is the minimum effective change and preserves author voice.",
      }
    ],
    policy: {
      reportOnly: true,
      sourceMutationAllowed: false,
      aiAuthorshipDetection: false,
      subjectiveFindingsBlockProduction: false,
    },
  };
}

export function renderTextReport(report) {
  const lines = [
    `Script Quality Gate: ${report.status}`,
    `Source: ${report.sourcePath}`,
    `Profile: ${report.profileId} · mode=${report.mode}`,
    `Segments: ${report.summary.segmentCount} · findings=${report.summary.findingCount}`,
  ];
  for (const finding of report.findings) {
    const location = finding.segment ? `segment ${finding.segment.index}` : finding.scope;
    lines.push(`[${finding.severity}] ${finding.ruleId} (${location}): ${finding.message}`);
  }
  if (!report.findings.length) lines.push("No findings. Manual preservation receipt is still required.");
  return `${lines.join("\n")}\n`;
}
