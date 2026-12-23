// Link-only save for the video reference library (owner 2026-11-10, "hai tầng": save now with what the page itself
// says, no AI and no media download; analyse or download later). A link lands in `pending` of
// shared/video/references/references.json, the list that already holds references whose media is not saved.
// Used by `node tooling/video/references.mjs link <url>`; nothing here writes outside the index file it is given.
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';

const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** True for loopback, private, link-local, CGNAT, multicast and unspecified addresses (IPv4 and IPv6). */
export function isPrivateAddress(address) {
  const kind = net.isIP(address);
  if (kind === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (kind === 6) {
    const low = address.toLowerCase();
    const mapped = low.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return low === '::' || low === '::1' || /^f[cd]/.test(low) || /^fe[89ab]/.test(low) || low.startsWith('ff') || low.startsWith('::ffff:') || low.startsWith('64:ff9b:');
  }
  return true;
}

/** A public http(s) page address, or an Error with a short reason. No credentials, default ports only. */
export function checkLinkUrl(raw) {
  let url;
  try { url = new URL(String(raw ?? '').trim()); } catch { throw Error('This link is not valid.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('Only http and https links work here.');
  if (url.username || url.password || url.port) throw Error('The link must not carry a login or its own port.');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes('.') && !net.isIP(host)) throw Error('The link must point to a public page.');
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home|test)$/.test(host) || (net.isIP(host) && isPrivateAddress(host))) throw Error('The link must point to a public page.');
  if (url.href.length > 600) throw Error('The link is too long.');
  url.hash = '';
  return url;
}

/** The same video named two ways is one link: drop tracking parameters, the www/m prefix and a trailing slash. */
export function linkKey(raw) {
  try {
    const url = new URL(raw);
    const yt = youtubeId(url.href);
    if (yt) return `youtube:${yt}`;
    for (const name of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|si$|igsh$|is_from_webapp$|sender_device$|feature$|t$|ref$|ref_src$|s$)/.test(name)) url.searchParams.delete(name);
    url.searchParams.sort();
    return `${url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '')}${url.pathname.replace(/\/+$/, '')}${url.search}`.toLowerCase();
  } catch { return String(raw ?? ''); }
}

export function youtubeId(raw) {
  try {
    const url = new URL(raw), host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1).split('/')[0]
      : host === 'youtube.com' ? (url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1])
      : null;
    return /^[A-Za-z0-9_-]{11}$/.test(id ?? '') ? id : null;
  } catch { return null; }
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
  if (code[0] !== '#') return entities[code.toLowerCase()] ?? all;
  const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return Number.isFinite(point) && point > 0 && point < 0x110000 ? String.fromCodePoint(point) : '';
});

/** Title, description, site and author as the page declares them in its <head> (Open Graph first). Text only. */
export function readPageMeta(html) {
  const head = String(html ?? '').slice(0, 400_000), meta = new Map();
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attr = name => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find(v => v !== undefined);
    const key = (attr('property') ?? attr('name') ?? '').toLowerCase(), value = attr('content');
    if (key && value && !meta.has(key)) meta.set(key, decode(value));
  }
  const pick = (...keys) => keys.map(k => meta.get(k)).find(Boolean) ?? '';
  return {
    title: text(pick('og:title', 'twitter:title') || decode(head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? ''), 200),
    description: text(pick('og:description', 'twitter:description', 'description'), 400),
    site: text(pick('og:site_name', 'application-name'), 80),
    creator: text(pick('author', 'article:author', 'twitter:creator'), 120),
  };
}

async function publicHost(hostname, lookup) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) { if (isPrivateAddress(host)) throw Error('The link must point to a public page.'); return; }
  const found = await lookup(host, { all: true });
  if (!found.length || found.some(a => isPrivateAddress(a.address))) throw Error('The link must point to a public page.');
}

/**
 * Read what the page says about itself. One GET with a generic client name, redirects followed by hand (each hop
 * checked again), HTML only, capped in time and size. Returns {} fields left empty when the page gives nothing.
 */
export async function fetchLinkMeta(url, { fetchImpl = fetch, lookup = dns.lookup, timeoutMs = 8000, maxBytes = 600_000 } = {}) {
  const signal = AbortSignal.timeout(timeoutMs), headers = { 'user-agent': 'Mozilla/5.0 (compatible; link-preview)', accept: 'text/html,application/json;q=0.9', 'accept-language': 'vi,en;q=0.8' };
  const yt = youtubeId(url.href);
  let target = yt ? new URL(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${yt}`)}`) : url;
  for (let hop = 0; hop < 4; hop++) {
    checkLinkUrl(target.href); await publicHost(target.hostname, lookup);
    const res = await fetchImpl(target.href, { redirect: 'manual', signal, headers });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { await res.body?.cancel?.(); target = new URL(res.headers.get('location'), target); continue; }
    if (!res.ok) throw Error(`The page answered with code ${res.status}.`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/html|application\/(xhtml\+xml|json)/i.test(type)) throw Error('The link is not a web page.');
    const chunks = []; let size = 0;
    for await (const chunk of res.body) { size += chunk.length; chunks.push(chunk); if (size >= maxBytes) break; }
    const body = Buffer.concat(chunks).toString('utf8');
    if (yt) {
      let data = {}; try { data = JSON.parse(body); } catch { /* fall through with empty fields */ }
      return { title: text(data.title, 200), description: '', site: 'YouTube', creator: text(data.author_name, 120) };
    }
    return readPageMeta(body);
  }
  throw Error('The link redirects too many times.');
}

/** First need whose match words appear in the text, in the vocabulary's own priority order; '' when none does. */
export function matchNeed(needs, sample) {
  const low = String(sample ?? '').toLowerCase();
  const ordered = (Array.isArray(needs) ? needs : []).filter(n => typeof n?.id === 'string' && typeof n.match === 'string' && n.match && n.match.length <= 600)
    .sort((a, b) => (a.matchOrder ?? 99) - (b.matchOrder ?? 99));
  for (const need of ordered) { try { if (new RegExp(need.match, 'i').test(low)) return need.id; } catch { /* a bad pattern names nothing */ } }
  return '';
}

const slug = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The `pending` row for a link. Needs are a keyword guess, marked `autoTags` so a reader knows nobody checked it. */
export function pendingEntry({ url, meta = {}, needs = [], today, taken = new Set() }) {
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, ''), yt = youtubeId(url.href);
  const title = text(meta.title, 200) || `${host}${url.pathname}`.slice(0, 120);
  const base = (slug(`${host.split('.')[0]}-${title}`).slice(0, 56).replace(/-+$/, '') || 'link');
  let id = base; for (let n = 2; taken.has(id); n++) id = `${base.slice(0, 52)}-${n}`;
  const category = matchNeed(needs, `${title} ${meta.description ?? ''}`);
  return {
    id, title, sourceUrl: url.href,
    ...(text(meta.creator, 120) ? { creator: text(meta.creator, 120) } : {}),
    why: 'Lưu nhanh bằng link từ Production House: chỉ có thông tin trang tự khai, chưa tải media, chưa phân tích. Tải từng file cần owner đồng ý.',
    savedAt: today,
    ...(text(meta.description, 400) ? { description: text(meta.description, 400) } : {}),
    ...(text(meta.site, 80) ? { site: text(meta.site, 80) } : {}),
    ...(yt ? { thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` } : {}),
    ...(category ? { category, autoTags: true } : {}),
  };
}

/**
 * Add a link to `pending` in the index file. A link already saved (as a reference or as pending) is never added
 * twice. `meta` may be passed in; otherwise the page is read with fetchLinkMeta, and a page that cannot be read
 * still saves with the address as its title.
 */
export async function saveLink({ indexPath, needsPath, rawUrl, meta = null, today = new Date().toISOString().slice(0, 10), fetchOptions = {} }) {
  const url = checkLinkUrl(rawUrl), key = linkKey(url.href);
  const read = () => JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const known = data => [...(data.references ?? []), ...(data.pending ?? [])].find(r => r.sourceUrl && linkKey(r.sourceUrl) === key);
  const before = known(read());
  if (before) return { status: 'duplicate', id: before.id, title: before.title };
  let found = meta, note = '';
  if (!found) { try { found = await fetchLinkMeta(url, fetchOptions); } catch (error) { found = {}; note = error.message; } }
  const needs = needsPath && fs.existsSync(needsPath) ? JSON.parse(fs.readFileSync(needsPath, 'utf8')).needs ?? [] : [];
  const data = read(), again = known(data);
  if (again) return { status: 'duplicate', id: again.id, title: again.title };
  const taken = new Set([...(data.references ?? []), ...(data.pending ?? [])].map(r => r.id));
  const entry = pendingEntry({ url, meta: found, needs, today, taken });
  data.pending = [...(data.pending ?? []), entry];
  fs.writeFileSync(indexPath, JSON.stringify(data, null, 2) + '\n');
  return { status: 'added', id: entry.id, title: entry.title, need: entry.category ?? '', ...(note ? { note } : {}) };
}
