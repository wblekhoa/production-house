// MF-ANA-005: recover explicit provider fields; reach, viewers and followers are different populations.
export const EXTRA_METRICS = ['reach','uniqueViewers','watchTimeSeconds','averageWatchSeconds','attributedFollowers','completionRate'];
export const METRIC_DEFINITIONS = {
 reach:{unit:'accounts',scope:'post',aggregation:'never-sum',meaning:'Provider-reported accounts reached; not necessarily video viewers.'},
 uniqueViewers:{unit:'people',scope:'post',aggregation:'never-sum',meaning:'Provider-reported unique viewers of this video, not a deduplicated channel audience.'},
 watchTimeSeconds:{unit:'seconds',scope:'post',aggregation:'same-window-only',meaning:'Total watch time, converted only from explicitly labeled units.'},
 averageWatchSeconds:{unit:'seconds',scope:'post',aggregation:'never-average-averages',meaning:'Average watch duration, not a retention curve or completion percentage.'},
 attributedFollowers:{unit:'people',scope:'post',aggregation:'provider-attribution',meaning:'Follows explicitly attributed to a post by the provider, not total channel followers.'},
 completionRate:{unit:'percent',scope:'post',aggregation:'never-average-averages',meaning:'Only explicitly supplied completion rate; never derived from average watch time.'}
};
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export function extendedMetrics(row){
 const metrics=Object.fromEntries(EXTRA_METRICS.map(k=>[k,null])),evidence={};
 if(row.provider!=='buffer')return {metrics,evidence};
 for(const raw of Array.isArray(row.metrics?.rawMetrics)?row.metrics.rawMetrics:[]){
  const value=number(raw?.value);if(value===null)continue;
  const type=String(raw.type||''),name=String(raw.name||'');let key,scale=1;
  if(type==='reach')key='reach';else if(type==='viewers')key='uniqueViewers';else if(type==='follows')key='attributedFollowers';
  else if(type==='totalTimeWatched'&&name==='Watch Time (min)'){key='watchTimeSeconds';scale=60;}
  else if(type==='averageTimeWatched'&&name==='Avg. Watch Time (sec)')key='averageWatchSeconds';
  if(!key||metrics[key]!==null)continue;
  metrics[key]=value*scale;evidence[key]={...row.evidence,rawType:type,rawName:name,rawValue:value,unit:METRIC_DEFINITIONS[key].unit,conversion:scale===1?'identity':'minutes-to-seconds'};
 }
 return {metrics,evidence};
}
// MF-ANA-007: capability is a collection plan, never proof a particular account granted access.
export const CHANNEL_CAPABILITIES={};