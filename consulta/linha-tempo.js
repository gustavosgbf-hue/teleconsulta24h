/* Linha do tempo da consulta: tudo acompanha a rolagem, para baixo e para cima.
   Sem JS ou com movimento reduzido, a secao aparece pronta (--p:1 no CSS). */
(function(){
  var tl=document.getElementById('cjTimeline');if(!tl)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var line=tl.querySelector('.tl-line'),film=document.getElementById('cjFilm');
  var steps=[].slice.call(tl.querySelectorAll('.tl-step')).map(function(el){return{el:el,scene:el.querySelector('.tl-scene'),node:el.querySelector('.tl-node'),v:0,t:0}});
  var lv=0,lt=0,fv=0,ft=0,raf=0,near=false,last=0;
  function clamp(n){return n<0?0:n>1?1:n}
  function top(el){var y=0;while(el){y+=el.offsetTop;el=el.offsetParent}return y}
  function measure(){
    var vh=innerHeight,y=scrollY,lineTop=top(line),mark=y+vh*.6;
    lt=clamp((mark-lineTop)/Math.max(1,line.offsetHeight));
    steps.forEach(function(s){
      var c=top(s.scene)+s.scene.offsetHeight*.5-y;
      s.t=clamp((vh*.98-c)/(vh*.44));
      s.on=mark>=top(s.node)+s.node.offsetHeight*.5;
    });
    if(film)ft=clamp((vh-(top(film)-y))/(vh*.7));
  }
  function frame(now){
    var k=1-Math.pow(.0012,Math.min(64,now-last||16)/1000*2.2);last=now;
    var moving=false;
    function ease(v,t){var d=t-v;if(Math.abs(d)<.0008)return t;moving=true;return v+d*k}
    lv=ease(lv,lt);line.style.setProperty('--l',lv.toFixed(4));
    steps.forEach(function(s){s.v=ease(s.v,s.t);s.el.style.setProperty('--p',s.v.toFixed(4));s.el.classList.toggle('is-on',s.on)});
    if(film){fv=ease(fv,ft);film.style.setProperty('--p',fv.toFixed(4))}
    raf=moving?requestAnimationFrame(frame):0;
  }
  function kick(){measure();if(!raf&&near){last=performance.now();raf=requestAnimationFrame(frame)}}
  tl.classList.add('is-live');
  addEventListener('scroll',kick,{passive:true});addEventListener('resize',kick);
  new IntersectionObserver(function(e){near=e[0].isIntersecting;if(near)kick()},{rootMargin:'60% 0px'}).observe(document.getElementById('como-funciona'));
})();
