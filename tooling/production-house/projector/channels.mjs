const providerNames={manual:'Thủ công',youtube:'YouTube',buffer:'Buffer'};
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
const labels={draft:'Bản nháp',approved:'Đã duyệt trên máy',pending:'Chưa rõ kết quả gửi',held:'Cần đối chiếu',scheduled:'Buffer đã xếp lịch',published:'Đã đăng'};

export function openChannels(api,after){
  if(document.querySelector('#channel-dialog'))return;
  const dialog=el('dialog','','ds-dialog'),heading=el('h2','Quản lý kênh','ds-dialog__title'),bar=el('div','','ds-toolbar ds-dialog__header');
  dialog.dataset.size='lg';
  dialog.id='channel-dialog';dialog.setAttribute('aria-label',heading.textContent);
  const close=button('Đóng',()=>dialog.close()),status=el('p','','channel-notice'),body=el('div','','channel-content');
  bar.append(heading,close);status.setAttribute('role','status');dialog.append(bar,status,body);
  document.body.append(dialog);dialog.showModal();
  let dirty=false,channel='',busy=false,model;
  dialog.onclose=()=>{dialog.remove();if(dirty)after();};
  async function call(input){
    const {token}=await api('/__production-house/workspace-session');
    return api('/__production-house/channels',{method:'POST',headers:{'content-type':'application/json','x-ph-review-token':token},body:JSON.stringify(input)});
  }
  async function run(input,tab){
    if(busy)return;
    busy=true;body.inert=true;status.dataset.tone='info';status.textContent='Đang đọc dữ liệu…';
    try{
      let note='';
      if(input){
        dirty=true;
        const result=await call({...input,channel});
        if(input.action==='profile')channel=result.id;
        note=result.added!=null?'Đã thêm '+result.added+' dòng · bỏ qua '+(result.skipped||0)+' dòng trùng':
          result.checked!=null?'Đã đối chiếu '+result.checked+' bài':labels[result.status]||'Đã lưu trên máy.';
      }
      model=await call({action:'list',channel});channel=model.profile?.id||'';
      render(tab);status.textContent=note;
    }catch(error){
      status.dataset.tone='error';status.textContent=error.message;
      if(input?.action==='schedule'){
        status.textContent+=' Không gửi lại. Kiểm tra mã bài trên Buffer.';
        try {model=await call({action:'list',channel});render('Lịch bài');}catch{}
      }
    }finally{busy=false;body.inert=false;dialog.scrollTop=0;}
  }
  function formFor(action,label,tab){
    const form=el('form'),save=el('button',label,'button primary');save.type='submit';
    form.onsubmit=async e=>{
      e.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      if(values.file){
        if(values.file.size>1500000){status.textContent='Chọn tệp dưới 1,5 MB.';return;}
        values.data=await values.file.text();delete values.file;
      }
      run({...values,action},tab);
    };
    body.append(form);
    return {form,save};
  }
  function profile(c){
    const {form,save}=formFor('profile','Lưu kênh','Tối ưu');
    const group=title=>{
      const box=el('fieldset');box.append(el('legend',title));form.append(box);return box;
    };
    const identity=group('Tài khoản và kết nối');
    field(identity,'platform','Nền tảng',c?.platform||'youtube').readOnly=!!c;
    field(identity,'account','Tên tài khoản',c?.account).placeholder='Ví dụ, garden';
    identity.querySelector('[name="account"]').readOnly=!!c;
    const provider=field(identity,'provider','Kết nối',c?.provider||'manual',c?[c.provider]:['manual','youtube','buffer']);
    const external=field(identity,'externalId','Mã kênh trên dịch vụ',c?.externalId,'text',false);
    external.readOnly=!!c;
    const guide=el('p','','muted');identity.append(guide);
    function explain(){
      const manual=provider.value==='manual';
      external.disabled=manual;external.required=!manual;
      external.placeholder=manual?'Không cần mã':'Nhập mã từ dịch vụ';
      guide.textContent=manual?'Nhập số liệu từ tệp và lập lịch trên máy.':
        provider.value==='youtube'?'YouTube chỉ đọc số liệu. Cấp quyền trên máy theo hướng dẫn trong docs/COMMUNICATIONS.md.':
        'Buffer hỗ trợ bảng tin LinkedIn, Facebook và Threads. Cấu hình khóa trên máy theo docs/COMMUNICATIONS.md.';
    }
    provider.onchange=explain;explain();
    const schedule=group('Lịch đăng');
    field(schedule,'timeZone','Múi giờ',c?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone);
    field(schedule,'minGapHours','Khoảng cách tối thiểu (giờ)',c?.minGapHours??24,'number').min=0;
    const strategy=group('Định hướng nội dung');
    field(strategy,'audience','Người xem',c?.audience).placeholder='Ví dụ, người mới bắt đầu';
    field(strategy,'goal','Mục tiêu',c?.goal).placeholder='Ví dụ, tăng lượt xem';
    field(strategy,'pillars','Nhóm chủ đề',c?.pillars).placeholder='Ví dụ, đồ chơi giấy, robot, thủ công';
    form.append(save);
  }
  function render(tab,edit){
    body.replaceChildren();
    const c=model.profile;
    if(!c){body.append(el('p','Thêm kênh đầu tiên để lên lịch, đo kết quả và chuẩn bị nội dung cho AI.'));profile();return;}
    const nav=el('nav','','ds-chip-group'),switcher=el('select');
    switcher.setAttribute('aria-label','Kênh đang chọn');
    for(const v of model.profiles)switcher.append(new Option(v.id,v.id));
    switcher.value=c.id;switcher.onchange=()=>{channel=switcher.value;run(null,'Tối ưu');};
    const top=el('div','','ds-toolbar');top.append(switcher,button('Thêm kênh',()=>render('Thêm kênh')),el('span',providerNames[c.provider]+' · '+c.timeZone,'muted'));
    for(const name of ['Tối ưu','Lịch bài','Soạn bài','Dữ liệu','Hồ sơ']){
      const b=button(name,()=>{status.textContent='';render(name);});b.className='ds-chip';b.setAttribute('aria-pressed',String(tab===name));nav.append(b);
    }
    body.append(top,nav);
    if(tab==='Thêm kênh'||tab==='Hồ sơ')return profile(tab==='Hồ sơ'?c:null);
    if(tab==='Dữ liệu'){
      if(c.provider!=='manual')body.append(button('Đồng bộ '+providerNames[c.provider],()=>run({action:'sync'},tab)));
      if(c.provider==='buffer'){
        const {form,save}=formFor('track','Theo dõi bài đã đăng','Lịch bài');
        field(form,'remoteId','Mã bài trên Buffer');form.append(save);
      }
      body.append(el('p','Nhập CSV hoặc JSON. Mỗi bài cần id, publishedAt và ít nhất một trong các cột views, impressions, interactions. Dùng date,views cho tổng theo ngày.'));
      const {form,save}=formFor('import','Nhập dữ liệu','Tối ưu');
      field(form,'file','Tệp số liệu','','file').accept='.csv,.json';
      field(form,'observedAt','Giờ đo nếu tệp chưa có','','text',false).placeholder='2026-01-10T09:00+07:00';
      field(form,'surface','Định dạng mặc định','feed');
      form.append(save);return;
    }
    if(tab==='Soạn bài'){
      const {form,save}=formFor('draft','Lưu nháp','Lịch bài');
      field(form,'title','Tên bài');field(form,'topic','Chủ đề');
      field(form,'surface','Định dạng','feed');field(form,'at','Giờ đăng kèm độ lệch UTC').placeholder='2027-01-10T09:00+07:00';
      field(form,'caption','Nội dung','','textarea');field(form,'media','Video HTTPS công khai (tùy chọn)','','url',false);
      if(edit){
        for(const k of ['title','topic','surface','at','caption','media'])form.elements[k].value=edit[k]||'';
        for(const k of ['id','proof']){
          const hidden=el('input');hidden.type='hidden';hidden.name=k;hidden.value=edit[k];form.append(hidden);
        }
        body.append(el('p','Chỉnh sửa sẽ đưa bài về trạng thái nháp và cần duyệt lại.'));
      }
      form.append(save);body.append(el('p','Cách nhau ít nhất '+c.minGapHours+' giờ. Lưu nháp chưa gửi gì lên mạng.','muted'));return;
    }
    if(tab==='Lịch bài'){
      if(!model.posts.length)body.append(el('p','Chưa có bài. Chọn Soạn bài để lên kế hoạch.'));
      for(const p of model.posts){
        const card=el('article','','ds-card');card.dataset.body='flat';
        const main=el('div','','ds-card__body'),actions=el('div','','ds-toolbar');
        const perform=(action,extra={})=>run({action,id:p.id,proof:p.proof,...extra},tab);
        main.append(el('strong',p.title),el('p',p.local+' · '+p.surface+' · '+labels[p.status],'muted'));
        if(p.caption)main.append(el('p',p.caption,'channel-caption'));
        if(p.media)main.append(el('p',p.media));
        if(p.remoteId)main.append(el('p','Mã bài '+p.remoteId));
        if(p.status==='draft')actions.append(button('Duyệt trên máy',()=>perform('approve')));
        if(['draft','approved'].includes(p.status))actions.append(button('Sửa bài và giờ',()=>render('Soạn bài',p)),button('Hủy kế hoạch',()=>perform('cancel')));
        if(p.status==='approved'&&c.provider==='buffer'){
          main.append(el('p','Đích Buffer · '+p.remoteName+' · '+c.externalId));
          actions.append(button('Đặt lịch trên Buffer',()=>{
            if(confirm(['Gửi bài này lên Buffer?',p.remoteName,c.externalId,p.local,c.timeZone,p.caption,p.media].join('\n')))perform('schedule',{confirm:p.id});
          }));
        }
        if(p.status==='pending')actions.append(button('Đối chiếu mã bài',()=>{
          const remoteId=prompt('Nhập mã bài đã tìm thấy trên Buffer');if(remoteId)perform('reconcile',{remoteId});
        }));
        if(c.provider==='buffer'&&p.remoteId&&p.source!=='import')actions.append(button('Kiểm tra trên Buffer',()=>perform('sync')));
        if(actions.children.length)main.append(actions);
        card.append(main);body.append(card);
      }
      return;
    }
    const i=model.insights;
    body.append(el('h3',c.goal),el('p',i.measured+' / '+i.published+' bài có số liệu · '+model.dailyDays+' ngày có dữ liệu toàn kênh'));
    for(const a of i.comparisons)body.append(el('p',a.group+' · '+a.n+' bài · trung vị '+a.median+' lượt xem · dẫn đầu “'+a.example.title+'” ('+a.example.views+')'));
    body.append(el('p',i.prompt),button('Sao chép đề bài cho AI',async()=>{
      try{await navigator.clipboard.writeText(i.prompt+'\n'+JSON.stringify(i.comparisons));status.textContent='Đã sao chép.';}catch{status.textContent='Hãy chọn nội dung và sao chép thủ công.';}
    }));
  }
  run(null,'Tối ưu');
}
