(() => {
'use strict';
const API='https://triagem-api.onrender.com';
const $=id=>document.getElementById(id);
let token=location.hash.slice(1)||new URLSearchParams(location.search).get("t")||"", state, busy=false, polling;
try{if(token){sessionStorage.setItem('cj24_oferta_token',token);const q=new URLSearchParams(location.search);q.delete('t');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:''));}else token=sessionStorage.getItem('cj24_oferta_token')||'';}catch{}
const status=t=>$('status').textContent=t;
const date=s=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',dateStyle:'long',timeStyle:'short'})+' (Brasília)';
const TZ='America/Fortaleza';
const hora=t=>new Date(t).toLocaleTimeString('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'});
const diaRel=t=>{const k=new Date(t).toLocaleDateString('en-CA',{timeZone:TZ}),h=new Date().toLocaleDateString('en-CA',{timeZone:TZ}),d=Math.round((Date.parse(k)-Date.parse(h))/864e5);if(d===0)return 'Hoje';if(d===1)return 'Amanhã';const w=new Date(t).toLocaleDateString('pt-BR',{timeZone:TZ,weekday:'long'});return w.charAt(0).toUpperCase()+w.slice(1)};
const iniciais=n=>String(n||'').replace(/^Dr(a)?\.?\s*/i,'').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
let prazoAte=0;
const restante=()=>{const ms=Math.max(0,prazoAte-Date.now()),m=Math.floor(ms/6e4),sg=Math.floor(ms%6e4/1e3);return m+':'+String(sg).padStart(2,'0')};
setInterval(()=>{if(!prazoAte||$('prazo').hidden)return;$('prazoTempo').textContent=restante();$('prazo').classList.toggle('fim',prazoAte-Date.now()<120000);if(prazoAte<=Date.now())refresh()},1000);
function qr(texto){const box=$('pixQr');box.innerHTML='';if(typeof window.qrcode!=='function'||!texto)return;try{const q=qrcode(0,'M');q.addData(texto);q.make();box.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch{}}
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
const goodStripe=url=>{try{return new URL(url).protocol==='https:'&&new URL(url).hostname==='checkout.stripe.com';}catch{return false;}};
async function call(path,body){
 const r=await fetch(API+'/api/especialistas/v4/oferta/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.error||'Não foi possível consultar o horário.');return d;
}
function show(d){
 state=d.estado;$('details').hidden=false;$('doctor').textContent=d.profissional;$('avatar').textContent=iniciais(d.profissional);
 $('slot').textContent=diaRel(d.horario)+', '+hora(d.horario);$('slotFull').textContent=date(d.horario);$('value').textContent=money(d.valor_centavos);
 $('payment').hidden=d.estado!=='ofertada'&&!(d.estado==='aguardando_pagamento'&&!d.codigo);for(const button of $('payment').querySelectorAll('button'))button.hidden=d.estado==='aguardando_pagamento'?button.value!==d.metodo:!(d.metodos_disponiveis||[]).includes(button.value);$('pix').hidden=true;$('resume').hidden=true;$('portal').hidden=d.estado!=='confirmada';
 $('okIcon').hidden=d.estado!=='confirmada';$('selo').hidden=!['ofertada','aguardando_pagamento'].includes(d.estado);
 prazoAte=d.expira_em&&['ofertada','aguardando_pagamento'].includes(d.estado)?+new Date(d.expira_em):0;$('prazo').hidden=!prazoAte;if(prazoAte)$('prazoTempo').textContent=restante();
 if(d.estado==='ofertada'){$('title').textContent='Confirme seu horário';status((d.metodos_disponiveis||[]).length?'Preencha seus dados e escolha como pagar.':'Pagamento temporariamente indisponível. Tente de novo em alguns minutos.');}
 else if(d.estado==='confirmada'){$('title').textContent='Consulta confirmada';status('Recebemos seu pagamento. No horário marcado, entre em Minhas consultas. Se for seu primeiro atendimento, confira o e-mail para criar sua senha.');clearInterval(polling);}
 else if(d.estado==='aguardando_pagamento'){$('title').textContent='Aguardando pagamento';status('Seu horário continua reservado enquanto o pagamento é processado.');if(d.metodo==='pix'&&d.codigo){$('pixCode').value=d.codigo;qr(d.codigo);$('pix').hidden=false;}if(d.metodo==='cartao'&&goodStripe(d.codigo)){$('resume').hidden=false;$('resume').onclick=()=>location.assign(d.codigo);}}
 else if(d.estado==='reconciliar'){$('title').textContent='Pagamento em conferência';status('Não faça outro pagamento. Estamos verificando esta reserva e avisamos por e-mail.');}
 else {$('title').textContent='Horário indisponível';status('O prazo terminou ou o horário foi cancelado. Peça uma nova disponibilidade pela página de especialistas.');clearInterval(polling);$('details').hidden=true;}
}
async function refresh(){if(!token||busy)return;busy=true;try{show(await call('consultar',{}));}catch(e){status(e.message);}finally{busy=false;}}
$('payment').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!['ofertada','aguardando_pagamento'].includes(state))return;busy=true;
 const buttons=[...$('payment').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 try{status('Preparando seu pagamento…');const d=await call('checkout',{metodo:e.submitter?.value,email:$('email').value,cpf:$('cpf').value});if(d.metodo==='cartao'&&goodStripe(d.codigo)){location.assign(d.codigo);return;}if(d.metodo==='pix'&&d.codigo){$('pixCode').value=d.codigo;qr(d.codigo);$('pix').hidden=false;$('payment').hidden=true;state='aguardando_pagamento';$('title').textContent='Aguardando pagamento';status('Pague no app do seu banco. A confirmação chega sozinha aqui.');try{navigator.vibrate&&navigator.vibrate(8)}catch{}}}
 catch(e){status(e.message);}finally{buttons.forEach(b=>b.disabled=false);busy=false;}
});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('pixCode').value);$('copy').querySelector('span').textContent='Código copiado';}catch{$('pixCode').select();document.execCommand&&document.execCommand('copy');}});
$('cpf').addEventListener('input',e=>{const d=e.target.value.replace(/\D/g,'').slice(0,11);e.target.value=d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2')});
if(!token){$('title').textContent='Link de acesso necessário';status('Abra o link recebido pelo atendimento.');return;}
refresh();polling=setInterval(refresh,8000);
})();