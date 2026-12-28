/* vilda_gh_wydanie_karta.js — blok „Dawka i wydanie leku” w sekcji GH Karty pacjenta (VildaGhWydanieKarta, wersja 1).
 *
 * P-GH-DO-KARTY, etap 3 (decyzje właściciela 2026-12-06 i 2026-12-07; makieta E1–E7, T1–T3). Blok w zakładce „Wydanie
 * leku” karty leczenia GH (decyzje 2026-12-09, Z1–Z6; ctx.zakladka — tytuł tylko dla czytnika), a bez zakładek pod kaflami:
 * preparat (z bieżącego kursu), „Dawka podawana” ⇄ „Dawka na kg”, linia dawki i notki, „Wydanie leku” (90 dni, 180 dni,
 * „Inny okres” — liczba dni ⇄ data kontroli), zapotrzebowanie, proponowana data kontroli, „Kopiuj zalecenia”
 * i „Zaplanuj kontrolę” (okno „Dodaj wizytę kontrolną” jak w DocPro). Wszystkie liczby i teksty liczy model
 * VildaGhWydanie (vilda_gh_wydanie.js, 1:1 z kalkulatorem DocPro, test różnicowy na siatce kalkulatora); ten plik tylko
 * rysuje, przyjmuje wpisy lekarza i zapisuje obliczenie w wizycie (VildaDataImportExport.setVisitGhCalculation — ten sam
 * zapis co karta DocPro, kształt wersji 1).
 *
 * Stany (makieta): brak punktów leczenia albo Karta w oknie — bloku nie ma; kurs zakończony — blok zwinięty („Kurs
 * zakończono w …”, „Rozwiń”); brak masy w pomiarze — komunikat; otwarta wizyta — pełny blok z zapisem; „Tylko odczyt” —
 * podgląd: pola działają, nic się nie zapisuje, „Kopiuj zalecenia” działa, „Zaplanuj kontrolę” nieaktywne.
 * Wartości pól żyją w pamięci strony (klucz: pacjent i wizyta) — przebudowa Karty ich nie gubi, a fokus wraca do pola,
 * w którym lekarz pisał. Po ponownym otwarciu wizyty blok odtwarza preparat, dawkę podawaną i okres z obliczenia
 * zapisanego w wizycie. Zapis: po zmianie (change) w bloku, po kopiowaniu zaleceń i przed oknem kontroli — nigdy przy
 * samym otwarciu bloku.
 *
 * Kalkulator bez pacjenta (etap 5b, 5B 1–3 z 2026-12-22; kalkulator-gh.html w „Narzędziach klinicznych”):
 * ctx.presentation 'kalkulator' — ten sam blok z polem „Masa ciała” i wyborem programu, bez „Zaplanuj kontrolę”. Nie
 * czyta wizyty ani karty pacjenta i niczego nie zapisuje; wartości żyją tylko w pamięci tej strony.
 *
 * Ładuje go vilda_patient_treatment_ui.js (na żądanie, po bloku punktów — program i preparat bieżącego kursu daje
 * VildaGhPunktyKarta.model.programPozaEdycji). Style: klasy vpt-gw-* w vilda_patient_treatment_ui.css.
 * API: renderInto(slot, ctx) → { destroy, odswiez, wyczysc, isEditing, requestClose }. Okno „Dodaj punkt z tej wizyty” (E3) czyta
 * obliczenie wprost z wizyty (getVisitGhCalculation). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DO-KARTY etap 3.
 */
(function (w) {
  'use strict';
  if (!w || w.VildaGhWydanieKarta) return;
  var d = w.document;

  var TEKSTY = {
    tytul: 'Dawka i wydanie leku',
    preparat: 'Preparat',
    dawkaNaKg: 'Dawka na kg',
    dawkaPodawana: 'Dawka podawana',
    dawkaNaPodanie: 'Dawka na podanie, 2× na dobę',
    wydanie: 'Wydanie leku',
    okresGrupa: 'Okres wydania leku',
    okresInny: 'Inny okres',
    liczbaDni: 'Liczba dni',
    dataKontroli: 'Data kontroli',
    proponowana: 'Proponowana data kontroli: ',
    kopiuj: 'Kopiuj zalecenia',
    zaplanuj: 'Zaplanuj kontrolę',
    rozwin: 'Rozwiń',
    zwin: 'Zwiń',
    kursZakonczony: function (wiek) { return 'Kurs zakończono w ' + wiek; },
    bezMasyPrzed: 'Uzupełnij masę w pomiarze tej wizyty (',
    bezMasyLink: 'Analiza',
    bezMasyPo: ').',
    bezMasyOdczyt: 'W pomiarze tej wizyty nie ma masy.',
    masa: function (kg, skad) { return 'Masa ' + kg + ' kg · ' + skad; },
    // 5C 7 (decyzja właściciela 2026-12-23): dawka, którą pacjent dostaje; pola bloku dalej zaczynają od dawki z programu.
    ostatniPunkt: function (wiek, dawka, naKg) {
      function razem(t) { return String(t).replace(/ /g, '\u00a0'); } // liczba z jednostką w jednym wierszu
      return 'Ostatni punkt leczenia (' + razem(wiek) + '): ' + razem(dawka) + ' · ' + razem(naKg);
    },
    pomiarTejWizyty: function (data) { return 'pomiar z tej wizyty' + (data ? ' (' + data + ')' : ''); },
    pomiarWizyty: function (data) { return data ? 'pomiar z wizyty ' + data : 'pomiar z ostatniej wizyty'; },
    wczytywanie: 'Wczytywanie danych wizyty…',
    bladModulu: 'Nie udało się pokazać kalkulatora dawki. Odśwież aplikację.',
    okresPusty: 'Wpisz liczbę dni albo wybierz datę kontroli.',
    okresDni: 'Wpisz liczbę dni większą od zera.',
    okresData: 'Wybierz poprawną datę kontroli.',
    okresWczesna: 'Ta data kontroli jest za wczesna. Wybierz późniejszą.',
    skopiowano: 'Zalecenia zostały skopiowane do schowka.',
    bladKopii: 'Nie udało się skopiować zaleceń do schowka.',
    // Okno „Dodaj wizytę kontrolną” — teksty DocPro (_tzOpenVisitModal) 1:1.
    oknoTytul: 'Dodaj wizytę kontrolną',
    zamknij: 'Zamknij',
    pacjent: 'Pacjent',
    termin: 'Termin',
    godzina: 'Godzina i długość',
    godzinaEtykieta: 'Godzina wizyty',
    dlugoscEtykieta: 'Długość wizyty w minutach',
    min: 'min',
    typ: 'Typ',
    typWizyty: 'Wizyta kontrolna',
    dawka: 'Dawka',
    punktKontrolny: 'Punkt kontrolny',
    podKlodka: 'pod kłódką',
    jawne: 'jawne',
    program: function (etykieta) { return 'program ' + etykieta + ' — też szyfrowane'; },
    notkaOkna: 'Dawka zapisuje się jawnie, a nazwa preparatu i program w postaci zaszyfrowanej. Wizyta zostaje powiązana z pomiarem pacjenta (wiek-kotwica).',
    anuluj: 'Anuluj',
    dodaj: 'Dodaj do Terminarza',
    dodano: 'Dodano wizytę kontrolną do Terminarza.',
    bladDodania: 'Nie udało się dodać wizyty. Sprawdź, czy jesteś zalogowany.',
    brakDanychKontroli: 'Aby dodać wizytę kontrolną, uzupełnij imię i pomiar pacjenta (wiek, masa, wzrost). Teraz możesz tylko sprawdzić dawkę.',
    bladDaty: 'Nie udało się ustalić daty kontroli.',
    // Etap 5a (decyzje E5 5 i 6, makieta E5-6).
    programEtykieta: 'Program',
    noweLeczenie: function (kg, skad) { return 'Nowe leczenie · masa ' + kg + ' kg · ' + skad; },
    ostatnie: function (data, kg) { return 'Ostatnie obliczenie dawki' + (data ? ' · wizyta ' + data : '') + ' · masa ' + kg + ' kg'; },
    wydanieNa: function (dni) { return 'Wydanie leku na ' + dni + ' dni '; },
    ostatniePusto: 'W zapisanych wizytach nie ma obliczenia dawki. Dawkę obliczysz w Karcie pacjenta w Gabinecie, w otwartej wizycie.',
    ostatnieStopka: 'Dawkę obliczysz w Karcie pacjenta w Gabinecie, w otwartej wizycie.',
    // Etap 5b (5B 1–3, plansze 5B-2–5B-5): kalkulator bez pacjenta.
    masaCiala: 'Masa ciała',
    wpiszMase: 'Wpisz masę ciała, a kalkulator poda dawkę i ilość leku.',
    masaBledna: 'Sprawdź masę ciała (2–300 kg).',
    dawkaZInnejMasy: function (dawka, kg) { return 'Dawka ' + dawka + ' była ustalona dla masy ' + kg + '\u00a0kg. Jeśli liczysz dla innego pacjenta, kliknij „Wyczyść pola”.'; }
  };
  var POLA = ['podawana', 'kg', 'kgNaPodanie'];
  var LIMIT_STANOW = 24;
  // Formularz w stanie przejściowym (zapis, wczytanie pacjenta, przywracanie sesji): blok zostaje przy ostatnim znanym
  // pomiarze tej wizyty i sprawdza formularz ponownie co PONOWIENIE_MS, najwyżej LIMIT_PONOWIEN razy.
  var PONOWIENIE_MS = 300, LIMIT_PONOWIEN = 20;

  var stany = new Map();      // klucz wizyty → stan bloku B
  var bloki = new Set();      // zamontowane bloki c
  var fokus = null;           // fokus zapamiętany przy przebudowie Karty
  var masaRecznie = false;    // lekarz zmienił pole masy od ostatniego odczytu z masą (pusta masa — od razu „nie ma masy”)
  var okno = null;            // otwarte okno „Dodaj wizytę kontrolną”
  var serial = 0;

  // ---------- pomocnicze ----------
  function el(tag, klasa, tekst) {
    var e = d.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = String(tekst);
    return e;
  }
  var IKONY = {
    zamiana: ['M8 3 4 7l4 4', 'M4 7h16', 'm16 21 4-4-4-4', 'M20 17H4'],
    kopiuj: ['M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z', 'M4 16V5a2 2 0 0 1 2-2h10'],
    kalendarz: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5'],
    uwaga: ['M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4M12 17h.01'],
    ok: ['m5 12 5 5 9-10'],
    dol: ['m6 9 6 6 6-6'],
    gora: ['m6 15 6-6 6 6'],
    x: ['M18 6 6 18', 'M6 6l12 12']
  };
  function ikona(nazwa, rozmiar) {
    var ns = 'http://www.w3.org/2000/svg', svg = d.createElementNS(ns, 'svg');
    [['aria-hidden', 'true'], ['focusable', 'false'], ['width', rozmiar || 20], ['height', rozmiar || 20], ['viewBox', '0 0 24 24'],
      ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]
      .forEach(function (a) { svg.setAttribute(a[0], String(a[1])); });
    IKONY[nazwa].forEach(function (p) { var path = d.createElementNS(ns, 'path'); path.setAttribute('d', p); svg.appendChild(path); });
    return svg;
  }
  function przycisk(klasa, tekst, akcja, nazwaIkony) {
    var b = el('button', 'vpt-button' + (klasa ? ' ' + klasa : ''));
    b.type = 'button';
    if (nazwaIkony) b.appendChild(ikona(nazwaIkony));
    b.appendChild(d.createTextNode(tekst));
    if (akcja) b.dataset.gw = akcja;
    return b;
  }
  function W() { var m = w.VildaGhWydanie; return m && m.wersja === 1 && typeof m.gotowy === 'function' ? m : null; }
  function modelPunktow() {
    var api = w.VildaGhPunktyKarta;
    return api && api.model && typeof api.model.programPozaEdycji === 'function' ? api.model : null;
  }
  function obiekty(lista) { return (Array.isArray(lista) ? lista : []).filter(function (p) { return Object(p) === p; }); }
  function dzienTekst(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }
  function dataTekst(dt) {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return '';
    return String(dt.getDate()).padStart(2, '0') + '.' + String(dt.getMonth() + 1).padStart(2, '0') + '.' + dt.getFullYear();
  }
  function wiekTekstM(m) { return Math.floor(m / 12) + ' l. ' + (m % 12) + ' mies.'; }
  // Pole liczby: przecinek dziesiętny w widoku, kropka w modelu (parseFloat).
  function doModelu(t) { return String(t == null ? '' : t).trim().replace(/,/g, '.'); }
  function doPola(t) { return String(t == null ? '' : t).replace(/\./g, ','); }
  function wybranyPacjent() { try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (e) { return null; } }
  function stanWizyty(pid) {
    try { return w.VildaHomeEncounter.state(pid); } catch (e) { return null; }
  }
  function telefon() {
    try { return !!(w.matchMedia && w.matchMedia('(max-width: 600px)').matches); } catch (e) { return false; }
  }

  // Pomiar wizyty ze zrzutu formularza (jak blok punktów): tylko gdy formularz jest gotowy i należy do tego pacjenta,
  // a w otwartej wizycie — do tej wizyty. Masa jak w DocPro (parseFloat pola masy).
  function pomiar(pid, tryb, visitId) {
    try {
      var X = w.VildaDataImportExport;
      if (!X || typeof X.getSaveReadiness !== 'function' || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return null;
      if (w.VildaDobAge && typeof w.VildaDobAge.restorePending === 'function' && w.VildaDobAge.restorePending()) return null;
      if (wybranyPacjent() !== pid) return null;
      var snap = X.captureCurrentUserDataReadOnly();
      if (!snap || !snap.user) return null;
      if (tryb === 'wizyta' && (!snap.visit || snap.visit.visitId !== visitId)) return null;
      var u = snap.user, masa = parseFloat(u.weight);
      return { masa: isFinite(masa) && masa > 0 ? masa : null, age: u.age, ageMonths: u.ageMonths, height: u.height, weight: u.weight };
    } catch (e) { return null; }
  }

  // Kurs bieżący: program i preparat (programPozaEdycji — reguła monitora DocPro, jak okno punktu wstecznego) i koniec
  // ostatniego kursu (VildaTrajectoryAnalysis.ghKursy: kurs zakończony, gdy ma Zakończenie).
  function kurs(L) {
    var M = modelPunktow(), m = W(), b = M.programPozaEdycji(L), programy = m.programy();
    var program = programy.indexOf(b.program) >= 0 ? b.program : programy[0];
    var leki = m.preparatyProgramu(program), lek = leki.indexOf(b.lek) >= 0 ? b.lek : m.preparatDomyslny(program);
    var koniec = null;
    try {
      var TA = w.VildaTrajectoryAnalysis, kursy = TA && typeof TA.ghKursy === 'function' ? TA.ghKursy(L) : [];
      var ost = kursy.length ? kursy[kursy.length - 1] : null;
      if (ost && ost.b != null && isFinite(ost.b)) koniec = wiekTekstM(Math.round(ost.b));
    } catch (e) { koniec = null; }
    return { program: program, lek: lek, koniec: koniec };
  }

  // 5a (decyzja E5 5): pacjent bez punktów — program wybrany w bloku (pamięć strony), inaczej z obliczenia zapisanego
  // w tej wizycie, inaczej pierwszy program; preparat z obliczenia tego programu albo domyślny programu.
  function zapisaneObliczenie() {
    try {
      var X = w.VildaDataImportExport, o = X && typeof X.getVisitGhCalculation === 'function' ? X.getVisitGhCalculation() : null;
      return o && o.version === 1 ? o : null;
    } catch (e) { return null; }
  }
  // Pełna nazwa programu w wyborze (jak kalkulator DocPro i okno punktu): [kod, etykieta].
  function etykietyProgramow(kody) {
    var dane = w.VildaGhProgramyDane, lista = dane && Array.isArray(dane.programy) ? dane.programy : [];
    return kody.map(function (kod) {
      var p = lista.filter(function (x) { return x && x.kod === kod; })[0];
      return [kod, p && p.etykieta ? p.etykieta : kod];
    });
  }
  function kursNowy(klucz) {
    var m = W(), programy = m.programy(), B = stany.get(klucz), o = zapisaneObliczenie();
    var program = B && B.nowe && programy.indexOf(B.program) >= 0 ? B.program
      : o && programy.indexOf(o.program) >= 0 ? o.program : programy[0];
    var leki = m.preparatyProgramu(program);
    var lek = o && o.program === program && leki.indexOf(o.drug) >= 0 ? o.drug : m.preparatDomyslny(program);
    return { program: program, lek: lek, koniec: null, nowe: true };
  }
  // 5a (decyzja E5 6): Karta w oknie — ostatnie obliczenie zapisane w wizycie (ctx.lastCalculation: { calculation, date }).
  // Liczby i zalecenia liczy model z zapisanego preparatu, masy i dawki podawanej, jak przy ponownym otwarciu wizyty;
  // dniem wydania leku (data kontroli w zaleceniach) jest dzień tamtej wizyty. Stan w pamięci strony: status kopiowania.
  function dzienZISO(iso) {
    var x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!x) return null;
    var dt = new Date(Number(x[1]), Number(x[2]) - 1, Number(x[3]));
    return isNaN(dt.getTime()) ? null : dt;
  }
  function ostatnie(ctx) {
    var z, m = W(), pid = ctx.patientId;
    try { z = ctx.lastCalculation || null; } catch (e) { z = null; }
    var o = z && z.calculation, klucz, zapis;
    try { zapis = JSON.stringify(o || null); } catch (e) { zapis = ''; }
    klucz = pid + '|okno|' + (z && z.date || '') + '|' + zapis;
    var B = stany.get(klucz);
    if (B) return { widok: 'ostatnie', klucz: klucz, B: B, data: dzienTekst(z.date) };
    try {
      if (!o || o.version !== 1 || m.programy().indexOf(o.program) < 0 || m.preparatyProgramu(o.program).indexOf(o.drug) < 0
        || !(Number.isFinite(o.weightKg) && o.weightKg > 0)) return { widok: 'ostatniePusto', klucz: pid + '|okno|pusto' };
      var s = m.nowy({ program: o.program, lek: o.drug, masa: o.weightKg });
      m.przelicz(s);
      var pod = m.podawanaZObliczenia(o), teraz = parseFloat(s.pola.podawana);
      if (pod != null && !(isFinite(teraz) && Number(teraz.toFixed(3)) === pod)) m.wpisz(s, 'podawana', String(pod), false);
      var wynik = m.przelicz(s);
      if (!wynik || wynik.brakMasy) return { widok: 'ostatniePusto', klucz: pid + '|okno|pusto' };
      var dzien = dzienZISO(z.date), okr = null;
      if (Number.isSafeInteger(o.days) && o.days > 0 && dzien) okr = m.okres(s, { dni: o.days }, dzien);
      B = { klucz: klucz, program: o.program, s: s, wynik: wynik, o: okr && !okr.blad ? okr : null, masa: o.weightKg, status: null,
        okres: { rodzaj: String(o.days || ''), dni: '', data: '', zrodlo: 'dni' }, tekst: {}, ostatnie: true };
    } catch (e) { return { widok: 'blad' }; }
    stany.set(klucz, B);
    while (stany.size > LIMIT_STANOW) stany.delete(stany.keys().next().value);
    return { widok: 'ostatnie', klucz: klucz, B: B, data: dzienTekst(z.date) };
  }

  // Kalkulator bez pacjenta (etap 5b): program, preparat i masę podaje lekarz, więc blok nie pyta o wizytę ani o punkty.
  function kalkulator() {
    var m = W(), B = stany.get('kalkulator');
    if (!m || !m.gotowy()) return { widok: 'blad' };
    var program = B ? B.program : m.programy()[0];
    return { widok: 'pelny', pid: '', tryb: 'kalkulator', kalkulator: true, klucz: 'kalkulator', lista: [], program: program,
      lek: m.preparatDomyslny(program), koniec: null, nowe: true, pomiar: B ? B.pomiar : { masa: null }, data: '', visitId: null,
      przejsciowy: false };
  }
  // Dane wejściowe bloku liczone przy każdym rysowaniu: widok ('ukryty', 'blad', 'czeka', 'bezMasy', 'pelny').
  function zbierz(c) {
    if (c.ctx.presentation === 'kalkulator') return kalkulator();
    var ctx = c.ctx, pid = ctx.patientId, m = W();
    var pts;
    try { pts = ctx.points(); } catch (e) { pts = null; }
    var L = obiekty(pts && pts.lista);
    // 5a (decyzja E5 6): Karta w oknie — ostatnie obliczenie zapisane w wizycie, tylko do odczytu.
    if (ctx.presentation !== 'gabinet') {
      if (!L.length) return { widok: 'ukryty' };
      return m && m.gotowy() ? ostatnie(ctx) : { widok: 'blad' };
    }
    var st = stanWizyty(pid);
    var tryb = st && (st.mode === 'new' || st.mode === 'edit') && st.visitId ? 'wizyta' : 'odczyt';
    // 5a (decyzja E5 5): pacjent bez punktów — kalkulator tylko w otwartej wizycie, nad przyciskami pierwszego punktu.
    if (!L.length && (!st || tryb !== 'wizyta')) return { widok: 'ukryty' };
    if (!m || !m.gotowy() || !modelPunktow()) return { widok: 'blad' };
    if (!st) return { widok: 'czeka', przejsciowy: true };
    var data = tryb === 'wizyta' ? dzienTekst(st.date) : dzienTekst(ctx.shownDate);
    var klucz = tryb === 'wizyta' ? pid + '|wizyta|' + st.visitId : pid + '|odczyt|' + (ctx.shownDate || '');
    var k = L.length ? kurs(L) : kursNowy(klucz), pm = pomiar(pid, tryb, st.visitId), B = stany.get(klucz);
    if (B && B.program !== k.program) B = null;
    // Stan przejściowy, nie brak masy: formularz niegotowy; „Tylko odczyt”, gdy Karta pokazuje wizytę, a formularz jeszcze
    // żadnej (pusty po wczytaniu pacjenta, przed przywróceniem sesji); masa znikła z formularza bez zmiany pola przez lekarza,
    // a blok liczył już z masy tej wizyty. Po LIMIT_PONOWIEN próbach (stan trwały) blok czyta formularz, jaki jest.
    var przejsciowy = !pm;
    if (pm && tryb === 'odczyt' && !st.visitId && ctx.shownDate) przejsciowy = true;
    if (pm && !pm.masa && !masaRecznie && B && B.pomiar && B.pomiar.masa) przejsciowy = true;
    if (pm && pm.masa) masaRecznie = false;
    if (!przejsciowy) c.luzno = false;
    else if (pm && c.luzno) przejsciowy = false;
    if (przejsciowy) pm = null;
    var we = { widok: 'pelny', pid: pid, tryb: tryb, klucz: klucz, lista: L, program: k.program, lek: k.lek, koniec: k.koniec,
      nowe: !!k.nowe, pomiar: pm, data: data, visitId: st.visitId, przejsciowy: !pm };
    if (!pm) {
      // Formularz chwilowo niegotowy: blok zostaje przy ostatnim znanym pomiarze tej wizyty (bez chwilowego „nie ma masy”).
      if (B && B.pomiar) we.pomiar = B.pomiar;
      else return Object.assign(we, { widok: 'czeka' });
    }
    if (!we.pomiar.masa) we.widok = 'bezMasy';
    return we;
  }

  // ---------- stan bloku (pamięć strony) ----------
  function nowyStan(we) {
    var m = W(), s = m.nowy({ program: we.program, lek: we.lek, masa: we.pomiar.masa });
    var B = { klucz: we.klucz, program: we.program, s: s, okres: { rodzaj: '90', dni: '', data: '', zrodlo: 'dni' },
      tekst: { podawana: null, kg: null, kgNaPodanie: null }, rozwiniety: false, status: null, zapisany: '', pomiar: we.pomiar,
      wynik: null, o: null, nowe: !!we.nowe, masaTekst: '', masaBlad: false, masaDawki: null };
    m.przelicz(s);
    if (we.tryb === 'wizyta') odtworz(B);
    return B;
  }
  // Obliczenie zapisane w tej wizycie (albo czekające na zapis): preparat, dawka podawana i okres. Dawka równa propozycji
  // nie zmienia kotwicy pól (blok liczy dalej od propozycji, jak bez zapisu).
  function odtworz(B) {
    var m = W(), X = w.VildaDataImportExport, o;
    try { o = X && typeof X.getVisitGhCalculation === 'function' ? X.getVisitGhCalculation() : null; } catch (e) { o = null; }
    if (!o || o.version !== 1 || o.program !== B.program || m.preparatyProgramu(B.program).indexOf(o.drug) < 0) return;
    if (o.drug !== B.s.lek) m.zmienLek(B.s, o.drug);
    m.przelicz(B.s);
    var pod = m.podawanaZObliczenia(o), teraz = parseFloat(B.s.pola.podawana);
    if (pod != null && !(isFinite(teraz) && Number(teraz.toFixed(3)) === pod)) { m.wpisz(B.s, 'podawana', String(pod), false); m.przelicz(B.s); }
    if (Number.isSafeInteger(o.days) && o.days > 0) {
      B.okres = o.days === 90 || o.days === 180 ? { rodzaj: String(o.days), dni: '', data: '', zrodlo: 'dni' }
        : { rodzaj: 'inny', dni: String(o.days), data: '', zrodlo: 'dni' };
    }
    try { B.zapisany = JSON.stringify(o); } catch (e) { B.zapisany = ''; }
  }
  function stanBloku(we) {
    var B = stany.get(we.klucz);
    if (B && B.program !== we.program) { stany.delete(we.klucz); B = null; }
    if (!B) {
      B = nowyStan(we);
      stany.set(we.klucz, B);
      while (stany.size > LIMIT_STANOW) stany.delete(stany.keys().next().value);
    } else if (B.pomiar !== we.pomiar) {
      B.pomiar = we.pomiar;
      if (B.s.masa !== we.pomiar.masa) W().ustawMase(B.s, we.pomiar.masa);
    }
    return B;
  }

  // Okres wydania: 90 / 180 dni albo „Inny okres” — z liczby dni albo z daty kontroli (decyzja A 2026-12-07).
  function okresBloku(B) {
    var m = W(), teraz = new Date(), k = B.okres;
    if (k.rodzaj !== 'inny') return m.okres(B.s, { dni: Number(k.rodzaj) }, teraz);
    if (k.zrodlo === 'data') return k.data ? m.okres(B.s, { data: k.data }, teraz) : { blad: 'pusty' };
    var t = String(k.dni).trim();
    if (!t) return { blad: 'pusty' };
    if (!/^\d+$/.test(t)) return { blad: 'dni' };
    return m.okres(B.s, { dni: Number(t) }, teraz);
  }
  function przelicz(B) {
    B.wynik = W().przelicz(B.s);
    B.o = B.wynik && !B.wynik.brakMasy ? okresBloku(B) : null;
  }

  // ---------- zapis w wizycie ----------
  function zapisz(c) {
    var B = c.B, we = c.we;
    if (!B || !we || we.tryb !== 'wizyta' || c.zniszczony || !c.ctx.isCurrent()) return;
    var X = w.VildaDataImportExport, m = W();
    if (!X || typeof X.setVisitGhCalculation !== 'function' || !B.wynik || B.wynik.brakMasy) return;
    var st = stanWizyty(we.pid);
    if (!st || st.visitId !== we.visitId) return;
    var r = m.obliczenieWizyty(B.s, B.wynik, B.o && !B.o.blad ? B.o : null);
    if (!r) return;
    var k = JSON.stringify(r);
    if (k === B.zapisany) return;
    try { if (X.setVisitGhCalculation(r)) B.zapisany = k; } catch (e) { /* zapis ponowi następna zmiana */ }
  }
  // ---------- rysowanie ----------
  function idPola(c, nazwa) { return 'vptGw' + c.id + '-' + nazwa; }
  function pole(c, nazwa, etykieta, opcje) {
    var o = opcje || {}, wrap = el('div', 'vpt-gw-field vpt-gw-f-' + nazwa), lab = el('label', '', etykieta);
    lab.htmlFor = idPola(c, nazwa);
    var input = el('input', 'vpt-gw-input');
    input.id = idPola(c, nazwa); input.dataset.gw = nazwa; input.autocomplete = 'off';
    if (o.typ) input.type = o.typ; else { input.type = 'text'; input.inputMode = o.numeric ? 'numeric' : 'decimal'; input.spellcheck = false; }
    wrap.appendChild(lab);
    if (o.jednostka) {
      var fx = el('span', 'vpt-gw-fx'), u = el('span', 'vpt-gw-unit');
      u.id = idPola(c, nazwa + '-j');
      input.setAttribute('aria-describedby', u.id);
      fx.append(input, u); wrap.appendChild(fx);
      c.e[nazwa + 'J'] = u;
    } else wrap.appendChild(input);
    c.e[nazwa] = input; c.e[nazwa + 'Pole'] = wrap; c.e[nazwa + 'Et'] = lab;
    return wrap;
  }
  function zamiana(klasa) { var s = el('span', 'vpt-gw-swap' + (klasa ? ' ' + klasa : '')); s.setAttribute('aria-hidden', 'true'); s.appendChild(ikona('zamiana')); return s; }

  function naglowek(c, we, meta) {
    // W zakładce „Wydanie leku” (decyzja 2026-12-09, Z6 p. 5) tytuł tylko dla czytnika — nazwę mówi zakładka.
    // Na stronie kalkulatora blok stoi zaraz pod tytułem strony (h1), w Karcie głębiej.
    var head = el('div', 'vpt-gw-head'), h = el(c.ctx.presentation === 'kalkulator' ? 'h2' : 'h5', c.ctx.zakladka ? 'vpt-gw-title vpt-ghp-sr' : 'vpt-gw-title', TEKSTY.tytul);
    h.id = idPola(c, 'tytul');
    head.appendChild(h);
    if (meta) { var mt = el('p', 'vpt-meta vpt-gw-meta', meta); head.appendChild(mt); c.e.meta = mt; }
    if (we.koniec) {
      var k = el('p', 'vpt-meta vpt-gw-meta', TEKSTY.kursZakonczony(we.koniec));
      head.appendChild(k);
      var b = przycisk('vpt-gw-toggle', c.B && c.B.rozwiniety ? TEKSTY.zwin : TEKSTY.rozwin, 'rozwin');
      b.appendChild(ikona(c.B && c.B.rozwiniety ? 'gora' : 'dol', 18));
      b.setAttribute('aria-expanded', c.B && c.B.rozwiniety ? 'true' : 'false');
      b.setAttribute('aria-controls', idPola(c, 'tresc'));
      head.appendChild(b);
    }
    return head;
  }
  function masaTekst(we) {
    var kg = W().fmt(we.pomiar.masa, 2), skad = we.tryb === 'wizyta' ? TEKSTY.pomiarTejWizyty(we.data) : TEKSTY.pomiarWizyty(we.data);
    return we.nowe ? TEKSTY.noweLeczenie(kg, skad) : TEKSTY.masa(kg, skad);
  }

  // Ten sam punkt co „Aktualna dawka” Karty (najstarszy wiek, przy remisie późniejszy wpis); teksty jak w jego wierszu
  // w „Punktach leczenia”; '' bez punktów albo bez dawki.
  function ostatniPunktTekst(lista) {
    try {
      var M = modelPunktow(), zWiekiem = obiekty(lista).filter(function (p) { return M.wierszListy(p).wiekM > 0; });
      var x = zWiekiem.length ? M.wierszListy(w.VildaGhPunktZWiersza.ostatniPunkt(zWiekiem)) : null;
      return x && x.naKg ? TEKSTY.ostatniPunkt(x.wiek, x.dawka, x.naKg) : '';
    } catch (e) { return ''; }
  }

  function zbudujPelny(c, we) {
    var B = c.B, root = c.root, zwiniety = !!we.koniec && !B.rozwiniety, head = naglowek(c, we, zwiniety || we.kalkulator ? null : masaTekst(we));
    root.appendChild(head);
    if (zwiniety) return;
    if (!we.kalkulator) c.e.ostatni = head.appendChild(el('p', 'vpt-gw-last-point'));
    var tresc = el('div', 'vpt-gw-body');
    tresc.id = idPola(c, 'tresc');
    var grid = el('div', 'vpt-gw-grid');
    c.e.grid = grid;
    // 5a (decyzja E5 5): pacjent bez punktów — program wybiera lekarz (z punktami program daje bieżący kurs).
    if (we.nowe) {
      var fg = el('div', 'vpt-gw-field vpt-gw-f-program'), lg = el('label', '', TEKSTY.programEtykieta), sg = el('select', 'vpt-gw-input');
      sg.id = idPola(c, 'program'); lg.htmlFor = sg.id; sg.dataset.gw = 'program';
      etykietyProgramow(W().programy()).forEach(function (x) { var o = el('option', '', x[1]); o.value = x[0]; sg.appendChild(o); });
      sg.value = B.program;
      fg.append(lg, sg); grid.appendChild(fg); c.e.program = sg;
    }
    if (we.kalkulator) {
      grid.appendChild(pole(c, 'masa', TEKSTY.masaCiala, { jednostka: true }));
      c.e.masaJ.textContent = 'kg'; c.e.masaJ.parentNode.dataset.dl = 's';
    }
    var fp = el('div', 'vpt-gw-field vpt-gw-f-preparat'), lp = el('label', '', TEKSTY.preparat), sel = el('select', 'vpt-gw-input');
    sel.id = idPola(c, 'preparat'); lp.htmlFor = sel.id; sel.dataset.gw = 'preparat';
    W().preparatyProgramu(B.program).forEach(function (lek) { var o = el('option', '', lek); o.value = lek; sel.appendChild(o); });
    fp.append(lp, sel); c.e.preparat = sel;
    grid.classList.toggle('is-nowe', !!we.nowe);
    grid.classList.toggle('is-kalkulator', !!we.kalkulator);
    grid.append(fp, pole(c, 'podawana', TEKSTY.dawkaPodawana, { jednostka: true }), zamiana('vpt-gw-swap-dawka'),
      pole(c, 'kg', TEKSTY.dawkaNaKg, { jednostka: true }), pole(c, 'kgNaPodanie', TEKSTY.dawkaNaKg, { jednostka: true }));
    c.e.swapDawka = grid.querySelector('.vpt-gw-swap-dawka');
    var linia = el('p', 'vpt-gw-line'), ostrz = el('p', 'vpt-gw-warn'), notki = el('div', 'vpt-meta vpt-gw-notes'), pen = el('div', 'vpt-gw-pen');
    pen.setAttribute('role', 'note');
    c.e.linia = linia; c.e.ostrz = ostrz; c.e.notki = notki; c.e.pen = pen;

    var box = el('div', 'vpt-gw-box'), rzad = el('div', 'vpt-gw-period'), et = el('span', 'vpt-gw-plabel', TEKSTY.wydanie);
    et.id = idPola(c, 'wydanie');
    var grupa = el('div', 'vpt-gw-chips');
    grupa.setAttribute('role', 'group'); grupa.setAttribute('aria-label', TEKSTY.okresGrupa);
    [['90', '90 dni'], ['180', '180 dni'], ['inny', TEKSTY.okresInny]].forEach(function (x) {
      var b = el('button', 'vpt-gw-chip', x[1]);
      b.type = 'button'; b.dataset.gw = 'okres-' + x[0];
      grupa.appendChild(b); c.e['okres' + x[0]] = b;
    });
    rzad.append(et, grupa);
    var inny = el('div', 'vpt-gw-custom');
    inny.append(pole(c, 'dni', TEKSTY.liczbaDni, { numeric: true }), zamiana(), pole(c, 'data', TEKSTY.dataKontroli, { typ: 'date' }));
    c.e.inny = inny;
    var blad = el('p', 'vpt-gw-perr'), zap = el('p', 'vpt-gw-supply'), kontrola = el('p', 'vpt-gw-control'), start = el('p', 'vpt-gw-start'),
      chpl = el('p', 'vpt-gw-chpl'), akcje = el('div', 'vpt-gw-actions'), status = el('p', 'vpt-gw-status');
    status.setAttribute('role', 'status');
    var kop = przycisk('', TEKSTY.kopiuj, 'kopiuj', 'kopiuj'), plan = przycisk('', TEKSTY.zaplanuj, 'zaplanuj', 'kalendarz');
    plan.setAttribute('aria-haspopup', 'dialog');
    akcje.append(kop, status);
    if (!we.kalkulator) kop.after(plan);   // bez pacjenta nie ma kontroli do zaplanowania
    c.e.box = box;
    c.e.blad = blad; c.e.zap = zap; c.e.kontrola = kontrola; c.e.start = start; c.e.chpl = chpl; c.e.kopiuj = kop; c.e.zaplanuj = plan; c.e.status = status;
    box.append(rzad, inny, blad, zap, kontrola, start, chpl, akcje);
    tresc.append(grid, linia, ostrz, notki, pen, box);
    if (we.kalkulator) {
      var kom = c.e.ostrzMasa = el('p', 'vpt-gw-warn');
      kom.id = idPola(c, 'masa-k'); kom.hidden = true;
      kom.setAttribute('role', 'status');
      c.e.masa.setAttribute('aria-describedby', c.e.masaJ.id + ' ' + kom.id);
      linia.after(kom);
    }
    root.appendChild(tresc);
  }

  function zbudujBezMasy(c, we) {
    c.root.appendChild(naglowek(c, we, null));
    if (we.koniec && !c.B.rozwiniety) return;
    var p = el('p', 'vpt-gw-nomass'), t = el('span');
    p.id = idPola(c, 'tresc');
    p.appendChild(ikona('uwaga'));
    if (we.tryb === 'wizyta') {
      var link = el('button', 'vpt-ghp-link', TEKSTY.bezMasyLink);
      link.type = 'button'; link.dataset.gw = 'analiza';
      t.append(TEKSTY.bezMasyPrzed, link, TEKSTY.bezMasyPo);
    } else t.textContent = TEKSTY.bezMasyOdczyt;
    p.appendChild(t);
    c.root.appendChild(p);
  }

  // 5a (decyzja E5 6, makieta E5-6): „Wydanie leku” Karty w oknie — bez pól i bez „Zaplanuj kontrolę”; zostaje
  // „Kopiuj zalecenia”. Stopka mówi, gdzie obliczyć dawkę.
  function zbudujOstatnie(c, we) {
    var B = c.B, m = W(), wy = B.wynik, o = B.o;
    c.root.appendChild(naglowek(c, { koniec: null }, TEKSTY.ostatnie(we.data, m.fmt(B.masa, 2))));
    var tresc = el('div', 'vpt-gw-body vpt-gw-last');
    tresc.id = idPola(c, 'tresc');
    // Linia: preparat · dawka podawana · dawka na kg (= tygodniowa) · dawka tygodniowa — jak odznaki ramki dawki.
    var linia = el('p', 'vpt-gw-line'), p = wy.podsumowanie, odz = p.odznaki.slice();
    if (odz.length > 1 && /^= /.test(odz[1])) odz.splice(0, 2, odz[0] + ' ' + odz[1]);
    linia.appendChild(d.createTextNode(B.s.lek + ' · '));
    var reszta = el('span');
    liniaZPogrubieniem(reszta, [p.glowna].concat(odz));
    linia.appendChild(reszta);
    tresc.appendChild(linia);
    if (o) {
      var zap = el('p', 'vpt-gw-supply');
      zap.append(TEKSTY.wydanieNa(o.dni) + o.linia.przed, el('b', '', String(o.linia.sztuki)), o.linia.po);
      var kontrola = el('p', 'vpt-gw-control');
      kontrola.append(TEKSTY.proponowana, el('b', '', dataTekst(o.dataKontroli)));
      tresc.append(zap, kontrola);
      if (o.tekstRozpoczecia) tresc.appendChild(el('p', 'vpt-gw-start', o.tekstRozpoczecia));
    }
    var akcje = el('div', 'vpt-gw-actions'), status = el('p', 'vpt-gw-status');
    status.setAttribute('role', 'status');
    var kop = przycisk('', TEKSTY.kopiuj, 'kopiuj', 'kopiuj');
    kop.disabled = !o;
    akcje.append(kop, status);
    c.e.kopiuj = kop; c.e.status = status;
    tresc.append(akcje, el('p', 'vpt-meta vpt-gw-last-foot', TEKSTY.ostatnieStopka));
    c.root.appendChild(tresc);
    pokazStatus(status, B.status);
  }

  // Liczba w pogrubieniu na początku części linii („= 0,162 mg/kg/tydz …”).
  function liniaZPogrubieniem(cel, czesci) {
    cel.replaceChildren();
    czesci.forEach(function (t, i) {
      if (i) cel.appendChild(d.createTextNode(' · '));
      var m = /^(=\s)?(\d[\d,]*)(.*)$/.exec(t);
      if (!m) { cel.appendChild(d.createTextNode(t)); return; }
      if (m[1]) cel.appendChild(d.createTextNode(m[1]));
      cel.appendChild(el('b', '', m[2]));
      cel.appendChild(d.createTextNode(m[3]));
    });
  }
  function liniaDawki(cel, B) {
    var wy = B.wynik, p = wy.podsumowanie, lek = B.s.lek;
    if (/^Ngenla/.test(lek)) {
      if (p.podzial) {
        var i = p.podzial.indexOf(': ');
        cel.replaceChildren(p.podzial.slice(0, i + 2), el('b', '', p.podzial.slice(i + 2)));
      } else liniaZPogrubieniem(cel, ['= ' + p.odznaki[0]]);
    } else if (B.program === 'IGF-1') {
      liniaZPogrubieniem(cel, [p.glowna, p.odznaki[0]]);
    } else liniaZPogrubieniem(cel, p.odznaki.slice(1));
  }
  function jednostki(B) {
    var lek = B.s.lek, tyg = /^Ngenla/.test(lek), naPodanie = B.program === 'IGF-1' && B.s.widoczne.kgNaPodanie;
    return { podawana: naPodanie ? 'mg' : tyg ? 'mg/tydz' : 'mg/d', kg: tyg ? 'mg/kg/tydz' : 'mg/kg/d', kgNaPodanie: 'mg/kg na podanie',
      etykietaPodawanej: naPodanie ? TEKSTY.dawkaNaPodanie : TEKSTY.dawkaPodawana };
  }
  function ustawPole(c, nazwa, wartosc) {
    var input = c.e[nazwa];
    if (!input || d.activeElement === input) return;
    var v = doPola(wartosc);
    if (input.value !== v) input.value = v;
  }
  function pokazStatus(cel, status) {
    cel.replaceChildren();
    cel.className = 'vpt-gw-status' + (status ? ' is-' + status.ton : '');
    if (!status) return;
    cel.appendChild(ikona(status.ton === 'ok' ? 'ok' : 'uwaga', 18));
    cel.appendChild(el('span', '', status.tekst));
  }

  function ustawOstrzezenie(cel, tekst) {
    cel.hidden = !tekst;
    cel.replaceChildren();
    if (tekst) cel.append(ikona('uwaga', 18), el('span', '', tekst));
  }
  // Kalkulator bez pacjenta: pole masy, linia „dawka była ustalona dla innej masy” i widok bez wyniku (bez masy albo
  // z masą poza zakresem nie ma dawki, wydania leku ani czego kopiować). Zwraca true, gdy jest wynik do pokazania.
  function odswiezKalkulator(c, j) {
    var B = c.B, s = B.s, bezMasy = !!B.wynik.brakMasy, tekst = '';
    ustawPole(c, 'masa', B.masaTekst);
    c.e.masa.setAttribute('aria-invalid', B.masaBlad ? 'true' : 'false');
    if (B.masaBlad) tekst = TEKSTY.masaBledna;
    else if (B.masaDawki === s.masa) B.mgDawki = parseFloat(s.pola.podawana);
    else if (!bezMasy && s.kotwica === 'podawana' && B.masaDawki > 0) {
      tekst = TEKSTY.dawkaZInnejMasy(W().fmt(B.mgDawki, 3) + '\u00a0' + j.podawana + (s.widoczne.kgNaPodanie ? ' na podanie' : ''),
        W().fmt(B.masaDawki, 2));
    }
    // Ta sama treść zostaje w miejscu: czytnik ekranu nie powtarza jej po każdym znaku wpisanym w innym polu.
    if (c.e.ostrzMasa.textContent !== tekst) ustawOstrzezenie(c.e.ostrzMasa, tekst);
    c.e.box.hidden = bezMasy;
    c.e.linia.hidden = bezMasy && !!B.masaBlad;
    c.e.linia.classList.toggle('is-hint', bezMasy);
    if (!bezMasy) return true;
    c.e.linia.textContent = TEKSTY.wpiszMase;
    ustawOstrzezenie(c.e.ostrz, '');
    c.e.notki.replaceChildren(el('span', '', s.notatka));
    odswiezWstrzykiwacz(c, null);
    return false;
  }

  function odswiezPelny(c) {
    var B = c.B, we = c.we, wy = B.wynik, s = B.s, j = jednostki(B), odczyt = we.tryb !== 'wizyta';
    if (!c.e.preparat) return;
    if (c.e.meta) c.e.meta.textContent = masaTekst(we);
    if (c.e.ostatni) {
      c.e.ostatni.textContent = ostatniPunktTekst(we.lista);
      c.e.ostatni.hidden = !c.e.ostatni.textContent;
    }
    if (c.e.preparat.value !== s.lek) c.e.preparat.value = s.lek;
    c.e.podawanaPole.hidden = !s.widoczne.podawana;
    c.e.kgPole.hidden = !s.widoczne.kg;
    c.e.kgNaPodaniePole.hidden = !s.widoczne.kgNaPodanie;
    c.e.swapDawka.hidden = !s.widoczne.podawana;
    c.e.podawanaEt.textContent = j.etykietaPodawanej;
    [['podawanaJ', j.podawana], ['kgJ', j.kg], ['kgNaPodanieJ', j.kgNaPodanie]].forEach(function (x) {
      var u = c.e[x[0]];
      u.textContent = x[1];
      // Miejsce na jednostkę w polu: klasa długości (bez stylów wpisanych w element).
      u.parentNode.dataset.dl = x[1].length <= 4 ? 's' : x[1].length <= 7 ? 'm' : x[1].length <= 10 ? 'l' : 'xl';
    });
    c.e.grid.classList.toggle('is-napodanie', !!s.widoczne.kgNaPodanie);
    // Długa jednostka (mg/kg/tydz, mg/kg na podanie) nie mieści się obok wartości w wąskim polu: na telefonie pola dawki
    // idą wtedy jedno pod drugim (CSS kontenera vpt-gw).
    c.e.grid.classList.toggle('is-dlugie', /^(?:l|xl)$/.test(c.e.kgJ.parentNode.dataset.dl || '') || !!s.widoczne.kgNaPodanie);
    POLA.forEach(function (p) {
      ustawPole(c, p, s.edycja[p] && B.tekst[p] != null ? B.tekst[p] : wartoscPola(c, p));
    });
    c.e.kg.placeholder = doPola(we.kalkulator ? podpowiedzKg(s, wy.brakMasy) : s.placeholderKg);
    if (we.kalkulator && !odswiezKalkulator(c, j)) return;
    liniaDawki(c.e.linia, B);
    ustawOstrzezenie(c.e.ostrz, wy.ostrzezenie);
    // Notki pod linią: krok wstrzykiwacza tylko przy Ngenli (decyzja 2026-12-07), zaokrąglenie, zalecana dawka programu,
    // przy Increleksie — sposób podania.
    var notki = [];
    if (/^Ngenla/.test(s.lek) && wy.krok) notki.push(wy.krok);
    if (wy.zaokraglenie) notki.push(wy.zaokraglenie);
    if (s.notatka) notki.push(s.notatka);
    if (wy.podsumowanie.notka) notki.push(wy.podsumowanie.notka);
    c.e.notki.replaceChildren.apply(c.e.notki, notki.map(function (t) { return el('span', '', t); }));
    odswiezWstrzykiwacz(c, wy.wstrzykiwacz);
    // Okres
    ['90', '180', 'inny'].forEach(function (r) { c.e['okres' + r].setAttribute('aria-pressed', B.okres.rodzaj === r ? 'true' : 'false'); });
    var o = B.o, inny = B.okres.rodzaj === 'inny';
    c.e.inny.hidden = !inny;
    if (inny) {
      ustawPole(c, 'dni', B.okres.zrodlo === 'dni' ? B.okres.dni : (o && o.dni > 0 ? String(o.dni) : ''));
      var dataPola = B.okres.zrodlo === 'data' ? B.okres.data : (o && !o.blad ? o.dataKontroliISO : '');
      if (d.activeElement !== c.e.data && c.e.data.value !== dataPola) c.e.data.value = dataPola;
      c.e.data.min = W().dataISO(new Date());
    }
    var blad = o && o.blad ? ({ pusty: TEKSTY.okresPusty, dni: TEKSTY.okresDni, data: TEKSTY.okresData, wczesna: TEKSTY.okresWczesna })[o.blad] || TEKSTY.okresData : '';
    c.e.blad.textContent = blad; c.e.blad.hidden = !blad;
    c.e.blad.classList.toggle('is-hint', !!o && o.blad === 'pusty');
    if (c.e.dni) c.e.dni.setAttribute('aria-invalid', o && (o.blad === 'dni') ? 'true' : 'false');
    if (c.e.data) c.e.data.setAttribute('aria-invalid', o && (o.blad === 'wczesna' || o.blad === 'data') ? 'true' : 'false');
    var ok = !!o && !o.blad;
    c.e.zap.hidden = !ok;
    if (ok) c.e.zap.replaceChildren(o.linia.przed, el('b', '', String(o.linia.sztuki)), o.linia.po);
    c.e.kontrola.hidden = !ok || inny;
    if (ok && !inny) c.e.kontrola.replaceChildren(TEKSTY.proponowana, el('b', '', dataTekst(o.dataKontroli)));
    c.e.start.hidden = !ok || !o.tekstRozpoczecia;
    c.e.start.textContent = ok ? o.tekstRozpoczecia : '';
    c.e.chpl.textContent = wy.notkaOpakowan || '';
    c.e.chpl.hidden = !wy.notkaOpakowan;
    c.e.kopiuj.disabled = !ok;
    // „Tylko odczyt”: „Zaplanuj kontrolę” nieaktywne, bez notki (decyzja 2026-12-07).
    c.e.zaplanuj.disabled = !ok || odczyt || !w.VildaGhTerminarz || !w.VildaVault;
    pokazStatus(c.e.status, B.status);
  }
  function odswiezWstrzykiwacz(c, msg) {
    var k = msg ? JSON.stringify(msg) : '';
    if (c.penKlucz === k) return;
    c.penKlucz = k;
    var pen = c.e.pen;
    pen.replaceChildren(); pen.hidden = !msg;
    if (!msg) return;
    var tekst = el('div', 'vpt-gw-pen-copy');
    if (msg.tytul) tekst.appendChild(el('strong', '', msg.tytul));
    if (msg.tekst) tekst.appendChild(el('span', '', msg.tekst));
    if (msg.przyciski && msg.przyciski.length) {
      var rzad = el('div', 'vpt-gw-pen-actions');
      msg.przyciski.forEach(function (x, i) {
        var b = przycisk(i ? 'vpt-gw-quiet' : '', x.etykieta, 'pen-' + x.akcja);
        b.dataset.gwLek = x.lek;
        rzad.appendChild(b);
      });
      tekst.appendChild(rzad);
    }
    pen.append(ikona('uwaga'), tekst);
  }

  // Rysowanie od nowa (zmiana widoku, preparatu z listą pól, rozwinięcie); pola i fokus wracają z pamięci.
  function rysuj(c) {
    if (c.zniszczony) return;
    rysujWidok(c);
    planujPonowienie(c);
  }
  function rysujWidok(c) {
    var we = zbierz(c);
    c.we = we;
    var widok = we.widok;
    c.root.replaceChildren(); c.e = {}; c.penKlucz = null;
    c.slot.hidden = widok === 'ukryty';
    if (widok === 'ukryty') { c.B = null; return; }
    if (widok === 'blad' || widok === 'czeka') {
      c.B = null;
      c.root.append(naglowek(c, { koniec: null }, null), el('p', 'vpt-meta', widok === 'blad' ? TEKSTY.bladModulu : TEKSTY.wczytywanie));
      return;
    }
    if (widok === 'ostatniePusto') {
      c.B = null;
      c.root.append(naglowek(c, { koniec: null }, null), el('p', 'vpt-meta vpt-gw-last-empty', TEKSTY.ostatniePusto));
      return;
    }
    if (widok === 'ostatnie') { c.B = we.B; zbudujOstatnie(c, we); return; }
    c.B = stanBloku(we);
    if (widok === 'bezMasy') { zbudujBezMasy(c, we); return; }
    przelicz(c.B);
    if (c.B.wynik.brakMasy && !we.kalkulator) { zbudujBezMasy(c, we); return; }
    zbudujPelny(c, we);
    odswiezPelny(c);
  }
  // Lekki odczyt bez przebudowy (masa z formularza, obliczenie zapisane w wizycie): przebudowa tylko przy zmianie widoku.
  function odswiez(c) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    bezPrzesuniecia(c, function () {
      var we = zbierz(c);
      if (we.widok === 'ostatnie' || we.widok === 'ostatniePusto') {
        if (!c.we || we.widok !== c.we.widok || we.klucz !== c.we.klucz) { zachowajFokus(c); rysuj(c); przywrocFokus(c); }
        return;
      }
      if (!c.we || we.widok !== c.we.widok || we.klucz !== c.we.klucz || we.koniec !== c.we.koniec || we.nowe !== c.we.nowe || !c.B
        || !c.e.preparat || stany.get(we.klucz) !== c.B || c.B.program !== we.program) { zachowajFokus(c); rysuj(c); przywrocFokus(c); return; }
      c.we = we;
      stanBloku(we);
      przelicz(c.B);
      odswiezPelny(c);
      planujPonowienie(c);
    });
  }
  // Stan przejściowy formularza: ponowny odczyt za PONOWIENIE_MS (formularz wypełniany bez zdarzenia „change”). Po
  // LIMIT_PONOWIEN próbach jeszcze jedna, czytająca formularz, jaki jest (stan trwały: c.luzno), potem koniec prób.
  function planujPonowienie(c) {
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    if (c.zniszczony || !c.we || !c.we.przejsciowy) { c.ponowienia = 0; return; }
    c.ponowienia = (c.ponowienia || 0) + 1;
    if (c.ponowienia > LIMIT_PONOWIEN) {
      if (c.luzno) return;
      c.luzno = true;
    }
    c.ponowienie = w.setTimeout(function () { c.ponowienie = 0; odswiez(c); }, PONOWIENIE_MS);
  }
  // Zmiana wysokości bloku bez działania lekarza w bloku (odczyt formularza, zapis obliczenia, stan przejściowy) nie
  // przesuwa elementu z fokusem pod blokiem (np. przycisku bloku „Punkty leczenia”): przewinięcie o tyle, o ile się
  // przesunął. Karta ma wyłączone kotwiczenie przewijania przeglądarki (overflow-anchor: none).
  function bezPrzesuniecia(c, fn) {
    var a = d.activeElement, kotwica = null, przed = 0;
    if (a && a !== d.body && c.slot && !c.slot.contains(a) && (c.slot.compareDocumentPosition(a) & 4)) {
      kotwica = a; przed = a.getBoundingClientRect().top;
    }
    fn();
    if (!kotwica || !kotwica.isConnected) return;
    var delta = kotwica.getBoundingClientRect().top - przed;
    if (Math.abs(delta) < 1) return;
    // Bez animacji (arkusz może mieć scroll-behavior: smooth) — element nie „odpływa” na chwilę.
    var p = przewijany(kotwica);
    if (p) p.scrollTo({ top: p.scrollTop + delta, behavior: 'instant' }); else w.scrollBy({ top: delta, behavior: 'instant' });
  }
  function przewijany(el) {
    for (var n = el.parentElement; n && n !== d.body && n !== d.documentElement; n = n.parentElement) {
      var o = w.getComputedStyle(n).overflowY;
      if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return null;
  }
  function poZmianie(c) {
    c.B.status = null;
    przelicz(c.B);
    odswiezPelny(c);
  }

  // ---------- kalkulator bez pacjenta: masa ----------
  // Zakres jak w polach masy formularzy (2–300 kg); poza nim nie ma wyniku. Komunikat po wyjściu z pola, a powyżej 300 kg
  // od razu (dalsze cyfry już tego nie poprawią), żeby nie migał przy pisaniu. Dawka podawana ustalona przez lekarza
  // zostaje przy zmianie masy, jak w Karcie i DocPro; B.masaDawki to masa, dla której powstała, a B.mgDawki — ta dawka.
  // Dawka wpisana bez masy (B.wpis) liczy się po każdej zmianie masy i preparatu tak, jakby lekarz wpisał ją teraz: razem
  // z zaokrągleniem i jego notką. Dawka w mg wiąże się z pierwszą podaną masą, dawka na kg zostaje dawką na kg.
  function masaKalkulatora(B, tekst, gotowe) {
    var m = W(), t = String(tekst || '').trim(), kg = /^\d+(?:[.,]\d*)?$/.test(t) ? parseFloat(doModelu(t)) : NaN;
    var ok = kg >= 2 && kg <= 300;
    B.masaTekst = gotowe && ok ? doPola(kg) : tekst;
    B.masaBlad = t !== '' && !ok && (gotowe || kg > 300);
    B.pomiar = { masa: ok ? kg : null };
    // Bez masy propozycja programu wraca do pól jak na początku, a dawka lekarza zostaje. Dawki, która zaokrągliła się do
    // 0 mg, nie ma czego zostawiać: nowa masa zaczyna od propozycji.
    var podana = B.s.kotwica === 'podawana', zero = podana && !(parseFloat(B.s.pola.podawana) > 0);
    if (zero || (!ok && !podana && B.s.doctorPerKgDose == null)) { B.s = m.nowy({ program: B.program, lek: B.s.lek, masa: null }); B.masaDawki = null; }
    m.ustawMase(B.s, B.pomiar.masa);
    if (B.wpis) m.wpisz(B.s, B.wpis.pole, B.wpis.tekst);
    if (gotowe && ok && B.wpis && B.wpis.pole === 'podawana') { B.masaDawki = kg; B.wpis = null; }
  }
  // Bez masy mg i mg/kg nie dają się przeliczyć: pokazujemy tylko dawkę, którą wpisał lekarz (drugie pole puste), a bez
  // wpisu — propozycję programu z tyloma miejscami po przecinku, co z masą (SGA: 0,036, nie 0,03571428571428571).
  function dawkaKg3(t) { return parseFloat(t) > 0 ? String(Number(parseFloat(t).toFixed(3))) : t; }
  function poleBezMasy(s, p) {
    if (s.kotwica === 'podawana') return p === 'podawana' ? s.pola.podawana : '';
    if (p === 'podawana') return '';
    if (s.doctorPerKgDose == null) return dawkaKg3(p === 'kgNaPodanie' ? s.placeholderKg / 2 : s.placeholderKg);
    return String(p === 'kgNaPodanie' ? s.doctorPerKgDose / 2 : s.doctorPerKgDose);
  }
  function wartoscPola(c, p) { return c.we.kalkulator && c.B.wynik.brakMasy ? poleBezMasy(c.B.s, p) : c.B.s.pola[p]; }
  function podpowiedzKg(s, bezMasy) { return bezMasy && s.kotwica === 'podawana' ? '' : dawkaKg3(s.placeholderKg); }
  // Zmiana preparatu (z listy albo „Zmień na …”): dawka lekarza zostaje, gdy nowy preparat ma tę samą jednostkę. Dawkę
  // w mg przy podanej masie przenosi model (zmienLek), a dawkę wpisaną bez masy — ta funkcja, z tego, co wpisał lekarz.
  function zmienPreparat(B, lek) {
    var m = W(), s = B.s, bezMasy = B.wynik && B.wynik.brakMasy;
    var wpis = B.wpis || (bezMasy && s.kotwica === 'podawana' ? { pole: 'podawana', tekst: s.pola.podawana } : null);
    var jednostka = wpis && jednostki(B)[wpis.pole];
    if (!m.zmienLek(s, lek)) return false;
    B.tekst = { podawana: null, kg: null, kgNaPodanie: null };
    if (wpis && jednostka === jednostki(B)[wpis.pole]) m.wpisz(s, wpis.pole, wpis.tekst); else B.wpis = null;
    return true;
  }

  // ---------- zdarzenia ----------
  function poleWpisu(t) { return t && t.dataset ? t.dataset.gw : ''; }
  function naInput(c, ev) {
    var t = ev.target, n = poleWpisu(t), B = c.B, m = W();
    if (!B || !n) return;
    if (n === 'masa') {
      masaKalkulatora(B, t.value, false);
      poZmianie(c);
    } else if (POLA.indexOf(n) >= 0) {
      B.tekst[n] = t.value;
      m.wpisz(B.s, n, doModelu(t.value));
      B.masaDawki = B.s.masa;
      B.wpis = c.we.kalkulator && B.s.masa == null ? { pole: n, tekst: doModelu(t.value) } : null;
      poZmianie(c);
    } else if (n === 'dni') {
      B.okres.dni = t.value.trim(); B.okres.zrodlo = 'dni';
      poZmianie(c);
    } else if (n === 'data') {
      B.okres.data = t.value; B.okres.zrodlo = 'data';
      poZmianie(c);
    }
  }
  function naChange(c, ev) {
    var t = ev.target, n = poleWpisu(t), B = c.B, m = W();
    if (!B || !n) return;
    if (n === 'program') {
      // 5a (decyzja E5 5): nowy program — stan od nowa (preparat domyślny programu, dawka z propozycji), zapis obliczenia.
      var programy = m.programy();
      if (!B.nowe || programy.indexOf(t.value) < 0 || t.value === B.program) return;
      B.program = t.value;
      B.s = m.nowy({ program: B.program, lek: m.preparatDomyslny(B.program), masa: B.pomiar && B.pomiar.masa });
      B.tekst = { podawana: null, kg: null, kgNaPodanie: null }; B.status = null; B.masaDawki = null; B.wpis = null;
      m.przelicz(B.s);
      zachowajFokus(c); rysuj(c); przywrocFokus(c);
      zapisz(c);
      return;
    }
    if (n === 'masa') { masaKalkulatora(B, t.value, true); t.value = B.masaTekst; poZmianie(c); return; }
    if (n === 'preparat') {
      if (!zmienPreparat(B, t.value)) return;
      poZmianie(c);
      zapisz(c);
      return;
    }
    if (POLA.indexOf(n) >= 0 || n === 'dni' || n === 'data') zapisz(c);
  }
  function naFokus(c, ev, czy) {
    var n = poleWpisu(ev.target), B = c.B;
    if (!B || POLA.indexOf(n) < 0) return;
    W().fokus(B.s, n, czy);
    if (czy) { B.tekst[n] = ev.target.value; return; }
    // Wyjście z pola (blur DocPro): przeliczenie i wartość pola w zapisie z przecinkiem.
    B.tekst[n] = null;
    poZmianie(c);
    var v = doPola(wartoscPola(c, n));
    if (ev.target.value !== v) ev.target.value = v;
  }
  function naKlik(c, ev) {
    var b = ev.target.closest ? ev.target.closest('button[data-gw]') : null;
    if (!b || !c.root.contains(b) || b.disabled) return;
    var a = b.dataset.gw, B = c.B, m = W();
    if (a === 'rozwin') {
      if (!B) return;
      B.rozwiniety = !B.rozwiniety;
      rysuj(c);
      var t = c.root.querySelector('[data-gw="rozwin"]');
      if (t) t.focus({ preventScroll: true });
      return;
    }
    if (a === 'analiza') {
      var G = w.VildaHomeGabinet;
      if (G && typeof G.showAnalysis === 'function') G.showAnalysis();
      return;
    }
    if (!B) return;
    if (a.indexOf('okres-') === 0) {
      var r = a.slice(6);
      if (B.okres.rodzaj === r) return;
      B.okres.rodzaj = r;
      poZmianie(c);
      zapisz(c);
      return;
    }
    if (a === 'pen-zmien') {
      if (!zmienPreparat(B, b.dataset.gwLek)) return;
      poZmianie(c);
      zapisz(c);
      if (c.e.preparat) c.e.preparat.focus({ preventScroll: true });
      return;
    }
    if (a === 'pen-zostaw') {
      if (!m.pozostaw(B.s, b.dataset.gwLek)) return;
      poZmianie(c);
      zapisz(c);
      if (c.e.kopiuj) c.e.kopiuj.focus({ preventScroll: true });
      return;
    }
    if (a === 'kopiuj') { kopiuj(c); return; }
    if (a === 'zaplanuj') otworzOkno(c, b);
  }
  // Enter w polu liczby zapisuje obliczenie (jak zmiana pola), bez wysyłania formularza.
  function naKlawisz(c, ev) {
    if (ev.key !== 'Enter' || !c.B) return;
    var n = poleWpisu(ev.target);
    if (POLA.indexOf(n) < 0 && n !== 'dni') return;
    ev.preventDefault();
    zapisz(c);
  }

  function ustawStatus(pid, klucz, status) {
    var B = stany.get(klucz);
    if (B) B.status = status;
    bloki.forEach(function (c) {
      if (c.ctx.patientId === pid && c.B === B && c.e.status) pokazStatus(c.e.status, status);
    });
  }
  function kopiuj(c) {
    var B = c.B, m = W(), S = w.VildaSchowek;
    if (!B || !B.o || B.o.blad || !S || typeof S.kopiuj !== 'function') return;
    var tekst = m.tekstZalecen(B.s, B.o), ostrzezenie = m.ostrzezenieKopii(B.s), pid = c.ctx.patientId, klucz = B.klucz;
    if (!tekst) return;
    zapisz(c);
    // P-GH-INIEKCJE-ZALECENIA: ostrzeżenie dla lekarza zamiast zwykłego potwierdzenia (jak DocPro).
    S.kopiuj(tekst).then(function () {
      ustawStatus(pid, klucz, ostrzezenie ? { ton: 'ostrzezenie', tekst: ostrzezenie } : { ton: 'ok', tekst: TEKSTY.skopiowano });
    }, function () { ustawStatus(pid, klucz, { ton: 'blad', tekst: TEKSTY.bladKopii }); });
  }

  // ---------- fokus przy przebudowie Karty ----------
  function zachowajFokus(c) {
    var a = d.activeElement;
    if (!c.root || !a || !c.root.contains(a) || !a.dataset || !a.dataset.gw || !c.B) return;
    var start, koniec;
    try { start = a.selectionStart; koniec = a.selectionEnd; } catch (e) { start = koniec = null; }
    fokus = { pid: c.ctx.patientId, klucz: c.B.klucz, nazwa: a.dataset.gw, start: start, koniec: koniec, czas: Date.now() };
  }
  function przywrocFokus(c) {
    var f = fokus;
    if (!f || f.pid !== c.ctx.patientId || !c.B || f.klucz !== c.B.klucz) return;
    if (Date.now() - f.czas > 10000) { fokus = null; return; }
    if (!c.root.isConnected) return;   // gospodarz jeszcze nie wstawił sekcji — próba w mikrozadaniu
    fokus = null;
    var a = d.activeElement;
    if (a && a !== d.body && a !== d.documentElement && !c.root.contains(a)) { zwolnijPole(c, f.nazwa); return; }
    var cel = c.root.querySelector('[data-gw="' + f.nazwa + '"]');
    if (!cel || cel.disabled || !cel.getClientRects().length) { zwolnijPole(c, f.nazwa); return; }
    cel.focus({ preventScroll: true });
    if (f.start != null) { try { cel.setSelectionRange(f.start, f.koniec); } catch (e) { /* pole bez zaznaczenia */ } }
  }
  // Pole, do którego fokus nie wrócił: wpis lekarza przestaje być „w toku” (jak wyjście z pola).
  function zwolnijPole(c, nazwa) {
    if (!c.B || POLA.indexOf(nazwa) < 0 || !c.B.s.edycja[nazwa]) return;
    W().fokus(c.B.s, nazwa, false); c.B.tekst[nazwa] = null;
    if (c.e.preparat) poZmianie(c);
  }
  d.addEventListener('focusin', function (ev) {
    if (!fokus || ev.target === d.body || ev.target === d.documentElement) return;
    var wBloku = false;
    bloki.forEach(function (c) { if (c.root && c.root.contains(ev.target)) wBloku = true; });
    if (!wBloku) fokus = null;
  }, true);

  // ---------- okno „Dodaj wizytę kontrolną” (DocPro _tzOpenVisitModal) ----------
  function wiersz(dl, klucz, wartosc) {
    var r = el('div', 'vpt-gw-row'), dt = el('dt', '', klucz), dd = el('dd', '');
    if (wartosc != null) {
      if (Array.isArray(wartosc)) dd.append.apply(dd, wartosc); else dd.append(wartosc);
    }
    r.append(dt, dd); dl.appendChild(r);
    return dd;
  }
  function znaczek(tekst, klasa) { return el('span', 'vpt-gw-badge ' + klasa, tekst); }
  function otworzOkno(c, opener) {
    var B = c.B, we = c.we, m = W(), T = w.VildaGhTerminarz, V = w.VildaVault;
    if (!B || !we || we.tryb !== 'wizyta' || !B.o || B.o.blad || okno || !T || !V || typeof V.savePatientNote !== 'function') return;
    var dataKontroli = B.o.dataKontroli;
    if (!(dataKontroli instanceof Date) || isNaN(dataKontroli.getTime())) { ustawStatus(we.pid, B.klucz, { ton: 'blad', tekst: TEKSTY.bladDaty }); return; }
    zapisz(c);
    var v = m.wizytaKontrolna(B.s, we.pomiar, we.lista);
    if (!v) { ustawStatus(we.pid, B.klucz, { ton: 'blad', tekst: TEKSTY.brakDanychKontroli }); return; }
    var o = { c: c, ctx: c.ctx, pid: we.pid, klucz: B.klucz, v: v, data: dataKontroli, dataISO: m.dataISO(dataKontroli), opener: opener,
      abort: new w.AbortController(), zamkniete: false, zapisywanie: false, release: null, releaseBack: null, id: ++serial };
    var dialog = el('dialog', 'vpt-ghp-dialog vpt-gw-dialog');
    dialog.id = 'vhomeGhControlDialog';
    dialog.setAttribute('aria-modal', 'true');
    var tid = 'vptGwDlgTitle-' + o.id;
    dialog.setAttribute('aria-labelledby', tid);
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), h2 = el('h2', '', TEKSTY.oknoTytul);
    h2.id = tid; h2.tabIndex = -1;
    kopia.appendChild(h2);
    var x = el('button', 'vpt-ghp-close');
    x.type = 'button'; x.setAttribute('aria-label', TEKSTY.zamknij); x.dataset.gwOkno = 'zamknij'; x.appendChild(ikona('x'));
    head.append(kopia, x);
    var body = el('div', 'vpt-ghp-dbody vpt-gw-dbody'), dl = el('dl', 'vpt-gw-rows');
    if (c.ctx.patientLabel) wiersz(dl, TEKSTY.pacjent, c.ctx.patientLabel);
    wiersz(dl, TEKSTY.termin, dataTekst(dataKontroli));
    var czas = el('input', 'vpt-gw-input vpt-gw-time');
    czas.type = 'time'; czas.setAttribute('aria-label', TEKSTY.godzinaEtykieta);
    var dl2 = el('input', 'vpt-gw-input vpt-gw-dur');
    dl2.type = 'number'; dl2.value = '20'; dl2.min = '5'; dl2.max = '1440'; dl2.step = '5'; dl2.setAttribute('aria-label', TEKSTY.dlugoscEtykieta);
    var dlug = el('span', 'vpt-gw-durwrap'); dlug.append(dl2, el('span', 'vpt-meta', TEKSTY.min));
    var godz = el('span', 'vpt-gw-timewrap'); godz.append(czas, dlug);
    wiersz(dl, TEKSTY.godzina, godz);
    wiersz(dl, TEKSTY.typ, TEKSTY.typWizyty);
    var prep = [d.createTextNode(v.drug || '—'), znaczek(TEKSTY.podKlodka, 'is-lock'), el('span', 'vpt-gw-sub', TEKSTY.program(v.programLabel || '—'))];
    wiersz(dl, TEKSTY.preparat, prep);
    var dawka = v.mgKgDay != null ? T.liniaDawki(v, m.fmtNaPodanie(v.drug)) : '—';
    wiersz(dl, TEKSTY.dawka, [d.createTextNode(dawka), znaczek(TEKSTY.jawne, 'is-open')]);
    var pkt = (v.weight != null ? T.liczba(v.weight, 1) + ' kg' : '—') + ' · ' + (v.height != null ? T.liczba(v.height, 1) + ' cm' : '—')
      + (v.ageMonths != null ? ' · wiek ' + Math.floor(v.ageMonths / 12) + ' l ' + (v.ageMonths % 12) + ' mies' : '');
    wiersz(dl, TEKSTY.punktKontrolny, pkt);
    var notka = el('p', 'vpt-gw-dnote', TEKSTY.notkaOkna), blad = el('p', 'vpt-gw-derr');
    blad.setAttribute('role', 'alert'); blad.hidden = true;
    body.append(dl, notka, blad);
    var stopka = el('div', 'vpt-ghp-dfoot'), anuluj = przycisk('', TEKSTY.anuluj, null), dodaj = przycisk('vpt-primary', TEKSTY.dodaj, null);
    anuluj.dataset.gwOkno = 'anuluj'; dodaj.dataset.gwOkno = 'dodaj';
    stopka.append(anuluj, dodaj);
    dialog.append(head, body, stopka);
    o.dialog = dialog; o.czas = czas; o.dlugosc = dl2; o.dodaj = dodaj; o.blad = blad;
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); zamknijOkno(o, true); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, false); }, sygnal);
    dialog.addEventListener('keydown', function (e) { klawiszOkna(o, e); }, sygnal);
    dialog.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-gw-okno]') : null;
      if (!b) return;
      if (b.dataset.gwOkno === 'dodaj') dodajWizyte(o); else if (!o.zapisywanie) zamknijOkno(o, true);
    }, sygnal);
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = c.ctx.onDialog(dialog, { kind: 'gh-control', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { if (o.zapisywanie) return false; zamknijOkno(o, false); return true; },
        dispose: function () { if (!o.zamkniete) zamknijOkno(o, false); } });
      if (typeof release === 'function') o.release = release;
      var back = c.ctx.registerBack(function () { if (o.zapisywanie) return false; zamknijOkno(o, true); return true; });
      if (typeof back === 'function') o.releaseBack = back;
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, false); return; }
    (telefon() ? h2 : czas).focus({ preventScroll: true });
  }
  function klawiszOkna(o, e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!o.zapisywanie) zamknijOkno(o, true); return; }
    if (e.key !== 'Tab') return;
    var pola = Array.from(o.dialog.querySelectorAll('button, input')).filter(function (x) { return !x.disabled && x.getClientRects().length; });
    if (!pola.length) return;
    var a = d.activeElement, pierwsze = pola[0], ostatnie = pola[pola.length - 1], poza = !a || !o.dialog.contains(a) || pola.indexOf(a) < 0;
    if (e.shiftKey && (a === pierwsze || poza)) { e.preventDefault(); ostatnie.focus(); }
    else if (!e.shiftKey && (a === ostatnie || poza)) { e.preventDefault(); pierwsze.focus(); }
  }
  function zamknijOkno(o, oddajFokus) {
    if (!o || o.zamkniete) return;
    o.zamkniete = true;
    if (okno === o) okno = null;
    o.abort.abort();
    var releaseBack = o.releaseBack, release = o.release;
    o.releaseBack = null; o.release = null;
    if (releaseBack) { try { releaseBack(); } catch (e) { /* host już zwolnił powrót */ } }
    if (o.dialog.open) { try { o.dialog.close(); } catch (e) { /* okno już zamknięte */ } }
    if (release) { try { release(); } catch (e) { /* host już zwolnił okno */ } }
    o.dialog.remove();
    if (!oddajFokus) return;
    // Fokus na „Zaplanuj kontrolę” — także w bloku przebudowanym w czasie, gdy okno było otwarte.
    var cel = null;
    bloki.forEach(function (c) { if (c.ctx.patientId === o.pid && c.B && c.B.klucz === o.klucz && c.e.zaplanuj) cel = c.e.zaplanuj; });
    if (cel && cel.isConnected && !cel.disabled) cel.focus({ preventScroll: true });
  }
  function dodajWizyte(o) {
    if (o.zapisywanie || o.zamkniete) return;
    var V = w.VildaVault, T = w.VildaGhTerminarz, m = W();
    if (!o.ctx.isCurrent() || wybranyPacjent() !== o.pid) { zamknijOkno(o, false); return; }
    var dueTime = o.czas.value ? o.czas.value : null, durationMin = 20, dn = parseInt(o.dlugosc.value, 10);
    if (isFinite(dn) && dn >= 5 && dn <= 1440) durationMin = dn;
    o.zapisywanie = true; o.dodaj.disabled = true; o.blad.hidden = true;
    o.dialog.setAttribute('aria-busy', 'true');
    Promise.resolve().then(function () {
      return V.savePatientNote(T.wpis(o.pid, o.dataISO, dueTime, durationMin, o.v, m.fmtNaPodanie(o.v.drug)));
    }).then(function () {
      o.zapisywanie = false;
      zamknijOkno(o, true);
      ustawStatus(o.pid, o.klucz, { ton: 'ok', tekst: TEKSTY.dodano });
    }, function () {
      o.zapisywanie = false;
      if (o.zamkniete) return;
      o.dialog.removeAttribute('aria-busy');
      o.dodaj.disabled = false;
      o.blad.textContent = TEKSTY.bladDodania; o.blad.hidden = false;
    });
  }

  // ---------- montowanie ----------
  function zniszcz(c) {
    if (c.zniszczony) return;
    zachowajFokus(c);
    c.zniszczony = true;
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    c.abort.abort();
    bloki.delete(c);
    c.root = null; c.slot = null; c.e = {};
  }
  function renderInto(slot, ctx) {
    if (!slot || !ctx || typeof ctx.points !== 'function' || typeof ctx.isCurrent !== 'function') return null;
    var root = el('div', 'vpt-gw');
    var c = { id: ++serial, slot: slot, ctx: ctx, root: root, e: {}, B: null, we: null, zniszczony: false, abort: new w.AbortController(), penKlucz: null,
      ponowienie: 0, ponowienia: 0, luzno: false };
    root.setAttribute('aria-labelledby', 'vptGw' + c.id + '-tytul');
    root.setAttribute('role', 'region');
    slot.replaceChildren(root);
    var s = { signal: c.abort.signal };
    root.addEventListener('input', function (e) { naInput(c, e); }, s);
    root.addEventListener('change', function (e) { naChange(c, e); }, s);
    root.addEventListener('focusin', function (e) { naFokus(c, e, true); }, s);
    root.addEventListener('focusout', function (e) { naFokus(c, e, false); }, s);
    root.addEventListener('click', function (e) { naKlik(c, e); }, s);
    root.addEventListener('keydown', function (e) { naKlawisz(c, e); }, s);
    bloki.add(c);
    rysuj(c);
    // Sekcja trafia do dokumentu po powrocie z gospodarza (render Karty) — fokus wraca w mikrozadaniu.
    Promise.resolve().then(function () { if (!c.zniszczony) przywrocFokus(c); });
    return Object.freeze({
      destroy: function () { zniszcz(c); },
      // F (2026-12-10): blok zostaje przy renderze sekcji GH gospodarza — gospodarz prosi o ponowny odczyt stanu.
      odswiez: function () { if (!c.zniszczony) odswiez(c); },
      // „Wyczyść pola” kalkulatora bez pacjenta: ten blok od początku, bez zdarzenia, które czyści też inne narzędzia.
      wyczysc: function () { if (!c.zniszczony && c.B) { stany.delete(c.B.klucz); rysuj(c); } },
      // Blok nie wstrzymuje przebudowy Karty (wartości i fokus wracają z pamięci); okno kontroli żyje poza blokiem.
      isEditing: function () { return false; },
      requestClose: function () { return true; }
    });
  }

  // Masa i obliczenie mogą się zmienić bez przebudowy Karty (pomiar w Analizie, zapis i odtworzenie wizyty).
  var kolejka = false;
  function odswiezWszystkie() {
    if (kolejka) return;
    kolejka = true;
    Promise.resolve().then(function () { kolejka = false; bloki.forEach(odswiez); });
  }
  ['vilda:visit-gh-calculation-changed', 'vilda:home-encounter-changed', 'vilda:patient-loaded', 'vilda:main-session-restored',
    'vilda:state-restored'].forEach(function (typ) { d.addEventListener(typ, odswiezWszystkie); });
  ['input', 'change'].forEach(function (typ) {
    d.addEventListener(typ, function (e) { if (e.isTrusted && e.target && e.target.id === 'weight') masaRecznie = true; }, true);
  });
  d.addEventListener('change', function (e) {
    var id = e.target && e.target.id;
    if (id === 'weight' || id === 'height' || id === 'age' || id === 'ageMonths') odswiezWszystkie();
  }, true);
  function wyczysc() {
    stany.clear(); fokus = null;
    if (okno) zamknijOkno(okno, false);
  }
  d.addEventListener('vilda:user-state-cleared', wyczysc);
  w.addEventListener('vilda:user-state-cleared', wyczysc);

  w.VildaGhWydanieKarta = Object.freeze({
    wersja: 1,
    renderInto: renderInto,
    TEKSTY: TEKSTY
  });
})(typeof window !== 'undefined' ? window : null);
