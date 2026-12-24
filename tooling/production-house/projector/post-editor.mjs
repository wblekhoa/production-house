// Edit and approve one post inside the PH post detail (decision 2026-11-10: Media Studio merged into PH).
// Live PH only: workspace-app passes this to the calendar; the exported web calendar never loads it, so it stays read-only.
// Every write goes through Media Studio's publish routes that PH hosts (MF-PUB-043): the publish lib checks the revision,
// lint, approval snapshot and provider lock; this module adds no write rule of its own.

import { dataText, t } from './i18n.mjs';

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
  if (post.publishStatus === 'posted' || post.postedAt) return { kind: 'locked', reason: t('This post is out. It stays as it is, for the record.') };
  if (post.providerPostId || ['scheduled', 'pending', 'sent'].includes(post.providerStatusLatest?.status)) {
    return { kind: 'locked', reason: t('This post is in Buffer, so its text is locked. While it still waits there, you can change its time under "Move post".') };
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
    if (!res.ok) throw Object.assign(new Error(dataText(data.error) || t('Could not read the posting plan.')), { status: res.status });
    return data;
  };

  // The calendar rebuilds the detail after a write (onSaved), so the result message is handed to the new editor of that post.
  const handover = new Map();

  // p: a calendar post (key = production digest, routeId). onSaved: re-read the calendar after a write; without it the editor reloads itself.
  return function editPost(p, { onSaved = null } = {}) {
    const noteKey = `${p.key}|${p.routeId}`;
    const block = el('section', undefined, 'schedule-detail-block schedule-editor');
    const head = el('div', undefined, 'schedule-detail-block-head');
    head.append(el('h3', t('Edit and approve')));
    const body = el('div', undefined, 'schedule-editor-body');
    const feedback = el('p', handover.get(noteKey) ?? '', 'schedule-detail-feedback'); feedback.setAttribute('role', 'status');
    handover.delete(noteKey);
    block.append(head, body, feedback);
    body.append(el('p', t('Loading the posting plan…'), 'ph-card-hint'));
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
      if (state.kind === 'missing') { body.replaceChildren(el('p', t('This post is not in the posting plan. Reload TakeGrain.'), 'ph-hovercard-warning')); return; }
      const fields = [];
      const field = (label, input) => { const wrap = el('label', undefined, 'schedule-editor-field'); wrap.append(el('span', label, 'schedule-meta'), input); fields.push(wrap); return input; };
      const editable = state.kind === 'draft';
      const title = post.hasTitle ? field(t('Title'), el('input')) : null;
      if (title) title.value = post.title || '';
      const caption = field(dataText(post.bodyLabel) || 'Caption', el('textarea')); caption.rows = 8; caption.value = post.bodyText || '';
      const tags = field(t('Hashtags'), el('input')); tags.value = post.hashtags || '';
      const when = field(t('Post time (Vietnam time)'), el('input')); when.type = 'datetime-local'; when.value = localInput(post.schedule);
      const whenStart = when.value; // like the old studio: a caption-only save leaves the stored time untouched
      for (const input of [title, caption, tags, when].filter(Boolean)) input.readOnly = !editable;

      const notes = [];
      for (const issue of post.lint?.errors ?? []) notes.push(el('p', dataText(issue), 'ph-hovercard-warning'));
      for (const issue of post.lint?.warnings ?? []) notes.push(el('p', dataText(issue), 'ph-card-hint'));
      if (state.kind === 'locked') notes.unshift(el('p', state.reason, 'ph-card-hint'));
      if (state.kind === 'approved') notes.unshift(el('p', t('Approved. Reopen the draft to edit it; it will need approval again.'), 'ph-card-hint'));

      const buttons = el('div', undefined, 'schedule-detail-copy');
      let busy = false, dirty = false;
      delete block.dataset.dirty; // set on the first keystroke: a "Kiểm lại" re-read never rebuilds the page over unsaved text
      const send = async (kind, extra = {}) => {
        if (busy) return;
        busy = true; for (const b of buttons.children) b.disabled = true;
        feedback.textContent = kind === 'approve' ? t('Approving…') : kind === 'reopen' ? t('Reopening…') : t('Saving…');
        try {
          const result = await getJson('/api/studio/action?' + new URLSearchParams({ project }), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ selector: post.selector, action: kind, baseRevision: post.revision, origin: 'owner', ...extra }) });
          feedback.textContent = dataText(result.artifactWarning) || (kind === 'approve' ? t('Approved. The post will go out on schedule.') : kind === 'reopen' ? t('Draft reopened.') : t('Saved.'));
          if (onSaved) { handover.set(noteKey, feedback.textContent); onSaved(); } else await load();
        } catch (error) {
          feedback.textContent = error.message;
          if (error.status === 409) await load(); // someone else changed the post: show the fresh version
        } finally { busy = false; for (const b of buttons.children) b.disabled = false; sync(); }
      };
      const save = action(t('Save changes'), () => {
        const schedule = when.value ? localIso(when.value) : '';
        if (when.value && !schedule) { feedback.textContent = t('That post time is not valid.'); return; }
        send('save', { bodyText: caption.value, hashtags: tags.value, ...(when.value !== whenStart ? { schedule } : {}), ...(title ? { title: title.value } : {}) });
      }, 'primary');
      const approve = action(t('Approve post'), () => send('approve'), dirty ? 'secondary' : 'primary');
      const reopen = action(t('Reopen draft'), () => send('reopen'));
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
