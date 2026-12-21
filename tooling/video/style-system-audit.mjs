#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditStyleSystem } from "./lib/style-system.mjs";

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const report = auditStyleSystem(root);

if (args.has("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const summary = report.summary;
  console.log(`Video style system: ${report.pass ? "PASS" : "FAIL"}`);
  console.log(`Styles ${summary.registeredStyles} · boards ${summary.registeredBoards} · videos ${summary.styledVideos}/${summary.totalVideos} linked`);
  console.log(`Errors ${summary.errors} · warnings ${summary.warnings} · legacy/unlinked ${summary.unstyledVideos}`);
  for (const style of report.catalog) {
    console.log(`- ${style.title} [${style.status}] · ${style.family}/${style.variant} · ${style.ref}`);
  }
  for (const finding of report.findings) {
    const location = finding.path ? ` (${finding.path})` : "";
    console.log(`[${finding.level}] ${finding.code}: ${finding.message}${location}`);
    if (finding.fixHint) console.log(`  Fix: ${finding.fixHint}`);
  }
}

if (args.has("--strict") && !report.pass) process.exitCode = 2;
