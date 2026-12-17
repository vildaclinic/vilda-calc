import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// P-DOCPRO-PRO-LADOWANIE (zgłoszenie właściciela 2026-12-10): przy pierwszym wejściu do DocPro po
// uruchomieniu aplikacji subskrybent PRO widział przez chwilę baner „DocPro wymaga planu Vilda PRO”.
// Skrypt startowy w <head> szukał sesji sejfu w localStorage, a sejf trzyma ją w sessionStorage karty,
// więc zawsze ustawiał „brak PRO”. Teraz ślad planu PRO na urządzeniu daje ekran ładowania
// (vilda-pro-pending), a VildaProUi rozstrzyga go na treść albo baner. Dane wyłącznie fikcyjne.

const html = readFileSync(new URL('../../docpro.html', import.meta.url), 'utf8');
const bootstrap = (() => {
  const start = html.indexOf('<script>', html.indexOf('PRO-gate bootstrap'));
  return html.slice(start + '<script>'.length, html.indexOf('</script>', start));
})();
const proUi = readFileSync(new URL('../../vilda_pro_ui.js', import.meta.url), 'utf8');

const UID = 'fikcyjny-lekarz-a', INNY = 'fikcyjny-lekarz-b';
const sesja = uid => JSON.stringify({ v: 2, userId: uid });
const podpowiedz = (until = Date.now() + 864e5) => JSON.stringify({ pro: true, until });

function storage(entries = {}, { throws = false } = {}) {
  const map = new Map(Object.entries(entries));
  const guard = () => { if (throws) throw Error('FIKCYJNY_BRAK_DOSTEPU'); };
  return {
    get length() { guard(); return map.size; },
    key(i) { guard(); return [...map.keys()][i] ?? null; },
    getItem(key) { guard(); return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { guard(); map.set(key, String(value)); },
    removeItem(key) { guard(); map.delete(key); },
  };
}

function zegar() {
  let now = 0, seq = 0;
  const timers = new Map();
  return {
    setTimeout(fn, ms) { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= now && timers.has(id)) { timers.delete(id); t.fn(); }
      }
    },
    get pending() { return timers.size; },
  };
}

function okno({ session = {}, local = {}, sessionThrows = false, localThrows = false, ladowanie = true } = {}) {
  const classes = new Set(), listeners = new Map(), dispatched = [], clock = zegar();
  const document = {
    readyState: 'complete',
    documentElement: { classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c),
    } },
    getElementById: id => (id === 'proGateLoading' && ladowanie ? {} : null),
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) || []), fn]),
    dispatchEvent: event => { dispatched.push(event.type); (listeners.get(event.type) || []).forEach(fn => fn(event)); return true; },
  };
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const win = {
    document, CustomEvent, JSON, Date, atob,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    sessionStorage: storage(session, { throws: sessionThrows }),
    localStorage: storage(local, { throws: localThrows }),
  };
  win.window = win;
  const context = vm.createContext(win);
  return {
    win, context, clock, dispatched,
    klasy: () => [...classes].sort(),
    startuj() { vm.runInContext(bootstrap, context); },
    zaladujProUi() { vm.runInContext(proUi, context); },
    zmiana(type = 'vildaProAccessChanged') { document.dispatchEvent(new CustomEvent(type)); },
  };
}

function dostep(stan) {
  return { hasAccess: () => stan.value === 'pro', getDisplayState: () => stan.value };
}

describe('P-DOCPRO-PRO-LADOWANIE: skrypt startowy DocPro', () => {
  it('znajduje sesję sejfu w sessionStorage karty i przy podpowiedzi PRO pokazuje ekran ładowania, nie baner', () => {
    const w = okno({ session: { 'vilda-vault-session-v2': sesja(UID) }, local: { ['vilda-pro-ui-hint-v1:' + UID]: podpowiedz() } });
    w.startuj();
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
  });

  it('token PRO lub zapamiętany plan bieżącego konta też dają ekran ładowania', () => {
    const token = okno({ session: { 'vilda-vault-session-v2': sesja(UID) }, local: { ['vilda-pro-token-v1:' + UID]: 'a.b.c' } });
    token.startuj();
    expect(token.klasy()).toEqual(['vilda-pro-pending']);
    const plan = okno({ session: { 'vilda-vault-session-v2': sesja(UID) },
      local: { ['vilda-pro-plan-v1:' + UID]: JSON.stringify({ plan: 'pro', validUntil: new Date(Date.now() + 864e5).toISOString() }) } });
    plan.startuj();
    expect(plan.klasy()).toEqual(['vilda-pro-pending']);
  });

  it('bez śladu PRO bieżącego konta zostaje baner od pierwszej klatki', () => {
    for (const local of [{}, { ['vilda-pro-ui-hint-v1:' + UID]: podpowiedz(Date.now() - 1) },
      { ['vilda-pro-ui-hint-v1:' + INNY]: podpowiedz(), ['vilda-pro-token-v1:' + INNY]: 'a.b.c' },
      { ['vilda-pro-plan-v1:' + UID]: JSON.stringify({ plan: 'free', validUntil: null }) }]) {
      const w = okno({ session: { 'vilda-vault-session-v2': sesja(UID) }, local });
      w.startuj();
      expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    }
  });

  it('bez sesji w karcie: dowolny token lub podpowiedź PRO na urządzeniu daje ekran ładowania, jak getDisplayState', () => {
    const slad = okno({ local: { ['vilda-pro-token-v1:' + INNY]: 'a.b.c' } });
    slad.startuj();
    expect(slad.klasy()).toEqual(['vilda-pro-pending']);
    const pusto = okno({ local: { analyticsConsent: 'denied' } });
    pusto.startuj();
    expect(pusto.klasy()).toEqual(['vilda-pro-inactive']);
  });

  it('błąd odczytu pamięci przeglądarki daje baner, nie ekran ładowania', () => {
    const w = okno({ sessionThrows: true, localThrows: true });
    w.startuj();
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
  });

  it('gdy VildaProUi się nie wczyta, ekran ładowania przechodzi w baner po 10 s', () => {
    const w = okno({ session: { 'vilda-vault-session-v2': sesja(UID) }, local: { ['vilda-pro-ui-hint-v1:' + UID]: podpowiedz() } });
    w.startuj();
    w.clock.advance(9999);
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
    w.clock.advance(1);
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
  });

  it('gdy VildaProUi działa, zabezpieczenie startowe nie nadpisuje jego stanu', () => {
    const stan = { value: 'unknown' };
    const w = okno({ session: { 'vilda-vault-session-v2': sesja(UID) }, local: { ['vilda-pro-ui-hint-v1:' + UID]: podpowiedz() } });
    w.startuj();
    w.win.VildaProAccess = dostep(stan);
    w.zaladujProUi();
    w.clock.advance(7000);
    stan.value = 'pro'; w.zmiana();
    w.clock.advance(5000);
    expect(w.klasy()).toEqual(['vilda-pro-active']);
  });
});

describe('P-DOCPRO-PRO-LADOWANIE: VildaProUi', () => {
  it.each([500, 9500])('po sygnale sesji wraca z ładowania bez zmiany trybu po %i ms', ms => {
    const stan = { value: 'pro' }, w = okno();
    w.win.VildaProAccess = { ...dostep(stan), isRenewing: () => stan.value === 'unknown' };
    w.zaladujProUi();
    stan.value = 'unknown';
    w.zmiana('vildaProRenewalChanged');
    expect(w.klasy()).toEqual(['vilda-pro-active']);
    w.zmiana('vilda:session-changed');
    w.clock.advance(ms);
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
    expect(w.dispatched).not.toContain('vilda:pro-gate-active');
    stan.value = 'pro';
    w.zmiana('vildaProRenewalChanged');
    expect(w.klasy()).toEqual(['vilda-pro-active']);
    expect(w.clock.pending).toBe(0);
  });

  it('cofnięcie dostępu w trakcie odnowienia nie czeka na limit ładowania', () => {
    const stan = { value: 'pro' }, w = okno();
    w.win.VildaProAccess = { ...dostep(stan), isRenewing: () => stan.value === 'unknown' };
    w.zaladujProUi();
    stan.value = 'unknown';
    w.zmiana('vilda:session-changed');
    w.clock.advance(9000);
    stan.value = 'free';
    w.zmiana('vildaProRenewalChanged');
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    expect(w.dispatched).toContain('vilda:pro-gate-active');
    expect(w.clock.pending).toBe(0);
  });

  it('plan potwierdzony: treść, bez ekranu ładowania i bez zdarzenia bramki', () => {
    const w = okno();
    w.win.VildaProAccess = dostep({ value: 'pro' });
    w.zaladujProUi();
    expect(w.klasy()).toEqual(['vilda-pro-active']);
    expect(w.dispatched).toEqual([]);
  });

  it('plan nierozstrzygnięty na DocPro: ekran ładowania, a po potwierdzeniu od razu treść', () => {
    const stan = { value: 'unknown' }, w = okno();
    w.win.VildaProAccess = dostep(stan);
    w.zaladujProUi();
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
    expect(w.dispatched).toEqual([]);
    stan.value = 'pro'; w.zmiana();
    expect(w.klasy()).toEqual(['vilda-pro-active']);
    expect(w.clock.pending).toBe(0);
    expect(w.dispatched).toEqual(['vildaProAccessChanged']);
  });

  it('plan odrzucony po ekranie ładowania: baner i zdarzenie bramki', () => {
    const stan = { value: 'unknown' }, w = okno();
    w.win.VildaProAccess = dostep(stan);
    w.zaladujProUi();
    stan.value = 'free'; w.zmiana();
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    expect(w.dispatched).toContain('vilda:pro-gate-active');
  });

  it('po 8 s bez rozstrzygnięcia: baner, a kolejne zdarzenia z tym samym stanem nie wracają do ładowania', () => {
    const stan = { value: 'unknown' }, w = okno();
    w.win.VildaProAccess = dostep(stan);
    w.zaladujProUi();
    w.clock.advance(7999);
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
    w.clock.advance(1);
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    expect(w.dispatched).toContain('vilda:pro-gate-active');
    w.zmiana('vilda:session-changed');
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    stan.value = 'pro'; w.zmiana();
    expect(w.klasy()).toEqual(['vilda-pro-active']);
    stan.value = 'unknown'; w.zmiana();
    expect(w.klasy()).toEqual(['vilda-pro-pending']);
  });

  it('strona bez ekranu ładowania (kalkulator, Ustawienia, Subskrypcja) traktuje stan nierozstrzygnięty jak dawniej', () => {
    const w = okno({ ladowanie: false });
    w.win.VildaProAccess = dostep({ value: 'unknown' });
    w.zaladujProUi();
    expect(w.klasy()).toEqual(['vilda-pro-inactive']);
    expect(w.clock.pending).toBe(0);
  });

  it('brak modułu dostępu albo błąd odczytu stanu daje baner', () => {
    const brak = okno();
    brak.zaladujProUi();
    expect(brak.klasy()).toEqual(['vilda-pro-inactive']);
    const blad = okno();
    blad.win.VildaProAccess = { hasAccess: () => false, getDisplayState: () => { throw Error('FIKCYJNY_BLAD'); } };
    blad.zaladujProUi();
    expect(blad.klasy()).toEqual(['vilda-pro-inactive']);
  });

  it('podmieniony hasAccess (podgląd, testy) nadal rozstrzyga o treści', () => {
    const w = okno();
    w.win.VildaProAccess = { hasAccess: () => true, getDisplayState: () => 'unknown' };
    w.zaladujProUi();
    expect(w.klasy()).toEqual(['vilda-pro-active']);
  });
});
