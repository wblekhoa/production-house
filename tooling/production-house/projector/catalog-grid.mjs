// "Tất cả video" grid (MF-CAT-011…, owner 2026-11-11 layout A): one group per series with a progress line, a cover card per
// video, rail filters by axis. Data comes from /__production-house/catalog-view; this file only filters and draws.
// Owner: "Cố gắng tối giản, tránh rườm rà UXUI" → a card shows cover, title, stage and, beside the stage, one icon per
// thing the owner has to do (MF-STA-004). Labels, tones, icons and the rail order come from status.mjs.
import { platformNames } from './schedule-calendar.mjs';
import { STAGE_ORDER } from './status.mjs';
import { metricRow } from './ui-states.mjs';
import { bothWays, dataText, plural, t } from './i18n.mjs';

const ACCOUNT_NAMES = {};
export const channelKey = c => `${c.platform}|${c.account}`;
export const channelLabel = c => `${platformNames[c.platform] ?? c.platform} · ${ACCOUNT_NAMES[c.account] ?? c.account}`;

/** Rail axes in screen order: [id, legend, entries [[value, label]], values-of(video)]. Empty axes are hidden by the page. */
export function catalogAxes(view) {
  const vids = view?.videos ?? [];
  const seen = (fn) => [...new Set(vids.flatMap(fn))];
  const channels = new Map(vids.flatMap(v => v.channels.map(c => [channelKey(c), channelLabel(c)])));
  return [
    ['todo', t('Your to-dos'), Object.entries(view.todoKinds).filter(([k]) => view.todos[k]).map(([k, label]) => [k, dataText(label)]), v => v.todos],
    ['series', 'Series', view.series.map(s => [s.id, s.id === 'le' ? dataText(s.title) : s.title]), v => [v.series]],
    ['format', t('Video type'), Object.entries(view.formats).filter(([k]) => seen(v => [v.format]).includes(k)).map(([k, label]) => [k, dataText(label)]), v => [v.format]],
    ['channel', t('Channel||axis'), [...channels].sort((a, b) => a[1].localeCompare(b[1], 'vi')).concat(vids.some(v => !v.channels.length) ? [['none', t('No channel yet')]] : []),
      v => (v.channels.length ? v.channels.map(channelKey) : ['none'])],
    ['stage', t('Stage||axis'), STAGE_ORDER.filter(s => seen(v => [v.stage]).includes(s)).map(s => [s, dataText(view.stages[s].label)]), v => [v.stage]],
    ['project', t('Project'), seen(v => [v.project ?? '']).filter(Boolean).sort().map(p => [p, p]), v => [v.project]],
    ['campaign', 'Campaign', view.campaigns.map(c => [c.id, c.status === 'proposed' ? t('{0} (needs approval)', c.title) : c.title]),
      v => view.campaigns.filter(c => c.videos.includes(v.key)).map(c => c.id)],
  ];
}

const fold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
/** Videos matching every axis with a selection (any value inside one axis) and the search words (accent-free). */
export function filterCatalog(view, selected, query = '') {
  const axes = catalogAxes(view);
  const q = fold(query).trim();
  const seriesTitle = new Map(view.series.map(s => [s.id, bothWays(s.title).join(' ')]));
  return view.videos.filter(v => axes.every(([id, , , of]) => !selected[id]?.size || of(v).some(x => selected[id].has(x)))
    && (!q || fold(`${v.title} ${v.ownerPath} ${seriesTitle.get(v.series) ?? ''}`).includes(q)));
}

/** Matching videos grouped in the view's series order; inside a group by episode, then newest render first. */
export function groupBySeries(view, videos) {
  const by = new Map(view.series.map(s => [s.id, { series: s, videos: [] }]));
  for (const v of videos) by.get(v.series)?.videos.push(v);
  for (const g of by.values()) g.videos.sort((a, b) => (a.episode ?? 1e9) - (b.episode ?? 1e9) || (b.renderTime ?? 0) - (a.renderTime ?? 0) || a.title.localeCompare(b.title, 'vi'));
  return [...by.values()].filter(g => g.videos.length);
}

/** Series progress words: "3/12 tập đã làm · 2 đã đăng" with a plan, else "3 tập đã làm · 2 đã đăng" (owner: no x/y without a plan).
 *  Counts are episodes, so the five shorts cut from episode 1 count once. */
export function progressText(s) {
  const made = s.planned ? t('{0} of {1} episodes made', s.made, s.planned) : plural(s.made, '{0} episode made', '{0} episodes made');
  return s.posted ? `${made} · ${t('{0} posted', s.posted)}` : made;
}

/** One card: cover (frame 0) · title · stage · one icon per owner to-do on the stage's row (owner 2026-11-11: icons, not
 *  a line; hover shows the sentence and what to do) · views when known. What the system handles by itself is not shown.
 *  `icons` = the icon keys the server can serve; when one of a card's icons is not there the card says it in words. */
export function catalogCard(document, view, v, { coverUrl, onOpen, showEpisode = true, onNote = null, noted = () => false, icons = new Set() }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const card = el('a', undefined, 'catalog-tile'); card.href = `#${new URLSearchParams({ production: v.key })}`;
  const marks = v.marks ?? [];
  // The link's name carries what waits and what to do: a tooltip alone never reaches a keyboard or a screen reader.
  const say = m => `${dataText(m.text)}. ${dataText(m.detail)}`;
  card.setAttribute('aria-label', [t('Open {0}', v.title), ...marks.map(say)].join(' · '));
  if (onOpen) card.addEventListener('click', e => { e.preventDefault(); onOpen(v); });
  const media = el('div', undefined, 'catalog-tile-cover');
  if (v.hasCover) {
    const img = el('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = coverUrl(v.key);
    img.addEventListener('error', () => { img.remove(); media.append(el('span', dataText(view.formats[v.format]), 'catalog-tile-none')); });
    media.append(img);
  } else media.append(el('span', dataText(view.formats[v.format]), 'catalog-tile-none'));
  if (showEpisode && v.episode !== null && v.series !== 'le' && v.series !== 'demo-ui') media.append(el('span', t('Episode {0}', v.episode), 'catalog-tile-ep'));
  const body = el('div', undefined, 'catalog-tile-body');
  body.append(el('strong', v.title, 'catalog-tile-title'));
  const meta = el('div', undefined, 'catalog-tile-meta');
  const stage = el('span', dataText(view.stages[v.stage].label), 'ph-status'); stage.dataset.tone = view.stages[v.stage].tone;
  meta.append(stage);
  const drawn = marks.length > 0 && marks.every(m => icons.has(m.icon));
  if (drawn) {
    const todos = el('span', undefined, 'catalog-tile-todos');
    for (const m of marks) {
      const mark = el('span', undefined, 'catalog-tile-todo'); mark.dataset.todo = m.id; mark.dataset.tone = m.tone;
      mark.setAttribute('role', 'img'); mark.setAttribute('aria-label', say(m)); mark.title = say(m);
      const icon = el('span', undefined, 'ph-icon'); icon.dataset.icon = m.icon; icon.setAttribute('aria-hidden', 'true');
      mark.append(icon);
      if (m.count > 1) mark.append(el('span', String(m.count), 'catalog-tile-todo-count'));
      todos.append(mark);
    }
    meta.append(todos);
  }
  if (v.views !== null) { const views = metricRow(document, { views: v.views }, { icons }); views.className += ' catalog-tile-views'; meta.append(views); }
  body.append(meta);
  if (v.line && !drawn) {
    const line = el('small', v.line.more ? `${dataText(v.line.text)} · ${t('+{0} more', v.line.more)}` : dataText(v.line.text), 'catalog-tile-next'); line.dataset.tone = v.line.tone;
    if (v.line.more) line.title = v.line.all.map(dataText).join(' · ');
    body.append(line);
  }
  card.append(media, body);
  if (!onNote) return card;
  // Feedback basket (MF-PUB-045): the card is a link, so the note button is its sibling inside a wrapper, never a child.
  const wrap = el('div', undefined, 'catalog-tile-wrap'); wrap.dataset.feedbackKey = `video:${v.key}`; wrap.dataset.noted = String(Boolean(noted(v)));
  const note = el('button', undefined, 'catalog-tile-note'); note.type = 'button'; note.setAttribute('aria-label', t('Note for AI: {0}', v.title)); note.title = t('Note for AI');
  const icon = el('span', undefined, 'ph-icon'); icon.dataset.icon = 'note'; icon.setAttribute('aria-hidden', 'true'); note.append(icon);
  note.addEventListener('click', () => onNote(v));
  wrap.append(card, note);
  return wrap;
}

/** The whole grid: one section per series group (title, progress bar, count), cards below. */
export function renderCatalogGrid(document, root, view, videos, opts) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const groups = groupBySeries(view, videos);
  const out = [];
  for (const { series: s, videos: list } of groups) {
    const demos=list.every(v=>/^projects\/demo\/(pop|bloom)$/.test(v.ownerPath));
    const heading=demos?t('Sample films'):s.id==='le'?t('Single videos'):s.title;
    const section = el('section', undefined, 'catalog-group'); section.setAttribute('aria-label', heading);
    if(demos) section.dataset.demos='true';
    const head = el('header', undefined, 'catalog-group-head');
    const title = el('h2', heading); title.append(el('span', String(list.length), 'ph-badge'));
    head.append(title);
    if (demos) {
      const link=el('a',t('Explore styles'),'button primary');
      link.href='#library=knowledge&scope=styles';
      head.append(link);
    }
    if (s.id !== 'le') {
      const prog = el('div', undefined, 'catalog-progress');
      if (s.planned) {
        const bar = el('div', undefined, 'catalog-progress-bar'); bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(s.planned)); bar.setAttribute('aria-valuenow', String(Math.min(s.made, s.planned)));
        bar.setAttribute('aria-label', `${s.title}: ${progressText(s)}`);
        const made = el('span', undefined, 'catalog-progress-made'); made.style.width = `${Math.min(100, (100 * s.made) / s.planned)}%`;
        const posted = el('span', undefined, 'catalog-progress-posted'); posted.style.width = `${Math.min(100, (100 * s.posted) / s.planned)}%`;
        bar.append(made, posted); prog.append(bar);
      }
      prog.append(el('small', progressText(s), 'catalog-progress-text'));
      head.append(prog);
    }
    const grid = el('div', undefined, 'catalog-grid');
    // "Tập N" only tells videos apart when the group spans two or more episodes (shorts of one episode would all say "Tập 1").
    const showEpisode = new Set(list.map(v => v.episode).filter(e => e !== null)).size > 1;
    for (const v of list) grid.append(catalogCard(document, view, v, { ...opts, showEpisode }));
    section.append(head, grid); out.push(section);
  }
  root.replaceChildren(...out);
  return groups;
}

/** Timeline weeks: newest week first (scheduled weeks ahead included), videos with no post date in a last row.
 *  Week = row.postWeek (server, +07 Monday — the same week the cadence counts). Inside a week: by post time. */
export function groupByWeek(videos) {
  const by = new Map();
  for (const v of videos) { const k = v.postWeek ?? ''; if (!by.has(k)) by.set(k, []); by.get(k).push(v); }
  for (const list of by.values()) list.sort((a, b) => (a.postedAt ?? a.firstPostAt ?? 0) - (b.postedAt ?? b.firstPostAt ?? 0) || a.title.localeCompare(b.title, 'vi'));
  return [...by].sort(([a], [b]) => (a === '') - (b === '') || b.localeCompare(a)).map(([week, list]) => ({ week: week || null, videos: list }));
}
const dm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export function weekLabel(week, thisWeek) {
  if (!week) return t('No post date yet');
  const end = new Date(Date.parse(`${week}T00:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  return week === thisWeek ? t('This week · {0} - {1}', dm(week), dm(end)) : `${dm(week)} - ${dm(end)}`;
}

/** "Dòng thời gian": one row of cover cards per week. */
export function renderCatalogTimeline(document, root, view, videos, opts) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const weeks = groupByWeek(videos);
  root.replaceChildren(...weeks.map(({ week, videos: list }) => {
    const section = el('section', undefined, 'catalog-group catalog-week'); section.setAttribute('aria-label', weekLabel(week, view.week));
    const head = el('header', undefined, 'catalog-group-head');
    const title = el('h2', weekLabel(week, view.week)); title.append(el('span', String(list.length), 'ph-badge'));
    head.append(title);
    const grid = el('div', undefined, 'catalog-grid');
    for (const v of list) grid.append(catalogCard(document, view, v, { ...opts, showEpisode: false }));
    section.append(head, grid);
    return section;
  }));
  return weeks;
}

// ---- Channel cadence this week (MF-CAT-015). One tag in the page header (owner 2026-11-11: "một cái tag đơn giản", the
// detail on click); the dialog lists every channel with this week's count beside its target.
const hasTarget = c => c.perWeek !== null || (c.perTopic && c.perTopicPerWeek !== null);
/** One channel's week: "demo-ui · TikTok 3/7", Facebook per topic "Facebook demo 2/2 mỗi chủ đề" (the lowest topic), count-only "X 1". `now` is the number alone. */
export function cadenceChip(c, topicName = k => k) {
  if (c.perTopic && c.perTopicPerWeek !== null) {
    const topics = Object.entries(c.topics);
    const low = topics.length ? Math.min(...topics.map(([, n]) => n)) : 0;
    return { text: t('{0} {1}/{2} per topic', c.label, low, c.perTopicPerWeek), now: `${low}/${c.perTopicPerWeek}`, done: topics.length > 0 && low >= c.perTopicPerWeek,
      title: topics.length ? topics.map(([k, n]) => `${topicName(k)}: ${n}/${c.perTopicPerWeek}`).join(' · ') : t('No videos this week') };
  }
  if (c.perWeek !== null) return { text: `${c.label} ${c.count}/${c.perWeek}`, now: `${c.count}/${c.perWeek}`, done: c.count >= c.perWeek, title: t('{0} posted, {1} scheduled', c.posted, c.count - c.posted) };
  return { text: `${c.label} ${c.count}`, now: String(c.count), done: false, title: t('Count only, no target set') };
}
/** The header tag: how many of the channels that have a target met it this week. Green once all did. */
export function weekTag(view) {
  const targets = view.cadence.filter(hasTarget);
  if (!targets.length) return { text: t('This week: no targets set'), tone: 'idle', title: t('Click to see each channel and set weekly targets') };
  const met = targets.filter(c => cadenceChip(c).done).length;
  return { text: t('This week: {0} of {1} channels on target', met, targets.length), tone: met === targets.length ? 'done' : 'active',
    title: t('{0} of {1} channels met this week’s target. Click to see each channel.', met, targets.length) };
}
export function renderWeekTag(document, root, view, { onOpen }) {
  const tag = weekTag(view);
  // The button is made once and then only repainted: a save in the open dialog redraws the tag, and closing the dialog
  // must still find the button that opened it to give the focus back.
  let button = root.children[0];
  if (!button) {
    button = document.createElement('button'); button.type = 'button'; button.className = 'ph-status catalog-week-tag';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => onOpen());
    root.replaceChildren(button);
  }
  button.textContent = tag.text; button.dataset.tone = tag.tone; button.title = tag.title;
  root.hidden = !view.cadence.length;
}

/** The week in detail, and the target editor: every channel (also those with no post this week) with this week's count,
 *  what it is made of, and its target: a number or empty (= chỉ đếm). A change saves at once; `save` may return the
 *  fresh view, and the row then shows the new count against the new target. Channels with a target come first. */
export function targetDialog(document, view, { save }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const dialog = el('dialog', undefined, 'ds-dialog catalog-target-dialog'); dialog.setAttribute('aria-labelledby', 'catalog-target-title');
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  const title = el('h2', t('Posting this week')); title.id = 'catalog-target-title';
  const close = el('button', t('Close'), 'button'); close.type = 'button'; close.addEventListener('click', () => dialog.close());
  const head = el('div', undefined, 'dialog-head'); head.append(title, close);
  const range = view.week ? `${t('Week of {0}.', weekLabel(view.week, null))} ` : '';
  const lead = el('p', `${range}${t('Videos posted and scheduled on each channel. Leave a target empty to only count. The posting rules still set the hard limits.')}`, 'catalog-target-lead');
  const list = el('div', undefined, 'catalog-target-list');
  const cols = el('div', undefined, 'catalog-target-row catalog-target-cols'); cols.setAttribute('aria-hidden', 'true');
  cols.append(el('span', t('Channel')), el('span', t('This week')), el('span', t('Target')));
  list.append(cols);
  const topicName = new Map((view.series ?? []).map(s => [`series:${s.id}`, s.title]));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const c of [...view.cadence.filter(hasTarget), ...view.cadence.filter(x => !hasTarget(x))]) {
    const row = el('label', undefined, 'catalog-target-row');
    const detail = el('small', '', 'catalog-target-detail'), now = el('span', '', 'catalog-target-now');
    const paint = channel => {
      const chip = cadenceChip(channel, k => topicName.get(k) ?? t('Other'));
      detail.textContent = chip.title; now.textContent = chip.now; now.dataset.done = String(chip.done);
    };
    paint(c);
    const name = el('span', undefined, 'catalog-target-name'); name.append(el('span', c.label), detail);
    const input = el('input'); input.type = 'number'; input.min = '0'; input.max = '100'; input.step = '1'; input.inputMode = 'numeric';
    input.placeholder = t('count only'); input.setAttribute('aria-label', c.perTopic ? t('Weekly target for {0}, per topic', c.label) : t('Weekly target for {0}, in videos', c.label));
    const value = c.perTopic ? c.perTopicPerWeek : c.perWeek;
    input.value = value === null ? '' : String(value);
    const say = el('small', '', 'catalog-target-say'); say.setAttribute('aria-live', 'polite');
    input.addEventListener('change', async () => {
      const raw = input.value.trim(), n = raw === '' ? null : Number(raw);
      if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 100)) { say.textContent = t('Whole number, 0-100'); return; }
      input.disabled = true; say.textContent = t('Saving…');
      try {
        const fresh = (await save(c.match, n))?.cadence?.find(x => same(x.match, c.match));
        if (fresh) paint(fresh);
        say.textContent = t('Saved');
      }
      catch (e) { say.textContent = e?.message || t('Could not save'); }
      finally { input.disabled = false; }
    });
    const field = el('span', undefined, 'catalog-target-field'); field.append(input, el('span', c.perTopic ? t('per topic') : t('videos||unit'), 'catalog-target-unit'));
    row.append(name, now, field, say);
    list.append(row);
  }
  dialog.append(head, lead, list);
  return dialog;
}

// ---- Ticked campaign progress (MF-CAT-016): one line per ticked campaign, above the list. Counts are video × channel.
const ddmm = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '?');
export function campaignLine(c) {
  return [c.title, t('{0} posted', c.posted), t('{0} scheduled', c.scheduled), t('{0} missing', c.missing), `${ddmm(c.start)} - ${ddmm(c.end)}`, c.status === 'proposed' ? t('needs approval') : ''].filter(Boolean).join(' · ');
}
export function renderCampaignLines(document, root, view, ticked) {
  const lines = view.campaigns.filter(c => ticked.has(c.id)).map(c => {
    const p = document.createElement('p'); p.className = 'catalog-campaign-line'; p.textContent = campaignLine(c); return p;
  });
  root.replaceChildren(...lines);
  root.hidden = !lines.length;
}
