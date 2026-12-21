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
  const n=sourceStatus(dir).sources.length;
  assert.ok(n>=3);
  const enabled=await syncStyles('enable',dir,refresh);
  assert.equal(enabled.errors.length,n-1);
  assert.equal(calls.length,n);
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,2*n-1);
  const file=path.join(dir,mg+'.json');
  fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file)),checked:1}));
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,3*n-1);
  await syncStyles('disable',dir,refresh);
  await syncStyles('due',dir,refresh);
  assert.equal(calls.length,3*n-1);
  assert.equal(sourceStatus(dir).auto,false);
  assert.equal(mergeStyles(data(),dir).items.length,1);
});

// PH-UI-001. Names, aliases, Git links and original prompt bodies are separate collision cases.
function snapshot(dir,source,rows) {
  fs.writeFileSync(path.join(dir,source+'.json'),JSON.stringify({ref:'b'.repeat(40),checked:1,
    rows:rows.map(r=>({kind:'move',name:r.key,job:'graphics',group:'Demo',summary:'An example',
      file:'examples/'+r.key+'.md',...r}))}));
}
test('Merged feeds preserve existing material, skip duplicate names and bodies and separate sound from visuals',()=>{
  const dir=temp();
  snapshot(dir,'motion-skills',[
    {key:'analog',name:'Lens-Flare'}, {key:'linked'}, {key:'a',name:'Test One'},
    {key:'another',name:'Picture',job:'sound'}, {key:'repeat',name:'Test one'},
    {key:'p1',kind:'recipe',prompt:'Try A.'},{key:'p2',kind:'recipe',prompt:'try   a'},
    {key:'p3',name:'Image prompt',kind:'recipe',prompt:'Saved prompt.'},
    {key:'style',kind:'style',name:'Blue Glass',job:'material'}
  ]);
  const originals=[
    {id:'flare',title:'Lens flare'},
    {id:'link',title:'Original',open:['https://github.com/iart-ai/motion-skills/tree/main/examples/linked.md']},
    {id:'picture',title:'Picture',kind:'style',sample:{prompt:'Saved prompt'}}
  ];
  const reserved=[{id:'glass',title:'Kính xanh',english:'Blue glass'}];
  const d={...data(),items:structuredClone(originals)};
  mergeStyles(d,dir,reserved);
  assert.deepEqual(d.items.slice(0,3),originals);
  assert.deepEqual(d.items.slice(3).map(x=>x.id),['motion-skills-a','motion-skills-another','motion-skills-p1']);
  assert.deepEqual(d.feedStats,[{source:'motion-skills',total:9,added:3,duplicates:6,overLimit:0}]);
  mergeStyles(d,dir,reserved);
  assert.equal(d.items.length,6);
  assert.equal(d.feedStats[0].added,0);
});
test('Real prompt samples stay searchable and quoted in a mix, with a direct link to the upstream file',async()=>{
  const dir=temp();
  const file='skills/.system/imagegen/references/sample-prompts.md';
  const content='### Product\n```\nShow the ocean beside the package.\n```\n### Food\n```\nTry an overhead shot.\n```';
  await refreshSource('openai-skills',dir,fixture({[file]:Buffer.from(content)}).fetch);
  const d=mergeStyles(data(),dir);
  assert.equal(d.items.length,2);
  const [it]=searchKnowledge(d,'ocean');
  assert.equal(it.id,'openai-skills-product');
  assert.ok(it.open[0].endsWith('/'+file));
  assert.equal(it.promptText,'Show the ocean beside the package.');
  assert.match(composePrompt([{it,role:'Tham khảo'}],'Pack').text,/> Show the ocean/);
  const empty=fixture({[file]:Buffer.from('No samples here')});
  await assert.rejects(refreshSource('openai-skills',dir,empty.fetch));
  assert.deepEqual(mergeStyles(data(),dir).items,d.items);
});
test('Registry references must be public and included in the same Git tree',async()=>{
  const dir=temp();
  const item={name:'ripple',title:'Ripple',description:'A UI click.',files:[{path:'components/ripple.tsx'}]};
  const registry={items:[item,{...item,name:'locked'}]};
  await refreshSource('snapcn',dir,fixture({'public/r/registry.json':Buffer.from(JSON.stringify(registry)),
    'public/r/ripple.json':Buffer.from('{}'),'components/ripple.tsx':Buffer.from('not executable')}).fetch);
  assert.deepEqual(mergeStyles(data(),dir).items.map(i=>i.id),['snapcn-ripple']);
  snapshot(dir,'snapcn',[{key:'invalid',file:'../local'}]);
  assert.equal(mergeStyles(data(),dir).items.length,0);
});
test('New entries cannot displace a full local library',()=>{
  const dir=temp();
  snapshot(dir,'earshot',[{key:'new'}]);
  const d={...data(),items:Array.from({length:5000},(_,id)=>({id:String(id),title:'Item '+id}))};
  mergeStyles(d,dir);
  assert.equal(d.items.length,5000);
  assert.equal(d.feedStats[0].overLimit,1);
});

test('Named tag searches include original prompts and mixes quote their content only once',()=>{
  const library=data();
  library.tags.push({id:'camera',label:'Camera'});
  const it={kind:'recipe',id:'test-prompt',title:'Editorial',tags:[],needs:[],open:[],
    sourceLabel:'Demo',styleSource:'demo',summary:'Float the camera',promptText:'Float the camera above a table.\nHold.'};
  library.items.push(it);
  assert.deepEqual(searchKnowledge(library,'camera',[], '',[], true),[it]);
  const {text}=composePrompt([{it,role:'Camera'}],'Demo');
  assert.equal(text.split('Float the camera').length,2);
  assert.ok(text.includes('> Float the camera above a table.\n> Hold.'));
  const custom=composePrompt([{it,role:'Camera',note:'Close up.'}],'Demo');
  assert.ok(custom.text.includes('Close up.')&&!custom.text.includes(it.summary));
});
