#!/usr/bin/env node
import {trusted} from '../../workspace.mjs';
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  loadVideoContext,
  parseArgs,
  resolveProfile,
  videoPaths
} from "./lib/contracts.mjs";
import { computeInputHash } from "./lib/hash.mjs";
import {
  classifyAudio,
  classifyVideo,
  compareStaticFrames,
  extractFrames,
  measureLoudness,
  probeMedia,
  runCommand
} from "./lib/media.mjs";
import { loadReport, writeReport } from "./lib/report.mjs";

function safeStamp(value) {
  return String(value).replace(/[^0-9A-Za-z.-]+/g, "-");
}

function combinedStatus(statuses) {
  if (statuses.includes("fail")) return "fail";
  if (statuses.some((status) => status === "warn" || status === "visual-review-required")) return "warn";
  return "pass";
}

export function classifyBaselineStatus({ baseline, composition, profile }) {
  if (
    composition?.status === "fail" ||
    baseline?.video?.status === "fail" ||
    baseline?.duration?.status === "fail"
  ) {
    return "fail";
  }
  if (baseline?.audio?.status === "fail") {
    return profile?.normalizeAudio ? "audio-remediation-required" : "fail";
  }
  return combinedStatus([
    composition?.status,
    baseline?.video?.status,
    baseline?.audio?.status,
    baseline?.duration?.status
  ]);
}

export function classifyIssue(issue) {
  const classifications = {
    accepted: {
      composition_self_attribute_selector: "Single-mount composition; sibling-instance leakage is outside the current migration gate.",
      pointer_events_none: "Intentional non-interactive visual layer.",
      timeline_track_too_dense: "Maintainability warning only; migration gates do not authorize composition refactoring."
    },
    "migration-required": {
      google_fonts_import: "Font localization is a separately approved migration; preserve current typography in this gate.",
      font_family_without_font_face: "Font ownership requires a separately approved migration; preserve current typography in this gate.",
      gsap_studio_edit_blocked: "GSAP ownership cleanup requires a separately approved composition migration."
    }
  };
  for (const [classification, reasons] of Object.entries(classifications)) {
    if (reasons[issue.code]) {
      return {
        ...issue,
        classification,
        classificationReason: reasons[issue.code]
      };
    }
  }
  return {
    ...issue,
    classification: "visual-review-required",
    classificationReason: "No deterministic classification exists; user review is required."
  };
}

function collectIssues(value, trail = []) {
  if (!value || typeof value !== "object") return [];
  const found = [];
  if (typeof value.message === "string" && (value.code || value.severity)) {
    found.push(classifyIssue({
      path: trail.join("."),
      severity: String(value.severity || "warning"),
      code: String(value.code || "runtime_issue"),
      message: value.message
    }));
  }
  for (const [key, child] of Object.entries(value)) {
    if (Array.isArray(child)) {
      child.forEach((entry, index) => found.push(...collectIssues(entry, [...trail, key, String(index)])));
    } else if (child && typeof child === "object") {
      found.push(...collectIssues(child, [...trail, key]));
    }
  }
  return found;
}

function compositionPackage(context) {
  return JSON.parse(fs.readFileSync(path.join(context.variant.compositionDir, "package.json"), "utf8"));
}

function captionZoneFlag(zone) {
  if (!Array.isArray(zone) || zone.length !== 4 || zone.some((value) => !Number.isFinite(Number(value)))) {
    throw new Error("Manifest qa.captionZone must contain four normalized numbers.");
  }
  const [x0, y0, x1, y1] = zone.map(Number);
  return `--caption-zone=x0=${x0};y0=${y0};x1=${x1};y1=${y1};severity=warning;seek=1`;
}

function runCompositionChecks(context) {
  const cwd = context.variant.compositionDir;
  const canonical = runCommand("npm", ["run", "check"], { cwd });
  const packageJson = compositionPackage(context);
  let v2 = { status: "skipped", ok: true, issues: [], result: null };
  if (packageJson.scripts?.["check:v2"]) {
    const result = runCommand("npm", [
      "run", "--silent", "check:v2", "--", "--json",
      captionZoneFlag(context.variant.qa.captionZone),
      "--frame-check=severity=error;seek=.5;tol=2"
    ], { cwd });
    let payload = null;
    try {
      payload = JSON.parse(result.stdout.trim());
    } catch (error) {
      payload = { ok: false, parseError: error.message, stdout: result.stdout, stderr: result.stderr };
    }
    const issues = collectIssues(payload);
    v2 = {
      status: result.status === 0 && payload.ok === true
        ? (issues.length ? "warn" : "pass")
        : "fail",
      ok: result.status === 0 && payload.ok === true,
      issues,
      result: payload,
      stderr: result.stderr
    };
  }
  const canonicalStatus = canonical.status === 0 ? "pass" : "fail";
  return {
    status: combinedStatus([canonicalStatus, v2.status]),
    canonical: {
      status: canonicalStatus,
      stdout: canonical.stdout,
      stderr: canonical.stderr
    },
    v2
  };
}

export function readCompositionDuration(context) {
  const html = fs.readFileSync(path.join(context.variant.compositionDir, "index.html"), "utf8");
  const tag = html.match(/<[^>]+\bdata-composition-id=["'][^"']+["'][^>]*>/i)?.[0] || "";
  const duration = Number(tag.match(/\bdata-duration=["']([0-9.]+)["']/i)?.[1]);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("Unable to resolve composition data-duration.");
  }
  return duration;
}

function classifyDuration(probe, context) {
  const planned = readCompositionDuration(context);
  const tolerance = 1 / context.variant.format.fps;
  const delta = Math.abs(probe.format.durationSeconds - planned);
  return {
    status: delta <= tolerance ? "pass" : "fail",
    plannedSeconds: planned,
    actualSeconds: probe.format.durationSeconds,
    toleranceSeconds: tolerance,
    deltaSeconds: delta,
    issues: delta <= tolerance
      ? []
      : [`duration delta ${delta.toFixed(6)}s exceeds one-frame tolerance ${tolerance.toFixed(6)}s`]
  };
}

function versionLine(command) {
  const result = runCommand(command, ["-version"]);
  return result.status === 0 ? result.stdout.split(/\r?\n/)[0] : "unavailable";
}

function evidenceDir(paths, generatedAt, mode) {
  return path.join(paths.qaDir, "evidence", safeStamp(generatedAt), mode);
}

function findFramesAt(frames, timestamps) {
  return timestamps.map((timestamp) => {
    const match = frames.find((frame) => Math.abs(frame.timestamp - timestamp) < 1e-6);
    if (!match) throw new Error(`Missing evidence frame at ${timestamp}s.`);
    return match;
  });
}

export function validateQaRequest({ context, profile, mode, report, inputHash }) {
  if (!context?.variant?.key) throw new Error("Missing explicit --variant.");
  if (!profile?.name) throw new Error("Missing explicit --profile.");
  if (!new Set(["baseline", "candidate"]).has(mode)) {
    throw new Error(`Unsupported QA mode: ${mode}`);
  }
  if (mode === "candidate") {
    if (!report) throw new Error("Candidate QA requires a baseline report.");
    if (report.source?.inputHash !== inputHash) {
      report.approval.status = "stale";
      throw new Error("Candidate QA rejected: stale input hash.");
    }
    if (report.approval?.editorReview !== "approved") {
      throw new Error("Candidate QA requires explicit editor approval.");
    }
    if (!report.approval?.candidate) {
      throw new Error("Candidate QA requires a rendered candidate path.");
    }
  }
}

function mediaEvidence(filePath, context, profile) {
  const probe = probeMedia(filePath);
  const loudness = measureLoudness(filePath);
  const video = classifyVideo(probe, context.variant);
  const audio = classifyAudio(loudness, profile);
  const duration = classifyDuration(probe, context);
  return {
    status: combinedStatus([video.status, audio.status, duration.status]),
    file: filePath,
    probe,
    loudness,
    video,
    audio,
    duration
  };
}

function newProjectBaselineEvidence(context, composition) {
  if (context.variant.qa.baselinePolicy !== "new-project") {
    throw new Error(`Missing baseline master: ${context.variant.masterPath}`);
  }
  const pending = { status: "pending-candidate", issues: [] };
  return {
    status: composition.status === "fail" ? "fail" : "pass",
    availability: "absent-approved-new-project",
    policy: "new-project",
    expectedFile: context.variant.masterPath,
    file: null,
    probe: null,
    loudness: null,
    video: structuredClone(pending),
    audio: structuredClone(pending),
    duration: structuredClone(pending),
    frames: [],
    issues: ["No production master exists; candidate media gates remain mandatory."]
  };
}

export function runQa({ context, profile, mode }) {
  if (!trusted(process.cwd())) throw Error('Composition QA requires a trusted studio.');
  const paths = videoPaths(context, profile.name);
  const inputHash = computeInputHash(context);
  const existing = loadReport(paths);
  try {
    validateQaRequest({ context, profile, mode, report: existing, inputHash });
  } catch (error) {
    if (existing?.approval?.status === "stale") writeReport(paths, existing);
    throw error;
  }
  const generatedAt = new Date().toISOString();
  const composition = runCompositionChecks(context);
  const timestamps = context.variant.qa.reviewTimestamps;
  if (!Array.isArray(timestamps) || timestamps.length < 5) {
    throw new Error("Manifest qa.reviewTimestamps must contain at least five timestamps.");
  }

  if (mode === "baseline") {
    let baseline;
    if (fs.existsSync(context.variant.masterPath)) {
      baseline = mediaEvidence(context.variant.masterPath, context, profile);
      baseline.frames = extractFrames(
        context.variant.masterPath,
        timestamps,
        evidenceDir(paths, generatedAt, "baseline")
      );
      baseline.status = classifyBaselineStatus({ baseline, composition, profile });
    } else {
      baseline = newProjectBaselineEvidence(context, composition);
    }
    const report = {
      schemaVersion: 1,
      videoSlug: context.variant.slug,
      variant: context.variant.key,
      profile: profile.name,
      generatedAt,
      toolVersions: {
        ffmpeg: versionLine("ffmpeg"),
        ffprobe: versionLine("ffprobe"),
        hyperframesV2: "0.7.54"
      },
      source: {
        composition: context.variant.composition,
        inputHash
      },
      checks: {
        composition,
        baseline,
        candidate: { status: "pending" }
      },
      approval: {
        editorReview: "pending",
        status: "pending",
        candidate: null,
        promotedMaster: null
      }
    };
    return writeReport(paths, report);
  }

  const candidatePath = path.resolve(context.videoDir, existing.approval.candidate);
  if (!fs.existsSync(candidatePath)) throw new Error(`Missing candidate file: ${candidatePath}`);
  const candidate = mediaEvidence(candidatePath, context, profile);
  candidate.frames = extractFrames(
    candidatePath,
    timestamps,
    evidenceDir(paths, generatedAt, "candidate")
  );
  const staticTimestamps = Array.isArray(context.variant.qa.staticTimestamps)
    ? context.variant.qa.staticTimestamps
    : [];
  const baselineFrames = existing.checks.baseline.frames || [];
  if (!staticTimestamps.length) {
    candidate.staticComparison = {
      status: "visual-review-required",
      reason: "No static timestamps are configured.",
      results: []
    };
  } else if (!baselineFrames.length && existing.checks.baseline.policy === "new-project") {
    candidate.staticComparison = {
      status: "visual-review-required",
      reason: "New-project baseline has no media frames; compare candidate frames with approved editor evidence.",
      results: []
    };
  } else {
    candidate.staticComparison = compareStaticFrames(
      findFramesAt(baselineFrames, staticTimestamps),
      findFramesAt(candidate.frames, staticTimestamps)
    );
  }
  candidate.manualVisual = {
    status: "pending",
    checks: ["UI readability", "crop and timing", "border and shadow", "editor/render parity"]
  };
  candidate.status = combinedStatus([
    candidate.status,
    composition.status,
    candidate.staticComparison.status,
    "warn"
  ]);
  const report = {
    ...existing,
    generatedAt,
    toolVersions: {
      ffmpeg: versionLine("ffmpeg"),
      ffprobe: versionLine("ffprobe"),
      hyperframesV2: "0.7.54"
    },
    source: { ...existing.source, inputHash },
    checks: {
      ...existing.checks,
      composition,
      candidate
    }
  };
  return writeReport(paths, report);
}

function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const videoDir = positional[0];
  if (!videoDir) {
    throw new Error("Usage: video:qa VIDEO_DIR --variant KEY --profile PROFILE --mode baseline|candidate [--json]");
  }
  if (typeof flags.variant !== "string") throw new Error("Missing explicit --variant.");
  if (typeof flags.profile !== "string") throw new Error("Missing explicit --profile.");
  if (typeof flags.mode !== "string") throw new Error("Missing explicit --mode.");
  const context = loadVideoContext(videoDir, flags.variant==='primary' ? undefined : flags.variant);
  const profile = resolveProfile(flags.profile);
  const report = runQa({ context, profile, mode: flags.mode });
  if (flags.json) console.log(JSON.stringify(report, null, 2));
  else console.log(`${report.videoSlug} ${report.variant} ${flags.mode}: ${report.checks[flags.mode]?.status || "recorded"}`);
  if (report.checks[flags.mode]?.status === "fail") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
