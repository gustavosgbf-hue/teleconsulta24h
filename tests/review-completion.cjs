const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
for(const file of ['atendimento/index.html','triagem/index.html','triagem.html']){
  const html=fs.readFileSync(file,'utf8');
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for(const [,attrs,js] of scripts)if(!/\bsrc=|application\/ld\+json|application\/json/.test(attrs))new vm.Script(js);
  const start=html.indexOf('function mostrarTelaEncerrado(atendimento){');
  const end=html.indexOf('// ─── CARD PAYMENT',start);
  assert.ok(start>0&&end>start);
  const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{style:{},dataset:{},classList:{remove(){}}});return nodes.get(id)};
  let docs=0;
  const ctx=vm.createContext({document:{getElementById:get},setFlowState(){},showScreen(){},setNavLabel(){},carregarDocumentosEncerrados(){docs++},carregarChatEncerrado(){},clearInterval(){},limparSessao(){},esperaPoller:null,chatPoller:null,meetPoller:null,encerradoPoller:null});
  vm.runInContext(html.slice(start,end),ctx);
  const btn=get('btn-avaliar-google');
  ctx.mostrarTelaEncerrado({status:'encerrado',pagamento_status:'confirmado',mostrar_avaliacao_google:false});assert.equal(btn.style.display,'inline-flex');
  ctx.mostrarPagamentoCancelado();assert.equal(btn.style.display,'none');
  ctx.mostrarTelaEncerrado({status:'encerrado',pagamento_status:'pendente'});assert.equal(btn.style.display,'none');
  ctx.mostrarTelaEncerrado({status:'cancelado',pagamento_status:'confirmado'});assert.equal(btn.style.display,'none');
  assert.equal(docs,3);
  console.log('OK:',file,'(4 cenários + sintaxe)');
}
