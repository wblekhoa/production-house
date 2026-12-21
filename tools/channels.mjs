import {social} from './social.mjs';
// PH-COM-001. Forecasts and observations are separate. A draft never reserves a slot or contacts a provider.
import fs from 'node:fs';
import {analyticsProductions,loadAnalytics} from '../tooling/production-house/workspace/analytics.mjs';

export function example() {
  return {
    timeZone:'Asia/Ho_Chi_Minh',minGapHours:24,
    posts:[
      {platform:'youtube',account:'sample',surface:'shorts',id:'flower',status:'published',at:'2026-01-10T08:00:00+07:00'},
      {platform:'youtube',account:'sample',surface:'shorts',id:'robot',status:'draft',at:'2026-01-10T09:00:00+07:00'},
      {platform:'instagram',account:'sample',surface:'reels',id:'robot',status:'scheduled',at:'2026-01-10T09:00:00+07:00'}
    ],
    observations:[
      {platform:'youtube',account:'sample',surface:'shorts',id:'flower',source:'sample export',observedAt:'2026-01-11T08:00:00+07:00',views:100,interactions:0}
    ]
  };
}
function time(text) {
  if (typeof text!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(text) || !Number.isFinite(Date.parse(text))) throw Error('Expected ISO date and explicit UTC offset.');
  if(new Date(text.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)!==text.slice(0,10)) throw Error('Invalid date.');
  return Date.parse(text);
}
function key(p,post=true) {
  const parts=[p.platform,p.account,p.surface,...(post?[p.id]:[])];
  if(parts.some(v=>typeof v!=='string'||!v.trim()||v.trim()!==v)) throw Error('Missing or ambiguous account, surface or post ID.');
  return JSON.stringify(parts);
}
export function review({posts,observations=[],timeZone,minGapHours=0}) {
  if(!Array.isArray(posts)||!Array.isArray(observations)||!timeZone||!Number.isFinite(minGapHours)||minGapHours<0) throw Error('Check the plan format.');
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone,dateStyle:'short',timeStyle:'medium'});
  const entries=new Map(), latest=new Map(), warnings=[], prior=new Map();
  for(const p of posts){
    if(!['draft','scheduled','published'].includes(p.status)||entries.has(key(p))) throw Error('Unexpected state or duplicate post ID.');
    entries.set(key(p),{...p,ms:time(p.at)});
  }
  const observed=new Set();
  for(const o of observations) {
    const id=key(o), post=entries.get(id), t=time(o.observedAt);
    if(!post||post.status!=='published'||t<post.ms||typeof o.source!=='string'||!o.source.trim()) throw Error('Observation must name a published post, its source and a valid observation time.');
    const metric={observedAt:o.observedAt,source:o.source};
    for(const field of ['views','impressions','interactions']) {
      const v=o[field]??null;
      if(v!==null&&(!Number.isSafeInteger(v)||v<0)) throw Error('Invalid metric '+field);
      metric[field]=v;
    }
    if(observed.has(id+t)) throw Error('Conflicting observation timestamp.');
    observed.add(id+t);
    if (!latest.has(id)||time(latest.get(id).observedAt)<t) latest.set(id,metric);
  }
  const timeline=[...entries.values()].sort((a,b)=>a.ms-b.ms).map(p=>{
    const k=key(p,false), before=prior.get(k);
    if(before && (p.ms===before.ms||p.ms-before.ms<minGapHours*3600000)) {
      warnings.push({platform:p.platform,account:p.account,surface:p.surface,ids:[before.id,p.id],gapMinutes:(p.ms-before.ms)/60000});
    }
    prior.set(k,p);
    return {platform:p.platform,account:p.account,surface:p.surface,id:p.id,status:p.status,local:local.format(p.ms),latest:latest.get(key(p))??null};
  });
  return {readOnly:true,timeZone,minGapHours,timeline,warnings};
}
export async function channels(root,[action='overview',file]) {
  if(action==='example') return example();
  if(action==='review') return review(file ? JSON.parse(fs.readFileSync(file,'utf8')) : example());
  if(action==='list'||action==='sync')return social(root,{action,channel:file});
  if(['profile','draft','import','track','cancel','approve','schedule','reconcile'].includes(action)&&file){
    const input=JSON.parse(fs.readFileSync(file,'utf8'));
    if(action==='import'&&input.file)input.data=fs.readFileSync(input.file,'utf8');
    return social(root,{...input,action});
  }
  if(action!=='overview')throw Error('node ph.mjs guide channels');
  const report=loadAnalytics({root,productions:analyticsProductions(root),now:new Date()});
  return {readOnly:true,refresh:false,coverage:report.coverage,channels:report.channels.map(({id,platform,published,measured,lastMeasuredAt})=>({id,platform,published,measured,lastMeasuredAt}))};
}
