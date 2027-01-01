import { chromium } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8795';
const out = process.env.OUT || '/tmp/esp/';
const H = 3600000, now = Date.now();
const iso = ms => new Date(Math.ceil((now + ms) / 1800000) * 1800000).toISOString();
const slots = [iso(2 * H), iso(2.5 * H), iso(3 * H), iso(26 * H), iso(27 * H), iso(50 * H)];
const docs = JSON.parse(fs.readFileSync('new URL('./especialistas-vitrine.fixture.json', import.meta.url)', 'utf8')).especialistas;
const ed = docs.find(d => d.id === 18); ed.horarios = slots.slice(0, 3);

const results = [];
const check = (name, cond) => { results.push([cond ? 'OK ' : 'FALHOU', name]); };

async function run({ width, height, mobile }, label, scenario) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: !!mobile, hasTouch: !!mobile, locale: 'pt-BR', timezoneId: 'America/Fortaleza', colorScheme: 'light' });
  const page = await ctx.newPage();
  const external = [], calls = [];
  const state = { flag: true, taken: new Set(), reserveCount: 0, conflictOnce: false };
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'triagem-api.onrender.com') {
      const p = u.pathname, m = route.request().method();
      calls.push(m + ' ' + p + (m === 'POST' ? ' ' + (route.request().postData() || '') : ''));
      const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (p === '/api/especialistas/vitrine') return json(200, { ok: true, especialistas: docs });
      if (p === '/api/especialistas/funil') return route.fulfill({ status: 204 });
      if (p.startsWith('/api/especialistas/v4/agenda/') && m === 'GET') {
        if (!state.flag) return json(404, { ok: false, error: 'Agendamento direto ainda indisponível.' });
        const id = Number(p.split('/').pop());
        const hs = id === 18 ? slots.filter(s => !state.taken.has(s)) : [];
        return json(200, { ok: true, especialista_id: id, modalidade: 'chat', valor_centavos: 11990, metodos_disponiveis: ['pix', 'cartao'], horarios: hs });
      }
      if (p === '/api/especialistas/v4/agenda/reservar') {
        const b = JSON.parse(route.request().postData());
        state.reserveCount++;
        if (state.conflictOnce) { state.conflictOnce = false; state.taken.add(b.horario); return json(409, { ok: false, error: 'Este horário acabou de ser reservado. Escolha outro.' }); }
        state.taken.add(b.horario);
        return json(200, { ok: true, estado: 'reservada', horario: b.horario, expira_em: new Date(Date.now() + 15 * 60000).toISOString(), oferta_token: 'aaa.bbb.ccc' });
      }
      if (p === '/api/especialistas/solicitacoes') { const b = JSON.parse(route.request().postData()); return json(200, { ok: true, id: b.request_id, status: 'pendente' }); }
      if (p === '/api/especialistas/v4/oferta/consultar') return json(200, { ok: true, estado: state.pago ? 'confirmada' : 'ofertada', tipo: 'agendado', modalidade: 'chat', profissional: 'Dr. Edilton Duarte', horario: slots[1], valor_centavos: 11990, metodos_disponiveis: ['pix', 'cartao'], expira_em: new Date(Date.now() + 14 * 60000).toISOString(), metodo: null });
      if (p === '/api/especialistas/v4/oferta/checkout') { const b = JSON.parse(route.request().postData()); return json(200, { ok: true, estado: 'aguardando_pagamento', metodo: b.metodo, codigo: b.metodo === 'pix' ? '00020126580014BR.GOV.BCB.PIX0136teste-ficticio-sem-valor5204000053039865406119.905802BR6304ABCD' : 'https://checkout.stripe.com/c/pay/teste_ficticio' }); }
      return json(404, { ok: false });
    }
    external.push(u.hostname);
    return route.abort();
  });
  try { await scenario(page, state, calls); }
  catch (e) { check(label + ': erro ' + e.message.split('\n')[0], false); await page.screenshot({ path: out + label + '-erro.png' }).catch(() => {}); }
  const ads = external.filter(h => /google|doubleclick|facebook|fbcdn|bing|clarity|analytics/.test(h));
  check(label + ': nenhuma chamada a plataformas de anúncio (' + [...new Set(external)].join(',') + ')', ads.length === 0);
  await browser.close();
  return calls;
}

// 1. Desktop, todas as especialidades
await run({ width: 1360, height: 900 }, 'desk', async page => {
  await page.goto(BASE + '/especialistas/?utm_source=google&utm_medium=cpc');
  await page.waitForSelector('.card');
  await page.waitForTimeout(700);
  await page.screenshot({ path: out + 'desk-topo.png' });
  const cards = await page.$$eval('.card .nome', n => n.map(x => x.textContent));
  check('desk: 7 especialistas aparecem (inclusive sem horário)', cards.length === 7);
  check('desk: quem tem horário vem primeiro', cards[0] === 'Dr. Edilton Duarte');
  check('desk: nome do cadastro normalizado na tela', cards.includes('Dr. Diego S Coelho'));
  const dispo = await page.$eval('.card .dispo', n => n.textContent);
  check('desk: próximo horário real no card (' + dispo + ')', /Próximo: hoje/.test(dispo));
  check('desk: UTM preservada na URL', page.url().includes('utm_source=google'));
  await page.click('.chip:has-text("Ortopedia")');
  check('desk: filtro especialidade', (await page.$$('.card')).length === 2 && page.url().includes('especialidade=ortopedia') && page.url().includes('utm_source=google'));
  await page.click('.chip:has-text("Todas")');
  await page.check('#fHorario');
  check('desk: filtro só com horário', (await page.$$('.card')).length === 1);
  await page.uncheck('#fHorario');
  await page.evaluate(() => window.scrollTo(0, 520));
  await page.waitForTimeout(400);
  await page.screenshot({ path: out + 'desk-lista.png' });
  // perfil + horário
  await page.click('.card:has-text("Edilton")');
  await page.waitForSelector('.hora');
  await page.waitForTimeout(500);
  check('desk: perfil abre na própria página', page.url().startsWith(BASE + '/especialistas/'));
  check('desk: só chat oferecido (vídeo não liberado)', (await page.$$('.modo')).length === 1);
  await page.click('.hora >> nth=1');
  await page.screenshot({ path: out + 'desk-perfil.png' });
});

// 2. Mobile, psiquiatria pela URL, reserva completa até o checkout
const calls2 = await run({ width: 390, height: 844, mobile: true }, 'mob', async (page, state, calls) => {
  await page.goto(BASE + '/especialistas/?especialidade=psiquiatria&gclid=TESTE');
  await page.waitForSelector('.card');
  await page.waitForTimeout(700);
  await page.screenshot({ path: out + 'mob-topo.png' });
  check('mob: psiquiatria pré-selecionada', (await page.$$('.card')).length === 2 && (await page.textContent('h1')).includes('Psiquiatra'));
  await page.evaluate(() => document.querySelector('#especialistas').scrollIntoView());
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'mob-lista.png' });
  await page.click('.card:has-text("Edilton")');
  await page.waitForSelector('.hora');
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + 'mob-perfil.png' });
  // tentar sem horário
  await page.click('button:has-text("Reservar e ir para o pagamento")');
  check('mob: exige escolher horário', await page.isVisible('text=Escolha um horário para continuar.'));
  // concorrência: a primeira tentativa perde o horário
  state.conflictOnce = true;
  await page.click('.hora >> nth=0');
  await page.fill('#rNome', 'Paciente Teste');
  await page.fill('#rContato', 'teste@example.invalid');
  await page.check('.consent input');
  await page.click('button:has-text("Reservar e ir para o pagamento")');
  await page.waitForSelector('text=acabou de ser reservado');
  const horas = await page.$$('.hora');
  check('mob: horário disputado some e aparece aviso (' + horas.length + ' horários)', horas.length === 2);
  await page.screenshot({ path: out + 'mob-conflito.png' });
  await page.click('.hora >> nth=0');
  await page.fill('#rNome', 'Paciente Teste');
  await page.fill('#rContato', 'teste@example.invalid');
  await page.check('.consent input');
  await page.evaluate(() => document.querySelector('.resumo-final').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: out + 'mob-dados.png' });
  await Promise.all([page.waitForURL('**/especialistas/confirmar/**'), page.click('button:has-text("Reservar e ir para o pagamento")')]);
  
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + 'mob-checkout.png' });
  const body = await page.textContent('body');
  check('mob: segue para o checkout V4 com o token (' + calls.filter(c=>c.includes('oferta')).length + ' chamadas de oferta)', page.url().includes('/especialistas/confirmar/') && /Confirme seu horário/.test(body) && /Edilton/.test(body));
  check('mob: checkout mostra Pix e cartão', /Pix/i.test(body) && /cart/i.test(body));
  const res = calls.filter(c => c.includes('/agenda/reservar')).map(c => JSON.parse(c.split(' ').slice(2).join(' ')));
  check('mob: mesmo protocolo não é reutilizado após conflito', res.length === 2 && res[0].request_id !== res[1].request_id);
  check('mob: reserva não manda especialidade nem dados clínicos', res.every(r => !('especialidade' in r) && Object.keys(r).sort().join() === 'consentimento,contato,especialista_id,horario,nome,request_id'));
});
const funilMob = calls2.filter(c => c.includes('/funil')).map(c => JSON.parse(c.split(' ').slice(2).join(' ')).etapa);
check('mob: funil interno registra área, médico, quero e enviou (' + funilMob.join(',') + ')', ['area', 'medico', 'quero', 'enviou'].every(e => funilMob.includes(e)));

// 3. Checkout Pix e cartão (página V4 existente, mocks)
await run({ width: 390, height: 844, mobile: true }, 'pag', async (page, state, calls) => {
  await page.goto(BASE + '/especialistas/confirmar/#aaa.bbb.ccc');
  await page.waitForTimeout(1200);
  const inputs = await page.$$('form#payment input');
  const txt = await page.$$eval('form#payment input', n => n.map(i => i.name || i.id));
  for (const i of await page.$$('form#payment input')) {
    const n = (await i.getAttribute('name')) || (await i.getAttribute('id')) || '';
    if (/mail/i.test(n)) await i.fill('teste@example.invalid');
    else if (/cpf/i.test(n)) await i.fill('529.982.247-25');
  }
  const pixBtn = await page.$('form#payment button:has-text("Pix")');
  if (pixBtn) { await pixBtn.click(); await page.waitForTimeout(1200); }
  await page.screenshot({ path: out + 'pag-pix.png' });
  const ck = calls.filter(c => c.includes('/oferta/checkout'));
  check('pag: Pix gera código pelo checkout V4 (' + txt.join(',') + ')', ck.some(c => c.includes('"metodo":"pix"')));
});

// 4. Sem horário aberto (Diego) e reserva direta desligada (flag)
await run({ width: 390, height: 844, mobile: true }, 'pedido', async (page, state, calls) => {
  await page.goto(BASE + '/especialistas/?especialidade=ortopedia');
  await page.waitForSelector('.card');
  await page.click('.card:has-text("Diego")');
  await page.waitForSelector('text=Melhor período');
  check('pedido: sem horário mostra "Solicitar disponibilidade" e não simula horários', (await page.$$('.hora')).length === 0 && await page.isVisible('.folha button:has-text("Solicitar disponibilidade")'));
  await page.fill('#sNome', 'Paciente Teste');
  await page.fill('#sContato', '(98) 99999-0000');
  await page.check('.consent input');
  await page.click('.periodos .chip:has-text("Noite")');
  await page.screenshot({ path: out + 'pedido-form.png' });
  await page.click('.folha button:has-text("Solicitar disponibilidade")');
  await page.waitForSelector('text=Pedido enviado');
  await page.screenshot({ path: out + 'pedido-ok.png' });
  const sol = calls.filter(c => c.includes('/solicitacoes')).map(c => JSON.parse(c.split(' ').slice(2).join(' ')))[0];
  check('pedido: solicitação usa o endpoint existente com o profissional (' + JSON.stringify({ ...sol, nome: '-', contato: '-' }) + ')', sol && sol.especialista_id === 19 && sol.preferencia === 'noite' && sol.contato === '98999990000');
  await page.click('[data-fechar] >> nth=1');
  state.flag = false;
  await page.click('.chip:has-text("Todas")');
  await page.click('.card:has-text("Edilton")');
  await page.waitForSelector('text=Melhor período');
  check('pedido: com a reserva direta desligada cai no pedido de horário', (await page.$$('.hora')).length === 0);
});

// 5. Tema escuro e tablet
await run({ width: 820, height: 1180 }, 'tab', async page => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(BASE + '/especialistas/');
  await page.waitForSelector('.card');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + 'tab-escuro.png' });
  check('tab: sem rolagem horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
await run({ width: 360, height: 740, mobile: true }, 'mini', async page => {
  await page.goto(BASE + '/especialistas/');
  await page.waitForSelector('.card');
  check('mini: sem rolagem horizontal em 360px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

// 6. /consulta preservada
await run({ width: 390, height: 844, mobile: true }, 'consulta (tags da página atual, sem mudança)', async page => {
  const r = await page.goto(BASE + '/consulta/');
  check('consulta: página atual continua abrindo', r.status() === 200 && (await page.title()).length > 0);
  const r2 = await page.goto(BASE + '/especialistas/psiquiatria/');
  await page.waitForURL('**/especialistas/?especialidade=psiquiatria**');
  check('atalho /especialistas/psiquiatria/ leva à landing filtrada', true);
});

console.log(results.map(r => r.join(' ')).join('\n'));
