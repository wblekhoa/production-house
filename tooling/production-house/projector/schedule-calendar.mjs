// Studio posting calendar: every post of every video on a week or month grid, plus what needs attention (missed, failed,
// double posts, weekend / after-hours slots) and finished videos with nothing posted. Read-only: data comes from each
// video's publish/publish-plan.json (owner: tooling/publish); approving and rescheduling stay in the publish flow.
import { closePickers, createPicker, metricRow, skeleton } from './ui-states.mjs';
import { POST_STATUS, APPROVAL, STAGES, POST_ICON, postTone } from './status.mjs';
import { dataText, lang, locale, plural, t } from './i18n.mjs';

export const scheduleEndpoint = '/__production-house/schedule';
export const brandIconsEndpoint = '/production-house/brand-icons.json';
export const uiIconsEndpoint = '/production-house/ui-icons.json';
export const platformNames = { tiktok: 'TikTok', threads: 'Threads', facebook: 'Facebook', instagram: 'Instagram', 'youtube-shorts': 'YouTube', linkedin: 'LinkedIn', x: 'X' };
// Post labels and tones come from status.mjs (MF-STA-001): one name per state on every page.
export const publishStates = { ...Object.fromEntries(Object.entries(POST_STATUS).map(([id, s]) => [id, dataText(s.label)])), 'no-plan': t('No posting plan yet') };
/** What a post badge says and its dot colour: the derived status when the server sent one, else the stored state. */
export const postStatusOf = post => (typeof post === 'string' ? post : post?.status ?? post?.state ?? '');
export const statusTone = status => (status === 'no-plan' ? 'held' : postTone(status));
// A late or refused post is filed under its cause, so those headings are the post status labels themselves.
// Its icon is the icon of that cause on a video card (status.mjs), so one cause has one icon on every page.
const WARNING_ICON = { ...POST_ICON, 'off-day': 'same-day', 'off-slot': 'off-hours', spacing: 'off-hours', 'same-slot': 'off-hours' };
const warningKinds = { ...publishStates, overdue: t('Past its time'), duplicate: t('Same video twice on one channel'), 'same-day': t('Over the channel’s daily limit'), 'off-hours': t('Outside posting hours'), 'off-day': t('Wrong day for the channel'), 'off-slot': t('Wrong time for the channel'), spacing: t('Posts too close together'), 'same-slot': t('Two posts at the same time'), 'too-many': t('Over the channel’s weekly limit') };
const dayNames = [t('Mon'), t('Tue'), t('Wed'), t('Thu'), t('Fri'), t('Sat'), t('Sun')];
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
const approvalNames = Object.fromEntries(Object.entries(APPROVAL).map(([id, a]) => [id, dataText(a.label)]));
/** Colour of an approval value (owner 2026-10-15: status values carry their colour): the .ph-status lifecycle tones -
 *  approved green, waiting for the owner amber (needs attention), rejected red; anything else stays neutral. A post
 *  already published has nothing left to approve, so a leftover "pending" there stays neutral instead of amber. */
export function approvalTone(approval, state = '') {
  if (approval === 'pending' && state === 'published') return '';
  return APPROVAL[approval]?.tone ?? '';
}
// Where on the platform a post lands (route postSurface). One account can post to several places, e.g. the personal
// Facebook page and the UI/UX group, so the calendar names the place (owner 2026-10-15 mistook a Reel for the group post).
export const surfaceNames = { reel: ['Reel', t('Reel on your page')], 'personal-feed': [t('Your page'), t('Feed on your page')], 'uxui-group': [t('Group'), t('UI/UX group')] };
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
  const manualTag = p => { if (p.mode !== 'manual' || p.state === 'published') return null; const tag = el('span', t('Manual||post tag'), 'ph-manual'); tag.title = t('You post this one yourself. Nothing sends it for you.'); return tag; };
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
  const longWhen = iso => new Date(iso).toLocaleString(locale, { timeZone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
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
    const title = el('h2', p.title || t('Post')); title.id = 'schedule-detail-title';
    const editor = editPost?.(p, { onSaved: onEdited }) ?? null;
    // "Dời lịch" (MF-PUB-052): null unless this post waits in Buffer with time to spare, or was just moved.
    const mover = movePost?.(p, { onMoved: onEdited }) ?? null;
    text.append(channelLine, title, el('p', mover ? t('Move the post time here. Text that is approved and sent to Buffer cannot be edited here.') : editor ? t('Edit the caption, set the time and approve, all here.') : t('Read only. Open Channels to schedule or edit a draft.'), 'ph-card-hint'));
    const closeButton = button('', close, 'button schedule-detail-close'); closeButton.setAttribute('aria-label', t('Close post details')); closeButton.append(uiIcon('close'));
    const actions = el('div', undefined, 'ph-card-actions'); actions.append(closeButton); head.append(text, actions);
    const body = el('div', undefined, 'ph-card-body');
    const { facts, fact } = factList();
    fact(t('Posts to'), surfaceTag(p, true));
    fact(p.state === 'published' ? t('Posted') : t('Post time'), p.when ? t('{0} (Vietnam time)', longWhen(p.when)) : t('No time yet'));
    fact(t('Approval'), p.approval && approvalBadge(p.approval, p.state));
    fact(t('Version'), [p.variant, p.mode === 'history' ? t('history') : p.mode === 'manual' ? t('manual') : t('automatic')].filter(Boolean).join(' · '));
    if (p.metrics) fact(t('Numbers'), metricRow(document, { views: p.metrics.views ?? 0, likes: p.metrics.likes ?? 0, comments: p.metrics.comments ?? 0 }));
    const status = el('div', undefined, 'schedule-detail-status'); status.append(statusBadge(p));
    const poster = el('img', undefined, 'schedule-detail-poster'); poster.alt = t('Video image: {0}', p.title ?? ''); poster.decoding = 'async';
    if (!p.social) poster.src = '/__production-house/schedule-thumb?' + new URLSearchParams({ id: p.key, route: p.routeId });
    poster.addEventListener('error', () => poster.remove());
    if (!p.social) body.append(poster);
    body.append(status, facts);
    if (needsReview(p)) body.append(el('p', t('Approve the caption and time before this post can go out.'), 'ph-hovercard-nudge'));
    for (const m of warnings) body.append(el('p', dataText(m), 'ph-hovercard-warning'));
    if (p.error) body.append(el('p', dataText(p.error), 'ph-hovercard-warning'));
    if (mover) body.append(mover);
    // Feedback basket (MF-PUB-045): a note for the AI about this post, right under its facts.
    const note = !p.social && noteFor?.(p); if (note) { const block = el('section', undefined, 'schedule-detail-block'); block.append(note); body.append(block); }
    const feedback = el('p', '', 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    const area = el('textarea'); area.readOnly = true; area.rows = 10; area.value = copy.content; area.setAttribute('aria-label', t('Post text'));
    const copyTo = (value, done, select = area) => async () => {
      try { await clipboard.writeText(value); feedback.textContent = done; }
      catch { feedback.textContent = t('The clipboard is blocked. The text is selected, press ⌘C to copy it.'); select.focus(); select.select?.(); }
    };
    if (copy.title) {
      const block = el('section', undefined, 'schedule-detail-block'), blockHead = el('div', undefined, 'schedule-detail-block-head');
      const field = el('input'); field.readOnly = true; field.value = copy.title; field.setAttribute('aria-label', t('Post title'));
      blockHead.append(el('h3', t('Title')), action(t('Copy title'), 'copy', copyTo(copy.title, t('Title copied.'), field)));
      block.append(blockHead, field); body.append(block);
    }
    // Owner 2026-10-22: full paths of the files to post by hand (video, captions, thumbnail, package), each copyable;
    // paste into Finder with ⌘⇧G or into the upload dialog.
    if (p.files?.length) {
      const block = el('section', undefined, 'schedule-detail-block');
      const blockHead = el('div', undefined, 'schedule-detail-block-head'); blockHead.append(el('h3', t('Files for posting')));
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
        const row = el('div', undefined, 'schedule-detail-file'), fileLabel = dataText(f.label), label = el('span', fileLabel, 'schedule-meta');
        let openControl;
        // Clipboard blocked: show the full path in place and select it, so ⌘C copies the path, not just the name.
        const selectPath = { focus() {}, select() {
          if (!handoffHref) { name.hidden = false; openControl.hidden = true; }
          name.textContent = f.path; name.style.whiteSpace = 'normal';
          const range = document.createRange(); range.selectNodeContents(name);
          const selection = document.getSelection?.(); selection?.removeAllRanges(); selection?.addRange(range);
        } };
        const copyButton = button('', copyTo(f.path, t('Copied the path: {0}.', fileLabel.toLowerCase()), selectPath), 'button schedule-detail-file-copy');
        copyButton.setAttribute('aria-label', t('Copy path: {0}', fileLabel.toLowerCase())); copyButton.title = t('Copy path'); copyButton.append(uiIcon('copy'));
        if (handoffHref) {
          openControl = el('a', undefined, 'schedule-detail-file-handoff');
          openControl.href = handoffHref;
          openControl.target = '_blank';
          openControl.rel = 'noopener noreferrer';
          openControl.title = `${filename}\n${t('PH must be running on this computer.')}`;
          openControl.setAttribute('aria-label', t('Open {0} in PH (new tab)', filename));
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
          feedback.textContent = action === 'reveal' ? t('Finding the file in Finder…') : t('Opening the file…');
          try {
            const auth = await session;
            if (!auth?.localFileActions || !auth.token) throw Error(t('PH cannot open files on this computer right now. Reload PH.'));
            const res = await fetcher('/__production-house/workspace-file-action', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PH-Review-Token': auth.token },
              body: JSON.stringify({ productionKey: p.key, routeId: p.routeId, fileId: f.id, action }) });
            if (!res.ok) {
              const result = await res.json().catch(() => ({}));
              throw Error(result.code === 'posting_file_unavailable' ? t('The file is no longer there. Reload PH.')
                : res.status === 403 ? t('The local session changed. Reload PH.') : t('Could not open the file. Copy its path and open it yourself.'));
            }
            feedback.textContent = action === 'reveal' ? t('Asked Finder to show the file.') : t('Asked your default app to open the file.');
          } catch (error) { feedback.textContent = error.message || t('Could not open the file. Try again.'); }
          finally { busy = false; openButton.disabled = revealButton.disabled = false; }
        };
        const openButton = button(filename, act('open'), 'schedule-detail-file-open');
        openControl = openButton;
        openButton.hidden = true; openButton.title = `${t('Open in the default app')}\n${f.path}`; openButton.setAttribute('aria-label', t('Open {0}', filename));
        const revealButton = button('', act('reveal'), 'button schedule-detail-file-copy');
        revealButton.hidden = true; revealButton.title = t('Show in Finder'); revealButton.setAttribute('aria-label', t('Show {0} in Finder', filename)); revealButton.append(uiIcon('folder'));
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
    blockHead.append(el('h3', t('Post text')), el('span', copy.content ? plural([...copy.content].length, '{0} character', '{0} characters') : '', 'schedule-meta'));
    block.append(blockHead);
    if (copy.content) {
      const buttons = el('div', undefined, 'schedule-detail-copy');
      buttons.append(action(t('Copy post text'), 'copy', copyTo(copy.content, t('Post text copied.')), 'primary'));
      if (copy.body && copy.hashtags) buttons.append(action(t('Caption only'), 'caption', copyTo(copy.body, t('Caption copied.'))), action(t('Hashtags only'), 'hashtag', copyTo(copy.hashtags, t('Hashtags copied.'))));
      block.append(area, buttons);
    } else block.append(el('p', t('This post has no caption in the plan yet.'), 'ph-empty'));
    body.append(block, feedback);
    const foot = el('div', undefined, 'schedule-detail-foot');
    if (!p.social && onOpenVideo) foot.append(action(t('Open video in PH'), 'video', () => onOpenVideo(p.key), 'ghost'));
    if (p.url && /^https:\/\//.test(p.url)) {
      const link = el('a', t('Open post'), 'schedule-detail-action'); link.dataset.variant = 'ghost'; link.href = p.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.referrerPolicy = 'no-referrer';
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
    root.replaceChildren(skeleton(document, { label: t('Loading the schedule…'), layout: 'week' })); root.setAttribute('aria-busy', 'true');
    let data;
    try {
      const res = await fetcher(scheduleEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      data = await res.json(); if (data?.schemaVersion !== 1 || !Array.isArray(data.posts)) throw Error('Invalid');
    } catch {
      if (request !== generation) return;
      root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', t('Could not load the schedule. Nothing old is shown.'), 'empty'), button(t('Try again'), () => show(params)));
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
  function videoLink(key, title) { const a = button(title || 'Video', () => openVideo(key), 'link-button'); a.title = t('Open this video in PH'); return a; }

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
    const when = iso => new Date(iso).toLocaleString(locale, { timeZone: data.timeZone, weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const { mark, statusBadge, stateBadge, approvalBadge, surfaceTag, manualTag, factList, accountTag } = postKit({ document, logos });
    const icon = key => { if (!uiIcons.has(key)) return null; const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
    const filters = el('div', undefined, sidebar ? 'rail-technique-groups' : 'technique-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', t('Channel'));
    for (const [key, title] of [['', t('All channels')], ...channels.map(c => [c, channelLabel(c)])]) {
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
    const ALL = '*', campaignTitle = key => (key ? campaigns.find(c => c.key === key)?.title || 'Video' : t('All campaigns'));
    const picker = createPicker({ document, label: t('All campaigns'), ariaLabel: t('Filter by campaign'), current: () => campaign || ALL,
      items: () => [{ key: ALL, title: t('All campaigns'), meta: live.length }, ...campaigns.filter(c => c.key).map(c => ({ key: c.key, title: c.title || 'Video', meta: c.count }))],
      onPick: key => {
        campaign = key === ALL ? '' : key; picker.setLabel(campaignTitle(campaign));
        const days = live.filter(p => p.key === campaign && p.day).map(p => p.day).sort();
        if (days.length) anchor = days.find(d => d >= data.today) ?? days.at(-1);
        update();
      } });
    picker.root.className += ' schedule-campaign'; picker.setLabel(campaignTitle(campaign));
    const campaignPicker = picker.root;
    if (sidebar) {
      const section = el('section', undefined, 'rail-group-section'); section.append(el('p', t('By channel'), 'rail-section-label'), filters);
      const byCampaign = el('section', undefined, 'rail-group-section'); byCampaign.append(el('p', t('By campaign'), 'rail-section-label'), campaignPicker);
      sidebar.replaceChildren(byCampaign, section);
    }
    else root.append(filters, campaignPicker);

    // Stat tiles as navigation (reference: Cloudflare dashboard): label, value, unit; every tile goes somewhere.
    const s = data.summary;
    const summary = el('div', undefined, 'ph-tiles');
    const jump = id => root.querySelector('#' + id)?.scrollIntoView({ block: 'start' });
    const posts = n => t(n === 1 ? 'post' : 'posts');
    for (const [label, n, unit, go, warn] of [
      [t('Coming up'), s.upcoming, posts(s.upcoming), () => { anchor = data.today; mode = 'week'; update(); jump('schedule-week'); }],
      [t('Posted'), s.published, posts(s.published), () => { mode = 'month'; update(); jump('schedule-week'); }],
      [t('Needs action'), s.warnings, t(s.warnings === 1 ? 'item' : 'items'), () => jump('schedule-attention'), true],
      [t('Finished, not posted'), s.unposted, t(s.unposted === 1 ? 'video||unit' : 'videos||unit'), () => jump('schedule-unposted'), true]]) {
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
        const title = w.kind === 'overdue' ? dataText(w.message) : warningKinds[w.kind] ?? w.kind;
        const hint = w.kind === 'overdue' || w.kind === 'failed' ? '' : dataText(w.message);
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
      b.setAttribute('aria-label', t('Open {0}', title)); li.append(b); return li;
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
        const meta = [...new Set(w.posts.map(p => [channelLabel(p.channel), p.when ? when(p.when) : t('no time yet')].join(' · ')))].join(' / ');
        let error = null;
        if (w.kind === 'failed') { error = el('span', dataText(w.message), 'schedule-error'); error.title = dataText(w.message); }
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
    const longWhen = iso => new Date(iso).toLocaleString(locale, { timeZone: data.timeZone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const hovercard = el('div', undefined, 'ph-hovercard'); hovercard.id = 'schedule-hovercard'; hovercard.setAttribute('role', 'tooltip'); hovercard.hidden = true;
    root.append(hovercard);
    let hideTimer = 0, anchorEl = null;
    function fillHovercard(p) {
      const c = channelParts(p.channel);
      const head = el('div', undefined, 'ph-hovercard-head');
      head.append(mark(c.platform, c.mark), el('span', c.name, 'ph-hovercard-platform'));
      if (c.account) head.append(accountTag(c.account, 'ph-account'));
      const { facts, fact } = factList();
      fact(t('Posts to'), surfaceTag(p, true));
      fact(p.state === 'published' ? t('Posted') : t('Post time'), p.when ? t('{0} (Vietnam time)', longWhen(p.when)) : t('No time yet'));
      fact(t('Status'), p.state && stateBadge(p));
      fact(t('Approval'), p.approval && approvalBadge(p.approval, p.state));
      fact(t('Version'), [p.variant, p.mode === 'history' ? t('history') : p.mode === 'manual' ? t('manual') : t('automatic')].filter(Boolean).join(' · '));
      if (p.metrics) fact(t('Numbers'), metricRow(document, { views: p.metrics.views ?? 0, likes: p.metrics.likes ?? 0, comments: p.metrics.comments ?? 0 }, { icons: uiIcons }));
      const nodes = [head, el('p', p.title, 'ph-hovercard-title'), facts];
      if (needsReview(p)) nodes.push(el('p', t('Approve the caption and time before this post can go out.'), 'ph-hovercard-nudge'));
      for (const m of postWarnings.get(`${p.key}|${p.routeId}`) ?? []) nodes.push(el('p', dataText(m), 'ph-hovercard-warning'));
      if (p.caption) nodes.push(el('p', p.caption, 'ph-hovercard-caption'));
      nodes.push(el('p', t('Click to read it in full and copy the text'), 'ph-hovercard-foot'));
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
      const title = mode === 'week' ? t('Week {0} - {1}/{2}', shortDay(days[0]), shortDay(days[6]), days[6].slice(0, 4)) : t('{0}||month title', lang === 'vi' ? `${month.slice(5)}/${month.slice(0, 4)}` : new Date(toUtc(`${month}-01`)).toLocaleString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
      const step = n => { anchor = mode === 'week' ? addDays(anchor, 7 * n) : `${addMonths(month, n)}-01`; slide = n > 0 ? 'next' : 'prev'; update(); };
      const toggle = el('div', undefined, 'ph-segmented'); toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', t('View mode'));
      for (const [m, label] of [['week', t('Week')], ['month', t('Month')]]) { const b = button(label, () => { if (mode !== m) slide = 'fade'; mode = m; update(); }); b.setAttribute('aria-pressed', String(mode === m)); toggle.append(b); }
      const arrow = key => { const i = el('span', undefined, 'ph-icon'); i.dataset.icon = key; i.setAttribute('aria-hidden', 'true'); return i; };
      const prev = button('', () => step(-1)); prev.append(arrow('arrow-left')); prev.setAttribute('aria-label', mode === 'week' ? t('Previous week') : t('Previous month'));
      const next = button('', () => step(1)); next.append(arrow('arrow-right')); next.setAttribute('aria-label', mode === 'week' ? t('Next week') : t('Next month'));
      const nav = el('div', undefined, 'schedule-nav'); nav.append(prev, button(t('Today'), () => { const before = days[0]; anchor = data.today; slide = data.today < before ? 'prev' : data.today > days[days.length - 1] ? 'next' : null; update(); }), next);
      const hint = [mode === 'week' ? t('Vietnam time · click a post to read and copy it') : t('Click a date to see its week'), archived ? plural(archived, '{0} archived post hidden', '{0} archived posts hidden') : null].filter(Boolean).join(' · ');
      const layoutToggle = el('div', undefined, 'ph-segmented'); layoutToggle.setAttribute('role', 'group'); layoutToggle.setAttribute('aria-label', t('Week layout'));
      for (const [value, label] of [['auto', t('Auto')], ['grid', t('Grid')], ['list', t('List')]]) {
        const b = button(label, () => { layout = value; update(); calendar.querySelector(`[data-layout-choice="${value}"]`)?.focus(); });
        b.dataset.layoutChoice = value; b.setAttribute('aria-pressed', String(layout === value)); layoutToggle.append(b);
      }
      const head = panelHead(title, undefined, hint, undefined, toggle, ...(mode === 'week' ? [layoutToggle] : []), nav);
      const viewport = el('div', undefined, 'schedule-viewport');
      viewport.setAttribute('role', 'region'); viewport.setAttribute('aria-label', title); viewport.tabIndex = 0;
      if (agenda && !live.some(p=>days.includes(p.day)&&visible(p))) {
        slide=null; calendar.reset(head);
        const blank=empty(t('Nothing scheduled this week.'));
        if(!channel&&!campaign) blank.append(button(t('Manage channels'),()=>document.getElementById('channels-open')?.click(),'button'));
        calendar.body.append(blank);return;
      }
      if (agenda) {
        const list = el('div', undefined, 'schedule-agenda');
        for (const [i, day] of days.entries()) {
          const items = live.filter(p => p.day === day && visible(p)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || postKey(a).localeCompare(postKey(b)));
          const section = el('section', undefined, 'schedule-agenda-day'); section.dataset.day = day;
          if (day === data.today) section.dataset.today = 'true';
          const heading = el('h3', undefined, 'schedule-agenda-heading');
          heading.append(el('span', `${dayNames[i]} · ${shortDay(day)}${day === data.today ? ` · ${t('Today')}` : ''}`), el('span', plural(items.length, '{0} post', '{0} posts'), 'schedule-count'));
          section.append(heading);
          const posts = el('div', undefined, 'schedule-agenda-posts');
          items.forEach(p => posts.append(postItem(p, false, true)));
          section.append(items.length ? posts : empty(t('No posts.'))); list.append(section);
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
          date.setAttribute('aria-label', t('See the week of {0}', shortDay(day)));
          cell.append(date);
          items.slice(0, 3).forEach(p => cell.append(postItem(p, true)));
          if (items.length > 3) cell.append(button(plural(items.length - 3, '+{0} post', '+{0} posts'), () => { anchor = day; mode = 'week'; slide = 'fade'; update(); }, 'schedule-more'));
        }
        grid.append(cell);
      }
      calendar.reset(head); viewport.append(grid); calendar.body.append(viewport);
      if (!shown) calendar.body.append(empty(mode === 'week' ? t('No posts this week. See "Finished but not posted" below to schedule one.') : t('No posts this month. See "Finished but not posted" below to schedule one.')));
    }

    function update() {
      const visible = matches;
      const touches = w => w.posts.some(matches);
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.channel === channel));
      renderCalendar(visible);

      const warns = data.warnings.filter(w => w.level === 'warn' && touches(w));
      const notes = data.warnings.filter(w => w.level === 'note' && touches(w));
      attention.reset(panelHead(t('Needs action'), warns.length, t('Posts that failed, are late, repeat or sit at the wrong time.'), 'warn'));
      if (!warns.length) attention.body.append(empty(t('Nothing needs action.')));
      warningGroups(warns).forEach(g => attention.body.append(warningGroup(g)));
      // Notes are for the record, folded away: posts sent to Buffer that nobody has asked about since, then old drafts.
      const sent = notes.filter(w => w.kind === 'unconfirmed'), stale = notes.filter(w => w.kind !== 'unconfirmed');
      // "Kiểm lại" (MF-STA-006) counts every channel, whatever filter is on: the button asks about all of them.
      const recheckLine = recheck?.(data.summary?.unconfirmed ?? 0, () => show(new URLSearchParams((globalThis.location?.hash ?? '').replace(/^#/, ''))));
      if (recheckLine) { recheckLine.className += ' schedule-recheck'; attention.body.append(recheckLine); }
      for (const [list, text] of [[sent, recheckLine ? plural(sent.length, 'See {0} post waiting for confirmation', 'See {0} posts waiting for confirmation') : plural(sent.length, '{0} post sent to Buffer, waiting for confirmation', '{0} posts sent to Buffer, waiting for confirmation')],
        [stale, plural(stale.length, '{0} old draft past its time, not posted (usually posted by hand)', '{0} old drafts past their time, not posted (usually posted by hand)')]]) {
        if (!list.length) continue;
        const fold = el('details', undefined, 'schedule-fold');
        fold.append(el('summary', text));
        warningGroups(list).forEach(g => fold.append(warningGroup(g)));
        attention.body.append(fold);
      }

      // Undated posts grouped per video: the title once, its channels inline.
      const byVideo = new Map();
      for (const p of data.undated.filter(visible)) { if (!byVideo.has(p.key)) byVideo.set(p.key, []); byVideo.get(p.key).push(p); }
      pending.reset(panelHead(t('No post time'), byVideo.size, t('In the plan, but no time set.')));
      const pendingList = el('ul', undefined, 'schedule-list');
      for (const [key, posts] of byVideo) {
        // "YouTube, Threads, Facebook ×2 (đăng tay) · demo": each account once, each platform once with a count.
        const accounts = new Map();
        for (const p of posts) {
          const [platform, account] = p.channel.split(':'); const name = (platformNames[platform] ?? platform) + (p.mode === 'manual' ? ` ${t('(manual)')}` : '');
          const counts = accounts.get(account) ?? new Map(); counts.set(name, (counts.get(name) ?? 0) + 1); accounts.set(account, counts);
        }
        const labels = [...accounts].map(([account, counts]) => [...counts].map(([name, n]) => n > 1 ? name.replace(/^(\S+)/, `$1 ×${n}`) : name).join(', ') + (account && account !== '?' ? ` · ${account}` : ''));
        const states = [...new Set(posts.map(p => p.state))];
        pendingList.append(row(key, posts[0].title, [el('span', labels.join(' / '), 'schedule-meta')], states.map(statusBadge)));
      }
      pending.body.append(byVideo.size ? pendingList : empty(t('Every post has a time.')));

      unposted.reset(panelHead(t('Finished but not posted'), data.unposted.length, t('The master is ready, but nothing is posted or scheduled. Legacy videos are left out.'), 'warn'));
      const unpostedList = el('ul', undefined, 'schedule-list');
      const unpostedLine = v => v.reason === 'no-plan' ? t('Video finished, no posting plan yet')
        : v.reason === 'awaiting-approval' ? plural(v.waiting, '{0} post needs you to approve its caption and time', '{0} posts need you to approve the caption and time') : plural(v.pending, '{0} post in the plan, no time set', '{0} posts in the plan, no time set');
      // The badge is the video's stage (same words as its card in Tất cả video), not a post state.
      const stageBadge = v => {
        if (v.reason === 'no-plan' || !STAGES[v.stage]) return statusBadge('no-plan');
        const b = el('span', dataText(STAGES[v.stage].label), 'ph-status'); b.dataset.tone = STAGES[v.stage].tone; return b;
      };
      for (const v of data.unposted) unpostedList.append(row(v.key, v.title, [el('span', unpostedLine(v), 'schedule-meta')], [stageBadge(v)]));
      unposted.body.append(data.unposted.length ? unpostedList : empty(t('Every finished video has a post scheduled.')));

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
