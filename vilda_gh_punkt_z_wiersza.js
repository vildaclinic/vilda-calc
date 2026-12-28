/* vilda_gh_punkt_z_wiersza.js — punkt leczenia GH z wiersza karty zaawansowanej na Start (VildaGhPunktZWiersza).
 *
 * P-GH-PUNKT-Z-WIERSZA (D8, 2026-10-07; makieta zaakceptowana przez właściciela 2026-10-07). Karta „Zaawansowane
 * obliczenia wzrostowe” na Start: przy wierszu ręcznym (pomiar wpisany w karcie, nie wiersz punktu GH) przycisk
 * „Zapisz jako punkt leczenia GH” otwiera panel pod wierszem. Lekarz wybiera rodzaj wizyty, program, preparat, wpisuje
 * dawkę podawaną (pole puste na starcie) i opcjonalnie IGF-1. Pomiar (wiek, wzrost, masa, wiek kostny) bierze się
 * z wiersza. Zapis idzie wyłącznie przez VildaGhPunkty — te same reguły co punkt wsteczny w monitorze DocPro
 * (sprawdzRodzaj → polaZPodawanej('wsteczny') → punkt(noweId()) → zapisz). Po zapisie z modul: true wiersz ręczny
 * znika (funkcją karty, razem z lustrem w tabeli spożycia), a mostek pokazuje w karcie wiersz punktu GH.
 * Edycja i usuwanie punktu zostają w monitorze DocPro.
 *
 * Decyzje właściciela 2026-10-07: przycisk tylko wtedy, gdy na liście jest już punkt Włączenia leczenia; wiersze
 * punktów GH dostają etykietę „Punkt leczenia GH · rodzaj · poprawki w DocPro”; pole dawki jest puste.
 *
 * Poprawki po recenzji (P-GH-PUNKT-Z-WIERSZA-ZGODNOSC, 2026-10-08, wariant wybrany przez właściciela): panel pokazuje
 * BIEŻĄCY pomiar wiersza — podsumowanie, podpowiedź mg/kg i stan przycisku „Zapisz” odświeżają się przy każdej zmianie
 * wiersza, a zapis odmawia, gdy wiersz różni się od pokazanego (wtedy odświeża panel). Zmiana pacjenta (wczytanie,
 * odtworzenie stanu, „Wyczyść”, inny znacznik pacjenta) zamyka panel i usuwa komunikat „Zapisano…”; „Zapisz dane”
 * bieżącego pacjenta (vilda:patient-loaded, source 'save') zmianą pacjenta nie jest. Znacznik pacjenta: najpierw wspólny
 * dla ramek powłoki sessionStorage (P-GH-PUNKT-Z-WIERSZA-ZNACZNIK, uwaga recenzji do #590).
 *
 * P-GH-WZNOWIENIE część 2 (decyzje właściciela 2026-11-20, W2): rodzaj punktu sprawdza reguła kursów VildaGhPunkty
 * (wersja 4) z WIEKIEM pomiaru wiersza. Radio „Rodzaj wizyty” pokazuje rodzaje możliwe w tym wieku (rodzajeWWieku):
 * po „Zakończeniu leczenia” tylko „Włączenie leczenia” (wznowienie), w środku kursu jak dotąd Kontynuacja; przycisk
 * w wierszu jest nieaktywny w przerwie między kursami, gdzie żaden rodzaj nie przejdzie. Warunek widoczności (punkt
 * Włączenia na liście) i zakaz punktu w zajętym miesiącu — bez zmian.
 *
 * P-GH-DO-KARTY 5a (decyzje właściciela E5 7–8 i 5A 1–12, 2026-12-12/13): punkty leczenia dodaje się i poprawia tylko
 * w Karcie pacjenta. Przycisk „Zapisz jako punkt leczenia GH” jest zawsze nieaktywny (title TEKSTY.tylkoKarta), panel się
 * nie otwiera, a etykieta wiersza punktu nie ma „· poprawki w DocPro”. Stan pomiaru (data-gh-stan, data-gh-powod) czyta
 * przycisk „Dodaj punkt GH w Karcie pacjenta” (vilda_home_growth.js). Kod panelu zostaje do etapu 5b.
 *
 * Funkcje czyste (eksport dla testów): pomiarWiersza, tekstPomiaru, stanPrzycisku, rodzajeWWieku, ostatniPunkt,
 * domyslne, preparatyProgramu, schematPreparatu, poleDawki, etykietaWierszaGh, przygotujPunkt. Warstwa DOM: init (wołana raz
 * po załadowaniu strony). Moduł nie zmienia wzorów ani jednostek, nie pisze do ghTherapyDB i nie dotyka monitora DocPro.
 *
 * Wersja 2 (P-GH-DO-KARTY etap 4a, rata 2 — P-GH-PUNKTY-KARTA): te same reguły udostępnia blok „Punkty leczenia” Karty
 * pacjenta (vilda_gh_punkty_karta.js). Dochodzą eksporty liczba, wiekTekst, wiekMiesPunktu, NAZWY_RODZAJOW, kluczPomiaru,
 * zajetyMiesiac (wyjęte ze stanPrzycisku) i importDoKarty (mostek do karty; zwraca zwłokę w ms). Zachowanie panelu
 * wiersza bez zmian.
 * Style: klasy w vilda_gh_punkt_z_wiersza.css (bez stylów wpisanych w elementy).
 */
(function (w) {
  'use strict';
  if (!w || !w.document) return;
  var d = w.document;

  var RODZAJE = ['start', 'continue', 'end'];
  var NAZWY_RODZAJOW = Object.freeze({ start: 'Włączenie leczenia', continue: 'Kontynuacja leczenia', end: 'Zakończenie leczenia' });
  var TEKSTY = Object.freeze({
    przycisk: '＋ Zapisz jako punkt leczenia GH',
    niekompletny: 'Uzupełnij wiek, wzrost i masę w tym wierszu.',
    // Jeden punkt na wiek w latach i miesiącach (decyzja 4). Brzmienie z konkretnym wiekiem zamiast „w tym miesiącu wieku”
    // (decyzja właściciela 2026-12-11, makieta etapu 4c, WK6 wiersz 3) — ten sam tekst w Karcie i w DocPro.
    zajetyMiesiac: function (wiekM) { return 'W wieku ' + wiekTekstMies(wiekM) + ' pacjent ma już punkt leczenia GH.'; },
    naglowek: 'Nowy punkt leczenia GH z tego pomiaru',
    rodzaj: 'Rodzaj wizyty',
    zajety: { start: 'Jest już punkt Włączenia leczenia.', end: 'Jest już punkt Zakończenia leczenia.' },
    przerwa: 'W tym wieku nie można dodać punktu leczenia GH: to przerwa po „Zakończeniu leczenia”, przed kolejnym „Włączeniem leczenia”.',
    program: 'Program',
    preparat: 'Preparat',
    igf: 'IGF-1 (ng/ml, opcjonalnie)',
    dniIgf: 'Dni od dawki (Ngenla: puste = 4)',
    info: 'Po zapisaniu ten wiersz stanie się wierszem punktu leczenia GH. Poprawki punktu: DocPro → Monitorowanie leczenia GH.',
    anuluj: 'Anuluj',
    zapisz: 'Zapisz punkt leczenia',
    odswiez: 'Nie zapisano: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.',
    bladZapisu: 'Nie zapisano punktu leczenia: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.',
    pomiarZmieniony: 'Pomiar w wierszu się zmienił. Sprawdź dane w panelu i zapisz ponownie.',
    // Droga naprawy uszkodzonych wpisów listy (decyzja właściciela M 9, 2026-12-11): Karta pacjenta w Gabinecie, w otwartej
    // wizycie („Usuń uszkodzony wpis” pod ostrzeżeniem); n — liczba wpisów (go / je). Dawniej: „Naprawa: DocPro → …”.
    // P-GH-DO-KARTY 5a (decyzja E5 3): punkty leczenia dodaje się i poprawia w Karcie pacjenta — przycisk wiersza nieaktywny.
    tylkoKarta: 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.',
    naprawa: function (n) { return ' Usuniesz ' + (Number(n) === 1 ? 'go' : 'je') + ' w Karcie pacjenta w Gabinecie, w otwartej wizycie.'; }
  });

  function domyslneZrodlo(wiek) {
    return 'Program i preparat jak w ostatnim punkcie leczenia (' + wiek + ') — można zmienić.';
  }
  function zapisanoTekst(rodzaj, wiek) {
    return '✓ Zapisano punkt leczenia GH: ' + rodzaj + ', ' + wiek + ' Poprawki: DocPro → Monitorowanie leczenia GH.';
  }

  // ---------- funkcje czyste ----------

  function liczba(x) {
    var s = x == null ? '' : String(x).trim().replace(',', '.');
    if (s === '') return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function fmt(x) {
    return String(x).replace('.', ',');
  }

  function wiekTekst(lata, miesiace) {
    return lata + ' l. ' + miesiace + ' mies.';
  }
  // Wiek w miesiącach (liczba całkowita > 0) jako „13 l. 5 mies.”, jak w liście punktów.
  function wiekTekstMies(wiekM) {
    var m = Math.round(Number(wiekM) || 0);
    return wiekTekst(Math.floor(m / 12), m % 12);
  }

  // Wartości pól wiersza (napisy, jak w polach) → liczby i czy pomiar jest kompletny (wiek > 0, wzrost i masa > 0).
  function pomiarWiersza(v) {
    var x = v || {};
    var lata = liczba(x.lata);
    var mies = liczba(x.miesiace);
    var miesiace = mies == null ? 0 : mies;
    var wzrost = liczba(x.wzrost);
    var masa = liczba(x.masa);
    var kompletny = lata != null && lata >= 0 && miesiace >= 0 && lata * 12 + miesiace > 0
      && wzrost != null && wzrost > 0 && masa != null && masa > 0;
    var pm = {
      lata: lata, miesiace: miesiace, wzrost: wzrost, masa: masa, wiekKostny: liczba(x.wiekKostny),
      kompletny: kompletny, wiekMies: kompletny ? Math.round(lata * 12 + miesiace) : null,
      pusty: lata == null && mies == null && wzrost == null && masa == null,
      surowe: { lata: x.lata, miesiace: x.miesiace, wzrost: x.wzrost, masa: x.masa, wiekKostny: x.wiekKostny }
    };
    if (typeof x.measurementUid === 'string' && x.measurementUid.trim()) pm.measurementUid = x.measurementUid;
    if (typeof x.dateISO === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(x.dateISO)) {
      var midnight = x.dateISO + 'T00:00:00.000Z';
      var t = Date.parse(midnight);
      if (isFinite(t) && new Date(t).toISOString() === midnight) pm.dateISO = x.dateISO;
    }
    return pm;
  }

  // Podsumowanie pomiaru w panelu; brakujące pole jako „—” (niekompletny wiersz blokuje zapis, ale panel go pokazuje).
  function tekstPomiaru(pm) {
    var x = pm || {};
    return 'Wiek ' + (x.lata != null ? wiekTekst(x.lata, x.miesiace) : '—')
      + ' · wzrost ' + (x.wzrost != null ? fmt(x.wzrost) + ' cm' : '—')
      + ' · masa ' + (x.masa != null ? fmt(x.masa) + ' kg' : '—')
      + ' · wiek kostny ' + (x.wiekKostny != null ? fmt(x.wiekKostny) + ' l.' : '—');
  }

  // Ten sam pomiar = te same napisy w polach wiersza (to one idą do zapisu przez polaZPodawanej).
  function kluczPomiaru(pm) {
    if (pm && (pm.dateISO || pm.measurementUid)) return JSON.stringify([pm.surowe, pm.dateISO, pm.measurementUid]);
    return JSON.stringify(pm && pm.surowe ? pm.surowe : null);
  }

  function obiekty(lista) {
    return Array.isArray(lista) ? lista.filter(function (p) { return Object(p) === p; }) : [];
  }

  function wiekMiesPunktu(p) {
    return Math.round((Number(p.ageYears) || 0) * 12 + (Number(p.ageMonths) || 0));
  }

  // Jeden punkt na miesiąc wieku: czy na liście jest już punkt (obiekt) w tym miesiącu wieku (wiekM w miesiącach).
  function zajetyMiesiac(lista, wiekM) {
    return obiekty(lista).some(function (p) { return wiekMiesPunktu(p) === wiekM; });
  }

  // Przycisk w wierszu ręcznym: widoczny tylko przy gotowych modułach i co najmniej jednym punkcie leczenia na liście (5a:
  // także kurs bez „Włączenia leczenia” — pierwszy punkt Kontynuacją, P-GH-PIERWSZA-KONTYNUACJA), nie przy pustym
  // wierszu (karta zawsze ma pusty wiersz do wpisania pomiaru); nieaktywny (z powodem w podpowiedzi), gdy pomiar jest
  // niekompletny albo w tym miesiącu wieku jest już punkt. rodzaje (opcjonalnie, rodzajeWWieku dla wieku wiersza):
  // gdy żaden rodzaj nie przejdzie reguły kursów (przerwa między kursami) — nieaktywny z powodem TEKSTY.przerwa.
  function stanPrzycisku(lista, pomiar, gotowe, rodzaje) {
    var L = obiekty(lista);
    if (!gotowe || !L.length || !pomiar || pomiar.pusty) {
      return { widoczny: false, aktywny: false, powod: null };
    }
    if (!pomiar.kompletny) return { widoczny: true, aktywny: false, powod: TEKSTY.niekompletny };
    if (zajetyMiesiac(L, pomiar.wiekMies)) {
      return { widoczny: true, aktywny: false, powod: TEKSTY.zajetyMiesiac(pomiar.wiekMies) };
    }
    if (rodzaje && !RODZAJE.some(function (t) { return rodzaje[t] && rodzaje[t].ok; })) {
      return { widoczny: true, aktywny: false, powod: TEKSTY.przerwa };
    }
    return { widoczny: true, aktywny: true, powod: null };
  }

  // Rodzaje możliwe w wieku pomiaru wiersza (P-GH-WZNOWIENIE część 2): dla każdego rodzaju wynik reguły kursów
  // VildaGhPunkty.sprawdzRodzaj z tym wiekiem ({ok, komunikat}); domyslny — Kontynuacja, gdy przejdzie (jak dotąd),
  // inaczej Włączenie, inaczej Zakończenie, a gdy nic nie przejdzie — Kontynuacja (zapis pokaże powód). Bez wieku
  // (niekompletny pomiar) — null.
  function rodzajeWWieku(A, lista, pomiar) {
    if (!A || !pomiar || !pomiar.kompletny) return null;
    var s = pomiar.surowe;
    var wiekM = A.wiekMiesZPol(s.lata, s.miesiace);
    var wynik = {};
    RODZAJE.forEach(function (t) {
      var r = A.sprawdzRodzaj(lista, t, { wiekM: wiekM });
      wynik[t] = { ok: !!r.ok, komunikat: r.ok ? null : r.komunikat };
    });
    wynik.domyslny = ['continue', 'start', 'end'].filter(function (t) { return wynik[t].ok; })[0] || 'continue';
    return wynik;
  }

  // Ostatni punkt = najstarszy wiek; przy równym wieku późniejszy na liście.
  function ostatniPunkt(lista) {
    var o = null;
    obiekty(lista).forEach(function (p) { if (!o || wiekMiesPunktu(p) >= wiekMiesPunktu(o)) o = p; });
    return o;
  }

  function programy(dane) {
    return dane && Array.isArray(dane.programy) ? dane.programy : [];
  }

  function preparatyProgramu(dane, kod) {
    var p = programy(dane).filter(function (x) { return x.kod === kod; })[0];
    return p ? p.preparaty.slice() : [];
  }

  // Program i preparat ostatniego punktu, jeśli są w danych; inaczej pierwszy program i jego pierwszy preparat.
  function domyslne(lista, dane) {
    var o = ostatniPunkt(lista);
    var P = programy(dane);
    var program = o && P.some(function (x) { return x.kod === o.program; }) ? o.program : (P[0] ? P[0].kod : '');
    var leki = preparatyProgramu(dane, program);
    var preparat = o && leki.indexOf(o.drug) >= 0 ? o.drug : (leki[0] || '');
    return { program: program, preparat: preparat, punkt: o };
  }

  function schematPreparatu(E, lek) {
    var p = E && typeof E.preparat === 'function' ? E.preparat(lek) : null;
    return p && p.schemat ? p.schemat : 'dobowy';
  }

  // Etykieta i przykład pola dawki — jak w formularzu punktu wstecznego monitora (ghRetroDoseLabelUpdate).
  function poleDawki(schemat) {
    if (schemat === 'tygodniowy') return { etykieta: 'Dawka podawana (mg/tydzień)', przyklad: 'np. 4,9' };
    if (schemat === 'naPodanie') return { etykieta: 'Dawka na podanie, 2× na dobę (mg)', przyklad: 'np. 0,8' };
    return { etykieta: 'Dawka podawana (mg/dobę)', przyklad: 'np. 0,9' };
  }

  function etykietaWierszaGh(punkt) {
    var rodzaj = punkt && NAZWY_RODZAJOW[punkt.type] ? NAZWY_RODZAJOW[punkt.type] : 'punkt';
    return 'Punkt leczenia GH · ' + rodzaj;
  }

  // Punkt z pomiaru wiersza i wyboru w panelu — reguły punktu wstecznego z VildaGhPunkty. Zwraca {ok, punkt} albo
  // {ok:false, komunikat} z tekstem odmowy z API (te same komunikaty co w monitorze).
  function przygotujPunkt(A, lista, pomiar, wybor) {
    var s = pomiar.surowe;
    // P-GH-WZNOWIENIE część 2: reguła kursów z wiekiem pomiaru wiersza (ten sam wiek, który zapisze polaZPodawanej).
    var r = A.sprawdzRodzaj(lista, wybor.typ, { wiekM: A.wiekMiesZPol(s.lata, s.miesiace) });
    if (!r.ok) return { ok: false, komunikat: r.komunikat };
    var wynik = A.polaZPodawanej({
      typ: wybor.typ, lata: s.lata, miesiace: s.miesiace, masa: s.masa, wzrost: s.wzrost, wiekKostny: s.wiekKostny,
      podawana: wybor.podawana, preparat: wybor.preparat || null, program: wybor.program || null,
      igf1: wybor.igf1, dniIgf: wybor.dniIgf
    }, 'wsteczny');
    if (!wynik.ok) return { ok: false, komunikat: wynik.komunikat };
    var punkt = A.punkt(A.noweId(), wynik.pola);
    if (pomiar.dateISO) punkt.dateISO = pomiar.dateISO;
    if (pomiar.measurementUid) punkt.measurementUid = pomiar.measurementUid;
    return { ok: true, punkt: punkt };
  }

  // ---------- warstwa DOM ----------

  // Bramka wersji API: od P-GH-DO-KARTY etap 4a (rata 1) tylko wersja 5 (wersja 4 + reguła zmiany listy, której panel
  // nie woła); inna wersja (plik z pamięci przeglądarki przy niepełnej aktualizacji) — odmowa z prośbą o odświeżenie.
  function api() {
    var A = w.VildaGhPunkty;
    return A && A.wersja === 5 ? A : null;
  }
  function dawkaModul() {
    var E = w.VildaGhDawka;
    return E && typeof E.preparat === 'function' ? E : null;
  }
  function dane() {
    var D = w.VildaGhProgramyDane;
    // Wersje 2 i 3 (P-GH-DO-KARTY etap 2 krok 3) tylko dopisują pola kalkulatora; kod, etykieta i preparaty
    // programu — których używa panel — są te same co w wersji 1. Kolejne wersje danych też tylko dopisują pola.
    return D && typeof D.wersja === 'number' && D.wersja >= 1 ? D : null;
  }
  function gotowe() {
    var A = api();
    return !!(A && dane() && A.gotowe({ dawka: true, kursy: true }).ok);
  }
  function lista() {
    var A = api();
    try { return A ? A.wczytaj() : []; } catch (e) { return []; }
  }

  function el(tag, klasa, tekst) {
    var e = d.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = tekst;
    return e;
  }

  function kontener() {
    return d.getElementById('advMeasurements');
  }
  function wierszGh(r) {
    return !!(r.getAttribute('data-gh-id') || r.getAttribute('data-gh-sync') === 'true');
  }
  function wartosciWiersza(r) {
    var v = function (s) { var e = r.querySelector(s); return e ? e.value : ''; };
    return { lata: v('.adv-age-years'), miesiace: v('.adv-age-months'), wzrost: v('.adv-height'), masa: v('.adv-weight'),
      wiekKostny: v('.adv-bone-age'), dateISO: r.dataset?.measurementDate, measurementUid: r.dataset?.measurementUid };
  }
  function panelWiersza(r) {
    if (otwarty && otwarty.r === r && otwarty.host && wDokumencie(otwarty.p)) return otwarty.p;
    var n = r.nextElementSibling;
    return n && n.classList.contains('gh-z-wiersza-panel') ? n : null;
  }

  function etykieta(r, L) {
    var id = r.getAttribute('data-gh-id');
    var p = obiekty(L).filter(function (x) { return String(x.id) === String(id); })[0];
    var e = r.querySelector('.gh-z-wiersza-etykieta');
    if (!e) {
      e = el('div', 'gh-z-wiersza-etykieta');
      r.insertBefore(e, r.querySelector('.measure-row-top') || r.firstChild);
    }
    var t = etykietaWierszaGh(p || null);
    if (e.textContent !== t) e.textContent = t;
  }

  function przycisk(r, stan) {
    var akcje = r.querySelector('.adv-history-analysis-actions');
    var b = r.querySelector('.gh-z-wiersza-btn');
    if (!stan.widoczny || !akcje) {
      if (b) b.parentNode.removeChild(b);
      return;
    }
    if (!b) {
      b = el('button', 'gh-z-wiersza-btn', TEKSTY.przycisk);
      b.type = 'button';
      b.addEventListener('click', function () { otworz(r); });
      akcje.appendChild(b);
    }
    // P-GH-DO-KARTY 5a: przycisk zawsze nieaktywny (punkt powstaje w Karcie pacjenta); stan pomiaru zostaje w data-gh-stan
    // i data-gh-powod — czyta go „Dodaj punkt GH w Karcie pacjenta” w oknie pomiarów na Starcie (vilda_home_growth.js).
    b.disabled = true;
    b.title = TEKSTY.tylkoKarta;
    var gotowy = stan.aktywny ? 'gotowy' : '';
    if (b.getAttribute('data-gh-stan') !== gotowy) b.setAttribute('data-gh-stan', gotowy);
    var powod = stan.powod || '';
    if (b.getAttribute('data-gh-powod') !== powod) b.setAttribute('data-gh-powod', powod);
  }

  // Znacznik pacjenta karty: najpierw WSPÓLNY dla ramek powłoki sessionStorage.vildaCurrentPatientId, potem pamięć
  // okna. Wczytanie pacjenta w innej ramce zmienia tylko ten wspólny — ukryta ramka Start celowo trzyma swój
  // _vildaCurrentPatientId (vilda_panel_pacjent.js), więc odczyt od pamięci okna nie widziałby zmiany (uwaga recenzji
  // do #590). Pusty bez pacjenta z sejfu.
  function znacznikPacjenta() {
    try { var s = w.sessionStorage.getItem('vildaCurrentPatientId'); if (s) return s; } catch (e) { /* brak */ }
    try { if (typeof w._vildaCurrentPatientId === 'string' && w._vildaCurrentPatientId) return w._vildaCurrentPatientId; } catch (e) { /* brak */ }
    return null;
  }
  function wDokumencie(n) {
    return !!(n && (typeof n.isConnected === 'boolean' ? n.isConnected : d.documentElement.contains(n)));
  }

  // Jedyny otwarty panel: {r, p, pacjent, odswiezPomiar(L), pokazany()}; otworz() zamyka poprzedni.
  var otwarty = null;
  function zamknijPanel() {
    if (otwarty && otwarty.p.parentNode) otwarty.p.parentNode.removeChild(otwarty.p);
    otwarty = null;
  }
  var statusPacjent = null;

  var planowane = false;
  function odswiez() {
    planowane = false;
    var c = kontener();
    if (!c) return;
    var L = lista();
    var ok = gotowe();
    // Inny pacjent niż przy otwarciu panelu albo przy komunikacie „Zapisano…” (zmiana w innej ramce bez zdarzenia).
    var pacjent = znacznikPacjenta();
    if (d.getElementById('ghZWierszaStatus') && pacjent !== statusPacjent) usunStatus();
    if (otwarty && (pacjent !== otwarty.pacjent || !wDokumencie(otwarty.r) || !wDokumencie(otwarty.p) || panelWiersza(otwarty.r) !== otwarty.p)) zamknijPanel();
    Array.prototype.forEach.call(c.querySelectorAll('.measure-row'), function (r) {
      if (wierszGh(r)) {
        etykieta(r, L);
        przycisk(r, { widoczny: false });
        var p = panelWiersza(r);
        if (p) p.parentNode.removeChild(p);
        return;
      }
      var e = r.querySelector('.gh-z-wiersza-etykieta');
      if (e) e.parentNode.removeChild(e);
      var pm = pomiarWiersza(wartosciWiersza(r));
      przycisk(r, panelWiersza(r) ? { widoczny: false } : stanPrzycisku(L, pm, ok, ok ? rodzajeWWieku(api(), L, pm) : null));
    });
    // Panel bez swojego wiersza (wiersz usunięty innym przyciskiem) znika.
    Array.prototype.forEach.call(c.querySelectorAll('.gh-z-wiersza-panel'), function (p) {
      var r = p.previousElementSibling;
      if (!r || !r.classList.contains('measure-row') || wierszGh(r)) p.parentNode.removeChild(p);
    });
    if (otwarty && !wDokumencie(otwarty.p)) otwarty = null;
    if (otwarty) otwarty.odswiezPomiar(L);
  }
  function zaplanuj() {
    if (planowane) return;
    planowane = true;
    (w.requestAnimationFrame || function (f) { return w.setTimeout(f, 16); })(odswiez);
  }

  function status(tekst) {
    var c = kontener();
    if (!c || !c.parentNode) return;
    var s = d.getElementById('ghZWierszaStatus');
    if (!s) {
      s = el('div', 'gh-z-wiersza-status');
      s.id = 'ghZWierszaStatus';
      s.setAttribute('role', 'status');
      c.parentNode.insertBefore(s, c);
    }
    s.textContent = tekst;
    statusPacjent = znacznikPacjenta();
  }
  function usunStatus() {
    var s = d.getElementById('ghZWierszaStatus');
    if (s && s.parentNode) s.parentNode.removeChild(s);
  }

  function pole(etykietaTekstu, kontrolka, klasa) {
    var l = el('label', 'gh-z-wiersza-pole' + (klasa ? ' ' + klasa : ''));
    l.appendChild(el('span', 'gh-z-wiersza-pole-nazwa', etykietaTekstu));
    l.appendChild(kontrolka);
    return l;
  }
  function wypelnij(select, wartosci, etykiety, wybrana) {
    while (select.firstChild) select.removeChild(select.firstChild);
    wartosci.forEach(function (v, i) {
      var o = el('option', null, etykiety ? etykiety[i] : v);
      o.value = v;
      select.appendChild(o);
    });
    if (wybrana != null) select.value = wybrana;
  }

  function otworz(r, host) {
    var A = api();
    var D = dane();
    if (!A || !D || !gotowe()) { status(TEKSTY.odswiez); return; }
    usunStatus();
    zamknijPanel();
    Array.prototype.forEach.call(d.querySelectorAll('.gh-z-wiersza-panel'), function (p) { p.parentNode.removeChild(p); });
    var L = lista();
    var pomiar = pomiarWiersza(wartosciWiersza(r));
    var dom = domyslne(L, D);
    var E = dawkaModul();

    var p = el('div', 'gh-z-wiersza-panel');
    p.id = 'ghZWierszaPanel';
    p.setAttribute('role', 'group');
    p.setAttribute('aria-labelledby', 'ghZWierszaNaglowek');
    var h = el('h4', 'gh-z-wiersza-naglowek', TEKSTY.naglowek);
    h.id = 'ghZWierszaNaglowek';
    p.appendChild(h);
    var pomiarEl = el('p', 'gh-z-wiersza-pomiar', tekstPomiaru(pomiar));
    pomiarEl.id = 'ghZWierszaPomiar';
    pomiarEl.setAttribute('aria-live', 'polite');
    p.appendChild(pomiarEl);

    var fs = el('div', 'gh-z-wiersza-rodzaje');
    fs.setAttribute('role', 'radiogroup');
    fs.setAttribute('aria-labelledby', 'ghZWierszaRodzajNazwa');
    var fsNazwa = el('span', 'gh-z-wiersza-pole-nazwa gh-z-wiersza-rodzaje-nazwa', TEKSTY.rodzaj);
    fsNazwa.id = 'ghZWierszaRodzajNazwa';
    fs.appendChild(fsNazwa);
    var radia = {};
    RODZAJE.forEach(function (t) {
      var lab = el('label', 'gh-z-wiersza-rodzaj');
      var i = el('input');
      i.type = 'radio';
      i.name = 'ghZWierszaRodzaj';
      i.value = t;
      radia[t] = { i: i, lab: lab };
      lab.appendChild(i);
      lab.appendChild(el('span', null, NAZWY_RODZAJOW[t]));
      fs.appendChild(lab);
    });
    p.appendChild(fs);
    // P-GH-WZNOWIENIE część 2: rodzaje możliwe w wieku wiersza (reguła kursów); przy zmianie wieku wiersza
    // odświeżane w odswiezPomiar. Wybór lekarza zostaje, dopóki jest możliwy; inaczej rodzaj domyślny.
    var kluczRodzajow = null;
    function ustawRodzaje(Lb, pm) {
      var rw = rodzajeWWieku(A, Lb, pm);
      var klucz = JSON.stringify(rw);
      if (klucz === kluczRodzajow) return;
      kluczRodzajow = klucz;
      var wybrany = null;
      RODZAJE.forEach(function (t) { if (radia[t].i.checked && !radia[t].i.disabled) wybrany = t; });
      RODZAJE.forEach(function (t) {
        var dostepny = rw ? rw[t].ok : true;
        radia[t].i.disabled = !dostepny;
        if (dostepny || !rw) radia[t].lab.removeAttribute('title');
        else radia[t].lab.title = rw[t].komunikat;
      });
      var cel = wybrany && rw && rw[wybrany].ok ? wybrany : (rw ? rw.domyslny : (wybrany || 'continue'));
      RODZAJE.forEach(function (t) { radia[t].i.checked = t === cel; });
    }

    var prog = el('select');
    prog.id = 'ghZWierszaProgram';
    wypelnij(prog, programy(D).map(function (x) { return x.kod; }), programy(D).map(function (x) { return x.etykieta; }), dom.program);
    var lek = el('select');
    lek.id = 'ghZWierszaPreparat';
    wypelnij(lek, preparatyProgramu(D, dom.program), null, dom.preparat);
    var rzad1 = el('div', 'gh-z-wiersza-rzad gh-z-wiersza-rzad--jedna');
    rzad1.appendChild(pole(TEKSTY.program, prog));
    rzad1.appendChild(pole(TEKSTY.preparat, lek));
    p.appendChild(rzad1);
    if (dom.punkt) {
      p.appendChild(el('p', 'gh-z-wiersza-podpowiedz', domyslneZrodlo(wiekTekst(dom.punkt.ageYears, dom.punkt.ageMonths))));
    }

    var dawka = el('input');
    dawka.id = 'ghZWierszaDawka';
    dawka.type = 'number';
    dawka.min = '0';
    dawka.step = 'any';
    dawka.inputMode = 'decimal';
    var dawkaNazwa = el('span', 'gh-z-wiersza-pole-nazwa');
    var dawkaInfo = el('span', 'gh-z-wiersza-podpowiedz');
    dawkaInfo.id = 'ghZWierszaDawkaInfo';
    dawkaInfo.setAttribute('aria-live', 'polite');
    var dawkaPole = el('label', 'gh-z-wiersza-pole');
    dawkaPole.appendChild(dawkaNazwa);
    dawkaPole.appendChild(dawka);
    dawkaPole.appendChild(dawkaInfo);
    var igf = el('input');
    igf.id = 'ghZWierszaIgf1';
    igf.type = 'number';
    igf.min = '0';
    igf.step = 'any';
    igf.inputMode = 'decimal';
    var dni = el('input');
    dni.id = 'ghZWierszaDniIgf';
    dni.type = 'number';
    dni.min = '0';
    dni.step = '1';
    dni.inputMode = 'numeric';
    var rzad2 = el('div', 'gh-z-wiersza-rzad');
    rzad2.appendChild(dawkaPole);
    var igfKol = el('div', 'gh-z-wiersza-kolumna');
    igfKol.appendChild(pole(TEKSTY.igf, igf));
    igfKol.appendChild(pole(TEKSTY.dniIgf, dni));
    rzad2.appendChild(igfKol);
    p.appendChild(rzad2);

    var schemat = schematPreparatu(E, lek.value);
    function opisDawki() {
      var v = liczba(dawka.value);
      var masa = pomiar.masa != null && pomiar.masa > 0 ? pomiar.masa : null;
      var o = E && v != null && v > 0 && masa ? E.opisPola(lek.value, v, masa, schemat === 'tygodniowy' ? 'tygodniowy' : 'dobowy') : null;
      dawkaInfo.textContent = o ? (o.ostrzezenie ? o.naKg + ' — ' + o.ostrzezenie : o.naKg) : '';
      dawkaInfo.classList.toggle('gh-z-wiersza-podpowiedz--uwaga', !!(o && o.ostrzezenie));
    }
    function etykietaDawki() {
      var f = poleDawki(schemat);
      dawkaNazwa.textContent = f.etykieta;
      dawka.placeholder = f.przyklad;
    }
    etykietaDawki();
    prog.addEventListener('change', function () {
      var leki = preparatyProgramu(D, prog.value);
      wypelnij(lek, leki, null, leki.indexOf(lek.value) >= 0 ? lek.value : leki[0]);
      lek.dispatchEvent(new w.Event('change'));
    });
    lek.addEventListener('change', function () {
      var nowy = schematPreparatu(E, lek.value);
      if (nowy !== schemat) {
        var przed = liczba(dawka.value);
        dawka.value = '';
        var komunikat = E && typeof E.komunikatZmianySchematu === 'function' ? E.komunikatZmianySchematu(schemat, nowy, przed) : '';
        schemat = nowy;
        etykietaDawki();
        dawkaInfo.textContent = komunikat;
        dawkaInfo.classList.toggle('gh-z-wiersza-podpowiedz--uwaga', !!komunikat);
        return;
      }
      opisDawki();
    });
    dawka.addEventListener('input', opisDawki);

    p.appendChild(el('p', 'gh-z-wiersza-info', TEKSTY.info));
    var blad = el('p', 'gh-z-wiersza-blad');
    blad.id = 'ghZWierszaBlad';
    blad.setAttribute('role', 'alert');
    blad.hidden = true;
    p.appendChild(blad);

    var powod = el('p', 'gh-z-wiersza-podpowiedz gh-z-wiersza-podpowiedz--uwaga');
    powod.id = 'ghZWierszaPowod';
    powod.setAttribute('aria-live', 'polite');
    powod.hidden = true;
    p.appendChild(powod);

    var akcje = el('div', 'gh-z-wiersza-akcje');
    var anuluj = el('button', 'gh-z-wiersza-anuluj', TEKSTY.anuluj);
    anuluj.type = 'button';
    anuluj.id = 'ghZWierszaAnuluj';
    var zapisz = el('button', 'gh-z-wiersza-zapisz', TEKSTY.zapisz);
    zapisz.type = 'button';
    zapisz.id = 'ghZWierszaZapisz';
    akcje.appendChild(anuluj);
    akcje.appendChild(zapisz);
    p.appendChild(akcje);

    anuluj.addEventListener('click', function () {
      if (otwarty && otwarty.p === p) zamknijPanel();
      else if (p.parentNode) p.parentNode.removeChild(p);
      zaplanuj();
    });
    zapisz.addEventListener('click', function () {
      var wybrany = p.querySelector('input[name="ghZWierszaRodzaj"]:checked');
      zapiszPunkt(r, p, {
        typ: wybrany ? wybrany.value : 'continue', program: prog.value, preparat: lek.value,
        podawana: dawka.value, igf1: igf.value, dniIgf: dni.value
      });
    });

    // Bieżący pomiar wiersza w panelu: podsumowanie, podpowiedź mg/kg (gdy zmieniła się masa) i stan „Zapisz”.
    // Wołane z odswiez() po każdej zmianie w karcie; panel bez punktu Włączenia na liście się zamyka.
    function odswiezPomiar(Lb) {
      if (!obiekty(Lb).some(function (x) { return x.type === 'start'; })) { zamknijPanel(); zaplanuj(); return; }
      var pm = pomiarWiersza(wartosciWiersza(r));
      if (kluczPomiaru(pm) !== kluczPomiaru(pomiar)) {
        var innaMasa = pm.masa !== pomiar.masa;
        pomiar = pm;
        pomiarEl.textContent = tekstPomiaru(pm);
        if (innaMasa && liczba(dawka.value) != null) opisDawki();
      }
      ustawRodzaje(Lb, pm);
      var stan = stanPrzycisku(Lb, pm, true, rodzajeWWieku(A, Lb, pm));
      var tekst = stan.aktywny ? '' : (stan.powod || TEKSTY.niekompletny);
      zapisz.disabled = !stan.aktywny;
      // Tylko przy zmianie: panel leży w #advMeasurements, a każdy zapis tekstu to mutacja dla obserwatora karty,
      // który znów woła odswiez() — bez tego warunku nieaktywny „Zapisz” odświeżałby panel w każdej klatce.
      if (powod.textContent !== tekst) powod.textContent = tekst;
      if (powod.hidden !== stan.aktywny) powod.hidden = stan.aktywny;
    }

    if (host) host.appendChild(p);
    else r.parentNode.insertBefore(p, r.nextSibling);
    przycisk(r, { widoczny: false });
    otwarty = { r: r, p: p, host: host || null, pacjent: znacznikPacjenta(), odswiezPomiar: odswiezPomiar, pokazany: function () { return pomiar; } };
    odswiezPomiar(L);
    dawka.focus();
  }

  function pokazBlad(p, tekst) {
    var b = p.querySelector('.gh-z-wiersza-blad');
    if (!b) return;
    b.textContent = tekst;
    b.hidden = !tekst;
  }

  // Import punktów do karty po zapisie; w oknie blokady mostka (__vildaSuppressGhAdvancedImportUntil) — po jego końcu.
  // Zwraca zwłokę importu w ms (blok Karty czeka na nią przed zapisem wizyty) albo null, gdy mostka nie ma.
  function importDoKarty() {
    var f = w.importTherapyPointsToAdvancedGrowth;
    if (typeof f !== 'function') return null;
    var koniec = Number(w.__vildaSuppressGhAdvancedImportUntil || 0);
    var zwloka = koniec > Date.now() ? koniec - Date.now() + 60 : 0;
    w.setTimeout(function () { try { f(); } catch (e) { /* mostek sam zapisuje dziennik */ } }, zwloka);
    return zwloka;
  }

  function zapiszPunkt(r, p, wybor) {
    var A = api();
    if (!A || !gotowe()) { pokazBlad(p, TEKSTY.odswiez); return; }
    var L = A.wczytaj();
    var uszk = A.uszkodzone(L).length;
    if (uszk) { pokazBlad(p, A.komunikatyUszkodzonych(uszk).tresc + TEKSTY.naprawa(uszk)); return; }
    var pomiar = pomiarWiersza(wartosciWiersza(r));
    // Zapis = pomiar pokazany w panelu. Wiersz zmieniony bez zdarzenia (albo w tej samej klatce co klik): odśwież
    // panel i poproś o ponowny zapis, zamiast zapisać wartości, których lekarz nie widział.
    if (otwarty && otwarty.p === p && kluczPomiaru(pomiar) !== kluczPomiaru(otwarty.pokazany())) {
      otwarty.odswiezPomiar(L);
      pokazBlad(p, TEKSTY.pomiarZmieniony);
      return;
    }
    var stan = stanPrzycisku(L, pomiar, true, rodzajeWWieku(A, L, pomiar));
    if (!stan.aktywny) { pokazBlad(p, stan.powod || TEKSTY.niekompletny); return; }
    var wynik = przygotujPunkt(A, L, pomiar, wybor);
    if (!wynik.ok) { pokazBlad(p, wynik.komunikat); return; }
    var nowaLista = L.concat([wynik.punkt]);
    var z = A.zapisz(nowaLista);
    if (!z.modul) {
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      pokazBlad(p, TEKSTY.bladZapisu);
      return;
    }
    if (otwarty && otwarty.p === p) zamknijPanel();
    else if (p.parentNode) p.parentNode.removeChild(p);
    if (typeof w.vildaHandleAdvancedMeasurementRowRemove === 'function') {
      // Odtworzony wiersz może jeszcze nie mieć identyfikatora swojego lustra
      // w Spożyciu. Natywne parowanie respektuje niezależnie zapisane historie.
      // Bez niego usunięcie źródła odtwarza ręczny pomiar z pozostawionego lustra.
      if (!r.dataset.advIntakeSyncId && typeof w.vildaEnsureAdvancedIntakePairing === 'function') {
        w.vildaEnsureAdvancedIntakePairing();
      }
      w.vildaHandleAdvancedMeasurementRowRemove(r);
    } else if (r.parentNode) r.parentNode.removeChild(r);
    importDoKarty();
    status(zapisanoTekst(NAZWY_RODZAJOW[wynik.punkt.type], wiekTekst(wynik.punkt.ageYears, wynik.punkt.ageMonths)));
    zaplanuj();
  }

  var zainicjowano = false;
  function init() {
    if (zainicjowano) return;
    var c = kontener();
    if (!c) return;
    zainicjowano = true;
    try {
      new w.MutationObserver(zaplanuj).observe(c, { childList: true, attributes: true, attributeFilter: ['data-gh-id', 'data-gh-sync'], subtree: true });
    } catch (e) { /* bez obserwatora odświeżają zdarzenia niżej */ }
    c.addEventListener('input', zaplanuj);
    c.addEventListener('change', zaplanuj);
    d.addEventListener('vilda:therapy-points-changed', zaplanuj);
    // Wczytanie pacjenta, odtworzenie stanu karty (także przez powłokę po zmianie pacjenta w innej ramce) i
    // „Wyczyść”: panel i komunikat „Zapisano…” dotyczyły poprzedniego pacjenta.
    var zmianaPacjenta = function () { usunStatus(); zamknijPanel(); zaplanuj(); };
    ['vilda:state-restored', 'vilda:persist-restored'].forEach(function (n) { d.addEventListener(n, zmianaPacjenta); });
    w.addEventListener('vilda:user-state-cleared', zmianaPacjenta);
    d.addEventListener('vilda:patient-loaded', function (e) {
      var det = e && e.detail;
      if (det && det.source === 'save') {
        // „Zapisz dane” bieżącego pacjenta (także pierwszy zapis: znacznik pusty → id) to ten sam pacjent: panel
        // i komunikat zostają, a zapamiętany znacznik przechodzi na nowy, żeby kontrola w odswiez() go nie zamknęła.
        var z = det.patientId ? String(det.patientId) : znacznikPacjenta();
        if (otwarty) otwarty.pacjent = z;
        statusPacjent = z;
        return;
      }
      zmianaPacjenta();
    });
    zaplanuj();
  }

  w.VildaGhPunktZWiersza = Object.freeze({
    wersja: 2,
    TEKSTY: TEKSTY,
    NAZWY_RODZAJOW: NAZWY_RODZAJOW,
    liczba: liczba,
    wiekTekst: wiekTekst,
    wiekMiesPunktu: wiekMiesPunktu,
    kluczPomiaru: kluczPomiaru,
    zajetyMiesiac: zajetyMiesiac,
    importDoKarty: importDoKarty,
    pomiarWiersza: pomiarWiersza,
    tekstPomiaru: tekstPomiaru,
    stanPrzycisku: stanPrzycisku,
    rodzajeWWieku: rodzajeWWieku,
    ostatniPunkt: ostatniPunkt,
    domyslne: domyslne,
    preparatyProgramu: preparatyProgramu,
    schematPreparatu: schematPreparatu,
    poleDawki: poleDawki,
    etykietaWierszaGh: etykietaWierszaGh,
    przygotujPunkt: przygotujPunkt,
    init: init,
    odswiez: odswiez,
    // Presentation portal for the opt-in home workspace. The canonical row,
    // its fresh shown-value check, dose handling and VildaGhPunkty save actor
    // remain the same as in the inline panel.
    otworzDlaWiersza: function (r, host) {
      var c = kontener();
      if (w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true || !gotowe() || !c || !r || !c.contains(r)
        || !r.classList.contains('measure-row') || wierszGh(r) || !host || host.ownerDocument !== d
        || !wDokumencie(host) || !host.closest('dialog[open]') || r.contains(host)) return false;
      var stan = stanPrzycisku(lista(), pomiarWiersza(wartosciWiersza(r)), true);
      if (!stan.widoczny || !stan.aktywny) return false;
      otworz(r, host);
      return !!(otwarty && otwarty.r === r && otwarty.host === host);
    },
    zamknijDlaKontenera: function (host) {
      if (otwarty && otwarty.host === host) { zamknijPanel(); zaplanuj(); }
    }
  });

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(typeof window !== 'undefined' ? window : null);
