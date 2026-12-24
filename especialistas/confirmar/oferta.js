(() => {
'use strict';
const API='https://triagem-api.onrender.com';
const $=id=>document.getElementById(id);
let token=location.hash.slice(1), state, busy=false, polling;
try{if(token){sessionStorage.setItem('cj24_oferta_token',token);history.replaceState(null,'',location.pathname+location.search);}else token=sessionStorage.getItem('cj24_oferta_token')||'';}catch{}
const status=t=>$('status').textContent=t;
const date=s=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',dateStyle:'long',timeStyle:'short'})+' (Brasília)';
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
const goodStripe=url=>{try{return new URL(url).protocol==='https:'&&new URL(url).hostname==='checkout.stripe.com';}catch{return false;}};
async function call(path,body){
 const r=await fetch(API+'/api/especialistas/v4/oferta/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.error||'Não foi possível consultar o horário.');return d;
}
function show(d){
 state=d.estado;$('details').hidden=false;$('doctor').textContent=d.profissional;$('slot').textContent=date(d.horario);$('value').textContent='Consulta por chat · '+money(d.valor_centavos);
 $('payment').hidden=d.estado!=='ofertada'&&!(d.estado==='aguardando_pagamento'&&!d.codigo);for(const button of $('payment').querySelectorAll('button'))button.hidden=d.estado==='aguardando_pagamento'?button.value!==d.metodo:!(d.metodos_disponiveis||[]).includes(button.value);$('pix').hidden=true;$('resume').hidden=true;$('portal').hidden=d.estado!=='confirmada';
 if(d.estado==='ofertada'){$('title').textContent='Confirme seu horário';status((d.metodos_disponiveis||[]).length?'Horário disponível. Inicie o pagamento até '+date(d.expira_em)+'.':'Pagamento temporariamente indisponível. Tente novamente.');}
 else if(d.estado==='confirmada'){$('title').textContent='Consulta confirmada';status('Recebemos seu pagamento. Acesse sua conta no horário marcado. Se for seu primeiro atendimento, confira o e-mail para criar a senha.');clearInterval(polling);}
 else if(d.estado==='aguardando_pagamento'){$('title').textContent='Aguardando pagamento';status('Seu horário está reservado enquanto o pagamento é processado.');if(d.metodo==='pix'&&d.codigo){$('pixCode').value=d.codigo;$('pix').hidden=false;}if(d.metodo==='cartao'&&goodStripe(d.codigo)){$('resume').hidden=false;$('resume').onclick=()=>location.assign(d.codigo);}}
 else if(d.estado==='reconciliar'){$('title').textContent='Pagamento em conferência';status('Não faça outro pagamento. Estamos verificando o status desta reserva.');}
 else {$('title').textContent='Horário indisponível';status('O prazo terminou ou o horário foi cancelado. Solicite uma nova disponibilidade.');clearInterval(polling);}
}
async function refresh(){if(!token||busy)return;busy=true;try{show(await call('consultar',{}));}catch(e){status(e.message);}finally{busy=false;}}
$('payment').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!['ofertada','aguardando_pagamento'].includes(state))return;busy=true;
 const buttons=[...$('payment').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 try{status('Preparando seu pagamento…');const d=await call('checkout',{metodo:e.submitter?.value,email:$('email').value,cpf:$('cpf').value});if(d.metodo==='cartao'&&goodStripe(d.codigo)){location.assign(d.codigo);return;}if(d.metodo==='pix'&&d.codigo){$('pixCode').value=d.codigo;$('pix').hidden=false;$('payment').hidden=true;state='aguardando_pagamento';$('title').textContent='Aguardando pagamento';status('Copie o Pix e aguarde a confirmação.');}}
 catch(e){status(e.message);}finally{buttons.forEach(b=>b.disabled=false);busy=false;}
});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('pixCode').value);$('copy').textContent='Código copiado';}catch{$('pixCode').select();}});
if(!token){$('title').textContent='Link de acesso necessário';status('Abra o link recebido pelo atendimento.');return;}
refresh();polling=setInterval(refresh,8000);
})();