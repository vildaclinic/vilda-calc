(function (window, document) {
  'use strict';
  // The encounter owns the saved result. Working controls can also be restored by
  // DocPro persistence, so recalculating or mounting the card never submits it.
  let renderedGhVisitCalculation = null;
  const ghVisitSchedules = {dobowy: 'schemat dobowy', tygodniowy: 'raz w tygodniu', naPodanie: 'dwa razy na dobę'};

  function readGhVisitCalculation(calculation, program, summary, days, supply) {
    if (!calculation) return null;
    const schedule = window.VildaGhDawka?.preparat(calculation.drug)?.schemat;
    const number = summary.querySelector?.('.whr-number')?.textContent.trim();
    if (!Object.hasOwn(ghVisitSchedules, schedule) || !number) return null;
    const {drug, weight: weightKg, perDayMg, perWeekMg, mgKgDay, mgKgWeek} = calculation;
    if (![weightKg, perDayMg, perWeekMg, mgKgDay, mgKgWeek].every(value => Number.isFinite(value) && value > 0)) return null;

    // Preserve the displayed rounded dose, including the existing pen split. Do not
    // derive a new dose from the current, possibly still focused, input controls.
    const split = schedule === 'tygodniowy' && summary.querySelector('.whr-badge:nth-child(2)')?.textContent.trim();
    const doseText = split ? number + ' · ' + split : number;
    const result = {version: 1, program, drug, schedule, doseText, weightKg, perDayMg, perWeekMg, mgKgDay, mgKgWeek};
    if (Number.isInteger(days) && days > 0 && supply.textContent.trim()) {
      result.days = days;
      result.supplyText = (supply.innerText || supply.textContent).trim().replace(/\s+/g, ' ');
    }
    return result;
  }

  function showGhVisitCalculation() {
    const container = document.getElementById('ghVisitCalculation');
    if (!container) return;
    const api = window.VildaDataImportExport;
    const result = api?.getVisitGhCalculation?.();
    const state = api?.getVisitGhCalculationState?.();
    container.hidden = !result || !Object.hasOwn(ghVisitSchedules, result.schedule) || !['pending', 'saved'].includes(state);
    if (container.hidden) {
      for (const field of container.children) field.textContent = '';
      return;
    }
    const update = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    update(container.querySelector('[data-gh-visit-label]'), state === 'pending' ? 'Do zapisu w tej wizycie' : 'Obliczenie zapisane w tej wizycie');
    update(container.querySelector('[data-gh-visit-dose]'), result.drug + ' · ' + result.doseText + ' · ' + ghVisitSchedules[result.schedule]);
    const supply = container.querySelector('[data-gh-visit-supply]');
    supply.hidden = !result.days || !result.supplyText;
    update(supply, supply.hidden ? '' : 'Na ' + result.days + ' dni · ' + result.supplyText);
  }

  function bindGhVisitCalculation(card) {
    const before = new WeakMap();
    const selects = ['therDrug', 'therProg'];
    const numbers = ['therDailyDose', 'therDailyDoseAbs', 'therDoseKgPod', 'therCustomDays'];
    function begin(event) {
      if (!event.isTrusted || !window.VildaDataImportExport?.setVisitGhCalculation) return;
      const target = event.target;
      const relevant = event.type === 'click' ? target.closest?.('button[data-gh-dawka]') :
        event.type === 'change' ? selects.includes(target.id) : numbers.includes(target.id);
      if (!relevant) return;
      if (window.VildaDocproVisitGuard?.isReadOnly?.()) return;
      let writer;
      try { writer = window.parent?.VildaShell?.captureHomeVisitWriter?.(window); }
      catch { return; } // A standalone calculator can be embedded by a different origin.
      if (writer?.isCurrent()) before.set(event, {writer, result: renderedGhVisitCalculation});
    }
    function finish(event) {
      const prior = before.get(event);
      if (!prior?.writer.isCurrent()) return;
      const input = event.target;
      const invalid = numbers.includes(input.id) && (input.validity?.badInput ||
        (input.id === 'therCustomDays' ? input.value !== '' &&
          (!Number.isInteger(input.valueAsNumber) || input.valueAsNumber <= 0) : !(input.valueAsNumber > 0)));
      const result = invalid ? null : renderedGhVisitCalculation;
      if (result && JSON.stringify(result) === JSON.stringify(prior.result)) return;
      window.VildaDataImportExport.setVisitGhCalculation(result);
    }
    for (const type of ['input', 'change', 'click']) {
      card.addEventListener(type, begin, true);
      card.addEventListener(type, finish);
    }
    for (const type of ['vilda:visit-gh-calculation-changed', 'vilda:patient-loaded', 'vilda:home-encounter-changed',
      'vilda:docpro-state-ready', 'vilda:main-session-restored', 'vilda:session-changed', 'vilda:user-state-cleared']) {
      document.addEventListener(type, showGhVisitCalculation);
    }
    showGhVisitCalculation();
  }
  window.VildaGhVisitCalculationUI = Object.freeze({
    bind: bindGhVisitCalculation,
    update(calculation, program, summary, days, supply) {
      renderedGhVisitCalculation = readGhVisitCalculation(calculation, program, summary, days, supply);
    }
  });
})(window, document);







/**
 * gh_igf_therapy.js
 * Karta „Leczenie hormonem wzrostu / IGF‑1”
 * Wymagania:
 *  - pojawia się poniżej przycisku „Leczenie hormonem wzrostu / IGF-1”
 *  - pojedynczy element, w osobnym pliku JS
 *  - waga brana z karty „Dane użytkownika” (id="weight")
 *  - użytkownik wybiera tylko program i preparat (listy rozwijalne)
 *  - pole na własną dawkę [mg/kg/d] – opcjonalne; jeśli puste, używamy domyślnej wg programu/preparatu
 *  - dynamiczne przeliczenia (po zmianie programu, preparatu, dawki, dni, wagi)
 *  - wyniki: dawka w mg/kg/d, mg/kg/tydz i (IU/kg/tydz), dawka dla pacjenta, zapotrzebowanie leku (ampułki) na 90 / 180 dni i dowolną liczbę dni
 *  - walidacja zakresów (dla GH: wg programu; dla IGF‑1: 0.08–0.24 mg/kg/d; Ngenla – pokazujemy zalecaną 0.66 mg/kg/tydz)
 *
 * Integracja bezinwazyjna: podpinamy się do #toggleIgfTests w fazie CAPTURE i zatrzymujemy propagację,
 * aby nie pokazywać starych podprzycisków (SNP/ZT/PWS/SGA/IGF‑1) z app.js.
 */

(function(){

  function ghIgfSetTrustedHtml(element, markup, context) {
    if (!element) return false;
    const html = markup == null ? '' : String(markup);
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.setTrustedHtml === 'function') {
        return window.VildaHtml.setTrustedHtml(element, html, { context: context || 'gh-igf-therapy' });
      }
      element.textContent = html;
      return true;
    } catch (error) {
      logGhIgfWarn('gh-igf:html', 'Nie udało się ustawić kontrolowanego HTML.', {
        context: context || '',
        error: error && error.message ? error.message : String(error || '')
      });
      return false;
    }
  }

  function ghIgfClearHtml(element) {
    if (!element) return false;
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.clearHtml === 'function') return window.VildaHtml.clearHtml(element);
      element.textContent = '';
      return true;
    } catch (error) {
      logGhIgfWarn('gh-igf:html', 'Nie udało się wyczyścić elementu.', {
        error: error && error.message ? error.message : String(error || '')
      });
      return false;
    }
  }

  function logGhIgfError(message, error, meta) {
    try {
      const logger = window.VildaLogger || window.vildaLogger || null;
      if (logger && typeof logger.error === 'function') {
        logger.error('gh-igf-therapy', message || 'Błąd modułu terapii GH/IGF-1', error || null, meta || null);
      }
    } catch (loggingError) {
      if (typeof window !== 'undefined' && window.__VILDA_DEBUG && window.console && typeof window.console.warn === 'function') {
        window.console.warn('[VildaLogger][gh-igf-therapy] Nie udało się zapisać logu diagnostycznego', loggingError);
      }
    }
  }

  function logGhIgfWarn(message, error, meta) {
    try {
      const logger = window.VildaLogger || window.vildaLogger || null;
      if (logger && typeof logger.warn === 'function') {
        logger.warn('gh-igf-therapy', message || 'Ostrzeżenie modułu terapii GH/IGF-1', error || null, meta || null);
      }
    } catch (loggingError) {
      if (typeof window !== 'undefined' && window.__VILDA_DEBUG && window.console && typeof window.console.warn === 'function') {
        window.console.warn('[VildaLogger][gh-igf-therapy] Nie udało się zapisać logu diagnostycznego', loggingError);
      }
    }
  }

  // mg na 1 ampułkę/wkład/wstrzykiwacz, substancja i schemat preparatu. P-GH-DO-KARTY etap 2 krok 3 (przeliczenia
  // jednostek): dawna stała DRUG_UNITS (mgPerUnit, type, weekly) jest danymi w vilda_gh_opakowania_dane.js (mgNaSztuke,
  // substancja, schemat) — przeniesiona 1:1; te same liczby i nazwy typu co dawniej. Bez danych preparatu — null
  // (jak dawniej dla preparatu spoza listy).
  const TYP_SUBSTANCJI = { somatotropina: 'somatotropina', somatrogon: 'somatrogon', mekasermina: 'mecasermin' };
  function drugUnit(drugName){
    const dane = window.VildaGhOpakowaniaDane;
    const p = dane && dane.PREPARATY && Object.prototype.hasOwnProperty.call(dane.PREPARATY, drugName) ? dane.PREPARATY[drugName] : null;
    if (!p) return null;
    const info = { mgPerUnit: p.mgNaSztuke, type: TYP_SUBSTANCJI[p.substancja] };
    if (p.schemat === 'tygodniowy') info.weekly = true;
    return info;
  }

  // P-GH-DO-KARTY etap 2 krok 3 (dawki): dawka zalecana Ngenla (dawne 0.66 mg/kg/tydz) i dawka początkowa IGF-1
  // (dawne 0.08 mg/kg/d = 0,04 mg/kg na podanie × 2) z vilda_gh_dawka_dane.js — te same liczby co do bitu. Bez tych
  // danych karta się nie montuje (mountCard), więc poniższe funkcje dostają dane zawsze, gdy karta istnieje.
  function daneDawkiPreparatu(lek){
    const dane = window.VildaGhDawkaDane;
    return dane && dane.PREPARATY && Object.prototype.hasOwnProperty.call(dane.PREPARATY, lek) ? dane.PREPARATY[lek] : null;
  }
  function ngenlaDawkaZalecana(drug){
    const p = daneDawkiPreparatu(drug);
    return p && p.dawkaZalecanaMgKgTydzien > 0 ? p.dawkaZalecanaMgKgTydzien : null;
  }
  function igfDawkaPoczatkowaDobowa(){
    const p = daneDawkiPreparatu('Increlex 40 mg');
    return p && p.startMgKgNaPodanie > 0 && p.podaniaNaDobe > 0 ? p.startMgKgNaPodanie * p.podaniaNaDobe : null;
  }
  function daneDawekGotowe(){
    return ngenlaDawkaZalecana('Ngenla 24 mg') != null && ngenlaDawkaZalecana('Ngenla 60 mg') != null
      && igfDawkaPoczatkowaDobowa() != null;
  }

  /**
   * Sprawdź, czy dany preparat jest codzienną somatotropiną (GH), dla której
   * powinniśmy udostępnić możliwość wpisania dawki w mg/d i przeliczać
   * dwukierunkowo pomiędzy mg/kg/d a mg/d. Preparaty tygodniowe (np.
   * Ngenla) oraz IGF‑1 (mecasermin) są wyłączone.
   */
  function isDailySomatotropinDrug(drugName){
    const info = drugUnit(drugName);
    return !!(info && info.type === 'somatotropina' && !info.weekly);
  }

  // Flagi edycyjne – sygnalizują, które pole dawki jest aktualnie edytowane.
  // Pozwala to uniknąć nadpisywania wartości wpisywanych przez użytkownika
  // podczas synchronizacji i formatowania, zapewniając płynną edycję.
  let editingPerKg = false;  // true, gdy użytkownik edytuje pole mg/kg/d
  let editingPerDay = false; // true, gdy użytkownik edytuje pole mg/d

  /**
   * Zwraca liczbę miejsc po przecinku, które należy zastosować przy
   * prezentowaniu dawki w mg/dobę w polu "Dawka (mg/dobę)".
   * Dla Omnitrope 10 mg oraz Genotropin 12 mg wyniki prezentujemy z
   * dokładnością do 1 miejsca po przecinku; dla Omnitrope 5 mg i
   * Genotropin 5,3 mg – z dokładnością do 2 miejsc. Inne leki (np.
   * Ngenla, Increlex) domyślnie używają 3 miejsc.
   */
  function mgPerDayDecimals(drugName){
    switch (drugName) {
      case 'Genotropin 12 mg':
        // Genotropin 12 mg has a dosing increment of 0.15 mg.  To
        // display these increments correctly (e.g. 1.35 mg/d), we need
        // two decimal places. Without this, values like 1.35 mg would
        // be rounded to 1.4 mg when formatted with a single decimal.
        return 2;
      case 'Omnitrope 10 mg':
        // Omnitrope 10 mg has a 0.1 mg step, so one decimal is sufficient.
        return 1;
      case 'Omnitrope 5 mg':
      case 'Genotropin 5,3 mg':
        return 2;
      default:
        return 3;
    }
  }

  /**
   * Funkcje pluralizujące słowa po polsku. Używane do odmiany rzeczowników
   * w zależności od liczby (np. ampułka/ampułki/ampułek, miesiąc/miesiące/miesięcy).
   * Zwracają odpowiednią formę na podstawie reguł dla języka polskiego.
   */
  function pluralizePL(n, form1, form2, form5) {
    const intN = Math.abs(Math.round(n));
    const lastDigit = intN % 10;
    const lastTwo = intN % 100;
    if (intN === 1) return form1;
    if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) return form2;
    return form5;
  }
  function formatAmpoulesPL(n) {
    return `${n} ${pluralizePL(n, 'ampułka', 'ampułki', 'ampułek')}`;
  }
  function formatMonthsPL(n) {
    return `${n} ${pluralizePL(n, 'miesiąc', 'miesiące', 'miesięcy')}`;
  }

  /**
   * Odmiana słowa „wstrzykiwacz” w zależności od liczby.  Preparat Ngenla
   * dostarczany jest w postaci wstrzykiwaczy (pre‑filled pen).  Funkcja
   * zwraca łańcuch w postaci „X wstrzykiwacz(e/y)” w poprawnej formie.
   *
   * @param {number} n Liczba wstrzykiwaczy
   * @returns {string}
   */
  function formatPensPL(n) {
    return `${n} ${pluralizePL(n, 'wstrzykiwacz', 'wstrzykiwacze', 'wstrzykiwaczy')}`;
  }

  /**
   * Odmiana słowa „iniekcja” dla liczby zabiegów. Używane w tabeli
   * zapotrzebowania dla tygodniowych preparatów (np. Ngenla), aby
   * poprawnie wyświetlić liczbę wykonanych zastrzyków.
   *
   * @param {number} n Liczba iniekcji
   * @returns {string}
   */
  function formatInjectionsPL(n) {
    return `${n} ${pluralizePL(n, 'iniekcja', 'iniekcje', 'iniekcji')}`;
  }

  /**
   * Zwraca datę Wielkanocy dla danego roku (algorytm Meeusa/Jonesa).  Potrzebne
   * do wyliczenia świąt ruchomych w Polsce (Poniedziałek Wielkanocny i
   * Boże Ciało).
   *
   * @param {number} Y Rok
   * @returns {Date} Data Niedzieli Wielkanocnej
   */
  function easterDate(Y){
    const a = Y % 19;
    const b = Math.floor(Y / 100);
    const c = Y % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Marzec, 4=Kwiecień
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Y, month - 1, day);
  }

  /**
   * Zwraca tablicę dat ustawowo wolnych od pracy w Polsce dla danego roku.
   * Obejmuje święta stałe (Nowy Rok, Trzech Króli, Święto Pracy,
   * Święto Konstytucji 3 maja, Wniebowzięcie NMP, Wszystkich Świętych,
   * Święto Niepodległości, Boże Narodzenie – 25 i 26 grudnia) oraz
   * święta ruchome (Poniedziałek Wielkanocny i Boże Ciało).  Lista może
   * być rozszerzona w razie potrzeby.
   *
   * @param {number} year Rok
   * @returns {Date[]} Lista dat
   */
  function getPolishHolidays(year){
    const holidays = [];
    // Święta stałe
    holidays.push(new Date(year,0,1));  // 1 stycznia – Nowy Rok
    holidays.push(new Date(year,0,6));  // 6 stycznia – Święto Trzech Króli
    holidays.push(new Date(year,4,1));  // 1 maja – Święto Pracy
    holidays.push(new Date(year,4,3));  // 3 maja – Święto Konstytucji 3 Maja
    holidays.push(new Date(year,7,15)); // 15 sierpnia – Wniebowzięcie NMP
    holidays.push(new Date(year,10,1)); // 1 listopada – Wszystkich Świętych
    holidays.push(new Date(year,10,11));// 11 listopada – Święto Niepodległości
    holidays.push(new Date(year,11,25));// 25 grudnia – Boże Narodzenie (I dzień)
    holidays.push(new Date(year,11,26));// 26 grudnia – Drugi dzień Świąt Bożego Narodzenia

    /*
     * Od 2025 r. Wigilia (24 grudnia) jest w Polsce ustawowo wolna od pracy.
     * Nowe przepisy weszły w życie 1 lutego 2025 r., dlatego dodajemy
     * 24 grudnia do listy stałych dni wolnych począwszy od roku 2025.
     * Jeśli w przyszłości przepisy ulegną zmianie, warunek roku można
     * odpowiednio dostosować.  Dla uproszczenia przyjmujemy, że od 2025
     * włącznie Wigilia zawsze jest świętem państwowym.
     */
    if (year >= 2025) {
      holidays.push(new Date(year,11,24)); // 24 grudnia – Wigilia Bożego Narodzenia
    }
    // Święta ruchome
    const easter = easterDate(year);
    const easterMonday = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + 1);
    const corpusChristi = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + 60);
    holidays.push(easterMonday);
    holidays.push(corpusChristi);
    return holidays;
  }

  /**
   * Sprawdza, czy podana data wypada w weekend.
   * Niedziela → 0, Poniedziałek → 1, …, Sobota → 6.
   *
   * @param {Date} d Data
   * @returns {boolean} True jeśli sobota lub niedziela
   */
  function isWeekend(d){
    const day = d.getDay();
    return day === 0 || day === 6;
  }

  /**
   * Sprawdza, czy podana data jest świętem państwowym w Polsce.
   *
   * @param {Date} d Data
   * @returns {boolean} True jeśli święto
   */
  function isHoliday(d){
    const year = d.getFullYear();
    const holidays = getPolishHolidays(year);
    return holidays.some(h => h.getDate() === d.getDate() && h.getMonth() === d.getMonth());
  }

  /**
   * Sprawdza, czy podana data jest dniem roboczym (nie weekend i nie święto).
   *
   * @param {Date} d Data
   * @returns {boolean}
   */
  function isWorkingDay(d){
    return !isWeekend(d) && !isHoliday(d);
  }

  /**
   * Zwraca nową datę przesuniętą o określoną liczbę dni względem podanej daty.
   * Nie modyfikuje oryginalnego obiektu.
   *
   * @param {Date} date Data odniesienia
   * @param {number} offset Liczba dni do dodania (może być ujemna)
   * @returns {Date}
   */
  function addDays(date, offset){
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + offset);
    return d;
  }

  /**
   * Zwraca kopię podanej daty obciętą do początku dnia (godzina 00:00:00).
   * Używamy tej funkcji w obliczeniach liczby dni zamiast bezpośredniego
   * porównywania z obiektem Date() reprezentującym bieżący moment.  Dzięki
   * temu różnica w milisekundach jest całkowitą liczbą dni niezależnie od
   * godziny wykonania obliczeń, co eliminuje błędy zaokrągleń prowadzące
   * do przesunięcia o jeden dzień (np. podczas liczenia liczby tygodni
   * przy Ngenla).  Funkcja nie modyfikuje oryginalnego obiektu.
   *
   * @param {Date} date Data wejściowa
   * @returns {Date} Data o godzinie 00:00:00
   */
  function startOfDay(date){
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }


  /**
   * Parsuje wartość pola daty w formacie YYYY-MM-DD do lokalnego obiektu Date
   * ustawionego na początek dnia.  Nie polegamy wyłącznie na konstruktorze
   * Date(string), ponieważ w różnych przeglądarkach potrafi on zwracać datę
   * w UTC albo lokalnie, co może dawać niespójne obliczenia liczby dni dla
   * funkcji "Ustalona data kontroli".
   *
   * @param {string} value Wartość pola daty
   * @returns {Date|null}
   */
  function parseLocalDateInput(value){
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return null;
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const parsed = new Date(year, month - 1, day);
      if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
        return null;
      }
      return startOfDay(parsed);
    }
    const fallback = new Date(raw);
    if (isNaN(fallback)) return null;
    return startOfDay(fallback);
  }

  /**
   * Zwraca polską nazwę dnia tygodnia w mianowniku (niedziela, poniedziałek…).
   *
   * @param {Date} d Data
   * @returns {string}
   */
  function dayNamePl(d){
    const names = ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
    return names[d.getDay()];
  }

  /**
   * Formatuje datę do zapisu „dd.mm.rrrrr.” stosowanego w zaleceniach.
   *
   * @param {Date} d Data
   * @returns {string}
   */
  function formatDatePl(d){
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}r.`;
  }

  /**
   * Formatuje datę w krótkiej postaci „dd/mm/rrrr”.  Używane w etykietach
   * przycisków kopiujących zalecenia, zgodnie z wytycznymi użytkownika.
   *
   * @param {Date} d Data
   * @returns {string} Łańcuch w formacie dd/mm/rrrr
   */
  function formatDateShort(d){
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  /**
   * Oblicza datę kontroli dla codziennie podawanych somatotropin na podstawie
   * liczby dni leczenia.  Używa bieżącej daty, dodaje podaną liczbę dni,
   * następnie cofa lub przesuwa datę, jeżeli wypada ona w weekend lub
   * święto, aby wskazać najbliższy dzień roboczy w promieniu 7 dni.
   *
   * @param {number} days Liczba dni terapii (np. 90 lub 180)
   * @returns {Date} Data kontroli
   */
  function findGhControlDate(days) {
    const today = new Date();
    let ctrlDate = addDays(today, days);
    if (!isWorkingDay(ctrlDate)) {
      for (let i = 1; i <= 7; i++) {
        const earlier = addDays(ctrlDate, -i);
        if (isWorkingDay(earlier)) { ctrlDate = earlier; break; }
        const later = addDays(ctrlDate, i);
        if (isWorkingDay(later)) { ctrlDate = later; break; }
      }
    }
    return ctrlDate;
  }

  /**
   * Wybiera datę rozpoczęcia terapii i odpowiadającą jej datę kontroli dla
   * somatrogonu (Ngenla).  Funkcja próbuje rozpocząć podawanie leku w dniu
   * dzisiejszym; jeżeli po dodaniu <days> i czterech dni dzień kontroli
   * wypada w weekend lub święto, przesuwa dzień rozpoczęcia o maks. 6 dni
   * w przód, aby znaleźć kombinację zapewniającą dzień roboczy na kontrolę.
   * W przypadku braku takiej kombinacji w ciągu tygodnia, zwraca oryginalną
   * datę rozpoczęcia oraz przesuwa datę kontroli na najbliższy dzień
   * roboczy w promieniu 7 dni.
   *
   * @param {number} days Liczba dni terapii (np. 90 lub 180)
   * @returns {{startDate:Date, controlDate:Date}}
   */
  /**
   * Znajduje datę rozpoczęcia terapii i datę kontroli dla somatrogonu
   * (preparaty Ngenla 24 mg i 60 mg) na podstawie liczby dni leczenia.
   * Algorytm uwzględnia cotygodniowe podawanie leku oraz wymóg,
   * aby kontrola laboratoryjna odbyła się 4 dni po ostatniej dawce.
   * Bazowa data kontroli jest obliczana jako (dzisiejsza data + liczba
   * dni terapii + 4), a następnie dostosowywana do najbliższego dnia
   * roboczego (jeśli przypada w weekend lub święto). Następnie liczba
   * tygodni terapii (zaokrąglona w górę) determinuje liczbę iniekcji
   * i pierwszy zastrzyk jest planowany tak, aby ostatni wypadł 4 dni
   * przed datą kontroli. Jeżeli tak wyliczony początek jest poza
   * zakresem 0–6 dni od dzisiaj, data kontroli jest przesuwana
   * o całe tygodnie (±7 dni), aż uzyskamy początek wewnątrz
   * najbliższego tygodnia. W sytuacji wyjątkowej, gdy mimo przesunięć
   * początek nadal znajduje się poza zakresem, stosowany jest
   * rezerwowy mechanizm przeszukujący kolejne dni tygodnia jak dotąd.
   *
   * @param {number} days Liczba dni leczenia (np. 90 lub 180)
   * @returns {{startDate: Date, controlDate: Date}} Start terapii i data kontroli
   */
  function findSomatrogonDates(days){
    // Użyj początku dnia dla „dziś”, aby uniknąć błędów zaokrągleń przy obliczaniu
    // różnicy w dniach.  Użycie pełnego obiektu Date() (z godziną) powoduje, że
    // różnica w milisekundach pomiędzy datami może nie być wielokrotnością
    // 24 godzin, co przy zaokrągleniu prowadzi do obliczenia diffDays o jeden
    // mniejszego lub większego niż oczekiwano.  Korzystamy z startOfDay(),
    // definiowanej powyżej.
    const todayReal = new Date();
    const today = startOfDay(todayReal);
    // Liczba iniekcji = liczba pełnych tygodni (zaokrąglenie w górę)
    const injections = Math.ceil(days / 7);
    const msPerDay = 24 * 60 * 60 * 1000;
    // Funkcja pomocnicza: zwraca najbliższy dzień roboczy (preferując wcześniejszy)
    function adjustToWorking(d){
      if (isWorkingDay(d)) return d;
      for (let i = 1; i <= 7; i++) {
        const earlier = addDays(d, -i);
        if (isWorkingDay(earlier)) return earlier;
        const later = addDays(d, i);
        if (isWorkingDay(later)) return later;
      }
      return d;
    }
    // Funkcja pomocnicza: oblicza datę rozpoczęcia z zadanej kontroli
    function computeStart(ctrl){
      const lastInjection = addDays(ctrl, -4);
      return addDays(lastInjection, -(injections - 1) * 7);
    }
    // Bazowa data kontroli = dziś + days + 4
    let control = addDays(today, days + 4);
    control = adjustToWorking(control);
    let start = computeStart(control);
    // Przesuwaj kontrolę o całe tygodnie, aż początek znajdzie się w odległości 0–6 dni od dziś
    let attempts = 0;
    while (attempts < 14) {
      // Oblicz różnicę dni względem początku bieżącego dnia, aby uzyskać
      // dokładną liczbę pełnych dni.  Nie korzystaj z bieżącego czasu,
      // ponieważ godzina w „today” mogłaby przesunąć wynik o 1 dzień.
      const diffDays = Math.round((start - today) / msPerDay);
      if (diffDays >= 0 && diffDays <= 6) {
        return { startDate: start, controlDate: control };
      }
      // Jeżeli początek jest w przeszłości, przesuwamy datę kontroli o +7 dni
      if (diffDays < 0) {
        control = addDays(control, 7);
        control = adjustToWorking(control);
        start = computeStart(control);
      } else {
        // Jeżeli początek jest zbyt odległy w przyszłości (>6 dni), cofamy kontrolę o 7 dni
        control = addDays(control, -7);
        control = adjustToWorking(control);
        start = computeStart(control);
      }
      attempts++;
    }
    // Rezerwowy mechanizm: przeszukaj start w zakresie 0–6 dni, jak poprzednio
    for (let off = 0; off <= 6; off++) {
      const tentativeStart = addDays(today, off);
      const lastInjection = addDays(tentativeStart, (injections - 1) * 7);
      const candidateCtrl = addDays(lastInjection, 4);
      if (isWorkingDay(candidateCtrl)) {
        return { startDate: tentativeStart, controlDate: candidateCtrl };
      }
    }
    // Ostatecznie zwróć datę kontroli i start z bazowego wyliczenia
    return { startDate: start, controlDate: control };
  }

  // ============ Integracja z Terminarzem (Etap 1 · B-hybryda) ============
  // Dodaje wizytę kontrolną do Terminarza przez VildaVault.savePatientNote z
  // bieżącym dawkowaniem. Split prywatności (ściśle ≤ obecny poziom aplikacji):
  //   • JAWNE (plaintext-meta): tylko liczba dawki (medication.doseNum, BEZ nazwy
  //     preparatu), kategoria, data, wiek-kotwica (linkedAgeMonths).
  //   • SZYFROWANE (bodyCipher): nazwa preparatu, program/rozpoznanie, mg/d,
  //     ghPointId, podsumowanie — w polu body (+ tytuł).
  // Synchronizacja pozostaje zero-knowledge (cały vault szyfrowany przed wysyłką).
  function _tzFmtNum(n, dec){ if (n == null || !isFinite(n)) return '—'; try { return Number(n).toFixed(dec).replace('.', ','); } catch (_) { return '—'; } }
  function _tzEsc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' })[c]; }); }
  function _tzToISODate(d){ if (!(d instanceof Date) || isNaN(d.getTime())) return null; return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function _tzFmtDatePl(d){ if (!(d instanceof Date) || isNaN(d.getTime())) return '—'; return String(d.getDate()).padStart(2,'0') + '.' + String(d.getMonth()+1).padStart(2,'0') + '.' + d.getFullYear(); }
  function _tzControlDateForDays(days){
    try {
      var calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
      var drug = calc ? (calc.drug || '') : '';
      if (/^Ngenla/.test(drug)) { var r = findSomatrogonDates(days); return (r && r.controlDate) ? r.controlDate : null; }
      return findGhControlDate(days);
    } catch (e) { return null; }
  }
  function _tzCurrentPatientId(){
    try { if (typeof window._vildaCurrentPatientId === 'string' && window._vildaCurrentPatientId) return window._vildaCurrentPatientId; } catch (_) {}
    try { var s = window.sessionStorage.getItem('vildaCurrentPatientId'); if (typeof s === 'string' && s) return s; } catch (_) {}
    return null;
  }
  function _tzCurrentAgeMonths(){
    var ay = parseFloat((document.getElementById('age') || {}).value);
    var am = parseFloat((document.getElementById('ageMonths') || {}).value);
    if (!isFinite(ay)) ay = 0; if (!isFinite(am)) am = 0;
    var t = Math.round(ay * 12 + am);
    return (t > 0 && t < 1000) ? t : null;
  }
  function _tzPatientName(){
    var ids = ['fullName', 'name', 'advName', 'basicGrowthName'];
    for (var i = 0; i < ids.length; i++) { var el = document.getElementById(ids[i]); if (el && el.value && el.value.trim()) return el.value.trim(); }
    try { if (window.lastLoadedData && typeof window.lastLoadedData.name === 'string' && window.lastLoadedData.name.trim()) return window.lastLoadedData.name.trim(); } catch (_) {}
    return '';
  }
  // Bieżący stan karty Leczenia (program/preparat/dawka + pomiar).
  function _tzCardState(){
    var calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    var prog = (document.getElementById('therProg') || {}).value || '';
    var drug = calc ? (calc.drug || '') : ((document.getElementById('therDrug') || {}).value || '');
    var mgKgDay = (calc && isFinite(calc.mgKgDay)) ? calc.mgKgDay : null;
    var mgKgWeek = (calc && isFinite(calc.mgKgWeek)) ? calc.mgKgWeek : null;
    var mgDay = (calc && isFinite(calc.perDayMg)) ? calc.perDayMg : null;
    var weight = parseFloat((document.getElementById('weight') || {}).value); if (!isFinite(weight)) weight = null;
    var height = parseFloat((document.getElementById('height') || {}).value); if (!isFinite(height)) height = null;
    return { program: prog, programLabel: (PROGRAMS[prog] && PROGRAMS[prog].label) || prog, drug: drug, mgKgDay: mgKgDay, mgKgWeek: mgKgWeek, mgDay: mgDay, weight: weight, height: height, ageMonths: _tzCurrentAgeMonths() };
  }
  // P-GH-WZNOWIENIE część 2 (decyzje właściciela 2026-11-20): wizyta kontrolna w Terminarzu wiąże się z OSTATNIM
  // PUNKTEM WG WIEKU wg reguły kursów GH (VildaTrajectoryAnalysis.ghKursy: wiek, przy równym wieku Kontynuacja →
  // Zakończenie → Włączenie; ostatni punkt ostatniego kursu), nie z ostatnim elementem tablicy (punkt wsteczny i scalone
  // duplikaty dopisują punkty na koniec). Bez modułu kursów albo bez punktu z wiekiem — ostatni element, jak dotąd.
  // Rejestr: docs/clinical/ALGORITHMS.md, P-GH-WZNOWIENIE, część 2.
  function ghOstatniPunktWgWieku(points){
    try {
      var TA = window.VildaTrajectoryAnalysis;
      var courses = (TA && typeof TA.ghKursy === 'function') ? TA.ghKursy(points) : null;
      if (Array.isArray(courses) && courses.length) {
        var coursePoints = courses[courses.length - 1].punkty;
        if (coursePoints && coursePoints.length) return coursePoints[coursePoints.length - 1];
      }
    } catch (_) {}
    return points[points.length - 1];
  }
  function _tzLatestPoint(){ try { var p = window.ghTherapyPoints; return (Array.isArray(p) && p.length) ? ghOstatniPunktWgWieku(p) : null; } catch (_) { return null; } }
  // Zgodność punktu z bieżącą kartą = preparat + dawka + program (decyzja: po tych trzech).
  // Dawkę porównujemy w JEDNOSTCE punktu: leki tygodniowe (Ngenla / mg/kg/tydz) zestawiamy
  // z mgKgWeek karty, dzienne z mgKgDay. Wcześniej zawsze brano mgKgDay, przez co punkty
  // Ngenla (dawka tygodniowa) nigdy nie pasowały → tworzyły się duplikaty.
  function _tzPointMatchesCard(pt, st){
    if (!pt || !st) return false;
    if (String(pt.drug || '') !== String(st.drug || '')) return false;
    if (String(pt.program || '') !== String(st.program || '')) return false;
    var weekly = !!(pt.doseUnit && /tydz/.test(pt.doseUnit));
    var d1 = (typeof pt.dose === 'number') ? pt.dose : NaN;
    var d2 = weekly ? st.mgKgWeek : st.mgKgDay;
    d2 = (typeof d2 === 'number') ? d2 : NaN;
    return (isFinite(d1) && isFinite(d2)) ? d1.toFixed(3) === d2.toFixed(3) : false;
  }
  function _tzVisitFromPoint(pt){
    var prog = pt.program || '';
    var t = Math.round((pt.ageYears || 0) * 12 + (pt.ageMonths || 0));
    return {
      program: prog, programLabel: (PROGRAMS[prog] && PROGRAMS[prog].label) || prog,
      drug: pt.drug || '', mgKgDay: (typeof pt.dose === 'number') ? pt.dose : null,
      mgDay: (typeof pt.doseAbs === 'number') ? pt.doseAbs : null,
      weight: (typeof pt.weight === 'number') ? pt.weight : null,
      height: (typeof pt.height === 'number') ? pt.height : null,
      ageMonths: (t > 0 && t < 1000) ? t : null,
      ghPointId: pt.id || null, pointType: pt.type || null, doseUnit: pt.doseUnit || 'mg/kg/d'
    };
  }
  function _tzVisitFromCard(st, createType){
    var weekly = !!(st.drug && /^Ngenla/.test(st.drug));
    var du = weekly ? 'mg/kg/tydz' : 'mg/kg/d';
    var doseNum = weekly ? st.mgKgWeek : st.mgKgDay; // liczba dawki zgodna z jednostką
    return { program: st.program, programLabel: st.programLabel, drug: st.drug, mgKgDay: doseNum, mgDay: st.mgDay, weight: st.weight, height: st.height, ageMonths: st.ageMonths, ghPointId: null, pointType: createType, doseUnit: du };
  }
  // Czy mamy dość danych, by zapisać pacjenta (imię + komplet pomiaru + dawka/preparat/program)?
  // Jeśli nie — to tryb „tylko sprawdzam dawkę", nie tworzymy punktu ani wizyty.
  function _tzEnoughToSave(st){
    var nm = _tzPatientName();
    return !!(nm && st.ageMonths != null && st.weight != null && st.weight > 0 && st.height != null && st.height > 0
      && st.mgKgDay != null && st.mgKgDay > 0 && st.drug && st.program);
  }
  function _tzSaveVisit(patientId, dueDateISO, dueTime, durationMin, v){
    var V = (typeof window !== 'undefined') ? window.VildaVault : null;
    if (!V || typeof V.savePatientNote !== 'function') return Promise.reject(new Error('Terminarz niedostępny.'));
    // JAWNE: medication tylko z liczbą dawki (BEZ nazwy preparatu). sanitizeMedication
    // wymaga `action` (start/change/stop) — mapujemy z typu punktu GH; domyślnie
    // 'change' (dawka w toku przy kontroli).
    var medAction = (v.pointType === 'start') ? 'start' : (v.pointType === 'end') ? 'stop' : 'change';
    var _du = v.doseUnit || 'mg/kg/d';
    var medication = (v.mgKgDay != null) ? { action: medAction, doseNum: Number(v.mgKgDay), doseUnit: _du, freq: (/tydz/.test(_du) ? 'tydzień' : 'dzień') } : null;
    // SZYFROWANE: nazwa preparatu, program/rozpoznanie, mg/d, ghPointId — w body.
    var lines = ['Kontrola leczenia hormonem wzrostu / IGF-1.'];
    if (v.drug) lines.push('Preparat: ' + v.drug + '.');
    if (v.programLabel) lines.push('Program: ' + v.programLabel + '.');
    if (v.mgKgDay != null || v.mgDay != null) lines.push('Dawka: ' + _tzDoseText(v) + '.');
    if (v.weight != null) lines.push('Masa: ' + _tzFmtNum(v.weight, 1) + ' kg.');
    if (v.height != null) lines.push('Wzrost: ' + _tzFmtNum(v.height, 1) + ' cm.');
    // P-GH-INCRELEX-TYTUL (2026-10-05, polecenie właściciela): wpis Increlex (program IGF-1) ma tytuł właściwy dla
    // IGF-1, jak nagłówek Karty pacjenta „Leczony IGF-1 (mekasermina)”; GH bez zmian. Tytuł to tekst dla lekarza,
    // nic go nie dopasowuje. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INCRELEX-TYTUL.
    var payload = {
      patientId: patientId,
      category: 'treatment',
      title: (/^Increlex/.test(String(v.drug || '')) || v.program === 'IGF-1') ? 'Leczenie IGF-1 (mekasermina)' : 'Leczenie rhGH',
      body: lines.join('\n'),
      dueDateISO: dueDateISO,
      durationMin: (durationMin != null ? durationMin : 20)
    };
    if (dueTime) payload.dueTime = dueTime;
    if (medication) payload.medication = medication;
    if (v.ageMonths != null) payload.linkedAgeMonths = v.ageMonths;
    // Etap 3: ghPointId jako pole JAWNE (zapytywalny link do punktu GH) — nie w body.
    if (v.ghPointId) payload.ghPointId = String(v.ghPointId);
    return V.savePatientNote(payload);
  }
  function _tzToast(msg){
    // P-DYMKI: dymek przez jeden moduł (vilda_dymek.js); położenie względem docka i strzałki daje klasa .vilda-dymek,
    // nie style inline.
    (function (tx) {
      var D = (typeof window !== 'undefined') ? window.VildaDymek : null;
      if (D && typeof D.pokaz === 'function') return D.pokaz(tx);
      if (typeof vildaLogAppWarn === 'function') {
        vildaLogAppWarn('dymki', 'Brak modułu dymków (vilda_dymek.js) — komunikat nie został pokazany', null, { tekst: tx });
      }
    })(msg);
  }
  function _tzCloseModal(){ var ov = document.getElementById('tzGhVisitOverlay'); if (ov) { try { ov.remove(); } catch (_) {} } }
  function _tzOpenVisitModal(controlDate){
    if (!(controlDate instanceof Date) || isNaN(controlDate.getTime())) { try { alert('Nie udało się ustalić daty kontroli.'); } catch (_) {} return; }
    if (document.getElementById('tzGhVisitOverlay')) return;
    var doc = document;
    // #4: wymuś świeże przeliczenie karty, by dawka (window.ghTherapyCalc) i
    // #therDailyDoseAbs odzwierciedlały bieżące pola przed odczytem stanu karty.
    try { recalc(); } catch (e) {}
    // ROZDZIELENIE (2026-07): modal planuje TYLKO wizytę kontrolną. Punkty terapii
    // dodaje użytkownik w zakładce Monitorowanie — tutaj ich już NIE tworzymy (koniec
    // z auto-„Włączeniem/Kontynuacją”, które przy niezhydratyzowanej tablicy potrafiło
    // zdublować punkt startu). Jeśli najnowszy punkt pasuje do karty (preparat+dawka+
    // program) — wizyta go LINKUJE (ghPointId). W przeciwnym razie zapisuje wizytę
    // z bieżącej karty bez żadnego punktu.
    var st = _tzCardState();
    var latest = _tzLatestPoint();
    var v;
    if (latest && _tzPointMatchesCard(latest, st)) {
      v = _tzVisitFromPoint(latest);            // wizyta linkuje istniejący punkt (ghPointId)
    } else {
      if (!_tzEnoughToSave(st)) {
        _tzToast('Aby dodać wizytę kontrolną, uzupełnij imię i pomiar pacjenta (wiek, waga, wzrost). Teraz możesz tylko sprawdzić dawkę.');
        return;
      }
      v = _tzVisitFromCard(st, null);           // wizyta z bieżącej karty, bez tworzenia punktu (pointType=null, ghPointId=null)
    }
    var dueDateISO = _tzToISODate(controlDate);
    var pid = _tzCurrentPatientId();
    var name = _tzPatientName();

    var ov = doc.createElement('div');
    ov.id = 'tzGhVisitOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147482000;background:rgba(15,43,51,.34);display:flex;align-items:flex-start;justify-content:center;padding:16px 16px 120px;overflow:auto;';
    var card = doc.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:16px;max-width:440px;width:100%;box-shadow:0 18px 50px rgba(0,40,48,.28);padding:18px 20px;font-family:inherit;margin:auto;color:#1a2b30;';

    var doseLine = (v.mgKgDay != null) ? _tzDoseLine(v) : '—';
    var pointLine = ((v.weight != null ? (_tzFmtNum(v.weight,1) + ' kg') : '—') + ' · ' + (v.height != null ? (_tzFmtNum(v.height,1) + ' cm') : '—'));
    var rowK = 'flex:0 0 118px;font-size:12.5px;color:#5b6672;';
    var rowV = 'flex:1;font-size:13.5px;color:#1a2b30;font-weight:500;';
    var rowWrap = 'display:flex;gap:10px;padding:9px 0;border-bottom:1px solid #f0f4f5;align-items:flex-start;';
    var lockBadge = '<span style="font-size:11px;color:#8a6d1f;background:#FAEEDA;border-radius:5px;padding:1px 6px;margin-left:4px;">pod kłódką</span>';
    var openBadge = '<span style="font-size:11px;color:#0F6E56;background:#E1F5EE;border-radius:5px;padding:1px 6px;margin-left:4px;">jawne</span>';

    var headHtml = '<div style="font-size:16px;font-weight:600;color:#0f2b33;margin-bottom:14px;">Dodaj wizytę kontrolną</div>';
    var warnHtml = '';
    if (!pid) {
      warnHtml =
        '<div style="display:flex;gap:9px;align-items:flex-start;background:#FAEEDA;border:1px solid #EF9F27;border-radius:10px;padding:10px 12px;color:#633806;font-size:12.5px;line-height:1.45;margin-bottom:12px;">' +
        'Pacjent nie jest zapisany. Zapisz go, aby wizyta była powiązana z kartą i pomiarami (wiek, waga, wzrost).</div>' +
        '<button type="button" id="tzGhSavePatient" style="width:100%;background:#fff;color:#00838d;border:2px solid #00838d;border-radius:11px;padding:10px 14px;font-size:13.5px;font-weight:600;cursor:pointer;margin-bottom:14px;">Zapisz pacjenta</button>';
    }

    var rowsHtml =
      (pid && name ? ('<div style="' + rowWrap + '"><div style="' + rowK + '">Pacjent</div><div style="' + rowV + '">' + _tzEsc(name) + '</div></div>') : '') +
      '<div style="' + rowWrap + '"><div style="' + rowK + '">Termin</div><div style="' + rowV + '">' + _tzFmtDatePl(controlDate) + '</div></div>' +
      '<div style="' + rowWrap + 'align-items:center;"><div style="' + rowK + '">Godzina i długość</div><div style="' + rowV + 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
        '<input type="time" id="tzGhTime" style="padding:6px 9px;border:1px solid #d7e9ec;border-radius:9px;font-size:13px;" aria-label="Godzina wizyty">' +
        '<span style="display:inline-flex;align-items:center;gap:5px;"><input type="number" id="tzGhDur" value="20" min="5" max="1440" step="5" style="width:64px;padding:6px 9px;border:1px solid #d7e9ec;border-radius:9px;font-size:13px;" aria-label="Długość wizyty w minutach"><span style="font-size:12.5px;color:#5b6672;">min</span></span>' +
      '</div></div>' +
      '<div style="' + rowWrap + '"><div style="' + rowK + '">Typ</div><div style="' + rowV + '">Wizyta kontrolna</div></div>' +
      '<div style="' + rowWrap + '"><div style="' + rowK + '">Preparat</div><div style="' + rowV + '">' + _tzEsc(v.drug || '—') + lockBadge + '<br><span style="font-weight:400;color:#5b6672;font-size:12px;">program ' + _tzEsc(v.programLabel || '—') + ' — też szyfrowane</span></div></div>' +
      '<div style="' + rowWrap + '"><div style="' + rowK + '">Dawka</div><div style="' + rowV + '">' + doseLine + openBadge + '</div></div>' +
      '<div style="' + rowWrap + 'border-bottom:none;"><div style="' + rowK + '">Punkt kontrolny</div><div style="' + rowV + '">' + pointLine + (v.ageMonths != null ? (' · wiek ' + Math.floor(v.ageMonths/12) + ' l ' + (v.ageMonths%12) + ' mies') : '') + '</div></div>';

    var noteHtml = '<div style="font-size:12px;color:#5b6672;background:#f5fafb;border-radius:9px;padding:9px 11px;margin-top:12px;line-height:1.5;">Liczba dawki trafia jawnie; nazwa preparatu, program i ghPointId są szyfrowane. Wizyta zostaje powiązana z pomiarem pacjenta (wiek-kotwica).</div>';

    var confirmDisabled = !pid;
    var footHtml =
      '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">' +
        '<button type="button" id="tzGhCancel" style="border:1px solid #d7e9ec;background:#fff;color:#3f5a5c;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:600;cursor:pointer;">Anuluj</button>' +
        '<button type="button" id="tzGhConfirm"' + (confirmDisabled ? ' disabled' : '') + ' style="background:#00838d;color:#fff;border:none;border-radius:12px;padding:10px 16px;font-size:14px;font-weight:600;cursor:pointer;' + (confirmDisabled ? 'opacity:.5;cursor:not-allowed;' : '') + '">Dodaj do Terminarza</button>' +
      '</div>';

    var html = headHtml + warnHtml + rowsHtml + noteHtml + footHtml;
    ghIgfSetTrustedHtml(card, html, 'gh-igf:tz-modal');
    ov.appendChild(card);
    doc.body.appendChild(ov);

    ov.addEventListener('click', function(e){ if (e.target === ov) _tzCloseModal(); });
    var cancelBtn = card.querySelector('#tzGhCancel'); if (cancelBtn) cancelBtn.addEventListener('click', _tzCloseModal);

    var savePatientBtn = card.querySelector('#tzGhSavePatient');
    if (savePatientBtn) {
      savePatientBtn.addEventListener('click', function(){
        var onLoaded = function(){
          document.removeEventListener('vilda:patient-loaded', onLoaded);
          _tzCloseModal();
          setTimeout(function(){ _tzOpenVisitModal(controlDate); }, 60);
        };
        document.addEventListener('vilda:patient-loaded', onLoaded);
        var b = document.getElementById('saveDataBtnSidebar');
        if (b) { try { b.click(); } catch (_) {} }
        else if (window.VildaDataImportExport && typeof window.VildaDataImportExport.saveUserData === 'function') {
          try { window.VildaDataImportExport.saveUserData({}); } catch (_) {}
        }
      });
    }

    var confirmBtn = card.querySelector('#tzGhConfirm');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function(){
        var curPid = _tzCurrentPatientId();
        if (!curPid) { _tzToast('Najpierw zapisz pacjenta.'); return; }
        var timeEl = card.querySelector('#tzGhTime');
        var durEl = card.querySelector('#tzGhDur');
        var dueTime = (timeEl && timeEl.value) ? timeEl.value : null;
        var durationMin = 20;
        if (durEl) { var dn = parseInt(durEl.value, 10); if (isFinite(dn) && dn >= 5 && dn <= 1440) durationMin = dn; }
        confirmBtn.disabled = true; confirmBtn.style.opacity = '.6';
        // ROZDZIELENIE: nie tworzymy tu punktu terapii — zapisujemy WYŁĄCZNIE wizytę.
        // Gdy karta pasowała do istniejącego punktu, v.ghPointId jest już ustawiony
        // (link do punktu); w przeciwnym razie wizyta idzie bez ghPointId.
        Promise.resolve(_tzSaveVisit(curPid, dueDateISO, dueTime, durationMin, v)).then(function(){
          _tzCloseModal();
          _tzToast('Dodano wizytę kontrolną do Terminarza.');
        }).catch(function(err){
          confirmBtn.disabled = false; confirmBtn.style.opacity = '1';
          logGhIgfWarn('Nie udało się dodać wizyty do Terminarza', err);
          _tzToast('Nie udało się dodać wizyty. Sprawdź, czy jesteś zalogowany.');
        });
      });
    }
  }

  /**
   * Dla dowolnie wybranej daty kontroli (stosowanej w somatrogonie) wyznacza
   * sugerowany dzień rozpoczęcia podawania leku, tak aby iniekcja odbyła
   * się co najmniej 4 dni przed planowaną kontrolą.  Jeżeli wyliczony
   * dzień rozpoczęcia przypada w weekend lub święto, funkcja przesuwa go
   * o maks. 7 dni do najbliższego dnia roboczego.  Nie modyfikuje daty
   * kontroli – użytkownik wybiera ją samodzielnie.
   *
   * @param {Date} ctrlDate Data kontroli
   * @returns {Date} Sugerowana data rozpoczęcia podawania
   */
  function findStartForManual(ctrlDate){
    // dzień startowy = 4 dni przed kontrolą
    let start = addDays(ctrlDate, -4);
    if (!isWorkingDay(start)) {
      for (let i = 1; i <= 7; i++) {
        const earlier = addDays(start, -i);
        if (isWorkingDay(earlier)) { start = earlier; break; }
        const later = addDays(start, i);
        if (isWorkingDay(later)) { start = later; break; }
      }
    }
    return start;
  }

  /**
   * Zwraca sugerowaną datę rozpoczęcia podawania leku (pierwszą iniekcję)
   * dla dowolnie wybranej daty kontroli w somatrogonie (Ngenla). Funkcja
   * zakłada tygodniowe podawanie leku i wyznacza taki dzień w ciągu
   * najbliższych 7 dni od dziś, aby różnica między datą ostatniej
   * iniekcji (4 dni przed kontrolą) a początkiem terapii była wielokrotnością
   * 7 dni. W ten sposób cykl tygodniowy kończy się 4 dni przed kontrolą.
   *
   * @param {Date} ctrlDate Data kontroli
   * @returns {Date} Data pierwszej iniekcji
   */
  function findFirstInjectionStartForManual(ctrlDate){
    // Przy wyliczaniu pierwszej iniekcji korzystamy z daty początku dzisiejszego dnia.
    // Dzięki temu różnica z ctrlMinus4 zawsze będzie liczbą całkowitą (w dniach)
    // i unikniemy przesunięcia o jeden dzień, które może wystąpić, gdy
    // wykorzystamy aktualny czas (z godziną).  Obcinamy również datę
    // startu do początku dnia.
    const todayReal = new Date();
    const today = startOfDay(todayReal);
    const ctrlMinus4 = addDays(ctrlDate, -4);
    const msPerDay = 24*60*60*1000;
    const diffDays = Math.round((ctrlMinus4 - today) / msPerDay);
    // redukuj modulo 7, biorąc pod uwagę ujemne wartości
    let offset = ((diffDays % 7) + 7) % 7;
    // Data startu to początek dzisiejszego dnia + offset dni
    return addDays(today, offset);
  }

  /**
   * Zwraca łańcuch zaleceń dla podanej liczby dni (90 lub 180).  Funkcja
   * korzysta z aktualnych obliczeń przechowywanych w obiekcie
   * window.ghTherapyCalc, który jest aktualizowany w recalc().  Jeżeli
   * przepis nie dotyczy codziennych somatotropin (np. Ngenla, Increlex),
   * funkcja zwraca pusty ciąg znaków.
   *
   * @param {number} days Liczba dni terapii (np. 90 lub 180)
   * @returns {string} Zalecenia w formie wielowierszowego tekstu
   */
  // Polska odmiana słowa „fiolka" zależnie od liczby.
  function _igfVialsPL(n){
    var n10 = n % 10, n100 = n % 100, t = 'fiolek';
    if (n === 1) t = 'fiolka';
    else if (n10 >= 2 && n10 <= 4 && !(n100 >= 12 && n100 <= 14)) t = 'fiolki';
    return n + ' ' + t;
  }
  // Zalecenia dla IGF-1 (Increlex / mekasermina): podawanie 2×/dobę, dawka na podanie
  // w mg (1 miejsce po przecinku = pełna jednostka insulinówki U-100), zapas w fiolkach.
  function buildIgf1Lines(calc, days, ctrlDate){
    if (!calc) return '';
    const perDay = calc.perDayMg;
    const perDose = Math.round((perDay / 2) * 10) / 10;
    const units = Math.round(perDose * 10);
    const mgKgDayStr = fmt(calc.mgKgDay, 3);
    const mgKgDoseStr = fmt(calc.mgKgDay / 2, 3);
    // P-GH-WAZNOSC: liczba fiolek uwzględnia ważność po pierwszym użyciu (vilda_gh_opakowania.js); bez modułu jak dotąd.
    const vials = (function () {
      const vgo = (typeof window !== 'undefined' && window.VildaGhOpakowania)
        ? window.VildaGhOpakowania.policz({ lek: calc.drug, dni: days, mgNaDobe: perDay })
        : null;
      return (vgo && vgo.znany && vgo.sztuki > 0) ? vgo.sztuki : Math.ceil((perDay * days) / 40);
    })();
    const months = Math.round(days / 30);
    const monthsStr = formatMonthsPL(months);
    const dateStr = formatDatePl(ctrlDate);
    const lines = [];
    lines.push(`Increlex (mekasermina) - 2 × ${fmt(perDose,1)} mg na dobę w iniekcjach podskórnych (${units} j. strzykawki insulinowej U-100 na podanie; 1 j. = 0,1 mg).`);
    lines.push(`Aktualna dawka to ${mgKgDayStr} mg/kg/d (${mgKgDoseStr} mg/kg na podanie).`);
    lines.push(`Podawać krótko przed lub po posiłku/przekąsce; przy każdej iniekcji zmieniać miejsce wkłucia.`);
    lines.push(`Objawy niedocukrzenia (hipoglikemii) u dziecka: bladość, zlewne poty, drżenie, osłabienie, uczucie głodu, rozdrażnienie lub senność, kołatanie serca, ból lub zawroty głowy; w cięższych przypadkach splątanie, drgawki, utrata przytomności.`);
    lines.push(`W razie niedocukrzenia, gdy dziecko jest przytomne, proszę niezwłocznie podać mu cukier (np. sok, glukozę). Dziecko powinno zawsze mieć przy sobie coś słodkiego (np. w szkole). W przypadku ciężkiego niedocukrzenia (utrata przytomności, drgawki) należy podać glukagon i wezwać pomoc.`);
    lines.push(`Wydano lek na ${days} dni (${_igfVialsPL(vials)} Increlex 40 mg / 4 ml).`);
    lines.push(`Kontrola za ${monthsStr} w dniu ${dateStr}`);
    return lines.map((l, idx) => `${idx+1}. ${l}`).join('\n');
  }

  function buildGhRecommendation(days){
    try {
      // Uaktualnij obliczenia na wszelki wypadek
      recalc();
    } catch(error){
      logGhIgfWarn('Nie udało się odświeżyć obliczeń przed zbudowaniem zaleceń GH/IGF-1', error);
    }
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (!calc) return '';
    // Jeśli wybrano Ngenla (somatrogon) – generuj dedykowane zalecenia tygodniowe
    if (/^Ngenla/.test(calc.drug)) {
      return buildSomatrogonRecommendation(days);
    }
    // IGF-1 (Increlex / mekasermina): zalecenia BID + jednostki insulinówki.
    if (/Increlex/.test(calc.drug)) {
      const today0 = new Date();
      let ctrl0 = addDays(today0, days);
      if (!isWorkingDay(ctrl0)) {
        for (let i = 1; i <= 7; i++) {
          const e = addDays(ctrl0, -i); if (isWorkingDay(e)) { ctrl0 = e; break; }
          const l = addDays(ctrl0, i); if (isWorkingDay(l)) { ctrl0 = l; break; }
        }
      }
      return buildIgf1Lines(calc, days, ctrl0);
    }
    // Jeżeli preparat nie jest codziennie podawanym GH, nie generujemy zaleceń
    if (!isDailySomatotropinDrug(calc.drug)) return '';
    const drugTokens = calc.drug.split(' ');
    const brand = drugTokens[0];
    // Kawałek opisujący dawkę preparatu (np. "5,3 mg") – używamy dwóch ostatnich elementów
    const mgNumber = drugTokens[1] || '';
    const mgUnit   = drugTokens[2] || '';
    const mgPart   = mgNumber + (mgUnit ? ' ' + mgUnit : '');
    // Liczba ampułek dla wybranej liczby dni
    const units = (days === 90 ? calc.units90 : (days === 180 ? calc.units180 : 0));
    // Formatuj liczby zgodnie z już zdefiniowanymi funkcjami (fmt(), mgPerDayDecimals)
    // Dawka mg/dobę z właściwą liczbą miejsc po przecinku
    const perDayStr    = fmt(calc.perDayMg, mgPerDayDecimals(calc.drug));
    // Dawka mg/kg/d i mg/kg/tydz z dokładnością do 3 miejsc po przecinku
    const mgKgDayStr   = fmt(calc.mgKgDay, 3);
    const mgKgWeekStr  = fmt(calc.mgKgWeek, 3);
    // Liczba miesięcy = dni / 30, zaokrąglona do najbliższej liczby całkowitej
    const months = Math.round(days / 30);
    const monthsStr = formatMonthsPL(months);
    // Data kontroli = bieżąca data + days; używamy lokalnej strefy czasu i unikamy dni wolnych
    const today = new Date();
    let ctrlDate = addDays(today, days);
    // jeżeli data kontroli wypada w weekend lub święto, cofnij ją o maks. 7 dni, aż trafimy na dzień roboczy
    if (!isWorkingDay(ctrlDate)) {
      for (let i = 1; i <= 7; i++) {
        const earlier = addDays(ctrlDate, -i);
        if (isWorkingDay(earlier)) { ctrlDate = earlier; break; }
        const later = addDays(ctrlDate, i);
        if (isWorkingDay(later)) { ctrlDate = later; break; }
      }
    }
    const dateStr = formatDatePl(ctrlDate);
    // Zbuduj poszczególne linie zaleceń
    // Zbuduj cztery linie zaleceń dla codziennie podawanych hormonów wzrostu.
    // Każda linia opisuje odpowiednio sposób podania, aktualną dawkę, liczbę wydanych ampułek
    // oraz termin kontroli.  Na końcu dodajemy numerację, aby spełnić wymaganie
    // enumeracji punktów (1., 2., 3., …) dla każdego preparatu.
    const lines = [];
    lines.push(`${brand} - ${perDayStr} mg na dobę w codziennych wstrzyknięciach podskórnych.`);
    lines.push(`Aktualna dawka hormonu wzrostu to ${mgKgDayStr} mg/kg/d (${mgKgWeekStr} mg/kg/tydz)`);
    lines.push(`Wydano lek na ${days} dni (${formatAmpoulesPL(units)} preparatu ${brand} a ${mgPart})`);
    lines.push(`Kontrola za ${monthsStr} w dniu ${dateStr}`);
    // Dodaj numerację punktów 1., 2., 3., 4.
    const numberedLines = lines.map((l, idx) => `${idx+1}. ${l}`);
    return numberedLines.join('\n');
  }

  /**
   * Buduje zalecenia dla preparatów somatrogonu (Ngenla).  Zalecenia
   * mają formę sześcio‑punktowego planu leczenia, obejmującego dawkę
   * tygodniową, bieżącą dawkę mg/kg/tydzień (jeśli różna od 0,66), liczbę
   * wstrzykiwaczy, termin kontroli oraz zasady postępowania w przypadku
   * pominięcia dawki i zmiany dnia podawania.  Wykorzystuje aktualne
   * wyliczenia z obiektu window.ghTherapyCalc i funkcje obliczające
   * odpowiedni dzień rozpoczęcia terapii i kontrolę.
   *
   * @param {number} days Liczba dni terapii (np. 90 lub 180)
   * @returns {string} Tekst zaleceń z numeracją
   */
  function buildSomatrogonRecommendation(days){
    try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (!calc || !/^Ngenla/.test(calc.drug)) return '';
    // Nazwa preparatu i jego moc (np. „Ngenla 24 mg” → brand="Ngenla", mgPart="24 mg")
    const tokens = calc.drug.split(' ');
    const brand = tokens[0];
    const mgNumber = tokens[1] || '';
    const mgUnit = tokens[2] || '';
    const mgPart = mgNumber + (mgUnit ? ' ' + mgUnit : '');
    // Wylicz mg na tydzień (zaokrąglone) oraz dawkę mg/kg/tydzień
    const perWeekStr = fmt(calc.perWeekMg, 1);
    const mgKgWeekStr = fmt(calc.mgKgWeek, 2);
    // Czy użytkownik zmienił dawkę w polu? Jeżeli nie, nie pokazujemy drugiego punktu
    const defaultWeekly = ngenlaDawkaZalecana(calc.drug);
    const userChanged = (Math.abs(calc.mgKgWeek - defaultWeekly) > 1e-6);
    // Liczba wstrzykiwaczy dla danej liczby dni
    let units;
    if (days === 90) units = calc.units90;
    else if (days === 180) units = calc.units180;
    else units = 0;
    // Ustal dzień rozpoczęcia terapii oraz datę kontroli z uwzględnieniem 4. doby i świąt
    const { startDate: sDate, controlDate: cDate } = findSomatrogonDates(days);
    const months = Math.round(days / 30);
    const monthsStr = formatMonthsPL(months);
    const controlDateStr = formatDatePl(cDate);
    // Buduj numerowane linie zaleceń
    const lines = [];
    // 1. Dawka tygodniowa i sposób podania.  Preparat podawany jest podskórnie
    // w wybraną przez Ciebie porę, zawsze tego samego dnia każdego tygodnia.
    lines.push(`${brand} - ${perWeekStr} mg raz na tydzień. Preparat podaje się podskórnie, tego samego dnia każdego tygodnia, o dowolnej porze dnia.`);
    // P-GH-INIEKCJE-ZALECENIA: dawka większa niż limit jednego wstrzyknięcia — linia o podziale dawki.
    pushDoseSplitLine(lines, calc.drug, calc.perWeekMg);
    // 2. Aktualna dawka mg/kg/tydzień (tylko jeśli zmieniona)
    if (userChanged) {
      lines.push(`Aktualna dawka hormonu wzrostu to ${mgKgWeekStr} mg/kg/tydzień,`);
    }
    // 3. Zapotrzebowanie – wstrzykiwacze
    lines.push(`Wydano lek na ${days} dni (wydano ${formatPensPL(units)} preparatu ${brand} ${mgPart})`);
    // 4. Termin kontroli z uwzględnieniem czwartej doby po podaniu
    lines.push(`Kontrola za ${monthsStr} w dniu ${controlDateStr}`);
    // 5. Pominięta dawka – przystępny opis
    lines.push(`Pominięta dawka: przyjmuj lek zawsze tego samego dnia tygodnia. Jeśli zapomnisz o dawce, podaj ją jak najszybciej w ciągu 3\u00a0dni, a potem wróć do swojego cotygodniowego schematu. Jeśli minęły ponad\u00a03\u00a0dni, pominiętej dawki nie podawaj i zaczekaj na wcześniej ustalony dzień.`);
    // 6. Zmiana dnia podawania – przystępny opis
    lines.push(`Zmiana dnia dawkowania: w razie potrzeby możesz zmienić dzień podawania, ale zadbaj, aby między dwiema kolejnymi dawkami było przynajmniej 3\u00a0dni przerwy. Po wybraniu nowego dnia kontynuuj podawanie raz w tygodniu.`);
    // Dodaj numerację do linii
    const numbered = lines.map((l, idx) => `${idx+1}. ${l}`);
    return numbered.join('\n');
  }

  /**
   * Buduje zalecenia dla somatrogonu (Ngenla) na niestandardową liczbę dni,
   * przy założeniu, że kontrola nastąpi w zadanym dniu kontrolnym.  Funkcja
   * korzysta z bieżących obliczeń zapisanych w window.ghTherapyCalc.
   *
   * @param {number} days Liczba dni leczenia (np. 87)
   * @param {Date} manualControlDate Data kontroli ustalona przez lekarza/pacjenta
   * @returns {string} Ciąg zaleceń w formie wielowierszowej
   */
  function buildSomatrogonManualRecommendation(days, manualControlDate){
    try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (!calc || !/^Ngenla/.test(calc.drug)) return '';
    const tokens = calc.drug.split(' ');
    const brand = tokens[0];
    const mgNumber = tokens[1] || '';
    const mgUnit = tokens[2] || '';
    const mgPart = mgNumber + (mgUnit ? ' ' + mgUnit : '');
    const perWeekStr = fmt(calc.perWeekMg, 1);
    const mgKgWeekStr = fmt(calc.mgKgWeek, 2);
    const defaultWeekly = ngenlaDawkaZalecana(calc.drug);
    const userChanged = (Math.abs(calc.mgKgWeek - defaultWeekly) > 1e-6);
    // Oblicz liczbę wstrzykiwaczy na podstawie liczby dni: zaokrąglamy do pełnych tygodni
    let injections = 0;
    if (days && days>0) {
      injections = Math.ceil(days / 7);
    }
    const unitInfo = drugUnit(calc.drug);
    let totalMg = injections * calc.perWeekMg;
    let units = 0;
    if (unitInfo && unitInfo.mgPerUnit) {
      units = Math.ceil(totalMg / unitInfo.mgPerUnit);
    }
    {
      // P-GH-WAZNOSC: liczba wstrzykiwaczy uwzględnia ważność po pierwszym użyciu.
      const vgo = (typeof window !== 'undefined' && window.VildaGhOpakowania)
        ? window.VildaGhOpakowania.policz({ lek: calc.drug, dni: days, mgNaTydzien: calc.perWeekMg })
        : null;
      if (vgo && vgo.znany && vgo.sztuki > 0) units = vgo.sztuki;
    }
    // Liczba miesięcy ~
    const months = Math.round(days / 30);
    const monthsStr = formatMonthsPL(months);
    const ctrlDateStr = formatDatePl(manualControlDate);
    const lines = [];
    lines.push(`${brand} - ${perWeekStr} mg raz na tydzień. Preparat podaje się podskórnie, tego samego dnia każdego tygodnia, o dowolnej porze dnia.`);
    // P-GH-INIEKCJE-ZALECENIA: dawka większa niż limit jednego wstrzyknięcia — linia o podziale dawki.
    pushDoseSplitLine(lines, calc.drug, calc.perWeekMg);
    if (userChanged) {
      lines.push(`Aktualna dawka hormonu wzrostu to ${mgKgWeekStr} mg/kg/tydzień,`);
    }
    lines.push(`Wydano lek na ${days} dni (wydano ${formatPensPL(units)} preparatu ${brand} ${mgPart})`);
    lines.push(`Kontrola za ${monthsStr} w dniu ${ctrlDateStr}`);
    lines.push(`Pominięta dawka: przyjmuj lek zawsze tego samego dnia tygodnia. Jeśli zapomnisz o dawce, podaj ją jak najszybciej w ciągu 3\u00a0dni, a potem wróć do swojego cotygodniowego schematu. Jeśli minęły ponad\u00a03\u00a0dni, pominiętej dawki nie podawaj i zaczekaj na wcześniej ustalony dzień.`);
    lines.push(`Zmiana dnia dawkowania: w razie potrzeby możesz zmienić dzień podawania, ale zadbaj, aby między dwiema kolejnymi dawkami było przynajmniej 3\u00a0dni przerwy. Po wybraniu nowego dnia kontynuuj podawanie raz w tygodniu.`);
    const numbered = lines.map((l, idx) => `${idx+1}. ${l}`);
    return numbered.join('\n');
  }

  /**
   * Buduje zalecenia dla GH (codziennych somatotropin) lub Ngenla zależnie od
   * aktualnie wybranego preparatu na niestandardową liczbę dni.  Przyjmuje też
   * docelową datę kontroli.  Dla Ngenla deleguje do buildSomatrogonManualRecommendation,
   * dla GH samodzielnie liczy liczbę ampułek i buduje opis.
   *
   * @param {number} days Liczba dni leczenia
   * @param {Date} ctrlDate Data planowanej kontroli
   * @returns {string}
   */
  function buildGhManualRecommendation(days, ctrlDate){
    try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (!calc) return '';
    const drug = calc.drug;
    if (/^Ngenla/.test(drug)) {
      return buildSomatrogonManualRecommendation(days, ctrlDate);
    }
    // IGF-1 (Increlex / mekasermina): zalecenia BID + jednostki insulinówki.
    if (/Increlex/.test(drug)) {
      return buildIgf1Lines(calc, days, ctrlDate);
    }
    // Jeżeli preparat nie jest codzienną somatotropiną, nie generuj zaleceń
    if (!isDailySomatotropinDrug(drug)) return '';
    // Rozbij nazwę preparatu na markę i mg
    const drugTokens = drug.split(' ');
    const brand = drugTokens[0];
    const mgNumber = drugTokens[1] || '';
    const mgUnit   = drugTokens[2] || '';
    const mgPart   = mgNumber + (mgUnit ? ' ' + mgUnit : '');
    // Dawki i przeliczenia
    const perDayStr   = fmt(calc.perDayMg, mgPerDayDecimals(drug));
    const mgKgDayStr  = fmt(calc.mgKgDay, 3);
    const mgKgWeekStr = fmt(calc.mgKgWeek, 3);
    // Wylicz liczbę ampułek na podstawie days
    // mg per day for patient is calc.perDayMg; mg per unit from drugUnit() (vilda_gh_opakowania_dane.js)
    let totalMg = calc.perDayMg * days;
    const unitInfo = drugUnit(drug);
    let units = 0;
    if (unitInfo && unitInfo.mgPerUnit) {
      units = Math.ceil(totalMg / unitInfo.mgPerUnit);
    }
    {
      // P-GH-WAZNOSC: liczba ampułek/wkładów uwzględnia ważność po pierwszym użyciu.
      const vgo = (typeof window !== 'undefined' && window.VildaGhOpakowania)
        ? window.VildaGhOpakowania.policz({ lek: drug, dni: days, mgNaDobe: calc.perDayMg })
        : null;
      if (vgo && vgo.znany && vgo.sztuki > 0) units = vgo.sztuki;
    }
    // Liczba miesięcy i format daty kontroli
    const months = Math.round(days / 30);
    const monthsStr = formatMonthsPL(months);
    const ctrlDateStr = formatDatePl(ctrlDate);
    // Zbuduj cztery linie zaleceń dla codziennie podawanych hormonów wzrostu.
    // Każda linia opisuje kolejno dawkę dzienną, aktualną dawkę w przeliczeniu na masę,
    // liczbę wydanych ampułek i termin kontroli.  Dodaj numerację punktów, aby
    // zalecenia były czytelne i zgodne z wymaganiami użytkownika.
    const lines = [];
    lines.push(`${brand} - ${perDayStr} mg na dobę w codziennych wstrzyknięciach podskórnych.`);
    lines.push(`Aktualna dawka hormonu wzrostu to ${mgKgDayStr} mg/kg/d (${mgKgWeekStr} mg/kg/tydz)`);
    lines.push(`Wydano lek na ${days} dni (${formatAmpoulesPL(units)} preparatu ${brand} a ${mgPart})`);
    lines.push(`Kontrola za ${monthsStr} w dniu ${ctrlDateStr}`);
    const numberedLines = lines.map((l, idx) => `${idx+1}. ${l}`);
    return numberedLines.join('\n');
  }

  /**
   * Kopiuje podany tekst do schowka, korzystając z API Clipboard jeśli jest dostępne,
   * a następnie wyświetla krótki komunikat.  Fallback używa ukrytego pola
   * textarea.  Komunikat pojawia się na dole ekranu i znika po 2,5 s.
   *
   * @param {string} text Tekst do skopiowania
   */
  function copyRecommendationToClipboard(text){
    if (!text) return;
    // P-SCHOWEK-HIS-2: tekst do schowka bez znaków spoza Windows-1250 — HIS zamieniał je w „?" (vilda_schowek.js).
    text = (function (x) {
      var S = (typeof window !== 'undefined') ? window.VildaSchowek : null;
      return (S && typeof S.dlaSystemuSzpitalnego === 'function') ? S.dlaSystemuSzpitalnego(x) : x;
    })(text);
    // P-GH-INIEKCJE-ZALECENIA: ostrzeżenie dla lekarza zamiast zwykłego potwierdzenia.
    const warning = recommendationWarning();
    const notify = function(){ if (warning) showRecommendationWarning(warning); else showGhToast('Zalecenia zostały skopiowane do schowka.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(notify).catch(() => {
        // Fallback w przypadku błędu
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); notify(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
        document.body.removeChild(ta);
      });
    } else {
      // Fallback – starsze przeglądarki
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      document.body.removeChild(ta);
      notify();
    }
  }

  /**
   * Pokazuje krótki komunikat (domyślnie o skopiowaniu zaleceń) przez wspólny moduł dymków.
   *
   * @param {string} message Treść komunikatu
   */
  function showGhToast(message){
    // P-DYMKI: dymek przez jeden moduł (vilda_dymek.js); położenie względem docka i strzałki daje klasa .vilda-dymek,
    // nie style inline.
    (function (tx) {
      var D = (typeof window !== 'undefined') ? window.VildaDymek : null;
      if (D && typeof D.pokaz === 'function') return D.pokaz(tx);
      if (typeof vildaLogAppWarn === 'function') {
        vildaLogAppWarn('dymki', 'Brak modułu dymków (vilda_dymek.js) — komunikat nie został pokazany', null, { tekst: tx });
      }
    })(message || 'Zalecenia zostały skopiowane do schowka.');
  }

  // Programy – zakresy terapeutyczne (GH – w mg/kg/tydz), dawki domyślne w mg/kg/d (poza IGF‑1 i somatrogonem).
  // P-GH-DO-KARTY, etap 2, krok 3 (2026-12-01, D8): liczby, etykiety, preparaty, preparat domyślny i kolejność
  // programów są danymi w vilda_gh_programy_dane.js (VildaGhProgramyDane, wersja 2), przeniesionymi 1:1 ze stałych
  // PROGRAMS, DEFAULT_DRUG_BY_PROGRAM i PROGRAM_ORDER. Karta buduje z nich tę samą tabelę co dawniej (te same klucze,
  // te same liczby co do bitu); siatka kalkulatora pilnuje identycznych wyników. Na index.html ten plik doładowuje się
  // dynamicznie (także przy pierwszym kliknięciu), więc może wykonać się przed plikiem danych: tabela jest wtedy
  // pusta, a wczytajProgramy() uzupełnia ją przy montażu karty. Bez danych karta się nie montuje — zamiast liczyć na
  // zgadywanych wartościach.
  function programyKalkulatora(dane){
    const tabela = {};
    const kolejnosc = [];
    const preparatDomyslny = {};
    const programy = dane && Array.isArray(dane.programy) ? dane.programy : [];
    programy.forEach(p => {
      const def = { label: p.etykieta };
      if (p.zakresGhMgKgTydzien) def.ghWeekRange = p.zakresGhMgKgTydzien;
      if (p.dawkaDomyslnaGhMgKgDobe != null) def.defaultDaily = p.dawkaDomyslnaGhMgKgDobe;
      if (p.zakresIgfMgKgDobe) def.igfDailyRange = p.zakresIgfMgKgDobe;
      if (p.jmNaMg != null) def.iuPerMg = p.jmNaMg;
      def.drugs = p.preparaty;
      tabela[p.kod] = def;
      kolejnosc.push(p.kod);
      preparatDomyslny[p.kod] = p.preparatDomyslny;
    });
    return { PROGRAMS: tabela, PROGRAM_ORDER: kolejnosc, DEFAULT_DRUG_BY_PROGRAM: preparatDomyslny };
  }
  const PROGRAMS = {};
  const PROGRAM_ORDER = [];
  // Map a therapeutic program to its default preparation. When the user switches
  // programs we will automatically select the appropriate preparation from this
  // mapping. These defaults reflect common clinical practice: SNP, SGA and PNN
  // use Omnitrope 10 mg, Turner syndrome (ZT) and PWS use Genotropin 12 mg and
  // IGF‑1 (mecasermin) uses Increlex 40 mg.
  const DEFAULT_DRUG_BY_PROGRAM = {};
  function wczytajProgramy(){
    if (PROGRAM_ORDER.length) return true;
    const zbudowane = programyKalkulatora(window.VildaGhProgramyDane);
    if (!zbudowane.PROGRAM_ORDER.length) return false;
    Object.assign(PROGRAMS, zbudowane.PROGRAMS);
    Object.assign(DEFAULT_DRUG_BY_PROGRAM, zbudowane.DEFAULT_DRUG_BY_PROGRAM);
    PROGRAM_ORDER.push(...zbudowane.PROGRAM_ORDER);
    return true;
  }
  wczytajProgramy();
  // Przelicznik IU na 1 mg dla programu (vilda_gh_programy_dane.js, jmNaMg; dawniej stała 3 dla programów poza IGF-1).
  function iuPerMgProgramu(prog){
    wczytajProgramy();
    const p = PROGRAMS[prog];
    return p && p.iuPerMg != null ? p.iuPerMg : null;
  }

  function fmt(n, d=3){
    if (!isFinite(n)) return '–';
    const x = (d==null ? String(n) : Number(n).toFixed(d));
    // usuń zbędne zera po przecinku
    const trimmed = (d!=null) ? x.replace(/\.?0+$/, '') : x;
    return trimmed.replace('.', ',');
  }
  function num(v){
    const x = parseFloat(v);
    return (isNaN(x) ? null : x);
  }
  function kg(){ // masa pacjenta z karty „Dane użytkownika”
    const el = document.getElementById('weight');
    const w = el ? parseFloat(el.value) : NaN;
    return (isNaN(w) ? null : w);
  }

  function createCard(){
    const card = document.createElement('section');
    card.id = 'ghIgfTherapyCard';
    card.className = 'result-card animate-in'; // szeroka karta jak intakeCard
    card.style.margin = '1rem 0';

    ghIgfSetTrustedHtml(card, `
      <h2 style="text-align:center;">Leczenie hormonem wzrostu / IGF‑1</h2>
      <!-- Zakładki (2026-07-06) — wzorzec z karty otyłości (#obesityCard):
           💊 Leczenie / 📈 Monitorowanie. Sekcja monitorowania (gh_therapy_monitor.js)
           trafia do panelu #ghTabMonPanel. !important — motyw liquid glass (ios26-ui)
           nadpisuje <button>. -->
      <style>
        #ghIgfTherapyCard .gh-tabs{display:flex!important;gap:6px!important;background:#eef4f3!important;border-radius:13px!important;padding:4px!important;margin:14px 0 16px!important;box-shadow:none!important}
        #ghIgfTherapyCard button.gh-tab{flex:1 1 0!important;width:0!important;min-width:0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:7px!important;border:0!important;border-radius:10px!important;padding:10px 8px!important;margin:0!important;font-family:inherit!important;font-size:.9rem!important;font-weight:700!important;color:#33464e!important;background:transparent!important;box-shadow:none!important;cursor:pointer!important;min-height:0!important;height:auto!important;text-transform:none!important;letter-spacing:normal!important}
        #ghIgfTherapyCard button.gh-tab.on{background:#fff!important;color:#00838d!important;box-shadow:0 2px 8px rgba(14,42,48,.08)!important}
        #ghIgfTherapyCard .gh-tab-n{font-size:.68rem;font-weight:800;background:#00838d;color:#fff;border-radius:999px;padding:1px 7px;line-height:1.4}
        /* P-GH-DAWKA-PODAWANA: pole dawki podawanej, linie kroku i zaokrąglenia, komunikat o wstrzykiwaczu. */
        #ghIgfTherapyCard [hidden]{display:none!important}
        #ghIgfTherapyCard .gh-dawka-pole{flex:1 1 220px;min-width:210px}
        #ghIgfTherapyCard .gh-dawka-glowna{font-weight:600}
        #ghVisitCalculation{border-inline-start:3px solid #00838d;background:#eef6f6;border-radius:8px;padding:.65rem .9rem;margin-top:.6rem}
        #ghVisitCalculation strong,#ghVisitCalculation span{display:block}
        #ghVisitCalculation strong{font-size:.85rem;margin-bottom:.2rem}
        #ghIgfTherapyCard .gh-dawka-linia{margin-top:.35rem;font-size:.85rem}
        #ghIgfTherapyCard .gh-dawka-wstrz{margin-top:.5rem}
        #ghIgfTherapyCard .gh-dawka-panel{border:1px solid;border-radius:10px;padding:10px 12px;font-size:.9rem;line-height:1.45}
        #ghIgfTherapyCard .gh-dawka-panel--warn{background:#FAEEDA;border-color:#EF9F27;color:#633806}
        #ghIgfTherapyCard .gh-dawka-panel--info{background:#eaf5f5;border-color:#c6e1e1;color:#14393d}
        #ghIgfTherapyCard .gh-dawka-panel__tytul{display:block;margin-bottom:4px}
        #ghIgfTherapyCard .gh-dawka-panel__przyciski{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem}
        #ghIgfTherapyCard button.gh-dawka-btn{width:auto!important;min-height:44px!important;margin:0!important;padding:0 16px!important;border-radius:10px!important;font-weight:600!important}
        #ghIgfTherapyCard button.gh-dawka-btn--glowny{background:#00838d!important;color:#fff!important;border:none!important}
        #ghIgfTherapyCard button.gh-dawka-btn--drugi{background:#fff!important;color:#00838d!important;border:1px solid #00838d!important}
        @media(max-width:560px){ #ghIgfTherapyCard button.gh-tab{font-size:.8rem!important;padding:9px 5px!important} }
      </style>
      <div class="gh-tabs" role="tablist">
        <button type="button" id="ghTabRecBtn" class="gh-tab on" role="tab" aria-selected="true">💊 Leczenie</button>
        <button type="button" id="ghTabMonBtn" class="gh-tab" role="tab" aria-selected="false">📈 Monitorowanie <span id="ghTabMonCount" class="gh-tab-n">0</span></button>
      </div>
      <div id="ghTabRecPanel" role="tabpanel">
      <div class="flex" style="display:flex; gap:.75rem; flex-wrap:wrap; align-items:flex-end;">
        <label style="flex:1 1 260px; min-width:240px;">
          Program terapeutyczny
          <select id="therProg"></select>
        </label>
        <label style="flex:1 1 260px; min-width:240px;">
          Preparat
          <select id="therDrug"></select>
        </label>
      </div>

      <div class="flex" style="display:flex; gap:.75rem; flex-wrap:wrap; align-items:flex-end; margin-top:.65rem;">
        <!-- P-GH-DAWKA-PODAWANA: pierwsze pole to dawka podawana (mg/dobę; Ngenla mg/tydzień) i ją zapisujemy;
             pole mg/kg to przelicznik. Widoczne dla Omnitrope, Genotropin i Ngenla. -->
        <label id="therDoseAbsContainer" style="flex:1 1 220px; min-width:210px; display:none;">
          <span id="therDoseAbsLabelText" class="gh-dawka-glowna">Dawka podawana (mg/dobę)</span>
          <input type="number" step="0.001" min="0" id="therDailyDoseAbs" placeholder="">
        </label>
        <label id="therDoseContainer" style="flex:1 1 220px; min-width:210px;">
          <span id="therDoseLabelText">Dawka na kg (mg/kg/dobę)</span>
          <input type="number" step="0.001" min="0" id="therDailyDose" placeholder="domyślnie wg programu/preparatu">
        </label>
        <!-- P-GH-INCRELEX-PODANIE: przelicznik na kg dla Increlex w mg/kg na podanie; zapis karty nadal w therDailyDose (mg/kg/d). -->
        <label id="therDoseKgPodContainer" class="gh-dawka-pole" hidden>
          <span>Dawka na kg (mg/kg na podanie)</span>
          <input type="number" step="0.001" min="0" id="therDoseKgPod" placeholder="">
        </label>
        <label style="flex:0 0 160px;">
          Inne dni
          <input type="number" step="1" min="1" id="therCustomDays" placeholder="np. 30">
        </label>
      </div>

      <div id="therDoseStepNote" class="muted gh-dawka-linia"></div>
      <div id="therDoseRoundNote" class="muted gh-dawka-linia" hidden></div>
      <div id="therDoseNote" class="muted" style="margin-top:.35rem;"></div>
      <div id="therWarning" class="plan-warning-card notice-orange" style="display:none; margin-top:.5rem;"></div>
      <div id="therPenNote" class="gh-dawka-wstrz" hidden></div>

      <div id="therSummary" class="result-box" style="margin-top:.8rem;"></div>
      <aside id="ghVisitCalculation" aria-live="polite" hidden>
        <strong data-gh-visit-label></strong>
        <span data-gh-visit-dose></span>
        <span data-gh-visit-supply hidden></span>
      </aside>

      <div class="data-card" style="margin-top:.8rem;">
        <!--
          Podziel kontener wyników na dwie kolumny: lewa wyświetla zapotrzebowanie leku
          (liczbę ampułek/opakowań) na 90\u00a0dni, 180\u00a0dni oraz dowolny okres, a prawa
          zawiera przyciski kopiujące zalecenia na 90 i\u00a0180\u00a0dni.  Prawa kolumna
          jest domyślnie ukryta i pojawia się tylko dla codziennie podawanych
          somatotropin (Omnitrope/Genotropin).  Dzięki flexboxowi obie części
          rozciągają się na równą wysokość.  Przy braku prawej kolumny lewa
          zajmuje 100\u00a0% szerokości.
        -->
        <div class="ther-data-wrapper" style="display:flex; gap:0.8rem; flex-wrap:wrap; align-items:stretch;">
          <!-- Lewa połowa: tabela zapotrzebowania leku -->
          <div class="ther-amounts" id="therAmountsContainer" style="flex:1 1 50%; min-width:220px;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:.6rem; align-items:center;">
              <div><strong>Na 90 dni</strong></div>  <div id="ther90"></div>
              <div><strong>Na 180 dni</strong></div> <div id="ther180"></div>
              <div id="therCustomRow" style="display:contents;">
                <div><strong>Na <span id="therCustomLabel">—</span> dni</strong></div>
                <div id="therCustom"></div>
              </div>
              <!-- Wiersz zapotrzebowania na lek dla ustalonej daty kontroli. Ukrywany
                   domyślnie; gdy użytkownik wybierze datę kontroli w kalendarzu,
                   zostanie wyświetlony. Używamy display:contents, aby zachować
                   spójny układ siatki. Podkreślenie dodawane jest dynamicznie
                   w skrypcie (turkusowa linia pod wierszem). -->
              <div id="therManualRow" style="display:none;">
                <div><strong>Na <span id="therManualLabel">—</span> dni</strong></div>
                <div id="therManual"></div>
              </div>
            </div>
            <small class="muted" id="therOpakNote" style="display:block; margin-top:.4rem;">W obliczeniach zaokrąglamy liczbę w górę.</small>
            <!-- Komunikat o sugerowanym dniu rozpoczęcia podawania leku przy Ngenla -->
            <div id="therStartAdvice" style="margin-top:.5rem;"></div>
          </div>
          <!-- Prawa połowa: przyciski kopiujące zalecenia oraz dodatkowe komunikaty dla Ngenla.
               Ukryta domyślnie; pokazujemy ją dla codziennie podawanych somatotropin
               oraz Ngenla (somatrogon).  Zawiera grupy dla 90 i 180 dni oraz sekcję
               z ustaloną datą kontroli. -->
          <div class="ther-recommendations" id="therRecommendationActions" style="flex:1 1 50%; min-width:220px; flex-direction:column; gap:.6rem; display:none; position:relative; z-index:5;">
            <!-- Grupa zaleceń na 90 dni -->
            <div id="rec90Group" style="display:flex; flex-direction:column; gap:.4rem;">
              <div id="startAdvice90" style="text-align:center; font-weight:600; color: var(--notice-orange);"></div>
              <button type="button" id="copy90days" class="igf-btn btn-icon" style="background:#ffffff !important; color:#000000 !important; border:2px solid var(--secondary) !important;">Wydanie leku na 90 dni – kliknij i skopiuj</button>
              <button type="button" id="tzAdd90" class="igf-btn btn-icon" style="background:#00838d !important; color:#ffffff !important; border:none !important;">Dodaj wizytę kontrolną do Terminarza</button>
            </div>
            <!-- Grupa zaleceń na 180 dni -->
            <div id="rec180Group" style="display:flex; flex-direction:column; gap:.4rem;">
              <div id="startAdvice180" style="text-align:center; font-weight:600; color: var(--notice-orange);"></div>
              <button type="button" id="copy180days" class="igf-btn btn-icon" style="background:#ffffff !important; color:#000000 !important; border:2px solid var(--secondary) !important;">Wydanie leku na 180 dni – kliknij i skopiuj</button>
              <button type="button" id="tzAdd180" class="igf-btn btn-icon" style="background:#00838d !important; color:#ffffff !important; border:none !important;">Dodaj wizytę kontrolną do Terminarza</button>
            </div>
            <!-- Grupa z ustaloną datą kontroli (własny wybór lekarza) -->
            <div id="manualGroup" style="display:none; flex-direction:column; gap:.4rem;">
              <!-- Wyśrodkowana i powiększona etykieta dla pola daty -->
              <label for="manualControlDate" style="font-weight:600; text-align:center; font-size:1.25rem; width:100%; display:block;">Ustalona data kontroli</label>
              <!-- Opakowanie dla niestandardowego kalendarza. Używamy input typu text
                   (readonly), aby uniknąć wbudowanego małego datepickera i
                   wyświetlamy własny kalendarz po kliknięciu -->
              <div id="manualDateWrapper" style="position:relative; width:100%;">
                <!-- Pole daty w trybie tylko do odczytu.  Używamy placeholdera, aby
                     wyświetlić wskazówkę do czasu wyboru daty.  Kolor tekstu ustawiony
                     początkowo na szary (muted), dzięki czemu etykieta jest mniej
                     dominująca. -->
                <input type="text" id="manualControlDate" readonly
                       placeholder="Wybierz dokładną datę kontroli"
                       style="padding:.3rem; width:100%; cursor:pointer; color:#6b7a7a;">
                <!-- Kontener na nasz niestandardowy kalendarz. Początkowo ukryty.
                     Ustawiamy pozycjonowanie absolutne względem opakowania i
                     parametry bottom/left zamiast top, tak aby kalendarz
                     pojawiał się nad polem daty. -->
                <div id="manualDatePicker" class="custom-date-picker"
                     style="display:none; position:absolute; z-index:10020;
                            /* umieszczamy kalendarz powyżej pola daty. Używamy calc, aby dodać niewielką przerwę */
                            bottom:calc(100% + 0.4rem); left:0; background:white;
                            border:1px solid var(--secondary); border-radius:8px;
                            box-shadow:0 4px 12px rgba(0,0,0,0.15);
                            padding:0.5rem;">
                  <!-- Zawartość kalendarza generowana jest dynamicznie w JS -->
                </div>
              </div>
              <div id="manualStartAdvice" style="text-align:center; font-weight:600; color: var(--notice-orange);"></div>
              <!-- Przycisk kopiowania zaleceń z turkusową ramką. Ustawiamy biały
                   kolor tła i czarny tekst, aby nadpisać akcent Liquid iOS26 -->
              <button type="button" id="copyManualDays" class="igf-btn btn-icon" style="display:none; border:2px solid var(--secondary) !important; background:#ffffff !important; color:#000000 !important;">Wydanie leku – kliknij i skopiuj</button>
              <button type="button" id="tzAddManual" class="igf-btn btn-icon" style="display:none; background:#00838d !important; color:#ffffff !important; border:none !important;">Dodaj wizytę kontrolną do Terminarza</button>
            </div>
          </div>
        </div>
      </div>
      <!-- Stały przycisk do monitorowania leczenia GH/IGF‑1.  Umieszczamy go bezpośrednio w karcie
           terapii, aby był zawsze dostępny niezależnie od porządku ładowania plików.  
           Klasa btn-icon centruje zawartość w trybie Liquid\u00a0Glass, a btn-accent nadaje akcent kolorystyczny.  -->
      </div><!-- /ghTabRecPanel -->
      <!-- Panel zakładki Monitorowanie: przycisk „Monitorowanie…" zastąpiła zakładka;
           gh_therapy_monitor.js wstrzykuje tu #ghTherapyMonitorCard. -->
      <div id="ghTabMonPanel" role="tabpanel" style="display:none;"></div>
    `, 'gh-igf:card');
    return card;
  }


  function mountCard(){
    if (document.getElementById('ghIgfTherapyCard')) return;
    if (!wczytajProgramy()) {
      logGhIgfWarn('Brak danych programów GH/IGF-1 (vilda_gh_programy_dane.js) — karta leczenia nie zostanie zbudowana', null);
      return;
    }
    if (!daneDawekGotowe()) {
      logGhIgfWarn('Brak danych dawek GH/IGF-1 (vilda_gh_dawka_dane.js) — karta leczenia nie zostanie zbudowana', null);
      return;
    }
    const where = document.getElementById('igfButtonWrapper');
    if (!where || !where.parentNode) return;
    const card = createCard();
    // wstaw POD przyciskiem „Leczenie hormonem wzrostu / IGF‑1”
    where.parentNode.insertBefore(card, where.nextSibling);
    // Początkowo ukryj kartę, aby pierwszy klik w przycisk pokazywał ją zamiast od razu chować.
    // Bez tego stylu domyślnie display jest pusty (""), co powodowało traktowanie karty jako widocznej
    // i natychmiastowe schowanie przy pierwszym kliknięciu. Ustawiając display na "none" zapewniamy
    // prawidłowe zachowanie przełącznika.
    card.style.display = 'none';

    // Jeśli karta monitorowania GH/IGF już istnieje na stronie, przenieś ją
    // zaraz po nowo utworzonej karcie terapii.  W tej wersji przycisk
    // monitorowania jest wbudowany bezpośrednio w createCard(), więc
    // nie musimy czekać na funkcję ghInjectMonitorToggleButton.  Przeniesienie
    // karty monitorowania tutaj zapewnia, że obie karty znajdują się w
    // oczekiwanym porządku od razu po montażu.
    // Zakładki (2026-07-06): karta monitorowania żyje TERAZ w panelu #ghTabMonPanel
    // (a nie jako karta-siostra). Jeśli monitor już istnieje (np. utworzony przy
    // starcie, zanim karta terapii się zamontowała) — przenieś go do panelu.
    const monitorCard = document.getElementById('ghTherapyMonitorCard');
    const monPanelMount = card.querySelector('#ghTabMonPanel');
    if (monitorCard && monPanelMount && monitorCard.parentNode !== monPanelMount) {
      try {
        monPanelMount.appendChild(monitorCard);
        monitorCard.style.display = ''; // widoczność steruje panel/zakładka
        // Odśwież tabelę + licznik (N) od razu, by badge był poprawny po otwarciu karty.
        if (typeof window.refreshGHTherapyMonitor === 'function') window.refreshGHTherapyMonitor();
      } catch(error) {
        logGhIgfWarn('Nie udało się przenieść karty monitorowania GH/IGF-1 do panelu zakładki', error);
      }
    }

    // wypełnij listy
    const progSel = document.getElementById('therProg');
    const drugSel = document.getElementById('therDrug');
    PROGRAM_ORDER.forEach(key=>{
      const def = PROGRAMS[key];
      if(!def) return;
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = def.label;
      progSel.appendChild(opt);
    });
    // domyślnie wybierz SNP
    progSel.value = 'SNP';
    populateDrugs();

    // Funkcja pomocnicza resetująca dane specyficzne dla pojedynczego preparatu,
    // np. własną liczbę dni (therCustomDays) oraz ustawioną ręcznie datę kontroli.
    // Jest wywoływana przy zmianie programu terapeutycznego lub preparatu,
    // aby nie pozostawiać w tabeli wyników wierszy obliczonych dla poprzedniego wyboru.
    function resetCustomInputs() {
      try {
        // Wyczyść pole „Inne dni” i ukryj odpowiadający wiersz
        const customInp = document.getElementById('therCustomDays');
        if (customInp) customInp.value = '';
        const customRow = document.getElementById('therCustomRow');
        if (customRow) customRow.style.display = 'none';
        const customLabel = document.getElementById('therCustomLabel');
        const customVal = document.getElementById('therCustom');
        if (customLabel) customLabel.textContent = '—';
        if (customVal) customVal.textContent = '—';
        // Wyczyść ręcznie wybraną datę kontroli i ukryj wiersz manualny
        const manualInp = document.getElementById('manualControlDate');
        if (manualInp) {
          manualInp.value = '';
          // Przywróć szary kolor placeholdera po wyczyszczeniu
          try { manualInp.style.color = '#6b7a7a'; } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
        }
        const manualRow = document.getElementById('therManualRow');
        if (manualRow) manualRow.style.display = 'none';
        const manualLabel = document.getElementById('therManualLabel');
        const manualVal = document.getElementById('therManual');
        if (manualLabel) manualLabel.textContent = '—';
        if (manualVal) manualVal.textContent = '';
        // Ukryj komunikat o sugerowanej dacie i przycisk kopiowania dla manualnej daty
        const manualStartAdviceEl = document.getElementById('manualStartAdvice');
        if (manualStartAdviceEl) manualStartAdviceEl.textContent = '';
        const copyManualBtn = document.getElementById('copyManualDays');
        if (copyManualBtn) copyManualBtn.style.display = 'none';
      } catch(error) {
        logGhIgfWarn('Nie udało się wyczyścić ręcznej daty kontroli GH/IGF-1 po zmianie programu', error);
      }
    }

    // listenery
    progSel.addEventListener('change', ()=>{
      resetCustomInputs();
      populateDrugs();
      applyDefaults();
      recalc();
    });
    drugSel.addEventListener('change', ()=>{
      // P-GH-DAWKA-PODAWANA: dawka podawana zostaje przy zmianie wstrzykiwacza w tym samym schemacie.
      const givenBefore = givenDoseBeforeDrugChange();
      resetCustomInputs();
      applyDefaults();
      keepGivenDoseAfterDrugChange(givenBefore);
      recalc();
    });

    const doseInp = document.getElementById('therDailyDose');
    const doseAbsInp = document.getElementById('therDailyDoseAbs');
    const customDays = document.getElementById('therCustomDays');
    // Sygnalizuj, które pole dawki jest aktualnie edytowane (focus/blur)
    doseInp.addEventListener('focus', () => editingPerKg = true);
    doseInp.addEventListener('blur',  () => { editingPerKg = false; recalc(); });
    doseAbsInp.addEventListener('focus', () => editingPerDay = true);
    doseAbsInp.addEventListener('blur',  () => { editingPerDay = false; recalc(); });
    // Funkcje synchronizujące dawkę mg/kg/d ↔ mg/d
    function syncFromPerKg(){
      const wVal = kg();
      const perKg = num(doseInp.value);
      const drugName = document.getElementById('therDrug').value;
      if (isDailySomatotropinDrug(drugName)){
        if (wVal && perKg != null && perKg > 0){
          // Ustal liczbę miejsc po przecinku w mg/d w zależności od preparatu
          const dec = mgPerDayDecimals(drugName);
          if (!editingPerDay) doseAbsInp.value = Number(perKg * wVal).toFixed(dec);
        } else {
          if (!editingPerDay) doseAbsInp.value = '';
        }
      }
    }
    function syncFromPerDay(){
      const wVal = kg();
      const perDay = num(doseAbsInp.value);
      if (isDailySomatotropinDrug(document.getElementById('therDrug').value)){
        if (wVal && perDay != null && perDay > 0){
          if (!editingPerKg) doseInp.value = Number(perDay / wVal).toFixed(3);
        } else {
          if (!editingPerKg) doseInp.value = '';
        }
      }
    }
    // #4: hak globalny — monitor może wymusić świeże przeliczenie karty przed
    // dodaniem punktu (żeby #therDailyDoseAbs i window.ghTherapyCalc były aktualne).
    // Osłonięty try/catch: recalc czyta #therProg bez guardu, a karta może być nieobecna.
    try { if (typeof window !== 'undefined') window.ghRecalcTherapy = function(){ try { if (document.getElementById('therProg')) recalc(); } catch (e) {} }; } catch (e) {}
    // Nasłuchy: aktualizuj pola i przeliczaj wyniki na bieżąco
    // P-GH-DAWKA-PODAWANA: dla preparatów z regułą dawki podawanej pola obsługuje moduł dawki; inaczej jak dotąd.
    doseInp.addEventListener('input', (ev) => { if (!onPerKgInputGivenDose(ev)) syncFromPerKg(); recalc(); });
    doseAbsInp.addEventListener('input', (ev) => { if (!onGivenDoseInput(ev)) syncFromPerDay(); recalc(); });
    customDays.addEventListener('input', recalc);
    installPerDoseKgInput();

    // Live‑sync z wagą
    const wt = document.getElementById('weight');
    if (wt){
      wt.addEventListener('input', recalc);
      wt.addEventListener('change', recalc);
    }

    // Zakładki Leczenie / Monitorowanie (2026-07-06) — wzorzec activateObesityTab
    // z karty otyłości. Przełączają widoczność paneli, klasę .on i aria-selected.
    // Wejście na Monitorowanie odświeża tabelę (renderTherapyTable → licznik #ghTabMonCount).
    const ghTabRecBtn = card.querySelector('#ghTabRecBtn');
    const ghTabMonBtn = card.querySelector('#ghTabMonBtn');
    const ghTabRecPanel = card.querySelector('#ghTabRecPanel');
    const ghTabMonPanel = card.querySelector('#ghTabMonPanel');
    function activateGhTab(which){
      const rec = which === 'rec';
      if (ghTabRecPanel) ghTabRecPanel.style.display = rec ? '' : 'none';
      if (ghTabMonPanel) ghTabMonPanel.style.display = rec ? 'none' : '';
      if (ghTabRecBtn){ ghTabRecBtn.classList.toggle('on', rec); ghTabRecBtn.setAttribute('aria-selected', rec ? 'true' : 'false'); }
      if (ghTabMonBtn){ ghTabMonBtn.classList.toggle('on', !rec); ghTabMonBtn.setAttribute('aria-selected', rec ? 'false' : 'true'); }
      if (!rec) { try { if (typeof window.refreshGHTherapyMonitor === 'function') window.refreshGHTherapyMonitor(); } catch (_) {} }
    }
    if (ghTabRecBtn && ghTabMonBtn && ghTabRecPanel && ghTabMonPanel) {
      ghTabRecBtn.addEventListener('click', function () { activateGhTab('rec'); });
      ghTabMonBtn.addEventListener('click', function () { activateGhTab('mon'); });
      // Udostępnij globalnie — inne moduły (persystencja, deep-link z Terminarza,
      // reset) przełączają zakładkę zamiast dawnego chowania karty monitora.
      try { window.ghActivateTab = activateGhTab; } catch (_) {}
    }

    // Podłącz obsługę przycisków kopiujących zalecenia.  Nasłuch jest
    // dodawany po utworzeniu karty i dotyczy tylko elementów istniejących
    // w szablonie createCard().  Zdarzenia generują tekst zaleceń i
    // kopiują go do schowka, wyświetlając krótki komunikat.
    const copy90Btn  = card.querySelector('#copy90days');
    const copy180Btn = card.querySelector('#copy180days');
    const copyManualBtn = card.querySelector('#copyManualDays');
    const manualDateInp = card.querySelector('#manualControlDate');
    const manualPickerEl = card.querySelector('#manualDatePicker');
    if (copy90Btn) {
      copy90Btn.addEventListener('click', function(){
        const text = buildGhRecommendation(90);
        copyRecommendationToClipboard(text);
      });
    }
    if (copy180Btn) {
      copy180Btn.addEventListener('click', function(){
        const text = buildGhRecommendation(180);
        copyRecommendationToClipboard(text);
      });
    }
    if (manualDateInp) {
      // Aktualizuj zalecenia dla własnej daty kontroli po zmianie pola
      manualDateInp.addEventListener('change', function(){
        try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      });
      // Zainicjuj własny kalendarz dla pola daty
      try {
        setupCustomDatePicker(manualDateInp, manualPickerEl);
      } catch(error) {
        logGhIgfWarn('Nie udało się zainicjalizować kalendarza ręcznej daty kontroli GH/IGF-1', error);
      }
    }
    if (copyManualBtn) {
      copyManualBtn.addEventListener('click', function(){
        // Pobierz liczbę dni i zbuduj zalecenia dla podanej daty kontroli.
        // Dla somatrogonu (Ngenla) odejmujemy 4 dni od różnicy, aby
        // uwzględnić czterodniową przerwę przed badaniem; dla codziennych
        // somatotropin (GH) używamy pełnej różnicy w dniach.
        try {
          const ctrlInput = document.getElementById('manualControlDate');
          if (!ctrlInput || !ctrlInput.value) return;
          const ctrlDate = parseLocalDateInput(ctrlInput.value);
          if (!ctrlDate) return;
          // Obetnij bieżącą datę do północy, aby zapewnić poprawne obliczenie liczby dni.
          const todayReal = new Date();
          const today = startOfDay(todayReal);
          const msPerDay = 24*60*60*1000;
          const diffDays = Math.round((ctrlDate - today) / msPerDay);
          // Pobierz aktualnie wybrany preparat z globalnego stanu; jeśli brak, pozostaw pusty ciąg
          const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
          const currentDrug = calc ? calc.drug || '' : '';
          let therapyDays;
          if (/^Ngenla/.test(currentDrug)) {
            therapyDays = diffDays - 4;
          } else if (isDailySomatotropinDrug(currentDrug)) {
            therapyDays = diffDays;
          } else {
            therapyDays = diffDays;
          }
          if (therapyDays <= 0) {
            // Nie kopiuj jeśli data jest za wczesna
            return;
          }
          const text = buildGhManualRecommendation(therapyDays, ctrlDate);
          copyRecommendationToClipboard(text);
        } catch(error) {
          logGhIgfWarn('Nie udało się zsynchronizować klasy aktywnej przycisku GH/IGF-1', error);
        }
      });
    }

    // ── Integracja z Terminarzem (Etap 1): 3 przyciski „Dodaj do Terminarza" ──
    var tzAdd90 = card.querySelector('#tzAdd90');
    if (tzAdd90) tzAdd90.addEventListener('click', function(){ _tzOpenVisitModal(_tzControlDateForDays(90)); });
    var tzAdd180 = card.querySelector('#tzAdd180');
    if (tzAdd180) tzAdd180.addEventListener('click', function(){ _tzOpenVisitModal(_tzControlDateForDays(180)); });
    var tzAddManualBtn = card.querySelector('#tzAddManual');
    if (tzAddManualBtn) tzAddManualBtn.addEventListener('click', function(){
      try {
        var ctrlInput = document.getElementById('manualControlDate');
        if (!ctrlInput || !ctrlInput.value) { _tzToast('Najpierw wybierz datę kontroli.'); return; }
        var d = parseLocalDateInput(ctrlInput.value);
        if (!d) { _tzToast('Nieprawidłowa data kontroli.'); return; }
        _tzOpenVisitModal(d);
      } catch (error) { logGhIgfWarn('tzAddManual', error); }
    });
    // Widoczność manualnego przycisku „Do Terminarza" mirrorujemy z #copyManualDays
    // (który ma ~8 punktów przełączania w recalc) przez obserwatora atrybutu style.
    var tzManualMirror = card.querySelector('#tzAddManual');
    var copyManualMirror = card.querySelector('#copyManualDays');
    if (tzManualMirror && copyManualMirror) {
      var syncManualTz = function(){ try { tzManualMirror.style.display = copyManualMirror.style.display; } catch (_) {} };
      syncManualTz();
      try { new MutationObserver(syncManualTz).observe(copyManualMirror, { attributes: true, attributeFilter: ['style'] }); } catch (_) {}
    }
    {
      // P-GH-DAWKA-PODAWANA: przyciski w komunikacie o wstrzykiwaczu („zmień preparat” / „zostaw”).
      const penNote = document.getElementById('therPenNote');
      if (penNote) penNote.addEventListener('click', onPenNoteClick);
    }

    // start
    applyDefaults();
    recalc();
    window.VildaGhVisitCalculationUI.bind(card);
    // P-GH-DAWKA-DOMYSLNA (2026-12-01, montaż karty): monitor przenoszony wyżej do zakładki odświeża się, zanim pole
    // Program ma opcje (ustawienie programu kursu nie działa na pustej liście), więc karta do otwarcia zakładki
    // monitorowania pokazywała SNP. Drugie odświeżenie po applyDefaults()/recalc() ustawia program kursu od razu
    // (monitor → ghRecalcTherapy → refreshProposalForProgram).
    try {
      if (typeof window.refreshGHTherapyMonitor === 'function') window.refreshGHTherapyMonitor();
    } catch (_) {}
  }

  function populateDrugs(){
    const prog = document.getElementById('therProg').value;
    const drugSel = document.getElementById('therDrug');
    ghIgfClearHtml(drugSel);
    const list = PROGRAMS[prog].drugs;
    list.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      drugSel.appendChild(opt);
    });
    // Ustaw domyślny preparat w zależności od programu. Gdy wartość z
    // DEFAULT_DRUG_BY_PROGRAM istnieje w bieżącej liście, wybieramy ją;
    // w przeciwnym razie pozostawiamy pierwszy element listy. Dla IGF‑1
    // zachowujemy preferencję na jedyny dostępny preparat.
    let defaultDrug = DEFAULT_DRUG_BY_PROGRAM[prog];
    if (prog === 'IGF-1') {
      defaultDrug = 'Increlex 40 mg';
    }
    if (defaultDrug && list.includes(defaultDrug)) {
      drugSel.value = defaultDrug;
    } else {
      // fallback: wybierz pierwszy element (jeśli jest)
      if (list.length > 0) {
        drugSel.value = list[0];
      }
    }
  }

  function applyDefaults(){
    const prog = document.getElementById('therProg').value;
    const drug = document.getElementById('therDrug').value;
    const doseInp = document.getElementById('therDailyDose');
    const note = document.getElementById('therDoseNote');
    const labelEl = document.getElementById('therDoseLabelText');

    // Wartości domyślne dla dawek w mg/kg/d lub mg/kg/tydz
    let defaultDailyMgPerKg = null;
    let defaultWeeklyMgPerKg = null;
    let noteHtml = '';

    // Dla somatrogonu (Ngenla) posługujemy się dawką tygodniową w polu
    // wprowadzania (mg/kg/tydzień), natomiast w obliczeniach stosujemy
    // przeliczenie na mg/kg/dobę. W pozostałych przypadkach dawka jest
    // podawana w mg/kg/dobę.
    if (prog === 'IGF-1') {
      // IGF‑1 (mekasermina): dawka początkowa 0,04 mg/kg na podanie 2×/dobę (0,08 mg/kg/d), zwiększana do
      // 0,12 mg/kg na podanie (ChPL Increlex, pkt 4.2).
      defaultDailyMgPerKg = igfDawkaPoczatkowaDobowa();
      labelEl.textContent = 'Dawka (mg/kg/dobę)';
      doseInp.placeholder = String(defaultDailyMgPerKg);
      doseInp.value = String(defaultDailyMgPerKg);
      noteHtml = `IGF‑1 (mekasermina): dawka początkowa <strong>0,04&nbsp;mg/kg</strong> na podanie, <strong>2× na dobę</strong>; zwiększanie co 0,04&nbsp;mg/kg do <strong>0,12&nbsp;mg/kg</strong> na podanie — nie więcej (ChPL Increlex, pkt 4.2).`;
    } else if (/^Ngenla/.test(drug)) {
      // Somatrogon (Ngenla) – zalecana dawka 0,66 mg/kg/tydz; ustawiamy tygodniową wartość w polu
      defaultWeeklyMgPerKg = ngenlaDawkaZalecana(drug);
      defaultDailyMgPerKg = defaultWeeklyMgPerKg / 7;
      labelEl.textContent = 'Dawka na kg (mg/kg/tydzień)';
      doseInp.placeholder = String(defaultWeeklyMgPerKg);
      doseInp.value = String(defaultWeeklyMgPerKg);
      noteHtml = `Somatrogon (Ngenla): zalecana dawka <strong>0,66&nbsp;mg/kg/tydz</strong>.`;
    } else {
      // Somatotropina (GH) – dawki w mg/kg/dobę zgodnie z programem
      defaultDailyMgPerKg = PROGRAMS[prog].defaultDaily;
      labelEl.textContent = 'Dawka na kg (mg/kg/dobę)';
      doseInp.placeholder = String(defaultDailyMgPerKg);
      doseInp.value = String(defaultDailyMgPerKg);
      // Use the program label before any parentheses to derive a short
      // program name.  For labels like "SNP (Somatotropinowa niedoczynność przysadki)"
      // this returns "SNP", while for labels without parentheses (e.g. "Zespół Turnera",
      // "Zespół PWS" or "SGA") it returns the full label.  This avoids cutting off
      // parts of names that consist of multiple words (e.g. "Zespół Turnera").
      const progShort = PROGRAMS[prog].label.split(' (')[0];
      noteHtml = `GH (somatotropina) – zalecana dawka dla programu <strong>${progShort}</strong>: <em>${fmt(defaultDailyMgPerKg,3)}&nbsp;mg/kg/d</em>.`;
    }

    // Dodaj informację o zalecanym zakresie dawek dla wybranego programu.  Dla
    // programów GH zakresy są zdefiniowane w ghWeekRange (mg/kg/tydzień);
    // zamieniamy je na mg/kg/dobę poprzez podzielenie przez 7.  Dla IGF‑1
    // zakresy znajdują się w igfDailyRange (mg/kg/d).  Jeśli żaden zakres nie
    // jest dostępny (np. dla preparatów somatrogonu), nie dodajemy
    // dodatkowej etykiety.
    let rangeHtml = '';
    if (prog === 'IGF-1') {
      const p = PROGRAMS[prog];
      if (p && Array.isArray(p.igfDailyRange)) {
        const [minR, maxR] = p.igfDailyRange;
        rangeHtml = ` (${fmt(minR / 2,3)}–${fmt(maxR / 2,3)}\u00a0mg/kg na podanie)`;
      }
    } else if (!/^Ngenla/.test(drug)) {
      // Ngenla: zakres dobowy nie ma zastosowania (dawka tygodniowa, zalecane 0,66 mg/kg/tydz).
      const p = PROGRAMS[prog];
      if (p && Array.isArray(p.ghWeekRange)) {
        const [minW, maxW] = p.ghWeekRange;
        const minD = minW / 7;
        const maxD = maxW / 7;
        rangeHtml = ` (${fmt(minD,3)}–${fmt(maxD,3)}\u00a0mg/kg/d)`;
      }
    }

    // Dodaj zakres do notatki, jeśli istnieje.  Zostawiamy kropkę na końcu
    // pierwotnej notatki i dołączamy zakres jako osobne zdanie w nawiasach.
    ghIgfSetTrustedHtml(note, noteHtml + (rangeHtml || ''), 'gh-igf:note');
    applyGivenDoseDefaults(drug, defaultDailyMgPerKg, defaultWeeklyMgPerKg, kg());
    proposalProg = prog;
    proposalDrug = drug;
  }

  function weekRangeDaily(prog){
    // zwróć [minD, maxD] dla GH programów (mg/kg/d)
    const p = PROGRAMS[prog];
    if (!p || !p.ghWeekRange) return null;
    return [ p.ghWeekRange[0]/7, p.ghWeekRange[1]/7 ];
  }

  // P-GH-DAWKA-PODAWANA (2026-10-05): dawka podawana (mg/dobę; Ngenla mg/tydzień) jest źródłem prawdy po wpisie
  // lekarza, a pole mg/kg jest przelicznikiem. Kotwica w data-vilda-dawka pola therDailyDoseAbs: "kg" (domyślna dawka
  // programu, liczona z masy ciała) albo "podawana" (wpisana, odtworzona z zapisu albo zachowana przy zmianie
  // wstrzykiwacza w tym samym schemacie) — wtedy zmiana masy ciała nie zmienia dawki podawanej. Krok, limit jednego
  // wstrzyknięcia, podział i teksty: vilda_gh_dawka.js + vilda_gh_dawka_dane.js. Bez modułu karta liczy jak dotąd.
  // Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-PODAWANA.
  let givenDoseRounding = null;   // skąd pochodzi ostatnie zaokrąglenie dawki: { pole, wartosc, waga }
  let penNoteKeptKey = '';        // „zostaw” w komunikacie o wstrzykiwaczu dla tego preparatu i tej dawki
  let penNoteLastHtml = '';
  // P-GH-DAWKA-DOMYSLNA (2026-12-01): dopóki lekarz nie wpisał dawki (tryb "kg"), propozycja liczy się z dawki programu
  // na kg dla bieżącej masy, zaokrąglonej do kroku wstrzykiwacza. Dotąd recalc() wpisywał do pola mg/kg przelicznik po
  // zaokrągleniu, a następne przeliczenie brało go jako dawkę: masa wpisywana cyfra po cyfrze (np. 3, potem 33) albo
  // kolejne przeliczenia przy tej samej masie przesuwały propozycję. doctorPerKgDose: mg/kg wpisane przez lekarza bez
  // znanej masy (Increlex: mg/kg/d z pola na podanie), inaczej null = dawka programu. Pole mg/kg nadal pokazuje
  // przelicznik. Zapis stanu karty niesie dawkę podawaną tylko po wpisie lekarza, a w trybie "kg" tylko mg/kg wpisane
  // przez lekarza (propozycja programu — puste pola), więc odtworzona propozycja dalej się przelicza; zapis bez dawki
  // podawanej, z mg/kg (także starszy), odtwarza to mg/kg. Wyczyszczenie pola dawki podawanej cofa wpis lekarza.
  // Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-DOMYSLNA.
  let doctorPerKgDose = null;
  // P-GH-INCRELEX-MASA (2026-12-01): igfGivenEntry — wpis lekarza dla Increlexu w mg na podanie (pole na podanie
  // albo mg/kg na podanie × masa przy wpisie, po zaokrągleniu do kroku, przed limitem; odtworzona dawka podawana).
  // Limit 0,12 mg/kg na podanie (igfDailyFromGivenDose, dawkaNaPodanie) liczy się z niego przy każdej masie. Dotąd po
  // zmianie masy (givenDoseRounding zerowane) limit liczył się z pola, do którego karta sama wpisuje wynik limitu:
  // masa wpisywana cyfra po cyfrze (np. 4, potem 40) zostawiała 0,4 mg na podanie zamiast wpisu. Wpis zostaje, limit
  // obowiązuje przy bieżącej masie (P-GH-INCRELEX-PODANIE). igfGivenEntryFromKg: wpis z pola mg/kg na podanie —
  // komunikat limitu po zmianie masy mówi wtedy o najbliższym kroku, jak dotąd, a nie „Wpisano X mg”.
  // Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INCRELEX-MASA.
  let igfGivenEntry = null;
  let igfGivenEntryFromKg = false;
  // P-GH-DAWKA-DOMYSLNA (2026-12-01, program kursu): proposalProg, proposalDrug — program i lek, dla których
  // applyDefaults() policzyło propozycję. Monitor ustawia program pola na program kursu bez zdarzenia
  // (gh_therapy_monitor.js); dotąd karta pokazywała propozycję i notkę poprzedniego programu, a punkt z karty
  // (ghRecalcTherapy) brał dawkę nowego programu. refreshProposalForProgram() w recalc(): gdy lekarz nic nie wpisał (tryb
  // "kg", doctorPerKgDose == null) i program pola (rhGH, nie IGF-1) różni się od proposalProg, propozycja i notka liczą
  // się od nowa (applyDefaults()) — nie w trakcie wpisywania w pole na kg (editingPerKg, perDoseKgTyping; wtedy przy
  // wyjściu z pola). Wpis lekarza zostaje. Po wyczyszczeniu dawki podawanej pole na kg pokazuje dawkę programu
  // (placeholder z applyDefaults()), jak w świeżej karcie — gdy program i lek pola są te, dla których ją policzono
  // (proposalProg, proposalDrug); inaczej puste jak dotąd. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-DOMYSLNA.
  let proposalProg = '';
  let proposalDrug = '';

  // P-GH-INCRELEX-PODANIE (2026-10-05): Increlex — dawka na podanie 2× na dobę (pole therDailyDoseAbs), przelicznik
  // mg/kg na podanie (therDoseKgPod); zapis karty i punktów nadal w mg/kg/d i mg/d (therDailyDose, doseAbs). Krok 0,1 mg;
  // gdy po zaokrągleniu dawka przekracza 0,12 mg/kg na podanie — w dół do kroku (vilda_gh_dawka.js: dawkaNaPodanie);
  // komunikat liczy od ostatniego wpisu lekarza (givenDoseRounding). Zakres programu (0,04–0,12 mg/kg na podanie)
  // sprawdzany po zaokrągleniu granic do kroku (igfDoseOutOfRange), żeby dawka początkowa 0,04 mg/kg zaokrąglona do
  // 0,1 mg nie była poza zakresem. Wizyta kontrolna (Terminarz): Increlex jako 2 × dawka na podanie i mg/kg na podanie
  // (_tzPerDoseParts). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INCRELEX-PODANIE.
  let igfLoweredDose = null;      // wynik dawkaNaPodanie, gdy dawkę obniżono do limitu 0,12 mg/kg na podanie
  let perDoseKgTyping = false;    // lekarz pisze w polu mg/kg na podanie — nie nadpisujemy go
  function isPerDoseDrug(drug){
    const mod = ghDoseModule();
    const rules = mod && mod.preparat(drug);
    return !!(rules && rules.schemat === 'naPodanie');
  }
  // Pole mg/kg/d albo (Increlex) pole mg/kg na podanie.
  function showPerDoseKgField(perDose, defaultDailyMgPerKg){
    const perKgWrap = document.getElementById('therDoseContainer');
    const perDoseWrap = document.getElementById('therDoseKgPodContainer');
    const perDoseInput = document.getElementById('therDoseKgPod');
    if (perKgWrap) perKgWrap.hidden = !!perDose;
    if (perDoseWrap) perDoseWrap.hidden = !perDose;
    if (perDose && perDoseInput && defaultDailyMgPerKg != null) {
      if (!perDoseKgTyping) perDoseInput.value = String(Number((defaultDailyMgPerKg / 2).toFixed(4)));
    }
  }
  // Dawka dobowa Increlex = 2 × dawka na podanie zaokrąglona do kroku (z limitem 0,12 mg/kg na podanie).
  function igfDailyFromGivenDose(drug, perDayMg, weight){
    const mod = ghDoseModule();
    if (!isPerDoseDrug(drug) || !mod || !(weight > 0)) {
      igfLoweredDose = null;
      return (Math.round((perDayMg / 2) * 10) / 10) * 2;
    }
    const typed = (givenDoseAnchor() === 'podawana' && igfGivenEntry > 0) ? igfGivenEntry
      : (givenDoseAnchor() === 'podawana' && givenDoseRounding && givenDoseRounding.waga === weight)
      ? (givenDoseRounding.pole === 'kg' ? givenDoseRounding.wartosc * weight
        : givenDoseRounding.pole === 'podawana' ? givenDoseRounding.wartosc : null)
      : null;
    const perDose = mod.dawkaNaPodanie(drug, typed > 0 ? typed : perDayMg / 2, weight);
    igfLoweredDose = perDose.obnizono ? perDose : null;
    return perDose.mg != null ? perDose.mg * 2 : perDayMg;
  }
  // Increlex: pole dawki podawanej pokazuje mg na podanie, pola mg/kg — przeliczniki.
  function syncIgfGivenDose(drug, perDayMg, dailyEff, weight){
    if (!isPerDoseDrug(drug) || !weight) return;
    const doseAbsInput = document.getElementById('therDailyDoseAbs');
    const dosePerKgInput = document.getElementById('therDailyDose');
    const perDoseInput = document.getElementById('therDoseKgPod');
    if (!editingPerDay) doseAbsInput.value = String(Number((perDayMg / 2).toFixed(2)));
    if (givenDoseAnchor() === 'podawana') {
      if (!editingPerKg) dosePerKgInput.value = Number(dailyEff).toFixed(4);
    }
    if (perDoseInput) {
      if (!perDoseKgTyping) perDoseInput.value = Number(dailyEff / 2).toFixed(3);
    }
  }
  // Wpis w polu mg/kg na podanie (Increlex).
  function onPerDoseKgInput(ev){
    if (ev && ev.isTrusted === false) return;
    const drug = document.getElementById('therDrug').value;
    const mod = ghDoseModule();
    const perDoseInput = document.getElementById('therDoseKgPod');
    const perKgInput = document.getElementById('therDailyDose');
    const givenInput = document.getElementById('therDailyDoseAbs');
    const weight = kg();
    const perDoseKg = perDoseInput ? num(perDoseInput.value) : null;
    if (!isPerDoseDrug(drug) || !mod) return;
    perKgInput.value = (perDoseKg != null && perDoseKg > 0) ? String(Number((perDoseKg * 2).toFixed(4))) : '';
    if (weight && perDoseKg != null && perDoseKg > 0) {
      const perDose = mod.dawkaNaPodanie(drug, perDoseKg * weight, weight);
      if (perDose.mg != null) {
        if (!editingPerDay) givenInput.value = String(perDose.mg);
        setGivenDoseAnchor('podawana');
        givenDoseRounding = { pole: 'kg', wartosc: perDoseKg, waga: weight };
        igfGivenEntry = perDose.zaokraglone > 0 ? perDose.zaokraglone : perDoseKg * weight;
        igfGivenEntryFromKg = true;
        return;
      }
    }
    setGivenDoseAnchor('kg');
    givenDoseRounding = null;
    igfGivenEntry = null;
    igfGivenEntryFromKg = false;
    doctorPerKgDose = (perDoseKg != null && perDoseKg > 0) ? perDoseKg * 2 : null;
  }
  // Czy dawka IGF-1 jest poza zakresem programu; dla Increlex granice zaokrąglone do kroku wstrzyknięcia.
  function igfDoseOutOfRange(drug, dailyEff, minDaily, maxDaily, weight, perDayMg){
    const mod = ghDoseModule();
    if (!isPerDoseDrug(drug) || !mod || !(weight > 0)) return dailyEff < minDaily || dailyEff > maxDaily;
    const low = mod.zaokraglij(drug, (minDaily / 2) * weight).mg;
    const high = mod.dawkaNaPodanie(drug, (maxDaily / 2) * weight, weight).mg;
    if (low == null || high == null) return dailyEff < minDaily || dailyEff > maxDaily;
    return perDayMg / 2 < low - 1e-9 || perDayMg / 2 > high + 1e-9;
  }
  function installPerDoseKgInput(){
    const perDoseInput = document.getElementById('therDoseKgPod');
    if (!perDoseInput) return;
    perDoseInput.addEventListener('focus', () => (perDoseKgTyping = true));
    perDoseInput.addEventListener('blur', () => { perDoseKgTyping = false; recalc(); });
    perDoseInput.addEventListener('input', (ev) => { onPerDoseKgInput(ev); recalc(); });
  }
  // P-GH-INIEKCJE-ZALECENIA (2026-10-06): zalecenia dla pacjenta i liczba iniekcji w tabeli zapotrzebowania
  // uwzględniają limit jednego wstrzyknięcia i podział dawki (vilda_gh_dawka.js: iniekcje, liniaPodzialu,
  // ostrzezenieZalecen). Bez modułu jak dotąd. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INIEKCJE-ZALECENIA.
  function injectionsText(drug, perWeekMg, injections){
    const mod = ghDoseModule();
    return (mod && typeof mod.iniekcje === 'function') ? mod.iniekcje(drug, perWeekMg, injections).tekst : formatInjectionsPL(injections);
  }
  function pushDoseSplitLine(lines, drug, perWeekMg){
    const mod = ghDoseModule();
    const line = (mod && typeof mod.liniaPodzialu === 'function') ? mod.liniaPodzialu(drug, perWeekMg) : '';
    if (line) lines.push(line);
  }
  // Dawka jednego podania: Ngenla — tygodniowa, Increlex — na podanie, pozostałe — dobowa.
  function givenDoseOf(calc){
    if (!calc) return null;
    return /^Ngenla/.test(calc.drug) ? calc.perWeekMg : isPerDoseDrug(calc.drug) ? calc.perDayMg / 2 : calc.perDayMg;
  }
  function recommendationWarning(){
    const mod = ghDoseModule();
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    return (mod && calc && typeof mod.ostrzezenieZalecen === 'function') ? mod.ostrzezenieZalecen(calc.drug, givenDoseOf(calc)) : '';
  }
  function showRecommendationWarning(text){
    const D = (typeof window !== 'undefined') ? window.VildaDymek : null;
    if (D && typeof D.pokaz === 'function') D.pokaz(text, { ton: 'blad', czas: 8000, poz: 'prawo' });
    else showGhToast(text);
  }
  function ghDoseModule(){
    return (typeof window !== 'undefined' && window.VildaGhDawka) ? window.VildaGhDawka : null;
  }
  function hasGivenDoseRules(drug){
    const mod = ghDoseModule();
    return !!(mod && mod.preparat(drug));
  }
  function givenDoseAnchor(){
    const input = document.getElementById('therDailyDoseAbs');
    return (input && input.dataset && input.dataset.vildaDawka) || '';
  }
  function setGivenDoseAnchor(anchor){
    const input = document.getElementById('therDailyDoseAbs');
    if (input && input.dataset) input.dataset.vildaDawka = anchor;
  }
  function penNoteKey(drug, amount){
    return drug + '|' + Number(amount).toFixed(4);
  }
  // Dawka mg/kg, z której liczy recalc(): przy kotwicy „podawana” wynika z dawki podawanej i masy ciała.
  function currentDosePerKg(){
    const drug = document.getElementById('therDrug').value;
    const perKg = num(document.getElementById('therDailyDose').value);
    if (!hasGivenDoseRules(drug)) return perKg;
    // Tryb "kg": dawka programu (null) albo mg/kg wpisane przez lekarza bez znanej masy.
    if (givenDoseAnchor() !== 'podawana') return doctorPerKgDose;
    const given = num(document.getElementById('therDailyDoseAbs').value);
    const weight = kg();
    // Increlex: dawka podawana to dawka na podanie — dobowa jest dwa razy większa.
    return (given != null && given > 0 && weight && weight > 0) ? (given * (isPerDoseDrug(drug) ? 2 : 1)) / weight : perKg;
  }
  // Wpis w polu mg/kg: dawka podawana = mg/kg × masa, zaokrąglona do kroku wstrzykiwacza.
  // Zwraca true, gdy moduł dawki obsłużył zdarzenie (wtedy bez dawnej synchronizacji pól).
  function refreshProposalForProgram(){
    const prog = document.getElementById('therProg').value;
    if (!editingPerKg && !perDoseKgTyping && proposalProg !== '' && proposalProg !== prog
      && proposalProg !== 'IGF-1' && prog !== 'IGF-1' && PROGRAMS[prog]
      && doctorPerKgDose == null && givenDoseAnchor() !== 'podawana'
      && hasGivenDoseRules(document.getElementById('therDrug').value)) {
      applyDefaults();
    }
  }
  function onPerKgInputGivenDose(ev){
    const mod = ghDoseModule();
    const drug = document.getElementById('therDrug').value;
    if (!mod || !mod.preparat(drug)) return false;
    if (ev && ev.isTrusted === false) return true;
    const perKgInput = document.getElementById('therDailyDose');
    const givenInput = document.getElementById('therDailyDoseAbs');
    const weight = kg();
    const perKg = num(perKgInput.value);
    if (weight && perKg != null && perKg > 0) {
      const rounded = mod.zaokraglij(drug, perKg * weight);
      if (rounded.mg != null) {
        if (!editingPerDay) givenInput.value = String(rounded.mg);
        setGivenDoseAnchor('podawana');
        givenDoseRounding = { pole: 'kg', wartosc: perKg, waga: weight };
        return true;
      }
    }
    setGivenDoseAnchor('kg');
    givenDoseRounding = null;
    doctorPerKgDose = (perKg != null && perKg > 0) ? perKg : null;
    return true;
  }
  // Wpis w polu dawki podawanej: kotwica „podawana”, pole mg/kg jako przelicznik.
  function onGivenDoseInput(ev){
    const mod = ghDoseModule();
    const drug = document.getElementById('therDrug').value;
    if (!mod || !mod.preparat(drug)) return false;
    const perKgInput = document.getElementById('therDailyDose');
    const givenInput = document.getElementById('therDailyDoseAbs');
    const weight = kg();
    const given = num(givenInput.value);
    const hasGiven = given != null && given > 0;
    const perDose = isPerDoseDrug(drug);
    const perDoseInput = document.getElementById('therDoseKgPod');
    // Wyczyszczenie pola dawki podawanej cofa wpis lekarza (wraca propozycja programu).
    if (hasGiven) setGivenDoseAnchor('podawana');
    else { setGivenDoseAnchor('kg'); doctorPerKgDose = null; }
    igfGivenEntry = (hasGiven && perDose) ? given : null;
    igfGivenEntryFromKg = false;
    givenDoseRounding = (hasGiven && !(ev && ev.isTrusted === false)) ? { pole: 'podawana', wartosc: given, waga: weight } : null;
    if (!editingPerKg) {
      // Po wyczyszczeniu dawki podawanej: dawka programu (placeholder), gdy policzono ją dla tego programu i leku.
      perKgInput.value = (weight && hasGiven) ? Number((given * (perDose ? 2 : 1)) / weight).toFixed(perDose ? 4 : 3)
        : hasGiven ? ''
        : (proposalProg === document.getElementById('therProg').value && proposalDrug === drug) ? perKgInput.placeholder : '';
    }
    if (perDose && perDoseInput) {
      if (!perDoseKgTyping) perDoseInput.value = (weight && hasGiven) ? Number(given / weight).toFixed(3) : '';
    }
    return true;
  }
  // Część applyDefaults(): pole dawki podawanej (widoczne dla codziennych somatotropin i Ngenla z modułem dawki)
  // i jego wartość domyślna z dawki programu.
  function applyGivenDoseDefaults(drug, defaultDailyMgPerKg, defaultWeeklyMgPerKg, weight){
    const doseAbsWrap  = document.getElementById('therDoseAbsContainer');
    const doseAbsInput = document.getElementById('therDailyDoseAbs');
    const labelEl = document.getElementById('therDoseAbsLabelText');
    const mod = ghDoseModule();
    const weekly = /^Ngenla/.test(drug);
    const perDose = isPerDoseDrug(drug);
    givenDoseRounding = null;
    penNoteKeptKey = '';
    igfLoweredDose = null;
    doctorPerKgDose = null;
    igfGivenEntry = null;
    igfGivenEntryFromKg = false;
    setGivenDoseAnchor('kg');
    showPerDoseKgField(perDose, defaultDailyMgPerKg);
    if (isDailySomatotropinDrug(drug) || ((weekly || perDose) && mod && mod.preparat(drug))) {
      doseAbsWrap.style.display = '';
      if (labelEl) {
        labelEl.textContent = perDose ? 'Dawka na podanie, 2× na dobę (mg)'
          : weekly ? 'Dawka podawana (mg/tydzień)' : 'Dawka podawana (mg/dobę)';
      }
      if (weight && defaultDailyMgPerKg != null) {
        const amount = perDose ? (defaultDailyMgPerKg * weight) / 2 : weekly ? defaultWeeklyMgPerKg * weight : defaultDailyMgPerKg * weight;
        const rounded = (mod && mod.preparat(drug))
          ? (perDose ? mod.dawkaNaPodanie(drug, amount, weight).mg : mod.zaokraglij(drug, amount).mg)
          : null;
        if (!editingPerDay) doseAbsInput.value = (rounded != null) ? String(rounded) : Number(amount).toFixed(mgPerDayDecimals(drug));
      } else {
        if (!editingPerDay) doseAbsInput.value = '';
      }
    } else {
      doseAbsWrap.style.display = 'none';
      if (!editingPerDay) doseAbsInput.value = '';
    }
  }
  // Przed zmianą preparatu: dawka podawana, jeśli jest kotwicą.
  function givenDoseBeforeDrugChange(){
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (!calc || !calc.drug || givenDoseAnchor() !== 'podawana') return null;
    const weekly = /^Ngenla/.test(calc.drug);
    return { lek: calc.drug, A: weekly ? calc.perWeekMg : calc.perDayMg };
  }
  // Po zmianie preparatu w tym samym schemacie: ta sama dawka podawana, zaokrąglona do kroku nowego wstrzykiwacza.
  function keepGivenDoseAfterDrugChange(before){
    const mod = ghDoseModule();
    const drug = document.getElementById('therDrug').value;
    if (!before || !mod || !mod.preparat(drug) || !mod.preparat(before.lek)
      || mod.preparat(drug).schemat !== mod.preparat(before.lek).schemat || !(before.A > 0)) return;
    const rounded = mod.zaokraglij(drug, before.A);
    if (rounded.mg != null) {
      document.getElementById('therDailyDoseAbs').value = String(rounded.mg);
      setGivenDoseAnchor('podawana');
      givenDoseRounding = rounded.zaokraglono ? { pole: 'zmiana', wartosc: before.A, waga: kg() } : null;
    }
  }
  function switchDrug(drug){
    const select = document.getElementById('therDrug');
    if (!select || !Array.from(select.options || []).some((o) => o.value === drug)) return;
    select.value = drug;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // Ngenla z modułem dawki: pole dawki podawanej pokazuje mg/tydzień, pole mg/kg — przelicznik przy kotwicy „podawana”.
  function syncNgenlaGivenDose(drug, perWeekMg, weeklyEff, weight){
    if (!/^Ngenla/.test(drug) || !hasGivenDoseRules(drug) || !weight) return;
    const doseAbsInput = document.getElementById('therDailyDoseAbs');
    const dosePerKgInput = document.getElementById('therDailyDose');
    if (!editingPerDay) doseAbsInput.value = String(Number(perWeekMg.toFixed(2)));
    if (givenDoseAnchor() === 'podawana') {
      if (!editingPerKg) dosePerKgInput.value = Number(weeklyEff).toFixed(3);
    }
  }
  // Czy dawka Ngenla różni się od zalecanych 0,66 mg/kg/tydz (z modułem: po zaokrągleniu do kroku wstrzykiwacza).
  function ngenlaDoseDiffersFromRecommended(drug, doseVal, perWeekMg, weeklyEff, weight){
    const mod = ghDoseModule();
    if (mod && mod.preparat(drug) && weight > 0) {
      const recommended = mod.zaokraglij(drug, ngenlaDawkaZalecana(drug) * weight).mg;
      return recommended != null && Math.abs(perWeekMg - recommended) > 1e-6;
    }
    const zalecana = ngenlaDawkaZalecana(drug);
    return doseVal != null && Math.abs(doseVal - zalecana) > 1e-6 && Math.abs(weeklyEff - zalecana) > 1e-6;
  }
  function ngenlaSummaryBadges(drug, perWeekMg, weeklyEff, dailyEff, perDayMg, iuPart){
    const mod = ghDoseModule();
    if (!mod || !mod.preparat(drug)) {
      return `<span class="whr-badge">${fmt(dailyEff,3)} mg/kg/d</span>
          <span class="whr-badge">= ${fmt(weeklyEff,3)} mg/kg/tydz${iuPart}</span>
          <span class="whr-badge">${fmt(perDayMg,3)} mg/d</span>`;
    }
    const split = mod.podzial(drug, perWeekMg);
    return `<span class="whr-badge">${fmt(weeklyEff,3)} mg/kg/tydz</span>` + (split.wstrzykniec ? `
          <span class="whr-badge">${_tzEsc(mod.opisCzesci(split.czesci))}</span>` : '');
  }
  function penNotePanelHtml(msg){
    let html = `<div role="status" class="gh-dawka-panel gh-dawka-panel--${msg.rodzaj === 'warn' ? 'warn' : 'info'}"><strong class="gh-dawka-panel__tytul">${_tzEsc(msg.tytul)}</strong><span>${_tzEsc(msg.tekst)}</span>`;
    if (msg.przyciski && msg.przyciski.length) {
      html += '<div class="gh-dawka-panel__przyciski">';
      msg.przyciski.forEach(function (btn, i) {
        html += `<button type="button" class="igf-btn gh-dawka-btn gh-dawka-btn--${i === 0 ? 'glowny' : 'drugi'}" data-gh-dawka="${_tzEsc(btn.akcja)}" data-gh-lek="${_tzEsc(btn.lek)}">${_tzEsc(btn.etykieta)}</button>`;
      });
      html += '</div>';
    }
    return html + '</div>';
  }
  // Linie kroku i zaokrąglenia oraz komunikat o wstrzykiwaczu pod polami dawki.
  function updateGivenDoseNotes(drug, prog, weight, perDayMg, perWeekMg){
    const mod = ghDoseModule();
    const stepNote = document.getElementById('therDoseStepNote');
    const roundNote = document.getElementById('therDoseRoundNote');
    const penNote = document.getElementById('therPenNote');
    if (!mod || !mod.preparat(drug)) {
      if (stepNote) stepNote.textContent = '';
      if (roundNote) { roundNote.hidden = true; roundNote.textContent = ''; }
      if (penNote) { penNote.hidden = true; ghIgfClearHtml(penNote); }
      penNoteLastHtml = '';
      return;
    }
    const amount = /^Ngenla/.test(drug) ? perWeekMg : isPerDoseDrug(drug) ? perDayMg / 2 : perDayMg;
    if (stepNote) stepNote.textContent = mod.opisKroku(drug);
    if (givenDoseRounding && givenDoseRounding.waga !== weight) givenDoseRounding = null;
    const roundText = (givenDoseRounding && !igfLoweredDose) ? mod.opisZaokraglenia(drug, givenDoseRounding, weight) : '';
    if (roundNote) { roundNote.textContent = roundText; roundNote.hidden = !roundText; }
    if (!penNote) return;
    const msg = igfLoweredDose
      ? mod.komunikatObnizenia(drug, igfLoweredDose, weight, givenDoseRounding
        || (igfGivenEntry > 0 && !igfGivenEntryFromKg && givenDoseAnchor() === 'podawana'
          ? { pole: 'podawana', wartosc: igfGivenEntry } : null))
      : mod.komunikat(drug, amount, { pozostaw: penNoteKeptKey === penNoteKey(drug, amount) });
    if (msg) {
      const html = penNotePanelHtml(msg);
      if (html !== penNoteLastHtml) { ghIgfSetTrustedHtml(penNote, html, 'gh-igf:penNote'); penNoteLastHtml = html; }
      penNote.hidden = false;
    } else {
      penNote.hidden = true;
      ghIgfClearHtml(penNote);
      penNoteLastHtml = '';
    }
  }
  function onPenNoteClick(ev){
    const btn = (ev.target && ev.target.closest) ? ev.target.closest('button[data-gh-dawka]') : null;
    if (!btn) return;
    const action = btn.getAttribute('data-gh-dawka');
    const drug = btn.getAttribute('data-gh-lek') || '';
    const calc = (typeof window !== 'undefined') ? window.ghTherapyCalc : null;
    if (action === 'zmien') switchDrug(drug);
    else if (action === 'zostaw' && calc && calc.drug === drug) {
      penNoteKeptKey = penNoteKey(drug, /^Ngenla/.test(drug) ? calc.perWeekMg : calc.perDayMg);
      recalc();
    }
  }
  // Oś czasu: Increlex jako 2 × dawka na podanie i mg/kg na podanie.
  function _tzPerDoseParts(v){
    const mod = ghDoseModule();
    return (isPerDoseDrug(v.drug) && mod && v.mgDay != null && v.mgKgDay != null)
      ? ['2 × ' + mod.fmt(v.mgDay / 2) + ' mg na dobę', mod.fmt(v.mgKgDay / 2) + ' mg/kg na podanie']
      : null;
  }
  // Oś czasu: dawka punktu w jednostce punktu (Ngenla — mg/tydz i mg/kg/tydz).
  function _tzDoseText(v){
    const perDose = _tzPerDoseParts(v);
    if (perDose) return perDose[0] + ' (' + perDose[1] + ')';
    if (/tydz/.test(v.doseUnit || '')) {
      return (v.mgDay != null)
        ? _tzFmtNum(v.mgDay * 7, 1) + ' mg/tydz (' + _tzFmtNum(v.mgKgDay, 3) + ' mg/kg/tydz)'
        : _tzFmtNum(v.mgKgDay, 3) + ' mg/kg/tydz';
    }
    return _tzFmtNum(v.mgKgDay, 3) + ' mg/kg/d' + (v.mgDay != null ? (' (' + _tzFmtNum(v.mgDay, 2) + ' mg/d)') : '');
  }
  function _tzDoseLine(v){
    const perDose = _tzPerDoseParts(v);
    if (perDose) return perDose[0] + ' · ' + perDose[1];
    if (/tydz/.test(v.doseUnit || '')) {
      return (v.mgDay != null ? _tzFmtNum(v.mgDay * 7, 1) + ' mg/tydz · ' : '') + _tzFmtNum(v.mgKgDay, 3) + ' mg/kg/tydz';
    }
    return _tzFmtNum(v.mgKgDay, 3) + ' ' + (v.doseUnit || 'mg/kg/d') + (v.mgDay != null ? (' · ' + _tzFmtNum(v.mgDay, 2) + ' mg/d') : '');
  }
function recalc(){
    refreshProposalForProgram();
    const warnBox = document.getElementById('therWarning');
    const summary = document.getElementById('therSummary');
    const out90 = document.getElementById('ther90');
    const out180 = document.getElementById('ther180');
    const outC = document.getElementById('therCustom');
    const labC = document.getElementById('therCustomLabel');

    const prog = document.getElementById('therProg').value;
    const drug = document.getElementById('therDrug').value;
    const doseVal = currentDosePerKg();
    const customDays = num(document.getElementById('therCustomDays').value);
    const w = kg();

    // minimal validation: require weight
    if (!w || w <= 0){
      window.VildaGhVisitCalculationUI.update(null);
      ghIgfSetTrustedHtml(summary, `<p>Uzupełnij <strong>wagę</strong> w sekcji „Dane użytkownika”, aby zobaczyć dawki.</p>`, 'gh-igf:summary');
      out90.textContent = '—';
      out180.textContent = '—';
      outC.textContent = '—';
      labC.textContent = customDays ? String(customDays) : '—';
      warnBox.style.display = 'none';
      return;
    }

    // Determine base daily (mg/kg/d) and weekly (mg/kg/tydz) dose based on drug/program
    let daily;   // mg/kg/d
    let weekly;  // mg/kg/tydz
    if (/^Ngenla/.test(drug)) {
      // Ngenla: input is mg/kg/week
      if (doseVal == null || doseVal <= 0) {
        weekly = ngenlaDawkaZalecana(drug);
      } else {
        weekly = doseVal;
      }
      daily = weekly / 7;
    } else if (prog === 'IGF-1') {
      // IGF‑1: input is mg/kg/day
      if (doseVal == null || doseVal <= 0) {
        daily = igfDawkaPoczatkowaDobowa();
      } else {
        daily = doseVal;
      }
      weekly = daily * 7;
    } else {
      // GH daily: input is mg/kg/day
      if (doseVal == null || doseVal <= 0) {
        daily = PROGRAMS[prog].defaultDaily;
      } else {
        daily = doseVal;
      }
      weekly = daily * 7;
    }

    // Per-patient mg/day and mg/week (before rounding)
    const perKgWeek_mg = weekly;
    const perKgWeek_IU = (iuPerMgProgramu(prog) == null ? null : perKgWeek_mg * iuPerMgProgramu(prog));
    let perDay_mg = daily * w;
    let perWeek_mg = perKgWeek_mg * w;

    // === ROUNDING OF PATIENT'S DOSE ===
    let step = null;
    let weeklyDose = false;
    switch (drug) {
      case 'Omnitrope 5 mg':    step = 0.05; break;
      case 'Omnitrope 10 mg':   step = 0.1;  break;
      case 'Genotropin 5,3 mg': step = 0.05; break;
      case 'Genotropin 12 mg':  step = 0.15; break;
      case 'Ngenla 24 mg':      step = 0.2; weeklyDose = true; break;
      case 'Ngenla 60 mg':      step = 0.5; weeklyDose = true; break;
      case 'Increlex 40 mg':    step = null; break;
    }
    function roundTo(val, st){ return Math.round(val / st) * st; }
    if (step) {
      if (weeklyDose) {
        perWeek_mg = roundTo(perWeek_mg, step);
        perDay_mg = perWeek_mg / 7;
      } else {
        perDay_mg = roundTo(perDay_mg, step);
        perWeek_mg = perDay_mg * 7;
      }
    }
    // === END ROUNDING ===

    // IGF-1 (Increlex): dawkę NA PODANIE zaokrąglamy do 0,1 mg — to pełna jednostka
    // strzykawki insulinowej U-100 (10 mg/ml → 1 j. = 0,1 mg). Dobowa = 2 × na podanie.
    // P-GH-INCRELEX-PODANIE: z modułem dawki także limit 0,12 mg/kg na podanie.
    if (prog === 'IGF-1') {
      perDay_mg = igfDailyFromGivenDose(drug, perDay_mg, w);
      perWeek_mg = perDay_mg * 7;
    }

    // Effective dose in mg/kg/day and mg/kg/week after rounding
    let dailyEff;
    let weeklyEff;
    if (/^Ngenla/.test(drug)) {
      weeklyEff = (w ? (perWeek_mg / w) : weekly);
      dailyEff = weeklyEff / 7;
    } else if (prog === 'IGF-1') {
      dailyEff = w ? perDay_mg / w : daily;
      weeklyEff = dailyEff * 7;
    } else {
      dailyEff = (w ? (perDay_mg / w) : daily);
      weeklyEff = dailyEff * 7;
    }

    // Synchronize inputs for daily somatotropin drugs
    if (isDailySomatotropinDrug(drug)) {
      const doseAbsInput  = document.getElementById('therDailyDoseAbs');
      const dosePerKgInput= document.getElementById('therDailyDose');
      if (w) {
        // określ liczbę miejsc po przecinku dla mg/d w zależności od preparatu
        const dec = mgPerDayDecimals(drug);
        if (!editingPerDay) doseAbsInput.value  = Number(perDay_mg).toFixed(dec);
        if (!editingPerKg)  dosePerKgInput.value= Number(dailyEff).toFixed(3);
      }
    }
    syncNgenlaGivenDose(drug, perWeek_mg, weeklyEff, w);
    syncIgfGivenDose(drug, perDay_mg, dailyEff, w);

    // Warnings based on effective dose
    let warn = '';
    if (prog === 'IGF-1') {
      const [minD, maxD] = PROGRAMS['IGF-1'].igfDailyRange;
      if (igfDoseOutOfRange(drug, dailyEff, minD, maxD, w, perDay_mg)) {
        warn = `Dawka <strong>${fmt(dailyEff / 2,3)} mg/kg na podanie</strong> jest <strong>poza zakresem</strong> programu IGF‑1 (<em>${fmt(minD / 2,2)}–${fmt(maxD / 2,2)} mg/kg na podanie</em>).`;
      }
    } else if (/^Ngenla/.test(drug)) {
      // Ostrzeżenie dla Ngenla tylko wtedy, gdy dawka różni się od zalecanych 0,66 mg/kg/tydz (po zaokrągleniu
      // do kroku wstrzykiwacza, jeśli moduł dawki zna preparat).
      if (ngenlaDoseDiffersFromRecommended(drug, doseVal, perWeek_mg, weeklyEff, w)) {
        warn = `Ngenla: zalecana dawka to <strong>0,66&nbsp;mg/kg/tydz</strong> (u Ciebie: <em>${fmt(weeklyEff,3)}&nbsp;mg/kg/tydz</em>).`;
      }
    } else {
      const rng = weekRangeDaily(prog);
      if (rng) {
        if (dailyEff < rng[0] || dailyEff > rng[1]) {
          // Nazwa programu z pola formularza idzie do HTML — zawsze escapowana (CodeQL, #1147).
          warn = `Efektywna dawka <strong>${fmt(dailyEff,3)} mg/kg/d</strong> jest <strong>poza zakresem</strong> programu <strong>${_tzEsc(prog)}</strong> (<em>${fmt(rng[0],3)}–${fmt(rng[1],3)} mg/kg/d</em>).`;
        }
      }
    }
    if (warn){
      ghIgfSetTrustedHtml(warnBox, warn, 'gh-igf:warnBox');
      warnBox.style.display = 'block';
    } else {
      warnBox.style.display = 'none';
      ghIgfClearHtml(warnBox);
    }

    // Summary display using effective doses
    if (/^Ngenla/.test(drug)) {
      const perKgWeek_IU_eff = (iuPerMgProgramu(prog) == null ? null : weeklyEff * iuPerMgProgramu(prog));
      const iuPartN = (perKgWeek_IU_eff==null) ? '' : ` (<span class="muted">${fmt(perKgWeek_IU_eff,2)} IU/kg/tydz</span>)`;
      ghIgfSetTrustedHtml(summary, `
      <div class="whr-result">
        <div class="whr-topline" style="justify-content:center;">
          <span class="whr-label">Pacjent:</span>
          <span class="whr-number">${fmt(perWeek_mg,3)} <small>mg/tydz</small></span>
        </div>
        <div class="whr-badges" style="justify-content:center;">
          ${ngenlaSummaryBadges(drug, perWeek_mg, weeklyEff, dailyEff, perDay_mg, iuPartN)}
        </div>
      </div>
      `, 'gh-igf:summary');
    } else if (prog === 'IGF-1') {
      // IGF-1 (Increlex) podaje się 2×/dobę. Pokazujemy dawkę NA PODANIE w mg
      // (1 miejsce po przecinku) oraz przeliczenie na jednostki insulinówki U-100.
      const _perDose = Math.round((perDay_mg / 2) * 10) / 10;
      const _units = Math.round(_perDose * 10);
      ghIgfSetTrustedHtml(summary, `
      <div class="whr-result">
        <div class="whr-topline" style="justify-content:center;">
          <span class="whr-label">Pacjent:</span>
          <span class="whr-number">2 × ${fmt(_perDose,1)} <small>mg na dobę</small></span>
        </div>
        <div class="whr-badges" style="justify-content:center;">
          <span class="whr-badge">${_units} j. insulinówki U-100 na podanie</span>
          <span class="whr-badge">${fmt(dailyEff / 2,3)} mg/kg na podanie · ${fmt(dailyEff,3)} mg/kg/d</span>
          <span class="whr-badge">${fmt(perDay_mg,1)} mg/d</span>
        </div>
        <div class="whr-note" style="font-size:.8rem; color:#633806; background:#FAEEDA; border-radius:8px; padding:7px 10px; margin-top:8px; line-height:1.4;">Podawać krótko przed/po posiłku lub przekąsce (ryzyko hipoglikemii). Zmieniać miejsce wkłucia. Strzykawka insulinowa U-100: 1 jednostka = 0,1 mg.</div>
      </div>
      `, 'gh-igf:summary');
    } else {
      const perKgWeek_IU_eff2 = (iuPerMgProgramu(prog) == null ? null : weeklyEff * iuPerMgProgramu(prog));
      const iuPart2 = (perKgWeek_IU_eff2==null) ? '' : ` (<span class="muted">${fmt(perKgWeek_IU_eff2,2)} IU/kg/tydz</span>)`;
      ghIgfSetTrustedHtml(summary, `
      <div class="whr-result">
        <div class="whr-topline" style="justify-content:center;">
          <span class="whr-label">Pacjent:</span>
          <span class="whr-number">${fmt(perDay_mg,3)} <small>mg/d</small></span>
        </div>
        <div class="whr-badges" style="justify-content:center;">
          <span class="whr-badge">${fmt(dailyEff,3)} mg/kg/d</span>
          <span class="whr-badge">= ${fmt(weeklyEff,3)} mg/kg/tydz${iuPart2}</span>
          <span class="whr-badge">${fmt(perWeek_mg,3)} mg/tydz</span>
        </div>
      </div>
      `, 'gh-igf:summary');
    }

    updateGivenDoseNotes(drug, prog, w, perDay_mg, perWeek_mg);

    // Medicine demand calculations (unchanged except using rounded perDay/perWeek)
    function needForDays(days){
      if (!days || days<=0) return { mg:0, units:0, injections:0 };
      const unit = drugUnit(drug);
      if (!unit) return { mg:0, units:0, injections:0 };
      let totalMg = 0;
      let injections = 0;
      if (unit.weekly){
        injections = Math.ceil(days / 7);
        totalMg = perWeek_mg * injections;
      } else {
        totalMg = perDay_mg * days;
      }
      // P-GH-WAZNOSC (2026-10-05): liczba sztuk uwzględnia ważność po pierwszym użyciu (ChPL 6.3) i bierze większą
      // z dwóch: z ilości leku i z ważności; vilda_gh_opakowania.js + vilda_gh_opakowania_dane.js. Bez modułu liczy jak
      // dotąd. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-WAZNOSC.
      const vgo = (typeof window !== 'undefined' && window.VildaGhOpakowania)
        ? window.VildaGhOpakowania.policz({ lek: drug, dni: days, mgNaDobe: perDay_mg, mgNaTydzien: perWeek_mg })
        : null;
      const units = (vgo && vgo.znany && vgo.sztuki > 0) ? vgo.sztuki : Math.ceil(totalMg / unit.mgPerUnit);
      return { mg: totalMg, units, injections, opak: vgo };
    }

    function lineFor(days){
      const res = needForDays(days);
      const unit = drugUnit(drug);
      if (unit && unit.weekly) {
        // tygodniowe preparaty (somatrogon): wyświetl liczbę wstrzykiwaczy oraz iniekcji
        return `≈ ${fmt(res.mg,1)} mg  →  wstrzykiwaczy: <strong>${res.units}</strong>; ${injectionsText(drug, perWeek_mg, res.injections)}${(typeof window !== 'undefined' && window.VildaGhOpakowania) ? window.VildaGhOpakowania.dopisek(res.opak) : ''}`;
      } else {
        // codzienne GH / IGF-1: opis ampułek (GH) lub fiolek (Increlex) i opakowań
        const packs = (/^Omnitrope/.test(drug)) ? Math.ceil(res.units / 5) : null;
        const packInfo = (packs!=null) ? `; opakowań: ${packs} (po 5 ampułek)` : '';
        const containerWord = (/^Increlex/.test(drug)) ? 'fiolek' : 'ampułek';
        return `≈ ${fmt(res.mg,1)} mg  →  ${containerWord}: <strong>${res.units}</strong>${packInfo}${(typeof window !== 'undefined' && window.VildaGhOpakowania) ? window.VildaGhOpakowania.dopisek(res.opak) : ''}`;
      }
    }

    ghIgfSetTrustedHtml(out90, lineFor(90), 'gh-igf:out90');
    ghIgfSetTrustedHtml(out180, lineFor(180), 'gh-igf:out180');
    if (customDays && customDays>0){
      labC.textContent = String(customDays);
      ghIgfSetTrustedHtml(outC, lineFor(customDays), 'gh-igf:outC');
    } else {
      labC.textContent = '—';
      outC.textContent = '—';
    }
    // Pokaż lub ukryj wiersz „Na — dni” w zależności od tego, czy użytkownik wprowadził własną liczbę dni
    try {
      const customRowEl = document.getElementById('therCustomRow');
      if (customRowEl) {
        if (customDays && customDays>0) {
          customRowEl.style.display = 'contents';
        } else {
          customRowEl.style.display = 'none';
        }
      }
    } catch(error) {
      logGhIgfWarn('Nie udało się zaktualizować widoczności niestandardowych dni terapii GH/IGF-1', error);
    }

    // === Update global state for recommendation builder ===
    try {
      // Obliczenia zapotrzebowania dla 90 i 180 dni
      const _res90  = needForDays(90);
      const _res180 = needForDays(180);
      // Zapisz najważniejsze parametry do obiektu globalnego, aby funkcje kopiowania
      // mogły łatwo je odczytać.  Dzięki temu unikamy ponownego
      // przeliczania wszystkiego w funkcji buildGhRecommendation().
      if (typeof window !== 'undefined') {
        window.ghTherapyCalc = {
          drug: drug,
          weight: w,
          perDayMg: perDay_mg,
          perWeekMg: perWeek_mg,
          mgKgDay: dailyEff,
          mgKgWeek: weeklyEff,
          units90: _res90.units,
          mgTotal90: _res90.mg,
          units180: _res180.units,
          mgTotal180: _res180.mg
        };
        // Wynik do zapisu w wizycie (VildaGhVisitCalculationUI, nagłówek pliku).
        window.VildaGhVisitCalculationUI.update(window.ghTherapyCalc, prog, summary, customDays, outC);
      }
    } catch (error){
      logGhIgfWarn('Nie udało się zapisać globalnego wyniku terapii GH/IGF-1', error);
    }
    try {
      // P-GH-WAZNOSC: notka dla lekarza o ważności po otwarciu
      const note = document.getElementById('therOpakNote');
      const text = (typeof window !== 'undefined' && window.VildaGhOpakowania) ? window.VildaGhOpakowania.notka(drug) : '';
      if (note) note.textContent = text || 'W obliczeniach zaokrąglamy liczbę w górę.';
    } catch (error) {
      logGhIgfWarn('Nie udało się odświeżyć notki o ważności po otwarciu GH/IGF-1', error);
    }

    // === Show/hide recommendation buttons and adjust widths ===
    try {
      const recActions = document.getElementById('therRecommendationActions');
      const amountsContainer = document.getElementById('therAmountsContainer');
      if (recActions && amountsContainer) {
        // Pokaż przyciski dla codziennych somatotropin (GH) oraz dla somatrogonu (Ngenla).
        if (isDailySomatotropinDrug(drug) || /^Ngenla/.test(drug) || prog === 'IGF-1') {
          recActions.style.display = 'flex';
          amountsContainer.style.flex = '1 1 50%';
        } else {
          recActions.style.display = 'none';
          amountsContainer.style.flex = '1 1 100%';
        }
      }
    } catch(error){
      logGhIgfWarn('Nie udało się odświeżyć widoczności przycisków zaleceń GH/IGF-1', error);
    }

    // === Aktualizuj komunikaty i etykiety przycisków w sekcji zaleceń ===
    try {
      // Wyczyść stary komunikat w kontenerze therStartAdvice (historyczny element)
      const oldAdvice = document.getElementById('therStartAdvice');
      if (oldAdvice) {
        oldAdvice && ghIgfClearHtml(oldAdvice);
      }
      const rec90Group = document.getElementById('rec90Group');
      const rec180Group = document.getElementById('rec180Group');
      const manualGroup = document.getElementById('manualGroup');
      const startEl90 = document.getElementById('startAdvice90');
      const startEl180 = document.getElementById('startAdvice180');
      const copyBtn90 = document.getElementById('copy90days');
      const copyBtn180 = document.getElementById('copy180days');
      const manualDateInput = document.getElementById('manualControlDate');
      const manualStartEl = document.getElementById('manualStartAdvice');
      const copyManualBtn = document.getElementById('copyManualDays');
      // Upewnij się, że istnieją elementy
      if (rec90Group && rec180Group && copyBtn90 && copyBtn180) {
        // Somatrogon (Ngenla)
        if (/^Ngenla/.test(drug)) {
          // Pokaż grupy 90/180 i manual
          rec90Group.style.display = 'flex';
          rec180Group.style.display = 'flex';
          if (manualGroup) manualGroup.style.display = 'flex';
          // Dane dla 90 dni
          const { startDate: s90, controlDate: c90 } = findSomatrogonDates(90);
          const dayName90 = dayNamePl(s90);
          const startStr90 = formatDatePl(s90);
          if (startEl90) {
            startEl90.textContent = `Rozpocznij podawanie leku w ${dayName90} (${startStr90}), aby badania kontrolne (4. doba po iniekcji) wypadły w dzień roboczy – gdy wydajemy lek na 90 dni`;
          }
          if (copyBtn90) {
            const btnDate = formatDateShort(c90);
            copyBtn90.textContent = `Wydanie leku na 90 dni, proponowana data kontroli (${btnDate}) – kliknij i skopiuj`;
          }
          // Dane dla 180 dni
          const { startDate: s180, controlDate: c180 } = findSomatrogonDates(180);
          const dayName180 = dayNamePl(s180);
          const startStr180 = formatDatePl(s180);
          if (startEl180) {
            startEl180.textContent = `Rozpocznij podawanie leku w ${dayName180} (${startStr180}), aby badania kontrolne (4. doba po iniekcji) wypadły w dzień roboczy – gdy wydajemy lek na 180 dni`;
          }
          if (copyBtn180) {
            const btnDate = formatDateShort(c180);
            copyBtn180.textContent = `Wydanie leku na 180 dni, proponowana data kontroli (${btnDate}) – kliknij i skopiuj`;
          }
          // Ukryj wiersz manualny dla innych preparatów
          const manualRow2 = document.getElementById('therManualRow');
          if (manualRow2) manualRow2.style.display = 'none';
          // Obsługa manualnej daty kontroli
          if (manualGroup && manualDateInput) {
            const manualRow = document.getElementById('therManualRow');
            const manualLabel = document.getElementById('therManualLabel');
            const manualVal = document.getElementById('therManual');
            if (manualDateInput.value) {
              try {
                const ctrlDate = parseLocalDateInput(manualDateInput.value);
                if (!ctrlDate) throw new Error('Invalid manual control date');
                // liczba dni między dziś a kontrolą
                const msPerDay = 24*60*60*1000;
                // Obetnij bieżącą datę do północy, aby uniknąć przesunięć o 1 dzień
                const todayReal = new Date();
                const today = startOfDay(todayReal);
                const diffDays = Math.round((ctrlDate - today) / msPerDay);
                const therapyDays = diffDays - 4;
                // przygotuj komunikat: użyj daty pierwszej iniekcji, a nie ostatniej
                const startManual = findFirstInjectionStartForManual(ctrlDate);
                const dayNameM = dayNamePl(startManual);
                const startStrM = formatDatePl(startManual);
                if (manualStartEl) {
                  manualStartEl.textContent = `Rozpocznij podawanie leku w ${dayNameM} (${startStrM}), aby badania kontrolne (4. doba po iniekcji) wypadły w dzień roboczy – dla ustalonej daty kontroli`;
                }
                // aktualizuj przycisk kopiowania
                if (copyManualBtn) {
                  if (therapyDays > 0) {
                    const btnDate = formatDateShort(ctrlDate);
                    copyManualBtn.style.display = 'inline-block';
                    copyManualBtn.textContent = `Wydanie leku na ${therapyDays} dni, ustalona data kontroli (${btnDate}) – kliknij i skopiuj`;
                  } else {
                    copyManualBtn.style.display = 'none';
                  }
                }
                // aktualizuj wiersz zapotrzebowania na lek dla tej daty
                if (manualRow && manualLabel && manualVal) {
                  if (therapyDays > 0) {
                    manualRow.style.display = 'contents';
                    manualLabel.textContent = String(therapyDays);
                    ghIgfSetTrustedHtml(manualVal, lineFor(therapyDays), 'gh-igf:manualVal');
                    // podkreśl oba pola wiersza turkusową linią
                    try {
                      Array.from(manualRow.children).forEach(cell => {
                        cell.style.borderBottom = '2px solid var(--secondary)';
                        cell.style.paddingBottom = '0.2rem';
                      });
                    } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
                  } else {
                    manualRow.style.display = 'none';
                  }
                }
              } catch(error) {
                logGhIgfWarn('Nie udało się odświeżyć ręcznego wiersza zaleceń GH/IGF-1', error);
                if (manualStartEl) manualStartEl.textContent = '';
                if (copyManualBtn) copyManualBtn.style.display = 'none';
                if (manualRow) manualRow.style.display = 'none';
              }
            } else {
              // brak ustawionej daty: ukryj komunikat, przycisk i wiersz
              if (manualStartEl) manualStartEl.textContent = '';
              if (copyManualBtn) copyManualBtn.style.display = 'none';
              if (manualRow) manualRow.style.display = 'none';
            }
          }
        } else if (isDailySomatotropinDrug(drug) || prog === 'IGF-1') {
          // Codzienna somatotropina (GH): pokaż przyciski 90/180 oraz grupę manualną,
          // ale nie wyświetlaj komunikatów startowych jak w przypadku Ngenla. Użytkownik
          // może wybrać dowolny dzień roboczy jako datę kontroli; nie modyfikujemy tej
          // daty na najbliższy dzień roboczy ani nie sugerujemy dnia rozpoczęcia.
          if (rec90Group) rec90Group.style.display = 'flex';
          if (rec180Group) rec180Group.style.display = 'flex';
          if (manualGroup) manualGroup.style.display = 'flex';
          // Ukryj komunikaty startowe
          if (startEl90) startEl90.textContent = '';
          if (startEl180) startEl180.textContent = '';
          if (manualStartEl) manualStartEl.textContent = '';
          // Data kontroli dla 90 i 180 dni
          const c90 = findGhControlDate(90);
          const c180 = findGhControlDate(180);
          if (copyBtn90) {
            const btnDate = formatDateShort(c90);
            copyBtn90.textContent = `Wydanie leku na 90 dni, proponowana data kontroli (${btnDate}) – kliknij i skopiuj`;
          }
          if (copyBtn180) {
            const btnDate = formatDateShort(c180);
            copyBtn180.textContent = `Wydanie leku na 180 dni, proponowana data kontroli (${btnDate}) – kliknij i skopiuj`;
          }
          // Obsługa manualnej daty kontroli dla GH: oblicz liczbę dni terapii
          if (manualGroup && manualDateInput) {
            const manualRow = document.getElementById('therManualRow');
            const manualLabel = document.getElementById('therManualLabel');
            const manualVal = document.getElementById('therManual');
            if (manualDateInput.value) {
              try {
                const ctrlDate = parseLocalDateInput(manualDateInput.value);
                if (!ctrlDate) throw new Error('Invalid manual control date');
                const msPerDay = 24*60*60*1000;
                // Używamy początku dnia do obliczenia różnicy dni, aby uniknąć błędu
                // zaokrąglenia przy obecnym czasie.  Bez tego np. wybierając datę
                // kontrolną w połowie dnia można uzyskać diffDays mniejszy o 1.
                const todayReal = new Date();
                const today = startOfDay(todayReal);
                const diffDays = Math.round((ctrlDate - today) / msPerDay);
                const therapyDays = diffDays; // dla GH nie odejmujemy 4 dni
                // aktualizuj przycisk kopiowania
                if (copyManualBtn) {
                  if (therapyDays > 0) {
                    const btnDate = formatDateShort(ctrlDate);
                    copyManualBtn.style.display = 'inline-block';
                    copyManualBtn.textContent = `Wydanie leku na ${therapyDays} dni, ustalona data kontroli (${btnDate}) – kliknij i skopiuj`;
                  } else {
                    copyManualBtn.style.display = 'none';
                  }
                }
                // aktualizuj wiersz zapotrzebowania na lek dla tej daty
                if (manualRow && manualLabel && manualVal) {
                  if (therapyDays > 0) {
                    manualRow.style.display = 'contents';
                    manualLabel.textContent = String(therapyDays);
                    ghIgfSetTrustedHtml(manualVal, lineFor(therapyDays), 'gh-igf:manualVal');
                    // podkreśl oba pola wiersza turkusową linią
                    try {
                      Array.from(manualRow.children).forEach(cell => {
                        cell.style.borderBottom = '2px solid var(--secondary)';
                        cell.style.paddingBottom = '0.2rem';
                      });
                    } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
                  } else {
                    manualRow.style.display = 'none';
                  }
                }
              } catch(_) {
                if (copyManualBtn) copyManualBtn.style.display = 'none';
                const manualRowEl = document.getElementById('therManualRow');
                if (manualRowEl) manualRowEl.style.display = 'none';
              }
            } else {
              // brak ustawionej daty: ukryj przycisk i wiersz
              if (copyManualBtn) copyManualBtn.style.display = 'none';
              const manualRowEl2 = document.getElementById('therManualRow');
              if (manualRowEl2) manualRowEl2.style.display = 'none';
            }
          }
        } else {
          // Inne preparaty (np. IGF‑1) – ukryj wszystko
          if (rec90Group) rec90Group.style.display = 'none';
          if (rec180Group) rec180Group.style.display = 'none';
          if (manualGroup) manualGroup.style.display = 'none';
          // Ukryj wiersz manualny dla innych preparatów
          const manualRow3 = document.getElementById('therManualRow');
          if (manualRow3) manualRow3.style.display = 'none';
        }
      }
    } catch(error) {
      logGhIgfWarn('Nie udało się odświeżyć sekcji zaleceń GH/IGF-1', error);
    }
  }

  function hideOldIgfSubbuttons(){
    const ids = ['snpButtonWrapper','turnerButtonWrapper','pwsButtonWrapper','sgaButtonWrapper','igf1ButtonWrapper'];
    ids.forEach(id=>{
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  }

  /**
   * Inicjuje niestandardowy kalendarz dla pola daty kontroli. Ponieważ
   * natywny datepicker w przeglądarkach mobilnych jest bardzo mały i
   * trudny w użyciu, tworzymy własny, większy widok kalendarza. Kalendarz
   * zawiera nagłówek z przyciskami nawigacji (poprzedni/następny miesiąc),
   * listę dni tygodnia oraz siatkę dni. Po kliknięciu na dowolny dzień
   * wartość inputu zostaje ustawiona w formacie YYYY-MM-DD i wyzwalana
   * jest procedura przeliczania. Kliknięcie poza kalendarz chowa go.
   *
   * @param {HTMLInputElement} input Pole tekstowe, do którego przypisujemy datę
   * @param {HTMLElement} picker Kontener kalendarza, który będzie wypełniany
   */
  function setupCustomDatePicker(input, picker){
    if (!input || !picker) return;
    // aktualnie wyświetlany miesiąc
    let current = new Date();
    // jeśli w polu jest już ustawiona data, użyj jej jako początkowego miesiąca
    if (input.value) {
      const parsed = parseLocalDateInput(input.value);
      if (!isNaN(parsed)) current = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
    } else {
      current = new Date(current.getFullYear(), current.getMonth(), 1);
    }

    const monthNames = ['styczeń','luty','marzec','kwiecień','maj','czerwiec','lipiec','sierpień','wrzesień','październik','listopad','grudzień'];
    const weekdayNames = ['Pn','Wt','Śr','Cz','Pt','So','Nd'];

    function pad(n){ return n<10 ? '0'+n : String(n); }

    function buildDayCell(day, month, year){
      const cell = document.createElement('div');
      cell.textContent = day;
      cell.style.cursor = 'pointer';
      cell.style.padding = '0.5rem';
      cell.style.textAlign = 'center';
      cell.style.fontSize = '1.1rem';
      cell.style.borderRadius = '4px';
      // Zapamiętaj domyślne tło.  Komórki weekendowe i świąteczne
      // otrzymają wartość w trakcie renderowania, dzięki czemu po
      // opuszczeniu kursora kolor zostanie przywrócony zamiast usunięty.
      cell.dataset.defaultBg = '';
      cell.addEventListener('mouseenter', () => {
        // Zmień tło tylko dla zwykłych dni roboczych.  Dla dni
        // weekendowych/świątecznych pozostaw istniejące podświetlenie.
        if (!cell.dataset.defaultBg) {
          cell.style.background = 'rgba(0,176,166,0.15)';
        }
      });
      cell.addEventListener('mouseleave', () => {
        // Przywróć domyślne tło po opuszczeniu kursora.  Jeżeli
        // defaultBg jest ustawione (weekend/święto), przywracamy je;
        // w przeciwnym razie usuwamy kolor.
        cell.style.background = cell.dataset.defaultBg || '';
      });
      cell.addEventListener('click', () => {
        const selDate = new Date(year, month, day);
        const y = selDate.getFullYear();
        const m = pad(selDate.getMonth()+1);
        const d = pad(selDate.getDate());
        input.value = `${y}-${m}-${d}`;
        // po wyborze daty zmień kolor tekstu na czarny, aby zastąpić szary
        try { input.style.color = '#000'; } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
        picker.style.display = 'none';
        // wyzwól zdarzenie zmiany, aby przeliczyć zalecenia
        input.dispatchEvent(new Event('change'));
      });
      return cell;
    }

    function render(date){
      // clear the existing content
      ghIgfClearHtml(picker);
      // color definitions
      const weekendBg = 'rgba(0, 176, 166, 0.12)'; // light turquoise for weekends
      const holidayBg = 'rgba(198, 40, 40, 0.15)';  // light red for Polish holidays
      // header with navigation buttons
      const header = document.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.alignItems = 'center';
      header.style.marginBottom = '0.3rem';
      const prevBtn = document.createElement('button');
      prevBtn.textContent = '<';
      prevBtn.style.border = 'none';
      prevBtn.style.background = 'none';
      prevBtn.style.cursor = 'pointer';
      prevBtn.style.fontSize = '1.2rem';
      prevBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        current = new Date(current.getFullYear(), current.getMonth() - 1, 1);
        render(current);
      });
      const nextBtn = document.createElement('button');
      nextBtn.textContent = '>';
      nextBtn.style.border = 'none';
      nextBtn.style.background = 'none';
      nextBtn.style.cursor = 'pointer';
      nextBtn.style.fontSize = '1.2rem';
      nextBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
        render(current);
      });
      const title = document.createElement('div');
      title.textContent = monthNames[current.getMonth()] + ' ' + current.getFullYear();
      title.style.fontWeight = '600';
      title.style.fontSize = '1.1rem';
      header.appendChild(prevBtn);
      header.appendChild(title);
      header.appendChild(nextBtn);
      picker.appendChild(header);
      // weekday header row
      const weekdaysRow = document.createElement('div');
      weekdaysRow.style.display = 'grid';
      weekdaysRow.style.gridTemplateColumns = 'repeat(7, 1fr)';
      weekdaysRow.style.gap = '0.2rem';
      weekdayNames.forEach((wd, idx) => {
        const cell = document.createElement('div');
        cell.textContent = wd;
        cell.style.textAlign = 'center';
        cell.style.fontWeight = '600';
        cell.style.fontSize = '0.9rem';
        // highlight weekend column headers
        if (idx === 5 || idx === 6) {
          cell.style.background = weekendBg;
        }
        weekdaysRow.appendChild(cell);
      });
      picker.appendChild(weekdaysRow);
      // grid for days
      const grid = document.createElement('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = 'repeat(7, 1fr)';
      grid.style.gap = '0.2rem';
      // determine year and month from current
      const year = current.getFullYear();
      const month = current.getMonth();
      const firstDay = new Date(year, month, 1);
      // compute offset: Monday=0, Sunday=6
      let startOffset = (firstDay.getDay() + 6) % 7;
      // fill empty cells before first day
      for (let i = 0; i < startOffset; i++) {
        const empty = document.createElement('div');
        // highlight weekend columns for empty cells
        const col = i % 7;
        if (col === 5 || col === 6) {
          empty.style.background = weekendBg;
        }
        grid.appendChild(empty);
      }
      // populate actual days
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const cell = buildDayCell(d, month, year);
        // compute column index for this day (0=Monday,...6=Sunday)
        const col = (startOffset + d - 1) % 7;
        let defaultBg = '';
        // highlight weekends by default
        if (col === 5 || col === 6) {
          cell.style.background = weekendBg;
          defaultBg = weekendBg;
        }
        // check for Polish holiday and override with red highlight
        try {
          const thisDate = new Date(year, month, d);
          if (isHoliday(thisDate)) {
            cell.style.background = holidayBg;
            defaultBg = holidayBg;
            cell.style.color = '#c62828';
            cell.style.fontWeight = '700';
          }
        } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
        // zapisz domyślne tło w data-*; dzięki temu obsługa hover
        // przywróci pierwotny kolor zamiast usuwać podświetlenie
        cell.dataset.defaultBg = defaultBg;
        grid.appendChild(cell);
      }
      // fill trailing empty cells to ensure a full 6-week grid (42 cells total)
      const totalCellsSoFar = startOffset + daysInMonth;
      const cellsToAdd = 42 - totalCellsSoFar;
      for (let i = 0; i < cellsToAdd; i++) {
        const empty = document.createElement('div');
        const col = (totalCellsSoFar + i) % 7;
        if (col === 5 || col === 6) {
          empty.style.background = weekendBg;
        }
        grid.appendChild(empty);
      }
      picker.appendChild(grid);

      /*
       * Ustal stałą wysokość siatki kalendarza niezależnie od liczby faktycznych
       * tygodni w miesiącu.  Normalnie liczba wierszy w siatce może wynosić
       * 4, 5 lub 6, w zależności od dnia rozpoczęcia miesiąca i liczby dni.
       * Choć wypełniamy brakujące komórki, wysokość kontenera nadal zmienia się,
       * ponieważ CSS automatycznie zmniejsza liczbę wierszy.  Aby zachować
       * stałą wysokość, obliczamy wysokość pojedynczego wiersza na podstawie
       * pierwszej komórki w siatce oraz odstępu między wierszami, a następnie
       * ustawiamy wysokość siatki na wartość odpowiadającą 6 pełnym wierszom.
       */
      try {
        // Pobierz pierwszą komórkę w siatce (może to być pusta lub z datą)
        const firstCell = grid.querySelector('div');
        if (firstCell) {
          // Wymuś obliczenie stylów, aby mieć aktualne wymiary
          const cellRect = firstCell.getBoundingClientRect();
          const gridStyles = window.getComputedStyle(grid);
          // wysokość komórki (obejmuje padding i linię tekstu)
          const cellHeight = cellRect.height;
          // odstęp między wierszami (grid-row-gap lub rowGap)
          let rowGap = 0;
          const gapStr = gridStyles.rowGap || gridStyles.gap || gridStyles.gridRowGap;
          if (gapStr) {
            // getComputedStyle zwraca wartości w px, np. "3.2px"
            const parsed = parseFloat(gapStr);
            if (!isNaN(parsed)) rowGap = parsed;
          }
          // Zawsze zakładamy 6 wierszy tygodni; odstępy występują pomiędzy wierszami (5 przerw)
          const rows = 6;
          const totalHeight = (cellHeight * rows) + (rowGap * (rows - 1));
          // Ustaw wysokość siatki na obliczoną wartość
          grid.style.height = totalHeight + 'px';
        }
      } catch (e) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', e); }
    }

    // Upewnij się, że kalendarz może być przeniesiony do dokumentu body.  Dzięki temu
    // nie będzie przycinany przez kontenery z overflow i zawsze będzie
    // wyświetlany nad innymi elementami.
    let appendedToBody = false;

    function openPickerFromInput(ev){
      if (ev && typeof ev.preventDefault === 'function' && ev.type === 'keydown') {
        ev.preventDefault();
      }
      if (ev && typeof ev.stopPropagation === 'function') {
        ev.stopPropagation();
      }
      // ustaw miesiąc zgodnie z obecną wartością pola
      if (input.value) {
        const parsed = parseLocalDateInput(input.value);
        if (parsed) current = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
      }
      // jeżeli kalendarz nie został jeszcze dodany do body, dodaj go
      if (!appendedToBody) {
        try {
          document.body.appendChild(picker);
          appendedToBody = true;
        } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      }
      // pokaż kalendarz, aby obliczyć jego wymiary
      picker.style.display = 'block';
      // wyrenderuj zawartość przed obliczeniami wymiarów
      render(current);
      // oblicz pozycję, aby upewnić się, że kalendarz mieści się w obrębie widocznego okna
      try {
        const inputRect = input.getBoundingClientRect();
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft || 0;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const pickerRect = picker.getBoundingClientRect();
        const pickerHeight = pickerRect.height;
        const pickerWidth  = pickerRect.width;
        let left = inputRect.left + scrollX;
        let top  = inputRect.bottom + scrollY + 8;
        // jeśli kalendarz nie mieści się poniżej, wyświetl powyżej pola
        if (top + pickerHeight > scrollY + viewportHeight) {
          top = inputRect.top + scrollY - pickerHeight - 8;
        }
        // jeśli nadal wychodzi poza górną krawędź, ustaw poniżej
        if (top < scrollY) {
          top = inputRect.bottom + scrollY + 8;
        }
        // jeżeli kalendarz nie mieści się po prawej stronie, przesuwamy w lewo
        if (left + pickerWidth > scrollX + viewportWidth) {
          left = inputRect.right + scrollX - pickerWidth;
        }
        // jeżeli nadal wychodzi poza lewą krawędź, ustaw minimalny margines 8px
        if (left < scrollX) {
          left = scrollX + 8;
        }
        picker.style.position = 'absolute';
        picker.style.left = left + 'px';
        picker.style.top  = top + 'px';
        picker.style.bottom = '';
        picker.style.zIndex = '20000';
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }

    // otwórz kalendarz po kliknięciu albo wejściu fokusem w pole
    input.addEventListener('click', openPickerFromInput);
    input.addEventListener('focus', () => {
      if (picker.style.display === 'block') return;
      openPickerFromInput();
    });
    input.addEventListener('keydown', (ev) => {
      const key = ev && ev.key ? ev.key : '';
      if (key === 'Enter' || key === ' ' || key === 'Spacebar' || key === 'ArrowDown') {
        openPickerFromInput(ev);
      }
    });

    // Obsługa gestów przesuwania (touch) i przewijania (wheel) do zmiany miesiąca
    // Zmienna do przechowywania początkowego położenia dotyku w osi X
    let swipeStartX = null;
    // Gest dotykowy: zarejestruj początek
    picker.addEventListener('touchstart', (ev) => {
      try {
        if (ev.touches && ev.touches.length > 0) {
          swipeStartX = ev.touches[0].clientX;
        }
      } catch(_) {
        swipeStartX = null;
      }
    }, { passive: true });
    // Gest dotykowy: zarejestruj koniec i oblicz przesunięcie
    picker.addEventListener('touchend', (ev) => {
      try {
        if (swipeStartX !== null && ev.changedTouches && ev.changedTouches.length > 0) {
          const dx = ev.changedTouches[0].clientX - swipeStartX;
          // Jeżeli przesunięcie poziome jest znaczące, zmień miesiąc.
          // Pragniemy mniejszej czułości, dlatego zwiększamy próg z 30 px do 300 px.
          if (Math.abs(dx) > 300) {
            if (dx < 0) {
              // przesunięcie w lewo (przesuwamy w prawo) – następny miesiąc
              current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
            } else {
              // przesunięcie w prawo – poprzedni miesiąc
              current = new Date(current.getFullYear(), current.getMonth() - 1, 1);
            }
            render(current);
          }
        }
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); } finally {
        swipeStartX = null;
      }
    }, { passive: true });
    // Obsługa przewijania poziomego (trackpad/wheel) – zmiana miesiąca przy scrollu poziomym.
    // Na urządzeniach takich jak MacBook generowanych jest wiele zdarzeń wheel w
    // krótkim czasie (tzw. momentum scrolling), co może powodować szybkie
    // „przeskakiwanie” miesięcy.  Aby temu zapobiec, stosujemy prostą
    // detekcję momentu bezwładności: kolejne zdarzenia w tym samym kierunku,
    // o malejącej wartości deltaX i w krótkim odstępie czasu, traktujemy jako
    // bezwładność i pomijamy.  Tylko pierwszy, „intencjonalny” gest w danym
    // kierunku zmienia miesiąc, a następne są ignorowane do momentu, kiedy
    // użytkownik ponownie wykona wyraźny gest.

    // Aby ograniczyć nadmierne przewijanie, stosujemy prostą blokadę: po
    // pierwszym przełączeniu miesiąca przez gest przewijania poziomego
    // ignorujemy kolejne zdarzenia przez określony czas.  Na urządzeniach
    // z touchpadem (np. MacBook) browser generuje dziesiątki zdarzeń wheel
    // w ciągu jednego gestu, co bez blokady prowadzi do przeskakiwania kilku
    // miesięcy naraz.  Blokada zapewnia, że
    // pojedynczy swipe przenosi o dokładnie jeden miesiąc.
    let wheelBlockedUntil = 0;
    picker.addEventListener('wheel', (ev) => {
      try {
        const absDX = Math.abs(ev.deltaX);
        const absDY = Math.abs(ev.deltaY);
        // Reagujemy tylko na wyraźne przewijanie poziome (o wartości większej niż 15 px).
        if (absDX > absDY && absDX > 15) {
          const now = Date.now();
          // jeśli blokada aktywna, nie wykonuj kolejnego przewinięcia
          if (now < wheelBlockedUntil) {
            ev.preventDefault();
            return;
          }
          ev.preventDefault();
          if (ev.deltaX > 0) {
            // przewijanie w prawo – następny miesiąc
            current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
          } else {
            // przewijanie w lewo – poprzedni miesiąc
            current = new Date(current.getFullYear(), current.getMonth() - 1, 1);
          }
          render(current);
          // zablokuj kolejne przewinięcia na 700 ms.
          // Zmieniliśmy blokadę z 1 s (1000 ms) na 0,4 s (400 ms), aby
          // kalendarz był bardziej responsywny, jednocześnie zachowując
          // ochronę przed zbyt czułym przewijaniem.
          wheelBlockedUntil = now + 400;
        }
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }, { passive: false });
    // zamknij kalendarz przy kliknięciu poza nim
    document.addEventListener('click', (ev) => {
      const path = ev.composedPath ? ev.composedPath() : (ev.path || []);
      if (picker.style.display === 'block') {
        if (path.indexOf && !path.includes(picker) && ev.target !== input) {
          picker.style.display = 'none';
        } else if (!path.indexOf) {
          // fallback: jeżeli nie obsługujemy composedPath, sprawdzaj manualnie
          if (!picker.contains(ev.target) && ev.target !== input) {
            picker.style.display = 'none';
          }
        }
      }
    });

    // obsługa gestów przesunięcia (swipe) do zmiany miesięcy
    let touchStartX = null;
    let touchStartY = null;
    picker.addEventListener('touchstart', (ev) => {
      try {
        if (ev.touches && ev.touches.length === 1) {
          touchStartX = ev.touches[0].clientX;
          touchStartY = ev.touches[0].clientY;
        }
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }, { passive: true });
    picker.addEventListener('touchend', (ev) => {
      try {
        if (touchStartX === null) return;
        const touchEndX = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0].clientX : null;
        const touchEndY = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0].clientY : null;
        if (touchEndX === null) {
          touchStartX = null;
          touchStartY = null;
          return;
        }
        const dx = touchEndX - touchStartX;
        const dy = touchEndY - touchStartY;
        // threshold: horizontal movement greater than 40px and more than vertical
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) {
            // swipe left → next month
            current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
          } else {
            // swipe right → previous month
            current = new Date(current.getFullYear(), current.getMonth() - 1, 1);
          }
          render(current);
        }
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); } finally {
        touchStartX = null;
        touchStartY = null;
      }
    }, { passive: true });

    // fallback gesture handling for pointer events (e.g. mouse/trackpad swipes)
    let pointerStartX = null;
    let pointerStartY = null;
    let pointerActive = false;
    picker.addEventListener('pointerdown', (ev) => {
      // ignore right clicks or secondary buttons
      if (ev.button !== 0) return;
      pointerStartX = ev.clientX;
      pointerStartY = ev.clientY;
      pointerActive = true;
    }, { passive: true });
    picker.addEventListener('pointerup', (ev) => {
      if (!pointerActive) return;
      const dx = ev.clientX - pointerStartX;
      const dy = ev.clientY - pointerStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
        } else {
          current = new Date(current.getFullYear(), current.getMonth() - 1, 1);
        }
        render(current);
      }
      pointerActive = false;
      pointerStartX = null;
      pointerStartY = null;
    }, { passive: true });
    picker.addEventListener('pointercancel', () => {
      pointerActive = false;
      pointerStartX = null;
      pointerStartY = null;
    });
  }

  function captureGhIgfPersistState(){
    const card = document.getElementById('ghIgfTherapyCard');
    if (!card) return null;
    const getValue = (id) => {
      const el = document.getElementById(id);
      if (!el) return '';
      return typeof el.value === 'string' ? el.value : String(el.value == null ? '' : el.value);
    };
    return {
      program: getValue('therProg'),
      drug: getValue('therDrug'),
      // P-GH-DAWKA-DOMYSLNA: dawka podawana tylko po wpisie lekarza; w trybie "kg" tylko mg/kg wpisane przez lekarza.
      dailyDose: (givenDoseAnchor() === 'podawana' || !hasGivenDoseRules(getValue('therDrug'))) ? getValue('therDailyDose') : (doctorPerKgDose != null ? String(doctorPerKgDose) : ''),
      // P-GH-INCRELEX-MASA: dawka podawana Increlexu = wpis lekarza (nie wynik limitu przy bieżącej masie).
      dailyDoseAbs: (givenDoseAnchor() === 'podawana')
        ? ((igfGivenEntry > 0 && isPerDoseDrug(getValue('therDrug'))) ? String(igfGivenEntry) : getValue('therDailyDoseAbs'))
        : '',
      customDays: getValue('therCustomDays'),
      manualControlDate: getValue('manualControlDate')
    };
  }

  function resetGhIgfManualControlUi(){
    try {
      const manualInp = document.getElementById('manualControlDate');
      if (manualInp) {
        manualInp.value = '';
        try { manualInp.style.color = '#6b7a7a'; } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      }
      const manualPicker = document.getElementById('manualDatePicker');
      if (manualPicker) {
        manualPicker.style.display = 'none';
      }
      const manualRow = document.getElementById('therManualRow');
      if (manualRow) manualRow.style.display = 'none';
      const manualLabel = document.getElementById('therManualLabel');
      if (manualLabel) manualLabel.textContent = '—';
      const manualVal = document.getElementById('therManual');
      if (manualVal) manualVal.textContent = '';
      const manualStartAdviceEl = document.getElementById('manualStartAdvice');
      if (manualStartAdviceEl) manualStartAdviceEl.textContent = '';
      const copyManualBtn = document.getElementById('copyManualDays');
      if (copyManualBtn) {
        copyManualBtn.style.display = 'none';
        copyManualBtn.textContent = 'Wydanie leku – kliknij i skopiuj';
      }
    } catch (error) {
      logGhIgfWarn('Nie udało się zresetować ręcznej daty kontroli GH/IGF-1', error);
    }
  }

  function resetGhIgfCustomDaysUi(){
    try {
      const customInp = document.getElementById('therCustomDays');
      if (customInp) customInp.value = '';
      const customRow = document.getElementById('therCustomRow');
      if (customRow) customRow.style.display = 'none';
      const customLabel = document.getElementById('therCustomLabel');
      if (customLabel) customLabel.textContent = '—';
      const customVal = document.getElementById('therCustom');
      if (customVal) customVal.textContent = '—';
    } catch (error) {
      logGhIgfWarn('Nie udało się zresetować niestandardowych dni terapii GH/IGF-1', error);
    }
  }

  function resetGhIgfPersistState(options){
    const opts = (options && typeof options === 'object') ? options : {};
    const card = document.getElementById('ghIgfTherapyCard');
    try {
      if (typeof window !== 'undefined') {
        window.ghTherapyCalc = null;
      }
    } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    if (!card) return true;

    const progSel = document.getElementById('therProg');
    const doseAbsInp = document.getElementById('therDailyDoseAbs');
    if (progSel) {
      progSel.value = 'SNP';
    }
    try { populateDrugs(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    try { applyDefaults(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }

    resetGhIgfCustomDaysUi();
    resetGhIgfManualControlUi();

    if (doseAbsInp && !kg()) {
      doseAbsInp.value = '';
    }

    try {
      const warnBox = document.getElementById('therWarning');
      if (warnBox) {
        warnBox.style.display = 'none';
        warnBox.textContent = '';
      }
    } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }

    if (opts.hideCards) {
      try {
        card.style.display = 'none';
        const toggle = document.getElementById('toggleIgfTests');
        if (toggle) toggle.classList.remove('active-toggle');
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      // Zakładki (2026-07-06): cała karta i tak jest chowana wyżej; wracamy do
      // zakładki Leczenie, by kolejne otwarcie startowało od niej (bez chowania
      // wewn. #ghTherapyMonitorCard — jego widocznością steruje panel/zakładka).
      try {
        if (typeof window.ghActivateTab === 'function') window.ghActivateTab('rec');
      } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }

    try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    return true;
  }

  function readSharedPersistSnapshot(){
    try {
      const adapter = (typeof window !== 'undefined' && window.VildaPersistence && typeof window.VildaPersistence.readSharedPersist === 'function')
        ? window.VildaPersistence
        : null;
      if (!adapter) return null;
      return adapter.readSharedPersist({ ensurePersist: false });
    } catch (error) {
      logGhIgfWarn('Nie udało się odczytać snapshotu persistence GH/IGF-1', error);
      return null;
    }
  }

  function readGhIgfPersistFallback(){
    const snapshot = readSharedPersistSnapshot();
    if (!snapshot) return null;
    try {
      const byId = snapshot.byId && typeof snapshot.byId === 'object' ? snapshot.byId : {};
      const out = {
        program: byId.therProg || '',
        drug: byId.therDrug || '',
        dailyDose: byId.therDailyDose || '',
        dailyDoseAbs: byId.therDailyDoseAbs || '',
        customDays: byId.therCustomDays || '',
        manualControlDate: byId.manualControlDate || ''
      };
      return Object.values(out).some((value) => String(value || '') !== '') ? out : null;
    } catch (error) {
      logGhIgfWarn('Nie udało się zbudować fallbacku persistence GH/IGF-1', error);
      return null;
    }
  }

  function restoreGhIgfPersistState(state){
    const saved = (state && typeof state === 'object') ? state : readGhIgfPersistFallback();
    if (!saved || typeof saved !== 'object') return false;
    mountCard();
    const progSel = document.getElementById('therProg');
    const drugSel = document.getElementById('therDrug');
    const doseInp = document.getElementById('therDailyDose');
    const doseAbsInp = document.getElementById('therDailyDoseAbs');
    const customDaysInp = document.getElementById('therCustomDays');
    const manualDateInp = document.getElementById('manualControlDate');
    if (!progSel || !drugSel || !doseInp || !doseAbsInp || !customDaysInp || !manualDateInp) return false;

    const hasOption = (selectEl, value) => {
      if (!selectEl) return false;
      return Array.from(selectEl.options || []).some((opt) => String(opt.value) === String(value));
    };

    if (saved.program && hasOption(progSel, saved.program)) {
      progSel.value = saved.program;
    }
    populateDrugs();

    if (saved.drug && hasOption(drugSel, saved.drug)) {
      drugSel.value = saved.drug;
    }

    applyDefaults();

    if (String(saved.dailyDose || '') !== '') {
      doseInp.value = String(saved.dailyDose);
    }
    if (String(saved.dailyDoseAbs || '') !== '') {
      doseAbsInp.value = String(saved.dailyDoseAbs);
    }
    // P-GH-DAWKA-PODAWANA: zapisana dawka podawana jest kotwicą (zmiana masy ciała jej nie zmienia).
    setGivenDoseAnchor(String(saved.dailyDoseAbs || '') !== '' ? 'podawana' : 'kg');
    // P-GH-DAWKA-DOMYSLNA: zapis bez dawki podawanej, z mg/kg (także starszy), odtwarza to mg/kg.
    doctorPerKgDose = (String(saved.dailyDoseAbs || '') === '' && num(saved.dailyDose) > 0) ? num(saved.dailyDose) : null;
    // P-GH-INCRELEX-MASA: odtworzona dawka podawana Increlexu jest wpisem lekarza.
    igfGivenEntry = (String(saved.dailyDoseAbs || '') !== '' && isPerDoseDrug(drugSel.value) && num(saved.dailyDoseAbs) > 0)
      ? num(saved.dailyDoseAbs) : null;
    igfGivenEntryFromKg = false;
    if (String(saved.customDays || '') !== '') {
      customDaysInp.value = String(saved.customDays);
    }
    if (String(saved.manualControlDate || '') !== '') {
      manualDateInp.value = String(saved.manualControlDate);
      try { manualDateInp.style.color = '#000'; } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    } else {
      manualDateInp.value = '';
      try { manualDateInp.style.color = '#6b7a7a'; } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }

    try { recalc(); } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    return true;
  }

  function handleGhIgfUserStateCleared(){
    resetGhIgfPersistState({ hideCards: true });
  }

  function handleGhIgfModuleStateCleared(event){
    const detail = event && event.detail && typeof event.detail === 'object' ? event.detail : {};
    const scope = String(detail.scope || 'all').toLowerCase();
    if (scope === 'all' || scope === '*' || scope === 'gh') {
      resetGhIgfPersistState({ hideCards: true });
    }
  }

  try {
    if (typeof window !== 'undefined') {
      window.vildaGhIgfPersistApi = {
        ensureMounted: mountCard,
        captureState: captureGhIgfPersistState,
        restoreState: restoreGhIgfPersistState,
        resetState: resetGhIgfPersistState,
        resetManualControlState: resetGhIgfManualControlUi
      };
      if (!window.__vildaGhIgfUserStateClearedBound && typeof window.addEventListener === 'function') {
        window.__vildaGhIgfUserStateClearedBound = true;
        window.addEventListener('vilda:user-state-cleared', handleGhIgfUserStateCleared);
        window.addEventListener('vilda:module-state-cleared', handleGhIgfModuleStateCleared);
      }
    }
  } catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }

  function setupGhIgfTherapyToggle(){
    const igfBtn = document.getElementById('toggleIgfTests');
    if (!igfBtn) return;

    // CAPTURE phase → blokujemy stary handler z app.js, który pokazywał podprzyciski
    igfBtn.addEventListener('click', function(ev){
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      hideOldIgfSubbuttons();
      mountCard();
      // toggle: pokaż/ukryj kartę
      const card = document.getElementById('ghIgfTherapyCard');
      if (card){
        // Determine current visibility and toggle the therapy card
        const visible = (card.style.display !== 'none');
        card.style.display = visible ? 'none' : 'block';
        // Highlight the IGF button only when the therapy card is visible and Liquid Glass theme is active
        try {
          if (document.body && document.body.classList.contains('liquid-ios26')) {
            const cardVisible = card.style.display !== 'none';
            if (cardVisible) {
              igfBtn.classList.add('active-toggle');
            } else {
              igfBtn.classList.remove('active-toggle');
            }
          }
        } catch (e) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', e); }
        // Zakładki (2026-07-06): przy każdym OTWARCIU karty startujemy od zakładki
        // Leczenie (Monitorowanie żyje wewnątrz karty jako panel — nie ma już osobnej
        // karty do chowania). Gdy karta jest chowana, nie robimy nic z zakładką.
        try {
          const nowVisible = (card.style.display !== 'none');
          if (nowVisible && typeof window.ghActivateTab === 'function') {
            window.ghActivateTab('rec');
          }
        } catch(error){
          logGhIgfWarn('Nie udało się ustawić zakładki podczas przełączania terapii GH/IGF-1', error);
        }
      }
      // dopasuj szerokości głównych przycisków (jeśli funkcja istnieje)
      try{ if (typeof adjustTestButtonWidths === 'function') requestAnimationFrame(adjustTestButtonWidths); }catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
    }, true); // <-- capture

    // Gdy moduł lekarski przełącza się/zmienia się waga – próbuj odświeżać wyniki karty jeśli istnieje
    const wt = document.getElementById('weight');
    if (wt){
      ['input','change'].forEach(evt=> wt.addEventListener(evt, ()=>{
        const card = document.getElementById('ghIgfTherapyCard');
        if (!card || card.style.display === 'none') return;
        try{ recalc(); }catch (error) { logGhIgfWarn('Zignorowany błąd pomocniczy w module terapii GH/IGF-1', error); }
      }));
    }
  }

  function bootGhIgfTherapyModule(){
    if (typeof window !== 'undefined' && typeof window.vildaOnReady === 'function') {
      window.vildaOnReady('gh-igf-therapy:toggle', setupGhIgfTherapyToggle);
      return;
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', setupGhIgfTherapyToggle, { once: true });
    } else {
      setupGhIgfTherapyToggle();
    }
  }

  bootGhIgfTherapyModule();
})();
