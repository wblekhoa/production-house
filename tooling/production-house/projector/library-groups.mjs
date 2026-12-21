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
  styles: { kinds: ['look', 'art', 'style', 'editstyle'], title: 'Phong cách', hint: 'Chọn look, chia theo chất liệu hình. Style hệ thống video:brief dùng được đứng trước, rồi style studio đang thử, rồi style dựng EditAtlas; nguồn ghi trong phần xem chi tiết.' },
  craft: { kinds: ['cinematic', 'move', 'recipe', 'technique', 'template'], title: 'Kỹ thuật', hint: 'Cách làm, chia theo việc kỹ thuật làm cho video. Trong mỗi nhóm, mục studio đã có code hoặc demo đứng trước, rồi tới mục có công thức FFmpeg đã kiểm; nguồn ghi trong phần xem chi tiết.' },
  lessons: { kinds: ['practice', 'resource'], title: 'Kinh nghiệm', hint: 'Kinh nghiệm theo công đoạn: luật sản xuất studio đã học hoặc owner chốt đứng trước, rồi nguồn nghề bên ngoài đáng dùng.' },
};
/** Old per-tab scopes: same library list with that store's chip pressed. */
export const SCOPE_ALIASES = { online: ['references', 'prompt'], 'film-styles': ['styles', 'style'], moves: ['craft', 'move'], recipes: ['craft', 'recipe'] };
/** Short store names for the kind chips and group headings inside a library. */
export const KIND_LABELS = {
  ref: 'Video đã lưu', link: 'Link chưa tải', prompt: 'Phim motion online', look: 'Style hệ thống', art: 'Style vẽ thử nghiệm', style: 'Style làm bằng code',
  cinematic: 'Dựng phim', move: 'Nước đi motion', recipe: 'Công thức', technique: 'Kỹ thuật EditAtlas', template: 'Template EditAtlas', editstyle: 'Style dựng EditAtlas', practice: 'Kinh nghiệm sản xuất', resource: 'Nguồn nghề bên ngoài',
};

/** Sidebar order (owner round 3): Tham khảo · Phong cách · Showcase · Âm thanh · Kỹ thuật · Kinh nghiệm. `aliases` are the
 * older routes that still belong to the library (detail pages, old scopes), so the rail keeps it pressed there. */
export const LIBRARY_GROUPS = [
  { id: 'references', label: 'Tham khảo', status: 'Video để xem và học · cùng dữ liệu AI đọc bằng node tooling/video/find.mjs.', route: { library: 'knowledge', scope: 'references' },
    aliases: [{ library: 'references' }, { library: 'knowledge', scope: 'online' }] },
  { id: 'styles', label: 'Phong cách', status: 'Chọn look cho video · style hệ thống, style vẽ thử nghiệm và style làm bằng code trong một danh sách.', route: { library: 'knowledge', scope: 'styles' },
    aliases: [{ library: 'styles' }, { library: 'style-registry' }, { library: 'knowledge', scope: 'film-styles' }] },
  { id: 'showcase', label: 'Showcase', status: 'Cách trình bày giao diện sản phẩm thành ảnh và video · cùng dữ liệu AI đọc bằng node tooling/showcase/library.mjs.', route: { library: 'showcase' }, aliases: [] },
  { id: 'sound', label: 'Âm thanh', status: 'Nhạc nền và hiệu ứng âm thanh (SFX) · nghe thử bản có giấy phép; bài có bản quyền chỉ gắn trong app khi đăng.', route: { library: 'sound' }, aliases: [] },
  { id: 'craft', label: 'Kỹ thuật', status: 'Cách làm theo việc: chuyển cảnh, camera, chữ, đồ họa, hiệu ứng, màu, âm thanh, nhịp dựng, cảnh quay, công thức, xuất bản.', route: { library: 'knowledge', scope: 'craft' },
    aliases: [{ library: 'techniques' }, { library: 'knowledge', scope: 'moves' }, { library: 'knowledge', scope: 'recipes' }] },
  { id: 'lessons', label: 'Kinh nghiệm', status: 'Luật sản xuất đã học và nguồn nghề bên ngoài · cùng dữ liệu AI đọc bằng node tooling/video/find.mjs.', route: { library: 'knowledge', scope: 'lessons' }, aliases: [] },
];

/** The one library each store kind lives in (tested: every kind has exactly one home). `look` and `art` are the style
 * registry and the art styles, merged into Phong cách by the PH view (find.mjs does not export them yet). */
export const KIND_HOME = {
  ref: 'references', link: 'references', prompt: 'references', look: 'styles', art: 'styles', style: 'styles', pattern: 'showcase', still: 'showcase',
  music: 'sound', sfx: 'sound', cinematic: 'craft', move: 'craft', recipe: 'craft', technique: 'craft', template: 'craft', editstyle: 'styles', practice: 'lessons', resource: 'lessons',
};

/** Library route ids PH renders (each one a view of its own). */
export const LIBRARY_ROUTES = ['references', 'styles', 'style-registry', 'showcase', 'sound', 'techniques', 'knowledge'];

const routeMatches = (route, params) => route.library === params.get('library') && (route.scope ?? '') === (params.get('library') === 'knowledge' ? params.get('scope') ?? '' : '');

/** Which library a route belongs to; the unscoped knowledge route (search) belongs to none. */
export function routeGroup(params) {
  params = new URLSearchParams(params);
  return LIBRARY_GROUPS.find(g => [g.route, ...g.aliases].some(r => routeMatches(r, params))) ?? null;
}

export const routeHash = route => '#' + new URLSearchParams(route).toString();

/** An old per-store list route (no item open) lands on its library list with that store pressed, so a detail page's
 * back button never shows a split list again (design-edit review 2026-11-10). Returns the new hash, or null. */
const OLD_LISTS = { references: ['ref', 'references', 'ref'], styles: ['style', 'styles', 'art'], techniques: ['technique', 'craft', 'cinematic'] };
export function listRedirect(params) {
  params = new URLSearchParams(params);
  const old = OLD_LISTS[params.get('library')];
  if (!old || params.get(old[0]) || params.get('guide')) return null;
  const next = new URLSearchParams({ library: 'knowledge', scope: old[1], kind: old[2] });
  if (params.get('q')) next.set('q', params.get('q'));
  if (params.get('return')) next.set('return', params.get('return'));
  return routeHash(next);
}
