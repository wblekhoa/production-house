// PH-UI-001 · Desktop regression checks run only on a disposable copy of the demos.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {workspace} from '../workspace.mjs';
import {studioOptions} from '../studio.mjs';
import {createProductionHouseServer} from '../tooling/production-house/server/server.mjs';

const require=createRequire(import.meta.url);
try { require.resolve('playwright'); }
catch { throw Error('npm run test:ui requires optional Playwright and desktop Chrome. See README.md.'); }
const {chromium}=require('playwright');
const widths=[1440,1100];

async function layout(page,name,selector) {
  await page.locator(selector).first().waitFor();
  for(const width of widths) {
    await page.setViewportSize({width,height:900});
    const failures=await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const issues=[];
      if(document.documentElement.scrollWidth>innerWidth) issues.push('horizontal page scroll');
      for(const el of document.querySelectorAll('button, .button, .ph-card, dialog, #page-title, .rail-nav-text')) {
        if(el.clientWidth && el.scrollWidth>el.clientWidth+2) issues.push(el.id||el.className||el.localName);
      }
      return issues;
    });
    assert.deepEqual(failures,[],name+' at '+width+'px: '+failures.join(', '));
  }
  console.log('PASS',name,widths.join('/'));
}

async function badge(page) {
  const head=page.locator('.overview-status header');
  const check=async()=>{
    const metrics=await head.evaluate(header=>{
      const title=header.querySelector('h2').parentElement;
      const t=title.getBoundingClientRect(),b=header.querySelector('.ph-status').getBoundingClientRect();
      return {
        gap:b.left-t.right, right:header.getBoundingClientRect().right-b.right,
        offset:Math.abs(t.top+t.height/2-b.top-b.height/2),
        clipped:Math.max(title.scrollWidth-title.clientWidth,header.scrollWidth-header.clientWidth)
      };
    });
    assert.ok(metrics.gap>=11 && Math.abs(metrics.right-20)<1 && metrics.offset<1 && metrics.clipped<2,
      'Status spacing: '+JSON.stringify(metrics));
  };
  await check();
  // Stress the rendered DOM only. No project or status write.
  await head.locator('h2').evaluate(el=>{el.textContent='Một tiêu đề dài để thử cách xuống dòng khi có nhiều thông tin về phiên bản video';});
  await head.locator('.ph-status').evaluate(el=>{el.textContent='Chờ xác nhận đã đăng';});
  await check();
}

// PH-UI-001. Exercise the real grid even when the offline library has no square clips.
async function libraryLayout(page) {
  const logo=page.locator('.brand img.brand-mark');
  assert.ok(await logo.isVisible());
  assert.equal(await logo.getAttribute('alt'),'');
  await logo.evaluate(img=>img.decode());
  assert.equal(await logo.getAttribute('src'),await page.locator('link[rel="icon"]').getAttribute('href'));
  const grid=page.locator('.knowledge-list:has([data-kind="editstyle"])').first();
  const first=grid.locator('.knowledge-media').first();
  await first.evaluate(el=>el.classList.add('knowledge-square'));
  for(const width of [1520,1100]) {
    await page.setViewportSize({width,height:800});
    const geometry=await grid.evaluate(async list=>{
      await document.fonts.ready;
      list.scrollIntoView({block:'start',behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const box=el=>el.getBoundingClientRect();
      const bar=box(document.querySelector('.knowledge-bar'));
      const heading=box(list.closest('.knowledge-group').querySelector('h3'));
      const row=[...list.children].slice(0,2).map(card=>{
        const media=box(card.querySelector('.knowledge-media'));
        return [media.height,box(card.querySelector('.knowledge-title')).top,box(card.querySelector('.knowledge-row')).top];
      });
      const proposals=[...document.querySelectorAll('.mix-choice')].map(card=>{
        const media=box(card.querySelector('.knowledge-media'));
        const {width,height,top}=box(card);
        return {ratio:media.width/media.height,width,height,top,button:box(card.querySelector('.button')).top};
      });
      return {row,gap:heading.top-bar.bottom,pinned:bar.top,proposals};
    });
    assert.ok(Math.abs(geometry.pinned)<1 && Math.abs(geometry.gap)<1,JSON.stringify(geometry));
    const {proposals}=geometry;
    assert.equal(proposals.length,3);
    assert.ok(proposals.every(p=>Math.abs(p.ratio-16/9)<.01));
    for(const key of ['top','width','height','button']) {
      assert.ok(proposals.every(p=>Math.abs(p[key]-proposals[0][key])<1),width+'px '+JSON.stringify(proposals));
    }
    assert.ok(geometry.row[0].every((n,i)=>Math.abs(n-geometry.row[1][i])<1),'Preview, title and footer must align');
  }
  await first.evaluate(el=>el.classList.remove('knowledge-square'));
  await page.locator('.mix-choice .knowledge-title').filter({hasText:'BLOOM.'}).first().click();
  const dialog=page.locator('dialog.knowledge-detail');
  await layout(page,'sample detail','.sample-overview');
  assert.equal(await dialog.locator('.sample-section dl').first().locator('dt').count(),5);
  assert.ok(await dialog.getByRole('button',{name:'Phối lại 5 thẻ'}).isEnabled());
  assert.ok(await dialog.locator('details:not([open])').count());
  await dialog.locator('summary').first().click();
  assert.ok(await dialog.locator('code').first().isVisible());
  await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
  assert.ok(await dialog.evaluate(el=>Math.abs(el.getBoundingClientRect().top-el.querySelector('.dialog-head').getBoundingClientRect().top)<2));
  await page.keyboard.press('Escape');
  console.log('PASS brand, mixed grid, sticky filters and sample hierarchy');
  const search=page.locator('input[type=search]:visible').first(),choices=page.locator('.mix-choice');
  await search.fill('quán cà phê ấm cúng');
  await page.locator('.mix-choice').getByText('Hợp vì').first().waitFor();
  assert.equal(await choices.getByText('Hợp vì').count(),3);
  await page.getByRole('button',{name:'Xem thêm gợi ý'}).click();
  assert.ok(await choices.count()>3);
  assert.ok(await choices.nth(3).locator('.knowledge-title').evaluate(el=>el===document.activeElement));
  await search.fill('zxqv blorp');
  const route=page.locator('.empty .ds-chip-group button').first();
  await route.waitFor();
  assert.equal(await choices.count(),0);
  await route.click();
  await choices.first().waitFor();
  assert.equal(await choices.count(),3);
  await search.fill('');
  assert.equal(await page.getByText('Gợi ý cho ý tưởng của bạn').count(),0);
  console.log('PASS idea reasons, more suggestions and no-match routes');
}

async function exercise(page,base) {
  const visit=async hash=>{
    // A fresh document prevents the previous library scope satisfying the next check.
    await page.goto('about:blank');
    await page.goto(base+hash);
  };
  await visit('');
  await layout(page,'catalog','.catalog-tile');
  const tile=await page.locator('.catalog-tile').filter({hasText:'BLOOM.'}).first().getAttribute('href');
  assert.ok(tile.startsWith('#production='));
  for(const view of ['overview','work','feedback','workflow']) {
    await visit(tile+'&view='+view);
    await layout(page,view,'#'+view+'-view .ph-card');
    if(view==='overview') {
      await page.locator('#overview-suggest .overview-suggest-need').first().waitFor();
      for(const [name,expected] of [['suggest','1px'],['status','1px'],['video','0px']]) {
        const body=page.locator('.overview-'+name+' > .ds-card__body');
        assert.equal(await body.evaluate(el=>getComputedStyle(el).borderTopWidth),expected,name+' divider');
      }
      await badge(page);
    }
    if(view==='work') {
      await page.locator('#schedule-open').focus();
      await page.keyboard.press('Tab');
      const tip=page.locator('.ph-float-tip');
      await tip.waitFor();
      assert.equal(await tip.textContent(),'Quản lý kênh');
      await page.keyboard.press('Escape');
      await tip.waitFor({state:'hidden'});
    }
  }
  for(const [view,ready] of [
    ['schedule','#schedule-week'],['analytics','.analytics-summary'],
    ['sound','#sound-library-view .library-head'],['showcase','#showcase-library-view .library-head']
  ]) {
    await visit('#library='+view);
    await layout(page,view,ready);
  }
  for(const scope of ['references','craft','lessons','styles']) {
    await visit('#library=knowledge&scope='+scope);
    await layout(page,scope,'#knowledge-library-view .library-head');
    if(scope==='lessons') {
      const lessons=page.locator('.knowledge-list article[data-kind="resource"]');
      const sources=await lessons.evaluateAll(nodes=>Promise.all(nodes.map(async card=>{
        const img=card.querySelector('img');
        img.loading='eager';
        await img.decode();
        return img.src;
      })));
      assert.equal(sources.length,21);
      assert.equal(new Set(sources).size,sources.length);
      console.log('PASS offline lesson covers',sources.length);
    }
  }
  const more=page.locator('.knowledge-group').getByRole('button',{name:/^Xem thêm/});
  while(await more.count()) await more.first().click();
  const cards=page.locator('.knowledge-list .knowledge-card[data-kind="editstyle"]');
  const urls=await cards.evaluateAll(nodes=>Promise.all(nodes.map(async card=>{
    const img=card.querySelector('img');
    img.loading='eager';
    await img.decode();
    if(img.naturalWidth!==800 || getComputedStyle(img).objectFit!=='contain') throw Error('Missing or cropped preview');
    return img.src;
  })));
  assert.ok(urls.length>=56 && new Set(urls).size===urls.length);
  console.log('PASS distinct editing previews',urls.length);
  // PH-UI-001. Graphics scale with the fictional interview still on both surfaces.
  const interview=page.locator('.knowledge-list article[data-kind="look"]').filter({hasText:'Live Testimonial'});
  const checkInterview=async container=>{
    const overlay=container.locator('.interview-graphics');
    await overlay.waitFor();
    const fits=await overlay.evaluate(layer=>{
      const frame=layer.getBoundingClientRect();
      const name=layer.querySelector('.interview-name').getBoundingClientRect();
      const caption=layer.querySelector('.interview-subtitle').getBoundingClientRect();
      return Math.abs(frame.width/frame.height-16/9)<.02 && name.top>frame.top && name.left>frame.left
        && name.right<frame.left+frame.width*.42 && name.bottom<caption.top
        && caption.left>frame.left && caption.right<frame.right && caption.bottom<frame.bottom;
    });
    assert.ok(fits,'Interview name and subtitle must fit the frame without covering the face');
  };
  await interview.scrollIntoViewIfNeeded();
  await checkInterview(interview);
  await interview.locator('.knowledge-media').click();
  await checkInterview(page.locator('.knowledge-detail'));
  await page.setViewportSize({width:1100,height:600});
  await checkInterview(page.locator('.knowledge-detail'));
  await page.keyboard.press('Escape');
  assert.equal(await cards.locator('.interview-graphics').count(),0);
  console.log('PASS interview overlay');
  await libraryLayout(page);
  // PH-UI-001. Test a real portrait source so the video's intrinsic height affects layout.
  await page.locator('.knowledge-list button:has(img[src*="style-sample"])').first().click();
  const video=page.locator('.reference-lightbox-video');
  await page.waitForFunction(()=>document.querySelector('.reference-lightbox-video')?.videoHeight>0);
  for(const [width,height] of [[1100,640],[1440,900]]) {
    await page.setViewportSize({width,height});
    const fits=await video.evaluate(v=>{
      const stage=v.parentElement.getBoundingClientRect(),box=v.getBoundingClientRect();
      const css=getComputedStyle(v);
      return v.videoHeight>v.videoWidth && v.controls && css.objectFit==='contain' && css.objectPosition==='50% 50%'
        && box.height>0 && box.width>0 && box.bottom<=innerHeight && box.top>=0
        && ['left','top','right','bottom'].every(edge=>Math.abs(stage[edge]-box[edge])<1);
    });
    assert.ok(fits,'Portrait video and controls must fit at '+width+'x'+height);
  }
  await page.keyboard.press('Escape');
  await video.waitFor({state:'detached'});
  console.log('PASS full portrait lightbox');
  await page.getByRole('button',{name:'Dùng làm mẫu'}).first().click();
  await layout(page,'mixer','.mix-editor');
  assert.match(await page.getByLabel('Prompt phối hợp').inputValue(),/POP\./);
  await visit('');
  await page.locator('#channels-open').click();
  await layout(page,'channels','#channel-dialog form');
  const form=page.locator('#channel-dialog form');
  for(const mode of ['youtube','buffer','manual']) {
    await form.locator('[name=provider]').selectOption(mode);
    const state=await form.locator('[name=externalId]').evaluate(el=>[el.disabled,el.required]);
    assert.deepEqual(state,[mode==='manual',mode!=='manual']);
  }
  await page.keyboard.press('Escape');
  await form.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'channels-open');
}

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ph-ui-'));
process.env.PH_DATA_DIR=path.join(temp,'demo');
delete process.env.WAVE_ROOT;
let server,browser;
try {
  const root=workspace();
  // Select a known need on the temporary sample so the real async suggestion group renders.
  const manifest=path.join(root,'projects','demo','bloom','video.json');
  const sample=JSON.parse(fs.readFileSync(manifest,'utf8'));
  fs.writeFileSync(manifest,JSON.stringify({...sample,contentType:'explainer-infographic'}));
  fs.writeFileSync(path.join(root,'shared/video/style-registry.json'),JSON.stringify({
    schemaVersion:1,styles:[{ref:'media-forge.live-testimonial@1.0.0',title:'Live Testimonial',family:'live-testimonial',status:'candidate'}]
  }));
  server=createProductionHouseServer({workspaceRoot:root,...await studioOptions(root),autoSync:false});
  const {port}=await server.listen();
  const site='http://127.0.0.1:'+port;
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{
    if(response.status()>=400) errors.push(response.status()+' '+new URL(response.url()).pathname);
  });
  await page.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    const read=['HEAD','GET'].includes(request.method()) ||
      (request.method()==='POST' && url.pathname==='/__production-house/channels' && request.postDataJSON()?.action==='list');
    if(url.origin===site && read) return route.continue();
    errors.push('Blocked '+request.method()+' '+url.pathname);
    return route.abort();
  });
  await exercise(page,site+'/production-house');
  assert.deepEqual(errors,[]);
  console.log('PASS desktop UI and interactions');
} finally {
  await browser?.close();
  await server?.close();
  fs.rmSync(temp,{recursive:true,force:true});
}
