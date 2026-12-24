// MF-ANA-010: dated channel growth shared by UI and AI; never sum unique audiences or cumulative post counters.
const DAY=86400000;
const shift=(day,n)=>new Date(Date.parse(day)+n*DAY).toISOString().slice(0,10);
const direction=n=>n>0?'up':n<0?'down':'flat';
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function buildChannelGrowth(observations=[],{now=new Date().toISOString()}={}){
 const latest=new Map(),time=Date.parse(now);
 for(const r of observations){if(r.kind!=='channel-series'||r.aggregation!=='daily-flow'||!['views','impressions','interactions','netFollowers','newFollowers','watchTimeSeconds'].includes(r.metric)||!Number.isFinite(Date.parse(r.measuredAt))||Date.parse(r.measuredAt)>time||!validDate(r.period?.start)||!validDate(r.period?.end)||!['UTC','America/Los_Angeles','platform-local'].includes(r.period?.timezone))continue;if(!latest.has(r.metric)||Date.parse(r.measuredAt)>=Date.parse(latest.get(r.metric).measuredAt))latest.set(r.metric,r);}
 const metrics={};
 for(const [metric,r] of latest){
  // MF-ANA-011: unknown platform timezone holds back both UTC today and yesterday.
  const timezoneVerified=r.period.timezone!=='platform-local';
  const calendarToday=new Intl.DateTimeFormat('en-CA',{timeZone:timezoneVerified?r.period.timezone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time));
  const today=timezoneVerified?calendarToday:shift(calendarToday,-1);
  const points=(r.points||[]).filter(p=>validDate(p.date)&&p.date>=r.period.start&&p.date<=r.period.end&&p.date<today).sort((a,b)=>a.date.localeCompare(b.date));
  const byDate=new Map();for(const p of points){if(byDate.has(p.date))byDate.set(p.date,{date:p.date,value:null});else byDate.set(p.date,p);}
  let end=r.period.end<today?r.period.end:shift(today,-1);while(byDate.get(end)?.provisional)end=shift(end,-1);
  const finite=p=>p&&!p.provisional&&typeof p.value==='number'&&Number.isFinite(p.value)&&(metric==='netFollowers'||metric==='interactions'&&!!r.source?.signedValues||p.value>=0);
  const window=(start,finish)=>{let sum=0,coveredDays=0;const days=(Date.parse(finish)-Date.parse(start))/DAY+1;for(let i=0;i<days;i++){const p=byDate.get(shift(start,i));if(finite(p)){sum+=p.value;coveredDays++;}}return {start,end:finish,days,coveredDays,value:coveredDays===days?sum:null};};
  const windows={};for(const days of [7,30,90]){
   const current=window(shift(end,1-days),end),previous=window(shift(end,1-2*days),shift(end,-days));
   const complete=current.value!==null&&previous.value!==null,change=complete?current.value-previous.value:null;
   // A positive net follower total means channel audience grew, even when growth was slower than the prior period.
   const status=metric==='netFollowers'&&current.value!==null?direction(current.value):complete?direction(change):'unknown';
   windows[days]={status,comparisonStatus:complete?direction(change):'unknown',current,previous,change,percent:complete&&previous.value>0&&metric!=='netFollowers'?change/previous.value*100:null,reason:status==='unknown'?'incomplete-daily-history':null};
  }
  metrics[metric]={metric,timezoneVerified,audienceGrowthClaim:metric==='netFollowers',aggregation:'daily-flow',period:r.period,measuredAt:r.measuredAt,source:r.source,evidence:r.evidence,points,through:end,stale:(Date.parse(today)-Date.parse(end))/DAY>7,windows};
 }
 return {metrics,definition:'Equal adjacent complete reporting-day totals. Net follower status is current-period net change; its comparisonStatus measures acceleration. New followers are acquisitions, not net audience growth. Unknown platform timezone withholds the two most recent UTC calendar dates. Scope is the whole native channel, not only TakeGrain videos.'};
}
