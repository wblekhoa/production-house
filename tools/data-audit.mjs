import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

// Report-only. A second filename may be editorial evidence, even when the bytes are identical.
export async function duplicates(root,{deep=false,maxBytes=2e9}={}) {
  const sizes=new Map(),inodes=new Set();
  let files=0,links=0,bytesRead=0,unread=0,skipped=0;
  function walk(rel){
    let entries;
    try {
      const dir=path.join(root,rel);
      if (!fs.lstatSync(dir).isDirectory()) return;
      entries=fs.readdirSync(dir,{withFileTypes:true});
    } catch { unread++; return; }
    for (const e of entries) {
      if(e.name.startsWith('.')||e.isSymbolicLink()||['node_modules','_archive','_dist','proof'].includes(e.name)) continue;
      const item=rel+'/'+e.name;
      if(e.isDirectory()) { walk(item);continue; }
      if(!e.isFile()||!/\.(mp4|mov|webm|m4a|wav|mp3|png|jpe?g|webp|json|txt|md)$/i.test(e.name)) continue;
      if(!deep && !item.startsWith('output/') && !item.includes('/output/') && !/\/video.json$/.test(item)) continue;
      let st;
      try {st=fs.lstatSync(path.join(root,item),{bigint:true});} catch{unread++;continue;}
      if(!st.isFile() || !st.size) continue;
      files++;
      const inode=st.dev+':'+st.ino;
      if(inodes.has(inode)) {links++;continue;}
      inodes.add(inode);
      const size=Number(st.size);
      if(!sizes.has(size)) sizes.set(size,[]);
      sizes.get(size).push({item,st});
    }
  }
  for (const dir of deep?['projects','output','shared','universal-assets']:['projects','output']) walk(dir);
  const groups=[];
  for (const [size,entries] of [...sizes].sort(([a],[b])=>a-b)) {
    if(entries.length<2) continue;
    const hashes=new Map();
    for(const {item,st} of entries) {
      if(bytesRead+size>maxBytes) {skipped++;continue;}
      try {
        const file=path.join(root,item), hash=createHash('sha256');
        for await(const chunk of fs.createReadStream(file)) hash.update(chunk);
        bytesRead+=size;
        const current=fs.lstatSync(file,{bigint:true});
        if (current.ino!==st.ino||current.size!==st.size||current.mtimeNs!==st.mtimeNs) { unread++;continue; }
        const id=hash.digest('hex');
        if(!hashes.has(id)) hashes.set(id,[]);
        hashes.get(id).push(item);
      } catch {unread++;}
    }
    for(const [sha256,paths] of hashes) if(paths.length>1) groups.push({sha256,size,paths});
  }
  return {readOnly:true,scope:deep?'media-and-documents':'outputs-and-manifests',files,links,bytesRead,unread,skipped,
    duplicateGroups:groups.length,logicalRepeatBytes:groups.reduce((n,g)=>n+g.size*(g.paths.length-1),0),groups:groups.reverse()};
}
