import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
import {APP,workspace} from '../workspace.mjs';
const slug=process.argv[2];
if(!['pop','bloom'].includes(slug)) throw Error('Select pop or bloom');
const dir=path.join(workspace(),'projects/demo',slug)+path.sep;
const [name='study',width='360',frames='0,1,2.9,4.6',fps='60']=process.argv.slice(3);
const w=Number(width),h=w*16/9, rate=Number(fps);
if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('Invalid name');
fs.mkdirSync(dir+'proof',{recursive:true});
const times=frames.includes(':')?null:frames.split(',').map(Number);
const [first,last]=times?[0,times.length]:frames.split(':').map(Number);
const js=(await build({entryPoints:[dir+'source/scene.mjs'],alias:{'@ph/motion':path.join(APP,'shared/motion')},nodePaths:[path.join(APP,'node_modules')],bundle:true,write:false,format:'iife',target:'chrome125'})).outputFiles[0].contents;
let video, done, count=0;
if(!times){
  video=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','image2pipe','-framerate',fps,'-c:v','mjpeg','-i','pipe:0','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-crf','14','-preset','veryfast','-threads','8','-g',String(rate),'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',path.join(dir,'proof',name+'.mp4')],{stdio:['pipe','inherit','inherit']});
  done=once(video,'exit');video.stdin.on('error',e=>console.error(e));
}
const start=Date.now();
const srv=createServer(async(req,res)=>{
  if(req.url==='/favicon.ico'){res.statusCode=204;return res.end()}
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<canvas></canvas><script src="/bundle"></script>')}
  if(req.url==='/bundle'){res.setHeader('Content-Type','text/javascript');return res.end(js)}
  if(req.url==='/frame'&&req.method==='POST'&&req.headers.origin===base){
    let chunks=[]; for await(const c of req)chunks.push(c);
    const bytes=Buffer.concat(chunks);
    if(times)fs.writeFileSync(dir+'proof/'+name+'-'+String(count).padStart(3,'0')+'.jpg',bytes);
    else if(video.stdin.destroyed){res.statusCode=500;return res.end('closed')}
    else if(!video.stdin.write(bytes))await once(video.stdin,'drain');
    count++;
    if(count%60===0||count===last-first)console.log(name,count,'/',last-first,((Date.now()-start)/1000).toFixed(1)+'s');
    return res.end('ok')
  }
  res.statusCode=404;res.end();
});
srv.listen(0,'127.0.0.1');await once(srv,'listening');
const base='http://127.0.0.1:'+srv.address().port;
let browser;
try{
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[]),'--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const page=await browser.newPage();page.on('console',m=>{if(m.type()!=='warning')console.log(m.text().slice(0,1600))});page.on('pageerror',e=>console.log(e.stack));
 await page.goto(base);
 await page.evaluate(async({w,h,first,last,rate,times})=>{
   const render=window.init(w,h);const cv=document.querySelector('canvas');
   let pending;
   for(let i=first;i<last;i++){
     render(times?times[i]:i/rate);
     const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.985));
     if(pending && !(await pending).ok)throw Error('write failed');
     pending=fetch('/frame',{method:'POST',body:blob});
   }
   if(pending&&!(await pending).ok)throw Error('final frame failed');
 },{w,h,first,last,rate,times});
}finally{
 await browser?.close();srv.close();
 if(video){video.stdin.end();if((await done)[0]!==0)throw Error('encoding failed');}
}
if(count!==last-first)throw Error('partial render');
