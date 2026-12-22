// PH-UI-001. The two pages that need no search words: Khám phá starts from an idea or a picture, Kho có gì says what
// each library holds and what the AI does with it.
import { LIBRARY_GROUPS, KIND_HOME, routeHash } from './library-groups.mjs';
import { directions, ideaRoutes } from './style-mix.mjs';
import { searchShowcase, showcaseEndpoint, showcaseMediaUrl, validateShowcase } from './showcase-library.mjs';
import { musicBedsEndpoint, searchSounds, sfxEndpoint, sfxLibraryEndpoint } from './extra-libraries.mjs';

/** `it` is the picture the visitor chose: it leads the suggestions on arrival. */
export const styleSearch = (q, it) => routeHash({ library: 'knowledge', scope: 'styles', ...(q.trim() ? { q: q.trim() } : {}), ...(it ? { pick: it.kind + ':' + it.id } : {}) });

// Pictures chosen by eye for labels whose top match reads as something else; a missing one falls back to the matcher's order.
const PICTURE_FOR = {
  'Hoài niệm, xưa cũ': '1920s Silent Film', 'Nghiêm túc, đáng tin': 'Data Storytelling', 'Nhẹ nhàng, thư giãn': 'Colour Field soak-stain',
  'Mơ màng': 'Pulsed woodland illumination', 'Sản phẩm cầm được': 'Product colourway lineup', 'Chân dung, câu chuyện con người': 'Umber glazes',
};
const drawn = src => src.includes('/thumbnail.svg?');
/** Moods then subjects, each with a style the label really leads to. No picture appears twice; a source picture beats a drawing. */
export function pictureRoutes(items, sourcesOf, each = 6) {
  const used = new Set();
  return ideaRoutes(items, each).map(labels => labels.flatMap(label => {
    const fits = directions(items, label, 48).map(r => r.it).filter(it => !used.has(it) && sourcesOf(it).length);
    const it = fits.find(x => x.title === PICTURE_FOR[label]) ?? fits.find(x => !drawn(sourcesOf(x)[0])) ?? fits[0];
    if (!it) return [];
    used.add(it);
    return [{ label, it }];
  }));
}

/** What is inside, then what the AI does with it. */
export const LIBRARY_ABOUT = {
  styles: 'Các kiểu hình để chọn, từ điện ảnh đến vẽ tay. AI dựng video theo kiểu bạn chọn.',
  references: 'Video và link để xem cách người khác làm. AI học bố cục, nhịp dựng và chuyển động từ đây.',
  showcase: 'Cách đưa giao diện sản phẩm lên hình. AI dùng khi video cần quay màn hình ứng dụng.',
  sound: 'Nhạc nền và hiệu ứng âm thanh. AI chọn theo cảnh và nhịp.',
  craft: 'Chuyển cảnh, camera, chữ, màu và mẫu dựng ngắn. Mỗi mục là một gợi ý để AI làm theo, nhiều mục kèm link bài gốc.',
  lessons: 'Công cụ nên dùng khi làm video. AI tra khi cần chọn cách làm.',
};

/** Showcase and Âm thanh live in their own files. A file that cannot be read gives null, never zero. */
export async function shelfCounts(fetcher = fetch) {
  const read = async url => { try { const r = await fetcher(url, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } };
  const [cases, beds, all, few] = await Promise.all([showcaseEndpoint, musicBedsEndpoint, sfxLibraryEndpoint, sfxEndpoint].map(read));
  let showcase = null, covers = [], stills = null;
  try { const data = stills = validateShowcase(cases); showcase = data.stills.length + data.pending.length; covers = data.stills.map(s => showcaseMediaUrl(s.id)); } catch { /* the page itself reports the error */ }
  const sounds = (all ?? few)?.sounds;
  const known = (beds?.beds?.length ?? 0) + (sounds?.length ?? 0);
  const sound = known || (Array.isArray(beds?.beds) && Array.isArray(sounds)) ? known : null;
  // How many entries of each match the words; null when that library could not be read.
  // Sounds are not filed by need, so a need alone never counts them.
  const find = (q, need = []) => ({ showcase: stills && searchShowcase(stills, { query: q, need }).length, sound: need.length ? 0 : sound === null ? null : searchSounds({ beds, library: all, sfx: few }, q) });
  return { showcase, covers, sound, find };
}

/** One row per library, in menu order. `count` is null when its file could not be read. */
export function libraryInventory(items, shelves) {
  return LIBRARY_GROUPS.map(({ id, label, route }) => ({
    id, label, href: routeHash(route),
    about: id === 'lessons' && items.some(it => it.kind === 'practice') ? 'Công cụ nên dùng và bài học làm video đã ghi lại. AI tra khi cần chọn cách làm.' : LIBRARY_ABOUT[id],
    count: id in shelves ? shelves[id] : items.filter(it => KIND_HOME[it.kind] === id).length,
  }));
}

export function renderExplore({ root, el, button, items, sourcesOf, previewImage, onNavigate }) {
  const page = el('div', undefined, 'explore');
  const ask = el('form', undefined, 'explore-ask');
  const title = el('label', 'Bạn muốn làm video gì?', 'explore-title');
  const field = el('input'); field.type = 'search'; field.id = title.htmlFor = 'explore-idea'; field.name = 'q'; field.autocomplete = 'off';
  field.placeholder = 'Quán cà phê ấm cúng, nhịp chậm';
  const go = el('button', 'Tìm phong cách', 'button primary'); go.type = 'submit';
  const line = el('div', undefined, 'explore-line'); line.append(field, go);
  ask.append(title, line);
  ask.addEventListener('submit', event => { event.preventDefault(); onNavigate(styleSearch(field.value)); });
  page.append(ask);
  for (const [i, routes] of pictureRoutes(items, sourcesOf).entries()) {
    if (!routes.length) continue;
    const group = el('section', undefined, 'explore-group'), grid = el('div', undefined, 'explore-routes');
    for (const { label, it } of routes) {
      const link = el('a', undefined, 'explore-route'); link.href = styleSearch(label, it);
      const box = el('span', undefined, 'knowledge-media explore-picture');
      link.append(box, el('span', label, 'explore-label'));
      previewImage(box, [...sourcesOf(it)], { item: it, keepBox: true });
      grid.append(link);
    }
    group.append(el('h2', ['Theo cảm xúc', 'Theo chủ đề'][i]), grid);
    page.append(group);
  }
  page.append(button('Xem kho có gì', () => onNavigate(routeHash({ library: 'knowledge' })), 'button explore-more'));
  root.append(page);
}

export function renderInventory({ root, el, items, shelves, sourcesOf, previewImage }) {
  const rows = libraryInventory(items, shelves), list = el('div', undefined, 'inventory');
  for (const row of rows.filter(r => r.count !== 0)) {
    const link = el('a', undefined, 'inventory-row'); link.href = row.href; link.dataset.library = row.id;
    const text = el('span', undefined, 'inventory-text'), name = el('strong', row.label);
    if (row.count) name.append(el('span', row.count.toLocaleString('vi-VN'), 'inventory-count'));
    text.append(name, el('span', row.about));
    link.append(text);
    const pictures = el('span', undefined, 'inventory-pictures'); pictures.setAttribute('aria-hidden', 'true');
    const own = row.id === 'showcase' ? (shelves.covers ?? []).map(src => [src])
      : items.filter(it => KIND_HOME[it.kind] === row.id).map(sourcesOf).filter(s => s.length && !drawn(s[0]));
    // Spread over the shelf: neighbours in the list look alike.
    for (const sources of own.filter((_, i) => i % Math.ceil(own.length / 4) === 0).slice(0, 4)) {
      const box = el('span', undefined, 'knowledge-media'); pictures.append(box);
      previewImage(box, [...sources]);
    }
    if (pictures.childElementCount) link.append(pictures);
    list.append(link);
  }
  root.append(list);
  const empty = rows.filter(r => r.count === 0);
  if (empty.length) {
    const line = el('p', 'Chưa có nội dung: ', 'muted inventory-empty');
    empty.forEach((r, i) => { const a = el('a', r.label); a.href = r.href; line.append(i ? ', ' : '', a); });
    root.append(line);
  }
}
