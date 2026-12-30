/* vilda_dob_age.js — pole „Data urodzenia” w formularzu głównym (index.html, docpro.html).
 * Na kalkulator-klirens.html samo API dla kolektora: bez pola daty mount() niczego nie montuje.
 *
 * DOB-AGE-1 (decyzja właściciela 2026-09-13). Lekarz wpisuje datę urodzenia raz, a wiek
 * w latach i miesiącach wypełnia się sam — przy tej wizycie i przy każdej następnej,
 * licząc UKOŃCZONE pełne miesiące. Bez daty formularz działa dokładnie tak jak dotąd.
 *
 * DLACZEGO TAK, A NIE PRZEZ NOWY „KANONICZNY WIEK”
 *   `#age` i `#ageMonths` czyta 34 pliki aplikacji, a wzorzec `lata + miesiące/12` jest
 *   w nich przepisany dziesiątki razy (getAgeDecimal, getUserBasics, _getUserBasics,
 *   getGrowthDataSourceAgeYears i po kopii w niemal każdym module). Te dwa pola SĄ
 *   kontraktem. Data urodzenia jest więc METODĄ WPISU, która je wypełnia — nie ich
 *   zamiennikiem. Dzięki temu żaden moduł liczący nie wymaga zmiany.
 *
 * GNIAZDO W REKORDZIE JUŻ ISTNIEJE
 *   Sejf i Karta Pacjenta od dawna obsługują `payload.user.dobISO` (sanitizeDobISO,
 *   calcAgeFromDOB, resolvePatientAge, edytor DOB w karcie). Brakowało wyłącznie pola
 *   w formularzu głównym i jednej linii w kolektorze — ten moduł domyka pierwszą część.
 *
 * DOBA LOKALNA
 *   Wiek liczymy na dzień LOKALNY, nie UTC. `new Date().toISOString()` oddaje dzień
 *   w strefie UTC, więc w Polsce między północą a 1:00/2:00 dziecko w dniu swoich
 *   urodzin miałoby wiek o miesiąc niższy. Patrz tests/unit/lokalna-doba.test.mjs.
 *
 * WIEK W TYGODNIACH (DOB-AGE-2, rata 2)
 *   Poniżej 3. miesiąca życia „1 miesiąc" to zły opis sześciotygodniowego niemowlęcia,
 *   więc pojawia się wtedy pole „Wiek (ukończone tygodnie)". Z datą urodzenia liczy je
 *   kalendarz (pole tylko do odczytu); bez daty lekarz wpisuje tygodnie sam, a miesiące
 *   wyliczają się z nich i stają się polami pochodnymi.
 *
 *   Tygodnie są OSOBNYM, TRWAŁYM polem rekordu (`user.ageWeeks`) obok miesięcy — decyzja
 *   właściciela. Gdyby żyły tylko jako miesiące, precyzja ginęłaby przy pierwszym
 *   przeliczeniu (6 tygodni → 1 mies. → 4 tygodnie).
 *
 *   Przeliczenie tygodni na miesiące jest PRZYBLIŻENIEM (miesiąc = 30,4375 dnia), bo
 *   „tydzień → miesiąc" nie jest funkcją: dziecko w 8. tygodniu życia ma 1 albo 2 pełne
 *   miesiące zależnie od długości miesięcy, przez które przeszło. Z datą urodzenia nic
 *   nie jest przybliżane — oba wyniki liczy ten sam kalendarz. To kolejny powód, by
 *   wpisywać datę zamiast tygodni.
 *
 * DOKŁADNY WIEK DLA SIATEK CENTYLOWYCH (DOB-AGE-4)
 *   `readExactAge()` oddaje wiek w miesiącach UŁAMKOWYCH — w tej samej skali, w której
 *   indeksowane są tablice WHO (miesiąc = 30,4375 dnia). Czyta je `getChildLMS` w app.js,
 *   żeby poniżej 36 mies. interpolować między wierszami zamiast czytać wiersz ukończonego
 *   miesiąca. Powód jest kliniczny: dziecko w 29. dobie życia, leżące DOKŁADNIE na medianie
 *   WHO, było oceniane wierszem urodzeniowym i wychodziło na 99. centylu (z = +2,44 dla
 *   długości chłopców). Błąd jest jednostronny — zawsze zawyża — i znika dopiero około
 *   pierwszych urodzin.
 *
 *   Zwracamy też `totalMonths`, czyli wiek w pełnych miesiącach wyliczony przez TEN moduł.
 *   Odbiorca ma obowiązek sprawdzić, że zgadza się z wiekiem, który sam trzyma. Bez tego
 *   „Nowy pomiar" i rekordy historyczne dostałyby dzisiejszy wiek dziecka doklejony do
 *   pomiaru sprzed roku. Niezgodność = brak uściślenia, czyli zachowanie jak dotąd.
 *
 *   Uściślamy WYŁĄCZNIE z daty urodzenia, nigdy z ręcznie wpisanych tygodni. Tygodnie
 *   niosą przedział („ukończone 4 tygodnie" to doba 28–34), więc trzeba by zgadywać punkt
 *   w środku przedziału i wprowadzać własne obciążenie. Data urodzenia nie wymaga
 *   zgadywania niczego.
 *
 * ODTWORZONY ZAPIS (P-ODTWORZ-WIEK, zgłoszenie właściciela 2026-10-08)
 *   „Odtwórz zapis" pokazuje wizytę taką, jaka była — z wiekiem z dnia POMIARU, nie z dzisiaj.
 *   Pacjent zapisany w wieku 16 lat 10 mies. i odtworzony miesiąc później dostawał tu wiek
 *   16 lat 11 mies., więc centyle formularza liczyły się dla starego wzrostu i masy w nowym
 *   wieku, a Karta Pacjenta tego samego pacjenta pokazywała co innego. Reguła jest ta sama,
 *   co w Karcie (Rata B, P3, decyzja właściciela): wzrost i masę znamy wyłącznie z chwili
 *   pomiaru, więc jedyny uczciwy wiek to wiek z tamtej chwili. Data urodzenia podpowiada wiek
 *   dopiero przy KOLEJNYM pomiarze („Nowy pomiar").
 *
 *   O trybie decyduje wybór, który aplikacja i tak trzyma w sesji (`vildaLoadChoiceV1` =
 *   'restore'): przetrwa F5 i przejście na DocPro, a nowe wczytanie pacjenta, „Nowy pomiar"
 *   i „Wyczyść" go zdejmują. Tryb trwa, dopóki masa i wzrost w formularzu są takie jak
 *   w rekordzie — nowe wartości to nowy pomiar i wiek na dziś. Wiek pomiaru: zapisany wiek
 *   rekordu; bez niego wiek z daty urodzenia na dobę pomiaru (`user.measuredAtISO`, inaczej
 *   `timestampISO`). Dokładny wiek i tygodnie liczymy na tę dobę tylko wtedy, gdy zgadza się
 *   ona z zapisanym wiekiem — inaczej nie zgadujemy i siatki wracają do wiersza ukończonego
 *   miesiąca.
 *
 *   Doba pomiaru musi przeżyć ponowny zapis: kolektor zawsze daje świeży `timestampISO`.
 *   Dlatego `readMeasuredAtISO()` oddaje kolektorowi datę pomiaru do zapisu w rekordzie, ale
 *   TYLKO pewną — z rekordu, dzień zapisu potwierdzony datą urodzenia albo dzisiejszą wizytę
 *   z wiekiem liczonym z daty urodzenia. Wiek wpisany ręcznie daty nie dostaje.
 *
 * CZEGO TU NIE MA
 *   Zapisu daty do `sharedUserData` — data urodzenia jest daną identyfikującą, a wspólny
 *   stan stron leży w niezaszyfrowanym magazynie przeglądarki. Między stronami wędruje
 *   sam wiek.
 */
(function (w) {
  'use strict';

  var VERSION = '10';

  /* Pola formularza. `dobInput` to jedyne nowe; reszta istnieje od zawsze. */
  var ID = {
    dob: 'dobInput',
    note: 'dobNote',
    error: 'dobError',
    clear: 'dobClear',
    years: 'age',
    months: 'ageMonths',
    weeks: 'ageWeeks',
    weeksRow: 'ageWeeksRow',
    weeksNote: 'ageWeeksNote',
    weeksError: 'ageWeeksError'
  };

  var KLASA_AUTO = 'vild-age-auto';

  /* Okno wieku, w którym miesiąc jest złą jednostką. 3 miesiące to ok. 13 tygodni,
     więc tyle wynosi górna granica pola; wyżej lekarz podaje wiek w miesiącach. */
  var MIES_PROG_TYGODNI = 3;
  var TYGODNI_MAX = 13;
  var DNI_W_MIESIACU = 30.4375;

  var KOMUNIKAT = {
    format: 'Nie rozpoznano daty. Podaj dzień, miesiąc i czterocyfrowy rok, np. 20-08-2019.',
    year: 'Rok poza zakresem 1900–2999.',
    calendar: 'Taki dzień nie istnieje w kalendarzu.',
    future: 'Data urodzenia nie może być z przyszłości.'
  };

  var KOMUNIKAT_TYGODNI = {
    format: 'Podaj ukończone tygodnie jako liczbę całkowitą.',
    range: 'Tygodnie podaje się do 13. tygodnia życia. Powyżej wpisz wiek w miesiącach.'
  };

  /* ---------------------------------------------------------------- parsowanie */

  /* Separator może być inny przy każdej liczbie („11.04/2025”), może go nie być wcale
     („20082025”), a wklejona data w zapisie ISO też ma działać. Rok zawsze czterocyfrowy:
     przy dwóch cyfrach nie da się odróżnić 1925 od 2025, a zła setka to zła siatka. */
  var RE_ISO = /^(\d{4})\s*[-./, ]\s*(\d{1,2})\s*[-./, ]\s*(\d{1,2})$/;
  var RE_DMY = /^(\d{1,2})\s*[-./, ]\s*(\d{1,2})\s*[-./, ]\s*(\d{4})$/;
  var RE_ZWARTA = /^(\d{2})(\d{2})(\d{4})$/;

  function dwuCyfry(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function doISO(rok, miesiac, dzien) {
    return rok + '-' + dwuCyfry(miesiac) + '-' + dwuCyfry(dzien);
  }

  /* Dzisiejsza doba LOKALNA jako Date o północy — punkt odniesienia dla wieku. */
  function dzisLokalnie(teraz) {
    var t = teraz instanceof Date && !isNaN(teraz.getTime()) ? teraz : new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }

  /* Zwraca {status, iso}. Status inny niż 'ok' ma gotowy komunikat w KOMUNIKAT. */
  function parseDobInput(surowe, teraz) {
    var tekst = String(surowe == null ? '' : surowe).trim();
    if (tekst === '') return { status: 'empty', iso: null };

    var rok;
    var miesiac;
    var dzien;
    var trafienie = tekst.match(RE_ISO);

    if (trafienie) {
      rok = +trafienie[1];
      miesiac = +trafienie[2];
      dzien = +trafienie[3];
    } else if ((trafienie = tekst.match(RE_DMY))) {
      dzien = +trafienie[1];
      miesiac = +trafienie[2];
      rok = +trafienie[3];
    } else if ((trafienie = tekst.match(RE_ZWARTA))) {
      dzien = +trafienie[1];
      miesiac = +trafienie[2];
      rok = +trafienie[3];
    } else {
      return { status: 'format', iso: null };
    }

    if (rok < 1900 || rok > 2999) return { status: 'year', iso: null };

    /* Data budowana LOKALNIE, żeby porównanie z dzisiejszą dobą było w tej samej strefie. */
    var proba = new Date(rok, miesiac - 1, dzien);
    if (proba.getFullYear() !== rok || proba.getMonth() !== miesiac - 1 || proba.getDate() !== dzien) {
      return { status: 'calendar', iso: null };
    }
    if (proba.getTime() > dzisLokalnie(teraz).getTime()) return { status: 'future', iso: null };

    return { status: 'ok', iso: doISO(rok, miesiac, dzien) };
  }

  function formatDobDisplay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso == null ? '' : iso).trim());
    return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }

  /* ------------------------------------------------------------------- wiek */

  /* Ukończone pełne miesiące, z pożyczką dnia miesiąca — ta sama reguła, co
     calcAgeFromDOB w sejfie, żeby formularz i kartoteka nigdy nie podały dwóch
     różnych wieków dla tego samego dziecka. */
  function ageFromDobISO(iso, naDzien) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso == null ? '' : iso).trim());
    if (!m) return null;

    var urodziny = new Date(+m[1], +m[2] - 1, +m[3]);
    var dzis = naDzien instanceof Date ? dzisLokalnie(naDzien) : dzisLokalnie(null);
    if (dzis.getTime() < urodziny.getTime()) return null;

    var lata = dzis.getFullYear() - urodziny.getFullYear();
    var miesiace = dzis.getMonth() - urodziny.getMonth();
    if (dzis.getDate() - urodziny.getDate() < 0) miesiace -= 1;
    if (miesiace < 0) {
      lata -= 1;
      miesiace += 12;
    }

    var dni = Math.round((dzis.getTime() - urodziny.getTime()) / 86400000);
    return {
      years: lata,
      ageMonths: miesiace,
      totalMonths: lata * 12 + miesiace,
      days: dni,
      weeks: Math.floor(dni / 7)
    };
  }

  function opisWieku(wiek) {
    if (!wiek) return '';
    var lata = wiek.years === 1 ? 'rok' : odmiana(wiek.years, 'lata', 'lat');
    return wiek.years + ' ' + lata + ' ' + wiek.ageMonths + ' mies.';
  }

  /* P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela A, 2026-12-07): wiek w nagłówku
     telefonu. Od 2 lat „13 l.", poniżej 2 lat „18 mies.", poniżej miesiąca
     „3 tyg.", w pierwszym tygodniu „5 dni". Tylko prezentacja; obliczenia
     wieku i wyniki się nie zmieniają. */
  function opisWiekuKrotki(wiek) {
    if (!wiek) return '';
    if (wiek.totalMonths >= 24) return wiek.years + ' l.';
    if (wiek.totalMonths >= 1) return wiek.totalMonths + ' mies.';
    if (wiek.weeks >= 1) return wiek.weeks + ' tyg.';
    return wiek.days === 1 ? '1 dzień' : wiek.days + ' dni';
  }

  /* Wiek w kartach i okienkach: „12 lat 8 mies.", „5 mies.", „3 tygodnie";
     od 18 lat same lata — jak na liście pacjentów na Starcie. */
  function opisWiekuEtykieta(wiek) {
    if (!wiek) return '';
    if (wiek.totalMonths < 1) return opisTygodni(wiek.weeks);
    if (!wiek.years) return wiek.totalMonths + ' mies.';
    var lata = wiek.years === 1 ? 'rok' : odmiana(wiek.years, 'lata', 'lat');
    return wiek.years + ' ' + lata + (wiek.years < 18 && wiek.ageMonths ? ' ' + wiek.ageMonths + ' mies.' : '');
  }

  /* Opis wieku kończy się skrótem „mies.", więc druga kropka dawała „mies..". */
  function zdanie(tekst) {
    return /\.$/.test(tekst) ? tekst : tekst + '.';
  }

  function odmiana(n, mnoga, dopelniacz) {
    var ostatnia = n % 10;
    var dwie = n % 100;
    if (ostatnia >= 2 && ostatnia <= 4 && !(dwie >= 12 && dwie <= 14)) return mnoga;
    return dopelniacz;
  }

  function opisTygodni(tygodnie) {
    if (tygodnie === 1) return '1 tydzień';
    return tygodnie + ' ' + odmiana(tygodnie, 'tygodnie', 'tygodni');
  }

  /* ---------------------------------------------------------------- tygodnie */

  /* Czy wiek mieści się w oknie, w którym miesiąc jest złą jednostką. */
  function weeksApplicable(pelneMiesiace) {
    if (pelneMiesiace === '' || pelneMiesiace === null || pelneMiesiace === undefined) return false;
    var m = Number(pelneMiesiace);
    return Number.isFinite(m) && m >= 0 && m < MIES_PROG_TYGODNI;
  }

  /* Ukończone tygodnie → ukończone miesiące. PRZYBLIŻENIE (miesiąc = 30,4375 dnia):
     „tydzień → miesiąc" nie jest funkcją, bo ten sam 8. tydzień życia daje 1 albo
     2 pełne miesiące zależnie od długości miesięcy, przez które dziecko przeszło.
     Używane WYŁĄCZNIE przy ręcznym wpisie tygodni; z datą urodzenia oba wyniki
     liczy kalendarz i nic nie jest przybliżane.
     Tabela: 0–4 tyg. → 0 mies., 5–8 → 1, 9–13 → 2. */
  function monthsFromWeeks(tygodnie) {
    if (tygodnie === '' || tygodnie === null || tygodnie === undefined) return null;
    var t = Number(tygodnie);
    if (!Number.isFinite(t) || t < 0) return null;
    return Math.floor((Math.floor(t) * 7) / DNI_W_MIESIACU);
  }

  /* Doby życia → miesiące UŁAMKOWE w skali tablic WHO (miesiąc = 30,4375 dnia).
     To jest ta sama skala, w której indeksowane są LMS_INFANT_*: wiersz `m` odpowiada
     dobie m × 30,4375. Dlatego dzielimy przez długość miesiąca, a nie liczymy miesięcy
     kalendarzowych — inaczej interpolacja trafiałaby obok własnej siatki. */
  function exactMonthsFromDays(dni) {
    if (dni === '' || dni === null || dni === undefined) return null;
    var d = Number(dni);
    if (!Number.isFinite(d) || d < 0) return null;
    return d / DNI_W_MIESIACU;
  }

  /* Zwraca {status, weeks}: 'empty', 'format', 'range' albo 'ok'. */
  function parseWeeksInput(surowe) {
    var tekst = String(surowe == null ? '' : surowe).trim().replace(',', '.');
    if (tekst === '') return { status: 'empty', weeks: null };
    if (!/^\d{1,3}$/.test(tekst)) return { status: 'format', weeks: null };
    var t = parseInt(tekst, 10);
    if (!Number.isFinite(t) || t < 0 || t > TYGODNI_MAX) return { status: 'range', weeks: null };
    return { status: 'ok', weeks: t };
  }

  /* -------------------------------------------------------------------- DOM */

  function dok() {
    return w && w.document ? w.document : null;
  }

  function pole(id) {
    var d = dok();
    return d ? d.getElementById(id) : null;
  }

  /* Wartość ustawiona z kodu nie wywołuje `oninput`, a na nim stoi przeliczanie
     całej strony — dlatego zdarzenie wysyłamy ręcznie. */
  function ustawZPowiadomieniem(el, wartosc) {
    if (!el) return;
    var nowa = wartosc == null ? '' : String(wartosc);
    if (el.value === nowa) return;
    el.value = nowa;
    try {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {
      zgloc('dispatch', e);
    }
  }

  function zablokujWiek(zablokowac) {
    [pole(ID.years), pole(ID.months)].forEach(function (el) {
      if (!el) return;
      try {
        el.readOnly = !!zablokowac;
      } catch (e) {
        zgloc('readOnly', e);
      }
      if (el.classList) el.classList.toggle(KLASA_AUTO, !!zablokowac);
    });
  }

  function pokaz(el, tekst) {
    if (!el) return;
    var jest = !!(tekst && String(tekst).trim());
    el.textContent = jest ? tekst : '';
    el.hidden = !jest;
  }

  function zgloc(krok, blad) {
    try {
      if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
        globalThis.vildaLogSwallowedCatch('vilda_dob_age.js', blad, { step: krok });
      }
    } catch (e) {
      /* logowanie nie może wywrócić formularza */
    }
  }

  /* Czy data pochodzi z wczytanego rekordu — wtedy pole jest tylko do odczytu,
     a poprawka idzie przez „Edytuj” w Karcie Pacjenta (tak jak płeć, którą
     restoreLoadedState blokuje po wczytaniu pacjenta). */
  function zRekordu(el) {
    return !!(el && el.dataset && el.dataset.dobSource === 'record');
  }

  /* Wiersz tygodni: pokazujemy go tylko w oknie < 3 mies., żeby nie zaśmiecać
     formularza starszym dzieciom. Bez daty urodzenia punktem odniesienia jest to,
     co lekarz wpisał w latach i miesiącach. */
  function pokazWierszTygodni(widoczny) {
    var wiersz = pole(ID.weeksRow);
    if (wiersz) wiersz.hidden = !widoczny;
  }

  function zablokujTygodnie(zablokowac) {
    var el = pole(ID.weeks);
    if (!el) return;
    try {
      el.readOnly = !!zablokowac;
    } catch (e) {
      zgloc('weeks-readOnly', e);
    }
    if (el.classList) el.classList.toggle(KLASA_AUTO, !!zablokowac);
  }

  function liczbaZPola(id) {
    var el = pole(id);
    if (!el) return null;
    var tekst = String(el.value == null ? '' : el.value).trim();
    if (tekst === '') return null;
    var n = parseInt(tekst, 10);
    return Number.isFinite(n) ? n : null;
  }

  /* Ile pełnych miesięcy ma dziecko wg pól wieku (bez daty urodzenia). */
  function miesiaceZPolWieku() {
    var lata = liczbaZPola(ID.years);
    if (lata === null || lata !== 0) return lata === null ? null : lata * 12;
    var mies = liczbaZPola(ID.months);
    return mies === null ? 0 : mies;
  }

  /* Stan wiersza tygodni, gdy daty urodzenia NIE MA. Tygodnie są wtedy wpisywane
     ręcznie i to one wyliczają miesiące — pola lat i miesięcy stają się pochodne. */
  function odswiezTygodnieRecznie() {
    var pow = pole(ID.weeks);
    var notka = pole(ID.weeksNote);
    var blad = pole(ID.weeksError);
    if (!pow) return null;

    zablokujTygodnie(false);
    var wynik = parseWeeksInput(pow.value);

    if (wynik.status !== 'ok') {
      pokaz(notka, '');
      pokaz(blad, wynik.status === 'empty' ? '' : (KOMUNIKAT_TYGODNI[wynik.status] || KOMUNIKAT_TYGODNI.format));
      var mies = miesiaceZPolWieku();
      pokazWierszTygodni(wynik.status !== 'empty' || weeksApplicable(mies));
      zablokujWiek(false);
      return wynik;
    }

    var pochodneMiesiace = monthsFromWeeks(wynik.weeks);
    ustawZPowiadomieniem(pole(ID.years), 0);
    ustawZPowiadomieniem(pole(ID.months), pochodneMiesiace);
    zablokujWiek(true);
    pokazWierszTygodni(true);
    pokaz(blad, '');
    pokaz(notka, opisTygodni(wynik.weeks) + ' życia — wiek w miesiącach wyliczono z tygodni ('
      + pochodneMiesiace + ' mies., przybliżenie). Dokładniej: wpisz datę urodzenia.');
    return wynik;
  }

  /* --------------------------------------------------------- odtworzony zapis */

  /* Wybór z okna „Co chcesz zrobić?", który aplikacja trzyma w sesji karty. Tylko go czytamy. */
  var KLUCZ_WYBORU = 'vildaLoadChoiceV1';

  function trybOdtworzenia() {
    try {
      var s = w.sessionStorage;
      return !!(s && typeof s.getItem === 'function' && s.getItem(KLUCZ_WYBORU) === 'restore');
    } catch (e) {
      zgloc('tryb-odtworzenia', e);
      return false;
    }
  }

  /* P-ODTWORZ-WIEK-2 (R1/G4). „Wizyta zapisana w tej karcie": znacznik ustawia kolektor po
     udanym zapisie (`saveUserData`), a zdejmuje każde nowe wczytanie pacjenta i „Wyczyść".
     Po „Nowym pomiarze" wybór zostaje 'new', więc bez znacznika zapisana właśnie wizyta po
     północy liczyła się już w wieku z nowego dnia, wskaźnik zapisu pokazywał „Niezapisane
     zmiany", a ponowny zapis stemplował datę następnego dnia. */
  var KLUCZ_ZAPISU = 'vildaDobAgeZapisV1';

  function wizytaZapisana() {
    try {
      var s = w.sessionStorage;
      return !!(s && typeof s.getItem === 'function' && s.getItem(KLUCZ_ZAPISU) === '1');
    } catch (e) {
      zgloc('wizyta-zapisana', e);
      return false;
    }
  }

  function zdejmijZnacznikZapisu() {
    try {
      var s = w.sessionStorage;
      if (s && typeof s.removeItem === 'function') s.removeItem(KLUCZ_ZAPISU);
    } catch (e) {
      zgloc('znacznik-zapisu', e);
    }
  }

  /* Tryb pomiaru: formularz może pokazywać ZAPISANĄ wizytę — odtworzoną albo zapisaną w tej
     karcie. Czy rzeczywiście ją pokazuje, rozstrzyga dopiero porównanie masy i wzrostu. */
  function trybPomiaru() {
    return trybOdtworzenia() || wizytaZapisana();
  }

  function rekordWczytany() {
    try {
      var r = w.lastLoadedData;
      return r && typeof r === 'object' ? r : null;
    } catch (e) {
      zgloc('rekord-wczytany', e);
      return null;
    }
  }

  function calkowitaNieujemna(v) {
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
    var n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  /* Doba pomiaru zapisanego rekordu: {doba (lokalna północ), zMiary} albo null. Najpierw
     `user.measuredAtISO` — data pomiaru, bez godziny (pisze ją Karta Pacjenta, a od P-ODTWORZ-WIEK
     także ponowny zapis odtworzonej wizyty) — potem `timestampISO`, chwila zapisu z formularza
     głównego. Datę bez godziny czytamy wprost z zapisu: new Date('2026-06-17') to północ UTC
     i w strefach ujemnych cofnęłaby się o dobę (DOB-AGE-1). */
  function zrodloDobyPomiaru(rekord) {
    var uzytkownik = rekord && rekord.user && typeof rekord.user === 'object' ? rekord.user : null;
    var kandydaci = [uzytkownik ? uzytkownik.measuredAtISO : null, rekord ? rekord.timestampISO : null];
    for (var i = 0; i < kandydaci.length; i++) {
      var tekst = typeof kandydaci[i] === 'string' ? kandydaci[i].trim() : '';
      if (!tekst) continue;
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tekst);
      var data = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(tekst);
      if (isNaN(data.getTime())) continue;
      if (m && (data.getFullYear() !== +m[1] || data.getMonth() !== +m[2] - 1 || data.getDate() !== +m[3])) continue;
      return { doba: dzisLokalnie(data), zMiary: i === 0 };
    }
    return null;
  }

  function dobaPomiaru(rekord) {
    var zrodlo = zrodloDobyPomiaru(rekord);
    return zrodlo ? zrodlo.doba : null;
  }

  function liczbaZZapisu(v) {
    var tekst = String(v == null ? '' : v).trim().replace(',', '.');
    if (tekst === '') return null;
    var n = Number(tekst);
    return Number.isFinite(n) ? n : null;
  }

  /* Czy formularz nadal pokazuje POMIAR rekordu — masa i wzrost jak w zapisie. Gdy lekarz wpisze
     nowe wartości, to nowy pomiar i wiek liczy się na dziś, jak przed P-ODTWORZ-WIEK. Strona bez
     tych pól nie ma czego porównać. */
  function pomiarNiezmieniony(rekord) {
    var uzytkownik = rekord && rekord.user && typeof rekord.user === 'object' ? rekord.user : null;
    if (!uzytkownik) return false;
    return ['weight', 'height'].every(function (klucz) {
      var el = pole(klucz);
      if (!el) return true;
      var wPolu = liczbaZZapisu(el.value);
      var wRekordzie = liczbaZZapisu(uzytkownik[klucz]);
      if (wPolu === null || wRekordzie === null) return wPolu === wRekordzie;
      return Math.abs(wPolu - wRekordzie) < 1e-6;
    });
  }

  /* Wiek POMIARU zapisanego rekordu — ta sama reguła, co Karta Pacjenta (Rata B, P3): zapisany
     wiek rekordu, a gdy go nie ma, wiek z daty urodzenia na dobę pomiaru. Nigdy dzisiejszy.
     `exact` (dni i tygodnie z kalendarza) tylko wtedy, gdy doba pomiaru daje DOKŁADNIE zapisany
     wiek i zapisane tygodnie. Rekord zapisany ponownie starym kodem ma nową datę zapisu przy
     starym wieku — wtedy doby pomiaru nie znamy i nie zgadujemy jej. `iso` to data urodzenia
     z formularza. */
  function wiekPomiaru(rekord, iso, teraz) {
    var uzytkownik = rekord && rekord.user && typeof rekord.user === 'object' ? rekord.user : null;
    if (!uzytkownik) return null;

    var lata = calkowitaNieujemna(uzytkownik.age);
    var miesiace = calkowitaNieujemna(uzytkownik.ageMonths);
    var zrodlo = zrodloDobyPomiaru(rekord);
    var doba = zrodlo ? zrodlo.doba : null;
    var zDoby = iso && doba ? ageFromDobISO(iso, doba) : null;
    var zapisaneTygodnie = parseWeeksInput(uzytkownik.ageWeeks == null ? '' : uzytkownik.ageWeeks);
    var tygodnieRekordu = zapisaneTygodnie.status === 'ok' ? zapisaneTygodnie.weeks : null;

    /* Data urodzenia, której rekord NIE zna (dopisana w formularzu po zapisie wizyty bez daty):
       zapisany wiek wpisano wtedy ręcznie, nie z tej daty, więc o wieku pomiaru mówi ta data na
       dobę pomiaru — ale tylko na dobę PEWNĄ (zapisana data pomiaru albo wizyta z dziś; wtedy to
       zwykły wiek na dziś, jak przed zapisem). Przy niepewnej dobie zostaje zapisany wiek. */
    var dataRekordu = typeof uzytkownik.dobISO === 'string' ? uzytkownik.dobISO.trim() : '';
    var pewnaDoba = !!(zrodlo && (zrodlo.zMiary || doba.getTime() === dzisLokalnie(teraz || null).getTime()));
    var obcaData = !!(zDoby && iso !== dataRekordu && (pewnaDoba || lata === null));
    var razem = null;
    if (obcaData) razem = zDoby.totalMonths;
    else if (lata !== null) razem = lata * 12 + (miesiace !== null ? miesiace : 0);
    else if (zDoby) razem = zDoby.totalMonths;
    if (razem === null) return null;

    /* Zapisane tygodnie sprawdzają dobę tylko wtedy, gdy wzięła się z `timestampISO` (mogła
       przesunąć się przy ponownym zapisie starym kodem). Doba z `measuredAtISO` jest pewna,
       a tygodnie bywają nieaktualne: „+ Nowy pomiar" w Karcie klonuje je z poprzedniej wizyty.
       Data urodzenia spoza rekordu na pewną dobę też ma pierwszeństwo przed tygodniami
       wpisanymi wcześniej ręcznie. Powyżej okna tygodni tygodnie nic nie znaczą. */
    var wTygodniach = weeksApplicable(razem);
    var dokladny = null;
    if (zDoby && zDoby.totalMonths === razem) {
      var zgodne = obcaData || (zrodlo && zrodlo.zMiary) || !wTygodniach
        || tygodnieRekordu === null || tygodnieRekordu === zDoby.weeks;
      if (zgodne) dokladny = zDoby;
    }

    return {
      years: Math.floor(razem / 12),
      ageMonths: razem % 12,
      totalMonths: razem,
      weeks: wTygodniach ? (dokladny ? dokladny.weeks : tygodnieRekordu) : null,
      measuredOn: doba,
      zDaty: obcaData,
      exact: dokladny ? { days: dokladny.days, weeks: dokladny.weeks } : null
    };
  }

  /* Dzień wizyty jako dzień jej pomiaru, gdy zapis nie ma dnia pomiaru (P-WIEK-PO-ZMIANIE-DATY). Zapisany wiek
     niezgodny z tym dniem i zapisaną datą urodzenia znaczy, że pomiar mógł być z innego dnia: wynik pusty. */
  function dzienZWizyty(user, dzien) {
    var zapisany = calkowitaNieujemna(user.age) === null ? null : Number(user.age) * 12 + (calkowitaNieujemna(user.ageMonths) || 0);
    var wiek = user.dobISO && zapisany !== null ? wiekWDniu(user.dobISO, dzien) : null;
    return !dzien || wiek && wiek.totalMonths !== zapisany ? '' : dzien;
  }

  /* Wiek pomiaru, gdy formularz pokazuje odtworzony zapis; inaczej null i działa wiek na dziś. */
  function pomiarOdtworzony(iso) {
    var rekord = rekordWczytany();
    var encounter = w.VildaVisitContext?.homeEncounterState?.();
    if (encounter) {
      if (encounter.mode === 'new' || rekord?.visit?.visitId !== encounter.visitId) return null;
      // Changing an old height or weight corrects that same measurement. Keep
      // the recorded age; its technical save timestamp cannot establish age in days.
      var zWizyty = !encounter.sourceMeasurementDate && encounter.dateCertain && iso !== rekord.user.dobISO
        ? dzienZWizyty(rekord.user, encounter.date) : '';
      var user = Object.assign({}, rekord.user, {measuredAtISO: encounter.sourceMeasurementDate || zWizyty || null});
      var pomiar = wiekPomiaru({user: user}, iso);
      if (pomiar && zWizyty) pomiar.exact = null;
      return pomiar;
    }
    if (!trybPomiaru() || !pomiarNiezmieniony(rekord)) return null;
    return wiekPomiaru(rekord, iso);
  }

  /* Czy formularz pokazuje zapisaną wizytę bez zmian w pomiarze — kolektor zachowuje wtedy jej
     `timestampISO` (P-ODTWORZ-WIEK-2, G2). */
  function showsSavedMeasurement() {
    if (!trybPomiaru()) return false;
    var rekord = rekordWczytany();
    return !!(rekord && pomiarNiezmieniony(rekord));
  }

  function wartoscPola(id) {
    var el = pole(id);
    return el ? el.value : '';
  }

  // Start, DocPro and Klirens can restore a visit without loading its chart again.
  // Only that restored visit can supply its explicit measurement date.
  function pomiarOdtworzonejSesji(wczytany) {
    var formularzWizyty = !!pole('dobInput');
    var przyjetaSesja = w.__VILDA_HOME_GABINET_PREVIEW__ === true && w.frameElement?.matches?.('iframe.app-pane') &&
      typeof w.VildaDataImportExport?.getRestoredVisitReference === 'function';
    if ((!formularzWizyty && !pole('clcrForm')) || (wczytany && !przyjetaSesja)) return wczytany;
    try {
      var id = w.sessionStorage.getItem('vildaCurrentPatientId');
      if (!id && !wczytany?.visit?.patientId) return wczytany;
      var panel = w.VildaPanelPacjent, vault = w.VildaVault;
      if (!id || !vault?.isUnlocked() || !vault.getCurrentUser()?.userId ||
          panel?.wlasciciel() !== id || panel.nieaktualny()) return null;
      var visit = w.VildaVisitContext?.capture(null, {patientId: id, readOnly: true});
      if (!visit?.visitId || visit.patientId !== id) return null;
      // The accepted form can contain a correction that is newer than
      // lastLoadedData. Bind it to this document's restore, also in Klirens.
      // The standalone calculator retains its own legacy restoration path.
      var zapis = formularzWizyty || przyjetaSesja
        ? w.VildaDataImportExport?.getRestoredVisitReference?.(id)
        : w.VildaPersistence?.readMainSession();
      if (!zapis && wczytany?.visit?.patientId === id && wczytany.visit.visitId === visit.visitId) return wczytany;
      if (zapis?.visit?.visitId !== visit.visitId || zapis.visit.patientId !== id || !zapis.user) return null;
      // Preserve an unknown measurement day in a restored chart. Never fill it
      // with the timestamp of a different version of this consultation.
      if (!przyjetaSesja && !/^\d{4}-\d{2}-\d{2}$/.test(zapis.user.measuredAtISO || '')) return null;
      // The save timestamp cannot date a measurement. The caller checks the
      // actual calendar day and the current height and weight before reuse.
      // A confirmed card correction can postdate this exact restoration.
      // Keep only its measurement day, never a visit day or save timestamp.
      var corrected = przyjetaSesja && w.VildaBaselinePacjenta?.measurementAfterRestore?.(wczytany, zapis);
      return {user: corrected || zapis.user};
    } catch (_) { return null; }
  }

  /* P-KLIRENS-DATA-BADANIA: Klirens nie ma pola daty urodzenia, więc nie ustali dnia pomiaru sam.
     Wpis tej samej wizyty już go zna — zostaje, dopóki wiek jest ten sam, a masa i wzrost bez zmian.
     Poprawiona masa albo wzrost to pomiar z dziś: zostaje wtedy tylko data dzisiejsza. */
  function dataZeSzkicuWizyty(dzis) {
    if (pole('dobInput') || !pole('clcrForm')) return null;
    try {
      var id = w.sessionStorage.getItem('vildaCurrentPatientId') || null;
      var panel = w.VildaPanelPacjent, vault = w.VildaVault;
      if (id && (!vault?.isUnlocked() || !vault.getCurrentUser()?.userId ||
          panel?.wlasciciel() !== id || panel.nieaktualny())) return null;
      var visit = w.VildaVisitContext?.capture(null, {patientId: id, readOnly: true});
      var szkic = w.VildaPersistence?.readMainSession();
      if (!visit?.visitId || szkic?.visit?.visitId !== visit.visitId || (szkic.visit.patientId || null) !== id) return null;
      var user = szkic.user, zrodlo = zrodloDobyPomiaru(szkic);
      if (!user?.dobISO || !zrodlo?.zMiary || zrodlo.doba.getTime() > dzis.getTime()) return null;
      if (['weight', 'height'].every(function (klucz) { return liczbaZZapisu(wartoscPola(klucz)) === null; })) return null;
      if (['age', 'ageMonths'].some(function (klucz) {
        return (liczbaZZapisu(wartoscPola(klucz)) || 0) !== (liczbaZZapisu(user[klucz]) || 0);
      })) return null;
      if (!pomiarNiezmieniony(szkic) && zrodlo.doba.getTime() !== dzis.getTime()) return null;
      return user.measuredAtISO;
    } catch (_) { return null; }
  }

  /* Data pomiaru do zapisu (`user.measuredAtISO`) albo null — TYLKO gdy jest pewna:
     • odtworzona, niezmieniona wizyta: data pomiaru z rekordu, a gdy jej nie ma, dzień zapisu
       (`timestampISO`), jeśli data urodzenia go potwierdza (doba daje dokładnie zapisany wiek).
       Kolektor zawsze daje świeży `timestampISO`, więc bez tego doba pomiaru przesuwałaby się na
       dzień ponownego zapisu (przegląd P-ODTWORZ-WIEK, odtworzone na stronie). Niepotwierdzonego
       dnia nie zamieniamy w „pewną" datę;
     • dzisiejsza wizyta z wiekiem liczonym z daty urodzenia: dziś (wiek i dzień są wtedy zgodne
       z konstrukcji). Wiek wpisany ręcznie daty nie dostaje — mógł opisywać inny dzień. */
  function readMeasuredAtISO(teraz, explicitDayOnly) {
    var dzis = dzisLokalnie(teraz || null);
    var encounter = w.VildaVisitContext?.homeEncounterState?.();
    if (encounter) {
      var hasMeasurement = ['weight', 'height', 'waistCm', 'hipCm'].some(function (id) {
        return liczbaZZapisu(wartoscPola(id)) > 0;
      });
      if (!hasMeasurement) return null;
      // Correcting an older visit cannot date a measurement with today's date.
      // A previously undocumented day stays unknown, even with a known DOB.
      if (encounter.mode !== 'new') return encounter.sourceMeasurementDate;
      if (!ageFromDobISO(readISO(), dzis)) return null;
      return doISO(dzis.getFullYear(), dzis.getMonth() + 1, dzis.getDate());
    }
    var rekord = trybPomiaru() ? pomiarOdtworzonejSesji(rekordWczytany()) : null;
    if (rekord && pomiarNiezmieniony(rekord)) {
      var zrodlo = zrodloDobyPomiaru(rekord);
      if (!zrodlo || zrodlo.doba.getTime() > dzis.getTime()) return null;
      var dobaISO = doISO(zrodlo.doba.getFullYear(), zrodlo.doba.getMonth() + 1, zrodlo.doba.getDate());
      // A timestamp compatible with the recorded age is still a save date.
      // Only a documented calendar day can define a daily growth interval.
      if (explicitDayOnly) return zrodlo.zMiary && rekord.user.measuredAtISO === dobaISO ? dobaISO : null;
      if (zrodlo.zMiary) return dobaISO;
      // The visit already has its own clinical date. A save timestamp cannot
      // date a measurement when neither height nor weight was recorded.
      if (w.__VILDA_HOME_GABINET_PREVIEW__ === true &&
          liczbaZZapisu(rekord.user.weight) === null && liczbaZZapisu(rekord.user.height) === null) return null;
      var dataRekordu = parseDobInput(rekord.user && rekord.user.dobISO, teraz || null);
      var dataUr = readISO() || (dataRekordu.status === 'ok' ? dataRekordu.iso : null);
      var pomiar = dataUr ? wiekPomiaru(rekord, dataUr, teraz) : null;
      return pomiar && pomiar.exact ? dobaISO : null;
    }
    var iso = readISO();
    if (!iso) return dataZeSzkicuWizyty(dzis);
    if (!ageFromDobISO(iso, dzis)) return null;
    if (liczbaZZapisu(wartoscPola('weight')) === null && liczbaZZapisu(wartoscPola('height')) === null) return null;
    return doISO(dzis.getFullYear(), dzis.getMonth() + 1, dzis.getDate());
  }


  function opisDaty(data) {
    return dwuCyfry(data.getDate()) + '-' + dwuCyfry(data.getMonth() + 1) + '-' + data.getFullYear();
  }

  /* Notka przy zapisanym pomiarze. Pomiar z DZISIEJSZEJ doby (lekarz właśnie zapisał wizytę)
     dostaje zwykłą notkę — to nadal dzisiejsza wizyta. Datę pomiaru podajemy tylko wtedy, gdy
     jest pewna, czyli zgadza się z zapisanym wiekiem. */
  function opisOdtworzenia(pomiar, dzis, zKartoteki, teraz) {
    var doba = pomiar.exact ? pomiar.measuredOn : null;
    var dzisiejszy = !!(doba && dzis && doba.getTime() === dzisLokalnie(teraz || null).getTime());
    if (dzisiejszy && dzis.totalMonths === pomiar.totalMonths) {
      return zKartoteki
        ? zdanie('Z kartoteki. Wiek na dzień dzisiejszej wizyty: ' + opisWieku(pomiar)) + ' Zmiana daty w Karcie Pacjenta.'
        : zdanie('Wiek liczony z daty urodzenia na dzień wizyty: ' + opisWieku(pomiar));
    }

    var tekst = (zKartoteki ? 'Z kartoteki. ' : '')
      + (doba ? 'Pomiar z ' + opisDaty(doba) : 'Zapisany pomiar')
      + ' — wiek w dniu pomiaru: ' + opisWieku(pomiar);
    if (dzis && dzis.totalMonths !== pomiar.totalMonths) {
      var plec = '';
      var rekord = rekordWczytany();
      if (rekord && rekord.user && rekord.user.sex) plec = String(rekord.user.sex);
      var kto = /^[KF]/i.test(plec.trim()) ? 'pacjentka ma ' : 'pacjent ma ';
      tekst = zdanie(tekst + ' (aktualnie ' + kto + opisWieku(dzis) + ')') + ' Wiek na dziś liczy „Nowy pomiar”.';
    } else {
      tekst = zdanie(tekst);
    }
    return zKartoteki ? tekst + ' Zmiana daty w Karcie Pacjenta.' : tekst;
  }

  /* Jedyne miejsce, które decyduje o stanie pól. Wywoływane po wpisaniu daty
     lub tygodni, po wczytaniu pacjenta i przy starcie strony. Pisanie do pól
     wysyła zdarzenia `input`, na które sami nasłuchujemy — stąd zapora. */
  var wTrakcie = false;

  function odswiez(opcje) {
    if (wTrakcie) return null;
    wTrakcie = true;
    try {
      return odswiezWewnetrznie(opcje);
    } finally {
      wTrakcie = false;
    }
  }

  function odswiezWewnetrznie(opcje) {
    var d = dok();
    if (!d) return null;

    var wejscie = pole(ID.dob);
    if (!wejscie) return null;

    var ustawienia = opcje && typeof opcje === 'object' ? opcje : {};
    var notka = pole(ID.note);
    var blad = pole(ID.error);
    var czysc = pole(ID.clear);
    var wynik = parseDobInput(wejscie.value, ustawienia.now || null);

    if (wynik.status !== 'ok') {
      /* Zły zapis nie może zablokować pól wieku — lekarz musi mieć czym pracować. */
      pokaz(notka, '');
      pokaz(blad, wynik.status === 'empty' ? '' : (KOMUNIKAT[wynik.status] || KOMUNIKAT.format));
      if (czysc) czysc.hidden = true;
      zablokujWiek(false);
      odswiezTygodnieRecznie();
      return wynik;
    }

    var wiek = ageFromDobISO(wynik.iso, ustawienia.now || null);
    if (!wiek) {
      pokaz(notka, '');
      pokaz(blad, KOMUNIKAT.future);
      if (czysc) czysc.hidden = true;
      zablokujWiek(false);
      odswiezTygodnieRecznie();
      return { status: 'future', iso: null };
    }

    /* P-ODTWORZ-WIEK: odtworzony zapis zostaje w wieku z dnia pomiaru (patrz nagłówek). */
    var pomiar = pomiarOdtworzony(wynik.iso);
    if (pomiar) return pokazOdtworzony(wynik.iso, pomiar, wiek, wejscie, notka, blad, czysc, ustawienia.now || null);

    ustawZPowiadomieniem(pole(ID.years), wiek.years);
    ustawZPowiadomieniem(pole(ID.months), wiek.ageMonths);
    zablokujWiek(true);
    pokaz(blad, '');
    pokaz(
      notka,
      zRekordu(wejscie)
        ? zdanie('Z kartoteki. Wiek na dzień dzisiejszej wizyty: ' + opisWieku(wiek)) + ' Zmiana daty w Karcie Pacjenta.'
        : zdanie('Wiek liczony z daty urodzenia na dzień wizyty: ' + opisWieku(wiek))
    );
    if (czysc) czysc.hidden = zRekordu(wejscie);

    /* Z datą urodzenia tygodnie liczy kalendarz — pole jest tylko do odczytu
       i nic nie jest przybliżane. */
    var wTygodniach = weeksApplicable(wiek.totalMonths);
    pokazWierszTygodni(wTygodniach);
    if (wTygodniach) {
      var powt = pole(ID.weeks);
      if (powt) powt.value = String(wiek.weeks);
      zablokujTygodnie(true);
      pokaz(pole(ID.weeksError), '');
      pokaz(pole(ID.weeksNote), opisTygodni(wiek.weeks) + ' życia — liczone z daty urodzenia.');
    } else {
      var powc = pole(ID.weeks);
      if (powc) powc.value = '';
      pokaz(pole(ID.weeksNote), '');
      pokaz(pole(ID.weeksError), '');
    }

    return { status: 'ok', iso: wynik.iso, age: wiek };
  }

  /* Stan pól przy odtworzonym zapisie: wiek i tygodnie z dnia pomiaru, nadal tylko do odczytu
     (o wieku przesądza rekord), a notka mówi wprost, z jakiej chwili są dane. */
  function pokazOdtworzony(iso, pomiar, dzis, wejscie, notka, blad, czysc, teraz) {
    ustawZPowiadomieniem(pole(ID.years), pomiar.years);
    ustawZPowiadomieniem(pole(ID.months), pomiar.ageMonths);
    zablokujWiek(true);
    pokaz(blad, '');
    pokaz(notka, opisOdtworzenia(pomiar, dzis, zRekordu(wejscie), teraz));
    if (czysc) czysc.hidden = zRekordu(wejscie);

    var wTygodniach = weeksApplicable(pomiar.totalMonths);
    pokazWierszTygodni(wTygodniach);
    var pow = pole(ID.weeks);
    if (wTygodniach) {
      if (pow) pow.value = pomiar.weeks === null ? '' : String(pomiar.weeks);
      zablokujTygodnie(true);
      pokaz(pole(ID.weeksError), '');
      pokaz(pole(ID.weeksNote), pomiar.weeks === null ? '' : opisTygodni(pomiar.weeks) + ' życia w dniu pomiaru.');
    } else {
      if (pow) pow.value = '';
      pokaz(pole(ID.weeksNote), '');
      pokaz(pole(ID.weeksError), '');
    }

    return { status: 'ok', iso: iso, age: pomiar, restored: true };
  }

  /* Data z wczytanego rekordu: wpisz, oznacz jako pochodzącą z kartoteki i zablokuj. */
  function setFromRecord(iso) {
    var wejscie = pole(ID.dob);
    if (!wejscie) return false;

    var czysta = parseDobInput(iso, null);
    if (czysta.status !== 'ok') return false;

    wejscie.value = formatDobDisplay(czysta.iso);
    try {
      wejscie.readOnly = true;
      wejscie.dataset.dobSource = 'record';
    } catch (e) {
      zgloc('setFromRecord', e);
    }
    odswiez();
    return true;
  }

  /* P-ODSWIEZENIE (zgłoszenie właściciela 2026-09-15): data z bloba sesji po odświeżeniu strony
     albo po przejściu na inną stronę. Odtworzenie sesji NIE jest wczytaniem rekordu ani nową
     wizytą — pole ma wrócić dokładnie w stanie sprzed odświeżenia: z kartoteki (tylko do
     odczytu, poprawka przez „Edytuj") albo wpisane ręcznie (edytowalne). Sam blob tego nie
     rozróżnia, więc decyduje wołający (`opcje.zRekordu` — porównanie z wczytanym rekordem).
     Programowy wpis nie może uchodzić za edycję lekarza, stąd `bezZnaczaniaEdycji`. */
  function setFromSession(iso, opcje) {
    var wejscie = pole(ID.dob);
    if (!wejscie) return false;
    var czysta = parseDobInput(iso, null);
    if (czysta.status !== 'ok') return false;
    var zRek = !!(opcje && opcje.zRekordu);
    bezZnaczaniaEdycji(function () {
      wejscie.value = formatDobDisplay(czysta.iso);
      try {
        wejscie.readOnly = zRek;
        if (zRek) wejscie.dataset.dobSource = 'record';
        else delete wejscie.dataset.dobSource;
      } catch (e) {
        zgloc('setFromSession', e);
      }
      odswiez();
    });
    return true;
  }

  /* Tygodnie z rekordu — używane tylko wtedy, gdy rekord nie ma daty urodzenia.
     Z datą liczy je kalendarz i zapisana liczba nie ma nic do powiedzenia. */
  function setWeeksFromRecord(tygodnie) {
    var pow = pole(ID.weeks);
    if (!pow) return false;
    var wynik = parseWeeksInput(tygodnie);
    if (wynik.status !== 'ok') return false;
    pow.value = String(wynik.weeks);
    odswiez();
    return true;
  }

  /* Ręczne czyszczenie (link pod polem) — bez pytania o potwierdzenie, decyzja
     właściciela: pola wieku wracają do ręcznego wpisu z ostatnią wyliczoną wartością. */
  function clear() {
    var wejscie = pole(ID.dob);
    if (!wejscie || zRekordu(wejscie)) return false;
    ustawZPowiadomieniem(wejscie, '');
    odswiez();
    try {
      wejscie.focus();
    } catch (e) {
      zgloc('clear-focus', e);
    }
    return true;
  }

  /* Bieżąca data w zapisie ISO albo null — czyta ją kolektor rekordu. */
  function readISO() {
    var wejscie = pole(ID.dob);
    if (!wejscie) return null;
    var wynik = parseDobInput(wejscie.value, null);
    return wynik.status === 'ok' ? wynik.iso : null;
  }

  /* Dokładny wiek z daty urodzenia — dla siatek centylowych (DOB-AGE-4).
     Zwraca null, gdy daty nie ma albo jest niepoprawna; wtedy odbiorca ma działać jak
     dotąd. `totalMonths` jest po to, żeby odbiorca mógł sprawdzić, że patrzy na ten sam
     wiek, który sam trzyma — patrz nagłówek modułu. */
  function readExactAge() {
    var iso = readISO();
    if (!iso) return null;
    /* P-ODTWORZ-WIEK: przy odtworzonym zapisie dokładny wiek z doby POMIARU. Bez niej null —
       siatki biorą wtedy wiersz ukończonego miesiąca z pól wieku. Dzisiejszy wiek trafiałby do
       odbiorców bez strażnika `totalMonths` (karta zespołu Downa) wprost. */
    var pomiar = pomiarOdtworzony(iso);
    if (pomiar) {
      if (!pomiar.exact) return null;
      var ulamkowePomiaru = exactMonthsFromDays(pomiar.exact.days);
      if (ulamkowePomiaru === null) return null;
      return { totalMonths: pomiar.totalMonths, days: pomiar.exact.days, exactMonths: ulamkowePomiaru };
    }
    var wiek = ageFromDobISO(iso, null);
    if (!wiek) return null;
    var ulamkowe = exactMonthsFromDays(wiek.days);
    if (ulamkowe === null) return null;
    return { totalMonths: wiek.totalMonths, days: wiek.days, exactMonths: ulamkowe };
  }

  /* Ukończone tygodnie do zapisu w rekordzie: z daty urodzenia, gdy jest,
     inaczej z ręcznego wpisu. Poza oknem < 3 mies. — null, bo tygodnie
     przestają nieść informację, której nie ma już w miesiącach. */
  function readWeeks() {
    var iso = readISO();
    if (iso) {
      /* Odtworzony zapis zapisany ponownie niesie tygodnie z dnia pomiaru, nie dzisiejsze. */
      var pomiar = pomiarOdtworzony(iso);
      if (pomiar) return weeksApplicable(pomiar.totalMonths) ? pomiar.weeks : null;
      var wiek = ageFromDobISO(iso, null);
      if (!wiek) return null;
      return weeksApplicable(wiek.totalMonths) ? wiek.weeks : null;
    }
    var pow = pole(ID.weeks);
    if (!pow) return null;
    var wynik = parseWeeksInput(pow.value);
    return wynik.status === 'ok' ? wynik.weeks : null;
  }

  /* Pełne czyszczenie pola: zdejmuje blokadę, kasuje datę i tygodnie. Używane przez
     „Wyczyść wszystkie pola" w formularzu głównym oraz przez zdarzenie
     `vilda:user-state-cleared`. Różni się od `clear()` (przycisk „×" przy polu), który
     celowo NIE rusza daty pochodzącej z rekordu i oddaje fokus do pola. */
  function odblokujPoWyczyszczeniuPacjenta() {
    zdejmijZnacznikZapisu();
    znanaData = null;
    dataPomiarow = undefined;
    oznaczRozpoczetaZmiane(false);
    oznaczBisfosfoniany(false);
    dokonczona = null;
    ocenySprzedZmiany.clear();
    skonczPoprawkeWieku(true);
    var wejscie = pole(ID.dob);
    if (wejscie) pokazInformacje(null);
    if (!wejscie) return;
    try {
      wejscie.readOnly = false;
      delete wejscie.dataset.dobSource;
    } catch (e) {
      zgloc('unlock', e);
    }
    wejscie.value = '';
    var pow = pole(ID.weeks);
    if (pow) pow.value = '';
    odswiez();
  }

  /* Dane z rekordu, który aplikacja właśnie wczytała. Gdy ich nie ma, zostaje to,
     co lekarz wpisał ręcznie — wczytanie pacjenta bez daty niczego nie kasuje. */
  /* P-DOB-LOAD (zgłoszenie właściciela 2026-09-14): wypełnianie wieku po wczytaniu pacjenta
     nie może uchodzić za edycję lekarza.

     ZNALEZISKO. Po wczytaniu rekordu aplikacja pokazuje „Odtwórz zapisany stan" i zakłada
     JEDNORAZOWY nasłuch `input`/`change` w fazie przechwytywania. Pierwsze takie zdarzenie
     chowa przycisk, ustawia `hasUserModifiedAfterLoad` i WYREJESTROWUJE nasłuch — bo z punktu
     widzenia aplikacji lekarz właśnie zaczął zmieniać formularz. Ten moduł zaraz po wczytaniu
     wpisuje wiek wyliczony z daty urodzenia i wysyła `input`, więc u pacjenta z datą urodzenia
     przycisk znikał, zanim lekarz zdążył go zobaczyć: wybór „Nowy pomiar / Odtwórz zapisany
     stan" nie pojawiał się wcale, a wizyta zaczynała się tak, jakby wybrano „Nowy pomiar".

     POPRAWKA. Wokół WŁASNEGO, programowego wpisu zachowujemy stan sprzed niego: flagę edycji
     i widoczność przycisku. Samo przywrócenie widoczności nie wystarcza — nasłuch już się
     wyrejestrował, więc pierwsza PRAWDZIWA edycja lekarza nie schowałaby przycisku. Dlatego
     uzbrajamy go ponownie przez `showRestoreButton()`, czyli funkcję samej aplikacji: ona
     pokazuje przycisk i zakłada świeży nasłuch. Ten sam wzorzec (zapamiętaj flagę i stan
     przycisku, przywróć po swojej robocie) stosuje już `ghReimport` w kolektorze.

     Wpisu ręcznego to nie dotyczy: tam lekarz naprawdę edytuje formularz i flaga ma się
     ustawić. Obejmujemy wyłącznie ścieżkę po zdarzeniu wczytania rekordu. */
  function bezZnaczaniaEdycji(robota) {
    // Only this synchronous record/session replay owns the suspension. A manual
    // DOB edit still invalidates intake through the ordinary input handlers.
    var mialIntakeGuard = Object.prototype.hasOwnProperty.call(w, '__vildaSuspendIntakeUserReset');
    var intakeGuardPrzed = w.__vildaSuspendIntakeUserReset;
    var flagaPrzed;
    var mialFlage = false;
    try {
      flagaPrzed = w.hasUserModifiedAfterLoad;
      mialFlage = true;
    } catch (e) {
      zgloc('flaga-odczyt', e);
    }

    var przycisk = null;
    var widocznoscPrzed = null;
    try {
      var d = dok();
      przycisk = d ? d.getElementById('restoreStateBtn') : null;
      if (przycisk && przycisk.style) widocznoscPrzed = przycisk.style.display;
    } catch (e) {
      zgloc('przycisk-odczyt', e);
    }

    try {
      w.__vildaSuspendIntakeUserReset = true;
      robota();
    } finally {
      if (mialIntakeGuard) w.__vildaSuspendIntakeUserReset = intakeGuardPrzed;
      else delete w.__vildaSuspendIntakeUserReset;
      if (mialFlage) {
        try {
          w.hasUserModifiedAfterLoad = flagaPrzed;
        } catch (e) {
          zgloc('flaga-edycji', e);
        }
      }
      /* Przycisk był widoczny, a nasz wpis go schował — przywracamy razem z nasłuchem. */
      if (przycisk && przycisk.style && widocznoscPrzed !== null
        && widocznoscPrzed !== 'none' && przycisk.style.display === 'none') {
        try {
          if (typeof w.showRestoreButton === 'function') w.showRestoreButton();
          else przycisk.style.display = widocznoscPrzed;
        } catch (e) {
          zgloc('przycisk-odtworz', e);
        }
      }
    }
  }

  /* P-POROWNANIE-DATA (polecenie właściciela 2026-10-13): przyjęcie daty z rekordu jest odroczone
     (setTimeout po zdarzeniu wczytania), a karta „Porównanie z poprzednim pomiarem” buduje się po
     asynchronicznym odczycie z sejfu. Kto był pierwszy, zależał od tempa maszyny. Karta zbudowana
     przed datą liczyła centyl wzrostu „Poprzednio” z pełnych miesięcy (lmsNiemowleWiek bez
     readExactAge), a ta sama karta po dacie — z wieku dokładnego. Do następnej przebudowy (zwykle
     najbliższej synchronizacji) lekarz widział więc inną liczbę niż po niej. Moduł mówi teraz,
     że przyjęcie daty jest w toku (restorePending), i ogłasza jego koniec zdarzeniem
     `vilda:dob-restored`. Karta czeka na nie przed budową. Licznik, nie flaga: dwa zdarzenia
     wczytania tuż po sobie (np. wczytanie i odtworzenie w powłoce) dają dwa przyjęcia, a koniec
     ogłaszamy po ostatnim. Rejestr: docs/clinical/ALGORITHMS.md, P-POROWNANIE-DATA. */
  var oczekujeNaRekord = 0;

  function restorePending() {
    return oczekujeNaRekord > 0;
  }

  function ogloszPrzyjecie() {
    var d = dok();
    var Zdarzenie = w && w.CustomEvent;
    if (!d || typeof d.dispatchEvent !== 'function' || typeof Zdarzenie !== 'function') return;
    try {
      d.dispatchEvent(new Zdarzenie('vilda:dob-restored', { detail: { iso: readISO() } }));
    } catch (e) {
      zgloc('dob-restored', e);
    }
  }

  function przyjmijIOglos() {
    try {
      przyjmijZWczytanego();
    } finally {
      oczekujeNaRekord = Math.max(0, oczekujeNaRekord - 1);
      if (oczekujeNaRekord === 0) ogloszPrzyjecie();
    }
  }

  /* P-GABINET-OTWARCIE-KARTY: przyjęcie daty z wczytanego rekordu wysyła `input` i `change`
     do pól wieku, a moduły w odpowiedzi przebudowują karty wyników i podsumowanie — przy
     otwarciu karty z Gabinetu kilkadziesiąt razy, każdorazowo z wymuszonym układem strony.
     To nadal odtwarzanie zapisu, więc prezentację grupujemy tak jak odtworzenie sesji
     (VildaHtml.withResultRefreshBatch): wartości pól, obliczenia i zdarzenia zachowują
     kolejność, a każda karta rysuje się raz, przed ogłoszeniem `vilda:dob-restored`.
     Ręczny wpis daty i odtworzenie z bloba sesji pozostają natychmiastowe. */
  function jednaPrezentacja(robota) {
    var html = w.VildaHtml;
    if (!html || typeof html.withResultRefreshBatch !== 'function') return robota();
    var zakonczono = false;
    try {
      return html.withResultRefreshBatch(function () {
        var wynik = robota();
        zakonczono = true;
        return wynik;
      });
    } catch (e) {
      if (!zakonczono) throw e;
      /* Błąd jednej karty przy prezentacji nie unieważnia przyjętej daty — wcześniej
         ginął w obsłudze zdarzenia `input`, teraz trafia do dziennika. */
      zgloc('prezentacja', e);
      return undefined;
    }
  }

  function przyjmijZWczytanego() {
    bezZnaczaniaEdycji(function () {
      jednaPrezentacja(przyjmijDateZWczytanego);
    });
  }

  function przyjmijDateZWczytanego() {
    var iso = null;
    var tygodnie = null;
    try {
      var wczytane = w.lastLoadedData;
      var uzytkownik = wczytane && wczytane.user ? wczytane.user : null;
      if (uzytkownik && typeof uzytkownik.dobISO === 'string') iso = uzytkownik.dobISO;
      if (uzytkownik && uzytkownik.ageWeeks != null) tygodnie = uzytkownik.ageWeeks;
    } catch (e) {
      zgloc('lastLoadedData', e);
    }
    if (iso && setFromRecord(iso)) return;
    if (tygodnie != null && setWeeksFromRecord(tygodnie)) return;
    odswiez();
  }

  /* P-WIEK-PO-ZMIANIE-DATY (decyzja właściciela 2026-12-29, „Tak, przeliczaj wiek”).
     Po zmianie albo pierwszym wpisaniu daty urodzenia wcześniejszy pomiar z podanym dniem dostaje
     wiek policzony z tego dnia i nowej daty. Pomiar bez dnia zostaje, a lekarz ma sprawdzić jego
     wiek. Reguła jest jedna dla otwartego formularza i dla szkicu nowej wizyty. Zapisanych wizyt
     nie zmienia. Wieku kostnego nie przelicza. Rejestr: docs/clinical/ALGORITHMS.md. */
  function wiekWDniu(dobISO, dzien) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dzien || ''));
    if (!m) return null;
    var doba = new Date(+m[1], +m[2] - 1, +m[3]);
    if (doISO(doba.getFullYear(), doba.getMonth() + 1, doba.getDate()) !== dzien) return null;
    return ageFromDobISO(dobISO, doba) || { przedUrodzeniem: true };
  }

  function teSameWartosci(a, b) {
    return a.miesiace === b.miesiace && ['wzrost', 'masa'].every(function (nazwa) {
      return a[nazwa] === null ? b[nazwa] === null : b[nazwa] !== null && Math.abs(a[nazwa] - b[nazwa]) <= 0.11;
    });
  }

  function tenSamPomiar(a, b) {
    if (a.uid && b.uid) return a.uid === b.uid;
    if (a.gh && b.gh) return a.gh === b.gh;
    return teSameWartosci(a, b) && (!a.dzien || !b.dzien || a.dzien === b.dzien);
  }

  /* Pomiar bez identyfikatora i dnia wskazują tylko wartości. Gdy pasuje do kilku pomiarów o różnym nowym wieku albo
     w tej samej tabeli jest drugi taki, nie wiadomo, którego jest kopią. */
  function jednoznaczny(p, pasujace, tabela) {
    if (p.uid || p.gh || p.dzien || !pasujace.length) return pasujace[0] || null;
    var takieSame = tabela.filter(function (inny) { return !inny.uid && !inny.gh && !inny.dzien && inny.miesiace !== null && teSameWartosci(inny, p); });
    return takieSame.length === 1 && new Set(pasujace.map(function (x) { return x.nowe; })).size === 1 ? pasujace[0] : null;
  }

  function opisPunktu(p) {
    return { uid: p.measurementUid || '', gh: p.id == null ? '' : String(p.id), dzien: p.dateISO || '',
      miesiace: Math.round((Number(p.ageYears) || 0) * 12 + (Number(p.ageMonths) || 0)),
      wzrost: liczbaZZapisu(p.height), masa: liczbaZZapisu(p.weight) };
  }

  /* Punkty jednego leczenia zmieniają wiek razem albo wcale: część punktów według starej, a część według
     nowej daty zmieniłaby kolejność kursu. Kurs GH idzie według wieku, więc dwa jego punkty nie mogą też
     wejść w jeden miesiąc (`osobneMiesiace`). `bezZapisu`: tych punktów nie wolno tu zmienić.
     `powrot`: wiek punktu sprzed zmiany daty, do której lekarz wraca. */
  function planPunktow(punkty, dobISO, opcje) {
    var o = opcje || {};
    var plan = (Array.isArray(punkty) ? punkty : []).filter(function (p) {
      return p && typeof p === 'object' && !p.deletedAtISO && !p.invalidatedAtISO && !p.voidedAtISO;
    }).map(function (p) {
      var opis = opisPunktu(p), wiek = wiekWDniu(dobISO, opis.dzien);
      opis.punkt = p;
      opis.nowe = wiek && !wiek.przedUrodzeniem ? wiek.totalMonths : null;
      opis.powrotPol = opis.nowe !== null && o.powrot && o.powrot(opis) || null;
      if (opis.powrotPol) opis.nowe = opis.powrotPol.miesiace;
      return opis;
    });
    function roznych(pole) { return new Set(plan.map(function (p) { return p[pole]; })).size; }
    var calosc = plan.every(function (p) { return p.nowe !== null; }) && (!o.osobneMiesiace || roznych('nowe') >= roznych('miesiace'))
      && (!o.bezZapisu || plan.every(function (p) { return p.nowe === p.miesiace; }));
    if (!calosc) plan.forEach(function (p) { p.nowe = p.miesiace; });
    return { punkty: plan, wstrzymane: calosc ? 0 : plan.length };
  }

  /* `tabele`: kolejne listy pomiarów tej samej osoby. Kopia pomiaru z wcześniejszej listy idzie za nim
     i nie liczy się drugi raz. Wynik `nowe` przy każdym pomiarze to jego wiek w miesiącach. */
  function planPomiarow(tabele, punkty, dobISO, bezZapisuGh) {
    var gh = planPunktow(punkty, dobISO, { osobneMiesiace: true, bezZapisu: bezZapisuGh }), znane = [];
    var wynik = { dobISO: dobISO, biezacyNiepewny: false, przeliczone: 0, bezDnia: 0, przedUrodzeniem: 0,
      punktyGh: gh.wstrzymane, punktyOtylosci: 0, punktyBisfosfonianow: 0, oceny: 0, ocenyBezDnia: 0, ocenyPrzedUrodzeniem: 0, dni: [] };
    tabele.forEach(function (tabela) {
      var wczesniejsze = znane.slice();
      tabela.forEach(function (p) {
        p.nowe = p.miesiace;
        if (p.miesiace === null) return;
        var kopie = wczesniejsze.filter(function (inny) { return tenSamPomiar(inny, p); });
        var kopia = jednoznaczny(p, kopie, tabela);
        if (kopia) {
          p.nowe = kopia.nowe;
          if (p.nowe !== p.miesiace && !kopia.policzony) policz(kopia, kopia.dzien);
          return;
        }
        znane.push(p);
        if (kopie.length) { wynik.bezDnia += 1; return; }
        var punkty = gh.punkty.filter(function (inny) { return tenSamPomiar(inny, p); }), punkt = jednoznaczny(p, punkty, tabela);
        if (punkty.length && !punkt) { wynik.bezDnia += 1; return; }
        if (punkt) punkt.maWiersz = true;
        if (punkt && gh.wstrzymane) return;
        var dzien = p.dzien || punkt && punkt.dzien, wiek = wiekWDniu(dobISO, dzien);
        if (!wiek) { if (p.wzrost !== null || p.masa !== null) wynik.bezDnia += 1; return; }
        if (wiek.przedUrodzeniem) { wynik.przedUrodzeniem += 1; return; }
        p.nowe = p.powrot != null ? p.powrot : wiek.totalMonths;
        p.wiek = wiek;
        if (p.nowe !== p.miesiace) policz(p, dzien);
      });
    });
    function policz(p, dzien) {
      p.policzony = true;
      wynik.przeliczone += 1;
      if (dzien) wynik.dni.push(dzien);
    }
    gh.punkty.forEach(function (p) { if (!p.maWiersz && p.nowe !== p.miesiace) { wynik.przeliczone += 1; wynik.dni.push(p.dzien); } });
    return { wynik: wynik, znane: znane, punkty: gh.punkty.filter(function (p) { return p.nowe !== p.miesiace; }) };
  }

  function przeniesPunkt(plan) {
    return Object.assign({}, plan.punkt, plan.powrotPol ? { ageYears: plan.powrotPol.ageYears, ageMonths: plan.powrotPol.ageMonths }
      : { ageYears: Math.floor(plan.nowe / 12), ageMonths: plan.nowe % 12 });
  }

  /* Punkty leczenia otyłości (`punktyOtylosci`) albo bisfosfonianami (`punktyBisfosfonianow`). Uzupełnia
     `wynik` i zwraca { lista, zmiany }; podana lista zostaje bez zmian. Pomiar z dnia, który już policzono,
     nie liczy się drugi raz. */
  function przeliczPunktyLeczenia(rodzaj, lista, wynik, opcje) {
    var plan = planPunktow(lista, wynik.dobISO, opcje), zmiany = plan.punkty.filter(function (p) { return p.nowe !== p.miesiace; });
    wynik[rodzaj] = plan.wstrzymane;
    zmiany.forEach(function (p) {
      if (wynik.dni.indexOf(p.dzien) >= 0) return;
      wynik.dni.push(p.dzien);
      wynik.przeliczone += 1;
    });
    return { zmiany: zmiany, lista: zmiany.length ? lista.map(function (p) {
      var ruch = zmiany.filter(function (x) { return x.punkt === p; })[0];
      return ruch ? przeniesPunkt(ruch) : p;
    }) : lista };
  }

  /* Wpis dziennika leczenia otyłości jest zapisanym dokumentem, a punkt na liście to jego odbicie. Inny
     wiek na liście niż w dzienniku dałby dwie wersje wpisu. */
  function zDziennika(p) {
    return !!p && (!!p.dziennik || /^otylm?-./.test(String(p.id)));
  }

  /* Lista leczenia otyłości nowej wizyty. `odczyt`: wynik VildaDziennikOtylosci.listaDoZapisu, a null, gdy
     dziennika nie odczytano. Punkty zmieniają wiek tylko wtedy, gdy pacjent na pewno nie ma wpisów w dzienniku.
     Zwraca nową listę i nowe podsumowanie. */
  function recalculateObesityPoints(lista, summary, odczyt) {
    if (!summary || summary.tylkoSprawdz || !Array.isArray(lista)) return { points: lista, summary: summary };
    var dziennik = !odczyt || !!odczyt.lustro || !odczyt.stan || odczyt.stan.maDziennik !== false;
    var wynik = Object.assign({}, summary, { dni: summary.dni.slice() });
    var po = przeliczPunktyLeczenia('punktyOtylosci', lista, wynik, { bezZapisu: dziennik || lista.some(zDziennika) });
    return { points: po.lista, summary: wynik };
  }

  /* Kontekst wieku kostnego wskazuje badania przez wiek i identyfikator pomiaru. Wskazania idą za
     pomiarami; sam wynik badania zostaje. */
  function przeniesKontekstKostny(kontekst, plan) {
    if (!kontekst || typeof kontekst !== 'object') return kontekst;
    var ruchy = plan.znane.concat(plan.punkty);
    function miesiac(stary, uid) {
      var po = uid ? ruchy.filter(function (p) { return p.uid === uid || p.gh && 'gh-' + p.gh === uid; }) : [];
      if (!po.length) po = ruchy.filter(function (p) { return p.miesiace === stary; });
      var nowe = new Set(po.map(function (p) { return p.nowe; }));
      return nowe.size === 1 ? po[0].nowe : stary;
    }
    function wpis(o) {
      return o && o.atAgeMonths != null ? Object.assign({}, o, { atAgeMonths: miesiac(o.atAgeMonths, o.uid) }) : o;
    }
    var nowy = Object.assign({}, kontekst, { current: wpis(kontekst.current), last: wpis(kontekst.last) });
    if (Array.isArray(kontekst.undated)) nowy.undated = kontekst.undated.map(function (z) {
      // Zawsze nowy obiekt: niżej zmieniają się jego listy, a zapis zostaje bez zmian.
      var kopia = z && typeof z === 'object' ? Object.assign({}, wpis(z)) : z;
      ['copies', 'first', 'named'].forEach(function (nazwa) {
        if (kopia && Array.isArray(kopia[nazwa])) kopia[nazwa] = kopia[nazwa].map(wpis);
      });
      return kopia;
    });
    return nowy;
  }

  function wierszZapisu(r) {
    var miesiace = r && liczbaZZapisu(r.ageMonths != null ? r.ageMonths : r.months);
    if (r && miesiace === null && liczbaZZapisu(r.ageYears) !== null) miesiace = r.ageYears * 12;
    return { r: r, uid: r && r.uid || '', gh: r && r.ghId != null ? String(r.ghId) : '', dzien: r && r.dateISO || '',
      miesiace: miesiace === null || !r ? null : Math.round(miesiace), wzrost: r ? liczbaZZapisu(r.height) : null, masa: r ? liczbaZZapisu(r.weight) : null };
  }

  function wierszePoZmianie(wiersze) {
    return wiersze.map(function (p) {
      if (p.nowe === p.miesiace) return p.r;
      var kopia = Object.assign({}, p.r);
      if (kopia.ageMonths != null || kopia.months == null) kopia.ageMonths = p.nowe;
      if (kopia.months != null) kopia.months = p.nowe;
      if (kopia.ageYears != null) kopia.ageYears = p.nowe / 12;
      return kopia;
    });
  }

  /* Zapis z tą samą datą urodzenia, w którym pomiar z dniem ma inny wiek niż wynika z dnia i tej daty, np. bo przy
     poprawce daty wieku nie przeliczono. Różnica jednego miesiąca to zaokrąglenie. Aplikacja nie wie, czy zły jest
     wiek, czy dzień, więc nic nie zmienia i prosi o sprawdzenie. null: wszystko się zgadza. */
  function niezgodneZData(zapis, plan, wizyta, dobISO) {
    var wynik = Object.assign({}, plan.wynik, { przeliczone: 0, bezDnia: 0, przedUrodzeniem: 0, punktyGh: 0, dni: [],
      tylkoSprawdz: true, niezgodne: 0, niezgodnePunkty: 0 });
    function niezgodny(p) {
      var wiek = p.miesiace === null || p.wzrost === null && p.masa === null ? null : wiekWDniu(dobISO, p.dzien);
      if (wiek && wiek.przedUrodzeniem) wynik.przedUrodzeniem += 1;
      return !!wiek && !wiek.przedUrodzeniem && Math.abs(wiek.totalMonths - p.miesiace) > 1;
    }
    wynik.niezgodne = plan.znane.filter(function (p) { return !p.gh && niezgodny(p); }).length;
    ['ghTherapyPoints', 'obesityTherapyPoints', 'bisphosTherapyPoints'].forEach(function (nazwa) {
      var lista = Array.isArray(zapis[nazwa]) ? zapis[nazwa] : [];
      if (nazwa === 'obesityTherapyPoints' && lista.some(zDziennika)) return;
      wynik.niezgodnePunkty += planPunktow(lista, dobISO).punkty.filter(function (p) {
        return !plan.znane.some(function (inny) { return !inny.gh && tenSamPomiar(inny, p); }) && niezgodny(p);
      }).length;
    });
    if (wynik.niezgodne && !wizyta.dzien && wizyta.miesiace !== null && (wizyta.wzrost !== null || wizyta.masa !== null)) wynik.bezDnia = 1;
    return wynik.niezgodne || wynik.niezgodnePunkty || wynik.przedUrodzeniem ? wynik : null;
  }

  /* Wcześniejsza ocena pokwitania (G, Th, P) ma własny dzień i wiek (decyzja właściciela 2026-12-29). Reguła jak przy
     pomiarze: pewny dzień daje wiek z nowej daty, a bez dnia albo z dniem sprzed urodzenia wiek zostaje. Stadium i dzień
     się nie zmieniają. Uzupełnia liczby ocen w `wynik` i zwraca nowy wiek w miesiącach. */
  function wiekOceny(ocena, dobISO, wynik, inny) {
    if (typeof ocena.ageMonths !== 'number') return ocena.ageMonths;
    var wiek = wiekWDniu(dobISO, ocena.observedAtISO), nowe = inny != null ? inny : wiek && !wiek.przedUrodzeniem ? wiek.totalMonths : null;
    if (nowe === null) wynik[wiek ? 'ocenyPrzedUrodzeniem' : 'ocenyBezDnia'] += 1;
    else if (nowe !== ocena.ageMonths) wynik.oceny += 1;
    return nowe === null ? ocena.ageMonths : nowe;
  }

  /* Oceny w zapisanej wizycie. Ocena bez dnia, zbadana na tej wizycie w jej wieku `stare` (starszy zapis nie ma
     znacznika zbadanych osi), idzie za wizytą, gdy wiek wizyty `nowe` jest pewny (inaczej null). Zwraca ten sam obiekt, gdy nic się nie zmienia. */
  function ocenyZapisu(user, dobISO, wynik, stare, nowe) {
    var badanie = user.pubertyAssessment, osie = badanie && badanie.observations, znacznik = user.pubertyAssessmentVisit;
    if (!osie || badanie.version !== 1) return badanie;
    var zbadane = znacznik && Array.isArray(znacznik.currentAxes) ? znacznik.currentAxes : null, zmiany = {};
    ['G', 'Th', 'P'].forEach(function (os) {
      var o = osie[os];
      if (!o || typeof o !== 'object') return;
      var tejWizyty = !o.observedAtISO && o.source === 'clinician-entry' && (!zbadane || zbadane.indexOf(os) >= 0) && o.ageMonths === stare;
      var po = wiekOceny(o, dobISO, wynik, tejWizyty ? nowe : null);
      if (po !== o.ageMonths) zmiany[os] = Object.assign({}, o, { ageMonths: po });
    });
    return Object.keys(zmiany).length ? Object.assign({}, badanie, { observations: Object.assign({}, osie, zmiany) }) : badanie;
  }

  /* Szkic nowej wizyty z danych zapisanej wizyty i daty urodzenia z kartoteki. Zwraca
     { payload, summary }; `summary` to null, gdy nie ma o czym mówić. Podany zapis zostaje bez zmian. */
  function recalculateRecord(zapis, dobISO) {
    var user = zapis && zapis.user;
    if (!user || parseDobInput(dobISO, null).status !== 'ok') return { payload: zapis, summary: null };
    var maWiek = liczbaZZapisu(user.age) !== null || liczbaZZapisu(user.ageMonths) !== null;
    var dzienWizyty = zapis.visit && zapis.visit.origin === 'explicit' && zapis.visit.clinicalDateISO;
    var wizyta = { uid: user.measurementUid || '', gh: '', dzien: user.measuredAtISO || dzienZWizyty(user, dzienWizyty),
      miesiace: maWiek ? Math.round((Number(user.age) || 0) * 12 + (Number(user.ageMonths) || 0)) : null,
      wzrost: liczbaZZapisu(user.height), masa: liczbaZZapisu(user.weight) };
    function lista(sekcja) {
      var dane = zapis[sekcja] && zapis[sekcja].data;
      return dane && Array.isArray(dane.measurements) ? dane.measurements.map(wierszZapisu) : null;
    }
    var sekcje = ['advanced', 'growthBasic'].map(function (nazwa) { return { nazwa: nazwa, wiersze: lista(nazwa) }; });
    var spozycie = zapis.intake && Array.isArray(zapis.intake.history) ? zapis.intake.history.map(wierszZapisu) : null;
    var plan = planPomiarow([[wizyta]].concat(sekcje.map(function (x) { return x.wiersze || []; }), [spozycie || []]),
      zapis.ghTherapyPoints, dobISO);
    if (user.dobISO === dobISO) return { payload: zapis, summary: niezgodneZData(zapis, plan, wizyta, dobISO) };
    var nowy = Object.assign({}, zapis);
    if (wizyta.nowe !== wizyta.miesiace) {
      nowy.user = Object.assign({}, user, { age: Math.floor(wizyta.nowe / 12), ageMonths: wizyta.nowe % 12 });
      if (user.ageWeeks != null || weeksApplicable(wizyta.nowe)) nowy.user.ageWeeks = weeksApplicable(wizyta.nowe) && wizyta.wiek ? wizyta.wiek.weeks : null;
    }
    var oceny = ocenyZapisu(user, dobISO, plan.wynik, wizyta.miesiace, wizyta.wiek ? wizyta.nowe : null);
    if (oceny !== user.pubertyAssessment) nowy.user = Object.assign({}, nowy.user, { pubertyAssessment: oceny });
    sekcje.forEach(function (x) {
      if (!zapis[x.nazwa]) return;
      var sekcja = nowy[x.nazwa] = Object.assign({}, zapis[x.nazwa]);
      if (sekcja.boneAgeContext) sekcja.boneAgeContext = przeniesKontekstKostny(sekcja.boneAgeContext, plan);
      if (!sekcja.data) return;
      sekcja.data = Object.assign({}, sekcja.data);
      if (sekcja.data.boneAgeContext) sekcja.data.boneAgeContext = przeniesKontekstKostny(sekcja.data.boneAgeContext, plan);
      if (sekcja.data.currentAgeMonths === wizyta.miesiace && wizyta.miesiace !== null) sekcja.data.currentAgeMonths = wizyta.nowe;
      if (x.wiersze) sekcja.data.measurements = wierszePoZmianie(x.wiersze);
    });
    if (spozycie) nowy.intake = Object.assign({}, zapis.intake, { history: wierszePoZmianie(spozycie) });
    if (plan.punkty.length) nowy.ghTherapyPoints = zapis.ghTherapyPoints.map(function (p) {
      var ruch = plan.punkty.filter(function (x) { return x.punkt === p; })[0];
      return ruch ? przeniesPunkt(ruch) : p;
    });
    if (Array.isArray(zapis.bisphosTherapyPoints)) {
      nowy.bisphosTherapyPoints = przeliczPunktyLeczenia('punktyBisfosfonianow', zapis.bisphosTherapyPoints, plan.wynik).lista;
    }
    // Zapis nie mówi, czy pacjent ma dziennik leczenia otyłości. Punkty zostają, aż sprawdzi to otwarcie wizyty.
    return { payload: nowy, summary: recalculateObesityPoints(zapis.obesityTherapyPoints, plan.wynik, null).summary };
  }

  /* Zapis wizyty z wiekiem według `dobISO`, tylko do porównania na ekranie (decyzja właściciela 2026-12-29). Punkty
     leczenia idą za wiekiem wizyty, żeby leżały na tej samej osi, a oceny pokwitania jak w formularzu. null: dzień jest niepewny albo
     sprzed urodzenia, albo zapisany wiek nie zgadza się z `dobISO`. `scisle`: zapis z tą samą datą też musi mieć dzień. */
  function visitUnderBirthDate(zapis, dobISO, dzienPomiaru, dzienWizyty, scisle) {
    var user = zapis.user || {}, taSama = user.dobISO === dobISO;
    var lata = liczbaZZapisu(user.age), miesiace = liczbaZZapisu(user.ageMonths);
    var stare = lata === null && miesiace === null ? null : Math.round((lata || 0) * 12 + (miesiace || 0));
    var wiek = wiekWDniu(dobISO, dzienPomiaru || (taSama ? dzienWizyty : dzienZWizyty(user, dzienWizyty)));
    if (taSama && !wiek) return scisle ? null : zapis;
    if (!wiek || wiek.przedUrodzeniem || taSama && stare !== null && stare !== wiek.totalMonths) return null;
    var nowe = wiek.totalMonths, roznica = stare === null ? 0 : nowe - stare;
    if (taSama || !user.dobISO && stare === nowe) return zapis;
    function przesun(mies, dzien) {
      var wDniu = wiekWDniu(dobISO, dzien);
      return wDniu && !wDniu.przedUrodzeniem ? wDniu.totalMonths : Math.max(0, mies + roznica);
    }
    var kopia = Object.assign({}, zapis, { user: Object.assign({}, user, { dobISO: dobISO, age: Math.floor(nowe / 12),
      ageMonths: nowe % 12, ageWeeks: weeksApplicable(nowe) ? wiek.weeks : null }) });
    ['ghTherapyPoints', 'obesityTherapyPoints'].forEach(function (nazwa) {
      if (!Array.isArray(zapis[nazwa])) return;
      kopia[nazwa] = zapis[nazwa].map(function (p) {
        if (!p || typeof p !== 'object') return p;
        var opis = opisPunktu(p), po = przesun(opis.miesiace, opis.dzien);
        return Object.assign({}, p, { ageYears: Math.floor(po / 12), ageMonths: po % 12 });
      });
    });
    if (user.pubertyAssessment) kopia.user.pubertyAssessment = ocenyZapisu(user, dobISO, planPomiarow([], [], dobISO).wynik, stare, nowe);
    ['pubertyAssessmentVisit', 'visit'].forEach(function (nazwa) {
      var znacznik = user[nazwa], odniesienie = znacznik && znacznik.reference;
      if (odniesienie && typeof odniesienie.ageMonths === 'number') kopia.user[nazwa] = Object.assign({}, znacznik,
        { reference: Object.assign({}, odniesienie, { ageMonths: Math.max(0, odniesienie.ageMonths + roznica) }) });
    });
    return kopia;
  }

  var TABELE = [
    { wiersze: '#advMeasurements .measure-row', pola: ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'] },
    { wiersze: '#basicGrowthMeasurements .measure-row', pola: ['.bg-age-years', '.bg-age-months', '.bg-height', '.bg-weight'] },
    { wiersze: '#intakeMeasurements .measure-row-intake', pola: ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'] }
  ];
  /* Wiek sprzed przeliczenia. Po powrocie do poprzedniej daty wraca dokładnie to, co było w polach. */
  var sprzedZmiany = new WeakMap();
  var punktySprzedZmiany = new Map();
  var ocenySprzedZmiany = new Map();
  var znanaData = null;
  /* Data, według której zostały wieki pomiarów, gdy późniejszej zmiany nie przeliczono. */
  var dataPomiarow;

  function wierszFormularza(el, pola, dobISO) {
    var p = pola.map(function (sel) { return el.querySelector(sel); });
    if (!p[0] || !p[1] || el.dataset.locked === 'true') return null;
    var lata = liczbaZZapisu(p[0].value), miesiace = liczbaZZapisu(p[1].value), bylo = sprzedZmiany.get(el);
    var dzien = el.dataset.measurementDate || (typeof w.vildaBasicGrowthRowDay === 'function' && w.vildaBasicGrowthRowDay(el)) || '';
    if (bylo && (p[0].value !== bylo.po[0] || p[1].value !== bylo.po[1] || dzien !== bylo.dzien)) { sprzedZmiany.delete(el); bylo = null; }
    var powrot = bylo && bylo.data === dobISO ? bylo.przed : null;
    return { el: el, pola: p, powrotPol: powrot, uid: el.dataset.measurementUid || '',
      gh: el.dataset.ghId || '', lustro: el.dataset.ghSync === 'true',
      dzien: dzien,
      powrot: powrot ? (Number(powrot[0]) || 0) * 12 + (Number(powrot[1]) || 0) : null,
      miesiace: lata === null && miesiace === null ? null : Math.round((lata || 0) * 12 + (miesiace || 0)),
      wzrost: liczbaZZapisu(p[2] && p[2].value), masa: liczbaZZapisu(p[3] && p[3].value) };
  }

  /* Oba pola wieku razem, potem zdarzenia: sparowany wiersz spożycia i obliczenia dostają pełny wiek. */
  function wpiszWiek(p, poprzedniaData) {
    var wartosci = p.powrotPol || [String(Math.floor(p.nowe / 12)), String(p.nowe % 12)];
    var przed = [p.pola[0].value, p.pola[1].value], bylo = sprzedZmiany.get(p.el);
    if ((Number(przed[0]) || 0) * 12 + (Number(przed[1]) || 0) === p.nowe && !p.powrotPol) return;
    p.pola[0].value = wartosci[0];
    p.pola[1].value = wartosci[1];
    if (p.powrotPol) sprzedZmiany.delete(p.el);
    else sprzedZmiany.set(p.el, bylo ? { data: bylo.data, dzien: p.dzien, przed: bylo.przed, po: wartosci }
      : { data: poprzedniaData, dzien: p.dzien, przed: przed, po: wartosci });
    [0, 1].forEach(function (i) {
      if (przed[i] === wartosci[i]) return;
      ['input', 'change'].forEach(function (typ) { p.pola[i].dispatchEvent(new Event(typ, { bubbles: true })); });
    });
  }

  /* Poprawiana wizyta, której wieku nie da się policzyć z nowej daty. Historia z nowym wiekiem przy starym wieku
     bieżącego pomiaru dałaby fałszywe tempo, więc wtedy nie zmienia się nic. */
  function biezacyNiepewny(dobISO) {
    var pomiar = pomiarOdtworzony(dobISO), user = pomiar && rekordWczytany().user;
    if (!pomiar || pomiar.zDaty || user.dobISO === dobISO || liczbaZZapisu(wartoscPola('height')) === null && liczbaZZapisu(wartoscPola('weight')) === null) return null;
    var doba = pomiar.measuredOn, wiek = doba && wiekWDniu(dobISO, doISO(doba.getFullYear(), doba.getMonth() + 1, doba.getDate()));
    var przed = !!(wiek && wiek.przedUrodzeniem);
    return Object.assign(planPomiarow([], [], dobISO).wynik, { biezacyNiepewny: !przed, przedUrodzeniem: przed ? 1 : 0, wstrzymane: true });
  }

  /* DocPro nie ma tabeli spożycia, ale jego historia idzie z zapisem sesji z powrotem na Start. Ostatni wiersz bez
     dnia i identyfikatora o masie i wzroście z formularza to bieżący pomiar. */
  function spozycieBezTabeli() {
    if (pole('intakeMeasurements')) return { historia: [] };
    var wiersze = (Array.isArray(w.intakeHistory) ? w.intakeHistory : []).map(wierszZapisu), wzrost = liczbaZZapisu(wartoscPola('height')), masa = liczbaZZapisu(wartoscPola('weight'));
    var biezacy = wiersze.filter(function (p) { return !p.uid && !p.gh && !p.dzien && p.wzrost === wzrost && p.masa === masa; }).pop();
    return { historia: wiersze.filter(function (p) { return p !== biezacy; }), zapisz: function (plan) {
      var sesja = w.VildaDataImportExport;
      if (sesja && sesja.recalculateRestoredIntake) sesja.recalculateRestoredIntake(function (historia) {
        return wierszePoZmianie(historia.map(wierszZapisu).map(function (p) {
          var znane = plan.znane.filter(function (inny) { return tenSamPomiar(inny, p); });
          p.nowe = new Set(znane.map(function (x) { return x.nowe; })).size === 1 ? znane[0].nowe : p.miesiace;
          return p;
        }));
      });
      if (biezacy) biezacy.nowe = Math.round((liczbaZZapisu(wartoscPola(ID.years)) || 0) * 12 + (liczbaZZapisu(wartoscPola(ID.months)) || 0));
      if (wiersze.every(function (p) { return p.nowe === p.miesiace; })) return;
      w.intakeHistory = wierszePoZmianie(wiersze);
      w.intakeEstimatedKcalPerDay = null;
    } };
  }

  function przeliczPomiaryFormularza(dobISO, poprzedniaData) {
    var d = dok();
    if (!d || typeof d.querySelectorAll !== 'function') return null;
    var niepewny = biezacyNiepewny(dobISO);
    if (niepewny) return niepewny;
    var tabele = TABELE.map(function (t) {
      return Array.from(d.querySelectorAll(t.wiersze)).map(function (el) { return wierszFormularza(el, t.pola, dobISO); })
        .filter(Boolean);
    });
    var punkty = Array.isArray(w.ghTherapyPoints) ? w.ghTherapyPoints : [];
    // Bez zapisu punktów przez ich moduł punkt i jego wiersze zostają razem, a lekarz ma je sprawdzić.
    var modul = w.VildaGhPunkty && typeof w.VildaGhPunkty.zapisz === 'function' ? w.VildaGhPunkty : null;
    var spozycie = spozycieBezTabeli();
    var plan = planPomiarow(tabele.concat([spozycie.historia]), punkty, dobISO, !modul);
    if (spozycie.zapisz) spozycie.zapisz(plan);
    jednaPrezentacja(function () {
      tabele.forEach(function (tabela) {
        tabela.forEach(function (p) { if (!p.lustro && p.nowe !== p.miesiace) wpiszWiek(p, poprzedniaData); });
      });
      if (modul && plan.punkty.length) modul.zapisz(punkty.map(function (p) {
        var ruch = plan.punkty.filter(function (x) { return x.punkt === p; })[0];
        return ruch ? przeniesPunkt(ruch) : p;
      }));
      // Wiersz punktu GH przepisuje most z listy punktów, ale w ukrytym oknie nie robi tego w tabeli spożycia. Bez
      // zdarzeń, bo te znaczyłyby zmianę punktu z wiersza.
      var lustra = [].concat.apply([], tabele).filter(function (p) { return p.lustro && p.nowe !== p.miesiace; });
      lustra.forEach(function (p) {
        p.pola[0].value = String(Math.floor(p.nowe / 12));
        p.pola[1].value = String(p.nowe % 12);
      });
      if (lustra.length && typeof w.debouncedIntakeCalc === 'function') w.debouncedIntakeCalc();
      LECZENIA.forEach(function (leczenie) { przeliczLeczenieFormularza(leczenie, plan.wynik, poprzedniaData); });
      przeliczOcenyFormularza(plan.wynik, poprzedniaData);
    });
    return plan.wynik;
  }

  /* Listę zapisuje tylko moduł leczenia. Na Starcie nie ma monitorów: lista otyłości ma tam zapis w module
     dziennika, a lista bisfosfonianów nie ma żadnego, więc jej punkty zostają z prośbą o sprawdzenie. */
  var LECZENIA = [
    { rodzaj: 'punktyOtylosci', lista: 'obesityTherapyPoints', zapis: function () {
      var dziennik = w.VildaDziennikOtylosci;
      if (typeof w.obesityTherapyMonitorSetPoints === 'function') return w.obesityTherapyMonitorSetPoints;
      return dziennik && typeof dziennik.ustawListe === 'function' ? function (lista) {
        dziennik.ustawListe(w, lista);
        dok().dispatchEvent(new CustomEvent('vilda:therapy-points-changed', { detail: { source: 'obesity' } }));
      } : null;
    }, bezZapisu: function (lista) {
      var dziennik = w.VildaDziennikOtylosci, wpisy = dziennik && dziennik.punktyWczytanego && dziennik.punktyWczytanego();
      return !!(wpisy && wpisy.length) || lista.some(zDziennika);
    } },
    { rodzaj: 'punktyBisfosfonianow', lista: 'bisphosTherapyPoints', zapis: function () {
      return typeof w.bisphosTherapyMonitorSetPoints === 'function' ? w.bisphosTherapyMonitorSetPoints : null;
    } }
  ];

  /* Wiek punktu mógł zostać według jeszcze wcześniejszej daty, gdy inne okno nie miało modułu tego leczenia. Powrót do
     `dobISO` nie może go wtedy przywrócić. Różnica jednego miesiąca to zaokrąglenie. */
  function policzonyZDaty(miesiace, dobISO, dzien) {
    var wiek = dobISO && wiekWDniu(dobISO, dzien);
    return !!wiek && !wiek.przedUrodzeniem && Math.abs(wiek.totalMonths - miesiace) <= 1;
  }

  function przeliczLeczenieFormularza(leczenie, wynik, poprzedniaData) {
    var lista = w[leczenie.lista], zapis = leczenie.zapis();
    if (!Array.isArray(lista) || !lista.length) return;
    function klucz(p) { return p.gh && leczenie.rodzaj + ' ' + p.gh; }
    var po = przeliczPunktyLeczenia(leczenie.rodzaj, lista, wynik, {
      bezZapisu: !zapis || !!leczenie.bezZapisu && leczenie.bezZapisu(lista),
      powrot: function (p) {
        var bylo = punktySprzedZmiany.get(klucz(p));
        return bylo && bylo.po === p.miesiace && bylo.dzien === p.dzien && bylo.data === wynik.dobISO ? bylo.przed : null;
      }
    });
    if (!po.zmiany.length) return;
    po.zmiany.forEach(function (p) {
      var bylo = punktySprzedZmiany.get(klucz(p));
      if (p.powrotPol || !klucz(p)) punktySprzedZmiany.delete(klucz(p));
      else punktySprzedZmiany.set(klucz(p), Object.assign(bylo && bylo.po === p.miesiace && bylo.dzien === p.dzien ? bylo
        : { data: policzonyZDaty(p.miesiace, poprzedniaData, p.dzien) ? poprzedniaData : null, dzien: p.dzien, przed: { miesiace: p.miesiace, ageYears: p.punkt.ageYears, ageMonths: p.punkt.ageMonths } }, { po: p.nowe }));
    });
    zapis(po.lista);
  }

  /* Oceny z wcześniejszych wizyt. Ocenę z tej wizyty prowadzi jej własny moduł, razem z wiekiem wizyty. */
  function przeliczOcenyFormularza(wynik, poprzedniaData) {
    var stan = w.VildaPubertyAssessmentState;
    if (!stan || typeof stan.recalculateHistoricalAges !== 'function') return;
    var zmiana = false;
    stan.recalculateHistoricalAges(function (os, ocena) {
      var bylo = ocenySprzedZmiany.get(os), dzien = ocena.observedAtISO;
      if (bylo && (bylo.po !== ocena.ageMonths || bylo.dzien !== dzien)) { ocenySprzedZmiany.delete(os); bylo = null; }
      var powrot = bylo && bylo.data === wynik.dobISO ? bylo.przed : null, po = wiekOceny(ocena, wynik.dobISO, wynik, powrot);
      if (powrot !== null) ocenySprzedZmiany.delete(os);
      else if (po !== ocena.ageMonths) ocenySprzedZmiany.set(os, { data: bylo ? bylo.data : poprzedniaData, dzien: dzien, przed: bylo ? bylo.przed : ocena.ageMonths, po: po });
      zmiana = zmiana || po !== ocena.ageMonths;
      return po;
    });
    // Etap wchodzi do normy tempa. Karta poprzedniego pomiaru narysowała się już przy zmianie wieku.
    if (zmiana && typeof w.updatePrevSummaryDiff === 'function') w.updatePrevSummaryDiff();
  }

  /* Data wpisana przez lekarza zmienia wiek tego samego pomiaru, więc wiek kostny tej wizyty zostaje przy niej. Wyjątek:
     w odtworzonej wizycie bez Gabinetu wpisano już nową masę albo wzrost, czyli to nowy pomiar. */
  function odswiezPoWpisie(wejscie) {
    var kosc = w.VildaBoneAge, wizyta = w.VildaVisitContext?.homeEncounterState?.();
    if (programowyWpis(wejscie) || !kosc?.visitReaged || !wizyta && trybPomiaru() && !pomiarNiezmieniony(rekordWczytany())) return odswiez();
    return kosc.visitReaged(function () { return odswiez(); });
  }

  /* Aplikacja prosi o tę drogę, gdy nie zna dnia pomiaru: wyczyść datę i wpisz wiek. To poprawka tej samej wizyty, więc
     jej wiek kostny zostaje. Kończy ją nowa data, inna wizyta albo, bez Gabinetu, nowy pomiar. Znacznik w sesji karty
     przenosi ją do drugiego okna tej wizyty i przez F5. Nie ma nazwiska ani daty urodzenia, ale ma dane o zdrowiu: numer
     wizyty, wieki pomiarów, ocen i punktów leczenia, a przy wierszu bez identyfikatora jego dzień albo wzrost i masę.
     Usuwa go blokada konta (vilda_auth_ui.js, vildaClearTabWorkState) i wyczyszczenie danych. */
  var KLUCZ_POPRAWKI_WIEKU = 'vildaDobPoprawkaWiekuV1';
  var poprawkaWieku = null;

  function zacznijPoprawkeWieku() {
    if (!ostatniaInformacja || !ostatniaInformacja.wstrzymane) return;
    podejmijPoprawkeWieku({ wizyta: wizytaZnacznika(), wiek: wiekZPol(), dawne: dawneWieki(),
      przedUrodzeniem: ostatniaInformacja.przedUrodzeniem });
    try { w.sessionStorage.setItem(KLUCZ_POPRAWKI_WIEKU, JSON.stringify(poprawkaWieku.stan)); } catch (e) { zgloc('poprawka-wieku', e); }
  }

  function podejmijPoprawkeWieku(stan) {
    var rekord = rekordWczytany();
    function wizyta() { var x = w.VildaVisitContext?.homeEncounterState?.(); return x ? x.visitId : null; }
    var start = wizyta();
    poprawkaWieku = function () {
      return !wartoscPola(ID.dob).trim() && wizyta() === start && rekordWczytany() === rekord && (start !== null || pomiarNiezmieniony(rekord));
    };
    poprawkaWieku.stan = stan;
    poprawkaWieku.pola = polaWieku();
    w.VildaBoneAge?.correctVisitAge?.(poprawkaWieku);
  }

  function poprawkaWSesji() {
    try { return w.sessionStorage.getItem(KLUCZ_POPRAWKI_WIEKU); } catch (_) { return null; }
  }

  function skonczPoprawkeWieku(koniecWizyty) {
    poprawkaWieku = null;
    // DocPro nie dostaje zdarzenia o zakończeniu wizyty ani o wczytaniu innej, więc Start zdejmuje komunikat także tam.
    var ramki = [];
    try { if (w.parent && w.parent !== w) ramki = Array.from(w.parent.frames); } catch (_) { /* aplikacja osadzona w obcej stronie */ }
    ramki.forEach(function (ramka) {
      try { if (ramka !== w) ramka.VildaDobAge?.endAgeCorrection?.(!!koniecWizyty && !!pole('intakeMeasurements')); } catch (_) { /* ramka spoza aplikacji */ }
    });
    if (poprawkaWSesji() === null) return;
    try { w.sessionStorage.removeItem(KLUCZ_POPRAWKI_WIEKU); } catch (e) { zgloc('poprawka-wieku', e); }
  }

  /* Poprawka skończyła się w drugim oknie. Wczytanie innej wizyty zdejmuje każdy komunikat, bo wszystkie dotyczą poprzedniej. */
  function zdejmijPoprawkeWieku(koniecWizyty) {
    if (!poprawkaWieku && !koniecWizyty) return;
    poprawkaWieku = null;
    pokazInformacje(null);
  }

  /* Po odtworzeniu sesji: ta sama wizyta w drugim oknie, po powrocie na Start albo po F5. */
  function wznowPoprawkeWieku(proba) {
    var stan;
    try { stan = JSON.parse(poprawkaWSesji()); } catch (_) { return; }
    if (!stan || !stan.dawne) return;
    if (odtwarzanieTrwa()) {
      if (proba < 40) w.setTimeout(function () { wznowPoprawkeWieku(proba + 1); }, 250);
      return;
    }
    if (stan.wizyta !== wizytaZnacznika() || wartoscPola(ID.dob).trim() || w.VildaVisitContext?.homeEncounterState?.()?.mode === 'browse') return;
    podejmijPoprawkeWieku(stan);
    prosbaPoprawkiWieku('wznowienie');
  }

  function polaWieku() { return wartoscPola(ID.years) + ';' + wartoscPola(ID.months); }

  function wiekZPol() {
    var lata = liczbaZZapisu(wartoscPola(ID.years)), miesiace = liczbaZZapisu(wartoscPola(ID.months));
    return lata === null && miesiace === null ? null : Math.round((lata || 0) * 12 + (miesiace || 0));
  }

  function wiekiHistorii() {
    var d = dok(), wiersze = [];
    TABELE.slice(0, 2).some(function (t) {
      wiersze = Array.from(d.querySelectorAll(t.wiersze)).map(function (el) { return wierszFormularza(el, t.pola, null); })
        .filter(function (p) { return p && p.miesiace !== null && (p.wzrost !== null || p.masa !== null); });
      return wiersze.length;
    });
    // Wiersz punktu GH poprawia się tylko w punkcie, więc liczy się tam.
    return wiersze.filter(function (p) { return !p.lustro; })
      .map(function (p) { return [p.uid || p.dzien || p.wzrost + '/' + p.masa, p.miesiace]; });
  }

  function wiekiPunktow(lista) {
    return (Array.isArray(w[lista]) ? w[lista] : []).map(function (p, i) {
      return [String(p.id || p.dateISO || i), Math.round((Number(p.ageYears) || 0) * 12 + (Number(p.ageMonths) || 0))];
    });
  }

  /* Oceny z wcześniejszych wizyt, z dniem i bez dnia (trzecia wartość: czy jest dzień). Ten sam odczyt co przy przeliczaniu, bez zmiany wieku. */
  function wiekiOcen() {
    var oceny = [], stan = w.VildaPubertyAssessmentState;
    if (stan && typeof stan.recalculateHistoricalAges === 'function') stan.recalculateHistoricalAges(function (os, ocena) {
      if (typeof ocena.ageMonths === 'number') oceny.push([os, ocena.ageMonths, !!ocena.observedAtISO]);
      return ocena.ageMonths;
    });
    return oceny;
  }

  function dawneWieki() {
    return { historia: wiekiHistorii(), punktyGh: wiekiPunktow('ghTherapyPoints'), punktyOtylosci: wiekiPunktow('obesityTherapyPoints'),
      punktyBisfosfonianow: wiekiPunktow('bisphosTherapyPoints'), oceny: wiekiOcen() };
  }

  /* Aplikacja nie zna dnia bieżącego pomiaru, więc wieku historii sama nie zmienia. Dopóki wieku nie wpisano, zostaje
     pierwotna prośba. Potem prosi o pomiary, punkty leczenia i oceny pokwitania, które mają jeszcze dawny wiek. */
  function prosbaPoprawkiWieku(wpisany) {
    if (!poprawkaWieku || odtwarzanieTrwa() || !poprawkaWieku()) return;
    var stan = poprawkaWieku.stan, wiek = wiekZPol();
    // Same miesiące u starszego dziecka to wpis w trakcie.
    var niepelny = wiek === null || stan.wiek >= 12 && liczbaZZapisu(wartoscPola(ID.years)) === null;
    // Aplikacja sama powtarza zdarzenia pól; wpisem jest dopiero zmiana ich treści.
    if (polaWieku() !== poprawkaWieku.pola) poprawkaWieku.wpisano = true;
    if (wpisany === 'wpis' && !poprawkaWieku.wpisano) return;
    if (!niepelny && !wpisany || !niepelny && wpisany === 'historia' && wiek === stan.wiek) return;
    var wynik = planPomiarow([], [], null).wynik;
    if (niepelny || wpisany === 'wznowienie' && wiek === stan.wiek) {
      Object.assign(wynik, { biezacyNiepewny: !stan.przedUrodzeniem, przedUrodzeniem: stan.przedUrodzeniem, wstrzymane: true });
    } else if (wiek !== stan.wiek) {
      var teraz = dawneWieki();
      wynik.dawne = {};
      Object.keys(teraz).forEach(function (rodzaj) {
        var dawne = teraz[rodzaj].filter(function (p) {
          return (stan.dawne[rodzaj] || []).some(function (x) { return x[0] === p[0] && x[1] === p[1]; });
        });
        wynik.dawne[rodzaj] = dawne.length;
        if (rodzaj === 'oceny') wynik.dawne.ocenyZDniem = dawne.filter(function (p) { return p[2]; }).length;
      });
    }
    pokazInformacje(wynik);
  }

  /* Zakończony wpis daty (zdarzenie `change`). Data w trakcie pisania niczego nie przelicza. */
  function poZmianieDaty(dobISO) {
    var wejscie = pole(ID.dob), poprzednia = dataPomiarow === undefined ? znanaData : dataPomiarow;
    if (!wejscie) return;
    if (!programowyWpis(wejscie)) { oznaczRozpoczetaZmiane(false); dokonczona = null; }
    znanaData = dobISO;
    if (dobISO === poprzednia) {
      if (dataPomiarow !== undefined) pokazInformacje(null);
      dataPomiarow = undefined;
      return;
    }
    if (!programowyWpis(wejscie)) przeliczIOpisz(dobISO, poprzednia);
  }

  function przeliczIOpisz(dobISO, poprzednia) {
    try {
      var wynik = przeliczPomiaryFormularza(dobISO, poprzednia);
      dataPomiarow = wynik && wynik.wstrzymane ? poprzednia : undefined;
      if (wynik && !wynik.wstrzymane) {
        var naStarcie = przeliczNaStarcie(dobISO, poprzednia, wynik);
        // Start bez danych wizyty (F5 w DocPro) dokończy przeliczenie sam, gdy je dostanie.
        if (naStarcie) wynik = naStarcie;
        else oznaczRozpoczetaZmiane(true);
        oznaczBisfosfoniany(!!wynik.punktyBisfosfonianow && !LECZENIA[1].zapis());
      }
      pokazInformacje(wynik);
    } catch (e) { zgloc('wiek-pomiarow', e); }
  }

  function programowyWpis(wejscie) {
    return zRekordu(wejscie) || w.__vildaPersistRestoring === true || w.__vildaLustroWpis === true;
  }

  /* Historię spożycia tej samej wizyty trzyma Start, także gdy datę wpisano w DocPro. null: Start nie ma jeszcze danych. */
  function przeliczNaStarcie(dobISO, poprzednia, wynik) {
    if (pole('intakeMeasurements') || !w.parent || w.parent === w) return wynik;
    var powloka = w.parent.VildaShell;
    if (!powloka || !powloka.captureHomeVisitWriter) return wynik;
    var zapis = powloka.captureHomeVisitWriter(w), start = zapis && zapis.isCurrent() && zapis.home.VildaDobAge;
    return start && start.recalculateFromDocPro ? start.recalculateFromDocPro(dobISO, poprzednia, wynik) : null;
  }

  /* Wpis z drugiego okna tej samej wizyty: zapis sesji należy do okna, w którym zmieniono datę. */
  function recalculateFromDocPro(dobISO, poprzednia, wynik) {
    if (odtwarzanieTrwa() || ![ID.years, ID.months, 'weight', 'height'].some(function (id) { return liczbaZZapisu(wartoscPola(id)) !== null; })) return null;
    var lustro = w.__vildaLustroWpis, razem = Object.assign({}, wynik);
    w.__vildaLustroWpis = true;
    try {
      var tu = przeliczPomiaryFormularza(dobISO, poprzednia);
      znanaData = dobISO;
      if (typeof w.vildaFlushPendingIntakeForVisit === 'function') w.vildaFlushPendingIntakeForVisit();
      if (tu) ['przeliczone', 'bezDnia', 'przedUrodzeniem', 'oceny', 'ocenyBezDnia', 'ocenyPrzedUrodzeniem'].forEach(function (x) { razem[x] = Math.max(tu[x], wynik[x]); });
    } finally { w.__vildaLustroWpis = lustro; }
    pokazInformacje(razem);
    return razem;
  }

  /* Pełna data zapisuje się w sesji już podczas pisania, a pomiary czekają na koniec wpisu. Znacznik (bez daty)
     pozwala dokończyć przeliczenie po odświeżeniu strony. */
  var KLUCZ_ROZPOCZETEJ_ZMIANY = 'vildaDobPomiaryV1';

  function oznaczRozpoczetaZmiane(tak) {
    try {
      if (tak) w.sessionStorage.setItem(KLUCZ_ROZPOCZETEJ_ZMIANY, '1');
      else w.sessionStorage.removeItem(KLUCZ_ROZPOCZETEJ_ZMIANY);
    } catch (e) { zgloc('rozpoczeta-zmiana', e); }
  }

  function rozpoczetaZmiana() {
    try { return w.sessionStorage.getItem(KLUCZ_ROZPOCZETEJ_ZMIANY) === '1'; } catch (_) { return false; }
  }

  var dokonczona = null;

  function odtwarzanieTrwa() {
    var sesja = w.VildaDataImportExport;
    return w.__vildaPersistRestoring === true || restorePending() || !!(sesja && sesja.isMainSessionRestorePending && sesja.isMainSessionRestorePending());
  }

  function dokonczZmianeDaty(proba) {
    var wejscie = pole(ID.dob), iso = readISO();
    if (!rozpoczetaZmiana()) return;
    // Koniec odtwarzania sesji nie zawsze ma własne zdarzenie po odblokowaniu zapisu, więc czekamy najwyżej 10 s.
    if (odtwarzanieTrwa()) {
      if (proba < 40) w.setTimeout(function () { dokonczZmianeDaty(proba + 1); }, 250);
      return;
    }
    // DocPro zostawia znacznik dla Startu. Swoje pomiary już przeliczyło, a kolejne odtworzenie nie może zdjąć informacji.
    if (!iso || dokonczona === iso) return;
    oznaczRozpoczetaZmiane(false);
    znanaData = iso;
    dokonczona = iso;
    if (!zRekordu(wejscie)) przeliczIOpisz(iso, null);
  }

  /* Start nie ma modułu bisfosfonianów. Gdy zostawił ich punkty bez przeliczenia, robi to DocPro po otwarciu tej samej
     wizyty, a gdy nie może, pokazuje tę samą prośbę. Znacznik nie ma daty, tylko identyfikator wizyty. */
  var KLUCZ_BISFOSFONIANOW = 'vildaDobBisfosfonianyV1';

  function wizytaZnacznika() {
    var id = w.sessionStorage.getItem('vildaCurrentPatientId') || null;
    return 'v:' + (w.VildaVisitContext?.capture?.(null, { patientId: id, readOnly: true })?.visitId || '');
  }

  function oznaczBisfosfoniany(tak) {
    try {
      if (tak) w.sessionStorage.setItem(KLUCZ_BISFOSFONIANOW, wizytaZnacznika());
      else w.sessionStorage.removeItem(KLUCZ_BISFOSFONIANOW);
    } catch (e) { zgloc('bisfosfoniany', e); }
  }

  function wstrzymaneBisfosfoniany() {
    try { return w.sessionStorage.getItem(KLUCZ_BISFOSFONIANOW) === wizytaZnacznika(); } catch (_) { return false; }
  }

  function dokonczBisfosfoniany(proba) {
    var iso = readISO();
    if (!LECZENIA[1].zapis()) {
      // DocPro już je przeliczyło: prośba na Starcie jest nieaktualna.
      if (ostatniaInformacja && ostatniaInformacja.punktyBisfosfonianow && !wstrzymaneBisfosfoniany()) {
        pokazInformacje(Object.assign({}, ostatniaInformacja, { punktyBisfosfonianow: 0 }));
      }
      return;
    }
    if (!wstrzymaneBisfosfoniany()) return;
    if (odtwarzanieTrwa()) {
      if (proba < 40) w.setTimeout(function () { dokonczBisfosfoniany(proba + 1); }, 250);
      return;
    }
    if (!iso || !Array.isArray(w.bisphosTherapyPoints) || !w.bisphosTherapyPoints.length) return;
    try {
      var wynik = planPomiarow([], [], iso).wynik;
      przeliczLeczenieFormularza(LECZENIA[1], wynik, null);
      if (!wynik.punktyBisfosfonianow) oznaczBisfosfoniany(false);
      pokazInformacje(wynik);
    } catch (e) { zgloc('bisfosfoniany', e); }
  }

  function free() { return !!(w.VildaGrowthMode && w.VildaGrowthMode.free && w.VildaGrowthMode.free()); }

  /* Prośba wskazuje miejsce poprawy tam, gdzie ono jest. Na Free historia jest w tym samym formularzu, a punktów leczenia
     nie da się poprawić. Punkt bisfosfonianów można tylko usunąć, więc zostaje sama prośba o sprawdzenie. Wieku oceny
     pokwitania nie da się wpisać. Oceny z dniem nie wolno usuwać: przeliczy ją nowa wizyta po dodaniu daty do
     kartoteki. Na Free nowy pomiar nie bierze daty z kartoteki, więc tam prośba tego nie obiecuje. */
  function prosbyDawnychWiekow(ile) {
    var prosby = [], pro = !free();
    if (ile.historia) prosby.push('Popraw wiek wcześniejszych pomiarów (liczba: ' + ile.historia + ')' + (pro ? ' w Gabinecie, w „Dane i pomiary”.' : '.'));
    if (ile.punktyGh) prosby.push(pro ? 'Popraw wiek punktów leczenia GH (liczba: ' + ile.punktyGh + ') w Karcie pacjenta, w „Punkty leczenia”.'
      : 'Sprawdź wiek punktów leczenia GH (liczba: ' + ile.punktyGh + ').');
    if (ile.punktyOtylosci) prosby.push((pro ? 'Popraw' : 'Sprawdź') + ' wiek punktów leczenia otyłości (liczba: ' + ile.punktyOtylosci + ')' + (pro ? ' w DocPro, w „Leczenie otyłości”.' : '.'));
    if (ile.punktyBisfosfonianow) prosby.push('Sprawdź wiek punktów leczenia bisfosfonianami (liczba: ' + ile.punktyBisfosfonianow + ').');
    if (ile.oceny) prosby.push('Sprawdź wiek wcześniejszych ocen pokwitania (liczba: ' + ile.oceny + ').' + (ile.ocenyZDniem && pro
      ? ' Ocen z podanym dniem nie usuwaj: ich wiek przeliczy nowa wizyta, gdy dodasz datę urodzenia w „Edytuj pacjenta”.' : ''));
    if (prosby.length) prosby.unshift('Zmieniono tylko wiek bieżącego pomiaru' + (ile.historia || ile.punktyGh ? ', więc tempo wzrastania może być błędne.' : '.'));
    return prosby;
  }

  function measurementNotice(wynik) {
    if (!wynik) return { info: '', check: '' };
    var sprawdz = [];
    if (wynik.biezacyNiepewny) sprawdz.push('Nie przeliczono wieku przy pomiarach, bo nie ma pewnego dnia bieżącego pomiaru. Sprawdź jego wiek. Aby go zmienić, wyczyść datę urodzenia i wpisz wiek. Datę dodaj potem w ' + (free() ? '„Edytuj dane pacjenta”.' : '„Edytuj pacjenta”.'));
    if (wynik.dawne) sprawdz = sprawdz.concat(prosbyDawnychWiekow(wynik.dawne));
    if (wynik.niezgodne) sprawdz.push('Wiek przy pomiarach z podanym dniem nie zgadza się z datą urodzenia (liczba: ' + wynik.niezgodne + '). Aplikacja go nie zmieniła. Aby policzyć go od nowa, wybierz ponownie dzień pomiaru w „Dane i pomiary”.');
    if (wynik.niezgodnePunkty) sprawdz.push('Wiek w punktach leczenia nie zgadza się z ich dniem i datą urodzenia (liczba: ' + wynik.niezgodnePunkty + '). Aplikacja go nie zmieniła. Sprawdź go.');
    if (wynik.bezDnia) sprawdz.push('Sprawdź wiek przy pomiarach bez podanego dnia (liczba: ' + wynik.bezDnia + '). Aplikacja go nie zmieniła.');
    if (wynik.przedUrodzeniem) sprawdz.push('Dzień pomiaru jest wcześniejszy niż data urodzenia (liczba pomiarów: ' + wynik.przedUrodzeniem + '). Wieku nie przeliczono. Sprawdź obie daty.');
    [['punktyGh', 'GH'], ['punktyOtylosci', 'otyłości'], ['punktyBisfosfonianow', 'bisfosfonianami']].forEach(function (x) {
      if (wynik[x[0]]) sprawdz.push('Nie przeliczono wieku w punktach leczenia ' + x[1] + ' (liczba: ' + wynik[x[0]] + '). Sprawdź go.');
    });
    if (wynik.ocenyBezDnia) sprawdz.push('Sprawdź wiek przy ocenach pokwitania bez podanego dnia (liczba: ' + wynik.ocenyBezDnia + '). Aplikacja go nie zmieniła.');
    if (wynik.ocenyPrzedUrodzeniem) sprawdz.push('Dzień oceny pokwitania jest wcześniejszy niż data urodzenia (liczba ocen: ' + wynik.ocenyPrzedUrodzeniem + '). Wieku nie przeliczono. Sprawdź obie daty.');
    var data = 'przeliczono według daty urodzenia ' + formatDobDisplay(wynik.dobISO) + '.', info = [];
    if (wynik.przeliczone) info.push('Wiek przy pomiarach z podanym dniem ' + data + ' Liczba pomiarów: ' + wynik.przeliczone + '. Sprawdź wyniki.');
    if (wynik.oceny) info.push('Wiek przy wcześniejszych ocenach pokwitania ' + data + ' Liczba ocen: ' + wynik.oceny + '. Sprawdź wyniki.');
    return {
      info: info.join(' '),
      check: sprawdz.join(' ')
    };
  }

  /* Dopisek przy zapisanej wizycie z inną datą urodzenia niż w kartotece; null, gdy daty są zgodne albo nieznane. */
  function savedBirthDateNote(wizyta, kartoteka) {
    if (![wizyta, kartoteka].every(function (iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso || ''); }) || wizyta === kartoteka) return null;
    return { title: 'Wizyta zapisana ze starą datą urodzenia', text: 'Data w wizycie: ' + formatDobDisplay(wizyta) + '. Data w kartotece: '
      + formatDobDisplay(kartoteka) + '. Wiek i wyniki tej wizyty pozostają bez zmian.' };
  }

  /* Dopisek porównania wizyt. `stan`: { form: data jest z formularza, recalculated: wiek policzono z tej daty,
     both: dotyczy obu porównywanych wizyt }. */
  function comparisonBirthDateNote(wizyta, data, stan) {
    var gdzie = stan.form ? 'formularzu' : 'kartotece';
    return { title: (stan.both ? 'Obie wizyty zapisane ' : 'Wizyta zapisana ') + (wizyta ? 'ze starą datą urodzenia' : 'bez daty urodzenia'),
      text: (wizyta ? 'Data w ' + (stan.both ? 'wizytach: ' : 'wizycie: ') + formatDobDisplay(wizyta) + '. ' : '') + 'Data w ' + gdzie + ': '
        + formatDobDisplay(data) + '. W tym porównaniu ' + (stan.recalculated ? 'wiek policzono z daty w ' + gdzie + '.'
          : 'pozostał wiek zapisany w ' + (stan.both ? 'wizytach.' : 'wizycie.')) };
  }

  var ostatniaInformacja = null;

  /* Osobny element, bo `#dobNote` w Gabinecie jest ukryty. */
  function pokazInformacje(wynik) {
    ostatniaInformacja = wynik;
    var d = dok(), blad = pole(ID.error), tekst = measurementNotice(wynik), el = d && d.getElementById('dobMeasurementsNote');
    if (!el) {
      if (!(tekst.info || tekst.check) || !blad || !blad.parentNode) return false;
      el = d.createElement('div');
      el.id = 'dobMeasurementsNote';
      el.setAttribute('role', 'status');
      [['info', 'vild-dob-note'], ['check', 'vild-dob-error']].forEach(function (x) {
        var czesc = d.createElement('div');
        czesc.className = x[1];
        czesc.dataset.dobMeasurements = x[0];
        el.appendChild(czesc);
      });
      blad.parentNode.insertBefore(el, blad.nextSibling);
    }
    pokaz(el.firstChild, tekst.info);
    pokaz(el.lastChild, tekst.check);
    el.hidden = !(tekst.info || tekst.check);
    return !el.hidden;
  }

  var zamontowano = false;

  function mount() {
    var d = dok();
    if (!d || zamontowano) return false;

    var wejscie = d.getElementById(ID.dob);
    if (!wejscie) return false;
    zamontowano = true;

    /* Data sprzed edycji. Puste albo błędne pole nie zastępuje ostatniej poprawnej daty. */
    wejscie.addEventListener('focus', function () { znanaData = readISO() || znanaData; });
    wejscie.addEventListener('input', function () {
      odswiezPoWpisie(wejscie);
      var iso = readISO();
      if (programowyWpis(wejscie)) return;
      oznaczRozpoczetaZmiane(!!iso && iso !== znanaData);
      if (!wejscie.value.trim()) zacznijPoprawkeWieku();
      else if (iso) skonczPoprawkeWieku();
    });
    wejscie.addEventListener('change', function () {
      /* Po opuszczeniu pola normalizujemy zapis do DD-MM-RRRR, żeby „20082025”
         i „2025-08-20” zostawiły w formularzu tę samą, czytelną postać. */
      var wynik = parseDobInput(wejscie.value, null);
      if (wynik.status === 'ok') wejscie.value = formatDobDisplay(wynik.iso);
      odswiezPoWpisie(wejscie);
      if (wynik.status === 'ok') poZmianieDaty(wynik.iso);
    });

    var czysc = d.getElementById(ID.clear);
    if (czysc) {
      czysc.addEventListener('click', function () {
        clear();
      });
    }

    /* DOB-AGE-2: pole tygodni oraz nasłuch na polach wieku. Ten drugi jest potrzebny,
       bo bez daty urodzenia to wpisane lata i miesiące decydują, czy dziecko jest
       w oknie < 3 mies. i czy wiersz tygodni ma się w ogóle pokazać. Zapora `wTrakcie`
       w odswiez() pilnuje, żeby nasze własne zapisy nie zapętliły tego nasłuchu. */
    var tygodnie = d.getElementById(ID.weeks);
    if (tygodnie) {
      ['input', 'change'].forEach(function (nazwa) {
        tygodnie.addEventListener(nazwa, function () {
          odswiez();
        });
      });
    }
    [ID.years, ID.months].forEach(function (id) {
      var el = d.getElementById(id);
      if (!el) return;
      el.addEventListener('input', function () {
        odswiez();
        prosbaPoprawkiWieku(false);
      });
      el.addEventListener('change', function () {
        w.VildaBoneAge?.settleVisitAge?.();
        prosbaPoprawkiWieku('wpis');
      });
    });

    /* P-ODTWORZ-WIEK: nowa masa albo wzrost w odtworzonej wizycie to nowy pomiar — wiek wraca
       na dziś. Nasłuch działa tylko przy wyborze „Odtwórz", żeby zwykłe wpisywanie pomiarów
       niczego tu nie uruchamiało. */
    ['weight', 'height'].forEach(function (id) {
      var el = d.getElementById(id);
      if (!el) return;
      ['input', 'change'].forEach(function (nazwa) {
        el.addEventListener(nazwa, function () {
          if (trybPomiaru()) odswiez();
        });
      });
    });

    /* Rekord wczytuje się trzema drogami („Odtwórz zapis”, „Nowy pomiar”, wejście
       z Karty Pacjenta) i żadna nie wysyła zdarzenia `input`. Zamiast dopisywać się
       do każdej z nich, po zdarzeniu aplikacji czytamy datę wprost z wczytanego
       rekordu — jedno miejsce zamiast trzech.
       P-ODTWORZ-ZYWO (2026-09-16): czwarta droga to odtworzenie „na żywo” w panelu
       powłoki (app.html trzyma DocPro w ramce; po wczytaniu pacjenta na Start dostaje
       vildaPersistRestoreAll bez żadnego z powyższych zdarzeń). Data nie wędruje przez
       sharedUserData (patrz nagłówek), więc bez sygnału pole zostawało puste —
       vilda_persist_runtime.js wysyła teraz `vilda:persist-restored`. */
    ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored'].forEach(function (nazwa) {
      d.addEventListener(nazwa, function () {
        oczekujeNaRekord += 1;
        var zaplanowano = false;
        try {
          if (w.setTimeout) {
            w.setTimeout(przyjmijIOglos, 0);
            zaplanowano = true;
          } else {
            zaplanowano = true;
            przyjmijIOglos();
          }
        } catch (e) {
          zgloc(nazwa, e);
          /* Nie zaplanowano przyjęcia — licznik nie może czekać na nie w nieskończoność. */
          if (!zaplanowano) {
            oczekujeNaRekord = Math.max(0, oczekujeNaRekord - 1);
            if (oczekujeNaRekord === 0) ogloszPrzyjecie();
          }
        }
      });
    });
    ['vilda:main-session-restored', 'vilda:initial-main-session-restore-settled', 'vilda:persist-restored'].forEach(function (nazwa) {
      d.addEventListener(nazwa, function () {
        if (poprawkaWSesji() === null) zdejmijPoprawkeWieku(false);
        else if (w.setTimeout) w.setTimeout(function () { wznowPoprawkeWieku(0); }, 0);
        if (w.setTimeout && (rozpoczetaZmiana() || wstrzymaneBisfosfoniany() || ostatniaInformacja && ostatniaInformacja.punktyBisfosfonianow)) {
          w.setTimeout(function () { dokonczZmianeDaty(0); dokonczBisfosfoniany(0); }, 0);
        }
      });
    });
    d.addEventListener('change', function (e) {
      if (e.target && e.target.closest && e.target.closest('.measure-row')) prosbaPoprawkiWieku('historia');
    });
    ['vilda:therapy-points-changed', 'vilda:puberty-assessment-changed'].forEach(function (nazwa) {
      // Oba zdarzenia przychodzą też przy wpisywaniu wieku, więc tylko odświeżają prośbę pokazaną po końcu wpisu.
      d.addEventListener(nazwa, function () { if (ostatniaInformacja && ostatniaInformacja.dawne) prosbaPoprawkiWieku('historia'); });
    });
    d.addEventListener('vilda:patient-loaded', function (e) {
      dataPomiarow = undefined;
      ocenySprzedZmiany.clear();
      pokazInformacje(null);
      if (!(e.detail && e.detail.source === 'save')) return skonczPoprawkeWieku(true);
      // Zapis tej samej wizyty (także z okna punktu GH) nie kończy poprawki. Zakończenie wczytuje wizytę od nowa i ją kończy.
      poprawkaWieku = null;
      if (w.setTimeout && poprawkaWSesji() !== null) w.setTimeout(function () { wznowPoprawkeWieku(0); }, 0);
    });
    d.addEventListener('vilda:user-state-cleared', function () {
      odblokujPoWyczyszczeniuPacjenta();
    });

    odswiez();
    return true;
  }

  function autoMount() {
    var d = dok();
    if (!d) return;
    if (d.readyState === 'loading') {
      d.addEventListener('DOMContentLoaded', function () { mount(); });
    } else {
      mount();
    }
  }

  w.VildaDobAge = {
    VERSION: VERSION,
    version: VERSION,
    WEEKS_MAX: TYGODNI_MAX,
    WEEKS_MONTH_LIMIT: MIES_PROG_TYGODNI,
    parseDobInput: parseDobInput,
    formatDobDisplay: formatDobDisplay,
    ageFromDobISO: ageFromDobISO,
    describeAge: opisWieku,
    describeAgeShort: opisWiekuKrotki,
    describeAgeLabel: opisWiekuEtykieta,
    describeWeeks: opisTygodni,
    localToday: dzisLokalnie,
    messages: KOMUNIKAT,
    weekMessages: KOMUNIKAT_TYGODNI,
    parseWeeksInput: parseWeeksInput,
    monthsFromWeeks: monthsFromWeeks,
    exactMonthsFromDays: exactMonthsFromDays,
    weeksApplicable: weeksApplicable,
    measurementDay: dobaPomiaru,
    ageAtMeasurement: wiekPomiaru,
    refresh: odswiez,
    setFromRecord: setFromRecord,
    setFromSession: setFromSession,
    setWeeksFromRecord: setWeeksFromRecord,
    recalculateRecord: recalculateRecord,
    recalculateObesityPoints: recalculateObesityPoints,
    recalculateFromDocPro: recalculateFromDocPro,
    measurementNotice: measurementNotice,
    savedBirthDateNote: savedBirthDateNote,
    comparisonBirthDateNote: comparisonBirthDateNote,
    visitUnderBirthDate: visitUnderBirthDate,
    ageOnDay: function (dobISO, dzien) { var x = wiekWDniu(dobISO, dzien); return x && !x.przedUrodzeniem ? x.totalMonths : null; },
    showMeasurementNotice: pokazInformacje,
    endAgeCorrection: zdejmijPoprawkeWieku,
    clear: clear,
    clearAll: odblokujPoWyczyszczeniuPacjenta,
    readISO: readISO,
    readWeeks: readWeeks,
    readExactAge: readExactAge,
    readMeasuredAtISO: readMeasuredAtISO,
    measurementDayForVelocity: function (teraz) { return readMeasuredAtISO(teraz, true); },
    restorePending: restorePending,
    showsSavedMeasurement: showsSavedMeasurement,
    mount: mount
  };

  autoMount();
})(typeof window !== 'undefined' ? window : globalThis);
