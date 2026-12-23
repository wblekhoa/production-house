import {workspace,toolRoot} from '../../workspace.mjs';
import {catalog} from '../../tools/catalog.mjs';
// Local snapshots are outside shared/video. Only an explicit positive rating creates one.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {validSample, validIngredients, roles, storedRole, defaultRole, directions, composePrompt} from '../production-house/projector/style-mix.mjs';
import {dataText} from '../production-house/projector/i18n.mjs';
import {itemJob} from '../production-house/projector/library-jobs.mjs';

const run = promisify(execFile);
const snapshot = /^ph-style-[a-f0-9]{64}$/;
const trim = (v,n=1500) => typeof v === 'string' ? v.trim().slice(0,n) : '';
function local(root, rel, dir=false) {
  let file = root;
  for (const part of rel.split('/')) {
    if (!part || /^[.]/.test(part) || /[:\\%\x00-\x1f]/.test(part)) throw Error('This path is not valid.');
    file = path.join(file,part);
    if (fs.lstatSync(file).isSymbolicLink()) throw Error('Symbolic links are not allowed.');
  }
  const stat = fs.statSync(file);
  if (dir ? !stat.isDirectory() : !stat.isFile()) throw Error('This is the wrong type of file.');
  return file;
}
function read(root, rel) {
  try {
    const f = local(root,rel);
    if (fs.statSync(f).size <= 128*1024) return fs.readFileSync(f,'utf8');
  } catch { /* missing or unsafe input */ }
  return '';
}
function json(root,rel) { try { return JSON.parse(read(root,rel)) ?? {}; } catch { return {}; } }
async function digest(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
export function readLearned(root, only) {
  let names;
  try { names = only ? [only] : fs.readdirSync(local(root,'output',true)); } catch { return []; }
  const items = [];
  for (const id of names.filter(name => snapshot.test(name))) {
    const base = 'output/'+id+'/';
    const {title,summary,sample} = json(root,base+'recipe.json');
    if (!trim(title) || title.length>300 || typeof summary!=='string' || summary.length>4000 ||
      !sample?.learned || 'ph-style-'+sample.sha256 !== id) continue;
    const it = {kind:'style',id,title,summary,sample,needs:[],tags:[],open:[base+'film.mp4',base+'recipe.json']};
    if (!validSample(it)) continue;
    it.job = itemJob(it);
    it.card = [sample.keep,sample.vary,sample.test,sample.prompt].join('\n');
    items.push(it);
  }
  return items;
}

export async function learnStyle(root, rel, {good,keep='',expected}={}) {
  if (good !== true || typeof keep !== 'string' || keep.length>500) throw Error('This needs a good rating and a note of up to 500 characters.');
  if (!/^(?:projects\/.+\/output\/|output\/[^/]+\/).+\.mp4$/i.test(rel) || rel.startsWith('output/ph-style-')) throw Error('Choose an MP4 in the output folder.');
  const source = local(root,rel);
  const owner = rel.startsWith('projects/') ? rel.split('/output/')[0] : rel.split('/').slice(0,2).join('/');
  const sha256 = await digest(source);
  if (expected && sha256 !== expected) throw Error('The video has changed. Reload the page.');
  const id = 'ph-style-'+sha256;
  fs.mkdirSync(path.join(root,'output'),{recursive:true});
  const output = local(root,'output',true);
  const target = path.join(output,id);
  const existing = async () => {
    local(root,'output/'+id+'/poster.jpg');
    if (!readLearned(root,id).length || await digest(local(root,'output/'+id+'/film.mp4')) !== sha256)
      throw Error('The earlier saved copy is damaged.');
    return {id,created:false};
  };
  if (fs.existsSync(target)) return existing();
  const brief = json(root,owner+'/source/brief.json');
  const spec = json(root,owner+'/source/style-recipe.json');
  const prompt = read(root,owner+'/source/prompt.txt').trim();
  const manifest = json(root,owner+'/video.json');
  const title = trim(manifest.title,200) || path.basename(source).slice(0,-4).slice(0,200) || 'Video';
  const listed = spec.ingredients ?? Array.from(prompt.matchAll(/^• (.+?) · .+ \(([a-z]+:[\w.-]+)\)\s*$/gm),m=>({key:m[2],role:m[1]}));
  const ingredients = Array.isArray(listed) ? listed.map(e=>e?.role ? {...e,role:storedRole(e.role)} : e) : listed;
  const told = Object.fromEntries(Object.entries(spec.parts ?? {}).map(([k,v])=>[storedRole(k),v]));
  const parts = Object.fromEntries(roles.filter(k=>trim(told[k])).map(k=>[k,trim(told[k],500)]));
  const missing = [!trim(brief.idea) && 'an idea', !prompt && !trim(spec.prompt) && 'a prompt', !Object.keys(parts).length && 'a note for each role'].filter(Boolean);
  const mix = spec.mix ?? brief.mix;
  const args = ['-v','error','-protocol_whitelist','file','-f','mov','-i',source];
  const options = {timeout:30000,maxBuffer:1024*1024};
  let info;
  try {
    info = JSON.parse((await run('ffprobe',[...args,'-select_streams','V:0','-show_entries','stream=width,height,avg_frame_rate:format=duration','-of','json'],options)).stdout);
  } catch { throw Error('This needs ffprobe and a readable MP4.'); }
  const stream = info.streams?.[0], seconds = Number(info.format?.duration);
  const [a,b] = (stream?.avg_frame_rate ?? '').split('/').map(Number);
  if (!stream?.width || !stream.height || !(seconds>0) || !(a/b>0) || !Number.isFinite(a/b)) throw Error('The MP4 has no readable picture.');
  const format = [Number(seconds.toFixed(2))+' seconds',stream.width+'×'+stream.height,Number((a/b).toFixed(3))+' fps'].join(' · ');
  const sample = {learned:true,sha256,format,parts,ingredients,mix:Array.isArray(mix)?mix:[],
    keywords:[title.slice(0,80),trim(manifest.contentType,80),trim(keep,80)].filter(Boolean),
    keep:trim(keep)||trim(spec.keep)||trim(brief.idea)||'Watch the original and decide which details to keep before you build.',
    vary:trim(spec.vary)||'Change the subject and try one change at a time.',
    test:trim(spec.test)||'Try 3 seconds, then compare the picture and pacing with the saved copy.',
    prompt:trim(spec.prompt)||trim(prompt)||'Watch the reference video and suggest three ways to use it for a new subject. Say which parts are guesses.'};
  if (!validIngredients(ingredients) || !validSample({kind:'style',id,sample})) throw Error('Check the roles and technique groups in the recipe.');
  const summary = [trim(brief.idea,700),trim(keep),missing.length?'Missing: '+missing.join(', ')+'.':''].filter(Boolean).join(' ') || format;
  const recipe = {schemaVersion:1,id,title,summary,sample,source:rel,missing,originalPrompt:prompt.slice(0,16000),savedAt:new Date().toISOString()};
  const stage = fs.mkdtempSync(path.join(output,'.ph-style-'));
  const film = path.join(stage,'film.mp4');
  await fs.promises.copyFile(source,film,fs.constants.COPYFILE_FICLONE);
  if (await digest(film)!==sha256) throw Error('The video changed while it was being saved.');
  try {
    await run('ffmpeg',['-nostdin',...args.slice(0,-1),film,'-frames:v','1','-vf','scale=480:-2',path.join(stage,'poster.jpg')],options);
  } catch { throw Error('FFmpeg is needed to make the cover picture.'); }
  local(stage,'poster.jpg');
  fs.writeFileSync(path.join(stage,'recipe.json'),JSON.stringify(recipe,null,2)+'\n');
  try { fs.renameSync(stage,target); } catch (e) { if (fs.existsSync(target)) return existing(); throw e; }
  return {id,created:true,missing};
}

export async function styleCommand(root,[action='list',...args]) {
  if (action==='learn') return learnStyle(root,args[0],{good:args.includes('--good'),keep:args.includes('--keep')?args[args.indexOf('--keep')+1]:''});
  const {items,feedStats=[]} = catalog(root,readLearned(root));
  const art = json(toolRoot(root),'shared/video/art-styles.json').styles ?? [];
  for (const a of art) items.push({kind:'art',id:a.id,title:a.title||a.name||a.id,summary:a.summary||a.description||'',tags:[],open:['shared/video/art-styles.json']});
  const key = i=>i.kind+':'+i.id;
  function lookup(q) {
    let found = items.filter(i=>key(i)===q || i.id===q || (i.learnedAlias && [i.learnedAlias,"style:"+i.learnedAlias].includes(q)));
    if (!found.length) {
      const named = items.filter(i=>i.sample && i.title.split(' · ')[0].toLowerCase()===q?.toLowerCase());
      const original = named.filter(i=>!i.sample.learned);
      found = original.length ? original : named;
    }
    if (found.length!==1) throw Error('Exactly one card ID is needed for '+q);
    return found[0];
  }
  if (action==='list' && args[0]==='--sources') {
    if(args[1]==='--stats') return feedStats;
    return items.filter(i=>i.styleSource && (args[1]==='--all' || (args[1]==='--prompts'?i.promptText:i.kind==='style')))
      .map(i=>({key:key(i),title:i.title,source:i.sourceLabel}));
  }
  if (action==='list') return items.filter(i=>i.sample).map(i=>({key:key(i),title:i.title,format:i.sample.format}));
  if (action==='suggest') {
    const brief = args.join(' '), found = directions(items,brief,5);
    const row = ({it,role,match,note,why})=>({key:key(it),title:it.title,role,match,note,...(it.vi?{about:it.vi}:{}),...(why?.length?{why}:{})});
    if (found.length || !brief.trim()) return found.map(row);
    // No match is an answer. The starting points below are the same for every brief and say so.
    const reason = 'No card fits this description yet. These are general starting points. Try adding a material, a movement or the mood you want.';
    return directions(items,'',3).map(r=>({...row(r),match:null,reason}));
  }
  if (action==='show') return lookup(args[0]);
  if (action==='mix' && args.length>=2) {
    const [idea,...refs] = args;
    const rows = refs.map(ref=>{
      const [name,role] = ref.split('='),it = lookup(name);
      return {it,role:role ? storedRole(role) : defaultRole(it)};
    });
    const ingredients = rows.map(({it,role})=>({key:key(it),role}));
    if (!validIngredients(ingredients)) throw Error('Check the card IDs and roles. '+roles.map(r=>dataText(r)).join(', '));
    return {ingredients,...composePrompt(rows,idea)};
  }
  throw Error('list | show <key> | suggest <brief> | mix <brief> <key>[=role] … | learn <path> --good [--keep <note>]');
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await styleCommand(workspace(),process.argv.slice(2)),null,2)); }
  catch (e) { console.error(JSON.stringify({error:e.message})); process.exitCode=1; }
}
