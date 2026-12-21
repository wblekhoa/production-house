import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {APP,createDraft,init,workspace,trusted,toolRoot} from '../workspace.mjs';
import {duplicates} from '../tools/data-audit.mjs';
import {styleCommand} from '../tooling/video/learn-style.mjs';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ph participants '));
const dir=name=>path.join(tmp,name);
process.env.PH_DATA_DIR=dir('first');
test('PH-DATA-001 isolate two users, idempotent first run, never override an edit',()=>{
  const root=workspace();
  assert.equal(trusted(root),false);
  assert.equal(toolRoot(root),APP);
  const second=init(dir('second'),{demo:false});
  assert.deepEqual(fs.readdirSync(init(second)+'/projects'),[]);
  const {brief}=createDraft(root,'morning','Morning');
  fs.writeFileSync(brief,'{}');
  assert.throws(()=>createDraft(root,'morning','Another title'));
  assert.throws(()=>createDraft(root,'../x','Another title'));
  assert.equal(fs.readFileSync(brief,'utf8'),'{}');
  assert.equal(workspace(),root);
  assert.deepEqual(fs.readdirSync(second+'/projects'),[]);
  assert.ok(!fs.existsSync(path.join(APP,'projects/local/morning')));
});
test('PH-DATA-001 refuse foreign folders, overlaps and link substitution',()=>{
  for (const target of [APP,path.dirname(APP),path.join(APP,'data'),tmp,'relative']) assert.throws(()=>init(target));
  const root=init(dir('links'),{demo:false});
  fs.symlinkSync(tmp,root+'/projects/local','junction');
  assert.throws(()=>createDraft(root,'escape','unsafe'));
  fs.renameSync(root+'/output',root+'/out');
  fs.symlinkSync(tmp,root+'/output','junction');
  assert.throws(()=>init(root));
});
test('PH-DATA-001 CLI can save a profile outside app and ignore it for one invocation',()=>{
  const home=dir('test home');
  const run=(data,...args)=>JSON.parse(execFileSync(process.execPath,[path.join(APP,'ph.mjs'),...args],{env:{...process.env,HOME:home,USERPROFILE:home,PH_DATA_DIR:data},encoding:'utf8'}));
  const p=run('','use',dir('my projects'));
  assert.equal(p.root,run('','init').root);
  assert.notEqual(p.root,run(dir('other'),'init','--empty').root);
  assert.equal(p.root,run('','init').root);
});
test('PH-DATA-002 audit by content, skip hard links and leave both copies intact',async()=>{
  const root=init(dir('audit'),{demo:false});
  const out=root+'/output/';
  fs.writeFileSync(out+'one.txt','1234');
  fs.writeFileSync(out+'two.txt','4321');
  fs.copyFileSync(out+'one.txt',out+'copy.txt');
  fs.linkSync(out+'one.txt',out+'link.txt');
  const audit=await duplicates(root);
  assert.deepEqual([audit.duplicateGroups,audit.links,audit.logicalRepeatBytes],[1,1,4]);
  assert.equal(fs.readdirSync(out).length,4);
});
test('PH-DATA-002 a rated demo remains one recipe, resolvable by either ID',async t=>{
  const root=workspace(), args=['learn','projects/demo/bloom/output/BLOOM.mp4'];
  await assert.rejects(styleCommand(root,args));
  if(['ffmpeg','ffprobe'].some(name=>spawnSync(name,['-version']).status!==0)) return t.skip('FFmpeg optional');
  const saved=await styleCommand(root,[...args,'--good','--keep','my note']);
  assert.equal(saved.created,true);
  assert.equal((await styleCommand(root,[...args,'--good'])).created,false);
  assert.equal((await styleCommand(root,['list'])).length,2);
  const rated=await styleCommand(root,['show',saved.id]);
  assert.equal(rated.sample.keep,'my note');
  assert.equal(rated.sample.ingredients.length,5);
  assert.deepEqual(rated,await styleCommand(root,['show','BLOOM.']));
});
test('PH-DATA-001 isolate browser drafts and hold executable QA in local mode',async()=>{
  const {scopedStorage}=await import('../tooling/production-house/projector/knowledge-library.mjs');
  assert.notEqual(scopedStorage('a'.repeat(64)).key('draft'),scopedStorage('b'.repeat(64)).key('draft'));
  assert.equal(scopedStorage('invalid'),null);
  const args=['ph.mjs','verify','--production','bloom','--dry-run','--compact'];
  assert.match(execFileSync(process.execPath,args,{cwd:APP,encoding:'utf8'}),/Composition QA requires an explicitly trusted studio/);
  assert.notEqual(spawnSync(process.execPath,['ph.mjs','list','--root',APP],{cwd:APP}).status,0);
});
test('public directory uses unique keys and links, without imported media or accounts',async()=>{
  const {catalog}=await import('../tools/catalog.mjs');
  const {items}=catalog(workspace());
  assert.equal(new Set(items.map(i=>i.kind+':'+i.id)).size,items.length);
  assert.equal(items.filter(i=>i.kind==='resource').length,21);
  for (const [key,total] of Object.entries({technique:1858,editstyle:56,template:22,style:61})) {
    assert.equal(items.filter(i=>i.kind===key).length,total);
  }
  for (const i of items.filter(i=>i.sourceOnly)){
    assert.equal(i.open.length,1);
    assert.match(i.open[0],/^https:\/\/(?:github\.com\/lemomo-ai\/lemo-opuscar\/tree\/[a-f0-9]{40}\/styles|edit\.trysometh\.ing\/(?:techniques|styles|templates))\/[a-z0-9-]+$/);
    assert.ok(i.summary && !i.preview && !i.thumb && !i.image);
  }
});
