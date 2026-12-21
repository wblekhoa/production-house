// MF-ANA-003: manual and daily updates share one bounded, persistent provider-read budget. No posting or approval.
import fs from 'node:fs';
import {collectNativeYoutube} from './analytics-native.mjs';
import path from 'node:path';
import { analyticsJson, analyticsPlans, analyticsProductions, loadAnalytics, daySevenViews, DAY } from './analytics.mjs';
import { runCollector, publishLock, ROUTE_ID } from './recheck.mjs';
export const ANALYTICS_STATE = '.cache/production-house/analytics-refresh.json';
export const ANALYTICS_DAILY_LIMIT = 6;
const resetAt=day=>new Date(Date.parse(day+'T00:00:00+07:00')+DAY).toISOString();
const dayOf=date=>new Date(new Date(date).getTime()+7*3_600_000).toISOString().slice(0,10);
const stamp=value=>Number.isFinite(Date.parse(value))?Date.parse(value):0;
const identity=(production,post)=>JSON.stringify([production.ownerPath,post.routeId,post.provider,post.providerProfile||'',post.providerPostId]);
// Preserve the existing reservation log when the same remote post moves to a different route.
function remoteKey(id){
 try{
  const [, ,provider,profile,postId]=JSON.parse(id);
  if(provider==='buffer'&&postId)return JSON.stringify([profile||'default',postId]);
 }catch{}
 return id;
}
function readState(root){const state=analyticsJson(root,ANALYTICS_STATE);if(state===null){try{fs.lstatSync(path.join(root,ANALYTICS_STATE));throw new Error('Analytics refresh state unreadable; refusing to reset budget');}catch(e){if(e.code!=='ENOENT')throw e;}return {schemaVersion:1,attempts:[],backoff:{},lastRun:null};}if(state.schemaVersion!==1||!Array.isArray(state.attempts)||!state.backoff||typeof state.backoff!=='object')throw new Error('Invalid analytics refresh state');return state;}
function writeState(root,state){
 const realRoot=fs.realpathSync(root);let folder=realRoot;
 for(const segment of ['.cache','production-house']){folder=path.join(folder,segment);if(!fs.existsSync(folder))fs.mkdirSync(folder);const stat=fs.lstatSync(folder);if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error('Unsafe analytics state directory');}
 const file=path.join(folder,'analytics-refresh.json');try{if(fs.lstatSync(file).isSymbolicLink())throw new Error('Unsafe analytics state file');}catch(e){if(e.code!=='ENOENT')throw e;}
 const temporary=path.join(folder,`analytics-refresh.${process.pid}.${Date.now()}.tmp`);fs.writeFileSync(temporary,JSON.stringify(state,null,2),{flag:'wx',mode:0o600});fs.renameSync(temporary,file);
}
export function analyticsTargets({root,productions=analyticsProductions(root),now=new Date(),state=readState(root),report=loadAnalytics({root,productions,now})}){
 const time=new Date(now).getTime();if(!Number.isFinite(time))throw new Error('Invalid refresh clock');const today=dayOf(now),attempts=state.attempts;
 const reservations=new Map(),seen=new Set();
 for(const attempt of attempts){
  const key=remoteKey(attempt.id);
  reservations.set(key,Math.max(reservations.get(key)||0,stamp(attempt.at)));
 }
 const byRoute=new Map(report.posts.map(p=>[JSON.stringify([p.ownerPath,p.routeId]),p]));
 const used=attempts.filter(a=>dayOf(a.at)===today).length,remaining=Math.max(0,ANALYTICS_DAILY_LIMIT-used);const candidates=[],blocked=[];
 for(const production of analyticsPlans(root,productions)){
  const posts=production.plan.posts;
  for(const post of posts){
   if(post.provider!=='buffer'||!post.providerPostId||!ROUTE_ID.test(post.routeId||'')||posts.filter(p=>p.routeId===post.routeId||p.platform===post.routeId).length!==1)continue;
   if(post.publishStatus!=='posted'&&!(post.publishStatus==='submitted'&&stamp(post.schedule)>0&&stamp(post.schedule)<=time))continue;
   const id=identity(production,post),profile=post.providerProfile||'default';
   const key=remoteKey(id);if(seen.has(key))continue;seen.add(key);
   const last=reservations.get(key)||0;
   const lastCollected=Math.max(last,stamp(post.metricsLatest?.date),stamp(post.metricsStatusLatest?.date));
   const published=stamp(post.postedAt)||stamp(post.schedule),interval=published&&time-published>30*DAY?7*DAY:DAY;
   const due=Math.max(lastCollected?lastCollected+interval:0,stamp(state.backoff[profile]));
   const age=published?(time-published)/DAY:null;
   const observed=byRoute.get(JSON.stringify([production.ownerPath,post.routeId]));
   const needsComparison=observed&&age>=6&&age<=8&&!daySevenViews(observed);
   const priority=needsComparison?0:post.publishStatus==='submitted'?1:
    observed?.quality!=='measured'?2:observed.stale?3:4;
   const reason=['day-7-views','confirm-publication','first-measurement','stale-measurement','follow-up'][priority];
   const target={id,priority,reason,deadline:needsComparison?published+8*DAY:null,productionKey:production.key,ownerRoot:production.ownerRoot,ownerPath:production.ownerPath,routes:[post.routeId],profile,channel:`${post.platform}:${post.account}`,lastAttempt:last||null,eligibleAt:due?new Date(due).toISOString():null};
   if(due>time){blocked.push(target);continue;}candidates.push(target);
  }
 }
 // Time-sensitive comparisons expire. Rotate channels within the other priorities.
 const lastChannel=new Map(),profileCounts=new Map(),channelCounts=new Map(),targets=[];
 for(const a of attempts)lastChannel.set(a.channel,Math.max(lastChannel.get(a.channel)||0,stamp(a.at)));
 const order=(a,b)=>a.priority-b.priority||(a.deadline??0)-(b.deadline??0)
  ||(channelCounts.get(a.channel)||0)-(channelCounts.get(b.channel)||0)
  ||(lastChannel.get(a.channel)||0)-(lastChannel.get(b.channel)||0)
  ||(a.lastAttempt||0)-(b.lastAttempt||0)||a.id.localeCompare(b.id);
 const available=candidates.slice();
 while(targets.length<remaining){
  const index=available.sort(order).findIndex(t=>(profileCounts.get(t.profile)||0)<2);
  if(index<0)break;
  const [target]=available.splice(index,1);
  targets.push(target);
  profileCounts.set(target.profile,(profileCounts.get(target.profile)||0)+1);
  channelCounts.set(target.channel,(channelCounts.get(target.channel)||0)+1);
 }
 return {targets,eligible:candidates.length,remainingDaily:remaining,usedToday:used,blocked:blocked.length,nextEligibleAt:remaining===0?resetAt(today):blocked.map(t=>t.eligibleAt).sort()[0]||null,reason:remaining===0?'daily-budget':targets.length?'ready':blocked.length?'cooldown':'no-eligible-posts',day:today};
}
export async function refreshAnalytics({root,productions=analyticsProductions(root),now=new Date(),runner=runCollector,lock=publishLock,nativeRunner=collectNativeYoutube}){
 const release=lock(root);try{
  const started=Date.now(),state=readState(root),before=loadAnalytics({root,productions,now});
  const selection=analyticsTargets({root,productions,now,state,report:before}),at=new Date(now).toISOString();
  const result={schemaVersion:1,at,checked:0,succeeded:0,failed:0,limited:false,halted:false,reason:selection.reason,remainingDaily:selection.remainingDaily,nextEligibleAt:selection.nextEligibleAt,results:[]};
  for(const target of selection.targets){
   // Reserve before network: process crashes still consume cooldown and budget, preventing duplicate concurrent reads.
   state.attempts.push({id:target.id,profile:target.profile,channel:target.channel,at,status:'started'});writeState(root,state);
   let report,error='';try{report=await runner({root,projectDir:target.ownerRoot,routes:target.routes});}catch(e){error=e.message||'collector failed';result.halted=true;}
   const rows=Array.isArray(report?.results)?report.results:[];const exact=rows.find(r=>r.routeId===target.routes[0]);
   if(!error&&!exact)error='Collector did not return the selected route';
   if(!error&&!exact?.ok)error=exact?.error||'Provider did not confirm metrics';
   const limited=/RATE_LIMIT|rate.?limit|too many requests|\b429\b/i.test(error);
   if(limited){state.backoff[target.profile]=new Date(new Date(now).getTime()+DAY).toISOString();result.limited=true;}
   const attempt=state.attempts.at(-1);attempt.status=error?'failed':'collected';attempt.error=error||null;
   result.checked++;if(error)result.failed++;else result.succeeded++;
   result.results.push({productionKey:target.productionKey,routeId:target.routes[0],profile:target.profile,reason:target.reason,status:attempt.status,error:attempt.error});writeState(root,state);
   if(limited||result.halted)break;
  }
  result.remainingDaily=Math.max(0,selection.remainingDaily-result.checked);
  if(result.remainingDaily===0)result.nextEligibleAt=resetAt(selection.day);
  if(result.limited)result.nextEligibleAt=new Date(new Date(now).getTime()+DAY).toISOString();
  // MF-ANA-012: a successful provider response can still contain the same old snapshot.
  const after=result.checked?loadAnalytics({root,productions,now:new Date(Date.parse(at)+(Date.now()-started))}):before;
  for(const [i,row] of result.results.entries()){
   const target=selection.targets[i];
   const matches=p=>p.ownerPath===target.ownerPath&&p.routeId===row.routeId&&p.channel===target.channel;
   const current=after.posts.find(matches),previous=before.posts.find(matches);
   row.observation=row.status==='failed'?'failed':!current?'unconfirmed':current.quality!=='measured'?'unavailable':
    previous?.quality!=='measured'?'first':stamp(current.measuredAt)>stamp(previous.measuredAt)?'newer':'unchanged';
  }
  result.native=await nativeRunner({root,targets:after.posts,now});
  state.lastRun=result;writeState(root,state);return result;
 }finally{release();}
}
