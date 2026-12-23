'use strict';
const API='https://triagem-api.onrender.com';
const $=id=>document.getElementById(id);
const sections=['unavailable','login','history','preview','attachments','payment','done'];
let selected=null,previousAvailable=false,orderId=null,priceCentavos=5990;
let poller=null,qrBlobUrl=null,embeddedCheckout=null,paymentMethod=null;
const token=()=>localStorage.getItem('cj_paciente_token')||'';
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
function show(name){for(const id of sections)$(id).hidden=id!==name;message('');}
function message(value){$('status').textContent=value||'';$('status').hidden=!value;}
function errorText(e){return e instanceof Error?e.message:'Não foi possível concluir esta etapa.';}
async function api(path,{method='GET',data,form}={}){
 const headers={Authorization:'Bearer '+token()};
 if(data)headers['Content-Type']='application/json';
 const res=await fetch(API+path,{method,headers,body:form||(data?JSON.stringify(data):undefined),cache:'no-store',referrerPolicy:'no-referrer'});
 const json=await res.json().catch(()=>({}));
 if(!res.ok||!json.ok)throw new Error(json.error||(res.status===401?'Sua sessão expirou. Entre novamente.':'Serviço temporariamente indisponível.'));
 return json;
}
function stopped(){if(poller){clearInterval(poller);poller=null;}if(qrBlobUrl){URL.revokeObjectURL(qrBlobUrl);qrBlobUrl=null;}}
async function init(){
 stopped();
 try{
  const response=await fetch(API+'/api/paciente/smart-renewal/availability',{cache:'no-store'});
  const available=await response.json();
  if(!response.ok||available.enabled!==true){show('unavailable');return;}
 }catch{show('unavailable');return;}
 if(!token()){show('login');return;}
 message('Localizando seu histórico…');
 try{
  const params=new URLSearchParams(location.search);
  if(params.get('stripe_return')==='1'&&params.get('session_id')){
   try{
    const result=await api('/api/renovacao/stripe/session-status?session_id='+encodeURIComponent(params.get('session_id')));
    if(result.paid){history.replaceState(null,'','/renovar/');show('done');return;}
   }catch{}
   history.replaceState(null,'','/renovar/');
  }
  const active=await api('/api/paciente/smart-renewal/active');
  if(active.pedido){
   const p=active.pedido;orderId=p.id;paymentMethod=p.pagamento_metodo||null;
   if(p.pagamento_status==='confirmado'){show('done');return;}
   if(p.pagamento_status==='pendente'){
    if(p.document_attached)await presentPayment();
    else show('attachments');
    return;
   }
  }
  await loadHistory();
 }catch(e){show('login');message(errorText(e));}
}
async function loadHistory(){
 message('Buscando pedidos anteriores…');
 const data=await api('/api/paciente/smart-renewal/history');
 priceCentavos=data.valorCentavos||5990;
 $('orders').replaceChildren();selected=null;$('next').disabled=true;
 if(!data.pedidos?.length){show('history');message('Não encontramos renovações elegíveis nesta conta. Use o formulário completo.');return;}
 for(const item of data.pedidos){
  const b=document.createElement('button');b.className='order';b.type='button';
  b.setAttribute('aria-pressed','false');
  const date=new Date(item.completed_at);
  b.textContent='Renovação digital · '+(Number.isNaN(date.getTime())?'Pedido anterior':date.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}));
  b.addEventListener('click',()=>{
   selected=item.id;
   for(const node of $('orders').children)node.setAttribute('aria-pressed',String(node===b));
   $('next').disabled=false;
  });
  $('orders').append(b);
 }
 show('history');
}
$('reload').addEventListener('click',init);
$('next').addEventListener('click',async()=>{
 if(!selected)return;
 $('next').disabled=true;message('Recuperando os dados do pedido…');
 try{
  const data=await api('/api/paciente/smart-renewal/history/'+encodeURIComponent(selected));
  const p=data.pedido;previousAvailable=Boolean(p.document_available);
  $('previous').textContent='Medicações registradas anteriormente: '+(p.medicacoes||'Não informado');
  $('document').textContent=previousAvailable?'A receita anterior enviada está disponível para reutilização, se você autorizar.':'Não encontramos uma receita anterior reutilizável neste pedido.';
  $('medicamentos').value=String(p.medicacoes||'');
  $('observacoes').value='';
  for(const input of $('clinicalForm').querySelectorAll('input[type=radio],input[type=checkbox]'))input.checked=false;
  updateReuse();show('preview');
 }catch(e){message(errorText(e));}finally{$('next').disabled=false;}
});
function checked(name){return document.querySelector('input[name="'+name+'"]:checked')?.value||null;}
function updateReuse(){
 const changed=checked('change')==='yes',health=checked('health')==='yes';
 const available=previousAvailable&&!changed&&!health;
 $('reuseBox').hidden=!available;
 if(!available)$('reuse').checked=false;
}
document.querySelectorAll('input[name="change"],input[name="health"]').forEach(x=>x.addEventListener('change',updateReuse));
$('back').addEventListener('click',()=>{previousAvailable=false;$('medicamentos').value='';$('observacoes').value='';show('history');});
$('clinicalForm').addEventListener('submit',async(e)=>{
 e.preventDefault();
 const change=checked('change'),health=checked('health'),meds=$('medicamentos').value.trim(),details=$('observacoes').value.trim();
 if(!change||!health){message('Responda às duas perguntas sobre seu tratamento.');return;}
 if(meds.length<3){message('Confira os medicamentos, as doses e a posologia.');return;}
 if((change==='yes'||health==='yes')&&details.length<5){message('Descreva as alterações para o médico.');return;}
 if(!$('ack').checked){message('Confirme a declaração de avaliação médica antes de continuar.');return;}
 const button=$('create');button.disabled=true;message('Registrando sua nova solicitação…');
 try{
  const d=await api('/api/paciente/smart-renewal/draft',{method:'POST',data:{
   sourceId:selected,changed:change==='yes',healthChanged:health==='yes',
   medicamentos:meds,observacoes:details,reuseDocument:previousAvailable&&$('reuse').checked,agreeEvaluation:true
  }});
  orderId=d.atendimentoId;priceCentavos=d.valorCentavos||priceCentavos;paymentMethod=null;
  if(d.requiresUpload)show('attachments');else await presentPayment();
 }catch(err){message(errorText(err));}finally{button.disabled=false;}
});
$('upload').addEventListener('click',async()=>{
 const file=$('file').files?.[0];
 if(!file||file.size>10*1024*1024||file.size===0){message('Selecione um documento de até 10 MB.');return;}
 if(!/\.(pdf|jpg|jpeg|png|webp)$/i.test(file.name)){message('Use PDF, JPG, PNG ou WebP.');return;}
 const b=$('upload');b.disabled=true;message('Enviando documento de forma segura…');
 try{
  const form=new FormData();form.append('atendimentoId',String(orderId));form.append('arquivo',file);
  await api('/api/paciente/smart-renewal/upload-anexo',{method:'POST',form});
  $('file').value='';await presentPayment();
 }catch(e){message(errorText(e));}finally{b.disabled=false;}
});
async function presentPayment(){
 show('payment');
 $('price').textContent=money(priceCentavos);
 $('pixButton').disabled=paymentMethod==='cartao';
 $('cardButton').disabled=paymentMethod==='pix';
 $('payInfo').textContent=paymentMethod?'Retomando o pagamento iniciado anteriormente.':'O pagamento será criado somente após sua escolha.';
 if(paymentMethod==='pix')await payPix();
 if(paymentMethod==='cartao')await payCard();
}
async function paymentStatus(){
 if(!orderId)return false;
 const result=await api('/api/renovacao/'+encodeURIComponent(orderId)+'/status');
 if(result.pagamento_status==='confirmado'){stopped();if(embeddedCheckout){try{embeddedCheckout.destroy();}catch{}embeddedCheckout=null;}show('done');return true;}
 return false;
}
function polling(){
 if(poller)clearInterval(poller);
 let attempts=0;
 poller=setInterval(async()=>{
  attempts++;
  if(attempts>120){clearInterval(poller);poller=null;$('payInfo').textContent='Ainda sem confirmação. Você pode acompanhar em Minha Conta.';return;}
  try{await paymentStatus();}catch{}
 },5000);
}
async function qrImage(){
 if(qrBlobUrl)URL.revokeObjectURL(qrBlobUrl);
 const r=await fetch(API+'/api/paciente/smart-renewal/'+encodeURIComponent(orderId)+'/pix-qr',{headers:{Authorization:'Bearer '+token()},cache:'no-store'});
 if(!r.ok)throw Error('QR indisponível. Utilize o Pix copia e cola.');
 qrBlobUrl=URL.createObjectURL(await r.blob());
 $('qr').src=qrBlobUrl;$('qr').hidden=false;
}
async function payPix(){
 if(!orderId)return;
 $('pixButton').disabled=true;$('cardButton').disabled=true;
 $('payInfo').textContent='Preparando Pix…';
 try{
  const d=await api('/api/renovacao/pagbank/order',{method:'POST',data:{atendimentoId:orderId}});
  paymentMethod='pix';
  $('pixCode').value=d.qr_code_text||'';
  $('pixArea').hidden=false;$('stripeArea').hidden=true;
  await qrImage().catch(()=>{$('qr').hidden=true;});
  $('payInfo').textContent='Pix gerado. Aguardando confirmação automática do pagamento.';
  polling();
 }catch(e){$('payInfo').textContent=errorText(e);$('pixButton').disabled=false;if(!paymentMethod)$('cardButton').disabled=false;}
}
$('pixButton').addEventListener('click',payPix);
$('copyPix').addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText($('pixCode').value);$('copyPix').textContent='Código copiado ✓';}
 catch{$('pixCode').focus();$('pixCode').select();$('copyPix').textContent='Selecione e copie o código';}
});
async function loadStripe(){
 if(typeof Stripe==='function')return;
 await new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://js.stripe.com/v3/';s.async=true;
  s.onload=resolve;s.onerror=()=>reject(Error('Não foi possível abrir o pagamento com cartão.'));document.head.append(s);
 });
}
async function payCard(){
 if(!orderId)return;
 $('cardButton').disabled=true;$('pixButton').disabled=true;
 $('payInfo').textContent='Abrindo o checkout seguro…';
 try{
  await loadStripe();
  const configResp=await fetch(API+'/api/stripe/config',{cache:'no-store'});
  const config=await configResp.json();
  if(!config.enabled||!config.publishableKey)throw Error('Pagamento por cartão indisponível.');
  const d=await api('/api/renovacao/stripe/checkout-session',{method:'POST',data:{atendimentoId:orderId}});
  if(!d.clientSecret)throw Error('Não foi possível iniciar o cartão.');
  paymentMethod='cartao';
  if(embeddedCheckout){try{embeddedCheckout.destroy();}catch{}}
  embeddedCheckout=await Stripe(config.publishableKey).initEmbeddedCheckout({
   clientSecret:d.clientSecret,
   onComplete:async()=>{
    try{
     await api('/api/renovacao/stripe/session-status?session_id='+encodeURIComponent(d.sessionId));
     if(!await paymentStatus()){$('payInfo').textContent='Pagamento em confirmação. Consulte seu histórico.';}
    }catch{$('payInfo').textContent='Confirmação em andamento. Consulte seu histórico.';}
   }
  });
  $('stripeArea').replaceChildren();$('stripeArea').hidden=false;$('pixArea').hidden=true;
  embeddedCheckout.mount('#stripeArea');
  $('payInfo').textContent='Confira o valor e finalize o pagamento no ambiente Stripe.';
  polling();
 }catch(e){$('payInfo').textContent=errorText(e);$('cardButton').disabled=false;if(!paymentMethod)$('pixButton').disabled=false;}
}
$('cardButton').addEventListener('click',payCard);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&orderId&&$('payment').hidden===false)paymentStatus().catch(()=>{});});
init();