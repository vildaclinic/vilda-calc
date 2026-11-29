/* vilda_puberty_source.js — sekcja „Dojrzewanie płciowe" z Karty Pacjenta jako źródło
 * danych o czasie pokwitania.
 *
 * PO CO TO JEST: normy tempa wzrastania Kelly'ego mają osobne wartości LMS dla dzieci
 * dojrzewających wcześniej, przeciętnie i później, ale wybór podgrupy wymaga JEDNEJ
 * liczby, której aplikacja dotąd nigdzie nie zbierała — wieku startu pokwitania.
 * Bez niej podgrupy są martwym kodem: silnik zawsze liczy na uśrednionej krzywej.
 *
 * DWIE LICZBY, DWIE ROLE:
 *
 *   wiek startu pokwitania (u dziewcząt B2/telarche, u chłopców objętość jąder 4 ml)
 *     — TO jest zmienna, na której zbudowano podgrupy Kelly'ego, i tylko ona je wybiera;
 *
 *   wiek menarche
 *     — fakt kliniczny wart zapisania, ale NIE zamiennik powyższego. Odstęp między
 *       telarche a pierwszą miesiączką jest indywidualny (typowo 2–2,5 roku, ale to
 *       wartość opisowa, nie przelicznik), więc podstawienie jednego za drugie byłoby
 *       progiem wymyślonym przez aplikację. Ten moduł tego nie robi i silnik też nie.
 *
 * ZASADA: moduł niczego nie liczy i niczego nie zapisuje. Czyta rekord pacjenta,
 * zapamiętuje sekcję i podaje ją w kształcie, którego oczekuje `VildaHeightVelocity`.
 * Wzorzec przepisany z `vilda_perinatal_source.js` — jedno miejsce, w którym rozstrzyga
 * się, skąd te dane pochodzą.
 *
 * CZEGO TU NIE MA: żadnej reguły „jeśli brak startu, przyjmij X". Brak danych zostaje
 * brakiem danych i silnik dostaje null.
 */
(function (w) {
  'use strict';

  var VERSION = '13';

  // GROWTH-PRED-TW2B: heightAtMenarcheCm — wzrost w chwili menarche (cm), do prognozy
  // wzrostu ostatecznego; podgrup Kelly'ego nie wybiera.
  // GROWTH-PRED-TW2C: boneAgeAtMenarcheYears — wiek kostny z RTG przy menarche (korekta Cho 2026).
  // GROWTH-PRED-PUB1: gnrhaStatus/gnrhaStartAgeYears/gnrhaStopAgeYears — leczenie analogiem GnRH.
  var POLA = ['onsetAgeYears', 'menarcheAgeYears', 'heightAtMenarcheCm', 'boneAgeAtMenarcheYears',
    'gnrhaStatus', 'gnrhaStartAgeYears', 'gnrhaStopAgeYears', 'cdgpDeclared'];
  var GNRHA_DOPUSZCZALNE = { brak: 1, 'w-trakcie': 1, zakonczone: 1 };

  // Deklaracja KOWD jest odpowiedzia lekarza, nie wynikiem automatu — dopuszczalne sa
  // wylacznie te dwie wartosci, brak odpowiedzi zostaje brakiem odpowiedzi.
  var KOWD_DOPUSZCZALNE = { tak: 1, nie: 1 };

  /* STAN NA DZIEŃ POMIARU — cztery pola, których sekcja `puberty` nie zawiera, bo to nie są
   * fakty trwałe: etap Tannera i objętość jąder zmieniają się z wizyty na wizytę, a wywiad
   * o rodzinnym opóźnieniu pokwitania i wykluczenie przyczyn wtórnych są oceną z tej wizyty.
   * Zapisuje je POMIAR — leżą w `user.tannerStage` i w `advanced.*`.
   *
   * PO CO TU SĄ: strona bez formularza głównego (DocPro w powłoce `app.html`) nie ma tych
   * pól w ogóle, a liczy z nich to samo, co strona główna — i bez nich dawała temu samemu
   * pacjentowi uboższy wynik. Zamiast powielać pola i obliczenia, bierze wartości stąd.
   * Klucze to identyfikatory pól formularza głównego, żeby konsument nie musiał znać
   * kształtu rekordu. */
  var POLA_STANU = {
    tannerStage: 'etap',
    advTesticularVolume: 'jadra',
    advFamilyDelayedPuberty: 'wywiadOpoznienie',
    advGrowthExclusion: 'wykluczenie'
  };

  function liczba(x) {
    if (typeof x === 'number') return isFinite(x) ? x : null;
    if (typeof x !== 'string') return null;
    var t = x.trim().replace(',', '.');
    if (t === '') return null;
    var v = parseFloat(t);
    return isFinite(v) ? v : null;
  }

  function plec(x) {
    var t = (x == null ? '' : String(x)).trim().toUpperCase();
    if (t === 'K' || t === 'F' || t === 'FEMALE') return 'F';
    if (t === 'M' || t === 'MALE') return 'M';
    return '';
  }

  /* Czysta zamiana sekcji `puberty` rekordu na wejście silnika. Zwraca null, gdy sekcja
   * nie niesie żadnej z dwóch liczb — pusty obiekt kłamałby, że dane są. */
  function naWejscie(puberty) {
    if (!puberty || typeof puberty !== 'object') return null;
    var start = liczba(puberty.onsetAgeYears);
    var menarche = liczba(puberty.menarcheAgeYears);
    var wzrostMenarche = liczba(puberty.heightAtMenarcheCm);
    var kostnyMenarche = liczba(puberty.boneAgeAtMenarcheYears);
    var gnrhaStatus = typeof puberty.gnrhaStatus === 'string'
      && Object.prototype.hasOwnProperty.call(GNRHA_DOPUSZCZALNE, puberty.gnrhaStatus)
      ? puberty.gnrhaStatus : '';
    var gnrhaStart = liczba(puberty.gnrhaStartAgeYears);
    var gnrhaStop = liczba(puberty.gnrhaStopAgeYears);
    var kowd = typeof puberty.cdgpDeclared === 'string'
      && Object.prototype.hasOwnProperty.call(KOWD_DOPUSZCZALNE, puberty.cdgpDeclared)
      ? puberty.cdgpDeclared : '';
    if (start == null && menarche == null && wzrostMenarche == null && kostnyMenarche == null
      && !gnrhaStatus && gnrhaStart == null && gnrhaStop == null && !kowd) return null;
    return {
      wiekStartuPokwitaniaLat: start,
      wiekMenarcheLat: menarche,
      wzrostPrzyMenarcheCm: wzrostMenarche,
      wiekKostnyPrzyMenarcheLat: kostnyMenarche,
      gnrhaStatus: gnrhaStatus,
      gnrhaStartLat: gnrhaStart,
      gnrhaStopLat: gnrhaStop,
      kowd: kowd,
      zKartyPacjenta: true
    };
  }

  function tekst(x) {
    return x == null ? '' : String(x).trim();
  }

  /* Wiek pomiaru w miesiącach — potrzebny WYŁĄCZNIE do reguły świeżości etapu. Rekord trzyma
   * go rozbitego na lata i miesiące; brak obu znaczy „nie wiadomo kiedy", a nie „w zerowym
   * miesiącu życia", więc wtedy zwracamy null i świeżości nie da się ocenić. */
  function wiekPomiaruMies(user) {
    if (!user || typeof user !== 'object') return null;
    var lat = liczba(user.age);
    var mies = liczba(user.ageMonths);
    if (lat == null && mies == null) return null;
    return (lat == null ? 0 : lat) * 12 + (mies == null ? 0 : mies);
  }

  /* Czysta zamiana payloadu na „stan na dzień pomiaru". Zwraca null, gdy nie ma ANI JEDNEJ
   * z czterech wartości — sam wiek pomiaru niczego nie niesie. */
  function stanZPayloadu(payload) {
    var p = payload && typeof payload === 'object' ? payload : null;
    if (!p) return null;
    var u = p.user && typeof p.user === 'object' ? p.user : null;
    var a = p.advanced && typeof p.advanced === 'object' ? p.advanced : null;
    var s = {
      etap: tekst(u ? u.tannerStage : null),
      jadra: tekst(a ? a.testicularVolume : null),
      wywiadOpoznienie: tekst(a ? a.familyDelayedPuberty : null),
      wykluczenie: tekst(a ? a.growthExclusion : null),
      wiekWpisuMies: wiekPomiaruMies(u)
    };
    if (!s.etap && !s.jadra && !s.wywiadOpoznienie && !s.wykluczenie) return null;
    return s;
  }

  function niesieDane(s) {
    return !!(s && typeof s === 'object'
      && (s.wiekStartuPokwitaniaLat != null || s.wiekMenarcheLat != null
        || s.wzrostPrzyMenarcheCm != null || s.wiekKostnyPrzyMenarcheLat != null
        || s.gnrhaStatus || s.gnrhaStartLat != null || s.gnrhaStopLat != null || s.kowd));
  }

  // ── Pamięć sekcji ────────────────────────────────────────────────────────────
  //
  // Konsument czyta synchronicznie, a rekord z vaulta przychodzi obietnicą — więc sekcja
  // jest zapamiętywana przy wczytaniu pacjenta. Ten sam wzorzec, co w module
  // okołoporodowym i w prefillu karty SGA.

  var zapamietane = null;
  var zapamietanyPacjent = null;
  var sejfPamieci = null;
  var statusOdczytu = 'unavailable';
  var generacjaOdczytu = 0;
  var podpietySejf = null;

  function identyfikator(value) {
    return tekst(value) || null;
  }

  function biezacaTozsamosc() {
    try {
      if (w.sessionStorage && typeof w.sessionStorage.getItem === 'function') {
        // W ramce zmienna window może jeszcze wskazywać poprzedniego pacjenta.
        // Brak klucza w dostępnym magazynie oznacza wyczyszczenie tożsamości.
        return { znana: true, id: identyfikator(w.sessionStorage.getItem('vildaCurrentPatientId')) };
      }
    } catch (e) { /* brak dostępu do magazynu — pozostaje tożsamość okna */ }
    return { znana: typeof w._vildaCurrentPatientId !== 'undefined', id: identyfikator(w._vildaCurrentPatientId) };
  }

  function pasujeDoTozsamosci(patientId) {
    var aktualny = biezacaTozsamosc();
    return !aktualny.znana || aktualny.id === patientId;
  }

  function sejfOdblokowany() {
    try {
      var V = w.VildaVault;
      return !!(V && (!sejfPamieci || sejfPamieci === V) && typeof V.isUnlocked === 'function' && V.isUnlocked());
    } catch (e) { return false; }
  }

  function pamiecBiezaca() {
    return !zapamietanyPacjent || (pasujeDoTozsamosci(zapamietanyPacjent) && sejfOdblokowany()) ? zapamietane : null;
  }

  /* Wspólny sygnał zmiany źródeł pacjenta (vilda_zrodla_pacjenta.js) — patrz opis w tamtym
   * pliku. Odczyt rekordu z sejfu jest asynchroniczny; bez ogłoszenia strona liczy dalej na
   * danych sprzed odczytu. Moduł nadal niczego nie liczy. */
  function oglos() {
    try {
      var Z = w.VildaZrodlaPacjenta;
      if (Z && typeof Z.ogloszJesliInne === 'function') Z.ogloszJesliInne('puberty', {
        patientId: zapamietanyPacjent, status: statusOdczytu, data: zapamietane
      });
    } catch (e) { /* brak wspolnego sygnalu — modul dziala jak dotad */ }
  }

  function opublikuj(payload, patientId, status) {
    var p = payload && typeof payload === 'object' && payload.puberty
      && typeof payload.puberty === 'object' ? payload.puberty : null;
    var we = naWejscie(p);
    var stan = stanZPayloadu(payload);
    var neonatal = neonatalZPayloadu(payload);
    var assessmentContext = ocenaZPayloadu(payload, status);
    var maOcene = assessmentContext && (assessmentContext.status !== 'absent' || assessmentContext.legacy);
    zapamietane = (we || stan || neonatal || maOcene)
      ? { we: we, stan: stan, plec: plec(payload && payload.user ? payload.user.sex : null) }
      : null;
    if (neonatal) zapamietane.neonatalAge = neonatal;
    if (assessmentContext && zapamietane) zapamietane.assessmentContext = assessmentContext;
    zapamietanyPacjent = patientId;
    sejfPamieci = patientId ? w.VildaVault || null : null;
    statusOdczytu = status;
    oglos();
    return zapamietane;
  }

  /* Addytywny kontrakt obserwacji. Odczyt ostatniego zapisu nie potwierdza, że jego
   * stadium opisuje bieżącą wizytę. Zachowujemy daty i płeć samej oceny; nie tworzymy
   * G/Th ze starego numeru ani z płci rekordu. Dotychczasowy stan i konsumenci nadal
   * mają własne API — nowa ocena nie wypełnia automatycznie `state.etap`.
   * Starsza strona bez modelu zachowuje dotychczasowy kształt kontekstu. */
  function ocenaZPayloadu(payload, status) {
    var model = w.VildaPubertyAssessment;
    if (status !== 'ready' || !model || typeof model.readUser !== 'function') return null;
    return model.readUser(payload && payload.user);
  }

  function kopiaOceny(context) {
    if (!context) return null;
    var model = w.VildaPubertyAssessment;
    if (!model || typeof model.clone !== 'function') return null;
    return {
      status: context.status,
      assessment: model.clone(context.assessment),
      legacy: context.legacy ? Object.assign({}, context.legacy) : null
    };
  }

  // Same patient/vault lifecycle as puberty. Do not read the unscoped perinatal
  // cache: it may still contain the previous patient during an asynchronous load.
  function neonatalZPayloadu(payload) {
    var p = payload && payload.perinatal;
    if (!p || p.gestationalWeeks == null || typeof p.gestationalWeeks === 'boolean' || tekst(p.gestationalWeeks) === '') return null;
    var weeks = Number(p.gestationalWeeks);
    var hasDays = p.gestationalDays != null && tekst(p.gestationalDays) !== '';
    var days = hasDays ? Number(p.gestationalDays) : null;
    if (!Number.isSafeInteger(weeks) || weeks < 0
      || hasDays && (typeof p.gestationalDays === 'boolean' || !Number.isSafeInteger(days) || days < 0 || days > 6)) return null;
    var lower = weeks * 7 + (hasDays ? days : 0);
    if (!Number.isSafeInteger(lower + 6)) return null;
    return { gestationalDays: { lower: lower, upper: hasDays ? lower : lower + 6, source: 'patient-record' } };
  }

  /* Zachowane synchroniczne API dla konsumentów danych bez sejfu. Bez jawnego ID
   * sekcja jest dostępna tylko przez dotychczasowe gettery; nie przypisujemy jej
   * automatycznie do pacjenta aktualnie wyświetlanego w innej części aplikacji. */
  function zapamietaj(payload, patientId) {
    generacjaOdczytu += 1;
    var published = opublikuj(payload, identyfikator(patientId), 'ready');
    return published && published.assessmentContext
      ? Object.assign({}, published, { assessmentContext: kopiaOceny(published.assessmentContext) }) : published;
  }

  function zapomnij() {
    generacjaOdczytu += 1;
    opublikuj(null, null, 'unavailable');
  }

  /* Odczyt powiązany z tożsamością. Status jest częścią sygnału zmiany, więc
   * loading -> ready/unavailable odświeża formularz także dla pustej sekcji.
   * Ciche odświeżenie w tle (patrz wczytaj()) statusu nie zmienia.
   * Kopie zapobiegają zmienianiu pamięci źródła przez odbiorcę. */
  function kontekstPacjenta(patientId) {
    var id = identyfikator(patientId);
    var zgodny = id && id === zapamietanyPacjent && pasujeDoTozsamosci(id) && sejfOdblokowany();
    var status = zgodny ? statusOdczytu : 'unavailable';
    var context = {
      patientId: id, status: status,
      // Płeć to część pochodzenia zapisanego wywiadu. Konsument nie może
      // reinterpretować początku pokwitania według późniejszej korekty formularza.
      sourceSex: status === 'ready' && zapamietane ? zapamietane.plec || null : null,
      puberty: status === 'ready' && zapamietane && zapamietane.we ? Object.assign({}, zapamietane.we) : null,
      state: status === 'ready' && zapamietane && zapamietane.stan ? Object.assign({}, zapamietane.stan) : null
    };
    if (status === 'ready' && zapamietane && zapamietane.neonatalAge) {
      context.neonatalAge = { gestationalDays: Object.assign({}, zapamietane.neonatalAge.gestationalDays) };
    }
    if (w.VildaPubertyAssessment) {
      context.assessmentContext = status === 'ready'
        ? kopiaOceny(zapamietane ? zapamietane.assessmentContext : ocenaZPayloadu(null, status)) : null;
    }
    return context;
  }

  function zKartyPacjenta() {
    var pamiec = pamiecBiezaca();
    return pamiec ? pamiec.we : null;
  }

  function stanBiezacy() {
    var pamiec = pamiecBiezaca();
    return pamiec ? pamiec.stan : null;
  }

  function pole(id) {
    try {
      return w.document && typeof w.document.getElementById === 'function'
        ? w.document.getElementById(id) : null;
    } catch (e) { return null; }
  }

  /* JEDNE DRZWI dla obu konsumentów (statusu pokwitania i karty zaawansowanej): wartość
   * pola tam, gdzie pole JEST, a wartość z rekordu tam, gdzie pola NIE MA.
   *
   * Rozstrzyga OBECNOŚĆ pola, nie jego wypełnienie — i to jest cała reguła. Puste pole na
   * stronie, która je ma, jest zdaniem lekarza „dziś nie oceniono" i rekord go nie
   * nadpisuje; strona bez tego pola nie mówi nic i dopiero tam wchodzi rekord. Dzięki temu
   * na stronie głównej nie zmienia się nic, a DocPro przestaje liczyć bez danych. */
  function zPolaLubRekordu(id) {
    var e = pole(id);
    if (e) return e.value == null ? '' : String(e.value);
    if (!Object.prototype.hasOwnProperty.call(POLA_STANU, id)) return '';
    var s = stanBiezacy();
    return s && s[POLA_STANU[id]] ? s[POLA_STANU[id]] : '';
  }

  /* Wiek pomiaru, z którego pochodzi zapamiętany stan — konsument porównuje go z wiekiem
   * bieżącym, żeby zastosować regułę świeżości. */
  function wiekStanuMies() {
    var s = stanBiezacy();
    return s && s.wiekWpisuMies != null ? s.wiekWpisuMies : null;
  }

  function plecRekordu() {
    var pamiec = pamiecBiezaca();
    return pamiec ? pamiec.plec : '';
  }

  // The active visit is a separate source from the newest vault snapshot.
  // A background refresh may update that snapshot without examining the child
  // again, so it must not replace the form's G/Th/P carrier.
  function aktywnaOcena(options) {
    var runtime = w.VildaPubertyAssessmentContext;
    return runtime && typeof runtime.readActiveContext === 'function'
      ? runtime.readActiveContext(options || {}) : null;
  }

  // Dane o pokwitaniu, których w tej chwili ma używać reszta aplikacji.
  function biezace() {
    var s = zKartyPacjenta();
    return niesieDane(s) ? s : null;
  }

  /* Ocena wieku startu pokwitania wobec kohorty Kelly'ego — cienka delegacja do silnika,
   * żeby konsument nie musiał znać ani progów, ani kryteriów włączenia kohorty. Bez
   * silnika albo bez danych zwraca null; sam tych progów nie kopiuje. */
  function ocenStart(plecArg) {
    var H = w.VildaHeightVelocity;
    var s = biezace();
    if (!H || typeof H.ocenStartPokwitania !== 'function' || !s) return null;
    var pl = plec(plecArg) || plecRekordu();
    if (!pl) return null;
    return H.ocenStartPokwitania(pl, s.wiekStartuPokwitaniaLat);
  }

  // ── Wczytanie z vaulta ───────────────────────────────────────────────────────

  /* Dwa rodzaje odczytu (P-POKWITANIE-W-TLE, decyzja właściciela 2026-10-12).
   *
   *   Jawny: `vilda:patient-loaded`, inny pacjent, odczyt jeszcze niezakończony, inna
   *   instancja sejfu. Pamięć jest czyszczona od razu (`loading`/`unavailable`), bo poprzedni
   *   wynik nie potwierdza rekordu, który właśnie wczytano.
   *
   *   W tle: `odswiez()` (synchronizacja, sesja, panel konta, `storage`, `auth-loaded`) dla
   *   TEGO SAMEGO pacjenta z TEGO SAMEGO odblokowanego sejfu, gdy pamięć niesie udany odczyt
   *   (`ready`). Ostatni potwierdzony rekord tego pacjenta zostaje do końca odczytu, a nowy wynik
   *   go podmienia; `ogloszJesliInne` zamawia przeliczenie tylko przy różnicy. Błąd odczytu
   *   czyści jak dotąd. Wcześniej każda wymiana synchronizacji (na stronie samodzielnej co
   *   ok. 20 s) dawała loading → ready i 1–2 pełne update(), pierwsze bez danych pokwitania.
   *
   * Dane innego pacjenta nie przechodzą żadną z tych dróg: zmiana pacjenta, wylogowanie,
   * `vilda:user-state-cleared` i blokada sejfu czyszczą pamięć od razu, a gettery sprawdzają
   * tożsamość i sejf przy każdym odczycie (`pamiecBiezaca`, `kontekstPacjenta`). */
  function usesVisitData() {
    var source = w.VildaPerinatalSource;
    if (typeof source?.visitPayload !== 'function') return false;
    return typeof source.usesVisitData === 'function' ? source.usesVisitData()
      : w.__VILDA_HOME_GABINET_PREVIEW__ === true && w.VildaProAccess?.hasAccess?.() !== false;
  }

  function patientHistory(record) {
    var visit = record?.snapshots?.[0]?.payload;
    var profile = w.__VILDA_HOME_GABINET_PREVIEW__ === true && record?.profile;
    if (!profile) return visit;
    var chart = w.VildaPerinatalSource?.patientCardData ? w.VildaPerinatalSource.patientCardData(record)
      : ['ready', 'legacy'].includes(profile.status) && profile.data;
    if (!chart) return null;
    // The longitudinal history and birth facts belong to the chart. Tanner
    // observations and their measurement age still belong to the saved visit.
    var sameSex = plec(chart.user?.sex) && plec(chart.user.sex) === plec(visit?.user?.sex);
    return {
      user: sameSex ? visit.user : { sex: chart.user?.sex },
      advanced: sameSex ? visit?.advanced : null,
      puberty: chart.puberty,
      perinatal: chart.perinatal
    };
  }

  function wczytaj(patientId, wTle) {
    podepnijCyklSejfu();
    var id = identyfikator(patientId);
    var generacja = ++generacjaOdczytu;
    var V = w.VildaVault;
    var odswiezenie = !!wTle && !!id && id === zapamietanyPacjent && statusOdczytu === 'ready'
      && sejfPamieci === V && sejfOdblokowany() && pasujeDoTozsamosci(id);
    if (!odswiezenie) opublikuj(null, id, id ? 'loading' : 'unavailable');
    function nadalBiezacy() {
      return generacja === generacjaOdczytu && zapamietanyPacjent === id;
    }
    function niedostepny() {
      if (nadalBiezacy()) opublikuj(null, id, 'unavailable');
    }
    try {
      if (!id || !V || typeof V.isUnlocked !== 'function' || !V.isUnlocked()
        || typeof V.getPatient !== 'function') { niedostepny(); return; }
      if (usesVisitData()) {
        // The form of a saved visit supplies its original puberty facts and
        // neonatal context. A new visit already incorporates the chart data.
        var visit = w.VildaPerinatalSource.visitPayload(id);
        if (visit) opublikuj(visit, id, 'ready');
        else niedostepny();
        return;
      }
      V.getPatient(id).then(function (rec) {
        if (!nadalBiezacy()) return;
        if (w.VildaVault !== V || !V.isUnlocked() || !pasujeDoTozsamosci(id)) { niedostepny(); return; }
        var payload = patientHistory(rec);
        if (!payload || typeof payload !== 'object') { niedostepny(); return; }
        opublikuj(payload, id, 'ready');
      }).catch(niedostepny);
    } catch (e) { niedostepny(); }
  }

  function odswiez() {
    var id = biezacaTozsamosc().id;
    if (id) wczytaj(id, true);
    else if (zapamietanyPacjent) zapomnij();
  }

  /* Samodzielny przelicznik nie musi mieć clearAllData ani komunikatu
   * user-state-cleared. Wiążemy się także z publicznym cyklem życia sejfu,
   * ładowanego czasem dopiero po otwarciu logowania. */
  function podepnijCyklSejfu() {
    var V = w.VildaVault;
    if (!V || V === podpietySejf) return;
    if (typeof V.onLock !== 'function' || typeof V.onUnlock !== 'function') return;
    podpietySejf = V;
    V.onLock(function () { if (w.VildaVault === V) zapomnij(); });
    V.onUnlock(function () {
      if (w.VildaVault !== V) return;
      zapomnij();
      odswiez();
    });
  }

  function podepnij() {
    var doc = w.document;
    if (!doc || typeof doc.addEventListener !== 'function') return;
    if (w.__vildaPubertySourceBound) return;
    w.__vildaPubertySourceBound = true;

    doc.addEventListener('vilda:patient-loaded', function (ev) {
      var id = ev && ev.detail ? ev.detail.patientId : null;
      wczytaj(id);
    });

    // Wylogowanie i kasowanie stanu leci na WINDOW, nie na document.
    if (typeof w.addEventListener === 'function') {
      w.addEventListener('vilda:user-state-cleared', zapomnij);
    }

    podepnijCyklSejfu();
    doc.addEventListener('vilda:auth-loaded', function () { podepnijCyklSejfu(); odswiez(); });
    doc.addEventListener('vilda:auth-hidden', odswiez);
    doc.addEventListener('vilda:sync-status-changed', odswiez);
    doc.addEventListener('vilda:session-changed', odswiez);
    if (w.__VILDA_HOME_GABINET_PREVIEW__ === true) {
      var scoped = usesVisitData();
      function planChanged() {
        var next = usesVisitData();
        if (next === scoped) return;
        scoped = next;
        zapomnij();
        odswiez();
      }
      function visitChanged() { if (usesVisitData()) odswiez(); }
      doc.addEventListener('vildaProAccessChanged', planChanged);
      w.addEventListener?.('vildaProAccessChanged', planChanged);
      doc.addEventListener('vilda:patient-profile-changed', function () { if (!usesVisitData()) odswiez(); });
      doc.addEventListener('vilda:data-applied', visitChanged);
      doc.addEventListener('vilda:main-session-restored', visitChanged);
    }
    if (typeof w.addEventListener === 'function') {
      w.addEventListener('storage', function (ev) {
        if (!ev || ev.key == null || ev.key === 'vildaCurrentPatientId') odswiez();
      });
    }
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', function () { setTimeout(odswiez, 0); }, { once: true });
    } else {
      setTimeout(odswiez, 0);
    }
  }

  podepnij();

  w.VildaPubertySource = {
    VERSION: VERSION,
    POLA: POLA,
    naWejscie: naWejscie,
    niesieDane: niesieDane,
    zapamietaj: zapamietaj,
    zapomnij: zapomnij,
    kontekstPacjenta: kontekstPacjenta,
    aktywnaOcena: aktywnaOcena,
    zKartyPacjenta: zKartyPacjenta,
    biezace: biezace,
    ocenStart: ocenStart,
    POLA_STANU: POLA_STANU,
    stanZPayloadu: stanZPayloadu,
    stanBiezacy: stanBiezacy,
    zPolaLubRekordu: zPolaLubRekordu,
    wiekStanuMies: wiekStanuMies
  };
}(typeof window !== 'undefined' ? window : this));
