
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const webPath=fileURLToPath(new URL('../',import.meta.url));
const panelPath=process.argv[2]&&resolve(process.argv[2]);
if(!panelPath) throw Error('Uso: node tests/reabertura-browser.mjs CAMINHO_DO_PAINEL');
const delay=m=>new Promise(r=>setTimeout(r,m));
const profile=mkdtempSync(resolve(tmpdir(),'cj24-reabertura-chrome-'));
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--no-first-run','--remote-debugging-port=9412','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const web=spawn('python3',['-m','http.server','8412','--bind','127.0.0.1'],{cwd:webPath,stdio:'ignore'});
const panel=spawn('python3',['-m','http.server','8413','--bind','127.0.0.1'],{cwd:panelPath,stdio:'ignore'});
let socket;
try{
 await delay(2000);const [page]=await (await fetch('http://127.0.0.1:9412/json/list')).json();
 socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let seq=0;const pending=new Map();socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}});
 const send=(method,params={})=>new Promise(r=>{const id=++seq;pending.set(id,r);socket.send(JSON.stringify({id,method,params}))});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};
 await send('Page.enable');
 const preload=`
 const q=new URLSearchParams(location.search);const scenario=q.get('case')||'disponivel';
 const isPanel=location.port==='8413';
 const state={status:scenario==='ausente'?'indisponivel':scenario==='outro'?'pendente':['active','repeat'].includes(scenario)?'aceita':scenario,requests:0,headers:[],payloads:[],decisions:[],adminRequests:0,active:scenario==='active'};window.__test=state;
 const auth='fake-medico-token';
 if(isPanel){localStorage.setItem('token',auth);localStorage.setItem('medico',JSON.stringify({id:1,nome:'Médico Teste',crm:'123',email:scenario.startsWith('admin')?'gustavosgbf@gmail.com':'teste@example.invalid'}));}
 else{localStorage.setItem('cj_ak_101','abcdefghijklmnopqrstuvwx');localStorage.setItem('cj_paciente_token','fake-paciente-token');}
 const at=()=>({id:101,status:state.active?'assumido':'encerrado',pagamento_status:'confirmado',tipo:'chat',nome:'Paciente Teste',medico_id:scenario==='outro'?2:1,medico_nome:'Médico Teste',tel:'',cpf:'',email:'',encerrado_em:new Date().toISOString()});
 function json(x,status=200){return Promise.resolve(new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}}))}
 const native=window.fetch;window.fetch=(u,o={})=>{
  const url=String(u);if(!url.includes('triagem-api.onrender.com'))return native(u,o);
  const method=o.method||'GET';
  const p=new URL(url).pathname;const h=new Headers(o.headers||{});
  if(p==='/api/admin/reaberturas'){state.adminRequests++;if(scenario!=='admin'||h.get('Authorization')!=='Bearer fake-medico-token')return json({ok:false},403);return json({ok:true,solicitacoes:[{atendimento_id:101,medico_id:1,medico_nome:'Médico Teste',status:'pendente',medico_email_estado:'enviado',admin_solicitacao_email_estado:'mesmo_destino',solicitada_em:new Date().toISOString()}]});}
  if(p==='/api/medico/reaberturas'){if(scenario==='ausente') return json({},404);return json({ok:true,solicitacoes:state.status==='pendente'&&scenario!=='outro'?[{atendimento_id:101,solicitada_em:new Date().toISOString()}]:[]});}
  if(p==='/api/atendimento/101/reabertura/decidir'){state.decisions.push(JSON.parse(o.body));state.status=JSON.parse(o.body).decisao==='aceitar'?'aceita':'recusada';state.active=state.status==='aceita';return json({ok:true,reabertura:{status:state.status,pode_solicitar:false,chat_aberto:state.active}})}
  if(p==='/api/atendimento/101/reabertura'){state.headers.push([method,h.get('X-Atendimento-Chave'),h.get('Authorization')]);if(scenario==='ausente')return json({},404);if(scenario==='unauth')return json({},401);
  if(method==='POST'){state.payloads.push(JSON.parse(o.body||'{}'));if(JSON.parse(o.body||'{}').motivo!=='falha_comunicacao')return json({ok:false},400);state.requests++;state.status='pendente';}
  return json({ok:true,reabertura:{status:state.status,pode_solicitar:state.status==='disponivel',chat_aberto:state.active,fechada_em:scenario==='repeat'?new Date().toISOString():null}});}
  if(p==='/api/atendimento/status/101')return json({ok:true,atendimento:at(),fila:{}});
  if(p==='/api/historico')return json({ok:true,historico:[at()]});
  if(p==='/api/fila')return json({ok:true,fila:state.active?[at()]:[]});
  if(p.startsWith('/api/chat/101'))return json({ok:true,mensagens:[]});
  return json({ok:true,fila:[],agendamentos:[],historico:[],solicitacoes:[],disponivel:true});
 };
 window.confirm=()=>true;
 `;
 await send('Page.addScriptToEvaluateOnNewDocument',{source:preload});
 async function nav(port,path,w){
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:w<500?720:900,deviceScaleFactor:1,mobile:w<500});
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+path});
  await delay(1300);
 }
 async function until(expr){for(let i=0;i<25;i++){if(await run(expr))return;await delay(200);}throw Error('timeout '+expr)}
 for(const w of [320,390,1280]){
   await nav(8412,'/atendimento/?consulta=101&case=disponivel',w);
   await until("!document.getElementById('cj-reabertura').hidden");
   assert.equal(await run("document.getElementById('cj-reabertura-btn').hidden"),false);
   assert.equal(await run("document.getElementById('cj-reabertura-btn').getBoundingClientRect().height>=44"),true);
   assert.equal(await run("document.getElementById('cj-reabertura').getBoundingClientRect().right<=innerWidth"),true);
   assert.equal(await run("document.getElementById('cj-reabertura-btn').disabled"),true);
   await run("document.getElementById('cj-reabertura-btn').click()");
   assert.equal(await run("window.__test.requests"),0);
   assert.equal(await run("document.getElementById('cj-reabertura-msg').textContent.includes('2 horas')"),true);
   await run("document.getElementById('cj-reabertura-confirma').click()");
   await run("document.getElementById('cj-reabertura-btn').click()");
   await until("document.getElementById('cj-reabertura-titulo').textContent==='Solicitação enviada'");
   assert.equal(await run("window.__test.requests"),1);
   assert.deepEqual(await run("window.__test.payloads[0]"),{motivo:'falha_comunicacao'});
   assert.equal(await run("window.__test.headers.some(h=>h[0]==='POST'&&h[1]==='abcdefghijklmnopqrstuvwx'&&h[2]==='Bearer fake-paciente-token')"),true);
   await run("window.__test.status='aceita';window.__test.active=true;document.dispatchEvent(new Event('visibilitychange'))");
   await until("document.getElementById('s-espera').classList.contains('active')&&!document.getElementById('chatInputPaciente').disabled");
   assert.match(await run("document.getElementById('nav-step').textContent"),/CONSULTA (ATIVA|REABERTA)/);
   console.log('patient closed -> request -> accepted existing chat, '+w+'px');
 }
 await nav(8412,'/atendimento/?consulta=101&case=active',390);
 await until("document.getElementById('s-espera').classList.contains('active')&&!document.getElementById('chatInputPaciente').disabled");
 assert.equal(await run("location.pathname"),'/atendimento/');
 console.log('patient email link/reload -> accepted chat without checkout');
 await nav(8412,'/atendimento/?consulta=101&case=repeat',390);
 await until("document.getElementById('cj-reabertura-titulo').textContent==='Solicitação aceita'");
 assert.equal(await run("document.getElementById('cj-reabertura-btn').hidden"),true);
 assert.equal(await run("document.getElementById('btn-avaliar-google').style.display"),'none');
 assert.equal(await run("document.getElementById('s-encerrado').dataset.reaberturaSemOferta"),'true');
 console.log('repeat closure no request and no duplicate rating/promo');
 for(const s of ['ausente','unauth','recusada','expirada']){
  await nav(8412,'/atendimento/?consulta=101&case='+s,390);
  assert.equal(await run("document.getElementById('cj-reabertura-btn').hidden"),true);
  if(s==='ausente'||s==='unauth')assert.equal(await run("document.getElementById('cj-reabertura').hidden"),true);
  console.log('patient fail closed/noneligible '+s);
 }
 for(const [w,dec] of [[390,'recusar'],[1280,'aceitar']]){
  await nav(8413,'/?case=pendente',w);
  await until("!document.getElementById('cj-reaberturas').hidden");
  await run("document.querySelector('.cj-reabertura-review').click()");
  await until("!document.getElementById('cj-reabertura-detalhe').hidden");
  assert.equal(await run("document.getElementById('btn-reabrir-atend').style.display"),'none');
  assert.equal(await run("document.getElementById('cj-reabertura-texto').textContent.includes('2 horas')"),true);
  await run("document.getElementById('cj-reabertura-"+dec+"').click()");
  await until("window.__test.decisions.length===1");
  assert.equal(await run("window.__test.decisions[0].decisao"),dec);
  if(dec==='aceitar')await until("modoHistorico===false&&atendimentoAtual&&atendimentoAtual.status==='assumido'");
  else await until("document.getElementById('cj-reabertura-detalhe').hidden");
  console.log('doctor own pending request '+dec+' '+w+'px');
 }
 for(const s of ['ausente','outro']){
  await nav(8413,'/?case='+s,390);
  assert.equal(await run("document.getElementById('cj-reaberturas').hidden"),true);
  if(s==='outro'){await run("abrirHistoricoAtendimento(101)");await delay(300);assert.equal(await run("document.getElementById('cj-reabertura-detalhe').hidden"),true);}
  console.log('doctor fail closed '+s);
 }
 for(const [w,s] of [[320,'admin'],[390,'admin403'],[1280,'admin']]){
  await nav(8413,'/?case='+s,w);
  await until("!document.getElementById('cj-reabertura-admin').hidden");
  await run("document.getElementById('cj-reabertura-admin-btn').click()");
  await until("window.__test.adminRequests===1");
  if(s==='admin'){await until("document.querySelector('.cj-reabertura-admin-row')!==null");assert.equal(await run("document.getElementById('cj-reabertura-admin-lista').querySelectorAll('button').length"),0);assert.equal(await run("document.getElementById('cj-reabertura-admin-lista').textContent.includes('Aceito pelo Resend')"),true);}
  else{await until("document.getElementById('cj-reabertura-admin-lista').textContent.includes('indisponível')");assert.equal(await run("document.querySelector('.cj-reabertura-admin-row')===null"),true);}
  console.log('admin read-only '+s+' '+w+'px');
 }
 await nav(8413,'/?case=outro',390);
 await run("cjReaberturas.toggleAdmin()");
 assert.equal(await run("document.getElementById('cj-reabertura-admin').hidden"),true);
 assert.equal(await run("window.__test.adminRequests"),0);
 console.log('non-admin cannot open overview');
 console.log('PASS');
}catch(e){console.error(e);process.exitCode=1;}finally{if(socket)socket.close();web.kill();panel.kill();chrome.kill();await delay(300);try{rmSync(profile,{recursive:true,force:true});}catch{}}
