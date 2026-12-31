/*
 * vilda_otylosc_karta_ui.js — P-OTYLOSC-DO-KARTY, etap 4: karta „Leczenie otyłości” a otwarta wizyta.
 * Żółta linia pod nagłówkiem karty mówi, że listy pacjentów nie znają jeszcze zmiany z dziennika leczenia, i zapis której
 * wizyty to naprawi. Reguły i teksty: listaDoZapisu, wlasciwa i trescLinii w vilda_cykle_leczenia.js.
 * Do okna „+ Kontynuacja”/„Popraw” i listy wpisów (VildaDziennikOtylosciUI): pomiar otwartej wizyty, wybór „Skąd pomiar”, teksty
 * o źródle i zapisie, ostrzeżenie o zmienionym pomiarze, komunikat po dodaniu wpisu i znacznik dla okna odrzucenia zmian.
 * Ten plik tylko czyta sejf i stan wizyty; zapisuje wyłącznie ten znacznik (same identyfikatory, sessionStorage karty przeglądarki).
 */
(function (w) {
  'use strict';
  if (!w || w.VildaOtyloscKartaUI) return;
  var d = w.document;
  var ZNACZNIK = 'vildaOtyloscDodanyWpis';

  function Dz() { return w.VildaDziennikOtylosci; }
  function el(tag, atrybuty, dzieci) {
    var n = d.createElement(tag), a = atrybuty || {};
    Object.keys(a).forEach(function (k) {
      if (a[k] == null || a[k] === false) return;
      if (k === 'text') n.textContent = a[k]; else if (k === 'class') n.className = a[k]; else n.setAttribute(k, a[k] === true ? '' : String(a[k]));
    });
    (dzieci || []).forEach(function (x) { if (x) n.appendChild(x); });
    return n;
  }

  // ── Stan wizyty ──────────────────────────────────────────────────────────────────
  /** Otwarta wizyta pacjenta { mode: 'new'|'edit', snapshotId, visitId } albo null. Karta w oknie i klasyczna nie mają wizyty. */
  function otwartaWizyta(o) {
    var E = w.VildaHomeEncounter;
    if (o.prezentacja !== 'gabinet' || !E || typeof E.state !== 'function') return null;
    var s = E.state(o.patientId);
    return s.mode === 'new' || s.mode === 'edit' ? { mode: s.mode, snapshotId: s.snapshotId, visitId: s.visitId, bezDaty: s.dateCertain === false } : null;
  }

  /**
   * Wizyta, w której karta działa: null — nie ma otwartej; { blokada: true } — jest, ale właśnie się wczytuje albo zapisuje;
   * inaczej { visitId, nowa (jeszcze niezapisana), starsza (jej zapis nie zmieni list pacjentów), bezDaty (dawny zapis,
   * którego dzień nie jest pewny), wiazanie }.
   * `o`: patientId, prezentacja, captureVisitBinding, najnowsza (z listaDoZapisu; bez niej — z ostatniego odczytu żółtej linii).
   */
  function stanWizyty(o) {
    var otwarta = otwartaWizyta(o), wiazanie = null;
    if (!otwarta) return null;
    try { wiazanie = typeof o.captureVisitBinding === 'function' ? o.captureVisitBinding(o.patientId) : null; } catch (_e) { /* bez wiązania */ }
    if (!wiazanie || wiazanie.blocked) return { blokada: true };
    return { visitId: otwarta.visitId, nowa: !otwarta.snapshotId, starsza: !Dz().wlasciwa(otwarta, o.najnowsza === undefined ? najnowsze.get(o.patientId) : o.najnowsza), bezDaty: otwarta.bezDaty, wiazanie: wiazanie };
  }

  /** Czy wizyta z chwili otwarcia okna (`wizyta` — wynik stanWizyty) nadal nie ma żadnego zapisu. */
  function nadalNowa(o, wizyta) {
    var teraz = otwartaWizyta(o);
    return wizyta.nowa && !(teraz && teraz.visitId === wizyta.visitId && teraz.snapshotId);
  }

  /**
   * Pomiar otwartej wizyty z formularza: { gotowy, masa, wzrost, dateISO, bezDaty }; masa i wzrost: null, gdy ich nie ma. bezDaty —
   * nie wiadomo, z którego dnia jest pomiar (dateISO: null): dzień zapisania karty datą pomiaru nie jest. gotowy: false — formularz
   * się wczytuje albo należy do innej wizyty i nic nie wiadomo. `wizyta` — wynik stanWizyty. Zawsze czyta od nowa.
   */
  function pomiarWizyty(wizyta) {
    try {
      var X = w.VildaDataImportExport, wiek = w.VildaDobAge;
      if (!wizyta || !wizyta.visitId || !X || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return { gotowy: false };
      if (wiek && typeof wiek.restorePending === 'function' && wiek.restorePending()) return { gotowy: false };
      var snap = X.captureCurrentUserDataReadOnly();
      if (!snap || !snap.visit || snap.visit.visitId !== wizyta.visitId) return { gotowy: false };
      var u = snap.user || {}, liczba = function (v) { var n = typeof v === 'string' ? Number(v.replace(',', '.')) : v; return n > 0 && isFinite(n) ? n : null; };
      var dzien = u.measuredAtISO || (wizyta.bezDaty ? null : wizyta.wiazanie.visitContext.clinicalDateISO);
      return { gotowy: true, masa: liczba(u.weight), wzrost: liczba(u.height), dateISO: dzien, bezDaty: !dzien };
    } catch (_e) { return { gotowy: false }; }
  }
  /** Czy z tego pomiaru może powstać wpis: jest masa i wiadomo, z którego dnia. */
  function maPomiar(pomiar) { return pomiar.gotowy && pomiar.masa > 0 && !pomiar.bezDaty; }

  // Pierwszy zapis nowej wizyty na chwilę cofa gotowość formularza (przyjmuje datę urodzenia z rekordu). Limit jak przy punkcie GH.
  var LIMIT_GOTOWOSCI_MS = 8000, KROK_GOTOWOSCI_MS = 50;
  /** pomiarWizyty, gdy formularz jest gotowy; po LIMIT_GOTOWOSCI_MS — { gotowy: false }. */
  function gotowyPomiar(wizyta) {
    return new Promise(function (ok) {
      var czeka = LIMIT_GOTOWOSCI_MS;
      (function sprawdz() {
        var pomiar = pomiarWizyty(wizyta);
        if (pomiar.gotowy || czeka <= 0) { ok(pomiar); return; }
        czeka -= KROK_GOTOWOSCI_MS;
        setTimeout(sprawdz, KROK_GOTOWOSCI_MS);
      }());
    });
  }

  function tenSamPomiar(a, b) { return a.masa === b.masa && a.wzrost === b.wzrost && a.dateISO === b.dateISO; }

  /**
   * Czy w tej karcie wolno zmienić wpis: { ok, blokada: null | 'poza-wizyta' | 'okno' | 'zajeta', wizyta }. `p` — punkt albo dane
   * usuniętej wersji, zawsze sprzed zmiany. Wpis od pacjenta, także mieszany, zmienia się wszędzie i bez wizyty (wizyta: null);
   * wpis z gabinetu tylko w Karcie w Gabinecie, w otwartej wizycie (wizyta — wynik stanWizyty). `o` jak w stanWizyty.
   */
  function wolno(o, p) {
    if (Dz().odPacjenta(p)) return { ok: true, blokada: null, wizyta: null };
    if (o.prezentacja !== 'gabinet') return { ok: false, blokada: 'okno', wizyta: null };
    var wizyta = stanWizyty(o), blokada = !wizyta ? 'poza-wizyta' : wizyta.blokada ? 'zajeta' : null;
    return { ok: !blokada, blokada: blokada, wizyta: blokada ? null : wizyta };
  }

  /**
   * Czy w tej karcie wolno zapisać zdarzenie przebiegu (Włączenie, Zakończenie, zmiana leku, leczenie bez znanej daty Włączenia):
   * { ok, blokada, wizyta }. Tylko w Gabinecie, w otwartej nowej albo najpóźniej zapisanej wizycie, także przy pomiarze od
   * pacjenta: zapis starszej nie zmieniłby list pacjentów. `najnowsza` — z listaDoZapisu (null: pacjent bez zapisanej wizyty);
   * undefined, czyli brak odczytu, nie jest zgodą. blokada: 'wylaczone' | 'okno' | 'poza-wizyta' | 'zajeta' | 'nie-wiadomo' |
   * 'zegar' (nowa wizyta, a ostatni zapis ma chwilę z przyszłości — zegar innego urządzenia się spieszy) | 'starsza'.
   */
  function wolnoZdarzenie(o, najnowsza) {
    var blokada = !Dz().ZDARZENIA_W_KARCIE ? 'wylaczone' : o.prezentacja !== 'gabinet' ? 'okno' : null, wizyta = null;
    if (!blokada) {
      wizyta = stanWizyty(Object.assign({}, o, { najnowsza: najnowsza || null }));
      blokada = !wizyta ? 'poza-wizyta' : wizyta.blokada ? 'zajeta' : najnowsza === undefined ? 'nie-wiadomo'
        : wizyta.starsza ? wizyta.nowa ? 'zegar' : 'starsza' : null;
    }
    return { ok: !blokada, blokada: blokada, wizyta: blokada ? null : wizyta };
  }
  /** To samo dla przycisków, z ostatniego odczytu żółtej linii. 'nie-wiadomo' — poczekaj na linia().odczytaj(). Zapis czyta sejf od nowa. */
  function dostepZdarzen(o) { return wolnoZdarzenie(o, nieswieze.has(o.patientId) ? undefined : najnowsze.get(o.patientId)); }

  // ── Okno wpisu ───────────────────────────────────────────────────────────────────
  var POMIAR_NIEGOTOWY = 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.'; // jak przy punkcie leczenia GH

  function kg(n) { return Dz().liczbaPL(n, 1) + ' kg'; }
  function cm(n) { return Dz().liczbaPL(n, 1) + ' cm'; }
  // Porównanie tak, jak lekarz widzi wartości: z jednym miejscem po przecinku.
  function tyleSamo(a, b) { return (a > 0) === (b > 0) && (!(a > 0) || Dz().liczbaPL(a, 1) === Dz().liczbaPL(b, 1)); }
  function wartosci(masa, wzrost) { return kg(masa) + (wzrost > 0 ? ' i ' + cm(wzrost) : ' bez wzrostu'); }

  /** „10.11.2026 · 67,9 kg · 151,8 cm” */
  function opisPomiaru(pomiar) {
    return [Dz().dataPL(pomiar.dateISO), kg(pomiar.masa), pomiar.wzrost > 0 ? cm(pomiar.wzrost) : 'wzrost —'].filter(Boolean).join(' · ');
  }

  /**
   * Wybór „Skąd pomiar” nowego wpisu w otwartej wizycie: { wezel, wartosc(), ustaw(z), odswiez(pomiar), zaznaczony() }; z to 'wizyta',
   * 'pacjent' albo 'wczesniejszy'. `o`: starsza (bez „Wcześniejszego z gabinetu”), pomiar, zajety (wizyta ma już wpis ze swoim
   * pomiarem), naZmiane(z) — po wyborze lekarza. Nieaktywny „Z tej wizyty” mówi dlaczego.
   * Okna zdarzeń przebiegu: bezWyboru — na początku nic nie jest zaznaczone; bezWizyty — nie ma „Z tej wizyty”; strzalki — jeden
   * przycisk w kolejności Tab, reszta strzałkami.
   */
  function wyborPomiaru(o) {
    var wartosc = '', przyciski = {}, zPomiarem = false;
    var powod = el('span', { id: 'vdoSkadPowod', class: 'vdo-hint' });
    var grupa = el('div', { class: 'vdo-chips vdo-skad' + (o.starsza ? ' vdo-skad-dwa' : ''), role: 'radiogroup', 'aria-labelledby': 'vdoSkad' });
    [['wizyta', 'Z tej wizyty'], ['pacjent', 'Od pacjenta'], ['wczesniejszy', 'Wcześniejszy z\u00a0gabinetu']].forEach(function (x) {
      if (x[0] === 'wczesniejszy' && o.starsza || x[0] === 'wizyta' && o.bezWizyty) return;
      var b = el('button', { type: 'button', role: 'radio', class: 'vdo-chip', 'data-skad': x[0], text: x[1] });
      b.addEventListener('click', function () {
        if (b.disabled || wartosc === x[0]) return;
        ustaw(x[0]);
        o.naZmiane(x[0]);
      });
      przyciski[x[0]] = b;
      grupa.appendChild(b);
    });
    function ustaw(z) {
      wartosc = z;
      Object.keys(przyciski).forEach(function (k) { przyciski[k].setAttribute('aria-checked', k === z ? 'true' : 'false'); });
      if (o.strzalki) czynne().forEach(function (k, i, lista) { przyciski[k].setAttribute('tabindex', k === z || (lista.indexOf(z) < 0 && i === 0) ? '0' : '-1'); });
    }
    function czynne() { return Object.keys(przyciski).filter(function (k) { return !przyciski[k].disabled; }); }
    if (o.strzalki) grupa.addEventListener('keydown', function (ev) {
      var krok = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key], lista = czynne();
      if (!krok || !lista.length) return;
      ev.preventDefault();
      var teraz = lista.filter(function (k) { return przyciski[k] === ev.target; })[0], cel = przyciski[lista[(lista.indexOf(teraz) + krok + lista.length) % lista.length]];
      cel.click();
      cel.focus();
    });
    function odswiez(pomiar) {
      if (o.bezWizyty) { powod.hidden = true; ustaw(wartosc); return; }
      zPomiarem = maPomiar(pomiar) && !o.zajety;
      powod.textContent = zPomiarem ? '' : o.zajety ? 'Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.'
        : !pomiar.gotowy ? POMIAR_NIEGOTOWY : pomiar.bezDaty ? 'Nie wiadomo, z którego dnia jest pomiar tej wizyty, więc nie można go użyć we wpisie.'
          : '„Z tej wizyty” włączy się, gdy wpiszesz masę w Analizie.';
      powod.hidden = zPomiarem;
      przyciski.wizyta.disabled = !zPomiarem;
      if (zPomiarem) przyciski.wizyta.removeAttribute('aria-describedby'); else przyciski.wizyta.setAttribute('aria-describedby', 'vdoSkadPowod');
      if (o.bezWyboru && (!wartosc || wartosc === 'wizyta')) ustaw(zPomiarem ? wartosc : '');
      else if (!wartosc || wartosc === 'wizyta') ustaw(zPomiarem ? 'wizyta' : 'pacjent');
    }
    odswiez(o.pomiar);
    return {
      wezel: el('div', { class: 'vdo-field' }, [el('span', { id: 'vdoSkad', class: 'vdo-label', text: 'Skąd pomiar' }), grupa, powod]),
      wartosc: function () { return wartosc; }, ustaw: ustaw, odswiez: odswiez, zaznaczony: function () { return przyciski[wartosc] || (o.bezWyboru ? przyciski[czynne()[0]] : undefined); },
      grupa: grupa, zablokuj: function (tak) { Object.keys(przyciski).forEach(function (k) { przyciski[k].disabled = tak; }); }
    };
  }

  /** Pomiar wizyty, którego okno nie zapisze. `masa`, `wzrost` — tylko wartości poza zakresem okna, inaczej null. */
  function pozaZakresem(masa, wzrost) {
    return [masa === null ? '' : 'Masa w tej wizycie (' + kg(masa) + ') jest poza zakresem. Popraw ją w Analizie.',
      wzrost === null ? '' : 'Wzrost w tej wizycie (' + cm(wzrost) + ') jest poza zakresem. Popraw go w Analizie.'].filter(Boolean).join(' ');
  }

  /** Zdanie nad polami nowego wpisu, gdy karta nie ma otwartej wizyty. */
  function zdanieBezWizyty(prezentacja) {
    return 'Pomiar podany przez pacjenta. Pomiar z gabinetu wpiszesz ' + (prezentacja === 'gabinet' ? 'w otwartej wizycie.' : 'w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
  }

  /** Zdanie nad polami w „Popraw”: źródła zostają te, które wpis ma zapisane. */
  function zdanieZrodla(p) {
    var masa = p.weightSource || 'gabinet', wzrost = p.height > 0 ? p.heightSource || masa : masa;
    return 'Źródło pomiaru zostaje bez zmian: ' + (masa === wzrost ? masa : 'masa – ' + masa + ', wzrost – ' + wzrost) + '.';
  }

  /** Zdanie pod pomiarem wizyty w „Popraw” (`p` — wpis zapisany): czym wpis się od niego różni. */
  function zdaniePoprawki(p, pomiar) {
    var masa = tyleSamo(p.weight, pomiar.masa), wzrost = tyleSamo(p.height, pomiar.wzrost), data = p.dateISO === pomiar.dateISO;
    if (masa && wzrost && data) return 'Pomiar poprawisz w Analizie.';
    var inne = wzrost ? kg(p.weight) : masa && p.height > 0 ? cm(p.height) : wartosci(p.weight, p.height);
    return 'We wpisie jest jeszcze ' + inne + (data ? '' : ' z ' + Dz().dataPL(p.dateISO)) + '. „Zapisz poprawkę” wstawi pomiar z wizyty.';
  }

  /** Notka na dole okna przy wpisie z gabinetu; o wpisie od pacjenta mówi stały tekst okna. `pomiar` — tylko przy nowym wpisie. */
  function notka(wizyta, pomiar) {
    var tekst = (pomiar ? 'Wpis' : 'Poprawka') + ' zapisuje się od razu, także na innych Twoich urządzeniach.';
    if (!wizyta.nowa) return tekst;
    return tekst + ' Razem z ' + (pomiar ? 'nim' : 'nią') + ' zapisze się ta wizyta' +
      (pomiar && pomiar.gotowy && !(pomiar.masa > 0) ? ', choć nie ma w niej jeszcze masy.' : ' ze wszystkim, co jest już w formularzu.');
  }

  /**
   * Wpis otwartej wizyty z innym pomiarem niż formularz: tego dotyczy ostrzeżenie i jego przycisk. null — nie ma, także po
   * skasowaniu masy; undefined — chwilowo nie wiadomo (zapis albo wczytywanie). `o` jak w stanWizyty.
   */
  function wpisZInnymPomiarem(o, stan) {
    var wizyta = stanWizyty(o);
    if (wizyta && wizyta.blokada) return undefined;
    var wpisy = wizyta ? Dz().wpisyZPomiaremWizyty(stan, wizyta.visitId).filter(function (x) { return x.stan !== 'konflikt'; }) : [];
    if (!wpisy.length) return null;
    var pomiar = pomiarWizyty(wizyta);
    if (!pomiar.gotowy) return undefined;
    return pomiar.masa && wpisy.filter(function (x) { return !tyleSamo(x.punkt.height, pomiar.wzrost) || !tyleSamo(x.punkt.weight, pomiar.masa); })[0] || null;
  }

  /** Tekst tego ostrzeżenia; '' — bez ostrzeżenia, null — chwilowo nie wiadomo. */
  function ostrzezeniePomiaru(o, stan) {
    var wpis = wpisZInnymPomiarem(o, stan);
    if (!wpis) return wpis === undefined ? null : '';
    var p = wpis.punkt, pomiar = pomiarWizyty(stanWizyty(o)), wzrost = tyleSamo(p.height, pomiar.wzrost);
    return 'W wizycie jest ' + (wzrost ? kg(pomiar.masa) : wartosci(pomiar.masa, pomiar.wzrost)) + ', a we wpisie ' +
      (wzrost ? kg(p.weight) : wartosci(p.weight, p.height)) + '.';
  }

  /**
   * Zapis bez okna („Usuń”, „Cofnij”, „Przywróć”): na czas `praca()` ukryty element zgłoszony jak okno wstrzymuje przebudowę Karty,
   * którą wywołuje pierwszy zapis nowej wizyty. Bez tego zmiana kończyłaby się w usuniętym widoku. Na wynik czekają „Zakończ wizytę”,
   * „Zapisz zmiany” i „Zamknij kartę” (zapisBezOkna), a przy odświeżeniu strony pyta przeglądarka.
   */
  function naCzasZapisu(ctx, praca) {
    var h = ctx.homeContext, znak = null, trwa = true, zwolnij = null, ten = { patientId: ctx.patientId };
    ten.wynik = new Promise(function (ok) { ten.gotowe = ok; });
    trwajacy = ten;
    if (typeof w.addEventListener === 'function') w.addEventListener('beforeunload', przedWyjsciem);
    function przedWyjsciem(ev) { if (wylogowaniePrzyjete()) return; ev.preventDefault(); ev.returnValue = ''; }
    function koniec(udany) {
      trwa = false;
      if (trwajacy === ten) trwajacy = null;
      if (typeof w.removeEventListener === 'function') w.removeEventListener('beforeunload', przedWyjsciem);
      ten.gotowe(udany);
      if (typeof zwolnij === 'function') { try { zwolnij(); } catch (_e) { /* Karta już zamknięta */ } }
      if (znak && znak.parentNode) znak.parentNode.removeChild(znak);
    }
    if (h && typeof h.onDialog === 'function') {
      znak = el('span', { hidden: true, style: 'display:none' });
      znak.hidden = true;
      d.body.appendChild(znak);
      try {
        zwolnij = h.onDialog(znak, { kind: 'obesity-diary-save', historyHandled: true, isOpen: function () { return trwa; }, requestClose: function () {}, dispose: function () { trwa = false; } });
      } catch (_e) { /* praca sama sprawdzi, czy Karta jest aktualna */ }
    }
    return Promise.resolve().then(praca).then(function (r) { koniec(true); return r; }, function (b) { koniec(false); throw b; });
  }

  /** P-WYLOGUJ-PYTANIE: lekarz wybrał już wylogowanie w oknie aplikacji, więc przeglądarka nie pyta drugi raz. */
  function wylogowaniePrzyjete() {
    try { return Date.now() - (w.parent !== w && w.parent.VildaShell ? w.parent : w).__vildaSignOutAccepted < 5000; } catch (_e) { return false; }
  }

  var trwajacy = null; // { patientId, wynik }
  /** Trwający „Usuń”, „Cofnij” albo „Przywróć” tego pacjenta: obietnica z wynikiem (false — nie udał się, Karta mówi dlaczego); null — nie trwa. */
  function zapisBezOkna(patientId) { return trwajacy && trwajacy.patientId === patientId ? trwajacy.wynik : null; }
  /** To samo dla dowolnego pacjenta, także zapis zdarzenia przebiegu: „Wyloguj się” czeka na każdy taki zapis. */
  function trwajacyZapis() { return trwajacy ? trwajacy.wynik : zdarzenieTrwa ? zdarzenieTrwa.wynik : null; }

  var zdarzenieTrwa = null; // { patientId, wynik }
  /**
   * Zapis zdarzenia przebiegu (Włączenie, Zakończenie): od wpisu w dzienniku, przez zamknięcie okna, do zapisu wizyty. `praca()` →
   * obietnica z true, gdy zapisało się wszystko. To nie jest zapisBezOkna: tamten zatrzymałby samo zdarzenie, a „Zapisz zmiany”,
   * której ono używa, czekałaby na siebie. Przy odświeżeniu strony pyta samo zdarzenie (vilda_cykle_leczenia.js).
   */
  function naCzasZdarzenia(patientId, praca) {
    var ten = { patientId: patientId };
    zdarzenieTrwa = ten;
    function koniec() { if (zdarzenieTrwa === ten) zdarzenieTrwa = null; }
    ten.wynik = Promise.resolve().then(praca).then(function (udany) { koniec(); return udany === true; }, function () { koniec(); return false; });
    return ten.wynik;
  }
  /** Czy trwa zapis zdarzenia przebiegu tego pacjenta: przyciski leczenia czekają na jego koniec. */
  function trwaZdarzenie(patientId) { return !!zdarzenieTrwa && zdarzenieTrwa.patientId === patientId; }

  // ── Komunikat po działaniu i znacznik okna odrzucenia ────────────────────────────
  // Pamięć strony: Karta po zapisie rysuje się od nowa, a komunikat ma zostać. Znika po zapisie wizyty, następnym działaniu,
  // zmianie pacjenta i wyczyszczeniu danych.
  var ostatni = null; // { patientId, rodzaj: 'info' | 'err' | 'warn', tekst, trwa, zamiastLinii }

  /**
   * `opcje` (zdarzenia przebiegu): trwa — „Zapisywanie…” przeżywa zapis wizyty, który sam wywołuje; zamiastLinii — zdanie o
   * niezapisanej wizycie zastępuje żółtą linię, dopóki je widać (vilda_auth_ui.css).
   */
  function zapamietaj(patientId, rodzaj, tekst, opcje) {
    ostatni = Object.assign({ patientId: patientId, rodzaj: rodzaj, tekst: tekst }, opcje);
  }
  function komunikat(patientId) {
    if (ostatni && ostatni.patientId !== patientId) ostatni = null;
    return ostatni;
  }
  function zapomnij(patientId) { if (!patientId || (ostatni && ostatni.patientId === patientId)) ostatni = null; }

  function komunikatPoDodaniu(dateISO, naKoniec) {
    return 'Dodano wpis z ' + Dz().dataPL(dateISO) + '.' + (naKoniec ? ' Na koniec zapisz wizytę jak zwykle: „Zapisz zmiany” albo „Zakończ wizytę”.' : '');
  }

  // Znacznik: { visitId, wpisy, usuniete } — entryId wpisów dodanych w tej wizycie po jej ostatnim zapisie; „usuniete” wracają po „Cofnij”.
  // Numeru pacjenta nie zapisuje: jest tylko w pamięci strony, a po F5 pacjentem jest ten z karty przeglądarki.
  var pacjentZnacznika = null;
  function biezacyPacjent() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (_e) { return null; }
  }
  function znacznikPacjenta(patientId) { return (pacjentZnacznika || biezacyPacjent()) === patientId; }
  function znacznik() {
    try { return JSON.parse(w.sessionStorage.getItem(ZNACZNIK) || 'null'); } catch (_e) { return null; }
  }
  function zapiszZnacznik(z) {
    try { w.sessionStorage.setItem(ZNACZNIK, JSON.stringify(z)); } catch (_e) { /* okno odrzucenia nie doda zdania */ }
  }
  /** Kasuje znacznik: każdy albo tylko tego pacjenta. */
  function zdejmijZnacznik(patientId) {
    if (patientId && !znacznikPacjenta(patientId)) return;
    pacjentZnacznika = null;
    try { w.sessionStorage.removeItem(ZNACZNIK); } catch (_e) { /* brak pamięci karty */ }
  }
  function przeloz(patientId, entryId, skad, dokad) {
    var z = znacznik(), i = z && znacznikPacjenta(patientId) ? z[skad].indexOf(entryId) : -1;
    if (i < 0) return;
    z[dokad].push(z[skad].splice(i, 1)[0]);
    zapiszZnacznik(z);
  }
  function poUsunieciu(patientId, entryId) { przeloz(patientId, entryId, 'wpisy', 'usuniete'); }
  function poPrzywroceniu(patientId, entryId) { przeloz(patientId, entryId, 'usuniete', 'wpisy'); }

  /**
   * Nowy wpis jest zapisany: komunikat, a gdy trwa wizyta tego pacjenta, także znacznik dla okna odrzucenia zmian.
   * `o`: patientId, entryId, dateISO, naKoniec (lista leczenia dołączyła do formularza wizyty), bezKomunikatu (zdarzenie przebiegu
   * ma własny, dopiero po zapisie wizyty).
   */
  function poDodaniu(o) {
    var E = w.VildaHomeEncounter, s = E && typeof E.state === 'function' ? E.state(o.patientId) : null;
    if (w.VildaVault) obserwuj(w.VildaVault);
    if (!o.bezKomunikatu) zapamietaj(o.patientId, 'info', komunikatPoDodaniu(o.dateISO, o.naKoniec));
    if (!s || (s.mode !== 'new' && s.mode !== 'edit') || !s.visitId) return;
    var z = znacznik();
    if (!z || z.visitId !== s.visitId) z = { visitId: s.visitId, wpisy: [], usuniete: [] };
    z.wpisy.push(o.entryId);
    pacjentZnacznika = o.patientId;
    zapiszZnacznik(z);
  }

  /** Okno odrzucenia zmian (vilda_unsaved_guard.js, także w ramkach): czy w tej otwartej wizycie dodano wpis po jej ostatnim zapisie. */
  function dodanyPoZapisie() {
    var z = znacznik(), pacjent = biezacyPacjent(), s;
    if (!z || !z.visitId || !z.wpisy.length) return false;
    if (w.VildaVault) obserwuj(w.VildaVault);
    try {
      if (!pacjent || (pacjentZnacznika && pacjentZnacznika !== pacjent)) return false;
      s = w.VildaHomeEncounter ? w.VildaHomeEncounter.state(pacjent) : w.VildaVisitContext && w.VildaVisitContext.homeEncounterState();
    } catch (_e) { return false; }
    return !!s && (s.mode === 'new' || s.mode === 'edit') && s.visitId === z.visitId;
  }

  // ── Odczyt do żółtej linii ───────────────────────────────────────────────────────
  // Ostatni odczyt pacjenta — przebudowa Karty bez zmiany danych od razu ma linię. Każda zmiana w sejfie go unieważnia.
  var pamiec = new Map(), zmiany = new Map(), wspolna = 0, sejfy = new WeakSet();
  var najnowsze = new Map(); // pacjent → najpóźniej zapisana wizyta z ostatniego odczytu; rozstrzyga, czy otwarta jest starsza
  var nieswieze = new Set(); // pacjenci, u których od tego odczytu zapisano albo usunięto wizytę
  var poOdczycie = new Map(), wTrakcie = new Map(); // przyciski leczenia czekające na odczyt; pacjent → liczba trwających odczytów

  /** `fn()` po każdym odczycie najpóźniej zapisanej wizyty pacjenta. Jedno `miejsce` ma jednego słuchacza: ostatnio narysowany. */
  function naOdczyt(patientId, miejsce, fn) { poOdczycie.set(miejsce, { patientId: patientId, fn: fn }); }
  function poznana(patientId) { poOdczycie.forEach(function (x) { if (x.patientId === patientId) x.fn(); }); }
  /** Odczyt dla dostepZdarzen, gdy nie wiadomo jeszcze, która wizyta jest zapisana najpóźniej. Trwający odczyt wystarczy. */
  function poznajNajnowsza(patientId) {
    if (wTrakcie.get(patientId)) return;
    czytaj(patientId, w.VildaVault).catch(function () { /* przycisk zostaje nieaktywny; kliknięcie ponawia odczyt */ });
  }

  function numer(patientId) { return wspolna + ':' + (zmiany.get(patientId) || 0); }
  function uniewaznij(patientId) {
    if (patientId) { pamiec.delete(patientId); zmiany.set(patientId, (zmiany.get(patientId) || 0) + 1); }
    else { pamiec.clear(); zmiany.clear(); wspolna++; }
  }
  /**
   * Po zapisie wizyty: do nowego odczytu nie wiadomo, która jest najpóźniejsza. Czyta go tu pacjent, na którego przyciski ktoś
   * czeka: pusta sekcja nie ma żółtej linii, więc nikt inny by tego nie zrobił.
   */
  function poznajPoZapisie(patientId) {
    var czeka = false;
    nieswieze.add(patientId);
    poOdczycie.forEach(function (x) { if (x.patientId === patientId) czeka = true; });
    if (!czeka) return;
    poznana(patientId);
    w.setTimeout(function () { if (nieswieze.has(patientId)) poznajNajnowsza(patientId); }, 0);
  }
  function wyczyscWszystko() { uniewaznij(null); najnowsze.clear(); nieswieze.clear(); poOdczycie.clear(); zapomnij(null); zdejmijZnacznik(null); }
  function obserwuj(vault) {
    if (sejfy.has(vault)) return;
    sejfy.add(vault);
    ['onPatientSaved', 'onPatientNoteChanged', 'onPatientDeleted'].forEach(function (nazwa) {
      if (typeof vault[nazwa] === 'function') vault[nazwa](function (zdarzenie) { uniewaznij(zdarzenie && zdarzenie.patientId); });
    });
    if (typeof vault.onPatientSaved === 'function') vault.onPatientSaved(function (zdarzenie) {
      var pid = zdarzenie && zdarzenie.patientId;
      if (!pid) return;
      if (!(ostatni && ostatni.trwa)) zapomnij(pid);
      zdejmijZnacznik(pid);
      poznajPoZapisie(pid);
    });
    if (typeof vault.onLock === 'function') vault.onLock(wyczyscWszystko);
  }

  /** Data wizyty RRRR-MM-DD, gdy jest pewna (VildaHomeVisitComparisonModel.clinicalDate, którego poza Start nie ma), inaczej null. */
  function dataWizyty(wiersz) {
    var data = wiersz && (wiersz.dateSource === 'measuredAt' || wiersz.origin === 'explicit') ? wiersz.clinicalDateISO : null;
    var chwila = /^\d{4}-\d\d-\d\d$/.test(data || '') ? Date.parse(data + 'T00:00:00.000Z') : NaN;
    return isFinite(chwila) && new Date(chwila).toISOString().indexOf(data) === 0 ? data : null;
  }

  /** Dane dla trescLinii bez otwartej wizyty (ta zmienia się bez zmiany w sejfie) i lista najpóźniej zapisanej wizyty. */
  function czytaj(patientId, vault, ponowienie) {
    var D = Dz(), nr;
    if (!D || typeof D.listaDoZapisu !== 'function' || !vault) return Promise.resolve(null);
    obserwuj(vault);
    nr = numer(patientId);
    wTrakcie.set(patientId, (wTrakcie.get(patientId) || 0) + 1);
    var koniec = function () { wTrakcie.set(patientId, wTrakcie.get(patientId) - 1); };
    return D.listaDoZapisu(patientId, { vault: vault }).then(function (r) { koniec(); return r; }, function (blad) { koniec(); throw blad; }).then(function (r) {
      najnowsze.set(patientId, r.najnowsza);
      if (numer(patientId) === nr) nieswieze.delete(patientId); // inaczej zapis w trakcie: niżej jest następny odczyt
      poznana(patientId);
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
      var t = dane && Dz().trescLinii({ fakty: dane.fakty, najnowsza: dane.najnowsza, taSamaData: dane.taSamaData,
        wKoszu: dane.wKoszu, otwarta: otwartaWizyta(o) });
      var nowy = t ? t.tekst : '';
      if (tekst.textContent !== nowy) tekst.textContent = nowy;
      wezel.hidden = !nowy;
    }
    function odczytaj() {
      var ta = ++proba;
      wezel.setAttribute('data-odczyt', ''); // ukryta linia nie znaczy jeszcze, że jej nie ma
      return Promise.resolve().then(function () { return czytaj(o.patientId, o.vault()); }).catch(function () { return null; }).then(function (r) {
        if (ta === proba) { dane = r; wezel.removeAttribute('data-odczyt'); pokaz(); }
        return r;
      });
    }
    pokaz();
    return { wezel: wezel, pokaz: pokaz, odczytaj: odczytaj };
  }

  if (d && typeof d.addEventListener === 'function') {
    d.addEventListener('vilda:sync-merged', function () { uniewaznij(null); });
    d.addEventListener('vilda:user-state-cleared', wyczyscWszystko);
    w.addEventListener('vilda:user-state-cleared', wyczyscWszystko);
    d.addEventListener('vilda:patient-loaded', function (zdarzenie) {
      var szczegoly = zdarzenie && zdarzenie.detail;
      if (szczegoly && szczegoly.source !== 'save') zapomnij(null);
    });
  }

  w.VildaOtyloscKartaUI = Object.freeze({ VERSION: 1, linia: linia, stanWizyty: stanWizyty, nadalNowa: nadalNowa, wolno: wolno, wolnoZdarzenie: wolnoZdarzenie, dostepZdarzen: dostepZdarzen, dataWizyty: dataWizyty,
    POMIAR_NIEGOTOWY: POMIAR_NIEGOTOWY, pomiarWizyty: pomiarWizyty, gotowyPomiar: gotowyPomiar, tenSamPomiar: tenSamPomiar, maPomiar: maPomiar, opisPomiaru: opisPomiaru, wyborPomiaru: wyborPomiaru, pozaZakresem: pozaZakresem,
    zdanieBezWizyty: zdanieBezWizyty, zdanieZrodla: zdanieZrodla, zdaniePoprawki: zdaniePoprawki, notka: notka, wpisZInnymPomiarem: wpisZInnymPomiarem, ostrzezeniePomiaru: ostrzezeniePomiaru,
    naCzasZdarzenia: naCzasZdarzenia, trwaZdarzenie: trwaZdarzenie, naOdczyt: naOdczyt, poznajNajnowsza: poznajNajnowsza,
    naCzasZapisu: naCzasZapisu, zapisBezOkna: zapisBezOkna, trwajacyZapis: trwajacyZapis, zapamietaj: zapamietaj, komunikat: komunikat, zapomnij: zapomnij, komunikatPoDodaniu: komunikatPoDodaniu,
    poDodaniu: poDodaniu, poUsunieciu: poUsunieciu, poPrzywroceniu: poPrzywroceniu, dodanyPoZapisie: dodanyPoZapisie });
}(typeof window !== 'undefined' ? window : this));
