#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {APP,connect,createDraft,init,profile,trusted,workspace} from './workspace.mjs';
import {styleCommand,readLearned} from './tooling/video/learn-style.mjs';
import {syncStyles} from './tools/style-sources.mjs';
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
    case 'help': case '--help': console.log('TakeGrain · README.md · docs/AI.md\nopen | doctor [--check] | init [--empty] | use <absolute folder> | list --summary | new <slug> <title> | sources status|enable|sync|disable | style list|suggest|show|mix|learn | find <text> | duplicates [--deep] | channels overview|example|review|list|profile|draft|import|track|sync|cancel|approve|schedule|reconcile | guide | serve');break;
    case 'guide': console.log(fs.readFileSync(path.join(APP,'docs',args[0]==='channels'?'COMMUNICATIONS.md':'AI.md'),'utf8'));break;
    case 'init': {
      if(args.length && (args.length!==1 || args[0]!=='--empty')) throw Error('init [--empty]');
      const p=profile();
      if (p.studio) throw Error('Already connected to an existing studio.');
      print({root:init(p.root,{demo:!args.includes('--empty')})});break;
    }
    case 'use': {
      if(args.length!==1) throw Error('use <new or existing TakeGrain folder>');
      print(connect(args[0])); break;
    }
    case 'connect-studio': {
      if(args.length!==2||args[1]!=='--trust-code') throw Error('Connect only your own trusted installation with --trust-code.');
      print(connect(args[0],true)); break;
    }
    case 'doctor': {
      if(args.length && (args.length!==1 || args[0]!=='--check')) throw Error('doctor [--check]');
      const root=workspace({initialize:args.length===0});
      const learned=root ? readLearned(root) : null;
      const tools=Object.fromEntries(['ffmpeg','ffprobe','python3'].map(cmd=>[cmd,spawnSync(cmd,[cmd==='python3'?'--version':'-version'],{stdio:'ignore',timeout:5000}).status===0]));
      // Match the optional renderer's module lookup without loading scene or package code.
      const previewRequire=createRequire(new URL('./tools/preview.mjs',import.meta.url));
      const missingPackages=['three','esbuild','playwright'].filter(name=>{
        try { previewRequire.resolve(name); return false; } catch { return true; }
      });
      print({
        app:APP,data:root??profile().root,mode:root&&trusted(root)?'connected-studio':'local',
        state:root?'ready':'uninitialized',node:process.versions.node,tools,
        preview:{missingPackages,requiresDesktopChrome:true},
        library:root?catalog(root,learned).items.length:null,learned:learned?.length??null,
        next:root?['node ph.mjs list --summary']:['node ph.mjs init','node ph.mjs init --empty'],
        guide:'docs/AI.md',channels:'docs/COMMUNICATIONS.md'
      });break;
    }
    case 'new': print(createDraft(workspace(),args[0]??'',args.slice(1).join(' ')));break;
    case 'sources': {
      if(args.length>1) throw Error('sources status | enable | sync | disable');
      const result=await syncStyles(args[0]??'status');
      print(result);
      if(result.errors?.length) process.exitCode=1;
      break;
    }
    case 'style': print(await styleCommand(workspace(),args));break;
    case 'find':run('tooling/video/find.mjs',args);break;
    case 'open':run('tooling/production-house/open.mjs',args);break;
    case 'channels':print(await channels(workspace(),args));break;
    case 'duplicates':print(await duplicates(workspace(),{deep:args.includes('--deep'),maxBytes:args.includes('--all-bytes')?Infinity:2e9}));break;
    default: process.exitCode=await runCli({argv:[action,...args],workspaceRoot:workspace()});
  }
} catch (e) { console.error(JSON.stringify({error:e.message}));process.exitCode=1; }
