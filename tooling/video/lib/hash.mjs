import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function filesBelow(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...filesBelow(absolute));
    else if (entry.isFile() || entry.isSymbolicLink()) files.push(absolute);
  }
  return files;
}

export function inputFiles(context) {
  const { videoDir, manifestPath, variant } = context;
  const candidates = [
    manifestPath,
    path.join(variant.compositionDir, "index.html"),
    path.join(variant.compositionDir, "package.json"),
    path.join(variant.compositionDir, "hyperframes.json"),
    ...filesBelow(path.join(variant.compositionDir, "assets"))
  ];
  return candidates
    .filter((filePath) => fs.existsSync(filePath) && fs.statSync(filePath).isFile())
    .sort((left, right) => path.relative(videoDir, left).localeCompare(path.relative(videoDir, right)));
}

export function computeInputHash(context) {
  const hash = crypto.createHash("sha256");
  for (const filePath of inputFiles(context)) {
    hash.update(path.relative(context.videoDir, filePath));
    hash.update("\0");
    hash.update(fs.readFileSync(filePath));
    hash.update("\0");
  }
  return `sha256:${hash.digest("hex")}`;
}
