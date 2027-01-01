import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { preparatyZalecen } from '../support/zalecenia-otylosci.mjs';

// P-OTYLOSC-PORZADEK (decyzja właściciela 2026-12-22: „zrób to automatycznie, bez raportu”) — monitor DocPro i dziennik:
//   • zmiana, której zapis się nie udał, zostaje na liście punktów i zapisuje się przy następnej okazji; dotąd znikała
//     bez słowa, choć komunikat mówił „Zmiana zostaje tylko w formularzu tej wizyty”,
//   • monitor zna najnowszy zapis wizyty, tak jak Karta, więc zapis po „Edytuj w DocPro →” kończy wstrzymanie oceny,
//   • odmowa zapisu mówi prawdę: co zostaje na liście, a co wraca do poprzedniej treści,
//   • lista na ekranie starsza niż dziennik (zapis wizyty przed odczytem dziennika): ✕ przy powtórce niczego nie usuwa,
//     a zmiana wpisana, zanim dziennik się wczytał, czeka i się zapisuje.
// Wykonywany jest cały produkcyjny monitor i produkcyjny moduł dziennika; atrapą jest tylko DOM i sejf w pamięci.
// Dane wyłącznie FIKCYJNE.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MONITOR = fs.readFileSync(path.join(ROOT, 'obesity_therapy_monitor.js'), 'utf8');
const PID = 'fikcyjna-pacjentka-monitora';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const P = (id, type, dateISO, mies, weight, height, inne = {}) => ({ id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height,
  bmi: +(weight / (height / 100) ** 2).toFixed(1), drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.', ...inne });
const PUNKTY = [P('p-start', 'start', '2026-04-14', 0, 80, 160), P('p-sie', 'continue', '2026-08-04', 4, 77, 161.5)];
const BRAK_MIEJSCA = 'Brak miejsca na dysku.';
const nieudany = (powod) => `Nie zapisano w dzienniku leczenia: ${powod} Zmiana jest na razie tylko na tej liście — nie wpisuj jej drugi raz. Aplikacja ponawia zapis sama. `
  + 'Nie zamykaj strony i nie otwieraj innego pacjenta ani innej wizyty, dopóki nie zobaczysz tu, że zmiana jest zapisana.';
const ZOSTAJE = nieudany(BRAK_MIEJSCA), ZOSTAJE_BEZ_ODCZYTU = nieudany('nie udało się go wczytać.');
const ZAPISANO = 'Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.';
const POZNIEJ = 'Wcześniejsza zmiana jest już zapisana w dzienniku leczenia — widać ją w Karcie pacjenta i na innych urządzeniach.';
const POPRZEDNI = 'Zmiana w leczeniu otyłości u poprzedniego pacjenta nie zapisała się w dzienniku leczenia. Otwórz tego pacjenta i sprawdź jego „Wpisy leczenia”.';
const kopia = (x) => JSON.parse(JSON.stringify(x));
const chwila = (ms = 0) => new Promise((ok) => { setTimeout(ok, ms); });

class Element extends EventTarget {
  constructor(tag = 'div') {
    super();
    Object.assign(this, { tagName: tag.toUpperCase(), value: '', className: '', hidden: false, style: {}, dataset: {}, options: [], selectedIndex: -1, dzieci: [], tekst: '', atrybuty: {} });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }

  get textContent() { return this.tekst + this.dzieci.map((d) => d.textContent).join(''); }

  set textContent(v) { this.tekst = String(v); this.dzieci = []; }

  get innerHTML() { return this.tekst; }

  set innerHTML(v) { this.textContent = v; }

  wszystkie() { return [this, ...this.dzieci.flatMap((d) => d.wszystkie())]; }

  appendChild(d) { this.dzieci.push(d); return d; }

  insertBefore(d) { return this.appendChild(d); }

  removeChild(d) { this.dzieci = this.dzieci.filter((x) => x !== d); return d; }

  setAttribute(n, v) { this.atrybuty[n] = String(v); }

  getAttribute(n) { return this.atrybuty[n] ?? null; }

  removeAttribute(n) { delete this.atrybuty[n]; }

  querySelector() { return null; }

  querySelectorAll() { return []; }

  closest() { return null; }

  scrollIntoView() {}

  focus() {}
}

/** Sejf w pamięci: notatki od najnowszej (jak w prawdziwym) i zapisy wizyt od najnowszego. */
function sejf(wizyty, notatki) {
  const s = { notatki: kopia(notatki), wizyty: kopia(wizyty), psuj: null, odczyt: null, odblokowany: true };
  const V = {
    isUnlocked: () => s.odblokowany,
    listPatientNotesForPatient: async (id) => { const n = s.notatki.filter((x) => x.patientId === id).map(kopia); if (s.odczyt) await s.odczyt; return n; },
    getPatient: async (id) => (id === PID ? { patientId: id, snapshots: s.wizyty.map((p) => ({ payload: { obesityTherapyPoints: kopia(p) } })) } : null),
    savePatientNoteOnce: async (n) => {
      const zapisz = () => {
        if (s.notatki.some((x) => x.id === n.id)) return { saved: false, reused: true };
        s.notatki.unshift({ ...kopia(n), createdAtISO: new Date(Date.UTC(2026, 10, 18, 12, 0, s.notatki.length)).toISOString() });
        return { saved: true };
      };
      return s.psuj ? s.psuj(n, zapisz) : zapisz();
    },
  };
  return { s, V };
}

function strona(wizyty = [PUNKTY], formularz = wizyty[0], notatki = [], zMagazynu = null) {
  const { s, V } = sejf(wizyty, notatki);
  const elementy = new Map();
  const document = new EventTarget();
  Object.assign(document, {
    readyState: 'complete', documentElement: new Element('html'), body: new Element('body'), hidden: false,
    getElementById: (id) => { if (id === 'vildaLoadChoiceModal') return null; if (!elementy.has(id)) elementy.set(id, new Element()); return elementy.get(id); },
    createElement: (t) => new Element(t), createTextNode: (t) => Object.assign(new Element('#text'), { tekst: String(t) }),
    querySelector: () => null, querySelectorAll: () => [],
  });
  const pamiec = new Map([['vildaCurrentPatientId', PID]]);
  if (zMagazynu) pamiec.set('OBESITY_THERAPY_POINTS', JSON.stringify(zMagazynu));
  const window = new EventTarget();
  const storage = { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) };
  Object.assign(window, { document, sessionStorage: storage, localStorage: storage, CustomEvent, Event, confirm: () => true, alert: () => {}, VildaVault: V, setTimeout: () => 0, clearTimeout: () => {},
    MutationObserver: class { observe() {} disconnect() {} }, _vildaCurrentPatientId: null,
    VildaPersistence: { readModuleJSON: (k, brak) => JSON.parse(pamiec.get(k) ?? 'null') ?? brak, writeModuleJSON: (k, v) => { pamiec.set(k, JSON.stringify(v)); return true; } } });
  window.window = window; window.self = window; window.top = window; window.parent = window;
  loadBrowserScript('vilda_cykle_leczenia.js', window);
  // Bez samoczynnych odczytów po czasie: test sam wysyła „vilda:patient-loaded” i czeka na jego skutek.
  const zegary = [];
  const setTimeout = (f, ms) => { zegary.push([ms, f]); return zegary.length; };
  new Function('window', 'globalThis', 'document', 'CustomEvent', 'Event', 'setTimeout', 'clearTimeout', 'getComputedStyle', MONITOR)(
    window, window, document, CustomEvent, Event, setTimeout, () => {}, (e) => ({ display: e.hidden ? 'none' : 'block' }));
  /** Mija czas wskazanych zegarów; pozostałe dalej odliczają. */
  const uruchom = async (jakie = () => true) => {
    const teraz = zegary.filter(([ms]) => jakie(ms));
    zegary.splice(0, zegary.length, ...zegary.filter((x) => !teraz.includes(x)));
    teraz.forEach(([, f]) => f());
    await chwila(5);
  };
  if (!zMagazynu) zegary.length = 0;
  const pole = (id) => document.getElementById(id);
  const h = {
    s, V, window, document, uruchom, zegary, D: window.VildaDziennikOtylosci,
    /** Wczytanie pacjenta, jak w aplikacji w jednym kroku: lista z zapisu wizyty, numer pacjenta, „vilda:patient-loaded” (samo zdarzenie także po „Zapisz dane”). */
    otworz(lista, pid = PID) {
      if (lista) window.obesityTherapyMonitorSetPoints(kopia(lista));
      window._vildaCurrentPatientId = pid; pamiec.set('vildaCurrentPatientId', pid);
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: pid } }));
    },
    async wczytaj(lista, pid = PID) { h.otworz(lista, pid); await uruchom(); },
    /** „Wyczyść wszystkie pola”: sesja karty bez pacjenta, potem pusta lista. */
    wyczysc() {
      window._vildaCurrentPatientId = null; pamiec.delete('vildaCurrentPatientId');
      window.dispatchEvent(new Event('vilda:user-state-cleared'));
      window.obesityTherapyMonitorSetPoints([]);
    },
    /** Inna ramka powłoki zapisała listę punktów w magazynie karty (np. Start po powrocie z DocPro). */
    podmien(lista, pid = PID) {
      if (pid) pamiec.set('vildaCurrentPatientId', pid); else pamiec.delete('vildaCurrentPatientId');
      pamiec.set('OBESITY_THERAPY_POINTS', JSON.stringify(lista));
      window.dispatchEvent(Object.assign(new Event('storage'), { key: 'OBESITY_THERAPY_POINTS' }));
    },
    magazyn: () => JSON.parse(pamiec.get('OBESITY_THERAPY_POINTS')),
    leki: () => window.obesityTherapyPoints.map((p) => p.drug || ''),
    /** „Zapisz dane”: lista z formularza idzie do najnowszego zapisu wizyty. */
    async zapiszDane() { s.wizyty.unshift(kopia(window.obesityTherapyPoints)); await h.wczytaj(null); },
    /** Bez dawki: atrapa listy leków nie ma opcji, a dawki bez leku monitor nie przyjmuje (M12, monitor-otylosci-lek.test.mjs). */
    async dodaj(typ, data, mies, masa, wzrost) {
      Object.entries({ obesityAge: 13, obesityAgeMonths: mies, obesityWeight: masa, obesityHeight: wzrost, obesityDate: data, obesityDose: '' })
        .forEach(([id, v]) => { pole(id).value = String(v); });
      window.obesityAddTherapyPoint(typ);
      await chwila(5);
    },
    async popraw(id, zmiana) {
      window.obesityEditTherapyPoint(id);
      Object.entries(zmiana).forEach(([k, v]) => { pole(k).value = String(v); });
      window.obesitySaveTherapyPointEdit(window.obesityTherapyPoints.find((p) => p.id === id).type);
      await chwila(5);
    },
    /** ✕ przy punkcie w tabeli monitora. */
    async usun(id) {
      const krzyzyk = pole('obesityTherapyTableWrap').wszystkie().filter((e) => e.className === 'obm-del' && e.getAttribute('data-id') === id);
      expect(krzyzyk).toHaveLength(1);
      krzyzyk[0].dispatchEvent(new Event('click'));
      await chwila(5);
    },
    lista: () => window.obesityTherapyPoints.map((p) => `${p.type} ${p.dateISO || 'bez daty'} ${p.weight}`),
    id: (data) => window.obesityTherapyPoints.find((p) => p.dateISO === data).id,
    async dziennik() { return (await h.D.wczytaj(PID, [], { vault: V })).punkty.map((p) => `${p.type} ${p.dateISO || 'bez daty'} ${p.weight}`); },
    komunikat: () => (pole('obesityTherapyActionMsg').hidden ? '' : pole('obesityTherapyActionMsg').textContent),
    psuj(jak = async () => { throw new Error(BRAK_MIEJSCA); }) { s.psuj = jak; },
    napraw() { s.psuj = null; },
  };
  h.gotowe = formularz ? h.wczytaj(formularz) : Promise.resolve();
  return h;
}

describe('zapis w dzienniku się nie udał — zmiana zostaje na liście i zapisuje się później', () => {
  it('nowy punkt: zostaje na liście, a następna udana zmiana zapisuje oba', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toBe(ZOSTAJE);
    const trzy = ['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2'];
    expect(h.lista()).toEqual(trzy);
    expect(await h.dziennik()).toEqual([]);
    h.napraw();
    await h.dodaj('continue', '2026-11-17', 7, 74.6, 163.2);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(h.lista(), 'dotąd punkt 13.10 znikał tu bez słowa').toEqual([...trzy, 'continue 2026-11-17 74.6']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('„Zapisz dane” zapisuje punkt w wizycie i ponawia zapis w dzienniku', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.napraw();
    await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight)).toEqual([80, 77, 75.2]);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(await h.dziennik()).toEqual(h.lista());
    expect(h.lista()).toHaveLength(3);
    await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight), 'dotąd drugi zapis wizyty był już bez tego punktu').toEqual([80, 77, 75.2]);
  });

  it('bez żadnej następnej zmiany: monitor ponawia sam co 20 s, aż zapis się uda', async () => {
    const h = strona(); await h.gotowe;
    const poPrzerwie = async () => { await h.uruchom((ms) => ms === 20000); await chwila(20); };
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    await poPrzerwie();
    expect(h.komunikat(), 'awaria trwa').toBe(ZOSTAJE);
    expect(await h.dziennik()).toEqual([]);
    h.napraw();
    await poPrzerwie();
    expect(h.komunikat()).toBe(POZNIEJ);
    const trzy = ['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2'];
    expect(h.lista()).toEqual(trzy);
    expect(await h.dziennik()).toEqual(trzy);
    const notatek = h.s.notatki.length;
    await poPrzerwie();
    expect(h.zegary.some(([ms]) => ms === 20000), 'po udanym zapisie nic już nie czeka').toBe(false);
    expect(h.s.notatki).toHaveLength(notatek);
  });

  it('kilka nieudanych zmian: czeka jedno ponowienie, nie kilka naraz', async () => {
    const h = strona(); await h.gotowe;
    const ponowienia = () => h.zegary.filter(([ms, f]) => ms === 20000 && /Dzczeka/.test(String(f))).length;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    await h.popraw(h.id('2026-08-04'), { obesityWeight: '76,8' });
    await h.dodaj('continue', '2026-11-17', 7, 74.6, 163.2);
    expect(ponowienia()).toBe(1);
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(ponowienia()).toBe(1);
  });

  it.each([
    ['pytania, na które lekarz właśnie odpowiada', ['continue', '2026-10-13', 6, 75.2, 162.9], 'Zapisz jako Włączenie nowego cyklu'],
    ['odmowy przy następnym pomiarze (jeszcze niezapisanym)', ['continue', '2026-10-13', 6, '', 162.9], 'Uzupełnij co najmniej wiek'],
  ])('samo ponowienie nie zasłania %s', async (_, pomiar, tekst) => {
    const h = strona([[...PUNKTY, P('p-wrz', 'end', '2026-09-01', 5, 76, 162)]]); await h.gotowe;
    h.psuj();
    await h.popraw('p-sie', { obesityWeight: '76,8' });
    expect(h.komunikat()).toBe(ZOSTAJE);
    await h.dodaj(...pomiar);
    const pytanie = h.komunikat();
    expect(pytanie).toContain(tekst);
    for (const naprawione of [false, true]) {
      if (naprawione) h.napraw();
      await h.uruchom((ms) => ms === 20000); await chwila(20);
      expect(h.komunikat(), naprawione ? 'zapis się udał' : 'zapis znów się nie udał').toBe(pytanie);
    }
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.8', 'end 2026-09-01 76']);
  });

  it('20 s mija w trakcie zapisu: ponowienie czeka, a wynik działania lekarza widać mimo wskazówki monitora', async () => {
    const SAXENDA = 'Saxenda (liraglutyd 3 mg, 1 × dziennie)';
    const h = strona([[...PUNKTY, P('p-lis', 'continue', '2026-11-10', 7, 74, 163, { drug: SAXENDA })]]); await h.gotowe;
    h.psuj();
    await h.popraw('p-sie', { obesityWeight: '76,8' });
    await h.uruchom((ms) => ms === 20000); await chwila(20); // samo ponowienie, też nieudane
    const przycisk = h.document.getElementById('obesityTherapyFixBanner').wszystkie()
      .find((e) => e.tagName === 'BUTTON' && e.textContent.startsWith('Dopisz Zakończenie'));
    przycisk.dispatchEvent(new Event('click'));
    let padnij;
    h.psuj(() => new Promise((_ok, blad) => { padnij = () => blad(new Error(BRAK_MIEJSCA)); }));
    await h.dodaj('end', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toContain('Teraz zmień wizytę');
    h.zegary.splice(h.zegary.findIndex(([ms, f]) => ms === 20000 && /Dzczeka/.test(String(f))), 1)[0][1](); // samo ponowienie; na zapis jest jeszcze czas
    padnij(); await chwila(20);
    expect(h.komunikat()).toBe(ZOSTAJE);
    h.napraw();
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('udany zapis: wynik zastępuje wskazówkę, którą monitor pokazał razem z działaniem', async () => {
    const h = strona([[...PUNKTY, P('p-lis', 'continue', '2026-11-10', 7, 74, 163, { drug: 'Saxenda (liraglutyd 3 mg, 1 × dziennie)' })]]); await h.gotowe;
    h.document.getElementById('obesityTherapyFixBanner').wszystkie()
      .find((e) => e.tagName === 'BUTTON' && e.textContent.startsWith('Dopisz Zakończenie')).dispatchEvent(new Event('click'));
    let pusc; h.psuj((n, zapisz) => new Promise((ok) => { pusc = () => ok(zapisz()); }));
    await h.dodaj('end', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toContain('Teraz zmień wizytę');
    h.napraw(); pusc(); await chwila(20);
    expect(h.komunikat()).toBe(`${ZAPISANO} Listy pacjentów zobaczą zmianę po „Zapisz dane”.`);
  });

  it('zapis, który się nie kończy: po 20 s monitor to mówi, a następne zmiany się zapisują', async () => {
    const h = strona(); await h.gotowe;
    h.psuj(() => new Promise(() => {}));
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat(), 'jeszcze czeka').toBe('');
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(nieudany('Zapis trwa zbyt długo.'));
    h.napraw();
    await h.dodaj('continue', '2026-11-17', 7, 74.6, 163.2);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2', 'continue 2026-11-17 74.6']);
    expect(h.lista()).toEqual(await h.dziennik());
  });

  it('zapis skończył się po czasie, a lekarz był już u innego pacjenta i wrócił: lista pokazuje zapisany punkt', async () => {
    const h = strona(); await h.gotowe;
    let pusc; h.psuj((_n, zapisz) => new Promise((ok) => { pusc = () => ok(zapisz()); }));
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.otworz([], 'fikcyjny-pacjent-drugi');
    await h.uruchom((ms) => ms === 20000);
    expect(h.komunikat()).toBe(POPRZEDNI);
    h.napraw();
    await h.wczytaj(PUNKTY); await chwila(20);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77']);
    pusc(); await chwila(20);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('ponowienie udało się, zanim zapisała się następna zmiana: „Zapisano” widać dopiero po niej', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.popraw('p-sie', { obesityWeight: '76,8' });
    let pusc, puscNowy;
    const stare = new Promise((ok) => { pusc = ok; }), nowy = new Promise((ok) => { puscNowy = ok; });
    h.psuj(async (n, zapisz) => { await stare; if (h.D.odkoduj(n).dane.weight === 75.2) await nowy; return zapisz(); });
    await h.uruchom((ms) => ms === 20000);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    pusc(); await chwila(20);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.8']);
    expect(h.komunikat()).toBe(POZNIEJ);
    puscNowy(); await chwila(20);
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('zablokowany sejf i pacjent, którego listy jeszcze nie wczytano: samo ponowienie czeka', async () => {
    const h = strona(); await h.gotowe;
    const poPrzerwie = async () => { await h.uruchom((ms) => ms === 20000); await chwila(20); };
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.napraw();
    const lista = h.lista();
    h.s.odblokowany = false;
    await poPrzerwie();
    h.s.odblokowany = true;
    h.window._vildaCurrentPatientId = 'fikcyjny-pacjent-drugi'; h.window.sessionStorage.setItem('vildaCurrentPatientId', 'fikcyjny-pacjent-drugi');
    await poPrzerwie();
    expect([h.lista(), h.s.notatki.length], 'nic się nie zmienia').toEqual([lista, 0]);
    h.window._vildaCurrentPatientId = PID; h.window.sessionStorage.setItem('vildaCurrentPatientId', PID);
    await poPrzerwie();
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(await h.dziennik()).toEqual(lista);
  });

  it('powrót do DocPro i ponowne otwarcie tej samej pacjentki: nadal widać, że zmiana się nie zapisała', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    const trzy = ['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2'];
    h.podmien(kopia(h.window.obesityTherapyPoints));
    expect(h.komunikat(), 'nowa lista czyści komunikaty').toBe('');
    await h.uruchom((ms) => ms === 450); await chwila(20);
    expect([h.komunikat(), h.lista()]).toEqual([ZOSTAJE, trzy]);
    await h.wczytaj(PUNKTY); await chwila(20); // zapis wizyty jeszcze bez tego punktu
    expect([h.komunikat(), h.lista()]).toEqual([ZOSTAJE, trzy]);
    h.napraw();
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(await h.dziennik()).toEqual(trzy);
  });

  it('odmowa przy jednej zmianie nie zatrzymuje ponawiania innej, a jej komunikat zostaje', async () => {
    const h = strona(); await h.gotowe;
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.psuj();
    await h.popraw(h.id('2026-08-04'), { obesityWeight: '76,4' });
    await h.popraw(h.id('2026-10-13'), { obesityDate: '' });
    expect(h.komunikat()).toContain('wpis musi mieć datę wizyty');
    await h.uruchom((ms) => ms === 20000); await chwila(20); // ponowienie, też nieudane
    h.napraw();
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toContain('wpis musi mieć datę wizyty');
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.4', 'continue 2026-10-13 75.2']);
    expect(h.lista()).toEqual(await h.dziennik());
  });

  it('poprawka i usunięcie: lista pokazuje zmianę, dopóki zapis się nie uda', async () => {
    const h = strona(); await h.gotowe;
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.psuj();
    await h.popraw(h.id('2026-08-04'), { obesityWeight: '76,4' });
    expect(h.lista()[1]).toBe('continue 2026-08-04 76.4');
    await h.usun(h.id('2026-10-13'));
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.4']);
    expect(await h.dziennik(), 'w dzienniku jeszcze po staremu').toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    h.napraw();
    await h.wczytaj(null);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.4']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('zapis udał się tylko w części: ponawia się samo to, czego brakuje', async () => {
    const h = strona(); await h.gotowe;
    const proby = [];
    h.psuj(async (n, zapisz) => { proby.push(n.title); if (/13\.10\.2026/.test(n.title)) throw new Error(BRAK_MIEJSCA); return zapisz(); });
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect([h.komunikat(), h.s.notatki.length]).toEqual([ZOSTAJE, 2]);
    proby.length = 0;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(proby).toEqual(['Leczenie otyłości — Kontynuacja 13.10.2026']);
    h.napraw();
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
  });

  it('zapis się udał, ale przyszedł błąd: punkt jest raz, a następna zmiana niczego nie powtarza', async () => {
    const h = strona(); await h.gotowe;
    h.psuj(async (n, zapisz) => { zapisz(); throw new Error(BRAK_MIEJSCA); });
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.napraw();
    await h.dodaj('continue', '2026-11-17', 7, 74.6, 163.2);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2', 'continue 2026-11-17 74.6']);
    expect(await h.dziennik()).toEqual(h.lista());
    expect(new Set(h.s.notatki.map((n) => n.id)).size).toBe(h.s.notatki.length);
  });

  it('blokada aplikacji w trakcie: po odblokowaniu tego samego pacjenta zmiana wraca i się zapisuje', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.s.odblokowany = false; await h.wczytaj(null);
    h.napraw(); h.s.odblokowany = true; await h.wczytaj(PUNKTY);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('inny pacjent: niezapisana zmiana nie przechodzi na niego ani nie wraca później', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.napraw();
    await h.wczytaj([], 'fikcyjny-pacjent-drugi');
    expect(h.komunikat(), 'lekarz wie, że zmiana się nie zapisała').toBe(POPRZEDNI);
    await h.dodaj('start', '2026-11-03', 6, 91, 171);
    expect(h.lista()).toEqual(['start 2026-11-03 91']);
    expect(h.s.notatki.map((n) => n.patientId)).toEqual(['fikcyjny-pacjent-drugi']);
    await h.wczytaj(PUNKTY);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77']);
  });

  it('ostateczna odmowa jedynej zmiany: monitor nie obiecuje ponowienia', async () => {
    const h = strona(); await h.gotowe;
    h.psuj(async (n, zapisz) => (/13\.10\.2026/.test(n.title) ? { saved: false, reason: 'deleted' } : zapisz()));
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toBe('Nie zapisano w dzienniku leczenia: Tej wersji wpisu nie można zapisać — jej notatkę usunięto z sejfu. Sprawdź listę i w razie potrzeby wprowadź zmianę jeszcze raz.');
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77']);
  });

  it('ostateczna odmowa starszej wersji (jej notatkę usunięto) nie zatrzymuje następnych zapisów', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    const odmowa = 'Tej wersji wpisu nie można zapisać — jej notatkę usunięto z sejfu.';
    h.psuj(async (n, zapisz) => (/13\.10\.2026/.test(n.title) ? { saved: false, reason: 'deleted' } : zapisz()));
    await h.dodaj('continue', '2026-11-17', 7, 74.6, 163.2);
    expect(h.komunikat()).toContain(odmowa);
    expect(h.lista()).toContain('continue 2026-11-17 74.6');
    await h.wczytaj(null);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-11-17 74.6']);
  });
});

describe('odmowa zapisu — komunikat mówi, co zostaje', () => {
  const BEZ_DATY = 'Nie zapisano w dzienniku leczenia (wpis musi mieć datę wizyty) — ';

  const BEZ_DATY_PUNKT = P('p-lip', 'continue', '', 3, 77.6, 161);

  it('dawny punkt bez daty, pacjent bez dziennika: poprawka zostaje na liście, także po następnym zapisie', async () => {
    const h = strona([[PUNKTY[0], BEZ_DATY_PUNKT, PUNKTY[1]]]); await h.gotowe;
    await h.popraw('p-lip', { obesityWeight: '78,2' });
    expect(h.komunikat()).toBe(BEZ_DATY + 'zmiana zostaje tylko w formularzu tej wizyty.');
    expect(h.lista()).toContain('continue bez daty 78.2');
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.lista(), 'dotąd wracała tu masa sprzed poprawki').toContain('continue bez daty 78.2');
    expect(await h.dziennik()).toEqual(h.lista());
    expect(h.lista()).toHaveLength(4);
  });

  it('dawny punkt bez daty, pacjent z dziennikiem: poprawka zostaje na liście', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    h.s.wizyty.unshift([...kopia(h.window.obesityTherapyPoints), BEZ_DATY_PUNKT]);
    await h.wczytaj(h.s.wizyty[0]);
    await h.popraw('p-lip', { obesityWeight: '78,2' });
    expect(h.komunikat()).toBe(BEZ_DATY + 'zmiana zostaje tylko w formularzu tej wizyty.');
    expect(h.lista(), 'dotąd poprawka znikała od razu, mimo komunikatu').toContain('continue bez daty 78.2');
    await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight).sort()).toEqual([77.1, 78.2, 80]);
    expect(h.lista()).toContain('continue bez daty 78.2');
  });

  it('usunięcie daty we wpisie dziennika: wpis wraca do swojej treści i komunikat to mówi', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const przed = h.lista();
    await h.popraw(h.id('2026-08-04'), { obesityDate: '', obesityWeight: '70' });
    expect(h.komunikat()).toBe(BEZ_DATY + 'punkt zostaje bez zmian.');
    expect(h.lista()).toEqual(przed);
    expect(await h.dziennik()).toEqual(przed);
  });

  it('dawny punkt bez masy da się usunąć z listy', async () => {
    const h = strona([[...PUNKTY, { ...P('p-bez-masy', 'continue', '2026-09-08', 5, 0, 162), weight: null, bmi: null }]]); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    expect(h.lista()).toContain('continue 2026-09-08 null');
    await h.usun(h.id('2026-09-08'));
    expect(h.komunikat()).toBe('Nie zapisano w dzienniku leczenia — zmiana zostaje tylko w formularzu tej wizyty.');
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77.1']);
  });

  it('wpis z dwiema wersjami: bez zmian, wybór w Karcie', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    for (const weight of [76.8, 76.2]) {
      await h.V.savePatientNoteOnce(h.D.zakoduj(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight } }).wersje.at(-1)));
    }
    await h.wczytaj(null);
    const przed = h.lista(), notatek = h.s.notatki.length;
    await h.popraw(id, { obesityWeight: '70' });
    expect(h.komunikat()).toContain('Ten wpis ma dwie wersje');
    expect(h.lista()).toEqual(przed);
    expect(h.s.notatki).toHaveLength(notatek);
  });
});

describe('monitor zna najnowszy zapis wizyty, tak jak Karta', () => {
  /** Zapis wizyty z innego urządzenia: jego poprawka jest na liście, a notatka jeszcze nie dotarła. */
  async function wizytaZInnegoUrzadzenia(h, data, zmiana) {
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    const wpis = stan.wpisy.find((x) => x.punkt && x.punkt.dateISO === data);
    const wersja = h.D.planPoprawki(stan, PID, wpis.entryId, { ...wpis.punkt, ...zmiana }).wersje.at(-1);
    h.s.wizyty.unshift(kopia(stan.punkty).map((p) => (p.id === wpis.entryId ? { ...p, ...zmiana, dziennik: { ...p.dziennik, versionId: wersja.id } } : p)));
    return { entryId: wpis.entryId, wersja };
  }
  const wKarcie = (h) => h.D.wczytaj(PID, kopia(h.s.wizyty[0]), { vault: h.V });
  const brakuje = async (h) => (await wKarcie(h)).punkty.filter((p) => p.dziennik.brakuje).map((p) => p.dateISO);

  it('formularz ma starszą wizytę: zapis wpisu kończy wstrzymanie oceny w Karcie', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-start', { obesityWeight: '80,5' });
    await h.zapiszDane();
    const starsza = kopia(h.s.wizyty[0]);
    const { entryId } = await wizytaZInnegoUrzadzenia(h, '2026-04-14', { weight: 82.4 });
    expect(await brakuje(h)).toEqual(['2026-04-14']);
    await h.wczytaj(starsza);
    expect(h.lista(), 'monitor pokazuje wersję, która jest na urządzeniu').toEqual(['start 2026-04-14 80.5', 'continue 2026-08-04 77']);
    await h.popraw(entryId, { obesityWeight: '80,5' });
    expect(await brakuje(h), 'dotąd ocena czekała dalej mimo zapisu').toEqual([]);
  });

  it('„Edytuj w DocPro →” u wczytanego pacjenta: dziennik i najnowsza wizyta są czytane od nowa', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-start', { obesityWeight: '80,5' });
    const { entryId } = await wizytaZInnegoUrzadzenia(h, '2026-04-14', { weight: 82.4 });
    expect(await brakuje(h)).toEqual(['2026-04-14']);
    const skok = async () => {
      expect(h.window.obesityTherapyMonitorSkok({ patientId: PID, tryb: 'edytuj', entryId, poWczytaniu: false })).toBe(true);
      for (let i = 0; i < 8; i += 1) await h.uruchom();
    };
    await skok();
    expect(h.window.obesityTherapyPointEditingId()).toBe(entryId);
    h.window.obesitySaveTherapyPointEdit('start');
    await chwila(5);
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(await brakuje(h)).toEqual([]);
  });

  it('„Edytuj w DocPro →” po poprawce w Karcie: formularz edycji pokazuje poprawioną masę i zapis jej nie cofa', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight: 76.2 } }).wersje.at(-1)));
    expect(h.window.obesityTherapyMonitorSkok({ patientId: PID, tryb: 'edytuj', entryId: id, poWczytaniu: false })).toBe(true);
    for (let i = 0; i < 8; i += 1) await h.uruchom();
    expect(h.window.obesityTherapyPointEditingId()).toBe(id);
    expect(Number(h.document.getElementById('obesityWeight').value)).toBe(76.2);
    h.document.getElementById('obesityDose').value = '1,7 mg / tydz.';
    h.window.obesitySaveTherapyPointEdit('continue');
    await chwila(5);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
  });

  it('wpis bez notatek na tym urządzeniu: najnowsza wizyta zastępuje starszą, bez „dwóch wersji”', async () => {
    const wpis = (weight, versionId) => P('otyl-obcy', 'continue', '2026-10-13', 6, weight, 162.9, { dziennik: { entryId: 'otyl-obcy', versionId, konflikt: false } });
    const h = strona([[...PUNKTY, wpis(75.2, 'otyl-obcy-3')], [...PUNKTY, wpis(76.1, 'otyl-obcy-2')]], [...PUNKTY, wpis(76.1, 'otyl-obcy-2')]); await h.gotowe;
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    await h.popraw('otyl-obcy', { obesityWeight: '75,0' });
    expect(h.komunikat()).toBe(ZAPISANO);
    expect((await wKarcie(h)).wpisy.find((x) => x.entryId === 'otyl-obcy')).toMatchObject({ stan: 'ok', punkt: { weight: 75 } });
  });

  it('wpis tylko z najnowszej wizyty widać w monitorze, a jej dawnych punktów nie dokłada', async () => {
    const obcy = P('otyl-obcy', 'continue', '2026-10-13', 6, 75.2, 162.9, { dziennik: { entryId: 'otyl-obcy', versionId: 'otyl-obcy', konflikt: false } });
    const h = strona([[...PUNKTY, P('p-wrz', 'continue', '2026-09-08', 5, 76, 162), obcy]], PUNKTY); await h.gotowe;
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
  });

  it('najnowszej wizyty nie da się odczytać: monitor działa jak dotąd', async () => {
    const h = strona();
    h.V.getPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.gotowe;
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(await h.dziennik()).toEqual(h.lista());
  });
});

describe('kolejność odczytów', () => {
  it('starszy odczyt, który skończy się później, nie zabiera punktu z listy', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await h.wczytaj(null); // odczyt z notatkami sprzed dopisania punktu
    h.s.odczyt = null;
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    const po = h.lista();
    expect(po).toHaveLength(3);
    pusc(); await chwila(5);
    expect(h.lista()).toEqual(po);
  });

  it('punkt dopisany, zanim dziennik się wczytał, zostaje na liście', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    await h.wczytaj([], 'fikcyjny-pacjent-drugi');
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await h.wczytaj(PUNKTY);
    h.s.odczyt = null;
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    pusc(); await chwila(5);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77.1', 'continue 2026-10-13 75.2']);
  });
});

/** Pacjentka z powtórkami (PO-1 w ALGORITHMS.md): poprzednia wersja aplikacji przeniosła każdy wpis drugi raz, a potem
 *  zapisała wizytę, w której każdy pomiar stoi dwa razy. */
function zPowtorkami() {
  const okno = {};
  loadBrowserScript('vilda_cykle_leczenia.js', okno);
  const M = okno.VildaDziennikOtylosci;
  const dawne = [P('p-start', 'start', '2026-04-06', 0, 80, 160), P('p-sie', 'continue', '2026-08-10', 4, 77, 161), P('p-paz', 'continue', '2026-10-26', 6, 75, 161)];
  const wpisy = M.planNowego(M.zloz([], dawne), PID, P('', 'continue', '2026-11-09', 7, 74, 161)).wersje;
  const powtorki = wpisy.map((v) => {
    const id = `${wpisy[0].id.slice(0, 14)}${v.id}`; // otylm-<skrót karty>-<id wpisu>
    return { ...v, id, entryId: id, op: 'migracja', createdAtISO: null, urzadzenie: null, legacyPointId: v.id };
  });
  const wszystkie = [...wpisy, ...powtorki];
  return {
    notatki: wszystkie.map((v) => M.zakoduj(PID, v)),
    wizyta: wszystkie.map((v) => P(v.entryId, v.dane.type, v.dane.dateISO, v.dane.ageMonths, v.dane.weight, v.dane.height,
      { dziennik: { entryId: v.entryId, versionId: v.id, konflikt: false } })),
    glowny: wpisy[3].entryId, powtorka: powtorki[3].entryId,
  };
}
const CZTERY = ['start 2026-04-06 80', 'continue 2026-08-10 77', 'continue 2026-10-26 75', 'continue 2026-11-09 74'];
const STARSZA_LISTA = 'Nic nie zapisano: lista na ekranie była starsza niż dziennik leczenia (np. ten sam pomiar stał na niej dwa razy '
  + 'albo miał dawną treść). Lista jest już aktualna — sprawdź ją i w razie potrzeby powtórz zmianę.';

describe('lista na ekranie starsza niż dziennik — nic nie ginie', () => {
  /** Ta sama pacjentka otwarta drugi raz: na liście znowu zapis wizyty (8 wierszy), a dziennik jeszcze nieprzeczytany. */
  async function drugiRaz() {
    const dane = zPowtorkami(), h = strona([dane.wizyta], undefined, dane.notatki);
    await h.gotowe;
    expect(h.lista(), 'po odczycie dziennika każdy pomiar raz').toEqual(CZTERY);
    h.window.obesityTherapyMonitorSetPoints(kopia(dane.wizyta));
    expect(h.lista()).toHaveLength(8);
    return Object.assign(h, dane, { notatek: h.s.notatki.length });
  }
  const bezZmian = async (h) => {
    expect(h.komunikat()).toBe(STARSZA_LISTA);
    expect(h.s.notatki).toHaveLength(h.notatek);
    expect(h.lista()).toEqual(CZTERY);
    expect(await h.dziennik()).toEqual(CZTERY);
  };

  it('✕ przy powtórce: jedyny pomiar zostaje', async () => {
    const h = await drugiRaz();
    await h.usun(h.powtorka);
    await bezZmian(h);
  });

  it('✕ przy wierszu wpisu, gdy obok stoi jego powtórka: jedyny pomiar zostaje', async () => {
    const h = await drugiRaz();
    await h.usun(h.glowny);
    await bezZmian(h);
  });

  it('baner „Zmień … na Kontynuację” przy powtórzonym Włączeniu: jedyne Włączenie zostaje', async () => {
    const h = await drugiRaz();
    const przycisk = h.document.getElementById('obesityTherapyFixBanner').wszystkie().find((e) => /na Kontynuację/.test(e.textContent) && e.tagName === 'BUTTON');
    przycisk.dispatchEvent(new Event('click'));
    await chwila(5);
    await bezZmian(h);
  });

  it('powtórka przerobiona na inny dzień: pomiar z pierwszego dnia zostaje', async () => {
    const h = await drugiRaz();
    await h.popraw(h.powtorka, { obesityDate: '2026-11-16', obesityWeight: '73,5' });
    await bezZmian(h);
  });

  it('sama masa poprawiona przy powtórce: to ten sam pomiar, więc zapisuje się we wpisie', async () => {
    const h = await drugiRaz();
    await h.popraw(h.powtorka, { obesityWeight: '73,5' });
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(h.lista()).toEqual([...CZTERY.slice(0, 3), 'continue 2026-11-09 73.5']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('po odtworzeniu pacjenta przez powłokę lista sama wraca do dziennika', async () => {
    const h = await drugiRaz();
    h.document.dispatchEvent(new CustomEvent('vilda:main-session-restored'));
    await h.uruchom();
    expect(h.lista()).toEqual(CZTERY);
    await h.usun(h.glowny);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(await h.dziennik()).toEqual(CZTERY.slice(0, 3));
  });

  it('listę podmieniła inna ramka powłoki (zdarzenie „storage”): lista sama wraca do dziennika', async () => {
    const dane = zPowtorkami(), h = strona([dane.wizyta], undefined, dane.notatki); await h.gotowe;
    h.podmien(dane.wizyta);
    expect(h.lista()).toHaveLength(8);
    await h.uruchom();
    expect(h.lista()).toEqual(CZTERY);
    expect(h.magazyn()).toHaveLength(4);
  });

  /** Ta sama pacjentka otwarta na Start z zapisu wizyty, w którym jest dawny punkt, nieznany monitorowi z poprzedniego wczytania. */
  const WRZESIEN = P('p-wrz', 'continue', '2026-09-08', 5, 76, 162);
  const Z_WRZESNIEM = ['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-09-08 76', 'continue 2026-11-10 74.6'];
  async function zDziennikiem() {
    const h = strona(); await h.gotowe;
    await h.dodaj('continue', '2026-11-10', 7, 74.6, 163.4);
    return Object.assign(h, { zWizyty: [...kopia(h.window.obesityTherapyPoints), WRZESIEN] });
  }

  it('listę podmieniła inna ramka, a jest na niej nowy dawny punkt: zostaje na liście, w magazynie karty i w zapisie wizyty', async () => {
    const h = await zDziennikiem();
    h.podmien(h.zWizyty);
    await h.uruchom();
    expect(h.lista()).toEqual(Z_WRZESNIEM);
    expect(h.magazyn().map((p) => p.weight)).toEqual([80, 77, 76, 74.6]);
    await h.zapiszDane();
    expect(h.s.wizyty[0]).toHaveLength(4);
    expect(h.lista()).toEqual(Z_WRZESNIEM);
  });

  it('to samo, gdy lekarz od razu dodaje pomiar, zanim monitor przeczytał dziennik', async () => {
    const h = await zDziennikiem();
    h.podmien(h.zWizyty);
    await h.dodaj('continue', '2026-12-08', 8, 73.8, 163.9);
    await h.uruchom();
    expect(h.lista()).toEqual([...Z_WRZESNIEM, 'continue 2026-12-08 73.8']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('to samo przy ponownym odczycie listy z magazynu karty (obesityTherapyMonitorReloadFromStorage)', async () => {
    const h = await zDziennikiem();
    h.window.VildaPersistence.writeModuleJSON('OBESITY_THERAPY_POINTS', h.zWizyty);
    h.window.obesityTherapyMonitorReloadFromStorage();
    await h.wczytaj(null);
    expect(h.lista()).toEqual(Z_WRZESNIEM);
  });

  /** Lekarz coś zmienił, odczyt dziennika jeszcze trwa, a inna ramka podmienia listę. */
  async function wTrakcieOdczytu(h, zmiana, podmiana) {
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await zmiana();
    podmiana();
    h.s.odczyt = null; pusc(); await chwila();
    await h.uruchom((ms) => ms === 350); await h.uruchom();
  }

  it('pusta lista z innej ramki w trakcie odczytu dziennika nie zabiera dawnych punktów', async () => {
    const h = strona(); await h.gotowe;
    await wTrakcieOdczytu(h, () => h.dodaj('continue', '2026-12-08', 8, 73.8, 163.9), () => h.podmien([]));
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-12-08 73.8']);
    expect(await h.dziennik()).toEqual(h.lista());
    await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight)).toEqual([80, 77, 73.8]);
  });

  it('usunięcie, które czeka na odczyt, zapisuje się mimo pustej listy z innej ramki', async () => {
    const h = strona(); await h.gotowe;
    await wTrakcieOdczytu(h, () => h.usun('p-sie'), () => h.podmien([]));
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80']);
    expect(h.lista()).toEqual(['start 2026-04-14 80']);
  });

  it('lista z innej ramki bez wskazanego pacjenta w karcie nie trafia do dziennika pacjentki otwartej w DocPro', async () => {
    const h = strona(); await h.gotowe;
    const obca = [P('obcy-start', 'start', '2026-05-04', 1, 95, 171), P('obcy-lip', 'continue', '2026-07-06', 3, 91, 171.5)];
    await wTrakcieOdczytu(h, () => h.dodaj('continue', '2026-11-10', 7, 74.6, 163.4), () => h.podmien(obca, null));
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-11-10 74.6']);
  });

  /** Powłoka podała pacjenta bez listy: monitor sam bierze ją z ostatniej wizyty (sejf). */
  async function listaZSejfu(wizyta, notatki) {
    const h = strona([wizyta], null, notatki);
    await h.uruchom();
    h.window._vildaCurrentPatientId = PID;
    h.podmien([]);
    await h.uruchom((ms) => ms === 350);
    expect(h.lista()).toHaveLength(wizyta.length);
    await h.uruchom();
    return h;
  }

  it('lista z ostatniej wizyty, wzięta z sejfu: powtórki od razu są raz', async () => {
    const dane = zPowtorkami();
    expect((await listaZSejfu(dane.wizyta, dane.notatki)).lista()).toEqual(CZTERY);
  });

  it('lista z ostatniej wizyty, wzięta z sejfu: dawne punkty wchodzą do dziennika razem z następną zmianą', async () => {
    const h = await listaZSejfu(PUNKTY, []);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('lista z ostatniej wizyty przyszła z sejfu w trakcie odczytu dziennika: dawne punkty nie znikają', async () => {
    const h = strona([PUNKTY], null, []), { getPatient } = h.V;
    await h.uruchom();
    let pusc; const brama = new Promise((ok) => { pusc = ok; });
    h.V.getPatient = async (id) => { await brama; return getPatient(id); };
    h.podmien([]);
    await h.wczytaj(null);
    expect(h.lista()).toEqual([]);
    pusc(); await chwila(5);
    await h.uruchom();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('na Start wczytano innego pacjenta: DocPro w tle nie czyta dziennika i nie nadpisuje jego punktów', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '76,4' });
    const inny = [P('obcy-start', 'start', '2026-11-03', 6, 91, 171)];
    let odczyty = 0; h.V.listPatientNotesForPatient = async () => { odczyty += 1; return []; };
    h.podmien(inny, 'fikcyjny-pacjent-drugi');
    await h.uruchom(); await h.uruchom();
    expect(odczyty).toBe(0);
    expect(h.magazyn()).toEqual(inny);
  });

  /** Lekarz otworzył edycję wpisu, a poprawka tego wpisu z drugiego urządzenia dociera dopiero potem. */
  async function edycjaIObcaPoprawka() {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    const obca = h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight: 76.2 } }).wersje.at(-1);
    h.window.obesityEditTherapyPoint(id);
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, obca));
    await h.wczytaj(null);
    expect(h.lista(), 'w trakcie edycji lista się nie zmienia').toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77.1']);
    return h;
  }

  it.each([
    ['przyciskiem w pasku edycji', (h) => h.document.getElementById('obesityEditBar').wszystkie().find((e) => e.textContent === 'Anuluj edycję').dispatchEvent(new Event('click'))],
    ['funkcją obesityCancelTherapyPointEdit', (h) => h.window.obesityCancelTherapyPointEdit()],
  ])('dziennik odczytany w trakcie edycji pokazuje się po „Anuluj edycję” (%s)', async (_nazwa, anuluj) => {
    const h = await edycjaIObcaPoprawka();
    anuluj(h);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
  });

  it('wpis poprawiono w tym czasie na innym urządzeniu: poprawka i ✕ sprzed odświeżenia nic nie zmieniają', async () => {
    const h = await edycjaIObcaPoprawka();
    h.document.getElementById('obesityWeight').value = '70';
    h.window.obesitySaveTherapyPointEdit('continue');
    await chwila(5);
    expect(h.komunikat()).toBe(STARSZA_LISTA);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  /** Wpis zmieniono w Karcie, gdy DocPro był już otwarty: monitor nie dostaje o tym żadnego sygnału. */
  async function zmianaWKarcie(akcja) {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    const zKarty = h.D.planDzialania(stan, PID, { id, ...akcja(stan.punkty[1]) }).wersje.at(-1);
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, zKarty));
    expect(h.lista(), 'lista na ekranie jeszcze stara').toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77.1']);
    return Object.assign(h, { wpis: id, notatek: h.s.notatki.length });
  }

  it.each([
    ['ołówek', (h) => h.popraw(h.wpis, { obesityDose: '1,7 mg / tydz.' })],
    ['✕', (h) => h.usun(h.wpis)],
  ])('wpis poprawiono w Karcie po otwarciu DocPro — %s na starej liście nie tworzy drugiej wersji', async (_, dzialanie) => {
    const h = await zmianaWKarcie((p) => ({ rodzaj: 'popraw', dane: { ...p, weight: 76.2 } }));
    await dzialanie(h);
    expect(h.komunikat()).toBe(STARSZA_LISTA);
    expect(h.s.notatki).toHaveLength(h.notatek);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
    // Lista jest już aktualna, więc ta sama zmiana zapisuje się za drugim razem.
    await dzialanie(h);
    expect(h.komunikat()).toContain(ZAPISANO);
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    expect(stan.konflikty).toEqual([]);
    expect(stan.punkty.map((p) => p.weight)).toEqual(h.lista().map((x) => Number(x.split(' ')[2])));
  });

  it('wpis usunięto w Karcie po otwarciu DocPro — poprawka na starej liście go nie wskrzesza', async () => {
    const h = await zmianaWKarcie(() => ({ rodzaj: 'usun' }));
    await h.popraw(h.wpis, { obesityWeight: '76' });
    expect(h.komunikat()).toBe(STARSZA_LISTA);
    expect(h.s.notatki).toHaveLength(h.notatek);
    expect(h.lista()).toEqual(['start 2026-04-14 80']);
  });

  it('punkt dawno przeniesiony do dziennika, na liście jeszcze pod starym numerem: poprawka i ✕ trafiają we właściwy wpis', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-start', { obesityWeight: '80,5' });
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    const zeStaraLista = async (co) => { h.window.obesityTherapyMonitorSetPoints(kopia([{ ...PUNKTY[0], weight: 80.5 }, PUNKTY[1]])); await co(); };
    await zeStaraLista(() => h.popraw('p-sie', { obesityWeight: '76,4' }));
    expect(h.lista()).toEqual(['start 2026-04-14 80.5', 'continue 2026-08-04 76.4', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
    await zeStaraLista(() => h.usun('p-start'));
    expect(await h.dziennik()).toEqual(['continue 2026-08-04 76.4', 'continue 2026-10-13 75.2']);
    await zeStaraLista(() => h.popraw('p-start', { obesityWeight: '81' }));
    expect(h.komunikat(), 'ten wpis już usunięto').toBe(STARSZA_LISTA);
    expect(await h.dziennik()).toEqual(['continue 2026-08-04 76.4', 'continue 2026-10-13 75.2']);
  });

  it('ten sam dawny punkt dwa razy na liście, pacjent bez dziennika: jeden wiersz, a ✕ usuwa go raz', async () => {
    const h = strona([[...PUNKTY, PUNKTY[1]]]); await h.gotowe;
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77']);
    h.window.obesityTherapyMonitorSetPoints(kopia([...PUNKTY, PUNKTY[1]]));
    h.window.obesityTherapyMonitorSetPoints(kopia([...PUNKTY, { ...PUNKTY[1], weight: 76.1 }]));
    h.document.dispatchEvent(new CustomEvent('vilda:main-session-restored'));
    await h.uruchom();
    expect(h.lista()).toHaveLength(3);
    const [, a, b] = h.window.obesityTherapyPoints;
    expect(a.id).not.toBe(b.id);
    await h.usun(a.id);
    expect(h.lista()).toEqual(['start 2026-04-14 80', `continue 2026-08-04 ${b.weight}`]);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('lista z powtórzonym dawnym punktem, zanim ruszył odczyt: ✕ nie zabiera obu wierszy', async () => {
    const h = strona([[...PUNKTY, PUNKTY[1]]], null);
    h.window._vildaCurrentPatientId = PID;
    h.window.obesityTherapyMonitorSetPoints(kopia([...PUNKTY, PUNKTY[1]]));
    h.window.obesityTherapyPoints = kopia([...PUNKTY, PUNKTY[1]]);
    h.window.refreshObesityMonitor();
    const krzyzyki = h.document.getElementById('obesityTherapyTableWrap').wszystkie().filter((e) => e.className === 'obm-del' && e.getAttribute('data-id') === 'p-sie');
    krzyzyki[0].dispatchEvent(new Event('click'));
    await chwila(5);
    expect(h.komunikat()).toBe(STARSZA_LISTA);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77']);
    expect(h.s.notatki).toEqual([]);
  });

  it.each([
    ['dodanie pomiaru', (h) => h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9), 1],
    ['zapis wizyty i dodanie pomiaru', async (h) => { await h.zapiszDane(); await h.uruchom(); await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9); }, 1],
    ['usunięcie drugiego punktu', (h) => h.usun('p-sie'), 0],
  ])('dawne punkty bez dziennika: lek z „Ustaw” zostaje i przechodzi do dziennika — %s', async (_, dalej, nowych) => {
    const h = strona([PUNKTY.map((p) => ({ ...p, drug: '' }))]); await h.gotowe;
    h.document.getElementById('obesityMonDrug').value = '';
    expect(h.window.obesityTherapyMonitorAssignDrug(WEGOVY, 'semaglutyd')).toBe(2);
    await dalej(h);
    await h.uruchom();
    const dawne = nowych ? [WEGOVY, WEGOVY] : [WEGOVY], stan = await h.D.wczytaj(PID, [], { vault: h.V });
    expect(h.leki().slice(0, dawne.length)).toEqual(dawne);
    expect(stan.punkty.map((p) => p.drug).slice(0, dawne.length)).toEqual(dawne);
    expect(stan.punkty).toHaveLength(h.lista().length);
  });

  /** Pacjentka z trzema wpisami bez leku: dwa dawne, przeniesione do dziennika, i jeden dodany w DocPro. */
  async function poUstaw() {
    const h = strona([PUNKTY.map((p) => ({ ...p, drug: '' }))]); await h.gotowe;
    h.document.getElementById('obesityMonDrug').value = '';
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.leki()).toEqual(['', '', '']);
    expect(h.window.obesityTherapyMonitorAssignDrug(WEGOVY, 'semaglutyd')).toBe(3);
    return Object.assign(h, { notatek: h.s.notatki.length });
  }

  it.each([
    ['powrót do DocPro w powłoce (lista ze wspólnego magazynu)', async (h) => { h.podmien(h.magazyn()); await h.uruchom(); }],
    ['odtworzenie pacjenta przez powłokę', async (h) => {
      h.window.obesityTherapyMonitorSetPoints(kopia(h.window.obesityTherapyPoints));
      h.document.dispatchEvent(new CustomEvent('vilda:main-session-restored')); await h.uruchom();
    }],
  ])('lek z przycisku „Ustaw” zostaje do zapisu wizyty i po nim: %s', async (_, powrot) => {
    const h = await poUstaw();
    await powrot(h);
    expect(h.leki(), 'odczyt dziennika przed zapisem wizyty').toEqual([WEGOVY, WEGOVY, WEGOVY]);
    await h.zapiszDane(); await powrot(h); await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.drug)).toEqual([WEGOVY, WEGOVY, WEGOVY]);
    expect(h.s.notatki, 'do dziennika „Ustaw” nie pisze').toHaveLength(h.notatek);
  });

  it('lek z „Ustaw” nie wraca do wpisu, który w dzienniku zmieniono', async () => {
    const h = await poUstaw(), id = h.id('2026-08-04');
    const zmien = async (dane) => {
      const stan = await h.D.wczytaj(PID, [], { vault: h.V }), p = stan.punkty.find((x) => x.id === id);
      const nowa = h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...p, ...dane } }).wersje.at(-1);
      await h.V.savePatientNoteOnce(h.D.zakoduj(PID, nowa)); await h.wczytaj(null);
    };
    await zmien({ drug: 'Saxenda (liraglutyd) – s.c. 1×/d.' });
    expect(h.leki()).toEqual([WEGOVY, 'Saxenda (liraglutyd) – s.c. 1×/d.', WEGOVY]);
    await zmien({ drug: '' });
    expect(h.leki(), 'lek usunięty w dzienniku').toEqual([WEGOVY, '', WEGOVY]);
  });

  it('lek przypisany przyciskiem „Ustaw” jest tylko na liście i nie blokuje poprawki ani ✕', async () => {
    const bezLeku = PUNKTY.map((p) => ({ ...p, drug: '' }));
    const h = strona([bezLeku]); await h.gotowe;
    expect(h.window.obesityTherapyMonitorAssignDrug(WEGOVY, '')).toBe(2);
    await h.popraw('p-sie', { obesityWeight: '76,4' });
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(h.window.obesityTherapyPoints[1]).toMatchObject({ weight: 76.4, drug: WEGOVY });
    h.window.obesityTherapyMonitorAssignDrug(WEGOVY, '');
    await h.usun(h.id('2026-08-04'));
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80']);
  });
});

describe('dziennik jeszcze nieprzeczytany — zmiana czeka i się zapisuje', () => {
  const PRZENIESIONE = ['start 2026-04-14 80', 'continue 2026-08-04 77'];
  /** DocPro wczytany w tle, zanim wybrano pacjenta: pacjent i lista pojawiają się bez „vilda:patient-loaded”. */
  async function wTle() {
    const przygotowanie = strona(); await przygotowanie.gotowe;
    await przygotowanie.dodaj('continue', '2026-11-10', 7, 74.6, 163.4);
    const lista = kopia(przygotowanie.window.obesityTherapyPoints), notatki = kopia(przygotowanie.s.notatki);
    const h = strona([lista], null, notatki);
    await h.uruchom(); // pierwszy odczyt przy starcie strony: pacjenta jeszcze nie ma
    h.window._vildaCurrentPatientId = PID;
    h.window.obesityTherapyMonitorSetPoints(kopia(lista));
    return h;
  }

  it('poprawka i ✕ przed pierwszym odczytem zapisują się w dzienniku i zostają po dwóch zapisach wizyty', async () => {
    const h = await wTle();
    const id = h.id('2026-11-10');
    await h.popraw(id, { obesityWeight: '73,9' });
    expect(h.komunikat(), 'dotąd bez słowa i bez zapisu').toContain(ZAPISANO);
    expect(await h.dziennik()).toEqual([...PRZENIESIONE, 'continue 2026-11-10 73.9']);
    await h.usun(h.id('2026-08-04'));
    expect(h.komunikat()).toBe(ZAPISANO);
    await h.zapiszDane(); await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight)).toEqual([80, 73.9]);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-11-10 73.9']);
  });

  it('DocPro otwarty po wczytaniu pacjentki na Start: lista z magazynu karty zostaje, także z punktem, którego nie ma w zapisie wizyty', async () => {
    const karta = strona([[]], []), { id: _id, bmi: _bmi, ...dane } = P('', 'continue', '2026-11-10', 7, 74.6, 163.4);
    for (const v of karta.D.planNowego(karta.D.zloz([], []), PID, { ...dane, weightSource: 'gabinet', heightSource: 'gabinet', comment: '' }).wersje) await karta.V.savePatientNoteOnce(karta.D.zakoduj(PID, v));
    const h = strona([PUNKTY], null, karta.s.notatki, [...PUNKTY, P('p-z-pliku', 'continue', '2026-09-08', 5, 76, 162)]);
    h.window._vildaCurrentPatientId = PID;
    await h.uruchom(); await chwila(20);
    expect(h.lista()).toEqual([...PRZENIESIONE, 'continue 2026-09-08 76', 'continue 2026-11-10 74.6']);
    await h.popraw(h.id('2026-11-10'), { obesityWeight: '74,2' });
    expect(await h.dziennik()).toEqual([...PRZENIESIONE, 'continue 2026-09-08 76', 'continue 2026-11-10 74.2']);
    expect(h.lista()).toEqual(await h.dziennik());
  });

  it('odczyt dziennika się nie udał, a powłoka odtworzyła pacjentkę: monitor czyta go od nowa', async () => {
    const h = strona(), czytaj = h.V.listPatientNotesForPatient; await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    const { wersje } = h.D.planNowego(stan, PID, { ...stan.punkty[1], dateISO: '2026-11-17', weight: 74.1, weightSource: 'pacjent' });
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, wersje.at(-1)));
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.wczytaj(null);
    h.V.listPatientNotesForPatient = czytaj;
    h.document.dispatchEvent(new CustomEvent('vilda:state-restored'));
    await h.uruchom(); await chwila(20);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77.1', 'continue 2026-11-17 74.1']);
  });

  it('wpis dopisany w Karcie widać po odtworzeniu pacjenta, bez zapisu wizyty', async () => {
    const h = await wTle();
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    const { wersje } = h.D.planNowego(stan, PID, { ...stan.punkty[2], dateISO: '2026-11-17', weight: 74.1, weightSource: 'pacjent' });
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, wersje.at(-1)));
    h.document.dispatchEvent(new CustomEvent('vilda:main-session-restored'));
    await h.uruchom();
    expect(h.lista()).toEqual([...PRZENIESIONE, 'continue 2026-11-10 74.6', 'continue 2026-11-17 74.1']);
  });

  it('kilka działań, zanim odczyt się skończy: wpis ma jedną historię, bez „dwóch wersji” i bez powtórki', async () => {
    const h = await wTle();
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    const nowy = h.id('2026-11-17');
    await h.popraw(nowy, { obesityWeight: '74,3' });
    await h.popraw(nowy, { obesityWeight: '74,2' });
    await h.usun(h.id('2026-08-04'));
    const naEkranie = ['start 2026-04-14 80', 'continue 2026-11-10 74.6', 'continue 2026-11-17 74.2'];
    expect(h.lista()).toEqual(naEkranie);
    h.s.odczyt = null; pusc(); await chwila(20);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(h.lista()).toEqual(naEkranie);
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    expect(stan.wpisy.map((x) => x.stan).sort()).toEqual(['ok', 'ok', 'ok', 'usuniety']);
    expect(stan.wpisy.find((x) => x.punkt && x.punkt.weight === 74.2).wersje).toHaveLength(3);
  });

  it('dziennika nie da się odczytać: monitor to mówi, a zmiana zostaje i zapisuje się po „Zapisz dane”', async () => {
    const h = await wTle(), czytaj = h.V.listPatientNotesForPatient;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    await h.popraw(h.id('2026-11-10'), { obesityWeight: '73,9' });
    await h.usun(h.id('2026-08-04'));
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    const naEkranie = ['start 2026-04-14 80', 'continue 2026-11-10 73.9', 'continue 2026-11-17 74.1'];
    expect(h.lista()).toEqual(naEkranie);
    h.V.listPatientNotesForPatient = czytaj;
    await h.zapiszDane();
    await chwila(20);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(h.lista()).toEqual(naEkranie);
    expect(await h.dziennik()).toEqual(naEkranie);
    await h.zapiszDane();
    expect(h.s.wizyty[0].map((p) => p.weight)).toEqual([80, 73.9, 74.1]);
  });

  it('dziennika nie da się odczytać i nic więcej się nie dzieje: monitor próbuje sam po 20 s', async () => {
    const h = await wTle(), czytaj = h.V.listPatientNotesForPatient;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    h.V.listPatientNotesForPatient = czytaj;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(await h.dziennik()).toEqual([...PRZENIESIONE, 'continue 2026-11-10 74.6', 'continue 2026-11-17 74.1']);
  });

  it('✕ czekało na dziennik, a gdy się wczytał, tego punktu nie było już nigdzie: komunikat o czekaniu znika', async () => {
    const h = strona(), czytaj = h.V.listPatientNotesForPatient; await h.gotowe;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.usun('p-sie');
    h.s.odblokowany = false; // przy zablokowanej aplikacji zmiana trafia na samą listę
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    h.s.odblokowany = true;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    h.V.listPatientNotesForPatient = czytaj;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect([h.komunikat(), h.lista()]).toEqual(['', ['start 2026-04-14 80', 'continue 2026-11-17 74.1']]);
  });

  it('ponowny nieudany odczyt nie zasłania tego, co monitor powiedział później', async () => {
    const h = await wTle(), czytaj = h.V.listPatientNotesForPatient;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.popraw(h.id('2026-11-10'), { obesityWeight: '73,9' });
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    await h.dodaj('continue', '2026-11-17', 7, '', 163.5);
    const brakMasy = h.komunikat();
    expect(brakMasy).toContain('Uzupełnij co najmniej wiek');
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toBe(brakMasy);
    h.V.listPatientNotesForPatient = czytaj;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(await h.dziennik()).toEqual([...PRZENIESIONE, 'continue 2026-11-10 73.9']);
  });

  it('wizyta zapisana i otwarta od nowa, zanim zapis w dzienniku się udał: nowy punkt jest raz', async () => {
    const h = await wTle(), czytaj = h.V.listPatientNotesForPatient;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    await h.zapiszDane();
    h.V.listPatientNotesForPatient = czytaj;
    await h.wczytaj(h.s.wizyty[0]);
    await chwila(20);
    const cztery = [...PRZENIESIONE, 'continue 2026-11-10 74.6', 'continue 2026-11-17 74.1'];
    expect(h.lista()).toEqual(cztery);
    expect(await h.dziennik()).toEqual(cztery);
    const wKarcie = await h.D.wczytaj(PID, kopia(h.s.wizyty[0]), { vault: h.V });
    expect(wKarcie.punkty.map((p) => p.weight), 'w zapisie wizyty punkt stoi jeszcze pod tymczasowym numerem').toEqual([80, 77, 74.6, 74.1]);
    expect(wKarcie.punkty.some((p) => p.dziennik.brakuje)).toBe(false);
  });

  it('wczytano innego pacjenta: czekająca zmiana do niego nie trafia', async () => {
    const h = await wTle();
    h.V.listPatientNotesForPatient = async (id) => { if (id === PID) throw new Error('fikcyjny błąd odczytu'); return []; };
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    const przed = h.s.notatki.length;
    await h.wczytaj([], 'fikcyjny-pacjent-drugi');
    expect(h.lista()).toEqual([]);
    expect(h.s.notatki).toHaveLength(przed);
  });

  it('nowy pacjent zapisany dopiero teraz: punkty wpisane przed zapisem zostają na liście', async () => {
    const h = strona([[]], null);
    h.window.sessionStorage.removeItem('vildaCurrentPatientId');
    await h.dodaj('start', '2026-04-14', 0, 80, 160);
    await h.dodaj('continue', '2026-08-04', 4, 77, 161.5);
    h.window._vildaCurrentPatientId = PID; h.window.sessionStorage.setItem('vildaCurrentPatientId', PID);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    const trzy = [...PRZENIESIONE, 'continue 2026-10-13 75.2'];
    expect(h.lista()).toEqual(trzy);
    expect(await h.dziennik()).toEqual(trzy);
  });
});

describe('punkt z DocPro ma od razu numer swojego wpisu — zapisany w wizycie przed dziennikiem jest raz', () => {
  const DWA = ['start 2026-04-14 80', 'continue 2026-08-04 77'];
  /** Odczyt dziennika zawodzi od otwarcia DocPro; zwraca funkcję, która go naprawia. */
  const awaria = (h) => {
    const czytaj = h.V.listPatientNotesForPatient;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    return () => { h.V.listPatientNotesForPatient = czytaj; };
  };
  /** Pacjentka z punktem dodanym w czasie awarii i zapisanym w wizycie; awaria minęła, DocPro jeszcze otwarty. */
  const poAwarii = async () => {
    const h = strona(); await h.gotowe;
    const napraw = awaria(h);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    expect(h.komunikat()).toContain('nie udało się go wczytać');
    h.s.wizyty.unshift(kopia(h.window.obesityTherapyPoints));
    expect(h.id('2026-10-13')).toMatch(/^otyl-/);
    napraw();
    return h;
  };
  const wKarcie = async (h, akcja) => {
    const stan = await h.D.wczytaj(PID, kopia(h.s.wizyty[0]), { vault: h.V });
    const p = stan.punkty.find((x) => x.dateISO === '2026-10-13');
    await h.D.zapisz(PID, h.D.planDzialania(stan, PID, { id: p.id, ...akcja(p) }).wersje, { vault: h.V });
  };

  it('dwa punkty: po „Zapisz dane” i otwarciu pacjentki od nowa każdy jest raz, także na urządzeniu z samą wizytą', async () => {
    const h = strona(); await h.gotowe;
    const napraw = awaria(h);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    await h.zapiszDane(); napraw();
    await h.wczytaj(h.s.wizyty[0]); await chwila(20);
    const cztery = [...DWA, 'continue 2026-10-13 75.2', 'continue 2026-11-17 74.1'];
    expect(h.lista()).toEqual(cztery);
    await h.dodaj('continue', '2026-11-24', 7, 73.6, 163.5);
    const piec = [...cztery, 'continue 2026-11-24 73.6'];
    expect(await h.dziennik()).toEqual(piec);
    const inne = strona([h.s.wizyty[0]]); await inne.gotowe; // druga osoba dostała tylko wizytę i dopisuje swój pomiar
    await inne.dodaj('continue', '2026-12-01', 7, 73.1, 163.5);
    h.s.notatki.push(...inne.s.notatki.filter((n) => !h.s.notatki.some((m) => m.id === n.id)));
    expect((await h.D.wczytaj(PID, kopia(h.s.wizyty[0]), { vault: h.V })).punkty.map((p) => `${p.type} ${p.dateISO} ${p.weight}`)).toEqual([...piec, 'continue 2026-12-01 73.1']);
  });

  it.each([
    ['poprawka', (p) => ({ rodzaj: 'popraw', dane: { ...p, weight: 78 } }), [...DWA, 'continue 2026-10-13 78', 'continue 2026-11-24 73.6']],
    ['usunięcie', () => ({ rodzaj: 'usun' }), [...DWA, 'continue 2026-11-24 73.6']],
  ])('%s w Karcie, zanim DocPro ponowił zapis: decyzja z Karty zostaje', async (_, akcja, zostaje) => {
    const h = await poAwarii();
    await wKarcie(h, akcja);
    await h.dodaj('continue', '2026-11-24', 7, 73.6, 163.5);
    expect(h.komunikat()).toContain(ZAPISANO);
    expect(h.lista()).toEqual(zostaje);
    expect(await h.dziennik()).toEqual(zostaje);
  });

  it('dodany i od razu usunięty (✕) nie wraca ani z listy, ani z wizyty', async () => {
    const h = await poAwarii();
    await h.usun(h.id('2026-10-13'));
    await h.wczytaj(h.s.wizyty[0]); await chwila(20);
    expect(h.lista()).toEqual(DWA);
    expect((await h.D.wczytaj(PID, kopia(h.s.wizyty[0]), { vault: h.V })).punkty).toHaveLength(2);
  });

  it('nowy pacjent, jeszcze bez karty: numer jak dotąd, a po pierwszym zapisie punkt trafia do dziennika raz', async () => {
    const h = strona([[]], null);
    h.window.sessionStorage.removeItem('vildaCurrentPatientId');
    await h.dodaj('start', '2026-10-13', 6, 75.2, 162.9);
    expect(h.window.obesityTherapyPoints.map((p) => /^otyl/.test(p.id))).toEqual([false]);
    h.window._vildaCurrentPatientId = PID; h.window.sessionStorage.setItem('vildaCurrentPatientId', PID);
    await h.zapiszDane();
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    expect(h.komunikat()).toContain(ZAPISANO);
    const dwa = ['start 2026-10-13 75.2', 'continue 2026-11-17 74.1'];
    expect(h.lista()).toEqual(dwa);
    expect(await h.dziennik()).toEqual(dwa);
  });
});

describe('odczyt, który się nie kończy, i edycja w toku', () => {
  it('po 10 s monitor mówi, że dziennika nie wczytano; zmiana zostaje i zapisuje się z następną', async () => {
    const h = strona(); await h.gotowe;
    h.s.odczyt = new Promise(() => {});
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    expect(h.komunikat(), 'jeszcze czeka').not.toContain('Nie zapisano');
    await h.uruchom((ms) => ms === 10000);
    expect(h.komunikat()).toContain('nie udało się go wczytać');
    expect(h.lista()).toContain('continue 2026-11-17 74.1');
    h.s.odczyt = null;
    await h.dodaj('continue', '2026-11-24', 7, 73.6, 163.5);
    const cztery = ['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-11-17 74.1', 'continue 2026-11-24 73.6'];
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(h.lista()).toEqual(cztery);
    expect(await h.dziennik()).toEqual(cztery);
  });

  it('dziennik wczytano wcześniej, a następny odczyt się nie kończy: zmiana nie zapisuje się na tym dawnym', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await h.D.zapisz(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight: 76.2 } }).wersje, { vault: h.V });
    const notatek = h.s.notatki.length;
    h.s.odczyt = new Promise(() => {});
    await h.popraw(id, { obesityWeight: '75,5' });
    await h.uruchom((ms) => ms === 10000); await chwila(20);
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    expect(h.s.notatki).toHaveLength(notatek);
    h.s.odczyt = null;
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.komunikat()).toContain('Nic nie zapisano: lista na ekranie była starsza niż dziennik leczenia');
    expect((await h.D.wczytaj(PID, [], { vault: h.V })).konflikty).toEqual([]);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
  });

  it('to samo, gdy odczyt zastąpiło „Edytuj w DocPro →”, a jego odczyt się nie kończy', async () => {
    const h = strona(), czytaj = h.V.listPatientNotesForPatient; await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await h.D.zapisz(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight: 76.2 } }).wersje, { vault: h.V });
    const notatek = h.s.notatki.length;
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    h.zegary.length = 0; // zegary skończonych już odczytów
    await h.popraw(id, { obesityWeight: '75,5' });
    h.V.listPatientNotesForPatient = () => new Promise(() => {});
    h.window.obesityTherapyMonitorSkok({ patientId: PID, tryb: 'edytuj', entryId: id });
    pusc(); await chwila(5);
    h.zegary.splice(h.zegary.findIndex(([ms]) => ms === 10000), 1)[0][1](); await chwila(20); // limit pierwszego odczytu; drugi jeszcze trwa
    expect(h.s.notatki).toHaveLength(notatek);
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    h.V.listPatientNotesForPatient = czytaj; h.s.odczyt = null;
    await h.uruchom(); await chwila(20);
    expect((await h.D.wczytaj(PID, [], { vault: h.V })).konflikty).toEqual([]);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
  });

  it('odmowa w trakcie edycji innego punktu: lista zmieni się dopiero po jej zakończeniu i komunikat to mówi', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await h.D.zapisz(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight: 76.2 } }).wersje, { vault: h.V });
    h.window.obesityEditTherapyPoint(h.id('2026-04-14'));
    await h.usun(id);
    expect(h.komunikat()).toContain('Aktualna lista pokaże się po zapisaniu albo anulowaniu edycji punktu.');
    expect(h.komunikat()).not.toContain('Lista jest już aktualna');
    h.document.getElementById('obesityEditBar').wszystkie().find((e) => e.textContent === 'Anuluj edycję').dispatchEvent(new Event('click'));
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.2']);
  });

  it('ta sama pacjentka otwarta ponownie w trakcie edycji: wpisana wartość zostaje i się zapisuje', async () => {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), masa = h.document.getElementById('obesityWeight');
    h.window.obesityEditTherapyPoint(id);
    masa.value = '76,4';
    await h.wczytaj(h.window.obesityTherapyPoints);
    expect([h.window.obesityTherapyPointEditingId(), masa.value]).toEqual([id, '76,4']);
    h.window.obesitySaveTherapyPointEdit('continue'); await chwila(5);
    expect(h.komunikat()).toBe(ZAPISANO);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 76.4']);
  });

  it('wczytanie innego pacjenta kończy edycję punktu poprzedniego i nie zostawia jego danych w formularzu', async () => {
    const h = strona(); await h.gotowe;
    const pola = () => ['obesityDate', 'obesityWeight', 'obesityHeight', 'obesityDose', 'obesityAge', 'obesityAgeMonths', 'obesityMonDrug'].map((id) => h.document.getElementById(id).value);
    h.window.obesityEditTherapyPoint('p-sie');
    h.document.getElementById('obesityMonDrug').value = WEGOVY; // lista leków jest tu bez opcji
    expect(h.window.obesityTherapyPointEditingId()).toBe('p-sie');
    expect(pola().map(String)).toEqual(['2026-08-04', '77', '161.5', '2,4 mg / tydz.', '13', '4', WEGOVY]);
    await h.wczytaj([P('b-start', 'start', '2026-05-05', 0, 120, 170)], 'fikcyjny-pacjent-drugi');
    expect(h.window.obesityTherapyPointEditingId()).toBe('');
    expect(pola()).toEqual(['', '', '', '', '', '', '']);
    await h.dodaj('continue', '2026-11-11', 7, 115, 171);
    expect(h.lista()).toEqual(['start 2026-05-05 120', 'continue 2026-11-11 115']);
  });

  // P-OTYLOSC-FORMULARZ-PACJENT: tę funkcję woła reset pól kart DocPro (docpro_state_persist.js) przy wczytaniu pacjenta,
  // po „Wyczyść” i po zmianie pacjenta w innej ramce. Pól wspólnych (wiek, lek) nie czyści — robi to sam reset.
  it.each([
    ['ta sama pacjentka wczytana ponownie', PID],
    ['inny pacjent z punktami o tych samych numerach', 'fikcyjny-pacjent-drugi'],
  ])('reset pól kart kończy edycję — %s: nowa wizyta nie nadpisuje punktu', async (_, pid) => {
    const h = strona(); await h.gotowe;
    h.window.obesityEditTherapyPoint('p-sie');
    h.window.obesityTherapyMonitorZakonczEdycje();
    expect(h.window.obesityTherapyPointEditingId()).toBe('');
    expect(['obesityDate', 'obesityWeight', 'obesityHeight', 'obesityDose'].map((id) => h.document.getElementById(id).value)).toEqual(['', '', '', '']);
    await h.wczytaj(PUNKTY, pid);
    await h.dodaj('continue', '2026-11-11', 7, 74, 163);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-11-11 74']);
  });

  it('reset pól kart bez trwającej edycji: komunikat o nieudanym zapisie zostaje', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.window.obesityTherapyMonitorZakonczEdycje();
    expect(h.komunikat()).toBe(ZOSTAJE);
    expect(h.lista()).toHaveLength(3);
  });

  it('reset pól kart w trakcie edycji niczego nie zapisuje i nie rusza listy — może ona jeszcze być poprzedniego pacjenta', async () => {
    const h = strona(); await h.gotowe;
    h.window.obesityEditTherapyPoint('p-sie');
    const przed = [JSON.stringify(h.magazyn()), h.s.notatki.length, JSON.stringify(h.window.obesityTherapyPoints)];
    h.window.obesityTherapyMonitorZakonczEdycje(); await chwila(5);
    expect([JSON.stringify(h.magazyn()), h.s.notatki.length, JSON.stringify(h.window.obesityTherapyPoints)]).toEqual(przed);
  });

  // Po „Wstecz” przeglądarka sama wpisuje w pola to, co stało w nich przed wyjściem ze strony — bez zdarzeń i bez pytania,
  // czyj jest wpis. Powstrzymuje ją tylko autocomplete="off". Wpis tego samego pacjenta przywraca kopia robocza aplikacji.
  it('pola formularza na stronie mają autocomplete="off"', () => {
    const html = fs.readFileSync(path.join(ROOT, 'docpro.html'), 'utf8');
    for (const id of ['obesityAge', 'obesityAgeMonths', 'obesityWeight', 'obesityHeight', 'obesityDate', 'obesityDose', 'obesityMonDrug']) {
      expect(html.match(new RegExp(`<(?:input|select) id="${id}"[^>]*>`))?.[0], id).toContain('autocomplete="off"');
    }
  });

  // Kopia robocza bywa odtwarzana, zanim obesity_therapy.js wypełni listę. Przeglądarka odrzuca wtedy lek, którego nie ma
  // wśród opcji, więc te same leki muszą stać w znacznikach strony.
  it('lista leków na stronie ma te same pozycje co katalog leków', () => {
    const html = fs.readFileSync(path.join(ROOT, 'docpro.html'), 'utf8').match(/<select id="obesityMonDrug"[^>]*>([\s\S]*?)<\/select>/)[1];
    const leki = preparatyZalecen().map((p) => [p.key, p.label]);
    expect(leki.length).toBeGreaterThan(0);
    expect([...html.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]])).toEqual([['', '– wybierz –'], ...leki]);
  });

  it('zapis u poprzedniego pacjenta zawiódł już po zmianie pacjenta: komunikat mówi, o kogo chodzi', async () => {
    const h = strona(); await h.gotowe;
    let zawiedz; h.psuj(() => new Promise((_ok, nie) => { zawiedz = () => nie(new Error(BRAK_MIEJSCA)); }));
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    await h.wczytaj([], 'fikcyjny-pacjent-drugi');
    zawiedz(); await chwila(20);
    expect(h.komunikat()).toBe(POPRZEDNI);
    expect(h.lista()).toEqual([]);
  });

  it('komunikat o poprzednim pacjencie zostaje przy następnym, a znika po zmianie u niego i po otwarciu kolejnego', async () => {
    const DRUGI = 'fikcyjny-pacjent-drugi', TRZECI = 'fikcyjny-pacjent-trzeci';
    const przed = async (h = strona()) => {
      await h.gotowe;
      h.psuj();
      await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
      h.napraw();
      await h.wczytaj([], DRUGI);
      expect(h.komunikat()).toBe(POPRZEDNI);
      return h;
    };
    let h = await przed();
    await h.dodaj('start', '2026-11-03', 6, 91, 171);
    expect(h.komunikat()).toContain(ZAPISANO);
    h = await przed();
    await h.wczytaj([], TRZECI); await h.uruchom((ms) => ms === 20000);
    expect(h.komunikat(), 'trzeci pacjent').toBe('');
    h = await przed();
    await h.wczytaj(PUNKTY);
    expect(h.komunikat(), 'powrót do pierwszej pacjentki').toBe('');
  });

  it('„Wyczyść” po nieudanym zapisie: monitor od razu mówi, u kogo sprawdzić wpisy, a po otwarciu tej pacjentki zapisuje zmianę', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.wyczysc(); await h.uruchom((ms) => ms === 450);
    expect([h.komunikat(), h.lista()]).toEqual([POPRZEDNI, []]);
    h.napraw();
    await h.uruchom((ms) => ms === 20000); await chwila(20);
    expect(h.s.notatki, 'bez otwartej pacjentki nic się nie zapisuje').toEqual([]);
    await h.wczytaj(PUNKTY); await chwila(20);
    expect(h.komunikat()).toBe(POZNIEJ);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(await h.dziennik()).toEqual(h.lista());
  });

  it('„Wyczyść” w trakcie zapisu, który się nie udaje: komunikat nie obiecuje ponowienia', async () => {
    const h = strona(); await h.gotowe;
    let zawiedz; h.psuj(() => new Promise((_ok, nie) => { zawiedz = () => nie(new Error(BRAK_MIEJSCA)); }));
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.wyczysc();
    zawiedz(); await chwila(20);
    expect(h.komunikat()).toBe(POPRZEDNI);
  });

  it.each([
    ['poprawka', (h) => h.popraw('p-paz', { obesityWeight: '74,9' }), 'wczytano zapis wizyty, w którym tego punktu nie ma. Otwórz najnowszy zapis wizyty i powtórz zmianę.'],
    ['✕', (h) => h.usun('p-paz'), 'lista punktów wczytała się od nowa, zanim zapisało się usunięcie punktu. Sprawdź w najnowszym zapisie wizyty, czy tego punktu już nie ma.'],
  ])('%s czeka na dziennik, a lekarz otworzył zapis wizyty bez tego punktu: monitor mówi, że jej nie zapisał', async (_, dzialanie, powod) => {
    const trzy = [...PUNKTY, P('p-paz', 'continue', '2026-10-13', 6, 75.2, 162.9)];
    const h = strona([trzy, PUNKTY]), czytaj = h.V.listPatientNotesForPatient; await h.gotowe;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await dzialanie(h);
    expect(h.komunikat()).toBe(ZOSTAJE_BEZ_ODCZYTU);
    h.V.listPatientNotesForPatient = czytaj;
    await h.wczytaj(PUNKTY); await chwila(20);
    expect(h.komunikat()).toBe(`Nie zapisano w dzienniku leczenia: ${powod}`);
    expect([h.lista(), h.s.notatki]).toEqual([['start 2026-04-14 80', 'continue 2026-08-04 77'], []]);
  });
});

describe('zabezpieczenia kolejki i niezapisanych zmian', () => {
  const DRUGI = 'fikcyjny-pacjent-drugi';
  /** Wczytano drugiego pacjenta, ale nie minęło jeszcze 450 ms, po których monitor czyta jego dziennik. */
  const drugiPacjent = (h) => h.otworz([], DRUGI);
  const zWpisem = async () => {
    const h = strona(); await h.gotowe;
    await h.dodaj('continue', '2026-11-10', 7, 74.6, 163.4);
    return h;
  };

  it('niezapisane punkty pierwszej pacjentki nie trafiają do dziennika drugiego pacjenta, także przed odczytem jego dziennika', async () => {
    const h = strona(); await h.gotowe;
    h.psuj();
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    h.napraw();
    drugiPacjent(h);
    await h.dodaj('start', '2026-11-03', 6, 91, 171);
    expect(h.komunikat(), '„Zapisano” nie zasłania ostrzeżenia, które pokazało się przy tym samym działaniu').toBe(POPRZEDNI);
    await h.uruchom();
    expect(h.s.notatki.map((n) => [n.patientId, n.title])).toEqual([[DRUGI, 'Leczenie otyłości — Włączenie 03.11.2026']]);
    expect(h.lista()).toEqual(['start 2026-11-03 91']);
  });

  it.each([
    ['odczyt dziennika', (h, pusc) => { h.s.odczyt = new Promise((ok) => { pusc.a = ok; }); }],
    ['zapis', (h, pusc) => { h.psuj((_n, zapisz) => new Promise((ok) => { pusc.a = () => ok(zapisz()); })); }],
  ])('trwa jeszcze %s pierwszej pacjentki, a lekarz wpisał pomiar u drugiego i wrócił: nie trafia do jej dziennika', async (_nazwa, zatrzymaj) => {
    const h = strona(), pusc = {}; await h.gotowe;
    zatrzymaj(h, pusc);
    await h.dodaj('continue', '2026-10-13', 6, 75.2, 162.9);
    drugiPacjent(h);
    await h.dodaj('start', '2026-11-03', 6, 58.5, 151.5);
    h.otworz(PUNKTY);
    h.s.odczyt = null; h.napraw(); pusc.a(); await chwila(20);
    expect(h.komunikat()).toBe(POPRZEDNI);
    expect(h.s.notatki.every((n) => n.patientId === PID)).toBe(true);
    expect(await h.dziennik()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-10-13 75.2']);
    expect(h.lista()).toEqual(await h.dziennik());
  });

  it('po nieudanym odczycie zmiana nie zapisuje się na starym dzienniku', async () => {
    const h = await zWpisem(), id = h.id('2026-11-10');
    const stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await h.V.savePatientNoteOnce(h.D.zakoduj(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty.at(-1), weight: 76.1 } }).wersje.at(-1)));
    const czytaj = h.V.listPatientNotesForPatient, notatek = h.s.notatki.length;
    h.V.listPatientNotesForPatient = async () => { throw new Error('fikcyjny błąd odczytu'); };
    await h.popraw(id, { obesityWeight: '73,9' });
    h.V.listPatientNotesForPatient = czytaj;
    expect(h.komunikat()).toContain('nie udało się go wczytać');
    expect(h.s.notatki).toHaveLength(notatek);
    expect((await h.D.wczytaj(PID, [], { vault: h.V })).konflikty).toEqual([]);
  });

  it('listę podmieniono w trakcie odczytu dziennika: nowa lista zostaje', async () => {
    const h = await zWpisem();
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await h.wczytaj(null);
    h.window.obesityTherapyMonitorSetPoints(kopia([...h.window.obesityTherapyPoints, P('p-wrz', 'continue', '2026-09-08', 5, 76, 162)]));
    h.s.odczyt = null; pusc(); await chwila(10);
    expect(h.lista()).toEqual(['start 2026-04-14 80', 'continue 2026-08-04 77', 'continue 2026-09-08 76', 'continue 2026-11-10 74.6']);
  });

  it('dwie zmiany naraz, pierwsza odmówiona: odmowa nie znika pod „Zapisano” drugiej', async () => {
    const h = await zWpisem();
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await h.popraw(h.id('2026-11-10'), { obesityDate: '' });
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    h.s.odczyt = null; pusc(); await chwila(20);
    expect(h.komunikat()).toContain('wpis musi mieć datę wizyty');
    expect(await h.dziennik()).toContain('continue 2026-11-17 74.1');
  });

  it.each([
    ['nowy punkt', (h) => h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5), ['continue 2026-11-10 74.6', 'continue 2026-11-17 74.1']],
    ['poprawka', (h) => h.popraw(h.id('2026-11-10'), { obesityWeight: '78' }), ['continue 2026-11-10 78']],
    ['✕', (h) => h.usun(h.id('2026-11-10')), []],
  ])('innego pacjenta wczytano, zanim skończył się odczyt przed zapisem — %s nie przepada bez słowa', async (_, dzialanie, wDzienniku) => {
    const h = await zWpisem(), notatek = h.s.notatki.length;
    let pusc; h.s.odczyt = new Promise((ok) => { pusc = ok; });
    await dzialanie(h);
    expect(h.s.notatki).toHaveLength(notatek);
    drugiPacjent(h);
    h.s.odczyt = null; pusc(); await chwila(20); await h.uruchom(); await chwila(20);
    const zapisane = JSON.stringify((await h.dziennik()).slice(2)) === JSON.stringify(wDzienniku);
    expect(zapisane || /poprzedniego pacjenta/.test(h.komunikat()), 'zmiana ani nie zapisana, ani nazwana').toBe(true);
    expect(h.s.notatki.some((n) => n.patientId === DRUGI)).toBe(false);
    expect(h.lista()).toEqual([]);
  });

  it('niezapisana zmiana czeka, a monitor czyta jeszcze dziennik po odmowie innej: otwarcie następnego pacjenta mówi o niej', async () => {
    const h = await zWpisem(), czytaj = h.V.listPatientNotesForPatient;
    h.psuj();
    await h.popraw(h.id('2026-08-04'), { obesityWeight: '76,4' });
    let odczytow = 0;
    h.V.listPatientNotesForPatient = (id) => { odczytow += 1; return odczytow > 1 && id === PID ? new Promise(() => {}) : czytaj(id); };
    await h.popraw(h.id('2026-11-10'), { obesityDate: '' });
    expect(h.komunikat()).toContain('wpis musi mieć datę wizyty');
    drugiPacjent(h); await h.uruchom((ms) => ms === 450);
    expect(h.komunikat()).toBe(POPRZEDNI);
  });

  it('pacjenta zmieniono w trakcie zapisu: u drugiego pacjenta nie ma komunikatu o błędzie', async () => {
    const h = await zWpisem();
    let pusc; h.psuj((n, zapisz) => new Promise((ok) => { pusc = () => ok(zapisz()); }));
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    await h.dodaj('continue', '2026-11-24', 7, 73.5, 163.5);
    h.napraw();
    drugiPacjent(h);
    pusc(); await chwila(20);
    expect(h.komunikat()).not.toContain('nie udało się go wczytać');
    await h.uruchom(); await chwila(20);
    expect(h.komunikat()).not.toContain('nie udało się go wczytać');
    expect(h.s.notatki.some((n) => n.patientId === DRUGI)).toBe(false);
    expect(h.lista()).toEqual([]);
  });

  it.each([
    ['innego pacjenta wczytano, a zapis kończy się od razu', drugiPacjent, false],
    ['innego pacjenta wczytano, a zapis kończy się po odczycie jego dziennika', drugiPacjent, true],
    ['„Wyczyść”, a zapis kończy się od razu', (h) => h.wyczysc(), false],
    ['„Wyczyść”, a zapis kończy się po chwili', (h) => h.wyczysc(), true],
  ])('%s: zapis się udał, więc nie ma żadnego ostrzeżenia', async (_, zmien, poChwili) => {
    const h = await zWpisem(), zegar = async () => { await h.uruchom((ms) => ms === 450); await chwila(20); };
    let pusc; h.psuj((n, zapisz) => new Promise((ok) => { pusc = () => ok(zapisz()); }));
    await h.dodaj('continue', '2026-11-17', 7, 74.1, 163.5);
    h.napraw();
    zmien(h);
    if (poChwili) await zegar();
    expect(h.komunikat(), 'zapis jeszcze trwa').toBe('');
    pusc(); await chwila(20);
    if (!poChwili) await zegar();
    expect([h.komunikat(), h.lista()]).toEqual(['', []]);
    expect(await h.dziennik()).toContain('continue 2026-11-17 74.1');
  });

  it.each(['vilda:main-session-restored', 'vilda:state-restored', 'vilda:persist-restored'])('po „%s” lista wraca do dziennika', async (zdarzenie) => {
    const dane = zPowtorkami(), h = strona([dane.wizyta], undefined, dane.notatki); await h.gotowe;
    h.window.obesityTherapyMonitorSetPoints(kopia(dane.wizyta));
    expect(h.lista()).toHaveLength(8);
    h.document.dispatchEvent(new CustomEvent(zdarzenie));
    await h.uruchom();
    expect(h.lista()).toEqual(CZTERY);
  });
});

// M13 (P-OTYLOSC-DO-KARTY, etap 6, PR 6c): monitor zna dwie wersje wpisu, zanim lekarz zacznie go zmieniać.
describe('wpis z dwiema wersjami (M13)', () => {
  const DWIE = 'Ten wpis ma dwie wersje (poprawiony na dwóch urządzeniach albo w dwóch kartach) — wybierz prawidłową w Karcie pacjenta, „Wpisy leczenia”. W dzienniku nic nie zapisano.';
  /** Dwie poprawki wpisu z 04.08.2026 z dwóch urządzeń; `wczytaj` — monitor już o nich wie. */
  async function dwieWersje(wczytaj = true, przed = async () => {}) {
    const h = strona(); await h.gotowe;
    await h.popraw('p-sie', { obesityWeight: '77,1' });
    const id = h.id('2026-08-04'), stan = await h.D.wczytaj(PID, [], { vault: h.V });
    await przed(h, id);
    for (const weight of [76.8, 76.2]) {
      await h.V.savePatientNoteOnce(h.D.zakoduj(PID, h.D.planDzialania(stan, PID, { rodzaj: 'popraw', id, dane: { ...stan.punkty[1], weight } }).wersje.at(-1)));
    }
    if (wczytaj) await h.wczytaj(null);
    const slad = { pytania: 0, zmiany: [], notatek: h.s.notatki.length, lista: h.lista() };
    h.window.confirm = () => { slad.pytania += 1; return true; };
    h.window.VildaSaveStatusIndicator = { notifyExternalChange: (t) => { slad.zmiany.push(t); } }; // tak monitor oznacza wizytę jako zmienioną
    return { h, id, slad };
  }
  const bezZmian = ({ h, slad }) => expect([h.komunikat(), slad.pytania, slad.zmiany, h.s.notatki.length, h.lista()]).toEqual([DWIE, 0, [], slad.notatek, slad.lista]);

  it('tabela oznacza wpis pod datą; inne wpisy bez oznaczenia', async () => {
    const { h } = await dwieWersje();
    const daty = h.document.getElementById('obesityTherapyTableWrap').wszystkie().filter((e) => e.className === 'obm-date').map((e) => e.textContent);
    expect(daty.filter((t) => t === 'dwie wersje wpisu')).toHaveLength(1);
    expect(daty[daty.indexOf('dwie wersje wpisu') - 1]).toBe('04.08.2026');
  });

  it('✕ i ✎: odmowa od razu, bez pytania, bez pól edycji i bez oznaczania wizyty jako zmienionej', async () => {
    const x = await dwieWersje();
    await x.h.usun(x.id);
    bezZmian(x);
    x.h.window.obesityEditTherapyPoint(x.id);
    expect(x.h.window.obesityTherapyPointEditingId()).toBeFalsy();
    bezZmian(x);
  });

  it('druga wersja dotarła w trakcie edycji: „Zapisz” odmawia, a wpisane pola zostają', async () => {
    const x = await dwieWersje(false, async (h, id) => { h.window.obesityEditTherapyPoint(id); h.document.getElementById('obesityWeight').value = '70'; });
    await x.h.wczytaj(null);
    x.h.window.obesitySaveTherapyPointEdit('continue'); await chwila(5);
    bezZmian(x);
    expect(x.h.document.getElementById('obesityWeight').value).toBe('70');
  });

  it('po wyborze wersji w Karcie monitor znów pozwala poprawić wpis', async () => {
    const { h, id, slad } = await dwieWersje();
    const stan = await h.D.wczytaj(PID, [], { vault: h.V }), wpis = h.D.wpisPoId(stan, id);
    const plan = h.D.planRozstrzygniecia(stan, PID, id, wpis.liscie[0].id);
    for (const v of plan.wersje) await h.V.savePatientNoteOnce(h.D.zakoduj(PID, v));
    await h.wczytaj(null);
    await h.popraw(id, { obesityWeight: '76,5' });
    expect([h.komunikat(), slad.zmiany]).toEqual([ZAPISANO, ['obesity-point-edited']]);
    expect(h.lista()).toContain('continue 2026-08-04 76.5');
  });
});
