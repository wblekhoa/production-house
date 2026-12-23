import {projectSocial} from '../../../tools/social-projection.mjs';
import {buildChannelGrowth} from './analytics-growth.mjs';
// MF-ANA-001: identity, quality and deduplication.
// MF-ANA-002: one read-only projection for PH and AI; counters remain observations, never inferred audience growth.
import fs from 'node:fs';
import {readNativeObservations,youtubeVideoId,YOUTUBE_STATE} from './analytics-native.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildCatalog } from '../catalog/build.mjs';
import { resolveContained } from '../lib/paths.mjs';
import { scheduleTopic } from '../../publish/lib/schedule-topics.mjs';
import { EXTRA_METRICS, METRIC_DEFINITIONS, CHANNEL_CAPABILITIES, extendedMetrics } from './analytics-metrics.mjs';
export const DAY = 86_400_000;
export const METRICS = ['views','impressions','likes','comments','shares','saves','clicks','interactions',...EXTRA_METRICS];
const numeric = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const stamp = value => { const t=Date.parse(value);return Number.isFinite(t)?t:null; };
const emptyMetrics=()=>Object.fromEntries(METRICS.map(k=>[k,null]));
function safeFile(root,relative) { try { const file=resolveContained(root,relative);return fs.statSync(file).isFile()?file:null; } catch{return null;} }
export function analyticsJson(root,relative,fallback=null) { try {const file=safeFile(root,relative);return file?JSON.parse(fs.readFileSync(file,'utf8')):fallback;}catch{return fallback;} }
function rowsAt(root,relative) { const file=safeFile(root,relative);if(!file)return [];return fs.readFileSync(file,'utf8').split(/\r?\n/).flatMap((line,index)=>{try{return [{...JSON.parse(line),evidence:{path:relative,line:index+1}}];}catch{return [];}}); }
export function analyticsProductions(root) {
 return buildCatalog({workspaceRoot:root,generatedAt:new Date().toISOString()}).productions.filter(p=>!p.ownerPath.startsWith('projects/legacy/')).map(p=>({...p,key:crypto.createHash('sha256').update(p.productionId).digest('hex'),title:p.title||p.slug||path.basename(p.ownerPath)}));
}
export function analyticsPlans(root,productions) {
 const seen=new Set();return productions.flatMap(production=>{
  if(typeof production.ownerPath!=='string'||!production.ownerPath.startsWith('projects/')||production.ownerPath.startsWith('projects/legacy/'))return [];
  let dir;try{dir=resolveContained(root,production.ownerPath);}catch{return [];}
  const rel=path.relative(fs.realpathSync(root),dir).split(path.sep).join('/');
  if(!rel.startsWith('projects/')||rel.startsWith('projects/legacy/')||seen.has(dir))return [];seen.add(dir);
  const plan=analyticsJson(root,`${rel}/publish/publish-plan.json`);if(!Array.isArray(plan?.posts))return [];
  return [{...production,ownerPath:rel,ownerRoot:dir,plan}];
 });
}
function matches(row,post,slug) {
 if(row.platform!==post.platform||row.account!==post.account||row.provider!==post.provider)return false;
 if(row.normalizationVersion===2&&(row.providerProfile||'')!==(post.providerProfile||''))return false;
 if(row.providerProfile&&post.providerProfile&&row.providerProfile!==post.providerProfile)return false;
 if(row.providerPostId&&post.providerPostId)return row.providerPostId===post.providerPostId;
 return !row.providerPostId&&!post.providerPostId&&row.videoSlug===slug&&row.routeId===post.routeId;
}
function insight(kind,message,evidence,nextAction,confidence='high') {return {kind,confidence,message,evidence,nextAction};}
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2;};
// MF-ANA-003: plan reads against the same evidence used for cohort comparisons.
export const daySevenViews=post=>post.history.find(s=>s.quality==='measured'&&s.metrics.views!==null&&s.ageDays>=6&&s.ageDays<=8);
function comparisons(posts,now) {
 const groups=new Map();for(const post of posts){
  const published=stamp(post.postedAt);if(published===null)continue;
  const sample=daySevenViews(post);
  if(!sample)continue;const age=(now-published)/DAY;if(age<8||age>=64)continue;
  const key=JSON.stringify([post.variant,post.language,post.surface]);if(!groups.has(key))groups.set(key,{variant:post.variant,language:post.language,surface:post.surface,recent:[],previous:[]});
  groups.get(key)[age<36?'recent':'previous'].push({postId:post.id,value:sample.metrics.views,evidence:sample.evidence});
 }
 return [...groups.values()].map(g=>{const enough=g.recent.length>=3&&g.previous.length>=3;const recent=enough?median(g.recent.map(x=>x.value)):null;const previous=enough?median(g.previous.map(x=>x.value)):null;return {...g,status:enough?'measured':'insufficient',metric:'views',sampleAgeDays:[6,8],recentWindowDays:[8,36],previousWindowDays:[36,64],recentMedian:recent,previousMedian:previous,percent:enough&&previous>0?(recent-previous)/previous*100:null};});
}
// MF-ANA-013: native totals cover the whole account. A rolling window never supplies a daily point.
function channelCapabilities(platform,history){
 const base={checkedAt:'2026-11-17',...CHANNEL_CAPABILITIES[platform]};
 const observed=history.findLast(r=>r.source?.scope==='whole-profile'&&r.source.method==='native-dashboard'&&r.period);
 if(!observed)return base;
 const audience={
  instagram:'Estimated Meta accounts reached across this Instagram profile in the reported period.',
  threads:'Threads profiles that saw posts in the reported period.',
  facebook:'Whole profile totals. Unique viewers and group attribution are unavailable.'
 };
 return {...base,checkedAt:observed.measuredAt.slice(0,10),verifiedProfile:observed.source.profileUrl,
  automatic:'Daily native dashboard check in the existing Chrome profile. Requires an active session.',
  audience:audience[platform],retention:platform==='facebook'?'Three-second and one-minute view counts only.':'No native retention curve collected.',
  nextAction:'Check the dates and scope in nativePeriods before you compare periods.'};
}
function metaPeriods(history){
 const periods={};
 for(const row of history){
  if(row.source?.scope!=='whole-profile'||!row.period)continue;
  const {start,end}=row.period,days=(Date.parse(end)-Date.parse(start))/DAY+1;
  if(days!==1&&days!==30)continue;
  const key=days===1?'day':'days30';
  if(!periods[key]||end>periods[key].end)periods[key]={...row.period,metrics:{}};
  if(end!==periods[key].end)continue;
  for(const [metric,value] of Object.entries(row.metrics)){
   periods[key].metrics[metric]={value,precision:row.source.precision,measuredAt:row.measuredAt,evidence:row.evidence};
  }
 }
 return periods;
}
function facebookDaily(history){
 const series=[];
 for(const metric of ['views','interactions','netFollowers']){
  const rows=history.filter(r=>r.channel?.startsWith('facebook:')&&r.source?.scope==='whole-profile'&&
   r.period&&r.period.start===r.period.end&&r.period.timezone==='platform-local'&&Number.isSafeInteger(r.metrics?.[metric]));
  if(!rows.length)continue;
  const dates=rows.map(r=>r.period.end).sort(),latest=rows.at(-1);
  series.push({kind:'channel-series',aggregation:'daily-flow',metric,channel:latest.channel,measuredAt:latest.measuredAt,
   source:latest.source,evidence:latest.evidence,period:{start:dates[0],end:dates.at(-1),timezone:'platform-local'},
   points:rows.map(r=>({date:r.period.end,value:r.metrics[metric],evidence:r.evidence}))});
 }
 return series;
}
export function loadAnalytics({root,productions=analyticsProductions(root),now=new Date()}) {
 const time=new Date(now).getTime();if(!Number.isFinite(time))throw new Error('Invalid analytics clock');
 const existing=analyticsPlans(root,productions), social=projectSocial(root,existing,time);
 const nativeRows=[...readNativeObservations(root),...social.daily];
 const posts=[],seen=new Set(),globalRows=[...rowsAt(root,'shared/publishing/performance-log.jsonl'),...social.rows];let excludedFutureSamples=0,excludedPrepublicationSamples=0;
 for(const production of [...existing,...social.plans]){
  const localRows=production.social?[]:rowsAt(root,`${production.ownerPath}/publish/logs/performance.jsonl`),plan=production.plan;
  for(const post of plan.posts){
   if(post.publishStatus!=='posted')continue;
   const effectiveUrl=post.url||post.providerStatusLatest?.url||null;
   const identity=JSON.stringify([post.provider||'',post.providerProfile||'',post.platform||'',post.account||'',post.providerPostId||`${production.ownerPath}:${post.routeId}`]);if(seen.has(identity))continue;seen.add(identity);
   // Slugs/route ids can repeat across productions (for example tap-01). Only the
   // per-production log can establish ownership for a record without a provider id.
   const matching=[...globalRows.filter(r=>r.providerPostId&&post.providerPostId),...localRows].filter(r=>matches(r,post,plan.videoSlug));const samples=new Map();
   for(const row of matching){
    const at=stamp(row.providerStatus?.metricsUpdatedAt)||stamp(row.date);if(at===null)continue;if(at>time){excludedFutureSamples++;continue;}
    if(stamp(post.postedAt)!==null&&at<stamp(post.postedAt)){excludedPrepublicationSamples++;continue;}
    // Legacy collectors filled missing data with zero. Expose those records, but never calculate from them.
    const valid=row.normalizationVersion===2&&!row.providerStatus?.error&&(!row.providerStatus?.status||['sent','published','available'].includes(row.providerStatus.status));
    const extra=valid?extendedMetrics(row):{metrics:{},evidence:{}};
    const metrics=valid?{...Object.fromEntries(METRICS.map(k=>[k,numeric(row.metrics?.[k])])),...extra.metrics}:emptyMetrics();
    const sample={measuredAt:new Date(at).toISOString(),collectedAt:row.date||null,ageDays:stamp(post.postedAt)!==null?(at-stamp(post.postedAt))/DAY:null,quality:valid?'measured':'legacy',metrics,metricEvidence:extra.evidence,evidence:row.evidence};
    const previous=samples.get(at);
    // Prefer trustworthy observations before the local-source tie-break. A legacy
    // zero or failed read must not erase a measured snapshot at the same instant.
    if(!previous||previous.quality!=='measured'||sample.quality==='measured')samples.set(at,sample);
   }
   for(const native of nativeRows){
    if(native.kind!=='post'||native.source?.method!=='youtube-data-api'||native.ownerPath!==production.ownerPath||native.routeId!==post.routeId||native.channel!==`${post.platform}:${post.account}`||!youtubeVideoId(effectiveUrl)||native.nativeId!==youtubeVideoId(effectiveUrl))continue;
    const at=stamp(native.measuredAt);if(at===null||at>time||(stamp(post.postedAt)!==null&&at<stamp(post.postedAt)))continue;
    const metrics={...emptyMetrics(),...Object.fromEntries(Object.entries(native.metrics||{}).filter(([k])=>METRICS.includes(k)).map(([k,v])=>[k,numeric(v)]))};
    samples.set(at,{measuredAt:native.measuredAt,collectedAt:native.measuredAt,ageDays:stamp(post.postedAt)!==null?(at-stamp(post.postedAt))/DAY:null,quality:'measured',metrics,metricEvidence:Object.fromEntries(Object.keys(native.metrics||{}).map(k=>[k,{...native.evidence,source:native.source}])),evidence:native.evidence});
   }
   const history=[...samples.values()].sort((a,b)=>Date.parse(a.measuredAt)-Date.parse(b.measuredAt));
   const latest=history.filter(s=>s.quality==='measured').at(-1);const metrics=latest?.metrics||emptyMetrics();
   const quality=latest?(METRICS.some(k=>metrics[k]!==null)?'measured':'unavailable'):history.length?'legacy':'missing';
   const previous=history.filter(s=>s.quality==='measured'&&s.metrics.views!==null).slice(-2);
   const change=previous.length===2?{from:previous[0].measuredAt,to:previous[1].measuredAt,views:previous[1].metrics.views-previous[0].metrics.views,kind:'observed-cumulative-change',evidence:previous.map(s=>s.evidence)}:null;
   const retention=nativeRows.filter(o=>o.kind==='retention'&&o.ownerPath===production.ownerPath&&o.routeId===post.routeId&&o.channel===`${post.platform}:${post.account}`&&youtubeVideoId(effectiveUrl)&&o.nativeId===youtubeVideoId(effectiveUrl)&&stamp(o.measuredAt)!==null&&stamp(o.measuredAt)<=time).sort((a,b)=>stamp(a.measuredAt)-stamp(b.measuredAt)).at(-1)||null;
   posts.push({retention,provider:post.provider||'unknown',id:identity,productionKey:production.key,routeId:post.routeId||'',title:production.title||plan.videoSlug,videoSlug:plan.videoSlug,platform:post.platform||'unknown',account:post.account||'unknown',channel:`${post.platform||'unknown'}:${post.account||'unknown'}`,variant:post.variant||'unknown',surface:post.postSurface||'',language:plan.variants?.[post.variant]?.language||post.language||'unknown',topic:production.publishing?.topic||scheduleTopic(production.ownerRoot,{root}),url:effectiveUrl,postedAt:post.postedAt||null,metrics,metricEvidence:latest?.metricEvidence||{},measuredAt:latest?.measuredAt||null,quality,stale:!latest||time-Date.parse(latest.measuredAt)>7*DAY,history,change,source:{path:production.social?'.local/social/state.json':`${production.ownerPath}/publish/publish-plan.json`,routeId:post.routeId},ownerPath:production.ownerPath});
  }
 }
 posts.sort((a,b)=>(stamp(b.postedAt)||0)-(stamp(a.postedAt)||0)||a.id.localeCompare(b.id));
 const channels=[...new Set([...posts,...social.daily].map(p=>p.channel))].map(id=>{
  const items=posts.filter(p=>p.channel===id),measured=items.filter(p=>p.quality==='measured'),insights=[];
  const sum=k=>{const values=items.map(p=>p.metrics[k]).filter(v=>v!==null);return values.length?values.reduce((a,b)=>a+b,0):null;};
  const missing=items.length-measured.length,stale=items.filter(p=>p.stale).length;
  if(missing)insights.push(insight('coverage',`Posts without reliable numbers: ${missing}/${items.length}.`,items.filter(p=>p.quality!=='measured').map(p=>p.source),'Update the numbers before you judge the content.'));
  if(stale)insights.push(insight('freshness',`Posts with no numbers from the last 7 days: ${stale}.`,items.filter(p=>p.stale).map(p=>p.source),'Measure new posts first, and posts that never had numbers.'));
  const cohorts=comparisons(items,time),enough=cohorts.filter(c=>c.status==='measured');
  for(const c of enough){if(c.percent===null)continue;insights.push(insight('cohort',`Median views at 6-8 days old are ${c.percent>=0?'up':'down'} ${Math.abs(c.percent).toFixed(1)}% (${c.variant}).`,[...c.recent,...c.previous].map(x=>x.evidence),c.percent<0?'Compare the openings and topics of the two groups, then try one change in the next video.':'Look at the best videos in the group and repeat one trait. This does not prove the cause.','medium'));}
  if(!enough.length)insights.push(insight('insufficient-comparison','Not enough videos of the same kind and age to judge progress.',[],'Collect numbers around day 7. Each group needs at least 3 posts.'));
  // MF-ANA-009: expose observed channel history to charts and AI, never invent intermediate growth.
  const audienceHistory=nativeRows.filter(o=>o.kind==='channel'&&o.channel===id&&stamp(o.measuredAt)!==null&&stamp(o.measuredAt)<=time).sort((a,b)=>stamp(a.measuredAt)-stamp(b.measuredAt));
  const audienceEvidence={};
  for(const observation of audienceHistory){
   for(const [key,value] of Object.entries(observation.metrics||{})){if(numeric(value)===null&&!(key==='netFollowers'&&Number.isSafeInteger(value)))continue;audienceEvidence[key]={value,measuredAt:observation.measuredAt,period:key==='followers'?null:observation.period||null,source:observation.source,evidence:observation.evidence};}
  }
  return {growth:buildChannelGrowth([...nativeRows.filter(o=>o.channel===id),...facebookDaily(audienceHistory)],{now:new Date(time).toISOString()}),capabilities:channelCapabilities((items[0]?.platform??id.split(':')[0]),audienceHistory),id,label:id,platform:(items[0]?.platform??id.split(':')[0]),account:(items[0]?.account??id.split(':')[1]),published:items.length,measured:measured.length,coverage:items.length?measured.length/items.length:0,views:sum('views'),impressions:sum('impressions'),interactions:sum('interactions'),followers:audienceEvidence.followers?.value??null,audience:audienceEvidence.uniqueViewers?.value??null,audienceEvidence,audienceHistory,lastMeasuredAt:measured.map(p=>p.measuredAt).sort().at(-1)||null,trend:{status:enough.length?'measured':'unknown',comparisons:cohorts},insights};
 });
 const refresh=analyticsJson(root,'.cache/production-house/analytics-refresh.json',null);
 const collection=collectionReport(channels,posts,analyticsJson(root,YOUTUBE_STATE),time);
 return {schemaVersion:1,collection,generatedAt:new Date(time).toISOString(),timezone:'Asia/Ho_Chi_Minh',readOnly:true,goals:['views','engagement','audience'],definitions:{extended:METRIC_DEFINITIONS,views:'Latest observed cumulative views; sum is across covered posts, not views earned in a selected period.',interactions:'Provider normalized interaction sum; components may be incomplete. No cross-platform engagement ranking.',audience:'Channel observations retain source, reporting window and precision. Reach differs from unique video viewers. Never sum unique audiences across posts/channels; follower stock does not attribute growth to a post.',trend:'Same channel/surface/variant/language, first available 6–8 day views snapshot, >=3 posts in each nonoverlapping 28-day cohort.'},coverage:{posted:posts.length,measured:posts.filter(p=>p.quality==='measured').length,missing:posts.filter(p=>p.quality==='missing').length,legacy:posts.filter(p=>p.quality==='legacy').length,unavailable:posts.filter(p=>p.quality==='unavailable').length,excludedFutureSamples,excludedPrepublicationSamples},extendedCoverage:Object.fromEntries(EXTRA_METRICS.map(k=>[k,posts.filter(p=>p.metrics[k]!==null).length])),channels,posts,insights:channels.flatMap(c=>c.insights.map(i=>({...i,channel:c.id}))),refresh};
}

// MF-ANA-012: keep collection gaps separate from content performance and from access grants.
function collectionReport(channels,posts,youtube,time){
 const rows=channels.map(channel=>{
  const items=posts.filter(p=>p.channel===channel.id);
  const gaps=items.filter(p=>p.quality!=='measured');
  const gapsByProvider=Object.fromEntries(Object.entries(Object.groupBy(gaps,p=>p.provider)).map(([provider,list])=>[provider,list.length]));
  const daily={},actions=[];
  const metrics=channel.growth.metrics;
  for(const m of Object.values(metrics)){
   const week=m.windows[7],complete=week.current.coveredDays===7&&week.previous.coveredDays===7;
   daily[m.metric]={through:m.through,measuredAt:m.measuredAt,status:m.stale?'stale':complete?'ready':'incomplete',
    coveredDays:week.current.coveredDays,previousCoveredDays:week.previous.coveredDays,
    week:complete&&!m.stale?{start:week.current.start,end:week.current.end,current:week.current.value,
     previous:week.previous.value,change:week.change}:null};
  }
  const series=Object.values(daily);
  const history=!series.length?'missing':series.some(m=>m.status==='stale')?'stale':
   series.some(m=>m.status==='incomplete')?'incomplete':'ready';
  // An export's dated follower count is distinct from a live profile observation.
  const net=metrics.netFollowers;
  let exportedFollowers=null;
  if(net?.source?.format==='tiktok'&&net.source.derivation==='consecutive-follower-stock-difference'){
   const last=net.points.filter(p=>p.date===net.through);
   if(last.length===1&&!last[0].provisional&&Number.isSafeInteger(last[0].followers)&&last[0].followers>=0)
    exportedFollowers={date:net.through,value:last[0].followers};
  }
  if(['youtube','youtube-shorts'].includes(channel.platform)&&youtube?.channel===channel.id&&youtube.status==='error'&&stamp(youtube.at)!==null&&stamp(youtube.at)<=time)
   actions.push(/invalid_grant/i.test(youtube.error)?'reconnect-youtube':'check-youtube-collector');
  const nativePeriods=metaPeriods(channel.audienceHistory);
  if(history==='missing')actions.push(nativePeriods.days30?'period-only':'check-native-access');
  if(history==='stale')actions.push('refresh-native-export');
  if(series.some(m=>m.status==='incomplete'))actions.push('check-reporting-gaps');
  if(gapsByProvider.buffer)actions.push('check-buffer-coverage');
  if(gaps.some(p=>p.provider!=='buffer'))actions.push('check-non-buffer-posts');
  const count=key=>items.filter(p=>p.metrics[key]!==null).length;
  const stock=channel.audienceEvidence.followers;
  const followerStock=stock?{value:stock.value,precision:stock.source?.precision??null,measuredAt:stock.measuredAt}:null;
  return {id:channel.id,nativePeriods,followerStock,published:items.length,measured:channel.measured,gapsByProvider,
   staleMeasured:items.filter(p=>p.quality==='measured'&&p.stale).length,
   viewsMeasured:count('views'),interactionsMeasured:count('interactions'),uniqueViewersMeasured:count('uniqueViewers'),
   retentionCurves:items.filter(p=>p.retention).length,lastMeasuredAt:channel.lastMeasuredAt,
   followerObservedAt:channel.audienceEvidence.followers?.measuredAt??null,exportedFollowers,history,daily,actions};
 });
 const count=status=>rows.filter(c=>c.history===status).length;
 return {historyCounts:{ready:count('ready'),incomplete:count('incomplete'),stale:count('stale'),missing:count('missing')},
  definition:'Native periods describe whole profiles. Do not add overlapping windows or unique viewers. History readiness covers daily metrics only, for two consecutive complete 7-day periods. Stale takes precedence. Post gaps are grouped by provider, independent of refresh eligibility. Exported followers are dated stocks.',
  channels:rows};
}
