import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const profile=mkdtempSync(resolve(tmpdir(),'cj24-app-retention-'));
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--no-first-run','--remote-debugging-port=9537','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const web=spawn('python3',['-m','http.server','8537','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let socket;
try{
  await delay(1700);
  const [page]=await (await fetch('http://127.0.0.1:9537/json/list')).json();
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r=>socket.addEventListener('open',r,{once:true}));
  let seq=0;const pending=new Map();
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}});
  const send=(method,params={})=>new Promise(r=>{const id=++seq;pending.set(id,r);socket.send(JSON.stringify({id,method,params}))});
  const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};
  const until=async expr=>{for(let i=0;i<50;i++){if(await run(expr))return;await delay(200)}throw Error('timeout '+expr)};
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const sp=new URLSearchParams(location.search),scene=sp.get('case')||'generic';
    window.__events=[];window.__storeNavigation=[];sessionStorage.removeItem('cj_end_app_card_view_101_botao_final_v9');
    if(scene==='native')window.ReactNativeWebView={postMessage(){}};
    localStorage.setItem('cj_ak_101','abcdefghijklmnopqrstuvwx');
    localStorage.setItem('cj_paciente_token','test-patient-token');
    // No network API calls or customer data. Every real endpoint is mocked.
    const json=(x,status=200)=>Promise.resolve(new Response(status===204?null:JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}}));
    const nativeFetch=window.fetch;
    window.fetch=async(u,o={})=>{
      const url=new URL(String(u),location.href);
      if(url.origin===location.origin)return nativeFetch(u,o);
      if(!url.hostname.includes('triagem-api.onrender.com'))return json({},404);
      const p=url.pathname;
      const at={id:101,status:'encerrado',pagamento_status:scene==='pending'?'pendente':'confirmado',tipo:'chat',nome:'Paciente Teste',medico_id:1,medico_nome:'Médico Teste',tel:'',cpf:'',email:'',encerrado_em:new Date().toISOString()};
      if(p==='/api/funil/evento'){window.__events.push(JSON.parse(o.body));return json({},204)}
      if(p==='/api/atendimento/status/101')return json({ok:true,atendimento:at,fila:{}});
      if(p==='/api/atendimento/101/reabertura')return json({ok:true,reabertura:{status:'indisponivel',pode_solicitar:false,chat_aberto:false}});
      if(p.startsWith('/api/chat/101'))return json({ok:true,mensagens:scene==='docs'?[{autor:'medico',arquivo_tipo:'pdf',arquivo_url:'https://example.invalid/test.pdf',arquivo_nome:'Documento teste'}]:[]});
      return json({ok:true,fila:[],agendamentos:[],historico:[],solicitacoes:[],disponivel:true});
    };
    navigator.sendBeacon=()=>true;
    document.addEventListener('click',function(e){const a=e.target.closest('a[target="_blank"]');if(a){e.preventDefault();window.__storeNavigation.push(a.href)}},true);
  `});
  const UA_ANDROID='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const UA_IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  async function nav(scene,ua,width=390){
    await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<800});
    await send('Emulation.setUserAgentOverride',{userAgent:ua});
    await send('Page.navigate',{url:'http://127.0.0.1:8537/atendimento/?consulta=101&case='+scene+'&n='+Date.now()});
    await until("document.querySelector('#s-encerrado.active')");
  }
  for(const [ua,store,hostname] of [[UA_ANDROID,'google','play.google.com'],[UA_IOS,'apple','apps.apple.com']]){
    await nav('generic',ua,320);
    await until("document.querySelector('.cj-end-next-link')");
    const info=await run(`(()=>{const a=document.querySelector('.cj-end-next-link');return{label:a.textContent,url:a.href,rel:a.rel,height:a.getBoundingClientRect().height,width:a.getBoundingClientRect().right,sub:getComputedStyle(document.querySelector('.cj-end-cta-v6__sub')).display,num:document.querySelectorAll('.cj-end-cta-v6').length,area:!!document.querySelector('[data-end="area"]')}})()`);
    assert.match(info.label,/Baixar aplicativo grátis/);
    assert.equal(new URL(info.url).hostname,hostname);
    assert.ok(!info.url.includes('consulta=101')&&!info.url.includes('cpf='));
    assert.ok(info.rel.includes('noreferrer')&&info.height>=44&&info.width<=320);
    assert.equal(info.sub,'block');assert.equal(info.num,1);assert.ok(info.area);
    await until("window.__events.some(e=>e.evento==='app_card_view')");
    assert.equal(await run("window.__events.filter(e=>e.evento==='app_card_view'&&e.metadata.layout==='botao_final_v9').length"),1);
    if(store==='google'){const ref=new URLSearchParams(new URL(info.url).searchParams.get('referrer'));assert.equal(ref.get('utm_content'),'cta_app_v9');assert.equal(ref.get('utm_medium'),'owned')}
    await run(`document.querySelector('.cj-end-next-link').click()`);
    await until("window.__events.some(e=>e.evento==='app_card_click')");
    const evt=await run("window.__events.find(e=>e.evento==='app_card_click')");
    assert.equal(evt.metadata.layout,'botao_final_v9');assert.equal(evt.metadata.loja,store);
    assert.equal(await run("document.querySelector('#s-encerrado.active')!==null"),true);
    console.log('OK genérico',store);
    await run("document.querySelector('#s-encerrado').dataset.reaberturaSemOferta='true'");
    await until("document.querySelector('.cj-end-next-link')===null");
  }
  await nav('docs',UA_ANDROID);
  await until("document.querySelector('.cj-save-docs__btn')");
  assert.equal(await run("document.querySelector('.cj-end-next-link')===null&&document.querySelector('.enc-documento')!==null"),true);
  console.log('OK documentos, sem duplicação');
  await nav('pending',UA_IOS);
  await delay(5000);
  assert.equal(await run("document.querySelector('.cj-end-next-link')===null&&document.querySelector('.cj-save-docs__btn')===null"),true);
  console.log('OK sem pagamento confirmado');
  await nav('native',UA_ANDROID);
  await until("document.querySelector('.cj-end-cta-v6')");
  assert.equal(await run("document.querySelector('.cj-end-next-link')===null"),true);
  assert.equal(await run("window.__events.some(e=>e.evento.startsWith('app_card_'))"),false);
  console.log('OK app nativo não alterado');
}finally{
  if(socket)socket.close();chrome.kill();web.kill();await delay(250);rmSync(profile,{recursive:true,force:true});
}
