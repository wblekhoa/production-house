// Edit and approve one post inside the PH post detail (decision 2026-11-10: Media Studio merged into PH).
// Live PH only: workspace-app passes this to the calendar; the exported web calendar never loads it, so it stays read-only.
// Every write goes through Media Studio's publish routes that PH hosts (MF-PUB-043): the publish lib checks the revision,
// lint, approval snapshot and provider lock; this module adds no write rule of its own.

// Vietnam wall time (+07) <-> ISO, same contract as tooling/publish/studio-ui/model.js (localInput / localIso).
export function localInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}
export function localIso(local) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return '';
  const d = new Date(local + ':00+07:00');
  return Number.isNaN(d.getTime()) || localInput(d.toISOString()) !== local ? '' : d.toISOString();
}

// What the owner may do with a post right now, mirroring checkStudioAction in tooling/publish/lib/studio-post.mjs. Not yet
// mirrored: since 2026-11-11 the tool also accepts a schedule-only save on an approved post not yet sent (MF-PUB-052); PH has no control for it.
export function editState(post) {
  if (!post) return { kind: 'missing' };
  if (post.publishStatus === 'posted' || post.postedAt) return { kind: 'locked', reason: 'Bài đã đăng được giữ nguyên để lưu lịch sử.' };
  if (post.providerPostId || ['scheduled', 'pending', 'sent'].includes(post.providerStatusLatest?.status)) {
    return { kind: 'locked', reason: 'Bài đã gửi sang Buffer nên nội dung giữ nguyên. Bài còn chờ trên Buffer thì dời giờ được ở mục "Dời lịch".' };
  }
  if (post.approval === 'approved' || post.publishStatus === 'queued') return { kind: 'approved' };
  return { kind: 'draft' };
}

export function createPostEditor({ document, fetcher = globalThis.fetch }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const action = (label, fn, variant = 'secondary') => {
    const b = el('button', undefined, 'schedule-detail-action'); b.type = 'button'; b.dataset.variant = variant;
    b.append(el('span', label)); b.addEventListener('click', fn); return b;
  };
  const getJson = async (url, init) => {
    const res = await fetcher(url, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Không đọc được kế hoạch đăng.'), { status: res.status });
    return data;
  };

  // The calendar rebuilds the detail after a write (onSaved), so the result message is handed to the new editor of that post.
  const handover = new Map();

  // p: a calendar post (key = production digest, routeId). onSaved: re-read the calendar after a write; without it the editor reloads itself.
  return function editPost(p, { onSaved = null } = {}) {
    const noteKey = `${p.key}|${p.routeId}`;
    const block = el('section', undefined, 'schedule-detail-block schedule-editor');
    const head = el('div', undefined, 'schedule-detail-block-head');
    head.append(el('h3', 'Sửa và duyệt'));
    const body = el('div', undefined, 'schedule-editor-body');
    const feedback = el('p', handover.get(noteKey) ?? '', 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    handover.delete(noteKey);
    block.append(head, body, feedback);
    body.append(el('p', 'Đang đọc kế hoạch đăng…', 'ph-card-hint'));
    let project = null;

    async function load() {
      try {
        if (!project) project = (await getJson('/__production-house/publish-project?' + new URLSearchParams({ id: p.key }))).project;
        const studio = await getJson('/api/studio?' + new URLSearchParams({ project }));
        render(studio.posts.find(x => x.routeId === p.routeId || x.selector === p.routeId));
      } catch (error) {
        body.replaceChildren(el('p', error.message, 'ph-hovercard-warning'));
      }
    }

    function render(post) {
      const state = editState(post);
      if (state.kind === 'missing') { body.replaceChildren(el('p', 'Không tìm thấy bài này trong kế hoạch đăng. Hãy tải lại PH.', 'ph-hovercard-warning')); return; }
      const fields = [];
      const field = (label, input) => { const wrap = el('label', undefined, 'schedule-editor-field'); wrap.append(el('span', label, 'schedule-meta'), input); fields.push(wrap); return input; };
      const editable = state.kind === 'draft';
      const title = post.hasTitle ? field('Tiêu đề', el('input')) : null;
      if (title) title.value = post.title || '';
      const caption = field(post.bodyLabel || 'Caption', el('textarea')); caption.rows = 8; caption.value = post.bodyText || '';
      const tags = field('Hashtag', el('input')); tags.value = post.hashtags || '';
      const when = field('Giờ đăng (giờ Việt Nam)', el('input')); when.type = 'datetime-local'; when.value = localInput(post.schedule);
      const whenStart = when.value; // like the old studio: a caption-only save leaves the stored time untouched
      for (const input of [title, caption, tags, when].filter(Boolean)) input.readOnly = !editable;

      const notes = [];
      for (const t of post.lint?.errors ?? []) notes.push(el('p', t, 'ph-hovercard-warning'));
      for (const t of post.lint?.warnings ?? []) notes.push(el('p', t, 'ph-card-hint'));
      if (state.kind === 'locked') notes.unshift(el('p', state.reason, 'ph-card-hint'));
      if (state.kind === 'approved') notes.unshift(el('p', 'Đã duyệt. Mở lại bản nháp nếu cần sửa; bài sẽ cần duyệt lại.', 'ph-card-hint'));

      const buttons = el('div', undefined, 'schedule-detail-copy');
      let busy = false, dirty = false;
      delete block.dataset.dirty; // set on the first keystroke: a "Kiểm lại" re-read never rebuilds the page over unsaved text
      const send = async (kind, extra = {}) => {
        if (busy) return;
        busy = true; for (const b of buttons.children) b.disabled = true;
        feedback.textContent = kind === 'approve' ? 'Đang duyệt…' : kind === 'reopen' ? 'Đang mở lại…' : 'Đang lưu…';
        try {
          const result = await getJson('/api/studio/action?' + new URLSearchParams({ project }), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ selector: post.selector, action: kind, baseRevision: post.revision, origin: 'owner', ...extra }) });
          feedback.textContent = result.artifactWarning || (kind === 'approve' ? 'Đã duyệt. Bài sẽ được gửi theo lịch.' : kind === 'reopen' ? 'Đã mở lại bản nháp.' : 'Đã lưu.');
          if (onSaved) { handover.set(noteKey, feedback.textContent); onSaved(); } else await load();
        } catch (error) {
          feedback.textContent = error.message;
          if (error.status === 409) await load(); // someone else changed the post: show the fresh version
        } finally { busy = false; for (const b of buttons.children) b.disabled = false; sync(); }
      };
      const save = action('Lưu thay đổi', () => {
        const schedule = when.value ? localIso(when.value) : '';
        if (when.value && !schedule) { feedback.textContent = 'Giờ đăng không hợp lệ.'; return; }
        send('save', { bodyText: caption.value, hashtags: tags.value, ...(when.value !== whenStart ? { schedule } : {}), ...(title ? { title: title.value } : {}) });
      }, 'primary');
      const approve = action('Duyệt bài', () => send('approve'), dirty ? 'secondary' : 'primary');
      const reopen = action('Mở lại bản nháp', () => send('reopen'));
      const sync = () => { if (editable) { save.disabled = !dirty; approve.disabled = dirty; approve.dataset.variant = dirty ? 'secondary' : 'primary'; } };
      if (editable) {
        for (const input of [title, caption, tags, when].filter(Boolean)) input.addEventListener('input', () => { dirty = true; block.dataset.dirty = 'true'; sync(); });
        buttons.append(save, approve);
      } else if (state.kind === 'approved') buttons.append(reopen);
      sync();
      body.replaceChildren(...fields, ...notes, ...(buttons.children.length ? [buttons] : []));
    }

    load();
    return block;
  };
}
