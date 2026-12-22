// Shared art-style library (exploration catalog). Read-only reference: frames, style DNA, production route and the
// prompt that made each frame. It never generates, approves or registers a style; official styles stay in
// shared/video/style-registry.json.
import { skeleton } from './ui-states.mjs';
export const styleGroups = { material: 'Chất liệu thủ công', painted: 'Vẽ tay & in', flat: 'Phẳng & nhân vật', cinematic: '3D & anime điện ảnh' };
export const styleSource = 'shared/video/art-styles.json';
export const styleEndpoint = '/production-house/guides/art-styles.json';
export const useLabels = { personal: 'Kênh cá nhân' };
const effortLabels = { S: 'Dễ', M: 'Vừa', L: 'Công lớn' };
const hosts = new Set(['dev.to', 'www.thedrum.com', 'www.remotion.dev', 'en.wikipedia.org', 'www.youtube.com', 'www.opus.pro', 'www.behance.net', 'www.itsnicethat.com', 'jackbdu.com', 'artbyren.com', 'higgsfield.ai', 'garagefarm.net']);

export function safeStyleUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) throw Error('Unsafe reference URL');
  return url.href;
}
export const bannedModel = model => /nano[\s_-]*banana/i.test(model);
export const coverFrame = s => s.frames.find(f => f.reference) ?? s.frames[0];
export function frameUrl(styleId, file) {
  return '/production-house/style-frame?' + new URLSearchParams({ style: styleId, file });
}
export function validateStyles(data) {
  if (data?.schemaVersion !== 1 || data.authority !== 'reference-only' || !Array.isArray(data.styles) || data.styles.length > 200) throw Error('Invalid style catalog');
  const str = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 2400;
  const ids = new Set();
  for (const s of data.styles) {
    if (typeof s.id !== 'string' || !/^[a-z][a-z0-9-]{1,60}$/.test(s.id) || ids.has(s.id) || !/^[1-9][0-9]{0,5}$/.test(s.revision ?? '') || !Object.hasOwn(styleGroups, s.group)) throw Error('Invalid style identity');
    ids.add(s.id);
    if (!['title', 'english', 'summary', 'texture', 'motion', 'production', 'risks', 'prompt'].every(k => str(s[k])) || !['exploration', 'candidate', 'approved'].includes(s.status)) throw Error('Invalid style content');
    if (!Object.hasOwn(effortLabels, s.effort) || !Array.isArray(s.bestFor) || !s.bestFor.length || s.bestFor.some(u => !/^[a-z][a-z0-9-]{0,70}$/.test(u))) throw Error('Invalid style usage');
    if (!Array.isArray(s.palette) || !s.palette.length || s.palette.length > 10 || s.palette.some(p => !/^#[0-9A-F]{6}$/i.test(p?.hex ?? '') || !str(p.role))) throw Error('Invalid palette');
    if (!Array.isArray(s.fonts) || !s.fonts.length || !s.fonts.every(str)) throw Error('Invalid fonts');
    if (!Array.isArray(s.frames) || !s.frames.length || s.frames.length > 8 || s.frames.some(f => !/^[a-z0-9][a-z0-9-]{0,60}\.jpg$/.test(f?.file ?? '') || !str(f.model) || !str(f.note) || typeof f.reference !== 'boolean' || (f.reference === false && !str(f.referenceBlockedReason)))) throw Error('Invalid frames');
    // Owner banned nano_banana_2 (and nano_banana_pro, which routes to it) on 2026-09-30: such frames may be shown, never offered as references.
    if (s.frames.some(f => bannedModel(f.model) && f.reference !== false)) throw Error('Banned-model frame marked as reference');
    if (!Array.isArray(s.references) || s.references.length > 8 || s.references.some(r => !str(r?.label))) throw Error('Invalid references');
    s.references.forEach(r => safeStyleUrl(r.url));
    if (!Array.isArray(s.related?.higgsfieldPresets) || !s.related.higgsfieldPresets.every(str) || !(s.related.upgradeOf === null || /^[a-z][a-z0-9-]{1,60}$/.test(s.related.upgradeOf))) throw Error('Invalid relations');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedAt ?? '')) throw Error('Invalid date');
  }
  return data;
}
export function searchStyles(data, query = '', group = '') {
  const normalize = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean);
  return data.styles.filter(s => (!group || s.group === group) && tokens.every(w => normalize([s.title, s.english, s.summary, ...s.related.higgsfieldPresets, ...s.bestFor.map(u => useLabels[u] ?? u)].join(' ')).includes(w)));
}

export function createStyleLibrary({ root, sidebar = null, headerControls = null, document, fetcher = fetch, clipboard = navigator.clipboard, onNavigate }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (label, fn, cls = 'button') => { const b = el('button', label, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let generation = 0, data = null;
  const heading = text => { const h = el('h2', text); h.tabIndex = -1; return h; };
  function nav(params, delta) { const next = new URLSearchParams(params); for (const [k, v] of Object.entries(delta)) { if (v) next.set(k, v); else next.delete(k); } onNavigate('#' + next.toString()); }
  function dispose() { generation++; if (sidebar) { sidebar.replaceChildren(); sidebar.hidden = true; } if (headerControls) { headerControls.replaceChildren(); headerControls.hidden = true; } }
  function image(s, f, cls) {
    const img = el('img', undefined, cls); img.src = frameUrl(s.id, f.file); img.alt = `${s.title} · ${f.model}`; img.loading = 'lazy'; img.width = 540; img.height = 960;
    img.addEventListener('error', () => { img.hidden = true; img.after(el('p', 'Không tải được ảnh mẫu (thiếu file trong shared/video/art-styles).', 'empty')); }, { once: true });
    return img;
  }
  function groupFilters(selected, onSelect) {
    const filters = el('div', undefined, sidebar ? 'rail-technique-groups' : 'technique-filters');
    filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Nhóm style');
    for (const [key, title] of [['', 'Tất cả'], ...Object.entries(styleGroups)]) {
      const b = button(title, () => onSelect(key), sidebar ? 'rail-nav-item' : 'button'); b.dataset.group = key;
      b.setAttribute('aria-pressed', String(key === selected));
      if (sidebar) { b.textContent = ''; b.setAttribute('aria-label', title); const label = el('span', title, 'rail-nav-label'); label.title = title; b.append(label, el('span', String(data.styles.filter(s => !key || s.group === key).length), 'rail-count')); }
      filters.append(b);
    }
    if (sidebar) { const section = el('section', undefined, 'rail-group-section'); section.append(el('p', 'Nhóm style', 'rail-section-label'), filters); sidebar.replaceChildren(section); }
    return filters;
  }
  async function show(params) {
    params = new URLSearchParams(params);
    dispose(); const request = generation;
    if (sidebar) sidebar.hidden = false;
    root.replaceChildren(skeleton(document, { label: 'Đang đọc thư viện style…' })); root.setAttribute('aria-busy', 'true');
    try {
      const res = await fetcher(styleEndpoint, { cache: 'no-store' }); if (!res.ok) throw Error('Unavailable');
      const loaded = validateStyles(await res.json()); if (request !== generation) return; data = loaded;
      root.setAttribute('aria-busy', 'false'); root.replaceChildren();
      if (params.get('style')) detail(params); else browse(params);
    } catch {
      if (request !== generation) return;
      data = null; root.setAttribute('aria-busy', 'false');
      root.replaceChildren(el('p', 'Chưa tải được thư viện style hợp lệ. Nội dung cũ không được hiển thị.', 'empty'), button('Thử tải lại', () => show(params)));
    }
  }
  function browse(params) {
    // PH header strip (head-only .ph-card): library name, live result count, one hint line (owner 2026-10-15).
    const libraryHead = (title, badge, hint) => { const strip = el('section', undefined, 'ph-card is-empty library-head'), head = el('header', undefined, 'ph-card-head'), text = el('div'), h = el('h2', title); h.append(badge); text.append(h, hint); head.append(text); strip.dataset.body = 'flat'; strip.append(head); return strip; };
    const search = el('input'); search.type = 'search'; search.value = params.get('q') || ''; search.placeholder = 'Tìm style, chất liệu, preset…'; search.setAttribute('aria-label', 'Tìm style');
    let group = Object.hasOwn(styleGroups, params.get('group')) ? params.get('group') : '';
    const filters = groupFilters(group, key => { group = key; update(); });
    const count = el('p', '', 'muted'); count.setAttribute('role', 'status');
    const cards = el('div', undefined, 'style-grid'), badge = el('span', '', 'ph-badge');
    function update() {
      const results = searchStyles(data, search.value, group); count.textContent = `${results.length} / ${data.styles.length} style`; badge.textContent = String(results.length);
      for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.group === group));
      cards.replaceChildren();
      for (const s of results) {
        const open = () => nav(params, { style: s.id, revision: s.revision, q: search.value, group });
        const card = el('article', undefined, 'style-card');
        const first = coverFrame(s);
        const cover = button('', open, 'style-cover'); cover.setAttribute('aria-label', 'Xem style ' + s.title); cover.append(image(s, first, 'style-cover-img'));
        const swatches = el('div', undefined, 'style-swatches'); swatches.setAttribute('aria-hidden', 'true');
        s.palette.forEach(p => { const sw = el('span'); sw.style.background = p.hex; sw.title = `${p.hex} · ${p.role}`; swatches.append(sw); });
        if (!first.reference) card.append(el('p', 'Chưa có ảnh mẫu dùng được làm tham chiếu', 'style-blocked'));
        card.append(cover, el('small', `${styleGroups[s.group]} · ${effortLabels[s.effort]}${s.related.upgradeOf ? ' · nâng cấp ' + s.related.upgradeOf : ''}`), el('h3', s.title), el('p', s.english, 'muted'), swatches, el('p', s.summary), el('p', s.bestFor.map(u => useLabels[u] ?? u).join(' · '), 'muted'), button('Xem ' + s.title, open));
        cards.append(card);
      }
      if (!results.length) cards.append(el('p', 'Không có style khớp. Thử từ ngắn hơn hoặc bỏ bộ lọc.', 'empty'), button('Xóa tìm kiếm & bộ lọc', () => { search.value = ''; group = ''; update(); }));
    }
    search.addEventListener('input', update);
    if (headerControls) { headerControls.hidden = false; headerControls.append(search, count); } else root.append(search, count);
    if (!sidebar) root.append(filters);
    root.append(libraryHead('Style vẽ thử nghiệm', badge, el('p', 'Style đang khám phá, chưa duyệt. Ảnh mẫu do AI tạo để so sánh hướng thẩm mỹ, không phải asset sản xuất.', 'ph-card-hint')), cards); update();
  }
  function detail(params) {
    // Two-tone card for the AI handoff (owner 2026-10-15): title and hint in the head, the copy action on the right.
    const handoffCard = (title, hint, action, ...content) => { const card = el('section', undefined, 'ph-card technique-handoff'), head = el('header', undefined, 'ph-card-head'), text = el('div'), actions = el('div', undefined, 'ph-card-actions'), body = el('div', undefined, 'ph-card-body'); text.append(el('h2', title)); if (hint) text.append(el('p', hint, 'ph-card-hint')); actions.append(action); head.append(text, actions); body.append(...content); card.append(head, body); return card; };
    { const back = button('Danh sách style', () => nav(params, { style: '', revision: '' })); back.dataset.arrow = 'back'; root.append(back); }
    const s = data.styles.find(x => x.id === params.get('style'));
    if (sidebar) groupFilters(s?.group || '', group => nav(params, { style: '', revision: '', group }));
    if (!s || (params.get('revision') && params.get('revision') !== s.revision)) {
      root.append(heading(s ? 'Phiên bản style không còn khớp' : 'Không tìm thấy style này'), el('p', 'Không tự thay bằng mục khác.', 'muted'));
      if (s) root.append(button('Mở phiên bản hiện tại', () => nav(params, { revision: s.revision })));
      return;
    }
    const head = el('header', undefined, 'technique-detail-head');
    head.append(el('small', `${styleGroups[s.group]} · ${s.id} @ ${s.revision} · ${s.status === 'exploration' ? 'đang khám phá' : s.status}`), heading(s.title), el('p', s.english, 'muted'), el('p', s.summary));
    root.append(head);
    const frames = el('section', undefined, 'style-frames'); frames.setAttribute('aria-label', 'Ảnh mẫu');
    for (const f of s.frames) { const fig = el('figure'); fig.append(image(s, f, 'style-frame-img'), el('figcaption', `${f.model} · ${f.note}`)); if (!f.reference) fig.append(el('p', 'Không dùng làm tham chiếu: ' + f.referenceBlockedReason, 'style-blocked')); frames.append(fig); }
    root.append(frames);
    const dna = el('section', undefined, 'technique-applications');
    const palette = el('article'); palette.append(el('h3', 'Bảng màu'));
    const pl = el('ul', undefined, 'style-palette'); s.palette.forEach(p => { const li = el('li'); const sw = el('span', undefined, 'style-swatch'); sw.style.background = p.hex; li.append(sw, el('code', p.hex), el('span', ' ' + p.role)); pl.append(li); }); palette.append(pl);
    const type = el('article'); type.append(el('h3', 'Chữ & chất liệu'), el('p', s.fonts.join(' · ')), el('p', s.texture, 'muted'));
    const motion = el('article'); motion.append(el('h3', 'Chuyển động'), el('p', s.motion));
    dna.append(palette, type, motion); root.append(dna);
    const make = el('section', undefined, 'technique-prose');
    make.append(el('h3', 'Cách dựng trong studio'), el('p', s.production), el('p', `Độ khó: ${effortLabels[s.effort]} · Hợp nhất: ${s.bestFor.map(u => useLabels[u] ?? u).join(', ')}`), el('h3', 'Rủi ro'), el('p', s.risks));
    if (s.related.higgsfieldPresets.length) make.append(el('h3', 'Preset Higgsfield gần nhất'), el('p', s.related.higgsfieldPresets.join(' · ')));
    if (s.related.upgradeOf) make.append(el('p', `Nâng cấp từ style đã đăng ký: ${s.related.upgradeOf}`, 'muted'));
    root.append(make);
    const text = el('textarea'); text.readOnly = true; text.rows = 6; text.value = s.prompt; text.setAttribute('aria-label', 'Prompt tạo ảnh mẫu');
    const feedback = el('p', '', 'muted'); feedback.setAttribute('role', 'status');
    const copy = button('Sao chép cho AI', async () => {
      try { await clipboard.writeText(s.prompt); feedback.textContent = 'Đã sao chép prompt. Sinh ảnh mới vẫn cần duyệt chi phí riêng.'; }
      catch { feedback.textContent = 'Không truy cập được clipboard. Chọn nội dung ô prompt để sao chép.'; text.focus(); text.select(); }
    }, 'button primary');
    root.append(handoffCard('Prompt tạo ảnh mẫu', 'Dùng làm điểm xuất phát; chữ luôn làm bằng code, không để model ảnh viết chữ.', copy, text, feedback));
    const sources = el('details'); sources.append(el('summary', 'Nguồn tham khảo'), el('p', `Dữ liệu gốc: ${styleSource} · kiểm ngày ${s.checkedAt}.`, 'muted'));
    for (const r of s.references) { const a = el('a', r.label); a.dataset.arrow = 'external'; a.href = safeStyleUrl(r.url); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.referrerPolicy = 'no-referrer'; const p = el('p'); p.append(a); sources.append(p); }
    sources.append(el('p', 'Nguồn tham khảo không cấp quyền dùng lại hình ảnh của người khác.', 'muted'));
    root.append(sources);
  }
  return { show, dispose };
}
