/* ConsultaJa24h v7 — live consultation actions + post-consultation retention */
(function(){
  'use strict';
  var TOKEN_KEY='cj_paciente_token';
  var PLAY_STORE_URL='https://play.google.com/store/apps/details?id=com.consultaja24h.app';
  var APP_STORE_URL='https://apps.apple.com/app/consultaj%C3%A124h/id6803718849';
  function isAndroid(){return /android/i.test(navigator.userAgent||'')}
  function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent||'')||(/Macintosh/i.test(navigator.userAgent||'')&&navigator.maxTouchPoints>1)}
  function isNativeApp(){return !!window.ReactNativeWebView||/ConsultaJa24hApp/i.test(navigator.userAgent||'')}
  function trackAppDownload(source,store){try{window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:store==='apple'?'app_store_click':'google_play_click',app_store:store==='apple'?'app_store':'google_play',source:source||'pos_consulta'})}catch(e){}}
  function hasToken(){try{return !!localStorage.getItem(TOKEN_KEY)}catch(e){return false}}
  function q(s,r){return (r||document).querySelector(s)}
  function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function icon(name){
    var m={
      account:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3"/><path d="M5 20c.7-4 3.2-6 7-6s6.3 2 7 6"/></svg>',
      docs:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5"/></svg>',
      apple:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.1 12.6c0-2 1.6-3 1.7-3.1-.9-1.4-2.3-1.6-2.8-1.6-1.2-.1-2.3.7-2.9.7-.6 0-1.5-.7-2.5-.7-1.3 0-2.6.8-3.3 1.9-1.4 2.4-.4 5.9 1 7.8.7.9 1.4 1.9 2.4 1.8.9 0 1.3-.6 2.5-.6s1.5.6 2.5.6 1.7-.9 2.4-1.8c.8-1 1.1-2 1.1-2.1-.1 0-2.1-.8-2.1-2.9ZM15.3 6.5c.6-.7 1-1.7.9-2.7-.9.1-1.9.6-2.5 1.3-.6.6-1.1 1.6-1 2.5 1 .1 2-.4 2.6-1.1Z"/></svg>',
      play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00C8F8" d="M3 2v20l10-10z"/><path fill="#00D87C" d="M3 2 17 9l-4 3z"/><path fill="#FFCA28" d="m13 12 4 3-14 7z"/><path fill="#F44336" d="m17 9 4 2.3c.6.4.6 1 0 1.4L17 15l-4-3z"/></svg>',
      device:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/></svg>',
      link:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/></svg>',
      plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
      renew:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 7a8 8 0 1 0 1 7"/><path d="M20 3v4h-4"/></svg>',
      more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.55"/><circle cx="12" cy="12" r="1.55"/><circle cx="19" cy="12" r="1.55"/></svg>',
      chevron:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>'
    };return m[name]||m.account;
  }
  function googlePlayMark(){
    return '<svg class="cj-end-play-mark" viewBox="0 0 32 36" aria-hidden="true"><path fill="#00d7fe" d="M2 2.6v30.8c0 1.8 2 2.8 3.4 1.7L22.8 18 5.4.9C4-.2 2 .8 2 2.6z"/><path fill="#00f076" d="M5.4.9 22.8 18l4.6-4.5L8.8.6C7.7-.2 6.4-.1 5.4.9z"/><path fill="#ffd900" d="m22.8 18-17.4 17.1c1 1 2.4 1.1 3.5.4l18.6-12.9-4.7-4.6z"/><path fill="#ff3a44" d="M29.6 16.1 27.4 14l-4.6 4 4.7 4.6 2.1-1.5c1.9-1.3 1.9-3.7 0-5z"/></svg>';
  }
  function mountEndAppStyle(){
    if(q('#cj-end-app-v7-style'))return;
    var s=document.createElement('style');s.id='cj-end-app-v7-style';
    s.textContent='#s-encerrado .cj-end-cta-v6.is-app{background:linear-gradient(145deg,#102b1c,#0b1d14)!important;border-color:#315a3a!important}#s-encerrado .cj-end-store-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:14px 0 5px!important}#s-encerrado .cj-end-store-badge{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;line-height:0;transition:transform .16s ease,opacity .16s ease}#s-encerrado .cj-end-store-badge:hover{transform:translateY(-1px);opacity:.94}#s-encerrado .cj-end-store-badge img{display:block;height:42px;width:auto}#s-encerrado .cj-end-cta-v6__micro{display:none!important}@media(max-width:760px){#s-encerrado .cj-end-cta-v6.is-app{padding:13px!important}#s-encerrado .cj-end-cta-v6__title{font-size:17px!important}#s-encerrado .cj-end-cta-v6__sub{display:none!important}#s-encerrado .cj-end-store-row{gap:6px!important;margin:10px 0 0!important}#s-encerrado .cj-end-store-badge img{height:32px!important}#s-encerrado .cj-end-cta-v6__actions{margin-top:10px!important;padding-top:10px!important}}';
    s.textContent+='#s-encerrado .cj-end-cta-v6.has-next-mobile .cj-end-cta-v6__sub{display:block!important;font-size:11px!important;line-height:1.4!important;margin:9px 0 0!important}#s-encerrado .has-next-mobile .cj-end-store-row{display:block!important}#s-encerrado .cj-end-next-link{display:flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:10px 12px;border-radius:9px;background:#9bea45;color:#18391a;text-decoration:none;font:650 13px/1.3 Outfit,sans-serif}#s-encerrado .cj-end-next-link svg{display:block;width:19px;height:19px;flex-shrink:0}#s-encerrado .cj-end-next-link svg:last-child{width:16px;margin-left:auto}#s-encerrado .cj-end-next-link:focus-visible{outline:2px solid #fff;outline-offset:2px}#s-encerrado .cj-end-next-note{margin:8px 0 0!important;text-align:center;color:#bdd1c1;font:400 11px/1.3 Outfit,sans-serif}';
    document.head.appendChild(s);
  }
  function mountRetentionClarityStyle(){
    if(q('#cj-retention-clarity-v8-style'))return;
    var s=document.createElement('style');s.id='cj-retention-clarity-v8-style';
    s.textContent='#s-encerrado .cj-end-access-guide{margin:17px 0 0;padding:15px 0 0;border-top:1px solid rgba(255,255,255,.11)}#s-encerrado .cj-end-access-guide__eyebrow{font:650 9px/1 Outfit,sans-serif;letter-spacing:.11em;color:#8fdc78}#s-encerrado .cj-end-access-guide__title{margin-top:6px;font:600 15px/1.25 Outfit,sans-serif;color:#eef6ef}#s-encerrado .cj-end-access-guide__steps{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:11px}#s-encerrado .cj-end-access-guide__step{display:flex;align-items:flex-start;gap:7px;padding:9px;border-radius:10px;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.06);font:500 10.5px/1.3 Outfit,sans-serif;color:#b9cabd}#s-encerrado .cj-end-access-guide__step b{display:grid;place-items:center;width:18px;height:18px;flex:0 0 18px;border-radius:50%;background:rgba(155,234,69,.12);color:#b9ef81;font-size:9px}#s-encerrado .cj-end-access-guide__note{margin-top:9px;font:400 10px/1.4 Outfit,sans-serif;color:#8fa197}@media(max-width:760px){#s-encerrado .cj-end-access-guide__steps{grid-template-columns:1fr;gap:6px}#s-encerrado .cj-end-access-guide__step{padding:8px 9px}.cj-live-app-cta{margin:8px 10px 0;display:grid;grid-template-columns:34px minmax(0,1fr) auto 24px;align-items:center;gap:8px;padding:8px 8px 8px 9px;border-radius:12px;background:linear-gradient(145deg,rgba(67,223,126,.075),rgba(8,20,15,.75));border:1px solid rgba(120,230,165,.13)}.cj-live-app-cta__icon{width:34px;height:34px;border-radius:8px}.cj-live-app-cta__copy{min-width:0}.cj-live-app-cta__copy strong{display:block;font:600 11px/1.2 Outfit,sans-serif;color:#eef6f0}.cj-live-app-cta__copy small{display:block;margin-top:2px;font:400 9px/1.25 Outfit,sans-serif;color:#8ea198}.cj-live-app-cta__link{padding:7px 9px;border-radius:8px;background:#9bea45;color:#102a15;text-decoration:none;font:700 9.5px/1 Outfit,sans-serif}.cj-live-app-cta__x{width:24px;height:24px;border:0;background:transparent;color:#698076;font:400 16px/1 sans-serif;padding:0}}';
    document.head.appendChild(s);
  }

  function doctorName(){
    var banner=q('#medicoNomeBanner'); if(banner&&banner.textContent.trim())return banner.textContent.trim();
    var p=q('#chatMedicoLabel'); var t=(p&&p.textContent)||'';
    var m2=t.match(/(?:Dr\.?|Dra\.?)\s+[^.]+/i); if(m2)return m2[0].trim();
    return 'Seu médico';
  }
  function closeMenu(immediate){var x=q('#cjMenuV6');if(!x)return;if(immediate){x.remove();return}if(x.classList.contains('is-closing'))return;x.classList.add('is-closing');setTimeout(function(){if(x.parentNode)x.remove()},220)}
  function go(url){setTimeout(function(){location.href=url},180)}
  function activateAccess(){closeMenu();if(hasToken())go('/conta/');else if(typeof window.cjBeginAccess==='function')window.cjBeginAccess()}
  function deviceAction(){closeMenu();if(isAndroid()){trackAppDownload('chat_menu','google');window.open(PLAY_STORE_URL,'_blank','noopener');return}if(isIOS()){trackAppDownload('chat_menu','apple');window.open(APP_STORE_URL,'_blank','noopener');return}if(typeof window.cjDeviceAction==='function')window.cjDeviceAction()}
  function copyLink(){closeMenu();try{if(typeof window.copiarLinkRetorno==='function')window.copiarLinkRetorno()}catch(e){}}
  function item(main,sub,key,ico){return '<button type="button" class="cj-menu-v6__item" data-cj-v6="'+key+'"><span class="cj-menu-v6__icon">'+icon(ico)+'</span><span class="cj-menu-v6__item-copy"><span class="cj-menu-v6__item-main">'+esc(main)+'</span>'+(sub?'<span class="cj-menu-v6__item-sub">'+esc(sub)+'</span>':'')+'</span><span class="cj-menu-v6__arrow">'+icon('chevron')+'</span></button>'}
  function group(label,html){return '<div class="cj-menu-v6__group"><div class="cj-menu-v6__group-label">'+esc(label)+'</div>'+html+'</div>'}
  function openRenewPip(){
    closeMenu(true);
    if(q('#cjRenewPip'))return;
    var modal=document.createElement('div');modal.id='cjRenewPip';modal.className='cj-renew-pip';
    modal.innerHTML='<div class="cj-renew-pip__sheet" role="dialog" aria-modal="true" aria-label="Solicitar renovação de receita"><div class="cj-renew-pip__head"><div><strong>Renovar receita</strong><small>Solicitação independente da consulta atual</small></div><button type="button" data-renew="expand" aria-label="Expandir ou reduzir janela">⤢</button><button type="button" data-renew="close" aria-label="Fechar">×</button></div><iframe title="Solicitar renovação de receita" loading="eager" src="/renovacao-de-receita/?utm_source=chat_menu&utm_medium=owned&utm_campaign=renovar_receita"></iframe><div class="cj-renew-pip__foot"><span>Sua consulta continua aberta ao fechar esta janela.</span><a href="/renovacao-de-receita/?utm_source=chat_menu&utm_medium=owned&utm_campaign=renovar_receita" target="_blank" rel="noopener">Abrir em outra aba</a></div></div>';
    modal.addEventListener('click',function(e){if(e.target===modal||e.target.closest('[data-renew="close"]')){modal.remove();return}if(e.target.closest('[data-renew="expand"]'))modal.classList.toggle('is-expanded')});
    document.body.appendChild(modal);
  }
  function openMenu(){
    closeMenu(true);
    var x=document.createElement('div');x.id='cjMenuV6';x.className='cj-menu-v6';
    var storeName=isIOS()?'App Store':isAndroid()?'Google Play':'seu celular';
    var storeIcon=isIOS()?'apple':isAndroid()?'play':'device';
    x.innerHTML='<div class="cj-menu-v6__sheet" role="dialog" aria-modal="true">'+'<div class="cj-menu-v6__grab"></div><div class="cj-menu-v6__head"><div><div class="cj-menu-v6__eyebrow">ConsultaJá24h</div><div class="cj-menu-v6__title">Ações da consulta</div></div><button type="button" class="cj-menu-v6__x" data-cj-v6="close" aria-label="Fechar">×</button></div>'+group('Sua consulta',item('Copiar link do atendimento','Continue de onde parou quando quiser','copy','link'))+'<div class="cj-menu-v6__app">'+item('Baixar o aplicativo','Mais praticidade para suas consultas · '+storeName,'device',storeIcon)+'</div>'+group('Quando precisar',item('Renovar receita','Solicite uma avaliação médica online','renew','renew'))+'</div>';
    x.addEventListener('click',function(e){if(e.target===x){closeMenu();return}var a=e.target.closest('[data-cj-v6]');if(!a)return;var k=a.getAttribute('data-cj-v6');if(k==='close')closeMenu();if(k==='device')deviceAction();if(k==='copy')copyLink();if(k==='renew')openRenewPip()});
    document.body.appendChild(x);
  }
  function mountLivebar(){
    var section=q('#s-espera');var chat=q('#chatConsulta');var head=q('#s-espera .chat-header-box');if(!section||!chat||!head||!section.classList.contains('cj-consult-active'))return;
    if(q('.cj-livebar-v6',head))return;
    var bar=document.createElement('div');bar.className='cj-livebar-v6';
    bar.innerHTML='<span class="cj-livebar-v6__status"></span><div class="cj-livebar-v6__copy"><div class="cj-livebar-v6__doctor">'+esc(doctorName())+'</div><div class="cj-livebar-v6__meta">Consulta ativa</div></div><button type="button" class="cj-livebar-v6__menu" aria-label="Mais opções">'+icon('more')+'</button>';
    bar.querySelector('button').onclick=openMenu;head.appendChild(bar);
  }
  function mountLiveAppCTA(){
    var section=q('#s-espera');var msgs=q('#s-espera .chat-msgs');
    if(!section||!msgs||!section.classList.contains('cj-consult-active'))return;
    if(!isAndroid()||isNativeApp())return;
    try{if(sessionStorage.getItem('cj_live_app_cta_dismissed')==='1')return}catch(e){}
    if(q('.cj-live-app-cta',msgs))return;
    var c=document.createElement('div');c.className='cj-live-app-cta';
    c.innerHTML='<img class="cj-live-app-cta__icon" src="/assets/perfil-consultaja-verde.svg" alt="ConsultaJá24h"><div class="cj-live-app-cta__copy"><strong>Também temos aplicativo</strong><small>Consultas e documentos na Google Play</small></div><a class="cj-live-app-cta__link" href="'+PLAY_STORE_URL+'" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00C8F8" d="M3 2v20l10-10z"/><path fill="#00D87C" d="M3 2 17 9l-4 3z"/><path fill="#FFCA28" d="m13 12 4 3-14 7z"/><path fill="#F44336" d="m17 9 4 2.3c.6.4.6 1 0 1.4L17 15l-4-3z"/></svg><span>Baixar</span></a><button class="cj-live-app-cta__x" type="button" aria-label="Fechar">×</button>';
    c.querySelector('a').addEventListener('click',function(){trackAppDownload('consulta_ativa')});
    c.querySelector('button').addEventListener('click',function(){try{sessionStorage.setItem('cj_live_app_cta_dismissed','1')}catch(e){}c.remove()});
    msgs.insertBefore(c,msgs.firstChild);
  }
  function removeDocumentCTA(){document.querySelectorAll('.cj-doc-cta-v6').forEach(function(c){c.remove()})}
  /* Teste A/B do texto do cartão do app no fim da consulta (mesma aparência; só muda o texto).
     Metade dos atendimentos (id par) vê a mensagem dos documentos; a outra metade, o texto atual.
     Dentro do app nada muda. O retorno de cada grupo em 30 dias é medido no backend pelo atendimento. */
  var END_TEXTOS={
    atual:{titulo:'Leve a ConsultaJá24h no celular.',sub:'Baixe o app para acessar consultas e documentos com mais facilidade.'},
    documentos:{titulo:'Seus documentos ficam salvos no app.',sub:'Baixe para acessar receitas e atestados quando precisar.'}
  };
  function endAtendimentoId(){var n=Number(window.atendimentoId);return Number.isSafeInteger(n)&&n>0?n:0}
  function endVariante(aid){if(isNativeApp()||!aid)return 'atual';return aid%2===0?'documentos':'atual'}
  function endPlataforma(){return isIOS()?'ios':isAndroid()?'android':'desktop'}
  function endFunil(evento,aid,variante,loja,layout){
    if(isNativeApp()||!aid)return;
    try{var meta={variante:variante,atendimento_id:String(aid),plataforma:endPlataforma()};if(loja)meta.loja=loja;if(layout)meta.layout=layout;
      fetch('https://triagem-api.onrender.com/api/funil/evento',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modulo:'consulta',evento:evento,pagina:location.pathname,metadata:meta}),keepalive:true}).catch(function(){})}catch(e){}
  }
  function endViewOnce(aid,variante,layout){if(!aid)return;var k='cj_end_app_card_view_'+aid+(layout?'_'+layout:'');try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){}endFunil('app_card_view',aid,variante,null,layout)}
  /* Botao junto do documento: aparece no celular quando a consulta gerou PDF e, nesse caso,
     substitui o cartao generico do app. Medido como variante 'botao_documento'. */
  var endVistoEm=0;
  function temDocumentos(){var d=q('#encerrado-documentos');return !!(d&&d.classList.contains('show')&&q('.enc-documento',d))}
  function mountSaveDocs(host){
    var box=q('#encerrado-documentos',host);if(!box||q('.cj-save-docs',box))return;
    var aid=endAtendimentoId(),ios=isIOS(),nomes=[].map.call(box.querySelectorAll('.enc-documento__nome'),function(n){return n.textContent||''});
    var receita=nomes.length===1&&/receita/i.test(nomes[0]);
    var url=ios?APP_STORE_URL:PLAY_STORE_URL+'&referrer='+encodeURIComponent('utm_source=site&utm_medium=pos_consulta&utm_campaign=guardar_documento');
    var c=document.createElement('div');c.className='cj-save-docs';
    c.innerHTML='<a class="cj-save-docs__btn" href="'+url+'" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/></svg><span>'+(receita?'Guardar minha receita no app':nomes.length===1?'Guardar meu documento no app':'Guardar meus documentos no app')+'</span></a><p class="cj-save-docs__sub">Grátis na '+(ios?'App Store':'Google Play')+'. Entre com o mesmo celular e CPF desta consulta e '+(nomes.length===1?'ele estará':'eles estarão')+' lá.</p>';
    if(receita)c.querySelector('p').textContent=c.querySelector('p').textContent.replace('ele estará','ela estará');
    c.querySelector('a').addEventListener('click',function(){trackAppDownload('pos_consulta_documento',ios?'apple':'google');endFunil('app_card_click',aid,'botao_documento',ios?'apple':'google')});
    box.appendChild(c);
    if(aid){var k='cj_save_docs_view_'+aid;try{if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');endFunil('app_card_view',aid,'botao_documento')}}catch(e){}}
  }
  function mountEndCTA(){
    var screen=q('#s-encerrado');var host=q('#s-encerrado .enc-content');if(!screen||!host)return;
    var existing=q('.cj-end-cta-v6',host);
    var eligible=screen.classList.contains('active')&&screen.dataset.consultationCompleted==='true'&&screen.dataset.paymentConfirmed==='true'&&screen.dataset.reaberturaSemOferta!=='true';
    if(!eligible){if(existing)existing.remove();var save=q('.cj-save-docs',host);if(save&&screen.dataset.reaberturaSemOferta==='true')save.remove();if(host.classList.contains('has-end-actions'))host.classList.remove('has-end-actions');return}
    if(!isNativeApp()&&(isIOS()||isAndroid())){
      if(temDocumentos()){if(existing)existing.remove();if(!host.classList.contains('has-end-actions'))host.classList.add('has-end-actions');mountSaveDocs(host);return} // so mexe no DOM se precisar: ha um MutationObserver chamando sync()
      if(!endVistoEm)endVistoEm=Date.now();
      if(!existing&&Date.now()-endVistoEm<4000)return; // espera a lista de documentos carregar
    }
    if(existing)return;
    host.classList.add('has-end-actions');
    var aid=endAtendimentoId();var variante=endVariante(aid);var txt=END_TEXTOS[variante];
    var mobileNext=!isNativeApp()&&(isIOS()||isAndroid());var layout=mobileNext?'botao_final_v9':null;
    var c=document.createElement('section');c.className='cj-end-cta-v6 is-app';c.setAttribute('data-variante',variante);
    if(mobileNext)c.classList.add('has-next-mobile');
    c.innerHTML='<div class="cj-end-cta-v6__apphead"><img src="/icon-192.png" alt=""><div><div class="cj-end-cta-v6__eyebrow">APP CONSULTAJÁ24H</div><div class="cj-end-cta-v6__title">'+esc(txt.titulo)+'</div></div></div><div class="cj-end-cta-v6__sub">'+esc(txt.sub)+'</div><div class="cj-end-store-row" aria-label="Baixe o aplicativo ConsultaJá24h"><a class="cj-end-store-badge" data-end="apple" href="'+APP_STORE_URL+'" target="_blank" rel="noopener" aria-label="Baixar ConsultaJá24h na App Store"><img src="/assets/store-badges/app-store.svg" alt="Baixar na App Store"></a><a class="cj-end-store-badge" data-end="play" href="'+PLAY_STORE_URL+'" target="_blank" rel="noopener" aria-label="Baixar ConsultaJá24h no Google Play"><img src="/assets/store-badges/google-play.png" alt="Disponível no Google Play"></a></div>'+(hasToken()?'<div class="cj-end-cta-v6__actions"><button type="button" class="cj-end-cta-v6__btn" data-end="area">Abrir minha área</button></div>':'');
    var fora=isIOS()?'play':isAndroid()?'apple':'';if(fora){var lojaFora=c.querySelector('[data-end="'+fora+'"]');if(lojaFora)lojaFora.remove()}
    // Um único CTA na loja do dispositivo, sem interromper a página do paciente.
    // Não propagar IDs de atendimento, CPF, telefone ou outros dados no link à loja.
    if(mobileNext){
      var ios=isIOS(),link=c.querySelector('[data-end="'+(ios?'apple':'play')+'"]');
      if(link){
        link.className='cj-end-next-link';
        link.href=ios?APP_STORE_URL:PLAY_STORE_URL+'&referrer='+encodeURIComponent('utm_source=site&utm_medium=owned&utm_campaign=app_download&utm_content=cta_app_v9');
        link.rel='noopener noreferrer';
        link.innerHTML=icon(ios?'apple':'play')+'<span>Baixar aplicativo grátis</span>'+icon('chevron');
        link.setAttribute('aria-label','Baixar aplicativo grátis na '+(ios?'App Store':'Google Play'));
      }
      var row=q('.cj-end-store-row',c);if(row){var note=document.createElement('p');note.className='cj-end-next-note';note.textContent='Use o mesmo cadastro nas próximas consultas.';row.after(note)}
    }
    c.addEventListener('click',function(e){var b=e.target.closest('[data-end]');if(!b)return;var k=b.getAttribute('data-end');if(k==='play'){trackAppDownload('pos_consulta','google');endFunil('app_card_click',aid,variante,'google',layout);return}if(k==='apple'){trackAppDownload('pos_consulta','apple');endFunil('app_card_click',aid,variante,'apple',layout);return}if(k==='area')activateAccess();else go('/consulta/?utm_source=pos_consulta&utm_medium=owned&utm_campaign=nova_consulta')});
    var docs=q('#encerrado-documentos',host);if(docs&&docs.nextSibling)host.insertBefore(c,docs.nextSibling);else host.appendChild(c);
    endViewOnce(aid,variante,layout);
  }
  function sync(){mountLivebar();mountLiveAppCTA();removeDocumentCTA();mountEndCTA()}
  mountEndAppStyle();
  mountRetentionClarityStyle();
  setInterval(sync,1200);setTimeout(sync,100);
  if(window.MutationObserver){new MutationObserver(sync).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','data-consultation-completed','data-payment-confirmed','data-reabertura-sem-oferta']})}
})();
