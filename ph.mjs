#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import {APP,connect,createDraft,init,profile,trusted,workspace} from './workspace.mjs';
import {styleCommand,readLearned} from './tooling/video/learn-style.mjs';
import {catalog} from './tools/catalog.mjs';
import {duplicates} from './tools/data-audit.mjs';
import {channels} from './tools/channels.mjs';
import {runCli} from './tooling/production-house/cli.mjs';

const [action='help',...args]=process.argv.slice(2);
function print(value){console.log(JSON.stringify(value,null,2));}
function run(file,flags) {
  const result=spawnSync(process.execPath,[path.join(APP,file),...flags],{cwd:APP,stdio:'inherit'});
  process.exitCode=result.status??1;
}
try {
  switch(action){
    case 'help': case '--help': console.log('Production House · README.md · docs/AI.md\nopen | doctor | init [--empty] | use <absolute folder> | list --summary | new <slug> <title> | style list|suggest|show|mix|learn | find <text> | duplicates [--deep] | channels overview|example|review|list|profile|draft|import|track|sync|cancel|approve|schedule|reconcile | guide | serve');break;
    case 'guide': console.log(fs.readFileSync(path.join(APP,'docs',args[0]==='channels'?'COMMUNICATIONS.md':'AI.md'),'utf8'));break;
    case 'init': {
      const p=profile();
      if (p.studio) throw Error('Already connected to an existing studio.');
      print({root:init(p.root,{demo:!args.includes('--empty')})});break;
    }
    case 'use': {
      if(args.length!==1) throw Error('use <new or existing PH folder>');
      print(connect(args[0])); break;
    }
    case 'connect-studio': {
      if(args.length!==2||args[1]!=='--trust-code') throw Error('Connect only your own trusted installation with --trust-code.');
      print(connect(args[0],true)); break;
    }
    case 'doctor': {
      const root=workspace(), learned=readLearned(root), items=catalog(root,learned).items;
      const tools=Object.fromEntries(['ffmpeg','ffprobe','python3'].map(cmd=>[cmd,spawnSync(cmd,[cmd==='python3'?'--version':'-version'],{stdio:'ignore',timeout:5000}).status===0]));
      print({app:APP,data:root,mode:trusted(root)?'connected-studio':'local',node:process.versions.node,tools,
        library:items.length,learned:learned.length,guide:'docs/AI.md',channels:'docs/COMMUNICATIONS.md'});break;
    }
    case 'new': print(createDraft(workspace(),args[0]??'',args.slice(1).join(' ')));break;
    case 'style': print(await styleCommand(workspace(),args));break;
    case 'find':run('tooling/video/find.mjs',args);break;
    case 'open':run('tooling/production-house/open.mjs',args);break;
    case 'channels':print(await channels(workspace(),args));break;
    case 'duplicates':print(await duplicates(workspace(),{deep:args.includes('--deep'),maxBytes:args.includes('--all-bytes')?Infinity:2e9}));break;
    default: process.exitCode=await runCli({argv:[action,...args],workspaceRoot:workspace()});
  }
} catch (e) { console.error(JSON.stringify({error:e.message}));process.exitCode=1; }
