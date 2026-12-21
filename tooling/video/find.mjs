import {workspace,toolRoot} from '../../workspace.mjs';
import {catalog} from '../../tools/catalog.mjs';
import path from 'node:path';
const root=workspace();
import fs from 'node:fs';
import {searchKnowledge,styleItems} from '../production-house/projector/knowledge-library.mjs';
import {readLearned} from './learn-style.mjs';
const args=process.argv.slice(2);
const flags={}, words=[];
while(args.length){
  const arg=args.shift();
  if(arg==='--json') continue;
  if(arg.startsWith('--')) flags[arg.slice(2)]=args.shift();
  else words.push(arg);
}
const read=name=>JSON.parse(fs.readFileSync(path.join(toolRoot(root),'shared/video/'+name+'.json')));
const data=catalog(root,readLearned(root));
data.items.push(...styleItems(read('art-styles'),read('style-registry')));
const hits=searchKnowledge(data,words.join(' '),flags.need?.split(','),'',flags.tag?.split(','));
console.log(JSON.stringify(hits.filter(i=>(!flags.kind||flags.kind.split(',').includes(i.kind))&&(!flags.job||flags.job===i.job)).slice(0,Number(flags.limit||10)),null,2));
