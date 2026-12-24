// Studio libraries grouped by what the owner does with an item (owner 2026-11-10, docs/product/decisions.md
// "PH video libraries", rounds 1-3): watch (Tham khảo), pick a look (Phong cách), product UI (Showcase), sound (Âm thanh),
// how to make (Kỹ thuật), rules and outside sources (Kinh nghiệm). Each store kind has exactly one home. Owner 2026-11-10
// (later): no tabs — a library shows every item of its stores in one list, with kind chips, needs and tags as filters,
// and a card opens its detail in place. The old routes (`library=references|styles|style-registry|techniques`,
// `scope=online|film-styles|moves|recipes`) keep working for links, docs and the AI; `library=knowledge` with no scope is
// the search across every library. Data is unchanged: this file only decides where things are shown.

import { bothWays, dataText, lang, locale, plural, t } from './i18n.mjs';

/** Knowledge-view scopes: the store kinds a library list shows, with its title and hint. */
export const KNOWLEDGE_SCOPES = {
  references: { kinds: ['ref', 'link', 'prompt'], title: t('References'), hint: t('Videos to watch and learn from, grouped by the kind of video they teach. Online videos play from the author’s own post; the studio keeps only the link and its own study notes. Sources are in the details.') },
  styles: { kinds: ['look', 'art', 'style'], title: t('Styles'), hint: t('Choose a look for your video, grouped by material. Approved looks come first, then the ones being tested. Sources are in the details.') },
  craft: { kinds: ['cinematic', 'move', 'recipe', 'technique', 'template', 'editstyle'], title: t('Techniques'), hint: t('How to do it, grouped by what each technique does for a video. In each group, studio items with code or a demo come first, then items with a tested FFmpeg recipe. Sources are in the details.') },
  lessons: { kinds: ['practice', 'resource'], title: t('Tools & lessons'), hint: t('Tools, craft sources and methods worth using.') },
};
/** Old per-tab scopes: same library list with that store's chip pressed. */
export const SCOPE_ALIASES = { online: ['references', 'prompt'], 'film-styles': ['styles', 'style'], moves: ['craft', 'move'], recipes: ['craft', 'recipe'] };
/** Short store names for the kind chips and group headings inside a library. */
export const KIND_LABELS = {
  ref: t('Saved videos'), link: t('Links, not downloaded'), prompt: t('Online motion films'), look: t('System styles'), art: t('Test drawings'), style: t('Styles made in code'),
  cinematic: t('Filmmaking'), move: t('Motion moves'), recipe: t('Recipes'), technique: t('EditAtlas techniques'), template: t('EditAtlas templates'), editstyle: t('Short edit templates||kind'), practice: t('Production lessons'), resource: t('Outside craft sources'),
};

/** Sidebar order (owner 2026-12-22): looks first, tools and lessons last. `aliases` are the
 * older routes that still belong to the library (detail pages, old scopes), so the rail keeps it pressed there. */
export const LIBRARY_GROUPS = [
  { id: 'styles', label: t('Styles'), status: t('Choose a look for your video.'), route: { library: 'knowledge', scope: 'styles' },
    aliases: [{ library: 'styles' }, { library: 'style-registry' }, { library: 'knowledge', scope: 'film-styles' }] },
  { id: 'references', label: t('References'), status: t('Videos to watch and learn from.'), route: { library: 'knowledge', scope: 'references' },
    aliases: [{ library: 'references' }, { library: 'knowledge', scope: 'online' }] },
  { id: 'showcase', label: 'Showcase', status: t('Ways to show a product interface in images and video.'), route: { library: 'showcase' }, aliases: [] },
  { id: 'sound', label: t('Sound'), status: t('Music and sound effects (SFX) · listen to licensed tracks here; add copyrighted songs only in the app when you post.'), route: { library: 'sound' }, aliases: [] },
  { id: 'craft', label: t('Techniques'), status: t('How to, by job: transitions, camera, text, graphics, effects, color, sound, pacing, shots, recipes, export.'), route: { library: 'knowledge', scope: 'craft' },
    aliases: [{ library: 'techniques' }, { library: 'knowledge', scope: 'moves' }, { library: 'knowledge', scope: 'recipes' }] },
  { id: 'lessons', label: t('Tools & lessons'), status: t('Tools, craft sources and methods worth using.'), route: { library: 'knowledge', scope: 'lessons' }, aliases: [] },
];

/** The one library each store kind lives in (tested: every kind has exactly one home). `look` and `art` are the style
 * registry and the art styles, merged into Phong cách by the PH view (find.mjs does not export them yet). */
export const KIND_HOME = {
  ref: 'references', link: 'references', prompt: 'references', look: 'styles', art: 'styles', style: 'styles', pattern: 'showcase', still: 'showcase',
  music: 'sound', sfx: 'sound', cinematic: 'craft', move: 'craft', recipe: 'craft', technique: 'craft', template: 'craft', editstyle: 'craft', practice: 'lessons', resource: 'lessons',
};

/** Library route ids PH renders (each one a view of its own). */
export const LIBRARY_ROUTES = ['explore', 'references', 'styles', 'style-registry', 'showcase', 'sound', 'techniques', 'knowledge'];

const routeMatches = (route, params) => route.library === params.get('library') && (route.scope ?? '') === (params.get('library') === 'knowledge' ? params.get('scope') ?? '' : '');

/** Which library a route belongs to; the unscoped knowledge route (search) belongs to none. */
export function routeGroup(params) {
  params = new URLSearchParams(params);
  return LIBRARY_GROUPS.find(g => [g.route, ...g.aliases].some(r => routeMatches(r, params))) ?? null;
}

export const routeHash = route => '#' + new URLSearchParams(route).toString();

// PH-UI-001. Several sources repeat a title in Chinese. The screen keeps the part this audience reads.
const eastAsian = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
export function displayTitle(title) {
  return title.split(' · ').filter(part => !eastAsian.test(part)).join(' · ') || title;
}

/** An item's own words on screen. Vietnamese shows them exactly as stored: a title like "Glow" is also an interface word. */
export function itemText(value) {
  if (lang === 'vi' || typeof value !== 'string') return value;
  const known = dataText(value);
  // "Lemo Opuscar · Film & Tape · điện ảnh" is known by its parts, not as a whole.
  return known === value && value.includes(' · ') ? value.split(' · ').map(dataText).join(' · ') : known;
}
/** Typed with Vietnamese accents: such a query never reads English labels, because "số" without them is "so" and finds "Sound". */
export const isAccented = query => /[̀-ͯđĐ]/.test(String(query ?? '').normalize('NFD'));
/** The spellings of a stored label that a query may match. */
export const labelWords = (label, query) => (isAccented(query) ? [label] : bothWays(label));
/** Art styles keep their English name in `meta`. */
export const itemTitle = it => (lang !== 'vi' && it.kind === 'art' && it.meta ? it.meta : itemText(it.title));
/** `vi` is a Vietnamese gloss of a summary that is often English already, so each language reads its own line. */
export function itemLine(it) {
  if (lang === 'vi') return it.vi || it.summary || '';
  if (it.en) return it.en;
  const gloss = it.vi ? dataText(it.vi) : '';
  // The short templates share one summary; only the gloss says what each one is.
  if (it.kind === 'editstyle' && gloss !== (it.vi ?? '')) return gloss;
  return it.summary ? itemText(it.summary) : gloss;
}

const NEED_ID = /\s*\(id [^)]*\)/;
/** Some need labels end with the format's id for the command line. */
export const needLabel = label => label.replace(NEED_ID, '');

const FILE_REF = new RegExp([
  /https?:\/\/\S+|github\.com\/\S+/, /(?:[\w.-]+\/)*[\w-]+\.(?:md|json|mjs|py|tsx?|html|txt|ya?ml|sh|mp3|wav|mp4)\b/,
  /\b(?:shared|engines|docs|tooling|projects|universal-assets)\/[\w./-]+/, /\bnpm (?:run|i|install)\b|\bnpx \S|\bpython3? (?:-|\S+\.py\b|\S+\/)|\b(?:video|library|frames):[a-z][\w-]+/,
].map(r => r.source).join('|'), 'i');
export const namesFile = text => FILE_REF.test(String(text ?? ''));
/** One paragraph for the screen, and the whole sentences held back because they name a link, file or command: those go
 * into the copy for AI. Long source texts are not cut; the detail folds them instead. */
export function splitText(text) {
  const held = [];
  const shown = String(text ?? '').replace(/\s*\n\s*/g, ' ')
    .replace(/\[([^\]]*)\]\((https?:[^)]*)\)/g, (_, words, url) => { held.push(url); return words; })
    .replace(/\s*\([^()]*\)/g, part => { if (!namesFile(part)) return part; held.push(part.trim()); return ''; })
    .split(/(?<=[^\d\s][.!?])\s+(?=[\p{Lu}"'`*]|https?:)/u).filter(part => { if (!namesFile(part)) return true; held.push(part.trim()); return false; }).join(' ').trim();
  return { shown, held };
}
export const plainText = text => splitText(text).shown;

/** An old per-store list route (no item open) lands on its library list with that store pressed, so a detail page's
 * back button never shows a split list again (design-edit review 2026-11-10). Returns the new hash, or null. */
const OLD_LISTS = { references: ['ref', 'references', 'ref'], styles: ['style', 'styles', 'art'], techniques: ['technique', 'craft', 'cinematic'] };
export function listRedirect(params) {
  params = new URLSearchParams(params);
  // PH-UI-001. The short templates moved from Phong cách to Kỹ thuật; links to them follow.
  if (params.get('library') === 'knowledge' && params.get('scope') === 'styles' && (params.get('kind') === 'editstyle' || params.get('job') === 'template')) {
    params.set('scope', 'craft'); params.set('kind', 'editstyle'); params.delete('job');
    return routeHash(params);
  }
  // Showcase and Âm thanh have their own page; a link from the shared search to one of their kinds opens it.
  const home = params.get('library') === 'knowledge' && !params.get('scope') && KIND_HOME[params.get('kind')];
  if (home === 'showcase' || home === 'sound') {
    const next = { library: home }, keep = home === 'showcase' ? ['need', 'q', 'return'] : ['q', 'return'];
    for (const key of keep) if (params.get(key)) next[key] = params.get(key);
    if (params.get('kind') === 'music') next.job = 'music';
    return routeHash(next);
  }
  const old = OLD_LISTS[params.get('library')];
  if (!old || params.get(old[0]) || params.get('guide')) return null;
  const next = new URLSearchParams({ library: 'knowledge', scope: old[1], kind: old[2] });
  if (params.get('q')) next.set('q', params.get('q'));
  if (params.get('return')) next.set('return', params.get('return'));
  return routeHash(next);
}

/** The line above a library's list: what to do here, then the actions. The top bar already has the name and the count. */
export function libraryHead(el, hint, ...actions) {
  const head = el('div', undefined, 'library-head'), line = typeof hint === 'string' ? el('p', hint) : hint;
  line.className = 'library-hint'; head.append(line, ...actions);
  return head;
}
/** "666 items", or "12 of 666 items" once something is filtered out. */
export const countText = (found, total) => found === total ? plural(total, '{0} item', '{0} items') : t('{0} of {1} items', found.toLocaleString(locale), total.toLocaleString(locale));
