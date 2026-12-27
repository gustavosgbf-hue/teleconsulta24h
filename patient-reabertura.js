
/* Solicitação de reabertura: o servidor é a única fonte de elegibilidade e decisão. */
(function () {
  'use strict';
  var alvo=null, estado=null, intervalo=null, consultando=false, enviando=false, geracao=0;
  function el(id){return document.getElementById(id);}
  function parar(){
    geracao++; clearInterval(intervalo); intervalo=null; alvo=null; estado=null; consultando=false; enviando=false;
    var card=el('cj-reabertura'); if(card) card.hidden=true;
  }
  function atual(id,g){return String(alvo)===String(id)&&String(atendimentoId)===String(id)&&geracao===g;}
  async function consultar(id, method){
    var res=await fetch(API+'/api/atendimento/'+encodeURIComponent(id)+'/reabertura',{method:method||'GET',cache:'no-store'});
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
    atendimentoId=a.id; tipoConsulta=a.tipo||'chat';
    pacienteNome=nomePacientePreferido(a,carregarSessao()); pacienteTel=a.tel||pacienteTel||'';
    pacienteCPF=a.cpf||pacienteCPF||''; pacienteEmail=a.email||pacienteEmail||'';
    pagamentoConfirmadoLocal=a.pagamento_status==='confirmado'; salvarSessao();
    if(el('chatInputPaciente')) {el('chatInputPaciente').disabled=false;el('chatInputPaciente').placeholder='Escreva sua mensagem...';}
    if(el('chatSendBtn')) el('chatSendBtn').disabled=false;
    esconderLoading(); mostrarTelaEspera(); medicoAssumiu(a);
    setNavLabel('CONSULTA REABERTA');
  }
  function render(st, falha){
    var card=el('cj-reabertura'), titulo=el('cj-reabertura-titulo'), msg=el('cj-reabertura-msg'), btn=el('cj-reabertura-btn'), aviso=el('cj-reabertura-aviso');
    if(!card || !titulo || !msg || !btn || !aviso) return;
    if(!st || st.status==='indisponivel'){card.hidden=true;return;}
    card.hidden=false;btn.hidden=true;btn.disabled=true;aviso.textContent=falha||'';
    titulo.textContent='Precisa falar com seu médico?';
    if(st.status==='disponivel'&&st.pode_solicitar===true){
      msg.textContent='Peça a reabertura da mesma consulta para esclarecer uma dúvida relacionada ao atendimento. Seu médico decide se poderá continuar. Uma solicitação por consulta.';
      btn.hidden=false;btn.disabled=enviando||!!falha;btn.textContent=enviando?'Enviando...':'Solicitar reabertura';
    }else if(st.status==='pendente'){
      titulo.textContent='Solicitação enviada';
      msg.textContent='Seu médico recebeu o pedido. Acompanhe a resposta aqui; não é necessário iniciar outra consulta.';
    }else if(st.status==='aceita'){
      titulo.textContent=st.chat_aberto?'Consulta reaberta':'Solicitação aceita';
      msg.textContent=st.chat_aberto?'Sua conversa está disponível novamente.':'O período de reabertura foi finalizado.';
    }else if(st.status==='recusada'){
      titulo.textContent='Solicitação não aceita';
      msg.textContent='O médico não pôde reabrir este atendimento. Se precisar, você pode iniciar outra consulta.';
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
      estado=st;render(st);
      if(st.chat_aberto){await abrirSeAceita(id,g,st);if(!atual(id,g))return;}
      if(!['pendente','disponivel'].includes(st.status)&&!st.chat_aberto){clearInterval(intervalo);intervalo=null;}
    }catch(e){if(atual(id,g))render(estado,estado?'Não foi possível atualizar. Tentando novamente...':'');}
    finally{if(atual(id,g))consultando=false;}
  }
  async function solicitar(){
    if(enviando||consultando||!alvo||!estado||estado.status!=='disponivel'||estado.pode_solicitar!==true)return;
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
    if(!a || a.status!=='encerrado' || a.pagamento_status!=='confirmado' || !a.id)return;
    alvo=a.id; atualizar(); intervalo=setInterval(atualizar,15000);
  }
  async function recuperar(a){
    if(!a||a.status!=='assumido'||!a.id) return false;
    try{
      var st=await consultar(a.id);
      if(st&&st.chat_aberto===true){retomar(a);return true;}
    }catch(e){}
    return false;
  }
  window.cjReabertura={iniciar:iniciar,parar:parar,solicitar:solicitar,recuperar:recuperar};
  document.addEventListener('visibilitychange',function(){if(!document.hidden)atualizar();});
})();
