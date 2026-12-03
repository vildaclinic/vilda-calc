/* All legacy sync entry points load this file before the vault, HTTP and WebSocket clients. */
(function (root) {
  'use strict';
  const KiB = 1024, MiB = KiB * KiB;
  const limits = Object.freeze({
    control: 64 * KiB, pairing: 16 * KiB, challenge: 16 * KiB, passkey: 64 * KiB,
    // Legacy /deltas serves up to 200 × 64 KiB. Paged /changes allows 1 MiB plus JSON framing.
    // Realtime can also carry a 256 KiB journal event plus its envelope.
    deltas: 16 * MiB, page: 2 * MiB, realtime: 512 * KiB,
    // MAX_PAYLOAD_BYTES of the Worker; compressed full vaults may expand further locally.
    blob: 50 * MiB, decodedVault: 256 * MiB
  });
  function tooLarge() {
    return Object.assign(new Error('Odpowiedź przekracza dozwolony rozmiar.'), { code: 'RESPONSE_TOO_LARGE' });
  }
  async function bytes(response, limit, next) {
    const body = response.body;
    if (!body || typeof body.getReader !== 'function') {
      throw Object.assign(new Error('Brak strumienia odpowiedzi.'), { code: 'RESPONSE_STREAM_UNAVAILABLE' });
    }
    const reader = body.getReader();
    let buffer = new Uint8Array(0), size = 0, finished = false;
    try {
      if (Number(response.headers && response.headers.get('Content-Length')) > limit) throw tooLarge();
      for (;;) {
        const part = next ? await next(reader, size) : await reader.read();
        if (part.done) { finished = true; break; }
        const required = size + part.value.byteLength;
        if (required > limit) throw tooLarge();
        if (required > buffer.length) {
          const capacity = Math.min(limit, Math.max(required, buffer.length * 2, 1024));
          const larger = new Uint8Array(capacity);
          larger.set(buffer.subarray(0, size));
          buffer = larger;
        }
        buffer.set(part.value, size);
        size = required;
      }
    } finally {
      if (!finished) {
        try { Promise.resolve(reader.cancel()).catch(function () {}); } catch {}
      }
      try { reader.releaseLock(); } catch {}
    }
    return buffer.subarray(0, size);
  }
  async function json(response, limit) {
    return JSON.parse(new TextDecoder().decode(await bytes(response, limit)));
  }
  root.VildaNetworkBody = Object.freeze({ limits, bytes, json });
})(typeof window !== 'undefined' ? window : globalThis);
/* P-SYNC-DOMENA (2026-11-16): adres serwera synchronizacji. Ten sam Worker co
   https://vilda-sync.maciej-4b9.workers.dev, pod własną domeną: wiele zapór (np. szpitalnych) blokuje całą domenę
   workers.dev. Moduły synchronizacji V1, połączenia na żywo, PRO, okresu próbnego i kluczy dostępu czytają
   window.VILDA_SYNC_WORKER_URL w chwili zapytania, więc jedno ustawienie tutaj (vilda_init.js ładuje się na każdej
   stronie przed nimi) przełącza je wszystkie bez zmian w modułach. Wartość ustawiona wcześniej (testy) ma
   pierwszeństwo. Stary adres zostaje w CSP i w modułach jako domyślny dla starszych wersji aplikacji.
   Chroniona domena danych pacjentów (V2, wyłączona) ma adres związany z materiałem odzyskiwania i NIE korzysta
   z tego ustawienia. */
(function (w) {
  try { if (w && !w.VILDA_SYNC_WORKER_URL) w.VILDA_SYNC_WORKER_URL = 'https://sync.vildasync.com'; } catch (e) { /* bez okna */ }
})(typeof window !== 'undefined' ? window : this);
(function(i){"use strict";if(!i||i.VildaInit&&i.VildaInit.__vildaInitHelper)return;const M="1.2.1",R=500,z=100,u=Object.create(null),l=Object.create(null),y=[],g=[];let F=0,m=!1,E=!1;function O(){try{return Date.now()}catch{return 0}}function S(){try{return i.document&&i.document.readyState?i.document.readyState:"unknown"}catch{return"unknown"}}function f(e){return String(e||"").trim()||"anonymous-init"}function D(e){return e?Array.isArray(e)?e.map(f).filter(Boolean):String(e).split(",").map(f).filter(Boolean):[]}function P(){try{return i.__VILDA_DEBUG===!0||i.localStorage&&i.localStorage.getItem("vildaDebug")==="1"?!0:/(?:^|[?&])vildaDebug=1(?:&|$)/.test(i.location&&i.location.search?i.location.search:"")}catch{return!1}}function A(e){return e?{name:e.name||"Error",message:e.message||String(e),stack:e.stack||""}:{message:"Unknown error"}}function K(e,n,s){try{const t=i.VildaLogger||i.vildaLogger||null;t&&typeof t.error=="function"&&t.error("vilda-init","B\u0142\u0105d inicjalizacji modu\u0142u: "+String(e||"anonymous"),s,{initName:String(e||"anonymous"),phase:n||"init",readyState:S()})}catch(t){}}function Q(e){return e?{name:e.name,attempts:e.attempts,initialized:e.initialized,running:e.running,status:e.status,registeredAt:e.registeredAt,lastRunAt:e.lastRunAt,lastSuccessAt:e.lastSuccessAt,lastDurationMs:e.lastDurationMs,lastPhase:e.lastPhase,lastError:e.lastError,dependencies:e.dependencies?e.dependencies.slice():[]}:null}function W(e){const n={};return Object.keys(e||{}).forEach(function(s){const t=e[s];n[s]=Array.isArray(t)?t.slice():t}),n}function o(e,n,s){const t=Object.assign({seq:++F,timestamp:O(),name:f(e),event:n||"event",readyState:S(),domReadyFired:!!m,loadFired:!!E},W(s||{}));return y.push(t),y.length>R&&y.splice(0,y.length-R),t}function v(e,n,s){const t={name:e,phase:n||"init",error:A(s),timestamp:O(),readyState:S()};g.push(t),g.length>z&&g.splice(0,g.length-z),o(e,"error",{phase:t.phase,errorMessage:t.error.message}),K(e,t.phase,s);try{typeof i.CustomEvent=="function"&&typeof i.dispatchEvent=="function"&&i.dispatchEvent(new CustomEvent("vilda:init-error",{detail:t}))}catch(r){}if(P()&&i.console&&typeof i.console.warn=="function")try{i.console.warn("[VildaInit] "+e+" failed during "+t.phase,s)}catch(r){}}function V(e){const n=f(e);return u[n]||(u[n]={name:n,attempts:0,initialized:!1,running:!1,status:"new",registeredAt:O(),lastRunAt:0,lastSuccessAt:0,lastDurationMs:0,lastPhase:"",lastError:null,dependencies:[]}),u[n]}function L(e){const n=u[f(e)];return!!(n&&n.initialized)}function N(e){return D(e).filter(function(n){return!L(n)})}function B(e,n,s,t){const r=f(e),a=V(r),c=D(t);a.status="waiting",a.dependencies=c.slice(),a.pendingFn=n,a.pendingOptions=Object.assign({},s||{},{__dependencyRetry:!0}),c.forEach(function(p){l[p]||(l[p]=[]),l[p].indexOf(r)===-1&&l[p].push(r)}),o(r,"waiting-dependencies",{dependencies:c})}function T(e){const n=f(e),s=l[n]?l[n].slice():[];s.length&&(l[n]=[],s.forEach(function(t){const r=u[t];if(!r||!r.pendingFn)return;const a=r.pendingOptions||{},c=D(a.after||a.dependsOn||a.requires||r.dependencies),p=N(c);if(p.length){B(t,r.pendingFn,a,p);return}const k=r.pendingFn;r.pendingFn=null,r.pendingOptions=null,h(t,k,a)}))}function U(){Object.keys(u).forEach(function(e){L(e)&&T(e)})}function h(e,n,s){const t=f(e),r=s||{},a=r.once!==!1,c=V(t),p=D(r.after||r.dependsOn||r.requires);if(p.length){c.dependencies=p.slice();const d=N(p);if(d.length)if(r.deferUntilDependencies===!1||r.deferUntilDeps===!1)o(t,"dependencies-missing-ignored",{dependencies:d});else return B(t,n,r,d),r.fallback}if(a&&c.initialized)return o(t,"skipped-already-initialized",{phase:r.phase||"init"}),c.value;if(a&&c.running)return o(t,"skipped-currently-running",{phase:r.phase||"init"}),c.value;if(typeof n!="function")return c.status="missing-callback",o(t,"missing-callback",{phase:r.phase||"init"}),r.fallback;const k=O();c.running=!0,c.status="running",c.attempts+=1,c.lastRunAt=k,c.lastPhase=r.phase||"init",o(t,"start",{phase:c.lastPhase,attempts:c.attempts});try{const d=n(),$=O();return c.value=d,c.initialized=!0,c.status="initialized",c.lastSuccessAt=$,c.lastDurationMs=Math.max(0,$-k),c.lastError=null,o(t,"success",{phase:c.lastPhase,durationMs:c.lastDurationMs}),d&&typeof d.then=="function"&&d.then(function(){o(t,"async-success",{phase:c.lastPhase})}).catch(function(J){c.lastError=A(J),c.status="async-error",v(t,"async",J)}),T(t),d}catch(d){return c.status="error",c.lastError=A(d),v(t,r.phase||"init",d),r.fallback}finally{c.running=!1}}function _(e){m||(m=!0,o("document","dom-ready",{source:e||"DOMContentLoaded"}),U())}function j(e){E||(E=!0,m||_("load-fallback"),o("window","load",{source:e||"load"}),U())}function Y(){try{if(!i.document)return;if(i.document.readyState==="complete"){_("initial-complete"),j("initial-complete");return}i.document.addEventListener("DOMContentLoaded",function(){_("event")},{once:!0}),typeof i.addEventListener=="function"&&i.addEventListener("load",function(){j("event")},{once:!0,passive:!0})}catch(e){v("vilda-init:lifecycle-bind","lifecycle-bind",e)}}Y();function C(e,n,s){typeof e=="function"&&(s=n,n=e,e=n.name||"anonymous-ready-init");const t=f(e),r=Object.assign({},s||{},{phase:s&&s.phase||"ready"}),a=function(){return h(t,n,r)};o(t,"register-ready",{phase:r.phase});try{if(!i.document||m||i.document.readyState==="complete")return!m&&i.document&&i.document.readyState==="complete"&&_("ready-complete"),a();i.document.addEventListener("DOMContentLoaded",a,{once:!0});return}catch(c){return v(t,"ready-bind",c),h(t,n,r)}}function q(e,n,s){typeof e=="function"&&(s=n,n=e,e=n.name||"anonymous-load-init");const t=f(e),r=Object.assign({},s||{},{phase:s&&s.phase||"load"}),a=function(){return h(t,n,r)};o(t,"register-load",{phase:r.phase});try{if(E||i.document&&i.document.readyState==="complete")return!E&&i.document&&i.document.readyState==="complete"&&j("load-complete"),a();if(typeof i.addEventListener=="function")i.addEventListener("load",a,{once:!0,passive:!0});else return a();return}catch(c){return v(t,"load-bind",c),h(t,n,r)}}function Z(e,n,s,t){const r=f(e),a=Number.isFinite(Number(s))?Math.max(0,Number(s)):0;o(r,"register-delay",{delayMs:a});try{return i.setTimeout(function(){h(r,n,Object.assign({once:!1,phase:"delay"},t||{}))},a)}catch(c){return v(r,"delay-bind",c),h(r,n,Object.assign({once:!1,phase:"delay"},t||{}))}}function x(){const e={};return Object.keys(u).forEach(function(n){e[n]=Q(u[n])}),e}function I(e){const n=e||{};return y.filter(function(t){return!(n.name&&t.name!==n.name||n.event&&t.event!==n.event||n.contains&&t.name.indexOf(String(n.contains))===-1)}).map(function(t){return Object.assign({},t)})}function w(){return g.map(function(e){return{name:e.name,phase:e.phase,error:Object.assign({},e.error),timestamp:e.timestamp,readyState:e.readyState}})}function G(){const e={};return Object.keys(u).forEach(function(n){const s=u[n];s&&s.pendingFn&&(e[n]={dependencies:s.dependencies?s.dependencies.slice():[],phase:s.pendingOptions&&s.pendingOptions.phase?s.pendingOptions.phase:"init"})}),e}function H(){return{version:M,readyState:S(),domReadyFired:!!m,loadFired:!!E,debug:P(),modules:x(),timeline:I(),errors:w(),pending:G()}}function b(e){const n=e&&e.errorsOnly?w():I(e||{});try{i.console&&typeof i.console.table=="function"?i.console.table(n):i.console&&typeof i.console.log=="function"&&i.console.log(n)}catch(s){}return n}function ee(e){const n=e||{};y.length=0,g.length=0,F=0,n.includeRegistry===!0&&(Object.keys(u).forEach(function(s){delete u[s]}),Object.keys(l).forEach(function(s){delete l[s]}))}function ne(e){try{return i.__VILDA_DEBUG=e!==!1,i.__VILDA_DEBUG}catch{return!1}}const X=Object.freeze({__vildaInitHelper:!0,version:M,safeInit:h,onReady:C,onLoad:q,delay:Z,getState:x,getTimeline:I,getErrors:w,getPending:G,getDiagnostics:H,dumpDiagnostics:b,resetDiagnostics:ee,isInitialized:L,setDebug:ne});i.VildaInit=X,i.vildaInit=X,i.vildaSafeInit=h,i.vildaOnReady=C,i.vildaOnLoad=q,i.vildaInitDiagnostics=H})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
