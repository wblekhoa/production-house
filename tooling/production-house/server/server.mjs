import {startAutoSync,stylePoster} from '../../../tools/style-sources.mjs';
import { cachedCover, cachedRepos } from './repo-covers.mjs';
import { artworkKeys, thumbnailArt } from './thumbnail-art.mjs';
import {social,postingRules} from '../../../tools/social.mjs';
import {calendarSocial} from '../../../tools/social-projection.mjs';
import {APP,identity,toolRoot,trusted} from '../../../workspace.mjs';
import {catalog as loadKnowledge} from '../../../tools/catalog.mjs';
import {learnStyle, readLearned} from '../../video/learn-style.mjs';
import { loadAnalytics } from '../workspace/analytics.mjs';
import { refreshAnalytics } from '../workspace/analytics-refresh.mjs';
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { buildCatalog } from "../catalog/build.mjs";
import { sha256HexBytes } from "../lib/hash.mjs";
import { resolveContained } from "../lib/paths.mjs";
import { buildWorkspace, readWorkspaceItem, createFeedback, listFeedback, readFeedbackStore, contextPacket, createRunEvent } from '../workspace/model.mjs';
import { readPublishing, readMaster, readDeclaredStatus, buildSchedule, publishVariant, publishingFile, scheduleThumbnail, NEVER_POST } from '../workspace/publishing.mjs';
import { readQueue, saveOwnerEvent, QUEUE_FILE } from '../workspace/feedback-queue.mjs';
import { loadBrandIcons, loadUiIcons } from './brand-icons.mjs';
import { coverFrame, linkCovers, latestRender } from '../lib/library-covers.mjs';
import { loadCatalogView, saveChannelTarget, readVideoFacts, videoStatus } from '../workspace/catalog-view.mjs';
import { recheckTargets, runRecheck, runCollector, publishLock, ROUTE_ID } from '../workspace/recheck.mjs';
import { runRescheduleTool, isLinkedWorktree, approvedCopyIssue } from '../workspace/reschedule.mjs';
import { MOVE_SAY, moveBlock, moveTarget } from '../projector/post-reschedule.mjs';
import { RECHECK_BUSY, RECHECK_SAVE_REFUSED } from '../projector/status.mjs';
import { loadWaveColors, loadWaveMotion } from './wave-tokens.mjs';
import { saveLink } from '../../video/reference-links.mjs';
import { listRuns, cancelRun, interventions } from '../runner/run.mjs';
import { RunnerError } from '../runner/registry.mjs';
import { projectAuditState, projectDecisionInbox } from '../projector/review-state.mjs';

const digestPattern = /^[a-f0-9]{64}$/u;
// Catalog covers (MF-CAT-002): a cold grid asks for ~100 covers at once. One cut per render is shared by every request
// (so nobody streams a half-written JPEG) and at most 3 ffmpeg cuts run together.
const coverCuts = new Map(), coverWaiting = [];
let coverRunning = 0;
function catalogCover(root, render) {
  if (coverCuts.has(render)) return coverCuts.get(render);
  const job = (async () => {
    while (coverRunning >= 3) await new Promise(resolve => coverWaiting.push(resolve));
    coverRunning++;
    try { return await coverFrame(root, render, (cmd, args) => promisify(execFile)(cmd, args, { timeout: 30_000 })); }
    finally { coverRunning--; coverWaiting.shift()?.(); }
  })().finally(() => coverCuts.delete(render));
  coverCuts.set(render, job);
  return job;
}
const methodNotAllowed = {
  schemaVersion: 1,
  code: "method_not_allowed",
  safeNextAction: "Use a read-only GET route.",
};
const staticRoutes = new Map([
  ["/production-house/guides/techniques.json", { path: "shared/video/techniques.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/assets/technique-library.mjs", { path: "tooling/production-house/projector/technique-library.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/art-styles.json", { path: "shared/video/art-styles.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/assets/style-library.mjs", { path: "tooling/production-house/projector/style-library.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/references.json", { path: "shared/video/references/references.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/assets/reference-library.mjs", { path: "tooling/production-house/projector/reference-library.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/video-knowledge.json", { path: "shared/video/knowledge.json", contentType: "application/json; charset=utf-8" }],
  // EditAtlas snapshot (MF-LIB-025): a technique's full agent prompt, read when its detail opens. Read-only.
  ["/production-house/guides/editatlas-techniques.json", { path: "shared/video/editatlas/techniques.json", contentType: "application/json; charset=utf-8" }],
  // The needs vocabulary with its match words, for "Gợi ý tham khảo" on a video page (MF-LIB-013). Read-only.
  ["/production-house/guides/video-needs.json", { path: "shared/video/needs.json", contentType: "application/json; charset=utf-8" }],
  ...['i18n','vi','vi-shell','vi-labels','vi-library','vi-sound','vi-app','vi-schedule','vi-feedback','vi-content','sound-player'].map(name => [`/production-house/assets/${name}.mjs`, { path: `tooling/production-house/projector/${name}.mjs`, contentType: "text/javascript; charset=utf-8" }]),
  ["/production-house/assets/style-intent.mjs", { path: "tooling/production-house/projector/style-intent.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/style-mix.mjs", { path: "tooling/production-house/projector/style-mix.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/knowledge-library.mjs", { path: "tooling/production-house/projector/knowledge-library.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/showcase.json", { path: "shared/showcase/library.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/assets/showcase-library.mjs", { path: "tooling/production-house/projector/showcase-library.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/explore-view.mjs", { path: "tooling/production-house/projector/explore-view.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/library-groups.mjs", { path: "tooling/production-house/projector/library-groups.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/library-jobs.mjs", { path: "tooling/production-house/projector/library-jobs.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/ui-states.mjs", { path: "tooling/production-house/projector/ui-states.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/catalog-grid.mjs", { path: "tooling/production-house/projector/catalog-grid.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/extra-libraries.mjs", { path: "tooling/production-house/projector/extra-libraries.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/music-beds.json", { path: "shared/video/music-beds.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/guides/sfx.json", { path: "shared/video/sfx.json", contentType: "application/json; charset=utf-8" }],
  // The whole SFX library (MF-LIB-020): universal-assets/sound-effect/index.json, built locally by `npm run sfx:index`
  // (tooling/sfx/build-index.py, git-ignored). Missing → 404 and the page shows that command.
  ["/production-house/guides/sfx-library.json", { path: "universal-assets/sound-effect/index.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/guides/style-registry.json", { path: "shared/video/style-registry.json", contentType: "application/json; charset=utf-8" }],
  ["/production-house/assets/analytics-charts.mjs", { path: "tooling/production-house/projector/analytics-charts.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/channels.mjs", { path: "tooling/production-house/projector/channels.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/channels.css", { path: "tooling/production-house/projector/channels.css", contentType: "text/css; charset=utf-8" }],
  ["/production-house/assets/analytics-view.mjs", { path: "tooling/production-house/projector/analytics-view.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/schedule-calendar.mjs", { path: "tooling/production-house/projector/schedule-calendar.mjs", contentType: "text/javascript; charset=utf-8" }],
  // One status vocabulary (MF-STA-001), shared by the server and every page.
  ["/production-house/assets/status.mjs", { path: "tooling/production-house/projector/status.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/post-editor.mjs", { path: "tooling/production-house/projector/post-editor.mjs", contentType: "text/javascript; charset=utf-8" }],
  // "Dời lịch" (MF-PUB-052): the rules are shared with the route below, the control is loaded by workspace-app.mjs.
  ["/production-house/assets/post-reschedule.mjs", { path: "tooling/production-house/projector/post-reschedule.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/feedback-basket.mjs", { path: "tooling/production-house/projector/feedback-basket.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/feedback-basket-ui.mjs", { path: "tooling/production-house/projector/feedback-basket-ui.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/runs-state.mjs", { path: "tooling/production-house/projector/runs-state.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/assets/technique-demos.mjs", { path: "tooling/production-house/projector/technique-demos.mjs", contentType: "text/javascript; charset=utf-8" }],
  ["/production-house/guides/directing-camera.md", {
    path: "docs/DIRECTING-CAMERA-RESOURCES.md",
    contentType: "text/plain; charset=utf-8",
  }],
  ["/production-house/guides/video-recipes.md", {
    path: "docs/VIDEO-RECIPES.md",
    contentType: "text/plain; charset=utf-8",
  }],
  ["/production-house/guides/craft-resources.json", {
    path: "shared/video/craft-resources.json",
    contentType: "application/json; charset=utf-8",
  }],
  ["/production-house/guides/product-walkthrough.md", {
    path: "docs/PRODUCT-WALKTHROUGH-CRAFT.md",
    contentType: "text/plain; charset=utf-8",
  }],
  // The old address stays for bookmarks and saved links.
  ...["/takegrain", "/production-house"].map(address => [address, {
    path: "tooling/production-house/projector/index.html",
    contentType: "text/html; charset=utf-8",
  }]),
  ["/production-house/assets/app.mjs", {
    path: "tooling/production-house/projector/app.mjs",
    contentType: "text/javascript; charset=utf-8",
  }],
  ["/production-house/assets/wave-core.css", { path: "tooling/production-house/projector/wave-core.css", contentType: "text/css; charset=utf-8" }],
  ["/production-house/assets/wave-components.css", { path: "tooling/production-house/projector/wave-components.css", contentType: "text/css; charset=utf-8" }],
  ["/production-house/assets/styles.css", {
    path: "tooling/production-house/projector/styles.css",
    contentType: "text/css; charset=utf-8",
  }],
  ["/production-house/assets/production-house.svg", { path: "tooling/production-house/projector/production-house.svg", contentType: "image/svg+xml" }],
  ["/production-house/assets/empty-inbox.svg", { path: "tooling/production-house/projector/empty-inbox.svg", contentType: "image/svg+xml" }],
  ["/production-house/assets/empty-search.svg", { path: "tooling/production-house/projector/empty-search.svg", contentType: "image/svg+xml" }],
  ["/production-house/assets/empty-runs.svg", { path: "tooling/production-house/projector/empty-runs.svg", contentType: "image/svg+xml" }],
  ["/production-house/assets/empty-checks.svg", { path: "tooling/production-house/projector/empty-checks.svg", contentType: "image/svg+xml" }],
  ["/production-house/assets/select-arrow.svg", {
    path: "tooling/production-house/projector/select-arrow.svg",
    contentType: "image/svg+xml",
  }],
  ["/production-house/assets/workspace-app.mjs", {
    path: "tooling/production-house/projector/workspace-app.mjs",
    contentType: "text/javascript; charset=utf-8",
  }],
  ["/production-house/assets/sidebar-resize.mjs", {
    path: "tooling/production-house/projector/sidebar-resize.mjs",
    contentType: "text/javascript; charset=utf-8",
  }],
  ["/production-house/assets/review-state.mjs", {
    path: "tooling/production-house/projector/review-state.mjs",
    contentType: "text/javascript; charset=utf-8",
  }],
]);

class ServerContractError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "ServerContractError";
    this.code = code;
  }
}

function isOutside(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function validateServerOptions({ host, port }) {
  if (host !== "127.0.0.1") {
    throw new ServerContractError(
      "server_host_not_loopback",
      "TakeGrain Wave 1 is loopback-only; host must be 127.0.0.1.",
    );
  }
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new ServerContractError(
      "server_port_invalid",
      "TakeGrain port must be an integer from 0 through 65535.",
    );
  }
}

function timestampFrom(now) {
  const value = typeof now === "function" ? now() : now;
  const timestamp = value instanceof Date ? value.toISOString() : value;
  if (typeof timestamp !== "string" || timestamp.length === 0) {
    throw new ServerContractError("server_now_invalid", "now must resolve to a non-empty timestamp string.");
  }
  return timestamp;
}

function catalogKey(productionId) {
  return sha256HexBytes(Buffer.from(productionId, "utf8"));
}

export function buildCatalogIndex({ catalog, keyForProductionId = catalogKey }) {
  if (catalog === null || typeof catalog !== "object" || !Array.isArray(catalog.productions)) {
    throw new ServerContractError("catalog_invalid", "Catalog must contain a productions array.");
  }
  if (typeof keyForProductionId !== "function") {
    throw new ServerContractError("catalog_key_builder_invalid", "Catalog key builder must be a function.");
  }

  const byKey = new Map();
  const productionIds = new Set();
  for (const production of catalog.productions) {
    if (typeof production?.productionId !== "string" || production.productionId.length === 0) {
      throw new ServerContractError("catalog_production_id_invalid", "Every production must have an exact productionId.");
    }
    if (productionIds.has(production.productionId)) {
      throw new ServerContractError(
        "catalog_production_id_duplicate",
        `Catalog contains a repeated productionId: ${production.productionId}.`,
      );
    }
    productionIds.add(production.productionId);
    const key = keyForProductionId(production.productionId);
    if (typeof key !== "string" || !digestPattern.test(key)) {
      throw new ServerContractError(
        "catalog_key_invalid",
        "Every TakeGrain catalog key must be a full lowercase SHA-256 digest.",
      );
    }
    const existing = byKey.get(key);
    if (existing !== undefined && existing.productionId !== production.productionId) {
      throw new ServerContractError(
        "catalog_key_collision",
        `Catalog key collision between ${existing.productionId} and ${production.productionId}.`,
      );
    }
    byKey.set(key, production);
  }

  return {
    catalog,
    byKey,
  };
}

function validateRawRequestPath(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.startsWith("/") || rawUrl.startsWith("//")) {
    throw new ServerContractError("request_path_invalid", "Request path must be origin-relative.");
  }
  let decoded = rawUrl.split(/[?#]/u, 1)[0];
  try {
    for (let index = 0; index < 16; index += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
      if (index === 15) {
        throw new URIError("Request path exceeds the nested URL-decoding limit.");
      }
    }
  } catch (error) {
    throw new ServerContractError("request_path_invalid", "Request path encoding is invalid.", { cause: error });
  }
  if (decoded.includes("\0") || decoded.split(/[\\/]+/u).includes("..")) {
    throw new ServerContractError("request_path_traversal", "Encoded parent traversal is forbidden.");
  }
}

function resolveStaticFile({ workspaceRoot, requestedPath }) {
  if (requestedPath.startsWith('tooling/production-house/projector/')) workspaceRoot = APP;
  if (!trusted(workspaceRoot) && /^(shared|docs|universal-assets)\//.test(requestedPath)
      && !fs.existsSync(path.join(workspaceRoot,requestedPath))) workspaceRoot = APP;
  const segments = requestedPath.split("/");
  let cursor = workspaceRoot;
  for (const [index, segment] of segments.entries()) {
    cursor = path.join(cursor, segment);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return null;
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new ServerContractError("static_asset_symlinked", "Allowlisted projector assets cannot be symlinked.");
    }
    if (index < segments.length - 1 && !stat.isDirectory()) {
      throw new ServerContractError("static_asset_invalid_parent", "Projector asset parents must be real directories.");
    }
    if (index === segments.length - 1 && !stat.isFile()) return null;
  }
  const realPath = fs.realpathSync(cursor);
  if (isOutside(workspaceRoot, realPath)) {
    throw new ServerContractError("static_asset_escape", "Projector asset resolves outside the workspace.");
  }
  return realPath;
}

function send(response, method, status, body, contentType) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(String(body), "utf8");
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-length": bytes.byteLength,
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'" + (contentType.startsWith('text/html') ? " https://i.ytimg.com; frame-src https://www.youtube-nocookie.com https://platform.twitter.com;" : ";") + " media-src 'self'" + (contentType.startsWith('text/html') ? ' https://media.prompt-motion.com' : '') + "; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    "content-type": contentType,
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
  });
  response.end(method === "HEAD" ? undefined : bytes);
}

// A local media file with byte ranges, so a player can seek. Callers have already allow-listed the file.
export function streamFile(request, response, method, { file, size, mime }) {
  let start = 0, end = size - 1;
  const range = request.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/u.exec(range);
    if (!m || (m[1] === '' && m[2] === '')) { response.writeHead(416, { 'content-range': `bytes */${size}` }); response.end(); return; }
    if (m[1] === '') { start = Math.max(0, size - Number(m[2])); } else { start = Number(m[1]); if (m[2] !== '') end = Math.min(size - 1, Number(m[2])); }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) { response.writeHead(416, { 'content-range': `bytes */${size}` }); response.end(); return; }
  }
  response.writeHead(range ? 206 : 200, {
    'content-type': mime, 'content-length': end - start + 1,
    'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; sandbox",
    ...(range ? { 'content-range': `bytes ${start}-${end}/${size}` } : {}),
  });
  if (method === 'HEAD') response.end();
  else fs.createReadStream(file, { start, end }).on('error', () => response.destroy()).pipe(response);
}

function sendJson(response, method, status, value) {
  send(response, method, status, `${JSON.stringify(value)}\n`, "application/json; charset=utf-8");
}

export function createProductionHouseServer({
  workspaceRoot,
  host = "127.0.0.1",
  port = 0,
  now = () => new Date().toISOString(),
  catalogBuilder = buildCatalog,
  catalogKeyForProductionId = catalogKey,
  brandIconLoader = loadBrandIcons,
  uiIconLoader = loadUiIcons,
  waveColorLoader = loadWaveColors,
  waveMotionLoader = loadWaveMotion,
  autoSync = !process.env.NODE_TEST_CONTEXT,
  localFileActions = false,
  localFileOpener = (file, action) => promisify(execFile)('/usr/bin/open', action === 'reveal' ? ['-R', file] : [file], { timeout: 10_000 }),
  // "Lưu link" in Tham khảo (MF-LIB-015): adds a link-only reference to references.json `pending`, then rebuilds the
  // indexes through the store's own CLI. No media is downloaded. Tests pass a stub.
  linkSaver = async ({ root, url }) => {
    const result = await saveLink({ indexPath: path.join(root, 'shared/video/references/references.json'), needsPath: path.join(toolRoot(root), 'shared/video/needs.json'), rawUrl: url });
    if (trusted(root) && result.status === 'added') await promisify(execFile)(process.execPath, [path.join(root, 'tooling/video/references.mjs'), 'index'], { cwd: root, timeout: 60_000 });
    return result;
  },
  // "Kiểm lại" (MF-STA-006): asks the provider about one video's routes through tooling/publish's collector, which
  // writes the plan. Tests pass a stub; a real run talks to Buffer.
  recheckRunner = runCollector,
  rescheduleRunner = runRescheduleTool,
  // Taken for the length of one "Kiểm lại" run; throws when the publish tool is sending. Tests pass their own.
  recheckLock = publishLock,
  // Media Studio's publish routes for every video ({ matches(pathname), handle(req, res) }); null keeps PH read-only.
  publishStudio = null,
  integrations = {
    readPublishing, readMaster, readDeclaredStatus, buildSchedule,
    publishVariant, publishingFile, scheduleThumbnail, NEVER_POST,
    loadCatalogView, saveChannelTarget, readVideoFacts, videoStatus,
    loadAnalytics, refreshAnalytics, recheckTargets, runRecheck,
    isLinkedWorktree, approvedCopyIssue
  },
} = {}) {
  const {readPublishing,readMaster,readDeclaredStatus,buildSchedule,publishVariant,publishingFile,scheduleThumbnail,NEVER_POST,
    loadCatalogView,saveChannelTarget,readVideoFacts,videoStatus,loadAnalytics,refreshAnalytics,
    recheckTargets,runRecheck,isLinkedWorktree,approvedCopyIssue} = integrations;
  validateServerOptions({ host, port });
  if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
    throw new ServerContractError("workspace_root_invalid", "workspaceRoot must be an existing directory path.");
  }
  const workspaceStat = fs.lstatSync(workspaceRoot);
  if (workspaceStat.isSymbolicLink() || !workspaceStat.isDirectory()) {
    throw new ServerContractError("workspace_root_invalid", "workspaceRoot must be a real directory.");
  }
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  let generatedAt = timestampFrom(now);
  let catalog = catalogBuilder({ workspaceRoot: realWorkspaceRoot, generatedAt });
  let index = buildCatalogIndex({ catalog, keyForProductionId: catalogKeyForProductionId });
  let brandIcons = null; // platform logos from WAVE, read on first use
  const getBrandIcons = () => { if (!brandIcons) { try { brandIcons = brandIconLoader(); } catch { brandIcons = new Map(); } } return brandIcons; };
  let waveColors; // WAVE colour tokens (one stylesheet), read on first use; null when WAVE is unavailable
  const getWaveColors = () => { if (waveColors === undefined) { try { waveColors = waveColorLoader(); } catch { waveColors = null; } } return waveColors; };
  let waveMotion;
  const getWaveMotion = () => { if (waveMotion === undefined) { try { waveMotion = waveMotionLoader(); } catch { waveMotion = null; } } return waveMotion; };
  let uiIcons = null;
  const getUiIcons = () => { if (!uiIcons) { try { uiIcons = uiIconLoader(); } catch { uiIcons = new Map(); } } return uiIcons; };
  const snapshots = new Map();
  const reviewToken = crypto.randomBytes(32).toString('hex');
  // "Kiểm lại" lets the collector read a plan, wait on the provider and write the whole file back, so nothing else may
  // write plans meanwhile: one run at a time, no post save during a run, no run during a post save.
  let recheckRunning = false;
  let studioWrites = 0;
  function analyticsProductions() {
    const result = [];
    for (const [key, production] of index.byKey) {
      if (NEVER_POST.some(prefix => production.ownerPath?.startsWith(prefix))) continue;
      let ownerRoot; try { ownerRoot = resolveContained(realWorkspaceRoot, production.ownerPath); } catch { continue; }
      result.push({ key, ownerPath: production.ownerPath, title: production.title || production.slug, ownerRoot,
        publishing: readPublishing({ownerRoot, now: new Date(timestampFrom(now))}) });
    }
    return result;
  }
  function currentProduction(key) {
    if (!digestPattern.test(key ?? '') || !index.byKey.has(key)) {
      const error = new Error('Unknown production'); error.status = 404; throw error;
    }
    return index.byKey.get(key);
  }
  function workspaceFor(key) {
    const workspace = buildWorkspace({ workspaceRoot: realWorkspaceRoot, production: currentProduction(key) });
    snapshots.set(`${key}:${workspace.inputHash}`, workspace);
    while (snapshots.size > 24) snapshots.delete(snapshots.keys().next().value);
    return workspace;
  }

  // One human intervention on the runner. Shape is checked here; authority and freshness are
  // checked again by createRunEvent / cancelRun.
  function runIntervention({ key, workspace, request: body }) {
    const fail = message => { const e = new Error(message); e.status = 400; throw e; };
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid run intervention');
    const allowed = { 'spend-approval': ['kind', 'eventId', 'actionId', 'ceiling', 'binding', 'note'], checkpoint: ['kind', 'eventId', 'binding', 'note'], 'run-cancel': ['kind', 'runId', 'note'] }[body.kind];
    if (!allowed) fail('Unknown run intervention');
    for (const field of Object.keys(body)) if (!allowed.includes(field)) fail(`Field ${field} is not part of ${body.kind}`);
    const note = typeof body.note === 'string' ? body.note : '';
    if (body.kind === 'run-cancel') return { cancel: cancelRun({ workspaceRoot: realWorkspaceRoot, production: currentProduction(key), runId: body.runId, principal: 'human-review', note }) };
    const binding = body.binding;
    if (!binding || typeof binding.path !== 'string' || typeof binding.sha256 !== 'string') fail('A binding names the exact file and the sha256 you saw');
    const bindings = [{ path: binding.path, type: 'file', sha256: binding.sha256 }];
    const run = body.kind === 'spend-approval' ? { actionId: body.actionId, ceiling: body.ceiling } : { gate: 'promote-candidate' };
    return { event: createRunEvent({ workspaceRoot: realWorkspaceRoot, workspace, principal: 'human-review', kind: body.kind, run, bindings, note, eventId: body.eventId }) };
  }

  const handler = async (request, response) => {
    const method = request.method ?? "GET";
    // PH-DATA-001. A page on another name that resolves to this machine must not read the workspace (DNS rebinding).
    const ownHost = `127.0.0.1:${request.socket.localPort}`;
    if (request.headers.host !== ownHost) {
      const page = ['/', '/takegrain', '/takegrain/', '/production-house', '/production-house/'].includes((request.url ?? '').split('?', 1)[0]);
      if (page && ['GET', 'HEAD'].includes(method) && request.headers.host === `localhost:${request.socket.localPort}`) {
        response.writeHead(302, { Location: `http://${ownHost}/takegrain` }); response.end(); return;
      }
      sendJson(response, method, 403, { code: 'forbidden_host' }); return;
    }
    const requestedWorkspace=request.headers['x-ph-workspace'];
    if (requestedWorkspace && requestedWorkspace!==identity(realWorkspaceRoot)) {
      sendJson(response,method,409,{code:'workspace_changed'}); return;
    }
    if (request.url === '/__production-house/channels') {
      const host='127.0.0.1:'+request.socket.localPort;
      if(method!=='POST'||!requestedWorkspace||request.headers.host!==host||request.headers.origin!=='http://'+host||
        request.headers['x-ph-review-token']!==reviewToken||request.headers['content-type']!=='application/json'){
        sendJson(response,method,403,{code:'review_session_required'});return;
      }
      const chunks=[];let size=0;
      for await(const chunk of request){
        size+=chunk.length;
        if(size>2000000){sendJson(response,method,413,{code:'payload_too_large'});return;}
        chunks.push(chunk);
      }
      try {
        const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        sendJson(response,method,200,await social(realWorkspaceRoot,input));
      }catch(e){
        const message=e.code||e instanceof SyntaxError?'The data could not be read. Check the file and try again.':e.message;
        sendJson(response,method,400,{code:'channels_error',message});
      }
      return;
    }
    if (!publishStudio && method === 'POST' && !['/__production-house/workspace-file-action','/__production-house/feedback-queue','/__production-house/channel-target','/__production-house/workspace-feedback','/__production-house/workspace-learn','/__production-house/reference-link'].includes(request.url)) { sendJson(response,method,403,{code:'local_only',message:'This local copy is not connected to a provider.'}); return; }
    const learnPost = method === 'POST' && request.url === '/__production-house/workspace-learn';
    const feedbackPost = method === 'POST' && request.url === '/__production-house/workspace-feedback';
    const linkPost = method === 'POST' && request.url === '/__production-house/reference-link';
    const fileActionPath = request.url === '/__production-house/workspace-file-action';
    const fileActionPost = method === 'POST' && fileActionPath;
    // Decision 2026-11-10: PH hosts the publish write routes (publish-lib stays the only writer).
    const studioPathname = publishStudio ? (request.url ?? '').split(/[?#]/u, 1)[0] : '';
    if (publishStudio && publishStudio.matches(studioPathname)) {
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (!['GET', 'HEAD', 'POST'].includes(method)) { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== expectedHost || (method === 'POST' && request.headers.origin !== `http://${expectedHost}`)) {
        sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return;
      }
      // 423, not 409: the post editor reads 409 as "changed elsewhere" and reloads over the typed text.
      if (method === 'POST' && recheckRunning) { sendJson(response, method, 423, { schemaVersion: 1, code: 'recheck_running', error: RECHECK_SAVE_REFUSED }); return; }
      if (method === 'POST') studioWrites += 1;
      try { await publishStudio.handle(request, response); } finally { if (method === 'POST') studioWrites -= 1; }
      return;
    }
    if ((request.url ?? '').split(/[?#]/u, 1)[0] === '/__production-house/channel-target') {
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (method !== 'POST') { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== expectedHost || request.headers.origin !== `http://${expectedHost}`
        || request.headers['x-ph-review-token'] !== reviewToken || request.headers['content-type'] !== 'application/json') {
        sendJson(response, method, 403, { code: 'review_session_required' }); return;
      }
      const chunks = []; let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 4096) { sendJson(response, method, 413, { code: 'payload_too_large' }); return; }
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { sendJson(response, method, 400, { code: 'invalid_json' }); return; }
      const result = saveChannelTarget(realWorkspaceRoot, input, new Date(timestampFrom(now)));
      sendJson(response, method, result.status, result.body); return;
    }
    // Feedback queue (MF-PUB-051): the owner's notes for the AI, saved in one studio file. GET reads the live notes;
    // POST is the owner's lane (same local review session). The body names a video and a post by id only: every fact
    // the AI will read later is built here from the plan and the catalog, never taken from the page.
    if ((request.url ?? '').split(/[?#]/u, 1)[0] === '/__production-house/feedback-queue') {
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (!['GET', 'HEAD', 'POST'].includes(method)) { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== expectedHost) { sendJson(response, method, 403, { code: 'forbidden_host' }); return; }
      const clock = new Date(timestampFrom(now));
      try {
        if (method !== 'POST') { sendJson(response, method, 200, readQueue(realWorkspaceRoot, { now: clock })); return; }
        if (request.headers.origin !== `http://${expectedHost}` || request.headers['x-ph-review-token'] !== reviewToken
          || request.headers['content-type'] !== 'application/json') { sendJson(response, method, 403, { code: 'review_session_required' }); return; }
        const chunks = []; let length = 0;
        for await (const chunk of request) {
          length += chunk.length;
          if (length > 8192) { sendJson(response, method, 413, { code: 'payload_too_large' }); return; }
          chunks.push(chunk);
        }
        let input;
        try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { sendJson(response, method, 400, { code: 'invalid_json' }); return; }
        const result = saveOwnerEvent(realWorkspaceRoot, input, { production: key => (digestPattern.test(key) ? index.byKey.get(key) ?? null : null), now: clock });
        sendJson(response, method, result.status, result.body);
      } catch (error) {
        // A full file is refused before the write (507): nothing is lost, and the page says how to make room.
        if (error?.code === 'queue_too_large') sendJson(response, method, 507, { code: 'queue_too_large', message: `The queue file is full. Ask AI to archive the old one (${trusted(realWorkspaceRoot) ? 'docs/PRODUCTION-HOUSE.md' : QUEUE_FILE}), then try again.` });
        else sendJson(response, method, 500, { code: error?.code === 'queue_unsafe' ? 'queue_unsafe' : 'queue_failed', message: 'The feedback queue could not be read or written.' });
      }
      return;
    }
    // MF-ANA-003: local session only; no paths/commands supplied by browser; same publication lock in runner.
    if ((request.url ?? '').split(/[?#]/u, 1)[0] === '/__production-house/analytics-refresh') {
      const host = `127.0.0.1:${request.socket.localPort}`;
      if (method !== 'POST') { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== host || request.headers.origin !== `http://${host}` || request.headers['x-ph-review-token'] !== reviewToken || request.headers['content-type'] !== 'application/json') {
        sendJson(response, method, 403, {code:'review_session_required'}); return;
      }
      const chunks=[]; let size=0;
      for await (const c of request) { size+=c.length; if(size>4096){sendJson(response,method,413,{code:'payload_too_large'});return;} chunks.push(c); }
      let input; try { input=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {sendJson(response,method,400,{code:'invalid_json'});return;}
      if(!input || Array.isArray(input) || typeof input !== 'object' || Object.keys(input).length){sendJson(response,method,400,{code:'invalid_input'});return;}
      if(recheckRunning || studioWrites){sendJson(response,method,409,{code:'publish_busy'});return;}
      recheckRunning=true;
      try {sendJson(response,method,200,await refreshAnalytics({root:realWorkspaceRoot,productions:analyticsProductions(),now:new Date(timestampFrom(now))}));}
      catch(error){sendJson(response,method,409,{code:'analytics_refresh_failed',message: error.code === 'wrong_root' ? 'TakeGrain is serving a different checkout.' : 'Not updated. A post may be going out right now; try again later.'});}
      finally{recheckRunning=false;}
      return;
    }
    // "Kiểm lại" (MF-STA-006): the same local review session asks the provider about posts past their time. The body
    // may name one video by its key and nothing else; which posts, which folder and which command are decided here.
    if ((request.url ?? '').split(/[?#]/u, 1)[0] === '/__production-house/publish-recheck') {
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (method !== 'POST') { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== expectedHost || request.headers.origin !== `http://${expectedHost}`
        || request.headers['x-ph-review-token'] !== reviewToken || request.headers['content-type'] !== 'application/json') {
        sendJson(response, method, 403, { code: 'review_session_required' }); return;
      }
      const chunks = []; let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 4096) { sendJson(response, method, 413, { code: 'payload_too_large' }); return; }
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { sendJson(response, method, 400, { code: 'invalid_json' }); return; }
      const named = input && typeof input === 'object' && !Array.isArray(input) && Object.hasOwn(input, 'productionKey');
      const only = named ? input.productionKey : null;
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => k !== 'productionKey')
        || (named && (typeof only !== 'string' || !digestPattern.test(only) || !index.byKey.has(only)))) {
        sendJson(response, method, 400, { code: 'invalid_input' }); return;
      }
      const busy = recheckRunning ? 'recheck_running' : studioWrites ? 'studio_busy' : null;
      if (busy) { sendJson(response, method, 409, { code: busy, message: RECHECK_BUSY[busy] }); return; }
      recheckRunning = true;
      let release = null;
      try {
        const clock = () => new Date(timestampFrom(now));
        const productions = [];
        for (const [key, production] of index.byKey) {
          let ownerRoot;
          try { ownerRoot = resolveContained(realWorkspaceRoot, production.ownerPath); } catch { continue; }
          productions.push({ key, ownerPath: production.ownerPath, ownerRoot, publishing: readPublishing({ ownerRoot, now: clock() }) });
        }
        const { targets, waiting, unreachable } = recheckTargets(productions, { only });
        // The publish tool's own lock, held from before the first plan is read by the collector until the last is written.
        if (targets.length) {
          try { release = recheckLock(realWorkspaceRoot); }
          catch (error) { const code = error?.code === 'wrong_root' ? 'wrong_root' : 'publish_busy'; sendJson(response, method, 409, { code, message: RECHECK_BUSY[code] }); return; }
        }
        const found = await runRecheck({ root: realWorkspaceRoot, targets, runner: recheckRunner, read: t => readPublishing({ ownerRoot: t.ownerRoot, now: clock() }) });
        sendJson(response, method, 200, { schemaVersion: 1, ...found, remaining: waiting - (found.checked - found.unanswered), unreachable });
      } catch { sendJson(response, method, 500, { code: 'recheck_failed', message: 'The check did not run. Try again later.' }); }
      finally { try { release?.(); } finally { recheckRunning = false; } }
      return;
    }
    // "Dời lịch" (MF-PUB-052): the owner moves one Buffer-queued post to a new time. Same session guard as "Kiểm lại";
    // the body names a video key, one of its routes, the time the page showed and the new time, nothing else. PH checks
    // the request against its own read of the plan, takes the publish lock, and lets tooling/publish do the move.
    if ((request.url ?? '').split(/[?#]/u, 1)[0] === '/__production-house/publish-reschedule') {
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (method !== 'POST') { sendJson(response, method, 405, methodNotAllowed); return; }
      if (request.headers.host !== expectedHost || request.headers.origin !== `http://${expectedHost}`
        || request.headers['x-ph-review-token'] !== reviewToken || request.headers['content-type'] !== 'application/json') {
        sendJson(response, method, 403, { code: 'review_session_required' }); return;
      }
      const chunks = []; let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 4096) { sendJson(response, method, 413, { code: 'payload_too_large' }); return; }
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { sendJson(response, method, 400, { code: 'invalid_json' }); return; }
      const refuse = (status, code, extra = {}) => sendJson(response, method, status, { code, message: MOVE_SAY[code] ?? RECHECK_BUSY[code], ...extra });
      const fields = ['productionKey', 'routeId', 'from', 'at'];
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== fields.length
        || fields.some(f => typeof input[f] !== 'string') || !digestPattern.test(input.productionKey) || !index.byKey.has(input.productionKey)
        || !ROUTE_ID.test(input.routeId) || Number.isNaN(Date.parse(input.from))) { refuse(400, 'invalid_input'); return; }
      if (isLinkedWorktree(realWorkspaceRoot)) { refuse(409, 'wrong_root'); return; }
      const busy = recheckRunning ? 'recheck_running' : studioWrites ? 'studio_busy' : null;
      if (busy) { refuse(409, busy); return; }
      recheckRunning = true; // one flag for every run that hands the plans to the publish tool: saves wait (423), runs do not overlap
      let release = null, ran = false;
      try {
        const clock = () => new Date(timestampFrom(now));
        const production = index.byKey.get(input.productionKey);
        let ownerRoot;
        try { ownerRoot = resolveContained(realWorkspaceRoot, production.ownerPath); } catch { refuse(409, 'not_found'); return; }
        // Frozen former-employer videos: by the catalog's path and by where that path really leads (a link into the folder).
        const real = `${path.relative(realWorkspaceRoot, ownerRoot).split(path.sep).join('/')}/`;
        if (NEVER_POST.some(prefix => String(production.ownerPath ?? '').startsWith(prefix) || real.startsWith(prefix))) { refuse(409, 'frozen'); return; }
        const read = () => readPublishing({ ownerRoot, now: clock() })?.posts ?? [];
        // The tool's `--post` matches a route id or a platform name, so the id must name exactly one post of this plan.
        const named = read().filter(p => p.routeId === input.routeId || p.platform === input.routeId);
        const post = named.length === 1 && named[0].routeId === input.routeId ? named[0] : null;
        const blocked = moveBlock(post, clock().getTime());
        if (blocked) { refuse(409, blocked); return; }
        if (Date.parse(input.from) !== Date.parse(post.schedule)) { refuse(409, 'stale_view'); return; }
        const target = moveTarget(post, input.at, clock().getTime());
        if (!target.at) { refuse(400, target.code); return; }
        try { release = recheckLock(realWorkspaceRoot); }
        catch (error) { refuse(409, error?.code === 'wrong_root' ? 'wrong_root' : 'publish_busy'); return; }
        // Under the lock, just before the run: the tool sends Buffer the time only, but a plan that drifted from its
        // approval is shown to the owner before anything moves.
        const copy = approvedCopyIssue({ projectDir: ownerRoot, routeId: input.routeId });
        if (copy) { refuse(409, copy.code, copy.detail ? { detail: copy.detail } : {}); return; }
        let failure = null;
        ran = true;
        try { await rescheduleRunner({ root: realWorkspaceRoot, projectDir: ownerRoot, routeId: input.routeId, at: target.at }); } catch (error) { failure = error; }
        // The answer is the plan as PH reads it afterwards, never the tool's word alone: the tool saves the new time
        // only after Buffer read back with it, so a plan that shows it means the move is done.
        const after = read().find(p => p.routeId === input.routeId);
        if (Date.parse(after?.schedule ?? '') === Date.parse(target.at)) { sendJson(response, method, 200, { schemaVersion: 1, moved: true, schedule: after.schedule }); return; }
        if (failure?.refused) { refuse(409, failure.refused === 'buffer' ? 'refused' : 'tool_refused', failure.said ? { detail: failure.said } : {}); return; }
        refuse(502, 'uncertain');
      } catch { refuse(ran ? 502 : 500, ran ? 'uncertain' : 'failed'); }
      finally { try { release?.(); } finally { recheckRunning = false; } }
      return;
    }
    if ((fileActionPath && !fileActionPost) || (method !== "GET" && method !== "HEAD" && !learnPost && !feedbackPost && !fileActionPost && !linkPost)) {
      sendJson(response, method, 405, methodNotAllowed);
      return;
    }

    try {
      validateRawRequestPath(request.url);
    } catch {
      sendJson(response, method, 403, { schemaVersion: 1, code: "forbidden" });
      return;
    }

    let url;
    try {
      url = new URL(request.url, "http://127.0.0.1");
    } catch {
      sendJson(response, method, 403, { schemaVersion: 1, code: "forbidden" });
      return;
    }

    // MF-CAT-017. Distinguish local checkouts without sending filenames to the launcher.
    if (url.pathname === '/__production-house/instance' && method === 'HEAD') {
      response.writeHead(204, { 'cache-control':'no-store', 'x-ph-workspace': identity(realWorkspaceRoot) });
      response.end(); return;
    }
    if (url.pathname === '/favicon.ico') { send(response, method, 204, '', 'image/x-icon'); return; }
    // The preview pane opens the server root; send it to the studio UI instead of a JSON 404.
    if (['/', '/takegrain/', '/production-house/'].includes(url.pathname)) {
      response.writeHead(302, { Location: '/takegrain' });
      response.end();
      return;
    }
    // Platform logos for the posting calendar, served from WAVE's icon library (see brand-icons.mjs). Read-only.
    if (url.pathname === '/production-house/brand-icons.json') {
      sendJson(response, method, 200, { schemaVersion: 1, source: 'wave icons-library · hugeicons solid · Brand Logo', platforms: [...getBrandIcons().keys()] });
      return;
    }
    if (url.pathname === '/production-house/wave/colors.css' || url.pathname === '/production-house/wave/motion.css') {
      const css = url.pathname.endsWith('/colors.css') ? getWaveColors() : getWaveMotion();
      if (css === null) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      send(response, method, 200, css, 'text/css; charset=utf-8');
      return;
    }
    if (url.pathname === '/production-house/ui-icons.json') {
      sendJson(response, method, 200, { schemaVersion: 1, source: 'wave icons-library · hugeicons solid', icons: [...getUiIcons().keys()] });
      return;
    }
    if (url.pathname === '/production-house/source-poster') {
      const key=url.searchParams.get('key');
      const image=stylePoster(key);
      if (!image) { sendJson(response, method, 404, {schemaVersion:1,code:'not_found'}); return; }
      send(response, method, 200, image, key.endsWith('.webp')?'image/webp':'image/jpeg');
      return;
    }
    if (url.pathname === '/production-house/repo-cover.jpg') {
      const image = cachedCover(url.searchParams.get('id'));
      if (!image) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      send(response, method, 200, image, 'image/jpeg');
      return;
    }
    if (url.pathname === '/production-house/thumbnail.svg') {
      const svg = thumbnailArt(url.searchParams.get('kind'), url.searchParams.get('id'));
      if (!svg) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      send(response, method, 200, svg, 'image/svg+xml; charset=utf-8');
      return;
    }
    const uiIcon = /^\/production-house\/ui-icons\/([a-z-]+)\.svg$/.exec(url.pathname);
    if (uiIcon) {
      const svg = getUiIcons().get(uiIcon[1]);
      if (svg === undefined) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      send(response, method, 200, svg, 'image/svg+xml; charset=utf-8');
      return;
    }
    const brandIcon = /^\/production-house\/brand-icons\/([a-z-]+)\.svg$/.exec(url.pathname);
    if (brandIcon) {
      const svg = getBrandIcons().get(brandIcon[1]);
      if (svg === undefined) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      send(response, method, 200, svg, 'image/svg+xml; charset=utf-8');
      return;
    }
    const staticRoute = staticRoutes.get(url.pathname);
    if (staticRoute !== undefined) {
      try {
        const filePath = resolveStaticFile({
          workspaceRoot: realWorkspaceRoot,
          requestedPath: staticRoute.path,
        });
        if (filePath === null) {
          sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" });
          return;
        }
        if (staticRoute.path === 'shared/video/knowledge.json') {
          sendJson(response,method,200,loadKnowledge(realWorkspaceRoot,readLearned(realWorkspaceRoot)));
          return;
        }
        const content=staticRoute.contentType.startsWith('text/html')
          ? fs.readFileSync(filePath,'utf8').replace('__PH_WORKSPACE__',identity(realWorkspaceRoot))
            .replace('__PH_STUDIO__',trusted(realWorkspaceRoot)?'connected':'local')
            .replace('__PH_MODE__',trusted(realWorkspaceRoot)?'Studio connected':'Studio on this computer')
          : fs.readFileSync(filePath);
        send(response, method, 200, content, staticRoute.contentType);
      } catch (error) {
        if (error instanceof ServerContractError) {
          sendJson(response, method, 403, { schemaVersion: 1, code: "forbidden" });
          return;
        }
        throw error;
      }
      return;
    }

    // Style-library frames: only images listed in shared/video/art-styles.json, under that style's frames/ folder.
    if (url.pathname === '/production-house/style-frame') {
      const styleId = url.searchParams.get('style') ?? '';
      const file = url.searchParams.get('file') ?? '';
      if (!/^[a-z][a-z0-9-]{1,60}$/u.test(styleId) || !/^[a-z0-9][a-z0-9-]{0,60}\.jpg$/u.test(file) || [...url.searchParams.keys()].length !== 2) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_style_frame' }); return;
      }
      try {
        const catalogPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/art-styles.json' });
        const listed = catalogPath && JSON.parse(fs.readFileSync(catalogPath, 'utf8')).styles?.find(s => s.id === styleId)?.frames?.some(f => f.file === file);
        const framePath = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: !trusted(realWorkspaceRoot) && styleId==='soft-clay' && file==='flower.jpg'
          ? 'shared/video/film-styles/posters/swiss-motion.jpg'
          : `shared/video/art-styles/${styleId}/frames/${file}` }) : null;
        if (!framePath) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        send(response, method, 200, fs.readFileSync(framePath), 'image/jpeg');
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'style_catalog_unreadable' });
      }
      return;
    }

    // Reference videos: only files listed in shared/video/references/references.json, as media/<id>.mp4 or
    // media/<id>-contact.jpg. Byte ranges are served so the player can seek; nothing is written.
    if (url.pathname === '/production-house/reference-media') {
      const id = url.searchParams.get('id') ?? '';
      const kind = url.searchParams.get('kind') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{2,60}$/u.test(id) || !['video', 'sheet'].includes(kind) || [...url.searchParams.keys()].length !== 2) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_reference_media' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/references/references.json' });
        const entry = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).references?.find(r => r.id === id);
        const rel = kind === 'video' ? `media/${id}.mp4` : `media/${id}-contact.jpg`;
        const listed = entry && (kind === 'video' ? entry.localFile === rel : entry.contactSheet === rel);
        const file = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: `shared/video/references/${rel}` }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: kind === 'video' ? 'video/mp4' : 'image/jpeg' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'reference_index_unreadable' });
      }
      return;
    }

    // MF-KNOWLEDGE-004. Resolve an indexed sample, never a path supplied by a viewer.
    if (url.pathname === '/production-house/style-sample') {
      const id = url.searchParams.get('id') ?? '', as = url.searchParams.get('as');
      if (!/^[a-z0-9][a-z0-9-]{1,80}$/u.test(id) || !['video','poster'].includes(as) || url.searchParams.size !== 2) {
        sendJson(response, method, 400, {code:'invalid_sample'}); return;
      }
      try {
        const local = requestedPath => resolveStaticFile({ workspaceRoot:realWorkspaceRoot, requestedPath });
        const index = local('shared/video/style-samples.json');
        const entry = readLearned(realWorkspaceRoot,id).length ? {video:'film.mp4',poster:'poster.jpg'}
          : index && JSON.parse(fs.readFileSync(index, 'utf8')).samples.find(item => item.id === id);
        const name = entry?.[as], poster = as === 'poster';
        const allowed = poster ? /^(?:proof\/)?[\w-]+\.jpg$/u : /^[\w-]+\.mp4$/u;
        let file;
        if (entry?.demo && /^(pop|bloom)$/.test(entry.demo) && !trusted(realWorkspaceRoot)) {
          const slug=entry.demo;
          const movie='projects/demo/'+slug+'/output/'+slug.toUpperCase()+'.mp4';
          if (local(movie)) file=poster ? local('shared/video/film-styles/posters/'+(slug==='pop'?'brick-toy':'swiss-motion')+'.jpg') : local(movie);
        } else file = typeof name === 'string' && allowed.test(name) && local('output/' + id + '/' + name);
        if (!file) { sendJson(response, method, 404, {code:'not_found'}); return; }
        streamFile(request, response, method, {file, size:fs.statSync(file).size, mime:poster ? 'image/jpeg' : 'video/mp4'});
      } catch (error) {
        sendJson(response, method, error instanceof ServerContractError ? 403 : 422, {code:'sample_unavailable'});
      }
      return;
    }

    // MF-KNOWLEDGE-002. Only the registered primary clip for this move can be served.
    if (url.pathname === '/production-house/token-motion' || url.pathname === '/production-house/token-poster') {
      const poster = url.pathname.endsWith('/token-poster');
      const id = url.searchParams.get('id') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{1,80}$/u.test(id) || url.searchParams.size !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_token_motion' }); return;
      }
      try {
        const local = requestedPath => resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath });
        const source = local('shared/video/motion-techniques.json');
        const entry = source && JSON.parse(fs.readFileSync(source, 'utf8')).techniques.find(t => t.id === id);
        const listed = entry?.code?.startsWith('.agents/skills/kinetic-ui-video/assets/') &&
          /^output\/token-kinetic-[\w-]+\/(?:[\w-]+\/)*[\w-]+\.mp4$/u.test(entry.example);
        const file = listed && local(poster ? 'output/token-kinetic-review-20261217/posters/' + id + '.jpg' : entry.example);
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: poster ? 'image/jpeg' : 'video/mp4' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'motion_index_unreadable' });
      }
      return;
    }

    // Library covers (MF-LIB-022): cards with no image of their own borrow frame 0 of the latest render of a video the
    // data links them to (styleRef / recipeRef / a move's files inside the video). The list names which `kind:id` have one;
    // the image route cuts the frame into the git-ignored .cache once. Read-only; an unlinked id is a 404.
    if (url.pathname === '/production-house/library-covers.json' || url.pathname === '/production-house/library-cover') {
      const read = rel => { try { const f = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: rel }); return f ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; } catch { return null; } };
      const items = [...(read('shared/video/knowledge.json')?.items ?? []).filter(i => i.kind === 'recipe' || i.kind === 'move'),
        ...(read('shared/video/style-registry.json')?.styles ?? []).map(s => ({ kind: 'look', id: s.ref, open: [] }))];
      // PH-UI-001. Never derive testimonial covers from participant footage, even after a new render.
      const interviews = new Set(items.filter(it =>
        (it.kind === 'look' && /^media-forge\.live-testimonial(?:@|$)/.test(it.id)) ||
        (it.kind === 'recipe' && it.id === 'live-testimonial-clip')
      ).map(it => it.kind + ':' + it.id));
      const links = linkCovers(realWorkspaceRoot, items.filter(it => !interviews.has(it.kind + ':' + it.id)));
      if (url.pathname.endsWith('.json')) { sendJson(response, method, 200, { schemaVersion: 1, keys: [...links.keys(), ...interviews], artworkKeys, repos: cachedRepos() }); return; }
      const kind = url.searchParams.get('kind') ?? '', id = url.searchParams.get('id') ?? '';
      if (!['look', 'recipe', 'move'].includes(kind) || !/^[A-Za-z0-9][A-Za-z0-9._@-]{0,100}$/u.test(id) || [...url.searchParams.keys()].length !== 2) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_library_cover' }); return;
      }
      const key = kind + ':' + id;
      if (interviews.has(key)) {
        const file = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'tooling/production-house/projector/live-testimonial.webp' });
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: 'image/webp' });
        return;
      }
      const render = links.get(key);
      const file = render ? await coverFrame(realWorkspaceRoot, render, (cmd, args) => promisify(execFile)(cmd, args, { timeout: 30_000 })) : null;
      if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
      streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: 'image/jpeg' });
      return;
    }

    // Film style posters: only ids in shared/video/film-styles/index.json whose row lists posters/<id>.jpg (local-only
    // CC BY 4.0 thumbnails, shown on the knowledge cards). Read-only.
    if (url.pathname === '/production-house/style-poster') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{1,60}$/u.test(id) || [...url.searchParams.keys()].length !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_style_poster' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/film-styles/index.json' });
        const listed = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).entries?.find(e => e.id === id)?.poster === `posters/${id}.jpg`;
        const file = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: `shared/video/film-styles/posters/${id}.jpg` }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: 'image/jpeg' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'film_style_index_unreadable' });
      }
      return;
    }

    // Music beds (Âm thanh library): only beds of shared/video/music-beds.json with use "file" whose file is
    // universal-assets/bg-music/<name>.mp3 (licensed copies; in-app beds have no file). Byte ranges for seeking. Read-only.
    if (url.pathname === '/production-house/music-bed') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{1,60}$/u.test(id) || [...url.searchParams.keys()].length !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_music_bed' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/music-beds.json' });
        const bed = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).beds?.find(b => b.id === id);
        const listed = bed?.use === 'file' && /^universal-assets\/bg-music\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.mp3$/u.test(bed.file ?? '') && !bed.file.includes('..');
        const file = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: bed.file }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: 'audio/mpeg' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'music_beds_unreadable' });
      }
      return;
    }

    // Sound effects (Âm thanh library, owner 2026-11-10): only sounds of the generated shared/video/sfx.json, whose file is
    // universal-assets/sound-effect/<name>.wav|mp3 (files with a source line in SOURCES.md). Byte ranges. Read-only.
    if (url.pathname === '/production-house/sfx') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/u.test(id) || id.includes('..') || [...url.searchParams.keys()].length !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_sfx' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/sfx.json' });
        const sound = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).sounds?.find(s => s.id === id);
        let relative = sound && /^universal-assets\/sound-effect\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(wav|mp3)$/u.test(sound.file ?? '') && !sound.file.includes('..') ? sound.file : null;
        // Else a sound of the full local library (MF-LIB-020): its `path` under universal-assets/sound-effect, CC0 packs included.
        if (!relative) {
          const libraryPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'universal-assets/sound-effect/index.json' });
          const entry = libraryPath && JSON.parse(fs.readFileSync(libraryPath, 'utf8')).sounds?.find(s => s.id === id);
          if (entry && typeof entry.path === 'string' && entry.path.length <= 200 && !entry.path.includes('..') && /^[A-Za-z0-9][A-Za-z0-9 ._()-]*(\/[A-Za-z0-9][A-Za-z0-9 ._()-]*)*\.(wav|mp3|ogg|flac|m4a|aac|webm)$/u.test(entry.path)) relative = `universal-assets/sound-effect/${entry.path}`;
        }
        const file = relative ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: relative }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        const mime = { wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', webm: 'audio/webm' }[relative.split('.').pop()];
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'sfx_index_unreadable' });
      }
      return;
    }

    // EditAtlas demos (MF-LIB-031): only slugs shared/video/editatlas/demos.json lists as rendered, at exactly
    // demos/<slug>.mp4 (as=video) or .jpg (as=poster); local-only files made by tooling/video/editatlas-demo.mjs. Read-only.
    if (url.pathname === '/production-house/editatlas-demo') {
      const id = url.searchParams.get('id') ?? '', as = url.searchParams.get('as') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{1,100}$/u.test(id) || !['video', 'poster'].includes(as) || [...url.searchParams.keys()].length !== 2) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_editatlas_demo' }); return;
      }
      try {
        const listPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/editatlas/demos.json' });
        const listed = listPath && JSON.parse(fs.readFileSync(listPath, 'utf8')).demos?.some(d => d.slug === id && d.ok === true);
        const file = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: `shared/video/editatlas/demos/${id}.${as === 'video' ? 'mp4' : 'jpg'}` }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: as === 'video' ? 'video/mp4' : 'image/jpeg' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'editatlas_demos_unreadable' });
      }
      return;
    }

    // Prompt thumbnails: only rows of shared/video/motion-prompts/index.json whose `thumb` is thumbs/<id>.jpg (local-only
    // 320×180 frames made by `motion-prompts.mjs thumbs`, shown on the knowledge cards). Read-only.
    if (url.pathname === '/production-house/prompt-thumb') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/u.test(id) || id.includes('..') || [...url.searchParams.keys()].length !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_prompt_thumb' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/video/motion-prompts/index.json' });
        const listed = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).entries?.find(e => e.id === id)?.thumb === `thumbs/${id}.jpg`;
        const file = listed ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: `shared/video/motion-prompts/thumbs/${id}.jpg` }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: 'image/jpeg' });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'motion_prompt_index_unreadable' });
      }
      return;
    }

    // Showcase stills: only images listed as stills in shared/showcase/library.json, at exactly media/<id>.jpg|png|webp.
    // Pending references have no local copy and are never fetched from their CDN here. Read-only.
    if (url.pathname === '/production-house/showcase-media') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[a-z0-9][a-z0-9-]{2,60}$/u.test(id) || [...url.searchParams.keys()].length !== 1) {
        sendJson(response, method, 400, { schemaVersion: 1, code: 'invalid_showcase_media' }); return;
      }
      try {
        const indexPath = resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: 'shared/showcase/library.json' });
        const rel = indexPath && JSON.parse(fs.readFileSync(indexPath, 'utf8')).stills?.find(s => s.id === id)?.localFile;
        const ext = typeof rel === 'string' && rel.startsWith(`media/${id}.`) ? rel.slice(`media/${id}.`.length) : '';
        const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext];
        const file = mime ? resolveStaticFile({ workspaceRoot: realWorkspaceRoot, requestedPath: `shared/showcase/${rel}` }) : null;
        if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: 'not_found' }); return; }
        streamFile(request, response, method, { file, size: fs.statSync(file).size, mime });
      } catch (error) {
        if (error instanceof ServerContractError) { sendJson(response, method, 403, { schemaVersion: 1, code: 'forbidden' }); return; }
        sendJson(response, method, 422, { schemaVersion: 1, code: 'showcase_index_unreadable' });
      }
      return;
    }

    if (url.pathname.startsWith('/__production-house/workspace') || linkPost) {
      const hostHeader = request.headers.host;
      const expectedHost = `127.0.0.1:${request.socket.localPort}`;
      if (hostHeader !== expectedHost) {
        sendJson(response, method, 403, { code: 'forbidden_host' }); return;
      }
      try {
        if (url.pathname === '/__production-house/workspace-session') {
          sendJson(response, method, 200, { token: reviewToken, authority: 'local-review-only', localFileActions }); return;
        }
        if (learnPost || feedbackPost || fileActionPost || linkPost) {
          if (request.headers.origin !== `http://${expectedHost}` || request.headers['x-ph-review-token'] !== reviewToken || request.headers['content-type'] !== 'application/json') {
            sendJson(response, method, 403, { code: 'review_session_required' }); return;
          }
          const chunks = []; let length = 0;
          for await (const chunk of request) {
            length += chunk.length;
            if (length > 16_384) { sendJson(response, method, 413, { code: 'payload_too_large' }); return; }
            chunks.push(chunk);
          }
          let input;
          try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { sendJson(response, method, 400, { code: 'invalid_json' }); return; }
          if (!input || typeof input !== 'object' || Array.isArray(input)) { sendJson(response, method, 400, { code: 'invalid_input' }); return; }
          // MF-LIB-015: the same local review session saves a link; only `url` is read, the server picks the file.
          if (linkPost) {
            if (Object.keys(input).some(k => k !== 'url') || typeof input.url !== 'string' || input.url.length > 600) { sendJson(response, method, 400, { code: 'invalid_link', message: 'This link is not valid.' }); return; }
            let result;
            try { result = await linkSaver({ root: realWorkspaceRoot, url: input.url }); }
            catch (error) { sendJson(response, method, 422, { code: 'link_not_saved', message: String(error?.message ?? 'The link could not be saved.').slice(0, 200) }); return; }
            sendJson(response, method, 200, { status: result.status, id: result.id, title: result.title, need: result.need ?? '', note: result.note ?? '' }); return;
          }
          // MF-PUB-038: same-origin local session, fixed action set and server-resolved file identity.
          if (fileActionPost) {
            if (!localFileActions) { sendJson(response, method, 409, { code: 'local_files_unavailable' }); return; }
            if (Object.keys(input).some(k => !['productionKey', 'routeId', 'fileId', 'action'].includes(k))
              || !['open', 'reveal'].includes(input.action)) {
              sendJson(response, method, 400, { code: 'invalid_file_action' }); return;
            }
            const production = currentProduction(input.productionKey);
            const file = publishingFile({ ownerRoot: resolveContained(realWorkspaceRoot, production.ownerPath), routeId: input.routeId, fileId: input.fileId });
            if (!file) { sendJson(response, method, 404, { code: 'posting_file_unavailable' }); return; }
            try { await localFileOpener(file, input.action); }
            catch { sendJson(response, method, 422, { code: 'file_open_failed' }); return; }
            sendJson(response, method, 200, { action: input.action, status: 'requested' }); return;
          }
          const workspace = workspaceFor(input.productionKey);
          // MF-REVIEW-013. The rating cannot submit a feedback decision or select a filesystem path.
          if (learnPost) {
            const item = workspace.items.find(it => it.id === input.itemId);
            if (input.good !== true || Object.keys(input).some(k => !['good','productionKey','inputHash','itemId','itemHash','keep'].includes(k))
              || workspace.inputHash !== input.inputHash || item?.kind !== 'outputs' || item.mime !== 'video/mp4'
              || item.sha256 !== input.itemHash || item.status !== 'source' || item.lifecycle === 'rejected-history') {
              sendJson(response,method,409,{code:'invalid_sample',message:'Choose the current MP4 again.'}); return;
            }
            try {
              const result = await learnStyle(realWorkspaceRoot,workspace.production.ownerPath+'/'+item.path,
                {good:true,keep:input.keep,expected:item.sha256});
              sendJson(response,method,200,result);
            } catch (e) {
              sendJson(response,method,422,{code:'sample_failed',message:e.code?'The sample could not be saved. Check FFmpeg and write access.':e.message});
            }
            return;
          }
          // Interventions on the runner (spend approval, checkpoint, stop) pass through this same gate
          // and the same human lane. The server records them; it never starts an action.
          if (input.runEvent !== undefined) {
            sendJson(response, method, 200, runIntervention({ key: input.productionKey, workspace, request: input.runEvent })); return;
          }
          // This route is reached only through the interactive loopback review session, so it is the
          // one human lane. The principal is fixed here and never read from the request body.
          const event = createFeedback({ workspaceRoot: realWorkspaceRoot, workspace, input, principal: 'human-review' });
          sendJson(response, method, 200, { event }); return;
        }
        const ids = url.searchParams.getAll('id');
        const key = ids.length === 1 ? ids[0] : null;
        currentProduction(key);
        if (url.pathname === '/__production-house/workspace-runs') {
          const production = currentProduction(key);
          sendJson(response, method, 200, { schemaVersion: 1, authoritative: false, ...listRuns({ workspaceRoot: realWorkspaceRoot, production }),
            interventions: interventions({ workspaceRoot: realWorkspaceRoot, production }), refreshedAt: timestampFrom(now) }); return;
        }
        // The posted video (publish/variants) for the Tổng quan player: declared in the plan, real file, read-only.
        if (url.pathname === '/__production-house/workspace-variant') {
          const production = currentProduction(key);
          const media = publishVariant({ ownerRoot: resolveContained(realWorkspaceRoot, production.ownerPath), variant: url.searchParams.get('variant') });
          if (!media) { sendJson(response, method, 404, { code: 'not_found' }); return; }
          streamFile(request, response, method, media); return;
        }
        if (url.pathname === '/__production-house/workspace') {
          const workspace = workspaceFor(key);
          // The store reports its own health so a reviewer is told about a rejected or truncated
          // record instead of silently seeing a shorter list.
          const store = readFeedbackStore({ workspaceRoot: realWorkspaceRoot, workspace });
          // Stage and owner to-dos of this video, by the same rule as its card in Tất cả video (MF-STA-005). Derived per
          // request, outside the workspace model and its inputHash.
          const at = new Date(timestampFrom(now));
          let status = null; try { status = videoStatus(readVideoFacts(realWorkspaceRoot, currentProduction(key), at), at); } catch { /* the page falls back to the declared status */ }
          sendJson(response, method, 200, { workspace, videoStatus: status, events: store.events, eventStore: { rejected: store.rejected, total: store.total, truncated: store.truncated },
            audit: projectAuditState({ recipe: workspace.recipe, eventStore: store }),
            decisionInbox: projectDecisionInbox({ items: workspace.items, eventStore: store }), refreshedAt: timestampFrom(now) }); return;
        }
        const workspace = snapshots.get(`${key}:${url.searchParams.get('snapshot')}`);
        if (!workspace) { sendJson(response, method, 409, { code: 'snapshot_expired_refresh_workspace' }); return; }
        if (url.pathname === '/__production-house/workspace-context') {
          // Rebuild before handoff: a cached snapshot cannot assert current source truth.
          const fresh = workspaceFor(key);
          if (fresh.inputHash !== workspace.inputHash) { sendJson(response, method, 409, { code: 'stale_workspace' }); return; }
          const eventId = url.searchParams.get('event');
          const savedEvents = listFeedback({ workspaceRoot: realWorkspaceRoot, workspace });
          const feedback = eventId ? savedEvents.find(e => e.id === eventId) : null;
          if (eventId && !feedback) { sendJson(response, method, 404, { code: 'unknown_feedback_event' }); return; }
          sendJson(response, method, 200, contextPacket(workspace, url.searchParams.get('item'), feedback?.note ?? url.searchParams.get('objective') ?? undefined, feedback, savedEvents)); return;
        }
        if (url.pathname === '/__production-house/workspace-asset') {
          const asset = readWorkspaceItem({ workspaceRoot: realWorkspaceRoot, workspace, itemId: url.searchParams.get('item'), expectedHash: url.searchParams.get('revision'), range: request.headers.range });
          response.writeHead(asset.range ? 206 : 200, {
            'content-type': asset.item.mime,
            'content-length': Math.max(0, asset.end - asset.start + 1),
            'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'; sandbox",
            ...(asset.range ? { 'content-range': `bytes ${asset.start}-${asset.end}/${asset.size}` } : {}),
          });
          if (method === 'HEAD' || asset.size === 0) response.end();
          else fs.createReadStream(asset.file, { start: asset.start, end: asset.end }).on('error', () => response.destroy()).pipe(response);
          return;
        }
      } catch (error) {
        if (error instanceof RunnerError) { sendJson(response, method, 409, { code: 'runner_refused', reason: error.code, message: error.message }); return; }
        sendJson(response, method, error.status ?? 422, { code: 'workspace_request_failed', message: error.status ? error.message : 'Source unavailable or invalid; refresh and inspect project inputs.' }); return;
      }
      sendJson(response, method, 404, { code: 'not_found' }); return;
    }

    if (url.pathname === "/__production-house/catalog") {
      if (url.searchParams.get('refresh') === '1') {
        const nextTime = timestampFrom(now);
        const nextCatalog = catalogBuilder({ workspaceRoot: realWorkspaceRoot, generatedAt: nextTime });
        const nextIndex = buildCatalogIndex({ catalog: nextCatalog, keyForProductionId: catalogKeyForProductionId });
        generatedAt = nextTime; catalog = nextCatalog; index = nextIndex;
      }
      sendJson(response, method, 200, index.catalog);
      return;
    }
    // Publishing summary per production, read fresh from each publish plan (owner: tooling/publish).
    if (url.pathname === "/__production-house/publishing") {
      const summaries = {};
      for (const [key, production] of index.byKey) {
        let ownerRoot;
        try { ownerRoot = resolveContained(realWorkspaceRoot, production.ownerPath); } catch { continue; }
        const publishing = readPublishing({ ownerRoot });
        if (publishing) summaries[key] = { summary: publishing.summary, error: publishing.error };
      }
      sendJson(response, method, 200, { schemaVersion: 1, authoritative: false, summaries });
      return;
    }
    if (url.pathname === '/__production-house/analytics') {
      sendJson(response, method, 200, loadAnalytics({root: realWorkspaceRoot, productions: analyticsProductions(), now: new Date(timestampFrom(now))})); return;
    }
    // Studio-wide posting calendar: every post of every production plus miss / double-post checks. Read-only.
    if (url.pathname === "/__production-house/schedule") {
      const productions = [];
      for (const [key, production] of index.byKey) {
        let ownerRoot;
        try { ownerRoot = resolveContained(realWorkspaceRoot, production.ownerPath); } catch { continue; }
        productions.push({ key, productionId: production.productionId, ownerPath: production.ownerPath, title: production.title || production.slug,
          publishing: readPublishing({ ownerRoot }), master: readMaster(ownerRoot), status: readDeclaredStatus(ownerRoot) });
      }
      productions.push(...calendarSocial(realWorkspaceRoot,productions));
      sendJson(response, method, 200, buildSchedule({productions,now:new Date(timestampFrom(now)),rules:postingRules(realWorkspaceRoot)}));
      return;
    }
    // "Tất cả video" (MF-CAT-001): series, format, channels, stage, owner to-dos, cadence and campaigns in one read-only view.
    if (url.pathname === "/__production-house/catalog-view") {
      const entries = [...index.byKey].map(([key, production]) => ({ key, production }));
      sendJson(response, method, 200, loadCatalogView({ root: realWorkspaceRoot, entries, now: new Date(timestampFrom(now)) }));
      return;
    }
    // Cover of one video (MF-CAT-002): frame 0 of its master, else the newest output/*.mp4, cut once into the .cache.
    if (url.pathname === "/__production-house/catalog-cover") {
      const production = digestPattern.test(url.searchParams.get("id") ?? "") ? index.byKey.get(url.searchParams.get("id")) : undefined;
      let contained = false;
      if (production) { try { resolveContained(realWorkspaceRoot, production.ownerPath); contained = true; } catch { contained = false; } }
      const render = contained ? latestRender(realWorkspaceRoot, production.ownerPath) : null;
      const file = render ? await catalogCover(realWorkspaceRoot, render) : null;
      if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" }); return; }
      streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: "image/jpeg" });
      return;
    }
    // Which publish plan a calendar post belongs to, so the post detail can call the hosted studio routes (MF-PUB-043).
    if (url.pathname === "/__production-house/publish-project") {
      const production = digestPattern.test(url.searchParams.get("id") ?? "") ? index.byKey.get(url.searchParams.get("id")) : undefined;
      if (!publishStudio || !production) { sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" }); return; }
      sendJson(response, method, 200, { schemaVersion: 1, project: production.ownerPath });
      return;
    }
    // Small poster of one post for the calendar cards (cached JPEG); 404 when the video has no file or frame.
    if (url.pathname === "/__production-house/schedule-thumb") {
      const production = digestPattern.test(url.searchParams.get("id") ?? "") ? index.byKey.get(url.searchParams.get("id")) : undefined;
      let file = null;
      if (production) { try { file = await scheduleThumbnail({ ownerRoot: resolveContained(realWorkspaceRoot, production.ownerPath), routeId: url.searchParams.get("route") }); } catch { file = null; } }
      if (!file) { sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" }); return; }
      streamFile(request, response, method, { file, size: fs.statSync(file).size, mime: "image/jpeg" });
      return;
    }
    if (url.pathname === "/__production-house/production") {
      const ids = url.searchParams.getAll("id");
      const key = ids.length === 1 ? ids[0] : null;
      const production = key !== null && digestPattern.test(key) ? index.byKey.get(key) : undefined;
      if (production === undefined) {
        sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" });
        return;
      }
      sendJson(response, method, 200, { schemaVersion: 1, production });
      return;
    }
    if (url.pathname === "/__production-house/health") {
      sendJson(response, method, 200, {
        schemaVersion: 1,
        status: "ok",
        generatedAt,
        productionCount: index.catalog.productions.length,
      });
      return;
    }
    sendJson(response, method, 404, { schemaVersion: 1, code: "not_found" });
  };

  const nodeServer = http.createServer(async (request, response) => {
    try {
      await handler(request, response);
    } catch {
      if (!response.headersSent) {
        sendJson(response, request.method ?? "GET", 500, { schemaVersion: 1, code: "internal_error" });
      } else {
        response.destroy();
      }
    }
  });
  let address = null;
  let listenPromise = null;
  let closePromise = null;
  let lifecycle = "idle";

  let syncTimer;
  const resetIdle = () => {
    clearInterval(syncTimer);
    lifecycle = "idle";
    address = null;
    listenPromise = null;
    closePromise = null;
  };

  const closeListeningServer = () => new Promise((resolve, reject) => {
    nodeServer.close((error) => {
      if (error) {
        lifecycle = nodeServer.listening ? "listening" : "idle";
        if (lifecycle === "idle") {
          address = null;
          listenPromise = null;
        }
        closePromise = null;
        reject(error);
        return;
      }
      resetIdle();
      resolve();
    });
  });

  return {
    host,
    port,
    listen() {
      if (lifecycle === "closing") {
        return Promise.reject(new ServerContractError(
          "server_lifecycle_closing",
          "TakeGrain server cannot listen while close is pending.",
        ));
      }
      if (lifecycle === "starting" || lifecycle === "listening") return listenPromise;
      lifecycle = "starting";
      listenPromise = new Promise((resolve, reject) => {
        const cleanup = () => {
          nodeServer.off("error", onError);
          nodeServer.off("listening", onListening);
        };
        const onError = (error) => {
          cleanup();
          if (lifecycle !== "closing") resetIdle();
          reject(error);
        };
        const onListening = () => {
          cleanup();
          const resolved = nodeServer.address();
          if (resolved === null || typeof resolved === "string") {
            resetIdle();
            reject(new ServerContractError("server_address_invalid", "Server did not resolve a TCP address."));
            return;
          }
          address = { address: resolved.address, port: resolved.port, family: resolved.family };
          if (lifecycle === "starting") { lifecycle = "listening"; if (autoSync) syncTimer=startAutoSync(); }
          resolve(address);
        };
        nodeServer.once("error", onError);
        nodeServer.once("listening", onListening);
        nodeServer.listen({ host, port, exclusive: true });
      });
      return listenPromise;
    },
    close() {
      if (lifecycle === "idle") return Promise.resolve();
      if (lifecycle === "closing") return closePromise;
      if (lifecycle === "starting") {
        lifecycle = "closing";
        closePromise = listenPromise.then(
          () => closeListeningServer(),
          () => {
            resetIdle();
          },
        );
        return closePromise;
      }
      lifecycle = "closing";
      closePromise = closeListeningServer();
      return closePromise;
    },
  };
}
