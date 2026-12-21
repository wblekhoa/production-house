import {readSocial} from './social-store.mjs';

export function projectSocial(root,existing,now) {
  const state=readSocial(root), plans=[], rows=[], daily=[];
  for(const c of state.profiles){
    const channel=c.platform+':'+c.account;
    for(const metric of ['views','impressions','interactions']){
      const days=new Map();
      for(const o of state.daily.filter(o=>o.channel===c.id&&o.metrics[metric]!=null&&Date.parse(o.observedAt)<=now).sort((a,b)=>a.observedAt.localeCompare(b.observedAt))){
        days.set(o.date,{date:o.date,value:o.metrics[metric],measuredAt:o.observedAt});
      }
      const points=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
      if(points.length)daily.push({channel,kind:'channel-series',metric,aggregation:'daily-flow',points,
        measuredAt:points.map(v=>v.measuredAt).sort().at(-1),source:'social',
        period:{start:points[0].date,end:points.at(-1).date,timezone:c.provider==='youtube'?'America/Los_Angeles':'platform-local'}});
    }
    for(const p of state.posts.filter(p=>p.channel===c.id&&p.status==='published')){
      const prior=existing.flatMap(x=>x.plan.posts).find(x=>x.platform===c.platform&&x.account===c.account&&x.providerPostId===p.remoteId&&x.publishStatus==='posted');
      const post=prior||{platform:c.platform,account:c.account,provider:c.provider,providerProfile:c.id,providerPostId:p.remoteId,
        routeId:p.id,variant:p.surface,postSurface:p.surface,publishStatus:'posted',postedAt:p.publishedAt};
      if(!prior)plans.push({social:true,key:'social-'+p.id,ownerPath:'.local/social',title:p.title,publishing:{topic:p.topic||p.surface},plan:{videoSlug:p.id,posts:[post]}});
      for(const o of state.observations.filter(o=>o.post===p.id))rows.push({...post,normalizationVersion:2,date:o.observedAt,metrics:o.metrics,evidence:{path:'.local/social/state.json',post:p.id,source:o.source}});
    }
  }
  return {plans,rows,daily};
}

export function calendarSocial(root,existing){
  const state=readSocial(root);
  return state.posts.flatMap(p=>{
    if(['cancelled','held','pending'].includes(p.status))return [];
    const c=state.profiles.find(c=>c.id===p.channel);
    if(!c||existing.some(x=>x.publishing?.posts?.some(o=>o.platform===c.platform&&o.account===c.account&&p.remoteId&&p.remoteId===o.providerPostId)))return [];
    const post={platform:c.platform,account:c.account,routeId:p.id,postSurface:p.surface,surface:p.surface,
      content:p.caption||'',body:p.caption||'',postTitle:p.title,state:p.status,
      mode:p.source?'history':c.provider==='buffer'?'automatic':'manual',provider:c.provider,providerPostId:p.remoteId,

      schedule:p.at||p.publishedAt,postedAt:p.publishedAt||null,approval:p.approvedAt?'approved':p.status==='draft'?'pending':null,social:true};
    return [{key:'social-'+p.id,productionId:p.id,title:p.title,publishing:{topic:p.topic||p.surface,posts:[post]}}];
  });
}
