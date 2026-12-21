import {toolRoot} from '../../../workspace.mjs';
import fs from "node:fs";
import path from "node:path";

export const REQUIRED_BOARD_SECTIONS = [
  "identity",
  "foundations",
  "layouts",
  "motion-sound",
  "applications",
  "acceptance",
];

const IGNORED_PROJECT_DIRS = new Set([
  ".git",
  "_archive",
  "node_modules",
  "output",
  "renders",
  "footage",
  "voice",
]);

const BOARD_JUNK_NAMES = new Set([
  ".DS_Store",
  ".thumbnails",
  ".waveform-cache",
  "renders",
]);

function repoRelative(root, filePath) {
  return path.relative(root, filePath).split(path.sep).join("/");
}

function addFinding(findings, level, code, message, filePath, fixHint) {
  findings.push({
    level,
    code,
    message,
    ...(filePath ? { path: filePath } : {}),
    ...(fixHint ? { fixHint } : {}),
  });
}

function readJson(root, relativePath, findings, code) {
  const absolutePath = path.resolve(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    addFinding(
      findings,
      "error",
      `${code}_missing`,
      `Required JSON file does not exist: ${relativePath}`,
      relativePath,
      "Restore the referenced file or update the owning manifest pointer."
    );
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    addFinding(
      findings,
      "error",
      `${code}_invalid_json`,
      `Cannot parse ${relativePath}: ${error.message}`,
      relativePath,
      "Fix the JSON syntax before changing any downstream references."
    );
    return null;
  }
}

function requirePath(root, relativePath, findings, ownerPath, code = "style_artifact_missing") {
  if (!relativePath) return;
  if (path.isAbsolute(relativePath) || relativePath.split(/[\\/]/).includes("..")) {
    addFinding(
      findings,
      "error",
      "style_repo_path_invalid",
      `Repository pointer must be relative and cannot traverse upward: ${relativePath}`,
      ownerPath,
      "Use a repository-root-relative path."
    );
    return;
  }
  if (!fs.existsSync(path.resolve(root, relativePath))) {
    addFinding(
      findings,
      "error",
      code,
      `Referenced artifact does not exist: ${relativePath}`,
      ownerPath,
      "Create the artifact, restore it from _archive/, or update the manifest pointer."
    );
  }
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function normalizeStyleName(value) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US")
    : "";
}

function isQualifiedStyleTitle(value) {
  return typeof value === "string" && /^[^·\n]+ · [^·\n]+$/.test(value.trim());
}

function isNameSegment(value) {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function claimStyleName(styleNames, findings, name, ref, ownerPath, kind) {
  const normalized = normalizeStyleName(name);
  if (!normalized) return;
  const claimed = styleNames.get(normalized);
  if (claimed && claimed.ref !== ref) {
    addFinding(
      findings,
      "error",
      "style_name_collision",
      `${kind} \"${name}\" for ${ref} collides with ${claimed.kind} owned by ${claimed.ref}.`,
      ownerPath,
      "Use a distinct visual-family/production-mode name or remove the conflicting alias."
    );
    return;
  }
  styleNames.set(normalized, { ref, kind });
}

function validateStyleNaming({ entry, style, stylePath, findings, styleNames, styleSelectors }) {
  if (!isQualifiedStyleTitle(style.title)) {
    addFinding(
      findings,
      "error",
      "style_title_invalid",
      `Style title must follow \"Visual family · Production mode\"; found ${style.title ?? "(missing)"}.`,
      stylePath,
      "Use one stable visual-family name, a middle dot separator, and one concrete production mode."
    );
  }

  const family = style.naming?.family;
  const variant = style.naming?.variant;
  if (!isNameSegment(family) || !isNameSegment(variant)) {
    addFinding(
      findings,
      "error",
      "style_naming_invalid",
      `Style ${style.ref ?? stylePath} must declare lowercase kebab-case naming.family and naming.variant.`,
      stylePath,
      "Add stable machine selectors such as editorial-collage/human-story."
    );
  }

  if (entry.title !== style.title || entry.family !== family || entry.variant !== variant) {
    addFinding(
      findings,
      "error",
      "style_registry_naming_mismatch",
      `Registry discovery metadata for ${entry.ref} does not match its style manifest.`,
      stylePath,
      "Copy title, naming.family and naming.variant from the style manifest into the registry entry."
    );
  }

  if (isNameSegment(family) && isNameSegment(variant)) {
    const selector = `${family}/${variant}`;
    const claimed = styleSelectors.get(selector);
    if (claimed && claimed !== style.ref) {
      addFinding(
        findings,
        "error",
        "style_selector_duplicate",
        `Style selector ${selector} is already owned by ${claimed}.`,
        stylePath,
        "Keep every family/variant selector globally unique."
      );
    } else {
      styleSelectors.set(selector, style.ref);
    }
  }

  const aliases = style.naming?.aliases;
  if (!Array.isArray(aliases)) {
    addFinding(
      findings,
      "error",
      "style_aliases_invalid",
      `Style ${style.ref ?? stylePath} must declare a naming.aliases array.`,
      stylePath,
      "Keep prior display names as aliases so old vocabulary remains searchable."
    );
    return;
  }

  const localNames = new Set();
  for (const [kind, name] of [["canonical title", style.title], ...aliases.map((alias) => ["alias", alias])]) {
    const normalized = normalizeStyleName(name);
    if (!normalized) {
      addFinding(
        findings,
        "error",
        "style_alias_invalid",
        `Style ${style.ref ?? stylePath} contains an empty or invalid ${kind}.`,
        stylePath,
        "Remove empty aliases and keep only meaningful searchable names."
      );
      continue;
    }
    if (localNames.has(normalized)) {
      addFinding(
        findings,
        "error",
        "style_alias_duplicate",
        `Style ${style.ref ?? stylePath} repeats the name \"${name}\".`,
        stylePath,
        "Keep canonical title and aliases unique after whitespace and case normalization."
      );
      continue;
    }
    localNames.add(normalized);
    claimStyleName(styleNames, findings, name, style.ref, stylePath, kind);
  }
}

function validateHistory(root, owner, ownerPath, findings, ownerKind) {
  const prefix = ownerKind === "style" ? "style_history" : "style_board_history";
  const history = owner.history;
  if (!Array.isArray(history) || history.length === 0) {
    addFinding(
      findings,
      "error",
      `${prefix}_missing`,
      `${ownerKind === "style" ? "Style" : "Board"} ${owner.ref ?? ownerPath} must keep a concise inline history.`,
      ownerPath,
      "Add a newest-first history entry for the current version with repository evidence."
    );
    return;
  }

  if (history[0]?.version !== owner.version) {
    addFinding(
      findings,
      "error",
      `${prefix}_current_not_first`,
      `History must start with current version ${owner.version}; found ${history[0]?.version ?? "(missing)"}.`,
      ownerPath,
      "Keep the current manifest version as the first history entry."
    );
  }

  const seenVersions = new Set();
  let previousDate = null;
  for (const [index, entry] of history.entries()) {
    const validEntry = entry
      && typeof entry === "object"
      && !Array.isArray(entry)
      && /^\d+\.\d+\.\d+$/.test(entry.version ?? "")
      && isIsoDate(entry.date)
      && typeof entry.change === "string"
      && entry.change.trim().length > 0
      && Array.isArray(entry.evidence)
      && entry.evidence.length > 0;
    if (!validEntry) {
      addFinding(
        findings,
        "error",
        `${prefix}_entry_invalid`,
        `History entry ${index + 1} must include version, ISO date, change and at least one evidence path.`,
        ownerPath,
        "Repair the inline entry instead of creating a detached changelog."
      );
      continue;
    }

    if (seenVersions.has(entry.version)) {
      addFinding(
        findings,
        "error",
        `${prefix}_version_duplicate`,
        `History version appears more than once: ${entry.version}.`,
        ownerPath,
        "Keep one concise entry per released manifest version."
      );
    }
    seenVersions.add(entry.version);

    if (previousDate && entry.date > previousDate) {
      addFinding(
        findings,
        "error",
        `${prefix}_order_invalid`,
        `History is not newest-first: ${entry.date} follows ${previousDate}.`,
        ownerPath,
        "Sort history entries newest-first."
      );
    }
    previousDate = entry.date;

    const evidenceSeen = new Set();
    for (const evidence of entry.evidence) {
      if (evidenceSeen.has(evidence)) {
        addFinding(
          findings,
          "error",
          `${prefix}_evidence_duplicate`,
          `History entry ${entry.version} repeats evidence: ${evidence}.`,
          ownerPath,
          "Keep each evidence pointer once per history entry."
        );
        continue;
      }
      evidenceSeen.add(evidence);
      requirePath(root, evidence, findings, ownerPath, `${prefix}_evidence_missing`);
    }
  }

  if (!seenVersions.has(owner.version)) {
    addFinding(
      findings,
      "error",
      `${prefix}_current_missing`,
      `History does not contain current version ${owner.version}.`,
      ownerPath,
      "Add the current version as the first history entry."
    );
  }
}

function discoverVideoManifests(projectsRoot) {
  const found = [];
  if (!fs.existsSync(projectsRoot)) return found;

  function visit(directory) {
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    const videoEntry = entries.find((entry) => entry.isFile() && entry.name === "video.json");
    if (videoEntry) {
      found.push(path.join(directory, videoEntry.name));
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink() || IGNORED_PROJECT_DIRS.has(entry.name)) continue;
      visit(path.join(directory, entry.name));
    }
  }

  visit(projectsRoot);
  return found.sort();
}

function findBoardJunk(root, boardManifestPath, findings) {
  const boardRoot = path.dirname(path.resolve(root, boardManifestPath));
  if (!fs.existsSync(boardRoot)) return;

  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolutePath = path.join(directory, entry.name);
      if (BOARD_JUNK_NAMES.has(entry.name)) {
        addFinding(
          findings,
          "warning",
          "style_board_generated_junk",
          `Generated or local-only item is inside an active concept board: ${repoRelative(root, absolutePath)}`,
          repoRelative(root, absolutePath),
          "Archive it under the nearest _archive/ in a dedicated cleanup pass; the style audit never mutates files."
        );
        continue;
      }
      if (entry.isDirectory() && !entry.isSymbolicLink()) visit(absolutePath);
    }
  }

  visit(boardRoot);
}

function validateBoard(root, board, boardPath, style, findings, boardsByRef) {
  if (!board) return;
  const expectedRef = `${board.id}@${board.version}`;
  if (board.ref !== expectedRef) {
    addFinding(
      findings,
      "error",
      "style_board_ref_mismatch",
      `Board ref ${board.ref ?? "(missing)"} must equal ${expectedRef}.`,
      boardPath,
      "Keep id, version and ref synchronized."
    );
  }
  if (board.styleRef !== style.ref) {
    addFinding(
      findings,
      "error",
      "style_board_owner_mismatch",
      `Board ${board.ref ?? boardPath} belongs to ${board.styleRef ?? "(missing)"}, not ${style.ref}.`,
      boardPath,
      "Point the board to its owning style or register it under the correct style pack."
    );
  }
  if (board.ref && boardsByRef.has(board.ref)) {
    addFinding(
      findings,
      "error",
      "style_board_ref_duplicate",
      `Board ref is registered more than once: ${board.ref}`,
      boardPath,
      "Keep one active manifest for each versioned board ref."
    );
  } else if (board.ref) {
    boardsByRef.set(board.ref, { board, path: boardPath });
  }

  validateHistory(root, board, boardPath, findings, "board");

  const sectionCounts = new Map();
  for (const section of board.sections ?? []) {
    sectionCounts.set(section.kind, (sectionCounts.get(section.kind) ?? 0) + 1);
    requirePath(root, section.artifact, findings, boardPath, "style_board_artifact_missing");
  }
  for (const kind of REQUIRED_BOARD_SECTIONS) {
    const count = sectionCounts.get(kind) ?? 0;
    if (count !== 1) {
      addFinding(
        findings,
        "error",
        count === 0 ? "style_board_section_missing" : "style_board_section_duplicate",
        `Board ${board.ref ?? boardPath} must contain exactly one ${kind} section; found ${count}.`,
        boardPath,
        "Add or consolidate the section in board.json; visual HTML structure can remain style-specific."
      );
    }
  }

  for (const value of Object.values(board.artifacts ?? {})) {
    if (Array.isArray(value)) {
      for (const artifact of value) requirePath(root, artifact, findings, boardPath, "style_board_artifact_missing");
    } else {
      requirePath(root, value, findings, boardPath, "style_board_artifact_missing");
    }
  }
  for (const evidence of board.verification?.evidence ?? []) {
    requirePath(root, evidence, findings, boardPath, "style_board_evidence_missing");
  }

  findBoardJunk(root, boardPath, findings);
}

function validateVideoSelection({
  video,
  videoPath,
  label,
  styleRef,
  conceptBoardRef,
  format,
  contentType,
  stylesByRef,
  boardsByRef,
  findings,
}) {
  if (!styleRef && !conceptBoardRef) return false;
  if (!styleRef || !conceptBoardRef) {
    addFinding(
      findings,
      "error",
      "video_style_selection_incomplete",
      `${label} must declare styleRef and conceptBoardRef together.`,
      videoPath,
      "Select a registered style and one of that style's registered concept boards."
    );
    return true;
  }

  const styleRecord = stylesByRef.get(styleRef);
  const boardRecord = boardsByRef.get(conceptBoardRef);
  if (!styleRecord) {
    addFinding(
      findings,
      "error",
      "video_style_ref_unresolved",
      `${label} references an unregistered style: ${styleRef}`,
      videoPath,
      "Use a ref from shared/video/style-registry.json."
    );
  }
  if (!boardRecord) {
    addFinding(
      findings,
      "error",
      "video_board_ref_unresolved",
      `${label} references an unregistered concept board: ${conceptBoardRef}`,
      videoPath,
      "Use a concept board registered by the selected style pack."
    );
  }
  if (!styleRecord || !boardRecord) return true;

  if (boardRecord.board.styleRef !== styleRef) {
    addFinding(
      findings,
      "error",
      "video_board_style_mismatch",
      `${label} selects ${conceptBoardRef}, which does not belong to ${styleRef}.`,
      videoPath,
      "Select a board owned by the chosen style."
    );
  }
  if (contentType && !styleRecord.style.contentTypes?.includes(contentType)) {
    addFinding(
      findings,
      "warning",
      "video_style_content_type_unusual",
      `${label} uses content type ${contentType}, which is not listed by ${styleRef}.`,
      videoPath,
      "Confirm the style choice or extend the style manifest after review."
    );
  }
  const ratio = format?.ratio;
  if (ratio && !styleRecord.style.production?.formats?.includes(ratio)) {
    addFinding(
      findings,
      "warning",
      "video_style_format_unusual",
      `${label} uses ${ratio}, which is not listed by ${styleRef}.`,
      videoPath,
      "Add an approved format recipe to the style pack before production."
    );
  }
  if (contentType && !boardRecord.board.productionUse?.contentTypes?.includes(contentType)) {
    addFinding(
      findings,
      "warning",
      "video_board_content_type_unusual",
      `${label} uses content type ${contentType}, which is not evidenced by ${conceptBoardRef}.`,
      videoPath,
      "Add board evidence for this content type or select a more relevant board."
    );
  }
  if (ratio && !boardRecord.board.productionUse?.formats?.includes(ratio)) {
    addFinding(
      findings,
      "warning",
      "video_board_format_unusual",
      `${label} uses ${ratio}, which is not evidenced by ${conceptBoardRef}.`,
      videoPath,
      "Add an approved application frame for this format before production."
    );
  }
  return true;
}

export function auditStyleSystem(root) {
  const resolvedRoot = path.resolve(root);
  const findings = [];
  const registryPath = "shared/video/style-registry.json";
  const registry = readJson(toolRoot(resolvedRoot), registryPath, findings, "style_registry");
  const stylesByRef = new Map();
  const boardsByRef = new Map();
  const styleNames = new Map();
  const styleSelectors = new Map();
  const catalog = [];

  if (registry && !Array.isArray(registry.styles)) {
    addFinding(
      findings,
      "error",
      "style_registry_invalid",
      "Style registry must contain a styles array.",
      registryPath,
      "Restore the style-registry v1 shape."
    );
  }

  for (const entry of registry?.styles ?? []) {
    if (stylesByRef.has(entry.ref)) {
      addFinding(
        findings,
        "error",
        "style_registry_ref_duplicate",
        `Style ref is registered more than once: ${entry.ref}`,
        registryPath,
        "Keep one active manifest pointer for each style ref."
      );
      continue;
    }
    const style = readJson(resolvedRoot, entry.manifest, findings, "style_manifest");
    if (!style) continue;
    stylesByRef.set(entry.ref, { style, path: entry.manifest, entry });

    const expectedRef = `${style.id}@${style.version}`;
    if (style.ref !== expectedRef || style.ref !== entry.ref) {
      addFinding(
        findings,
        "error",
        "style_manifest_ref_mismatch",
        `Registry ref ${entry.ref} and manifest ref ${style.ref ?? "(missing)"} must both equal ${expectedRef}.`,
        entry.manifest,
        "Keep registry ref, manifest id, version and ref synchronized."
      );
    }
    if (entry.status !== style.status) {
      addFinding(
        findings,
        "error",
        "style_manifest_status_mismatch",
        `Registry marks ${entry.ref} as ${entry.status}; manifest marks it as ${style.status}.`,
        entry.manifest,
        "Update registry and manifest status in the same change."
      );
    }

    validateStyleNaming({
      entry,
      style,
      stylePath: entry.manifest,
      findings,
      styleNames,
      styleSelectors,
    });

    validateHistory(resolvedRoot, style, entry.manifest, findings, "style");

    requirePath(resolvedRoot, style.canon?.guideline, findings, entry.manifest, "style_guideline_missing");
    requirePath(resolvedRoot, style.canon?.profile, findings, entry.manifest, "style_profile_missing");

    let primaryBoards = 0;
    for (const boardEntry of style.canon?.conceptBoards ?? []) {
      if (boardEntry.role === "primary") primaryBoards += 1;
      const board = readJson(resolvedRoot, boardEntry.manifest, findings, "style_board_manifest");
      if (board && board.ref !== boardEntry.ref) {
        addFinding(
          findings,
          "error",
          "style_board_registry_ref_mismatch",
          `Style pack points to ${boardEntry.ref}, but board manifest declares ${board.ref}.`,
          boardEntry.manifest,
          "Keep the style pack pointer and board manifest ref synchronized."
        );
      }
      validateBoard(resolvedRoot, board, boardEntry.manifest, style, findings, boardsByRef);
    }
    if (primaryBoards !== 1) {
      addFinding(
        findings,
        "error",
        "style_primary_board_count_invalid",
        `Style ${style.ref} must have exactly one primary concept board; found ${primaryBoards}.`,
        entry.manifest,
        "Choose one primary board and mark other boards reference or experimental."
      );
    }


    const primaryBoard = style.canon?.conceptBoards?.find((board) => board.role === "primary");
    catalog.push({
      ref: style.ref,
      title: style.title,
      family: style.naming?.family,
      variant: style.naming?.variant,
      aliases: style.naming?.aliases ?? [],
      status: style.status,
      contentTypes: style.contentTypes ?? [],
      formats: style.production?.formats ?? [],
      primaryConceptBoardRef: primaryBoard?.ref,
    });
  }

  const videoPaths = discoverVideoManifests(path.join(resolvedRoot, "projects"));
  let styledVideos = 0;
  for (const absoluteVideoPath of videoPaths) {
    const videoPath = repoRelative(resolvedRoot, absoluteVideoPath);
    const video = readJson(resolvedRoot, videoPath, findings, "video_manifest");
    if (!video) continue;
    let styled = validateVideoSelection({
      video,
      videoPath,
      label: video.slug ?? videoPath,
      styleRef: video.styleRef,
      conceptBoardRef: video.conceptBoardRef,
      format: video.format,
      contentType: video.contentType,
      stylesByRef,
      boardsByRef,
      findings,
    });
    for (const [variantKey, variant] of Object.entries(video.variants ?? {})) {
      styled = validateVideoSelection({
        video,
        videoPath,
        label: `${video.slug ?? videoPath} variant ${variantKey}`,
        styleRef: variant.styleRef ?? video.styleRef,
        conceptBoardRef: variant.conceptBoardRef ?? video.conceptBoardRef,
        format: variant.format ?? video.format,
        contentType: video.contentType,
        stylesByRef,
        boardsByRef,
        findings,
      }) || styled;
    }
    if (styled) styledVideos += 1;
  }

  const errors = findings.filter((item) => item.level === "error").length;
  const warnings = findings.filter((item) => item.level === "warning").length;
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    pass: errors === 0,
    summary: {
      registeredStyles: stylesByRef.size,
      registeredBoards: boardsByRef.size,
      totalVideos: videoPaths.length,
      styledVideos,
      unstyledVideos: videoPaths.length - styledVideos,
      errors,
      warnings,
    },
    catalog: catalog.sort((a, b) => (a.title ?? a.ref).localeCompare(b.title ?? b.ref)),
    findings,
  };
}
