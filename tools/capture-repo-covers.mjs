// PH-UI-001. Only public images selected in the checked-in manifest are requested.
// Decode frames in an isolated Chrome page; never navigate to the project or run its code.
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {coverCache, coverFile, repoSources} from '../tooling/production-house/server/repo-covers.mjs';

const requested = process.argv.slice(2);
const ids = requested.length ? [...new Set(requested)] : [...repoSources.keys()];
for (const id of ids) if (!repoSources.has(id)) throw Error('Unknown resource: ' + id);
const require = createRequire(import.meta.url);
let chromium;
try { ({chromium} = require('playwright')); }
catch { throw Error('Requires Chrome and optional Playwright. See README.md.'); }

function imageUrl({repo, ref, asset}) {
  if (asset === 'github-card') return 'https://opengraph.githubassets.com/' + ref + '/' + repo;
  if (asset.startsWith('https://')) return asset;
  return 'https://raw.githubusercontent.com/' + repo + '/' + ref + '/' + asset;
}

async function download(source) {
  const response = await fetch(imageUrl(source), {signal: AbortSignal.timeout(60000)});
  if (!response.ok) throw Error('HTTP ' + response.status);
  const type = response.headers.get('content-type')?.split(';')[0];
  if (!['image/webp','image/png','image/jpeg','image/gif','image/svg+xml'].includes(type)) throw Error('Expected an image');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 20 * 1024 * 1024) throw Error('Image exceeds 20 MiB');
    chunks.push(chunk);
  }
  return {type, data: Buffer.concat(chunks).toString('base64')};
}

async function render({type, data, source}) {
  const frames = source.frames ?? [source.frame ?? 0];
  document.body.style.backgroundColor = source.light ? '#fff' : '#101115';
  document.body.style.margin = '0';
  document.body.style.display = 'grid';
  const w = innerWidth, h = innerHeight / frames.length;
  const decoder = type !== 'image/svg+xml' && new ImageDecoder({
    type, data: Uint8Array.from(atob(data), c => c.charCodeAt(0))
  });
  try {
    for (const frameIndex of frames) {
      let image;
      if (decoder) {
        ({image} = await decoder.decode({frameIndex}));
      } else {
        image = new Image();
        image.src = 'data:image/svg+xml;base64,' + data;
        await image.decode();
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const width = image.displayWidth || image.naturalWidth;
      const height = image.displayHeight || image.naturalHeight;
      const scale = Math.min(w/width, h/height);
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, (w-width*scale)/2, (h-height*scale)/2, width*scale, height*scale);
      image.close?.();
      document.body.append(canvas);
    }
  } finally { if (decoder) decoder.close(); }
}

fs.mkdirSync(coverCache, {recursive:true});
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const page = await browser.newPage({viewport:{width:928,height:522}});
  const url = 'https://preview.invalid/';
  await page.route('**/*', route => route.request().url() === url
    ? route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'})
    : route.abort());
  for (const id of ids) {
    const source = repoSources.get(id);
    try {
      const asset = await download(source);
      await page.goto(url);
      await page.evaluate(render, {...asset, source});
      const bytes = await page.screenshot({type:'jpeg',quality:92});
      const file = coverFile(id), temp = file + '.' + randomUUID();
      fs.writeFileSync(temp, bytes, {flag:'wx'});
      fs.renameSync(temp, file);
      console.log('OK', id, source.repo);
    } catch (error) {
      process.exitCode = 1;
      console.error('FAILED', id, error.message);
    }
  }
} finally { await browser.close(); }
