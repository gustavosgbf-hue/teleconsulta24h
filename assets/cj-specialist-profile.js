(function () {
  'use strict';
  const specialties = Object.freeze({endocrinologia:'Endocrinologia',ginecologia:'Ginecologia',psiquiatria:'Psiquiatria'});
  const endpoint = 'https://triagem-api.onrender.com/api/especialistas/solicitacoes';
  const catalogEndpoint = 'https://triagem-api.onrender.com/api/especialistas/v4/catalogo';
  const labels = {chat:'Chat',video:'Vídeo + chat'};
  const manualModes = [{id:'chat',valor_centavos:11990}];
  const price = cents => 'R$ ' + (cents / 100).toFixed(2).replace('.',',');
  const safeText = (v,max) => typeof v === 'string' ? v.trim().slice(0,max) : '';
  function parseCatalog(data){
    if(data?.ok!==true||!Array.isArray(data.especialistas))throw Error('catalog');
    const seen=new Set(),result=[];
    for(const doc of data.especialistas.slice(0,250)){
      if(!doc||!Number.isSafeInteger(doc.id)||doc.id<=0||seen.has(doc.id)||!Object.hasOwn(specialties,doc.especialidade))continue;
      const nome=safeText(doc.nome_exibicao,160),crm=safeText(doc.crm,30),uf=safeText(doc.uf,2).toUpperCase(),rqe=safeText(doc.rqe,30);
      if(!nome||!crm||!/^[A-Z]{2}$/.test(uf)||!rqe)continue;
      const photo=safeText(doc.foto_url,1500),match=/^https:\/\/arquivos\.consultaja24h\.com\.br\/especialistas\/(\d+)_\d+\.(jpg|jpeg|png|webp)$/i.exec(photo);
      const modes=[];
      for(const m of Array.isArray(doc.modalidades)?doc.modalidades:[]){
        if(!m||!Object.hasOwn(labels,m.id)||m.disponivel===false||(m.id==='video'&&data.video_liberado!==true)||!Number.isSafeInteger(m.valor_centavos)||m.valor_centavos<=0||modes.some(x=>x.id===m.id))continue;
        modes.push({id:m.id,valor_centavos:m.valor_centavos});
      }
      result.push({id:doc.id,specialty:doc.especialidade,name:nome,credentials:'CRM-'+uf+' '+crm+' · RQE '+rqe,bio:safeText(doc.bio,1200),photo:match&&Number(match[1])===doc.id?photo:'',modes});
      seen.add(doc.id);
    }
    return result;
  }
  const buttons = document.querySelectorAll('[data-cj-specialty]');
  if (!buttons.length) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'cj-specialist-profile';
  dialog.setAttribute('aria-labelledby','cj-specialist-profile-name');
  dialog.innerHTML = `<div class="cj-specialist-sheet">
    <div class="cj-specialist-sheet__header"><button class="cj-specialist-sheet__close" type="button" aria-label="Fechar perfil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <div class="cj-specialist-sheet__person"><div class="cj-specialist-sheet__avatar" aria-hidden="true"></div><div><h2 id="cj-specialist-profile-name" class="cj-specialist-sheet__name" tabindex="-1" autofocus></h2><p class="cj-specialist-sheet__kicker"></p><p class="cj-specialist-sheet__credentials"></p></div></div>
    <div class="cj-specialist-sheet__chooser" hidden></div><p class="cj-specialist-sheet__bio" hidden></p><button class="cj-specialist-sheet__cta" type="button">Quero me consultar</button>
    <div class="cj-specialist-request" hidden></div>
    <p class="cj-specialist-sheet__status" role="status" aria-live="polite" hidden></p>
  </div>`;
  document.body.appendChild(dialog);
  const q = sel => dialog.querySelector(sel);
  const status = q('.cj-specialist-sheet__status');
  const cta = q('.cj-specialist-sheet__cta');
  const close = q('.cj-specialist-sheet__close');
  const person = q('.cj-specialist-sheet__person');
  const chooser = q('.cj-specialist-sheet__chooser');
  const bio = q('.cj-specialist-sheet__bio');
  const host = q('.cj-specialist-request');
  // Keep patient-entered values outside ordinary page selectors. No analytics events are emitted.
  const shadow = host.attachShadow({mode:'closed'});
  const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/cj-specialist-request.css?v=20261223b';
  shadow.appendChild(css);
  const form=document.createElement('form');
  form.autocomplete='on';
  form.innerHTML=`
    <fieldset><legend>Como prefere a consulta?</legend><div class="options">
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
  let selected=null,selectedDoctor=null,modes=[],lastTrigger=null,busy=false,catalogSeq=0;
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
    selectedDoctor=null;modes=[];chooser.hidden=true;chooser.replaceChildren();person.hidden=false;
    bio.hidden=true;bio.textContent='';cta.hidden=true;cta.disabled=false;host.hidden=true;form.reset();contact.setCustomValidity('');
    feedback.hidden=true;feedback.textContent='';status.hidden=true;status.textContent='';
  }
  function setHeader(name,kicker,credentials,initials,doc){
    q('.cj-specialist-sheet__name').textContent=name;
    q('.cj-specialist-sheet__kicker').textContent=kicker;
    q('.cj-specialist-sheet__credentials').textContent=credentials;
    const avatar=q('.cj-specialist-sheet__avatar');avatar.hidden=!initials;avatar.style.display=initials?'grid':'none';avatar.style.borderRadius='15px';avatar.textContent=initials||'';
    if(doc?.photo){const img=new Image();img.alt='';img.onerror=()=>{};img.onload=()=>{if(selectedDoctor?.id===doc.id&&dialog.open)avatar.replaceChildren(img)};img.src=doc.photo}
  }
  function initials(name){return name.replace(/^dr(?:a)?\.?(?:\s+|$)/i,'').split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0].toUpperCase()).join('')}
  function modeOptions(available){
    const container=form.querySelector('.options');
    container.replaceChildren();
    for(const [index,m] of available.entries()){
      const label=document.createElement('label');label.className='option';
      const input=document.createElement('input');input.type='radio';input.name='modalidade';input.value=m.id;input.required=true;input.checked=index===0;
      const span=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');
      strong.textContent=labels[m.id];small.textContent=price(m.valor_centavos);
      span.append(strong,small);label.append(input,span);container.appendChild(label);
    }
  }
  function choose(doc){
    if(!selected||busy)return;
    reset();selectedDoctor=doc;modes=doc?doc.modes:manualModes;
    if(doc){
      setHeader(doc.name,specialties[selected],doc.credentials,initials(doc.name),doc);
      if(doc.bio){bio.textContent=doc.bio;bio.hidden=false;bio.style.cssText='font-size:.88rem;line-height:1.5;color:#426354;margin:0 0 14px;max-height:160px;overflow:auto'}
    }else{
      setHeader('Solicitação de consulta',specialties[selected],'','',null);
    }
    modeOptions(modes);
    cta.textContent='Quero me consultar';cta.hidden=false;cta.disabled=!modes.length;
    if(!modes.length){status.textContent='Nenhuma modalidade foi liberada para este profissional. Volte para solicitar por especialidade.';status.hidden=false}
    const back=document.createElement('button');back.type='button';back.textContent='Escolher outro profissional';back.style.cssText='display:block;margin:0 0 12px;padding:0;border:0;background:none;color:#246448;text-align:left;font:600 .85rem Outfit,Manrope,sans-serif;cursor:pointer;min-height:32px';
    back.addEventListener('click',()=>void loadCatalog());chooser.replaceChildren(back);chooser.hidden=false;
    q('.cj-specialist-sheet__name').focus();
  }
  function choiceButton(doc){
    const button=document.createElement('button');button.type='button';button.className='cj-specialist-sheet__person';
    button.style.cssText='width:100%;margin:0 0 9px;padding:10px;border:1px solid #d0e4d8;border-radius:14px;background:#fff;text-align:left;color:#10271d;cursor:pointer;box-sizing:border-box';
    const avatar=document.createElement('div');avatar.className='cj-specialist-sheet__avatar';avatar.style.cssText='width:46px;height:46px;flex:0 0 46px;border-radius:12px';avatar.textContent=initials(doc.name);avatar.setAttribute('aria-hidden','true');
    if(doc.photo){const img=new Image();img.alt='';img.onload=()=>avatar.replaceChildren(img);img.src=doc.photo;}
    const detail=document.createElement('div'),name=document.createElement('strong'),action=document.createElement('p');name.textContent=doc.name;name.style.cssText='font:600 .94rem Outfit,Manrope,sans-serif';action.className='cj-specialist-sheet__credentials';action.textContent='Ver perfil e modalidades';detail.append(name,action);button.append(avatar,detail);button.addEventListener('click',()=>choose(doc));return button;
  }
  async function loadCatalog(notice){
    if(!selected||busy)return;
    const key=selected,seq=++catalogSeq;
    reset();setHeader('Escolha seu profissional',specialties[key],'Consultando profissionais…','',null);
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
    let docs=[],failed=false;
    try{
      const r=await fetch(catalogEndpoint,{headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok)throw Error('catalog');
      docs=parseCatalog(await r.json()).filter(doc=>doc.specialty===key);
    }catch(_){failed=true}finally{clearTimeout(timeout)}
    if(!dialog.open||selected!==key||seq!==catalogSeq)return;
    q('.cj-specialist-sheet__credentials').textContent=failed?'Não foi possível atualizar os profissionais agora.':docs.length?'Selecione o profissional para ver os dados.':'Ainda não há profissionais disponíveis para escolha direta.';
    chooser.hidden=false;
    docs.forEach(doc=>chooser.appendChild(choiceButton(doc)));
    if(failed){const retry=document.createElement('button');retry.className='cj-specialist-sheet__cta';retry.type='button';retry.textContent='Tentar novamente';retry.style.marginBottom='10px';retry.addEventListener('click',()=>void loadCatalog());chooser.appendChild(retry)}
    const general=document.createElement('button');general.className='cj-specialist-sheet__cta';general.type='button';general.textContent='Solicitar consulta por especialidade';general.addEventListener('click',()=>choose(null));chooser.appendChild(general);
    if(notice){status.textContent=notice;status.hidden=false;}
  }
  for(const button of buttons) {
    button.setAttribute('aria-controls',dialog.id);
    button.addEventListener('click',function () {
      const key=this.dataset.cjSpecialty;
      if(!Object.hasOwn(specialties,key)||busy) return;
      reset();selected=key;lastTrigger=this;
      setHeader('Escolha seu profissional',specialties[key],'Consultando profissionais…','',null);
      if(!dialog.open){dialog.classList.remove('is-closing');dialog.showModal();growFrom(this)}
      void loadCatalog();
    });
  }
  close.addEventListener('click',()=>{if(!busy)hide()});
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)hide()});
  dialog.addEventListener('click',e=>{if(e.target===dialog&&!busy)hide()});
  dialog.addEventListener('close',()=>{++catalogSeq;reset();selected=null;if(lastTrigger)lastTrigger.focus()});
  cta.addEventListener('click',()=>{if(!selected||busy||!modes.length)return;cta.hidden=true;chooser.hidden=true;host.hidden=false;form.querySelector('input')?.focus()});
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
    if(!modes.some(m=>m.id===fields.modalidade))return;
    const details={especialidade:selected,...(selectedDoctor?{especialista_id:selectedDoctor.id}:{}),modalidade:fields.modalidade,nome:fields.nome.trim(),contato:email.test(value)?value.toLowerCase():phone,preferencia:fields.preferencia,consentimento:true};
    const fingerprint=JSON.stringify(details);
    let id=attempts.get(fingerprint);
    if(!id){id=crypto.randomUUID();attempts.set(fingerprint,id)}
    const payload={...details,request_id:id};
    busy=true;close.disabled=true;submit.disabled=true;submit.textContent='Enviando…';feedback.hidden=true;
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
      const data=await response.json();
      if(response.status===409&&data?.code==='ESPECIALISTA_INDISPONIVEL'){
        attempts.delete(fingerprint);
        busy=false;void loadCatalog('Este especialista não está disponível para novas solicitações. Escolha outro profissional ou solicite por especialidade.');return;
      }
      if(!response.ok||data?.ok!==true||data?.id!==id||data?.status!=='pendente')throw Error('request');
      attempts.delete(fingerprint);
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
