import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {readSocial,updateSocial,digest} from './social-store.mjs';
import {key,iso,text,importRows,observe} from './social-import.mjs';
import * as providers from './providers.mjs';
import {analyticsPlans,analyticsProductions,loadAnalytics} from '../tooling/production-house/workspace/analytics.mjs';
import {loadPostingRules,scheduleIssues,reservesSchedule} from '../tooling/production-house/workspace/posting-rules.mjs';

export function postingRules(root){
  const file=path.join(root,'shared/publishing/posting-rules.json');
  if(!fs.existsSync(file))return {default:{kind:'other',label:'Lịch riêng',maxPerDay:null,maxPerWeek:null},channels:[]};
  if(!fs.realpathSync(file).startsWith(fs.realpathSync(root)+path.sep))throw Error('Tệp lịch nằm ngoài kho.');
  return loadPostingRules({root,file});
}
function settings(state,input){
  const platform=key(input.platform).toLowerCase(),account=key(input.account).toLowerCase();
  const id=platform+':'+account, provider=input.provider||'manual';
  if(!['manual','buffer','youtube'].includes(provider)||provider==='youtube'&&platform!=='youtube')throw Error('Sai nền tảng.');
  const externalId=provider==='manual'?'':key(input.externalId);
  const timeZone=text(input.timeZone,80),minGapHours=Number(input.minGapHours??24);
  new Intl.DateTimeFormat('vi',{timeZone});
  if(!Number.isFinite(minGapHours)||minGapHours<0||minGapHours>8760)throw Error('Khoảng cách giờ không hợp lệ.');
  const c={id,platform,account,provider,externalId,timeZone,minGapHours,
    audience:text(input.audience),goal:text(input.goal),pillars:text(input.pillars)};
  const old=state.profiles.find(v=>v.id===id);
  if(externalId&&state.profiles.some(x=>x.id!==id&&x.provider===provider&&x.externalId===externalId))throw Error('Mã kết nối đã thuộc kênh khác.');
  if(old){
    if(old.provider!==provider||old.externalId!==externalId)throw Error('Tạo tài khoản mới khi đổi đích kết nối.');
    Object.assign(old,c);
  }else state.profiles.push(c);
  return c;
}
function selected(state,id){
  const c=state.profiles.find(x=>x.id===id);
  if(!c)throw Error('Chọn kênh trước.');
  return c;
}
function validateSlot(root,state,c,p,now){
  if(p.at<=now)throw Error('Cần chọn giờ trong tương lai.');
  const target={...c,postSurface:p.surface}, entries=[{post:target,when:p.at,topic:p.topic}];
  const reserved=new Set();
  for(const x of state.posts){
    if(x.channel!==c.id||x.id===p.id||x.status==='cancelled')continue;
    if(x.remoteId)reserved.add(x.remoteId);
    entries.push({post:{...c,postSurface:x.surface},when:x.publishedAt||x.at,topic:x.topic});
  }
  if(fs.existsSync(path.join(root,'projects'))){
    for(const plan of analyticsPlans(root,analyticsProductions(root))){
      for(const x of plan.plan.posts){
        if(x.platform!==c.platform||x.account!==c.account||!reservesSchedule(x))continue;
        if(x.providerPostId&&reserved.has(x.providerPostId))continue;
        if(x.providerPostId)reserved.add(x.providerPostId);
        entries.push({post:x,when:x.postedAt||x.schedule,topic:plan.plan.topic||plan.plan.videoSlug});
      }
    }
  }
  if(entries.slice(1).some(e=>Math.abs(Date.parse(e.when)-Date.parse(p.at))<Math.max(1,c.minGapHours*3600000)))throw Error('Trùng lịch hoặc quá gần một bài khác của kênh.');
  const issues=scheduleIssues(postingRules(root),target,p.at,entries);
  if(issues.length)throw Error('Vi phạm quy tắc lịch · '+issues.join(', '));
}
function draft(root,state,c,input,now){
  const before=input.id?match(state,input).p:null;
  if(before&&!['draft','approved'].includes(before.status))throw Error('Chỉ sửa được kế hoạch chưa gửi.');

  const media=input.media?text(input.media,2048):'';
  if(media){
    const url=new URL(media);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Dùng đường dẫn video HTTPS công khai không có tham số.');
  }
  const p={id:before?.id||randomUUID(),channel:c.id,title:text(input.title),topic:text(input.topic),caption:text(input.caption,5000),
    surface:key(input.surface||'feed'),at:iso(input.at),media,status:'draft'};
  if(c.provider==='buffer'&&(!['linkedin','threads','facebook'].includes(c.platform)||p.surface!=='feed'))throw Error('Buffer hiện hỗ trợ feed LinkedIn, Facebook và Threads.');
  validateSlot(root,state,c,p,now);
  if(before)state.posts[state.posts.indexOf(before)]=p;
  else state.posts.push(p);
  return preview(c,p);
}
function preview(c,p){
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone:c.timeZone,dateStyle:'short',timeStyle:'medium'}).format(Date.parse(p.at||p.publishedAt));
  return {...p,local,proof:digest([c,p])};
}
function insights(root,c,now){
  const report=loadAnalytics({root,now:new Date(now)}), channel=report.channels.find(v=>v.id===c.id);
  const groups=new Map();
  for(const p of report.posts.filter(v=>v.channel===c.id)){
    const sample=p.history.filter(h=>h.quality==='measured'&&h.metrics.views!=null&&h.ageDays>=6&&h.ageDays<=8)
      .sort((a,b)=>Math.abs(a.ageDays-7)-Math.abs(b.ageDays-7))[0];
    if(!sample)continue;
    const group=[p.surface,p.variant,p.language].join(' / ');
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push({title:p.title,views:sample.metrics.views,measuredAt:sample.measuredAt,source:sample.evidence});
  }
  const comparisons=[];
  for(const [group,items] of groups){
    if(items.length<3)continue;
    items.sort((a,b)=>a.views-b.views);
    const n=items.length;
    comparisons.push({group,n,median:(items[Math.floor((n-1)/2)].views+items[Math.floor(n/2)].views)/2,example:items.at(-1)});
  }
  const prompt=['Khán giả',c.audience,'· Mục tiêu',c.goal,'· Chủ đề',c.pillars,
    comparisons.length?'So sánh phần mở đầu với bài dẫn đầu trong từng nhóm. Chỉ xem đây là giả thuyết.':'Chưa đủ ba bài cùng định dạng được đo lúc 6–8 ngày. Chưa kết luận phong cách nào tốt hơn.',
    'Viết hai phương án mở đầu 3 giây, giữ nguyên chủ đề, thời lượng và lời kêu gọi. Đề xuất lịch thử và đo lượt xem sau 7 ngày. Chỉ tạo nháp.'].join(' ');
  return {published:channel?.published||0,measured:channel?.measured||0,comparisons,prompt};
}
export function dashboard(root,channel,now=new Date().toISOString()){
  const state=readSocial(root),c=channel?selected(state,channel):state.profiles[0];
  if(!c)return {profiles:[],posts:[]};
  return {profiles:state.profiles,profile:c,insights:insights(root,c,now),
    dailyDays:new Set(state.daily.filter(x=>x.channel===c.id).map(x=>x.date)).size,
    posts:state.posts.filter(p=>p.channel===c.id&&p.status!=='cancelled').map(p=>preview(c,p)).sort((a,b)=>b.local.localeCompare(a.local))};
}
function match(state,input){
  const c=selected(state,input.channel),p=state.posts.find(x=>x.id===input.id&&x.channel===c.id);
  if(!p||preview(c,p).proof!==input.proof)throw Error('Nội dung hoặc kênh đã thay đổi. Xem lại trước khi xác nhận.');
  return {p,c};
}
function remoteTime(value){
  try { return iso(value); } catch { return null; }
}
async function reconcile(root,c,p,now,api){
  const record=await api.readBuffer(c,p.remoteId);
  return updateSocial(root,state=>{
    const current=state.posts.find(x=>x.id===p.id);
    if(!current||current.remoteId!==p.remoteId||current.status!==p.status)throw Error('Tình trạng bài đã thay đổi.');
    current.checkedAt=now;
    const dueAt=remoteTime(record.dueAt),sentAt=remoteTime(record.sentAt);
    const slotMatches=p.source==='buffer' || (p.at&&dueAt===p.at);
    const validSend=sentAt && sentAt<=now && (!p.attemptedAt||sentAt>=p.attemptedAt)
      && (!p.at||sentAt>=p.at) && (!p.publishedAt||sentAt===p.publishedAt);
    current.status='held';
    if(record.caption===p.caption&&slotMatches){
      if(record.status==='scheduled'&&!p.publishedAt&&!record.sentAt)current.status='scheduled';
      if(record.status==='sent'&&validSend){
        current.status='published';current.publishedAt=sentAt;
        const measured=remoteTime(record.observedAt);
        if(measured&&measured>=sentAt&&measured<=now&&Object.keys(record.metrics||{}).length){
          observe(state,current,{...record.metrics,observedAt:measured},{kind:'buffer',id:p.remoteId},now);
        }
      }
    }
    return preview(c,current);
  });
}
export async function social(root,input,{now=new Date().toISOString(),api=providers}={}){
  const {action,channel}=input;
  if(action==='list')return dashboard(root,channel,now);
  if(action==='profile')return updateSocial(root,state=>settings(state,input));
  if(action==='draft')return updateSocial(root,state=>draft(root,state,selected(state,channel),input,now));
  if(action==='import')return updateSocial(root,state=>importRows(state,selected(state,channel),input,now));
  const state=readSocial(root), c=selected(state,channel);
  if(action==='sync'&&c.provider==='youtube'){
    const rows=await api.youtube(c,now);
    return rows.length?updateSocial(root,s=>importRows(s,c,{data:JSON.stringify(rows)},now,'youtube')):{added:0};
  }
  if(action==='track'&&c.provider==='buffer'){
    const remoteId=key(input.remoteId);
    const r=await api.readBuffer(c,remoteId);
    if(r.status!=='sent'||!r.sentAt||iso(r.sentAt)>now)throw Error('Chỉ theo dõi bài đã đăng trên đúng kênh.');
    return updateSocial(root,s=>{
      if(s.posts.some(p=>p.channel===channel&&p.remoteId===remoteId))throw Error('Bài đã có trong danh sách.');
      const post={id:randomUUID(),channel,remoteId,source:'buffer',caption:r.caption||'',title:text((r.caption||remoteId).slice(0,120)),
        publishedAt:iso(r.sentAt),status:'published',surface:key(input.surface||'feed'),checkedAt:now};
      if(r.observedAt&&Object.keys(r.metrics).length)observe(s,post,{...r.metrics,observedAt:r.observedAt},{kind:'buffer',id:remoteId},now);
      s.posts.push(post);
      return preview(c,post);
    });
  }
  if(action==='sync'&&c.provider==='buffer'&&!input.id){
    const targets=state.posts.filter(p=>p.channel===channel&&p.remoteId&&p.source!=='import')
      .sort((a,b)=>(a.checkedAt||'').localeCompare(b.checkedAt||'')).slice(0,10);
    let checked=0;
    for(const p of targets){await reconcile(root,c,p,now,api);checked++;}
    return {checked};
  }
  const {p}=match(state,input);
  if(action==='sync'&&c.provider==='buffer'&&p.remoteId&&p.source!=='import')return reconcile(root,c,p,now,api);
  if(action==='cancel'&&['draft','approved'].includes(p.status)){
    return updateSocial(root,s=>{match(s,input).p.status='cancelled';return {cancelled:true};});
  }
  if(action==='approve'&&p.status==='draft'){
    const remote=c.provider==='buffer'?text(await api.checkChannel(c)):'';
    return updateSocial(root,s=>{
      const v=match(s,input).p;
      validateSlot(root,s,c,v,now);
      Object.assign(v,{status:'approved',approvedAt:now,remoteName:remote,approvedProof:input.proof});
      return preview(c,v);
    });
  }
  if(action==='schedule'&&p.status==='approved'&&c.provider==='buffer'&&input.confirm===p.id){
    const {status,approvedAt,approvedProof,remoteName,...original}=p;
    if(digest([c,{...original,status:'draft'}])!==approvedProof||await api.checkChannel(c)!==remoteName)throw Error('Cần duyệt lại đúng kênh và nội dung.');
    updateSocial(root,s=>{
      const v=match(s,input).p;
      validateSlot(root,s,c,v,now);
      Object.assign(v,{status:'pending',attemptedAt:now});
    });
    const remoteId=key(await api.createBuffer(c,p));
    const sent=updateSocial(root,s=>{
      const v=s.posts.find(x=>x.id===p.id);
      if(v.status!=='pending'||s.posts.some(x=>x.channel===channel&&x.remoteId===remoteId))throw Error('Cần đối chiếu mã bài.');
      Object.assign(v,{remoteId,status:'held'});
      return v;
    });
    return reconcile(root,c,sent,now,api);
  }
  if(action==='reconcile'&&c.provider==='buffer'&&p.status==='pending'&&!p.remoteId){
    const remoteId=key(input.remoteId), remote=await api.readBuffer(c,remoteId);
    if(remote.caption!==p.caption||iso(remote.dueAt)!==p.at)throw Error('Sai nội dung hoặc giờ đăng.');
    const linked=updateSocial(root,s=>{
      if(s.posts.some(x=>x.channel===channel&&x.remoteId===remoteId))throw Error('Mã bài đã liên kết.');
      return Object.assign(match(s,input).p,{remoteId,status:'held'});
    });
    return reconcile(root,c,linked,now,api);
  }
  throw Error('Tác vụ không hợp lệ với trạng thái hiện tại.');
}
