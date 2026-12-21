// No executable adapter, endpoint or credential can be selected by a data folder.
import {key,iso} from './social-import.mjs';

async function request(url,token,body) {
  if(!token)throw Error('Chưa cấu hình thông tin kết nối trên máy.');
  let data;
  try {
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    if(response.ok)data=await response.json();
  } catch {}
  if(!data||data.errors?.length||data.error)throw Error('Không xác minh được phản hồi. Kiểm tra quyền và đối chiếu trên nền tảng.');
  return data;
}
async function buffer(query,variables){
  const result=await request('https://api.buffer.com',process.env.PH_BUFFER_TOKEN,{query,variables});
  return result.data;
}
export async function checkChannel(c) {
  const organizationId=process.env.PH_BUFFER_ORG;
  if(!organizationId)throw Error('Thiếu PH_BUFFER_ORG.');
  const data=await buffer('query Channels($org:OrganizationId!){channels(input:{organizationId:$org}){id name service isQueuePaused}}',{org:organizationId});
  const remote=data?.channels?.find(x=>x.id===c.externalId);
  if(!remote||remote.service!==c.platform||remote.isQueuePaused!==false)throw Error('Sai kênh Buffer hoặc hàng đợi đã tạm dừng.');
  return remote.name;
}
export async function createBuffer(c,p){
  const input={channelId:c.externalId,text:p.caption,dueAt:p.at,schedulingType:'automatic',mode:'customScheduled',
    assets:p.media?[{video:{url:p.media}}]:[]};
  const data=await buffer('mutation Schedule($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id}}}}',{input});
  return key(data?.createPost?.post?.id);
}
export async function readBuffer(c,id){
  const data=await buffer('query Read($id:PostId!){post(input:{id:$id}){id channelId text status dueAt sentAt metricsUpdatedAt metrics{type value}}}',{id});
  const p=data?.post;
  if(!p||p.id!==id||p.channelId!==c.externalId) throw Error('Không khớp mã bài hoặc tài khoản Buffer.');
  const metrics={};
  // Buffer may default missing values to zero. Only a direct export can establish a real zero.
  for(const m of p.metrics||[])if(['views','impressions','interactions'].includes(m.type)&&Number.isSafeInteger(m.value)&&m.value>0)metrics[m.type]=m.value;
  return {status:p.status,caption:p.text,dueAt:p.dueAt,sentAt:p.sentAt,observedAt:p.metricsUpdatedAt,metrics};
}

export async function youtube(c,now) {
  const get=(path,params)=>request('https://www.googleapis.com/youtube/v3/'+path+'?'+new URLSearchParams(params),process.env.PH_YOUTUBE_TOKEN);
  const account=await get('channels',{part:'contentDetails',mine:'true'});
  if(account.items?.length!==1||account.items[0].id!==c.externalId)throw Error('Tài khoản YouTube chưa khớp mã kênh.');
  const playlistId=key(account.items[0].contentDetails.relatedPlaylists.uploads);
  const recent=await get('playlistItems',{part:'contentDetails',playlistId,maxResults:'50'});
  const ids=recent.items.map(x=>key(x.contentDetails.videoId));
  const videos=ids.length?await get('videos',{part:'snippet,statistics,status',id:ids.join(',')}):{items:[]};
  const rows=[];
  for(const v of videos.items){
    if(!ids.includes(v.id)||v.snippet.channelId!==c.externalId)throw Error('Video thuộc kênh khác.');
    if(v.status.privacyStatus!=='public'||v.statistics?.viewCount==null||iso(v.snippet.publishedAt)>now)continue;
    rows.push({id:v.id,title:v.snippet.title,publishedAt:v.snippet.publishedAt,observedAt:now,views:v.statistics.viewCount,surface:'video'});
  }
  const date=n=>new Date(Date.parse(now)-n*86400000).toISOString().slice(0,10);
  const params=new URLSearchParams({ids:'channel==MINE',startDate:date(31),endDate:date(2),metrics:'views',dimensions:'day'});
  const stats=await request('https://youtubeanalytics.googleapis.com/v2/reports?'+params,process.env.PH_YOUTUBE_TOKEN);
  if(stats.columnHeaders?.map(col=>col.name).join(',')!=='day,views')throw Error('Sai cột số liệu YouTube.');
  for(const [date,views] of stats.rows||[]) rows.push({date,views,observedAt:now});
  return rows;
}
