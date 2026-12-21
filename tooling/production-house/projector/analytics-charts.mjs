// MF-ANA-009: chart model contains only real observations; no interpolation, summed unique audience or guessed growth.
const numeric=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const day=at=>new Date(Date.parse(at)+7*3600000).toISOString().slice(0,10);
const sourceKey=s=>JSON.stringify([s?.method||'',s?.url||'',s?.precision||'']);
export function followerSeries(history=[],{now=new Date().toISOString(),days=30}={}){
 const end=Date.parse(now),start=days==='all'?-Infinity:end-Number(days)*86400000;
 const rows=history.filter(x=>numeric(x.metrics?.followers)&&Number.isFinite(Date.parse(x.measuredAt))&&Date.parse(x.measuredAt)<=end).sort((a,b)=>Date.parse(a.measuredAt)-Date.parse(b.measuredAt));
 const latest=rows.at(-1),key=sourceKey(latest?.source),byDay=new Map();
 for(const r of rows){if(sourceKey(r.source)!==key||Date.parse(r.measuredAt)<start)continue;byDay.set(day(r.measuredAt),{at:r.measuredAt,value:r.metrics.followers,source:r.source,evidence:r.evidence});}
 const points=[...byDay.values()],first=points[0],last=points.at(-1),change=points.length>1?last.value-first.value:null;
 return {points,change,percent:change!==null&&first.value>0?change/first.value*100:null,precision:latest?.source?.precision||'exact',source:latest?.source||null};
}
export function rankedBars(items,metric='views',limit=6){
 return items.filter(x=>numeric(x.value??x.metrics?.[metric])).map(x=>({...x,value:x.value??x.metrics[metric]})).sort((a,b)=>b.value-a.value).slice(0,limit);
}
