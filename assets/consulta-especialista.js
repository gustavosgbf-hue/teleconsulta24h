// Área do Paciente: tela da consulta com especialista (chat, convite de vídeo, vídeo e mudança de chat para vídeo).
// Só assume consultas de especialista (as que têm modalidade). Psicologia continua na tela antiga.
// Depende das funções globais do paciente.html: API, apiFetch, getToken, escHtml, fmtData, mostrarToast.
(function(){
'use strict';
const $=id=>document.getElementById(id);
const DAILY_SRC='https://unpkg.com/@daily-co/daily-js@0.96.0/dist/daily-iframe.js';
const QR_SRC='/consulta/assets/vendor/qrcode-generator.min.js';
const brl=c=>((Number(c)||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const hora=t=>new Date(t).toLocaleTimeString('pt-BR',{timeZone:'America/Fortaleza',hour:'2-digit',minute:'2-digit'});
const diaRel=t=>{const k=new Date(t).toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'}),h=new Date().toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'}),d=Math.round((Date.parse(k)-Date.parse(h))/864e5);return d===0?'Hoje':d===1?'Amanhã':d===-1?'Ontem':new Date(t).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit'})};
const guardar=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const ler=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(_){return null}};
const vibrar=()=>{try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}};
const carregar=(src,teste)=>teste()?Promise.resolve():new Promise((ok,erro)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>erro(new Error('Não foi possível carregar.'));document.head.appendChild(s)});
const ICON={video:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="14" height="14" rx="3"/><path d="m17 9 4-2v10l-4-2"/></svg>',
 clip:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.6 8.6a2 2 0 0 1-2.8-2.8L15 7.4"/></svg>',
 enviar:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/></svg>',
 copiar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'};

let ativo=null,ag=null,frame=null,pollV=null,pollU=null,estadoVideo='inativo',seqVisto=0,upChave='',medico='';
const emChamada=()=>!!frame;
const primeiro=()=>String(medico||'O médico').trim();

/* ── tela ───────────────────────────────────────── */
const original={render:window.renderizarConsulta,msgs:window.renderMensagensConsulta,fechar:window.fecharConsulta};
function bolhas(msgs){
  if(!msgs.length)return '<div class="ce-vazio">A conversa começa aqui. Escreva quando quiser.</div>';
  let antes=null;return msgs.map(m=>{const meu=m.autor==='paciente',sistema=/^📹|^Videochamada/.test(m.texto||'')&&!meu;
    if(sistema){if(antes==='sis')return '';antes='sis';return `<div class="ce-sis">${escHtml(String(m.texto).replace(/^📹\s*/,''))}</div>`}antes=meu?'eu':'ele';
    const arq=m.arquivo_url?`<a class="ce-arq" href="${escHtml(m.arquivo_url)}" target="_blank" rel="noopener">${ICON.clip}<span>${escHtml(m.arquivo_nome||'Arquivo')}</span></a>`:'';
    return `<div class="ce-msg ${meu?'eu':''}">${m.texto&&m.texto!==m.arquivo_nome?`<p>${escHtml(m.texto)}</p>`:''}${arq}<time>${m.criado_em?escHtml(hora(m.criado_em)):''}</time></div>`}).join('')}
window.renderMensagensConsulta=function(msgs){return ativo?bolhas(msgs||[]):original.msgs(msgs)};

window.renderizarConsulta=function(c){
  const a=c&&c.agendamento;
  if(!a||!a.modalidade){ativo=null;document.getElementById('consulta-overlay').classList.remove('ce-on');return original.render(c)}
  const novo=ativo!==a.id;ag=a;ativo=a.id;medico=a.profissional_nome||'';
  document.getElementById('consulta-overlay').classList.add('ce-on');
  const fim=['encerrada','encerrado','cancelada','cancelado'].includes(String(a.status||'').toLowerCase());
  const diff=(Date.now()-new Date(a.horario_agendado))/6e4,podeEscrever=!fim&&diff>=-15&&diff<=120;
  const alvo=$('consulta-conteudo');
  if(novo||!$('ce-raiz')){
    alvo.innerHTML=`<div class="ce" id="ce-raiz">
      <header class="ce-topo"><div class="ce-quem"><b>${escHtml(a.profissional_nome||'Especialista')}</b><span>${escHtml(a.tipo_consulta||'Especialidade')}, ${escHtml(diaRel(a.horario_agendado).toLowerCase())} às ${escHtml(hora(a.horario_agendado))}</span></div>
        <button type="button" class="ce-chip" id="ce-chip" hidden>${ICON.video}<span>Vídeo</span></button><button type="button" class="ce-fechar" id="ce-fechar" aria-label="Fechar consulta">×</button></header>
      <section class="ce-video" id="ce-video" hidden aria-label="Vídeo da consulta"><div id="ce-call"></div><div class="ce-vbar"><span id="ce-vsub">Conectando</span><button type="button" id="ce-sair">Sair do vídeo</button></div></section>
      <div class="ce-divisor" id="ce-divisor" hidden role="separator" aria-label="Ajustar tamanho do vídeo" tabindex="0"></div>
      <div class="ce-cartoes" id="ce-cartoes" aria-live="polite"></div>
      <div id="chat-mensagens" class="ce-msgs" role="log" aria-label="Mensagens da consulta"></div>
      <form class="ce-comp" id="ce-comp" ${podeEscrever?'':'hidden'}>
        <label class="ce-clip" for="msg-arquivo" title="Anexar imagem ou PDF">${ICON.clip}<span class="ce-oculto">Anexar</span></label>
        <input id="msg-arquivo" type="file" accept="image/*,.pdf" hidden>
        <input id="msg-texto" type="text" autocomplete="off" placeholder="Escreva sua mensagem" aria-label="Mensagem">
        <button type="submit" class="ce-enviar" aria-label="Enviar">${ICON.enviar}</button>
      </form>
      ${podeEscrever?'':`<p class="ce-aviso">${fim?'Consulta encerrada. O histórico fica disponível aqui.':'O chat abre 15 minutos antes do horário.'}</p>`}
    </div>`;
    ligarTela();seqVisto=0;estadoVideo='inativo';upChave='';
  }
  const el=$('chat-mensagens');const perto=el.scrollHeight-el.scrollTop-el.clientHeight<60||novo;el.innerHTML=bolhas(c.mensagens||[]);if(perto)el.scrollTop=el.scrollHeight;
  if(novo){clearInterval(pollV);clearInterval(pollU);if(!fim){verVideo();pollV=setInterval(verVideo,3000);verUpgrade();pollU=setInterval(verUpgrade,5000)}}
};
window.fecharConsulta=function(){
  if(emChamada()&&!confirm('Sair da consulta encerra o vídeo para você. Continuar?'))return;
  sairVideo(true);clearInterval(pollV);clearInterval(pollU);ativo=null;ag=null;
  document.getElementById('consulta-overlay').classList.remove('ce-on');return original.fechar();
};

function ligarTela(){
  $('ce-comp').addEventListener('submit',e=>{e.preventDefault();enviar()});
  $('msg-arquivo').addEventListener('change',()=>enviar());
  $('ce-sair').onclick=()=>sairVideo(false);
  $('ce-fechar').onclick=()=>window.fecharConsulta();
  $('ce-chip').onclick=()=>{if(estadoVideo==='em_chamada'&&!emChamada())return entrar();pedirVideo()};
  // Divisor: arrastar ajusta a altura do vídeo; toque duplo alterna entre grande e pequeno.
  const d=$('ce-divisor'),raiz=$('ce-raiz');let y0,h0;
  const alt=v=>{const max=raiz.clientHeight*.72,min=raiz.clientHeight*.22;const h=Math.min(max,Math.max(min,v));raiz.style.setProperty('--ce-video',h+'px');guardar('ce-video-alt',h/raiz.clientHeight)};
  const prop=ler('ce-video-alt');if(prop)raiz.style.setProperty('--ce-video',Math.round(prop*Math.max(raiz.clientHeight,400))+'px');
  d.addEventListener('pointerdown',e=>{d.setPointerCapture(e.pointerId);y0=e.clientY;h0=$('ce-video').offsetHeight;raiz.classList.add('ce-arrastando')});
  d.addEventListener('pointermove',e=>{if(y0!=null)alt(h0+e.clientY-y0)});
  const solta=()=>{y0=null;raiz.classList.remove('ce-arrastando')};d.addEventListener('pointerup',solta);d.addEventListener('pointercancel',solta);
  d.addEventListener('dblclick',()=>alt($('ce-video').offsetHeight>raiz.clientHeight*.45?raiz.clientHeight*.3:raiz.clientHeight*.62));
  d.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();alt($('ce-video').offsetHeight+(e.key==='ArrowDown'?24:-24))}});
}

async function enviar(){
  const tx=$('msg-texto'),arq=$('msg-arquivo').files[0],texto=tx.value.trim();if(!texto&&!arq)return;
  const b=document.querySelector('.ce-enviar');b.disabled=true;
  try{
    if(arq){if(arq.size>10*1024*1024)throw new Error('O arquivo passa de 10 MB.');const fd=new FormData();fd.append('arquivo',arq);fd.append('texto',texto);
      const r=await fetch(API+'/api/consulta/'+ativo+'/upload',{method:'POST',headers:{Authorization:'Bearer '+getToken()},body:fd});const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.error||'Não foi possível enviar o arquivo.')}
    else{const d=await apiFetch('/api/consulta/'+ativo+'/mensagem',{method:'POST',json:{texto}});if(!d.ok)throw new Error(d.error||'Não foi possível enviar.')}
    tx.value='';$('msg-arquivo').value='';vibrar();
    const d=await apiFetch('/api/consulta/'+ativo);if(d.ok)window.renderizarConsulta(d);
  }catch(e){mostrarToast(e.message,'error')}finally{b.disabled=false;tx.focus()}
}

/* ── cartões (convite de vídeo e mudança para vídeo) ─ */
function cartao(id,html){const box=$('ce-cartoes');if(!box)return;let el=box.querySelector(`[data-c="${id}"]`);if(!html){el&&el.remove();return}if(!el){el=document.createElement('div');el.dataset.c=id;el.className='ce-cartao';box.appendChild(el)}el.innerHTML=html}

/* ── vídeo ──────────────────────────────────────── */
async function verVideo(){
  if(!ativo||document.hidden)return;const id=ativo;
  try{const e=await apiFetch('/api/paciente/consulta/'+id+'/video/estado');if(ativo!==id||!e.ok)return;
    estadoVideo=e.status;
    if(e.status==='chamando'&&!emChamada()){if(e.seq!==seqVisto){seqVisto=e.seq;vibrar()}
      cartao('convite',`<div class="ce-c ce-c-vivo"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>${escHtml(primeiro())} está chamando para o vídeo</strong><span>Sala privada, sem gravação.</span></div><div class="ce-c-acoes"><button type="button" class="ce-b2" data-v="nao">Continuar no chat</button><button type="button" class="ce-b1" data-v="sim">Entrar no vídeo</button></div></div>`);
      document.querySelector('[data-c="convite"]').onclick=ev=>{const b=ev.target.closest('[data-v]');if(b)responder(b.dataset.v==='sim')};
    }else cartao('convite',null);
    const chip=$('ce-chip');if(chip&&e.disponivel){chip.hidden=!(e.status==='em_chamada'&&!emChamada());chip.querySelector('span').textContent='Voltar ao vídeo'}
    if(['encerrado','recusado','sem_resposta','inativo'].includes(e.status)&&emChamada())sairVideo(true);
  }catch(_){}
}
async function responder(aceitar){
  try{const d=await apiFetch('/api/paciente/consulta/'+ativo+'/video/responder',{method:'POST',json:{aceitar}});if(!d.ok)throw new Error(d.error||'Não foi possível responder.');
    cartao('convite',null);if(aceitar)abrirVideo(d);else mostrarToast('Tudo bem, seguimos pelo chat.')}catch(e){mostrarToast(e.message,'error')}
}
async function entrar(){try{const d=await apiFetch('/api/paciente/consulta/'+ativo+'/video/entrar',{method:'POST'});if(!d.ok)throw new Error(d.error||'Aguarde o convite do médico.');abrirVideo(d)}catch(e){mostrarToast(e.message,'error')}}
async function abrirVideo(d){
  try{await carregar(DAILY_SRC,()=>!!window.DailyIframe)}catch(e){return mostrarToast('Não foi possível abrir o vídeo. Verifique sua conexão.','error')}
  $('ce-video').hidden=false;$('ce-divisor').hidden=false;$('ce-raiz').classList.add('ce-com-video');$('ce-chip').hidden=true;
  if(!frame){frame=DailyIframe.createFrame($('ce-call'),{lang:'pt-BR',showLeaveButton:false,showFullscreenButton:false,showParticipantsBar:false,iframeStyle:{position:'absolute',inset:'0',width:'100%',height:'100%',border:'0'}});
    frame.on('network-connection',e=>{$('ce-vsub').textContent=e.event==='interrupted'?'Reconectando':'Conectado'});
    frame.on('participant-joined',()=>{$('ce-vsub').textContent='Em vídeo com '+primeiro()});
    frame.on('participant-left',()=>{$('ce-vsub').textContent=primeiro()+' saiu do vídeo'});
    frame.on('left-meeting',()=>sairVideo(true));}
  frame.join({url:d.url,token:d.token}).catch(()=>mostrarToast('Permita câmera e microfone para entrar no vídeo.','error'));
}
function sairVideo(silencioso){
  if(frame){try{frame.leave();frame.destroy()}catch(_){}frame=null}
  const v=$('ce-video');if(v){v.hidden=true;$('ce-divisor').hidden=true;$('ce-raiz').classList.remove('ce-com-video')}
  if(!silencioso)mostrarToast('Você saiu do vídeo. A consulta continua pelo chat.');
}

/* ── mudança de chat para vídeo ─────────────────── */
const rotaUp=s=>'/api/especialista/v4/consulta/'+ativo+'/upgrade/'+s;
async function verUpgrade(){
  if(!ativo||document.hidden||!ag||ag.modalidade!=='chat')return;const id=ativo;
  let r;try{r=await apiFetch(rotaUp('status'))}catch(_){return}
  if(ativo!==id||!r||!r.ok)return;
  if(r.modalidade==='video'&&ag.modalidade!=='video'){ag.modalidade='video';guardar('ce-pix-'+id,null);clearInterval(pollU);
    cartao('up',`<div class="ce-c ce-c-ok"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>Pagamento confirmado</strong><span>${escHtml(primeiro())} vai chamar para o vídeo em instantes.</span></div></div>`);vibrar();return}
  const k=[r.status,r.upgrade_disponivel,r.oferta_automatica,r.diferenca_centavos].join(':');if(k===upChave)return;upChave=k;
  const dif=brl(r.diferenca_centavos),dispensou=ler('ce-oferta-'+id);
  const chip=$('ce-chip');if(chip&&estadoVideo!=='em_chamada'){chip.hidden=!(r.upgrade_disponivel&&r.status==='nenhum'&&dispensou);chip.querySelector('span').textContent='Vídeo'}
  if(r.status==='nenhum'&&r.oferta_automatica&&!dispensou){
    cartao('up',`<div class="ce-c ce-c-vivo"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>${escHtml(primeiro())} também atende por vídeo</strong><span>Quer continuar esta consulta por vídeo? A diferença é de ${escHtml(dif)}, paga só se o médico aceitar.</span></div><div class="ce-c-acoes"><button type="button" class="ce-b2" data-u="chat">Seguir no chat</button><button type="button" class="ce-b1" data-u="pedir">Mudar para vídeo</button></div></div>`);
  }else if(r.status==='sugerido'){
    cartao('up',`<div class="ce-c ce-c-vivo"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>${escHtml(primeiro())} sugeriu continuar por vídeo</strong><span>A diferença é de ${escHtml(dif)}. Se preferir, a consulta segue normalmente pelo chat.</span></div><div class="ce-c-acoes"><button type="button" class="ce-b2" data-u="sug-nao">Seguir no chat</button><button type="button" class="ce-b1" data-u="sug-sim">Continuar por vídeo</button></div></div>`);
  }else if(r.status==='solicitado'){
    cartao('up',`<div class="ce-c ce-c-calmo"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>Pedido enviado</strong><span>Aguardando ${escHtml(primeiro())} responder. Você continua no chat enquanto isso.</span></div></div>`);
  }else if(r.status==='aceito'){return mostrarPix(id,r)}
  else if(r.status==='recusado'){
    cartao('up',`<div class="ce-c ce-c-calmo"><div class="ce-c-txt"><strong>${escHtml(primeiro())} vai seguir pelo chat nesta consulta</strong><span>Nada foi cobrado. Pode continuar a conversa por aqui.</span></div><button type="button" class="ce-x" data-u="fechar" aria-label="Fechar aviso">×</button></div>`);
  }else cartao('up',null);
  const el=document.querySelector('[data-c="up"]');if(el)el.onclick=ev=>{const b=ev.target.closest('[data-u]');if(b)acaoUp(b.dataset.u,b)};
}
async function pedirVideo(){return acaoUp('pedir')}
async function acaoUp(a,b){
  if(b)b.disabled=true;
  try{
    if(a==='chat'){guardar('ce-oferta-'+ativo,1);upChave='';cartao('up',null);return verUpgrade()}
    if(a==='fechar'){cartao('up',null);return}
    if(a==='pedir'){const d=await apiFetch(rotaUp('solicitar'),{method:'POST'});if(!d.ok)throw new Error(d.error||'Não foi possível pedir o vídeo.');vibrar()}
    if(a==='sug-sim'||a==='sug-nao'){const d=await apiFetch(rotaUp('sugestao'),{method:'POST',json:{aceitar:a==='sug-sim'}});if(!d.ok)throw new Error(d.error||'Não foi possível responder.');if(a==='sug-nao'){guardar('ce-oferta-'+ativo,1);mostrarToast('Tudo bem, seguimos pelo chat.')}}
    upChave='';verUpgrade();
  }catch(e){mostrarToast(e.message,'error');if(b)b.disabled=false}
}
async function mostrarPix(id,r){
  let pix=ler('ce-pix-'+id);
  if(!pix||Date.now()-pix.em>29*60e3){
    const met=Array.isArray(r.metodos)&&r.metodos.length?r.metodos:['pix'];
    cartao('up',`<div class="ce-c ce-c-vivo"><span class="ce-ic">${ICON.video}</span><div class="ce-c-txt"><strong>${escHtml(primeiro())} aceitou o vídeo</strong><span>Pague a diferença de ${escHtml(brl(r.diferenca_centavos))}. Quando o pagamento cair, o vídeo libera sozinho.</span></div><div class="ce-c-acoes">${met.includes('cartao')?'<button type="button" class="ce-b2" data-u="cartao">Pagar com cartão</button>':''}${met.includes('pix')?'<button type="button" class="ce-b1" data-u="gerar">Pagar com Pix</button>':''}</div></div>`);
    const el=document.querySelector('[data-c="up"]');el.onclick=async ev=>{const b=ev.target.closest('[data-u]');if(!b)return;b.disabled=true;
      if(b.dataset.u==='cartao'){const t=b.textContent;b.textContent='Abrindo';try{const d=await apiFetch(rotaUp('cartao'),{method:'POST'});if(!d.ok||!/^https:\/\/checkout\.stripe\.com\//.test(d.url||''))throw new Error(d.error||'Não foi possível abrir o pagamento com cartão.');location.assign(d.url)}catch(e){mostrarToast(e.message,'error');b.disabled=false;b.textContent=t}return}
      b.textContent='Gerando';
      try{const d=await apiFetch(rotaUp('pix'),{method:'POST'});if(!d.ok||!d.qr_code_text)throw new Error(d.error||'Não foi possível gerar o Pix.');guardar('ce-pix-'+id,{t:d.qr_code_text,v:d.diferenca_centavos,em:Date.now()});upChave='';mostrarPix(id,r)}
      catch(e){mostrarToast(e.message,'error');b.disabled=false;b.textContent='Pagar com Pix'}};
    return;
  }
  let qr='';try{await carregar(QR_SRC,()=>typeof window.qrcode==='function');const q=qrcode(0,'M');q.addData(pix.t);q.make();qr=q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(_){}
  const min=Math.max(0,Math.ceil((pix.em+30*60e3-Date.now())/6e4));
  cartao('up',`<div class="ce-c ce-c-pix"><div class="ce-c-txt"><strong>Pix de ${escHtml(brl(pix.v||r.diferenca_centavos))}</strong><span>Copie o código e pague no app do seu banco. Quando o pagamento cair, o vídeo libera sozinho. Vale por ${min} min.</span></div>${qr?`<div class="ce-qr" aria-label="QR Code do Pix">${qr}</div>`:''}<button type="button" class="ce-b1 ce-copiar" data-u="copiar">${ICON.copiar}<span>Copiar código Pix</span></button><p class="ce-pix-nota"><span class="ce-ponto" aria-hidden="true"></span>Aguardando o pagamento</p></div>`);
  const el=document.querySelector('[data-c="up"]');el.onclick=async ev=>{const b=ev.target.closest('[data-u="copiar"]');if(!b)return;try{await navigator.clipboard.writeText(pix.t);vibrar();b.querySelector('span').textContent='Código copiado'}catch(_){prompt('Copie o código Pix:',pix.t)}};
}
// Volta do pagamento com cartão: reabre a mesma consulta.
(function(){try{const q=new URLSearchParams(location.search),id=Number(q.get('consulta'));if(!id||!getToken())return;const pg=q.get('pagamento');history.replaceState(null,'',location.pathname);
  setTimeout(()=>{if(typeof abrirConsulta==='function')abrirConsulta(id);if(pg==='ok')mostrarToast('Pagamento recebido. O vídeo libera em instantes.');if(pg==='cancelado')mostrarToast('Pagamento com cartão cancelado. Você pode tentar de novo ou pagar com Pix.')},400)}catch(_){}})();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ativo){upChave='';verUpgrade();verVideo()}});
})();
