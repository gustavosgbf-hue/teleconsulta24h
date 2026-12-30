const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),assert=require('assert/strict');
(async()=>{
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-background-networking','--no-sandbox']});
for(const [file,mode] of [['renovacao-de-receita.html','repeat'],['renovacao-de-receita/index.html','repeat'],['renovacao-de-receita/index.html','julie']]){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 let calls=[], paid=false;
 const url='https://consultaja24h.com.br/'+file;
 const html=fs.readFileSync(require('path').join(__dirname,'..',file),'utf8');
 await page.route('**/*', async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(req.url()===url)return route.fulfill({status:200,contentType:'text/html',body:html});
   if(u.hostname!=='triagem-api.onrender.com')return route.abort();
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   calls.push({p,method:req.method(),auth:req.headers()['authorization'],data:req.postDataJSON?.()});
   let data;
   if(p==='/api/paciente/me')data={ok:true,paciente:{nome:'Paciente Ficticio',cpf:'52998224725',tel:'11912345678',email:'ficticio@example.invalid'}};
   else if(p==='/api/paciente/renovacao-inteligente')data={ok:true,pedidos:[{id:42,medicamentos:'Medicamento fictício 1 mg',data_nascimento:'01/01/1990',completed_at:'2026-12-01T12:00:00Z',tipo_receita:'branca'}]};
   else if(p==='/api/paciente/renovacao-inteligente/retomar'){assert.equal(req.postDataJSON().handoff,'fake-guided-handoff');assert.equal(req.headers()['authorization'],'Bearer fake-auth');data={ok:true,pedido:{id:43,nome:'Paciente Ficticio',cpf:'52998224725',tel:'11912345678',email:'ficticio@example.invalid',medicacoes:'Medicamento fictício 1 mg',data_nascimento:'01/01/1990'},valorCentavos:5990,documentReused:true,enderecoToken:'fake-order-token'};}
   else if(p==='/api/renovacao/criar-pre'){assert.equal(req.postDataJSON().sourceId,42);assert.equal(req.postDataJSON().reuseDocument,true);assert.equal(req.headers()['authorization'],'Bearer fake-auth');data={ok:true,atendimentoId:43,valorCentavos:5990,documentReused:true,enderecoToken:'fake-order-token'};}
   else if(p==='/api/renovacao/pagbank/order'){assert.equal(req.postDataJSON().atendimentoId,43);assert.equal(req.headers()['authorization'],'Bearer fake-auth');paid=true;data={ok:true,order_id:'FAKE',qr_code_text:'fake-pix-not-payable',valor:59.9};}
   else if(p==='/api/renovacao/43/status'){assert.equal(req.headers()['authorization'],'Bearer fake-auth');data={ok:true,pagamento_status:paid?'confirmado':'pendente'};}
   else if(p==='/api/renovacao/43/endereco-residencial'){assert(paid);assert.equal(req.headers()['authorization'],'Bearer fake-order-token');data={ok:true};}
   else return route.fulfill({status:404,headers,json:{ok:false}});
   return route.fulfill({status:200,headers,json:data});
 });
 await page.addInitScript(()=>localStorage.setItem('cj_paciente_token','fake-auth'));
 await page.goto(url+(mode==='julie'?'#retomar=fake-guided-handoff':''),{waitUntil:'domcontentloaded'});
 if(mode==='julie'){await page.locator('#step7.active').waitFor();}else{
 await page.evaluate(()=>abrirModal());
 await page.locator('.rxpick__opt[data-rx="branca"]').click();
 await page.locator('#btnStep1').click();
 await page.getByRole('button',{name:/Renovação de/}).waitFor();
 assert.equal(calls.filter(c=>c.p==='/api/paciente/renovacao-inteligente').length,1);
 await page.getByRole('button',{name:/Renovação de/}).click();
 await page.getByRole('button',{name:'Enviar outra receita'}).click();
 assert.equal(await page.evaluate(()=>SOLIC.sourceId),null);
 assert.equal(await page.locator('#iMeds').inputValue(),'');
 await page.getByRole('button',{name:/Renovação de/}).click();
 await page.locator('#step2 button.btn-modal').click();
 await page.locator('#step3 button.btn-modal').click();
 await page.locator('#renovReusar').check();
 await page.locator('#btnStep4').click();
 }
 assert(!(await page.locator('#renovEnderecoFinal').isVisible()));
 await page.locator('#cTermos').check();
 await page.locator('#btnPagar').click();
 await page.locator('#renovEnderecoFinal').waitFor({state:'visible',timeout:20000});
 for(const [k,v] of Object.entries({rCep:'65000000',rRua:'Rua Fictícia',rNumero:'1',rBairro:'Bairro',rCidade:'Cidade',rUf:'MA'}))await page.locator('#'+k).fill(v);
 await page.locator('#rEnderecoSalvar').click();await page.getByText('Endereço salvo.',{exact:true}).waitFor();
 assert.equal(calls.filter(c=>c.p==='/api/renovacao/criar-pre').length,mode==='julie'?0:1);
 assert.equal(calls.filter(c=>c.p==='/api/paciente/renovacao-inteligente/retomar').length,mode==='julie'?1:0);
 assert.equal(calls.filter(c=>c.p==='/api/renovacao/pagbank/order').length,1);
 assert.equal(calls.filter(c=>c.p==='/api/renovacao/upload-anexo').length,0);
 assert.equal(calls.filter(c=>c.p==='/api/renovacao/43/endereco-residencial').length,1);
 console.log(file+' '+mode+': PASS web browser complete mock flow (no external network/charge)');
 await page.close();
}
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
