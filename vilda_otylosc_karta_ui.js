/*
 * vilda_otylosc_karta_ui.js — P-OTYLOSC-DO-KARTY, etap 4: karta „Leczenie otyłości” a otwarta wizyta.
 * Żółta linia pod nagłówkiem karty mówi, że listy pacjentów nie znają jeszcze zmiany z dziennika leczenia, i zapis której
 * wizyty to naprawi. Reguły i teksty: listaDoZapisu, wlasciwa i trescLinii w vilda_cykle_leczenia.js. Ten plik tylko czyta
 * sejf i stan wizyty; niczego nie zapisuje.
 */
(function (w) {
  'use strict';
  if (!w || w.VildaOtyloscKartaUI) return;
  var d = w.document;

  // ── Stan wizyty ──────────────────────────────────────────────────────────────────
  /** Otwarta wizyta pacjenta { mode: 'new'|'edit', snapshotId, visitId } albo null. Karta w oknie i klasyczna nie mają wizyty. */
  function otwartaWizyta(o) {
    var E = w.VildaHomeEncounter;
    if (o.prezentacja !== 'gabinet' || !E || typeof E.state !== 'function') return null;
    var s = E.state(o.patientId);
    return s.mode === 'new' || s.mode === 'edit' ? { mode: s.mode, snapshotId: s.snapshotId, visitId: s.visitId } : null;
  }

  /**
   * Wizyta, w której karta działa: null — nie ma otwartej; { blokada: true } — jest, ale właśnie się wczytuje albo zapisuje;
   * inaczej { visitId, nowa (jeszcze niezapisana), starsza (jej zapis nie zmieni list pacjentów), wiazanie }.
   * `o`: patientId, prezentacja, captureVisitBinding, najnowsza (z listaDoZapisu).
   */
  function stanWizyty(o) {
    var otwarta = otwartaWizyta(o), wiazanie = null;
    if (!otwarta) return null;
    try { wiazanie = typeof o.captureVisitBinding === 'function' ? o.captureVisitBinding(o.patientId) : null; } catch (_e) { /* bez wiązania */ }
    if (!wiazanie || wiazanie.blocked) return { blokada: true };
    return { visitId: otwarta.visitId, nowa: !otwarta.snapshotId, starsza: !w.VildaDziennikOtylosci.wlasciwa(otwarta, o.najnowsza), wiazanie: wiazanie };
  }

  // ── Odczyt do żółtej linii ───────────────────────────────────────────────────────
  // Ostatni odczyt pacjenta — przebudowa Karty bez zmiany danych od razu ma linię. Każda zmiana w sejfie go unieważnia.
  var pamiec = new Map(), zmiany = new Map(), wspolna = 0, sejfy = new WeakSet();

  function numer(patientId) { return wspolna + ':' + (zmiany.get(patientId) || 0); }
  function uniewaznij(patientId) {
    if (patientId) { pamiec.delete(patientId); zmiany.set(patientId, (zmiany.get(patientId) || 0) + 1); }
    else { pamiec.clear(); zmiany.clear(); wspolna++; }
  }
  function obserwuj(vault) {
    if (sejfy.has(vault)) return;
    sejfy.add(vault);
    ['onPatientSaved', 'onPatientNoteChanged', 'onPatientDeleted'].forEach(function (nazwa) {
      if (typeof vault[nazwa] === 'function') vault[nazwa](function (zdarzenie) { uniewaznij(zdarzenie && zdarzenie.patientId); });
    });
    if (typeof vault.onLock === 'function') vault.onLock(function () { uniewaznij(null); });
  }

  /** Data wizyty RRRR-MM-DD, gdy jest pewna (VildaHomeVisitComparisonModel.clinicalDate, którego poza Start nie ma), inaczej null. */
  function dataWizyty(wiersz) {
    var data = wiersz && (wiersz.dateSource === 'measuredAt' || wiersz.origin === 'explicit') ? wiersz.clinicalDateISO : null;
    var chwila = /^\d{4}-\d\d-\d\d$/.test(data || '') ? Date.parse(data + 'T00:00:00.000Z') : NaN;
    return isFinite(chwila) && new Date(chwila).toISOString().indexOf(data) === 0 ? data : null;
  }

  /** Dane dla trescLinii bez otwartej wizyty (ta zmienia się bez zmiany w sejfie) i lista najpóźniej zapisanej wizyty. */
  function czytaj(patientId, vault, ponowienie) {
    var D = w.VildaDziennikOtylosci, nr;
    if (!D || typeof D.listaDoZapisu !== 'function' || !vault) return Promise.resolve(null);
    obserwuj(vault);
    nr = numer(patientId);
    return D.listaDoZapisu(patientId, { vault: vault }).then(function (r) {
      var dane = { numer: nr, zapisane: r.zapisane, najnowsza: r.najnowsza, taSamaData: false, wKoszu: false,
        fakty: { zapisane: D.faktyList(r.zapisane), lustro: r.lustro && D.faktyList(r.lustro) } };
      if (dane.fakty.lustro === null || dane.fakty.lustro === dane.fakty.zapisane) return dane; // linii nie będzie
      if (!r.najnowsza) return vault.listTrashedVisits(patientId).then(function (kosz) { dane.wKoszu = kosz.length > 0; return dane; });
      return vault.getPatientVisits(patientId).then(function (wizyty) {
        var ta = wizyty.filter(function (x) { return x.snapshotId === r.najnowsza.snapshotId; })[0], data = dataWizyty(ta);
        dane.najnowsza = { snapshotId: r.najnowsza.snapshotId, savedAtISO: r.najnowsza.savedAtISO, data: data };
        dane.taSamaData = !!data && wizyty.some(function (x) { return x !== ta && dataWizyty(x) === data; });
        return dane;
      });
    }).then(function (dane) {
      // Zapis w trakcie odczytu: te dane opisują stan sprzed niego.
      if (numer(patientId) !== nr && !(ponowienie >= 3)) return czytaj(patientId, vault, (ponowienie || 0) + 1);
      if (numer(patientId) === nr) pamiec.set(patientId, dane);
      return dane;
    });
  }

  // ── Żółta linia ──────────────────────────────────────────────────────────────────
  /**
   * Linia jednej karty: { wezel, pokaz(), odczytaj() }. Węzeł jest stały i pusty bywa ukryty. pokaz() liczy tekst z ostatniego
   * odczytu i bieżącego stanu wizyty; odczytaj() → Promise<dane | null> czyta sejf od nowa (błąd: null i bez linii, bo nie
   * wiadomo, co jest na listach). Bez role="status": karta rysuje się wiele razy, a zmianę ogłasza sekcja leczenia Karty.
   * `o`: patientId, prezentacja, vault() — bieżący sejf.
   */
  function linia(o) {
    var tekst = d.createElement('p'), wezel = d.createElement('div');
    var dane = pamiec.get(o.patientId) || null, proba = 0;
    // Bez vdo-msg-warn: tę klasę ma komunikat karty stojący tuż nad linią.
    wezel.className = 'vdo-msg vdo-zewn vdo-listy';
    wezel.hidden = true;
    wezel.appendChild(tekst);
    function pokaz() {
      // Po zapisie wizyty jej nowy stan i dane sprzed zapisu dałyby na chwilę nieprawdziwe zdanie — zostaje dotychczasowe.
      if (dane && dane.numer !== numer(o.patientId)) return;
      var t = dane && w.VildaDziennikOtylosci.trescLinii({ fakty: dane.fakty, najnowsza: dane.najnowsza, taSamaData: dane.taSamaData,
        wKoszu: dane.wKoszu, otwarta: otwartaWizyta(o) });
      var nowy = t ? t.tekst : '';
      if (tekst.textContent !== nowy) tekst.textContent = nowy;
      wezel.hidden = !nowy;
    }
    function odczytaj() {
      var ta = ++proba;
      return Promise.resolve().then(function () { return czytaj(o.patientId, o.vault()); }).catch(function () { return null; }).then(function (r) {
        if (ta === proba) { dane = r; pokaz(); }
        return r;
      });
    }
    pokaz();
    return { wezel: wezel, pokaz: pokaz, odczytaj: odczytaj };
  }

  if (d && typeof d.addEventListener === 'function') {
    ['vilda:sync-merged', 'vilda:user-state-cleared'].forEach(function (nazwa) { d.addEventListener(nazwa, function () { uniewaznij(null); }); });
    w.addEventListener('vilda:user-state-cleared', function () { uniewaznij(null); });
  }

  w.VildaOtyloscKartaUI = Object.freeze({ VERSION: 1, linia: linia, stanWizyty: stanWizyty, dataWizyty: dataWizyty });
}(typeof window !== 'undefined' ? window : this));
