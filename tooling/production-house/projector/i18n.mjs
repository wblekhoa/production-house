// PH-UI-001. The interface speaks English first. English sentences are written in the code; the vi-*.mjs tables hold the
// Vietnamese for each one. The choice is read once, when the page loads, because many labels are built at import.
import vi from './vi.mjs';

const KEY = 'ph-lang';
const saved = () => { try { return globalThis.localStorage?.getItem(KEY); } catch { return null; } };
export const lang = saved() === 'vi' ? 'vi' : 'en';
/** Dates and numbers. British order, so 3/4 is never read two ways next to the Vietnamese one. */
export const locale = lang === 'vi' ? 'vi-VN' : 'en-GB';

const has = key => Object.hasOwn(vi, key);
const fill = (text, values) => text.replace(/\{(\d)\}/g, (all, i) => (values[i] === undefined ? all : String(values[i])));
/** `t('{0} of {1} videos', 3, 12)`. A note after "||" tells two uses of one English word apart: `t('Open||status')`. */
export const t = (text, ...values) => fill((lang === 'vi' && has(text) ? vi[text] : text).split('||')[0], values);
/** `plural(n, '{0} video', '{0} videos')`. Both forms have their own row in the Vietnamese table. */
export const plural = (n, one, many, ...rest) => t(Math.abs(n) === 1 ? one : many, typeof n === 'number' ? n.toLocaleString(locale) : n, ...rest);

// "hoạ" and "họa" are the same word typed two ways, and stores use both.
const tone = s => s.normalize('NFC').replace(/o([àáảãạ])(?![a-zà-ỹ])/gi, (_, a) => ({ à: 'òa', á: 'óa', ả: 'ỏa', ã: 'õa', ạ: 'ọa' })[a.toLowerCase()]);
const plain = key => key.split('||')[0];
let exact, patterns;
function index() {
  if (exact) return;
  exact = new Map(); patterns = [];
  const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [en, local] of Object.entries(vi)) {
    for (const [from, to] of lang === 'vi' ? [[plain(en), local]] : [[local, plain(en)]]) {
      if (!/\{\d\}/.test(from)) { if (!exact.has(tone(from))) exact.set(tone(from), to); continue; }
      // A sentence that is nearly all placeholder would match anything.
      if (from.replace(/\{\d\}/g, '').replace(/[^\p{L}]/gu, '').length < 6) continue;
      const slots = [];
      const source = quote(tone(from)).replace(/\\\{(\d)\\\}/g, (_, i) => { slots.push(+i); return '(.+?)'; });
      patterns.push({ re: new RegExp('^' + source + '$', 'su'), slots, to });
    }
  }
}
/** Text that arrives as data (a stored label, a server message) in either language. Text the tables do not know stays as it is. */
export function dataText(value) {
  if (typeof value !== 'string' || !value.trim()) return value;
  index();
  const text = tone(value.trim()), known = exact.get(text);
  if (known !== undefined) return known;
  for (const { re, slots, to } of patterns) {
    const found = text.match(re); if (!found) continue;
    const values = []; slots.forEach((slot, i) => { values[slot] = dataText(found[i + 1]); });
    return fill(to, values);
  }
  return value;
}
let english;
/** Both spellings of a label, so a search in either language finds it. */
export function bothWays(value) {
  english ??= new Map(Object.entries(vi).map(([en, local]) => [local, plain(en)]).reverse());
  return [value, dataText(value), has(value) ? vi[value] : '', english.get(value)].filter((x, i, all) => x && all.indexOf(x) === i);
}

export function setLang(next) {
  try { globalThis.localStorage?.setItem(KEY, next === 'vi' ? 'vi' : 'en'); } catch { return false; }
  globalThis.location?.reload();
  return true;
}
/** The EN | VI switch in the rail. */
export function languageSwitch(root) {
  for (const button of root?.querySelectorAll('button[data-lang]') ?? []) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    button.addEventListener('click', () => { if (button.dataset.lang !== lang) setLang(button.dataset.lang); });
  }
}
/** index.html is written in English; this puts the static page into Vietnamese before the app starts. */
export function localizePage(document) {
  document.documentElement.lang = lang;
  if (lang === 'en') return;
  const swap = text => { const key = text.trim(); return key && has(key) ? text.replace(key, () => vi[key]) : text; };
  const walk = document.createTreeWalker(document.body, 4);
  while (walk.nextNode()) walk.currentNode.data = swap(walk.currentNode.data);
  for (const name of ['aria-label', 'title', 'placeholder', 'data-tip']) for (const el of document.querySelectorAll('[' + name + ']')) el.setAttribute(name, swap(el.getAttribute(name)));
}
