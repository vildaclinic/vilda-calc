// P-WYSLANIE-POTWIERDZONE (docs/clinical/ALGORITHMS.md): w trybach, które trzymają konto tylko w karcie
// przeglądarki, zapis jest pamiętany do potwierdzenia przez serwer. Prawdziwe vilda_session_bridge.js,
// vilda_sync_integration.js i vilda_unsaved_guard.js; sejf, serwer i dokument to atrapy. Dane fikcyjne.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

const tick = ms => vi.advanceTimersByTimeAsync(ms);
const PREFIX = 'vilda-session-unsent-v1:';
const magazyn = mapa => ({ key: i => [...mapa.keys()][i] ?? null, get length() { return mapa.size; },
  getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, String(v)), removeItem: k => mapa.delete(k) });

// Jedna strona karty przeglądarki. `sesja` to wspólne dla jej stron sessionStorage.
function strona({ tryb = 'cloud-only', plik = 'app.html', sesja = new Map(), rodzic = null, synchronizacja = true, wlaczona = true, konto = 'konto-A', pro = true, nawigacja = false, epoka = false, znacznik = false, pozniejSejf = false } = {}) {
  const nasluchy = {}, zdarzenia = new EventTarget(), doc = new EventTarget(), lokalne = new Map(wlaczona ? [['vilda-sync-enabled-v1', 'true']] : []);
  const stan = { konto: null, sesja: 0, pro, odnawia: false, tryb: 'legacy' }, nawigacje = new EventTarget();
  const on = nazwa => fn => { (nasluchy[nazwa] ||= []).push(fn); };
  const emituj = (nazwa, zdarzenie) => (nasluchy[nazwa] || []).forEach(fn => fn(zdarzenie));
  const vault = {
    getCurrentUser: () => stan.konto ? { userId: stan.konto } : null, isUnlocked: () => !!stan.konto,
    isCloudOnlyMode: () => tryb === 'cloud-only', isEphemeralMode: () => tryb === 'ephemeral', isCloudOnlyAdapterActive: () => false,
    canWarmStartCloudOnly: async () => true, epochSyncRequired: () => epoka,
    selectPatientClinicalRoute: () => ({ mode: stan.tryb, writeAvailable: false }), preparePatientClinicalRoute: async () => ({ mode: 'legacy' }),
    captureSyncOperationSession: () => stan.sesja, assertSyncOperationSession: s => { if (s !== stan.sesja) throw Error('session'); return true; },
    onPatientSaved: on('saved'), onPatientDeleted: on('deleted'), onPatientNoteChanged: on('note'), onNoteChanged: on('library'),
    onPatientListChanged: on('list'), onUnlock: on('unlock'), onLock: on('lock'),
  };
  const serwer = vi.fn(async () => ({ action: 'uploaded' }));
  const VildaSync = {
    async syncPush() {
      const potwierdz = win.VildaSyncIntegration.beginCloudPublication?.();
      const wynik = await serwer(); potwierdz?.(); return wynik;
    },
    async syncPull() { const wynik = { action: 'up-to-date' }; emituj('complete', { operation: 'pull', result: wynik }); return wynik; },
    syncFull: async () => ({}), isEventLogEnabled: () => false, onSyncStart() {}, onSyncComplete: on('complete'), onSyncError: on('error'),
  };
  doc.hidden = false; doc.readyState = 'complete';
  doc.documentElement = { classList: { contains: () => true } };
  doc.querySelector = () => null; doc.querySelectorAll = () => []; doc.getElementById = () => null;
  doc.createElement = typ => ({ typ, addEventListener() {}, remove() {} });
  doc.head = { dolaczone: [], appendChild(el) { this.dolaczone.push((el.src || el.href || '').split('?')[0]); } };
  const win = {
    document: doc, VildaVault: vault, location: { pathname: '/' + plik, origin: 'https://aplikacja.test', href: 'https://aplikacja.test/' + plik }, navigator: { onLine: true }, localStorage: magazyn(lokalne), sessionStorage: magazyn(sesja),
    setTimeout, clearTimeout, setInterval, clearInterval, CustomEvent,
    dispatchEvent: zdarzenia.dispatchEvent.bind(zdarzenia), addEventListener: zdarzenia.addEventListener.bind(zdarzenia), removeEventListener: zdarzenia.removeEventListener.bind(zdarzenia),
  };
  win.VildaProAccess = { hasAccess: () => stan.pro, isRenewing: () => stan.odnawia };
  const siec = win.fetch = vi.fn(async () => 'odpowiedź');
  if (znacznik) doc.querySelector = wybor => wybor === 'meta[name="vilda-sync-on-demand"]' ? {} : null;
  if (pozniejSejf) win.VildaVault = null;
  if (nawigacja) win.navigation = nawigacje;
  win.parent = rodzic || win; win.top = rodzic || win; win.self = win.window = win;
  if (synchronizacja) win.VildaSync = VildaSync;
  loadBrowserScript('vilda_session_bridge.js', win);
  if (synchronizacja) loadBrowserScript('vilda_sync_integration.js', win);
  const odblokuj = () => { stan.konto = konto; stan.sesja++; emituj('unlock', {}); };
  odblokuj();
  const dolacz = () => { win.VildaSync = VildaSync; loadBrowserScript('vilda_sync_integration.js', win); };
  return { win, stan, siec, sesja, serwer, emituj, vault, odblokuj, VildaSync, dolacz,
    ustawPlan: wartosc => { stan.pro = wartosc; doc.dispatchEvent(new Event('vildaProAccessChanged')); },
    // Zamknięcie albo odświeżenie karty: czy przeglądarka zapyta „Opuścić stronę?”.
    zamknij: () => !zdarzenia.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    kliknij: zdarzenie => zdarzenia.dispatchEvent(zdarzenie),
    przejdz: (url, reszta = {}) => nawigacje.dispatchEvent(Object.assign(new Event('navigate'), { navigationType: 'push', destination: { url, sameDocument: false }, ...reszta })),
    zablokuj: () => { stan.konto = null; stan.sesja++; emituj('lock'); },
    czeka: () => win.VildaSession.hasUnsentChanges(), slady: () => [...sesja.keys()].filter(k => k.startsWith(PREFIX)) };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T10:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('pamięć o zapisie do potwierdzonego wysłania', () => {
  it.each(['cloud-only', 'ephemeral'])('tryb %s: zapis, korekta, usunięcie, notatka i zmiana listy czekają na potwierdzenie', async tryb => {
    for (const [nazwa, zdarzenie] of [['saved', {}], ['deleted', {}], ['note', { action: 'save' }], ['note', { action: 'delete' }], ['library', { action: 'save' }], ['list', {}]]) {
      const s = strona({ tryb }); await tick(100);
      expect(s.czeka()).toBe(false);
      s.emituj(nazwa, zdarzenie);
      expect([nazwa, s.czeka()]).toEqual([nazwa, true]);
      await tick(5000);
      expect([nazwa, s.czeka(), s.serwer.mock.calls.length > 0, s.slady()]).toEqual([nazwa, false, true, []]);
    }
  });

  it('zmiana tylko w karcie przeglądarki wychodzi po kilku sekundach, a na „Komputerze prywatnym” jak dotąd po minucie', async () => {
    const chmura = strona(); await tick(100); chmura.emituj('saved', {}); await tick(3500);
    expect(chmura.serwer).toHaveBeenCalledTimes(1);
    const prywatny = strona({ tryb: 'local' }); await tick(2000); prywatny.emituj('saved', {}); await tick(50_000);
    expect([prywatny.serwer.mock.calls.length, prywatny.czeka(), prywatny.slady()]).toEqual([0, false, []]);
    await tick(15_000); expect(prywatny.serwer).toHaveBeenCalledTimes(1);
  });

  it('„Zaloguj jednorazowo” nie włącza synchronizacji w przeglądarce, a zmiana i tak wychodzi sama', async () => {
    for (const nazwa of ['saved', 'deleted', 'note', 'library', 'list']) {
      const s = strona({ tryb: 'ephemeral', wlaczona: false }); await tick(100);
      s.emituj(nazwa, { action: 'save' }); await tick(4000);
      expect([nazwa, s.serwer.mock.calls.length, s.czeka(), s.slady()]).toEqual([nazwa, 1, false, []]);
      s.emituj(nazwa, { action: 'merge' }); await tick(5000); expect(s.serwer).toHaveBeenCalledTimes(1);
    }
    const prywatny = strona({ tryb: 'local', wlaczona: false }); await tick(100); prywatny.emituj('saved', {}); await tick(120_000);
    expect(prywatny.serwer).not.toHaveBeenCalled();
  });

  it('wyłączenie przełącznika po zapisie nie zmienia zaplanowanej wysyłki na „Komputerze prywatnym” ani bez PRO', async () => {
    for (const opcje of [{ tryb: 'local' }, { tryb: 'local', pro: false }, { pro: false }, { tryb: 'ephemeral', pro: false }]) {
      const s = strona(opcje); await tick(2000); s.emituj('saved', {}); await tick(10_000);
      s.win.localStorage.removeItem('vilda-sync-enabled-v1'); await tick(60_000);
      expect([opcje, s.serwer.mock.calls.length]).toEqual([opcje, 1]);
    }
  });

  it('„Komputer w pracy” z wyłączonym przełącznikiem nie wysyła w tle, ale pamięta, że zapis czeka', async () => {
    const s = strona({ wlaczona: false }); await tick(100); s.emituj('saved', {}); await tick(120_000);
    expect([s.serwer.mock.calls.length, s.czeka(), s.zamknij()]).toEqual([0, true, true]);
  });

  it('strona narzędzia po utracie PRO wysyła jeszcze zapis z czasu PRO, a nowych nie planuje', async () => {
    const s = strona({ znacznik: true, plik: 'steroidy.html' }), adres = 'https://sync.vildasync.com/v3/transfer'; await tick(100);
    s.emituj('saved', {}); s.ustawPlan(false); expect(await s.win.fetch(adres)).toBe('odpowiedź');
    await tick(4000); expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([1, false]);
    await expect(s.win.fetch(adres)).rejects.toThrow(TypeError);
    const pobranie = vi.spyOn(s.VildaSync, 'syncPull'), pelna = vi.spyOn(s.VildaSync, 'syncFull');
    s.emituj('saved', {}); s.emituj('note', { action: 'save' }); await tick(120_000); s.win.dispatchEvent(new Event('focus')); s.win.dispatchEvent(new Event('online')); await tick(60_000);
    expect([s.serwer.mock.calls.length, pobranie.mock.calls.length, pelna.mock.calls.length]).toEqual([1, 0, 0]);
  });

  it.each([['V3', false], ['V4', true]])('konto %s: plan kończy się w trakcie wysyłki, a po powrocie PRO następny zapis wychodzi sam', async (_, epoka) => {
    for (const tryb of ['cloud-only', 'ephemeral']) for (const znacznik of [false, true]) for (const awaria of [false, true]) {
      const s = strona({ tryb, epoka, znacznik, wlaczona: tryb === 'cloud-only' }); let koniec; await tick(100);
      s.serwer.mockImplementationOnce(() => new Promise((ok, blad) => { koniec = awaria ? () => blad(Error('offline')) : () => ok({ action: 'uploaded' }); }));
      s.emituj('saved', {}); await tick(4000); s.ustawPlan(false); koniec(); await tick(60_000);
      s.ustawPlan(true); s.emituj('saved', {}); await tick(60_000);
      expect([tryb, znacznik, awaria, s.serwer.mock.calls.length, s.czeka()]).toEqual([tryb, znacznik, awaria, awaria ? 3 : 2, false]);
    }
  });

  it.each([['V3', false], ['V4', true]])('konto %s: zmiana listy oczekujących w Terminarzu czeka na wysłanie i wychodzi sama tylko w sesji PRO', async (_, epoka) => {
    for (const tryb of ['cloud-only', 'ephemeral']) {
      const s = strona({ tryb, epoka, plik: 'terminarz.html', wlaczona: tryb === 'cloud-only' }); await tick(100);
      s.win.VildaSession.noteWaitlistChange(); expect([s.czeka(), s.zamknij(), s.slady()]).toEqual([true, true, [PREFIX + 'terminarz.html']]);
      await tick(5000); expect([tryb, s.serwer.mock.calls.length, s.czeka()]).toEqual([tryb, 1, false]);
    }
    for (const opcje of [{ pro: false }, { tryb: 'local' }, { tryb: 'local', pro: false }, { tryb: 'ephemeral', pro: false, wlaczona: false }]) {
      const s = strona({ ...opcje, epoka, plik: 'terminarz.html' }); await tick(2000);
      s.win.VildaSession.noteWaitlistChange(); await tick(120_000); expect([opcje, s.serwer.mock.calls.length, s.czeka(), s.slady()]).toEqual([opcje, 0, false, []]);
    }
  });

  it('konto V4: koniec starej wysyłki po blokadzie i odblokowaniu nie dubluje wysyłki nowej sesji', async () => {
    const s = strona({ epoka: true }), konce = []; await tick(100);
    s.serwer.mockImplementation(() => new Promise(ok => { konce.push(() => ok({ action: 'uploaded' })); }));
    s.emituj('saved', {}); await tick(4000); s.zablokuj(); s.odblokuj(); s.emituj('saved', {}); await tick(4000); expect(konce).toHaveLength(2);
    konce[0](); await tick(10); s.emituj('saved', {}); await tick(4000); expect([konce.length, s.czeka()]).toEqual([2, true]);
    konce[1](); await tick(10_000); expect(konce).toHaveLength(3); konce[2](); await tick(10_000); expect([konce.length, s.czeka()]).toEqual([3, false]);
  });

  it('konto V4: błąd wysyłki po wyłączeniu przełącznika w innej karcie nie zatrzymuje następnych zapisów', async () => {
    const s = strona({ epoka: true }); let blad; await tick(100);
    s.serwer.mockImplementationOnce(() => new Promise((_, nie) => { blad = nie; })); s.emituj('saved', {}); await tick(4000);
    s.win.localStorage.removeItem('vilda-sync-enabled-v1'); blad(Error('offline')); await tick(10);
    s.win.localStorage.setItem('vilda-sync-enabled-v1', 'true'); s.emituj('saved', {}); await tick(10_000);
    expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([2, false]);
  });

  it('synchronizacja dołączona po zmianie wysyła ją także wtedy, gdy pierwsze pobranie się nie uda', async () => {
    const lab = strona({ plik: 'przelicznik-jednostek.html', synchronizacja: false }); await tick(10);
    lab.VildaSync.syncPull = async () => { throw Error('503'); };
    lab.emituj('note', { action: 'save' }); lab.dolacz(); await tick(4000);
    expect([lab.serwer.mock.calls.length, lab.czeka()]).toEqual([1, false]);
  });

  it('dane pobrane z chmury nie są zmianą do wysłania', async () => {
    const s = strona(); await tick(100);
    s.emituj('note', { action: 'merge' }); s.emituj('list', { action: 'merge' });
    expect(s.czeka()).toBe(false);
  });

  it('zmiana zapisana w trakcie wysyłania zostaje niepotwierdzona do następnego wysłania', async () => {
    const s = strona(), koniec = []; await tick(100);
    s.serwer.mockImplementation(() => new Promise(resolve => { koniec.push(resolve); }));
    s.emituj('saved', {}); await tick(3500); expect(koniec).toHaveLength(1);
    s.emituj('saved', {}); await tick(10); koniec[0]({ action: 'uploaded' }); await tick(1);
    expect([s.czeka(), s.slady()]).toEqual([true, [PREFIX + 'app.html']]);
    koniec[1]({ action: 'uploaded' }); await tick(1); expect([s.czeka(), s.slady()]).toEqual([false, []]);
  });

  it('brak sieci: zmiana czeka i wychodzi po pierwszym udanym pobraniu', async () => {
    const s = strona(); await tick(100);
    s.serwer.mockRejectedValue(Error('offline')); s.emituj('saved', {}); await tick(120_000);
    expect(s.czeka()).toBe(true);
    s.serwer.mockResolvedValue({ action: 'uploaded' }); await s.VildaSync.syncPull(); await tick(3000);
    expect(s.czeka()).toBe(false);
  });

  it('zapamiętany jest wyłącznie identyfikator konta; blokada i wylogowanie kasują ślad, a spóźnione potwierdzenie niczego nie zmienia', async () => {
    const s = strona(); await tick(100); let koniec;
    s.serwer.mockImplementationOnce(() => new Promise(resolve => { koniec = resolve; }));
    s.emituj('saved', { patientId: 'fikcyjna-karta' }); expect([...s.sesja]).toEqual([[PREFIX + 'app.html', 'konto-A']]);
    await tick(3500); s.zablokuj();
    expect([s.czeka(), [...s.sesja]]).toEqual([false, []]);
    s.odblokuj(); expect(s.czeka()).toBe(false); s.emituj('saved', {});
    koniec({ action: 'uploaded' }); await tick(1); expect(s.czeka()).toBe(true);
  });
});

describe('odświeżenie strony i inne strony tej karty', () => {
  it('po odświeżeniu strona pamięta o zmianie i wysyła ją zaraz po pobraniu', async () => {
    const przed = strona(); await tick(100); przed.serwer.mockRejectedValue(Error('offline')); przed.emituj('saved', {});
    vi.clearAllTimers();
    const po = strona({ sesja: przed.sesja }); expect(po.czeka()).toBe(true);
    await tick(5000); expect([po.serwer.mock.calls.length > 0, po.czeka(), po.slady()]).toEqual([true, false, []]);
  });

  it('strona główna przejmuje też zapis z panelu, który jeszcze się nie otworzył; panel przejmuje tylko swój', () => {
    const sesja = new Map([[PREFIX + 'przelicznik-jednostek.html', 'konto-A'], ['inny', '1']]), glowna = { VildaShell: {} };
    expect(strona({ sesja, plik: 'terminarz.html', rodzic: glowna }).czeka()).toBe(false);
    expect(sesja.has(PREFIX + 'przelicznik-jednostek.html')).toBe(true);
    const powloka = strona({ sesja });
    expect([powloka.czeka(), powloka.slady(), sesja.get('inny')]).toEqual([true, [PREFIX + 'app.html'], '1']);
  });

  it('udane pobranie na stronie głównej wznawia zaległą wysyłkę w panelu, który sam nie pobiera', async () => {
    const glowna = strona(), panel = strona({ sesja: glowna.sesja, plik: 'index.html', rodzic: glowna.win }), pobierz = glowna.VildaSync.syncPull;
    glowna.win.VildaShell = {}; glowna.win.document.querySelectorAll = () => [{ contentWindow: panel.win }];
    glowna.VildaSync.syncPull = panel.VildaSync.syncPull = async () => { throw Error('offline'); };
    await tick(100); panel.serwer.mockRejectedValue(Error('offline')); panel.emituj('saved', {}); await tick(60_000);
    // Seria ponowień panelu się skończyła, a własnego zegara panel nie ma.
    panel.serwer.mockClear(); panel.serwer.mockResolvedValue({ action: 'uploaded' }); await tick(60_000);
    expect([panel.serwer.mock.calls.length, panel.czeka()]).toEqual([0, true]);
    await pobierz(); await tick(3000);
    expect([panel.serwer.mock.calls.length, panel.czeka()]).toEqual([1, false]);
  });

  it('blokada strony głównej usuwa też ślad panelu, którego już nie ma; panel usuwa tylko swój', () => {
    const sesja = new Map(), glowna = strona({ sesja }), panel = strona({ sesja, plik: 'terminarz.html', rodzic: { VildaShell: {} } });
    sesja.set(PREFIX + 'steroidy.html', 'konto-A'); sesja.set('inny', '1');
    panel.zablokuj(); expect(sesja.has(PREFIX + 'steroidy.html')).toBe(true);
    glowna.zablokuj(); expect([...sesja]).toEqual([['inny', '1']]);
  });

  it('ślad po innym koncie nie oznacza zmiany i znika', () => {
    const s = strona({ sesja: new Map([[PREFIX + 'app.html', 'konto-B']]) });
    expect([s.czeka(), s.slady()]).toEqual([false, []]);
  });

  it('strona narzędzia bez modułów synchronizacji pobiera je przy pierwszej zmianie, tylko w tych trybach', async () => {
    const lab = strona({ plik: 'przelicznik-jednostek.html', synchronizacja: false }); await tick(10);
    expect(lab.win.document.head.dolaczone).not.toContain('vilda_epoch_sync.js');
    lab.emituj('note', { action: 'save' }); await tick(10);
    expect(lab.win.document.head.dolaczone).toContain('vilda_epoch_sync.js');
    const prywatny = strona({ plik: 'przelicznik-jednostek.html', synchronizacja: false, tryb: 'local' }); prywatny.emituj('note', { action: 'save' }); await tick(10);
    expect(prywatny.win.document.head.dolaczone).not.toContain('vilda_epoch_sync.js');
  });

  it('każda strona, która dołącza synchronizację, może połączyć się z serwerem', () => {
    const czytaj = plik => readFileSync(new URL('../../' + plik, import.meta.url), 'utf8');
    for (const plik of ['przelicznik-jednostek.html', 'steroidy.html', 'homa-ir.html', 'cukrzyca.html', 'kalkulator-gh.html']) {
      const polaczenia = czytaj(plik).match(/connect-src([^;]*);/)[1];
      for (const adres of ['https://sync.vildasync.com', 'https://vilda-sync.maciej-4b9.workers.dev']) expect(polaczenia, plik).toContain(adres);
    }
  });
});

// Decyzja właściciela z 28.12.2026: nowe zachowanie dotyczy tylko PRO.
describe('konto bez PRO działa jak dotąd', () => {
  it('„Komputer w pracy”: zmiana czeka na zwykły termin, bez śladu, bez pytania i bez ostrzeżenia', async () => {
    const s = strona({ pro: false }); await tick(100); s.emituj('saved', {});
    expect([s.czeka(), s.slady(), s.zamknij(), s.win.VildaSession.getUnsentWindows()]).toEqual([false, [], false, []]);
    await tick(50_000); expect(s.serwer).not.toHaveBeenCalled();
    await tick(15_000); expect(s.serwer).toHaveBeenCalledTimes(1);
  });
  it('„Zaloguj jednorazowo” bez włączonej synchronizacji niczego nie wysyła', async () => {
    const s = strona({ pro: false, tryb: 'ephemeral', wlaczona: false }); await tick(100);
    for (const nazwa of ['saved', 'deleted', 'note', 'library', 'list']) s.emituj(nazwa, { action: 'save' });
    await tick(120_000); expect([s.serwer.mock.calls.length, s.czeka(), s.slady()]).toEqual([0, false, []]);
  });
  it('panel narzędzia nie dołącza synchronizacji, także na żądanie okna wylogowania', async () => {
    const lab = strona({ pro: false, plik: 'przelicznik-jednostek.html', synchronizacja: false }); await tick(10);
    lab.emituj('note', { action: 'save' }); await lab.win.VildaSession.ensureSyncLoaded(); await tick(10);
    expect(lab.win.document.head.dolaczone).not.toContain('vilda_epoch_sync.js');
  });
  it('brak modułu planu albo jego błąd nie włącza nowego zachowania', async () => {
    const s = strona(); await tick(100);
    s.win.VildaProAccess = undefined; s.emituj('saved', {}); expect(s.czeka()).toBe(false);
    s.win.VildaProAccess = { hasAccess() { throw Error('plan'); } }; expect(s.czeka()).toBe(false);
  });
  it('trzy strony narzędzi łączą się z serwerem tylko po to, żeby wysłać zmiany konta PRO z tej sesji', async () => {
    for (const plik of ['przelicznik-jednostek.html', 'steroidy.html', 'cukrzyca.html']) {
      const html = readFileSync(new URL('../../' + plik, import.meta.url), 'utf8');
      expect(html, plik).toContain('<meta name="vilda-sync-on-demand" content="pro">');
      expect(html.indexOf('vilda-sync-on-demand'), plik).toBeLessThan(html.indexOf('vilda_session_bridge.js'));
    }
    const serwery = ['https://sync.vildasync.com/v3/transfer', 'https://vilda-sync.maciej-4b9.workers.dev/v1/slots/a/entitlement'];
    const wolno = async s => Promise.all([...serwery, { url: serwery[0] }].map(adres => s.win.fetch(adres).then(() => true, blad => blad instanceof TypeError ? false : blad)));
    const opcje = { znacznik: true, synchronizacja: false };
    expect(await wolno(strona({ ...opcje, pro: false }))).toEqual([false, false, false]);
    expect(await wolno(strona({ ...opcje, tryb: 'local' }))).toEqual([false, false, false]);
    const pro = strona(opcje); expect(await wolno(pro)).toEqual([true, true, true]);
    pro.zablokuj(); expect(await wolno(pro)).toEqual([false, false, false]);
    // Pozostałe adresy i strony bez znacznika działają bez zmian.
    const free = strona({ ...opcje, pro: false }); expect(await free.win.fetch('dane.json', { a: 1 })).toBe('odpowiedź'); expect(free.siec).toHaveBeenCalledWith('dane.json', { a: 1 });
    expect(await wolno(strona({ pro: false }))).toEqual([true, true, true]);
  });
});

describe('zmiana planu w trakcie sesji', () => {
  it.each([['cloud-only', true], ['ephemeral', false]])('%s: plan potwierdzony chwilę po zapisie obejmuje także ten zapis', async (tryb, wlaczona) => {
    const s = strona({ pro: false, tryb, wlaczona }); await tick(100); s.emituj('saved', {}); await tick(500);
    s.ustawPlan(true); expect([s.czeka(), s.slady()]).toEqual([true, [PREFIX + 'app.html']]);
    await tick(4000); expect([s.serwer.mock.calls.length, s.czeka(), s.slady()]).toEqual([1, false, []]);
  });
  it('zapis z czasu PRO czeka dalej, gdy plan wygaśnie; nowe zmiany już nie', async () => {
    const s = strona(); await tick(100); s.serwer.mockRejectedValue(Error('offline')); s.emituj('saved', {}); await tick(10);
    s.ustawPlan(false); expect([s.czeka(), s.zamknij()]).toEqual([true, true]);
    s.serwer.mockResolvedValue({ action: 'uploaded' }); await s.VildaSync.syncPush(); expect([s.czeka(), s.slady()]).toEqual([false, []]);
    s.emituj('saved', {}); expect([s.czeka(), s.slady(), s.zamknij()]).toEqual([false, [], false]);
  });
});

describe('wznowienie wysyłki po odmowie i ograniczeniu serwera', () => {
  it.each([['V3', false], ['V4', true]])('„Zaloguj jednorazowo”, konto %s: odmowa po wygaśnięciu planu, a po powrocie PRO zapis wychodzi sam', async (_, epoka) => {
    const s = strona({ tryb: 'ephemeral', wlaczona: false, epoka }); await tick(100);
    s.serwer.mockImplementation(async () => { const blad = Object.assign(Error('402'), { code: 'PRO_REQUIRED', httpStatus: 402 });
      s.ustawPlan(false); s.win.VildaSyncIntegration.warnCloudPublicationRefused(); s.emituj('error', { operation: 'push', error: blad }); throw blad; });
    s.emituj('saved', {}); await tick(4000);
    expect([s.serwer.mock.calls.length, s.czeka(), s.win.VildaSyncIntegration.automaticPublicationPaused()]).toEqual([1, true, true]);
    s.serwer.mockReset(); s.serwer.mockResolvedValue({ action: 'uploaded' }); s.ustawPlan(true); await tick(4000);
    expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([1, false]);
  });
  it.each([['V3', false], ['V4', true]])('konto %s: pobranie odrzucone przez limit zapytań nie zatrzymuje czekającej wysyłki na stałe', async (_, epoka) => {
    const s = strona({ epoka }); await tick(100); s.emituj('saved', {}); await tick(500);
    s.emituj('error', { operation: 'pull', error: Object.assign(Error('429'), { code: 'RATE_LIMITED', httpStatus: 429 }) });
    await tick(5000); expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([0, true]);
    await tick(90_000); await s.VildaSync.syncPull(); await tick(3000);
    expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([1, false]);
  });
  it.each([['V3', false], ['V4', true]])('konto %s: zapis wysłany już przez sejf nie wychodzi drugi raz', async (_, epoka) => {
    const s = strona({ tryb: 'ephemeral', wlaczona: false, epoka }); await tick(100); s.emituj('saved', {}); await s.VildaSync.syncPush();
    await tick(10_000); expect([s.serwer.mock.calls.length, s.czeka()]).toEqual([1, false]);
    s.emituj('saved', {}); await tick(4000); expect(s.serwer).toHaveBeenCalledTimes(2);
  });
});

describe('start strony i stan planu', () => {
  it.each(['DOMContentLoaded', 'vilda:auth-loaded'])('sejf wczytany po mostku jest obserwowany od zdarzenia %s', async zdarzenie => {
    const s = strona({ pozniejSejf: true }); s.win.VildaVault = s.vault;
    s.win.document.dispatchEvent(new Event(zdarzenie)); s.emituj('saved', {}); expect(s.czeka()).toBe(true);
  });
  it('odnawianie planu nie przerywa ochrony', async () => {
    const s = strona({ pro: false }); await tick(100); s.stan.odnawia = true; s.emituj('saved', {}); expect([s.czeka(), s.slady().length]).toEqual([true, 1]);
  });
  it('chroniony obszar roboczy ma własne potwierdzanie', async () => {
    const s = strona(); await tick(100); s.stan.tryb = 'protected-workspace'; s.emituj('saved', {}); expect(s.czeka()).toBe(false);
  });
});

describe('ostrzeżenie przeglądarki przy zamykaniu lub odświeżaniu', () => {
  it('jest tylko wtedy, gdy zapis czeka, i nasłuchuje tylko tak długo', async () => {
    const s = strona(), dodane = vi.spyOn(s.win, 'addEventListener'), zdjete = vi.spyOn(s.win, 'removeEventListener'); await tick(100);
    const ile = szpieg => szpieg.mock.calls.filter(([typ]) => typ === 'beforeunload').length;
    expect([s.zamknij(), ile(dodane)]).toEqual([false, 0]);
    s.emituj('saved', {}); s.emituj('saved', {}); expect([s.zamknij(), ile(dodane), ile(zdjete)]).toEqual([true, 1, 0]);
    await tick(5000); expect([s.zamknij(), ile(dodane), ile(zdjete)]).toEqual([false, 1, 1]);
  });
  it('„Komputer prywatny”: bez zmian', async () => {
    const s = strona({ tryb: 'local' }); await tick(100); s.emituj('saved', {}); expect(s.zamknij()).toBe(false);
  });
  it('pyta strona główna także za panel; sam panel nie pyta', async () => {
    const glowna = strona(), panel = strona({ sesja: glowna.sesja, plik: 'terminarz.html', rodzic: glowna.win });
    glowna.win.VildaShell = {}; glowna.win.document.querySelectorAll = () => [{ contentWindow: panel.win }];
    await tick(100); panel.emituj('saved', {}); expect([glowna.zamknij(), panel.zamknij()]).toEqual([true, false]);
    await tick(5000); expect(glowna.zamknij()).toBe(false);
  });
  it('po odświeżeniu strony nadal pyta, dopóki zapis czeka', async () => {
    const po = strona({ sesja: new Map([[PREFIX + 'app.html', 'konto-A']]) }); expect(po.zamknij()).toBe(true);
    await tick(5000); expect(po.zamknij()).toBe(false);
  });
  it('nie pyta po blokadzie, po wyborze w oknie wylogowania ani przy aktualizacji aplikacji', async () => {
    const s = strona(); await tick(100); s.serwer.mockRejectedValue(Error('offline')); s.emituj('saved', {}); expect(s.zamknij()).toBe(true);
    s.win.__vildaSignOutAccepted = Date.now(); expect(s.zamknij()).toBe(false); s.win.__vildaSignOutAccepted = 0;
    s.win.VildaShell = { isAppUpdateReloadPending: () => true }; expect(s.zamknij()).toBe(false); s.win.VildaShell = null;
    expect(s.zamknij()).toBe(true); s.zablokuj(); expect(s.zamknij()).toBe(false);
  });
  it('przejście do innej strony aplikacji nie pyta, a odświeżenie, obcy adres i zamknięcie po nieudanym przejściu tak', async () => {
    const s = strona({ nawigacja: true, plik: 'index.html' }); await tick(100); s.serwer.mockRejectedValue(Error('offline')); s.emituj('saved', {});
    s.przejdz('https://aplikacja.test/terminarz.html'); expect(s.zamknij()).toBe(false);
    s.przejdz('https://inna.test/'); expect(s.zamknij()).toBe(true);
    s.przejdz('https://aplikacja.test/index.html', { navigationType: 'reload' }); expect(s.zamknij()).toBe(true);
    s.przejdz('https://aplikacja.test/index.html#x', { destination: { url: 'https://aplikacja.test/index.html#x', sameDocument: true } }); expect(s.zamknij()).toBe(true);
    s.przejdz('https://aplikacja.test/terminarz.html'); await tick(1500); expect(s.zamknij()).toBe(true);
  });
});

it('przy dwóch czekających stronach pyta także przejście w aplikacji; starsza przeglądarka rozpoznaje przejście po kliknięciu menu', async () => {
  const glowna = strona({ nawigacja: true }), panel = strona({ sesja: glowna.sesja, plik: 'terminarz.html', rodzic: glowna.win });
  glowna.win.VildaShell = {}; glowna.win.document.querySelectorAll = () => [{ contentWindow: panel.win }]; await tick(100);
  panel.emituj('saved', {}); glowna.przejdz('https://aplikacja.test/instrukcja.html'); expect(glowna.zamknij()).toBe(false);
  glowna.emituj('saved', {}); glowna.przejdz('https://aplikacja.test/instrukcja.html'); expect(glowna.zamknij()).toBe(true);
  const starsza = strona(), dodane = vi.spyOn(starsza.win, 'addEventListener'); await tick(100); starsza.serwer.mockRejectedValue(Error('offline')); starsza.emituj('saved', {}); expect(starsza.zamknij()).toBe(true);
  const klik = href => { const e = new Event('click', { cancelable: true }); Object.defineProperty(e, 'target', { value: { closest: () => ({ href, target: '', hasAttribute: () => false }) } }); e.preventDefault(); starsza.kliknij(e); };
  klik('https://inna.test/'); expect(starsza.zamknij()).toBe(true);
  klik('https://aplikacja.test/terminarz.html'); expect(starsza.zamknij()).toBe(false);
  // Menu zatrzymuje kliknięcie, więc nasłuch musi działać przed nim.
  expect(dodane.mock.calls.find(([typ]) => typ === 'click')[2]).toBe(true);
  await tick(1500); expect(starsza.zamknij()).toBe(true); starsza.win.VildaSession.noteAppNavigation(); expect(starsza.zamknij()).toBe(false);
});

it('propozycja aktualizacji czeka, aż dwie strony wyślą swoje zmiany; jedna jej nie wstrzymuje', () => {
  const ui = readFileSync(new URL('../../ios26-ui.js', import.meta.url), 'utf8'), start = ui.indexOf('function Bab_widoczny('), okna = [{}, {}], updateLifecycle = {};
  runInNewContext(ui.slice(start, ui.indexOf('if (window.top === window)', start)), { updateLifecycle, updatePrompt: null, updateWorkPending: () => false,
    window: { VildaSession: { getUnsentWindows: () => okna } },
    document: { documentElement: { classList: { contains: () => false } }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null } });
  expect([updateLifecycle.updateBannerGateReasons(), updateLifecycle.canReloadForUpdate()]).toEqual([['wysylanie-zmian'], false]);
  okna.pop(); expect(updateLifecycle.canReloadForUpdate()).toBe(true);
  expect(readFileSync(new URL('../../inline_ustawienia_07.js', import.meta.url), 'utf8')).toContain("'wysylanie-zmian': 'Zaktualizujesz");
});

it('Terminarz zgłasza mostkowi każdą zmianę listy oczekujących i jej terminu, także gdy zapis się nie udał', async () => {
  const zrodlo = readFileSync(new URL('../../vilda_terminarz.js', import.meta.url), 'utf8'), start = zrodlo.indexOf('function waitlistStored(');
  const wywolania = [...zrodlo.matchAll(/(.{0,15})\b[\w$]+\.(setWaitlistSchedule|addWaitlistList|removeWaitlistList|completeWaitlistBooking)\(/g)];
  expect(wywolania.map(([, , nazwa]) => nazwa).sort()).toEqual(['addWaitlistList', 'completeWaitlistBooking', 'removeWaitlistList', 'setWaitlistSchedule', 'setWaitlistSchedule', 'setWaitlistSchedule']);
  for (const [cale, przed] of wywolania) expect(przed, cale).toMatch(/waitlistStored\($/);
  const noteWaitlistChange = vi.fn(), w = { VildaSession: { noteWaitlistChange } };
  const zapisz = runInNewContext('(' + zrodlo.slice(start, zrodlo.indexOf('\n}\n', start) + 2) + ')', { w });
  expect([await zapisz(Promise.resolve('lista')), noteWaitlistChange.mock.calls.length]).toEqual(['lista', 1]);
  await expect(zapisz(Promise.reject(Error('zapis')))).rejects.toThrow('zapis'); expect(noteWaitlistChange).toHaveBeenCalledTimes(2);
  w.VildaSession = null; expect(await zapisz(Promise.resolve('strona bez mostka'))).toBe('strona bez mostka');
});

// Strażnik wylogowania: strona główna i panele z własnym stanem zapisu.
function wylogowanie({ stan = 'saved', okna = 1, tryb = 'cloud-only', konflikt = null } = {}) {
  const doc = atrapaDokumentu(); doc.head = doc.documentElement.insertBefore(doc.createElement('head'), doc.body);
  doc.querySelector = () => null; doc.querySelectorAll = () => [];
  const zdjete = new Set(), dodaj = doc.addEventListener;
  doc.addEventListener = (typ, fn) => dodaj(typ, e => { if (!zdjete.has(fn)) fn(e); }); doc.removeEventListener = (typ, fn) => { zdjete.add(fn); };
  const zakres = {}, kolejnosc = [];
  const panele = Array.from({ length: okna }, (_, nr) => {
    const panel = { czeka: false, wynik: async () => ({ action: 'uploaded' }) };
    panel.win = { VildaSync: { syncPush: vi.fn(() => { kolejnosc.push(nr); return panel.wynik(); }) },
      VildaSession: { hasUnsentChanges: () => panel.czeka, beginSending: () => () => { panel.czeka = false; } } };
    return panel;
  });
  const win = Object.assign(panele[0].win, {
    document: doc, setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, alert() {},
    VildaVault: { isUnlocked: () => true, onLock() {}, isCloudOnlyMode: () => tryb === 'cloud-only', isEphemeralMode: () => false },
    VildaSaveStatusIndicator: { getCurrentDecision: () => ({ ready: !konflikt, state: stan, scope: zakres, planConflict: konflikt }), isCurrentDecision: () => true,
      isCurrentDecisionOwner: () => true, isCurrentDecisionAfterSave: () => true, getLastPatientName: () => 'Fikcyjna Lena' },
    VildaDataImportExport: { isSaveUserDataPending: () => false }, VildaPersistence: { readMainSession: () => null },
    sessionStorage: magazyn(new Map()), VildaChrome: { editors: 'dialog' },
  });
  win.parent = win;
  win.VildaSession.getUnsentWindows = () => panele.filter(p => p.czeka).map(p => p.win);
  loadBrowserScript('vilda_unsaved_guard.js', win);
  const wyloguj = vi.fn(), zostan = vi.fn();
  return { win, panele, kolejnosc, wyloguj, zostan, kliknij: () => win.VildaUnsavedGuard.signOut({ vault: win.VildaVault, onProceed: wyloguj, onCancel: zostan }),
    okno: () => doc.body.querySelector('[role="dialog"]')?.getAttribute('aria-label') || null,
    przyciski: () => doc.body.querySelectorAll('button').filter(b => !b.hidden).map(b => b.textContent),
    nacisnij: tekst => doc.body.querySelectorAll('button').find(b => b.textContent === tekst && !b.hidden).click() };
}
const CZEKA = 'Dane czekają na wysłanie do chmury';

describe('„Wyloguj się” przy zapisie bez potwierdzenia', () => {
  it('zapis zakończony wcześniej: okno samo wysyła dane i dopiero potem wylogowuje', async () => {
    const h = wylogowanie(); let koniec; h.panele[0].czeka = true; h.panele[0].wynik = () => new Promise(resolve => { koniec = resolve; });
    h.kliknij(); await tick(0);
    expect([h.okno(), h.wyloguj.mock.calls.length]).toEqual([CZEKA, 0]);
    koniec({ action: 'uploaded' }); await tick(10);
    expect([h.okno(), h.wyloguj.mock.calls.length]).toEqual([null, 1]);
  });

  it('zapis z innego panelu wysyła ten panel, po kolei; panel bez zmian nie wysyła', async () => {
    const h = wylogowanie({ okna: 4 }); h.panele[1].czeka = h.panele[3].czeka = true;
    h.kliknij(); await tick(20);
    expect([h.kolejnosc, h.wyloguj.mock.calls.length]).toEqual([[1, 3], 1]);
  });

  it('panel bez modułów synchronizacji pobiera je przed wysłaniem', async () => {
    const h = wylogowanie({ okna: 2 }), panel = h.panele[1], sync = panel.win.VildaSync; panel.czeka = true; panel.win.VildaSync = null;
    panel.win.VildaSession.ensureSyncLoaded = vi.fn(async () => { panel.win.VildaSync = sync; });
    h.kliknij(); await tick(20);
    expect([panel.win.VildaSession.ensureSyncLoaded.mock.calls.length, h.kolejnosc, h.wyloguj.mock.calls.length]).toEqual([1, [1], 1]);
  });

  it.each([['brak internetu', async () => { throw Error('offline'); }], ['brak odpowiedzi', () => new Promise(() => {})]])('%s: okno pozwala ponowić, wrócić i wylogować się mimo to', async (_, awaria) => {
    const h = wylogowanie(); h.panele[0].czeka = true; h.panele[0].wynik = awaria;
    h.kliknij(); await tick(15_100);
    expect([h.okno(), h.wyloguj.mock.calls.length]).toEqual([CZEKA, 0]);
    h.nacisnij('Wróć'); expect(h.zostan).toHaveBeenCalledTimes(1);
    h.kliknij(); await tick(15_100); h.nacisnij('Wyloguj się mimo to');
    expect([h.okno(), h.wyloguj.mock.calls.length]).toEqual([null, 1]);
    const g = wylogowanie(); g.panele[0].czeka = true; g.panele[0].wynik = awaria; g.kliknij(); await tick(15_100);
    g.panele[0].wynik = async () => ({ action: 'uploaded' }); g.nacisnij('Wyślij ponownie i wyloguj się'); await tick(20);
    expect(g.wyloguj).toHaveBeenCalledTimes(1);
  });

  it('odrzucenie zmian w formularzu nie gubi wcześniejszego zapisu; bez niego wylogowuje od razu', async () => {
    const h = wylogowanie({ stan: 'dirty', okna: 2 }); h.panele[1].czeka = true;
    h.kliknij(); await tick(0); expect(h.kolejnosc).toEqual([]);
    h.nacisnij('Odrzuć zmiany i wyloguj się'); await tick(20);
    expect([h.kolejnosc, h.wyloguj.mock.calls.length]).toEqual([[1], 1]);
    const bez = wylogowanie({ stan: 'dirty' }); bez.kliknij(); await tick(0); bez.nacisnij('Odrzuć zmiany i wyloguj się');
    expect([bez.kolejnosc, bez.wyloguj.mock.calls.length]).toEqual([[], 1]);
  });

  it('plan zmieniony w trakcie sesji: po odrzuceniu danych z formularza okno wysyłania ma swoją treść i ponowienie', async () => {
    const h = wylogowanie({ stan: 'dirty', konflikt: 'draft' }); h.panele[0].czeka = true; h.panele[0].wynik = async () => { throw Error('402'); };
    h.kliknij(); await tick(0); expect(h.kolejnosc).toEqual([]);
    h.nacisnij('Odrzuć dane i wyloguj się'); await tick(20);
    expect([h.okno(), h.kolejnosc, h.wyloguj.mock.calls.length]).toEqual([CZEKA, [0], 0]);
    expect(h.przyciski()).toEqual(['Wyślij ponownie i wyloguj się', 'Wyloguj się mimo to', 'Wróć']);
    h.panele[0].wynik = async () => ({ action: 'uploaded' }); h.nacisnij('Wyślij ponownie i wyloguj się'); await tick(20);
    expect([h.okno(), h.wyloguj.mock.calls.length]).toEqual([null, 1]);
  });

  it('wszystko potwierdzone: wylogowuje od razu, bez okna i bez wysyłania', () => {
    const h = wylogowanie({ okna: 3 }); h.kliknij();
    expect([h.okno(), h.kolejnosc, h.wyloguj.mock.calls.length]).toEqual([null, [], 1]);
  });
});

it('odtwarza vilda_sync_integration.js z poprzedniego wydania i z powrotem', () => {
  const read = plik => readFileSync(new URL('../../' + plik, import.meta.url), 'utf8'), plik = 'vilda_sync_integration.js';
  const warstwa = JSON.parse(read('tests/fixtures/session-publication-source-delta.json'))[plik];
  const poprzednie = priorSyncImportSource(plik, read(plik), warstwa.baseSHA256);
  const nowe = priorSyncImportSource(plik, read(plik), warstwa.integratedSHA256);
  expect(transformSource(poprzednie, false, warstwa)).toBe(nowe); expect(transformSource(nowe, true, warstwa)).toBe(poprzednie);
});
