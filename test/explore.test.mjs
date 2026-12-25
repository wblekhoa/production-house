import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {directions,ideaRoutes,composePrompt} from '../tooling/production-house/projector/style-mix.mjs';
import {LIBRARY_ABOUT,libraryGroups,libraryInventory,pictureRoutes,shelfCounts,styleSearch} from '../tooling/production-house/projector/explore-view.mjs';
import {LIBRARY_GROUPS,KIND_HOME,displayTitle,listRedirect,namesFile,needLabel,plainText,routeGroup,splitText} from '../tooling/production-house/projector/library-groups.mjs';
import {basketEntry,sourcesFor} from '../tooling/production-house/projector/knowledge-library.mjs';
import {searchSounds,soundJobCounts} from '../tooling/production-house/projector/extra-libraries.mjs';
import {catalog} from '../tools/catalog.mjs';
import {APP} from '../workspace.mjs';
import {JOBS,itemJob} from '../tooling/production-house/projector/library-jobs.mjs';

const style=(id,topics,moods,cover='/c/'+id)=>({kind:'style',id,title:id,summary:'x',needs:[],tags:[],open:[],cover,fit:{topics,moods,uses:['story']}});
const shelf=[style('latte',['food'],['cozy'],'/production-house/thumbnail.svg?id=latte'),style('oven',['food'],['cozy']),style('ghost',[],['scary','mysterious']),style('robot',['tech'],['futuristic'])];
const covers=it=>it.cover?[it.cover]:[];

test('PH-UI-001 every picture on Explore leads to the style it shows, once',()=>{
  const groups=pictureRoutes(shelf,covers),all=groups.flat();
  assert.ok(all.length>=3);
  assert.equal(new Set(all.map(r=>r.it)).size,all.length);
  for(const {label,it} of all) assert.ok(directions(shelf,label,48).some(r=>r.it===it),label);
  // a real picture wins over a drawing of an equal match
  assert.equal(groups[0].find(r=>r.label==='Cozy').it.id,'oven');
  assert.deepEqual(pictureRoutes(shelf,()=>[]).flat(),[]);
  assert.ok(ideaRoutes(shelf,6)[0].length>0);
});
test('PH-UI-001 every style and sample film has a picture of its own',()=>{
  const read=file=>fs.readFileSync(new URL('../shared/video/'+file,import.meta.url));
  const styles=JSON.parse(read('film-styles/index.json')).entries.map(e=>'film-styles/'+e.poster);
  const demos=JSON.parse(read('style-samples.json')).samples.map(s=>'film-styles/posters/'+s.demo+'.jpg');
  const files=[...styles,...demos,'film-styles/posters/soft-clay.jpg'];
  assert.equal(new Set(files.map(f=>read(f).toString('base64'))).size,files.length);
});
test('PH-UI-001 an idea travels in the address, an empty one opens every style',()=>{
  assert.equal(new URLSearchParams(styleSearch('  quán cà phê & bánh ').slice(1)).get('q'),'quán cà phê & bánh');
  assert.equal(styleSearch('  '),'#library=knowledge&scope=styles');
  assert.equal(new URLSearchParams(styleSearch('Ấm cúng',shelf[1]).slice(1)).get('pick'),'style:oven');
});
test('PH-UI-001 the inventory explains every library and never calls an unread file empty',async()=>{
  assert.deepEqual(Object.keys(LIBRARY_ABOUT).sort(),LIBRARY_GROUPS.map(g=>g.id).sort());
  const unread=await shelfCounts(async()=>{throw Error('offline');});
  const {find,groups,...counts}=unread;
  assert.deepEqual(groups(),{showcase:null,sound:null});
  assert.deepEqual(counts,{showcase:null,covers:[],sound:null,samples:[]});
  assert.deepEqual(find('piano'),{showcase:null,sound:null});
  const rows=Object.fromEntries(libraryInventory([...shelf,{kind:'editstyle'}],unread).map(r=>[r.id,r.count]));
  assert.deepEqual(rows,{styles:4,references:0,showcase:null,sound:null,craft:1,lessons:0});
  const json=body=>({ok:true,json:async()=>body});
  const read=await shelfCounts(async url=>json(url.includes('music')?{beds:[1,2]}:{sounds:[1]}));
  assert.equal(read.sound,3);
  const half=await shelfCounts(async url=>{if(!url.includes('music')) throw Error('unread');return json({beds:[]});});
  assert.equal(half.sound,null);
});
test('PH-UI-001 the groups of a library add up to its total and open the matching chip',async()=>{
  const json=body=>({ok:true,json:async()=>body});
  const files={beds:{beds:[1,2]},index:{sounds:[{path:'a.wav',category:'whoosh',title:'a'},{path:'b.wav',category:'foley',title:'b'}]}};
  const shelves=await shelfCounts(async url=>{if(url.includes('music')) return json(files.beds);if(url.includes('sfx-library')) return json(files.index);throw Error('unread');});
  const items=[...shelf,{kind:'editstyle'}].map(it=>({...it,job:itemJob(it)}));
  const totals=Object.fromEntries(libraryInventory(items,shelves).map(r=>[r.id,r.count]));
  const parts=libraryGroups(items,shelves,JOBS);
  assert.deepEqual(parts.map(p=>p.id),['styles','sound','craft']);
  for(const p of parts) assert.equal(p.groups.reduce((n,g)=>n+g.count,0),totals[p.id],p.id);
  assert.deepEqual(parts[1].groups.map(g=>[new URLSearchParams(g.href.slice(1)).get('job'),g.count]),[['transition',1],['music',2],['other',1]]);
  // a page without job chips has no group to open
  assert.deepEqual(libraryGroups(items,shelves).map(p=>p.id),['sound']);
  assert.equal(soundJobCounts({beds:null,library:null,sfx:{sounds:[{file:'x',events:['con-tro-bam-cham-ui']}]}}).get('ui'),1);
});
test('PH-UI-001 short templates live in Techniques and old links follow them',()=>{
  assert.equal(KIND_HOME.editstyle,'craft');
  assert.equal(itemJob({kind:'editstyle',title:'Bento Split'}),'recipe');
  for(const old of ['kind=editstyle','job=template']) {
    const next=listRedirect(new URLSearchParams('library=knowledge&scope=styles&q=pin&'+old));
    assert.equal(next,'#library=knowledge&scope=craft&q=pin&kind=editstyle',old);
  }
  assert.equal(listRedirect(new URLSearchParams('library=knowledge&scope=styles&kind=look')),null);
  // chips on a video page still reach the two libraries with their own page
  assert.equal(listRedirect(new URLSearchParams('library=knowledge&need=ui-showcase&kind=still')),'#library=showcase&need=ui-showcase');
  assert.equal(listRedirect(new URLSearchParams('library=knowledge&need=sound-design&kind=music')),'#library=sound&job=music');
  assert.equal(listRedirect(new URLSearchParams('library=knowledge&need=x&kind=technique')),null);
  assert.equal(routeGroup(new URLSearchParams('library=knowledge&scope=craft'))?.id,'craft');
});
test('PH-UI-001 titles drop the repeated Chinese part but never disappear',()=>{
  assert.equal(displayTitle('Data Storytelling · 数据叙事'),'Data Storytelling');
  assert.equal(displayTitle('默片'),'默片');
  assert.equal(displayTitle('Khối đồ chơi · POP.'),'Khối đồ chơi · POP.');
});
test('PH-UI-001 a copied card keeps its links, files and full title',()=>{
  const it={kind:'style',id:'a',title:'Archive',fullTitle:'Archive · 档案',open:['https://example.com/a','shared/video/x.json','#library=styles']};
  const entry=basketEntry(it,sourcesFor(it));
  assert.equal(entry.title,'Archive · 档案');
  assert.match(entry.text,/https:\/\/example\.com\/a\nshared\/video\/x\.json$/);
});
test('PH-UI-001 the search counts what the sound page would list',()=>{
  const beds={beds:[{id:'a',title:'Piano đêm',mood:'buồn',fits:[],tags:[]}]},sfx={events:[{id:'cut',title:'Chuyển cảnh',place:'giữa hai cảnh'}],sounds:[{id:'whoosh-1',source:'x',license:'CC0',events:['cut']},{id:'click',source:'x',license:'CC0',events:[]}]};
  assert.equal(searchSounds({beds,library:null,sfx},'piano'),1);
  assert.equal(searchSounds({beds,library:null,sfx},'chuyen canh'),1);
  // stored in Vietnamese, still found by the English word the page shows
  assert.equal(searchSounds({beds:{beds:[{id:'b',title:'x',mood:'lãng mạn, dâng trào, da diết',fits:[],tags:[]}]},library:null,sfx},'romantic'),1);
  assert.equal(searchSounds({beds:null,library:null,sfx:null},'piano'),0);
});
test('PH-UI-001 card text drops links and file names but keeps the words',()=>{
  // a wrapped sentence leaves whole
  assert.deepEqual(splitText('Draw it first. Assemble `storyboard.md` with a header linking scene,\n   axis map, and version. Keep 2. Ship.'),{shown:'Draw it first. Keep 2. Ship.',held:['Assemble `storyboard.md` with a header linking scene, axis map, and version.']});
  for(const text of ['npm run frames:review','a/b/render.yaml','universal-assets/x/hit.mp3','python3 scripts/v','python -m http.server','video:text-audit']) assert.ok(namesFile(text),text);
  for(const text of ['Three.js và Node.js','reusable node groups','16/10/2026','video: 30 giây','A/B test','Stack: Python + ffmpeg']) assert.ok(!namesFile(text),text);
  assert.equal(needLabel('Cinematic explainer (id voice-essay)'),'Cinematic explainer');
  assert.equal(plainText('Dùng [Whisper](https://x.dev/a.md) trong Node.js.'),'Dùng Whisper trong Node.js.');
  // a sentence about a file leaves whole, so no sentence is left with a hole, and the copy carries it
  const {shown,held}=splitText('Mở gallery, chọn cú. Đọc thêm references/pipeline.md: hiểu sản phẩm. Mỗi từ trồi lên (words.json).');
  assert.equal(shown,'Mở gallery, chọn cú. Mỗi từ trồi lên.');
  assert.deepEqual(held,['(words.json)','Đọc thêm references/pipeline.md: hiểu sản phẩm.']);
  assert.equal(plainText('HD-2D (cần three.js).'),'HD-2D (cần three.js).');
});
test('PH-UI-001 a mixed prompt says what the style looks like, not only its name',()=>{
  const it=catalog(APP,[]).items.find(i=>i.kind==='style'&&i.id==='rubber-hose');
  const {draft,text}=composePrompt([{it,role:'Tạo hình',note:''}],'a cozy coffee shop');
  for(const made of [draft,text]) {assert.ok(made.includes(it.en));assert.match(made,/coffee/i);assert.ok(!made.includes(it.vi));}
});
test('PH-UI-001 the page shows a readable draft and the copy still carries every source',()=>{
  const look={kind:'look',id:'a.neon@1.0.0',title:'Neon',summary:'Đèn đêm.',open:['shared/video/style-registry.json']};
  const {text,draft,sources}=composePrompt([{it:look,role:'Tạo hình',note:''}],'quán đêm');
  assert.doesNotMatch(draft,/shared\/|look:a/);
  assert.match(draft,/Neon\nĐèn đêm\./);
  for(const part of ['look:a.neon@1.0.0','shared/video/style-registry.json']) assert.ok(sources.includes(part)&&text.includes(part),part);
  assert.equal(composePrompt([],'x').sources,'');
  const move={kind:'move',id:'vo',title:'Voice',summary:'Viết lời trước. Chạy python3 scripts/voice.py vo.',open:[]};
  const made=composePrompt([{it:move,role:'Chuyển động',note:''}],'x');
  assert.match(made.draft,/Voice\nViết lời trước\.(?:\n|$)/);
  assert.ok(!made.draft.includes('python3')&&made.sources.includes('Chạy python3 scripts/voice.py vo.')&&made.text.includes('Viết lời trước. Chạy python3'));
});
