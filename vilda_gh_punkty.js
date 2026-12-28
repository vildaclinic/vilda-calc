/* vilda_gh_punkty.js — wspólne API punktów terapii GH (VildaGhPunkty).
 *
 * P-GH-PUNKTY-API (2026-10-06, decyzja właściciela D4). Reguły punktu terapii GH: edycja punktu, punkt wsteczny,
 * zapis listy. Rata 1 odtworzyła je 1:1 z monitora (gh_therapy_monitor.js: He, ghAddRetroPoint, L) w czytelnej
 * postaci. Od raty 2 (2026-10-07) monitor z nich korzysta. Od raty 3 (D5) to jedyna kopia reguł: stary kod monitora
 * jest usunięty, a bez tego modułu monitor nie zapisuje punktu i prosi o odświeżenie strony.
 *
 * Rekord punktu (15 kluczy, kolejność nośna dla scalania w sejfie):
 *   id, type, ageYears, ageMonths, weight, height, boneAge, dose, doseUnit, drug, program, igf1, igf1Unit,
 *   igf1DaysSinceDose, doseAbs
 *   dose    = mg/kg/d (Ngenla: mg/kg/tydz) = dawka dobowa / masa ciała; Increlex: dobowa = 2 × dawka na podanie
 *   doseAbs = mg/d zawsze (Ngenla: dawka tygodniowa / 7)
 *
 * Funkcje czyste (bez DOM, magazynu i zdarzeń; zależności czytane dopiero przy wywołaniu: VildaGhDawka, wstrzykiwana
 * przez opcje.dawka, i reguła kursów VildaTrajectoryAnalysis.ghKursy w sprawdzRodzaj/dostepneRodzaje):
 * normalizujWiek, wiekLacznieMies, wiekMiesZPol, sprawdzRodzaj, dostepneRodzaje, sprawdzWartosci,
 * jednostkaDawki, dniIgf, polaZPodawanej, noweId, punkt, zmienWMiejscu, uszkodzone, bezUszkodzonych,
 * komunikatyUszkodzonych, od wersji 5 także sprawdzZmiane, sprawdzUsuniecie, usun (reguła kursów jak w sprawdzRodzaj)
 * i podawanaZPunktu (VildaGhDawka jak w polaZPodawanej, a dla punktu bez znanego preparatu tabela programów
 * VildaGhProgramyDane — obie czytane przy wywołaniu). Przyjmują liczby, jak monitor po parseFloat (polaZPodawanej parsuje pola sama).
 * Wyjątek: noweId pamięta w module ostatnio wydane id (P-GH-NOWE-ID), żeby kolejne id nigdy się nie powtórzyło.
 * opcje.dawka (polaZPodawanej, gotowe) — jedno znaczenie: brak klucza albo true → VildaGhDawka z okna; obiekt →
 * wstrzyknięty moduł; null/false → bez modułu. Moduł liczy się tylko z funkcją preparat; to samo kryterium
 * wyznacza × 2, bezModuluDawki i brak w gotowe.
 * Funkcje z efektami: wczytaj (pamięć modułu GH_THERAPY_POINTS), zapisz (= L() monitora: moduł → zdarzenie
 * vilda:therapy-points-changed → kanał gh-therapy-sync), gotowe (czy zależności są dostępne).
 *
 * Odczyt wieku kostnego pomiaru punktu (P-WIEK-KOSTNY-ODCZYT) dla list punktów Karty i DocPro — wiekKostny: listy (otwarty
 * formularz), zapisu (zapisana karta), rozbieznosci, opis i dopisek (ostrzeżenie). Niczego nie zmieniają ani nie zapisują;
 * reguły są w VildaTempoWzrastania (badaniaKostne), tu tylko ich wynik przy punktach.
 *
 * Czego moduł nie robi: przy ładowaniu niczego nie czyta i nie zapisuje (żadnego magazynu, kanału ani słuchacza);
 * nie normalizuje list z rekordu ani z sejfu; nie dopisuje punktu przy edycji (zmienWMiejscu); nie liczy dawki
 * nowego punktu z karty (zostaje w monitorze); nie dotyka mostka, IndexedDB ghTherapyDB ani resetu monitora.
 * Bez VildaGhDawka liczy jak dawny monitor bez tego modułu (Increlex bez × 2) i zwraca bezModuluDawki: true; monitor od
 * D6 (P-GH-DAWKA-BEZ-MODULU) w tym stanie nie zapisuje punktu, tylko prosi o odświeżenie strony.
 * Pusty wpis (null) na liście: zmienWMiejscu rzuca wyjątek tam, gdzie monitor (rata 2, decyzja właściciela 2026-10-07:
 * ściśle jak monitor); sprawdzRodzaj i dostepneRodzaje go pomijają (od P-GH-WZNOWIENIE część 2 liczą kursy z ghKursy,
 * dla której wpis niebędący obiektem nie jest punktem). Wołający i tak wstrzymują zapis przy uszkodzonych wpisach.
 * Uszkodzony wpis listy (P-GH-PUNKTY-USZKODZONE, rata 4): wpis, który nie jest obiektem (null, brak wartości,
 * liczba, napis, true/false) — nie niesie danych punktu. uszkodzone(lista) podaje ich indeksy, bezUszkodzonych(lista)
 * — nową listę bez nich (te same obiekty, ta sama kolejność), komunikatyUszkodzonych(n) — teksty dla lekarza.
 * Pozostałe funkcje działają przy takim wpisie bez zmian: monitor wstrzymuje zapis, zanim sięgnie po reguły.
 * wersja: 1 — rata 1 (null pomijany, bez opcje.blad); 2 — rata 2 i 3; 3 — rata 4 (dochodzą funkcje uszkodzonych
 * wpisów, reszta bez zmian); 4 — P-GH-WZNOWIENIE część 2 (reguła kursów w sprawdzRodzaj z wiekiem punktu opcje.wiekM,
 * dostepneRodzaje z kluczem continue i wariantem wsteczny, wiekMiesZPol, gotowe({kursy:true})). Monitor i panel
 * wiersza korzystają tylko z wersji, którą znają; przy innej (np. plik z pamięci przeglądarki przy niepełnej
 * aktualizacji) odmawiają zapisu. 5 — P-GH-DO-KARTY etap 4a, rata 1 (2026-12-02): dochodzą funkcje czyste
 * sprawdzZmiane, sprawdzUsuniecie, usun i podawanaZPunktu oraz teksty KOMUNIKATY kursySprzeczne, brakPunktu,
 * powtorzoneId, kursBezWlaczenia, kursBezWlaczeniaUsuniecie i punktBezWlaczenia; wszystko, co było w wersji 4, działa bez zmian. Monitor i panel wiersza przyjmują od tej wersji tylko 5
 * (zmiana bramek w tym samym PR); nowych funkcji jeszcze nie wołają — DocPro do etapu 5 edytuje i usuwa bez reguły zmiany.
 * Rata 3 etapu 4a (decyzje właściciela 2026-12-03, P-7 i P-8) zmienia tylko teksty odmów sprawdzUsuniecie (przedrostek
 * „Nie usunięto:”, zdanie KOMUNIKATY.kursZamknietyUsuniecie dla kursu zamkniętego przed późniejszym kursem); wersja 5 bez
 * zmian (kształt API, kody i reguła te same).
 *
 * P-GH-DO-KARTY etap 4a (decyzja właściciela z makiety 4a: „reguły kursu sprawdzają edycję i usuwanie”) — reguła
 * ZMIANY LISTY (sprawdzZmiane, sprawdzUsuniecie): zmiana nie może uczynić kursów sprzecznymi. Każdy punkt Włączenia,
 * Kontynuacji albo Zakończenia ocenia się „surowo”: jak nowy punkt na liście bez siebie (sprawdzRodzaj bez pomin)
 * w swoim wieku według reguły kursów. Odmowa, gdy po zmianie któryś punkt ma odmowę, której przed zmianą nie miał, albo
 * inną niż przed zmianą (para id + kod odmowy; punkt nowy — każda jego odmowa jest nowa). Listy osiągalne dziś (dodania
 * przepuszczone przez sprawdzRodzaj, scalanie, import) bywają „surowo” sprzeczne; ta sama odmowa co przed zmianą nie
 * blokuje — poprawka wartości (masa, wzrost, dawka, IGF-1) nie zmienia oceny surowej, więc nigdy nie jest odrzucana.
 * Zmiana kodu (np. Zakończenie „nie ostatnie” → „bez kursu”) jest nową odmową. Punkt bez wieku > 0 (poza kursami
 * ghKursy) ma ocenę surową „wartosci” — więc nowy punkt bez wieku albo punkt, który przez zmianę stracił wiek, daje odmowę „wartosci”,
 * a dawny punkt bez wieku nie blokuje zmian; zniknięcie punktu z kursów ocenia się po pozostałych punktach.
 * Niezmiennik „kurs nie traci Włączenia” (decyzja właściciela 2026-12-02): punkt obecny przed i po zmianie (String(id)),
 * inny niż samo Włączenie swojego kursu, nie może przejść z kursu z Włączeniem (ghKursy: wlaczenie — pierwsze „start”
 * kursu) do kursu bez Włączenia. Gdy Włączenie kursu zniknęło albo zmieniło rodzaj lub wiek — odmowa
 * 'kurs-bez-wlaczenia' PRZED oceną surową (usunięcie jedynego Włączenia kursu z innymi punktami; edycja Włączenie →
 * Kontynuacja; przesunięcie Włączenia za Zakończenie albo do innego kursu). Gdy Włączenie się nie zmienia (np.
 * przesunięte Zakończenie odcina punkt) — po ocenie surowej, jako kursy-sprzeczne z regułą 'punkt-bez-wlaczenia'. Kurs
 * z samym Włączeniem może je stracić; kurs bez Włączenia już przed zmianą (P-GH-BEZ-STARTU, W2) reguły nie dotyczy.
 * Dodawanie punktu w Karcie zostaje przy sprawdzRodzaj (decyzja właściciela 2026-12-02), nie przy sprawdzZmiane.
 * Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-ZMIANA.
 *
 * P-GH-WZNOWIENIE część 2 (decyzje właściciela 2026-11-20, W2): regułę „najwyżej jedno Włączenie i jedno Zakończenie
 * w całej liście” zastępuje reguła KURSÓW. Kursy liczy VildaTrajectoryAnalysis.ghKursy (vilda_trajectory_analysis.js,
 * ładowany na docpro.html i index.html obok tego pliku): punkty wg wieku, przy równym wieku Kontynuacja → Zakończenie →
 * Włączenie, kurs zamyka Zakończenie. Sprawdzenie symuluje listę bez edytowanego punktu (pomin) z nowym punktem
 * w wieku opcje.wiekM: Włączenie — jedyne w kursie, a w kursie po Zakończeniu także jego pierwszy punkt (w pierwszym
 * kursie wolno wcześniejsze Kontynuacje — wizyty przed leczeniem); Zakończenie — ostatni punkt kursu, jedyne w kursie,
 * kurs ma wcześniejszy punkt, a nowy podział kursu wymaga Włączenia za nim i w zamykanym kursie (istniejąca granica —
 * zgoda); edycja oceniana na liście po zmianie, a zmiana, która nie pogarsza zapisu, przechodzi; Kontynuacja — nie w kursie
 * otwartym po Zakończeniu bez (wcześniejszego albo z tego samego miesiąca) Włączenia. Bez modułu kursów odmowa
 * z prośbą o odświeżenie strony (bez powrotu do dawnej reguły). Rejestr: docs/clinical/ALGORITHMS.md,
 * P-GH-WZNOWIENIE, część 2.
 * Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-API.
 */
(function (w) {
  'use strict';

  var KLUCZ_MODULU = 'GH_THERAPY_POINTS';
  var KANAL = 'gh-therapy-sync';

  var KLUCZE = Object.freeze(['id', 'type', 'ageYears', 'ageMonths', 'weight', 'height', 'boneAge', 'dose', 'doseUnit',
    'drug', 'program', 'igf1', 'igf1Unit', 'igf1DaysSinceDose', 'doseAbs']);
  var RODZAJE = Object.freeze(['start', 'continue', 'end']);
  // Teksty dla lekarza (nakładka #ghInfoOverlay, nagłówek „Informacja”); od raty 3 jedyna kopia. wartosci, programKarta
  // i programWsteczny dosłownie z monitora sprzed API; teksty rodzaju punktu od P-GH-WZNOWIENIE część 2 (reguła kursów).
  var KOMUNIKATY = Object.freeze({
    drugieWlaczenie: 'Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”.',
    drugieZakonczenie: 'Ten kurs leczenia ma już punkt „Zakończenie leczenia”.',
    wlaczeniePozniej: '„Włączenie leczenia” nie może być późniejsze niż pierwszy punkt tego kursu leczenia.',
    zakonczenieNieOstatnie: '„Zakończenie leczenia” musi być ostatnim punktem kursu.',
    zakonczenieBezKursu: '„Zakończenie leczenia” zamyka kurs leczenia — musi je poprzedzać co najmniej jeden punkt tego kursu.',
    zakonczenieTenSamMiesiac: '„Zakończenie leczenia” nie może być w tym samym miesiącu co „Włączenie leczenia” tego kursu.',
    kontynuacjaPoZakonczeniu: 'Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).',
    wartosci: 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.',
    programKarta: 'Wybierz program i preparat w karcie „Leczenie hormonem wzrostu / IGF-1”.',
    programWsteczny: 'Wybierz program i preparat w formularzu wstecznego punktu.',
    odswiez: 'Nie zapisano: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.',
    // P-GH-DO-KARTY etap 4a (wersja 5): reguła zmiany listy. kursySprzeczne to początek komunikatu odmowy; pełny tekst:
    // kursySprzeczne + ' Punkt „{nazwa rodzaju}” ({L} l. {M} mies.): ' + tekst reguły kursów (tekst kończy kropka).
    kursySprzeczne: 'Nie zapisano: kursy leczenia stałyby się sprzeczne.',
    brakPunktu: 'Nie zapisano: tego punktu nie ma już na liście punktów leczenia.',
    powtorzoneId: 'Nie zapisano: dwa punkty na liście punktów leczenia mają ten sam identyfikator, więc nie da się bezpiecznie sprawdzić zmiany.',
    // Niezmiennik „kurs z innymi punktami nie traci Włączenia” (decyzja właściciela 2026-12-02): edycja (sprawdzZmiane)
    // i usunięcie (sprawdzUsuniecie).
    kursBezWlaczenia: 'Nie zapisano: kurs leczenia zostałby bez „Włączenia leczenia”, a ma inne punkty. Włączenie można poprawić, ale musi pozostać „Włączeniem leczenia” tego kursu.',
    kursBezWlaczeniaUsuniecie: 'Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw usuń pozostałe punkty kursu.',
    // Tekst reguły po kursySprzeczne (jak teksty rodzaju punktu): punkt przechodzi do kursu bez Włączenia, choć
    // Włączenie się nie zmienia (np. przesunięte Zakończenie odcina dalsze punkty kursu).
    punktBezWlaczenia: 'Ten punkt należy do kursu z „Włączeniem leczenia” i nie może przejść do kursu bez Włączenia.',
    // P-GH-DO-KARTY etap 4a, rata 3 (decyzja właściciela 2026-12-03, P-8): ostatnie zdanie odmowy usunięcia punktu kursu
    // zamkniętego Zakończeniem, po którym jest późniejszy kurs (znane ograniczenie (1) P-GH-PUNKTY-ZMIANA). Tekst od 5C 4
    // (2026-12-23): DocPro od 5a tylko pokazuje punkty.
    kursZamknietyUsuniecie: 'Ten kurs usuniesz po usunięciu późniejszych kursów.'
  });
  // Przedrostek odmów usunięcia (decyzja właściciela 2026-12-03, P-7): każda odmowa sprawdzUsuniecie, która przy zapisie
  // zaczyna się od „Nie zapisano:”, zaczyna się od „Nie usunięto:” (reszta tekstu bez zmian; teksty zapisu — jedna kopia).
  var PRZEDROSTEK_ZAPISU = 'Nie zapisano:';
  var PRZEDROSTEK_USUNIECIA = 'Nie usunięto:';
  var NAZWY_RODZAJOW = { start: 'Włączenie leczenia', continue: 'Kontynuacja leczenia', end: 'Zakończenie leczenia' };

  // ---- Funkcje czyste --------------------------------------------------------------------------------------------

  // Moduł dawki według opcje.dawka (opis w nagłówku) albo null, gdy go nie ma lub nie ma funkcji preparat.
  function modulDawki(opcje) {
    var jawny = opcje && Object.prototype.hasOwnProperty.call(opcje, 'dawka') && opcje.dawka !== true;
    var E = jawny ? opcje.dawka : w.VildaGhDawka;
    return E && typeof E.preparat === 'function' ? E : null;
  }

  // Increlex: dawka na podanie, 2 podania na dobę (= Gmpod i dawne Gmt monitora).
  function naPodanie(preparat, opcje) {
    var E = modulDawki(opcje);
    var P = E && preparat ? E.preparat(preparat) : null;
    return !!(P && P.schemat === 'naPodanie');
  }
  function dobowaZPodawanej(preparat, podawana, opcje) {
    return naPodanie(preparat, opcje) ? podawana * 2 : podawana;
  }

  // Wiek: miesiące ≥ 12 przechodzą na lata (np. 10 l. 14 mies. → 11 l. 2 mies.), tylko gdy obie wartości są liczbami.
  function normalizujWiek(lata, miesiace) {
    if (isFinite(lata) && isFinite(miesiace)) {
      var u = Math.round(lata * 12 + miesiace);
      if (isFinite(u)) {
        lata = Math.floor(u / 12);
        miesiace = ((u % 12) + 12) % 12;
      }
    }
    return { lata: lata, miesiace: miesiace };
  }

  function wiekLacznieMies(lata, miesiace) {
    return (isFinite(lata) ? lata * 12 : NaN) + (isFinite(miesiace) ? miesiace : 0);
  }

  // Wiek punktu w pełnych miesiącach z pól formularza tak, jak zapisze go polaZPodawanej (parseFloat, puste miesiące
  // → 0, normalizujWiek, potem lata × 12 + miesiące) — wiek nowego punktu dla sprawdzRodzaj (opcje.wiekM). Lata
  // nieliczbowe → NaN.
  function wiekMiesZPol(lata, miesiace) {
    var wiek = normalizujWiek(liczba(lata), liczba(miesiace) || 0);
    return wiekLacznieMies(wiek.lata, wiek.miesiace);
  }

  // Reguła kursów (P-GH-WZNOWIENIE część 2): VildaTrajectoryAnalysis.ghKursy, czytana przy wywołaniu; brak → null.
  function regulaKursow() {
    var G = w.VildaTrajectoryAnalysis;
    return G && typeof G.ghKursy === 'function' ? G : null;
  }
  // Wpisy listy będące obiektami (wpis niebędący obiektem nie jest punktem — jak w ghKursy).
  function punktyListy(lista) {
    return Array.isArray(lista) ? lista.filter(function (c) { return Object(c) === c; }) : [];
  }
  // Wiek punktu w pełnych miesiącach według reguły kursów: kurs złożony z samego punktu zaczyna się w jego wieku.
  function wiekKursowy(G, p) {
    var k = G.ghKursy([p]);
    return k.length ? k[0].a : null;
  }
  function odmowa(kod, komunikat) {
    return { ok: false, kod: kod, komunikat: komunikat };
  }

  // Rodzaj nowego (albo edytowanego) punktu według reguły kursów. opcje.wiekM — wiek punktu w pełnych miesiącach
  // (wiekMiesZPol); bez wieku > 0 odmowa „wartosci” (ten sam tekst, którym odmówi sprawdzWartosci). opcje.pomin (obecny
  // klucz, także null) wyklucza punkt po String(id) — edycja w monitorze (String(c.id) !== String(x)); bez klucza nie
  // ma wykluczeń (punkt wsteczny, panel wiersza). Symulacja: lista bez wykluczonego punktu + nowy punkt N → ghKursy;
  // K — kurs, do którego trafia N. Edycja ocenia się na liście PO zmianie (punkt zastąpiony w miejscu), nie na liście bez
  // punktu — usunięcie Zakończenia na chwilę scala kursy, a to nie jest stan, który powstanie.
  //   Włączenie: K bez innego Włączenia; w kursie po Zakończeniu (numer > 1) N nie później niż pierwszy punkt K
  //     (wznowienie, dopisanie brakującego Włączenia na początku kursu bez Włączenia). W pierwszym kursie wcześniejsze
  //     Kontynuacje (wizyty przed leczeniem, które reguła Kontynuacji przyjmuje) nie blokują Włączenia ani jego edycji.
  //   Zakończenie: N ostatnim punktem K (inne Zakończenie po N — zdublowane — zostaje w K), K bez innego Zakończenia
  //     i z punktem przed N. Gdy za N jest punkt, a granica kursu przed nim nie istniała przed zmianą (nowy podział
  //     kursu), za N musi stać Włączenie, a K musi mieć własne Włączenie — inaczej Zakończenie stoi przed ostatnim punktem
  //     kursu (punkt bez Włączenia za nim otwierałby kurs W2, a Zakończenie przed Włączeniem kursu 1 zamykałoby same
  //     wizyty przed leczeniem). Granica, która już była (edycja Zakończenia, także przy starym zapisie W2 i po dopisaniu
  //     Włączenia w miesiącu pierwszego punktu kursu 2), niczego nie zmienia — zgoda.
  //   Kontynuacja: odmowa, gdy K jest kursem po Zakończeniu (numer > 1) bez Włączenia wcześniejszego niż N albo z tego
  //     samego miesiąca (W2: Kontynuacja po Zakończeniu bez nowego Włączenia, także w przerwie przed wznowieniem).
  // Edycja Włączenia albo Kontynuacji bez zmiany rodzaju, która nie pogarsza zapisu (punkt już przed zmianą łamał tę samą
  // regułę położenia w tym samym kursie: Kontynuacja starego zapisu W2 albo Włączenie z importu po pierwszym punkcie
  // kursu 2) — zgoda: poprawka wzrostu czy dawki takiego punktu nie wymaga najpierw naprawy rodzaju. Drugie Włączenie
  // w kursie (scalone duplikaty) — odmowa jak dotąd.
  // Inny rodzaj niż start/continue/end — zgoda (jak dotąd). Bez reguły kursów — odmowa z prośbą o odświeżenie strony.
  function sprawdzRodzaj(lista, typ, opcje) {
    if (typ !== 'start' && typ !== 'continue' && typ !== 'end') return { ok: true };
    var G = regulaKursow();
    if (!G) return odmowa('brak-modulu', KOMUNIKATY.odswiez);
    var o = opcje || {};
    var wiekM = typeof o.wiekM === 'number' ? Math.round(o.wiekM) : NaN;
    if (!(wiekM > 0)) return odmowa('wartosci', KOMUNIKATY.wartosci);
    var pomija = Object.prototype.hasOwnProperty.call(o, 'pomin');
    var pomin = pomija ? String(o.pomin) : null;
    var r = ocenRodzaj(G, lista, typ, wiekM, pomija, pomin);
    if (r.ok || !pomija || (r.kod !== 'wlaczenie-pozniej' && r.kod !== 'kontynuacja-po-zakonczeniu')) return wynikRodzaju(r);
    // Edycja bez pogorszenia: ten sam rodzaj, ta sama odmowa w tym samym kursie co punkt przed zmianą.
    var P = punktyListy(lista).filter(function (c) { return String(c.id) === pomin; })[0];
    var wiekP = P && P.type === typ ? wiekKursowy(G, P) : null;
    if (wiekP > 0) {
      var rp = ocenRodzaj(G, lista, typ, wiekP, true, pomin);
      if (!rp.ok && rp.kod === r.kod && rp.numer === r.numer) return { ok: true };
    }
    return wynikRodzaju(r);
  }
  function wynikRodzaju(r) {
    return r.ok ? { ok: true } : odmowa(r.kod, r.komunikat);
  }
  // Reguła kursów dla nowego punktu N (opis przy sprawdzRodzaj); odmowa niesie numer kursu N (numer).
  function ocenRodzaj(G, lista, typ, wiekM, pomija, pomin) {
    var reszta = punktyListy(lista).filter(function (c) { return !pomija || String(c.id) !== pomin; });
    var N = { type: typ, ageYears: 0, ageMonths: wiekM };
    var kursy = G.ghKursy(reszta.concat([N]));
    var kolejnosc = [];
    var K = null;
    kursy.forEach(function (k) {
      k.punkty.forEach(function (p) { kolejnosc.push(p); });
      if (k.punkty.indexOf(N) >= 0) K = k;
    });
    if (!K) return odmowa('wartosci', KOMUNIKATY.wartosci);
    var nie = function (kod, komunikat) { return { ok: false, kod: kod, komunikat: komunikat, numer: K.numer }; };
    var inne = K.punkty.filter(function (p) { return p !== N; });
    var ma = function (t) { return inne.some(function (p) { return p.type === t; }); };

    if (typ === 'start') {
      if (ma('start')) return nie('drugie-wlaczenie', KOMUNIKATY.drugieWlaczenie);
      if (K.numer > 1 && K.a !== wiekM) return nie('wlaczenie-pozniej', KOMUNIKATY.wlaczeniePozniej);
      return { ok: true };
    }
    if (typ === 'continue') {
      if (K.numer > 1) {
        var wl = K.wlaczenie;
        var wczesniej = !!wl && (K.punkty.indexOf(wl) < K.punkty.indexOf(N) || wiekKursowy(G, wl) === wiekM);
        if (!wczesniej) return nie('kontynuacja-po-zakonczeniu', KOMUNIKATY.kontynuacjaPoZakonczeniu);
      }
      return { ok: true };
    }
    var i = kolejnosc.indexOf(N);
    var nastepny = i + 1 < kolejnosc.length ? kolejnosc[i + 1] : null;
    if (!inne.length) {
      // Zakończenie jako pierwszy punkt kursu; Włączenie z tego samego miesiąca stoi za nim (reguła kursów przy równym wieku).
      if (nastepny && nastepny.type === 'start' && wiekKursowy(G, nastepny) === wiekM) {
        return nie('zakonczenie-ten-sam-miesiac', KOMUNIKATY.zakonczenieTenSamMiesiac);
      }
      return nie('zakonczenie-bez-kursu', KOMUNIKATY.zakonczenieBezKursu);
    }
    if (ma('end')) return nie('drugie-zakonczenie', KOMUNIKATY.drugieZakonczenie);
    if (K.punkty[K.punkty.length - 1] !== N) return nie('zakonczenie-nie-ostatnie', KOMUNIKATY.zakonczenieNieOstatnie);
    if (nastepny) {
      // Granica kursu przed `nastepny` przed zmianą: był pierwszym punktem kursu po Zakończeniu (edycja Zakończenia).
      var przed = G.ghKursy(punktyListy(lista)).filter(function (k) { return k.punkty.indexOf(nastepny) >= 0; })[0];
      var granicaByla = !!przed && przed.numer > 1 && przed.punkty[0] === nastepny;
      // Nowy podział kursu: dalej Włączenie, a kurs zamykany przez N z własnym Włączeniem.
      if (!granicaByla && (nastepny.type !== 'start' || !K.wlaczenie)) {
        return nie('zakonczenie-nie-ostatnie', KOMUNIKATY.zakonczenieNieOstatnie);
      }
    }
    return { ok: true };
  }

  // Rodzaje do zaproponowania w formularzu (P-GH-WZNOWIENIE część 2; ostateczna decyzja i tak w sprawdzRodzaj z wiekiem).
  // Bez opcji — dla punktu po ostatnim istniejącym, z ostatniego kursu ghKursy:
  //   brak punktów → {start, continue, domyslny start}; ostatni kurs zamknięty → {start, domyslny start};
  //   ostatni kurs otwarty z Włączeniem → {continue, end, domyslny continue};
  //   ostatni kurs otwarty bez Włączenia → {start, continue, end, domyslny start} (jak dotąd lista bez Włączenia).
  // opcje.wsteczny (formularz wstecznego punktu monitora — punkt w dowolnym wieku): rodzaje możliwe w JAKIMŚ wieku —
  //   start, gdy lista jest pusta, ostatni kurs zamknięty albo któryś kurs nie ma Włączenia; continue zawsze; end, gdy
  //   ostatni kurs jest otwarty; domyslny continue, gdy ostatni kurs ma Włączenie, inaczej start (przy jednym kursie
  //   jak dawny ghRetroSyncTypeOptions: continue, gdy jest Włączenie).
  // Bez reguły kursów: wszystkie rodzaje i brakModulu: true (zapis i tak odmówi z prośbą o odświeżenie strony).
  function dostepneRodzaje(lista, opcje) {
    var L = punktyListy(lista);
    var G = regulaKursow();
    if (!G) {
      var maStart = L.some(function (s) { return s.type === 'start'; });
      return { start: true, continue: true, end: true, domyslny: maStart ? 'continue' : 'start', brakModulu: true };
    }
    var kursy = G.ghKursy(L);
    if (!kursy.length) return { start: true, continue: true, end: false, domyslny: 'start' };
    var ost = kursy[kursy.length - 1];
    var zamkniety = ost.b != null;
    if (opcje && opcje.wsteczny) {
      return {
        start: zamkniety || kursy.some(function (k) { return !k.wlaczenie; }),
        continue: true,
        end: !zamkniety,
        domyslny: ost.wlaczenie ? 'continue' : 'start'
      };
    }
    if (zamkniety) return { start: true, continue: false, end: false, domyslny: 'start' };
    if (ost.wlaczenie) return { start: false, continue: true, end: true, domyslny: 'continue' };
    return { start: true, continue: true, end: true, domyslny: 'start' };
  }

  // Warunki i kolejność jak w monitorze: najpierw liczby (wiek > 0, masa, wzrost i dawka dodatnie), potem program
  // i preparat. formularz: 'karta' (punkt z karty i edycja) albo 'wsteczny'. Bez górnych granic.
  function sprawdzWartosci(v, formularz) {
    var x = v || {};
    var h = wiekLacznieMies(x.lata, x.miesiace);
    if (!isFinite(x.lata) || !isFinite(x.masa) || !isFinite(x.wzrost) || !isFinite(x.dawka) || !(h > 0)
      || x.masa <= 0 || x.wzrost <= 0 || x.dawka <= 0) {
      return { ok: false, kod: 'wartosci', komunikat: KOMUNIKATY.wartosci };
    }
    if (!x.preparat || !String(x.preparat).trim() || !x.program || !String(x.program).trim()) {
      return { ok: false, kod: 'program-preparat', komunikat: formularz === 'wsteczny' ? KOMUNIKATY.programWsteczny : KOMUNIKATY.programKarta };
    }
    return { ok: true };
  }

  // Ngenla (z rozróżnieniem wielkości liter, jak dziś): dawka tygodniowa.
  function jednostkaDawki(preparat) {
    return preparat && /^Ngenla/.test(preparat) ? 'mg/kg/tydz' : 'mg/kg/d';
  }

  // IGF-1 bez dni od dawki przy preparacie tygodniowym → 4 dni.
  function dniIgf(igf1, dni, jednostka) {
    return igf1 != null && dni == null && /tydz/i.test(String(jednostka || '')) ? 4 : dni;
  }

  // Wartości pól formularza czytane jak w monitorze (parseFloat; puste miesiące → 0; puste pole opcjonalne → null).
  function liczba(v) { return parseFloat(v); }
  function opcjonalna(v) { return v !== '' && v !== undefined && v !== null ? parseFloat(v) : null; }
  function opcjonalnaSkonczona(v) { return v !== '' && v != null && isFinite(parseFloat(v)) ? parseFloat(v) : null; }

  // Pola punktu (14 kluczy bez id, kolejność KLUCZE) z dawki podawanej — edycja punktu i punkt wsteczny.
  // wejscie: { typ, lata, miesiace, masa, wzrost, wiekKostny, podawana, preparat, program, igf1, dniIgf } — liczby
  // albo wartości pól formularza. Kolejność jak w monitorze: dni IGF → wiek → sprawdzenie → dawka. Bez zaokrąglania.
  function polaZPodawanej(wejscie, formularz, opcje) {
    var we = wejscie || {};
    var lata = liczba(we.lata);
    var miesiace = liczba(we.miesiace) || 0;
    var masa = liczba(we.masa);
    var wzrost = liczba(we.wzrost);
    var wiekKostny = opcjonalna(we.wiekKostny);
    var podawana = liczba(we.podawana);
    var preparat = we.preparat == null ? null : we.preparat;
    var program = we.program == null ? null : we.program;
    var jednostka = jednostkaDawki(preparat);
    var igf1 = opcjonalnaSkonczona(we.igf1);
    var dni = dniIgf(igf1, opcjonalnaSkonczona(we.dniIgf), jednostka);
    var wiek = normalizujWiek(lata, miesiace);
    var spr = sprawdzWartosci({
      lata: wiek.lata, miesiace: wiek.miesiace, masa: masa, wzrost: wzrost, dawka: podawana, preparat: preparat, program: program
    }, formularz);
    if (!spr.ok) return spr;
    var dobowa = dobowaZPodawanej(preparat, podawana, opcje);
    return {
      ok: true,
      bezModuluDawki: !modulDawki(opcje),
      pola: {
        type: we.typ,
        ageYears: wiek.lata,
        ageMonths: wiek.miesiace,
        weight: masa,
        height: wzrost,
        boneAge: isFinite(wiekKostny) ? wiekKostny : null,
        dose: dobowa / masa,
        doseUnit: jednostka,
        drug: preparat,
        program: program,
        igf1: igf1,
        igf1Unit: 'ng/mL',
        igf1DaysSinceDose: dni,
        doseAbs: /tydz/.test(jednostka) ? podawana / 7 : dobowa
      }
    };
  }

  // Id nowego punktu (P-GH-NOWE-ID): "<Date.now()>.<trzy cyfry>", np. "1767225600000.125". Ten moduł pamięta
  // ostatnio wydane id w tysięcznych milisekundy i każde kolejne jest od niego większe, więc dwa wywołania w tej
  // samej milisekundzie (albo przy cofniętym zegarze) nie dają tego samego id. Dawne String(Date.now() + Math.random())
  // miało przy dzisiejszym Date.now() tylko 4096 różnych części ułamkowych i w jednej milisekundzie powtarzało id
  // średnio raz na ~4000 par. Pierwsze id w nowej milisekundzie zaczyna od losowej pozycji 0–499 (jak dawny składnik
  // losowy: id z innej ramki lub urządzenia rzadko trafi w to samo); reszta zakresu czeka na kolejne wywołania w tej
  // samej milisekundzie. Dopiero powyżej 500 id w jednej milisekundzie id wyprzedza zegar o ułamek milisekundy.
  // Krok 0,001 jest większy od dokładności liczby zmiennoprzecinkowej przy dzisiejszym Date.now(), więc także
  // Number(id) są różne i rosną.
  var ostatnieId = -1;

  function noweId() {
    var teraz = Date.now() * 1000;
    var t = teraz > ostatnieId ? teraz + Math.floor(Math.random() * 500) : ostatnieId + 1;
    ostatnieId = t;
    var tysieczne = t % 1000;
    return String((t - tysieczne) / 1000) + '.' + String(1000 + tysieczne).slice(1);
  }

  // Rekord 15 kluczy: id na początku, doseAbs na końcu.
  function punkt(id, pola) {
    var p = pola || {};
    var r = {};
    KLUCZE.forEach(function (k) { r[k] = k === 'id' ? id : p[k]; });
    return r;
  }

  // Edycja w miejscu pierwszego punktu o równym String(id): przypisania w kolejności rekordu, id, pozycja, obce pola
  // i kolejność kluczy zostają. Gdy punktu nie ma — odmowa; NIGDY nie dopisuje do listy. Wpis, który nie jest
  // obiektem (liczba, napis), zostaje bez zmian z wynikiem ok — jak przypisanie w monitorze bez trybu ścisłego.
  function zmienWMiejscu(lista, id, pola) {
    var L = Array.isArray(lista) ? lista : [];
    var p = pola || {};
    var indeks = -1;
    for (var i = 0; i < L.length; i += 1) {
      if (String(L[i].id) === String(id)) { indeks = i; break; }
    }
    if (indeks < 0) return { ok: false, kod: 'brak-punktu' };
    var c = L[indeks];
    if (Object(c) === c) KLUCZE.forEach(function (k) { if (k !== 'id') c[k] = p[k]; });
    return { ok: true, indeks: indeks };
  }

  // Uszkodzony wpis: nie obiekt (null, brak wartości, liczba, napis, true/false). Pusty obiekt i tablica nim nie są —
  // monitor je obsługuje. To samo kryterium co przypisanie pól w zmienWMiejscu.
  function uszkodzony(c) {
    return Object(c) !== c;
  }

  // Indeksy uszkodzonych wpisów, rosnąco; nie-tablica → [].
  function uszkodzone(lista) {
    var L = Array.isArray(lista) ? lista : [];
    var wynik = [];
    for (var i = 0; i < L.length; i += 1) if (uszkodzony(L[i])) wynik.push(i);
    return wynik;
  }

  // Nowa lista bez uszkodzonych wpisów: te same obiekty (referencje), ta sama kolejność; nie-tablica → [].
  function bezUszkodzonych(lista) {
    var L = Array.isArray(lista) ? lista : [];
    var wynik = [];
    for (var i = 0; i < L.length; i += 1) if (!uszkodzony(L[i])) wynik.push(L[i]);
    return wynik;
  }

  // Teksty dla lekarza przy n uszkodzonych wpisach (n ≥ 1): ostrzeżenie nad tabelą, nagłówek i treść komunikatu
  // odmowy, napis przycisku naprawy. Odmiana: 1 wpis; 2–4 wpisy (bez 12–14); pozostałe — wpisów.
  function komunikatyUszkodzonych(n) {
    var k = Math.max(0, Math.floor(Number(n) || 0));
    var jeden = k === 1;
    var reszta10 = k % 10;
    var reszta100 = k % 100;
    var forma = jeden ? 'uszkodzony wpis'
      : (reszta10 >= 2 && reszta10 <= 4 && (reszta100 < 12 || reszta100 > 14)) ? 'uszkodzone wpisy' : 'uszkodzonych wpisów';
    var ile = k + ' ' + forma + ' bez danych';
    return {
      liczba: k,
      ostrzezenie: 'Lista punktów zawiera ' + ile + '. ' + (jeden ? 'Nie jest pokazywany' : 'Nie są pokazywane')
        + ' w tabeli. Zapisywanie i usuwanie punktów jest wstrzymane, dopóki ' + (jeden ? 'go' : 'ich') + ' nie usuniesz.',
      naglowek: jeden ? 'Uszkodzony wpis na liście punktów' : 'Uszkodzone wpisy na liście punktów',
      tresc: 'Nie zapisano: lista punktów leczenia tego pacjenta zawiera ' + ile + '. Usuń ' + (jeden ? 'go' : 'je')
        + ', aby zapisywać punkty. Pozostałe punkty się nie zmienią.',
      przycisk: jeden ? 'Usuń uszkodzony wpis' : 'Usuń uszkodzone wpisy (' + k + ')'
    };
  }

  // ---- Reguła zmiany listy (P-GH-DO-KARTY etap 4a, wersja 5) ------------------------------------------------------

  function kluczId(c) {
    return '#' + String(c.id);
  }
  // Pierwsze id (String) powtórzone wśród punktów listy (wpisy niebędące obiektem pomijane) albo null.
  function powtorzoneId(L) {
    var byly = Object.create(null);
    for (var i = 0; i < L.length; i += 1) {
      var k = kluczId(L[i]);
      if (byly[k]) return { id: String(L[i].id) };
      byly[k] = true;
    }
    return null;
  }
  function wiekTekst(m) {
    return Math.floor(m / 12) + ' l. ' + (m % 12) + ' mies.';
  }
  // Odmowy oceny „surowej” punktów listy L (same obiekty): punkt Włączenia, Kontynuacji albo Zakończenia jak nowy punkt
  // na liście bez siebie (sprawdzRodzaj bez pomin) w swoim wieku według reguły kursów (wiekKursowy). Punkt bez wieku > 0
  // nie należy do kursów — jego ocena to „wartosci” (jak sprawdzRodzaj bez wieku). Inny rodzaj — bez oceny (jak
  // sprawdzRodzaj). Kolejność: najpierw punkty bez wieku (kolejność listy), potem punkty wg ghKursy (wiek, przy równym
  // wieku Kontynuacja → Zakończenie → Włączenie). Wynik: [{ p, wiekM, kod, komunikat }].
  function odmowySurowe(G, L) {
    var wynik = [];
    L.forEach(function (p) {
      if (p.type !== 'start' && p.type !== 'continue' && p.type !== 'end') return;
      if (!(wiekKursowy(G, p) > 0)) wynik.push({ p: p, wiekM: null, kod: 'wartosci', komunikat: KOMUNIKATY.wartosci });
    });
    G.ghKursy(L).forEach(function (k) {
      k.punkty.forEach(function (p) {
        var m = wiekKursowy(G, p);
        var r = sprawdzRodzaj(L.filter(function (c) { return c !== p; }), p.type, { wiekM: m });
        if (!r.ok) wynik.push({ p: p, wiekM: m, kod: r.kod, komunikat: r.komunikat });
      });
    });
    return wynik;
  }

  // Niezmiennik „kurs nie traci Włączenia” (decyzja właściciela 2026-12-02). Naruszenie: kurs listy „przed” z Włączeniem
  // W (k.wlaczenie — pierwsze „start” kursu wg ghKursy) i inny jego punkt p niż W, obecny w obu listach (String(id)),
  // który po zmianie należy do kursu bez Włączenia. Samo W się nie liczy: kurs z samym Włączeniem może je stracić
  // (usunięcie, zmiana rodzaju). Kurs bez Włączenia już przed zmianą (P-GH-BEZ-STARTU, W2) reguły nie dotyczy.
  // Wynik: naruszenia w kolejności ghKursy listy „przed” — [{ W, kurs: numer kursu „przed”, p, pPo, wZmienione }];
  // wZmienione — W zniknęło albo zmieniło rodzaj lub wiek kursowy (W bez wieku > 0 przy rodzaju start/continue/end:
  // nie — odmowę „wartosci” daje ocena surowa).
  function bezWlaczenia(G, A, B) {
    var poId = Object.create(null);
    B.forEach(function (p) { poId[kluczId(p)] = p; });
    var kursPo = Object.create(null);
    G.ghKursy(B).forEach(function (k) { k.punkty.forEach(function (p) { kursPo[kluczId(p)] = k; }); });
    var wynik = [];
    G.ghKursy(A).forEach(function (k) {
      var W = k.wlaczenie;
      if (!W) return;
      var Wpo = poId[kluczId(W)];
      var bezWieku = !!Wpo && RODZAJE.indexOf(Wpo.type) >= 0 && !(wiekKursowy(G, Wpo) > 0);
      var wZmienione = !Wpo || (!bezWieku && (Wpo.type !== 'start' || wiekKursowy(G, Wpo) !== wiekKursowy(G, W)));
      k.punkty.forEach(function (p) {
        var kp = p !== W && poId[kluczId(p)] ? kursPo[kluczId(p)] : null;
        if (kp && !kp.wlaczenie) wynik.push({ W: W, kurs: k.numer, p: p, pPo: poId[kluczId(p)], wZmienione: wZmienione });
      });
    });
    return wynik;
  }

  // Reguła zmiany listy: przed → po (edycja, usunięcie; funkcja przyjmuje też dodanie, ale Karta przy dodaniu stosuje
  // sprawdzRodzaj — decyzja właściciela 2026-12-02) nie może zabrać Włączenia kursowi z innymi punktami ani dać punktowi
  // odmowy oceny surowej, której nie miał przed zmianą, ani innej niż przed zmianą (opis w nagłówku). Punkty dopasowane
  // po String(id). Kolejność sprawdzeń:
  //   1. powtórzone id w którejkolwiek liście → { ok:false, kod:'powtorzone-id', komunikat, id };
  //   2. bez reguły kursów → { ok:false, kod:'brak-modulu', komunikat: odswiez } (jak sprawdzRodzaj);
  //   3. kurs, którego Włączenie zniknęło albo zmieniło rodzaj lub wiek, a inny jego punkt trafia do kursu bez
  //      Włączenia → { ok:false, kod:'kurs-bez-wlaczenia', komunikat: kursBezWlaczenia, punkt, kurs } — punkt: Włączenie
  //      z listy „przed”, kurs: jego numer w liście „przed” (przed oceną surową: W84 K90 Z96 W102 K108 − W84 dostaje ten
  //      komunikat, nie „Zakończenie musi być ostatnim punktem kursu”);
  //   4. pierwsza nowa odmowa — najpierw punktów nowych albo zmienionych (rodzaj albo wiek kursowy inny niż przed),
  //      potem pozostałych; w obu grupach kolejność odmowySurowe listy „po”:
  //      punkt bez wieku > 0 → { ok:false, kod:'wartosci', komunikat: wartosci, punkt };
  //      inaczej → { ok:false, kod:'kursy-sprzeczne', komunikat, punkt, regula } — komunikat: „Nie zapisano: kursy leczenia
  //      stałyby się sprzeczne. Punkt „{nazwa rodzaju}” ({L} l. {M} mies.): {tekst reguły}”, regula — kod odmowy
  //      sprawdzRodzaj (np. 'drugie-wlaczenie'), punkt — obiekt z listy „po”;
  //   5. bez nowych odmów surowych, a punkt kursu z niezmienionym Włączeniem trafia do kursu bez Włączenia (np.
  //      Zakończenie przesunięte do miesiąca Włączenia odcina Kontynuację z tego miesiąca) → { ok:false,
  //      kod:'kursy-sprzeczne', regula:'punkt-bez-wlaczenia', punkt, komunikat } — punkt (z listy „po”): najpierw zmieniony,
  //      potem pierwszy wg ghKursy listy „przed”; komunikat: kursySprzeczne + ' Punkt „{rodzaj}” ({L} l. {M} mies.): '
  //      + punktBezWlaczenia;
  //   6. inaczej { ok:true }.
  // Niezmiennik: przy { ok:true } żaden punkt obecny w obu listach (poza samym Włączeniem kursu) nie przechodzi z kursu
  // z Włączeniem do kursu bez Włączenia — z jednym wyjątkiem z opcji niżej.
  // opcje.wlaczenieNaKontynuacje (String(id); L 8, decyzja właściciela 2026-12-12, zmienia L 6): lekarz w „Edytuj” sam
  // zmienia to Włączenie na Kontynuację (pacjent leczony wcześniej, a Karta zapisała Włączenie zamiast Kontynuacji). Gdy
  // punkt o tym id jest Włączeniem kursu w liście „przed”, a w liście „po” jest Kontynuacją, kurs może zostać bez
  // Włączenia: naruszenia „kurs nie traci Włączenia” tego kursu (kroki 3 i 5) się nie liczą. Ocena surowa (krok 4)
  // zostaje — np. kurs po Zakończeniu bez Włączenia dostaje odmowę „Po „Zakończeniu leczenia” dodaj najpierw
  // „Włączenie leczenia””. Bez opcji (także w DocPro i przy usuwaniu — sprawdzUsuniecie) reguła bez zmian.
  // Wpisy niebędące obiektem są pomijane (nie są punktami; wołający i tak wstrzymują zapis przy uszkodzonych wpisach);
  // nie-tablica = pusta lista. Nie mutuje list.
  function sprawdzZmiane(przed, po, opcje) {
    var A = punktyListy(przed);
    var B = punktyListy(po);
    var pow = powtorzoneId(A) || powtorzoneId(B);
    if (pow) return { ok: false, kod: 'powtorzone-id', komunikat: KOMUNIKATY.powtorzoneId, id: pow.id };
    var G = regulaKursow();
    if (!G) return odmowa('brak-modulu', KOMUNIKATY.odswiez);
    var utraty = bezWlaczenia(G, A, B);
    var naK = opcje && opcje.wlaczenieNaKontynuacje != null ? '#' + String(opcje.wlaczenieNaKontynuacje) : null;
    if (naK) {
      var wPo = B.filter(function (c) { return kluczId(c) === naK; })[0];
      if (wPo && wPo.type === 'continue') utraty = utraty.filter(function (u) { return kluczId(u.W) !== naK; });
    }
    var bw = utraty.filter(function (u) { return u.wZmienione; })[0];
    if (bw) return { ok: false, kod: 'kurs-bez-wlaczenia', komunikat: KOMUNIKATY.kursBezWlaczenia, punkt: bw.W, kurs: bw.kurs };
    // Para (id, kod): odmowa nowa albo inna niż przed zmianą (id są tu jednoznaczne — krok 1).
    var byly = Object.create(null);
    odmowySurowe(G, A).forEach(function (o) { byly[kluczId(o.p)] = o.kod; });
    var nowe = odmowySurowe(G, B).filter(function (o) { return byly[kluczId(o.p)] !== o.kod; });
    // Najpierw odmowa punktu nowego albo zmienionego (inny rodzaj albo wiek niż przed zmianą) — komunikat mówi wtedy
    // o punkcie, który lekarz właśnie zmienia; potem pozostałe, w kolejności odmowySurowe.
    var stare = Object.create(null);
    A.forEach(function (p) { stare[kluczId(p)] = p.type + '|' + wiekKursowy(G, p); });
    var zmieniony = function (o) { return stare[kluczId(o.p)] !== o.p.type + '|' + wiekKursowy(G, o.p); };
    if (!nowe.length) {
      // Krok 5: Włączenie bez zmian, a punkt przechodzi do kursu bez Włączenia (np. przesunięte Zakończenie).
      if (!utraty.length) return { ok: true };
      var u = utraty.map(function (x) { return { p: x.pPo }; });
      var up = (u.filter(zmieniony)[0] || u[0]).p;
      var wiekUp = wiekKursowy(G, up);
      return {
        ok: false,
        kod: 'kursy-sprzeczne',
        komunikat: KOMUNIKATY.kursySprzeczne + ' Punkt „' + NAZWY_RODZAJOW[up.type] + '” (' + wiekTekst(wiekUp) + '): '
          + KOMUNIKATY.punktBezWlaczenia,
        punkt: up,
        regula: 'punkt-bez-wlaczenia'
      };
    }
    var n = nowe.filter(zmieniony).concat(nowe.filter(function (o) { return !zmieniony(o); }))[0];
    if (n.kod === 'wartosci') return { ok: false, kod: 'wartosci', komunikat: KOMUNIKATY.wartosci, punkt: n.p };
    return {
      ok: false,
      kod: 'kursy-sprzeczne',
      komunikat: KOMUNIKATY.kursySprzeczne + ' Punkt „' + NAZWY_RODZAJOW[n.p.type] + '” (' + wiekTekst(n.wiekM) + '): '
        + n.komunikat,
      punkt: n.p,
      regula: n.kod
    };
  }

  // Nowa lista bez jedynego punktu o String(id): te same obiekty, ta sama kolejność, wpisy niebędące obiektem zostają;
  // wejście bez zmian. Brak punktu, powtórzone id albo nie-tablica → null (powód podaje sprawdzUsuniecie).
  function usun(lista, id) {
    if (!Array.isArray(lista)) return null;
    var klucz = String(id);
    var indeks = -1;
    for (var i = 0; i < lista.length; i += 1) {
      var c = lista[i];
      if (Object(c) === c && String(c.id) === klucz) {
        if (indeks >= 0) return null;
        indeks = i;
      }
    }
    return indeks < 0 ? null : lista.slice(0, indeks).concat(lista.slice(indeks + 1));
  }

  // Usunięcie punktu według reguły zmiany listy: brak punktu o String(id) → { ok:false, kod:'brak-punktu', komunikat };
  // dwa punkty o tym id → { ok:false, kod:'powtorzone-id', komunikat, id } (monitor zdjąłby oba); inaczej
  // sprawdzZmiane(lista, usun(lista, id)), z tekstem usunięcia przy 'kurs-bez-wlaczenia' (usunięcie zabiera kursowi
  // Włączenie tylko wtedy, gdy usuwany punkt jest tym Włączeniem — drugie „start” w kursie przejmuje rolę Włączenia).
  // Teksty odmów usunięcia (decyzje właściciela 2026-12-03, P-7 i P-8; reguła bez zmian): przedrostek „Nie usunięto:”
  // zamiast „Nie zapisano:” w każdej odmowie; odmowa reguły kursów (kurs-bez-wlaczenia, kursy-sprzeczne) dla punktu kursu
  // zamkniętego Zakończeniem, po którym jest późniejszy kurs (ghKursy: kurs inny niż ostatni), kończy się zdaniem
  // KOMUNIKATY.kursZamknietyUsuniecie — taki kurs da się usunąć w Karcie tylko po usunięciu późniejszych kursów.
  // Kody, punkty i kolejność sprawdzeń — bez zmian. DocPro tej funkcji nie woła.
  function sprawdzUsuniecie(lista, id) {
    var klucz = String(id);
    var punkty = punktyListy(lista).filter(function (c) { return String(c.id) === klucz; });
    if (!punkty.length) return tekstUsuniecia(odmowa('brak-punktu', KOMUNIKATY.brakPunktu));
    if (punkty.length > 1) return tekstUsuniecia({ ok: false, kod: 'powtorzone-id', komunikat: KOMUNIKATY.powtorzoneId, id: klucz });
    var r = sprawdzZmiane(lista, usun(lista, id));
    if (r.kod === 'kurs-bez-wlaczenia') r.komunikat = KOMUNIKATY.kursBezWlaczeniaUsuniecie;
    tekstUsuniecia(r);
    if (!r.ok && (r.kod === 'kurs-bez-wlaczenia' || r.kod === 'kursy-sprzeczne') && kursPrzedKolejnym(lista, punkty[0])) {
      r.komunikat += ' ' + KOMUNIKATY.kursZamknietyUsuniecie;
    }
    return r;
  }
  function tekstUsuniecia(r) {
    if (r && r.ok === false && typeof r.komunikat === 'string' && r.komunikat.indexOf(PRZEDROSTEK_ZAPISU) === 0) {
      r.komunikat = PRZEDROSTEK_USUNIECIA + r.komunikat.slice(PRZEDROSTEK_ZAPISU.length);
    }
    return r;
  }
  // Punkt p (obiekt z listy) należy do kursu, po którym jest późniejszy kurs — nowy kurs zaczyna się tylko po Zakończeniu,
  // więc to kurs zamknięty Zakończeniem (ghKursy). Bez reguły kursów albo punkt poza kursami (bez wieku > 0) — false.
  function kursPrzedKolejnym(lista, p) {
    var G = regulaKursow();
    if (!G) return false;
    var kursy = G.ghKursy(punktyListy(lista));
    for (var i = 0; i < kursy.length - 1; i += 1) {
      if (kursy[i].punkty.indexOf(p) >= 0) return kursy[i].b != null;
    }
    return false;
  }

  // ---- Dawka podawana z zapisanego punktu (P-GH-DO-KARTY etap 4a, wersja 5) --------------------------------------

  // = computeDoseAbs monitora (gh_therapy_monitor.js): mg/d z dawki na kg i masy; jednostka tygodniowa → dose / 7.
  function dobowaZDawkiNaKg(dose, weight, doseUnit) {
    var d = parseFloat(dose);
    var m = parseFloat(weight);
    if (!isFinite(d) || !isFinite(m)) return undefined;
    var naKgDobe = d;
    if (doseUnit && String(doseUnit).toLowerCase().indexOf('tydz') >= 0) naKgDobe = d / 7;
    var x = naKgDobe * m;
    return isFinite(x) ? x : undefined;
  }
  // Program z tabeli programów (VildaGhProgramyDane, czytana przy wywołaniu) albo null. Przy powtórzonym kodzie — ostatni
  // (jak kalkulator i VildaGhDawka.zakresProgramu; dane produkcyjne mają kody jednoznaczne).
  function programDanych(kod) {
    var D = w.VildaGhProgramyDane;
    var P = D && Array.isArray(D.programy) ? D.programy : [];
    for (var i = P.length - 1; i >= 0; i -= 1) if (P[i] && P[i].kod === kod) return P[i];
    return null;
  }
  // Schemat, w którym zapisany punkt podawał dawkę: 'dobowy' | 'tygodniowy' | 'naPodanie' albo null (nieznany).
  // Wartość pola z editDoseFieldValue monitora ma schemat „wartości”: tygodniowy przy jednostce z „tydz” (× 7), na podanie
  // przy preparacie Increlexu (÷ 2), inaczej dobowy. Schemat „rzeczywisty”: preparat punktu znany modułowi dawki → jego
  // schemat; preparat nieznany (brak, pusty, spoza danych) → jedyny schemat preparatów programu punktu zgodny z jednostką
  // (jednostka tygodniowa → schemat tygodniowy, inna → pozostałe; SNP z jednostką dobową → dobowy, IGF-1 → na podanie);
  // bez programu w tabeli albo przy kilku schematach — nieznany. Schemat znany = oba równe.
  function schematPunktu(E, n) {
    var tydz = !!(n.doseUnit && /tydz/i.test(n.doseUnit));
    var P = E.preparat(n.drug);
    var wartosci = tydz ? 'tygodniowy' : (P && P.schemat === 'naPodanie' ? 'naPodanie' : 'dobowy');
    var rzeczywisty = P ? P.schemat : null;
    if (!P) {
      var prog = programDanych(n.program);
      var schematy = [];
      (prog && Array.isArray(prog.preparaty) ? prog.preparaty : []).forEach(function (lek) {
        var Q = E.preparat(lek);
        if (Q && (Q.schemat === 'tygodniowy') === tydz && schematy.indexOf(Q.schemat) < 0) schematy.push(Q.schemat);
      });
      rzeczywisty = schematy.length === 1 ? schematy[0] : null;
    }
    return rzeczywisty === wartosci ? wartosci : null;
  }

  // Wartość pola „dawka podawana” z zapisanego punktu w jednostce schematu preparatu `preparat` (wybranego w oknie):
  // mg/dobę, mg/tydzień (Ngenla) albo mg na podanie (Increlex) — liczba albo null. Liczby 1:1 z editDoseFieldValue
  // i computeDoseAbs monitora: doseAbs (gdy liczbowe, isFinite) albo dose × masa (jednostka tygodniowa: dose / 7 × masa),
  // potem jednostka tygodniowa × 7, Increlex ÷ 2, Number(x.toFixed(3)); monitor daje napis, tu liczba (String(wynik) =
  // napis monitora). REGUŁA BEZPIECZEŃSTWA (P-GH-DO-KARTY etap 4a): null — pole zostaje puste — gdy schemat punktu jest
  // nieznany (schematPunktu) albo różny od schematu preparatu `preparat`, gdy `preparat` nie jest znany modułowi dawki
  // i bez modułu dawki (opcje.dawka jak w polaZPodawanej) — inaczej wartość dobowa trafiłaby do pola „na podanie” (× 2
  // przy zapisie) albo tygodniowa do pola dobowego (× 7). Także null, gdy dawki nie da się policzyć (monitor: pusty napis)
  // albo wynik nie jest dodatni (0, ujemny, 0 po zaokrągleniu — monitor pokazałby taką liczbę; pole zostaje puste).
  function podawanaZPunktu(punkt, preparat, opcje) {
    var n = punkt;
    if (Object(n) !== n) return null;
    var E = modulDawki(opcje);
    var Okno = E ? E.preparat(preparat) : null;
    if (!Okno) return null;
    var schemat = schematPunktu(E, n);
    if (!schemat || schemat !== Okno.schemat) return null;
    var a = n.doseAbs != null && isFinite(n.doseAbs) ? parseFloat(n.doseAbs) : dobowaZDawkiNaKg(n.dose, n.weight, n.doseUnit);
    if (a == null || !isFinite(a)) return null;
    var x = Number((schemat === 'tygodniowy' ? a * 7 : schemat === 'naPodanie' ? a / 2 : a).toFixed(3));
    return x > 0 ? x : null;
  }

  // ---- Funkcje z efektami (zależności czytane dopiero przy wywołaniu) -------------------------------------------

  function persistence() {
    var P = w.VildaPersistence;
    return P && (typeof P === 'object' || typeof P === 'function') ? P : null;
  }

  // Lista z pamięci modułu GH_THERAPY_POINTS (jak be() monitora); bez zdarzenia, bez zapisu do window.
  function wczytaj() {
    try {
      var P = persistence();
      if (P && typeof P.readModuleJSON === 'function') {
        var n = P.readModuleJSON(KLUCZ_MODULU, []);
        return Array.isArray(n) ? n : [];
      }
    } catch (e) { /* jak monitor: błąd odczytu = pusta lista */ }
    return [];
  }

  var kanal = null;
  var kanalZamkniety = false;
  function zamknijKanal() {
    kanalZamkniety = true;
    try { if (kanal) kanal.close(); } catch (e) { /* kanał już zamknięty */ }
  }
  function wlasnyKanal() {
    if (kanalZamkniety) return null;
    if (!kanal) {
      if (typeof w.BroadcastChannel !== 'function') return null;
      kanal = new w.BroadcastChannel(KANAL);
      try {
        if (typeof w.addEventListener === 'function') {
          w.addEventListener('pagehide', zamknijKanal, { once: true });
          w.addEventListener('beforeunload', zamknijKanal, { once: true });
        }
      } catch (e) { /* bez sprzątania przy zamknięciu strony */ }
    }
    return kanal;
  }
  // tabId do informacji w gotowe(): getTabId(), a bez niego vildaTabIdV1 z sessionStorage, na końcu pusty.
  function tabId() {
    try {
      var P = persistence();
      if (P && typeof P.getTabId === 'function') return P.getTabId();
      return (w.sessionStorage && w.sessionStorage.getItem('vildaTabIdV1')) || '';
    } catch (e) { return ''; }
  }
  // Dopisanie tabId dokładnie jak Y() monitora: getTabId(), a bez niego vildaTabIdV1 z sessionStorage (gdy magazyn
  // istnieje); wyjątek albo brak obu — komunikat bez pola tabId (odbiornik w app.js traktuje to jak brak karty).
  function dopiszTabId(m) {
    if (!m || typeof m !== 'object' || m.tabId) return;
    try {
      var P = w.VildaPersistence;
      if (P && typeof P.getTabId === 'function') m.tabId = P.getTabId();
      else if (w.sessionStorage) m.tabId = w.sessionStorage.getItem('vildaTabIdV1') || '';
    } catch (e) { /* jak Y(): bez tabId */ }
  }
  function nadajWlasnym(m) {
    var k = wlasnyKanal();
    if (!k || typeof k.postMessage !== 'function') return false;
    dopiszTabId(m);
    k.postMessage(m);
    return true;
  }

  // = L() monitora, krok po kroku, każdy w osobnym try (nie rzuca):
  //   0. window.ghTherapyPoints = lista (tylko inna referencja; w monitorze to brak operacji),
  //   1. writeModuleJSON(GH_THERAPY_POINTS, lista, {force:true}) — synchronicznie, przed sygnałami; po udanym zapisie
  //      VildaBoneAge spisuje, przy których pomiarach stała dawna wartość bez daty (P-WIEK-KOSTNY-ODCZYT),
  //   2. zdarzenie vilda:therapy-points-changed {source:'gh'},
  //   3. {type:'update'} z tabId: przez opcje.nadaj (monitor podaje własne Y) albo przez własny leniwy kanał.
  // opcje.blad(e): dziennik błędu kroku 1 i 3 (monitor podaje własny, jak dotąd w L()); bez niego błąd jest cichy.
  // Nie woła odświeżenia tabeli, wskaźnika zapisu ani mostka — to zostaje u wołającego.
  function zapisz(lista, opcje) {
    var wynik = { modul: false, zdarzenie: false, kanal: false };
    var L = Array.isArray(lista) ? lista : [];
    function zglos(e) {
      try { if (opcje && typeof opcje.blad === 'function') opcje.blad(e); } catch (e2) { /* dziennik nie zatrzymuje zapisu */ }
    }
    // Monitor zmienia listę okna w miejscu. Jej stan sprzed zmiany ma wtedy tylko pamięć modułu.
    var kosc = w.VildaBoneAge && typeof w.VildaBoneAge.pointsChanged === 'function' ? w.VildaBoneAge : null, przed = null;
    if (kosc) przed = Array.isArray(w.ghTherapyPoints) && w.ghTherapyPoints !== lista ? w.ghTherapyPoints : wczytaj();
    try { if (Array.isArray(lista) && w.ghTherapyPoints !== lista) w.ghTherapyPoints = lista; } catch (e) { /* okno tylko do odczytu */ }
    try {
      var P = persistence();
      if (P && typeof P.writeModuleJSON === 'function') wynik.modul = !!P.writeModuleJSON(KLUCZ_MODULU, L, { force: true });
    } catch (e) { zglos(e); /* jak monitor: wynik zapisu nie zatrzymuje sygnałów */ }
    try {
      if (wynik.modul && kosc) kosc.pointsChanged(przed, L);
    } catch (e) { zglos(e); }
    try {
      w.document.dispatchEvent(new w.CustomEvent('vilda:therapy-points-changed', { detail: { source: 'gh' } }));
      wynik.zdarzenie = true;
    } catch (e) { /* brak document albo CustomEvent */ }
    try {
      var m = { type: 'update' };
      wynik.kanal = !!(opcje && typeof opcje.nadaj === 'function' ? opcje.nadaj(m) : nadajWlasnym(m));
    } catch (e) { zglos(e); /* brak albo zamknięty kanał */ }
    return wynik;
  }

  // ---- Wiek kostny pomiaru punktu (P-WIEK-KOSTNY-ODCZYT) ---------------------------------------------------------

  function lataKostne(v) {
    var n = v == null || String(v).trim() === '' ? NaN : Number(String(v).replace(',', '.'));
    return n > 0 && n <= 20 ? n : null;
  }
  // Punkt → { lata, skad, rozny }. lata — wiek kostny zapisany w punkcie (skad: null), a gdy punkt go nie ma, wartość jego
  // pomiaru: wiersza historii ('historia') albo badania tej wizyty ('wizyta'). rozny — wpis `konflikty` wspólnego odczytu,
  // gdy ten sam pomiar ma dwie różne wartości; wtedy o tym, która się liczy, mówi rozny.liczona.
  // Kopii dawnej wartości ani wartości bez daty (odczyt.bezCzasu) lista nie przypisuje pomiarowi punktu.
  function wartoscPomiaru(k) { return k.gdzie === 'wizyta' ? k.liczona : k.wiersz; }
  function wiekiPomiarow(lista, odczyt, latWiersza) {
    var wynik = new Map(), wizyta = odczyt && odczyt.wizyta, konflikty = odczyt && odczyt.konflikty || [];
    (Array.isArray(lista) ? lista : []).forEach(function (p) {
      if (Object(p) !== p) return;
      var lata = lataKostne(p.boneAge), skad = null;
      if (lata == null && odczyt) {
        lata = lataKostne(latWiersza(p));
        if (lata != null && lata !== odczyt.bezCzasu) skad = 'historia';
        else if (wizyta && wizyta.uid && p.measurementUid === wizyta.uid) { lata = wizyta.lata; skad = 'wizyta'; }
        else lata = null;
      }
      wynik.set(p, { lata: lata, skad: skad, rozny: konflikty.filter(function (k) {
        return k.punkty.some(function (id) { return String(id) === String(p.id); }) &&
          (k.liczona == null || k.wPunktach.some(function (v) { return v !== wartoscPomiaru(k); }));
      })[0] || null });
    });
    return wynik;
  }
  // Lista robocza: pomiary czytane z otwartego formularza, więc ostrzeżenie znika zaraz po poprawce.
  function wiekiKostne(lista) {
    var B = w.VildaBoneAge, W = w.VildaAdvancedGrowth, odczyt = null, kopie = new Map(), odczyty = new Map();
    try {
      odczyt = B && typeof B.study === 'function' ? B.study() : null;
      if (odczyt && W) {
        var wiersze = Array.from(w.document.querySelectorAll('#advMeasurements .measure-row'));
        kopie = B.rowCopies(Array.isArray(lista) ? lista : [], wiersze);
        odczyty = B.therapyReadings(wiersze);
      }
    } catch (e) { /* bez formularza zostają wartości zapisane w punktach */ }
    return wiekiPomiarow(lista, odczyt, function (p) {
      var r = kopie.get(p), pole = r && r.querySelector('.adv-bone-age'), wlasny = lataKostne(pole && pole.value);
      if (r && odczyt && odczyt.wpisyKopii.some(function (k) { return k.rowNode === r; })) return null;
      return wlasny != null || !r || !odczyty.get(r) ? wlasny : odczyty.get(r).boneAgeYears;
    });
  }
  // Lista z zapisanej karty: pary punkt–wiersz z sejfu, ten sam odczyt co norma tempa i kafel „Wiek kostny (ost.)”.
  function wiekiKostneZapisu(zapis, odczyt) {
    var H = w.VildaGrowthHistory, pary = new Map();
    if (odczyt && H && typeof H.tempoMeasurements === 'function') H.tempoMeasurements(zapis, pary);
    return wiekiPomiarow(zapis && zapis.ghTherapyPoints, odczyt, function (p) {
      var r = pary.get(p) && pary.get(p).row;
      return r && !odczyt.wpisyKopii.some(function (k) {
        return ['uid', 'ageMonths', 'height', 'weight', 'dateISO'].every(function (nazwa) { return (k[nazwa] || null) === (r[nazwa] || null); });
      }) ? r.boneAgeYears : null;
    });
  }
  // Rozbieżności pomiarów listy, każda raz, w kolejności wspólnego odczytu.
  function rozbieznosci(wieki) {
    return Array.from(new Set(Array.from(wieki ? wieki.values() : []).map(function (x) { return x.rozny; }).filter(Boolean)))
      .sort(function (a, b) { return a.atAgeMonths - b.atAgeMonths; });
  }
  function lataTekst(v) { return (Number(v.toFixed(1)) === v ? v.toFixed(1) : String(v)).replace('.', ',') + ' l.'; }
  function opisRozbieznosci(k) {
    function spis(wartosci) {
      var t = wartosci.map(lataTekst);
      return t.length < 2 ? t.join('') : t.slice(0, -1).join(', ') + ' i ' + t[t.length - 1];
    }
    var wiek = 'Wiek ' + Math.floor(k.atAgeMonths / 12) + ' l. ' + k.atAgeMonths % 12 + ' mies. ';
    if (k.liczona == null) return wiek + 'Punkty leczenia tego pomiaru mają różny wiek kostny: ' + spis(k.wPunktach) +
      ' Do czasu poprawy pomiar jest liczony bez wieku kostnego.';
    var tutaj = wartoscPomiaru(k), inne = k.wPunktach.filter(function (v) { return v !== tutaj; });
    return wiek + (inne.length === 1 ? 'Punkt leczenia ma' : 'Punkty leczenia mają') + ' wiek kostny ' + spis(inne) +
      (k.gdzie === 'wizyta' && k.wiersz !== k.liczona ? ', a pole wieku kostnego tej wizyty ' : ', a historia pomiarów ') + lataTekst(tutaj) +
      ' Obliczenia korzystają z ' + lataTekst(k.liczona) + ' Sprawdź wynik badania i popraw błędną wartość.';
  }
  // Dopisek przy samym punkcie: tylko gdy różni się wartość tego punktu.
  function dopisekRozbieznosci(p, x) {
    var k = x && x.rozny, tutaj = k && wartoscPomiaru(k), wlasny = lataKostne(p && p.boneAge);
    if (!k || wlasny == null || k.liczona != null && wlasny === tutaj) return '';
    return k.liczona == null ? 'inny punkt tego pomiaru ma inny wiek kostny'
      : (k.gdzie === 'wizyta' && k.wiersz !== k.liczona ? 'w polu tej wizyty ' : 'w historii pomiarów ') + lataTekst(tutaj);
  }

  // Czy zależności są dostępne: braki blokują zapis przez API; kanał i tabId tylko informacyjnie. opcje.kursy
  // (P-GH-WZNOWIENIE część 2) — także reguła kursów VildaTrajectoryAnalysis.ghKursy (bez niej sprawdzRodzaj odmawia).
  function gotowe(opcje) {
    var braki = [];
    var P = persistence();
    if (!P || typeof P.readModuleJSON !== 'function') braki.push('VildaPersistence.readModuleJSON');
    if (!P || typeof P.writeModuleJSON !== 'function') braki.push('VildaPersistence.writeModuleJSON');
    if (opcje && opcje.dawka && !modulDawki(opcje)) braki.push('VildaGhDawka.preparat');
    if (opcje && opcje.kursy && !regulaKursow()) braki.push('VildaTrajectoryAnalysis.ghKursy');
    return { ok: braki.length === 0, braki: braki, kanal: typeof w.BroadcastChannel === 'function', tabId: !!tabId() };
  }

  w.VildaGhPunkty = Object.freeze({
    wersja: 5,
    KLUCZE: KLUCZE,
    RODZAJE: RODZAJE,
    KOMUNIKATY: KOMUNIKATY,
    normalizujWiek: normalizujWiek,
    wiekLacznieMies: wiekLacznieMies,
    wiekMiesZPol: wiekMiesZPol,
    sprawdzRodzaj: sprawdzRodzaj,
    dostepneRodzaje: dostepneRodzaje,
    sprawdzWartosci: sprawdzWartosci,
    jednostkaDawki: jednostkaDawki,
    dniIgf: dniIgf,
    polaZPodawanej: polaZPodawanej,
    noweId: noweId,
    punkt: punkt,
    zmienWMiejscu: zmienWMiejscu,
    uszkodzone: uszkodzone,
    bezUszkodzonych: bezUszkodzonych,
    komunikatyUszkodzonych: komunikatyUszkodzonych,
    sprawdzZmiane: sprawdzZmiane,
    sprawdzUsuniecie: sprawdzUsuniecie,
    usun: usun,
    podawanaZPunktu: podawanaZPunktu,
    wiekKostny: Object.freeze({
      listy: wiekiKostne, zapisu: wiekiKostneZapisu, rozbieznosci: rozbieznosci, opis: opisRozbieznosci, dopisek: dopisekRozbieznosci
    }),
    wczytaj: wczytaj,
    zapisz: zapisz,
    gotowe: gotowe
  });
})(typeof window !== 'undefined' ? window : globalThis);
