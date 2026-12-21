#!/usr/bin/env node
// PH gate for edit-as-data (film harness P1, 2026-10-02). Re-measures every edit of one video:
// - regression fixtures (regressionFixture: true) must still FAIL the cut gate, proving the gate works;
// - real edits must pass the cut gate, and a rendered output must still match its sources.
// Usage: node tooling/video/edit-audit.mjs <videoDir> [--json]
import fs from "node:fs";
import path from "node:path";
import { loadEdit, checkCuts, verifyOutput } from "./assemble-edit.mjs";

const videoDir = path.resolve(process.argv[2] ?? "");
const json = process.argv.includes("--json");
const findings = [];
const rows = [];
const editDir = path.join(videoDir, "source", "edit");
const files = fs.existsSync(editDir) ? fs.readdirSync(editDir).filter((f) => f.endsWith(".edit.json")).sort() : [];
if (!fs.existsSync(path.join(videoDir, "video.json"))) {
  console.error("Usage: node tooling/video/edit-audit.mjs <videoDir>  (folder with video.json)");
  process.exit(2);
}
if (!files.length) findings.push({ severity: "error", code: "NO_EDIT_DECLARED", path: "source/edit", message: "No edit-as-data file yet. Assemble clips through source/edit/<name>.edit.json + tooling/video/assemble-edit.mjs, never by hand-typed ffmpeg." });
for (const name of files) {
  const rel = `source/edit/${name}`;
  let edit;
  try { edit = loadEdit(path.join(editDir, name)); } catch (error) {
    findings.push({ severity: "error", code: "EDIT_INVALID", path: rel, message: error.message });
    continue;
  }
  const cut = checkCuts(edit, videoDir);
  const cutErrors = cut.findings.filter((f) => f.severity === "error");
  if (edit.regressionFixture === true) {
    if (!cutErrors.length) findings.push({ severity: "error", code: "FIXTURE_NO_LONGER_FAILS", path: rel, message: "This known-bad cut now passes the gate; the gate has regressed." });
    rows.push({ edit: rel, role: "fixture", result: cutErrors.length ? "fails as expected" : "PASSES (regression)" });
    continue;
  }
  findings.push(...cut.findings.map((f) => ({ ...f, path: rel })));
  const out = path.resolve(videoDir, edit.output);
  if (cutErrors.length) { rows.push({ edit: rel, role: "edit", result: "cut gate failed" }); continue; }
  if (!fs.existsSync(out)) { rows.push({ edit: rel, role: "edit", result: "not rendered yet" }); continue; }
  const verified = verifyOutput(cut.segments, out);
  findings.push(...verified.findings.map((f) => ({ ...f, path: rel })));
  rows.push({ edit: rel, role: "edit", result: verified.findings.some((f) => f.severity === "error") ? "output does not match sources" : `output verified (${verified.durationSeconds}s)` });
}
const errors = findings.filter((f) => f.severity === "error").length;
const report = { ok: errors === 0, scope: "edit-as-data", videoDir, edits: rows, errors, warnings: findings.length - errors, findings };
if (json) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`${report.ok ? "PASS" : "FAIL"} edit audit · ${rows.length} edit(s)`);
  for (const r of rows) console.log(`  ${r.role === "fixture" ? "fixture" : "edit   "} ${r.edit}: ${r.result}`);
  for (const f of findings) console.log(`  ${f.severity.toUpperCase()} ${f.code} ${f.path}${f.segment ? ` [${f.segment}]` : ""}: ${f.message}`);
}
process.exitCode = report.ok ? 0 : 1;
