const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const ROOT=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.join(ROOT,pathname);
  try{
    if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    const mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'};
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end()}
});
(async()=>{
 let browser;
 try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'chrome',headless:true});
  const fixture={key:'especialidade-teste',area:'Especialidade Teste',name:'Profissional Fictício',specialty:'Especialidade de teste',credentials:'Registro fictício',initials:'PF',id:12345,agendavel:true,modalidades:[{id:'video',valor_centavos:29990}]};
  for(const route of ['/', '/consulta/'])for(const width of [360,1280])for(const mode of ['remote','future','fail','empty','surgery']){
    const page=await browser.newPage({viewport:{width,height:900}});
    let mockSubmission=null;
    // Open the shadow root only in the test to inspect the existing private request form.
    await page.addInitScript(()=>{const original=Element.prototype.attachShadow;Element.prototype.attachShadow=function(opts){return original.call(this,{...opts,mode:'open'})}});
    await page.route('**/*',async r=>{
      const requested=r.request().url();
      if(requested.endsWith('/api/especialistas/vitrine')){
        if(mode==='fail')return r.abort();
        return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},json:{ok:true,especialistas:mode==='empty'?[]:[mode==='future'?{...fixture,agendavel:false,prices:{video:'R$ 299,90'}}:mode==='surgery'?{...fixture,key:'cirurgia-geral',area:'Cirurgia Geral',specialty:'Cirurgia Geral',name:'Dra. Fictícia Cirurgia',credentials:'CRM-MA 12345 · RQE 54321',agendavel:false,id:undefined,horarios:[],modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]}:fixture]}});
      }
      if(requested.endsWith('/api/especialistas/solicitacoes')){mockSubmission=r.request().postDataJSON();return r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',json:{ok:true,id:1,status:'pendente'}})}
      if(requested.startsWith(url+'/'))return r.continue();
      return r.abort();
    });
    await page.goto(url+route,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!document.querySelector('.cjx-care__list[aria-busy], .home-specialties__grid[aria-busy]'));
    if(mode==='empty'){
      assert.equal(await page.locator('[data-cj-specialty]').count(),0);
      assert.equal(await page.locator('.cj-all').count(),0);
      assert.equal(await page.getByText('Novos especialistas em breve.').count(),1);
    }else{
      const count=mode==='fail'?4:1;
      assert.equal(await page.locator('[data-cj-specialty]').count(),count);
      assert.equal(await page.locator('[data-cj-specialty=cirurgia-geral]').count(),mode==='surgery'?1:0);
      await page.locator('.cj-all__toggle').click();
      await page.waitForFunction(()=>document.querySelector('.cj-all').classList.contains('is-open'));
      await page.waitForTimeout(400);
      assert.equal(await page.locator('.cj-all__count').textContent(),mode==='fail'?'5':'1');
      assert.equal(await page.locator('.cj-all__chips button').count(),count+1);
      await page.locator('.cj-all__chips button').last().click();
      assert.equal(await page.locator('.cj-all__rows .cj-doc-row').count(),1);
      await page.locator('.cj-all__rows .cj-doc-row').click();
      const name=await page.locator('#cj-specialist-profile-name').textContent();
      assert.equal(name,mode==='fail'?'Dr. Jetro da Silva Torquato Costa':mode==='surgery'?'Dra. Fictícia Cirurgia':fixture.name);
      if(mode==='surgery'){
        const card=page.locator('[data-cj-specialty=cirurgia-geral]');
        assert.match(await card.innerText(),/Cirurgia Geral/);
        assert.match(await card.locator('svg path').getAttribute('d'),/^m4 19/);
        assert.equal(await page.locator('.cj-specialist-sheet__slot').count(),0);
        assert.match(await page.locator('.cj-specialist-sheet__credentials').textContent(),/RQE 54321/);
        assert.match(await page.locator('.cj-specialist-sheet__preco').innerText(),/119,90/);
      }
      await page.locator('.cj-specialist-sheet__cta').click();
      assert.equal(await page.locator('.cj-specialist-request input[value="video"]').isVisible(),true);
      if(mode==='remote'||mode==='future'){
        assert.equal(await page.locator('.cj-specialist-request input[value="chat"]').isDisabled(),true);
        assert.equal(await page.locator('.cj-specialist-request input[value="chat"]').isVisible(),false);
        assert.match(await page.locator('.cj-specialist-request [data-price="video"]').textContent(),/299,90/);
      }
      if(mode==='future'){
        const form=page.locator('.cj-specialist-request form');
        await form.locator('input[value="video"]').check();
        await form.locator('input[name="nome"]').fill('Pessoa Teste');
        await form.locator('input[name="contato"]').fill('teste@example.invalid');
        await form.locator('input[name="consentimento"]').check();
        await form.locator('button[type="submit"]').click();
        await page.getByText('Solicitação enviada.',{exact:false}).waitFor({state:'visible'});
        assert.equal(mockSubmission.modalidade,'video');
        assert.equal(mockSubmission.especialidade,fixture.key);
        assert.deepEqual(Object.keys(mockSubmission).sort(),['consentimento','contato','especialidade','modalidade','nome','preferencia','request_id'].sort());
      }
      const bounds=await page.locator('dialog#cj-specialist-profile').boundingBox();
      assert.ok(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=width+1);
    }
    if(mode!=='future')assert.equal(mockSubmission,null);
    console.log(route,width,mode,'OK');
    await page.close();
  }
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
