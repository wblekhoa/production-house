// Studio libraries grouped by what the owner does with an item (owner 2026-11-10, docs/product/decisions.md
// "PH video libraries", rounds 1-3): watch (Tham khảo), pick a look (Phong cách), product UI (Showcase), sound (Âm thanh),
// how to make (Kỹ thuật), rules and outside sources (Kinh nghiệm). Each store kind has exactly one home. Owner 2026-11-10
// (later): no tabs — a library shows every item of its stores in one list, with kind chips, needs and tags as filters,
// and a card opens its detail in place. The old routes (`library=references|styles|style-registry|techniques`,
// `scope=online|film-styles|moves|recipes`) keep working for links, docs and the AI; `library=knowledge` with no scope is
// the search across every library. Data is unchanged: this file only decides where things are shown.

/** Knowledge-view scopes: the store kinds a library list shows, with its title and hint. */
export const KNOWLEDGE_SCOPES = {
  references: { kinds: ['ref', 'link', 'prompt'], title: 'Tham khảo', hint: 'Video để xem và học, chia theo dạng video học được. Video online phát từ bài gốc của tác giả; studio chỉ lưu link và thẻ học bằng lời của mình. Nguồn ghi trong phần xem chi tiết.' },
  styles: { kinds: ['look', 'art', 'style'], title: 'Phong cách', hint: 'Chọn kiểu hình cho video, chia theo chất liệu. Kiểu đã duyệt đứng trước, rồi kiểu đang thử; nguồn ghi trong phần xem chi tiết.' },
  craft: { kinds: ['cinematic', 'move', 'recipe', 'technique', 'template', 'editstyle'], title: 'Kỹ thuật', hint: 'Cách làm, chia theo việc kỹ thuật làm cho video. Trong mỗi nhóm, mục studio đã có code hoặc demo đứng trước, rồi tới mục có công thức FFmpeg đã kiểm; nguồn ghi trong phần xem chi tiết.' },
  lessons: { kinds: ['practice', 'resource'], title: 'Công cụ & kinh nghiệm', hint: 'Công cụ, nguồn nghề và cách làm đáng dùng.' },
};
/** Old per-tab scopes: same library list with that store's chip pressed. */
export const SCOPE_ALIASES = { online: ['references', 'prompt'], 'film-styles': ['styles', 'style'], moves: ['craft', 'move'], recipes: ['craft', 'recipe'] };
/** Short store names for the kind chips and group headings inside a library. */
export const KIND_LABELS = {
  ref: 'Video đã lưu', link: 'Link chưa tải', prompt: 'Phim motion online', look: 'Style hệ thống', art: 'Style vẽ thử nghiệm', style: 'Style làm bằng code',
  cinematic: 'Dựng phim', move: 'Nước đi motion', recipe: 'Công thức', technique: 'Kỹ thuật EditAtlas', template: 'Template EditAtlas', editstyle: 'Mẫu dựng ngắn', practice: 'Kinh nghiệm sản xuất', resource: 'Nguồn nghề bên ngoài',
};

/** Sidebar order (owner 2026-12-22): looks first, tools and lessons last. `aliases` are the
 * older routes that still belong to the library (detail pages, old scopes), so the rail keeps it pressed there. */
export const LIBRARY_GROUPS = [
  { id: 'styles', label: 'Phong cách', status: 'Chọn kiểu hình cho video.', route: { library: 'knowledge', scope: 'styles' },
    aliases: [{ library: 'styles' }, { library: 'style-registry' }, { library: 'knowledge', scope: 'film-styles' }] },
  { id: 'references', label: 'Tham khảo', status: 'Video để xem và học.', route: { library: 'knowledge', scope: 'references' },
    aliases: [{ library: 'references' }, { library: 'knowledge', scope: 'online' }] },
  { id: 'showcase', label: 'Showcase', status: 'Cách trình bày giao diện sản phẩm thành ảnh và video.', route: { library: 'showcase' }, aliases: [] },
  { id: 'sound', label: 'Âm thanh', status: 'Nhạc nền và hiệu ứng âm thanh (SFX) · nghe thử bản có giấy phép; bài có bản quyền chỉ gắn trong app khi đăng.', route: { library: 'sound' }, aliases: [] },
  { id: 'craft', label: 'Kỹ thuật', status: 'Cách làm theo việc: chuyển cảnh, camera, chữ, đồ họa, hiệu ứng, màu, âm thanh, nhịp dựng, cảnh quay, công thức, xuất bản.', route: { library: 'knowledge', scope: 'craft' },
    aliases: [{ library: 'techniques' }, { library: 'knowledge', scope: 'moves' }, { library: 'knowledge', scope: 'recipes' }] },
  { id: 'lessons', label: 'Công cụ & kinh nghiệm', status: 'Công cụ, nguồn nghề và cách làm đáng dùng.', route: { library: 'knowledge', scope: 'lessons' }, aliases: [] },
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
