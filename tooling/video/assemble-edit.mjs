#!/usr/bin/env node
// Edit-as-data assembler (PH film harness P1, 2026-10-02).
// An edit is a JSON file (source/edit/<name>.edit.json). This script is the only sanctioned way to
// cut generated clips together:
//   1. Gate: every cut point is checked against speech measured in the source clip, never against
//      times written in a prompt. A cut inside a measured speech region (plus padding) fails.
//   2. Render: ffmpeg runs from an argv array (no shell), so no shell can rewrite the filter graph.
//   3. Verify: the rendered file is measured. Each segment's audio envelope must match its source
//      window, and total duration must match the timeline within one frame.
// Usage: node tooling/video/assemble-edit.mjs <edit.json> [--check-only | --verify-only] [--json]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { probeMedia, measureLoudness } from "./lib/media.mjs";
import { decodeMono, envelopeDb, speechRegions, envelopeMatch, zcrDistance, cutInsideSpeech, round } from "./lib/speech.mjs";

const FADE = 0.04;
const MIN_CORRELATION = 0.9;
const MAX_LAG_WINDOWS = 1;
const SPLICE_JUMP_DB = 12;
const MAX_ZCR_DISTANCE = 0.02;

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function findVideoDir(start) {
  let dir = path.dirname(path.resolve(start));
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "video.json"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error(`No video.json above ${start}; an edit belongs to one video folder.`);
}

export function loadEdit(editPath) {
  const edit = JSON.parse(fs.readFileSync(editPath, "utf8"));
  const problems = [];
  if (edit.schemaVersion !== 1 || edit.kind !== "media-forge-edit") problems.push("Expected schemaVersion 1 and kind media-forge-edit.");
  if (typeof edit.output !== "string" || !edit.output.endsWith(".mp4")) problems.push("output must be a video-relative .mp4 path.");
  if (!Array.isArray(edit.segments) || edit.segments.length === 0) problems.push("segments must list at least one segment.");
  for (const [i, s] of (edit.segments ?? []).entries()) {
    if (typeof s?.id !== "string" || typeof s?.source !== "string") problems.push(`segments[${i}] needs id and source.`);
    if (!Number.isFinite(s?.in) || !Number.isFinite(s?.out) || s.in < 0 || s.out <= s.in) problems.push(`segments[${i}] needs 0 <= in < out (seconds in the source clip).`);
  }
  if (problems.length) throw new Error(`Invalid edit ${editPath}:\n- ${problems.join("\n- ")}`);
  return edit;
}

// Gate 1: cut points against measured speech in each source.
export function checkCuts(edit, videoDir) {
  const pad = Number.isFinite(edit.speechPadSeconds) ? edit.speechPadSeconds : 0.12;
  const findings = [];
  const sources = new Map();
  const segments = edit.segments.map((segment) => {
    let s = segment;
    const file = path.resolve(videoDir, s.source);
    if (!fs.existsSync(file)) {
      findings.push({ severity: "error", code: "SOURCE_MISSING", segment: s.id, message: `Source clip not found: ${s.source}` });
      return { ...s, file };
    }
    if (!sources.has(file)) {
      const probe = probeMedia(file);
      const speech = speechRegions(decodeMono(file));
      sources.set(file, { duration: probe.format.durationSeconds || durationOf(file), fps: probe.video.fps || 24, speech, sha256: sha256(file) });
    }
    const src = sources.get(file);
    // Cuts land on frame boundaries. A trim between frames makes the video segment longer than its
    // audio; concat then pads the audio and every later splice drifts out of sync (measured 2026-10-02).
    const snap = (t) => Math.round(t * src.fps) / src.fps;
    const declared = { in: s.in, out: s.out };
    s = { ...s, in: round(snap(s.in), 4), out: round(Math.min(snap(s.out), Math.floor(src.duration * src.fps) / src.fps), 4), declared };
    if (s.declared.out > src.duration + 0.02) findings.push({ severity: "error", code: "OUT_PAST_SOURCE_END", segment: s.id, message: `out ${s.declared.out}s is past the source end ${round(src.duration)}s.` });
    // A clip's natural start/end is not our cut; only trims we choose can truncate a line.
    for (const [edge, t] of [["in", s.in], ["out", s.out]]) {
      const natural = (edge === "in" && t <= 0.01) || (edge === "out" && t >= src.duration - 0.01);
      if (natural) continue;
      const hit = cutInsideSpeech(t, src.speech.regions, pad);
      if (hit && typeof s.allowCutInSpeech !== "string") {
        findings.push({ severity: "error", code: "CUT_INSIDE_SPEECH", segment: s.id, message: `${edge}-point ${t}s falls inside measured speech ${hit.start}-${hit.end}s (pad ${pad}s) in ${s.source}. The line would be cut.`, fixHint: `Move ${edge} to ${edge === "in" ? `≤ ${round(hit.start - pad)}` : `≥ ${round(hit.end + pad)}`}s, or cut between phrases. Declare allowCutInSpeech with a reason only for a deliberate cut-off line.` });
      } else if (hit) {
        findings.push({ severity: "warning", code: "CUT_INSIDE_SPEECH_ALLOWED", segment: s.id, message: `${edge}-point ${t}s cuts speech ${hit.start}-${hit.end}s by declared intent: ${s.allowCutInSpeech}` });
      }
    }
    return { ...s, file, sourceDuration: round(src.duration), speech: src.speech, sourceSha256: src.sha256 };
  });
  return { findings, segments, pad };
}

function durationOf(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(r.stdout.trim());
}

// Gate 2: render from argv. The filter graph is one argv element; nothing re-parses it.
export function render(edit, segments, outFile) {
  const first = probeMedia(segments[0].file).video;
  const w = edit.width ?? first.width, h = edit.height ?? first.height, fps = edit.fps ?? first.fps;
  const parts = [];
  const labels = [];
  segments.forEach((s, i) => {
    const len = round(s.out - s.in, 4);
    const fades = [i > 0 ? `afade=t=in:d=${FADE}` : null, i < segments.length - 1 ? `afade=t=out:st=${round(len - FADE, 4)}:d=${FADE}` : null].filter(Boolean);
    parts.push(`[${i}:v]trim=${s.in}:${s.out},setpts=PTS-STARTPTS,scale=${w}:${h},fps=${fps},setsar=1,format=yuv420p[v${i}]`);
    parts.push(`[${i}:a]atrim=${s.in}:${s.out},asetpts=PTS-STARTPTS,aresample=48000${fades.length ? `,${fades.join(",")}` : ""}[a${i}]`);
    labels.push(`[v${i}][a${i}]`);
  });
  const graph = `${parts.join(";")};${labels.join("")}concat=n=${segments.length}:v=1:a=1[v][a]`;
  const args = ["-v", "error", "-y", ...segments.flatMap((s) => ["-i", s.file]), "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-c:a", "aac", "-b:a", "192k", outFile];
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const result = spawnSync("ffmpeg", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${result.stderr}`);
  return { width: w, height: h, fps, filterGraph: graph };
}

// Gate 3: measure the rendered file against each source window.
export function verifyOutput(segments, outFile) {
  const findings = [];
  if (!fs.existsSync(outFile)) return { findings: [{ severity: "error", code: "OUTPUT_MISSING", message: `No rendered output at ${outFile}` }], segments: [] };
  const fps = probeMedia(outFile).video.fps || 24;
  const expected = segments.reduce((t, s) => t + (s.out - s.in), 0);
  const actual = durationOf(outFile);
  if (Math.abs(actual - expected) > 1 / fps + 0.02) findings.push({ severity: "error", code: "DURATION_MISMATCH", message: `Output is ${round(actual, 3)}s; the timeline is ${round(expected, 3)}s.` });
  const outAudio = decodeMono(outFile);
  const SR = 16000;
  let offset = 0;
  const measured = segments.map((s, i) => {
    const len = s.out - s.in;
    // Skip the fade edges so they do not dilute the comparison.
    const a = outAudio.subarray(Math.round((offset + FADE) * SR), Math.round((offset + len - FADE) * SR));
    const b = decodeMono(s.file, { start: s.in + FADE, end: s.out - FADE });
    const ea = envelopeDb(a), eb = envelopeDb(b);
    const spread = (env) => Math.max(...env) - Math.min(...env);
    let result;
    if (spread(eb) < 6) {
      const mean = (env) => env.reduce((x, y) => x + y, 0) / env.length;
      const diff = Math.abs(mean(ea) - mean(eb));
      result = { method: "level", levelDiffDb: round(diff), pass: diff < 6 };
    } else {
      const m = envelopeMatch(ea, eb, 2);
      const zcr = zcrDistance(a, b, ea, eb);
      result = { method: "envelope", correlation: m.correlation, lagWindows: m.lag, zcrDistance: zcr, pass: m.correlation >= MIN_CORRELATION && Math.abs(m.lag) <= MAX_LAG_WINDOWS && zcr <= MAX_ZCR_DISTANCE };
    }
    if (!result.pass) findings.push({ severity: "error", code: "SEGMENT_AUDIO_MISMATCH", segment: s.id, message: `Rendered audio at ${round(offset)}-${round(offset + len)}s does not match ${s.source} ${s.in}-${s.out}s (${JSON.stringify(result)}). Wrong source, offset or trim.` });
    if (i > 0) {
      const before = outAudio.subarray(Math.round((offset - 0.25) * SR), Math.round((offset - FADE) * SR));
      const after = outAudio.subarray(Math.round((offset + FADE) * SR), Math.round((offset + 0.25) * SR));
      const lvl = (x) => 10 * Math.log10(x.reduce((t, v) => t + v * v, 0) / Math.max(1, x.length) + 1e-12);
      const jump = Math.abs(lvl(before) - lvl(after));
      if (jump > SPLICE_JUMP_DB) findings.push({ severity: "warning", code: "SPLICE_LEVEL_JUMP", segment: s.id, message: `Level jumps ${round(jump)} dB at the splice into ${s.id} (${round(offset)}s). Check room tone continuity.` });
    }
    const row = { id: s.id, outputStart: round(offset, 3), outputEnd: round(offset + len, 3), ...result };
    offset += len;
    return row;
  });
  const loudness = measureLoudness(outFile);
  if (loudness.truePeakDbtp > -1) findings.push({ severity: "warning", code: "TRUE_PEAK_HIGH", message: `True peak ${loudness.truePeakDbtp} dBTP is above -1 dBTP.` });
  return { findings, segments: measured, durationSeconds: round(actual, 3), expectedSeconds: round(expected, 3), loudness };
}

function main() {
  const args = process.argv.slice(2);
  const editPath = args.find((a) => !a.startsWith("--"));
  const checkOnly = args.includes("--check-only"), verifyOnly = args.includes("--verify-only"), json = args.includes("--json");
  if (!editPath || (checkOnly && verifyOnly)) {
    console.error("Usage: node tooling/video/assemble-edit.mjs <edit.json> [--check-only | --verify-only] [--json]");
    process.exit(2);
  }
  const edit = loadEdit(editPath);
  const videoDir = findVideoDir(editPath);
  const outFile = path.resolve(videoDir, edit.output);
  const cut = checkCuts(edit, videoDir);
  const report = { schemaVersion: 1, kind: "media-forge-edit-receipt", edit: path.relative(videoDir, path.resolve(editPath)), editSha256: sha256(editPath), output: edit.output, checkedAt: new Date().toISOString(), cutGate: { padSeconds: cut.pad, segments: cut.segments.map((s) => ({ id: s.id, source: s.source, in: s.in, out: s.out, declared: s.declared, sourceDuration: s.sourceDuration, sourceSha256: s.sourceSha256, speech: s.speech })) }, findings: [...cut.findings] };
  const blocked = cut.findings.some((f) => f.severity === "error");
  if (!blocked && !checkOnly) {
    if (!verifyOnly) report.render = render(edit, cut.segments, outFile);
    const verified = verifyOutput(cut.segments, outFile);
    report.findings.push(...verified.findings);
    report.outputCheck = { durationSeconds: verified.durationSeconds, expectedSeconds: verified.expectedSeconds, segments: verified.segments, loudness: verified.loudness, outputSha256: fs.existsSync(outFile) ? sha256(outFile) : null };
  }
  const errors = report.findings.filter((f) => f.severity === "error").length;
  report.ok = errors === 0;
  report.scope = checkOnly ? "cut-gate-only" : blocked ? "blocked-before-render" : verifyOnly ? "verified-existing-output" : "rendered-and-verified";
  // The receipt sits next to the output; a failing receipt is kept, it is evidence.
  if (!checkOnly) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(`${outFile}.edit-receipt.json`, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${report.ok ? "PASS" : "FAIL"} ${report.scope} · ${edit.output}`);
    for (const f of report.findings) console.log(`  ${f.severity.toUpperCase()} ${f.code}${f.segment ? ` [${f.segment}]` : ""}: ${f.message}${f.fixHint ? `\n    → ${f.fixHint}` : ""}`);
    for (const s of report.outputCheck?.segments ?? []) console.log(`  segment ${s.id} ${s.outputStart}-${s.outputEnd}s ${s.method} ${s.method === "envelope" ? `r=${s.correlation} lag=${s.lagWindows} zcrΔ=${s.zcrDistance}` : `Δ=${s.levelDiffDb}dB`} ${s.pass ? "ok" : "MISMATCH"}`);
    if (report.outputCheck) console.log(`  duration ${report.outputCheck.durationSeconds}s (timeline ${report.outputCheck.expectedSeconds}s) · ${report.outputCheck.loudness.integratedLufs} LUFS · TP ${report.outputCheck.loudness.truePeakDbtp} dBTP`);
  }
  process.exitCode = report.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
