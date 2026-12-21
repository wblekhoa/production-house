import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {workspace} from '../workspace.mjs';
process.env.PH_DATA_DIR=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ph-test-')),'studio');
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProductionHouseServer} from '../tooling/production-house/server/server.mjs';

import {launch,workspaceId} from '../tooling/production-house/open.mjs';

// PH-DATA-002
test('A second shortcut opens the matching workspace and does not start another server',async t=>{
  const workspaceRoot=workspace();
  const server=createProductionHouseServer({workspaceRoot});
  const {port}=await server.listen(); t.after(()=>server.close());
  const options={workspace:workspaceRoot,preferred:port};
  const address='http://127.0.0.1:'+port;
  const check=await fetch(address+'/__production-house/instance',{method:'HEAD'});
  assert.equal(check.status,204);
  assert.equal(check.headers.get('x-ph-workspace'),workspaceId(workspaceRoot));
  assert.notEqual(workspaceId(workspaceRoot),workspaceId(process.cwd()));
  assert.deepEqual(await Promise.all([launch(options),launch(options)]),[address+'/production-house',address+'/production-house']);
});

test('PH-DATA-002 a slow first catalog load cannot send a second click to a new port',async t=>{
  const {createServer}=await import('node:http');
  const workspaceRoot=workspace();
  const slow=createServer((_req,res)=>setTimeout(()=>{
    res.writeHead(204,{'x-ph-workspace':workspaceId(workspaceRoot)}); res.end();
  },1400));
  await new Promise(resolve=>slow.listen(0,'127.0.0.1',resolve));
  t.after(()=>slow.close());
  const {port}=slow.address();
  assert.equal(await launch({workspace:workspaceRoot,preferred:port}),'http://127.0.0.1:'+port+'/production-house');
});
