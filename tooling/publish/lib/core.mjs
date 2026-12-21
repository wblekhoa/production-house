import fs from "node:fs";
import crypto from 'node:crypto';
import path from "node:path";
import { isLinkedInTextPost } from './text-post.mjs';
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
export const VARIANT_ORDER = ["vi-9x16", "vi-1x1", "en-9x16", "en-1x1", "vi-16x9", "en-16x9"];
export const APPROVALS = new Set(["pending", "approved", "rejected"]);
export const MODES = new Set(["auto", "manual"]);

export function resolveFromRoot(...parts) {
  return path.resolve(ROOT, ...parts);
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${crypto.randomUUID()}.tmp`;
  const mode = fs.existsSync(filePath) ? fs.statSync(filePath).mode & 0o777 : 0o600;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode });
  fs.renameSync(temporary, filePath);
}

export function readTextIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
}

export function loadRouting() {
  return readJson(resolveFromRoot("shared/publishing/routing.json"));
}

export function channelRoutesPath() {
  // MF-PUB-024: explicit configuration supports isolated offline workflows.
  return process.env.PUBLISH_CHANNEL_ROUTES_FILE
    ? path.resolve(process.env.PUBLISH_CHANNEL_ROUTES_FILE)
    : resolveFromRoot("shared/publishing/channel-routes.json");
}

export function loadChannelRoutes() {
  const configPath = channelRoutesPath();
  if (!fs.existsSync(configPath) && !process.env.PUBLISH_CHANNEL_ROUTES_FILE) return null;
  return readJson(configPath);
}

export function loadProviderMap() {
  return readJson(process.env.PUBLISH_PROVIDER_MAP_FILE ? path.resolve(process.env.PUBLISH_PROVIDER_MAP_FILE) : resolveFromRoot("shared/publishing/provider-map.json"));
}

export function defaultPublishProvider() {
  return loadProviderMap().defaultProvider || "buffer";
}

export function splitList(value) {
  if (typeof value !== "string") return [];
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function rootEnvPath() {
  return path.resolve(process.env.PUBLISH_ENV_FILE || resolveFromRoot(".env"));
}

function parseEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    env[key] = rawValue.replace(/^['"]|['"]$/g, "");
  }
  return env;
}

export function loadRootEnv() {
  return parseEnvFile(rootEnvPath());
}

export function envValue(env, key) {
  return process.env[key] || env[key] || "";
}

export function projectPaths(projectDir) {
  const projectPath = path.resolve(projectDir);
  return {
    projectPath,
    publishPath: path.join(projectPath, "publish"),
    variantsPath: path.join(projectPath, "publish", "variants"),
    manualPath: path.join(projectPath, "publish", "manual"),
    logsPath: path.join(projectPath, "publish", "logs"),
    planPath: path.join(projectPath, "publish", "publish-plan.json"),
    reviewPath: path.join(projectPath, "publish", "review.md")
  };
}

export function inferVariantFromFile(fileName) {
  const match = fileName.match(/^(vi|en)-(9x16|1x1|16x9)\.mp4$/);
  if (!match) return null;
  const [, language, aspectKey] = match;
  const aspect = {
    "9x16": "9:16",
    "1x1": "1:1",
    "16x9": "16:9"
  }[aspectKey];
  return {
    key: `${language}-${aspectKey}`,
    language,
    aspect,
    file: `publish/variants/${fileName}`
  };
}

export function detectVariants(projectDir) {
  const { variantsPath } = projectPaths(projectDir);
  if (!fs.existsSync(variantsPath)) {
    throw new Error(`Missing variants directory: ${variantsPath}`);
  }
  const detected = new Map();
  for (const entry of fs.readdirSync(variantsPath)) {
    const variant = inferVariantFromFile(entry);
    if (variant) detected.set(variant.key, variant);
  }
  const variants = {};
  for (const key of VARIANT_ORDER) {
    if (detected.has(key)) variants[key] = detected.get(key);
  }
  return variants;
}

export function routeFiltersFromFlags(flags = {}) {
  return {
    includeOptional: Boolean(flags["include-optional"]),
    priority: typeof flags.priority === "string" ? flags.priority : "",
    routeIds: splitList(flags.route || flags.routes),
    accounts: splitList(flags.account || flags.accounts),
    branches: splitList(flags.branch || flags.branches || flags["content-branch"])
  };
}

function filterChannelRoutes(routes, variants, options = {}) {
  const routeIds = new Set(options.routeIds || []);
  const accounts = new Set(options.accounts || []);
  const branches = new Set(options.branches || []);
  const priority = options.priority || "";
  if (priority && !["required", "optional", "all"].includes(priority)) {
    throw new Error(`Unsupported route priority: ${priority}`);
  }
  return routes.filter((route) => {
    if (!variants[route.variant]) return false;
    if (routeIds.size && !routeIds.has(route.id)) return false;
    if (accounts.size && !accounts.has(route.account)) return false;
    if (branches.size && !branches.has(route.contentBranch)) return false;
    if (routeIds.size) return true;
    if (priority === "all" || options.includeOptional) return true;
    if (priority) return route.priority === priority;
    return route.priority === "required";
  });
}

export function buildPosts(variants, routing, options = {}) {
  const channelRoutes = loadChannelRoutes();
  const routeRows = Array.isArray(channelRoutes?.routes)
    ? filterChannelRoutes(channelRoutes.routes, variants, options)
    : [];
  if (routeRows.length) {
    const rowsByVariant = new Map();
    for (const route of routeRows) {
      if (!rowsByVariant.has(route.variant)) rowsByVariant.set(route.variant, []);
      rowsByVariant.get(route.variant).push(route);
    }
    const posts = [];
    for (const key of VARIANT_ORDER) {
      for (const route of rowsByVariant.get(key) || []) {
        const provider = route.provider || routing.platformProvider?.[route.platform] || defaultPublishProvider();
        const post = {
          platform: route.platform,
          provider,
          providerProfile: route.providerProfile || route.primaryProfile || "",
          providerIntegrationEnv: route.providerIntegrationEnv || "",
          mode: provider === "manual" ? "manual" : (route.automation || routing.platformMode?.[route.platform] || "manual"),
          desiredAutomation: route.automation || "",
          routeId: route.id,
          account: route.account || "",
          contentBranch: route.contentBranch || "",
          priority: route.priority || "",
          postSurface: route.postSurface || "",
          variant: key,
          description: "",
          caption: "",
          hashtags: [],
          approval: "pending"
        };
        if (route.platform === "linkedin" || route.platform === "youtube-shorts") {
          post.title = "";
        }
        posts.push(post);
      }
    }
    return posts;
  }

  const posts = [];
  for (const key of VARIANT_ORDER) {
    if (!variants[key]) continue;
    const targets = routing.variantTargets[key] || [];
    for (const platform of targets) {
      const post = {
        platform,
        provider: routing.platformProvider?.[platform] || defaultPublishProvider(),
        mode: routing.platformMode[platform],
        variant: key,
        description: "",
        caption: "",
        hashtags: [],
        approval: "pending"
      };
      if (platform === "linkedin" || platform === "youtube-shorts") {
        post.title = "";
      }
      posts.push(post);
    }
  }
  return posts;
}

const planRevisions = new WeakMap();
const planHash = raw => crypto.createHash('sha256').update(raw).digest('hex');

export function loadPlan(projectDir) {
  const { planPath } = projectPaths(projectDir);
  const raw = fs.readFileSync(planPath, 'utf8');
  const plan = JSON.parse(raw);
  planRevisions.set(plan, { path: planPath, hash: planHash(raw) });
  Object.defineProperty(plan, '__projectDir', { value: path.resolve(projectDir), enumerable: false, configurable: true, writable: true });
  return plan;
}

export function savePlan(projectDir, plan) {
  // MF-PUB-028: reject stale read-modify-write rather than lose review edits.
  const { planPath } = projectPaths(projectDir);
  const release = acquireLock(`publish-plan-${planHash(planPath).slice(0,24)}`);
  try {
    const expected = planRevisions.get(plan);
    if (expected && (expected.path !== planPath || !fs.existsSync(planPath) || expected.hash !== planHash(fs.readFileSync(planPath, 'utf8')))) {
      throw new Error('Publish plan changed; reload before saving this revision.');
    }
    writeJson(planPath, plan);
    planRevisions.set(plan, { path: planPath, hash: planHash(fs.readFileSync(planPath, 'utf8')) });
  } finally { release(); }
}

export function findPublishProjects(rootDir = resolveFromRoot("projects")) {
  const plans = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "_archive") continue;
        walk(full);
      } else if (entry.isFile() && entry.name === "publish-plan.json" && path.basename(path.dirname(full)) === "publish") {
        plans.push(path.dirname(path.dirname(full)));
      }
    }
  }
  walk(rootDir);
  return plans.sort();
}

export function platformRulePath(platform) {
  return resolveFromRoot("shared/publishing/platform-rules", `${platform}.md`);
}

export function relativeToProject(projectDir, targetPath) {
  return path.relative(path.resolve(projectDir), targetPath) || ".";
}

export function hashtagsToText(hashtags) {
  if (!Array.isArray(hashtags) || hashtags.length === 0) return "";
  return hashtags.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)).join(" ");
}

export function textToHashtags(text) {
  if (!text || /^\[fill before approval\]$/i.test(text.trim())) return [];
  return text
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith("#") ? item : `#${item}`));
}

export function postBody(post) {
  const description = String(post.description || "").trim();
  const caption = String(post.caption || "").trim();
  if (post.platform === "youtube-shorts") {
    return description || caption;
  }
  return caption || description;
}

export function postContent(post) {
  const hashtags = hashtagsToText(post.hashtags);
  return [postBody(post), hashtags].filter(Boolean).join("\n\n").trim();
}

export function absoluteVariantPath(projectDir, plan, post) {
  const variant = plan.variants[post.variant];
  if (!variant) throw new Error(`Missing variant for post ${post.platform}: ${post.variant}`);
  return path.resolve(projectDir, variant.file);
}

export function appendPostResult(projectDir, record) {
  const { logsPath } = projectPaths(projectDir);
  fs.mkdirSync(logsPath, { recursive: true });
  fs.appendFileSync(path.join(logsPath, "post-results.jsonl"), `${JSON.stringify(record)}\n`);
}

const CONFIRMED_PROVIDER_STATES = new Set(["sent", "published"]);
const UNPUBLISHED_PROVIDER_STATES = new Set(["draft", "scheduled", "pending", "queued", "processing", "error", "failed"]);

function currentProviderStatus(post) {
  const latest = post.providerStatusLatest;
  if (!latest || (latest.provider && latest.provider !== post.provider) ||
      (latest.providerPostId && latest.providerPostId !== post.providerPostId) ||
      (latest.date && post.submittedAt && Date.parse(latest.date) < Date.parse(post.submittedAt))) return "";
  return String(latest.status || "").toLowerCase();
}

export function isPostPublished(post) {
  if (post.postType === "manual") return post.publishStatus === "posted" || (Boolean(post.postedAt) && post.publishStatus !== "failed");
  const status = currentProviderStatus(post);
  if (CONFIRMED_PROVIDER_STATES.has(status)) return true;
  if (UNPUBLISHED_PROVIDER_STATES.has(status) || post.publishStatus === "submitted") return false;
  if (post.publishStatus === "posted" && post.publicationConfirmedAt) return true;
  // Old writers marked provider drafts/schedules posted at acceptance time.
  if (["draft", "schedule"].includes(post.postType)) return false;
  return post.publishStatus === "posted" || (Boolean(post.postedAt) && post.publishStatus !== "failed");
}

/** Operational guard, separate from publication evidence. A remote id survives
 * timeouts/errors: retrying createPost could duplicate an accepted remote post.
 * Reconcile/update that id first, or use an explicitly authorized --force.
 */
export function hasProviderSubmission(post) {
  return Boolean(post.providerPostId || post.submittedAt || post.publishStatus === "submitted" ||
    (["draft", "schedule"].includes(post.postType) && (post.publishStatus === "posted" || post.postedAt)));
}

export function providerPostId(response) {
  if (Array.isArray(response)) {
    for (const item of response) {
      const id = providerPostId(item);
      if (id) return id;
    }
    return "";
  }
  if (!response || typeof response !== "object") return "";
  return response.id || response.postId || response.releaseId || response._id || "";
}

export function markPostPublished(post, record) {
  post.provider = record.provider;
  post.postType = record.postType;
  const id = record.providerPostId || providerPostId(record.response);
  const response = Array.isArray(record.response)
    ? record.response.find((item) => providerPostId(item) === id) || {}
    : record.response || {};
  delete post.providerStatusLatest;
  delete post.postedAt;
  delete post.publicationConfirmedAt;
  delete post.url;
  delete post.providerPostId;
  if (id) post.providerPostId = id;
  if (record.postType === "manual") {
    post.publishStatus = "posted";
    post.postedAt = record.date;
    post.publicationConfirmedAt = record.date;
    delete post.submittedAt;
    if (response.url) post.url = response.url;
  } else {
    post.publishStatus = "submitted";
    post.submittedAt = record.date;
    reconcileProviderPublication(post, {
      date: record.date, provider: record.provider, providerPostId: id,
      status: response.status || "accepted", sentAt: response.sentAt || response.publishedAt || "",
      url: response.externalLink || "", error: response.error?.message || ""
    });
  }
  delete post.failedAt;
  delete post.lastError;
  delete post.retryAfter;
  delete post.retryAttempts;
}

/** Apply a status lookup only to the same provider/post id. Metrics availability
 * alone is not publication evidence. This mutates only the supplied object.
 */
export function reconcileProviderPublication(post, observation) {
  if (post.postType === "manual" || !observation.providerPostId ||
      observation.providerPostId !== post.providerPostId || observation.provider !== post.provider ||
      (post.submittedAt && Date.parse(observation.date) < Date.parse(post.submittedAt)) ||
      (post.providerStatusLatest?.date && Date.parse(observation.date) < Date.parse(post.providerStatusLatest.date))) return false;
  const status = String(observation.status || "").toLowerCase();
  post.providerStatusLatest = { ...observation, status };
  if (CONFIRMED_PROVIDER_STATES.has(status)) {
    post.publishStatus = "posted";
    post.publicationConfirmedAt = observation.date;
    post.postedAt = observation.sentAt && !Number.isNaN(Date.parse(observation.sentAt))
      ? observation.sentAt : post.postedAt || observation.date;
    if (observation.url) post.url = observation.url;
    delete post.lastError;
    delete post.failedAt;
    delete post.retryAfter;
    delete post.retryAttempts;
  } else if (UNPUBLISHED_PROVIDER_STATES.has(status)) {
    post.submittedAt ||= post.postedAt || observation.date;
    post.publishStatus = "submitted";
    delete post.postedAt;
    delete post.publicationConfirmedAt;
    delete post.url;
    if (observation.error) post.lastError = observation.error;
  }
  return true;
}

export function markPostFailed(post, record) {
  post.publishStatus = "failed";
  post.failedAt = record.date;
  post.provider = record.provider;
  post.postType = record.postType;
  post.lastError = record.error || "Unknown publish error.";
  post.retryAttempts = Number(post.retryAttempts || 0) + 1;
  const id = record.providerPostId || providerPostId(record.response);
  if (id) post.providerPostId = id;
  if (record.retryAfter) post.retryAfter = record.retryAfter;
}

function lockPid(lockText) {
  const match = String(lockText || "").match(/(?:^|\s)pid=(\d+)/);
  if (!match) return 0;
  const pid = Number(match[1]);
  return Number.isInteger(pid) && pid > 0 ? pid : 0;
}

function pidIsRunning(pid) {
  if (!pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

export function acquireLock(name, options = {}) {
  const ttlMs = options.ttlMs || 30 * 60 * 1000;
  const lockDir = resolveFromRoot(".locks");
  const lockPath = path.join(lockDir, `${name}.lock`);
  fs.mkdirSync(lockDir, { recursive: true });
  const now = Date.now();
  if (fs.existsSync(lockPath)) {
    const stat = fs.statSync(lockPath);
    const age = now - stat.mtimeMs;
    const owner = readTextIfExists(lockPath).trim();
    const ownerPid = lockPid(owner);
    if (age > ttlMs || !pidIsRunning(ownerPid)) {
      fs.unlinkSync(lockPath);
    } else {
      throw new Error(`Lock already held: ${lockPath}${owner ? ` (${owner})` : ""}`);
    }
  }
  const fd = fs.openSync(lockPath, "wx");
  fs.writeFileSync(fd, `pid=${process.pid} startedAt=${new Date().toISOString()}\n`);
  fs.closeSync(fd);
  return () => {
    try {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    } catch {
      // Best effort cleanup.
    }
  };
}

export function selectedPosts(plan, flags) {
  const selected = new Set([
    ...splitList(flags.post),
    ...splitList(flags.route || flags.routes)
  ]);
  const accounts = new Set(splitList(flags.account || flags.accounts));
  const branches = new Set(splitList(flags.branch || flags.branches || flags["content-branch"]));
  const priority = typeof flags.priority === "string" ? flags.priority : "";
  const provider = typeof flags.provider === "string" && !["all", "mixed"].includes(flags.provider)
    ? flags.provider
    : "";
  let posts = plan.posts.filter((post) => {
    if (selected.size && !selected.has(post.platform) && !selected.has(post.routeId)) return false;
    if (accounts.size && !accounts.has(post.account)) return false;
    if (branches.size && !branches.has(post.contentBranch)) return false;
    if (priority && priority !== "all" && post.priority !== priority) return false;
    if (provider && (post.provider || defaultPublishProvider()) !== provider) return false;
    return true;
  });
  if (flags["auto-only"]) {
    posts = posts.filter((post) => post.mode === "auto" && post.provider !== "manual");
  }
  return posts;
}

export function postSelector(post) {
  return post.routeId || post.platform;
}

export function postManualFileName(post) {
  return `${postSelector(post).replace(/[^A-Za-z0-9._-]+/g, "-")}.md`;
}

export function manualPackageForPost(plan, post) {
  const variant = plan.variants[post.variant];
  if (isLinkedInTextPost(post)) return `# LinkedIn Text Post\n\nRoute: ${post.routeId}\nAccount: ${post.account}\nText source: ${variant.file}\nSchedule: ${post.schedule || '[not scheduled]'}\n\n${postContent(post)}\n\nChecklist:\n- Verify the English text and account.\n- Paste the complete text without uploading media.\n- Record the confirmed scheduled or published post id.\n`;
  const titleLines = post.title !== undefined ? [`Title:`, post.title || "[fill before posting]", ""] : [];
  const descriptionLines = post.description !== undefined ? [
    "Description:",
    post.description || post.caption || "[fill before posting]",
    ""
  ] : [];
  const thumbnailLines = post.thumbnail?.file ? [
    "Thumbnail file:",
    post.thumbnail.file,
    ""
  ] : [];
  const caption = post.caption || "[fill before posting]";
  const hashtags = hashtagsToText(post.hashtags) || (post.hashtagPolicy === "none" ? "[none]" : "[fill before posting]");
  const routeLines = [
    post.routeId ? `Route: ${post.routeId}` : "",
    post.account ? `Account: ${post.account}` : "",
    post.contentBranch ? `Content branch: ${post.contentBranch}` : "",
    post.providerProfile ? `Provider profile: ${post.providerProfile}` : ""
  ].filter(Boolean);
  return `# ${post.platform} Manual Post

${routeLines.length ? `${routeLines.join("\n")}\n\n` : ""}Provider:
${post.provider || "manual"}

Video file:
${variant.file}

${thumbnailLines.join("\n")}
${titleLines.join("\n")}${descriptionLines.join("\n")}Caption:
${caption}

Hashtags:
${hashtags}

Checklist:
- Upload video.
- Upload/select thumbnail if this platform supports it.
- Confirm cover frame.
- Paste title if this platform uses one.
- Paste description/body if this platform uses one.
- Paste caption.
- Paste hashtags.
- Confirm privacy and audience.
- Post.
- Paste final URL into publish/logs/post-results.jsonl.
`;
}

export function generateManualPackages(projectDir, plan = loadPlan(projectDir)) {
  const { manualPath, logsPath } = projectPaths(projectDir);
  fs.mkdirSync(manualPath, { recursive: true });
  fs.mkdirSync(logsPath, { recursive: true });
  const written = [];
  for (const post of plan.posts || []) {
    const outPath = path.join(manualPath, postManualFileName(post));
    fs.writeFileSync(outPath, manualPackageForPost(plan, post));
    written.push(outPath);
  }
  return written;
}

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i += 1;
    }
  }
  return { positional, flags };
}

export function requireProjectPath(positional, usage) {
  const projectDir = positional[0];
  if (!projectDir) {
    throw new Error(`Missing project path.\nUsage: ${usage}`);
  }
  return projectDir;
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}
