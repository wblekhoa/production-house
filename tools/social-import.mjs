import {digest} from './social-store.mjs';
import {randomUUID} from 'node:crypto';

export function iso(s) {
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(s) ||
    !Number.isFinite(Date.parse(s))||day(s.slice(0,10))!==s.slice(0,10)) throw Error('Cần giờ ISO có múi giờ, ví dụ 2027-01-20T09:00+07:00.');
  return new Date(s).toISOString();
}
function day(s) {
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s) throw Error('Ngày cần đúng dạng YYYY-MM-DD.');
  return s;
}
export function text(s,max=300) {
  if(typeof s!=='string'||!s.trim()||s.length>max||s.includes('\0')) throw Error('Thiếu hoặc quá dài một trường bắt buộc.');
  return s.trim();
}
export function key(s) {
  if(typeof s!=='string'||!/^[-a-zA-Z0-9_.@]{1,120}$/.test(s)) throw Error('Kiểm tra lại mã kênh hoặc mã bài.');
  return s;
}
const aliases={
  id:['id','content','video id','post id','nội dung','mã bài viết'],title:['title','video title','tiêu đề video'],
  date:['date','ngày'],views:['views','lượt xem','số lượt xem','video views'],
  impressions:['impressions','lượt hiển thị','số lượt hiển thị'],interactions:['interactions','tương tác','lượt tương tác'],
  publishedAt:['publishedat','postedat'],observedAt:['observedat'],surface:['surface'],account:['account'],platform:['platform']
};
function csv(input) {
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<=input.length;i++){
    const c=input[i]??'\n';
    if(c==='"'){
      if(quoted&&input[i+1]==='"'){field+='"';i++;}else quoted=!quoted;
    }else if(!quoted&&(c===','||c==='\n')){
      row.push(field.trim());field='';
      if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];}
    }else field+=c;
  }
  if(quoted||!rows.length) throw Error('Kiểm tra định dạng CSV.');
  const header=rows.shift().map(h=>h.toLowerCase());
  const names=header.map(h=>Object.keys(aliases).find(k=>aliases[k].includes(h)));
  const known=names.filter(Boolean);
  if(new Set(known).size!==known.length) throw Error('Cột CSV bị trùng.');
  return rows.map(r=>{
    if(r.length!==header.length) throw Error('Số cột CSV không khớp.');
    return Object.fromEntries(r.flatMap((v,i)=>names[i]&&v?[[names[i],v]]:[]));
  });
}
export function observe(state,p,row,source,now) {
  const observedAt=iso(row.observedAt), metrics={};
  if(observedAt>now||observedAt<p.publishedAt) throw Error('Thời điểm đo ngoài khoảng hợp lệ.');
  for(const k of ['views','impressions','interactions']){
    const v=row[k];
    if(v==null||v==='')continue;
    if(!['string','number'].includes(typeof v)||!/^\d+$/.test(v)||!Number.isSafeInteger(+v)) throw Error('Chỉ số phải là số nguyên không âm.');
    metrics[k]=Number(v);
  }
  if(!Object.keys(metrics).length)throw Error('Chưa có chỉ số để nhập.');
  const list=row.date?state.daily:state.observations;
  const snapshot=row.date?{channel:p.channel,date:day(row.date)}:{post:p.id};
  if(row.date&&row.date>observedAt.slice(0,10)) throw Error('Ngày đo ở tương lai.');
  const prior=list.find(o=>o.observedAt===observedAt&&(row.date?o.channel===p.channel&&o.date===row.date:o.post===p.id));
  if(prior){
    if(digest(metrics)!==digest(prior.metrics))throw Error('Cùng thời điểm có hai kết quả khác nhau.');
    return 0;
  }
  list.push({...snapshot,observedAt,metrics,source});
  return 1;
}
export function importRows(state,profile,input,now,kind='import'){
  const raw=text(input.data,1500000).replace(/^\uFEFF/,'');
  const rows=raw.startsWith('[')?JSON.parse(raw):csv(raw);
  if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('Nhập từ 1 đến 5.000 dòng.');
  const file=digest(raw), channel=profile.id;
  let added=0;
  for(const [index,r] of rows.entries()){
    try {
      const row={...r,observedAt:r.observedAt||input.observedAt};
      if((r.account&&r.account!==profile.account)||(r.platform&&r.platform!==profile.platform))throw Error('Sai kênh.');
      const source={file,row:index+1,kind};
      if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Cần một đối tượng cho mỗi dòng.');
      if(r.date){
        if(r.id||r.publishedAt)throw Error('Tách số liệu theo ngày khỏi số liệu bài đăng.');
        added+=observe(state,{channel,publishedAt:''},row,source,now);continue;
      }
      const remoteId=key(r.id), surface=key(r.surface||input.surface||'feed');
      let p=state.posts.find(x=>x.channel===channel&&x.remoteId===remoteId);
      if(p&&p.surface!==surface)throw Error('Mã bài đã có ở định dạng khác.');
      if(!p){
        p={channel,id:randomUUID(),surface,remoteId,title:text(r.title||remoteId),publishedAt:iso(r.publishedAt),source:kind,status:'published'};
        state.posts.push(p);
      }
      if(p.status!=='published'||(r.publishedAt&&iso(r.publishedAt)!==p.publishedAt))throw Error('Bài chưa đăng hoặc sai giờ xuất bản.');
      added+=observe(state,p,row,source,now);
    }catch(e){throw Error('Dòng '+(index+1)+' · '+e.message);}
  }
  return {added,skipped:rows.length-added};
}
