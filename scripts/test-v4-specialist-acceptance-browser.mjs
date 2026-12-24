import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const root=resolve(new URL('..',import.meta.url).pathname);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const name=decodeURI(new URL(req.url,'http://localhost').pathname);const pathname=name==='/'?'/index.html':name;if(pathname.includes('..'))throw Error('Traversal');const file=resolve(root,'.'+pathname);if(!file.startsWith(root+'/'))throw Error('Traversal');const d=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(d)}catch(e){res.writeHead(404).end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const dir=await mkdtemp(join(tmpdir(),'cj24-v4-smoke-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[`--user-data-dir=${dir}`,'--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
let ws;
try{
 let endpoint;for(let i=0;i<80;i++){try{const a=(await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n');endpoint=Number(a[0]);if(endpoint)break}catch(e){}await sleep(100)}if(!endpoint)throw Error('Chrome CDP unavailable');
 const tabs=await (await fetch(`http://127.0.0.1:${endpoint}/json/list`)).json();const page=tabs.find(t=>t.type==='page');if(!page)throw Error('CDP page unavailable');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 let id=0;const waiting=new Map();ws.addEventListener('message',ev=>{let d;try{d=JSON.parse(ev.data)}catch{return}if(!d.id)return;const x=waiting.get(d.id);if(x){waiting.delete(d.id);d.error?x.reject(new Error(JSON.stringify(d.error))):x.resolve(d.result)}});
 const call=(method,params={})=>new Promise((res,rej)=>{const n=++id;waiting.set(n,{resolve:res,reject:rej});ws.send(JSON.stringify({id:n,method,params}))});
 async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result?.value}
 await call('Page.enable');await call('Runtime.enable');
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const orig=window.fetch;window.__paid=false;window.__checkout=false;window.__methods=['cartao'];window.fetch=(input,options)=>{const u=String(typeof input==='string'?input:input?.url||'');if(!u.startsWith('https://triagem-api.onrender.com'))return orig(input,options);let d={ok:true};if(u.endsWith('/oferta/consultar'))d={ok:true,estado:window.__paid?'confirmada':window.__checkout?'aguardando_pagamento':'ofertada',metodos_disponiveis:window.__methods,profissional:'Médico fictício',horario:new Date(Date.now()+300000).toISOString(),valor_centavos:11990,expira_em:new Date(Date.now()+600000).toISOString(),metodo:'pix',codigo:'PIX-FICTICIO'};if(u.endsWith('/oferta/checkout')){window.__checkout=JSON.parse(options.body);d={ok:true,metodo:'pix',codigo:'PIX-FICTICIO'};}if(u.endsWith('/api/paciente/agendamentos'))d={ok:true,agendamentos:[{id:100,profissional_nome:'Médico fictício',tipo_consulta:'Psiquiatria',modulo:'especialista',modalidade:'chat',horario_agendado:new Date(Date.now()+300000).toISOString(),valor_cobrado:119.9,pagamento_status:'confirmado',status:'confirmado',link_sessao:null}]};if(u.endsWith('/api/consulta/100'))d={ok:true,agendamento:{id:100,profissional_nome:'Médico fictício',tipo_consulta:'Psiquiatria',modalidade:'chat',horario_agendado:new Date(Date.now()+300000).toISOString(),status:'confirmado'},mensagens:[]};if(u.endsWith('/mensagem')){window.__message={method:options.method,body:JSON.parse(options.body)};d={ok:true};}return Promise.resolve(new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}}));};})()`});
 await call('Page.navigate',{url:`http://127.0.0.1:${port}/especialistas/confirmar/index.html#fake-signed-token`});await sleep(800);
 const cardOnly=await evaluate(`(()=>document.querySelector('#payment button[value=pix]').hidden&&!document.querySelector('#payment button[value=cartao]').hidden)()`);if(!cardOnly)throw Error('disabled Pix not hidden');console.log('CARD_ONLY_GATE_UI_OK');
 await evaluate("window.__methods=['pix','cartao']");await sleep(8200);
 let ok=await evaluate(`(()=>{if(document.getElementById('payment').hidden)return false;document.getElementById('email').value='teste@example.invalid';document.getElementById('cpf').value='52998224725';document.querySelector('#payment button').click();return true})()`);if(!ok)throw Error('checkout not visible');await sleep(350);
 const p=await evaluate(`({pix:document.getElementById('pixCode').value,request:window.__checkout,fragment:location.hash})`);if(p.pix!=='PIX-FICTICIO'||p.request?.metodo!=='pix'||p.fragment)throw Error('Pix UI or token stripping failed');
 await evaluate('window.__paid=true');await sleep(8200);if(!await evaluate(`!document.getElementById('portal').hidden`))throw Error('confirmed portal missing');console.log('OFFER_PAYMENT_WEB_OK');
 await call('Page.navigate',{url:`http://127.0.0.1:${port}/paciente.html`});await sleep(800);
 await evaluate(`(()=>{localStorage.setItem('pac_token','FAKE');entrarApp({nome:'Teste',email:'teste@example.invalid'});})()`);await sleep(450);
 ok=await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Entrar no chat'));if(!b)return false;b.click();return true})()`);if(!ok)throw Error('chat without video link not visible');await sleep(350);
 await evaluate(`(()=>{document.getElementById('msg-texto').value='Texto fictício';enviarMensagem()})()`);await sleep(350);
 const sent=await evaluate('window.__message');if(sent?.method!=='POST'||sent?.body?.texto!=='Texto fictício')throw Error('patient chat send failed');console.log('PATIENT_CHAT_WEB_OK');
}catch(e){console.error(e.stack||e);process.exitCode=1}finally{ws?.close();chrome.kill('SIGTERM');server.close();await rm(dir,{recursive:true,force:true}).catch(()=>{})}
