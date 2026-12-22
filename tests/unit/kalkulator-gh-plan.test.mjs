import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

// P-GH-DO-KARTY, etap 5b — dostęp do strony „Kalkulator dawki GH / IGF-1” (vilda_gh_kalkulator.js). Blok dawki nie
// sprawdza planu, więc ta strona jest jedyną blokadą. Prawdziwy moduł planu (vilda_pro_access.js) i prawdziwy skrypt
// strony; atrapą są DOM, konto i sam blok dawki, a klucz publiczny podmieniamy na własny, bo podpisy powstają tutaj.
// Konta i pacjenci fikcyjni. Stronę w powłoce sprawdza tests/e2e/kalkulator-gh.spec.mjs.
const plik = nazwa => readFileSync(new URL('../../' + nazwa, import.meta.url), 'utf8');
const LEKARZ = 'fikcyjny-lekarz', INNY = 'fikcyjny-inny', MIEJSCE = '1'.repeat(64);
const PODPIS = 'vilda-pro-token-v1:', ZNANY = 'vilda-pro-ui-hint-v1:', SESJA = 'vilda-vault-session-v2';
let klucz, modulPlanu, wydane = 0;
beforeAll(async () => {
  klucz = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publiczny = Buffer.from(await crypto.subtle.exportKey('raw', klucz.publicKey)).toString('base64url');
  modulPlanu = plik('vilda_pro_access.js').replace(/const PUBLIC_KEY='[^']+';/, `const PUBLIC_KEY='${publiczny}';`);
  expect(modulPlanu).toContain(publiczny);
});
async function podpis(sekundy = 3600) {
  const tresc = Buffer.from(JSON.stringify({ plan: 'pro', slotId: MIEJSCE, exp: Math.floor(Date.now() / 1000) + sekundy, n: ++wydane })).toString('base64url');
  const znak = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, klucz.privateKey, new TextEncoder().encode(tresc));
  return tresc + '.' + Buffer.from(znak).toString('base64url');
}
function magazyn() {
  const dane = new Map();
  return { getItem: k => dane.get(k) ?? null, setItem: (k, v) => { dane.set(k, String(v)); }, removeItem: k => { dane.delete(k); },
    key: i => [...dane.keys()][i] ?? null, get length() { return dane.size; } };
}
const chwila = () => new Promise(gotowe => { setTimeout(gotowe, 40); });
// Sprawdzenie podpisu trwa różnie długo: na nowy stan czekamy, a stała chwila zostaje tam, gdzie nic nie ma się zmienić.
const az = odczyt => expect.poll(odczyt, { interval: 5, timeout: 5000 });
const zdarzenie = (typ, pola) => Object.assign(new Event(typ), pola);

const WIDOKI = { ghKalkWczytywanie: 'czeka', ghKalkPlan: 'brak', ghKalkKarta: 'jest' };
function dokument() {
  const elementy = {}, klasy = new Set();
  for (const [id, hidden] of [['ghKalkWczytywanie', false], ['ghKalkPlan', true], ['ghKalkKarta', true], ['ghKalkulator', false], ['ghKalkWyczysc', false]]) {
    elementy[id] = Object.assign(new EventTarget(), { id, hidden, dzieci: [], replaceChildren(...nowe) { this.dzieci = nowe; }, querySelector: () => null });
  }
  const classList = { add: k => klasy.add(k), remove: k => klasy.delete(k), contains: k => klasy.has(k), toggle: (k, on) => on ? klasy.add(k) : klasy.delete(k) };
  return Object.assign(new EventTarget(), { documentElement: { classList }, body: { classList }, readyState: 'complete', hidden: false,
    getElementById: id => elementy[id] || null, elementy });
}
// Gościa zna tylko VildaAuthUI swojego okna, a w panelu gość go nie wczytuje (vilda_session_bridge.js).
const sesja = okno => ({ isGuestMode: () => !!okno.VildaAuthUI?.isGuestMode(), hasSessionKey: () => !!okno.sessionStorage.getItem(SESJA),
  isLoggedIn: () => !!okno.sessionStorage.getItem(SESJA), getCurrentUser: () => okno.VildaVault ? okno.VildaVault.getCurrentUser() : null });

// Okno aplikacji: konto, sejf i plan. zalogowany — jest zapis logowania; odblokowany — sejf już otwarty.
function aplikacja({ zalogowany = null, odblokowany = false, gosc = false, dane = {}, powloka = true } = {}) {
  const sessionStorage = magazyn(), localStorage = magazyn();
  if (zalogowany) sessionStorage.setItem(SESJA, JSON.stringify({ v: 2, userId: zalogowany }));
  if (gosc) sessionStorage.setItem('VildaGuestMode', '1');
  for (const [k, v] of Object.entries(dane)) localStorage.setItem(k, v);
  const stan = { konto: zalogowany || LEKARZ, odblokowany, gosc, gotowe: odblokowany || gosc, wstrzymaj: null, znacznik: 1, wczytanOdNowa: 0, przyOdblokowaniu: [], przyBlokadzie: [] };
  const w = Object.assign(new EventTarget(), {
    document: dokument(), sessionStorage, localStorage, crypto, atob, btoa, navigator: {}, frameElement: null, AbortController,
    setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, clearTimeout, setInterval() {},
    fetch: async () => { throw new Error('bez sieci'); }, location: { reload() { stan.wczytanOdNowa++; } },
    VildaVault: { isUnlocked: () => stan.odblokowany, getCurrentUser: () => stan.odblokowany ? { userId: stan.konto } : null,
      onUnlock: f => stan.przyOdblokowaniu.push(f), onLock: f => stan.przyBlokadzie.push(f),
      getEntitlementSlotId: async () => { await stan.wstrzymaj?.promise; return MIEJSCE; },
      captureSyncOperationSession: () => 1, assertSyncOperationSession: x => x === 1 },
    VildaAuthUI: { isBootReady: () => stan.gotowe, isGuestMode: () => stan.gosc },
    VildaSyncIntegration: { serverContactAllowed: () => false },
  });
  Object.assign(w, { top: w, parent: w, VildaSession: sesja(w) });
  if (powloka) w.VildaShell = { navigate() {}, getPatientContextToken: () => 'znacznik-' + stan.znacznik };
  const wyslij = typ => w.document.dispatchEvent(new CustomEvent(typ));
  return { w, stan, wyslij,
    wczytajPlan() { new Function('window', modulPlanu)(w); return chwila(); },
    nowyPodpis(wartosc) { localStorage.setItem(PODPIS + stan.konto, wartosc); w.dispatchEvent(zdarzenie('storage', { key: PODPIS + stan.konto })); return chwila(); },
    zaloguj(konto = LEKARZ) {
      Object.assign(stan, { konto, odblokowany: true, gosc: false });
      sessionStorage.removeItem('VildaGuestMode');
      sessionStorage.setItem(SESJA, JSON.stringify({ v: 2, userId: konto }));
      stan.przyOdblokowaniu.forEach(f => f()); stan.gotowe = true; wyslij('vilda:auth-boot-settled');
      return chwila();
    },
    wyloguj() { stan.odblokowany = false; sessionStorage.removeItem(SESJA); stan.przyBlokadzie.forEach(f => f('manual')); return chwila(); } };
}
// Strona kalkulatora w panelu powłoki albo otwarta osobno. widoki — kolejne widoki, które zobaczyłby użytkownik.
function strona(app, { osobno = false } = {}) {
  const w = osobno ? app.w : Object.assign(new EventTarget(), { document: dokument(), sessionStorage: app.w.sessionStorage, localStorage: app.w.localStorage,
    AbortController, frameElement: { matches: s => s === 'iframe.app-pane' }, parent: app.w, top: app.w, location: app.w.location });
  if (!osobno) w.VildaSession = sesja(w);
  const zegary = new Map(), bloki = [], widoki = [], elementy = w.document.elementy;
  let numer = 0;
  if (!osobno) { w.setTimeout = (f, ms) => { zegary.set(++numer, { f, ms }); return numer; }; w.clearTimeout = n => zegary.delete(n); }
  w.VildaGhWydanieKarta = { renderInto(slot, ctx) {
    const blok = { ctx, czyszczen: 0, usuniety: false, wyczysc() { this.czyszczen++; }, destroy() { this.usuniety = true; } };
    bloki.push(blok); slot.replaceChildren(blok); return blok;
  } };
  const widok = () => Object.keys(WIDOKI).filter(id => !elementy[id].hidden).map(id => WIDOKI[id]).join('+');
  for (const id of Object.keys(WIDOKI)) {
    let ukryty = elementy[id].hidden;
    Object.defineProperty(elementy[id], 'hidden', { get: () => ukryty, set(v) {
      ukryty = v; queueMicrotask(() => { if (widok() !== widoki.at(-1)) widoki.push(widok()); });
    } });
  }
  new Function('window', plik('vilda_gh_kalkulator.js'))(w);
  return { w, bloki, widoki, elementy, zegary, widok,
    minelo8s() { expect([...zegary.values()].map(z => z.ms)).toEqual([8000]); const [[n, z]] = zegary; zegary.delete(n); z.f(); return chwila(); } };
}
async function otwarty(sekundy) {
  const app = aplikacja({ zalogowany: LEKARZ, odblokowany: true, dane: { [PODPIS + LEKARZ]: await podpis(sekundy) } });
  await app.wczytajPlan();
  await az(() => app.w.VildaProAccess.hasAccess()).toBe(true);
  const s = strona(app);
  await chwila();
  expect(s.widoki).toEqual(['jest']);
  return { app, s };
}

describe('kalkulator dawki GH / IGF-1: plan PRO w powłoce', () => {
  it('konto z planem widzi kalkulator od razu, a odnowienie planu nie rusza pól', async () => {
    const { app, s } = await otwarty();
    expect(s.bloki[0].ctx).toMatchObject({ presentation: 'kalkulator', patientId: '' });
    app.stan.wstrzymaj = Promise.withResolvers();
    await app.nowyPodpis(await podpis());
    expect(app.w.VildaProAccess.hasAccess()).toBe(false);
    expect(s.widoki).toEqual(['jest']);
    app.stan.wstrzymaj.resolve(); app.stan.wstrzymaj = null;
    await az(() => app.w.VildaProAccess.hasAccess()).toBe(true);
    await chwila();
    expect([s.bloki.length, s.bloki[0].czyszczen, s.bloki[0].usuniety, s.widoki]).toEqual([1, 0, false, ['jest']]);
  });

  it('konto bez planu widzi od razu kartę planu, a pola nie powstają', async () => {
    const app = aplikacja({ zalogowany: LEKARZ, odblokowany: true });
    await app.wczytajPlan();
    const s = strona(app);
    await chwila();
    expect([s.widoki, s.bloki.length, s.zegary.size]).toEqual([['brak'], 0, 0]);
  });

  it('gość na urządzeniu z cudzym planem widzi kartę planu, a po zalogowaniu się na konto z planem — kalkulator', async () => {
    const app = aplikacja({ gosc: true, dane: { [PODPIS + INNY]: await podpis(), [ZNANY + INNY]: JSON.stringify({ pro: true, until: Date.now() + 864e5 }) } });
    await app.wczytajPlan();
    const s = strona(app);
    await chwila();
    expect([s.widoki, s.bloki.length, s.zegary.size]).toEqual([['brak'], 0, 0]);
    app.w.localStorage.setItem(PODPIS + LEKARZ, await podpis());
    await app.zaloguj();
    await az(() => s.widok()).toBe('jest');
  });

  it('cofnięty plan zamyka kalkulator i usuwa pola', async () => {
    const { app, s } = await otwarty();
    app.w.VildaProAccess.clearEntitlementToken();
    await chwila();
    expect([s.widok(), s.bloki[0].usuniety, s.elementy.ghKalkulator.dzieci]).toEqual(['brak', true, []]);
  });

  it('plan, który wygasa przy otwartym kalkulatorze, zamyka go bez kliknięcia', async () => {
    const { s } = await otwarty(2);
    await expect.poll(() => s.widok(), { timeout: 4000 }).toBe('brak');
    expect(s.bloki[0].usuniety).toBe(true);
  });

  it('wylogowanie zamyka kalkulator i usuwa pola', async () => {
    const { app, s } = await otwarty();
    await app.wyloguj();
    expect([s.widok(), s.bloki[0].usuniety]).toEqual(['brak', true]);
  });

  it('niepotwierdzony plan: wczytywanie, po 8 s karta planu, a późniejsze potwierdzenie otwiera kalkulator', async () => {
    const app = aplikacja({ zalogowany: LEKARZ, dane: { [PODPIS + LEKARZ]: await podpis() } });
    await app.wczytajPlan();
    const s = strona(app);
    await chwila();
    expect(s.widok()).toBe('czeka');
    await s.minelo8s();
    expect(s.widok()).toBe('brak');
    await app.zaloguj();
    await az(() => [s.widok(), s.bloki.length]).toEqual(['jest', 1]);
    // Następne niepotwierdzenie znów zaczyna się od wczytywania, a nie od karty planu.
    app.w.localStorage.setItem(ZNANY + LEKARZ, JSON.stringify({ pro: true, until: Date.now() + 864e5 }));
    await app.nowyPodpis('zly.podpis');
    await az(() => s.widok()).toBe('czeka');
    await s.minelo8s();
    expect(s.widok()).toBe('brak');
  });

  it('czas logowania nie liczy się do 8 s: po zalogowaniu strona czeka na plan i nie pokazuje karty planu', async () => {
    const app = aplikacja({ dane: { [PODPIS + LEKARZ]: await podpis() } });
    await app.wczytajPlan();
    const s = strona(app);
    await chwila();
    expect([s.widok(), s.zegary.size]).toEqual(['brak', 0]);
    const dotad = s.widoki.length;
    app.stan.wstrzymaj = Promise.withResolvers();
    await app.zaloguj();
    await az(() => s.widoki.slice(dotad)).toEqual(['czeka']);
    app.stan.wstrzymaj.resolve(); app.stan.wstrzymaj = null;
    await az(() => s.widok()).toBe('jest');
    expect(s.widoki.slice(dotad)).toEqual(['czeka', 'jest']);
  });

  it('zmiana pacjenta, konta albo wizyty zaczyna pola od nowa, a sam sygnał bez zmiany — nie', async () => {
    const { app, s } = await otwarty();
    const sygnal = () => s.w.document.dispatchEvent(new CustomEvent('vilda:patient-context-changed'));
    sygnal();
    expect(s.bloki[0].czyszczen).toBe(0);
    app.stan.znacznik = 2;
    sygnal();
    sygnal();
    expect([s.bloki[0].czyszczen, s.bloki.length, s.widoki]).toEqual([1, 1, ['jest']]);
  });

  it('usunięty panel przestaje słuchać powłoki', async () => {
    const { app, s } = await otwarty();
    s.w.dispatchEvent(zdarzenie('pagehide', { persisted: false }));
    app.w.VildaProAccess.clearEntitlementToken();
    await chwila();
    expect(s.widoki).toEqual(['jest']);
  });
});

describe('kalkulator dawki GH / IGF-1: strona otwarta osobno', () => {
  it('bez logowania pokazuje kartę planu', async () => {
    const s = strona(aplikacja({ powloka: false }), { osobno: true });
    await chwila();
    expect([s.widoki, s.bloki.length]).toEqual([['brak'], 0]);
  });

  it.each([['z planem', true, 'jest'], ['bez planu', false, 'brak']])('konto %s: czeka na moduł planu i pokazuje właściwy widok', async (_, pro, koniec) => {
    const app = aplikacja({ zalogowany: LEKARZ, odblokowany: true, powloka: false, dane: pro ? { [PODPIS + LEKARZ]: await podpis() } : {} });
    const s = strona(app, { osobno: true });
    await chwila();
    expect(s.widok()).toBe('czeka');
    await app.wczytajPlan();
    app.wyslij('vilda:auth-loaded'); app.wyslij('vilda:session-changed');
    await az(() => [s.widok(), s.bloki.length]).toEqual([koniec, pro ? 1 : 0]);
  });

  // Przeglądarka oddaje stronę z pamięci razem z otwartym kontem i wpisami, także po wylogowaniu na innej stronie.
  it('po „Wstecz” wczytuje się od nowa i nie pokazuje wpisów; panel w powłoce zostaje', async () => {
    const app = aplikacja({ zalogowany: LEKARZ, odblokowany: true, powloka: false, dane: { [PODPIS + LEKARZ]: await podpis() } });
    await app.wczytajPlan();
    const s = strona(app, { osobno: true });
    await az(() => s.widok()).toBe('jest');
    s.w.dispatchEvent(zdarzenie('pageshow', { persisted: false }));
    expect([s.widok(), app.stan.wczytanOdNowa, s.bloki[0].usuniety]).toEqual(['jest', 0, false]);
    s.w.dispatchEvent(zdarzenie('pageshow', { persisted: true }));
    expect([app.stan.wczytanOdNowa, s.bloki[0].usuniety, s.elementy.ghKalkulator.dzieci]).toEqual([1, true, []]);

    const wPowloce = await otwarty();
    wPowloce.s.w.dispatchEvent(zdarzenie('pageshow', { persisted: true }));
    expect([wPowloce.app.stan.wczytanOdNowa, wPowloce.s.bloki[0].usuniety, wPowloce.s.bloki[0].czyszczen]).toEqual([0, false, 0]);
  });
});
