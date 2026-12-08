/* vilda_perinatal_source.js — sekcja „Dane okołoporodowe" z Karty Pacjenta jako trzecie
 * źródło danych urodzeniowych.
 *
 * PO CO TO JEST: te same liczby żyją w aplikacji w trzech miejscach i do 1.0.863 tylko
 * dwa z nich były czytane przy liczeniu SGA:
 *
 *   1. karta SGA (docpro.html) — `window.vildaSgaBirthPersistApi.captureState()`;
 *   2. sekcja `birth` rekordu pacjenta — `window.vildaBirthData` (GROWTH-BIRTH-REC);
 *   3. sekcja `perinatal` rekordu, wypełniana w Karcie Pacjenta pod nagłówkiem
 *      „Dane okołoporodowe" („opcjonalne · SGA / epikryza").
 *
 * Trzeciego nie czytał ani opis pacjenta, ani ściąga B.64. Skutek: pacjent, który ma
 * komplet danych wpisany wyłącznie w Karcie Pacjenta i nie otwierał karty SGA, nie
 * dostawał ani zdania o braku catch-upu, ani zestawienia kryteriów B.64 — a na
 * index.html karty SGA w ogóle nie ma, więc nie miał ich nigdy. Zgłoszone przez
 * właściciela 2026-09-08.
 *
 * ZASADA: ten moduł niczego nie liczy i niczego nie zapisuje. Podaje dane w kształcie
 * stanu karty SGA, żeby oba konsumujące moduły (`vilda_patient_narrative_ui.js`,
 * `vilda_b64_checklist_ui.js`) miały JEDNO miejsce, w którym rozstrzyga się pierwszeństwo
 * źródeł — zamiast dwóch kopii tej samej reguły.
 *
 * CZEGO TU NIE MA: pola `sourceKeys`. Karta Pacjenta nie pyta o normy urodzeniowe, więc
 * rekord ich nie niesie; konsumenci mają własną wartość domyślną (Niklasson) i to ona
 * zostaje. Nie zgadujemy za lekarza, których norm użył.
 */
(function (w) {
  'use strict';

  var VERSION = '3';

  function tekst(x) {
    return x == null ? '' : String(x).trim();
  }

  // Płeć w rekordzie bywa zapisana jako K/F/female albo M/male — karta SGA rozumie
  // wyłącznie 'male' i 'female'. Ta sama zamiana, którą robi prefill karty.
  function plec(x) {
    var t = tekst(x).toUpperCase();
    if (t === 'K' || t === 'F' || t === 'FEMALE') return 'female';
    if (t === 'M' || t === 'MALE') return 'male';
    return '';
  }

  // Czy zestaw pól niesie cokolwiek, z czego da się policzyć SDS urodzeniowy. Reguła
  // taka sama jak w kolektorze rekordu: sam wiek ciążowy w dniach albo sama płeć to
  // jeszcze nie są dane urodzeniowe.
  function niesieDane(s) {
    if (!s || typeof s !== 'object') return false;
    return !!(tekst(s.weeks) || tekst(s.weight) || tekst(s.length) || tekst(s.head));
  }

  /* Czysta zamiana sekcji `perinatal` na kształt stanu karty SGA. Zwraca null, gdy
   * sekcja jest pusta albo niesie same pola pomocnicze (ciąża, poród) — wtedy nie ma
   * czego liczyć i lepiej, żeby konsument o tym wiedział, niż dostał pusty obiekt.
   */
  function naKarte(perinatal, plecRekordu) {
    if (!perinatal || typeof perinatal !== 'object') return null;
    var s = {
      sex: plec(plecRekordu),
      weeks: tekst(perinatal.gestationalWeeks),
      days: tekst(perinatal.gestationalDays),
      weight: tekst(perinatal.birthWeightG),
      length: tekst(perinatal.birthLengthCm),
      head: tekst(perinatal.birthHeadCircCm),
      zKartyPacjenta: true
    };
    return niesieDane(s) ? s : null;
  }

  /* Pierwszeństwo źródeł — czysta funkcja, żeby dało się je zmierzyć bez przeglądarki.
   *
   *   karta        — stan karty SGA (to, co lekarz widzi i ostatnio poprawił);
   *   rekord       — sekcja `birth` przeniesiona z rekordu (window.vildaBirthData);
   *   kartaPacjenta— sekcja „Dane okołoporodowe" sprowadzona do kształtu karty.
   *
   * Karta wygrywa, bo jest najświeższa i jako jedyna niesie wybór norm. Sekcja `birth`
   * przed „Danymi okołoporodowymi", bo powstaje z karty — jest jej odbiciem, a nie
   * niezależnym wpisem. Źródło bez danych jest pomijane, nie przesłania kolejnych.
   */
  function wybierz(z) {
    var s = z && typeof z === 'object' ? z : {};
    if (niesieDane(s.karta)) return s.karta;
    if (niesieDane(s.rekord)) return s.rekord;
    if (niesieDane(s.kartaPacjenta)) return s.kartaPacjenta;
    return null;
  }

  // ── Pamięć sekcji „Dane okołoporodowe" ───────────────────────────────────────
  //
  // Konsumenci czytają synchronicznie (klik w przycisk), a rekord z vaulta przychodzi
  // obietnicą — więc sekcja jest zapamiętywana przy wczytaniu pacjenta. Ten sam wzorzec,
  // co w vilda_epicrisis_ui.js i w prefillu karty SGA.

  var zapamietane = null, readingPatientId = null;

  /* Wspólny sygnał zmiany źródeł pacjenta (vilda_zrodla_pacjenta.js) — patrz opis w tamtym
   * pliku. Odczyt rekordu z sejfu jest asynchroniczny; bez ogłoszenia strona liczy dalej na
   * danych sprzed odczytu. Moduł nadal niczego nie liczy. */
  function oglos() {
    try {
      var Z = w.VildaZrodlaPacjenta;
      if (Z && typeof Z.ogloszJesliInne === 'function') Z.ogloszJesliInne('perinatal', zapamietane);
    } catch (e) { /* brak wspolnego sygnalu — modul dziala jak dotad */ }
  }

  function zapamietaj(payload) {
    var p = payload && typeof payload === 'object' && payload.perinatal
      && typeof payload.perinatal === 'object' ? payload.perinatal : null;
    zapamietane = p
      ? { perinatal: p, plec: plec(payload.user ? payload.user.sex : null) }
      : null;
    oglos();
    return zapamietane;
  }

  function zapomnij() {
    generacjaOdczytu++; readingPatientId = null;
    zapamietane = null;
    oglos();
  }

  // The active panel vouches for a legacy payload without an explicit visit owner.
  function visitPayload(patientId) {
    if (!patientId) return null;
    try {
      var panel = w.VildaPanelPacjent, loaded = w.lastLoadedData;
      if (!w.VildaVault?.isUnlocked?.() || w.sessionStorage.getItem('vildaCurrentPatientId') !== patientId ||
          !panel || panel.nieaktualny() || panel.wlasciciel() !== patientId) return null;
      var restored = w.VildaDataImportExport?.getRestoredVisitReference?.(patientId);
      if (restored) return restored;
      if (!loaded || loaded.visit?.patientId && loaded.visit.patientId !== patientId) return null;
      return loaded;
    } catch (_) { return null; }
  }

  function usesVisitData() {
    return w.__VILDA_HOME_GABINET_PREVIEW__ === true && w.VildaProAccess?.hasAccess?.() !== false;
  }

  function patientCardData(record) {
    var profile = w.__VILDA_HOME_GABINET_PREVIEW__ === true && record?.profile;
    if (profile) return ['ready', 'legacy'].includes(profile.status) ? profile.data : null;
    return record?.snapshots?.[0]?.payload || null;
  }

  function zKartyPacjenta() {
    if (usesVisitData()) {
      var id;
      try { id = w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (_) { return null; }
      var visit = visitPayload(id);
      return visit ? naKarte(visit.perinatal, visit.user && visit.user.sex) : null;
    }
    return zapamietane ? naKarte(zapamietane.perinatal, zapamietane.plec) : null;
  }

  // Dane urodzeniowe, których w tej chwili ma używać reszta aplikacji.
  function biezace() {
    var scoped = usesVisitData(), loaded = null;
    if (scoped) {
      var id;
      try { id = w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (_) { return null; }
      if (id && !(loaded = visitPayload(id))) return null;
    }
    var karta = null;
    try {
      var api = w.vildaSgaBirthPersistApi;
      if (scoped && api && typeof api.captureStateReadOnly === 'function') karta = api.captureStateReadOnly();
      else if (api && typeof api.captureState === 'function') karta = api.captureState();
    } catch (e) {
      karta = null;
    }
    // Native Reset publishes null. Only an uninitialized carry can use the
    // archived birth. A recorded reset also takes precedence over prefilling.
    var birth = typeof w.vildaBirthData === 'undefined' ? loaded && loaded.birth : w.vildaBirthData;
    var reset = scoped && (w.vildaBirthData === null && loaded?.birth || api?.captureUiState?.()?.prefillCleared);
    return wybierz({
      karta: karta,
      rekord: birth,
      kartaPacjenta: scoped && (birth || reset) ? null : zKartyPacjenta()
    });
  }

  // ── Wczytanie z vaulta ───────────────────────────────────────────────────────

  /* P-ZRODLA-PRZEJECIE (2026-10-06): odczyty z sejfu bywają w locie dwa naraz — poprzedni pacjent
   * i ten, którego panel właśnie przejął z sesji karty. Wynik starszego odczytu nie nadpisuje
   * nowszego (ta sama zasada co w vilda_puberty_source.js). */
  var generacjaOdczytu = 0;

  function wczytaj(patientId) {
    var V = w.VildaVault;
    if (!patientId || !V || typeof V.isUnlocked !== 'function' || !V.isUnlocked()
      || typeof V.getPatient !== 'function') return;
    if (readingPatientId !== patientId) { zapomnij(); readingPatientId = patientId; }
    var generacja = ++generacjaOdczytu;
    if (usesVisitData()) {
      zapamietaj(visitPayload(patientId));
      return;
    }
    try {
      V.getPatient(patientId).then(function (rec) {
        if (generacja !== generacjaOdczytu) return;
        zapamietaj(patientCardData(rec));
      }).catch(function () { /* rekord nieczytelny — zostaje to, co bylo */ });
    } catch (e) { /* vault odmowil — jak wyzej */ }
  }

  function podepnij() {
    var doc = w.document;
    if (!doc || typeof doc.addEventListener !== 'function') return;
    if (w.__vildaPerinatalSourceBound) return;
    w.__vildaPerinatalSourceBound = true;

    doc.addEventListener('vilda:patient-loaded', function (ev) {
      var id = ev && ev.detail ? ev.detail.patientId : null;
      if (id) wczytaj(id);
    });

    // Wylogowanie i kasowanie stanu leci na WINDOW (userData.js, vilda_persist_runtime.js),
    // nie na document — listener na dokumencie nigdy by się nie odezwał.
    if (typeof w.addEventListener === 'function') {
      w.addEventListener('vilda:user-state-cleared', zapomnij);
    }

    // Domknięcie logowania i powrót synchronizacji: pacjent bywa już wczytany, zanim ten
    // moduł zdąży się podpiąć. Wzorzec przepisany z prefillu karty SGA.
    /* P-ZRODLA-PRZEJECIE (2026-10-06, uwaga Codex P1 do #491): bieżący pacjent to pacjent sesji
     * karty. Ramki powłoki app.html dzielą sessionStorage, a własna zmienna ramki potrafi jeszcze
     * wskazywać poprzedniego pacjenta (P-POWLOKA-ID); zmienna ramki zostaje, gdy sesja go nie zna. */
    var odswiez = function () {
      var id = null;
      try {
        if (w.sessionStorage) id = w.sessionStorage.getItem('vildaCurrentPatientId');
      } catch (e) { /* brak dostepu do sessionStorage */ }
      if (!id) id = w._vildaCurrentPatientId || null;
      if (id) wczytaj(id);
    };
    doc.addEventListener('vilda:auth-hidden', odswiez);
    doc.addEventListener('vilda:sync-status-changed', odswiez);
    /* P-ZRODLA-PRZEJECIE: panel powłoki przejmuje pacjenta wczytanego w innej ramce w
     * vildaPersistRestoreAll (vilda_persist_runtime.js) — bez vilda:patient-loaded, które dostaje
     * tylko ramka wczytująca. Odtworzenie kończy się vilda:persist-restored, a zmiana pacjenta
     * sesji karty w innej ramce przychodzi tu jako zdarzenie storage. Bez tego panel po powrocie
     * przyciskiem „Wstecz” liczył dla nowego pacjenta z rekordu poprzedniego. */
    doc.addEventListener('vilda:persist-restored', odswiez);
    /* #1217: pełna nawigacja zaczyna dokument zablokowany i bez pacjenta (persist-restored
     * i auth-hidden przychodzą przed nim). Po zalogowaniu pacjenta karty odtwarza dopiero
     * vilda_przerwana_praca.js i ogłasza to tym zdarzeniem, bez vilda:patient-loaded. */
    doc.addEventListener('vilda:tab-work-restored', odswiez);
    if (w.__VILDA_HOME_GABINET_PREVIEW__ === true) {
      doc.addEventListener('vildaProAccessChanged', odswiez);
      doc.addEventListener('vilda:patient-profile-changed', odswiez);
      doc.addEventListener('vilda:data-applied', odswiez);
      doc.addEventListener('vilda:main-session-restored', odswiez);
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

  w.VildaPerinatalSource = {
    VERSION: VERSION,
    naKarte: naKarte,
    visitPayload: visitPayload,
    usesVisitData: usesVisitData,
    patientCardData: patientCardData,
    wybierz: wybierz,
    niesieDane: niesieDane,
    zapamietaj: zapamietaj,
    zapomnij: zapomnij,
    zKartyPacjenta: zKartyPacjenta,
    biezace: biezace
  };
}(typeof window !== 'undefined' ? window : this));
