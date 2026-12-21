import fs from "node:fs";
import path from "node:path";
import { adaptDeclaredReviewSurface } from "../adapters/legacy-ph-surface.mjs";
import { sha256FileHex } from "../lib/hash.mjs";
import { resolveContained } from "../lib/paths.mjs";
import { compileSchema } from "../lib/schema.mjs";
import { adaptPassport, readAndClassifyPassport } from "./passport.mjs";
import { compareUnicodeCodePoints, discoverVideoPassports } from "./discover.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");
const videoSchemaPath = path.join(repositoryRoot, "shared/video/video.schema.json");
const catalogSchemaPath = path.join(
  repositoryRoot,
  "shared/video/schemas/production-house/catalog.schema.json",
);
const skippedDirectories = new Set([
  "_archive",
  "footage",
  "node_modules",
  "output",
  "voice",
]);
const sha256Pattern = /^[a-f0-9]{64}$/u;

function sortedUnique(values) {
  return [...new Set(values)].sort(compareUnicodeCodePoints);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function repositoryPath(workspaceRoot, absolutePath) {
  return path.relative(workspaceRoot, absolutePath).split(path.sep).join("/");
}

function makeFinding({ code, path: findingPath = null, pointer = null, keyword = null, message = null }) {
  return {
    code,
    path: findingPath,
    pointer,
    keyword,
    message,
    blocking: true,
  };
}

function compareFindings(left, right) {
  return compareUnicodeCodePoints(
    [left.code, left.path ?? "", left.pointer ?? "", left.keyword ?? "", left.message ?? ""].join("\0"),
    [right.code, right.path ?? "", right.pointer ?? "", right.keyword ?? "", right.message ?? ""].join("\0"),
  );
}

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function canonicalizeDeclaredPath(rawPath) {
  let decodedPath = rawPath;
  try {
    for (let index = 0; index < 16; index += 1) {
      const nextPath = decodeURIComponent(decodedPath);
      if (nextPath === decodedPath) {
        const posixPath = decodedPath.replaceAll("\\", "/");
        if (posixPath.includes("\0")) {
          return { code: "review_surface_target_invalid_path", path: posixPath };
        }
        if (path.posix.isAbsolute(posixPath) || path.win32.isAbsolute(posixPath)) {
          return { code: "review_surface_target_escaped", path: posixPath };
        }
        const rawSegments = posixPath.split("/");
        if (rawSegments.includes("..")) {
          return { code: "review_surface_target_escaped", path: posixPath };
        }
        const segments = rawSegments.filter((segment) => segment.length > 0 && segment !== ".");
        return {
          code: null,
          path: segments.length === 0 ? "." : segments.join("/"),
          segments,
        };
      }
      decodedPath = nextPath;
    }
  } catch {
    return { code: "review_surface_target_invalid_encoding", path: rawPath.replaceAll("\\", "/") };
  }
  return { code: "review_surface_target_invalid_encoding", path: rawPath.replaceAll("\\", "/") };
}

function resolveDeclaredReviewTarget({
  workspaceRoot,
  ownerPath,
  declaration,
  role,
  pointer,
}) {
  if (!isPlainObject(declaration) || typeof declaration.path !== "string" || declaration.path.length === 0) {
    return {
      surface: null,
      coveragePath: null,
      finding: makeFinding({
        code: "review_surface_declaration_invalid",
        path: ownerPath,
        pointer,
        keyword: "path",
        message: "A declared review surface must provide a non-empty relative path.",
      }),
    };
  }

  const canonical = canonicalizeDeclaredPath(declaration.path);
  const canonicalRepositoryPath = `${ownerPath}/${canonical.path}`;
  if (canonical.code !== null) {
    return {
      surface: null,
      coveragePath: null,
      finding: makeFinding({
        code: canonical.code,
        path: canonicalRepositoryPath,
        pointer: `${pointer}/path`,
        keyword:
          canonical.code === "review_surface_target_invalid_encoding" ? "encoding" : "containment",
        message:
          canonical.code === "review_surface_target_invalid_encoding"
            ? "Declared review target has invalid or excessive URL encoding."
            : "Declared review target escapes its production owner.",
      }),
    };
  }

  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const realOwnerDirectory = resolveContained(realWorkspaceRoot, ownerPath);
  if (isOutside(realWorkspaceRoot, realOwnerDirectory)) {
    return {
      surface: null,
      coveragePath: null,
      finding: makeFinding({
        code: "review_surface_target_escaped",
        path: canonicalRepositoryPath,
        pointer: `${pointer}/path`,
        keyword: "containment",
        message: "Production owner is not repository-contained.",
      }),
    };
  }

  const lexicalTargetPath = path.resolve(realOwnerDirectory, ...canonical.segments);
  if (
    isOutside(realOwnerDirectory, lexicalTargetPath) ||
    isOutside(realWorkspaceRoot, lexicalTargetPath)
  ) {
    return {
      surface: null,
      coveragePath: null,
      finding: makeFinding({
        code: "review_surface_target_escaped",
        path: canonicalRepositoryPath,
        pointer: `${pointer}/path`,
        keyword: "containment",
        message: "Declared review target escapes its production owner.",
      }),
    };
  }

  let cursor = realOwnerDirectory;
  let targetStat = fs.lstatSync(realOwnerDirectory);
  for (const [index, segment] of canonical.segments.entries()) {
    cursor = path.join(cursor, segment);
    try {
      targetStat = fs.lstatSync(cursor);
    } catch (error) {
      if (error?.code !== "ENOENT" && error?.code !== "ENOTDIR") throw error;
      return {
        surface: null,
        coveragePath: canonicalRepositoryPath,
        finding: makeFinding({
          code: "review_surface_target_missing",
          path: canonicalRepositoryPath,
          pointer: `${pointer}/path`,
          keyword: "containment",
          message: "Declared review target does not exist.",
        }),
      };
    }
    if (targetStat.isSymbolicLink()) {
      return {
        surface: null,
        coveragePath: canonicalRepositoryPath,
        finding: makeFinding({
          code: "review_surface_target_symlinked",
          path: canonicalRepositoryPath,
          pointer: `${pointer}/path`,
          keyword: "symlink",
          message: "Declared review targets and their parent paths must not be symbolic links.",
        }),
      };
    }
    if (index < canonical.segments.length - 1 && !targetStat.isDirectory()) {
      return {
        surface: null,
        coveragePath: canonicalRepositoryPath,
        finding: makeFinding({
          code: "review_surface_target_not_file",
          path: canonicalRepositoryPath,
          pointer: `${pointer}/path`,
          keyword: "type",
          message: "Every declared review target parent must be a real directory.",
        }),
      };
    }
  }

  if (!targetStat.isFile()) {
    return {
      surface: null,
      coveragePath: canonicalRepositoryPath,
      finding: makeFinding({
        code: "review_surface_target_not_file",
        path: canonicalRepositoryPath,
        pointer: `${pointer}/path`,
        keyword: "type",
        message: "Declared review target must be one exact regular file.",
      }),
    };
  }

  const realTargetPath = fs.realpathSync(lexicalTargetPath);
  if (
    isOutside(realOwnerDirectory, realTargetPath) ||
    isOutside(realWorkspaceRoot, realTargetPath)
  ) {
    return {
      surface: null,
      coveragePath: null,
      finding: makeFinding({
        code: "review_surface_target_escaped",
        path: canonicalRepositoryPath,
        pointer: `${pointer}/path`,
        keyword: "containment",
        message: "Declared review target escapes its production owner.",
      }),
    };
  }

  if (
    declaration.sourceVideoSha256 !== undefined &&
    declaration.sourceVideoSha256 !== null &&
    (typeof declaration.sourceVideoSha256 !== "string" ||
      !sha256Pattern.test(declaration.sourceVideoSha256))
  ) {
    return {
      surface: null,
      coveragePath: canonicalRepositoryPath,
      finding: makeFinding({
        code: "review_surface_source_hash_invalid",
        path: canonicalRepositoryPath,
        pointer: `${pointer}/sourceVideoSha256`,
        keyword: "pattern",
        message: "Declared sourceVideoSha256 must be a bare lowercase SHA-256 digest.",
      }),
    };
  }

  const adapted = adaptDeclaredReviewSurface({
    declaration: { ...declaration, path: canonical.path },
    role,
    ownerPath,
    pathSha256: sha256FileHex(realTargetPath),
  });
  if (adapted.surfacePointer === null) {
    return {
      surface: null,
      coveragePath: canonicalRepositoryPath,
      finding: adapted.findings[0],
    };
  }

  return {
    finding: null,
    coveragePath: canonicalRepositoryPath,
    surface: adapted.surfacePointer,
  };
}

function declaredReviewSurfaces({ workspaceRoot, ownerPath, manifest }) {
  if (!isPlainObject(manifest)) return { surfaces: [], findings: [], declaredPaths: [] };

  const entries = [];
  if (manifest.productionHouseReview !== undefined && manifest.productionHouseReview !== null) {
    entries.push({
      declaration: manifest.productionHouseReview,
      role: "current",
      pointer: "/productionHouseReview",
    });
  }

  const findings = [];
  if (
    manifest.previousProductionHouseReviews !== undefined &&
    manifest.previousProductionHouseReviews !== null &&
    !Array.isArray(manifest.previousProductionHouseReviews)
  ) {
    findings.push(
      makeFinding({
        code: "review_surface_declarations_invalid",
        path: `${ownerPath}/video.json`,
        pointer: "/previousProductionHouseReviews",
        keyword: "type",
        message: "previousProductionHouseReviews must be an array when declared.",
      }),
    );
  } else {
    for (const [index, declaration] of (manifest.previousProductionHouseReviews ?? []).entries()) {
      entries.push({
        declaration,
        role: "previous",
        pointer: `/previousProductionHouseReviews/${index}`,
      });
    }
  }

  const surfaces = [];
  const declaredPaths = [];
  for (const entry of entries) {
    const result = resolveDeclaredReviewTarget({ workspaceRoot, ownerPath, ...entry });
    if (result.coveragePath !== null) declaredPaths.push(result.coveragePath);
    if (result.surface !== null) surfaces.push(result.surface);
    if (result.finding !== null) findings.push(result.finding);
  }

  return {
    surfaces,
    findings: findings.sort(compareFindings),
    declaredPaths: sortedUnique(declaredPaths),
  };
}

function findPhLikePaths({ workspaceRoot, ownerPath }) {
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const ownerDirectory = resolveContained(realWorkspaceRoot, ownerPath);
  const candidates = [];

  const hasDirectPassport = (directoryPath) => {
    try {
      const stat = fs.lstatSync(path.join(directoryPath, "video.json"));
      return !stat.isSymbolicLink() && stat.isFile();
    } catch (error) {
      if (error?.code === "ENOENT") return false;
      throw error;
    }
  };

  const visit = (directoryPath, root = false) => {
    if (!root && hasDirectPassport(directoryPath)) return;
    for (const name of fs.readdirSync(directoryPath).sort(compareUnicodeCodePoints)) {
      if (name === "video.json") continue;
      const absolutePath = path.join(directoryPath, name);
      const stat = fs.lstatSync(absolutePath);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory() && (name.startsWith(".") || skippedDirectories.has(name))) continue;

      const relativePath = repositoryPath(realWorkspaceRoot, absolutePath);
      if (name.toLowerCase().includes("production-house")) {
        candidates.push(relativePath);
        continue;
      }
      if (stat.isDirectory()) visit(absolutePath);
    }
  };

  visit(ownerDirectory, true);
  return sortedUnique(candidates);
}

function isCoveredByDeclaration(candidatePath, declaredPath) {
  return (
    candidatePath === declaredPath ||
    declaredPath.startsWith(`${candidatePath}/`) ||
    candidatePath.startsWith(`${declaredPath}/`)
  );
}

function undeclaredReviewFindings({ workspaceRoot, ownerPath, declaredPaths }) {
  return findPhLikePaths({ workspaceRoot, ownerPath })
    .filter(
      (candidatePath) =>
        !declaredPaths.some((declaredPath) => isCoveredByDeclaration(candidatePath, declaredPath)),
    )
    .map((candidatePath) =>
      makeFinding({
        code: "legacy_owner_role_undeclared",
        path: candidatePath,
        pointer: null,
        keyword: "owner-role",
        message: "PH-like path has no current or previous owner declaration and is not an active claim.",
      }),
    );
}

function buildProductionSummary({ workspaceRoot, descriptor }) {
  const classified = readAndClassifyPassport({
    workspaceRoot,
    sourcePath: descriptor.passportPath,
    schema: videoSchemaPath,
  });
  const adapted = adaptPassport(classified);
  const declared = declaredReviewSurfaces({
    workspaceRoot,
    ownerPath: descriptor.ownerPath,
    manifest: classified.manifest,
  });
  const findings = [
    ...classified.findings,
    ...declared.findings,
    ...undeclaredReviewFindings({
      workspaceRoot,
      ownerPath: descriptor.ownerPath,
      declaredPaths: declared.declaredPaths,
    }),
  ].sort(compareFindings);

  if (adapted.production === null) {
    return {
      productionId: descriptor.ownerPath,
      slug: null,
      title: null,
      ownerPath: descriptor.ownerPath,
      passportPath: descriptor.passportPath,
      passportSha256: classified.sourceSha256,
      classification: classified.classification,
      status: null,
      engine: null,
      variants: [],
      reviewSurfaces: [],
      findings,
      limitations: sortedUnique(classified.limitations),
      authoritative: false,
    };
  }

  const manifestEngine =
    isPlainObject(classified.manifest) && typeof classified.manifest.engine === "string"
      ? classified.manifest.engine
      : null;
  return {
    productionId: adapted.production.id,
    slug: adapted.production.slug,
    title: adapted.production.title,
    ownerPath: descriptor.ownerPath,
    passportPath: descriptor.passportPath,
    passportSha256: classified.sourceSha256,
    classification: classified.classification,
    status: adapted.production.status,
    engine: manifestEngine ?? adapted.variants.find(({ engine }) => engine !== null)?.engine ?? null,
    variants: adapted.variants,
    reviewSurfaces: declared.surfaces,
    findings,
    limitations: sortedUnique(classified.limitations),
    authoritative: false,
  };
}

export function buildCatalog({ workspaceRoot, generatedAt }) {
  if (typeof generatedAt !== "string" || generatedAt.length === 0) {
    throw new TypeError("generatedAt must be a non-empty receipt timestamp string.");
  }

  const productions = discoverVideoPassports({ workspaceRoot })
    .map((descriptor) => buildProductionSummary({ workspaceRoot, descriptor }))
    .sort((left, right) => compareUnicodeCodePoints(left.productionId, right.productionId));
  const catalog = {
    schemaVersion: 1,
    generatedAt,
    authoritative: false,
    productions,
    findings: productions.flatMap(({ findings }) => findings).sort(compareFindings),
  };

  const validateCatalog = compileSchema(catalogSchemaPath);
  if (!validateCatalog(catalog)) {
    const error = new Error("Built Production House catalog violates the reviewed catalog schema.");
    error.code = "CATALOG_SCHEMA_INVALID";
    error.validationErrors = structuredClone(validateCatalog.errors ?? []);
    throw error;
  }
  return catalog;
}
