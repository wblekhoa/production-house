#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildReport,
  loadProfile,
  loadScriptSource,
  parseCliArgs,
  renderTextReport,
} from "./lib/contracts.mjs";
import { auditSegments } from "./lib/rules.mjs";

export function auditScript({ sourcePath, profilePath, mode }) {
  const source = loadScriptSource(sourcePath);
  const profile = loadProfile(profilePath);
  const effectiveMode = mode ?? source.metadata.declaredMode ?? "content";
  const findings = auditSegments(source.segments, profile, effectiveMode);
  return buildReport({ source, profile, mode: effectiveMode, findings });
}

function usage() {
  return [
    "Usage:",
    "  node tooling/script-quality/audit.mjs <script.{json,txt,md}>",
    "    [--mode content|voice] [--profile <profile.json>]",
    "    [--format json|text] [--fail-on error]",
    "",
    "Default behavior is report-only and exit 0. No write/output flag is supported.",
  ].join("\n");
}

function main() {
  try {
    const options = parseCliArgs(process.argv.slice(2));
    const report = auditScript(options);
    process.stdout.write(
      options.format === "text"
        ? renderTextReport(report)
        : `${JSON.stringify(report, null, 2)}\n`,
    );
    if (options.failOn === "error" && report.summary.bySeverity.error > 0) {
      process.exitCode = 2;
    }
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${usage()}\n`);
    process.exitCode = 1;
  }
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) main();
