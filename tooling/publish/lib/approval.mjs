import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { absoluteVariantPath, hashtagsToText, postBody, projectPaths } from "./core.mjs";
import { reconcileQueuedState } from "./queue-state.mjs";

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function stableHash(value) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex");
}

function approvalContentSnapshot(post) {
  return {
    platform: post.platform,
    variant: post.variant,
    title: cleanText(post.title || ""),
    description: cleanText(post.description || ""),
    caption: cleanText(post.caption || ""),
    hashtags: hashtagsToText(post.hashtags),
    ...(post.platform === "pinterest" ? { pinterestUrl: String(post.pinterestUrl || "") } : {})
  };
}

function approvalRouteSnapshot(post) {
  return {
    platform: post.platform || "",
    routeId: post.routeId || "",
    account: post.account || "",
    contentBranch: post.contentBranch || "",
    priority: post.priority || "",
    postSurface: post.postSurface || "",
    provider: post.provider || "postiz",
    providerProfile: post.providerProfile || "",
    mode: post.mode || "",
    desiredAutomation: post.desiredAutomation || "",
    variant: post.variant || "",
    // MF-PUB-037: a board change is a destination change requiring fresh approval.
    ...(post.platform === "pinterest" ? { pinterestBoardServiceId: String(post.pinterestBoardServiceId || "") } : {})
  };
}

export function approvalActor(flags = {}) {
  if (typeof flags.by === "string" && flags.by.trim()) return flags.by.trim();
  return process.env.PUBLISH_APPROVER || process.env.USER || "operator";
}

function mediaSnapshot(post, context) {
  if (typeof context.projectDir !== "string" || !context.projectDir || !context.plan) {
    throw Object.assign(new Error("Media approval requires both projectDir and plan."), { statusCode: 400 });
  }
  const variant = context.plan.variants?.[post.variant];
  if (!variant || typeof variant.file !== "string" || !variant.file.trim()) {
    throw Object.assign(new Error(`Media approval requires a file for variant ${post.variant}.`), { statusCode: 400 });
  }
  const mediaPath = absoluteVariantPath(context.projectDir, context.plan, post);
  const root = fs.realpathSync(context.projectDir);
  const realPath = fs.realpathSync(mediaPath);
  const relative = path.relative(root, realPath);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw Object.assign(new Error("Approved media must be inside the project directory."), { statusCode: 400 });
  }
  const fd = fs.openSync(realPath, "r");
  try {
    const before = fs.fstatSync(fd, { bigint: true });
    if (!before.isFile()) throw new Error("Approved media must be a regular file.");
    const digest = crypto.createHash("sha256");
    const buffer = Buffer.alloc(1024 * 1024);
    let length;
    while ((length = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) digest.update(buffer.subarray(0, length));
    const after = fs.fstatSync(fd, { bigint: true });
    const current = fs.statSync(realPath, { bigint: true });
    const sameFile = (a, b) => ["dev", "ino", "size", "mtimeNs", "ctimeNs"].every((key) => a[key] === b[key]);
    if (!sameFile(before, after) || !sameFile(after, current)) throw new Error("Media changed while computing approval; retry after the file is stable.");
    return { version: 1, variant: post.variant, file: variant.file, size: Number(after.size), sha256: digest.digest("hex") };
  } finally {
    fs.closeSync(fd);
  }
}

export function approvalSnapshot(post, context = {}) {
  const content = approvalContentSnapshot(post);
  const route = approvalRouteSnapshot(post);
  const snapshot = {
    ...content,
    contentHash: stableHash(content),
    route,
    routeHash: stableHash(route)
  };
  if (context.projectDir !== undefined || context.plan !== undefined) snapshot.media = mediaSnapshot(post, context);
  return snapshot;
}

// Without context this checks copy/route only. Every live runner's media gate
// supplies context; existing legacy snapshots without media remain compatible.
export function approvalSnapshotIssue(post, context = {}) {
  if (post.approval !== "approved") return "";
  if (!post.approvalSnapshot?.contentHash) return "missing approval snapshot";
  const current = approvalSnapshot(post);
  if (current.contentHash !== post.approvalSnapshot.contentHash) {
    return "approved copy changed since approval";
  }
  if (post.approvalSnapshot.routeHash && current.routeHash !== post.approvalSnapshot.routeHash) {
    return "approved route/provider changed since approval";
  }
  if (post.approvalSnapshot.media && (context.projectDir !== undefined || context.plan !== undefined)) {
    const approved = post.approvalSnapshot.media;
    if (approved.version !== 1 || !/^[a-f0-9]{64}$/.test(approved.sha256 || "")) return "invalid approved media snapshot";
    try {
      const media = mediaSnapshot(post, context);
      if (["variant", "file", "size", "sha256"].some((key) => media[key] !== approved[key])) return "approved media changed since approval";
    } catch (error) {
      return `approved media cannot be verified: ${error.message}`;
    }
  }
  return "";
}

function clearApprovalMetadata(post) {
  delete post.approvedAt;
  delete post.approvedBy;
  delete post.approvalSource;
  delete post.approvalSnapshot;
}

function clearRejectionMetadata(post) {
  delete post.rejectedAt;
  delete post.rejectedBy;
  delete post.rejectionSource;
  delete post.rejectionReason;
}

// A post is approvable only with real copy: never an empty body or the review template's placeholder (2026-10-21: a
// review.md sync wiped captions and approve.mjs still approved them with an empty snapshot).
export function approvalCopyIssue(post) {
  const body = postBody(post);
  if (!body) return "description/caption body is empty";
  if (body.includes("[fill before approval]")) return "description/caption body still has placeholder text";
  return "";
}

export function approvePost(post, meta = {}) {
  const copyIssue = approvalCopyIssue(post);
  if (copyIssue) {
    throw Object.assign(new Error(`Cannot approve ${post.routeId || post.platform}: ${copyIssue}.`), { statusCode: 400 });
  }
  // Read/verify the complete snapshot before mutating any approval fields.
  if (post.approvalSnapshot?.media && meta.projectDir === undefined && meta.plan === undefined) {
    throw Object.assign(new Error("Reapproving media-bound content requires projectDir and plan; media binding cannot be dropped."), { statusCode: 400 });
  }
  const snapshot = approvalSnapshot(post, meta);
  post.approval = "approved";
  post.approvedAt = meta.date || new Date().toISOString();
  post.approvedBy = meta.actor || approvalActor();
  post.approvalSource = meta.source || "unknown";
  post.approvalSnapshot = snapshot;
  clearRejectionMetadata(post);
  reconcileQueuedState(post);
}

export function rejectPost(post, meta = {}) {
  post.approval = "rejected";
  post.rejectedAt = meta.date || new Date().toISOString();
  post.rejectedBy = meta.actor || approvalActor();
  post.rejectionSource = meta.source || "unknown";
  if (meta.reason) post.rejectionReason = String(meta.reason).trim();
  if (post.publishStatus === "queued") delete post.publishStatus;
  clearApprovalMetadata(post);
}

export function markApprovalPending(post, meta = {}) {
  post.approval = "pending";
  post.approvalPendingAt = meta.date || new Date().toISOString();
  post.approvalPendingBy = meta.actor || approvalActor();
  post.approvalPendingSource = meta.source || "unknown";
  clearApprovalMetadata(post);
  clearRejectionMetadata(post);
  if (post.publishStatus === "queued") delete post.publishStatus;
}

export function applyApproval(post, approval, meta = {}) {
  if (approval === "approved") {
    approvePost(post, meta);
    return;
  }
  if (approval === "rejected") {
    rejectPost(post, meta);
    return;
  }
  if (approval === "pending") {
    markApprovalPending(post, meta);
    return;
  }
  throw new Error(`Unsupported approval state: ${approval}`);
}

export function appendApprovalEvent(projectDir, plan, post, approval, meta = {}) {
  const record = {
    date: meta.date || new Date().toISOString(),
    videoSlug: plan.videoSlug,
    platform: post.platform,
    routeId: post.routeId || "",
    account: post.account || "",
    contentBranch: post.contentBranch || "",
    priority: post.priority || "",
    postSurface: post.postSurface || "",
    variant: post.variant || "",
    approval,
    actor: meta.actor || approvalActor(),
    source: meta.source || "unknown",
    reason: meta.reason || "",
    snapshot: approval === "approved" ? post.approvalSnapshot : null
  };
  const { logsPath } = projectPaths(projectDir);
  fs.mkdirSync(logsPath, { recursive: true });
  fs.appendFileSync(path.join(logsPath, "approval-events.jsonl"), `${JSON.stringify(record)}\n`);
}
