import './empty-home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {emptyHome} from './empty-home.mjs';
import {init,profile} from '../workspace.mjs';

test('PH-DATA-001 a new user gets the TakeGrain folder and an old folder is still found',()=>{
  delete process.env.PH_DATA_DIR;
  const home=fs.realpathSync(emptyHome),now=path.join(home,'TakeGrain','Data'),old=path.join(home,'Production House','Data');
  assert.equal(profile().root,now);
  init(old,{demo:false});
  assert.equal(profile().root,old);
  init(now,{demo:false});
  assert.equal(profile().root,now);
});
