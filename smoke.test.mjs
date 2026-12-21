import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {workspace,identity} from './workspace.mjs';
process.env.PH_DATA_DIR=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ph-test-')),'studio');
import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionHouseServer} from './tooling/production-house/server/server.mjs';
import {styleCommand} from './tooling/video/learn-style.mjs';
import {validateKnowledge} from './tooling/production-house/projector/knowledge-library.mjs';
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
