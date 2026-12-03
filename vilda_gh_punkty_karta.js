/* vilda_gh_punkty_karta.js — blok „Punkty leczenia” w sekcji GH Karty pacjenta (VildaGhPunktyKarta, wersja 1).
 *
 * P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA; decyzje właściciela z 2026-12-02 w docs/GH_DO_KARTY_PLAN.md, Etap 4;
 * makieta R1–R8). Blok pokazuje listę punktów leczenia GH (3 najnowsze, „pokaż wszystkie”) i przycisk „Dodaj punkt z tej
 * wizyty”; u pacjenta bez punktów — „Włącz leczenie z tej wizyty”. Okno ma dwa kroki (rodzaj punktu → program, preparat
 * i dawka podawana); Włączenie u pacjenta bez punktów od razu krok z polami. Pomiar (wiek, wzrost, masa, wiek kostny)
 * bierze się z otwartej wizyty (VildaDataImportExport.captureCurrentUserDataReadOnly). Punkt powstaje wyłącznie przez
 * reguły VildaGhPunkty — te same co punkt wsteczny monitora DocPro i panel wiersza na Starcie: sprawdzRodzaj z wiekiem
 * pomiaru → polaZPodawanej('wsteczny') → punkt(noweId()) → zapisz (VildaGhPunktZWiersza.przygotujPunkt). Jeden punkt na
 * miesiąc wieku (decyzja 4). Po zapisie listy aktor tego modułu zapisuje WIZYTĘ (VildaHomeEncounter.save, jak „Zapisz
 * zmiany”) i zostawia w bloku komunikat (decyzja 5).
 *
 * Moduł nie liczy dawek ani wskaźników i nie ma własnych wzorów: teksty dawki — VildaGhDawka.opisDawkiPunktu, opisPola,
 * zakresProgramu; dawka domyślna — VildaGhPunkty.podawanaZPunktu (rata 1). Nie wystawia nazw monitora DocPro.
 * Ładuje go vilda_patient_treatment_ui.js przy pierwszym pokazaniu sekcji GH; listę efektywną (robocza / pokazana) podaje
 * gospodarz w ctx.points(). Style: klasy vpt-ghp-* w vilda_patient_treatment_ui.css (bez stylów wpisanych w elementy).
 *
 * API: renderInto(slot, ctx) → { destroy, isEditing, requestClose }; zamknijOkno(patientId?); model (funkcje czyste dla
 * testów). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-KARTA.
 */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaGhPunktyKarta) return;
  var d = w.document;

  // ---------- teksty i rozstrzygnięcia (jedno miejsce) ----------

  var TEKSTY = Object.freeze({
    tytul: 'Punkty leczenia',
    dodaj: 'Dodaj punkt z tej wizyty',
    dodajKrotko: 'Z tej wizyty',
    wlacz: 'Włącz leczenie z tej wizyty',
    startOpis: 'Pierwszy punkt kursu to „Włączenie leczenia” z pomiarem tej wizyty.',
    najnowsze: 'najnowsze na górze',
    pokazWszystkie: 'pokaż wszystkie',
    pokazMniej: 'pokaż mniej',
    taWizyta: 'ta wizyta',
    kolumny: Object.freeze({ wiek: 'Wiek', rodzaj: 'Rodzaj', dawka: 'Dawka', naKg: 'Dawka na kilogram', pomiar: 'Pomiar' }),
    // Powody nieaktywnego przycisku (tabela stanów, ALGORITHMS.md P-GH-PUNKTY-KARTA).
    brakModulow: 'Aplikacja nie wczytała się w całości. Odśwież stronę.',
    zapisywanie: 'Zapisywanie wizyty…',
    wOknie: 'Punkt dodasz w Karcie pacjenta w Gabinecie.',
    bezWizyty: 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.',
    bezWizytyNowa: 'Punkt z tej wizyty dodasz w rozpoczętej wizycie.',
    bezWizytyStart: 'Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.',
    bezWizytyStartNowa: 'Włączenie leczenia dodasz w rozpoczętej wizycie.',
    zablokowana: 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.',
    starsza: 'Punkt z tej wizyty dodasz w najnowszej albo nowej wizycie.',
    pomiarBrak: 'Uzupełnij wzrost i masę w pomiarze tej wizyty (Analiza).',
    pomiarNiegotowy: 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.',
    zajety: 'Ta wizyta ma już punkt leczenia — poprawisz go w DocPro.',
    linkNowa: 'Nowa wizyta',
    pomiarRozny: 'Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt w DocPro.',
    zamknietoZmiana: 'Formularz punktu zamknięto, bo zmieniła się wizyta. Nic nie zapisano.',
    // Okno.
    oknoTytul: 'Dodaj punkt leczenia',
    krok: function (n) { return 'krok ' + n + ' z 2'; },
    pierwszyPunkt: 'pierwszy punkt kursu',
    zmienRodzaj: 'zmień rodzaj',
    zamknij: 'Zamknij',
    rodzajPunktu: 'Rodzaj punktu',
    pomiarZWizyty: 'Pomiar z tej wizyty: ',
    pomiarKrotko: 'Pomiar: ',
    opisy: Object.freeze({
      continue: 'Ta sama terapia, nowy pomiar i dawka.',
      end: 'Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).',
      start: 'Początek kursu leczenia (także wznowienie po Zakończeniu).'
    }),
    // Wiek kończy się „mies.”, więc bez drugiej kropki (makieta R2).
    kursTrwa: function (wiek) { return 'Niedostępne — kurs trwa od ' + wiek; },
    kursZakonczony: function (wiek) { return 'Niedostępne — kurs zakończono w ' + wiek; },
    niedostepne: 'Niedostępne. ',
    program: 'Program',
    preparat: 'Preparat',
    ostatnio: 'Ostatnio podawana: ',
    wpiszDawke: 'Wpisz dawkę podawaną.',
    innySchemat: 'Wpisz dawkę podawaną. Ostatni punkt ma inny albo nieznany schemat dawki, więc jej nie przenosimy.',
    zakres: function (kod, tekst) { return 'Zakres programu ' + kod + ': ' + tekst; },
    igfWiecej: '+ Wynik IGF‑1 (opcjonalnie)',
    igfMniej: '− Wynik IGF‑1',
    zapiszeszOdRazu: 'Zapiszesz od razu: ',
    trafi: '. Punkt trafi do karty i do tej wizyty.',
    zamykaKurs: 'Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).',
    anuluj: 'Anuluj',
    dalej: 'Dalej',
    wstecz: 'Wstecz',
    zapiszPunkt: 'Zapisz punkt',
    zapiszWlaczenie: 'Zapisz Włączenie',
    potwierdzZamkniecie: 'Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?',
    pomiarZmieniony: 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.',
    // Wynik zapisu wizyty (decyzja 5).
    zapisano: function (nazwa, wiek, dawka) { return 'Zapisano punkt „' + nazwa + '” (' + wiek + (dawka ? ', ' + dawka : '') + ').'; },
    przelicza: ' Wskaźniki przeliczą się po zakończeniu wizyty.',
    przeliczone: ' Wskaźniki przeliczone.',
    bladWizyty: 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Wiersz 6, gdy lista robocza nie ma żadnego punktu wersji pokazanej (np. w DocPro usunięto wszystkie jej punkty);
    // tekst wykonawcy do akceptacji właściciela.
    innaLista: 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz w DocPro albo po „Zakończ wizytę”.'
  });
  // Przykład w polu dawki: dla schematu dobowego jak makieta R3/R6; pozostałe z VildaGhPunktZWiersza.poleDawki.
  var PRZYKLAD_DAWKI = Object.freeze({ dobowy: 'np. 0,6' });
  // Rozstrzygnięcia raty 2 czekające na odpowiedź właściciela (Q1–Q8) — jedna linia na decyzję.
  var DECYZJE = Object.freeze({
    dodawanieWKarcieWOknie: false, // Q1: Karta w oknie — przyciski nieaktywne z powodem TEKSTY.wOknie
    punktWStarszejWizycie: false, // Q2: edycja starszej wizyty — przycisk nieaktywny z powodem TEKSTY.starsza
    programPelnaEtykieta: true, // Q5: pole „Program” z pełną etykietą programu (false: sam kod)
    ostrzezeniePolaDawki: true, // Q6: ostrzeżenie VildaGhDawka.opisPola pod polem dawki
    wiekKostnyWPomiarze: true, // Q7: wiek kostny tej wizyty w linii pomiaru
    ostrzezenieRoznegoPomiaru: true // Q8: ostrzeżenie, gdy punkt „ta wizyta” ma inny wzrost lub masę niż pomiar wizyty
  });
  var KROTKO = Object.freeze({ start: 'Włączenie', continue: 'Kontynuacja', end: 'Zakończenie' });
  var RODZAJE = ['start', 'continue', 'end'];
  var KOLEJNOSC_KROKU1 = ['continue', 'end', 'start'];
  var RANGA_LISTY = { start: 0, end: 1, continue: 2 };
  var LIMIT_GOTOWOSCI_MS = 8000, KROK_AKTORA_MS = 50, ZAPAS_MOSTKA_MS = 350, LIMIT_NAJNOWSZEJ_MS = 5000, PONOWIENIE_POMIARU_MS = 300;
  // Nowy komunikat statusu czeka na SPOKOJ_MS bez przebudowy bloku (najdłużej LIMIT_ODROCZENIA_MS od powstania); komunikat
  // urwany przebudową z fokusem w bloku do URWANIE_MS po dostarczeniu dociera jeszcze raz (urwany); ostrzeżenie pola dawki
  // trafia do regionu ZWLOKA_OSTRZEZENIA_MS po ostatnim znaku (przy wyjściu z pola — od razu).
  var SPOKOJ_MS = 700, LIMIT_ODROCZENIA_MS = 6000, URWANIE_MS = 3000, ZWLOKA_OSTRZEZENIA_MS = 700;
  var TELEFON = '(max-width: 600px)';

  // ---------- zależności (czytane przy wywołaniu) ----------

  function zal() {
    return {
      A: w.VildaGhPunkty, Z: w.VildaGhPunktZWiersza, E: w.VildaGhDawka, D: w.VildaGhProgramyDane,
      G: w.VildaTrajectoryAnalysis
    };
  }
  // Moduły potrzebne blokowi; brak któregokolwiek → stan „brak modułów”.
  function gotoweModuly() {
    var z = zal();
    try {
      return !!(z.A && z.A.wersja === 5 && z.A.gotowe({ dawka: true, kursy: true }).ok && z.Z && z.Z.wersja === 2
        && z.E && typeof z.E.opisDawkiPunktu === 'function' && typeof z.E.zakresProgramu === 'function'
        && z.D && typeof z.D.wersja === 'number' && z.D.wersja >= 1 && Array.isArray(z.D.programy) && z.D.programy.length > 0
        && z.G && typeof z.G.ghKursy === 'function' && w.VildaHomeEncounter && w.VildaDataImportExport && w.VildaVault);
    } catch (e) { return false; }
  }

  // ---------- funkcje czyste (model) ----------

  function obiekty(lista) {
    return Array.isArray(lista) ? lista.filter(function (p) { return Object(p) === p; }) : [];
  }
  function wiekM(p) { return w.VildaGhPunktZWiersza.wiekMiesPunktu(p); }
  function wiekTekstM(m) { return Math.floor(m / 12) + ' l. ' + (m % 12) + ' mies.'; }
  function wiekPunktu(p) { var m = wiekM(p); return m > 0 ? wiekTekstM(m) : '—'; }
  // Wzrost i masa: wartość zapisana, co najmniej jedno miejsce po przecinku, bez zaokrąglania (129 → „129,0”, 26,45 → „26,45”).
  function miara(x) {
    if (x == null || x === '') return null;
    var n = Number(x);
    if (!isFinite(n)) return null;
    var s = String(n);
    if (/^-?\d+$/.test(s)) s += '.0';
    return s.replace('.', ',');
  }
  function lekKrotko(x) { return String(x).replace('.', ','); }
  // „N punkt / punkty / punktów leczenia” — ta sama odmiana co nagłówek sekcji GH (pointsLabel w vilda_patient_treatment_ui.js).
  function punktyLeczenia(n) {
    var t = n % 100, j = n % 10;
    return n + (n === 1 ? ' punkt' : j >= 2 && j <= 4 && (t < 12 || t > 14) ? ' punkty' : ' punktów') + ' leczenia';
  }
  // Liczba z jednostką w komórce listy w jednej linii („149,0 cm”, „0,9 mg/d”); wiersz łamie się tylko przy „ · ”. Sam widok.
  function bezLamania(tekst) { return String(tekst).replace(/(\d) (?=[^\s\d·—])/g, '$1 '); }
  function leczony(lista) {
    return obiekty(lista).some(function (p) { return RODZAJE.indexOf(p.type) >= 0; });
  }

  // Kolejność listy: wiek malejąco; przy równym wieku Włączenie, Zakończenie, Kontynuacja, inne; punkty bez wieku na
  // końcu; dalej kolejność na liście. Wpisy niebędące obiektem są pomijane (ostrzeżenie uszkodzonych wpisów osobno).
  function porzadek(lista) {
    return (Array.isArray(lista) ? lista : []).map(function (p, i) { return { p: p, i: i }; })
      .filter(function (x) { return Object(x.p) === x.p; })
      .map(function (x) { x.m = wiekM(x.p); x.r = Object.prototype.hasOwnProperty.call(RANGA_LISTY, x.p.type) ? RANGA_LISTY[x.p.type] : 3; return x; })
      .sort(function (a, b) { return (b.m > 0) - (a.m > 0) || b.m - a.m || a.r - b.r || a.i - b.i; })
      .map(function (x) { return x.p; });
  }

  function wierszListy(p) {
    var opis = w.VildaGhDawka.opisDawkiPunktu(p);
    var wzrost = miara(p.height), masa = miara(p.weight);
    var pomiar = wzrost == null && masa == null ? '—' : (wzrost == null ? '—' : wzrost + ' cm') + ' · ' + (masa == null ? '—' : masa + ' kg');
    return { id: p.id == null ? '' : String(p.id), wiek: wiekPunktu(p), wiekM: wiekM(p), rodzaj: KROTKO[p.type] || '—',
      dawka: opis.dawka, naKg: opis.naKg, pomiar: pomiar };
  }

  // Rodzaje w kroku 1 dla wieku pomiaru wizyty: reguła kursów VildaGhPunkty.sprawdzRodzaj (bez nowych reguł). Powód
  // nieaktywnego rodzaju według stanu ostatniego kursu (ghKursy), nie według kodu odmowy (kod zależy od wieku).
  function rodzajeKroku1(lista, wiekMies) {
    var z = zal(), L = obiekty(lista);
    var kursy = z.G.ghKursy(L), ost = kursy.length ? kursy[kursy.length - 1] : null;
    var wynik = { kolejnosc: KOLEJNOSC_KROKU1.slice() };
    KOLEJNOSC_KROKU1.forEach(function (t) {
      var r = z.A.sprawdzRodzaj(L, t, { wiekM: wiekMies });
      var opis;
      if (r.ok) opis = TEKSTY.opisy[t];
      else if (t === 'start' && ost && ost.b == null && ost.wlaczenie) opis = TEKSTY.kursTrwa(wiekPunktu(ost.wlaczenie));
      else if (t !== 'start' && ost && ost.b != null) opis = TEKSTY.kursZakonczony(wiekTekstM(ost.b));
      else opis = TEKSTY.niedostepne + r.komunikat;
      wynik[t] = { ok: !!r.ok, opis: opis, komunikat: r.ok ? null : r.komunikat };
    });
    // Domyślnie Kontynuacja (decyzja 3); inaczej rodzaj proponowany przez API, gdy przechodzi; inaczej Włączenie, Zakończenie.
    var api = z.A.dostepneRodzaje(L).domyslny;
    wynik.domyslny = wynik.continue.ok ? 'continue' : (wynik[api] && wynik[api].ok ? api
      : ['start', 'end'].filter(function (t) { return wynik[t].ok; })[0] || null);
    return wynik;
  }

  // Ostatni punkt kursu: najstarszy wiek, przy remisie późniejszy na liście (VildaGhPunktZWiersza.ostatniPunkt).
  function ostatniKursu(L, kurs) {
    return kurs ? w.VildaGhPunktZWiersza.ostatniPunkt(L.filter(function (p) { return kurs.punkty.indexOf(p) >= 0; })) : null;
  }
  // Wartości domyślne pól kroku 2. Kontynuacja i Zakończenie: program i preparat ostatniego punktu bieżącego kursu,
  // dawka = VildaGhPunkty.podawanaZPunktu (null — pole puste, gdy schematu nie da się przenieść). Włączenie: dawka pusta
  // (decyzja 3); przy wznowieniu program i preparat ostatniego punktu poprzedniego kursu, u pacjenta bez punktów —
  // pierwszy program z danych i jego preparat domyślny.
  function domyslneFormularza(lista, typ) {
    var z = zal(), L = obiekty(lista), P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var kursy = z.G.ghKursy(L), ost = kursy.length ? kursy[kursy.length - 1] : null;
    var ostatni = ostatniKursu(L, ost);
    var prog = ostatni && P.some(function (x) { return x.kod === ostatni.program; }) ? ostatni.program : (P[0] ? P[0].kod : '');
    var dane = P.filter(function (x) { return x.kod === prog; })[0] || null;
    var leki = z.Z.preparatyProgramu(z.D, prog);
    var preparat = ostatni && leki.indexOf(ostatni.drug) >= 0 ? ostatni.drug
      : (dane && leki.indexOf(dane.preparatDomyslny) >= 0 ? dane.preparatDomyslny : (leki[0] || ''));
    var podawana = typ === 'start' || !ostatni ? null : z.A.podawanaZPunktu(ostatni, preparat);
    return { program: prog, preparat: preparat, podawana: podawana, ostatni: typ === 'start' ? null : ostatni,
      powodPustej: typ !== 'start' && ostatni && podawana == null ? TEKSTY.innySchemat : null };
  }

  // Pomiar wizyty ze zrzutu formularza (captureCurrentUserDataReadOnly): wiek, wzrost, masa i wiek kostny TEJ wizyty
  // (VildaBoneAge.currentYearsFor — badanie z miesiąca wieku pomiaru, P-WIEK-KOSTNY-WIZYTA).
  function pomiarZSnapshotu(snap) {
    var u = snap && snap.user || {};
    var lata = Number(u.age), mies = Number(u.ageMonths) || 0;
    var wiek = isFinite(lata) ? Math.round(lata * 12 + mies) : null;
    var bk = null;
    try {
      var B = w.VildaBoneAge;
      if (wiek != null && B && typeof B.currentYearsFor === 'function') bk = B.currentYearsFor(snap.advanced || null, wiek);
    } catch (e) { bk = null; }
    var pm = w.VildaGhPunktZWiersza.pomiarWiersza({ lata: u.age, miesiace: u.ageMonths || 0, wzrost: u.height, masa: u.weight,
      wiekKostny: bk == null ? '' : bk });
    pm.gotowy = true;
    return pm;
  }
  function kluczPomiaru(pm) { return w.VildaGhPunktZWiersza.kluczPomiaru(pm); }

  // Stan bloku — pierwszy spełniony wiersz wygrywa (tabela w ALGORITHMS.md, P-GH-PUNKTY-KARTA). we: { gotowe, lista,
  // zrodlo, niespojna (false, true albo 'bez-wspolnego'), prezentacja, wiazanie, tryb, snapshotId, najnowsza (undefined: nieznana, 'blad'), pomiar,
  // zapisywanie, zajeta (wizyta w trakcie zapisu albo wczytania), akcje, pokazanaNajnowsza }.
  function stanDzialan(we) {
    var z = zal(), L = we.lista, A = z.A;
    var start = !leczony(L);
    var wynik = { wiersz: 0, rodzaj: start ? 'start' : 'lista', aktywny: false, powod: null, linki: [], oczekiwanie: false,
      zapisywanie: false, uszkodzone: 0, zajety: false };
    function stop(wiersz, powod) { wynik.wiersz = wiersz; wynik.powod = powod || null; return wynik; }
    if (!we.gotowe) return stop(1, TEKSTY.brakModulow);
    var n = A.uszkodzone(L).length;
    if (n) { wynik.uszkodzone = n; return stop(2, A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa); }
    if (we.zapisywanie) { wynik.zapisywanie = true; return stop(3, null); }
    if (we.prezentacja !== 'gabinet' && !DECYZJE.dodawanieWKarcieWOknie) return stop(4, TEKSTY.wOknie);
    // Wizyta chwilowo zajęta (np. „Zapisz zmiany” w nagłówku): wiązanie jest wtedy zablokowane — to oczekiwanie, nie wiersz 6.
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) { wynik.oczekiwanie = true; return stop(7, null); }
    if (!we.wiazanie) {
      var akcje = we.akcje || {}, edycja = !!(akcje.edit && akcje.edit.enabled && we.pokazanaNajnowsza);
      if (akcje.start && akcje.start.enabled) wynik.linki.push({ akcja: 'gh-visit-start', tekst: TEKSTY.linkNowa });
      if (edycja) wynik.linki.push({ akcja: 'gh-visit-edit', tekst: akcje.edit.label });
      return stop(5, start ? (edycja ? TEKSTY.bezWizytyStart : TEKSTY.bezWizytyStartNowa) : (edycja ? TEKSTY.bezWizyty : TEKSTY.bezWizytyNowa));
    }
    if (we.wiazanie.blocked || we.niespojna || we.zrodlo !== 'wizyta') {
      return stop(6, we.wiazanie.message || (we.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana));
    }
    if (we.tryb === 'edit') {
      if (we.najnowsza === undefined) { wynik.oczekiwanie = true; return stop(7, null); }
      if (we.najnowsza === 'blad') return stop(6, TEKSTY.zablokowana);
      if (we.najnowsza !== we.snapshotId && !DECYZJE.punktWStarszejWizycie) return stop(8, TEKSTY.starsza);
    }
    var pm = we.pomiar;
    if (!pm || !pm.gotowy) return stop(9, TEKSTY.pomiarNiegotowy);
    if (!pm.kompletny) return stop(9, TEKSTY.pomiarBrak);
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) { wynik.zajety = true; return stop(10, TEKSTY.zajety); }
    var r = rodzajeKroku1(L, pm.wiekMies);
    if (!RODZAJE.some(function (t) { return r[t].ok; })) return stop(11, z.Z.TEKSTY.przerwa);
    wynik.aktywny = true;
    return stop(start ? 12 : 13, null);
  }

  function komunikatPoZapisie(punkt, tryb, ok) {
    if (!ok) return { stan: 'blad', tekst: TEKSTY.bladWizyty };
    var dawka = w.VildaGhDawka.opisDawkiPunktu(punkt).dawka;
    return { stan: 'ok', tekst: TEKSTY.zapisano(w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[punkt.type] || 'punkt', wiekPunktu(punkt),
      dawka && dawka !== '—' ? dawka : '') + (tryb === 'new' ? TEKSTY.przelicza : TEKSTY.przeliczone) };
  }

  // Punkt „ta wizyta” (miesiąc wieku pomiaru) z innym wzrostem lub masą niż pomiar wizyty (Q8).
  function rozniSiePomiarem(lista, pm) {
    if (!pm || !pm.kompletny) return false;
    return obiekty(lista).some(function (p) {
      return wiekM(p) === pm.wiekMies && (Number(p.height) !== pm.wzrost || Number(p.weight) !== pm.masa);
    });
  }

  // ---------- stan modułu ----------

  var bloki = new Set();
  var pokazWszystkie = new Map(); // pacjent → true
  // Komunikaty statusu bloku: { tekst, dostarczono, dostarczonoO, ponowione, od, utworzono, przewijaj, odRazu }. „dostarczono”
  // = tekst dotarł do czytnika — fokusem na statusie z tym tekstem albo wpisem do regionu status (alert), który czytnik słyszy
  // (slyszalny); „dostarczonoO” = kiedy. Kolejne przebudowy pokazują tekst bez ponownego ogłoszenia; wyjątek — komunikat
  // urwany zaraz po dostarczeniu (urwany, „ponowione”: najwyżej raz). „od” = początek działania (klik „Zapisz punkt”),
  // „utworzono” = powstanie komunikatu, „przewijaj” = komunikat zapisu (wolno przewinąć do niego, dopóki użytkownik po „od”
  // nic nie zrobił), „odRazu” = bez czekania na koniec przebudów (postęp zapisu: odpowiedź na kliknięcie).
  var wyniki = new Map(); // 'pacjent|wizyta' → { K, stan, tekst, dostarczono, od, utworzono, przewijaj } (wynik zapisu wizyty)
  var uwagi = new Map(); // pacjent → komunikat (formularz zamknięty przez zmianę wizyty)
  var przebudowy = new Map(); // pacjent → czas ostatniej przebudowy bloku (gospodarz, przebudowa z fokusem, zapis wizyty)
  var ostatnieDzialanie = 0; // czas ostatniego klawisza, wskazania, kółka albo przesunięcia palcem użytkownika
  var najnowsze = new Map(); // klucz wersji → { stan: 'czeka'|'ok'|'blad', wartosc }
  var aktorzy = new Map(); // 'pacjent|wizyta' → aktor zapisu wizyty (z komunikatem „Zapisywanie wizyty…”)
  var okno = null; // jedyne otwarte okno
  // Fokus w bloku przeżywa przebudowę Karty i chwilową nieaktywność przycisku: { pid, akcja (data-treatment-action albo
  // null — status lub nagłówek bloku), do (czas) }. Znika po 20 s, gdy fokus wróci na przycisk, gdy gospodarz sam przywróci
  // fokus w nowym bloku, i przy działaniu użytkownika poza blokiem i oknem (focusin, pointerdown, keydown, wheel, touchmove)
  // albo poza dokumentem (blur okna: fokus w powłoce app.html albo innej ramce; nie gdy całe okno przeglądarki jest w tle).
  var pamiecFokusu = null;
  var PAMIEC_FOKUSU_MS = 20000;
  var serial = 0;
  var obserwowaneSejfy = new WeakSet();

  function pacjentKarty() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (e) { return null; }
  }
  function kluczWizyty(pid, visitId) { return String(pid) + '|' + String(visitId); }
  function stanWizyty(pid) {
    try { return w.VildaHomeEncounter.state(pid); } catch (e) { return { mode: 'browse', visitId: null, busy: true }; }
  }
  // Fokus w tym dokumencie. W powłoce app.html fokus bywa poza ramką (nagłówek, menu, wyszukiwarka) — wtedy activeElement
  // ramki to <body> albo ostatni element ramki, ale fokus należy do użytkownika w powłoce: blok go nie zabiera. Inaczej,
  // gdy całe okno przeglądarki jest w tle (inne okno na wierzchu, strona zostaje widoczna), a fokus był w tym dokumencie
  // (oknoWTle; dokument szczytowy też bez fokusu): blok zachowuje się jak przy fokusie w dokumencie — fokus ustawiony
  // w tle przeglądarka oddaje po powrocie do okna.
  var oknoWTle = false;
  function szczytMaFokus() {
    try { var t = w.top.document; return typeof t.hasFocus !== 'function' || t.hasFocus(); } catch (e) { return true; }
  }
  function maFokus() {
    try { if (typeof d.hasFocus !== 'function' || d.hasFocus()) return true; } catch (e) { return true; }
    return oknoWTle && !szczytMaFokus();
  }
  function nigdzie() {
    var a = d.activeElement;
    return maFokus() && (!a || a === d.body || a === d.documentElement || !a.isConnected);
  }
  function zapamietajFokus(pid, akcja) {
    pamiecFokusu = { pid: pid, akcja: akcja || (pamiecFokusu && pamiecFokusu.pid === pid ? pamiecFokusu.akcja : null),
      do: Date.now() + PAMIEC_FOKUSU_MS };
  }
  function fokusDla(pid) {
    if (!pamiecFokusu || pamiecFokusu.pid !== pid || Date.now() > pamiecFokusu.do) return null;
    return pamiecFokusu;
  }
  function telefon() {
    try { return !!(w.matchMedia && w.matchMedia(TELEFON).matches); } catch (e) { return false; }
  }
  // Element w widoku (najbliższa krawędź; marginesy przewijania w CSS omijają pasek, dolne menu i dymek zapisu powłoki).
  // Silnik bez wartości 'instant' odrzuca słownik (TypeError) — wtedy wariant domyślny.
  function widoczny(x) {
    try { x.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    catch (e) { try { x.scrollIntoView({ block: 'nearest' }); } catch (e2) { /* element zniknął */ } }
  }
  // Przebudowa bloku pacjenta (nowy blok, zniszczenie, przebudowa z fokusem w bloku, zapis wizyty, po którym gospodarz
  // przebudowuje Kartę): fokus albo ogłoszenie tuż po niej przerwałaby kolejna przebudowa z tej samej serii.
  function przebudowano(pid) { przebudowy.set(pid, Date.now()); }
  function spokojDo(pid) { var t = przebudowy.get(pid); return t ? t + SPOKOJ_MS : 0; }
  function dzialalPo(t) { return ostatnieDzialanie > t; }
  // Przewinięcie do komunikatu zapisu — tylko gdy użytkownik od kliknięcia „Zapisz punkt” niczego nie zrobił (nie przewinął,
  // nie kliknął, nie nacisnął klawisza): jego własne przewinięcie wygrywa.
  function mozePrzewinac(k) { return !!(k && k.przewijaj && !dzialalPo(k.od)); }
  function dostarczony(k) { k.dostarczono = true; k.dostarczonoO = Date.now(); }
  // Przebudowa z fokusem w bloku (gospodarz przebudowuje Kartę albo blok zmienia treść) przenosi fokus do nowego bloku,
  // a czytnik urywa wtedy komunikat dostarczony przed chwilą — na wolniejszym urządzeniu przerwy w serii przebudów po zapisie
  // wizyty bywają dłuższe niż SPOKOJ_MS. Taki komunikat dociera jeszcze raz, po kolejnym okresie spokoju; najwyżej raz,
  // nie „Zapisywanie wizyty…” i nie po działaniu użytkownika (sam przeszedł dalej).
  function urwany(k) {
    if (!k || k.odRazu || !k.dostarczono || k.ponowione || Date.now() - k.dostarczonoO > URWANIE_MS || dzialalPo(k.dostarczonoO)) return false;
    k.dostarczono = false; k.ponowione = true; k.utworzono = Date.now();
    return true;
  }
  // Działanie użytkownika po urwaniu (urwany ustawia „utworzono” na chwilę urwania) kończy ponowienie bez ogłoszenia:
  // użytkownik sam przeszedł dalej. Tekst zostaje w statusie.
  function ponowienieZbedne(k) {
    if (!k || !k.ponowione || k.dostarczono || !dzialalPo(k.utworzono)) return false;
    dostarczony(k);
    return true;
  }
  function komunikatNowy(tekst, od, przewijaj) {
    var teraz = Date.now();
    return { tekst: tekst, dostarczono: false, od: od == null ? teraz : od, utworzono: teraz, przewijaj: !!przewijaj };
  }
  function nastepnaKlatka(f) { return (w.requestAnimationFrame || function (g) { return w.setTimeout(g, 16); })(f); }

  // ---------- elementy DOM ----------

  function el(tag, klasa, tekst) {
    var e = d.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = String(tekst);
    return e;
  }
  var IKONY = { ok: ['m5 12 5 5 9-10'], info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
    x: ['M18 6 6 18', 'M6 6l12 12'] };
  function ikona(nazwa) {
    var ns = 'http://www.w3.org/2000/svg', s = d.createElementNS(ns, 'svg');
    [['aria-hidden', 'true'], ['focusable', 'false'], ['width', 20], ['height', 20], ['viewBox', '0 0 24 24'], ['fill', 'none'],
      ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]
      .forEach(function (a) { s.setAttribute(a[0], String(a[1])); });
    IKONY[nazwa].forEach(function (p) { var l = d.createElementNS(ns, 'path'); l.setAttribute('d', p); s.appendChild(l); });
    return s;
  }
  function przycisk(klasa, tekst, akcja, krotki) {
    var b = el('button', klasa);
    b.type = 'button';
    if (akcja) b.dataset.treatmentAction = akcja;
    if (krotki) { b.append(el('span', 'vpt-ghp-long', tekst), el('span', 'vpt-ghp-short', krotki)); b.setAttribute('aria-label', tekst); }
    else b.textContent = tekst;
    return b;
  }
  function wpiszStatus(status, tekst, blad) {
    status.replaceChildren(ikona(blad ? 'info' : 'ok'), el('span', '', tekst));
  }
  // Fokus zapasowy bloku (przycisk nieaktywny albo fokus był na statusie lub nagłówku): status z komunikatem, który jeszcze
  // nie dotarł do czytnika i już nie czeka (c.odroczony); inaczej krótki, neutralny nagłówek bloku — ten sam tekst nie jest
  // czytany drugi raz (WCAG 2.4.3, 4.1.3). Wynik zapisu wizyty przy pierwszym pokazaniu przewija się do widoku, jeśli
  // użytkownik od „Zapisz punkt” niczego nie zrobił.
  function fokusZapasowy(c) {
    var k = c.komunikat, s = c.status;
    var x = s && s.isConnected && k && !k.dostarczono && !c.odroczony && s.textContent ? s
      : (c.root ? c.root.querySelector('[data-gh-points-focus]') : null);
    if (!x || !x.isConnected) return false;
    x.focus({ preventScroll: true });
    if (d.activeElement !== x) return false;
    if (x === s) { dostarczony(k); if (k.K && mozePrzewinac(k)) widoczny(s); }
    return true;
  }
  // Okno modalne Karty nad blokiem (inne niż status): blok jest pod nim bezwładny i poza drzewem dostępności — fokus na
  // status się nie uda, a wpisu do regionu czytnik nie usłyszy. Silnik bez :modal — jak bez okna.
  function modalNad(s) {
    var m;
    try { m = d.querySelector('dialog:modal'); } catch (e) { m = null; }
    return m && !m.contains(s) ? m : null;
  }
  // Regionów okna przeglądarki bez fokusu (inne okno na wierzchu) czytnik nie ogłasza — wpis nie jest dostarczeniem.
  function slyszalny(s) { return s.isConnected && s.getClientRects().length > 0 && !modalNad(s) && szczytMaFokus(); }
  function rozlaczWidok(c) {
    if (!c.widok) return;
    try { c.widok.disconnect(); } catch (e) { /* obserwator już odłączony */ }
    c.widok = null;
  }
  // Komunikat przez region statusu (rola status albo alert); fokus się nie rusza. Pusty region, tekst w następnej klatce —
  // czytnik ogłasza zmianę. Status, którego czytnik nie usłyszy (ukryta zakładka Karty, Karta jeszcze poza dokumentem,
  // okno modalne nad blokiem, okno przeglądarki w tle): tekst stoi, a wpis powtarza się, gdy status się pokaże
  // (czekajNaWidok).
  function oglos(c, s, k, blad) {
    rozlaczWidok(c);
    if (ponowienieZbedne(k)) return;
    s.replaceChildren();
    nastepnaKlatka(function () {
      if (c.zniszczony || c.status !== s || k.dostarczono) return;
      wpiszStatus(s, k.tekst, blad);
      if (slyszalny(s)) dostarczony(k); else czekajNaWidok(c, s, k, blad);
    });
  }
  // Czekanie na status słyszalny: pierwszy niezerowy rozmiar (ResizeObserver; także wstawienie Karty do dokumentu) — wtedy
  // oglos od nowa; albo zamknięcie okna modalnego ('close'). Po zamknięciu okna gospodarz oddaje fokus i przerysowuje Kartę,
  // więc to liczy się jak przebudowa: komunikat dociera zwykłą drogą po okresie spokoju (rysuj). Widoczny status w oknie
  // przeglądarki w tle — oglos od nowa po powrocie fokusu do okna (zdarzenie 'focus' tej ramki albo dokumentu
  // szczytowego). Rozłącza je przebudowa i zniszczenie bloku.
  function czekajNaWidok(c, s, k, blad) {
    rozlaczWidok(c);
    var m = s.isConnected ? modalNad(s) : null, tlo = !m && s.isConnected && s.getClientRects().length > 0 && !szczytMaFokus();
    var sledz = null;
    function sprawdz() {
      if (c.widok !== sledz) return;
      if (c.zniszczony || c.status !== s || k.dostarczono) { rozlaczWidok(c); return; }
      if (m) { rozlaczWidok(c); k.utworzono = Date.now(); przebudowano(c.ctx.patientId); rysuj(c); }
      else if (tlo ? szczytMaFokus() : s.getClientRects().length) oglos(c, s, k, blad);
    }
    if (m || tlo) {
      var koniec = new w.AbortController();
      if (m) m.addEventListener('close', sprawdz, { signal: koniec.signal });
      else [w, w.top].forEach(function (x) {
        try { x.addEventListener('focus', sprawdz, { capture: true, signal: koniec.signal }); } catch (e) { /* inne źródło */ }
      });
      sledz = { disconnect: function () { koniec.abort(); } };
    } else if (typeof w.ResizeObserver === 'function') {
      sledz = new w.ResizeObserver(sprawdz);
      sledz.observe(s);
    }
    c.widok = sledz;
  }

  // ---------- blok ----------

  function zbierz(c) {
    var ctx = c.ctx, pid = ctx.patientId;
    var eff = ctx.points() || { lista: [], zrodlo: 'pokazana', niespojna: false };
    var st = stanWizyty(pid);
    var b;
    try { b = ctx.captureVisitBinding(pid) || null; } catch (e) { b = { blocked: true }; }
    // Lista robocza bez wspólnego punktu z wersją pokazaną (gospodarz: niespojna 'bez-wspolnego') — własny powód, bo
    // ponowne otwarcie formularza tego nie zmienia; inne niezgodności — „Otwórz formularz ponownie.”.
    if (b && !b.blocked && (eff.zrodlo !== 'wizyta' || !b.visitContext)) {
      b = { blocked: true, message: eff.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana };
    }
    var we = { gotowe: gotoweModuly(), lista: eff.lista || [], zrodlo: eff.zrodlo, niespojna: eff.niespojna || false,
      prezentacja: ctx.presentation, wiazanie: b, tryb: st.mode, snapshotId: st.snapshotId, stanWizyty: st,
      zapisywanie: !!(st.visitId && aktorzy.has(kluczWizyty(pid, st.visitId))), zajeta: !!st.busy, pomiar: null, najnowsza: undefined,
      akcje: null, pokazanaNajnowsza: false };
    if (!we.gotowe) return we;
    if (b && !b.blocked) {
      we.pomiar = pomiarWizyty(b.visitContext.visitId);
      if (st.mode === 'edit') we.najnowsza = najnowsza(c, st);
    } else if (!b && ctx.presentation === 'gabinet') {
      try { we.akcje = w.VildaHomeGabinet && typeof w.VildaHomeGabinet.visitActions === 'function' ? w.VildaHomeGabinet.visitActions(pid) : null; }
      catch (e) { we.akcje = null; }
      if (we.akcje && we.akcje.edit && we.akcje.edit.enabled && st.mode === 'browse' && st.snapshotId) {
        var n = najnowsza(c, st);
        we.pokazanaNajnowsza = n !== undefined && n !== 'blad' && n === st.snapshotId;
      }
    }
    return we;
  }

  // Pomiar otwartej wizyty — tylko gdy formularz jest gotowy i należy do tej wizyty; inaczej { gotowy: false }.
  function pomiarWizyty(visitId) {
    try {
      var X = w.VildaDataImportExport;
      if (!X || typeof X.getSaveReadiness !== 'function' || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return { gotowy: false };
      if (w.VildaDobAge && typeof w.VildaDobAge.restorePending === 'function' && w.VildaDobAge.restorePending()) return { gotowy: false };
      var snap = X.captureCurrentUserDataReadOnly();
      if (!snap || !snap.visit || snap.visit.visitId !== visitId) return { gotowy: false };
      return pomiarZSnapshotu(snap);
    } catch (e) { return { gotowy: false }; }
  }

  // „Najnowsza wizyta” pacjenta (VildaHomeVisitComparisonModel.latest na getPatientVisits) — asynchronicznie, z pamięcią
  // per wersja wizyty; po odczycie przerysowanie bloku (strażnik ctx.isCurrent i tej samej wersji).
  function najnowsza(c, st) {
    var pid = c.ctx.patientId, k = [pid, st.visitId, st.snapshotId, st.revision, st.mode].join('|'), wpis = najnowsze.get(k);
    if (wpis) return wpis.stan === 'ok' ? wpis.wartosc : (wpis.stan === 'blad' ? 'blad' : undefined);
    wpis = { stan: 'czeka', wartosc: undefined };
    najnowsze.set(k, wpis);
    // Limit czasu daje stan „błąd”, ale spóźniony odczyt nadal go poprawia (wynik odczytu jest ostateczny).
    var skonczono = false;
    function koniec(stan, wartosc, ostateczny) {
      if (skonczono) return; if (ostateczny) skonczono = true;
      if (najnowsze.get(k) !== wpis || wpis.stan === stan && wpis.wartosc === wartosc) return;
      wpis.stan = stan; wpis.wartosc = wartosc;
      bloki.forEach(function (x) { if (x.ctx.patientId === pid && x.ctx.isCurrent()) rysuj(x); });
    }
    w.setTimeout(function () { koniec('blad', undefined, false); }, LIMIT_NAJNOWSZEJ_MS);
    Promise.resolve().then(function () { return w.VildaVault.getPatientVisits(pid); }).then(function (rows) {
      var M = w.VildaHomeVisitComparisonModel, row = M && Array.isArray(rows) ? M.latest(pid, rows) : null;
      koniec('ok', row && row.snapshotId || null, true);
    }, function () { koniec('blad', undefined, true); });
    return undefined;
  }

  function wynikDlaBloku(pid, st) {
    var wynik = null;
    wyniki.forEach(function (x, k) {
      if (x.K.pid !== pid) return;
      if (st.visitId && k === kluczWizyty(pid, st.visitId) && x.K.mode === st.mode) wynik = x;
      else wyniki.delete(k);
    });
    return wynik;
  }

  function rysuj(c) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var ctx = c.ctx, pid = ctx.patientId, we = zbierz(c), stan = stanDzialan(we);
    var aktywny = d.activeElement, mialFokus = maFokus() && !!(aktywny && c.slot.contains(aktywny));
    var akcjaFokusu = mialFokus && aktywny.dataset ? aktywny.dataset.treatmentAction || null : null;
    var fokusNaStatusie = mialFokus && !akcjaFokusu;
    // Fokus poprzedniego bloku tego pacjenta (przebudowa Karty) albo przycisku, który był chwilowo nieaktywny.
    var pamiec = fokusDla(pid), zPamieci = false;
    if (pamiec && (fokusNaStatusie || !mialFokus && nigdzie())) { akcjaFokusu = pamiec.akcja; fokusNaStatusie = !pamiec.akcja; zPamieci = !mialFokus; }
    var root = el('div', 'vpt-ghp'), n = c.id, whyId = 'vptGhpWhy-' + n, tableId = 'vptGhpList-' + n, titleId = 'vptGhpTitle-' + n;
    var roboczy = we.zrodlo === 'wizyta' && !we.niespojna;
    root.dataset.ghPoints = stan.rodzaj === 'start' ? (roboczy ? 'nieleczony' : 'nieleczony-odczyt') : (roboczy ? 'wizyta' : 'odczyt');
    root.dataset.ghPointsState = String(stan.wiersz);
    var glowny;
    if (stan.rodzaj === 'start') {
      var poczatek = el('div', 'vpt-ghp-start'), opisStartu = el('p', '', TEKSTY.startOpis);
      opisStartu.tabIndex = -1; opisStartu.dataset.ghPointsFocus = '';
      poczatek.appendChild(opisStartu);
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.wlacz, 'gh-start');
      poczatek.appendChild(glowny);
      root.appendChild(poczatek);
    } else {
      var head = el('div', 'vpt-ghp-head'), h = el('h5', 'vpt-ghp-title', TEKSTY.tytul);
      h.id = titleId; h.tabIndex = -1; h.dataset.ghPointsFocus = '';
      var lista = we.gotowe ? porzadek(we.lista) : obiekty(we.lista), ile = lista.length, wszystkie = pokazWszystkie.get(pid) === true;
      var meta = el('p', 'vpt-meta vpt-ghp-meta');
      meta.appendChild(el('span', 'vpt-ghp-long', ile + ' · ' + TEKSTY.najnowsze + (ile > 3 ? ' · ' : '')));
      if (ile > 3) {
        var all = el('button', 'vpt-ghp-link');
        all.type = 'button'; all.dataset.treatmentAction = 'gh-show-all';
        all.setAttribute('aria-expanded', wszystkie ? 'true' : 'false'); all.setAttribute('aria-controls', tableId);
        all.setAttribute('aria-label', wszystkie ? 'Pokaż mniej punktów leczenia' : 'Pokaż wszystkie ' + punktyLeczenia(ile));
        all.append(el('span', 'vpt-ghp-long', wszystkie ? TEKSTY.pokazMniej : TEKSTY.pokazWszystkie),
          el('span', 'vpt-ghp-short', wszystkie ? TEKSTY.pokazMniej : 'wszystkie ' + ile));
        all.addEventListener('click', function () {
          if (!ctx.isCurrent()) return;
          if (pokazWszystkie.get(pid) === true) pokazWszystkie.delete(pid); else pokazWszystkie.set(pid, true);
          rysuj(c);
        }, { signal: c.abort.signal });
        meta.appendChild(all);
      }
      var akcje = el('div', 'vpt-ghp-actions');
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.dodaj, 'gh-add-visit', TEKSTY.dodajKrotko);
      akcje.appendChild(glowny);
      head.append(h, meta, akcje);
      root.appendChild(head);
    }
    glowny.setAttribute('aria-haspopup', 'dialog');
    glowny.disabled = !stan.aktywny;
    if (stan.oczekiwanie) glowny.setAttribute('aria-busy', 'true');
    glowny.addEventListener('click', function () { otworzZBloku(c, stan.rodzaj === 'start' ? 'start' : 'lista', glowny); }, { signal: c.abort.signal });

    // Status: zapis w toku, wynik zapisu wizyty albo informacja o zamkniętym formularzu (rola niżej).
    var status = el('p', 'vpt-ghp-status');
    status.tabIndex = -1; status.dataset.ghPointsStatus = '';
    var st = we.stanWizyty, wynik = stan.zapisywanie ? null : wynikDlaBloku(pid, st), komunikat = null;
    if (stan.zapisywanie) { var aktor = aktorzy.get(kluczWizyty(pid, st.visitId)); komunikat = aktor ? aktor.komunikat : null; }
    else komunikat = wynik || uwagi.get(pid) || null;
    var tekstStatusu = komunikat ? komunikat.tekst : '', blad = !!wynik && wynik.stan === 'blad';
    if (blad) status.classList.add('is-error');
    if (stan.rodzaj === 'lista' || tekstStatusu) root.appendChild(status);

    if (stan.powod) {
      // Opis przycisku = sam powód (bez nazw linków wizyty).
      var nota = el('div', 'vpt-ghp-note'), powod = el('span', '', stan.powod);
      powod.id = whyId;
      nota.append(ikona('info'), powod);
      stan.linki.forEach(function (l) {
        var link = el('button', 'vpt-ghp-link', l.tekst);
        link.type = 'button'; link.dataset.treatmentAction = l.akcja;
        link.addEventListener('click', function () { akcjaWizyty(c, l.akcja === 'gh-visit-edit' ? 'edit' : 'start'); }, { signal: c.abort.signal });
        nota.appendChild(link);
      });
      glowny.setAttribute('aria-describedby', whyId);
      if (stan.rodzaj === 'start') root.appendChild(nota);
      else root.insertBefore(nota, status.nextSibling);
    }
    if (stan.rodzaj === 'lista') {
      var A = w.VildaGhPunkty;
      if (stan.uszkodzone) root.appendChild(el('p', 'vpt-ghp-warn', A.komunikatyUszkodzonych(stan.uszkodzone).ostrzezenie));
      var pm = roboczy && we.pomiar && we.pomiar.kompletny ? we.pomiar : null;
      if (DECYZJE.ostrzezenieRoznegoPomiaru && roboczy && rozniSiePomiarem(we.lista, pm)) {
        var rozny = el('p', 'vpt-ghp-warn', TEKSTY.pomiarRozny);
        rozny.dataset.ghPointsMeasureDiffers = '';
        root.appendChild(rozny);
      }
      if (we.gotowe) root.appendChild(tabela(lista, wszystkie, pm, tableId, titleId));
    }

    // Nowy komunikat czeka, aż blok przestanie się przebudowywać (SPOKOJ_MS bez przebudowy pacjenta) i wyjdzie ze stanu
    // przejściowego (oczekiwanie w wierszu 7, pomiar niegotowy w wierszu 9 — zmieni się sam za chwilę): fokus albo ogłoszenie
    // przerwałaby kolejna przebudowa i czytnik urwałby zdanie po 1–2 słowach. Tekst stoi w statusie, fokus — na nagłówku.
    // Najdłużej LIMIT_ODROCZENIA_MS od powstania komunikatu. Krótki „Zapisywanie wizyty…” (odRazu) — od razu po kliknięciu.
    // Komunikat urwany, a po urwaniu użytkownik zadziałał — bez ponowienia (ponowienieZbedne).
    ponowienieZbedne(komunikat);
    var teraz = Date.now(), czeka = !!tekstStatusu && !komunikat.dostarczono;
    var przejsciowy = stan.oczekiwanie || stan.wiersz === 9 && !!we.pomiar && !we.pomiar.gotowy;
    var odroczony = czeka && !komunikat.odRazu && teraz < komunikat.utworzono + LIMIT_ODROCZENIA_MS
      && (przejsciowy || teraz < spokojDo(pid));
    var nowy = czeka && !odroczony;
    // Dokąd wraca fokus: przycisk (z fokusu albo pamięci), a gdy jest nieaktywny albo fokus był na statusie lub nagłówku —
    // fokus zapasowy (fokusZapasowy). Fokus „nigdzie” (body) przy nowym komunikacie też trafia do bloku — chyba że
    // użytkownik od początku działania coś zrobił (np. kliknął poza blokiem albo przewinął stronę).
    if (nowy && !akcjaFokusu && !fokusNaStatusie && !mialFokus && nigdzie() && !dzialalPo(komunikat.od)) fokusNaStatusie = true;
    var celAkcji = akcjaFokusu ? root.querySelector('[data-treatment-action="' + akcjaFokusu + '"]') : null;
    var zapasowy = fokusNaStatusie || !!akcjaFokusu && !(celAkcji && !celAkcji.disabled);
    // Nowy komunikat dociera ALBO fokusem (status wstawiony od razu z tekstem, gdy fokus i tak idzie na status), ALBO —
    // gdy fokus zostaje gdzie indziej — wpisem do regionu w następnej klatce. Nigdy oba i nigdy drugi raz. Rola alert
    // (błąd zapisu wizyty) tylko przy wpisie do regionu: wstawiony alert z treścią i fokus na nim czytnik czyta osobno.
    var fokusemNaStatus = nowy && zapasowy;
    status.setAttribute('role', blad && nowy && !fokusemNaStatus ? 'alert' : 'status');
    if (tekstStatusu) wpiszStatus(status, tekstStatusu, blad);
    // Przerysowanie bez zmian nie przebudowuje bloku: fokus i czytnik zostają, gdzie były, nowy komunikat dociera przez
    // istniejący status, a fokus z pamięci wraca do istniejącego bloku. Sama rola już dostarczonego statusu nie przebudowuje.
    var stary = c.slot.firstElementChild, rowny = false;
    if (stary && stary === c.root) {
      var rola = status.getAttribute('role'), rolaStara = c.status && c.status.getAttribute('role');
      if (!nowy && rolaStara) status.setAttribute('role', rolaStara);
      rowny = stary.isEqualNode(root);
      status.setAttribute('role', rola);
    }
    var bezZmian = rowny;
    if (!bezZmian) {
      rozlaczWidok(c);
      // Zmiana treści z fokusem w bloku tuż po dostarczeniu komunikatu przenosi fokus — komunikat dotrze jeszcze raz.
      if (mialFokus && komunikat === c.komunikat && urwany(komunikat)) odroczony = true;
      c.slot.replaceChildren(root); c.root = root; c.status = status;
      if (mialFokus) przebudowano(pid);
    } else if (akcjaFokusu) celAkcji = c.root.querySelector('[data-treatment-action="' + akcjaFokusu + '"]');
    var S = c.status;
    c.komunikat = komunikat; c.odroczony = odroczony;
    // Formularz wizyty chwilowo niegotowy (np. tuż po zapisie wizyty) nie zawsze wysyła zdarzenie — blok sprawdza go ponownie.
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    if (stan.wiersz === 9 && we.pomiar && !we.pomiar.gotowy || stan.wiersz === 7 && we.zajeta) {
      c.ponowienia += 1;
      if (c.ponowienia <= 40) c.ponowienie = w.setTimeout(function () { c.ponowienie = 0; rysuj(c); }, PONOWIENIE_POMIARU_MS);
    } else c.ponowienia = 0;
    // Odroczony komunikat: kolejne rysowanie po końcu spokoju (w stanie przejściowym co PONOWIENIE_POMIARU_MS), najpóźniej
    // na limicie.
    if (c.dostarczenie) { w.clearTimeout(c.dostarczenie); c.dostarczenie = 0; }
    if (odroczony) {
      var za = Math.min(komunikat.utworzono + LIMIT_ODROCZENIA_MS, przejsciowy ? teraz + PONOWIENIE_POMIARU_MS : spokojDo(pid)) - teraz;
      c.dostarczenie = w.setTimeout(function () { c.dostarczenie = 0; rysuj(c); }, Math.max(0, za) + 20);
    }
    if (bezZmian && !nowy) {
      // Fokus z pamięci wraca do istniejącego bloku; przycisk nadal nieaktywny — fokus wróci na niego, gdy się uaktywni.
      if (zPamieci) fokusuj(); else if (akcjaFokusu && zapasowy) zapamietajFokus(pid, akcjaFokusu);
      return;
    }

    function fokusuj() {
      if (celAkcji && !celAkcji.disabled) {
        celAkcji.focus({ preventScroll: true });
        if (d.activeElement === celAkcji && pamiecFokusu && pamiecFokusu.pid === pid) pamiecFokusu = null;
      } else if (zapasowy) {
        fokusZapasowy(c);
        if (akcjaFokusu) zapamietajFokus(pid, akcjaFokusu);
      }
      // Fokus wrócił z pamięci do nowego bloku (przebudowa Karty po zapisie mogła przewinąć stronę): blok z komunikatem
      // zapisu w widoku — tylko gdy użytkownik od „Zapisz punkt” niczego nie zrobił.
      if (zPamieci && mozePrzewinac(komunikat) && c.root.contains(d.activeElement)) widoczny(S.isConnected && S.textContent ? S : d.activeElement);
    }
    // Komunikat, który nie dotarł fokusem (fokus przywrócił gdzie indziej gospodarz, okno modalne nad blokiem), ogłasza
    // region status.
    function poFokusie() { if (nowy && !komunikat.dostarczono) oglos(c, S, komunikat, blad); }
    if (!akcjaFokusu && !fokusNaStatusie) { if (nowy) oglos(c, S, komunikat, blad); return; }
    // Bez zmian w bloku: fokus w bloku przenosi się tylko na status z nowym komunikatem; fokus „nigdzie” wraca jak zwykle.
    if (bezZmian) { if (fokusemNaStatus || !mialFokus && nigdzie()) fokusuj(); poFokusie(); return; }
    // Gospodarz montuje blok przed wstawieniem sekcji do dokumentu — wtedy fokus po wstawieniu (mikrozadanie). Gdy gospodarz
    // sam przywrócił fokus w nowym bloku (focusHint), pamięć fokusu jest zbędna.
    function poWstawieniu() {
      if (c.zniszczony || c.root !== root || !root.isConnected) return false;
      if (nigdzie()) fokusuj();
      else if (root.contains(d.activeElement) && pamiecFokusu && pamiecFokusu.pid === pid) pamiecFokusu = null;
      poFokusie();
      return true;
    }
    if (c.slot.isConnected) { fokusuj(); poFokusie(); }
    else Promise.resolve().then(function () { if (!poWstawieniu() && !c.zniszczony && c.root === root) nastepnaKlatka(poWstawieniu); });
  }

  function tabela(lista, wszystkie, pm, tableId, titleId) {
    var t = el('table', 'vpt-ghp-table');
    t.id = tableId; t.setAttribute('aria-labelledby', titleId); t.setAttribute('role', 'table');
    var th = el('thead'), tr = el('tr');
    th.setAttribute('role', 'rowgroup'); tr.setAttribute('role', 'row');
    [['wiek', TEKSTY.kolumny.wiek], ['rodzaj', TEKSTY.kolumny.rodzaj], ['dawka', TEKSTY.kolumny.dawka], ['nakg', null],
      ['pomiar', TEKSTY.kolumny.pomiar]].forEach(function (k) {
      var x = el('th', 'vpt-ghp-c-' + k[0]);
      x.scope = 'col'; x.setAttribute('role', 'columnheader');
      if (k[1]) x.textContent = k[1]; else x.appendChild(el('span', 'vpt-ghp-sr', TEKSTY.kolumny.naKg));
      tr.appendChild(x);
    });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody');
    tb.setAttribute('role', 'rowgroup');
    (wszystkie ? lista : lista.slice(0, 3)).forEach(function (p) {
      var wl = wierszListy(p), r = el('tr');
      r.setAttribute('role', 'row'); r.dataset.ghPointId = wl.id;
      var tw = el('td', 'vpt-ghp-c-wiek', wl.wiek);
      if (pm && wl.wiekM === pm.wiekMies) { r.classList.add('is-this-visit'); tw.appendChild(el('span', 'vpt-ghp-badge', TEKSTY.taWizyta)); }
      [tw, el('td', 'vpt-ghp-c-rodzaj', wl.rodzaj), el('td', 'vpt-ghp-c-dawka', bezLamania(wl.dawka)),
        el('td', 'vpt-ghp-c-nakg', bezLamania(wl.naKg)), el('td', 'vpt-ghp-c-pomiar', bezLamania(wl.pomiar))]
        .forEach(function (x) { x.setAttribute('role', 'cell'); r.appendChild(x); });
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return t;
  }

  function akcjaWizyty(c, rodzaj) {
    var G = w.VildaHomeGabinet;
    if (!c.ctx.isCurrent() || !G || typeof G.runVisitAction !== 'function') return;
    G.runVisitAction(c.ctx.patientId, rodzaj, { screen: 'treatment' });
  }

  var zaplanowane = false;
  function zaplanujRysowanie() {
    if (zaplanowane) return;
    zaplanowane = true;
    (w.requestAnimationFrame || function (f) { return w.setTimeout(f, 16); })(function () {
      zaplanowane = false;
      bloki.forEach(function (c) { rysuj(c); });
    });
  }

  function zniszcz(c) {
    if (c.zniszczony) return;
    var a = d.activeElement;
    // Fokus w bloku wróci do nowego bloku gospodarza (pamięć) — komunikat dostarczony przed chwilą czytnik urwie (urwany).
    if (maFokus() && c.slot && a && c.slot.contains(a)) {
      zapamietajFokus(c.ctx.patientId, a.dataset ? a.dataset.treatmentAction || null : null);
      urwany(c.komunikat);
    }
    c.zniszczony = true;
    c.abort.abort();
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    if (c.dostarczenie) { w.clearTimeout(c.dostarczenie); c.dostarczenie = 0; }
    rozlaczWidok(c);
    przebudowano(c.ctx.patientId);
    bloki.delete(c);
    // Wymuszone zamknięcie okna (S12): blok znika razem z Kartą, okno nie zapisuje.
    if (okno && okno.c === c) zamknijOkno(okno, { fokus: false });
    c.slot = null; c.root = null; c.status = null; c.komunikat = null;
  }

  function renderInto(slot, ctx) {
    if (!slot || !ctx || typeof ctx.points !== 'function' || typeof ctx.isCurrent !== 'function') return null;
    obserwujSejf();
    var c = { slot: slot, ctx: ctx, id: ++serial, zniszczony: false, abort: new w.AbortController(), root: null, status: null,
      komunikat: null, odroczony: false, ponowienie: 0, ponowienia: 0, dostarczenie: 0, widok: null };
    bloki.add(c);
    przebudowano(ctx.patientId);
    rysuj(c);
    return Object.freeze({
      destroy: function () { zniszcz(c); },
      isEditing: function () { return !!(okno && okno.c === c && !okno.zamkniete); },
      requestClose: function () { return !okno || okno.c !== c || prosbaZamkniecia(okno); }
    });
  }

  // ---------- okno ----------

  function otworzZBloku(c, tryb, opener) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we);
    if (!stan.aktywny) { rysuj(c); return; }
    if (okno && !prosbaZamkniecia(okno)) return;
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, b = we.wiazanie, pid = c.ctx.patientId;
    if (!user || st.busy || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
    var K = { pid: pid, visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision, userId: user.userId,
      token: token, vault: vault };
    // Komunikat po zapisie znika przy otwarciu kolejnego okna.
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var L0 = we.lista, pierwszy = !leczony(L0);
    var o = { c: c, ctx: c.ctx, K: K, pm: we.pomiar, kluczPm: kluczPomiaru(we.pomiar), L0: L0, krok: pierwszy ? 2 : 1,
      typ: pierwszy ? 'start' : null, pierwszy: pierwszy, opener: opener || null, zamkniete: false, zapisywanie: false,
      dirty: false, abort: new w.AbortController(), id: ++serial, release: null, releaseBack: null, igf: false,
      komunikatSchematu: '', zwlokaOstrzezenia: 0 };
    if (!pierwszy) o.typ = rodzajeKroku1(L0, o.pm.wiekMies).domyslny;
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    zbudujOkno(o);
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); prosbaZamkniecia(o); }, sygnal);
    dialog.addEventListener('keydown', function (event) { klawiszOkna(o, event); }, sygnal);
    dialog.addEventListener('click', function (event) { klikOkna(o, event); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); }, sygnal);
    w.addEventListener('beforeunload', function (event) {
      if (o.zamkniete || !o.dirty) return;
      event.preventDefault(); event.returnValue = '';
    }, sygnal);
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = o.ctx.onDialog(dialog, { kind: 'gh-points', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { return prosbaZamkniecia(o); }, dispose: function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); } });
      if (typeof release === 'function') o.release = release;
      var back = o.ctx.registerBack(function () { return prosbaZamkniecia(o); });
      if (typeof back === 'function') o.releaseBack = back;
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    fokusOkna(o);
  }

  function zbudujOkno(o) {
    var dialog = o.dialog, z = zal(), n = o.id;
    dialog.replaceChildren();
    dialog.dataset.step = String(o.krok);
    dialog.dataset.ghPointDialog = o.krok === 1 ? 'rodzaj' : o.typ;
    var titleId = 'vptGhpDlgTitle-' + n;
    dialog.setAttribute('aria-labelledby', titleId);
    var grip = el('div', 'vpt-ghp-grip');
    grip.setAttribute('aria-hidden', 'true');
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), owner = el('p', 'vpt-ghp-owner');
    if (o.ctx.patientLabel) owner.appendChild(el('span', 'vpt-ghp-long', o.ctx.patientLabel + ' · '));
    owner.appendChild(el('span', 'vpt-ghp-step', o.pierwszy ? TEKSTY.pierwszyPunkt : TEKSTY.krok(o.krok)));
    if (o.krok === 2 && !o.pierwszy) {
      owner.appendChild(d.createTextNode(' · '));
      var zmien = el('button', 'vpt-ghp-link', TEKSTY.zmienRodzaj);
      zmien.type = 'button'; zmien.dataset.ghPointAction = 'back';
      owner.appendChild(zmien);
    }
    var h2 = el('h2', '', o.krok === 1 ? TEKSTY.oknoTytul : z.Z.NAZWY_RODZAJOW[o.typ]);
    h2.id = titleId; h2.tabIndex = -1;
    kopia.append(owner, h2);
    var zamknij = el('button', 'vpt-ghp-close');
    zamknij.type = 'button'; zamknij.setAttribute('aria-label', TEKSTY.zamknij); zamknij.dataset.ghPointAction = 'close';
    zamknij.appendChild(ikona('x'));
    head.append(kopia, zamknij);
    var body = el('div', 'vpt-ghp-dbody');
    o.linia = el('p', 'vpt-ghp-measure');
    liniaPomiaru(o);
    body.appendChild(o.linia);
    var stopka = el('div', 'vpt-ghp-dfoot');
    o.alert = el('p', 'vpt-ghp-alert');
    o.alert.setAttribute('role', 'alert');
    if (o.krok === 1) {
      var r = rodzajeKroku1(o.L0, o.pm.wiekMies);
      var grupa = el('div', 'vpt-ghp-kinds');
      grupa.setAttribute('role', 'radiogroup'); grupa.setAttribute('aria-label', TEKSTY.rodzajPunktu);
      r.kolejnosc.forEach(function (t) {
        var lab = el('label', 'vpt-ghp-kind'), inp = el('input'), descId = 'vptGhpKind-' + n + '-' + t;
        inp.type = 'radio'; inp.name = 'vptGhpKind-' + n; inp.value = t;
        inp.checked = t === o.typ; inp.disabled = !r[t].ok;
        // Nazwa dostępna = sam rodzaj, opis tylko w aria-describedby (bez powtórzenia); klik w opis nadal zaznacza (label).
        var txt = el('span', 'vpt-ghp-kind-text'), nazwa = el('span', 'vpt-ghp-kind-name', z.Z.NAZWY_RODZAJOW[t]);
        var opis = el('span', 'vpt-ghp-kind-desc', r[t].opis);
        nazwa.id = descId + '-nazwa'; opis.id = descId;
        inp.setAttribute('aria-labelledby', nazwa.id);
        inp.setAttribute('aria-describedby', descId);
        txt.append(nazwa, opis);
        lab.append(inp, txt);
        grupa.appendChild(lab);
      });
      body.appendChild(grupa);
      var an = el('button', 'vpt-button vpt-text', TEKSTY.anuluj), da = el('button', 'vpt-button vpt-primary', TEKSTY.dalej);
      an.type = 'button'; da.type = 'button'; an.dataset.ghPointAction = 'close'; da.dataset.ghPointAction = 'next';
      da.disabled = !o.typ;
      o.dalej = da;
      stopka.append(an, da);
      dialog.append(grip, head, body, o.alert, stopka);
      return;
    }
    zbudujPola(o, body, stopka);
    dialog.append(grip, head, body, o.alert, stopka);
    syncOkno(o, null);
  }

  function liniaPomiaru(o) {
    var pm = o.pm, tekst = wiekTekstM(pm.wiekMies) + ' · ' + miara(pm.wzrost) + ' cm · ' + miara(pm.masa) + ' kg';
    if (DECYZJE.wiekKostnyWPomiarze && pm.wiekKostny != null) tekst += ' · wiek kostny ' + lekKrotko(pm.wiekKostny) + ' l.';
    o.linia.replaceChildren(el('span', 'vpt-ghp-long', TEKSTY.pomiarZWizyty), el('span', 'vpt-ghp-short', TEKSTY.pomiarKrotko), el('strong', '', tekst));
  }

  function pole(o, nazwa, etykieta, kontrolka) {
    var f = el('div', 'vpt-ghp-field'), l = el('label', '', etykieta);
    kontrolka.id = 'vptGhp-' + o.id + '-' + nazwa;
    l.htmlFor = kontrolka.id;
    f.append(l, kontrolka);
    return f;
  }
  function wypelnij(select, wartosci, etykiety, wybrana) {
    select.replaceChildren();
    wartosci.forEach(function (v, i) {
      var op = el('option', '', etykiety ? etykiety[i] : v);
      op.value = v;
      select.appendChild(op);
    });
    if (wybrana != null) select.value = wybrana;
  }
  function poleTekstowe(trybWpisu) {
    var i = el('input');
    i.type = 'text'; i.inputMode = trybWpisu || 'decimal'; i.autocomplete = 'off'; i.spellcheck = false;
    return i;
  }

  function zbudujPola(o, body, stopka) {
    var z = zal(), D = z.D, programy = D.programy;
    var dom = domyslneFormularza(o.L0, o.typ);
    o.ostatni = dom.ostatni; o.przeniesiona = dom.podawana; o.powodPustej = dom.powodPustej;
    var grid = el('div', 'vpt-ghp-grid');
    o.program = el('select');
    wypelnij(o.program, programy.map(function (x) { return x.kod; }),
      programy.map(function (x) { return DECYZJE.programPelnaEtykieta ? x.etykieta : x.kod; }), dom.program);
    o.preparat = el('select');
    wypelnij(o.preparat, z.Z.preparatyProgramu(D, dom.program), null, dom.preparat);
    grid.append(pole(o, 'program', TEKSTY.program, o.program), pole(o, 'preparat', TEKSTY.preparat, o.preparat));
    body.appendChild(grid);
    o.schemat = z.Z.schematPreparatu(z.E, o.preparat.value);
    o.dawka = poleTekstowe('decimal');
    o.dawka.className = 'vpt-ghp-dose';
    o.dawka.value = dom.podawana == null ? '' : lekKrotko(dom.podawana);
    var poleDawki = pole(o, 'dawka', '', o.dawka);
    o.dawkaEtykieta = poleDawki.querySelector('label');
    o.podpowiedz = el('p', 'vpt-ghp-hint');
    o.podpowiedz.id = o.dawka.id + '-opis';
    o.ostrzezenie = el('p', 'vpt-ghp-warn');
    o.ostrzezenie.id = o.dawka.id + '-uwaga';
    o.dawka.setAttribute('aria-describedby', o.podpowiedz.id + ' ' + o.ostrzezenie.id);
    // Ostrzeżenie ogłasza stały, niewidoczny region status (widoczne p przełącza hidden); tekst z opóźnieniem po ostatniej
    // zmianie pola (ogloszOstrzezenie).
    o.ostrzezenieLive = el('span', 'vpt-ghp-sr');
    o.ostrzezenieLive.setAttribute('role', 'status');
    poleDawki.append(o.podpowiedz, o.ostrzezenie, o.ostrzezenieLive);
    body.appendChild(poleDawki);
    etykietaDawki(o);
    o.wiecej = el('button', 'vpt-ghp-more', TEKSTY.igfWiecej);
    o.wiecej.type = 'button'; o.wiecej.dataset.ghPointAction = 'igf';
    o.wiecej.setAttribute('aria-expanded', 'false');
    var igfId = 'vptGhp-' + o.id + '-igf';
    o.wiecej.setAttribute('aria-controls', igfId);
    o.igfPola = el('div', 'vpt-ghp-grid vpt-ghp-igf');
    o.igfPola.id = igfId; o.igfPola.hidden = true;
    o.igf1 = poleTekstowe('decimal'); o.dniIgf = poleTekstowe('numeric');
    o.igfPola.append(pole(o, 'igf1', z.Z.TEKSTY.igf, o.igf1), pole(o, 'dni', z.Z.TEKSTY.dniIgf, o.dniIgf));
    body.append(o.wiecej, o.igfPola);
    o.podsumowanie = el('p', 'vpt-ghp-summary');
    stopka.appendChild(o.podsumowanie);
    if (o.typ === 'end') stopka.appendChild(el('p', 'vpt-ghp-summary-note', TEKSTY.zamykaKurs));
    var lewy = el('button', 'vpt-button vpt-text', o.pierwszy ? TEKSTY.anuluj : TEKSTY.wstecz);
    lewy.type = 'button'; lewy.dataset.ghPointAction = o.pierwszy ? 'close' : 'back';
    o.zapisz = el('button', 'vpt-button vpt-primary', o.typ === 'start' ? TEKSTY.zapiszWlaczenie : TEKSTY.zapiszPunkt);
    o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
    o.lewy = lewy;
    stopka.append(lewy, o.zapisz);
  }

  function etykietaDawki(o) {
    var f = w.VildaGhPunktZWiersza.poleDawki(o.schemat);
    o.dawkaEtykieta.textContent = f.etykieta;
    o.dawka.placeholder = PRZYKLAD_DAWKI[o.schemat] || f.przyklad;
  }

  // Szkic punktu z bieżących pól (te same reguły co zapis) — do tekstów „dla … kg to …” i podsumowania.
  function szkic(o) {
    var z = zal(), v = z.Z.liczba(o.dawka.value);
    if (v == null || !(v > 0)) return null;
    var s = o.pm.surowe;
    var r = z.A.polaZPodawanej({ typ: o.typ, lata: s.lata, miesiace: s.miesiace, masa: s.masa, wzrost: s.wzrost,
      wiekKostny: s.wiekKostny, podawana: v, preparat: o.preparat.value, program: o.program.value }, 'wsteczny');
    return r.ok ? { wartosc: v, pola: r.pola, opis: z.E.opisDawkiPunktu(r.pola) } : null;
  }

  // Jedyny słuchacz pól okna to przechwyt modułu (fazy capture na window) — tu lokalne przeliczenia.
  function syncOkno(o, cel, odRazu) {
    if (o.zamkniete || o.krok !== 2) return;
    var z = zal();
    if (cel === o.program) {
      var leki = z.Z.preparatyProgramu(z.D, o.program.value);
      var prog = z.D.programy.filter(function (x) { return x.kod === o.program.value; })[0];
      var wybrany = leki.indexOf(o.preparat.value) >= 0 ? o.preparat.value
        : (prog && leki.indexOf(prog.preparatDomyslny) >= 0 ? prog.preparatDomyslny : leki[0]);
      wypelnij(o.preparat, leki, null, wybrany);
    }
    if (cel === o.program || cel === o.preparat) {
      var nowy = z.Z.schematPreparatu(z.E, o.preparat.value);
      if (nowy !== o.schemat) {
        var przed = z.Z.liczba(o.dawka.value);
        o.dawka.value = '';
        o.komunikatSchematu = typeof z.E.komunikatZmianySchematu === 'function' ? z.E.komunikatZmianySchematu(o.schemat, nowy, przed) : '';
        o.schemat = nowy;
        etykietaDawki(o);
      }
    }
    if (cel === o.dawka) o.komunikatSchematu = '';
    var sz = szkic(o);
    podpowiedz(o, sz);
    var ostrz = '';
    if (DECYZJE.ostrzezeniePolaDawki && sz) ostrz = z.E.opisPola(o.preparat.value, sz.wartosc, o.pm.masa).ostrzezenie || '';
    o.ostrzezenie.textContent = ostrz;
    o.ostrzezenie.hidden = !ostrz;
    ogloszOstrzezenie(o, ostrz, odRazu);
    podsumuj(o, sz);
    o.zapisz.disabled = o.zapisywanie || !(z.Z.liczba(o.dawka.value) > 0);
  }

  // Region ostrzeżenia dostaje tekst ZWLOKA_OSTRZEZENIA_MS po ostatnim znaku (tekst zawiera wpisaną wartość, więc przy
  // każdym znaku byłoby nowe zdanie: „0,95 mg…”, „0,955 mg…”), a przy zatwierdzeniu pola ('change': wyjście z pola, wybór
  // z listy) — od razu, zanim użytkownik zdąży zapisać punkt; zniknięcie ostrzeżenia czyści region od razu.
  function ogloszOstrzezenie(o, ostrz, odRazu) {
    if (o.zwlokaOstrzezenia) { w.clearTimeout(o.zwlokaOstrzezenia); o.zwlokaOstrzezenia = 0; }
    var live = o.ostrzezenieLive;
    if (!ostrz) { if (live.textContent) live.textContent = ''; return; }
    if (live.textContent === ostrz) return;
    if (odRazu) { live.textContent = ostrz; return; }
    o.zwlokaOstrzezenia = w.setTimeout(function () {
      o.zwlokaOstrzezenia = 0;
      if (!o.zamkniete && o.ostrzezenieLive === live && live.textContent !== ostrz) live.textContent = ostrz;
    }, ZWLOKA_OSTRZEZENIA_MS);
  }

  function podpowiedz(o, sz) {
    var z = zal(), p = o.podpowiedz, dla = sz && sz.opis && sz.opis.naKg ? sz.opis.naKg : '';
    var masa = miara(o.pm.masa);
    p.replaceChildren();
    if (o.komunikatSchematu && !sz) { p.textContent = o.komunikatSchematu; return; }
    if (o.typ === 'start') {
      var zk = z.E.zakresProgramu(o.program.value, o.preparat.value);
      if (zk) {
        p.append(TEKSTY.wpiszDawke + ' ' + TEKSTY.zakres(o.program.value, zk.tekst));
        if (dla) p.append(' · ', el('span', 'vpt-ghp-long', 'dla ' + masa + ' kg to '), dla);
        p.append('.');
      } else {
        p.append(TEKSTY.wpiszDawke);
        if (dla) p.append(' ', el('span', 'vpt-ghp-long', 'Dla ' + masa + ' kg to '), dla, el('span', 'vpt-ghp-long', '.'));
      }
      return;
    }
    if (o.ostatni && o.przeniesiona != null) {
      p.append(TEKSTY.ostatnio + z.E.opisDawkiPunktu(o.ostatni).dawka, el('span', 'vpt-ghp-long', ' od ' + wiekPunktu(o.ostatni)));
      if (dla) p.append(' · ', el('span', 'vpt-ghp-long', 'dla ' + masa + ' kg to '), dla);
      p.append(el('span', 'vpt-ghp-long', '.'));
      return;
    }
    p.append(o.powodPustej || TEKSTY.wpiszDawke);
    if (dla) p.append(' ', el('span', 'vpt-ghp-long', 'Dla ' + masa + ' kg to '), dla, el('span', 'vpt-ghp-long', '.'));
  }

  function podsumuj(o, sz) {
    var z = zal(), mocno = el('strong'), wiek = wiekTekstM(o.pm.wiekMies);
    mocno.append(el('span', 'vpt-ghp-long', z.Z.NAZWY_RODZAJOW[o.typ]), el('span', 'vpt-ghp-short', KROTKO[o.typ]), ', ' + wiek,
      el('span', 'vpt-ghp-long', ', ' + o.preparat.value));
    if (sz && sz.opis.dawka && sz.opis.dawka !== '—') mocno.append(el('span', 'vpt-ghp-long', ' ' + sz.opis.dawka), el('span', 'vpt-ghp-short', ', ' + sz.opis.dawka));
    o.podsumowanie.replaceChildren(TEKSTY.zapiszeszOdRazu, mocno, el('span', 'vpt-ghp-long', TEKSTY.trafi));
  }

  function fokusOkna(o) {
    if (o.zamkniete) return;
    var cel;
    if (o.krok === 1) cel = o.dialog.querySelector('input[type="radio"]:checked') || o.dialog.querySelector('input[type="radio"]:not(:disabled)');
    else if (!telefon()) cel = o.dawka;
    cel = cel || o.dialog.querySelector('h2');
    if (cel) cel.focus({ preventScroll: true });
  }

  function klawiszOkna(o, event) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); prosbaZamkniecia(o); return; }
    if (event.key !== 'Tab') return;
    var pola = Array.from(o.dialog.querySelectorAll('button, input, select')).filter(function (x) {
      return !x.disabled && x.getClientRects().length && !(x.type === 'radio' && !x.checked);
    });
    if (!pola.length) return;
    var pierwsze = pola[0], ostatnie = pola[pola.length - 1];
    if (event.shiftKey && (d.activeElement === pierwsze || !o.dialog.contains(d.activeElement))) { event.preventDefault(); ostatnie.focus(); }
    else if (!event.shiftKey && d.activeElement === ostatnie) { event.preventDefault(); pierwsze.focus(); }
  }

  function klikOkna(o, event) {
    if (event.target === o.dialog) { prosbaZamkniecia(o); return; }
    var b = event.target.closest && event.target.closest('[data-gh-point-action]');
    if (!b || !o.dialog.contains(b) || b.disabled) return;
    var akcja = b.dataset.ghPointAction;
    if (akcja === 'close') prosbaZamkniecia(o);
    else if (akcja === 'next') {
      var wybrany = o.dialog.querySelector('input[type="radio"]:checked');
      if (!wybrany || wybrany.disabled) return;
      o.typ = wybrany.value; o.krok = 2; o.komunikatSchematu = '';
      zbudujOkno(o); fokusOkna(o);
    } else if (akcja === 'back') {
      if (o.zapisywanie || o.pierwszy) return;
      o.krok = 1; zbudujOkno(o); fokusOkna(o);
    } else if (akcja === 'igf') {
      o.igf = !o.igf;
      o.igfPola.hidden = !o.igf;
      o.wiecej.setAttribute('aria-expanded', String(o.igf));
      o.wiecej.textContent = o.igf ? TEKSTY.igfMniej : TEKSTY.igfWiecej;
      if (!o.igf) { o.igf1.value = ''; o.dniIgf.value = ''; } else o.igf1.focus({ preventScroll: true });
    } else if (akcja === 'save') zapiszOkno(o);
  }

  // Przechwyt pól okna przed zapisem formularza pacjenta (inaczej trwałość i wskaźnik zapisu uznałyby je za pola pacjenta).
  function przechwytPol(event) {
    var o = okno;
    if (!o || o.zamkniete || !event.target || !o.dialog.contains(event.target)) return;
    event.stopImmediatePropagation();
    if (o.zapisywanie) return;
    if (o.krok === 1) {
      var wybrany = o.dialog.querySelector('input[type="radio"]:checked');
      if (wybrany && !wybrany.disabled) { o.typ = wybrany.value; if (o.dalej) o.dalej.disabled = false; }
      return;
    }
    o.dirty = true;
    if (o.alert.textContent && event.type === 'input') o.alert.textContent = '';
    syncOkno(o, event.target, event.type === 'change');
  }
  w.addEventListener('input', przechwytPol, true);
  w.addEventListener('change', przechwytPol, true);

  function prosbaZamkniecia(o) {
    if (!o || o.zamkniete) return true;
    if (o.zapisywanie) return false;
    if (o.dirty && !w.confirm(TEKSTY.potwierdzZamkniecie)) return false;
    zamknijOkno(o, { fokus: true });
    return true;
  }

  function zamknijOkno(o, opcje) {
    if (!o || o.zamkniete) return;
    o.zamkniete = true;
    if (okno === o) okno = null;
    o.abort.abort();
    if (o.zwlokaOstrzezenia) { w.clearTimeout(o.zwlokaOstrzezenia); o.zwlokaOstrzezenia = 0; }
    var releaseBack = o.releaseBack, release = o.release;
    o.releaseBack = null; o.release = null;
    if (releaseBack) { try { releaseBack(); } catch (e) { /* host już zwolnił powrót */ } }
    if (o.dialog.open) { try { o.dialog.close(); } catch (e) { /* okno już zamknięte */ } }
    if (release) { try { release(); } catch (e) { /* host już zwolnił okno */ } }
    o.dialog.querySelectorAll('input,select').forEach(function (f) { try { f.value = ''; } catch (e) { /* pole tylko do odczytu */ } });
    o.dialog.remove();
    o.dialog.replaceChildren();
    var pid = o.K.pid, opener = o.opener;
    try { o.ctx.onEditingChange(false); } catch (e) { /* widok gospodarza już zniknął */ }
    if (opcje && opcje.status) zaplanujRysowanie();
    if (!opcje || !opcje.fokus || !o.ctx.isCurrent()) return;
    if (opener && opener.isConnected && !opener.disabled) { opener.focus({ preventScroll: true }); return; }
    bloki.forEach(function (c) {
      if (c.ctx.patientId !== pid || !c.slot || !c.slot.isConnected) return;
      var cel = c.slot.querySelector('[data-treatment-action="gh-add-visit"],[data-treatment-action="gh-start"]');
      if (cel && !cel.disabled) cel.focus({ preventScroll: true });
      else fokusZapasowy(c);
    });
  }

  function zamknijWymuszone(o, info) {
    if (!o || o.zamkniete) return;
    zamknijOkno(o, { fokus: false, status: true });
    // Zmiana wizyty przebudowuje Kartę — komunikat czeka na koniec tej przebudowy.
    if (info) { uwagi.set(o.K.pid, komunikatNowy(TEKSTY.zamknietoZmiana, null, false)); przebudowano(o.K.pid); zaplanujRysowanie(); }
  }

  function odmowa(o, tekst) {
    o.alert.textContent = tekst;
    if (o.zapisz) o.zapisz.disabled = o.zapisywanie;
  }

  // S2: tożsamość konta, sesji sejfu, pacjenta karty i dokumentu, wizyty i listy roboczej — synchronicznie przed zapisem.
  function tozsamoscOkna(o) {
    var K = o.K;
    try {
      if (!o.ctx.isCurrent() || w.VildaVault !== K.vault || !K.vault.isUnlocked() || K.vault.getCurrentUser().userId !== K.userId) return 'obcy';
      K.vault.assertSyncOperationSession(K.token);
    } catch (e) { return 'obcy'; }
    if (pacjentKarty() !== K.pid) return 'obcy';
    var P = w.VildaPanelPacjent;
    if (P && (P.nieaktualny && P.nieaktualny() === true || typeof P.wlasciciel === 'function' && P.wlasciciel() !== K.pid)) return 'obcy';
    var st = stanWizyty(K.pid);
    if (st.visitId !== K.visitId || st.mode !== K.mode || st.busy) return 'wizyta';
    var b;
    try { b = o.ctx.captureVisitBinding(K.pid); } catch (e) { b = null; }
    if (!b || b.blocked || !b.visitContext || b.visitContext.visitId !== K.visitId) return 'wizyta';
    var eff = o.ctx.points();
    if (eff && eff.niespojna === 'bez-wspolnego') return 'innaLista';
    if (!eff || eff.zrodlo !== 'wizyta' || eff.niespojna) return 'wizyta';
    return null;
  }

  function zapiszOkno(o) {
    if (o.zamkniete || o.zapisywanie || o.krok !== 2) return;
    var z = zal();
    var tozsamosc = tozsamoscOkna(o);
    if (tozsamosc === 'obcy') { zamknijWymuszone(o, false); return; }
    if (tozsamosc) { odmowa(o, tozsamosc === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana); return; }
    if (!gotoweModuly()) { odmowa(o, z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow); return; }
    var L = z.A.wczytaj(), n = z.A.uszkodzone(L).length;
    if (n) { odmowa(o, z.A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa); return; }
    // S8: zapis = pomiar pokazany w oknie.
    var pm = pomiarWizyty(o.K.visitId);
    if (!pm.gotowy) { odmowa(o, TEKSTY.pomiarNiegotowy); return; }
    if (!pm.kompletny) { odmowa(o, TEKSTY.pomiarBrak); return; }
    if (kluczPomiaru(pm) !== o.kluczPm) {
      o.pm = pm; o.kluczPm = kluczPomiaru(pm); liniaPomiaru(o); syncOkno(o, null);
      odmowa(o, TEKSTY.pomiarZmieniony);
      return;
    }
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) { odmowa(o, z.Z.TEKSTY.zajetyMiesiac); return; }
    var wybor = { typ: o.typ, program: o.program.value, preparat: o.preparat.value, podawana: z.Z.liczba(o.dawka.value),
      igf1: z.Z.liczba(o.igf1.value) == null ? '' : z.Z.liczba(o.igf1.value),
      dniIgf: z.Z.liczba(o.dniIgf.value) == null ? '' : z.Z.liczba(o.dniIgf.value) };
    var r = z.Z.przygotujPunkt(z.A, L, pm, wybor);
    if (!r.ok) { odmowa(o, r.komunikat); return; }
    o.zapisywanie = true;
    o.zapisz.disabled = true; if (o.lewy) o.lewy.disabled = true;
    var wynik = z.A.zapisz(L.concat([r.punkt]));
    if (!wynik.modul) {
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false; if (o.lewy) o.lewy.disabled = false;
      odmowa(o, z.Z.TEKSTY.bladZapisu);
      syncOkno(o, null);
      return;
    }
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    zarejestruj(o.K, r.punkt, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }

  // ---------- aktor zapisu wizyty (poziom modułu; przeżywa przebudowę Karty) ----------

  function tozsamoscAktora(K) {
    try {
      if (pacjentKarty() !== K.pid || w.VildaVault !== K.vault || !K.vault.isUnlocked() || K.vault.getCurrentUser().userId !== K.userId) return false;
      K.vault.assertSyncOperationSession(K.token);
      return true;
    } catch (e) { return false; }
  }
  function gotowyDoZapisu(a, st) {
    var K = a.K;
    if (st.busy || okno || Date.now() < a.mostekDo) return false;
    try {
      if (w.VildaHomePatientNative && typeof w.VildaHomePatientNative.hasOpenInlineEditor === 'function' && w.VildaHomePatientNative.hasOpenInlineEditor()) return false;
      if (!w.VildaDataImportExport.getSaveReadiness().ready) return false;
      var S = w.VildaSaveStatusIndicator, decyzja = S && typeof S.getCurrentDecision === 'function' ? S.getCurrentDecision() : null;
      if (!decyzja || !decyzja.ready) return false;
      var E = w.VildaHomeEncounter;
      return E.manualSaveReason(K.pid) == null && E.canSave(K.pid) === true;
    } catch (e) { return false; }
  }
  function zarejestruj(K, punkt, mostekDo) {
    var k = kluczWizyty(K.pid, K.visitId), a = aktorzy.get(k);
    if (a) { a.punkty.push(punkt); a.mostekDo = Math.max(a.mostekDo, mostekDo); return; }
    var teraz = Date.now();
    a = { K: K, punkty: [punkt], mostekDo: mostekDo, start: teraz, stop: false, timer: 0, zapis: false,
      komunikat: Object.assign(komunikatNowy(TEKSTY.zapisywanie, teraz, true), { odRazu: true }) };
    aktorzy.set(k, a);
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function petla(a) {
    a.timer = 0;
    if (a.stop || a.zapis) return;
    var K = a.K;
    if (!tozsamoscAktora(K)) { koniecAktora(a, null); return; }
    var st = stanWizyty(K.pid);
    if (st.visitId !== K.visitId || st.mode !== K.mode) { koniecAktora(a, null); return; }
    if (gotowyDoZapisu(a, st)) {
      a.zapis = true;
      var E = w.VildaHomeEncounter;
      Promise.resolve().then(function () { return E.save(K.pid); }).then(function (ok) { poZapisie(a, ok === true); }, function () { poZapisie(a, false); });
      return;
    }
    if (Date.now() - a.start > LIMIT_GOTOWOSCI_MS) { koniecAktora(a, false); return; }
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function poZapisie(a, ok) {
    // Inny pacjent albo konto po zapisie — bez komunikatu (straż niezapisanych danych już zapytała).
    koniecAktora(a, tozsamoscAktora(a.K) && !a.stop ? ok : null);
  }
  function koniecAktora(a, ok) {
    if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; }
    var k = kluczWizyty(a.K.pid, a.K.visitId);
    if (aktorzy.get(k) === a) aktorzy.delete(k);
    if (ok !== null && !a.stop) {
      var kom = komunikatPoZapisie(a.punkty[a.punkty.length - 1], a.K.mode, ok);
      wyniki.set(k, Object.assign(komunikatNowy(kom.tekst, a.start, true), { K: a.K, stan: kom.stan }));
      // Po zapisie wizyty gospodarz przebudowuje Kartę (kilka razy w ciągu ok. 0,5 s) — wynik czeka na koniec tej serii.
      if (ok) przebudowano(a.K.pid);
    }
    try { d.dispatchEvent(new w.CustomEvent('vilda:gh-points-card-result', { detail: { patientId: a.K.pid, visitId: a.K.visitId } })); }
    catch (e) { /* bez zdarzenia blok odświeży się przy kolejnym rysowaniu */ }
  }
  function zatrzymajWszystko() {
    aktorzy.forEach(function (a) { a.stop = true; if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; } });
    aktorzy.clear(); wyniki.clear(); uwagi.clear(); pokazWszystkie.clear(); najnowsze.clear(); przebudowy.clear(); pamiecFokusu = null;
    if (okno) zamknijWymuszone(okno, false);
  }

  // ---------- nasłuchy poziomu modułu ----------

  d.addEventListener('vilda:gh-points-card-result', function (event) {
    var pid = event && event.detail ? event.detail.patientId : null;
    bloki.forEach(function (c) { if (c.ctx.patientId === pid) rysuj(c); });
  });
  // Działanie użytkownika poza blokiem i oknem punktu kończy pamięć fokusu bloku (jak rememberFocusHint gospodarza):
  // fokus, wskazanie, klawisz, kółko i przesunięcie palcem. Klik w tekst zostawia fokus na body bez focusin — stąd też
  // pointerdown i keydown. Każde działanie użytkownika (gdziekolwiek) zapisuje też swój czas: po nim blok nie przewija
  // strony, nie zabiera fokusu z <body> i nie powtarza urwanego komunikatu (mozePrzewinac, rysuj, urwany, ponowienieZbedne).
  // Wyjście fokusu z dokumentu do powłoki app.html albo innej ramki (blur okna, gdy dokument szczytowy ma fokus) liczy się
  // tak samo. Całe okno przeglądarki w tle (blur okna, dokument szczytowy bez fokusu) — nie: to nie działanie na stronie;
  // oknoWTle trwa do powrotu fokusu do okna (maFokus, slyszalny).
  function dzialaniePoza(event) {
    if (event.type !== 'focusin' && event.isTrusted !== false) ostatnieDzialanie = Date.now();
    if (!pamiecFokusu) return;
    var t = event.target, wBloku = false;
    bloki.forEach(function (c) { if (c.slot && c.slot.contains(t)) wBloku = true; });
    if (!wBloku && !(okno && okno.dialog.contains(t))) pamiecFokusu = null;
  }
  ['focusin', 'pointerdown', 'keydown'].forEach(function (nazwa) { d.addEventListener(nazwa, dzialaniePoza, true); });
  ['wheel', 'touchmove'].forEach(function (nazwa) { d.addEventListener(nazwa, dzialaniePoza, { capture: true, passive: true }); });
  w.addEventListener('blur', function (event) {
    if (event.target !== w) return;
    if (szczytMaFokus()) { oknoWTle = false; ostatnieDzialanie = Date.now(); pamiecFokusu = null; }
    else oknoWTle = true;
  });
  w.addEventListener('focus', function (event) { if (event.target === w) oknoWTle = false; });
  w.addEventListener('vilda:user-state-cleared', zatrzymajWszystko);
  d.addEventListener('vilda:user-state-cleared', zatrzymajWszystko);
  function obserwujSejf() {
    var V = w.VildaVault;
    if (!V || typeof V.onLock !== 'function' || obserwowaneSejfy.has(V)) return;
    obserwowaneSejfy.add(V);
    try { V.onLock(zatrzymajWszystko); } catch (e) { obserwowaneSejfy.delete(V); }
  }
  // Zmiana pacjenta: stan innych pacjentów znika, otwarte okno zamyka się bez zapisu (S12).
  d.addEventListener('vilda:patient-loaded', function (event) {
    var det = event && event.detail, pid = det && det.patientId ? String(det.patientId) : null;
    if (det && det.source === 'save' && (!pid || !okno || pid === okno.K.pid)) return;
    [pokazWszystkie, uwagi, przebudowy].forEach(function (m) { Array.from(m.keys()).forEach(function (k) { if (k !== pid) m.delete(k); }); });
    if (pamiecFokusu && pamiecFokusu.pid !== pid) pamiecFokusu = null;
    Array.from(wyniki.keys()).forEach(function (k) { if (wyniki.get(k).K.pid !== pid) wyniki.delete(k); });
    if (okno) zamknijWymuszone(okno, false);
  });
  ['vilda:state-restored', 'vilda:persist-restored'].forEach(function (nazwa) {
    d.addEventListener(nazwa, function () { if (okno) zamknijWymuszone(okno, false); });
  });
  d.addEventListener('vilda:home-encounter-changed', function () {
    // Odmowa albo limit odczytu najnowszej wizyty obowiązuje do zmiany wizyty: ponowne otwarcie (każda zmiana wysyła to
    // zdarzenie) czyta ją od nowa. Nie przy samym rysowaniu — trwała odmowa dałaby pętlę odczyt → odmowa → rysuj.
    var bylBlad = false;
    najnowsze.forEach(function (x, k) { if (x.stan === 'blad') { najnowsze.delete(k); bylBlad = true; } });
    if (bylBlad && bloki.size) zaplanujRysowanie();
    var o = okno;
    if (!o) return;
    var st = stanWizyty(o.K.pid);
    if (pacjentKarty() !== o.K.pid) zamknijWymuszone(o, false);
    else if (st.visitId !== o.K.visitId || st.mode !== o.K.mode || st.busy) zamknijWymuszone(o, true);
  });
  w.addEventListener('storage', function (event) {
    if (okno && (!event || event.key === 'vildaCurrentPatientId' || event.key === null) && pacjentKarty() !== okno.K.pid) zamknijWymuszone(okno, false);
  });
  w.addEventListener('pagehide', function () { if (okno) zamknijWymuszone(okno, false); });
  // Pomiar wizyty zmienia się w Analizie bez zdarzenia wizyty — stan bloku przelicza się przy polach pomiaru.
  var POLA_POMIARU = { height: 1, weight: 1, advBoneAge: 1, age: 1, ageMonths: 1 };
  function zmianaPomiaru(event) {
    var t = event && event.target;
    if (t && t.id && POLA_POMIARU[t.id] === 1 && bloki.size) zaplanujRysowanie();
  }
  d.addEventListener('input', zmianaPomiaru, true);
  d.addEventListener('change', zmianaPomiaru, true);
  ['vilda:intake-restore-readiness', 'vilda:dob-restored'].forEach(function (nazwa) {
    d.addEventListener(nazwa, function () { if (bloki.size) zaplanujRysowanie(); });
  });

  function zamknijOknoPubliczne(patientId) {
    if (!okno || patientId != null && okno.K.pid !== patientId) return;
    zamknijWymuszone(okno, false);
  }

  w.VildaGhPunktyKarta = Object.freeze({
    wersja: 1,
    renderInto: renderInto,
    zamknijOkno: zamknijOknoPubliczne,
    model: Object.freeze({
      TEKSTY: TEKSTY,
      DECYZJE: DECYZJE,
      porzadek: porzadek,
      wierszListy: wierszListy,
      miara: miara,
      punktyLeczenia: punktyLeczenia,
      stanDzialan: stanDzialan,
      rodzajeKroku1: rodzajeKroku1,
      domyslneFormularza: domyslneFormularza,
      komunikatPoZapisie: komunikatPoZapisie,
      kluczPomiaru: kluczPomiaru,
      pomiarZSnapshotu: pomiarZSnapshotu,
      rozniSiePomiarem: rozniSiePomiarem
    })
  });
})(typeof window !== 'undefined' ? window : null);
