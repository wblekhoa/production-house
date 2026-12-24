import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {APP,json} from '../workspace.mjs';
import {intents,facetOf,intentLabel,readIdea,fold} from '../tooling/production-house/projector/style-intent.mjs';
import {directions,ideaRoutes} from '../tooling/production-house/projector/style-mix.mjs';
import {validateKnowledge} from '../tooling/production-house/projector/knowledge-library.mjs';
import {catalog} from '../tools/catalog.mjs';

const ids=q=>readIdea(q).wanted.filter(w=>!w.implied).map(w=>w.id).sort();
const style=(id,topics,moods,uses=['story'],more={})=>({kind:'style',id,title:id,summary:'x',needs:[],tags:[],open:[],fit:{topics,moods,uses},...more});
const shelf=[style('latte',['food'],['cozy'],['brand']),style('ghost',[],['scary','mysterious']),style('robot',['tech'],['futuristic'],['brand']),
  style('football',['sport'],['energetic'],['short']),style('bulletin',['news'],['serious'],['news'])];
const keys=(q,n=3)=>directions(shelf,q,n).map(r=>r.it.id);

test('PH-UI-001 an idea means its subject and mood, with or without accents',()=>{
  assert.deepEqual(ids('video giới thiệu quán cà phê ấm cúng'),['brand','cozy','food']);
  assert.deepEqual(ids('quan ca phe am cung'),['cozy','food']);
  assert.deepEqual(ids('cozy coffee shops'),['cozy','food']);
});
test('PH-UI-001 the longest term wins and one bare syllable without accents says nothing',()=>{
  assert.ok(!ids('nhà hàng').includes('home'));
  assert.ok(ids('chuyện ma').includes('scary'));
  assert.ok(!ids('mà má mạ').includes('scary'));
  assert.deepEqual(ids('ma quan'),[]);
});
test('PH-UI-001 every label on screen leads back to its own styles',()=>{
  for(const id of Object.keys(facetOf)) for(const q of [intentLabel(id),fold(intentLabel(id))]) assert.ok(ids(q).includes(id),q);
});
test('PH-UI-001 suggestions follow the idea and say why',()=>{
  const [first]=directions(shelf,'giới thiệu quán cà phê ấm cúng');
  assert.equal(first.it.id,'latte');
  assert.deepEqual(first.why,['Food & drink','Cozy','Introduce a brand or shop']);
  assert.equal(first.partial,false);
  assert.equal(keys('kể chuyện ma ban đêm')[0],'ghost');
});
test('PH-UI-001 a refused mood does not come back',()=>{
  assert.ok(!keys('chuyện ma nhưng không rùng rợn').includes('ghost'));
});
test('PH-UI-001 a refusal reaches over small words, stops at a comma, and drops the text match too',()=>{
  for(const q of ['tôi không muốn video rùng rợn','đừng làm rùng rợn','không cần rùng rợn']) assert.deepEqual(readIdea(q).avoided.includes('scary'),true,q);
  assert.ok(ids('có vui không? video rùng rợn').includes('scary'));
  assert.ok(ids('su dung dien thoai').includes('tech'));
  assert.ok(readIdea('dung lam rung ron').avoided.includes('scary'));
  for(const q of ['nội dung rùng rợn','noi dung rung ron','nguoi dung rung ron','cách tránh rùng rợn']) assert.ok(ids(q).includes('scary'),q);
  for(const q of ['không rùng rợn hay buồn',"I don't want a scary or sad video"]) assert.deepEqual(ids(q),[],q);
  const spoken=style('spoken',['home'],[],['brand'],{summary:'nội thất sang trọng'}),filed=style('filed',['food'],['luxury']);
  assert.deepEqual(directions([spoken],'đừng quá sang trọng'),[]);
  assert.deepEqual(directions([filed],'quán ăn đừng quá sang trọng'),[]);
});
test('PH-UI-001 punctuation or an emoji alone suggests nothing',()=>{
  for(const q of ['?','!!!','🎬']) assert.deepEqual(directions(shelf,q),[],q);
});
test('PH-UI-001 everyday words are not read as the subject they look like without accents',()=>{
  assert.ok(!ids('de ban co the hieu').includes('health'));
  assert.ok(ids('cơ thể người').includes('health'));
  assert.ok(!ids('ban do choi').includes('travel'));
  assert.ok(!ids('thanh toán').includes('school'));
});
test('PH-UI-001 third place goes to a broad look that fits, and never to one that fits nothing',()=>{
  const scenes=['a','b','c','d'].map(id=>style('scene-'+id,['health'],['serious'],['explain']));
  const broad=style('flat',['health'],['minimal'],['explain'],{broad:true}),other=style('other',['food'],['cozy'],['brand'],{broad:true});
  const rows=directions([...scenes,broad,other],'giải thích sức khỏe nghiêm túc').map(r=>r.it.id);
  assert.equal(rows[2],'flat');
  assert.ok(!directions([...scenes,other],'giải thích sức khỏe').some(r=>r.it.id==='other'));
});
test('PH-UI-001 every id belongs to one group, so a subject is never read as a purpose',()=>{
  const all=Object.values(intents).flatMap(Object.keys);
  assert.equal(new Set(all).size,all.length);
  assert.equal(directions(shelf,'tin tức thời sự')[0].partial,false);
});
test('PH-UI-001 two subjects no single style covers both get a style',()=>{
  assert.deepEqual(keys('tin tức công nghệ',2).sort(),['bulletin','robot']);
});
test('PH-UI-001 only the job of the video matched: marked partial, never as a full match',()=>{
  const rows=directions(shelf,'giới thiệu zxqv');
  assert.ok(rows.length && rows.every(r=>r.partial));
});
test('PH-UI-001 words the library does not know give nothing, and routes that do work',()=>{
  assert.deepEqual(directions(shelf,'zxqv blorp'),[]);
  const [moods,topics]=ideaRoutes(shelf);
  assert.ok(moods.length && topics.length);
  for(const label of [...moods,...topics]) assert.ok(directions(shelf,label).length,label);
});
test('PH-UI-001 a style the index does not know yet is read from its own words',()=>{
  const row={kind:'style',id:'new',title:'Haunted corridor',summary:'A ghost story in the dark'};
  assert.equal(directions([...shelf.slice(0,1),row],'truyện ma rùng rợn')[0].it.id,'new');
});
test('PH-UI-001 the index holds only known ids and a line in both languages, and reaches the catalog',()=>{
  const {styles}=json(path.join(APP,'shared/video/style-index.json'));
  for(const [key,row] of Object.entries(styles)) {
    assert.match(key,/^(style|editstyle|art|look):[A-Za-z0-9][A-Za-z0-9._-]*$/);
    assert.ok(row.vi.length>=25 && row.vi.length<=130,key);
    assert.ok(row.en?.length>=25 && row.en.length<=180 && !/[ăđơưạ-ỹ—–]/i.test(row.en),key+' needs its English line');
    for(const facet of ['topics','moods','uses']) assert.ok(row[facet].every(id=>Object.hasOwn(intents[facet],id)),key);
  }
  const data=catalog(APP,[]);
  assert.deepEqual(data.items.filter(i=>['style','editstyle'].includes(i.kind) && !i.fit).map(i=>i.id),[]);
  assert.ok(data.items.some(i=>i.broad));
  validateKnowledge(data);
  assert.throws(()=>validateKnowledge({...data,items:[style('bad',['nope'],['cozy'])]}),/Invalid subject or mood/);
});
