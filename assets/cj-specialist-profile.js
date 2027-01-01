(async function () {
  'use strict';
  // Fallback histórico: usar exclusivamente quando a vitrine pública estiver indisponível.
  const FALLBACK_DOCS = Object.freeze([
    { key: 'endocrinologia', name: 'Dr. Jonathan Oliveira de Medeiros', specialty: 'Endocrinologista', credentials: 'CRM-RJ 1097270 · RQE 34202 · RQE 44825', initials: 'JM', photo: '/assets/especialistas/jonathan.jpg', micro: 'Endocrinologia pela UFRJ, Clínica Médica pela UERJ' },
    { key: 'endocrinologia', name: 'Dra. Mariana J. Franco', specialty: 'Endocrinologista', credentials: 'CRM-SP 236748 · RQE 136829', initials: 'MF', photo: 'https://arquivos.consultaja24h.com.br/especialistas/11_1774627222500.jpg', prices: { chat: 'R$ 250,00', video: 'R$ 270,00' }, micro: 'Endocrinologia pelo Hospital Santa Marcelina (SP)', bio: "Sou médica formada pela Universidade Anhembi Morumbi (SP), com especialização em Clínica Médica pelo Hospital do Servidor Público Estadual de São Paulo e Endocrinologia pelo Hospital Santa Marcelina (SP).\n\nAcredito em uma medicina centrada no paciente, com escuta ativa, atenção genuína e cuidado individualizado. Busco compreender não apenas as queixas, mas o contexto de cada pessoa, valorizando uma abordagem completa e humanizada.\n\nMinhas consultas são conduzidas com responsabilidade e propósito: cada orientação e prescrição é pensada de forma criteriosa, respeitando as particularidades de cada paciente, como se fosse único. Meu objetivo é promover saúde de forma consistente, acolhedora e baseada em evidências." },
    { key: 'psiquiatria', name: 'Dr. Augusto Cézar de Carvalho Souza', specialty: 'Psiquiatra', credentials: 'CRM-MA 5409 · RQE 2351', initials: 'AS', photo: '/assets/especialistas/augusto.jpg' },
    { key: 'ginecologia', name: 'Dra. Margareth Menezes Siqueira', specialty: 'Ginecologista e obstetra', credentials: 'CRM-SP 55650 · RQE 138824', initials: 'MS' },
    { key: 'ortopedia', name: 'Dr. Jetro da Silva Torquato Costa', specialty: 'Ortopedista e traumatologista', credentials: 'CRM-SC 42892 · RQE 29148', initials: 'JC', photo: '/assets/especialistas/jetro.jpg' },
  ]);
  const AREAS = { endocrinologia: 'Endocrinologia', psiquiatria: 'Psiquiatria', ginecologia: 'Ginecologia', ortopedia: 'Ortopedia', 'cirurgia-geral': 'Cirurgia Geral' };
  const areaList = document.querySelector('.cjx-care__list, .home-specialties__grid');
  if (!areaList) return;
  const templates = new Map([...areaList.querySelectorAll('[data-cj-specialty]')].map(b=>[b.dataset.cjSpecialty,b]));
  if (!templates.size) return;
  // Preserve existing cards during loading, but never expose stale profiles before the catalogue responds.
  templates.forEach(b=>b.disabled=true);
  areaList.setAttribute('aria-busy','true');
  const catalogEndpoint = 'https://triagem-api.onrender.com/api/especialistas/vitrine';
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 4000);
  let DOCS;
  try {
    const response = await fetch(catalogEndpoint,{
      credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal
    });
    const payload = await response.json();
    if (!response.ok || payload?.ok !== true || !Array.isArray(payload.especialistas)) throw Error('catalog');
    // A successful empty catalogue is authoritative: never restore unpublished professionals.
    DOCS = payload.especialistas.filter(d=>d && typeof d.key==='string' && d.key &&
      typeof d.name==='string' && d.name && typeof d.specialty==='string' &&
      typeof d.credentials==='string' && typeof d.initials==='string');
  } catch (_) {
    DOCS = FALLBACK_DOCS;
  } finally {
    clearTimeout(timeout);
  }
  // Funil anônimo só no nosso servidor (sem nome, telefone ou e-mail). Nada vai para Google ou Meta:
  // especialidade (ex.: psiquiatria) é dado sensível de saúde.
  const FUNIL='https://triagem-api.onrender.com/api/especialistas/funil';
  const sessaoFunil=(()=>{try{let v=sessionStorage.getItem('cj24_funil');if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);sessionStorage.setItem('cj24_funil',v)}return v}catch(_){return 'x'+Math.random().toString(36).slice(2)}})();
  const origemFunil=(()=>{try{const q=new URLSearchParams(location.search);return q.get('gclid')||q.get('gbraid')||q.get('wbraid')?'google_ads':(q.get('fbclid')?'meta':(q.get('utm_source')||'direto'))}catch(_){return ''}})();
  function funil(etapa,area,medico){
    try{const body=JSON.stringify({etapa,s:sessaoFunil,area,medico,pagina:location.pathname.replace(/\//g,'')||'home',origem:origemFunil});
      if(!(navigator.sendBeacon&&navigator.sendBeacon(FUNIL,new Blob([body],{type:'text/plain'}))))fetch(FUNIL,{method:'POST',body,headers:{'Content-Type':'text/plain'},keepalive:true,credentials:'omit'}).catch(()=>{})}catch(_){}
  }
  function areaName(doc) {
    return doc.area || AREAS[doc.key] || doc.key.replace(/[-_]+/g,' ').replace(/^./u,c=>c.toLocaleUpperCase('pt-BR'));
  }
  const areas = new Map();
  DOCS.forEach(d=>{if(!areas.has(d.key))areas.set(d.key,areaName(d))});
  const isHome = areaList.classList.contains('home-specialties__grid');
  const genericIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z"/></svg>';
  // Dedicated icon appears only when the public catalogue returns this specialty.
  const areaIcons = {'cirurgia-geral':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4 19 2 1 12-12-3-3L3 17l1 2ZM15 5l2-2c1.1-1.1 2.9-1.1 4 0s1.1 2.9 0 4l-2 2M6 14l4 4"/></svg>'};
  function makeArea(key, label) {
    const original = templates.get(key);
    const b = original || templates.values().next().value.cloneNode(true);
    b.disabled=false;
    b.dataset.cjSpecialty=key;
    if (!original) {
      b.setAttribute('aria-label',label);
      if (isHome) {
        b.querySelector('.home-specialty__icon').innerHTML=areaIcons[key]||genericIcon;
        b.querySelector('.home-specialty__label').textContent=label;
      } else {
        b.querySelector('.cjx-specialty__icon').innerHTML=areaIcons[key]||genericIcon;
        b.querySelector('strong').textContent=label;
      }
    }
    return b;
  }
  const buttons = [...areas].map(([key,label])=>makeArea(key,label));
  // Preço "a partir de" e selo "Disponível hoje" (só com horário real de hoje). Áreas com horário hoje vão para o início.
  (()=>{try{
    const TZa='America/Sao_Paulo',hoje=new Date().toLocaleDateString('en-CA',{timeZone:TZa}),agora=Date.now();
    const fmt=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100);
    const hora=d=>d.toLocaleTimeString('pt-BR',{timeZone:TZa,hour:'2-digit',minute:'2-digit'}).replace(':00','h').replace(/^0/,'');
    buttons.forEach(b=>{
      const docs=DOCS.filter(d=>d.key===b.dataset.cjSpecialty);
      const precos=docs.flatMap(d=>Array.isArray(d.modalidades)?d.modalidades.map(m=>m&&m.valor_centavos).filter(Number.isInteger):[]);
      const min=precos.length?Math.min(...precos):11990;
      const prox=docs.filter(d=>d.agendavel&&Array.isArray(d.horarios)).flatMap(d=>d.horarios).map(h=>new Date(h)).filter(d=>+d>agora&&d.toLocaleDateString('en-CA',{timeZone:TZa})===hoje).sort((a,c)=>a-c)[0];
      b.querySelectorAll('.cjx-specialty__sub').forEach(e=>e.remove());
      const nome=b.querySelector('strong, .home-specialty__label');if(!nome)return;
      let txt=nome.parentElement.classList.contains('cjx-specialty__txt')?nome.parentElement:null;
      if(!txt){txt=document.createElement('span');txt.className='cjx-specialty__txt';nome.replaceWith(txt);txt.append(nome);}
      const sub=document.createElement('span');sub.className='cjx-specialty__sub';
      if(prox){const l=document.createElement('span');l.className='cjx-specialty__live';l.innerHTML='<i aria-hidden="true"></i>';l.append((isHome?'Hoje, ':'Disponível hoje, ')+hora(prox));sub.append(l);b.classList.add('is-live');b.setAttribute('aria-label',(b.getAttribute('aria-label')||nome.textContent.trim())+', disponível hoje');}
      const pr=document.createElement('span');pr.className='cjx-specialty__price';pr.textContent='a partir de '+fmt(min);sub.append(pr);txt.append(sub);
    });
    buttons.sort((a,c)=>(c.classList.contains('is-live')?1:0)-(a.classList.contains('is-live')?1:0));
    // Topo da landing: aviso de especialista com horário hoje (só com horário real).
    try{
      const melhor=DOCS.filter(d=>d.agendavel&&Array.isArray(d.horarios)).map(d=>({d,t:d.horarios.map(h=>new Date(h)).filter(x=>+x>agora&&x.toLocaleDateString('en-CA',{timeZone:TZa})===hoje).sort((a,c)=>a-c)[0]})).filter(x=>x.t).sort((a,c)=>a.t-c.t)[0];
      const cta=document.getElementById('heroCTA');
      if(melhor&&cta&&!isHome&&!document.querySelector('.cjx-esp-hoje')){
        const a=document.createElement('a');a.className='cjx-esp-hoje';a.href='#especialidades';
        a.innerHTML='<i aria-hidden="true"></i><span></span><b aria-hidden="true">›</b>';
        a.querySelector('span').textContent=(melhor.d.specialty||areaName(melhor.d))+' disponível hoje, '+hora(melhor.t);
        a.addEventListener('click',e=>{e.preventDefault();const alvo=buttons.find(b=>b.dataset.cjSpecialty===melhor.d.key);(document.getElementById('especialidades')||areaList).scrollIntoView({behavior:'smooth',block:'start'});if(alvo)setTimeout(()=>alvo.click(),450);});
        cta.insertAdjacentElement('afterend',a);
      }
    }catch(_){}
  }catch(_){}})();
  areaList.replaceChildren(...buttons);
  areaList.removeAttribute('aria-busy');
  if (!buttons.length) {
    const message=document.createElement('p');
    message.textContent='Novos especialistas em breve.';
    message.setAttribute('role','status');
    areaList.append(message);
    return;
  }
  function avatar(doc, cls){
    const el=document.createElement('span');el.className=cls;el.setAttribute('aria-hidden','true');el.textContent=doc.initials;
    if(doc.photo){const img=new Image();img.alt='';img.decoding='async';img.onload=()=>el.replaceChildren(img);img.src=doc.photo}
    return el;
  }
  const TZ='America/Sao_Paulo';
  const proximo=t=>{const d=new Date(t);if(!Number.isFinite(+d))return '';const k=d.toLocaleDateString('en-CA',{timeZone:TZ}),h=new Date().toLocaleDateString('en-CA',{timeZone:TZ}),n=Math.round((Date.parse(k)-Date.parse(h))/864e5);
    const hh=d.toLocaleTimeString('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'}).replace(':00','h').replace(/^0/,'');
    return (n===0?'Hoje':n===1?'Amanhã':d.toLocaleDateString('pt-BR',{timeZone:TZ,weekday:'short'}).replace('.',''))+', '+hh};
  const precoDe=doc=>{const m=Array.isArray(doc.modalidades)?doc.modalidades.find(x=>x.id==='chat')||doc.modalidades[0]:null;
    if(m&&Number.isInteger(m.valor_centavos))return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(m.valor_centavos/100);
    return doc.prices?.chat||doc.prices?.video||''};
  const rqe=doc=>{const m=String(doc.credentials||'').match(/RQE\s*\d+/);return m?m[0]:''};
  // Uma linha da apresentação no card; a bio inteira continua na ficha.
  const resumoBio=doc=>{if(doc.micro)return String(doc.micro).trim();const b=String(doc.bio||'').replace(/\s+/g,' ').trim();if(!b)return '';const f=(b.match(/^.{20,}?[.!?](\s|$)/)||[b])[0].trim();return f.length>130?f.slice(0,128).replace(/\s+\S*$/,'')+'…':f};
  // Card compacto: quem é, o registro e o que interessa para decidir (próximo horário ou preço).
  function row(doc, onPick){
    const b=document.createElement('button');b.type='button';b.className='cj-doc-row cj-doc-row--v2';
    b.append(avatar(doc,'cj-doc-row__avatar'));
    const t=document.createElement('span');t.className='cj-doc-row__text';
    const n=document.createElement('strong');n.textContent=doc.name;
    const k=document.createElement('span');k.className='cj-doc-row__meta';k.textContent=[areaName(doc),rqe(doc)].filter(Boolean).join(' · ');
    t.append(n,k);
    const resumo=resumoBio(doc);if(resumo){const r=document.createElement('span');r.className='cj-doc-row__bio';r.textContent=resumo;t.append(r)}
    const side=document.createElement('span');side.className='cj-doc-row__side';
    const prox=doc.agendavel&&Array.isArray(doc.horarios)&&doc.horarios[0]?proximo(doc.horarios[0]):'';
    if(prox){const c=document.createElement('span');c.className='cj-doc-row__slot';c.textContent=prox;side.append(c)}
    b.append(t,side);b.setAttribute('aria-label',[doc.name,areaName(doc),prox&&('próximo horário '+prox)].filter(Boolean).join(', '));
    b.addEventListener('click',()=>onPick(doc,b));return b;
  }
  const endpoint = 'https://triagem-api.onrender.com/api/especialistas/solicitacoes';
  const dialog = document.createElement('dialog');
  dialog.id = 'cj-specialist-profile';
  dialog.setAttribute('aria-labelledby','cj-specialist-profile-name');
  dialog.innerHTML = `<div class="cj-specialist-sheet">
    <div class="cj-specialist-sheet__header"><button class="cj-specialist-sheet__close" type="button" aria-label="Fechar perfil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <p class="cj-specialist-sheet__titulo" hidden></p><div class="cj-specialist-sheet__list" hidden></div><button type="button" class="cj-specialist-sheet__back" hidden>‹ Ver outros profissionais</button><div class="cj-specialist-sheet__person"><div class="cj-specialist-sheet__avatar" aria-hidden="true"></div><div><h2 id="cj-specialist-profile-name" class="cj-specialist-sheet__name" tabindex="-1" autofocus></h2><p class="cj-specialist-sheet__kicker"></p><p class="cj-specialist-sheet__credentials"></p></div></div>
    <div class="cj-specialist-sheet__info" hidden></div><div class="cj-specialist-sheet__bio" hidden></div><button class="cj-specialist-sheet__cta" type="button">Quero me consultar</button>
    <div class="cj-specialist-request" hidden></div>
    <p class="cj-specialist-sheet__status" role="status" aria-live="polite" hidden></p>
  </div>`;
  document.body.appendChild(dialog);
  const q = sel => dialog.querySelector(sel);
  const status = q('.cj-specialist-sheet__status');
  const cta = q('.cj-specialist-sheet__cta');
  const close = q('.cj-specialist-sheet__close');
  const host = q('.cj-specialist-request');
  // Keep patient-entered values outside ordinary page selectors. No analytics events are emitted.
  const shadow = host.attachShadow({mode:'closed'});
  const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/cj-specialist-request.css?v=20261223b';
  shadow.appendChild(css);
  const form=document.createElement('form');
  form.autocomplete='on';
  form.innerHTML=`
    <fieldset><legend>Como prefere a consulta?</legend><div class="options">
      <label class="option"><input type="radio" name="modalidade" value="chat" required><span><strong>Chat</strong><small data-price="chat">R$ 119,90</small></span></label>
      <label class="option"><input type="radio" name="modalidade" value="video" required><span><strong>Vídeo + chat</strong><small data-price="video">R$ 199,90</small></span></label>
    </div></fieldset>
    <p class="note">O pagamento será solicitado somente após a confirmação do horário.</p>
    <label class="field">Nome completo<input name="nome" autocomplete="name" minlength="2" maxlength="120" required></label>
    <label class="field">E-mail (preferencial) ou telefone<input name="contato" type="text" placeholder="seu@email.com ou telefone com DDD" maxlength="160" required></label>
    <label class="field">Melhor período<select name="preferencia" required><option value="qualquer">Qualquer horário</option><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="noite">Noite</option></select></label>
    <label class="consent"><input type="checkbox" name="consentimento" required><span>Autorizo o contato da ConsultaJá24h para combinar o horário desta consulta. <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Política de privacidade</a>.</span></label>
    <button type="submit">Enviar solicitação</button>
    <p class="form-status" role="status" aria-live="polite" hidden></p>`;
  shadow.appendChild(form);
  const submit=form.querySelector('button[type=submit]');
  const feedback=form.querySelector('.form-status');
  const contact=form.elements.contato;
  let selected=null,lastTrigger=null,busy=false;
  // Only in this page's memory; preserve the key on retry, never persist contact details.
  const attempts=new Map();
  // A ficha nasce do card tocado e volta para ele ao fechar.
  function growFrom(el){
    const a=el.getBoundingClientRect(),b=dialog.getBoundingClientRect();
    dialog.style.setProperty('--from-x',Math.round(a.left+a.width/2-b.left)+'px');
    dialog.style.setProperty('--from-y',Math.round(a.top+a.height/2-b.top)+'px');
  }
  function hide(){
    if(!dialog.open||dialog.classList.contains('is-closing'))return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return}
    dialog.classList.add('is-closing');
    setTimeout(()=>{dialog.classList.remove('is-closing');if(dialog.open)dialog.close()},190);
  }
  function reset(){
    cta.hidden=false;host.hidden=true;form.reset();contact.setCustomValidity('');
    feedback.hidden=true;feedback.textContent='';status.hidden=true;status.textContent='';
  }
  const list=q('.cj-specialist-sheet__list'),back=q('.cj-specialist-sheet__back'),person=q('.cj-specialist-sheet__person');
  function pulso(){if(!dialog.open)return;const sh=q('.cj-specialist-sheet');sh.classList.remove('is-swap');void sh.offsetWidth;sh.classList.add('is-swap')}
  function showDoc(doc,fromList){
    reset();pulso();selected=doc.key;funil('medico',doc.key,(doc.name||'').slice(0,60).normalize('NFD').replace(/[^\w ]/g,'').trim().replace(/\s+/g,'-').toLowerCase());
    list.hidden=true;person.hidden=false;cta.hidden=false;back.hidden=!fromList;
    q('.cj-specialist-sheet__kicker').textContent=doc.specialty;
    q('.cj-specialist-sheet__name').textContent=doc.name;
    q('.cj-specialist-sheet__credentials').textContent=doc.credentials;
    // Modalities explicitly offered by the catalogue determine the request options.
    const offered=Array.isArray(doc.modalidades)&&doc.modalidades.length?doc.modalidades:null;
    const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
    form.querySelectorAll('[data-price]').forEach(el=>{
      const m=el.dataset.price;
      const modality=offered?.find(item=>item.id===m);
      const option=el.closest('label');
      option.hidden=!!offered&&!modality;
      option.style.display=option.hidden?'none':'';
      option.querySelector('input').disabled=option.hidden;
      el.textContent=(doc.prices&&doc.prices[m])||(Number.isInteger(modality?.valor_centavos)?money.format(modality.valor_centavos/100):(m==='chat'?'R$ 119,90':'R$ 199,90'));
    });
    q('.cj-specialist-sheet__avatar').replaceWith(avatar(doc,'cj-specialist-sheet__avatar'));
    q('.cj-specialist-sheet__titulo').hidden=true;
    const info=q('.cj-specialist-sheet__info'),pr=precoDe(doc),hs=doc.agendavel&&Array.isArray(doc.horarios)?doc.horarios.slice(0,3):[];
    info.replaceChildren();
    if(pr){const l=document.createElement('p');l.className='cj-specialist-sheet__preco';l.innerHTML='<span>Consulta por chat</span>';const v=document.createElement('b');v.textContent=pr;l.append(v);info.append(l)}
    if(hs.length){const w=document.createElement('div');w.className='cj-specialist-sheet__slots';const lb=document.createElement('span');lb.textContent='Próximos horários';w.append(lb);hs.forEach((h,i)=>{const c=document.createElement('span');c.className='cj-specialist-sheet__slot';c.style.setProperty('--i',i);c.textContent=proximo(h);w.append(c)});info.append(w)}
    info.hidden=!info.childElementCount;
    const bio=q('.cj-specialist-sheet__bio');bio.replaceChildren(...(doc.bio||'').split(/\n\n+/).filter(Boolean).map(t=>{const p=document.createElement('p');p.textContent=t;return p}));bio.hidden=!doc.bio;bio.classList.remove('is-open');
  }
  function showList(docs){
    reset();selected=null;q('.cj-specialist-sheet__bio').hidden=true;q('.cj-specialist-sheet__info').hidden=true;
    const ti=q('.cj-specialist-sheet__titulo');ti.textContent=areaName(docs[0])+' · '+docs.length+' especialistas';ti.hidden=false;person.hidden=true;cta.hidden=true;back.hidden=true;list.hidden=false;
    list.replaceChildren(...docs.map((d,i)=>{const r=row(d,doc=>showDoc(doc,true));r.style.setProperty('--i',i);return r}));pulso(list);
  }
  let listaAtual=[];
  function abrir(trigger,docs,doc){
    if(busy)return;lastTrigger=trigger;listaAtual=docs;
    if(doc||docs.length===1)showDoc(doc||docs[0],false);else showList(docs);
    if(!dialog.open){dialog.classList.remove('is-closing');dialog.showModal();growFrom(trigger)}
  }
  q('.cj-specialist-sheet__bio').addEventListener('click',e=>e.currentTarget.classList.add('is-open'));
  back.addEventListener('click',()=>{if(!busy)showList(listaAtual)});
  for(const button of buttons) {
    button.setAttribute('aria-controls',dialog.id);
    button.addEventListener('click',function () {
      const docs=DOCS.filter(d=>d.key===this.dataset.cjSpecialty);
      if(docs.length){funil('area',this.dataset.cjSpecialty);abrir(this,docs,null);}
    });
  }
  // "Ver todos": lista completa abaixo das especialidades, com filtro.
  if(areaList){
    const wrap=document.createElement('div');wrap.className='cj-all';
    const toggle=document.createElement('button');toggle.type='button';toggle.className='cj-all__toggle';toggle.setAttribute('aria-expanded','false');
    const stack=document.createElement('span');stack.className='cj-all__stack';
    DOCS.slice(0,5).forEach(d=>stack.append(avatar(d,'cj-all__mini')));
    const label=document.createElement('span');label.className='cj-all__label';label.textContent='Ver todos os especialistas';
    const count=document.createElement('span');count.className='cj-all__count';count.textContent=String(DOCS.length);
    toggle.append(stack,label,count);
    const panel=document.createElement('div');panel.className='cj-all__panel';panel.id='cj-all-panel';toggle.setAttribute('aria-controls',panel.id);
    const inner=document.createElement('div');inner.className='cj-all__inner';
    const chips=document.createElement('div');chips.className='cj-all__chips';chips.setAttribute('role','group');chips.setAttribute('aria-label','Filtrar por especialidade');
    const rows=document.createElement('div');rows.className='cj-all__rows';
    let filtro='todos';
    function render(){
      const docs=filtro==='todos'?DOCS:DOCS.filter(d=>d.key===filtro);
      rows.replaceChildren(...docs.map((d,i)=>{const r=row(d,(doc,el)=>abrir(el,[doc],doc));r.style.setProperty('--i',i);return r}));
      chips.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.f===filtro)));
    }
    [['todos','Todos'],...areas.entries()].forEach(([f,t])=>{const b=document.createElement('button');b.type='button';b.dataset.f=f;b.textContent=t;b.addEventListener('click',()=>{filtro=f;render()});chips.append(b)});
    inner.append(chips,rows);panel.append(inner);wrap.append(toggle,panel);areaList.after(wrap);render();
    toggle.addEventListener('click',()=>{const on=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(on));wrap.classList.toggle('is-open',on)});
  }
  close.addEventListener('click',()=>{if(!busy)hide()});
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)hide()});
  dialog.addEventListener('click',e=>{if(e.target===dialog&&!busy)hide()});
  dialog.addEventListener('close',()=>{reset();selected=null;if(lastTrigger)lastTrigger.focus()});
  cta.addEventListener('click',()=>{if(!selected||busy)return;funil('quero',selected);cta.hidden=true;host.hidden=false;form.querySelector('input').focus()});
  // Prevent sensitive form events from bubbling to page analytics handlers.
  for(const type of ['input','change','click','focusin'])host.addEventListener(type,e=>e.stopPropagation());
  contact.addEventListener('input',()=>contact.setCustomValidity(''));
  form.addEventListener('submit',async e=>{
    e.preventDefault();e.stopImmediatePropagation();
    if(!selected||busy||!form.reportValidity())return;
    const fields=Object.fromEntries(new FormData(form));
    const value=fields.contato.trim();
    const phone=value.replace(/\D/g,'');
    const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if(!(email.test(value)||(/^[+\d\s().-]+$/.test(value)&&/^(?:55)?\d{10,11}$/.test(phone)))){
      contact.setCustomValidity('Informe um telefone brasileiro com DDD ou um e-mail válido.');contact.reportValidity();return;
    }
    const details={especialidade:selected,modalidade:fields.modalidade,nome:fields.nome.trim(),contato:email.test(value)?value.toLowerCase():phone,preferencia:fields.preferencia,consentimento:true};
    const fingerprint=JSON.stringify(details);
    let id=attempts.get(fingerprint);
    if(!id){id=crypto.randomUUID();attempts.set(fingerprint,id)}
    const payload={...details,request_id:id};
    busy=true;close.disabled=true;submit.disabled=true;submit.textContent='Enviando…';feedback.hidden=true;
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
      const data=await response.json();
      if(!response.ok||data?.ok!==true||data?.id==null||data?.status!=='pendente')throw Error('request');
      attempts.delete(fingerprint);funil('enviou',selected);
      form.reset();host.hidden=true;
      status.textContent='Solicitação enviada. Aguarde nosso contato para confirmar o horário. Nenhuma cobrança foi realizada.';
      status.hidden=false;
    }catch(_){
      feedback.textContent='Não foi possível confirmar o envio. Tente novamente.';feedback.hidden=false;
    }finally{
      clearTimeout(timeout);busy=false;close.disabled=false;submit.disabled=false;submit.textContent='Enviar solicitação';
    }
  });
})();
