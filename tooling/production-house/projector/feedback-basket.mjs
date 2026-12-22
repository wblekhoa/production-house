// PH feedback basket (MF-PUB-045, owner 2026-11-11): notes on posts and videos, gathered in one basket and copied as one
// prompt for an AI agent. This module is the logic only: pure functions, no DOM and no storage access. The UI
// (feedback-basket-ui.mjs) owns both. Phase 2 (MF-PUB-051): the same notes are saved in a queue file the AI reads
// (workspace/feedback-queue.mjs); the note states, the "changed since the note" rule and the prompt text stay here.

export const FEEDBACK_KEY = 'ph-feedback-basket';
export const NOTE_LIMIT = 600;
export const REPORT_LIMIT = 600;

/** Where a saved note stands. `local` = only in this browser (the queue could not be reached). Tones as in status.mjs. */
export const NOTE_STATES = {
  open: { label: 'Chờ AI', tone: 'active' },
  handled: { label: 'AI đã xử lý', tone: 'done' },
  'needs-owner': { label: 'AI cần bạn', tone: 'held' },
  local: { label: 'Chưa lưu vào hàng đợi', tone: 'unknown' },
};
/** List order: what waits for the owner first, then what the AI finished, then what waits for the AI. */
export const NOTE_STATE_ORDER = ['needs-owner', 'handled', 'open', 'local'];
export const noteState = e => (e?.state in NOTE_STATES ? e.state : e?.id ? 'open' : 'local');
/** Only these notes go to the AI: saved and not answered yet, or still in the browser. */
export const waitsForAi = e => ['open', 'local'].includes(noteState(e));

/**
 * The facts compared between the moment a note was written and now (MF-PUB-051). A "Duyệt được" note covers what the
 * owner saw: where the post stood, when it goes out, which cut and which words; for a video, its stage and its render.
 */
const WATCHED = {
  post: [['state', 'Trạng thái'], ['approval', 'Duyệt'], ['when', 'Giờ đăng'], ['variant', 'Bản'], ['mode', 'Kiểu đăng'], ['copy', 'Nội dung bài']],
  video: [['stage', 'Giai đoạn'], ['render', 'Bản dựng']],
};
/** Compared but never printed: a fingerprint or a file time says nothing to a reader. */
const QUIET = new Set(['copy', 'render']);
export const watchedFields = type => (WATCHED[type] ?? []).map(([f]) => f);
/** The watched facts a subject actually carries, as strings. A fact the page did not have is left out, never sent as "". */
export const watchedFacts = s => Object.fromEntries(watchedFields(s?.type).filter(f => s[f] !== undefined && s[f] !== null).map(f => [f, String(s[f])]));
/** A short fingerprint of a text (FNV-1a), to notice that words changed without storing them twice. "" for no text. */
export function fingerprint(text) {
  const t = String(text ?? '').trim();
  if (!t) return '';
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
/**
 * What changed about a subject since its note was written. `then` = the facts at that moment (a fact it does not carry
 * is not compared: an older note knows fewer facts); `now` = the same subject read again, or null when the video or the
 * post no longer exists. Returns [{ field, label, from, to }]; empty = nothing the note depends on has moved.
 */
export function subjectChanges(then, now) {
  if (!now) return [{ field: 'missing', label: 'Không còn tìm thấy', from: then?.title ?? '', to: '' }];
  // A time is compared as a moment: the same instant written another way ("…00Z", "…00.000Z") is not a change, and a
  // text that is not a time counts as no time.
  const fact = (f, v) => { const text = String(v ?? ''); if (f !== 'when') return text; const t = Date.parse(text); return Number.isNaN(t) ? '' : String(t); };
  return (WATCHED[then?.type] ?? []).filter(([f]) => then[f] !== undefined && then[f] !== null && fact(f, then[f]) !== fact(f, now[f]))
    .map(([field, label]) => (QUIET.has(field) ? { field, label, from: '', to: '', quiet: true } : { field, label, from: String(then[field] ?? ''), to: String(now[field] ?? '') }));
}

// TODO(human): how careful the AI must be with a saved note whose subject changed after it was written.
// 'stop' = do nothing, ask the owner again · 'warn' = act, but read the change first · 'ok' = the change does not matter.
// This is the provisional rule: a saved "Duyệt được" never survives a change; a subject that is gone always stops;
// every other kind only warns.
export function staleRule(kind, changes = []) {
  if (!changes.length) return 'ok';
  if (kind === 'approve' || changes.some(c => c.field === 'missing')) return 'stop';
  return 'warn';
}

/** "2 chờ AI · 1 AI cần bạn": the bar's count once notes are saved in the queue; a plain number while they are not. */
export function queueSummary(entries) {
  if (!entries.some(e => e.id)) return `${entries.length}`;
  const n = state => entries.filter(e => noteState(e) === state).length;
  return [['open', 'chờ AI'], ['needs-owner', 'AI cần bạn'], ['handled', 'AI đã xử lý'], ['local', 'chưa lưu']]
    .filter(([state]) => n(state)).map(([state, words]) => `${n(state)} ${words}`).join(' · ');
}

/** Quick kinds per subject type: Vietnamese label + what the AI should do with it. */
export const NOTE_KINDS = {
  post: [
    { id: 'move', label: 'Dời lịch', does: 'Dời bài này sang thời điểm ghi trong góp ý, theo luật đăng bài.' },
    { id: 'time', label: 'Đổi giờ', does: 'Đổi giờ đăng của bài này theo góp ý, giữ nguyên ngày nếu góp ý không nói khác.' },
    { id: 'approve', label: 'Duyệt được', does: 'Duyệt bài này (góp ý này chính là sự đồng ý của chủ).' },
    { id: 'status', label: 'Sai trạng thái', does: 'Trạng thái bài đang sai; kiểm tra thực tế rồi sửa trạng thái.' },
    { id: 'other', label: 'Khác', does: 'Làm theo nội dung góp ý.' },
  ],
  video: [
    { id: 'approve', label: 'Duyệt được', does: 'Video này được duyệt (góp ý này chính là sự đồng ý của chủ).' },
    { id: 'status', label: 'Sai trạng thái', does: 'Trạng thái video đang sai; kiểm tra thực tế rồi sửa.' },
    { id: 'fix', label: 'Cần sửa', does: 'Sửa video theo góp ý.' },
    { id: 'other', label: 'Khác', does: 'Làm theo nội dung góp ý.' },
  ],
};
const kindOf = (type, id) => (NOTE_KINDS[type] ?? []).find(k => k.id === id) ?? null;

/** Vietnam time (UTC+7, no DST) as "YYYY-MM-DD HH:mm", independent of the machine's time zone. */
const vnTime = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t + 7 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : ''; };

/** Facts the AI needs about a post, only from data PH already has. */
export function postSubject(p) {
  return {
    type: 'post', key: `post:${p.key}|${p.routeId}`, title: p.title || 'Bài đăng', channel: p.channel ?? '', routeId: p.routeId ?? '', state: p.state ?? '',
    approval: p.approval ?? '', when: p.when ?? '', whenVn: p.when ? vnTime(p.when) : '', variant: p.variant ?? '', mode: p.mode ?? '', url: p.url ?? '', postKey: p.key ?? '', folder: p.productionId ?? '',
    // Only when the page has the words: a post object without a caption must not read as "the words are gone".
    ...(typeof p.caption === 'string' ? { copy: fingerprint(p.caption) } : {}),
  };
}
/** Facts the AI needs about a video (a catalog row). */
export function videoSubject(v, stageLabel = '') {
  return {
    type: 'video', key: `video:${v.key}`, title: v.title || v.ownerPath || v.key, ownerPath: v.ownerPath ?? '', stage: stageLabel || v.stage || '',
    series: v.series ?? '', episode: v.episode ?? null, productionKey: v.key ?? '',
    // The render file's time, when the row knows it (null = no render yet).
    ...(v.renderTime !== undefined ? { render: v.renderTime ? String(Math.round(v.renderTime)) : '' } : {}),
  };
}

/** One note per subject. Null when the note is invalid (unknown kind, or empty text on anything but "approve"). */
export function feedbackEntry(subject, kind, text, now = new Date()) {
  if (!kindOf(subject?.type, kind)) return null;
  const clean = String(text ?? '').trim().slice(0, NOTE_LIMIT);
  if (!clean && kind !== 'approve') return null;
  return { key: subject.key, type: subject.type, kind, text: clean, subject, at: now.toISOString() };
}

/** Parse the stored basket defensively: bad JSON or odd entries give an empty / shorter list, never a throw. */
export function readFeedback(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(e => e && typeof e.key === 'string' && e.subject && typeof e.subject.title === 'string' && kindOf(e.type, e.kind) && typeof e.text === 'string') : [];
  } catch { return []; }
}

/** A new list holding `entry`; a note on a subject already in the list replaces it in place. An invalid (null) entry changes nothing. */
export function putEntry(entries, entry) {
  if (!entry) return [...entries];
  return entries.some(e => e.key === entry.key) ? entries.map(e => (e.key === entry.key ? entry : e)) : [...entries, entry];
}

/** A new list without the entry for `key`. */
export function dropEntry(entries, key) {
  return entries.filter(e => e.key !== key);
}

/** Lines only a saved note has: its id (to report back) and what moved since the owner wrote it. */
function queueLines(e) {
  if (!e.id) return [];
  const lines = [`- Mã góp ý: ${e.id}`], changes = e.changed ?? [];
  if (changes.length) {
    lines.push(`- Đã đổi từ lúc chủ ghi: ${changes.map(c => (c.field === 'missing' || c.quiet ? c.label : `${c.label}: ${c.from || 'trống'} → ${c.to || 'trống'}`)).join('; ')}`);
    lines.push(staleRule(e.kind, changes) === 'stop'
      ? `- DỪNG mục này: không làm gì. Báo lại bằng \`--ask ${e.id}\` kèm điều đã đổi, để chủ quyết lại.`
      : '- Đọc kỹ điều đã đổi trước khi làm; góp ý không còn khớp thì dừng và hỏi chủ.');
  }
  return lines;
}
// Without a studio PH only reads publish-plan.json: it has no command that approves, moves or sends a post of that plan.
// Those posts are not in the channel store ("Quản lý kênh"), so a prompt that points there would make a second post.
const LOCAL_DOES = {
  post: { move: 'Dời bài này sang thời điểm ghi trong góp ý.', approve: 'Chủ đồng ý với bài này. AI không tự ghi duyệt.', status: 'Trạng thái bài có thể sai. Kiểm tra thực tế rồi báo chủ.' },
  video: { approve: 'Chủ đồng ý với bản video này. Chưa phải đồng ý cho đăng.' },
};
function localPostStart(kind, { folder, routeId }) {
  const entry = `mục \`routeId: ${routeId || '<route>'}\` trong \`${folder || '<thư mục video>'}/publish/publish-plan.json\``;
  if (kind === 'move' || kind === 'time') return `sửa \`schedule\` của ${entry}, giữ nguyên các trường khác. Bài đã duyệt hoặc đã gửi thì dừng và hỏi chủ.`;
  if (kind === 'approve') return `đối chiếu ${entry} với góp ý, không sửa \`approval\`. Báo chủ chỗ còn lệch. Muốn đặt lịch từ máy này, chủ lập bài trong Quản lý kênh.`;
  if (kind === 'status') return `kiểm bài thật trên kênh, đối chiếu với ${entry}, rồi báo chủ chỗ lệch.`;
  return null;
}
const doesOf = (e, k, studio) => (!studio && LOCAL_DOES[e.type][e.kind]) || k.does;
function postBlock(e, i, studio) {
  const s = e.subject, k = kindOf('post', e.kind);
  const lines = [`## ${i}. Bài đăng: ${s.title}`, ...queueLines(e), `- Loại góp ý: ${k.label}`, `- Việc cần làm: ${doesOf(e, k, studio)}`];
  if (e.text) lines.push(`- Góp ý của chủ: ${e.text}`);
  lines.push(`- Kênh: ${s.channel}`, `- Route: ${s.routeId}`, `- Trạng thái: ${s.state || 'không rõ'} · duyệt: ${s.approval || 'không rõ'}`,
    `- Giờ đăng: ${s.when ? `${s.when} (giờ VN ${s.whenVn})` : 'chưa có'}`, `- Bản: ${[s.variant, s.mode].filter(Boolean).join(' · ') || 'không rõ'}`);
  if (s.url) lines.push(`- Link bài đã đăng: ${s.url}`);
  lines.push(`- Khóa video trong PH (production key): ${s.postKey}`);
  if (s.folder) lines.push(`- Thư mục video: ${s.folder}`);
  if (!studio) {
    const start = localPostStart(e.kind, s);
    if (start) lines.push(`- Bắt đầu từ: ${start}`);
    return lines.join('\n');
  }
  const folder = s.folder || '<thư mục video>', route = s.routeId || '<route>';
  if (e.kind === 'move' || e.kind === 'time') lines.push(`- Bắt đầu từ: \`npm run publish:reschedule -- ${folder} --post ${route} --at <giờ mới, ISO +07:00>\` (chạy thử trước, thêm \`--live\` sau khi kết quả đọc đúng); luật đăng bài ở \`shared/publishing/posting-rules.json\`. Sau khi đổi, đọc lại lịch trên Buffer.`);
  else if (e.kind === 'approve') lines.push(`- Bắt đầu từ: \`npm run publish:approve -- ${folder} --post ${route}\` (chỉ bài này, không dùng \`--all\`).`);
  else if (e.kind === 'status') lines.push(`- Bắt đầu từ: kiểm bài thật trên kênh, rồi \`npm run publish:mark-posted -- ${folder} --post ${route} --url <link bài>\`. \`npm run publish:check-manual\` (không \`--write\`) chỉ để xem danh sách bài đăng tay tới hạn; nó quét cả studio.`);
  return lines.join('\n');
}
function videoBlock(e, i, studio) {
  const s = e.subject, k = kindOf('video', e.kind);
  const lines = [`## ${i}. Video: ${s.title}`, ...queueLines(e), `- Loại góp ý: ${k.label}`, `- Việc cần làm: ${doesOf(e, k, studio)}`];
  if (e.text) lines.push(`- Góp ý của chủ: ${e.text}`);
  lines.push(`- Thư mục: ${s.ownerPath}`, `- Giai đoạn: ${s.stage || 'không rõ'}`, `- Series: ${s.series || 'không có'}${s.episode !== null && s.episode !== undefined ? ` · tập ${s.episode}` : ''}`,
    `- Khóa production: ${s.productionKey}`);
  if (!studio) {
    const verify = `\`node ph.mjs verify --production ${s.ownerPath}\``;
    if (e.kind === 'fix') lines.push(`- Bắt đầu từ: ${verify}, rồi sửa theo góp ý.`);
    else if (e.kind === 'approve') lines.push(`- Phạm vi: chủ duyệt bản video này, chưa phải duyệt từng bài đăng. Xem việc đang chờ bằng ${verify}.`);
    else if (e.kind === 'status') lines.push(`- Bắt đầu từ: ${verify} để xem trạng thái hiện tại, rồi sửa \`status\` trong \`${s.ownerPath}/video.json\` nếu sai.`);
    return lines.join('\n');
  }
  if (e.kind === 'fix') lines.push(`- Bắt đầu từ: \`node tooling/production-house/cli.mjs verify --production ${s.ownerPath}\`, rồi làm theo hướng dẫn riêng của dạng video này.`);
  else if (e.kind === 'approve') lines.push(`- Phạm vi: chủ duyệt bản video này, chưa phải duyệt từng bài đăng. Xem việc đang chờ bằng \`node tooling/production-house/cli.mjs verify --production ${s.ownerPath}\`; không chạy \`publish:approve --all\`. Cần duyệt bài đăng nào thì hỏi chủ.`);
  else if (e.kind === 'status') lines.push(`- Bắt đầu từ: \`node tooling/production-house/cli.mjs verify --production ${s.ownerPath}\` để xem trạng thái hiện tại. Bài đã đăng thì ghi bằng \`npm run publish:mark-posted -- ${s.ownerPath} --post <route> --url <link bài>\`, từng bài một.`);
  return lines.join('\n');
}

/** How the AI reports back on saved notes. One owner for these words: the CLI prints them, the copied prompt carries them. */
export const REPORT_COMMAND = 'node tooling/production-house/cli.mjs feedback';
const LOCAL_REPORT_COMMAND = 'node ph.mjs feedback';
/**
 * One plain-text prompt for the AI. Stable order: posts by time, then videos by title. Notes saved in the queue carry
 * their id, what changed since they were written, and the commands that report the result back to PH.
 * `studio` = a connected studio, which has its own publishing commands; without it the text names this app's only.
 */
export function feedbackPrompt(entries, { now = new Date(), studio = false } = {}) {
  const posts = entries.filter(e => e.type === 'post').sort((a, b) => (a.subject.when || '9').localeCompare(b.subject.when || '9') || a.key.localeCompare(b.key));
  const videos = entries.filter(e => e.type === 'video').sort((a, b) => a.subject.title.localeCompare(b.subject.title, 'vi') || a.key.localeCompare(b.key));
  const report = studio ? REPORT_COMMAND : LOCAL_REPORT_COMMAND;
  const head = studio ? [
    `Xử lý từng góp ý dưới đây trong repo media-forge (lấy lúc ${vnTime(now.toISOString())} giờ VN). Báo lại từng mục: đã làm gì, lệnh nào, kết quả.`,
    '',
    'Quy tắc:',
    '- Không đăng bài và không tốn tiền khi chưa có sự đồng ý của chủ đã ghi trong góp ý.',
    '- "Duyệt được" trong góp ý chính là sự đồng ý của chủ, chỉ cho đúng mục đó.',
    '- Sau mọi thay đổi lịch, đọc lại Buffer để chắc lịch đúng.',
    '- Việc nào chưa rõ hoặc cần quyết định của chủ: dừng mục đó và hỏi.',
  ] : [
    `Xử lý từng góp ý dưới đây trong Production House trên máy này (lấy lúc ${vnTime(now.toISOString())} giờ VN). Chạy lệnh từ thư mục ứng dụng. Đường dẫn \`projects/…\` tính từ thư mục dữ liệu, xem dòng \`data\` của \`node ph.mjs doctor --check\`. Báo lại từng mục: đã làm gì, lệnh nào, kết quả.`,
    '',
    'Quy tắc:',
    '- Không đăng bài, không duyệt thay chủ, không gửi lịch lên kênh, không tốn tiền. Chỉ sửa giờ trong tệp kế hoạch khi góp ý yêu cầu.',
    '- Kế hoạch đăng của video là một tệp riêng, tách với bài trong Quản lý kênh. Không tạo bản nháp trùng ở đó.',
    '- "Duyệt được" trong góp ý là sự đồng ý của chủ cho đúng mục đó, không phải lệnh đăng.',
    '- Sau mọi thay đổi, đọc lại tệp vừa sửa.',
    '- Việc nào chưa rõ hoặc cần quyết định của chủ: dừng mục đó và hỏi.',
  ];
  const saved = entries.some(e => e.id);
  if (saved) head.push(
    '- Góp ý được lưu từ trước, có thể đã cũ. Mục ghi "DỪNG" thì không làm.',
    `- Xong mục nào, báo lại mục đó: \`${report} --done <mã> --note "<đã làm gì, kết quả>"\`. Cần chủ quyết: \`${report} --ask <mã> --note "<câu hỏi>"\`.`,
    studio ? '- Báo `--done` không tự làm việc gì: với "Duyệt được" phải chạy lệnh duyệt trước rồi mới báo.'
      : '- Báo `--done` không tự làm việc gì. Bài đăng "Duyệt được" còn chờ chủ lập lịch: báo bằng `--ask`.',
  );
  const blocks = [...posts, ...videos].map((e, i) => (e.type === 'post' ? postBlock(e, i + 1, studio) : videoBlock(e, i + 1, studio)));
  return `${[...head, '', ...blocks.flatMap(b => [b, ''])].join('\n').trimEnd()}\n`;
}
