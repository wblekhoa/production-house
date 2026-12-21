// Library chips by what an item does, not by where it came from (owner 2026-11-11, decisions.md "Library chips by job"):
// "đừng có làm theo hướng dựa theo nguồn… từ nguồn nào đi chăng nữa nó cũng làm những kỹ thuật cung cấp với nhau", then
// "phân tích và tối ưu tương tự cho các trang khác luôn nhé". One owner for every library's jobs and rules: find.mjs writes
// `job` on each item and `jobs` into shared/video/knowledge.json (and takes `--job`); PH reads this file directly for the
// items it builds itself (style registry rows, art styles). Rules run in order; the first match wins; the last job of a
// library is its fallback. The source of an item shows only in its detail.

/** Chips per library scope (library-groups.mjs KNOWLEDGE_SCOPES), in display order. */
export const JOBS = {
  craft: [
    {id: 'transition', label: 'Chuyển cảnh'}, {id: 'camera', label: 'Camera & khung hình'}, {id: 'text', label: 'Chữ & phụ đề'},
    {id: 'graphics', label: 'Đồ hoạ & UI'}, {id: 'vfx', label: 'Hiệu ứng hình'}, {id: 'color', label: 'Màu & chất phim'},
    {id: 'sound', label: 'Âm thanh'}, {id: 'shots', label: 'Cảnh quay & B-roll'}, {id: 'recipe', label: 'Công thức & template'},
    {id: 'delivery', label: 'Xuất bản'}, {id: 'pacing', label: 'Nhịp dựng'},
  ],
  references: [
    {id: 'motion', label: 'Motion reel & chuyển cảnh'}, {id: 'product', label: 'Sản phẩm & UI'}, {id: 'promo3d', label: 'Quảng cáo 3D'},
    {id: 'explainer', label: 'Giải thích & infographic'}, {id: 'lyric', label: 'Chữ theo nhạc'}, {id: 'people', label: 'Người thật & cảnh AI'},
    {id: 'sound', label: 'Âm thanh'}, {id: 'fun', label: 'Vui & meme'}, {id: 'other', label: 'Chưa xếp'},
  ],
  styles: [
    {id: 'cinema', label: 'Điện ảnh & tư liệu'}, {id: 'graphic', label: 'Đồ hoạ & chữ'}, {id: 'drawn', label: 'Vẽ tay & hoạt hình'},
    {id: 'material', label: '3D & chất liệu'}, {id: 'ui', label: 'UI & thông tin'}, {id: 'template', label: 'Template dựng ngắn'},
  ],
  lessons: [
    {id: 'image', label: 'Hình & nhân vật AI'}, {id: 'edit', label: 'Quay & dựng'}, {id: 'sound', label: 'Âm thanh'},
    {id: 'motion', label: 'Chữ & motion'}, {id: 'script', label: 'Kịch bản & phim mẫu'},
  ],
};
/** Showcase chips: how the screen is presented (owner 2026-11-11 form), kept out of JOBS because Showcase items are not
 * knowledge.json items. */
export const SHOWCASE_JOBS = [
    {id: 'closeup', label: 'Cận cảnh & chi tiết'}, {id: 'device', label: 'Thiết bị trong cảnh thật'}, {id: 'camera', label: 'Camera & phối cảnh'},
    {id: 'layout', label: 'Lưới & khung bìa'}, {id: 'world', label: 'Kính & thế giới sản phẩm'},
];
/** A Showcase pattern's job: every pattern is listed once, so a reference files under its main (first) pattern. A new pattern
 * with no row here falls into the last job and the test names it. */
export const SHOWCASE_PATTERN_JOB = {
  'feature-closeup-fade': 'closeup', 'perspective-closeup-dof': 'closeup', 'cursor-demo-loop': 'closeup',
  'device-in-context-photo': 'device', 'device-on-material': 'device', 'monitor-dark-rig': 'device',
  'camera-dolly-plane': 'camera', 'exploded-layers': 'camera', 'device-corner-angle': 'camera',
  'bento-feature-grid': 'layout', 'cover-frame-labels': 'layout', 'brand-construction-split': 'layout', 'flow-steps-beside-device': 'layout',
  'outside-in-sequence': 'layout', 'problem-solution-overlap': 'layout', 'architecture-flowchart': 'layout', 'split-theme-diagonal': 'layout',
  'glass-on-themed-ground': 'world', 'studio-window-ground': 'world',
};
export const showcaseJob = patternId => SHOWCASE_PATTERN_JOB[patternId] ?? SHOWCASE_JOBS.at(-1).id;
/** The library each kind is filed in for jobs (same homes as library-groups.mjs KIND_HOME). */
export const JOB_SCOPE = {
  cinematic: 'craft', move: 'craft', recipe: 'craft', technique: 'craft', template: 'craft',
  ref: 'references', link: 'references', prompt: 'references',
  look: 'styles', art: 'styles', style: 'styles', editstyle: 'styles',
  practice: 'lessons', resource: 'lessons',
};
export const CRAFT_KINDS = Object.keys(JOB_SCOPE).filter((k) => JOB_SCOPE[k] === 'craft');

const fam = (re) => (i) => re.test(i.family ?? '');
const tag = (re) => (i) => (i.tags ?? []).some((t) => re.test(t));
// a tag guessed from words (EditAtlas autoTags: "zoom" → sfx, "glow" → ui) never moves an item out of the job its category
// and family give it (MF-LIB-031: Crash Zoom was filed under Âm thanh, Bloom under Đồ hoạ)
const ownTag = (re) => (i) => !i.autoTags && tag(re)(i);
const need = (...ids) => (i) => (i.needs ?? []).some((n) => ids.includes(n));
// extra first: a code-made film style's extra starts with its category ("Evidence Films · 2d")
const text = (re) => (i) => re.test([i.extra, i.title, i.summary].filter(Boolean).join(' · '));
const RULES = {
  craft: [
    ['recipe', (i) => i.kind === 'recipe' || i.kind === 'template' || i.family === 'Story & format'],
    ['shots', (i) => ['broll', 'footage'].includes(i.category) && !/Camera|Light|Color/.test(i.family ?? '')],
    ['sound', (i) => i.category === 'audio' || ownTag(/^sfx$/)(i) || /J-cut|L-cut/.test(i.title)],
    ['delivery', (i) => i.category === 'delivery'],
    ['transition', (i) => i.category === 'transition' || fam(/Transitions|Cuts & editorial|Wipes/)(i) || ownTag(/^(morph-chain|match-cut|focus-pull)$/)(i) || /Cut on action/.test(i.title)],
    ['text', (i) => i.category === 'captions' || fam(/Typography|Caption/)(i) || /Subtitle|Caption|Typograph/.test(i.title) || ownTag(/^(kinetic-type|lyric|caption)$/)(i)],
    ['camera', (i) => fam(/Camera|Parallax|lenses|shot sizes/i)(i) || ownTag(/^camera$/)(i) || (i.kind === 'cinematic' && /reveal|Locked/.test(i.title)) || /Camera|Zoom|Orbit|Punch|Dolly|Push|Turntable|Rack Focus|Fly-?through/i.test(i.title)],
    ['graphics', (i) => fam(/UI, app|Shape|Data vis|Infographic|Logos|Backgrounds|Motion & graphics|Geometric|Editorial composition|Physics & character/)(i) || ownTag(/^(ui|counter|data-viz|hand-drawn|logo-reveal|cursor|3d)$/)(i)],
    ['color', (i) => i.category === 'color' || fam(/Color|Light & setting|Film, retro/)(i)],
    ['vfx', (i) => i.category === 'vfx' || fam(/Glow|Glitch|Particles|Fire|Water|Destruction|Distortion|Stylization|3D|Effects|Compositing|Time/)(i)],
  ],
  // a reference is filed by the kind of video it teaches; the narrow kinds win over the broad ones
  references: [
    ['lyric', need('lyric-video')], ['sound', need('sound-design')], ['fun', need('meme-fun')],
    ['people', need('real-person', 'ai-character', 'ai-scene-direction')], ['promo3d', need('product-promo-3d')],
    ['product', need('ui-showcase', 'product-feature')], ['explainer', need('explainer-infographic', 'kinetic-explainer', 'mascot-explainer', 'voice-essay')],
    ['motion', need('motion-reel', 'story-transition')],
  ],
  // a style is filed by what its picture is made of (category of the code-made film styles, the registry family, words)
  styles: [
    ['template', (i) => i.kind === 'editstyle'],
    ['ui', (i) => text(/^Information & Keynote|modern-ui|hybrid-cinematic-ui|Screen-first|UI Explainer/)(i)],
    ['material', (i) => text(/^Materials & 3D|\b3D\b|CGI|Clay|Plush|Yarn|Felt|Papercraft|Diorama|Low-Poly|Isometric Journey/i)(i)],
    ['drawn', (i) => text(/^(Hand-drawn & Painting|Cartoon & Anime|East Asian Traditions|Games)|Cel|Gouache|Watercolor|Sketchnote|Mascot|Painted|2D Animation/)(i)],
    ['graphic', (i) => text(/^(Graphic & Type|Print & Printmaking)|Riso|graphic-noir|Graphic Noir|modern-kinetic|Modern Kinetic/)(i)],
    ['cinema', () => true],
  ],
  // a lesson is filed by the production step it guards
  lessons: [
    ['image', tag(/^(character-consistency|blocking)$/)],
    ['sound', (i) => tag(/^(sfx|music)$/)(i) || (need('sound-design')(i) && (i.needs ?? []).length === 1)],
    ['edit', (i) => tag(/^match-cut$/)(i) || text(/camera|góc máy|cắt cảnh|bố trí máy|quay phim|J-cut/i)(i)],
    ['motion', (i) => tag(/^(kinetic-type|caption)$/)(i) || text(/motion|Remotion|phong cách phim/i)(i)],
  ],
};
/** The job of one item in its library, or null when its kind has no library with jobs. */
export function itemJob(item) {
  const scope = JOB_SCOPE[item?.kind]; if (!scope) return null;
  return RULES[scope].find(([, test]) => test(item))?.[0] ?? JOBS[scope].at(-1).id;
}

// Âm thanh (owner 2026-11-11 form "Cả hai thêm chip theo việc", option "Mở đầu/gây chú ý · Chuyển cảnh · Click & UI · Không
// khí · Nhạc nền theo cảm xúc … Bỏ lọc Nguồn khỏi rail"). Sounds are not knowledge.json items (their data is
// universal-assets/sound-effect/index.json + shared/video/sfx.json events + shared/video/music-beds.json), so they keep their
// own list here instead of a JOBS scope; PH extra-libraries.mjs reads it. "Giọng & tiếng động" is the fallback (AI default, not
// owner-confirmed): voices, reactions, foley and cartoon gags that none of the five jobs names.
export const SOUND_JOBS = [
  {id: 'hook', label: 'Mở đầu & gây chú ý'}, {id: 'transition', label: 'Chuyển cảnh'}, {id: 'ui', label: 'Click & UI'},
  {id: 'ambience', label: 'Không khí'}, {id: 'music', label: 'Nhạc nền theo cảm xúc'}, {id: 'other', label: 'Giọng & tiếng động'},
];
// The on-screen events of shared/video/sfx.json say what a sound was picked for, so they win over its category.
const SOUND_EVENT_JOB = {
  'don-len-truoc-mot-reveal-con-so-tieu-de-ket-luan': 'hook', 'cham-day-sau-riser-su-that-bat-ngo-con-so-lon': 'hook', 'diem-nhan-so-lieu-hoac-goi-y-nho': 'hook',
  'doi-chuong-chuyen-canh-lon': 'transition', 'the-vat-truot-hoac-bay-vao': 'transition', 'camera-xoay-hoac-lia-nhanh-lac-dau': 'transition', 'lat-trang-mo-tai-lieu': 'transition',
  'con-tro-bam-cham-ui': 'ui', 'vat-nho-xuat-hien-chip-badge-icon': 'ui', 'dem-tung-buoc-thoi-gian-troi': 'ui', 'dung-xong-duoc-duyet': 'ui', 'che-tu-khong-noi-duoc': 'ui',
  'cang-thang-lo-cho-doi': 'ambience',
};
const SOUND_RULES = [
  ['hook', (s) => ['impact', 'boom', 'hit', 'riser', 'bell'].includes(s.category) || (s.category === 'music' && s.duration_s < 4)],
  ['transition', (s) => ['whoosh', 'glitch', 'paper'].includes(s.category)],
  ['ui', (s) => ['ui', 'click', 'typing', 'pop', 'chime'].includes(s.category)],
  ['ambience', (s) => ['ambience', 'nature'].includes(s.category)],
  ['music', (s) => s.category === 'music'],
  // sci-fi and magic sounds by what their name says they do
  ['hook', (s) => s.category === 'magic' || (s.category === 'scifi' && /burst|zap|laser|charge|power|forcefield/.test(s.title))],
  ['ui', (s) => s.category === 'scifi' && /terminal|minimize|maximize|scroll|switch|data|beep/.test(s.title)],
  ['transition', (s) => s.category === 'scifi' && /flyer|pass|rev|spin|slowing|whoosh|swoosh|door/.test(s.title)],
  ['ambience', (s) => s.category === 'scifi' && /hum|throb|drone|engine|motor|thruster|loop/.test(s.title)],
];
/** The one job of a sound: its first sfx.json event that names a job, else the first category rule, else "other".
 *  A music bed (music-beds.json) is always "music". */
export function soundJob(sound, events = []) {
  if (sound?.use) return 'music';
  for (const e of events) if (SOUND_EVENT_JOB[e]) return SOUND_EVENT_JOB[e];
  return SOUND_RULES.find(([, test]) => test(sound ?? {}))?.[0] ?? 'other';
}
