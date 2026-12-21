// PH-DATA-001 · Exercise the same CLI a first-time user hands to an AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {APP} from '../workspace.mjs';

function sandbox(t) {
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'ph first run '));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const data=path.join(home,'Kho cá nhân','Data');
  const env={...process.env,HOME:home,USERPROFILE:home,PH_DATA_DIR:data};
  const run=(...args)=>spawnSync(process.execPath,[path.join(APP,'ph.mjs'),...args],
    {cwd:home,env,encoding:'utf8',timeout:20000});
  function ok(...args) {
    const result=run(...args);
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
  }
  return {home,data,run,ok};
}

test('Read-only preflight leaves the user free to choose an empty workspace',t=>{
  const {home,data,ok}=sandbox(t);
  const before=ok('doctor','--check');
  assert.deepEqual(fs.readdirSync(home),[]);
  assert.equal(before.state,'uninitialized');
  assert.equal(before.library,null);
  assert.equal(before.data,path.join(fs.realpathSync(home),'Kho cá nhân','Data'));
  ok('init','--empty');
  const after=ok('doctor','--check');
  assert.equal(after.state,'ready');
  assert.ok(after.library>0);
  assert.equal(after.learned,0);
  assert.deepEqual(fs.readdirSync(path.join(data,'projects')),[]);
});

test('A mistyped flag or unrelated folder cannot silently seed a workspace',t=>{
  const {data,run}=sandbox(t);
  for (const args of [['doctor','--chek'],['init','--empt'],['doctor','--check','--extra']]) {
    assert.equal(run(...args).status,1);
    assert.equal(fs.existsSync(data),false);
  }
  fs.mkdirSync(data,{recursive:true});
  fs.writeFileSync(path.join(data,'keep.txt'),'owner');
  const check=run('doctor','--check');
  assert.equal(check.status,1);
  assert.match(JSON.parse(check.stderr).error,/Unrecognized/);
  assert.deepEqual(fs.readdirSync(data),['keep.txt']);
});

test('Default first run still seeds both films and restores the README mix',t=>{
  const {data,ok}=sandbox(t);
  const first=ok('doctor');
  assert.equal(first.state,'ready');
  assert.equal(first.mode,'local');
  assert.deepEqual(fs.readdirSync(path.join(data,'projects','demo')).sort(),['bloom','pop']);
  const mix=ok('style','mix','Quán cà phê','POP.=Camera','BLOOM.=Chất liệu');
  assert.deepEqual(mix.ingredients.map(i=>i.role),['Camera','Chất liệu']);
  assert.match(mix.text,/Camera · POP\./);
  assert.match(mix.text,/Chất liệu · BLOOM\./);
  assert.equal(ok('doctor','--check').library,first.library);
});
