(function(){"use strict";var b=String(window.VILDA_SYNC_WORKER_URL||"https://vilda-sync.maciej-4b9.workers.dev").replace(/\/$/,""),e=document.getElementById("subTrialBtn"),P=document.getElementById("subTrialStatus"),f=document.getElementById("subBuyBtn"),c=document.getElementById("subBuyStatus");function z(t){try{return new Date(t).toLocaleDateString("pl-PL",{day:"2-digit",month:"long",year:"numeric"})}catch{return t}}
// P-SUBSKRYPCJA-PROBA: „30 dni za darmo” tylko dla konta, ktore moze je jeszcze wlaczyc. O wykorzystanej probie wie serwer
// (GET /trial: 200 z data takze po terminie, 409 bez daty, 404 = nieuzyta). Pamieci planu na urzadzeniu nie wystarcza:
// znika po kazdym potwierdzonym braku PRO. Bez odpowiedzi serwera przycisk zostaje, a rozstrzyga proba aktywacji.
const OFERTA = "Odblokuj 30 dni PRO za darmo →";
let proba = null; // { kto, stan: "sprawdzam" | "wolna" | "uzyta" | "trwa", koniec }
const minelo = data => new Date(data).getTime() <= Date.now();

function pokazPrzyciskProby(widoczny) {
  e.hidden = !widoczny;
  document.querySelectorAll?.(".sub-plan--pro .sub-plan__price-trial, .sub-plan--pro .sub-plan__price-note, .sub-hero__pill, .th-pro-star").forEach(x => { x.hidden = !widoczny; });
}
function oferta() {
  e.textContent = OFERTA;
  e.disabled = false;
}
function probaUzyta(koniec) {
  pokazPrzyciskProby(false);
  // Po probie moze dzialac oplacony plan, ktorego podpis jest wlasnie sprawdzany: nie namawiamy do drugiego zakupu.
  if (window.VildaProAccess?.getDisplayState?.() === "unknown") { T(); return; }
  s((koniec ? "Darmowy okres próbny PRO zakończył się " + z(koniec) + "." : "Darmowe 30 dni PRO zostało już wykorzystane.") +
    " Aby korzystać z PRO, wybierz „Subskrybuj PRO”.", "warn");
}
function probaTrwa(koniec) {
  pokazPrzyciskProby(false);
  const dni = Math.ceil((new Date(koniec).getTime() - Date.now()) / 864e5);
  s("Okres próbny PRO aktywny do " + z(koniec) + "." + (dni <= 7 ? " Pozostało " + dni + " " + (dni === 1 ? "dzień" : "dni") + "." : ""), "success");
}
function kontoId() {
  try { return window.VildaVault.getCurrentUser().userId || null; } catch { return null; }
}
async function sprawdzProbe(stan) {
  const vault = window.VildaVault;
  let wynik = { stan: "wolna" };
  try {
    const { slotId, authToken } = await vault.getSyncMaterial();
    const response = await fetch(b + "/v1/slots/" + slotId + "/trial", {
      headers: { Authorization: "Bearer " + authToken }, cache: "no-store", signal: AbortSignal.timeout(8000)
    });
    if (response.status === 409) wynik = { stan: "uzyta", koniec: null };
    else if (response.ok) {
      const data = await window.VildaNetworkBody.json(response, window.VildaNetworkBody.limits.control);
      if (data?.plan === "pro" && Date.parse(data.validUntil)) wynik = { stan: minelo(data.validUntil) ? "uzyta" : "trwa", koniec: data.validUntil };
    }
  } catch { /* Bez odpowiedzi nie wiadomo; oferta zostaje, o wyniku zdecyduje serwer. */ }
  if (proba !== stan || kontoId() !== stan.kto) return;
  Object.assign(stan, wynik);
  m();
}
function m() {
  const vault = window.VildaVault, pro = window.VildaProAccess, sesja = window.VildaSession;
  const otwarty = typeof vault?.isUnlocked === "function" && vault.isUnlocked();
  const zalogowany = !sesja?.isGuestMode?.() && (otwarty || sesja?.hasSessionKey?.());
  // W trakcie aktywacji napisy prowadzi A().
  if (aktywacja) return;
  e.className = "sub-plan__cta sub-plan__cta--pro";
  if (!zalogowany) {
    proba = null;
    T();
    pokazPrzyciskProby(true);
    e.textContent = "Zaloguj się, aby aktywować";
    e.disabled = false;
    e.onclick = function () {
      const ui = window.VildaAuthUI;
      if (ui) try {
        if (ui.isGuestMode?.() && typeof ui.exitGuestMode === "function") { ui.exitGuestMode(); return; }
        if (typeof ui.showStartupScreen === "function") { ui.showStartupScreen({ context: "pro-signup" }); return; }
      } catch { /* przejscie na strone startowa */ }
      window.location.href = "index.html";
    };
    return;
  }
  e.onclick = A;
  const kto = kontoId(), plan = pro?.getSnapshot?.();
  const koniec = plan?.validUntil && plan.userId && plan.userId === kto ? plan.validUntil : null;
  if (pro?.hasAccess?.()) {
    proba = null; // po utracie PRO stan proby ustalamy od nowa
    if (koniec && !minelo(koniec)) probaTrwa(koniec);
    else { pokazPrzyciskProby(false); s("Plan PRO jest aktywny.", "success"); }
    return;
  }
  if (koniec && minelo(koniec)) { probaUzyta(koniec); return; }
  if (proba?.kto === kto && proba.stan === "uzyta") { probaUzyta(proba.koniec); return; }
  if (proba?.kto === kto && proba.stan === "trwa") { probaTrwa(proba.koniec); return; }
  pokazPrzyciskProby(true);
  oferta();
  if (!otwarty || !kto) return;
  if (proba?.kto !== kto) {
    // Konto „tylko to urzadzenie” nie laczy sie samo z serwerem i nie moglo jeszcze wlaczyc proby.
    T();
    proba = { kto, stan: "wolna" };
    try { if (window.VildaSyncIntegration?.serverContactAllowed?.() === false) return; } catch { return; }
    proba = { kto, stan: "sprawdzam" };
    setTimeout(sprawdzProbe, 0, proba);
  }
  if (proba.stan === "sprawdzam") {
    e.textContent = "Sprawdzam…";
    e.disabled = true;
  }
}
let aktywacja = false;
/** Odpowiedz na aktywacje. Wykorzystana proba tez daje 200, z data z przeszlosci. */
function poAktywacji(status, dane) {
  aktywacja = false;
  if (status === 409 || minelo(dane.validUntil)) {
    proba = { kto: kontoId(), stan: "uzyta", koniec: dane.validUntil || null };
    probaUzyta(proba.koniec);
    return;
  }
  aktywacja = true;
  window.VildaProAccess?.setPlan?.("pro", dane.validUntil);
  s(status === 200 ? "✅ Plan PRO zsynchronizowany! Za chwilę aplikacja się odświeży…" : "🎉 Plan PRO aktywowany! Za chwilę aplikacja się odświeży…", "success");
  setTimeout(() => window.location.reload(), 1800);
}
async function A() {
  const vault = window.VildaVault;
  if (typeof vault?.isUnlocked !== "function" || !vault.isUnlocked()) { window.location.href = "index.html"; return; }
  if (aktywacja) return;
  aktywacja = true;
  e.disabled = true;
  e.textContent = "Aktywuję…";
  T();
  const odczyt = async response => {
    try { return await window.VildaNetworkBody.json(response, window.VildaNetworkBody.limits.control) || {}; } catch { return {}; }
  };
  const blad = (response, dane) => {
    const x = dane.error;
    return new Error(typeof x === "string" ? x : x?.message || "Błąd serwera " + response.status);
  };
  let material;
  try { material = await vault.getSyncMaterial(); } catch {
    aktywacja = false;
    s("Nie można odczytać danych konta. Spróbuj ponownie.", "error");
    oferta();
    return;
  }
  const { slotId, authToken } = material;
  const aktywuj = () => fetch(b + "/v1/slots/" + slotId + "/trial", {
    method: "POST", headers: { Authorization: "Bearer " + authToken, "Content-Type": "application/json" }
  });
  try {
    let response = await aktywuj();
    if (response.status === 401 || response.status === 403) {
      s("Rejestruję konto…", "info");
      const skrot = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(authToken));
      const hash = Array.from(new Uint8Array(skrot), x => x.toString(16).padStart(2, "0")).join("");
      const rejestracja = await fetch(b + "/v1/slots/" + slotId + "/register-identity", { method: "POST", headers: { "X-Auth-Token-Hash": hash } });
      if (!rejestracja.ok) throw blad(rejestracja, await odczyt(rejestracja));
      s("Aktywuję plan PRO…", "info");
      response = await aktywuj();
    }
    const dane = await odczyt(response);
    if (response.status !== 409 && !response.ok) throw blad(response, dane);
    // Bez poprawnej daty nie wiadomo, czy plan dziala: nie oglaszamy sukcesu.
    if (response.ok && !Date.parse(dane.validUntil)) throw new Error("Serwer nie potwierdził terminu planu. Spróbuj ponownie.");
    poAktywacji(response.status, dane);
  } catch (err) {
    aktywacja = false;
    if (err.name === "TypeError") s("Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.", "error");
    else s("Błąd: " + (err.message || "Spróbuj ponownie."), "error");
    oferta();
  }
}
function s(t,n){P.textContent=t,P.className="sub-trial-status sub-trial-status--"+n}function T(){P.textContent="",P.className="sub-trial-status"}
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
