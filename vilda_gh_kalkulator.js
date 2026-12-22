/*
 * vilda_gh_kalkulator.js — strona „Kalkulator dawki GH / IGF-1” (kalkulator-gh.html): dawka i wydanie leku bez wybranego
 * pacjenta (P-GH-DO-KARTY etap 5b, decyzje 5B 1–3 z 2026-12-22, plansze 5B-2–5B-5).
 *
 * Liczy ten sam blok co „Wydanie leku” Karty (vilda_gh_wydanie_karta.js, widok „kalkulator”); program i masę wpisuje
 * lekarz. Strona nie czyta karty pacjenta i niczego nie zapisuje: ani w wizycie, ani w Terminarzu, ani na urządzeniu.
 *
 * Dostęp jak „Wydanie leku” w Karcie: plan Vilda PRO, bez numeru PWZ i okna „Moduł profesjonalny”. W aplikacji plan
 * potwierdza powłoka (app.html); strona otwarta osobno sprawdza go sama, gdy vilda_session_bridge.js wczyta konto.
 * Konto bez planu i gość widzą kartę planu PRO, a pola kalkulatora wtedy nie powstają.
 *
 * Pola zaczynają się od nowa po zmianie, otwarciu albo zamknięciu karty pacjenta, po zmianie konta i po wylogowaniu
 * (jak HOMA-IR, custom-fixes.js). Przejście na inny ekran i z powrotem ich nie czyści — strona zostaje w pamięci powłoki.
 */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaGhKalkulator) return;
  var d = w.document;
  // Tyle strona czeka na potwierdzenie planu, zanim pokaże kartę planu PRO (jak DocPro, vilda_pro_ui.js).
  var LIMIT = 8000;
  var blok = null, zegar = 0, poddano = false, pacjent = null;

  function el(id) { return d.getElementById(id); }
  function powloka() { try { return w.parent !== w && w.parent.document ? w.parent : null; } catch (e) { return null; } }

  // ---------- plan PRO ----------
  // 'jest' | 'czeka' | 'brak'
  function plan() {
    var p = powloka(), okno = p && p.VildaProAccess ? p : w, S = okno.VildaSession, dostep = okno.VildaProAccess;
    if (dostep && dostep.hasAccess()) return 'jest';
    // Nikt nie jest zalogowany (także gość): karta planu od razu, a czas czekania liczy się dopiero od zalogowania.
    if (!S || !S.hasSessionKey()) return 'brak';
    // Odnowienie potwierdzonego planu nie zasłania pól ani nie przerywa wpisywania.
    if (blok && dostep && dostep.isRenewing()) return 'jest';
    return !poddano && (!dostep || dostep.getDisplayState() === 'unknown') ? 'czeka' : 'brak';
  }
  function pokaz() {
    var stan = plan();
    if (stan !== 'czeka' && zegar) { w.clearTimeout(zegar); zegar = 0; }
    if (stan === 'czeka' && !zegar) zegar = w.setTimeout(function () { zegar = 0; poddano = true; pokaz(); }, LIMIT);
    if (stan === 'jest') { poddano = false; if (!blok) zbuduj(); }
    if (stan === 'brak') usun();
    el('ghKalkWczytywanie').hidden = stan !== 'czeka';
    el('ghKalkPlan').hidden = stan !== 'brak';
    el('ghKalkKarta').hidden = stan !== 'jest';
  }

  // ---------- kalkulator ----------
  function zbuduj() {
    var K = w.VildaGhWydanieKarta, slot = el('ghKalkulator');
    if (!K) { slot.textContent = 'Nie udało się wczytać kalkulatora dawki. Odśwież aplikację.'; return; }
    pacjent = wlasciciel();
    blok = K.renderInto(slot, { presentation: 'kalkulator', zakladka: true, patientId: '',
      points: function () { return null; }, isCurrent: function () { return true; } });
  }
  function usun() {
    if (!blok) return;
    blok.wyczysc(); blok.destroy(); blok = null;
    el('ghKalkulator').replaceChildren();
  }
  function wyczysc() { if (blok) blok.wyczysc(); }
  // Czyje jest obliczenie: znacznik powłoki (konto, pacjent, wizyta), a na stronie otwartej osobno — pacjent i konto karty
  // przeglądarki. Dane pacjenta nie są czytane.
  function wlasciciel() {
    try {
      var p = powloka(), znacznik = p && p.VildaShell && p.VildaShell.getPatientContextToken;
      if (znacznik) return znacznik.call(p.VildaShell);
      var konto = w.VildaSession && w.VildaSession.getCurrentUser();
      return JSON.stringify([w.sessionStorage.getItem('vildaCurrentPatientId'), konto && konto.userId || null]);
    } catch (e) { return null; }
  }
  function sprawdzPacjenta() {
    var teraz = wlasciciel();
    if (teraz === pacjent) return;
    pacjent = teraz;
    wyczysc();
  }

  // ---------- zdarzenia ----------
  function odswiez() { sprawdzPacjenta(); pokaz(); }
  function nasluchuj(dokument, opcje) {
    // vilda:growth-mode-changed mówi też o chwili wygaśnięcia planu przy otwartej stronie (vilda_pro_access.js).
    ['vildaProAccessChanged', 'vildaProRenewalChanged', 'vilda:growth-mode-changed', 'vilda:session-changed', 'vilda:auth-loaded',
      'vilda:auth-boot-settled'].forEach(function (typ) { dokument.addEventListener(typ, odswiez, opcje); });
  }
  function start() {
    var p = powloka(), koniec = new w.AbortController();
    d.body.classList.remove('js-loading');
    nasluchuj(d);
    if (p) nasluchuj(p.document, { signal: koniec.signal });
    w.addEventListener('pagehide', function (e) { if (!e.persisted) koniec.abort(); });
    // Strona otwarta osobno po „Wstecz” wraca z pamięci przeglądarki razem z poprzednim kontem i wpisami, także po
    // wylogowaniu. Wczytujemy ją wtedy od nowa. W aplikacji pilnuje tego powłoka.
    w.addEventListener('pageshow', function (e) {
      if (e.persisted && !p) { usun(); w.location.reload(); } else odswiez();
    });
    d.addEventListener('vilda:patient-context-changed', sprawdzPacjenta);
    w.addEventListener('vilda:user-state-cleared', wyczysc);
    d.addEventListener('vilda:user-state-cleared', wyczysc);
    el('ghKalkWyczysc').addEventListener('click', function () {
      wyczysc();
      var masa = el('ghKalkulator').querySelector('[data-gw="masa"]');
      if (masa) masa.focus();
    });
    pokaz();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();

  w.VildaGhKalkulator = Object.freeze({ wersja: 1, odswiez: odswiez });
})(typeof window !== 'undefined' ? window : null);
