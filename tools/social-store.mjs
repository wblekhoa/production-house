import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const blank = () => ({version:1,profiles:[],posts:[],observations:[],daily:[]});

function folder(root,create) {
  let dir=fs.realpathSync(root);
  for(const part of ['.local','social']) {
    dir=path.join(dir,part);
    if(create) {
      try {fs.mkdirSync(dir,{mode:0o700});} catch(e) {if(e.code!=='EEXIST') throw e;}
    }
    const stat=fs.lstatSync(dir,{throwIfNoEntry:false});
    if(!stat) return null;
    if(!stat.isDirectory()) throw Error('Thư mục social không hợp lệ.');
  }
  return dir;
}
export function readSocial(root) {
  const dir=folder(root,false);
  if(!dir) return blank();
  const file=path.join(dir,'state.json'), stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat) return blank();
  if(!stat.isFile()||stat.nlink!==1) throw Error('Tệp social không hợp lệ.');
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  if(data.version!==1||['profiles','posts','observations','daily'].some(k=>!Array.isArray(data[k]))) throw Error('Sai phiên bản dữ liệu social.');
  return data;
}

// Serialize CLI and dashboard writers. Persist a reservation before the first outbound write.
export function updateSocial(root,edit) {
  const dir=folder(root,true), lock=path.join(dir,'write.lock');
  try {fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});}
  catch {throw Error('Kho social đang khóa. Kiểm tra tiến trình trước khi thử lại.');}
  try {
    const state=readSocial(root), result=edit(state);
    if(result?.then) throw Error('Không chờ mạng trong lúc giữ khóa.');
    const tmp=path.join(dir,randomUUID()+'.tmp');
    fs.writeFileSync(tmp,JSON.stringify(state),{mode:0o600,flag:'wx',flush:true});
    fs.renameSync(tmp,path.join(dir,'state.json'));
    return result;
  } finally {fs.unlinkSync(lock);}
}
