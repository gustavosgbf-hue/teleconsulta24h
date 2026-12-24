(function () {
  'use strict';
  const doctors = Object.freeze({
    endocrinologia: [ { name: 'Dra. Mariana J. Franco', specialty: 'Endocrinologia', credentials: 'CRM-SP 236748 · RQE 136829', initials: 'MF', photo: 'https://arquivos.consultaja24h.com.br/especialistas/11_1774627222500.jpg', prices: { chat: 'R$ 250,00', video: 'R$ 270,00' } }, { name: 'Dr. Jonathan Oliveira de Medeiros', specialty: 'Endocrinologia', credentials: 'CRM-RJ 1097270 · RQE 44825', initials: 'JM' } ],
    ginecologia: { name: 'Dra. Margareth Menezes Siqueira', specialty: 'Ginecologia e Obstetrícia', credentials: 'CRM-SP 55650 · RQE 138824', initials: 'MS' },
    psiquiatria: { name: 'Dr. Augusto Cézar de Carvalho Souza', specialty: 'Psiquiatria', credentials: 'CRM-MA 5409 · RQE 2351', initials: 'AS', photo: '/assets/especialistas/augusto.jpg' },
  });
  const endpoint = 'https://triagem-api.onrender.com/api/especialistas/solicitacoes';
  const buttons = document.querySelectorAll('[data-cj-specialty]');
  if (!buttons.length) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'cj-specialist-profile';
  dialog.setAttribute('aria-labelledby','cj-specialist-profile-name');
  dialog.innerHTML = `<div class="cj-specialist-sheet">
    <div class="cj-specialist-sheet__header"><button class="cj-specialist-sheet__close" type="button" aria-label="Fechar perfil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
    <div class="cj-specialist-sheet__picker" role="tablist" hidden></div><div class="cj-specialist-sheet__person"><div class="cj-specialist-sheet__avatar" aria-hidden="true"></div><div><h2 id="cj-specialist-profile-name" class="cj-specialist-sheet__name" tabindex="-1" autofocus></h2><p class="cj-specialist-sheet__kicker"></p><p class="cj-specialist-sheet__credentials"></p></div></div>
    <button class="cj-specialist-sheet__cta" type="button">Quero me consultar</button>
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
  for(const button of buttons) {
    button.setAttribute('aria-controls',dialog.id);
    button.addEventListener('click',function () {
      const key=this.dataset.cjSpecialty;const entry=doctors[key];
      if(!entry||busy) return;
      const list=Array.isArray(entry)?entry:[entry];
      reset();selected=key;lastTrigger=this;
      const picker=q('.cj-specialist-sheet__picker');picker.replaceChildren();picker.hidden=list.length<2;
      const show=(doc,idx)=>{
        picker.querySelectorAll('button').forEach((b,k)=>b.setAttribute('aria-selected',String(k===idx)));
        q('.cj-specialist-sheet__kicker').textContent=doc.specialty;
        q('.cj-specialist-sheet__name').textContent=doc.name;
        dialog.querySelectorAll('[data-price]').forEach(el=>{const m=el.getAttribute('data-price');el.textContent=(doc.prices&&doc.prices[m])||(m==='chat'?'R$ 119,90':'R$ 199,90')});
        q('.cj-specialist-sheet__credentials').textContent=doc.credentials;
        const avatar=q('.cj-specialist-sheet__avatar');avatar.textContent=doc.initials;
        if(doc.photo){const img=new Image();img.alt='';img.onload=()=>{if(selected===key&&q('.cj-specialist-sheet__name').textContent===doc.name)avatar.replaceChildren(img)};img.src=doc.photo}
      };
      if(list.length>1)list.forEach((doc,idx)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.textContent=doc.name.replace(/^(Dra?\.)\s+(\S+).*$/,'$1 $2');b.addEventListener('click',()=>{if(!busy)show(doc,idx)});picker.appendChild(b)});
      show(list[0],0);
      if(!dialog.open){dialog.classList.remove('is-closing');dialog.showModal();growFrom(this)}
    });
  }
  close.addEventListener('click',()=>{if(!busy)hide()});
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)hide()});
  dialog.addEventListener('click',e=>{if(e.target===dialog&&!busy)hide()});
  dialog.addEventListener('close',()=>{reset();selected=null;if(lastTrigger)lastTrigger.focus()});
  cta.addEventListener('click',()=>{if(!selected||busy)return;cta.hidden=true;host.hidden=false;form.querySelector('input').focus()});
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
