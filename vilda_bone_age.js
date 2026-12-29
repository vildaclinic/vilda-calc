/* Wiek kostny należy do badania, nie do każdego kolejnego pomiaru wzrostu.
 * current oznacza badanie bieżącej wizyty; last jest wcześniejszym wynikiem
 * dostępnym dla obliczeń. Ich wiek oznaczenia nie zmienia się przy zapisie.
 * Dawne scalare zachowujemy jako legacy, bez zgadywania daty badania.
 */
(function (w) {
  'use strict';

  var state = null;
  var fieldSnapshot = '';
  var applying = false;
  var sequence = 0;
  // Konteksty, które ten formularz sam wydał po ostatnim wczytaniu. Tylko dane z takim kontekstem opisują otwarty formularz.
  var formContexts = new WeakSet();
  // Wiersze (po wyczyszczeniu także punkty GH) poprzedniego pacjenta: do końca przebudowy formularza stoją jeszcze na stronie.
  var oldRows = null;
  var oldPoints = null;
  // Każdy ręczny wiersz historii widziany od wczytania: { study, first, isLast }. isLast ma ten, z którego pochodzi state.last.
  var rowStudies = new WeakMap();

  function number(value) {
    if (value == null || String(value).trim() === '') return null;
    var n = Number(String(value).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  function years(value) {
    var n = number(value);
    return n !== null && n > 0 && n <= 20 ? n : null;
  }

  function age(value) {
    var n = number(value);
    return n !== null && n >= 0 ? Math.round(n) : null;
  }

  function field(id) {
    return w.document && w.document.getElementById ? w.document.getElementById(id) : null;
  }

  function freeMode() {
    return w.VildaGrowthMode?.free?.() === true;
  }

  function active(entry) {
    return !!entry && typeof entry === 'object' && !entry.deletedAtISO && !entry.invalidatedAtISO && !entry.voidedAtISO;
  }

  function pointAge(point) {
    var y = number(point.ageYears);
    var m = number(point.ageMonths);
    return y === null && m === null ? null : age((y || 0) * 12 + (m || 0));
  }

  function currentAge() {
    var y = field('age');
    var m = field('ageMonths');
    var a = number(y && y.value);
    var b = number(m && m.value);
    if (a === null && b === null) return null;
    try {
      if (typeof w.getAgeDecimal === 'function') {
        var exact = number(w.getAgeDecimal());
        if (exact !== null && exact >= 0) return age(exact * 12);
      }
    } catch (_) { /* Fields remain available without the age adapter. */ }
    return age((a || 0) * 12 + (b || 0));
  }

  function payloadAge(payload) {
    var user = payload && payload.user || {};
    var y = number(user.age);
    var m = number(user.ageMonths);
    return y === null && m === null ? null : age((y || 0) * 12 + (m || 0));
  }

  function observation(value) {
    if (!value || typeof value !== 'object') return null;
    var ba = years(value.years);
    if (ba === null) return null;
    var out = {
      years: ba,
      atAgeMonths: age(value.atAgeMonths),
      dateISO: typeof value.dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.dateISO) ? value.dateISO : null,
      source: value.source === 'legacy' ? 'legacy' : value.source === 'history' ? 'history' : 'measured'
    };
    if (typeof value.id === 'string' && value.id) out.id = value.id;
    return out;
  }

  function normaliseContext(value) {
    if (!value || value.version !== 1) return null;
    var out = { version: 1, current: observation(value.current), last: observation(value.last) };
    // Znacznik wartości bez czasu, której miejsce zajęło nowsze badanie (P-WIEK-KOSTNY-ODCZYT).
    var undated = w.VildaTempoWzrastania?.znacznikiBezDaty?.(value) || [];
    if (undated.length) out.undated = undated;
    return out;
  }

  // Wartość bez daty ustępuje nowemu badaniu, ale zostaje po niej spis pomiarów, przy których stała: jej kopie w wierszach
  // historii nie stają się przez to badaniami. `before` to kontekst sprzed zmiany.
  function keepUndated(before, next) {
    var uid = w.VildaDataImportExport?.currentMeasurementUid?.();
    return rule() ? w.VildaTempoWzrastania.zachowajBezDaty?.(before, next, uid, uid, function () { return copiesOf(before); }) || next : next;
  }

  // Kontekst wizyty, po której otwiera się następna. Spis kopii powstaje z jej zapisu, zanim jej pomiar stanie się wierszem
  // historii: wiersz z nowym badaniem wyglądałby jak koniec przepisanych wartości.
  function closedVisit(payload) {
    var context = readPayload(payload), engine = w.VildaTempoWzrastania, user = payload && payload.user || {}, visit = payload && payload.visit;
    if (!rule() || !engine.zakonczonaWizyta) return context;
    var uid = typeof user.measurementUid === 'string' && user.measurementUid.trim() ? user.measurementUid
      : visit && visit.visitId ? 'm-visit-' + visit.visitId : null;
    return engine.zakonczonaWizyta(context, engine.badaniaZapisu(payload), user, uid);
  }

  // Kopie według wierszy sprzed poprawki, która właśnie się zapisuje. `points`: punkty GH sprzed ich zmiany.
  function copiesBefore(points) {
    return formReading(false, true, null, points)?.kopie || null;
  }

  // Kopie według otwartych wierszy i kontekstu sprzed zmiany pola wizyty.
  function copiesOf(context) {
    return formReading(false, false, context)?.kopie || null;
  }

  function contextFrom(data) {
    if (!data || typeof data !== 'object') return null;
    return normaliseContext(data.boneAgeContext)
      || normaliseContext(data.data && data.data.boneAgeContext);
  }

  function empty() {
    return { version: 1, current: null, last: null };
  }

  function clone(value) {
    return value ? JSON.parse(JSON.stringify(value)) : null;
  }

  function historyLast(payload) {
    var advanced = payload && payload.advanced || {};
    if (payload?.growthHistoryReviewRequired === true) return null;
    var rows = advanced.data && Array.isArray(advanced.data.measurements) ? advanced.data.measurements : [];
    var last = null, visitAge = payloadAge(payload), day = payload && payload.user && payload.user.measuredAtISO;
    // P-WIEK-KOSTNY-ODCZYT: usunięty, unieważniony albo późniejszy niż wizyta pomiar nie jest jej wcześniejszym badaniem.
    function counts(entry, at) {
      return freeMode() || active(entry) && (visitAge === null || at <= visitAge) && !(entry.dateISO && day && entry.dateISO > day);
    }
    rows.forEach(function (row) {
      if (!row) return;
      var ba = years(row.boneAgeYears);
      var at = age(row.ageMonths);
      if (ba !== null && at !== null && counts(row, at) && (!last || at > last.atAgeMonths)) {
        last = observation({ years: ba, atAgeMonths: at, dateISO: row.dateISO, source: 'history' });
      }
    });
    (Array.isArray(payload && payload.ghTherapyPoints) ? payload.ghTherapyPoints : []).forEach(function (point) {
      if (!point) return;
      var ba = years(point.boneAge);
      var at = pointAge(point);
      if (ba !== null && at !== null && counts(point, at) && (!last || at > last.atAgeMonths)) {
        last = observation({ years: ba, atAgeMonths: at, dateISO: point.dateISO, source: 'history' });
      }
    });
    return last;
  }

  function readPayload(payload) {
    var advanced = payload && payload.advanced || {};
    var known = contextFrom(advanced);
    if (known) return known;
    var ba = years(advanced.boneAgeYears);
    if (ba === null && advanced.data) {
      var months = number(advanced.data.boneAgeMonths);
      ba = months === null ? null : years(months / 12);
    }
    var last = historyLast(payload);
    // Starsze wersje przepisywały wartość bez daty do wierszy historii. Taka kopia nie jest badaniem o znanym czasie.
    if (last && last.years === ba && !freeMode()) last = null;
    // Legacy age anchors compatibility with the old visit/chart, not freshness.
    return {
      version: 1,
      current: ba === null ? null : observation({ years: ba, atAgeMonths: payloadAge(payload), source: 'legacy' }),
      last: last
    };
  }

  function formContext() {
    var ctx = clone(state);
    if (ctx) formContexts.add(ctx);
    return ctx;
  }

  function persist() {
    if (!state) return;
    w.vildaBoneAgeContext = clone(state);
    if (w.advancedGrowthData && typeof w.advancedGrowthData === 'object') {
      w.advancedGrowthData.boneAgeContext = formContext();
    }
  }

  function writeField() {
    var input = field('advBoneAge');
    var value = state && state.current ? String(state.current.years) : '';
    applying = true;
    if (input) input.value = value;
    fieldSnapshot = value;
    applying = false;
  }

  function ensure() {
    if (state) return;
    state = normaliseContext(w.vildaBoneAgeContext) || contextFrom(w.advancedGrowthData);
    var input = field('advBoneAge');
    if (!state) {
      state = empty();
      // Restored old sessions have no proof of when this field was measured.
      var ba = years(input && input.value);
      if (ba !== null) state.current = observation({ years: ba, atAgeMonths: currentAge(), source: 'legacy' });
    }
    fieldSnapshot = input ? String(input.value || '') : state.current ? String(state.current.years) : '';
  }

  // Nowy wynik w polu. Dawna wartość bez daty zostaje w karcie jako „ostatni znany”, gdy stoi też przy innym pomiarze. Ta
  // tylko z tej wizyty była jej wynikiem, więc nowy ją zastępuje. Tak samo działa „Edytuj” w Historii.
  function enter(ba) {
    var engine = w.VildaTempoWzrastania;
    if (rule() && engine.bezZastapionej && state.last && state.current) state = engine.bezZastapionej(state, copiesOf(state));
    var replaced = state.current, kept = rule() && ba !== null && replaced && replaced.source === 'legacy' && !state.last;
    var copies = kept && copiesOf(state);
    state.current = ba === null ? null : newObservation(ba);
    if (kept && (!copies || copies.some(function (item) { return item.lata === replaced.years && !item.jedyna; }))) state.last = replaced;
  }

  function newObservation(ba) {
    var id;
    if (w.crypto && typeof w.crypto.randomUUID === 'function') id = w.crypto.randomUUID();
    else id = 'bone-age-' + Date.now() + '-' + (++sequence);
    return observation({ years: ba, atAgeMonths: currentAge(), source: 'measured', id: id });
  }

  function sync() {
    ensure();
    if (applying || w.__vildaPersistRestoring) return;
    var before = clone(state), input = field('advBoneAge');
    var value = input ? String(input.value || '') : fieldSnapshot;
    if (input && value !== fieldSnapshot) {
      var ba = years(value);
      if (ba === null || !state.current || state.current.years !== ba) enter(ba);
      fieldSnapshot = value;
    }
    var at = currentAge();
    if (state.current && state.current.atAgeMonths === null && state.current.source === 'measured' && at !== null) {
      state.current.atAgeMonths = at;
    }
    if (state.current && at !== null && state.current.atAgeMonths !== null && at !== state.current.atAgeMonths) {
      if (sameVisit || corrected && corrected.still()) state.current.atAgeMonths = at;
      else {
        state.last = clone(state.current);
        state.current = null;
        writeField();
      }
    }
    state = keepUndated(before, state);
    persist();
  }

  // P-WIEK-PO-ZMIANIE-DATY: poprawiona data urodzenia zmienia wiek wizyty, ale nie robi z niej innego pomiaru. Badanie tej
  // wizyty zostaje przy niej, w jej nowym wieku. Każda inna zmiana wieku, poza `correctVisitAge`, archiwizuje je jak dotąd.
  var sameVisit = false;
  function visitReaged(change) {
    if (sameVisit || w.__vildaPersistRestoring) return change();
    var start = visitStart();
    sameVisit = true;
    try { return change(); } finally {
      sync();
      sameVisit = false;
      moveCopies(start);
    }
  }

  function visitStart() {
    sync();
    var current = clone(state.current);
    return { current: current, copies: rule() && state.undated && current ? copiesBefore() : null };
  }

  function moveCopies(start) {
    var engine = w.VildaTempoWzrastania, before = start.current;
    if (!start.copies || !state.current || state.current.atAgeMonths === before.atAgeMonths) return;
    var uid = w.VildaDataImportExport?.currentMeasurementUid?.() || null;
    state = engine.poprawionyPomiar(state, { years: before.years, uid: uid, atAgeMonths: before.atAgeMonths },
      { years: state.current.years, uid: uid, atAgeMonths: state.current.atAgeMonths }, start.copies);
    persist();
  }

  // Ręczna poprawka wieku tej samej wizyty, o którą prosi aplikacja (wyczyść datę urodzenia i wpisz wiek). Lekarz wpisuje
  // ją w dwóch polach, więc trwa, dopóki `still()` potwierdza tę samą wizytę. `settleVisitAge` domyka wpis pola.
  var corrected = null;
  function correctVisitAge(still) {
    if (!w.__vildaPersistRestoring) corrected = { still: still, start: visitStart() };
  }
  function settleVisitAge() {
    if (!corrected || w.__vildaPersistRestoring) return;
    sync();
    if (!corrected.still()) { corrected = null; return; }
    moveCopies(corrected.start);
    corrected.start = visitStart();
  }

  function formatAge(months) {
    var n = age(months);
    return n === null ? '' : Math.floor(n / 12) + (n >= 12 && n < 24 ? ' roku ' : ' lat ') + (n % 12) + ' mies.';
  }

  // ── Otwarty formularz (P-WIEK-KOSTNY-ODCZYT) ──
  // Które badanie się liczy, rozstrzyga wyłącznie VildaTempoWzrastania.badaniaKostne. Tutaj powstaje tylko jej wejście: pole
  // i pomiar wizyty, wiersze historii oraz punkty leczenia GH. Odczyt nie zmienia formularza ani zapisu.
  // Wynik null (tryb Free albo strona bez tego modułu): wartości liczą się jak dotąd, z samego kontekstu.
  function rule() {
    var engine = w.VildaTempoWzrastania;
    return !freeMode() && engine && typeof engine.badaniaKostne === 'function' ? engine.badaniaKostne : null;
  }

  function historyRows() {
    return w.document && w.document.querySelectorAll ? Array.from(w.document.querySelectorAll('#advMeasurements .measure-row')) : [];
  }

  // Punkt leczenia -> wiersz historii tego samego pomiaru, tak jak w tempoMeasurements dla zapisanej karty: punkt równy pomiarowi
  // wizyty też może należeć do równego mu wiersza. Własny wiersz wizyty ze wzrostem albo masą to ona sama. null: kilka wierszy.
  function pointCopies(points, nodes) {
    var growth = w.VildaAdvancedGrowth, height = field('height'), weight = field('weight');
    if (!points.length || !growth || typeof growth.ghTherapyCopies !== 'function') return new Map();
    var own = number(height && height.value) > 0 || number(weight && weight.value) > 0 ? w.VildaDataImportExport?.currentMeasurementUid?.() : null;
    return growth.ghTherapyCopies(points, nodes.filter(function (node) { return !own || node.getAttribute('data-measurement-uid') !== own; }),
      { getUserBasics: function () { return {}; } });
  }

  // To samo dla tabeli i „Dane i pomiary”: pary mostu GH oraz dawny punkt równy pomiarowi wizyty, którego wartość stoi przy
  // równym mu wierszu innego pomiaru.
  function rowCopies(points, nodes) {
    var copies = w.VildaAdvancedGrowth?.ghTherapyCopies?.(points, nodes) || new Map();
    if (rule()) pointCopies(points, nodes).forEach(function (row, point) { if (row && !copies.has(point)) copies.set(point, row); });
    return copies;
  }

  // Pomiary historii i punkty leczenia, jeden wpis na pomiar. Punkty czytamy z ich listy, a nie z ich wierszy w tabeli:
  // most dopisuje i usuwa te wiersze dopiero po zmianie listy.
  // `settled`: wiersze z wartościami sprzed poprawki, która właśnie się zapisuje.
  function formMeasurements(settled, before) {
    var points = before ? before.filter(active) : Array.isArray(w.ghTherapyPoints) && w.ghTherapyPoints !== oldPoints ? w.ghTherapyPoints.filter(active) : [];
    var all = historyRows(), nodes = all.filter(function (node) { return !(oldRows && oldRows.has(node)); });
    var collected = (w.collectAdvancedMeasurements?.(false) || []).filter(function (row) {
      Object.defineProperty(row, 'rowNode', { value: all[row.domIndex], configurable: true });
      return !(oldRows && oldRows.has(row.rowNode));
    });
    // Wiersze z ich własną wartością; wartość punktu GH dokłada reguła na podstawie par.
    var rows = collected.filter(function (row) {
      return !Array.isArray(w.ghTherapyPoints) || !row.ghSync && row.ghId == null;
    });
    var pairs = [], copies = pointCopies(points, nodes);
    copies.forEach(function (node, point) {
      var row = node && rows.find(function (own) { return own.rowNode === node; });
      if (row) pairs.push({ punkt: point, pomiar: row });
    });
    nodes.forEach(noteRow);
    // Wiersz bez wieku nie trafia do zebranych. Przed poprawką miał wiek i mógł być kopią, więc spis musi go objąć.
    if (settled) nodes.forEach(function (node) {
      var noted = rowStudies.get(node);
      if (noted && noted.settled.at !== null && !collected.some(function (row) { return row.rowNode === node; })) rows.push({ rowNode: node });
    });
    if (settled) rows.forEach(function (row) {
      var noted = rowStudies.get(row.rowNode), was = noted && noted.settled;
      if (was) Object.assign(row, { ageMonths: was.at, boneAgeYears: was.years, dateISO: was.dateISO, uid: was.uid });
    });
    var known = rows.concat(points.filter(function (point) { return !copies.has(point); }).map(function (point) {
      return { ghId: point.id, uid: point.measurementUid || null, dateISO: point.dateISO || null, ageMonths: pointAge(point),
        height: number(point.height), weight: number(point.weight), boneAgeYears: point.boneAge };
    }));
    function measured(row) { return row.height > 0 || row.weight > 0; }
    return {
      punkty: points, pary: pairs, pomiary: known.filter(measured),
      bezWymiarow: known.filter(function (row) { return !measured(row); })
    };
  }

  function formReading(contextOnly, settled, context, points) {
    var count = rule();
    if (!count || !(context || state)) return null;
    var height = field('height'), weight = field('weight');
    var known = contextOnly || w.VildaGrowthHistory?.pending?.() === true || !w.document?.querySelectorAll ? {} : formMeasurements(settled, points);
    return count(Object.assign({
      wizyta: {
        ageMonths: currentAge(), height: number(height && height.value), weight: number(weight && weight.value),
        dateISO: w.VildaDobAge?.measurementDayForVelocity?.() || null, uid: w.VildaDataImportExport?.currentMeasurementUid?.() || null
      },
      kontekst: context || state
    }, known));
  }

  function study() {
    sync();
    return formReading();
  }

  // Odczyt dla danych, które formularz ma teraz otwarte. Zapisane dane innej wizyty czyta badaniaZapisu.
  function studyOf(data) {
    var ctx = data && (data.boneAgeContext || data.data && data.data.boneAgeContext);
    return ctx && rule() && formContexts.has(ctx) ? study() : null;
  }

  function yearsText(value) {
    var few = value % 10 >= 2 && value % 10 <= 4 && (value < 10 || value > 20);
    return String(value).replace('.', ',') + (value % 1 ? ' roku' : value === 1 ? ' rok' : few ? ' lata' : ' lat');
  }

  function lastText(last) {
    var text = 'Ostatni znany wiek kostny: ' + yearsText(last.years);
    if (last.source !== 'legacy' && last.atAgeMonths !== null) {
      text += ', oznaczony przy wieku ' + formatAge(last.atAgeMonths);
      var at = currentAge();
      if (at !== null && at >= last.atAgeMonths) text += ' (' + (at - last.atAgeMonths) + ' mies. temu)';
    } else text += ' (czas oznaczenia nieznany)';
    return text + '. ' + (last.assumed ? assumedText(last.fromVisit) + ' ' : '') + (forecastExclusion(last) === 'stare' ? 'Jest starszy niż 12 miesięcy, dlatego nie wchodzi do prognozy wzrostu ani do normy tempa.'
      : last.source === 'legacy' ? 'Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. ' + confirmText()
        : 'Wynik pozostaje dostępny dla obliczeń.');
  }

  function assumedText(fromVisit) {
    return 'Daty badania nie zapisano, przyjęto ' + (fromVisit ? 'wizytę, w której wpisano ten wynik.' : 'pierwszy pomiar z tą liczbą.');
  }

  function confirmText() {
    var found = formReading();
    return found ? 'Gdy wiesz, z którego jest pomiaru, ' + (found.doWskazania.length ? 'potwierdź to' : 'wpisz go przy tym pomiarze') + ' w Gabinecie, w „Dane i pomiary”.'
      : 'Jeśli to badanie z tej wizyty, wpisz wynik ponownie.';
  }

  // Prognoza wzrostu ostatecznego korzysta tylko z badania o znanym czasie, nie starszego niż 12 miesięcy w dniu wizyty
  // (decyzja właściciela z 23.12.2026). Granicę ma VildaTempoWzrastania; bez niego (stara strona) nic się nie zmienia.
  function forecastExclusion(item) {
    var at = item.source === 'legacy' ? null : item.atAgeMonths;
    return w.VildaTempoWzrastania?.pozaPrognoza?.(at, currentAge()) || null;
  }

  // Wiek kostny dla metod prognozy. Gdy karta ma wynik, który się do niej nie nadaje, `years` to null, a `text` mówi dlaczego:
  // bez tego prognozy znikałyby z kart bez wyjaśnienia.
  function forecast() {
    var known = effective(), excluded = known && forecastExclusion(known);
    if (!excluded) return { years: known ? known.years : null, excluded: null, text: '' };
    var found = formReading(), study = found && found.badanie;
    return { years: null, excluded: excluded, text: 'Wiek kostny ' + yearsText(known.years) + (excluded === 'stare'
      ? ' oznaczono ' + (currentAge() - known.atAgeMonths) + ' mies. temu. Prognoza korzysta tylko z badania nie starszego niż 12 miesięcy.'
        + (study && study.przyjete ? ' ' + assumedText(study.zrodlo === 'wczesniejsza-wizyta') + ' Jeśli wynik jest z innego pomiaru, '
          + (found.doWskazania.length || found.kopiaPola ? 'wskaż go' : 'wpisz go przy tym pomiarze') + ' w Gabinecie, w „Dane i pomiary”.' : '')
      : ' nie ma daty badania, dlatego nie wchodzi do prognozy. ' + confirmText()) };
  }

  // Badanie z wiekiem późniejszym niż wiek wizyty, np. po poprawie wieku albo daty urodzenia. Zostaje przy swoim wieku.
  // Dawna wartość z takiej wizyty tak samo, chyba że nadal jest bez daty (`undated`).
  function laterStudy(undated) {
    var at = field('age') && String(field('age').value).trim() ? currentAge() : null;
    return at === null ? null : [state.current, state.last].filter(function (item) {
      return item && (item.source === 'measured' || item.source === 'legacy' && !undated) && item.atAgeMonths > at;
    })[0] || null;
  }

  function undatedText(value) {
    return 'W karcie jest też ' + yearsText(value) + ' o nieznanym czasie oznaczenia.';
  }

  function studyText(found) {
    if (found.niepewne) {
      var points = found.sporny, where = points && points.gdzie === 'wizyta' ? '' :
        'Wiek ' + Math.floor(found.miesiacSporu / 12) + ' l. ' + found.miesiacSporu % 12 + ' mies. ';
      if (!points) return where + 'Dwa różne wieki kostne z tego samego miesiąca. Podaj dzień badania albo popraw wartość.';
      var values = points.wPunktach.map(function (value) { return value.toFixed(1).replace('.', ',') + ' l.'; });
      return where + 'Punkty leczenia tego pomiaru mają różny wiek kostny: ' + values.slice(0, -1).join(', ') + ' i ' + values[values.length - 1] +
        ' Do czasu poprawy pomiar jest liczony bez wieku kostnego.';
    }
    var ofVisit = found.wizyta && found.wizyta.przyjete ? 'Daty badania nie zapisano, przyjęto, że wynik ' + yearsText(found.wizyta.lata) + ' jest z tej wizyty.' : '';
    var last = found.wizyta && found.wizyta.zrodlo === 'gh' && !ofVisit ? found.wizyta : found.poprzednie;
    if (last || ofVisit || found.wizyta && found.bezCzasu !== null) return [ofVisit, last && lastText({ years: last.lata, atAgeMonths: last.atAgeMonths,
      assumed: last.przyjete, fromVisit: last.zrodlo === 'wczesniejsza-wizyta' }), found.bezCzasu !== null && undatedText(found.bezCzasu)].filter(Boolean).join(' ');
    var later = found.badanie ? null : laterStudy(found.bezCzasu !== null);
    if (later) return 'Wiek kostny ' + yearsText(later.years) + ' oznaczono przy wieku ' + formatAge(later.atAgeMonths) +
      ', późniejszym niż wiek tej wizyty, dlatego nie wchodzi do obliczeń. Jeśli dotyczy tej wizyty, wpisz go ponownie.';
    if (found.bezCzasu === null) return '';
    return state.current && state.current.source === 'legacy' && !(state.last && state.last.source === 'legacy') ? 'Wynik z pola zapisano bez daty badania. ' +
      'Dlatego nie wchodzi do prognozy wzrostu ani do normy tempa. Jeśli to badanie z tej wizyty, potwierdź to w Gabinecie, w „Dane i pomiary”.'
      : lastText({ years: found.bezCzasu, source: 'legacy' });
  }

  function updateInfo(contextOnly) {
    var info = field('advBoneAgeLastInfo');
    if (!info || !state) return;
    var found = formReading(contextOnly);
    // Z którego pomiaru jest dawna wartość bez daty, wiadomo dopiero po odczycie tabeli.
    var waits = contextOnly && found && found.bezCzasu !== null && w.VildaGrowthHistory?.pending?.() !== true;
    var text = waits ? '' : found ? studyText(found) : state.last ? lastText(state.last) : '';
    info.hidden = !text;
    info.textContent = text;
    info.classList?.toggle('adv-bone-age-uncertain', !!found && found.niepewne);
  }

  function capture() {
    sync();
    updateInfo();
    return formContext();
  }

  // ── Poprawka wiersza historii ──
  // state.last to kopia badania zapisanego przy wcześniejszym pomiarze. Gdy lekarz poprawia albo usuwa ten wiersz, kopia idzie za
  // nim; inaczej poprawione badanie liczyłoby się dalej z dawnym wiekiem. Sam odczyt i odtworzenie zapisu jej nie zmieniają.
  // Ta sama reguła co MeasurementStudyFollow w sejfie.
  function rowStudy(node) {
    function read(selector) { return number(node.querySelector(selector)?.value); }
    return { at: pointAge({ ageYears: read('.adv-age-years'), ageMonths: read('.adv-age-months') }), years: years(read('.adv-bone-age')),
      dateISO: node.getAttribute('data-measurement-date'), uid: node.getAttribute('data-measurement-uid') || null };
  }

  // Wiersz z własnym wiekiem kostnym w miesiącu, z którego jest state.last.
  function isLast(row) {
    var last = state && state.last;
    return !!last && last.source !== 'legacy' && row.years !== null && row.at !== null && row.at === last.atAgeMonths;
  }

  // O tym, z którego wiersza jest state.last, decyduje stan wiersza przed poprawką: przy pierwszym odczycie po wczytaniu albo
  // przy wejściu do wiersza. Wiersz, który ma ten miesiąc tylko w trakcie wpisywania wieku, nie jest jego źródłem.
  function noteRow(node) {
    if (rowStudies.has(node) || node.getAttribute('data-gh-id') || node.getAttribute('data-gh-sync') === 'true') return;
    var study = rowStudy(node);
    rowStudies.set(node, { study: study, settled: study, first: study.years, isLast: isLast(study) });
  }

  function followRow(before, after) {
    if (!rule() || !before || !isLast(before)) return;
    var last = state.last, kept = after && after.at !== null && after.years !== null;
    if (kept && before.years === last.years) state.last = observation(Object.assign({}, last,
      { years: after.years, atAgeMonths: after.at, dateISO: last.dateISO && after.dateISO }));
    // Inną wartość zasłaniał dotąd ten wiersz. Nie może wrócić, gdy wiersz opuszcza jej miesiąc.
    else if (!kept || after.at !== before.at) state.last = null;
    persist();
  }

  // ── Pomiar dawnej wartości bez daty badania ──
  // Należy do pierwszego pomiaru z tą liczbą. Gdy badanie jest z innego, lekarz wskazuje go przyciskiem w „Dane i pomiary” albo
  // wpisując tę liczbę przy pomiarze, przy którym jej nie było. Pozostałe wiersze z tą samą liczbą są jej kopiami.
  function rowPoint(study) { return study && { years: study.years, uid: study.uid, atAgeMonths: study.at }; }

  // `committed`: lekarz skończył wpisywać (zdarzenie change). Kopie i potwierdzenia porównują wtedy wiersz sprzed poprawki
  // z gotowym; liczba albo wiek w połowie pisania ich nie zmienia. „Ostatni znany” idzie za wierszem od razu.
  function rowsEdited(committed) {
    if (w.__vildaPersistRestoring) { rowStudies = new WeakMap(); return; }
    if (!rule() || !state) return;
    var settled = [];
    historyRows().forEach(function (node) {
      var noted = rowStudies.get(node);
      if (!noted) return;
      var before = noted.study, after = rowStudy(node);
      if (committed === true && JSON.stringify(noted.settled) !== JSON.stringify(after)) settled.push([noted, after]);
      if (before.at === after.at && before.years === after.years && before.dateISO === after.dateISO) return;
      followRow(noted.isLast ? before : null, after);
      noted.study = after;
    });
    if (!settled.length) return;
    var engine = w.VildaTempoWzrastania, copies = copiesBefore();
    settled.forEach(function (item) {
      var noted = item[0], after = item[1];
      state = engine.poprawionyPomiar(state, rowPoint(noted.settled), rowPoint(after), copies);
      if (after.at !== null && after.years !== null && after.years !== noted.first) state = engine.potwierdzBadanie(state, rowPoint(after), copies);
    });
    // Wiersz z wyczyszczonym wiekiem zostaje sobą z ostatniego znanego wieku: bez identyfikatora tylko po nim da się go rozpoznać.
    settled.forEach(function (item) { if (item[1].at !== null) item[0].settled = item[1]; });
    persist();
  }

  // Liczba, którą wiersz miał przy pierwszym odczycie. Wpisana z powrotem niczego nie potwierdza.
  function firstYears(node) {
    noteRow(node);
    var noted = rowStudies.get(node);
    return noted ? noted.first : null;
  }

  function rowRemoved(node) {
    if (w.__vildaPersistRestoring || !rule() || !state) return;
    noteRow(node);
    var noted = rowStudies.get(node);
    if (!noted) return;
    state = w.VildaTempoWzrastania.poprawionyPomiar(state, rowPoint(noted.settled), null, copiesBefore());
    followRow(noted.isLast ? noted.study : null, null);
    persist();
  }

  // Zmieniona lista punktów leczenia GH w otwartej wizycie: `before` to lista sprzed zmiany.
  function pointsChanged(before, after) {
    var engine = w.VildaTempoWzrastania;
    if (w.__vildaPersistRestoring || !rule() || !engine.zmienionePunkty) return;
    sync();
    state = engine.zmienionePunkty(state, before, after, function () { return copiesBefore(before); });
    persist();
  }

  // To samo dla punktu poprawionego w zapisanej karcie. `entered`: pomiar historii, który dostał z niego wiek kostny
  // ({ years, uid, atAgeMonths }); wpisana liczba jest jego badaniem, jak po „Edytuj” w Historii. Zwraca kontekst do zapisu
  // albo null, gdy nic się nie zmienia.
  function correctedPoints(payload, before, after, entered) {
    var engine = w.VildaTempoWzrastania, saved = contextFrom(payload && payload.advanced);
    if (!rule() || !engine.zmienionePunkty) return null;
    var context = saved || Object.assign(readPayload(payload), { last: null });
    var copies = engine.badaniaZapisu(payload).kopie, next = engine.zmienionePunkty(context, before, after, copies);
    if (entered && entered.years !== null) next = engine.potwierdzBadanie(next, entered, copies);
    return JSON.stringify(next.undated) === JSON.stringify(context.undated) ? null : next;
  }

  // „To badanie jest z tego pomiaru”: wiersz historii albo punktu leczenia GH. Bez wiersza: wartość z pola jest z tej wizyty.
  function confirmStudy(node) {
    if (!rule()) return false;
    sync();
    var before = clone(state), at = currentAge(), engine = w.VildaTempoWzrastania;
    if (node) {
      var item = formReading().doWskazania.filter(function (own) {
        return own.pomiar.rowNode === node || own.pomiar.ghId != null && String(own.pomiar.ghId) === node.getAttribute('data-gh-id');
      })[0];
      // Pomiaru z wiekiem późniejszym niż wizyta nie ma wśród ocenianych. Wskazanie idzie potem za jego poprawionym wiekiem.
      var own = item ? { years: item.lata, uid: item.uid, atAgeMonths: item.atAgeMonths } : rowPoint(rowStudy(node));
      if (own.years !== null) state = engine.potwierdzBadanie(state, own, copiesBefore());
    } else if (state.current && state.current.source === 'legacy' && at !== null) {
      var uid = w.VildaDataImportExport?.currentMeasurementUid?.() || null;
      state = engine.potwierdzBadanie(state, { years: state.current.years, uid: uid, atAgeMonths: at }, copiesBefore());
      enter(state.current.years);
    }
    persist();
    updateInfo();
    return JSON.stringify(before) !== JSON.stringify(state);
  }

  // „Przyjmij dane z bazy”: przyjęte pomiary mogły zabrać ze sobą badanie, z którego jest state.last. Formularz bierze wtedy
  // `last` z zapisanej karty, inaczej następny zapis przywróciłby dawne. Pole tej wizyty zostaje bez zmian.
  function acceptLast(submitted, saved) {
    var before = normaliseContext(submitted), after = normaliseContext(saved);
    if (!rule() || !before || !after || !state || JSON.stringify(state.last) !== JSON.stringify(before.last)) return;
    if (JSON.stringify(state.undated) === JSON.stringify(before.undated)) {
      if (after.undated) state.undated = after.undated; else delete state.undated;
    }
    state.last = after.last;
    persist();
  }

  // Zapis wizyty dołącza spisy, które zna tylko karta, np. pomiar wskazany na innym urządzeniu. Otwarta wizyta przejmuje je,
  // bo jej następny zapis zastępuje poprzedni w całości. Zwraca true, gdy odczyt trzeba przeliczyć.
  function keepSavedLists(saved) {
    var after = normaliseContext(saved), engine = w.VildaTempoWzrastania;
    if (!rule() || !state || !after || !after.undated) return false;
    function lists(undated) { return { version: 1, current: null, last: null, undated: undated || [] }; }
    var before = JSON.stringify(state.undated);
    state.undated = engine.zachowajBezDaty(lists(after.undated), lists(state.undated)).undated;
    if (JSON.stringify(state.undated) === before) return false;
    persist();
    return true;
  }

  // Nowe dane w formularzu. Napis powstaje z samego kontekstu, a tabelę i punkty czyta najbliższe przeliczenie.
  function startForm(next) {
    state = next;
    typing = null;
    formContexts = new WeakSet();
    rowStudies = new WeakMap();
    writeField();
    persist();
    updateInfo(true);
  }

  // Wczytanie i wyczyszczenie przebudowują tabelę w tym samym zadaniu, już po tym module.
  function replacePatient(next, points) {
    corrected = null;
    var rows = oldRows = new Set(historyRows());
    oldPoints = points || null;
    Promise.resolve().then(function () { if (oldRows === rows) oldRows = oldPoints = null; });
    startForm(next);
  }

  // Same projection as capture(), on a detached context. A silent DOM change
  // requiring a new observation identity is not an authorized examination edit.
  function captureReadOnly() {
    var input = field('advBoneAge');
    var next = clone(state || normaliseContext(w.vildaBoneAgeContext) || contextFrom(w.advancedGrowthData));
    var snapshot = fieldSnapshot, before = clone(next);
    if (!next) {
      next = empty();
      var initial = years(input && input.value);
      if (initial !== null) next.current = observation({ years: initial, atAgeMonths: currentAge(), source: 'legacy' });
      snapshot = input ? String(input.value || '') : '';
    }
    if (applying || w.__vildaPersistRestoring) return next;
    var value = input ? String(input.value || '') : snapshot;
    if (input && value !== snapshot) {
      var ba = years(value);
      if (ba === null) next.current = null;
      else if (!next.current || next.current.years !== ba) {
        var unavailable = new Error('CURRENT_DATA_CAPTURE_UNAVAILABLE: bone-age observation is not ready');
        unavailable.code = 'CURRENT_DATA_CAPTURE_UNAVAILABLE'; throw unavailable;
      }
    }
    var at = currentAge();
    if (next.current && next.current.atAgeMonths === null && next.current.source === 'measured' && at !== null) next.current.atAgeMonths = at;
    if (next.current && at !== null && next.current.atAgeMonths !== null && at !== next.current.atAgeMonths) {
      next.last = clone(next.current); next.current = null;
    }
    return before ? keepUndated(before, next) : next;
  }

  function load(payload, options) {
    var next = readPayload(payload), closed = options && options.restore === true ? null : closedVisit(payload);
    if (closed) {
      next = { version: 1, current: null, last: clone(closed.current || closed.last) };
      if (rule()) next = w.VildaTempoWzrastania.zachowajBezDaty?.(closed, next) || next;
    }
    replacePatient(next);
    return clone(state);
  }

  function restoreContext(value) {
    var next = normaliseContext(value);
    if (!next) return false;
    startForm(next);
    return true;
  }

  function clear() {
    replacePatient(empty(), w.ghTherapyPoints);
  }

  function effective() {
    var value = capture(), found = formReading();
    if (!found) return clone(value.current || value.last);
    var counted = found.badanie, known = [value.current, value.last].filter(Boolean);
    if (!counted) return !found.niepewne && found.bezCzasu !== null && known.filter(function (item) {
      return item.source === 'legacy' && item.years === found.bezCzasu;
    })[0] || null;
    return known.filter(function (item) {
      return item.source !== 'legacy' && item.years === counted.lata && item.atAgeMonths === counted.atAgeMonths;
    })[0] || observation({ years: counted.lata, atAgeMonths: counted.atAgeMonths, dateISO: counted.dateISO, source: 'history' });
  }

  function currentYearsFor(advanced, atAgeMonths) {
    var ctx = contextFrom(advanced);
    if (!ctx) return years(advanced && advanced.boneAgeYears);
    var at = age(atAgeMonths);
    return ctx.current && at !== null && ctx.current.atAgeMonths === at ? ctx.current.years : null;
  }

  // Badanie tej wizyty zapisane z datą. Czy dawna wartość bez daty jest z tej wizyty, mówi dopiero odczyt całej historii.
  function visitYearsFor(advanced, atAgeMonths) {
    var ctx = contextFrom(advanced);
    return ctx && ctx.current && ctx.current.source !== 'legacy' ? currentYearsFor(advanced, atAgeMonths) : null;
  }

  // Znacznik bieżącego pomiaru na siatce: wartość tego pomiaru z pola albo z jego punktu leczenia GH.
  function chartBoneAgeMonths(data, atAgeMonths) {
    var found = studyOf(data);
    if (found) return found.wizyta && found.wizyta.atAgeMonths === age(atAgeMonths) ? Math.round(found.wizyta.lata * 12) : null;
    var ctx = contextFrom(data);
    if (!ctx) return rule() ? null : number(data && data.boneAgeMonths);
    var ba = (rule() ? visitYearsFor : currentYearsFor)({ boneAgeContext: ctx }, atAgeMonths);
    return ba === null ? null : Math.round(ba * 12);
  }

  function normContextFor(data) {
    var found = studyOf(data);
    if (found) return found.norma;
    var ctx = contextFrom(data);
    var result = ctx && (ctx.current || ctx.last);
    if (result) return {
      baMonths: Math.round(result.years * 12),
      atAgeMonths: result.source === 'legacy' ? null : result.atAgeMonths
    };
    if (ctx) return null;
    var ba = number(data && data.boneAgeMonths);
    if (ba === null) {
      var y = years(data && data.boneAgeYears);
      if (y !== null) ba = Math.round(y * 12);
    }
    // atAgeMonths supplied by the caller is not proof of the legacy study age.
    return ba === null ? null : { baMonths: ba, atAgeMonths: null };
  }

  function normContext() {
    return normContextFor({ boneAgeContext: capture() }, currentAge());
  }

  function applyToAdvanced(advanced, atAgeMonths) {
    if (!advanced || typeof advanced !== 'object') return advanced;
    sync();
    return applyContextToAdvanced(advanced, atAgeMonths, clone(state));
  }

  function applyToAdvancedReadOnly(advanced, atAgeMonths) {
    if (!advanced || typeof advanced !== 'object') return advanced;
    return applyContextToAdvanced(advanced, atAgeMonths, captureReadOnly());
  }

  function applyContextToAdvanced(advanced, atAgeMonths, ctx) {
    advanced.boneAgeContext = ctx;
    advanced.boneAgeYears = currentYearsFor(advanced, atAgeMonths);
    if (advanced.data && typeof advanced.data === 'object') {
      advanced.data.boneAgeContext = clone(ctx);
      var known = ctx.current || ctx.last;
      advanced.data.boneAgeMonths = known ? Math.round(known.years * 12) : null;
    }
    return advanced;
  }

  // P-TEMPO-GH-KOPIA: punkt leczenia GH, który reprezentuje ręczny wiersz historii, to ten sam pomiar. Tabela się przez to
  // nie zmienia: wiersz punktu stoi w niej jak dotąd, więc „Szacowane spożycie energii”, poprawki i zapis działają tak samo.
  // Regułę stosuje odczyt. Obliczenia, wykresy i „Dane i pomiary” pomijają wiersz takiego punktu, a jego wiek kostny i masę,
  // której wiersz historii nie ma, czytają przy wierszu historii. Liczone od nowa przy każdym zebraniu pomiarów: poprawiony
  // wiersz nie trzyma wartości punktu, który już do niego nie pasuje. Pola wiersza zostają puste, nic nie trafia do zapisu.
  // Wartość wpisana w wierszu ma pierwszeństwo. Punkty jednego wiersza z różnymi wartościami nie dają żadnej.
  // Zwraca mapę: wiersz historii -> { boneAgeYears, weight }; wiersz punktu, który jest jego kopią -> { copy: true,
  // mirror: wiersz historii, reading: odczyt tego wiersza }. Punkt z identyfikatorem kilku wierszy nie ma jednego
  // wiersza historii: jego kopia dostaje mirror: null.
  function therapyReadings(rows) {
    var found = new Map(), points = Array.isArray(w.ghTherapyPoints) ? w.ghTherapyPoints : [];
    var growth = w.VildaAdvancedGrowth;
    if (!points.length || !growth || typeof growth.ghTherapyCopies !== 'function') return found;
    var nodes = Array.from(rows || w.document.querySelectorAll('#advMeasurements .measure-row'));
    var copies = rowCopies(points, nodes);
    function only(values) {
      var known = Array.from(new Set(values.filter(function (value) { return value !== null; })));
      return known.length === 1 ? known[0] : null;
    }
    copies.forEach(function (row, point) {
      if (!row) return;
      if (!found.has(row)) found.set(row, []);
      if (active(point)) found.get(row).push(point);
    });
    found.forEach(function (own, row) {
      found.set(row, {
        boneAgeYears: only(own.map(function (point) { return years(point.boneAge); })),
        weight: only(own.map(function (point) { return Number(point.weight) > 0 ? Number(point.weight) : null; }))
      });
    });
    nodes.forEach(function (node) {
      var own = growth.ghPointsOfRow(node, points);
      if (!own.length || !own.every(function (point) { return copies.has(point); })) return;
      var row = only(own.map(function (point) { return copies.get(point); }));
      found.set(node, { copy: true, mirror: row, reading: row && found.get(row) });
    });
    return found;
  }

  // Zebrany pomiar niesie ten odczyt jako pole niewyliczalne: JSON, zapis i autozapis go nie widzą.
  function noteTherapyReading(measurement, reading) {
    if (reading) Object.defineProperty(measurement, 'ghReading', { value: reading, configurable: true });
    return measurement;
  }

  function readingCopy(row, own) {
    var copy = Object.create(Object.getPrototypeOf(row), Object.getOwnPropertyDescriptors(row));
    Object.keys(own).forEach(function (key) {
      Object.defineProperty(copy, key, { value: own[key], enumerable: true, configurable: true, writable: true });
    });
    return copy;
  }

  // Jeden pomiar na wiersz historii i jego punkt leczenia GH.
  function therapyRows(rows) {
    if (!Array.isArray(rows)) return rows;
    return rows.filter(function (row) { return !(row && row.ghReading && row.ghReading.copy); }).map(function (row) {
      var reading = row && row.ghReading, own = {};
      if (!reading) return row;
      if (years(row.boneAgeYears) === null && reading.boneAgeYears !== null) own.boneAgeYears = reading.boneAgeYears;
      if (!(Number(row.weight) > 0) && reading.weight !== null) own.weight = reading.weight;
      // Strzałka na siatce włączona przy wierszu punktu należy do tego samego pomiaru.
      var arrow = !row.arrowEnabled && rows.find(function (other) {
        return other && other.arrowEnabled && other.ghReading && other.ghReading.reading === reading;
      });
      if (arrow) { own.arrowEnabled = true; own.arrowComment = arrow.arrowComment; }
      return Object.keys(own).length ? readingCopy(row, own) : row;
    });
  }

  function sameMeasurement(a, b) {
    if (a.ghId != null || b.ghId != null) return String(a.ghId) === String(b.ghId);
    return ['uid', 'dateISO', 'ageMonths', 'height', 'boneAgeYears'].every(function (key) { return (a[key] ?? null) === (b[key] ?? null); });
  }

  // Pomiary do obliczeń i rysowania. Zwraca kopie; tablica do zapisu zostaje bez zmian.
  // P-WIEK-KOSTNY-ODCZYT: dawna wartość bez daty, przepisana kiedyś do wierszy historii, należy tylko do pierwszego z nich.
  // Taki wiersz czytamy bez wieku kostnego albo z wartością jego punktu leczenia GH. Zebrane wiersze nie znają swojego
  // węzła tabeli (rowNode ma tylko wejście reguły), więc łączy je treść pomiaru.
  function measurementsForReading(rows) {
    var list = therapyRows(rows), undated = Array.isArray(list) && rule() && state && (state.undated || [state.current, state.last].some(function (item) {
      return item && item.source === 'legacy';
    }));
    var found = undated && study();
    if (!found) return list;
    // Kopia nie ma wieku kostnego także przy pomiarze późniejszym niż ta wizyta, wpisana z wcześniejszą datą.
    var counted = found.lataKopii.map(function (item) { return { row: item.pomiar, years: item.lata }; })
      .concat(found.wpisyKopii.map(function (row) { return { row: row, years: null }; }))
      .concat(found.konflikty.filter(function (item) { return item.pomiar && item.liczona !== item.wiersz; }).map(function (item) {
        return { row: item.pomiar, years: item.liczona };
      }));
    return list.map(function (row) {
      var own = row && counted.filter(function (item) { return sameMeasurement(item.row, row); })[0];
      return own ? readingCopy(row, { boneAgeYears: own.years }) : row;
    });
  }

  // Pole wizyty przed wpisywaniem. Liczba w połowie pisania („9” przed „9,5”) nie jest jeszcze badaniem: każdy znak liczymy
  // od tego stanu, a kończy go zdarzenie change albo wpis w innym polu. Zmiana znaczników z innego miejsca zaczyna od nowa.
  var typing = null;
  function typed() {
    if (!typing || typing.marks !== JSON.stringify(state.undated)) typing = { before: clone(state) };
    return typing.before;
  }

  function historyRow(target) {
    return target && target.closest?.('#advMeasurements .measure-row') || null;
  }

  function onInput(event) {
    var target = event && event.target;
    if (!target || target.id !== 'advBoneAge') typing = null;
    if (historyRow(target)) rowsEdited(event.type === 'change');
    if (!target || ['advBoneAge', 'age', 'ageMonths'].indexOf(target.id) < 0) return;
    if (target.id === 'advBoneAge' && !applying && !w.__vildaPersistRestoring) {
      ensure();
      var ba = years(target.value), before = typed(), entered = state.current;
      state = clone(before);
      if (ba === null || !state.current || state.current.years !== ba || (state.current.source === 'legacy' && event.isTrusted !== false)) {
        enter(ba);
        // Ten sam wynik z poprzedniego znaku albo z samego zatwierdzenia pola to jedno badanie.
        if (ba !== null && entered && entered.source === 'measured' && entered.years === ba && entered.atAgeMonths === state.current.atAgeMonths) state.current = entered;
      }
      state = keepUndated(before, state);
      typing = event.type === 'change' ? null : { before: before, marks: JSON.stringify(state.undated) };
      fieldSnapshot = String(target.value || '');
    }
    capture();
  }

  function boot() {
    if (!w.document || !w.document.addEventListener) return;
    w.document.addEventListener('input', onInput, true);
    w.document.addEventListener('change', onInput, true);
    // Tabela „Szacowane spożycie energii” przepisuje pomiar do połączonego wiersza, zanim to zdarzenie dojdzie tutaj.
    w.document.addEventListener('change', function (event) {
      if (event.target?.closest?.('#intakeMeasurements .measure-row-intake')) rowsEdited(true);
    });
    w.document.addEventListener('focusin', function (event) {
      var row = historyRow(event.target);
      if (row && rule()) { ensure(); noteRow(row); }
    }, true);
    w.document.addEventListener('vilda:patient-choice', function () { capture(); });
    if (w.addEventListener) w.addEventListener('vilda:user-state-cleared', clear);
    // Persistence restores globals/fields after scripts boot; defer hydration to
    // the first real calculation or edit instead of treating restored input as new.
  }

  w.VildaBoneAge = {
    VERSION: '1',
    readPayload: readPayload,
    closedVisit: closedVisit,
    normaliseContext: normaliseContext,
    load: load,
    restoreContext: restoreContext,
    capture: capture,
    visitReaged: visitReaged,
    correctVisitAge: correctVisitAge,
    settleVisitAge: settleVisitAge,
    captureReadOnly: captureReadOnly,
    effective: effective,
    forecast: forecast,
    study: study,
    currentAge: currentAge,
    currentYearsFor: currentYearsFor,
    visitYearsFor: visitYearsFor,
    chartBoneAgeMonths: chartBoneAgeMonths,
    normContextFor: normContextFor,
    normContext: normContext,
    applyToAdvanced: applyToAdvanced,
    applyToAdvancedReadOnly: applyToAdvancedReadOnly,
    therapyReadings: therapyReadings,
    noteTherapyReading: noteTherapyReading,
    measurementsForReading: measurementsForReading,
    pointCopies: pointCopies,
    rowCopies: rowCopies,
    rowsEdited: rowsEdited,
    firstYears: firstYears,
    rowRemoved: rowRemoved,
    confirmStudy: confirmStudy,
    pointsChanged: pointsChanged,
    correctedPoints: correctedPoints,
    acceptLast: acceptLast,
    keepSavedLists: keepSavedLists,
    clear: clear
  };
  boot();
}(typeof window !== 'undefined' ? window : globalThis));
