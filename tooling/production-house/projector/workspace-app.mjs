import {openChannels} from './channels.mjs';
import {scopedStorage,workspaceId} from './knowledge-library.mjs';
const draftStorage=scopedStorage();
import { createAnalyticsView } from './analytics-view.mjs';
import { initSidebarResize } from './sidebar-resize.mjs';
import { skeleton, createCheckGroup, metricRow } from './ui-states.mjs';
import { catalogAxes, filterCatalog, renderCatalogGrid, renderCatalogTimeline, renderWeekTag, targetDialog, renderCampaignLines } from './catalog-grid.mjs';
import { createTechniqueLibrary, libraryEntryRoute } from './technique-library.mjs';
import { createStyleLibrary } from './style-library.mjs';
import { createReferenceLibrary } from './reference-library.mjs';
import { createKnowledgeLibrary, NOTE_DRAFT_KEY, readNoteDraft, aiCommand, knowledgeEndpoint, needKindCounts, needsEndpoint, suggestNeeds, validateKnowledge } from './knowledge-library.mjs';
import { createShowcaseLibrary } from './showcase-library.mjs';
import { LIBRARY_GROUPS, LIBRARY_ROUTES, listRedirect, needLabel, routeGroup, routeHash } from './library-groups.mjs';
import { shelfCounts } from './explore-view.mjs';
import { createSoundLibrary, createStyleRegistryLibrary } from './extra-libraries.mjs';
import { createScheduleCalendar, createPostDetail, postKit, postKey, channelParts, needsReview, brandIconsEndpoint, platformNames, publishStates, postStatusOf, statusTone } from './schedule-calendar.mjs';
import { STAGES, ACTIONS, recheckLine, recheckSummary } from './status.mjs';
import { projectRuns, runStatusLabels, stepStateLabels, modeLabels, suggestedCeiling, stageRunLine } from './runs-state.mjs';
import { decisionLabels, isHumanDecision, latestDecision, eventLabel, quickReasons, toggleReasonLine, collectionProgress, candidateSetState } from './review-state.mjs';

const $ = id => document.getElementById(id);
const labels = { frames: 'Phân cảnh', candidates: 'Ứng viên', references: 'Style references', characters: 'Nhân vật', environments: 'Bối cảnh', props: 'Đạo cụ', documents: 'Kịch bản & tài liệu', prompts: 'Prompt', voice: 'Voice & phụ đề', outputs: 'Bản dựng', receipts: 'Bằng chứng' };
const decisions = decisionLabels;
const latestDecisionFor = id => latestDecision(events, id);
let catalog = [], productionKey = '', workspace = null, events = [], eventStore = null, category = '', itemId = '', view = 'work', loadId = 0, packet = null;
let catalogStatus = '', catalogLoading = true;
// "Tất cả video" (MF-CAT): the read-only view from /catalog-view and the rail ticks per axis (any value inside an axis matches).
let catalogView = null;
// Feedback basket (MF-PUB-045): set once its two modules have loaded, see the lazy import near the end of this file.
let feedbackBasket = null, feedbackLogic = null;
// Set by the server: a connected studio has tools and commands that local data does not.
const connectedStudio = document.documentElement.dataset.studio === 'connected';
const catalogSelected = {}, catalogGroups = {};
const viewNames = { overview: 'Tổng quan', work: 'Bàn làm việc', feedback: 'Trao đổi & cần xử lý', workflow: 'Quy trình & kiểm tra' };
let auditState = null, decisionInbox = null;
let catalogIcons = new Set(); // PH UI icon keys the server serves; read once with the catalog view (MF-STA-004)
let videoStatus = null; // this video's stage and owner to-dos, as on its card (MF-STA-005)
const pendingEventIds = new Map();
const drafts = new Map();
// Batch review: a selection inside the current collection. Each target is still saved as its own hash-bound event.
let selectMode = false, selectedIds = new Set(), batchState = null;
function node(tag, text, cls) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (cls) el.className = cls; return el; }
function button(text, action, cls = 'button') { const el = node('button', text, cls); el.type = 'button'; el.addEventListener('click', action); return el; }
function status(text, error = false, quiet = false) {
  $('status').textContent = text; $('status').dataset.tone = error ? 'error' : 'info';
  $('status').dataset.quiet = String(quiet && !error);
  if (quiet) $('refresh').title = text;
}
function renderHeader(title, production = null) {
  clear('breadcrumb');
  const studio = node('a', 'Studio'); studio.href = '#library=explore'; $('breadcrumb').append(studio);
  if (production) {
    const link = node('a', production.title || production.slug);
    link.href = '#' + new URLSearchParams({ production: productionKey, view: 'overview' });
    link.title = `${production.title || production.slug} · ${production.ownerPath}`;
    const separator = node('span', '/', 'breadcrumb-separator'); separator.setAttribute('aria-hidden', 'true');
    $('breadcrumb').append(separator, link);
  }
  $('page-title').textContent = title; $('page-title').title = title;
}
function clear(...ids) { ids.forEach(id => $(id).replaceChildren()); }
function option(text, value) { const el = node('option', text); el.value = value; return el; }
// PH-UI-001 · WAVE flat card with an optional status or controls on the right.
// A card without a body (an empty group) shows only its head.
function phCard(title, hint, cls = '', withBody = true) {
  const card = node('section', undefined, `ph-card${cls ? ` ${cls}` : ''}`), head = node('header', undefined, 'ph-card-head'), titles = node('div');
  const heading = node('h2', title); titles.append(heading); if (hint) titles.append(node('p', hint, 'ph-card-hint'));
  const actions = node('div', undefined, 'ph-card-actions'); head.append(titles, actions); card.append(head);
  const body = withBody ? node('div', undefined, 'ph-card-body') : null; if (body) card.append(body);
  card.classList.add('ds-card');card.dataset.body='flat';
  head.classList.add('ds-card__head');body?.classList.add('ds-card__body');
  const symbol=({'overview-status':'video','overview-next':'note','overview-posts':'note','overview-video':'video'})[cls];
  if(symbol){
    const icon=node('span',undefined,'ph-icon');icon.dataset.icon=symbol;
    const frame=node('span',undefined,'ph-card-symbol');frame.setAttribute('aria-hidden','true');
    frame.append(icon);head.prepend(frame);
  }
  return { card, titles, heading, actions, body };
}
// Lifecycle tones (owner 2026-10-15): grey not started, blue waiting/working, green done, amber needs attention.
const auditTones = { READY: 'done', IMPROVE: 'active', BLOCKED: 'held' };
const checkTones = { pass: 'done', fail: 'held', at_risk: 'held' };
const runTones = { running: 'active', succeeded: 'done', failed: 'failed', abandoned: 'held', unreadable: 'held' };
/** "1080 × 1920 · 30 fps" from video.json format, which some videos declare as {w,h} and others as {width,height};
 *  a missing size never prints "undefined". */
function formatText(f, sep = ' × ') {
  if (!f) return null;
  const w = f.w ?? f.width, h = f.h ?? f.height;
  return [w && h ? `${w}${sep}${h}` : null, f.fps ? `${f.fps} fps` : null].filter(Boolean).join(' · ') || null;
}
function badge(text, tone = '') { const el = node('span', text, 'ph-status'); el.dataset.tone = tone; return el; }
/** Visual empty state (owner 2026-10-15): icon tile + title (+ hint). kind = inbox | search | runs | checks picks the
 *  icon; compact is the one-line version used inside a list or a stage. */
function emptyState(title, hint = '', kind = 'inbox', compact = false) {
  const box = node('div', undefined, compact ? 'ph-empty is-compact' : 'ph-empty'); box.dataset.empty = kind;
  const text = node('div'); text.append(node('p', title, 'ph-empty-title')); if (hint) text.append(node('p', hint, 'ph-empty-hint'));
  box.append(text); return box;
}
// Visible single-choice controls; native radios keep checked state and keyboard behavior.
function choiceGroup(id, title, choices, value, cls = '') {
  const element = node('fieldset', undefined, `choice-field ${cls}`); element.id = id;
  const legend = node('legend', title); element.append(legend);
  const bar = node('div', undefined, 'choice-bar');
  const selected = value === null ? null : choices.some(([key]) => key === value) ? value : choices[0]?.[0];
  for (const [key, label] of choices) {
    const choice = node('label', undefined, 'choice-option'), input = node('input');
    input.type = 'radio'; input.name = id; input.value = key; input.checked = key === selected;
    choice.append(input, node('span', label, 'choice-label')); bar.append(choice);
  }
  element.append(bar);
  return { element, get value() { return element.querySelector('input:checked')?.value; } };
}
async function keyOf(id) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].map(b => b.toString(16).padStart(2, '0')).join(''); }
async function api(path, options = {}) {
  const response = await fetch(path, { cache: 'no-store', ...options, headers:{...options.headers,'x-ph-workspace':workspaceId} });
  const data = await response.json();
  // `status` and `code` ride along for a caller that tells a refusal with a reason from a server that is not there.
  if (!response.ok) throw Object.assign(new Error(data.message ?? data.code ?? `HTTP ${response.status}`), { status: response.status, code: data.code ?? '', said: Boolean(data.message), detail: typeof data.detail === 'string' ? data.detail : '' });
  return data;
}
function recheckControl(count) {
  return count ? node('p',count+' bài của lịch cũ chờ xác nhận · chỉ đọc','ph-recheck') : null;
}
function renderCatalogRecheck() {
  const line = catalogView ? recheckControl(catalogView.unconfirmed ?? 0, { after: () => loadCatalog() }) : null;
  $('catalog-recheck').replaceChildren(...(line ? [line] : [])); $('catalog-recheck').hidden = !line;
}
function assetUrl(item) {
  return '/__production-house/workspace-asset?' + new URLSearchParams({ id: productionKey, snapshot: workspace.inputHash, item: item.id, revision: item.sha256 });
}
function route(next = {}) {
  const params = new URLSearchParams({ production: productionKey, view, category, item: itemId, ...next });
  location.hash = params.toString();
}
// Viewer motion is one-shot: set by a user's move between items, consumed by the next renderViewer, so a re-render
// (save, refresh) never replays it (owner 2026-10-15 motion batch).
let viewerMotion = null;
function openItem(item, motion = 'fade') { viewerMotion = item.id === itemId ? null : motion; route({ item: item.id, category: item.kind, view: 'work' }); }
function currentItem() { return workspace?.items.find(i => i.id === itemId); }
// Order only by an exact passport declaration, never by filename, prose approval or mtime.
function collectionItems(kind) {
  const items = workspace.items.filter(i => i.kind === kind);
  const script = workspace.constraints?.script;
  return [...items.filter(i => i.path === script), ...items.filter(i => i.path !== script)];
}
function draftKey(item, key = productionKey) { return `ph-workspace-draft:${key}:${item.id}:${item.sha256}`; }
function readDraft(item) {
  if (drafts.has(draftKey(item))) return drafts.get(draftKey(item));
  try { return JSON.parse(draftStorage.getItem(draftKey(item)) ?? 'null'); } catch { return null; }
}
function writeDraft(item, value, key = productionKey) {
  drafts.set(draftKey(item, key), value);
  try { draftStorage.setItem(draftKey(item, key), JSON.stringify(value)); } catch { /* Visible state remains a draft. */ }
}
function sourceStatus(item) { return item.status === 'stale' ? 'Hash không còn khớp' : item.lifecycle === 'rejected-history' ? 'Bản cũ đã bị loại — không dùng làm reference generation' : item.declaredStatus ? `Nguồn khai báo: ${item.declaredStatus}` : 'Đã đọc từ nguồn'; }

// Presentation only: do not change review/audit semantics (or their evaluator fingerprint).
function feedbackSummary() {
  const current = events.filter(e => e.stale === false);
  const partial = !eventStore || eventStore.truncated || eventStore.rejected?.length;
  const notes = current.filter(e => e.kind === 'human-note').length;
  return `${current.filter(isHumanDecision).length} phản hồi người dùng · ${current.filter(e => e.kind === 'agent-proposal').length} đề xuất AI · ${current.filter(e => e.kind === 'audit-receipt').length} audit${notes ? ` · ${notes} ghi chú chung` : ''} · bản ghi còn hiệu lực${partial ? ' (lịch sử chưa đầy đủ)' : ''}`;
}
function feedbackTitle(event, item) {
  if (event.kind === 'human-note') return 'Ghi chú chung cho video';
  return event.kind === 'audit-receipt'
    ? event.audit?.stage == null ? 'Audit toàn production' : `Audit công đoạn: ${event.audit.stage}`
    : item?.title ?? 'Mục không còn trong nguồn';
}
function feedbackLabel(event) {
  const label = event.kind === 'agent-proposal' ? 'AI đề xuất' : eventLabel(event);
  if (!event.stale) return label;
  const reasons = {
    'audit-inputs-changed': 'Nguồn được kiểm tra đã thay đổi',
    'audit-context-unverified': 'Ngữ cảnh audit chưa được xác minh',
    'audit-context-unavailable': 'Không thể xác minh ngữ cảnh audit hiện tại',
    'audit-contract-changed': 'Tiêu chí audit đã thay đổi',
    'audit-evaluator-changed': 'Bộ kiểm tra audit đã thay đổi',
    'audit-feedback-changed': 'Phản hồi làm căn cứ audit đã thay đổi',
  };
  const stale = event.staleReasons?.length
    ? event.staleReasons.map(reason => reasons[reason] ?? `Cần xác minh: ${reason}`).join(' · ')
    : event.kind === 'audit-receipt' ? 'Audit không còn hiệu lực; chưa rõ nguyên nhân' : 'Nguồn hoặc revision không còn khớp';
  return `${label} · ${stale}`;
}

async function loadCatalog(refresh = false) {
  // An open library keeps its own status line.
  if (waitsForCatalog()) status('Đang đọc catalog…', false, true);
  // First load: the list's own shape as a skeleton (owner 2026-11-10), cleared by renderCatalog or on error.
  if (!catalogView) $('production-list').replaceChildren(skeleton(document, { label: 'Đang đọc catalog…', layout: 'grid', count: 12 }));
  let result;
  try { result = await api(`/__production-house/catalog${refresh ? '?refresh=1' : ''}`); }
  catch (e) { if (!catalog.length) clear('production-list'); throw e; }
  catalog = await Promise.all(result.productions.map(async p => ({ ...p, key: await keyOf(p.productionId) })));
  catalogStatus = `${catalog.length} video · Nguồn kiểm tra lúc ${new Date(result.generatedAt).toLocaleTimeString('vi-VN')} · Preview local`;
  // Series, stage, channels and to-dos (MF-CAT-001); the catalog itself stays usable when this view fails.
  try { catalogView = await api('/__production-house/catalog-view'); } catch { catalogView = null; }
  // The icon keys the server can serve (WAVE's library): a card draws its to-do icons only when they exist, else words.
  if (!catalogIcons.size) { try { catalogIcons = new Set((await api('/production-house/ui-icons.json')).icons ?? []); } catch { catalogIcons = new Set(); } }
  $('analytics-open').toggleAttribute('data-view-icon',catalogIcons.has('views'));
  renderCatalogCadence();
  renderCatalogRecheck();
  renderCatalogFilters();
  renderCatalog();
  if (!productionKey && waitsForCatalog()) status(catalogStatus, false, true);
}
function shortDate(iso) { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''; }
function renderPublishing(parent) {
  const p = workspace.publishing, shell = phCard('Đăng bài', 'Lịch sử của video · chỉ đọc. Tạo kế hoạch mới trong Quản lý kênh.', 'publishing-overview');
  shell.card.id = 'workflow-publishing'; parent.append(shell.card);
  const section = shell.body;
  if (!p) { section.append(node('p', 'Video này chưa có kế hoạch đăng bài.', 'ph-empty')); return; }
  if (p.error) { section.append(node('p', `Không đọc được kế hoạch đăng bài (${p.error}).`, 'note-box')); return; }
  if (p.posts?.length) shell.heading.append(node('span', String(p.posts.length), 'ph-badge'));
  if (p.summary?.nextSchedule) section.append(node('p', `Bài kế tiếp: ${shortDate(p.summary.nextSchedule)}`));
  for (const post of p.posts) {
    const row = node('div', undefined, 'publish-row'); row.dataset.state = post.state;
    const head = node('div'); head.append(node('strong', [platformNames[post.platform] ?? post.platform, post.account].filter(Boolean).join(' · ')), node('small', [post.variant, post.mode === 'manual' ? 'đăng tay' : null].filter(Boolean).join(' · ')));
    const when = post.state === 'published' ? shortDate(post.postedAt) : shortDate(post.schedule);
    // Same lifecycle badge as Lịch đăng; a post waiting for the owner carries the review nudge.
    const review = post.state === 'draft' && post.approval !== 'approved' && post.approval !== 'rejected';
    const shown = postStatusOf(post), badge = node('span', publishStates[shown] ?? shown, 'ph-status'); badge.dataset.state = post.state;
    if (statusTone(shown)) badge.dataset.tone = statusTone(shown);
    if (review) badge.dataset.nudge = 'review';
    const info = node('div', undefined, 'publish-state'); info.append(badge, node('small', when));
    const extra = node('div', undefined, 'publish-extra');
    if (post.state === 'published' && post.metrics) extra.append(metricRow(document, { views: post.metrics.views ?? 0, likes: post.metrics.likes ?? 0, comments: post.metrics.comments ?? 0 }, { icons: catalogIcons.size ? catalogIcons : null }));
    if (post.url && /^https:\/\//.test(post.url)) { const link = node('a', 'Mở bài'); link.dataset.arrow = 'external'; link.href = post.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; extra.append(link); }
    if (post.error) extra.append(node('small', post.error, 'muted'));
    row.append(head, info, extra); section.append(row);
  }
}
function catalogValue(p, field) {
  return (field === 'project' ? p.ownerPath?.split('/')[1] : p[field]) || '__undeclared__';
}
// Rail groups fold (owner 2026-11-11): the two daily axes start open, the rest folded; the choice is kept per browser.
const CATALOG_OPEN_DEFAULT = ['todo', 'series'];
const catalogOpen = (() => { try { return JSON.parse(draftStorage.getItem('ph.catalog.open') ?? '{}') ?? {}; } catch { return {}; } })();
function saveCatalogOpen(id, open) {
  catalogOpen[id] = open;
  try { draftStorage.setItem('ph.catalog.open', JSON.stringify(catalogOpen)); } catch { /* private window: keep it for this visit */ }
}
function renderCatalogFilters() {
  clear('catalog-filters');
  if (!catalogView) return;
  for (const [id, legend, entries] of catalogAxes(catalogView)) {
    catalogSelected[id] ??= new Set();
    const group = createCheckGroup(document, { legend, entries, selected: catalogSelected[id], onChange: renderCatalog,
      open: catalogOpen[id] ?? CATALOG_OPEN_DEFAULT.includes(id), onToggle: open => saveCatalogOpen(id, open) });
    group.fs.id = `catalog-${id}`; catalogGroups[id] = group; $('catalog-filters').append(group.fs);
  }
}
// Lưới / Dòng thời gian (owner 2026-11-11 "Nút chuyển Lưới / Dòng thời gian ngay trên trang này"); kept per browser.
let catalogMode = (() => { try { return draftStorage.getItem('ph.catalog.mode') === 'timeline' ? 'timeline' : 'grid'; } catch { return 'grid'; } })();
function setCatalogMode(mode) {
  catalogMode = mode;
  try { draftStorage.setItem('ph.catalog.mode', mode); } catch { /* private window */ }
  renderCatalog();
  // Scheduled weeks sit above this one; open the timeline at this week, not at the furthest week ahead.
  if (mode === 'timeline') [...$('production-list').children].find(s => s.getAttribute?.('aria-label')?.startsWith('Tuần này'))?.scrollIntoView({ block: 'start' });
}
// Channel cadence + targets (MF-CAT-015): one tag in the header for the whole week (rail filters do not apply); its
// dialog shows every channel and saves one target at a time through the local review session, then the view is read again.
function renderCatalogCadence() {
  if (!catalogView) { $('catalog-week').hidden = true; return; }
  renderWeekTag(document, $('catalog-week'), catalogView, { onOpen: openTargetDialog });
}
function openTargetDialog() {
  document.querySelector('dialog.catalog-target-dialog')?.remove();
  const dialog = targetDialog(document, catalogView, { save: async (match, value) => {
    const session = await api('/__production-house/workspace-session');
    await api('/__production-house/channel-target', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ph-review-token': session.token }, body: JSON.stringify({ match, value }) });
    catalogView = await api('/__production-house/catalog-view'); renderCatalogCadence();
    return catalogView;
  } });
  document.body.append(dialog); dialog.showModal();
}
function resetCatalogFilters() {
  $('production-search').value = '';
  for (const set of Object.values(catalogSelected)) set.clear();
  renderCatalogFilters(); renderCatalog();
}
// Facet counts: how many videos a tick would show with the other axes as they are (the row order never moves).
function catalogCounts(query) {
  for (const [id, , , of] of catalogAxes(catalogView)) {
    const group = catalogGroups[id]; if (!group) continue;
    const others = filterCatalog(catalogView, { ...catalogSelected, [id]: new Set() }, query);
    for (const row of group.rows) row.n.textContent = `· ${others.filter(v => of(v).includes(row.id)).length}`;
  }
}
function renderCatalog() {
  for (const b of $('catalog-mode').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === catalogMode));
  const query = $('production-search').value;
  const total = catalogView?.videos.length ?? 0;
  const matches = catalogView ? filterCatalog(catalogView, catalogSelected, query) : [];
  $('catalog-summary').textContent = `${matches.length} video${matches.length !== total ? ` / ${total}` : ''}`;
  $('catalog-reset').disabled = !query && !Object.values(catalogSelected).some(set => set.size);
  if (!catalogView && !catalog.length && catalogLoading) return;
  if (!catalogView) { $('production-list').replaceChildren(node('p', 'Chưa đọc được danh sách video. Bấm "Cập nhật nguồn" để thử lại.', 'ph-empty')); return; }
  catalogCounts(query);
  renderCampaignLines(document, $('catalog-campaigns'), catalogView, catalogSelected.campaign ?? new Set());
  if (!matches.length) { $('production-list').replaceChildren(node('p', total ? 'Không có video khớp bộ lọc. Bỏ bớt lựa chọn ở thanh bên hoặc bấm "Xóa bộ lọc".' : 'Chưa có video trong catalog.', 'ph-empty')); return; }
  (catalogMode === 'timeline' ? renderCatalogTimeline : renderCatalogGrid)(document, $('production-list'), catalogView, matches, {
    coverUrl: key => `/__production-house/catalog-cover?${new URLSearchParams({ id: key })}`,
    onOpen: v => { location.hash = new URLSearchParams({ production: v.key }).toString(); },
    onNote: feedbackBasket ? v => feedbackBasket.openNote(videoNoteSubject(v)) : null, noted: v => feedbackBasket?.has(`video:${v.key}`),
    icons: catalogIcons,
  });
}
const analyticsView = createAnalyticsView({root: $('analytics-view'), api});
// PH-UI-001. On a phone the filters wait behind one button, so a new page opens on its results.
let currentPage = '', goingBack = false;
globalThis.navigation?.addEventListener?.('navigate', event => { goingBack = event.navigationType === 'traverse'; });
function setRailFilters(open) { $('app-shell').dataset.railFilters = open ? 'open' : 'closed'; $('rail-filters-toggle').setAttribute('aria-expanded', String(open)); }
// PH-UI-001. An empty Showcase or Âm thanh leaves the menu until it holds something; an open page keeps its entry, and a
// file that cannot be read (null) hides nothing. Tham khảo always stays: its "Lưu link" button is where the first link is saved.
let shelves = connectedStudio ? {} : { showcase: 0, sound: 0 };
function syncEmptyShelves() {
  for (const id of ['showcase', 'sound']) { const b = $('library-group-' + id); b.hidden = shelves[id] === 0 && b.getAttribute('aria-pressed') !== 'true'; }
}
shelfCounts().then(found => { shelves = found; syncEmptyShelves(); });
async function restoreRoute(force = false) {
  // an old per-store list (a detail page's back button, an old link) opens its library list instead
  const moved = listRedirect(location.hash.slice(1)); if (moved) globalThis.history?.replaceState(null, '', moved);
  const requestId = ++loadId;
  // PH-UI-001. The bare address opens Khám phá.
  const params = new URLSearchParams(moved ? moved.slice(1) : location.hash.slice(1) || 'library=explore');
  const page = ['library', 'scope', 'production'].map(key => params.get(key)).join(':');
  if (page !== currentPage) {
    setRailFilters(false);
    // A hash link keeps the old scroll position; only Back and Forward should.
    if (currentPage && !goingBack) globalThis.scrollTo?.(0, 0);
    currentPage = page;
  }
  const previousScope = `${productionKey}:${category}`;
  const inLibrary = params.get('library') === 'techniques';
  const inStyles = params.get('library') === 'styles';
  const inRefs = params.get('library') === 'references';
  const inExplore = params.get('library') === 'explore';
  const inKnow = params.get('library') === 'knowledge' || inExplore;
  const inShowcase = params.get('library') === 'showcase';
  const inSchedule = params.get('library') === 'schedule';
  const inAnalytics = params.get('library') === 'analytics';
  const inSound = params.get('library') === 'sound';
  const inRegistry = params.get('library') === 'style-registry';
  const inCatalog = !LIBRARY_ROUTES.includes(params.get('library')) && !inSchedule && !inAnalytics && !params.has('production');
  $('catalog-sidebar').hidden = !inCatalog; $('catalog-summary').hidden = !inCatalog; $('catalog-header-controls').hidden = !inCatalog;
  $('app-shell').dataset.surface = inLibrary ? 'techniques' : inStyles ? 'styles' : inRefs ? 'references' : inKnow ? 'knowledge' : inShowcase ? 'showcase' : inSound ? 'sound' : inRegistry ? 'style-registry' : inSchedule ? 'schedule' : 'production';
  const leavingLibrary = $('technique-library-view').hidden === false && !inLibrary;
  $('technique-library-view').hidden = !inLibrary;
  $('style-library-view').hidden = !inStyles;
  $('reference-library-view').hidden = !inRefs;
  $('knowledge-library-view').hidden = !inKnow;
  $('showcase-library-view').hidden = !inShowcase;
  $('sound-library-view').hidden = !inSound;
  $('style-registry-view').hidden = !inRegistry;
  // libraries grouped by job (owner 2026-11-10): the rail marks the group, the strip above the view shows its tabs
  const libraryRoute = routeGroup(params);
  for (const g of LIBRARY_GROUPS) $('library-group-' + g.id).setAttribute('aria-pressed', String(libraryRoute?.id === g.id));
  $('explore-open').setAttribute('aria-pressed', String(inExplore));
  $('stock-open').setAttribute('aria-pressed', String(inKnow && !inExplore && !libraryRoute));
  syncEmptyShelves();
  $('analytics-view').hidden = !inAnalytics;
  $('analytics-open').setAttribute('aria-pressed', String(inAnalytics));
  analyticsView.dispose();
  $('schedule-view').hidden = !inSchedule;
  $('schedule-open').setAttribute('aria-pressed', String(inSchedule));
  $('catalog-back').setAttribute('aria-pressed', String(inCatalog));
  techniqueLibrary.dispose(); styleLibrary.dispose(); referenceLibrary.dispose(); knowledgeLibrary.dispose(); showcaseLibrary.dispose(); soundLibrary.dispose(); styleRegistryLibrary.dispose(); scheduleCalendar.dispose();
  const libraryHeader = fallback => { renderHeader(libraryRoute ? libraryRoute.label : fallback); if (libraryRoute) status(libraryRoute.status, false, true); return !!libraryRoute; };
  if (inAnalytics) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    renderHeader('Hiệu quả nội dung'); status('Số liệu có nguồn và thời điểm đo · giờ Việt Nam.', false, true);
    await analyticsView.show(); return;
  }
  if (inSchedule) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    renderHeader('Lịch đăng');
    status('Giờ Việt Nam · đọc từ publish-plan.json của từng video · duyệt và đổi lịch vẫn qua luồng publish.', false, true);
    await scheduleCalendar.show(params); return;
  }
  if (inShowcase) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    libraryHeader('Showcase');
    await showcaseLibrary.show(params); return;
  }
  if (inSound || inRegistry) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    libraryHeader(inSound ? 'Âm thanh' : 'Phong cách');
    await (inSound ? soundLibrary : styleRegistryLibrary).show(params); return;
  }
  if (inKnow) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    if (!libraryHeader(inExplore ? 'Khám phá' : 'Kho có gì')) status(inExplore ? 'Bắt đầu từ ý tưởng hoặc một hướng gợi ý.' : 'Mọi thư viện và cách AI dùng.', false, true);
    await knowledgeLibrary.show(params); return;
  }
  if (inRefs) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    libraryHeader('Tham khảo');
    await referenceLibrary.show(params); return;
  }
  if (inStyles) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    libraryHeader('Phong cách');
    await styleLibrary.show(params); return;
  }
  if (inLibrary) {
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = true; $('production-view').hidden = true; clear('project-nav');
    libraryHeader('Kỹ thuật');
    await techniqueLibrary.show(params, force); return;
  }
  const key = params.get('production');
  if (!key) {
    productionKey = ''; workspace = null; auditState = null; decisionInbox = null; videoStatus = null;
    $('app-shell').dataset.layout = 'catalog'; $('collection-pane').hidden = true; $('inspector').hidden = true; sidebarResize.update();
    $('catalog-view').hidden = false; $('production-view').hidden = true;
    renderHeader('Tất cả video'); clear('project-nav'); renderCatalogFilters(); renderCatalog(); status(catalogStatus, false, true); return;
  }
  if (!catalog.some(p => p.key === key)) { if (catalogLoading) return; status('Link không trỏ tới video trong catalog hiện tại.', true); return; }
  if (key !== productionKey || !workspace || force) {
    status('Đang đọc nội dung và kiểm tra revision…');
    try {
      const result = await api('/__production-house/workspace?' + new URLSearchParams({ id: key }));
      if (requestId !== loadId) return;
      workspace = result.workspace; events = result.events; eventStore = result.eventStore ?? null; productionKey = key;
      auditState = result.audit ?? null; decisionInbox = result.decisionInbox ?? null; videoStatus = result.videoStatus ?? null;
      $('item-search').value = '';
      status(`Đã đọc ${workspace.items.length} mục · ${workspace.edges.length} liên kết · ${new Date(result.refreshedAt).toLocaleTimeString('vi-VN')}`, false, true);
    } catch (e) { if (requestId === loadId) status(e.message, true); return; }
  }
  category = labels[params.get('category')] ? params.get('category') : workspace.items.some(i => i.kind === 'frames') ? 'frames' : 'documents';
  if (`${productionKey}:${category}` !== previousScope) { selectMode = false; selectedIds = new Set(); batchState = null; }
  // Open on the first item still in play; rejected history stays reachable but is not the landing item.
  itemId = params.get('item') || (collectionItems(category).find(i => i.lifecycle !== 'rejected-history') ?? collectionItems(category)[0])?.id || '';
  // A video opens on Tổng quan (owner 2026-10-15); an item or collection link still opens Bàn làm việc.
  view = ['overview', 'work', 'feedback', 'workflow'].includes(params.get('view')) ? params.get('view') : params.has('item') || params.has('category') ? 'work' : 'overview';
  $('catalog-view').hidden = true; $('production-view').hidden = false;
  renderHeader(viewNames[view], workspace.production);
  renderWorkspace();
  if (leavingLibrary) status('Đã quay lại nội dung sản xuất. Dùng “Cập nhật nguồn” để đọc lại revision.', false, true);
}
function renderWorkspace() {
  clear('project-nav', 'production-meta');
  $('app-shell').dataset.layout = view;
  $('app-shell').dataset.mobileList = 'closed'; $('mobile-items-toggle').setAttribute('aria-expanded', 'false');
  $('collection-pane').hidden = view !== 'work'; $('inspector').hidden = view !== 'work';
  sidebarResize.update();
  if (view === 'work') {
  const libraryLabel = node('label', 'Thư viện sản xuất', 'subsection-label'); libraryLabel.htmlFor = 'collection-picker';
  const picker = node('select'); picker.id = 'collection-picker'; picker.setAttribute('aria-label', 'Chọn thư viện');
  for (const [kind, title] of Object.entries(labels)) {
    const count = workspace.items.filter(i => i.kind === kind).length;
    picker.append(option(`${title} · ${count}`, kind));
  }
  picker.value = category;
  picker.addEventListener('change', () => { $('item-search').value = ''; route({ category: picker.value, item: collectionItems(picker.value)[0]?.id || '', view: 'work' }); });
  $('project-nav').append(libraryLabel, picker);
  }
  const c = workspace.constraints;
  [workspace.recipe.title, c.status, formatText(c.format) ?? 'Định dạng chưa khai báo', feedbackSummary()].forEach(s => $('production-meta').append(node('span', s)));
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  placeTabIndicator();
  $('overview-view').hidden = view !== 'overview'; $('work-view').hidden = view !== 'work'; $('feedback-view').hidden = view !== 'feedback'; $('workflow-view').hidden = view !== 'workflow';
  if (view === 'work') {
    renderItems(); renderViewer();
    $('item-list').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  if (view === 'overview') renderOverview();
  if (view === 'feedback') renderFeedback();
  if (view === 'workflow') renderWorkflow();
  if (view !== 'work') renderSectionNav();
}
// The active tab's underline slides between tabs: one bar under the tab row, moved and sized with transform only
// (translateX + scaleX of a 1px bar). The first placement does not animate; without layout (tests) it does nothing.
function placeTabIndicator() {
  const bar = $('view-tabs'), tab = bar.querySelector('[aria-pressed="true"]');
  if (!tab || typeof tab.offsetWidth !== 'number' || !tab.offsetWidth || !bar.style?.setProperty) return;
  bar.style.setProperty('--tab-x', `${tab.offsetLeft}px`); bar.style.setProperty('--tab-w', String(tab.offsetWidth));
  if (bar.dataset.indicator) return;
  bar.dataset.indicator = 'placed';
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.dataset.indicator = 'ready'; }));
}
// The Studio menu folds to one row of icons so the filters below get the height (owner 2026-10-15 Bàn làm việc; every
// layout since 2026-11-10: "expand/collapse … xem rõ nhiều hơn phần filter"). The choice is remembered; with none saved
// ("auto") Bàn làm việc starts folded and the other layouts open. Folded items keep their name as a tooltip.
const studioNavKey = 'ph-studio-nav';
function studioNavIsOpen() { const d = $('app-shell').dataset; return d.studioNav === 'open' || (d.studioNav === 'auto' && d.layout !== 'work'); }
function syncStudioNav() {
  const open = studioNavIsOpen(), toggle = $('studio-nav-toggle'), label = open ? 'Thu gọn menu' : 'Mở rộng menu';
  // names show in the WAVE-style tooltip (data-tip), not the browser's title box (owner 2026-11-10)
  toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', label); if (toggle.dataset) toggle.dataset.tip = label; toggle.removeAttribute?.('title');
  for (const b of $('studio-nav-items').querySelectorAll?.('.rail-nav-item') ?? []) { b.removeAttribute('title'); b.setAttribute('aria-label', b.textContent.trim()); if (open) delete b.dataset.tip; else b.dataset.tip = b.textContent.trim(); }
}
function setStudioNav(open, persist = true) {
  $('app-shell').dataset.studioNav = open ? 'open' : 'closed'; syncStudioNav();
  if (persist) { try { draftStorage.setItem(studioNavKey, open ? 'open' : 'closed'); } catch { /* The fold still works for this visit. */ } }
}
function renderSectionNav() {
  const nav = node('nav'); nav.setAttribute('aria-label', `Trong trang ${viewNames[view]}`);
  nav.append(node('p', 'Trong trang này', 'rail-section-label'));
  const sections = view === 'overview'
    ? [['overview-video','Video'],['overview-next','Việc tiếp theo'],['overview-posts','Bài đăng và caption']]
    : view === 'workflow'
    ? [['workflow-overview','Kiểm tra tổng thể'],['workflow-publishing','Đăng bài'],['workflow-stages','Công đoạn'],['workflow-context','Ngữ cảnh sản xuất']]
    : [...(workspace?.candidateSets?.length ? [['feedback-candidates','Bộ chờ chọn']] : []), ...(decisionInbox ? [['feedback-requests','Yêu cầu chưa xử lý'],['feedback-proposals','Đề xuất AI']] : []), ['feedback-notes','Ghi chú chung'],
      ...((workspace?.legacyReceipts?.length || workspace?.constraints?.previousProductionHouseReviews?.length) ? [['feedback-legacy','Lịch sử board cũ']] : []), ['feedback-history','Lịch sử & receipt']];
  for (const [id, title] of sections) nav.append(button(title, () => {
    const target = $(id); if (!target) return;
    if (target.tagName === 'DETAILS') target.open = true;
    target.tabIndex = -1; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'start' });
  }, 'rail-nav-item'));
  $('project-nav').append(nav);
}
function itemMeta(item) {
  if (item.status === 'stale') return 'Revision cần kiểm tra';
  if (item.path === workspace.constraints?.script) return 'Kịch bản · theo khai báo nguồn';
  const decision = decisions[latestDecisionFor(item.id)?.decision];
  if (item.candidate) return `${candidateStatus[item.candidate.status]} · ${decision ?? 'Chưa đánh giá'}`;
  if (item.timestamp !== null) return `${Number(item.timestamp).toFixed(1)}s · ${decision ?? 'Chưa đánh giá'}`;
  // the title already is the file name; the meta says where it lives (folder) instead of repeating it
  const folder = item.path.split('/').slice(-2, -1)[0];
  const where = folder ? `${folder}/` : 'thư mục video';
  return decision ? `${decision} · ${where}` : where;
}
// Live progress from current human decisions; nothing is stored.
// Review progress belongs to visual collections; for documents, prompts and receipts it would only be noise.
const reviewedKinds = ['frames', 'candidates', 'references', 'characters', 'environments', 'props', 'outputs'];
function renderProgress(all) {
  const box = $('collection-progress'), progress = collectionProgress(all, events);
  box.replaceChildren(); box.hidden = !progress.total || !reviewedKinds.includes(category);
  if (box.hidden) return;
  const bar = node('progress', undefined, 'progress-track'); bar.max = progress.total; bar.value = progress.decided;
  bar.setAttribute('aria-label', `Tiến độ review ${labels[category]}`);
  const parts = Object.entries(progress.byDecision).filter(([, count]) => count).map(([key, count]) => `${decisions[key]} ${count}`);
  if (progress.stale) parts.push(`${progress.stale} cần kiểm tra lại`);
  box.append(node('p', `Đã review ${progress.decided}/${progress.total} · còn ${progress.remaining}`, 'progress-copy'), bar);
  if (parts.length) box.append(node('small', parts.join(' · ')));
  if (category === 'candidates' && workspace.candidateSets?.length) {
    const sets = candidateSetState(workspace.candidateSets, workspace.items, events);
    box.append(node('small', `Bộ đã chọn trong PH: ${sets.filter(set => set.selection).length}/${sets.length}`));
  }
}
function renderItems() {
  clear('item-list');
  $('collection-title').textContent = labels[category];
  const query = $('item-search').value.toLocaleLowerCase();
  const all = collectionItems(category);
  const items = all.filter(i => `${i.title} ${i.description} ${i.path}`.toLocaleLowerCase().includes(query));
  $('collection-count').textContent = String(all.length);
  renderProgress(all);
  $('select-toggle').hidden = all.length < 2;
  $('select-toggle').setAttribute('aria-pressed', String(selectMode));
  $('select-toggle').textContent = selectMode ? `Xong · Đã chọn ${selectedIds.size}` : 'Chọn nhiều mục';
  if (!items.length) $('item-list').append(all.length
    ? emptyState('Không có kết quả', 'Thử từ khóa ngắn hơn hoặc xóa ô tìm.', 'search')
    : emptyState('Chưa có nguồn', `Video này chưa khai báo ${labels[category]?.toLocaleLowerCase('vi') ?? 'mục'} nào.`));
  if (query && !items.some(i => i.id === itemId) && currentItem()) $('item-list').append(node('p', 'Mục đang xem nằm ngoài bộ lọc.', 'muted'));
  let lastGroup = null;
  for (const item of items) {
    // Candidates read as sets: one heading per set, so alternatives stay together in the list.
    if (item.candidate && item.candidate.setTitle !== lastGroup) { lastGroup = item.candidate.setTitle; $('item-list').append(node('p', lastGroup, 'item-group')); }
    const thumb = () => { const img = node('img'); img.src = assetUrl(item); img.alt = ''; img.loading = 'lazy'; return img; };
    // the dot is a review state: only shown where review is tracked, or once a decision exists (else it means nothing)
    const meta = node('small', itemMeta(item), 'item-meta'); meta.dataset.tone = reviewTone(item) || (reviewedKinds.includes(item.kind) ? '' : 'none');
    const copy = node('span'); copy.append(node('strong', item.title), meta);
    if (selectMode) {
      // A native checkbox inside a label: one click target, real keyboard and screen-reader semantics.
      const row = node('label', undefined, 'item-row item-row--select'), box = node('input');
      box.type = 'checkbox'; box.checked = selectedIds.has(item.id); box.disabled = item.status === 'stale'; box.setAttribute('aria-label', `Chọn ${item.title}`);
      box.addEventListener('change', () => { if (box.checked) selectedIds.add(item.id); else selectedIds.delete(item.id); batchState = { ...batchState, confirm: false }; renderItems(); renderBatchPanel(); });
      row.append(box); if (item.mime.startsWith('image/')) row.append(thumb()); row.append(copy);
      $('item-list').append(row); continue;
    }
    const b = button('', () => openItem(item), 'item-row');
    b.setAttribute('aria-pressed', String(item.id === itemId));
    if (item.mime.startsWith('image/')) b.append(thumb());
    b.append(copy); $('item-list').append(b);
  }
}
// Conservative reading subset, not an HTML/Markdown execution engine. Every source byte reaches
// textContent only. Links, images, raw HTML and unsupported syntax remain inert text; raw view is exact.
function inlineText(parent, text) {
  for (const part of text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g)) {
    const code = part.startsWith('`') && part.endsWith('`') && part.length > 2;
    const strong = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    parent.append(node(code ? 'code' : strong ? 'strong' : 'span', code ? part.slice(1, -1) : strong ? part.slice(2, -2) : part));
  }
}
function markdownReader(text) {
  const body = node('div', undefined, 'reading-body'), headings = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(s => s.trim().replace(/\\\|/g, '|'));
  const divider = line => line?.includes('|') && cells(line).every(s => /^:?-{3,}:?$/.test(s));
  const special = (line, next) => !line?.trim() || /^(#{1,6}\s|\s*(`{3,}|~{3,})|\s*[-*+]\s|\s*\d+[.)]\s|>\s?|\s*([-*_])(?:\s*\2){2,}\s*$)/.test(line) || divider(next);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(/^\s*(`{3,}|~{3,})[^`~]*$/);
    if (fence) {
      const chunk = []; i++;
      const close = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`);
      while (i < lines.length && !close.test(lines[i])) chunk.push(lines[i++]);
      if (i < lines.length) i++;
      const pre = node('pre'); pre.append(node('code', chunk.join('\n'))); body.append(pre); continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/);
    if (heading) {
      const el = node(`h${Math.min(6, heading[1].length + 2)}`); inlineText(el, heading[2]); el.tabIndex = -1;
      headings.push({ text: heading[2], el }); body.append(el); i++; continue;
    }
    if (divider(lines[i + 1]) && line.includes('|')) {
      const wrapper = node('div', undefined, 'reading-table'); wrapper.tabIndex = 0; wrapper.setAttribute('role', 'region'); wrapper.setAttribute('aria-label', 'Bảng tài liệu');
      const table = node('table'), head = node('thead'), row = node('tr'), titles = cells(line);
      for (const title of titles) { const th = node('th'); th.setAttribute('scope', 'col'); inlineText(th, title); row.append(th); }
      head.append(row); table.append(head); const tbody = node('tbody'); i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const tr = node('tr'); for (const cell of cells(lines[i++])) { const td = node('td'); inlineText(td, cell); tr.append(td); } tbody.append(tr);
      }
      table.append(tbody); wrapper.append(table); body.append(wrapper); continue;
    }
    const list = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/);
    if (list) {
      const ordered = !!list[2], el = node(ordered ? 'ol' : 'ul'); if (ordered) el.setAttribute('start', list[2]);
      while (i < lines.length) {
        const match = lines[i].match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/);
        if (!match || !!match[2] !== ordered) break;
        const li = node('li'); inlineText(li, match[3]); el.append(li); i++;
      }
      body.append(el); continue;
    }
    if (/^>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      const el = node('blockquote'); inlineText(el, quote.join('\n')); body.append(el); continue;
    }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { body.append(node('hr')); i++; continue; }
    const paragraph = [line]; i++;
    while (i < lines.length && !special(lines[i], lines[i + 1])) paragraph.push(lines[i++]);
    const p = node('p'); inlineText(p, paragraph.join('\n')); body.append(p);
  }
  return { body, headings };
}
function documentViewer(item) {
  const doc = node('article', undefined, 'document'); doc.append(node('h2', item.title));
  if (item.path === workspace?.constraints?.script) doc.append(node('p', 'Kịch bản theo khai báo nguồn · không phải duyệt mới của PH.', 'muted'));
  const text = item.text ?? 'Không có nội dung văn bản.';
  if (/\.md$/i.test(item.path)) {
    const { body, headings } = markdownReader(text);
    doc.append(node('p', 'Bản đọc rút gọn định dạng. HTML, ảnh và liên kết nhúng không được chạy hoặc tải.', 'muted'));
    let toc = null;
    if (headings.length > 1) {
      toc = node('details', undefined, 'reading-toc'); toc.append(node('summary', `Mục lục · ${headings.length}`));
      for (const heading of headings) toc.append(button(heading.text, () => { heading.el.focus({ preventScroll: true }); heading.el.scrollIntoView({ block: 'start', behavior: 'instant' }); }));
      doc.append(toc);
    }
    const raw = node('pre', text); raw.hidden = true;
    const toggle = button('Xem nguồn Markdown', () => {
      const showRaw = raw.hidden; raw.hidden = !showRaw; body.hidden = showRaw;
      if (toc) toc.hidden = showRaw;
      toggle.textContent = showRaw ? 'Đọc tài liệu' : 'Xem nguồn Markdown'; toggle.setAttribute('aria-pressed', String(showRaw));
    });
    toggle.setAttribute('aria-pressed', 'false'); doc.append(toggle, body, raw);
  } else doc.append(node('pre', text));
  if (item.textTruncated) doc.append(node('p', 'Preview đã giới hạn độ dài. Cả bản đọc và nguồn chỉ chứa phần preview; xem file nguồn để đọc đầy đủ.', 'note-box'));
  return doc;
}
// Lifecycle tone of an item's review state (owner 2026-10-15): grey not reviewed, green resolved, amber needs attention.
function reviewTone(item) {
  if (item.status === 'stale') return 'held';
  const decision = latestDecisionFor(item.id)?.decision;
  return decision === 'approve' || decision === 'review-pass' ? 'done' : decision === 'needs-fix' || decision === 'hold' ? 'held' : '';
}
// The viewer is one two-tone card (Kumo LayerCard): the head names the item and carries the pager, the body holds it.
function renderViewer() {
  clear('viewer', 'inspector');
  const item = currentItem();
  if (!item) { $('viewer').append(node('p', itemId ? 'Không tìm thấy item của link này. Chọn lại từ danh sách.' : 'Chưa có nội dung ở bộ sưu tập này. Chọn một mục khác trong thanh điều hướng.', 'ph-empty')); $('inspector').append(node('p', 'Chọn một nội dung trong thư viện để xem nguồn và gửi feedback.', 'review-panel')); return; }
  const siblings = collectionItems(category), position = siblings.findIndex(i => i.id === item.id);
  const card = node('section', undefined, 'ph-card viewer-card'), head = node('header', undefined, 'ph-card-head'), titles = node('div', undefined, 'viewer-titles');
  card.dataset.body='flat';
  card.setAttribute('aria-label', item.title);
  titles.append(node('h2', item.title), node('p', `${labels[item.kind] ?? 'Nội dung'} · ${Math.max(0, position + 1)} / ${siblings.length}`, 'ph-card-hint'));
  const actions = node('div', undefined, 'ph-card-actions');
  if (item.mime.startsWith('image/')) actions.append(button('Phóng to', () => openZoom(item)));
  const sourceVideo = item.timestamp !== null && item.related.map(r => r.relation === 'source-video' && workspace.items.find(i => i.id === r.id)).find(Boolean);
  if (sourceVideo) actions.append(button(`Xem trong video · ${Number(item.timestamp).toFixed(1)}s`, () => route({ item: sourceVideo.id, category: sourceVideo.kind, view: 'work', t: String(item.timestamp) })));
  const pager = node('div', undefined, 'viewer-pager'); pager.setAttribute('role', 'group'); pager.setAttribute('aria-label', 'Chuyển mục');
  const previous = button('Trước', () => openItem(siblings[position - 1], 'prev')); previous.dataset.arrow = 'back'; previous.disabled = position <= 0;
  const next = button('Tiếp', () => openItem(siblings[position + 1], 'next')); next.dataset.arrow = 'next'; next.disabled = position < 0 || position === siblings.length - 1;
  pager.append(previous, next); actions.append(pager);
  head.append(titles, actions);
  const body = node('div', undefined, 'ph-card-body viewer-body');
  if (viewerMotion) { body.dataset.enter = viewerMotion; viewerMotion = null; }
  card.append(head, body); $('viewer').append(card);
  if (item.lifecycle === 'rejected-history' || item.status === 'stale') body.append(node('p', sourceStatus(item), 'note-box'));
  if (item.mime.startsWith('image/') || item.mime.startsWith('video/') || item.mime.startsWith('audio/')) {
    const stage = node('figure', undefined, 'preview-stage');
    const media = node(item.mime.startsWith('image/') ? 'img' : item.mime.startsWith('video/') ? 'video' : 'audio');
    media.src = assetUrl(item);
    if (media.tagName === 'IMG') { media.alt = item.title; media.title = 'Nhấp để phóng to'; media.addEventListener('click', () => openZoom(item)); stage.className = 'preview-stage is-zoomable'; }
    else { media.controls = true; media.preload = 'metadata'; }
    // A frame link opens its source video at the frame's own timestamp (#…&t=seconds).
    const seek = Number(new URLSearchParams(location.hash.slice(1)).get('t'));
    if (media.tagName === 'VIDEO' && new URLSearchParams(location.hash.slice(1)).has('t') && Number.isFinite(seek) && seek >= 0) {
      media.addEventListener('loadedmetadata', () => { media.currentTime = Math.min(seek, Number.isFinite(media.duration) ? media.duration : seek); });
      stage.append(node('figcaption', `Mở tại ${seek.toFixed(1)}s`, 'muted'));
    }
    media.addEventListener('error', () => status('Không tải được media hoặc revision đã thay đổi. Hãy cập nhật nguồn.', true));
    stage.append(media); body.append(stage);
  } else if (item.board || item.referenceSystem) {
    body.append(item.board ? boardView(item) : referenceOverview(item));
    const raw = node('details', undefined, 'raw-source'); raw.append(node('summary', 'Xem JSON gốc'), documentViewer(item)); body.append(raw);
  } else {
    body.append(documentViewer(item));
  }
  // The title lives in the card head; below the media only the description remains.
  if ((item.mime.startsWith('image/') || (item.description && !item.board && !item.referenceSystem)) && !item.reference) {
    body.append(node('p', item.description || 'Đối chiếu với nguồn và các tài liệu liên quan trước khi sử dụng.', 'viewer-copy'));
  }
  if (item.reference) body.append(referenceDetail(item));
  if (item.artifact) body.append(artifactDetail(item));
  if (item.candidate) body.append(candidatePanel(item));
  if (selectMode) renderBatchPanel(); else renderInspector(item);
}
function openZoom(item) {
  $('zoom-title').textContent = item.title; $('zoom-image').src = assetUrl(item); $('zoom-image').alt = item.title;
  $('zoom-dialog').showModal();
}
// One decision for many items: still one hash-bound event per item, sent in order, all linked by one batch id.
function renderBatchPanel() {
  clear('inspector');
  const ownerKey = productionKey, snapshotHash = workspace.inputHash;
  const all = collectionItems(category), chosen = all.filter(i => selectedIds.has(i.id));
  batchState = batchState ?? {};
  const panel = node('section', undefined, 'review-panel batch-panel'); panel.append(node('h3', 'Đánh giá nhiều mục'));
  panel.append(node('p', `Đã chọn ${chosen.length} / ${all.length} mục trong ${labels[category]}. Mỗi mục được lưu thành một receipt riêng, gắn đúng phiên bản đang xem.`, 'muted'));
  const query = () => $('item-search').value.toLocaleLowerCase();
  const tools = node('div', undefined, 'button-row');
  tools.append(button('Chọn tất cả đang hiện', () => { all.filter(i => i.status !== 'stale' && `${i.title} ${i.description} ${i.path}`.toLocaleLowerCase().includes(query())).forEach(i => selectedIds.add(i.id)); batchState.confirm = false; renderItems(); renderBatchPanel(); }),
    button('Bỏ chọn', () => { selectedIds = new Set(); batchState.confirm = false; renderItems(); renderBatchPanel(); }));
  panel.append(tools);
  const decision = choiceGroup('batch-decision', 'Kết quả cho các mục đã chọn', Object.entries(decisions), batchState.decision ?? null, 'review-field');
  const note = node('textarea'); note.id = 'batch-note'; note.maxLength = 600; note.placeholder = 'Nhận xét dùng chung cho các mục…'; note.value = batchState.note ?? '';
  const noteGroup = node('div', undefined, 'review-field'), noteLabel = node('label', 'Nhận xét chung'); noteLabel.htmlFor = note.id; noteGroup.append(noteLabel, note);
  const state = node('p', '', 'muted'); state.setAttribute('role', 'status');
  const ready = () => chosen.length > 0 && chosen.every(i => i.status !== 'stale') && !!decision.value && (!['needs-fix', 'hold'].includes(decision.value) || !!note.value.trim());
  const sync = () => { batchState = { decision: decision.value, note: note.value, confirm: false }; apply.disabled = !ready(); reasons.render(); confirmBox.hidden = true; };
  const reasons = reasonChips(() => decision.value, note, sync); noteGroup.append(reasons.element);
  decision.element.addEventListener('change', sync); note.addEventListener('input', sync);
  // The question names the decision chosen at the moment of asking, never a stale one.
  const question = () => `Lưu “${decisions[decision.value] ?? ''}” cho ${chosen.length} mục? Receipt đã lưu không sửa hay xóa được; muốn đổi thì gửi quyết định mới.`;
  const apply = button(`Áp dụng cho ${chosen.length} mục`, () => { confirmText.textContent = question(); confirmBox.hidden = false; batchState.confirm = true; }, 'button primary');
  apply.disabled = !ready();
  const confirmBox = node('div', undefined, 'note-box'), confirmText = node('p', question()); confirmBox.hidden = !batchState.confirm;
  confirmBox.append(confirmText);
  const run = button('Xác nhận lưu', async () => {
    run.disabled = true; apply.disabled = true;
    const batch = chosen.length > 1 ? { id: crypto.randomUUID(), size: chosen.length } : null;
    const saved = [], refused = [];
    for (const [index, target] of chosen.entries()) {
      state.textContent = `Đang lưu ${index + 1}/${chosen.length}…`;
      try {
        const result = await sendFeedback({ productionKey: ownerKey, eventId: crypto.randomUUID(), itemId: target.id, itemHash: target.sha256, inputHash: snapshotHash, decision: decision.value, note: note.value, mentions: [], ...(batch ? { batch } : {}) });
        saved.push(result.event);
      } catch (e) { refused.push(`${target.title}: ${e.message}`); }
    }
    batchState = { decision: decision.value, note: note.value, confirm: false, result: { saved: saved.length, refused } };
    if (await refreshAfterWrite(ownerKey, snapshotHash, saved)) {
      if (!refused.length) selectedIds = new Set();
      status(refused.length ? `Đã lưu ${saved.length}/${chosen.length} mục; ${refused.length} mục bị từ chối.` : `Đã lưu ${saved.length} mục, mỗi mục một receipt.`, refused.length > 0);
      renderItems(); renderBatchPanel();
    }
  }, 'button primary');
  confirmBox.append(run, button('Hủy', () => { confirmBox.hidden = true; batchState.confirm = false; }));
  if (batchState.result) {
    state.textContent = `Lần lưu trước: ${batchState.result.saved} mục đã lưu${batchState.result.refused.length ? `, ${batchState.result.refused.length} bị từ chối` : ''}.`;
    if (batchState.result.refused.length) { const why = node('details'); why.append(node('summary', 'Mục bị từ chối')); batchState.result.refused.forEach(text => why.append(node('p', text, 'source-path'))); panel.append(why); }
  }
  if (chosen.some(i => i.status === 'stale')) state.textContent = 'Có mục đã đổi nguồn trong lựa chọn. Bỏ chọn hoặc cập nhật nguồn trước khi lưu.';
  const actions = node('div', undefined, 'review-actions'); actions.append(apply, confirmBox, state);
  panel.append(decision.element, noteGroup, actions);
  $('inspector').append(panel);
}
function legacyReceiptsFor(item) { return (workspace?.legacyReceipts ?? []).filter(r => r.targetItemId === item.id); }
// A receipt written by a legacy board: its own label and raw value, its reviewer as recorded, and whether its hash still matches.
function legacyReceiptRow(r) {
  const row = node('div', undefined, 'legacy-receipt');
  row.append(node('strong', `${r.legacyLabel} · ${r.sourceLabel}`),
    node('small', [`giá trị gốc ${r.decision ?? 'không có'}`, r.reviewedAt ? new Date(r.reviewedAt).toLocaleString('vi-VN') : null, r.reviewer].filter(Boolean).join(' · ')),
    badge(r.fresh ? 'Còn khớp phiên bản hiện tại' : 'Phiên bản đã đổi kể từ biên nhận này', r.fresh ? 'done' : 'held'));
  if (r.note) row.append(node('p', r.note));
  if (r.gateLabel) row.append(node('p', `Board ghi nhãn generationGateEffect = ${r.gateLabel}. Đây chỉ là nhãn: không công cụ sinh ảnh nào đọc nó.`, 'muted'));
  if (r.gates?.length) { const gates = node('details'); gates.append(node('summary', `${r.gates.length} gate đã ghi`)); r.gates.forEach(g => gates.append(node('p', `${g.id} · ${g.status} · ${g.evidence}`, 'source-path'))); row.append(gates); }
  row.append(node('p', r.receiptPath, 'source-path'));
  return row;
}
function ownerItemByRepoPath(repoPath) {
  const prefix = `${workspace.production.ownerPath}/`;
  return typeof repoPath === 'string' && repoPath.startsWith(prefix) ? workspace.items.find(i => i.path === repoPath.slice(prefix.length)) ?? null : null;
}
function pathLink(repoPath) {
  const target = ownerItemByRepoPath(repoPath);
  return target ? button(target.title, () => openItem(target), 'related-link') : node('p', repoPath, 'source-path');
}
const boardStatus = { candidate: 'Ứng viên', approved: 'Đã duyệt', deprecated: 'Ngừng dùng', archived: 'Lưu trữ', draft: 'Nháp' };
const sectionNames = { identity: 'Nhận diện', foundations: 'Nền tảng', layouts: 'Bố cục', 'motion-sound': 'Chuyển động & âm thanh', applications: 'Ứng dụng', acceptance: 'Nghiệm thu' };
const sectionStatus = { approved: 'Đã duyệt', planned: 'Đang làm', 'not-applicable': 'Không áp dụng' };
const sectionTones = { approved: 'done', planned: 'active' };
// Concept board manifest as a status grid; the board HTML stays a project artifact.
function boardView(item) {
  const b = item.board, view = node('article', undefined, 'document board-view');
  view.append(node('h2', b.title ?? item.title), node('p', [`Trạng thái board: ${boardStatus[b.status] ?? b.status ?? 'Chưa khai báo'}`, b.styleRef ? `style ${b.styleRef}` : null, b.lastReviewed ? `xem lại ${b.lastReviewed}` : null].filter(Boolean).join(' · '), 'status-label'));
  view.append(node('p', `Concept board ${b.ref}. Trạng thái do board tự khai báo; PH chỉ đọc, không duyệt style.`, 'muted'));
  const grid = node('div', undefined, 'board-sections');
  for (const section of b.sections) {
    const card = node('section', undefined, 'board-section'); card.dataset.status = section.status ?? '';
    card.append(node('h3', sectionNames[section.kind] ?? section.kind ?? 'Mục'), badge(sectionStatus[section.status] ?? section.status ?? '', sectionTones[section.status]));
    if (section.note) card.append(node('p', section.note));
    if (section.artifact) card.append(pathLink(section.artifact));
    grid.append(card);
  }
  view.append(grid);
  const files = [b.artifacts?.html, b.artifacts?.preview, b.artifacts?.contract, ...(b.artifacts?.supporting ?? [])].filter(Boolean);
  if (files.length) { const list = node('details'); list.append(node('summary', `Tài liệu của board · ${files.length}`)); files.forEach(f => list.append(pathLink(f))); view.append(list); }
  if (b.history.length) { const history = node('details'); history.append(node('summary', `Lịch sử board · ${b.history.length}`)); b.history.forEach(h => history.append(node('p', [h.version, h.date, h.change].filter(Boolean).join(' · ')))); view.append(history); }
  return view;
}
// Reference system overview (from the V4 board): the owner references, the consensus rules and any slot not yet generated.
function referenceOverview(item) {
  const system = item.referenceSystem, view = node('article', undefined, 'document reference-overview');
  view.append(node('h2', system.title));
  if (system.subtitle) view.append(node('p', system.subtitle, 'muted'));
  const refs = system.referenceIds.map(id => workspace.items.find(i => i.logicalId === id && i.kind === 'references')).filter(Boolean);
  const gallery = node('div', undefined, 'candidate-strip');
  for (const ref of refs) {
    const card = button('', () => openItem(ref), 'candidate-card'); const img = node('img'); img.src = assetUrl(ref); img.alt = '';
    card.append(img, node('strong', ref.title), node('small', ref.reference?.tier ?? '')); card.setAttribute('aria-label', ref.title); gallery.append(card);
  }
  view.append(node('h3', `Reference của owner · ${refs.length}`), gallery);
  for (const [key, title] of [['must', 'Phải giữ'], ['controlled', 'Cho phép dao động'], ['reject', 'Loại ngay']]) {
    const values = system.consensus?.[key] ?? [];
    if (!values.length) continue;
    const list = node('ul'); values.forEach(value => list.append(node('li', value)));
    view.append(node('h3', title), list);
  }
  if (system.notGenerated.length) { const missing = node('details'); missing.open = true; missing.append(node('summary', `Ô chưa tạo · ${system.notGenerated.length}`)); system.notGenerated.forEach(r => missing.append(node('p', `${r.id} · ${r.kind} · ${r.status}`, 'source-path'))); view.append(missing); }
  const world = system.worldPackItemId && workspace.items.find(i => i.id === system.worldPackItemId);
  if (world) view.append(button('Mở world pack', () => openItem(world), 'related-link'));
  return view;
}
function referenceDetail(item) {
  const block = node('section', undefined, 'reference-detail');
  if (item.reference.tier) block.append(node('p', `Tầng tham chiếu: ${item.reference.tier.replaceAll('-', ' ')}`, 'status-label'));
  for (const [values, title] of [[item.reference.learn, 'Học từ ảnh này'], [item.reference.neverCopy, 'Không sao chép']]) {
    if (!values.length) continue;
    const list = node('ul'); values.forEach(value => list.append(node('li', value))); block.append(node('h3', title), list);
  }
  return block;
}
function artifactDetail(item) {
  const a = item.artifact, block = node('section', undefined, 'reference-detail');
  block.append(node('p', [a.kind.replaceAll('-', ' '), a.status.replaceAll('-', ' '), a.entityRef].filter(Boolean).join(' · '), 'status-label'));
  if (a.criteria.length) { const list = node('ul'); a.criteria.forEach(value => list.append(node('li', value))); block.append(node('h3', 'Tiêu chí nghiệm thu'), list); }
  if (a.receipt) {
    block.append(node('h3', 'Biên nhận review của tài sản'), node('p', `${a.receipt.decision} · ${a.receipt.reviewer}`, 'muted'));
    if (a.receipt.criteriaEvidence.length) { const evidence = node('details'); evidence.append(node('summary', `Bằng chứng theo tiêu chí · ${a.receipt.criteriaEvidence.length}`)); a.receipt.criteriaEvidence.forEach(e => evidence.append(node('p', e, 'source-path'))); block.append(evidence); }
  }
  return block;
}
const candidateStatus = { candidate: 'Ứng viên', rejected: 'Đã loại', selected: 'Đã chọn theo sổ' };
const checkMarks = { pass: '✓ Đạt', fail: '✗ Không đạt', unknown: '? Chưa rõ' };
function candidateSetOf(item) {
  return candidateSetState(workspace.candidateSets, workspace.items, events).find(set => set.id === item.candidate?.setId) ?? null;
}
// The whole set beside the item: every alternative, its status and decision, the canon checklist and a side-by-side view.
function candidatePanel(item) {
  const set = candidateSetOf(item), section = node('section', undefined, 'candidate-panel');
  if (!set) return section;
  section.append(node('h3', `Bộ ứng viên · ${set.title}`));
  if (set.purpose) section.append(node('p', set.purpose, 'muted'));
  const chosen = set.selection ? workspace.items.find(i => i.id === set.selection.itemId) : null;
  const ledger = set.ledgerSelected.map(id => workspace.items.find(i => i.id === id)?.candidate.label).filter(Boolean);
  section.append(node('p', chosen
    ? `Đã chọn trong PH: ${chosen.candidate.label} · ${new Date(set.selection.createdAt).toLocaleString('vi-VN')}${set.selection.newSince.length ? ` · ${set.selection.newSince.length} bản mới chưa được so` : ''}`
    : ledger.length ? `Chưa chọn trong PH. Sổ ứng viên ghi đã chọn: ${ledger.join(', ')}.` : 'Chưa chọn bản nào trong bộ này.', 'status-label'));
  const members = set.members.map(m => ({ ...m, item: workspace.items.find(i => i.id === m.id) })).filter(m => m.item);
  const tags = m => [candidateStatus[m.item.candidate.status], m.decision ? decisions[m.decision] : null, set.selection?.itemId === m.id ? 'Đang được chọn' : null].filter(Boolean).join(' · ');
  const strip = node('div', undefined, 'candidate-strip');
  for (const m of members) {
    const card = button('', () => openItem(m.item), 'candidate-card');
    if (m.id === item.id) card.setAttribute('aria-current', 'true');
    const img = node('img'); img.src = assetUrl(m.item); img.alt = ''; img.loading = 'lazy';
    card.append(img, node('strong', m.item.candidate.label), node('small', tags(m)));
    card.setAttribute('aria-label', `${m.item.candidate.label} · ${tags(m)}`);
    strip.append(card);
  }
  section.append(strip);
  if (set.canonChecks.length) {
    const wrapper = node('div', undefined, 'reading-table'); wrapper.tabIndex = 0; wrapper.setAttribute('role', 'region'); wrapper.setAttribute('aria-label', 'Kiểm tra canon theo từng bản');
    const table = node('table'), head = node('tr'), corner = node('th', 'Tiêu chí canon'); corner.setAttribute('scope', 'col'); head.append(corner);
    for (const m of members) { const th = node('th', m.item.candidate.label); th.setAttribute('scope', 'col'); head.append(th); }
    const thead = node('thead'); thead.append(head); const tbody = node('tbody');
    for (const check of set.canonChecks) {
      const row = node('tr'), title = node('th', check.label); title.setAttribute('scope', 'row'); row.append(title);
      for (const m of members) row.append(node('td', checkMarks[m.item.candidate.checks[check.id]] ?? '- Chưa ghi'));
      tbody.append(row);
    }
    table.append(thead, tbody); wrapper.append(table); section.append(wrapper);
  }
  const compare = node('details', undefined, 'candidate-compare'), grid = node('div', undefined, 'candidate-compare-grid');
  compare.append(node('summary', `So sánh cạnh nhau · ${members.length} bản`), grid);
  compare.addEventListener('toggle', () => {
    if (!compare.open || grid.children.length) return;
    for (const m of members) {
      const figure = node('figure'), img = node('img'); img.src = assetUrl(m.item); img.alt = m.item.candidate.label;
      figure.append(img, node('figcaption', `${m.item.candidate.label} · ${tags(m)}`)); grid.append(figure);
    }
  });
  section.append(compare);
  section.append(node('p', [item.candidate.model, item.candidate.job ? `job ${item.candidate.job}` : null, item.candidate.selectedBy ? `chọn theo sổ: ${item.candidate.selectedBy}` : null, `sha256 ${item.sha256.slice(0, 16)}`].filter(Boolean).join(' · '), 'source-path'));
  return section;
}
// Choosing one candidate is an `approve` that names every other current candidate it was compared with.
function candidateChoice(item) {
  const set = candidateSetOf(item); if (!set) return null;
  const ownerKey = productionKey, snapshotHash = workspace.inputHash;
  const others = set.members.map(m => workspace.items.find(i => i.id === m.id)).filter(i => i && i.id !== item.id && i.status !== 'stale');
  const section = node('section', undefined, 'review-panel candidate-choice'); section.append(node('h3', 'Chọn trong bộ ứng viên'));
  if (set.selection?.itemId === item.id) { section.append(node('p', 'Bản này đang được chọn cho bộ. Muốn đổi, chọn bản khác hoặc gửi “Cần sửa” cho bản này.', 'muted')); return section; }
  if (!others.length) { section.append(node('p', 'Bộ chỉ có một bản. Dùng “Duyệt” ở phần review bên dưới.', 'muted')); return section; }
  section.append(node('p', `Ghi nhận “Duyệt” cho ${item.candidate.label}, so với ${others.length} bản còn lại của bộ. PH không di chuyển, đổi tên hay xóa file nào.`, 'muted'));
  if (item.lifecycle === 'rejected-history') section.append(node('p', 'Sổ ứng viên đã đánh dấu bản này là bị loại. Bạn vẫn có thể chọn nếu muốn giữ nó.', 'note-box'));
  const state = node('p', '', 'muted'); state.setAttribute('role', 'status');
  const confirm = node('div', undefined, 'note-box'); confirm.hidden = true;
  const choose = button(`Chọn ${item.candidate.label}`, () => { confirm.hidden = false; choose.disabled = true; }, 'button primary');
  choose.disabled = item.status === 'stale';
  const run = button('Xác nhận chọn', async () => {
    run.disabled = true;
    try {
      const result = await sendFeedback({ productionKey: ownerKey, eventId: crypto.randomUUID(), itemId: item.id, itemHash: item.sha256, inputHash: snapshotHash, decision: 'approve', note: '', mentions: [], alternatives: others.map(o => o.id) });
      if (await refreshAfterWrite(ownerKey, snapshotHash, [result.event])) { status(`Đã chọn ${item.candidate.label} cho bộ ${set.title}.`); renderItems(); renderViewer(); }
    } catch (e) { state.textContent = `Chưa lưu được: ${e.message}`; run.disabled = false; }
  }, 'button primary');
  confirm.append(node('p', `Chọn ${item.candidate.label} cho bộ “${set.title}”?`), run, button('Hủy', () => { confirm.hidden = true; choose.disabled = false; }));
  section.append(choose, confirm, state);
  return section;
}
async function sendFeedback(submission) {
  const session = await api('/__production-house/workspace-session');
  return api('/__production-house/workspace-feedback', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ph-review-token': session.token }, body: JSON.stringify(submission) });
}
// After a write, re-read events and projections for the same snapshot; never keep pre-write audit/inbox projections.
async function refreshAfterWrite(ownerKey, snapshotHash, written = []) {
  if (productionKey !== ownerKey || workspace?.inputHash !== snapshotHash) return false;
  events = [...written, ...events.filter(e => !written.some(w => w.id === e.id))];
  auditState = null; decisionInbox = null;
  const refreshId = loadId;
  try {
    const fresh = await api('/__production-house/workspace?' + new URLSearchParams({ id: ownerKey }));
    if (productionKey !== ownerKey || refreshId !== loadId) return false;
    if (fresh.workspace.inputHash === snapshotHash) {
      events = fresh.events; eventStore = fresh.eventStore;
      auditState = fresh.audit ?? null; decisionInbox = fresh.decisionInbox ?? null; videoStatus = fresh.videoStatus ?? videoStatus;
      // The post list is outside inputHash: take it with the to-dos, so a badge and a step never come from two reads.
      workspace.publishing = fresh.workspace.publishing ?? workspace.publishing;
    }
  } catch { /* Saved feedback stays saved; unknown projections remain visibly unverified. */ }
  if (productionKey !== ownerKey || refreshId !== loadId) return false;
  $('production-meta').lastElementChild.textContent = feedbackSummary();
  return true;
}
// Quick reasons for the chosen decision; each chip toggles one bullet line in the note.
function reasonChips(getDecision, note, onToggle) {
  const element = node('div', undefined, 'reason-chips'); element.setAttribute('role', 'group'); element.setAttribute('aria-label', 'Lý do nhanh');
  const render = () => {
    element.replaceChildren();
    const decision = getDecision();
    if (!decision) { element.append(node('small', 'Chọn kết quả để thấy lý do nhanh.', 'muted')); return; }
    const lines = note.value.split('\n').map(value => value.trim());
    for (const reason of quickReasons[decision] ?? []) {
      const chip = button(reason, () => { note.value = toggleReasonLine(note.value, reason); onToggle(); }, 'reason-chip');
      chip.setAttribute('aria-pressed', String(lines.includes(`• ${reason}`)));
      element.append(chip);
    }
  };
  render();
  return { element, render };
}
function renderInspector(item) {
  const ownerKey = productionKey, snapshotHash = workspace.inputHash;
  if (item.candidate) { const choice = candidateChoice(item); if (choice) $('inspector').append(choice); }
  if (item.kind === 'outputs' && item.mime === 'video/mp4' && item.status === 'source' && item.lifecycle !== 'rejected-history') {
    const learn = node('section',undefined,'review-panel');
    const field = node('div',undefined,'review-field'), label = node('label','Điều muốn giữ (tùy chọn)');
    const keep = node('textarea'); keep.id = label.htmlFor = 'style-keep'; keep.maxLength = 500; keep.rows = 2;
    keep.placeholder = 'Ví dụ, giữ góc máy và độ nảy khi chạm đất';
    field.append(label,keep);
    const result = node('p','Lưu riêng video và công thức trên máy. Trạng thái duyệt giữ nguyên.','muted');
    result.setAttribute('role','status');
    const save = button('Tốt · Lưu công thức', async () => {
      save.disabled = true; result.textContent = 'Đang lưu mẫu…';
      try {
        const session = await api('/__production-house/workspace-session');
        const data = await api('/__production-house/workspace-learn',{method:'POST',
          headers:{'content-type':'application/json','x-ph-review-token':session.token},
          body:JSON.stringify({good:true,productionKey:ownerKey,inputHash:snapshotHash,itemId:item.id,itemHash:item.sha256,keep:keep.value})});
        const link = node('a','Xem trong Phong cách');
        link.href = '/production-house#library=knowledge&scope=styles&q='+data.id;
        link.target = '_blank'; link.rel = 'noopener';
        result.textContent = data.created ? 'Đã lưu. ' : 'Đã có bản này. Giữ nguyên công thức cũ. ';
        result.append(link); keep.disabled = true;
      } catch(e) { result.textContent = e.message; save.disabled = false; }
    });
    learn.append(node('h3','Học từ bản dựng'),field,save,result); $('inspector').append(learn);
  }
  const review = node('section', undefined, 'review-panel'); review.append(node('h3', 'Đánh giá nội dung'));
  const draft = readDraft(item);
  const target = node('div', undefined, 'review-target');
  target.append(node('small', `Đang xem · ${labels[item.kind] ?? 'Nội dung'}`), node('p', item.title, 'review-target-title'), node('p', item.path, 'source-path'), node('p', 'Phản hồi chỉ áp dụng cho phiên bản đang xem. Việc này không duyệt toàn bộ video hay bản cuối.', 'muted'));
  const saved = node('div', undefined, 'review-saved');
  const renderSaved = () => {
    const event = latestDecisionFor(item.id);
    const headline = node('div', undefined, 'review-saved-head'), badge = node('span', event ? decisions[event.decision] ?? 'Đã ghi nhận' : 'Chưa đánh giá', 'ph-status');
    badge.dataset.tone = reviewTone(item); headline.append(node('h4', 'Đã lưu'), badge);
    saved.replaceChildren(headline);
    saved.append(node('p', event ? `Lưu lúc ${new Date(event.createdAt).toLocaleString('vi-VN')}` : 'Chưa có phản hồi còn hiệu lực trong lịch sử đã tải.', 'muted'));
    if (event?.note) saved.append(node('p', event.note));
  };
  renderSaved(); review.append(target, saved, node('h4', 'Gửi phản hồi mới'));
  const decision = choiceGroup('decision', 'Kết quả', Object.entries(decisions), draft?.decision ?? null, 'review-field');
  const note = node('textarea'); note.id = 'review-note'; note.maxLength = 600; note.placeholder = 'Điều cần giữ hoặc cần sửa…'; note.setAttribute('aria-label', 'Phản hồi cho nội dung'); note.value = draft?.note ?? '';
  const noteGroup = node('div', undefined, 'review-field'), noteLabel = node('label', 'Nhận xét'); noteLabel.htmlFor = note.id; noteGroup.append(noteLabel, note);
  const mentionLabel = node('label', 'Mention nội dung liên quan'); mentionLabel.htmlFor = 'mention-search';
  const mentionSearch = node('input'); mentionSearch.id = 'mention-search'; mentionSearch.type = 'search'; mentionSearch.placeholder = 'Tên, loại hoặc đường dẫn…'; mentionSearch.setAttribute('aria-label', 'Tìm mục để mention');
  const mention = node('select'); mention.id = 'mention'; mention.setAttribute('aria-label', 'Thêm liên kết');
  let mentionIds = (draft?.mentions ?? (draft?.mention ? [draft.mention] : [])).filter(id => workspace.items.some(i => i.id === id));
  const mentionDetails = node('details', undefined, 'mention-section'), mentionSummary = node('summary');
  mentionDetails.open = mentionIds.length > 0;
  const mentionChips = node('div', undefined, 'mention-chips'), mentionCount = node('small');
  const mentionItems = workspace.items.filter(i => i.id !== item.id);
  const renderMentions = () => {
    mention.replaceChildren(option('Chọn kết quả để thêm…', '')); mentionChips.replaceChildren();
    const query = mentionSearch.value.trim().toLocaleLowerCase();
    const matches = mentionItems.filter(i => !mentionIds.includes(i.id) && `${labels[i.kind]} ${i.title} ${i.path}`.toLocaleLowerCase().includes(query));
    matches.slice(0, 30).forEach(i => mention.append(option(`${labels[i.kind]} / ${i.title} · ${i.path.split('/').slice(-2).join('/')}`, i.id)));
    mentionCount.textContent = matches.length > 30 ? `30 / ${matches.length} kết quả. Nhập thêm để thu hẹp.` : `${matches.length} kết quả · ${mentionIds.length} / 20 đã liên kết`;
    mention.disabled = mentionIds.length >= 20 || !matches.length;
    mentionSummary.textContent = mentionIds.length ? `Mention nguồn tham chiếu · ${mentionIds.length}` : 'Thêm mention nguồn tham chiếu';
    mentionIds.forEach(id => { const target = mentionItems.find(i => i.id === id); if (!target) return;
      const chip = button(`@ ${target.title}`, () => { mentionIds = mentionIds.filter(value => value !== id); capture(); renderMentions(); }, 'mention-chip'); chip.setAttribute('aria-label', `Bỏ mention ${target.title}`); const x = node('span', undefined, 'ph-icon'); x.dataset.icon = 'close'; x.setAttribute('aria-hidden', 'true'); chip.append(x); mentionChips.append(chip);
    });
  };
  const localState = node('p', draft ? 'Đã lưu nháp trên máy, chưa gửi.' : 'Chưa gửi phản hồi mới.', 'muted'); localState.setAttribute('role', 'status');
  const canSubmit = () => item.status !== 'stale' && !!decision.value && (!['needs-fix', 'hold'].includes(decision.value) || !!note.value.trim());
  const siblings = collectionItems(category), next = siblings[siblings.findIndex(i => i.id === item.id) + 1] ?? null;
  const setDisabled = () => { save.disabled = !canSubmit(); saveNext.disabled = !canSubmit() || !next; };
  const capture = () => { writeDraft(item, { decision: decision.value, note: note.value, mentions: [...mentionIds] }, ownerKey); localState.textContent = 'Bản nháp local, chưa gửi.'; setDisabled(); reasons.render(); };
  const reasons = reasonChips(() => decision.value, note, capture);
  noteGroup.append(reasons.element);
  note.addEventListener('input', capture); decision.element.addEventListener('change', capture);
  mentionSearch.addEventListener('input', renderMentions);
  mention.addEventListener('change', () => { if (mention.value && !mentionIds.includes(mention.value) && mentionIds.length < 20) mentionIds.push(mention.value); capture(); renderMentions(); });
  renderMentions();
  const submit = async advance => {
    if (!canSubmit()) return;
    save.disabled = true; saveNext.disabled = true;
    const sentDraft = { decision: decision.value, note: note.value, mentions: [...mentionIds] };
    const savedDraftKey = draftKey(item, ownerKey);
    writeDraft(item, sentDraft, ownerKey);
    const payload = { productionKey: ownerKey, itemId: item.id, itemHash: item.sha256, inputHash: snapshotHash, decision: sentDraft.decision, note: sentDraft.note, mentions: sentDraft.mentions };
    const payloadKey = JSON.stringify(payload);
    if (!pendingEventIds.has(payloadKey)) pendingEventIds.set(payloadKey, crypto.randomUUID());
    const submission = { ...payload, eventId: pendingEventIds.get(payloadKey) };
    try {
      const result = await sendFeedback(submission);
      const unchanged = JSON.stringify(drafts.get(savedDraftKey)) === JSON.stringify(sentDraft);
      if (unchanged) {
        drafts.delete(savedDraftKey);
        try { if (draftStorage.getItem(savedDraftKey) === JSON.stringify(sentDraft)) draftStorage.removeItem(savedDraftKey); } catch { /* Receipt is durable. */ }
      }
      pendingEventIds.delete(payloadKey);
      localState.textContent = unchanged ? 'Hệ thống đã tiếp nhận và lưu receipt.' : 'Đã nhận bản gửi trước; thay đổi mới vẫn là bản nháp.';
      if (await refreshAfterWrite(ownerKey, snapshotHash, [result.event])) {
        renderSaved();
        status(result.event.task ? 'Đã lưu phản hồi và tạo yêu cầu chỉnh sửa cho AI. Yêu cầu đang chờ bạn cho chạy.' : 'Đã lưu phản hồi cho phiên bản này.');
        // Move on only when nothing was typed while saving, so an unsent change is never left behind.
        if (advance && unchanged && next && view === 'work') { openItem(next); return; }
        if (view === 'work') renderItems(); else if (view === 'feedback') renderFeedback(); else renderWorkflow();
      }
    } catch (e) { localState.textContent = `Chưa được tiếp nhận: ${e.message}. Bản nháp được giữ.`; if (productionKey === ownerKey) status(e.message, true); }
    finally { setDisabled(); }
  };
  const save = button('Lưu phản hồi', () => submit(false), 'button primary'); save.id = 'save-feedback';
  const saveNext = button('Lưu & sang mục tiếp', () => submit(true)); saveNext.id = 'save-next'; saveNext.dataset.arrow = 'next';
  saveNext.title = next ? `Mục tiếp: ${next.title}` : 'Đây là mục cuối của danh sách';
  setDisabled();
  mentionDetails.append(mentionSummary, mentionLabel, mentionSearch, mention, mentionCount, mentionChips);
  const actions = node('div', undefined, 'review-actions'), buttons = node('div', undefined, 'button-row');
  buttons.append(save, saveNext); actions.append(buttons, localState, node('p', 'Phím tắt: J / K chuyển mục · 1-4 chọn kết quả · ⌘/Ctrl + Enter lưu · thêm Shift để lưu và sang tiếp', 'muted shortcut-hint'));
  const guidance = node('p', item.status === 'stale' ? 'Nguồn đã thay đổi. Hãy bấm “Cập nhật nguồn” trước khi gửi phản hồi.' : '“Duyệt” chỉ ghi nhận phiên bản này. “Tạm giữ” và “Cần sửa” cần nhận xét. Khi chọn “Cần sửa”, PH tạo việc cho AI và chờ bạn cho chạy.', 'muted');
  guidance.id = 'review-guidance'; decision.element.setAttribute('aria-describedby', guidance.id); note.setAttribute('aria-describedby', guidance.id);
  review.append(decision.element, guidance, noteGroup, mentionDetails, actions); $('inspector').append(review);
  const legacyReceipts = legacyReceiptsFor(item);
  if (legacyReceipts.length) { const legacy = node('details', undefined, 'inspector-disclosure'); legacy.open = true; legacy.append(node('summary', `Biên nhận từ board cũ · ${legacyReceipts.length}`)); legacyReceipts.forEach(r => legacy.append(legacyReceiptRow(r))); $('inspector').append(legacy); }
  const context = node('details', undefined, 'inspector-disclosure'); context.open = true; context.append(node('summary', 'Làm tiếp với AI'), node('p', 'Gói gồm nguồn, phiên bản và phản hồi đã lưu. AI vẫn cần quyền riêng để tạo nội dung.', 'muted'), button('Mở gói ngữ cảnh', () => showPacket(item, undefined, latestDecisionFor(item.id)?.id))); $('inspector').append(context);
  const related = node('details', undefined, 'inspector-disclosure'); related.append(node('summary', 'Liên kết nguồn'));
  for (const relation of item.related) { const target = workspace.items.find(i => i.id === relation.id); if (target) related.append(button(`${relation.relation} / ${target.title}`, () => openItem(target), 'related-link')); }
  const usedBy = workspace.edges.filter(e => e.to === item.id);
  if (usedBy.length) {
    const detail = node('details'); detail.append(node('summary', `Được dùng bởi ${usedBy.length} liên kết`));
    usedBy.forEach(e => { const target = workspace.items.find(i => i.id === e.from); if (target) detail.append(button(target.title, () => openItem(target), 'related-link')); }); related.append(detail);
  }
  if (!item.related.length && !usedBy.length) related.append(node('p', 'Chưa có liên kết khai báo. Không suy diễn authority.', 'muted'));
  $('inspector').append(related);
  const provenance = node('details', undefined, 'inspector-disclosure'); provenance.append(node('summary', 'Nguồn & revision'), node('p', sourceStatus(item), 'status-label'), node('p', `${item.ownerPath}/${item.path}`, 'source-path'), node('p', item.sha256, 'source-path'));
  $('inspector').append(provenance);
}
async function showPacket(item, objective, eventId) {
  const ownerKey = productionKey, snapshot = workspace.inputHash;
  try {
    const result = await api('/__production-house/workspace-context?' + new URLSearchParams({ id: ownerKey, snapshot, item: item.id, ...(eventId ? { event: eventId } : {}), objective: objective || 'Review và đề xuất revision cho mục được chọn.' }));
    if (productionKey !== ownerKey || workspace?.inputHash !== snapshot) return;
    packet = result;
    $('copy-packet').textContent = 'Sao chép JSON';
    $('packet-text').textContent = JSON.stringify(packet, null, 2); $('packet-dialog').showModal();
  } catch (e) { status(e.message, true); }
}
const criterionNames = {
  'voice-recorded': 'Bản thu voice', 'candidate-render': 'Bản dựng candidate',
  'frames-reviewed': 'Review các phân cảnh', 'frames-resolved': 'Phản hồi cần xử lý của phân cảnh',
  'declared-audits-reproducible': 'Kiểm chứng lại các audit đã khai báo',
};
const checkNames = { pass: 'Đạt tiêu chí', fail: 'Chưa đạt', unknown: 'Chưa xác minh', at_risk: 'Cần kiểm tra', not_applicable: 'Không áp dụng' };
function auditStatus(value) { return ({ READY: 'Đạt tiêu chí kiểm tra', IMPROVE: 'Cần cải thiện', BLOCKED: 'Đang bị chặn' })[value] ?? 'Chưa được kiểm tra'; }
function criterionTitle(c) {
  return criterionNames[c.id] ?? c.title ?? auditState?.stageRows?.flatMap(r => r.criteria).find(r => r.id === c.id)?.title ?? c.id;
}
function criterionAction(c) {
  // Exact declared paths win. Category links are navigation aids, never inferred authority.
  const path = c.id === 'voice-recorded' ? workspace.constraints.voiceWorkflow?.recordingSheet : c.id === 'script-quality' ? workspace.constraints.script : null;
  const target = path && workspace.items.find(i => i.path === path && i.status !== 'stale');
  if (target) return button(`Mở ${target.title}`, () => openItem(target));
  const kind = ({ 'voice-recorded':'voice', 'candidate-render':'outputs', 'video-qa':'receipts',
    'frames-reviewed':'frames', 'frames-resolved':'frames', 'declared-audits-reproducible':'receipts',
    'script-quality':'documents', 'style-system':'references', continuity:'characters' })[c.id];
  if (!kind) return null;
  return button(`Xem ${labels[kind]}`, () => route({ view:'work', category:kind, item:workspace.items.find(i => i.kind === kind)?.id ?? '' }));
}
function renderCriterion(c, parent) {
  const row = node('div', undefined, 'stage-row');
  row.append(node('strong', criterionTitle(c)), badge(`${checkNames[c.status] ?? 'Chưa xác minh'}${c.hard ? ' · bắt buộc' : ''}`, checkTones[c.status]));
  if (c.id === 'voice-recorded' && workspace.constraints.voiceStatus === 'awaiting-user-recording') row.append(node('p', 'Chờ bản thu giọng thật. Timing và phụ đề cuối sẽ bám theo bản thu.', 'muted'));
  const action = criterionAction(c); if (action) row.append(action);
  const evidence = node('details'); evidence.append(node('summary', 'Căn cứ kiểm tra'), node('p', c.evidence ?? c.why ?? 'Chưa có bằng chứng.', 'source-path'));
  row.append(evidence); parent.append(row);
}
function renderAuditOverview(parent) {
  const shell = phCard('Kiểm tra toàn bộ video', 'Kết quả kiểm tra không thay thế duyệt sáng tạo hoặc quyền phát hành.', 'audit-overview');
  shell.actions.append(badge(auditStatus(auditState?.status), auditTones[auditState?.status]));
  const section = shell.body;
  if (!auditState?.complete) section.append(node('p', auditState?.note ?? 'Chưa có đủ kết quả kiểm tra. Hãy cập nhật nguồn.', 'note-box'));
  else if (!auditState.latest) section.append(node('p', auditState.note ?? 'Chưa có kết quả kiểm tra còn hiệu lực.', 'muted'));
  if (auditState?.latest && auditState.complete) {
    section.append(node('small', `Theo receipt ${new Date(auditState.latest.createdAt).toLocaleString('vi-VN')}`, 'muted'));
    if (auditState.nextBest) {
      section.append(node('h3', 'Bước tiếp theo'));
      renderCriterion(auditState.gaps.find(g => g.id === auditState.nextBest.id) ?? auditState.nextBest, section);
    }
    const other = auditState.gaps.filter(g => g.id !== auditState.nextBest?.id);
    if (other.length) {
      const gaps = node('details'); gaps.append(node('summary', `${other.length} điểm cần chú ý khác`));
      other.forEach(g => renderCriterion(g, gaps)); section.append(gaps);
    }
    const provenance = node('details'); provenance.append(node('summary', 'Phạm vi & receipt'), node('p', `Toàn production · ${workspace.recipe.title}\n${auditState.latest.id}`, 'source-path')); section.append(provenance);
  }
  parent.append(shell.card);
}
// A copy for reading or sharing; the event files stay the only source of review history.
function exportFeedback() {
  const data = { schemaVersion: 1, contextType: 'media-forge.production-house-feedback-export', exportedAt: new Date().toISOString(),
    authoritative: false, canonPromotion: 'forbidden', production: { ownerPath: workspace.production.ownerPath, title: workspace.production.title ?? null },
    graphInputHash: workspace.inputHash, eventStore, events, decisionInbox, audit: auditState };
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }));
  const link = node('a'); link.href = url; link.download = `${workspace.production.slug || 'production'}-feedback.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status(`Đã xuất ${events.length} bản ghi feedback ra JSON. File chỉ là bản sao để đọc, không phải nguồn duyệt.`);
}
function renderNotes(parent, currentIds) {
  const notes = events.filter(e => e.kind === 'human-note' && e.stale === false);
  const shell = phCard(`Ghi chú chung cho cả video · ${notes.length}`, 'Hướng chung cho toàn video như giọng, nhịp, màu. Đi kèm mọi gói ngữ cảnh cho AI; không phải quyết định duyệt.', 'inbox-group');
  shell.card.id = 'feedback-notes'; const section = shell.body;
  for (const note of notes) { currentIds.add(note.id); section.append(renderEvent(note)); }
  const field = node('textarea'); field.id = 'production-note'; field.maxLength = 1200; field.placeholder = 'Ví dụ: giọng đọc toàn video cần chậm hơn một nhịp.';
  const label = node('label', 'Nội dung ghi chú'); label.htmlFor = field.id;
  const count = node('small', '0/1200'), state = node('p', '', 'muted'); state.setAttribute('role', 'status');
  const save = button('Lưu ghi chú chung', async () => {
    const ownerKey = productionKey, snapshotHash = workspace.inputHash; save.disabled = true;
    try {
      const result = await sendFeedback({ productionKey: ownerKey, eventId: crypto.randomUUID(), subject: 'production', itemId: null, itemHash: null, inputHash: snapshotHash, note: field.value, mentions: [] });
      try { if (readNoteDraft(draftStorage.getItem(NOTE_DRAFT_KEY), ownerKey) === field.value) draftStorage.removeItem(NOTE_DRAFT_KEY); } catch { /* The note is saved. */ }
      if (await refreshAfterWrite(ownerKey, snapshotHash, [result.event])) { status('Đã lưu ghi chú chung cho video.'); renderFeedback(); }
    } catch (e) { state.textContent = `Chưa lưu được: ${e.message}. Nội dung vẫn còn trong ô.`; save.disabled = false; }
  });
  save.disabled = true;
  field.addEventListener('input', () => { count.textContent = `${field.value.length}/1200`; save.disabled = !field.value.trim(); });
  // A basket sent from the libraries arrives as a draft for this video (MF-LIB-012); it is saved only when the person presses save.
  let basketDraft = ''; try { basketDraft = readNoteDraft(draftStorage.getItem(NOTE_DRAFT_KEY), productionKey); } catch { /* No draft. */ }
  if (basketDraft) { field.value = basketDraft; count.textContent = `${basketDraft.length}/1200`; save.disabled = false; state.textContent = 'Đã điền sẵn từ giỏ thư viện. Bấm Lưu ghi chú chung để AI nhận.'; }
  const group = node('div', undefined, 'review-field'); group.append(label, field, count);
  const composer = node('details', undefined, 'note-composer'); composer.open = !notes.length || Boolean(basketDraft);
  composer.append(node('summary', 'Thêm ghi chú chung'), group, save, state);
  section.append(composer); parent.append(shell.card);
}
// "Gợi ý tham khảo" (MF-LIB-013): library items for this video's type. Read-only links into the library; the guess is
// shown as a guess, with the declared type beside it.
let suggestSource = null;
function renderSuggestions() {
  const type = workspace.constraints.contentType, shell = phCard('Gợi ý tham khảo', type ? `Đoán theo dạng video đã khai: ${type}` : 'Video chưa khai dạng (contentType); đoán theo tên video.', 'overview-suggest');
  shell.card.id = 'overview-suggest'; const wait = node('p', 'Đang tìm trong thư viện…', 'ph-empty');
  wait.setAttribute('role', 'status'); shell.body.append(wait);
  const video = { contentType: type, title: workspace.production.title };
  suggestSource ??= Promise.all([api(knowledgeEndpoint).then(validateKnowledge), api(needsEndpoint)]);
  suggestSource.then(([data, vocab]) => {
    const ids = suggestNeeds(vocab.needs, video).filter(id => data.needs.some(n => n.id === id));
    if (!ids.length) { wait.textContent = 'Thư viện chưa có nhóm nhu cầu nào khớp dạng video này.'; shell.body.append(button('Mở thư viện', () => { location.hash = 'library=knowledge'; }, 'link-button')); return; }
    wait.remove();
    for (const id of ids) {
      const need = data.needs.find(n => n.id === id), kinds = needKindCounts(data, id), group = node('div', undefined, 'overview-suggest-need');
      const open = button(needLabel(need.label), () => { location.hash = new URLSearchParams({ library: 'knowledge', need: id }).toString(); }, 'link-button');
      const chips = node('div', undefined, 'overview-suggest-kinds');
      for (const [kind, label, count] of kinds) { const chip = button('', () => { location.hash = new URLSearchParams({ library: 'knowledge', need: id, kind }).toString(); }, 'button'); chip.append(node('span', label), node('span', String(count), 'chip-count')); chips.append(chip); }
      const say = node('span', '', 'muted'); say.setAttribute('role', 'status');
      const copy = button('Sao chép cho AI', async () => { try { await navigator.clipboard.writeText(aiCommand('', id, '')); say.textContent = 'Đã sao chép'; } catch { say.textContent = 'Không sao chép được'; } setTimeout(() => { say.textContent = ''; }, 1500); }, 'link-button');
      const foot = node('div', undefined, 'overview-suggest-foot'); foot.append(copy, say);
      if (need.need?.trim()) group.dataset.cardText = '';
      group.append(open, node('p', need.need, 'ph-card-hint'), chips, foot); shell.body.append(group);
    }
  }).catch(() => { suggestSource = null; wait.textContent = 'Chưa đọc được thư viện. Tải lại trang để thử lại.'; });
  return shell.card;
}
// Candidate sets with more than one live option and no current PH choice: the owner's open picks.
function openPickSets() {
  return candidateSetState(workspace?.candidateSets, workspace?.items, events)
    .filter(set => !set.selection && set.members.filter(m => workspace.items.find(i => i.id === m.id)?.lifecycle !== 'rejected-history').length > 1);
}
function renderPendingSets(parent) {
  if (!workspace?.candidateSets?.length) return;
  const sets = openPickSets();
  const shell = phCard(`Bộ ứng viên chờ chọn · ${sets.length}`, sets.length ? '' : 'Không có bộ nào có từ hai bản còn dùng mà chưa chọn.', `inbox-group${sets.length ? '' : ' is-empty'}`, sets.length > 0);
  shell.card.id = 'feedback-candidates'; const section = shell.body;
  for (const set of sets) {
    const first = workspace.items.find(i => i.id === set.members.find(m => workspace.items.find(x => x.id === m.id)?.lifecycle !== 'rejected-history')?.id);
    const row = node('div', undefined, 'legacy-receipt');
    row.append(node('strong', set.title), node('small', `${set.members.length} bản${set.ledgerSelected.length ? ' · sổ Markdown đã ghi một lựa chọn' : ''}`));
    if (first) row.append(button('Mở để chọn', () => openItem(first), 'related-link'));
    section.append(row);
  }
  parent.append(shell.card);
}
// What the legacy boards recorded, kept readable after the boards are retired: their receipts and the
// passport's own record of earlier review batches.
function renderLegacyHistory(parent) {
  const receipts = workspace?.legacyReceipts ?? [], previous = workspace?.constraints?.previousProductionHouseReviews ?? [];
  if (!receipts.length && !previous.length) return;
  const shell = phCard(`Lịch sử từ board cũ · ${receipts.length + previous.length}`, 'Chỉ đọc. Giá trị gốc được giữ nguyên; board V2/V4 gọi review-pass là “ĐÃ DUYỆT”.', 'inbox-group');
  shell.card.id = 'feedback-legacy'; const section = shell.body;
  for (const r of receipts) {
    const row = legacyReceiptRow(r), target = workspace.items.find(i => i.id === r.targetItemId);
    if (target) row.append(button(`Mở ${target.title}`, () => openItem(target), 'related-link'));
    section.append(row);
  }
  for (const entry of previous) {
    const row = node('div', undefined, 'legacy-receipt');
    row.append(node('strong', `Batch ${entry.batchId ?? 'không tên'} · ${entry.decision ?? entry.status ?? 'không ghi quyết định'}`),
      node('small', [entry.path, entry.sourceVideoSha256 ? `video ${String(entry.sourceVideoSha256).slice(0, 12)}` : null].filter(Boolean).join(' · ')));
    section.append(row);
  }
  parent.append(shell.card);
}
function jumpTo(id) {
  const target = $(id); if (!target) return;
  if (target.tagName === 'DETAILS') target.open = true;
  target.tabIndex = -1; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'start' });
}
// Hierarchy: what needs the person first (counts, then the open items), then direction notes, then checks, then history.
function renderFeedback() {
  clear('feedback-view');
  const root = $('feedback-view');
  // A rejected or truncated record must be visible: a shorter list that explains itself beats a
  // shorter list that does not, and beats a view that refuses to open at all.
  if (eventStore?.rejected?.length) {
    const warn = node('p', `${eventStore.rejected.length} bản ghi bị từ chối khi đọc và không được dùng. Danh sách dưới đây chưa đầy đủ.`, 'note-box');
    const detail = node('details'); detail.append(node('summary', 'Xem bản ghi bị từ chối'));
    eventStore.rejected.forEach(r => detail.append(node('p', `${r.id} · ${r.reason}`, 'source-path')));
    root.append(warn, detail);
  }
  if (eventStore?.truncated) root.append(node('p', `Chỉ đọc ${events.length} trên ${eventStore.total} bản ghi. Kho feedback đã vượt trần, cần dọn trước khi tin vào danh sách này.`, 'note-box'));
  const currentIds = new Set();
  const requests = decisionInbox?.unresolvedDecisions ?? [], proposals = decisionInbox?.pendingProposals ?? [];
  const summary = node('section', undefined, 'action-summary'); summary.append(node('h2', 'Cần bạn quyết'));
  const stats = node('div', undefined, 'ph-tiles action-stats');
  for (const [id, label, count, shown] of [['feedback-candidates', 'Bộ ứng viên chờ chọn', openPickSets().length, !!workspace?.candidateSets?.length],
    ['feedback-requests', 'Yêu cầu chưa xử lý', requests.length, !!decisionInbox], ['feedback-proposals', 'Đề xuất AI chờ xem', proposals.length, !!decisionInbox]]) {
    if (!shown) continue;
    // Stat tile (shared .ph-tile, label over value): it always navigates to its group.
    const stat = button('', () => jumpTo(id), 'ph-tile'); stat.dataset.empty = String(!count);
    const value = node('span', undefined, 'ph-tile-value'); value.append(node('strong', String(count)));
    stat.append(node('span', label, 'ph-tile-label'), value); stat.setAttribute('aria-label', `${label}: ${count}`); stats.append(stat);
  }
  summary.append(stats);
  if (!decisionInbox?.complete) summary.append(node('p', decisionInbox?.note ?? 'Chưa có projection trao đổi đầy đủ. Hãy cập nhật nguồn.', 'note-box'));
  root.append(summary);
  renderPendingSets(root);
  if (decisionInbox) {
    for (const [title, entries] of [['Yêu cầu chưa xử lý', requests], ['Đề xuất AI chưa có phản hồi sau đó', proposals]]) {
      const empty = decisionInbox.complete ? 'Không có mục trong nhóm này. Không đồng nghĩa video đã hoàn tất.' : 'Chưa thấy mục trong phần lịch sử đã đọc.';
      const shell = phCard(`${title} · ${entries.length}`, entries.length ? '' : empty, `inbox-group${entries.length ? '' : ' is-empty'}`, entries.length > 0);
      shell.card.id = entries === requests ? 'feedback-requests' : 'feedback-proposals';
      for (const entry of entries) { const event = events.find(e => e.id === entry.id); if (event) { currentIds.add(event.id); shell.body.append(renderEvent(event)); } }
      root.append(shell.card);
    }
  }
  renderNotes(root, currentIds);
  if (auditState) renderAuditOverview(root);
  renderLegacyHistory(root);
  const history = node('details', undefined, 'feedback-history');
  history.id = 'feedback-history';
  const remaining = events.filter(e => !currentIds.has(e.id));
  history.open = !decisionInbox;
  history.append(node('summary', `Lịch sử & receipt · ${remaining.length}`));
  const tools = node('div', undefined, 'button-row'); tools.append(button('Xuất toàn bộ feedback (JSON)', exportFeedback)); history.append(tools);
  if (!events.length && !eventStore?.rejected?.length && !eventStore?.truncated) history.append(node('p', workspace.items.some(i => i.kind === 'receipts') ? 'Chưa có feedback trong workspace chung. Có tài liệu bằng chứng khai báo trong mục Bằng chứng.' : 'Chưa có feedback hoặc tài liệu bằng chứng khai báo trong workspace chung.', 'empty'));
  remaining.forEach(event => history.append(renderEvent(event)));
  root.append(history);
}
// A changed source is amber; an AI proposal waits for the owner (blue); a decision carries its own tone.
function eventTone(event) {
  if (event.stale) return 'held';
  if (event.kind === 'agent-proposal') return 'active';
  if (event.kind === 'audit-receipt') return auditTones[event.audit?.status] ?? '';
  return { approve: 'done', 'review-pass': 'done', 'needs-fix': 'held', hold: 'held' }[event.decision] ?? '';
}
function renderEvent(event) {
    const item = workspace.items.find(i => i.id === event.itemId);
    const row = node('article', undefined, 'feedback-row'); row.append(node('h3', feedbackTitle(event, item)), badge(feedbackLabel(event), eventTone(event)), node('p', event.note || 'Không có ghi chú.'), node('small', `${new Date(event.createdAt).toLocaleString('vi-VN')} · ${event.id}`));
    if (event.task) row.append(node('p', 'Nhiệm vụ sửa đã sẵn sàng để handoff. AI chưa thực thi.', 'muted'));
    // A proposal that names the request it answers saves the reviewer from matching notes by hand.
    if (event.respondsTo) {
      const asked = events.find(e => e.id === event.respondsTo);
      row.append(node('p', asked ? `Đáp lại yêu cầu "${decisions[asked.decision] ?? 'Chưa đánh giá'}": ${asked.note || 'không có ghi chú'}` : `Đáp lại yêu cầu ${event.respondsTo}`, 'muted'));
    }
    if (item) {
      row.append(button('Mở nội dung', () => openItem(item)));
      // The objective comes from this event's note, so say whose words they are before handing them on.
      const handoff = button(isHumanDecision(event) ? 'Gói sửa cho AI' : 'Gói từ đề xuất của AI', () => showPacket(item, event.note, event.id)); handoff.disabled = event.stale; row.append(handoff);
    }
    for (const id of event.mentions) { const mentioned = workspace.items.find(i => i.id === id); if (mentioned) row.append(button(`@ ${mentioned.title}`, () => openItem(mentioned), 'related-link')); }
    return row;
}
function renderCraftResources(data) {
  const hosts = new Set(['github.com', 'linzhiqiu.github.io', 'wonderunit.com', 'theasc.com', 'helpx.adobe.com']);
  if (data?.schemaVersion !== 1 || !Array.isArray(data.resources) || data.resources.length > 12) throw Error('Invalid resource catalog');
  const section = node('section');
  section.append(node('p', `Tuyển chọn ngày ${String(data.reviewedAt ?? '')} · Đã đọc nguồn; chưa cài công cụ hoặc kiểm nghiệm độc lập các video mẫu.`, 'muted'));
  for (const resource of data.resources) {
    const url = new URL(resource.url);
    if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.username || url.password || url.port) throw Error('Unsafe resource link');
    for (const key of ['title', 'useWhen', 'apply', 'limit']) if (typeof resource[key] !== 'string' || resource[key].length > 1600) throw Error('Invalid resource text');
    const row = node('article', undefined, 'capability');
    const link = node('a', resource.title); link.dataset.arrow = 'external'; link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.referrerPolicy = 'no-referrer';
    const title = node('h3'); title.append(link);
    row.append(title, node('p', `Dùng khi: ${resource.useWhen}`), node('p', `Áp dụng: ${resource.apply}`), node('p', `Giới hạn: ${resource.limit}`, 'muted'));
    section.append(row);
  }
  return section;
}

// Runner monitoring (execution adapters, 2026-10-06). The AI runs steps from the CLI; this view
// reads their receipts and offers the three interventions only when one is actually needed.
let runsTimer = null;
async function postRunIntervention(runEvent) {
  const session = await api('/__production-house/workspace-session');
  return api('/__production-house/workspace-feedback', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ph-review-token': session.token }, body: JSON.stringify({ productionKey, runEvent }) });
}
function confirmButton(label, confirmLabel, question, action, state) {
  const wrap = node('div', undefined, 'button-row');
  const confirm = node('div'); confirm.hidden = true;
  const open = button(label, () => { confirm.hidden = false; open.disabled = true; confirmGo.focus(); }, 'button');
  const confirmGo = button(confirmLabel, async () => {
    confirmGo.disabled = true; state.textContent = 'Đang ghi…';
    try { await action(); state.textContent = 'Đã ghi.'; }
    catch (e) { state.textContent = `Chưa ghi được: ${e.message}`; confirmGo.disabled = false; }
  }, 'button primary');
  confirm.append(node('p', question), confirmGo, button('Hủy', () => { confirm.hidden = true; open.disabled = false; open.focus(); }));
  wrap.append(open, confirm);
  return wrap;
}
function renderInterventions(parent, projection, reload) {
  const { spend, checkpoint, cancellable } = projection.intervention;
  for (const run of cancellable) {
    const card = node('div', undefined, 'intervention-card'); const state = node('p', '', 'muted'); state.setAttribute('role', 'status');
    card.append(node('h3', `Đang chạy: ${run.actionId}`), node('p', `Bắt đầu ${new Date(run.startedAt).toLocaleString('vi-VN')}. Dừng sẽ gửi SIGTERM cho tiến trình và ghi yêu cầu dừng vào làn người duyệt.`, 'muted'),
      confirmButton('Dừng lần chạy', 'Xác nhận dừng', `Dừng ${run.actionId}? Biên nhận sẽ ghi "đã dừng".`, async () => { await postRunIntervention({ kind: 'run-cancel', runId: run.runId }); reload(); }, state), state);
    parent.append(card);
  }
  for (const request of spend) {
    const card = node('div', undefined, 'intervention-card'); const state = node('p', '', 'muted'); state.setAttribute('role', 'status');
    card.append(node('h3', `Chờ duyệt chi tiền · ${request.title}`));
    card.append(node('p', `${request.provider ?? 'Nhà cung cấp'} · ước tính ${request.estimate ?? '?'} ${request.unit === 'characters' ? 'ký tự' : request.unit}. Ước tính theo số ký tự, không phải số tiền chính xác của nhà cung cấp; nên đặt trần dư.`, 'muted'));
    card.append(node('p', `${request.binding.path} · sha256 ${request.binding.sha256.slice(0, 12)}…`, 'source-path'));
    if (request.problem) { card.append(node('p', request.problem, 'note-box')); parent.append(card); continue; }
    const label = node('label', 'Trần (ký tự)'); const input = node('input'); input.type = 'number'; input.min = '1'; input.step = '1'; input.value = String(suggestedCeiling(request.estimate) ?? ''); label.append(input);
    card.append(label, confirmButton('Duyệt chi tiền', 'Xác nhận duyệt', 'Duyệt một lần chạy, chỉ cho đúng bản văn bản này, không quá trần đã nhập?', async () => {
      const max = Number(input.value);
      if (!Number.isInteger(max) || max < 1) throw new Error('Trần phải là số nguyên dương.');
      await postRunIntervention({ kind: 'spend-approval', eventId: crypto.randomUUID(), actionId: request.actionId, ceiling: { unit: request.unit, max }, binding: { path: request.binding.path, sha256: request.binding.sha256 } });
      reload();
    }, state), state);
    parent.append(card);
  }
  for (const request of checkpoint) {
    const card = node('div', undefined, 'intervention-card'); const state = node('p', '', 'muted'); state.setAttribute('role', 'status');
    card.append(node('h3', 'Chờ checkpoint · đưa bản render lên candidate'),
      node('p', 'Bản render và contact sheet đã có biên nhận. Checkpoint gắn với đúng hash này; render lại thì checkpoint hết hiệu lực. Không đụng tới master.', 'muted'),
      node('p', `${request.binding.path} · sha256 ${request.binding.sha256.slice(0, 12)}…`, 'source-path'),
      confirmButton('Ghi checkpoint', 'Xác nhận checkpoint', 'Cho phép AI ghi bản render này vào passport.candidate?', async () => {
        await postRunIntervention({ kind: 'checkpoint', eventId: crypto.randomUUID(), binding: { path: request.binding.path, sha256: request.binding.sha256 } }); reload();
      }, state), state);
    parent.append(card);
  }
}
async function loadRuns(section, stageDetails) {
  const ownerKey = productionKey, requestId = loadId;
  globalThis.clearTimeout?.(runsTimer);
  let data;
  try { data = await api('/__production-house/workspace-runs?' + new URLSearchParams({ id: ownerKey })); }
  catch (e) { section.replaceChildren(node('p', `Chưa đọc được trạng thái chạy: ${e.message}`, 'note-box')); return; }
  if (productionKey !== ownerKey || requestId !== loadId || section.isConnected === false) return;
  const projection = projectRuns(data);
  if (!projection.available) { section.replaceChildren(node('p', 'Trạng thái chạy không hợp lệ; chưa hiển thị gì để tránh báo sai.', 'note-box')); return; }
  const reload = () => loadRuns(section, stageDetails);
  // The poll rewrites only this body; the card head (title, hint) is built once by renderWorkflow.
  const idle = !projection.active.length && !projection.recent.length && !projection.needsPerson;
  // nothing ever ran: one visual empty state instead of a grey badge and an empty disclosure (owner 2026-10-15)
  section.replaceChildren(idle ? emptyState('Chưa có lần chạy nào', 'Khi AI chạy node ph.mjs run, tiến độ, việc cần bạn và biên nhận hiện ở đây.', 'runs')
    : badge(projection.active.length ? `${projection.active.length} lần đang chạy` : 'Không có lần nào đang chạy', projection.active.length ? 'active' : ''));
  if (projection.needsPerson) renderInterventions(section, projection, reload);
  for (const run of projection.active) {
    const row = node('div', undefined, 'run-row'); row.append(node('strong', run.actionId), badge(runStatusLabels.running, 'active'), node('p', run.progress || 'Chưa có dòng log.', 'source-path')); section.append(row);
  }
  if (projection.writerLock && !projection.writerLock.alive) section.append(node('p', `Khóa ghi của run ${projection.writerLock.runId ?? '?'} còn nhưng tiến trình đã mất. Gỡ bằng tay: node ph.mjs runs --production ${workspace?.production.ownerPath ?? '<video>'} --release-lock <runId>.`, 'note-box'));
  if (projection.staleSteps.length) section.append(node('p', `Biên nhận đã cũ vì nguồn đổi: ${projection.staleSteps.map(s => s.title).join(', ')}.`, 'muted'));
  const recent = node('details'); recent.append(node('summary', `${projection.recent.length} lần chạy gần nhất`));
  for (const run of projection.recent) {
    const row = node('div', undefined, 'run-row');
    row.append(node('strong', run.actionId), badge(runStatusLabels[run.status] ?? run.status, runTones[run.status]), node('p', `${run.startedAt ? new Date(run.startedAt).toLocaleString('vi-VN') : ''}${run.receiptStale ? ' · biên nhận đã cũ' : ''}`, 'muted'));
    if (run.logTail) { const log = node('details'); log.append(node('summary', 'Đuôi log'), node('pre', run.logTail, 'source-path')); row.append(log); }
    recent.append(row);
  }
  if (projection.recent.length) section.append(recent);
  const steps = node('details'); steps.append(node('summary', `Bảng hành động · ${projection.steps.length} bước`));
  for (const step of projection.steps) { const row = node('div', undefined, 'run-row'); row.append(node('strong', step.title), node('span', `${modeLabels[step.mode] ?? step.mode} · ${stepStateLabels[step.state] ?? step.state}`, 'status-label')); if (step.reason) row.append(node('p', step.reason, 'muted')); steps.append(row); }
  section.append(steps);
  for (const [stage, detail] of stageDetails) {
    detail.querySelector(':scope > .run-line')?.remove();
    const line = stageRunLine(projection.latestByStage.get(stage));
    if (line) detail.append(node('p', line, 'run-line'));
  }
  // Poll only while something real is running.
  if (projection.active.length) runsTimer = globalThis.setTimeout?.(reload, 2000);
}

// Tổng quan (owner 2026-10-15): what a person opening a video needs first - watch it, see where it is posted and with
// which caption, and what still waits. Audit, runs, stages and context stay in "Quy trình & kiểm tra".
let overviewLogos = null, overviewLogosRequested = false, overviewSource = '', overviewSourceFor = '';
const statusTones = { approved: 'done', ready: 'done', published: 'done', candidate: 'active', review: 'active', planning: '', draft: '' };
function overviewSources() {
  const list = [];
  for (const v of workspace.publishing?.variants ?? []) if (v.available) list.push({ id: `variant:${v.id}`, label: v.id, note: v.posted ? 'Bản đã đăng' : 'Bản dùng để đăng', file: v.file,
    src: '/__production-house/workspace-variant?' + new URLSearchParams({ id: productionKey, variant: v.id }) });
  const declared = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).filter(x => typeof x === 'string') : [];
  for (const [value, note] of [[workspace.constraints?.master, 'Master'], [workspace.constraints?.candidate, 'Bản ứng viên']]) {
    if (list.length) break;
    for (const path of declared(value)) { const item = workspace.items.find(i => i.path === path && i.mime?.startsWith('video/')); if (item) list.push({ id: item.id, label: path.split('/').pop(), note, file: path, src: assetUrl(item), item }); }
  }
  if (!list.length) { const item = workspace.items.find(i => i.kind === 'outputs' && i.mime?.startsWith('video/') && i.lifecycle !== 'rejected-history'); if (item) list.push({ id: item.id, label: item.path.split('/').pop(), note: 'Bản dựng', file: item.path, src: assetUrl(item), item }); }
  return list;
}
let overviewReopen = null; // the post whose detail reopens after a re-read (set by a move)
function overviewPost(post) {
  return { ...post, key: productionKey, channel: `${post.platform ?? '?'}:${post.account ?? '?'}`, title: workspace.production.title || workspace.production.slug,
    when: post.state === 'published' ? (post.postedAt ?? post.schedule) : post.schedule };
}
function renderOverview() {
  clear('overview-view');
  const root = $('overview-view');
  // Platform logos come from WAVE through the PH server; first paint keeps the text marks, then re-renders once with logos.
  if (!overviewLogos && !overviewLogosRequested && typeof fetch === 'function') {
    overviewLogosRequested = true;
    fetch(brandIconsEndpoint, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => { overviewLogos = new Set(data?.platforms ?? []); if (view === 'overview') renderOverview(); }).catch(() => {});
  }
  const kit = postKit({ document, logos: overviewLogos ?? new Set() });
  const posts = (workspace.publishing?.posts ?? []).filter(p => p.state !== 'rejected').map(overviewPost);
  const detail = createPostDetail({ document, logos: overviewLogos ?? new Set(), feedback: p => postNote({ ...p, productionId: workspace.production.ownerPath }),
    // After a move the page is read again; the same post's detail reopens so the result stays in front of the owner.
    movePost: null, onEdited: async () => { overviewReopen = detail.openKey; try { await restoreRoute(true); } finally { overviewReopen = null; } },
    onChange: () => { for (const n of root.querySelectorAll?.('[data-post]') ?? []) n.dataset.open = String(n.dataset.post === detail.openKey); },
    findTrigger: key => [...(root.querySelectorAll?.('[data-post]') ?? [])].find(n => n.dataset.post === key) });

  // Video: the posted variant first (publish/variants), then the declared master, the candidate, the newest output.
  const sources = overviewSources(), current = (overviewSourceFor === productionKey && sources.find(x => x.id === overviewSource)) || sources[0];
  const video = phCard('Video', current ? `${current.note} · ${current.file}` : 'Chưa có bản dựng để xem', 'overview-video'); video.card.id = 'overview-video';
  if (sources.length > 1) {
    const toggle = node('div', undefined, 'ph-segmented'); toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', 'Chọn bản video');
    for (const x of sources) { const b = button(x.label, () => { overviewSource = x.id; overviewSourceFor = productionKey; renderOverview(); }); b.setAttribute('aria-pressed', String(x === current)); toggle.append(b); }
    video.actions.append(toggle);
  }
  if (current) {
    const player = node('video', undefined, 'overview-player'); player.controls = true; player.preload = 'metadata'; player.playsInline = true; player.src = current.src;
    player.setAttribute('aria-label', `Video ${workspace.production.title || ''} · ${current.label}`);
    player.addEventListener('error', () => status('Không phát được video này (thiếu file hoặc trình duyệt không đọc được). Mở Bàn làm việc để xem các bản dựng.', true));
    video.body.append(player, button('Mở trong Bàn làm việc', () => route(current.item ? { view: 'work', category: current.item.kind, item: current.item.id } : { view: 'work', category: 'outputs' }), 'link-button overview-open-work'));
  } else video.body.append(node('p', 'Chưa có bản dựng nào. Video hiện ở đây khi có bản trong publish/variants, master hoặc output/.', 'ph-empty'));

  // Status: the video's own state, stacked badge above the title like the audit card.
  const c = workspace.constraints, engine = catalog.find(p => p.key === productionKey)?.engine;
  const statusCard = phCard(workspace.production.title || workspace.production.slug || 'Video', [workspace.recipe.title, formatText(c.format, '×'), engine].filter(Boolean).join(' · '), 'overview-status');
  // The badge is where the video is (posts first, then the declared status); the raw video.json word stays a fact below.
  const stage = STAGES[videoStatus?.stage];
  statusCard.actions.append(stage ? badge(stage.label, stage.tone) : badge(c.status ?? 'Chưa khai báo', statusTones[c.status] ?? ''));
  const facts = node('dl', undefined, 'ph-hovercard-facts');
  const declaredText = value => typeof value === 'string' ? value : value && typeof value === 'object' ? Object.entries(value).map(([k, v]) => `${k}: ${v}`).join(' · ') : null;
  for (const [k, v] of [['Khai báo trong video.json', c.status ?? 'Chưa khai báo'], ['Master', declaredText(c.master) ?? 'Chưa có'], ['Bản ứng viên', declaredText(c.candidate) ?? 'Chưa có'], ['Đường dẫn', workspace.production.ownerPath]]) facts.append(node('dt', k), node('dd', v));
  statusCard.body.append(facts);

  // Next: at most a few rows, each going to where the work is. PH only points; decisions stay with the owner.
  const next = phCard('Việc tiếp theo', '', 'overview-next'); next.card.id = 'overview-next';
  const steps = [];
  const review = posts.filter(needsReview).length, failed = posts.filter(p => p.state === 'failed').length;
  // Every to-do of the video's card, in its words and order (MF-STA-004/005): where to go for each one.
  const toPosts = () => jumpTo('overview-posts'), toVideo = () => jumpTo('overview-video'), toFeedback = () => route({ view: 'feedback' });
  const postHints = { 'plan-error': 'publish/publish-plan.json không đọc được', 'send-failed': 'Mở bài để xem lỗi', stuck: 'Mở bài để xem Buffer trả lời gì',
    'not-sent': 'Mở bài để xem giờ hẹn', 'queue-full': 'Gửi lại khi Buffer có chỗ trống', 'approve-posts': connectedStudio ? 'Xem caption bên dưới · duyệt bằng lệnh publish:approve' : 'Xem caption bên dưới' };
  const otherHints = { 'watch-render': ['Xem video ở trên, rồi ghi "Duyệt được" hoặc "Cần sửa"', toVideo], question: ['Trao đổi & cần xử lý', toFeedback],
    'no-plan': ['Video đã có master nhưng chưa có publish/publish-plan.json', toPosts] };
  const proposalCount = decisionInbox?.pendingProposals?.length ?? 0;
  if (videoStatus) {
    for (const id of videoStatus.todos) {
      // "AI đang hỏi" is the same fact as the proposals row below; keep it only when no proposal row will say it.
      if (id === 'question' && proposalCount) continue;
      const [hint, go] = postHints[id] ? [postHints[id], toPosts] : otherHints[id] ?? [];
      if (hint) steps.push([ACTIONS[id].tone, ACTIONS[id].line(videoStatus.counts[id] ?? 1), hint, go]);
    }
  } else {
    if (review) steps.push(['held', ACTIONS['approve-posts'].line(review), postHints['approve-posts'], () => jumpTo('overview-posts')]);
    if (failed) steps.push(['failed', ACTIONS['send-failed'].line(failed), postHints['send-failed'], () => jumpTo('overview-posts')]);
  }
  const requests = decisionInbox?.unresolvedDecisions?.length ?? 0, proposals = proposalCount, picks = workspace.candidateSets?.length ? openPickSets().length : 0;
  if (requests) steps.push(['held', `${requests} yêu cầu sửa chưa xử lý`, 'Trao đổi & cần xử lý', () => route({ view: 'feedback' })]);
  if (picks) steps.push(['active', `${picks} bộ ứng viên chờ chọn`, 'Trao đổi & cần xử lý', () => route({ view: 'feedback' })]);
  if (proposals) steps.push(['active', `${proposals} đề xuất AI chờ bạn xem`, 'Trao đổi & cần xử lý', () => route({ view: 'feedback' })]);
  if (auditState?.latest && auditState.status !== 'READY') steps.push([auditTones[auditState.status] ?? '', `Kiểm tra: ${auditStatus(auditState.status)}`, auditState.nextBest ? criterionTitle(auditState.nextBest) : 'Quy trình & kiểm tra', () => route({ view: 'workflow' })]);
  else if (!auditState?.latest) steps.push(['', 'Chưa chạy kiểm tra toàn production', 'Quy trình & kiểm tra', () => route({ view: 'workflow' })]);
  const list = node('ul', undefined, 'schedule-list overview-steps');
  for (const [tone, title, meta, go] of steps) {
    const li = node('li'), row = button('', go, 'ph-row'), text = node('span', undefined, 'ph-row-text'), head = node('span', undefined, 'overview-step');
    const dot = node('span', undefined, 'overview-dot'); dot.dataset.tone = tone; dot.setAttribute('aria-hidden', 'true');
    head.append(dot, node('span', title, 'ph-row-title')); text.append(head, node('span', meta, 'schedule-meta'));
    const chev = node('span', '', 'ph-row-chevron'); chev.setAttribute('aria-hidden', 'true');
    row.append(text, chev); li.append(row); list.append(li);
  }
  next.body.append(steps.length ? list : node('p', 'Không có việc nào đang chờ bạn.', 'ph-empty'));
  // Posts past their time that nobody asked Buffer about: not a to-do, one line with the "Kiểm lại" button (MF-STA-006).
  const recheck = recheckControl(videoStatus?.counts.unconfirmed ?? 0, { only: productionKey, after: () => restoreRoute(true) });
  if (recheck) next.body.append(recheck);
  const side = node('div', undefined, 'overview-side'); side.append(statusCard.card, next.card);
  // Feedback basket (MF-PUB-045): one note for the AI about this video, right under "Việc tiếp theo".
  if (feedbackBasket) {
    const row = catalogView?.videos?.find(v => v.key === productionKey) ?? { key: productionKey, title: workspace.production.title || workspace.production.slug, ownerPath: workspace.production.ownerPath };
    const note = phCard('Góp ý cho AI', 'Ghi điều cần sửa hoặc cần duyệt. Góp ý vào giỏ, sao chép một lần cho AI.', 'overview-note');
    note.body.append(feedbackBasket.noteControl(videoNoteSubject(row), { heading: false })); side.append(note.card);
  }
  side.append(renderSuggestions());
  const grid = node('div', undefined, 'overview-grid'); grid.append(video.card, side);

  // Posts and captions: one row per post; a click opens the shared read-only post detail (read and copy).
  const postsCard = phCard('Bài đăng và caption', 'Bấm một bài để đọc đủ và sao chép nội dung. Lập lịch mới trong Quản lý kênh.', 'overview-posts'); postsCard.card.id = 'overview-posts';
  const pub = workspace.publishing;
  if (posts.length) postsCard.heading.append(node('span', String(posts.length), 'ph-badge'));
  if (!pub) postsCard.body.append(node('p', 'Video này chưa có kế hoạch đăng bài.', 'ph-empty'));
  else if (pub.error) postsCard.body.append(node('p', `Không đọc được kế hoạch đăng bài (${pub.error}).`, 'note-box'));
  else if (!posts.length) postsCard.body.append(node('p', 'Kế hoạch đăng bài chưa có bài nào.', 'ph-empty'));
  else {
    const rows = node('ul', undefined, 'schedule-list');
    for (const p of posts) {
      const parts = channelParts(p.channel), li = node('li'), row = button('', () => detail.open(p), 'ph-row overview-post');
      row.dataset.post = postKey(p); row.setAttribute('aria-haspopup', 'dialog');
      const text = node('span', undefined, 'ph-row-text'), head = node('span', undefined, 'overview-post-head');
      head.append(kit.mark(parts.platform, parts.mark), node('span', [parts.name, parts.account].filter(Boolean).join(' · '), 'ph-row-title'));
      text.append(head, node('span', p.body || p.caption || 'Chưa có caption', 'overview-caption'), node('span', [p.variant, p.mode === 'manual' ? 'đăng tay' : null].filter(Boolean).join(' · '), 'schedule-meta'));
      const sideInfo = node('span', undefined, 'overview-post-side'); sideInfo.append(kit.statusBadge(p), node('span', p.when ? shortDate(p.when) : 'Chưa có giờ', 'schedule-meta'));
      const chev = node('span', '', 'ph-row-chevron'); chev.setAttribute('aria-hidden', 'true');
      row.setAttribute('aria-label', `${parts.name} ${parts.account} · ${publishStates[postStatusOf(p)] ?? p.state} · xem và sao chép caption`);
      row.append(text, sideInfo, chev); li.append(row); rows.append(li);
    }
    postsCard.body.append(rows);
  }
  root.append(grid, postsCard.card, detail.element);
  if (overviewReopen) { const back = overviewReopen; overviewReopen = null; [...(root.querySelectorAll?.('[data-post]') ?? [])].find(n => n.dataset.post === back)?.click?.(); }
}
function renderWorkflow() {
  clear('workflow-view');
  const layout = node('div', undefined, 'workflow'), overview = node('section');
  const stageCard = phCard('Trạng thái công đoạn', workspace.recipe.title, 'workflow-stages'), contextCard = phCard('Ngữ cảnh sản xuất', 'Hướng dẫn, ràng buộc và công cụ của video này.', 'workflow-context');
  const stages = stageCard.body, tools = contextCard.body;
  overview.id = 'workflow-overview'; stageCard.card.id = 'workflow-stages'; contextCard.card.id = 'workflow-context';
  renderAuditOverview(overview);
  const runs = phCard('Lần chạy', 'AI chạy từng bước bằng `node ph.mjs run`; mỗi lần chạy để lại một biên nhận. Ở đây bạn theo dõi và chỉ can thiệp khi cần.', 'runs-overview');
  runs.card.id = 'workflow-runs';
  const runsSection = runs.body; runsSection.append(node('p', 'Đang đọc trạng thái chạy…', 'muted'));
  overview.append(runs.card);
  renderPublishing(overview);
  const stageDetails = new Map();
  for (const stage of workspace.recipe.stages) {
    const data = auditState?.complete ? auditState.stageRows.find(r => r.stage === stage) : null;
    const detail = node('details', undefined, 'stage-row'); stageDetails.set(stage, detail);
    const heading = node('summary'); heading.append(node('strong', stage), badge(data?.coverage === 'not-applicable' ? 'Không áp dụng' : data?.coverage === 'evaluated' ? auditStatus(data.status) : 'Chưa xác minh', data?.coverage === 'evaluated' ? auditTones[data.status] : data?.coverage === 'not-applicable' ? '' : 'unknown'));
    detail.append(heading);
    if (data?.latest) detail.append(node('p', `Căn cứ: ${data.scope?.type === 'stage' ? 'audit riêng công đoạn' : 'audit toàn production'} · ${new Date(data.latest.createdAt).toLocaleString('vi-VN')}`, 'muted'));
    for (const c of data?.criteria ?? []) renderCriterion(c, detail);
    if (!data?.criteria?.length) detail.append(emptyState('Chưa có tiêu chí được kiểm tra', data?.coverage === 'not-applicable' ? 'Công đoạn này không áp dụng cho loại video này.' : 'Chạy node ph.mjs verify để có kết quả cho công đoạn này.', 'checks', true));
    stages.append(detail);
  }
  const compare = node('details'); compare.append(node('summary', 'Tham khảo quy trình khác'), node('p', 'Chỉ để tham khảo; không đổi loại video hay nhãn audit hiện hành.', 'muted'));
  const selector = choiceGroup('recipe-picker', 'Tham khảo quy trình', workspace.recipeOptions.map(r => [r.id, r.title]), workspace.recipe.id, 'choice-field--wrap');
  const stageList = node('div'); const showStages = () => {
    stageList.replaceChildren(); const recipe = workspace.recipeOptions.find(r => r.id === selector.value);
    recipe.stages.forEach((label, idx) => { const row = node('div', undefined, 'stage-row'); row.append(node('strong', `${idx + 1}. ${label}`), node('small', idx === recipe.stages.length - 1 ? 'QA đạt → review candidate → duyệt master riêng.' : 'Xem nguồn, tạo revision, kiểm tra và review trước khi chuyển tiếp.')); stageList.append(row); });
  }; selector.element.addEventListener('change', showStages); showStages(); compare.append(selector.element, stageList); stages.append(compare);
  // Video facts sit quietly above the overview, not above the tabs: they describe the production, they are not a task.
  const facts = node('div', undefined, 'workflow-facts'); facts.id = 'workflow-facts';
  const c0 = workspace.constraints;
  [workspace.recipe.title, c0.status, formatText(c0.format) ?? 'Định dạng chưa khai báo', feedbackSummary()].forEach(text => facts.append(node('span', text)));
  $('workflow-view').append(facts);
  const craft = node('details');
  craft.append(node('summary', 'Hướng dẫn Product walkthrough'), node('p', 'Dành cho chuỗi trải nghiệm sản phẩm. Tham khảo theo mục tiêu video; không đổi recipe, engine hay kết quả audit.', 'muted'));
  const craftBody = node('div');
  const loadCraft = button('Đọc hướng dẫn trong PH', async () => {
    loadCraft.disabled = true; craftBody.replaceChildren(node('p', 'Đang đọc tài liệu nguồn…', 'muted'));
    try {
      const response = await fetch('/production-house/guides/product-walkthrough.md', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      craftBody.replaceChildren(documentViewer({ title: 'Product walkthrough craft', path: 'docs/PRODUCT-WALKTHROUGH-CRAFT.md', text }));
      loadCraft.textContent = 'Cập nhật hướng dẫn';
    } catch { craftBody.replaceChildren(node('p', 'Chưa tải được hướng dẫn. Kiểm tra server PH và thử lại; nguồn: docs/PRODUCT-WALKTHROUGH-CRAFT.md.', 'muted')); }
    finally { loadCraft.disabled = false; }
  });
  craft.append(loadCraft, craftBody); tools.append(craft);
  const camera = node('details'); camera.id = 'directing-camera-resources';
  camera.append(node('summary', 'Tài nguyên đạo diễn & camera'), node('p', 'Chọn cách kể bằng giữ máy, chuyển động và điểm cắt. Tài liệu dùng chung cho các video.', 'muted'));
  const cameraBody = node('div');
  const loadCamera = button('Xem tài nguyên đã tuyển chọn', async () => {
    loadCamera.disabled = true; cameraBody.replaceChildren(node('p', 'Đang đọc tài nguyên…', 'muted'));
    try {
      const [guide, catalog] = await Promise.all([
        fetch('/production-house/guides/directing-camera.md', { cache: 'no-store' }),
        fetch('/production-house/guides/craft-resources.json', { cache: 'no-store' }),
      ]);
      if (!guide.ok || !catalog.ok) throw Error('Resource unavailable');
      const resources = renderCraftResources(await catalog.json());
      const instructions = node('details'); instructions.open = true; instructions.append(node('summary', 'Cách chọn camera, điểm cắt và kiểm tra demo'), documentViewer({ title: 'Đạo diễn & camera', path: 'docs/DIRECTING-CAMERA-RESOURCES.md', text: await guide.text() }));
      const sources = node('details'); sources.append(node('summary', 'Nguồn tham khảo đã tuyển chọn'), resources);
      cameraBody.replaceChildren(instructions, sources); loadCamera.textContent = 'Cập nhật tài nguyên';
    } catch { cameraBody.replaceChildren(node('p', 'Chưa tải được tài nguyên hợp lệ. Bạn có thể thử lại.', 'muted')); }
    finally { loadCamera.disabled = false; }
  });
  camera.append(loadCamera, cameraBody); tools.append(camera);
  const constraints = node('details'); constraints.append(node('summary', 'Ràng buộc của video hiện tại')); tools.append(constraints);
  const c = workspace.constraints;
  if (c.voiceWorkflow || c.voiceStatus !== 'not-declared') constraints.append(node('p', `Voice: ${c.voiceStatus}\n${typeof c.voiceWorkflow === 'string' ? c.voiceWorkflow : JSON.stringify(c.voiceWorkflow ?? {})}`, 'source-path'));
  for (const text of [c.generationPlan, c.referencePolicy]) if (text) constraints.append(node('p', text));
  tools.append(node('p', `Candidate: ${c.candidate ? 'Đã khai báo' : 'Chưa có'} · Master: ${c.master ? 'Đã khai báo' : 'Chưa có'}`, 'muted'));
  if (c.notes) { const notes = node('details'); notes.append(node('summary', 'Ghi chú và các quyết định từ passport'), node('p', c.notes)); constraints.append(notes); }
  if (c.holds?.length) { const holds = node('details'); holds.append(node('summary', `${c.holds.length} giới hạn và phê duyệt còn giữ lại`)); c.holds.forEach(text => holds.append(node('p', text))); constraints.append(holds); }
  if (c.productLocks || c._decisions) { const locks = node('details'); locks.append(node('summary', 'Quyết định và product locks từ nguồn'), node('pre', JSON.stringify({ productLocks: c.productLocks, decisions: c._decisions }, null, 2), 'source-path')); constraints.append(locks); }
  const toolList = node('details'); toolList.append(node('summary', 'Công cụ & module'), node('p', 'Các bước chạy bằng `node ph.mjs run` theo shared/video/action-registry.json; trạng thái ở mục Lần chạy. Không thay engine hiện có.', 'muted')); tools.append(toolList);
  const modes = { integrated: 'Đã nối vào PH', 'handoff-only': 'Xuất handoff', 'external-tooling': 'Tooling hiện có', 'fixture-only': 'Fixture / chưa production' };
  for (const tool of workspace.capabilities) { const row = node('div', undefined, 'capability'); row.append(node('h3', tool.title), node('span', modes[tool.mode], 'status-label'), node('p', tool.source, 'source-path')); toolList.append(row); }
  const problems = node('details'); problems.append(node('summary', `${workspace.findings.length} nguồn cần kiểm tra · ${workspace.production.findings.length} cảnh báo passport`));
  [...workspace.findings, ...workspace.production.findings].forEach(f => problems.append(node('p', `${f.code}: ${f.path ?? ''}`, 'source-path'))); tools.append(problems);
  overview.append(contextCard.card); layout.append(overview, stageCard.card); $('workflow-view').append(layout);
  loadRuns(runsSection, stageDetails);
}

const sidebarResize = initSidebarResize($('app-shell'));
// Tab widths change with web fonts and zoom; keep the sliding underline on its tab.
if (typeof ResizeObserver === 'function') { const tabsObserver = new ResizeObserver(() => placeTabIndicator()); document.querySelectorAll('#view-tabs [data-view]').forEach(b => tabsObserver.observe(b)); }
let studioNavSaved = null; try { studioNavSaved = draftStorage.getItem(studioNavKey); } catch { /* No saved choice: auto. */ }
if (studioNavSaved === 'open' || studioNavSaved === 'closed') setStudioNav(studioNavSaved === 'open', false);
// On a phone the menu sits above the page; folded, it leaves the first screen to the question.
else if (globalThis.matchMedia?.('(max-width: 800px)').matches) setStudioNav(false, false);
else { $('app-shell').dataset.studioNav = 'auto'; syncStudioNav(); }
// "auto" follows the layout, so keep the toggle's state and the tooltips in step when the layout changes.
if (typeof MutationObserver === 'function') new MutationObserver(syncStudioNav).observe($('app-shell'), { attributes: true, attributeFilter: ['data-layout'] });
$('studio-nav-toggle').addEventListener('click', () => setStudioNav(!studioNavIsOpen()));
const techniqueLibrary = createTechniqueLibrary({ root: $('technique-library-view'), sidebar: $('technique-sidebar'), headerControls: $('library-header-controls'), renderDocument: documentViewer, renderResources: renderCraftResources, returnTitle: key => { const p = catalog.find(p => p.key === key); return p?.title || p?.slug || ''; }, document, window, onNavigate: hash => { location.hash = hash; } });
const styleLibrary = createStyleLibrary({ root: $('style-library-view'), sidebar: $('style-sidebar'), headerControls: $('library-header-controls'), document, onNavigate: hash => { location.hash = hash; } });
const referenceLibrary = createReferenceLibrary({ root: $('reference-library-view'), sidebar: $('reference-sidebar'), headerControls: $('library-header-controls'), document, onNavigate: hash => { location.hash = hash; } });
const knowledgeLibrary = createKnowledgeLibrary({ root: $('knowledge-library-view'), sidebar: $('knowledge-sidebar'), headerControls: $('library-header-controls'), document, videos: () => catalog.map(p => ({ key: p.key, title: p.title || p.slug || p.ownerPath, group: catalogValue(p, 'project') === '__undeclared__' ? 'Chưa khai báo' : catalogValue(p, 'project') })), saveLink: async url => { const session = await api('/__production-house/workspace-session'); return api('/__production-house/reference-link', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ph-review-token': session.token }, body: JSON.stringify({ url }) }); }, onNavigate: hash => { location.hash = hash; } });
const soundLibrary = createSoundLibrary({ root: $('sound-library-view'), sidebar: $('sound-sidebar'), headerControls: $('library-header-controls'), document, studio: connectedStudio });
const styleRegistryLibrary = createStyleRegistryLibrary({ root: $('style-registry-view'), headerControls: $('library-header-controls'), document });
const showcaseLibrary = createShowcaseLibrary({ root: $('showcase-library-view'), sidebar: $('showcase-sidebar'), headerControls: $('library-header-controls'), document, onNavigate: hash => { location.hash = hash; } });
// rail: one button per library group (opens its first tab); owner 2026-11-10 dropped the rail search box
for (const g of LIBRARY_GROUPS) $('library-group-' + g.id).addEventListener('click', () => {
  const route = new URLSearchParams(g.route);
  // Kỹ thuật opened from a video keeps the way back to it (libraryEntryRoute validates the return)
  if (g.id === 'craft') { const back = new URLSearchParams(libraryEntryRoute(location.hash, workspace ? {production:productionKey,view,category,item:itemId} : null).slice(1)).get('return'); if (back) route.set('return', back); }
  location.hash = routeHash(route).slice(1);
});
const scheduleCalendar = createScheduleCalendar({ root: $('schedule-view'), sidebar: $('schedule-sidebar'), headerControls: $('library-header-controls'), document, onNavigate: hash => { location.hash = hash; },  feedback: p => postNote(p), recheck: (count, after) => recheckControl(count, { after }) });
$('channels-open').addEventListener('click', () => openChannels(api, () => restoreRoute(true)));
// Feedback basket (MF-PUB-045, owner 2026-11-11): notes on posts and videos, copied as one prompt for an AI. One basket
// for the whole app, saved in the server's queue (MF-PUB-051) or, without one, kept in this browser. Lazy for the same reason as the editor: an older server answers 404 and PH
// then simply has no basket.
function postNote(p) { return feedbackBasket ? feedbackBasket.noteControl(feedbackLogic.postSubject(p)) : null; }
function videoNoteSubject(v) { return feedbackLogic.videoSubject(v, catalogView?.stages?.[v.stage]?.label ?? ''); }
Promise.all([import('./feedback-basket.mjs'), import('./feedback-basket-ui.mjs')]).then(([logic, ui]) => {
  let store = null; try { store = draftStorage; } catch { /* private window: the basket lasts this visit */ }
  // MF-PUB-051: notes are saved in the server's queue file (the AI reads it and answers there). An older server has no
  // such route: the first read fails and the basket stays in this browser.
  const queue = {
    load: () => api('/__production-house/feedback-queue'),
    send: async body => {
      const session = await api('/__production-house/workspace-session');
      return api('/__production-house/feedback-queue', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ph-review-token': session.token }, body: JSON.stringify(body) });
    },
  };
  feedbackLogic = logic; feedbackBasket = ui.createFeedbackBasket({ document, storage: store, queue, studio: connectedStudio });
  document.body.append(feedbackBasket.bar);
  if (catalogView) renderCatalog(); // before the catalog answers, its own load draws the cards
  if (workspace && view === 'overview') renderOverview();
}, () => {});
$('schedule-open').addEventListener('click', () => { location.hash = 'library=schedule'; });
$('catalog-back').addEventListener('click', () => { location.hash = 'catalog'; });
$('explore-open').addEventListener('click', () => { location.hash = 'library=explore'; });
$('stock-open').addEventListener('click', () => { location.hash = 'library=knowledge'; });
$('refresh').addEventListener('click', async () => { try { if (!LIBRARY_ROUTES.includes(new URLSearchParams(location.hash.slice(1)).get('library'))) await loadCatalog(true); await restoreRoute(true); } catch (e) { status(e.message, true); } });
$('production-search').addEventListener('input', renderCatalog);
$('catalog-reset').addEventListener('click', resetCatalogFilters);
for (const b of $('catalog-mode').querySelectorAll('button')) b.addEventListener('click', () => setCatalogMode(b.dataset.mode));
$('item-search').addEventListener('input', renderItems);
$('rail-filters-toggle').addEventListener('click', () => setRailFilters($('app-shell').dataset.railFilters !== 'open'));
$('mobile-items-toggle').addEventListener('click', () => { const open = $('app-shell').dataset.mobileList !== 'open'; $('app-shell').dataset.mobileList = open ? 'open' : 'closed'; $('mobile-items-toggle').setAttribute('aria-expanded', String(open)); });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => route({ view: b.dataset.view })));
// Review shortcuts (from the legacy boards' fast loop). Typing in a field is never hijacked, except the save chord.
document.addEventListener('keydown', event => {
  if (view !== 'work' || !workspace || selectMode || $('packet-dialog').open || $('zoom-dialog').open) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName ?? '') || event.target?.isContentEditable;
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    const target = $(event.shiftKey ? 'save-next' : 'save-feedback');
    if (target && !target.disabled) { event.preventDefault(); target.click(); }
    return;
  }
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 'j' || key === 'k') {
    const siblings = collectionItems(category), position = siblings.findIndex(i => i.id === itemId);
    const target = siblings[position + (key === 'j' ? 1 : -1)];
    if (target) { event.preventDefault(); openItem(target); }
  } else if (/^[1-4]$/.test(key)) {
    const input = document.querySelectorAll('#decision input[type="radio"]')[Number(key) - 1];
    if (input) { event.preventDefault(); input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); input.focus(); }
  }
});
document.querySelector('.skip-link')?.addEventListener('click', event => { event.preventDefault(); $('main').focus(); });
// Hover tooltip for cut-off text (owner 2026-11-10): one floating WAVE-style chip replaces the browser's slow native
// title. A title that only repeats the element's own text shows when that text is actually cut; any other title always.
const tipAnchor = node('div', undefined, 'ds-tooltip-anchor');
const floatTip = node('div', undefined, 'ds-tooltip ph-float-tip');
floatTip.setAttribute('role', 'tooltip');
floatTip.setAttribute('popover', 'manual');
floatTip.dataset.layer = 'top';
floatTip.hidden = true;
tipAnchor.append(floatTip);
document.body.append(tipAnchor);
let floatTipFor = null;
function hideFloatTip() {
  if (floatTipFor) floatTip.hidePopover?.();
  floatTip.hidden = true;
  floatTipFor = null;
}
function offerTip(event) {
  const target = event.target instanceof Element ? event.target.closest('[data-tip], [title], [data-full]') : null;
  if (target === floatTipFor) return;
  hideFloatTip(); if (!target) return;
  // The native title is moved aside once so the browser's own tooltip never doubles ours.
  if (target.hasAttribute('title')) { target.dataset.full = target.getAttribute('title'); target.removeAttribute('title'); if (!target.textContent.trim() && !target.hasAttribute('aria-label')) target.setAttribute('aria-label', target.dataset.full); }
  const text = (target.dataset.tip || target.dataset.full)?.trim(); if (!text) return;
  const cut = target.scrollWidth > target.clientWidth + 1 || target.scrollHeight > target.clientHeight + 1;
  if (!target.dataset.tip && text === target.textContent.trim() && !cut) return;
  floatTipFor = target; floatTip.textContent = text; floatTip.hidden = false;
  floatTip.showPopover?.();
  const box = target.getBoundingClientRect(), tip = floatTip.getBoundingClientRect(), gap = 6;
  const left = Math.min(Math.max(8, box.left + box.width / 2 - tip.width / 2), window.innerWidth - tip.width - 8);
  const top = box.top - tip.height - gap >= 8 ? box.top - tip.height - gap : box.bottom + gap;
  floatTip.style.setProperty('--ds-tooltip-x', Math.round(left) + 'px');
  floatTip.style.setProperty('--ds-tooltip-y', Math.round(top) + 'px');
}
document.addEventListener('mouseover', offerTip);
document.addEventListener('focusin', offerTip);
document.addEventListener('mouseout', event => { if (floatTipFor && !floatTipFor.contains(event.relatedTarget)) hideFloatTip(); });
for (const type of ['scroll', 'keydown', 'mousedown', 'blur', 'resize']) window.addEventListener(type, hideFloatTip, true);
window.addEventListener('hashchange', () => restoreRoute().catch(e => status(e.message, true)));
// Another session or agent may change the production while this window is in the background. On focus, compare
// revisions and say so; never reload by itself, because that would drop an unsent review draft.
let lastFocusCheck = 0;
window.addEventListener('focus', async () => {
  if (!workspace || !productionKey || Date.now() - lastFocusCheck < 20_000) return;
  lastFocusCheck = Date.now();
  const ownerKey = productionKey, loaded = workspace.inputHash;
  try {
    const fresh = await api('/__production-house/workspace?' + new URLSearchParams({ id: ownerKey }));
    if (productionKey === ownerKey && workspace?.inputHash === loaded && fresh.workspace.inputHash !== loaded) status('Nguồn của video đã thay đổi từ nơi khác. Bấm “Cập nhật nguồn” để đọc bản mới; bản nháp chưa gửi được giữ.', true);
  } catch { /* A failed background check changes nothing on screen. */ }
});
$('close-packet').addEventListener('click', () => $('packet-dialog').close());
$('close-zoom').addEventListener('click', () => $('zoom-dialog').close());
$('select-toggle').addEventListener('click', () => { selectMode = !selectMode; selectedIds = new Set(); batchState = null; renderItems(); renderViewer(); });
$('copy-packet').addEventListener('click', async () => { try { await navigator.clipboard.writeText(JSON.stringify(packet, null, 2)); $('copy-packet').textContent = 'Đã sao chép'; } catch { $('copy-packet').textContent = 'Chọn JSON để sao chép'; } });
$('download-packet').addEventListener('click', () => { const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' })); const a = node('a'); a.href = url; a.download = 'ph-context.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
// PH-UI-001. A library reads no video, so it opens at once and is not redrawn when the video list arrives.
const waitsForCatalog = () => {
  const params = new URLSearchParams(location.hash.slice(1) || 'library=explore');
  return !LIBRARY_ROUTES.includes(params.get('library')) || params.has('return');
};
if (waitsForCatalog()) {
  $('catalog-view').hidden = false;
  renderHeader(location.hash === '#library=schedule' ? 'Lịch đăng' : location.hash === '#library=analytics' ? 'Hiệu quả nội dung' : location.hash.includes('production=') ? 'Đang mở video' : 'Tất cả video');
} else restoreRoute().catch(e => status(e.message, true));
loadCatalog().catch(e => status(e.message, true)).finally(() => { catalogLoading = false; if (waitsForCatalog()) restoreRoute().catch(e => status(e.message, true)); });

$('analytics-open').addEventListener('click', () => { location.hash = 'library=analytics'; });
