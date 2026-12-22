'use strict';
const $=id=>document.getElementById(id);
let selected=null;
async function load(){
 $('history').hidden=true;$('preview').hidden=true;$('login').hidden=true;
 $('orders').replaceChildren();$('next').disabled=true;selected=null;
 const token=localStorage.getItem('cj_paciente_token');
 if(!token){$('login').hidden=false;$('status').textContent='';return;}
 $('status').textContent='Consultando seus pedidos…';
 try{
  const r=await fetch('https://triagem-api.onrender.com/api/paciente/smart-renewal/history',{headers:{Authorization:'Bearer '+token},cache:'no-store',referrerPolicy:'no-referrer'});
  if(r.status===401){$('login').hidden=false;throw Error('Sua sessão precisa ser renovada.');}
  if(!r.ok)throw Error('A recompra ainda não está disponível. Utilize o formulário atual.');
  const d=await r.json();
  if(!d.ok||!Array.isArray(d.pedidos))throw Error('Histórico indisponível.');
  if(!d.pedidos.length){$('status').textContent='Nenhum pedido elegível encontrado. Você pode iniciar uma nova renovação.';return;}
  for(const item of d.pedidos){
   const b=document.createElement('button');b.className='order';b.type='button';b.setAttribute('aria-pressed','false');
   b.textContent='Renovação digital · '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium'}).format(new Date(item.completed_at));
   b.addEventListener('click',()=>{selected=item.id;for(const x of $('orders').children)x.setAttribute('aria-pressed',String(x===b));$('next').disabled=false;});
   $('orders').append(b);
  }
  $('history').hidden=false;$('status').textContent='';
 }catch(e){$('status').textContent=e.message;}
}
$('reload').onclick=load;
$('next').onclick=()=>{if(selected===null)return;$('history').hidden=true;$('preview').hidden=false;};
$('back').onclick=()=>{$('preview').hidden=true;$('history').hidden=false;};
load();
