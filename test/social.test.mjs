import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {social} from '../tools/social.mjs';
import {readSocial} from '../tools/social-store.mjs';
import {loadAnalytics} from '../tooling/production-house/workspace/analytics.mjs';
import {createProductionHouseServer} from '../tooling/production-house/server/server.mjs';
import {identity,init} from '../workspace.mjs';

const now='2026-07-02T00:00:00.000Z';
const account={action:'profile',platform:'linkedin',account:'sample',provider:'buffer',externalId:'id-1',goal:'Học làm đồ chơi',audience:'Người mới',pillars:'Mô hình',timeZone:'Asia/Ho_Chi_Minh',minGapHours:24};
const channel='linkedin:sample';
const draft={action:'draft',channel,at:'2026-08-02T09:00+07:00',title:'Hoa',topic:'Màu',caption:'Xem cách làm'};
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'ph-social-'));
async function setup(api={}){
  const root=tmp();
  const call=input=>social(root,{...input,channel},{now,api});
  await call(account);
  return {root,call};
}
test('Import atomicity, duplicate snapshots, zero vs unknown, daily series and comparable content',async()=>{
  const {root,call}=await setup();
  const data='\ufeffid,title,publishedAt,views,interactions\r\n'+[0,50,100].map((n,i)=>'v'+i+',"Một, hai",2026-06-01T00:00Z,'+n+',').join('\r\n');
  const batch={action:'import',data,observedAt:'2026-06-08T00:00Z'};
  await assert.rejects(call({...batch,data:data+'\nv4,Title,2026-06-07T00:00Z,-1,'}));
  assert.equal(readSocial(root).posts.length,0);
  assert.equal((await call(batch)).added,3);
  assert.equal((await call(batch)).skipped,3);
  await assert.rejects(call({...batch,observedAt:'2026-05-01T00:00Z'}));
  await assert.rejects(call({...batch,observedAt:'2027-01-01T00:00Z'}));
  await assert.rejects(call({...batch,data:data.replace('50,','51,')}));
  await call({...batch,data:'Date,Views\n2026-06-01,5\n2026-06-02,0'});
  const report=loadAnalytics({root,productions:[],now:new Date(now)});
  assert.equal(report.coverage.measured,3);
  assert.equal(report.channels[0].views,150);
  assert.equal(report.channels[0].interactions,null);
  assert.ok(report.channels[0].growth.metrics.views);
  fs.mkdirSync(path.join(root,'projects'));
  const m=await call({action:'list'});
  assert.equal(m.insights.comparisons[0].median,50);
  assert.equal(m.dailyDays,2);
  assert.equal(readSocial(tmp()).posts.length,0);
});
test('Exact approval, spacing, stale form, remote confirmation and sent readback',async()=>{
  let calls=0, status='scheduled';
  const api={checkChannel:async()=> 'Example',createBuffer:async()=>{calls++;return 'post-id';},
    readBuffer:async()=>({caption:draft.caption,status,dueAt:draft.at,sentAt:status==='sent'?'2026-08-02T02:00Z':null,metrics:{views:10},observedAt:'2026-08-03T02:00Z'})};
  const {root,call}=await setup(api);
  const p=await call(draft);
  assert.equal(p.local,'2026-08-02 09:00:00');
  await assert.rejects(call({...draft,at:'2026-08-02T03:00Z'}));
  await assert.rejects(call({...draft,at:'2026-09-31T03:00Z'}));
  await assert.rejects(call({...p,action:'schedule',confirm:p.id}));
  const a=await call({...p,action:'approve'});
  await assert.rejects(call({...a,action:'schedule'}));
  await assert.rejects(call({...a,action:'schedule',proof:p.proof,confirm:p.id}));
  assert.equal(calls,0);
  const result=await call({...a,action:'schedule',confirm:p.id});
  assert.equal(result.status,'scheduled');
  assert.equal(result.remoteId,'post-id');
  await assert.rejects(call({...a,action:'schedule',confirm:p.id}));
  status='sent';
  const sync=await social(root,{...result,action:'sync'},{api,now:'2026-08-04T00:00:00.000Z'});
  assert.equal(sync.status,'published');assert.equal(calls,1);
  assert.equal(readSocial(root).observations.length,1);
});
test('Persist uncertainty before network, never retry an ambiguous write, recover matching ID',async()=>{
  const api={checkChannel:async()=> 'Example',createBuffer:async()=>{assert.equal(readSocial(root).posts[0].status,'pending');throw Error('timeout');},
    readBuffer:async()=>({status:'scheduled',caption:draft.caption,dueAt:draft.at})};
  const {root,call}=await setup(api);
  const a=await call({...await call(draft),action:'approve'});
  const submit=()=>call({...a,action:'schedule',confirm:a.id});
  await assert.rejects(submit(),/timeout/);await assert.rejects(submit(),/thay đổi/);
  fs.mkdirSync(path.join(root,'projects'));
  const p=(await call({action:'list'})).posts[0];
  assert.equal(p.status,'pending');
  assert.equal((await call({...p,action:'reconcile',remoteId:'found'})).status,'scheduled');
});
test('Reject changed destinations, broken local states and links out of the workspace',async()=>{
  const {root,call}=await setup({checkChannel:async()=> 'Example'});
  const a=await call({...await call(draft),action:'approve'});
  await assert.rejects(call({...account,externalId:'other'}));
  await call({...account,goal:'new'});
  await assert.rejects(call({...a,action:'schedule',confirm:a.id}));
  const other=tmp();
  fs.symlinkSync(path.join(root,'.local'),path.join(other,'.local'));
  await assert.rejects(social(other,account));
  assert.throws(()=>readSocial(other));
});
test('Social API enforces session, local origin, workspace and isolation from previous code',async t=>{
  const root=path.join(tmp(),'local');init(root);
  const server=createProductionHouseServer({workspaceRoot:root});const {port}=await server.listen();
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+port,url=origin+'/__production-house/';
  const {token}=await (await fetch(url+'workspace-session')).json();
  const send=(body,extra)=>fetch(url+'channels',{method:'POST',headers:{'x-ph-review-token':token,'x-ph-workspace':identity(root),origin,'content-type':'application/json',...extra},body:JSON.stringify(body)});
  assert.equal((await send(account,{origin:'https://example.org'})).status,403);
  assert.equal((await send(account,{'x-ph-workspace':'old'})).status,409);
  assert.equal((await send(account,{'x-ph-review-token':''})).status,403);
  assert.equal((await send({...account,provider:'manual',externalId:''})).status,200);
  assert.equal((await send({...draft,at:'2099-01-01T09:00+07:00'})).status,200);
  const schedule=await (await fetch(url+'schedule')).json();
  const portable=schedule.posts.filter(p=>p.social);
  assert.equal(portable.length,1);
  assert.equal(portable[0].mode,'manual');
  assert.equal(portable[0].surface,'feed');
  assert.equal(portable[0].content,draft.caption);
  assert.equal(portable[0].approval,'pending');
  assert.equal((await fetch(url+'analytics-refresh',{method:'POST'})).status,403);
});
test('Edit resets approval, retains one local slot and rejects stale proof',async()=>{
  const {call,root}=await setup({checkChannel:async()=> 'Example'});
  const a=await call({...await call(draft),action:'approve'});
  const changed=await call({...a,action:'draft',caption:'Mới'});
  assert.equal(changed.status,'draft');
  assert.equal(readSocial(root).posts.length,1);
  await assert.rejects(call({...a,action:'schedule',confirm:a.id}));
});
test('Buffer transport validates ownership, fixed destination, metrics and missing zero',async t=>{
  const api=await import('../tools/providers.mjs');
  process.env.PH_BUFFER_TOKEN='fake';process.env.PH_BUFFER_ORG='demo';
  const {call,root}=await setup(api);
  let channelId='other';
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.buffer.com');assert.equal(options.redirect,'error');
    const {query,variables}=JSON.parse(options.body);
    if(query.includes('mutation')){
      assert.equal(variables.input.channelId,account.externalId);
      assert.equal(variables.input.mode,'customScheduled');
      return Response.json({data:{createPost:{post:{id:'article'}}}});
    }
    if(query.includes('query Channels'))return Response.json({data:{channels:[{id:'id-1',name:'Demo',service:'linkedin',isQueuePaused:false}]}});
    return Response.json({data:{post:{channelId,id:variables.id,text:'Một bài',status:'sent',sentAt:'2026-06-01T00:00Z',
      metricsUpdatedAt:'2026-06-08T00:00Z',metrics:[{type:'views',value:50},{type:'interactions',value:0}]}}});
  });
  await assert.rejects(call({action:'track',remoteId:'example'}));
  channelId=account.externalId;
  await call({action:'track',remoteId:'example'});
  assert.deepEqual(readSocial(root).observations[0].metrics,{views:50});
  assert.equal(await api.checkChannel(account),'Demo');
  assert.equal(await api.createBuffer(account,draft),'article');
  assert.ok(!JSON.stringify(readSocial(root)).includes('fake'));
});
test('YouTube import is scoped to the owner, daily and video counters stay separate',async t=>{
  const root=tmp(), c={...account,platform:'youtube',provider:'youtube'};
  process.env.PH_YOUTUBE_TOKEN='fake';
  const {id}=await social(root,c);let mismatch=true;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
    const u=new URL(url);
    if(u.hostname==='youtubeanalytics.googleapis.com')return Response.json({columnHeaders:[{name:'day'},{name:'views'}],rows:[['2026-06-09',0]]});
    assert.equal(u.hostname,'www.googleapis.com');
    if(u.pathname.endsWith('/channels'))return Response.json({items:[{id:mismatch?'other':'id-1',contentDetails:{relatedPlaylists:{uploads:'uploads'}}}]});
    if(u.pathname.endsWith('/playlistItems'))return Response.json({items:[{contentDetails:{videoId:'example'}}]});
    return Response.json({items:[{id:'example',snippet:{channelId:'id-1',title:'Video',publishedAt:'2026-06-01T00:00Z'},statistics:{viewCount:'15'},status:{privacyStatus:'public'}}]});
  });
  const sync=()=>social(root,{action:'sync',channel:id},{now});
  await assert.rejects(sync(),/YouTube/);mismatch=false;
  assert.equal((await sync()).added,2);
  assert.equal((await sync()).skipped,2);
  assert.equal(readSocial(root).daily[0].metrics.views,0);
  assert.equal(readSocial(root).observations[0].metrics.views,15);
});

test('Hold early, malformed or moved Buffer results even after a successful schedule',async()=>{
  for(const result of [
    {status:'scheduled',dueAt:null},
    {status:'scheduled',dueAt:'invalid'},
    {status:'sent',dueAt:draft.at,sentAt:'2026-06-01T00:00Z'},
    {status:'sent',dueAt:draft.at,sentAt:'2026-08-01T00:00Z'},
    {status:'sent',dueAt:'2026-08-03T02:00Z',sentAt:'2026-08-03T02:00Z'}
  ]){
    let remote={status:'scheduled',dueAt:draft.at};
    const api={checkChannel:async()=> 'Example',createBuffer:async()=> 'id',
      readBuffer:async()=>({caption:draft.caption,...remote})};
    const {root,call}=await setup(api);
    const a=await call({...await call(draft),action:'approve'});
    const scheduled=await call({...a,action:'schedule',confirm:a.id});
    assert.equal(scheduled.status,'scheduled');
    remote=result;
    const latest=await social(root,{...scheduled,action:'sync'},{api,now:'2026-08-04T00:00:00.000Z'});
    assert.equal(latest.status,'held');
  }
});

test('Old provider IDs still reserve slots. Importing the same published ID enriches one record',async()=>{
  const root=path.join(tmp(),'history');init(root);
  const call=input=>social(root,input,{now});
  await call(account);
  const folder=path.join(root,'projects/demo/pop/publish');
  fs.mkdirSync(folder,{recursive:true});
  const post={provider:'buffer',providerProfile:'one',providerPostId:'test',platform:'linkedin',account:'sample',
    approval:'rejected',publishStatus:'failed',schedule:draft.at,routeId:'one',postSurface:'feed'};
  const save=()=>fs.writeFileSync(path.join(folder,'publish-plan.json'),JSON.stringify({videoSlug:'pop',posts:[post]}));
  save();
  await assert.rejects(call(draft),/Trùng/);
  Object.assign(post,{approval:'approved',publishStatus:'posted',postedAt:'2026-01-02T00:00Z'});
  save();
  await call({channel,action:'import',data:'id,publishedAt,views\ntest,2026-01-02T00:00Z,200',observedAt:'2026-01-09T00:00Z'});
  const report=loadAnalytics({root,now:new Date(now)});
  assert.equal(report.coverage.posted,1);
  assert.equal(report.channels[0].views,200);
  const rules=path.join(root,'shared/publishing');
  fs.mkdirSync(rules,{recursive:true});
  fs.writeFileSync(path.join(rules,'posting-rules.json'),JSON.stringify({default:{maxPerDay:null,maxPerWeek:2,oneTopicPerWeek:false,workHours:false},channels:[]}));
  const then={now:'2026-01-02T12:00:00.000Z'};
  const next=await social(root,{...draft,at:'2026-01-03T03:00Z'},then);
  assert.equal(next.status,'draft');
  await assert.rejects(social(root,{...draft,at:'2026-01-04T04:00Z'},then),/capacity/);
});

test('Whole-profile daily history follows each Facebook alias without cross-account leakage',async()=>{
  const root=path.join(tmp(),'history');init(root);
  const rows=[];
  for(const [alias,views] of [['garden',33],['toys',44]]){
    await social(root,{...account,platform:'facebook',provider:'manual',account:alias});
    await social(root,{action:'import',channel:'facebook:'+alias,data:'id,publishedAt,views\nx,2026-06-01T00:00Z,10',observedAt:now});
    rows.push(JSON.stringify({schemaVersion:1,channel:'facebook:'+alias,kind:'channel',period:{start:'2026-06-02',end:'2026-06-02',timezone:'platform-local'},
      metrics:{views},source:{scope:'whole-profile'},measuredAt:'2026-06-04T00:00Z'}));
  }
  const dir=path.join(root,'.local/analytics');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'observations.jsonl'),rows.join('\n'));
  const report=loadAnalytics({root,now:new Date(now)});
  assert.deepEqual(report.channels.map(c=>[c.id,c.growth.metrics.views.points[0].value]).sort(),[['facebook:garden',33],['facebook:toys',44]]);
});
