/* Landing /especialistas/: vitrine, filtros, perfil, horário real, reserva e checkout V4.
   Fonte única: a API (vitrine, agenda, solicitações e oferta). Nada de médico, preço ou horário fixo aqui.
   Privacidade: nenhuma chamada a Google, Meta ou outra plataforma de anúncio. Especialidade é dado de saúde;
   o funil anônimo vai só para o nosso servidor. */
(function(){
'use strict';
const API='https://triagem-api.onrender.com';
const TZ='America/Sao_Paulo';
const $=s=>document.querySelector(s);
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v);}for(const c of kids.flat()){if(c==null||c===false)continue;n.append(c.nodeType?c:document.createTextNode(String(c)));}return n;};
const svg=(d,w=2)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width',w);s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');s.innerHTML=d;return s;};
const BRL=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const reais=c=>BRL.format(c/100).replace(/\u00a0/g,' ');
const AREAS={endocrinologia:'Endocrinologia',psiquiatria:'Psiquiatria',ginecologia:'Ginecologia',ortopedia:'Ortopedia','cirurgia-geral':'Cirurgia Geral'};
const TITULOS={psiquiatria:['Psiquiatra por chat, com horário marcado','Veja os psiquiatras disponíveis, o preço de cada um e os horários abertos. Você escolhe, paga por Pix ou cartão e conversa com o especialista no dia marcado, sem instalar nada.']};
const MIN=60000, ANTECEDENCIA=40*MIN;

/* ── utilidades ─────────────────────────────────────────────── */
const PEQ=new Set(['de','da','do','das','dos','e']);
function nomeBonito(n){
  let s=String(n||'').replace(/\s+/g,' ').trim().replace(/^(dra?)\s*\.?\s*/i,(m,t)=>t.charAt(0).toUpperCase()+t.slice(1).toLowerCase()+'. ');
  return s.split(' ').map((w,i)=>i&&PEQ.has(w.toLowerCase())?w.toLowerCase():/^[a-zà-ú]/.test(w)?w.charAt(0).toUpperCase()+w.slice(1):w).join(' ').trim();
}
const areaDe=d=>d.area||AREAS[d.key]||d.key.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());
const precoCentavos=s=>{const n=Number(String(s||'').replace(/[^\d,]/g,'').replace(',','.'));return Number.isFinite(n)&&n>0?Math.round(n*100):null;};
function precos(d){
  const out={};
  if(Array.isArray(d.modalidades))for(const m of d.modalidades)if(Number.isSafeInteger(m.valor_centavos)&&m.valor_centavos>0)out[m.id]=m.valor_centavos;
  // Quem agenda direto só oferece o que o backend libera (modalidades). Os demais mostram o preço informado no perfil.
  if(!d.agendavel)for(const k of ['chat','video'])if(!out[k]&&d.prices&&d.prices[k]){const c=precoCentavos(d.prices[k]);if(c)out[k]=c;}
  return out;
}
const proximos=d=>(Array.isArray(d.horarios)?d.horarios:[]).filter(x=>Date.parse(x)>Date.now()+ANTECEDENCIA).sort();
const fmtDia=iso=>{const d=new Date(iso),hoje=new Date(),am=new Date(Date.now()+864e5);const k=x=>x.toLocaleDateString('pt-BR',{timeZone:TZ});return k(d)===k(hoje)?'hoje':k(d)===k(am)?'amanhã':d.toLocaleDateString('pt-BR',{timeZone:TZ,weekday:'short',day:'2-digit',month:'2-digit'}).replace('.','');};
const fmtHora=iso=>new Date(iso).toLocaleTimeString('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit'}).replace(':00','h').replace(/^(\d\d):(\d\d)$/,'$1h$2');
const chaveDia=iso=>new Date(iso).toLocaleDateString('en-CA',{timeZone:TZ});
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
async function api(path,opt={}){
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),opt.timeout||15000);
  try{
    const r=await fetch(API+path,{method:opt.body?'POST':'GET',headers:opt.body?{'Content-Type':'application/json'}:undefined,body:opt.body?JSON.stringify(opt.body):undefined,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:ctl.signal});
    let d={};try{d=await r.json();}catch(_){}
    return {status:r.status,ok:r.ok&&d.ok===true,d};
  }catch(_){return {status:0,ok:false,d:{}};}
  finally{clearTimeout(t);}
}

/* ── funil anônimo (só no nosso servidor) ───────────────────── */
const sessao=(()=>{try{let v=sessionStorage.getItem('cj24_funil');if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);sessionStorage.setItem('cj24_funil',v);}return v;}catch(_){return 'x'+Math.random().toString(36).slice(2);}})();
const origem=(()=>{try{const q=new URLSearchParams(location.search);return q.get('gclid')||q.get('gbraid')||q.get('wbraid')?'google_ads':q.get('fbclid')?'meta':(q.get('utm_source')||'direto');}catch(_){return '';}})();
// Clique do anúncio (gclid/gbraid/wbraid): guardado só nesta aba e enviado ao nosso servidor depois do pedido.
// Nenhuma tag do Google/Meta nesta página; o servidor informa só "consulta paga + valor".
const clique=(()=>{const k='cj24_clique';try{const q=new URLSearchParams(location.search),o={};for(const n of ['gclid','gbraid','wbraid']){const v=q.get(n);if(v&&/^[A-Za-z0-9_-]{10,200}$/.test(v))o[n]=v;}
  if(Object.keys(o).length){sessionStorage.setItem(k,JSON.stringify(o));return o;}return JSON.parse(sessionStorage.getItem(k)||'null');}catch(_){return null;}})();
function atribuir(requestId){
  if(!clique||!requestId)return;
  try{const body=JSON.stringify({request_id:requestId,...clique}),url=API+'/api/especialistas/atribuicao';
    if(!(navigator.sendBeacon&&navigator.sendBeacon(url,new Blob([body],{type:'text/plain'}))))fetch(url,{method:'POST',body,headers:{'Content-Type':'text/plain'},keepalive:true,credentials:'omit'}).catch(()=>{});}catch(_){}
}
const slugMed=d=>(d.name||'').normalize('NFD').replace(/[^\w ]/g,'').trim().replace(/\s+/g,'-').toLowerCase().slice(0,60);
function funil(etapa,area,medico){
  try{const body=JSON.stringify({etapa,s:sessao,area,medico,pagina:'especialistas',origem});
    if(!(navigator.sendBeacon&&navigator.sendBeacon(API+'/api/especialistas/funil',new Blob([body],{type:'text/plain'}))))fetch(API+'/api/especialistas/funil',{method:'POST',body,headers:{'Content-Type':'text/plain'},keepalive:true,credentials:'omit'}).catch(()=>{});}catch(_){}
}

/* ── estado ─────────────────────────────────────────────────── */
const params=new URLSearchParams(location.search);
const st={docs:[],area:(params.get('especialidade')||'').toLowerCase().replace(/[^a-z-]/g,'')||'todas',modo:'todos',soHorario:false};
const grade=$('#grade'),resumo=$('#resumo');

function ordenar(docs){
  return docs.map((d,i)=>({d,i,p:proximos(d)[0]})).sort((a,b)=>{
    const ra=a.p?0:a.d.agendavel?1:2, rb=b.p?0:b.d.agendavel?1:2;
    if(ra!==rb)return ra-rb;
    if(a.p&&b.p&&a.p!==b.p)return a.p<b.p?-1:1;
    return a.i-b.i;
  }).map(x=>x.d);
}
function filtrados(){
  return ordenar(st.docs.filter(d=>(st.area==='todas'||d.key===st.area)&&(st.modo==='todos'||Object.keys(precos(d)).includes(st.modo)||(d.modalidades||[]).some(m=>m.id===st.modo))&&(!st.soHorario||proximos(d).length)));
}
function sincronizarUrl(){
  try{const q=new URLSearchParams(location.search);if(st.area==='todas')q.delete('especialidade');else q.set('especialidade',st.area);const s=q.toString();history.replaceState(null,'',location.pathname+(s?'?'+s:'')+location.hash);}catch(_){}
}
function tituloHero(){
  const t=TITULOS[st.area];if(!t)return;
  $('[data-titulo]').textContent=t[0];$('[data-sub]').textContent=t[1];
  document.title=(AREAS[st.area]||'Especialistas')+' online por chat | ConsultaJá24h';
}

/* ── filtros ────────────────────────────────────────────────── */
function desenharFiltros(){
  const box=$('#fEsp');box.textContent='';
  const areas=new Map();for(const d of st.docs){const k=d.key;areas.set(k,(areas.get(k)||{nome:areaDe(d),n:0}));areas.get(k).n++;}
  if(st.area!=='todas'&&!areas.has(st.area))st.area='todas';
  const lista=[['todas',{nome:'Todas',n:st.docs.length}],...[...areas].sort((a,b)=>a[0]==='psiquiatria'?-1:b[0]==='psiquiatria'?1:a[1].nome.localeCompare(b[1].nome,'pt-BR'))];
  for(const [k,v] of lista){
    box.append(el('button',{class:'chip',type:'button','aria-pressed':String(st.area===k),onclick:()=>{st.area=k;if(k!=='todas')funil('area',k);sincronizarUrl();desenharFiltros();desenharLista();}},v.nome,el('span',{class:'n',text:v.n})));
  }
  const modos=new Set();for(const d of st.docs)if(st.area==='todas'||d.key===st.area)for(const m of Object.keys(precos(d)))modos.add(m);
  if(st.modo!=='todos'&&!modos.has(st.modo))st.modo='todos';
  const seg=$('#fModo');seg.textContent='';
  if(modos.size>1){
    seg.hidden=false;
    for(const [k,n] of [['todos','Chat ou vídeo'],['chat','Chat'],['video','Vídeo']])if(k==='todos'||modos.has(k))
      seg.append(el('button',{type:'button','aria-pressed':String(st.modo===k),onclick:()=>{st.modo=k;desenharFiltros();desenharLista();}},n));
  }else seg.hidden=true;
}
$('#fHorario').addEventListener('change',e=>{st.soHorario=e.target.checked;desenharLista();});
const filtrosBox=$('#filtros');
new IntersectionObserver(([e])=>filtrosBox.classList.toggle('colado',e.intersectionRatio<1),{threshold:[1],rootMargin:'-1px 0px 0px 0px'}).observe(filtrosBox);

/* ── cards ──────────────────────────────────────────────────── */
const iniciais=d=>{const i=String(d.initials||'');if(/^[A-ZÀ-Ú]{1,3}$/.test(i))return i;return nomeBonito(d.name).replace(/^Dra?\.\s*/,'').split(' ').filter(w=>!PEQ.has(w.toLowerCase())).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();};
function foto(d,cls='foto'){
  const box=el('div',{class:cls,'aria-hidden':'true'});
  if(d.photo){const img=el('img',{src:d.photo,alt:'',loading:'lazy',decoding:'async',width:'78',height:'78'});img.onerror=()=>{img.remove();box.textContent=iniciais(d);};box.append(img);}
  else box.textContent=iniciais(d);
  return box;
}
function linhaPreco(d){
  const p=precos(d),vals=Object.values(p);
  if(!vals.length)return el('div',{class:'preco'},el('small',{text:'Valor'}),el('strong',{text:'Informado no contato'}));
  const min=Math.min(...vals);
  return el('div',{class:'preco'},el('small',{text:vals.length>1?'A partir de':(p.chat?'Consulta por chat':'Consulta por vídeo')}),el('strong',{text:reais(min)}));
}
function linhaDispo(d){
  const p=proximos(d)[0];
  if(p)return el('span',{class:'dispo aberto'},el('span',{class:'ponto','aria-hidden':'true'}),'Próximo: '+fmtDia(p)+', '+fmtHora(p));
  return el('span',{class:'dispo pedir'},'Solicitar disponibilidade');
}
function desenharLista(){
  const lista=filtrados();grade.textContent='';
  const abertos=lista.filter(d=>proximos(d).length).length;
  resumo.textContent=lista.length?(lista.length===1?'1 especialista':lista.length+' especialistas')+(abertos?', '+(abertos===1?'1 com horário aberto':abertos+' com horário aberto'):''):'';
  if(!lista.length){
    grade.append(el('div',{class:'vazio'},el('p',{text:st.soHorario?'Nenhum especialista com horário aberto neste filtro agora.':'Nenhum especialista neste filtro.'}),el('button',{class:'cta',type:'button',onclick:()=>{st.soHorario=false;$('#fHorario').checked=false;st.area='todas';st.modo='todos';sincronizarUrl();desenharFiltros();desenharLista();}},'Ver todos')));
    return;
  }
  lista.forEach((d,i)=>{
    const card=el('button',{class:'card',type:'button',style:'animation-delay:'+Math.min(i*45,360)+'ms','aria-label':'Ver perfil de '+nomeBonito(d.name)+', '+d.specialty,onclick:()=>abrirPerfil(d,card)},
      el('div',{class:'pessoa'},foto(d),el('div',{},el('p',{class:'nome',text:nomeBonito(d.name)}),el('p',{class:'esp',text:d.specialty}),el('p',{class:'cred',text:d.credentials}))),
      el('div',{class:'card-pe'},linhaPreco(d),linhaDispo(d)));
    grade.append(card);
  });
}

/* ── perfil expandido ───────────────────────────────────────── */
const painel=$('#painel'),folha=$('#folha'),corpo=$('#pCorpo');
let origemFoco=null,atual=null;
function abrirPerfil(d,deOnde){
  atual={d,modo:null,horario:null,agenda:null,reqId:uuid(),busy:false};origemFoco=deOnde||document.activeElement;
  funil('medico',d.key,slugMed(d));
  corpo.textContent='';
  const bio=d.bio||d.micro||'';
  const bioEl=bio?el('p',{class:'bio'+(bio.length>260?' curta':''),text:bio}):null;
  corpo.append(el('section',{class:'bloco'},
    el('div',{class:'perfil-cab'},foto(d),el('div',{},el('h2',{class:'nome',id:'pNome',text:nomeBonito(d.name)}),el('p',{class:'esp',text:d.specialty}),el('p',{class:'cred',text:d.credentials}),
      d.agendavel?el('span',{class:'selo'},svg('<path d="m5 12.5 4.5 4.5L19 7"/>',2.4),'Registro conferido no CFM'):null)),
    bioEl,bioEl&&bio.length>260?el('button',{class:'mais',type:'button',onclick:e=>{bioEl.classList.toggle('curta');e.target.textContent=bioEl.classList.contains('curta')?'Ler mais':'Ler menos';}},'Ler mais'):null));
  const fluxo=el('div',{id:'fluxo'});corpo.append(fluxo);
  painel.hidden=false;document.documentElement.style.overflow='hidden';
  requestAnimationFrame(()=>folha.focus());
  if(d.agendavel&&Number.isInteger(d.id))carregarAgenda(fluxo);
  else desenharPedido(fluxo,'sem_agenda');
}
function fecharPerfil(){painel.hidden=true;document.documentElement.style.overflow='';atual=null;if(origemFoco&&origemFoco.focus)origemFoco.focus();}
painel.addEventListener('click',e=>{if(e.target.closest('[data-fechar]'))fecharPerfil();});
document.addEventListener('keydown',e=>{
  if(painel.hidden)return;
  if(e.key==='Escape'){e.preventDefault();fecharPerfil();}
  if(e.key==='Tab'){const f=[...folha.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!f.length)return;const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}
});

async function carregarAgenda(fluxo){
  fluxo.textContent='';fluxo.append(el('section',{class:'bloco'},el('p',{class:'nota',text:'Carregando horários…'})));
  const d=atual.d,r=await api('/api/especialistas/v4/agenda/'+d.id);
  if(!atual||atual.d!==d)return;
  if(!r.ok){desenharPedido(fluxo,r.status===404?'sem_reserva':'erro');return;}
  const horas=(r.d.horarios||[]).filter(x=>Date.parse(x)>Date.now()+ANTECEDENCIA);
  atual.agenda={valor:r.d.valor_centavos,modalidade:r.d.modalidade||'chat',horarios:horas,metodos:r.d.metodos_disponiveis||[]};
  if(!horas.length||!Number.isSafeInteger(r.d.valor_centavos)){desenharPedido(fluxo,'sem_horario');return;}
  desenharReserva(fluxo);
}

function blocoModos(opcoes,onPick){
  // opcoes: [{id,nome,desc,valor}]
  const box=el('div',{class:'modos',role:'radiogroup','aria-label':'Modalidade'});
  for(const o of opcoes){
    const inp=el('input',{type:'radio',name:'modo',value:o.id,checked:opcoes.length===1||atual.modo===o.id,onchange:()=>{atual.modo=o.id;onPick&&onPick(o);}});
    box.append(el('label',{class:'modo'},inp,el('span',{},el('b',{text:o.nome}),el('small',{text:o.desc})),o.valor?el('span',{class:'v',text:reais(o.valor)}):null));
  }
  if(opcoes.length===1)atual.modo=opcoes[0].id;
  return box;
}

function desenharReserva(fluxo){
  const d=atual.d,a=atual.agenda;fluxo.textContent='';
  const modos=[{id:'chat',nome:'Chat',desc:'Conversa por mensagens no horário marcado',valor:a.valor}];
  fluxo.append(el('section',{class:'bloco'},el('h3',{},el('span',{class:'num',text:'1'}),'Como prefere ser atendido'),blocoModos(modos),
    (d.prices&&d.prices.video)?el('p',{class:'nota',text:'Por enquanto, os horários online deste profissional são por chat.'}):null));
  // horários por dia
  const porDia=new Map();for(const h of a.horarios){const k=chaveDia(h);if(!porDia.has(k))porDia.set(k,[]);porDia.get(k).push(h);}
  const dias=el('div',{class:'dias',role:'group','aria-label':'Dia'}),horas=el('div',{class:'horas',role:'group','aria-label':'Horário'});
  let diaSel=[...porDia.keys()][0];
  const pintarHoras=()=>{horas.textContent='';for(const h of porDia.get(diaSel))horas.append(el('button',{class:'hora',type:'button','aria-pressed':String(atual.horario===h),onclick:()=>{if(!atual.horario)funil('quero',d.key,slugMed(d));atual.horario=h;pintarHoras();atualizarResumo();}},fmtHora(h)));};
  for(const [k,lista] of porDia){
    const ex=lista[0],rot=fmtDia(ex);
    dias.append(el('button',{class:'dia',type:'button','aria-pressed':String(k===diaSel),onclick:e=>{diaSel=k;for(const b of dias.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));pintarHoras();}},
      el('small',{text:rot==='hoje'||rot==='amanhã'?rot:new Date(ex).toLocaleDateString('pt-BR',{timeZone:TZ,weekday:'short'}).replace('.','')}),
      el('b',{text:new Date(ex).toLocaleDateString('pt-BR',{timeZone:TZ,day:'2-digit',month:'2-digit'})})));
  }
  pintarHoras();
  const aviso=el('p',{class:'aviso',role:'alert',hidden:true});
  fluxo.append(el('section',{class:'bloco'},el('h3',{},el('span',{class:'num',text:'2'}),'Escolha o horário'),dias,horas,el('p',{class:'nota',text:'Horários de Brasília. Ao continuar, o horário fica reservado por 15 minutos para o pagamento.'}),aviso));
  // dados
  const nome=el('input',{class:'campo-in',id:'rNome',name:'nome',autocomplete:'name',required:true,minlength:'2',maxlength:'120'});
  const contato=el('input',{class:'campo-in',id:'rContato',name:'contato',autocomplete:'email',inputmode:'email',required:true,maxlength:'254',placeholder:'seu@email.com ou (98) 99999-9999'});
  const consent=el('input',{type:'checkbox',required:true});
  const btn=el('button',{class:'cta acao',type:'submit'},'Reservar e ir para o pagamento');
  const total=el('div',{class:'resumo-final',hidden:true});
  const erro=el('p',{class:'aviso',role:'alert',hidden:true});
  const atualizarResumo=()=>{if(!atual.horario){total.hidden=true;return;}total.hidden=false;total.textContent='';total.append(el('span',{text:'Chat · '+fmtDia(atual.horario)+', '+fmtHora(atual.horario)}),el('strong',{text:reais(a.valor)}));};
  const form=el('form',{class:'bloco',novalidate:true},el('h3',{},el('span',{class:'num',text:'3'}),'Seus dados'),
    el('label',{class:'campo',for:'rNome'},'Nome completo'),nome,
    el('label',{class:'campo',for:'rContato'},'E-mail ou WhatsApp'),contato,
    el('label',{class:'consent'},consent,el('span',{},'Autorizo o contato da ConsultaJá24h sobre esta consulta. ',el('a',{href:'/privacy.html',target:'_blank',rel:'noopener'},'Política de privacidade'),'.')),
    total,btn,erro,
    el('p',{class:'nota',text:a.metodos.length?'Pagamento por '+(a.metodos.includes('pix')&&a.metodos.includes('cartao')?'Pix ou cartão':a.metodos.includes('pix')?'Pix':'cartão')+' na próxima tela. A consulta só é confirmada depois do pagamento.':'A consulta só é confirmada depois do pagamento.'}));
  for(const t of ['input','change','click','focusin','submit'])form.addEventListener(t,e=>e.stopPropagation());
  contato.addEventListener('input',()=>contato.setCustomValidity(''));
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(atual.busy)return;
    erro.hidden=true;
    if(!atual.horario){aviso.textContent='Escolha um horário para continuar.';aviso.hidden=false;horas.querySelector('button')?.focus();return;}
    aviso.hidden=true;
    const c=normalizarContato(contato.value);
    if(!c){contato.setCustomValidity('Informe um e-mail válido ou um WhatsApp com DDD.');}
    if(!form.reportValidity())return;
    atual.busy=true;btn.disabled=true;btn.textContent='Reservando…';
    const r=await api('/api/especialistas/v4/agenda/reservar',{body:{especialista_id:d.id,horario:atual.horario,nome:nome.value.trim().replace(/\s+/g,' '),contato:c,consentimento:true,request_id:atual.reqId}});
    if(r.ok&&r.d.oferta_token){funil('enviou',d.key,slugMed(d));atribuir(atual.reqId);btn.textContent='Abrindo o pagamento…';location.assign('/especialistas/confirmar/#'+r.d.oferta_token);return;}
    atual.busy=false;btn.disabled=false;btn.textContent='Reservar e ir para o pagamento';
    if(r.ok&&r.d.estado==='confirmada'){erro.textContent='Esta consulta já está paga. Confira seu e-mail.';erro.hidden=false;return;}
    if(r.status===409){
      erro.textContent=r.d.error==='Protocolo já utilizado.'?'Não foi possível concluir. Recarregue a página e tente de novo.':'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.';erro.hidden=false;
      atual.horario=null;atual.reqId=uuid();
      const v=await api('/api/especialistas/v4/agenda/'+d.id);
      if(v.ok&&atual){atual.agenda.horarios=(v.d.horarios||[]).filter(x=>Date.parse(x)>Date.now()+ANTECEDENCIA);if(atual.agenda.horarios.length){const msg=erro.textContent;desenharReserva(fluxo);const n=fluxo.querySelector('.aviso[role=alert]');if(n){n.textContent=msg;n.hidden=false;}}else desenharPedido(fluxo,'sem_horario');}
      return;
    }
    if(r.status===404){desenharPedido(fluxo,'sem_reserva');return;}
    erro.textContent=r.status===400?(r.d.error||'Confira os dados informados.'):r.status===503?'Pagamento temporariamente indisponível. Tente de novo em alguns minutos.':'Não foi possível reservar agora. Tente novamente.';erro.hidden=false;
  });
  fluxo.append(form);
}
function normalizarContato(v){
  v=String(v||'').trim();
  if(/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(v))return v.toLowerCase();
  let dg=v.replace(/\D/g,'');
  if(/^[+\d\s().-]+$/.test(v)){if((dg.length===12||dg.length===13)&&dg.startsWith('55'))dg=dg.slice(2);if(/^[1-9][0-9][2-9][0-9]{7,8}$/.test(dg))return dg;}
  return null;
}

/* ── pedir disponibilidade (sem horário aberto ou sem reserva direta) ── */
function desenharPedido(fluxo,motivo){
  const d=atual.d;fluxo.textContent='';
  const p=precos(d);
  const opcoes=[];
  const permitidas=Array.isArray(d.modalidades)&&d.modalidades.length?d.modalidades.map(m=>m.id):(Object.keys(p).length?Object.keys(p):['chat']);
  if(permitidas.includes('chat'))opcoes.push({id:'chat',nome:'Chat',desc:'Conversa por mensagens',valor:p.chat});
  if(permitidas.includes('video'))opcoes.push({id:'video',nome:'Vídeo',desc:'Videochamada com o especialista',valor:p.video});
  const texto={sem_agenda:'Este profissional ainda não tem agenda aberta aqui. Peça um horário e a equipe combina com você.',sem_horario:'Não há horário aberto nos próximos dias. Peça disponibilidade e avisamos quando abrir.',sem_reserva:'Peça seu horário e a equipe confirma com você antes de qualquer cobrança.',erro:'Não conseguimos carregar os horários agora. Você pode pedir disponibilidade.'}[motivo]||'';
  fluxo.append(el('section',{class:'bloco'},el('h3',{},el('span',{class:'num',text:'1'}),'Como prefere ser atendido'),blocoModos(opcoes),el('p',{class:'nota',text:texto})));
  const periodos=el('div',{class:'periodos',role:'radiogroup','aria-label':'Melhor período'});let periodo='qualquer';
  for(const [k,n] of [['qualquer','Qualquer horário'],['manha','Manhã'],['tarde','Tarde'],['noite','Noite']])
    periodos.append(el('button',{class:'chip',type:'button','aria-pressed':String(k===periodo),onclick:e=>{periodo=k;for(const b of periodos.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));}},n));
  const nome=el('input',{class:'campo-in',id:'sNome',autocomplete:'name',required:true,minlength:'2',maxlength:'120'});
  const contato=el('input',{class:'campo-in',id:'sContato',autocomplete:'email',inputmode:'email',required:true,maxlength:'254',placeholder:'seu@email.com ou (98) 99999-9999'});
  const consent=el('input',{type:'checkbox',required:true});
  const btn=el('button',{class:'cta acao',type:'submit'},'Solicitar disponibilidade');
  const erro=el('p',{class:'aviso',role:'alert',hidden:true});
  const form=el('form',{class:'bloco',novalidate:true},el('h3',{},el('span',{class:'num',text:'2'}),'Melhor período'),periodos,
    el('label',{class:'campo',for:'sNome'},'Nome completo'),nome,el('label',{class:'campo',for:'sContato'},'E-mail ou WhatsApp'),contato,
    el('label',{class:'consent'},consent,el('span',{},'Autorizo o contato da ConsultaJá24h para combinar o horário desta consulta. ',el('a',{href:'/privacy.html',target:'_blank',rel:'noopener'},'Política de privacidade'),'.')),
    btn,erro,el('p',{class:'nota',text:'Nenhuma cobrança agora. Você só paga depois de confirmar o horário.'}));
  for(const t of ['input','change','click','focusin','submit'])form.addEventListener(t,e=>e.stopPropagation());
  contato.addEventListener('input',()=>contato.setCustomValidity(''));
  let tentativa=null;
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(atual.busy)return;erro.hidden=true;
    const c=normalizarContato(contato.value);if(!c)contato.setCustomValidity('Informe um e-mail válido ou um WhatsApp com DDD.');
    if(!form.reportValidity())return;
    if(!atual.modo){erro.textContent='Escolha chat ou vídeo.';erro.hidden=false;return;}
    const corpo={especialidade:d.key,modalidade:atual.modo,nome:nome.value.trim().replace(/\s+/g,' '),contato:c,preferencia:periodo,consentimento:true};
    if(Number.isInteger(d.id))corpo.especialista_id=d.id;
    const fp=JSON.stringify(corpo);if(!tentativa||tentativa.fp!==fp)tentativa={fp,id:uuid()};
    funil('quero',d.key,slugMed(d));
    atual.busy=true;btn.disabled=true;btn.textContent='Enviando…';
    const r=await api('/api/especialistas/solicitacoes',{body:{...corpo,request_id:tentativa.id}});
    atual.busy=false;btn.disabled=false;btn.textContent='Solicitar disponibilidade';
    if(r.ok&&r.d.status==='pendente'){
      funil('enviou',d.key,slugMed(d));atribuir(tentativa.id);
      fluxo.textContent='';
      fluxo.append(el('section',{class:'bloco ok',role:'status'},el('div',{class:'ic'},svg('<path d="m5 12.5 4.5 4.5L19 7"/>',2.4)),el('h3',{text:'Pedido enviado'}),el('p',{class:'nota',text:'Vamos falar com você em '+(c.includes('@')?'seu e-mail':'seu WhatsApp')+' para combinar o horário. Nenhuma cobrança foi feita.'})));
      return;
    }
    erro.textContent=r.status===409&&r.d.code==='ESPECIALISTA_INDISPONIVEL'?'Este profissional não está recebendo pedidos agora. Veja outro especialista.':r.status===429?'Muitas tentativas. Aguarde alguns minutos.':'Não foi possível enviar. Confira os dados e tente novamente.';
    erro.hidden=false;
  });
  fluxo.append(form);
}


/* ── "Como é a consulta": um momento só, quando a seção aparece ── */
(function(){
  const sec=document.getElementById('como-e');if(!sec)return;
  const calma=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timers=[];
  const tocar=disp=>{
    timers.splice(0).forEach(clearTimeout);
    const itens=[...disp.querySelectorAll('.msg,.digitando')];
    itens.forEach(x=>x.setAttribute('data-esp',''));
    if(calma){itens.forEach(x=>x.removeAttribute('data-esp'));return;}
    let t=500;
    itens.forEach((x,i)=>{const antes=x.classList.contains('pac')?900:x.classList.contains('med')&&i>1?1300:450;t+=antes;timers.push(setTimeout(()=>x.removeAttribute('data-esp'),t));});
  };
  const mostrar=()=>{sec.classList.add('visto');tocar(sec.querySelector('.disp:not([data-oculto])'));};
  if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();mostrar();}},{threshold:.35});io.observe(sec);}else mostrar();
  const grupo=document.getElementById('expModo');
  grupo.addEventListener('click',e=>{
    const b=e.target.closest('button[data-ver]');if(!b||b.getAttribute('aria-pressed')==='true')return;
    for(const x of grupo.children)x.setAttribute('aria-pressed',String(x===b));
    for(const d of sec.querySelectorAll('.disp')){if(d.dataset.disp===b.dataset.ver){d.removeAttribute('data-oculto');tocar(d);}else d.setAttribute('data-oculto','');}
  });
})();

/* ── botões das lojas: mesma atribuição de primeira parte da /consulta (sem Google/Meta no navegador) ── */
(function(){
  const q=new URLSearchParams(location.search);
  const aid=(()=>{const k='consultaja_app_attribution_id';try{let v=sessionStorage.getItem(k);if(!v){v='cja_'+uuid();sessionStorage.setItem(k,v);}return v;}catch(_){return 'cja_'+uuid();}})();
  const base={utm_source:q.get('utm_source')||'site',utm_medium:q.get('utm_medium')||'especialistas',utm_campaign:q.get('utm_campaign')||'app_download'};
  for(const a of document.querySelectorAll('.js-loja')){
    const loja=a.dataset.loja;
    if(loja==='google'){const u=new URL(a.href),r=new URLSearchParams(base);r.set('cjaid',aid);for(const k of ['utm_term','utm_content','gclid','gbraid','wbraid','fbclid'])if(q.get(k))r.set(k,q.get(k));u.searchParams.set('referrer',r.toString());a.href=u.toString();}
    a.addEventListener('click',()=>{
      const url=API+(loja==='apple'?'/api/tracking/app-store-click':'/api/tracking/play-click');
      const body=JSON.stringify({attribution_id:aid,captured_at:new Date().toISOString(),placement:'especialistas_app',landing_url:location.origin+location.pathname,...base,utm_term:q.get('utm_term')||'',utm_content:q.get('utm_content')||'',gclid:q.get('gclid')||'',gbraid:q.get('gbraid')||'',wbraid:q.get('wbraid')||''});
      try{if(!(navigator.sendBeacon&&navigator.sendBeacon(url,new Blob([body],{type:'text/plain;charset=UTF-8'}))))fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body,keepalive:true,credentials:'omit'}).catch(()=>{});}catch(_){}
    });
  }
})();

/* ── início ─────────────────────────────────────────────────── */
(async function iniciar(){
  tituloHero();
  const r=await api('/api/especialistas/vitrine',{timeout:12000});
  if(!r.ok||!Array.isArray(r.d.especialistas)){
    grade.textContent='';resumo.textContent='';
    grade.append(el('div',{class:'vazio'},el('p',{text:'Não conseguimos carregar os especialistas agora.'}),el('button',{class:'cta',type:'button',onclick:()=>location.reload()},'Tentar de novo')));
    return;
  }
  st.docs=r.d.especialistas.filter(d=>d&&typeof d.key==='string'&&typeof d.name==='string'&&typeof d.specialty==='string'&&typeof d.credentials==='string');
  desenharFiltros();tituloHero();desenharLista();
  if(st.area!=='todas')funil('area',st.area);
})();
})();
