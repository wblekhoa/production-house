import fs from "node:fs";
import path from "node:path";

export class ContainmentError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "ContainmentError";
    this.code = code;
  }
}

function decodeRequestedPath(requestedPath) {
  let decoded = requestedPath;
  try {
    for (let index = 0; index < 16; index += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) return decoded;
      decoded = next;
    }
    throw new URIError("Requested path exceeds the nested URL-decoding limit.");
  } catch (error) {
    throw new ContainmentError("PATH_INVALID_ENCODING", "Requested path has invalid URL encoding.", {
      cause: error,
    });
  }
  return decoded;
}

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

export function resolveContained(root, requestedPath) {
  if (typeof requestedPath !== "string" || requestedPath.length === 0 || requestedPath.includes("\0")) {
    throw new ContainmentError("PATH_INVALID", "Requested path must be a non-empty path string.");
  }

  const decoded = decodeRequestedPath(requestedPath);
  if (decoded.includes("\0")) {
    throw new ContainmentError("PATH_INVALID", "Requested path must not contain a NUL byte.");
  }
  if (path.isAbsolute(decoded) || path.win32.isAbsolute(decoded)) {
    throw new ContainmentError("PATH_ABSOLUTE", "Absolute requested paths are forbidden.");
  }
  if (decoded.split(/[\\/]+/u).includes("..")) {
    throw new ContainmentError("PATH_TRAVERSAL", "Parent traversal is forbidden.");
  }

  let realRoot;
  try {
    realRoot = fs.realpathSync(root);
  } catch (error) {
    throw new ContainmentError("PATH_ROOT_INVALID", `Containment root is not a real path: ${root}`, {
      cause: error,
    });
  }

  const lexicalCandidate = path.resolve(realRoot, decoded);
  if (isOutside(realRoot, lexicalCandidate)) {
    throw new ContainmentError("PATH_TRAVERSAL", "Requested path escapes the containment root.");
  }

  let realCandidate;
  try {
    realCandidate = fs.realpathSync(lexicalCandidate);
  } catch (error) {
    throw new ContainmentError("PATH_NOT_FOUND", `Requested path is not a real path: ${requestedPath}`, {
      cause: error,
    });
  }
  if (isOutside(realRoot, realCandidate)) {
    throw new ContainmentError("PATH_ESCAPE", "Requested path resolves outside the containment root.");
  }

  return realCandidate;
}
