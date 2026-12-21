// PH-UI-001. Only reviewed adapters can select public paths. Never execute upstream code.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash, randomUUID} from 'node:crypto';
import {repoSources} from '../tooling/production-house/server/repo-covers.mjs';

const home = path.join(os.homedir(), '.cache', 'production-house', 'style-sources');
const day = 86400000;
const cpp = 'cpp-3d-styles', lemo = 'lemo-opuscar', mg = 'mg-styles-15';
const labels = new Map([[cpp,'C++ 3D Styles'],[lemo,'Lemo Opuscar'],[mg,'MG Styles']]);
const hash = /^[a-f0-9]{40}$/;
const title = (v, max=300) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[\x00-\x08\x0e-\x1f]/.test(v)) throw Error('Invalid style text');
  return v.trim();
};
const slug = v => {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9-]{0,67}$/.test(v)) throw Error('Invalid style slug');
  return v;
};
function save(file, bytes) {
  const temp = file + '.' + randomUUID();
  fs.writeFileSync(temp, bytes, {flag:'wx'});
  fs.renameSync(temp, file);
}
function read(file, limit) {
  try {
    const stat = fs.lstatSync(file);
    if (stat.isFile() && stat.size <= limit) return fs.readFileSync(file);
  } catch {}
}
async function download(url, max) {
  for (let attempt=0; ; attempt++) {
    const res = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
    if (!res.ok) {
      if (attempt<2 && res.status>=500) continue;
      throw Error('HTTP ' + res.status);
    }
    let n=0;
    const chunks=[];
    for await (const bytes of res.body) {
      n+=bytes.length;
      if (n>max) throw Error('Style data too large');
      chunks.push(bytes);
    }
    return Buffer.concat(chunks);
  }
}
function matches(bytes, sha) {
  return bytes && createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===sha;
}
export function stylePoster(key, dir=home) {
  if (typeof key!=='string' || !/^[a-f0-9]{40}\.(jpg|webp)$/.test(key)) return;
  const bytes=read(path.join(dir,key), 1500000);
  if (matches(bytes,key.slice(0,40))) return bytes;
}
async function pool(rows, transform) {
  const pending=rows.entries(), out=[];
  let failure;
  await Promise.all(Array.from({length:6},async()=>{
    for(const [i,row] of pending) {
      if(failure) break;
      try {out[i]=await transform(row);} catch(e){failure=e;}
    }
  }));
  if(failure) throw failure;
  return out;
}

export async function parseStyles(source, files, json, poster) {
  if (source===cpp) {
    const lib='skills/code-to-video-cpp/library/';
    const meta=await json('viewer/data/metadata.json'), scenes=await json('viewer/data/scenes.json');
    const recipes=[...files.keys()].filter(p=>/^skills\/code-to-video-cpp\/library\/recipes\/[1-9]\d*\.json$/.test(p));
    if (recipes.length!==Object.keys(meta).length || recipes.length>1500) throw Error('Incomplete recipe index');
    return pool(recipes,async file=>{
      const r=await json(file);
      const key=slug(r.id), tags=meta[key], scene=scenes[key];
      if (!tags || !scene || !Number.isSafeInteger(r.number) || file!==lib+'recipes/'+r.number+'.json') throw Error('Recipe mismatch');
      return {key,name:r.style,group:scene.look,summary:r.mechanism,detail:[r.title,r.action,r.transfer,r.risk,...tags.terms,...(tags.language??[]),...scene.subjects].filter(Boolean).join('\n'),
        file,poster:await poster(lib+'stills/'+r.number+'.webp')};
    });
  }
  const films=await json(source===mg?'site/data.js':'styleboard/catalog.json');
  if (!Array.isArray(films) || films.length>800) throw Error('Invalid film list');
  return pool(films,async film=>{
    const key=slug(film.slug);
    if (source===mg) {
      if(film.poster!=='videos/'+key+'.jpg') throw Error('Poster mismatch');
      return {key,name:film.name_en,group:'Motion design',summary:film.about_en,detail:[film.work_en,film.how_en].join('\n'),
        file:'demos/'+key,poster:await poster(film.poster)};
    }
    return {key,name:film.en,group:film.cat_en,summary:film.line,detail:film.uses.join(' · '),
      file:'styles/'+key+'/STYLE.md',poster:await poster('styleboard/img/'+key+'_0.jpg')};
  });
}
function validate(source, snapshot) {
  const ids=new Set();
  if (!hash.test(snapshot.ref) || !Array.isArray(snapshot.rows) || !snapshot.rows.length || snapshot.rows.length>1500) throw Error('Invalid snapshot');
  for(const row of snapshot.rows) {
    const key=slug(row.key);
    const validPath=source===cpp ? /^skills\/code-to-video-cpp\/library\/recipes\/[1-9]\d*\.json$/.test(row.file)
      : row.file===(source===mg?'demos/'+key:'styles/'+key+'/STYLE.md');
    if (ids.has(key) || !validPath || !/^[a-f0-9]{40}\.(jpg|webp)$/.test(row.poster)) throw Error('Duplicate or invalid reference');
    ids.add(key);
    title(row.name); title(row.group,100); title(row.summary,3500); title(row.detail,10000);
  }
  return snapshot;
}
function snapshotFor(source, dir) {
  try {return validate(source,JSON.parse(read(path.join(dir,source+'.json'),12000000)));} catch {return null;}
}
export async function refreshSource(source,dir=home,get=download) {
  if(!labels.has(source)) throw Error('Unknown style source');
  fs.mkdirSync(dir,{recursive:true});
  const repo=repoSources.get(source).repo;
  const tree=JSON.parse(await get('https://api.github.com/repos/'+repo+'/git/trees/HEAD?recursive=1',6000000));
  if(tree.truncated!==false || !hash.test(tree.sha)) throw Error('Incomplete tree');
  const files=new Map(tree.tree.map(x=>[x.path,x]));
  async function blob(file,ext) {
    const node=files.get(file);
    if (!node || node.type!=='blob' || !hash.test(node.sha) || node.size>1500000) throw Error('Invalid asset '+file);
    const key=node.sha+'.'+ext, dest=path.join(dir,key);
    let bytes=read(dest,1500000);
    if (!matches(bytes,node.sha)) {
      bytes=await get('https://raw.githubusercontent.com/'+repo+'/'+tree.sha+'/'+file,node.size);
      if (!matches(bytes,node.sha)) throw Error('Blob mismatch '+file);
      save(dest,bytes);
    }
    return {key,bytes};
  }
  async function json(file) {
    let text=(await blob(file,'data')).bytes.toString('utf8');
    if(file==='site/data.js') {
      const match=/^\s*(?:\/\/[^\n]*\n)?\s*window\.FILMS\s*=\s*(\[[\s\S]*\])\s*;?\s*$/.exec(text);
      if (!match) throw Error('Unexpected MG data format');
      text=match[1];
    }
    return JSON.parse(text);
  }
  async function poster(file) {
    const ext=path.extname(file).slice(1);
    const {key,bytes}=await blob(file,ext);
    if(ext==='jpg' ? bytes.readUInt16BE(0)!==0xffd8 : bytes.toString('ascii',8,12)!=='WEBP') throw Error('Bad poster '+file);
    return key;
  }
  const rows=await parseStyles(source,files,json,poster);
  if(rows.some(r=>!files.has(r.file))) throw Error('Missing style source');
  const snapshot=validate(source,{ref:tree.sha,checked:Date.now(),rows});
  const previous=snapshotFor(source,dir);
  if(previous && rows.length<previous.rows.length*0.8) throw Error('Unexpected catalog shrinkage');
  save(path.join(dir,source+'.json'),JSON.stringify(snapshot));
  return {source,ref:tree.sha,count:rows.length};
}

const keywords = [
  [/\b(wood|wooden|timber|marquetry)\b/i,'gỗ'], [/\bglass\b/i,'thủy tinh kính'],
  [/\bclay(mation)?\b/i,'đất sét'], [/\b(paper|origami)\b/i,'giấy'],
  [/\b(toys?|puppets?|dolls?)\b/i,'đồ chơi'], [/\b(plastic|resin)\b/i,'nhựa'],
  [/\b(gold|brass|steel|metal|chrome)\b/i,'kim loại'], [/\b(hand.dra(wn|wing)|sketch)\b/i,'vẽ tay'],
  [/\b(liquid|fluid)\b/i,'chất lỏng'], [/\b(cinematic|film)\b/i,'điện ảnh'],
  [/\b(paint|painted|painterly)\b/i,'hội họa'], [/\bminiature\b/i,'mô hình thu nhỏ']
];

function jobFor(source,group) {
  if (source===cpp || group.includes('3D')) return 'material';
  if (/Film|Documentary/.test(group)) return 'cinema';
  if (/Painting|Sketch|Cartoons|Crafts/.test(group)) return 'drawn';
  if (/Data|Screens|Instruments/.test(group)) return 'ui';
  return 'graphic';
}

// Only enrich a matching upstream entry. An unrelated local slug or a learned style wins.
export function mergeStyles(data,dir=home) {
  const styles=new Map(data.items.filter(i=>i.kind==='style').map(i=>[i.id,i]));
  const knownTags=new Set(data.tags.map(t=>t.id));
  for(const [source,label] of labels) {
    const snapshot=snapshotFor(source,dir);
    if(!snapshot) continue;
    const base='https://github.com/'+repoSources.get(source).repo+'/';
    const pending=[];
    for (const row of snapshot.rows) {
      const id=source===cpp?'cpp-'+row.key:source===mg?'mg-'+row.key:row.key;
      const local=styles.get(id);
      if (local && (source!==lemo || local.sample || !local.open.some(l=>l.startsWith(base) && l.endsWith('/styles/'+id)))) continue;
      const url=base+(source===mg?'tree/':'blob/')+snapshot.ref+'/'+row.file;
      const item=local ?? {kind:'style',id,title:row.name,summary:row.summary,sourceOnly:true,
        job:jobFor(source,row.group),needs:[],tags:source===cpp && knownTags.has('3d')?['3d']:[]};
      const open=[url,...(item.open??[]).filter(l=>!l.startsWith(base))].slice(0,6);
      const meta=label+' · '+row.group;
      const hints=keywords.filter(([re])=>re.test([row.name,row.group,row.summary].join(' '))).map(([,vi])=>vi);
      const card=[meta,row.name,row.summary,row.detail,...hints,url].join('\n');
      pending.push({item,local,fields:{open,meta:[meta,...hints].join(' · '),extra:meta,card,styleSource:source,sourceLabel:label,
        image:'/production-house/source-poster?key='+row.poster}});
    }
    // A growing feed must not take the existing knowledge viewer over its safety limit.
    if(data.items.length+pending.filter(p=>!p.local).length>5000) continue;
    for(const {item,local,fields} of pending) {
      Object.assign(item,fields);
      if(!local) { styles.set(item.id,item); data.items.push(item); }
    }
  }
  return data;
}

export function sourceStatus(dir=home) {
  const auto=fs.existsSync(path.join(dir,'automatic'));
  const sources=Array.from(labels,([source,label])=>{
    const cached=snapshotFor(source,dir);
    return {source,label,count:cached?.rows.length??0,ref:cached?.ref,checked:cached?.checked};
  });
  return {auto,sources};
}

export async function syncStyles(action,dir=home,refresh=refreshSource) {
  if(!['status','sync','enable','disable','due'].includes(action)) throw Error('sources status | sync | enable | disable');
  if(action==='enable'||action==='disable') {
    fs.mkdirSync(dir,{recursive:true});
    const flag=path.join(dir,'automatic');
    if(action==='enable') save(flag,'1');
    else if(fs.existsSync(flag)) fs.unlinkSync(flag);
  }
  const status=sourceStatus(dir), errors=[];
  if(action==='status'||action==='disable'||(action==='due'&&!status.auto)) return status;
  for(const {source,checked} of status.sources) {
    if(action==='due' && Date.now()-checked<day) continue;
    try {await refresh(source,dir);} catch(e) {errors.push({source,error:e.message});}
  }
  return {...sourceStatus(dir),errors};
}

export function startAutoSync() {
  if(!sourceStatus().auto) return;
  let busy=false;
  async function update() {
    if(busy) return;
    busy=true;
    try {
      const result=await syncStyles('due');
      for(const {source,error} of result.errors??[]) console.warn(source,error);
    } catch(e) {console.warn('Style refresh:',e.message);}
    finally {busy=false;}
  }
  void update();
  return setInterval(update,day/24).unref();
}
