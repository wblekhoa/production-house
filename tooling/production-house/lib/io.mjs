import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export class AtomicWriteError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "AtomicWriteError";
    this.code = code;
  }
}

function isContained(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function realpathOrThrow(filePath, code, label) {
  try {
    return fs.realpathSync(filePath);
  } catch (error) {
    throw new AtomicWriteError(code, `${label} is not a real path: ${filePath}`, { cause: error });
  }
}

function targetExists(filePath) {
  try {
    fs.lstatSync(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw new AtomicWriteError("WRITE_TARGET_CHECK_FAILED", `Could not inspect target: ${filePath}`, {
      cause: error,
    });
  }
}

function assertStrictJsonValue(value, location = "$", activeObjects = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      throw new TypeError(`Non-finite or lossy number at ${location}.`);
    }
    return;
  }

  if (["undefined", "function", "symbol", "bigint"].includes(typeof value)) {
    throw new TypeError(`Unsupported ${typeof value} at ${location}.`);
  }
  if (typeof value !== "object") {
    throw new TypeError(`Unsupported value at ${location}.`);
  }
  if (activeObjects.has(value)) {
    throw new TypeError(`Cyclic JSON value at ${location}.`);
  }

  activeObjects.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new TypeError(`Non-plain array at ${location}.`);
      }
      if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new TypeError(`Symbol-keyed array at ${location}.`);
      }

      const elementKeys = Object.getOwnPropertyNames(value).filter((key) => key !== "length");
      if (elementKeys.length !== value.length) {
        throw new TypeError(`Sparse or extended array at ${location}.`);
      }
      for (const key of elementKeys) {
        if (!/^(?:0|[1-9][0-9]*)$/u.test(key) || Number(key) >= value.length) {
          throw new TypeError(`Non-index array property at ${location}.${key}.`);
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor?.enumerable || !("value" in descriptor)) {
          throw new TypeError(`Lossy array property at ${location}[${key}].`);
        }
        assertStrictJsonValue(descriptor.value, `${location}[${key}]`, activeObjects);
      }
      return;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(`Non-plain object at ${location}.`);
    }
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError(`Symbol-keyed object at ${location}.`);
    }
    for (const key of Object.getOwnPropertyNames(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !("value" in descriptor)) {
        throw new TypeError(`Lossy object property at ${location}.${key}.`);
      }
      assertStrictJsonValue(descriptor.value, `${location}.${key}`, activeObjects);
    }
  } finally {
    activeObjects.delete(value);
  }
}

export function writeJsonAtomicCreateOnly({ workspaceRoot, allowedRoot, filePath, value }) {
  const realWorkspace = realpathOrThrow(workspaceRoot, "WRITE_WORKSPACE_INVALID", "Workspace root");
  const realAllowedRoot = realpathOrThrow(allowedRoot, "WRITE_ALLOWED_ROOT_INVALID", "Allowed root");
  const lexicalTarget = path.isAbsolute(filePath)
    ? path.normalize(filePath)
    : path.resolve(realWorkspace, filePath);
  const lexicalProjectsRoot = path.join(realWorkspace, "projects");
  const lexicalAllowedRoot = path.resolve(allowedRoot);

  if (
    isContained(lexicalProjectsRoot, lexicalTarget) ||
    (isContained(lexicalProjectsRoot, realAllowedRoot) &&
      isContained(lexicalAllowedRoot, lexicalTarget))
  ) {
    throw new AtomicWriteError("WRITE_PROJECT_CANON", "Writes under workspace projects are forbidden.");
  }

  const canonicalEvidenceRoot = path.join(realWorkspace, "docs", "superpowers", "plans", "evidence");
  const allowedIsEvidence = realAllowedRoot === canonicalEvidenceRoot;
  const recognizedTempRoots = new Set([
    realpathOrThrow(os.tmpdir(), "WRITE_TEMP_ROOT_INVALID", "OS temp root"),
  ]);
  try {
    const realPlatformTemp = fs.realpathSync("/tmp");
    if (fs.statSync(realPlatformTemp).isDirectory()) recognizedTempRoots.add(realPlatformTemp);
  } catch {
    // Platform /tmp is optional; os.tmpdir() remains mandatory.
  }

  let allowedRootStats;
  try {
    allowedRootStats = fs.lstatSync(path.resolve(allowedRoot));
  } catch {
    allowedRootStats = null;
  }
  const allowedRootIsPrivateDirectory =
    allowedRootStats?.isDirectory() === true &&
    allowedRootStats.isSymbolicLink() === false &&
    (allowedRootStats.mode & 0o077) === 0 &&
    (typeof process.getuid !== "function" || allowedRootStats.uid === process.getuid());
  const allowedIsCallerTemp =
    allowedRootIsPrivateDirectory &&
    [...recognizedTempRoots].some((tempRoot) => {
      const relative = path.relative(tempRoot, realAllowedRoot);
      return (
        relative !== "" &&
        relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      );
    });

  if (!allowedIsEvidence && !allowedIsCallerTemp) {
    throw new AtomicWriteError(
      "WRITE_ALLOWED_ROOT_FORBIDDEN",
      "Allowed root must be the canonical evidence directory or a caller-created OS temp directory.",
    );
  }
  if (targetExists(lexicalTarget)) {
    throw new AtomicWriteError("WRITE_TARGET_EXISTS", `Create-only target already exists: ${lexicalTarget}`);
  }

  const lexicalParent = path.dirname(lexicalTarget);
  const lexicalParentInsideAllowed = isContained(lexicalAllowedRoot, lexicalParent);
  const realParent = realpathOrThrow(lexicalParent, "WRITE_PARENT_MISSING", "Target parent");

  if (isContained(path.join(realWorkspace, "projects"), realParent)) {
    throw new AtomicWriteError("WRITE_PROJECT_CANON", "Writes under workspace projects are forbidden.");
  }
  if (!isContained(realAllowedRoot, realParent)) {
    throw new AtomicWriteError(
      lexicalParentInsideAllowed ? "WRITE_PARENT_ESCAPE" : "WRITE_OUTSIDE_ALLOWED_ROOT",
      "Target parent resolves outside the allowed root.",
    );
  }

  let serialized;
  try {
    assertStrictJsonValue(value);
    serialized = JSON.stringify(value, null, 2);
    if (serialized === undefined) throw new TypeError("JSON.stringify returned undefined.");
  } catch (error) {
    throw new AtomicWriteError("WRITE_INVALID_JSON", "Value cannot be serialized as JSON.", {
      cause: error,
    });
  }
  serialized += "\n";

  const target = path.join(realParent, path.basename(lexicalTarget));
  const tempFile = path.join(
    realParent,
    `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(12).toString("hex")}.tmp`,
  );
  let tempDescriptor;
  let ownsTemp = false;
  let phase = "open-temp";

  try {
    tempDescriptor = fs.openSync(tempFile, "wx", 0o600);
    ownsTemp = true;
    phase = "write-temp";
    const bytes = Buffer.from(serialized, "utf8");
    let offset = 0;
    while (offset < bytes.length) {
      const written = fs.writeSync(tempDescriptor, bytes, offset, bytes.length - offset, null);
      if (written <= 0) throw new Error("Writing the atomic temp file made no progress.");
      offset += written;
    }
    phase = "close-temp";
    fs.closeSync(tempDescriptor);
    tempDescriptor = undefined;
    phase = "parse-temp";
    JSON.parse(fs.readFileSync(tempFile, "utf8"));
    phase = "link-target";
    fs.linkSync(tempFile, target);
    phase = "unlink-temp";
    fs.unlinkSync(tempFile);
    ownsTemp = false;
  } catch (error) {
    let closeError;
    if (tempDescriptor !== undefined) {
      try {
        fs.closeSync(tempDescriptor);
      } catch (descriptorError) {
        closeError = descriptorError;
      }
      tempDescriptor = undefined;
    }
    if (ownsTemp) {
      try {
        fs.unlinkSync(tempFile);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          throw new AtomicWriteError(
            "WRITE_TEMP_CLEANUP_FAILED",
            `Atomic write failed and exact temp cleanup also failed: ${tempFile}`,
            { cause: cleanupError },
          );
        }
      }
    }
    if (error instanceof AtomicWriteError) throw error;
    if (error.code === "EEXIST" && phase === "link-target") {
      throw new AtomicWriteError("WRITE_TARGET_EXISTS", `Create-only target won an EEXIST race: ${target}`, {
        cause: error,
      });
    }
    const cause = closeError ? new AggregateError([error, closeError], "Atomic write and descriptor close failed.") : error;
    throw new AtomicWriteError(
      "WRITE_ATOMIC_FAILED",
      `Atomic create-only write failed during ${phase}: ${target}`,
      { cause },
    );
  }
}
