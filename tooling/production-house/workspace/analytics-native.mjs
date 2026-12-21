export const YOUTUBE_STATE = '.cache/production-house/analytics-native.json';
import fs from 'node:fs';
import {resolveContained} from '../lib/paths.mjs';

export function readNativeObservations(root) {
  const file = '.local/analytics/observations.jsonl';
  let data;
  try { data = fs.readFileSync(resolveContained(root,file),'utf8'); } catch { return []; }
  return data.split(/\r?\n/).flatMap((line,i)=>{
    try {
      const row=JSON.parse(line);
      return row?.schemaVersion===1 ? [{...row,evidence:{path:file,line:i+1}}] : [];
    } catch { return []; }
  });
}
export async function collectNativeYoutube() { throw Error('No connected account'); }
export function youtubeVideoId(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;const id=u.hostname==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)?u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.startsWith('/shorts/')?u.pathname.split('/')[2]:null:null;return /^[\w-]{11}$/.test(id||'')?id:null;}catch{return null;}}