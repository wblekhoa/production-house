// PH-UI-001. Typed adapters for public data. Never load modules or run upstream prompts.
const names = {
  'directorskill':'DirectorSKILL', 'openai-skills':'OpenAI Skills', 'sequencing':'Everything AI Filmmaking',
  'rea-video':'REA Video', 'spark':'Spark', 'manimgl':'ManimGL',
  'video-shotcraft':'Video Shotcraft', 'motion-skills':'iArt Motion Skills',
  'openmontage':'OpenMontage', 'three-js':'Three.js', 'open-design':'Open Design',
  'taste-skill':'Taste Skill', 'motion-design-skill':'LottieFiles', 'motionmaxxing':'Motionmaxxing',
  'remotion':'Remotion', 'blender-skills':'Blender Skills', 'snapcn':'Snapcn',
  'earshot':'Earshot', 'hyperframes':'HyperFrames'
};
export const feedLabels = new Map(Object.entries(names));

const words = s => s.replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const slug = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const plain = s => s.replace(/[*`]/g,'').replace(/\s+/g,' ').trim();
const fileList = (files,re) => [...files.keys()].filter(path=>re.test(path));
const classify = s => {
  if (/camera|dolly|orbit|parallax|zoom|pan\b/.test(s)) return 'camera';
  if (/transition|wipe|cut\b|dissolve/.test(s)) return 'transition';
  if (/text|title|caption|word|subtitle|glyph|typewriter|typography/.test(s)) return 'text';
  if (/sound|audio|sfx|music/.test(s)) return 'sound';
  if (/shaders?|effects?|particle|postprocessing|blur|glitch/.test(s)) return 'vfx';
  if (/lighting|color|grading/.test(s)) return 'color';
  return 'graphics';
};

async function shotcraft({json, text, files, poster, pool}) {
  const {cards,stats}=await json('gallery/api/library.json');
  // Read only the literal English translation table. Never evaluate its wrapper.
  const body=(await text('gallery/translations.js')).split('  cardsEn: {')[1].split('  },')[0];
  const descriptions=new Map([...body.matchAll(/^    '([a-z0-9-]+)': '(.*)',?\s*$/gm)]
    .map(([,id,line])=>[id,line.replaceAll("\\'","'")]));
  if(cards.length!==stats.cardCount) throw Error('Incomplete Shotcraft catalog');
  return pool(cards,async c=>{
    const key=c.name, file='gallery/source/'+key+'.md', image='gallery/media/poster/'+key+'.jpg';
    return {key,file,name:words(key),summary:descriptions.get(key),group:words(c.category),
      job:classify(c.category+' '+key),poster:files.has(image)?await poster(image):undefined};
  });
}

async function montage({files,text}) {
  const entries=[];
  // The HeyGen and Claude directories mirror this pack.
  const file='.agents/skills/create-video/references/prompt-examples.md';
  const templates=(await text(file)).split('## Ready-to-Use Templates')[1];
  for (const [,name,body] of templates.matchAll(/^### (.+)\n+```\w*\n([\s\S]*?)```/gm)) {
    entries.push({key:slug(name.split(' — ')[0]),file,name,kind:'recipe',job:'recipe',group:'Video Agent',
      summary:'Mẫu brief sản xuất · '+name,prompt:body.trim()});
  }
  for(const file of fileList(files,/^skills\/creative\/prompting\/[a-z]+-prompting\.md$/)) {
    const model=file.split('/').pop().split('-')[0];
    const doc=await text(file);
    for(const [,topic,body] of doc.matchAll(/^##+ (Example[^\n]*|Multi-shot pattern)\n[^#`]*?```\w*\n([\s\S]*?)```/gm)) {
      const name=words(model)+' · '+topic;
      entries.push({key:slug(name).slice(0,56),file,name,kind:'recipe',job:'recipe',group:words(model),
        summary:plain(body).slice(0,165),prompt:body.trim()});
    }
  }
  for(const file of fileList(files,/^\.agents\/skills\/visual-style\/references\/gallery\/[a-z0-9-]+\.visual-style\.md$/)) {
    const doc=await text(file);
    const field=name=>plain(doc.match(new RegExp('^'+name+': [>|]-?\\n((?:  [^\\n]*\\n)+)','m'))?.[1]??'');
    const name=doc.match(/^name: ["']?([^"'\n]+)["']?$/m)?.[1];
    entries.push({key:slug(name).slice(0,56),file,name,kind:'style',job:'graphic',group:'Visual Style Gallery',
      summary:field('style_prompt_short'),prompt:field('style_prompt_full')});
  }
  return entries;
}

async function three({files,json,poster,pool}) {
  const list=(await json('examples/files.json')).webgl;
  const tags=await json('examples/tags.json');
  const ids=list.filter(id=>/^webgl_(postprocessing|materials_physical|effects|lights|water|shadow|shaders|tonemapping)[a-z0-9_]*$/.test(id)
    && files.has('examples/screenshots/'+id+'.jpg'));
  return pool(ids,async id=>{
    const key=id.slice(6).replaceAll('_','-'), name=words(key);
    return {key,name,file:'examples/'+id+'.html',poster:await poster('examples/screenshots/'+id+'.jpg'),
      group:'WebGL',job:classify(key),summary:['Ví dụ WebGL',name,...(tags[id]??[])].join(' · ')};
  });
}

async function taste({json}) {
  const rows=[];
  for(const group of ['moments','openings','moves','effects']) {
    const root='skills/taste-skill/assets/'+group+'/';
    const data=await json(root+'index.json');
    for(const x of data[group]??data) {
      const file=root+(group==='effects'||group==='moments'?x.id+'/meta.json':x.id+'.html');
      rows.push({key:x.id,name:x.name||words(x.id),group:words(group),file,
        summary:x.look||x.line,job:classify(x.id+' '+x.kind)});
    }
  }
  return rows;
}

async function openDesign({files,json,pool,poster}) {
  const list=fileList(files,/^plugins\/_official\/examples\/motion-[a-z0-9-]+\/open-design\.json$/);
  return pool(list,async file=>{
    const item=await json(file),root=file.slice(0,-'open-design.json'.length);
    const img=root+'assets/cover.jpg';
    return {key:root.split('/').at(-2),kind:'recipe',job:'recipe',group:'Motion',
      name:item.title_i18n.en,summary:item.description_i18n.en,file:root+'example.html',
      poster:files.has(img)?await poster(img):undefined};
  });
}

async function blender({text,files}) {
  const body=(await text('site/src/lib/skills-data.ts')).split('export const skillCategories:')[1].split('export const workflows')[0];
  const rows=[];
  for(const [,section,entries] of body.matchAll(/^    id: '([a-z-]+)',([\s\S]*?)(?=^    id: |^\];?)/gm)){
    if(!['style-core','style-extended','technical','moods','worlds','horror-packs'].includes(section)) continue;
    for(const [,key,summary] of entries.matchAll(/name: '([a-z0-9-]+)',\s*desc: '(.+?)',\s*tags:/g)) {
      const file='.claude/skills/'+key+'/SKILL.md';
      if(files.has(file)) rows.push({key,file,summary,name:words(key),group:words(section),
        kind:section==='technical'?'move':'style',job:section==='technical'?classify(key):'material'});
    }
  }
  return rows;
}

async function motionSkills({text}) {
  const file='packages/iart-local/context/references/motion-catalog.md';
  const rows=[];
  let group;
  for(const line of (await text(file)).split('\n')) {
    if(line.startsWith('## ')) group=line.slice(3);
    const match=line.match(/^- \*\*([^*]+)\*\*: (.+)$/);
    if(match) rows.push({key:slug(match[1]),file,group,name:words(match[1]),summary:plain(match[2]),job:classify(group.toLowerCase()+' '+match[1])});
  }
  return rows;
}

async function motionDocs({files,text},source) {
  const lottie=source==='motion-design-skill';
  const pages=fileList(files,lottie?/^skills\/motion-design\/patterns\/[a-z-]+\.md$/:/^references\/(motion|transitions|type|sound-sync|ui-demo)\.md$/);
  const rows=[];
  for(const file of pages){
    const group=words(file.split('/').pop().replace('.md',''));
    for(const [,heading,part] of (await text(file)).matchAll(/^## (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)) {
      const name=heading.replace(/^\d+\. /,'').trim();
      if(/slop|checklist|sources|references|before you/i.test(name)) continue;
      const summary=plain(part.replace(/^#+ /gm,'').replace(/^\|.*$/gm,'')).slice(0,350);
      if(summary.length<35) continue;
      rows.push({key:slug(group+' '+name).slice(0,56),name,group,summary,file,job:classify((group+' '+name).toLowerCase())});
    }
  }
  return rows;
}

async function remotion({files,text,pool}) {
  const pages=fileList(files,/^packages\/skills\/skills\/remotion-(markup|captions)\/[a-z0-9-]+\.md$/);
  return pool(pages,async file=>{
    const key=file.split('/').pop().split('.')[0];
    const doc=await text(file);
    const summary=doc.match(/^description: (.+)$/m)?.[1] ?? plain(doc.split(/\n\s*\n/).find(p=>/^[A-Za-z]/.test(p))??'').slice(0,500);
    return {key,group:'Remotion',file,name:words(key),summary,job:classify(key)};
  });
}

async function audio({files,json,pool}) {
  const pages=fileList(files,/^earshot\/data\/recipes\/[a-z0-9_-]+\.json$/);
  return pool(pages,async file=>{
    const item=await json(file),key=slug(item.name);
    return {key,name:words(item.name),group:'Sound design',job:'sound',file,summary:item.built,
      detail:item.says+' · '+item.layers.map(l=>l.sound).join(' + ')};
  });
}

async function snap({json,files}) {
  const {items}=await json('public/r/registry.json');
  return items.filter(x=>files.has('public/r/'+x.name+'.json') && files.has(x.files[0].path))
    .map(x=>({key:x.name,name:x.title,summary:x.description,group:'UI',job:classify(x.name),file:x.files[0].path}));
}

async function hyperframes({json}) {
  return (await json('docs/public/catalog-index.json')).map(x=>({
    key:x.name,name:x.title,summary:x.description,file:'docs/catalog/'+x.type+'s/'+x.name+'.mdx',
    group:words(x.type),job:classify([x.name,...(x.tags??[])].join(' '))
  }));
}

async function director({files,text}) {
  const rows=[];
  for (const type of ['keyframe','video']) {
    const file='assets/'+type+'-prompt-template.md';
    const doc=await text(file);
    for(const [,topic,prompt] of doc.matchAll(/^## Template(?: \d+)? — (.+)\n(?:(?!^## )[\s\S])*?^```text\n([\s\S]*?)```/gm)){
      rows.push({key:type+'-'+slug(topic),file,name:words(type)+' · '+topic,kind:'recipe',job:'recipe',
        group:'Director prompts',summary:plain(prompt).slice(0,145),prompt:prompt.trim()});
    }
  }
  const index=await text('README.md');
  const paths=fileList(files,/^references\/director_styles\/\d+_[a-z_0-9-]+\.md$/);
  for(const file of paths) {
    const number=file.split('/').pop().split('_')[0];
    const cells=index.split('\n').find(line=>line.startsWith('| '+number+' |'))?.split('|');
    if(!cells) continue;
    const name=cells[2].split(/[\u3400-\u9fff]/)[0].trim();
    rows.push({key:slug(name),name,file,summary:cells[3].trim(),group:'Directing',kind:'style',job:'cinema'});
  }
  return rows;
}

async function imagePrompts({text}) {
  const file='skills/.system/imagegen/references/sample-prompts.md';
  const doc=await text(file);
  return [...doc.matchAll(/^### (.+)\n\s*```\w*\n([\s\S]*?)```/gm)].map(([,name,prompt])=>({
    kind:'recipe',job:'recipe',file,key:slug(name),name:words(name),group:'Image generation',
    summary:plain(prompt).slice(0,145),prompt:prompt.trim()
  }));
}

async function filmmaking({files,text,pool}) {
  const pages=fileList(files,/^skills\/(?:character-consistency|cinematography|continuity-checking|edit-planning|frame-review|lighting-rendering|music-direction|scene-blocking|shot-sequencing|storyboard-generation|visual-style-development)\/SKILL\.md$/);
  return pool(pages,async file=>{
    const doc=await text(file),key=file.split('/')[1];
    const process=doc.split('## Process\n')[1]?.split('\n## ')[0]?.trim();
    const summary=doc.match(/^description: (.+)$/m)?.[1];
    return {file,key,name:words(key),summary,group:'Filmmaking',kind:'recipe',job:'recipe',detail:process?.slice(0,3300)};
  });
}

async function breakdowns({files,text,pool,poster}) {
  const pages=fileList(files,/^docs\/cases\/[a-z0-9_-]+\/report_en\.md$/);
  return pool(pages,async file=>{
    const key=slug(file.split('/')[2]);
    const doc=await text(file);
    const summary=doc.match(/^\*\*In one line\*\*[:：]\s*(.+)$/m)?.[1];
    const detail=doc.split('## What makes it work')[1]?.split('\n## ')[0]?.trim();
    const image=file.replace('report_en.md','storyboard_en.jpg');
    return {key:key+'-breakdown',file,name:words(key)+' · Shot breakdown',summary,detail,group:'Shot breakdown',job:'shots',
      kind:'recipe',poster:files.has(image)?await poster(image):undefined};
  });
}

async function spark({files,text,pool}) {
  const pages=fileList(files,/^examples\/(depth-of-field|dynamic-lighting|interactive-(deform|holes|ripples)|particle-(simulation|animation)|procedural-splats|splat-[a-z-]+)\/index\.html$/);
  return pool(pages,async file=>{
    const key=file.split('/')[1];
    const description=(await text(file)).match(/<title>([^<]+)<\/title>/i)?.[1];
    return {key,file,name:words(key),summary:'Gaussian splatting · '+(description||words(key)),group:'3D Gaussian splatting',job:'vfx'};
  });
}

async function manim({text}) {
  const file='example_scenes.py';
  const doc=await text(file);
  const rows=[];
  for(const [,scene,body] of doc.matchAll(/^class (\w+)\((?:ThreeD)?Scene\):\n([\s\S]*?)(?=^class |(?![\s\S]))/gm)){
    const actions=[...new Set([...body.matchAll(/\b([A-Z][a-zA-Z0-9]+)\(/g)].map(m=>m[1]))];
    if(!actions.length || /InteractiveDevelopment|ControlsExample/.test(scene)) continue;
    const name=scene.replace(/([a-z])([A-Z])/g,'$1 $2');
    rows.push({key:slug(name),name,file,group:'ManimGL',job:'graphics',summary:scene+' · '+actions.join(', ')});
  }
  return rows;
}

const readers=new Map([
  ['directorskill',director],['openai-skills',imagePrompts],['sequencing',filmmaking],
  ['rea-video',breakdowns],['spark',spark],['manimgl',manim],
  ['video-shotcraft',shotcraft],['openmontage',montage],['motion-skills',motionSkills],
  ['three-js',three],['taste-skill',taste],['open-design',openDesign],['blender-skills',blender],
  ['motionmaxxing',motionDocs],['motion-design-skill',motionDocs],['remotion',remotion],
  ['earshot',audio],['snapcn',snap],['hyperframes',hyperframes]
]);

export async function readFeed(source,ctx) {
  const rows=await readers.get(source)(ctx,source);
  if (!rows.length || rows.length>750) throw Error('Invalid feed length');
  return rows.map(row=>({kind:'move',...row}));
}
