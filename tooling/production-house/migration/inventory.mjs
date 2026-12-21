import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { readAndClassifyPassport } from "../catalog/passport.mjs";
import { compareUnicodeCodePoints, discoverVideoPassports } from "../catalog/discover.mjs";
import { sha256FileHex } from "../lib/hash.mjs";

const excludedDirectories = new Set([
  "_archive",
  "node_modules",
  "output",
  "voice",
  "footage",
  "cache",
  "caches",
  ".cache",
  ".parcel-cache",
  ".pytest_cache",
  ".turbo",
  "__pycache__",
]);
const tempFilePattern = /(?:^\.|\.)(?:tmp|temp|swp)$|~$/iu;
const staticImportPattern = /\b(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/gu;
const pathLiteralPattern = /["'`]((?:source|output|shared|docs|projects)\/[A-Za-z0-9_@./%+() -]+?)(?=["'`$#])/gu;
const pathTemplatePattern = /`((?:source|output|shared|docs|projects)\/[^`]*)`/gu;
const declaredPathKeys = new Set([
  "$schema",
  "assetPath",
  "dossier",
  "entrypoint",
  "evidence",
  "guideline",
  "manifest",
  "path",
]);

export class InventoryError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "InventoryError";
    this.code = code;
  }
}

// Containment, stable paths, and findings ------------------------------------

function repositoryPath(workspaceRoot, absolutePath) {
  return path.relative(workspaceRoot, absolutePath).split(path.sep).join("/");
}

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function finding(code, findingPath, message, keyword = null, pointer = null) {
  return { code, path: findingPath, pointer, keyword, message, blocking: true };
}

function compareFindings(left, right) {
  return compareUnicodeCodePoints(
    [left.code, left.path ?? "", left.pointer ?? "", left.keyword ?? "", left.message ?? ""].join("\0"),
    [right.code, right.path ?? "", right.pointer ?? "", right.keyword ?? "", right.message ?? ""].join("\0"),
  );
}

const sortedUnique = (values) => [...new Set(values)].sort(compareUnicodeCodePoints);

// Directory-manifest-v1 -------------------------------------------------------

function collectDirectoryManifest({ workspaceRoot, directoryPath, include = [], onExcluded }) {
  if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
    throw new InventoryError(
      "DIRECTORY_MANIFEST_WORKSPACE_REQUIRED",
      "workspaceRoot is required for repository-relative directory manifests.",
    );
  }
  if (!Array.isArray(include)) throw new TypeError("include must be an array of exact paths.");
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const rootStat = fs.lstatSync(directoryPath);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new InventoryError(
      "DIRECTORY_MANIFEST_ROOT_INVALID",
      "Directory manifest root must be a real directory and never a symlink.",
    );
  }
  const realDirectory = fs.realpathSync(directoryPath);
  if (isOutside(realWorkspaceRoot, realDirectory)) {
    throw new InventoryError(
      "DIRECTORY_MANIFEST_ROOT_ESCAPED",
      "Directory manifest root must stay inside workspaceRoot.",
    );
  }
  const files = new Map();

  const addRegularFile = (absolutePath, explicit = false) => {
    const stablePath = repositoryPath(realWorkspaceRoot, absolutePath);
    if (explicit) {
      let cursor = realDirectory;
      for (const segment of path.relative(realDirectory, absolutePath).split(path.sep)) {
        cursor = path.join(cursor, segment);
        let componentStat;
        try {
          componentStat = fs.lstatSync(cursor);
        } catch (error) {
          throw new InventoryError(
            "DIRECTORY_MANIFEST_EXPLICIT_MISSING",
            `Explicitly included path must exist: ${stablePath}`,
            { cause: error },
          );
        }
        if (componentStat.isSymbolicLink()) {
          onExcluded?.("inventory_symlink_excluded", repositoryPath(realWorkspaceRoot, cursor));
          throw new InventoryError(
            "DIRECTORY_MANIFEST_EXPLICIT_SYMLINK",
            `Explicitly included path must not cross a symlink: ${stablePath}`,
          );
        }
      }
    }
    const stat = fs.lstatSync(absolutePath);
    if (stat.isSymbolicLink()) {
      onExcluded?.("inventory_symlink_excluded", stablePath);
      if (explicit) {
        throw new InventoryError(
          "DIRECTORY_MANIFEST_EXPLICIT_SYMLINK",
          `Explicitly included path must not be a symlink: ${stablePath}`,
        );
      }
      return;
    }
    if (!stat.isFile()) {
      if (explicit) {
        throw new InventoryError(
          "DIRECTORY_MANIFEST_EXPLICIT_NOT_FILE",
          `Explicitly included path must be a regular file: ${stablePath}`,
        );
      }
      return;
    }
    files.set(stablePath, sha256FileHex(absolutePath));
  };

  const visit = (directory) => {
    for (const name of fs.readdirSync(directory).sort(compareUnicodeCodePoints)) {
      const absolutePath = path.join(directory, name);
      const stat = fs.lstatSync(absolutePath);
      const stablePath = repositoryPath(realWorkspaceRoot, absolutePath);
      if (stat.isSymbolicLink()) {
        onExcluded?.("inventory_symlink_excluded", stablePath);
        continue;
      }
      if (stat.isDirectory()) {
        if (excludedDirectories.has(name) || name.endsWith(".cache")) {
          onExcluded?.("inventory_derived_directory_excluded", stablePath);
          continue;
        }
        visit(absolutePath);
        continue;
      }
      if (stat.isFile() && tempFilePattern.test(name)) {
        onExcluded?.("inventory_temp_file_excluded", stablePath);
        continue;
      }
      if (stat.isFile()) addRegularFile(absolutePath);
    }
  };
  visit(realDirectory);

  for (const requestedPath of include) {
    if (typeof requestedPath !== "string" || requestedPath.length === 0) {
      throw new InventoryError("DIRECTORY_MANIFEST_INCLUDE_INVALID", "Explicit include paths must be non-empty strings.");
    }
    const absolutePath = path.isAbsolute(requestedPath)
      ? path.normalize(requestedPath)
      : path.resolve(realDirectory, requestedPath);
    if (isOutside(realDirectory, absolutePath)) {
      throw new InventoryError(
        "DIRECTORY_MANIFEST_INCLUDE_ESCAPED",
        `Explicit include path escapes the directory manifest root: ${requestedPath}`,
      );
    }
    addRegularFile(absolutePath, true);
  }

  return [...files.entries()].sort(([left], [right]) => compareUnicodeCodePoints(left, right));
}

function hashDirectoryEntries(entries) {
  const hash = crypto.createHash("sha256");
  for (const [relativePath, sha256] of entries) {
    hash.update(relativePath, "utf8");
    hash.update("\0", "utf8");
    hash.update(sha256, "utf8");
    hash.update("\0", "utf8");
  }
  return hash.digest("hex");
}

export function hashDirectoryManifest({ workspaceRoot, directoryPath, include = [] }) {
  return hashDirectoryEntries(collectDirectoryManifest({
    workspaceRoot,
    directoryPath,
    include,
  }));
}

function decodeRelativePath(rawPath) {
  if (typeof rawPath !== "string" || rawPath.length === 0 || rawPath.includes("\0")) return null;
  let decoded = rawPath;
  try {
    for (let index = 0; index < 16; index += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
      if (index === 15) return null;
    }
  } catch {
    return null;
  }
  const posixPath = decoded.replaceAll("\\", "/").split("#", 1)[0];
  if (
    posixPath.length === 0 ||
    path.posix.isAbsolute(posixPath) ||
    path.win32.isAbsolute(posixPath) ||
    posixPath.split("/").includes("..")
  ) return null;
  return posixPath;
}

function resolveOwnerFile({ workspaceRoot, ownerPath, rawPath }) {
  const decodedPath = decodeRelativePath(rawPath);
  if (decodedPath === null) return null;
  const ownerDirectory = path.join(workspaceRoot, ...ownerPath.split("/"));
  const candidate = path.resolve(ownerDirectory, ...decodedPath.split("/"));
  if (isOutside(ownerDirectory, candidate) || isOutside(workspaceRoot, candidate)) return null;

  let cursor = ownerDirectory;
  for (const segment of decodedPath.split("/").filter((value) => value && value !== ".")) {
    cursor = path.join(cursor, segment);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return null;
      throw error;
    }
    if (stat.isSymbolicLink()) return null;
  }
  const stat = fs.lstatSync(candidate);
  if (!stat.isFile() && !stat.isDirectory()) return null;
  const realCandidate = fs.realpathSync(candidate);
  if (isOutside(ownerDirectory, realCandidate) || isOutside(workspaceRoot, realCandidate)) return null;
  return {
    absolutePath: realCandidate,
    repositoryPath: repositoryPath(workspaceRoot, realCandidate),
    decodedPath,
    kind: stat.isDirectory() ? "directory-manifest-v1" : "file",
  };
}

function resolveWorkspaceFile({ workspaceRoot, rawPath }) {
  const decodedPath = decodeRelativePath(rawPath);
  if (decodedPath === null) return null;
  const candidate = path.resolve(workspaceRoot, ...decodedPath.split("/"));
  if (isOutside(workspaceRoot, candidate)) return null;
  let cursor = workspaceRoot;
  for (const segment of decodedPath.split("/").filter((value) => value && value !== ".")) {
    cursor = path.join(cursor, segment);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return null;
      throw error;
    }
    if (stat.isSymbolicLink()) return null;
  }
  const stat = fs.lstatSync(candidate);
  if (!stat.isFile() && !stat.isDirectory()) return null;
  const realCandidate = fs.realpathSync(candidate);
  if (isOutside(workspaceRoot, realCandidate)) return null;
  return {
    absolutePath: realCandidate,
    repositoryPath: repositoryPath(workspaceRoot, realCandidate),
    decodedPath,
    kind: stat.isDirectory() ? "directory-manifest-v1" : "file",
  };
}

function resolveManifestAsset({ workspaceRoot, ownerPath, manifestPath, rawPath }) {
  if (typeof rawPath !== "string") return null;
  const withoutFragment = rawPath.split("#", 1)[0];
  if (/^(?:projects|shared|docs)\//u.test(withoutFragment)) {
    return resolveWorkspaceFile({ workspaceRoot, rawPath: withoutFragment });
  }
  if (withoutFragment.startsWith("./") || withoutFragment.startsWith("../")) {
    const candidate = path.resolve(path.dirname(manifestPath), withoutFragment);
    if (isOutside(workspaceRoot, candidate)) return null;
    return resolveWorkspaceFile({
      workspaceRoot,
      rawPath: repositoryPath(workspaceRoot, candidate),
    });
  }
  return resolveOwnerFile({ workspaceRoot, ownerPath, rawPath: withoutFragment });
}

// Static declarations and imports -------------------------------------------

function analyzeStaticImports({ filePath, workspaceRoot, currentPaths, previousPaths }) {
  const source = fs.readFileSync(filePath, "utf8");
  const resolvedImports = [];
  const issues = [];
  let importCount = 0;
  for (const match of source.matchAll(staticImportPattern)) {
    importCount += 1;
    const specifier = match[1];
    if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
      issues.push("launch_import_non_local");
      continue;
    }
    const candidate = path.resolve(path.dirname(filePath), specifier);
    if (isOutside(workspaceRoot, candidate)) {
      issues.push("launch_import_unresolved");
      continue;
    }
    const resolved = resolveWorkspaceFile({
      workspaceRoot,
      rawPath: repositoryPath(workspaceRoot, candidate),
    });
    if (resolved?.kind !== "file") {
      issues.push("launch_import_unresolved");
      continue;
    }
    resolvedImports.push(resolved.repositoryPath);
    if (previousPaths.includes(resolved.repositoryPath)) continue;
    issues.push(
      currentPaths.includes(resolved.repositoryPath) || resolved.repositoryPath.startsWith("shared/")
        ? "launch_import_current_or_shared"
        : "launch_import_not_exact_previous",
    );
  }
  const staticLocalImports = [...new Set(resolvedImports)].sort(compareUnicodeCodePoints);
  const staticImportIssues = [...new Set(issues)].sort(compareUnicodeCodePoints);
  return {
    staticLocalImports,
    staticImportIssues,
    staticImportsExactPrevious:
      importCount > 0 &&
      staticImportIssues.length === 0 &&
      staticLocalImports.length === importCount,
  };
}

function literalAssetCandidates(sourceText) {
  const candidates = [];
  for (const match of sourceText.matchAll(pathLiteralPattern)) {
    const value = match[1].trim();
    if (value.length > 0) candidates.push(value);
  }
  return [...new Set(candidates)].sort(compareUnicodeCodePoints);
}

function unresolvedAssetTemplates(sourceText) {
  return [...new Set(
    [...sourceText.matchAll(pathTemplatePattern)]
      .map((match) => match[1])
      .filter((value) => value.includes("${")),
  )].sort(compareUnicodeCodePoints);
}

function roleForPath(targetPath, currentPaths, previousPaths) {
  const covers = (declaredPath) =>
    targetPath === declaredPath ||
    targetPath.startsWith(`${path.posix.dirname(declaredPath)}/`) ||
    declaredPath.startsWith(`${targetPath}/`);
  const current = currentPaths.some(covers);
  const previous = previousPaths.some(covers);
  if (current && previous) return "ambiguous";
  if (current) return "current";
  if (previous) return "previous";
  return "undeclared";
}

function listBoundedDirectory({ workspaceRoot, directoryPath, findings }) {
  let stat;
  try {
    stat = fs.lstatSync(directoryPath);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return [];
    throw error;
  }
  if (stat.isSymbolicLink()) {
    findings.push(finding(
      "inventory_symlink_excluded",
      repositoryPath(workspaceRoot, directoryPath),
      "Inventory never follows symbolic links.",
      "symlink",
    ));
    return [];
  }
  if (!stat.isDirectory()) return [];
  return fs.readdirSync(directoryPath).sort(compareUnicodeCodePoints);
}

// Absorbing production-owner claims -----------------------------------------

function mergeOwnerClaim(existing, productionId, classification) {
  const newClaimants = ["shared", "ambiguous"].includes(productionId) ? [] : [productionId];
  existing.claimantProductionIds = sortedUnique([
    ...existing.claimantProductionIds,
    ...newClaimants,
  ]);
  if (existing.claimantProductionIds.length > 1) {
    existing.productionId = "ambiguous";
    existing.classification = null;
    existing.inputTypes.push("owner-claim-ambiguous");
    return;
  }
  if (existing.claimantProductionIds.length === 1) {
    existing.productionId = existing.claimantProductionIds[0];
    if (productionId === existing.productionId) existing.classification = classification;
    return;
  }
  existing.productionId = "shared";
}

// Bounded workspace orchestration -------------------------------------------

export function inventoryWorkspace({ workspaceRoot }) {
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const videoSchemaPath = path.join(realWorkspaceRoot, "shared/video/video.schema.json");
  const inputsByPath = new Map();
  const findings = [];
  const productions = [];

  const addInput = ({
    absolutePath,
    productionId = "shared",
    inputType,
    classification = null,
    ownerRole = "shared",
    staticImports = [],
    staticImportIssues = [],
    staticImportsExactPrevious = false,
    directoryIncludes = [],
  }) => {
    const stat = fs.lstatSync(absolutePath);
    if (stat.isSymbolicLink()) {
      findings.push(finding(
        "inventory_symlink_excluded",
        repositoryPath(realWorkspaceRoot, absolutePath),
        "Inventory never follows symbolic links.",
        "symlink",
      ));
      return;
    }
    const inputPath = repositoryPath(realWorkspaceRoot, absolutePath);
    const kind = stat.isDirectory() ? "directory-manifest-v1" : "file";
    const sha256 = kind === "file"
      ? sha256FileHex(absolutePath)
      : (() => {
          const excluded = [];
          const entries = collectDirectoryManifest({
            workspaceRoot: realWorkspaceRoot,
            directoryPath: absolutePath,
            include: directoryIncludes,
            onExcluded: (code, excludedPath) => excluded.push([code, excludedPath]),
          });
          for (const [code, excludedPath] of excluded) {
            findings.push(finding(
              code,
              excludedPath,
              code === "inventory_symlink_excluded"
                ? "Inventory never follows symbolic links."
                : code === "inventory_temp_file_excluded"
                  ? "Temporary files are excluded by the directory-manifest-v1 rule."
                  : "Derived directories are excluded by the directory-manifest-v1 rule.",
              code === "inventory_symlink_excluded" ? "symlink" : "exclusion-rule",
            ));
          }
          return hashDirectoryEntries(entries);
        })();
    const existing = inputsByPath.get(inputPath);
    if (existing) {
      if (existing.kind !== kind || existing.sha256 !== sha256) {
        throw new InventoryError("INVENTORY_INPUT_CONFLICT", `Conflicting inventory claims for ${inputPath}.`);
      }
      mergeOwnerClaim(existing, productionId, classification);
      existing.inputTypes = sortedUnique([...existing.inputTypes, inputType]);
      existing.ownerRoles = sortedUnique([...existing.ownerRoles, ownerRole]);
      existing.staticLocalImports = sortedUnique([...existing.staticLocalImports, ...staticImports]);
      existing.staticImportIssues = sortedUnique([...existing.staticImportIssues, ...staticImportIssues]);
      if (inputType === "production-house-launch") {
        existing.staticImportsExactPrevious = staticImportsExactPrevious;
      }
      return;
    }
    inputsByPath.set(inputPath, {
      path: inputPath,
      kind,
      sha256,
      productionId,
      inputTypes: [inputType],
      classification,
      claimantProductionIds: ["shared", "ambiguous"].includes(productionId) ? [] : [productionId],
      ownerRoles: [ownerRole],
      staticLocalImports: [...staticImports].sort(compareUnicodeCodePoints),
      staticImportIssues: [...staticImportIssues].sort(compareUnicodeCodePoints),
      staticImportsExactPrevious,
    });
  };

  const visitedJsonManifests = new Set();
  const addDeclaredJsonAssets = ({
    manifestPath,
    ownerPath,
    productionId,
    classification,
    ownerRole,
    claimPaths = null,
    onAsset = null,
  }) => {
    const realManifestPath = fs.realpathSync(manifestPath);
    const visitKey = `${productionId}\0${ownerRole}\0${realManifestPath}`;
    if (visitedJsonManifests.has(visitKey)) return;
    visitedJsonManifests.add(visitKey);

    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(realManifestPath, "utf8"));
    } catch {
      return;
    }
    const declaredValues = [];
    const collectArtifactStrings = (value) => {
      if (typeof value === "string") {
        declaredValues.push(value);
      } else if (Array.isArray(value)) {
        for (const item of value) collectArtifactStrings(item);
      } else if (value && typeof value === "object") {
        for (const child of Object.values(value)) collectArtifactStrings(child);
      }
    };
    const visit = (value, key = null) => {
      if (typeof value === "string") {
        if (key !== null && (declaredPathKeys.has(key) || key.endsWith("Path"))) {
          declaredValues.push(value);
        }
        return;
      }
      if (Array.isArray(value)) {
        for (const item of value) visit(item, key);
        return;
      }
      if (!value || typeof value !== "object") return;
      for (const [childKey, childValue] of Object.entries(value)) {
        if (childKey === "artifacts") collectArtifactStrings(childValue);
        else visit(childValue, childKey);
      }
    };
    visit(manifest);

    for (const rawPath of [...new Set(declaredValues)].sort(compareUnicodeCodePoints)) {
      const asset = resolveManifestAsset({
        workspaceRoot: realWorkspaceRoot,
        ownerPath,
        manifestPath: realManifestPath,
        rawPath,
      });
      if (asset?.kind !== "file") continue;
      addInput({
        absolutePath: asset.absolutePath,
        productionId,
        inputType: "manifest-declared-asset",
        classification,
        ownerRole,
      });
      claimPaths?.push(asset.repositoryPath);
      onAsset?.(asset);
      if (asset.absolutePath.endsWith(".json")) {
        addDeclaredJsonAssets({
          manifestPath: asset.absolutePath,
          ownerPath,
          productionId,
          classification,
          ownerRole,
          claimPaths,
          onAsset,
        });
      }
    }
  };

  const addExistingSharedFile = (relativePath, inputType = "shared-contract") => {
    const resolved = resolveWorkspaceFile({ workspaceRoot: realWorkspaceRoot, rawPath: relativePath });
    if (resolved?.kind !== "file") return null;
    addInput({ absolutePath: resolved.absolutePath, inputType });
    return resolved.absolutePath;
  };

  for (const relativePath of [
    "shared/video/video.schema.json",
    "shared/video/style-registry.schema.json",
    "shared/video/style-registry.json",
    "shared/video/schemas/production-house/catalog.schema.json",
    "shared/video/schemas/production-house/graph.schema.json",
    "shared/video/schemas/production-house/migration-plan.schema.json",
  ]) addExistingSharedFile(relativePath);

  const styleRegistryPath = resolveWorkspaceFile({
    workspaceRoot: realWorkspaceRoot,
    rawPath: "shared/video/style-registry.json",
  })?.absolutePath;
  if (styleRegistryPath !== undefined) {
    try {
      const registry = JSON.parse(fs.readFileSync(styleRegistryPath, "utf8"));
      for (const style of Array.isArray(registry?.styles) ? registry.styles : []) {
        if (typeof style?.manifest !== "string") continue;
        const manifestPath = addExistingSharedFile(style.manifest, "shared-style-manifest");
        if (manifestPath !== null) {
          addDeclaredJsonAssets({
            manifestPath,
            ownerPath: ".",
            productionId: "shared",
            classification: null,
            ownerRole: "shared",
          });
        }
      }
    } catch {
      findings.push(finding(
        "shared_registry_invalid_json",
        "shared/video/style-registry.json",
        "Shared style registry could not be parsed for exact manifest declarations.",
        "parse",
      ));
    }
  }

  for (const descriptor of discoverVideoPassports({ workspaceRoot: realWorkspaceRoot })) {
    const classified = readAndClassifyPassport({
      workspaceRoot: realWorkspaceRoot,
      sourcePath: descriptor.passportPath,
      schema: videoSchemaPath,
    });
    const manifest = classified.manifest;
    const currentDeclarations = [];
    const previousDeclarations = [];
    const currentClaimPaths = [];
    const previousClaimPaths = [];

    const addDeclaration = (declaration, role, pointer) => {
      if (!declaration || typeof declaration !== "object" || Array.isArray(declaration)) return;
      const resolved = resolveOwnerFile({
        workspaceRoot: realWorkspaceRoot,
        ownerPath: descriptor.ownerPath,
        rawPath: declaration.path,
      });
      if (resolved === null) {
        findings.push(finding(
          "legacy_owner_declaration_unresolved",
          descriptor.ownerPath,
          "Declared Production House owner path is missing, invalid, escaped, or symlinked.",
          "owner-role",
          `${pointer}/path`,
        ));
        return;
      }
      (role === "current" ? currentDeclarations : previousDeclarations).push(resolved.repositoryPath);
      (role === "current" ? currentClaimPaths : previousClaimPaths).push(resolved.repositoryPath);
      addInput({
        absolutePath: resolved.absolutePath,
        productionId: descriptor.ownerPath,
        inputType: "declared-review-surface",
        classification: classified.classification,
        ownerRole: role,
      });

      for (const [key, value] of Object.entries(declaration)) {
        if (key === "path" || typeof value !== "string" || !/(?:Path|path)$/u.test(key)) continue;
        const asset = resolveOwnerFile({
          workspaceRoot: realWorkspaceRoot,
          ownerPath: descriptor.ownerPath,
          rawPath: value,
        });
        if (asset?.kind === "file") {
          (role === "current" ? currentClaimPaths : previousClaimPaths).push(asset.repositoryPath);
          addInput({
            absolutePath: asset.absolutePath,
            productionId: descriptor.ownerPath,
            inputType: "declared-review-asset",
            classification: classified.classification,
            ownerRole: role,
          });
        }
      }
    };

    if (manifest && typeof manifest === "object" && !Array.isArray(manifest)) {
      if (manifest.productionHouseReview !== undefined) {
        addDeclaration(manifest.productionHouseReview, "current", "/productionHouseReview");
      }
      if (manifest.previousProductionHouseReviews !== undefined && !Array.isArray(manifest.previousProductionHouseReviews)) {
        findings.push(finding(
          "legacy_owner_declarations_ambiguous",
          descriptor.passportPath,
          "previousProductionHouseReviews must be an array before owner roles can be compiled.",
          "type",
          "/previousProductionHouseReviews",
        ));
      }
      for (const [index, declaration] of (manifest.previousProductionHouseReviews ?? []).entries()) {
        addDeclaration(declaration, "previous", `/previousProductionHouseReviews/${index}`);
      }
    }

    addInput({
      absolutePath: path.join(realWorkspaceRoot, ...descriptor.passportPath.split("/")),
      productionId: descriptor.ownerPath,
      inputType: "passport",
      classification: classified.classification,
      ownerRole: "current",
    });

    const sourcePath = path.join(realWorkspaceRoot, ...descriptor.ownerPath.split("/"), "source");
    for (const name of listBoundedDirectory({
      workspaceRoot: realWorkspaceRoot,
      directoryPath: sourcePath,
      findings,
    })) {
        if (!name.startsWith("production-house-")) continue;
        const absolutePath = path.join(sourcePath, name);
        const stat = fs.lstatSync(absolutePath);
        if (stat.isSymbolicLink()) {
          findings.push(finding(
            "inventory_symlink_excluded",
            repositoryPath(realWorkspaceRoot, absolutePath),
            "Inventory never follows symbolic links.",
            "symlink",
          ));
          continue;
        }
        if (!stat.isDirectory()) continue;
        const inputPath = repositoryPath(realWorkspaceRoot, absolutePath);
        const directoryIncludes = [];

        for (const moduleName of fs.readdirSync(absolutePath).sort(compareUnicodeCodePoints)) {
          if (!/(?:manifest|registry)\.mjs$/u.test(moduleName)) continue;
          const modulePath = path.join(absolutePath, moduleName);
          const moduleStat = fs.lstatSync(modulePath);
          if (moduleStat.isSymbolicLink() || !moduleStat.isFile()) continue;
          const moduleSource = fs.readFileSync(modulePath, "utf8");
          const moduleRole = roleForPath(inputPath, currentClaimPaths, previousClaimPaths);
          if (unresolvedAssetTemplates(moduleSource).length > 0) {
            findings.push(finding(
              "manifest_asset_template_unresolved",
              repositoryPath(realWorkspaceRoot, modulePath),
              "Manifest asset template is not an exact static path and no siblings were inventoried.",
              "static-template",
            ));
          }
          for (const rawAssetPath of literalAssetCandidates(moduleSource)) {
            const asset = resolveManifestAsset({
              workspaceRoot: realWorkspaceRoot,
              ownerPath: descriptor.ownerPath,
              manifestPath: modulePath,
              rawPath: rawAssetPath,
            });
            if (asset?.kind !== "file") continue;
            addInput({
              absolutePath: asset.absolutePath,
              productionId: descriptor.ownerPath,
              inputType: "manifest-declared-asset",
              classification: classified.classification,
              ownerRole: moduleRole,
            });
            (moduleRole === "current" ? currentClaimPaths : moduleRole === "previous" ? previousClaimPaths : [])
              .push(asset.repositoryPath);
            if (!isOutside(absolutePath, asset.absolutePath)) {
              directoryIncludes.push(path.relative(absolutePath, asset.absolutePath));
            }
            if (asset.absolutePath.endsWith(".json")) {
              addDeclaredJsonAssets({
                manifestPath: asset.absolutePath,
                ownerPath: descriptor.ownerPath,
                productionId: descriptor.ownerPath,
                classification: classified.classification,
                ownerRole: moduleRole,
                claimPaths: moduleRole === "current"
                  ? currentClaimPaths
                  : moduleRole === "previous"
                    ? previousClaimPaths
                    : null,
                onAsset: (declaredAsset) => {
                  if (!isOutside(absolutePath, declaredAsset.absolutePath)) {
                    directoryIncludes.push(path.relative(absolutePath, declaredAsset.absolutePath));
                  }
                },
              });
            }
          }
        }
        addInput({
          absolutePath,
          productionId: descriptor.ownerPath,
          inputType: "production-house-directory",
          classification: classified.classification,
          ownerRole: roleForPath(inputPath, currentClaimPaths, previousClaimPaths),
          directoryIncludes: sortedUnique(directoryIncludes),
        });
    }

    const toolsPath = path.join(sourcePath, "tools");
    for (const name of listBoundedDirectory({
      workspaceRoot: realWorkspaceRoot,
      directoryPath: toolsPath,
      findings,
    })) {
        if (!name.endsWith(".mjs") || !name.toLowerCase().includes("production-house")) continue;
        const absolutePath = path.join(toolsPath, name);
        const stat = fs.lstatSync(absolutePath);
        if (stat.isSymbolicLink() || !stat.isFile()) continue;
        const importAnalysis = analyzeStaticImports({
          filePath: absolutePath,
          workspaceRoot: realWorkspaceRoot,
          currentPaths: currentDeclarations,
          previousPaths: previousDeclarations,
        });
        const inputPath = repositoryPath(realWorkspaceRoot, absolutePath);
        for (const issueCode of importAnalysis.staticImportIssues) {
          findings.push(finding(
            issueCode,
            inputPath,
            issueCode === "launch_import_unresolved"
              ? "A static local import is missing, escaped, symlinked, or not a regular file."
              : issueCode === "launch_import_non_local"
                ? "A non-local static import prevents exclusive previous-owner tombstone proof."
                : issueCode === "launch_import_current_or_shared"
                  ? "A current/shared import prevents exclusive previous-owner tombstone proof."
                  : "A resolved static import is not the exact previous owner declaration.",
            "static-import",
          ));
        }
        addInput({
          absolutePath,
          productionId: descriptor.ownerPath,
          inputType: "production-house-launch",
          classification: classified.classification,
          ownerRole: importAnalysis.staticImportsExactPrevious ? "previous" : "undeclared",
          staticImports: importAnalysis.staticLocalImports,
          staticImportIssues: importAnalysis.staticImportIssues,
          staticImportsExactPrevious: importAnalysis.staticImportsExactPrevious,
        });
    }

    const qaPath = path.join(sourcePath, "qa");
    for (const name of listBoundedDirectory({
      workspaceRoot: realWorkspaceRoot,
      directoryPath: qaPath,
      findings,
    })) {
        if (!name.toLowerCase().includes("production-house")) continue;
        const directoryPath = path.join(qaPath, name);
        const directoryStat = fs.lstatSync(directoryPath);
        if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) continue;
        for (const receiptName of fs.readdirSync(directoryPath).sort(compareUnicodeCodePoints)) {
          const receiptPath = path.join(directoryPath, receiptName);
          const receiptStat = fs.lstatSync(receiptPath);
          if (receiptStat.isSymbolicLink() || !receiptStat.isFile()) continue;
          const inputPath = repositoryPath(realWorkspaceRoot, receiptPath);
          addInput({
            absolutePath: receiptPath,
            productionId: descriptor.ownerPath,
            inputType: "production-house-receipt",
            classification: classified.classification,
            ownerRole: roleForPath(inputPath, currentClaimPaths, previousClaimPaths),
          });
        }
    }

    productions.push({
      productionId: descriptor.ownerPath,
      ownerPath: descriptor.ownerPath,
      passportPath: descriptor.passportPath,
      classification: classified.classification,
      currentOwnerPaths: sortedUnique(currentDeclarations),
      previousOwnerPaths: sortedUnique(previousDeclarations),
    });
  }

  const inputs = [...inputsByPath.values()].sort((left, right) => compareUnicodeCodePoints(left.path, right.path));
  return {
    schemaVersion: 1,
    authoritative: false,
    workspaceRoot: realWorkspaceRoot,
    inputs,
    productions: productions.sort((left, right) => compareUnicodeCodePoints(left.productionId, right.productionId)),
    findings: findings.sort(compareFindings),
  };
}
