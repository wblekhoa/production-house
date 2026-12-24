// First run on a fresh clone: suggestions, prompts, tools, project type, counts and local access tell the truth.
import './empty-home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {APP,createDraft,json,workspace} from '../workspace.mjs';
import {FEEDBACK_KEY,feedbackEntry,feedbackPrompt} from '../tooling/production-house/projector/feedback-basket.mjs';
import {createFeedbackBasket} from '../tooling/production-house/projector/feedback-basket-ui.mjs';
import {promptReady} from '../tooling/production-house/projector/knowledge-library.mjs';
import {catalog} from '../tools/catalog.mjs';
import {createProductionHouseServer} from '../tooling/production-house/server/server.mjs';
import {styleCommand} from '../tooling/video/learn-style.mjs';
import {directions} from '../tooling/production-house/projector/style-mix.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ph first run '));
process.env.PH_DATA_DIR=path.join(tmp,'local');
test.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));

const suggest=brief=>styleCommand(workspace(),['suggest',brief]);
const POP='style:toy-pop-35-20261221',BLOOM='style:toy-mix-35-20261221';

test('PH-UI-001 a stray syllable is not a match, a phrase is',async()=>{
  const estate=await suggest('bất động sản cao cấp');
  assert.equal(estate[0].match,'cao cấp');
  assert.ok(estate.some(r=>r.why.includes('Luxurious')),JSON.stringify(estate.map(r=>r.why)));
  assert.ok(estate.every(r=>![POP,BLOOM].includes(r.key)),JSON.stringify(estate.map(r=>[r.key,r.match])));
  const toys=await suggest('đồ chơi 3D nảy theo nhạc');
  assert.equal(toys[0].key,POP);
  assert.equal(toys[0].match,'đồ chơi');
});
test('PH-UI-001 accents separate words when the brief has them',async()=>{
  const keys=async brief=>(await suggest(brief)).filter(r=>r.match).map(r=>r.key);
  assert.ok(!(await keys('kinh doanh quán cà phê')).includes('style:glass-product'));
  assert.ok(!(await keys('lên lịch họp tuần này')).includes('style:knitted-yarn-world'));
  assert.ok((await keys('chai nước hoa bằng kính')).includes('style:glass-product'));
  // Typed without accents, the same cue still answers.
  assert.equal((await suggest('do choi go'))[0].match,'đồ chơi');
});
test('PH-UI-001 a brief with no match says so and still gives starting points',async()=>{
  const rows=await suggest('zxqv blorp');
  assert.equal(rows.length,3);
  for(const row of rows) {
    assert.equal(row.match,null);
    assert.match(row.reason,/No card fits this description yet/);
  }
  assert.ok((await suggest('đồ chơi')).every(r=>!('reason' in r)));
});
test('PH-UI-001 the near-match search keeps a no-match empty instead of listing the library',async()=>{
  const items=[{kind:'style',id:'plain',title:'Plain',summary:'chuyển động của sản phẩm'}];
  assert.deepEqual(directions(items,'bất động sản',items.length),[]);
  assert.equal(directions(items,'sản phẩm mới',items.length)[0].match,'sản phẩm');
});

const post={type:'post',title:'Bloom ra mắt',channel:'youtube:garden',routeId:'yt-1',state:'draft',approval:'draft',when:'2027-01-20T02:00:00.000Z',whenVn:'2027-01-20 09:00',variant:'primary',mode:'manual',url:'',postKey:'demo/bloom',folder:'projects/demo/bloom'};
const film={type:'video',title:'Bloom',ownerPath:'projects/demo/bloom',stage:'Dựng',series:'',episode:null,productionKey:'demo/bloom'};
const notes=[...['move','time','approve','status','other'].map((kind,i)=>({key:'p'+i,type:'post',kind,text:kind==='approve'?'':'Xem lại',subject:post})),
  ...['approve','status','fix','other'].map((kind,i)=>({key:'v'+i,type:'video',kind,text:'Xem lại',subject:film,...(i?{}:{id:'note-1',changed:[{field:'stage',label:'Giai đoạn',from:'Dựng',to:'QA'}]})}))];
const now=new Date('2027-01-10T00:00:00Z');
/** Every command a text tells its reader to run must exist in this repository. */
function assertCommandsExist(text) {
  const scripts=json(path.join(APP,'package.json')).scripts;
  for(const [,name] of text.matchAll(/npm run ([\w:-]+)/g)) assert.ok(scripts[name],'npm run '+name);
  for(const [,file] of text.matchAll(/((?:tooling|tools|shared)\/[\w./-]+\.(?:mjs|json))/g)) assert.ok(fs.existsSync(path.join(APP,file)),file);
  assert.doesNotMatch(text,/(^|[^/\w])production-house (?:run|runs|verify|list|feedback)\b/);
}
test('PH-UI-001 the feedback prompt names only what a clone has, and leaves approval to the owner',()=>{
  const text=feedbackPrompt(notes,{now});
  assertCommandsExist(text);
  assert.doesNotMatch(text,/media-forge|publish:|Buffer|cli\.mjs/);
  // Only posts of a video's plan can carry a note. The channel store does not hold them.
  assert.doesNotMatch(text,/ph\.mjs channels/);
  assert.match(text,/edit `schedule` in the `routeId: yt-1` entry in `projects\/demo\/bloom\/publish\/publish-plan\.json`/);
  assert.match(text,/already approved or sent, stop and ask the owner/);
  assert.match(text,/without editing `approval`/);
  assert.doesNotMatch(text,/posting rules|change the status/);
  assert.match(text,/node ph\.mjs verify --production projects\/demo\/bloom/);
  assert.match(text,/node ph\.mjs feedback --done/);
});
test('PH-UI-001 in Vietnamese, a connected studio keeps the feedback prompt of 848d854 except for the brand',()=>{
  // The language is read once at import, so Vietnamese needs a process of its own.
  const text=execFileSync(process.execPath,['--input-type=module','-e',`
    Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>'vi'}});
    const {feedbackPrompt}=await import('./tooling/production-house/projector/feedback-basket.mjs');
    process.stdout.write(feedbackPrompt(${JSON.stringify(notes)},{now:new Date(${now.getTime()}),studio:true}));`],{cwd:APP,encoding:'utf8'});
  assert.match(text, /Khóa video trong TakeGrain \(production key\)/);
  const legacy=text.replaceAll('Khóa video trong TakeGrain (production key)', 'Khóa video trong PH (production key)');
  assert.equal(createHash('sha256').update(legacy).digest('hex'),'001dd6107cf31eb63ac656c1db6261141852be71c15f5c3c345c7069ad12d34b');
});
/** Run a script as a user with their own home, on local data or on a connected studio. */
function asUser(home,script,...args) {
  const env={...process.env,HOME:home,USERPROFILE:home};delete env.PH_DATA_DIR;
  return execFileSync(process.execPath,args.length?[path.join(APP,'ph.mjs'),...args]:['--input-type=module','-e',script],{cwd:APP,env,encoding:'utf8'});
}
function studioHome(name,files={}) {
  const home=path.join(tmp,name),studio=path.join(tmp,name+' studio');
  fs.mkdirSync(home);
  for(const [file,body] of Object.entries({'projects/.keep':'','shared/video/knowledge.json':'{}',...files})) {
    fs.mkdirSync(path.dirname(path.join(studio,file)),{recursive:true});fs.writeFileSync(path.join(studio,file),body);
  }
  asUser(home,'','connect-studio',studio,'--trust-code');
  return {home,studio:fs.realpathSync(studio)};
}
const toolsOf=root=>`
  import {buildWorkspace} from './tooling/production-house/workspace/model.mjs';
  import {createDraft} from './workspace.mjs';
  createDraft(${JSON.stringify(root)},'tools','Tools');
  const w=buildWorkspace({workspaceRoot:${JSON.stringify(root)},production:{ownerPath:'projects/local/tools',findings:[]}});
  console.log(JSON.stringify({recipe:w.recipe.title,sources:w.capabilities.map(c=>c.source)}));`;
test('PH-DATA-001 the tool list shows what the clone has, and all of it in a connected studio',()=>{
  const home=path.join(tmp,'local home');fs.mkdirSync(home);
  const root=JSON.parse(asUser(home,'','init','--empty')).root;
  const local=JSON.parse(asUser(home,toolsOf(root)));
  assert.ok(local.sources.length>=4);
  for(const source of local.sources) assert.ok(fs.existsSync(path.join(APP,source)),source);
  assert.ok(!local.sources.includes('tooling/narrate.mjs'));
  const studioTools=['tooling/narrate.mjs','tooling/build-voice-track.mjs','tooling/video/generated-video/import.mjs','tooling/video/render.mjs','tooling/video/orchestration/route.mjs'];
  const full=studioHome('full',Object.fromEntries(studioTools.map(f=>[f,''])));
  assert.equal(JSON.parse(asUser(full.home,toolsOf(full.studio))).sources.length,10);
});
test('PH-DATA-001 a new draft is a short film, blocked by its missing render and not by a voice nobody asked for',()=>{
  const root=workspace();createDraft(root,'quiet','Quiet');
  const verify=()=>{
    try { return JSON.parse(execFileSync(process.execPath,['ph.mjs','verify','--production','quiet','--dry-run','--compact'],{cwd:APP,encoding:'utf8'})); }
    catch(e) { return JSON.parse(e.stdout); }
  };
  const first=verify();
  assert.equal(first.recipe,'short-film');
  assert.equal(first.nextBest.id,'candidate-render');
  assert.ok(!first.gaps.some(g=>g.id==='voice-recorded'));
  const passport=path.join(root,'projects/local/quiet/video.json');
  fs.writeFileSync(passport,JSON.stringify({...json(passport),voiceStatus:'estimate'}));
  assert.ok(verify().gaps.some(g=>g.id==='voice-recorded'),'A declared voice is still checked');
});
test('PH-DATA-001 a studio whose contract has no short film keeps its own default for new drafts',()=>{
  const contract=json(path.join(APP,'shared/video/audit-contract.json'));delete contract.recipes['short-film'];
  const old=studioHome('old',{'shared/video/audit-contract.json':JSON.stringify(contract)});
  assert.equal(JSON.parse(asUser(old.home,toolsOf(old.studio))).recipe,'Theory explainer');
  assert.equal(json(path.join(old.studio,'projects/local/tools/video.json')).productionRecipe,undefined);
});
test('PH-UI-001 the prompt filter counts the same before and after the prompts are read',()=>{
  const count=(items,read)=>items.filter(it=>promptReady(it,read)).length;
  const index=(items,prompts)=>items.map(it=>it.kind==='technique'&&prompts.has(it.id)?{...it,promptIndex:'x'}:it);
  const {items}=catalog(workspace(),[]);
  const prompts=new Set(json(path.join(APP,'shared/video/editatlas/techniques.json')).techniques.filter(t=>t.prompt?.trim()).map(t=>t.slug));
  assert.ok(items.filter(it=>it.kind==='technique').length>1000);
  assert.ok(count(items,false)<100);
  assert.equal(count(items,false),count(index(items,prompts),true));
  // A studio with the full snapshot: every technique has a prompt, and says so before it is read.
  const full=Array.from({length:5},(_,i)=>({kind:'technique',id:'t'+i}));
  assert.equal(count(full,false),5);
  assert.equal(count(index(full,new Set(full.map(it=>it.id))),true),5);
});
test('PH-DATA-001 every route refuses a foreign Host, and the page opened on localhost moves to 127.0.0.1',async t=>{
  const server=createProductionHouseServer({workspaceRoot:workspace(),autoSync:false});
  const {port}=await server.listen();t.after(()=>server.close());
  const ask=(url,host,method='GET')=>new Promise((resolve,reject)=>{
    http.request({host:'127.0.0.1',port,path:url,method,headers:{host}},res=>{
      let body='';res.on('data',d=>body+=d).on('end',()=>resolve({status:res.statusCode,location:res.headers.location,body}));
    }).on('error',reject).end();
  });
  const routes=['/takegrain','/production-house','/__production-house/catalog','/__production-house/schedule','/__production-house/workspace-session','/production-house/guides/video-knowledge.json','/production-house/assets/styles.css'];
  for(const host of ['evil.example','evil.example:'+port,'127.0.0.1:1','localhost.evil.example:'+port]) for(const url of routes) {
    const res=await ask(url,host);
    assert.equal(res.status,403,host+' '+url);
    assert.equal(JSON.parse(res.body).code,'forbidden_host');
  }
  assert.equal((await ask('/__production-house/instance','evil.example','HEAD')).status,403);
  for(const url of routes) assert.equal((await ask(url,'127.0.0.1:'+port)).status,200,url);
  const page=await ask('/production-house','localhost:'+port);
  assert.deepEqual([page.status,page.location],[302,'http://127.0.0.1:'+port+'/takegrain']);
  assert.equal((await ask('/__production-house/catalog','localhost:'+port)).status,403);
});
test('PH-UI-001 screens and CLI messages name a command or file only if it exists, or only in a connected studio',()=>{
  const dir=path.join(APP,'tooling/production-house');
  // feedback-basket.mjs holds both prompts. The tests above read what it prints. The vi tables only repeat sentences checked here.
  const files=[...fs.readdirSync(path.join(dir,'projector')).filter(f=>f.endsWith('.mjs')&&f!=='feedback-basket.mjs'&&!/^vi(-|\.)/.test(f)).map(f=>'projector/'+f),'server/server.mjs','cli.mjs'];
  const scripts=json(path.join(APP,'package.json')).scripts;
  const missing=[];
  for(const file of files) fs.readFileSync(path.join(dir,file),'utf8').split('\n').forEach((line,i)=>{
    if(/^\s*(?:\/\/|\/?\*)/.test(line)) return;
    const absent=[...[...line.matchAll(/npm run ([\w:-]+)/g)].filter(m=>!scripts[m[1]]),
      ...[...line.matchAll(/(?<![\w/.-])((?:tooling|tools|docs)\/[\w./-]+\.(?:mjs|md))/g)].filter(m=>!fs.existsSync(path.join(APP,m[1]))),
      ...line.matchAll(/publish:[a-z]|(?<![/\w-])production-house (?:audit|migrate|serve|list|verify|context|propose|runs?|cancel|feedback)\b/g)];
    // Allowed only in the branch that a connected studio takes: `studio ? '…here…' : …` or `trusted(root) && …`.
    for(const m of absent) if(!/(?<![!\w])(?:\w*studio|trusted\(\w+\)) (?:\? (?:t\()?(['"`])(?:(?!\1).)*|&&.*)$/i.test(line.slice(0,m.index))) missing.push(file+':'+(i+1)+' '+m[0]);
  });
  assert.deepEqual(missing,[]);
});
test('PH-UI-001 the basket copies the prompt of the mode it runs in',async()=>{
  const el=()=>{
    const n={dataset:{},style:{},children:[],append(...c){n.children.push(...c);},replaceChildren(...c){n.children=c;},setAttribute(){},addEventListener(type,fn){n[type]=fn;}};
    return n;
  };
  const document={createElement:el,body:el(),querySelectorAll:()=>[]};
  const {when,whenVn,...rest}=post;
  const subject={...rest,when,whenVn,key:'post:demo/bloom:yt-1'};
  const entry=feedbackEntry(subject,'approve','',now);
  for(const studio of [false,true]) {
    let copied='';
    const basket=createFeedbackBasket({document,studio,now:()=>now,clipboard:{writeText:async text=>{copied=text;}},
      storage:{getItem:key=>key===FEEDBACK_KEY?JSON.stringify([entry]):null,setItem(){}}});
    await basket.bar.children.find(b=>b.textContent==='Copy for AI').click();
    assert.equal(/media-forge repo/.test(copied),studio);
    assert.equal(/TakeGrain on this computer/.test(copied),!studio);
  }
  // The page passes the mode to its two consumers.
  const app=fs.readFileSync(path.join(APP,'tooling/production-house/projector/workspace-app.mjs'),'utf8');
  assert.match(app,/connectedStudio = document\.documentElement\.dataset\.studio === 'connected';/);
  for(const maker of ['createFeedbackBasket','createSoundLibrary']) assert.match(app,new RegExp(maker+'\\(\\{[^\\n]*studio: connectedStudio'));
});
test('PH-UI-001 the CLI and the page follow the mode of the folder they read',()=>{
  const id='11111111-1111-4111-8111-111111111111';
  const note={v:1,id,op:'note',at:now.toISOString(),by:'owner',key:'video:x',type:'video',kind:'fix',text:'Sửa chữ',production:{ownerPath:'projects/x'},subject:{...film,key:'video:x'}};
  const queue='shared/production-house/feedback-queue.jsonl';
  const page=root=>`
    import {createProductionHouseServer} from './tooling/production-house/server/server.mjs';
    const server=createProductionHouseServer({workspaceRoot:${JSON.stringify(root)},autoSync:false});
    const {port}=await server.listen();
    console.log(await (await fetch('http://127.0.0.1:'+port+'/production-house')).text());
    await server.close();`;
  const linked=studioHome('mode',{[queue]:JSON.stringify(note)+'\n'});
  assert.match(asUser(linked.home,'','feedback'),/media-forge repo/);
  assert.match(asUser(linked.home,page(linked.studio)),/<html[^>]* data-studio="connected"/);
  const home=path.join(tmp,'mode local');fs.mkdirSync(home);
  const {root}=JSON.parse(asUser(home,'','init','--empty'));
  fs.mkdirSync(path.dirname(path.join(root,queue)),{recursive:true});
  fs.writeFileSync(path.join(root,queue),JSON.stringify(note)+'\n');
  assert.match(asUser(home,'','feedback'),/TakeGrain on this computer/);
  assert.match(asUser(home,page(root)),/<html[^>]* data-studio="local"/);
});
