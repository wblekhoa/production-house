import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {bothWays,dataText,lang,plural,t} from '../tooling/production-house/projector/i18n.mjs';
import vi from '../tooling/production-house/projector/vi.mjs';
import {intents,intentLabel,readIdea} from '../tooling/production-house/projector/style-intent.mjs';
import {composePrompt,roles,storedRole,validIngredients} from '../tooling/production-house/projector/style-mix.mjs';
import {checkLinkUrl} from '../tooling/video/reference-links.mjs';
import {clock,peaks} from '../tooling/production-house/projector/sound-player.mjs';
import {windowPictures} from '../tooling/production-house/projector/explore-view.mjs';

const projector=new URL('../tooling/production-house/projector/',import.meta.url);
const slots=text=>[...new Set(text.match(/\{\d\}/g)??[])].sort().join();

test('PH-UI-001 the interface opens in English and reads stored Vietnamese',()=>{
  assert.equal(lang,'en');
  assert.equal(t('{0} of {1} videos',3,12),'3 of 12 videos');
  assert.equal(t('Open||status'),'Open');
  assert.equal(plural(1,'{0} video','{0} videos'),'1 video');
  assert.equal(dataText('Không kiểm được. Thử lại sau.'),'The check did not run. Try again later.');
  assert.equal(dataText('Một câu lạ của studio'),'Một câu lạ của studio');
  assert.ok(bothWays('Phong cách').includes('Styles')&&bothWays('Styles').includes('Phong cách'));
});
test('PH-UI-001 every sentence on screen has its Vietnamese, with the same values in it',async()=>{
  for(const [en,local] of Object.entries(vi)) assert.equal(slots(en),slots(local),en);
  // Only literal first arguments can be read this way; a computed key has to come from a list that is.
  const literal=/(?<![\w.$])t\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g, two=/(?<![\w.$])plural\([^'"\n]*?('(?:[^'\\\n]|\\.)*')\s*,\s*('(?:[^'\\\n]|\\.)*')/g;
  const read=s=>Function('return '+s)(),missing=[];
  for(const name of await readdir(projector)) {
    if(!name.endsWith('.mjs')||name==='i18n.mjs'||/^vi(-|\.)/.test(name)) continue;
    const code=await readFile(new URL(name,projector),'utf8');
    for(const m of [...code.matchAll(literal),...code.matchAll(two)]) for(const s of m.slice(1)) if(/\p{L}{2}/u.test(read(s).replace(/\{\d\}/g,''))&&!Object.hasOwn(vi,read(s))) missing.push(name+': '+read(s));
  }
  assert.deepEqual(missing,[]);
});
test('PH-UI-001 an idea is understood in English and in Vietnamese',()=>{
  const ids=q=>readIdea(q).wanted.map(w=>w.id);
  for(const group of Object.values(intents)) for(const [id,local] of Object.entries(group)) {
    assert.ok(ids(intentLabel(id)).includes(id),intentLabel(id));
    assert.ok(ids(local).includes(id),local);
  }
});
test('PH-UI-001 the sound player draws the sound and shows a real length',()=>{
  const samples=new Float32Array(800); samples[100]=-.5; samples[700]=.25;
  assert.deepEqual(peaks(samples,4),[1,0,0,.5]);
  assert.deepEqual(peaks(new Float32Array(8),2),[0,0]);
  assert.deepEqual([.345,2.44,65,3599.6,NaN,-1].map(clock),['0.34 s','2.4 s','1:05','60:00','','']);
});
test('PH-UI-001 a shop window shows three pictures, chosen ones first, never one twice',()=>{
  const own=Array.from({length:9},(_,i)=>({id:'n'+i}));
  assert.equal(windowPictures('styles',own).length,3);
  const chosen=windowPictures('styles',[...own,{id:'cel-anime-80s'}]);
  assert.equal(new Set(chosen).size,3);
  assert.deepEqual(windowPictures('none',own.slice(0,1)).map(x=>x.id),['n0']);
});
test('PH-DATA-002 a mix copied in either language reads back as a recipe',()=>{
  for(const role of roles) {
    const {text}=composePrompt([{it:{kind:'style',id:'x1',title:'X',summary:'y',tags:[]},role,note:''}],'idea');
    const found=[...text.matchAll(/^• (.+?) · .+ \(([a-z]+:[\w.-]+)\)\s*$/gm)].map(m=>({key:m[2],role:storedRole(m[1])}));
    assert.deepEqual(found,[{key:'style:x1',role}]);
    assert.ok(validIngredients(found));
    for(const name of bothWays(role)) assert.equal(storedRole(name),role);
  }
});
test('PH-UI-001 a refused link says why in both languages',()=>{
  for(const bad of ['x','ftp://a.com','https://example.com:8080','https://localhost']) assert.throws(()=>checkLinkUrl(bad),e=>Object.hasOwn(vi,e.message));
});
