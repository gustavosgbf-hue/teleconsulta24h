/* Origem da visita (primeiro e último contato externo), para medir pacientes que chegam pela busca orgânica.
   Guarda só a origem do referrer (sem caminho de busca), a página de entrada e utm_source/medium. Nenhum dado pessoal. */
!function(w){
  var K1 = "cj_origem_first", K2 = "cj_origem_last", JANELA = 90 * 864e5;
  function ler(k){ try{ return JSON.parse(w.localStorage.getItem(k) || "null"); }catch(e){ return null; } }
  function gravar(k, v){ try{ w.localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  try{
    var agora = Date.now(), r = document.referrer || "", ext = "";
    try{
      if(r){
        var u = new URL(r);
        var interno = /(^|\.)consultaja24h\.com\.br$/i.test(u.hostname);
        var pagamento = /stripe|pagbank|pagseguro|mercadopago|efipay|gerencianet|memed|onrender\.com/i.test(u.hostname);
        if(!interno && !pagamento) ext = u.origin;
      }
    }catch(e){}
    var q = new URLSearchParams(w.location.search);
    var clique = ["gclid","gbraid","wbraid","fbclid","msclkid"].some(function(k){ return q.get(k); });
    var t = {
      at: new Date(agora).toISOString(),
      ref: ext || (clique ? "ads" : (r ? "" : "direct")),
      url: (w.location.origin + w.location.pathname).slice(0, 300),
      utm_source: (q.get("utm_source") || "").slice(0, 100),
      utm_medium: (q.get("utm_medium") || "").slice(0, 100),
      click: clique ? 1 : 0
    };
    var externo = !!ext || clique || !!t.utm_source;
    var f = ler(K1);
    var expirado = !f || !f.at || (agora - Date.parse(f.at)) > JANELA;
    if(externo){
      if(expirado || f.ref === "direct") gravar(K1, t);
      gravar(K2, t);
    }else if(expirado && t.ref === "direct"){
      gravar(K1, t);
    }
  }catch(e){}
  w.cjOrigemCampos = function(out){
    try{
      var f = ler(K1), l = ler(K2);
      if(f){
        out.first_touch_at = f.at || "";
        out.first_landing_url = f.url || "";
        out.first_referrer = f.ref || "direct";
      }
      if(l){
        out.last_touch_at = l.at || "";
        out.last_landing_url = l.url || "";
        out.last_referrer = l.ref || "";
      }
    }catch(e){}
    return out;
  };
}(window);
