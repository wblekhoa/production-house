// One publish vocabulary for PH (MF-STA-001…, owner 2026-11-11 "Cả PH một bộ từ"): what one post is doing, where a video
// is, and what the owner has to do about it. Tất cả video, Lịch đăng and a video's Tổng quan all read these tables, so a
// state has one label and one colour everywhere. Pure (no node imports): the server and the browser share this file.
// Everything is derived when read; nothing is stored (owner 2026-10-29: keep the status fields, no new enum).
//
// Tones (the .ph-status dot): done = finished · active = moving without the owner · held = waits for the owner ·
// failed = went wrong · unknown = PH cannot tell yet · idle = nothing happening.

import { plural, t } from './i18n.mjs';

/** A post this long past its time counts as late (the publish LaunchAgent runs every 15 minutes). */
export const OVERDUE_GRACE_MS = 30 * 60 * 1000;

// ---- One post.
export const POST_STATUS = {
  published: { label: t('Posted'), tone: 'done' },
  scheduled: { label: t('Scheduled'), tone: 'active' },
  approved: { label: t('Approved, not sent'), tone: 'active' },
  draft: { label: t('Post needs approval'), tone: 'held' },
  // Sent to the provider and past its time, but PH has not asked the provider since: usually already live.
  unconfirmed: { label: t('Waiting for confirmation'), tone: 'unknown' },
  // The provider refused it because its queue of scheduled posts is full (Buffer keeps 10): not an error in the post.
  'queue-full': { label: t('Waiting for room in Buffer'), tone: 'held' },
  // Approved, past its time, never sent (or a hand-posted route nobody marked as posted).
  'not-sent': { label: t('Late, not posted'), tone: 'failed' },
  // Asked after its time and the provider still holds it.
  stuck: { label: t('Late, still in Buffer'), tone: 'failed' },
  failed: { label: t('Failed to send'), tone: 'failed' },
  rejected: { label: t('Rejected'), tone: 'idle' },
};
const QUEUE_FULL = /limit reached/i;
const PROVIDER_ERROR = new Set(['error', 'failed']);

/**
 * Status of one post. `post.state` is the stored fact (publishing.mjs postState); time and the provider's last answer
 * turn it into what the owner needs to know. Reads: state, schedule, error, providerStatus, checkedAt.
 */
export function postStatus(post, now = new Date()) {
  const state = post?.state;
  if (state === 'failed') return QUEUE_FULL.test(post.error ?? '') ? 'queue-full' : 'failed';
  if (state !== 'scheduled' && state !== 'approved') return state in POST_STATUS ? state : 'draft';
  const due = Date.parse(post.schedule ?? '');
  if (!Number.isFinite(due) || due + OVERDUE_GRACE_MS >= now.getTime()) return state;
  if (state === 'approved') return 'not-sent';
  if (PROVIDER_ERROR.has(post.providerStatus)) return 'failed';
  const checked = Date.parse(post.checkedAt ?? '');
  return Number.isFinite(checked) && checked >= due ? 'stuck' : 'unconfirmed';
}
export const postTone = status => POST_STATUS[status]?.tone ?? '';

/** The owner's approval of one post (the "Duyệt" fact in a post's detail). */
export const APPROVAL = {
  approved: { label: t('Approved'), tone: 'done' },
  pending: { label: t('Post needs approval'), tone: 'held' },
  rejected: { label: t('Rejected'), tone: 'failed' },
};

/** What Lịch đăng says about a late or refused post. `warn` asks the owner; `note` is for the record. */
export const POST_WARNING = {
  failed: { level: 'warn', message: t('Failed to send') },
  stuck: { level: 'warn', message: t('TakeGrain asked again after the post time. Buffer still has not posted it.') },
  'queue-full': { level: 'warn', message: t('Buffer’s queue is full. Send this again when there is room.') },
  'not-sent': { level: 'warn', message: t('Approved, but not sent at its post time') },
  unconfirmed: { level: 'note', message: t('Sent to Buffer and past its time. Choose "Check again" to ask Buffer and record the answer.') },
};

/** The line beside the "Kiểm lại" button (MF-STA-006): how many posts wait for it. */
export const recheckLine = n => plural(n, '{0} post was sent to Buffer and is past its time. TakeGrain does not know yet if it was posted.', '{0} posts were sent to Buffer and are past their time. TakeGrain does not know yet if they were posted.');
/**
 * What one "Kiểm lại" click found, in posts: published = Buffer says it is out · stuck = Buffer still holds it ·
 * failed = Buffer reports an error · unanswered = could not be asked · remaining = can still be asked after this click ·
 * unreachable = PH cannot ask (its route id names no single post) · halted = the tool broke and the run stopped.
 */
export function recheckSummary({ checked = 0, published = 0, stuck = 0, failed = 0, unanswered = 0, remaining = 0, unreachable = 0, limited = false, halted = false } = {}) {
  const found = [[published, '{0} posted'], [stuck, '{0} still in Buffer'], [failed, '{0} failed'], [unanswered, '{0} with no answer']]
    .filter(([n]) => n).map(([n, words]) => t(words, n)).join(', ');
  const head = checked ? plural(checked, 'Checked {0} post: {1}.', 'Checked {0} posts: {1}.', found) : remaining || unreachable ? t('No posts could be checked.') : t('No posts need checking.');
  return [head, halted ? t('The Buffer check hit an error and stopped. Try again later.') : '',
    limited ? t('Buffer is limiting requests. Try again in a few minutes.') : '',
    remaining ? plural(remaining, '{0} post still waits for confirmation.', '{0} posts still wait for confirmation.') : '',
    unreachable ? plural(unreachable, 'TakeGrain cannot ask about {0} post. Check it by hand.', 'TakeGrain cannot ask about {0} posts. Check them by hand.') : ''].filter(Boolean).join(' ');
}
/** Why "Kiểm lại" did not start (the server's 409 codes): another writer has the publish plans right now. */
export const RECHECK_BUSY = {
  recheck_running: t('Another check is running. Wait for it to finish.'),
  publish_busy: t('Scheduled posts are being sent. Try again in a minute.'),
  studio_busy: t('A post is being saved. Try again in a few seconds.'),
  wrong_root: t('This copy of TakeGrain does not run from the folder that holds the posting plans, so it cannot check them.'),
};
/** What a post save is told while a "Kiểm lại" run has the plans (423, so the editor keeps the typed text). */
export const RECHECK_SAVE_REFUSED = t('TakeGrain is checking with Buffer. Save again when the check is done.');
/** The warning for one post, or null. A refused post shows the provider's own words; a hand-posted route is never "sent". */
export function postWarning(post, status = post?.status) {
  const issue = POST_WARNING[status];
  if (!issue) return null;
  if (status === 'failed' && post?.error) return { level: issue.level, message: post.error };
  if (status === 'not-sent' && post?.mode === 'manual') return { level: issue.level, message: t('This manual post is past its time and not marked as posted') };
  return issue;
}

// ---- One video: where it is. First match wins, read from the posts before the free-text video.json status, because
// the posts are what actually happened (a post approved or sent means the cut was approved). It reads each post's
// status, not its stored state, so the chip can never say "Đã lên lịch" while the line says the post went wrong.
// `stored` is the name feedback notes keep in the queue file and compare later, so it never changes with the language.
export const STAGES = {
  'da-dang': { stored: 'Đã đăng', label: t('Posted'), tone: 'done' },
  'len-lich': { stored: 'Đã lên lịch', label: t('Scheduled'), tone: 'active' },
  'cho-gui': { stored: 'Đã duyệt, chờ đăng', label: t('Approved, not posted'), tone: 'active' },
  'cho-xem': { stored: 'Chờ duyệt bản dựng', label: t('Render needs approval'), tone: 'held' },
  'cho-duyet-bai': { stored: 'Chờ duyệt bài đăng', label: t('Post needs approval'), tone: 'held' },
  'da-render': { stored: 'Đã render', label: t('Rendered'), tone: 'active' },
  giong: { stored: 'Có giọng', label: t('Voice ready'), tone: 'idle' },
  'kich-ban': { stored: 'Kịch bản', label: t('Script'), tone: 'idle' },
};
/** Rail order: what waits for the owner first, then what is moving, then what is done or not started. */
export const STAGE_ORDER = ['cho-xem', 'cho-duyet-bai', 'cho-gui', 'da-render', 'len-lich', 'da-dang', 'giong', 'kich-ban'];
export const REVIEW_STATUS = new Set(['candidate', 'review', 'vo-ready-candidate']);
export function videoStage({ posts = [], status, hasRender, hasVoice }, now = new Date()) {
  const seen = new Set(posts.map(p => p.status ?? postStatus(p, now)));
  const has = (...statuses) => statuses.some(s => seen.has(s));
  if (has('published')) return 'da-dang';
  // On a calendar and nothing known to be wrong with it (a sent post waiting for confirmation still counts).
  if (has('scheduled', 'unconfirmed')) return 'len-lich';
  // Approved, or sent and refused or held: the video is past its approvals even though nothing is on a calendar.
  if (has('approved', 'not-sent', 'queue-full', 'stuck', 'failed')) return 'cho-gui';
  if (hasRender && REVIEW_STATUS.has(status)) return 'cho-xem';
  if (has('draft')) return 'cho-duyet-bai';
  if (hasRender) return 'da-render';
  return hasVoice ? 'giong' : 'kich-ban';
}

// ---- One video: what the owner has to do. `line(n)` is the sentence, n = posts concerned; `detail` is what it means
// and what to do, shown with the sentence when a card's icon is hovered; `icon` is the PH UI icon key that stands for
// this to-do everywhere (owner 2026-11-11: each status has its own identifying icon). Keys are served by
// server/brand-icons.mjs `uiIconNames` and drawn by a `.ph-icon[data-icon]` rule in styles.css.
export const ACTIONS = {
  'plan-error': { label: t('Posting plan cannot be read'), tone: 'failed', icon: 'plan-error', line: () => t('Posting plan cannot be read'), detail: t('The file publish/publish-plan.json is broken. Fix it before you post again.') },
  'send-failed': { label: t('Posts that failed to send'), tone: 'failed', icon: 'failed', line: n => plural(n, '{0} post failed to send', '{0} posts failed to send'), detail: t('Open the video to see what went wrong with each post.') },
  stuck: { label: t('Posts still in Buffer'), tone: 'failed', icon: 'stuck', line: n => plural(n, '{0} late post still in Buffer', '{0} late posts still in Buffer'), detail: t('Buffer has the post but has not published it. Open the post to see Buffer’s reply.') },
  'not-sent': { label: t('Late posts'), tone: 'failed', icon: 'overdue', line: n => plural(n, '{0} late post, not posted', '{0} late posts, not posted'), detail: t('Approved, but not sent at the post time.') },
  'queue-full': { label: t('Posts waiting for room in Buffer'), tone: 'held', icon: 'queue-full', line: n => plural(n, '{0} post waiting for room in Buffer', '{0} posts waiting for room in Buffer'), detail: t('Buffer’s queue is full. Send again when there is room.') },
  'watch-render': { label: t('Approve the render'), tone: 'held', icon: 'watch-render', line: () => t('A render needs your approval'), detail: t('Watch the video, then note "Approve" or "Needs a fix".') },
  'approve-posts': { label: t('Approve posts'), tone: 'held', icon: 'approve-posts', line: n => plural(n, '{0} post needs your approval', '{0} posts need your approval'), detail: t('Read each caption, then approve it so it can be scheduled.') },
  question: { label: t('AI has a question'), tone: 'held', icon: 'question', line: () => t('AI has a question for you'), detail: t('Open the video’s feedback page to answer.') },
  'no-plan': { label: t('No posting plan yet'), tone: 'held', icon: 'no-plan', line: () => t('No posting plan yet'), detail: t('The master is ready, but no channel or post date is set.') },
  'campaign-ending': { label: t('Campaign ends soon'), tone: 'held', icon: 'campaign-ending', line: () => t('Campaign ends soon'), detail: t('This video still has posts missing in the campaign.') },
};
/** Posts sent and past their time that nobody asked the provider about: not an owner to-do, one "Kiểm lại" settles them. */
export const UNCONFIRMED = { tone: 'unknown', icon: 'unconfirmed', line: n => plural(n, '{0} post waiting for confirmation', '{0} posts waiting for confirmation'), detail: t('Sent to Buffer and past its time. Choose "Check again" to record the result.') };
/** Which post status files a post under which owner action. `unconfirmed` is not here: one "Kiểm lại" settles all of them. */
const POST_ACTION = { failed: 'send-failed', stuck: 'stuck', 'not-sent': 'not-sent', 'queue-full': 'queue-full', draft: 'approve-posts' };
/** The icon of a late or refused post on Lịch đăng: the icon of the owner action it is filed under, so a cause has one icon. */
export const POST_ICON = { ...Object.fromEntries(Object.entries(POST_ACTION).map(([status, action]) => [status, ACTIONS[action].icon])), unconfirmed: UNCONFIRMED.icon };

// The order of the owner actions (AI default, not owner-confirmed: docs/product/logic/status.md, open questions). It is the order of the icons on a video card (left to right), of the
// steps in a video's "Việc tiếp theo", and of the fallback line. This is the provisional order: things that went wrong,
// then things only you can approve, then the rest.
export const ACTION_ORDER = ['plan-error', 'send-failed', 'stuck', 'not-sent', 'queue-full', 'watch-render', 'approve-posts', 'question', 'no-plan', 'campaign-ending'];

/** Posts counted per owner action, plus `unconfirmed`. Rejected posts never count. */
export function postCounts(posts = [], now = new Date()) {
  const counts = {};
  for (const p of posts) {
    const status = p.status ?? postStatus(p, now);
    const key = status === 'unconfirmed' ? 'unconfirmed' : POST_ACTION[status];
    if (key) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
export const sortActions = ids => [...new Set(ids)].sort((a, b) => ACTION_ORDER.indexOf(a) - ACTION_ORDER.indexOf(b));

/**
 * The icons beside a card's chip (owner 2026-11-11): one mark per owner action, in `ACTION_ORDER`, each with its icon,
 * tone, number of posts and the sentence + detail its hover shows. Posts waiting for "Kiểm lại" add one neutral mark
 * at the end (AI default: shown beside the to-dos, not only when there is none). Nothing to do, nothing waiting: no mark.
 */
export function actionMarks(todos = [], counts = {}) {
  const marks = todos.filter(id => ACTIONS[id]).map(id => {
    const { icon, tone, line, detail } = ACTIONS[id], count = counts[id] ?? 1;
    return { id, icon, tone, count, text: line(count), detail };
  });
  if (counts.unconfirmed) marks.push({ id: 'unconfirmed', icon: UNCONFIRMED.icon, tone: UNCONFIRMED.tone, count: counts.unconfirmed, text: UNCONFIRMED.line(counts.unconfirmed), detail: UNCONFIRMED.detail });
  return marks;
}

/**
 * The same facts as one line of text, for a page that cannot draw the icons (the icon library is not there): the first
 * owner action with its cause and count; with no action, a neutral note when posts wait for "Kiểm lại"; otherwise nothing.
 */
export function actionLine(todos = [], counts = {}) {
  const [first, ...rest] = todos;
  if (first && ACTIONS[first]) {
    const all = todos.map(id => ACTIONS[id]?.line(counts[id] ?? 1)).filter(Boolean);
    return { action: first, text: all[0], tone: ACTIONS[first].tone, more: rest.length, all };
  }
  if (counts.unconfirmed) {
    const text = UNCONFIRMED.line(counts.unconfirmed);
    return { action: null, text, tone: UNCONFIRMED.tone, more: 0, all: [text] };
  }
  return null;
}
