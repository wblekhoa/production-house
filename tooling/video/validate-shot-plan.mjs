#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {sha256FileHex} from "../production-house/lib/hash.mjs";

const COVERAGE_ROLES = new Set([
  "master",
  "speaker",
  "listener",
  "reaction",
  "insert",
  "transition",
  "payoff",
]);
const ROUTES = new Set(["static", "recorded", "ai-generated"]);
const PROVIDERS = new Set([
  "seedance-2.0",
  "seedance-2.5",
  "gemini-omni",
  "higgsfield",
]);
const PERFORMANCE_FIELDS = [
  "stimulus",
  "comprehension",
  "involuntaryReaction",
  "chosenResponse",
  "residualState",
];
const CAMERA_FIELDS = ["shotSize", "position", "movement", "axis"];
const AUDIO_FIELDS = [
  "dialogueRelation",
  "roomTone",
  "ambience",
  "foley",
  "spotEffect",
  "musicFunction",
];
const SHOT_FIELDS = ["id", "purpose", "startState", "action", "endState", "cutTrigger"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function add(findings, severity, code, targetPath, message, fixHint) {
  findings.push({severity, code, path: targetPath, message, fixHint});
}

function requireStrings(findings, value, fields, targetPath, code) {
  for (const field of fields) {
    if (!isNonEmptyString(value?.[field])) {
      add(
        findings,
        "error",
        code,
        `${targetPath}.${field}`,
        `${field} must be a non-empty string.`,
        `Describe ${field} as an observable production decision; use "none" when intentionally absent.`,
      );
    }
  }
}

export function validateShotPlan(plan, {evidence = false, videoDir, narrative = false} = {}) {
  const findings = [];
  if (!isObject(plan)) {
    add(findings, "error", "PLAN_INVALID", "$", "Plan must be a JSON object.", "Start from the skill template.");
    return findings;
  }

  if (plan.schemaVersion !== 1 || plan.kind !== "cinematic-shot-plan") {
    add(findings, "error", "PLAN_CONTRACT_INVALID", "$", "Expected schemaVersion 1 and kind cinematic-shot-plan.", "Start from the current template without changing its contract identity.");
  }
  if (!isNonEmptyString(plan.videoDir)) {
    add(findings, "error", "VIDEO_DIR_MISSING", "$.videoDir", "videoDir is required.", "Use a project-relative video directory; use '.' inside the video folder.");
  }
  if (!["static-master", "static-master-with-selective-ai", "ai-cinematic"].includes(plan.productionRoute)) {
    add(findings, "error", "ROUTE_INVALID", "$.productionRoute", "Unknown production route.", "Choose static-master, static-master-with-selective-ai, or ai-cinematic.");
  }

  const sourceLed = plan.timing?.authority === "source-action";
  if (sourceLed && (plan.timing?.voiceStatus !== "none" || !isNonEmptyString(plan.timing?.sourcePath) || !/^[a-f0-9]{64}$/.test(plan.timing?.sourceSha256 || "") || !Number.isFinite(plan.timing?.sourceFps) || plan.timing.sourceFps <= 0)) {
    add(findings, "error", "SOURCE_TIMING_INVALID", "$.timing", "Source-action timing requires no voice and a measured, hash-bound recording.", "Declare voiceStatus none, sourcePath, sourceSha256 and positive sourceFps; narrated work must retain manual-voice.");
  }
  if (!sourceLed && plan.timing?.lock === "locked" && plan.timing?.voiceStatus !== "locked") {
    add(findings, "error", "VOICE_TIMING_NOT_LOCKED", "$.timing", "Final picture timing cannot be locked before the selected manual voice is locked.", "Keep timing.lock provisional until the selected voice take is trimmed and measured.");
  }
  if (!sourceLed && plan.timing?.authority !== "manual-voice") {
    add(findings, "error", "VOICE_AUTHORITY_INVALID", "$.timing.authority", "Manual voice must own final timing.", "Set timing.authority to manual-voice.");
  }

  const ownership = plan.ownership || {};
  // Captions are post-owned by the composition engine (Remotion is primary since 2026-09-30;
  // HyperFrames remains valid). "none" only for an explicit source-led user instruction.
  const expectedOwnership = {
    pictureAssembly: ["media-forge"],
    audioMix: ["media-forge"],
    captions: sourceLed && plan.captionPolicy === "none-user-requested" ? ["none"] : ["remotion", "hyperframes"],
    productionHouse: ["review-projection"],
  };
  for (const [field, allowed] of Object.entries(expectedOwnership)) {
    if (!allowed.includes(ownership[field])) {
      const expected = allowed.join(" or ");
      add(findings, "error", "OWNERSHIP_INVALID", `$.ownership.${field}`, `${field} must remain ${expected}.`, `Set ownership.${field} to ${expected}; providers supply replaceable shots only.`);
    }
  }

  requireStrings(findings, plan.authorities, ["script", "style", "character", "world"], "$.authorities", "AUTHORITY_MISSING");

  const implementation = plan.implementation;
  const validTimeline = Number.isFinite(implementation?.fps) && implementation.fps > 0 && Number.isSafeInteger(implementation?.durationInFrames) && implementation.durationInFrames > 0;
  if (implementation !== undefined && !validTimeline) {
    add(findings, "error", "IMPLEMENTATION_TIMING_INVALID", "$.implementation", "Declared implementation needs positive finite fps and a positive integer durationInFrames.", "Read the composition timing; do not infer it from prose.");
  }

  if (!Array.isArray(plan.beats) || plan.beats.length === 0) {
    add(findings, "error", "BEATS_MISSING", "$.beats", "At least one beat is required.", "Map the approved script into beats before writing provider prompts.");
    return findings;
  }

  const allShotIds = new Set();
  const staticShotIds = new Set();
  const aiShots = new Map();
  const duplicateShotIds = new Set();
  for (const beat of plan.beats) {
    for (const shot of Array.isArray(beat?.shots) ? beat.shots : []) {
      if (!isNonEmptyString(shot?.id)) continue;
      if (allShotIds.has(shot.id)) duplicateShotIds.add(shot.id);
      allShotIds.add(shot.id);
      if (shot.route === "static") staticShotIds.add(shot.id);
    }
  }

  duplicateShotIds.forEach((id) => add(findings, "error", "DUPLICATE_SHOT_ID", "$.beats", `Shot id ${id} is duplicated.`, "Give every editorial unit a unique stable id."));

  for (const [beatIndex, beat] of plan.beats.entries()) {
    const beatPath = `$.beats[${beatIndex}]`;
    requireStrings(findings, beat, ["id", "purpose"], beatPath, "BEAT_FIELD_MISSING");
    if (beat.interaction === true) {
      requireStrings(findings, beat.performanceArc, PERFORMANCE_FIELDS, `${beatPath}.performanceArc`, "PERFORMANCE_ARC_INCOMPLETE");
    }
    if (!Array.isArray(beat.shots) || beat.shots.length === 0) {
      add(findings, "error", "SHOTS_MISSING", `${beatPath}.shots`, "Beat has no shots.", "Create coverage before writing a provider prompt.");
      continue;
    }

    const roles = new Set(beat.shots.map((shot) => shot?.coverageRole));
    if (beat.interaction === true && !["listener", "reaction", "insert"].some((role) => roles.has(role))) {
      add(findings, "error", "INTERACTION_COVERAGE_THIN", `${beatPath}.shots`, "An interaction beat needs a listener, reaction, or insert option in addition to delivery coverage.", "Add the image the audience most needs to see while the line continues off screen.");
    }

    for (const [shotIndex, shot] of beat.shots.entries()) {
      const shotPath = `${beatPath}.shots[${shotIndex}]`;
      requireStrings(findings, shot, SHOT_FIELDS, shotPath, "SHOT_FIELD_MISSING");
      if (!COVERAGE_ROLES.has(shot?.coverageRole)) {
        add(findings, "error", "COVERAGE_ROLE_INVALID", `${shotPath}.coverageRole`, "Unknown coverage role.", `Choose one of: ${[...COVERAGE_ROLES].join(", ")}.`);
      }
      if (!ROUTES.has(shot?.route)) {
        add(findings, "error", "SHOT_ROUTE_INVALID", `${shotPath}.route`, "Shot route must be static, recorded or ai-generated.", "Keep recorded UI as source truth; opt into AI only when motion adds meaning.");
      }
      if (shot?.route === "recorded" && (!sourceLed || !Number.isFinite(shot.sourceInSeconds) || !Number.isFinite(shot.sourceOutSeconds) || shot.sourceInSeconds < 0 || shot.sourceOutSeconds <= shot.sourceInSeconds)) {
        add(findings, "error", "RECORDED_WINDOW_INVALID", shotPath, "Recorded shots need source-action authority and a valid measured source window.", "Declare sourceInSeconds and sourceOutSeconds against the hash-bound recording.");
      }
      if (!Number.isFinite(shot?.durationSeconds) || shot.durationSeconds <= 0) {
        add(findings, "error", "SHOT_DURATION_INVALID", `${shotPath}.durationSeconds`, "durationSeconds must be positive.", "Measure the editorial window from the selected voice take.");
      }
      if (shot?.timelineStartFrame !== undefined) {
        if (!Number.isSafeInteger(shot.timelineStartFrame) || shot.timelineStartFrame < 0) {
          add(findings, "error", "TIMELINE_START_INVALID", `${shotPath}.timelineStartFrame`, "Timeline start must be a nonnegative integer frame.", "Measure the shot start in the composition frame rate.");
        } else if (!validTimeline) {
          add(findings, "error", "IMPLEMENTATION_TIMING_REQUIRED", shotPath, "A declared shot range needs valid composition timing.", "Declare implementation.fps and durationInFrames from source.");
        } else if (Number.isFinite(shot.durationSeconds) && shot.timelineStartFrame + shot.durationSeconds * implementation.fps > implementation.durationInFrames + 1e-6) {
          add(findings, "error", "SHOT_OUTSIDE_TIMELINE", shotPath, "Declared shot ends outside the composition.", "Correct the source-derived start/duration; do not lengthen the composition just to silence this finding.");
        }
      }
      requireStrings(findings, shot?.camera, CAMERA_FIELDS, `${shotPath}.camera`, "CAMERA_CONTRACT_INCOMPLETE");
      requireStrings(findings, shot?.audio, AUDIO_FIELDS, `${shotPath}.audio`, "SOUND_PLAN_INCOMPLETE");
      if (!Array.isArray(shot?.continuityLocks) || shot.continuityLocks.length === 0) {
        add(findings, "error", "CONTINUITY_LOCKS_MISSING", `${shotPath}.continuityLocks`, "Every shot needs at least one explicit continuity lock.", "Name the identity, wardrobe, geography, eyeline, prop, light, or action state that cannot drift.");
      }
      if (!Array.isArray(shot?.allowedChanges)) {
        add(findings, "error", "ALLOWED_CHANGES_MISSING", `${shotPath}.allowedChanges`, "allowedChanges must be an array.", "State what may change so the model or compositor does not improvise globally.");
      }

      if (shot?.route !== "ai-generated") {
        if (["scene-block", "scene-block-member"].includes(shot?.promptAdapter?.mode)) {
          add(findings, "error", "SCENE_BLOCK_ROUTE_INVALID", `${shotPath}.route`, "Only ai-generated shots can belong to a scene block.", "Set route ai-generated with a provider, or remove the scene-block mode from this static/recorded shot.");
        }
        continue;
      }
      if (isNonEmptyString(shot.id)) aiShots.set(shot.id, {shot, shotPath, beatIndex, order: aiShots.size});
      if (!PROVIDERS.has(shot.provider)) {
        add(findings, "error", "AI_PROVIDER_INVALID", `${shotPath}.provider`, "Unknown AI provider adapter.", `Choose one of: ${[...PROVIDERS].join(", ")}.`);
      }
      if (!isNonEmptyString(shot.fallbackStaticShotId) || !staticShotIds.has(shot.fallbackStaticShotId)) {
        add(findings, "error", "AI_FALLBACK_REQUIRED", `${shotPath}.fallbackStaticShotId`, "Every generated shot must point to an existing static shot fallback.", "Approve the still first, then reference its static shot id here.");
      }
      if (shot.durationSeconds > 15 && !isNonEmptyString(shot.extendedDurationReason)) {
        add(findings, "error", "AI_DURATION_RISK", `${shotPath}.durationSeconds`, "Generated shots longer than 15 seconds need a concrete continuity reason.", "Split the shot or explain why one continuous action cannot be edited from shorter units.");
      }
      // A scene-block member is delivered by its anchor's generation; the anchor owns prompt and packet.
      if (shot.promptAdapter?.mode === "scene-block-member") {
        if (Array.isArray(shot.references) && shot.references.length > 0) {
          add(findings, "warning", "SCENE_BLOCK_MEMBER_REFERENCES_UNUSED", `${shotPath}.references`, "Member references are not sent; only the anchor's packet reaches the provider.", "Move needed references to the block anchor.");
        }
        continue;
      }
      if (!vietnameseSpeechAllowed(plan) && shot.promptAdapter?.mode !== "scene-block" && VIETNAMESE_TEXT.test(shot.promptAdapter?.prompt ?? "")) {
        add(findings, "error", "VI_NATIVE_SPEECH_UNDECLARED", `${shotPath}.promptAdapter.prompt`, "Vietnamese text would be sent to the video model, but the plan does not declare model-spoken Vietnamese.", "Either move the line to post (postDialogue) or record the owner decision in plan.modelSpeechLanguages + plan.modelSpeechDecision.");
      }
      if (!isObject(shot.promptAdapter) || !isNonEmptyString(shot.promptAdapter.mode) || !isNonEmptyString(shot.promptAdapter.prompt)) {
        add(findings, "error", "PROMPT_ADAPTER_INCOMPLETE", `${shotPath}.promptAdapter`, "AI shots need a provider-ready mode and prompt.", "Write the common shot intent first, then translate it through the provider adapter.");
      }
      if (!Array.isArray(shot.references) || shot.references.length === 0) {
        // Reference-free t2v is only an abstract effects plate, never real UI or identity.
        const abstractEffect = shot.effectOnly === true && shot.identityCritical === false && shot.promptAdapter?.mode === "text-to-video" && shot.uiTruthPolicy === "real-ui-overlay" && isNonEmptyString(shot.noReferenceReason) && isNonEmptyString(shot.styleframeApproval?.path) && isNonEmptyString(shot.styleframeApproval?.reviewer) && shot.styleframeApproval?.status === "approved";
        if (Array.isArray(shot.references) && abstractEffect) continue;
        add(findings, "error", "AI_REFERENCES_MISSING", `${shotPath}.references`, "AI shots need an explicit shot-local reference packet.", "Export only the clean identity, environment, prop, endpoint, motion, or audio inputs this shot needs.");
        continue;
      }

      let hasIdentityAnchor = false;
      let visualReferenceCount = 0;
      for (const [referenceIndex, reference] of shot.references.entries()) {
        const referencePath = `${shotPath}.references[${referenceIndex}]`;
        if (reference.presentation === "human-canon-board") {
          add(findings, "error", "HUMAN_CANON_NOT_MODEL_INPUT", `${referencePath}.presentation`, "A labelled multi-view human canon board is review authority, not a direct model input.", "Export the closest clean single view as its own file and declare its role.");
        }
        if (reference.approvalStatus !== undefined && reference.approvalStatus !== "approved") {
          add(findings, "warning", "REFERENCE_NOT_APPROVED", `${referencePath}.approvalStatus`, `Reference status is ${reference.approvalStatus}; only owner-approved references enter a generation packet.`, "Get owner approval (project files or TakeGrain) or keep this plan as a dry run.");
        }
        if (reference.kind === "identity" && reference.presentation === "single-view-clean") hasIdentityAnchor = true;
        if (!["motion", "audio"].includes(reference.kind)) visualReferenceCount += 1;
        if (!isNonEmptyString(reference.path) || !isNonEmptyString(reference.kind) || !isNonEmptyString(reference.presentation) || !Array.isArray(reference.controls) || reference.controls.length === 0 || !Array.isArray(reference.exclude) || reference.exclude.length === 0) {
          add(findings, "error", "REFERENCE_ROLE_UNCLEAR", referencePath, "Every reference needs a path, kind, presentation, controls, and exclusions.", "Give this asset one primary job and explicitly say what must not transfer.");
        }
      }
      if (shot.identityCritical === true && !hasIdentityAnchor) {
        add(findings, "error", "IDENTITY_ANCHOR_MISSING", `${shotPath}.references`, "Identity-critical AI shots need a clean single-view identity anchor.", "Export the closest approved face angle from the human canon sheet.");
      }
      if (visualReferenceCount > 8) {
        add(findings, "warning", "REFERENCE_BUDGET_HIGH", `${shotPath}.references`, `This shot uses ${visualReferenceCount} visual references, increasing conflict risk.`, "Remove any asset without a unique control role; test smaller packets first.");
      }
    }
  }

  validateSceneBlocks(aiShots, findings, plan);
  if (narrative || Array.isArray(plan.locations)) validateNarrative(plan, findings, {required: narrative});
  if (evidence) validateSourceEvidence(plan, videoDir, findings);
  return findings;
}

// Default per-call ceiling: a snapshot of Seedance 2.5 in models_explore on 2026-10-01. A plan may
// declare promptAdapter.providerMaxSeconds from a fresh preflight; the snapshot is not a capability claim.
const SCENE_BLOCK_MAX_SECONDS = 30;
// Vietnamese letters with diacritics. Until 2026-10-02 Vietnamese lines never reached the video model.
// Owner decision 2026-10-02: the model may speak the exact Vietnamese line (native SFX and mouth
// shapes), and the vocal is replaced with ElevenLabs in post. A plan opts in explicitly; the default stays closed.
const VIETNAMESE_TEXT = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

// Opt-in: one generation delivers several planned shots. Structural lint only; it does not judge
// whether the cuts inside the generated take match the plan.
function vietnameseSpeechAllowed(plan) {
  return Array.isArray(plan.modelSpeechLanguages) && plan.modelSpeechLanguages.includes("vi") && isNonEmptyString(plan.modelSpeechDecision);
}

function validateSceneBlocks(aiShots, findings, plan) {
  // Languages the model itself may speak: Vietnamese only with a recorded owner decision; others only if the owner lists them.
  const viAllowed = vietnameseSpeechAllowed(plan);
  const modelSpeech = new Set(Array.isArray(plan.modelSpeechLanguages) ? plan.modelSpeechLanguages.filter((l) => l !== "vi" || viAllowed) : ["en"]);
  const claimed = new Map();
  for (const [anchorId, {shot, shotPath}] of aiShots) {
    const adapter = shot.promptAdapter;
    if (adapter?.mode !== "scene-block") continue;
    const adapterPath = `${shotPath}.promptAdapter`;
    const covers = Array.isArray(adapter.covers) ? adapter.covers : [];
    if (new Set(covers).size !== covers.length) {
      add(findings, "error", "SCENE_BLOCK_OVERLAP", `${adapterPath}.covers`, "A shot is listed twice in the same block.", "List each planned shot once.");
    }
    if (covers.length < 2 || !covers.includes(anchorId)) {
      add(findings, "error", "SCENE_BLOCK_COVERS_INVALID", `${adapterPath}.covers`, "A scene block must list its anchor and at least one other planned shot.", "List every planned shot id this single generation delivers, starting with the anchor.");
    }
    let total = 0;
    for (const id of covers) {
      const member = aiShots.get(id);
      if (!member) {
        add(findings, "error", "SCENE_BLOCK_MEMBER_INVALID", `${adapterPath}.covers`, `Covered shot ${id} is not an AI-generated shot in this plan.`, "Plan the shot (with its own fallback still) before folding it into a block.");
        continue;
      }
      if (claimed.has(id) && claimed.get(id) !== anchorId) {
        add(findings, "error", "SCENE_BLOCK_OVERLAP", `${adapterPath}.covers`, `Shot ${id} is already delivered by block ${claimed.get(id)}.`, "A planned shot belongs to exactly one generation.");
      }
      claimed.set(id, anchorId);
      if (member.shot.provider !== shot.provider) {
        add(findings, "error", "SCENE_BLOCK_PROVIDER_MISMATCH", member.shotPath, "All shots in a block must share the anchor's provider.", "One generation runs on one model; split the block or align providers.");
      }
      if (id !== anchorId && (member.shot.promptAdapter?.mode !== "scene-block-member" || member.shot.promptAdapter?.blockOf !== anchorId)) {
        add(findings, "error", "SCENE_BLOCK_MEMBER_INVALID", `${member.shotPath}.promptAdapter`, `Shot ${id} must declare mode scene-block-member with blockOf ${anchorId}.`, "Point the member back to its anchor so the edit can trace every cut to its generation.");
      }
      if (Number.isFinite(member.shot.durationSeconds)) total += member.shot.durationSeconds;
      if (member.beatIndex !== aiShots.get(anchorId)?.beatIndex && !isNonEmptyString(adapter.crossBeatReason)) {
        add(findings, "error", "SCENE_BLOCK_ORDER_INVALID", `${adapterPath}.covers`, `Shot ${id} sits in another beat than the anchor.`, "Keep a block inside one beat, or state crossBeatReason.");
      }
      if (isNonEmptyString(adapter.prompt) && !adapter.prompt.includes(id)) {
        add(findings, "error", "SCENE_BLOCK_SHOT_NOT_IN_PROMPT", `${adapterPath}.prompt`, `The block prompt never names covered shot ${id}.`, "Label each timeline segment with its plan shot id so every cut traces to the plan.");
      }
    }
    const declared = isNonEmptyString(adapter.prompt) ? adapter.prompt.match(/^\s*(\d+(?:\.\d+)?)-second\b/) : null;
    if (!declared) {
      add(findings, "error", "SCENE_BLOCK_DURATION_UNDECLARED", `${adapterPath}.prompt`, "The block prompt must open with its total duration, e.g. \"14-second, 9:16 ...\".", "Start from seedance-scene-prompt.template.md.");
    } else if (Math.abs(Number(declared[1]) - total) > 0.5) {
      add(findings, "error", "SCENE_BLOCK_DURATION_MISMATCH", `${adapterPath}.prompt`, `Prompt declares ${declared[1]}s but covered shots sum to ${total}s.`, "Make the prompt duration and timeline match the planned shot durations.");
    }
    const orders = covers.map((id) => aiShots.get(id)?.order).filter(Number.isFinite);
    if (orders.some((value, index) => index > 0 && value <= orders[index - 1])) {
      add(findings, "error", "SCENE_BLOCK_ORDER_INVALID", `${adapterPath}.covers`, "covers must follow the plan's shot order, anchor first.", "List covered shots in timeline order; the anchor is the earliest.");
    }
    let ceiling = SCENE_BLOCK_MAX_SECONDS;
    if (adapter.providerMaxSeconds !== undefined) {
      const receipt = adapter.providerPreflight;
      if (!Number.isFinite(adapter.providerMaxSeconds) || adapter.providerMaxSeconds <= 0 || adapter.providerMaxSeconds > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(receipt?.date ?? "") || !isNonEmptyString(receipt?.source)) {
        add(findings, "error", "SCENE_BLOCK_CEILING_UNVERIFIED", `${adapterPath}.providerMaxSeconds`, "A provider ceiling override needs a plausible value (≤120s) and providerPreflight {date, source}.", "Copy the value from a dated models_explore/get_cost preflight.");
      } else ceiling = adapter.providerMaxSeconds;
    }
    if (total > ceiling) {
      add(findings, "error", "SCENE_BLOCK_TOO_LONG", adapterPath, `Block covers ${total}s; the provider ceiling is ${ceiling}s.`, "Split the scene into two blocks with a designed edge between them.");
    } else if (total > 15 && !isNonEmptyString(adapter.extendedDurationReason)) {
      add(findings, "error", "AI_DURATION_RISK", adapterPath, `Block covers ${total}s without a continuity reason.`, "Explain why these cuts must share one generation, or split the block.");
    }
    for (const field of ["lockedConstraints", "negatives"]) {
      if (!Array.isArray(adapter[field]) || adapter[field].length === 0 || !adapter[field].every(isNonEmptyString)) {
        add(findings, "error", "SCENE_BLOCK_FIELD_MISSING", `${adapterPath}.${field}`, `${field} must list at least one concrete item.`, "Put canon/geometry locks first and negatives from observed failures; see seedance-scene-prompt.template.md.");
      }
    }
    if (!isNonEmptyString(adapter.edges?.opens) || !isNonEmptyString(adapter.edges?.ends)) {
      add(findings, "error", "SCENE_BLOCK_FIELD_MISSING", `${adapterPath}.edges`, "edges.opens and edges.ends are required.", "Design how the block enters and leaves the edit (already moving, wipe, match frame).");
    }
    if (adapter.exactDialogue !== undefined && (!Array.isArray(adapter.exactDialogue) || !adapter.exactDialogue.every((line) => isNonEmptyString(line?.speaker) && isNonEmptyString(line?.line)))) {
      add(findings, "error", "SCENE_BLOCK_DIALOGUE_INVALID", `${adapterPath}.exactDialogue`, "exactDialogue must be a list of {speaker, line}.", "Repeat the approved lines verbatim; delivery notes belong in the prompt's PERFORMANCE section.");
    }
    if (adapter.exactDialogue !== undefined && !modelSpeech.has(adapter.modelDialogueLanguage)) {
      add(findings, "error", "SCENE_BLOCK_VI_NATIVE_SPEECH", `${adapterPath}.modelDialogueLanguage`, `Model-spoken dialogue needs modelDialogueLanguage in ${[...modelSpeech].join(", ") || "(none)"}.`, "Declare the spoken language; Vietnamese always goes to postDialogue, other languages need owner approval in plan.modelSpeechLanguages.");
    }
    // exactDialogue is spoken by the model; postDialogue is metadata for the overdub/lip-sync pass only.
    const spoken = [adapter.prompt, ...(Array.isArray(adapter.exactDialogue) ? adapter.exactDialogue.map((line) => line?.line) : [])];
    if (!viAllowed && spoken.some((text) => typeof text === "string" && VIETNAMESE_TEXT.test(text))) {
      add(findings, "error", "SCENE_BLOCK_VI_NATIVE_SPEECH", adapterPath, "Vietnamese text would be sent to the video model.", "Keep Vietnamese lines in postDialogue (ElevenLabs voice + post lip-sync); the prompt only marks mouth windows.");
    }
    if (adapter.postDialogue !== undefined) {
      const valid = Array.isArray(adapter.postDialogue) && adapter.postDialogue.every((line) => isNonEmptyString(line?.scriptLineId) && isNonEmptyString(line?.speaker) && isNonEmptyString(line?.line) && line?.postOnly === true && typeof line?.onScreen === "boolean" && covers.includes(line?.shotId) && Array.isArray(line?.mouthWindow) && line.mouthWindow.length === 2 && line.mouthWindow.every(Number.isFinite) && line.mouthWindow[0] >= 0 && line.mouthWindow[1] > line.mouthWindow[0] && line.mouthWindow[1] <= total + 1e-6);
      if (!valid) {
        add(findings, "error", "SCENE_BLOCK_DIALOGUE_INVALID", `${adapterPath}.postDialogue`, "postDialogue entries need scriptLineId, speaker, line, postOnly true, onScreen, a covered shotId and a mouthWindow [start, end] inside the block.", "Record when each overdubbed line is mouthed so lip-sync can target it.");
      } else {
        const visible = adapter.postDialogue.filter((line) => line.onScreen).sort((a, b) => a.mouthWindow[0] - b.mouthWindow[0]);
        for (let index = 1; index < visible.length; index += 1) {
          if (visible[index].mouthWindow[0] < visible[index - 1].mouthWindow[1]) {
            add(findings, "error", "SCENE_BLOCK_MOUTH_OVERLAP", `${adapterPath}.postDialogue`, `On-screen mouth windows ${visible[index - 1].scriptLineId} and ${visible[index].scriptLineId} overlap.`, "Only one visible mouth moves at a time; shift a window or make one line off-screen.");
          }
        }
      }
    }
  }
  for (const [id, {shot, shotPath}] of aiShots) {
    if (shot.promptAdapter?.mode !== "scene-block-member") continue;
    if (claimed.get(id) !== shot.promptAdapter.blockOf) {
      add(findings, "error", "SCENE_BLOCK_MEMBER_ORPHAN", `${shotPath}.promptAdapter.blockOf`, `Shot ${id} names a block anchor that does not cover it.`, "Point blockOf at an existing scene-block anchor whose covers list includes this shot.");
    }
  }
}

// Narrative continuity (PH film harness P2, 2026-10-02). Lesson → gate: a close-up keyframe drawn on
// its own put Vy against the door frame with the door on the other side of the screen, right after a
// two-shot where she stood inside away from the door; the shot list also dropped two setups the script
// required. These checks read declared, observable facts (marks, screen sides, coverage, keyframe
// lineage). They do not judge taste: repeated framing is a warning, and every rule has a stated escape.
const SCREEN_SIDES = {left: 0, center: 1, right: 2, offscreen: null};
const DERIVATION_METHODS = new Set(["independent", "location-plate", "parent-shot", "multishot"]);
const EVENT_KINDS = new Set(["dialogue", "plant", "payoff", "detail", "action"]);

function validateNarrative(plan, findings, {required}) {
  const locations = new Map((Array.isArray(plan.locations) ? plan.locations : []).filter((l) => isNonEmptyString(l?.id)).map((l) => [l.id, l]));
  if (required && !locations.size) {
    add(findings, "error", "NARRATIVE_LOCATIONS_MISSING", "$.locations", "A narrative plan needs its locations with named marks.", "Declare each set once (id, marks such as door-inside, counter-customer) so every shot's blocking can be compared.");
  }
  const allShots = plan.beats.flatMap((beat) => (Array.isArray(beat?.shots) ? beat.shots : []));
  const fallbacks = new Set(allShots.map((shot) => shot?.fallbackStaticShotId).filter(isNonEmptyString));
  const events = new Map();
  const covered = new Map();
  const timeline = [];
  plan.beats.forEach((beat, beatIndex) => {
    const beatPath = `$.beats[${beatIndex}]`;
    if (Array.isArray(beat?.scriptEvents)) {
      beat.scriptEvents.forEach((event, eventIndex) => {
        const eventPath = `${beatPath}.scriptEvents[${eventIndex}]`;
        if (!isNonEmptyString(event?.id) || !EVENT_KINDS.has(event?.kind) || !isNonEmptyString(event?.text)) {
          add(findings, "error", "SCRIPT_EVENT_INVALID", eventPath, "A script event needs id, kind and text.", `kind is one of ${[...EVENT_KINDS].join(", ")}; text quotes or paraphrases the script.`);
        } else if (events.has(event.id)) {
          add(findings, "error", "SCRIPT_EVENT_INVALID", eventPath, `Script event ${event.id} is declared twice.`, "Give every script event one id.");
        } else events.set(event.id, {...event, path: eventPath});
      });
    } else if (required) {
      add(findings, "error", "NARRATIVE_EVENTS_MISSING", `${beatPath}.scriptEvents`, "Every beat lists the script events it must put on screen or on the soundtrack.", "Copy each line, plant, payoff and must-show detail of this beat from the script.");
    }
    (Array.isArray(beat?.shots) ? beat.shots : []).forEach((shot, shotIndex) => {
      if (fallbacks.has(shot?.id)) return; // A fallback still is an alternative, not a timeline shot.
      const shotPath = `${beatPath}.shots[${shotIndex}]`;
      timeline.push({shot, shotPath, location: shot?.location ?? beat?.location});
      (Array.isArray(shot?.covers) ? shot.covers : []).forEach((id) => covered.set(id, [...(covered.get(id) ?? []), shot.id]));
    });
  });
  for (const [id, shots] of covered) {
    if (!events.has(id)) add(findings, "error", "COVERS_UNKNOWN_EVENT", "$.beats", `Shots ${shots.join(", ")} cover ${id}, which is not a declared script event.`, "Fix the event id or declare the event in its beat.");
  }
  for (const [id, event] of events) {
    if (!covered.has(id)) add(findings, "error", "SCRIPT_EVENT_UNCOVERED", event.path, `Script ${event.kind} ${id} has no shot: "${event.text}".`, "Add the setup that delivers it (a reaction, an insert, an off-screen line over another shot) and list the id in that shot's covers.");
  }

  const marks = new Map();       // entity -> mark at the end of the previous shot in this location
  const pairOrder = new Map();   // "a|b" -> -1/1 from the latest shot showing both on screen
  const seenLocation = new Set();
  let previousLocation = null;
  let run = [];
  for (const {shot, shotPath, location} of timeline) {
    const loc = locations.get(location);
    if (required) {
      if (!loc) add(findings, "error", "NARRATIVE_LOCATION_UNKNOWN", `${shotPath}.location`, `Shot ${shot?.id} has no declared location (${location ?? "none"}).`, "Set beat.location or shot.location to a declared location id.");
      if (!isObject(shot?.blocking)) add(findings, "error", "BLOCKING_MISSING", `${shotPath}.blocking`, "Every timeline shot records who stands where at its first frame (use {} for an object-only insert).", "Write {entity: {mark, screenSide}} from the approved keyframe, not from intent.");
      if (!Array.isArray(shot?.subjects)) add(findings, "error", "SUBJECTS_MISSING", `${shotPath}.subjects`, "Every timeline shot names what the frame is about.", "List character or prop ids; [] is not allowed for a character shot.");
      if (!isObject(shot?.derivedFrom)) add(findings, "error", "DERIVATION_MISSING", `${shotPath}.derivedFrom`, "Every timeline shot records where its keyframe came from.", "Use location-plate, parent-shot (with from), multishot (with from), or independent (with reason).");
    }
    if (location !== previousLocation) {
      marks.clear();
      pairOrder.clear();
      run = [];
    }
    const moves = Array.isArray(shot?.moves) ? shot.moves : [];
    for (const move of moves) {
      if (!isNonEmptyString(move?.entity) || !isNonEmptyString(move?.to) || !["before", "during"].includes(move?.at)) {
        add(findings, "error", "MOVE_INVALID", `${shotPath}.moves`, "A move needs entity, to and at (before = elided by the cut, during = inside this shot).", "Declare every scripted change of position.");
      }
    }
    const movedBefore = new Set();
    for (const move of moves.filter((m) => m?.at === "before")) { marks.set(move.entity, move.to); movedBefore.add(move.entity); }
    const blocking = isObject(shot?.blocking) ? shot.blocking : {};
    const onScreen = [];
    for (const [entity, place] of Object.entries(blocking)) {
      const placePath = `${shotPath}.blocking.${entity}`;
      if (!isObject(place) || !isNonEmptyString(place.mark) || !Object.hasOwn(SCREEN_SIDES, place.screenSide)) {
        add(findings, "error", "BLOCKING_INVALID", placePath, "Blocking needs a mark and screenSide (left, center, right or offscreen).", "Read both from the approved keyframe.");
        continue;
      }
      if (loc && Array.isArray(loc.marks) && !loc.marks.includes(place.mark)) {
        add(findings, "error", "UNKNOWN_MARK", placePath, `Mark ${place.mark} is not a mark of location ${location}.`, `Use one of: ${loc.marks.join(", ")}; or add the mark to the location first.`);
      }
      if (marks.has(entity) && marks.get(entity) !== place.mark) {
        add(findings, "error", "BLOCKING_JUMP", placePath, `${entity} is at ${place.mark} in ${shot.id} but ended the previous shot at ${marks.get(entity)}, and no move explains it.`, "Re-make the keyframe from its parent frame so the character stays on her mark, or add the scripted move (at: before/during).");
      }
      if (SCREEN_SIDES[place.screenSide] !== null) onScreen.push([entity, SCREEN_SIDES[place.screenSide]]);
    }
    for (let i = 0; i < onScreen.length; i += 1) {
      for (let j = i + 1; j < onScreen.length; j += 1) {
        const [a, sa] = onScreen[i], [b, sb] = onScreen[j];
        if (sa === sb) continue;
        const key = [a, b].sort().join("|");
        const order = (a < b ? sa - sb : sb - sa) < 0 ? -1 : 1;
        const moved = movedBefore.has(a) || movedBefore.has(b);
        if (pairOrder.has(key) && pairOrder.get(key) !== order && !moved && !isNonEmptyString(shot?.crossesAxis)) {
          add(findings, "error", "AXIS_FLIP", `${shotPath}.blocking`, `${a} and ${b} swap left/right sides in ${shot.id} compared with the last shot that showed both.`, "Keep the camera on the same side of the action line, or show the crossing (a move on screen) and declare crossesAxis with the reason.");
        }
        pairOrder.set(key, order);
      }
    }
    for (const [entity, place] of Object.entries(blocking)) if (isNonEmptyString(place?.mark)) marks.set(entity, place.mark);
    for (const move of moves.filter((m) => m?.at === "during")) {
      marks.set(move.entity, move.to);
      for (const key of [...pairOrder.keys()]) if (key.split("|").includes(move.entity)) pairOrder.delete(key);
    }
    for (const entity of movedBefore) for (const key of [...pairOrder.keys()]) if (key.split("|").includes(entity) && !onScreen.some(([e]) => e === entity)) pairOrder.delete(key);

    const derived = shot?.derivedFrom;
    if (isObject(derived)) {
      if (!DERIVATION_METHODS.has(derived.method)) {
        add(findings, "error", "DERIVATION_INVALID", `${shotPath}.derivedFrom.method`, "Unknown keyframe derivation.", `Use one of: ${[...DERIVATION_METHODS].join(", ")}.`);
      } else if (["parent-shot", "multishot"].includes(derived.method) && !isNonEmptyString(derived.from)) {
        add(findings, "error", "DERIVATION_INVALID", `${shotPath}.derivedFrom.from`, `${derived.method} needs from (the parent shot id or the generation id).`, "Name the frame or generation this shot was cut from.");
      } else if (derived.method === "independent" && seenLocation.has(location) && !isNonEmptyString(derived.reason)) {
        add(findings, "error", "KEYFRAME_NOT_DERIVED", `${shotPath}.derivedFrom`, `${shot.id} has a keyframe drawn on its own inside an already established location; it can put people and the set somewhere else.`, "Derive it from the master/parent frame (crop, edit, change-camera), from the location plate, or deliver it inside one multishot generation. State a reason only for a true time or place change.");
      }
    }

    const key = `${shot?.camera?.shotSize ?? ""}|${(Array.isArray(shot?.subjects) ? [...shot.subjects].sort() : []).join(",")}|${shot?.camera?.position ?? ""}`;
    run = run.length && run[0].key === key ? [...run, {key, shot}] : [{key, shot}];
    if (run.length >= 3 && !run.some((item) => isNonEmptyString(item.shot?.intentionalRepeat))) {
      add(findings, "warning", "FRAMING_REPEAT", shotPath, `${run.map((item) => item.shot.id).join(", ")} repeat the same size, subject and position.`, "Usually reads as a jump cut. Hold one shot, change size/angle, or keep the repeat and state intentionalRepeat (the feeling it serves).");
    }
    seenLocation.add(location);
    previousLocation = location;
  }
  validateDialogueStaging(timeline, events, findings);
}

// Dialogue staging (2026-11-15, after the Two Promises beat-04 paper trial and Miller's storyboard pack).
// Reads only declared facts: who speaks each covered line (scriptEvents.speaker), who is visible in the
// shot (blocking screenSide), the shot duration, and an optional measuredSeconds per line.
const speakerId = (name) => (isNonEmptyString(name) ? name.trim().toLowerCase() : null);
const visibleEntities = (shot) => new Set(Object.entries(isObject(shot?.blocking) ? shot.blocking : {})
  .filter(([, place]) => isObject(place) && Object.hasOwn(SCREEN_SIDES, place.screenSide) && SCREEN_SIDES[place.screenSide] !== null)
  .map(([entity]) => entity.toLowerCase()));

// Provisional speaking time of a line when no measured take exists yet. Never a final timing: the
// measured voice wins (event.measuredSeconds). Used only for a warning.
// Rates sit a little fast on purpose (calm English ≈ 2.5 words/s, Vietnamese ≈ 4.5–5.5 syllables/s),
// so the warning fires only when a line clearly cannot fit; a Vietnamese word is one syllable.
export function estimateLineSeconds(text) {
  if (!isNonEmptyString(text)) return null;
  const words = text.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  if (!words) return null;
  const rate = VIETNAMESE_TEXT.test(text) ? 5 : 2.8;
  const commas = (text.match(/[,;:–—]/g) ?? []).length;
  const stops = (text.trim().replace(/[.?!…"'”’)\s]+$/u, "").match(/[.?!…]+/g) ?? []).length;
  return words / rate + commas * 0.25 + stops * 0.35;
}

function validateDialogueStaging(timeline, events, findings) {
  const byId = new Map(timeline.map((item) => [item.shot?.id, item]));
  const dialogue = (id) => (events.get(id)?.kind === "dialogue" ? events.get(id) : null);
  // measuredSeconds, when given, must be a real positive duration: a bad value is not silently replaced by the estimate.
  for (const [id, event] of events) {
    if (event.kind === "dialogue" && event.measuredSeconds !== undefined && !(Number.isFinite(event.measuredSeconds) && event.measuredSeconds > 0)) {
      add(findings, "error", "MEASURED_SECONDS_INVALID", `${event.path}.measuredSeconds`, `${id} measuredSeconds must be a positive number of seconds.`, "Measure the adopted voice take, or remove the field until one exists.");
    }
  }
  const lineSeconds = (event) => (Number.isFinite(event.measuredSeconds) && event.measuredSeconds > 0 ? event.measuredSeconds : estimateLineSeconds(event.text));
  const coversOf = (shot) => [...new Set(Array.isArray(shot?.covers) ? shot.covers : [])];
  const coveringShots = new Map();
  for (const {shot} of timeline) for (const id of coversOf(shot)) coveringShots.set(id, [...(coveringShots.get(id) ?? []), shot]);
  const timeLines = (lines) => {
    let total = 0, estimated = false;
    for (const event of lines) {
      const seconds = lineSeconds(event);
      if (!Number.isFinite(seconds)) return {total: NaN};
      if (!(Number.isFinite(event.measuredSeconds) && event.measuredSeconds > 0)) estimated = true;
      total += seconds;
    }
    return {total, estimated};
  };
  // Shots linked by a line cut across them form one span; every line inside that span shares its time
  // (two lines can't both use the same seconds). Union-find over shot ids.
  const parent = new Map(timeline.map(({shot}) => [shot?.id, shot?.id]));
  const root = (id) => (parent.get(id) === id ? id : root(parent.get(id)));
  for (const [id, shots] of coveringShots) if (dialogue(id) && shots.length > 1) for (const s of shots.slice(1)) parent.set(root(s.id), root(shots[0].id));
  const spans = new Map();
  for (const {shot} of timeline) spans.set(root(shot?.id), [...(spans.get(root(shot?.id)) ?? []), shot]);
  for (const shots of spans.values()) {
    if (shots.length < 2 || !shots.every((s) => Number.isFinite(s.durationSeconds)) || shots.some((s) => isNonEmptyString(s?.lineOverrunReason))) continue;
    const ids = [...new Set(shots.flatMap(coversOf))].filter(dialogue);
    const {total, estimated} = timeLines(ids.map(dialogue));
    const span = shots.reduce((sum, s) => sum + s.durationSeconds, 0);
    if (Number.isFinite(total) && total > span) {
      add(findings, "warning", "LINES_LONGER_THAN_SHOT", dialogue(ids[0]).path, `${ids.join(", ")} share ${shots.map((s) => s.id).join(" + ")} (${span}s) but need about ${total.toFixed(1)}s${estimated ? " (estimate, no measured take)" : ""}.`, "Lengthen the shots, let a line run over the next shot (state lineOverrunReason), or record measuredSeconds from the adopted voice.");
    }
  }
  for (const {shot, shotPath} of timeline) {
    const lines = coversOf(shot).map(dialogue).filter(Boolean);
    if (!lines.length) continue;
    const visible = visibleEntities(shot);
    const visibleSpeakers = [...new Set(lines.map((event) => speakerId(event.speaker)).filter((id) => id && visible.has(id)))];
    if (visibleSpeakers.length >= 2 && !isNonEmptyString(shot?.sharedDialogueReason)) {
      add(findings, "warning", "TWO_VISIBLE_SPEAKERS", `${shotPath}.covers`, `${shot.id} carries lines from ${visibleSpeakers.join(" and ")} while both are on screen; a video model may move the wrong mouth.`, "Cut on the change of speaker (speaker → listener → speaker), keep one speaker off screen or back to camera (OTS), or state sharedDialogueReason.");
    }
    if (Number.isFinite(shot?.durationSeconds) && !isNonEmptyString(shot?.lineOverrunReason)) {
      const {total, estimated} = timeLines(lines.filter((line) => (coveringShots.get(line.id) ?? []).length < 2));
      if (Number.isFinite(total) && total > shot.durationSeconds) {
        add(findings, "warning", "LINES_LONGER_THAN_SHOT", `${shotPath}.durationSeconds`, `${shot.id} lasts ${shot.durationSeconds}s but its lines need about ${total.toFixed(1)}s${estimated ? " (estimate, no measured take)" : ""}.`, "Lengthen the shot, split it, let a line run over the next shot (L-cut, state lineOverrunReason), or record measuredSeconds from the adopted voice.");
      }
    }
  }
  // postDialogue binds a script line to a shot. Scene-block anchors get a full shape check above; other
  // modes are checked here. An onScreen line's speaker must be visible in that shot's blocking.
  for (const {shot, shotPath} of timeline) {
    const post = shot?.promptAdapter?.postDialogue;
    if (!Array.isArray(post)) continue;
    const sceneBlock = shot.promptAdapter.mode === "scene-block";
    post.forEach((line, index) => {
      const at = `${shotPath}.promptAdapter.postDialogue[${index}]`;
      const target = byId.get(line?.shotId);
      if (!sceneBlock && (!target || !isNonEmptyString(line?.speaker) || typeof line?.onScreen !== "boolean")) {
        add(findings, "error", "POST_DIALOGUE_UNBOUND", at, "postDialogue needs a timeline shotId, a speaker and onScreen true/false.", "Bind each overdubbed line to the shot it plays over and the entity id who says it.");
        return;
      }
      const event = dialogue(line?.scriptLineId);
      if (event && speakerId(event.speaker) && speakerId(line?.speaker) && speakerId(event.speaker) !== speakerId(line.speaker)) {
        add(findings, "error", "POST_DIALOGUE_SPEAKER_MISMATCH", at, `${line.scriptLineId} is spoken by ${event.speaker} in the script but by ${line.speaker} here.`, "Use the same entity id as the script event.");
      }
      if (line?.onScreen !== true || !target || !isObject(target.shot?.blocking)) return;
      const id = speakerId(line.speaker);
      if (id && !visibleEntities(target.shot).has(id)) {
        add(findings, "error", "ONSCREEN_SPEAKER_NOT_VISIBLE", at, `${line.scriptLineId ?? "A line"} is marked onScreen in ${line.shotId}, but ${line.speaker} is not on screen in its blocking (speaker must be the blocking entity id).`, "Set onScreen false (the line plays over a listener), put the speaker in frame in the blocking read from the keyframe, or use the entity id, not a display name.");
      }
    });
  }
}

// Opt-in file evidence is owner-local, read-only, and never executes an implementation source.
// These checks bind declared bytes/ranges; they do not prove the engine renders those shots.
function validateSourceEvidence(plan, videoDir, findings) {
  let owner;
  try {
    if (!path.isAbsolute(videoDir ?? "")) throw new Error("An explicit absolute videoDir is required");
    owner = fs.realpathSync(videoDir);
    if (!fs.statSync(owner).isDirectory()) throw new Error("videoDir is not a directory");
  } catch (error) {
    add(findings, "error", "EVIDENCE_OWNER_INVALID", "$.videoDir", error.message, "Pass --video-dir explicitly; plan.videoDir is not authority to read files.");
    return;
  }
  const bindings = new Map();
  if (plan.sourceBindings !== undefined && !Array.isArray(plan.sourceBindings)) {
    add(findings, "error", "SOURCE_BINDINGS_INVALID", "$.sourceBindings", "sourceBindings must be an array of path/sha256 records.", "Declare reviewed source hashes without rewriting project sources.");
  }
  for (const binding of Array.isArray(plan.sourceBindings) ? plan.sourceBindings : []) {
    if (!isNonEmptyString(binding?.path) || !/^[a-f0-9]{64}$/.test(binding?.sha256 ?? "") || bindings.has(binding.path)) {
      add(findings, "error", "SOURCE_BINDINGS_INVALID", "$.sourceBindings", "Each binding needs one unique path and a SHA-256.", "Remove ambiguous duplicate bindings; measure hashes from the intended revision.");
    } else bindings.set(binding.path, binding.sha256);
  }
  const inside = file => { const relative = path.relative(owner, file); return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); };
  const checkFile = (relative, target, expectedHash = bindings.get(relative)) => {
    if (!isNonEmptyString(relative)) {
      add(findings, "error", "SOURCE_FILE_MISSING", target, "A local source path is required.", "Declare the actual owner-relative source file.");
      return;
    }
    let file = path.resolve(owner, relative);
    if (path.isAbsolute(relative) || !inside(file)) {
      add(findings, "error", "SOURCE_PATH_OUTSIDE_OWNER", target, "Evidence path escapes the declared video owner.", "Use an owner-local file; shared external authorities need a separately scoped adapter.");
      return;
    }
    try {
      file = fs.realpathSync(file);
      if (!inside(file)) {
        add(findings, "error", "SOURCE_PATH_OUTSIDE_OWNER", target, "Evidence symlink escapes the declared video owner.", "Bind an owner-local regular file instead.");
        return;
      }
      if (!fs.statSync(file).isFile()) throw new Error("not a regular file");
      if (!/^[a-f0-9]{64}$/.test(expectedHash ?? "")) {
        add(findings, "warning", "SOURCE_HASH_UNVERIFIED", target, `File exists but has no valid expected SHA-256: ${relative}`, "Add a sourceBindings path/sha256 entry after reviewing the intended source; do not auto-refresh a stale hash.");
      } else if (sha256FileHex(file) !== expectedHash) {
        add(findings, "error", "SOURCE_HASH_MISMATCH", target, `Source bytes differ from the bound revision: ${relative}`, "Review the changed source and its downstream impact; do not replace the hash merely to pass.");
      }
    } catch (error) {
      add(findings, "error", "SOURCE_FILE_MISSING", target, `Cannot read regular source ${relative}: ${error.code ?? error.message}`, "Restore the intended source or explicitly revise the plan; do not invent a replacement.");
    }
  };
  for (const [role, value] of Object.entries(plan.authorities ?? {})) {
    if (["character", "world"].includes(role) && /^none:\s*\S/i.test(value ?? "")) continue;
    checkFile(value, `$.authorities.${role}`);
  }
  if (plan.timing?.authority === "source-action") checkFile(plan.timing.sourcePath, "$.timing.sourcePath", plan.timing.sourceSha256);
  if (plan.timing?.authority === "manual-voice" && plan.timing.voiceStatus === "locked") checkFile(plan.timing.recordingPath, "$.timing.recordingPath");
  if (plan.implementation) {
    checkFile(plan.implementation.entry, "$.implementation.entry");
    if (!Array.isArray(plan.implementation.sources)) add(findings, "warning", "IMPLEMENTATION_SOURCES_UNVERIFIED", "$.implementation.sources", "Implementation source dependencies are not declared.", "List the source files used by the composition; file existence alone is not render parity.");
    for (const [index, source] of (Array.isArray(plan.implementation.sources) ? plan.implementation.sources : []).entries()) checkFile(source, `$.implementation.sources[${index}]`);
  }
  const shots = plan.beats.flatMap(beat => Array.isArray(beat.shots) ? beat.shots : []);
  if (!plan.implementation || shots.some(shot => shot.timelineStartFrame === undefined)) {
    add(findings, "warning", "TIMELINE_UNVERIFIED", "$.implementation", "One or more shot ranges or implementation timing are undeclared; no timeline evidence is claimed.", "Keep provisional plans provisional; bind measured ranges only when the implementation exists.");
  }
}

function runCli() {
  const args = process.argv.slice(2);
  let strict = false, evidence = false, narrative = false, videoDir, inputPath;
  try {
    const seen = new Set();
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];
      if (arg.startsWith('--')) {
        if (seen.has(arg)) throw new Error(`Repeated flag ${arg}`);
        seen.add(arg);
        if (arg === '--strict') strict = true;
        else if (arg === '--evidence') evidence = true;
        else if (arg === '--narrative') narrative = true;
        else if (arg === '--video-dir') {
          videoDir = args[++i];
          if (!videoDir || videoDir.startsWith('--')) throw new Error('--video-dir requires an owner path');
        } else throw new Error(`Unknown flag ${arg}`);
      } else if (inputPath !== undefined) throw new Error('Only one plan file may be checked');
      else inputPath = arg;
    }
    if (!inputPath || (evidence && !videoDir)) throw new Error('Plan path and an explicit owner for evidence are required');
  } catch (error) {
    console.error(`${error.message}\nUsage: node validate-shot-plan.mjs <plan.json> [--strict] [--narrative] [--evidence --video-dir <owner>]`);
    process.exitCode = 2;
    return;
  }

  let plan;
  try {
    plan = JSON.parse(fs.readFileSync(path.resolve(inputPath), "utf8"));
  } catch (error) {
    console.error(JSON.stringify({ok: false, error: error.message}, null, 2));
    process.exitCode = 2;
    return;
  }

  const findings = validateShotPlan(plan, {evidence, narrative, videoDir: videoDir ? path.resolve(videoDir) : undefined});
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warning").length;
  const ok = errors === 0 && (!strict || warnings === 0);
  console.log(JSON.stringify({ok, strict, validationScope: evidence ? "source-and-declared-timeline" : narrative ? "structure-and-narrative" : "structure", input: inputPath, errors, warnings, findings}, null, 2));
  if (!ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runCli();
