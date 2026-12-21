import path from "node:path";

const sha256Pattern = /^[a-f0-9]{64}$/u;
const declaredAdapter = { id: "media-forge.declared-ph-surface", version: "1.0.0" };
const legacyAdapter = { id: "media-forge.legacy-ph-surface", version: "1.0.0" };

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isSha256(value) {
  return typeof value === "string" && sha256Pattern.test(value);
}

function isCanonicalRelativePath(value) {
  if (!isNonEmptyString(value) || value.includes("\\") || value.includes("\0")) return false;
  if (path.posix.isAbsolute(value) || path.win32.isAbsolute(value)) return false;
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return false;
  }
  if (decoded !== value) return false;
  const segments = value.split("/");
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}

function makeFinding({ code, sourcePath = null, pointer, keyword, message }) {
  return {
    code,
    path: isNonEmptyString(sourcePath) ? sourcePath : null,
    pointer,
    keyword,
    message,
    blocking: true,
  };
}

function invalidDeclared(pointer, keyword, message, ownerPath) {
  return makeFinding({
    code: "review_surface_pointer_invalid",
    sourcePath: ownerPath,
    pointer,
    keyword,
    message,
  });
}

export function adaptDeclaredReviewSurface(request) {
  const { declaration, role, ownerPath, pathSha256 } = isPlainObject(request) ? request : {};
  const findings = [];
  if (!isPlainObject(declaration)) {
    findings.push(invalidDeclared("", "type", "Review surface declaration must be a plain object.", ownerPath));
  } else {
    if (!isCanonicalRelativePath(declaration.path)) {
      findings.push(
        invalidDeclared(
          "/path",
          "format",
          "Review surface path must be one canonical owner-relative path.",
          ownerPath,
        ),
      );
    }
    if (
      declaration.sourceVideoSha256 !== undefined &&
      declaration.sourceVideoSha256 !== null &&
      !isSha256(declaration.sourceVideoSha256)
    ) {
      findings.push(
        invalidDeclared(
          "/sourceVideoSha256",
          "pattern",
          "sourceVideoSha256 must be a bare lowercase SHA-256 digest.",
          ownerPath,
        ),
      );
    }
    for (const field of ["batchId", "status"]) {
      if (
        declaration[field] !== undefined &&
        declaration[field] !== null &&
        typeof declaration[field] !== "string"
      ) {
        findings.push(
          invalidDeclared(
            `/${field}`,
            "type",
            `${field} must be a string or null.`,
            ownerPath,
          ),
        );
      }
    }
  }
  if (role !== "current" && role !== "previous") {
    findings.push(invalidDeclared("/role", "enum", "Review surface role is unsupported.", ownerPath));
  }
  if (!isCanonicalRelativePath(ownerPath)) {
    findings.push(invalidDeclared("/ownerPath", "format", "Owner path must be canonical and relative.", ownerPath));
  }
  if (!isSha256(pathSha256)) {
    findings.push(
      invalidDeclared("/pathSha256", "pattern", "pathSha256 must be a bare lowercase SHA-256 digest.", ownerPath),
    );
  }

  if (findings.length > 0) {
    return {
      authoritative: false,
      surfacePointer: null,
      findings,
      adapter: { ...declaredAdapter },
    };
  }

  const batchId = typeof declaration.batchId === "string" ? declaration.batchId : null;
  const status = typeof declaration.status === "string" ? declaration.status : null;
  const sourceVideoSha256 = isSha256(declaration.sourceVideoSha256)
    ? declaration.sourceVideoSha256
    : null;
  const limitations = ["pointer_only_non_authoritative"];
  if (batchId === null) limitations.push("batch_id_unavailable");
  if (status === null) limitations.push("status_unavailable");
  if (sourceVideoSha256 === null) limitations.push("source_video_sha256_unavailable");
  limitations.sort();

  return {
    authoritative: false,
    surfacePointer: {
      role,
      path: `${ownerPath}/${declaration.path}`,
      pathSha256,
      batchId,
      status,
      sourceVideoSha256,
      authoritative: false,
      limitations,
      adapter: { ...declaredAdapter },
    },
    findings: [],
    adapter: { ...declaredAdapter },
  };
}

function invalidLegacy(sourcePath, pointer, keyword, message) {
  return makeFinding({
    code: "legacy_ph_surface_invalid",
    sourcePath,
    pointer,
    keyword,
    message,
  });
}

function sourceOutsideOwner(sourcePath) {
  return makeFinding({
    code: "legacy_ph_surface_source_outside_owner",
    sourcePath,
    pointer: "/sourcePath",
    keyword: "provenance",
    message: "Legacy PH source path must be strictly below its canonical owner path.",
  });
}

function validateReferenceList({ values, sourcePath, pointer, hashField }) {
  const findings = [];
  if (!Array.isArray(values)) {
    findings.push(invalidLegacy(sourcePath, pointer, "type", `${pointer.slice(1)} must be an array.`));
    return findings;
  }

  const seenIds = new Set();
  for (const [index, value] of values.entries()) {
    const itemPointer = `${pointer}/${index}`;
    if (!isPlainObject(value)) {
      findings.push(invalidLegacy(sourcePath, itemPointer, "type", "Reference entry must be a plain object."));
      continue;
    }
    if (!isNonEmptyString(value.id)) {
      findings.push(invalidLegacy(sourcePath, `${itemPointer}/id`, "minLength", "Reference ID is required."));
    } else if (seenIds.has(value.id)) {
      findings.push(invalidLegacy(sourcePath, `${itemPointer}/id`, "uniqueItems", "Reference IDs must be unique."));
    } else {
      seenIds.add(value.id);
    }
    if (!isSha256(value[hashField])) {
      findings.push(
        invalidLegacy(
          sourcePath,
          `${itemPointer}/${hashField}`,
          "pattern",
          `${hashField} must be a bare lowercase SHA-256 digest.`,
        ),
      );
    }
  }
  return findings;
}

export function adaptLegacyPhSurface(request) {
  const { manifest, ownerPath, sourcePath, sourceSha256 } = isPlainObject(request) ? request : {};
  const findings = [];
  if (!isPlainObject(manifest)) {
    findings.push(invalidLegacy(sourcePath, "", "type", "Legacy PH manifest must be a plain object."));
  }
  if (!isCanonicalRelativePath(ownerPath)) {
    findings.push(invalidLegacy(sourcePath, "/ownerPath", "format", "Owner path must be canonical and relative."));
  }
  if (!isCanonicalRelativePath(sourcePath)) {
    findings.push(invalidLegacy(sourcePath, "/sourcePath", "format", "Source path must be canonical and relative."));
  } else if (
    isCanonicalRelativePath(ownerPath) &&
    !sourcePath.startsWith(`${ownerPath}/`)
  ) {
    findings.push(sourceOutsideOwner(sourcePath));
  }
  if (!isSha256(sourceSha256)) {
    findings.push(
      invalidLegacy(
        sourcePath,
        "/sourceSha256",
        "pattern",
        "sourceSha256 must be a bare lowercase SHA-256 digest.",
      ),
    );
  }

  if (isPlainObject(manifest)) {
    for (const field of ["batchId", "status"]) {
      if (
        manifest[field] !== undefined &&
        manifest[field] !== null &&
        typeof manifest[field] !== "string"
      ) {
        findings.push(
          invalidLegacy(
            sourcePath,
            `/${field}`,
            "type",
            `${field} must be a string or null.`,
          ),
        );
      }
    }
    findings.push(
      ...validateReferenceList({
        values: manifest.frames,
        sourcePath,
        pointer: "/frames",
        hashField: "sha256",
      }),
      ...validateReferenceList({
        values: manifest.referenceSystems ?? [],
        sourcePath,
        pointer: "/referenceSystems",
        hashField: "manifestSha256",
      }),
    );
  }

  if (findings.length > 0) {
    return {
      authoritative: false,
      surface: null,
      findings,
      adapter: { ...legacyAdapter },
    };
  }

  return {
    authoritative: false,
    surface: {
      ownerPath,
      sourcePath,
      sourceSha256,
      batchId: manifest.batchId ?? null,
      status: manifest.status ?? null,
      frameRefs: manifest.frames.map(({ id, sha256 }) => ({ id, sha256 })),
      referenceSystemRefs: (manifest.referenceSystems ?? []).map(({ id, manifestSha256 }) => ({
        id,
        sha256: manifestSha256,
      })),
    },
    findings: [],
    adapter: { ...legacyAdapter },
  };
}
