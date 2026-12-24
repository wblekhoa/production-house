import {mergeStyles} from './style-sources.mjs';
import path from 'node:path';
import fs from 'node:fs';
import {APP,json,trusted} from '../workspace.mjs';
import {itemJob} from '../tooling/production-house/projector/library-jobs.mjs';
import {validateKnowledge} from '../tooling/production-house/projector/knowledge-library.mjs';
import {resolveContained} from '../tooling/production-house/lib/paths.mjs';

/** Adds our own line in both languages and the subject, mood and job ids to the styles that shared/video/style-index.json knows. */
function describe(data) {
  const {styles}=json(path.join(APP,'shared/video/style-index.json'));
  for(const it of data.items) {
    const row=Object.hasOwn(styles,it.kind+':'+it.id) && styles[it.kind+':'+it.id];
    if(row) {it.vi=row.vi;if(row.en) it.en=row.en;it.fit={topics:row.topics,moods:row.moods,uses:row.uses};if(row.broad) it.broad=true;}
  }
  return data;
}

// A single recipe per template. Per-user references and learned movies stay in the data directory.
// With no overlays requested this is the bundled directory used for inventory checks.
// Workspace consumers pass their learned rows (possibly empty) and include synced sources.
export function catalog(root,learned=null) {
  const read = rel=>json(resolveContained(root,rel));
  // The client attaches art and look cards separately. Reserve their names before importing.
  const includeFeeds=data=>{
    const existing=[];
    for(const name of ['art-styles','style-registry']) {
      const file='shared/video/'+name+'.json';
      try {
        const store=trusted(root)?read(file):json(path.join(APP,file));
        for(const row of store.styles) if(typeof row.title==='string') {
          existing.push({id:row.id??row.ref,title:row.title,english:row.english});
        }
      } catch { /* Optional libraries can be absent in a connected studio. */ }
    }
    return describe(mergeStyles(data,undefined,existing));
  };
  if(trusted(root)) {
    const data=read('shared/video/knowledge.json');
    if(!learned) return data;
    data.items.push(...learned);
    return includeFeeds(data);
  }
  const data=json(path.join(APP,'shared/video/knowledge.json'));
  const pending=read('shared/video/references/references.json').pending ?? [];
  const seen=new Set();
  const add = item=>{
    const key=item.kind+':'+item.id;
    if(seen.has(key)) return;
    seen.add(key);
    if (!item.job) item.job=itemJob(item);
    data.items.push(item);
  };
  // Public directory entries contain identifiers and links only. These are local exercise prompts.
  const exercises={
    camera:'Giữ một điểm nhìn cố định trên chủ thể. Thử chuyển động máy và so với bản máy đứng yên.',
    text:'Dùng cùng một dòng ngắn. Kiểm tra chữ ở nhịp vào, khoảng giữ và nhịp ra.',
    pacing:'Đánh dấu điểm nhấn âm thanh. So hai bản cắt lệch nhau ba khung hình.',
    shots:'Chọn cỡ cảnh làm rõ hành động. Kiểm tra hướng nhìn ở hai cú máy liên tiếp.',
    sound:'Nghe thử riêng hiệu ứng rồi ghép lại với lời. Giữ rõ từng phụ âm.',
    color:'Giữ cùng một nguồn sáng và đối chiếu độ tách chủ thể khỏi nền.',
    transition:'Chọn điểm nối giữa hai cảnh. Kiểm tra vị trí, hướng và vận tốc tại điểm cắt.',
    delivery:'Xuất đoạn ngắn rồi so lại độ nét và nhịp hình với bản nguồn.',
    template:'Tách bố cục, thứ tự xuất hiện và vai trò từng lớp. Thay bằng nội dung của dự án.',
    recipe:'Chia thành các nhịp có mở đầu, thay đổi và kết quả. Thử với một đối tượng mới.',
    graphics:'Dùng một chủ thể đơn giản. Giữ đường nét rõ ở khung đầu, giữa và cuối.',
    vfx:'Cố định ánh sáng và chuyển động gốc. So bản có hiệu ứng với bản gốc ở cùng thời điểm.'
  };
  const initial=data.items; data.items=[];
  for(const it of initial) {
    if (it.sourceOnly) {
      it.summary??=exercises[it.job]??'Thử một thay đổi trong ba giây và đối chiếu với bản gốc.';
      it.extra='Chỉ mục nguồn · Mở liên kết để đọc bản gốc';
      it.card=it.title+' · '+it.summary+' '+it.open[0];
    }
    if(it.demoSlug) {
      const base='projects/demo/'+it.demoSlug+'/';
      if(!fs.existsSync(path.join(root,base,'video.json'))) continue;
      const sample=read(base+'source/style-recipe.json');
      const {title,candidate}=read(base+'video.json');
      it.sample=sample;
      it.title=title;
      it.open=[base+candidate,...['style-recipe.json','scene.mjs','score.py'].map(f=>base+'source/'+f)];
      it.card=[sample.keep,sample.vary,sample.test,sample.prompt].join('\n');
    }
    add(it);
  }
  for(const r of json(path.join(APP,'shared/video/resources.json'))) {
    add({...r,kind:'resource',needs:[],tags:[],open:[r.url],card:r.summary});
  }
  for(const p of pending) add({kind:'link',id:p.id,title:p.title,summary:p.description||p.why,needs:p.category?[p.category]:[],tags:[],open:[p.sourceUrl].filter(v=>v.length<=400),extra:'Chỉ có link'});
  if(!learned) return validateKnowledge(data);
  for (const entry of learned) {
    const base=data.items.find(i=>i.demoSlug && i.sample.sha256===entry.sample.sha256);
    if (!base) { add(entry); continue; }
    // Preserve the stable sample ID, the rating link and the original mix.
    base.learnedAlias=entry.id;
    base.sample.keep=entry.sample.keep;
    base.sample.keywords=[entry.id,...new Set([...base.sample.keywords,...entry.sample.keywords])].slice(0,40);
    base.card=[base.sample.keep,base.sample.vary,base.sample.test,base.sample.prompt].join('\n');
  }
  return validateKnowledge(includeFeeds(data));
}
