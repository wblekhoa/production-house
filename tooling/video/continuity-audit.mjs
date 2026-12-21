#!/usr/bin/env node
/**
 * Continuity audit - REPORT-ONLY (không sửa, không xoá; NON-git studio).
 * Kiểm hệ shared/video/CONTINUITY-SYSTEM.md:
 *   - mỗi thực thể (cast/characters, world/scenes, world/props) có đúng MỘT DOSSIER.md
 *   - frontmatter đủ trường: type · ref (unique, đúng dạng) · displayName · status · signature
 *   - assets/ chỉ được chứa refs/ candidates/ approved/ - file lạc chỗ = error
 *   - mọi file trong approved/ phải có entry provenance trong frontmatter `approved:` và ngược lại
 *   - file trong candidates/ không được nhắc trong thân DOSSIER (nhật ký ảnh) = warning
 *   - style pack assets (shared/video/styles/<pack>/assets/) cùng kỷ luật thư mục
 * Exit 1 khi có error; warning không chặn.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.cwd();
const findings = [];
const add = (level, code, message, at) => findings.push({ level, code, message, at });

const ASSET_DIRS = new Set(["refs", "candidates", "approved"]);
const REF_RE = /^media-forge\.[a-z0-9.-]+@\d+\.\d+\.\d+$/;

function parseFrontmatter(text, at) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const fm = { approved: [] };
  let inApproved = false;
  let current = null;
  for (const raw of m[1].split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (/^approved:\s*\[\s*\]\s*$/.test(line)) { fm.approved = []; inApproved = false; continue; }
    if (/^approved:\s*$/.test(line)) { inApproved = true; continue; }
    if (inApproved) {
      const item = line.match(/^\s+-\s+file:\s*(.+)$/);
      const kv = line.match(/^\s+([a-z]+):\s*(.+)$/);
      if (item) { current = { file: item[1].trim() }; fm.approved.push(current); continue; }
      if (kv && current) { current[kv[1]] = kv[2].trim(); continue; }
      if (/^\S/.test(line)) inApproved = false; // key mới ở cột 0 → hết block
    }
    const top = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (top && !inApproved) fm[top[1]] = top[2].trim();
  }
  return fm;
}

function auditEntity(dir, expectedType) {
  const at = path.relative(root, dir);
  const dossierPath = path.join(dir, "DOSSIER.md");
  if (!fs.existsSync(dossierPath)) {
    add("error", "dossier_missing", `Thực thể không có DOSSIER.md`, at);
    return null;
  }
  const text = fs.readFileSync(dossierPath, "utf8");
  const fm = parseFrontmatter(text, at);
  if (!fm) { add("error", "frontmatter_missing", `DOSSIER.md không có frontmatter`, at); return null; }

  for (const field of ["type", "ref", "displayName", "status", "signature"]) {
    if (!fm[field] || !String(fm[field]).trim())
      add("error", "frontmatter_field_missing", `Thiếu trường frontmatter: ${field}`, at);
  }
  if (fm.type && fm.type !== expectedType)
    add("error", "type_mismatch", `type "${fm.type}" không khớp thư mục (${expectedType})`, at);
  if (fm.ref && !REF_RE.test(fm.ref))
    add("error", "ref_malformed", `ref "${fm.ref}" sai dạng media-forge.<...>@x.y.z`, at);

  // assets/ discipline
  const assetsDir = path.join(dir, "assets");
  const approvedOnDisk = new Set();
  const candidatesOnDisk = [];
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!ASSET_DIRS.has(entry.name))
          add("error", "asset_dir_unknown", `assets/${entry.name}/ không thuộc refs|candidates|approved`, at);
        else if (entry.name === "approved")
          for (const f of fs.readdirSync(path.join(assetsDir, "approved"))) approvedOnDisk.add(f);
        else if (entry.name === "candidates")
          for (const f of fs.readdirSync(path.join(assetsDir, "candidates"))) candidatesOnDisk.push(f);
      } else {
        add("error", "asset_loose_file", `assets/${entry.name} nằm ngoài refs|candidates|approved`, at);
      }
    }
  }

  // approved: frontmatter ↔ disk hai chiều
  const approvedInFm = new Set((fm.approved ?? []).map((e) => e.file));
  for (const f of approvedOnDisk)
    if (!approvedInFm.has(f))
      add("error", "approved_no_provenance", `approved/${f} không có entry provenance trong frontmatter`, at);
  for (const e of fm.approved ?? []) {
    if (!approvedOnDisk.has(e.file))
      add("error", "approved_entry_orphan", `frontmatter khai approved "${e.file}" nhưng file không tồn tại`, at);
    for (const k of ["job", "model", "date", "use"])
      if (!e[k]) add("error", "approved_provenance_incomplete", `approved "${e.file}" thiếu provenance: ${k}`, at);
  }

  // candidates phải được nhắc trong nhật ký ảnh
  const body = text.slice(text.indexOf("---", 3) + 3);
  for (const f of candidatesOnDisk)
    if (!body.includes(f))
      add("warning", "candidate_unlogged", `candidates/${f} không được nhắc trong nhật ký ảnh của DOSSIER`, at);

  return fm;
}

// ---- quét cây ----
const refs = new Map();
const groups = [
  ["shared/video/cast/characters", "character"],
  ["shared/video/world/scenes", "scene"],
  ["shared/video/world/props", "prop"],
];
for (const [rel, type] of groups) {
  const base = path.join(root, rel);
  if (!fs.existsSync(base)) continue;
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    const fm = auditEntity(path.join(base, entry.name), type);
    if (fm?.ref) {
      if (refs.has(fm.ref)) add("error", "ref_duplicate", `ref trùng với ${refs.get(fm.ref)}`, path.join(rel, entry.name));
      refs.set(fm.ref, path.join(rel, entry.name));
    }
  }
}

// ---- style pack assets: cùng kỷ luật thư mục + MỌI style ref phải được khai ----
const IMAGE_RE = /\.(png|jpe?g|webp|gif)$/i;
const stylesBase = path.join(root, "shared/video/styles");
if (fs.existsSync(stylesBase)) {
  for (const pack of fs.readdirSync(stylesBase, { withFileTypes: true })) {
    if (!pack.isDirectory()) continue;
    const packDir = path.join(stylesBase, pack.name);
    const assetsDir = path.join(packDir, "assets");
    if (!fs.existsSync(assetsDir)) continue;
    const at = path.relative(root, assetsDir);
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      // Bỏ qua dotfile (.DS_Store của macOS…) - rác hệ điều hành, không phải finding thật.
      // Gate phải bắt lỗi CỦA NGƯỜI DÙNG, không bắt nhiễu nền, nếu không nó sẽ bị lờ đi.
      if (entry.name.startsWith(".")) continue;
      if (entry.isDirectory() && !ASSET_DIRS.has(entry.name))
        add("error", "asset_dir_unknown", `${entry.name}/ không thuộc refs|candidates|approved`, at);
      if (entry.isFile())
        add("error", "asset_loose_file", `${entry.name} nằm ngoài refs|candidates|approved`, at);
    }

    // Chống phình rác: ảnh trong refs/ mà không khai công dụng trong STYLE-REFS.md thì chặn.
    // Ảnh không ai biết dùng làm gì thì không được nằm trong kho.
    const refsDir = path.join(assetsDir, "refs");
    if (!fs.existsSync(refsDir)) continue;
    const manifestPath = path.join(packDir, "STYLE-REFS.md");
    const refImages = fs.readdirSync(refsDir).filter((f) => IMAGE_RE.test(f));
    if (refImages.length && !fs.existsSync(manifestPath)) {
      add("error", "style_refs_manifest_missing",
        `Có ${refImages.length} ảnh trong assets/refs/ nhưng pack không có STYLE-REFS.md`,
        path.relative(root, packDir));
      continue;
    }
    if (!fs.existsSync(manifestPath)) continue;
    const manifest = fs.readFileSync(manifestPath, "utf8");
    for (const img of refImages)
      if (!manifest.includes(img))
        add("error", "style_ref_undeclared",
          `assets/refs/${img} không được khai trong STYLE-REFS.md - phải ghi nó DẠY GÌ và DÙNG CHO shot nào`,
          path.relative(root, manifestPath));
  }
}

// ---- báo cáo ----
const errors = findings.filter((f) => f.level === "error");
const warnings = findings.filter((f) => f.level === "warning");
console.log(`Continuity audit: ${errors.length ? "FAIL" : "PASS"}`);
console.log(`Thực thể ${refs.size} · errors ${errors.length} · warnings ${warnings.length}`);
for (const f of findings) console.log(`[${f.level}] ${f.code}: ${f.message} (${f.at})`);
process.exit(errors.length ? 1 : 0);
