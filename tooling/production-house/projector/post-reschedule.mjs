// "Dời lịch" (MF-PUB-052, owner 2026-11-11: "tôi có thể chủ động sửa lịch đăng khi cần, không cần tốn tài nguyên AI").
// A post already queued in Buffer is locked in the editor (the publish tool refuses a save), so its time could only be
// moved by asking an AI to run `publish:reschedule`. This block lets the owner do it: pick a new time, one click, and the
// PH server runs that same command (read Buffer, edit, read back, then the plan). Since 2026-11-11 (owner form) the
// command sends Buffer the new time only, so the copy and video in Buffer stay as they are. The server still moves a post
// only while the plan's copy matches the approval (text and route always; the video file only when the approval recorded
// it): a plan that drifted from what waits in Buffer is shown to the owner before anything moves.
// The rules below are shared: the page uses them to show or lock the control, the server uses them to refuse.
// No `node:` import here: the browser loads this file.
import { dataText, locale, t } from './i18n.mjs';
import { localInput, localIso } from './post-editor.mjs';

/** A post due this soon may already be leaving Buffer, and a new time this close may be missed: neither is moved. */
export const MOVE_LEAD_MS = 5 * 60_000;
const YEAR_MS = 366 * 24 * 3600_000;

/** What the owner is told, by code. The server sends the English; the page shows it in the chosen language. */
export const MOVE_SAY = {
  invalid_input: 'That move request is not valid. Reload TakeGrain and try again.',
  not_found: 'This post is no longer in the posting plan. Reload TakeGrain.',
  not_queued: 'Only posts waiting in Buffer can be moved. For a draft, change the time under "Edit and approve".',
  not_buffer: 'This post is not in Buffer, so it cannot be moved here.',
  not_approved: 'This post needs approval again. Approve it, then move it.',
  copy_changed: 'The text or video in the plan is not what you approved, so TakeGrain stopped. Check the post and approve it again before you move it.',
  frozen: 'This video is frozen, so TakeGrain does not move its posts.',
  too_close: 'This post is due now or past its time, so it can no longer be moved.',
  bad_time: 'That new time is not valid.',
  past_time: 'The new time must be at least 5 minutes from now.',
  same_time: 'The post already has that time.',
  stale_view: 'The post time was changed somewhere else. Reload TakeGrain, then move it.',
  wrong_root: 'This is a test copy of TakeGrain, not the main studio, so posts cannot be moved here.',
  failed: 'The post was not moved and keeps its time. Try again later.',
  refused: 'Buffer refused the new time. The post keeps its time.',
  tool_refused: 'The move stopped before it reached Buffer. The post keeps its time.',
  uncertain: 'Buffer may or may not have moved the post. The plan in TakeGrain has not changed. Check the time in Buffer before you try again.',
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
  const shortWhen = iso => new Date(iso).toLocaleString(locale, { timeZone, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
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
      if (reason) { const head = el('div', undefined, 'schedule-detail-block-head'); head.append(el('h3', t('Move post'))); done.append(head, el('p', t(reason), 'ph-card-hint')); }
      const result = el('p', said, 'schedule-detail-feedback'); result.setAttribute('role', 'status');
      done.append(result); return done;
    }
    const block = el('section', undefined, 'schedule-detail-block post-move');
    const head = el('div', undefined, 'schedule-detail-block-head'); head.append(el('h3', t('Move post')));
    const field = el('label', undefined, 'schedule-editor-field');
    const input = el('input'); input.type = 'datetime-local'; input.value = localInput(p.schedule);
    input.min = localInput(new Date(now() + MOVE_LEAD_MS + 60_000).toISOString());
    field.append(el('span', t('New post time (Vietnam time)'), 'schedule-meta'), input);
    const plan = el('p', t('This post is waiting in Buffer. Moving it changes the time in Buffer first, then in the plan. The text and video stay the same.'), 'ph-card-hint');
    const buttons = el('div', undefined, 'schedule-detail-copy');
    const run = el('button', undefined, 'schedule-detail-action'); run.type = 'button'; run.dataset.variant = 'primary';
    run.append(el('span', t('Move post'))); buttons.append(run);
    const feedback = el('p', said, 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    block.append(head, field, plan, buttons, feedback);

    let busy = false;
    const target = () => { const iso = input.value ? localIso(input.value) : ''; return iso ? moveTarget(p, iso, now()) : { code: 'bad_time' }; };
    const sync = () => {
      const next = target();
      run.disabled = busy || !next.at;
      // Say the move in words before the click: the old time, the new time, and a time that cannot be used.
      if (next.at) plan.textContent = t('From {0} to {1} (Vietnam time). Buffer changes first, then the plan. The text and video stay the same.', shortWhen(p.schedule), shortWhen(next.at));
      else if (next.code !== 'same_time') plan.textContent = t(MOVE_SAY[next.code]);
    };
    input.addEventListener('input', () => { feedback.textContent = ''; sync(); });
    run.addEventListener('click', async () => {
      const next = target();
      if (busy || !next.at) return;
      busy = true; input.readOnly = true; sync(); feedback.textContent = t('Moving it in Buffer…');
      let moved = false;
      try {
        await send({ productionKey: p.key, routeId: p.routeId, from: p.schedule, at: next.at });
        moved = true;
        feedback.textContent = t('Moved to {0}, in Buffer and in the plan.', shortWhen(next.at));
      } catch (error) {
        // The server's sentence in the chosen language; the tool's own words (English) follow in brackets when it sent them.
        feedback.textContent = error?.said ? `${dataText(error.message)}${error.detail ? ` (${error.detail})` : ''}` : t('The post was not moved. Check that TakeGrain is still running, then try again.');
      } finally { busy = false; input.readOnly = false; sync(); }
      // The move is done whatever the page does next: a failed re-read must never read as a failed move.
      if (moved && onMoved) { handover.set(id, { text: feedback.textContent, at: now() }); try { await onMoved(); } catch { handover.delete(id); } }
    });
    run.disabled = true;
    return block;
  };
}
