/* vilda_baseline_pacjenta.js — linia bazowa wczytanego pacjenta podąża za rekordem.
 *
 * PO CO TO JEST (zgłoszenie właściciela 2026-09-15, P-ODSWIEZENIE, część 4). Formularz
 * główny trzyma `window.lastLoadedData` — kopię rekordu Z CHWILI WCZYTANIA. Sejf porównuje
 * ją z głową rekordu przy każdym „Zapisz" (P14) i pyta „Ktoś inny zmienił ten rekord", gdy w
 * głowie jest pomiar, którego nie ma ani w tej kopii, ani w formularzu. Kolektor czyta z niej
 * też datę urodzenia i części nazwiska, gdy strona nie ma odpowiednich pól.
 *
 * Kopia nie była odświeżana, gdy ten sam lekarz zmieniał rekord GDZIE INDZIEJ W TEJ SAMEJ
 * KARCIE: w ekranie „Edytuj" Karty Pacjenta (np. dopisując tam datę urodzenia), w oknie
 * szybkiego pomiaru, przy przywróceniu wersji czy przy korekcie imienia i nazwiska. Skutki:
 *   • data dopisana w Karcie Pacjenta nie pojawiała się w wczytanym formularzu, a następny
 *     zapis z formularza szedł BEZ niej — główka rekordu traciła datę, którą lekarz właśnie
 *     wpisał;
 *   • po korekcie nazwiska (vilda_name_fix.js) pole `#name` miało już nową postać, a kopia
 *     starą — bramka tożsamości `BdupId()` nie przekazywała id i sejf zakładał NOWEGO pacjenta.
 *
 * CO ROBI TEN MODUŁ. Nasłuchuje `VildaVault.onPatientSaved` — powiadomienia, które sejf
 * wysyła po KAŻDEJ lokalnej zmianie rekordu (savePatient, updateSnapshotPayload, usunięcie
 * wersji). Gdy dotyczy pacjenta wczytanego w formularzu, a nie jest echem własnego „Zapisz"
 * z tego formularza (ten odświeża bazę sam, mając payload pod ręką), moduł czyta głowę
 * rekordu z sejfu i:
 *   1. podmienia `window.lastLoadedData` na aktualną głowę i utrwala ją w persistence,
 *      żeby odświeżenie strony nie wróciło do starej kopii;
 *   2. uzupełnia w formularzu POLA TOŻSAMOŚCI (data urodzenia, nazwisko i imię, płeć) —
 *      ale tylko wtedy, gdy formularz nadal opisuje tego pacjenta (nazwa w polu równa nazwie
 *      starej bazy). Pól wizyty (masa, wzrost, wiek) co do zasady nie rusza;
 *   3. P-ODTWORZ-WIEK-2 (G3/G6): wyjątek — formularz pokazuje ZAPISANĄ wizytę bez zmian
 *      (wybór „Odtwórz" albo wizyta zapisana w tej karcie; masa i wzrost jak w starej bazie),
 *      a Karta Pacjenta poprawiła W MIEJSCU właśnie ten pomiar („Historia → Edytuj", usunięcie
 *      bieżącego pomiaru). Wtedy masa, wzrost i wiek wizyty (z tygodniami) idą za poprawką.
 *      Dotąd formularz zostawał przy starych wartościach, moduł daty urodzenia przestawał
 *      uznawać je za zapisany pomiar i liczył je w wieku na dziś, a następny zapis
 *      z formularza cofał poprawkę z Karty, stemplując starym pomiarom dzisiejszą datę.
 *      Po usunięciu bieżącego pomiaru formularz przechodzi na awansowaną, starszą wizytę.
 *      P-ODTWORZ-WIEK-3: wpis pole po polu (pola, które lekarz zmienił w formularzu, zostają)
 *      i bez wstrzymywania lustra formularza — poprawka dociera też do paneli powłoki.
 *      P-ODTWORZ-WIEK-4: wiek (lata, miesiące, tygodnie) jako jedna wielkość, inna wizyta
 *      (awans po usunięciu) w całości, a po zmianie w miejscu bazę odświeżają też panele-
 *      rodzeństwo w powłoce (`refreshFromSibling`).
 *
 * CZEGO NIE ROBI. Nie reaguje na zmiany przychodzące z synchronizacji ani z innego urządzenia —
 * te ścieżki sejfu nie wołają `onPatientSaved`, więc pytanie o obcą zmianę zostaje dokładnie
 * tam, gdzie było. Nie zmienia żadnego wzoru, progu ani zapisu.
 */
(function (w) {
  'use strict';

  var VERSION = '4';

  /* Echo własnego zapisu z formularza: `saveUserData` zapisuje id i snapshotId, które właśnie
     wysłał, i sam odświeża bazę — tu nie ma czego robić. Rozstrzyga ZGODNOŚĆ WERSJI; okno
     czasowe jest tylko dla powiadomień bez snapshotId (usunięcie wersji), bo inaczej edycja
     w Karcie Pacjenta zaraz po własnym zapisie uchodziłaby za jego echo i przepadała. */
  var ECHO_MS = 1500;

  function dok() {
    return w && w.document ? w.document : null;
  }

  function pole(id) {
    var d = dok();
    return d ? d.getElementById(id) : null;
  }

  function zgloc(krok, blad) {
    try {
      if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
        globalThis.vildaLogSwallowedCatch('vilda_baseline_pacjenta.js', blad, { step: krok });
      }
    } catch (e) {
      /* logowanie nie może wywrócić formularza */
    }
  }

  function biezacyPacjent() {
    try {
      if (typeof w._vildaCurrentPatientId === 'string' && w._vildaCurrentPatientId) return w._vildaCurrentPatientId;
    } catch (e) {
      zgloc('pid-window', e);
    }
    try {
      return (w.sessionStorage && w.sessionStorage.getItem('vildaCurrentPatientId')) || null;
    } catch (e) {
      return null;
    }
  }

  function normalizuj(nazwa) {
    try {
      var v = w.VildaVault;
      if (v && typeof v.normalizePatientName === 'function') return v.normalizePatientName(nazwa) || '';
    } catch (e) {
      zgloc('normalizuj', e);
    }
    return String(nazwa == null ? '' : nazwa).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function klon(o) {
    try {
      return JSON.parse(JSON.stringify(o));
    } catch (e) {
      return o;
    }
  }

  function toEchoWlasnegoZapisu(info) {
    try {
      var z = w.__vildaOstatniWlasnyZapis;
      if (!z || z.patientId !== info.patientId) return false;
      /* Ekran „Edytuj" i korekta nazwiska aktualizują W MIEJSCU tę samą wersję, którą przed
         chwilą zapisał formularz — snapshotId jest wtedy równy, ale to nie jest echo. Sejf
         oznacza takie powiadomienia `isUpdate`; własny „Zapisz" idzie przez savePatient i
         tej flagi nie ma. */
      if (info.isUpdate) return false;
      if (info.snapshotId) return !!z.snapshotId && z.snapshotId === info.snapshotId;
      return typeof z.kiedy === 'number' && Date.now() - z.kiedy < ECHO_MS;
    } catch (e) {
      return false;
    }
  }

  /* Pola tożsamości. Nazwisko i imię: jawne części rekordu mają pierwszeństwo, tak jak w
     vilda_name_fix.js; bez nich zostaje kanon w `#name`. Ustawiamy wprost, bez zdarzeń `input`
     na `#name` — P-SPLIT dzieli kanon przy zapisie do `.value`, więc nadpisujemy widoczne
     pola PO nim, dokładnie tak jak robi to korekta nazwiska. */
  function ustawNazwe(payload) {
    var nazwa = String(payload && payload.name ? payload.name : '').trim();
    if (!nazwa) return;
    var nameEl = pole('name');
    var lnEl = pole('lastName');
    var fnEl = pole('firstName');
    var u = payload.user && typeof payload.user === 'object' ? payload.user : {};
    var ln = typeof u.lastName === 'string' ? u.lastName.trim() : '';
    var fn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
    try {
      if (nameEl) nameEl.value = nazwa;
      if (lnEl && fnEl && (ln || fn)) {
        lnEl.value = ln;
        fnEl.value = fn;
      }
    } catch (e) {
      zgloc('nazwa', e);
    }
  }

  function ustawPlec(payload) {
    var u = payload && payload.user;
    var el = pole('sex');
    if (!el || !u || !u.sex) return;
    var plec = String(u.sex).trim();
    var opcje = el.options ? Array.prototype.slice.call(el.options).map(function (o) { return o.value; }) : [];
    if (opcje.length && opcje.indexOf(plec) < 0) return;
    if (el.value !== plec) {
      el.value = plec;
      try {
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (e) {
        zgloc('plec', e);
      }
    }
  }

  function ustawDate(payload) {
    var u = payload && payload.user;
    var m = w.VildaDobAge;
    if (!m) return;
    var iso = u && typeof u.dobISO === 'string' ? u.dobISO : null;
    if (iso && typeof m.setFromRecord === 'function') {
      m.setFromRecord(iso);
      return;
    }
    /* Rekord stracił datę (skasowana w Karcie Pacjenta): pole z kartoteki zdejmuje blokadę,
       ale wyliczony wiek zostaje — lekarz ma czym pracować. */
    if (!iso && typeof m.clearAll !== 'function') return;
    var wejscie = pole('dobInput');
    if (!iso && wejscie && wejscie.dataset && wejscie.dataset.dobSource === 'record') {
      try {
        wejscie.readOnly = false;
        delete wejscie.dataset.dobSource;
        wejscie.value = '';
        if (typeof m.refresh === 'function') m.refresh();
      } catch (e) {
        zgloc('data-zdjecie', e);
      }
    }
  }

  function utrwal() {
    try {
      if (typeof w.vildaPersistFlushNow === 'function') w.vildaPersistFlushNow({ force: true });
    } catch (e) {
      zgloc('flush', e);
    }
  }

  /* Formularz opisuje nadal tego pacjenta, gdy nazwa w polu równa się nazwie STAREJ bazy.
     Gdy lekarz zdążył wpisać inne dziecko, nie wolno mu podmienić tożsamości pod rękami. */
  function formularzOpisujeTegoPacjenta(staraBaza) {
    var nameEl = pole('name');
    if (!nameEl) return true;
    var wPolu = normalizuj(nameEl.value);
    if (!wPolu) return true;
    var wBazie = normalizuj(staraBaza && staraBaza.name);
    return !wBazie || wPolu === wBazie;
  }

  /* ---------------------------------------- wizyta poprawiona w Karcie (G3/G6) */

  /* Tygodnie razem z wiekiem: sejf usuwa je przy korekcie wieku (Bzw_tygodnieKorekty), więc
     stare `#ageWeeks` w formularzu wróciłoby z następnym zapisem (uwaga Codex w #592). */
  var POLA_WIZYTY = ['weight', 'height', 'age', 'ageMonths', 'ageWeeks'];

  function liczba(v) {
    var t = String(v == null ? '' : v).trim().replace(',', '.');
    if (t === '') return null;
    var n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  function rowne(a, b) {
    var x = liczba(a);
    var y = liczba(b);
    if (x === null || y === null) return x === y;
    return Math.abs(x - y) < 1e-6;
  }

  function uzytkownik(rekord) {
    return rekord && rekord.user && typeof rekord.user === 'object' ? rekord.user : null;
  }

  /* Wybór „Odtwórz" albo znacznik wizyty zapisanej w tej karcie — te same klucze sesji, które
     czyta vilda_dob_age.js (moduł bazy działa też na stronie klirensu). */
  function trybZapisanejWizyty() {
    try {
      var s = w.sessionStorage;
      if (!s || typeof s.getItem !== 'function') return false;
      return s.getItem('vildaLoadChoiceV1') === 'restore' || s.getItem('vildaDobAgeZapisV1') === '1';
    } catch (e) {
      zgloc('tryb-wizyty', e);
      return false;
    }
  }

  /* Formularz pokazuje wizytę STAREJ bazy bez zmian: masa i wzrost równe (pole nieobecne na
     stronie nie przesądza; co najmniej jedno musi być). */
  function pokazujeWizyteBazy(stara) {
    var u = uzytkownik(stara);
    if (!u || !trybZapisanejWizyty()) return false;
    var jest = false;
    var zgodne = ['weight', 'height'].every(function (k) {
      var el = pole(k);
      if (!el) return true;
      jest = true;
      return rowne(el.value, u[k]);
    });
    return jest && zgodne;
  }

  function wizytaZmieniona(stara, nowa) {
    var a = uzytkownik(stara);
    var b = uzytkownik(nowa);
    if (!a || !b) return false;
    return POLA_WIZYTY.some(function (k) { return !rowne(a[k], b[k]); });
  }

  /* Programowy wpis nie jest edycją lekarza (wzorzec bezZnaczaniaEdycji z vilda_dob_age.js):
     flaga edycji i przycisk „Odtwórz zapisany stan" wracają do stanu sprzed wpisu. Na czas
     zdarzeń wstrzymujemy tylko zerowanie karty spożycia (__vildaSuspendIntakeUserReset).
     P-ODTWORZ-WIEK-3: lustra formularza NIE wstrzymujemy (dotąd __vildaPersistRestoring) —
     zdarzenia mają dojść do `sharedUserData` i sesji formularza, tak jak wpis wieku z modułu
     daty urodzenia. Inaczej w powłoce app.html panel DocPro dostawał stare wartości wizyty
     (wiek na dziś), a zapis z niego cofał poprawkę z Karty, stemplując dzisiejszą datę. */
  function bezZnaczaniaEdycji(robota) {
    var flaga = w.hasUserModifiedAfterLoad;
    var spozycie = w.__vildaSuspendIntakeUserReset;
    var przycisk = pole('restoreStateBtn');
    var widocznosc = przycisk && przycisk.style ? przycisk.style.display : null;
    try {
      w.__vildaSuspendIntakeUserReset = true;
      robota();
    } finally {
      w.__vildaSuspendIntakeUserReset = spozycie;
      w.hasUserModifiedAfterLoad = flaga;
      /* Przycisk był widoczny, a wpis go schował — przywraca go kolektor (razem z nasłuchem). */
      if (przycisk && przycisk.style && widocznosc !== null && widocznosc !== 'none' && przycisk.style.display === 'none'
        && typeof w.showRestoreButton === 'function') {
        try {
          w.showRestoreButton();
        } catch (e) {
          zgloc('przycisk', e);
        }
      }
    }
  }

  /* Pola jednej wielkości: wiek pomiaru (lata, miesiące, tygodnie). */
  var POLA_WIEKU = ['age', 'ageMonths', 'ageWeeks'];

  /* P-ODTWORZ-WIEK-4: nowa głowa to INNA wizyta — usunięcie bieżącego pomiaru awansuje starszą,
     a sejf ustawia wtedy jej znacznik czasu (Bzw_dataAwansu albo usuwa go). Poprawka w miejscu
     („Historia → Edytuj") znacznika czasu nie rusza. */
  function innaWizyta(stara, nowa) {
    var a = stara && typeof stara.timestampISO === 'string' ? stara.timestampISO : '';
    var b = nowa && typeof nowa.timestampISO === 'string' ? nowa.timestampISO : '';
    return a !== b;
  }

  /* Najpierw wszystkie wartości, potem zdarzenia — przeliczenia i moduł daty urodzenia nie
     widzą stanu pośredniego (nowa masa przy starym wzroście).
     P-ODTWORZ-WIEK-3: pole po polu. Wpisujemy tylko pole, które Karta zmieniła (stara baza
     ≠ nowa głowa) i którego lekarz nie zmienił w formularzu (pole = stara baza). Dotąd
     korekta samej masy w Karcie nadpisywała niezapisaną poprawkę wieku wpisaną w formularzu.
     P-ODTWORZ-WIEK-4: (a) wiek to JEDNA wielkość — lata, miesiące i tygodnie idą razem: gdy
     lekarz zmienił w formularzu którekolwiek z nich, zostaje cały jego wiek; inaczej poprawka
     wieku z Karty wchodzi w całości. Pola tylko do odczytu (wiek z daty urodzenia) nie są
     edycją lekarza. Dotąd zmiana lat w Karcie i miesięcy w formularzu składała się w wiek,
     którego nikt nie wpisał. (b) Inna wizyta (awans po usunięciu) wchodzi w całości — dotąd
     niezapisana ręczna zmiana wieku usuniętej wizyty zostawała przy starszej. */
  /* Decyzja, które pola wizyty idą za poprawką z Karty (reguły P-ODTWORZ-WIEK-3/-4 wyżej).
     Liczona tylko w ramce, która dostała powiadomienie sejfu — tam lekarz pracuje i tam jest
     pełny formularz. Pole nieobecne na stronie nie jest „zmienione przez lekarza". */
  function polaDoWpisu(payload, stara, info) {
    var u = uzytkownik(payload);
    var s = uzytkownik(stara);
    if (s && (innaWizyta(stara, payload) || !!(info && info.promoted))) s = null;
    var lekarzWiek = !!s && POLA_WIEKU.some(function (k) {
      var el = pole(k);
      return !!el && !el.readOnly && !rowne(el.value, s[k]);
    });
    var kartaWiek = !s || POLA_WIEKU.some(function (k) { return !rowne(s[k], u[k]); });
    return POLA_WIZYTY.filter(function (k) {
      if (POLA_WIEKU.indexOf(k) >= 0) return !lekarzWiek && kartaWiek;
      if (!s) return true;
      if (rowne(s[k], u[k])) return false;
      var el = pole(k);
      return !el || rowne(el.value, s[k]);
    });
  }

  /* Zwraca listę pól, które poszły za poprawką — ramki-rodzeństwo wpisują dokładnie ją.
     P-ODTWORZ-WIEK-4 (przegląd): odbiorca NIE liczy decyzji ze swojej, bywa że nieaktualnej
     bazy i formularza (tygodnie nie idą lustrem, baza ukrytego panelu bywa o wizytę starsza) —
     dotąd potrafił nadpisać niezapisany wiek lekarza wiekiem z Karty albo całą wizytą. */
  function ustawWizyte(payload, stara, info) {
    var u = uzytkownik(payload);
    if (!u) return [];
    var pola = info && info.relay && Array.isArray(info.pola) ? info.pola : polaDoWpisu(payload, stara, info);
    var zmienione = [];
    pola.forEach(function (k) {
      var el = pole(k);
      if (!el) return;
      var nowa = u[k] == null ? '' : String(u[k]);
      if (rowne(el.value, nowa) && (el.value === '') === (nowa === '')) return;
      el.value = nowa;
      zmienione.push(el);
    });
    zmienione.forEach(function (el) {
      try {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (e) {
        zgloc('wizyta-zdarzenie', e);
      }
    });
    return pola.slice();
  }

  function trwaObslugaWizyty(patientId, snapshotId) {
    if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return false;
    var encounter = w.VildaHomeEncounter;
    if (!encounter && w.frameElement?.title === 'DocPro') encounter = w.parent?.VildaShell?.captureHomeVisitWriter?.(w)?.encounter;
    var wizyta = encounter?.state(patientId);
    // Start i DocPro zapisują konkretną wizytę. Najnowsza w kartotece może
    // pochodzić z innego dnia lub z innej konsultacji tego samego dnia.
    return !!(wizyta && (wizyta.busy || wizyta.mode === 'edit' || wizyta.mode === 'new' ||
      snapshotId && wizyta.snapshotId && wizyta.snapshotId !== snapshotId));
  }

  // The pane can still hold the original read-only restoration after a later
  // correction from the card. Only the exact refreshed object and its session
  // can supply the corrected measurement. Do not replace the visit reference.
  const correctedMeasurements = new WeakMap();
  function measurementKey(record) {
    const visit = record?.visit, user = record?.user;
    return visit?.visitId && visit.patientId && user ? JSON.stringify([
      visit.patientId, visit.visitId, user.height, user.weight, user.measuredAtISO
    ]) : null;
  }
  function rememberMeasurement(record, patientId, session) {
    if (!session || !record?.visit?.visitId || record.visit.patientId !== patientId || !record.user) return;
    try {
      const restored = w.VildaDataImportExport?.getRestoredVisitReference?.(patientId);
      if (restored?.visit?.patientId !== patientId || restored.visit.visitId !== record.visit.visitId || !restored.user) return;
      w.VildaVault.assertSyncOperationSession(session);
      correctedMeasurements.set(record, { session, original:measurementKey(restored), corrected:measurementKey(record) });
    } catch (e) { zgloc('measurement-reference', e); }
  }
  function measurementAfterRestore(record, restored) {
    const proof = correctedMeasurements.get(record);
    if (!proof || record !== w.lastLoadedData || proof.original !== measurementKey(restored)
        || proof.corrected !== measurementKey(record)) return null;
    try { w.VildaVault.assertSyncOperationSession(proof.session); } catch { return null; }
    const { height, weight, measuredAtISO } = record.user;
    return { height, weight, measuredAtISO };
  }

  function odswiezZGlowy(patientId, info) {
    var v = w.VildaVault;
    // Sejf potwierdził zapis konkretnej rewizji. Jego producent publikuje
    // utrwaloną treść tej wizyty także wtedy, gdy to starszy zapis kartoteki.
    if (info?.isUpdate && Number.isInteger(info.visitRevision)) return Promise.resolve(false);
    if (!v || typeof v.getPatient !== 'function' || !patientId || trwaObslugaWizyty(patientId)) return Promise.resolve(false);
    const correctionSession = info?.isUpdate && info.snapshotId && v.captureSyncOperationSession?.();
    return Promise.resolve(v.getPatient(patientId)).then(function (rec) {
      var snap = rec && Array.isArray(rec.snapshots) && rec.snapshots.length ? rec.snapshots[0] : null;
      var payload = snap && snap.payload;
      if (!payload || typeof payload !== 'object') return false;
      if (correctionSession) v.assertSyncOperationSession(correctionSession);
      if (biezacyPacjent() !== patientId || trwaObslugaWizyty(patientId, snap.snapshotId)) return false;

      var stara = w.lastLoadedData;
      var tenSam = formularzOpisujeTegoPacjenta(stara);
      var zRodzenstwa = !!(info && info.relay);
      /* Bramka liczona na STAREJ bazie — po podmianie formularz już się z nią nie zgadza.
         Ramka-rodzeństwo nie liczy bramki u siebie: wpisuje dokładnie pola, które wpisała
         ramka z powiadomieniem sejfu (P-ODTWORZ-WIEK-4). */
      var wizyta = zRodzenstwa
        ? tenSam && Array.isArray(info.pola) && info.pola.length > 0
        : tenSam && !!(info && info.isUpdate) && pokazujeWizyteBazy(stara) && wizytaZmieniona(stara, payload);
      var wpisane = [];
      w.lastLoadedData = klon(payload);
      w.VildaDataImportExport?.refreshVisitGrowth?.(w.lastLoadedData);
      if (tenSam) {
        if (correctionSession && info.snapshotId === snap.snapshotId) {
          w.VildaDataImportExport?.rememberCorrectedHistoryDates?.(stara, w.lastLoadedData);
          if (wizyta || stara?.user?.measuredAtISO !== payload.user?.measuredAtISO) {
            rememberMeasurement(w.lastLoadedData, patientId, correctionSession);
          }
        }
        ustawNazwe(payload);
        ustawPlec(payload);
        if (wizyta) {
          bezZnaczaniaEdycji(function () {
            wpisane = ustawWizyte(payload, stara, info);
            ustawDate(payload);
          });
        } else {
          ustawDate(payload);
        }
      }
      /* Ukryty panel nie wymusza zapisu sesji — wspólną sesję zapisała ramka z powiadomieniem,
         a dodatkowy zapis z panelu w tle mógłby wnieść jego starsze pola (np. tygodnie, których
         lustro nie przenosi). Jego zwykły autozapis zostaje jak był. */
      if (!zRodzenstwa) utrwal();
      if (info && info.isUpdate && !zRodzenstwa) powiadomRodzenstwo(patientId, snap.snapshotId || null, wpisane);
      try {
        if (typeof w.CustomEvent === 'function' && dok()) {
          dok().dispatchEvent(new w.CustomEvent('vilda:baseline-refreshed', {
            detail: { patientId: patientId, snapshotId: snap.snapshotId || null, identity: tenSam, visit: wizyta }
          }));
        }
      } catch (e) {
        zgloc('zdarzenie', e);
      }
      return true;
    }).catch(function (e) {
      zgloc('getPatient', e);
      return false;
    });
  }

  /* P-ODTWORZ-WIEK-4. Powiadomienie sejfu (`onPatientSaved`) dostaje tylko ramka, która
     zmieniała rekord. W powłoce app.html pozostałe panele z formularzem wizyty (DocPro, klirens)
     zostawały ze STARĄ bazą, a lustro formularza wnosiło im już nowe wartości. Moduł daty
     urodzenia brał je wtedy za nowy pomiar i liczył wiek na dziś, a autozapis ukrytego panelu
     przy zamknięciu karty nadpisywał wspólną sesję — po F5 Start pokazywał wiek na dziś,
     a „Zapisz" stemplował dzisiejszą datę. Teraz ramka, która odświeżyła bazę po zmianie
     w miejscu, prosi ramki-rodzeństwo (ten sam origin) o to samo i podaje listę pól, które
     sama wpisała. Rodzeństwo przechodzi strażnika bieżącego pacjenta i tożsamości, odświeża
     bazę i wpisuje tylko te pola — nie liczy decyzji ze swojej bazy — i nie przekazuje dalej. */
  function powiadomRodzenstwo(patientId, snapshotId, pola) {
    var rodzic;
    var ramki;
    try {
      rodzic = w.parent;
      if (!rodzic || rodzic === w) return;
      ramki = rodzic.frames;
    } catch (e) {
      zgloc('rodzenstwo-ramki', e);
      return;
    }
    var n = ramki && typeof ramki.length === 'number' ? ramki.length : 0;
    for (var i = 0; i < n; i += 1) {
      try {
        var f = ramki[i];
        if (!f || f === w) continue;
        var b = f.VildaBaselinePacjenta;
        if (b && typeof b.refreshFromSibling === 'function') {
          b.refreshFromSibling({ patientId: patientId, snapshotId: snapshotId, isUpdate: true, pola: (pola || []).slice() });
        }
      } catch (e) {
        zgloc('rodzenstwo', e);
      }
    }
  }

  function odRodzenstwa(info) {
    if (!info || typeof info.patientId !== 'string') return;
    var pola = Array.isArray(info.pola)
      ? info.pola.filter(function (k) { return POLA_WIZYTY.indexOf(k) >= 0; })
      : [];
    naZapis({ patientId: info.patientId, snapshotId: info.snapshotId || null, isUpdate: true, relay: true, pola: pola });
  }

  function naZapis(info) {
    try {
      if (!info || typeof info.patientId !== 'string') return;
      if (info.patientId !== biezacyPacjent()) return;
      if (toEchoWlasnegoZapisu(info)) return;
      odswiezZGlowy(info.patientId, info);
    } catch (e) {
      zgloc('naZapis', e);
    }
  }

  var zamontowano = false;

  function mount() {
    if (zamontowano) return true;
    var v = w.VildaVault;
    if (!v || typeof v.onPatientSaved !== 'function') return false;
    zamontowano = true;
    v.onPatientSaved(naZapis);
    return true;
  }

  function autoMount() {
    if (mount()) return;
    var d = dok();
    if (!d) return;
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { mount(); });
    else if (w.setTimeout) w.setTimeout(mount, 0);
  }

  w.VildaBaselinePacjenta = {
    VERSION: VERSION,
    version: VERSION,
    ECHO_MS: ECHO_MS,
    mount: mount,
    refreshFromHead: odswiezZGlowy,
    measurementAfterRestore: measurementAfterRestore,
    refreshFromSibling: odRodzenstwa,
    _naZapis: naZapis,
    _toEcho: toEchoWlasnegoZapisu,
    _opisujeTegoPacjenta: formularzOpisujeTegoPacjenta
  };

  autoMount();
})(typeof window !== 'undefined' ? window : globalThis);
