import { describe, expect, it } from 'vitest';
import { bezKomentarzy, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-LEK (2026-09-18, decyzja właściciela „napraw to").
//
// Edycja punktu leczenia w monitorze terapii otyłości nie przywracała wyboru leku:
// Ee() wypełniało wiek, masę, wzrost, dawkę i datę, ale NIE listę „obesityMonDrug".
// Eb() przy zapisie bezwarunkowo czytało bieżący stan tej listy, więc poprawka masy
// nadpisywała preparat tym, co akurat było wybrane — albo kasowała go, gdy lista stała
// na podpowiedzi. Kryteria odpowiedzi wg ChPL różnią się między preparatami, więc
// podmieniony lek zmienia próg, według którego oceniana jest skuteczność terapii.

const MON = zrodlo('obesity_therapy_monitor.js');
const TER = zrodlo('obesity_therapy.js');

describe('P-LEK — edycja punktu przywraca zapisany lek', () => {
  it('Ee() ustawia listę leku, zanim cokolwiek się przeliczy', () => {
    const f = bezKomentarzy(funkcjaZ(MON, 'Ee'));
    // P-OTYLOSC-MONITOR-LEK: Lkwpisu() zamiast Eg() — ten sam dopasowywacz (Lkopcja), ale bez zdarzenia „change”.
    expect(f, 'lek wraca z punktu').toContain('Lkwpisu(e)');
    const iEw = f.indexOf('Lkwpisu(e)');
    const iEu = f.indexOf('Eu()');
    expect(iEw, 'Ew przed Eu — przeliczenie widzi właściwy lek').toBeLessThan(iEu);
  });

  it('zapis nie kasuje preparatu, gdy lista go nie pokazuje', () => {
    // Np. etykieta preparatu zmieniła brzmienie i dopasowanie nie znalazło opcji.
    const f = funkcjaZ(MON, 'Eh');
    expect(f).toContain('if(!Es||f(t.drug)||f(t.substance))return t');
    expect(f, 'zapas bierze lek z edytowanego punktu').toContain('String(n.id)===String(Es)');
    expect(funkcjaZ(MON, 'Eb'), 'zapis idzie przez Eh, nie przez goły ht').toContain('h=Eh()');
  });

  it('jest JEDEN dopasowywacz opcji leku, nie dwie kopie', () => {
    // Ep() (podpowiedź kontynuacji) miało własną, identyczną pętlę po opcjach.
    expect(MON).toContain('function Eg(t,e)');
    expect(funkcjaZ(MON, 'Ep'), 'kontynuacja używa tego samego').toContain('Eg(h.drug,h.substance)');
    const petle = (MON.match(/getAttribute\("data-substance"\)/g) || []).length;
    expect(petle, 'dopasowanie po data-substance tylko w Lkopcja i w ht (odczyt wybranej opcji)').toBe(2);
  });

  it('Eg() nie zgaduje: bez nazwy i bez substancji nie rusza listy', () => {
    // P-OTYLOSC-MONITOR-LEK: dopasowanie wydzielono do Lkopcja(), bo o to samo pyta zdanie „Lek z wpisu…”.
    expect(funkcjaZ(MON, 'Lkopcja')).toContain('if(!o&&!r)return-1');
    const f = funkcjaZ(MON, 'Eg');
    expect(f).toContain('u=Lkopcja(t,e);if(u<0)return!1;');
    expect(f, 'oddaje informację, czy dopasowało').toContain('return!0');
  });

  it('nowy pomocnik nie przesłonił istniejącej funkcji', () => {
    // Plik używa krótkich nazw E*; pierwsza wersja tej poprawki nazwała matcher „Ew",
    // a Ew() już istniało i wpina przycisk podpowiedzi — przycisk przestał działać.
    // Złapał to e2e OBESITY-PREFILL-1. Strażnik pilnuje, że oryginał żyje.
    expect(MON, 'Ew() nadal wpina przycisk podpowiedzi').toContain('function Ew(){var t=c("obesityPrefillBtn")');
    expect(MON, 'i nadal jest wołane przy starcie modułu').toMatch(/U\(\),Ew\(\)/);
  });
});

describe('P-LEK — dlaczego to jest błąd kliniczny, a nie kosmetyczny', () => {
  it('kryteria odpowiedzi wg ChPL różnią się między preparatami', () => {
    // Gdyby wszystkie leki miały ten sam próg, podmiana preparatu nie zmieniałaby oceny.
    // Ten test utrwala, że tak NIE jest — i dlatego integralność zapisu ma znaczenie.
    //
    // P-CHPL (2026-09-19): do SW 1.1.9 test wyłuskiwał progi regexem z tekstu
    // `obesity_therapy.js`, bo warstwa UI trzymała tam własne kopie reguł. Kopie zniknęły
    // (jedynym źródłem jest `obesity_response_criteria.js`), więc ta sama teza jest teraz
    // sprawdzana na danych produkcyjnych zamiast na zminifikowanym napisie.
    const K = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
    const dorosli = ['Wegovy', 'Saxenda', 'Mysimba', 'Mounjaro']
      .map((nazwa) => K.getCriterion(nazwa, '', 40).group);

    const progi = new Set(dorosli.map((g) => String(g.thresholdPct)));
    expect(progi.size, 'co najmniej dwa różne progi odpowiedzi').toBeGreaterThanOrEqual(2);
    const okna = new Set(dorosli.map((g) => String(g.windowWeeks)));
    expect(okna.size, 'co najmniej dwa różne okna oceny').toBeGreaterThanOrEqual(2);
    // Dwa preparaty nie mają w ChPL progu w ogóle — podmiana leku potrafi więc nie tylko
    // przesunąć próg, ale całkiem zdjąć ocenę automatyczną. Tym bardziej zapis musi trzymać lek.
    expect(dorosli.filter((g) => g.thresholdPct === null), 'Wegovy i Mounjaro bez progu').toHaveLength(2);

    expect(TER, 'liraglutyd').toContain('Liraglutyd');
    expect(TER, 'semaglutyd').toContain('Semaglutyd');
  });

  it('punkt leczenia nadal niesie preparat i substancję osobno', () => {
    // Substancja jest tym, co wiąże punkt z kryterium; nazwa handlowa jest dla człowieka.
    expect(funkcjaZ(MON, 'ht')).toContain('substance:f(n&&n.getAttribute&&n.getAttribute("data-substance")');
    expect(funkcjaZ(MON, 'Eb')).toContain('drug:h.drug,substance:h.substance');
  });
});

// P-OTYLOSC-MONITOR-LEK (2026-12-23, zgoda właściciela: „Popraw lek w monitorze”): lek zmienia się tylko wtedy, gdy
// wybierze go lekarz. Poprawka P-LEK wyżej przywracała lek wpisu, ale gdy wpis nie miał leku albo miał lek spoza listy
// (Orlistat), na liście zostawał wybór z poprzedniej czynności i trafiał do wpisu. Do tego M12: dawka bez leku.
// Działa cały produkcyjny monitor i moduł dziennika; atrapą jest DOM i sejf w pamięci. Opcje listy leków pochodzą
// z docpro.html. Dane wyłącznie FIKCYJNE.

const PID = 'fikcyjna-pacjentka-leku';
const OPCJE = [...zrodlo('docpro.html').match(/<select id="obesityMonDrug"[\s\S]*?<\/select>/)[0]
  .matchAll(/<option value="([^"]*)"(?: data-substance="([^"]*)")?>([^<]*)</g)].map(([, value, substance = '', text]) => ({ value, substance, text }));
const lek = (value) => { const o = OPCJE.find((x) => x.value === value); return { drug: o.text, substance: o.substance }; };
const WEGOVY = lek('wegovy'), SAXENDA = lek('saxenda');
const ORLISTAT = { drug: 'Orlistat', substance: 'Orlistat (inhibitor lipaz)' };
const BRAK_LEKU = 'Wpisano dawkę, ale nie wybrano leku. Wybierz lek z listy albo usuń dawkę.';
const BRAK_LEKU_SPOZA_LISTY = 'Wpisano dawkę, ale nie wybrano leku. Leku Orlistat nie ma na liście – Kontynuację z tym lekiem dodasz w Karcie pacjenta („+ Kontynuacja”). Możesz też wybrać lek z listy albo usunąć dawkę.';
const zdanie = (nazwa) => `Lek z wpisu: ${nazwa} (spoza listy) – zostanie, jeśli nie wybierzesz innego.`;
const P = (id, type, dateISO, mies, weight, lekWpisu, dose) => ({ id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height: 160,
  bmi: +(weight / 1.6 ** 2).toFixed(1), drug: '', substance: '', ...lekWpisu, dose });
const PUNKTY = [
  P('p-start', 'start', '2026-04-14', 0, 80, WEGOVY, '0,25 mg / tydz.'),
  P('p-bez-leku', 'continue', '2026-06-09', 1, 79, {}, ''),
  P('p-orlistat', 'continue', '2026-08-04', 3, 78, ORLISTAT, '120 mg 3× dziennie'),
  P('p-dawka-bez-leku', 'continue', '2026-09-01', 4, 77, {}, '1,7 mg / tydz.'),
];
const kopia = (x) => JSON.parse(JSON.stringify(x));
const chwila = () => new Promise((ok) => { setTimeout(ok, 2); });

class Element extends EventTarget {
  constructor(tag = 'div') {
    super();
    Object.assign(this, { tagName: tag.toUpperCase(), value: '', className: '', hidden: false, style: {}, dataset: {}, dzieci: [], tekst: '', atrybuty: {} });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }

  get textContent() { return this.tekst + this.dzieci.map((d) => d.textContent).join(''); }

  set textContent(v) { this.tekst = String(v); this.dzieci = []; }

  set innerHTML(v) { this.textContent = v; }

  wszystkie() { return [this, ...this.dzieci.flatMap((d) => d.wszystkie())]; }

  appendChild(d) { this.dzieci.push(d); return d; }

  insertBefore(d) { return this.appendChild(d); }

  setAttribute(n, v) { this.atrybuty[n] = String(v); }

  getAttribute(n) { return this.atrybuty[n] ?? null; }

  removeAttribute(n) { delete this.atrybuty[n]; }

  querySelector(s) { return this.wszystkie().slice(1).find((e) => `.${e.className}` === s) || null; }

  querySelectorAll() { return []; }

  closest() { return null; }

  scrollIntoView() {}

  focus() { Element.fokus = this; }
}

/** Lista leków jak w docpro.html: wartość, tekst i data-substance opcji, a `value` i `selectedIndex` to jedno. */
function listaLekow() {
  const lista = new Element('select');
  lista.options = OPCJE.map((o) => ({ value: o.value, text: o.text, getAttribute: (n) => (n === 'data-substance' ? o.substance : null) }));
  lista.selectedIndex = 0;
  Object.defineProperty(lista, 'value', {
    get: () => lista.options[lista.selectedIndex]?.value ?? '',
    set: (v) => { lista.selectedIndex = lista.options.findIndex((o) => o.value === String(v)); },
  });
  return lista;
}

async function strona(punkty = PUNKTY) {
  Element.fokus = null;
  const elementy = new Map([['obesityMonDrug', listaLekow()]]), document = new EventTarget(), window = new EventTarget();
  const pole = (id) => { if (!elementy.has(id)) elementy.set(id, new Element()); return elementy.get(id); };
  Object.assign(document, { readyState: 'complete', documentElement: new Element('html'), body: new Element('body'), hidden: false,
    getElementById: (id) => (id === 'vildaLoadChoiceModal' ? null : pole(id)),
    createElement: (t) => new Element(t), createTextNode: (t) => Object.assign(new Element('#text'), { tekst: String(t) }),
    querySelector: () => null, querySelectorAll: () => [] });
  const pamiec = new Map([['vildaCurrentPatientId', PID]]), notatki = [];
  const storage = { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) };
  const VildaVault = {
    isUnlocked: () => true, listPatientNotesForPatient: async () => kopia(notatki),
    getPatient: async (id) => (id === PID ? { patientId: id, snapshots: [{ payload: { obesityTherapyPoints: kopia(punkty) } }] } : null),
    savePatientNoteOnce: async (n) => { notatki.unshift({ ...kopia(n), createdAtISO: new Date(Date.UTC(2026, 10, 18, 12, 0, notatki.length)).toISOString() }); return { saved: true }; },
  };
  Object.assign(window, { document, sessionStorage: storage, localStorage: storage, CustomEvent, Event, confirm: () => true, alert() {}, VildaVault,
    setTimeout: () => 0, clearTimeout() {}, MutationObserver: class { observe() {} disconnect() {} }, _vildaCurrentPatientId: PID,
    VildaPersistence: { readModuleJSON: (k, brak) => JSON.parse(pamiec.get(k) ?? 'null') ?? brak, writeModuleJSON: (k, v) => { pamiec.set(k, JSON.stringify(v)); return true; } } });
  Object.assign(window, { window, self: window, top: window, parent: window });
  loadBrowserScript('vilda_cykle_leczenia.js', window);
  const zegary = [];
  let pasek = '';
  new Function('window', 'globalThis', 'document', 'CustomEvent', 'Event', 'setTimeout', 'clearTimeout', 'getComputedStyle', MON)(
    window, window, document, CustomEvent, Event, (f) => zegary.push(f), () => {}, (e) => ({ display: e.hidden ? 'none' : 'block', getPropertyValue: (n) => (n === '--vilda-shell-dock-h' ? pasek : '') }));
  const uruchom = async () => { for (let i = 0; i < 8; i += 1) { zegary.splice(0).forEach((f) => f()); await chwila(); } };
  const przycisk = (rodzic, napis) => {
    const b = pole(rodzic).wszystkie().filter((e) => e.tagName === 'BUTTON' && e.textContent === napis);
    expect(b, napis).toHaveLength(1);
    b[0].dispatchEvent(new Event('click'));
  };
  const lista = pole('obesityMonDrug');
  const h = {
    window, pole, lista,
    /** Wysokość dolnego paska powłoki na telefonie, np. „84px”. */
    pasekPowloki(px) { pasek = px; },
    /** Wybór lekarza na liście. */
    wybierz(value) { lista.value = value; lista.dispatchEvent(new Event('change')); },
    wpisz(pola) { Object.entries(pola).forEach(([k, v]) => { pole(`obesity${k}`).value = String(v); }); },
    wizyta(typ, dawka, inne = {}) {
      h.wpisz({ Age: 13, AgeMonths: 6, Weight: 75.2, Height: 160, Date: '2026-10-13', Dose: dawka, ...inne });
      window.obesityAddTherapyPoint(typ);
    },
    edytuj: (id) => window.obesityEditTherapyPoint(id),
    zapisz: (typ = 'continue') => window.obesitySaveTherapyPointEdit(typ),
    anuluj: () => przycisk('obesityEditBar', 'Anuluj edycję'),
    komunikatPrzycisk: (napis) => przycisk('obesityTherapyActionMsg', napis),
    pasek: () => (pole('obesityEditBar').style.display === 'none' ? '' : pole('obesityEditBar').textContent),
    komunikat: () => (pole('obesityTherapyActionMsg').hidden ? '' : pole('obesityTherapyActionMsg').textContent),
    /** Wiersz pod listą leków. */
    info: () => (pole('obesityMonDrugInfo').hidden ? '' : pole('obesityMonDrugInfo').textContent),
    fokus: () => Element.fokus === lista,
    punkt: (id) => window.obesityTherapyPoints.find((p) => p.id === id || p.dateISO === id),
    lekWpisu: (id) => { const p = h.punkt(id); return [p.drug, p.substance]; },
    usun(id) {
      const krzyzyk = pole('obesityTherapyTableWrap').wszystkie().filter((e) => e.className === 'obm-del' && e.getAttribute('data-id') === id);
      expect(krzyzyk).toHaveLength(1);
      krzyzyk[0].dispatchEvent(new Event('click'));
    },
    async skok(tryb, entryId) {
      expect(window.obesityTherapyMonitorSkok({ patientId: PID, tryb, entryId, poWczytaniu: false })).toBe(true);
      await uruchom();
    },
    /** ✕ przy wpisie, a potem „Dodaj ponownie w DocPro →” z Karty. Lekarz ma na liście `wybrany`. */
    async ponownie(id, wybrany = 'saxenda') {
      const { dateISO } = h.punkt(id);
      h.usun(id); await uruchom();
      // Przy pierwszej zmianie wpisy przechodzą do dziennika pod nowymi numerami.
      const { wpisy } = await window.VildaDziennikOtylosci.wczytaj(PID, [], { vault: VildaVault });
      const usuniety = wpisy.filter((w) => !w.punkt && w.biezaca.dane && w.biezaca.dane.dateISO === dateISO);
      expect(usuniety).toHaveLength(1);
      h.wybierz(wybrany);
      await h.skok('ponownie', usuniety[0].entryId);
      expect(h.komunikat()).toContain('Uzupełniono z usuniętego wpisu: ');
    },
    numerPacjenta(id) { window._vildaCurrentPatientId = id; pamiec.set('vildaCurrentPatientId', id); },
    /** Inny pacjent: reset pól kart (docpro_state_persist.js), numer pacjenta, jego lista. */
    async innyPacjent(lista2 = []) {
      lista.value = ''; lista.dispatchEvent(new Event('change'));
      window.obesityTherapyMonitorZakonczEdycje();
      h.numerPacjenta('fikcyjny-inny');
      window.obesityTherapyMonitorSetPoints(kopia(lista2));
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fikcyjny-inny' } }));
      await uruchom();
    },
    /** Powrót do DocPro w powłoce: kopia robocza (niedodana wizyta) trafia w pola, jak w vildaPersistRestoreAll(). */
    odtworz(pola) {
      window.__vildaPersistRestoring = true;
      Object.entries(pola).forEach(([k, v]) => {
        const e = pole(`obesity${k}`); e.value = String(v);
        e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change'));
      });
      window.__vildaPersistRestoring = false;
      document.dispatchEvent(new CustomEvent('vilda:persist-restored'));
    },
    uruchom,
  };
  window.obesityTherapyMonitorSetPoints(kopia(punkty));
  document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: PID } }));
  await uruchom();
  return h;
}
const po = (h) => ({ lista: h.lista.value, edycja: h.window.obesityTherapyPointEditingId() });

describe('P-OTYLOSC-MONITOR-LEK — edycja wpisu nie bierze leku z poprzedniej czynności', () => {
  // Cykl zaczyna się od Wegovy: przedtem Wegovy z listy trafiała do wpisu, a przy Saxendzie reguła R6 odrzucała poprawkę masy.
  it.each(['wegovy', 'saxenda'])('wpis bez leku przy wybranym wcześniej leku (%s): po poprawce masy zostaje bez leku, a wybór wraca', async (wybrany) => {
    const h = await strona(); h.wybierz(wybrany);
    h.edytuj('p-bez-leku');
    expect(h.lista.value, 'na liście „– wybierz –”').toBe('');
    expect(h.info(), 'nie ma leku, więc nie ma zdania o leku').toBe('');
    h.wpisz({ Weight: '78,6' });
    expect(h.zapisz()).toBe(true);
    expect(h.punkt('p-bez-leku').weight).toBe(78.6);
    expect(h.lekWpisu('p-bez-leku')).toEqual(['', '']);
    expect(po(h)).toEqual({ lista: wybrany, edycja: '' });
  });

  it('wpis z lekiem spoza listy: wiersz pod listą mówi, że lek zostanie; zapis go nie zmienia', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-orlistat');
    expect(h.lista.value).toBe('');
    expect(h.info()).toBe(zdanie('Orlistat'));
    h.wpisz({ Weight: '77,5', Dose: '60 mg 3× dziennie' });
    expect(h.zapisz(), 'zmieniona dawka przechodzi — wpis ma lek').toBe(true);
    expect(h.lekWpisu('p-orlistat')).toEqual([ORLISTAT.drug, ORLISTAT.substance]);
    expect(h.punkt('p-orlistat').dose).toBe('60 mg 3× dziennie');
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
    expect(h.info(), 'po zapisie nic nie zostaje').toBe('');
  });

  it('wpis z samą nierozpoznaną substancją: zdanie podaje substancję, a zapis ją zostawia', async () => {
    const h = await strona([...PUNKTY, P('p-substancja', 'continue', '2026-09-29', 5, 76, { substance: 'Orlistat (inhibitor lipaz)' }, '')]);
    h.wybierz('wegovy');
    h.edytuj('p-substancja');
    expect(h.info()).toBe(zdanie('Orlistat (inhibitor lipaz)'));
    expect(h.zapisz()).toBe(true);
    expect(h.lekWpisu('p-substancja')).toEqual(['', 'Orlistat (inhibitor lipaz)']);
  });

  describe('przejście na Start i powrót w trakcie edycji: powłoka wpisuje w pola niedodaną wizytę', () => {
    const POLA = ['Age', 'AgeMonths', 'Weight', 'Height', 'Date', 'MonDrug', 'Dose'];
    const wPolach = (h) => POLA.map((k) => String(h.pole(`obesity${k}`).value));
    const NIEDODANA = { Age: 13, AgeMonths: 7, Weight: '74,3', Height: '163,4', Date: '2026-11-17', MonDrug: 'saxenda', Dose: '1,8 mg / dobę' };

    it.each([
      ['z Wegovy', 'p-start', 'wegovy', '', 'start'], ['bez leku', 'p-bez-leku', '', '', 'continue'], ['z Orlistatem', 'p-orlistat', '', zdanie('Orlistat'), 'continue'],
    ])('wpis %s: w polach dalej ten wpis, a zapis zmienia tylko masę', async (_nazwa, id, naLiscie, info, typ) => {
      const h = await strona(); h.wybierz('saxenda');
      const przed = kopia(h.punkt(id));
      h.edytuj(id);
      const wpis = wPolach(h);
      h.odtworz(NIEDODANA);
      expect(wPolach(h)).toEqual(wpis);
      expect([h.lista.value, h.info()]).toEqual([naLiscie, info]);
      h.wpisz({ Weight: '76,4' });
      expect(h.zapisz(typ)).toBe(true);
      expect(h.window.obesityTherapyPoints).toHaveLength(PUNKTY.length);
      expect(h.punkt(id)).toEqual({ ...przed, weight: 76.4, bmi: h.punkt(id).bmi });
      expect(h.lista.value, 'lek niedodanej wizyty wraca po zapisie').toBe('saxenda');
    });

    it('to, co lekarz wpisał i wybrał w trakcie edycji, przeżywa dwa powroty', async () => {
      const h = await strona(); h.wybierz('saxenda');
      h.edytuj('p-bez-leku');
      for (const [k, v] of [['Weight', '76,9'], ['Dose', '1,7 mg / tydz.']]) { h.wpisz({ [k]: v }); h.pole(`obesity${k}`).dispatchEvent(new Event('input')); }
      h.wybierz('wegovy');
      const wpisane = wPolach(h);
      h.odtworz(NIEDODANA); h.odtworz(NIEDODANA);
      expect(wPolach(h)).toEqual(wpisane);
      expect(h.zapisz()).toBe(true);
      expect(h.lekWpisu('p-bez-leku')).toEqual([WEGOVY.drug, WEGOVY.substance]);
      expect([h.punkt('p-bez-leku').weight, h.punkt('p-bez-leku').dose, h.lista.value]).toEqual([76.9, '1,7 mg / tydz.', 'wegovy']);
    });

    it('odtworzenie nie jest wyborem lekarza: po anulowaniu wraca lek sprzed edycji', async () => {
      const h = await strona(); h.wybierz('saxenda');
      h.edytuj('p-orlistat');
      h.odtworz({ ...NIEDODANA, MonDrug: 'mounjaro' });
      h.anuluj();
      expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
    });

    it('poza edycją odtworzenie działa jak dotąd, a po zmianie pacjenta nie wracają pola poprzedniego', async () => {
      const h = await strona();
      h.odtworz(NIEDODANA);
      expect(wPolach(h)).toEqual(Object.values(NIEDODANA).map(String));
      h.edytuj('p-orlistat');
      h.numerPacjenta('fikcyjny-inny');
      h.odtworz(NIEDODANA);
      expect(wPolach(h)).toEqual(Object.values(NIEDODANA).map(String));
    });
  });

  it('nazwa leku z wpisu wchodzi jako tekst, nie jako HTML', async () => {
    const h = await strona([PUNKTY[0], P('p-html', 'continue', '2026-06-09', 1, 79, { drug: '<b>Orlistat</b>' }, '')]);
    h.edytuj('p-html');
    expect(h.info()).toBe(zdanie('<b>Orlistat</b>'));
    expect(funkcjaZ(MON, 'Lkpokaz')).toContain('o.textContent = t');
  });

  it('lekarz sam wybrał lek w trakcie edycji i zapisał: wpis dostaje ten lek i zostaje on na liście', async () => {
    // Zwykła droga: Włączenie dodane z Saxendą przez pomyłkę, poprawione ołówkiem na Wegovy. Gdyby na listę wróciła Saxenda,
    // następną wizytę zatrzymałaby reguła R6 z radą, żeby zakończyć cykl.
    const h = await strona([P('p-pomylka', 'start', '2026-04-14', 0, 80, SAXENDA, '')]); h.wybierz('saxenda');
    h.edytuj('p-pomylka'); h.wybierz('wegovy');
    expect(h.zapisz('start')).toBe(true);
    expect(h.lekWpisu('p-pomylka')).toEqual([WEGOVY.drug, WEGOVY.substance]);
    expect(h.lista.value).toBe('wegovy');
    h.wizyta('continue', '');
    expect(h.lekWpisu('2026-10-13')).toEqual([WEGOVY.drug, WEGOVY.substance]);
  });

  it('lekarz wybrał lek w trakcie edycji, ale ją anulował albo przeszedł do innego wpisu: wraca wybór sprzed edycji', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-orlistat'); h.wybierz('wegovy'); h.anuluj();
    expect(h.lista.value).toBe('saxenda');
    h.edytuj('p-orlistat'); h.wybierz('wegovy'); h.edytuj('p-bez-leku'); h.zapisz();
    expect(h.lista.value).toBe('saxenda');
    expect([h.lekWpisu('p-orlistat')[0], h.lekWpisu('p-bez-leku')[0]]).toEqual(['Orlistat', '']);
  });

  it('„– wybierz –” we wpisie z lekiem z listy: wiersz mówi, że lek zostanie, i tak się zapisuje', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-start');
    expect(h.info()).toBe('');
    h.wybierz('');
    expect(h.info()).toBe(`Lek z wpisu: ${WEGOVY.drug} – zostanie, jeśli nie wybierzesz innego.`);
    expect(h.zapisz('start')).toBe(true);
    expect(h.lekWpisu('p-start')).toEqual([WEGOVY.drug, WEGOVY.substance]);
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
  });

  it.each([['p-orlistat', ORLISTAT], ['p-bez-leku', { drug: '', substance: '' }], ['p-start', WEGOVY]])(
    '„Uzupełnij z formularza” w trakcie edycji (%s) przepisuje pomiar, a lek wpisu zostaje', async (id, lekWpisu) => {
      const h = await strona([...PUNKTY.slice(0, 3), P('p-ostatni', 'continue', '2026-09-29', 5, 76, WEGOVY, '')]);
      Object.entries({ age: 13, ageMonths: 6, weight: '75,2', height: 160 }).forEach(([k, v]) => { h.pole(k).value = String(v); });
      h.edytuj(id);
      const przed = [h.lista.value, h.info()];
      expect(h.window.obesityPrefillTherapyPoint()).toBe(true);
      expect([h.lista.value, h.info()]).toEqual(przed);
      expect(h.pole('obesityWeight').value).toBe('75,2');
      h.wpisz({ Age: 13, AgeMonths: h.punkt(id).ageMonths, Date: h.punkt(id).dateISO });
      expect(h.zapisz(h.punkt(id).type)).toBe(true);
      expect(h.punkt(id).weight).toBe(75.2);
      expect(h.lekWpisu(id)).toEqual([lekWpisu.drug, lekWpisu.substance]);
    });

  it('wpis z lekiem z listy: lista pokazuje jego lek, bez zdania; „Anuluj edycję” oddaje wybór lekarza', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-start');
    expect(h.lista.value).toBe('wegovy');
    expect(h.info()).toBe('');
    h.anuluj();
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
    h.edytuj('p-orlistat'); h.anuluj();
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
  });

  it('przed edycją lista była pusta: po niej zostaje lek wpisu, gdy jest na liście, inaczej „– wybierz –” (jak dotąd)', async () => {
    const h = await strona();
    h.edytuj('p-orlistat'); h.anuluj();
    expect(h.lista.value).toBe('');
    h.edytuj('p-start'); h.zapisz('start');
    expect(h.lista.value).toBe('wegovy');
  });

  it('dwie edycje pod rząd nie gubią wyboru sprzed pierwszej', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-start'); h.edytuj('p-bez-leku');
    expect(h.lista.value).toBe('');
    h.anuluj();
    expect(h.lista.value).toBe('saxenda');
    // Następna edycja pamięta nowy wybór, nie poprzedni.
    h.wybierz('mounjaro'); h.edytuj('p-orlistat'); h.zapisz();
    expect(h.lista.value).toBe('mounjaro');
  });

  it('usunięcie edytowanego wpisu (✕) i skok z Karty też kończą edycję: wybór wraca', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-start');
    await h.skok('edytuj', 'p-bez-leku');
    expect(po(h)).toEqual({ lista: '', edycja: 'p-bez-leku' });
    h.anuluj();
    expect(h.lista.value).toBe('saxenda');
    h.edytuj('p-start');
    await h.skok('wlaczenie', null);
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
    h.edytuj('p-orlistat'); h.usun('p-orlistat'); await h.uruchom();
    expect(po(h)).toEqual({ lista: 'saxenda', edycja: '' });
  });

  it('zmiana pacjenta i reset pól karty kasują pamięć wyboru', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-bez-leku');
    await h.innyPacjent();
    expect(po(h), 'lek pierwszej pacjentki nie wraca u drugiego').toEqual({ lista: '', edycja: '' });
    const h2 = await strona(); h2.wybierz('saxenda');
    h2.edytuj('p-bez-leku');
    h2.window.obesityTherapyMonitorSetPoints([PUNKTY[0]]); // lista bez edytowanego wpisu (np. z innej ramki)
    expect(po(h2)).toEqual({ lista: '', edycja: '' });
  });

  it('zapamiętany wybór wraca raz: późniejsze czyszczenie pól nie cofa nowego wyboru lekarza', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-bez-leku'); h.anuluj();
    h.wybierz('mounjaro');
    await h.skok('wlaczenie', null);
    expect(h.lista.value).toBe('mounjaro');
  });

  it('inny pacjent w karcie bez resetu pól (zmiana w innej ramce, wpisy o tych samych numerach): pamięć nie przechodzi', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-bez-leku');
    h.numerPacjenta('fikcyjny-inny');
    h.anuluj();
    expect(h.lista.value).toBe('');
    const h2 = await strona();
    await h2.ponownie('p-orlistat');
    h2.numerPacjenta('fikcyjny-inny');
    h2.window.obesityAddTherapyPoint('continue');
    expect(h2.komunikat()).toBe(BRAK_LEKU);
  });

  it('wejście w edycję nie wysyła „change” (kopia robocza niedodanej wizyty zachowuje lek lekarza); powrót wyboru — tak', async () => {
    const h = await strona(), zmiany = [];
    h.wybierz('saxenda');
    h.lista.addEventListener('change', () => zmiany.push(h.lista.value));
    h.edytuj('p-orlistat'); h.anuluj(); h.edytuj('p-start');
    expect(zmiany).toEqual(['saxenda']);
    expect(h.lista.value).toBe('wegovy');
  });
});

describe('P-OTYLOSC-MONITOR-LEK — „Dodaj ponownie w DocPro →”', () => {
  it('usunięty wpis bez leku: lista pokazuje „– wybierz –” i wpis wraca bez leku', async () => {
    const h = await strona();
    await h.ponownie('p-bez-leku');
    expect(h.lista.value, 'dotąd zostawała Saxenda').toBe('');
    expect(h.info()).toBe('');
    h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-06-09')).toEqual(['', '']);
  });

  it('usunięty wpis z lekiem z listy: lista pokazuje jego lek', async () => {
    const h = await strona([PUNKTY[0], P('p-weg', 'continue', '2026-06-09', 1, 79, WEGOVY, '0,5 mg / tydz.')]);
    await h.ponownie('p-weg');
    expect(h.lista.value).toBe('wegovy');
    expect(h.info()).toBe('');
  });

  it('lek spoza listy: wiersz pod listą go nazywa, a nowy wpis dostaje lek i substancję; po zapisie pamięć się kończy', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    expect(h.lista.value).toBe('');
    expect(h.komunikat()).toBe(`Uzupełniono z usuniętego wpisu: Kontynuacja, 04.08.2026. Sprawdź pola i zapisz przyciskiem „Kontynuacja leczenia”.Wyczyść pola`);
    expect(h.info()).toBe(zdanie('Orlistat'));
    h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-08-04')).toEqual([ORLISTAT.drug, ORLISTAT.substance]);
    expect(h.punkt('2026-08-04').dose).toBe('120 mg 3× dziennie');
    expect(h.info()).toBe('');
    h.wizyta('continue', '120 mg 3× dziennie');
    expect(h.punkt('2026-10-13'), 'następna wizyta nie dziedziczy leku spoza listy').toBeUndefined();
    expect(h.komunikat()).toBe(BRAK_LEKU_SPOZA_LISTY);
  });

  it('edycja innego wpisu bez leku nie zapisuje w nim leku usuniętego wpisu', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    h.edytuj(h.punkt('2026-06-09').id); h.wpisz({ Weight: '78,6' });
    expect(h.zapisz()).toBe(true);
    expect(h.lekWpisu('2026-06-09')).toEqual(['', '']);
  });

  it('nieudany zapis (brak masy) nie kończy pamięci', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    h.wpisz({ Weight: '' }); h.window.obesityAddTherapyPoint('continue');
    expect(h.punkt('2026-08-04')).toBeUndefined();
    expect(h.info(), 'lekarz dalej widzi, jaki lek się zapisze').toBe(zdanie('Orlistat'));
    h.wpisz({ Weight: '78' }); h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-08-04')).toEqual([ORLISTAT.drug, ORLISTAT.substance]);
  });

  it('zdanie o leku stoi pod listą, dopóki lek obowiązuje: po odmowie reguły cyklu i po usunięciu innego wpisu', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    h.window.obesityAddTherapyPoint('start');
    expect(h.komunikat(), 'drugie Włączenie').toContain('Włączenie');
    expect(h.info()).toBe(zdanie('Orlistat'));
    h.usun(h.punkt('2026-06-09').id); await h.uruchom();
    expect(h.info()).toBe(zdanie('Orlistat'));
    h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-08-04')).toEqual([ORLISTAT.drug, ORLISTAT.substance]);
  });

  it('lekarz wybiera inny lek: zapisuje się wybrany, zdanie znika, a powrót na „– wybierz –” nie przywraca Orlistatu', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    h.wybierz('wegovy');
    expect(h.info()).toBe('');
    h.wybierz('');
    expect(h.info()).toBe('');
    h.window.obesityAddTherapyPoint('continue');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    h.wybierz('wegovy');
    h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-08-04')).toEqual([WEGOVY.drug, WEGOVY.substance]);
  });

  it('ołówek nie wysyła „change” (kopia robocza trzyma lek wizyty), a przy leku z listy chowa podpowiedź z notatek', async () => {
    const h = await strona(), zdarzenia = [];
    h.wybierz('saxenda');
    for (const typ of ['change', 'obesity-drug-from-entry']) h.lista.addEventListener(typ, () => zdarzenia.push(typ));
    h.edytuj('p-bez-leku'); h.edytuj('p-orlistat');
    expect(zdarzenia, 'wpis bez leku i z lekiem spoza listy').toEqual([]);
    h.edytuj('p-start');
    expect(zdarzenia, 'wpis z Wegovy').toEqual(['obesity-drug-from-entry']);
    expect(TER, 'odbiorca w obesity_therapy.js').toContain("['change', 'obesity-drug-from-entry']");
  });

  it('zdarzenie wysłane przez program przy „– wybierz –” nie jest wyborem lekarza', async () => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    h.lista.dispatchEvent(new Event('change'));
    expect(h.info()).toBe(zdanie('Orlistat'));
    h.window.obesityAddTherapyPoint('continue');
    expect(h.lekWpisu('2026-08-04')).toEqual([ORLISTAT.drug, ORLISTAT.substance]);
  });

  it.each([
    ['„Wyczyść pola”', async (h) => h.komunikatPrzycisk('Wyczyść pola')],
    ['edycja innego wpisu', async (h) => { h.edytuj(h.punkt('2026-06-09').id); h.anuluj(); }],
    ['„Uzupełnij z formularza”', async (h) => { h.pole('weight').value = '75,2'; expect(h.window.obesityPrefillTherapyPoint()).toBe(true); h.wybierz(''); }],
    ['zmiana pacjenta', async (h) => h.innyPacjent([PUNKTY[0]])],
    ['reset pól karty', async (h) => { h.wybierz(''); h.window.obesityTherapyMonitorZakonczEdycje(); }],
  ])('pamięć leku spoza listy kończy też: %s', async (_opis, zrob) => {
    const h = await strona();
    await h.ponownie('p-orlistat');
    await zrob(h);
    expect(h.info()).toBe('');
    const przed = h.window.obesityTherapyPoints.length;
    h.wizyta('continue', '120 mg 3× dziennie');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    h.wizyta('continue', '');
    expect(h.window.obesityTherapyPoints).toHaveLength(przed + 1);
    expect(h.lekWpisu('2026-10-13')).toEqual(['', '']);
  });
});

describe('P-OTYLOSC-MONITOR-LEK — „Uzupełnij z formularza”', () => {
  it('ostatni lek spoza listy: wybór lekarza zostaje, a lek usuniętego wpisu już nie obowiązuje', async () => {
    const h = await strona([{ ...PUNKTY[0], ...ORLISTAT }, PUNKTY[2]]);
    Object.entries({ age: 13, ageMonths: 6, weight: '75,2', height: 160 }).forEach(([id, v]) => { h.pole(id).value = String(v); });
    h.wybierz('saxenda');
    h.window.obesityPrefillTherapyPoint();
    expect(h.lista.value).toBe('saxenda');
    await h.ponownie('p-orlistat');
    h.window.obesityPrefillTherapyPoint();
    expect([h.lista.value, h.info()]).toEqual(['', '']);
    h.wpisz({ Dose: '120 mg 3× dziennie' });
    h.window.obesityAddTherapyPoint('continue');
    expect(h.komunikat()).toBe(BRAK_LEKU_SPOZA_LISTY);
  });
});

describe('P-OTYLOSC-MONITOR-LEK — dawka bez leku (M12)', () => {
  const PUSTA = [], CYKL = [PUNKTY[0]];

  it.each([['start', PUSTA], ['continue', CYKL], ['end', CYKL]])('nowa wizyta „%s” z dawką, bez leku: odmowa i fokus na liście leków', async (typ, punkty) => {
    const h = await strona(punkty);
    h.wizyta(typ, '2,4 mg / tydz.');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    expect(h.fokus()).toBe(true);
    expect(h.window.obesityTherapyPoints).toHaveLength(punkty.length);
    expect([h.pole('obesityWeight').value, h.pole('obesityDate').value, h.pole('obesityDose').value], 'pola zostają').toEqual(['75.2', '2026-10-13', '2,4 mg / tydz.']);
    h.wybierz('wegovy');
    h.window.obesityAddTherapyPoint(typ);
    expect(h.lekWpisu('2026-10-13')).toEqual([WEGOVY.drug, WEGOVY.substance]);
  });

  it.each([['start', PUSTA], ['continue', CYKL], ['end', CYKL]])('nowa wizyta „%s” bez leku i bez dawki zapisuje się jak dotąd', async (typ, punkty) => {
    const h = await strona(punkty);
    h.wizyta(typ, '');
    expect(h.window.obesityTherapyPoints).toHaveLength(punkty.length + 1);
    expect(h.lekWpisu('2026-10-13')).toEqual(['', '']);
  });

  it('pacjent na leku spoza listy: Kontynuacja — odmowa mówi, że doda ją Karta; Zakończenie — zwykła odmowa', async () => {
    const h = await strona([{ ...PUNKTY[0], ...ORLISTAT }]);
    h.wizyta('continue', '120 mg 3× dziennie');
    expect([h.komunikat(), h.fokus()]).toEqual([BRAK_LEKU_SPOZA_LISTY, true]);
    h.wizyta('end', '120 mg 3× dziennie');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    expect(h.window.obesityTherapyPoints).toHaveLength(1);
  });

  // Lista na 632 px, komunikat kończy się na 1182 px. Na telefonie custom-fixes.js wyłącza scrollIntoView, więc liczy się tylko
  // przesunięcie okna: lista 8 px od góry, a w powłoce, gdzie nad paskiem nie mieszczą się oba, komunikat 8 px nad paskiem.
  it.each([['telefon', 375, 667, '', 0, [624]], ['telefon w powłoce', 375, 601, '84px', 0, [673]], ['komputer', 1440, 1000, '', 1, []],
  ])('po odmowie widać listę i komunikat — %s', async (_, innerWidth, innerHeight, pasek, doKomunikatu, okno) => {
    const h = await strona(CYKL), ruchy = [], komunikat = h.pole('obesityTherapyActionMsg');
    let przewiniec = 0;
    h.pasekPowloki(pasek);
    Object.assign(h.window, { innerWidth, innerHeight, scrollBy: (o) => ruchy.push(o.top) });
    h.lista.getBoundingClientRect = () => ({ top: 632 });
    Object.assign(komunikat, { getBoundingClientRect: () => ({ bottom: 1182 }), scrollIntoView: () => { przewiniec += 1; } });
    h.wizyta('continue', '2,4 mg / tydz.');
    expect([h.komunikat(), h.fokus()]).toEqual([BRAK_LEKU, true]);
    expect([przewiniec, ruchy]).toEqual([doKomunikatu, okno]);
  });

  it('rada o Karcie tylko tam, gdzie Karta przyjmie Kontynuację: nie po Zakończeniu i nie u niezapisanego pacjenta', async () => {
    const zakonczony = await strona([{ ...PUNKTY[0], ...ORLISTAT }, P('p-koniec', 'end', '2026-08-04', 3, 76, ORLISTAT, '')]);
    zakonczony.wizyta('continue', '120 mg 3× dziennie');
    expect(zakonczony.komunikat(), 'w Karcie „+ Kontynuacja” jest wtedy nieczynna').toBe(BRAK_LEKU);
    const niezapisany = await strona([{ ...PUNKTY[0], ...ORLISTAT }]);
    niezapisany.window._vildaCurrentPatientId = null;
    niezapisany.wizyta('continue', '120 mg 3× dziennie');
    expect(niezapisany.komunikat()).toBe(BRAK_LEKU);
  });

  it.each([['Wegovy'], ['wegovy'], ['Wegovy (semaglutyd)']])('stary wpis z samą nazwą „%s”: lek jest na liście, więc zwykła odmowa', async (drug) => {
    const h = await strona([{ ...PUNKTY[0], drug, substance: '' }]);
    h.wizyta('continue', '2,4 mg / tydz.');
    expect(h.komunikat()).toBe(BRAK_LEKU);
  });

  it.each([['We'], ['Ozempic'], ['Orlistat (inhibitor lipaz)']])('nazwa „%s” nie jest nazwą leku z listy: rada o Karcie', async (drug) => {
    const h = await strona([{ ...PUNKTY[0], drug, substance: '' }]);
    h.wizyta('continue', '2,4 mg / tydz.');
    expect(h.komunikat()).toContain(`Leku ${drug} nie ma na liście`);
  });

  it('kolejność: najpierw masa, wiek i wzrost, potem lek, na końcu reguły cykli', async () => {
    const h = await strona(CYKL);
    h.wizyta('start', '2,4 mg / tydz.', { Weight: '' });
    expect(h.komunikat()).toContain('masę');
    h.wizyta('start', '2,4 mg / tydz.', { Height: 'sto' });
    expect(h.komunikat()).toContain('Wzrost: wpisz liczbę w cm');
    h.wizyta('start', '2,4 mg / tydz.');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    h.wybierz('wegovy');
    h.wizyta('start', '2,4 mg / tydz.');
    expect(h.komunikat(), 'drugie Włączenie w cyklu').toContain('Włączenie');
    expect(h.window.obesityTherapyPoints).toHaveLength(1);
  });

  it('„Cykl bez Włączenia” z komunikatu: dawka bez leku nie przechodzi, z lekiem — tak', async () => {
    const h = await strona(PUSTA), bez = 'Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem';
    h.wizyta('continue', '2,4 mg / tydz.');
    expect(h.komunikat()).toBe(BRAK_LEKU);
    h.wizyta('continue', '');
    h.wpisz({ Dose: '2,4 mg / tydz.' });
    h.komunikatPrzycisk(bez);
    expect(h.komunikat(), 'dawkę dopisano już przy pytaniu').toBe(BRAK_LEKU);
    h.wybierz('wegovy');
    h.window.obesityAddTherapyPoint('continue');
    h.komunikatPrzycisk(bez);
    expect(h.lekWpisu('2026-10-13')).toEqual([WEGOVY.drug, WEGOVY.substance]);
  });

  it('stary wpis z dawką bez leku: poprawka masy, wzrostu, daty i rodzaju przechodzi', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-dawka-bez-leku');
    h.wpisz({ Weight: '76,4', Height: '161', Date: '2026-09-02' });
    expect(h.zapisz('end')).toBe(true);
    const p = h.punkt('p-dawka-bez-leku');
    expect([p.type, p.weight, p.height, p.dateISO, p.dose]).toEqual(['end', 76.4, 161, '2026-09-02', '1,7 mg / tydz.']);
    expect(h.lekWpisu('p-dawka-bez-leku'), 'lek z listy nie trafia do wpisu').toEqual(['', '']);
  });

  it('stary wpis: zmieniona albo dopisana dawka wymaga leku; usunięta — nie', async () => {
    const h = await strona(); h.wybierz('saxenda');
    h.edytuj('p-dawka-bez-leku'); h.wpisz({ Dose: '2,4 mg / tydz.' });
    expect(h.zapisz()).toBe(false);
    expect([h.komunikat(), h.fokus(), h.window.obesityTherapyPointEditingId()]).toEqual([BRAK_LEKU, true, 'p-dawka-bez-leku']);
    expect(h.punkt('p-dawka-bez-leku').dose).toBe('1,7 mg / tydz.');
    h.wybierz('wegovy');
    expect(h.zapisz()).toBe(true);
    expect([h.punkt('p-dawka-bez-leku').dose, ...h.lekWpisu('p-dawka-bez-leku')]).toEqual(['2,4 mg / tydz.', WEGOVY.drug, WEGOVY.substance]);

    h.edytuj('p-bez-leku'); h.wpisz({ Dose: '0,5 mg / tydz.' });
    expect(h.zapisz(), 'dawka dopisana do wpisu bez leku').toBe(false);
    expect(h.komunikat()).toBe(BRAK_LEKU);

    const h2 = await strona();
    h2.edytuj('p-dawka-bez-leku'); h2.wpisz({ Dose: '' });
    expect(h2.zapisz()).toBe(true);
    expect(h2.punkt('p-dawka-bez-leku').dose).toBe('');
  });

  it('poprawka: brak masy przed lekiem, lek przed regułą drugiego Włączenia', async () => {
    const h = await strona();
    h.edytuj('p-dawka-bez-leku'); h.wpisz({ Weight: '', Dose: '2,4 mg / tydz.' });
    expect(h.zapisz()).toBe(false);
    expect(h.komunikat()).not.toBe(BRAK_LEKU);
    h.wpisz({ Weight: '77' });
    expect(h.zapisz('start')).toBe(false);
    expect(h.komunikat()).toBe(BRAK_LEKU);
  });

  it('reguła jest w monitorze, nie w module cykli: „Przywróć” i synchronizacja przyjmują stare wpisy', () => {
    const { VildaCykleLeczenia: C } = loadBrowserScript('vilda_cykle_leczenia.js', {});
    const punkt = P('p-nowy', 'continue', '2026-09-29', 5, 76, {}, '1,7 mg / tydz.');
    expect(C.sprawdz(PUNKTY, { rodzaj: 'dodaj', punkt }).ok).toBe(true);
  });
});

describe('P-WYLOGUJ-PYTANIE — niedodana wizyta i niezapisana poprawka punktu', () => {
  it('niezapisane są tylko wartości, których nie ma w punktach', async () => {
    const h = await strona(), niezapisane = () => h.pole('obesityMonitorSection').vildaUnsaved();
    expect(niezapisane()).toBe(false);
    h.wpisz({ Weight: '85,5' });
    expect(niezapisane()).toBe(true);
    h.wpisz({ Weight: '' });
    expect(niezapisane()).toBe(false);
    h.wizyta('continue', '');
    expect(h.punkt('2026-10-13').weight).toBe(75.2);
    expect(niezapisane()).toBe(false);
  });

  it('poprawka punktu: wczytany punkt nie jest zmianą, a zmieniona masa albo lek jest, do zapisu lub „Anuluj edycję”', async () => {
    const h = await strona(), niezapisane = () => h.pole('obesityMonitorSection').vildaUnsaved();
    h.edytuj('p-orlistat');
    expect(niezapisane()).toBe(false);
    h.wpisz({ Weight: '71,3' });
    expect(niezapisane()).toBe(true);
    h.anuluj();
    expect(niezapisane()).toBe(false);
    h.edytuj('p-orlistat');
    h.wybierz('wegovy');
    expect(niezapisane()).toBe(true);
    expect(h.zapisz()).toBe(true);
    expect(niezapisane()).toBe(false);
  });
});
