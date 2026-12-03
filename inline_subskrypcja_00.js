(function(){"use strict";var b=String(window.VILDA_SYNC_WORKER_URL||"https://vilda-sync.maciej-4b9.workers.dev").replace(/\/$/,""),e=document.getElementById("subTrialBtn"),P=document.getElementById("subTrialStatus"),f=document.getElementById("subBuyBtn"),c=document.getElementById("subBuyStatus");function z(t){try{return new Date(t).toLocaleDateString("pl-PL",{day:"2-digit",month:"long",year:"numeric"})}catch{return t}}function m(){var t=window.VildaVault,n=window.VildaProAccess,a=window.VildaSession,p=t&&typeof t.isUnlocked=="function"&&t.isUnlocked(),o=a&&typeof a.hasSessionKey=="function"&&a.hasSessionKey(),u=a&&typeof a.isGuestMode=="function"&&a.isGuestMode(),j=!u&&(p||o);if(!j){e.textContent="Zaloguj si\u0119, aby aktywowa\u0107",e.disabled=!1,e.className="sub-plan__cta sub-plan__cta--pro",e.onclick=function(){var i=window.VildaAuthUI;if(i)try{if(typeof i.isGuestMode=="function"&&i.isGuestMode()&&typeof i.exitGuestMode=="function"){i.exitGuestMode();return}if(typeof i.showStartupScreen=="function"){i.showStartupScreen({context:"pro-signup"});return}}catch{}window.location.href="index.html"};return}e.onclick=A;var r=n&&n.getSnapshot&&n.getSnapshot(),S=r&&r.userId||null,y=!1;if(S){var h=t&&typeof t.getCurrentUser=="function"?t.getCurrentUser():null,d=h&&h.userId||null;if(!d)try{var k=window.sessionStorage&&window.sessionStorage.getItem("vilda-vault-session-v2");if(k){var v=JSON.parse(k);d=v&&v.userId||null}}catch{}y=!!(d&&S===d)}if(y&&n&&typeof n.hasAccess=="function"&&n.hasAccess()){if(r&&r.validUntil){var w=Math.ceil((new Date(r.validUntil).getTime()-Date.now())/864e5),g="Okres pr\xF3bny PRO aktywny do "+z(r.validUntil)+".";w<=7&&w>0&&(g+=" Pozosta\u0142o "+w+" "+(w===1?"dzie\u0144":"dni")+"."),s(g,"success")}e.textContent="Wykup subskrypcj\u0119 \u2192",e.disabled=!1,e.className="sub-plan__cta sub-plan__cta--pro",e.onclick=function(){s("P\u0142atno\u015Bci online b\u0119d\u0105 dost\u0119pne wkr\xF3tce. Dzi\u0119kujemy za zainteresowanie! \u2709 kontakt@wagaiwzrost.pl","warn")};return}if(y&&r&&r.validUntil&&new Date(r.validUntil).getTime()<Date.now()){s("Tw\xF3j okres pr\xF3bny PRO wygas\u0142 "+z(r.validUntil)+".","warn"),e.textContent="Wykup subskrypcj\u0119 \u2192",e.disabled=!1,e.className="sub-plan__cta sub-plan__cta--pro",e.onclick=function(){s("P\u0142atno\u015Bci online b\u0119d\u0105 dost\u0119pne wkr\xF3tce. Dzi\u0119kujemy za zainteresowanie! \u2709 kontakt@wagaiwzrost.pl","warn")};return}e.textContent="Odblokuj 30 dni PRO za darmo \u2192",e.disabled=!1,e.className="sub-plan__cta sub-plan__cta--pro"}function s(t,n){P.textContent=t,P.className="sub-trial-status sub-trial-status--"+n}function T(){P.textContent="",P.className="sub-trial-status"}async function A(){var t=window.VildaVault;if(!t||typeof t.isUnlocked!="function"||!t.isUnlocked()){window.location.href="index.html";return}e.disabled=!0,e.textContent="Aktywuj\u0119\u2026",T();var n;try{n=await t.getSyncMaterial()}catch{s("Nie mo\u017Cna odczyta\u0107 danych konta. Spr\xF3buj ponownie.","error"),e.textContent="Odblokuj 30 dni PRO za darmo \u2192",e.disabled=!1;return}var a=n.slotId,p=n.authToken;try{var o=await fetch(b+"/v1/slots/"+a+"/trial",{method:"POST",headers:{Authorization:"Bearer "+p,"Content-Type":"application/json"}}),u;try{u=await window.VildaNetworkBody.json(o, window.VildaNetworkBody.limits.control)}catch{u={}}if(o.ok){window.VildaProAccess&&typeof window.VildaProAccess.setPlan=="function"&&window.VildaProAccess.setPlan("pro",u.validUntil||null);var j=o.status===200?"\u2705 Plan PRO zsynchronizowany! Za chwil\u0119 aplikacja si\u0119 od\u015Bwie\u017Cy\u2026":"\u{1F389} Plan PRO aktywowany! Za chwil\u0119 aplikacja si\u0119 od\u015Bwie\u017Cy\u2026";s(j,"success"),setTimeout(function(){window.location.reload()},1800)}else if(o.status===401||o.status===403){s("Rejestruj\u0119 konto\u2026","info");try{var r=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(p)),S=Array.from(new Uint8Array(r)).map(function(l){return l.toString(16).padStart(2,"0")}).join(""),y=await fetch(b+"/v1/slots/"+a+"/register-identity",{method:"POST",headers:{"X-Auth-Token-Hash":S}});if(!y.ok){var h;try{h=await window.VildaNetworkBody.json(y, window.VildaNetworkBody.limits.control)}catch{h={}}var d=h&&h.error;throw new Error(typeof d=="string"?d:d&&d.message||"B\u0142\u0105d rejestracji: "+y.status)}s("Aktywuj\u0119 plan PRO\u2026","info");var k=await fetch(b+"/v1/slots/"+a+"/trial",{method:"POST",headers:{Authorization:"Bearer "+p,"Content-Type":"application/json"}}),v;try{v=await window.VildaNetworkBody.json(k, window.VildaNetworkBody.limits.control)}catch{v={}}if(k.ok){window.VildaProAccess&&typeof window.VildaProAccess.setPlan=="function"&&window.VildaProAccess.setPlan("pro",v.validUntil||null),s("\u{1F389} Plan PRO aktywowany! Za chwil\u0119 aplikacja si\u0119 od\u015Bwie\u017Cy\u2026","success"),setTimeout(function(){window.location.reload()},1800);return}else{var w=v&&v.error,g=typeof w=="string"?w:w&&w.message||"B\u0142\u0105d serwera "+k.status;throw new Error(g)}}catch(l){s("B\u0142\u0105d aktywacji: "+(l.message||"Spr\xF3buj ponownie."),"error"),e.textContent="Odblokuj 30 dni PRO za darmo \u2192",e.disabled=!1;return}}else{var i=u&&u.error,C=typeof i=="string"?i:i&&i.message||"B\u0142\u0105d serwera "+o.status;throw new Error(C)}}catch(l){l.name==="TypeError"?s("Brak po\u0142\u0105czenia z serwerem. Sprawd\u017A internet i spr\xF3buj ponownie.","error"):s("B\u0142\u0105d: "+(l.message||"Spr\xF3buj ponownie."),"error"),e.textContent="Odblokuj 30 dni PRO za darmo \u2192",e.disabled=!1}}
function paymentLink(value, slotId) {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  // The checkout Worker uses a Stripe Payment Link with this account reference.
  if (url.origin !== "https://buy.stripe.com" || url.username || url.password ||
      !/^\/[A-Za-z0-9_-]+$/.test(url.pathname)) return null;
  const references = url.searchParams.getAll("client_reference_id");
  return references.length === 1 && references[0] === slotId ? url.href : null;
}

async function startCheckout() {
  const vault = window.VildaVault;
  if (!vault || !vault.isUnlocked || !vault.isUnlocked()) {
    window.location.href = "index.html";
    return;
  }
  if (!f || f.disabled) return;
  const label = f.textContent;
  f.disabled = true;
  f.textContent = "Przekierowanie do płatności…";
  if (c) {
    c.className = "sub-trial-status";
    c.textContent = "";
  }
  try {
    const { slotId, authToken } = await vault.getSyncMaterial();
    const response = await fetch(b + "/v1/slots/" + slotId + "/checkout", {
      method: "GET", headers: { Authorization: "Bearer " + authToken }, cache: "no-store"
    });
    if (!response.ok) throw new Error();
    const data = await window.VildaNetworkBody.json(response, window.VildaNetworkBody.limits.control);
    const destination = paymentLink(data && data.url, slotId);
    if (!destination) throw new Error();
    window.location.href = destination;
    return;
  } catch {
    if (c) {
      c.className = "sub-trial-status sub-trial-status--error";
      c.textContent = "Nie udało się otworzyć bezpiecznej strony płatności. Spróbuj ponownie.";
    }
    f.disabled = false;
    f.textContent = label;
  }
}
function x(){m(),f&&(f.onclick=startCheckout);try{document.addEventListener("vilda:session-changed",m),document.addEventListener("vildaProAccessChanged",m)}catch{}setTimeout(m,100);try{var t=window.VildaVault;t&&typeof t.onUnlock=="function"&&t.onUnlock(function(){setTimeout(m,0)})}catch{}}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",x,{once:!0}):x()})();
