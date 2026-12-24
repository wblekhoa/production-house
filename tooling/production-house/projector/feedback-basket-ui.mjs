// PH feedback basket, the DOM part (MF-PUB-045, owner 2026-11-11). One basket for the whole app: a note control that
// sits next to a post or a video, a small dialog for cards, and one bar that copies every note as one prompt for an AI.
// Rules and prompt text live in feedback-basket.mjs; this file only draws and stores.
// Where notes live (MF-PUB-051): once the server's queue answers, every note is saved in its file and the bar shows what
// the AI did with each one; this browser (localStorage) then keeps only a note that could not be saved, and sends it on
// the next visit. With no queue (an older server, a static copy) the basket stays in this browser, as in phase 1.
import { leadIcon, closeButton } from './ui-states.mjs';
import { FEEDBACK_KEY, NOTE_KINDS, NOTE_LIMIT, NOTE_STATES, NOTE_STATE_ORDER, noteState, waitsForAi, queueSummary, watchedFacts, feedbackEntry, feedbackPrompt, readFeedback, putEntry, changeLabel, titleOf } from './feedback-basket.mjs';
import { t, plural, dataText } from './i18n.mjs';

/** What to type for each kind: an example, never an instruction the owner has to follow. */
export const NOTE_HINTS = {
  move: t('For example: move to next Thursday, 10:00'),
  time: t('For example: change to 20:30'),
  approve: t('No text needed. Add instructions if you like.'),
  status: t('For example: this post is already live, the link is…'),
  fix: t('What needs fixing? For example: the text at 12 seconds is covered'),
  other: t('Write a note for AI'),
};
const kindLabel = (type, id) => (NOTE_KINDS[type] ?? []).find(k => k.id === id)?.label ?? id;
/** One line under a title in the basket list: where a post goes and when, or where a video lives. */
export function subjectLine(s) {
  if (s.type === 'post') return [s.channel, s.whenVn ? `${s.whenVn.slice(8, 10)}/${s.whenVn.slice(5, 7)} ${s.whenVn.slice(11)}` : t('no time set')].filter(Boolean).join(' · ');
  return [dataText(s.stage), s.ownerPath].filter(Boolean).join(' · ');
}

/** What moved since the owner wrote a note, in the owner's words. */
export function changedLine(e) {
  const changes = e.changed ?? [];
  if (!changes.length) return '';
  if (changes.some(c => c.field === 'missing')) return e.type === 'post' ? t('This post can no longer be found.') : t('This video can no longer be found.');
  return t('Changed since you wrote this: {0}.', changes.map(c => changeLabel(e.type, c).toLowerCase()).join(', '));
}
/** The ids the server needs to find a subject again; nothing else about it is sent. */
const idsOf = s => (s.type === 'post' ? { type: 'post', productionKey: s.postKey, routeId: s.routeId } : { type: 'video', productionKey: s.productionKey });
/** The server's own sentence when it refused with a reason (a full basket, a post that is gone); '' for anything else. */
const reasonOf = error => (error?.said && typeof error.message === 'string' ? dataText(error.message) : '');
/** `step` may be done now (this browser) or later (the server): run `then` either way, without a tick when it is done now. */
const after = (step, then) => (step instanceof Promise ? step.then(then) : then(step));

/**
 * `queue` = { load(), send(body) }, both resolving to the server's queue ({ notes }); null keeps the basket in this
 * browser. `studio` = a connected studio (see feedbackPrompt). `uuid` names each event sent to the queue.
 */
export function createFeedbackBasket({ document, storage = null, clipboard = globalThis.navigator?.clipboard, now = () => new Date(), onChange = () => {},
  queue = null, studio = false, uuid = () => globalThis.crypto.randomUUID() }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, onClick, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  let saved = null; try { saved = storage?.getItem(FEEDBACK_KEY); } catch { /* private window: the basket lasts this visit */ }
  // `local` = notes kept in this browser, `server` = notes in the queue file. A note in both places is shown from here
  // only while it is newer than the saved one (an edit that could not be saved).
  // `broken` = the queue is there but could not be read (a damaged or full file): said on the bar, never silent.
  let local = readFeedback(saved), server = [], online = false, broken = false, entries = local;
  const merge = () => { entries = [...server.filter(n => !local.some(e => e.key === n.key)), ...local]; };
  const find = key => entries.find(e => e.key === key) ?? null;
  const controls = new Set();

  // --- The bar: hidden while the basket is empty, one line otherwise.
  const bar = el('div', undefined, 'knowledge-basket feedback-bar'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', t('Notes for AI')); bar.hidden = true;
  const count = el('span', '', 'knowledge-basket-count'), say = el('span', '', 'knowledge-basket-say'); say.setAttribute('aria-live', 'polite');
  let sayTimer = null;
  const tell = (text, ms = 2400) => { say.textContent = text; listSay.textContent = text; clearTimeout(sayTimer); if (ms) sayTimer = setTimeout(() => { say.textContent = ''; listSay.textContent = ''; }, ms); };

  // --- The list dialog: every note, removable, with the same copy action.
  const list = el('dialog', undefined, 'ds-dialog feedback-dialog'); list.setAttribute('aria-labelledby', 'feedback-list-title');
  list.addEventListener('click', e => { if (e.target === list) list.close(); });
  const listTitle = el('h2', t('Notes for AI')); listTitle.id = 'feedback-list-title';
  const listHead = el('div', undefined, 'dialog-head'); listHead.append(listTitle, closeButton(document, () => list.close()));
  const LEAD = { local: t('Copy these and paste them to your AI. Each item includes the channel, post time, folder and starting command.'),
    queue: t('Notes are saved in the TakeGrain queue. Tell your AI "xử lý góp ý" (handle my notes), or copy and paste them.'),
    broken: t('The TakeGrain queue has an error, so new notes stay in this browser only. Copy them to your AI and ask it to check the queue file.') };
  const listLead = el('p', LEAD.local, 'feedback-lead');
  const rows = el('div', undefined, 'feedback-rows');
  const fallback = el('textarea', undefined, 'feedback-fallback'); fallback.readOnly = true; fallback.rows = 8; fallback.hidden = true; fallback.setAttribute('aria-label', t('Prompt for AI'));
  const listSay = el('span', '', 'knowledge-basket-say'); listSay.setAttribute('aria-live', 'polite');
  const listFoot = el('div', undefined, 'feedback-foot');
  list.append(listHead, listLead, rows, fallback, listFoot);

  // --- The note dialog: the same control, opened from a card.
  const noteDialog = el('dialog', undefined, 'ds-dialog feedback-dialog feedback-note-dialog'); noteDialog.setAttribute('aria-labelledby', 'feedback-note-title');
  noteDialog.addEventListener('click', e => { if (e.target === noteDialog) noteDialog.close(); });
  const noteTitle = el('h2', ''); noteTitle.id = 'feedback-note-title';
  const noteHead = el('div', undefined, 'dialog-head'); noteHead.append(noteTitle, closeButton(document, () => noteDialog.close()));
  const noteSlot = el('div');
  noteDialog.append(noteHead, noteSlot);

  const show = dialog => {
    if (!dialog.parentNode) document.body?.append(dialog);
    if (!dialog.open) { if (dialog.showModal) dialog.showModal(); else dialog.open = true; }
  };

  async function copyAll() {
    // Only what still waits for the AI: a note it answered is not sent again.
    const waiting = entries.filter(waitsForAi);
    fallback.hidden = true;
    if (!waiting.length) { tell(t('No notes are waiting for AI.')); return false; }
    const text = feedbackPrompt(waiting, { now: now(), studio });
    try { await clipboard.writeText(text); tell(plural(waiting.length, 'Copied {0} note. Paste it to your AI.', 'Copied {0} notes. Paste them to your AI.')); return true; }
    catch {
      // Clipboard blocked: show the prompt selected, so ⌘C still copies it.
      fallback.value = text; fallback.hidden = false; show(list); fallback.focus?.(); fallback.select?.(); fallback.scrollTop = 0;
      clearTimeout(sayTimer); say.textContent = ''; listSay.textContent = t('Your browser blocked copying. The text is selected, press ⌘C.');
      return false;
    }
  }

  let clearArmed = null;
  const clearButton = leadIcon(button(t('Clear all||notes'), () => {
    if (!clearArmed) { clearButton.textContent = t('Click again to clear'); clearArmed = setTimeout(() => { clearArmed = null; clearButton.textContent = t('Clear all||notes'); }, 3000); return; }
    clearTimeout(clearArmed); clearArmed = null; clearButton.textContent = t('Clear all||notes');
    after(remove(entries.map(e => e.key)), ok => { if (ok && list.open) list.close(); });
  }, 'button feedback-clear'), 'trash');
  bar.append(count, say, leadIcon(button(t('View||notes'), () => { fallback.hidden = true; show(list); refresh(); }), 'note'), leadIcon(button(t('Copy for AI'), copyAll, 'button primary'), 'copy'), clearButton);
  listFoot.append(listSay, leadIcon(button(t('Copy for AI'), copyAll, 'button primary'), 'copy'));

  function renderRows() {
    // Saved notes: what waits for the owner first, then what the AI finished, then what waits for the AI.
    const order = online ? [...entries].sort((a, b) => NOTE_STATE_ORDER.indexOf(noteState(a)) - NOTE_STATE_ORDER.indexOf(noteState(b))) : entries;
    const items = order.map(e => {
      const row = el('div', undefined, 'feedback-row-item'), text = el('div', undefined, 'feedback-row-text');
      const state = noteState(e), handled = state === 'handled';
      row.dataset.state = state;
      const top = el('div', undefined, 'feedback-row-top'); top.append(el('span', kindLabel(e.type, e.kind), 'feedback-row-kind'), el('strong', titleOf(e.subject)));
      if (online) { const chip = el('span', NOTE_STATES[state].label, 'ph-status'); chip.dataset.tone = NOTE_STATES[state].tone; top.append(chip); }
      text.append(top, el('small', `${e.type === 'post' ? t('Post||note') : 'Video'} · ${subjectLine(e.subject)}`));
      if (e.text) text.append(el('p', e.text));
      if (e.report) text.append(el('p', `AI: ${e.report}`, 'feedback-row-report'));
      if (changedLine(e)) text.append(el('small', changedLine(e), 'feedback-row-changed'));
      const drop = leadIcon(button(handled ? t('Done||note') : t('Remove||note'), () => after(remove([e.key]), () => { if (!entries.length && list.open) list.close(); }), 'button'), handled ? 'check' : 'trash');
      drop.setAttribute('aria-label', handled ? t('Done, remove note: {0}', titleOf(e.subject)) : t('Remove note: {0}', titleOf(e.subject)));
      row.append(text, drop);
      return row;
    });
    rows.replaceChildren(...items);
  }

  // Another PH tab may have added notes since this one loaded: take the stored list as the base before every change.
  const reload = () => { try { const raw = storage?.getItem(FEEDBACK_KEY); if (typeof raw === 'string') { local = readFeedback(raw); merge(); } } catch { /* keep this visit's list */ } };
  const prune = () => { for (const c of [...controls]) if (c.node.isConnected === false) controls.delete(c); };

  function sync({ save = true } = {}) {
    if (save) store();
    bar.hidden = entries.length === 0;
    if (entries.length) count.textContent = broken ? t('Notes: {0} · queue error', queueSummary(entries)) : t('Notes: {0}', queueSummary(entries));
    listLead.textContent = broken ? LEAD.broken : online ? LEAD.queue : LEAD.local;
    count.title = entries.map(e => `${kindLabel(e.type, e.kind)}: ${titleOf(e.subject)}`).join(' · ');
    renderRows();
    prune(); for (const c of controls) c.refresh();
    const keys = new Set(entries.map(e => e.key));
    for (const n of document.querySelectorAll?.('[data-feedback-key]') ?? []) n.dataset.noted = String(keys.has(n.dataset.feedbackKey));
    onChange(entries.length);
  }

  // --- The queue. `adopt` takes the server's answer as the saved list; a note of this browser stays only while it is
  // newer than the saved one for the same subject.
  const adopt = view => {
    online = true; broken = false; server = Array.isArray(view?.notes) ? view.notes : [];
    reload(); local = local.filter(e => !server.some(n => n.key === e.key && n.at >= e.at));
    merge(); sync();
  };
  const tried = new Set(); // notes of this browser offered to the queue on this visit (one try each)
  /**
   * One note as the queue takes it: ids, the note, and what the owner had on screen when writing it (`written`: the
   * time and the watched facts), so a note saved later is still compared with that moment. The event id is made once
   * per note and kept with it, so a retry of a send whose answer was lost adds nothing.
   */
  const noteBody = e => ({ op: 'note', eventId: (e.eventId ??= uuid()), ...idsOf(e.subject), kind: e.kind, text: e.text, written: { at: e.at, ...watchedFacts(e.subject) } });
  const store = () => { try { storage?.setItem(FEEDBACK_KEY, JSON.stringify(local)); } catch { /* not saved; still works for this visit */ } };
  async function refresh() {
    if (!queue) return false;
    // No route at all (an older server) keeps the basket in this browser, quietly; a route that fails is said.
    try { adopt(await queue.load()); } catch (error) { if (error?.status >= 500 && !broken) { broken = true; sync({ save: false }); } return false; }
    for (const e of local.filter(e => !tried.has(`${e.key}|${e.at}`))) {
      tried.add(`${e.key}|${e.at}`);
      const body = noteBody(e); store(); // the event id is kept before the send
      try { adopt(await queue.send(body)); } catch { /* stays in this browser, still copyable */ }
    }
    return true;
  }
  /** Why the last save was refused, in the server's words; '' when it gave none. */
  let refusal = '';
  /** Keep one note: in the queue when it answers, else in this browser. True when it is kept where it should be. */
  function save(subject, entry) {
    const keepHere = () => { reload(); local = putEntry(local, entry); merge(); sync(); };
    refusal = '';
    if (!online) { keepHere(); return true; }
    tried.add(`${entry.key}|${entry.at}`);
    return queue.send(noteBody(entry))
      .then(view => { adopt(view); return true; }, error => { refusal = reasonOf(error); keepHere(); return false; });
  }
  /** Remove notes by subject key, here and in the queue. A note of this browser goes only once the queue let its saved one go. */
  function remove(keys) {
    const forget = () => { reload(); local = local.filter(e => !keys.includes(e.key)); store(); };
    const ids = server.filter(n => keys.includes(n.key)).map(n => n.id);
    if (!ids.length) { forget(); merge(); sync(); return true; }
    return queue.send({ op: 'drop', eventId: uuid(), notes: ids })
      .then(view => { forget(); adopt(view); return true; }, error => { tell(reasonOf(error) || t('Could not remove it from the queue. Try again.'), 4000); return false; });
  }

  /** The control next to one subject. `onDone` runs after a note is added or removed (a dialog closes itself there). */
  function noteControl(subject, { heading = true, onDone = null } = {}) {
    const kinds = NOTE_KINDS[subject.type] ?? [];
    const node = el('section', undefined, 'feedback-note');
    const state = el('small', '', 'feedback-note-state');
    if (heading) { const head = el('div', undefined, 'feedback-note-head'); head.append(el('h3', t('Note for AI')), state); node.append(head); }
    const pills = el('div', undefined, 'feedback-kinds'); pills.setAttribute('role', 'group'); pills.setAttribute('aria-label', t('Note type'));
    const area = el('textarea'); area.rows = 3; area.maxLength = NOTE_LIMIT; area.setAttribute('aria-label', t('Note for AI about: {0}', titleOf(subject)));
    const warn = el('span', '', 'feedback-note-say'); warn.setAttribute('role', 'status');
    const reply = el('p', '', 'feedback-note-reply'); reply.hidden = true;
    let kind = find(subject.key)?.kind ?? 'other';
    const kindButtons = kinds.map(k => {
      const b = button(k.label, () => { kind = k.id; paint(); area.focus?.(); }, 'button feedback-kind'); b.title = k.does;
      b.dataset.kind = k.id; return b;
    });
    pills.append(...kindButtons);
    const paint = () => { for (const b of kindButtons) b.setAttribute('aria-pressed', String(b.dataset.kind === kind)); area.placeholder = NOTE_HINTS[kind] ?? ''; warn.textContent = ''; };
    const add = leadIcon(button(t('Add note'), () => {
      const entry = feedbackEntry(subject, kind, area.value, now());
      if (!entry) { warn.textContent = t('Write a note before adding it.'); area.focus?.(); return; }
      const kept = save(subject, entry);
      if (kept instanceof Promise) add.disabled = true;
      after(kept, ok => {
        add.disabled = false;
        if (!ok) { warn.textContent = t('{0} Your note is kept in this browser.', refusal || t('Could not save to the queue.')); return; }
        tell(online ? t('Saved to the queue.') : t('Note added.')); onDone?.();
      });
    }, 'button primary'), 'plus');
    const drop = leadIcon(button(t('Remove note'), () => after(remove([subject.key]), ok => { if (ok) onDone?.(); }), 'button'), 'trash');
    const actions = el('div', undefined, 'feedback-note-actions'); actions.append(add, drop, warn);
    if (!heading) actions.append(state);
    node.append(reply, pills, area, actions);
    // `shown` is the note this control last drew. When the basket's note for this subject changes somewhere else
    // (another control, the list, "Xóa hết"), the control follows it; text being typed for the same note stays.
    let shown;
    const refresh = () => {
      const mine = find(subject.key), stamp = mine ? `${mine.kind}|${mine.at}|${mine.text}` : '';
      if (stamp !== shown) { shown = stamp; area.value = mine?.text ?? ''; kind = mine?.kind ?? 'other'; paint(); }
      add.textContent = mine ? t('Update||note') : t('Add note'); drop.hidden = !mine;
      state.textContent = mine ? plural(entries.length, '{1} · {0} note', '{1} · {0} notes', online ? NOTE_STATES[noteState(mine)].label : t('Added||note')) : '';
      // The AI's answer to this note (what it did, or what it asks), next to the note it answers.
      reply.textContent = mine?.report ? `AI: ${mine.report}` : ''; reply.hidden = !mine?.report; reply.dataset.state = mine ? noteState(mine) : '';
    };
    refresh();
    prune(); controls.add({ node, refresh });
    return node;
  }

  /** Open the note dialog for one subject (used by video cards). */
  function openNote(subject) {
    noteTitle.textContent = titleOf(subject);
    noteSlot.replaceChildren(el('p', `${subject.type === 'post' ? t('Post||note') : 'Video'} · ${subjectLine(subject)}`, 'feedback-lead'), noteControl(subject, { onDone: () => noteDialog.close() }));
    show(noteDialog);
    noteSlot.querySelector?.('textarea')?.focus();
  }

  globalThis.addEventListener?.('storage', e => { if (e.key === (storage?.key?.(FEEDBACK_KEY) ?? FEEDBACK_KEY)) { reload(); sync({ save: false }); } });
  // The AI answers while PH is in the background: read the queue again when the owner comes back to the window.
  if (queue) globalThis.addEventListener?.('focus', () => { refresh(); });
  sync({ save: false });
  const ready = refresh();
  return { bar, noteControl, openNote, copyAll, refresh, ready, has: key => Boolean(find(key)), count: () => entries.length, entries: () => [...entries] };
}
