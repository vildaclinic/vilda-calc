/* vilda_otylosc_wpisy.js — wpisy leczenia otyłości jako czyste funkcje (VildaOtyloscWpisy): wiersze i nagłówki tabeli
 * cykli, sprawdzenie pól wpisu, przydział wpisu do cyklu.
 *
 * P-OTYLOSC-WPISY-FUNKCJE (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, krok 3). Refaktoryzacja: te reguły są dziś tylko
 * w monitorze DocPro (obesity_therapy_monitor.js, w dużej części zminifikowany). Karta pacjenta użyje ich w etapach
 * 4–7; z `tabela` korzysta już widok „Wpisy” (P-OTYLOSC-WPISY-WIDOK). Wynik jest 1:1 jak w monitorze; pilnuje tego tests/unit/otylosc-wpisy-roznicowy.test.mjs, który uruchamia
 * prawdziwy monitor. Zmiana formatu, warunku albo tekstu to osobna decyzja i zmiana w obu miejscach.
 *
 * Ładują go wszystkie strony z Kartą pacjenta, zaraz po vilda_cykle_leczenia.js.
 *
 * tabela(punkty, { plec, siatka, populacja }) → [cykl] od najnowszego albo null
 *   plec: 'M' albo 'F' (inna wartość: BMI-SDS „—”). siatka: 'OLAF' | 'WHO' | 'PALCZEWSKA'. populacja: opcjonalna — bez
 *   niej VildaBmi bierze populację pacjenta wczytanego na stronie, jak w monitorze.
 *   cykl: numer, zakonczony, bezWlaczenia, niezgodnosci, znaczniki, zwiniety, lek, daty,
 *     czas { tygodnie, miesiace, tekst }, liczba, wynik { podpis, zmiana }, dopisekZmiany,
 *     przerwa { dni, miesiace, tekst } — przerwa PRZED tym cyklem, wiersze.
 *   wiersz: punkt (ten sam obiekt co na liście), odniesienie, rodzaj, data, wiekMies, wiek, masa, wzrost, dawka,
 *     bmi { wartosc, tekst }, sds { wartosc, tekst, siatka, populacja }, zmianaMasy i zmianaBmi { pct, tekst, ocena }.
 *   Pola `tekst` to gotowe napisy komórek; `wartosc`, `pct` i `tygodnie` są nieprzybliżone, a null to brak wartości.
 *
 * sprawdzWpis(punkty, wpis, { edytowany, idNowego, bezWlaczenia, dzis }) → odmowa albo zgoda
 *   Pola wpisu jak w punkcie dziennika: type, dateISO, ageYears, ageMonths, weight, height, drug, substance, dose.
 *   Liczba może być tekstem z pola formularza (odczyt jak w monitorze) albo typem number. Wzrost podaj jako surowy
 *   tekst: po zamianie „abc” na null nie da się odróżnić błędu od pustego pola. Wiek podaj w pełnych latach i miesiącach:
 *   ułamek i liczbę ujemną funkcja przyjmuje jak monitor, a dziennik zapisałby inny wiek, niż pokaże tabela.
 *   weightSource, heightSource i comment nie są polami monitora; podane przechodzą do wpisu. Źródło masy podaj zawsze:
 *   w jednym dniu pomiar od pacjenta stoi przed pomiarem z gabinetu, więc zależy od niego kolejność i wynik cyklu.
 *   `edytowany`: id poprawianego wpisu, brak = dodanie. `dzis`: RRRR-MM-DD, domyślnie dzisiejszy dzień lokalny.
 *   `idNowego`: numer nowego wpisu z VildaDziennikOtylosci.nowyId(). Bez niego wpis ma numer 'nowy-wpis' i liczy się jako
 *     zapisany ostatni. Podaj go, gdy listę po zmianie sprawdzasz dalej (Zakończenie i Włączenie jednego dnia): inaczej
 *     dwa wpisy mają ten sam numer.
 *   { ok: false, kod, tekst, pola, wybor } — `pola` do poprawy: 'wiek', 'masa', 'wzrost', 'data', 'lek'. `wybor` tylko
 *     przy dodaniu: dwie możliwości { etykieta, type, bezWlaczenia }. Po wyborze wywołaj funkcję jeszcze raz z tym
 *     rodzajem i `bezWlaczenia` — „Zapisz jako Włączenie” też może dostać odmowę, np. bez wzrostu.
 *   { ok: true, punkt, punkty, pytania } — wpis z polami do zapisu, lista po zmianie i pytania { kod, tekst, czego }
 *     w kolejności, w jakiej zadaje je monitor. Funkcja o nic nie pyta: robi to okno. Zgoda dotyczy reguł monitora.
 *     Granice dziennika (masa do 500 kg, wzrost do 260 cm, data) sprawdza dopiero VildaDziennikOtylosci.normalizuj;
 *     dziennik liczy też BMI, dlatego wpis go nie ma.
 *
 * przydzial(punkty, wpis, { edytowany, idNowego }) → { tekst, rodzaje: { start, continue, end } } albo null
 *   `tekst`: zdanie monitora „Ta wizyta trafi do cyklu…”. rodzaje[rodzaj] = { ok, wybor, powod, cykl: { numer, stan },
 *   tekst }: zdanie dla tego rodzaju, a przy odmowie `powod` (napis pod nieaktywnym przyciskiem). `wybor`: ten rodzaj
 *   zapyta o Włączenie albo cykl bez Włączenia. null: wpis bez daty i bez wieku. Zdanie opisuje cykl po zapisie, więc
 *   przy Zakończeniu brzmi „trafi do cyklu 1 (zakończony …)”, choć przed zapisem cykl trwa.
 *
 * Skąd bierze resztę (moduły czytane przy każdym wywołaniu, więc kolejność ładowania nie ma znaczenia):
 *   VildaCykleLeczenia — kolejność wpisów, podział na cykle, reguły R1–R9 i ich teksty;
 *   ObesityResponseCriteria (obesity_response_criteria.js) — rozpoznanie substancji dla reguły R6, woła je moduł cykli;
 *   VildaBmi — BMI i BMI-SDS;
 *   VildaDziennikOtylosci (ten sam plik co cykle) — zapis liczb i dawki, dzisiejsza data.
 * Bez reguł cykli, dziennika albo rozpoznania substancji `przydzial` zwraca null, a `sprawdzWpis` odmawia (kod
 * 'brak-modulu'): wpis bez reguł się nie zapisuje. `tabela` zwraca null bez cykli, dziennika albo VildaBmi; bez
 * rozpoznania substancji działa, ale zmiany leku w cyklu nie oznaczy „do uporządkowania”.
 *
 * Czego tu nie ma: DOM, zapisu, sejfu, nadawania numerów wpisów, usuwania (VildaCykleLeczenia.sprawdz z rodzajem
 * 'usun'), duplikatów (VildaDziennikOtylosci.duplikat), katalogu leków (vilda_otylosc_leki_dane.js) i oceny odpowiedzi
 * (obesity_response_criteria.js). Nagłówek cyklu i „Analiza” w Karcie oraz „Postępy” liczą redukcję na brzegach
 * inaczej; różnice nazywa test i wpis P-OTYLOSC-WPISY-FUNKCJE w docs/clinical/ALGORITHMS.md. Nie wyrównuj ich tutaj.
 */
(function (w) {
  'use strict';

  var VERSION = '1';
  var MINUS = '\u2212';
  var BRAK = '—';
  var NAZWY_RODZAJOW = { start: 'Włączenie', continue: 'Kontynuacja', end: 'Zakończenie' };
  // Kolejność, w której monitor szuka rodzaju przyjętego przez reguły, żeby napisać zdanie o przydziale.
  var RODZAJE = ['continue', 'start', 'end'];
  // Granica BMI-SDS w monitorze: ukończone 18 lat. VildaBmi umie liczyć dłużej.
  var DOROSLY_OD_MIES = 216;
  var DOBA_MS = 24 * 60 * 60 * 1000;

  function modulCykli() {
    var c = w.VildaCykleLeczenia;
    return c && typeof c.podziel === 'function' && typeof c.sprawdz === 'function' ? c : null;
  }

  function dziennik() {
    return w.VildaDziennikOtylosci || null;
  }

  // Komplet reguł wpisu. Bez rozpoznania substancji moduł cykli po cichu pomija R6 i przyjąłby inny lek w tym samym cyklu.
  function regulyWpisu() {
    var kryteria = w.ObesityResponseCriteria;
    return !!(modulCykli() && dziennik() && kryteria && typeof kryteria.resolveDrug === 'function');
  }

  // ── Odczyt pól i dat ─────────────────────────────────────────────────────────────────────────────────────────────

  function przytnij(v) {
    return String(v == null ? '' : v).trim();
  }

  // Lek zapisany jako „– wybierz –” (pusta pozycja listy w monitorze) to brak leku.
  function nazwa(v) {
    var s = przytnij(v);
    return s === '– wybierz –' ? '' : s;
  }

  // Liczba z pola jak w monitorze: pierwszy przecinek to kropka, dalej parseFloat — „75,2 kg” to 75,2, a „1 234” to 1.
  function liczbaZPola(v) {
    return typeof v === 'number' ? v : parseFloat(przytnij(v).replace(',', '.'));
  }

  // DD.MM.RRRR albo '', gdy daty brak lub nie istnieje. Datę czyta opisPunktu; bez daty opisuje on wiek („w wieku …”).
  function dataPL(v) {
    var opis = modulCykli().opisPunktu({ dateISO: v });
    return /^\d/.test(opis) ? opis : '';
  }

  function dataISO(v) {
    var d = dataPL(v);
    return d ? d.slice(6) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2) : '';
  }

  // Pełne dni między dwiema datami albo null. Zaokrąglenie zdejmuje godzinę ze zmiany czasu.
  function dniMiedzy(od, do_) {
    var a = dataISO(od), b = dataISO(do_);
    if (!a || !b) return null;
    return Math.round((polnoc(b) - polnoc(a)) / DOBA_MS);
  }

  function polnoc(iso) {
    return new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8))).getTime();
  }

  function wiekMies(p) {
    return Math.round((p.ageYears || 0) * 12 + (p.ageMonths || 0));
  }

  // ── Zapis liczb ──────────────────────────────────────────────────────────────────────────────────────────────────

  function wiekTekst(mies) {
    return mies > 0 ? Math.floor(mies / 12) + ' l. ' + (mies % 12) + ' mies.' : BRAK;
  }

  // Liczba ze znakiem; po zaokrągleniu do zera bez znaku. VildaBmi.fmtSds zaokrągla połówki inaczej (−0,005 → „0,00”).
  function zeZnakiem(n, miejsca) {
    var s = Math.abs(n).toFixed(miejsca);
    var znak = parseFloat(s) === 0 ? '' : n > 0 ? '+' : MINUS;
    return znak + s.replace('.', ',');
  }

  // Zmiana w % z wartości nieprzybliżonych. „Bez zmian” to zero po zaokrągleniu przez Math.round, a ten połówkę ujemną
  // podnosi: dokładnie −0,05% to „0,0%”, a dokładnie +0,05% to „+0,1%”.
  function zmiana(wartosc, odniesienie) {
    if (!(wartosc > 0) || !(odniesienie > 0)) return { pct: null, tekst: BRAK, ocena: null };
    var pct = (wartosc - odniesienie) / odniesienie * 100;
    var widoczna = Math.round(pct * 10) / 10;
    if (widoczna === 0) return { pct: pct, tekst: '0,0%', ocena: 'bez-zmian' };
    return { pct: pct, tekst: zeZnakiem(pct, 1) + '%', ocena: widoczna < 0 ? 'spadek' : 'wzrost' };
  }

  // „12.11.2026” albo — bez daty — „w wieku 40 l. 10 mies.”. Wiek 0 to „w wieku —”; opisPunktu modułu cykli pisze tu
  // „w wieku 0 l. 0 mies.”.
  function opisMomentu(p) {
    return dataPL(p.dateISO) || 'w wieku ' + wiekTekst(wiekMies(p));
  }

  // ── Wiersz tabeli ────────────────────────────────────────────────────────────────────────────────────────────────

  // Redukcję mają tylko wpisy PO punkcie odniesienia (P-OTYLOSC-JEDEN-DZIEN): przy dwóch datach późniejszy dzień,
  // bez którejś daty wiek nie mniejszy. Wpis z dnia Włączenia i wpis sprzed Włączenia mają „—”.
  function poOdniesieniu(p, odniesienie) {
    if (p === odniesienie) return false;
    var dni = dniMiedzy(odniesienie.dateISO, p.dateISO);
    return dni !== null ? dni > 0 : wiekMies(p) >= wiekMies(odniesienie);
  }

  function bmiPunktu(p) {
    return w.VildaBmi.bmi({ masaKg: p.weight, wzrostCm: p.height });
  }

  // BMI-SDS tylko z BMI policzonego z tego wpisu, poniżej 18 lat i przy znanej płci. Zwraca wynik VildaBmi albo null.
  function bmiSds(bmi, mies, kto) {
    if (bmi === null || !(mies > 0) || mies >= DOROSLY_OD_MIES) return null;
    if (kto.plec !== 'M' && kto.plec !== 'F') return null;
    var r = w.VildaBmi.policz({
      bmi: bmi, plec: kto.plec, wiekMies: mies, zrodlo: kto.siatka, populacja: kto.populacja
    });
    return typeof r.sds === 'number' && isFinite(r.sds) ? r : null;
  }

  function wiersz(p, odniesienie, kto) {
    var liczbaPL = dziennik().liczbaPL;
    var mies = wiekMies(p), bmi = bmiPunktu(p), sds = bmiSds(bmi, mies, kto), po = poOdniesieniu(p, odniesienie);
    return {
      punkt: p,
      odniesienie: p === odniesienie,
      rodzaj: NAZWY_RODZAJOW[p.type],
      data: dataPL(p.dateISO),
      wiekMies: mies,
      wiek: wiekTekst(mies),
      masa: liczbaPL(p.weight, 1) + (p.weightSource === 'pacjent' ? ' (pacjent)' : ''),
      wzrost: liczbaPL(p.height, 0),
      // BMI zapisane w dawnym wpisie bez wzrostu widać tylko w tej komórce; SDS i redukcja go nie biorą.
      bmi: { wartosc: bmi, tekst: liczbaPL(bmi !== null ? bmi : p.bmi, 1) },
      sds: {
        wartosc: sds ? sds.sds : null,
        tekst: sds ? zeZnakiem(sds.sds, 2) : BRAK,
        siatka: sds ? sds.siatka : null,
        populacja: sds ? sds.populacja : null
      },
      dawka: p.dose ? dziennik().dawkaPL(p.dose) : BRAK,
      zmianaMasy: zmiana(po ? p.weight : null, odniesienie.weight),
      zmianaBmi: zmiana(po ? bmi : null, bmiPunktu(odniesienie))
    };
  }

  // ── Cykl: nagłówek, czas, przerwa ────────────────────────────────────────────────────────────────────────────────

  // „Wegovy (semaglutyd) – s.c. 1×/tydz.” → „Wegovy (semaglutyd)”; bez nazwy preparatu sama substancja.
  function lekWpisu(p) {
    return nazwa(p.drug).split(' –')[0].split(' - ')[0].trim() || nazwa(p.substance);
  }

  // Lek punktu odniesienia, a gdy go nie ma — ostatniego wpisu cyklu, który ma lek.
  function lekCyklu(punkty, odniesienie) {
    var lek = lekWpisu(odniesienie);
    for (var i = punkty.length - 1; i >= 0 && !lek; i--) lek = lekWpisu(punkty[i]);
    return lek || 'lek nie podany';
  }

  function liczbaPunktow(n) {
    var jednosci = n % 10, setki = n % 100;
    if (n === 1) return '1 punkt';
    return n + (jednosci >= 2 && jednosci <= 4 && (setki < 10 || setki >= 20) ? ' punkty' : ' punktów');
  }

  // Od pierwszego do ostatniego wpisu cyklu. Tygodnie tylko wtedy, gdy każdy wpis ma datę.
  function czasCyklu(punkty) {
    if (punkty.length < 2) return null;
    var pierwszy = punkty[0], ostatni = punkty[punkty.length - 1];
    if (punkty.every(function (p) { return dataPL(p.dateISO); })) {
      var tygodnie = dniMiedzy(pierwszy.dateISO, ostatni.dateISO) / 7;
      return { tygodnie: tygodnie, miesiace: null, tekst: dziennik().liczbaPL(tygodnie, 1) + ' tyg.' };
    }
    var miesiace = wiekMies(ostatni) - wiekMies(pierwszy);
    return { tygodnie: null, miesiace: miesiace, tekst: miesiace + ' mies.' };
  }

  function przerwaMiedzy(starszy, nowszy) {
    var koniec = starszy.punkty[starszy.punkty.length - 1], poczatek = nowszy.punkty[0];
    var dni = dniMiedzy(koniec.dateISO, poczatek.dateISO);
    if (dni === null) {
      var mies = wiekMies(poczatek) - wiekMies(koniec);
      return { dni: null, miesiace: mies, tekst: mies > 0 ? 'przerwa ok. ' + mies + ' mies.' : 'bez przerwy' };
    }
    return {
      dni: dni,
      miesiace: null,
      tekst: dni <= 0
        ? 'bez przerwy · nowy cykl tego samego dnia (' + dataPL(poczatek.dateISO) + ')'
        : 'przerwa ' + dni + (dni === 1 ? ' dzień' : ' dni') + ' · ' +
          dataPL(koniec.dateISO) + ' → ' + dataPL(poczatek.dateISO)
    };
  }

  // Punkt odniesienia to Włączenie cyklu, a w cyklu bez Włączenia jego pierwszy wpis.
  function cykl(c, ileCykli, kto) {
    var punkty = c.punkty, pierwszy = punkty[0], ostatni = punkty[punkty.length - 1];
    var bezWlaczenia = !c.wlaczenie, zakonczony = c.stan === 'zakonczony', doPorzadku = c.niezgodnosci.length > 0;
    var odniesienie = c.wlaczenie || pierwszy;
    var wynik = zmiana(poOdniesieniu(ostatni, odniesienie) ? ostatni.weight : null, odniesienie.weight);
    var podpis = zakonczony
      ? (bezWlaczenia ? 'wynik od 1. punktu' : 'wynik')
      : (bezWlaczenia ? 'od 1. punktu' : 'od Włączenia');
    return {
      numer: c.numer,
      zakonczony: zakonczony,
      bezWlaczenia: bezWlaczenia,
      niezgodnosci: c.niezgodnosci,
      znaczniki: [zakonczony ? 'zakończony' : 'aktywny']
        .concat(bezWlaczenia ? 'bez Włączenia' : [], doPorzadku ? 'do uporządkowania' : []),
      zwiniety: zakonczony && ileCykli > 1 && !doPorzadku,
      lek: lekCyklu(punkty, odniesienie),
      daty: zakonczony ? opisMomentu(pierwszy) + ' – ' + opisMomentu(ostatni) : 'od ' + opisMomentu(pierwszy),
      czas: czasCyklu(punkty),
      liczba: liczbaPunktow(punkty.length),
      wynik: wynik.pct === null ? null : { podpis: podpis, zmiana: wynik },
      dopisekZmiany: bezWlaczenia ? ' (od 1. punktu)' : '',
      przerwa: null,
      wiersze: punkty.map(function (p) { return wiersz(p, odniesienie, kto); })
    };
  }

  function tabela(punkty, kto) {
    if (!modulCykli() || !dziennik() || !w.VildaBmi) return null;
    var cykle = modulCykli().podziel(punkty).cykle;
    return cykle.map(function (c, i) {
      var wynik = cykl(c, cykle.length, kto || {});
      if (i > 0) wynik.przerwa = przerwaMiedzy(cykle[i - 1], c);
      return wynik;
    }).reverse();
  }

  // ── Wpis: odczyt wspólny dla sprawdzenia i przydziału ────────────────────────────────────────────────────────────

  function maId(id) {
    return id != null && id !== '';
  }

  // Lek „– wybierz –” w dawnym wpisie to brak leku, tak jak na liście wczytanej do monitora. Bez tego odmowa z reguł cykli
  // pisałaby „cyklu 1 (– wybierz)” zamiast nazwy substancji. Pozostałe wpisy zostają tymi samymi obiektami.
  function listaWpisow(lista) {
    return (Array.isArray(lista) ? lista : []).map(function (p) {
      if (!p || typeof p !== 'object') return p;
      var drug = nazwa(p.drug), substance = nazwa(p.substance);
      return drug === p.drug && substance === p.substance ? p : Object.assign({}, p, { drug: drug, substance: substance });
    });
  }

  function wpisZListy(punkty, id) {
    if (!maId(id)) return null;
    return punkty.filter(function (p) { return p && String(p.id) === String(id); })[0] || null;
  }

  // Pola wpisu, których monitor nie ma w formularzu: przy poprawce zostają z wpisu, chyba że okno poda nowe.
  var POLA_SPOZA_MONITORA = ['weightSource', 'heightSource', 'comment'];

  function odczytajPola(wpis, zapisany) {
    var pola = wpis || {};
    var lata = liczbaZPola(pola.ageYears), mies = liczbaZPola(pola.ageMonths), wzrost = liczbaZPola(pola.height);
    var o = {
      lata: isFinite(lata) ? lata : 0,
      mies: isFinite(mies) ? mies : 0,
      masa: liczbaZPola(pola.weight),
      wzrost: isFinite(wzrost) && wzrost > 0 ? wzrost : null,
      wzrostPusty: przytnij(pola.height) === '',
      data: dataISO(pola.dateISO),
      dawka: przytnij(pola.dose),
      drug: nazwa(pola.drug),
      substance: nazwa(pola.substance),
      spozaMonitora: {}
    };
    o.wiek = Math.round(o.lata * 12 + o.mies);
    POLA_SPOZA_MONITORA.forEach(function (k) { if (pola[k] !== undefined) o.spozaMonitora[k] = pola[k]; });
    // Poprawka bez wyboru leku zostawia lek zapisanego wpisu (P-LEK): poprawka masy nie kasuje preparatu.
    if (zapisany && !o.drug && !o.substance) {
      o.drug = nazwa(zapisany.drug);
      o.substance = nazwa(zapisany.substance);
    }
    return o;
  }

  // Poprawka zachowuje numer i pozostałe pola zapisanego wpisu.
  function kandydat(o, rodzaj, zapisany, idNowego, reszta) {
    var wspolne = { type: rodzaj, height: o.wzrost, dateISO: o.data, drug: o.drug, substance: o.substance };
    var podstawa = zapisany || { id: maId(idNowego) ? idNowego : 'nowy-wpis' };
    return Object.assign({}, podstawa, o.spozaMonitora, wspolne, reszta);
  }

  function reguly(punkty, punkt, edytowany, opcje) {
    var akcja = maId(edytowany)
      ? { rodzaj: 'edytuj', id: edytowany, punkt: punkt }
      : { rodzaj: 'dodaj', punkt: punkt };
    return modulCykli().sprawdz(punkty, akcja, opcje);
  }

  // ── Sprawdzenie pól ──────────────────────────────────────────────────────────────────────────────────────────────

  var POLE_ODMOWY = { 'brak-daty': ['data'], 'brak-wzrostu': ['wzrost'] };

  function odmowa(kod, tekst, pola) {
    return { ok: false, kod: kod, tekst: tekst, pola: pola || [], wybor: null };
  }

  function odmowaRegul(r) {
    var o = odmowa(r.kod, r.komunikat, POLE_ODMOWY[r.kod]);
    if (r.wybor) {
      o.wybor = [{
        etykieta: r.cyklPoprzedni ? 'Zapisz jako Włączenie nowego cyklu' : 'Zapisz jako Włączenie',
        type: 'start',
        bezWlaczenia: false
      }, {
        etykieta: 'Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem',
        type: 'continue',
        bezWlaczenia: true
      }];
    }
    return o;
  }

  // Dawka bez leku. Przy poprawce tylko nowa albo zmieniona: starego wpisu nie trzeba uzupełniać, żeby poprawić masę.
  function dawkaBezLeku(o, zapisany) {
    if (!o.dawka || o.drug || o.substance) return false;
    return !zapisany || przytnij(zapisany.dose) !== o.dawka;
  }

  // Kolejność odmów jak w monitorze: przy dodaniu brak wieku lub masy jest przed złym wzrostem, a przy poprawce zły
  // wzrost jest przed wszystkim innym.
  function sprawdzWpis(lista, wpis, opcje) {
    if (!regulyWpisu()) return odmowa('brak-modulu', 'Nie wczytano reguł cykli leczenia. Odśwież stronę.');
    var opc = opcje || {}, punkty = listaWpisow(lista), rodzaj = (wpis || {}).type;
    var poprawka = maId(opc.edytowany), zapisany = wpisZListy(punkty, opc.edytowany), o = odczytajPola(wpis, zapisany);
    var zlyWzrost = !o.wzrostPusty && o.wzrost === null;

    if (poprawka && zlyWzrost) return odmowaWzrostu();
    if (poprawka && !zapisany) return odmowa('brak-punktu', 'Nie udało się zapisać zmian w tym punkcie.');
    if (RODZAJE.indexOf(rodzaj) < 0) return odmowa('zly-rodzaj', 'Nie udało się zapisać zmian w tym punkcie.');
    var braki = [].concat(o.wiek > 0 ? [] : 'wiek', isFinite(o.masa) && o.masa > 0 ? [] : 'masa');
    if (braki.length) {
      return odmowa('braki', 'Uzupełnij co najmniej wiek i masę, aby ' +
        (poprawka ? 'zapisać zmiany.' : 'dodać punkt leczenia.'), braki);
    }
    if (zlyWzrost) return odmowaWzrostu();
    if (dawkaBezLeku(o, zapisany)) {
      return odmowa('dawka-bez-leku',
        'Wpisano dawkę, ale nie wybrano leku. Wybierz lek z listy albo usuń dawkę.', ['lek']);
    }

    // Wiek nowego wpisu zostaje taki, jak go wpisano; poprawka zapisuje pełne lata i miesiące.
    var punkt = kandydat(o, rodzaj, zapisany, opc.idNowego, {
      weight: o.masa,
      dose: o.dawka,
      ageYears: poprawka ? Math.floor(o.wiek / 12) : o.lata,
      ageMonths: poprawka ? o.wiek % 12 : o.mies
    });
    delete punkt.bmi; // liczy je dziennik z zapisywanej masy i wzrostu
    var r = reguly(punkty, punkt, opc.edytowany, { bezWlaczenia: !!opc.bezWlaczenia });
    if (!r.ok) return odmowaRegul(r);
    return {
      ok: true,
      punkt: punkt,
      punkty: r.punkty,
      pytania: pytania(o, punkt, zapisany, r, opc.dzis || dziennik().dzisISO())
    };
  }

  function odmowaWzrostu() {
    return odmowa('zly-wzrost',
      'Wzrost: wpisz liczbę w cm (np. 163,5) albo zostaw pole puste, jeśli wzrostu nie mierzono.', ['wzrost']);
  }

  var SKUTEK_USUNIECIA = {
    dawka: 'Usunięcie dawki sprawi, że wpis o leku zniknie z osi czasu Karty Pacjenta — oś czasu bierze tylko punkty ' +
      'z czytelną dawką. Wegovy 12–17 l. i Saxenda: termin oceny wg ChPL może się przesunąć albo ocena się wstrzyma.',
    wzrost: 'Usunięcie wzrostu: punkt straci BMI i BMI-SDS, a u dziecka nie posłuży do oceny odpowiedzi wg ChPL.',
    data: 'Usunięcie daty przestawi sortowanie tabeli z dat na wiek. Czas do oceny wg ChPL policzy się w przybliżeniu ' +
      'z wieku, a gdy to nie wystarczy, Karta wstrzyma ocenę i poprosi o datę.'
  };

  // O usunięcie pytamy tylko wtedy, gdy znika wartość, która we wpisie była.
  function usuniete(o, zapisany) {
    return [].concat(
      nazwa(zapisany.dose) && !nazwa(o.dawka) ? 'dawka' : [],
      Number(zapisany.height) > 0 && o.wzrost === null ? 'wzrost' : [],
      nazwa(zapisany.dateISO) && !o.data ? 'data' : []
    );
  }

  // Pytania przed zapisem, w kolejności monitora.
  function pytania(o, punkt, zapisany, r, dzis) {
    var lista = [];
    if (r.potwierdz) lista.push({ kod: 'cykl', tekst: r.potwierdz });
    if (zapisany) {
      var ubylo = usuniete(o, zapisany);
      if (ubylo.length) {
        lista.push({
          kod: 'usuniecie',
          czego: ubylo,
          tekst: ubylo.map(function (co) { return SKUTEK_USUNIECIA[co]; }).concat('Zapisać mimo to?').join('\n\n')
        });
      }
      if (zapisany.type === 'start' || punkt.type === 'start') {
        lista.push({
          kod: 'odniesienie',
          tekst: 'Ten punkt jest odniesieniem dla całej oceny leczenia — redukcja masy, redukcja BMI i wynik ' +
            'progów ChPL w Karcie Pacjenta policzą się od nowa. Zapisać zmiany?'
        });
      }
    }
    if (o.data > dzis) {
      lista.push({
        kod: 'przyszlosc',
        tekst: 'Data wizyty (' + dataPL(o.data) + ') jest z przyszłości. ' +
          (zapisany ? 'Zapisać' : 'Dodać') + ' mimo to?'
      });
    }
    return lista;
  }

  // ── Przydział do cyklu (podgląd przed zapisem) ───────────────────────────────────────────────────────────────────

  function przydzial(lista, wpis, opcje) {
    if (!regulyWpisu()) return null;
    var opc = opcje || {}, punkty = listaWpisow(lista), edytowany = opc.edytowany;
    var zapisany = wpisZListy(punkty, edytowany), o = odczytajPola(wpis, zapisany);
    if (!o.data && !(o.wiek > 0)) return null;
    var ileCykli = modulCykli().podziel(punkty).cykle.length, rodzaje = {};
    RODZAJE.forEach(function (rodzaj) {
      // Masa 1: podgląd odpowiada, zanim lekarz wpisze masę, a reguły cykli jej nie czytają.
      var punkt = kandydat(o, rodzaj, zapisany, opc.idNowego, {
        weight: 1, ageYears: Math.floor(o.wiek / 12), ageMonths: o.wiek % 12
      });
      var r = reguly(punkty, punkt, edytowany);
      rodzaje[rodzaj] = {
        ok: r.ok,
        wybor: !!r.wybor,
        powod: r.ok || r.wybor ? '' : r.krotko || r.komunikat,
        cykl: r.ok ? r.cykl : null,
        tekst: zdaniePrzydzialu(r, ileCykli)
      };
    });
    var przyjety = RODZAJE.filter(function (rodzaj) { return rodzaje[rodzaj].ok; })[0] || 'continue';
    return { rodzaje: rodzaje, tekst: rodzaje[przyjety].tekst };
  }

  function zdaniePrzydzialu(r, ileCykli) {
    if (!r.ok) return r.wybor ? 'Ta wizyta rozpocznie nowy cykl — przy zapisie wybierzesz, czy to Włączenie.' : '';
    var numer = r.cykl.numer;
    if (numer > ileCykli) return 'Ta wizyta rozpocznie cykl ' + numer + '.';
    var c = modulCykli().podziel(r.punkty).cykle[numer - 1];
    var stan = c.stan === 'zakonczony'
      ? 'zakończony ' + opisMomentu(c.zakonczenie)
      : 'aktywny, od ' + opisMomentu(c.punkty[0]);
    return 'Ta wizyta trafi do cyklu ' + numer + ' (' + stan + ').';
  }

  w.VildaOtyloscWpisy = Object.freeze({
    VERSION: VERSION,
    tabela: tabela,
    sprawdzWpis: sprawdzWpis,
    przydzial: przydzial
  });
})(typeof window !== 'undefined' ? window : globalThis);
