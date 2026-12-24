// PH-DATA-001. Workspace selection belongs to the local user, never to a checked-out project.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const APP = fs.realpathSync(import.meta.dirname);
const hash = value => createHash('sha256').update(value).digest('hex');
export const profileFile = path.join(os.homedir(),'.config','production-house',hash(APP)+'.json');
export const identity = root => hash(JSON.stringify([APP,fs.realpathSync(root)]));
export const json = f => JSON.parse(fs.readFileSync(f,'utf8'));
const marker = '.ph-workspace.json';
const isInside = (a,b) => {
  const rel=path.relative(a,b);
  return !path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep);
};
function canonical(target) {
  if (!target || !path.isAbsolute(target)) throw Error('Use an absolute workspace path.');
  let dir=path.resolve(target);
  while (!fs.existsSync(dir)) {
    const parent=path.dirname(dir);
    if (dir===parent) throw Error('Volume unavailable');
    dir=parent;
  }
  const root=path.resolve(fs.realpathSync(dir),path.relative(dir,target));
  if (isInside(APP,root) || isInside(root,APP)) throw Error('The workspace and app must be separate folders.');
  return root;
}
// Folders made before the app was renamed keep working; a new user gets the new name.
function defaultRoot() {
  const [now,old]=['TakeGrain','Production House'].map(name=>path.join(os.homedir(),name,'Data'));
  return !fs.existsSync(now) && fs.existsSync(path.join(old,marker)) ? old : now;
}
export function profile() {
  if (process.env.PH_DATA_DIR) return {root:canonical(process.env.PH_DATA_DIR),studio:false};
  if (!fs.existsSync(profileFile)) return {root:canonical(defaultRoot()),studio:false};
  const p=json(profileFile);
  if (p.app!==APP || typeof p.studio!=='boolean') throw Error('Invalid local profile.');
  const root=canonical(p.root);
  if (root!==p.root) throw Error('Workspace path changed. Select the folder again.');
  return {root,studio:p.studio};
}
export function trusted(root) {
  const p=profile();
  return p.studio && fs.realpathSync(root)===p.root;
}
export function connect(target,studio=false) {
  if (process.env.PH_DATA_DIR) throw Error('Unset PH_DATA_DIR before saving a profile.');
  const root=canonical(target);
  if (studio) {
    for(const rel of ['projects','shared/video/knowledge.json']) {
      if (!fs.existsSync(path.join(root,rel))) throw Error('Missing studio component '+rel);
    }
  } else init(root);
  fs.mkdirSync(path.dirname(profileFile),{recursive:true,mode:0o700});
  const tmp=profileFile+'.'+process.pid;
  fs.writeFileSync(tmp,JSON.stringify({app:APP,root,studio},null,2)+'\n',{flag:'wx',mode:0o600});
  fs.renameSync(tmp,profileFile);
  return {root,studio};
}
function validateLocal(root) {
  if (!fs.existsSync(path.join(root,marker)) || json(path.join(root,marker)).version!==1)
    throw Error('Unrecognized data folder. Choose a new folder or explicitly connect a trusted existing studio.');
  for (const dir of ['projects','output','shared','shared/video','shared/video/references']) {
    const stat=fs.lstatSync(path.join(root,dir));
    if (!stat.isDirectory()||stat.isSymbolicLink()) throw Error('Invalid data directory '+dir);
  }
  return root;
}

export function init(target, {demo=true}={}) {
  const root=canonical(target);
  if(fs.existsSync(root)) return validateLocal(root);
  fs.mkdirSync(path.dirname(root),{recursive:true,mode:0o700});
  const tmp=fs.mkdtempSync(root+'.init-');
  for (const dir of ['projects','output','shared/video/references']) fs.mkdirSync(path.join(tmp,dir),{recursive:true});
  const refs='shared/video/references/references.json';
  fs.copyFileSync(path.join(APP,refs),path.join(tmp,refs));
  if (demo) fs.cpSync(path.join(APP,'examples/projects/demo'),path.join(tmp,'projects/demo'),{
    recursive:true,mode:fs.constants.COPYFILE_FICLONE,
    filter:source=>{if(fs.lstatSync(source).isSymbolicLink()) throw Error('Linked sample refused');return true;}
  });
  fs.writeFileSync(path.join(tmp,marker),JSON.stringify({version:1,demo})+'\n');
  try { fs.renameSync(tmp,root); }
  catch(e) {
    if (!['EEXIST','ENOTEMPTY','EPERM'].includes(e.code)||!fs.existsSync(path.join(root,marker))) throw e;
    // Only this invocation's unpublished bootstrap directory can be removed.
    fs.rmSync(tmp,{recursive:true});
    return init(root);
  }
  return root;
}
export function workspace({initialize=true}={}) {
  const {root,studio}=profile();
  if(studio) {
    if(!fs.existsSync(path.join(root,'projects'))) throw Error('Connected studio is unavailable.');
    return root;
  }
  // PH-DATA-001 · Preflight must never call the seeding path, even if the folder disappears.
  if (!initialize) return fs.existsSync(root) ? validateLocal(root) : null;
  return init(root);
}
// Custom registries are executable. Only explicitly trusted studios may provide them.
export const toolRoot = root => trusted(root) ? root : APP;
export function commandFor(root,argv) {
  if (argv[0]!=='node' || trusted(root)) return argv;
  if (!/^tooling\/[a-z0-9/-]+\.mjs$/i.test(argv[1])) throw Error('Unsupported command in local workspace.');
  return [process.execPath,path.join(APP,argv[1]),...argv.slice(2)];
}
// The recipe a new draft declares, when the audit contract in use can check it. A studio keeps its own contract.
function draftRecipe(root) {
  try { return json(path.join(toolRoot(root),'shared/video/audit-contract.json')).recipes['short-film'] ? {productionRecipe:'short-film'} : {}; }
  catch { return {}; }
}
export function createDraft(root,slug,title) {
  if (!/^[a-z][a-z0-9-]{1,62}$/.test(slug)||!title?.trim() || title.length>180) throw Error('new <slug> <title> e.g. new morning "Morning coffee"');
  const parent=path.join(root,'projects','local');
  for (const dir of [path.dirname(parent),parent]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    if (!fs.lstatSync(dir).isDirectory()) throw Error('Invalid project directory');
  }
  const dir=path.join(parent,slug);
  fs.mkdirSync(dir);
  for (const part of ['source','output','footage']) fs.mkdirSync(path.join(dir,part));
  const put=(p,v)=>fs.writeFileSync(path.join(dir,p),JSON.stringify(v,null,2)+'\n',{flag:'wx'});
  put('source/brief.json',{idea:title,durationSeconds:35,format:'9:16',mix:[]});
  put('video.json',{schemaVersion:2,slug,title,engine:'external',status:'draft',...draftRecipe(root),format:{w:1080,h:1920,fps:30,ratio:'9:16'},briefRef:'source/brief.json'});
  return {dir,brief:path.join(dir,'source/brief.json')};
}
