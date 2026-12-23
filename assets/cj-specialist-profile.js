(function () {
  'use strict';
  const doctors = Object.freeze({
    endocrinologia: { name: 'Dr. Jonathan Oliveira de Medeiros', specialty: 'Endocrinologia', credentials: 'CRM-RJ 1097270 · RQE 44825', initials: 'JM', crm: '1097270', rqe: '44825', uf: 'RJ' },
    psiquiatria: { name: 'Dr. Augusto Cézar de Carvalho Souza', specialty: 'Psiquiatria', credentials: 'CRM-MA 5409 · RQE 2351', initials: 'AS', crm: '5409', rqe: '2351', uf: 'MA' },
  });
  const base = 'https://triagem-api.onrender.com';
  const buttons = document.querySelectorAll('[data-cj-specialty]');
  if (!buttons.length) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'cj-specialist-profile';
  dialog.setAttribute('aria-labelledby','cj-specialist-profile-name');
  dialog.innerHTML = '<div class="cj-specialist-sheet"><div class="cj-specialist-sheet__header"><p class="cj-specialist-sheet__kicker"></p><button class="cj-specialist-sheet__close" type="button" aria-label="Fechar perfil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="cj-specialist-sheet__person"><div class="cj-specialist-sheet__avatar" aria-hidden="true"></div><div><h2 id="cj-specialist-profile-name" class="cj-specialist-sheet__name"></h2><p class="cj-specialist-sheet__credentials"></p></div></div><button class="cj-specialist-sheet__cta" type="button">Quero me consultar</button><p class="cj-specialist-sheet__status" role="status" aria-live="polite" hidden></p></div>';
  document.body.appendChild(dialog);
  const q = sel => dialog.querySelector(sel);
  const status = q('.cj-specialist-sheet__status');
  const cta = q('.cj-specialist-sheet__cta');
  let selected = null, lastTrigger = null, request = null;
  function reset(){
    if(request) request.abort();
    request=null; cta.disabled=false; cta.textContent='Quero me consultar';
    status.hidden=true; status.textContent='';
  }
  for(const button of buttons) {
    button.setAttribute('aria-controls',dialog.id);
    button.addEventListener('click',function () {
      const doc=doctors[this.dataset.cjSpecialty];
      if(!doc) return;
      reset(); selected=doc; lastTrigger=this;
      q('.cj-specialist-sheet__kicker').textContent=doc.specialty;
      q('.cj-specialist-sheet__name').textContent=doc.name;
      q('.cj-specialist-sheet__credentials').textContent=doc.credentials;
      q('.cj-specialist-sheet__avatar').textContent=doc.initials;
      if(!dialog.open) dialog.showModal();
    });
  }
  q('.cj-specialist-sheet__close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close()});
  dialog.addEventListener('close',()=>{reset();selected=null;if(lastTrigger)lastTrigger.focus()});
  const digits=v=>String(v??'').replace(/\D/g,'');
  function matches(row,doc){
    const c=digits(row.crm);
    return String(row.uf||'').toUpperCase()===doc.uf && digits(row.rqe)===doc.rqe
      && (c===doc.crm || (doc.uf==='RJ'&&c==='521097270'));
  }
  cta.addEventListener('click',async()=>{
    if(!selected||request) return;
    const doc=selected;
    const controller=new AbortController();request=controller;
    const timeout=setTimeout(()=>controller.abort(),9000);
    cta.disabled=true;cta.textContent='Consultando horários…';status.hidden=true;
    try{
      // Read-only, first-party public schedule. No patient details or payment.
      const r=await fetch(base+'/api/especialistas/'+encodeURIComponent(doc.specialty),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok) throw Error('availability');
      const data=await r.json();
      if(data.ok!==true||!Array.isArray(data.especialistas))throw Error('availability');
      const actual=data.especialistas.find(row=>matches(row,doc));
      const slots=Array.isArray(actual?.disponibilidade)?actual.disponibilidade.filter(s=>Date.parse(s)>Date.now()):[];
      if(!actual||data.em_breve||!slots.length) {
        status.textContent='Não há horários disponíveis neste momento.';
      } else {
        // No verified V4 booking destination yet: never fall back to legacy or charge a patient.
        status.textContent='Não foi possível liberar a consulta por aqui neste momento. Tente novamente mais tarde.';
      }
      if(request===controller&&dialog.open)status.hidden=false;
    }catch(e){
      if(request===controller&&dialog.open){
        status.textContent='Não foi possível consultar os horários agora. Tente novamente.';
        status.hidden=false;
      }
    }finally{
      clearTimeout(timeout);
      if(request===controller){request=null;cta.disabled=false;cta.textContent='Quero me consultar'}
    }
  });
})();
