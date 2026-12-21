import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));

const ratioAliases = new Map([
  ["9x16", "9:16"],
  ["9:16", "9:16"],
  ["1x1", "1:1"],
  ["1:1", "1:1"],
  ["16x9", "16:9"],
  ["16:9", "16:9"]
]);

const variantKeyPattern = /^(?:(?<namespace>[a-z0-9]+(?:-[a-z0-9]+)*)-)?(?<language>vi|en)-(?<ratio>9x16|1x1|16x9)$/;

export function parseVariantKey(key) {
  const match = String(key || "").match(variantKeyPattern);
  if (!match) throw new Error(`Invalid variant key: ${key}`);
  return {
    namespace: match.groups.namespace || "",
    language: match.groups.language,
    ratio: ratioAliases.get(match.groups.ratio)
  };
}

function normalizeFormat(format = {}) {
  const w = Number(format.w ?? format.width);
  const h = Number(format.h ?? format.height);
  const fps = Number(format.fps);
  const ratio = ratioAliases.get(String(format.ratio || "")) ||
    (w === h ? "1:1" : w * 16 === h * 9 ? "9:16" : w * 9 === h * 16 ? "16:9" : "");
  if (![w, h, fps].every((value) => Number.isFinite(value) && value > 0) || !ratio) {
    throw new Error("Invalid video format; expected positive w/h/fps and a supported ratio.");
  }
  return { w, h, fps, ratio };
}

function variantKey(language, ratio) {
  return `${language}-${ratio.replace(":", "x")}`;
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJsonAtomic(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`);
  JSON.parse(fs.readFileSync(tempPath, "utf8"));
  fs.renameSync(tempPath, filePath);
}

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) flags[key] = true;
    else {
      flags[key] = next;
      index += 1;
    }
  }
  return { positional, flags };
}

export function loadProfiles() {
  return readJson(path.join(ROOT, "shared", "video", "render-profiles.json"));
}

export function resolveProfile(name) {
  if (!name) throw new Error("Missing explicit --profile.");
  const profile = loadProfiles().profiles?.[name];
  if (!profile) throw new Error(`Unknown render profile: ${name}`);
  return { name, ...structuredClone(profile) };
}

export function loadVideoContext(videoDir, requestedVariant) {
  const absoluteVideoDir = path.resolve(videoDir);
  const manifestPath = path.join(absoluteVideoDir, "video.json");
  const raw = readJson(manifestPath);
  const variants = raw.variants && typeof raw.variants === "object" ? raw.variants : {};
  const hasVariants = Object.keys(variants).length > 0;
  if (hasVariants && !requestedVariant) {
    throw new Error("Multi-variant manifest requires explicit --variant.");
  }

  let override = {};
  if (hasVariants) {
    if (requestedVariant === raw.primaryVariant && !variants[requestedVariant]) override = {};
    else {
      override = variants[requestedVariant];
      if (!override) throw new Error(`Unknown manifest variant: ${requestedVariant}`);
    }
  }

  const merged = {
    ...raw,
    ...override,
    format: { ...(raw.format || {}), ...(override.format || {}) },
    qa: { ...(raw.qa || {}), ...(override.qa || {}) }
  };
  const format = normalizeFormat(merged.format);
  const language = String(merged.language || "");
  if (!language) throw new Error("Missing manifest language.");
  const inferredKey = variantKey(language, format.ratio);
  const key = requestedVariant || inferredKey;
  if (requestedVariant) {
    const parsedKey = parseVariantKey(requestedVariant);
    if (parsedKey.language !== language || parsedKey.ratio !== format.ratio) {
      throw new Error(`Variant ${requestedVariant} does not match manifest language/ratio ${language}-${format.ratio}.`);
    }
  }
  if (!hasVariants && key !== inferredKey) {
    throw new Error(`Variant ${key} does not match manifest ${inferredKey}.`);
  }

  const rawMaster = String(merged.master || "");
  const composition = String(merged.composition ||
    (rawMaster.endsWith(".html") ? path.dirname(rawMaster) : ""));
  const master = rawMaster.endsWith(".mp4") ? rawMaster : String(merged.output || "");
  if (!composition) throw new Error("Missing composition path.");
  if (!master) throw new Error("Missing output master path.");

  return {
    videoDir: absoluteVideoDir,
    manifestPath,
    raw,
    variant: {
      key,
      slug: String(raw.slug || path.basename(absoluteVideoDir)),
      engine: String(raw.engine || ""),
      language,
      voiceRef: String(merged.voiceRef || ""),
      status: String(raw.status || ""),
      format,
      composition,
      compositionDir: path.resolve(absoluteVideoDir, composition),
      renderProfile: String(merged.renderProfile || ""),
      master,
      masterPath: path.resolve(absoluteVideoDir, master),
      qa: merged.qa || {}
    }
  };
}

export function videoPaths(context, profileName) {
  const { videoDir, variant } = context;
  const reviewDir = path.join(videoDir, "output", "_review", variant.key);
  const qaDir = path.join(videoDir, "source", "qa", variant.key);
  const stem = `${variant.slug}__${profileName}`;
  return {
    reviewDir,
    qaDir,
    reportJson: path.join(qaDir, "qa-report.json"),
    reportMarkdown: path.join(qaDir, "qa-report.md"),
    preNormalized: path.join(reviewDir, `${stem}__pre-normalized.mp4`),
    candidate: path.join(reviewDir, `${stem}__candidate.mp4`)
  };
}
