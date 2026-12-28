
/* Solicitação de reabertura: o servidor é a única fonte de elegibilidade e decisão. */
(function () {
  'use strict';
  var alvo=null, estado=null, intervalo=null, consultando=false, enviando=false, geracao=0;
  function el(id){return document.getElementById(id);}
  function parar(){
    geracao++; clearInterval(intervalo); intervalo=null; alvo=null; estado=null; consultando=false; enviando=false;
    var card=el('cj-reabertura'); if(card) card.hidden=true;
    var conf=el('cj-reabertura-confirma');if(conf)conf.checked=false;
  }
  function atual(id,g){return String(alvo)===String(id)&&String(atendimentoId)===String(id)&&geracao===g;}
  async function consultar(id, method){
    var opt={method:method||'GET',cache:'no-store'};
    if(method==='POST'){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify({motivo:'falha_comunicacao'});}
    var res=await fetch(API+'/api/atendimento/'+encodeURIComponent(id)+'/reabertura',opt);
    var data=await res.json().catch(function(){return {};});
    if(!res.ok || !data.ok || !data.reabertura) return null;
    return data.reabertura;
  }
  // O estado 'aceita' sozinho não autoriza o chat: somente o flag confirmado pela API.
  async function abrirSeAceita(id,g,st){
    if(!st || !st.chat_aberto || !atual(id,g)) return false;
    var r=await fetch(API+'/api/atendimento/status/'+encodeURIComponent(id),{cache:'no-store'});
    var d=await r.json().catch(function(){return {};});
    if(!r.ok||!d.ok||!d.atendimento||d.atendimento.status!=='assumido'||!atual(id,g)) return false;
    retomar(d.atendimento);
    return true;
  }
  function retomar(a){
    parar();
    // Sem passar pelo checkout, triagem, novo pagamento ou conversão.
    clearInterval(esperaPoller); clearInterval(chatPoller); clearInterval(meetPoller); clearInterval(encerradoPoller);
    esperaPoller=chatPoller=meetPoller=encerradoPoller=null; chatAtivo=false;
    try{sessionStorage.setItem('cj_reabertura_aceita_'+a.id,'1');}catch(e){}
    atendimentoId=a.id; tipoConsulta=a.tipo||'chat';
    pacienteNome=nomePacientePreferido(a,carregarSessao()); pacienteTel=a.tel||pacienteTel||'';
    pacienteCPF=a.cpf||pacienteCPF||''; pacienteEmail=a.email||pacienteEmail||'';
    pagamentoConfirmadoLocal=a.pagamento_status==='confirmado'; salvarSessao();
    if(el('chatInputPaciente')) {el('chatInputPaciente').disabled=false;el('chatInputPaciente').placeholder='Escreva sua mensagem...';}
    if(el('chatSendBtn')) el('chatSendBtn').disabled=false;
    esconderLoading(); mostrarTelaEspera(); medicoAssumiu(a);
    setNavLabel('CONSULTA REABERTA');
  }
  function supressaoPosConsulta(st, verificando){
    var screen=el('s-encerrado');if(!screen)return;
    var reaberta=false;try{reaberta=!!sessionStorage.getItem('cj_reabertura_aceita_'+alvo);}catch(e){}
    // Qualquer pedido de reabertura (pendente, aceito, respondido ou expirado) tira avaliação e ofertas do app.
    var suppress=reaberta||!!(st&&['pendente','aceita','recusada','expirada'].includes(st.status));
    screen.dataset.reaberturaSemOferta=String(suppress||!!verificando);
    var review=el('btn-avaliar-google');
    if(review)review.style.display=(!suppress&&!verificando&&screen.dataset.consultationCompleted==='true'&&screen.dataset.paymentConfirmed==='true')?'inline-flex':'none';
    if(suppress){var save=screen.querySelector('.cj-save-docs');if(save)save.remove();}
  }
  function render(st, falha){
    var card=el('cj-reabertura'), titulo=el('cj-reabertura-titulo'), msg=el('cj-reabertura-msg'), btn=el('cj-reabertura-btn'), aviso=el('cj-reabertura-aviso');
    var conf=el('cj-reabertura-confirma'), rotulo=el('cj-reabertura-confirmacao');
    if(!card || !titulo || !msg || !btn || !aviso || !conf || !rotulo) return;
    supressaoPosConsulta(st,false);
    rotulo.hidden=true;conf.disabled=true;
    if(!st || st.status==='indisponivel'){card.hidden=true;return;}
    card.hidden=false;btn.hidden=true;btn.disabled=true;aviso.textContent=falha||'';
    titulo.textContent='Precisa falar com seu médico?';
    if(st.status==='disponivel'&&st.pode_solicitar===true){
      msg.textContent='Se houve uma falha na comunicação durante a consulta, você pode pedir a retomada da mesma conversa. É possível solicitar uma única vez, até 2 horas após o encerramento. O médico responsável decide se poderá reabrir.';
      rotulo.hidden=false;conf.disabled=enviando;btn.hidden=false;btn.disabled=enviando||!!falha||!conf.checked;btn.textContent=enviando?'Enviando...':'Solicitar reabertura';
    }else if(st.status==='pendente'){
      titulo.textContent='Solicitação enviada';
      msg.textContent='Seu médico recebeu o pedido. Acompanhe a resposta aqui; não é necessário iniciar outra consulta.';
    }else if(st.status==='aceita'){
      titulo.textContent=st.chat_aberto?'Consulta reaberta':'Solicitação aceita';
      msg.textContent=st.chat_aberto?'Sua conversa está disponível novamente.':'O período de reabertura foi finalizado.';
    }else if(st.status==='recusada'){
      titulo.textContent='Seu médico respondeu';
      msg.textContent='O médico respondeu sem reabrir a conversa. A resposta está no fim do histórico acima. Se precisar, você pode iniciar outra consulta.';
    }else if(st.status==='expirada'){
      titulo.textContent='Prazo de reabertura encerrado';
      msg.textContent='Já passou o período disponível para solicitar ou responder à reabertura.';
    }else{card.hidden=true;}
  }
  async function atualizar(){
    if(!alvo||consultando||enviando||document.hidden) return;
    var id=alvo,g=geracao; consultando=true;
    try{
      var st=await consultar(id);
      if(!atual(id,g)) return;
      if(!st){if(!estado){clearInterval(intervalo);intervalo=null;}render(estado,estado?'Não foi possível atualizar. Tentando novamente...':'');return;}
      var antes=estado&&estado.status;estado=st;render(st);
      // Resposta sem reabrir: recarrega o histórico para mostrar a mensagem do médico.
      if(st.status==='recusada'&&antes&&antes!=='recusada'&&typeof carregarChatEncerrado==='function'){try{carregarChatEncerrado();}catch(e){}}
      if(st.chat_aberto){await abrirSeAceita(id,g,st);if(!atual(id,g))return;}
      if(!['pendente','disponivel'].includes(st.status)&&!st.chat_aberto){clearInterval(intervalo);intervalo=null;}
    }catch(e){if(atual(id,g))render(estado,estado?'Não foi possível atualizar. Tentando novamente...':'');}
    finally{if(atual(id,g))consultando=false;}
  }
  async function solicitar(){
    if(enviando||consultando||!alvo||!estado||estado.status!=='disponivel'||estado.pode_solicitar!==true||!el('cj-reabertura-confirma')?.checked)return;
    var id=alvo,g=geracao;enviando=true;render(estado);
    try{
      var st=await consultar(id,'POST');
      if(!atual(id,g))return;
      if(!st){render(estado,'Não foi possível confirmar o pedido. Atualizando...');return;}
      estado=st;render(st);
      if(st.chat_aberto) await abrirSeAceita(id,g,st);
    }catch(e){if(atual(id,g))render(estado,'Não foi possível enviar. Vamos confirmar a situação...');}
    finally{if(atual(id,g)){enviando=false;atualizar();}}
  }
  function iniciar(a){
    parar();
    if(!a || a.status!=='encerrado' || a.pagamento_status!=='confirmado' || !a.id || a.tipo!=='chat'){supressaoPosConsulta(null,false);return;}
    alvo=a.id; supressaoPosConsulta(null,true); atualizar(); intervalo=setInterval(atualizar,15000);
  }
  async function recuperar(a){
    if(!a||a.status!=='assumido'||!a.id) return false;
    try{
      var st=await consultar(a.id);
      if(st&&st.chat_aberto===true){retomar(a);return true;}
    }catch(e){}
    return false;
  }
  window.cjReabertura={iniciar:iniciar,parar:parar,solicitar:solicitar,recuperar:recuperar,confirmar:function(){render(estado);}};
  document.addEventListener('visibilitychange',function(){if(!document.hidden)atualizar();});
})();
