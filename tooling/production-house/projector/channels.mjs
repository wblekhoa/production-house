import { leadIcon, closeButton, afterLeave } from './ui-states.mjs';
import {dataText,plural,t} from './i18n.mjs';
const providerNames={manual:t('Manual||connection'),youtube:'YouTube',buffer:'Buffer'};
const el=(tag,value='',cls='')=>{
  const node=document.createElement(tag);node.textContent=value;node.className=cls;return node;
};
function button(label,run){
  const b=el('button',label,'button');b.type='button';b.onclick=run;return b;
}
function field(form,name,label,value='',type='text',required=true){
  const l=el('label',label), control=el(type==='textarea'?'textarea':Array.isArray(type)?'select':'input');
  if(Array.isArray(type))for(const item of type)control.append(new Option(providerNames[item]||item,item));
  else if(type!=='textarea')control.type=type;
  control.required=required;control.name=name;control.value=value;
  l.append(control);form.append(l);return control;
}
const labels={draft:t('Draft'),approved:t('Approved on this computer'),pending:t('Not sure it was sent'),held:t('Needs matching'),scheduled:t('Scheduled in Buffer'),published:t('Posted')};
const tabNames={improve:t('Improve'),posts:t('Posts||channel tab'),write:t('Write'),data:t('Data'),profile:t('Profile')};
// An import error names its row first; the reason after it has its own row in the table.
const errorText=message=>{
  const row=/^(?:Dòng|Row) (\d+) · (.+)$/su.exec(message);
  return row?t('Row {0} · {1}',row[1],dataText(row[2])):dataText(message);
};

export function openChannels(api,after){
  const last=document.querySelector('#channel-dialog');if(last?.open)return;last?.remove();
  const dialog=el('dialog','','ds-dialog'),heading=el('h2',t('Channels'),'ds-dialog__title'),bar=el('div','','ds-toolbar ds-dialog__header');
  dialog.dataset.size='lg';
  dialog.id='channel-dialog';dialog.setAttribute('aria-label',heading.textContent);
  const close=closeButton(document, () => dialog.close()),status=el('p','','channel-notice'),body=el('div','','channel-content');
  bar.append(heading,close);status.setAttribute('role','status');dialog.append(bar,status,body);
  document.body.append(dialog);dialog.showModal();
  let dirty=false,channel='',busy=false,model;
  dialog.onclose=()=>{afterLeave(dialog,()=>dialog.remove());if(dirty)after();};
  async function call(input){
    const {token}=await api('/__production-house/workspace-session');
    return api('/__production-house/channels',{method:'POST',headers:{'content-type':'application/json','x-ph-review-token':token},body:JSON.stringify(input)});
  }
  async function run(input,tab){
    if(busy)return;
    busy=true;body.inert=true;status.dataset.tone='info';status.textContent=t('Loading…||data');
    try{
      let note='';
      if(input){
        dirty=true;
        const result=await call({...input,channel});
        if(input.action==='profile')channel=result.id;
        note=result.added!=null?t('Rows added: {0} · duplicates skipped: {1}', result.added, result.skipped||0):
          result.checked!=null?plural(result.checked, 'Matched {0} post', 'Matched {0} posts'):labels[result.status]||t('Saved on this computer.');
      }
      model=await call({action:'list',channel});channel=model.profile?.id||'';
      render(tab);status.textContent=note;
    }catch(error){
      status.dataset.tone='error';status.textContent=errorText(error.message);
      if(input?.action==='schedule'){
        status.textContent+=' '+t('Do not send it again. Check the post ID in Buffer.');
        try {model=await call({action:'list',channel});render('posts');}catch{}
      }
    }finally{busy=false;body.inert=false;dialog.scrollTop=0;}
  }
  function formFor(action,label,tab){
    const form=el('form'),save=el('button',label,'button primary');save.type='submit';
    form.onsubmit=async e=>{
      e.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      if(values.file){
        if(values.file.size>1500000){status.textContent=t('Choose a file under 1.5 MB.');return;}
        values.data=await values.file.text();delete values.file;
      }
      run({...values,action},tab);
    };
    body.append(form);
    return {form,save};
  }
  function profile(c){
    const {form,save}=formFor('profile',t('Save channel'),'improve');
    const group=title=>{
      const box=el('fieldset');box.append(el('legend',title));form.append(box);return box;
    };
    const identity=group(t('Account and connection'));
    field(identity,'platform',t('Platform'),c?.platform||'youtube').readOnly=!!c;
    field(identity,'account',t('Account name'),c?.account).placeholder=t('Example: garden');
    identity.querySelector('[name="account"]').readOnly=!!c;
    const provider=field(identity,'provider',t('Connection'),c?.provider||'manual',c?[c.provider]:['manual','youtube','buffer']);
    const external=field(identity,'externalId',t('Channel ID on the service'),c?.externalId,'text',false);
    external.readOnly=!!c;
    const guide=el('p','','muted');identity.append(guide);
    function explain(){
      const manual=provider.value==='manual';
      external.disabled=manual;external.required=!manual;
      external.placeholder=manual?t('No ID needed'):t('Paste the ID from the service');
      guide.textContent=manual?t('Import numbers from a file and plan posts on this computer.'):
        provider.value==='youtube'?t('YouTube is read only, for numbers. Grant access on this computer: see docs/COMMUNICATIONS.md.'):
        t('Buffer covers LinkedIn, Facebook and Threads feeds. Set the key on this computer: see docs/COMMUNICATIONS.md.');
    }
    provider.onchange=explain;explain();
    const schedule=group(t('Schedule'));
    field(schedule,'timeZone',t('Time zone'),c?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone);
    field(schedule,'minGapHours',t('Minimum gap (hours)'),c?.minGapHours??24,'number').min=0;
    const strategy=group(t('Content direction'));
    field(strategy,'audience',t('Audience'),c?.audience).placeholder=t('Example: beginners');
    field(strategy,'goal',t('Goal'),c?.goal).placeholder=t('Example: more views');
    field(strategy,'pillars',t('Topics'),c?.pillars).placeholder=t('Example: paper toys, robots, crafts');
    form.append(save);
  }
  function render(tab,edit){
    body.replaceChildren();
    const c=model.profile;
    if(!c){body.append(el('p',t('Add your first channel to plan posts, measure results and prepare content for AI.')));profile();return;}
    const nav=el('nav','','ds-chip-group'),switcher=el('select');
    switcher.setAttribute('aria-label',t('Selected channel'));
    for(const v of model.profiles)switcher.append(new Option(v.id,v.id));
    switcher.value=c.id;switcher.onchange=()=>{channel=switcher.value;run(null,'improve');};
    const top=el('div','','ds-toolbar');top.append(switcher,leadIcon(button(t('Add channel'),()=>render('add')), 'plus'),el('span',providerNames[c.provider]+' · '+c.timeZone,'muted'));
    for(const [name,label] of Object.entries(tabNames)){
      const b=button(label,()=>{status.textContent='';render(name);});b.className='ds-chip';b.setAttribute('aria-pressed',String(tab===name));nav.append(b);
    }
    body.append(top,nav);
    if(tab==='add'||tab==='profile')return profile(tab==='profile'?c:null);
    if(tab==='data'){
      if(c.provider!=='manual')body.append(leadIcon(button(t('Sync {0}', providerNames[c.provider]),()=>run({action:'sync'},tab)), 'refresh'));
      if(c.provider==='buffer'){
        const {form,save}=formFor('track',t('Track a live post'),'posts');
        field(form,'remoteId',t('Post ID in Buffer'));form.append(save);
      }
      body.append(el('p',t('Import CSV or JSON. Each post needs id, publishedAt and at least one of views, impressions or interactions. Use date,views for daily totals.')));
      const {form,save}=formFor('import',t('Import data'),'improve');
      field(form,'file',t('Data file'),'','file').accept='.csv,.json';
      field(form,'observedAt',t('Time measured, if the file has none'),'','text',false).placeholder='2026-01-10T09:00+07:00';
      field(form,'surface',t('Default format'),'feed');
      form.append(save);return;
    }
    if(tab==='write'){
      const {form,save}=formFor('draft',t('Save draft'),'posts');
      field(form,'title',t('Post name'));field(form,'topic',t('Topic'));
      field(form,'surface',t('Format'),'feed');field(form,'at',t('Post time with UTC offset')).placeholder='2027-01-10T09:00+07:00';
      field(form,'caption',t('Content'),'','textarea');field(form,'media',t('Public HTTPS video (optional)'),'','url',false);
      if(edit){
        for(const k of ['title','topic','surface','at','caption','media'])form.elements[k].value=edit[k]||'';
        for(const k of ['id','proof']){
          const hidden=el('input');hidden.type='hidden';hidden.name=k;hidden.value=edit[k];form.append(hidden);
        }
        body.append(el('p',t('Editing turns the post back into a draft that needs approval again.')));
      }
      form.append(save);body.append(el('p',t('Minimum gap: {0} h. Saving a draft sends nothing online.', c.minGapHours),'muted'));return;
    }
    if(tab==='posts'){
      if(!model.posts.length)body.append(el('p',t('No posts yet. Choose Write to plan one.')));
      for(const p of model.posts){
        const card=el('article','','ds-card');card.dataset.body='flat';
        const main=el('div','','ds-card__body'),actions=el('div','','ds-toolbar');
        const perform=(action,extra={})=>run({action,id:p.id,proof:p.proof,...extra},tab);
        main.append(el('strong',p.title),el('p',p.local+' · '+p.surface+' · '+labels[p.status],'muted'));
        if(p.caption)main.append(el('p',p.caption,'channel-caption'));
        if(p.media)main.append(el('p',p.media));
        if(p.remoteId)main.append(el('p',t('Post ID: {0}', p.remoteId)));
        if(p.status==='draft')actions.append(leadIcon(button(t('Approve on this computer'),()=>perform('approve')), 'check'));
        if(['draft','approved'].includes(p.status))actions.append(leadIcon(button(t('Edit text and time'),()=>render('write',p)), 'edit'),button(t('Cancel plan'),()=>perform('cancel')));
        if(p.status==='approved'&&c.provider==='buffer'){
          main.append(el('p',t('Buffer channel: {0} · {1}', p.remoteName, c.externalId)));
          actions.append(leadIcon(button(t('Schedule in Buffer'),()=>{
            if(confirm([t('Send this post to Buffer?'),p.remoteName,c.externalId,p.local,c.timeZone,p.caption,p.media].join('\n')))perform('schedule',{confirm:p.id});
          }), 'calendar'));
        }
        if(p.status==='pending')actions.append(button(t('Match post ID'),()=>{
          const remoteId=prompt(t('Enter the post ID you found in Buffer'));if(remoteId)perform('reconcile',{remoteId});
        }));
        if(c.provider==='buffer'&&p.remoteId&&p.source!=='import')actions.append(leadIcon(button(t('Check in Buffer'),()=>perform('sync')), 'refresh'));
        if(actions.children.length)main.append(actions);
        card.append(main);body.append(card);
      }
      return;
    }
    const i=model.insights,advice=dataText(i.prompt);
    body.append(el('h3',c.goal),el('p',t('Posts with numbers: {0} / {1} · days with channel totals: {2}', i.measured, i.published, model.dailyDays)));
    for(const a of i.comparisons)body.append(el('p',t('{0} · {1} posts · median {2} views · best “{3}” ({4})', a.group, a.n, a.median, a.example.title, a.example.views)));
    body.append(el('p',advice),leadIcon(button(t('Copy for AI'),async()=>{
      try{await navigator.clipboard.writeText(advice+'\n'+JSON.stringify(i.comparisons));status.textContent=t('Copied.');}catch{status.textContent=t('Select the text and copy it yourself.');}
    }), 'copy'));
  }
  run(null,'improve');
}
