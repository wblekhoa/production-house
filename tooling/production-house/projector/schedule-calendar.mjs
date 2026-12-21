// Studio posting calendar: every post of every video on a week or month grid, plus what needs attention (missed, failed,
// double posts, weekend / after-hours slots) and finished videos with nothing posted. Read-only: data comes from each
// video's publish/publish-plan.json (owner: tooling/publish); approving and rescheduling stay in the publish flow.
import { closePickers, createPicker, metricRow, skeleton } from './ui-states.mjs';
import { POST_STATUS, APPROVAL, STAGES, POST_ICON, postTone } from './status.mjs';

export const scheduleEndpoint = '/__production-house/schedule';
export const brandIconsEndpoint = '/production-house/brand-icons.json';
export const uiIconsEndpoint = '/production-house/ui-icons.json';
export const platformNames = { tiktok: 'TikTok', threads: 'Threads', facebook: 'Facebook', instagram: 'Instagram', 'youtube-shorts': 'YouTube', linkedin: 'LinkedIn', x: 'X' };
// Post labels and tones come from status.mjs (MF-STA-001): one name per state on every page.
export const publishStates = { ...Object.fromEntries(Object.entries(POST_STATUS).map(([id, s]) => [id, s.label])), 'no-plan': 'Chưa có kế hoạch đăng' };
/** What a post badge says and its dot colour: the derived status when the server sent one, else the stored state. */
export const postStatusOf = post => (typeof post === 'string' ? post : post?.status ?? post?.state ?? '');
export const statusTone = status => (status === 'no-plan' ? 'held' : postTone(status));
// A late or refused post is filed under its cause, so those headings are the post status labels themselves.
// Its icon is the icon of that cause on a video card (status.mjs), so one cause has one icon on every page.
const WARNING_ICON = { ...POST_ICON, 'off-day': 'same-day', 'off-slot': 'off-hours', spacing: 'off-hours', 'same-slot': 'off-hours' };
const warningKinds = { ...publishStates, overdue: 'Quá giờ hẹn', duplicate: 'Trùng video trên một kênh', 'same-day': 'Quá số bài một ngày của kênh', 'off-hours': 'Sai khung giờ', 'off-day': 'Sai ngày đăng', 'off-slot': 'Sai giờ đăng của kênh', spacing: 'Các bài quá gần nhau', 'same-slot': 'Trùng giờ đăng', 'too-many': 'Quá giới hạn tuần của kênh' };
const dayNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

// Calendar-day arithmetic on YYYY-MM-DD strings (UTC math, so the browser's own time zone never shifts a day).
const toUtc = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10);
export function addDays(day, n) { return fromUtc(toUtc(day) + n * 86400000); }
export function mondayOf(day) { const weekday = (new Date(toUtc(day)).getUTCDay() + 6) % 7; return addDays(day, -weekday); }
export function weekDays(monday) { return Array.from({ length: 7 }, (_, i) => addDays(monday, i)); }
/** Every day shown for a month (YYYY-MM): Monday of the week holding the 1st through Sunday of the last week. */
export function monthDays(month) {
  const first = `${month}-01`, [y, m] = month.split('-').map(Number);
  const last = fromUtc(Date.UTC(y, m, 0));
  const days = []; for (let d = mondayOf(first); d <= addDays(mondayOf(last), 6); d = addDays(d, 1)) days.push(d);
  return days;
}
export function addMonths(month, n) { const [y, m] = month.split('-').map(Number); return fromUtc(Date.UTC(y, m - 1 + n, 1)).slice(0, 7); }
// A platform mark in the brand colour: the real logo from WAVE's icon library (Hugeicons Brand Logo, served by the PH
// server, see server/brand-icons.mjs) when it has one, else a short glyph (Threads and X are not in the library yet).
export const platformMarks = { tiktok: '♪', threads: '@', instagram: 'IG', 'youtube-shorts': '▶', facebook: 'f', linkedin: 'in', x: 'X' };
export function channelParts(channel) {
  const [platform = '', account = ''] = String(channel).split(':');
  return { platform, name: platformNames[platform] ?? platform, account: account && account !== '?' ? account : '', mark: platformMarks[platform] ?? platform.slice(0, 1).toUpperCase() };
}
/** A post that still waits for the owner's approval (the review nudge). Approval is the owner's alone; PH only points at it. */
export function needsReview(post) { return post?.state === 'draft' && post.approval !== 'approved' && post.approval !== 'rejected'; }
const approvalNames = Object.fromEntries(Object.entries(APPROVAL).map(([id, a]) => [id, a.label]));
/** Colour of an approval value (owner 2026-10-15: status values carry their colour): the .ph-status lifecycle tones -
 *  approved green, waiting for the owner amber (needs attention), rejected red; anything else stays neutral. A post
 *  already published has nothing left to approve, so a leftover "pending" there stays neutral instead of amber. */
export function approvalTone(approval, state = '') {
  if (approval === 'pending' && state === 'published') return '';
  return APPROVAL[approval]?.tone ?? '';
}
// Where on the platform a post lands (route postSurface). One account can post to several places, e.g. the personal
// Facebook page and the UI/UX group, so the calendar names the place (owner 2026-10-15 mistook a Reel for the group post).
export const surfaceNames = { reel: ['Reel', 'Reel trang cá nhân'], 'personal-feed': ['Trang cá nhân', 'Bảng tin trang cá nhân'], 'uxui-group': ['Nhóm', 'Nhóm UI/UX'] };
export const surfaceLabel = (p, long = false) => { const s = surfaceNames[p?.surface]; return s ? s[long ? 1 : 0] : (p?.surface ?? ''); };
/** Category colour key of a place (owner 2026-10-15: "Nơi đăng" has its own category colour); an unknown place is "other". */
export const surfaceTone = p => (surfaceNames[p?.surface] ? p.surface : 'other');
/** A stable tint (0-4) per account name, so each account keeps one colour without a hand-kept list. */
export function accountTone(account) { let h = 0; for (const ch of String(account)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 5; }
export function channelLabel(channel) {
  const [platform, account] = String(channel).split(':');
  return [platformNames[platform] ?? platform, account && account !== '?' ? account : null].filter(Boolean).join(' · ');
}
const shortDay = day => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
/** What the post detail copies: the publish tool's own post text (body + hashtags), the body alone, the hashtags alone and
 *  a platform title (YouTube) when there is one. PH never rebuilds the text; the server uses tooling/publish postContent. */
export function postCopyTargets(p) { return { content: p?.content ?? '', body: p?.body ?? '', hashtags: p?.hashtags ?? '', title: p?.postTitle ?? '' }; }
export const postKey = p => `${p.key}|${p.routeId}`;

/** Small DOM kit shared by the calendar and the post detail: platform mark, status badge with dot, account tag, UI icon. */
export function postKit({ document, logos = new Set() }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const mark = (platform, glyph = channelParts(`${platform}:`).mark) => {
    const m = el('span', logos.has(platform) ? '' : glyph, logos.has(platform) ? 'ph-mark has-logo' : 'ph-mark');
    m.dataset.platform = platform; m.setAttribute('aria-hidden', 'true'); return m;
  };
  // Status badge with a dot (Cloudflare "● Ready"): neutral = not started, blue = waiting, green = done, red = failed.
  // `post` is a post (its derived status wins) or a bare state name. data-state keeps the stored state for row styles;
  // the dot colour is the status tone.
  const statusBadge = post => {
    const status = postStatusOf(post), state = typeof post === 'string' ? post : post?.state ?? status;
    const b = el('span', publishStates[status] ?? status, 'ph-status'); b.dataset.state = state;
    const tone = statusTone(status); if (tone) b.dataset.tone = tone;
    if (status === 'draft') b.dataset.nudge = 'review';
    return b;
  };
  const accountTag = (account, cls) => { const t = el('span', account, cls); t.dataset.tone = String(accountTone(account)); return t; };
  // Fact values that are a status or a category carry their colour: publish state and approval as dot badges, the place
  // as a category tag (owner 2026-10-15). Plain facts stay text.
  const stateBadge = post => { const b = statusBadge(post); delete b.dataset.nudge; return b; };
  const approvalBadge = (approval, state) => { const b = el('span', approvalNames[approval] ?? approval, 'ph-status'); const tone = approvalTone(approval, state); if (tone) b.dataset.tone = tone; return b; };
  const surfaceTag = (p, long = false) => { const label = surfaceLabel(p, long); if (!label) return null; const t = el('span', label, 'ph-surface'); t.dataset.surface = surfaceTone(p); return t; };
  // Manual posts the owner must publish by hand stand out until they are published (owner 2026-11-03).
  const manualTag = p => { if (p.mode !== 'manual' || p.state === 'published') return null; const t = el('span', 'Đăng tay', 'ph-manual'); t.title = 'Bài này bạn tự đăng, không có lịch tự động'; return t; };
  const factList = () => {
    const facts = el('dl', undefined, 'ph-hovercard-facts');
    const fact = (k, v) => { if (!v) return; const dd = el('dd'); if (typeof v === 'string') dd.textContent = v; else dd.append(v); facts.append(el('dt', k), dd); };
    return { facts, fact };
  };
  const uiIcon = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
  return { el, button, mark, statusBadge, stateBadge, approvalBadge, surfaceTag, manualTag, factList, accountTag, uiIcon };
}

/**
 * Post detail (owner 2026-10-15): a read-only side panel to read one post in full and copy it, shared by Lịch đăng and a
 * video's Tổng quan. A post needs: key, routeId, channel ("platform:account"), title (video), state, when, approval,
 * variant, mode, metrics, error, url and the copy fields from readPublishing (content, body, hashtags, postTitle).
 * Approving and rescheduling stay in the publish flow (publish:*).
 */
export function createPostDetail({ document, clipboard = globalThis.navigator?.clipboard, fetcher = globalThis.fetch, timeZone = 'Asia/Ho_Chi_Minh', logos = new Set(), localFileLinks = false, onOpenVideo = null, onChange = () => {}, findTrigger = () => null, editPost = null, movePost = null, onEdited = () => {}, feedback: noteFor = null }) {
  const { el, button, mark, statusBadge, approvalBadge, surfaceTag, manualTag, factList, accountTag, uiIcon } = postKit({ document, logos });
  const action = (label, iconKey, handler, variant = 'secondary') => {
    const b = button(undefined, handler, 'schedule-detail-action');
    b.dataset.variant = variant;
    b.append(uiIcon(iconKey), el('span', label));
    return b;
  };
  const longWhen = iso => new Date(iso).toLocaleString('vi-VN', { timeZone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const element = el('aside', undefined, 'ph-drawer schedule-detail');
  element.setAttribute('role', 'dialog'); element.setAttribute('aria-labelledby', 'schedule-detail-title'); element.hidden = true;
  element.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  let openKey = null;
  function close() {
    if (element.hidden) return;
    const back = openKey; element.hidden = true; openKey = null; onChange(null);
    findTrigger(back)?.focus();
  }
  function fill(p, warnings) {
    const c = channelParts(p.channel), copy = postCopyTargets(p);
    const head = el('header', undefined, 'ph-card-head'), text = el('div'), channelLine = el('div', undefined, 'schedule-detail-channel');
    channelLine.append(mark(c.platform, c.mark), el('span', c.name, 'schedule-post-platform'));
    if (c.account) channelLine.append(accountTag(c.account, 'ph-account'));
    const title = el('h2', p.title || 'Bài đăng'); title.id = 'schedule-detail-title';
    const editor = editPost?.(p, { onSaved: onEdited }) ?? null;
    // "Dời lịch" (MF-PUB-052): null unless this post waits in Buffer with time to spare, or was just moved.
    const mover = movePost?.(p, { onMoved: onEdited }) ?? null;
    text.append(channelLine, title, el('p', mover ? 'Dời giờ đăng ngay trong khung này. Nội dung đã duyệt và gửi sang Buffer thì không sửa ở đây.' : editor ? 'Sửa caption, giờ đăng và duyệt ngay trong khung này.' : 'Chỉ đọc. Mở Quản lý kênh để lập lịch hoặc chỉnh sửa bản nháp.', 'ph-card-hint'));
    const closeButton = button('', close, 'button schedule-detail-close'); closeButton.setAttribute('aria-label', 'Đóng chi tiết bài đăng'); closeButton.append(uiIcon('close'));
    const actions = el('div', undefined, 'ph-card-actions'); actions.append(closeButton); head.append(text, actions);
    const body = el('div', undefined, 'ph-card-body');
    const { facts, fact } = factList();
    fact('Nơi đăng', surfaceTag(p, true));
    fact(p.state === 'published' ? 'Đã đăng' : 'Giờ đăng', p.when ? `${longWhen(p.when)} (giờ VN)` : 'Chưa có giờ');
    fact('Duyệt', p.approval && approvalBadge(p.approval, p.state));
    fact('Bản', [p.variant, p.mode === 'history' ? 'lịch sử' : p.mode === 'manual' ? 'đăng tay' : 'tự động'].filter(Boolean).join(' · '));
    if (p.metrics) fact('Số liệu', metricRow(document, { views: p.metrics.views ?? 0, likes: p.metrics.likes ?? 0, comments: p.metrics.comments ?? 0 }));
    const status = el('div', undefined, 'schedule-detail-status'); status.append(statusBadge(p));
    const poster = el('img', undefined, 'schedule-detail-poster'); poster.alt = `Ảnh video: ${p.title ?? ''}`; poster.decoding = 'async';
    if (!p.social) poster.src = '/__production-house/schedule-thumb?' + new URLSearchParams({ id: p.key, route: p.routeId });
    poster.addEventListener('error', () => poster.remove());
    if (!p.social) body.append(poster);
    body.append(status, facts);
    if (needsReview(p)) body.append(el('p', 'Cần bạn duyệt caption và giờ đăng trước khi bài được gửi.', 'ph-hovercard-nudge'));
    for (const m of warnings) body.append(el('p', m, 'ph-hovercard-warning'));
    if (p.error) body.append(el('p', p.error, 'ph-hovercard-warning'));
    if (mover) body.append(mover);
    // Feedback basket (MF-PUB-045): a note for the AI about this post, right under its facts.
    const note = !p.social && noteFor?.(p); if (note) { const block = el('section', undefined, 'schedule-detail-block'); block.append(note); body.append(block); }
    const feedback = el('p', '', 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    const area = el('textarea'); area.readOnly = true; area.rows = 10; area.value = copy.content; area.setAttribute('aria-label', 'Nội dung bài đăng');
    const copyTo = (value, what, select = area) => async () => {
      try { await clipboard.writeText(value); feedback.textContent = `Đã sao chép ${what}.`; }
      catch { feedback.textContent = 'Không truy cập được clipboard. Nội dung đã được chọn sẵn, nhấn ⌘C để sao chép.'; select.focus(); select.select?.(); }
    };
    if (copy.title) {
      const block = el('section', undefined, 'schedule-detail-block'), blockHead = el('div', undefined, 'schedule-detail-block-head');
      const field = el('input'); field.readOnly = true; field.value = copy.title; field.setAttribute('aria-label', 'Tiêu đề bài đăng');
      blockHead.append(el('h3', 'Tiêu đề'), action('Sao chép tiêu đề', 'copy', copyTo(copy.title, 'tiêu đề', field)));
      block.append(blockHead, field); body.append(block);
    }
    // Owner 2026-10-22: full paths of the files to post by hand (video, captions, thumbnail, package), each copyable;
    // paste into Finder with ⌘⇧G or into the upload dialog.
    if (p.files?.length) {
      const block = el('section', undefined, 'schedule-detail-block');
      const blockHead = el('div', undefined, 'schedule-detail-block-head'); blockHead.append(el('h3', 'Tệp dùng để đăng'));
      block.append(blockHead);
      let handoffHref;
      if (localFileLinks) {
        // MF-PUB-041: navigation selects the post. Native actions require a click in local PH.
        const params = new URLSearchParams({ library: 'schedule', view: 'week', post: postKey(p) });
        if (p.day) params.set('date', p.day);
        handoffHref = `http://127.0.0.1:4197/production-house#${params}`;
      }
      const session = localFileLinks ? Promise.resolve(null) : Promise.resolve().then(async () => {
        const res = await fetcher('/__production-house/workspace-session', { cache: 'no-store' });
        return res.ok ? await res.json() : null;
      }).catch(() => null);
      for (const f of p.files) {
        const filename = f.path.split('/').pop(), name = el('code', filename);
        const row = el('div', undefined, 'schedule-detail-file'), label = el('span', f.label, 'schedule-meta');
        let openControl;
        // Clipboard blocked: show the full path in place and select it, so ⌘C copies the path, not just the name.
        const selectPath = { focus() {}, select() {
          if (!handoffHref) { name.hidden = false; openControl.hidden = true; }
          name.textContent = f.path; name.style.whiteSpace = 'normal';
          const range = document.createRange(); range.selectNodeContents(name);
          const selection = document.getSelection?.(); selection?.removeAllRanges(); selection?.addRange(range);
        } };
        const copyButton = button('', copyTo(f.path, `đường dẫn ${f.label.toLowerCase()}`, selectPath), 'button schedule-detail-file-copy');
        copyButton.setAttribute('aria-label', `Sao chép đường dẫn ${f.label.toLowerCase()}`); copyButton.title = 'Sao chép đường dẫn'; copyButton.append(uiIcon('copy'));
        if (handoffHref) {
          openControl = el('a', undefined, 'schedule-detail-file-handoff');
          openControl.href = handoffHref;
          openControl.target = '_blank';
          openControl.rel = 'noopener noreferrer';
          openControl.title = `${filename}\nCần PH đang chạy trên máy này.`;
          openControl.setAttribute('aria-label', `Mở ${filename} trong PH (thẻ mới)`);
          openControl.append(name, uiIcon('external'));
          row.append(label, openControl, copyButton);
          block.append(row);
          continue;
        }
        name.title = f.path;
        const nameCell = el('div', undefined, 'schedule-detail-file-name');
        const actions = el('div', undefined, 'schedule-detail-file-actions');
        let busy = false;
        const act = action => async () => {
          if (busy) return;
          busy = true; openButton.disabled = revealButton.disabled = true;
          feedback.textContent = action === 'reveal' ? 'Đang tìm tệp trong Finder…' : 'Đang mở tệp…';
          try {
            const auth = await session;
            if (!auth?.localFileActions || !auth.token) throw Error('Không kết nối được thao tác trên máy. Hãy tải lại PH.');
            const res = await fetcher('/__production-house/workspace-file-action', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PH-Review-Token': auth.token },
              body: JSON.stringify({ productionKey: p.key, routeId: p.routeId, fileId: f.id, action }) });
            if (!res.ok) {
              const result = await res.json().catch(() => ({}));
              throw Error(result.code === 'posting_file_unavailable' ? 'Tệp không còn ở vị trí này. Hãy tải lại PH.'
                : res.status === 403 ? 'Phiên local đã thay đổi. Hãy tải lại PH.' : 'Chưa mở được tệp. Bạn có thể sao chép đường dẫn để mở thủ công.');
            }
            feedback.textContent = action === 'reveal' ? 'Đã gửi yêu cầu hiện tệp trong Finder.' : 'Đã gửi yêu cầu mở bằng ứng dụng mặc định.';
          } catch (error) { feedback.textContent = error.message || 'Chưa mở được tệp. Hãy thử lại.'; }
          finally { busy = false; openButton.disabled = revealButton.disabled = false; }
        };
        const openButton = button(filename, act('open'), 'schedule-detail-file-open');
        openControl = openButton;
        openButton.hidden = true; openButton.title = `Mở bằng ứng dụng mặc định\n${f.path}`; openButton.setAttribute('aria-label', `Mở ${filename}`);
        const revealButton = button('', act('reveal'), 'button schedule-detail-file-copy');
        revealButton.hidden = true; revealButton.title = 'Hiện trong Finder'; revealButton.setAttribute('aria-label', `Hiện ${filename} trong Finder`); revealButton.append(uiIcon('folder'));
        session.then(auth => { if (auth?.localFileActions && auth.token && f.id) { name.hidden = true; openButton.hidden = revealButton.hidden = false; } });
        nameCell.append(name, openButton); actions.append(revealButton, copyButton);
        row.append(label, nameCell, actions);
        block.append(row);
      }
      body.append(block);
    }
    // Live PH (decision 2026-11-10): edit + approve through the publish routes PH hosts; the export passes no editor.
    if (editor) body.append(editor);
    const block = el('section', undefined, 'schedule-detail-block'), blockHead = el('div', undefined, 'schedule-detail-block-head');
    blockHead.append(el('h3', 'Nội dung bài đăng'), el('span', copy.content ? `${[...copy.content].length} ký tự` : '', 'schedule-meta'));
    block.append(blockHead);
    if (copy.content) {
      const buttons = el('div', undefined, 'schedule-detail-copy');
      buttons.append(action('Sao chép nội dung', 'copy', copyTo(copy.content, 'toàn bộ nội dung'), 'primary'));
      if (copy.body && copy.hashtags) buttons.append(action('Chỉ caption', 'caption', copyTo(copy.body, 'caption')), action('Chỉ hashtag', 'hashtag', copyTo(copy.hashtags, 'hashtag')));
      block.append(area, buttons);
    } else block.append(el('p', 'Bài này chưa có caption trong kế hoạch đăng.', 'ph-empty'));
    body.append(block, feedback);
    const foot = el('div', undefined, 'schedule-detail-foot');
    if (!p.social && onOpenVideo) foot.append(action('Mở video trong PH', 'video', () => onOpenVideo(p.key), 'ghost'));
    if (p.url && /^https:\/\//.test(p.url)) {
      const link = el('a', 'Mở bài', 'schedule-detail-action'); link.dataset.variant = 'ghost'; link.href = p.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.referrerPolicy = 'no-referrer';
      link.append(uiIcon('external')); foot.append(link);
    }
    if (foot.children.length) body.append(foot);
    element.replaceChildren(head, body);
  }
  function open(p, { warnings = [] } = {}) {
    openKey = postKey(p); fill(p, warnings); element.hidden = false; onChange(openKey);
    element.querySelector('.schedule-detail-close')?.focus();
  }
  return { element, open, close, get openKey() { return openKey; }, get isOpen() { return !element.hidden; } };
}

export function createScheduleCalendar({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = globalThis.navigator?.clipboard, resizeObserver = globalThis.ResizeObserver, localFileLinks = false, onNavigate, postEditor = null, postMover = null, feedback = null, recheck = null }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, sizeObserver = null;
  function dispose() {
    generation++; closePickers();
    sizeObserver?.disconnect(); sizeObserver = null;
    if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; }
    if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; }
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    if (sidebar) sidebar.hidden = false;
    root.replaceChildren(skeleton(document, { label: 'Đang đọc lịch đăng của mọi video…', layout: 'week' })); root.setAttribute('aria-busy', 'true');
    let data;
    try {
      const res = await fetcher(scheduleEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      data = await res.json(); if (data?.schemaVersion !== 1 || !Array.isArray(data.posts)) throw Error('Invalid');
    } catch {
      if (request !== generation) return;
      root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', 'Chưa đọc được lịch đăng. Nội dung cũ không được hiển thị.', 'empty'), button('Thử tải lại', () => show(params)));
      return;
    }
    // Platform logos come from WAVE's icon library through the PH server; without them the text marks stay.
    const list = async (url, field) => { try { const res = await fetcher(url, { cache: 'no-store' }); return res.ok ? new Set((await res.json())[field] ?? []) : new Set(); } catch { return new Set(); } };
    const [logos, uiIcons] = await Promise.all([list(brandIconsEndpoint, 'platforms'), list(uiIconsEndpoint, 'icons')]);
    if (request !== generation) return;
    root.setAttribute('aria-busy', 'false'); root.replaceChildren();
    browse(data, params, logos, uiIcons);
  }
  function openVideo(key) { onNavigate(new URLSearchParams({ production: key, view: 'overview' }).toString()); }
  function videoLink(key, title) { const a = button(title || 'Video', () => openVideo(key), 'link-button'); a.title = 'Mở video này trong PH'; return a; }

  function browse(data, params, logos = new Set(), uiIcons = new Set()) {
    // Archived posts (rejected in the publish flow, e.g. old or overdue ones the owner chose to drop) leave the calendar.
    const live = data.posts.filter(p => p.state !== 'rejected'), archived = data.posts.length - live.length;
    // MF-PUB-039: counts show remaining work; published history remains available in the calendar.
    const unpublishedPosts = live.filter(p => postStatusOf(p) !== 'published');
    const channels = [...new Set(live.map(p => p.channel))].sort((a, b) => channelLabel(a).localeCompare(channelLabel(b)));
    let channel = channels.includes(params.get('channel')) ? params.get('channel') : '';
    // Campaign = one video's publish plan (owner 10/11: keep Media Studio's campaign view as a filter). Newest first.
    const campaigns = [...live.reduce((m, p) => { const c = m.get(p.key) ?? { key: p.key, title: p.title, count: 0, last: '' }; c.count += 1; if ((p.day ?? '') > c.last) c.last = p.day ?? ''; return m.set(p.key, c); }, new Map()).values()]
      .sort((a, b) => b.last.localeCompare(a.last) || String(a.title).localeCompare(String(b.title)));
    let campaign = campaigns.some(c => c.key === params.get('campaign')) ? params.get('campaign') : '';
    const matches = p => (!channel || p.channel === channel) && (!campaign || p.key === campaign);
    let mode = params.get('view') === 'month' ? 'month' : 'week';
    let layout = ['grid', 'list'].includes(params.get('layout')) ? params.get('layout') : 'auto';
    // One anchor day drives both views: week = its Monday-Sunday, month = its calendar month.
    let anchor = [params.get('date'), params.get('week')].find(d => dayPattern.test(d ?? '')) ?? data.today;
    const flagged = new Set(data.warnings.filter(w => w.level === 'warn').flatMap(w => w.posts.map(p => `${p.key}|${p.routeId}`)));
    const when = iso => new Date(iso).toLocaleString('vi-VN', { timeZone: data.timeZone, weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const { mark, statusBadge, stateBadge, approvalBadge, surfaceTag, manualTag, factList, accountTag } = postKit({ document, logos });
    const icon = key => { if (!uiIcons.has(key)) return null; const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
    const filters = el('div', undefined, sidebar ? 'rail-technique-groups' : 'technique-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Kênh');
    for (const [key, title] of [['', 'Mọi kênh'], ...channels.map(c => [c, channelLabel(c)])]) {
      const b = button(title, () => { channel = key; update(); }, sidebar ? 'rail-nav-item' : 'button'); b.dataset.channel = key;
      if (sidebar) {
        b.textContent = ''; b.setAttribute('aria-label', title);
        const name = el('span', undefined, 'schedule-filter-name');
        if (key) { const c = channelParts(key); name.append(mark(c.platform, c.mark)); }
        name.append(el('span', title)); b.append(name, el('span', String(unpublishedPosts.filter(p => !key || p.channel === key).length), 'rail-count'));
      }
      filters.append(b);
    }
    // Smart dropdown (MF-LIB-019): search from nine campaigns, post count on the right. Picking a campaign jumps to its next
    // post (else its latest), so the week is never empty by surprise.
    const ALL = '*', campaignTitle = key => (key ? campaigns.find(c => c.key === key)?.title || 'Video' : 'Mọi campaign');
    const picker = createPicker({ document, label: 'Mọi campaign', ariaLabel: 'Lọc theo campaign', current: () => campaign || ALL,
      items: () => [{ key: ALL, title: 'Mọi campaign', meta: live.length }, ...campaigns.filter(c => c.key).map(c => ({ key: c.key, title: c.title || 'Video', meta: c.count }))],
      onPick: key => {
        campaign = key === ALL ? '' : key; picker.setLabel(campaignTitle(campaign));
        const days = live.filter(p => p.key === campaign && p.day).map(p => p.day).sort();
        if (days.length) anchor = days.find(d => d >= data.today) ?? days.at(-1);
        update();
      } });
    picker.root.className += ' schedule-campaign'; picker.setLabel(campaignTitle(campaign));
    const campaignPicker = picker.root;
    if (sidebar) {
      const section = el('section', undefined, 'rail-group-section'); section.append(el('p', 'Theo kênh', 'rail-section-label'), filters);
      const byCampaign = el('section', undefined, 'rail-group-section'); byCampaign.append(el('p', 'Theo campaign', 'rail-section-label'), campaignPicker);
      sidebar.replaceChildren(byCampaign, section);
    }
    else root.append(filters, campaignPicker);

    // Stat tiles as navigation (reference: Cloudflare dashboard): label, value, unit; every tile goes somewhere.
    const s = data.summary;
    const summary = el('div', undefined, 'ph-tiles');
    const jump = id => root.querySelector('#' + id)?.scrollIntoView({ block: 'start' });
    for (const [label, n, unit, go, warn] of [
      ['Sắp đăng', s.upcoming, 'bài', () => { anchor = data.today; mode = 'week'; update(); jump('schedule-week'); }],
      ['Đã đăng', s.published, 'bài', () => { mode = 'month'; update(); jump('schedule-week'); }],
      ['Cần xử lý', s.warnings, 'việc', () => jump('schedule-attention'), true],
      ['Xong chưa đăng', s.unposted, 'video', () => jump('schedule-unposted'), true]]) {
      const tile = button('', go, 'ph-tile'); if (warn && n) tile.dataset.tone = 'warn';
      const value = el('span', undefined, 'ph-tile-value'); value.append(el('strong', String(n)), el('span', unit));
      tile.append(el('span', label, 'ph-tile-label'), value); summary.append(tile);
    }

    // PH-UI-001 · Flat calendar panels share a single frame with their controls.
    const panel = id => {
      const n = el('section', undefined, 'ph-card'); n.id = id; n.dataset.body = 'flat'; n.body = el('div', undefined, 'ph-card-body');
      n.reset = head => { n.body.replaceChildren(); n.replaceChildren(head, n.body); }; return n;
    };
    const panelHead = (title, count, hint, tone, ...actions) => {
      const head = el('header', undefined, 'ph-card-head'), text = el('div'), h = el('h2', title);
      if (count !== undefined) { const c = el('span', String(count), 'ph-badge'); if (tone && count) c.dataset.tone = tone; h.append(c); }
      text.append(h); if (hint) text.append(el('p', hint, 'ph-card-hint'));
      head.append(text); if (actions.length) { const a = el('div', undefined, 'ph-card-actions'); a.append(...actions); head.append(a); }
      return head;
    };
    const empty = text => el('p', text, 'ph-empty');
    const calendar = panel('schedule-week');
    // MF-PUB-039: choose by the calendar's available space, not the window width.
    let narrow = root.getBoundingClientRect().width < 1120;
    const attention = panel('schedule-attention'), pending = panel('schedule-undated'), unposted = panel('schedule-unposted');
    const side = el('div', undefined, 'schedule-side'); side.append(pending, unposted);
    const lower = el('div', undefined, 'schedule-columns'); lower.append(attention, side);
    root.append(summary, calendar, lower);

    // Problems that touch upcoming posts first; the overdue backlog last. One heading per kind, the message said once.
    const kindOrder = ['failed', 'stuck', 'not-sent', 'queue-full', 'same-slot', 'same-day', 'too-many', 'duplicate', 'off-day', 'off-slot', 'off-hours', 'spacing', 'unconfirmed', 'overdue'];
    function warningGroups(list) {
      const groups = new Map();
      for (const w of list) {
        const title = w.kind === 'overdue' ? w.message : warningKinds[w.kind] ?? w.kind;
        const hint = w.kind === 'overdue' || w.kind === 'failed' ? '' : w.message;
        const key = `${String(kindOrder.indexOf(w.kind)).padStart(2, '0')}|${title}|${hint}`;
        if (!groups.has(key)) groups.set(key, { kind: w.kind, title, hint, items: [] });
        groups.get(key).items.push(w);
      }
      return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g);
    }
    // A row about one video is one click target with a trailing chevron; a row naming two videos keeps inline links.
    const row = (key, title, lines = [], trailing = []) => {
      const li = el('li');
      if (key === null) { li.className = 'ph-row ph-row--static'; li.append(title, ...lines.filter(Boolean)); return li; }
      const b = button('', () => openVideo(key), 'ph-row'); const text = el('span', undefined, 'ph-row-text');
      text.append(el('span', title, 'ph-row-title'), ...lines.filter(Boolean));
      // Badges sit under the text, not beside it, so a narrow column never squeezes the title.
      if (trailing.length) { const t = el('span', undefined, 'ph-row-badges'); t.append(...trailing); text.append(t); }
      b.append(text);
      const chev = el('span', '', 'ph-row-chevron'); chev.setAttribute('aria-hidden', 'true'); b.append(chev);
      b.setAttribute('aria-label', `Mở ${title}`); li.append(b); return li;
    };
    function warningGroup(g) {
      const block = el('div', undefined, 'schedule-group');
      const head = el('h3'); const tile = icon(WARNING_ICON[g.kind] ?? g.kind);
      if (tile) { const t = el('span', undefined, 'ph-icon-tile'); t.append(tile); head.append(t); }
      head.append(el('span', g.title), el('span', String(g.items.length), 'schedule-count'));
      block.append(head);
      if (g.hint) block.append(el('p', g.hint, 'ph-card-hint'));
      const list = el('ul', undefined, 'schedule-list');
      for (const w of g.items) {
        const videos = [...new Map(w.posts.map(p => [p.key, p])).values()];
        const meta = [...new Set(w.posts.map(p => [channelLabel(p.channel), p.when ? when(p.when) : 'chưa có giờ'].join(' · ')))].join(' / ');
        let error = null;
        if (w.kind === 'failed') { error = el('span', w.message, 'schedule-error'); error.title = w.message; }
        if (videos.length === 1) { list.append(row(videos[0].key, videos[0].title, [el('span', meta, 'schedule-meta'), error])); continue; }
        const titles = el('div', undefined, 'schedule-titles');
        videos.forEach((p, i) => { if (i) titles.append(document.createTextNode(' + ')); titles.append(videoLink(p.key, p.title)); });
        list.append(row(null, titles, [el('div', meta, 'schedule-meta'), error]));
      }
      block.append(list); return block;
    }
    // Hover card (Kumo Popover): everything about one post, on hover or keyboard focus; Escape closes it.
    const postWarnings = new Map();
    for (const w of data.warnings) for (const p of w.posts) { const k = `${p.key}|${p.routeId}`; postWarnings.set(k, [...(postWarnings.get(k) ?? []), w.message]); }
    const longWhen = iso => new Date(iso).toLocaleString('vi-VN', { timeZone: data.timeZone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const hovercard = el('div', undefined, 'ph-hovercard'); hovercard.id = 'schedule-hovercard'; hovercard.setAttribute('role', 'tooltip'); hovercard.hidden = true;
    root.append(hovercard);
    let hideTimer = 0, anchorEl = null;
    function fillHovercard(p) {
      const c = channelParts(p.channel);
      const head = el('div', undefined, 'ph-hovercard-head');
      head.append(mark(c.platform, c.mark), el('span', c.name, 'ph-hovercard-platform'));
      if (c.account) head.append(accountTag(c.account, 'ph-account'));
      const { facts, fact } = factList();
      fact('Nơi đăng', surfaceTag(p, true));
      fact(p.state === 'published' ? 'Đã đăng' : 'Giờ đăng', p.when ? `${longWhen(p.when)} (giờ VN)` : 'Chưa có giờ');
      fact('Trạng thái', p.state && stateBadge(p));
      fact('Duyệt', p.approval && approvalBadge(p.approval, p.state));
      fact('Bản', [p.variant, p.mode === 'history' ? 'lịch sử' : p.mode === 'manual' ? 'đăng tay' : 'tự động'].filter(Boolean).join(' · '));
      if (p.metrics) fact('Số liệu', metricRow(document, { views: p.metrics.views ?? 0, likes: p.metrics.likes ?? 0, comments: p.metrics.comments ?? 0 }, { icons: uiIcons }));
      const nodes = [head, el('p', p.title, 'ph-hovercard-title'), facts];
      if (needsReview(p)) nodes.push(el('p', 'Cần bạn duyệt caption và giờ đăng trước khi bài được gửi.', 'ph-hovercard-nudge'));
      for (const m of postWarnings.get(`${p.key}|${p.routeId}`) ?? []) nodes.push(el('p', m, 'ph-hovercard-warning'));
      if (p.caption) nodes.push(el('p', p.caption, 'ph-hovercard-caption'));
      nodes.push(el('p', 'Bấm để xem đầy đủ và sao chép nội dung', 'ph-hovercard-foot'));
      hovercard.replaceChildren(...nodes);
    }
    function showHovercard(p, target) {
      clearTimeout(hideTimer); fillHovercard(p); hovercard.hidden = false;
      anchorEl?.removeAttribute('aria-describedby'); anchorEl = target; target.setAttribute('aria-describedby', hovercard.id);
      const view = document.defaultView ?? globalThis, rect = target.getBoundingClientRect(), w = hovercard.offsetWidth, h = hovercard.offsetHeight;
      let left = rect.right + 10; if (left + w > view.innerWidth - 12) left = Math.max(12, rect.left - 10 - w);
      const top = Math.min(Math.max(12, rect.top), view.innerHeight - h - 12);
      hovercard.style.left = `${Math.round(left)}px`; hovercard.style.top = `${Math.round(Math.max(12, top))}px`;
    }
    function hideHovercard() { hideTimer = setTimeout(() => { hovercard.hidden = true; anchorEl?.removeAttribute('aria-describedby'); anchorEl = null; }, 60); }
    root.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (detail.isOpen) { detail.close(); return; }
      if (!hovercard.hidden) { clearTimeout(hideTimer); hovercard.hidden = true; }
    });

    // Post detail (owner 2026-10-15): the shared read-only side panel (createPostDetail); one per calendar, kept across re-renders.
    const detail = createPostDetail({ document, clipboard, fetcher, timeZone: data.timeZone, logos, localFileLinks, onOpenVideo: openVideo,
      // After a write, re-read the calendar; the post= link reopens this detail with the new state.
      feedback, editPost: postEditor, movePost: postMover, onEdited: () => show(new URLSearchParams((globalThis.location?.hash ?? '').replace(/^#/, ''))),
      onChange: () => { markOpen(); syncHash(); }, findTrigger: key => [...root.querySelectorAll('[data-post]')].find(n => n.dataset.post === key) });
    root.append(detail.element);
    const markOpen = () => { for (const n of root.querySelectorAll('[data-post]')) n.dataset.open = String(n.dataset.post === detail.openKey); };
    function openDetail(p) {
      clearTimeout(hideTimer); hovercard.hidden = true; anchorEl?.removeAttribute('aria-describedby'); anchorEl = null;
      detail.open(p, { warnings: postWarnings.get(postKey(p)) ?? [] });
    }

    function postItem(p, compact = false, agenda = false) {
      const item = button('', () => openDetail(p), compact ? 'schedule-chip' : 'schedule-post'); item.dataset.state = p.state;
      item.dataset.post = postKey(p); item.dataset.open = String(detail.openKey === postKey(p)); item.setAttribute('aria-haspopup', 'dialog');
      if (flagged.has(`${p.key}|${p.routeId}`)) item.dataset.flag = 'warn';
      const label = `${p.time ?? ''} ${[channelLabel(p.channel), surfaceLabel(p, true)].filter(Boolean).join(' · ')} - ${p.title} - ${publishStates[postStatusOf(p)] ?? p.state}`;
      item.setAttribute('aria-label', label);
      for (const [ev, fn] of [['mouseenter', () => showHovercard(p, item)], ['focus', () => showHovercard(p, item)], ['mouseleave', hideHovercard], ['blur', hideHovercard]]) item.addEventListener(ev, fn);
      if (needsReview(p)) { item.dataset.review = 'true'; const n = el('span', undefined, 'ph-nudge'); n.setAttribute('aria-hidden', 'true'); item.append(n); }
      const c = channelParts(p.channel);
      // Channel first: the platform mark + name (or time in a month cell), the account on its own line, then the video.
      if (compact) {
        const head = el('span', undefined, 'schedule-chip-head'); head.append(mark(c.platform, c.mark), el('span', p.time ?? '', 'schedule-chip-time'), accountTag(c.account, 'schedule-chip-account ph-account'));
        const mt = manualTag(p); if (mt) { head.append(mt); item.dataset.manual = 'true'; }
        item.append(head, el('span', [surfaceLabel(p), p.title].filter(Boolean).join(' · '), 'schedule-chip-title')); return item;
      }
      const head = el('span', undefined, 'schedule-post-head');
      head.append(mark(c.platform, c.mark), el('span', c.name, 'schedule-post-platform'), el('span', p.time ?? '', 'schedule-post-time'));
      // account and place on one line, each in its own colour: account tone, place category (owner 2026-10-15)
      const tags = el('span', undefined, 'schedule-post-tags'); tags.append(accountTag(c.account, 'schedule-post-account ph-account'));
      const place = surfaceTag(p); if (place) tags.append(place);
      const mt = manualTag(p); if (mt) { tags.append(mt); item.dataset.manual = 'true'; }
      const row = el('span', undefined, 'schedule-post-row');
      const thumb = el('img', undefined, 'schedule-thumb'); thumb.alt = ''; thumb.loading = 'lazy'; thumb.decoding = 'async';
      if (!p.social) thumb.src = '/__production-house/schedule-thumb?' + new URLSearchParams({ id: p.key, route: p.routeId });
      thumb.addEventListener('error', () => thumb.remove());
      if (!p.social) row.append(thumb);
      row.append(el('span', p.title, 'schedule-post-title'));
      item.append(head, tags, row);
      // MF-PUB-039: keep cards compact; status remains in details, hover and the accessible name.
      return item;
    }

    // Calendar motion is one-shot: set by ← / → / Hôm nay / Tuần-Tháng, consumed by the next render, never replayed by
    // a re-render (logos, filters). 'next' slides in from the right, 'prev' from the left (owner 2026-10-15 motion batch).
    let slide = null;
    function renderCalendar(visible) {
      const agenda = mode === 'week' && (layout === 'list' || (layout === 'auto' && narrow));
      calendar.dataset.layout = agenda ? 'list' : 'grid';
      const days = mode === 'week' ? weekDays(mondayOf(anchor)) : monthDays(anchor.slice(0, 7));
      const month = anchor.slice(0, 7);
      const title = mode === 'week' ? `Tuần ${shortDay(days[0])} - ${shortDay(days[6])}/${days[6].slice(0, 4)}` : `Tháng ${month.slice(5)}/${month.slice(0, 4)}`;
      const step = n => { anchor = mode === 'week' ? addDays(anchor, 7 * n) : `${addMonths(month, n)}-01`; slide = n > 0 ? 'next' : 'prev'; update(); };
      const toggle = el('div', undefined, 'ph-segmented'); toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', 'Kiểu xem');
      for (const [m, label] of [['week', 'Tuần'], ['month', 'Tháng']]) { const b = button(label, () => { if (mode !== m) slide = 'fade'; mode = m; update(); }); b.setAttribute('aria-pressed', String(mode === m)); toggle.append(b); }
      const arrow = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
      const prev = button('', () => step(-1)); prev.append(arrow('arrow-left')); prev.setAttribute('aria-label', mode === 'week' ? 'Tuần trước' : 'Tháng trước');
      const next = button('', () => step(1)); next.append(arrow('arrow-right')); next.setAttribute('aria-label', mode === 'week' ? 'Tuần sau' : 'Tháng sau');
      const nav = el('div', undefined, 'schedule-nav'); nav.append(prev, button('Hôm nay', () => { const before = days[0]; anchor = data.today; slide = data.today < before ? 'prev' : data.today > days[days.length - 1] ? 'next' : null; update(); }), next);
      const hint = [mode === 'week' ? 'Giờ Việt Nam · bấm một bài để xem và sao chép nội dung' : 'Bấm số ngày để xem tuần đó', archived ? `ẩn ${archived} bài đã lưu trữ` : null].filter(Boolean).join(' · ');
      const layoutToggle = el('div', undefined, 'ph-segmented'); layoutToggle.setAttribute('role', 'group'); layoutToggle.setAttribute('aria-label', 'Dạng xem tuần');
      for (const [value, label] of [['auto', 'Tự động'], ['grid', 'Lưới'], ['list', 'Danh sách']]) {
        const b = button(label, () => { layout = value; update(); calendar.querySelector(`[data-layout-choice="${value}"]`)?.focus(); });
        b.dataset.layoutChoice = value; b.setAttribute('aria-pressed', String(layout === value)); layoutToggle.append(b);
      }
      const head = panelHead(title, undefined, hint, undefined, toggle, ...(mode === 'week' ? [layoutToggle] : []), nav);
      const viewport = el('div', undefined, 'schedule-viewport');
      viewport.setAttribute('role', 'region'); viewport.setAttribute('aria-label', title); viewport.tabIndex = 0;
      if (agenda && !live.some(p=>days.includes(p.day)&&visible(p))) {
        slide=null; calendar.reset(head);
        const blank=empty('Tuần này chưa có bài trong lịch.');
        if(!channel&&!campaign) blank.append(button('Quản lý kênh',()=>document.getElementById('channels-open')?.click(),'button'));
        calendar.body.append(blank);return;
      }
      if (agenda) {
        const list = el('div', undefined, 'schedule-agenda');
        for (const [i, day] of days.entries()) {
          const items = live.filter(p => p.day === day && visible(p)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || postKey(a).localeCompare(postKey(b)));
          const section = el('section', undefined, 'schedule-agenda-day'); section.dataset.day = day;
          if (day === data.today) section.dataset.today = 'true';
          const heading = el('h3', undefined, 'schedule-agenda-heading');
          heading.append(el('span', `${dayNames[i]} · ${shortDay(day)}${day === data.today ? ' · Hôm nay' : ''}`), el('span', `${items.length} bài`, 'schedule-count'));
          section.append(heading);
          const posts = el('div', undefined, 'schedule-agenda-posts');
          items.forEach(p => posts.append(postItem(p, false, true)));
          section.append(items.length ? posts : empty('Chưa có bài.')); list.append(section);
        }
        slide = null; viewport.append(list); calendar.reset(head); calendar.body.append(viewport); return;
      }
      const grid = el('div', undefined, `schedule-grid schedule-grid--${mode}`);
      if (slide) { grid.dataset.slide = slide; slide = null; }
      // Week: one header row "T2 19/10"; month: weekday names, the date sits in each cell.
      dayNames.forEach((name, i) => {
        const h = el('div', mode === 'week' ? `${name} ${shortDay(days[i])}` : name, 'schedule-weekday');
        if (mode === 'week' && days[i] === data.today) h.dataset.today = 'true';
        grid.append(h);
      });
      let shown = 0;
      for (const [i, day] of days.entries()) {
        const cell = el('div', undefined, 'schedule-day'); cell.dataset.day = day;
        if (i % 7 > 4) cell.dataset.weekend = 'true';
        if (day === data.today) cell.dataset.today = 'true';
        if (mode === 'month' && !day.startsWith(month)) cell.dataset.outside = 'true';
        const items = live.filter(p => p.day === day && visible(p));
        shown += items.length;
        if (mode === 'week') {
          items.forEach(p => cell.append(postItem(p)));
        } else {
          // A date opens its week; a month cell shows three posts and a count for the rest.
          const date = button(String(Number(day.slice(8))), () => { anchor = day; mode = 'week'; slide = 'fade'; update(); }, 'schedule-date');
          date.setAttribute('aria-label', `Xem tuần có ngày ${shortDay(day)}`);
          cell.append(date);
          items.slice(0, 3).forEach(p => cell.append(postItem(p, true)));
          if (items.length > 3) cell.append(button(`+${items.length - 3} bài`, () => { anchor = day; mode = 'week'; slide = 'fade'; update(); }, 'schedule-more'));
        }
        grid.append(cell);
      }
      calendar.reset(head); viewport.append(grid); calendar.body.append(viewport);
      if (!shown) calendar.body.append(empty(`${mode === 'week' ? 'Tuần' : 'Tháng'} này chưa có bài nào. Xem "Video xong nhưng chưa đăng" bên dưới để lên lịch.`));
    }

    function update() {
      const visible = matches;
      const touches = w => w.posts.some(matches);
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.channel === channel));
      renderCalendar(visible);

      const warns = data.warnings.filter(w => w.level === 'warn' && touches(w));
      const notes = data.warnings.filter(w => w.level === 'note' && touches(w));
      attention.reset(panelHead('Cần xử lý', warns.length, 'Bài lỗi, quá giờ, trùng hoặc sai khung giờ.', 'warn'));
      if (!warns.length) attention.body.append(empty('Không có việc nào cần xử lý.'));
      warningGroups(warns).forEach(g => attention.body.append(warningGroup(g)));
      // Notes are for the record, folded away: posts sent to Buffer that nobody has asked about since, then old drafts.
      const sent = notes.filter(w => w.kind === 'unconfirmed'), stale = notes.filter(w => w.kind !== 'unconfirmed');
      // "Kiểm lại" (MF-STA-006) counts every channel, whatever filter is on: the button asks about all of them.
      const recheckLine = recheck?.(data.summary?.unconfirmed ?? 0, () => show(new URLSearchParams((globalThis.location?.hash ?? '').replace(/^#/, ''))));
      if (recheckLine) { recheckLine.className += ' schedule-recheck'; attention.body.append(recheckLine); }
      for (const [list, text] of [[sent, recheckLine ? `Xem ${sent.length} bài chờ xác nhận đã đăng` : `${sent.length} bài đã gửi lên Buffer, chờ xác nhận đã đăng`],
        [stale, `${stale.length} nháp cũ có giờ đã qua mà chưa đăng (thường là route đăng tay)`]]) {
        if (!list.length) continue;
        const fold = el('details', undefined, 'schedule-fold');
        fold.append(el('summary', text));
        warningGroups(list).forEach(g => fold.append(warningGroup(g)));
        attention.body.append(fold);
      }

      // Undated posts grouped per video: the title once, its channels inline.
      const byVideo = new Map();
      for (const p of data.undated.filter(visible)) { if (!byVideo.has(p.key)) byVideo.set(p.key, []); byVideo.get(p.key).push(p); }
      pending.reset(panelHead('Chưa có giờ đăng', byVideo.size, 'Có trong kế hoạch nhưng chưa hẹn giờ.'));
      const pendingList = el('ul', undefined, 'schedule-list');
      for (const [key, posts] of byVideo) {
        // "YouTube, Threads, Facebook ×2 (đăng tay) · demo": each account once, each platform once with a count.
        const accounts = new Map();
        for (const p of posts) {
          const [platform, account] = p.channel.split(':'); const name = (platformNames[platform] ?? platform) + (p.mode === 'manual' ? ' (đăng tay)' : '');
          const counts = accounts.get(account) ?? new Map(); counts.set(name, (counts.get(name) ?? 0) + 1); accounts.set(account, counts);
        }
        const labels = [...accounts].map(([account, counts]) => [...counts].map(([name, n]) => n > 1 ? name.replace(/^(\S+)/, `$1 ×${n}`) : name).join(', ') + (account && account !== '?' ? ` · ${account}` : ''));
        const states = [...new Set(posts.map(p => p.state))];
        pendingList.append(row(key, posts[0].title, [el('span', labels.join(' / '), 'schedule-meta')], states.map(statusBadge)));
      }
      pending.body.append(byVideo.size ? pendingList : empty('Không còn bài nào chưa có giờ.'));

      unposted.reset(panelHead('Video xong nhưng chưa đăng', data.unposted.length, 'Đã có master, chưa có bài nào đăng hay lên lịch. Không tính legacy.', 'warn'));
      const unpostedList = el('ul', undefined, 'schedule-list');
      const unpostedLine = v => v.reason === 'no-plan' ? 'Video đã xong, chưa lập kế hoạch đăng'
        : v.reason === 'awaiting-approval' ? `${v.waiting} bài đăng chờ bạn duyệt caption và giờ đăng` : `${v.pending} bài trong kế hoạch, chưa hẹn giờ`;
      // The badge is the video's stage (same words as its card in Tất cả video), not a post state.
      const stageBadge = v => {
        if (v.reason === 'no-plan' || !STAGES[v.stage]) return statusBadge('no-plan');
        const b = el('span', STAGES[v.stage].label, 'ph-status'); b.dataset.tone = STAGES[v.stage].tone; return b;
      };
      for (const v of data.unposted) unpostedList.append(row(v.key, v.title, [el('span', unpostedLine(v), 'schedule-meta')], [stageBadge(v)]));
      unposted.body.append(data.unposted.length ? unpostedList : empty('Video nào xong cũng đã có lịch.'));

      syncHash();
    }
    function syncHash() {
      const hash = new URLSearchParams({ library: 'schedule', view: mode, date: anchor }); if (channel) hash.set('channel', channel);
      if (campaign) hash.set('campaign', campaign);
      if (layout !== 'auto') hash.set('layout', layout);
      if (detail.openKey) hash.set('post', detail.openKey);
      // keep the view linkable without re-running the router (replaceState fires no hashchange)
      const loc = globalThis.location, hist = globalThis.history;
      if (loc && hist?.replaceState && loc.hash !== '#' + hash.toString()) hist.replaceState(null, '', '#' + hash.toString());
    }
    update();
    if (resizeObserver) {
      sizeObserver = new resizeObserver(entries => {
        const width = entries[0]?.contentRect.width;
        if (!width) return; // Hidden views must not change the chosen layout.
        const next = width < 1120;
        if (next !== narrow) { narrow = next; renderCalendar(matches); }
      });
      sizeObserver.observe(calendar);
    }
    // A link with post= opens that post's detail (it survives "Cập nhật nguồn").
    const linked = params.get('post') && live.find(p => postKey(p) === params.get('post'));
    if (linked) openDetail(linked);
  }
  return { show, dispose };
}
