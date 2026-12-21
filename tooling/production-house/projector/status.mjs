// One publish vocabulary for PH (MF-STA-001…, owner 2026-11-11 "Cả PH một bộ từ"): what one post is doing, where a video
// is, and what the owner has to do about it. Tất cả video, Lịch đăng and a video's Tổng quan all read these tables, so a
// state has one label and one colour everywhere. Pure (no node imports): the server and the browser share this file.
// Everything is derived when read; nothing is stored (owner 2026-10-29: keep the status fields, no new enum).
//
// Tones (the .ph-status dot): done = finished · active = moving without the owner · held = waits for the owner ·
// failed = went wrong · unknown = PH cannot tell yet · idle = nothing happening.

/** A post this long past its time counts as late (the publish LaunchAgent runs every 15 minutes). */
export const OVERDUE_GRACE_MS = 30 * 60 * 1000;

// ---- One post.
export const POST_STATUS = {
  published: { label: 'Đã đăng', tone: 'done' },
  scheduled: { label: 'Đã lên lịch', tone: 'active' },
  approved: { label: 'Đã duyệt, chưa gửi', tone: 'active' },
  draft: { label: 'Chờ duyệt bài đăng', tone: 'held' },
  // Sent to the provider and past its time, but PH has not asked the provider since: usually already live.
  unconfirmed: { label: 'Chờ xác nhận đã đăng', tone: 'unknown' },
  // The provider refused it because its queue of scheduled posts is full (Buffer keeps 10): not an error in the post.
  'queue-full': { label: 'Chờ chỗ trên Buffer', tone: 'held' },
  // Approved, past its time, never sent (or a hand-posted route nobody marked as posted).
  'not-sent': { label: 'Quá giờ hẹn, chưa đăng', tone: 'failed' },
  // Asked after its time and the provider still holds it.
  stuck: { label: 'Quá giờ hẹn, Buffer chưa đăng', tone: 'failed' },
  failed: { label: 'Gửi lỗi', tone: 'failed' },
  rejected: { label: 'Đã loại', tone: 'idle' },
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
  approved: { label: 'Đã duyệt', tone: 'done' },
  pending: { label: 'Chờ duyệt bài đăng', tone: 'held' },
  rejected: { label: 'Đã loại', tone: 'failed' },
};

/** What Lịch đăng says about a late or refused post. `warn` asks the owner; `note` is for the record. */
export const POST_WARNING = {
  failed: { level: 'warn', message: 'Gửi lỗi' },
  stuck: { level: 'warn', message: 'Đã hỏi lại sau giờ hẹn, Buffer vẫn chưa đăng bài này' },
  'queue-full': { level: 'warn', message: 'Buffer đã đủ số bài hẹn. Gửi lại khi có chỗ trống.' },
  'not-sent': { level: 'warn', message: 'Đã duyệt nhưng tới giờ hẹn vẫn chưa gửi đi' },
  unconfirmed: { level: 'note', message: 'Đã gửi lên Buffer và đã qua giờ hẹn. Bấm "Kiểm lại" để hỏi Buffer và ghi nhận.' },
};

/** The line beside the "Kiểm lại" button (MF-STA-006): how many posts wait for it. */
export const recheckLine = n => `${n} bài đã gửi lên Buffer và đã qua giờ hẹn, chưa biết đã đăng chưa.`;
/**
 * What one "Kiểm lại" click found, in posts: published = Buffer says it is out · stuck = Buffer still holds it ·
 * failed = Buffer reports an error · unanswered = could not be asked · remaining = can still be asked after this click ·
 * unreachable = PH cannot ask (its route id names no single post) · halted = the tool broke and the run stopped.
 */
export function recheckSummary({ checked = 0, published = 0, stuck = 0, failed = 0, unanswered = 0, remaining = 0, unreachable = 0, limited = false, halted = false } = {}) {
  const found = [[published, 'đã đăng'], [stuck, 'Buffer chưa đăng'], [failed, 'gửi lỗi'], [unanswered, 'chưa hỏi được']]
    .filter(([n]) => n).map(([n, words]) => `${n} ${words}`).join(', ');
  const head = checked ? `Đã kiểm ${checked} bài: ${found}.` : remaining || unreachable ? 'Chưa kiểm được bài nào.' : 'Không có bài nào cần kiểm.';
  return [head, halted ? 'Công cụ hỏi Buffer gặp lỗi nên đã dừng, thử lại sau.' : '',
    limited ? 'Buffer đang giới hạn số lần hỏi, thử lại sau ít phút.' : '',
    remaining ? `Còn ${remaining} bài chờ xác nhận.` : '',
    unreachable ? `${unreachable} bài PH không tự hỏi được, cần kiểm bằng tay.` : ''].filter(Boolean).join(' ');
}
/** Why "Kiểm lại" did not start (the server's 409 codes): another writer has the publish plans right now. */
export const RECHECK_BUSY = {
  recheck_running: 'Đang có một lượt kiểm khác, chờ lượt đó xong.',
  publish_busy: 'Hệ thống đang gửi bài theo lịch. Thử lại sau một phút.',
  studio_busy: 'Đang lưu một bài đăng. Thử lại sau vài giây.',
  wrong_root: 'Bản PH này không chạy từ thư mục chứa kế hoạch đăng nên không kiểm được ở đây.',
};
/** What a post save is told while a "Kiểm lại" run has the plans (423, so the editor keeps the typed text). */
export const RECHECK_SAVE_REFUSED = 'Đang kiểm lại với Buffer. Lưu lại sau khi kiểm xong.';
/** The warning for one post, or null. A refused post shows the provider's own words; a hand-posted route is never "sent". */
export function postWarning(post, status = post?.status) {
  const issue = POST_WARNING[status];
  if (!issue) return null;
  if (status === 'failed' && post?.error) return { level: issue.level, message: post.error };
  if (status === 'not-sent' && post?.mode === 'manual') return { level: issue.level, message: 'Bài đăng tay đã qua giờ hẹn, chưa ghi nhận đã đăng' };
  return issue;
}

// ---- One video: where it is. First match wins, read from the posts before the free-text video.json status, because
// the posts are what actually happened (a post approved or sent means the cut was approved). It reads each post's
// status, not its stored state, so the chip can never say "Đã lên lịch" while the line says the post went wrong.
export const STAGES = {
  'da-dang': { label: 'Đã đăng', tone: 'done' },
  'len-lich': { label: 'Đã lên lịch', tone: 'active' },
  'cho-gui': { label: 'Đã duyệt, chờ đăng', tone: 'active' },
  'cho-xem': { label: 'Chờ duyệt bản dựng', tone: 'held' },
  'cho-duyet-bai': { label: 'Chờ duyệt bài đăng', tone: 'held' },
  'da-render': { label: 'Đã render', tone: 'active' },
  giong: { label: 'Có giọng', tone: 'idle' },
  'kich-ban': { label: 'Kịch bản', tone: 'idle' },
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
  'plan-error': { label: 'Kế hoạch đăng không đọc được', tone: 'failed', icon: 'plan-error', line: () => 'Kế hoạch đăng không đọc được', detail: 'Tệp publish/publish-plan.json bị lỗi, cần sửa trước khi đăng tiếp.' },
  'send-failed': { label: 'Bài gửi lỗi', tone: 'failed', icon: 'failed', line: n => `${n} bài gửi lỗi`, detail: 'Mở video để xem lỗi của từng bài.' },
  stuck: { label: 'Bài Buffer chưa đăng', tone: 'failed', icon: 'stuck', line: n => `${n} bài quá giờ hẹn, Buffer chưa đăng`, detail: 'Buffer đã nhận nhưng vẫn giữ bài, mở bài để xem Buffer trả lời gì.' },
  'not-sent': { label: 'Bài quá giờ hẹn, chưa đăng', tone: 'failed', icon: 'overdue', line: n => `${n} bài quá giờ hẹn, chưa đăng`, detail: 'Đã duyệt nhưng tới giờ hẹn vẫn chưa gửi đi.' },
  'queue-full': { label: 'Bài chờ chỗ trên Buffer', tone: 'held', icon: 'queue-full', line: n => `${n} bài chờ chỗ trên Buffer`, detail: 'Buffer đã đủ số bài hẹn, gửi lại khi có chỗ trống.' },
  'watch-render': { label: 'Duyệt bản dựng', tone: 'held', icon: 'watch-render', line: () => 'Bản dựng chờ bạn duyệt', detail: 'Xem video rồi ghi "Duyệt được" hoặc "Cần sửa".' },
  'approve-posts': { label: 'Duyệt bài đăng', tone: 'held', icon: 'approve-posts', line: n => `${n} bài đăng chờ bạn duyệt`, detail: 'Đọc caption của từng bài rồi duyệt để lên lịch.' },
  question: { label: 'AI đang hỏi', tone: 'held', icon: 'question', line: () => 'AI đang hỏi bạn', detail: 'Mở mục Trao đổi của video để trả lời.' },
  'no-plan': { label: 'Chưa có kế hoạch đăng', tone: 'held', icon: 'no-plan', line: () => 'Chưa có kế hoạch đăng', detail: 'Video đã có bản master nhưng chưa xếp kênh và ngày đăng.' },
  'campaign-ending': { label: 'Campaign sắp hết hạn', tone: 'held', icon: 'campaign-ending', line: () => 'Campaign sắp hết hạn', detail: 'Video này còn thiếu bài trong campaign.' },
};
/** Posts sent and past their time that nobody asked the provider about: not an owner to-do, one "Kiểm lại" settles them. */
export const UNCONFIRMED = { tone: 'unknown', icon: 'unconfirmed', line: n => `${n} bài chờ xác nhận đã đăng`, detail: 'Đã gửi lên Buffer và đã qua giờ hẹn, bấm "Kiểm lại" để ghi nhận.' };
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
