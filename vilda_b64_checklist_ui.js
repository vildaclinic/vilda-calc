/* vilda_b64_checklist_ui.js — przycisk „Kopiuj sciage B.64" w karcie SGA.
 *
 * Warstwa 2 nad vilda_b64_checklist.js. Zbiera dane rozsypane po stronie DocPro (karta
 * urodzeniowa, karta zaawansowana, formularz) i sklada z nich zestawienie osmiu kryteriow
 * kwalifikacji zalacznika B.64, ktore trafia do schowka — bez pokazywania na stronie,
 * tak samo jak opis pacjenta.
 *
 * DLACZEGO W KARCIE SGA: caly program B.64 dotyczy dzieci urodzonych jako SGA, a to w tej
 * karcie wpisuje sie dane urodzeniowe i liczy ich SDS. Przycisk stoi tam, gdzie lekarz
 * i tak jest, gdy o programie mysli. Karta istnieje wylacznie na docpro.html — i tam
 * wylacznie ladowany jest ten modul.
 *
 * ZASADA: sciaga to ZESTAWIENIE DANYCH, nie orzeczenie o kwalifikacji. Ton pilnuje
 * modul obliczeniowy; adapter ma tylko rzetelnie podac mu, co strona wie, i NIE
 * dopowiadac tego, czego nie wie (brak pomiaru zostaje brakiem, nie zerem).
 */
(function (w) {
  'use strict';

  var VERSION = '2';
  var ID_PRZYCISKU = 'copyB64ChecklistBtn';

  function num(x) {
    var v = typeof x === 'string' ? parseFloat(String(x).replace(',', '.')) : x;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function pole(id) {
    try {
      var el = w.document ? w.document.getElementById(id) : null;
      return el ? el.value : null;
    } catch (e) {
      return null;
    }
  }

  function metryka(model, klucz) {
    if (!model || !model.metrics) return null;
    for (var i = 0; i < model.metrics.length; i += 1) {
      if (model.metrics[i].metric === klucz) return model.metrics[i];
    }
    return null;
  }

  /* Czysta czesc: z surowych kawalkow buduje wejscie dla silnika sciagi.
   * Wszystko wstrzykiwane, zeby dalo sie to zmierzyc bez DOM.
   *
   *   model  — model trajektorii (metrics, velocity, source, sex)
   *   adv    — advancedGrowthData (boneAgeMonths)
   *   badanie — liczone badanie wieku kostnego { baMonths, atAgeMonths } z VildaBoneAge (albo null)
   *   karta  — stan karty SGA (captureState)
   *   sds    — wynik VildaSgaBirth.compute dla wybranego zrodla (albo null)
   *   imie, plecFormularza — z formularza pacjenta
   */
  function zbierzZeZrodel(z) {
    var s = z && typeof z === 'object' ? z : {};
    var model = s.model || null;
    var h = metryka(model, 'height');
    var ost = h && h.last ? h.last : null;
    var v = model && model.velocity ? model.velocity : null;
    var karta = s.karta && typeof s.karta === 'object' ? s.karta : null;
    var sds = s.sds && typeof s.sds === 'object' ? s.sds : null;

    // Plec: formularz pacjenta ma pierwszenstwo przed modelem i przed karta urodzeniowa,
    // bo to jego wartosc opisuje pacjenta, a nie ustawienie pojedynczej karty.
    var plec = null;
    var kandydaci = [s.plecFormularza, model ? model.sex : null, karta ? karta.sex : null];
    for (var i = 0; i < kandydaci.length && !plec; i += 1) {
      var t = String(kandydaci[i] == null ? '' : kandydaci[i]).trim().toUpperCase();
      if (t === 'M' || t === 'MALE') plec = 'M';
      else if (t === 'F' || t === 'K' || t === 'FEMALE') plec = 'F';
    }

    var badanie = s.badanie && num(s.badanie.baMonths) != null ? s.badanie : null;
    var baM = badanie ? num(badanie.baMonths) : num(s.adv ? s.adv.boneAgeMonths : null);

    var urodzenie = null;
    if (karta || sds) {
      urodzenie = {
        tygodnie: karta ? num(karta.weeks) : null,
        dni: karta ? num(karta.days) : null,
        masaSds: sds ? num(sds.weightSds) : null,
        dlugoscSds: sds ? num(sds.lengthSds) : null,
        zrodloNorm: sds && sds.sourceShortLabel ? sds.sourceShortLabel : null
      };
    }

    return {
      imie: s.imie && String(s.imie).trim() ? String(s.imie).trim() : null,
      plec: plec,
      wiekMies: ost ? num(ost.ageMonths) : null,
      wzrostCm: ost ? num(ost.value) : null,
      hSds: ost ? num(ost.sd) : null,
      centyl: ost ? num(ost.c) : null,
      zrodloSiatek: model && model.source ? model.source : null,
      wiekKostnyLat: baM != null && baM > 0 ? baM / 12 : null,
      // Wiek w dniu badania; null, gdy czas oznaczenia jest nieznany (P-WIEK-KOSTNY-ODCZYT).
      wiekKostnyMies: badanie ? num(badanie.atAgeMonths) : null,
      // Daty badania nie zapisano: przyjęto pierwszy pomiar z tą liczbą.
      wiekKostnyPrzyjety: !!badanie && badanie.przyjete === true,
      tempoCmRok: v ? num(v.cmPerYear) : null,
      tempoOknoMies: v ? num(v.gapM) : null,
      tempoOknoDni: v ? num(v.gapDays) : null,
      urodzenie: urodzenie
    };
  }

  // Model trajektorii: to samo przeliczenie, ktore robi kazda zmiana w formularzu.
  function model() {
    if (typeof w.calculateGrowthAdvanced === 'function') {
      try { w.calculateGrowthAdvanced(); } catch (e) { /* karta nie policzyla — nizej null */ }
    }
    return w.advancedGrowthTrajectory || null;
  }

  // Stan karty urodzeniowej i SDS policzony tym samym silnikiem, ktory liczy karte.
  // Przy kilku zaznaczonych zrodlach bierzemy pierwsze — sciaga ma podac jedno,
  // a nie sugerowac, ze program dopuszcza porownywanie.
  //
  // SKAD DANE: pierwszenstwo zrodel rozstrzyga vilda_perinatal_source.js — karta SGA,
  // potem sekcja `birth` z rekordu, potem „Dane okoloporodowe" z Karty Pacjenta. Bez
  // tego sciaga milczala u pacjenta, ktory dane urodzeniowe ma tylko w Karcie Pacjenta
  // i nie otwieral karty SGA (zgloszenie wlasciciela 2026-09-08).
  function urodzeniowe(plecZapasowa) {
    var karta = null;
    var P = w.VildaPerinatalSource;
    if (P && typeof P.biezace === 'function') {
      try { karta = P.biezace(); } catch (e) { karta = null; }
    }
    if (!karta) {
      try {
        var api = w.vildaSgaBirthPersistApi;
        if (api && typeof api.captureState === 'function') karta = api.captureState();
      } catch (e) {
        karta = null;
      }
    }
    if (!karta) return { karta: null, sds: null };
    var silnik = w.VildaSgaBirth;
    var sds = null;
    try {
      if (silnik && typeof silnik.compute === 'function') {
        var klucz = Array.isArray(karta.sourceKeys) && karta.sourceKeys.length
          ? karta.sourceKeys[0] : 'niklasson';
        var wynik = silnik.compute(klucz, {
          // Silnik traktuje kazda plec inna niz zenska jako chlopca, a sekcja „Dane
          // okoloporodowe" plci nie niesie — bez wartosci zapasowej z formularza
          // dziewczynka z Karty Pacjenta dostalaby SDS z norm meskich.
          sex: plecNorm(karta.sex) || plecZapasowa || karta.sex,
          weeks: karta.weeks,
          days: karta.days,
          weightG: karta.weight,
          lengthCm: karta.length,
          headCm: karta.head
        });
        if (wynik && !wynik.error) sds = wynik;
      }
    } catch (e) {
      sds = null;
    }
    return { karta: karta, sds: sds };
  }

  // 'male' / 'female' / null — ksztalt, ktory rozumie silnik karty SGA.
  function plecNorm(x) {
    var t = String(x == null ? '' : x).trim().toUpperCase();
    if (t === 'F' || t === 'K' || t === 'FEMALE') return 'female';
    if (t === 'M' || t === 'MALE') return 'male';
    return null;
  }

  function zbierz() {
    var m = model();
    var plecFormularza = pole('sex');
    var u = urodzeniowe(plecNorm(plecFormularza) || plecNorm(m ? m.sex : null));
    var K = w.VildaBoneAge, adv = w.advancedGrowthData || null, ost = metryka(m, 'height');
    return zbierzZeZrodel({
      model: m,
      adv: adv,
      badanie: adv && K && typeof K.normContextFor === 'function'
        ? K.normContextFor(adv, ost && ost.last ? ost.last.ageMonths : null) : null,
      karta: u.karta,
      sds: u.sds,
      imie: pole('name') || pole('advName') || pole('fullName'),
      plecFormularza: plecFormularza
    });
  }

  // Gotowa sciaga albo powod, dla ktorego jej nie ma. Nigdy nie rzuca.
  function zloz() {
    var B = w.VildaB64Checklist;
    if (!B || typeof B.compose !== 'function') {
      return { text: null, reason: 'Moduł ściągi B.64 nie został załadowany.' };
    }
    var we;
    try {
      we = zbierz();
    } catch (e) {
      return { text: null, reason: 'Nie udało się odczytać danych ze strony.' };
    }
    var wynik;
    try {
      wynik = B.compose(we);
    } catch (e) {
      return { text: null, reason: 'Nie udało się złożyć zestawienia.' };
    }
    if (!wynik || !wynik.text) return { text: null, reason: 'Za mało danych na zestawienie.' };
    return { text: wynik.text, reason: null, podsumowanie: wynik.podsumowanie };
  }

  // ── Schowek (wzorzec z vilda_patient_narrative_ui.js) ────────────────────────

  function kopiujPrzezPole(t) {
    var doc = w.document;
    var ta = doc.createElement('textarea');
    ta.value = t;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    doc.body.appendChild(ta);
    var ok;
    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = doc.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  /* P-SCHOWEK-HIS-2: tekst trafia do dokumentacji w systemie szpitalnym, który przepuszcza go przez
     stronę kodową Windows-1250 — znak spoza niej wracał jako „?". Zamiana w jednym miejscu
     (vilda_schowek.js); bez modułu tekst idzie bez zmian, jak dotąd. */
  function tekstDlaHis(t) {
    var S = w.VildaSchowek;
    return S && typeof S.dlaSystemuSzpitalnego === 'function' ? S.dlaSystemuSzpitalnego(t) : t;
  }

  function kopiuj(t) {
    t = tekstDlaHis(t);
    var nav = w.navigator;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(t).then(function () { return true; }, function () {
        return kopiujPrzezPole(t);
      });
    }
    return Promise.resolve(kopiujPrzezPole(t));
  }

  function komunikat(t) {
    // P-DYMKI: dymek przez jeden modul (vilda_dymek.js); pozycje wzgledem docka i strzalki
    // daje klasa .vilda-dymek, nie style inline.
    var D = w.VildaDymek;
    if (D && typeof D.pokaz === 'function') { D.pokaz(t, { czas: 3600 }); return; }
    if (typeof w.vildaLogAppWarn === 'function') w.vildaLogAppWarn('dymki', 'Brak modu\u0142u dymk\u00F3w (vilda_dymek.js) \u2014 komunikat nie zosta\u0142 pokazany', null, { tekst: t });
  }

  function kopiujTeraz() {
    var wynik = zloz();
    if (!wynik.text) {
      komunikat(wynik.reason);
      return Promise.resolve({ ok: false, reason: wynik.reason });
    }
    return kopiuj(wynik.text).then(function (ok) {
      if (ok) {
        komunikat('Zestawienie kryteriów B.64 skopiowano do schowka.');
        return { ok: true, text: wynik.text };
      }
      komunikat('Nie udało się skopiować — przeglądarka odmówiła dostępu do schowka.');
      return { ok: false, reason: 'schowek' };
    });
  }

  // ── Przycisk ─────────────────────────────────────────────────────────────────

  function dolozPrzycisk() {
    var doc = w.document;
    if (!doc) return false;
    if (doc.getElementById(ID_PRZYCISKU)) return true;
    var reset = doc.getElementById('resetSgaBirth');
    var akcje = reset && reset.parentNode ? reset.parentNode : null;
    if (!akcje) return false;
    var b = doc.createElement('button');
    b.type = 'button';
    b.id = ID_PRZYCISKU;
    // Wspólny wygląd przycisków kopiujących podsumowania (vilda_chrome.css, decyzja właściciela 2026-12-02).
    b.className = 'vilda-auth-btn vilda-copy-summary-btn';
    b.textContent = 'Kopiuj ściągę B.64';
    b.setAttribute('data-tip', 'Zestawienie ośmiu kryteriów kwalifikacji programu lekowego '
      + 'B.64 na podstawie danych z karty. Nie jest orzeczeniem o kwalifikacji.');
    // Przycisk stoi po „Wyczyść dane urodzeniowe" — czynnosc pomocnicza, nie glowna.
    akcje.appendChild(b);
    return true;
  }

  function uruchomDelegacje() {
    var doc = w.document;
    if (!doc || doc.__vildaB64UiBound) return;
    doc.__vildaB64UiBound = true;
    doc.addEventListener('click', function (ev) {
      var t = ev && ev.target ? ev.target : null;
      if (!t || typeof t.closest !== 'function') return;
      var b = t.closest('#' + ID_PRZYCISKU);
      if (!b) return;
      ev.preventDefault();
      kopiujTeraz();
    });
  }

  function start() {
    try { dolozPrzycisk(); } catch (e) { /* karty nie ma — na tej stronie nie robimy nic */ }
    uruchomDelegacje();
  }

  if (w.document) {
    if (w.document.readyState === 'loading') {
      w.document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  }

  w.VildaB64ChecklistUI = {
    VERSION: VERSION,
    ID_PRZYCISKU: ID_PRZYCISKU,
    zbierzZeZrodel: zbierzZeZrodel,
    zbierz: zbierz,
    zloz: zloz,
    kopiujTeraz: kopiujTeraz,
    dolozPrzycisk: dolozPrzycisk
  };
}(typeof window !== 'undefined' ? window : this));
