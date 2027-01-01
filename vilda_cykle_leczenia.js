/* vilda_cykle_leczenia.js — cykle leczenia z punktów monitora (P-OTYLOSC-CYKLE rata 1).
 *
 * PO CO TO JEST: punkt monitora leczenia otyłości ma rodzaj („start" = Włączenie, „continue" =
 * Kontynuacja, „end" = Zakończenie), wiek, masę, wzrost, lek, dawkę i datę, ale nie ma pola
 * „cykl". Każdy moduł odtwarzał więc przebieg leczenia po swojemu (tabela monitora, Karta
 * pacjenta, analiza trajektorii, zakładka „Postępy"), a monitor przepuszczał drugie Włączenie
 * w trakcie leczenia i jednocześnie nie pozwalał poprawić Włączenia nowego kursu.
 *
 * DECYZJE WŁAŚCICIELA (2026-09-30, projekt „Cykle leczenia otyłości", rekomendacje D1–D8 przyjęte):
 *   D1 — cykle WYLICZANE z punktów, bez nowego pola w zapisie (sejf, synchronizacja, eksport
 *        i starsze wersje aplikacji czytają dane tak samo jak dotąd);
 *   D2 — cykl bez Włączenia tylko świadomie („leczenie rozpoczęte poza monitorowaniem");
 *   D4 — Włączenie i Zakończenie wymagają daty wizyty (nowe punkty; stare bez daty zostają);
 *   D5 — zapisu łamiącego reguły nie poprawiamy po cichu.
 *
 * REGUŁY (numeracja projektu):
 *   R1 cykl zaczyna się od Włączenia; najwyżej jedno i zawsze jako pierwszy punkt cyklu;
 *   R2 cykl kończy Zakończenie; najwyżej jedno i zawsze jako ostatni punkt cyklu;
 *   R3 nowy cykl dopiero po Zakończeniu poprzedniego; Zakończenie i nowe Włączenie mogą mieć
 *      tę samą datę (zmiana leku bez przerwy) — wtedy Zakończenie jest pierwsze;
 *   R4 cykl bez Włączenia tylko świadomie (opcja `bezWlaczenia`);
 *   R5 wizyta trafia do cyklu według daty; data w przerwie między cyklami jest odrzucana;
 *   R6 (D3) zmiana substancji czynnej zaczyna nowy cykl: w obrębie cyklu wszystkie punkty
 *      z rozpoznanym lekiem mają tę samą substancję czynną (Zakończenie — lek swojego cyklu);
 *   R7 Włączenie i Zakończenie wymagają daty wizyty.
 *
 * KOLEJNOŚĆ PUNKTÓW jest ta sama co w tabeli monitora i w Karcie pacjenta: po datach, gdy datę
 * ma KAŻDY punkt, inaczej po wieku w miesiącach; remisy zostają w kolejności tablicy.
 *
 * GRANICE CYKLI wyznacza WYŁĄCZNIE Zakończenie: cykl to ciąg punktów zamknięty Zakończeniem
 * (włącznie) albo końcem listy. Dwa Włączenia bez Zakończenia między nimi to JEDEN cykl
 * z niezgodnością — tak samo, jak bieżący kurs wyznacza dziś Karta pacjenta (`Ob_ks`).
 *
 * ZASADA: moduł niczego nie zapisuje i nie liczy żadnej wartości klinicznej. `sprawdz` oddaje
 * nową tablicę punktów (te same obiekty, zmieniona tylko lista) albo powód odmowy z komunikatem
 * (`komunikat` — pełne zdanie przy przyciskach; `krotko` — powód pod wyłączonym przyciskiem).
 *
 * RATA 2 (P-OTYLOSC-CYKLE rata 2): monitor rysuje tabelę z `podziel` (bloki cykli) i na bieżąco
 * wyłącza przyciski rodzaju wizyty z powodem `krotko`. Zakończenie wpisane między dwa Włączenia
 * starego zapisu (niezgodność `dwa-wlaczenia`) jest poprawką, nie rozcięciem cyklu — odcięta część
 * zaczyna się od Włączenia, więc staje się zwykłym cyklem.
 *
 * RATA 4 (P-OTYLOSC-CYKLE rata 4, R6): substancję czynną punktu rozpoznaje ta sama funkcja, którą
 * Karta pacjenta wybiera kryteria ChPL — `ObesityResponseCriteria.resolveDrug(drug, substance)`,
 * czytana w chwili wywołania. Punkt bez leku albo z lekiem nierozpoznanym (np. Ozempic) jest
 * NEUTRALNY: nie tworzy przejścia i nie jest blokowany. Bez modułu kryteriów R6 nie działa (zasada
 * sprzed raty 4). R6 NIE jest granicą cyklu (D1 — granicą jest wyłącznie Zakończenie): przejście
 * substancji wewnątrz cyklu to niezgodność `zmiana-substancji` { punkty: [ostatni punkt starej
 * substancji, pierwszy punkt nowej], z, na } — stary zapis z takim przejściem zostaje jednym cyklem
 * (D5: nic nie poprawiamy po cichu; Karta wstrzymuje ocenę wg ChPL tego cyklu). Sygnatura przejścia
 * przy sprawdzaniu akcji to para substancji i numer jej wystąpienia, nie punkty — przesunięcie
 * starego przejścia na inny punkt w tym samym cyklu nie jest nowym przejściem; przeniesienie go
 * (zmianą daty) do cyklu, w którym tej pary nie było — jest. R6 nie blokuje usunięcia, poza Zakończeniem, po którym zaczyna
 * się inny lek (`innyLekPo`): bez niego dwa leczenia stałyby w jednym cyklu.
 * Zakończenie wpisane tuż przed pierwszym punktem nowej substancji starego zapisu jest poprawką
 * (jak rozdzielenie dwóch Włączeń w racie 2) — odcięta część staje się cyklem bez Włączenia;
 * samo Zakończenie musi i wtedy mieć lek zamykanego cyklu (albo być bez leku).
 *
 * P-OTYLOSC-WZROST (wersja 3; decyzje właściciela 2026-11-17/18, etap 1 projektu „Leczenie otyłości
 * — wpisy poza wizytą”): rodzice co miesiąc przysyłają masę dziecka, a wzrost dziecka nie zmienia się
 * istotnie z miesiąca na miesiąc (dorosły w ogóle nie rośnie). Dlatego:
 *   R8 — KAŻDY NOWY punkt (także Kontynuacja) wymaga daty wizyty: od niej liczą się tygodnie
 *        leczenia i okno oceny wg ChPL, a jeden punkt bez daty przestawia kolejność całej listy na
 *        wiek. Stare punkty bez daty wolno poprawiać jak dotąd (R7 pilnuje Włączenia i Zakończenia);
 *   R9 — wzrost jest wymagany przy Włączeniu (punkt odniesienia BMI i kwalifikacji) oraz przy
 *        Zakończeniu cyklu dziecka (wiek przy Włączeniu cyklu < 18 l.: grupy ChPL dzieci oceniają
 *        odpowiedź z BMI). Kontynuacja — wzrost tylko, jeśli był zmierzony. Stary punkt bez wzrostu
 *        wolno poprawiać bez dopisywania wzrostu, dopóki nie zmienia rodzaju (jak R7 dla daty).
 * Moduł dalej niczego nie liczy klinicznie: sprawdza tylko, czy punkt niesie dane, bez których
 * ocena wg ChPL nie powstanie. `wzrostWymagany(lista, punkt)` podaje tę regułę do podpowiedzi.
 */
(function (w) {
  'use strict';

  var VERSION = '3';
  var RODZAJE = { start: 1, 'continue': 1, end: 1 };

  // ── Daty i wiek: te same reguły co monitor (H, K, A, D w obesity_therapy_monitor.js) ──────

  function czescDaty(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    var d = m ? { y: +m[1], mo: +m[2], d: +m[3] } : null;
    if (!d) {
      m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
      d = m ? { y: +m[3], mo: +m[2], d: +m[1] } : null;
    }
    if (!d || !(d.y >= 1900 && d.y <= 2200) || !(d.mo >= 1 && d.mo <= 12) || !(d.d >= 1 && d.d <= 31)) return null;
    var t = new Date(d.y, d.mo - 1, d.d);
    return t.getFullYear() === d.y && t.getMonth() === d.mo - 1 && t.getDate() === d.d ? d : null;
  }

  function dataMs(v) {
    var d = czescDaty(v);
    return d ? new Date(d.y, d.mo - 1, d.d).getTime() : null;
  }

  function wiekMies(p) {
    return Math.round(((p && p.ageYears) || 0) * 12 + ((p && p.ageMonths) || 0));
  }

  function maDate(p) {
    return dataMs(p && p.dateISO) != null;
  }

  function dwieCyfry(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function opisWieku(p) {
    var m = wiekMies(p);
    return Math.floor(m / 12) + ' l. ' + (((m % 12) + 12) % 12) + ' mies.';
  }

  // „12.11.2024" albo — dla punktu bez daty — „w wieku 40 l. 10 mies.".
  function opisPunktu(p) {
    var d = czescDaty(p && p.dateISO);
    return d ? dwieCyfry(d.d) + '.' + dwieCyfry(d.mo) + '.' + d.y : 'w wieku ' + opisWieku(p);
  }

  // Początek zdania o wpisywanym punkcie: „Data 01.11.2024" albo „Wiek 40 l. 10 mies.".
  function momentPunktu(p) {
    var d = czescDaty(p && p.dateISO);
    return d ? 'Data ' + dwieCyfry(d.d) + '.' + dwieCyfry(d.mo) + '.' + d.y : 'Wiek ' + opisWieku(p);
  }

  // ── Substancja czynna (R6) ─────────────────────────────────────────────────────────────

  function tekst(v) {
    return v == null ? '' : String(v).trim();
  }

  // Klucz substancji czynnej punktu ('liraglutide', 'semaglutide', …) albo null („punkt
  // neutralny”). Monitor zapisuje w `drug` tekst opcji leku, a w `substance` etykietę substancji
  // (starsze punkty i import — klucz, polską nazwę albo nic), więc surowych pól nie porównujemy:
  // rozpoznaje je ta sama funkcja, którą Karta pacjenta wybiera kryteria ChPL. Moduł kryteriów
  // czytany w chwili wywołania; brak modułu, brak dopasowania, pusty lek albo wyjątek → null.
  function substancja(p) {
    try {
      if (!p || typeof p !== 'object') return null;
      var lek = tekst(p.drug);
      var sub = tekst(p.substance);
      if (!lek && !sub) return null;
      var K = w.ObesityResponseCriteria;
      if (!K || typeof K.resolveDrug !== 'function') return null;
      var r = K.resolveDrug(lek, sub);
      return r && typeof r.substanceKey === 'string' && r.substanceKey ? r.substanceKey : null;
    } catch (e) {
      return null;
    }
  }

  // Tekst przed pierwszym z podanych separatorów (gdy separator nie stoi na samym początku).
  function doSeparatora(s, separatory) {
    var koniec = s.length;
    separatory.forEach(function (sep) {
      var i = s.indexOf(sep);
      if (i > 0 && i < koniec) koniec = i;
    });
    return s.slice(0, koniec).trim();
  }

  // Krótka nazwa leku do komunikatów: „Saxenda (liraglutyd) – s.c. 1×/dobę” → „Saxenda”;
  // bez leku — etykieta substancji przed nawiasem; w ostateczności klucz substancji.
  function nazwaLeku(p) {
    try {
      var lek = doSeparatora(tekst(p && p.drug), [' (', ' –']);
      if (lek) return lek;
      var sub = doSeparatora(tekst(p && p.substance), [' (']);
      if (sub) return sub;
      return substancja(p) || '';
    } catch (e) {
      return '';
    }
  }

  // ── Kolejność i podział na cykle ───────────────────────────────────────────────────────

  function punktyLeczenia(lista) {
    return (Array.isArray(lista) ? lista : []).filter(function (p) {
      return p && typeof p === 'object' && RODZAJE[p.type] === 1;
    });
  }

  function tryb(punkty) {
    return punkty.length > 0 && punkty.every(maDate) ? 'daty' : 'wiek';
  }

  function klucz(p, tr) {
    return tr === 'daty' ? dataMs(p.dateISO) : wiekMies(p);
  }

  function uporzadkuj(lista) {
    var pts = punktyLeczenia(lista);
    var tr = tryb(pts);
    var z = pts.map(function (p, i) { return { p: p, i: i, k: klucz(p, tr) }; });
    z.sort(function (a, b) { return a.k - b.k || a.i - b.i; });
    return { tryb: tr, punkty: z.map(function (x) { return x.p; }) };
  }

  // ── Wpisy z jedną datą (DO13, wariant A) ──────────────────────────────────────────────
  //
  // Kolejność zależy od rodzaju wpisu i od tego, czy przed tą datą trwa leczenie — nie od kolejności notatek:
  //   • trwa cykl: jego Kontynuacje, jego Zakończenie, potem następny cykl;
  //   • nie trwa: Włączenie, Kontynuacje, Zakończenie. Samotne Zakończenie innego leku niż następny wpis albo
  //     zapisane przed Włączeniem należy do dawnego leczenia i stoi przed nim.
  // Kontynuacja z dnia zmiany leku należy do cyklu swojej substancji, a gdy jej nie rozpoznano albo oba cykle mają tę
  // samą — wg chwili zapisu. Wśród Kontynuacji jednego cyklu pomiar od pacjenta stoi przed pomiarem z gabinetu, dalej
  // wg chwili zapisu: ostatni wpis liczy ocena wg ChPL.
  // Element: { p — punkt, t — chwila zapisania wpisu albo null, kl i zapas — kolejność zastępcza }.

  /**
   * Chwila powstania WPISU (nie jego ostatniej wersji), z identyfikatora: wpis dziennika „otyl-<ms, podstawa 36>-…”,
   * dawny punkt monitora „<ms>-…”, wpis przeniesiony „otylm-<7 znaków>-<id dawnego punktu>”, także wielokrotnie.
   * Ta sama na każdym urządzeniu; poprawka jej nie zmienia. null — identyfikator bez chwili.
   */
  function chwilaZId(id) {
    var s = String(id == null ? '' : id).replace(/^(?:otylm-[0-9a-z]{7}-)+/, '');
    var wpis = /^otyl-([0-9a-z]{8})-/.exec(s);
    var dawny = /^(\d{13})-/.exec(s);
    var t = wpis ? parseInt(wpis[1], 36) : dawny ? Number(dawny[1]) : NaN;
    return t >= 1262304000000 && t < 4102444800000 ? t : null; // lata 2010–2100
  }

  // Bez chwili w identyfikatorze są tylko dawne punkty: najstarsze, między sobą w kolejności listy, a po przeniesieniu
  // w kolejności notatek (przeniesienie zapisuje listę po kolei, więc przerwane zostawia na liście punkty dalsze).
  // Tak samo punkty „Migracji z notatek”, która zapisuje całą listę w jednej chwili: rozstrzyga sama kolejność listy, więc
  // zapisanie listy w kolejności z ekranu niczego już nie przestawia.
  function zMigracji(x) { return /(?:^|-)\d{13}-mig-/.test(String(x.p.id)); }
  function wczesniejZapisany(a, b) {
    if ((a.t == null) !== (b.t == null)) return a.t == null ? -1 : 1;
    if (a.t !== b.t) return a.t - b.t;
    var zListy = a.t == null || (zMigracji(a) && zMigracji(b));
    return (zListy ? a.kl - b.kl || a.zapas - b.zapas : 0) || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0);
  }

  function pacjentPrzedGabinetem(a, b) {
    return (a.p.weightSource === 'pacjent' ? 0 : 1) - (b.p.weightSource === 'pacjent' ? 0 : 1) || wczesniejZapisany(a, b);
  }

  // Leczenie po wpisie: null — nie trwa; { sub } — trwa, z ostatnią rozpoznaną substancją.
  function poWpisie(cykl, p) {
    if (p.type === 'end') return null;
    return { sub: substancja(p) || (cykl && p.type !== 'start' ? cykl.sub : null) };
  }

  // `grupa` — wpisy z jedną datą w kolejności zapisania; `cykl` — leczenie przed tą datą.
  function ulozJednaDate(grupa, cykl) {
    function rodzaj(t) { return grupa.filter(function (x) { return x.p.type === t; }); }
    var W = rodzaj('start'), K = rodzaj('continue'), Z = rodzaj('end'), out = [];
    function wez(lista, x) {
      lista.splice(lista.indexOf(x), 1);
      out.push(x);
      cykl = poWpisie(cykl, x.p);
    }
    function innaNiz(x, sub) { var s = substancja(x.p); return !!(s && sub && s !== sub); }
    function przed(a, b) { return wczesniejZapisany(a, b) < 0; }
    while (W.length || K.length || Z.length) {
      if (!cykl) {
        // Cykl bez Włączenia zaczęty i zakończony tego dnia, zanim zapisano Włączenie, stoi pierwszy.
        var dawne = function (nast) { return innaNiz(Z[0], substancja(nast.p)) || przed(Z[0], nast); }; // Zakończenie dawnego leczenia
        // Pomiary z jego lekiem należą do niego, a nie do nowego leku.
        var subZ = Z.length ? substancja(Z[0].p) : null, nowe = W[0] || K.filter(function (k) { return innaNiz(k, subZ); })[0];
        var jegoK = subZ && nowe && innaNiz(nowe, subZ) ? K.filter(function (k) { return substancja(k.p) === subZ; }).sort(pacjentPrzedGabinetem) : [];
        if (jegoK.length) wez(K, jegoK[0]);
        else if (K.length && (!W.length ? !Z.length || !innaNiz(Z[0], substancja(K[0].p)) : Z.length && przed(K[0], Z[0]) && przed(Z[0], W[0]))) {
          wez(K, K.filter(function (k) { return !innaNiz(k, substancja(K[0].p)); }).sort(pacjentPrzedGabinetem)[0]);
        } else if (!W.length || (Z.length && dawne(W[0]))) wez(Z, Z[0]);
        else wez(W, W[0]);
        continue;
      }
      var z = Z.filter(function (x) { return !innaNiz(x, cykl.sub); })[0] || Z[0] || null;
      var nast = W[0] || null; // wpis zaczynający następny cykl
      var z2 = nast ? Z.filter(function (x) { return x !== z; })[0] : null;
      var subT = cykl.sub || (z ? substancja(z.p) : null);
      var subN = nast ? substancja(nast.p) || (z2 ? substancja(z2.p) : null) : null;
      var jego = [];
      K.forEach(function (k) {
        // Inna substancja w dniu Zakończenia albo Włączenia należy do następnego cyklu także wtedy, gdy zapisano ją
        // wcześniej: tak wygląda dawny zapis po dopisaniu Zakończenia (D5, pierwszy krok poprawki).
        if (innaNiz(k, subT) && (nast || z) ? false : !nast || innaNiz(k, subN) || przed(k, nast)) {
          jego.push(k);
          subT = subT || substancja(k.p);
          return;
        }
        if (!nast || przed(k, nast)) nast = k; // cykl zaczęty tego dnia bez Włączenia
        subN = subN || substancja(k.p);
      });
      // W zapisie bez Zakończenia przy zmianie leku pomiar z dotychczasowym lekiem stoi przed pomiarem z nowym.
      var sub = cykl.sub, poZmianie = function (k) { return innaNiz(k, sub) ? 1 : 0; };
      jego.sort(function (a, b) { return poZmianie(a) - poZmianie(b) || pacjentPrzedGabinetem(a, b); }).forEach(function (k) { wez(K, k); });
      if (z) wez(Z, z);
      else if (W.length) wez(W, W[0]); // Włączenie w trwającym cyklu (dawny zapis) — zostaje niezgodność
      else while (K.length) wez(K, K[0]);
    }
    return out;
  }

  /** Elementy (wyżej) → punkty w kolejności: data, a przy tej samej dacie reguła wariantu A. */
  function ulozWpisy(elementy) {
    var tr = tryb(elementy.map(function (x) { return x.p; }));
    var z = elementy.map(function (x) { return { x: x, k: klucz(x.p, tr), d: dataMs(x.p.dateISO) }; });
    // Lista bez części dat idzie wg wieku; w tym samym miesiącu życia, gdy daty są, najpierw data.
    var zDatami = Object.create(null);
    z.forEach(function (y) { zDatami[y.k] = zDatami[y.k] !== false && y.d != null; });
    z.sort(function (a, b) { return a.k - b.k || (zDatami[a.k] ? a.d - b.d : 0) || wczesniejZapisany(a.x, b.x); });
    var out = [], cykl = null;
    for (var i = 0, j; i < z.length; i = j) {
      for (j = i + 1; j < z.length && z[j].k === z[i].k && (!zDatami[z[i].k] || z[j].d === z[i].d);) j++;
      var grupa = z.slice(i, j).map(function (y) { return y.x; });
      (grupa.length > 1 ? ulozJednaDate(grupa, cykl) : grupa).forEach(function (x) { out.push(x.p); cykl = poWpisie(cykl, x.p); });
    }
    return out;
  }

  /**
   * Lista punktów → kolejność, którą da odczyt dziennika. `nowy` — punkt, który dopiero powstaje: jest zapisany ostatni, chyba
   * że ma już identyfikator z chwilą. Podgląd w DocPro i okno wpisu w Karcie nadają mu identyfikator zastępczy, bez chwili.
   */
  function ulozListe(lista, nowy) {
    var pts = punktyLeczenia(lista);
    return ulozWpisy(pts.map(function (p, i) {
      var t = chwilaZId(p.id);
      return { p: p, t: p === nowy && t == null ? Infinity : t, kl: 0, zapas: i };
    })).concat(lista.filter(function (p) { return pts.indexOf(p) < 0; }));
  }

  // Lista do zapisania: w innym porządku niż dotąd tylko wtedy, gdy dawny porządek czytałby się inaczej.
  function listaDoZapisu(dotad, nowy) {
    var u = ulozListe(dotad, nowy), o = uporzadkuj(dotad).punkty;
    return o.every(function (p, i) { return p === u[i]; }) ? dotad : u;
  }

  function podziel(lista) {
    var u = uporzadkuj(lista);
    var grupy = [];
    var biezaca = null;
    u.punkty.forEach(function (p) {
      if (!biezaca) {
        biezaca = [];
        grupy.push(biezaca);
      }
      biezaca.push(p);
      if (p.type === 'end') biezaca = null;
    });
    var niezgodnosci = [];
    var cykle = grupy.map(function (pts, i) {
      var starty = pts.filter(function (p) { return p.type === 'start'; });
      var ostatni = pts[pts.length - 1];
      var c = {
        numer: i + 1,
        punkty: pts,
        wlaczenie: starty[0] || null,
        zakonczenie: ostatni.type === 'end' ? ostatni : null,
        niezgodnosci: []
      };
      c.stan = c.zakonczenie ? 'zakonczony' : 'aktywny';
      if (starty.length > 1) c.niezgodnosci.push({ kod: 'dwa-wlaczenia', punkty: starty });
      if (starty.length && pts[0] !== starty[0]) c.niezgodnosci.push({ kod: 'wlaczenie-nie-pierwsze', punkty: [starty[0], pts[0]] });
      if (pts.length === 1 && ostatni.type === 'end') c.niezgodnosci.push({ kod: 'zakonczenie-bez-wizyt', punkty: [ostatni] });
      // R6: każde przejście substancji czynnej w obrębie cyklu (punkty neutralne pominięte).
      // Dopisywane po pozostałych kodach, żeby np. drugie Włączenie z innym lekiem dalej było
      // zgłaszane jako `dwa-wlaczenia`.
      var znanaS = null;
      var znanyP = null;
      pts.forEach(function (p) {
        var s = substancja(p);
        if (!s) return;
        if (znanaS && s !== znanaS) c.niezgodnosci.push({ kod: 'zmiana-substancji', punkty: [znanyP, p], z: znanaS, na: s });
        znanaS = s;
        znanyP = p;
      });
      c.niezgodnosci.forEach(function (n) {
        n.cykl = c.numer;
        niezgodnosci.push(n);
      });
      return c;
    });
    return { tryb: u.tryb, punkty: u.punkty, cykle: cykle, niezgodnosci: niezgodnosci };
  }

  // ── Sprawdzenie akcji (dodaj, edytuj, usuń) ────────────────────────────────────────────

  function blad(kod, komunikat, dodatki) {
    var r = { ok: false, kod: kod, komunikat: komunikat };
    if (dodatki) for (var k in dodatki) r[k] = dodatki[k];
    return r;
  }

  function indeksId(punkty, id) {
    var s = String(id == null ? '' : id);
    for (var i = 0; i < punkty.length; i++) if (punkty[i] && String(punkty[i].id) === s) return i;
    return -1;
  }

  // Miejsca w tablicy, w które warto wstawić punkt, od najbardziej naturalnego. Kolejność
  // w tablicy decyduje tylko przy remisie dat (albo wieku), np. Zakończenie i nowe Włączenie
  // tego samego dnia (R3) — wtedy próbujemy wstawić punkt przed kolejnymi remisami.
  function pozycje(baza, kand, ie) {
    var tr = tryb(punktyLeczenia(baza.concat([kand])));
    var k = klucz(kand, tr);
    var out = [];
    function dodaj(x) { if (out.indexOf(x) < 0) out.push(x); }
    dodaj(ie >= 0 ? ie : baza.length);
    var remisy = [];
    baza.forEach(function (p, i) {
      if (p && typeof p === 'object' && RODZAJE[p.type] === 1 && klucz(p, tr) === k) remisy.push(i);
    });
    if (remisy.length) {
      dodaj(remisy[remisy.length - 1] + 1);
      for (var j = remisy.length - 1; j >= 0; j--) dodaj(remisy[j]);
    }
    return out;
  }

  // Czy następny cykl zaczyna się innym lekiem niż ostatni znany lek zamykanego cyklu — razem z jego Zakończeniem, bo Włączenie
  // bywa zapisane bez leku.
  function innyLekPo(c1, c2) {
    var z = c1.punkty.map(substancja).filter(Boolean).pop(), na = c2.punkty.map(substancja).filter(Boolean)[0];
    return !!(z && na && z !== na);
  }

  function ocen(przed, po, kand, oryg, rodzaj, kl, opcje) {
    var nowy = podziel(po);
    var kKand = kand ? kl(kand) : null;

    function mapa(podzial) {
      var m = {};
      podzial.cykle.forEach(function (c) {
        c.punkty.forEach(function (p) { m[kl(p)] = c.numer; });
      });
      return m;
    }
    var mP = mapa(przed);
    var mN = mapa(nowy);
    var poKluczu = {};
    przed.punkty.forEach(function (p) { poKluczu[kl(p)] = p; });
    var wspolne = Object.keys(mN).filter(function (k) { return k !== kKand && mP[k] != null; });

    // Usunięcie wpisu innego niż Zakończenie: który z pozostałych przechodzi wtedy do innego cyklu i dokąd.
    function przejscie(n1, n2) {
      var koniec = przed.cykle[n1 - 1].zakonczenie, iK = nowy.punkty.indexOf(koniec), krotko = { krotko: 'Połączyłoby cykl ' + n1 + ' z cyklem ' + n2 };
      var ruch = nowy.punkty.filter(function (p, i) { return p !== koniec && (mP[kl(p)] === n1 ? i > iK : mP[kl(p)] === n2 && i < iK); })[0];
      if (!ruch) return blad('polaczenie-cykli', 'Usunięcie tego wpisu połączyłoby cykl ' + n1 + ' z cyklem ' + n2 + '.', krotko);
      if (mP[kl(oryg)] === n1 && przed.cykle[n1 - 1].punkty.every(function (p) { return p === koniec || p === oryg; })) {
        return blad('polaczenie-cykli', 'Bez tego wpisu w cyklu ' + n1 + ' zostałoby samo Zakończenie (' + opisPunktu(koniec) + ').', krotko);
      }
      var z = mP[kl(ruch)];
      return blad('polaczenie-cykli', 'Bez tego wpisu ' + { start: 'Włączenie', continue: 'Kontynuacja', end: 'Zakończenie' }[ruch.type] + ' ' + opisPunktu(ruch) +
        (Number(ruch.weight) > 0 ? ', ' + String(Number(ruch.weight)).replace('.', ',') + ' kg,' : '') + ' przeszł' + (ruch.type === 'continue' ? 'aby' : 'oby') +
        ' z cyklu ' + z + ' do cyklu ' + (z === n1 ? n2 : n1) + '. Najpierw popraw datę albo lek tamtego wpisu.', krotko);
    }

    // 1. Połączenie dwóch cykli (usunięte albo przesunięte Zakończenie).
    var scalone = null;
    for (var i = 0; i < wspolne.length; i++) {
      for (var j = i + 1; j < wspolne.length; j++) {
        var a = wspolne[i];
        var b = wspolne[j];
        if (mP[a] !== mP[b] && mN[a] === mN[b]) {
          var n1 = Math.min(mP[a], mP[b]);
          var n2 = Math.max(mP[a], mP[b]);
          var c2 = przed.cykle[n2 - 1];
          if (rodzaj === 'usun' && oryg.type !== 'end') return przejscie(n1, n2);
          // Zakończenie z dnia Włączenia, po którym leczenie tym samym lekiem ciągnie się bez nowego Włączenia, rozdziela jedno
          // leczenie: usunięcie je scala, i o to chodzi (dopisek o zbędnym Zakończeniu). Ocena zmienia się, więc pytamy.
          var c1 = przed.cykle[n1 - 1];
          if (rodzaj === 'usun' && n2 === n1 + 1 && oryg === c1.zakonczenie && c1.wlaczenie && maDate(oryg) &&
            c1.wlaczenie.dateISO === oryg.dateISO && !c2.wlaczenie &&
            !innyLekPo(c1, c2)) {
            scalone = 'Bez tego Zakończenia cykl ' + n1 + ' i cykl ' + n2 + ' będą jednym leczeniem, a redukcja i ocena wg ChPL policzą się od Włączenia ' +
              opisPunktu(c1.wlaczenie) + '. Usunąć punkt?';
            continue;
          }
          if (rodzaj === 'usun') {
            return blad('polaczenie-cykli', 'Usunięcie tego Zakończenia połączyłoby cykl ' + n1 + ' z cyklem ' + n2 + '. ' +
              (c2 && c2.wlaczenie
                ? 'Najpierw usuń albo zmień Włączenie cyklu ' + n2 + ' (' + opisPunktu(c2.wlaczenie) + ').'
                : 'Najpierw usuń albo przenieś wizyty cyklu ' + n2 + '.'),
              { krotko: 'Połączyłoby cykl ' + n1 + ' z cyklem ' + n2 });
          }
          return blad('polaczenie-cykli', 'Ta zmiana połączyłaby cykl ' + n1 + ' z cyklem ' + n2 + '. Zakończenie cyklu ' + n1 +
            ' musi zostać jego ostatnim punktem, przed wizytami cyklu ' + n2 + '.',
            { krotko: 'Połączyłoby cykl ' + n1 + ' z cyklem ' + n2 });
        }
      }
    }

    // 2. Rozcięcie cyklu (Zakończenie wpisane przed jego późniejszymi punktami). Wyjątki: odcięta
    //    część zaczyna się od Włączenia — to rozdzielenie dwóch Włączeń starego zapisu na dwa cykle;
    //    albo od pierwszego punktu nowej substancji, która już PRZED akcją zmieniała się w cyklu
    //    (R6) — to poprawka starego zapisu, a odcięta część staje się cyklem bez Włączenia.
    //    Pierwszy wyjątek nie dotyczy Kontynuacji: jej wcześniejsza data nie może rozdzielić Włączenia i Zakończenia z jednego dnia.
    function pozycjaPo(k) { return nowy.punkty.indexOf(poKluczu[k]); }
    var poczatekNowejSubstancji = {};
    przed.niezgodnosci.forEach(function (n) {
      if (n.kod === 'zmiana-substancji') poczatekNowejSubstancji[kl(n.punkty[1])] = 1;
    });
    var sprawdzone = {};
    for (i = 0; i < wspolne.length; i++) {
      var nc = mP[wspolne[i]];
      if (sprawdzone[nc]) continue;
      sprawdzone[nc] = 1;
      var czlonkowie = wspolne.filter(function (k) { return mP[k] === nc; });
      var numery = czlonkowie.map(function (k) { return mN[k]; });
      var najmniejszy = Math.min.apply(null, numery);
      if (Math.max.apply(null, numery) === najmniejszy) continue;
      var odciete = czlonkowie.filter(function (k) { return mN[k] > najmniejszy; })
        .sort(function (x, y) { return pozycjaPo(x) - pozycjaPo(y); })
        .map(function (k) { return poKluczu[k]; });
      var grupy = {};
      odciete.forEach(function (p) { var g = mN[kl(p)]; if (!grupy[g]) grupy[g] = p; });
      var poprawkaStaregoZapisu = Object.keys(grupy).every(function (g) {
        return (grupy[g].type === 'start' && !(kand && kand.type === 'continue')) || poczatekNowejSubstancji[kl(grupy[g])] === 1;
      });
      if (poprawkaStaregoZapisu) continue;
      if (odciete.length === 1 && odciete[0].type === 'end') {
        return blad('drugie-zakonczenie', 'Cykl ' + nc + ' ma już Zakończenie (' + opisPunktu(odciete[0]) + ').',
          { krotko: 'Cykl ' + nc + ' ma już Zakończenie (' + opisPunktu(odciete[0]) + ')' });
      }
      var wizyty = odciete.filter(function (p) { return p.type !== 'end'; }).length;
      return blad('zakonczenie-nie-ostatnie', 'Po ' + (kand ? opisPunktu(kand) : 'tym punkcie') + ' w cyklu ' + nc +
        ' są jeszcze wizyty (' + wizyty + '). Zakończenie musi być ostatnim punktem cyklu.',
        { krotko: 'Po tej dacie są jeszcze wizyty cyklu ' + nc });
    }

    // 3. Nowa niezgodność (stare, sprzed akcji, nie blokują — D5: nie poprawiamy po cichu).
    //    Przejście substancji (R6) rozpoznajemy po parze substancji i numerze jej wystąpienia
    //    w całej liście, nie po punktach: stare przejście przesunięte na inny punkt albo do cyklu
    //    o innym numerze nie jest nowe. Mimo zgodnej sygnatury przejście jest NOWE, gdy:
    //    (a) w jego cyklu — rozpoznanym po pozostałych punktach, nie po numerze — przed akcją nie
    //        było przejścia tej pary (zmiana daty nie przenosi starego przejścia do innego cyklu);
    //    (b) jego pierwszym punktem nowej substancji staje się dopiero tą akcją Zakończenie
    //        (Zakończenie ma lek swojego cyklu — także przy poprawce starego zapisu z kroku 2).
    //    Usunięcia R6 tu nie blokuje; Zakończenie, po którym zaczyna się inny lek, zatrzymuje krok 1.
    function sygnatury(lista) {
      var ile = {};
      return lista.map(function (n) {
        if (n.kod !== 'zmiana-substancji') return n.kod + '|' + n.punkty.map(kl).join(',');
        var para = n.z + '>' + n.na;
        ile[para] = (ile[para] || 0) + 1;
        return n.kod + '|' + para + '#' + ile[para];
      });
    }
    var paryPrzed = przed.cykle.map(function (c) {
      var s = {};
      c.niezgodnosci.forEach(function (n) { if (n.kod === 'zmiana-substancji') s[n.z + '>' + n.na] = 1; });
      return s;
    });
    function przejscieNowe(n) {
      if (kand && kand.type === 'end' && n.punkty[1] === kand && poczatekNowejSubstancji[kKand] !== 1) return true;
      var para = n.z + '>' + n.na;
      return !nowy.cykle[n.cykl - 1].punkty.some(function (p) {
        var k = kl(p);
        return k !== kKand && mP[k] != null && paryPrzed[mP[k] - 1][para] === 1;
      });
    }
    var bylo = {};
    sygnatury(przed.niezgodnosci).forEach(function (s) { bylo[s] = 1; });
    var sygNowe = sygnatury(nowy.niezgodnosci);
    var nowe = nowy.niezgodnosci.filter(function (n, ix) {
      if (n.kod !== 'zmiana-substancji') return !bylo[sygNowe[ix]];
      if (rodzaj === 'usun') return false;
      return !bylo[sygNowe[ix]] || przejscieNowe(n);
    });
    if (nowe.length) return komunikatNiezgodnosci(wybierzNiezgodnosc(nowe, nowy, kand), nowy, kand, rodzaj, oryg);

    var cN = kand ? cyklPunktu(nowy, kand) : null;
    var wynik = { ok: true, cykl: cN ? { numer: cN.numer, stan: cN.stan } : null };
    if (scalone) { wynik.potwierdz = scalone; wynik.uwaga = 'scalenie'; }

    // 4. Nowy cykl bez Włączenia — tylko świadomie (D2).
    if (kand && rodzaj === 'dodaj' && kand.type === 'continue' && cN && !cN.wlaczenie && cN.punkty.length === 1 && !opcje.bezWlaczenia) {
      var poprz = cN.numer > 1 ? nowy.cykle[cN.numer - 2] : null;
      return blad('nowy-cykl-bez-wlaczenia', poprz
        ? 'Cykl ' + poprz.numer + ' jest zakończony (' + opisPunktu(poprz.zakonczenie) + '). Ta wizyta rozpocznie cykl ' + cN.numer +
          '. Jeśli to wznowienie leczenia, zapisz ją jako Włączenie. Jeśli leczenie zaczęto poza monitorowaniem, zapisz cykl bez Włączenia — ocena odpowiedzi wg ChPL tego cyklu będzie wtedy wstrzymana.'
        : 'To pierwszy punkt leczenia. Jeśli leczenie zaczyna się teraz, zapisz go jako Włączenie. Jeśli zaczęto je poza monitorowaniem, zapisz cykl bez Włączenia — ocena odpowiedzi wg ChPL będzie wtedy wstrzymana.',
        { wybor: true, cyklPoprzedni: poprz ? poprz.numer : null });
    }

    // 5. Edycja przenosząca punkt do innego cyklu — pytamy.
    if (kand && rodzaj === 'edytuj' && oryg) {
      var cP = cyklPunktu(przed, oryg);
      var zP = cP ? cP.punkty.map(kl).filter(function (k) { return k !== kKand; }) : [];
      var zN = cN ? cN.punkty.map(kl).filter(function (k) { return k !== kKand; }) : [];
      var wspolnyCzlonek = zP.some(function (k) { return zN.indexOf(k) >= 0; });
      if (zP.length && !wspolnyCzlonek) {
        // Zmiana leku też może przenieść punkt, a cykle z tego samego dnia mogą się przy tym zamienić miejscami.
        var co = oryg.dateISO === kand.dateISO && wiekMies(oryg) === wiekMies(kand) ? 'Ta zmiana' : 'Nowa data';
        wynik.potwierdz = zN.length
          ? co + ' przenosi punkt ' + (cP.numer === cN.numer ? 'do innego cyklu' + (kand.drug ? ' (' + String(kand.drug).split(' (')[0] + ')' : '')
            : 'z cyklu ' + cP.numer + ' do cyklu ' + cN.numer) + '. Zapisać zmiany?'
          : co + ' wyprowadza punkt poza cykl ' + cP.numer + ' — powstanie osobny cykl ' + cN.numer +
            (cN.wlaczenie ? '' : ' bez Włączenia (ocena wg ChPL tego cyklu będzie wstrzymana)') + '. Zapisać zmiany?';
        wynik.uwaga = 'przeniesienie';
      }
    }
    return wynik;
  }

  function cyklPunktu(podzial, p) {
    for (var i = 0; i < podzial.cykle.length; i++) if (podzial.cykle[i].punkty.indexOf(p) >= 0) return podzial.cykle[i];
    return null;
  }

  // ── R9: wzrost przy Włączeniu i przy Zakończeniu cyklu dziecka ─────────────────────────

  function maWzrost(p) {
    var h = Number(p && p.height);
    return isFinite(h) && h > 0;
  }

  // Cykl dziecka: wiek przy Włączeniu cyklu (a w cyklu bez Włączenia — przy jego 1. punkcie)
  // poniżej 18 l. Tak samo grupę kryteriów ChPL wybiera Karta pacjenta (wiek przy Włączeniu).
  function cyklDziecka(podzial, p) {
    var c = cyklPunktu(podzial, p);
    var poczatek = c ? c.wlaczenie || c.punkty[0] : p;
    return wiekMies(poczatek) < 18 * 12;
  }

  // Czy punkt `p` z listy `lista` (lista zawiera już ten punkt) musi mieć wzrost.
  function wzrostWymagany(lista, p) {
    if (!p || typeof p !== 'object') return false;
    if (p.type === 'start') return true;
    if (p.type !== 'end') return false;
    var pts = Array.isArray(lista) ? lista : [];
    return cyklDziecka(podziel(pts.indexOf(p) >= 0 ? pts : pts.concat([p])), p);
  }

  function brakWzrostu(po, kand, oryg, rodzaj) {
    if (maWzrost(kand) || !wzrostWymagany(po, kand)) return null;
    // Stary punkt bez wzrostu wolno poprawiać bez dopisywania wzrostu, dopóki nie zmienia rodzaju.
    if (rodzaj === 'edytuj' && oryg && oryg.type === kand.type && !maWzrost(oryg)) return null;
    return blad('brak-wzrostu', kand.type === 'start'
      ? 'Punkt „Włączenie” wymaga wzrostu — od BMI przy włączeniu liczy się kwalifikacja i ocena odpowiedzi na leczenie.'
      : 'Zakończenie leczenia u dziecka wymaga wzrostu — u dzieci ocena odpowiedzi wg ChPL liczy się z BMI.',
      { krotko: 'Wymaga wzrostu' });
  }

  // Która z nowych niezgodności trafia do komunikatu. Kody sprzed R6 (dwa Włączenia, wizyta przed
  // Włączeniem, Zakończenie bez wizyt) mają pierwszeństwo — np. drugie Włączenie z innym lekiem
  // w aktywnym cyklu to dalej `dwa-wlaczenia`. Przy R6 numer wystąpienia pary nie mówi, KTÓRE
  // przejście jest nowe (nowe przejście wcześniej w liście przesuwa numerację starego), więc spośród
  // przejść tych par wybieramy to z kandydatem: najpierw jako pierwszy punkt nowej substancji,
  // potem jako ostatni punkt starej.
  function wybierzNiezgodnosc(nowe, nowy, kand) {
    var i;
    for (i = 0; i < nowe.length; i++) if (nowe[i].kod !== 'zmiana-substancji') return nowe[i];
    if (kand) {
      var pary = {};
      nowe.forEach(function (n) { pary[n.z + '>' + n.na] = 1; });
      var r6 = nowy.niezgodnosci.filter(function (n) { return n.kod === 'zmiana-substancji' && pary[n.z + '>' + n.na] === 1; });
      for (i = 0; i < r6.length; i++) if (r6[i].punkty[1] === kand) return r6[i];
      for (i = 0; i < r6.length; i++) if (r6[i].punkty[0] === kand) return r6[i];
    }
    return nowe[0];
  }

  // Czy po odmowie wizyty da się wykonać radę „zapisz najpierw Zakończenie cyklu (może mieć tę samą
  // datę), a tę wizytę jako Włączenie nowego cyklu”: cykl nie ma jeszcze Zakończenia i po wizycie
  // nie ma jego późniejszych punktów (remis daty się nie liczy — Zakończenie stanie po remisach).
  // W cyklu już zakończonym (także w remisie z jego Zakończeniem) drugie Zakończenie jest
  // odrzucane, a w środku cyklu Zakończenie odcięłoby jego późniejsze wizyty.
  function radaZakonczenia(c, kand, tr) {
    if (c.zakonczenie) return false;
    var k = klucz(kand, tr);
    return c.punkty.slice(c.punkty.indexOf(kand) + 1).every(function (p) { return klucz(p, tr) === k; });
  }

  // R6: komunikat zależny od roli kandydata w przejściu substancji. {Z} — lek ostatniego punktu
  // starej substancji, {NA} — lek pierwszego punktu nowej. Edycja, która nie zmienia substancji
  // punktu, a tylko jego miejsce (np. data przenosi wizytę do cyklu z innym lekiem), dostaje opis
  // ogólny — rada „zapisz Zakończenie, a tę wizytę jako Włączenie” byłaby wtedy myląca. Tę radę
  // dostaje też tylko wizyta, po której da się ją wykonać (`radaZakonczenia`).
  function komunikatZmianySubstancji(n, c, kand, rodzaj, oryg, tr) {
    var pZ = n.punkty[0];
    var pNa = n.punkty[1];
    var lekZ = nazwaLeku(pZ) || n.z;
    var lekNa = nazwaLeku(pNa) || n.na;
    var N = c.numer;
    var tylkoMiejsce = rodzaj === 'edytuj' && !!oryg && substancja(oryg) === substancja(kand);
    if (kand && !tylkoMiejsce && kand === pNa && kand.type === 'continue' && radaZakonczenia(c, kand, tr)) {
      return blad('zmiana-substancji', 'Ta wizyta ma inną substancję czynną (' + lekNa + ') niż wcześniejsze wizyty cyklu ' + N + ' (' + lekZ +
        '). Zmiana substancji czynnej zaczyna nowy cykl: zapisz najpierw Zakończenie cyklu ' + N + ' z lekiem ' + lekZ +
        ' (może mieć tę samą datę), a tę wizytę jako Włączenie nowego cyklu.',
        { krotko: 'Inna substancja niż w cyklu ' + N + ' (' + lekZ + ')' });
    }
    if (kand && !tylkoMiejsce && kand === pNa && kand.type === 'end') {
      return blad('zmiana-substancji', 'Zakończenie zamyka cykl ' + N + ' — zapisz je z lekiem tego cyklu (' + lekZ + '). Nowy lek (' + lekNa +
        ') zapiszesz potem jako Włączenie nowego cyklu, także tego samego dnia.',
        { krotko: 'Zakończenie z lekiem cyklu ' + N + ' (' + lekZ + ')' });
    }
    if (kand && !tylkoMiejsce && kand === pZ && kand.type === 'start') {
      return blad('zmiana-substancji', 'Wizyty cyklu ' + N + ' mają inną substancję czynną (' + lekNa + ') niż to Włączenie (' + lekZ +
        '). Włączenie musi mieć lek swojego cyklu — popraw lek albo datę.',
        { krotko: 'Inna substancja niż wizyty cyklu ' + N + ' (' + lekNa + ')' });
    }
    return blad('zmiana-substancji', 'Po tej zmianie w cyklu ' + N + ' zmieniałaby się substancja czynna (' + lekZ + ' → ' + lekNa +
      ') bez Zakończenia między wizytami. Zmiana substancji czynnej zaczyna nowy cykl — popraw lek albo datę.',
      { krotko: 'Zmiana substancji w cyklu ' + N });
  }

  function komunikatNiezgodnosci(n, nowy, kand, rodzaj, oryg) {
    var c = nowy.cykle[n.cykl - 1];
    var poprz = c.numer > 1 ? nowy.cykle[c.numer - 2] : null;
    if (n.kod === 'zmiana-substancji') return komunikatZmianySubstancji(n, c, kand, rodzaj, oryg, nowy.tryb);
    if (n.kod === 'dwa-wlaczenia') {
      var inne = n.punkty.filter(function (p) { return p !== kand; })[0] || n.punkty[0];
      return blad('dwa-wlaczenia', 'Cykl ' + c.numer + ' ma już Włączenie (' + opisPunktu(inne) + '). Nowy cykl rozpoczniesz po Zakończeniu cyklu ' + c.numer + '.',
        { krotko: 'Cykl ' + c.numer + ' ma już Włączenie (' + opisPunktu(inne) + ')' });
    }
    if (n.kod === 'wlaczenie-nie-pierwsze') {
      var wl = n.punkty[0];
      var pierwszy = n.punkty[1];
      if (kand && wl === kand) {
        return blad('wlaczenie-w-trakcie', momentPunktu(kand) + ' wypada w trakcie cyklu ' + c.numer + ' — wcześniej są już jego wizyty (pierwsza: ' +
          opisPunktu(pierwszy) + '). Włączenie musi być pierwszym punktem cyklu.',
          { krotko: 'Ta data wypada w trakcie cyklu ' + c.numer });
      }
      if (kand && pierwszy === kand) {
        if (poprz && poprz.zakonczenie) {
          return blad('przerwa', momentPunktu(kand) + ' wypada w przerwie między cyklem ' + poprz.numer + ' (zakończony ' + opisPunktu(poprz.zakonczenie) +
            ') a cyklem ' + c.numer + ' (Włączenie ' + opisPunktu(wl) + '). Popraw datę wizyty.',
            { krotko: 'Data w przerwie między cyklem ' + poprz.numer + ' a ' + c.numer });
        }
        return blad('przed-wlaczeniem', momentPunktu(kand) + ' jest wcześniej niż Włączenie (' + opisPunktu(wl) +
          '). Wizyta sprzed Włączenia nie należy do cyklu leczenia — popraw datę albo zapisz ją jako Włączenie.',
          { krotko: 'Data przed Włączeniem (' + opisPunktu(wl) + ')' });
      }
      return blad('wlaczenie-nie-pierwsze', 'Po tej zmianie Włączenie cyklu ' + c.numer + ' (' + opisPunktu(wl) + ') nie byłoby jego pierwszym punktem.',
        { krotko: 'Włączenie nie byłoby pierwszym punktem cyklu' });
    }
    if (n.kod === 'zakonczenie-bez-wizyt') {
      if (poprz && poprz.zakonczenie) {
        return blad('drugie-zakonczenie', 'Cykl ' + poprz.numer + ' jest już zakończony (' + opisPunktu(poprz.zakonczenie) +
          '). Drugie Zakończenie nie ma czego zamknąć — nowy cykl zaczyna Włączenie.',
          { krotko: 'Cykl ' + poprz.numer + ' jest już zakończony' });
      }
      return blad('zakonczenie-bez-wizyt', 'Zakończenie nie może być pierwszym punktem — w tym cyklu nie ma jeszcze wizyt.',
        { krotko: 'W cyklu nie ma jeszcze wizyt' });
    }
    return blad('niezgodnosc', 'Ta zmiana narusza reguły cykli leczenia.', { krotko: 'Narusza reguły cykli leczenia' });
  }

  function sprawdz(lista, akcja, opcje) {
    var o = opcje || {};
    var a = akcja || {};
    var punkty = Array.isArray(lista) ? lista.slice() : [];

    // Stały klucz każdego punktu na czas jednego sprawdzenia: id, a bez id — pozycja w tablicy.
    var klucze = typeof Map === 'function' ? new Map() : null;
    var zapas = [];
    function ustaw(p, k) {
      if (klucze) klucze.set(p, k);
      else zapas.push([p, k]);
    }
    function kl(p) {
      if (klucze) return klucze.get(p);
      for (var z = 0; z < zapas.length; z++) if (zapas[z][0] === p) return zapas[z][1];
      return undefined;
    }
    punkty.forEach(function (p, i) {
      if (p && typeof p === 'object') ustaw(p, p.id != null && String(p.id) !== '' ? 'id:' + String(p.id) : 'ix:' + i);
    });
    var przed = podziel(ulozListe(punkty, null));

    if (a.rodzaj === 'usun') {
      var iu = indeksId(punkty, a.id);
      if (iu < 0) return blad('brak-punktu', 'Nie znaleziono tego punktu leczenia.');
      var usuwany = punkty[iu];
      var bez = punkty.slice();
      bez.splice(iu, 1);
      bez = listaDoZapisu(bez, null);
      var r = ocen(przed, bez, null, usuwany, 'usun', kl, o);
      if (!r.ok) return r;
      r.punkty = bez;
      r.indeks = iu;
      var cu = cyklPunktu(przed, usuwany);
      if (usuwany.type === 'start' && cu && cu.wlaczenie === usuwany && !cu.punkty.some(function (p) { return p !== usuwany && p.type === 'start'; })) {
        r.potwierdz = 'Cykl ' + cu.numer + ' straci punkt odniesienia (Włączenie ' + opisPunktu(usuwany) +
          '). Ocena odpowiedzi wg ChPL tego cyklu w Karcie pacjenta zostanie wstrzymana. Usunąć punkt?';
        r.uwaga = 'utrata-wlaczenia';
      }
      return r;
    }

    if (a.rodzaj !== 'dodaj' && a.rodzaj !== 'edytuj') return blad('zla-akcja', 'Nieznana akcja.');
    var kand = a.punkt;
    if (!kand || typeof kand !== 'object' || RODZAJE[kand.type] !== 1) return blad('zly-rodzaj', 'Nieznany rodzaj wizyty.');

    var baza = punkty;
    var oryg = null;
    var ie = -1;
    if (a.rodzaj === 'edytuj') {
      ie = indeksId(punkty, a.id);
      if (ie < 0) return blad('brak-punktu', 'Nie znaleziono tego punktu leczenia.');
      oryg = punkty[ie];
      baza = punkty.slice();
      baza.splice(ie, 1);
      ustaw(kand, kl(oryg));
    } else {
      ustaw(kand, 'nowy');
    }

    // R7 (D4): Włączenie i Zakończenie z datą. Stary punkt bez daty wolno poprawiać bez
    // dopisywania daty, dopóki nie zmienia rodzaju.
    if ((kand.type === 'start' || kand.type === 'end') && !maDate(kand)) {
      var wymagana = a.rodzaj === 'dodaj' || oryg.type !== kand.type || maDate(oryg);
      if (wymagana) {
        return blad('brak-daty', kand.type === 'start'
          ? 'Punkt „Włączenie” wymaga daty wizyty — od niej liczą się okna oceny wg ChPL i granice cykli.'
          : 'Punkt „Zakończenie” wymaga daty wizyty — wyznacza koniec cyklu leczenia.',
          { krotko: 'Wymaga daty wizyty' });
      }
    }

    // R8 (P-OTYLOSC-WZROST): każdy nowy punkt z datą — Włączenie i Zakończenie sprawdził już R7.
    if (a.rodzaj === 'dodaj' && !maDate(kand)) {
      return blad('brak-daty', 'Punkt „Kontynuacja” wymaga daty wizyty — od niej liczą się tygodnie leczenia i okno oceny wg ChPL.',
        { krotko: 'Wymaga daty wizyty' });
    }

    // Ocenia się dokładnie ten układ, który da potem odczyt dziennika (DO13): inaczej przyjęty wpis z tej samej daty
    // co inny czytałby się później inaczej, niż pokazał ekran zapisu.
    var po = listaDoZapisu(baza.slice(0, ie < 0 ? baza.length : ie).concat([kand], ie < 0 ? [] : baza.slice(ie)), a.rodzaj === 'dodaj' && !a.przywracany ? kand : null);
    var wynik = ocen(przed, po, kand, oryg, a.rodzaj, kl, o);
    if (wynik.ok) {
      // R9 dopiero w znanym cyklu: przy Zakończeniu liczy się wiek przy Włączeniu tego cyklu.
      var rw = brakWzrostu(po, kand, oryg, a.rodzaj);
      if (rw) return rw;
      wynik.punkty = po;
      wynik.indeks = po.indexOf(kand);
      return wynik;
    }
    // Odmowa. Przyczynę podajemy z najbardziej naturalnego miejsca w remisie daty — chyba że któreś odpadło przez
    // zmianę substancji (R6): ta przyczyna nie zależy od miejsca, a odmowa z pierwszego (np. „wypada w trakcie cyklu”)
    // by ją zasłoniła. Pytanie o cykl bez Włączenia (D2, `wybor`) nie jest odmową — wizyta przejdzie po świadomym
    // wyborze (np. Kontynuacja z nowym lekiem w dniu Zakończenia), więc ma pierwszeństwo.
    if (wynik.wybor) return wynik;
    var miejsca = pozycje(baza, kand, ie);
    var pierwszy = null;
    var substancjaOdmowa = null;
    for (var j = 0; j < miejsca.length; j++) {
      var proba = baza.slice();
      proba.splice(miejsca[j], 0, kand);
      var r2 = ocen(przed, proba, kand, oryg, a.rodzaj, kl, o);
      if (r2.ok || r2.wybor) return wynik; // przeszłaby w innym miejscu, ale tak by się nie odczytała
      if (!pierwszy) pierwszy = r2;
      if (!substancjaOdmowa && r2.kod === 'zmiana-substancji') substancjaOdmowa = r2;
    }
    return substancjaOdmowa || pierwszy;
  }

  w.VildaCykleLeczenia = {
    VERSION: VERSION,
    uporzadkuj: uporzadkuj,
    ulozWpisy: ulozWpisy,
    ulozListe: ulozListe,
    chwilaZId: chwilaZId,
    podziel: podziel,
    sprawdz: sprawdz,
    opisPunktu: opisPunktu,
    substancja: substancja,
    nazwaLeku: nazwaLeku,
    wzrostWymagany: wzrostWymagany,
    innyLekPo: innyLekPo
  };
}(typeof window !== 'undefined' ? window : this));

/* ═════════════════════════════════════════════════════════════════════════════════════════════════
 * Dalej w tym samym pliku: dziennik leczenia otyłości (window.VildaDziennikOtylosci) i sekcja
 * „Wpisy leczenia” Karty pacjenta (window.VildaDziennikOtylosciUI) — P-OTYLOSC-DZIENNIK.
 * Jeden plik z modułem cykli (zamiast dwóch nowych), bo budżet instalacji PWA liczy żądania
 * (≤ 600, tests/unit/sw-precache-stron.test.mjs), a wszystkie pary aliasów są już wykorzystane —
 * jak „Pakiet badań” (vilda_lab_packages.js: dane, model i widok w jednym pliku). Style sekcji:
 * vilda_auth_ui.css, rozdział „Dziennik leczenia otyłości”. Moduły są od siebie niezależne:
 * dziennik czyta VildaCykleLeczenia tylko do porządku punktów, sekcja — oba w chwili wywołania.
 * ═════════════════════════════════════════════════════════════════════════════════════════════════ */

/*
 * Dziennik leczenia otyłości (window.VildaDziennikOtylosci).
 *
 * P-OTYLOSC-DZIENNIK (etapy 3 i 4 projektu „Leczenie otyłości — wpisy poza wizytą”; decyzje
 * właściciela 2026-11-17/18, makieta zaakceptowana 2026-11-18, „Etap 3 + 4 razem” 2026-11-18).
 *
 * Po co. Rodzic albo pacjent co miesiąc przysyła masę, a lekarz odsyła receptę. Punkty leczenia
 * otyłości żyły dotąd w zapisie wizyty (`obesityTherapyPoints` w migawce pacjenta), więc każdy
 * nowy punkt był nową wersją ostatniej wizyty — a masa przysłana miesiąc po wizycie nie może być
 * wersją tej wizyty (decyzja właściciela nr 2). Dziennik oddziela monitorowanie leczenia od wizyt.
 *
 * Gdzie. Każda WERSJA wpisu to osobna, zaszyfrowana notatka pacjenta w istniejącym magazynie
 * notatek, zapisana RAZ (`VildaVault.savePatientNoteOnce`) i nigdy nie nadpisywana:
 *   • kategoria `leczenie-otylosci` (każda wersja aplikacji przepuszcza taki identyfikator),
 *   • tytuł i pierwsza linia treści czytelne dla człowieka (starsza wersja aplikacji pokaże
 *     zwykłą notatkę „Leczenie otyłości — Kontynuacja 10.11.2026 · masa 74,6 kg (pacjent)…”),
 *   • ostatnia linia treści: dane wpisu w JSON `{"vildaOtylosc":1,…}`,
 *   • `clinicalDateISO` = data pomiaru, `linkedAgeMonths` = wiek w miesiącach.
 * Sejf zostaje bez zmian: tytuł, treść, kategoria i data kliniczna przechodzą przez zapis, eksport,
 * scalanie i synchronizację każdej wersji aplikacji, a nowe pole w treści szyfrowanej ginęłoby
 * w każdej z nich (biała lista pól w zapisie, odczycie i scalaniu).
 *
 * Model wpisu (decyzja właściciela nr 1: „poprawka to nowa wersja, usunięcie można cofnąć,
 * przy równoległej poprawce wybierasz wersję ręcznie”):
 *   • wpis ma stały `entryId` (= id jego pierwszej wersji),
 *   • każda wersja wskazuje wersje, które zastępuje (`parents`),
 *   • bieżąca wersja = jedyny „liść” (wersja, której nikt nie zastępuje),
 *   • dwa liście = KONFLIKT (ten sam wpis poprawiony równolegle na dwóch urządzeniach albo
 *     w dwóch kartach) — żadna wersja nie znika, lekarz wybiera; wybór to nowa wersja, która
 *     zastępuje oba liście (odrzucona zostaje w danych pacjenta),
 *   • usunięcie = wersja `retracted: true`; „Cofnij” = nowa wersja z treścią sprzed usunięcia.
 * Dwa nowe wpisy z dwóch urządzeń nigdy się nie nadpiszą — mają różne `entryId`. Możliwy
 * duplikat (ta sama data i masa) jest wykrywany przed zapisem (`duplikat`).
 *
 * Dawne punkty z migawki (sprzed dziennika) widać w projekcji od razu jako wpisy ze źródłem
 * „gabinet” (decyzja właściciela nr 4); do dziennika przenoszą się przy pierwszym zapisie wpisu
 * tego pacjenta. Przeniesiona wersja ma identyfikator wyliczony z identyfikatora punktu i treść
 * bez chwili ani urządzenia, więc dwa urządzenia przenoszące ten sam punkt zapisują tę samą
 * notatkę (zapis jednorazowy uzna drugą próbę za powtórkę). Punkt migawki, który ma już wpis
 * (po `legacyPointId` albo po id równym `entryId` — monitor zapisuje w migawce lustro dziennika),
 * nie wraca jako drugi wpis.
 *
 * Wizyta przy wersji (P-OTYLOSC-DO-KARTY, etap 4): wersja z pomiarem z gabinetu, zapisana w otwartej wizycie, niesie pole
 * `wizyta` ({ visitId, clinicalDateISO, pomiar? }), a jej notatka także `visitContext` — sejf przyjmie ją tylko wtedy, gdy ta
 * wizyta istnieje i ma tę datę. `pomiar: true` = wartości wzięto z pomiaru tej wizyty. Wersja od pacjenta (wystarczy jedna
 * taka wartość), z DocPro i przeniesiona (otylm-…) pola nie ma i zapisuje się bajt w bajt jak przed etapem 4.
 *
 * Unieważnienie (P-OTYLOSC-DO-KARTY, etap 6; DO3): wycofanie (`op` bez zmian) z polem `przyczyna` { kod, opis }. Starsza wersja
 * aplikacji czyta je jako zwykłe usunięcie. Wpis jest unieważniony, gdy przyczynę ma którakolwiek z jego wersji (`uniewaznienie`),
 * a takiego wpisu nie można przywrócić. Zwykłe usunięcie zapisuje się bajt w bajt jak przed etapem 6.
 *
 * Moduł niczego nie liczy klinicznie: reguły cykli zna `VildaCykleLeczenia`, ocenę wg ChPL —
 * `ObesityResponseCriteria`. Tu: zapis i odczyt wersji, składanie wpisów, konflikty, migracja,
 * projekcja na punkty w formacie monitora (`obesityTherapyPoints`).
 *
 * P-STATUS-DZIENNIK (wersja 3; decyzje właściciela 2026-11-28): `pomiarBiezacy` wskazuje Karcie najnowszą
 * masę z dziennika i ostatni zmierzony wzrost, a `trybBmiZOstatniegoWzrostu` mówi, czy BMI wolno z nich
 * policzyć (reguła „≈”, `REGULA_BMI_Z_OSTATNIEGO_WZROSTU` — próg jako dana). Samo BMI, centyle i kategorie
 * dalej liczy silnik `VildaBmi` w Karcie; moduł wybiera pomiary i nazywa tryb.
 */
(function (w) {
  'use strict';

  var VERSION = '3';
  var KATEGORIA = 'leczenie-otylosci';
  var ZNACZNIK = '{"vildaOtylosc":';
  var FORMAT = 1;
  var LINIA_OSTRZEZENIA = 'Wpis dziennika leczenia otyłości (Vilda) — nie edytuj tej notatki.';
  var TYPY = { start: 'Włączenie', 'continue': 'Kontynuacja', end: 'Zakończenie' };
  var ZRODLA = { gabinet: 1, pacjent: 1 };
  var OPERACJE = { zapis: 1, poprawka: 1, wycofanie: 1, przywrocenie: 1, rozstrzygniecie: 1, migracja: 1 };
  // Przyczyny unieważnienia: kody jak przy punktach leczenia GH (vilda_gh_punkty_karta.js), etykiety z ustaleń etapu 6.
  var PRZYCZYNY = Object.freeze({ omylkowy: 'Wpis omyłkowy', zdublowany: 'Wpis zdublowany', inna: 'Inna przyczyna' });

  // ── Drobne narzędzia ─────────────────────────────────────────────────────────────

  function liczba(v) {
    if (v == null || v === '') return null;
    var n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  function tekst(v, max) {
    var s = '';
    var surowy = v == null ? '' : String(v);
    for (var i = 0; i < surowy.length; i++) {
      var c = surowy.charCodeAt(i);
      if (c >= 32 || c === 10) s += surowy.charAt(i); // znaki sterujące (poza nową linią) odpadają
    }
    s = s.trim();
    return max && s.length > max ? s.slice(0, max) : s;
  }

  function dataISO(v) {
    var s = tekst(v);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return '';
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200) return '';
    var dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? s : '';
  }

  function dataMs(iso) {
    var s = dataISO(iso);
    if (!s) return null;
    return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getTime();
  }

  function dwieCyfry(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function dataPL(iso) {
    var s = dataISO(iso);
    return s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
  }

  function liczbaPL(n, miejsca) {
    if (n == null || !isFinite(n)) return '—';
    return (+Number(n).toFixed(miejsca == null ? 1 : miejsca)).toString().replace('.', ',');
  }

  /** Liczba do porównania wersji wpisu: jedno miejsce po przecinku, a gdy inna z `wszystkie` wyglądałaby tak samo — więcej. */
  function liczbaZRoznica(n, wszystkie) {
    var miejsca = 1;
    while (miejsca < 4 && wszystkie.some(function (x) { return x != null && x !== n && liczbaPL(x, miejsca) === liczbaPL(n, miejsca); })) miejsca += 1;
    return liczbaPL(n, miejsca);
  }

  // ── Dawka (P-OTYLOSC-DAWKA, temat B; decyzja właściciela 2026-11-19: „Przecinek + podpowiedzi”) ─────────────
  // Dawka jest wolnym tekstem z monitora DocPro („2,4”, „0.25”, „2,4 mg / tydz.”). Nic jej nie przelicza poza wykresem
  // dawki w Karcie, który bierze pierwszą liczbę (przecinek albo kropka). Zapis zostaje, jak go wpisano; tylko WIDOK
  // pokazuje przecinek dziesiętny. Jednostek nie dopisujemy — lekarz wpisuje je sam albo wybiera podpowiedź.

  /** Dawka do pokazania: kropka dziesiętna między cyframi → przecinek („0.25” → „0,25”). Reszta tekstu bez zmian. */
  function dawkaPL(dawka) {
    return String(dawka == null ? '' : dawka).trim().replace(/(\d)\.(\d)/g, '$1,$2');
  }

  /**
   * Podpowiedzi pod polem „Dawka” w monitorze: dawki z tabeli zwiększania dawki ChPL wybranego leku
   * (obesity_therapy.js, products[…].dosing.escalation — to samo źródło co zalecenia w module leczenia otyłości).
   * Wiersz z jedną dawką („0,25 mg”, „3,0 mg / dobę”, „2 tabl. rano + 1 tabl. wieczorem”) daje przycisk; lek podawany
   * 1×/tydz. dostaje „ / tydz.”, jak w zapisie „2,4 mg / tydz.”. Wiersz bez jednej dawki („5, 10 lub 15 mg”,
   * „+2,5 mg co ≥4 tyg.”) i uwaga przy dawce spoza zwykłego schematu („tylko dorośli…”) — jako zdanie pod przyciskami.
   * Zwraca { dawki: [{ wartosc, etykieta, uwaga }], uwagi: [tekst] }.
   */
  function podpowiedziDawek(eskalacja, czestosc) {
    var wynik = { dawki: [], uwagi: [] };
    var tygodniowo = /1\s*×\s*\/\s*tydz/i.test(String(czestosc || ''));
    var byly = {};
    (Array.isArray(eskalacja) ? eskalacja : []).forEach(function (x) {
      var dawka = dawkaPL(x && x.dose);
      if (!dawka) return;
      var etykieta = String((x && x.label) || '').trim();
      var uwaga = String((x && x.note) || '').trim();
      var jedna = /^\d+(?:,\d+)?\s*(?:mg|tabl)/i.test(dawka) && !/\s(?:lub|co)\s/i.test(dawka);
      if (!jedna) {
        wynik.uwagi.push((etykieta ? etykieta + ': ' : '') + dawka + (uwaga ? ' (' + uwaga + ')' : ''));
        return;
      }
      var wartosc = dawka + (tygodniowo && dawka.indexOf('/') < 0 ? ' / tydz.' : '');
      if (byly[wartosc]) return;
      byly[wartosc] = true;
      wynik.dawki.push({ wartosc: wartosc, etykieta: etykieta, uwaga: uwaga });
      if (uwaga && !/^dawka\b/i.test(uwaga)) wynik.uwagi.push(wartosc + ' — ' + uwaga);
    });
    return wynik;
  }

  function dzisISO(teraz) {
    var d = teraz instanceof Date ? teraz : new Date();
    return d.getFullYear() + '-' + dwieCyfry(d.getMonth() + 1) + '-' + dwieCyfry(d.getDate());
  }

  /** `chwila` (ms) — chwila wpisu inna niż teraz: drugi wpis jednej czynności ma być późniejszy od pierwszego. */
  function nowyId(chwila) {
    var losowe = '';
    try {
      if (w.crypto && typeof w.crypto.getRandomValues === 'function') {
        var a = new Uint8Array(8);
        w.crypto.getRandomValues(a);
        for (var i = 0; i < a.length; i++) losowe += (a[i] % 36).toString(36);
      }
    } catch (_e) { losowe = ''; }
    if (!losowe) losowe = Math.random().toString(36).slice(2, 10);
    return 'otyl-' + (typeof chwila === 'number' ? chwila : Date.now()).toString(36) + '-' + losowe;
  }

  // Krótki, stały skrót tekstu (FNV-1a 32-bit) — do identyfikatorów przeniesionych punktów.
  function skrot(s) {
    var h = 0x811c9dc5;
    var t = String(s == null ? '' : s);
    for (var i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 0x01000193) : (h * 0x01000193) | 0;
    }
    return ('0000000' + (h >>> 0).toString(36)).slice(-7);
  }

  function urzadzenie() {
    try {
      var ua = String((w.navigator && w.navigator.userAgent) || '');
      if (/iPad|Tablet/i.test(ua)) return 'tablet';
      if (/Mobi|iPhone|Android/i.test(ua)) return 'telefon';
    } catch (_e) { /* brak nawigatora */ }
    return 'komputer';
  }

  function kopia(o) {
    return JSON.parse(JSON.stringify(o));
  }

  // ── Dane wpisu ───────────────────────────────────────────────────────────────────

  /**
   * Normalizuje dane wpisu. Zwraca { ok, dane, bledy }. Reguły pól (R8/R9 — data, wzrost przy
   * Włączeniu i Zakończeniu dziecka) sprawdza moduł cykli na całej liście; tu tylko format.
   */
  function normalizuj(d) {
    var src = d || {};
    var bledy = [];
    var type = TYPY[src.type] ? src.type : null;
    if (!type) bledy.push('rodzaj');
    var date = dataISO(src.dateISO);
    if (!date) bledy.push('data');
    var weight = liczba(src.weight);
    if (!(weight > 0) || weight > 500) { bledy.push('masa'); weight = null; }
    var height = liczba(src.height);
    var wzrostWpisany = src.height != null && String(src.height).trim() !== '';
    if ((wzrostWpisany && height == null) || (height != null && (!(height > 0) || height > 260))) { bledy.push('wzrost'); height = null; }
    var ageYears = liczba(src.ageYears);
    var ageMonths = liczba(src.ageMonths);
    if (ageYears == null || ageYears < 0) ageYears = 0;
    if (ageMonths == null || ageMonths < 0) ageMonths = 0;
    var wsrc = ZRODLA[src.weightSource] ? src.weightSource : 'gabinet';
    var hsrc = height != null ? (ZRODLA[src.heightSource] ? src.heightSource : wsrc) : null;
    var dane = {
      type: type,
      dateISO: date,
      ageYears: Math.floor(ageYears),
      ageMonths: Math.floor(ageMonths),
      weight: weight,
      weightSource: wsrc,
      height: height,
      heightSource: hsrc,
      drug: tekst(src.drug, 200),
      substance: tekst(src.substance, 200),
      dose: tekst(src.dose, 80),
      comment: tekst(src.comment, 500)
    };
    return { ok: bledy.length === 0, dane: dane, bledy: bledy };
  }

  function znanaPrzyczyna(kod) { return typeof kod === 'string' && Object.prototype.hasOwnProperty.call(PRZYCZYNY, kod); }

  /** Przyczyna unieważnienia do zapisu: { ok: true, przyczyna: { kod, opis } } albo { ok: false, bledy: ['przyczyna' | 'opis'] }. */
  function przyczynaZapisu(x) {
    if (!x || !znanaPrzyczyna(x.kod)) return { ok: false, bledy: ['przyczyna'] };
    var opis = x.kod === 'inna' ? tekst(x.opis, 500) : '';
    return x.kod === 'inna' && !opis ? { ok: false, bledy: ['opis'] } : { ok: true, przyczyna: { kod: x.kod, opis: opis } };
  }

  /** Przyczyna z notatki. Kod z nowszej wersji aplikacji zostaje, bo to nadal unieważnienie; zły typ to zwykłe usunięcie (null). */
  function przyczynaZNotatki(meta) {
    var p = meta.retracted === true ? meta.przyczyna : null;
    return p && typeof p === 'object' && typeof p.kod === 'string' && p.kod ? { kod: p.kod, opis: tekst(typeof p.opis === 'string' ? p.opis : '', 500) } : null;
  }

  /** „Wpis omyłkowy”; przy innej przyczynie sam opis. Nieznany kod — opis albo ''. */
  function opisPrzyczyny(p) {
    if (!p) return '';
    return p.kod === 'inna' ? p.opis || PRZYCZYNY.inna : znanaPrzyczyna(p.kod) ? PRZYCZYNY[p.kod] : p.opis || '';
  }

  function bmi(dane) {
    var m = liczba(dane && dane.weight), h = liczba(dane && dane.height);
    return m > 0 && h > 0 ? m / Math.pow(h / 100, 2) : null;
  }

  function opisDanych(dane) {
    var czesci = [TYPY[dane.type] + ' ' + dataPL(dane.dateISO)];
    czesci.push('masa ' + liczbaPL(dane.weight, 1) + ' kg (' + dane.weightSource + ')');
    czesci.push(dane.height != null ? 'wzrost ' + liczbaPL(dane.height, 1) + ' cm (' + dane.heightSource + ')' : 'wzrost —');
    var lek = [dane.drug ? String(dane.drug).split(' –')[0].split(' - ')[0].trim() : '', dane.dose].filter(Boolean).join(' ');
    if (lek) czesci.push(lek);
    return czesci.join(' · ');
  }

  /** Lek wpisu bez substancji w nawiasie i opisu podania; bez leku — substancja; '' — nie ma ani jednego. */
  function krotkiLek(dane) {
    var lek = function (t) { return t && t !== '– wybierz –' ? String(t).split(' (')[0].split(' –')[0].split(' - ')[0].trim() : ''; };
    return lek(dane.drug) || lek(dane.substance);
  }

  /**
   * Czym różnią się wersje wpisu, słownie (Karta): „74,1 kg i 73,2 kg”, „jedna usunięta, druga 78,4 kg” (z przyczyną: „jedna unieważniona…”), a gdy nie tylko masą —
   * z nazwami pól („masa: 74,6 kg i 76,8 kg; data: 22.10.2026 i 10.08.2026”). Z `pokazana` (dane albo punkt) — czym
   * `wersje` różnią się od niej; pusty tekst, gdy żadnym z tych pól.
   */
  function roznice(wersje, pokazana) {
    var zywe = wersje.filter(function (v) { return !v.retracted; });
    var wszystkie = zywe.map(function (v) { return v.dane; }).concat(pokazana || []);
    var liczbaPola = function (d, pole) { return liczbaZRoznica(d[pole], wszystkie.map(function (x) { return x[pole]; })); };
    var rozne = [
      ['masa', function (d) { return liczbaPola(d, 'weight') + ' kg'; }],
      ['wzrost', function (d) { return d.height > 0 ? liczbaPola(d, 'height') + ' cm' : 'brak'; }],
      ['data', function (d) { return dataPL(d.dateISO) || 'brak'; }],
      ['wiek', function (d) { return d.ageYears + ' l. ' + d.ageMonths + ' mies.'; }],
      ['rodzaj', function (d) { return TYPY[d.type]; }],
      ['lek', function (d) { return krotkiLek(d) || 'brak'; }],
      ['dawka', function (d) { return dawkaPL(d.dose) || 'brak'; }]
    ].map(function (pole) {
      var teksty = zywe.map(function (v) { return pole[1](v.dane); }).filter(function (t, k, r) { return r.indexOf(t) === k; });
      return { nazwa: pole[0], z: pole[1], jest: pokazana ? teksty.join() !== pole[1](pokazana) : teksty.length > 1,
        tekst: teksty.length > 1 ? teksty.slice(0, -1).join(', ') + ' i ' + teksty[teksty.length - 1] : teksty.join() };
    }).filter(function (pole, _k, pola) { return pole.jest && !(pole.nazwa === 'wiek' && pola[2].jest); }); // inna data to zwykle i inny wiek
    var czesci = rozne.length === 1 && rozne[0].nazwa === 'masa' ? [rozne[0].tekst]
      : rozne.map(function (pole) { return pole.nazwa + ': ' + pole.tekst; });
    // Dwie wersje, które w wymienionych polach są takie same (przy trzech i więcej — obok innych): czym różnią się jeszcze.
    var takie = pokazana ? [] : zywe.map(function (v) {
      return zywe.filter(function (y) { return rozne.every(function (pole) { return pole.z(y.dane) === pole.z(v.dane); }); });
    }).filter(function (para) { return para.length > 1; })[0] || [];
    var rozni = function (pole) { return takie.some(function (v) { return v.dane[pole] !== takie[0].dane[pole]; }); };
    if (takie.length) czesci.push(rozni('comment') ? 'różny komentarz' : rozni('weightSource') || rozni('heightSource') ? 'różne źródło pomiaru'
      : rozni('ageYears') || rozni('ageMonths') ? 'różny wiek' : 'różny sposób zapisu');
    var stan = wersje.every(function (v) { return !v.retracted || v.przyczyna; }) ? 'unieważniona' : 'usunięta';
    if (zywe.length < wersje.length) czesci.push(zywe.length > 1 ? 'jedna wersja ' + stan : 'jedna ' + stan + ', druga ' + liczbaPL(zywe[0].dane.weight, 1) + ' kg');
    return czesci.join('; ');
  }

  // ── Zapis i odczyt wersji (notatka pacjenta) ─────────────────────────────────────

  var ID_WIZYTY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i; // jak w sejfie (Bvisit_identityValid)

  /** Oznaczenie wizyty { visitId, clinicalDateISO, pomiar? } albo null, gdy nie jest takie, jakie przyjmuje sejf. */
  function wizytaMeta(x) {
    if (!x || typeof x.visitId !== 'string' || !ID_WIZYTY.test(x.visitId) || !dataISO(x.clinicalDateISO)) return null;
    var wizyta = { visitId: x.visitId, clinicalDateISO: dataISO(x.clinicalDateISO) };
    if (x.pomiar === true) wizyta.pomiar = true;
    return wizyta;
  }

  /**
   * Wersja → ładunek `savePatientNoteOnce`. Pola wersji: id, entryId, parents, op, retracted,
   * dane, createdAtISO, urzadzenie, legacyPointId, przyczyna (tylko unieważnienie), wizyta. `wizyta` jest w treści i w `visitContext` (starszy sejf gubi to
   * drugie). Przeniesiony punkt (otylm-…) nigdy jej nie ma: każde urządzenie musi zapisać tę samą notatkę.
   * Obok wizyty stoi `karta`, w której wersję zapisano: po „Scal pacjentów” wizyta w Koszu zostaje pod dawną kartą (stanyWizyt).
   */
  function zakoduj(patientId, wersja) {
    var dane = wersja.dane;
    var meta = {
      vildaOtylosc: FORMAT,
      entryId: wersja.entryId,
      parents: (wersja.parents || []).slice(),
      op: wersja.op,
      retracted: !!wersja.retracted,
      dane: dane
    };
    if (wersja.createdAtISO) meta.createdAtISO = wersja.createdAtISO;
    if (wersja.urzadzenie) meta.urzadzenie = wersja.urzadzenie;
    if (wersja.legacyPointId) meta.legacyPointId = wersja.legacyPointId;
    var przyczyna = wersja.retracted && wersja.przyczyna || null, powod = opisPrzyczyny(przyczyna).replace(/\n/g, ' ');
    if (przyczyna) meta.przyczyna = { kod: przyczyna.kod, opis: przyczyna.opis || '' };
    if (wersja.widziane && wersja.widziane.length) meta.widziane = wersja.widziane;
    if (wersja.wizyta) { meta.wizyta = wersja.wizyta; meta.karta = patientId; }
    var tytul = 'Leczenie otyłości — ' + TYPY[dane.type] + ' ' + dataPL(dane.dateISO) + (przyczyna ? ' (unieważniony)' : wersja.retracted ? ' (usunięty)' : '');
    var tresc = (przyczyna ? 'Unieważniony: ' : wersja.retracted ? 'Usunięty z dziennika: ' : '') + opisDanych(dane) +
      (powod ? '\nPrzyczyna: ' + powod : '') +
      (dane.comment ? '\n' + dane.comment.replace(/\n/g, ' ') : '') +
      (wersja.zListy ? '\nPoprzednio (z listy w zapisie wizyty): ' + wersja.zListy : '') +
      '\n' + LINIA_OSTRZEZENIA + '\n' + JSON.stringify(meta);
    var wiekMies = Math.round((dane.ageYears || 0) * 12 + (dane.ageMonths || 0));
    var out = {
      id: wersja.id,
      patientId: patientId,
      category: KATEGORIA,
      title: tytul,
      body: tresc,
      clinicalDateISO: dane.dateISO
    };
    if (wiekMies > 0) out.linkedAgeMonths = wiekMies;
    if (wersja.wizyta) out.visitContext = { version: 1, visitId: wersja.wizyta.visitId, clinicalDateISO: wersja.wizyta.clinicalDateISO };
    return out;
  }

  function identyfikatory(l) {
    return Array.isArray(l) ? l.filter(function (p) { return typeof p === 'string' && p; }) : [];
  }

  /** Notatka → wersja albo null (nie wpis dziennika albo treść nieczytelna). */
  function odkoduj(notatka) {
    if (!notatka || notatka.category !== KATEGORIA || typeof notatka.body !== 'string') return null;
    var linie = notatka.body.split('\n');
    var json = null;
    for (var i = linie.length - 1; i >= 0; i--) {
      if (linie[i].indexOf(ZNACZNIK) === 0) { json = linie[i]; break; }
    }
    if (!json) return null;
    var meta;
    try { meta = JSON.parse(json); } catch (_e) { return null; }
    if (!meta || meta.vildaOtylosc !== FORMAT || typeof meta.entryId !== 'string' || !meta.entryId) return null;
    if (!OPERACJE[meta.op]) return null;
    var n = normalizuj(meta.dane);
    var wizyta = meta.op === 'migracja' || PRZENIESIONY.test(String(notatka.id)) ? null : wizytaMeta(meta.wizyta) || wizytaMeta(notatka.visitContext);
    // Data jest obowiązkowa w nowych wpisach (R8), ale punkt przeniesiony z migawki mógł jej nie mieć.
    if (!n.dane.type || n.dane.weight == null) return null;
    return {
      id: String(notatka.id),
      patientId: notatka.patientId,
      entryId: meta.entryId,
      parents: identyfikatory(meta.parents),
      widziane: identyfikatory(meta.widziane),
      op: meta.op,
      retracted: meta.retracted === true,
      przyczyna: przyczynaZNotatki(meta),
      dane: n.dane,
      createdAtISO: typeof meta.createdAtISO === 'string' ? meta.createdAtISO : null,
      urzadzenie: typeof meta.urzadzenie === 'string' ? meta.urzadzenie : null,
      legacyPointId: typeof meta.legacyPointId === 'string' ? meta.legacyPointId : null,
      zapisanoISO: notatka.createdAtISO || notatka.updatedAtISO || null,
      wizyta: wizyta,
      karta: wizyta && typeof meta.karta === 'string' && meta.karta || null
    };
  }

  function jestWpisem(notatka) {
    return !!(notatka && notatka.category === KATEGORIA);
  }

  // ── Składanie wpisów ─────────────────────────────────────────────────────────────

  function chwilaWersji(v) {
    var t = Date.parse(v.createdAtISO || v.zapisanoISO || '');
    return isFinite(t) ? t : 0;
  }

  function punktZDanych(dane, id, dziennik) {
    var p = {
      id: id,
      type: dane.type,
      ageYears: dane.ageYears,
      ageMonths: dane.ageMonths,
      weight: dane.weight,
      height: dane.height,
      bmi: bmi(dane) != null ? +bmi(dane).toFixed(1) : null,
      substance: dane.substance,
      drug: dane.drug,
      dose: dane.dose,
      dateISO: dane.dateISO,
      weightSource: dane.weightSource,
      heightSource: dane.heightSource
    };
    if (dane.comment) p.comment = dane.comment;
    if (dziennik) p.dziennik = dziennik;
    return p;
  }

  function idPunktuMigawki(p, i) {
    if (p && p.id != null && String(p.id) !== '') return String(p.id);
    return 'bez-id-' + skrot(JSON.stringify([p && p.type, p && p.dateISO, p && p.weight, p && p.ageYears, p && p.ageMonths, i]));
  }

  function daneZPunktuMigawki(p) {
    var h = liczba(p && p.height);
    return normalizuj({
      type: p && p.type,
      dateISO: p && p.dateISO,
      ageYears: p && p.ageYears,
      ageMonths: p && p.ageMonths,
      weight: p && p.weight,
      weightSource: 'gabinet',
      height: h > 0 ? h : null,
      heightSource: 'gabinet',
      drug: p && p.drug,
      substance: p && p.substance,
      dose: p && p.dose
    });
  }

  function uporzadkujPunkty(punkty) {
    var C = w.VildaCykleLeczenia;
    if (C && typeof C.uporzadkuj === 'function') {
      try { return C.uporzadkuj(punkty).punkty; } catch (_e) { /* niżej zapas */ }
    }
    var wszystkieZDatami = punkty.length > 0 && punkty.every(function (p) { return dataMs(p.dateISO) != null; });
    return punkty.slice().sort(function (a, b) {
      return wszystkieZDatami ? dataMs(a.dateISO) - dataMs(b.dateISO)
        : ((a.ageYears || 0) * 12 + (a.ageMonths || 0)) - ((b.ageYears || 0) * 12 + (b.ageMonths || 0));
    });
  }

  /** Punkty wpisów w kolejności tabeli; wpisy z jedną datą — regułą cykli (DO13), niezależnie od kolejności notatek. */
  function kolejnoscPunktow(wpisy) {
    var C = w.VildaCykleLeczenia;
    var migracja = function (v) { return v.op === 'migracja'; };
    var zNotatek = function (x) {
      var vs = x.wersje.filter(function (v) { return !v.zLustra; });
      // Przeniesiony wpis stoi wg chwili przeniesienia: jego pierwsza poprawka ma chwilę wcześniejszą niż przeniesienie reszty listy.
      var t = Math.min.apply(null, (vs.some(migracja) ? vs.filter(migracja) : vs).map(chwilaWersji).filter(Boolean));
      return isFinite(t) ? t : null;
    };
    return C.ulozWpisy(wpisy.map(function (x, i) {
      var zapisano = zNotatek(x), t = C.chwilaZId(x.punkt.id);
      if (t == null && !x.wersje.some(migracja)) t = zapisano;
      return { p: x.punkt, t: t, kl: zapisano ? 0 : 1, zapas: zapisano || i };
    }));
  }

  // ── Porządek bez pytań (P-OTYLOSC-PORZADEK; decyzja właściciela 2026-12-22: „zrób to automatycznie, bez raportu”) ──
  //
  // Wpisy porządkują się same przy każdym odczycie, tak samo na każdym urządzeniu. Żadna notatka nie jest przy tym
  // zmieniana ani usuwana, a para niepewna zostaje dwoma wpisami, jak dotąd.
  //   • LUSTRO — punkt listy w zapisie wizyty, który jest odbiciem wpisu dziennika (pole dziennik.entryId albo id
  //     otyl-… / otylm-…). To nie jest dawny punkt, więc nigdy się nie przenosi. Gdy na urządzeniu są notatki wpisu,
  //     decydują wyłącznie one. Gdy ich (jeszcze) nie ma, lustro działa jak zwykły wpis: z własnym źródłem masy
  //     i komentarzem, a „Popraw” i „Usuń” zapisują następną wersję tego samego wpisu.
  //   • POWTÓRKA — wpis powstały z przeniesienia innego wpisu dziennika (tak robiła wcześniejsza wersja aplikacji na
  //     urządzeniu, na które dotarła sama wizyta) albo drugi raz z tego samego dawnego punktu (inny skrót karty po
  //     „Scal pacjentów”). Liczy się raz — reguły przy dolaczPowtorke.

  var ID_WPISU = /^otylm?-./;
  var PRZENIESIONY = /^otylm-[0-9a-z]{7}-(.+)$/;

  /** Identyfikator punktu w postaci używanej w identyfikatorze przeniesionego wpisu (planMigracji). */
  function czysteId(id) {
    return String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
  }

  /** Lustro → wersja wpisu odtworzona na czas odczytu (nigdy nie jest zapisywana). Dawny punkt → null. */
  function wersjaZLustra(p) {
    var d = p.dziennik && typeof p.dziennik === 'object' ? p.dziennik : {};
    var entryId = typeof d.entryId === 'string' && d.entryId ? d.entryId : p.id != null && ID_WPISU.test(String(p.id)) ? String(p.id) : null;
    if (!entryId) return null;
    var h = liczba(p.height);
    var dane = normalizuj(Object.assign({}, p, { height: h > 0 ? h : null })).dane;
    if (dane.weight == null) return null; // takie lustro nie powstaje z dziennika
    var numer = typeof d.versionId === 'string' ? d.versionId : '';
    return {
      id: numer || entryId, // bez numeru wersji — pierwsza (jej id = entryId)
      entryId: entryId,
      parents: [],
      op: PRZENIESIONY.test(entryId) ? 'migracja' : 'zapis',
      retracted: false,
      dane: dane,
      createdAtISO: null,
      urzadzenie: null,
      legacyPointId: null,
      zapisanoISO: null,
      zLustra: true,
      numer: !!numer,
      inne: Array.isArray(d.inne) ? identyfikatory(d.inne) : null, // pozostałe wersje, jakie wpis miał przy zapisie wizyty
      niepewna: d.konflikt === true || d.brakuje === true // miał inną wersję (dawna lista nie podaje jej numeru)
    };
  }

  /**
   * Skąd wziął się wpis: { klucz, stopien }. Klucz jest wspólny dla wpisu i wszystkich jego powtórek (id wpisu, od
   * którego się zaczęły, albo „punkt:<id dawnego punktu>”); stopien = ile razy go przenoszono (0 — wpis pierwotny).
   */
  function pochodzenie(entryId, grupy) {
    var byly = Object.create(null);
    for (var stopien = 0; ; stopien++) {
      var m = byly[entryId] ? null : PRZENIESIONY.exec(entryId);
      if (!m) return { klucz: entryId, stopien: stopien };
      byly[entryId] = true;
      var zrodlo = m[1];
      (grupy[entryId] || []).forEach(function (v) { if (v.legacyPointId) zrodlo = v.legacyPointId; });
      if (!ID_WPISU.test(zrodlo)) return { klucz: 'punkt:' + czysteId(zrodlo), stopien: stopien + 1 };
      entryId = zrodlo;
    }
  }

  function dzienWpisu(v) {
    return v.dane.dateISO + '|' + v.dane.type;
  }

  // Sam pomiar i leczenie — bez źródła i komentarza, których przeniesienie nie niosło. „– wybierz –” to brak leku
  // (monitor czyści ten tekst na liście, a w dawnych wpisach dziennika mógł zostać).
  function trescPomiaru(v) {
    var d = v.dane;
    var lek = function (x) { return x === '– wybierz –' ? '' : x; };
    return JSON.stringify([d.type, d.dateISO, d.ageYears, d.ageMonths, d.weight, d.height, lek(d.drug), lek(d.substance), d.dose]);
  }

  // Same liczby — porównanie, którego nie zmieni inny zapis leku albo dawki.
  function liczbyPomiaru(v) {
    return JSON.stringify([v.dane.type, v.dane.dateISO, v.dane.weight, v.dane.height]);
  }

  function trescWersji(v) {
    return JSON.stringify([trescPomiaru(v), v.dane.weightSource, v.dane.heightSource, v.dane.comment]);
  }

  function zastapioneWersje(wersje) {
    var z = Object.create(null);
    wersje.forEach(function (v) { v.parents.forEach(function (id) { z[id] = true; }); });
    return z;
  }

  /** Wersje wpisu razem z wersjami dołączonych powtórek. */
  function wszystkieWersje(wpis) {
    return (wpis.powtorki || []).reduce(function (r, c) { return r.concat(c.wersje); }, wpis.wersje.slice());
  }

  /** Bieżące wersje („liście”). Pierwsza wersja wpisu (id = entryId) nie jest bieżąca, gdy jest jakakolwiek inna. */
  function liscieWersji(entryId, wersje) {
    var zastapione = zastapioneWersje(wersje);
    if (wersje.some(function (v) { return v.id !== entryId; })) zastapione[entryId] = true;
    var liscie = wersje.filter(function (v) { return !zastapione[v.id]; });
    return liscie.length ? liscie : [wersje[wersje.length - 1]]; // cykl w danych — bierzemy najnowszą
  }

  /** Kilka liści to konflikt, chyba że wszystkie są usunięte albo wszystkie żywe i jednakowe. */
  function sprzeczne(liscie) {
    if (liscie.every(function (v) { return v.retracted; })) return false;
    var wzor = trescWersji(liscie[0]);
    return !liscie.every(function (v) { return !v.retracted && trescWersji(v) === wzor; });
  }

  /**
   * Wersje do wyboru przy konflikcie: bieżące o różnej treści. Tę samą zmianę z dwóch urządzeń widać raz (późniejszą). Kilka
   * usuniętych to jedna pozycja: unieważniona, jeśli taka jest, bo ma przyczynę.
   */
  function doWyboru(wpis) {
    var usuniete = wpis.liscie.filter(function (v) { return v.retracted; });
    var usunieta = usuniete.filter(function (v) { return v.przyczyna; }).pop() || usuniete[usuniete.length - 1];
    return wpis.liscie.filter(function (v, i, r) {
      return v.retracted ? v === usunieta : !r.slice(i + 1).some(function (p) { return !p.retracted && trescWersji(p) === trescWersji(v); });
    });
  }

  /**
   * Czy lekarz widział wpis i jego powtórkę jako dwie różne wizyty (inny dzień albo rodzaj). Idziemy od najnowszej chwili
   * wstecz i rozstrzyga to, co było później: różny dzień — dwie wizyty, więc poprawka jednej nie może schować drugiej; ten
   * sam pomiar po obu stronach — dwa jednakowe wiersze, więc poprawka jednego dotyczy tego samego pomiaru (PO-2).
   * Kopia nie ma własnej chwili, jest stanem początkowym. Wersja nie jest wcześniejsza niż ta, którą zastąpiła, choćby
   * zegar urządzenia się spóźniał. Gdy nie ma tu wersji, z której powtórka powstała (`zrodlo` = false), dzień pierwszej
   * wersji wpisu nic nie znaczy: poprawiono go może wcześniej.
   */
  function osobneWizyty(wpis, powtorka, zrodlo) {
    var wszystkie = wpis.concat(powtorka), chwile = Object.create(null);
    var chwila = function (v) {
      if (chwile[v.id] === undefined) {
        chwile[v.id] = v.createdAtISO ? chwilaWersji(v) : 0;
        wszystkie.forEach(function (p) {
          if (p.createdAtISO && v.parents.indexOf(p.id) >= 0) chwile[v.id] = Math.max(chwile[v.id], chwila(p) + 1);
        });
      }
      return chwile[v.id];
    };
    var poKolei = function (a, b) { return chwila(a) - chwila(b) || (a.id < b.id ? -1 : 1); };
    var a = wpis.slice().sort(poKolei), b = powtorka.slice().sort(poKolei);
    var wtedy = function (wersje, t) { return wersje.filter(function (v) { return chwila(v) <= t; }).pop() || wersje[0]; };
    var osobne = false;
    wszystkie.map(chwila).sort(function (p, q) { return q - p; }).some(function (t) {
      var v = wtedy(a, t), z = wtedy(b, t);
      osobne = dzienWpisu(v) !== dzienWpisu(z) && (zrodlo || v.id !== v.entryId);
      return osobne || (!v.retracted && !z.retracted && trescPomiaru(v) === trescPomiaru(z));
    });
    return osobne;
  }

  /**
   * Dołącza powtórkę `c` do wpisu `x` tego samego pochodzenia. Zwraca false, gdy mają zostać osobno, jak dotąd.
   * Jednym wpisem są tylko wtedy, gdy na pewno chodzi o ten sam pomiar:
   *   • bieżąca decyzja przy powtórce objęła też wpis (zastepowane) — liczy się ta decyzja, a gdy obie strony mają własny,
   *     różny komentarz (przy powtórce lekarz nie widział komentarza wpisu) — „Wybierz wersję”;
   *   • powtórka objęta bieżącą decyzją we wpisie lub w innej jego powtórce — wpis zostaje, jaki jest;
   *   • powtórka usunięta, a jej treść widać we wpisie (albo wpis z tą samą treścią też usunięto);
   *   • powtórka ma teraz ten sam dzień, rodzaj i te same liczby co wpis;
   *   • ten sam dzień i rodzaj, powtórki nikt nie zmieniał — liczy się wpis (z jego późniejszymi poprawkami), chyba że
   *     lekarz zdecydował o samym wpisie, gdy powtórka stała obok niego w osobnym wierszu — wtedy „Wybierz wersję”;
   *   • ten sam dzień i rodzaj, poprawiono tylko powtórkę — jej treść jest następną wersją wpisu;
   *   • ten sam dzień i rodzaj, wpis i powtórkę zmieniono inaczej albo zmienioną powtórkę usunięto i przywrócono obok
   *     widocznego wpisu — „Wybierz wersję”;
   *   • jedną stronę usunięto decyzją, która objęła obie, a drugą w tym czasie poprawiono gdzie indziej — „Wybierz
   *     wersję”, tak samo jak przy wpisie bez powtórki.
   * Inny dzień albo rodzaj (lekarz mógł przerobić jeden z dwóch widocznych wpisów na inną wizytę) oraz usunięty wpis
   * przy żywej powtórce (lekarz mógł usunąć jeden z dwóch) — osobno, żeby nie zgubić pomiaru. Wiersze raz rozdzielone
   * zostają osobno także wtedy, gdy jeden wróci na dzień i rodzaj drugiego, dopóki nie mają znów tego samego pomiaru
   * (osobneWizyty). Osobny pomiar zostaje osobny także po usunięciu, żeby „Cofnij” i „Przywróć” oddały właśnie jego.
   */
  function dolaczPowtorke(x, c) {
    var pierwsza = c.wersje.filter(function (v) { return v.id === c.entryId; })[0] || null;
    var jakNaPoczatku = function (v) { return !!pierwsza && !v.retracted && trescPomiaru(v) === trescPomiaru(pierwsza); };
    // Wersje wpisu, z których mogła powstać powtórka (bez pierwszych wersji innych powtórek — to też kopie).
    var znane = wszystkieWersje(x);
    var skopiowane = znane.filter(function (v) {
      return jakNaPoczatku(v) && !x.powtorki.some(function (p) { return p.entryId === v.id; });
    });
    var pozniejsza = function (v, z) { return !!v.createdAtISO && chwilaWersji(v) > chwilaWersji(z); };
    var przezPowtorke = zastapioneWersje(c.liscie);
    // Decyzja przy powtórce, która objęła cały wpis, objęła też wersję, z której powtórka powstała: jedyną o tej treści
    // (druga = osobna decyzja lekarza) i nie zapisaną później.
    if (skopiowane.length === 1 && c.liscie.some(function (z) {
      return z.parents.indexOf(x.entryId) >= 0 && !pozniejsza(skopiowane[0], z);
    })) przezPowtorke[skopiowane[0].id] = true;
    // Przeniesienie nie niosło komentarza, więc przy powtórce lekarz go nie widział: własny go nie zastępuje.
    var innyKomentarz = function (v) {
      return !!v.dane.comment && c.liscie.some(function (z) { return !z.retracted && !!z.dane.comment && z.dane.comment !== v.dane.comment; });
    };
    var zostaje = x.liscie.filter(function (v) { return !przezPowtorke[v.id] || innyKomentarz(v); });
    if (!zostaje.length) {
      var wzor = x.liscie[x.liscie.length - 1].dane;
      x.liscie = c.liscie.map(function (v) { return v.retracted ? v : zUzupelnieniem(v, wzor); });
      x.powtorki.push(c);
      return true;
    }
    if (zostaje.every(function (v) { return przezPowtorke[v.id]; })) { // decyzja objęła cały wpis, zatrzymał go własny komentarz
      var zKomentarzem = zostaje[zostaje.length - 1].dane;
      x.liscie = zostaje.concat(c.liscie.map(function (v) { return v.retracted ? v : zUzupelnieniem(v, zKomentarzem); }));
      x.powtorki.push(c);
      return true;
    }
    x.liscie = zostaje;
    var zastapione = zastapioneWersje(x.powtorki.reduce(function (r, p) { return r.concat(p.liscie); }, x.liscie));
    var zywe = c.liscie.filter(function (v) { return !v.retracted && !zastapione[v.id]; });
    if (zywe.length) {
      var dzien = dzienWpisu(pierwsza || zywe[0]);
      var tenSamDzien = function (v) { return dzienWpisu(v) === dzien; };
      var poKopii = function (v) { return function (s) { return v.parents.indexOf(s.id) >= 0 || pozniejsza(v, s); }; };
      // Decyzja, która wymienia wpis bez tej powtórki, zapadła, gdy powtórka stała w osobnym wierszu: potem nie wolno jej już
      // schować jako „niezmienionej” (np. „Przywróć” wpisu obok niej). Przy kopii kopii i dwóch kartach mówi o tym usunięcie.
      var kopiaWpisu = PRZENIESIONY.exec(c.entryId);
      var osobnyWiersz = kopiaWpisu && kopiaWpisu[1] === czysteId(x.entryId) ? x.liscie.some(function (v) {
        return v.parents.length > 1 && v.parents.indexOf(x.entryId) >= 0 && v.parents.indexOf(c.entryId) < 0;
      }) : x.wersje.some(function (v) {
        return v.retracted && v.parents.indexOf(c.entryId) < 0 && skopiowane.every(poKopii(v));
      });
      var bezZmian = !osobnyWiersz && skopiowane.length > 0 && zywe.every(function (v) { return v === pierwsza; });
      var obecne = x.liscie.filter(function (v) { return !v.retracted; });
      if (!obecne.length && zastapione[c.entryId]) {
        // Usunięcie wpisu objęło też powtórkę, a ją w tym czasie poprawiono gdzie indziej: „Wybierz wersję”, tak samo jak
        // bez powtórki.
        var usunieta = x.liscie[x.liscie.length - 1].dane;
        x.liscie = x.liscie.concat(zywe.map(function (v) { return zUzupelnieniem(v, usunieta); }));
        x.powtorki.push(c);
        return true;
      }
      var jednakowe = zywe.every(function (v) {
        return obecne.some(function (o) { return trescPomiaru(o) === trescPomiaru(v); });
      });
      var rozdzielone = osobneWizyty(znane.filter(function (v) {
        return v.createdAtISO || v.entryId === x.entryId; // bez pierwszych wersji innych powtórek
      }), c.wersje, skopiowane.length > 0);
      if (!obecne.length || !(jednakowe || (!rozdzielone && (bezZmian ? obecne.some(tenSamDzien) : obecne.concat(zywe).every(function (v) {
        return dzienWpisu(v) === dzienWpisu(zywe[0]);
      }))))) {
        c.liscie = c.liscie.filter(function (v) { return !zastapione[v.id]; }); // bez wersji, które zastąpiła już decyzja we wpisie
        return false;
      }
      if (!bezZmian) {
        zywe = zywe.map(function (v) { return zUzupelnieniem(v, obecne[obecne.length - 1].dane); });
        // Poprawionej powtórce ustępuje tylko wersja wpisu, z której powtórka powstała — pod tymi samymi warunkami i gdy
        // powtórki nigdy nie usunięto (przywrócona obok widocznego wpisu to osobna decyzja, więc rozstrzyga lekarz).
        var bylaUsunieta = c.wersje.some(function (v) { return v.retracted; });
        x.liscie = x.liscie.filter(function (v) {
          return skopiowane.length !== 1 || bylaUsunieta || !jakNaPoczatku(v) || zywe.some(function (z) {
            return pozniejsza(v, z) || (v.dane.comment && z.dane.comment !== v.dane.comment);
          });
        }).concat(zywe);
      }
    } else {
      var widoczne = x.liscie.filter(function (o) { return !o.retracted; });
      var usuniete = c.liscie.filter(function (v) { return !zastapione[v.id]; });
      var calyWpis = usuniete.filter(function (v) { return v.parents.indexOf(x.entryId) >= 0; });
      if (widoczne.length && calyWpis.length) {
        // Usunięcie przy powtórce objęło cały wpis, a wpis w tym czasie poprawiono gdzie indziej: „Wybierz wersję”, tak samo
        // jak bez powtórki.
        x.liscie = x.liscie.concat(calyWpis);
      } else if (usuniete.some(function (v) {
        return !(widoczne.length ? widoczne : x.liscie).some(function (o) { return trescWersji(zUzupelnieniem(v, o.dane)) === trescWersji(o); });
      })) {
        // Usunięta powtórka nie ma własnego wiersza tylko wtedy, gdy jej treść widać we wpisie (albo gdy wpis z tą samą treścią
        // też usunięto). Inaczej zostaje wśród usuniętych, żeby „Cofnij” i „Przywróć” oddały właśnie ją — bez wersji, które
        // zastąpiła już decyzja we wpisie.
        c.liscie = usuniete;
        return false;
      }
    }
    x.powtorki.push(c);
    return true;
  }

  /**
   * Lista w zapisie wizyty wskazuje wersję wpisu, o której nie mówi żadna notatka na tym urządzeniu: jeszcze nie dotarła
   * albo ją usunięto. Tak samo, gdy lista ma pod tym samym identyfikatorem inny pomiar niż notatki (dawny punkt zmieniony
   * na dwóch kartach albo urządzeniach). Liczy się wtedy wersja, która jest, a ocena wg ChPL czeka (DO14 e) — chyba że
   * treść jest ta sama.
   */
  function brakujeWersji(x, lustro) {
    var zywe = x.liscie.filter(function (v) { return !v.retracted; });
    return zywe.length > 0 && !zywe.some(function (v) { return trescPomiaru(v) === trescPomiaru(lustro); });
  }

  /** Powtórka, która zostaje osobnym wpisem, a nikt jej nie zmienił: źródła i komentarz z ostatniej wersji tego pomiaru. */
  function zeZrodlem(c, x) {
    var v = c.liscie[0];
    if (c.liscie.length !== 1 || v.id !== c.entryId || v.op !== 'migracja') return c;
    var skad = wszystkieWersje(x).filter(function (o) { return trescPomiaru(o) === trescPomiaru(v); }).pop();
    return skad ? Object.assign({}, c, { liscie: [zUzupelnieniem(v, skad.dane)] }) : c;
  }

  // Przeniesienie nie niosło źródła (zawsze „gabinet”) ani komentarza. Czego lekarz na powtórce nie zmienił — z wpisu.
  function zUzupelnieniem(v, wzor) {
    var d = Object.assign({}, v.dane);
    if (d.weightSource === 'gabinet') d.weightSource = wzor.weightSource;
    if (d.heightSource === 'gabinet' && wzor.heightSource) d.heightSource = wzor.heightSource;
    if (!d.comment) d.comment = wzor.comment;
    return Object.assign({}, v, { dane: d });
  }

  /**
   * Unieważnienie usuniętego wpisu: { kod, opis, dzienISO, wersjaId } albo null. Rozstrzygają wszystkie wersje, nie ostatnia:
   * późniejsze zwykłe usunięcie z drugiego urządzenia nie może przywrócić „Przywróć”, a starsza aplikacja, która wpis przywróciła
   * albo wybrała jego wersję, przyczyny nie zna. Znosi je tylko świadomy wybór żywej wersji w „Wybierz wersję” (DO2 f). Żywego
   * wpisu i dwóch wersji nie ma czego unieważniać: lekarz musi je widzieć. `dzienISO` — dzień czynności, nie data pomiaru.
   * Unieważnienie samej powtórki, gdy stała w osobnym wierszu, nie dotyczy wpisu, do którego ją potem dołączono: liczy się tylko
   * to, które objęło też wpis (wymienia go w `parents` albo jest jego bieżącą wersją).
   */
  function uniewaznienie(x) {
    var wersje = wszystkieWersje(x);
    var dotyczy = function (y) { return x.wersje.indexOf(y) >= 0 || x.liscie.indexOf(y) >= 0 || y.parents.indexOf(x.entryId) >= 0; };
    var zniesione = zastapioneWersje(wersje.filter(function (v) { return v.op === 'rozstrzygniecie' && !v.retracted; }));
    var v = wersje.filter(function (y) { return y.retracted && y.przyczyna && !zniesione[y.id] && dotyczy(y); }).sort(poChwili).pop();
    if (!v) return null;
    var chwila = chwilaWersji(v);
    return { kod: v.przyczyna.kod, opis: v.przyczyna.opis, dzienISO: chwila ? dzisISO(new Date(chwila)) : '', wersjaId: v.id };
  }

  function wpisZWersji(x) {
    var liscie = x.liscie.slice().sort(poChwili);
    var biezaca = liscie[liscie.length - 1];
    var stan = sprzeczne(liscie) ? 'konflikt' : biezaca.retracted ? 'usuniety' : 'ok';
    if (stan === 'usuniety') {
      // Usunięty niezależnie na dwóch urządzeniach, a na jednym wcześniej poprawiony: „Przywróć” oddaje poprawioną treść.
      var pierwsza = x.wersje.filter(function (v) { return v.id === x.entryId; })[0];
      biezaca = liscie.filter(function (v) { return pierwsza && trescWersji(v) !== trescWersji(pierwsza); }).pop() || biezaca;
    }
    var wpis = { entryId: x.entryId, stan: stan, biezaca: biezaca, liscie: liscie, wersje: x.wersje, powtorki: x.powtorki, brakuje: x.brakuje || [], zListy: x.zListy || [], uniewaznienie: stan === 'usuniety' ? uniewaznienie(x) : null, punkt: null };
    if (stan !== 'usuniety') {
      // Przy konflikcie projekcja bierze najnowszą nieusuniętą wersję, oznaczoną konfliktem.
      var zywe = liscie.filter(function (v) { return !v.retracted; });
      var widoczna = zywe[zywe.length - 1];
      wpis.punkt = punktZDanych(widoczna.dane, x.entryId, { entryId: x.entryId, versionId: widoczna.id, konflikt: stan === 'konflikt' });
      if (wpis.brakuje.length) wpis.punkt.dziennik.brakuje = true;
      // Numery pozostałych wersji idą z listą do zapisu wizyty: inne urządzenie wie wtedy, że którejś jeszcze nie ma.
      var inne = (stan === 'konflikt' ? liscie : []).concat(wpis.brakuje).map(function (v) { return v.id; })
        .filter(function (id, i, r) { return id && id !== widoczna.id && r.indexOf(id) === i; });
      if (inne.length) wpis.punkt.dziennik.inne = inne;
    }
    return wpis;
  }

  /**
   * Dwa widoczne wpisy, które mogą być tym samym pomiarem: wspólne pochodzenie, ale inny dzień albo rodzaj (dolaczPowtorke),
   * albo różne pochodzenie i te same liczby jednego dnia (punkt dodany w DocPro w dawnej wersji aplikacji). Aplikacja ich nie
   * łączy, bo nie ma pewności. `powtarza` — punkt pierwszego z nich — służy tylko dopiskowi w Karcie; lista i ocena bez zmian.
   * Wpisy o różnych lekach nie są powtórką (decyzja właściciela 2026-12-31).
   */
  function mozliwaPowtorka(wpis, wczesniejsze) {
    var pierwszy = wpis.punkt && wczesniejsze.filter(function (y) { return y.punkt && !innyLek(wpis.punkt, y.punkt); })[0];
    if (pierwszy) wpis.powtarza = pierwszy.punkt;
  }

  /** Dwie różne substancje. Bez leku w którymś wpisie nie wiadomo, a preparaty tej samej substancji to nie inny lek. */
  function innyLek(a, b) {
    var x = w.VildaCykleLeczenia.substancja(a), y = w.VildaCykleLeczenia.substancja(b);
    return !!x && !!y && x !== y;
  }

  function toSamoCo(a, b) {
    return a.type === b.type && !!a.dateISO && a.dateISO === b.dateISO && Number(a.weight) === Number(b.weight) && (Number(a.height) || 0) === (Number(b.height) || 0);
  }

  // Dwa Włączenia albo dwa Zakończenia tego samego leczenia z jedną datą — zwykle to samo zdarzenie wpisane na dwóch
  // urządzeniach, każde z własną masą. Reguła kolejności ich nie odróżni od dwóch cykli z jednego dnia.
  function toSamoZdarzenie(a, b) {
    return a.type === b.type && a.type !== 'continue' && !!a.dateISO && a.dateISO === b.dateISO && !innyLek(a, b);
  }

  // Zakończenie z dnia Włączenia, którego powtórki aplikacja już połączyła: dopisane, żeby rozdzielić powtórzone Włączenie
  // („Dopisz Zakończenie przed …” w monitorze), jest zbędne i zamyka cykl w dniu jego rozpoczęcia. Zakończenie poprzedniego
  // leku z tego samego dnia należy do poprzedniego cyklu i jest potrzebne.
  function zbedneZakonczenia(wpisy, punkty) {
    var wpis = function (p) { return p && wpisy.filter(function (x) { return x.punkt === p; })[0]; };
    w.VildaCykleLeczenia.podziel(punkty).cykle.forEach(function (c, i, cykle) {
      var W = wpis(c.wlaczenie), Z = wpis(c.zakonczenie);
      if (!W || !Z || !W.powtorki.length || !W.punkt.dateISO || W.punkt.dateISO !== Z.punkt.dateISO) return;
      // Potrzebne jest wtedy, gdy po nim zaczyna się inny lek: bez niego dwa leczenia stałyby w jednym cyklu.
      if (!cykle[i + 1] || !w.VildaCykleLeczenia.innyLekPo(c, cykle[i + 1])) Z.zbedne = true;
    });
  }

  function wpisZMigawki(m) {
    var n = daneZPunktuMigawki(m.punkt);
    var p = kopia(m.punkt);
    p.id = m.id;
    if (n.dane.weightSource) p.weightSource = 'gabinet';
    if (liczba(p.height) > 0) p.heightSource = 'gabinet';
    p.dziennik = { entryId: null, versionId: null, konflikt: false, migawka: true };
    return { entryId: null, stan: 'migawka', biezaca: null, liscie: [], wersje: [], powtorki: [], punkt: p, migawka: m };
  }

  function poChwili(a, b) {
    return chwilaWersji(a) - chwilaWersji(b) || (a.id < b.id ? -1 : 1);
  }

  /**
   * Składa dziennik pacjenta z notatek i punktów migawki.
   * Zwraca { wpisy, punkty, konflikty, niezmigrowane, nieczytelne, maDziennik }:
   *   wpisy[]   — { entryId, stan: 'ok'|'konflikt'|'usuniety'|'migawka', biezaca, liscie, wersje, powtorki, brakuje, punkt }
   *               powtorki — dołączone powtórki tego wpisu; brakuje — wersje znane tylko z listy wizyty (wpis działa jak
   *               zwykły, wybierać nie ma czego, ale ocena wg ChPL czeka: punkt ma wtedy dziennik.brakuje)
   *               uniewaznienie — tylko przy 'usuniety': { kod, opis, dzienISO, wersjaId } albo null
   *               powtarza — tylko przy możliwej powtórce, której nie dołączono (mozliwaPowtorka); zbedne — Zakończenie
   *               z dnia Włączenia, którego powtórki połączono
   *   punkty[]  — projekcja w formacie monitora (bez usuniętych), uporządkowana jak tabela monitora
   *   konflikty — wpisy w stanie 'konflikt'
   */
  function zloz(notatki, punktyMigawki) {
    var wersje = [];
    var nieczytelne = [];
    (Array.isArray(notatki) ? notatki : []).forEach(function (n) {
      if (!jestWpisem(n)) return;
      var v = odkoduj(n);
      if (v) wersje.push(v); else nieczytelne.push(n);
    });
    var grupy = Object.create(null);
    var miejsca = []; // kolejność wpisów: najpierw notatki, potem lista z zapisu wizyty
    var dopisz = function (v) {
      if (!grupy[v.entryId]) { grupy[v.entryId] = []; miejsca.push(v.entryId); }
      grupy[v.entryId].push(v);
    };
    // Które wpisy opisują punkt listy: jego id i każdego, z którego go przeniesiono (także dawnego punktu) → wpisy.
    // `wprost` — wpis tego punktu, a dla dawnego punktu ten, który z niego przeniesiono; bez tego — tylko powtórka.
    var opisane = Object.create(null);
    var lustra = Object.create(null); // odbicia wpisów z listy, których notatek tu nie ma: entryId → wersje
    var opisz = function (v) {
      var dodaj = function (id, wprost) {
        var o = opisane[id] = opisane[id] || [];
        if (!o.some(function (y) { return y.entryId === v.entryId; })) o.push({ entryId: v.entryId, wprost: wprost });
      };
      dodaj(v.entryId, true);
      var skad = PRZENIESIONY.exec(v.entryId);
      [v.legacyPointId, skad && skad[1]].forEach(function (id) { if (id) dodaj(id, !ID_WPISU.test(id)); });
      while (skad && (skad = PRZENIESIONY.exec(skad[1]))) dodaj(skad[1], false);
    };
    var znane = Object.create(null); // wersje, o których mówią notatki
    wersje.forEach(function (v) {
      dopisz(v);
      opisz(v);
      v.parents.concat(v.id, v.widziane).forEach(function (id) { znane[id] = true; });
    });
    // Powtórka mówi coś o punkcie listy tylko wtedy, gdy była z tego samego dnia i rodzaju. Wpis przeniesiony na inny
    // dzień to osobny wiersz, a jego notatki jeszcze nie dotarły.
    var opisujacy = function (id, v) {
      return (opisane[id] || opisane[czysteId(id)] || []).filter(function (y) {
        return y.wprost || (grupy[y.entryId] || []).concat(lustra[y.entryId] || []).some(function (o) { return dzienWpisu(o) === dzienWpisu(v); });
      }).map(function (y) { return y.entryId; }).sort(function (x, y) { return x.length - y.length || (x < y ? -1 : 1); })[0] || null;
    };
    var nieznane = []; // wersje z listy, o których notatki tego wpisu nie mówią
    // Punkty listy, których wersję tu znamy. Czy lista ma przy nich inny pomiar, wiadomo dopiero po złożeniu wszystkich wersji (niżej).
    var naLiscie = [];
    var innyPomiar = function (entryId, idWersji, dane, punkt) {
      if (dane.weight != null) naLiscie.push({ id: null, entryId: entryId, parents: [], retracted: false, dane: dane, zLustra: true, zamiast: idWersji, punktListy: punkt });
    };
    // Pozostałe wersje, jakie wpis miał przy zapisie wizyty, a których tu nie ma — bez treści, bo lista jej nie podaje.
    var bezTresci = function (lustro) {
      var brak = function (id) { return Object.assign({}, lustro, { id: id, nieznana: true, zamiast: id ? null : lustro.id }); };
      if (lustro.inne) return lustro.inne.filter(function (id) { return !znane[id]; }).map(brak);
      return lustro.niepewna ? [brak(null)] : [];
    };
    var lista = [];
    (Array.isArray(punktyMigawki) ? punktyMigawki : []).forEach(function (p, i) {
      if (!p || typeof p !== 'object') return;
      if (p.type !== 'start' && p.type !== 'continue' && p.type !== 'end') return;
      var lustro = wersjaZLustra(p);
      if (!lustro) {
        var d = daneZPunktuMigawki(p);
        lista.push({ punkt: { id: idPunktuMigawki(p, i), punkt: p }, dane: d.dane, tresc: trescPomiaru(d) });
        return;
      }
      lustro.punktListy = p; // tylko w pamięci: lista do zapisu wizyty oddaje go bez zmian (lustro)
      if (opisujacy(lustro.entryId, lustro)) { // są notatki wpisu — decydują one
        if (!lustro.numer) return;
        nieznane.push.apply(nieznane, bezTresci(lustro));
        if (!znane[lustro.id]) nieznane.push(lustro);
        else innyPomiar(lustro.entryId, lustro.id, lustro.dane, p);
      } else lista.push({ lustro: lustro });
    });
    lista.forEach(function (x) {
      if (!x.lustro) return;
      opisz(x.lustro);
      (lustra[x.lustro.entryId] = lustra[x.lustro.entryId] || []).push(x.lustro);
    });
    // „Scal pacjentów” potrafi zostawić na liście ten sam dawny punkt dwa razy. Bez zmian liczy się raz, a z inną treścią
    // dostaje własny identyfikator — inaczej przeniesienie zgubiłoby jeden z dwóch pomiarów. Sam identyfikator zostaje przy
    // treści, którą ma już wpis tego punktu, a bez wpisu — przy tej o mniejszym skrócie: niezależnie od kolejności na liście.
    // Treść, która jest już wersją wpisu (obie karty miały dziennik), nie staje się drugim wpisem.
    var dawne = Object.create(null);
    lista = lista.filter(function (x) {
      if (x.lustro) return true;
      var te = dawne[x.punkt.id] = dawne[x.punkt.id] || [];
      if (te.some(function (y) { return y.tresc === x.tresc; })) return false;
      te.push(x);
      return true;
    });
    Object.keys(dawne).forEach(function (id) {
      if (dawne[id].length < 2) return;
      var opis = (opisane[id] || opisane[czysteId(id)] || []).map(function (y) { return y.entryId; });
      var tresci = wersje.concat(lista.map(function (x) { return x.lustro; }).filter(Boolean))
        .filter(function (v) { return opis.indexOf(v.entryId) >= 0; }).map(trescPomiaru);
      var kolejnosc = function (x) { return (tresci.indexOf(x.tresc) >= 0 ? '0' : '1') + skrot(x.tresc); };
      dawne[id].sort(function (x, y) { return kolejnosc(x) < kolejnosc(y) ? -1 : 1; }).slice(1).forEach(function (x) {
        if (tresci.indexOf(x.tresc) >= 0) lista.splice(lista.indexOf(x), 1);
        else x.punkt.id += '-' + skrot(x.tresc);
      });
    });
    var niezmigrowane = [];
    lista.forEach(function (x) {
      var v = x.lustro;
      if (v) {
        var toSamo = function (y) { return y.id === v.id && trescWersji(y) === trescWersji(v); };
        if (!(grupy[v.entryId] || []).some(toSamo)) dopisz(v);
        return;
      }
      var wpis = opisujacy(x.punkt.id, { dane: x.dane });
      if (wpis) innyPomiar(wpis, wpis, x.dane, x.punkt.punkt);
      else { niezmigrowane.push(x.punkt); miejsca.push(x.punkt); }
    });
    // Pomiaru z listy szukamy w tym wpisie i jego powtórkach. Taki sam pomiar innego wpisu z tego dnia nie znaczy, że poprawka dotarła.
    var obecne = Object.create(null);
    var klucz = function (entryId, v) { return pochodzenie(entryId, grupy).klucz + '|' + liczbyPomiaru(v); };
    Object.keys(grupy).forEach(function (entryId) { grupy[entryId].forEach(function (v) { obecne[v.id] = obecne[klucz(entryId, v)] = true; }); });
    nieznane.push.apply(nieznane, naLiscie.filter(function (l) { return obecne[l.zamiast] && !obecne[klucz(l.entryId, l)]; }));
    // Wpisy tego samego pochodzenia: najpierw pierwotny (albo najbliższy mu), potem jego powtórki.
    var rodziny = Object.create(null);
    miejsca.forEach(function (entryId) {
      if (typeof entryId !== 'string') return;
      var vs = grupy[entryId].slice().sort(poChwili);
      var skad = pochodzenie(entryId, grupy);
      (rodziny[skad.klucz] = rodziny[skad.klucz] || []).push({ entryId: entryId, stopien: skad.stopien, wersje: vs, liscie: liscieWersji(entryId, vs), powtorki: [] });
    });
    var zlozone = Object.create(null);
    var dodajBrak = function (x, l) {
      x.brakuje = x.brakuje || [];
      if (!x.brakuje.some(function (b) { return b.id === l.id && !b.nieznana === !l.nieznana; })) x.brakuje.push(l);
    };
    // Numery wersji znanych tylko z listy — wymieni je zapis lekarza („widziane”), żeby ocena już na nie nie czekała.
    var zListyWizyty = function (x, l) { if (l.id && (x.zListy = x.zListy || []).indexOf(l.id) < 0) x.zListy.push(l.id); };
    Object.keys(rodziny).forEach(function (klucz) {
      var osobne = [];
      rodziny[klucz].sort(function (a, b) { return a.stopien - b.stopien || (a.entryId < b.entryId ? -1 : 1); }).forEach(function (c) {
        if (!osobne.some(function (x) { return dolaczPowtorke(x, c); })) osobne.push(osobne.length ? zeZrodlem(c, osobne[0]) : c);
      });
      // Ustalone przed pętlą: lista może znać kilka wersji wpisu, który tu usunięto, i wszystkie trafiają do wyboru.
      var usuniete = osobne.filter(function (x) { return x.liscie.every(function (v) { return v.retracted; }); });
      nieznane.forEach(function (l) {
        if (pochodzenie(l.entryId, grupy).klucz !== klucz) return;
        var x = osobne.filter(function (y) { return y.entryId === l.entryId || y.powtorki.some(function (c) { return c.entryId === l.entryId; }); })[0] || osobne[0];
        zListyWizyty(x, l);
        if (l.zamiast && !x.liscie.some(function (v) { return v.id === l.zamiast; })) return; // wpis zmieniono później niż listę
        var usuniety = usuniete.indexOf(x) >= 0;
        if (l.nieznana) {
          if (!usuniety && (l.id || x.liscie.length === 1)) dodajBrak(x, l);
        } else if (!usuniety) {
          if (brakujeWersji(x, l)) dodajBrak(x, l);
        } else if (l.id) x.liscie = x.liscie.concat(l); // tu usunięty, a lista zna jego późniejszą wersję — wybiera lekarz
      });
      osobne.forEach(function (x) {
        // Wpis znany tylko z listy: gdy zapisywano wizytę, miał dwie wersje, a tu nie ma notatek żadnej z nich.
        x.liscie.forEach(function (v) { if (v.zLustra && v.entryId === x.entryId) bezTresci(v).forEach(function (l) { dodajBrak(x, l); zListyWizyty(x, l); }); });
        zlozone[x.entryId] = wpisZWersji(x);
      });
      osobne.forEach(function (x, i) { mozliwaPowtorka(zlozone[x.entryId], osobne.slice(0, i).map(function (y) { return zlozone[y.entryId]; })); });
    });
    var wpisy = miejsca.map(function (m) { return typeof m === 'string' ? zlozone[m] : wpisZMigawki(m); }).filter(Boolean);
    var punkty = kolejnoscPunktow(wpisy.filter(function (x) { return x.punkt; }));
    zbedneZakonczenia(wpisy, punkty);
    // Dopisek o Włączeniu i Zakończeniu stoi przy późniejszym na liście: pierwsze Włączenie jest punktem odniesienia,
    // a pierwsze Zakończenie dzieli cykle i nie da się go usunąć. Kontynuacje — w kolejności notatek.
    wpisy.forEach(function (x) { if (x.powtarza && toSamoZdarzenie(x.punkt, x.powtarza)) delete x.powtarza; });
    var wpisPunktu = function (p) { return wpisy.filter(function (x) { return x.punkt === p; })[0]; };
    [wpisy.filter(function (x) { return x.punkt && x.punkt.type === 'continue'; }), punkty.map(wpisPunktu).filter(function (x) { return x.punkt.type !== 'continue'; })].forEach(function (te) {
      te.forEach(function (x, i) {
        if (!x.powtarza) mozliwaPowtorka(x, te.slice(0, i).filter(function (y) { return y.powtarza !== x.punkt && (toSamoCo(x.punkt, y.punkt) || toSamoZdarzenie(x.punkt, y.punkt)); }));
      });
    });
    return {
      wpisy: wpisy,
      punkty: punkty,
      konflikty: wpisy.filter(function (x) { return x.stan === 'konflikt'; }),
      niezmigrowane: niezmigrowane,
      nieczytelne: nieczytelne,
      maDziennik: wersje.length > 0 || wpisy.some(function (x) { return x.stan !== 'migawka'; })
    };
  }

  function wpisPoId(stan, entryId) {
    var lista = stan && stan.wpisy ? stan.wpisy : [];
    for (var i = 0; i < lista.length; i++) if (lista[i].entryId === entryId) return lista[i];
    // Okno otwarte na powtórce, zanim dołączyła do wpisu.
    for (var j = 0; j < lista.length; j++) {
      if (entryId && (lista[j].powtorki || []).some(function (c) { return c.entryId === entryId; })) return lista[j];
    }
    return null;
  }

  /** Wpis pod numerem, który miał na liście: także dawny punkt, przeniesiony już do dziennika albo jeszcze nie. */
  function wpisPunktu(stan, id) {
    return wpisPoId(stan, id) || (stan && stan.wpisy || []).filter(function (x) {
      return x.stan === 'migawka' ? x.punkt.id === id : wszystkieWersje(x).some(function (v) { return v.legacyPointId === id; });
    })[0] || null;
  }

  /**
   * Wpis, którego dotyczy wiersz `id` listy na ekranie monitora DocPro, i czy lekarz widział go takim, jaki jest
   * w dzienniku. Lista na ekranie (`widziane`) bywa od dziennika starsza: to jeszcze lista z zapisu wizyty, z powtórkami
   * i dawnymi identyfikatorami, albo wpis zmieniono w tym czasie na innym urządzeniu. Wtedy ✕ przy powtórce usunąłby
   * jedyny pomiar, a poprawka cofnęłaby zmianę, której lekarz nie widział — więc nic nie wolno zapisać.
   * `zgodny` — wiersz ma tę samą treść co wpis i był na liście jedynym wierszem tego wpisu. Drugi wiersz nie przeszkadza
   * poprawce (`dane`), która zostawia dzień i rodzaj wizyty: to nadal ten sam pomiar.
   * Zwraca { wpis, zgodny } albo null, gdy dziennik nie zna takiego wiersza.
   */
  function wskazanyWpis(stan, widziane, id, dane) {
    var wpisWiersza = function (nr) { return wpisPunktu(stan, nr); };
    var wpis = wpisWiersza(String(id));
    if (!wpis) return null;
    if (wpis.stan === 'konflikt') return { wpis: wpis, zgodny: true }; // zapisu i tak nie będzie: najpierw „Wybierz wersję”
    if (!wpis.punkt) return { wpis: wpis, zgodny: false }; // usunięty w innym miejscu
    var jest = daneZPunktuMigawki(wpis.punkt);
    var takiSam = function (p) {
      var v = daneZPunktuMigawki(p);
      if (!jest.dane.drug && !jest.dane.substance) v.dane.drug = v.dane.substance = ''; // lek z przycisku „Ustaw” jest tylko na liście
      return trescPomiaru(v) === trescPomiaru(jest);
    };
    var wiersze = (Array.isArray(widziane) ? widziane : []).filter(function (p) { return p && wpisWiersza(String(p.id)) === wpis; });
    var ten = wiersze.filter(function (p) { return String(p.id) === String(id); })[0];
    var popraw = dane ? daneZPunktuMigawki(dane) : null;
    var zgodny = !!ten && takiSam(ten) && (wiersze.length === 1 || !!popraw && dzienWpisu(popraw) === dzienWpisu(jest));
    return { wpis: wpis, zgodny: zgodny || !!dane && takiSam(dane) };
  }

  /**
   * Listy punktów, jakie dałyby pozostałe wersje niepewnego wpisu (dwie wersje albo `brakuje`): z każdą z nich zamiast
   * pokazanej, a przy wersji usuniętej — bez wpisu. Na nich Karta sprawdza, czy wybór wersji zmieniłby ocenę wg ChPL.
   * Wersji bez treści (`nieznana`) nie da się policzyć na próbę.
   */
  function zInnaWersja(stan, wpis) {
    var inne = stan.punkty.filter(function (p) { return p.id !== wpis.entryId; });
    var pokazana = wpis.liscie.filter(function (v) { return !v.retracted; }).pop(); // nie po numerze: dwie wersje z listy mogą mieć ten sam
    return wpis.liscie.concat(wpis.brakuje).filter(function (v) { return !v.nieznana && v !== pokazana; }).map(function (v) {
      return w.VildaCykleLeczenia.ulozListe(v.retracted ? inne : inne.concat([punktZDanych(v.dane, wpis.entryId, null)]), null);
    });
  }

  /**
   * Co zastępuje następna wersja wpisu: wszystko, co lekarz miał przed oczami — wersje bieżące, dawniejsze i te, na które
   * one wskazują, razem z powtórkami. Dzięki temu decyzja lekarza jest ostateczna także wtedy, gdy na innym urządzeniu
   * brakuje wersji ze środka albo dociera ona później.
   *
   * Z góry wymienia też to, czego na tym urządzeniu jeszcze nie widać: powtórkę, którą wcześniejsza wersja aplikacji może
   * dopiero zrobić ze starej listy (jej id wynika z id wpisu), i wpis, z którego powstała widoczna powtórka. Bez tego
   * usunięty wpis wróciłby razem z nimi. Wpis pokazany w osobnym wierszu zostaje nietknięty — o nim lekarz nie decydował.
   */
  function zastepowane(stan, patientId, wpis) {
    var osobne = Object.create(null);
    stan.wpisy.forEach(function (x) {
      if (x === wpis) return;
      wszystkieWersje(x).forEach(function (v) { osobne[v.entryId] = true; });
      x.liscie.forEach(function (v) { osobne[v.id] = true; }); // dawniejsze mogła już zastąpić decyzja przy tym wpisie — zostają zastąpione
    });
    var ids = [];
    var dodaj = function (id) { if (!osobne[id] && ids.indexOf(id) < 0) ids.push(id); };
    var znane = wpis.liscie.concat(wszystkieWersje(wpis));
    znane.forEach(function (v) { dodaj(v.id); });
    znane.forEach(function (v) { v.parents.forEach(dodaj); });
    var rodzina = [];
    var dopisz = function (id) { if (ID_WPISU.test(id) && !osobne[id] && rodzina.indexOf(id) < 0) rodzina.push(id); };
    znane.forEach(function (v) {
      dopisz(v.legacyPointId);
      for (var id = v.entryId, m; id; id = m && m[1]) { dopisz(id); m = PRZENIESIONY.exec(id); }
    });
    for (var i = 0; i < 2; i++) { // powtórka i powtórka powtórki
      rodzina.slice().forEach(function (id) { dopisz('otylm-' + skrot(patientId) + '-' + czysteId(id)); });
    }
    rodzina.forEach(dodaj);
    return ids;
  }

  // ── Plany zapisu (czyste — zwracają wersje do zapisania) ─────────────────────────

  function wersja(entryId, parents, op, dane, opcje) {
    var o = opcje || {};
    var id = o.id || nowyId();
    var nowa = {
      id: id,
      entryId: entryId || id,
      parents: parents || [],
      op: op,
      retracted: !!o.retracted,
      dane: dane,
      createdAtISO: o.bezChwili ? null : (o.teraz instanceof Date ? o.teraz : new Date()).toISOString(),
      urzadzenie: o.bezChwili ? null : (o.urzadzenie || urzadzenie()),
      legacyPointId: o.legacyPointId || null
    };
    if (o.retracted && o.przyczyna) nowa.przyczyna = o.przyczyna;
    if (o.zListy) nowa.zListy = o.zListy;
    if (o.widziane) nowa.widziane = o.widziane;
    // Złego oznaczenia nie pomijamy po cichu: sejf odmówi zapisu takiej wersji.
    if (o.wizyta) nowa.wizyta = wizytaMeta(o.wizyta) || o.wizyta;
    return nowa;
  }

  /**
   * Treść, którą zna tylko lista w zapisie wizyty (notatek tej wersji na urządzeniu nie ma). Odświeżona lista ją zastąpi,
   * więc wersja, która tę treść zmienia, zapisuje ją czytelnie w swojej notatce — inaczej nie zostałby ślad. Wymienia też
   * brakującą wersję („widziane”): lekarz sprawdził wpis, więc ocena już na nią nie czeka. Nie zastępuje jej — gdy ta
   * wersja jeszcze dotrze, a jest inna, będzie „Wybierz wersję”.
   */
  function zListy(wpis, dane, opcje) {
    var nowa = trescWersji({ dane: dane });
    var opis = wpis.liscie.concat(wpis.brakuje || []).filter(function (v) { return v.zLustra && !v.nieznana && trescWersji(v) !== nowa; })
      .map(function (v) { return opisDanych(v.dane) + (v.dane.comment ? ' · ' + v.dane.comment.replace(/\n/g, ' ') : ''); })
      .filter(function (t, i, r) { return r.indexOf(t) === i; }).join('; ');
    var widziane = (wpis.zListy || []).slice();
    return opis || widziane.length ? Object.assign({}, opcje || {}, { zListy: opis, widziane: widziane }) : opcje;
  }

  /** Wersje przenoszące niezmigrowane punkty migawki (deterministyczne id i treść). */
  function planMigracji(stan, patientId) {
    var out = [];
    (stan && stan.niezmigrowane ? stan.niezmigrowane : []).forEach(function (m) {
      var n = daneZPunktuMigawki(m.punkt);
      if (!n.dane.type || n.dane.weight == null) return; // punkt bez masy albo rodzaju — zostaje w migawce
      var id = 'otylm-' + skrot(patientId) + '-' + czysteId(m.id);
      out.push(wersja(id, [], 'migracja', n.dane, { id: id, bezChwili: true, legacyPointId: m.id }));
    });
    return out;
  }

  /**
   * Wiek w dniu pomiaru tym samym warunkiem co w monitorze DocPro: lata i miesiące razem dają co najmniej pół miesiąca. Liczy na
   * wartościach sprzed `normalizuj`, które z „0,5 roku” robi 0. Dziennik nie może być surowszy: punkt byłby już na liście monitora.
   */
  function wiekJakWMonitorze(dane) {
    var d = dane || {};
    return Math.round((liczba(d.ageYears) || 0) * 12 + (liczba(d.ageMonths) || 0)) > 0;
  }
  /** Wiek wpisu z Karty: jak wyżej, a do tego ani lata, ani miesiące nie są ujemne („14 lat i -1 mies.” to literówka). */
  function maWiek(dane) {
    var d = dane || {};
    return !(liczba(d.ageYears) < 0 || liczba(d.ageMonths) < 0) && wiekJakWMonitorze(d);
  }

  /**
   * Nowy wpis. Bez wieku odmawia (bledy: ['wiek']): od wieku zależą grupa kryteriów ChPL, R9 i BMI-SDS, a wiek 0 udawałby
   * noworodka. Dawnych notatek i ich poprawek to nie dotyczy. `opcje.bezWieku` — tylko „+ Kontynuacja” do włączenia etapu 5.
   * `opcje.id` — numer (nowyId), pod którym monitor DocPro postawił już punkt na liście. Zapis wizyty mógł ją
   * wziąć, zanim punkt trafił do dziennika, a na inne urządzenie dotrzeć sam. Numer jest ten sam, więc to wszędzie ten sam
   * wpis: ani tu, ani tam nie zapisze się drugi raz.
   */
  function planNowego(stan, patientId, dane, opcje) {
    var n = normalizuj(dane);
    if (!n.ok) return { ok: false, bledy: n.bledy };
    var o = Object.assign({}, opcje || {});
    if (!o.bezWieku && !wiekJakWMonitorze(dane)) return { ok: false, bledy: ['wiek'] };
    if (!ID_WPISU.test(o.id || '')) delete o.id; // dawny numer punktu — wpis dostaje własny
    var plan = planMigracji(stan, patientId);
    plan.push(wersja(null, [], 'zapis', n.dane, o));
    return { ok: true, wersje: plan, entryId: plan[plan.length - 1].entryId };
  }

  // ── Zmiany z Karty jako jedna czynność (etap 5: dodanie, etap 6: poprawka, usunięcie, przywrócenie, unieważnienie) ──
  //
  // Krok: { rodzaj: 'dodaj' (domyślny) | 'popraw' | 'usun' | 'przywroc' | 'uniewaznij', id, dane, przyczyna, zWizyty, bezWlaczenia,
  // cykl, widziane }. `dane` — wszystkie pola wpisu (dodaj, popraw); zWizyty — wartości z pomiaru tej wizyty; cykl — numer pokazany w
  // oknie (dodaj); widziane — widzianeWersje(wpis) z chwili otwarcia okna. Dwa kroki to zmiana leku: Zakończenie i Włączenie z
  // jednego dnia. Ich kolejność ustala dziennik, bo po każdym z nich dziennik ma być poprawny także wtedy, gdy drugi się nie zapisze.

  /**
   * To, co lekarz widzi we wpisie: numery bieżących wersji. Dawny punkt, jeszcze nieprzeniesiony, numeru nie ma, więc zamiast niego
   * stoi jego treść. Tylko do porównania (taSamaTresc), nie do zapisu.
   */
  function widzianeWersje(wpis) {
    if (!wpis) return [];
    return wpis.stan === 'migawka' ? [trescPunktu(daneZPunktuMigawki(wpis.punkt).dane)] : wpis.liscie.map(function (v) { return v.id; }).sort();
  }
  function trescPunktu(dane) { return 'punkt:' + trescPomiaru({ dane: dane }); }

  /** Czy wpis jest nadal taki, jaki pokazało okno. Samo przeniesienie dawnego punktu do dziennika, z tą samą treścią, niczego nie zmienia. */
  function taSamaTresc(wpis, widziane) {
    var v = wpis.liscie.length === 1 && wpis.liscie[0], okno = widziane.slice().sort().join('\n');
    return widzianeWersje(wpis).join('\n') === okno || !!v && v.op === 'migracja' && trescPunktu(v.dane) === okno;
  }

  function rodzajKroku(krok) { return krok.rodzaj || 'dodaj'; }
  function daneWpisu(wpis) { return wpis.punkt || wpis.biezaca.dane; }

  /**
   * Dlaczego tego kroku nie wolno zrobić na wpisie w jego bieżącym stanie: kod albo null. Zasady o wizycie (DO3) dotyczą wpisów, od
   * których zależy przebieg leczenia: dodane w tej wizycie się usuwa, wcześniejsze unieważnia, a przywraca się tylko usunięte teraz.
   */
  function odmowaKroku(stan, wpis, krok, wizyta) {
    var rodzaj = rodzajKroku(krok);
    if (['popraw', 'usun', 'przywroc', 'uniewaznij'].indexOf(rodzaj) < 0) return 'zla-kolejnosc';
    if (krok.widziane && (!wpis || !taSamaTresc(wpis, krok.widziane))) return 'wpis-zmieniony';
    if (!wpis) return 'brak-wpisu';
    var blokada = wpis.stan === 'migawka' ? null : blokadaWpisu(wpis);
    if (rodzaj === 'przywroc' ? blokada !== 'usuniety' : blokada) return blokada || 'wpis-zmieniony';
    if (!wizyta || rodzaj === 'popraw' || !zmianaPrzebiegu(stan, wpis)) return null;
    if (rodzaj === 'przywroc') {
      return wpis.liscie.some(function (v) { return v.wizyta && v.wizyta.visitId === wizyta.visitId; }) ? null : 'nie-z-tej-wizyty';
    }
    var dodano = wizytaWpisu(wpis), tutaj = !!dodano && dodano.visitId === wizyta.visitId;
    return rodzaj === 'usun' && !tutaj ? 'wczesniejszy' : rodzaj === 'uniewaznij' && tutaj ? 'z-tej-wizyty' : null;
  }

  /** Kolejność zapisu kroków (ich numery) albo null, gdy takiej pary się nie zapisuje. Rodzaj i datę wpisu podaje dziennik, nie okno. */
  function kolejnoscKrokow(stan, kroki) {
    if (kroki.length === 1) return [0];
    if (kroki.length !== 2) return null;
    var rodzaje = kroki.map(rodzajKroku), wpisy = kroki.map(function (k) { return rodzajKroku(k) === 'dodaj' ? null : wpisPunktu(stan, k.id); });
    var nowe = kroki.map(function (k) { return k.dane || {}; });
    var numer = function (typ) { return wpisy[0] && daneWpisu(wpisy[0]).type === typ ? 0 : wpisy[1] && daneWpisu(wpisy[1]).type === typ ? 1 : -1; };
    if (rodzaje.join() === 'dodaj,dodaj') return nowe[0].type === 'end' && nowe[1].type === 'start' ? [0, 1] : null;
    var i = rodzaje.indexOf('dodaj');
    if (i >= 0) { // naprawa: brakujące Zakończenie, a Kontynuacja z nowym lekiem zmienia się na Włączenie
      var K = wpisy[1 - i];
      return rodzaje[1 - i] === 'popraw' && !!K && daneWpisu(K).type === 'continue' && nowe[i].type === 'end' && nowe[1 - i].type === 'start' &&
        !!dataISO(nowe[i].dateISO) && dataISO(nowe[i].dateISO) === dataISO(nowe[1 - i].dateISO) ? [i, 1 - i] : null;
    }
    var Z = numer('end'), W = numer('start');
    if (rodzaje[0] !== rodzaje[1] || Z < 0 || W < 0 || !dataISO(daneWpisu(wpisy[Z]).dateISO) || daneWpisu(wpisy[Z]).dateISO !== daneWpisu(wpisy[W]).dateISO) return null;
    if (rodzaje[0] === 'przywroc') return [Z, W];
    if (rodzaje[0] !== 'popraw') return [W, Z];
    // Wspólna data: przesuwana wcześniej — najpierw Zakończenie, później — najpierw Włączenie; inaczej cykle nachodziłyby na siebie.
    if (nowe[Z].type !== 'end' || nowe[W].type !== 'start' || dataISO(nowe[Z].dateISO) !== dataISO(nowe[W].dateISO)) return null;
    return dataISO(nowe[Z].dateISO) > daneWpisu(wpisy[Z]).dateISO ? [W, Z] : [Z, W];
  }

  /**
   * Plan jednej czynności: { ok: true, wersje, kroki: [{ ktory, rodzaj, entryId, wersjaId }] } w kolejności zapisu albo
   * { ok: false, bledy, ktory }; `ktory` to zawsze numer kroku podanego przez okno. Dawne punkty przenoszą się raz, przed zmianami.
   * Każda wersja ma to samo oznaczenie wizyty (`pomiar` tylko przy wartościach z jej pomiaru), a druga chwilę o 1 ms późniejszą: przy
   * tej samej chwili kolejność w dzienniku i w szczegółach wizyty zależałaby od losowej końcówki numeru.
   * Wieku wymaga nowy wpis i poprawka zmieniająca datę; bez zmiany daty zostaje ten, który wpis ma.
   * `opcje`: wizyta { visitId, clinicalDateISO }, teraz. Unieważniania nie zatrzymuje tu przełącznik, tylko zapis z Karty.
   */
  function planZmian(stan, patientId, kroki, opcje) {
    var o = opcje || {}, lista = kroki || [], teraz = (o.teraz || new Date()).getTime(), blad = null, wersje = [];
    var wizyta = o.wizyta && { visitId: o.wizyta.visitId, clinicalDateISO: o.wizyta.clinicalDateISO };
    var odmow = function (kody, ktory) { if (!blad) blad = { ok: false, bledy: kody, ktory: ktory }; };
    lista.forEach(function (krok, i) {
      var kod = rodzajKroku(krok) === 'dodaj' ? null : odmowaKroku(stan, wpisPunktu(stan, krok.id), krok, wizyta);
      if (kod) odmow([kod], i);
    });
    var kolejnosc = blad ? [] : kolejnoscKrokow(stan, lista);
    if (!kolejnosc) return { ok: false, bledy: ['zla-kolejnosc'], ktory: 0 };
    var out = kolejnosc.map(function (ktory, i) {
      if (blad) return null;
      var krok = lista[ktory], rodzaj = rodzajKroku(krok), wpis = rodzaj === 'dodaj' ? null : wpisPunktu(stan, krok.id), plan;
      var op = { id: nowyId(teraz + i), teraz: new Date(teraz + i), wizyta: wizyta };
      if (rodzaj === 'dodaj' || rodzaj === 'popraw') {
        var n = normalizuj(krok.dane);
        if (rodzaj === 'dodaj' && n.dane.type === 'continue' && !krok.bezWlaczenia) { odmow(['rodzaj'], ktory); return null; } // zwykła Kontynuacja ma własną drogę
        if (!n.ok) { odmow(n.bledy, ktory); return null; }
        if ((!wpis || daneWpisu(wpis).dateISO !== n.dane.dateISO) && !maWiek(krok.dane)) { odmow(['wiek'], ktory); return null; }
        if (wizyta && krok.zWizyty) op.wizyta = Object.assign({ pomiar: true }, wizyta);
      }
      if (rodzaj === 'dodaj') plan = planNowego(stan, patientId, krok.dane, op);
      else if (rodzaj === 'przywroc') plan = planPrzywrocenia(stan, patientId, wpis.entryId, op);
      else plan = planDzialania(stan, patientId, { rodzaj: rodzaj, id: wpis.entryId || wpis.punkt.id, dane: krok.dane, przyczyna: krok.przyczyna }, op);
      if (!plan.ok) { odmow(plan.bledy, ktory); return null; }
      var nowa = plan.wersje[plan.wersje.length - 1];
      wersje.push(nowa);
      return { ktory: ktory, rodzaj: rodzaj, entryId: nowa.entryId, wersjaId: nowa.id };
    });
    return blad || { ok: true, wersje: planMigracji(stan, patientId).concat(wersje), kroki: out };
  }

  /** Czy dziennik ma tę wersję w notatkach (lista w zapisie wizyty nie wystarcza). */
  function maWersje(stan, wersjaId) {
    return (stan && stan.wpisy || []).some(function (x) { return wszystkieWersje(x).some(function (v) { return v.id === wersjaId && !v.zLustra; }); });
  }

  /**
   * Czy kroki można zapisać na tej liście: reguły R1–R9 (VildaCykleLeczenia.sprawdz), każdy następny na liście po poprzednim, i
   * numer cyklu z okna. `plan` — wynik planZmian: jego kolejność i numery, a krok zapisany już w dzienniku jest pominięty, bo
   * ponowienie po przerwanym zapisie zatrzymałoby się na własnym Zakończeniu. Bez planu nowe wpisy dostają numery z chwilą, jak przy
   * zapisie: numer bez chwili stanąłby przed dzisiejszym Włączeniem. Przywrócenie nie pyta o cykl bez Włączenia: wpis już tam był.
   * Zwraca { ok: true, punkty, wyniki } albo { ok: false, kod: 'reguly' | 'inny-cykl', ktory, odmowa, wyniki }; wyniki — w kolejności
   * zapisu { ktory, id, ok, kod, uwaga, potwierdz, wybor, cykl }, odmowa — wynik `sprawdz`.
   */
  function sprawdzZmiany(stan, kroki, plan) {
    var C = w.VildaCykleLeczenia, lista = kroki || [], punkty = stan && stan.punkty || [], wyniki = [], zle = null, teraz = Date.now();
    var kolejnosc = plan ? plan.kroki : (kolejnoscKrokow(stan, lista) || lista.map(function (_k, i) { return i; })).map(function (ktory) { return { ktory: ktory }; });
    kolejnosc.forEach(function (p, i) {
      if (zle || (p.wersjaId && maWersje(stan, p.wersjaId))) return;
      var krok = lista[p.ktory], rodzaj = rodzajKroku(krok), wpis = rodzaj === 'dodaj' ? null : wpisPunktu(stan, krok.id), akcja, opcje = {};
      var id = rodzaj === 'dodaj' ? p.entryId || nowyId(teraz + i) : !wpis ? String(krok.id) : wpis.punkt ? wpis.punkt.id : wpis.entryId;
      if (rodzaj === 'dodaj') {
        if (p.entryId && wpisPoId(stan, id)) return;
        akcja = { rodzaj: 'dodaj', punkt: Object.assign({}, krok.dane, { id: id }) };
        opcje.bezWlaczenia = krok.bezWlaczenia === true;
      } else if (rodzaj === 'popraw') akcja = { rodzaj: 'edytuj', id: id, punkt: Object.assign({}, normalizuj(krok.dane).dane, { id: id }) };
      else if (rodzaj === 'przywroc' && wpis && wpis.biezaca) {
        akcja = { rodzaj: 'dodaj', punkt: punktZDanych(wpis.biezaca.dane, id, null), przywracany: true };
        opcje.bezWlaczenia = true;
      } else akcja = { rodzaj: 'usun', id: id };
      var r = C.sprawdz(punkty, akcja, opcje);
      wyniki.push({ ktory: p.ktory, id: id, ok: r.ok, kod: r.kod || null, uwaga: r.uwaga || null, potwierdz: r.potwierdz || null, wybor: r.wybor === true, cykl: r.cykl || null });
      if (!r.ok) zle = { ok: false, kod: 'reguly', ktory: p.ktory, odmowa: r };
      else if (rodzaj === 'dodaj' && krok.cykl != null && (!r.cykl || r.cykl.numer !== krok.cykl)) zle = { ok: false, kod: 'inny-cykl', ktory: p.ktory, odmowa: r };
      else punkty = C.ulozListe(r.punkty, null); // `sprawdz` zostawia poprawiony wpis na dawnym miejscu
    });
    return Object.assign(zle || { ok: true, punkty: punkty }, { wyniki: wyniki });
  }

  /**
   * Skutek kroków do pokazania w oknie i do porównania przed zapisem: { klucz, wyniki, przed, po } — listy punktów. `klucz` zmienia
   * się, gdy zmienia się to, o czym okno mówi lekarzowi: odpowiedź reguł, numer i granice cyklu, to, czy wpis jest w nim sam, i listy
   * pacjentów. Nie ma w nim numerów wpisów (przeniesienie dawnych punktów je zmienia), a zwykła Kontynuacja dopisana w tym czasie
   * gdzie indziej go nie zmienia.
   */
  function skutekZmian(stan, kroki) {
    var C = w.VildaCykleLeczenia, przed = stan && stan.punkty || [], r = sprawdzZmiany(stan, kroki), po = r.ok ? r.punkty : przed;
    var cykleZ = function (punkty) {
      var cykle = C.podziel(punkty).cykle, data = function (p) { return p && p.dateISO || null; };
      return r.wyniki.map(function (x) {
        var c = cykle.filter(function (y) { return y.punkty.some(function (p) { return p.id === x.id; }); })[0];
        return c ? [c.numer, data(c.wlaczenie), data(c.zakonczenie), c.punkty.length === 1] : null;
      });
    };
    return { wyniki: r.wyniki, przed: przed, po: po,
      klucz: JSON.stringify([r.ok, r.wyniki.map(function (x) { return [x.ktory, x.kod, x.uwaga, x.potwierdz]; }), cykleZ(przed), cykleZ(po), faktyList(po)]) };
  }

  /**
   * Czy krok zmienia przebieg leczenia, więc wymaga wizyty i jej zapisu od razu: null (zwykła Kontynuacja) albo powód jak w
   * zmianaPrzebiegu; 'listy' — zmieniłby tylko listy pacjentów. Poprawkę oceniamy przed zmianą i po niej: Kontynuacja z nową datą
   * może stać się pierwszym wpisem leczenia.
   */
  function wplywNaPrzebieg(stan, krok) {
    var rodzaj = rodzajKroku(krok);
    if (rodzaj === 'dodaj') return zmianaPrzebiegu(stan, { punkt: krok.dane });
    var wpis = wpisPunktu(stan, krok.id);
    if (!wpis) return null;
    var teraz = zmianaPrzebiegu(stan, wpis), r = teraz || rodzaj !== 'popraw' ? null : sprawdzZmiany(stan, [krok]);
    if (!r || !r.ok) return teraz;
    var nowy = r.punkty.filter(function (p) { return p.id === wpis.punkt.id; })[0];
    return zmianaPrzebiegu({ punkty: r.punkty }, { punkt: nowy }) || (zgodneListy(stan.punkty, r.punkty) ? null : 'listy');
  }

  /**
   * Zmiana leku, do której należy wpis `id`: { zakonczenie, wlaczenie, usunieta } albo null. Rozpoznaje ją dziennik, nie pamięć
   * strony. Żywa: Zakończenie i stojące zaraz po nim Włączenie innego leku z tego samego dnia, oba z wizyty `visitId` albo oba
   * spoza niej. Usunięta: oba wpisy usunięte w tej wizycie, żaden nie unieważniony; gdy pasuje więcej niż jeden — null (dwa osobne
   * wiersze zamiast zgadywania).
   */
  function zmianaLeku(stan, id, visitId) {
    var ten = wpisPunktu(stan, id);
    if (!ten) return null;
    var pasuja = function (Z, W) {
      var z = daneWpisu(Z), n = daneWpisu(W);
      return z.type === 'end' && n.type === 'start' && !!z.dateISO && z.dateISO === n.dateISO && kluczLeku(z) !== kluczLeku(n);
    };
    if (ten.punkt) {
      var punkty = stan.punkty, i = punkty.indexOf(ten.punkt) - (ten.punkt.type === 'start' ? 1 : 0);
      var wpisZ = function (p) { return p && stan.wpisy.filter(function (x) { return x.punkt === p; })[0]; };
      var tutaj = function (x) { var v = wizytaWpisu(x); return !!v && v.visitId === visitId; };
      var Z = wpisZ(punkty[i]), W = wpisZ(punkty[i + 1]);
      return Z && W && pasuja(Z, W) && tutaj(Z) === tutaj(W) ? { zakonczenie: Z, wlaczenie: W, usunieta: false } : null;
    }
    var usuniete = stan.wpisy.filter(function (x) {
      return x.stan === 'usuniety' && !x.uniewaznienie && x.liscie.some(function (v) { return v.wizyta && v.wizyta.visitId === visitId; });
    });
    if (usuniete.indexOf(ten) < 0) return null;
    var pary = function (x) { return usuniete.filter(function (y) { return pasuja(x, y) || pasuja(y, x); }); };
    var inny = pary(ten);
    if (inny.length !== 1 || pary(inny[0]).length !== 1) return null;
    var koniec = ten.biezaca.dane.type === 'end';
    return { zakonczenie: koniec ? ten : inny[0], wlaczenie: koniec ? inny[0] : ten, usunieta: true };
  }

  /**
   * O co zapytać przed zapisem poprawki (docs/OTYLOSC_ETAP6_USTALENIA.md § 3): [{ kod, tekst }], każde zdanie raz; [] — o nic albo
   * reguły tych kroków nie przyjmą. `kroki` — same 'popraw': jeden wpis albo oba wpisy zmiany leku. Warunki są takie jak w monitorze
   * DocPro (test różnicowy otylosc-pytania-roznicowy.test.mjs), a `odniesienie` pada tylko po zmianie tego, od czego zależy ocena, i
   * gdy są już następne wpisy (§ 10, pytanie 2).
   */
  function pytaniaPoprawki(stan, kroki) {
    var C = w.VildaCykleLeczenia, r = sprawdzZmiany(stan, kroki), out = [];
    if (!r.ok) return out;
    var wpisy = kroki.map(function (k) { return wpisPunktu(stan, k.id); }), numery = wpisy.map(function (x) { return x.punkt.id; });
    var przed = C.podziel(stan.punkty).cykle, po = C.podziel(r.punkty).cykle;
    var cykl = function (cykle, id) { return cykle.filter(function (c) { return c.punkty.some(function (p) { return p.id === id; }); })[0]; };
    var dodaj = function (kod, zdanie) { if (!out.some(function (x) { return x.tekst === zdanie; })) out.push({ kod: kod, tekst: zdanie }); };
    kroki.forEach(function (krok, i) {
      var p = wpisy[i].stan === 'migawka' ? daneZPunktuMigawki(wpisy[i].punkt).dane : wpisy[i].punkt, k = normalizuj(krok.dane).dane, id = numery[i];
      var stary = cykl(przed, id), nowy = cykl(po, id), wynik = r.wyniki.filter(function (x) { return x.ktory === i; })[0];
      var inne = function (pola) { return pola.some(function (n) { return String(p[n] == null ? '' : p[n]) !== String(k[n] == null ? '' : k[n]); }); };
      var nastepne = stary.punkty.map(function (x) { return x.id; }).indexOf(id) < stary.punkty.length - 1;
      if (k.type === 'start' && nastepne && inne(['dateISO', 'weight', 'height', 'drug', 'substance', 'dose'])) dodaj('odniesienie', 'Ocena całego leczenia policzy się od nowa.');
      if (p.dose && !k.dose) dodaj('dawka', 'Bez dawki wpis zniknie z osi czasu, a ocena może się przesunąć albo wstrzymać.');
      if (p.height > 0 && !(k.height > 0)) {
        dodaj('wzrost', maWiek(k) && k.ageYears < 18 ? 'Bez wzrostu wpis nie będzie miał BMI-SDS i nie wejdzie do oceny leczenia.' : 'Bez wzrostu wpis nie będzie miał BMI.');
      }
      if (wynik.uwaga === 'przeniesienie') {
        dodaj('cykl', nowy.punkty.length === 1 ? 'Powstanie cykl ' + nowy.numer + (nowy.wlaczenie ? '.' : ' bez Włączenia. Jego ocena się wstrzyma.')
          : stary.numer === nowy.numer ? 'Wpis przejdzie do innego leczenia.' : 'Wpis przejdzie z cyklu ' + stary.numer + ' do cyklu ' + nowy.numer + '.');
      }
      var taki = inne(['dateISO', 'weight']) ? duplikat(stan, k, numery) : null;
      if (taki) dodaj('powtorka', pytanieOPowtorke(taki.punkt));
      if (inne(['dateISO']) && k.dateISO > dzisISO()) dodaj('przyszlosc', 'Data (' + dataPL(k.dateISO) + ') jest z przyszłości.');
    });
    return out;
  }

  // ── Porządkowanie zapisu (etap 6, PR 6c; docs/OTYLOSC_ETAP6_USTALENIA.md § 4) ──

  /**
   * Co w zapisie leczenia wymaga uporządkowania, w kolejności pokazywania. Same dane, bez tekstów i bez zmiany reguł: podstawą są
   * niezgodności z `podziel`. Każdy problem: { kod, wpis — numer wpisu do poprawienia, cykl — numer cyklu, a, b — wpisy ze zdania,
   * kroki — naprawa do sprawdzenia regułami albo null, gdy najpierw trzeba podać datę, drugi — kroki drugiego wyjścia, wlaczenia,
   * proba — przy `kroki: null` przykładowa poprawka, tylko do sprawdzenia, czy reguły ją przyjmą; false — nie ma czego poprawić }.
   *   brak-daty        a: Włączenie albo Zakończenie bez daty (także Kontynuacja, której datę musi mieć naprawa)
   *   drugie-wlaczenie a, b: dwa Włączenia tego samego leku; b ma być Kontynuacją; drugi: Zakończenie między nimi
   *   bez-zakonczenia  a: ostatni wpis poprzedniego leku, b: Włączenie nowego; brakuje Zakończenia
   *   zmiana-leku      a: jw., b: Kontynuacja z nowym lekiem; brakuje Zakończenia, a b ma być Włączeniem; drugi: pomyłka w leku
   *   polowa-zmiany    a: Zakończenie, b: Kontynuacja nowego leku z tego samego dnia; b ma być Włączeniem
   *   inny-lek         a: wpis z lekiem leczenia, b: Kontynuacja albo Zakończenie z innym
   *   przed-wlaczeniem a: Włączenie, b: najbliższy wpis przed nim
   *   bez-leczenia     a: Zakończenie, przed którym nie ma wpisów
   */
  function problemyZapisu(stan) {
    var C = w.VildaCykleLeczenia, punkty = stan && stan.punkty || [], podzial = C.podziel(punkty), out = [];
    var S = C.substancja, inne = function (a, b) { return !!S(a) && !!S(b) && S(a) !== S(b); };
    var popr = function (p, zmiana) { return { rodzaj: 'popraw', id: p.id, dane: Object.assign({}, p, zmiana) }; };
    var koniec = function (stary, nowy) { return { rodzaj: 'dodaj', dane: Object.assign({}, nowy, { type: 'end', drug: stary.drug, substance: stary.substance, dose: '', comment: '' }) }; };
    var dodaj = function (kod, c, a, b, wpis, kroki, reszta) {
      if (kroki && b && !b.dateISO) { kod = 'brak-daty'; a = wpis = b; b = kroki = reszta = null; } // naprawa potrzebuje daty tego wpisu
      if (!out.some(function (x) { return x.kod === kod && x.wpis === wpis.id; })) out.push(Object.assign({ kod: kod, wpis: wpis.id, cykl: c.numer, a: a, b: b, kroki: kroki, drugi: null, wlaczenia: [], proba: null }, reszta));
    };
    podzial.cykle.forEach(function (c) {
      c.punkty.forEach(function (p) { if (p.type !== 'continue' && !p.dateISO) dodaj('brak-daty', c, p, null, p, null); });
    });
    podzial.niezgodnosci.forEach(function (n) {
      var c = podzial.cykle[n.cykl - 1], ps = c.punkty, a = n.punkty[0], b = n.punkty[1];
      // Leku spoza tabeli reguły nie rozpoznają, ale nazwa mówi, że to nie ten sam.
      var roznyLek = function (p, q) { return S(p) && S(q) ? inne(p, q) : !!C.nazwaLeku(p) && !!C.nazwaLeku(q) && C.nazwaLeku(p) !== C.nazwaLeku(q); };
      var staryLek = function (nowe) { var p = ps.slice(0, ps.indexOf(nowe)).filter(C.nazwaLeku).pop(); return p && roznyLek(p, nowe) ? p : null; }; // ostatni przed Włączeniem
      if (n.kod === 'dwa-wlaczenia') {
        n.punkty.slice(1).forEach(function (y, i) {
          var pierwsze = n.punkty[i], x = staryLek(y) || (roznyLek(pierwsze, y) ? pierwsze : null);
          if (x) dodaj('bez-zakonczenia', c, x, y, y, [koniec(x, y)], { wlaczenia: n.punkty });
          else dodaj('drugie-wlaczenie', c, pierwsze, y, y, [popr(y, { type: 'continue' })], { wlaczenia: n.punkty, drugi: pierwsze.dateISO === y.dateISO ? null : [koniec(C.nazwaLeku(pierwsze) ? pierwsze : y, y)] });
        });
      } else if (n.kod === 'wlaczenie-nie-pierwsze') {
        var stary = staryLek(a);
        if (stary) dodaj('bez-zakonczenia', c, stary, a, a, [koniec(stary, a)]);
        else {
          // Od najbliższego: dalszych reguły same nie przyjmą. Wpis z dnia Włączenia ma dobrą datę i stanie za nim, gdy poprawi się
          // wcześniejsze, więc jest na końcu i nie dostaje przycisku: zmiana daty byłaby nieprawdziwa.
          var przed = ps.slice(0, ps.indexOf(a)).reverse(), tenDzien = function (p) { return !!a.dateISO && p.dateISO === a.dateISO; };
          przed.filter(function (p) { return !tenDzien(p); }).concat(przed.filter(tenDzien)).forEach(function (p) {
            dodaj('przed-wlaczeniem', c, a, p, p, null, { proba: tenDzien(p) ? false : [popr(p, { dateISO: a.dateISO })] });
          });
        }
      } else if (n.kod === 'zakonczenie-bez-wizyt') dodaj('bez-leczenia', c, a, null, a, [{ rodzaj: 'usun', id: a.id }]);
      else if (b.type !== 'start') { // przy Włączeniu to samo mówi już wcześniejsza niezgodność (M14)
        var i = ps.indexOf(b), dalej = ps.slice(i + 1), wczesniej = ps.slice(0, i);
        var wraca = b.type === 'end' ? null : dalej.filter(function (p) { return S(p) && S(p) !== S(b) && wczesniej.some(function (q) { return S(q) === S(p); }); })[0];
        var lek = wraca || a, poprawLek = [popr(b, { drug: lek.drug, substance: lek.substance, dose: '' })];
        if (b.type === 'end' || wraca || dalej.some(function (p) { return p.type === 'start'; })) dodaj('inny-lek', c, lek, b, b, poprawLek);
        else dodaj('zmiana-leku', c, a, b, b, [koniec(a, b), popr(b, { type: 'start' })], { drugi: dalej.some(function (p) { return S(p) === S(b); }) ? null : poprawLek });
      }
    });
    podzial.cykle.forEach(function (c, i) {
      var Z = i > 0 && podzial.cykle[i - 1].zakonczenie, b = c.punkty[0];
      if (Z && b.type === 'continue' && b.dateISO && b.dateISO === Z.dateISO && inne(Z, b)) dodaj('polowa-zmiany', c, Z, b, b, [popr(b, { type: 'start' })]);
    });
    return out;
  }

  /** Reguły przyjmą te kroki. Brakujący wzrost poda lekarz w oknie, więc tylko do tego sprawdzenia stoi za niego liczba. */
  function przyjma(stan, kroki) {
    return sprawdzZmiany(stan, kroki.map(function (k) {
      return k.dane && !(k.dane.height > 0) ? Object.assign({}, k, { dane: Object.assign({}, k.dane, { height: 150, heightSource: 'gabinet' }) }) : k;
    })).ok;
  }

  /**
   * Problem, który ma pokazać Karta: pierwszy z naprawą, którą przyjmą reguły; { …problem, naprawa, drugi } — `naprawa` false, gdy
   * żadnej nie przyjmą (samo zdanie o pierwszym problemie), a 'drugi', gdy przyjmą tylko drugie wyjście. null — nie ma czego porządkować albo najpierw trzeba wybrać wersję wpisu,
   * albo problem może zniknąć z wersją, której na tym urządzeniu jeszcze nie ma: naprawa zrobiłaby wtedy drugi błąd.
   */
  function porzadekZapisu(stan) {
    if (!stan || stan.konflikty && stan.konflikty.length) return null;
    var lista = problemyZapisu(stan);
    if (!lista.length) return null;
    var staly = function (p) { return tylkoDoOdczytu(wpisPunktu(stan, p.wpis)); };
    var x = lista.filter(function (p) { return !staly(p) && p.proba !== false && (!(p.kroki || p.proba) || przyjma(stan, p.kroki || p.proba)); })[0];
    var y = x ? null : lista.filter(function (p) { return !staly(p) && p.drugi && przyjma(stan, p.drugi); })[0], problem = x || y || lista[0];
    var czeka = (stan.wpisy || []).filter(function (y) { return y.punkt && (y.brakuje || []).length; }).some(function (y) {
      return y.brakuje.some(function (v) { return v.nieznana; }) || zInnaWersja(stan, y).some(function (inne) {
        return !problemyZapisu({ punkty: inne }).some(function (p) { return p.kod === problem.kod && p.wpis === problem.wpis; });
      });
    });
    if (czeka) return null;
    return Object.assign({}, problem, { naprawa: x ? true : y ? 'drugi' : false, drugi: y || (x && x.drugi && przyjma(stan, x.drugi)) ? problem.drugi : null });
  }

  /** Zapis bez problemów i bez niepewnych wersji: dopiero wtedy Karta mówi „Zapis uporządkowany.” */
  function zapisUporzadkowany(stan) {
    return !stan.konflikty.length && !stan.wpisy.some(function (x) { return x.punkt && (x.brakuje || []).length; }) && !problemyZapisu(stan).length;
  }

  function pytanieOPowtorke(p) { return 'Z tego dnia jest już wpis ' + liczbaPL(p.weight, 1) + ' kg.'; }

  /**
   * Zdarzenie przebiegu z Karty (etap 5): same nowe wpisy — [{ dane, zWizyty, bezWlaczenia, cykl }]: Włączenie, Zakończenie,
   * Kontynuacja bez znanej daty Włączenia (`bezWlaczenia`) albo zmiana leku, czyli Zakończenie i Włączenie w tej kolejności.
   * Zwraca { ok, wersje, entryIds } albo { ok: false, bledy, ktory }. Dalej to samo co planZmian.
   */
  function planZdarzenia(stan, patientId, wpisy, opcje) {
    var plan = planZmian(stan, patientId, noweWpisy(wpisy), opcje);
    return plan.ok ? { ok: true, wersje: plan.wersje, entryIds: plan.kroki.map(function (k) { return k.entryId; }) } : plan;
  }
  function noweWpisy(wpisy) { return (wpisy || []).map(function (x) { return Object.assign({}, x, { rodzaj: 'dodaj' }); }); }

  /** sprawdzZmiany dla samych nowych wpisów; `entryIds` — numery z planZdarzenia. */
  function sprawdzZdarzenie(stan, wpisy, entryIds) {
    var plan = entryIds && entryIds.length && { kroki: entryIds.map(function (id, i) { return { ktory: i, entryId: id, wersjaId: id }; }) };
    var r = sprawdzZmiany(stan, noweWpisy(wpisy), plan);
    return r.ok ? { ok: true } : { ok: false, kod: r.kod, ktory: r.ktory, odmowa: r.odmowa };
  }

  /** Stan, w którym wpisu nie wolno zmienić: 'konflikt' | 'uniewazniony' | 'usuniety'; null — wolno. */
  function blokadaWpisu(wpis) {
    return wpis.stan === 'konflikt' ? 'konflikt' : wpis.stan !== 'usuniety' ? null : wpis.uniewaznienie ? 'uniewazniony' : 'usuniety';
  }

  /** Poprawka. Usuniętego wpisu nie poprawia: nowa wersja przywróciłaby go po cichu, a unieważnienia nie cofa się wcale. */
  function planPoprawki(stan, patientId, entryId, dane, opcje) {
    var wpis = wpisPoId(stan, entryId);
    if (!wpis || wpis.stan === 'migawka') return { ok: false, bledy: ['brak-wpisu'] };
    if (blokadaWpisu(wpis)) return { ok: false, bledy: [blokadaWpisu(wpis)] };
    var n = normalizuj(dane);
    if (!n.ok) return { ok: false, bledy: n.bledy };
    var plan = planMigracji(stan, patientId);
    plan.push(wersja(wpis.entryId, zastepowane(stan, patientId, wpis), 'poprawka', n.dane, zListy(wpis, n.dane, opcje)));
    return { ok: true, wersje: plan, entryId: wpis.entryId };
  }

  /** Wspólne dla usunięcia (`przyczyna` null) i unieważnienia. */
  function planWycofania(stan, patientId, wpis, przyczyna, opcje) {
    var plan = planMigracji(stan, patientId);
    var o = Object.assign({}, zListy(wpis, wpis.biezaca.dane, opcje) || {}, { retracted: true, przyczyna: przyczyna });
    plan.push(wersja(wpis.entryId, zastepowane(stan, patientId, wpis), 'wycofanie', kopia(wpis.biezaca.dane), o));
    return { ok: true, wersje: plan, entryId: wpis.entryId };
  }

  function planUsuniecia(stan, patientId, entryId, opcje) {
    var wpis = wpisPoId(stan, entryId);
    if (!wpis || wpis.stan !== 'ok') return { ok: false, bledy: [wpis && wpis.stan === 'konflikt' ? 'konflikt' : 'brak-wpisu'] };
    return planWycofania(stan, patientId, wpis, null, opcje);
  }

  /** Unieważnienie: wycofanie z przyczyną { kod, opis }, którego nie można cofnąć (DO3). bledy także: 'przyczyna', 'opis'. */
  function planUniewaznienia(stan, patientId, entryId, przyczyna, opcje) {
    var wpis = wpisPoId(stan, entryId), p = przyczynaZapisu(przyczyna);
    if (!wpis || wpis.stan === 'migawka') return { ok: false, bledy: ['brak-wpisu'] };
    if (blokadaWpisu(wpis)) return { ok: false, bledy: [blokadaWpisu(wpis)] };
    return p.ok ? planWycofania(stan, patientId, wpis, p.przyczyna, opcje) : p;
  }

  function planPrzywrocenia(stan, patientId, entryId, opcje) {
    var wpis = wpisPoId(stan, entryId);
    if (!wpis || wpis.stan !== 'usuniety') return { ok: false, bledy: ['brak-wpisu'] };
    if (wpis.uniewaznienie) return { ok: false, bledy: ['uniewazniony'] };
    var plan = planMigracji(stan, patientId);
    plan.push(wersja(wpis.entryId, zastepowane(stan, patientId, wpis), 'przywrocenie', kopia(wpis.biezaca.dane), opcje));
    return { ok: true, wersje: plan, entryId: wpis.entryId };
  }

  /**
   * Rozstrzygnięcie konfliktu: nowa wersja z treścią wybranej, zastępuje wszystkie liście. `wybor` — wersja z `liscie` albo
   * jej numer; okno podaje wersję, bo dwie znane tylko z listy (po „Scal pacjentów”) mogą mieć ten sam numer.
   */
  function planRozstrzygniecia(stan, patientId, entryId, wybor, opcje) {
    var wpis = wpisPoId(stan, entryId);
    if (!wpis || wpis.stan !== 'konflikt') return { ok: false, bledy: ['brak-konfliktu'] };
    var wybrana = null;
    wpis.liscie.forEach(function (v) { if (v === wybor || v.id === wybor) wybrana = v; });
    if (!wybrana) return { ok: false, bledy: ['brak-wersji'] };
    var o = Object.assign({}, zListy(wpis, wybrana.dane, opcje) || {}, { retracted: wybrana.retracted, przyczyna: wybrana.przyczyna || null });
    var plan = planMigracji(stan, patientId);
    plan.push(wersja(wpis.entryId, zastepowane(stan, patientId, wpis), 'rozstrzygniecie', kopia(wybrana.dane), o));
    return { ok: true, wersje: plan, entryId: wpis.entryId };
  }

  /**
   * Plan działania na punkt projekcji (monitor DocPro, Karta): { rodzaj: 'dodaj'|'popraw'|'usun'|'uniewaznij', id, dane, przyczyna }.
   * `id` to id punktu z projekcji: entryId wpisu dziennika albo id punktu migawki (jeszcze nieprzeniesionego) —
   * wtedy plan najpierw przenosi dawne punkty, a działanie dotyczy przeniesionego wpisu.
   */
  function planDzialania(stan, patientId, akcja, opcje) {
    var a = akcja || {};
    if (a.rodzaj === 'dodaj') return planNowego(stan, patientId, a.dane, opcje);
    if (a.rodzaj !== 'popraw' && a.rodzaj !== 'usun' && a.rodzaj !== 'uniewaznij') return { ok: false, bledy: ['zla-akcja'] };
    if (wpisPoId(stan, a.id)) {
      return a.rodzaj === 'popraw' ? planPoprawki(stan, patientId, a.id, a.dane, opcje)
        : a.rodzaj === 'usun' ? planUsuniecia(stan, patientId, a.id, opcje) : planUniewaznienia(stan, patientId, a.id, a.przyczyna, opcje);
    }
    // Punkt z dawnej wizyty: jeden plan — najpierw przeniesienie, potem działanie na przeniesionej wersji.
    var plan = planMigracji(stan, patientId);
    var przeniesiony = plan.filter(function (v) { return v.legacyPointId === String(a.id); })[0];
    if (!przeniesiony) {
      var bezMasy = stan.niezmigrowane.some(function (m) { return m.id === String(a.id); });
      return { ok: false, bledy: [bezMasy ? 'bez-masy' : 'brak-wpisu'] };
    }
    var poprzednie = zastepowane(stan, patientId, { liscie: [przeniesiony], wersje: [] });
    if (a.rodzaj === 'popraw') {
      var n = normalizuj(a.dane);
      if (!n.ok) return { ok: false, bledy: n.bledy };
      plan.push(wersja(przeniesiony.entryId, poprzednie, 'poprawka', n.dane, opcje));
    } else {
      var p = a.rodzaj === 'uniewaznij' ? przyczynaZapisu(a.przyczyna) : { ok: true, przyczyna: null };
      if (!p.ok) return p;
      plan.push(wersja(przeniesiony.entryId, poprzednie, 'wycofanie', kopia(przeniesiony.dane), Object.assign({}, opcje || {}, { retracted: true, przyczyna: p.przyczyna })));
    }
    return { ok: true, wersje: plan, entryId: przeniesiony.entryId };
  }

  // ── Wizyta wpisu (P-OTYLOSC-DO-KARTY, etap 4) ─────────────────────────────────────

  /**
   * Czy wpis liczy się jako pomiar od pacjenta (ustalenie 1 z makiety, 2026-12-28): wystarcza jedna wartość „pacjent”, także
   * w dawnym wpisie mieszanym. Bez zapisanych źródeł — gabinet. `p` — punkt albo dane wersji.
   */
  function odPacjenta(p) {
    return !!p && (p.weightSource === 'pacjent' || (liczba(p.height) > 0 && p.heightSource === 'pacjent'));
  }

  /** Wizyta, w której wpis dodano: { visitId, clinicalDateISO, pomiar? } albo null. Późniejsza poprawka jej nie zmienia. */
  function wizytaWpisu(wpis) {
    var dodana = wpis && (wpis.wersje || []).filter(function (v) { return v.id === wpis.entryId && v.op === 'zapis'; })[0];
    return dodana && dodana.wizyta || null;
  }

  /**
   * Wpisy dodane w tej wizycie, które nadal się liczą (też z dwiema wersjami) — ostrzeżenie przed Koszem. Od etapu 5 decyduje samo
   * oznaczenie wizyty, bo dostaje je też zdarzenie ze źródłem „Pacjent”, a wpisy idą w kolejności dziennika (Zakończenie przed
   * Włączeniem nowego leku). Do tego czasu wpisy od pacjenta są pominięte, a kolejność jest taka jak notatek.
   */
  function wpisyWizyty(stan, visitId) {
    var lista = (stan && stan.wpisy || []).filter(function (x) {
      var wizyta = x.stan === 'ok' || x.stan === 'konflikt' ? wizytaWpisu(x) : null;
      return !!wizyta && wizyta.visitId === visitId && (ZDARZENIA_W_KARCIE || !odPacjenta(x.punkt));
    });
    return ZDARZENIA_W_KARCIE ? lista.sort(function (a, b) { return stan.punkty.indexOf(a.punkt) - stan.punkty.indexOf(b.punkt); }) : lista;
  }

  /**
   * Wersja wpisu z pomiarem tej wizyty albo null: ostatnia taka wersja, o ile wpis nadal ma jej datę — po „Popraw” na inną
   * datę to już inny pomiar. Działa też dla wpisu usuniętego (przed „Przywróć”).
   */
  function pomiarWizytyWpisu(wpis, visitId) {
    var teraz = wpis && (wpis.punkt || wpis.biezaca && wpis.biezaca.dane);
    var wersja = teraz && visitId ? (wpis.wersje || []).filter(function (v) {
      return v.wizyta && v.wizyta.pomiar && v.wizyta.visitId === visitId;
    }).sort(poChwili).pop() : null;
    return wersja && wersja.dane.dateISO === teraz.dateISO ? wersja : null;
  }

  var KOLEJNOSC_RODZAJOW = { 'continue': 0, start: 1, end: 2 };

  /**
   * Widoczne wpisy z pomiarem tej wizyty: Kontynuacja, Włączenie, Zakończenie. Wpisu od pacjenta i usuniętego nie ma.
   * `pomijaj` — numer wpisu albo lista numerów. Do włączenia etapu 5 najwyżej jeden, pierwszy, jak dotąd.
   */
  function wpisyZPomiaremWizyty(stan, visitId, pomijaj) {
    var bez = [].concat(pomijaj || []);
    var lista = (stan && stan.wpisy || []).filter(function (x) {
      return x.punkt && bez.indexOf(x.entryId) < 0 && !odPacjenta(x.punkt) && !!pomiarWizytyWpisu(x, visitId);
    });
    return ZDARZENIA_W_KARCIE ? lista.sort(function (a, b) { return KOLEJNOSC_RODZAJOW[a.punkt.type] - KOLEJNOSC_RODZAJOW[b.punkt.type]; }) : lista.slice(0, 1);
  }

  /**
   * Pierwszy z nich albo null. `rodzaj` (od etapu 5) — tylko tego rodzaju: wizyta ma najwyżej jedną Kontynuację ze swoim pomiarem,
   * a Włączenie i Zakończenie mogą stać obok niej.
   */
  function wpisZPomiaremWizyty(stan, visitId, pomijaj, rodzaj) {
    return wpisyZPomiaremWizyty(stan, visitId, pomijaj).filter(function (x) {
      return !ZDARZENIA_W_KARCIE || !rodzaj || x.punkt.type === rodzaj;
    })[0] || null;
  }

  /**
   * Wpis, z którego okno podpowiada lek i dawkę dla pomiaru z tego dnia: Włączenie z tą samą datą, inaczej ostatni wpis sprzed
   * tej daty. Bez daty — ostatni wpis. null — przed tą datą nie ma żadnego. Dawny wpis bez daty liczy się tylko wtedy, gdy
   * żaden z datą nie pasuje. Zmiana kliniczna: dotąd zawsze ostatni wpis, także późniejszy od pomiaru.
   */
  function wpisDoPodpowiedzi(stan, dateISO) {
    var punkty = stan && stan.punkty || [], ostatni = function (l) { return l[l.length - 1] || null; };
    if (!dateISO) return ostatni(punkty);
    return ostatni(punkty.filter(function (p) { return p.type === 'start' && p.dateISO === dateISO; })) ||
      ostatni(punkty.filter(function (p) { return p.dateISO && p.dateISO < dateISO; })) ||
      ostatni(punkty.filter(function (p) { return !p.dateISO; }));
  }

  /** Dawny punkt, którego nie da się przenieść do dziennika (bez masy albo rodzaju): zostaje w zapisie wizyty bez zmian (DO14 d). */
  function tylkoDoOdczytu(wpis) {
    if (!wpis || wpis.stan !== 'migawka') return false;
    var dane = daneZPunktuMigawki(wpis.punkt).dane;
    return !dane.type || dane.weight == null;
  }

  /** Karty, w których zapisano wersje tego dziennika z wizytą. Więcej niż jedna — po „Scal pacjentów”. */
  function kartyWizyt(stan) {
    return (stan && stan.wpisy || []).reduce(function (r, x) {
      return r.concat(x.wersje || []);
    }, []).map(function (v) { return v.karta; }).filter(function (k, i, r) { return k && r.indexOf(k) === i; });
  }

  function opisPomiaru(dane) {
    var masa = liczbaPL(dane.weight, 1) + ' kg', zrodlo = ' (' + dane.weightSource + ')';
    if (!(dane.height > 0)) return masa + zrodlo;
    var wzrost = liczbaPL(dane.height, 1) + ' cm (' + dane.heightSource + ')';
    return masa + (dane.heightSource === dane.weightSource ? '' : zrodlo) + ' · ' + wzrost;
  }

  /**
   * Wersje zapisane w tej wizycie: [{ entryId, wersje }], w kolejności pierwszych z nich; wersje od najstarszej. Kolejność
   * notatek nie ma znaczenia, nieczytelne są pomijane.
   */
  function wersjeWizyty(notatki, visitId) {
    var grupy = Object.create(null), kolejnosc = [];
    (Array.isArray(notatki) ? notatki : []).map(odkoduj).filter(function (v) {
      return v && v.wizyta && v.wizyta.visitId === visitId;
    }).sort(poChwili).forEach(function (v) {
      if (!grupy[v.entryId]) { grupy[v.entryId] = []; kolejnosc.push(v.entryId); }
      grupy[v.entryId].push(v);
    });
    return kolejnosc.map(function (entryId) { return { entryId: entryId, wersje: grupy[entryId] }; });
  }

  /**
   * Czynności z tej wizyty, wpis po wpisie — do ostrzeżenia przed Koszem: [{ entryId, czynnosci }], czynności od najstarszej:
   * `op` wersji, a przy usuniętej 'wycofanie' albo 'uniewaznienie'. Co z nich nadal obowiązuje, mówi dopiero bieżący stan wpisu.
   */
  function czynnosciWizyty(notatki, visitId) {
    return wersjeWizyty(notatki, visitId).map(function (x) {
      return { entryId: x.entryId, czynnosci: x.wersje.map(function (v) { return v.przyczyna ? 'uniewaznienie' : v.retracted ? 'wycofanie' : v.op; }) };
    });
  }

  /**
   * Czy poprawka z tej wizyty nadal coś zmienia we wpisie. Nie: gdy w „Wybierz wersję” wybrano inną treść zamiast niej albo gdy lekarz
   * wrócił w tej samej wizycie do treści sprzed poprawki. Późniejsza poprawka zrobiona na niej jej nie znosi: mogła zmienić inne pole.
   */
  function poprawkaObowiazuje(wpis, visitId) {
    var wersje = wszystkieWersje(wpis).sort(poChwili), tutaj = function (v) { return !!v.wizyta && v.wizyta.visitId === visitId; };
    var ostatnia = wersje.filter(function (v) { return tutaj(v) && !v.retracted && (v.op === 'poprawka' || v.op === 'rozstrzygniecie'); }).pop();
    if (!ostatnia) return false;
    var po = wersje.filter(function (v) { return v.parents.indexOf(ostatnia.id) >= 0; });
    if (po.some(function (r) {
      return r.op === 'rozstrzygniecie' && trescWersji(r) !== trescWersji(ostatnia) && !po.some(function (v) { return r.parents.indexOf(v.id) >= 0; });
    })) return false;
    var przed = wersje.filter(function (v) { return !tutaj(v) && ostatnia.parents.indexOf(v.id) >= 0; }).pop();
    return ostatnia.op !== 'poprawka' || !przed || trescWersji(przed) !== trescWersji(ostatnia);
  }

  /**
   * Co zrobiono w dzienniku w tej wizycie — do szczegółów wizyty: [{ entryId, rodzaj: 'dodano'|'poprawka'|
   * 'przywrocono'|'usunieto'|'uniewazniono', tytul, tresc }], jedna pozycja na wpis. Treść z ostatniej wersji z TEJ wizyty (przy
   * unieważnieniu przyczyna); późniejszej poprawki szczegóły nie dopisują (ustalenie 14).
   */
  function pozycjeWizyty(notatki, visitId) {
    return wersjeWizyty(notatki, visitId).map(function (x) {
      var entryId = x.entryId, wersje = x.wersje, ostatnia = liscieWersji(entryId, wersje).pop(), dane = ostatnia.dane;
      var rodzaj = ostatnia.retracted ? ostatnia.przyczyna ? 'uniewazniono' : 'usunieto' : wersje.some(function (v) { return v.op === 'zapis'; }) ? 'dodano'
        : wersje.some(function (v) { return v.op === 'przywrocenie'; }) ? 'przywrocono' : 'poprawka';
      var tytul = TYPY[dane.type] + ' z ' + dataPL(dane.dateISO);
      var lek = [krotkiLek(dane), dawkaPL(dane.dose).replace(/ /g, '\u00a0')].filter(Boolean).join(' ');
      return {
        entryId: entryId,
        rodzaj: rodzaj,
        tytul: rodzaj === 'usunieto' ? 'Usunięto: ' + tytul : rodzaj === 'uniewazniono' ? 'Unieważniono: ' + tytul : rodzaj === 'poprawka' ? 'Poprawka: ' + tytul : rodzaj === 'przywrocono' ? 'Przywrócono: ' + tytul : tytul + (lek ? ' · ' + lek : ''),
        tresc: rodzaj === 'usunieto' ? '' : rodzaj === 'uniewazniono' ? opisPrzyczyny(ostatnia.przyczyna) : opisPomiaru(dane) + (dane.comment ? '\n' + dane.comment : '')
      };
    });
  }

  // ── Pomocnicze reguły formularza ─────────────────────────────────────────────────

  /**
   * Czy zmiana tego wpisu w Karcie mogłaby zmienić PRZEBIEG LECZENIA (P-POSTEPY-DZIENNIK, decyzja właściciela
   * 2026-11-19: listy pacjentów bez zmiany sejfu). Listy „Leczenie otyłości: trwa / kiedykolwiek / lek X” liczy
   * sejf z zapisu ostatniej wizyty — z rodzaju ostatniego punktu i z leku punktów. W Karcie wolno więc poprawiać,
   * usuwać i przywracać tylko Kontynuację, która leku nie zmienia: poprzedni wpis (w kolejności tabeli) jest
   * Włączeniem albo Kontynuacją z tym samym lekiem (kluczLeku). Wtedy ani rodzaj ostatniego punktu, ani lek nie
   * zmieniają się względem zapisu wizyty, więc listy zostają zgodne z dziennikiem. Włączenie, Zakończenie i zmianę
   * leku poprawia się w DocPro — tak jak dotąd zmianę leku. Tej samej reguły używa monitor DocPro do dopisku
   * „Listy pacjentów zobaczą zmianę po „Zapisz dane”” (P-OTYLOSC-SKOK).
   * Zwraca null (wolno) albo powód: 'wlaczenie' | 'zakonczenie' | 'pierwszy-wpis' | 'zmiana-leku'.
   */
  function zmianaPrzebiegu(stan, wpis) {
    var d = wpis && (wpis.punkt || (wpis.biezaca && wpis.biezaca.dane));
    if (!d) return 'zmiana-leku';
    if (d.type === 'start') return 'wlaczenie';
    if (d.type === 'end') return 'zakonczenie';
    if (d.type !== 'continue') return 'zmiana-leku';
    var wlasneId = wpis.punkt ? wpis.punkt.id : wpis.entryId;
    var punkty = stan && Array.isArray(stan.punkty) ? stan.punkty.filter(Boolean) : [];
    var ten = punkty.filter(function (p) { return p.id === wlasneId || (wpis.entryId && p.id === wpis.entryId); })[0];
    if (!ten) { // usunięty: miejsce, w które by wrócił
      ten = punktZDanych(d, wlasneId, null);
      punkty = w.VildaCykleLeczenia.ulozListe(punkty.concat([ten]), null);
    }
    var lista = punkty, i = lista.indexOf(ten);
    var poprzedni = i > 0 ? lista[i - 1] : null;
    if (!poprzedni || poprzedni.type === 'end') return 'pierwszy-wpis';
    return kluczLeku(poprzedni) === kluczLeku(d) ? null : 'zmiana-leku';
  }

  /**
   * Czy nową Kontynuację od pacjenta wolno dodać bez wizyty: null — tak; 'pierwszy-wpis' albo 'zmiana-leku' — zmieniłaby przebieg
   * leczenia, więc potrzebuje otwartej wizyty (DO2). Także „Nie znam daty włączenia” zaczyna leczenie.
   * Dawny wpis bez daty stoi na końcu listy, a okno bierze lek z wpisu z datą (wpisDoPodpowiedzi): zgodny z nim nie jest zmianą leku.
   */
  function kontynuacjaPozaWizyta(stan, kandydat) {
    var powod = zmianaPrzebiegu(stan, { punkt: kandydat });
    if (powod !== 'zmiana-leku') return powod;
    var zData = stan.punkty.filter(function (p) { return p && p.dateISO; });
    return zmianaPrzebiegu({ punkty: zData }, { punkt: kandydat }) === null ? null : powod;
  }

  /**
   * P-OTYLOSC-LEK (decyzja właściciela 2026-11-19, „zacznij od A”): lek punktu tak, jak go rozpoznają listy pacjentów
   * „Leczenie otyłości” (sejf: drugKey) i ocena wg ChPL — ObesityResponseCriteria.resolveDrug(drug, substance).
   * Dotąd Karta porównywała dosłowny tekst leku i substancji, więc Kontynuacja po starszym punkcie zapisanym bez
   * substancji (ten sam lek) uchodziła za „zmianę leku” i odsyłała do DocPro. Lek spoza tabeli kryteriów — po nazwie
   * (bez niej po substancji). Bez modułu kryteriów — ostrożnie, jak dotąd: każda różnica tekstu to zmiana leku.
   */
  function kluczLeku(p) {
    var lek = tekst(p && p.drug);
    var sub = tekst(p && p.substance);
    try {
      var K = w.ObesityResponseCriteria;
      if (K && typeof K.resolveDrug === 'function') {
        var r = K.resolveDrug(lek, sub);
        if (r && typeof r.drugKey === 'string' && r.drugKey) return 'chpl:' + r.drugKey;
        return 'nazwa:' + (lek || sub).toLowerCase();
      }
    } catch (_e) { /* jak bez modułu kryteriów */ }
    return 'tekst:' + (lek + '|' + sub).toLowerCase();
  }

  var POWODY_DOCPRO = Object.freeze({
    wlaczenie: 'Włączenie leczenia poprawiasz w DocPro przy wizycie — od niego zależą cykl, ocena wg ChPL i listy pacjentów.',
    zakonczenie: 'Zakończenie leczenia poprawiasz w DocPro przy wizycie — od niego zależą cykl i listy pacjentów.',
    'pierwszy-wpis': 'To pierwszy wpis cyklu — poprawiasz go w DocPro przy wizycie (od niego zależą cykl i listy pacjentów).',
    'zmiana-leku': 'Ten wpis zmienia lek — poprawiasz go w DocPro przy wizycie (od leku zależą ocena wg ChPL i listy pacjentów).'
  });

  // ── Pomiary z dziennika na siatkach (P-OTYLOSC-SIATKI, temat C; decyzje właściciela 2026-11-19) ────────────────
  /**
   * Pomiary z dziennika leczenia do siatek centylowych, panelu „Porównaj 2 pomiary” i analizy trajektorii w Karcie
   * pacjenta (wariant B: masa od pacjenta liczy się także w analizie). `osCzasu` — pomiary z osi czasu (wizyty)
   * razem z bieżącym pomiarem Karty: {ageMonths, weight, height, dateISO}; `punkty` — projekcja dziennika
   * (zloz().punkty: wpisy poza wizytą i dawne punkty monitora). Zwraca TYLKO pomiary do dopisania, w kształcie osi
   * czasu: {ageMonths, ageYears, weight, height, dateISO, zrodloMasy, zrodloWzrostu, zDziennika: true}. Reguły:
   *  • punkt bez masy > 0 albo bez wieku — pomijany (siatki i analiza mają wiek pomiaru, nie dzisiejszy);
   *  • wizyta wygrywa: punkt z tego samego miesiąca życia co pomiar osi czasu, z tą samą datą albo z tą samą masą
   *    (±0,05 kg) do 1 mies. obok (monitor zapisuje wiek w pełnych miesiącach) — pomijany;
   *  • dwa wpisy z tego samego miesiąca — zostaje późniejszy w kolejności tabeli (jak w scaleniu punktów analizy);
   *  • wzrost tylko wpisany (> 0); źródło z wpisu: 'pacjent' tylko, gdy wpis tak mówi, inaczej 'gabinet'
   *    (decyzja właściciela: wpis z gabinetu rysuje się jak wizyta).
   */
  function pomiaryDoSiatek(osCzasu, punkty) {
    var wizyty = (Array.isArray(osCzasu) ? osCzasu : []).map(function (m) {
      if (!m) return null;
      var am = Number(m.ageMonths);
      if (!isFinite(am) && isFinite(Number(m.ageYears))) am = Number(m.ageYears) * 12;
      if (!isFinite(am)) return null;
      return { mies: am, masa: Number(m.weight) > 0 ? Number(m.weight) : null, data: dataISO(m.dateISO) || null };
    }).filter(Boolean);
    function zWizyta(mies, masa, data) {
      return wizyty.some(function (m) {
        if (Math.round(m.mies) === mies) return true;
        if (data && m.data && m.data === data) return true;
        return masa != null && m.masa != null && Math.abs(m.mies - mies) <= 1 && Math.abs(m.masa - masa) <= 0.05;
      });
    }
    var poMiesiacu = {};
    var miesiace = [];
    uporzadkujPunkty((Array.isArray(punkty) ? punkty : []).filter(function (p) {
      return p && (p.type === 'start' || p.type === 'continue' || p.type === 'end');
    })).forEach(function (p) {
      var masa = Number(p.weight);
      if (!(masa > 0)) return;
      var mies = Math.round((Number(p.ageYears) || 0) * 12 + (Number(p.ageMonths) || 0));
      if (!(mies > 0)) return;
      var data = dataISO(p.dateISO) || null;
      if (zWizyta(mies, masa, data)) return;
      var wzrost = Number(p.height) > 0 ? Number(p.height) : null;
      if (!poMiesiacu[mies]) miesiace.push(mies);
      poMiesiacu[mies] = {
        ageMonths: mies,
        ageYears: mies / 12,
        weight: masa,
        height: wzrost,
        dateISO: data,
        zrodloMasy: p.weightSource === 'pacjent' ? 'pacjent' : 'gabinet',
        zrodloWzrostu: wzrost != null ? (p.heightSource === 'pacjent' ? 'pacjent' : 'gabinet') : null,
        zDziennika: true
      };
    });
    return miesiace.sort(function (a, b) { return a - b; }).map(function (k) { return poMiesiacu[k]; });
  }

  // ── Bieżący pomiar Karty z dziennikiem (P-STATUS-DZIENNIK; decyzje właściciela 2026-11-28) ──────────────────────
  /**
   * Reguła „≈” (decyzja właściciela 2026-11-28, makieta zaakceptowana 2026-11-28): masa nowsza niż ostatni
   * zmierzony wzrost (np. przysłana przez pacjenta) nie ma własnego BMI. Wolno je policzyć z tej masy i ostatniego
   * zmierzonego wzrostu tylko tak:
   *  • dorosły — masa i wzrost zmierzone w wieku co najmniej `doroslyOdMies`: pełna wartość (wzrost dorosłego
   *    się nie zmienia);
   *  • w pozostałych przypadkach — najwyżej `maksOdstepMies` miesięcy między pomiarem wzrostu a pomiarem masy:
   *    wartość przeliczona, oznaczana „≈” i bez oceny kolorem; przy dłuższym odstępie BMI nie jest przeliczane
   *    (zostaje wartość zmierzona z datą i prośba o pomiar wzrostu).
   * Próg jest daną, nie stałą w kodzie widoku; wynik niesie regułę, z której powstał. Ocena odpowiedzi wg ChPL
   * z tej reguły NIE korzysta (ObesityResponseCriteria.punktOceny: tylko punkt ze zmierzonym wzrostem).
   */
  var REGULA_BMI_Z_OSTATNIEGO_WZROSTU = Object.freeze({
    nazwa: 'BMI z nowszej masy i ostatniego zmierzonego wzrostu',
    maksOdstepMies: 3,
    doroslyOdMies: 216
  });

  function miesiacePunktu(p) {
    return Math.round((Number(p && p.ageYears) || 0) * 12 + (Number(p && p.ageMonths) || 0));
  }

  /** Pełne miesiące kalendarzowe od daty `od` do daty `doDnia` (ISO); null, gdy którejś brak. */
  function pelneMiesiaceMiedzy(od, doDnia) {
    var a = dataISO(od), b = dataISO(doDnia);
    if (!a || !b) return null;
    var m = (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
    if (+b.slice(8, 10) < +a.slice(8, 10)) m -= 1;
    return m;
  }

  /** Data `ile` miesięcy kalendarzowych po `iso`; dzień, którego w tym miesiącu nie ma — ostatni dzień miesiąca. */
  function plusMiesiace(iso, ile) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + ile, d = +iso.slice(8, 10);
    var ostatni = new Date(y, m + 1, 0).getDate();
    var dt = new Date(y, m, Math.min(d, ostatni));
    return dt.getFullYear() + '-' + dwieCyfry(dt.getMonth() + 1) + '-' + dwieCyfry(dt.getDate());
  }

  /**
   * Czy i jak wolno policzyć BMI z masy `masa` i wzrostu `wzrost` zmierzonego wcześniej (oba: { wiekMies, dataISO }).
   * Zwraca { tryb, odstepMies, zDat, regula }:
   *   tryb 'pelne'     — dorosły przy obu pomiarach: pełna wartość;
   *   tryb 'szacunek'  — odstęp najwyżej `maksOdstepMies` mies.: wartość „≈”;
   *   tryb 'zmierzone' — odstęp dłuższy albo nieznany: BMI nie jest przeliczane.
   * Odstęp z dat (13.08 → 13.11 to jeszcze 3 miesiące, 14.11 już nie), a gdy którejś daty brak — z wieku w pełnych
   * miesiącach. `opcje.dorosly(wiekMies)` zastępuje granicę dorosłości z reguły.
   */
  function trybBmiZOstatniegoWzrostu(masa, wzrost, opcje) {
    var R = REGULA_BMI_Z_OSTATNIEGO_WZROSTU;
    var o = opcje || {};
    var wm = liczba(masa && masa.wiekMies), ww = liczba(wzrost && wzrost.wiekMies);
    var dm = dataISO(masa && masa.dataISO), dw = dataISO(wzrost && wzrost.dataISO);
    var zDat = !!(dm && dw);
    var odstep = zDat ? pelneMiesiaceMiedzy(dw, dm) : (wm != null && ww != null ? wm - ww : null);
    var wynik = function (tryb) { return { tryb: tryb, odstepMies: odstep, zDat: zDat, regula: R }; };
    var dorosly = function (wiek) {
      if (wiek == null) return false;
      if (typeof o.dorosly === 'function') {
        try { return !!o.dorosly(wiek); } catch (_e) { return false; }
      }
      return wiek >= R.doroslyOdMies;
    };
    if (dorosly(wm) && dorosly(ww)) return wynik('pelne');
    var wOknie = zDat ? dm <= plusMiesiace(dw, R.maksOdstepMies) : (odstep != null && odstep <= R.maksOdstepMies);
    return wynik(wOknie ? 'szacunek' : 'zmierzone');
  }

  /**
   * Bieżący pomiar Karty pacjenta, gdy dziennik leczenia ma masę NOWSZĄ niż ostatnia wizyta (zakładka „Status”).
   * `wizyta` — pomiar ostatniej wizyty: { wiekMies (pełne miesiące), masa, wzrost, dataISO (data pomiaru albo null) };
   * `punkty` — projekcja dziennika (zloz().punkty). Zwraca null, gdy dziennik nie ma nowszej masy — „Status” zostaje
   * wtedy przy wizycie, jak dotąd. W przeciwnym razie:
   *   masa        — najnowsza masa z dziennika: { wartosc, wiekMies, dataISO, zrodlo: 'pacjent' | 'gabinet' };
   *   wzrost      — ostatni zmierzony wzrost (ten sam kształt) albo null;
   *   odniesienie — pomiar, z którego ten wzrost pochodzi (masa i wzrost z jednego dnia):
   *                 { masa, wzrost, wiekMies, dataISO, zrodloMasy, zrodloWzrostu, zWizyty } albo null;
   *   tryb        — 'pomiar' (najnowszy wpis ma własny wzrost: wszystko zmierzone tego dnia), 'pelne' | 'szacunek' |
   *                 'zmierzone' (trybBmiZOstatniegoWzrostu) albo 'brak-wzrostu' (wzrostu nie ma nigdzie);
   *   odstepMies, zDat, regula — jak w trybBmiZOstatniegoWzrostu.
   * Który wpis jest nowszy niż wizyta: późniejsza data, gdy obie daty są znane; inaczej późniejszy miesiąc życia
   * (wpis z tego samego miesiąca bez pewnej daty wizyty nie przesuwa „Statusu”). Wpis z datą wizyty to ta sama
   * wizyta zapisana w monitorze — nie jest nowszy.
   */
  function pomiarBiezacy(wizyta, punkty, opcje) {
    var v = wizyta || {};
    var vWiek = liczba(v.wiekMies), vData = dataISO(v.dataISO) || null;
    var vMasa = liczba(v.masa), vWzrost = liczba(v.wzrost);
    if (!(vMasa > 0)) vMasa = null;
    if (!(vWzrost > 0)) vWzrost = null;
    if (vWiek == null && !vData) return null;
    var nowsze = [];
    uporzadkujPunkty((Array.isArray(punkty) ? punkty : []).filter(function (p) {
      return p && (p.type === 'start' || p.type === 'continue' || p.type === 'end');
    })).forEach(function (p) {
      var masa = Number(p.weight);
      if (!(masa > 0)) return;
      var mies = miesiacePunktu(p);
      if (!(mies > 0)) return;
      var data = dataISO(p.dateISO) || null;
      var pozniej = data && vData ? data > vData : (vWiek != null && mies > Math.floor(vWiek));
      if (!pozniej) return;
      var wzrost = Number(p.height) > 0 ? Number(p.height) : null;
      nowsze.push({
        masa: masa,
        wzrost: wzrost,
        wiekMies: mies,
        dataISO: data,
        zrodloMasy: p.weightSource === 'pacjent' ? 'pacjent' : 'gabinet',
        zrodloWzrostu: wzrost != null ? (p.heightSource === 'pacjent' ? 'pacjent' : 'gabinet') : null,
        zWizyty: false
      });
    });
    if (!nowsze.length) return null;
    var ostatni = nowsze[nowsze.length - 1];
    var wynik = {
      masa: { wartosc: ostatni.masa, wiekMies: ostatni.wiekMies, dataISO: ostatni.dataISO, zrodlo: ostatni.zrodloMasy },
      wzrost: null,
      odniesienie: null,
      tryb: 'brak-wzrostu',
      odstepMies: null,
      zDat: false,
      regula: REGULA_BMI_Z_OSTATNIEGO_WZROSTU
    };
    var wzrostZ = function (x) {
      return { wartosc: x.wzrost, wiekMies: x.wiekMies, dataISO: x.dataISO, zrodlo: x.zrodloWzrostu };
    };
    if (ostatni.wzrost != null) {
      wynik.wzrost = wzrostZ(ostatni);
      wynik.tryb = 'pomiar';
      return wynik;
    }
    var odn = null;
    for (var i = nowsze.length - 2; i >= 0; i--) {
      if (nowsze[i].wzrost != null) { odn = nowsze[i]; break; }
    }
    if (!odn && vWzrost != null) {
      odn = { masa: vMasa, wzrost: vWzrost, wiekMies: vWiek, dataISO: vData, zrodloMasy: vMasa != null ? 'gabinet' : null, zrodloWzrostu: 'gabinet', zWizyty: true };
    }
    if (!odn) return wynik;
    wynik.wzrost = wzrostZ(odn);
    wynik.odniesienie = odn;
    var t = trybBmiZOstatniegoWzrostu(wynik.masa, wynik.wzrost, opcje);
    wynik.tryb = t.tryb;
    wynik.odstepMies = t.odstepMies;
    wynik.zDat = t.zDat;
    return wynik;
  }

  // ── „Status” po wizycie bez pomiaru (P-STATUS-OSTATNI-POMIAR; tabela czeka na akceptację właściciela) ──────────
  /**
   * WIZYTA Z POŁOWĄ POMIARU (wiersze 11 i 12 tabeli, przyjęte przez właściciela 2026-12-30): ostatnia wizyta ma samą
   * masę albo sam wzrost, więc brakującą wartość bierzemy z wcześniejszej wizyty, z jej datą.
   * Odpowiedź „nie”: wpisz false. Taka wizyta wygląda wtedy jak dotąd; wizyta bez żadnego pomiaru działa dalej.
   */
  var POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = true;

  /**
   * Skąd „Status” bierze masę i wzrost, gdy ostatnia wizyta nie ma obu. `wizyty` — obowiązujące wizyty spoza Kosza, od
   * najnowszej; pierwsza to ostatnia wizyta: { masa, wzrost, wiekMies, wiekDokl, dataISO, dataZ, wiekPewny }.
   *   dataZ — null: data pomiaru; 'wizyta' | 'zapis': tylko dzień wizyty albo zapisu (kartoteka bez daty urodzenia);
   *   wiekPewny — false: wiek wpisany ręcznie, bez daty urodzenia.
   * Wartość bez wieku pomiaru się nie liczy. Zwraca null, gdy ostatnia wizyta ma oba pomiary albo nie ma czego dodać („Status” jak dotąd), inaczej:
   *   masa, wzrost — ostatnia wizyta z masą i ostatnia ze wzrostem (albo null);
   *   pelny        — ostatnia wizyta z obiema wartościami albo null;
   *   baza         — wizyta, z której są zwykłe kafelki „Pomiar”. Wiek i data zawsze z tego samego pomiaru co wartość.
   */
  function zrodloPomiaru(wizyty) {
    var lista = (Array.isArray(wizyty) ? wizyty : []).map(function (x, nr) {
      var v = x || {}, wiek = liczba(v.wiekMies), masa = liczba(v.masa), wzrost = liczba(v.wzrost), dokl = liczba(v.wiekDokl);
      return { nr: nr, zWizyty: true, wiekMies: wiek, wiekDokl: dokl, dataISO: dataISO(v.dataISO) || null,
        dataZ: v.dataZ === 'wizyta' || v.dataZ === 'zapis' ? v.dataZ : null, wiekPewny: v.wiekPewny !== false,
        masa: wiek != null && masa > 0 ? masa : null, wzrost: wiek != null && wzrost > 0 ? wzrost : null,
        zrodloMasy: 'gabinet', zrodloWzrostu: 'gabinet' };
    });
    var pierwsza = function (ma) { return lista.filter(ma)[0] || null; };
    var ostatnia = lista[0];
    if (!ostatnia || (ostatnia.masa != null && ostatnia.wzrost != null)) return null;
    if (!POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY && (ostatnia.masa != null || ostatnia.wzrost != null)) return null;
    var zMasa = pierwsza(function (x) { return x.masa != null; });
    var zWzrostem = pierwsza(function (x) { return x.wzrost != null; });
    if ((!zMasa || zMasa === ostatnia) && (!zWzrostem || zWzrostem === ostatnia)) return null;
    var pelny = pierwsza(function (x) { return x.masa != null && x.wzrost != null; });
    return { masa: zMasa, wzrost: zWzrostem, pelny: pelny, baza: pelny || zWzrostem || zMasa };
  }

  /**
   * Model sekcji „Pomiar” dla źródła z `zrodloPomiaru` i wpisów dziennika. null — wszystko z jednej wizyty (zwykłe kafelki
   * `baza`). Inaczej kształt jak w `pomiarBiezacy`, a dodatkowo:
   *   zWizyty, wiekDokl, dataZ — przy masie, wzroście i odniesieniu;
   *   odstepPewny: false — nie wiadomo, ile czasu minęło między wzrostem a masą (sam dzień zapisu albo wiek wpisany
   *                       ręcznie): BMI dziecka nie jest wtedy przeliczane („≈”), zostaje ostatnie zmierzone;
   *   brak: 'masa'      — wzrost nowszy od masy u dziecka: BMI wyszłoby zaniżone, zostaje ostatnie zmierzone;
   *   masaPodKreska     — gdy masa jest z dziennika: ostatnia wcześniejsza masa z gabinetu (z wizyty albo z wpisu); inaczej null.
   * Wpis i wizyta z tą samą datą: liczy się wizyta. Reguła „≈” i próg — trybBmiZOstatniegoWzrostu.
   */
  function pomiarStatusu(zrodlo, punkty, opcje) {
    if (!zrodlo) return null;
    var wpisy = uporzadkujPunkty((Array.isArray(punkty) ? punkty : []).filter(function (p) {
      return p && (p.type === 'start' || p.type === 'continue' || p.type === 'end') && Number(p.weight) > 0 && miesiacePunktu(p) > 0;
    })).map(function (p, i, lista) {
      return { nr: lista.length - 1 - i, zWizyty: false, wiekMies: miesiacePunktu(p), wiekDokl: null, dataISO: dataISO(p.dateISO) || null,
        dataZ: null, wiekPewny: zrodlo.baza.wiekPewny, masa: Number(p.weight), wzrost: Number(p.height) > 0 ? Number(p.height) : null,
        zrodloMasy: p.weightSource === 'pacjent' ? 'pacjent' : 'gabinet', zrodloWzrostu: p.heightSource === 'pacjent' ? 'pacjent' : 'gabinet' };
    });
    // Ta sama lista — kolejność listy; wizyta i wpis — data, a bez pewnej daty miesiąc życia.
    var nowszy = function (a, b) {
      if (!b) return true;
      if (a.zWizyty === b.zWizyty) return a.nr < b.nr;
      if (a.dataISO && b.dataISO) return a.dataISO > b.dataISO;
      return Math.floor(a.wiekMies) > Math.floor(b.wiekMies);
    };
    var ostatni = function (zWizyty, ma) {
      var p = wpisy.filter(ma).pop();
      return p && nowszy(p, zWizyty) ? p : zWizyty;
    };
    var zeWzrostem = function (p) { return p.wzrost != null; };
    var m = ostatni(zrodlo.masa, function () { return true; }), w0 = ostatni(zrodlo.wzrost, zeWzrostem), pelny = ostatni(zrodlo.pelny, zeWzrostem);
    if (!m || (m.zWizyty && (!w0 || w0 === m))) return null;
    var wynik = {
      masa: { wartosc: m.masa, wiekMies: m.wiekMies, wiekDokl: m.wiekDokl, dataISO: m.dataISO, dataZ: m.dataZ, zrodlo: m.zrodloMasy, zWizyty: m.zWizyty },
      wzrost: w0 && { wartosc: w0.wzrost, wiekMies: w0.wiekMies, wiekDokl: w0.wiekDokl, dataISO: w0.dataISO, dataZ: w0.dataZ, zrodlo: w0.zrodloWzrostu, zWizyty: w0.zWizyty },
      odniesienie: null, masaPodKreska: null, brak: null, tryb: 'brak-wzrostu', odstepMies: null, odstepPewny: true, zDat: false, regula: REGULA_BMI_Z_OSTATNIEGO_WZROSTU
    };
    if (!m.zWizyty && m !== w0) {
      wynik.masaPodKreska = ostatni(zrodlo.masa, function (p) { return p !== m && p.zrodloMasy === 'gabinet'; });
    }
    if (!w0) return wynik;
    var dzienPewny = function (p) { return !!p.dataISO && p.dataZ !== 'zapis'; };
    if (m === w0 || (dzienPewny(m) && dzienPewny(w0) && m.dataISO === w0.dataISO)) {
      wynik.tryb = 'pomiar';
      return wynik;
    }
    var t = trybBmiZOstatniegoWzrostu(wynik.masa, wynik.wzrost, opcje);
    wynik.tryb = t.tryb;
    wynik.odstepMies = t.odstepMies;
    wynik.zDat = t.zDat;
    if (t.tryb !== 'pelne' && !(t.zDat ? dzienPewny(m) && dzienPewny(w0) : m.wiekPewny && w0.wiekPewny)) {
      wynik.tryb = 'zmierzone';
      wynik.odstepPewny = false;
    }
    if (t.tryb !== 'pelne' && nowszy(w0, m)) {
      wynik.tryb = 'zmierzone';
      wynik.brak = 'masa';
    }
    wynik.odniesienie = pelny;
    return wynik;
  }

  function maLek(p) { return !!(tekst(p && p.drug) || tekst(p && p.substance)); }

  /**
   * Możliwy duplikat: inny bieżący wpis z tą samą datą i masą (±0,05 kg). Włączenie i Zakończenie powtarza tylko wpis tego
   * samego rodzaju: Kontynuacja z tej samej wizyty powtórką nie jest. Włączenie innego leku też nie. `pomijaj` — numer wpisu albo lista numerów.
   */
  function duplikat(stan, dane, pomijaj) {
    var d = dataISO(dane && dane.dateISO), m = liczba(dane && dane.weight);
    if (!d || m == null) return null;
    var lista = stan && stan.wpisy ? stan.wpisy : [], bez = [].concat(pomijaj || []);
    var tylko = dane.type === 'start' || dane.type === 'end' ? dane.type : null;
    for (var i = 0; i < lista.length; i++) {
      var x = lista[i];
      if (!x.punkt || bez.indexOf(x.punkt.id) >= 0 || (tylko && x.punkt.type !== tylko)) continue; // id punktu = entryId, także dawnego punktu
      if (tylko === 'start' && maLek(dane) && maLek(x.punkt) && kluczLeku(dane) !== kluczLeku(x.punkt)) continue;
      if (x.punkt.dateISO === d && Math.abs(Number(x.punkt.weight) - m) < 0.05) return x;
    }
    return null;
  }

  /**
   * Wiek w dniu pomiaru: z daty urodzenia, a bez niej z najbliższego wcześniejszego punktu
   * z datą (jego wiek + pełne miesiące między datami). Zwraca { ageYears, ageMonths, zrodlo } albo null.
   */
  function wiekNaDzien(dateISO, opcje) {
    var o = opcje || {};
    var d = dataISO(dateISO);
    if (!d) return null;
    var y = +d.slice(0, 4), mo = +d.slice(5, 7), dd = +d.slice(8, 10);
    var ur = dataISO(o.urodzenieISO);
    if (ur) {
      var uy = +ur.slice(0, 4), um = +ur.slice(5, 7), ud = +ur.slice(8, 10);
      var mies = (y - uy) * 12 + (mo - um) - (dd < ud ? 1 : 0);
      if (mies >= 0) return { ageYears: Math.floor(mies / 12), ageMonths: mies % 12, zrodlo: 'urodzenie' };
    }
    var punkty = (o.punkty || []).filter(function (p) { return p && dataISO(p.dateISO) && dataISO(p.dateISO) <= d; });
    if (!punkty.length) return null;
    punkty.sort(function (a, b) { return dataMs(a.dateISO) - dataMs(b.dateISO); });
    var p = punkty[punkty.length - 1];
    var pd = dataISO(p.dateISO);
    var py = +pd.slice(0, 4), pm = +pd.slice(5, 7), pdd = +pd.slice(8, 10);
    var roznica = (y - py) * 12 + (mo - pm) - (dd < pdd ? 1 : 0);
    var baza = Math.round((liczba(p.ageYears) || 0) * 12 + (liczba(p.ageMonths) || 0));
    var wynik = baza + Math.max(0, roznica);
    return { ageYears: Math.floor(wynik / 12), ageMonths: wynik % 12, zrodlo: 'punkt' };
  }

  /**
   * Wiek nowego wpisu jak w `wiekNaDzien`, ale tylko pewny: z daty urodzenia, a bez niej z najbliższego wcześniejszego wpisu,
   * który ma wiek. Nigdy 0 ani wiek późniejszego wpisu. null — okno pyta o wiek; tak samo przy dacie wpisu sprzed urodzenia.
   */
  function wiekDoWpisu(dateISO, opcje) {
    var o = opcje || {}, d = dataISO(dateISO), ur = dataISO(o.urodzenieISO);
    if (!d || (ur && ur > d)) return null;
    var wiek = wiekNaDzien(d, { urodzenieISO: ur, punkty: (o.punkty || []).filter(maWiek) });
    return wiek && maWiek(wiek) ? wiek : null;
  }

  // ── Sejf ─────────────────────────────────────────────────────────────────────────

  function sejf(v) {
    var s = v || w.VildaVault;
    if (!s || typeof s.listPatientNotesForPatient !== 'function' || typeof s.savePatientNoteOnce !== 'function') return null;
    return s;
  }

  function idWpisuZListy(p) {
    var v = p && typeof p === 'object' ? wersjaZLustra(p) : null;
    return v && v.entryId;
  }

  /**
   * Lista wizyty wczytanej do formularza, uzupełniona o wpisy dziennika z najnowszego zapisu wizyty — tak samo widzi je
   * Karta. Gdy wpis nie ma tu notatek, wersja z najnowszego zapisu zastępuje tę ze starszej wizyty (to nie są dwie wersje
   * do wyboru). Dawnych punktów, spoza dziennika, nie dokładamy: o nich decyduje wczytana wizyta.
   */
  function zNajnowszejWizyty(lista, najnowsza, notatki) {
    var idWpisu = idWpisuZListy;
    var maNotatki = Object.create(null), nowsze = Object.create(null), wynik = [];
    notatki.forEach(function (n) { var v = odkoduj(n); if (v) maNotatki[v.entryId] = true; });
    najnowsza.forEach(function (p) { var id = idWpisu(p); if (id) (nowsze[id] = nowsze[id] || []).push(p); });
    var dopisane = Object.create(null);
    var dopisz = function (id) {
      if (!dopisane[id]) wynik.push.apply(wynik, nowsze[id]);
      dopisane[id] = true;
    };
    (Array.isArray(lista) ? lista : []).forEach(function (p) {
      var id = idWpisu(p);
      if (!nowsze[id] || maNotatki[id]) wynik.push(p);
      if (nowsze[id]) dopisz(id);
    });
    Object.keys(nowsze).forEach(dopisz);
    return wynik;
  }

  /**
   * Dziennik pacjenta: notatki z sejfu i lista z zapisu wizyty. Dwie opcje są dla monitora DocPro:
   *   najnowszaWizyta — monitor ma listę tej wizyty, którą wczytano, a Karta patrzy na najnowszą. Z tą opcją oboje znają
   *     te same wersje wpisów, więc „Edytuj w DocPro →” i zapis kończą wstrzymanie oceny;
   *   niezapisane — wersje, których zapis się nie udał: zostają na liście, jakby były już w dzienniku.
   */
  function wczytaj(patientId, punktyMigawki, opcje) {
    var o = opcje || {};
    var s = sejf(o.vault);
    if (!s || !patientId) return Promise.resolve(zloz([], punktyMigawki));
    var wizyta = o.najnowszaWizyta && typeof s.getPatient === 'function' ? Promise.resolve().then(function () {
      return s.getPatient(patientId);
    }).then(function (pac) {
      var snap = pac && pac.snapshots && pac.snapshots[0];
      return snap && snap.payload && snap.payload.obesityTherapyPoints;
    }).catch(function () { return null; }) : null;
    return Promise.all([s.listPatientNotesForPatient(patientId), wizyta]).then(function (r) {
      var notatki = Array.isArray(r[0]) ? r[0] : [];
      (o.niezapisane || []).forEach(function (v) {
        // Na początku — jak notatka zapisana przed chwilą. Bez powtórzeń: zapis mógł się udać mimo zgłoszonego błędu.
        if (!notatki.some(function (n) { return n && n.id === v.id; })) notatki = [zakoduj(patientId, v)].concat(notatki);
      });
      return zloz(notatki, Array.isArray(r[1]) ? zNajnowszejWizyty(punktyMigawki, r[1], notatki) : punktyMigawki);
    });
  }

  /**
   * Zapisuje wersje po kolei (zapis jednorazowy). Odrzuca, gdy którakolwiek nie weszła — poza przeniesieniem dawnego
   * punktu: gdy jego notatkę wcześniej usunięto (np. „Usuń pacjenta” na drugim urządzeniu) albo ma ona już inną treść,
   * punkt zostaje w zapisie wizyty, a wpis lekarza zapisuje się normalnie (dotąd każdy zapis takiego pacjenta był
   * odrzucany). Ponowienie tego samego planu niczego nie dubluje.
   * Wersję z wizytą sejf przyjmuje tylko, gdy ta wizyta istnieje i ma tę datę (VISIT_DOCUMENT_STALE), a `isCurrent()` tuż przed
   * zapisem zwraca true (TREATMENT_STALE). Dawne punkty z tego samego planu mogą być już wtedy przeniesione (`blad.zapisane`).
   */
  function zapisz(patientId, wersje, opcje) {
    var s = sejf(opcje && opcje.vault);
    if (!s) return Promise.reject(new Error('Sejf niedostępny — zaloguj się, aby zapisać wpis leczenia.'));
    var zapisane = [];
    var pominiete = [];
    var zWizyta = { requireActiveVisit: true, isCurrent: opcje && opcje.isCurrent || function () { return true; } };
    return (wersje || []).reduce(function (p, v) {
      return p.then(function () {
        return Promise.resolve(v.wizyta ? s.savePatientNoteOnce(zakoduj(patientId, v), zWizyta) : s.savePatientNoteOnce(zakoduj(patientId, v))).then(function (r) {
          if (r && (r.saved || r.reused)) { zapisane.push(v.id); return; }
          if (v.op === 'migracja' && r && (r.reason === 'deleted' || r.reason === 'conflict')) { pominiete.push(v.id); return; }
          var blad = new Error(r && r.reason === 'deleted'
            ? 'Tej wersji wpisu nie można zapisać — jej notatkę usunięto z sejfu.'
            : 'Inna treść pod tym samym identyfikatorem wpisu — nic nie nadpisano.');
          blad.kod = r && r.reason || 'odmowa';
          blad.wersja = v.id; // odmowa jest ostateczna — monitor nie ponawia tej wersji
          throw blad;
        });
      });
    }, Promise.resolve()).then(function () {
      if (!(opcje && opcje.vault)) odswiezWczytanego();
      return { zapisane: zapisane, pominiete: pominiete };
    }, function (blad) {
      if (blad && typeof blad === 'object') blad.zapisane = zapisane.concat(pominiete); // tych monitor już nie ponawia
      throw blad;
    });
  }

  /**
   * Czy wizyty jeszcze są: Map visitId → 'jest' | 'kosz' | 'usunieta' | 'brak' (nie ma jej na tym urządzeniu). Bez klucza —
   * nie wiadomo: każdy błąd odczytu; wtedy nie wolno pisać „nie ma”. O usunięcie pytamy dopiero, gdy wizyty nie ma ani w
   * karcie, ani w koszu, bo sejf rozpoznaje je też po pojedynczych usuniętych zapisach.
   * `opcje.karty` (kartyWizyt) — dawne karty: „Scal pacjentów” zostawia wizytę z Kosza pod kartą, której już nie ma. Nie widać
   * jej w Koszu i nie da się jej przywrócić, więc jest 'usunieta', a nie 'kosz'.
   */
  function stanyWizyt(patientId, visitIds, opcje) {
    var s = opcje && opcje.vault || w.VildaVault;
    var stany = new Map();
    var ids = identyfikatory(visitIds).filter(function (id, i, r) { return r.indexOf(id) === i; });
    if (!s || !patientId || !ids.length) return Promise.resolve(stany);
    var oznacz = function (wizyty, stan) {
      ids.forEach(function (id) { if (!stany.has(id) && wizyty.some(function (x) { return x.visitId === id; })) stany.set(id, stan); });
      return ids.some(function (id) { return !stany.has(id); });
    };
    return Promise.resolve().then(function () { return s.getPatientVisits(patientId); }).then(function (wizyty) {
      return oznacz(wizyty, 'jest') ? s.listTrashedVisits(patientId) : null;
    }).then(function (kosz) {
      if (!kosz || !oznacz(kosz, 'kosz')) return null;
      var karty = [patientId].concat(identyfikatory(opcje && opcje.karty).filter(function (k) { return k !== patientId; }));
      return Promise.all(ids.filter(function (id) { return !stany.has(id); }).map(function (id) {
        return Promise.all(karty.map(function (karta) {
          return Promise.resolve().then(function () { return s.isVisitIdInTrash(karta, id); });
        })).then(function (r) {
          stany.set(id, r.some(Boolean) ? 'usunieta' : 'brak');
        }).catch(function () { /* nie wiadomo */ });
      }));
    }).catch(function () { /* nie wiadomo */ }).then(function () { return stany; });
  }

  // ── Lista leczenia w zapisie wizyty z dziennika (P-OTYLOSC-DO-KARTY, etap 4, PR B) ─────────────
  //
  // Zapis wizyty odświeża jej listę leczenia z dziennika, bo z tej listy sejf liczy listy pacjentów. Niczego, co zna tylko
  // lista, nie usuwa przy tym po cichu:
  //   L1 — dawny punkt i wpis z wizyty, z której powstaje nowa, dołączają bez zmian; tego, co dziennik zna albo wycofał, nie;
  //   L2 — zmiana z DocPro, której dziennik jeszcze nie przyjął, zostaje z listy formularza;
  //   L3 — treść wersji, której notatek tu nie ma, zostaje punktem z listy bez zmian, dopóki nie rozstrzygnie jej dziennik;
  //   L4 — lek z przycisku „Ustaw” zostaje przy tej samej wersji wpisu, także z listy wizyty, z której powstaje nowa, i z formularza.
  // Listą bazową jest zawsze lista najpóźniej zapisanej wizyty.

  // Przełącznik: false przywraca zapis listy sprzed etapu 4 (listaDoZapisu daje wtedy lustro = null, żółtej linii nie ma).
  var LISTA_WIZYTY_Z_DZIENNIKA = true;

  // P-OTYLOSC-DO-KARTY, etap 5: Włączenie, Zakończenie i zmiana leku z Karty (docs/OTYLOSC_ETAP5_USTALENIA.md). Włączone w PR 5d.
  // false: nowa droga jest niedostępna, a Karta działa jak po etapie 4.
  var ZDARZENIA_W_KARCIE = true;

  // P-OTYLOSC-DO-KARTY, etap 6 (DO11 a): unieważnianie wpisów w Karcie. Włączone w PR 6d, gdy wszystkie urządzenia Gabinetu znały
  // już ten zapis: starsza wersja aplikacji pokazuje unieważniony wpis jako usunięty, z przyciskiem „Przywróć”. false: „Edytuj w DocPro →”.
  var UNIEWAZNIANIE_W_KARCIE = true;

  var LISTA_OKNA = 'OBESITY_THERAPY_POINTS';

  function idZRodziny(wpis) {
    return [wpis.entryId].concat((wpis.powtorki || []).map(function (c) { return c.entryId; }));
  }

  /** Czy któryś z wpisów powstał z przeniesienia dawnego punktu o tym identyfikatorze. */
  function zPunktu(id, wpisy) {
    return id != null && wpisy.some(function (wpisId) { return PRZENIESIONY.test(wpisId) && wpisId.replace(/^(?:otylm-[0-9a-z]{7}-)+/, '') === czysteId(id); });
  }

  function zywaWersja(wpis) {
    return wpis.liscie.filter(function (v) { return !v.retracted; }).pop() || null;
  }

  /**
   * Punkty listy z treścią tego wpisu, której nie ma w notatkach (L3), w postaci z listy: brakujące wersje, wersja z listy
   * przy wpisie usuniętym albo znanym tylko z listy, a także wersja różniąca się samym komentarzem lub źródłem pomiaru.
   */
  function trescZListy(wpis, lista) {
    var out = [];
    var dodaj = function (p) { if (p && out.indexOf(p) < 0) out.push(p); };
    (wpis.brakuje || []).concat(wpis.liscie).forEach(function (v) { if (v.zLustra && !v.nieznana && !v.retracted) dodaj(v.punktListy); });
    var rodzina = idZRodziny(wpis), zywe = wpis.liscie.filter(function (v) { return !v.retracted; }).map(trescWersji);
    (lista || []).forEach(function (p) {
      var v = p && typeof p === 'object' ? wersjaZLustra(p) : null;
      if (v && zywe.length && rodzina.indexOf(v.entryId) >= 0 && (wpis.zListy || []).indexOf(v.id) >= 0 && zywe.indexOf(trescWersji(v)) < 0) dodaj(p);
    });
    return out;
  }

  /** Chwila powstania najpóźniejszej wersji wśród punktów listy; null — któryś identyfikator jej nie ma. */
  function chwilaListy(punkty) {
    var chwile = punkty.map(function (p) { var v = wersjaZLustra(p); return v ? w.VildaCykleLeczenia.chwilaZId(v.id) : null; });
    return chwile.length && chwile.every(function (t) { return t != null; }) ? Math.max.apply(null, chwile) : null;
  }

  /**
   * Lista, z której powstanie lista do zapisu: `baza` (najpóźniej zapisana wizyta) i to, czego nie zna ani ona, ani dziennik.
   * `inne.szkic` — lista wizyty, z której powstaje nowa (L1); `inne.formularz` — lista w otwartej wizycie (L2). Punkty są te
   * same, co na listach wejściowych; żadna z nich się nie zmienia.
   */
  function listaWyjsciowa(notatki, baza, inne) {
    var out = (Array.isArray(baza) ? baza : []).slice();
    var idy = function (id) { return function (p) { return id.indexOf(idWpisuZListy(p)) >= 0; }; };
    var dolacz = function (lista, formularz) {
      if (!Array.isArray(lista) || !lista.length) return;
      // L4: przy punkcie bez leku w bazie lek zna czasem tylko wizyta, z której powstaje nowa.
      if (!formularz) out = lekZListy(out, zPrzeniesionymi(zloz(notatki, out), lista).filter(function (p) { return p && p.id != null; }));
      var zrodlo = zloz(notatki, lista), jest = zloz(notatki, out);
      zrodlo.niezmigrowane.forEach(function (m) {
        if (jest.niezmigrowane.some(function (y) { return y.id === m.id; })) return;
        // Punkt bez identyfikatora dostaje go z miejsca na liście, a na dwóch listach stoi w różnych miejscach: poznajemy go po treści.
        var bezId = m.punkt.id == null || /^bez-id-/.test(String(m.punkt.id));
        var tresc = trescPomiaru(daneZPunktuMigawki(m.punkt)), taSama = function (v) { return trescPomiaru(v) === tresc; };
        if (bezId && (jest.niezmigrowane.some(function (y) { return taSama(daneZPunktuMigawki(y.punkt)); }) ||
          zrodlo.wpisy.some(function (x) { return x.wersje.some(taSama); }))) return;
        var razem = zloz(notatki, out.concat([m.punkt])).niezmigrowane; // lista bazowa może mieć już wpis z tego punktu
        if (razem.some(function (y) { return y.punkt === m.punkt; })) out.push(m.punkt);
      });
      zrodlo.wpisy.forEach(function (x) {
        if (x.stan === 'migawka') return;
        var zNotatek = wszystkieWersje(x).some(function (v) { return !v.zLustra; });
        var rodzina = idZRodziny(x), jego = out.filter(idy(rodzina));
        var nowe = trescZListy(x, lista);
        if (!zNotatek && !jego.length) {
          // Baza może mieć ten sam pomiar jeszcze jako dawny punkt: wtedy ją zna i tylko formularz ma tu coś nowszego.
          if (formularz || !out.some(function (p) { return p && typeof p === 'object' && !idWpisuZListy(p) && zPunktu(p.id, rodzina); })) out.push.apply(out, nowe);
          return;
        }
        var stary = jest.wpisy.filter(function (y) { return y.entryId && rodzina.indexOf(y.entryId) >= 0; })[0];
        var nieznane = stary ? trescZListy(stary, out) : [];
        if (!formularz) {
          // Wersja, której numeru dziennik nie zna. Wpisu wycofanego ani dawnej treści znanej wersji nowa wizyta nie przywraca.
          nowe = zNotatek && !nieznane.length && x.liscie.every(function (v) { return !v.retracted; })
            ? x.brakuje.filter(function (v) { return v.id && !v.nieznana; }).map(function (v) { return v.punktListy; }) : [];
        }
        if (!nowe.length) return;
        nowe = lekZListy(nowe, jego);
        // Zwykle formularz ma późniejszą wersję (poprawka w DocPro). Gdy ma wcześniejszą, obie są nieznane i zostają obie.
        var tuT = chwilaListy(nowe), tamT = chwilaListy(nieznane);
        if (tuT != null && tamT != null && tuT < tamT) {
          var tresci = nieznane.map(function (p) { return trescWersji(wersjaZLustra(p)); });
          out = out.concat(nowe.filter(function (p) { return tresci.indexOf(trescWersji(wersjaZLustra(p))) < 0; }));
        } else {
          out = out.filter(function (p) { return jego.indexOf(p) < 0; }).concat(nowe);
        }
      });
      // Punkt o nieznanym rodzaju nie wchodzi do dziennika, więc zna go tylko lista.
      lista.filter(nieznanyRodzaj).forEach(function (p) {
        var ten = function (q) { return p.id != null ? q.id === p.id : JSON.stringify(q) === JSON.stringify(p); };
        if (!out.filter(nieznanyRodzaj).some(ten)) out.push(p);
      });
    };
    dolacz(inne && inne.szkic, false);
    dolacz(inne && inne.formularz, true);
    return out;
  }

  function nieznanyRodzaj(p) {
    return !!p && typeof p === 'object' && !(typeof p.type === 'string' && Object.prototype.hasOwnProperty.call(TYPY, p.type));
  }

  /** L4: lek z „Ustaw” jest tylko na liście. Zostaje przy tej samej wersji wpisu, gdy nie ma w niej ani leku, ani substancji — jak Dzlek w monitorze. */
  function lekZListy(punkty, lista) {
    var wersja = function (p) { return p.id + ' ' + (p.dziennik && p.dziennik.versionId || ''); };
    var leki = Object.create(null);
    (lista || []).forEach(function (p) { if (p && (p.drug || p.substance)) leki[wersja(p)] = p; });
    return punkty.map(function (p) {
      var z = !p.drug && !p.substance && leki[wersja(p)];
      return z ? Object.assign({}, p, { drug: z.drug || '', substance: z.substance || '' }) : p;
    });
  }

  /** Dawne punkty listy z lekiem, które przeniesiono do dziennika bez leku i których nikt tam nie zmienił → pod numerem wpisu (L4). */
  function lekiPrzeniesionych(stan, lista) {
    var out = [];
    (lista || []).forEach(function (p, i) {
      if (!p || typeof p !== 'object' || !(p.drug || p.substance) || wersjaZLustra(p)) return;
      stan.wpisy.forEach(function (x) {
        var v = x.punkt && x.entryId ? zywaWersja(x) : null;
        if (v && v.op === 'migracja' && v.legacyPointId === idPunktuMigawki(p, i)) out.push(Object.assign({}, p, { id: x.punkt.id, dziennik: { versionId: v.id } }));
      });
    });
    return out;
  }

  /** Lista jako źródło leku (L4): także jej dawne punkty, które dziennik zna już pod numerem wpisu. */
  function zPrzeniesionymi(stan, lista) {
    return (lista || []).concat(lekiPrzeniesionych(stan, lista));
  }

  /**
   * Lista leczenia do zapisu wizyty: projekcja dziennika z regułami L3 i L4 i punktami o nieznanym rodzaju. `lista` — wynik
   * listaWyjsciowa, z której złożono `stan`. null — pacjent bez dziennika (lista zostaje, jaka jest); [] jest poprawnym
   * wynikiem: wszystkie wpisy wycofano. Złożona ponownie daje to samo.
   */
  function lustro(stan, lista, formularz) {
    if (!stan || !stan.maDziennik) return null;
    var przestaw = false, out = [];
    stan.punkty.forEach(function (p) {
      var x = stan.wpisy.filter(function (y) { return y.punkt === p; })[0];
      var zListy = x && x.entryId ? trescZListy(x, lista) : [];
      // Jedyna wersja znana tylko z listy jest już w projekcji, z informacją o pozostałych wersjach.
      if (!zListy.length || (zListy.length === 1 && zywaWersja(x).punktListy === zListy[0])) { out.push(p); return; }
      if (zListy.some(function (q) { return q.dateISO !== p.dateISO || q.type !== p.type; })) przestaw = true;
      out.push.apply(out, zListy);
    });
    // Dawne punkty formularza dziennik mógł przyjąć już po „Ustaw”, bez leku (np. przy pierwszym wpisie dodanym w Karcie).
    out = lekZListy(lekZListy(out, zPrzeniesionymi(stan, lista)), zPrzeniesionymi(stan, formularz));
    if (przestaw) out = w.VildaCykleLeczenia.ulozListe(out, null);
    return out.concat((lista || []).filter(nieznanyRodzaj)).map(kopia);
  }

  /** Lek punktu tak, jak rozpoznają go listy pacjentów w sejfie (drugKey), z tym samym zapasem bez modułu kryteriów. */
  function lekListPacjentow(lek, sub) {
    try {
      var K = w.ObesityResponseCriteria;
      if (K && typeof K.resolveDrug === 'function') {
        var r = K.resolveDrug(lek, sub);
        if (r && r.drugKey) return r.drugKey;
        if (r === null) return '';
      }
    } catch (_e) { /* niżej zapas */ }
    var t = (lek + ' ' + sub).toLowerCase();
    return /wegovy|semaglutyd|semaglutide/.test(t) ? 'wegovy' : /saxenda|liraglutyd|liraglutide/.test(t) ? 'saxenda'
      : /mysimba|naltrekson|naltrexone|bupropion/.test(t) ? 'mysimba' : /mounjaro|tirzepatyd|tirzepatide/.test(t) ? 'mounjaro' : '';
  }

  /**
   * Fakty, z których sejf liczy listy pacjentów „Leczenie otyłości” i „Lek”: czy leczenie jest, jakie leki kiedykolwiek
   * i — gdy ostatni punkt nie jest Zakończeniem — jaki lek teraz. Równe fakty dają te same listy, choć punkty są inne.
   */
  function faktyList(punkty) {
    var bezZnakow = function (t) {
      return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/\s+/g, ' ').trim();
    };
    var zbior = function (l) { return l.filter(function (t, i) { return t && l.indexOf(t) === i; }).sort(); };
    var fakty = w.VildaCykleLeczenia.uporzadkuj(punkty).punkty.map(function (p) {
      var lek = typeof p.drug === 'string' ? p.drug : '', sub = typeof p.substance === 'string' ? p.substance : '';
      return { koniec: p.type === 'end', lek: lekListPacjentow(lek, sub), teksty: [bezZnakow(lek), bezZnakow(sub)] };
    });
    var ostatni = fakty[fakty.length - 1];
    return JSON.stringify({
      jest: fakty.length > 0,
      leki: zbior(fakty.map(function (f) { return f.lek; })),
      teksty: zbior(fakty.reduce(function (r, f) { return r.concat(f.teksty); }, [])),
      teraz: ostatni && !ostatni.koniec ? [ostatni.lek].concat(ostatni.teksty) : null
    });
  }

  function zgodneListy(a, b) {
    return faktyList(a) === faktyList(b);
  }

  /**
   * Świeży odczyt do zapisu wizyty i do żółtej linii: { najnowsza: { snapshotId, visitId, rev, savedAtISO } | null, stan,
   * lustro: lista | null, zapisane: lista najpóźniej zapisanej wizyty }. Opcje: vault, isCurrent, szkic i formularz
   * (listaWyjsciowa). Błąd odczytu i zmiana pacjenta w trakcie (`kod` 'nieaktualne') odrzucają obietnicę: nieodczytany zapis
   * nie może udawać pustej listy. Po przeniesieniu jedynej wizyty do Kosza zostaje zapis z samą tożsamością — to nie wizyta.
   */
  function listaDoZapisu(patientId, opcje) {
    var o = opcje || {};
    var s = sejf(o.vault);
    var sprawdz = function () {
      if (!o.isCurrent || o.isCurrent()) return;
      var blad = new Error('Zmienił się pacjent albo wizyta — listy leczenia nie odczytano.');
      blad.kod = 'nieaktualne';
      throw blad;
    };
    return Promise.resolve().then(function () {
      if (!s || !patientId || typeof s.getNewestSnapshot !== 'function') throw new Error('Nie można odczytać dziennika leczenia.');
      return s.getNewestSnapshot(patientId);
    }).then(function (snap) {
      sprawdz();
      if (snap && !snap.payload) throw new Error('Nie można odczytać ostatniego zapisu wizyty.');
      return Promise.resolve(s.listPatientNotesForPatient(patientId)).then(function (notatki) {
        sprawdz();
        if (!Array.isArray(notatki)) throw new Error('Nie można odczytać dziennika leczenia.');
        var wizyta = snap && snap.payload._visitPatientIdentityOnly !== true ? snap : null;
        var zapisane = wizyta && Array.isArray(wizyta.payload.obesityTherapyPoints) ? wizyta.payload.obesityTherapyPoints : [];
        var lista = listaWyjsciowa(notatki, zapisane, { szkic: o.szkic, formularz: o.formularz });
        var stan = zloz(notatki, lista);
        return {
          najnowsza: wizyta && {
            snapshotId: wizyta.snapshotId, visitId: wizyta.payload.visit && wizyta.payload.visit.visitId || null,
            rev: wizyta.rev, savedAtISO: wizyta.savedAtISO
          },
          stan: stan,
          lustro: LISTA_WIZYTY_Z_DZIENNIKA ? lustro(stan, lista, o.formularz) : null,
          zapisane: zapisane
        };
      });
    });
  }

  /**
   * Które z tych wpisów zna lista zapisanej wizyty (`zapisane` z listaDoZapisu, `stan` z tego samego odczytu). Wpis usunięty
   * w międzyczasie liczy się jak obecny: na liście ma go nie być. Wpis dołączony do innego stoi na liście pod jego numerem.
   */
  function wpisyNaLiscie(stan, zapisane, entryIds) {
    var jest = (zapisane || []).map(idWpisuZListy);
    return entryIds.filter(function (id) {
      var x = wpisPoId(stan, id);
      return !!x && (!x.punkt || idZRodziny(x).some(function (y) { return jest.indexOf(y) >= 0; }));
    });
  }

  /**
   * Czy listy pacjentów znają już zapisane kroki [{ rodzaj, entryId, wersjaId }] (z planZmian). `zapisane`, `lustro` i `stan` z
   * jednego listaDoZapisu. Sam numer wpisu nie wystarcza: po poprawce i usunięciu stoi też na starej liście. Dlatego muszą się
   * zgadzać fakty list pacjentów (to samo porównanie co w żółtej linii) i każdy wpis: usuniętego na liście nie ma, a przy żywym stoi
   * nasza wersja albo ta, którą dziennik pokazuje teraz. `lustro` null — lista z dziennika jest wyłączona.
   */
  function zmianyNaLiscie(stan, zapisane, lustro, kroki) {
    if (lustro != null && !zgodneListy(zapisane, lustro)) return false;
    return kroki.every(function (krok) {
      if (lustro == null && krok.rodzaj === 'dodaj') return wpisyNaLiscie(stan, zapisane, [krok.entryId]).length === 1;
      var x = wpisPoId(stan, krok.entryId), rodzina = x && idZRodziny(x);
      var naLiscie = !x ? [] : (zapisane || []).filter(function (p) { return rodzina.indexOf(idWpisuZListy(p)) >= 0; });
      if (!x || !x.punkt) return !!x && !naLiscie.length;
      return naLiscie.some(function (p) {
        var d = p.dziennik || {};
        return d.versionId === krok.wersjaId || d.versionId === x.punkt.dziennik.versionId || identyfikatory(d.inne).indexOf(krok.wersjaId) >= 0;
      });
    });
  }

  // Zegar innego urządzenia może się spieszyć: nowa wizyta byłaby wtedy starsza od zapisanej i nie zmieniłaby list.
  function nowaBedzieOstatnia(najnowsza, teraz) {
    var t = teraz == null ? Date.now() : teraz instanceof Date ? teraz.getTime() : typeof teraz === 'string' ? Date.parse(teraz) : teraz;
    return !(Date.parse(najnowsza.savedAtISO || '') >= t);
  }

  /** Czy zapis otwartej wizyty { mode, snapshotId } zmieni listy pacjentów: edycja najpóźniej zapisanej albo nowa wizyta. */
  function wlasciwa(otwarta, najnowsza, teraz) {
    if (!otwarta || !otwarta.mode || otwarta.mode === 'browse') return false;
    if (!najnowsza) return true;
    if (otwarta.snapshotId) return otwarta.snapshotId === najnowsza.snapshotId;
    return otwarta.mode === 'new' && nowaBedzieOstatnia(najnowsza, teraz);
  }

  /**
   * Żółta linia o nieaktualnych listach pacjentów: { kod: 'a'|'b'|'c'|'d', tekst } albo null. Teksty z makiety przyjętej
   * 2026-12-28. `dane`: fakty { zapisane, lustro } — wyniki faktyList (lustro null, gdy listaDoZapisu nie dała listy);
   * najnowsza { snapshotId, savedAtISO, data } — data wizyty RRRR-MM-DD albo null, gdy nie jest pewna; taSamaData — inna wizyta
   * ma tę samą datę; otwarta { mode, snapshotId } albo null; wKoszu — jest wizyta w Koszu; teraz.
   */
  function trescLinii(dane) {
    var f = dane && dane.fakty;
    if (!f || f.lustro == null || f.zapisane == null || f.lustro === f.zapisane) return null;
    var otwarta = dane.otwarta && dane.otwarta.mode && dane.otwarta.mode !== 'browse' ? dane.otwarta : null;
    var najnowsza = dane.najnowsza || null;
    if (wlasciwa(otwarta, najnowsza, dane.teraz)) return { kod: 'a', tekst: 'Listy pacjentów zobaczą zmianę po zapisie tej wizyty.' };
    if (!najnowsza) {
      return { kod: 'd', tekst: 'Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty' +
        (dane.wKoszu ? ' albo przywróceniu wizyty z kosza.' : '.') };
    }
    var z = new Date(najnowsza.savedAtISO || ''), znana = isFinite(z.getTime());
    var godzina = znana ? dwieCyfry(z.getHours()) + ':' + dwieCyfry(z.getMinutes()) : '';
    var data = dataPL(najnowsza.data);
    var ktora = data ? 'wizyty z ' + data + (dane.taSamaData && znana ? ', zapisanej o ' + godzina : '')
      : znana ? 'wizyty zapisanej ' + dwieCyfry(z.getDate()) + '.' + dwieCyfry(z.getMonth() + 1) + '.' + z.getFullYear() + ' o ' + godzina
        : 'ostatnio zapisanej wizyty';
    var koniec = ktora + (nowaBedzieOstatnia(najnowsza, dane.teraz) ? ' albo nowej wizyty.' : '.');
    return otwarta ? { kod: 'b', tekst: 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis ' + koniec }
      : { kod: 'c', tekst: 'Listy pacjentów zobaczą zmianę po zapisie ' + koniec };
  }

  /**
   * Podmienia listę leczenia w otwartej wizycie: w oknie i w module zapisu naraz, także na pustą. Sama lista okna nie
   * wystarcza, bo pustą dopełniłby przy zapisie moduł. Niczego nie ogłasza — wskaźnik zapisu widzi zmianę listy sam.
   */
  function ustawListe(okno, lista) {
    if (!okno || !Array.isArray(lista)) return false;
    var P = okno.VildaPersistence;
    if (!P || typeof P.writeModuleJSON !== 'function') return false;
    okno.obesityTherapyPoints = kopia(lista);
    return P.writeModuleJSON(LISTA_OKNA, okno.obesityTherapyPoints, { force: true }) !== false;
  }

  // ── Dziennik pacjenta wczytanego na stronie (P-TRAJEKTORIA-DZIENNIK) ──────────────
  //
  // Decyzja właściciela 2026-11-19: „trajektoria i karta zbiorcza z dziennika”. Karta porównania z poprzednim
  // pomiarem na Start i w Klirensie (vilda_summary_cards.js) buduje kontekst kliniczny (kursy leczenia otyłości dla
  // werdyktu trajektorii) z window.obesityTherapyPoints — na Start to punkty z zapisu wizyty (applyLoadedData), bo
  // monitora tam nie ma. Tu trzymamy projekcję dziennika pacjenta karty (sessionStorage vildaCurrentPatientId, jak
  // bramka karty porównania), odczytaną po wczytaniu pacjenta i po zapisie wpisu. window.obesityTherapyPoints się
  // NIE zmienia (to stan formularza wizyty i jej „Zapisz dane”). Bez wpisów w dzienniku punktyWczytanego() daje null —
  // konsumenci zostają przy dotychczasowym źródle. Po zmianie punktów: vilda:therapy-points-changed
  // {source:'obesity-dziennik'} (ten sam sygnał, którym monitory odświeżają kartę porównania; ten moduł go nie słucha).
  var wczytany = { pid: null, punkty: null, odcisk: '', bilet: 0 };

  function pacjentKarty() {
    var pid;
    try { pid = (w.sessionStorage && w.sessionStorage.getItem('vildaCurrentPatientId')) || w._vildaCurrentPatientId || null; } catch (_e) { pid = w._vildaCurrentPatientId || null; }
    return typeof pid === 'string' && pid && pid.indexOf('__vilda') !== 0 ? pid : null;
  }

  function odswiezWczytanego() {
    var bilet = ++wczytany.bilet;
    var pid = pacjentKarty();
    var v = w.VildaVault;
    if (!pid || !sejf(v) || typeof v.getPatient !== 'function' || (typeof v.isUnlocked === 'function' && !v.isUnlocked())) {
      wczytany.pid = null; wczytany.punkty = null; wczytany.odcisk = '';
      return Promise.resolve(null);
    }
    return Promise.resolve(v.getPatient(pid)).then(function (pac) {
      var snap = pac && pac.snapshots && pac.snapshots[0];
      var migawka = snap && snap.payload && Array.isArray(snap.payload.obesityTherapyPoints) ? snap.payload.obesityTherapyPoints : [];
      return wczytaj(pid, migawka, { vault: v });
    }).then(function (stan) {
      if (bilet !== wczytany.bilet || pacjentKarty() !== pid) return null;
      var punkty = stan.maDziennik ? stan.punkty : null;
      var odcisk;
      try { odcisk = punkty ? JSON.stringify(punkty) : ''; } catch (_e) { odcisk = String(Math.random()); }
      var byly = wczytany.pid === pid && !!wczytany.punkty;
      var zmiana = wczytany.pid !== pid || wczytany.odcisk !== odcisk;
      wczytany.pid = pid; wczytany.punkty = punkty; wczytany.odcisk = odcisk;
      // Sygnał tylko wtedy, gdy dziennik jest albo był: pacjent bez wpisów nie wywołuje drugiego odczytu karty.
      if (zmiana && (punkty || byly) && w.document && typeof w.CustomEvent === 'function') {
        try { w.document.dispatchEvent(new w.CustomEvent('vilda:therapy-points-changed', { detail: { source: 'obesity-dziennik' } })); } catch (_e) { /* bez zdarzeń */ }
      }
      return stan;
    }).catch(function () { return null; });
  }

  /** Punkty projekcji dziennika pacjenta karty (format monitora) albo null — bez wpisów w dzienniku, bez sejfu,
   *  przed pierwszym odczytem albo gdy pacjent karty jest inny niż odczytany. */
  function punktyWczytanego() {
    var v = w.VildaVault;
    if (v && typeof v.isUnlocked === 'function' && !v.isUnlocked()) return null;
    var pid = pacjentKarty();
    return pid && wczytany.pid === pid && wczytany.punkty ? wczytany.punkty : null;
  }

  // ── Pomiary z dziennika w całej aplikacji (P-OTYLOSC-STRONA, temat D; makieta zaakceptowana 2026-11-20) ────────
  /**
   * Pomiary z dziennika pacjenta wczytanego na stronie (punktyWczytanego) do dopisania przy pomiarach `osCzasu`
   * (wizyty i bieżący pomiar formularza) — dla siatki i podsumowania „Podsumowanie wyników”, „Poprzednich pomiarów”
   * obliczeń wzrostowych, analizy trajektorii, PDF siatek i karty „Porównanie z poprzednim pomiarem”. Te same reguły
   * co w Karcie pacjenta (pomiaryDoSiatek: wizyta wygrywa w tym samym miesiącu). Opcje:
   *  • patientId — pacjent, którego dane pokazuje konsument; inny niż odczytany dziennik → [];
   *  • doWiekuMies — bez pomiarów po tym wieku (odtworzenie dawnej wizyty nie bierze danych z późniejszego okresu).
   * Bez dziennika, bez sejfu albo przy innym pacjencie — [] (konsument zostaje przy samych wizytach).
   */
  function pomiaryStrony(osCzasu, opcje) {
    var o = opcje || {};
    var punkty = punktyWczytanego();
    if (!punkty || !punkty.length) return [];
    if (o.patientId && o.patientId !== wczytany.pid) return [];
    var lista = pomiaryDoSiatek(osCzasu, punkty);
    var doWieku = o.doWiekuMies == null ? NaN : Number(o.doWiekuMies);
    return isFinite(doWieku) ? lista.filter(function (p) { return p.ageMonths <= doWieku + 1e-9; }) : lista;
  }

  /**
   * Masy od pacjenta w odcinku między dwoma pomiarami (karta „Porównanie z poprzednim pomiarem”): wpisy dziennika
   * pacjenta strony z masą od pacjenta, odMies < wiek ≤ doMies, rosnąco. `osCzasu` — pomiary wizyt (wizyta wygrywa
   * w tym samym miesiącu). Liczy się tylko do pokazania; zmiana w tabeli zostaje liczona między wizytami.
   */
  function pomiaryOdcinka(osCzasu, odMies, doMies, opcje) {
    var od = Number(odMies), dok = Number(doMies);
    if (!isFinite(od) || !isFinite(dok) || dok <= od) return [];
    return pomiaryStrony(osCzasu, opcje).filter(function (p) {
      return p.zrodloMasy === 'pacjent' && Number(p.weight) > 0 && p.ageMonths > od + 1e-9 && p.ageMonths <= dok + 1e-9;
    });
  }

  /** „od pacjenta 12.11.2026: 74,6 kg” (bez daty — „od pacjenta: 74,6 kg”). */
  function opisMasyOdPacjenta(p) {
    var d = dataPL(p && p.dateISO);
    return 'od pacjenta' + (d ? ' ' + d : '') + ': ' + liczbaPL(p && p.weight, 1) + ' kg';
  }

  /** „w odcinku 1 pomiar od pacjenta”, „2 pomiary”, „5 pomiarów”. */
  function opisOdcinka(n) {
    var d = n % 10, s = n % 100;
    var slowo = n === 1 ? 'pomiar' : d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? 'pomiary' : 'pomiarów';
    return 'w odcinku ' + n + ' ' + slowo + ' od pacjenta';
  }

  /**
   * PDF „Generuj siatkę OLAF” (buildCentilePageCanvas, temat D; makieta 2026-11-20): pomiary z dziennika pacjenta
   * strony na siatce wzrostu i masy — masa (wzrost) od pacjenta pustym rombem, wpis z gabinetu poza wizytą czarną
   * kropką jak wizyta, bez linii przebiegu. Pod siatkami legenda „● dane z gabinetu  ◇ dane od pacjenta” (tylko gdy
   * jest romb). Ramka podsumowania na siatce — bez zmian. `g` — geometria strony:
   * { minX, maxX, height|weight: {px, py, pw, ph, minY, maxY}, legend: {x, y}, current: {ageMonths, weight, height},
   *   measurements }. Zwraca liczbę narysowanych rombów.
   */
  function rysujPdf(ctx, g) {
    if (!ctx || !g) return 0;
    var hist = Array.isArray(g.measurements) ? g.measurements : [];
    var cur = g.current || {};
    var cam = Number(cur.ageMonths);
    var os = hist.concat(isFinite(cam) ? [{ ageMonths: cam, weight: cur.weight, height: cur.height }] : []);
    var pozniej = isFinite(cam) && hist.some(function (m) {
      var am = Number(m && m.ageMonths);
      if (!isFinite(am) && m && isFinite(Number(m.ageYears))) am = Number(m.ageYears) * 12;
      return isFinite(am) && am > cam + 1e-9;
    });
    var lista = pomiaryStrony(os, { doWiekuMies: pozniej ? cam : null });
    if (!lista.length) return 0;
    var romby = 0;
    ['height', 'weight'].forEach(function (met) {
      var p = g[met];
      if (!p || !(g.maxX > g.minX) || !(p.maxY > p.minY)) return;
      lista.forEach(function (x) {
        var zr = zrodloMetryki(x, met);
        var v = Number(x[met]);
        if (!zr || x.ageMonths < g.minX || x.ageMonths > g.maxX || v < p.minY || v > p.maxY) return;
        var px = p.px + (x.ageMonths - g.minX) * p.pw / (g.maxX - g.minX);
        var py = p.py + p.ph - (v - p.minY) * p.ph / (p.maxY - p.minY);
        ctx.save();
        ctx.beginPath();
        if (zr === 'pacjent') {
          var r = 14;
          ctx.moveTo(px, py - r); ctx.lineTo(px + r, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r, py); ctx.closePath();
          ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.lineWidth = 4; ctx.strokeStyle = '#000000'; ctx.stroke();
          romby++;
        } else {
          ctx.arc(px, py, 8, 0, 2 * Math.PI);
          ctx.fillStyle = '#000000'; ctx.fill();
        }
        ctx.restore();
      });
    });
    if (romby && g.legend) rysujLegendePdf(ctx, g.legend.x, g.legend.y);
    return romby;
  }

  /** Legenda PDF wyśrodkowana w punkcie (x, y): „● dane z gabinetu   ◇ dane od pacjenta”. */
  function rysujLegendePdf(ctx, x, y) {
    if (!ctx || !isFinite(x) || !isFinite(y)) return;
    ctx.save();
    ctx.font = '30px sans-serif';
    ctx.fillStyle = '#333333';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    var t1 = 'dane z gabinetu', t2 = 'dane od pacjenta';
    var w1 = ctx.measureText(t1).width, w2 = ctx.measureText(t2).width;
    var calosc = 16 + 14 + w1 + 60 + 28 + 14 + w2;
    var x0 = x - calosc / 2;
    ctx.beginPath(); ctx.arc(x0 + 8, y, 8, 0, 2 * Math.PI); ctx.fillStyle = '#000000'; ctx.fill();
    ctx.fillStyle = '#333333'; ctx.fillText(t1, x0 + 30, y);
    var xr = x0 + 30 + w1 + 60 + 14;
    ctx.beginPath(); ctx.moveTo(xr, y - 12); ctx.lineTo(xr + 12, y); ctx.lineTo(xr, y + 12); ctx.lineTo(xr - 12, y); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000000'; ctx.stroke();
    ctx.fillStyle = '#333333'; ctx.fillText(t2, xr + 28, y);
    ctx.restore();
  }

  /** Źródło wartości pomiaru dla metryki: 'pacjent' albo 'gabinet' (bez wartości — null). */
  function zrodloMetryki(p, metryka) {
    if (!p) return null;
    if (metryka === 'height') return Number(p.height) > 0 ? (p.zrodloWzrostu === 'pacjent' ? 'pacjent' : 'gabinet') : null;
    if (metryka === 'weight') return Number(p.weight) > 0 ? (p.zrodloMasy === 'pacjent' ? 'pacjent' : 'gabinet') : null;
    return null;
  }

  if (w.document && typeof w.document.addEventListener === 'function' && typeof w.setTimeout === 'function') {
    try {
      // Wczytanie pacjenta i wpisy z innego urządzenia (synchronizacja) — odczyt od nowa; czyszczenie stanu,
      // blokada i wylogowanie — pamięć pusta.
      var wyczysc = function () { wczytany.bilet++; wczytany.pid = null; wczytany.punkty = null; wczytany.odcisk = ''; };
      ['vilda:patient-loaded', 'vilda:sync-merged'].forEach(function (n) {
        w.document.addEventListener(n, function () { w.setTimeout(odswiezWczytanego, 300); });
      });
      w.document.addEventListener('vilda:user-state-cleared', wyczysc);
      if (typeof w.addEventListener === 'function') w.addEventListener('vilda:user-state-cleared', wyczysc);
      // Zmiana sesji (blokada, wylogowanie, inne konto, odblokowanie) — pamięć pusta i odczyt od nowa; przy
      // zablokowanym sejfie odczyt nic nie daje.
      w.document.addEventListener('vilda:session-changed', function () { wyczysc(); w.setTimeout(odswiezWczytanego, 300); });
      w.setTimeout(odswiezWczytanego, 1200);
    } catch (_e) { /* bez dokumentu */ }
  }

  w.VildaDziennikOtylosci = Object.freeze({
    VERSION: VERSION,
    KATEGORIA: KATEGORIA,
    TYPY: TYPY,
    normalizuj: normalizuj,
    zakoduj: zakoduj,
    odkoduj: odkoduj,
    jestWpisem: jestWpisem,
    odPacjenta: odPacjenta,
    wizytaWpisu: wizytaWpisu,
    wpisyWizyty: wpisyWizyty,
    pomiarWizytyWpisu: pomiarWizytyWpisu,
    wpisyZPomiaremWizyty: wpisyZPomiaremWizyty,
    wpisZPomiaremWizyty: wpisZPomiaremWizyty,
    wpisDoPodpowiedzi: wpisDoPodpowiedzi,
    tylkoDoOdczytu: tylkoDoOdczytu,
    kartyWizyt: kartyWizyt,
    pozycjeWizyty: pozycjeWizyty,
    czynnosciWizyty: czynnosciWizyty,
    PRZYCZYNY: PRZYCZYNY,
    przyczynaZapisu: przyczynaZapisu,
    opisPrzyczyny: opisPrzyczyny,
    stanyWizyt: stanyWizyt,
    LISTA_WIZYTY_Z_DZIENNIKA: LISTA_WIZYTY_Z_DZIENNIKA,
    ZDARZENIA_W_KARCIE: ZDARZENIA_W_KARCIE,
    UNIEWAZNIANIE_W_KARCIE: UNIEWAZNIANIE_W_KARCIE,
    listaWyjsciowa: listaWyjsciowa,
    lekZListy: lekZListy,
    lustro: lustro,
    faktyList: faktyList,
    zgodneListy: zgodneListy,
    listaDoZapisu: listaDoZapisu,
    wpisyNaLiscie: wpisyNaLiscie,
    zmianyNaLiscie: zmianyNaLiscie,
    poprawkaObowiazuje: poprawkaObowiazuje,
    wlasciwa: wlasciwa,
    trescLinii: trescLinii,
    ustawListe: ustawListe,
    zloz: zloz,
    wpisPoId: wpisPoId,
    wskazanyWpis: wskazanyWpis,
    wpisPunktu: wpisPunktu,
    nowyId: nowyId,
    zInnaWersja: zInnaWersja,
    planMigracji: planMigracji,
    planNowego: planNowego,
    planZdarzenia: planZdarzenia,
    sprawdzZdarzenie: sprawdzZdarzenie,
    planPoprawki: planPoprawki,
    planUsuniecia: planUsuniecia,
    planUniewaznienia: planUniewaznienia,
    planZmian: planZmian,
    sprawdzZmiany: sprawdzZmiany,
    skutekZmian: skutekZmian,
    wplywNaPrzebieg: wplywNaPrzebieg,
    widzianeWersje: widzianeWersje,
    odmowaKroku: odmowaKroku,
    maWersje: maWersje,
    zmianaLeku: zmianaLeku,
    pytaniaPoprawki: pytaniaPoprawki,
    problemyZapisu: problemyZapisu,
    porzadekZapisu: porzadekZapisu,
    zapisUporzadkowany: zapisUporzadkowany,
    pytanieOPowtorke: pytanieOPowtorke,
    planPrzywrocenia: planPrzywrocenia,
    planRozstrzygniecia: planRozstrzygniecia,
    planDzialania: planDzialania,
    duplikat: duplikat,
    zmianaPrzebiegu: zmianaPrzebiegu,
    kontynuacjaPozaWizyta: kontynuacjaPozaWizyta,
    POWODY_DOCPRO: POWODY_DOCPRO,
    wiekNaDzien: wiekNaDzien,
    wiekDoWpisu: wiekDoWpisu,
    maWiek: maWiek,
    opisDanych: opisDanych,
    roznice: roznice,
    doWyboru: doWyboru,
    dataPL: dataPL,
    liczbaPL: liczbaPL,
    liczbaZRoznica: liczbaZRoznica,
    dawkaPL: dawkaPL,
    podpowiedziDawek: podpowiedziDawek,
    pomiaryDoSiatek: pomiaryDoSiatek,
    REGULA_BMI_Z_OSTATNIEGO_WZROSTU: REGULA_BMI_Z_OSTATNIEGO_WZROSTU,
    trybBmiZOstatniegoWzrostu: trybBmiZOstatniegoWzrostu,
    pomiarBiezacy: pomiarBiezacy,
    zrodloPomiaru: zrodloPomiaru,
    pomiarStatusu: pomiarStatusu,
    dzisISO: dzisISO,
    wczytaj: wczytaj,
    zapisz: zapisz,
    punktyWczytanego: punktyWczytanego,
    odswiezWczytanego: odswiezWczytanego,
    pomiaryStrony: pomiaryStrony,
    pomiaryOdcinka: pomiaryOdcinka,
    rysujPdf: rysujPdf,
    rysujLegendePdf: rysujLegendePdf,
    opisMasyOdPacjenta: opisMasyOdPacjenta,
    opisOdcinka: opisOdcinka,
    zrodloMetryki: zrodloMetryki
  });
}(typeof window !== 'undefined' ? window : this));

/*
 * „Wpisy leczenia” w Karcie pacjenta (window.VildaDziennikOtylosciUI).
 *
 * P-OTYLOSC-DZIENNIK, etap 4 projektu „Leczenie otyłości — wpisy poza wizytą” (decyzje właściciela
 * 2026-11-17/18, makieta zaakceptowana 2026-11-18 z etykietą źródła „Pacjent”). Sekcja w Karcie
 * pacjenta: lista wpisów dziennika (VildaDziennikOtylosci wyżej) ze źródłem masy i wzrostu, okno
 * „+ Kontynuacja” (bez wczytywania pacjenta), poprawka, usunięcie z „Cofnij”, wybór wersji przy
 * konflikcie. Reguły cykli (R1–R9) sprawdza VildaCykleLeczenia na liście z dziennika; okno oceny
 * i potrzebę wzrostu podpowiada ObesityResponseCriteria.punktOceny. Moduł nie zapisuje niczego
 * poza notatkami dziennika i nie dotyka zapisu wizyty.
 *
 * Wejście: sekcja({ patientId, stan, urodzenieISO, onZmiana }) — stan z VildaDziennikOtylosci.zloz;
 * onZmiana() wołane po każdym udanym zapisie (Karta przelicza wtedy kafelki i ocenę).
 *
 * P-KARTA-LECZENIE, etap 2 (makieta hybrydy zaakceptowana 2026-11-19): opcja uklad: 'karta' — sekcja w karcie
 * leczenia otyłości (zakładka „Leczenie” Karty, widok „Wpisy”). Bez nagłówka: tytuł i „+ Kontynuacja” stoją
 * w nagłówku karty. Akcje nagłówka (ten sam przycisk „+ Kontynuacja” z tą samą obsługą; bez aktywnego cyklu także
 * „Włączenie w DocPro →” i wyjaśnienie), komunikat tego przycisku i liczbę wpisów (jak „Pokaż wszystkie wpisy (N)”)
 * sekcja oddaje w opcji wyjscie: { akcje, komunikat, liczba, pasek }. Objaśnienia sekcji (wstęp i podpowiedzi) stoją pod
 * łączem rozwijanym „Jak działa dziennik leczenia ⌄”. Wpisy, przyciski i komunikaty — bez zmian. Bez opcji uklad
 * sekcja ma własny nagłówek i komunikat o dwóch wersjach nad listą.
 *
 * P-OTYLOSC-PORZADEK (makieta K1–K3 zaakceptowana 2026-12-22): `pasek` — zdanie „Wpis z … ma dwie różne wersje: … i …”
 * z „Wybierz wersję” dla nagłówka karty, żeby było je widać w każdym widoku. Przy wpisie: dopisek o wersji, której nie ma
 * na tym urządzeniu (`brakuje`), i o możliwej powtórce (`powtarza`); na dole „Połączone powtórki (N) ▾” — co aplikacja
 * liczy raz. Opcja ocenaPoWpisie(wpis): czy po zapisaniu wpisu ocena wg ChPL policzy się sama (rozstrzyga Karta).
 *
 * P-OTYLOSC-WPISY-WIDOK (makieta przyjęta 2026-12-29): lista wpisów to tabela w blokach cykli, jeden wpis w jednej linii (na
 * telefonie w dwóch). Zawsze widać datę, dawkę, masę i zmianę masy od Włączenia, u dziecka BMI-SDS. Wzrost, BMI, zmiana od
 * poprzedniego wpisu, źródło, cały komentarz oraz „Popraw”, „Usuń” i „Edytuj w DocPro →” są po dotknięciu wiersza; otwarty jest
 * jeden wpis. Procenty, BMI, BMI-SDS i wiek liczy VildaOtyloscWpisy.tabela (vilda_otylosc_wpisy.js; opcje plec, siatka i populacja). Tu
 * powstaje tylko zmiana masy w kg: z mas zaokrąglonych do 0,1 kg, czyli z tych w wierszach (zmianaKg).
 */
(function (w) {
  'use strict';

  var VERSION = '3';
  var POKAZ_NA_START = 5;
  var rozwiniete = {};
  var cykleRozwiniete = {}; // „pacjent:numer cyklu” → true (lekarz otworzył) albo tekst: jakie ważne wpisy cykl miał, gdy go zamknął
  var ostatnioZapisany = {}; // pacjent → identyfikator wpisu zapisanego tu ostatnio: ma być widoczny po zapisie
  var otwartyWpis = {}; // pacjent → identyfikator otwartego wpisu
  var licznikTabel = 0;
  var usunieteRozwiniete = {};
  var powtorkiRozwiniete = {};
  var jakRozwiniete = {};
  var ostatnieUsuniecie = {};
  var stanyWizytPacjenta = {}; // ostatni odczyt — kolejne rysowanie od razu ma znaki
  var ZNAKI_WIZYTY = Object.freeze({ kosz: 'wizyta w koszu', usunieta: 'wizyta usunięta', brak: 'wizyty nie ma na tym urządzeniu' });

  function Dz() { return w.VildaDziennikOtylosci; }
  function Cy() { var c = w.VildaCykleLeczenia; return c && typeof c.sprawdz === 'function' ? c : null; }
  function Kr() { var k = w.ObesityResponseCriteria; return k && typeof k.getCriterion === 'function' ? k : null; }
  function Wi() { return w.VildaOtyloscKartaUI || null; } // karta a otwarta wizyta (vilda_otylosc_karta_ui.js)
  function doc() { return w.document; }

  // Optional Home owner: native clinical rules and the journal writer stay
  // unchanged. A retained UI action may never borrow a replacement card.
  function aktualny(ctx) {
    if (ctx.homeContext == null) return true;
    try { return ctx.homeContext.actorLifetimeVersion === 1 && typeof ctx.homeContext.isCurrent === 'function' && typeof ctx.homeContext.onDialog === 'function' && ctx.homeContext.isCurrent() === true; } catch (_e) { return false; }
  }

  // ── DOM ──────────────────────────────────────────────────────────────────────────

  function el(tag, attrs, dzieci) {
    var n = doc().createElement(tag);
    var a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    (dzieci || []).forEach(function (c) {
      if (c == null || c === false) return;
      n.appendChild(typeof c === 'string' ? doc().createTextNode(c) : c);
    });
    return n;
  }

  function wyczysc(n) {
    if (!n) return;
    while (n.firstChild) n.removeChild(n.firstChild);
  }

  function liczbaPL(n, m) { return Dz().liczbaPL(n, m); }
  function dataPL(iso) { return Dz().dataPL(iso); }

  function liczbaZPola(v) {
    var s = String(v == null ? '' : v).trim().replace(',', '.');
    if (s === '') return null;
    var n = /^0[xbo]/i.test(s) ? NaN : Number(s); // „0x50” to nie 80 kg
    return isFinite(n) ? n : NaN;
  }

  function chwilaPL(iso) {
    var t = Date.parse(iso || '');
    if (!isFinite(t)) return '';
    var d = new Date(t);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function nazwaLeku(p) {
    var lek = function (x) { return x === '– wybierz –' ? '' : x; }; // brak leku w dawnych wpisach, jak w trescPomiaru
    p = { drug: lek(p && p.drug), substance: lek(p && p.substance) };
    var c = Cy();
    var n;
    try { n = c && typeof c.nazwaLeku === 'function' ? c.nazwaLeku(p) : ''; } catch (_e) { n = ''; }
    if (n) return n;
    var s = String((p && (p.drug || p.substance)) || '');
    return s.split(' –')[0].split(' - ')[0].trim();
  }

  function odznaka(zrodlo) {
    var z = zrodlo === 'pacjent' ? 'pacjent' : 'gabinet';
    return el('span', { class: 'vdo-src vdo-src-' + z, text: z });
  }

  // ── Stan pomocniczy ──────────────────────────────────────────────────────────────

  function cykle(stan) {
    var c = Cy();
    if (!c || typeof c.podziel !== 'function') return [];
    try { return c.podziel(stan.punkty).cykle || []; } catch (_e) { return []; }
  }

  function aktywnyCykl(stan) {
    var cs = cykle(stan);
    var ost = cs[cs.length - 1];
    return ost && ost.stan !== 'zakonczony' ? ost : null;
  }

  function ostatniPunkt(stan, przedISO) {
    var pts = stan.punkty.filter(function (p) { return !przedISO || (p.dateISO && p.dateISO <= przedISO); });
    return pts.length ? pts[pts.length - 1] : null;
  }

  /** Zmiana BMI w % między wpisami: z masy i wzrostu, a bez nich z zapisanego BMI — jak w Karcie i w kryteriach. */
  function zmianaBmi(a, b) {
    var bmi = function (p) { return p.weight > 0 && p.height > 0 ? p.weight / Math.pow(p.height / 100, 2) : Number(p.bmi) || null; };
    return bmi(a) && bmi(b) ? (bmi(b) / bmi(a) - 1) * 100 : null;
  }

  /** Podpowiedź o oknie oceny ChPL i wzroście dla kandydata (null, gdy nic do powiedzenia). `zWizyty` — pomiar otwartej wizyty. */
  function podpowiedzOkna(stan, kandydat, pomijajEntryId, zWizyty) {
    var K = Kr(), c = Cy(), wpiszWzrost = zWizyty ? ' Wpisz wzrost w Analizie' : ' Wpisz wzrost, jeśli pacjent go zmierzył';
    if (!K || typeof K.punktOceny !== 'function' || !c || !kandydat || !kandydat.dateISO) return null;
    if (kandydat.height > 0) return null;
    var lista = stan.punkty.filter(function (p) { return p.id !== pomijajEntryId; }).concat([kandydat]);
    var podzial;
    try { podzial = c.podziel(lista); } catch (_e) { return null; }
    var cykl = null;
    (podzial.cykle || []).forEach(function (cc) { if (cc.punkty.indexOf(kandydat) >= 0) cykl = cc; });
    if (!cykl || !cykl.wlaczenie) return null;
    var pts = cykl.punkty.slice(cykl.punkty.indexOf(cykl.wlaczenie));
    var start = cykl.wlaczenie;
    var kryt = K.getCriterion(start.drug || kandydat.drug || '', start.substance || '', ((start.ageYears || 0) * 12 + (start.ageMonths || 0)) / 12);
    if (!kryt) return null;
    var r = K.punktOceny(kryt, pts);
    if (!r || !r.metrykaBmi || (r.punkt === kandydat && !r.prosOWzrost)) return null;
    var zw = r.ostatniZeWzrostem;
    var ostatni = zw && zw !== kandydat ? ' Ostatni wzrost: ' + liczbaPL(zw.height, 1) + ' cm z ' + dataPL(zw.dateISO) : '';
    if (r.tryb === 'potrzebny-wzrost') {
      return 'Trwa okno oceny ChPL' + (r.oknoOdISO ? ' (od ' + dataPL(r.oknoOdISO) + ')' : '') + '.' +
        (ostatni ? ostatni + ' — przed oknem.' : ' Po Włączeniu nie zapisano wzrostu.') +
        wpiszWzrost + '; bez niego ' + (r.okno.ostatniaDawka.rodzaj === 'inna'
          ? 'nie da się policzyć wyniku ' + kryt.group.windowWeeks + ' tyg. dawki ' + r.okno.dawka.okresTekst + '.' : 'ocena odpowiedzi poczeka.');
    }
    // P-OCENA-OD-DAWKI: dziecko od 12 tyg. na tej samej niższej dawce ocenia lekarz, ale i on potrzebuje BMI.
    var niska = r.okno && r.okno.nizszaDawka;
    var nizsza = niska ? 'Dawka ' + niska.mgTekst + ' we wpisach' + (niska.dateISO ? ' od ' + dataPL(niska.dateISO) : ' od co najmniej 12 tyg.') + ' — odpowiedź ocenia lekarz.' : '';
    if (r.tryb === 'ostatni-ze-wzrostem' && r.punkt) {
      // Próg osiągnięty: Karta pisze „kontynuować leczenie”, a nie „ocenia lekarz”.
      if (nizsza && K.evaluate(kryt, { okno: r.okno, bmiPct: zmianaBmi(start, r.punkt) }).status === 'pass') nizsza = '';
      return (nizsza ? nizsza + ' Zmiana BMI' : 'Ocena odpowiedzi wg ChPL') + ' liczy się z wpisu ' + dataPL(r.punkt.dateISO) + ' (ostatni ze wzrostem).' + wpiszWzrost + '.';
    }
    if (nizsza && r.prosOWzrost) {
      return nizsza + (ostatni ? ostatni + '.' : ' Po Włączeniu nie zapisano wzrostu.') + wpiszWzrost + '; bez niego nie da się policzyć obecnej zmiany BMI.';
    }
    return null;
  }

  // ── Okno dialogowe ───────────────────────────────────────────────────────────────

  /** `opcje.niezapisane()` — okno ma zmiany, zapis w toku albo niepewny wynik; o to pyta „Wyloguj się” (panel.vildaUnsaved),
   *  a przy odświeżeniu i zamknięciu strony przeglądarka. `opcje.zapisywanie()` — trwa zapis: lekarz nie zamknie okna, więc zobaczy w nim wynik. */
  function okno(tytul, podtytul, tresc, opcje) {
    var o = opcje || {};
    var zamkniete = false, zwolnij = null;
    var poprzedni = doc().activeElement;
    var tlo = el('div', { class: 'vdo-backdrop' });
    var naglowekId = 'vdo-tytul-' + Date.now().toString(36);
    var zamknij = el('button', { type: 'button', class: 'vdo-btn vdo-x', 'aria-label': 'Zamknij', text: '×' });
    var panel = el('div', { class: 'vdo-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': naglowekId }, [
      el('div', { class: 'vdo-dialog-head vdo-zewn' }, [
        el('div', {}, [
          el('h2', { id: naglowekId, class: 'vdo-dialog-title', text: tytul }),
          podtytul ? el('p', { class: 'vdo-dialog-sub', text: podtytul }) : null
        ]),
        zamknij
      ]),
      tresc
    ]);
    panel.vildaUnsaved = function () { return !zamkniete && typeof o.niezapisane === 'function' && o.niezapisane() === true; };
    tlo.appendChild(panel);
    function koniec() {
      if (zamkniete) return;
      zamkniete = true;
      doc().removeEventListener('keydown', klawisz, true);
      if (typeof w.removeEventListener === 'function') w.removeEventListener('beforeunload', przedWyjsciem);
      if (tlo.parentNode) tlo.parentNode.removeChild(tlo);
      if (typeof zwolnij === 'function') { try { zwolnij(); } catch (_e) { /* niepełna aktualizacja koordynatora */ } }
      try { if (poprzedni && typeof poprzedni.focus === 'function' && (!o.homeContext || (poprzedni.isConnected && o.homeContext.isCurrent()))) poprzedni.focus(); } catch (_e) { /* brak fokusu */ }
      if (typeof o.onZamkniecie === 'function') o.onZamkniecie();
    }
    function zamknijOkno() { if (!(typeof o.zapisywanie === 'function' && o.zapisywanie())) koniec(); }
    function klawisz(ev) {
      if (ev.key === 'Escape') { ev.stopPropagation(); zamknijOkno(); }
      if (ev.key === 'Tab') {
        var f = panel.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea, select, [tabindex="0"]');
        if (!f.length) return;
        var pierwszy = f[0], ostatni = f[f.length - 1];
        if (ev.shiftKey && doc().activeElement === pierwszy) { ev.preventDefault(); ostatni.focus(); }
        else if (!ev.shiftKey && doc().activeElement === ostatni) { ev.preventDefault(); pierwszy.focus(); }
      }
    }
    function przedWyjsciem(ev) {
      if (tlo.isConnected && panel.vildaUnsaved()) zatrzymajWyjscie(ev);
    }
    zamknij.addEventListener('click', zamknijOkno);
    tlo.addEventListener('mousedown', function (ev) { if (ev.target === tlo) zamknijOkno(); });
    doc().addEventListener('keydown', klawisz, true);
    if (typeof w.addEventListener === 'function') w.addEventListener('beforeunload', przedWyjsciem);
    doc().body.appendChild(tlo);
    if (o.homeContext) {
      try {
        zwolnij = o.homeContext.onDialog(panel, {
          kind: 'obesity-diary', isOpen: function () { return !zamkniete && tlo.isConnected; },
          requestClose: zamknijOkno, dispose: koniec
        });
      } catch (_e) { koniec(); return null; }
      // An older HTMLDialog-only coordinator cannot own this native DIV.
      if (typeof zwolnij !== 'function' || zwolnij.actorLifetimeVersion !== 1) { koniec(); return null; }
    }
    setTimeout(function () {
      if (zamkniete || !tlo.isConnected || panel.contains(doc().activeElement)) return;
      if (o.homeContext && !aktualny({ homeContext: o.homeContext })) return;
      var f = o.fokus || panel.querySelector('input, textarea, button:not(.vdo-x)');
      try { if (f) f.focus(); } catch (_e) { /* brak fokusu */ }
    }, 0);
    return { zamknij: koniec, panel: panel, isCurrent: function () { return !zamkniete && tlo.isConnected; } };
  }

  /** beforeunload: przeglądarka pyta, czy opuścić stronę. */
  function zatrzymajWyjscie(ev) {
    ev.preventDefault();
    ev.returnValue = '';
  }

  function komunikat(kontener, rodzaj, tekst, akcje) {
    wyczysc(kontener);
    if (!tekst) { kontener.hidden = true; return; }
    kontener.className = 'vdo-msg vdo-msg-' + rodzaj;
    kontener.appendChild(el('span', { class: 'vdo-msg-t', text: tekst }));
    if (akcje && akcje.length) {
      kontener.appendChild(el('div', { class: 'vdo-msg-actions' }, akcje.map(function (a) {
        return el('button', { type: 'button', class: 'vilda-auth-btn ' + (a.glowny ? 'vilda-auth-btn-primary' : 'vilda-auth-btn-ghost'), text: a.etykieta, onclick: a.run });
      })));
    }
    kontener.hidden = false;
    odslon(kontener);
  }

  /**
   * Komunikat stoi na dole okna: bez przewinięcia byłby pod krawędzią albo pod paskiem przycisków. Przewija okno albo jego
   * formularz, zależnie od wyglądu okna. scrollIntoView jest na telefonie wyłączone (custom-fixes.js).
   */
  function odslon(kontener) {
    var okno = kontener.closest ? kontener.closest('.vdo-dialog') : null;
    if (!okno || !okno.getBoundingClientRect) return;
    var pasek = okno.querySelector('.vdo-actions'), x = kontener.parentNode;
    while (x !== okno && !(x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(w.getComputedStyle(x).overflowY))) x = x.parentNode;
    var dol = Math.min(okno.getBoundingClientRect().bottom, pasek ? pasek.getBoundingClientRect().top : Infinity);
    var poza = kontener.getBoundingClientRect().bottom - dol;
    if (poza > 0) x.scrollTop += poza + 12;
  }

  // ── Zapis ────────────────────────────────────────────────────────────────────────

  /**
   * `po(plan, dolaczono)` — po udanym zapisie, przed odświeżeniem; dolaczono — lista leczenia weszła do formularza otwartej wizyty.
   * `wizyta` — oznaczenie i wiązanie wizyty (tylko zapiszWpis); `nowy` — dodano wpis, karta pokaże potem „Wpisy”.
   */
  function zapiszPlan(ctx, plan, po, wizyta, nowy) {
    // Pierwszy zapis nowej wizyty buduje Kartę od nowa: dalej o ważności rozstrzyga wizyta, nie stary widok.
    if (!wizyta && !aktualny(ctx)) return Promise.reject(new Error('Ta karta pacjenta jest już zamknięta.'));
    if (!plan || !plan.ok) {
      var powod = plan && plan.bledy && plan.bledy[0];
      return Promise.reject(new Error(powod === 'bez-masy' ? BEZ_MASY
        : powod === 'usuniety' || powod === 'uniewazniony' ? WPISY_ZMIENIONE : 'Nie udało się przygotować wpisu.'));
    }
    return Dz().zapisz(ctx.patientId, plan.wersje, wizyta ? { isCurrent: wizyta.isCurrent } : undefined).then(function () {
      // Wpis już jest w dzienniku. Gdy lista nie dołączy do formularza wizyty, zostaje żółta linia — to nie jest błąd zapisu.
      return wizyta ? Promise.resolve().then(wizyta.dolacz).catch(function () { return false; }) : false;
    }).then(function (dolaczono) {
      ostatnioZapisany[ctx.patientId] = plan.entryId;
      if (Wi()) Wi().zapomnij(ctx.patientId);
      if (po) po(plan, dolaczono === true);
      odswiezKomunikat(ctx);
      if (aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({ nowy: nowy === true });
      return plan;
    });
  }

  var DATA_POZA_CYKLEM = 'Ta data nie należy do aktywnego cyklu leczenia. Nowy cykl zaczyna się od Włączenia.';
  var BEZ_MASY = 'Tego punktu nie da się przenieść do dziennika (brak masy albo rodzaju).';
  var WPISY_ZMIENIONE = 'Wpisy zmieniły się na innym urządzeniu albo w innej karcie. Otwórz okno ponownie.';
  var WIZYTA_ZMIENIONA = 'Wpisu nie zapisano, bo wizyta została usunięta lub zmieniła się. Otwórz ją ponownie i zapisz wpis jeszcze raz.';
  var WIZYTA_ZAJETA = 'Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.';
  var WIZYTA_NIEZAPISANA = 'Nie udało się zapisać wizyty. Spróbuj ponownie.';
  // Bez daty urodzenia wizyta zapisuje się dopiero z wiekiem w formularzu; wiek z okna zdarzenia go nie zastępuje (decyzja właściciela 2026-12-31).
  var BRAK_WIEKU_WIZYTY = 'Nie zapisano. Uzupełnij wiek w formularzu wizyty i spróbuj ponownie.';
  function brakWiekuWFormularzu() {
    var pole = doc() && doc().getElementById('age');
    return !!pole && String(pole.value).trim() === '';
  }
  /** „+ Kontynuacja” od pacjenta, która zmieniłaby przebieg leczenia: gdzie lekarz ma to zrobić. */
  function zmieniaPrzebieg(ctx) {
    var d = Wi() ? Wi().dostepZdarzen(ctx) : { ok: false };
    return 'Ten wpis zaczyna leczenie albo zmienia lek. ' + (d.ok ? 'Użyj „Więcej” albo „+\u00a0Włączenie”.'
      : d.blokada === 'starsza' ? 'Dodasz go w nowej albo ostatnio założonej wizycie.' : 'Dodasz go w Gabinecie, w otwartej wizycie.');
  }
  var DRUGI_WPIS_WIZYTY = 'Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.';
  // Gdzie wolno zmieniać wpisy z pomiarem z gabinetu: poza wizytą i w Karcie w oknie.
  var TYLKO_W_WIZYCIE = Object.freeze({
    popraw: { 'poza-wizyta': 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w otwartej wizycie.',
      okno: 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.' },
    wiersz: { 'poza-wizyta': 'Wpis poprawisz lub usuniesz w otwartej wizycie.', okno: 'Wpis poprawisz lub usuniesz w Gabinecie, w otwartej wizycie.' },
    przywroc: { 'poza-wizyta': 'Przywrócisz w otwartej wizycie.', okno: 'Przywrócisz w Gabinecie, w otwartej wizycie.' },
    dodaj: { 'poza-wizyta': 'Pomiar z gabinetu wpiszesz w otwartej wizycie.',
      okno: 'Pomiar z gabinetu wpiszesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.' }
  });

  // Kontekst ostatnio narysowanej sekcji: komunikat trafia do niej także wtedy, gdy zapis przebudował Kartę.
  var narysowana = null;
  function odswiezKomunikat(ctx) {
    if (ctx.pokazKomunikat) ctx.pokazKomunikat();
    if (narysowana && narysowana !== ctx && narysowana.patientId === ctx.patientId) narysowana.pokazKomunikat();
  }
  function pokazBlad(ctx, tekst) {
    if (Wi()) { Wi().zapamietaj(ctx.patientId, 'err', tekst); odswiezKomunikat(ctx); }
    else if (ctx.msg) komunikat(ctx.msg, 'err', tekst);
  }

  /** Błąd, którego treść jest całym komunikatem (jak `forUser` w vilda_home_encounter.js). */
  function bladDlaLekarza(tekst) {
    var blad = new Error(tekst);
    blad.forUser = true;
    return blad;
  }

  /**
   * Czy wolno zmienić ten wpis (VildaOtyloscKartaUI.wolno): { ok, blokada, wizyta }. `p` — wpis zapisany, sprzed zmiany, a przy
   * nowym kandydat. Bez tamtego modułu zmieniają się tylko wpisy od pacjenta.
   */
  function dostep(ctx, p) {
    if (Wi()) return Wi().wolno(ctx, p);
    return Dz().odPacjenta(p) ? { ok: true, blokada: null, wizyta: null } : { ok: false, blokada: ctx.prezentacja === 'gabinet' ? 'poza-wizyta' : 'okno', wizyta: null };
  }

  function odmowaDostepu(d, czynnosc) {
    return bladDlaLekarza(d.blokada === 'zajeta' ? WIZYTA_ZAJETA : TYLKO_W_WIZYCIE[czynnosc][d.blokada]);
  }

  /**
   * Zapis jednej zmiany wpisu. `p` jak w `dostep`; `zbuduj(wizyta)` → plan, gdzie wizyta to oznaczenie wersji
   * { visitId, clinicalDateISO, pomiar? } albo null.
   * Wpis od pacjenta, także mieszany, nie dotyka wizyty: bez jej zapisu, oznaczenia i zmiany formularza.
   * Wpis z gabinetu: wizyta aktualna → zapis nowej wizyty → nadal aktualna → sprawdz(stan) na świeżym odczycie → wpis → lista
   * wizyty w formularzu → odświeżenie.
   * `opcje`: czynnosc 'dodaj'|'popraw'|'przywroc'; otwarta — wizyta z chwili otwarcia okna albo pytania (stanWizyty); pomiar —
   * wpis bierze pomiar tej wizyty (drugi taki wpis zatrzymuje zapis); sprawdz(stan) → tekst odmowy
   * albo null, także jako obietnica (przy wpisie od pacjenta tylko dla poprawki i usunięcia); po(plan, dolaczono) — jak w zapiszPlan.
   * ensureRecorded: false przy wizycie już zapisanej — jej zapis w sejfie jest inny niż otwarty (drugie okno, inne urządzenie), więc
   * ponowienie nic nie da i trzeba ją otworzyć od nowa.
   */
  function zapiszWpis(ctx, p, zbuduj, opcje) {
    var o = opcje || {}, d = dostep(ctx, p);
    if (!aktualny(ctx)) return Promise.reject(new Error('Ta karta pacjenta jest już zamknięta.'));
    if (!d.ok) return Promise.reject(odmowaDostepu(d, o.czynnosc));
    if (!d.wizyta) {
      var dodaje = o.czynnosc === 'dodaj';
      if (dodaje ? !Dz().ZDARZENIA_W_KARCIE : !o.sprawdz) return zapiszPlan(ctx, zbuduj(null), o.po, null, dodaje);
      // Świeży odczyt: drugie okno mogło w tym czasie zmienić wpis albo zakończyć leczenie, a ten wpis zacząłby je od nowa.
      return Dz().wczytaj(ctx.patientId, ctx.migawka).then(function (stan) {
        if (dodaje && Dz().kontynuacjaPozaWizyta(stan, p)) throw bladDlaLekarza(zmieniaPrzebieg(ctx));
        var plan = zbuduj(null);
        return Promise.resolve(dodaje ? null : o.sprawdz(stan)).then(function (odmowa) {
          if (odmowa) throw bladDlaLekarza(odmowa);
          return zapiszPlan(ctx, plan, o.po, null, dodaje);
        });
      });
    }
    if (o.otwarta && o.otwarta.visitId !== d.wizyta.visitId) return Promise.reject(bladDlaLekarza(WIZYTA_ZMIENIONA));
    var wiazanie = (o.otwarta || d.wizyta).wiazanie, visitId = d.wizyta.visitId;
    var aktualna = function () { return wiazanie.isCurrent() === true; };
    var sprawdzWizyte = function () { if (!aktualna()) throw bladDlaLekarza(WIZYTA_ZMIENIONA); };
    return Promise.resolve().then(function () {
      sprawdzWizyte();
      return wiazanie.ensureRecorded();
    }).then(function (zapisana) {
      sprawdzWizyte();
      if (zapisana !== true) throw bladDlaLekarza(d.wizyta.nowa ? WIZYTA_NIEZAPISANA : WIZYTA_ZMIENIONA);
      return Dz().wczytaj(ctx.patientId, ctx.migawka);
    }).then(function (stan) {
      sprawdzWizyte();
      var wizyta = { visitId: visitId, clinicalDateISO: wiazanie.visitContext.clinicalDateISO };
      if (o.pomiar) wizyta.pomiar = true;
      // Wpis z tego samego planu nie jest „drugim”: poprzednia próba mogła go zapisać mimo zgłoszonego błędu.
      var plan = zbuduj(wizyta);
      return Promise.resolve(o.pomiar && Dz().wpisZPomiaremWizyty(stan, visitId, plan && plan.entryId, 'continue') ? DRUGI_WPIS_WIZYTY : o.sprawdz && o.sprawdz(stan)).then(function (odmowa) {
        sprawdzWizyte();
        if (odmowa) throw bladDlaLekarza(odmowa);
        return zapiszPlan(ctx, plan, o.po, {
          isCurrent: aktualna,
          dolacz: function () { var E = w.VildaHomeEncounter; return E && typeof E.applyObesityEntry === 'function' ? E.applyObesityEntry(ctx.patientId, visitId) : false; }
        }, o.czynnosc === 'dodaj');
      });
    }).catch(function (blad) {
      throw blad && (blad.code === 'TREATMENT_STALE' || blad.code === 'VISIT_DOCUMENT_STALE') ? bladDlaLekarza(WIZYTA_ZMIENIONA) : blad;
    });
  }

  // ── Zmiana przebiegu leczenia: dodanie (etap 5), poprawka, usunięcie, przywrócenie, unieważnienie (etap 6) ───────────

  var zdarzeniaWToku = new Map(); // pacjent → akcja, której krok właśnie trwa; przeżywa przebudowę Karty
  var LIMIT_WIZYTY_MS = 8000, KROK_WIZYTY_MS = 50; // gotowość formularza po pierwszym zapisie nowej wizyty — jak przy punkcie GH

  /**
   * Jedna czynność lekarza w dwóch krokach: `zapisz()` przy otwartym oknie (dziennik) i `zakoncz()` po jego zamknięciu (wizyta) —
   * przy otwartym oknie VildaHomeEncounter.save niczego nie zapisze. `zakoncz()` woła się zawsze, gdy zapisał się choć jeden krok,
   * także gdy lekarz zamknął okno po połowie zmiany leku: inaczej listy pacjentów nie poznałyby zakończenia.
   *
   * `opcje`: otwarta — stanWizyty z chwili otwarcia okna; kroki — jeden albo dwa (zmiana leku), pola jak w planZmian: { rodzaj, id, dane,
   * przyczyna, zWizyty, bezWlaczenia, cykl, widziane }; `wpisy` to samo dla nowych wpisów (etap 5: Zakończenie, Włączenie); powtorka: true — po
   * „Zapisz mimo to”; pokazany — skutekZmian().klucz tego, co okno powiedziało lekarzowi: inny na świeżym odczycie zatrzymuje zapis.
   * Kroki są kopiowane przy starcie, więc późniejsza zmiana pól okna nie zmieni ponowienia. dotychczasowy — { nazwa, dawka } leku, który okno kończy: inny w dzienniku daje
   * 'leczenie-zmienione'. Obie funkcje dają zawsze wynik, nigdy odrzuconą obietnicę:
   *   { stan, kod, tekst, wpisy: { zapisane, brakujace }, kroki, ktory, odmowa, pewne, wizytaZapisana }
   * kroki: [{ ktory, rodzaj, entryId, wersjaId, zapisany }] w kolejności zapisu (entryId i wersjaId null — jeszcze nie ma planu).
   * stan po `zapisz()`: 'nic' | 'polowa' (z dwóch kroków zapisał się pierwszy) | 'wpis'; po `zakoncz()`: 'calosc' — zna je najpóźniej
   * zapisana wizyta, 'bez-wizyty' — wpis jest, wizyty nie zapisano; w obu 'przerwano' — inny pacjent, konto albo blokada.
   * Kody zmiany istniejącego wpisu, zawsze bez jej zapisu: 'wpis-zmieniony' (inny niż `widziane`), 'skutek-zmieniony' (inny niż `pokazany`),
   * 'usuniety', 'uniewazniony', 'konflikt', 'wczesniejszy' (tylko „Unieważnij”), 'z-tej-wizyty' (tylko „Usuń”), 'nie-z-tej-wizyty' (przywrócić
   * można usunięty teraz), 'przyczyna', 'opis', 'brak-wpisu', 'bez-masy', 'zla-kolejnosc', 'uniewaznianie-wylaczone'.
   * kod — powód; odmowa — wynik reguł albo powtarzany wpis (`punkt`); ktory — którego wpisu dotyczy. pewne: false — nie wiadomo, czy wpis
   * jest w dzienniku: okno nie pozwala zmienić pól, tylko ponowić. Ponowienie to drugie `zapisz()` tej samej akcji; idzie tym samym
   * planem, więc niczego nie powtarza. Po 'nic' z pewne: true okno może zmienić pola i utworzyć nową akcję.
   * wizytaZapisana: true — ta akcja zapisała nową wizytę, także gdy potem wpis się nie zapisał ('nic'): okno pisze wtedy „Wpisu nie
   * zapisano”, a nie „Nie zapisano”, i nie zapowiada już zapisu wizyty.
   * Gdy okno otwarło się w chwili zapisu wizyty (`otwarta.blokada`), wynik to 'zajeta'; potrzebna jest nowa akcja z nowym stanWizyty.
   */
  function zdarzenie(ctx, opcje) {
    var o = opcje || {}, pid = ctx.patientId, wlaczone = Dz().ZDARZENIA_W_KARCIE === true;
    var kroki = JSON.parse(JSON.stringify(o.kroki || o.wpisy || [])).map(function (k) { return Object.assign({ rodzaj: 'dodaj' }, k); });
    var plan = null, visitId = null, zapisane = [], dolaczone = [], ostatni = null, narysowano = false, ten = {};
    var wizytaZapisana = false;
    var niepewne = false; // błąd zapisu, po którym nie dało się odczytać dziennika; trwa do następnego udanego odczytu
    var vault = null, userId = null, sesja = null;
    if (wlaczone) try { vault = w.VildaVault; userId = vault.getCurrentUser().userId; sesja = vault.captureSyncOperationSession(); } catch (_e) { vault = null; }

    /** Ten sam sejf, konto, sesja i pacjent co przy otwarciu okna. */
    function tenSam() {
      try {
        if (!vault || w.VildaVault !== vault || !vault.isUnlocked() || vault.getCurrentUser().userId !== userId) return false;
        vault.assertSyncOperationSession(sesja);
        return w.sessionStorage.getItem('vildaCurrentPatientId') === pid;
      } catch (_e) { return false; }
    }
    // `zapisane` i `dolaczone` to numery wersji: numer wpisu, który się zmienia, jest w dzienniku także wtedy, gdy zmiana się nie zapisała.
    function jest(krok) { return zapisane.indexOf(krok.wersjaId) >= 0; }
    function zapisaneKroki() { return plan ? plan.kroki.filter(jest) : []; }
    function doZapisu() { // numery kroków, których w dzienniku jeszcze nie ma
      var gotowe = zapisaneKroki().map(function (k) { return k.ktory; });
      return kroki.map(function (_k, i) { return i; }).filter(function (i) { return gotowe.indexOf(i) < 0; });
    }
    function wynik(stan, kod, nad) {
      var entryId = function (k) { return k.entryId; }, brakujace = plan ? plan.kroki.filter(function (k) { return !jest(k); }) : [];
      return Object.assign({ stan: stan || (!zapisane.length ? 'nic' : brakujace.length ? 'polowa' : 'wpis'), kod: kod || null, tekst: '',
        wpisy: { zapisane: zapisaneKroki().map(entryId), brakujace: brakujace.map(entryId) },
        kroki: plan ? plan.kroki.map(function (k) { return Object.assign({ zapisany: jest(k) }, k); })
          : kroki.map(function (k, i) { return { ktory: i, rodzaj: k.rodzaj, entryId: null, wersjaId: null, zapisany: false }; }),
        ktory: null, odmowa: null, pewne: !niepewne, wizytaZapisana: wizytaZapisana }, nad);
    }
    function stop(kod, nad) { return { wynikZdarzenia: wynik(null, kod, nad) }; }
    function przerwij() { if (!tenSam()) throw { wynikZdarzenia: wynik('przerwano') }; }
    function odczyt(formularz) {
      return Dz().listaDoZapisu(pid, { vault: vault, isCurrent: tenSam, formularz: formularz ? w.obesityTherapyPoints : undefined }).catch(function () {
        przerwij();
        throw stop('nie-wiadomo');
      });
    }

    // Kody planu, które okno rozróżnia; pozostałe (masa, data, rodzaj…) to 'dane' z listą `bledy`.
    var KODY_PLANU = /^(wiek|wpis-zmieniony|usuniety|uniewazniony|konflikt|wczesniejszy|z-tej-wizyty|nie-z-tej-wizyty|przyczyna|opis|brak-wpisu|bez-masy|zla-kolejnosc)$/;
    /** Dostęp i kroki do zapisania na świeżym odczycie. Odmowa przy pierwszym odczycie nie zapisuje niczego, nawet nowej wizyty. */
    function sprawdz(r) {
      var d = Wi().wolnoZdarzenie(ctx, r.najnowsza), oczekiwana = visitId || (o.otwarta && o.otwarta.visitId);
      if (!d.ok) throw stop(d.blokada);
      if (d.wizyta.visitId !== oczekiwana) throw stop('wizyta-zmieniona');
      var numery = plan ? plan.kroki.map(function (k) { return k.entryId; }) : [], zostaje = doZapisu();
      var proba = Dz().planZmian(r.stan, pid, zostaje.map(function (i) { return kroki[i]; }), { wizyta: oznaczenie(d.wizyta) });
      if (!proba.ok) throw stop(KODY_PLANU.test(proba.bledy[0]) ? proba.bledy[0] : 'dane', { ktory: zostaje[proba.ktory], bledy: proba.bledy });
      if (o.dotychczasowy && !zapisane.length) { // drugie okno mogło zmienić dawkę: Zakończenie nie może mieć nieaktualnej
        var teraz = przebiegLeczenia(r.stan, 'zakoncz');
        // Zakończone albo inne leczenie rozpoznają reguły i numer cyklu niżej.
        if (teraz.cykl && teraz.numer === kroki[0].cykl && (teraz.nazwa !== o.dotychczasowy.nazwa || teraz.dawka !== o.dotychczasowy.dawka)) throw stop('leczenie-zmienione');
      }
      // Drugie okno mogło poprawić wpis, z którego naprawa przepisuje pomiar, lek albo dawkę.
      if (o.zrodlo && !zapisane.length && o.zrodlo.teraz(r.stan) !== o.zrodlo.pokazane) throw stop('wpis-zmieniony', { ktory: 0 });
      var reguly = Dz().sprawdzZmiany(r.stan, kroki, plan);
      if (!reguly.ok) throw stop(reguly.kod, { ktory: reguly.ktory, odmowa: reguly.odmowa, tekst: reguly.odmowa.komunikat || '' });
      // Po zapisanej połowie skutek jest z natury inny: resztę pilnują `widziane` i reguły.
      if (o.pokazany != null && !zapisane.length && Dz().skutekZmian(r.stan, kroki).klucz !== o.pokazany) throw stop('skutek-zmieniony');
      // Wpisy zmieniane razem nie są swoimi powtórkami.
      var zmieniane = numery.concat(kroki.map(function (x) {
        var wpis = x.rodzaj === 'dodaj' ? null : Dz().wpisPunktu(r.stan, x.id);
        return wpis && (wpis.entryId || wpis.punkt.id);
      }).filter(Boolean));
      zostaje.forEach(function (i) {
        var x = kroki[i], wpis = x.rodzaj === 'dodaj' ? null : Dz().wpisPunktu(r.stan, x.id), ten = wpis && (wpis.punkt || wpis.biezaca.dane);
        var zPomiarem = x.rodzaj === 'przywroc' ? ten.type === 'continue' && !!Dz().pomiarWizytyWpisu(wpis, d.wizyta.visitId) : zWizyty(x) && x.dane.type === 'continue';
        if (zPomiarem && Dz().wpisZPomiaremWizyty(r.stan, d.wizyta.visitId, zmieniane, 'continue')) throw stop('drugi-wpis-wizyty', { ktory: i, tekst: DRUGI_WPIS_WIZYTY });
        // Powtórką może się stać nowy wpis i poprawka, która zmienia dzień, masę albo rodzaj.
        var nowaTresc = x.rodzaj === 'dodaj' || x.rodzaj === 'popraw' && (ten.dateISO !== x.dane.dateISO || Number(ten.weight) !== Number(x.dane.weight) || ten.type !== x.dane.type);
        // Nowa zmiana leku to nie powtórka: jej Zakończenie i Włączenie sprawdziły już reguły i numer cyklu.
        var powtarza = o.powtorka || (x.rodzaj === 'dodaj' && kroki.length > 1) || !nowaTresc ? null : Dz().duplikat(r.stan, x.dane, zmieniane);
        if (powtarza) throw stop('powtorka', { ktory: i, odmowa: { kod: 'powtorka', punkt: powtarza.punkt } });
      });
      return d.wizyta;
    }
    function oznaczenie(wizyta) { return { visitId: wizyta.visitId, clinicalDateISO: o.otwarta.wiazanie.visitContext.clinicalDateISO }; }
    function zWizyty(krok) { return krok.zWizyty === true && (krok.rodzaj === 'dodaj' || krok.rodzaj === 'popraw'); }
    /** Wartości „z tej wizyty” takie same jak teraz w formularzu. */
    function sprawdzPomiar(wizyta) {
      if (!kroki.some(zWizyty)) return Promise.resolve();
      return Wi().gotowyPomiar(wizyta).then(function (pomiar) {
        przerwij();
        if (!pomiar.gotowy) throw stop('pomiar-niegotowy', { tekst: Wi().POMIAR_NIEGOTOWY });
        kroki.forEach(function (x, i) {
          if (zWizyty(x) && !Wi().tenSamPomiar(pomiar, { masa: x.dane.weight, wzrost: x.dane.height || null, dateISO: x.dane.dateISO })) throw stop('pomiar-zmieniony', { ktory: i });
        });
      });
    }
    /** Dopisuje do `zapisane` kroki planu, których wersja spełnia `ma(wersjaId)`. */
    function zapamietaj(ma) { plan.kroki.forEach(function (k) { if (!jest(k) && ma(k.wersjaId)) zapisane.push(k.wersjaId); }); }

    async function dziennik() {
      if (!aktualny(ctx)) throw stop('karta-zamknieta');
      przerwij();
      if (o.otwarta && !o.otwarta.wiazanie) throw stop('zajeta', { tekst: WIZYTA_ZAJETA });
      var r = await odczyt(true);
      if (plan) {
        zapamietaj(function (id) { return Dz().maWersje(r.stan, id); });
        niepewne = false;
        if (zapisane.length === plan.kroki.length) return; // poprzednia próba zapisała je mimo zgłoszonego błędu
      }
      var wizyta = sprawdz(r), wiazanie = o.otwarta.wiazanie, zapisana;
      var aktualna = function () { return tenSam() && wiazanie.isCurrent() === true; };
      var sprawdzWizyte = function () { przerwij(); if (!aktualna()) throw stop('wizyta-zmieniona', { tekst: WIZYTA_ZMIENIONA }); };
      sprawdzWizyte();
      await sprawdzPomiar(wizyta);
      sprawdzWizyte();
      try { zapisana = await wiazanie.ensureRecorded(); } catch (e) {
        if (wizyta.nowa && !Wi().nadalNowa(ctx, wizyta)) wizytaZapisana = true; // zapisała się mimo zgłoszonego błędu
        przerwij();
        throw e && e.forUser ? stop('pomiary-zmienione', { tekst: e.message }) : stop('wizyta-niezapisana', { tekst: WIZYTA_NIEZAPISANA });
      }
      if (wizyta.nowa && (zapisana === true || !Wi().nadalNowa(ctx, wizyta))) wizytaZapisana = true;
      sprawdzWizyte();
      if (zapisana !== true) throw wizyta.nowa ? stop('wizyta-niezapisana', { tekst: WIZYTA_NIEZAPISANA }) : stop('wizyta-zmieniona', { tekst: WIZYTA_ZMIENIONA });
      await sprawdzPomiar(wizyta);
      r = await odczyt(true); // między odczytami drugie okno mogło zapisać wpis albo wizytę
      sprawdzWizyte();
      wizyta = sprawdz(r);
      await sprawdzPomiar(wizyta); // także masa zmieniona podczas tego odczytu
      sprawdzWizyte();
      visitId = wizyta.visitId;
      if (!plan) plan = Dz().planZmian(r.stan, pid, kroki, { wizyta: oznaczenie(wizyta) });
      try {
        await Dz().zapisz(pid, plan.wersje, { isCurrent: aktualna });
        zapamietaj(function () { return true; });
      } catch (blad) {
        // O tym, co jest w dzienniku, mówi dziennik, a nie treść błędu.
        var notatki = null, stara = blad && (blad.code === 'TREATMENT_STALE' || blad.code === 'VISIT_DOCUMENT_STALE');
        zapamietaj(function (id) { return (blad && blad.zapisane || []).indexOf(id) >= 0; });
        if (tenSam()) try { notatki = await vault.listPatientNotesForPatient(pid); } catch (_e) { /* nie wiadomo */ }
        niepewne = !notatki;
        if (notatki) zapamietaj(function (id) { return notatki.some(function (n) { return n && n.id === id; }); });
        przerwij();
        if (zapisane.length < plan.kroki.length) {
          throw stop(stara ? 'wizyta-zmieniona' : 'blad-zapisu', { tekst: stara ? WIZYTA_ZMIENIONA : blad && blad.message || '' });
        }
      }
    }
    /** Zapisane kroki tej akcji: lista leczenia w formularzu wizyty i znacznik okna odrzucenia zmian. */
    async function dolacz() {
      var nowe = zapisaneKroki().filter(function (k) { return dolaczone.indexOf(k.wersjaId) < 0; }), E = w.VildaHomeEncounter;
      if (!nowe.length || !tenSam()) return;
      nowe.forEach(function (k) {
        dolaczone.push(k.wersjaId);
        if (k.rodzaj === 'dodaj') Wi().poDodaniu({ patientId: pid, entryId: k.entryId, bezKomunikatu: true });
        else if (k.rodzaj === 'przywroc') Wi().poPrzywroceniu(pid, k.entryId);
        else if (k.rodzaj !== 'popraw') Wi().poUsunieciu(pid, k.entryId);
        if (k.rodzaj !== 'usun' && k.rodzaj !== 'uniewaznij') ostatnioZapisany[pid] = k.entryId; // ma być widoczny po zapisie
      });
      // Bez listy w formularzu zapis i tak ją odświeży (prepareObesityList).
      try { await E.applyObesityEntry(pid, visitId); } catch (_e) { /* jak wyżej */ }
    }

    // Przy odświeżeniu i zamknięciu strony pyta przeglądarka: od początku zapisu do wyniku wizyty.
    function przedWyjsciem(ev) { zatrzymajWyjscie(ev); }
    function pytajPrzyWyjsciu(tak) {
      if (typeof w.addEventListener !== 'function') return;
      w.removeEventListener('beforeunload', przedWyjsciem);
      if (tak) w.addEventListener('beforeunload', przedWyjsciem);
    }
    async function krok(praca) {
      if (zdarzeniaWToku.has(pid) || trwaZapis(ctx)) return wynik(null, 'zapis-trwa', { pewne: !niepewne && zdarzeniaWToku.get(pid) !== ten });
      zdarzeniaWToku.set(pid, ten);
      pytajPrzyWyjsciu(true);
      try { ostatni = await praca(); } catch (e) {
        ostatni = e && e.wynikZdarzenia || wynik(null, 'blad-zapisu', { tekst: e && e.message || '', pewne: !plan && !niepewne });
      }
      zdarzeniaWToku.delete(pid);
      return ostatni;
    }
    async function zapisz() {
      if (!wlaczone || !Wi()) return wynik(null, 'wylaczone');
      if (!Dz().UNIEWAZNIANIE_W_KARCIE && kroki.some(function (k) { return k.rodzaj === 'uniewaznij'; })) return wynik(null, 'uniewaznianie-wylaczone');
      var r = await krok(async function () {
        try { await dziennik(); } finally { await dolacz(); }
        przerwij();
        return wynik();
      });
      if (r.kod !== 'zapis-trwa' && (!zapisane.length || r.stan === 'przerwano')) pytajPrzyWyjsciu(false);
      return r;
    }

    /** Porównanie z listą najpóźniej zapisanej wizyty: null — zna wszystkie zapisane zmiany, inaczej powód. */
    async function brakuje() {
      var r = await odczyt(false);
      przerwij();
      if (niepewne) { // po zapisie nie udał się odczyt: dopiero teraz wiadomo, które wpisy są w dzienniku
        zapamietaj(function (id) { return Dz().maWersje(r.stan, id); });
        niepewne = false;
      }
      if (Dz().zmianyNaLiscie(r.stan, r.zapisane, r.lustro, zapisaneKroki())) return null;
      return r.najnowsza && r.najnowsza.visitId !== visitId ? 'nowsza-wizyta' : 'inny-powod';
    }
    /** Decyzja wskaźnika zapisu, gdy wizytę można teraz zapisać; inaczej null. Wizyta jest wolna i ta sama (sprawdza `wizyta`). */
    function gotowa() {
      try {
        // Karta przebudowana po zapisie nie odpowiada już na pytanie starego widoku o wizytę.
        var E = w.VildaHomeEncounter, G = w.VildaHomeGabinet, N = w.VildaHomePatientNative, decyzja = w.VildaSaveStatusIndicator.getCurrentDecision();
        var b = G && typeof G.captureVisitBinding === 'function' ? G.captureVisitBinding(pid) : ctx.captureVisitBinding(pid);
        return b && !b.blocked && b.visitContext.visitId === visitId && !(N && N.hasOpenInlineEditor()) && w.VildaDataImportExport.getSaveReadiness().ready &&
          decyzja && decyzja.ready && E.canSave(pid) && E.manualSaveReason(pid) == null ? decyzja : null;
      } catch (_e) { return null; }
    }
    async function wizyta() {
      var E = w.VildaHomeEncounter, powod = 'niegotowa', probowano = false, czeka = LIMIT_WIZYTY_MS, zajeta = LIMIT_WIZYTY_MS * 2;
      if (!narysowano && aktualny(ctx) && typeof ctx.onZmiana === 'function') { narysowano = true; ctx.onZmiana({ nowy: true }); }
      for (;;) {
        przerwij();
        var s = E.state(pid), decyzja;
        if (s.busy) { // zapis albo „Zakończ wizytę”, która sama ją zapisuje
          if ((zajeta -= KROK_WIZYTY_MS) < 0) break;
        } else if (s.visitId !== visitId || s.mode === 'browse') { powod = 'zamknieta'; break; }
        else if (probowano) break;
        else if ((decyzja = gotowa())) {
          if (decyzja.state === 'saved') {
            // Nieudany odczyt nie zatrzymuje zapisu wizyty.
            if (!await brakuje().catch(function () { return 'nie-wiadomo'; })) return wynik('calosc');
            przerwij();
            s = E.state(pid);
            if (s.busy || s.visitId !== visitId || !gotowa()) continue;
          }
          probowano = true;
          powod = 'wizyta-odmowa';
          // Wynik nic nie rozstrzyga: false bywa także po udanym zapisie. Decyduje porównanie niżej.
          try { await E.save(pid); } catch (_e) { /* jak false */ }
          continue;
        } else if ((czeka -= KROK_WIZYTY_MS) < 0) break;
        await new Promise(function (ok) { w.setTimeout(ok, KROK_WIZYTY_MS); });
      }
      var roznica = await brakuje();
      return roznica ? wynik('bez-wizyty', roznica === 'nowsza-wizyta' ? roznica : powod) : wynik('calosc');
    }
    async function zakoncz() {
      if (niepewne && !zapisane.length) { // lekarz zamknął okno po niepewnym zapisie: czy jest co dokończyć, mówi dziennik
        var odczytane = await krok(async function () { await brakuje(); await dolacz(); return wynik(); });
        if (!zapisane.length) { if (odczytane.kod !== 'zapis-trwa') pytajPrzyWyjsciu(false); return odczytane; }
      }
      if (!zapisane.length) return ostatni || wynik();
      var r = await krok(wizyta);
      if (r.kod === 'zapis-trwa') return r;
      if (r.stan !== 'calosc' && r.stan !== 'bez-wizyty' && r.stan !== 'przerwano') r = ostatni = wynik('bez-wizyty', 'nie-wiadomo');
      pytajPrzyWyjsciu(false);
      return r;
    }
    return Object.freeze({ zapisz: zapisz, zakoncz: zakoncz, stan: function () { return ostatni; } });
  }

  // ── Formularz wpisu (nowy / poprawka) ────────────────────────────────────────────

  /** P-POSTEPY-DZIENNIK: Włączenie, Zakończenie i zmiana leku — tylko w DocPro (patrz zmianaPrzebiegu). */
  function wDocPro(ctx, wpis) {
    var powod = Dz().zmianaPrzebiegu(ctx.stan, wpis);
    return powod ? (Dz().POWODY_DOCPRO[powod] || Dz().POWODY_DOCPRO['zmiana-leku']) : null;
  }

  // P-OTYLOSC-SKOK (etap 2 projektu „Leczenie otyłości — wpisy poza wizytą”, decyzje właściciela 2026-11-19).
  // Włączenie, Zakończenie i zmianę leku edytuje się w monitorze DocPro, więc przycisk przy wpisie przenosi tam od razu.
  // DocPro wczytuje pacjenta tą samą drogą co dawny skok do punktu GH (vilda_skok_docpro.js czyta wpis sessionStorage
  // „vilda:gh-jump”: strażnik niezapisanych zmian, ramki powłoki, „Odtwórz zapis” bez okna wyboru), a monitor
  // (obesity_therapy_monitor.js, obesityTherapyMonitorSkok) otwiera punkt do edycji, wypełnia pola z usuniętego wpisu
  // albo szykuje nowe Włączenie. Tylko „Włączenie w DocPro” pyta „Nowy pomiar / Odtwórz zapis” — nowy cykl zwykle
  // zaczyna się na nowej wizycie. Sam przycisk niczego nie zapisuje. Powód widać pod przyciskiem (dawniej tylko dymek).
  var POWODY_KROTKIE = Object.freeze({
    wlaczenie: 'Od Włączenia zależą cykl, ocena wg ChPL i listy pacjentów.',
    zakonczenie: 'Od Zakończenia zależą cykl i listy pacjentów.',
    'pierwszy-wpis': 'To pierwszy wpis cyklu — od niego zależą cykl i listy pacjentów.',
    'zmiana-leku': 'Ten wpis zmienia lek — od leku zależą ocena wg ChPL i listy pacjentów.'
  });

  function powodKrotki(ctx, wpis) {
    var powod = Dz().zmianaPrzebiegu(ctx.stan, wpis);
    return powod ? (POWODY_KROTKIE[powod] || POWODY_KROTKIE['zmiana-leku']) : null;
  }

  /** Cel skoku do monitora DocPro, szyfrowany przez istniejący transport „gh-jump”.
   *  Cel nie zawiera pomiarów; dane usuniętego wpisu monitor czyta z dziennika. */
  function celSkoku(patientId, tryb, wpis) {
    // Id punktu w monitorze = entryId wpisu dziennika; punkt z dawnej wizyty, jeszcze nieprzeniesiony, ma id z migawki.
    var id = wpis ? (wpis.entryId || (wpis.punkt && wpis.punkt.id)) : null;
    return { patientId: String(patientId), obesity: { tryb: tryb, entryId: id != null && id !== '' ? String(id) : null }, ts: Date.now() };
  }

  /** Encrypt while this exact native card still owns the action; only its private capability may close it. */
  async function doDocPro(ctx, tryb, wpis) {
    if (!aktualny(ctx)) return false;
    var transport = w.VildaUiIntents, caller = null, card = null, receipt = null, closedByMe = false;
    try {
      if (!transport || transport.version !== 1 || typeof ctx.captureNavigation !== 'function') throw new Error('navigation-unavailable');
      card = ctx.captureNavigation();
      if (!card || typeof card.isCurrent !== 'function' || !card.isCurrent()) return false;
      caller = transport.captureCallerScope();
      var scope = Object.freeze({ isCurrent: function () { return card.isCurrent() && (closedByMe || caller.isCurrent()); } });
      receipt = await transport.prepare('gh-jump', celSkoku(ctx.patientId, tryb, wpis), scope);
      if (!aktualny(ctx) || !receipt.current()) { receipt.discardExact(); return false; }
      if (typeof w.vildaGhJumpConsumeSoon === 'function') {
        // Quietly retire only the captured card's sentinel. Generic Back and
        // replacement-card cancellation remain normal caller-scope boundaries.
        if (!card.closeForNavigation()) { receipt.discardExact(); return false; }
        closedByMe = true;
        if (!receipt.current()) { receipt.discardExact(); return false; }
        w.vildaGhJumpConsumeSoon();
        return true;
      }
      // Other pages keep the native card and follow the existing DocPro route.
      if (!aktualny(ctx) || !receipt.current()) { receipt.discardExact(); return false; }
      var shell = null;
      try {
        var osadzona = w.document.documentElement.classList.contains('vilda-embedded');
        shell = osadzona && w.parent && w.parent !== w ? w.parent.VildaShell : null;
      } catch (_e) { /* standalone page */ }
      if (shell && typeof shell.navigate === 'function') shell.navigate('docpro', true);
      else w.location.href = 'docpro.html';
      return true;
    } catch (_e) {
      if (receipt) try { receipt.discardExact(); } catch (_ignored) { /* a newer intent owns the slot */ }
      if (aktualny(ctx) && typeof ctx.navigationError === 'function') ctx.navigationError('Nie udało się otworzyć monitora. Odśwież stronę i spróbuj ponownie.');
      return false;
    } finally {
      if (caller) caller.dispose();
      if (card && typeof card.dispose === 'function') card.dispose();
    }
  }

  /**
   * Okno „+ Kontynuacja”. Skąd pomiar: z otwartej wizyty (z formularza, tylko do odczytu), od pacjenta albo wcześniejszy z gabinetu;
   * bez otwartej wizyty tylko od pacjenta. „Popraw” to oknoZdarzenia.
   */
  function formularz(ctx) {
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx)) return null;
    var dostepny = dostep(ctx, {});
    if (dostepny.blokada === 'zajeta') {
      if (ctx.msgDodaj) komunikat(ctx.msgDodaj, 'err', odmowaDostepu(dostepny, 'dodaj').message);
      return null;
    }
    if (ctx.msgDodaj && ctx.msgDodaj !== ctx.msg) komunikat(ctx.msgDodaj, '', '');
    if (Wi()) Wi().zapomnij(ctx.patientId);
    odswiezKomunikat(ctx);
    var stan = ctx.stan;
    var ostatni = ostatniPunkt(stan);
    // Lek i dawka: z ostatniego wpisu sprzed daty pomiaru (podpowiedz niżej).
    var lekPunkt = ostatni;
    var otwarta = dostepny.wizyta;
    var pomiar = otwarta ? Wi().pomiarWizyty(otwarta) : { gotowy: false };
    var zajety = !!otwarta && !!Dz().wpisZPomiaremWizyty(stan, otwarta.visitId, null, 'continue');

    var pDate = el('input', { type: 'date', id: 'vdoDate', class: 'vdo-input', 'aria-required': 'true', 'aria-describedby': 'vdoDateHint vdoDateErr' });
    var dateErr = el('span', { id: 'vdoDateErr', class: 'vdo-err', hidden: true });
    var pW = el('input', { type: 'text', inputmode: 'decimal', id: 'vdoW', class: 'vdo-input vdo-num', 'aria-required': 'true', 'aria-describedby': 'vdoWErr vdoWDelta' });
    var wErr = el('span', { id: 'vdoWErr', class: 'vdo-err', hidden: true });
    var wDelta = el('span', { id: 'vdoWDelta', class: 'vdo-hint' });
    var pH = el('input', { type: 'text', inputmode: 'decimal', id: 'vdoH', class: 'vdo-input vdo-num', placeholder: 'np. 163,5', 'aria-describedby': 'vdoHErr vdoHInfo' });
    var hErr = el('span', { id: 'vdoHErr', class: 'vdo-err', hidden: true });
    var hInfo = el('span', { id: 'vdoHInfo', class: 'vdo-info', hidden: true });
    var pDose = el('input', { type: 'text', id: 'vdoDose', class: 'vdo-input', 'aria-describedby': 'vdoDoseHint' });
    var pNote = el('textarea', { id: 'vdoNote', class: 'vdo-input', rows: '2', placeholder: 'np. recepta wysłana' });
    var msg = el('div', { class: 'vdo-msg', role: 'status', 'aria-live': 'polite', hidden: true });
    var zapisz = el('button', { type: 'submit', class: 'vilda-auth-btn vilda-auth-btn-primary', text: 'Zapisz wpis' });
    var anuluj = el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-ghost', text: 'Anuluj' });

    function wstawPomiar(dateISO, masa, wzrost) {
      pDate.value = dateISO || '';
      pW.value = masa != null ? String(masa).replace('.', ',') : '';
      pH.value = wzrost > 0 ? String(wzrost).replace('.', ',') : '';
    }
    // Dawka z ostatniego wpisu z przecinkiem dziesiętnym (P-OTYLOSC-DAWKA).
    if (ostatni) pDose.value = Dz().dawkaPL(ostatni.dose);

    var lekTekst = lekPunkt ? nazwaLeku(lekPunkt) : '';
    var lekNazwa = el('span', { class: 'vdo-value', text: lekTekst || '—' });
    var lekSkad = el('span', { class: 'vdo-hint', text: 'Z ostatniego wpisu.' + gdzieZmianaLeku() });
    var dawkaSkad = ostatni ? el('span', { class: 'vdo-hint', text: 'Podpowiedziana z wpisu ' + zDnia(ostatni.dateISO) + '.' }) : null;
    var podtytul = function () { return (ctx.nazwa ? ctx.nazwa + ' · ' : '') + (lekTekst || 'leczenie otyłości'); };
    var skad = otwarta ? Wi().wyborPomiaru({ starsza: otwarta.starsza, pomiar: pomiar, zajety: zajety, naZmiane: zmianaZrodla }) : null;
    var zdanie = el('p', { class: 'vdo-hint', text: skad ? '' : Wi() ? Wi().zdanieBezWizyty(ctx.prezentacja) : 'Pomiar podany przez pacjenta.' });
    var zWizyty = el('span', { class: 'vdo-value vdo-skad-pomiar' });
    var zWizytyOpis = el('span', { class: 'vdo-hint' }), zWizytyInfo = el('span', { class: 'vdo-info', hidden: true });
    var blokWizyty = el('div', { class: 'vdo-field' }, [el('span', { class: 'vdo-label', text: 'Pomiar z tej wizyty' }), zWizyty, zWizytyOpis, zWizytyInfo]);
    var uwaga = el('p', { class: 'vdo-note' });
    var pola = [
      el('div', { class: 'vdo-field' }, [
        el('label', { for: 'vdoDate', class: 'vdo-label' }, ['Data pomiaru ', el('span', { class: 'vdo-req', 'aria-hidden': 'true', text: '*' })]),
        pDate,
        el('span', { id: 'vdoDateHint', class: 'vdo-hint', text: 'Dzień ważenia, nie dzień wpisu.' }),
        dateErr
      ]),
      el('fieldset', { class: 'vdo-fieldset' }, [
        el('legend', {}, ['Masa ciała ', el('span', { class: 'vdo-req', 'aria-hidden': 'true', text: '*' })]),
        el('div', { class: 'vdo-row' }, [el('label', { for: 'vdoW', class: 'vdo-sr', text: 'Masa ciała w kg' }), pW, el('span', { class: 'vdo-unit', text: 'kg' })]),
        wDelta, wErr
      ]),
      el('fieldset', { class: 'vdo-fieldset' }, [
        el('legend', {}, ['Wzrost ', el('span', { class: 'vdo-opt', text: '(opcjonalnie)' })]),
        el('div', { class: 'vdo-row' }, [el('label', { for: 'vdoH', class: 'vdo-sr', text: 'Wzrost w cm' }), pH, el('span', { class: 'vdo-unit', text: 'cm' })]),
        hInfo, hErr
      ])
    ];
    // Bez daty urodzenia i bez wcześniejszego wpisu z wiekiem lekarz podaje wiek sam (etap 5).
    var wiekPole = zdarzeniaWKarcie() ? poleWieku() : null;
    if (wiekPole) { wiekPole.opisz('pomiaru'); wiekPole.pola.forEach(function (x) { x.value = ''; }); wiekPole.wezel.hidden = true; }
    var forma = el('form', { class: 'vdo-form', novalidate: true }, [skad ? skad.wezel : null, zdanie, blokWizyty].concat(pola, wiekPole ? [wiekPole.wezel] : [], [
      el('div', { class: 'vdo-grid2' }, [
        el('div', { class: 'vdo-field' }, [
          el('span', { class: 'vdo-label', text: 'Lek' }),
          lekNazwa,
          lekSkad
        ]),
        el('div', { class: 'vdo-field' }, [
          el('label', { for: 'vdoDose', class: 'vdo-label', text: 'Dawka' }),
          pDose,
          dawkaSkad,
          // Z44 (d): dopisków („lek odstawiono”) Karta nie odczyta i wstrzyma „kontynuować” i „odstawić”.
          el('span', { id: 'vdoDoseHint', class: 'vdo-hint', text: 'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.' })
        ])
      ]),
      el('div', { class: 'vdo-field' }, [
        el('label', { for: 'vdoNote', class: 'vdo-label' }, ['Komentarz ', el('span', { class: 'vdo-opt', text: '(opcjonalnie)' })]),
        pNote
      ]),
      uwaga,
      msg,
      el('div', { class: 'vdo-actions' }, [anuluj, zapisz])
    ]));

    function bierzePomiar() { return !!skad && skad.wartosc() === 'wizyta'; }
    function zrodlo() { return skad && skad.wartosc() !== 'pacjent' ? 'gabinet' : 'pacjent'; }
    /** Pola albo pomiar wizyty, zdanie o źródle i notka według tego, skąd jest pomiar. */
    function ustawTryb() {
      var tak = bierzePomiar();
      pola.forEach(function (x) { x.hidden = tak; });
      blokWizyty.hidden = !tak;
      if (tak) { wstawPomiar(pomiar.dateISO, pomiar.masa, pomiar.wzrost); zWizyty.textContent = Wi().opisPomiaru(pomiar); }
      zdanie.hidden = tak || !zdanie.textContent;
      uwaga.textContent = zrodlo() === 'pacjent' || !otwarta
        ? 'Wpis zapisuje się od razu w dzienniku leczenia, także na innych Twoich urządzeniach. Nie tworzy wizyty i nie zmienia pomiarów z gabinetu.'
        : Wi().notka(otwarta, pomiar);
    }
    ustawTryb();

    var o = okno('Nowy wpis leczenia — Kontynuacja',
      podtytul(), forma, { fokus: !bierzePomiar() ? pDate : skad ? skad.zaznaczony() : pDose, homeContext: ctx.homeContext,
        niezapisane: function () { return zapisywanie || niepewne || zmienione(); }, zapisywanie: function () { return zapisywanie; } });
    if (!o) return null;
    anuluj.addEventListener('click', o.zamknij);

    // Niezapisane zmiany: pola inne niż po otwarciu albo inne źródło. Podstawiony pomiar i podpowiedziana dawka zmianą nie są.
    var zapisywanie = false, niepewne = false, naStart = null;
    function wartosciOkna() { return JSON.stringify([skad ? skad.wartosc() : '', bierzePomiar() ? '' : [pDate.value, pW.value, pH.value], dawkaReczna ? pDose.value : null, pNote.value].concat(wiekPole ? wiekPole.tekst() : [])); }
    function zmienione() { return naStart !== null && wartosciOkna() !== naStart; }

    // Dawki wpisanej ręcznie zmiana daty nie nadpisuje. Taka sama jak podpowiedź ręczna nie jest. lekDawki — lek, przy którym ją wpisano.
    var dawkaReczna = false, zPodpowiedzi = '', opisPodpowiedzi = '', lekDawki = null;
    /** Ostatni wpis z dnia pomiaru z tym samym lekiem i inną dawką niż w polu; podpowiedź go pomija, więc okno o nim mówi. */
    function dawkaTegoDnia() {
      var data = pDate.value, p = data ? stan.punkty.filter(function (x) { return x.dateISO === data && x.type !== 'end'; }).slice(-1)[0] : null;
      var dawka = p && nazwaLeku(p) === nazwaLeku(lekPunkt) ? Dz().dawkaPL(p.dose) : '';
      return dawka && dawka !== Dz().dawkaPL(pDose.value.trim()) ? 'Wpis z tego dnia ma dawkę ' + dawka.replace(/\.$/, '') + '.' : '';
    }
    function pokazOpisDawki() {
      dawkaSkad.textContent = [dawkaReczna ? '' : opisPodpowiedzi, dawkaTegoDnia()].filter(Boolean).join(' ');
      dawkaSkad.hidden = !dawkaSkad.textContent;
    }
    pDose.addEventListener('input', function () {
      dawkaReczna = !ostatni || pDose.value !== zPodpowiedzi;
      lekDawki = lekPunkt;
      if (dawkaSkad) pokazOpisDawki();
    });
    // Lek zmienia „Zmień lek” pod „Więcej”; gdzie ten przycisk nie działa, okno o nim nie mówi.
    function gdzieZmianaLeku() { return Wi() && Wi().dostepZdarzen(ctx).ok ? ' Zmiana leku: przycisk „Więcej”.' : ''; }
    function podpowiedz() {
      if (!ostatni) return;
      var data = pDate.value, z = Dz().wpisDoPodpowiedzi(stan, data);
      // Przed pierwszym wpisem dawki nie podpowiadamy, a lek (Karta nie ma jego listy) jest z najbliższego późniejszego wpisu.
      lekPunkt = z || stan.punkty.filter(function (p) { return p.dateISO >= data; })[0] || ostatni;
      lekTekst = nazwaLeku(lekPunkt);
      lekNazwa.textContent = lekTekst || '—';
      lekSkad.textContent = (lekPunkt === ostatni && !(data && data <= ostatni.dateISO) ? 'Z ostatniego wpisu' : 'Z wpisu ' + zDnia(lekPunkt.dateISO)) + '.' + gdzieZmianaLeku();
      o.panel.querySelector('.vdo-dialog-sub').textContent = podtytul();
      zPodpowiedzi = z ? Dz().dawkaPL(z.dose) : '';
      opisPodpowiedzi = z ? 'Podpowiedziana z wpisu ' + zDnia(z.dateISO) + '.' : '';
      if (!dawkaReczna) pDose.value = zPodpowiedzi;
      pokazOpisDawki();
    }
    /** Pytanie, gdy zmiana daty zmieniła substancję pod dawką wpisaną ręcznie; null — nie ma o co pytać. */
    function pytanieODawke(k) {
      var c = Cy();
      if (!dawkaReczna || !k.dose || !lekDawki || !c || typeof c.substancja !== 'function') return null;
      var przed = c.substancja(lekDawki), teraz = c.substancja(k);
      return przed && teraz && przed !== teraz
        ? 'Dawkę „' + k.dose + '” wpisano przy leku ' + nazwaLeku(lekDawki) + ', a dla tej daty lek to ' + nazwaLeku(k) + '. Zapisać mimo to?' : null;
    }
    podpowiedz();
    // Przed odswiezPodpowiedzi: okno oceny ChPL liczy się z leku i dawki.
    ['input', 'change'].forEach(function (zdarzenie) { pDate.addEventListener(zdarzenie, podpowiedz); });

    function kandydat() {
      var date = pDate.value;
      var pewny = Dz().ZDARZENIA_W_KARCIE; // bez wieku 0 i bez wieku późniejszego wpisu
      var wiek = Dz()[pewny ? 'wiekDoWpisu' : 'wiekNaDzien'](date, { urodzenieISO: ctx.urodzenieISO, punkty: stan.punkty });
      if (!wiek && wiekPole && !wiekPole.wezel.hidden) wiek = wiekPole.wartosc();
      if (!wiek && ostatni && !pewny) wiek = { ageYears: ostatni.ageYears, ageMonths: ostatni.ageMonths };
      var h = liczbaZPola(pH.value);
      return {
        id: 'vdo-kandydat',
        type: 'continue',
        dateISO: date,
        ageYears: wiek ? wiek.ageYears : 0,
        ageMonths: wiek ? wiek.ageMonths : 0,
        weight: liczbaZPola(pW.value),
        weightSource: zrodlo(),
        height: h > 0 ? h : null,
        heightSource: h > 0 ? zrodlo() : null,
        drug: lekPunkt ? lekPunkt.drug || '' : '',
        substance: lekPunkt ? lekPunkt.substance || '' : '',
        dose: pDose.value.trim(),
        comment: pNote.value.trim()
      };
    }

    function przedUrodzeniem() { return !!(ctx.urodzenieISO && pDate.value && pDate.value < ctx.urodzenieISO); }
    function odswiezPodpowiedzi() {
      if (wiekPole) wiekPole.wezel.hidden = !pDate.value || przedUrodzeniem() || !!Dz().wiekDoWpisu(pDate.value, { urodzenieISO: ctx.urodzenieISO, punkty: stan.punkty });
      var k = kandydat();
      var poprzedni = null;
      stan.punkty.forEach(function (p) {
        if (p.id === k.id || !p.dateISO || !k.dateISO || p.dateISO >= k.dateISO) return;
        poprzedni = p;
      });
      wDelta.textContent = poprzedni && k.weight > 0
        ? 'Od wpisu z ' + dataPL(poprzedni.dateISO) + ': ' + (k.weight - poprzedni.weight >= 0 ? '+' : '−') + liczbaPL(Math.abs(k.weight - poprzedni.weight), 1) + ' kg.'
        : '';
      var tekst = podpowiedzOkna(stan, k, null, bierzePomiar());
      [hInfo, zWizytyInfo].forEach(function (x) { x.textContent = tekst || ''; x.hidden = !tekst; });
      if (bierzePomiar()) zWizytyOpis.textContent = [wDelta.textContent, 'Pomiar poprawisz w Analizie.'].filter(Boolean).join(' ');
    }
    // Także dawka: od niej liczy się okno oceny wg ChPL (P-OCENA-OD-DAWKI).
    [pDate, pW, pH, pDose].forEach(function (p) { p.addEventListener('input', odswiezPodpowiedzi); p.addEventListener('change', odswiezPodpowiedzi); });
    if (wiekPole) wiekPole.pola.forEach(function (p) { p.addEventListener('input', function () { blad(wiekPole.lata, wiekPole.blad, ''); odswiezPodpowiedzi(); }); });
    odswiezPodpowiedzi();
    naStart = wartosciOkna();

    // Okno otwarte tuż po otwarciu wizyty: jej formularz jeszcze się wczytuje. Gdy będzie gotowy, okno bierze pomiar samo; po zmianach
    // lekarza tylko odblokowuje „Z tej wizyty”.
    if (otwarta && !pomiar.gotowy) Wi().gotowyPomiar(otwarta).then(function (teraz) {
      if (!teraz.gotowy || zapisywanie || !o.isCurrent()) return;
      var nietkniete = !zmienione();
      pomiar = teraz;
      skad.odswiez(pomiar);
      if (nietkniete && Wi().maPomiar(pomiar) && !zajety) skad.ustaw('wizyta');
      ustawTryb();
      podpowiedz();
      odswiezPodpowiedzi();
      if (!nietkniete) return;
      naStart = wartosciOkna();
      if (bierzePomiar() && pola[0].contains(doc().activeElement)) { try { skad.zaznaczony().focus(); } catch (_e) { /* brak fokusu */ } }
    });

    var potwierdzenia = {};
    /** Lekarz wybrał inne źródło: data, masa i wzrost od nowa; dawka wpisana ręcznie i komentarz zostają. */
    function zmianaZrodla() {
      wstawPomiar('', null, null);
      potwierdzenia = {};
      blad(pDate, dateErr, ''); blad(pW, wErr, ''); blad(pH, hErr, '');
      komunikat(msg, '', '');
      ustawTryb();
      podpowiedz();
      odswiezPodpowiedzi();
    }
    /** Pomiar wizyty czytany jeszcze raz przed zapisem: null — ten sam co na ekranie, inaczej tekst odmowy i nowe wartości w oknie. */
    function sprawdzPomiar(teraz) {
      if (!teraz.gotowy) return Wi().POMIAR_NIEGOTOWY;
      if (Wi().tenSamPomiar(teraz, pomiar)) return null;
      pomiar = teraz;
      potwierdzenia = {};
      skad.odswiez(pomiar);
      wstawPomiar('', null, null);
      ustawTryb();
      podpowiedz();
      odswiezPodpowiedzi();
      return 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.';
    }

    function blad(pole, span, tekst) {
      span.textContent = tekst || '';
      span.hidden = !tekst;
      if (tekst) pole.setAttribute('aria-invalid', 'true'); else pole.removeAttribute('aria-invalid');
    }

    // Jeden plan na całe działanie (dawne punkty + wpis), z wersjami, które lekarz ma na ekranie. Ponowienie po
    // przerwanym zapisie idzie tym samym planem, więc nie tworzy drugiej wersji; nowy powstaje po zmianie danych.
    var plan = null, planDla = '';
    function planWpisu(k, wizyta) {
      var tresc = JSON.stringify([k, wizyta]); // z wizytą: ponowienie w innej wizycie nie może iść ze starym oznaczeniem
      if (!plan || planDla !== tresc) {
        plan = Dz().planDzialania(stan, ctx.patientId, { rodzaj: 'dodaj', dane: k },
          { wizyta: wizyta || null, bezWieku: !Dz().ZDARZENIA_W_KARCIE });
        planDla = tresc;
      }
      return plan;
    }
    function proba(ev) {
      if (ev) ev.preventDefault();
      if (zapisywanie || (ctx.homeContext && (!aktualny(ctx) || !o.isCurrent()))) return;
      komunikat(msg, '', '');
      var pomiarInny = bierzePomiar() ? sprawdzPomiar(Wi().pomiarWizyty(otwarta)) : null;
      if (pomiarInny) { komunikat(msg, 'err', pomiarInny); return; }
      var k = kandydat();
      var ok = true;
      var zlaData = !k.dateISO ? 'Podaj datę pomiaru, np. ' + dataPL(Dz().dzisISO()) + '.'
        : skad && skad.wartosc() === 'wczesniejszy' && !pomiar.bezDaty && k.dateISO >= (pomiar.dateISO || otwarta.wiazanie.visitContext.clinicalDateISO)
          ? 'To data pomiaru z tej wizyty albo późniejsza. Podaj wcześniejszą datę albo wybierz „Z tej wizyty”.' : '';
      blad(pDate, dateErr, zlaData);
      if (zlaData) ok = false;
      var w8 = k.weight, wZla = !(w8 > 0 && w8 <= 500);
      var hRaw = liczbaZPola(pH.value);
      var hZly = hRaw !== null && !(hRaw > 0 && hRaw <= 260);
      // Pomiar wizyty nie ma w oknie pól, więc o złej wartości mówi komunikat.
      if (bierzePomiar() && (wZla || hZly)) { komunikat(msg, 'err', Wi().pozaZakresem(wZla ? w8 : null, hZly ? hRaw : null)); return; }
      blad(pW, wErr, wZla ? 'Podaj masę ciała w kg, np. 74,3.' : '');
      if (wZla) ok = false;
      blad(pH, hErr, hZly ? 'Wzrost: wpisz liczbę w cm (np. 163,5) albo zostaw pole puste.' : '');
      if (hZly) ok = false;
      if (!ok) {
        var pierwszy = forma.querySelector('[aria-invalid="true"]');
        try { if (pierwszy) pierwszy.focus(); } catch (_e) { /* brak fokusu */ }
        return;
      }
      if (wiekPole) {
        var bezWieku = !Dz().maWiek(k), sprzedUrodzenia = bezWieku && przedUrodzeniem();
        blad(wiekPole.lata, wiekPole.blad, bezWieku && !sprzedUrodzenia ? PODAJ_WIEK : '');
        if (sprzedUrodzenia && bierzePomiar()) { komunikat(msg, 'err', PRZED_URODZENIEM); return; }
        if (sprzedUrodzenia) blad(pDate, dateErr, PRZED_URODZENIEM);
        if (bezWieku) { try { (sprzedUrodzenia ? pDate : wiekPole.lata).focus(); } catch (_e) { /* brak fokusu */ } return; }
      }
      // Reguły cykli na liście z dziennika (R1–R9).
      var c = Cy();
      if (c) {
        var r;
        try { r = c.sprawdz(stan.punkty, { rodzaj: 'dodaj', punkt: k }); } catch (_e) { r = null; }
        if (r && !r.ok) {
          komunikat(msg, 'err', r.wybor ? DATA_POZA_CYKLEM : r.komunikat || 'Tego wpisu nie da się zapisać w tym miejscu cyklu.');
          return;
        }
      }
      var oDawke = pytanieODawke(k);
      if (oDawke && potwierdzenia.dawka !== oDawke) {
        komunikat(msg, 'warn', oDawke, [
          { etykieta: 'Popraw dawkę', run: function () { komunikat(msg, '', ''); pDose.focus(); } },
          { etykieta: 'Zapisz mimo to', glowny: true, run: function () { potwierdzenia.dawka = oDawke; proba(); } }
        ]);
        return;
      }
      var dzis = Dz().dzisISO();
      if (k.dateISO > dzis && !potwierdzenia.przyszlosc) {
        komunikat(msg, 'warn', 'Data pomiaru (' + dataPL(k.dateISO) + ') jest z przyszłości. Zapisać mimo to?', [
          { etykieta: 'Popraw datę', run: function () { komunikat(msg, '', ''); pDate.focus(); } },
          { etykieta: 'Zapisz mimo to', glowny: true, run: function () { potwierdzenia.przyszlosc = true; proba(); } }
        ]);
        return;
      }
      var dup = Dz().duplikat(stan, k, null);
      if (dup && !potwierdzenia.duplikat) {
        komunikat(msg, 'warn', 'Możliwy duplikat — ' + dataPL(dup.punkt.dateISO) + ' jest już wpis ' + liczbaPL(dup.punkt.weight, 1) +
          ' kg (' + (dup.punkt.weightSource || 'gabinet') + '). Zapisać drugi?', [
          { etykieta: 'Nie zapisuj', run: o.zamknij },
          { etykieta: 'Zapisz mimo to', glowny: true, run: function () { potwierdzenia.duplikat = true; proba(); } }
        ]);
        return;
      }
      zapisz.disabled = true;
      anuluj.disabled = true;
      zapisywanie = true;
      niepewne = false;
      zapisz.textContent = 'Zapisywanie…';
      var bierze = bierzePomiar();
      zapiszWpis(ctx, k, function (wizyta) { return planWpisu(k, wizyta); }, {
        czynnosc: 'dodaj', otwarta: otwarta, pomiar: bierze,
        sprawdz: bierze ? function () { return Wi().gotowyPomiar(otwarta).then(sprawdzPomiar); } : null,
        po: !Wi() ? null : function (zapisany, dolaczono) {
          Wi().poDodaniu({ patientId: ctx.patientId, entryId: zapisany.entryId, dateISO: k.dateISO, naKoniec: dolaczono });
        }
      }).then(function () {
        zapisywanie = false;
        o.zamknij();
      }).catch(function (e) {
        var tekst = e && e.forUser ? e.message : 'Nie zapisano wpisu: ' + (e && e.message ? e.message : 'błąd zapisu') + ' Spróbuj ponownie.';
        zapisywanie = false;
        niepewne = !(e && e.forUser);
        zapisz.disabled = false;
        anuluj.disabled = false;
        zapisz.textContent = 'Zapisz wpis';
        // Okno zamknięte razem z Kartą w trakcie zapisu: o nieudanym zapisie mówi sekcja.
        if (!o.isCurrent()) { pokazBlad(ctx, tekst); return; }
        // Nowa wizyta mogła się już zapisać, choć wpis nie: notka nie może znów obiecywać jej zapisu.
        if (otwarta && otwarta.nowa) { otwarta.nowa = Wi().nadalNowa(ctx, otwarta); ustawTryb(); }
        try { zapisz.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
        komunikat(msg, 'err', tekst);
      });
    }
    forma.addEventListener('submit', proba);
    return o;
  }

  // ── Okna zdarzeń przebiegu (etap 5, docs/OTYLOSC_ETAP5_USTALENIA.md) ─────────────────────────────

  var ZDARZENIA = Object.freeze({
    wlacz: { tytul: 'Włączenie leczenia', data: 'włączenia', zapisz: 'Zapisz Włączenie' },
    dopisz: { tytul: 'Dopisz Włączenie', data: 'włączenia', zapisz: 'Zapisz Włączenie' },
    zmien: { tytul: 'Zmień lek', data: 'zmiany leku', zapisz: 'Zmień lek' },
    zakoncz: { tytul: 'Zakończ leczenie', data: 'zakończenia', zapisz: 'Zakończ leczenie' }
  });
  // Okno „Popraw” (etap 6, docs/OTYLOSC_ETAP6_USTALENIA.md § 2). Rodzaju wpisu nie zmienia.
  var POPRAW = Object.freeze({
    start: { tytul: 'Popraw Włączenie', data: 'włączenia', zapisz: 'Zapisz zmiany' },
    end: { tytul: 'Popraw Zakończenie', data: 'zakończenia', zapisz: 'Zapisz zmiany' },
    'continue': { tytul: 'Popraw Kontynuację', data: 'pomiaru', zapisz: 'Zapisz zmiany' }
  });
  var ZMIENISZ_W_WIZYCIE = 'Zmienisz w nowej albo ostatnio założonej wizycie.', ZMIENISZ_W_GABINECIE = 'Zmienisz w Gabinecie, w otwartej wizycie.';
  var WIZYTA_PO_ZMIANIE = 'Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.';
  var NIEPEWNE = 'Nie wiadomo, czy zmiana się zapisała. Spróbuj ponownie.';
  // Wpis albo skutek zmiany jest inny niż ten, który pokazało okno. Także odmowa reguł: przed otwarciem zapisu okno sprawdziło je na swoich wpisach.
  var INNY_NIZ_W_OKNIE = /^(wpis-zmieniony|skutek-zmieniony|usuniety|uniewazniony|konflikt|brak-wpisu|wczesniejszy|z-tej-wizyty|nie-z-tej-wizyty|reguly|inny-cykl)$/;
  var ZLY_ZEGAR = 'Ostatnia wizyta ma późniejszą godzinę zapisu niż ten komputer. Sprawdź datę i godzinę.';
  // Dlaczego przycisk jest nieaktywny; stoi stale pod nim. W „Tylko odczyt” u pacjenta z wpisami przycisków nie ma, więc i powodu.
  var POWOD_ZDARZENIA = Object.freeze({
    trwa: { okno: 'Lek zmienisz i leczenie zakończysz w Gabinecie, w otwartej wizycie.',
      starsza: 'Lek zmienisz i leczenie zakończysz w nowej albo ostatnio założonej wizycie.', zegar: ZLY_ZEGAR },
    wlaczenie: { okno: 'Włączenie dodasz w Gabinecie, w otwartej wizycie.', starsza: 'Włączenie dodasz w nowej albo ostatnio założonej wizycie.',
      'poza-wizyta': 'Włączenie dodasz w otwartej wizycie.', zegar: ZLY_ZEGAR }
  });
  var PODAJ_WIEK = 'Podaj wiek: lata i miesiące (0–11).';
  var PRZED_URODZENIEM = 'Data jest sprzed urodzenia pacjenta. Popraw ją.';
  var LECZENIE_ZMIENIONE = 'Lek albo dawka się zmieniły. Sprawdź dane w oknie i zapisz ponownie.';
  var POMIAR_ZMIENIONY = 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.';
  var BRAK_LEKOW = 'Nie wczytano listy leków. Odśwież stronę.';
  // Po połowie zmiany leku drugi wpis zapisze się przy ponowieniu tylko po tych kodach; po innych potrzebne jest nowe okno „+ Włączenie”.
  var DO_PONOWIENIA = /^(blad-zapisu|nie-wiadomo|zapis-trwa|zajeta|pomiar-niegotowy|pomiary-zmienione|wizyta-niezapisana)$/;
  var licznikPrzyciskow = 0;

  function zdarzeniaWKarcie() { return Dz().ZDARZENIA_W_KARCIE === true && !!Wi(); }
  /** Trwa zapis zdarzenia przebiegu: od wpisu do zapisanej wizyty. Następne działanie na wpisach czeka na wynik. */
  function trwaZdarzenie(ctx) { return zdarzeniaWKarcie() && Wi().trwaZdarzenie(ctx.patientId); }
  function lekiDane() { return w.VildaOtyloscLekiDane ? w.VildaOtyloscLekiDane.leki : []; }
  function latSlownie(n) { return n + (n === 1 ? ' rok' : /(^|[^1])[2-4]$/.test(n) ? ' lata' : ' lat'); }
  /** Czy lekarz widzi ten element: żaden z elementów nad nim nie jest ukryty. */
  function widoczny(x) {
    for (var y = x; y; y = y.parentNode) if (y.hidden) return false;
    return true;
  }

  /** Wiek podany ręcznie, gdy nie da się go ustalić (VildaDziennikOtylosci.wiekDoWpisu): { wezel, lata, blad, wartosc(), tekst(), pola }. */
  function poleWieku() {
    var napis = el('label', { for: 'vdoLata', class: 'vdo-label' });
    var lata = el('input', { type: 'text', inputmode: 'numeric', id: 'vdoLata', class: 'vdo-input vdo-num', 'aria-required': 'true', 'aria-describedby': 'vdoLataErr' });
    var mies = el('input', { type: 'text', inputmode: 'numeric', id: 'vdoMies', class: 'vdo-input vdo-num', 'aria-label': 'Wiek: miesiące', 'aria-describedby': 'vdoLataErr' });
    var blad = el('span', { id: 'vdoLataErr', class: 'vdo-err' });
    blad.hidden = true;
    return {
      wezel: el('div', { class: 'vdo-field vdo-wiek' }, [napis,
        el('div', { class: 'vdo-row' }, [lata, el('span', { class: 'vdo-unit', text: 'lat' }), mies, el('span', { class: 'vdo-unit', text: 'mies.' })]), blad]),
      lata: lata, blad: blad, pola: [lata, mies],
      opisz: function (dzien) { napis.textContent = 'Wiek w dniu ' + dzien; },
      tekst: function () { return [lata.value, mies.value].join('/'); },
      wartosc: function () {
        var l = lata.value.trim(), m = mies.value.trim() || '0';
        return /^\d{1,3}$/.test(l) && /^\d{1,2}$/.test(m) && +l <= 120 && +m <= 11 && +l + +m > 0 ? { ageYears: +l, ageMonths: +m } : null;
      }
    };
  }

  /**
   * Co okno wie o leczeniu z tej listy wpisów. koniec — data końca poprzedniego leczenia, pierwszy i ostatni — daty wpisów obecnego
   * cyklu ('' gdy nie ma); lek i dawka cyklu: dawne zapisy bywają z różnymi lekami, więc Zakończenie bierze lek ostatniego wpisu,
   * który go ma, a dopisywane Włączenie — pierwszego (innego reguły nie przyjmą); dawka tylko z wpisów z tym samym lekiem albo bez
   * leku; numer — cyklu, do którego trafi wpis (przy zmianie leku: Zakończenie).
   */
  function przebiegLeczenia(stan, co) {
    var cs = cykle(stan), cykl = co === 'wlacz' ? null : aktywnyCykl(stan), punkty = cykl ? cykl.punkty : [];
    var poprzedni = cs.filter(function (x) { return x !== cykl && x.zakonczenie; }).pop();
    var zLekiem = punkty.filter(function (p) { return nazwaLeku(p); });
    var lek = zLekiem[co === 'dopisz' ? 0 : zLekiem.length - 1] || null, nazwa = lek ? nazwaLeku(lek) : '';
    return {
      cykl: cykl, numer: cs.length + (co === 'wlacz' ? 1 : 0), koniec: poprzedni && poprzedni.zakonczenie.dateISO || '',
      pierwszy: punkty.length && punkty[0].dateISO || '', ostatni: punkty.length && punkty[punkty.length - 1].dateISO || '',
      lek: lek, nazwa: nazwa,
      dawka: punkty.reduce(function (r, p) { return p.dose && (!nazwaLeku(p) || nazwaLeku(p) === nazwa) ? p.dose : r; }, '')
    };
  }

  /**
   * Krótkie zdanie odmowy (ustalenia § 3): { pole: 'data' | 'wzrost' | null, tekst } albo null. `kod` — kod reguł albo null, gdy
   * pytamy tylko o datę. Ta sama pomyłka w dacie daje kilka różnych kodów, zależnie od dawnych wpisów, więc o zdaniu decyduje
   * porównanie dat, a kod dopiero po nim. `d`: dateISO, nieznana („Nie znam daty włączenia”), zWizyty, przebieg, komunikat reguł.
   */
  function odmowaZdarzenia(co, kod, d) {
    var x = d.przebieg, data = d.dateISO, wAnalizie = d.zWizyty ? ' Wpisz go w Analizie.' : ' Wpisz go w cm, np. 163,5.';
    if ((co === 'zakoncz' || co === 'zmien') && x.ostatni && ((data && data < x.ostatni) || kod === 'zakonczenie-nie-ostatnie' || kod === 'zakonczenie-bez-wizyt')) {
      return { pole: 'data', tekst: 'Ostatni wpis jest z ' + dataPL(x.ostatni) + '. Podaj tę datę albo późniejszą.' };
    }
    if (co === 'wlacz' && x.koniec && data && (data < x.koniec || (d.nieznana && data === x.koniec))) {
      return { pole: 'data', tekst: 'Poprzednie leczenie trwało do ' + dataPL(x.koniec) + '. Podaj ' + (d.nieznana ? 'późniejszą datę.' : 'tę datę albo późniejszą.') };
    }
    if (co === 'dopisz' && x.pierwszy && data && (data > x.pierwszy || (x.koniec && data < x.koniec))) {
      return { pole: 'data', tekst: 'Podaj datę ' + (x.koniec ? 'od ' + dataPL(x.koniec) + ' do ' : 'nie późniejszą niż ') + dataPL(x.pierwszy) + '.' };
    }
    if (!kod) return null;
    if (kod === 'brak-wzrostu') return { pole: 'wzrost', tekst: (co === 'zakoncz' ? 'Zakończenie u dziecka wymaga wzrostu.' : co === 'zmien' ? 'Zmiana leku wymaga wzrostu.' : 'Włączenie wymaga wzrostu.') + wAnalizie };
    if (kod === 'inny-cykl') return { pole: 'data', tekst: 'Ten wpis trafiłby do innego leczenia. Popraw datę.' };
    return { pole: null, tekst: d.komunikat || 'Nie zapisano. Spróbuj ponownie.' };
  }

  // ── Poprawka, usunięcie i przywrócenie: teksty i skutki (etap 6) ──

  /** Wizyta ma zmiany, których nie zapisano. */
  function niezapisaneZmiany() {
    try { return w.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty'; } catch (_e) { return false; }
  }

  /** Lek w dopełniaczu: nazwa na „-a” dostaje „-y”, pozostałe się nie odmieniają. */
  function lekaDopelniacz(p) { return nazwaLeku(p).replace(/a$/, 'y'); }
  /** „Zakończenie …” z nazwą leku. */
  function wpisZLekiem(p) { return [Dz().TYPY[p.type], lekaDopelniacz(p)].filter(Boolean).join(' '); }
  /** „Kontynuację z 09.06.2026” — biernik: „Popraw …”, „Usunięto …”. */
  function wpisZDnia(p) { return (p.type === 'continue' ? 'Kontynuację' : Dz().TYPY[p.type]) + ' ' + zDnia(p.dateISO); }
  /** Z dwóch wpisów zapisał się jeden. `nazwy` — wpisZLekiem kolejnych kroków. */
  function zdaniePolowy(czasownik, nazwy) {
    return function (r) {
      var nazwa = function (zapisany) { return nazwy[r.kroki.filter(function (k) { return k.zapisany === zapisany; })[0].ktory]; };
      return czasownik + ' tylko ' + nazwa(true) + '. ' + nazwa(false) + ' jeszcze nie.';
    };
  }
  /** Zmiana leku, w której jeden wpis ma dwie wersje: razem zmieni się dopiero po wyborze wersji. */
  function najpierwWersja(wpis) { return 'Najpierw wybierz wersję wpisu ' + wpisZLekiem(wpis.punkt) + '.'; }
  function numerWpisu(wpis) { return wpis.punkt ? wpis.punkt.id : wpis.entryId; }

  /** Sąsiedzi wpisu na liście: { cykle, cykl, poprzedni, nastepny — w cyklu; koniecPrzed — Zakończenie poprzedniego cyklu; wpisPo — pierwszy wpis następnego }. */
  function sasiedzi(punkty, id) {
    var cs = cykle({ punkty: punkty }), cykl = cs.filter(function (c) { return c.punkty.some(function (p) { return p.id === id; }); })[0];
    var n = cs.indexOf(cykl), i = cykl.punkty.map(function (p) { return p.id; }).indexOf(id);
    return { cykle: cs, cykl: cykl, poprzedni: cykl.punkty[i - 1] || null, nastepny: cykl.punkty[i + 1] || null,
      koniecPrzed: n > 0 && cs[n - 1].zakonczenie || null, wpisPo: cs[n + 1] && cs[n + 1].punkty[0] || null };
  }

  /**
   * Zdanie odmowy poprawki (§ 3): { pole, tekst }. Najpierw daty sąsiednich wpisów, bo ta sama pomyłka daje różne kody reguł, potem kod,
   * na końcu tekst reguł. `kroki` — jeden wpis albo oba wpisy zmiany leku, które sobie nie przeszkadzają; `r` — wynik sprawdzZmiany.
   */
  function odmowaPoprawki(stan, kroki, r, zWizyty) {
    var razem = kroki.map(function (k) { return numerWpisu(Dz().wpisPunktu(stan, k.id)); });
    var obcy = function (p) { return p && p.dateISO && razem.indexOf(p.id) < 0 ? p : null; };
    var data = function (tekst, kiedy) { return { pole: 'data', tekst: tekst + '. Podaj tę datę albo ' + kiedy + '.' }; };
    var najpierw = function (p) { return { pole: 'data', tekst: 'Najpierw popraw datę ' + (p.type === 'end' ? 'Zakończenia ' : 'Włączenia ') + lekaDopelniacz(p) + '.' }; };
    for (var i = 0; i < kroki.length; i++) {
      var p = Dz().wpisPunktu(stan, kroki[i].id).punkt, dzien = kroki[i].dane.dateISO, s = sasiedzi(stan.punkty, p.id);
      var koniec = obcy(s.koniecPrzed), po = obcy(s.wpisPo), poprzedni = obcy(s.poprzedni), nastepny = obcy(s.nastepny), wlaczenie = obcy(s.cykl.wlaczenie);
      if (p.type === 'start' && koniec && dzien < koniec.dateISO) {
        return koniec.dateISO === p.dateISO ? najpierw(koniec) : data('Poprzednie leczenie trwało do ' + dataPL(koniec.dateISO), 'późniejszą');
      }
      if (p.type === 'start' && nastepny && dzien > nastepny.dateISO) return data('Następny wpis jest z ' + dataPL(nastepny.dateISO), 'wcześniejszą');
      if (p.type === 'end' && poprzedni && dzien < poprzedni.dateISO) return data('Ostatni wpis jest z ' + dataPL(poprzedni.dateISO), 'późniejszą');
      if (p.type === 'end' && po && dzien > po.dateISO) {
        // Zakończenie bez daty stoi według wieku, więc mogło stanąć przed wpisem tego samego leczenia.
        if (!p.dateISO && po.type !== 'start') return { pole: 'data', tekst: 'Po tym Zakończeniu stoi już wpis z ' + dataPL(po.dateISO) + ', dlatego nie można zapisać późniejszej daty.' };
        return po.type === 'start' && po.dateISO === p.dateISO ? najpierw(po) : data('Następne leczenie zaczyna się ' + dataPL(po.dateISO), 'wcześniejszą');
      }
      if (p.type === 'continue' && r.odmowa.kod === 'przerwa') return { pole: 'data', tekst: 'Tego dnia leczenie było przerwane. Popraw datę.' };
      if (p.type === 'continue' && wlaczenie && dzien < wlaczenie.dateISO) return data('Włączenie jest z ' + dataPL(wlaczenie.dateISO), 'późniejszą');
    }
    if (r.odmowa.kod === 'brak-wzrostu') {
      return { pole: 'wzrost', tekst: (kroki[r.ktory].dane.type === 'end' ? 'Zakończenie u dziecka wymaga wzrostu.' : 'Włączenie wymaga wzrostu.') + (zWizyty ? ' Wpisz go w Analizie.' : ' Wpisz go w cm, np. 163,5.') };
    }
    return { pole: null, tekst: r.odmowa.komunikat || 'Nie zapisano. Spróbuj ponownie.' };
  }

  /**
   * Co się stanie po „Usuń” (§ 2): { ok: true, kroki, para, czego — „zmianę leku z …” albo „Zakończenie z …”, zdania, odwracalne } albo
   * { ok: false, para, powod } — dlaczego przycisk jest nieaktywny. Rozstrzygają reguły; zdania dobiera się po ich skutku na liście.
   * Zmiana leku z tej wizyty (`visitId`) usuwa się w całości. `rodzaj` 'uniewaznij' — to samo dla wcześniejszych zdarzeń: zmiana leku z
   * dalszymi wpisami nowego leku nie blokuje wtedy samego Włączenia.
   */
  function skutekUsuniecia(stan, wpis, visitId, rodzaj) {
    var uniewaznia = rodzaj === 'uniewaznij', usunac = uniewaznia ? 'unieważnić' : 'usunąć', usun = uniewaznia ? 'unieważnij' : 'usuń';
    var p = wpis.punkt, para = Dz().zmianaLeku(stan, numerWpisu(wpis), visitId), s = sasiedzi(stan.punkty, p.id);
    var krok = function (x) { return { rodzaj: uniewaznia ? 'uniewaznij' : 'usun', id: numerWpisu(x), widziane: Dz().widzianeWersje(x) }; };
    var nie = function (powod) { return { ok: false, para: para, powod: powod }; };
    var sporny = para && [para.zakonczenie, para.wlaczenie].filter(function (x) { return x.stan === 'konflikt'; })[0];
    if (sporny) return nie(najpierwWersja(sporny));
    // Zakończenie, przed którym nie ma już żadnego wpisu jego leczenia, usuwa się samo: Włączenie nowego leku jest dobre.
    if (para && p.type === 'end' && s.cykl.punkty[0].id === p.id) para = null;
    if (para && sasiedzi(stan.punkty, para.wlaczenie.punkt.id).cykl.punkty.length > 1) {
      if (!uniewaznia) return nie('Najpierw usuń późniejsze wpisy ' + lekaDopelniacz(para.wlaczenie.punkt) + '.');
      para = null;
    }
    var kroki = para ? [krok(para.wlaczenie), krok(para.zakonczenie)] : [krok(wpis)], r = Dz().sprawdzZmiany(stan, kroki);
    if (!r.ok) {
      if (p.type !== 'end' || !s.wpisPo) return nie(r.odmowa.komunikat || 'Tego wpisu nie da się ' + usunac + '.');
      // Rada tylko wtedy, gdy potem to Zakończenie naprawdę da się usunąć: w tej wizycie i według reguł.
      var po = Dz().wpisPunktu(stan, s.wpisPo.id), dodano = Dz().wizytaWpisu(po);
      var pomoze = po.punkt.type === 'start' && po.punkt.dateISO === p.dateISO && (!!dodano && dodano.visitId === visitId) !== uniewaznia && Dz().sprawdzZmiany(stan, [krok(po), krok(wpis)]).ok;
      return nie(pomoze ? 'Najpierw ' + usun + ' Włączenie ' + lekaDopelniacz(po.punkt) + ' z tego dnia.' : 'Po tym Zakończeniu jest następne leczenie, dlatego nie można go ' + usunac + '.');
    }
    var uwaga = r.wyniki.map(function (x) { return x.uwaga; }).filter(Boolean), zdania = [], koniec = para ? para.zakonczenie.punkt : p.type === 'end' ? p : null;
    var przed = koniec && sasiedzi(stan.punkty, koniec.id).poprzedni, zostalo = przed && cykle({ punkty: r.punkty });
    var cyklPo = przed && zostalo.filter(function (c) { return c.punkty.some(function (x) { return x.id === przed.id; }); })[0];
    if (para) zdania.push((uniewaznia ? 'Unieważni się ' : 'Usunie się ') + wpisZLekiem(para.zakonczenie.punkt) + ' i ' + wpisZLekiem(para.wlaczenie.punkt) + '.');
    if (uwaga.indexOf('scalenie') >= 0) {
      zdania.push('Oba cykle połączą się w jedno leczenie.' + (cyklPo && cyklPo.wlaczenie && cyklPo.wlaczenie.dateISO ? ' Ocena policzy się od ' + dataPL(cyklPo.wlaczenie.dateISO) + '.' : ''));
    } else if (cyklPo && cyklPo === zostalo[zostalo.length - 1] && cyklPo.stan !== 'zakonczony') {
      zdania.push('Leczenie ' + (lekaDopelniacz(koniec) || lekaDopelniacz(przed)) + ' będzie znowu aktywne.');
    } else if (!para && p.type === 'start' && s.cykl.punkty.length === 1 && s.koniecPrzed && s.koniecPrzed.dateISO === p.dateISO) {
      zdania.push('Leczenie ' + lekaDopelniacz(s.koniecPrzed) + ' pozostanie zakończone.');
    } else if (!para && s.cykl.punkty.length > 1 && uwaga.indexOf('utrata-wlaczenia') >= 0) zdania.push('Bez Włączenia ocena leczenia się wstrzyma.');
    // Powrót tą samą drogą co „Przywróć”: Zakończenie przed Włączeniem. Zwykła Kontynuacja nie zaczyna przy tym cyklu bez Włączenia.
    var przebiegowy = !!Dz().zmianaPrzebiegu(stan, wpis), lista = r.punkty;
    var odwracalne = (para ? [para.zakonczenie, para.wlaczenie] : [wpis]).every(function (x) {
      var powrot = Cy().sprawdz(lista, { rodzaj: 'dodaj', punkt: Object.assign({}, x.punkt), przywracany: true }, { bezWlaczenia: przebiegowy });
      if (powrot.ok) lista = Cy().ulozListe(powrot.punkty, null);
      return powrot.ok;
    });
    return { ok: true, kroki: kroki, para: para, czego: para ? 'zmianę leku ' + zDnia(p.dateISO) : wpisZDnia(p), zdania: zdania, odwracalne: odwracalne };
  }

  /**
   * Wiersze „Usuniętych wpisów” z dziennika: [{ wpisy, para, opis, kiedy }]; zmiana leku usunięta w wizycie `visitId` to jeden wiersz.
   * Rozpoznaje ją dziennik (zmianaLeku), więc po odświeżeniu strony wiersz jest nadal jeden.
   */
  function wierszeUsunietych(stan, visitId) {
    var byly = [];
    return stan.wpisy.filter(function (x) { return x.stan === 'usuniety'; }).map(function (x) {
      if (byly.indexOf(x) >= 0) return null;
      var d = x.biezaca.dane, u = x.uniewaznienie, para = visitId && !u ? Dz().zmianaLeku(stan, x.entryId, visitId) : null;
      var wpisy = para ? [para.zakonczenie, para.wlaczenie] : [x];
      byly = byly.concat(wpisy);
      var chwila = Date.parse(x.biezaca.createdAtISO || ''), dzien = u ? u.dzienISO : isFinite(chwila) ? Dz().dzisISO(new Date(chwila)) : '';
      return { wpisy: wpisy, para: para, opis: (dataPL(d.dateISO) || 'bez daty') + ' · ' + (para
        ? 'Zmiana leku: ' + nazwaLeku(para.zakonczenie.biezaca.dane) + ' → ' + nazwaLeku(para.wlaczenie.biezaca.dane)
        : Dz().TYPY[d.type] + ' · ' + liczbaPL(d.weight, 1) + ' kg'),
      kiedy: [(u ? 'unieważniono' : 'usunięto') + (dzien ? ' ' + dataPL(dzien) : ''), u ? Dz().opisPrzyczyny(u) : ''].filter(Boolean).join(' · ') };
    }).filter(Boolean);
  }

  /** Leczenie, do którego należy zapisany wpis: jak przebiegLeczenia, a do tego `jedyny` — cykl nie ma innych wpisów, `cykli` — ile ich jest. */
  function przebiegWpisu(stan, p) {
    var s = sasiedzi(stan.punkty, p.id), lek = nazwaLeku(p) ? p : null;
    return { cykl: s.cykl, numer: s.cykl.numer, cykli: s.cykle.length, jedyny: s.cykl.punkty.length === 1, lek: lek, nazwa: lek ? nazwaLeku(lek) : '', dawka: p.dose || '' };
  }

  /** Czy wolno teraz zmienić ten wpis: { ok, blokada, wizyta }. Zmiana przebiegu leczenia — nowa albo ostatnia wizyta; zwykła Kontynuacja — jak w `dostep`. */
  function dostepWpisu(ctx, wpis) {
    if (!Dz().zmianaPrzebiegu(ctx.stan, wpis)) return dostep(ctx, daneWpisuKarty(wpis));
    return zdarzeniaWKarcie() ? Wi().dostepZdarzen(ctx) : { ok: false, blokada: 'wylaczone', wizyta: null };
  }
  function daneWpisuKarty(wpis) { return wpis.punkt || wpis.biezaca.dane; }

  /** Wizyta, w której zdarzenia wolno usuwać i przywracać, także gdy właśnie się zapisuje albo czeka na odczyt; inaczej null. */
  function wizytaZdarzen(ctx) {
    var b = zdarzeniaWKarcie() ? Wi().dostepZdarzen(ctx).blokada : 'wylaczone', v = !b || b === 'zajeta' || b === 'nie-wiadomo' ? Wi().otwartaWizyta(ctx) : null;
    return v ? v.visitId : null;
  }

  /**
   * Przyciski otwartego wiersza (§ 7): { popraw, drugi: 'usun' | 'uniewaznij' | 'docpro' | null, nieaktywne, powod, skutek }. Zdarzenie dodane w otwartej
   * wizycie można usunąć, wcześniejsze — unieważnić, a przed włączeniem unieważniania (UNIEWAZNIANIE_W_KARCIE) edytować w DocPro. Poza dozwoloną wizytą zamiast przycisków stoi zdanie. `nieaktywne` — nie
   * wiadomo jeszcze, która wizyta jest zapisana najpóźniej. `skutek` — skutekUsuniecia przy 'usun' i 'uniewaznij'.
   */
  function dostepWiersza(ctx, wpis) {
    var nic = function (powod) { return { popraw: false, drugi: null, nieaktywne: false, powod: powod, skutek: null }; };
    if (Dz().tylkoDoOdczytu(wpis)) return nic('Dawny, niepełny zapis — tylko do odczytu.'); // DO14 d: zapisu i tak odmówiłby plan
    var zdarzenie = !!Dz().zmianaPrzebiegu(ctx.stan, wpis), d = dostepWpisu(ctx, wpis), b = d.blokada, otwarta = Wi() ? Wi().otwartaWizyta(ctx) : null, visitId = otwarta && otwarta.visitId;
    if (b === 'wylaczone') return { popraw: false, drugi: 'docpro', nieaktywne: false, powod: powodKrotki(ctx, wpis), skutek: null };
    if (b && b !== 'zajeta' && b !== 'nie-wiadomo') {
      return nic(!zdarzenie ? TYLKO_W_WIZYCIE.wiersz[b] : b === 'okno' ? ZMIENISZ_W_GABINECIE : b === 'zegar' ? ZLY_ZEGAR : ZMIENISZ_W_WIZYCIE);
    }
    var dodano = zdarzenie ? Dz().wizytaWpisu(wpis) : null, usunac = !zdarzenie || (!!dodano && dodano.visitId === visitId);
    var drugi = usunac ? 'usun' : Dz().UNIEWAZNIANIE_W_KARCIE === true ? 'uniewaznij' : 'docpro', skutek = drugi !== 'docpro' ? skutekUsuniecia(ctx.stan, wpis, visitId, drugi) : null;
    return { popraw: true, drugi: drugi, nieaktywne: b === 'nie-wiadomo', powod: skutek ? (skutek.ok ? '' : skutek.powod) : powodKrotki(ctx, wpis), skutek: skutek };
  }

  /**
   * Powrót usuniętych wpisów (jeden albo cała zmiana leku): { ok, zdarzenie, docpro, powod, kroki }. `docpro` — zdarzenie usunięte w
   * innej wizycie albo wizyta, w której zdarzeń zapisać nie wolno: zostaje „Dodaj ponownie w DocPro →”.
   */
  function dostepPrzywrocenia(ctx, wpisy) {
    var out = { ok: false, zdarzenie: false, docpro: false, powod: '', kroki: wpisy.map(function (x) { return { rodzaj: 'przywroc', id: x.entryId, widziane: Dz().widzianeWersje(x) }; }) };
    if (wpisy.some(function (x) { return x.stan !== 'usuniety' || x.uniewaznienie; })) return out;
    out.powod = wpisy.map(function (x) { return odmowaPrzywrocenia(ctx.stan, x); }).filter(Boolean)[0] || '';
    if (out.powod) return out;
    out.zdarzenie = wpisy.some(function (x) { return !!Dz().zmianaPrzebiegu(ctx.stan, x); });
    if (!out.zdarzenie) {
      var d = dostep(ctx, wpisy[0].biezaca.dane);
      out.ok = d.ok || d.blokada === 'zajeta';
      out.powod = out.ok ? '' : TYLKO_W_WIZYCIE.przywroc[d.blokada];
      return out;
    }
    var visitId = wizytaZdarzen(ctx);
    out.docpro = !visitId || wpisy.some(function (x, i) { return !!Dz().odmowaKroku(ctx.stan, x, out.kroki[i], { visitId: visitId }); });
    if (out.docpro) return out;
    var r = Dz().sprawdzZmiany(ctx.stan, out.kroki);
    out.ok = r.ok;
    if (!r.ok) out.powod = 'Nie można przywrócić: ' + (r.odmowa.komunikat || 'wpis nie pasuje do cyklu leczenia.');
    return out;
  }

  // Otwarta lista „Więcej”: { pid, prezentacja, zamknij(fokus), fokus: 'wiecej' | działanie | '' }. Karta rysuje się po zapisie jeszcze raz i nie może jej zwinąć lekarzowi.
  var otwarteWiecej = null;

  /** „+ Kontynuacja”, „Więcej ▾” i „+ Włączenie” w nagłówku: { wezel, odswiez() }. `dodaj` — dotychczasowa „+ Kontynuacja”. */
  function przyciskiZdarzen(ctx, dodaj, karta) {
    var aktywny = aktywnyCykl(ctx.stan), narysowane, zwin = null, nr = licznikPrzyciskow += 1;
    var wezel = el('div', { class: 'vdo-head-actions vdo-zdarzenia' + (karta ? ' vdo-zewn' : '') });

    function otworz(co) {
      if (!aktualny(ctx)) return;
      var d = Wi().dostepZdarzen(ctx);
      if (d.blokada === 'zajeta') { komunikat(ctx.msgDodaj, 'err', WIZYTA_ZAJETA); return; }
      if (!d.ok) { odswiez(); return; }
      oknoZdarzenia(ctx, co);
    }
    function wiecej() {
      var idListy = 'vdoWiecej' + nr;
      var guzik = el('button', { type: 'button', class: 'vdo-btn vdo-wiecej' }, ['Więcej', el('span', { class: 'vdo-wiecej-strz', 'aria-hidden': 'true' })]);
      var lista = el('div', { id: idListy, class: 'vdo-wiecej-lista', role: 'group', 'aria-label': 'Więcej działań leczenia' },
        (aktywny.wlaczenie ? ['zmien', 'zakoncz'] : ['dopisz', 'zmien', 'zakoncz']).map(function (co) {
          // Najpierw fokus na „Więcej”: tam ma wrócić po zamknięciu okna, a nie do zwiniętej listy.
          return el('button', { type: 'button', class: 'vdo-btn', 'data-zdarzenie': co, text: ZDARZENIA[co].tytul, onclick: function () { zamknij(true); otworz(co); } });
        }));
      function poza(ev) { if (!lista.contains(ev.target) && !guzik.contains(ev.target)) zamknij(false); }
      function klawisz(ev) {
        if (ev.key !== 'Escape') return;
        if (!guzik.isConnected) { zamknij(false); return; } // Karty już nie ma: Escape nie jest dla tej listy
        ev.preventDefault();
        ev.stopPropagation();
        zamknij(true);
      }
      function zamknij(fokus) {
        if (lista.hidden) return;
        lista.hidden = true;
        if (otwarteWiecej && otwarteWiecej.zamknij === zamknij) otwarteWiecej = null;
        guzik.setAttribute('aria-expanded', 'false');
        doc().removeEventListener('mousedown', poza, true);
        doc().removeEventListener('keydown', klawisz, true);
        if (fokus) guzik.focus({ preventScroll: true });
      }
      lista.hidden = true;
      guzik.setAttribute('aria-expanded', 'false');
      guzik.setAttribute('aria-controls', idListy);
      [lista, guzik].forEach(function (x) {
        x.addEventListener('focusin', function (ev) { if (!lista.hidden && otwarteWiecej) otwarteWiecej.fokus = ev.target.getAttribute('data-zdarzenie') || 'wiecej'; });
        x.addEventListener('focusout', function (ev) { var cel = ev.relatedTarget; if (cel && !lista.contains(cel) && cel !== guzik) zamknij(false); });
      });
      function rozwin() {
        lista.hidden = false;
        otwarteWiecej = { pid: ctx.patientId, prezentacja: ctx.prezentacja, zamknij: zamknij, fokus: doc().activeElement === guzik ? 'wiecej' : '' };
        guzik.setAttribute('aria-expanded', 'true');
        doc().addEventListener('mousedown', poza, true);
        doc().addEventListener('keydown', klawisz, true);
      }
      guzik.addEventListener('click', function () {
        if (!lista.hidden) { zamknij(false); return; }
        if (aktualny(ctx)) rozwin();
      });
      zwin = zamknij;
      // Karta rysuje się od nowa przy otwartej liście (dawną sekcję zdejmuje wcześniej): nowa lista przejmuje otwarcie i zgubiony fokus.
      var dawna = otwarteWiecej;
      if (dawna && dawna.pid === ctx.patientId && dawna.prezentacja === ctx.prezentacja) {
        var co = dawna.fokus, proby = 5;
        dawna.zamknij(false);
        rozwin();
        otwarteWiecej.fokus = co; // następne rysowanie przed ustawieniem fokusu też ma go odtworzyć
        if (co) w.setTimeout(function ustaw() {
          var a = doc().activeElement;
          if (lista.hidden || (a && a !== doc().body && a.isConnected)) return; // lekarz jest już gdzie indziej
          if (guzik.isConnected) (co !== 'wiecej' && lista.querySelector('[data-zdarzenie="' + co + '"]') || guzik).focus({ preventScroll: true });
          else if ((proby -= 1) > 0) w.setTimeout(ustaw, 50); // Karta wstawia nową sekcję chwilę później
        }, 0);
      }
      return [guzik, lista];
    }
    function nieaktywny(guzik, blokada, powod) {
      guzik.setAttribute('aria-disabled', 'true');
      if (powod) guzik.setAttribute('aria-describedby', 'vdoPowod' + nr);
      // Pierwszy odczyt sejfu mógł się nie udać: kliknięcie czyta jeszcze raz.
      if (blokada === 'nie-wiadomo') guzik.addEventListener('click', function () { if (aktualny(ctx)) Wi().poznajNajnowsza(ctx.patientId); });
      return guzik;
    }
    function odswiez() {
      var b = Wi().dostepZdarzen(ctx).blokada;
      if (b === narysowane) return;
      var powod = b && POWOD_ZDARZENIA[aktywny ? 'trwa' : 'wlaczenie'][b] || '', wolno = !b || b === 'zajeta', guziki = [];
      var zFokusem = narysowane !== undefined && wezel.contains(doc().activeElement) && doc().activeElement !== dodaj;
      if (zwin) zwin(false);
      zwin = null;
      narysowane = b;
      if (aktywny) guziki.push(dodaj);
      if (b !== 'poza-wizyta') {
        if (!aktywny) {
          var wlacz = el('button', { type: 'button', class: 'vdo-btn vdo-btn-add', 'data-zdarzenie': 'wlacz' }, [el('span', { 'aria-hidden': 'true', text: '+\u00a0' }), 'Włączenie']);
          if (wolno) wlacz.addEventListener('click', function () { otworz('wlacz'); });
          guziki.push(wolno ? wlacz : nieaktywny(wlacz, b, powod));
        } else if (wolno) guziki = guziki.concat(wiecej());
        else guziki.push(nieaktywny(el('button', { type: 'button', class: 'vdo-btn vdo-wiecej' }, ['Więcej', el('span', { class: 'vdo-wiecej-strz', 'aria-hidden': 'true' })]), b, powod));
      } else powod = '';
      wyczysc(wezel);
      wezel.appendChild(el('div', { class: 'vdo-head-buttons' }, guziki));
      if (powod) wezel.appendChild(el('span', { id: 'vdoPowod' + nr, class: 'vdo-hint', text: powod }));
      wezel.hidden = !guziki.length;
      if (zFokusem && guziki.length) { try { guziki[aktywny && guziki[1] ? 1 : 0].focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ } }
    }
    odswiez();
    // Karta rysuje się przed pierwszym odczytem zapisanych wizyt; przyciski poznają jego wynik bez rysowania Karty od nowa.
    if (ctx.prezentacja === 'gabinet') {
      Wi().naOdczyt(ctx.patientId, 'karta', function () { ctx.odswiezPrzyciski(); });
      if (narysowane === 'nie-wiadomo') w.setTimeout(function () { Wi().poznajNajnowsza(ctx.patientId); }, 0);
    }
    return { wezel: wezel, odswiez: odswiez };
  }

  /**
   * Okno „Włączenie leczenia” ('wlacz'), „Dopisz Włączenie” ('dopisz'), „Zmień lek” ('zmien') albo „Zakończ leczenie” ('zakoncz').
   * Zapisuje je `zdarzenie`. „Zmień lek” to dwa wpisy: Zakończenie dotychczasowego i Włączenie nowego leku, z tą samą datą i pomiarem.
   * Pomiar bierze się z otwartej wizyty; pola pojawiają się dopiero po „Inna data lub pomiar”, w wizycie bez pomiaru i w „Dopisz”.
   *
   * 'popraw' (etap 6) — poprawka zapisanego wpisu `wpis`, każdego rodzaju. Pola są wypełnione z wpisu, a to, czego okno nie pokazuje
   * (rodzaj, źródła, lek, wiek przy tej samej dacie), przechodzi z niego bez zmian. Wpis z pomiarem otwartej wizyty bierze jej obecny
   * pomiar, chyba że lekarz wybierze „Inna data lub pomiar” albo poprawił go już tak wcześniej. O drodze zapisu decyduje wplywNaPrzebieg: zmiana przebiegu leczenia idzie
   * przez `zdarzenie`, zwykła Kontynuacja przez `zwyklaZmiana`.
   *
   * `porzadek` (tylko z 'popraw') — okno otwarte z paska porządkowania; bez niego nic się nie zmienia. Zawsze zapisuje przez `zdarzenie`.
   *   lek — punkt z lekiem leczenia: ustawiony na liście, z pustą dawką; fokus — 'data' albo 'dawka', pole do poprawienia.
   *   bezSkutku(dane, r) — odmowa, gdy reguły przyjmą zmianę, ale problem z paska zostanie; bez niej pasek wracałby bez końca.
   *   nowy — dane wpisu, który naprawa dopisuje przed `wpis`, albo typ — rodzaj, który `wpis` dostaje. Data i pomiar stoją wtedy jako
   *   tekst z zapisanego wpisu, a nie z otwartej wizyty; z nimi: tytul, zapisz, data, stale — [[napis, tekst]] zamiast leku i dawki,
   *   kroki(dane, zWizyty, widziane), odmowa(dane, r), zdanie(dane), polowa(), podData, przerwa — datę i pomiar podaje lekarz;
   *   zrodlo — to, co naprawa przepisuje z innych wpisów (zrodloNaprawy).
   */
  function oknoZdarzenia(ctx, co, wpis, porzadek) {
    var popraw = co === 'popraw', pid = ctx.patientId, C = Cy(), por = popraw && porzadek || {}, naprawa = !!(por.nowy || por.typ);
    var p = !popraw ? null : por.nowy || (por.typ ? Object.assign({}, wpis.punkt, { type: por.typ }) : wpis.punkt), Z = popraw ? POPRAW[p.type] : ZDARZENIA[co];
    if (naprawa) Z = { tytul: por.tytul, zapisz: por.zapisz, data: por.data || Z.data };
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx) || !C || (!popraw && !zdarzeniaWKarcie())) return null;
    var dostepny = popraw && !porzadek ? dostepWpisu(ctx, wpis) : Wi().dostepZdarzen(ctx), otwarta = dostepny.wizyta;
    if (popraw ? !dostepny.ok : !otwarta || (co !== 'wlacz' && !aktywnyCykl(ctx.stan))) return null;
    var stan = ctx.stan, przebieg = popraw ? przebiegWpisu(stan, wpis.punkt) : przebiegLeczenia(stan, co);
    // Lek poprawia się tylko w jedynym wpisie leczenia; brakujący (dawny zapis) zawsze można uzupełnić. W „Dopisz” lek jest lekiem cyklu.
    var maWybor = co === 'wlacz' || co === 'zmien' || (co === 'dopisz' && !przebieg.lek) || (popraw && !naprawa && (przebieg.jedyny || !przebieg.nazwa || !!por.lek));
    if (maWybor && co !== 'dopisz' && !lekiDane().length) {
      if (popraw) pokazBlad(ctx, BRAK_LEKOW); else if (ctx.msgDodaj) komunikat(ctx.msgDodaj, 'err', BRAK_LEKOW);
      return null;
    }
    zapomnijKomunikat(ctx);

    var dzienWizyty = otwarta && otwarta.wiazanie.visitContext.clinicalDateISO;
    var widziane = popraw ? Dz().widzianeWersje(wpis) : null, zWizytyWpis = popraw && !!otwarta && !naprawa && por.fokus !== 'data' && zPomiaremWizyty();
    // Zmiana leku to jedna całość: wspólna data i pomiar poprawiają się w obu wpisach. Gdy już się różnią — tylko w otwartym.
    var para = popraw && otwarta && !naprawa ? Dz().zmianaLeku(stan, p.id, otwarta.visitId) : null;
    var drugi = para && [para.zakonczenie, para.wlaczenie].filter(function (x) { return x.punkt !== p; })[0];
    if (drugi && innyPomiar(drugi.punkt)) drugi = null;
    /** Wpis ma nadal pomiar wzięty z tej wizyty. Masę albo wzrost poprawione potem ręcznie okno pokazuje w polach i samo ich nie zmienia. */
    function zPomiaremWizyty() {
      var v = Dz().pomiarWizytyWpisu(wpis, otwarta.visitId);
      return !!v && !innyPomiar(v.dane);
    }
    function innyPomiar(d) { return d.dateISO !== p.dateISO || Number(d.weight) !== Number(p.weight) || (Number(d.height) || 0) !== (Number(p.height) || 0); }
    var tekstowa = popraw && p.type === 'continue'; // dawka Kontynuacji to pole tekstowe
    var konczy = co === 'zakoncz' || co === 'zmien'; // Zakończenie dostaje lek i dawkę pokazane w oknie
    var pomiar = naprawa ? { gotowy: true, dateISO: p.dateISO, masa: p.weight, wzrost: p.height > 0 ? p.height : null } : otwarta ? Wi().pomiarWizyty(otwarta) : { gotowy: false };
    // Zapis z oznaczeniem pomiaru tej wizyty tylko wtedy, gdy wpis go ma i nadal się z nią zgadza.
    var naprawaZWizyty = naprawa && !por.przerwa && !!Dz().pomiarWizytyWpisu(wpis, otwarta.visitId) && Wi().tenSamPomiar(Wi().pomiarWizyty(otwarta), pomiar), zPomiarem, zTejWizyty, pola, skad = null;
    /** Formularz wizyty jeszcze się wczytuje, a okno bierze z niego pomiar. */
    function czeka() { return !pomiar.gotowy && (!popraw || zWizytyWpis); }

    // ── Pola ──
    var bledyPol = {};
    function pole(klucz, id, napis, wezel, opcje) {
      var x = opcje || {}, err = el('span', { id: id + 'Err', class: 'vdo-err' });
      err.hidden = true;
      wezel.setAttribute('aria-describedby', id + 'Err' + (x.opis ? ' ' + x.opis.id : ''));
      bledyPol[klucz] = { pole: wezel, znak: wezel, err: err };
      return el('div', { class: 'vdo-field' }, [
        el('label', { for: id, class: 'vdo-label' }, [napis].concat(x.dopisek ? [' ', el('span', { class: 'vdo-opt', text: x.dopisek })] : [])),
        x.jednostka ? el('div', { class: 'vdo-row' }, [wezel, el('span', { class: 'vdo-unit', text: x.jednostka })]) : wezel,
        x.pod || null, x.opis || null, err
      ]);
    }
    function stala(napis, tekst) {
      return el('div', { class: 'vdo-field' }, [napis, el('span', { class: 'vdo-value vdo-krotka', text: tekst })].map(function (x) { return typeof x === 'string' ? el('span', { class: 'vdo-label', text: x }) : x; }));
    }
    function ukryty(wezel) { wezel.hidden = true; return wezel; }

    var sLek = el('select', { id: 'vdoLek', class: 'vdo-input', 'aria-required': 'true' }, opcjeLeku());
    // Lek wpisu w tabeli leków; spoza niej dostaje własną pozycję, żeby poprawka go nie zmieniła.
    function lekWpisu() { return popraw && przebieg.nazwa ? (lekiDane().filter(function (x) { return nazwaLeku(punktLeku(x)) === przebieg.nazwa; })[0] || { klucz: 'wpis' }).klucz : ''; }
    function lekNaprawy() { return !por.lek ? null : (lekiDane().filter(function (x) { return nazwaLeku(punktLeku(x)) === nazwaLeku(por.lek); })[0] || { klucz: 'naprawa' }).klucz; }
    function opcjeLeku() {
      var pierwsza = !lekWpisu() ? { value: '', text: 'Wybierz lek' } : lekWpisu() === 'wpis' ? { value: 'wpis', text: przebieg.nazwa } : null;
      return (pierwsza ? [el('option', pierwsza)] : []).concat(lekNaprawy() === 'naprawa' ? el('option', { value: 'naprawa', text: nazwaLeku(por.lek) }) : [], lekiDane().filter(function (x) {
        // Zmiana leku to zmiana substancji: dotychczasowej nie ma na liście.
        return co !== 'zmien' || !przebieg.lek || C.substancja(punktLeku(x)) !== C.substancja(przebieg.lek);
      }).map(function (x) {
        return el('option', { value: x.klucz, text: nazwaLeku(punktLeku(x)) });
      }));
    }
    var wiekInfo = ukryty(el('span', { id: 'vdoLekWiek', class: 'vdo-info' }));
    var sDawka = el('select', { id: 'vdoDawka', class: 'vdo-input' }), dawkaInfo = ukryty(el('span', { id: 'vdoDawkaInfo', class: 'vdo-hint' }));
    var pInna = el('input', { type: 'text', id: tekstowa ? 'vdoDose' : 'vdoInna', class: 'vdo-input', 'aria-label': tekstowa ? null : 'Inna dawka', 'aria-describedby': 'vdoDawkaErr vdoDawkaInfo' });
    var innaJednostka = el('span', { class: 'vdo-unit' }), innaWiersz = ukryty(el('div', { class: 'vdo-row vdo-inna' }, [pInna, innaJednostka]));
    var pDate = el('input', { type: 'date', id: 'vdoDate', class: 'vdo-input', 'aria-required': 'true' }), dataInfo = el('span', { id: 'vdoDateHint', class: 'vdo-hint' });
    var pW = el('input', { type: 'text', inputmode: 'decimal', id: 'vdoW', class: 'vdo-input vdo-num', 'aria-required': 'true' });
    var masaInfo = ukryty(el('span', { id: 'vdoMasaHint', class: 'vdo-hint', text: 'Podaj masę z tego dnia albo najbliższą.' }));
    var pH = el('input', { type: 'text', inputmode: 'decimal', id: 'vdoH', class: 'vdo-input vdo-num' });
    var wiekPole = poleWieku();
    var pNote = el('textarea', { id: 'vdoNote', class: 'vdo-input', rows: '2', placeholder: { zakoncz: 'np. powód zakończenia', zmien: 'np. powód zmiany' }[co] || null });
    var nieznana = el('input', { type: 'checkbox', id: 'vdoNieznana', 'aria-describedby': 'vdoNieznanaInfo' });
    nieznana.checked = false;
    var nieznanaInfo = ukryty(el('span', { id: 'vdoNieznanaInfo', class: 'vdo-info' }));
    [sLek, sDawka, pInna, pDate, pW, pH, pNote].concat(wiekPole.pola).forEach(function (x) { x.value = ''; });
    if (popraw) { sLek.value = lekNaprawy() || lekWpisu(); pNote.value = p.comment || ''; }

    var napisDaty = el('span', { class: 'vdo-label' }), liniaDaty = el('span', { class: 'vdo-value vdo-krotka' }), liniaPomiaru = el('span', { class: 'vdo-value vdo-krotka' });
    var inny = el('button', { type: 'button', class: 'vdo-btn vdo-inny', text: 'Inna data lub pomiar' });
    var liniaRoznica = ukryty(el('span', { class: 'vdo-hint vdo-roznica' }));
    var blokLinii = el('div', { class: 'vdo-linia' }, [
      el('div', { class: 'vdo-field' }, [napisDaty, liniaDaty]),
      el('div', { class: 'vdo-field' }, [el('span', { class: 'vdo-label', text: 'Pomiar' }), liniaPomiaru]), liniaRoznica, inny
    ]);
    var blokDaty = pole('data', 'vdoDate', 'Data', pDate, { opis: dataInfo }), etykietaDaty = blokDaty.firstChild;
    var blokZrodla = el('div', { class: 'vdo-zrodlo' });
    var zrodloErr = ukryty(el('span', { id: 'vdoSkadErr', class: 'vdo-err' }));
    var blokMasy = pole('masa', 'vdoW', 'Masa ciała', pW, { jednostka: 'kg', opis: masaInfo });
    var blokWzrostu = pole('wzrost', 'vdoH', 'Wzrost', pH, { jednostka: 'cm' }), etykietaWzrostu = blokWzrostu.firstChild;
    var blokPol = el('div', { class: 'vdo-pola' }, [blokMasy, blokWzrostu]);
    bledyPol.wiek = { pole: wiekPole.lata, znak: wiekPole.lata, err: wiekPole.blad };
    var blokDotychczasowego = konczy ? stala(co === 'zakoncz' ? 'Lek' : 'Dotychczasowy lek', dotychczasowy()) : null;
    function dotychczasowy() { return [przebieg.nazwa || 'lek nie zapisany', Dz().dawkaPL(przebieg.dawka)].filter(Boolean).join(' · '); }
    var blokLeku = maWybor ? pole('lek', 'vdoLek', co === 'zmien' ? 'Nowy lek' : 'Lek', sLek, { pod: wiekInfo, dopisek: co === 'zmien' ? '(cykl\u00a0' + (przebieg.numer + 1) + ')' : '' })
      : popraw ? null : co === 'zakoncz' ? blokDotychczasowego : stala('Lek', przebieg.nazwa);
    if (!maWybor && co === 'dopisz') blokLeku.appendChild(wiekInfo);
    var blokDawki = tekstowa ? pole('dawka', 'vdoDose', 'Dawka', pInna, { opis: el('span', { id: 'vdoDoseHint', class: 'vdo-hint', text: 'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.' }) })
      : pole('dawka', 'vdoDawka', 'Dawka', sDawka, { opis: dawkaInfo, pod: innaWiersz }), etykietaDawki = blokDawki.firstChild;
    bledyPol.dawka.pole = bledyPol.dawka.znak = pInna;
    var blokNieznanej = el('div', { class: 'vdo-field vdo-nieznana' }, [
      el('label', { class: 'vdo-check', for: 'vdoNieznana' }, [nieznana, el('span', { text: 'Nie znam daty włączenia (leczenie już trwa)' })]), nieznanaInfo
    ]);
    var msg = ukryty(el('div', { class: 'vdo-msg' }));
    // Jedyny region statusu okna: jest w nim od początku, bo region, który pojawia się razem z treścią, czytnik ekranu może pominąć.
    var czytane = el('div', { class: 'vdo-sr', role: 'status', 'aria-live': 'polite' });
    var zdanie = ukryty(el('p', { class: 'vdo-note vdo-cala', text: 'Zapisze się też cała ta wizyta.' }));
    var razem = ukryty(el('p', { class: 'vdo-note vdo-razem' }));
    var anuluj = el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-ghost', text: 'Anuluj' });
    // Zapis tylko tym przyciskiem: Enter w polu nie zakończy leczenia przypadkiem.
    var zapisz = el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-primary' });
    var forma = el('form', { class: 'vdo-form vdo-e5', novalidate: true }, [
      co === 'zmien' ? blokDotychczasowego : null,
      por.stale ? el('div', { class: 'vdo-stale' }, por.stale.map(function (x) { return stala(x[0], x[1]); })) : co === 'zakoncz' ? blokLeku : !blokLeku ? blokDawki : el('div', { class: 'vdo-grid2 vdo-lekidawka' }, [blokLeku, blokDawki]),
      blokLinii, blokDaty, blokZrodla, blokPol, wiekPole.wezel,
      co === 'wlacz' ? blokNieznanej : null,
      pole('komentarz', 'vdoNote', 'Komentarz', pNote, { dopisek: '(opcjonalnie)' }),
      razem, msg, czytane, zdanie, el('div', { class: 'vdo-actions' }, [anuluj, zapisz])
    ]);

    // ── Wartości ──
    function punktLeku(x) { return { drug: x.nazwa, substance: x.substancjaNazwa }; }
    /** Wiersz tabeli leków dla wybranego leku, a w „Dopisz” dla leku cyklu o tej samej nazwie; null — lek spoza tabeli albo bez wyboru. */
    function lekZTabeli() {
      return lekiDane().filter(function (x) { return maWybor ? x.klucz === sLek.value : nazwaLeku(punktLeku(x)) === przebieg.nazwa; })[0] || null;
    }
    /** „Popraw”: lek taki jak we wpisie. Wtedy zostaje jego zapis i, gdy nikt jej nie zmienił, dawka co do znaku. */
    function lekBezZmian() { return !maWybor || sLek.value === lekWpisu(); }
    function lekCyklu() { return { drug: przebieg.lek && przebieg.lek.drug || '', substance: przebieg.lek && przebieg.lek.substance || '' }; }
    function zapisywanyLek() {
      if (naprawa) return { drug: p.drug || '', substance: p.substance || '' };
      if (!maWybor || (popraw && lekBezZmian())) return lekCyklu();
      if (por.lek && sLek.value === lekNaprawy()) return { drug: por.lek.drug, substance: por.lek.substance };
      var x = lekZTabeli();
      return x ? punktLeku(x) : { drug: '', substance: '' };
    }
    function innaDawka() { return tekstowa || sDawka.hidden || sDawka.value === '*'; }
    var dawkaNaStart = null; // „Popraw”: co pokazuje niezmienione pole dawki
    function poleDawki() { return innaDawka() ? '*' + pInna.value : sDawka.value; }
    function dawka() {
      var t = pInna.value.trim();
      if (popraw && lekBezZmian() && poleDawki() === dawkaNaStart) return p.dose || '';
      return !innaDawka() ? sDawka.value : t && innaJednostka.textContent ? t.replace('.', ',') + ' ' + innaJednostka.textContent : t;
    }
    function zrodlo() { return popraw && !por.przerwa ? 'wpis' : pola ? skad.wartosc() : 'wizyta'; }
    function liniowy() { return popraw ? !pola : zrodlo() === 'wizyta'; }
    function data() { return liniowy() ? pomiar.dateISO : pDate.value; }
    function wiekZDanych(dateISO) { return Dz().wiekDoWpisu(dateISO, { urodzenieISO: ctx.urodzenieISO, punkty: stan.punkty.filter(function (x) { return !popraw || por.nowy || (x !== wpis.punkt && (!drugi || x !== drugi.punkt)); }) }); }
    function przedUrodzeniem(dateISO) { return !!(ctx.urodzenieISO && dateISO && dateISO < ctx.urodzenieISO); }
    /** „Popraw” bez zmiany daty zostawia wiek z wpisu; nowy wpis musi go mieć, więc brakujący poda lekarz. */
    function wiekWpisu(dateISO) { return popraw && dateISO === p.dateISO && (!por.nowy || Dz().maWiek(p)); }
    function wiek(dateISO) { return wiekWpisu(dateISO) ? { ageYears: p.ageYears, ageMonths: p.ageMonths } : wiekZDanych(dateISO) || (widoczny(wiekPole.wezel) ? wiekPole.wartosc() : null); }
    function dane() {
      var z = zrodlo() === 'pacjent' ? 'pacjent' : 'gabinet', dateISO = data(), a = dateISO ? wiek(dateISO) : null;
      var h = liniowy() ? pomiar.wzrost : blokWzrostu.hidden ? null : liczbaZPola(pH.value);
      if (popraw) return Object.assign({}, p, { dateISO: dateISO, ageYears: a ? a.ageYears : 0, ageMonths: a ? a.ageMonths : 0, weight: liniowy() ? pomiar.masa : liczbaZPola(pW.value),
        height: h > 0 ? h : null, heightSource: h > 0 ? (p.height > 0 && p.heightSource) || p.weightSource || 'gabinet' : null, comment: pNote.value.trim(), dose: dawka() }, zapisywanyLek(), por.przerwa ? { weightSource: z, heightSource: h > 0 ? z : null } : null);
      return Object.assign({ type: co === 'zakoncz' ? 'end' : nieznana.checked ? 'continue' : 'start', dateISO: dateISO,
        ageYears: a ? a.ageYears : 0, ageMonths: a ? a.ageMonths : 0,
        weight: liniowy() ? pomiar.masa : liczbaZPola(pW.value), weightSource: z, height: h > 0 ? h : null, heightSource: h > 0 ? z : null, comment: pNote.value.trim() },
        zapisywanyLek(), { dose: co === 'zakoncz' ? przebieg.dawka : dawka() });
    }
    /** Jeden wpis, a przy zmianie leku dwa: Zakończenie z dotychczasowym lekiem i dawką, potem Włączenie nowego, z komentarzem. */
    function wpisy() {
      var d = dane(), z = liniowy();
      if (co !== 'zmien') return [{ dane: d, zWizyty: z, bezWlaczenia: nieznana.checked, cykl: przebieg.numer }];
      return [{ dane: Object.assign({}, d, lekCyklu(), { type: 'end', dose: przebieg.dawka, comment: '' }), zWizyty: z, cykl: przebieg.numer },
        { dane: d, zWizyty: z, cykl: przebieg.numer + 1 }];
    }
    /** Kroki zapisu „Popraw”: otwarty wpis, a po zmianie wspólnej daty albo pomiaru zmiany leku także drugi, z jego lekiem, dawką i komentarzem. */
    function kroki() {
      var d = dane(), zWizyty = zTejWizyty && d.dateISO === pomiar.dateISO && d.weight === pomiar.masa && d.height === (pomiar.wzrost > 0 ? pomiar.wzrost : null);
      if (por.kroki) return por.kroki(d, zWizyty, widziane);
      var out = [{ rodzaj: 'popraw', id: p.id, dane: d, zWizyty: zWizyty, widziane: widziane }];
      if (!drugi || !innyPomiar(d)) return out;
      var q = drugi.punkt, nowe = { dateISO: d.dateISO, weight: d.weight, height: d.height, heightSource: d.height ? (q.height > 0 && q.heightSource) || q.weightSource || 'gabinet' : null };
      if (d.dateISO !== p.dateISO) Object.assign(nowe, { ageYears: d.ageYears, ageMonths: d.ageMonths });
      return out.concat({ rodzaj: 'popraw', id: q.id, dane: Object.assign({}, q, nowe), zWizyty: zWizyty && !!Dz().pomiarWizytyWpisu(drugi, otwarta.visitId), widziane: Dz().widzianeWersje(drugi) });
    }
    function wplywa(lista) { return !!porzadek || lista.some(function (k) { return !!Dz().wplywNaPrzebieg(stan, k); }); }
    function wzrostWymagany() {
      if (popraw) {
        if (p.type !== 'end') return p.type === 'start' || !!drugi;
        // Zakończenie, dopóki nie ma daty, stoi za ostatnim wpisem swojego leczenia: od wieku przy jego Włączeniu zależy, czy wzrost jest wymagany.
        var d = dane(), q = d.dateISO ? null : sasiedzi(stan.punkty, wpis.punkt.id).poprzedni;
        if (q) Object.assign(d, { dateISO: q.dateISO, ageYears: q.ageYears, ageMonths: q.ageMonths });
        return !!drugi || C.wzrostWymagany(stan.punkty.filter(function (x) { return por.nowy || x !== wpis.punkt; }), Object.assign({}, d, { height: null }));
      }
      if (co !== 'zakoncz') return !nieznana.checked;
      var ostatni = przebieg.cykl.punkty[przebieg.cykl.punkty.length - 1], dzien = data();
      return C.wzrostWymagany(stan.punkty, Object.assign({}, ostatni, { id: 'vdo-kandydat', type: 'end', height: null, dateISO: dzien > ostatni.dateISO ? dzien : ostatni.dateISO }));
    }

    // ── Odmowy ──
    function oDacie(kod, komunikatRegul) {
      return odmowaZdarzenia(co, kod, { dateISO: data(), nieznana: nieznana.checked, zWizyty: liniowy(), przebieg: przebieg, komunikat: komunikatRegul });
    }
    function wgRegul() {
      var r = Dz().sprawdzZdarzenie(stan, wpisy());
      return r.ok ? null : oDacie(r.kod === 'inny-cykl' ? r.kod : r.odmowa.kod, r.odmowa.komunikat);
    }
    /** „Popraw”: pierwsza odmowa w kolejności pól. Niezmienionej daty i wieku nie sprawdza, więc zapis bez zmian przechodzi. */
    function odmowaPopraw() {
      var d = dane(), inna = d.dateISO !== p.dateISO, wzrost = liniowy() ? pomiar.wzrost : liczbaZPola(pH.value);
      var masaZla = !(d.weight > 0 && d.weight <= 500), wzrostZly = wzrost !== null && !(wzrost > 0 && wzrost <= 260);
      if ((por.lek && !sLek.value) || (d.dose && d.dose !== (p.dose || '') && !nazwaLeku(d))) return { pole: 'lek', tekst: 'Wybierz lek.' };
      if (por.przerwa && !zrodlo()) return { pole: 'zrodlo', tekst: 'Zaznacz, skąd jest pomiar.' };
      if (zlaInnaDawka() && d.dose !== (p.dose || '')) return { pole: 'dawka', tekst: 'Wpisz samą liczbę, np. 7,5.' };
      if (!d.dateISO) return { pole: 'data', tekst: 'Podaj datę ' + Z.data + '.' };
      if (inna && przedUrodzeniem(d.dateISO)) return { pole: 'data', tekst: PRZED_URODZENIEM };
      if (por.przerwa && zrodlo() === 'wczesniejszy' && d.dateISO >= dzienWizyty) return { pole: 'data', tekst: 'Wcześniejszy pomiar musi być sprzed tej wizyty. Podaj wcześniejszą datę albo wybierz „Od pacjenta”.' };
      if (liniowy() && (masaZla || wzrostZly)) return { pole: null, tekst: Wi().pozaZakresem(masaZla ? d.weight : null, wzrostZly ? wzrost : null) };
      if (masaZla) return { pole: 'masa', tekst: 'Podaj masę ciała w kg, np. 74,3.' };
      if (wzrostZly) return { pole: 'wzrost', tekst: 'Wzrost: wpisz liczbę w cm, np. 163,5.' };
      if (!wiekWpisu(d.dateISO) && !wiek(d.dateISO)) return { pole: 'wiek', tekst: PODAJ_WIEK };
      var lista = kroki(), r = Dz().sprawdzZmiany(stan, lista);
      if (drugi && lista.length > 1 && drugi.stan === 'konflikt') return { pole: null, tekst: najpierwWersja(drugi) };
      if (!r.ok) return por.odmowa ? por.odmowa(d, r) : odmowaPoprawki(stan, lista, r, liniowy() && !naprawa);
      var zostaje = por.bezSkutku ? por.bezSkutku(d, r) : null;
      if (zostaje) return zostaje;
      // Zwykła Kontynuacja, która z nową datą zmieniłaby przebieg leczenia, wymaga wizyty jak każde zdarzenie.
      var zd = !porzadek && !Dz().zmianaPrzebiegu(stan, wpis) && wplywa(lista) ? (zdarzeniaWKarcie() ? Wi().dostepZdarzen(ctx) : { blokada: 'wylaczone' }) : null;
      return zd && zd.blokada && !/^(zajeta|nie-wiadomo)$/.test(zd.blokada) ? { pole: 'data', tekst: DATA_POZA_CYKLEM } : null;
    }
    function zlaInnaDawka() { return innaDawka() && innaJednostka.textContent && pInna.value.trim() && !(/^\d+(?:[.,]\d+)?$/.test(pInna.value.trim()) && liczbaZPola(pInna.value) > 0); }
    /** Pierwsza odmowa w kolejności pól; `wstepnie` — tylko to, co wiadomo od razu, zanim lekarz coś wybierze. */
    function odmowa(wstepnie) {
      var d = dane(), dzien = d.dateISO, masa = d.weight, wzrost = liniowy() ? pomiar.wzrost : blokWzrostu.hidden ? null : liczbaZPola(pH.value);
      if (wstepnie && !liniowy()) return null;
      if (!wstepnie) {
        if (maWybor && !sLek.value) return { pole: 'lek', tekst: 'Wybierz lek.' };
        if (co !== 'zakoncz' && zlaInnaDawka()) return { pole: 'dawka', tekst: 'Wpisz samą liczbę, np. 7,5.' };
        if (!zrodlo()) return { pole: 'zrodlo', tekst: 'Zaznacz, skąd jest pomiar.' };
        if (!dzien) return { pole: 'data', tekst: 'Podaj datę ' + (nieznana.checked ? 'pomiaru' : Z.data) + '.' };
        if (zrodlo() === 'wczesniejszy' && dzien >= (zPomiarem ? pomiar.dateISO : dzienWizyty)) {
          return { pole: 'data', tekst: 'Wcześniejszy pomiar musi być sprzed tej wizyty. Podaj wcześniejszą datę albo wybierz ' + (zTejWizyty ? '„Z tej wizyty”.' : '„Od pacjenta”.') };
        }
      }
      if (przedUrodzeniem(dzien)) return { pole: 'data', tekst: PRZED_URODZENIEM };
      var zla = oDacie(null), masaZla = !(masa > 0 && masa <= 500), wzrostZly = wzrost !== null && !(wzrost > 0 && wzrost <= 260);
      if (zla) return zla;
      if (liniowy() && (masaZla || wzrostZly)) return { pole: null, tekst: Wi().pozaZakresem(masaZla ? masa : null, wzrostZly ? wzrost : null) };
      if (masaZla) return { pole: 'masa', tekst: 'Podaj masę ciała w kg, np. 74,3.' };
      if (!wstepnie && !wiek(dzien)) return { pole: 'wiek', tekst: PODAJ_WIEK };
      if (wzrostZly) return { pole: 'wzrost', tekst: 'Wzrost: wpisz liczbę w cm, np. 163,5.' };
      return wgRegul();
    }
    var przeczytane = [], doPrzeczytania = false;
    /** Pytanie, ostrzeżenie o wieku i wynik zapisu: czytnik dostaje każde zdanie raz, gdy się pojawi. Błąd pola czyta się z fokusem. */
    function przeczytaj() {
      if (doPrzeczytania) return;
      doPrzeczytania = true;
      w.setTimeout(function () {
        doPrzeczytania = false;
        var nowe = [wiekInfo, nieznanaInfo, msg, razem].map(function (x, i) {
          var t = x.hidden ? '' : (x === msg ? msg.querySelector('.vdo-msg-t') : x).textContent, nowy = t !== przeczytane[i];
          przeczytane[i] = t;
          return nowy ? t : '';
        }).filter(Boolean).join(' ');
        if (!nowe) return;
        czytane.textContent = nowe;
        // Samo zdanie zostaje widoczne w oknie; w regionie byłoby drugi raz.
        w.setTimeout(function () { if (czytane.textContent === nowe) czytane.textContent = ''; }, 1500);
      }, 100);
    }
    function powiedz(rodzaj, tekst, akcje) { komunikat(msg, rodzaj, tekst, akcje); przeczytaj(); }
    /** Jedno zdanie naraz: przy widocznym polu, inaczej w komunikacie okna. Zwraca pole, które dostało błąd. */
    function pokazOdmowe(z) {
      Object.keys(bledyPol).forEach(function (k) { bledyPol[k].err.textContent = ''; bledyPol[k].err.hidden = true; bledyPol[k].znak.removeAttribute('aria-invalid'); });
      powiedz('', '');
      if (!z) return null;
      var b = z.pole && bledyPol[z.pole];
      if (!b || !widoczny(b.pole)) { powiedz('err', z.tekst); return null; }
      b.err.textContent = z.tekst;
      b.err.hidden = false;
      b.znak.setAttribute('aria-invalid', 'true');
      return b;
    }
    function odmow(z) {
      var b = pokazOdmowe(z);
      if (!b) return;
      try { b.pole.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
      odslon(b.err);
    }
    function sprawdzWstepnie() { if (pomiar.gotowy && !popraw) pokazOdmowe(odmowa(true)); }

    // ── Widok ──
    function wyczyscPola() {
      if (popraw) { // wartości wpisu, nie wizyty
        pDate.value = p.dateISO || '';
        pW.value = p.weight > 0 ? String(p.weight).replace('.', ',') : '';
        pH.value = p.height > 0 ? String(p.height).replace('.', ',') : '';
        return;
      }
      pDate.value = !zPomiarem && co !== 'dopisz' ? Dz().dzisISO() : '';
      pW.value = '';
      pH.value = '';
    }
    /** Wybór „Skąd pomiar”. Pusty `start` — nic nie jest zaznaczone. */
    function zbudujWybor(start) {
      var bylo = start;
      skad = Wi().wyborPomiaru({ pomiar: pomiar, bezWyboru: true, bezWizyty: !zTejWizyty, strzalki: true, naZmiane: function (z) {
        // Wartości z wizyty i wpisane ręcznie nie mieszają się.
        if (bylo === 'wizyta' || z === 'wizyta') wyczyscPola();
        bylo = z;
        zmiana();
      } });
      skad.ustaw(start);
      skad.grupa.setAttribute('aria-describedby', 'vdoSkadErr');
      skad.wezel.appendChild(zrodloErr);
      wyczysc(blokZrodla);
      blokZrodla.appendChild(skad.wezel);
      bledyPol.zrodlo = { pole: skad.zaznaczony(), znak: skad.grupa, err: zrodloErr };
    }
    /** Układ okna według pomiaru wizyty: z niej, z pól albo — gdy formularz się jeszcze wczytuje — bez jednego i drugiego. */
    function rozpoznajPomiar() {
      zPomiarem = !!otwarta && Wi().maPomiar(pomiar);
      if (popraw) {
        zTejWizyty = naprawa ? naprawaZWizyty : zWizytyWpis && zPomiarem;
        pola = naprawa ? !!por.przerwa || !(p.dateISO && p.weight > 0) || (!(p.height > 0) && wzrostWymagany()) : !zTejWizyty && !czeka();
        if (por.przerwa) zbudujWybor('');
        wyczyscPola();
        return;
      }
      zTejWizyty = zPomiarem && !(co === 'dopisz' && oDacieWizyty());
      pola = pomiar.gotowy && (!zPomiarem || co === 'dopisz');
      zbudujWybor(co === 'dopisz' && zPomiarem ? '' : 'pacjent');
      wyczyscPola();
    }
    /** „Dopisz Włączenie”: dzień wizyty poza zakresem, w którym Włączenie wolno dopisać. */
    function oDacieWizyty() { return odmowaZdarzenia(co, null, { dateISO: pomiar.dateISO, przebieg: przebieg }); }
    function ustaw() {
      var zPol = pola && !liniowy(), wymagany = zPol && wzrostWymagany(), dzien = data();
      var napis = 'Data ' + (nieznana.checked ? 'pomiaru' : Z.data);
      blokLinii.hidden = czeka() || !liniowy();
      inny.hidden = pola;
      blokZrodla.hidden = (popraw && !por.przerwa) || !pola;
      blokDaty.hidden = blokPol.hidden = !zPol;
      napisDaty.textContent = etykietaDaty.textContent = napis;
      if (!blokLinii.hidden) {
        liniaDaty.textContent = dataPL(pomiar.dateISO);
        liniaPomiaru.textContent = liczbaPL(pomiar.masa, 1) + ' kg · ' + (pomiar.wzrost > 0 ? liczbaPL(pomiar.wzrost, 1) + ' cm' : 'bez wzrostu');
        liniaRoznica.textContent = popraw && !naprawa ? Wi().zdaniePoprawki(p, pomiar) : '';
        liniaRoznica.hidden = !liniaRoznica.textContent;
      }
      blokWzrostu.hidden = !(wymagany || (zPol && (popraw || zPomiarem)));
      etykietaWzrostu.textContent = wymagany ? 'Wzrost' : 'Wzrost (opcjonalnie)';
      if (wymagany) pH.setAttribute('aria-required', 'true'); else pH.removeAttribute('aria-required');
      masaInfo.hidden = popraw || nieznana.checked || !pDate.value || pDate.value >= dzienWizyty;
      dataInfo.textContent = por.podData ? por.podData : co !== 'dopisz' || !przebieg.pierwszy ? '' : przebieg.koniec
        ? 'Od ' + dataPL(przebieg.koniec) + ' do ' + dataPL(przebieg.pierwszy) + '.' : 'Najpóźniej ' + dataPL(przebieg.pierwszy) + ', dzień pierwszego wpisu.';
      dataInfo.hidden = !dataInfo.textContent;
      wiekPole.opisz(nieznana.checked ? 'pomiaru' : Z.data);
      wiekPole.wezel.hidden = czeka() || (popraw && (!dzien || wiekWpisu(dzien))) || przedUrodzeniem(dzien) || !!wiekZDanych(dzien || Dz().dzisISO());
      nieznanaInfo.textContent = nieznana.checked ? 'Zapisze się Kontynuacja. Ocena leczenia ruszy, gdy dopiszesz Włączenie.' : '';
      nieznanaInfo.hidden = !nieznana.checked;
      przeczytaj();
      // Zapisanego Zakończenia zamknięcie okna nie cofa, więc „Anuluj” by myliło (decyzja właściciela 2026-12-31).
      // Po niepewnym zapisie też: wpis może już być w dzienniku, a po zamknięciu okna sprawdza to `zakoncz` (etap 6).
      anuluj.textContent = polowa || niepewne || nieaktualne ? 'Zamknij' : 'Anuluj';
      if (!zapisywanie) zapisz.textContent = popraw && polowa ? 'Dokończ' : popraw && niepewne ? 'Spróbuj ponownie' : polowa ? 'Zapisz ' + nazwaLeku(zapisywanyLek()) : nieznana.checked ? 'Zapisz Kontynuację' : Z.zapisz;
      zdanie.hidden = wizytaZapisana || !(popraw ? zapiszeWizyte() : otwarta.nowa || niezapisaneZmiany());
      razem.textContent = drugi && !czeka() && kroki().length > 1 ? 'Data i pomiar zmienią się też we wpisie ' + wpisZLekiem(drugi.punkt) + '.' : '';
      razem.hidden = !razem.textContent;
      ustawWiekLeku();
    }
    /** „Popraw” zapisze też wizytę: zmiana przebiegu nową albo zmienioną, zwykła Kontynuacja z gabinetu tylko nową, od pacjenta nigdy. */
    function zapiszeWizyte() {
      if (czeka()) return false;
      if (!wplywa(kroki())) return !!otwarta && Wi().nadalNowa(ctx, otwarta);
      var v = zdarzeniaWKarcie() ? Wi().dostepZdarzen(ctx).wizyta : null;
      return !!v && (v.nowa || niezapisaneZmiany());
    }
    /** Lek poza wiekiem ze wskazania: jedno zdanie pod lekiem, bez zatrzymywania zapisu. Wiek z pliku danych leków. */
    function ustawWiekLeku() {
      var x = co === 'zakoncz' || (popraw && lekBezZmian()) ? null : lekZTabeli(), dzien = data(), a = x && dzien ? wiek(dzien) : null, tekst = '';
      if (a && a.ageYears < x.wiekMinLata) {
        tekst = (dzien < Dz().dzisISO() ? 'W dniu ' + (nieznana.checked ? 'pomiaru' : 'włączenia') + ' pacjent miał ' : 'Pacjent ma ') + latSlownie(a.ageYears) + '. Ten lek jest zarejestrowany od ' + x.wiekMinLata + ' lat.';
      }
      if (wiekInfo.textContent !== tekst) wiekInfo.textContent = tekst;
      wiekInfo.hidden = !tekst;
      przeczytaj();
    }

    var dawki = [], dalszeDawki = '';
    function ustawDawki() {
      if (co === 'zakoncz') return;
      var tenSamLek = popraw && lekBezZmian(), zapisana = tenSamLek ? p.dose || '' : '';
      if (tekstowa) { pInna.value = zapisana; if (tenSamLek) dawkaNaStart = poleDawki(); return; }
      var x = lekZTabeli(), wiersze = x ? x.dawki.map(function (r) { return { label: r.etykieta, dose: r.dawka, note: r.uwaga }; }) : [];
      dawki = Dz().podpowiedziDawek(wiersze, x && x.czestosc).dawki;
      // Ostatni wiersz tabeli bez jednej dawki (np. „5, 10 lub 15 mg”) dotyczy dalszych dawek, więc stoi przy „Inna dawka…”.
      var ostatni = Dz().podpowiedziDawek(wiersze.slice(-1), x && x.czestosc);
      dalszeDawki = ostatni.dawki.length || !ostatni.uwagi.length ? '' : ostatni.uwagi[0] + '.';
      // Jednostka z tabeli, gdy mają ją wszystkie dawki tego leku („mg / tydz.”); bez wspólnej (tabletki rano i wieczorem) pole na tekst.
      var jednostki = dawki.map(function (r) { var j = /^\d+(?:,\d+)?\s+(\D+)$/.exec(r.wartosc); return j ? j[1] : ''; });
      innaJednostka.textContent = jednostki.length && jednostki[0] && jednostki.every(function (j) { return j === jednostki[0]; }) ? jednostki[0] : '';
      pInna.setAttribute('inputmode', innaJednostka.textContent ? 'decimal' : 'text');
      innaWiersz.classList.toggle('vdo-inna-tekst', !innaJednostka.textContent);
      wyczysc(sDawka);
      [{ wartosc: '', tekst: x ? 'Wybierz dawkę' : '—' }].concat(dawki, x ? [{ wartosc: '*', tekst: 'Inna dawka…' }] : []).forEach(function (r) {
        sDawka.appendChild(el('option', { value: r.wartosc, text: r.tekst || r.wartosc }));
      });
      sDawka.value = '';
      pInna.value = '';
      sDawka.disabled = !x;
      sDawka.hidden = !x && (!maWybor || tenSamLek || sLek.value === 'naprawa'); // „Dopisz” i „Popraw” przy dawnym leku spoza tabeli: sam tekst
      etykietaDawki.setAttribute('for', sDawka.hidden ? 'vdoInna' : 'vdoDawka');
      if (zapisana && sDawka.hidden) pInna.value = zapisana;
      else if (zapisana) { // dawka spoza listy albo zapisana inaczej zostaje jako dodatkowa pozycja
        var ta = Dz().dawkaPL(zapisana), jest = dawki.some(function (r) { return r.wartosc === ta; });
        if (!jest) sDawka.insertBefore(el('option', { value: 'wpis', text: ta }), sDawka.children[1] || null);
        sDawka.value = jest ? ta : 'wpis';
      }
      if (tenSamLek) dawkaNaStart = poleDawki();
      zmianaDawki();
    }
    function zmianaDawki() {
      var r = dawki.filter(function (y) { return y.wartosc === sDawka.value; })[0];
      var tekst = sDawka.value === '*' ? dalszeDawki : r && !/^dawka\b/i.test(r.uwaga) ? r.uwaga : '';
      innaWiersz.hidden = !innaDawka();
      if (innaWiersz.hidden) pInna.value = '';
      dawkaInfo.textContent = tekst;
      dawkaInfo.hidden = !tekst;
    }

    // ── Okno ──
    var zapisywanie = false, niepewne = false, wizytaZapisana = false, zapisano = false, naStart = null, zgody = {}, akcja = null;
    var polowa = false; // zmiana leku: z dwóch wpisów zapisał się jeden
    var nieaktualne = false, opisPoprawki = null; // „Popraw”: wpisy zmieniły się poza tym oknem; zdania po zapisie
    function tresc() {
      if (popraw) return JSON.stringify([sLek.value, dawka(), pDate.value, pW.value, pH.value, wiekPole.tekst(), pNote.value]);
      return JSON.stringify([sLek.value, co === 'zakoncz' ? '' : dawka(), zrodlo(), liniowy() ? '' : [pDate.value, pW.value, pH.value], wiekPole.tekst(), nieznana.checked, pNote.value]);
    }
    function pierwszePuste() { return [pDate, pW, pH].filter(function (x) { return widoczny(x) && !x.value; })[0] || pDate; }
    var opcje = {
      homeContext: ctx.homeContext, zapisywanie: function () { return zapisywanie; },
      niezapisane: function () { return zapisywanie || niepewne || polowa || (naStart !== null && tresc() !== naStart); },
      onZamkniecie: function () {
        if (zapisano || zapisywanie) return;
        if (nieaktualne && aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({}); // następne okno ma pokazać to, co jest w dzienniku
        if (!polowa && !niepewne) return;
        // Wpis jest już w dzienniku albo mógł w nim powstać: wizyta zapisuje się wtedy także bez nowego leku, żeby listy pacjentów go znały.
        naCzasAkcji(ctx, dokoncz);
      }
    };
    rozpoznajPomiar();
    ustawDawki();
    ustaw();
    var o = okno(Z.tytul, [ctx.nazwa, popraw && !maWybor && !por.stale ? przebieg.nazwa : '', co !== 'zmien' && (popraw ? przebieg.cykli : przebieg.numer) > 1 ? 'cykl\u00a0' + przebieg.numer : ''].filter(Boolean).join(' · '), forma, opcje);
    if (!o) return null;
    o.panel.classList.add('vdo-dialog-e5');
    var tytul = o.panel.querySelector('.vdo-dialog-title');
    tytul.setAttribute('tabindex', '-1');
    // Zakończenie nie ma pól wymaganych: fokus na tytule, żeby Enter niczego nie zapisał.
    // „Popraw” ma wszystko wypełnione: fokus na tytule, żeby telefon nie otwierał klawiatury.
    opcje.fokus = por.fokus === 'data' ? pDate : por.fokus === 'dawka' ? (tekstowa || sDawka.hidden ? pInna : sDawka) : naprawa && pola ? pH : popraw ? tytul : maWybor ? sLek : pola ? pierwszePuste() : tytul;
    naStart = tresc();
    if (czeka()) czekajNaPomiar(); else sprawdzWstepnie();

    function czekajNaPomiar() {
      powiedz('info', Wi().POMIAR_NIEGOTOWY);
      Wi().gotowyPomiar(otwarta).then(function (teraz) {
        if (!teraz.gotowy || pomiar.gotowy || zapisywanie || !o.isCurrent()) return;
        przyjmijPomiar(teraz);
      });
    }
    /** Pierwszy gotowy pomiar: dopiero teraz wiadomo, jakie pola pokazać. */
    function przyjmijPomiar(teraz) {
      var nietkniete = tresc() === naStart;
      pomiar = teraz;
      rozpoznajPomiar();
      ustaw();
      if (nietkniete) naStart = tresc();
      sprawdzWstepnie();
      if (pola && !maWybor && !popraw && doc().activeElement === tytul) { try { pierwszePuste().focus(); } catch (_e) { /* brak fokusu */ } }
    }
    function zmiana() {
      zgody = {};
      pokazOdmowe(null);
      ustaw();
      sprawdzWstepnie();
    }

    anuluj.addEventListener('click', function () { if (!zapisywanie) o.zamknij(); });
    sLek.addEventListener('change', function () { ustawDawki(); zmiana(); });
    sDawka.addEventListener('change', function () { zmianaDawki(); zmiana(); if (sDawka.value === '*') { try { pInna.focus(); } catch (_e) { /* brak fokusu */ } } });
    nieznana.addEventListener('change', zmiana);
    [pInna, pDate, pW, pH].concat(wiekPole.pola).forEach(function (x) { x.addEventListener('input', zmiana); });
    pDate.addEventListener('change', zmiana);
    inny.addEventListener('click', function () {
      pola = true;
      if (!popraw) zbudujWybor('');
      wyczyscPola();
      zmiana();
      try { pDate.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
      odslon(blokPol);
    });
    forma.addEventListener('submit', function (ev) { ev.preventDefault(); });
    forma.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    zapisz.addEventListener('click', function () { proba(); });

    // ── Zapis ──
    function zapytaj(kod, tekst, wroc, etykieta, zgoda) {
      powiedz('warn', tekst, [
        { etykieta: etykieta, run: function () { powiedz('', ''); if (typeof wroc === 'function') { wroc(); return; } try { wroc.focus(); } catch (_e) { /* brak fokusu */ } } },
        { etykieta: zgoda, glowny: true, run: function () { zgody[kod] = true; proba(); } }
      ]);
    }
    /** Pola na czas zapisu i niepewnego wyniku: ponowienie musi iść z tymi samymi danymi. */
    function zablokujPola(tak) {
      [sLek, sDawka, pInna, pDate, pW, pH, nieznana, inny, pNote].concat(wiekPole.pola).forEach(function (x) { x.disabled = tak; });
      if (!tak) sDawka.disabled = maWybor && !sLek.value;
      if (skad) skad.zablokuj(tak);
    }
    /** Pomiar wizyty zmienił się przy otwartym oknie. */
    function nowyPomiar(teraz) {
      zgody = {};
      if (teraz.gotowy) { pomiar = teraz; if (pola && zTejWizyty && Wi().maPomiar(teraz)) zPomiarem = true; else rozpoznajPomiar(); }
      ustaw();
      pokazOdmowe({ pole: null, tekst: teraz.gotowy ? POMIAR_ZMIENIONY : Wi().POMIAR_NIEGOTOWY });
    }
    /** Drugie okno zmieniło lek albo dawkę: okno pokazuje te, które są teraz w dzienniku. */
    async function odswiezPrzebieg() {
      try { stan = (await Dz().listaDoZapisu(pid, { formularz: w.obesityTherapyPoints })).stan; } catch (_e) { return; } // ponowienie odmówi jeszcze raz
      var dawna = przebieg.nazwa, teraz = przebiegLeczenia(stan, co);
      if (!teraz.cykl) return;
      przebieg = teraz;
      blokDotychczasowego.querySelector('.vdo-value').textContent = dotychczasowy();
      if (co !== 'zmien' || przebieg.nazwa === dawna) return;
      wyczysc(sLek);
      opcjeLeku().forEach(function (x) { sLek.appendChild(x); });
      sLek.value = '';
      ustawDawki();
    }
    function proba() {
      if (zapisywanie || !aktualny(ctx) || !o.isCurrent()) return;
      przeczytane[2] = ''; // to samo zdanie po ponownym kliknięciu czyta się jeszcze raz
      if (niepewne || polowa) { wyslij(); return; } // ta sama akcja i te same dane
      if (!naprawa && (liniowy() || czeka())) {
        var teraz = Wi().pomiarWizyty(otwarta);
        if (!teraz.gotowy) { pokazOdmowe({ pole: null, tekst: Wi().POMIAR_NIEGOTOWY }); return; }
        if (!pomiar.gotowy) { przyjmijPomiar(teraz); return; }
        if (!Wi().tenSamPomiar(teraz, pomiar)) { nowyPomiar(teraz); return; }
      }
      var z = popraw ? odmowaPopraw() : odmowa(false);
      if (z) { odmow(z); return; }
      pokazOdmowe(null);
      if (popraw) { probaPoprawki(); return; }
      var dzien = data();
      if (co !== 'zakoncz' && !dawka() && !zgody.dawka) { zapytaj('dawka', 'Nie podano dawki. Zapisać bez niej?', innaDawka() ? pInna : sDawka, 'Uzupełnij', 'Zapisz bez dawki'); return; }
      if (dzien > Dz().dzisISO() && !zgody.data) { zapytaj('data', 'Data (' + dataPL(dzien) + ') jest z przyszłości. Zapisać mimo to?', widoczny(pDate) ? pDate : inny, 'Popraw datę', 'Zapisz mimo to'); return; }
      // Po pewnym „nie zapisano” zawsze nowa akcja z obecnym stanem wizyty: poprzednia mogła ją już zapisać albo trafić na jej zapis.
      var wizyta = Wi().stanWizyty(ctx);
      if (!wizyta || (wizyta.visitId && wizyta.visitId !== otwarta.visitId)) { pokazOdmowe({ pole: null, tekst: WIZYTA_ZMIENIONA }); return; }
      if (wizyta.blokada) { pokazOdmowe({ pole: null, tekst: WIZYTA_ZAJETA }); return; }
      otwarta = wizyta;
      akcja = zdarzenie(ctx, { otwarta: wizyta, wpisy: wpisy(), powtorka: zgody.powtorka === true,
        dotychczasowy: konczy ? { nazwa: przebieg.nazwa, dawka: przebieg.dawka } : null });
      wyslij();
    }
    /** Pytania „Popraw” stoją razem w jednej ramce. Zgoda dotyczy dokładnie tych zdań; zmiana pola ją kasuje. */
    function zapytajRazem(zdania, zgoda) {
      powiedz('warn', zdania.join(' '), [
        { etykieta: 'Wróć', run: function () { powiedz('', ''); try { zapisz.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ } } },
        { etykieta: 'Zapisz mimo to', glowny: true, run: function () { zgoda(); proba(); } }
      ]);
      try { msg.querySelector('button').focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
    }
    function zPrzyszlosci() {
      var d = data();
      return d !== wpis.punkt.dateISO && d > Dz().dzisISO() ? [{ kod: 'przyszlosc', tekst: 'Data (' + dataPL(d) + ') jest z przyszłości.' }] : [];
    }
    function probaPoprawki() {
      var lista = kroki(), pytania = naprawa ? zPrzyszlosci() : Dz().pytaniaPoprawki(stan, lista), klucz = JSON.stringify(pytania);
      if (pytania.length && zgody.pytania !== klucz) {
        zapytajRazem(pytania.map(function (x) { return x.tekst; }), function () { zgody.pytania = klucz; });
        return;
      }
      var powtorka = zgody.powtorka === true || pytania.some(function (x) { return x.kod === 'powtorka'; }), pokazany = Dz().skutekZmian(stan, lista).klucz;
      var d = lista[0].dane, oba = lista.length > 1;
      opisPoprawki = { zdanie: 'Poprawiono ' + (oba ? 'zmianę leku ' + zDnia(d.dateISO) : wpisZDnia(d)) + '.', polowa: oba ? zdaniePolowy('Poprawiono', lista.map(function (k) { return wpisZLekiem(k.dane); })) : null };
      if (naprawa) opisPoprawki = { zdanie: por.zdanie(d), polowa: por.polowa || null };
      opisPoprawki.porzadek = !!porzadek;
      if (wplywa(lista)) {
        var wizyta = Wi().stanWizyty(ctx);
        if (!wizyta || (otwarta && wizyta.visitId && wizyta.visitId !== otwarta.visitId)) { pokazOdmowe({ pole: null, tekst: WIZYTA_ZMIENIONA }); return; }
        if (wizyta.blokada) { pokazOdmowe({ pole: null, tekst: WIZYTA_ZAJETA }); return; }
        otwarta = wizyta;
        akcja = zdarzenie(ctx, { otwarta: wizyta, kroki: lista, powtorka: powtorka, pokazany: pokazany, zrodlo: por.zrodlo });
      } else {
        if (otwarta) otwarta.nowa = Wi().nadalNowa(ctx, otwarta);
        akcja = zwyklaZmiana(ctx, { wpis: wpis, krok: lista[0], otwarta: otwarta, powtorka: powtorka, pokazany: pokazany });
      }
      wyslij();
    }
    /** Co najmniej jeden wpis jest w dzienniku albo po niepewnym zapisie mógł powstać: okno znika, a wizyta się zapisuje. */
    function dokoncz() {
      zapisano = true;
      o.zamknij();
      return dokonczZdarzenie(ctx, akcja, popraw ? opisPoprawki : { co: co, nieznana: nieznana.checked, nazwa: nazwaLeku(zapisywanyLek()), dawny: przebieg.nazwa });
    }
    function wyslij() {
      zapisywanie = true;
      niepewne = false;
      pokazOdmowe(null);
      zablokujPola(true);
      zapisz.disabled = anuluj.disabled = true;
      zapisz.textContent = 'Zapisywanie…';
      prowadzZapis(ctx, akcja, { isCurrent: o.isCurrent, dokoncz: dokoncz,
        wynik: function (_r, tylkoPolowa) { zapisywanie = false; polowa = tylkoPolowa; },
        porzuc: function () { zapisano = true; o.zamknij(); }, pokaz: pokazWynik });
    }
    /** Nic nie zapisano albo tylko połowę zmiany leku: okno zostaje z danymi i mówi dlaczego. */
    async function pokazWynik(r) {
      wizytaZapisana = wizytaZapisana || r.wizytaZapisana;
      niepewne = !r.pewne;
      nieaktualne = popraw && r.pewne && INNY_NIZ_W_OKNIE.test(r.kod);
      if (!o.isCurrent()) { pokazBlad(ctx, tekstWyniku(r).tekst); return false; } // okno zniknęło razem z Kartą
      if (!popraw && (r.kod === 'reguly' || r.kod === 'inny-cykl')) {
        // Drugie okno zmieniło w tym czasie dziennik: zdanie ma podać daty, które są tam teraz.
        try {
          stan = (await Dz().listaDoZapisu(pid, { formularz: w.obesityTherapyPoints })).stan;
          var teraz = przebiegLeczenia(stan, co);
          if (co === 'wlacz' || teraz.cykl) przebieg = Object.assign({}, teraz, { numer: przebieg.numer, lek: przebieg.lek, nazwa: przebieg.nazwa, dawka: przebieg.dawka });
        } catch (_e) { /* zdanie z tym, co okno wiedziało */ }
      }
      if (r.kod === 'leczenie-zmienione') await odswiezPrzebieg();
      if (!o.isCurrent()) return false;
      zapisz.disabled = anuluj.disabled = false;
      if (!niepewne && !polowa) zablokujPola(false);
      if (r.kod === 'pomiar-zmieniony' && naprawa) zTejWizyty = false; // wartości są z wpisu, więc zapiszą się bez oznaczenia pomiaru wizyty
      else if (r.kod === 'pomiar-zmieniony') { nowyPomiar(Wi().pomiarWizyty(otwarta)); return false; }
      ustaw();
      if (nieaktualne) { // z tych danych nic się już nie zapisze
        zapisz.disabled = true;
        pokazOdmowe(tekstWyniku(r));
        try { anuluj.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
        return false;
      }
      if (popraw && r.kod === 'powtorka') { // powtarzany wpis dodano w innym oknie, gdy to było otwarte
        zapytajRazem([Dz().pytanieOPowtorke(r.odmowa.punkt)], function () { zgody.powtorka = true; });
        return false;
      }
      if (r.kod === 'powtorka') {
        var q = r.odmowa.punkt;
        zapytaj('powtorka', 'Możliwy duplikat — ' + dataPL(q.dateISO) + ' jest już wpis ' + liczbaPL(q.weight, 1) + ' kg (' + (q.weightSource || 'gabinet') + '). Zapisać drugi?', o.zamknij, 'Nie zapisuj', 'Zapisz mimo to');
        return false;
      }
      var z = tekstWyniku(r);
      if (z.pole) odmow(z);
      else {
        try { zapisz.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
        pokazOdmowe(z);
      }
      return false;
    }
    function tekstWyniku(r) {
      if (popraw) return r.kod === 'wiek' ? { pole: 'wiek', tekst: PODAJ_WIEK } : { pole: null, tekst: tekstZmiany(r, polowa ? opisPoprawki.polowa : null) };
      if (polowa && r.pewne) return { pole: null, tekst: 'Zapisano tylko zakończenie ' + (przebieg.nazwa || 'leczenia') + '. ' + nazwaLeku(zapisywanyLek()) + ' jeszcze nie.' };
      if (r.kod === 'zajeta' || r.kod === 'zapis-trwa') return { pole: null, tekst: WIZYTA_ZAJETA };
      if (!r.pewne) return { pole: null, tekst: 'Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.' };
      if (r.kod === 'reguly' || r.kod === 'inny-cykl') return oDacie(r.kod === 'inny-cykl' ? r.kod : r.odmowa.kod, r.odmowa.komunikat);
      if (r.kod === 'leczenie-zmienione') return { pole: null, tekst: LECZENIE_ZMIENIONE };
      if (r.kod === 'wiek') return { pole: 'wiek', tekst: PODAJ_WIEK };
      if (r.kod === 'wizyta-zmieniona' || r.kod === 'poza-wizyta') return { pole: null, tekst: WIZYTA_ZMIENIONA };
      var powod = POWOD_ZDARZENIA[co === 'wlacz' ? 'wlaczenie' : 'trwa'][r.kod];
      if (powod) return { pole: null, tekst: powod };
      if (/^(drugi-wpis-wizyty|pomiary-zmienione|pomiar-niegotowy)$/.test(r.kod)) return { pole: null, tekst: r.tekst };
      if (r.kod === 'wizyta-niezapisana' && !wizytaZapisana && brakWiekuWFormularzu()) return { pole: null, tekst: BRAK_WIEKU_WIZYTY };
      return { pole: null, tekst: wizytaZapisana ? 'Wpisu nie zapisano. Spróbuj ponownie.' : 'Nie zapisano. Spróbuj ponownie.' };
    }
    return o;
  }

  /** `praca` na wpisach: do jej końca przyciski Karty są nieaktywne, a następne działanie czeka. */
  function naCzasAkcji(ctx, praca) {
    var odblokuj = function () { zablokujPrzyciski(ctx, false); };
    zablokujPrzyciski(ctx, true);
    return (Wi() ? Wi().naCzasZdarzenia(ctx.patientId, praca) : Promise.resolve().then(praca)).then(odblokuj, odblokuj);
  }

  /**
   * Zapis z okna albo z przycisku Karty. `akcja` — z `zdarzenie` albo `zwyklaZmiana`. `u`: isCurrent() — okno nadal stoi;
   * wynik(r, polowa) — po każdej próbie; dokoncz() — jest co dokończyć, okno się zamyka; porzuc() — inny pacjent, konto albo zamknięta
   * Karta; pokaz(r) — nic nie zapisano albo tylko jeden z dwóch wpisów, a drugi da się jeszcze zapisać.
   */
  function prowadzZapis(ctx, akcja, u) {
    return naCzasAkcji(ctx, function () {
      return akcja.zapisz().then(function (r) {
        // Wpis jest w dzienniku, także gdy Karta zniknęła w trakcie: bez zapisu wizyty listy pacjentów by go nie poznały.
        // Po połowie zmiany leku okno zostaje, dopóki ponowienie może zapisać drugi wpis.
        var polowa = r.stan === 'polowa' && u.isCurrent() && DO_PONOWIENIA.test(r.kod);
        u.wynik(r, polowa);
        if (r.wpisy.zapisane.length && !polowa) return u.dokoncz();
        if (r.stan === 'przerwano' || r.kod === 'karta-zamknieta') { u.porzuc(); return false; }
        return u.pokaz(r);
      });
    });
  }

  /**
   * Poprawka albo usunięcie zwykłej Kontynuacji: { zapisz(), zakoncz() } o wynikach jak w `zdarzenie`, ale drogą zapiszWpis — całej wizyty
   * nie zapisuje, a wpisu od pacjenta w ogóle z nią nie wiąże. `o`: wpis, krok (z `widziane`), otwarta, powtorka, pokazany,
   * cofnij — zdanie paska „Cofnij” po usunięciu, które da się cofnąć.
   */
  function zwyklaZmiana(ctx, o) {
    var pid = ctx.patientId, p = daneWpisuKarty(o.wpis), k = o.krok, usuwa = k.rodzaj === 'usun', plan = null, niepewne = false, gotowe = false, ostatni = null;
    function wynik(kod, nad) {
      var id = plan ? [plan.entryId] : [];
      return ostatni = Object.assign({ stan: gotowe ? 'calosc' : 'nic', kod: kod || null, tekst: '', wpisy: { zapisane: gotowe ? id : [], brakujace: gotowe ? [] : id },
        kroki: [{ ktory: 0, rodzaj: k.rodzaj, zapisany: gotowe }], ktory: null, odmowa: null, pewne: !niepewne, wizytaZapisana: false }, nad);
    }
    /** Co mówi dziennik o tej wersji po błędzie zapisu: true — jest, false — nie ma, null — nie wiadomo. */
    function wDzienniku() {
      return Dz().wczytaj(pid, ctx.migawka).then(function (stan) { return plan.wersje.every(function (v) { return Dz().maWersje(stan, v.id); }); }).catch(function () { return null; });
    }
    function poZapisie(plan) {
      if (usuwa) {
        if (o.cofnij) ostatnieUsuniecie[pid] = { wpisy: [plan.entryId], visitId: null, zdanie: o.cofnij };
        if (Wi()) Wi().poUsunieciu(pid, plan.entryId);
      }
    }
    async function poBledzie(kod, tekst) {
      var jest = plan ? await wDzienniku() : false;
      niepewne = jest === null;
      gotowe = jest === true;
      if (gotowe) {
        ostatnioZapisany[pid] = plan.entryId;
        poZapisie(plan);
        if (aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({});
      }
      return wynik(gotowe ? null : kod, { tekst: tekst || '' });
    }
    async function zapisz() {
      if (!aktualny(ctx)) return wynik('karta-zamknieta');
      if (niepewne) {
        await poBledzie('blad-zapisu');
        if (gotowe || niepewne) return ostatni;
      }
      var odmowa = null, zapisywane = false;
      function sprawdz(stan) {
        var wpis = Dz().wpisPunktu(stan, k.id), r = Dz().odmowaKroku(stan, wpis, k) ? null : Dz().sprawdzZmiany(stan, [k]);
        if (!r || !r.ok || Dz().wplywNaPrzebieg(stan, k) || Dz().skutekZmian(stan, [k]).klucz !== o.pokazany) { odmowa = { kod: 'wpis-zmieniony' }; return WPISY_ZMIENIONE; }
        var bylo = wpis.punkt, taki = o.powtorka || usuwa || (bylo.dateISO === k.dane.dateISO && Number(bylo.weight) === Number(k.dane.weight)) ? null : Dz().duplikat(stan, k.dane, [bylo.id]);
        if (taki) { odmowa = { kod: 'powtorka', odmowa: { kod: 'powtorka', punkt: taki.punkt } }; return 'powtórka'; }
        if (!k.zWizyty || usuwa) { zapisywane = true; return null; }
        // Masa albo wzrost mogły się zmienić w formularzu podczas zapisu wizyty i odczytu dziennika.
        return Wi().gotowyPomiar(o.otwarta).then(function (pomiar) {
          if (!pomiar.gotowy) { odmowa = { kod: 'pomiar-niegotowy', tekst: Wi().POMIAR_NIEGOTOWY }; return odmowa.tekst; }
          if (!Wi().tenSamPomiar(pomiar, { masa: k.dane.weight, wzrost: k.dane.height || null, dateISO: k.dane.dateISO })) { odmowa = { kod: 'pomiar-zmieniony' }; return Wi().POMIAR_NIEGOTOWY; }
          zapisywane = true;
          return null;
        });
      }
      try {
        await zapiszWpis(ctx, p, function (wizyta) {
          return plan || (plan = Dz().planDzialania(ctx.stan, pid, { rodzaj: k.rodzaj, id: k.id, dane: k.dane }, wizyta ? { wizyta: wizyta } : undefined));
        }, { czynnosc: 'popraw', otwarta: o.otwarta, pomiar: k.zWizyty === true, sprawdz: sprawdz, po: poZapisie });
        gotowe = true;
        return wynik();
      } catch (e) {
        if (odmowa) return wynik(odmowa.kod, odmowa);
        if (!zapisywane || !plan || !plan.ok) return wynik('odmowa', { tekst: e && e.forUser ? e.message : '' });
        return poBledzie('odmowa', e && e.forUser ? e.message : '');
      }
    }
    return Object.freeze({ zapisz: zapisz, zakoncz: function () { return niepewne ? poBledzie('blad-zapisu') : Promise.resolve(ostatni || wynik()); }, stan: function () { return ostatni; } });
  }

  /** Zdanie po nieudanej poprawce, usunięciu albo przywróceniu (§ 5). `polowa(r)` — zdanie o zapisanym jednym z dwóch wpisów. */
  function tekstZmiany(r, polowa) {
    if (polowa && r.pewne) return polowa(r);
    if (r.kod === 'zajeta' || r.kod === 'zapis-trwa') return WIZYTA_ZAJETA;
    if (!r.pewne) return NIEPEWNE;
    if (INNY_NIZ_W_OKNIE.test(r.kod)) return WPISY_ZMIENIONE;
    if (r.kod === 'wizyta-zmieniona' || r.kod === 'poza-wizyta') return WIZYTA_ZMIENIONA;
    if (r.kod === 'starsza') return ZMIENISZ_W_WIZYCIE;
    if (r.kod === 'okno') return ZMIENISZ_W_GABINECIE;
    if (r.kod === 'zegar') return ZLY_ZEGAR;
    if (/^(drugi-wpis-wizyty|pomiary-zmienione|pomiar-niegotowy|odmowa)$/.test(r.kod) && r.tekst && r.tekst !== WIZYTA_NIEZAPISANA) return r.tekst;
    if (r.kod === 'wizyta-niezapisana' && !r.wizytaZapisana && brakWiekuWFormularzu()) return BRAK_WIEKU_WIZYTY;
    return 'Nie zapisano. Spróbuj ponownie.';
  }

  /**
   * Wpis jest w dzienniku, okno zamknięte: zapis wizyty i jedno zdanie o wyniku. true — zapisało się wszystko.
   * Po niepewnym zapisie wpisu może nie być: „Zmiany nie zapisano.”, a Karta czyta dziennik od nowa. Bez zdania, gdy nadal nie wiadomo.
   * `opis`: co, nieznana, nazwa — lek z okna, dawny — lek sprzed zmiany ('' gdy go nie zapisano). Dla poprawki, usunięcia i
   * przywrócenia: zdanie, polowa(r) — gdy zapisał się jeden z dwóch wpisów, cofnij — ostatnieUsuniecie dla paska „Cofnij”, usuwa — to
   * usunięcie, porzadek — naprawa z paska: gdy nie został żaden problem, zdanie „Zapis uporządkowany.”, ponow — działanie bez okna: gdy nadal nie wiadomo, zdanie zostaje, a ten sam przycisk ponawia.
   */
  async function dokonczZdarzenie(ctx, akcja, opis) {
    var pid = ctx.patientId, r;
    if (!Wi()) { await akcja.zakoncz(); return true; }
    Wi().zapamietaj(pid, 'info', 'Zapisywanie…', { trwa: true, zamiastLinii: true });
    odswiezKomunikat(ctx);
    r = await akcja.zakoncz();
    // „Usuń” albo „Cofnij” zaczęte w tej samej chwili: zapis wizyty czeka na ich koniec.
    for (var i = 0; r.kod === 'zapis-trwa' && i < 3; i++) {
      await Promise.resolve(Wi().zapisBezOkna(pid)).catch(function () { return false; });
      r = await akcja.zakoncz();
    }
    if (r.stan === 'przerwano') { // inny pacjent, inne konto albo blokada: nie ma komu mówić
      Wi().zapomnij(pid);
      odswiezKomunikat(ctx);
      return false;
    }
    if (!r.wpisy.zapisane.length) {
      if (r.pewne) Wi().zapamietaj(pid, 'warn', 'Zmiany nie zapisano.');
      else if (opis.ponow) Wi().zapamietaj(pid, 'err', NIEPEWNE);
      else Wi().zapomnij(pid);
      odswiezKomunikat(ctx);
      if (!r.pewne && opis.ponow) { fokusNaKomunikat(pid); return false; } // bez rysowania od nowa: przycisk do ponowienia ma zostać
      if (aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({});
      if (r.pewne) fokusNaKomunikat(pid);
      return false;
    }
    if (opis.zdanie) {
      var cala = r.stan === 'calosc', brak = r.wpisy.brakujace.length > 0, naprawi = r.kod !== 'zamknieta' && r.kod !== 'nowsza-wizyta';
      var zPaskiem = cala && !brak && !!ostatnieUsuniecie[pid] && ostatnieUsuniecie[pid].zdanie === opis.zdanie; // zwykłą Kontynuację zapamiętał jej zapis
      if (cala && !brak && opis.cofnij) { ostatnieUsuniecie[pid] = opis.cofnij; zPaskiem = true; }
      if (opis.usuwa && !zPaskiem) delete ostatnieUsuniecie[pid]; // pasek dotyczy tylko ostatniego usunięcia
      if (brak) Wi().zapamietaj(pid, r.pewne ? 'warn' : 'err', r.pewne ? opis.polowa(r) : NIEPEWNE); // o drugim wpisie nie wiadomo
      else if (!cala) {
        Wi().zapamietaj(pid, 'warn', naprawi ? WIZYTA_PO_ZMIANIE : 'Zmianę zapisano, ale wizyty nie.', { zamiastLinii: naprawi });
      } else if (zPaskiem) Wi().zapomnij(pid); // zdanie stoi w pasku „Cofnij”
      else Wi().zapamietaj(pid, 'info', opis.porzadek && await uporzadkowany(pid) ? 'Zapis uporządkowany.' : opis.zdanie);
      odswiezKomunikat(ctx);
      if ((zPaskiem || opis.usuwa) && narysowana && narysowana.patientId === pid) narysowana.odswiezWiersze(true);
      fokusNaKomunikat(pid);
      return cala && !brak;
    }
    // Drugie okno mogło w tym czasie zapisać Włączenie tego leczenia: nie ma wtedy czego dopisywać.
    var dopisac = opis.nieznana && r.stan === 'calosc' && await bezWlaczeniaWDzienniku(pid, r.wpisy.zapisane[0]);
    var brakuje = r.pewne && r.wpisy.brakujace.length > 0, dawny = opis.dawny ? ': ' + opis.dawny : '';
    if (brakuje && !await trwaWDzienniku(pid)) {
      // O wizycie, która się nie zapisała, mówi żółta linia: pod tym zdaniem zostaje widoczna.
      Wi().zapamietaj(pid, 'warn', 'Leczenie ' + (opis.dawny ? opis.dawny + ' ' : '') + 'zakończone, nowego leku nie zapisano. Dodaj go przez „+\u00a0Włączenie”.');
    } else if (r.stan === 'calosc') {
      Wi().zapamietaj(pid, 'info', brakuje ? 'Zakończono leczenie' + dawny + '.' // nowe leczenie zapisało już drugie okno
        : opis.co === 'zmien' ? 'Zmieniono lek' + (opis.dawny ? dawny + ' → ' : ' na ') + opis.nazwa + '.'
        : opis.co === 'zakoncz' ? 'Zakończono leczenie' + (opis.nazwa ? ': ' + opis.nazwa : '') + '.'
        : opis.nieznana ? 'Zapisano Kontynuację.' + (dopisac ? ' Gdy poznasz datę włączenia: „Więcej” › „Dopisz Włączenie”.' : '') : 'Zapisano Włączenie: ' + opis.nazwa + '.');
    } else {
      // Wizyty zamkniętej albo starszej niż najnowsza nie naprawi „Zapisz zmiany”; o niej mówi żółta linia.
      var zapiszZmiany = r.kod !== 'zamknieta' && r.kod !== 'nowsza-wizyta';
      Wi().zapamietaj(pid, 'warn', 'Wpis zapisano, ale wizyty nie.' + (zapiszZmiany ? ' Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.' : ''), { zamiastLinii: zapiszZmiany });
    }
    odswiezKomunikat(ctx);
    fokusNaKomunikat(pid);
    return r.stan === 'calosc' && !brakuje;
  }

  /** Czy po naprawie nie zostało nic do uporządkowania. Bez odczytu nie wiadomo, więc nie. */
  function uporzadkowany(pid) {
    return Dz().listaDoZapisu(pid).then(function (r) { return Dz().zapisUporzadkowany(r.stan); }).catch(function () { return false; });
  }

  /** Czy w dzienniku trwa leczenie. Bez odczytu nie wiadomo, więc nie. */
  function trwaWDzienniku(pid) {
    return Dz().listaDoZapisu(pid).then(function (r) { return !!aktywnyCykl(r.stan); }).catch(function () { return false; });
  }

  /** Czy cykl tego wpisu nadal nie ma Włączenia. Bez odczytu nie wiadomo, więc nie. */
  function bezWlaczeniaWDzienniku(pid, entryId) {
    return Dz().listaDoZapisu(pid).then(function (r) {
      return cykle(r.stan).some(function (c) { return !c.wlaczenie && c.punkty.some(function (p) { return p.id === entryId; }); });
    }).catch(function () { return false; });
  }

  /** Fokus na zdaniu o wyniku: przycisk, który otworzył okno, mógł zniknąć. Karta rysuje się po zapisie kilka razy i gubi fokus. */
  function fokusNaKomunikat(pid) {
    var proby = 12, dany = null, zajety = false;
    // Lekarz dotknął czegoś albo nacisnął klawisz, np. otwiera „Więcej”: fokus na komunikacie zwinąłby mu listę.
    function przerwij() { zajety = true; zdejmij(); }
    function zdejmij() { ['mousedown', 'keydown'].forEach(function (x) { doc().removeEventListener(x, przerwij, true); }); }
    ['mousedown', 'keydown'].forEach(function (x) { doc().addEventListener(x, przerwij, true); });
    (function ustaw() {
      if (zajety) return;
      var tu = narysowana && narysowana.patientId === pid && aktualny(narysowana) ? narysowana : null, a = doc().activeElement;
      var m = tu && (tu.guzikCofnij && tu.guzikCofnij() || tu.msg);
      // Lekarz zajął się już czymś innym: fokus zostaje u niego.
      var wolny = !a || a === doc().body || !a.isConnected || a === dany || a.classList.contains('vdo-wiecej') || a.classList.contains('vdo-btn-add') || a.classList.contains('vpt-slot') || a.classList.contains('vdo-akcja');
      if (!wolny) { zdejmij(); return; }
      if (m && m.isConnected && widoczny(m) && a !== m) {
        if (m === tu.msg) m.setAttribute('tabindex', '-1');
        try { m.focus({ preventScroll: true }); dany = m; } catch (_e) { /* brak fokusu */ }
      }
      if ((proby -= 1) > 0) w.setTimeout(ustaw, 200);
      else zdejmij();
    }());
  }

  /** Dlaczego „+ Włączenie” pustej sekcji jest nieaktywne: { blokada, tekst }; blokada null albo 'zajeta' — przycisk działa. `o` jak w `wlaczenie`. */
  function powodWlaczenia(o) {
    var b = Wi().dostepZdarzen(o).blokada;
    return { blokada: b, tekst: b && POWOD_ZDARZENIA.wlaczenie[b] || '' };
  }

  /**
   * Okno „Włączenie leczenia” u pacjenta bez wpisów (pusta sekcja, vilda_patient_treatment_ui.js). `o`: patientId, prezentacja,
   * captureVisitBinding, homeContext, onZmiana, blad(tekst). Stan z tego samego odczytu, którego używa zapis: wpisy mogły powstać
   * w innym oknie, a trwającego leczenia nie wolno włączyć drugi raz. Drugie kliknięcie w trakcie odczytu niczego nie otwiera.
   */
  var otwieraneWlaczenie = null; // pacjent, którego okno się właśnie otwiera
  function wlaczenie(o) {
    if (!zdarzeniaWKarcie() || otwieraneWlaczenie === o.patientId) return Promise.resolve(null);
    if (Wi().dostepZdarzen(o).blokada === 'zajeta') { o.blad(WIZYTA_ZAJETA); return Promise.resolve(null); }
    otwieraneWlaczenie = o.patientId;
    function koniec(wynik) { if (otwieraneWlaczenie === o.patientId) otwieraneWlaczenie = null; return wynik; }
    return Promise.all([Dz().listaDoZapisu(o.patientId, { formularz: w.obesityTherapyPoints }), w.VildaVault.getNewestSnapshot(o.patientId)]).then(function (r) {
      var karta = r[1] && r[1].payload || {}, u = karta.user || {};
      var ctx = { patientId: o.patientId, stan: r[0].stan, migawka: r[0].zapisane, urodzenieISO: u.dobISO || '', nazwa: karta.name || [u.lastName, u.firstName].filter(Boolean).join(' '),
        homeContext: o.homeContext == null ? null : o.homeContext, prezentacja: o.prezentacja, captureVisitBinding: o.captureVisitBinding, onZmiana: o.onZmiana, msgDodaj: null };
      if (!aktualny(ctx)) return null;
      if (aktywnyCykl(ctx.stan)) { o.onZmiana({}); return null; }
      if (!lekiDane().length) { o.blad(BRAK_LEKOW); return null; }
      return oknoZdarzenia(ctx, 'wlacz');
    }).catch(function () { o.blad('Nie udało się odczytać wpisów leczenia. Spróbuj ponownie.'); return null; }).then(koniec, koniec);
  }

  // ── Usunięcie, cofnięcie, konflikt ───────────────────────────────────────────────

  /** Trwa „Usuń”, „Cofnij” albo „Przywróć” tego pacjenta: następne działanie na wpisach czeka na wynik. */
  function trwaZapis(ctx) { return !!Wi() && !!Wi().zapisBezOkna(ctx.patientId); }

  /** zapiszWpis dla „Usuń”, „Cofnij” i „Przywróć”: Karta nie przebuduje się w trakcie, choć okna nie ma, a przyciski wpisów są nieaktywne. */
  function bezOkna(ctx, p, zbuduj, opcje) {
    var praca = function () { return zapiszWpis(ctx, p, zbuduj, opcje); };
    if (!Wi()) return praca();
    var wynik = Wi().naCzasZapisu(ctx, praca), odblokuj = function () { zablokujPrzyciski(ctx, false); };
    zablokujPrzyciski(ctx, true);
    wynik.then(odblokuj, odblokuj);
    return wynik;
  }
  function zablokujPrzyciski(ctx, tak) {
    if (ctx.zablokuj) ctx.zablokuj(tak);
    if (narysowana && narysowana !== ctx && narysowana.patientId === ctx.patientId) narysowana.zablokuj(tak);
  }

  /**
   * Małe okno na środku: „Usunąć …?”, „Zmienić … na …?”, „Unieważnić …?”. `m`: tytul, pod — pod tytułem, zdania, tresc — pola pod nimi,
   * tak — napis przycisku, grozne — czerwony, fokusTytul (zwykle fokus stoi na „Wróć”), opis — zdania dla dokonczZdarzenie,
   * przygotuj() — { akcja } do zapisania, { blad } — zdanie odmowy, null — okno samo pokazało powód; zablokuj(tak) — własne pola.
   */
  function maleOkno(ctx, m) {
    var trwa = false, zapisano = false, niepewne = false, polowa = false, nieaktualne = false, akcja = null;
    var wroc = el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-ghost', text: 'Wróć' });
    var tak = el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-primary' + (m.grozne ? ' vdo-usun' : ''), text: m.tak });
    var msg = el('div', { class: 'vdo-msg', role: 'alert', hidden: true });
    var tresc = el('div', { class: 'vdo-form vdo-e5 vdo-male' }, [
      m.zdania.length ? el('div', { id: 'vdoMaleT', class: 'vdo-male-t' }, m.zdania.map(function (t) { return el('p', { text: t }); })) : null, m.tresc || null, msg,
      el('div', { class: 'vdo-actions' }, [wroc, tak])
    ]);
    var opcje = { homeContext: ctx.homeContext, fokus: wroc, zapisywanie: function () { return trwa; }, niezapisane: function () { return trwa || polowa || niepewne; },
      onZamkniecie: function () {
        if (zapisano || trwa) return;
        if (polowa || niepewne) naCzasAkcji(ctx, dokoncz);
        else if (nieaktualne && aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({});
      } };
    var o = okno(m.tytul, m.pod, tresc, opcje);
    if (!o) return null;
    o.panel.classList.add('vdo-dialog-e5', 'vdo-dialog-male');
    if (m.zdania.length) o.panel.setAttribute('aria-describedby', 'vdoMaleT');
    if (m.fokusTytul) {
      opcje.fokus = o.panel.querySelector('.vdo-dialog-title');
      opcje.fokus.setAttribute('tabindex', '-1');
    }
    function zablokuj(pola) { if (m.zablokuj) m.zablokuj(pola); }
    function dokoncz() {
      zapisano = true;
      trwa = false;
      if (o.isCurrent()) o.zamknij();
      return dokonczZdarzenie(ctx, akcja, m.opis);
    }
    function pokaz(r) {
      niepewne = !r.pewne;
      nieaktualne = r.pewne && INNY_NIZ_W_OKNIE.test(r.kod);
      var tekst = tekstZmiany(r, polowa ? m.opis.polowa : null);
      if (!o.isCurrent()) { pokazBlad(ctx, tekst); return false; }
      wroc.disabled = false;
      tak.disabled = nieaktualne;
      if (!niepewne && !polowa && !nieaktualne) zablokuj(false);
      tak.textContent = polowa ? 'Dokończ' : niepewne ? 'Spróbuj ponownie' : m.tak;
      wroc.textContent = polowa || niepewne || nieaktualne ? 'Zamknij' : 'Wróć';
      komunikat(msg, 'err', tekst);
      try { (nieaktualne ? wroc : tak).focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
      odslon(msg);
      return false;
    }
    wroc.addEventListener('click', function () { if (!trwa) o.zamknij(); });
    tak.addEventListener('click', function () {
      if (trwa || tak.disabled || !aktualny(ctx)) return;
      if (!polowa && !niepewne) { // po pewnym „nie zapisano” od nowa, z obecnym stanem wizyty
        var x = m.przygotuj();
        if (!x) return;
        if (x.blad) { komunikat(msg, 'err', x.blad); return; }
        akcja = x.akcja;
      }
      trwa = true;
      tak.disabled = wroc.disabled = true;
      zablokuj(true);
      tak.textContent = 'Zapisywanie…';
      komunikat(msg, '', '');
      prowadzZapis(ctx, akcja, { isCurrent: o.isCurrent, dokoncz: dokoncz, pokaz: pokaz,
        wynik: function (_r, tylkoPolowa) { trwa = false; polowa = tylkoPolowa; },
        porzuc: function () { zapisano = true; o.zamknij(); } });
    });
    return o;
  }

  /** Akcja `zdarzenie` z małego okna otwartego w wizycie `visitId`: { akcja } albo { blad }, gdy wizyta jest zajęta albo już inna. */
  function akcjaZdarzenia(ctx, visitId, o) {
    var teraz = Wi().stanWizyty(ctx);
    if (!teraz || teraz.blokada || teraz.visitId !== visitId) return { blad: teraz && teraz.blokada ? WIZYTA_ZAJETA : WIZYTA_ZMIENIONA };
    return { akcja: zdarzenie(ctx, Object.assign({ otwarta: teraz }, o)) };
  }
  function zapiszeSieWizyta(wizyta, zdarza) { return wizyta && (wizyta.nowa || (zdarza && niezapisaneZmiany())) ? 'Zapisze się też cała ta wizyta.' : []; }

  /**
   * „Usuń” (§ 2): bez pól, z fokusem na „Wróć”. Zmiana leku z tej wizyty usuwa się w całości. Usunięcie dopisuje do dziennika
   * wycofanie; wersje wpisu zostają, więc „Cofnij” i „Przywróć” je oddadzą.
   */
  function oknoUsun(ctx, wpis) {
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx) || Dz().tylkoDoOdczytu(wpis)) return null;
    var d = dostepWpisu(ctx, wpis), zdarza = !!Dz().zmianaPrzebiegu(ctx.stan, wpis);
    if (d.blokada === 'zajeta') { pokazBlad(ctx, WIZYTA_ZAJETA); return null; }
    var w0 = dostepWiersza(ctx, wpis), s = w0.skutek;
    if (!d.ok || w0.drugi !== 'usun' || !s.ok) return null;
    zapomnijKomunikat(ctx);
    var pokazany = Dz().skutekZmian(ctx.stan, s.kroki).klucz, para = s.para, wizyta = d.wizyta;
    var opis = { zdanie: 'Usunięto ' + s.czego + '.', usuwa: true, polowa: para ? zdaniePolowy('Usunięto', [wpisZLekiem(para.wlaczenie.punkt), wpisZLekiem(para.zakonczenie.punkt)]) : null,
      cofnij: zdarza && s.odwracalne ? { wpisy: s.kroki.map(function (k) { return Dz().wpisPunktu(ctx.stan, k.id).entryId; }), visitId: wizyta.visitId, zdanie: 'Usunięto ' + s.czego + '.' } : null };
    return maleOkno(ctx, { tytul: 'Usunąć ' + s.czego + '?', pod: podTytulem(ctx, para ? null : wpis.punkt), tak: 'Usuń', grozne: true, opis: opis,
      zdania: s.zdania.concat(s.odwracalne ? [] : 'Tego nie można cofnąć.', zapiszeSieWizyta(wizyta, zdarza)),
      przygotuj: function () {
        return zdarza ? akcjaZdarzenia(ctx, wizyta.visitId, { kroki: s.kroki, pokazany: pokazany })
          : { akcja: zwyklaZmiana(ctx, { wpis: wpis, krok: s.kroki[0], otwarta: wizyta, pokazany: pokazany, cofnij: s.odwracalne ? opis.zdanie : null }) };
      } });
  }
  function podTytulem(ctx, p) { return [ctx.nazwa, p ? nazwaLeku(p) : ''].filter(Boolean).join(' · '); }
  /** Zdanie o poprzednim działaniu znika, gdy zaczyna się następne. */
  function zapomnijKomunikat(ctx) {
    if (ctx.msgDodaj && ctx.msgDodaj !== ctx.msg) komunikat(ctx.msgDodaj, '', '');
    if (Wi()) Wi().zapomnij(ctx.patientId);
    odswiezKomunikat(ctx);
  }

  /**
   * „Unieważnij” wcześniejszego zdarzenia (§ 2), za przełącznikiem UNIEWAZNIANIE_W_KARCIE. Przyczynę zaznacza lekarz; dziennik dopisuje
   * ją do wycofania, a wpis zostaje w „Usuniętych wpisach” bez „Przywróć”.
   */
  function oknoUniewaznij(ctx, wpis) {
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx) || Dz().tylkoDoOdczytu(wpis)) return null;
    var d = dostepWpisu(ctx, wpis), a = dostepWiersza(ctx, wpis), s = a.skutek;
    if (d.blokada === 'zajeta') { pokazBlad(ctx, WIZYTA_ZAJETA); return null; }
    if (!d.ok || a.drugi !== 'uniewaznij' || !s.ok) return null;
    zapomnijKomunikat(ctx);
    var pokazany = Dz().skutekZmian(ctx.stan, s.kroki).klucz, para = s.para, kod = '', wizyta = d.wizyta;
    var err = el('span', { id: 'vdoPrzyczynaErr', class: 'vdo-err', hidden: true }), opisErr = el('span', { id: 'vdoPrzyczynaOpisErr', class: 'vdo-err', hidden: true });
    var pOpis = el('input', { type: 'text', id: 'vdoPrzyczynaOpis', class: 'vdo-input', 'aria-required': 'true', 'aria-describedby': 'vdoPrzyczynaOpisErr' });
    pOpis.value = '';
    var blokOpisu = el('div', { class: 'vdo-field' }, [el('label', { for: 'vdoPrzyczynaOpis', class: 'vdo-label', text: 'Opisz przyczynę' }), pOpis, opisErr]);
    blokOpisu.hidden = true;
    var kody = Object.keys(Dz().PRZYCZYNY), radia = kody.map(function (k) {
      var x = el('input', { type: 'radio', name: 'vdoPrzyczyna', id: 'vdoPrzyczyna-' + k, value: k });
      x.addEventListener('change', function () {
        kod = k;
        bezBledu();
        blokOpisu.hidden = k !== 'inna';
        if (k === 'inna') odslon(blokOpisu);
      });
      return x;
    });
    function bezBledu() { [err, opisErr].forEach(function (x) { x.hidden = true; x.textContent = ''; }); radia.concat(pOpis).forEach(function (x) { x.removeAttribute('aria-invalid'); }); }
    function brakPrzyczyny(wezel, tekst, pola) {
      wezel.textContent = tekst;
      wezel.hidden = false;
      pola.forEach(function (x) { x.setAttribute('aria-invalid', 'true'); });
      try { pola[0].focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ }
      odslon(wezel);
      return null;
    }
    pOpis.addEventListener('input', bezBledu);
    pOpis.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
    var grupa = el('fieldset', { class: 'vdo-fieldset vdo-przyczyny', 'aria-describedby': 'vdoPrzyczynaErr' }, [el('legend', { text: 'Przyczyna' })].concat(radia.map(function (x, i) {
      return el('label', { class: 'vdo-check', for: x.id }, [x, el('span', { text: Dz().PRZYCZYNY[kody[i]] })]);
    }), [err, blokOpisu]));
    // Do zakończonego leczenia Karta nie dopisze nowego Włączenia, więc zwykłą pomyłkę trzeba poprawić, a nie unieważnić.
    var zakonczone = !para && wpis.punkt.type === 'start' && sasiedzi(ctx.stan.punkty, wpis.punkt.id).cykl.zakonczenie;
    return maleOkno(ctx, { tytul: 'Unieważnić ' + s.czego + '?', pod: podTytulem(ctx, para ? null : wpis.punkt), tak: 'Unieważnij', grozne: true, fokusTytul: true, tresc: grupa,
      zdania: s.zdania.concat(zakonczone ? 'Błędną datę, masę lub dawkę zmień przez „Popraw”.' : [], 'Tego nie można cofnąć.', zapiszeSieWizyta(wizyta, true)),
      opis: { zdanie: 'Unieważniono ' + s.czego + '.', usuwa: true, polowa: para ? zdaniePolowy('Unieważniono', [wpisZLekiem(para.wlaczenie.punkt), wpisZLekiem(para.zakonczenie.punkt)]) : null },
      zablokuj: function (tak) { radia.concat(pOpis).forEach(function (x) { x.disabled = tak; }); },
      przygotuj: function () {
        if (!kod) return brakPrzyczyny(err, 'Zaznacz przyczynę.', radia);
        var opis = kod === 'inna' ? pOpis.value.trim() : '';
        if (kod === 'inna' && !opis) return brakPrzyczyny(opisErr, 'Opisz przyczynę.', [pOpis]);
        return akcjaZdarzenia(ctx, wizyta.visitId, { pokazany: pokazany, kroki: s.kroki.map(function (k) { return Object.assign({}, k, { przyczyna: { kod: kod, opis: opis } }); }) });
      } });
  }

  // ── Porządkowanie zapisu (§ 4): pasek pod nagłówkiem karty i okna napraw ──

  /** Lek w bierniku: „włączono Saxendę”. */
  function lekaBiernik(p) { return nazwaLeku(p).replace(/a$/, 'ę'); }
  function dzienPL(p) { return dataPL(p.dateISO) || 'bez daty'; }

  /** Jedno zdanie o problemie z `porzadekZapisu`. */
  function zdanieProblemu(x) {
    var a = x.a, b = x.b, ile = x.wlaczenia.length;
    if (!x.naprawa && ile > 2) { // reguły nie przyjmą żadnej pojedynczej zmiany
      var nazwy = x.wlaczenia.map(nazwaLeku).filter(Boolean), dni = x.wlaczenia.map(dzienPL);
      return (nazwy.length && nazwy.every(function (n) { return n === nazwy[0]; }) ? nazwy[0] : 'Leczenie') + ' włączono ' + ile + ' razy: ' + dni.slice(0, -1).join(', ') + ' i ' + dni[ile - 1] + '.';
    }
    if (x.kod === 'brak-daty') return Dz().TYPY[a.type] + ' nie ma daty.';
    if (x.kod === 'drugie-wlaczenie') {
      var kto = (nazwaLeku(a) || nazwaLeku(b) || 'Leczenie') + ' włączono dwa razy';
      return kto + (a.dateISO === b.dateISO ? ' tego samego dnia: ' + dzienPL(a) + '.' : ': ' + dzienPL(a) + ' i ' + dzienPL(b) + '.');
    }
    if (x.kod === 'bez-zakonczenia') return dzienPL(b) + ' włączono ' + lekaBiernik(b) + ', a ' + lekaDopelniacz(a) + ' nie zakończono.';
    if (x.kod === 'zmiana-leku') return 'Od ' + dzienPL(b) + ' jest ' + nazwaLeku(b) + ', a zmiany leku nie zapisano.';
    if (x.kod === 'polowa-zmiany') return dzienPL(a) + ' zakończono ' + lekaBiernik(a) + ', a Włączenia ' + lekaDopelniacz(b) + ' nie zapisano.';
    if (x.kod === 'inny-lek') return (b.type === 'end' ? 'Zakończenie ' : 'Wpis ') + zDnia(b.dateISO) + ' ma inny lek: ' + nazwaLeku(b) + ' zamiast ' + lekaDopelniacz(a) + '.';
    if (x.kod === 'przed-wlaczeniem') return 'Przed Włączeniem ' + zDnia(a.dateISO) + ' jest wpis ' + zDnia(b.dateISO) + '.';
    return 'Zakończenie ' + zDnia(a.dateISO) + ' nie należy do żadnego leczenia.';
  }

  /**
   * Przyciski paska: [{ napis, run }], zalecany pierwszy. Zakończenie bez leczenia usuwa się tak, jak pozwala na to jego wiersz: dodane
   * w tej wizycie „Usuń”, wcześniejsze „Unieważnij”, a przed włączeniem unieważniania — w DocPro.
   */
  function naprawyProblemu(ctx, x) {
    var wpis = Dz().wpisPunktu(ctx.stan, x.wpis), a = x.a, b = x.b;
    if (!x.naprawa) return [];
    if (x.kod === 'bez-leczenia') {
      var d = dostepWiersza(ctx, wpis);
      return d.drugi === 'docpro' ? [{ napis: 'Edytuj w DocPro →', run: function () { doDocPro(ctx, 'edytuj', wpis); } }]
        : !d.drugi || !d.skutek.ok ? [] : [d.drugi === 'usun' ? { napis: 'Usuń', run: function () { oknoUsun(ctx, wpis); } } : { napis: 'Unieważnij', run: function () { oknoUniewaznij(ctx, wpis); } }];
    }
    var popraw = function (o) { return function () { oknoZdarzenia(ctx, 'popraw', wpis, o); }; };
    var zostaje = function (r) { return Dz().problemyZapisu(r).some(function (y) { return y.kod === x.kod && y.wpis === x.wpis; }); };
    // Data z dnia Włączenia jest dobra, choć wpis stanie za nim dopiero po poprawieniu wcześniejszych: pasek pokaże wtedy tamte.
    // Późniejsza data nie wystarczy tylko wtedy, gdy przez inny wpis bez daty wszystkie stoją według wieku w miesiącach.
    var przedWlaczeniem = function (d, r) {
      return !a.dateISO || d.dateISO === a.dateISO || !zostaje(r) ? null
        : { pole: 'data', tekst: d.dateISO < a.dateISO ? 'Włączenie jest z ' + dataPL(a.dateISO) + '. Podaj tę datę albo późniejszą.' : 'Najpierw uzupełnij datę wpisu, który jej nie ma.' };
    };
    var lekLeczenia = { lek: a, fokus: 'dawka', bezSkutku: function (d, r) { return nazwaLeku(d) !== nazwaLeku(a) && zostaje(r) ? { pole: 'lek', tekst: 'Wybierz ' + lekaBiernik(a) + '.' } : null; } };
    var out = [{ napis: { 'brak-daty': 'Uzupełnij datę', 'drugie-wlaczenie': 'Zmień drugie na Kontynuację', 'bez-zakonczenia': 'Dopisz Zakończenie ' + lekaDopelniacz(a), 'zmiana-leku': 'Zapisz zmianę leku',
      'polowa-zmiany': 'Zmień wpis na Włączenie', 'inny-lek': 'Popraw lek', 'przed-wlaczeniem': 'Popraw wpis ' + zDnia(b && b.dateISO) }[x.kod],
    run: { 'brak-daty': popraw({ fokus: 'data' }), 'przed-wlaczeniem': popraw({ fokus: 'data', bezSkutku: przedWlaczeniem }), 'inny-lek': popraw(lekLeczenia),
      'drugie-wlaczenie': function () { oknoZmienRodzaj(ctx, wpis, 'continue', x); }, 'polowa-zmiany': function () { oknoZmienRodzaj(ctx, wpis, 'start', x); },
      'bez-zakonczenia': function () { oknoDopiszZakonczenie(ctx, wpis, a, false); }, 'zmiana-leku': function () { oknoZapiszZmiane(ctx, wpis, a); } }[x.kod] }];
    if (x.drugi && x.kod === 'drugie-wlaczenie') out.push({ napis: 'Była przerwa w leczeniu', run: function () { oknoDopiszZakonczenie(ctx, wpis, nazwaLeku(a) ? a : b, true); } });
    if (x.drugi && x.kod === 'zmiana-leku') out.push({ napis: 'To pomyłka w leku', run: popraw(lekLeczenia) });
    return x.naprawa === 'drugi' ? out.slice(1) : out; // zalecanej naprawy reguły nie przyjmą
  }

  /**
   * Pasek „Zapis wymaga uporządkowania”: jedno zdanie i jeden przycisk, który tylko otwiera okno; zmianę zapisuje lekarz. null — nie ma
   * czego porządkować. { wezel, odswiez() } — przyciski zależą od otwartej wizyty, którą Karta poznaje chwilę po narysowaniu.
   */
  function pasekPorzadku(ctx) {
    var x = Dz().porzadekZapisu(ctx.stan);
    if (!x) return null;
    var dalej = el('div', { class: 'vdo-porzadek-g' }), narysowane;
    function kliknieto(run) {
      if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx)) return;
      var d = Wi().dostepZdarzen(ctx);
      if (d.blokada === 'zajeta') { komunikat(ctx.msgDodaj, 'err', WIZYTA_ZAJETA); return; }
      if (!d.ok) { odswiez(); return; }
      run();
    }
    function odswiez() {
      var b = zdarzeniaWKarcie() ? Wi().dostepZdarzen(ctx).blokada : 'wylaczone';
      if (b === narysowane) return;
      var nr = Array.prototype.indexOf.call(dalej.children, doc().activeElement), guziki = [], zdanie = '';
      narysowane = b;
      if (x.naprawa && (!b || b === 'zajeta' || b === 'nie-wiadomo')) {
        guziki = naprawyProblemu(ctx, x).map(function (n, i) {
          var g = el('button', { type: 'button', class: 'vdo-btn vdo-akcja ' + (i ? 'vdo-porzadek-inne' : 'vdo-porzadek-napraw'), text: n.napis, onclick: function () { kliknieto(n.run); } });
          g.disabled = b === 'nie-wiadomo';
          return g;
        });
      } else if (x.naprawa) zdanie = b === 'zegar' ? ZLY_ZEGAR : 'Zapis uporządkujesz w nowej albo ostatnio założonej wizycie.';
      wyczysc(dalej);
      guziki.concat(zdanie ? el('p', { text: zdanie }) : []).forEach(function (n) { dalej.appendChild(n); });
      dalej.hidden = !guziki.length && !zdanie;
      if (nr >= 0 && guziki[nr]) { try { guziki[nr].focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ } }
    }
    odswiez();
    return { wezel: el('div', { class: 'vdo-msg vdo-zewn vdo-porzadek', role: 'status' }, [el('p', { text: zdanieProblemu(x) }), dalej]), odswiez: odswiez,
      // Leczenia z problemem, także tym, którego pasek jeszcze nie pokazuje: ich ocena czeka, a dawny baner i ramka o brakującym Włączeniu radziłyby co innego.
      wpisy: Dz().problemyZapisu(ctx.stan).reduce(function (ids, y) { return ids.concat(cykle(ctx.stan)[y.cykl - 1].punkty.map(function (p) { return p.id; })); }, []) };
  }

  /** Dostęp do naprawy przy otwieraniu okna: wizyta albo null. */
  function wizytaNaprawy(ctx) {
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx)) return null;
    var d = Wi().dostepZdarzen(ctx);
    return d.ok ? d.wizyta : null;
  }

  /**
   * „Zmienić Włączenie z … na Kontynuację?” i odwrotnie. Zmienia się sam rodzaj. Gdy Kontynuacja nie ma wzrostu, bierze go z Zakończenia
   * z tego dnia, razem ze źródłem; gdy i ono go nie ma, otwiera się okno z pustym polem.
   */
  function oknoZmienRodzaj(ctx, wpis, na, x) {
    var p = wpis.punkt, wizyta = wizytaNaprawy(ctx), dane = Object.assign({}, p, { type: na });
    if (!wizyta) return null;
    if (na === 'start' && !(p.height > 0)) {
      if (!(x.a.height > 0)) return oknoZdarzenia(ctx, 'popraw', wpis, { typ: 'start', tytul: 'Zmień wpis na Włączenie', zapisz: 'Zmień', zdanie: zmienionoRodzaj });
      Object.assign(dane, { height: x.a.height, heightSource: x.a.heightSource || x.a.weightSource || 'gabinet' });
    }
    function zmienionoRodzaj(d) { return 'Zmieniono ' + wpisZDnia(Object.assign({}, p, { dateISO: d.dateISO })) + ' na ' + (na === 'start' ? 'Włączenie' : 'Kontynuację') + '.'; }
    var kroki = [{ rodzaj: 'popraw', id: numerWpisu(wpis), dane: dane, widziane: Dz().widzianeWersje(wpis) }], pokazany = Dz().skutekZmian(ctx.stan, kroki).klucz;
    var zrodlo = dane.height === p.height ? null : zrodloNaprawy(ctx, [x.a.id], function (_c, z) { return [z.height, z.heightSource || z.weightSource || 'gabinet']; });
    zapomnijKomunikat(ctx);
    return maleOkno(ctx, { tytul: 'Zmienić ' + wpisZDnia(p) + ' na ' + (na === 'start' ? 'Włączenie' : 'Kontynuację') + '?', pod: podTytulem(ctx, p), tak: 'Zmień',
      zdania: ['Leczenie policzy się od ' + dzienPL(na === 'start' ? p : sasiedzi(ctx.stan.punkty, p.id).cykl.wlaczenie) + '.'].concat(zapiszeSieWizyta(wizyta, true)),
      opis: { zdanie: zmienionoRodzaj(p), porzadek: true },
      // Rodzaj zmienia się w zapisanym wpisie, nowy nie powstaje, więc o powtórkę nie ma co pytać; dopisek o niej zostaje na liście.
      przygotuj: function () { return akcjaZdarzenia(ctx, wizyta.visitId, { kroki: kroki, pokazany: pokazany, powtorka: true, zrodlo: zrodlo }); } });
  }

  /**
   * Dawka kończonego leku `stary` przed wpisem `p`: ostatnia zapisana w tym leczeniu przy tym leku, nie z Zakończenia. Wpis bez nazwy leku
   * należy do leku wpisu przed nim, a gdy takiego nie ma — następnego. '' — tego leku nie zapisano z dawką; dawka innego byłaby nieprawdziwa.
   */
  function ostatniaDawka(ctx, p, stary) {
    var ps = sasiedzi(ctx.stan.punkty, p.id).cykl.punkty, i = ps.map(function (q) { return q.id; }).indexOf(p.id), przed = ps.slice(0, i);
    var lek = function (nr) { var q = przed.slice(0, nr + 1).filter(nazwaLeku).pop() || przed.slice(nr).filter(nazwaLeku)[0]; return q ? nazwaLeku(q) : nazwaLeku(stary); };
    return przed.filter(function (q, nr) { return q.dose && q.type !== 'end' && lek(nr) === nazwaLeku(stary); }).map(function (q) { return q.dose; }).pop() || '';
  }
  /** Zakończenie leku `stary` z datą, pomiarem i jego źródłami z danych `d`. Komentarz opisuje tamten wpis, więc zostaje przy nim. */
  function daneZakonczenia(d, stary, dawka) { return Object.assign({}, d, { type: 'end', drug: stary.drug || '', substance: stary.substance || '', dose: dawka, comment: '' }); }
  /**
   * Co naprawa przepisuje z innych wpisów: { pokazane, teraz(stan) }. Zapis porównuje to na świeżym dzienniku, bo nowy wpis nie ma
   * własnych `widziane`, a tamte wpisy mogło w międzyczasie poprawić drugie urządzenie. `licz` dostaje { stan } i punkty wpisów `ids`.
   */
  function zrodloNaprawy(ctx, ids, licz) {
    var teraz = function (stan) {
      var punkty = ids.map(function (id) { var x = Dz().wpisPunktu(stan, id); return x && x.punkt; });
      return punkty.every(Boolean) ? JSON.stringify(licz.apply(null, [{ stan: stan }].concat(punkty))) : '';
    };
    return { pokazane: teraz(ctx.stan), teraz: teraz };
  }
  function lekIDawka(p, dawka) { return [nazwaLeku(p) || 'lek nie zapisany', Dz().dawkaPL(dawka)].filter(Boolean).join(' · '); }

  /**
   * „Dopisz Zakończenie …” przed drugim Włączeniem `wpis`: data i pomiar z niego. `przerwa` — leczenie było przerwane: datę, masę i
   * źródło pomiaru podaje lekarz.
   */
  function oknoDopiszZakonczenie(ctx, wpis, stary, przerwa) {
    var b = wpis.punkt, od = sasiedzi(ctx.stan.punkty, b.id).poprzedni, dawka = ostatniaDawka(ctx, b, stary), dane = daneZakonczenia(b, stary, dawka);
    delete dane.id;
    if (przerwa) Object.assign(dane, { dateISO: '', weight: null, height: null, ageYears: null, ageMonths: null });
    return oknoZdarzenia(ctx, 'popraw', wpis, { nowy: dane, przerwa: przerwa, tytul: 'Dopisz Zakończenie ' + lekaDopelniacz(stary), zapisz: 'Dopisz Zakończenie', data: 'zakończenia',
      zrodlo: zrodloNaprawy(ctx, [b.id, stary.id], function (c, q, s) {
        var kopia = daneZakonczenia(przerwa ? {} : q, s, ostatniaDawka(c, q, s));
        return przerwa ? kopia : Dz().normalizuj(kopia).dane;
      }),
      stale: [['Lek', lekIDawka(stary, dawka)]], podData: przerwa ? 'Między ' + dzienPL(od) + ' a ' + dzienPL(b) + '.' : '', fokus: przerwa ? 'data' : '',
      kroki: function (d, zWizyty) { return [{ rodzaj: 'dodaj', dane: d, zWizyty: zWizyty }]; },
      zdanie: function () { return 'Dopisano Zakończenie ' + lekaDopelniacz(stary) + '.'; },
      odmowa: function (d, r) {
        if (od && od.dateISO && d.dateISO < od.dateISO) return { pole: 'data', tekst: 'Ostatni wpis jest z ' + dataPL(od.dateISO) + '. Podaj tę datę albo późniejszą.' };
        if (d.dateISO > b.dateISO) return { pole: 'data', tekst: 'Następne leczenie zaczyna się ' + dataPL(b.dateISO) + '. Podaj tę datę albo wcześniejszą.' };
        return r.odmowa.kod === 'brak-wzrostu' ? { pole: 'wzrost', tekst: 'Zakończenie u dziecka wymaga wzrostu. Wpisz go w cm, np. 163,5.' } : { pole: null, tekst: r.odmowa.komunikat || 'Nie zapisano. Spróbuj ponownie.' };
      } });
  }

  /** „Zapisz zmianę leku”: najpierw Zakończenie poprzedniego leku, potem Kontynuacja `wpis` staje się Włączeniem. Kolejność ustala dziennik. */
  function oknoZapiszZmiane(ctx, wpis, stary) {
    var b = wpis.punkt, od = sasiedzi(ctx.stan.punkty, b.id).poprzedni, dawka = ostatniaDawka(ctx, b, stary);
    return oknoZdarzenia(ctx, 'popraw', wpis, { typ: 'start', tytul: 'Zmień lek', zapisz: 'Zapisz zmianę leku', data: 'zmiany leku', linia: true,
      zrodlo: zrodloNaprawy(ctx, [b.id, stary.id], function (c, q, s) { return [s.drug, s.substance, ostatniaDawka(c, q, s)]; }),
      stale: [['Dotychczasowy lek', lekIDawka(stary, dawka)], ['Nowy lek', lekIDawka(b, b.dose)]],
      kroki: function (d, zWizyty, widziane) {
        var koniec = daneZakonczenia(d, stary, dawka);
        delete koniec.id;
        return [{ rodzaj: 'dodaj', dane: koniec, zWizyty: zWizyty }, { rodzaj: 'popraw', id: b.id, dane: d, zWizyty: zWizyty, widziane: widziane }];
      },
      zdanie: function () { return 'Zapisano zmianę leku.'; }, polowa: function () { return 'Zapisano tylko Zakończenie ' + lekaDopelniacz(stary) + '.'; },
      odmowa: function (d, r) {
        if (od && od.dateISO && d.dateISO < od.dateISO) return { pole: 'data', tekst: 'Ostatni wpis jest z ' + dataPL(od.dateISO) + '. Podaj tę datę albo późniejszą.' };
        if (d.dateISO > b.dateISO) return { pole: 'data', tekst: 'Wpis ' + lekaDopelniacz(b) + ' jest z ' + dataPL(b.dateISO) + '. Podaj tę datę albo wcześniejszą.' };
        return r.odmowa.kod === 'brak-wzrostu' ? { pole: 'wzrost', tekst: 'Zmiana leku wymaga wzrostu. Wpisz go w cm, np. 163,5.' } : { pole: null, tekst: r.odmowa.komunikat || 'Nie zapisano. Spróbuj ponownie.' };
      } });
  }

  function cyklZ(podzial, punkt) {
    return podzial.cykle.filter(function (c) { return c.punkty.indexOf(punkt) >= 0; })[0] || null;
  }

  /**
   * Makieta K4 (P-OTYLOSC-PRZYWROC): powód, dla którego usuniętej Kontynuacji nie da się przywrócić, bo nie pasuje już do
   * cykli leczenia. null — pasuje albo powodu tu nie ma i o przycisku rozstrzyga wDocPro: Włączenie i Zakończenie, dawny wpis
   * bez daty (z nim punkty stoją według wieku, bez niego według dat), a także brak Włączenia i Zakończenia przed wpisem — taki
   * wpis monitor w DocPro zapisze jako Włączenie albo cykl bez Włączenia.
   */
  function odmowaPrzywrocenia(stan, wpis) {
    var c = Cy(), punkt = Object.assign({}, wpis.biezaca.dane, { id: wpis.entryId }), dzien = dataPL(punkt.dateISO);
    if (!c || punkt.type !== 'continue' || !dzien) return null;
    var r = c.sprawdz(stan.punkty, { rodzaj: 'dodaj', punkt: punkt, przywracany: true });
    if (r.ok) return null;
    var podzial = c.podziel(c.ulozListe(stan.punkty.concat([punkt]), null)), ten = cyklZ(podzial, punkt);
    var poprzedni = podzial.cykle[ten.numer - 2], koniec = poprzedni && poprzedni.zakonczenie;
    // Włączenie, przed którym stoi wpis: swojego cyklu, a gdy wpis byłby sam w cyklu — najbliższe następne.
    var wlaczenie = ten.wlaczenie || podzial.cykle.slice(ten.numer).map(function (x) { return x.wlaczenie; }).filter(Boolean)[0];
    var powod = 'wpis nie pasuje do cyklu leczenia.';
    if (r.wybor) {
      if (!koniec) return null;
      if (!(koniec.dateISO > punkt.dateISO)) powod = dzien + ' jest po Zakończeniu leczenia (' + c.opisPunktu(koniec) + '). Nowy cykl zaczyna się od Włączenia.';
    } else if (r.kod === 'przed-wlaczeniem' && wlaczenie) {
      powod = dzien + ' jest przed Włączeniem leczenia (' + c.opisPunktu(wlaczenie) + ').';
    } else if (r.kod === 'przerwa' && koniec && wlaczenie) {
      powod = dzien + ' wypada w przerwie między cyklami leczenia (Zakończenie ' + c.opisPunktu(koniec) + ', Włączenie ' + c.opisPunktu(wlaczenie) + ').';
    } else if (r.kod === 'zmiana-substancji') {
      var zLekiem = ten.punkty.filter(function (p) { return p !== punkt && c.substancja(p); });
      var taSama = zLekiem.some(function (p) { return c.substancja(p) === c.substancja(punkt); });
      if (zLekiem.length && !taSama) powod = 'wpis ma inny lek (' + nazwaLeku(punkt) + ') niż cykl leczenia (' + nazwaLeku(zLekiem[0]) + ').';
    }
    return 'Nie można przywrócić: ' + powod;
  }

  /**
   * „Cofnij” i „Przywróć”: jeden wpis albo cała zmiana leku. Zdarzenie zapisuje się od razu z wizytą; zwykła Kontynuacja jak dotąd —
   * sama, a przy nowej wizycie po pytaniu.
   */
  function przywroc(ctx, ids) {
    if (!aktualny(ctx) || trwaZapis(ctx) || trwaZdarzenie(ctx)) return Promise.resolve(null);
    var pid = ctx.patientId, wpisy = ids.map(function (id) { return Dz().wpisPoId(ctx.stan, id); });
    // Po niepewnym zapisie ponawia się ta sama akcja: nowa uznałaby własny zapis za cudzy i nie zapisałaby wizyty.
    // Klucz ma widziane wersje: po ponownym usunięciu tego samego wpisu to już inna akcja.
    var dawna = niepewnePrzywrocenie[pid], klucz = JSON.stringify(wpisy.map(function (x) { return x ? [x.entryId, Dz().widzianeWersje(x)] : null; }));
    delete niepewnePrzywrocenie[pid];
    if (dawna && dawna.klucz === klucz && dawna.visitId === wizytaZdarzen(ctx) && aktualny(dawna.ctx)) return prowadzPrzywrocenie(ctx, dawna);
    if (wpisy.some(function (x) { return !x || x.stan !== 'usuniety'; })) return zapiszPlan(ctx, null);
    var p = dostepPrzywrocenia(ctx, wpisy), wpisP = wpisy[0], entryId = wpisP.entryId, dane = wpisP.biezaca.dane;
    if (p.docpro) return Promise.reject(bladDlaLekarza(ZMIENISZ_W_WIZYCIE));
    if (!p.ok) return Promise.reject(bladDlaLekarza(p.powod || WPISY_ZMIENIONE));
    var zdanie = 'Przywrócono ' + (wpisy.length > 1 ? 'zmianę leku ' + zDnia(dane.dateISO) : wpisZDnia(dane)) + '.';
    if (p.zdarzenie) {
      var otwarta = Wi().stanWizyty(ctx);
      if (!otwarta || otwarta.blokada) return Promise.reject(bladDlaLekarza(otwarta ? WIZYTA_ZAJETA : WIZYTA_ZMIENIONA));
      var akcja = zdarzenie(ctx, { otwarta: otwarta, kroki: p.kroki, pokazany: Dz().skutekZmian(ctx.stan, p.kroki).klucz });
      var opis = { zdanie: zdanie, ponow: true, polowa: wpisy.length > 1 ? zdaniePolowy('Przywrócono', wpisy.map(function (x) { return wpisZLekiem(x.biezaca.dane); })) : null };
      return prowadzPrzywrocenie(ctx, { ctx: ctx, akcja: akcja, opis: opis, klucz: klucz, ids: ids, visitId: wizytaZdarzen(ctx) });
    }
    var d = dostep(ctx, dane);
    if (!d.ok) return Promise.reject(odmowaDostepu(d, 'przywroc'));
    // Przed pytaniem i jeszcze raz przy zapisie: przywrócony wpis byłby drugim z pomiarem tej wizyty.
    var drugi = function (stan) {
      return Dz().pomiarWizytyWpisu(wpisP, d.wizyta.visitId) && Dz().wpisZPomiaremWizyty(stan, d.wizyta.visitId, entryId, 'continue') ? DRUGI_WPIS_WIZYTY : null;
    };
    if (d.wizyta && drugi(ctx.stan)) return Promise.reject(bladDlaLekarza(DRUGI_WPIS_WIZYTY));
    if (d.wizyta && d.wizyta.nowa) {
      var zgoda;
      try { zgoda = w.confirm('Przywrócić wpis z ' + (dataPL(dane.dateISO) || 'dziennika') + '? Razem z tym zapisze się ta wizyta.'); } catch (_e) { zgoda = true; }
      if (!zgoda) return Promise.resolve(null);
    }
    return bezOkna(ctx, dane, function (wizyta) {
      return Dz().planPrzywrocenia(ctx.stan, pid, entryId, wizyta ? { wizyta: wizyta } : undefined);
    }, { czynnosc: 'przywroc', otwarta: d.wizyta, sprawdz: d.wizyta ? drugi : null, po: function () {
      delete ostatnieUsuniecie[pid];
      if (Wi()) { Wi().poPrzywroceniu(pid, entryId); Wi().zapamietaj(pid, 'info', zdanie); }
    } }).then(function (plan) { if (Wi()) fokusNaKomunikat(pid); return plan; });
  }

  var niepewnePrzywrocenie = {}; // pacjent → akcja „Cofnij” albo „Przywróć”, po której nadal nie wiadomo, czy wpis wrócił

  /**
   * Karta narysowana od nowa po niepewnym „Cofnij” albo „Przywróć”: gdy wpisy są już w dzienniku, przycisku nie ma, więc „Spróbuj
   * ponownie” byłoby nieprawdą. Zostaje tylko zapis wizyty.
   */
  function wyjasnijPrzywrocenie(ctx) {
    var x = niepewnePrzywrocenie[ctx.patientId], k = x && Wi().komunikat(ctx.patientId);
    if (!x || !x.ids.every(function (id) { var wpis = Dz().wpisPoId(ctx.stan, id); return wpis && wpis.stan !== 'usuniety'; })) return;
    delete niepewnePrzywrocenie[ctx.patientId];
    delete ostatnieUsuniecie[ctx.patientId];
    if (k && k.tekst === NIEPEWNE) Wi().zapamietaj(ctx.patientId, 'warn', WIZYTA_PO_ZMIANIE, { zamiastLinii: true });
  }

  /** `x`: ctx i akcja — z `zdarzenie`, opis — dla dokonczZdarzenie, klucz — wpisy i ich widziane wersje, ids, visitId. */
  function prowadzPrzywrocenie(ctx, x) {
    var pid = ctx.patientId;
    function dokoncz() {
      return dokonczZdarzenie(ctx, x.akcja, x.opis).then(function (udane) {
        var r = x.akcja.stan();
        if (r && !r.pewne) niepewnePrzywrocenie[pid] = x; // także gdy wrócił jeden z dwóch wpisów, a o drugim nie wiadomo
        else if (r && r.wpisy.zapisane.length) delete ostatnieUsuniecie[pid];
        return udane;
      });
    }
    Wi().zapomnij(pid);
    odswiezKomunikat(ctx);
    return prowadzZapis(ctx, x.akcja, { isCurrent: function () { return false; }, wynik: function () {}, porzuc: function () {}, dokoncz: dokoncz,
      pokaz: function (r) {
        if (!r.pewne) return dokoncz(); // okna nie ma, więc od razu pytamy dziennik, czy wpis wrócił, i zapisujemy wizytę
        pokazBlad(ctx, tekstZmiany(r, null));
        if (INNY_NIZ_W_OKNIE.test(r.kod) && aktualny(ctx) && typeof ctx.onZmiana === 'function') ctx.onZmiana({});
        fokusNaKomunikat(pid);
        return false;
      } });
  }

  function zDnia(dateISO) { return dataPL(dateISO) ? 'z ' + dataPL(dateISO) : 'bez daty'; }

  /** „Wpis z 20.11.2026 ma dwie różne wersje: 74,1 kg i 74,4 kg.” — makieta K1. */
  function zdanieOWersjach(wpis) {
    var wersje = Dz().doWyboru(wpis), roznice = Dz().roznice(wersje);
    return 'Wpis ' + zDnia(wpis.punkt.dateISO) + ' ma ' + ileWersji(wersje) + (/^\d|^jedna/.test(roznice) ? ': ' : ' — ') +
      roznice.replace(/(\d) (?=kg|cm)/g, '$1\u00a0').replace(/\.$/, '') + '.'; // liczba i jednostka w jednej linii; „… / tydz.” kończy zdanie jedną kropką
  }

  function ileWersji(wersje) {
    return { 2: 'dwie różne wersje', 3: 'trzy różne wersje', 4: 'cztery różne wersje' }[wersje.length] || wersje.length + ' różnych wersji';
  }

  // Rodzaj i lek stoją na początku, bo od nich zależy cały cykl: wersje różne tylko tym nie mogą wyglądać tak samo.
  // Wiek (zwykle wynika z daty, zależy od niego kryterium ChPL) i stan widać w oknie tylko wtedy, gdy się różnią.
  function opisWersji(v, liscie) {
    var liczba = function (pole) { return Dz().liczbaZRoznica(v.dane[pole], liscie.map(function (x) { return x.dane[pole]; })); };
    var wiersze = [
      ['Rodzaj', Dz().TYPY[v.dane.type]],
      ['Lek', nazwaLeku(v.dane) || '—'],
      ['Masa', liczba('weight') + ' kg · ' + v.dane.weightSource],
      ['Wzrost', v.dane.height != null ? liczba('height') + ' cm · ' + v.dane.heightSource : '—'],
      ['Data pomiaru', dataPL(v.dane.dateISO) || '—'],
      ['Wiek', v.dane.ageYears + ' l. ' + v.dane.ageMonths + ' mies.'],
      ['Dawka', Dz().dawkaPL(v.dane.dose) || '—'],
      ['Komentarz', v.dane.comment || '—'],
      ['Stan', v.przyczyna ? 'unieważniony' : v.retracted ? 'usunięty' : 'w dzienniku']
    ];
    // Wiersz dostają wszystkie wersje, bo okno porównuje je po numerze wiersza.
    if (liscie.some(function (x) { return x.przyczyna; })) wiersze.push(['Przyczyna', Dz().opisPrzyczyny(v.przyczyna) || '—']);
    return wiersze;
  }

  function konflikt(ctx, wpis) {
    if (!aktualny(ctx)) return null;
    var liscie = Dz().doWyboru(wpis), brak = !!(wpis.brakuje && wpis.brakuje.length);
    var rozne = {};
    var opisy = liscie.map(function (v) { return opisWersji(v, liscie); });
    opisy[0].forEach(function (_r, i) {
      var wart = opisy.map(function (o) { return o[i][1]; });
      if (wart.some(function (x) { return x !== wart[0]; })) rozne[i] = true;
    });
    var msg = el('div', { class: 'vdo-msg', role: 'status', 'aria-live': 'polite', hidden: true });
    var karty = el('div', { class: 'vdo-versions vdo-zewn' });
    var tresc = el('div', {}, [
      el('p', { class: 'vdo-note', text: (brak ? '' : 'Żadna wersja nie zniknęła. ') + 'Wybierz, która jest prawidłowa.' }),
      brak ? el('p', { class: 'vdo-hint', text: dopisekJeszcze(wpis) + ' Zwykle dociera z synchronizacją. Z wyborem możesz na nią poczekać.' }) : null,
      karty,
      el('p', { class: 'vdo-hint', text: (Object.keys(rozne).length ? 'Różnice są zaznaczone.' : 'Wersje różnią się tylko sposobem zapisu.') +
        (liscie.length > 2 ? ' Odrzucone wersje pozostają zapisane' : ' Odrzucona wersja pozostaje zapisana') + ' w danych pacjenta.' }),
      msg
    ]);
    var o = okno('Ten wpis ma ' + ileWersji(liscie), [ctx.nazwa, 'wpis ' + zDnia(wpis.punkt && wpis.punkt.dateISO)].filter(Boolean).join(' · '), tresc,
      { homeContext: ctx.homeContext, niezapisane: function () { return zapisywanie || niepewne; }, zapisywanie: function () { return zapisywanie; } });
    var zapisywanie = false, niepewne = false;
    if (!o) return null;
    liscie.forEach(function (v, idx) {
      var b = el('button', { type: 'button', class: 'vdo-btn', text: 'Zostaw tę wersję' });
      b.addEventListener('click', function () {
        if (ctx.homeContext && (!aktualny(ctx) || !o.isCurrent() || b.disabled)) return;
        Array.prototype.forEach.call(karty.querySelectorAll('button'), function (x) { x.disabled = true; });
        zapisywanie = true;
        niepewne = false;
        zapiszPlan(ctx, Dz().planRozstrzygniecia(ctx.stan, ctx.patientId, wpis.entryId, v)).then(function () {
          zapisywanie = false;
          o.zamknij();
        }).catch(function (e) {
          var tekst = 'Nie zapisano wyboru: ' + (e && e.message ? e.message : 'błąd zapisu');
          zapisywanie = false;
          niepewne = true;
          Array.prototype.forEach.call(karty.querySelectorAll('button'), function (x) { x.disabled = false; });
          if (o.isCurrent()) komunikat(msg, 'err', tekst); else pokazBlad(ctx, tekst);
        });
      });
      var kto = (v.urzadzenie ? v.urzadzenie.charAt(0).toUpperCase() + v.urzadzenie.slice(1) : v.zLustra ? 'Zapis wizyty' : v.op === 'migracja' ? 'Dawna wizyta' : 'Urządzenie') +
        (v.createdAtISO ? ' · ' + chwilaPL(v.createdAtISO) : '');
      karty.appendChild(el('section', { class: 'vdo-version', 'aria-label': 'Wersja ' + (idx + 1) }, [
        el('h3', { class: 'vdo-version-h', text: kto }),
        el('dl', { class: 'vdo-version-dl' }, opisy[idx].reduce(function (acc, r, i) {
          if ((r[0] === 'Wiek' || r[0] === 'Stan') && !rozne[i]) return acc;
          acc.push(el('dt', { text: r[0] }));
          acc.push(el('dd', { class: rozne[i] ? 'vdo-diff' : null, text: r[1] }));
          return acc;
        }, [])),
        b
      ]));
    });
    return o;
  }

  // ── Pozycja „Leczenie otyłości” w Karcie ─────────────────────────────────────────

  // P-OTYLOSC-DO-KARTY, etap 2 (DO7; makieta przyjęta 2026-12-23): „Leczenie otyłości” jest osobną pozycją na liście
  // leczeń Karty. Pozycja mówi to samo co karta pod nią, bo bierze stan, z którego karta się właśnie narysowała: sekcja()
  // zapamiętuje go przy oddanym węźle, a leczenie(węzeł) oddaje skrót. Bez odczytu sejfu, bez zapisu, bez nowych obliczeń.
  var stanySekcji = typeof w.WeakMap === 'function' ? new w.WeakMap() : null;

  function zeStanem(wezel, stan, poZmianieWizyty) {
    if (stanySekcji) stanySekcji.set(wezel, { stan: stan, skrot: null, poZmianieWizyty: poZmianieWizyty });
    return wezel;
  }

  /**
   * Zmienił się stan otwartej wizyty albo jej pomiar: odświeża w sekcji ostrzeżenie i komunikat, bez czytania sejfu. true — wizytę
   * otwarto, zamknięto albo zmieniono, więc przyciski i znaki trzeba narysować od nowa.
   */
  function poZmianieWizyty(wezel) {
    var z = stanySekcji && wezel ? stanySekcji.get(wezel) : null;
    return !!z && z.poZmianieWizyty();
  }

  /** Nazwa leku jak w nagłówku karty leczenia (vilda_auth_ui.js, Fe i Vr): bez substancji w nawiasie i bez opisu podania. */
  function lekKarty(cykl) {
    function wybrany(p) { var t = p && p.drug != null ? String(p.drug).trim() : ''; return t === '– wybierz –' ? '' : t; }
    var pelna = cykl.punkty.map(wybrany).filter(Boolean).pop() || ''; // aktualny lek: z ostatniego wpisu, który go ma
    return pelna.split(' (')[0].split(' –')[0].split(' - ')[0].trim() || pelna;
  }

  /**
   * Skrót leczenia dla listy leczeń Karty; wezel — sekcja „Wpisy leczenia” oddana przez sekcja(). null — nieznany węzeł.
   *   stan — 'aktywny' | 'zakonczony' (ostatni cykl) | null (same usunięte wpisy); lek; wlaczenie (czy jest),
   *   wlaczenieISO i zakonczenieISO ostatniego cyklu; ostatniISO — data ostatniego wpisu tego cyklu ('' gdy nie ma daty, też gdy
   *   wcześniejsze ją mają); zmianaLeku — inna substancja w ostatnim cyklu niż przy Włączeniu (dawny zapis: dziś to nowy cykl);
   *   cykl i zCykli; wpisy, usuniete, konflikty — liczby.
   */
  function leczenie(wezel) {
    var z = stanySekcji && wezel ? stanySekcji.get(wezel) : null;
    if (!z) return null;
    if (z.skrot) return z.skrot;
    var stan = z.stan, cs = cykle(stan), c = cs[cs.length - 1] || null;
    var widoczne = stan.wpisy.filter(function (x) { return x.punkt; });
    z.skrot = Object.freeze({
      stan: c ? (c.stan === 'zakonczony' ? 'zakonczony' : 'aktywny') : null,
      lek: c ? lekKarty(c) : '',
      wlaczenie: !!(c && c.wlaczenie),
      wlaczenieISO: c && c.wlaczenie && c.wlaczenie.dateISO || '',
      zakonczenieISO: c && c.zakonczenie && c.zakonczenie.dateISO || '',
      ostatniISO: c && c.punkty[c.punkty.length - 1].dateISO || '',
      zmianaLeku: !!c && c.niezgodnosci.some(function (n) { return n.kod === 'zmiana-substancji'; }),
      cykl: c ? cs.length : 0,
      zCykli: cs.length,
      wpisy: widoczne.length,
      usuniete: stan.wpisy.filter(function (x) { return x.stan === 'usuniety'; }).length,
      konflikty: stan.konflikty.length
    });
    return z.skrot;
  }

  /** „Włączenie w DocPro →” dla pacjenta bez wpisów (sekcja z okna „Wybierz rodzaj leczenia”): ta sama droga co przycisk karty.
   *  opcje: patientId, isCurrent() — czy Karta wołającego nadal obowiązuje, navigationError(tekst). */
  function wlaczenieWDocPro(opcje) {
    var o = opcje || {};
    if (!o.patientId || typeof o.isCurrent !== 'function') return Promise.resolve(false);
    return doDocPro({
      patientId: o.patientId, homeContext: null, navigationError: o.navigationError,
      captureNavigation: function () {
        return { isCurrent: function () { return o.isCurrent() === true; }, closeForNavigation: function () { return false; }, dispose: function () {} };
      }
    }, 'wlaczenie', null);
  }

  // ── Sekcja w Karcie ──────────────────────────────────────────────────────────────

  function wyborWersji(ctx, wpis, opis) {
    return el('button', { type: 'button', class: 'vdo-btn', text: 'Wybierz wersję', 'aria-label': opis || null, onclick: function () { konflikt(ctx, wpis); } });
  }

  function znaneBrakujace(wpis) { return wpis.brakuje.filter(function (v) { return !v.nieznana; }); }

  /** Wpis ma dwie wersje do wyboru, a zapis wizyty zna jeszcze inną. Po wyborze ocena już na nią nie czeka, więc lekarz musi o niej
      wiedzieć przed wyborem; gdy dotrze później, Karta zapyta o nią jeszcze raz. */
  function dopisekJeszcze(wpis) {
    var znane = znaneBrakujace(wpis);
    return znane.length
      ? 'W zapisie wizyty jest jeszcze inna wersja tego wpisu (' + (Dz().roznice(znane, wpis.punkt) || 'różny sposób zapisu') + '), której nie ma na tym urządzeniu.'
      : 'Przy zapisie wizyty ten wpis miał jeszcze inną wersję, której nie ma na tym urządzeniu.';
  }

  /** Dopisek przy wpisie, którego inną wersję zna tylko zapis wizyty (makieta K1). Wybierać nie ma czego. */
  function dopisekBrakuje(wpis, policzySie) {
    var znane = znaneBrakujace(wpis);
    var roznice = znane.length ? Dz().roznice(znane, wpis.punkt) : '';
    return 'Na tym urządzeniu brakuje innej wersji tego wpisu' +
      (!znane.length ? ' (przy zapisie wizyty miał dwie)' : /^\d/.test(roznice) ? ' (' + roznice + ' w zapisie wizyty)'
        : ' (w zapisie wizyty — ' + (roznice || 'różny sposób zapisu') + ')') +
      '. Zwykle dociera z synchronizacją. Jeżeli się nie pojawi, sprawdź wpis i zapisz go, nawet bez zmian.' + (policzySie ? ' Wtedy ocena policzy się sama.' : '');
  }

  function dopisekPowtorka(wpis) {
    if (wpis.zbedne) return 'To Zakończenie ma datę Włączenia, którego powtórkę aplikacja liczy już raz. Jeśli dopisano je, żeby rozdzielić powtórzone wpisy, usuń je.';
    var ten = ' Jeśli to ten sam wpis, zostaw tylko jeden.';
    if (wpis.punkt.type !== 'continue' && wpis.punkt.type === wpis.powtarza.type && wpis.punkt.dateISO === wpis.powtarza.dateISO &&
      Number(wpis.punkt.weight) !== Number(wpis.powtarza.weight)) {
      return 'Drugie ' + (wpis.punkt.type === 'end' ? 'Zakończenie' : 'Włączenie') + ' ' + zDnia(wpis.powtarza.dateISO) + '.' + ten;
    }
    return 'Możliwa powtórka wpisu ' + zDnia(wpis.powtarza.dateISO) + '.' + ten;
  }

  /** Co aplikacja liczy raz: powtórki dołączone do widocznych wpisów (makieta K3). Tylko do sprawdzenia, bez przycisków. */
  function polaczonePowtorki(wpisy) {
    return wpisy.reduce(function (r, x) {
      return r.concat((x.powtorki || []).map(function (c) {
        var v = c.liscie[c.liscie.length - 1], data = zDnia(x.punkt.dateISO);
        return el('li', { class: 'vdo-item vdo-item-copy' }, [
          el('span', {}, [(dataPL(v.dane.dateISO) || 'bez daty') + ' · ' + Dz().TYPY[v.dane.type] + ' · ' + liczbaPL(v.dane.weight, 1) + ' kg ', odznaka(v.dane.weightSource)]),
          el('p', { class: 'vdo-dop', text: v.retracted
            ? 'Zapisana drugi raz przy synchronizacji, potem usunięta. Liczy się wpis ' + data + '.'
            : 'Zapisana drugi raz przy synchronizacji. Liczy się raz, jako wpis ' + data + '. Żaden zapis nie został usunięty.' })
        ]);
      }));
    }, []);
  }

  /**
   * Znaki przy datach wpisów: wpis z otwartej wizyty i wpis, którego wizyty już nie ma. `znaki`: [{ wezel, visitId, wpis, zbiorczy }].
   * `zbiorczy`: węzeł nagłówka zwiniętego cyklu albo „Pokaż wszystkie wpisy” — każdy znak ukrytych wpisów raz; `wezel` null, gdy
   * wiersza nie narysowano. Gdy nie wiadomo, co z wizytą — bez znaku.
   */
  function pokazZnakiWizyt(ctx, znaki, otwarta) {
    znaki = znaki.filter(function (z) {
      if (!otwarta || otwarta.visitId !== z.visitId) return true;
      if (!z.wezel) return false;
      z.wezel.className += ' vdo-znak-ta';
      z.wezel.textContent = Dz().pomiarWizytyWpisu(z.wpis, z.visitId) ? 'ta wizyta' : 'dodano w tej wizycie';
      return false;
    });
    if (!znaki.length) return;
    var pokaz = function (stany) {
      var razem = [];
      znaki.forEach(function (z) {
        var tekst = stany && ZNAKI_WIZYTY[stany.get(z.visitId)] || '';
        if (z.wezel) z.wezel.textContent = tekst;
        if (!z.zbiorczy) return;
        var g = razem.filter(function (y) { return y.wezel === z.zbiorczy; })[0];
        if (!g) razem.push(g = { wezel: z.zbiorczy, teksty: [] });
        if (tekst && g.teksty.indexOf(tekst) < 0) g.teksty.push(tekst);
      });
      razem.forEach(function (g) { g.wezel.textContent = g.teksty.join(', '); });
    };
    pokaz(stanyWizytPacjenta[ctx.patientId]);
    Dz().stanyWizyt(ctx.patientId, znaki.map(function (z) { return z.visitId; }), { karty: Dz().kartyWizyt(ctx.stan) }).then(function (stany) {
      if (!aktualny(ctx)) return;
      stanyWizytPacjenta[ctx.patientId] = stany;
      pokaz(stany);
    });
  }

  // ── Tabela wpisów (P-OTYLOSC-WPISY-WIDOK) ────────────────────────────────────────

  function jednoMiejsce(n) { return Number(n).toFixed(1).replace('.', ','); }

  /** „−5,7 kg”: różnica mas zaokrąglonych do 0,1 kg, więc odejmowanie liczb z wierszy zawsze się zgadza. */
  function zmianaKg(masa, odniesienie) {
    var r = Number((Number(Number(masa).toFixed(1)) - Number(Number(odniesienie).toFixed(1))).toFixed(1));
    return (r > 0 ? '+' : r < 0 ? '\u2212' : '') + jednoMiejsce(Math.abs(r)) + '\u00a0kg';
  }

  /**
   * Wiersz, od którego liczymy zmianę „od poprzedniego”: ostatni wpis z masą z wcześniejszego dnia w tym samym cyklu, bez względu
   * na źródło. null: Włączenie, wpis bez masy, brak takiego wpisu albo nierozstrzygnięte dwie wersje jednego z nich — także gdy
   * któraś wersja innego wpisu ma datę między nimi: po jej wyborze to on byłby poprzedni.
   * `wiersze` — wiersze cyklu z VildaOtyloscWpisy.tabela; `sporny(punkt)` — czy wpis ma dwie wersje; `wersje` — dane wszystkich
   * nieusuniętych wersji spornych wpisów.
   */
  function poprzedniaMasa(wiersze, i, sporny, wersje) {
    var p = wiersze[i].punkt;
    if (wiersze[i].odniesienie || !(p.weight > 0) || sporny(p)) return null;
    for (var j = i - 1; j >= 0; j--) {
      var q = wiersze[j].punkt;
      if (q.weight > 0 && !(q.dateISO && q.dateISO === p.dateISO)) {
        return sporny(q) || wersje.some(function (v) { return v.weight > 0 && v.dateISO && v.dateISO >= q.dateISO && v.dateISO < p.dateISO; }) ? null : wiersze[j];
      }
    }
    return null;
  }

  function plecDoTabeli(plec) {
    var s = String(plec || '').toLowerCase();
    return /^(m|ch)/.test(s) ? 'M' : /^(f|k|dz)/.test(s) ? 'F' : '';
  }

  function zrodlo(z) { return z === 'pacjent' ? 'pacjent' : 'gabinet'; }

  /** Pola, którymi różnią się dwie wersje wpisu (jak w pasku nad kartą), są bez pogrubienia; przy wersji usuniętej wszystkie. */
  function klasySporne(wpis) {
    var wersje = wpis.stan === 'konflikt' ? Dz().doWyboru(wpis) : [];
    var usunieta = wersje.some(function (v) { return v.retracted; });
    var tresc = function (dane, pole) { return pole === 'dose' ? Dz().dawkaPL(dane.dose) : pole === 'drug' ? nazwaLeku(dane) : dane[pole]; };
    var klasa = function (pola) {
      return usunieta || pola.some(function (pole) {
        return wersje.some(function (v) { return tresc(v.dane, pole) !== tresc(wersje[0].dane, pole); });
      }) ? ' vdo-sporne' : '';
    };
    return { dawka: klasa(['dose', 'drug']), masa: klasa(['weight']), sds: klasa(['weight', 'height', 'dateISO']) };
  }

  /**
   * Komórki zwiniętego wiersza i pary „etykieta – wartość” po rozwinięciu.
   * `d`: cykl i nr (wiersz tabeli), wpis, sporny(punkt), wersje (dane wersji spornych wpisów), dziecko, zLekiem (nazwa leku w wierszu), nizej (punkt z wiersza niżej),
   * znak (węzeł znaku wizyty) i dopiski (krótkie napisy).
   */
  function trescWiersza(d) {
    var c = d.cykl, r = c.wiersze[d.nr], p = r.punkt, dziecko = d.dziecko, sporny = d.sporny;
    var maMase = p.weight > 0, maWzrost = p.height > 0, lek = nazwaLeku(p), dawka = p.dose ? Dz().dawkaPL(p.dose) : '';
    var odniesienie = c.wiersze.filter(function (x) { return x.odniesienie; })[0];
    // Dwie wersje wpisu albo punktu odniesienia: do wyboru wersji nie wiadomo, co i od czego liczyć.
    var zmiana = !sporny(p) && !sporny(odniesienie.punkt) && r.zmianaMasy.pct !== null ? r.zmianaMasy.tekst : '';
    var zmianaBmi = zmiana && dziecko && r.zmianaBmi.pct !== null ? r.zmianaBmi.tekst : '';
    var od = poprzedniaMasa(c.wiersze, d.nr, sporny, d.wersje), odWlaczenia = !!od && od.odniesienie; // ta sama liczba stoi już w wierszu
    var zrMasy = zrodlo(p.weightSource), zrWzrostu = zrodlo(p.heightSource), inne = !!od && zrodlo(od.punkt.weightSource) !== zrMasy;
    var rodzaj = p.type === 'continue' ? '' : r.rodzaj, spor = klasySporne(d.wpis);

    var pomiar = !maMase && !maWzrost ? '' : !maWzrost ? zrMasy : !maMase ? zrWzrostu
      : zrMasy === zrWzrostu ? zrMasy : 'masa – ' + zrMasy + ', wzrost – ' + zrWzrostu;
    if (inne && odWlaczenia) pomiar += (c.bezWlaczenia ? ' (przy 1. wpisie ' : ' (przy Włączeniu ') + zrodlo(od.punkt.weightSource) + ')';

    var komorka = function (klasa, dzieci) { return el('div', { class: 'vdo-k vdo-k-' + klasa, role: 'cell' }, dzieci); };
    var napis = function (klasa, tekst) { return el('span', { class: klasa, text: tekst }); };
    var para = function (etykieta, wartosc) {
      return wartosc ? el('div', { class: 'vdo-para' }, [el('dt', { text: etykieta }), el('dd', { text: wartosc })]) : null;
    };
    // vdo-w: procent masy, widoczny tylko tam, gdzie nie zmieścił się w wierszu (szerokość listy, CSS).
    var procenty = zmiana ? el('div', { class: 'vdo-para' + (zmianaBmi ? '' : ' vdo-w') }, [
      el('dt', { text: c.bezWlaczenia ? 'Od 1. wpisu' : 'Od Włączenia' }),
      el('dd', {}, [napis('vdo-w', 'masa\u00a0' + zmiana + (zmianaBmi ? ' · ' : '')), zmianaBmi ? 'BMI\u00a0' + zmianaBmi : null])
    ]) : null;

    return {
      komorki: [
        komorka('data', [napis('vdo-date', r.data || 'bez daty')].concat(rodzaj ? [' ', napis('vdo-type', rodzaj)] : [])),
        komorka('lek', [
          d.zLekiem ? napis('vdo-lek' + (lek ? '' : ' vdo-brak'), lek || 'lek nie podany') : null,
          d.zLekiem && dawka ? napis('vdo-kropka', '\u00a0· ') : null,
          dawka ? napis('vdo-dawka' + spor.dawka, dawka) : d.zLekiem ? null : napis('vdo-brak', 'nie podano')
        ]),
        komorka('masa', (maMase && zrMasy === 'pacjent' ? [odznaka('pacjent'), ' '] : []).concat(
          maMase ? napis('vdo-meas' + spor.masa, jednoMiejsce(p.weight) + '\u00a0kg') : napis('vdo-meas vdo-brak', 'brak masy'))),
        komorka('wl', sporny(p) ? [napis('vdo-spor', Dz().doWyboru(d.wpis).length > 2 ? 'kilka wersji' : 'dwie wersje')]
          : zmiana ? [napis('vdo-gl', zmianaKg(p.weight, odniesienie.punkt.weight)), ' ', napis('vdo-pct', zmiana)] : []),
        dziecko ? komorka('sds', r.sds.wartosc === null ? [] : [napis('vdo-sds' + spor.sds, r.sds.tekst)]) : null,
        komorka('uw', [
          d.znak,
          dziecko && r.sds.wartosc !== null && zrWzrostu === 'pacjent' && zrMasy !== 'pacjent' ? napis('vdo-src vdo-src-pacjent', 'wzrost: pacjent') : null
        ].concat(d.dopiski.map(function (t) { return napis('vdo-tag', t); }), p.comment ? napis('vdo-kom', p.comment) : null))
      ],
      pary: [
        od && !odWlaczenia ? para('Od poprzedniego', zmianaKg(p.weight, od.punkt.weight) +
          (od.punkt === d.nizej ? '' : ' od ' + (od.data || 'wpisu bez daty')) + (inne ? ' · inne źródło' : '')) : null,
        procenty,
        para('Wzrost', maWzrost ? liczbaPL(p.height, 1) + '\u00a0cm' + (r.bmi.wartosc === null ? '' : ' · BMI\u00a0' + jednoMiejsce(r.bmi.wartosc))
          : dziecko ? 'nie podano' : ''),
        dziecko ? para('Wiek', r.wiek) : null,
        para('Pomiar', pomiar),
        para('Rodzaj', rodzaj ? '' : r.rodzaj)
      ]
    };
  }

  /** Zdanie w pasku wersji, gdy dwie wersje ma punkt odniesienia: dlatego we wpisach jego cyklu nie ma zmian. */
  function dopisekOdniesienia(cykleTabeli, punkt) {
    var c = cykleTabeli.filter(function (x) {
      return x.wiersze.length > 1 && x.wiersze.some(function (r) { return r.odniesienie && r.punkt === punkt; });
    })[0];
    return c ? ' Zmiany ' + (c.bezWlaczenia ? 'od 1. wpisu' : 'od Włączenia') + ' pokażą się po wyborze wersji.' : '';
  }

  function dataWpisu(wpis) { return dataPL(wpis.punkt.dateISO) || 'bez daty'; }

  function guzikPopraw(ctx, wpis) {
    return el('button', { type: 'button', class: 'vdo-btn vdo-akcja', text: 'Popraw', 'aria-label': 'Popraw ' + wpisZDnia(wpis.punkt), onclick: function () { popraw(ctx, wpis); } });
  }
  /** Dostęp sprawdza się przy kliknięciu od nowa: przycisk mógł być narysowany przed zmianą wizyty. */
  function popraw(ctx, wpis) {
    if (!aktualny(ctx)) return null;
    var b = dostepWpisu(ctx, wpis).blokada;
    if (b === 'zajeta') { pokazBlad(ctx, WIZYTA_ZAJETA); return null; }
    if (b || Dz().tylkoDoOdczytu(wpis)) { ctx.odswiezWiersze(); return null; }
    return oknoZdarzenia(ctx, 'popraw', wpis);
  }
  function guzikUsun(ctx, wpis, idPowodu) {
    return el('button', { type: 'button', class: 'vdo-btn vdo-akcja', text: 'Usuń', 'aria-label': 'Usuń ' + wpisZDnia(wpis.punkt), 'aria-describedby': idPowodu || null, 'aria-disabled': idPowodu ? 'true' : null,
      onclick: function () { if (!oknoUsun(ctx, wpis) && aktualny(ctx)) ctx.odswiezWiersze(); } });
  }

  function guzikUniewaznij(ctx, wpis, idPowodu) {
    return el('button', { type: 'button', class: 'vdo-btn vdo-akcja', text: 'Unieważnij', 'aria-label': 'Unieważnij ' + wpisZDnia(wpis.punkt), 'aria-describedby': idPowodu || null, 'aria-disabled': idPowodu ? 'true' : null,
      onclick: function () { if (!oknoUniewaznij(ctx, wpis) && aktualny(ctx)) ctx.odswiezWiersze(); } });
  }
  function guzikDocPro(ctx, wpis, idPowodu) {
    return el('button', { type: 'button', class: 'vdo-btn vdo-btn-docpro', text: 'Edytuj w DocPro →', title: wDocPro(ctx, wpis), 'aria-describedby': idPowodu || null,
      onclick: function () { if (aktualny(ctx)) doDocPro(ctx, 'edytuj', wpis); } });
  }

  function idWpisu(wpis) { return wpis.entryId || String(wpis.punkt.id); }

  /** Wpis otwarty przed przerysowaniem. Dawny punkt przeniesiony przy zapisie do dziennika ma nowy identyfikator „otylm-…-<dawny>”. */
  function zapamietanyWpis(patientId, wpisy) {
    var id = otwartyWpis[patientId];
    if (!id) return null;
    return wpisy.filter(function (x) { return idWpisu(x) === id; })[0] ||
      wpisy.filter(function (x) { return idWpisu(x).replace(/^otylm-[0-9a-z]{7}-/, '') === id; })[0] || null;
  }

  /** Przerysowanie z listy: fokus przechodzi na `cel` w tej samej karcie (sekcja Karty i Karta w oknie mogą stać naraz). */
  function przerysujZFokusem(wezel, cel, przerysuj) {
    var pudlo = wezel.closest ? wezel.closest('.vilda-ob-dz') : null;
    przerysuj();
    var nowy = pudlo && pudlo.querySelector(cel);
    if (nowy) nowy.focus({ preventScroll: true });
  }

  /**
   * Lista wpisów: { wezel, wpisy (od najnowszego), cykle (z VildaOtyloscWpisy.tabela), zablokowane — jest wpis, którego tu nie
   * wolno zmienić }. `o` — opcje sekcji; `gabinet`, `przyciski(p)` — czy wolno zmieniać wpisy; `zBledem` — pokazuje błąd działania.
   */
  function tabelaWpisow(ctx, o, widoczne, gabinet) {
    var pid = ctx.patientId, T = w.VildaOtyloscWpisy;
    // P-OTYLOSC-SDS-POPULACJA: populację podaje Karta z rekordu swojego pacjenta. Bez niej tabela wzięłaby populację pacjenta
    // wczytanego na stronie, więc bez populacji nie ma i BMI-SDS (tabela nie liczy go bez płci; płeć służy w niej tylko do tego).
    var znanaPopulacja = o.populacja === 'DS' || o.populacja === 'OGOLNA';
    var cykleTabeli = T && widoczne.length ? T.tabela(ctx.stan.punkty, { plec: znanaPopulacja ? plecDoTabeli(o.plec) : '',
      siatka: String(o.siatka || 'OLAF').toUpperCase(), populacja: o.populacja }) : [];
    var wynik = { wezel: null, wpisy: [], cykle: cykleTabeli || [], zablokowane: false, odswiez: [] };
    if (widoczne.length && !wynik.cykle.length) {
      wynik.wpisy = widoczne.slice();
      wynik.wezel = el('p', { class: 'vdo-msg vdo-msg-err', text: 'Nie udało się pokazać wpisów. Odśwież stronę.' });
      return wynik;
    }
    licznikTabel += 1;
    var id = 'vdoTab' + licznikTabel + '-', znakiWizyt = [], nrWpisu = 0, otwarty = null;
    var wpisPunktu = function (p) { return widoczne.filter(function (x) { return x.punkt === p; })[0]; };
    var sporny = function (p) { return wpisPunktu(p).stan === 'konflikt'; };
    var maBrakujace = function (x) { return !!(x.brakuje && x.brakuje.length); };
    // Wpis z dwiema wersjami albo z brakującą jest na liście zawsze: ocena wg ChPL i pasek odsyłają właśnie do niego.
    var wazny = function (x) { return x.stan === 'konflikt' || maBrakujace(x); };
    // Zdarzenie przebiegu z pomiarem od pacjenta też należy do wizyty: decyduje samo oznaczenie wpisu.
    var zeZnakiem = function (p) { return Dz().ZDARZENIA_W_KARCIE === true || !Dz().odPacjenta(p); };
    var tejWizyty = function (x) {
      var z = gabinet.wizyta && zeZnakiem(x.punkt) && Dz().wizytaWpisu(x);
      return !!z && z.visitId === gabinet.wizyta.visitId;
    };
    // Te wpisy też nie giną w skrócie ani w zwiniętym cyklu, ale taki cykl lekarz może zwinąć.
    var pokazany = function (x) { return wazny(x) || tejWizyty(x) || !!(x.powtarza || x.zbedne) || idWpisu(x) === ostatnioZapisany[pid]; };
    var wersjeSporne = widoczne.reduce(function (r, x) {
      return x.stan !== 'konflikt' ? r : r.concat(Dz().doWyboru(x).filter(function (v) { return !v.retracted; }).map(function (v) { return v.dane; }));
    }, []);
    var przerysuj = function () { if (typeof o.onRysuj === 'function') o.onRysuj(); else if (typeof o.onZmiana === 'function') o.onZmiana(); };
    var doOtwarcia = zapamietanyWpis(pid, widoczne);

    // Jeden otwarty wpis naraz, bez przebudowy karty: fokus i miejsce na stronie zostają.
    function ustaw(z, tak) {
      z.guzik.setAttribute('aria-expanded', tak ? 'true' : 'false');
      if (tak) z.szczegoly.removeAttribute('hidden'); else z.szczegoly.setAttribute('hidden', '');
      z.wezel.classList.toggle('vdo-otwarty', tak);
    }
    function przelacz(z) {
      if (!aktualny(ctx)) return;
      var byl = otwarty;
      if (byl) ustaw(byl, false);
      otwarty = byl === z ? null : z;
      if (otwarty) ustaw(otwarty, true);
      otwartyWpis[pid] = otwarty ? idWpisu(otwarty.wpis) : null;
    }

    /** Przyciski otwartego wpisu (dostepWiersza). Gdy przycisku nie ma, w tym miejscu stoi powód. Zmiana dostępu rysuje sam ten rząd. */
    function akcjeWpisu(x, idPowodu) {
      if (x.stan === 'konflikt') return el('div', { class: 'vdo-row-actions' }, [wyborWersji(ctx, x)]);
      var rzad = el('div', { class: 'vdo-row-actions vdo-akcje' });
      (function rysuj() {
        var a = dostepWiersza(ctx, x), guziki = [], nr = Array.prototype.indexOf.call(rzad.children, doc().activeElement);
        if (a.popraw) guziki.push(guzikPopraw(ctx, x));
        if (a.drugi) guziki.push(a.drugi === 'docpro' ? guzikDocPro(ctx, x, idPowodu) : (a.drugi === 'usun' ? guzikUsun : guzikUniewaznij)(ctx, x, a.powod ? idPowodu : null));
        if (a.nieaktywne) guziki.forEach(function (b) { b.disabled = true; });
        if (!a.popraw && !a.drugi && !Dz().tylkoDoOdczytu(x)) wynik.zablokowane = true;
        wyczysc(rzad);
        guziki.concat(a.powod ? el('span', { id: idPowodu, class: 'vdo-row-docpro', text: a.powod }) : []).forEach(function (n) { rzad.appendChild(n); });
        if (nr >= 0 && guziki.length) { try { guziki[Math.min(nr, guziki.length - 1)].focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ } }
        if (wynik.odswiez.indexOf(rysuj) < 0) wynik.odswiez.push(rysuj);
      }());
      return rzad;
    }

    function wiersz(c, nr, opcje) {
      var p = c.wiersze[nr].punkt, x = wpisPunktu(p), idW = id + (nrWpisu += 1), jestOtwarty = x === doOtwarcia, dopiski = [];
      if (maBrakujace(x)) dopiski.push('brakuje innej wersji');
      if (x.powtarza || x.zbedne) dopiski.push('możliwa powtórka');
      // Znak pochodzi od wizyty, w której wpis dodano; wpisy od pacjenta i z DocPro go nie mają.
      var wizyta = zeZnakiem(p) ? Dz().wizytaWpisu(x) : null, znak = wizyta ? el('span', { class: 'vdo-znak' }) : null;
      if (znak) znakiWizyt.push({ wezel: znak, visitId: wizyta.visitId, wpis: x, zbiorczy: opcje.znakCyklu });
      var tresc = trescWiersza({ cykl: c, nr: nr, wpis: x, sporny: sporny, wersje: wersjeSporne, dziecko: opcje.dziecko, zLekiem: opcje.zLekiem, nizej: opcje.nizej, znak: znak, dopiski: dopiski });
      var guzik = el('button', { type: 'button', class: 'vdo-rozwin', 'aria-expanded': jestOtwarty ? 'true' : 'false', 'aria-controls': idW,
        'aria-label': 'Szczegóły wpisu z ' + dataWpisu(x) + (p.weight > 0 ? ', ' + jednoMiejsce(p.weight) + '\u00a0kg' : ', brak masy') });
      var szczegoly = el('div', { id: idW, class: 'vdo-szcz', role: 'row', hidden: !jestOtwarty }, [el('div', { role: 'cell' }, [
        x.stan === 'konflikt' ? el('p', { class: 'vdo-conflict-t', text: Dz().doWyboru(x).length > 2
          ? 'Wpis poprawiony na kilku urządzeniach albo w kilku kartach.' : 'Wpis poprawiony na dwóch urządzeniach albo w dwóch kartach.' }) : null,
        maBrakujace(x) ? el('p', { class: 'vdo-dop', text: x.stan === 'konflikt' ? dopisekJeszcze(x)
          : dopisekBrakuje(x, typeof o.ocenaPoWpisie === 'function' && o.ocenaPoWpisie(x)) }) : null,
        x.powtarza || x.zbedne ? el('p', { class: 'vdo-dop', text: dopisekPowtorka(x) }) : null,
        p.comment ? el('p', { class: 'vdo-comment', text: p.comment }) : null,
        el('dl', { class: 'vdo-pary' }, tresc.pary),
        akcjeWpisu(x, idW + '-powod')
      ])]);
      var wezel = el('div', { class: 'vdo-item' + (x.stan === 'konflikt' ? ' vdo-item-conflict' : '') + (tejWizyty(x) ? ' vdo-item-ta' : '') + (jestOtwarty ? ' vdo-otwarty' : ''),
        'data-entry': x.entryId || '', 'data-date': p.dateISO || '' }, [
        el('div', { class: 'vdo-rz', role: 'row' }, tresc.komorki.concat(
          el('div', { class: 'vdo-k-ro', role: 'cell' }, [guzik, el('span', { class: 'vdo-strz', 'aria-hidden': 'true' })]))),
        szczegoly
      ]);
      var z = { wpis: x, wezel: wezel, guzik: guzik, szczegoly: szczegoly };
      guzik.addEventListener('click', function () { przelacz(z); });
      if (jestOtwarty) otwarty = z;
      return wezel;
    }

    function naglowekKolumn(c, opcje) {
      var kolumna = function (klasa, tekst, nazwa) { return el('span', { class: 'vdo-n-' + klasa, role: 'columnheader', 'aria-label': nazwa || null, text: tekst }); };
      var odCzego = c.bezWlaczenia ? 'od 1. wpisu' : 'od Włączenia';
      return el('div', { class: 'vdo-kolumny', role: 'row' }, [
        kolumna('data', 'Data'),
        kolumna('lek', opcje.zLekiem ? 'Lek i dawka' : opcje.lekWNaglowku ? 'Dawka' : 'Dawka ' + opcje.lek),
        kolumna('masa', 'Masa'),
        el('span', { class: 'vdo-n-wl', role: 'columnheader', 'aria-label': 'Zmiana masy ' + odCzego }, [
          // Trzy zapisy tej samej kolumny; który widać, rozstrzyga szerokość listy (CSS).
          el('span', { class: 'vdo-n-szer' }, [el('span', { class: 'vdo-n-tel', text: 'Masa i zmiana ' }), el('span', { class: 'vdo-n-dl', text: 'Zmiana ' }), odCzego]),
          el('span', { class: 'vdo-n-krotka', text: 'Masa / zmiana' })
        ]),
        opcje.dziecko ? kolumna('sds', 'BMI-SDS') : null,
        kolumna('uw', opcje.uwagi ? 'Komentarz' : '', 'Komentarz'),
        kolumna('ukryta', 'Szczegóły')
      ]);
    }

    /** Wiersze cyklu od najnowszego. Bieżący cykl w skrócie: 5 najnowszych, zawsze też Włączenie i wpisy, które mają być widoczne (pokazany). */
    function wierszeCyklu(c, skrot, opcje) {
      var lista = el('div', { class: 'vdo-list', role: 'rowgroup' });
      var kolejne = c.wiersze.map(function (r, nr) { return { nr: nr, r: r, x: wpisPunktu(r.punkt) }; }).reverse();
      var pelny = !!rozwiniete[pid], pierwszyPozaSkrotem = null;
      var pozaSkrotem = kolejne.map(function (q, k) { return skrot && k >= POKAZ_NA_START && !q.r.odniesienie && !pokazany(q.x); });
      var znakReszty = el('span', { class: 'vdo-znak' });
      var wiecej = function () {
        return el('div', { class: 'vdo-reszta', role: 'row' }, [el('div', { role: 'cell' }, [
          el('button', { type: 'button', class: 'vdo-more', 'aria-expanded': pelny ? 'true' : 'false',
            text: pelny ? 'Pokaż mniej ▴' : 'Pokaż wszystkie wpisy (' + kolejne.length + ') ▾',
            onclick: function () {
              if (!aktualny(ctx)) return;
              rozwiniete[pid] = !pelny;
              przerysujZFokusem(lista, pelny ? '.vdo-reszta .vdo-more' : '.vdo-odsloniety .vdo-rozwin', przerysuj);
            } }),
          ' ', znakReszty
        ])]);
      };
      kolejne.forEach(function (q, k) {
        var pierwszy = pozaSkrotem[k] && !pierwszyPozaSkrotem;
        if (pierwszy) pierwszyPozaSkrotem = q;
        if (pozaSkrotem[k] && !pelny) {
          if (pierwszy) lista.appendChild(wiecej()); // w miejscu ukrytych wpisów
          var wizyta = zeZnakiem(q.r.punkt) ? Dz().wizytaWpisu(q.x) : null;
          if (wizyta) znakiWizyt.push({ wezel: null, visitId: wizyta.visitId, wpis: q.x, zbiorczy: znakReszty });
          return;
        }
        var nast = kolejne[k + 1];
        opcje.nizej = nast && (pelny || !pozaSkrotem[k + 1]) ? nast.r.punkt : null;
        var wezel = wiersz(c, q.nr, opcje);
        if (pierwszy) wezel.classList.add('vdo-odsloniety');
        lista.appendChild(wezel);
      });
      if (pelny && pierwszyPozaSkrotem) lista.appendChild(wiecej());
      return lista;
    }

    function blokCyklu(c, i) {
      var wpisy = c.wiersze.map(function (r) { return wpisPunktu(r.punkt); }).reverse();
      wynik.wpisy = wynik.wpisy.concat(wpisy);
      var odniesienie = c.wiersze.filter(function (r) { return r.odniesienie; })[0], ostatni = c.wiersze[c.wiersze.length - 1];
      var leki = wpisy.map(function (x) { return nazwaLeku(x.punkt); });
      var lek = leki.every(function (n) { return n === leki[0]; }) ? leki[0] : ''; // jeden lek w całym cyklu: jego nazwa stoi w nagłówku
      var nazwa = leki.filter(Boolean)[0] || // aktualny lek: z ostatniego wpisu, który go ma
        nazwaLeku(odniesienie.punkt) || c.lek.split(' (')[0], zNaglowkiem = wynik.cykle.length > 1 || c.niezgodnosci.length > 0;
      var opcje = {
        lek: lek, zLekiem: !lek, lekWNaglowku: zNaglowkiem && nazwa === lek,
        dziecko: c.wiersze.some(function (r) { return r.wiekMies > 0 && r.wiekMies < 216; }), // jak BMI-SDS w tabeli: do 18 lat
        uwagi: wpisy.some(function (x) { return x.punkt.comment || x.powtarza || x.zbedne || wazny(x) || (zeZnakiem(x.punkt) && Dz().wizytaWpisu(x)); })
      };
      // Cykl z wpisem, który ma być widoczny, zaczyna rozwinięty; zwinięty przez lekarza otworzy się znowu, gdy dojdzie następny.
      var klucz = pid + ':' + c.numer, zwijany = i > 0 && c.zwiniety && !wpisy.some(wazny), pokazane = wpisy.filter(pokazany).map(idWpisu).join(' ');
      var zwiniety = zwijany && cykleRozwiniete[klucz] !== true && (cykleRozwiniete[klucz] || '') === pokazane;
      if (zwijany) opcje.znakCyklu = el('span', { class: 'vdo-znak' });
      var tabela = el('div', { id: id + 'cykl' + c.numer, class: 'vdo-tab', role: 'table', 'aria-label': 'Wpisy cyklu ' + c.numer + ', od najnowszego', hidden: zwiniety },
        [naglowekKolumn(c, opcje), wierszeCyklu(c, i === 0, opcje)]);
      var naglowek = null;
      if (zNaglowkiem) {
        // „zakończony” wynika z dat; data bieżącego cyklu stoi pod tytułem sekcji i przy Włączeniu.
        var zWynikiem = c.zakonczony && c.wynik && !sporny(ostatni.punkt) && !sporny(odniesienie.punkt);
        var opis = [c.zakonczony || c.bezWlaczenia ? c.daty : ''].concat(c.znaczniki.slice(1), zWynikiem ? c.wynik.zmiana.tekst + '\u00a0masy' : '').filter(Boolean).join(' · ');
        var napisy = [el('span', { class: 'vdo-cykl-t', text: 'Cykl ' + c.numer + ' · ' + nazwa }), ' ', el('span', { class: 'vdo-cykl-d', text: opis }), ' ', opcje.znakCyklu];
        naglowek = !zwijany ? el('div', { class: 'vdo-cykl-n' }, napisy)
          : el('button', { type: 'button', class: 'vdo-cykl-n vdo-cykl-b', 'aria-expanded': zwiniety ? 'false' : 'true', 'aria-controls': id + 'cykl' + c.numer,
            onclick: function () {
              if (!aktualny(ctx)) return;
              var otworz = tabela.hasAttribute('hidden');
              cykleRozwiniete[klucz] = otworz || pokazane;
              if (otworz) tabela.removeAttribute('hidden'); else tabela.setAttribute('hidden', '');
              blok.classList.toggle('vdo-cykl-zw', !otworz);
              naglowek.setAttribute('aria-expanded', otworz ? 'true' : 'false');
            } }, napisy.concat(el('span', { class: 'vdo-strz', 'aria-hidden': 'true' })));
      }
      var blok = el('section', { class: 'vdo-cykl' + (opcje.dziecko ? ' vdo-cykl-dz' : '') + (opcje.zLekiem ? ' vdo-z-lekiem' : '') + (zwiniety ? ' vdo-cykl-zw' : ''),
        'aria-label': 'Cykl ' + c.numer }, [naglowek, tabela]);
      return blok;
    }

    wynik.wezel = wynik.cykle.length
      ? el('div', { class: 'vdo-cykle', role: 'group', 'aria-label': 'Wpisy leczenia, od najnowszego' }, wynik.cykle.map(blokCyklu)) : null;
    pokazZnakiWizyt(ctx, znakiWizyt, gabinet.wizyta);
    return wynik;
  }

  /** Wiersz „Usuniętych wpisów” z dostepPrzywrocenia: „Przywróć”, powód, dla którego się nie da, albo droga przez DocPro. Unieważnienia się nie cofa. */
  function wierszUsunietego(ctx, x, zBledem) {
    var p = dostepPrzywrocenia(ctx, x.wpisy), opis = el('span', { text: x.opis + ' — ' + x.kiedy }), ids = x.wpisy.map(function (y) { return y.entryId; }), idPowodu = 'vdoOdmowa-' + ids[0];
    if (x.wpisy[0].uniewaznienie) return el('li', { class: 'vdo-item vdo-item-deleted' }, [opis]);
    if (!p.ok && !p.docpro) {
      var bezWizyty = !p.zdarzenie && !odmowaPrzywrocenia(ctx.stan, x.wpisy[0]);
      if (bezWizyty) return el('li', { class: 'vdo-item vdo-item-deleted' }, [opis, el('span', { class: 'vdo-dop', text: p.powod })]);
      return el('li', { class: 'vdo-item vdo-item-copy' }, [
        el('div', { class: 'vdo-item-head' }, [opis, el('button', { type: 'button', class: 'vdo-btn', text: 'Przywróć', disabled: true, 'aria-describedby': idPowodu })]),
        el('p', { id: idPowodu, class: 'vdo-dop', text: p.powod })
      ]);
    }
    return el('li', { class: 'vdo-item vdo-item-deleted' }, [opis, p.docpro
      ? el('button', { type: 'button', class: 'vdo-btn vdo-btn-docpro', text: 'Dodaj ponownie w DocPro →', title: wDocPro(ctx, x.wpisy[0]).replace('poprawiasz go', 'dodajesz go ponownie'), onclick: function () { if (aktualny(ctx)) doDocPro(ctx, 'ponownie', x.wpisy[0]); } })
      : el('button', { type: 'button', class: 'vdo-btn vdo-akcja', text: 'Przywróć', 'aria-label': 'Przywróć: ' + x.opis, onclick: function () { zBledem(przywroc(ctx, ids)); } })]);
  }

  function sekcja(opcje) {
    var o = opcje || {};
    if (!Dz() || !o.stan || !o.patientId) return null;
    var ctx = { patientId: o.patientId, stan: o.stan, urodzenieISO: o.urodzenieISO || '', nazwa: o.nazwa || '', migawka: o.migawka || [], onZmiana: o.onZmiana, homeContext: o.homeContext == null ? null : o.homeContext, captureNavigation: o.captureNavigation,
      prezentacja: o.prezentacja === 'gabinet' ? 'gabinet' : 'okno', captureVisitBinding: o.captureVisitBinding, najnowsza: o.najnowsza };
    // Raz na rysunek; kliknięcie i zapis sprawdzają od nowa. Podczas zapisu wizyty przyciski zostają — kliknięcie każe poczekać.
    var gabinet = dostep(ctx, {});
    var stan = o.stan;
    var widoczne = stan.wpisy.filter(function (x) { return x.punkt; });
    var usuniete = stan.wpisy.filter(function (x) { return x.stan === 'usuniety'; });
    if (!widoczne.length && !usuniete.length) return null;
    // P-KARTA-LECZENIE, etap 2: układ „karta” (opis wyżej, przy wejściu modułu).
    var karta = o.uklad === 'karta';
    if (Wi()) wyjasnijPrzywrocenie(ctx);

    // W karcie bez role="status": Karta po zapisie rysuje się kilka razy, a komunikat ogłasza raz jej sekcja leczenia (sayLists).
    var msg = el('div', karta ? { class: 'vdo-msg', 'data-po-dzialaniu': '', hidden: true } : { class: 'vdo-msg', role: 'status', 'aria-live': 'polite', hidden: true });
    // W karcie przycisk „+ Kontynuacja” stoi w nagłówku karty, widoczny w każdym widoku — jego wyjaśnienie (brak
    // aktywnego cyklu) idzie do komunikatu oddanego razem z przyciskiem, a nie do komunikatu sekcji ukrytej w „Wpisach”.
    var msgDodaj = karta ? el('div', { class: 'vdo-msg', role: 'status', 'aria-live': 'polite', hidden: true }) : msg;
    ctx.navigationError = function (message) { if (aktualny(ctx) && msgDodaj.isConnected) komunikat(msgDodaj, 'err', message); };
    ctx.msg = msg;
    ctx.msgDodaj = msgDodaj;
    function zBledem(p) {
      return Promise.resolve(p).catch(function (e) { pokazBlad(ctx, (e && e.message) || 'Nie zapisano zmiany.'); });
    }
    var ostrzezenie = el('div', { class: 'vdo-msg', role: 'status' }), napisane = { msg: '' };
    ostrzezenie.hidden = true;
    function wpisz(wezel, klucz, rodzaj, tekst) {
      if (napisane[klucz] === rodzaj + tekst) return; // ten sam tekst: czytnik ekranu nie powtarza
      napisane[klucz] = rodzaj + tekst;
      komunikat(wezel, rodzaj, tekst);
    }
    var pasekCofnij = null;
    function pokazKomunikat() {
      var k = Wi() ? Wi().komunikat(ctx.patientId) : null;
      wpisz(msg, 'msg', k ? k.rodzaj : '', k ? k.tekst : '');
      if (k && k.zamiastLinii) msg.setAttribute('data-zamiast-linii', ''); else msg.removeAttribute('data-zamiast-linii');
      if (pasekCofnij) pasekCofnij.hidden = !!(k && k.zamiastLinii);
    }
    function pokazOstrzezenie() {
      var tekst = Wi() ? Wi().ostrzezeniePomiaru(ctx, stan) : '';
      if (tekst === null) return; // trwa zapis albo wczytywanie: zostaje dotychczasowe
      wpisz(ostrzezenie, 'ostrzezenie', 'warn', tekst);
      if (!tekst) return;
      ostrzezenie.className = 'vdo-msg vdo-msg-warn vdo-zewn';
      // Przycisk ten sam co w otwartym wierszu: zwinięty wiersz go nie pokazuje.
      var x = Wi().wpisZInnymPomiarem(ctx, stan);
      if (!x || Dz().tylkoDoOdczytu(x) || ostrzezenie.querySelector('button')) return;
      var a = dostepWiersza(ctx, x);
      if (!a.popraw && !a.drugi) return;
      ostrzezenie.appendChild(el('div', { class: 'vdo-msg-actions' }, [a.popraw ? guzikPopraw(ctx, x) : guzikDocPro(ctx, x)]));
    }
    var widziana = function (d) { return d.ok ? 'wizyta ' + d.wizyta.visitId : d.blokada; }, przyRysunku = widziana(gabinet);
    function zmianaWizyty() {
      var d = dostep(ctx, {});
      pokazKomunikat();
      pokazOstrzezenie();
      if (przyciskiE5) ctx.odswiezPrzyciski();
      ctx.odswiezWiersze();
      return d.blokada !== 'zajeta' && widziana(d) !== przyRysunku;
    }
    ctx.pokazKomunikat = pokazKomunikat;
    narysowana = ctx;
    pokazKomunikat();
    pokazOstrzezenie();
    // Przyciski na czas „Usuń”, „Cofnij” i „Przywróć”. Nieaktywny gubi fokus; po nieudanym zapisie wraca.
    var wylaczone = [], zFokusem = null, wezelSekcji = null;
    ctx.zablokuj = function (tak) {
      if (!tak) {
        wylaczone.forEach(function (b) { b.disabled = false; });
        if (zFokusem && zFokusem.isConnected && (!doc().activeElement || doc().activeElement === doc().body)) { try { zFokusem.focus({ preventScroll: true }); } catch (_e) { /* brak fokusu */ } }
        wylaczone = []; zFokusem = null;
        return;
      }
      if (!wezelSekcji || wylaczone.length) return;
      wylaczone = (przyciskiE5 ? Array.prototype.slice.call(przyciskiE5.wezel.querySelectorAll('button')) : [dodaj]).concat(guzikiPaska(), Array.prototype.slice.call(wezelSekcji.querySelectorAll('.vdo-row-actions button, .vdo-list-deleted button, .vdo-cofnij button, .vdo-msg-actions button'))).filter(function (b) { return !b.disabled; });
      zFokusem = wylaczone.filter(function (b) { return b === doc().activeElement; })[0] || null;
      wylaczone.forEach(function (b) { b.disabled = true; });
    };
    var przyciskiE5 = null, porzadek = karta ? pasekPorzadku(ctx) : null; // przy dwóch wersjach wpisu go nie ma: najpierw wybór wersji
    function guzikiPaska() { return porzadek ? Array.prototype.slice.call(porzadek.wezel.querySelectorAll('button')) : []; }
    ctx.odswiezPrzyciski = function () {
      przyciskiE5.odswiez();
      if (!wylaczone.length) return;
      // Przyciski powstały od nowa w trakcie zapisu: też czekają na jego koniec.
      przyciskiE5.wezel.querySelectorAll('button').forEach(function (b) { if (!b.disabled) { b.disabled = true; wylaczone.push(b); } });
    };
    // Rząd przycisków w wierszach, „Usunięte wpisy” i pasek „Cofnij” zależą od otwartej wizyty. Karta rysuje się przed pierwszym odczytem
    // zapisanych wizyt; po nim zmieniają się same przyciski, więc otwarty wiersz i fokus zostają.
    var kluczDostepu = function () { return [wizytaZdarzen(ctx), zdarzeniaWKarcie() && Wi().dostepZdarzen(ctx).blokada, dostep(ctx, {}).blokada].map(function (x) { return x === 'zajeta' ? null : x; }).join('|'); };
    var narysowanyDostep = null, doOdswiezenia = [];
    ctx.odswiezWiersze = function (zawsze) {
      var klucz = kluczDostepu();
      if (!wezelSekcji || (klucz === narysowanyDostep && !zawsze)) return;
      narysowanyDostep = klucz;
      doOdswiezenia.forEach(function (rysuj) { rysuj(); });
      if (wylaczone.length || trwaZapis(ctx) || trwaZdarzenie(ctx)) guzikiPaska().concat(Array.prototype.slice.call(wezelSekcji.querySelectorAll('.vdo-akcje button, .vdo-list-deleted button, .vdo-cofnij button'))).forEach(function (b) { if (!b.disabled) { b.disabled = true; wylaczone.push(b); } });
    };
    if (Wi() && ctx.prezentacja === 'gabinet') Wi().naOdczyt(ctx.patientId, 'wiersze', function () { ctx.odswiezWiersze(); });
    var gotowaSekcja = function (wezel) {
      wezelSekcji = wezel;
      narysowanyDostep = kluczDostepu();
      if (trwaZapis(ctx) || trwaZdarzenie(ctx)) ctx.zablokuj(true);
      return zeStanem(wezel, stan, zmianaWizyty);
    };

    var aktywny = aktywnyCykl(stan);
    var dodaj = el('button', { type: 'button', class: 'vdo-btn vdo-btn-add vdo-add', 'aria-describedby': aktywny ? null : 'vdoAddWhy' }, [
      el('span', { 'aria-hidden': 'true', text: '+\u00a0' }), 'Kontynuacja'
    ]);
    if (!aktywny) dodaj.setAttribute('aria-disabled', 'true');
    dodaj.addEventListener('click', function () {
      if (!aktualny(ctx)) return;
      if (!aktywnyCykl(ctx.stan)) {
        komunikat(msgDodaj, 'warn', 'Brak aktywnego cyklu leczenia — nowy cykl zaczyna się od Włączenia, które dodajesz w DocPro przy wizycie („Włączenie w DocPro →”).');
        return;
      }
      formularz(ctx);
    });

    var tabela = tabelaWpisow(ctx, o, widoczne, gabinet);
    var wiersze = tabela.wpisy, lista = tabela.wezel;
    doOdswiezenia = doOdswiezenia.concat(tabela.odswiez, porzadek ? porzadek.odswiez : []);
    var wWizycie = tabela.zablokowane ? el('p', { class: 'vdo-hint', text: TYLKO_W_WIZYCIE.popraw[gabinet.blokada] }) : null;

    var dolne = [];
    var dawne = null;
    if (stan.wpisy.some(function (x) { return x.stan === 'migawka' || (x.wersje && x.wersje.some(function (v) { return v.op === 'migracja'; })); })) {
      dawne = el('p', { class: 'vdo-hint', text: 'Wpisy z dawnych wizyt przeniesione ze źródłem „gabinet”.' });
      if (!karta) dolne.push(dawne);
    }
    function zwijana(nazwa, liczba, rozwiniete) {
      var otwarte = !!rozwiniete[o.patientId];
      var przycisk = el('button', { type: 'button', class: 'vdo-more', 'aria-expanded': otwarte ? 'true' : 'false', text: nazwa + ' (' + liczba + ') ' + (otwarte ? '▴' : '▾') });
      przycisk.addEventListener('click', function () {
        if (!aktualny(ctx)) return;
        rozwiniete[o.patientId] = !rozwiniete[o.patientId];
        if (typeof o.onRysuj === 'function') o.onRysuj(); else if (typeof o.onZmiana === 'function') o.onZmiana();
      });
      dolne.push(przycisk);
      return otwarte;
    }
    if (usuniete.length) {
      if (zwijana('Usunięte wpisy', wierszeUsunietych(stan, wizytaZdarzen(ctx)).length, usunieteRozwiniete)) {
        var kosz = el('ul', { class: 'vdo-list vdo-list-deleted' }), rysujKosz = function () {
          wyczysc(kosz);
          wierszeUsunietych(stan, wizytaZdarzen(ctx)).forEach(function (x) { kosz.appendChild(wierszUsunietego(ctx, x, zBledem)); });
        };
        rysujKosz();
        doOdswiezenia.push(rysujKosz);
        dolne.push(kosz);
      }
    }
    var powtorki = polaczonePowtorki(wiersze);
    if (powtorki.length && zwijana('Połączone powtórki', powtorki.length, powtorkiRozwiniete)) {
      dolne.push(el('ul', { class: 'vdo-list vdo-list-copies' }, powtorki));
    }

    // Pasek „Usunięto … . [Cofnij]”: dopóki wpisy są usunięte, reguły przyjmą ich powrót, a dla zdarzeń trwa ta sama wizyta. Potem
    // powód stoi przy wpisie w „Usuniętych”.
    var cofnij = pasekCofnij = el('div', { class: 'vdo-cofnij', role: 'status' }), rysujCofnij = function () {
      var u = ostatnieUsuniecie[o.patientId], wpisy = u ? u.wpisy.map(function (id) { return Dz().wpisPoId(stan, id); }) : [];
      wyczysc(cofnij);
      cofnij.classList.remove('vdo-msg', 'vdo-msg-info');
      if (u && wpisy.some(function (x) { return !x || x.stan !== 'usuniety' || x.uniewaznienie; })) u = null;
      var p = u && (!u.visitId || u.visitId === wizytaZdarzen(ctx)) ? dostepPrzywrocenia(ctx, wpisy) : null;
      if (!p || !p.ok) return;
      ['vdo-msg', 'vdo-msg-info'].forEach(function (k) { cofnij.classList.add(k); });
      cofnij.appendChild(el('span', { class: 'vdo-msg-t', text: u.zdanie }));
      cofnij.appendChild(el('button', { type: 'button', class: 'vdo-btn vdo-akcja', text: 'Cofnij', onclick: function () { zBledem(przywroc(ctx, u.wpisy)); } }));
    };
    rysujCofnij();
    doOdswiezenia.push(rysujCofnij);
    ctx.guzikCofnij = function () { var b = cofnij.querySelector('button'); return b && !cofnij.hidden ? b : null; };
    pokazKomunikat();

    // W karcie — pasek pod jej nagłówkiem (makieta K1), po jednym zdaniu z przyciskiem na wpis; bez karty — komunikat nad listą.
    var pasek = karta && stan.konflikty.length
      ? el('div', { class: 'vdo-msg vdo-msg-err vdo-zewn vdo-wersje', role: 'status' }, wiersze.filter(function (x) { return x.stan === 'konflikt'; }).map(function (x) {
        return el('div', { class: 'vdo-wersje-wpis' }, [
          el('p', { text: zdanieOWersjach(x) + dopisekOdniesienia(tabela.cykle, x.punkt) }),
          wyborWersji(ctx, x, 'Wybierz wersję wpisu ' + zDnia(x.punkt.dateISO))
        ]);
      }))
      : null;
    var konflikty = !karta && stan.konflikty.length
      ? el('div', { class: 'vdo-msg vdo-msg-err', role: 'status' }, [
        el('span', { class: 'vdo-msg-t', text: stan.konflikty.length === 1
          ? 'Jeden wpis ma dwie wersje — wybierz prawidłową (przycisk „Wybierz wersję” przy wpisie).'
          : stan.konflikty.length + (/(^|[^1])[2-4]$/.test(stan.konflikty.length) ? ' wpisy mają' : ' wpisów ma') + ' po dwie wersje — wybierz prawidłowe.' })
      ])
      : null;

    var wstep = el('p', { class: 'vdo-intro', text: 'Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany. Wpis z masą od pacjenta nie tworzy wizyty i nie zmienia jej pomiarów.' });
    var akcje = el('div', { class: 'vdo-head-actions' + (karta ? ' vdo-zewn' : '') }, [
      el('div', { class: 'vdo-head-buttons' }, [
        dodaj,
        aktywny ? null : el('button', { type: 'button', class: 'vdo-btn vdo-btn-docpro', text: 'Włączenie w DocPro →', onclick: function () { if (aktualny(ctx)) doDocPro(ctx, 'wlaczenie', null); } })
      ]),
      aktywny ? null : el('span', { id: 'vdoAddWhy', class: 'vdo-hint', text: 'Brak aktywnego cyklu — nowy cykl zaczyna się od Włączenia przy wizycie.' })
    ]);
    if (zdarzeniaWKarcie()) {
      przyciskiE5 = przyciskiZdarzen(ctx, dodaj, karta);
      akcje = przyciskiE5.wezel;
    }
    var podpowiedz = el('p', { class: 'vdo-hint', text: 'Włączenie, Zakończenie i zmianę leku dodajesz w Gabinecie, w otwartej wizycie: „+\u00a0Włączenie” albo „Więcej”. Każdy wpis poprawisz i usuniesz po dotknięciu jego wiersza.' });

    if (karta) {
      if (o.wyjscie && typeof o.wyjscie === 'object') {
        o.wyjscie.akcje = akcje;
        o.wyjscie.komunikat = msgDodaj;
        o.wyjscie.liczba = widoczne.length;
        o.wyjscie.pasek = pasek || (porzadek ? porzadek.wezel : null);
        o.wyjscie.porzadek = porzadek ? { wpisy: porzadek.wpisy } : null;
      }
      return gotowaSekcja(el('section', { class: 'vdo vdo-karta', 'aria-label': 'Wpisy leczenia' }, [
        jakDziala(o.patientId, [wstep, podpowiedz, wWizycie, dawne]),
        cofnij,
        msg,
        ostrzezenie,
        lista
      ].concat(dolne)));
    }
    if (!widoczne.length) { // usunięto jedyny wpis (§ 5): „Cofnij” zaraz pod nagłówkiem, objaśnienia zwinięte
      return gotowaSekcja(el('section', { class: 'vdo vdo-pusta', 'aria-labelledby': 'vdoTytul-' + o.patientId }, [
        // W Gabinecie tuż wyżej stoi „Leczenie otyłości”, więc ten tytuł jest tylko dla czytnika ekranu.
        el('h3', { id: 'vdoTytul-' + o.patientId, class: 'vdo-title' + (ctx.prezentacja === 'gabinet' ? ' vdo-sr' : ''), text: 'Wpisy leczenia' }),
        cofnij,
        msg,
        akcje,
        jakDziala(o.patientId, [wstep, podpowiedz, dawne])
      ].concat(dolne.filter(function (x) { return x !== dawne; }))));
    }
    return gotowaSekcja(el('section', { class: 'vdo', 'aria-labelledby': 'vdoTytul-' + o.patientId }, [
      el('div', { class: 'vdo-head' }, [
        el('div', {}, [
          el('h3', { id: 'vdoTytul-' + o.patientId, class: 'vdo-title', text: 'Wpisy leczenia' }),
          wstep
        ]),
        akcje
      ]),
      podpowiedz,
      konflikty,
      cofnij,
      msg,
      ostrzezenie,
      wWizycie,
      lista
    ].concat(dolne)));
  }

  // P-KARTA-LECZENIE, etap 2: objaśnienia sekcji w karcie — pod łączem rozwijanym (stan per pacjent, jak „Pokaż
  // wszystkie”, więc przebudowa karty po zapisie wpisu go nie zwija).
  function jakDziala(patientId, akapity) {
    var id = 'vdoJak-' + patientId;
    var otwarte = !!jakRozwiniete[patientId];
    var tresc = el('div', { id: id, class: 'vdo-jak-tresc' }, akapity);
    tresc.hidden = !otwarte;
    var przycisk = el('button', { type: 'button', class: 'vdo-jak', 'aria-expanded': otwarte ? 'true' : 'false', 'aria-controls': id }, [
      'Jak działa dziennik leczenia',
      el('span', { class: 'vdo-jak-chev', 'aria-hidden': 'true', text: '⌄' })
    ]);
    przycisk.addEventListener('click', function () {
      var teraz = tresc.hidden;
      tresc.hidden = !teraz;
      jakRozwiniete[patientId] = teraz;
      przycisk.setAttribute('aria-expanded', teraz ? 'true' : 'false');
    });
    return el('div', { class: 'vdo-jak-blok' }, [przycisk, tresc]);
  }

  w.VildaDziennikOtylosciUI = Object.freeze({
    VERSION: VERSION,
    sekcja: sekcja,
    leczenie: leczenie,
    poZmianieWizyty: poZmianieWizyty,
    wlaczenieWDocPro: wlaczenieWDocPro,
    zdarzenie: zdarzenie,
    wlaczenie: wlaczenie,
    powodWlaczenia: powodWlaczenia,
    _internal: Object.freeze({ odmowaZdarzenia: odmowaZdarzenia, przebiegLeczenia: przebiegLeczenia, zmianaKg: zmianaKg, poprzedniaMasa: poprzedniaMasa, podpowiedzOkna: podpowiedzOkna, zapiszWpis: zapiszWpis, aktywnyCykl: aktywnyCykl, celSkoku: celSkoku, powodKrotki: powodKrotki,
      odmowaPoprawki: odmowaPoprawki, skutekUsuniecia: skutekUsuniecia, wierszeUsunietych: wierszeUsunietych, dostepWiersza: dostepWiersza, przywroc: przywroc })
  });
}(typeof window !== 'undefined' ? window : this));

/*
 * „Poprzednie pomiary” na stronie głównej (window.VildaAdvDziennik) — pomiary z dziennika leczenia w „Poprzednich pomiarach” karty
 * „Zaawansowane obliczenia wzrostowe” (strona główna). P-OTYLOSC-STRONA, temat D projektu
 * „Leczenie otyłości — wpisy poza wizytą”; makieta zaakceptowana przez właściciela 2026-11-20:
 * pomiary od pacjenta oznaczone w istniejącej liście, bez osobnej tabeli.
 *
 * CO ROBI
 *   • Bierze pomiary z dziennika leczenia pacjenta wczytanego na stronie
 *     (VildaDziennikOtylosci.pomiaryStrony — wizyta wygrywa w tym samym miesiącu życia, jak w Karcie
 *     pacjenta) i wstawia je między wiersze #advMeasurements jako bloki TYLKO DO ODCZYTU, w kolejności
 *     wieku, z odznaką „pomiar od pacjenta” (wpis z gabinetu poza wizytą — „wpis leczenia z gabinetu”).
 *   • Blok ma ten sam układ co wiersz (Wiek (lata), Wiek (miesiące), Wzrost / Waga, Wiek kostny),
 *     ale wartości są tekstem, nie polami <input>, i nie ma przycisku usuwania. Wpis poprawia się
 *     w Karcie pacjenta („Wpisy leczenia”).
 *   • Odtworzenie dawnej wizyty (w liście jest późniejszy wiersz) nie pokazuje wpisów po jej wieku.
 *   • Po zmianie dziennika (wczytanie pacjenta, zapis wpisu, synchronizacja) bloki rysują się od nowa,
 *     a karta zaawansowana liczy analizę trajektorii z nowymi pomiarami (gdy jest na ekranie).
 *
 * CZEGO NIE ROBI
 *   • Blok NIE jest .measure-row: collectAdvancedMeasurements(), obliczenia wierszy, autozapis
 *     (vilda_persist_runtime.js) i zapis wizyty go nie widzą. Moduł nie zmienia żadnego wiersza ani pola.
 *   • Nagłówek („6 pomiarów”, „3 od pacjenta”) i zwijanie listy prowadzi vilda_adv_history_collapse.js —
 *     liczy bloki, ale ich nie tworzy; zwinięta lista chowa je regułą CSS kontenera.
 *
 * BEZPIECZNIKI
 *   • Brak #advMeasurements z nagłówkiem #advHistoryToggle (inna strona, DocPro) albo modułu dziennika —
 *     moduł nic nie robi. Kod stoi w tym pliku, a nie w osobnym: nowy plik przekroczyłby budżet instalacji SW.
 *   • Przebudowa tylko przy zmianie treści albo kolejności (podpis), bo obserwator listy reaguje także
 *     na wstawienie bloku — bez podpisu byłaby pętla.
 */
(function (w) {
  'use strict';
  if (!w || !w.document) return;
  if (w.VildaAdvDziennik && w.VildaAdvDziennik.__init) return;

  var doc = w.document;
  var KLASA = 'adv-dz-row';
  var NBSP = '\u00a0';
  var podpis = '';

  function zglos(krok, blad) {
    try {
      if (typeof w.vildaLogSwallowedCatch === 'function') w.vildaLogSwallowedCatch('vilda_cykle_leczenia.js#adv-dziennik', blad, { step: krok });
    } catch (e) { /* logowanie nie może wywrócić karty */ }
  }

  function el(id) { return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null; }
  function tekst(v) { return v == null ? '' : String(v).trim(); }
  function liczba(v) {
    var n = parseFloat(tekst(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  }
  function liczbaPl(v) { return String(v).replace('.', ','); }

  // ---------------------------------------------------------------------------------------
  // Czyste funkcje — testowane jednostkowo przez __internals.
  // ---------------------------------------------------------------------------------------

  /** Wiek wiersza w pełnych miesiącach (jak collectAdvancedMeasurements: round(lata·12 + mies.)); bez wieku — null. */
  function wiekMies(lata, miesiace) {
    var y = liczba(lata), m = liczba(miesiace);
    if (y == null && m == null) return null;
    return Math.round((y || 0) * 12 + (m || 0));
  }

  /** „13 l. 7 mies.”, „13 l.” — jak podsumowanie listy (twarde spacje przed jednostką). */
  function wiekOpis(am) {
    var y = Math.floor(am / 12), m = am % 12;
    return y + NBSP + 'l.' + (m ? ' ' + m + NBSP + 'mies.' : '');
  }

  function odPacjenta(p) {
    return !!p && (p.zrodloMasy === 'pacjent' || p.zrodloWzrostu === 'pacjent');
  }

  /**
   * Gdzie wstawić blok o wieku `am` między wiersze o wiekach `wieki` (null — wiersz w toku): indeks
   * pierwszego wiersza starszego niż blok, a gdy takiego nie ma — -1 (po ostatnim wypełnionym wierszu).
   */
  function miejsceBloku(wieki, am) {
    for (var i = 0; i < wieki.length; i++) if (wieki[i] != null && wieki[i] > am) return i;
    return -1;
  }

  /**
   * Pomiary z dziennika do pokazania: `wiersze` — [{ ageMonths, weight }] wypełnionych wierszy, `biezacy` —
   * pomiar formularza { ageMonths, weight, dateISO } albo null. Gdy jest wiersz późniejszy niż bieżący pomiar
   * (odtworzenie dawnej wizyty), bez wpisów po wieku bieżącego.
   */
  function pomiaryDoListy(D, wiersze, biezacy) {
    if (!D || typeof D.pomiaryStrony !== 'function') return [];
    var os = wiersze.slice();
    var pozniej = !!biezacy && wiersze.some(function (x) { return x.ageMonths > biezacy.ageMonths; });
    if (biezacy) os.push(biezacy);
    var lista = D.pomiaryStrony(os, { doWiekuMies: pozniej ? biezacy.ageMonths : null });
    return Array.isArray(lista) ? lista : [];
  }

  // ---------------------------------------------------------------------------------------
  // DOM.
  // ---------------------------------------------------------------------------------------

  function wiersze(lista) {
    return Array.prototype.filter.call(lista.children || [], function (n) {
      return n && n.classList && n.classList.contains('measure-row');
    });
  }

  function poleWiersza(r, sel) {
    var p = r.querySelector(sel);
    return p ? tekst(p.value) : '';
  }

  function wiekWiersza(r) {
    var maWartosc = poleWiersza(r, '.adv-height') !== '' || poleWiersza(r, '.adv-weight') !== '' || poleWiersza(r, '.adv-bone-age') !== '';
    return maWartosc ? wiekMies(poleWiersza(r, '.adv-age-years'), poleWiersza(r, '.adv-age-months')) : null;
  }

  function biezacyPomiar() {
    var am = wiekMies(el('age') && el('age').value, el('ageMonths') && el('ageMonths').value);
    if (am == null) return null;
    var dob = w.VildaDobAge;
    return { ageMonths: am, weight: liczba(el('weight') && el('weight').value),
      dateISO: dob && typeof dob.readMeasuredAtISO === 'function' ? dob.readMeasuredAtISO() : null };
  }

  function pole(etykieta, wartosc) {
    var box = doc.createElement('span');
    box.className = 'adv-dz-field';
    var nazwa = doc.createElement('span');
    nazwa.className = 'adv-dz-label';
    nazwa.textContent = etykieta;
    var v = doc.createElement('span');
    v.className = 'adv-dz-value';
    v.textContent = wartosc;
    box.appendChild(nazwa);
    box.appendChild(v);
    return box;
  }

  function blok(p) {
    var D = w.VildaDziennikOtylosci;
    var pac = odPacjenta(p);
    var am = Math.round(p.ageMonths);
    var data = p.dateISO && D && typeof D.dataPL === 'function' ? D.dataPL(p.dateISO) : '';
    var b = doc.createElement('div');
    b.className = KLASA;
    b.setAttribute('role', 'group');
    b.setAttribute('data-origin', pac ? 'pacjent' : 'gabinet');
    b.setAttribute('data-age-months', String(am));
    if (p.dateISO) b.setAttribute('data-date', p.dateISO);
    b.setAttribute('aria-label', (pac ? 'Pomiar od pacjenta' : 'Wpis leczenia z gabinetu') + ', wiek ' + wiekOpis(am).replace(/\u00a0/g, ' ')
      + (data ? ', ' + data : '') + ' — tylko do odczytu, poprawiasz w Karcie pacjenta.');
    b.title = (pac ? 'Pomiar od pacjenta' : 'Wpis z gabinetu') + ' z „Wpisów leczenia”' + (data ? ' · ' + data : '') + ' · poprawiasz w Karcie pacjenta';
    var sep = doc.createElement('div');
    sep.className = 'measure-row-sep adv-dz-sep';
    var odznaka = doc.createElement('span');
    odznaka.className = 'adv-dz-badge';
    odznaka.textContent = pac ? 'pomiar od pacjenta' : 'wpis leczenia z gabinetu';
    var gora = doc.createElement('div');
    gora.className = 'measure-row-top adv-dz-top';
    gora.appendChild(pole('Wiek (lata):', String(Math.floor(am / 12))));
    gora.appendChild(pole('Wiek (miesiące):', String(am % 12)));
    gora.appendChild(pole('Wzrost (cm):', Number(p.height) > 0 ? liczbaPl(p.height) : '—'));
    var dol = doc.createElement('div');
    dol.className = 'measure-row-bot adv-dz-bot';
    dol.appendChild(pole('Waga (kg):', Number(p.weight) > 0 ? liczbaPl(p.weight) : '—'));
    dol.appendChild(pole('Wiek kostny (lata):', ''));
    b.appendChild(sep);
    b.appendChild(odznaka);
    b.appendChild(gora);
    b.appendChild(dol);
    return b;
  }

  function rysuj() {
    var lista = el('advMeasurements');
    if (!lista) return;
    try {
      var ws = wiersze(lista);
      var wieki = ws.map(wiekWiersza);
      var pelne = [];
      ws.forEach(function (r, i) {
        if (wieki[i] != null) pelne.push({ ageMonths: wieki[i], weight: liczba(poleWiersza(r, '.adv-weight')) });
      });
      var pomiary = pomiaryDoListy(w.VildaDziennikOtylosci, pelne, biezacyPomiar());
      var nowy = JSON.stringify([wieki, pomiary.map(function (p) {
        return [p.ageMonths, p.weight, p.height, p.zrodloMasy, p.zrodloWzrostu, p.dateISO];
      })]);
      var obecne = Array.prototype.filter.call(lista.children || [], function (n) {
        return n && n.classList && n.classList.contains(KLASA);
      });
      if (nowy === podpis && obecne.length === pomiary.length) return;
      podpis = nowy;
      obecne.forEach(function (n) { lista.removeChild(n); });
      var ostatni = null;
      ws.forEach(function (r, i) { if (wieki[i] != null) ostatni = r; });
      pomiary.forEach(function (p) {
        var b = blok(p);
        var i = miejsceBloku(wieki, p.ageMonths);
        if (i >= 0) {
          lista.insertBefore(b, ws[i]);
        } else if (ostatni) {
          var po = ostatni;
          while (po.nextSibling && po.nextSibling.classList && po.nextSibling.classList.contains(KLASA)) po = po.nextSibling;
          lista.insertBefore(b, po.nextSibling);
        } else {
          lista.appendChild(b);
        }
      });
      var C = w.VildaAdvHistoryCollapse;
      if (C && typeof C.odswiez === 'function') C.odswiez();
    } catch (blad) {
      zglos('rysuj', blad);
    }
  }

  var zaplanowane = false;
  function zaplanuj() {
    if (zaplanowane) return;
    zaplanowane = true;
    var uruchom = function () { zaplanowane = false; rysuj(); };
    if (typeof w.requestAnimationFrame === 'function') w.requestAnimationFrame(uruchom);
    else w.setTimeout(uruchom, 0);
  }

  function poZmianieDziennika(ev) {
    if (!(ev && ev.detail && ev.detail.source === 'obesity-dziennik')) return;
    podpis = '';
    rysuj();
    try {
      var forma = el('advancedGrowthForm');
      if (forma && forma.offsetParent !== null && typeof w.calculateGrowthAdvanced === 'function') w.calculateGrowthAdvanced();
    } catch (blad) {
      zglos('przeliczenie', blad);
    }
  }

  function start() {
    var lista = el('advMeasurements');
    // Tylko lista ze zwijanym nagłówkiem (strona główna); DocPro ma własną kartę i monitor.
    if (!lista || !el('advHistoryToggle')) return;
    if (typeof w.MutationObserver === 'function') {
      new w.MutationObserver(function (zmiany) {
        // Własne bloki pomijamy; wiersz dodany albo usunięty — rysunek od nowa.
        var wiersz = zmiany.some(function (z) {
          return Array.prototype.some.call(z.addedNodes || [], function (n) { return n.nodeType === 1 && !(n.classList && n.classList.contains(KLASA)); })
            || Array.prototype.some.call(z.removedNodes || [], function (n) { return n.nodeType === 1 && !(n.classList && n.classList.contains(KLASA)); });
        });
        // Od razu (mikrozadanie obserwatora), nie w następnej klatce: przebudowa wierszy nie zostawia listy bez bloków.
        if (wiersz) rysuj();
      }).observe(lista, { childList: true });
    }
    ['input', 'change'].forEach(function (typ) { doc.addEventListener(typ, zaplanuj, { capture: true, passive: true }); });
    ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored', 'vilda:json-imported', 'vilda:sync-merged'].forEach(function (n) {
      doc.addEventListener(n, zaplanuj);
    });
    doc.addEventListener('vilda:therapy-points-changed', poZmianieDziennika);
    if (typeof w.addEventListener === 'function') w.addEventListener('vilda:user-state-cleared', function () { podpis = ''; zaplanuj(); });
    zaplanuj();
  }

  w.VildaAdvDziennik = Object.freeze({
    __init: true,
    odswiez: function () { podpis = ''; rysuj(); },
    __internals: Object.freeze({ wiekMies: wiekMies, wiekOpis: wiekOpis, odPacjenta: odPacjenta, miejsceBloku: miejsceBloku, pomiaryDoListy: pomiaryDoListy })
  });

  if (doc.readyState === 'loading' && typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})(typeof window !== 'undefined' ? window : this);
