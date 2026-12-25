// Scan Git's index, including staged content which differs from the working copy.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {APP} from '../workspace.mjs';

const git=(...args)=>execFileSync('git',args,{cwd:APP,maxBuffer:24*1024*1024});
const approved=new Map([
  ['docs/images/explore.png','6392eeab84dec576b1f4504c2dcb5ecf212d260668c6c1700b89fe420103789a'],
  ['docs/images/films.webp','ae0f8de7e43c0c903252cd83b07e7454aa0566550d24ae42c88a9ea922e7011b'],
  ['docs/images/films-still.webp','df6438cf8fd082eb94820dc9b36bf9250b510894383f5aa0e9be5f65f41e34e6'],
  ['tooling/production-house/projector/live-testimonial.webp','28d16f7bea2a525678d3b9e680a4fd815509f91bb4a59f2b993507f204cbc954'],
  ['examples/projects/demo/pop/output/POP.mp4','4474215e9b4aef6273f104309caa0a4a7c3c8c7567fa5c768d77d4bdf9c64ff6'],
  ['examples/projects/demo/bloom/output/BLOOM.mp4','f357803b2171e0aa8e33caa37a806cd37cde806ad63a7c9c5c839db135a99f7d'],
  ['shared/video/film-styles/posters/brick-toy.jpg','6137a28d692f9e2ffb172c5af09cd4caf600c177e5063ba35af0cb36c8e38112'],
  ['shared/video/film-styles/posters/swiss-motion.jpg','a688f8c9e194e64c0f52b8a34b6605f28e42560f26f3577cabe1fb59bc211a94'],
  ['shared/video/film-styles/posters/pop.jpg','3b235532c2f04bce8f231b0e1056e6cede2e376a036edbb72e227d84d8d0d17c'],
  ['shared/video/film-styles/posters/soft-clay.jpg','49976d1c19aec6ee5b1c2fc080208f8fe6a00aebeefaec759f2314cf2a41f2e0'],
  ['shared/video/film-styles/posters/bloom.jpg','2f4ad52252f527d9618887550125813379e511c9b14e7b8c4073bc0db153d126']
]);
const list=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean);
const failures=[];
for(const record of list) {
  const [header,filename]=record.split('\t');
  const [mode,hash,stage]=header.split(' ');
  const fail=rule=>failures.push({filename,rule});
  if(!/^100(644|755)$/.test(mode)||stage!=='0'||/[\x00-\x1f\\]/.test(filename)||record.split('\t').length!==2) { fail('nonstandard entry');continue; }
  if(!/^(?:docs|shared|test|tooling|tools|vendor|universal-assets|examples\/projects\/demo\/(?:pop|bloom))\/|^(?:\.gitignore|(?:Production House|TakeGrain)\.(?:cmd|command)|README(?:\.vi)?\.md|LICENSE|package\.json|(?:smoke\.test|ph|workspace|studio)\.mjs)$/.test(filename)) fail('unexpected path');
  if(/(^|\/)(?:\.env[^/]*|\.config|node_modules|private|\.local|_archive|qa|footage|credentials|sessions|secrets|cookies|tokens)(\/|\.json$|$)/i.test(filename)) fail('local data');
  if(Number(git('cat-file','-s',hash))>12*1024*1024){fail('size');continue;}
  const bytes=git('cat-file','blob',hash);
  if(approved.has(filename)) {
    if(createHash('sha256').update(bytes).digest('hex')!==approved.get(filename)) fail('changed preview');
    approved.delete(filename);
    continue;
  }
  if(!/(?:\.(?:md|json|mjs|cjs|js|ts|txt|svg|css|html|py|cmd|command|gitignore)|(?:^|\/)LICENSE)$/.test(filename)||bytes.includes(0)) {fail('unapproved format');continue;}
  const text=bytes.toString('utf8');
  if(!Buffer.from(text).equals(bytes)) fail('invalid UTF-8');
  if(/(?:\/Users\/|\/home\/|[a-z]:\\Users\\)[\w.-]+[\\/]|\/Volumes\/|https?:\/\/[^/\s]+:[^/\s]+@/i.test(text)) fail('machine path or credentials');
  if(/-----BEGIN (?:\w+ )?PRIVATE KEY-----|(?:github_pat_|gh[pousr]_|\bsk-(?:proj-)?|AKIA|xox[baprs]-|AIza)[A-Za-z0-9_-]{16,}|Bearer\s+[a-z\d._-]{20,}|["'](?:refresh_token|client_secret|access_token|api_key)["']\s*:\s*["'][^"']{8,}/i.test(text)) fail('credential');
  if(/[\w.+-]+@(?:gmail|outlook|icloud|yahoo)\.[a-z]+|(?:youtube|linkedin)\.com\/(?:channel\/UC|in\/)[\w-]{5,}/i.test(text)) fail('personal account');
}
for(const filename of approved.keys()) failures.push({filename,rule:'missing preview'});
console.log(JSON.stringify({indexFiles:list.length,failures},null,2));
if(failures.length) process.exitCode=1;
