import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {workspace,identity} from './workspace.mjs';
process.env.PH_DATA_DIR=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ph-test-')),'studio');
import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionHouseServer} from './tooling/production-house/server/server.mjs';
import {styleCommand} from './tooling/video/learn-style.mjs';
import {cachedCover,coverFile,repoSources} from './tooling/production-house/server/repo-covers.mjs';
import {artworkKeys,thumbnailArt} from './tooling/production-house/server/thumbnail-art.mjs';
import {validateKnowledge,coverSources,lowContrast} from './tooling/production-house/projector/knowledge-library.mjs';
import {loadActionRegistry} from './tooling/production-house/runner/registry.mjs';
test('Open the local studio, restore the five roles, read the sample movies',async t=>{
  const root=workspace(), server=createProductionHouseServer({workspaceRoot:root});
  loadActionRegistry(root);
  const {port}=await server.listen(); t.after(()=>server.close());
  const get=(route,options)=>fetch('http://127.0.0.1:'+port+route,options);
  assert.equal((await get('/production-house')).status,200);
  assert.ok((await (await get('/production-house')).text()).includes(identity(root)));
  assert.equal((await get('/__production-house/catalog',{headers:{'x-ph-workspace':'other'}})).status,409);
  assert.equal((await get('/__production-house/feedback-queue',{headers:{'x-ph-workspace':'other'}})).status,409);
  // PH-UI-001. Tokens and component recipes must work without a sibling design-system checkout.
  const shell=await (await get('/production-house')).text();
  assert.ok(shell.indexOf('wave-core.css')>=0 && shell.indexOf('wave-core.css')<shell.indexOf('styles.css'));
  const sheets = [];
  for(const css of ['wave-core','wave-components','styles','channels']) {
    assert.ok(shell.includes(css+'.css'));
    const res=await get('/production-house/assets/'+css+'.css');
    assert.equal(res.status,200);
    assert.match(res.headers.get('content-type'),/text\/css/);
    sheets.push(await res.text());
  }
  assert.match(sheets[0],/wave-provenance/);
  // A missing token silently invalidates the entire declaration on a standalone machine.
  const css = sheets.join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]));
  const required = new Set([...css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map(m=>m[1]));
  assert.deepEqual([...required].filter(name=>!defined.has(name)),[]);
  const calendar=await get('/__production-house/schedule');
  assert.equal(calendar.status,200);
  assert.deepEqual((await calendar.json()).posts,[]);
  const endpoint='/production-house/thumbnail.svg?kind=editstyle&id=';
  const thumbnail=await get(endpoint+'glitch-drop');
  assert.equal(thumbnail.status,200);
  assert.match(thumbnail.headers.get('content-type'),/^image\/svg\+xml/);
  assert.equal(await thumbnail.text(),thumbnailArt('editstyle','glitch-drop'));
  assert.equal((await get(endpoint+'glitch-drop',{method:'HEAD'})).status,200);
  for(const id of ['unknown','..%2Fsecret','%3Cscript%3E','constructor']) assert.equal((await get(endpoint+id)).status,404);
  assert.deepEqual((await (await get('/production-house/library-covers.json')).json()).artworkKeys,artworkKeys);
  for (const badId of ['..%2Fsecret','unknown','__proto__']) {
    assert.equal((await get('/production-house/repo-cover.jpg?id='+badId)).status,404);
  }
  const catalog=await (await get('/__production-house/catalog')).json();
  for (const slug of ['pop','bloom']) assert.ok(catalog.productions.some(p=>p.ownerPath==='projects/demo/'+slug));
  const data=validateKnowledge(await (await get('/production-house/guides/video-knowledge.json')).json());
  for (const item of data.items.filter(i=>i.sample&&!i.sample.learned)){
    assert.equal((await get('/production-house/style-sample?id='+item.id+'&as=video',{headers:{Range:'bytes=0-9'}})).status,206);
  }
  const original=await styleCommand(root,['show','style:toy-mix-35-20261221']);
  const mix=await styleCommand(root,['mix','A garden',...original.sample.ingredients.map(i=>i.key+'='+i.role)]);
  assert.equal(mix.ingredients.length,5);
  assert.match(mix.text,/Camera · POP/);
  assert.equal((await get('/__production-house/workspace-learn',{method:'POST'})).status,403);
});

test('Visual catalog has distinct, self-contained previews and preserves full-size sources',()=>{
  const pictures=new Set();
  for(const key of artworkKeys) {
    const svg=thumbnailArt(...key.split(':'));
    assert.match(svg,/^<svg .*width="800" height="450"/);
    assert.doesNotMatch(svg,/undefined|NaN|Infinity|<script|<image|href=|<foreignObject|<text[^>]*>[^<]*<(?!\/text)/i,key);
    assert.ok(!pictures.has(svg),key);
    pictures.add(svg);
  }
  const data={artwork:new Set(artworkKeys),covers:new Set()};
  const catalog=JSON.parse(fs.readFileSync(new URL('./shared/video/knowledge.json',import.meta.url)));
  for(const it of catalog.items.filter(i=>['editstyle','template','style'].includes(i.kind)&&!i.demoSlug)) {
    assert.ok(coverSources(it,data).some(url=>url.includes('/thumbnail.svg?')),it.id);
  }
  const resources=JSON.parse(fs.readFileSync(new URL('./shared/video/resources.json',import.meta.url)));
  for(const {id} of resources) assert.ok(data.artwork.has('resource:'+id),id);
  for (const id of ['lowpoly-island','glass-product','countdown']) {
    const style={kind:'style',id};
    const poster='/production-house/style-poster?id='+id;
    const art='/production-house/thumbnail.svg?kind=style&id='+id;
    assert.deepEqual(coverSources(style,data),[poster,art]);
    assert.deepEqual(coverSources({...style,sourceOnly:true},data),[art]);
  }
  assert.match(coverSources({kind:'technique',id:'transition-dip-to-white',demo:true},data)[0],/editatlas-demo/);
  assert.deepEqual(coverSources({kind:'technique',id:'text-only'},data),[]);
  assert.match(coverSources({kind:'practice',id:'single-face-sheet',open:['#library=references&ref=example']},data)[0],/reference-media/);
  assert.ok(!coverSources({kind:'practice',id:'single-face-sheet',open:['#library=references&ref=../file']},data).some(s=>s.includes('reference-media')));
  assert.ok(lowContrast([0,0,0,255,2,2,2,255]));
  assert.ok(!lowContrast([0,0,0,255,230,230,230,255]));
});

// PH-UI-001. No network access or pre-populated caches are required.
test('Repository previews match both repository and lesson and fall back offline',()=>{
  const id='cpp-3d-styles', item={kind:'resource',id,open:['https://github.com/petergpt/cpp-3d-styles/blob/main/README.md']};
  const data={covers:new Set(),artwork:new Set(artworkKeys),repos:new Map()};
  const fallback=coverSources(item,data);
  assert.match(fallback[0],/thumbnail\.svg/);
  data.repos.set(id,repoSources.get(id).repo);
  assert.deepEqual(coverSources(item,data),['/production-house/repo-cover.jpg?id='+id,...fallback]);
  for (const open of [['https://github.com/petergpt/cpp-3d-styles-other'],['https://example.org'],[]]) {
    assert.deepEqual(coverSources({...item,open},data),fallback);
  }
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ph-cover-'));
  try {
    assert.equal(coverFile('../private',dir),null);
    assert.equal(cachedCover(id,dir),null);
    const file=coverFile(id,dir);
    fs.writeFileSync(file,'invalid');
    assert.equal(cachedCover(id,dir),null);
    const bytes=fs.readFileSync(new URL('./shared/video/film-styles/posters/brick-toy.jpg',import.meta.url));
    fs.writeFileSync(file,bytes);
    assert.deepEqual(cachedCover(id,dir),bytes);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  for (const {id,url} of JSON.parse(fs.readFileSync(new URL('./shared/video/resources.json',import.meta.url)))) {
    const {repo,ref}=repoSources.get(id);
    assert.ok(url.startsWith('https://github.com/'+repo+'/blob/'+ref+'/'),id);
  }
});

// PH-UI-001. Neither the style nor its recipe may use a linked participant's frame.
test('Live Testimonial uses bundled artwork even with a matching local movie',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ph-interview-'));
  const write=(file,data)=>{
    const target=path.join(root,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,JSON.stringify(data));
  };
  const ref='media-forge.live-testimonial@0.1.0',recipe='live-testimonial-clip';
  write('shared/video/style-registry.json',{styles:[{ref},{ref:'media-forge.live-testimonial@2.0.0'}]});
  write('shared/video/knowledge.json',{items:[{kind:'recipe',id:recipe}]});
  write('projects/interview/video.json',{styleRef:ref,recipeRef:'media-forge.recipe.'+recipe+'@1',master:'output/sample.mp4'});
  write('projects/interview/output/sample.mp4','private frame must never be read');
  const server=createProductionHouseServer({workspaceRoot:root,autoSync:false});
  const {port}=await server.listen();
  t.after(()=>server.close());
  const get=route=>fetch('http://127.0.0.1:'+port+route);
  const data=await (await get('/production-house/library-covers.json')).json();
  const poster=fs.readFileSync(new URL('./tooling/production-house/projector/live-testimonial.webp',import.meta.url));
  for(const [kind,id] of [['look',ref],['look','media-forge.live-testimonial@2.0.0'],['recipe',recipe]]) {
    const [url]=coverSources({kind,id},{covers:new Set(data.keys),artwork:new Set(data.artworkKeys)});
    const image=await get(url);
    assert.equal(image.status,200);
    assert.equal(image.headers.get('content-type'),'image/webp');
    assert.ok(poster.equals(Buffer.from(await image.arrayBuffer())));
    assert.equal((await get(url+'&extra=1')).status,400);
  }
  assert.equal(fs.existsSync(path.join(root,'.cache','library-covers')),false);
});
