// "Dời lịch" (MF-PUB-052, owner 2026-11-11: "tôi có thể chủ động sửa lịch đăng khi cần, không cần tốn tài nguyên AI").
// A post already queued in Buffer is locked in the editor (the publish tool refuses a save), so its time could only be
// moved by asking an AI to run `publish:reschedule`. This block lets the owner do it: pick a new time, one click, and the
// PH server runs that same command (read Buffer, edit, read back, then the plan). Since 2026-11-11 (owner form) the
// command sends Buffer the new time only, so the copy and video in Buffer stay as they are. The server still moves a post
// only while the plan's copy matches the approval (text and route always; the video file only when the approval recorded
// it): a plan that drifted from what waits in Buffer is shown to the owner before anything moves.
// The rules below are shared: the page uses them to show or lock the control, the server uses them to refuse.
// No `node:` import here: the browser loads this file.
import { localInput, localIso } from './post-editor.mjs';

/** A post due this soon may already be leaving Buffer, and a new time this close may be missed: neither is moved. */
export const MOVE_LEAD_MS = 5 * 60_000;
const YEAR_MS = 366 * 24 * 3600_000;

/** What the owner is told, by code. The server sends these words; the page shows them as they are. */
export const MOVE_SAY = {
  invalid_input: 'Yêu cầu dời lịch không hợp lệ. Tải lại PH rồi thử lại.',
  not_found: 'Không tìm thấy bài này trong kế hoạch đăng. Tải lại PH.',
  not_queued: 'Chỉ dời được bài đang chờ trên Buffer. Bài nháp thì sửa giờ ở mục "Sửa và duyệt".',
  not_buffer: 'Bài này không nằm trên Buffer nên không dời được ở đây.',
  not_approved: 'Bài này trong kế hoạch đang chờ duyệt lại nên chưa dời ở đây được. Duyệt lại bài rồi dời.',
  copy_changed: 'Nội dung hoặc video của bài trong kế hoạch đã khác bản bạn duyệt, nên PH dừng lại. Xem lại bài rồi duyệt lại trước khi dời.',
  frozen: 'Video này thuộc phần đã đóng băng, PH không dời lịch.',
  too_close: 'Bài sắp tới giờ đăng hoặc đã qua giờ, không dời được nữa.',
  bad_time: 'Giờ đăng mới không hợp lệ.',
  past_time: 'Giờ đăng mới phải cách hiện tại ít nhất 5 phút.',
  same_time: 'Giờ mới trùng giờ hiện tại của bài.',
  stale_view: 'Giờ đăng của bài đã đổi ở nơi khác. Tải lại PH rồi dời.',
  wrong_root: 'Bản PH này là bản thử, không phải bản chính của studio, nên không dời lịch ở đây.',
  failed: 'Chưa dời được, lịch giữ nguyên. Thử lại sau.',
  refused: 'Buffer không nhận giờ mới. Lịch giữ nguyên.',
  tool_refused: 'Lệnh dời lịch dừng trước khi gọi Buffer. Lịch giữ nguyên.',
  uncertain: 'Chưa chắc Buffer đã dời hay chưa, còn kế hoạch trong PH thì chưa đổi. Mở Buffer xem giờ của bài này trước khi thử lại.',
};

/** Why this post cannot be moved here (a code of MOVE_SAY), or null. `post` is PH's own read of the plan. */
export function moveBlock(post, now) {
  if (!post) return 'not_found';
  if (post.state !== 'scheduled' || !post.providerPostId) return 'not_queued';
  if (post.provider !== 'buffer') return 'not_buffer';
  // The move sends Buffer the time only, but a post whose approval was reopened is under review: it waits for that first.
  if (post.approval !== 'approved') return 'not_approved';
  const due = Date.parse(post.schedule ?? '');
  if (Number.isNaN(due) || due - now <= MOVE_LEAD_MS) return 'too_close';
  return null;
}

/** The new time, checked: `{ at }` (ISO, UTC) or `{ code }`. `at` must be a full UTC ISO time, as `localIso` writes it. */
export function moveTarget(post, at, now) {
  const t = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(at) ? Date.parse(at) : NaN;
  if (Number.isNaN(t) || t - now > YEAR_MS) return { code: 'bad_time' };
  if (t - now <= MOVE_LEAD_MS) return { code: 'past_time' };
  if (t === Date.parse(post?.schedule ?? '')) return { code: 'same_time' };
  return { at: new Date(t).toISOString() };
}

/**
 * The control. `send(body)` posts to the server and resolves with its answer, or rejects with the server's words in
 * `error.message`. Returns `(post, { onMoved }) => element | null`: null when the post cannot be moved, so the detail
 * shows nothing rather than a dead control.
 */
export function createPostReschedule({ document, send, now = () => Date.now(), timeZone = 'Asia/Ho_Chi_Minh' }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const shortWhen = iso => new Date(iso).toLocaleString('vi-VN', { timeZone, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  // The page rebuilds the detail after a move (onMoved), so the result is handed to the new control of that post.
  // Only for a short while: a result picked up minutes later, on another visit, would read as fresh news.
  const handover = new Map(), HANDOVER_MS = 20_000;

  return function movePost(p, { onMoved = null } = {}) {
    const id = `${p.key}|${p.routeId}`;
    const kept = handover.get(id); handover.delete(id);
    const said = kept && now() - kept.at <= HANDOVER_MS ? kept.text : '';
    const why = moveBlock(p, now());
    if (why) {
      // A Buffer post that waits for a new approval gets the reason instead of a missing control; other posts get nothing.
      const reason = why === 'not_approved' && p.state === 'scheduled' && p.provider === 'buffer' ? MOVE_SAY.not_approved : '';
      if (!said && !reason) return null;
      const done = el('section', undefined, 'schedule-detail-block post-move');
      if (reason) { const head = el('div', undefined, 'schedule-detail-block-head'); head.append(el('h3', 'Dời lịch')); done.append(head, el('p', reason, 'ph-card-hint')); }
      const result = el('p', said, 'schedule-detail-feedback'); result.setAttribute('role', 'status');
      done.append(result); return done;
    }
    const block = el('section', undefined, 'schedule-detail-block post-move');
    const head = el('div', undefined, 'schedule-detail-block-head'); head.append(el('h3', 'Dời lịch'));
    const field = el('label', undefined, 'schedule-editor-field');
    const input = el('input'); input.type = 'datetime-local'; input.value = localInput(p.schedule);
    input.min = localInput(new Date(now() + MOVE_LEAD_MS + 60_000).toISOString());
    field.append(el('span', 'Giờ đăng mới (giờ Việt Nam)', 'schedule-meta'), input);
    const plan = el('p', 'Bài đang chờ trên Buffer. Dời ở đây sẽ đổi giờ trên Buffer trước, xong mới lưu vào kế hoạch. Chỉ đổi giờ, chữ và video trên Buffer giữ nguyên.', 'ph-card-hint');
    const buttons = el('div', undefined, 'schedule-detail-copy');
    const run = el('button', undefined, 'schedule-detail-action'); run.type = 'button'; run.dataset.variant = 'primary';
    run.append(el('span', 'Dời lịch')); buttons.append(run);
    const feedback = el('p', said, 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    block.append(head, field, plan, buttons, feedback);

    let busy = false;
    const target = () => { const iso = input.value ? localIso(input.value) : ''; return iso ? moveTarget(p, iso, now()) : { code: 'bad_time' }; };
    const sync = () => {
      const t = target();
      run.disabled = busy || !t.at;
      // Say the move in words before the click: the old time, the new time, and a time that cannot be used.
      if (t.at) plan.textContent = `Từ ${shortWhen(p.schedule)} sang ${shortWhen(t.at)} (giờ Việt Nam). Buffer đổi trước, kế hoạch lưu sau. Chỉ đổi giờ, chữ và video trên Buffer giữ nguyên.`;
      else if (t.code !== 'same_time') plan.textContent = MOVE_SAY[t.code];
    };
    input.addEventListener('input', () => { feedback.textContent = ''; sync(); });
    run.addEventListener('click', async () => {
      const t = target();
      if (busy || !t.at) return;
      busy = true; input.readOnly = true; sync(); feedback.textContent = 'Đang dời trên Buffer…';
      let moved = false;
      try {
        await send({ productionKey: p.key, routeId: p.routeId, from: p.schedule, at: t.at });
        moved = true;
        feedback.textContent = `Đã dời sang ${shortWhen(t.at)}, trên Buffer và trong kế hoạch.`;
      } catch (error) {
        // The server's sentence as it is; the tool's own words (English) follow in brackets when it sent them.
        feedback.textContent = error?.said ? `${error.message}${error.detail ? ` (${error.detail})` : ''}` : 'Chưa dời được. Kiểm tra PH còn chạy rồi thử lại.';
      } finally { busy = false; input.readOnly = false; sync(); }
      // The move is done whatever the page does next: a failed re-read must never read as a failed move.
      if (moved && onMoved) { handover.set(id, { text: feedback.textContent, at: now() }); try { await onMoved(); } catch { handover.delete(id); } }
    });
    run.disabled = true;
    return block;
  };
}
