// PH-UI-001 · Desktop regression checks run only on a disposable copy of the demos.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {workspace} from '../workspace.mjs';
import {studioOptions} from '../studio.mjs';
import {createProductionHouseServer} from '../tooling/production-house/server/server.mjs';
import {namesFile} from '../tooling/production-house/projector/library-groups.mjs';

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
  assert.equal(await page.title(),'TakeGrain');
  assert.match(await page.locator('.brand').innerText(),/^TakeGrain/);
  await logo.evaluate(img=>img.decode());
  assert.equal(await logo.getAttribute('src'),await page.locator('link[rel="icon"]').getAttribute('href'));
  const grid=page.locator('.knowledge-group .knowledge-list:has(.knowledge-card:nth-child(2) .knowledge-media)').first();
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
  assert.ok(await dialog.getByRole('button',{name:'Mix 5 cards again'}).isEnabled());
  assert.equal(await dialog.getByRole('button',{name:/^Copy/}).count(),1);
  assert.doesNotMatch(await dialog.innerText(),/shared\/video|projects\/demo/);
  await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
  assert.ok(await dialog.evaluate(el=>Math.abs(el.getBoundingClientRect().top-el.querySelector('.dialog-head').getBoundingClientRect().top)<2));
  // PH-UI-001: the frame parts from a blurred page, closes with an icon, and keeps the scroll bar inside its corners.
  const frame=await dialog.evaluate(el=>{
    const close=el.querySelector('.ph-close'),box=close.getBoundingClientRect(),line=document.createElement('i');
    line.style.color='var(--border-color-neutral-deep)';el.append(line);const deep=getComputedStyle(line).color;line.remove();
    return {text:close.textContent,name:close.getAttribute('aria-label'),size:Math.min(box.width,box.height),
      blur:getComputedStyle(el,'::backdrop').backdropFilter,edge:getComputedStyle(el).borderTopColor===deep,
      track:parseFloat(getComputedStyle(el,'::-webkit-scrollbar-track').marginTop),radius:parseFloat(getComputedStyle(el).borderTopLeftRadius)};
  });
  assert.ok(!frame.text&&frame.name==='Close'&&frame.size>=32&&frame.blur.startsWith('blur(')&&frame.edge&&frame.track>=frame.radius,JSON.stringify(frame));
  await dialog.locator('.ph-close').click();
  assert.equal(await dialog.isVisible(),false);
  // A resting chip on the grey page has the same line as a card.
  const edges=await page.evaluate(()=>['.ds-chip:not([aria-pressed="true"])','.knowledge-card'].map(s=>getComputedStyle(document.querySelector(s)).borderTopColor));
  assert.equal(edges[0],edges[1]);
  console.log('PASS brand, mixed grid, sticky filters, sample hierarchy and dialog frame');
  const search=page.locator('input[type=search]:visible').first(),choices=page.locator('.mix-choice');
  await search.fill('quán cà phê ấm cúng');
  await page.locator('.mix-choice').getByText('Fits because').first().waitFor();
  assert.equal(await choices.getByText('Fits because').count(),3);
  await page.getByRole('button',{name:'Show more suggestions'}).click();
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
  assert.equal(await page.getByText('Suggestions for your idea').count(),0);
  console.log('PASS idea reasons, more suggestions and no-match routes');
}

// PH-UI-001. English first. The switch reloads the same page in Vietnamese, search still reads both, and back.
async function language(page) {
  const say=lang=>page.locator('button[data-lang="'+lang+'"]'),title=page.locator('#page-title');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.equal(await title.innerText(),'What’s inside');
  // Titles of stored items may be Vietnamese. The page's own words may not.
  const words=await page.locator('.rail, .topbar, .inventory-link, .inventory-row p').allInnerTexts();
  assert.doesNotMatch(words.join(' ').replace(/\bVI\b/g,''),/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i);
  await say('vi').click();
  await page.waitForFunction(()=>document.documentElement.lang==='vi');
  await page.locator('.inventory-row').first().waitFor();
  assert.equal(await title.innerText(),'Kho có gì');
  assert.equal(await say('vi').getAttribute('aria-pressed'),'true');
  await page.setViewportSize({width:375,height:800});
  assert.ok(await say('en').isVisible());
  await say('en').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await page.locator('.inventory-row').first().waitFor();
  assert.equal(await title.innerText(),'What’s inside');
  await page.setViewportSize({width:1440,height:900});
  console.log('PASS English first, Vietnamese one click away');
}

// PH-UI-001. The first page asks one question; pictures and the inventory lead on without any typing.
async function explore(page,base) {
  const routes=page.locator('.explore-route');
  await layout(page,'explore','.explore-route img');
  assert.equal(await page.locator('#page-title').innerText(),'Explore');
  assert.ok(await routes.count()>=9);
  const pictures=await routes.locator('img').evaluateAll(imgs=>imgs.map(i=>i.src));
  assert.equal(new Set(pictures).size,pictures.length);
  // A picture that cannot load keeps its frame, so the label stays in line.
  const labelTops=()=>page.locator('.explore-group').first().locator('.explore-label').evaluateAll(l=>l.map(x=>Math.round(x.getBoundingClientRect().top+scrollY)));
  const before=await labelTops();
  await routes.nth(2).locator('img').evaluate(i=>new Promise(done=>{const step=()=>{if(!i.isConnected)return done();i.dispatchEvent(new Event('error'));setTimeout(step);};step();}));
  assert.deepEqual(await labelTops(),before);
  // The demo has no showcase or sound yet, so the menu leaves them out. References stays: it adds the first link.
  assert.ok(await page.locator('#library-group-references').isVisible());
  assert.deepEqual(await page.locator('#library-group-showcase, #library-group-sound').evaluateAll(b=>b.map(x=>x.checkVisibility())),[false,false]);
  await page.getByLabel('What video do you want to make?').fill('quán cà phê ấm cúng');
  await page.keyboard.press('Enter');
  await page.getByText('Suggestions for your idea').waitFor();
  assert.equal(await page.locator('#page-title').innerText(),'Styles');
  await page.goBack();
  const label=await routes.first().innerText(),picked=new URLSearchParams((await routes.first().getAttribute('href')).slice(1)).get('pick');
  await routes.first().click();
  await page.locator('.mix-choice').first().waitFor();
  assert.ok((await page.locator('.mix-choice').first().innerText()).includes(label));
  // the picture that was chosen leads the suggestions
  assert.equal(await page.locator('.mix-choice').first().getAttribute('data-item'),picked);
  await page.locator('#stock-open').click();
  await page.locator('.inventory-row').first().waitFor();
  await layout(page,'inventory','.inventory-row');
  assert.match(await page.locator('.inventory-empty').innerText(),/Showcase/);
  const shelves=await page.locator('.inventory-row strong').evaluateAll(s=>s.map(x=>x.firstChild.textContent+', '+x.lastChild.textContent+(x.lastChild.textContent==='1'?' item':' items')));
  // a group opens its library with that chip pressed and the same number
  const group=page.locator('.inventory-group a').first(),named=await group.innerText();
  await group.click();
  await page.locator('.knowledge-kinds .ds-chip[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('.knowledge-kinds .ds-chip[aria-pressed="true"]').innerText(),named);
  await page.goBack();
  await page.locator('.inventory-row').first().waitFor();
  const search=page.getByPlaceholder('Search all libraries…');
  await search.fill('neon');
  await page.locator('.knowledge-list .knowledge-card').first().waitFor();
  assert.equal(await page.locator('.inventory-row').count(),0);
  // the search uses the same library names and totals as the inventory
  assert.deepEqual((await page.locator('.knowledge-kinds .ds-chip').evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')))).slice(1),shelves);
  assert.equal(await page.locator('.search-shelves').count(),0);
  await search.fill('');
  await page.locator('.inventory-row').first().waitFor();
  assert.ok(await page.locator('.inventory-row .knowledge-media img').count()>=4);
  console.log('PASS explore and inventory');
  await language(page);
  // links and file names stay in the copied text
  for(const scope of ['styles','craft']) {
    await page.goto('about:blank');
    await page.goto(base+'#library=knowledge&scope='+scope);
    const titles=page.locator('.knowledge-results .knowledge-title');
    await titles.first().waitFor();
    for(let i=0;i<Math.min(await titles.count(),25);i++) {
      await titles.nth(i).click();
      // an original prompt is shown word for word
      const words=await page.locator('.knowledge-detail').evaluate(d=>[...d.querySelectorAll('details')].filter(x=>x.querySelector('summary')?.textContent.startsWith('Prompt')).reduce((t,x)=>t.replace(x.innerText,''),d.innerText));
      assert.ok(!namesFile(words),words.slice(0,600));
      await page.keyboard.press('Escape');
    }
  }
  // a video list that arrives late leaves an open detail alone
  await page.route('**/catalog*',async r=>{await new Promise(done=>setTimeout(done,2500));await r.continue();});
  const late=page.waitForResponse(r=>r.url().includes('catalog'));
  await page.goto('about:blank');
  await page.goto(base+'#library=knowledge&scope=styles');
  await page.locator('.knowledge-results .knowledge-title').first().click();
  await page.locator('.knowledge-detail').waitFor();
  await late;
  await page.waitForTimeout(300);
  assert.ok(await page.locator('.knowledge-detail').isVisible());
  await page.keyboard.press('Escape');
  await page.unroute('**/catalog*');
  // folded on a phone, the menu shows the current page by name
  await page.setViewportSize({width:375,height:800});
  await page.goto('about:blank');
  await page.goto(base);
  await routes.first().waitFor();
  assert.deepEqual(await page.locator('.studio-nav-items > .rail-nav-item').evaluateAll(b=>b.filter(x=>x.checkVisibility()).map(x=>x.innerText.trim())),['Explore']);
  // after a pick the menu folds again, also when the same page is picked, so the page that opened is in view
  const menu=page.locator('#studio-nav-toggle'),shell=page.locator('#app-shell');
  for(const name of ['Styles','Styles','Explore']){
    await menu.click();assert.equal(await menu.getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('.ph-float-tip').isVisible(),false,'a press leaves no tip with the old words');
    await page.locator('.rail-nav-item',{hasText:name}).first().click();
    await page.waitForFunction(()=>document.querySelector('#app-shell').dataset.studioNav==='closed');
    await page.waitForTimeout(350);
    assert.ok(await page.locator('main').evaluate(m=>m.getBoundingClientRect().top)<260,'the page starts near the top after picking '+name);
  }
  assert.equal(await shell.evaluate(()=>localStorage.getItem('ph-studio-nav')),null,'folding on a phone is not saved for the desktop');
  await routes.first().waitFor();
  // an idea or any picture lands on a suggestion, not on the filters
  const suggested=async()=>{await page.locator('.mix-choice').first().waitFor();const top=(await page.locator('.mix-choice').first().boundingBox()).y;assert.ok(top>0&&top<600,'first suggestion at '+top);};
  const picks=await routes.evaluateAll(a=>a.map(x=>x.getAttribute('href')));
  await page.getByLabel('What video do you want to make?').fill('quán cà phê ấm cúng');
  await page.keyboard.press('Enter');
  await suggested();
  // a real tap, so the page that opens has to give up the old scroll position
  for(const [i,href] of picks.entries()){
    await page.goto('about:blank');await page.goto(base);await routes.nth(i).click();await suggested();
    assert.equal(await page.locator('.mix-choice').first().getAttribute('data-item'),new URLSearchParams(href.slice(1)).get('pick'));
  }
  await page.goBack();
  await routes.last().waitFor();
  await page.waitForFunction(()=>scrollY>0);
  await page.goto('about:blank');await page.goto(base+picks[0]);await suggested();
  const filters=page.getByRole('button',{name:'Filters'}),box=page.locator('#knowledge-sidebar input').first();
  assert.equal(await box.isVisible(),false);
  await filters.click();
  assert.equal(await filters.getAttribute('aria-expanded'),'true');
  await page.locator('#knowledge-sidebar input:not(:disabled)').first().check();
  assert.equal(await filters.getAttribute('aria-expanded'),'true');
  assert.match(await filters.innerText(),/Filters\s*on/);
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await filters.isVisible(),false);
  assert.ok(await box.isVisible());
  // a library with nothing to filter shows no button
  await page.setViewportSize({width:375,height:800});
  await page.goto('about:blank');await page.goto(base+'#library=knowledge&scope=lessons');
  await page.locator('.knowledge-results .knowledge-title').first().waitFor();
  assert.equal(await filters.isVisible(),false);
  await page.setViewportSize({width:1440,height:900});
  console.log('PASS clean details, late list, phone menu, phone results first');
}

// PH-UI-001: every library pins one strip, with nothing showing between the chips and the group's name.
async function exercisePinnedStrip(browser,url) {
  for(const width of [1440,375]) {
    const page=await browser.newPage({viewport:{width,height:812},reducedMotion:'reduce',serviceWorkers:'block'});
    await page.route('**/*',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
    for(const hash of ['#library=knowledge&scope=styles','#library=knowledge&scope=references','#library=knowledge&scope=craft','#library=knowledge&scope=lessons','#library=sound','#library=showcase']) {
      await page.goto('about:blank');await page.goto(url+hash);
      const bar=page.locator('.knowledge-bar:visible');
      if(!await bar.waitFor({timeout:8000}).then(()=>true,()=>false)) continue; // a library this copy does not have
      const read=()=>bar.evaluate(async n=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const b=n.getBoundingClientRect(),name=n.parentElement.querySelector('.knowledge-group > h3[data-pinned]')?.getBoundingClientRect();
        return {top:b.top,height:b.height,pinned:n.hasAttribute('data-pinned'),gap:name?name.top-b.bottom:null,start:n.parentElement.querySelector('.knowledge-group > h3, .showcase-card')?.getBoundingClientRect().top};
      });
      assert.equal((await read()).pinned,false,hash+' at rest');
      const group=page.locator('.knowledge-group:visible').first();
      const named=await group.count()>0;
      await page.evaluate(y=>scrollTo(0,y),await (named?group:bar).evaluate(n=>n.getBoundingClientRect().top+scrollY+40));
      const strip=await read();
      assert.ok(strip.pinned&&Math.abs(strip.top)<1&&strip.height<=52&&(!named||Math.abs(strip.gap)<1),width+' '+hash+' '+JSON.stringify(strip));
      const chips=bar.locator('.ds-chip');
      // every chip the keyboard reaches, and the picked one, stands clear of the fade
      const clear=()=>bar.locator('.knowledge-kinds').evaluate((r,on)=>{
        const c=(on?r.querySelector('[aria-pressed="true"]'):document.activeElement).getBoundingClientRect(),b=r.getBoundingClientRect(),n=parseFloat(getComputedStyle(r).getPropertyValue('--fade'));
        return c.left>=b.left+(r.scrollLeft>1?n:0)-1&&c.right<=b.right-(r.scrollLeft+r.clientWidth<r.scrollWidth-1?n:0)+1;
      },picked);
      let picked=false;
      await chips.first().focus();
      for(let i=1;i<await chips.count();i++) { await page.keyboard.press('Tab');await read();assert.ok(await clear(),width+' '+hash+' focus on chip '+i); }
      picked=true;
      for(let i=0;i<await chips.count();i++) { await chips.nth(i).click();await read();assert.ok(await clear(),width+' '+hash+' picked chip '+i); }
      await chips.first().click();
      if(await chips.count()>2) {
        await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await chips.last().click();
        const after=await read(),seen=await chips.last().evaluate(c=>{const a=c.getBoundingClientRect(),r=c.parentElement.getBoundingClientRect();return a.left>=r.left-1&&a.right<=r.right+1;});
        assert.ok(seen&&after.top>=-1&&after.start>=after.top+after.height-1,width+' '+hash+' picked mid-list '+JSON.stringify(after));
      }
    }
    await page.close();
  }
  console.log('PASS pinned strip: one line, no gap, picking starts the list again');
}
// PH-UI-001: opening, closing and folding move, with motion on. Leaving is CSS only, so [open] flips at once.
async function exerciseMotion(browser,url) {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
  await page.route('**/*',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
  await page.goto(url+'#library=knowledge&scope=styles');
  await page.locator('html[data-motion="ready"] #knowledge-library-view[aria-busy="false"]').waitFor();
  await page.waitForTimeout(500);
  const nav=page.locator('.studio-library-nav'),toggle=page.locator('#studio-nav-toggle');
  const height=()=>nav.evaluate(n=>Math.round(n.getBoundingClientRect().height));
  // freeze the first frame: nothing may jump before it starts to travel
  const start=await page.evaluate(()=>{
    const head=document.querySelector('.studio-nav-head .rail-section-label'),first=document.querySelector('#explore-open'),y=n=>n.getBoundingClientRect().top;
    const before=[y(head),y(first)];document.querySelector('#studio-nav-toggle').click();
    const run=document.querySelector('.studio-library-nav').getAnimations({subtree:true});for(const a of run){a.pause();a.currentTime=0;}
    const after=[y(head),y(first)];for(const a of run) a.play();
    return {runs:run.length,longest:Math.max(...run.map(a=>a.effect.getTiming().duration)),jump:Math.max(...before.map((v,i)=>Math.abs(v-after[i])))};
  });
  assert.ok(start.runs>5&&start.longest<=300&&start.jump<=4,JSON.stringify(start));
  await page.waitForTimeout(450);const folded=await height();
  for(let i=0;i<5;i++){await toggle.click();await page.waitForTimeout(50);}
  await page.waitForTimeout(450);assert.ok(await height()>folded+100,'quick clicks end in the state the button names');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await page.locator('#channels-open').click();await page.waitForTimeout(400);
  const closing=await page.evaluate(()=>{
    const d=document.querySelector('#channel-dialog');d.querySelector('.ph-close').click();
    const s=getComputedStyle(d);return {open:d.open,display:s.display,clicks:s.pointerEvents,moves:d.getAnimations().length};
  });
  assert.deepEqual({...closing,moves:closing.moves>0},{open:false,display:'block',clicks:'none',moves:true});
  await page.waitForTimeout(500);assert.equal(await page.locator('#channel-dialog').count(),0,'a closed dialog leaves the page');
  await page.close();console.log('PASS motion: menu fold, quick clicks, dialog exit');
}

async function exercise(page,base) {
  const visit=async hash=>{
    // A fresh document prevents the previous library scope satisfying the next check.
    await page.goto('about:blank');
    await page.goto(base+hash);
  };
  await visit('');
  await explore(page,base);
  await visit('#catalog');
  await layout(page,'catalog','.catalog-tile');
  // A long progress line and both view buttons stay on the screen of a phone.
  await page.evaluate(()=>{
    const make=(tag,cls,...kids)=>{const e=document.createElement(tag);e.className=cls;e.append(...kids);return e;};
    document.querySelector('#production-list').append(make('section','catalog-group',make('header','catalog-group-head',make('div','catalog-progress',make('div','catalog-progress-bar'),make('small','catalog-progress-text','11/12 tập đã làm · 11 đã đăng · 1 đang chờ duyệt')))));
  });
  for(const width of [375,320]) {
    await page.setViewportSize({width,height:800});
    const outside=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.catalog-group *, #catalog-mode button, #production-search, #catalog-summary')].filter(e=>{const r=e.getBoundingClientRect();return e.checkVisibility()&&(r.left<0||r.right>innerWidth+1);}).map(e=>e.className||e.id||e.textContent)].filter(Boolean));
    assert.deepEqual(outside,[],'catalog at '+width+'px');
  }
  await page.setViewportSize({width:1440,height:900});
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
      assert.equal(await tip.textContent(),'Channels');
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
  // PH-UI-001. The old address of the short templates follows them to Techniques.
  await visit('#library=knowledge&scope=styles&kind=editstyle');
  await page.waitForURL(/scope=craft&kind=editstyle/);
  await page.locator('.knowledge-list .knowledge-card').first().waitFor();
  const more=page.locator('.knowledge-group').getByRole('button',{name:/^Show \d/});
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
  assert.equal(await cards.locator('.interview-graphics').count(),0);
  await visit('#library=knowledge&scope=styles');
  await layout(page,'styles','#knowledge-library-view .library-head');
  assert.equal(await cards.count(),0);
  while(await more.count()) await more.first().click();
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
  await page.getByRole('button',{name:'Use as a template'}).first().click();
  await layout(page,'mixer','.mix-editor');
  const draft=await page.getByLabel('Mixed prompt').inputValue();
  assert.match(draft,/POP\./);
  assert.doesNotMatch(draft,/shared\/|projects\/|\((?:look|art|style):/);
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
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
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
  await exercise(page,site+'/takegrain');
  const quiet=await page.evaluate(()=>document.getAnimations().length);
  assert.equal(quiet,0,'reduced motion leaves nothing moving');
  await exerciseMotion(browser,site+'/takegrain');
  await exercisePinnedStrip(browser,site+'/takegrain');
  assert.deepEqual(errors,[]);
  console.log('PASS desktop UI and interactions');
} finally {
  await browser?.close();
  await server?.close();
  fs.rmSync(temp,{recursive:true,force:true});
}
