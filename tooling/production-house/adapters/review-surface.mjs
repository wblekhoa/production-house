import { decisionLabels } from "../projector/review-state.mjs";

// Copied on 2026-10-01 from the Theory V4 board (`source/production-house-theory-v4/app.mjs`
// `normalizeReviewMutation` and `reference-workspace.mjs` `referenceResourceItems`), so the central
// Production House no longer imports project code and the legacy board can be archived. Behaviour is
// unchanged, except that the decision set now comes from the shared review-state labels.

export function normalizeFrameReview(input, manifest, reviewedAt = new Date().toISOString()) {
  const frame = manifest.frames.find(({ id }) => id === input.frameId);
  if (!frame) throw new Error(`Unknown review frame: ${input.frameId}`);
  if (!Object.hasOwn(decisionLabels, input.decision ?? "")) {
    throw new Error(`Unsupported decision: ${input.decision}`);
  }
  const note = String(input.note ?? "").trim();
  if (["needs-fix", "hold"].includes(input.decision) && !note) {
    throw new Error(`Review note is required for ${input.decision}`);
  }
  if (note.length > 600) throw new Error("Review note exceeds 600 characters");
  if (input.sourceVideoSha256 !== manifest.sourceVideoSha256) {
    throw new Error("Stale source video hash");
  }
  if (input.frameSha256 !== frame.sha256) throw new Error("Stale frame hash");
  return {
    frameId: frame.id,
    decision: input.decision,
    note,
    sourceVideoSha256: input.sourceVideoSha256,
    frameSha256: input.frameSha256,
    reviewedAt,
  };
}

export function referenceResourceItems(referenceSystem, referenceManifest, worldPack = null) {
  return [
    {
      id: referenceSystem.id,
      type: "overview",
      group: "Overview",
      title: referenceSystem.title ?? referenceManifest.styleRef,
      meta: "SYSTEM OVERVIEW",
    },
    ...referenceManifest.references.map((reference, index) => ({
      ...reference,
      type: "reference",
      group: "Style References",
      title: `${String(index + 1).padStart(2, "0")} · ${reference.id}`,
      meta: reference.tier.replaceAll("-", " ").toUpperCase(),
    })),
    ...(referenceSystem.documents ?? []).map((document, index) => ({
      ...document,
      id: `document:${String(index + 1).padStart(2, "0")}`,
      type: "document",
      group: "Documents",
      title: document.label,
      meta: pathExtension(document.path).toUpperCase().replace(".", "") || "DOC",
    })),
    ...(worldPack?.resources ?? []).map((resource) => ({
      ...resource,
      type: "artifact",
      group: artifactGroup(resource),
      title: resourceTitle(resource),
      meta: `${resource.kind.replaceAll("-", " ")} · ${resource.status}`.toUpperCase(),
      path: resource.assetPath,
    })),
  ];
}

function artifactGroup(resource) {
  if (resource.id.startsWith("character:")) return "Characters";
  if (resource.id.startsWith("population:")) return "Population";
  if (resource.id.startsWith("prop:")) return "Props";
  return "Environments";
}

function resourceTitle(resource) {
  return resource.id
    .split(":")
    .slice(1)
    .map((part) => part.replaceAll("-", " "))
    .join(" · ");
}

function pathExtension(pathname) {
  const filename = String(pathname ?? "").split("/").pop() ?? "";
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot) : "";
}

// Copied from the Theory V4 board (`reference-workspace.mjs`) on 2026-10-01: a review receipt's reviewer,
// decision and per-criterion evidence, for display only.
export function artifactReviewSummary(receipt) {
  const criteriaEvidence = Array.isArray(receipt?.criteria)
    ? receipt.criteria.map(({ id, result, evidence }) => `${id} · ${result} · ${evidence}`)
    : Object.entries(receipt?.checks ?? {}).map(([id, result]) => `${id} · ${result}`);
  return {
    reviewer: [receipt?.reviewerType, receipt?.reviewAuthority].filter(Boolean).join(" · ") || "receipt unavailable",
    decision: receipt?.decision ?? "receipt unavailable",
    criteriaEvidence,
  };
}

// How the legacy boards displayed their stored values. Shown beside the raw value, never mapped onto PH decisions:
// V2/V4 called `review-pass` "ĐÃ DUYỆT", while the central PH calls it "Đã xem".
export const legacyDecisionLabels = { "review-pass": "ĐÃ DUYỆT", "needs-fix": "CẦN SỬA", hold: "TẠM GIỮ" };
