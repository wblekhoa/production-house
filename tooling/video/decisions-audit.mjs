#!/usr/bin/env node
// T0 of the PH film harness (2026-10-02): one file holds the owner's locked decisions for a video
// (source/decisions.json); this audit fails when a plan, passport or brief still says something else.
// Lesson → gate: after the owner switched audio route, wardrobe and style, video.json and the session
// brief kept the old answers ("video silent + sync_so", "hot-pink blazer") and nothing noticed.
// Checks are deliberately narrow (a JSON path, or a regex for a present-tense claim) so history notes
// that mention a superseded decision do not trip the gate.
// Usage: node tooling/video/decisions-audit.mjs <videoDir> [--json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STUDIO = process.cwd();

function getPath(value, dotted) {
  return dotted.split(".").reduce((v, key) => (v === undefined || v === null ? undefined : v[key]), value);
}

export function auditDecisions(videoDir) {
  const findings = [];
  const file = path.join(videoDir, "source", "decisions.json");
  if (!fs.existsSync(file)) {
    return { findings: [{ severity: "error", code: "DECISIONS_MISSING", path: "source/decisions.json", message: "No locked-decision file. Record the owner's decisions (audio route, style, wardrobe, voice, models) once, with checks." }], decisions: [] };
  }
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  if (doc.schemaVersion !== 1 || doc.kind !== "media-forge-decisions" || !Array.isArray(doc.decisions)) {
    return { findings: [{ severity: "error", code: "DECISIONS_INVALID", path: "source/decisions.json", message: "Expected schemaVersion 1, kind media-forge-decisions and a decisions array." }], decisions: [] };
  }
  const rows = [];
  for (const [i, d] of doc.decisions.entries()) {
    const where = `decisions[${i}]${d?.id ? ` (${d.id})` : ""}`;
    if (!d?.id || !d?.decision || !/^\d{4}-\d{2}-\d{2}$/.test(d?.date ?? "") || !Array.isArray(d?.checks) || !d.checks.length) {
      findings.push({ severity: "error", code: "DECISION_INVALID", path: where, message: "A decision needs id, decision, date (YYYY-MM-DD) and at least one check." });
      continue;
    }
    let failed = 0;
    for (const check of d.checks) {
      const target = check.file?.startsWith("studio:") ? path.join(STUDIO, check.file.slice(7)) : path.join(videoDir, check.file ?? "");
      if (!check.file || !fs.existsSync(target)) {
        findings.push({ severity: "error", code: "DECISION_TARGET_MISSING", path: where, message: `Check target not found: ${check.file}` });
        failed += 1;
        continue;
      }
      let text = fs.readFileSync(target, "utf8");
      if (check.jsonPath) {
        const value = getPath(JSON.parse(text), check.jsonPath);
        text = value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);
      }
      const label = `${check.file}${check.jsonPath ? `#${check.jsonPath}` : ""}`;
      if (check.mustMatch && !new RegExp(check.mustMatch, "i").test(text)) {
        findings.push({ severity: "error", code: "DECISION_DRIFT", path: label, message: `${d.id}: expected /${check.mustMatch}/ (decided ${d.date}: ${d.decision})` });
        failed += 1;
      }
      if (check.mustNotMatch) {
        const hit = text.match(new RegExp(check.mustNotMatch, "i"));
        if (hit) {
          findings.push({ severity: "error", code: "DECISION_DRIFT", path: label, message: `${d.id}: still says "${hit[0]}", superseded on ${d.date} by: ${d.decision}` });
          failed += 1;
        }
      }
    }
    rows.push({ id: d.id, date: d.date, checks: d.checks.length, failed });
  }
  return { findings, decisions: rows };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const videoDir = path.resolve(process.argv[2] ?? "");
  if (!fs.existsSync(path.join(videoDir, "video.json"))) {
    console.error("Usage: node tooling/video/decisions-audit.mjs <videoDir>  (folder with video.json)");
    process.exit(2);
  }
  const { findings, decisions } = auditDecisions(videoDir);
  const errors = findings.filter((f) => f.severity === "error").length;
  const report = { ok: errors === 0, scope: "locked-decisions", errors, warnings: findings.length - errors, decisions, findings };
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${report.ok ? "PASS" : "FAIL"} decisions audit · ${decisions.length} decision(s)`);
    for (const f of findings) console.log(`  ${f.severity.toUpperCase()} ${f.code} ${f.path}: ${f.message}`);
  }
  process.exitCode = report.ok ? 0 : 1;
}
