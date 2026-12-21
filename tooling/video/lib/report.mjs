import fs from "node:fs";
import path from "node:path";
import { readJson, writeJsonAtomic } from "./contracts.mjs";

function safeStamp(value) {
  return String(value || new Date().toISOString()).replace(/[^0-9A-Za-z.-]+/g, "-");
}

function uniqueHistoryDir(root, stamp) {
  let candidate = path.join(root, stamp);
  let index = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(root, `${stamp}-${index}`);
    index += 1;
  }
  return candidate;
}

function writeTextAtomic(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, text);
  fs.renameSync(tempPath, filePath);
}

export function loadReport(paths) {
  return fs.existsSync(paths.reportJson) ? readJson(paths.reportJson) : null;
}

export function reportToMarkdown(report) {
  const checks = report.checks || {};
  const approval = report.approval || {};
  const lines = [
    `# QA Report - ${report.videoSlug}`,
    "",
    "## Scope",
    `- Variant: ${report.variant}`,
    `- Profile: ${report.profile}`,
    `- Generated: ${report.generatedAt}`,
    `- Input hash: ${report.source?.inputHash || "missing"}`,
    "",
    "## Checks",
    `- Composition: ${checks.composition?.status || "pending"}`,
    `- Baseline: ${checks.baseline?.status || "pending"}`,
    `- Candidate: ${checks.candidate?.status || "pending"}`,
    "",
    "## Approval",
    `- Editor review: ${approval.editorReview || "pending"}`,
    `- Candidate approval: ${approval.status || "pending"}`,
    `- Candidate: ${approval.candidate || "none"}`,
    `- Promoted master: ${approval.promotedMaster || "none"}`,
    "",
    "## Machine Report",
    "```json",
    JSON.stringify(report, null, 2),
    "```",
    ""
  ];
  return lines.join("\n");
}

export function writeReport(paths, report) {
  fs.mkdirSync(paths.qaDir, { recursive: true });
  if (fs.existsSync(paths.reportJson)) {
    const previous = readJson(paths.reportJson);
    const historyDir = uniqueHistoryDir(
      path.join(paths.qaDir, "history"),
      safeStamp(previous.generatedAt)
    );
    fs.mkdirSync(historyDir, { recursive: true });
    fs.copyFileSync(paths.reportJson, path.join(historyDir, "qa-report.json"));
    if (fs.existsSync(paths.reportMarkdown)) {
      fs.copyFileSync(paths.reportMarkdown, path.join(historyDir, "qa-report.md"));
    }
  }
  writeJsonAtomic(paths.reportJson, report);
  writeTextAtomic(paths.reportMarkdown, reportToMarkdown(report));
  return report;
}

export function recordApproval(report, stage, receipt) {
  if (!report?.source?.inputHash) throw new Error("Report is missing input hash.");
  // MF-RENDER-003: approval only from the user, with a note (docs/product/logic/render.md)
  if (receipt.approvedBy !== "user") throw new Error("Approval must be explicitly attributed to user.");
  if (!String(receipt.note || "").trim()) throw new Error("Approval receipt requires a note.");
  if (receipt.inputHash !== report.source.inputHash) throw new Error("Approval rejected: stale input hash.");
  const approvedAt = new Date().toISOString();
  if (stage === "editor") {
    report.approval.editorReview = "approved";
    report.approval.editorReceipt = { ...receipt, approvedAt };
    return report;
  }
  if (stage === "candidate") {
    if (!["pass", "warn"].includes(report.checks?.candidate?.status)) {
      throw new Error("Candidate approval requires completed pass/warn QA.");
    }
    if (report.checks?.candidate?.audio?.status !== "pass") {
      throw new Error("Candidate approval requires candidate audio PASS.");
    }
    report.approval.status = "approved";
    report.approval.candidateReceipt = { ...receipt, approvedAt };
    return report;
  }
  throw new Error(`Unsupported approval stage: ${stage}`);
}
