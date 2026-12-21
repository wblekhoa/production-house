// PH-UI-001. Public Git fixtures, no requests and no user workspace.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {refreshSource,mergeStyles,sourceStatus,syncStyles,stylePoster,parseStyles} from '../tools/style-sources.mjs';
import {searchKnowledge,coverSources} from '../tooling/production-house/projector/knowledge-library.mjs';
import {composePrompt} from '../tooling/production-house/projector/style-mix.mjs';

const temp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'ph-feed-'));
const data=()=>({items:[],tags:[],needs:[]});
const jpg=fs.readFileSync(new URL('../shared/video/film-styles/posters/brick-toy.jpg',import.meta.url));
function fixture(files,ref='a'.repeat(40)){
  const calls=[];
  const tree=Object.entries(files).map(([path,b])=>({path,type:'blob',size:b.length,
    sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}));
  return {calls,fetch:async url=>{
    calls.push(url);
    if(url.startsWith('https://api.github.com/')) return Buffer.from(JSON.stringify({truncated:false,tree,sha:ref}));
    assert.ok(url.includes('/'+ref+'/'));
    return files[url.split('/'+ref+'/')[1]];
  }};
}
const mg='mg-styles-15';
const film={slug:'ink',name_en:'Ink',about_en:'Ink on paper',work_en:'Study',how_en:'Dry brush',poster:'videos/ink.jpg'};
const mgFiles=rows=>({'site/data.js':Buffer.from('window.FILMS = '+JSON.stringify(rows)+';'),
  'videos/ink.jpg':jpg,'demos/ink':Buffer.alloc(0)});
test('MG refresh pins blobs, reuses unchanged assets and preserves last good data on upstream failure',async()=>{
  const dir=temp(), a=fixture(mgFiles([film]));
  await refreshSource(mg,dir,a.fetch);
  const item=mergeStyles(data(),dir).items[0];
  assert.equal(item.id,'mg-ink');
  assert.equal(coverSources(item,{artwork:new Set(),covers:new Set()})[0],item.image);
  const key=item.image.split('=')[1];
  assert.deepEqual(stylePoster(key,dir),jpg);
  assert.equal(stylePoster('../'+key,dir),undefined);
  assert.equal(searchKnowledge(mergeStyles(data(),dir),'mg-ink')[0].id,item.id);
  assert.ok(JSON.stringify(composePrompt([{it:item,role:'Tạo hình'}],'Idea')).includes(item.open[0]));
  const b=fixture(mgFiles([{...film,name_en:'Ink II'}]),'b'.repeat(40));
  await refreshSource(mg,dir,b.fetch);
  assert.equal(b.calls.length,2);
  for(const bad of [mgFiles([film,film]),mgFiles([{...film,slug:'../escape'}]),{'site/data.js':Buffer.from('window.FILMS = []; run()')}]) {
    await assert.rejects(refreshSource(mg,dir,fixture(bad).fetch));
    assert.equal(mergeStyles(data(),dir).items[0].title,'Ink II');
  }
  fs.writeFileSync(path.join(dir,key),'broken');
  assert.equal(stylePoster(key,dir),undefined);
  await refreshSource(mg,dir,b.fetch);
  assert.deepEqual(stylePoster(key,dir),jpg);
});
test('Lemo updates the upstream link without duplicating curated styles or replacing private entries',async()=>{
  const dir=temp(), slug='paper';
  const f=fixture({'styleboard/catalog.json':Buffer.from(JSON.stringify([{slug,en:'Paper',cat_en:'Graphic',line:'Paper cut',uses:['Print']}])),
    'styles/paper/STYLE.md':Buffer.from('sample'),'styleboard/img/paper_0.jpg':jpg});
  await refreshSource('lemo-opuscar',dir,f.fetch);
  const d=data();
  d.items.push({id:slug,kind:'style',title:'Giấy',open:['https://github.com/lemomo-ai/lemo-opuscar/tree/main/styles/paper']});
  mergeStyles(d,dir);
  assert.equal(d.items.length,1);
  assert.equal(d.items[0].title,'Giấy');
  assert.match(d.items[0].open[0],/blob\/a{40}/);
  const local={kind:'style',id:slug,open:[],sample:{}};
  assert.deepEqual(mergeStyles({...data(),items:[local]},dir).items,[{kind:'style',id:slug,open:[],sample:{}}]);
});
test('C++ keys are independent of file numbering, optional language is not required',async()=>{
  const lib='skills/code-to-video-cpp/library/';
  const files=new Map([['viewer/data/scenes.json',{'01a':{look:'Wood',subjects:[]}}],
    ['viewer/data/metadata.json',{'01a':{terms:['oak']}}],
    [lib+'recipes/7.json',{id:'01a',number:7,style:'Wood',action:'Move',mechanism:'Carve'}]]);
  const run=()=>parseStyles('cpp-3d-styles',files,p=>files.get(p),p=>p);
  const [row]=await run();
  assert.equal(row.poster,lib+'stills/7.webp');
  assert.equal(row.key,'01a');
  files.delete(lib+'recipes/7.json');
  await assert.rejects(run(),/Incomplete/);
});
test('No automatic network until enabled. Fresh feeds skip, expired feeds refresh independently',async()=>{
  const dir=temp(),calls=[];
  const refresh=async id=>{calls.push(id);if(id!==mg)throw Error('offline');return refreshSource(id,dir,fixture(mgFiles([film])).fetch);};
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,0);
  const enabled=await syncStyles('enable',dir,refresh);
  assert.equal(enabled.errors.length,2);
  assert.equal(calls.length,3);
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,5);
  const file=path.join(dir,mg+'.json');
  fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file)),checked:1}));
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,8);
  await syncStyles('disable',dir,refresh);
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,8);
  assert.equal(sourceStatus(dir).auto,false);
  assert.equal(mergeStyles(data(),dir).items.length,1);
});
