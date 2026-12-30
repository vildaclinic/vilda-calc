/* Pakiety badań laboratoryjnych w przeliczniku jednostek (LAB-PAKIETY PR1, decyzje właściciela 2026-11-12).
 *
 * Pakiet to nazwana lista badań z katalogu przelicznika (LabUnitsData), wpisywanych razem z jednego wydruku:
 * wartości i jednostki trafiają zbiorczo do Badań w karcie pacjenta. Pakiet wbudowany: „Tarczyca” (TSH, fT4,
 * fT3); własne pakiety składa lekarz w kreatorze (PR4, niżej).
 * Pakiet jest zakładką karty przelicznika na stronie „Jednostki lab.” („Pojedyncze badanie | Pakiet badań” —
 * jedna karta, jeden tytuł, zakładki pod tytułem; makieta zaakceptowana 2026-11-13), dostępną wyłącznie
 * dla zalogowanego użytkownika; wpisywanie wyników wymaga wybranego pacjenta.
 *
 * Plik ma trzy rozdzielone części (jeden plik, bo budżet instalacji PWA liczy żądania — sw-precache-stron):
 *   1. DANE  (VildaLabPackagesData) — które badania tworzą pakiet. Bez norm, jednostek i współczynników:
 *      te zostają w lab_units_data.js (AGENTS.md § 3: normy zawsze jako dane).
 *   2. MODEL (VildaLabPackages) — czyste funkcje. Model niczego nie liczy po swojemu: wiersz ocenia
 *      LabUnitConverter.evaluate dla tego samego pacjenta co pojedyncze badanie, zakres dobiera
 *      LabUnitConverter.selectRange, a zapisywany zrzut normy buduje VildaLabRangeSnapshot.create — tak samo
 *      jak captureLabRange w przelicznik-jednostek.html. Notatka wyniku ma dokładnie postać zapisu „Przypnij
 *      do wizyty” (lab_pin_result.js): ten sam tytuł, treść, kategoria „wynik-badania” i pola labResult, więc
 *      zakładka „Badania”, historia i wykresy czytają wynik z pakietu jak każdy inny.
 *   3. WIDOK (VildaLabPackagesUI) — zakładki trybu i panel pakietu w karcie przelicznika. Ocena na ekranie pochodzi ze zrzutu, który
 *      zapisze się z wynikiem; pacjenta do norm podaje strona (VildaLabConverterRuntime.getPackagePatient —
 *      dane z karty, bez lokalnych nadpisań przelicznika). Zapis: jedna notatka na wypełnione pole, po kolei,
 *      z jedną datą pobrania i jednym komentarzem. Wartości wpisane dla jednego pacjenta nie przechodzą na
 *      innego: zmiana pacjenta, wylogowanie i „Wyczyść” opróżniają pola. Bez logowania karta pokazuje tylko
 *      wyjaśnienie i przycisk; po zalogowaniu bez pacjenta — wybór pakietu i kreator, bez pól wyników.
 *      Geometria paska oceny stoi w atrybutach SVG, kolory
 *      w klasach (sekcja „Pakiet badań” w inline_przelicznik_jednostek_00.css); skrypt nie ustawia stylów.
 *
 * Jednostki wybrane ostatnio na tym urządzeniu pamięta preferencja labPackageSettings (VildaPersistence,
 * klasa local-persistent): to wygoda formularza, nie dane pacjenta.
 *
 * Norma z wydruku (LAB-PAKIETY PR2, decyzje właściciela 2026-11-12 i 2026-11-13): opcjonalne granice od–do
 * w jednostce wyniku. Wpisana norma laboratorium zastępuje normę aplikacji dla tego wyniku — ocenia go
 * (parseLabNorm, classifyLabNorm: granice należą do normy) i zapisuje się w labResult.norm, polu edytora
 * wyniku karty pacjenta; zrzut normy aplikacji nie jest wtedy zapisywany. Podpowiedź jednostki i normy
 * pochodzi wyłącznie z poprzedniego wyniku tego samego badania u tego samego pacjenta (previousResults);
 * pacjent bez wcześniejszego wyniku nie dostaje żadnej. Norm nie pamięta ani urządzenie, ani konto.
 *
 * Kopiowanie (LAB-PAKIETY PR3, propozycja właściciela 2026-11-13): przycisk „Kopiuj wyniki” przy pakiecie kładzie
 * w schowku tekst „Badania (pobranie …)” z wierszem na każdy wynik — z tą samą oceną i normą, które pokazuje
 * karta wyniku (buildCopyText). Karta „Podsumowanie wyników” na stronie głównej nie dostaje bloku badań.
 *
 * Własne pakiety (LAB-PAKIETY PR4, kreator — decyzje właściciela 2026-11-13): lekarz składa pakiet z badań
 * katalogu przelicznika (nazwa do 30 znaków, do 10 badań, do 12 pakietów). Pakiety należą do konta: zapis
 * w preferencji labCustomPackages (VildaPersistence, klasa cloud-synced — synchronizuje się między urządzeniami
 * konta jak pozostałe ustawienia; przy zmianach z dwóch urządzeń naraz wygrywa późniejsza). „Tarczyca” zostaje
 * pakietem wbudowanym, bez edycji. Pakiet wybiera lista rozwijana; kreator otwiera się w zakładce pakietu
 * i nie wymaga wybranego pacjenta. Badania, które pojedyncze badanie ocenia po swojemu (LH, FSH, inhibina B,
 * testosteron całkowity — silniki pokwitaniowe; AMH — własne odniesienie), są w pakiecie „bez oceny”: zapisuje
 * się wartość, ocenę daje norma z wydruku albo pojedyncze badanie (link w karcie wyniku). Które to badania,
 * mówi strona (VildaLabConverterRuntime.ownAssessmentKind) — ten sam warunek co przy przypięciu wyniku.
 *
 * Każde konto widzi tylko swoje pakiety (LAB-PAKIETY PR5, polecenie właściciela 2026-11-13): na urządzeniu, na
 * którym loguje się kilka kont, kopia pakietów jest osobna dla każdego konta (adapter: preferencja z perUser,
 * klucz magazynu z identyfikatorem konta). Wersja 1.3.0 trzymała jedną kopię dla całego urządzenia; taką starą
 * kopię przypisuje właściwemu kontu adoptLegacy — rozstrzyga zapis pakietów konta w sejfie, jeden raz na konto.
 * Do czasu rozstrzygnięcia nie można tworzyć ani zmieniać pakietów (zapis nadpisałby listę konta).
 *
 * Opis: docs/clinical/ALGORITHMS.md, „LAB-PAKIETY PR1”–„LAB-PAKIETY PR5”.
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  1. DANE — pakiety. slug: nazwa pakietu w adresie (?pakiet=tarczyca); id: stały klucz pakietu.
  //  Kolejność badań jest kolejnością pól formularza i zapisu.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  var DATA = Object.freeze({
    version: '1.0.0',
    packages: Object.freeze([
      Object.freeze({ id: 'thyroid', slug: 'tarczyca', label: 'Tarczyca', analytes: Object.freeze(['tsh', 'ft4', 'ft3']) })
    ])
  });

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  2. MODEL — ocena wierszy, zrzut normy, notatka wyniku, zapamiętane jednostki.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  var MODEL = (function () {
    var SETTINGS_KEY = 'labPackageSettings';
    // Własne pakiety konta (PR4): preferencja synchronizowana z kontem.
    var CUSTOM_KEY = 'labCustomPackages';
    var LIMITS = Object.freeze({ name: 30, analytes: 10, packages: 12 });
    var PACKAGE_ID = /^u[a-z0-9]{6,20}$/;
    var ANALYTE_ID = /^[a-z0-9_]{1,40}$/;
    var CATEGORY = 'wynik-badania';
    var COMMENT_MAX = 300;
    var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
    // Brzmienie oceny jak w wyniku pojedynczego badania (classifyResultState w przelicznik-jednostek.html).
    var STATES = {
      within: { state: 'is-normal', text: 'w zakresie normy' },
      below: { state: 'is-below', text: 'poniżej normy' },
      above: { state: 'is-above', text: 'powyżej normy' },
      far_below: { state: 'is-uwaga-low', text: 'znacznie poniżej normy' },
      far_above: { state: 'is-uwaga-high', text: 'znacznie powyżej normy' }
    };
    var GENERAL_TEXT = 'zakres ogólny — bez oceny dla dziecka';
    // Badanie z własną oceną w pojedynczym badaniu (PR4): pakiet zapisuje wartość, oceny nie daje.
    var OWN_TEXT = 'bez oceny w pakiecie';
    // PR6: operator wyniku z koperty oceny („<0,1”) w zapisie dla lekarza i stany wyróżnienia wspólnego widoku oceny.
    var OPERATOR_TEXT = { '<': '<', '<=': '≤', '>': '>', '>=': '≥', '=': '' };
    var VISUAL_STATES = ['is-normal', 'is-below', 'is-above', 'is-uwaga-low', 'is-uwaga-high'];
    var CENSORED_LAB_TEXT = 'norma z wydruku — wynik z operatorem, bez oceny';
    // Norma z wydruku (LAB-PAKIETY PR2): trzy kategorie, bez „znacznie” — jak norma wpisu w historii wyników.
    var LAB_STATES = {
      within: { state: 'is-normal', text: 'w normie z wydruku' },
      below: { state: 'is-below', text: 'poniżej normy z wydruku' },
      above: { state: 'is-above', text: 'powyżej normy z wydruku' }
    };
    // Jedna norma „od–do [jednostka]”: kształt, który przyjmuje historia wyników (normCheck w vilda_lab_history.js).
    var SINGLE_RANGE = /^\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(.*?)\s*$/;
    // Znacznik na pasku: dolna granica zakresu w 30%, górna w 70% szerokości (jak pasek wyniku w makiecie).
    var BAR_LOW = 0.3, BAR_HIGH = 0.7, BAR_MIN = 0.03, BAR_MAX = 0.97;

    function own(value, key) { return value != null && Object.prototype.hasOwnProperty.call(value, key); }
    function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
    function finite(value) { return typeof value === 'number' && isFinite(value); }
    function text(value) { return typeof value === 'string' ? value.trim() : ''; }
    function shortLabel(label) { return String(label || '').split('(')[0].trim() || String(label || ''); }

    // data: dane pakietów wbudowanych ({ packages }) albo gotowa lista pakietów (listPackages).
    function findPackage(data, key) {
      var wanted = text(String(key == null ? '' : key)).toLowerCase();
      var list = Array.isArray(data) ? data : data && Array.isArray(data.packages) ? data.packages : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && (String(list[i].id).toLowerCase() === wanted || String(list[i].slug).toLowerCase() === wanted)) return list[i];
      }
      return null;
    }

    function unitOf(substance, symbol) {
      var units = substance && Array.isArray(substance.units) ? substance.units : [];
      for (var i = 0; i < units.length; i++) if (units[i] && units[i].symbol === symbol) return units[i];
      return null;
    }

    // Wiersze formularza: badania pakietu obecne w katalogu przelicznika, z jego jednostkami.
    // ownKind(id): 'puberty' | 'single' | '' — czy pojedyncze badanie ocenia to badanie po swojemu (PR4).
    function describeAnalytes(pkg, converter, ownKind) {
      var rows = [];
      var ids = pkg && Array.isArray(pkg.analytes) ? pkg.analytes : [];
      ids.forEach(function (id) {
        var substance = converter && typeof converter.find === 'function' ? converter.find(id) : null;
        if (!substance || substance.id !== id || !Array.isArray(substance.units) || !substance.units.length) return;
        rows.push({
          id: substance.id, label: substance.label_pl, short: shortLabel(substance.label_pl),
          own: typeof ownKind === 'function' ? ownKind(substance.id) || '' : '',
          canonicalUnit: substance.canonical_si, precision: substance.precision || 3,
          units: substance.units.map(function (unit) { return { symbol: unit.symbol, label: unit.label || unit.symbol }; })
        });
      });
      return rows;
    }

    // Jednostka pola: zapamiętana, jeśli badanie ją ma; inaczej jednostka SI katalogu.
    function pickUnit(row, preferred) {
      var symbols = row && Array.isArray(row.units) ? row.units.map(function (unit) { return unit.symbol; }) : [];
      if (preferred && symbols.indexOf(preferred) !== -1) return preferred;
      if (row && symbols.indexOf(row.canonicalUnit) !== -1) return row.canonicalUnit;
      return symbols[0] || '';
    }

    // ── Ustawienia urządzenia: ostatnio wybrane jednostki ──
    function normalizeSettings(value) {
      var out = { schemaVersion: 1, units: {} };
      if (!record(value) || value.schemaVersion !== 1 || !record(value.units)) return out;
      Object.keys(value.units).forEach(function (key) {
        var unit = value.units[key];
        if (/^[a-z0-9_]{1,40}$/.test(key) && typeof unit === 'string' && unit && unit.length <= 40) out.units[key] = unit;
      });
      // PR4: pakiet wybrany ostatnio na tym urządzeniu (identyfikator pakietu wbudowanego albo własnego).
      if (typeof value.lastPackage === 'string' && /^[a-z0-9]{1,24}$/.test(value.lastPackage)) out.lastPackage = value.lastPackage;
      return out;
    }
    function registered(persistence) {
      var meta = persistence && persistence.MODULE_KEY_META && persistence.MODULE_KEY_META[SETTINGS_KEY];
      return !!(meta && meta.kind === 'preference' && meta.storage === 'local-persistent');
    }
    function readSettings(persistence) {
      if (!registered(persistence) || typeof persistence.readPreferenceJSON !== 'function') return normalizeSettings(null);
      try { return normalizeSettings(persistence.readPreferenceJSON(SETTINGS_KEY, null)); }
      catch (_) { return normalizeSettings(null); }
    }
    function rememberUnits(persistence, units) {
      if (!registered(persistence) || typeof persistence.writePreferenceJSON !== 'function') return false;
      var settings = readSettings(persistence);
      var next = normalizeSettings({ schemaVersion: 1, units: Object.assign({}, settings.units, record(units) ? units : {}), lastPackage: settings.lastPackage });
      try { return persistence.writePreferenceJSON(SETTINGS_KEY, next) === true; }
      catch (_) { return false; }
    }
    function rememberPackage(persistence, id) {
      if (!registered(persistence) || typeof persistence.writePreferenceJSON !== 'function') return false;
      var settings = readSettings(persistence);
      if (settings.lastPackage === id) return true;
      var next = normalizeSettings({ schemaVersion: 1, units: settings.units, lastPackage: id });
      try { return persistence.writePreferenceJSON(SETTINGS_KEY, next) === true; }
      catch (_) { return false; }
    }

    // ── Własne pakiety konta (LAB-PAKIETY PR4, kreator) ──
    function cleanName(value) { return String(value == null ? '' : value).replace(/[\s\u00a0]+/g, ' ').trim(); }
    function nameKey(value) { return cleanName(value).toLocaleLowerCase('pl'); }
    function cleanAnalytes(value) {
      var out = [];
      (Array.isArray(value) ? value : []).forEach(function (id) {
        if (typeof id === 'string' && ANALYTE_ID.test(id) && out.indexOf(id) === -1) out.push(id);
      });
      return out;
    }
    /* Zapis własnych pakietów: { schemaVersion: 1, updatedAtISO, packages: [{ id, name, analytes }] }.
     * Wpis o złym kształcie, bez nazwy, bez badań, z powtórzonym identyfikatorem albo nazwą jest pomijany;
     * ponad limit — obcinany. Identyfikatorów badań nie sprawdzamy tu z katalogiem: badanie, którego ta wersja
     * przelicznika nie zna, pomija dopiero formularz (describeAnalytes). */
    function normalizeCustom(value) {
      var out = { schemaVersion: 1, updatedAtISO: null, packages: [] };
      if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.packages)) return out;
      if (typeof value.updatedAtISO === 'string' && value.updatedAtISO && value.updatedAtISO.length <= 40) out.updatedAtISO = value.updatedAtISO;
      var ids = {}, names = {};
      value.packages.forEach(function (item) {
        if (out.packages.length >= LIMITS.packages || !record(item)) return;
        var id = typeof item.id === 'string' ? item.id : '', name = cleanName(item.name);
        var analytes = cleanAnalytes(item.analytes).slice(0, LIMITS.analytes);
        if (!PACKAGE_ID.test(id) || ids[id] || !name || name.length > LIMITS.name || names[nameKey(name)] || !analytes.length) return;
        ids[id] = true;
        names[nameKey(name)] = true;
        out.packages.push({ id: id, name: name, analytes: analytes });
      });
      return out;
    }
    // Preferencja konta z osobną kopią na urządzeniu dla każdego konta (perUser, PR5). Adapter bez tej cechy
    // trzymałby jedną kopię dla wszystkich kont urządzenia — wtedy własnych pakietów nie czytamy ani nie piszemy.
    function customRegistered(persistence) {
      var meta = persistence && persistence.MODULE_KEY_META && persistence.MODULE_KEY_META[CUSTOM_KEY];
      return !!(meta && meta.kind === 'preference' && meta.storage === 'cloud-synced' && meta.perUser === true);
    }
    function readCustom(persistence) {
      if (!customRegistered(persistence) || typeof persistence.readPreferenceJSON !== 'function') return normalizeCustom(null);
      try { return normalizeCustom(persistence.readPreferenceJSON(CUSTOM_KEY, null)); }
      catch (_) { return normalizeCustom(null); }
    }
    // Zapis całej listy (także pustej — po usunięciu ostatniego pakietu). Adapter przekazuje go kontu.
    function writeCustom(persistence, custom, nowISO) {
      if (!customRegistered(persistence) || typeof persistence.writePreferenceJSON !== 'function') return false;
      var next = normalizeCustom(Object.assign({}, record(custom) ? custom : {}, { schemaVersion: 1, updatedAtISO: nowISO || new Date().toISOString() }));
      try { return persistence.writePreferenceJSON(CUSTOM_KEY, next) === true; }
      catch (_) { return false; }
    }
    /* Stara kopia urządzenia (LAB-PAKIETY PR5). Wersja 1.3.0 trzymała pakiety pod jednym kluczem dla wszystkich
     * kont urządzenia; od 1.4.0 każde konto ma własną kopię. Po samym urządzeniu nie da się ustalić, czyja jest
     * stara kopia, więc rozstrzyga zapis pakietów konta w sejfie — jeden raz, gdy konto nie ma własnej kopii:
     *   - konto ma pakiety w sejfie → stają się jego kopią na urządzeniu; stara kopia znika, gdy była tą samą listą;
     *   - konto nie ma pakietów → dostaje pustą listę, a stara kopia czeka na konto, do którego należy.
     * Odczyt sejfu (exportSyncPayload) jest kosztowny, dlatego tylko przy starej kopii. Nic nie trafia przy tym
     * do konta ani do synchronizacji (applyPreferenceFromCloud zapisuje samą kopię urządzenia). */
    function ownCopy(persistence) {
      try { return typeof persistence.readPreferenceRaw === 'function' ? persistence.readPreferenceRaw(CUSTOM_KEY, null) : null; }
      catch (_) { return null; }
    }
    function legacyCopy(persistence) {
      try { return typeof persistence.readRaw === 'function' ? persistence.readRaw('cloud-synced', CUSTOM_KEY) : null; }
      catch (_) { return null; }
    }
    // Czy konto czeka na rozstrzygnięcie starej kopii: nie ma własnej kopii, a urządzenie ma starą.
    function legacyPending(persistence) {
      return customRegistered(persistence) && ownCopy(persistence) == null && legacyCopy(persistence) != null;
    }
    function vaultUser(vault) {
      try {
        var user = vault && typeof vault.isUnlocked === 'function' && vault.isUnlocked() && typeof vault.getCurrentUser === 'function' ? vault.getCurrentUser() : null;
        return user && user.userId ? String(user.userId) : '';
      } catch (_) { return ''; }
    }
    /* options: { persistence, vault }. Zwraca Promise z wynikiem: 'none' (nie ma starej kopii), 'own' (konto ma
     * już własną), 'account' (przyjęto pakiety konta z sejfu), 'empty' (konto nie ma pakietów),
     * 'unresolved' (sejf zablokowany, błąd odczytu albo zmiana konta w trakcie — nic nie zapisano). */
    function adoptLegacy(options) {
      options = options || {};
      var persistence = options.persistence, vault = options.vault;
      return Promise.resolve().then(function () {
        if (!customRegistered(persistence)) return 'none';
        if (ownCopy(persistence) != null) return 'own';
        var legacy = legacyCopy(persistence);
        if (legacy == null) return 'none';
        var user = vaultUser(vault);
        if (!user || typeof vault.exportSyncPayload !== 'function' || typeof persistence.applyPreferenceFromCloud !== 'function') return 'unresolved';
        return Promise.resolve(vault.exportSyncPayload()).then(function (payload) {
          // Odczyt sejfu trwa: w tym czasie mogło zmienić się konto albo przyjść własna kopia z synchronizacji.
          if (vaultUser(vault) !== user) return 'unresolved';
          if (ownCopy(persistence) != null) return 'own';
          var entry = payload && record(payload.userPreferences) ? payload.userPreferences[CUSTOM_KEY] : null;
          var value = entry && typeof entry.value === 'string' ? entry.value : null;
          if (value == null) {
            return persistence.applyPreferenceFromCloud(CUSTOM_KEY, JSON.stringify(normalizeCustom(null))) === true ? 'empty' : 'unresolved';
          }
          if (persistence.applyPreferenceFromCloud(CUSTOM_KEY, value) !== true) return 'unresolved';
          if (value === legacy && typeof persistence.removeKey === 'function') persistence.removeKey('cloud-synced', CUSTOM_KEY);
          return 'account';
        });
      }).catch(function () { return 'unresolved'; });
    }
    // Lista wyboru: pakiety wbudowane, potem własne — w kolejności zapisu. slug własnego pakietu to jego identyfikator.
    function listPackages(data, custom) {
      var out = [];
      (data && Array.isArray(data.packages) ? data.packages : []).forEach(function (pkg) {
        out.push({ id: pkg.id, slug: pkg.slug, label: pkg.label, analytes: pkg.analytes.slice(), builtin: true });
      });
      normalizeCustom(custom).packages.forEach(function (pkg) {
        out.push({ id: pkg.id, slug: pkg.id, label: pkg.name, analytes: pkg.analytes.slice(), builtin: false });
      });
      return out;
    }
    /* Sprawdzenie pakietu z kreatora. options: { name, analytes, id (edycja), custom, data, converter }.
     * Zwraca { ok, errors: { name, analytes, limit }, package: { id, name, analytes } }. Nazwa nie może powtarzać
     * nazwy innego pakietu, także wbudowanego (bez rozróżniania wielkości liter). */
    function validatePackage(options) {
      options = options || {};
      var custom = normalizeCustom(options.custom), errors = {};
      var name = cleanName(options.name), analytes = cleanAnalytes(options.analytes), converter = options.converter;
      var editing = typeof options.id === 'string' && custom.packages.some(function (pkg) { return pkg.id === options.id; });
      var id = editing ? options.id : null;
      if (!name) errors.name = 'Podaj nazwę pakietu.';
      else if (name.length > LIMITS.name) errors.name = 'Nazwa pakietu może mieć najwyżej ' + LIMITS.name + ' znaków.';
      else if (listPackages(options.data, custom).some(function (pkg) { return pkg.id !== id && nameKey(pkg.label) === nameKey(name); })) errors.name = 'Masz już pakiet o tej nazwie.';
      var unknown = analytes.filter(function (analyteId) {
        var substance = converter && typeof converter.find === 'function' ? converter.find(analyteId) : null;
        return !substance || substance.id !== analyteId;
      });
      if (!analytes.length) errors.analytes = 'Dodaj co najmniej jedno badanie.';
      else if (unknown.length) errors.analytes = 'Pakiet może zawierać tylko badania z przelicznika.';
      else if (analytes.length > LIMITS.analytes) errors.analytes = 'Pakiet może mieć najwyżej ' + LIMITS.analytes + ' badań.';
      if (!editing && custom.packages.length >= LIMITS.packages) errors.limit = 'Możesz mieć najwyżej ' + LIMITS.packages + ' własnych pakietów.';
      return { ok: !Object.keys(errors).length, errors: errors, package: { id: id, name: name, analytes: analytes } };
    }
    function newPackageId(custom, random) {
      var taken = {}, next = typeof random === 'function' ? random : Math.random;
      normalizeCustom(custom).packages.forEach(function (pkg) { taken[pkg.id] = true; });
      for (var attempt = 0; attempt < 50; attempt++) {
        var id = 'u';
        while (id.length < 11) id += Math.min(35, Math.max(0, Math.floor(next() * 36))).toString(36);
        if (!taken[id]) return id;
      }
      return null;
    }
    /* Pakiet z kreatora na liście własnych pakietów: nowy na końcu, edytowany w swoim miejscu.
     * options jak validatePackage (+ random). Zwraca { ok, errors, custom, id }; custom to lista do zapisu. */
    function savePackage(options) {
      options = options || {};
      var custom = normalizeCustom(options.custom), check = validatePackage(options);
      if (!check.ok) return { ok: false, errors: check.errors, custom: custom, id: null };
      var id = check.package.id || newPackageId(custom, options.random);
      if (!id) return { ok: false, errors: { limit: 'Nie udało się nadać identyfikatora pakietu — spróbuj ponownie.' }, custom: custom, id: null };
      var entry = { id: id, name: check.package.name, analytes: check.package.analytes };
      var packages = check.package.id
        ? custom.packages.map(function (pkg) { return pkg.id === id ? entry : pkg; })
        : custom.packages.concat([entry]);
      return { ok: true, errors: {}, custom: { schemaVersion: 1, updatedAtISO: custom.updatedAtISO, packages: packages }, id: id };
    }
    function removePackage(custom, id) {
      var current = normalizeCustom(custom);
      return { schemaVersion: 1, updatedAtISO: current.updatedAtISO, packages: current.packages.filter(function (pkg) { return pkg.id !== id; }) };
    }
    /* Katalog kreatora: badania przelicznika w grupach i kolejności danych (LabUnitsData.list()).
     * Zwraca [{ label, items: [{ id, label, short, own }] }]. */
    function catalog(data, ownKind) {
      var groups = [], byName = {};
      (data && typeof data.list === 'function' ? data.list() : []).forEach(function (substance) {
        if (!substance || typeof substance.id !== 'string' || !Array.isArray(substance.units) || !substance.units.length) return;
        var name = text(substance.group) || 'Inne';
        if (!byName[name]) { byName[name] = { label: name, items: [] }; groups.push(byName[name]); }
        byName[name].items.push({ id: substance.id, label: substance.label_pl, short: shortLabel(substance.label_pl),
          own: typeof ownKind === 'function' ? ownKind(substance.id) || '' : '' });
      });
      return groups;
    }
    // Tekst do wyszukiwania badania: małe litery, bez znaków diakrytycznych („ł” też).
    function searchKey(value) {
      var out = String(value == null ? '' : value).toLowerCase().replace(/ł/g, 'l');
      try { out = out.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (_) { /* bez normalizacji */ }
      return out.replace(/[\s\u00a0]+/g, ' ').trim();
    }

    // Zrzut normy jak captureLabRange w przeliczniku: ten sam wybór zakresu, wiersz „when”, źródła i wersje.
    function captureRange(options, substance, evaluation, raw) {
      var converter = options.converter, snapshot = options.snapshot, patient = options.patient || {};
      if (!snapshot || typeof snapshot.create !== 'function' || typeof converter.selectRange !== 'function') return undefined;
      var range = converter.selectRange(substance, patient);
      if (!range) return undefined;
      var unitDef = unitOf(substance, evaluation.unit), row = null;
      (substance.reference_ranges_si || []).forEach(function (item) { if (range.id && item.id === range.id) row = item; });
      var data = options.data;
      var envelope = snapshot.normalize(snapshot.create({
        analyte: substance.id, evaluation: evaluation, range: range, when: row ? row.when : null, patient: patient,
        factorToSi: unitDef ? unitDef.factor_to_si : null,
        measurement: { raw: raw, sourceUnit: evaluation.unit },
        sources: (range.source_ids || []).map(function (id) {
          var source = typeof converter.findSource === 'function' && converter.findSource(id) || {};
          return { id: id, label: source.label_short || null, citation: source.full_cite || null, url: source.url || null };
        }),
        versions: { engine: 'LabUnitConverter ' + converter.version, data: 'LabUnitsData ' + (data && data.version || '') },
        // Koperta bez chwili zapisu nie przechodzi normalizacji — domyślnie teraz.
          capturedAtISO: options.capturedAtISO || new Date().toISOString()
      }));
      // Bez pomiaru w zrzucie (rozjazd wejścia, brak granic) wynik zapisuje się bez normy — jak przy przypięciu.
      return envelope && envelope.measurement ? envelope : undefined;
    }

    function markerPosition(value, low, high) {
      if (!finite(value) || !finite(low) || !finite(high) || !(high > low)) return null;
      var position = BAR_LOW + (value - low) / (high - low) * (BAR_HIGH - BAR_LOW);
      return Math.min(BAR_MAX, Math.max(BAR_MIN, position));
    }

    // ── Norma z wydruku (LAB-PAKIETY PR2, decyzje właściciela 2026-11-12 i 2026-11-13) ──
    function normalizeUnit(unit) { return String(unit == null ? '' : unit).trim().replace(/\s+/g, ' ').replace(/µ/g, 'μ'); }
    // Liczba w zapisie normy: przecinek dziesiętny, bez notacji wykładniczej (inaczej historia nie przyjmie normy).
    function plainNumber(value) {
      if (!finite(value) || value < 0) return null;
      var out = String(value);
      return /^\d+(\.\d+)?$/.test(out) ? out.replace('.', ',') : null;
    }
    /* Norma laboratorium wpisana z wydruku, w jednostce wyniku.
     * options: { converter, low, high, unit }; status: 'empty' (oba pola puste), 'invalid' (error), 'ok'.
     * text ma postać pola „Norma” edytora wyniku („0,6–4,8 mIU/L”) i trafia do labResult.norm. */
    function parseLabNorm(options) {
      options = options || {};
      var converter = options.converter;
      var lowRaw = text(options.low), highRaw = text(options.high), unit = text(options.unit);
      if (!lowRaw && !highRaw) return { status: 'empty' };
      if (!lowRaw || !highRaw) return { status: 'invalid', error: 'Podaj obie granice normy: od i do.' };
      var low = converter.parseNumber(lowRaw), high = converter.parseNumber(highRaw);
      var lowText = plainNumber(low), highText = plainNumber(high);
      if (lowText === null || highText === null) return { status: 'invalid', error: 'Granice normy muszą być liczbami, np. 0,6 i 4,8.' };
      if (!(high > low)) return { status: 'invalid', error: 'Górna granica normy musi być większa od dolnej.' };
      return { status: 'ok', low: low, high: high, unit: unit, text: lowText + '–' + highText + (unit ? ' ' + unit : '') };
    }
    // Ta sama reguła co strzałka normy wpisu w historii: powyżej górnej granicy ↑, poniżej dolnej ↓, granice należą do normy.
    function classifyLabNorm(value, norm) {
      return value > norm.high ? 'above' : value < norm.low ? 'below' : 'within';
    }
    function describeLabAssessment(row, appView) {
      var norm = row.norm, kind = classifyLabNorm(row.valueNum, norm);
      return {
        state: LAB_STATES[kind].state, text: LAB_STATES[kind].text, classification: kind, lab: true,
        own: appView && appView.own || '',
        // Źródła zostają przy normie aplikacji, która nadal jest pokazana obok.
        bounds: norm.text, population: '', subject: '', sources: appView && appView.sources || [], general: false,
        marker: markerPosition(row.valueNum, norm.low, norm.high),
        // Norma aplikacji zostaje do wglądu obok; oceny nie daje.
        app: appView && appView.bounds ? { bounds: appView.bounds, population: appView.population, general: appView.general } : null
      };
    }

    /* Norma i jednostka z ostatniego zapisanego wyniku tego samego badania u tego samego pacjenta.
     * Decyzja właściciela 2026-11-13: podpowiedź pochodzi wyłącznie stąd; pacjent bez wcześniejszego wyniku
     * nie dostaje żadnej podpowiedzi. Liczy się tylko najnowszy wynik liczbowy (data badania, potem chwila
     * zapisu); gdy nie ma on normy z wydruku — podpowiedzi normy nie ma, starszych wyników nie przeszukujemy.
     * notes: notatki pacjenta z sejfu. Zwraca { <badanie>: { unit, dateISO, norm: { low, high, text } | null } }. */
    function previousResults(notes, analyteIds) {
      var wanted = Array.isArray(analyteIds) ? analyteIds : [], latest = {};
      (Array.isArray(notes) ? notes : []).forEach(function (note) {
        var lab = note && record(note.labResult) ? note.labResult : null;
        if (!lab || note.category !== CATEGORY || wanted.indexOf(lab.testKey) === -1 || !finite(lab.valueNum) || !text(lab.unit)) return;
        var stamp = [text(note.clinicalDateISO).slice(0, 10), text(note.updatedAtISO) || text(note.createdAtISO)];
        var current = latest[lab.testKey];
        if (current && !(stamp[0] > current.stamp[0] || stamp[0] === current.stamp[0] && stamp[1] > current.stamp[1])) return;
        latest[lab.testKey] = { stamp: stamp, lab: lab };
      });
      var out = {};
      Object.keys(latest).forEach(function (id) {
        var lab = latest[id].lab, unit = text(lab.unit), norm = null;
        var shape = typeof lab.norm === 'string' ? SINGLE_RANGE.exec(lab.norm) : null;
        if (shape && (!shape[3] || normalizeUnit(shape[3]) === normalizeUnit(unit))) {
          var low = shape[1].replace('.', ','), high = shape[2].replace('.', ',');
          if (parseFloat(high.replace(',', '.')) > parseFloat(low.replace(',', '.'))) norm = { low: low, high: high, text: low + '–' + high + ' ' + unit };
        }
        out[id] = { unit: unit, dateISO: latest[id].stamp[0] || null, norm: norm };
      });
      return out;
    }

    // Opis oceny dla formularza: tekst i kategoria pochodzą z tego samego zrzutu, który trafi do zapisu.
    function describeAssessment(row, options) {
      var converter = options.converter, snapshot = options.snapshot;
      var view = { state: '', text: 'brak zakresu referencyjnego w aplikacji', bounds: '', population: '', subject: '', sources: [], marker: null, general: false };
      if (!own(row, 'range') || !snapshot || typeof snapshot.describe !== 'function') return view;
      var format = function (n) { return converter.formatNumber(n, row.precision); };
      var info = snapshot.describe(row.range, { formatNumber: format });
      if (!info) return view;
      view.bounds = info.bounds;
      view.population = info.population;
      view.subject = info.subject;
      view.sources = info.sources;
      if (info.status === 'general') {
        view.general = true;
        view.text = GENERAL_TEXT;
        return view;
      }
      if (info.classification && STATES[info.classification]) {
        view.classification = info.classification;
        view.state = STATES[info.classification].state;
        view.text = STATES[info.classification].text;
        var display = row.range.display;
        view.marker = display ? markerPosition(row.valueNum, display.low, display.high) : null;
        return view;
      }
      view.text = 'bez oceny względem zakresu';
      return view;
    }

    /* ── Ocena pokwitaniowa w pakiecie (LAB-PAKIETY PR6, makieta i decyzje właściciela 2026-11-13) ──
     * LH, FSH, inhibinę B i testosteron całkowity ocenia silnik pojedynczego badania: strona oddaje gotową kopertę
     * oceny (VildaLabSnapshot) dla stanu domyślnego pojedynczego badania i bieżących danych pacjenta. Pakiet jej
     * nie przelicza i nie ma własnych norm: zapisuje ją z wynikiem (jak przypięcie pojedynczego wyniku) i opisuje
     * słowami to, co pokazuje wspólny widok oceny (VildaLabAssessmentUI.buildView). */
    function recordedMeasurement(envelope, analyteId, raw, unit) {
      var evaluation = record(envelope) && envelope.status === 'recorded' && record(envelope.evaluation) ? envelope.evaluation : null;
      var m = evaluation && evaluation.analyte === analyteId && record(evaluation.measurement) ? evaluation.measurement : null;
      return m && m.status === 'valid' && text(m.raw) === raw && m.sourceUnit === unit ? m : null;
    }
    function lowerFirst(value) { var out = text(value); return out ? out.charAt(0).toLocaleLowerCase('pl') + out.slice(1) : ''; }
    // Zakres porównania w tekście do skopiowania: sama granica — bez jednostki wyniku i bez opisu granicy oznaczalności.
    function compactRange(rangeText, unit) {
      var out = text(rangeText).replace(/^Zakres:\s*/, '').replace(/^Górna granica:\s*/, '≤');
      if (unit && out.slice(-unit.length) === unit) out = out.slice(0, out.length - unit.length).replace(/[\s\u00a0]+$/, '');
      var segments = out.split(/;\s*/);
      out = segments[segments.length - 1];
      var both = /^≥\s*(\S+)\s+i\s+≤\s*(\S+)$/.exec(out);
      return both ? both[1] + '–' + both[2] : out;
    }
    function femaleTtFixed(evaluation) {
      var input = record(evaluation.input) ? evaluation.input : {};
      return evaluation.analyte === 'testosterone_total' && input.sex === 'F' && input.contextBasis === 'current-patient' && !input.sampleDateISO;
    }
    function describePuberty(row, envelope, options) {
      var ui = options.assessmentUI, evaluation = envelope.evaluation;
      var view = { state: '', text: '', bounds: '', population: '', subject: '', sources: [], marker: null, general: false,
        puberty: true, comparisons: [], alert: null };
      var built = null;
      try {
        built = ui && typeof ui.buildView === 'function'
          ? ui.buildView(evaluation, { live: true, displayUnit: row.unit, femaleTtFixedDecimals: femaleTtFixed(evaluation) }) : null;
      } catch (_) { built = null; }
      if (!built || built.valid !== true || !record(built.result)) return view;
      if (VISUAL_STATES.indexOf(built.result.visualState) !== -1) view.state = built.result.visualState;
      var alert = built.result.visualAlert;
      if (record(alert)) {
        view.alert = { label: text(alert.label), scope: text(alert.scope) + (alert.automatic ? ' · orientacyjnie' : alert.conditional ? ' · warunkowo' : '') };
      }
      // Te same porównania, które rysuje wspólny widok: bez wariantów do wyboru (cykl) i bez osi stadium tam,
      // gdzie profil jej nie używa.
      (Array.isArray(built.comparisons) ? built.comparisons : []).forEach(function (comparison) {
        if (!record(comparison) || comparison.key === 'variant' || comparison.key === 'local') return;
        if ((built.pretermProfile || built.adultProfile) && comparison.key === 'stage') return;
        if (['within', 'above', 'below', 'indeterminate'].indexOf(comparison.status) === -1) return;
        view.comparisons.push({ key: text(comparison.key), title: text(comparison.shortTitle), label: text(comparison.visualLabel),
          range: compactRange(comparison.rangeText, row.unit), status: comparison.status });
      });
      return view;
    }
    // Wynik z operatorem względem normy z wydruku: ocena tylko wtedy, gdy operator ją przesądza.
    function describeCensoredLab(row, appView, measured) {
      var norm = row.norm, operator = measured.operator, bound = measured.sourceValue;
      var kind = (operator === '<' && bound <= norm.low) || (operator === '<=' && bound < norm.low) ? 'below'
        : (operator === '>' && bound >= norm.high) || (operator === '>=' && bound > norm.high) ? 'above' : '';
      var view = describeLabAssessment(row, appView);
      view.marker = null;
      if (kind) { view.state = LAB_STATES[kind].state; view.text = LAB_STATES[kind].text; view.classification = kind; }
      else { view.state = ''; view.text = CENSORED_LAB_TEXT; delete view.classification; }
      return view;
    }

    /* Ocena jednego wiersza pakietu.
     * options: { converter, snapshot, data, analyteId, raw, unit, patient, capturedAtISO, normLow, normHigh, own }
     * PR6: assess(analyteId, raw, unit) — koperta oceny pokwitaniowej od strony (albo undefined, gdy niedostępna);
     * assessmentUI — wspólny widok oceny. Wynik z kopertą dostaje ocenę w pakiecie i może mieć zapis z operatorem.
     * status: 'empty' (puste pole — wiersz pomijany), 'invalid' (error), 'ok'.
     * normLow/normHigh: norma z wydruku w jednostce wyniku (PR2); puste = norma aplikacji.
     * own ('puberty' | 'single', PR4): pojedyncze badanie ocenia to badanie po swojemu — pakiet nie dobiera mu
     * zakresu katalogu i nie zapisuje zrzutu normy (tak samo jak przypięcie wyniku); zostaje wartość i norma z wydruku. */
    function evaluateRow(options) {
      options = options || {};
      var converter = options.converter, id = options.analyteId;
      var raw = text(options.raw);
      var row = { status: 'empty', analyteId: id, raw: raw, unit: options.unit || '' };
      if (!raw) return row;
      row.status = 'invalid';
      var substance = converter && typeof converter.find === 'function' ? converter.find(id) : null;
      if (!substance) { row.error = 'Badanie nie jest dostępne w przeliczniku.'; return row; }
      row.test = substance.label_pl;
      row.short = shortLabel(substance.label_pl);
      var evaluation = converter.evaluate(id, { value: raw, unit: options.unit, patient: options.patient || {} });
      // PR6: silnik pokwitaniowy przyjmuje też zapis z operatorem („<0,1”), którego katalog nie zna. Liczba za
      // operatorem przechodzi wtedy przez katalog tylko po to, żeby dostać jednostkę i przeliczenie.
      var envelope = null;
      if (options.own === 'puberty' && typeof options.assess === 'function') {
        try { envelope = options.assess(id, raw, text(options.unit)); } catch (_) { envelope = null; }
      }
      var measured = envelope ? recordedMeasurement(envelope, id, raw, text(options.unit)) : null;
      var censored = measured && measured.isExact !== true && finite(measured.sourceValue) && own(OPERATOR_TEXT, measured.operator) ? measured : null;
      if (measured && measured.isExact !== true && !censored) measured = null;
      if (censored) evaluation = converter.evaluate(id, { value: String(censored.sourceValue).replace('.', ','), unit: options.unit, patient: options.patient || {} });
      if (!evaluation || evaluation.ok !== true) { row.error = evaluation && evaluation.error || 'Nie udało się ocenić wyniku.'; return row; }
      var unitDef = unitOf(substance, evaluation.unit), target = unitOf(substance, substance.canonical_si);
      var precision = substance.precision || 3;
      var operator = censored ? OPERATOR_TEXT[censored.operator] : '';
      row.status = 'ok';
      row.unit = evaluation.unit;
      row.unitLabel = unitDef && unitDef.label || evaluation.unit;
      row.precision = precision;
      row.valueNum = censored ? null : evaluation.value;
      if (censored) row.censored = true;
      // Wynik w jednostce SI katalogu — jak domyślna jednostka docelowa pojedynczego badania.
      row.converted = operator + converter.formatNumber(target && target.factor_to_si ? evaluation.siValue / target.factor_to_si : evaluation.siValue, precision)
        + ' ' + substance.canonical_si;
      row.shown = operator + converter.formatNumber(evaluation.value, precision);
      row.own = options.own === 'puberty' || options.own === 'single' ? options.own : '';
      // Silnik nie ocenia bez dodatkowego kontekstu próbki (np. estradiol u dorosłej kobiety bez fazy cyklu);
      // pakiet nie ma tych pól — karta wyniku odsyła do pojedynczego badania.
      if (!row.own && evaluation.reference_context_required === true) row.contextRequired = true;
      // P-E2-MENARCHE (R5): silnik dobrał kontekst jak u dorosłej na podstawie lat od menarche — karta wyniku
      // powtarza jego zdanie pod notą o kontekście badania. Tekst i liczby pochodzą z silnika (dane estradiolu).
      if (row.contextRequired && typeof evaluation.reference_basis_pl === 'string' && evaluation.reference_basis_pl) {
        row.contextBasis = evaluation.reference_basis_pl;
      }
      var range = row.own ? undefined : captureRange(options, substance, evaluation, raw);
      if (range !== undefined) {
        row.range = range;
        // Liczba jak w przeliczniku („1 000” = 1000) — to samo pole co przy przypięciu pojedynczego wyniku.
        row.valueNum = range.measurement.sourceValue;
      }
      row.view = row.own
        ? { state: '', text: OWN_TEXT, bounds: '', population: '', subject: '', sources: [], marker: null, general: false, own: row.own }
        : describeAssessment(row, options);
      if (measured && row.unit === measured.sourceUnit) {
        // PR6: ocena silnika pokwitaniowego — ta sama koperta, którą zapisuje przypięcie pojedynczego wyniku.
        row.assessment = envelope;
        if (!censored) row.valueNum = measured.sourceValue;
        row.view = describePuberty(row, envelope, options);
      }
      // Norma z wydruku zastępuje normę aplikacji dla tego wyniku; błędna wstrzymuje zapis, a ocena zostaje przy normie aplikacji.
      var labNorm = parseLabNorm({ converter: converter, low: options.normLow, high: options.normHigh, unit: evaluation.unit });
      if (labNorm.status === 'invalid') row.normError = labNorm.error;
      if (labNorm.status === 'ok') {
        row.norm = labNorm;
        var appView = row.view;
        row.view = censored ? describeCensoredLab(row, appView, censored) : describeLabAssessment(row, appView);
        if (row.assessment) {
          // Decyzja właściciela 2026-11-13: wynik niesie jedną normę — wpisana norma z wydruku zastępuje ocenę
          // pokwitaniową aplikacji na ekranie i w zapisie; łącze do pojedynczego badania zostaje.
          delete row.assessment;
          row.view.own = row.own;
          row.view.replaced = true;
        }
      }
      return row;
    }

    /* options jak evaluateRow oraz (PR4): patientFor(analyteId) — pacjent dla danego badania (strona dokłada
     * metodę 17-OHP i nośnik wieku estradiolu), ownKind(analyteId) — rodzaj własnej oceny badania. */
    function evaluatePackage(options, inputs) {
      options = options || {};
      return (Array.isArray(inputs) ? inputs : []).map(function (input) {
        var extra = { analyteId: input.analyteId, raw: input.raw, unit: input.unit, normLow: input.normLow, normHigh: input.normHigh };
        if (typeof options.patientFor === 'function') extra.patient = options.patientFor(input.analyteId) || {};
        if (typeof options.ownKind === 'function') extra.own = options.ownKind(input.analyteId) || '';
        return evaluateRow(Object.assign({}, options, extra));
      });
    }

    function validDate(dateISO, todayISO) {
      if (typeof dateISO !== 'string' || !ISO_DATE.test(dateISO)) return 'Podaj datę pobrania.';
      var parts = dateISO.split('-').map(Number), date = new Date(parts[0], parts[1] - 1, parts[2]);
      if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return 'Podaj prawidłową datę pobrania.';
      if (typeof todayISO === 'string' && ISO_DATE.test(todayISO) && dateISO > todayISO) return 'Data pobrania nie może być późniejsza niż dziś.';
      return '';
    }

    // Wiek wizyty w miesiącach z danych sesji — ta sama kotwica co przy przypięciu (lab_pin_result.js).
    function linkedAgeMonths(patient) {
      if (!patient) return null;
      var months = 0;
      if (patient.age != null && isFinite(patient.age)) months += parseInt(patient.age, 10) * 12;
      if (patient.ageMonths != null && isFinite(patient.ageMonths)) months += parseInt(patient.ageMonths, 10);
      return months > 0 ? months : null;
    }
    function formatVisitAge(months) {
      if (!months) return '';
      var years = Math.floor(months / 12), rest = months % 12;
      return years + ' l' + (rest ? ' ' + rest + ' m' : '');
    }
    function localISO(date) {
      var pad = function (value) { return (value < 10 ? '0' : '') + value; };
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    }
    function formatDate(dateISO) {
      return typeof dateISO === 'string' && ISO_DATE.test(dateISO) ? dateISO.slice(8, 10) + '.' + dateISO.slice(5, 7) + '.' + dateISO.slice(0, 4) : '';
    }

    /* Notatka wyniku w postaci zapisu „Przypnij do wizyty”.
     * options: { row (status 'ok'), patientId, dateISO, comment, linkedAgeMonths, snapshot } */
    function buildNote(options) {
      var row = options.row;
      var comment = text(options.comment).slice(0, COMMENT_MAX);
      var entered = row.raw + ' ' + row.unitLabel;
      var lab = { test: row.test, value: entered + ' = ' + row.converted };
      lab.testKey = row.analyteId;
      if (row.valueNum != null) lab.valueNum = row.valueNum;
      lab.unit = row.unit;
      // Norma z wydruku: to samo pole i ten sam wiersz treści co „Norma” w edytorze wyniku karty pacjenta.
      // Zastępuje normę aplikacji, więc wynik niesie JEDNĄ normę: zrzut normy aplikacji nie jest wtedy zapisywany.
      // Z oboma historia oceniałaby wynik przeliczony na inną jednostkę normą aplikacji (vilda_lab_history.js:
      // norma z wpisu nie obowiązuje po przeliczeniu, zrzut zakresu — tak), czyli inaczej niż formularz.
      var norm = row.norm && row.norm.status === 'ok' ? row.norm.text : '';
      var assessments = options.assessmentSnapshot;
      if (norm) lab.norm = norm;
      else if (own(row, 'assessment') && assessments && typeof assessments.normalize === 'function' && typeof assessments.reconcile === 'function') {
        // PR6: ta sama postać co przypięcie pojedynczego wyniku z oceną (lab_pin_result.js): pole wartości niesie
        // sam zapis wyniku, a koperta oceny jest wiązana z wynikiem i datą badania. Ocena dotyczy danych pacjenta
        // z dnia wpisu; inna data pobrania unieważnia ją dokładnie tak, jak zmiana daty w oknie przypięcia.
        lab.value = row.raw;
        lab.assessment = assessments.normalize(row.assessment);
        // PR7: assessedForISO — dzień, dla którego strona policzyła ocenę (wiek w dniu pobrania). Gdy to dzień
        // pobrania, ocena zapisuje się jako aktualna; ocena dla dzisiejszego wieku przy innej dacie — jak dotąd.
        lab = assessments.reconcile(lab, lab, options.assessedForISO || options.todayISO || options.dateISO, options.dateISO);
      } else if (own(row, 'range') && options.snapshot && typeof options.snapshot.normalize === 'function') lab.range = options.snapshot.normalize(row.range);
      var note = {
        patientId: options.patientId,
        title: row.test + ': ' + entered,
        body: '= ' + row.converted + (comment ? '\n' + comment : '') + (norm ? '\nNorma: ' + norm : ''),
        category: CATEGORY,
        clinicalDateISO: options.dateISO,
        labResult: lab
      };
      if (options.linkedAgeMonths) note.linkedAgeMonths = options.linkedAgeMonths;
      return note;
    }

    /* Plan zapisu pakietu: tylko wypełnione, poprawne wiersze; błąd w którymkolwiek wstrzymuje cały zapis.
     * Zwraca { ok, error, notes, rows }. */
    function planSave(options) {
      options = options || {};
      var rows = Array.isArray(options.rows) ? options.rows : [];
      var invalid = rows.filter(function (row) { return row.status === 'invalid'; });
      var filled = rows.filter(function (row) { return row.status === 'ok'; });
      if (!options.patientId) return { ok: false, error: 'Wybierz pacjenta, aby zapisać wyniki w jego karcie.', notes: [], rows: [] };
      if (invalid.length) {
        return { ok: false, error: 'Popraw wynik: ' + invalid.map(function (row) { return row.short || row.analyteId; }).join(', ') + '.', notes: [], rows: [] };
      }
      if (!filled.length) return { ok: false, error: 'Wpisz co najmniej jeden wynik.', notes: [], rows: [] };
      var badNorms = filled.filter(function (row) { return !!row.normError; });
      if (badNorms.length) {
        return { ok: false, error: 'Popraw normę z wydruku: ' + badNorms.map(function (row) { return row.short; }).join(', ') + '.', notes: [], rows: [] };
      }
      var dateError = text(options.dateError) || validDate(options.dateISO, options.todayISO);
      if (dateError) return { ok: false, error: dateError, notes: [], rows: [] };
      return {
        ok: true, error: '', rows: filled,
        notes: filled.map(function (row) {
          return buildNote({ row: row, patientId: options.patientId, dateISO: options.dateISO, comment: options.comment,
            linkedAgeMonths: options.linkedAgeMonths, snapshot: options.snapshot,
            assessmentSnapshot: options.assessmentSnapshot, todayISO: options.todayISO, assessedForISO: options.assessedForISO });
        })
      };
    }

    /* Tekst do schowka (LAB-PAKIETY PR3, propozycja właściciela 2026-11-13): wyniki pakietu kopiuje przycisk przy
     * formularzu, nie karta „Podsumowanie wyników”. Jeden wiersz na wypełniony wynik, w kolejności pakietu:
     *   <badanie>: <wartość> <jednostka>[ — <ocena, gdy poza normą>][ (<norma>)]
     * Ocena i norma to dokładnie te, które pokazuje karta wyniku: norma z wydruku, gdy ją wpisano, inaczej norma
     * aplikacji. Wynik w normie nie dostaje dopisku. Ocena idzie słowami, bez strzałek: zapis do schowka
     * (vilda_schowek.js) zamienia „↑” na „wzrost”, a przy wyniku badania czytałoby się to jak zmiana w czasie. */
    function copyBounds(row, bounds) {
      var value = text(bounds), unit = text(row.unit);
      // Norma jest w jednostce wyniku, która stoi tuż przed nią — bez powtarzania jednostki.
      if (unit && value.slice(-unit.length) === unit) value = value.slice(0, value.length - unit.length);
      return value.replace(/[\s\u00a0]+$/, '');
    }
    function copyLine(row) {
      var view = record(row.view) ? row.view : {};
      var line = row.short + ': ' + row.shown + ' ' + row.unit;
      // PR6: ocena pokwitaniowa — każde porównanie osobno, z granicą w nawiasie (bez wspólnego werdyktu).
      if (view.puberty) {
        var compared = (Array.isArray(view.comparisons) ? view.comparisons : []).map(function (comparison) {
          return lowerFirst(comparison.title) + ': ' + lowerFirst(comparison.label) + (comparison.range ? ' (' + comparison.range + ')' : '');
        });
        return line + (compared.length ? ' — ' + compared.join('; ') : '');
      }
      var verdict = view.classification && view.classification !== 'within' && STATES[view.classification] ? STATES[view.classification].text : '';
      var norm = '';
      if (view.lab && row.norm) norm = 'norma z wydruku ' + plainNumber(row.norm.low) + '–' + plainNumber(row.norm.high);
      else if (view.general && view.bounds) norm = 'zakres ogólny ' + copyBounds(row, view.bounds) + ' — bez oceny dla dziecka';
      else if (view.bounds) norm = (view.classification ? 'norma ' : 'zakres ') + copyBounds(row, view.bounds) + (view.classification ? '' : ' — bez oceny');
      return line + (verdict ? ' — ' + verdict : '') + (norm ? ' (' + norm + ')' : '');
    }
    /* Zwraca { ok, error, text, names }. Te same warunki co zapis (bez pacjenta): żadnego błędnego wyniku ani
     * normy, co najmniej jeden wynik, poprawna data pobrania — do dokumentacji nie trafia tekst z błędem. */
    function buildCopyText(options) {
      options = options || {};
      var rows = Array.isArray(options.rows) ? options.rows : [];
      var invalid = rows.filter(function (row) { return row.status === 'invalid'; });
      var filled = rows.filter(function (row) { return row.status === 'ok'; });
      var none = { ok: false, text: '', names: '' };
      if (invalid.length) return Object.assign(none, { error: 'Popraw wynik: ' + invalid.map(function (row) { return row.short || row.analyteId; }).join(', ') + '.' });
      if (!filled.length) return Object.assign(none, { error: 'Wpisz co najmniej jeden wynik.' });
      var badNorms = filled.filter(function (row) { return !!row.normError; });
      if (badNorms.length) return Object.assign(none, { error: 'Popraw normę z wydruku: ' + badNorms.map(function (row) { return row.short; }).join(', ') + '.' });
      var dateError = text(options.dateError) || validDate(options.dateISO, options.todayISO);
      if (dateError) return Object.assign(none, { error: dateError });
      return {
        ok: true, error: '',
        text: ['Badania (pobranie ' + formatDate(options.dateISO) + '):'].concat(filled.map(copyLine)).join('\n'),
        names: filled.map(function (row) { return row.short; }).join(', ')
      };
    }

    /* LAB-PAKIETY PR7 — ocena w dniu pobrania. Wiek pacjenta słowami („7 lat i 1 mies.”) i opis daty pobrania
     * wcześniejszej niż dziś. sample: { mode, dateISO, daysAgo, age, today } od strony (wiek liczy strona
     * z daty urodzenia; pakiet go tylko opisuje). Zwraca { before, age, after } — wiek stoi w tekście wyróżniony. */
    function ageWords(age) {
      if (!record(age) || !Number.isInteger(age.years) || !Number.isInteger(age.months) || age.years < 0 || age.months < 0) return '';
      var years = age.years ? age.years + ' ' + plural(age.years, ['rok', 'lata', 'lat']) : '';
      var months = age.months ? age.months + ' mies.' : '';
      return years && months ? years + ' i ' + months : years || months || 'poniżej 1 mies.';
    }
    function describeSample(sample) {
      if (!record(sample) || sample.mode !== 'dated') return null;
      var age = ageWords(sample.age);
      if (!age) return null;
      var days = sample.daysAgo;
      var when = days === 1 ? 'Pobranie wczoraj.' : Number.isInteger(days) && days > 1 && days <= 31
        ? 'Pobranie ' + days + ' dni temu.' : 'Pobranie ' + formatDate(sample.dateISO) + '.';
      var now = ageWords(sample.today);
      // Wiek kończący się skrótem („2 mies.”) zamyka zdanie własną kropką.
      var after = now && now !== age ? ' (dziś ' + now + ').' : /\.$/.test(age) ? '' : '.';
      return { before: when + ' Aplikacja ocenia wyniki dla wieku w dniu pobrania: ', age: age, after: after };
    }

    // Polska odmiana: 1 wynik, 2–4 wyniki, 5+ wyników (12–14 wyników).
    function plural(n, forms) {
      if (n === 1) return forms[0];
      var tens = n % 100, ones = n % 10;
      return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? forms[1] : forms[2];
    }

    return Object.freeze({
      version: '1.8.0',
      SETTINGS_KEY: SETTINGS_KEY,
      CUSTOM_KEY: CUSTOM_KEY,
      LIMITS: LIMITS,
      CATEGORY: CATEGORY,
      COMMENT_MAX: COMMENT_MAX,
      findPackage: findPackage,
      listPackages: listPackages,
      normalizeCustom: normalizeCustom,
      readCustom: readCustom,
      writeCustom: writeCustom,
      legacyPending: legacyPending,
      adoptLegacy: adoptLegacy,
      validatePackage: validatePackage,
      savePackage: savePackage,
      removePackage: removePackage,
      catalog: catalog,
      searchKey: searchKey,
      rememberPackage: rememberPackage,
      describeAnalytes: describeAnalytes,
      pickUnit: pickUnit,
      normalizeSettings: normalizeSettings,
      readSettings: readSettings,
      rememberUnits: rememberUnits,
      evaluateRow: evaluateRow,
      evaluatePackage: evaluatePackage,
      compactRange: compactRange,
      parseLabNorm: parseLabNorm,
      previousResults: previousResults,
      validDate: validDate,
      linkedAgeMonths: linkedAgeMonths,
      formatVisitAge: formatVisitAge,
      localISO: localISO,
      formatDate: formatDate,
      buildNote: buildNote,
      planSave: planSave,
      buildCopyText: buildCopyText,
      ageWords: ageWords,
      describeSample: describeSample,
      plural: plural,
      shortLabel: shortLabel
    });
  })();

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  3. WIDOK — zakładki trybu i panel pakietu w karcie przelicznika na stronie „Jednostki lab.”.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  var UI = (function (win) {
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var NBSP = '\u00a0';
    var PATIENT_KEY = 'vildaCurrentPatientId';
    var REFRESH_DELAY_MS = 120;
    var VAULT_WAIT_MS = 5000;
    var VISIT_RENEWING = 'Czekamy na potwierdzenie dostępu do wizyty. Wpisane wyniki pozostają w formularzu.';
    var VISIT_CHANGED = 'Kontekst wizyty się zmienił. Sprawdź pacjenta i wizytę, a następnie wyczyść pakiet i wpisz wyniki ponownie.';
    var GATES = {
      preparing: {
        title: 'Przygotowuję wizytę…',
        text: 'Za chwilę będzie można wpisać wyniki.',
        action: ''
      },
      'visit-unavailable': {
        title: 'Nie udało się potwierdzić danych wizyty',
        text: 'Sprawdź, czy w Gabinecie jest otwarta właściwa karta.',
        action: 'Spróbuj ponownie'
      },
      locked: {
        title: 'Pakiety badań są dostępne po zalogowaniu',
        text: 'Pakiet zapisuje wyniki w karcie pacjenta, dlatego wymaga konta. Pojedyncze badanie przeliczysz i ocenisz jak dotąd, bez logowania.',
        action: 'Zaloguj się'
      },
      'no-patient': {
        title: 'Nie wybrano pacjenta',
        text: 'Wpisywanie wyników wymaga pacjenta: pakiet zapisuje je w jego karcie i dobiera normy do wieku i płci. Wybierz kartotekę w Bazie pacjentów albo załóż nową. Pakiety możesz tworzyć i zmieniać bez pacjenta — należą do konta.',
        action: 'Wybierz pacjenta'
      },
      // Własny pakiet, z którego ta wersja przelicznika nie zna żadnego badania.
      empty: {
        title: 'Tego pakietu nie da się teraz wypełnić',
        text: 'Żadnego z badań tego pakietu nie ma w przeliczniku. Zmień skład pakietu albo wybierz inny.',
        action: 'Edytuj pakiet'
      },
      unavailable: {
        title: 'Pakiet badań jest chwilowo niedostępny',
        text: 'Nie udało się wczytać przelicznika — odśwież stronę.',
        action: ''
      }
    };
    // Badania z własną oceną w pojedynczym badaniu (PR4): opis w kreatorze i w karcie wyniku.
    // PR6: 'puberty' (LH, FSH, inhibina B, testosteron całkowity) pakiet ocenia silnikiem pojedynczego badania;
    // „note” zostaje na wypadek, gdy ocena jest niedostępna (wynik zapisuje się wtedy jak w PR4, bez oceny).
    var OWN_KINDS = {
      puberty: { badge: 'ocena według wieku i pokwitania', mark: 'pokwit.', note: 'Ocena pokwitaniowa jest teraz niedostępna — oceń w pojedynczym badaniu albo wpisz normę z wydruku.' },
      single: { badge: 'ocena w pojedynczym badaniu', mark: 'poj. badanie', note: 'Pełna ocena w pojedynczym badaniu albo z normy z wydruku.' }
    };
    var REPLACED_NOTE = 'Ocena aplikacji dla wieku i stadium wraca po usunięciu normy z wydruku.';
    var OTHER_DAY_PUBERTY = ' dotyczy dzisiejszego wieku i stadium: z inną datą pobrania zapisze się w karcie jako wymagająca ponownej oceny — tak jak przypięcie pojedynczego wyniku ze zmienioną datą.';
    var OTHER_DAY_CARD = 'Inna data pobrania: w karcie ta ocena zapisze się jako wymagająca ponownej oceny.';
    var STAGE_NOTE = 'Stadium obowiązuje dla całego pakietu — także dla badań z normą według Tannera.';
    // PR8: w pakiecie bez LH, FSH i testosteronu stadium dobiera tylko normy katalogu.
    var STAGE_CATALOG_NOTE = 'Stadium dobiera normę według Tannera: ';
    // PR7: ocena w dniu pobrania — pytanie o stadium z karty i stany, w których ocena według stadium czeka.
    var STAGE_ASK_NOTE = 'Bez odpowiedzi aplikacja oceni wyniki tylko według wieku.';
    var STAGE_PENDING = ' — po potwierdzeniu stadium w dniu pobrania';
    var NO_BIRTH_NOTE = ' W danych pacjenta nie ma daty urodzenia — uzupełnij ją, aby ocenić wyniki dla wieku w dniu pobrania.';
    var BEFORE_BIRTH_ERROR = 'Data pobrania jest wcześniejsza niż data urodzenia pacjenta.';
    var TANNER_ROMAN = ['I', 'II', 'III', 'IV', 'V'];
    var CONTEXT_NOTE = 'Ocena wymaga kontekstu badania (np. fazy cyklu) — wybierzesz go w pojedynczym badaniu.';
    // Etykieta do 3 znaków (TSH, fT4, LH) mieści się w kolumnie obok pola; dłuższa staje nad polem.
    var LABEL_COMPACT_MAX = 3;
    var OTHER_DAY_NOTE = 'Normy dobrano do danych pacjenta widocznych teraz w przeliczniku. Badanie było w innym dniu — sprawdź, czy te przedziały pasują do wieku w dniu badania.';

    function create(w) {
      var doc = w.document;
      var state = { mode: 'single', pkg: null, rows: [], pid: null, scope: null, started: false, gate: '', busy: false, built: false, formBuilt: false, done: null, error: '', remembered: false,
        // PR2: poprzednie wyniki pacjenta (jednostka i norma z wydruku), pola normy wypełnione podpowiedzią,
        // jednostki zmienione ręcznie i wiersze, w których zmiana jednostki skasowała normę.
        previous: null, previousFor: null, authAsked: null, loadSeq: 0, prefilled: {}, unitTouched: {}, unitNotice: {}, unitSource: {},
        // PR4: lista pakietów (wbudowane i własne z konta), wybrany pakiet, kreator.
        packages: [], custom: null, customSig: null, optionsSig: null, rowsSig: null, pickerBuilt: false, creatorBuilt: false,
        view: 'form', draft: null, pickerNote: '', saving: false,
        // PR5: stara, wspólna kopia pakietów czeka na rozstrzygnięcie w sejfie, czyje to pakiety.
        adopting: false, adoptTries: 0,
        // Lekarz sam wybrał pakiet (lista, kreator, adres) — wczytanie pakietów z konta nie zmienia już wyboru.
        picked: false,
        // PR6: ocena pokwitania dla pakietu (opis od strony), otwarty edytor stadium, opcje wyboru fazy.
        puberty: null, stageOpen: false, cycleSig: null, pubertySubscribed: false,
        // PR7: dzień pobrania pakietu od strony ({ mode, dateISO, daysAgo, age, today }).
        sample: { mode: 'today', dateISO: null } };
      var grid = null, card = null, singleBtn = null, packageBtn = null;
      var parts = { inputs: {}, units: {}, errors: {}, cards: {}, normLow: {}, normHigh: {}, normUnit: {}, normErrors: {} };
      var timer = null;
      var clearReady = false;
      var pane = w.__VILDA_HOME_GABINET_PREVIEW__ === true && w.frameElement?.matches('iframe.app-pane') ? w.frameElement : null;
      var visitWaitUntil = 0;

      function model() { return MODEL; }
      function converter() { return w.LabUnitConverter || null; }
      function snapshot() { return w.VildaLabRangeSnapshot || null; }
      function byId(id) { return doc.getElementById(id); }
      function add(parent, tag, className, textContent) {
        var node = doc.createElement(tag);
        if (className) node.className = className;
        if (textContent != null) node.textContent = textContent;
        if (parent) parent.appendChild(node);
        return node;
      }
      function svg(parent, tag, attributes) {
        var node = doc.createElementNS(SVG_NS, tag);
        Object.keys(attributes || {}).forEach(function (key) { node.setAttribute(key, attributes[key]); });
        if (parent) parent.appendChild(node);
        return node;
      }
      function button(parent, className, label, onClick) {
        var node = add(parent, 'button', className, label);
        node.type = 'button';
        node.addEventListener('click', onClick);
        return node;
      }

      // ── Kontekst: konto, pacjent karty, pacjent do norm ──
      function patientId() {
        try { return w.sessionStorage && w.sessionStorage.getItem(PATIENT_KEY) || null; } catch (_) { return null; }
      }
      function sessionPatient() {
        try { var session = w.VildaSession; return session && typeof session.getPatient === 'function' ? session.getPatient() : null; } catch (_) { return null; }
      }
      function loggedIn() {
        try { var session = w.VildaSession; return !!(session && typeof session.isLoggedIn === 'function' && session.isLoggedIn()); } catch (_) { return false; }
      }
      function runtime() { try { return w.VildaLabConverterRuntime || null; } catch (_) { return null; } }
      // Strona mówi, dla kogo liczyć normę i które badania ocenia po swojemu; bez niej pakiet nie ocenia niczego.
      function runtimeReady() {
        var page = runtime();
        return !!(page && typeof page.getPackagePatient === 'function' && typeof page.ownAssessmentKind === 'function');
      }
      // analyteId: badanie, dla którego pakiet pyta o pacjenta (metoda 17-OHP, nośnik wieku estradiolu).
      function packagePatient(analyteId) {
        try {
          var page = runtime();
          return page && typeof page.getPackagePatient === 'function' ? page.getPackagePatient(analyteId) : null;
        } catch (_) { return null; }
      }
      // PR6: ocena pokwitaniowa — strona oddaje kopertę oceny i opis kroku „Pacjent”; zapis i widok jak w pojedynczym badaniu.
      function puberty() { try { var page = runtime(); return page && page.packagePuberty || null; } catch (_) { return null; } }
      function assessmentSnapshot() { return w.VildaLabSnapshot || null; }
      function assessmentUI() { return w.VildaLabAssessmentUI || null; }
      function stageEditorUI() { var ui = w.VildaPubertyAssessmentUI; return ui && typeof ui.mountEditor === 'function' ? ui : null; }
      function assess(analyteId, raw, unit) {
        var source = puberty();
        try { return source && typeof source.assess === 'function' ? source.assess(analyteId, raw, unit) : undefined; } catch (_) { return undefined; }
      }
      // PR7: dzień pobrania pakietu — strona liczy wiek pacjenta na ten dzień i mówi, czy stadium z karty wymaga
      // potwierdzenia. Bez tej funkcji po stronie (starsza kopia strony) pakiet działa jak dotąd.
      function syncSample() {
        var source = puberty(), view;
        try {
          view = source && typeof source.setSampleDate === 'function' && parts.date ? source.setSampleDate(parts.date.value, today()) : null;
        } catch (_) { view = null; }
        state.sample = view && typeof view === 'object' && typeof view.mode === 'string' ? view : { mode: 'today', dateISO: null };
        return state.sample;
      }
      function dated() { return state.sample.mode === 'dated'; }
      function stageSample() {
        var view = state.puberty;
        return dated() && view && view.available && view.stage && view.stage.sample || null;
      }
      function stagePending() { var sample = stageSample(); return !!sample && sample.status === 'pending'; }
      function sampleDateError() { return state.sample.mode === 'before-birth' ? BEFORE_BIRTH_ERROR : ''; }
      // 'puberty' | 'single' | '' — pytane przy każdej ocenie, bo skrypt strony rusza po tym pliku.
      function ownKind(analyteId) {
        try {
          var page = runtime();
          return page && typeof page.ownAssessmentKind === 'function' ? page.ownAssessmentKind(analyteId) || '' : '';
        } catch (_) { return ''; }
      }
      function patientScope() {
        var page = runtime();
        return page?.getPatientScope ? page.getPatientScope() : '';
      }
      function sameOwner() {
        return !!state.pid && state.pid === patientId() && state.scope !== null && state.scope === patientScope();
      }
      function planPending() {
        // W ramce skrypt sprawdzający plan jest ostatnią zależnością konta.
        return w.VildaGrowthMode ? w.VildaGrowthMode.pending() : !!w.VildaSession?.getPendingAuthLoad?.();
      }
      function pausedPackage() {
        // Zmiana składu przebudowuje pola, także gdy są chwilowo ukryte.
        return state.started && sameOwner() && planPending();
      }
      function context() {
        var patient = sessionPatient();
        var name = patient && typeof patient.name === 'string' ? patient.name.trim() : '';
        var pid = patientId(), scope = patientScope();
        // Sejf ma klucz jeszcze przed końcem odtwarzania sesji. Dopiero po
        // zakończeniu tej operacji uprawnienie ramki do zapisu jest trwałe.
        var signedIn = loggedIn();
        var restoring = pane && pid && (signedIn || w.VildaSession?.hasSessionKey?.()) && !w.VildaAuthUI?.isBootReady?.();
        // Po odblokowaniu sejfu adapter nadal czeka na potwierdzenie planu,
        // zanim udostępni oznaczony nim szkic. Nie zastępujemy go danymi z innej ramki.
        var waitingForPlan = !!(!restoring && pid && signedIn && !name && planPending());
        var gate = !model() || !converter() || !snapshot() || !runtimeReady() || !state.pkg ? 'unavailable'
          : restoring || waitingForPlan ? 'preparing' : !signedIn ? 'locked' : !(pid && name) || scope === null ? 'no-patient' : !state.rows.length ? 'empty' : '';
        return { gate: gate, pid: gate ? null : String(pid), scope: gate ? null : scope, name: name, sessionPatient: patient,
          waitingForPlan: gate === 'preparing' && waitingForPlan };
      }

      // ── Pakiety: wbudowane i własne z konta (PR4) ──
      function persistence() { return w.VildaPersistence || null; }
      // Czyta własne pakiety konta; true, gdy lista się zmieniła (zapis kreatora, synchronizacja z innego urządzenia).
      function loadPackages() {
        var m = model();
        if (!m) return false;
        var custom = m.readCustom(persistence());
        var signature = JSON.stringify(custom.packages);
        if (signature === state.customSig) return false;
        state.customSig = signature;
        state.custom = custom;
        state.packages = m.listPackages(DATA, custom);
        return true;
      }
      /* Stara wspólna kopia pakietów (sprzed 1.4.0): sejf rozstrzyga, czy należy do zalogowanego konta. Trwa to
       * chwilę i dzieje się raz; do tego czasu kreator jest nieczynny, bo zapis nadpisałby listę konta.
       * Nieudana próba (sejf jeszcze zablokowany, błąd odczytu) wraca przy kolejnym odświeżeniu, najwyżej 3 razy. */
      function legacyBlocked() {
        var m = model();
        return state.adopting || !!(m && m.legacyPending(persistence()));
      }
      function adoptLegacy() {
        var m = model(), store = persistence();
        if (state.adopting || state.adoptTries >= 3 || !m || !m.legacyPending(store)) return;
        state.adopting = true;
        state.adoptTries++;
        try { if (w.VildaSession && typeof w.VildaSession.ensureAuthLoaded === 'function') w.VildaSession.ensureAuthLoaded(); } catch (_) { /* sejf sprawdzi rozstrzygnięcie */ }
        waitForUnlocked(VAULT_WAIT_MS).then(function (vault) {
          return m.adoptLegacy({ persistence: store, vault: vault });
        }).catch(function () { return 'unresolved'; }).then(function (result) {
          state.adopting = false;
          if (result !== 'unresolved') state.adoptTries = 0;
          // Pakiety właśnie przyszły z konta: wraca pakiet używany ostatnio na tym urządzeniu.
          if (result === 'account' && !state.picked && !state.started && loadPackages()) selectPackage(preferredPackage());
          schedule();
        });
      }
      function preferredPackage() {
        var m = model(), last = m ? m.readSettings(persistence()).lastPackage : null;
        return last && m.findPackage(state.packages, last) ? last : state.packages[0] ? state.packages[0].id : null;
      }
      var visitBinding = null, ownerGeneration = 0;
      function visitCurrent() {
        // Samodzielna strona zapisuje bez pośrednictwa powłoki. W ramce
        // także zapis do samej karty wymaga aktualnego uprawnienia.
        return visitBinding ? visitBinding.isReady() : !pane;
      }
      function visitRenewing() {
        return pane && w.parent?.VildaShell?.isLabVisitRenewing?.(w);
      }
      function reviewRequired() {
        return state.started && !state.busy && sameOwner() && !visitCurrent();
      }
      function beginPackageVisit(pid) {
        var opened = pid && w.VildaLabVisitBinding?.capture(pid, function () {
          return visitBinding === opened && state.mode === 'package' && state.pid === pid && sameOwner();
        });
        visitBinding = opened || null;
      }
      /* Ustawia wybrany pakiet i jego wiersze; true, gdy zmienił się pakiet albo jego skład. Pola przebudowują się
       * wtedy od nowa: wartości wpisane dla innego pakietu znikają, a przy tym samym pakiecie (skład zmieniony
       * w kreatorze albo na innym urządzeniu konta) zostają przy badaniach, które w nim zostały. */
      function selectPackage(key) {
        var m = model();
        var pkg = m.findPackage(state.packages, key) || state.packages[0] || null;
        var rows = pkg && converter() ? m.describeAnalytes(pkg, converter()) : [];
        var signature = pkg ? pkg.id + ':' + rows.map(function (row) { return row.id; }).join(',') : '';
        var same = !!(pkg && state.pkg && pkg.id === state.pkg.id);
        state.pkg = pkg;
        if (signature === state.rowsSig) return false;
        state.rows = rows;
        state.rowsSig = signature;
        if (!same) {
          state.done = null;
          state.error = '';
        }
        state.previous = null;
        state.previousFor = null;
        if (state.formBuilt) buildRows(same);
        return true;
      }
      function choosePackage(id) {
        if (state.busy || reviewRequired() || pausedPackage()) { refresh(); return; }
        state.pickerNote = '';
        state.picked = true;
        selectPackage(id);
        if (state.pkg) model().rememberPackage(persistence(), state.pkg.id);
        refresh();
      }
      // Okno, w którym działa pasek aplikacji: ramka powłoki oddaje logowanie i listę pacjentów powłoce.
      function chromeWindow() {
        try {
          if (doc.documentElement.classList.contains('vilda-embedded') && w.parent && w.parent !== w && w.parent.document) return w.parent;
        } catch (_) { /* ramka z innego źródła */ }
        return w;
      }

      // ── Budowa karty ──
      function step(parent, number, label, hint) {
        var box = add(parent, 'div', 'lab-step lab-pkg-step');
        var num = add(box, 'div', 'lab-step-num', String(number));
        num.setAttribute('data-step', String(number));
        var body = add(box, 'div', 'lab-step-body');
        var title = add(body, 'div', 'lab-step-label', label);
        if (hint) add(title, 'span', 'lab-step-label-opt', hint);
        return { box: box, num: num, body: body };
      }
      function markStep(num, done, active) {
        num.classList.toggle('is-done', !!done);
        num.classList.toggle('is-active', !done && !!active);
        num.textContent = done ? '✓' : num.getAttribute('data-step');
      }

      function build() {
        if (state.built || !card) return;
        state.built = true;
        // Tytuł i zakładki trybu stoją w nagłówku karty (przelicznik-jednostek.html); panel nie ma własnego tytułu.
        // Lewa kolumna: wybór pakietu (po zalogowaniu), bramka albo pola wyników; prawa: ocena i zapis.
        // Pola wyników powstają dopiero po przejściu bramki (buildEntry), kreator — przy pierwszym otwarciu.
        parts.body = add(card, 'div', 'lab-pkg-body');
        parts.form = add(parts.body, 'div', 'lab-pkg-form');
        parts.gate = add(parts.form, 'div', 'lab-pkg-gate');
        parts.gate.setAttribute('role', 'status');
        parts.gateTitle = add(parts.gate, 'strong', 'lab-pkg-gate-title');
        parts.gateText = add(parts.gate, 'p', 'lab-pkg-gate-text');
        parts.gateAction = button(parts.gate, 'lab-pkg-btn lab-pkg-btn-primary', '', gateAction);
        parts.gateAction.id = 'labPkgGateAction';
        // Powrót do pojedynczego badania: zakładka nad panelem (bez osobnego przycisku w bramce).
        parts.entry = add(parts.form, 'div', 'lab-pkg-entry');
        parts.entry.hidden = true;
        parts.results = add(parts.body, 'div', 'lab-pkg-results');
        parts.results.hidden = true;
      }

      // Krok 1: lista rozwijana pakietów (wbudowane i własne), „Nowy pakiet”, skład i „Edytuj pakiet”.
      function buildPicker() {
        if (state.pickerBuilt) return;
        state.pickerBuilt = true;
        var s1 = step(parts.form, 1, 'Pakiet');
        // Krok stoi przed bramką, bezpośrednio w kolumnie formularza (jak pozostałe kroki).
        parts.form.insertBefore(s1.box, parts.gate);
        parts.pickerStep = s1.box;
        parts.step1 = s1.num;
        var choice = add(s1.body, 'div', 'lab-pkg-choice');
        parts.select = add(choice, 'select', 'lab-pkg-select');
        parts.select.id = 'labPkgSelect';
        parts.select.setAttribute('aria-label', 'Wybór pakietu');
        parts.select.addEventListener('change', function () { choosePackage(parts.select.value); });
        parts.create = button(choice, 'lab-pkg-btn lab-pkg-btn-dashed', '+ Nowy pakiet', function () { openCreator(null); });
        parts.create.id = 'labPkgNew';
        var line = add(s1.body, 'div', 'lab-pkg-contents');
        parts.contents = add(line, 'span', 'lab-pkg-chip-list');
        parts.contents.id = 'labPkgContents';
        parts.edit = button(line, 'lab-pkg-link', 'Edytuj pakiet', function () { openCreator(state.pkg); });
        parts.edit.id = 'labPkgEdit';
        parts.pickerNote = add(s1.body, 'p', 'lab-pkg-hint lab-pkg-picker-note');
        parts.pickerNote.id = 'labPkgPickerNote';
        parts.pickerNote.setAttribute('role', 'status');
        parts.pickerNote.hidden = true;
      }
      function drawPicker(paused) {
        var signature = state.packages.map(function (pkg) { return pkg.id + '\u0001' + pkg.label; }).join('\u0002');
        if (signature !== state.optionsSig) {
          state.optionsSig = signature;
          parts.select.textContent = '';
          [['Wbudowane', true], ['Twoje pakiety', false]].forEach(function (group) {
            var list = state.packages.filter(function (pkg) { return pkg.builtin === group[1]; });
            if (!list.length) return;
            var host = add(parts.select, 'optgroup');
            host.label = group[0];
            list.forEach(function (pkg) {
              var option = add(host, 'option', '', pkg.label);
              option.value = pkg.id;
            });
          });
        }
        var blocked = legacyBlocked();
        parts.select.value = state.pkg ? state.pkg.id : '';
        parts.select.disabled = state.busy || paused;
        parts.create.disabled = state.busy || blocked || paused;
        parts.contents.textContent = state.rows.length
          ? state.rows.map(function (row) { return row.short; }).join(' · ') : 'brak badań z przelicznika';
        parts.edit.hidden = !state.pkg || state.pkg.builtin;
        parts.edit.disabled = state.busy || blocked || paused;
        var note = !blocked ? state.pickerNote
          : state.adopting || state.adoptTries < 3 ? 'Wczytuję Twoje pakiety z konta…'
            : 'Nie udało się wczytać Twoich pakietów z konta — odśwież stronę. Do tego czasu nie można tworzyć ani zmieniać pakietów.';
        parts.pickerNote.hidden = !note;
        parts.pickerNote.textContent = note;
      }

      // Kroki 2–5 i kolumna oceny: szkielet stały, wiersze badań przebudowuje buildRows przy zmianie pakietu.
      function buildEntry() {
        if (state.formBuilt) return;
        state.formBuilt = true;
        var m = model();
        var form = parts.entry;

        var s2 = step(form, 2, 'Wyniki z wydruku', '— puste pole jest pomijane');
        parts.step2 = s2.num;
        parts.rowsHost = add(s2.body, 'div', 'lab-pkg-rows');
        parts.unitsHint = add(s2.body, 'p', 'lab-pkg-hint', 'Jednostki zapamiętane z poprzedniego wpisu na tym urządzeniu.');
        parts.unitsHint.hidden = true;

        // PR2: norma laboratorium z wydruku, w jednostce wyniku. Pusta = ocena normą aplikacji.
        var sn = step(form, 3, 'Normy z wydruku', '— opcjonalnie');
        parts.stepNorms = sn.num;
        parts.normsHost = add(sn.body, 'div', 'lab-pkg-norms');
        add(sn.body, 'p', 'lab-pkg-hint', 'Puste pola = norma aplikacji dla wieku pacjenta. Wpisana norma zastępuje ją dla tego wyniku i zapisuje się razem z nim.');
        parts.prefillHint = add(sn.body, 'p', 'lab-pkg-hint lab-pkg-prefill-hint');
        parts.prefillHint.id = 'labPkgPrefillHint';
        parts.prefillHint.setAttribute('role', 'status');
        parts.prefillHint.hidden = true;
        parts.unitNotice = add(sn.body, 'p', 'lab-pkg-hint lab-pkg-unit-notice');
        parts.unitNotice.id = 'labPkgUnitNotice';
        parts.unitNotice.setAttribute('role', 'status');
        parts.unitNotice.hidden = true;

        var s3 = step(form, 4, 'Data pobrania i komentarz');
        parts.step3 = s3.num;
        var meta = add(s3.body, 'div', 'lab-pkg-meta');
        var dateField = add(meta, 'div', 'lab-pkg-field lab-pkg-field-date');
        var dateLabel = add(dateField, 'label', 'lab-pkg-field-label', 'Data pobrania');
        parts.date = add(dateField, 'input', 'lab-pkg-date');
        parts.date.type = 'date';
        parts.date.id = 'labPkgDate';
        dateLabel.setAttribute('for', parts.date.id);
        var commentField = add(meta, 'div', 'lab-pkg-field lab-pkg-field-comment');
        var commentLabel = add(commentField, 'label', 'lab-pkg-field-label', 'Komentarz do pakietu (opcjonalnie)');
        parts.comment = add(commentField, 'input', 'lab-pkg-comment');
        parts.comment.type = 'text';
        parts.comment.id = 'labPkgComment';
        parts.comment.maxLength = m.COMMENT_MAX;
        parts.comment.setAttribute('placeholder', 'np. kontrola po zmianie dawki');
        commentLabel.setAttribute('for', parts.comment.id);
        parts.dateNote = add(s3.body, 'p', 'lab-pkg-hint lab-pkg-date-note');
        parts.dateNote.id = 'labPkgDateNote';
        parts.dateNote.setAttribute('role', 'status');
        parts.dateNote.hidden = true;
        parts.date.addEventListener('input', edited);
        parts.date.addEventListener('change', edited);
        parts.comment.addEventListener('input', edited);

        var s4 = step(form, 5, 'Pacjent', '— z karty, wpływa na normę');
        parts.step4 = s4.num;
        // Ten sam wygląd co kontekst pacjenta pojedynczego badania (klasy przelicznika).
        parts.patientBox = add(s4.body, 'div', 'lab-patient-context lab-pkg-patient');
        parts.patient = add(add(parts.patientBox, 'div', 'lab-patient-summary'), 'span', 'lab-patient-text');
        parts.patient.id = 'labPkgPatient';
        // PR6: ocena pokwitania i „Cykl / menopauza” — jedne dla całego pakietu; te same klasy i ten sam edytor
        // co krok „Pacjent” pojedynczego badania.
        parts.pubertyBox = add(s4.body, 'section', 'lab-puberty-panel lab-pkg-puberty');
        parts.pubertyBox.id = 'labPkgPuberty';
        parts.pubertyBox.setAttribute('aria-label', 'Pokwitanie i cykl — dla całego pakietu');
        parts.pubertyBox.hidden = true;
        parts.stageRow = add(parts.pubertyBox, 'div', 'lab-puberty-summary-row lab-puberty-stage-row lab-pkg-stage-row');
        var stageText = add(parts.stageRow, 'span', 'lab-pkg-stage-text');
        parts.stageLabel = add(stageText, 'span', 'lab-pkg-stage-label', 'Pokwitanie');
        parts.stageLabel.id = 'labPkgStageLabel';
        var stageValue = add(stageText, 'span', 'lab-pkg-stage-value');
        parts.stageSummary = add(stageValue, 'strong', 'lab-pkg-stage-summary');
        parts.stageSummary.id = 'labPkgStageSummary';
        // PR7: skąd stadium („ocena z 14.11.2026 (dziś)”) i czy dotyczy dnia pobrania.
        parts.stageMeta = add(stageValue, 'span', 'lab-pkg-stage-meta');
        parts.stageMeta.id = 'labPkgStageMeta';
        parts.stageMeta.hidden = true;
        parts.stageChip = add(stageValue, 'span', 'lab-pkg-stage-chip');
        parts.stageChip.id = 'labPkgStageChip';
        parts.stageChip.hidden = true;
        parts.stageBtn = button(parts.stageRow, 'lab-puberty-context-button', 'Zmień ocenę', toggleStageEditor);
        parts.stageBtn.id = 'labPkgStageEdit';
        parts.stageBtn.setAttribute('aria-controls', 'labPkgStageEditor');
        // PR7: jedno pytanie przy dacie pobrania innej niż dziś — czy stadium z karty obowiązywało w dniu pobrania.
        parts.stageAsk = add(parts.pubertyBox, 'div', 'lab-pkg-stage-ask');
        parts.stageAsk.id = 'labPkgStageAsk';
        parts.stageAsk.setAttribute('role', 'group');
        parts.stageAsk.setAttribute('aria-labelledby', 'labPkgStageAskText');
        parts.stageAsk.hidden = true;
        parts.stageAskText = add(parts.stageAsk, 'p', 'lab-pkg-stage-ask-text');
        parts.stageAskText.id = 'labPkgStageAskText';
        var askActions = add(parts.stageAsk, 'div', 'lab-pkg-stage-ask-actions');
        parts.stageYes = button(askActions, 'lab-pkg-btn lab-pkg-btn-primary lab-pkg-stage-yes', 'Tak', confirmStage);
        parts.stageYes.id = 'labPkgStageYes';
        parts.stageAskEdit = button(askActions, 'lab-pkg-btn lab-pkg-btn-ghost lab-pkg-stage-ask-edit', 'Zmień ocenę', toggleStageEditor);
        parts.stageAskEdit.id = 'labPkgStageAskEdit';
        parts.stageAskEdit.setAttribute('aria-controls', 'labPkgStageEditor');
        add(parts.stageAsk, 'p', 'lab-pkg-stage-ask-note', STAGE_ASK_NOTE);
        parts.stageEditorBox = add(parts.pubertyBox, 'section', 'lab-puberty-detail-section lab-pkg-stage-editor');
        parts.stageEditorBox.id = 'labPkgStageEditor';
        parts.stageEditorBox.hidden = true;
        add(parts.stageEditorBox, 'h3', '', 'Ocena pokwitania');
        parts.stageHint = add(parts.stageEditorBox, 'p', 'lab-puberty-hint');
        parts.stageEditorHost = add(parts.stageEditorBox, 'div', 'lab-pkg-stage-editor-host');
        parts.cycleField = add(parts.pubertyBox, 'label', 'lab-puberty-field lab-puberty-cycle-field lab-pkg-cycle-field');
        add(parts.cycleField, 'span', '', 'Cykl / menopauza');
        parts.cycle = add(parts.cycleField, 'select', 'lab-pkg-cycle');
        parts.cycle.id = 'labPkgCycle';
        parts.cycleField.setAttribute('for', parts.cycle.id);
        parts.cycle.addEventListener('change', function () {
          var source = puberty();
          try { if (source && typeof source.setCycle === 'function') source.setCycle(parts.cycle.value); } catch (_) { /* wybór zostaje w polu */ }
          edited();
        });
        parts.pubertyNote = add(parts.pubertyBox, 'p', 'lab-puberty-hint lab-pkg-puberty-note');
        parts.pubertyNote.id = 'labPkgPubertyNote';

        parts.clear = button(form, 'lab-pkg-btn lab-pkg-btn-ghost lab-pkg-clear', 'Wyczyść pakiet', function () {
          clearValues(true);
          applyUnits();
          applyPreviousAll();
          refresh();
        });
        parts.clear.id = 'labPkgClear';

        var results = parts.results;
        var head = add(results, 'div', 'lab-pkg-results-head');
        add(head, 'div', 'lab-step-label', 'Ocena wyników');
        parts.resultsHint = add(head, 'div', 'lab-pkg-hint', 'na żywo, dla danych pacjenta z karty');
        parts.resultsHint.id = 'labPkgResultsHint';
        // PR6: komunikat kliniczny wspólny dla kilku badań (np. „Rozwój płciowy” dla LH i FSH) — raz, nad kartami.
        parts.clinicalHost = add(results, 'section', 'vilda-lab-assessment is-compact lab-pkg-clinical');
        parts.clinicalHost.id = 'labPkgClinical';
        parts.clinicalHost.setAttribute('aria-label', 'Komunikat wspólny dla badań pakietu');
        parts.clinicalHost.hidden = true;
        parts.cardsHost = add(results, 'div', 'lab-pkg-cards');
        parts.cardsHost.id = 'labPkgCards';
        parts.sources = add(results, 'p', 'lab-pkg-hint lab-pkg-sources');
        parts.sources.id = 'labPkgSources';
        parts.sources.hidden = true;

        // P-OCZEKUJACE-WYNIKI: miejsce na znacznik „Zamknij oczekujący wynik” (drawPending).
        parts.pendingSlot = add(results, 'div', 'lab-pkg-pending');
        parts.pendingSlot.id = 'labPkgPending';
        parts.pendingSlot.hidden = true;

        parts.save = add(results, 'div', 'lab-pkg-save');
        var info = add(parts.save, 'div', 'lab-pkg-save-info');
        parts.saveCtx = add(info, 'span', 'lab-pkg-save-ctx');
        parts.saveSub = add(info, 'span', 'lab-pkg-save-sub');
        parts.saveBtn = button(parts.save, 'lab-pkg-btn lab-pkg-btn-save', 'Zapisz wyniki do karty', save);
        parts.saveBtn.id = 'labPkgSave';
        parts.error = add(results, 'p', 'lab-pkg-error');
        parts.error.id = 'labPkgError';
        parts.error.setAttribute('role', 'alert');
        parts.error.hidden = true;

        parts.done = add(results, 'div', 'lab-pkg-done');
        parts.done.id = 'labPkgDone';
        parts.done.setAttribute('role', 'status');
        parts.done.hidden = true;
        parts.doneTitle = add(parts.done, 'strong', 'lab-pkg-done-title');
        parts.doneText = add(parts.done, 'span', 'lab-pkg-done-text');
        parts.doneOpen = button(parts.done, 'lab-pkg-btn lab-pkg-btn-ghost', 'Otwórz Badania', openCard);
        parts.doneOpen.id = 'labPkgOpenCard';

        // PR3 (propozycja właściciela 2026-11-13): kopiowanie do dokumentacji przy samym pakiecie, nie w karcie
        // „Podsumowanie wyników”. Kopiuje wpisane wyniki, a gdy formularz jest pusty po zapisie — zapisany zestaw.
        // Wspólny wygląd przycisków kopiujących podsumowania (vilda_chrome.css, decyzja właściciela 2026-12-02).
        parts.copy = button(results, 'lab-pkg-copy vilda-auth-btn vilda-copy-summary-btn', 'Kopiuj wyniki', copyResults);
        parts.copy.id = 'labPkgCopy';

        buildRows(false);
        resetDate();
      }

      /* Wiersze badań wybranego pakietu: pola wyników, norm z wydruku i karty oceny. Wołane przy budowie
       * formularza i przy każdej zmianie pakietu albo jego składu. keep: ten sam pakiet w zmienionym składzie —
       * wpisane wartości, jednostki i normy zostają przy badaniach, które w nim zostały. */
      function buildRows(keep) {
        var old = {};
        if (keep) {
          Object.keys(parts.inputs).forEach(function (id) {
            old[id] = { value: parts.inputs[id].value, unit: parts.units[id].value, low: parts.normLow[id].value, high: parts.normHigh[id].value,
              prefilled: state.prefilled[id], touched: state.unitTouched[id], notice: state.unitNotice[id] };
          });
        }
        ['inputs', 'units', 'errors', 'cards', 'normLow', 'normHigh', 'normUnit', 'normErrors'].forEach(function (key) { parts[key] = {}; });
        parts.rowsHost.textContent = '';
        parts.normsHost.textContent = '';
        parts.cardsHost.textContent = '';
        state.prefilled = {};
        state.unitTouched = {};
        state.unitNotice = {};
        var stacked = state.rows.some(function (row) { return row.short.length > LABEL_COMPACT_MAX; });
        parts.rowsHost.classList.toggle('is-stacked', stacked);
        parts.normsHost.classList.toggle('is-stacked', stacked);

        state.rows.forEach(function (row) {
          var line = add(parts.rowsHost, 'div', 'lab-pkg-row');
          line.setAttribute('data-analyte', row.id);
          var label = add(line, 'label', 'lab-pkg-row-label', row.short);
          var input = add(line, 'input', 'lab-pkg-value');
          input.type = 'text';
          input.id = 'labPkgValue-' + row.id;
          // PR6: LH, FSH, inhibina B i testosteron przyjmują zapis z wydruku z operatorem („<0,1”).
          input.setAttribute('inputmode', ownKind(row.id) === 'puberty' ? 'text' : 'decimal');
          input.setAttribute('autocomplete', 'off');
          input.setAttribute('aria-describedby', 'labPkgError-' + row.id);
          label.setAttribute('for', input.id);
          var select = add(line, 'select', 'lab-pkg-unit');
          select.id = 'labPkgUnit-' + row.id;
          select.setAttribute('aria-label', 'Jednostka ' + row.short);
          row.units.forEach(function (unit) {
            // Sam symbol jednostki: mieści się na telefonie; zapis niesie pełną etykietę katalogu.
            var option = add(select, 'option', '', unit.symbol);
            option.value = unit.symbol;
          });
          var error = add(line, 'p', 'lab-pkg-row-error');
          error.id = 'labPkgError-' + row.id;
          error.hidden = true;
          input.addEventListener('input', edited);
          select.addEventListener('change', function () { unitChanged(row.id); });
          parts.inputs[row.id] = input;
          parts.units[row.id] = select;
          parts.errors[row.id] = error;

          var normLine = add(parts.normsHost, 'div', 'lab-pkg-norm-row');
          normLine.setAttribute('data-analyte', row.id);
          add(normLine, 'span', 'lab-pkg-norm-label', row.short);
          [['normLow', 'Low', 'od'], ['normHigh', 'High', 'do']].forEach(function (side, index) {
            if (index) add(normLine, 'span', 'lab-pkg-norm-sep', '–').setAttribute('aria-hidden', 'true');
            var field = add(normLine, 'input', 'lab-pkg-norm');
            field.type = 'text';
            field.id = 'labPkgNorm' + side[1] + '-' + row.id;
            field.setAttribute('inputmode', 'decimal');
            field.setAttribute('autocomplete', 'off');
            field.setAttribute('placeholder', side[2]);
            field.setAttribute('aria-label', 'Norma ' + row.short + ' z wydruku, ' + side[2]);
            field.setAttribute('aria-describedby', 'labPkgNormError-' + row.id);
            field.addEventListener('input', function () { normEdited(row.id); });
            parts[side[0]][row.id] = field;
          });
          parts.normUnit[row.id] = add(normLine, 'span', 'lab-pkg-norm-unit');
          var normError = add(normLine, 'p', 'lab-pkg-norm-error');
          normError.id = 'labPkgNormError-' + row.id;
          normError.hidden = true;
          parts.normErrors[row.id] = normError;

          var box = add(parts.cardsHost, 'div', 'lab-pkg-card');
          box.setAttribute('data-analyte', row.id);
          parts.cards[row.id] = box;
        });

        applyUnits();
        state.rows.forEach(function (row) {
          var kept = old[row.id];
          if (!kept) return;
          parts.inputs[row.id].value = kept.value;
          if (model().pickUnit(row, kept.unit) === kept.unit) parts.units[row.id].value = kept.unit;
          parts.normLow[row.id].value = kept.low;
          parts.normHigh[row.id].value = kept.high;
          if (kept.prefilled) state.prefilled[row.id] = kept.prefilled;
          if (kept.touched) state.unitTouched[row.id] = kept.touched;
          if (kept.notice) state.unitNotice[row.id] = kept.notice;
        });
        if (state.busy) setBusy(true);
      }

      function applyUnits() {
        var m = model(), settings = m.readSettings(w.VildaPersistence || null);
        state.remembered = false;
        state.unitSource = {};
        state.rows.forEach(function (row) {
          var preferred = settings.units[row.id];
          var unit = m.pickUnit(row, preferred);
          parts.units[row.id].value = unit;
          if (preferred && unit === preferred && preferred !== row.canonicalUnit) {
            state.remembered = true;
            state.unitSource[row.id] = 'device';
          }
        });
      }
      function drawUnitsHint() {
        var sources = state.rows.map(function (row) { return state.unitSource[row.id]; });
        var patient = sources.indexOf('patient') !== -1, device = sources.indexOf('device') !== -1;
        parts.unitsHint.hidden = !patient && !device;
        parts.unitsHint.textContent = patient
          ? 'Jednostki jak w poprzednim wyniku pacjenta' + (device ? '; pozostałe zapamiętane z poprzedniego wpisu na tym urządzeniu.' : '.')
          : 'Jednostki zapamiętane z poprzedniego wpisu na tym urządzeniu.';
      }
      function today() { return model().localISO(new Date()); }
      function resetDate() {
        parts.date.value = today();
        parts.date.max = today();
      }
      function setBusy(busy) {
        state.busy = busy;
        singleBtn.disabled = busy;
        if (!state.formBuilt) return;
        parts.clear.disabled = busy;
        disableFields(busy);
      }
      function disableFields(busy, review) {
        state.rows.forEach(function (row) {
          [parts.inputs[row.id], parts.normLow[row.id], parts.normHigh[row.id]].forEach(function (field) {
            field.disabled = busy;
            field.readOnly = !!review;
          });
          parts.units[row.id].disabled = busy || !!review;
        });
        parts.comment.disabled = busy;
        parts.comment.readOnly = !!review;
        parts.date.disabled = parts.stageBtn.disabled = parts.stageYes.disabled =
          parts.stageAskEdit.disabled = parts.cycle.disabled = busy || !!review;
      }
      function clearValues(keepDone) {
        if (!state.formBuilt) return;
        state.rows.forEach(function (row) {
          parts.inputs[row.id].value = '';
          parts.normLow[row.id].value = '';
          parts.normHigh[row.id].value = '';
        });
        parts.comment.value = '';
        state.started = false;
        resetDate();
        state.error = '';
        state.prefilled = {};
        state.unitTouched = {};
        state.unitNotice = {};
        if (!keepDone) state.done = null;
      }

      // ── Podpowiedź z poprzedniego wyniku tego samego pacjenta (PR2, decyzja właściciela 2026-11-13) ──
      // Jedyne źródło podpowiedzi normy: ostatni zapisany wynik tego badania u tego pacjenta. Pacjent bez
      // wcześniejszego wyniku nie dostaje żadnej podpowiedzi — pola normy zostają puste.
      function loadPrevious() {
        var pid = state.pid, sequence = ++state.loadSeq, vault = w.VildaVault;
        state.previous = null;
        state.previousFor = null;
        if (!pid) return;
        var ready;
        try { ready = !!vault && typeof vault.listPatientNotesForPatient === 'function' && typeof vault.isUnlocked === 'function' && vault.isUnlocked(); } catch (_) { ready = false; }
        if (!ready) {
          // Stos konta ładuje most sesji; po „vilda:auth-loaded” odświeżenie ponowi odczyt.
          if (state.authAsked !== pid) {
            state.authAsked = pid;
            try { if (w.VildaSession && typeof w.VildaSession.ensureAuthLoaded === 'function') w.VildaSession.ensureAuthLoaded(); } catch (_) { /* bez podpowiedzi */ }
          }
          return;
        }
        state.previousFor = pid;
        Promise.resolve().then(function () { return vault.listPatientNotesForPatient(pid); }).then(function (notes) {
          if (sequence !== state.loadSeq || pid !== state.pid || !sameOwner()) return;
          if (reviewRequired()) { state.previousFor = null; return; }
          state.previous = model().previousResults(notes, state.rows.map(function (row) { return row.id; }));
          applyPreviousAll();
          refresh();
        }).catch(function () { if (sequence === state.loadSeq) state.previousFor = null; });
      }
      function applyPreviousAll() { state.rows.forEach(function (row) { applyPrevious(row, true); }); }
      // Jednostka poprzedniego wyniku — gdy wiersz jest nietknięty; norma — gdy jej pola są puste, a jednostka ta sama.
      function applyPrevious(row, withUnit) {
        var previous = state.previous && state.previous[row.id];
        var select = parts.units[row.id], low = parts.normLow[row.id], high = parts.normHigh[row.id];
        // Podpowiedź z wcześniejszego odczytu, której nikt nie poprawił, ustępuje nowemu odczytowi.
        if (state.prefilled[row.id]) {
          low.value = '';
          high.value = '';
          delete state.prefilled[row.id];
        }
        if (!previous || model().pickUnit(row, previous.unit) !== previous.unit) return;
        if (withUnit && !state.unitTouched[row.id] && !String(parts.inputs[row.id].value || '').trim() && select.value !== previous.unit) {
          select.value = previous.unit;
          state.unitSource[row.id] = 'patient';
        }
        if (!previous.norm || String(low.value || '').trim() || String(high.value || '').trim() || select.value !== previous.unit) return;
        low.value = previous.norm.low;
        high.value = previous.norm.high;
        state.prefilled[row.id] = previous.dateISO || true;
        state.unitNotice[row.id] = false;
      }
      // Norma jest w jednostce wyniku: po zmianie jednostki wpisana norma przestaje obowiązywać.
      function unitChanged(id) {
        var row = state.rows.filter(function (item) { return item.id === id; })[0];
        var had = !!(String(parts.normLow[id].value || '').trim() || String(parts.normHigh[id].value || '').trim());
        state.unitTouched[id] = true;
        delete state.unitSource[id];
        parts.normLow[id].value = '';
        parts.normHigh[id].value = '';
        delete state.prefilled[id];
        state.unitNotice[id] = had;
        if (row) applyPrevious(row, false);
        edited();
      }
      function normEdited(id) {
        delete state.prefilled[id];
        state.unitNotice[id] = false;
        edited();
      }

      // ── Ocena na żywo ──
      function inputs() {
        return state.rows.map(function (row) {
          return { analyteId: row.id, raw: parts.inputs[row.id].value, unit: parts.units[row.id].value,
            normLow: parts.normLow[row.id].value, normHigh: parts.normHigh[row.id].value };
        });
      }
      // Chronimy także ukrytą zakładkę. Po pełnym zapisie pola są puste,
      // po częściowym zostają niezapisane wyniki. Podpowiedź normy nie jest wpisem.
      function packagePending() {
        return state.formBuilt && (parts.comment.value.trim() || inputs().some(function (row) {
          return row.raw.trim() || (!state.prefilled[row.analyteId] &&
            (row.normLow.trim() || row.normHigh.trim()));
        }));
      }
      // P-WYLOGUJ-PYTANIE: otwarty kreator i okno przypięcia to nie zapis w toku. Przy „Wyloguj się” (signOut)
      // odpowiadają za siebie jako okna edycji, a tu liczą się same wyniki.
      function readLabClearState(signOut) {
        try {
          if (!clearReady || !runtimeReady() || !model() || !converter() || !snapshot() ||
              state.busy || state.saving || signOut !== true && state.view === 'creator') return 'busy';
          var single = w.VildaLabPinResult?.readClearState?.(signOut);
          if (single !== 'ready' && single !== 'pending') return 'busy';
          return packagePending() ? 'pending' : single;
        } catch (_) {
          return 'busy';
        }
      }
      function evaluate() {
        return model().evaluatePackage({
          converter: converter(), snapshot: snapshot(), data: w.LabUnitsData || null,
          // Pacjent z karty dla danego badania i rodzaj jego własnej oceny — oba od strony (PR4).
          patientFor: function (analyteId) { var described = packagePatient(analyteId); return described && described.patient || {}; },
          ownKind: ownKind, capturedAtISO: new Date().toISOString(),
          // PR6: koperta oceny pokwitaniowej od strony i wspólny widok oceny.
          assess: assess, assessmentUI: assessmentUI()
        }, inputs());
      }

      // ── PR6: pokwitanie i faza cyklu dla całego pakietu ──
      function toggleStageEditor() {
        if (state.busy) return;
        state.stageOpen = !state.stageOpen;
        refresh();
      }
      // PR7: „Tak, Th2” — stadium z karty obowiązywało w dniu pobrania.
      function confirmStage() {
        if (state.busy) return;
        var source = puberty();
        try { if (source && typeof source.confirmStage === 'function') source.confirmStage(); } catch (_) { /* pytanie zostaje */ }
        state.stageOpen = false;
        edited();
      }
      // „Potwierdź” w karcie wyniku prowadzi do pytania w kroku „Pacjent” (odpowiedź pada w jednym miejscu).
      function focusStageAsk() {
        if (!parts.stageAsk || parts.stageAsk.hidden) return;
        try { parts.stageAsk.scrollIntoView({ block: 'center' }); } catch (_) { /* bez przewinięcia */ }
        try { parts.stageYes.focus({ preventScroll: true }); } catch (_) { parts.stageYes.focus(); }
      }
      function drawPuberty() {
        var source = puberty(), view;
        try {
          view = source && typeof source.presentation === 'function'
            ? source.presentation(state.rows.map(function (row) { return row.id; })) : null;
        } catch (_) { view = null; }
        state.puberty = view;
        if (source && !state.pubertySubscribed && typeof source.subscribe === 'function') {
          // Zmiana oceny pokwitania (edytor, formularz główny tej wizyty) odświeża ocenę całego pakietu.
          state.pubertySubscribed = true;
          try { source.subscribe(schedule); } catch (_) { /* odświeży kolejna edycja */ }
        }
        var stage = view && view.available && view.stage || null, cycle = view && view.available && view.cycle || null;
        parts.pubertyBox.hidden = !stage && !cycle;
        parts.stageRow.hidden = !stage;
        var canEdit = !!stage && stage.editor && !stage.disabled && !!stageEditorUI();
        if (!canEdit) state.stageOpen = false;
        // PR7: przy dawnej próbce stadium z karty czeka na jedno potwierdzenie; stadium ocenione w dniu pobrania,
        // potwierdzone albo wpisane w pakiecie obowiązuje bez pytania.
        var ask = stage && dated() && stage.sample || null, pending = !!ask && ask.status === 'pending';
        var m = model();
        if (stage) {
          var observed = ask && ask.observedAtISO ? 'ocena z ' + m.formatDate(ask.observedAtISO) + (ask.observedToday ? ' (dziś)' : '') : '';
          var meta = pending ? observed || 'ocena z innego dnia' : ask && ask.status === 'same-day' ? observed : '';
          var chip = ask && ask.status === 'confirmed' ? 'potwierdzone dla ' + m.formatDate(state.sample.dateISO)
            : ask && ask.status === 'entered' ? 'wpisane dla dnia pobrania' : '';
          parts.stageLabel.textContent = pending ? 'Pokwitanie — z karty pacjenta' : ask && ask.status !== 'none' ? 'Pokwitanie w dniu pobrania' : 'Pokwitanie';
          parts.stageSummary.textContent = pending ? ask.label : stage.summary;
          parts.stageMeta.textContent = meta;
          parts.stageMeta.hidden = !meta;
          parts.stageChip.textContent = chip;
          parts.stageChip.hidden = !chip;
          parts.stageChip.classList.toggle('is-confirmed', !!ask && ask.status === 'confirmed');
          // Przy pytaniu „Zmień ocenę” stoi obok odpowiedzi „Tak”.
          parts.stageBtn.hidden = !canEdit || pending;
          parts.stageBtn.textContent = state.stageOpen ? 'Gotowe' : stage.action;
          parts.stageBtn.setAttribute('aria-expanded', String(!!state.stageOpen));
          parts.stageBtn.disabled = state.busy;
          parts.stageHint.textContent = stage.hint;
        }
        parts.stageAsk.hidden = !pending;
        if (pending) {
          parts.stageAskText.textContent = 'Czy w dniu pobrania, ' + m.formatDate(state.sample.dateISO) + ', stadium też było ' + ask.label + '?';
          parts.stageYes.textContent = 'Tak, ' + ask.label;
          parts.stageYes.disabled = state.busy;
          parts.stageAskEdit.hidden = !canEdit;
          parts.stageAskEdit.textContent = state.stageOpen ? 'Gotowe' : 'Zmień ocenę';
          parts.stageAskEdit.setAttribute('aria-expanded', String(!!state.stageOpen));
          parts.stageAskEdit.disabled = state.busy;
        }
        parts.stageEditorBox.hidden = !state.stageOpen;
        if (state.stageOpen) {
          if (!parts.stageEditor) {
            parts.stageEditor = stageEditorUI().mountEditor(parts.stageEditorHost, {
              read: function () {
                var current = puberty();
                return current && typeof current.assessmentView === 'function' ? current.assessmentView() : { status: 'absent', assessment: null, legacy: null };
              },
              sex: function () { return state.puberty && state.puberty.sex || null; },
              onEdit: function (axis, stageValue) {
                var current = puberty();
                return current && typeof current.editObservation === 'function' ? current.editObservation(axis, stageValue) : { ok: false, reason: 'unavailable' };
              },
              idPrefix: 'labPkgPuberty'
            });
          }
          if (parts.stageEditor && typeof parts.stageEditor.render === 'function') parts.stageEditor.render();
        }
        parts.cycleField.hidden = !cycle;
        if (cycle) {
          var signature = JSON.stringify(cycle.choices);
          if (signature !== state.cycleSig) {
            state.cycleSig = signature;
            parts.cycle.textContent = '';
            cycle.choices.forEach(function (choice) {
              var option = add(parts.cycle, 'option', '', choice[1]);
              option.value = choice[0];
            });
          }
          parts.cycle.value = cycle.value;
          parts.cycle.disabled = state.busy;
        }
        var notes = [];
        // PR8: pakiet bez LH, FSH i testosteronu — stadium dobiera tylko normy katalogu; notka nazywa te badania.
        var catalog = stage && Array.isArray(stage.catalog) ? stage.catalog.map(function (id) {
          var row = state.rows.filter(function (candidate) { return candidate.id === id; })[0];
          return row ? row.short : '';
        }).filter(Boolean) : [];
        if (stage) notes.push(catalog.length ? STAGE_CATALOG_NOTE + catalog.join(', ') + '.' : STAGE_NOTE);
        if (view && view.contextLine) notes.push(view.contextLine);
        parts.pubertyNote.hidden = !notes.length;
        parts.pubertyNote.textContent = notes.join(' ');
      }
      // Ten sam komunikat kliniczny w kilku kartach pokazujemy raz, nad kartami, z listą badań, których dotyczy.
      function hoistClinical() {
        var groups = {}, order = [];
        state.rows.forEach(function (definition) {
          var node = parts.cards[definition.id].querySelector('.lab-pkg-card-assessment .vilda-lab-clinical');
          if (!node) return;
          node.hidden = false;
          // PR7: gdy stadium z karty czeka na potwierdzenie, komunikat silnika „potrzebna jest ocena Th/M lub G”
          // wprowadzałby w błąd — ocena jest, a o jej potwierdzenie pyta krok „Pacjent”.
          if (stagePending() && node.getAttribute('data-clinical-code') === 'missing_puberty_assessment') { node.hidden = true; return; }
          var key = (node.getAttribute('data-clinical-code') || '') + '\u0001' + node.textContent;
          if (!groups[key]) { groups[key] = []; order.push(key); }
          groups[key].push({ node: node, short: definition.short });
        });
        var shared = order.filter(function (key) { return groups[key].length > 1; });
        var signature = shared.map(function (key) { return key + '\u0002' + groups[key].map(function (item) { return item.short; }).join(','); }).join('\u0003');
        shared.forEach(function (key) { groups[key].forEach(function (item) { item.node.hidden = true; }); });
        parts.clinicalHost.hidden = !shared.length;
        if (parts.clinicalHost.getAttribute('data-drawn') === signature) return;
        parts.clinicalHost.setAttribute('data-drawn', signature);
        parts.clinicalHost.textContent = '';
        shared.forEach(function (key) {
          var copy = groups[key][0].node.cloneNode(true);
          copy.hidden = false;
          add(copy, 'p', 'lab-pkg-clinical-scope', 'Dotyczy: ' + groups[key].map(function (item) { return item.short; }).join(', '));
          parts.clinicalHost.appendChild(copy);
        });
      }

      function drawBar(box, row, view) {
        if (view.marker == null) return;
        var chart = svg(box, 'svg', { 'class': 'lab-pkg-bar', role: 'img', focusable: 'false',
          'aria-label': row.short + ' ' + row.shown + ' ' + row.unit + ' ' + view.text + '; zakres ' + view.bounds });
        svg(chart, 'rect', { 'class': 'lab-pkg-bar-low', x: '0', y: '4', width: '30%', height: '8' });
        svg(chart, 'rect', { 'class': 'lab-pkg-bar-ok', x: '30%', y: '4', width: '40%', height: '8' });
        svg(chart, 'rect', { 'class': 'lab-pkg-bar-high', x: '70%', y: '4', width: '30%', height: '8' });
        svg(chart, 'circle', { 'class': 'lab-pkg-bar-marker ' + view.state, cx: (Math.round(view.marker * 1000) / 10) + '%', cy: '8', r: '6.5' });
      }

      function drawCard(row, definition) {
        var box = parts.cards[definition.id];
        // Karta z tą samą treścią zostaje w miejscu: jej łącze nie znika spod kliknięcia przy kolejnym odświeżeniu.
        var assessed = row.status === 'ok' && !!row.assessment && !!row.view && row.view.puberty === true && !!assessmentUI();
        var otherDay = assessed && state.otherDay === true;
        var signature = JSON.stringify([row.status, row.error || '', row.shown || '', row.unit || '', row.converted || '', row.view || null, !!row.contextRequired,
          assessed ? row.assessment.evaluation : null, otherDay, row.pendingStage || '', row.contextBasis || '']);
        if (box.getAttribute('data-drawn') === signature) return;
        box.setAttribute('data-drawn', signature);
        box.textContent = '';
        box.className = 'lab-pkg-card' + (row.status === 'empty' ? ' is-empty' : row.status === 'invalid' ? ' is-invalid' : '');
        var head = add(box, 'div', 'lab-pkg-card-head');
        var main = add(head, 'div', 'lab-pkg-card-main');
        add(main, 'span', 'lab-pkg-card-name', definition.short);
        if (row.status === 'empty') {
          add(main, 'span', 'lab-pkg-card-empty', 'nie wpisano');
          return;
        }
        if (row.status === 'invalid') {
          add(main, 'span', 'lab-pkg-card-empty', row.error);
          return;
        }
        var view = row.view;
        add(main, 'span', 'lab-pkg-card-value' + (view.state ? ' ' + view.state : ''), row.shown);
        add(main, 'span', 'lab-pkg-card-unit', row.unit);
        if (assessed) {
          // PR6: ocena silnika pokwitaniowego — wspólny widok oceny (osie „Dla wieku” i „Dla stadium”), ten sam
          // co w pojedynczym badaniu i w zapisanym wyniku. Bez jednej etykiety: każde porównanie ma własną.
          box.classList.add('is-assessed');
          if (row.unit !== definition.canonicalUnit) add(box, 'div', 'lab-pkg-card-converted', '= ' + row.converted);
          var host = add(box, 'div', 'lab-pkg-card-assessment');
          var evaluation = row.assessment.evaluation, input = evaluation.input || {};
          assessmentUI().renderEvaluation(host, evaluation, { compact: true, hideMeasurement: true, live: true, displayUnit: row.unit,
            femaleTtFixedDecimals: evaluation.analyte === 'testosterone_total' && input.sex === 'F' && input.contextBasis === 'current-patient' && !input.sampleDateISO });
          var section = host.querySelector('.vilda-lab-assessment');
          if (section && view.alert) {
            var alert = doc.createElement('div');
            alert.className = 'vilda-lab-severity-summary' + (view.state ? ' ' + view.state : '');
            add(alert, 'strong', 'vilda-lab-severity-summary-title', view.alert.label);
            add(alert, 'span', 'vilda-lab-severity-summary-scope', view.alert.scope);
            section.insertBefore(alert, section.firstChild);
          }
          if (row.pendingStage) drawPendingStage(box, row.pendingStage);
          if (otherDay) add(box, 'p', 'lab-pkg-card-note lab-pkg-card-day', OTHER_DAY_CARD);
          button(box, 'lab-pkg-link lab-pkg-card-link', 'Wykres w pojedynczym badaniu →', function () { openSingle(definition.id); });
          return;
        }
        add(head, 'span', 'lab-range-status' + (view.state ? ' ' + view.state : ' is-general'), view.text);
        if (row.unit !== definition.canonicalUnit) add(box, 'div', 'lab-pkg-card-converted', '= ' + row.converted);
        drawBar(box, row, view);
        if (view.lab) {
          // Ocena normą laboratorium; norma aplikacji zostaje obok do wglądu.
          var labLine = add(box, 'div', 'lab-pkg-card-norm');
          labLine.appendChild(doc.createTextNode('Norma z wydruku: '));
          add(labLine, 'strong', '', view.bounds);
          labLine.appendChild(doc.createTextNode(' '));
          add(labLine, 'span', 'lab-pkg-badge', 'laboratorium');
          if (view.app) {
            add(box, 'div', 'lab-pkg-card-app', (view.app.general ? (view.app.population || 'Zakres ogólny')
              : 'Norma aplikacji' + (view.app.population ? ' · ' + view.app.population : '')) + ': ' + view.app.bounds);
          }
        } else if (view.bounds) {
          var norm = add(box, 'div', 'lab-pkg-card-norm');
          // Zakres ogólny u dziecka: nazwa populacji z danych mówi to sama („Zakres ogólny dorosły”).
          norm.appendChild(doc.createTextNode((view.general ? (view.population || 'Zakres ogólny') : 'Norma' + (view.population ? ' · ' + view.population : '')) + ': '));
          add(norm, 'strong', '', view.bounds);
        }
        if (row.pendingStage) drawPendingStage(box, row.pendingStage);
        // PR4: badanie oceniane po swojemu w pojedynczym badaniu — tu wartość (i norma z wydruku), tam ocena.
        // To samo łącze dostaje wynik, którego silnik nie ocenia bez kontekstu próbki (pakiet nie ma jego pól).
        var note = view.own && OWN_KINDS[view.own] ? OWN_KINDS[view.own].note : row.contextRequired ? CONTEXT_NOTE : '';
        if (note) {
          if (!view.lab) {
            add(box, 'div', 'lab-pkg-card-note', note);
            // P-E2-MENARCHE (R5): podstawa doboru kontekstu (lata od menarche) — ten sam wyciszony styl co nota wyżej.
            if (!view.own && row.contextBasis) add(box, 'div', 'lab-pkg-card-note', row.contextBasis);
          }
          // PR6: norma z wydruku zastąpiła ocenę pokwitaniową aplikacji.
          else if (view.replaced) add(box, 'div', 'lab-pkg-card-note', REPLACED_NOTE);
          button(box, 'lab-pkg-link lab-pkg-card-link', 'Oceń ' + definition.short + ' w pojedynczym badaniu →', function () { openSingle(definition.id); });
        }
      }
      // PR7: ocena według stadium (albo norma według Tannera) czeka na potwierdzenie stadium dla dnia pobrania.
      function drawPendingStage(box, title) {
        box.classList.add('is-stage-pending');
        var slot = add(box, 'div', 'lab-pkg-card-pending');
        var line = add(slot, 'span', 'lab-pkg-card-pending-text');
        add(line, 'strong', '', title);
        line.appendChild(doc.createTextNode(STAGE_PENDING));
        button(slot, 'lab-pkg-link lab-pkg-card-pending-link', 'Potwierdź', focusStageAsk);
      }
      // Które wyniki czekają na stadium: badania z osią stadium i badania katalogu, którym stadium z karty
      // dobrałoby inną normę niż sam wiek.
      function markPendingStage(rows) {
        var ask = stageSample(), view = state.puberty;
        var value = ask && ask.status === 'pending' && Number.isInteger(ask.value) ? ask.value : null;
        var staged = view && Array.isArray(view.stageAnalytes) ? view.stageAnalytes : [];
        var m = model(), entered = inputs();
        rows.forEach(function (row, index) {
          var definition = state.rows[index];
          row.pendingStage = '';
          if (value == null || row.status !== 'ok') return;
          if (row.assessment) {
            if (staged.indexOf(definition.id) !== -1) row.pendingStage = 'Dla stadium ' + ask.label;
            return;
          }
          if (row.own || row.norm || !row.range || !row.range.range) return;
          var described = packagePatient(definition.id);
          if (!described || !described.patient) return;
          var other = m.evaluateRow({ converter: converter(), snapshot: snapshot(), data: w.LabUnitsData || null, analyteId: definition.id,
            raw: entered[index].raw, unit: entered[index].unit, patient: Object.assign({}, described.patient, { tanner: value }),
            capturedAtISO: new Date().toISOString(), own: '' });
          if (other.status === 'ok' && other.range && other.range.range && other.range.range.id !== row.range.range.id) {
            row.pendingStage = 'Norma dla Tanner ' + TANNER_ROMAN[value - 1];
          }
        });
      }
      // Pojedyncze badanie z wybranym badaniem; wartość wpisuje tam lekarz (ta sama droga co ?badanie=<id>).
      function openSingle(analyteId) {
        setMode('single');
        try {
          var page = runtime();
          if (page && typeof page.openSingle === 'function') page.openSingle(analyteId);
        } catch (_) { /* wybór badania zostaje po stronie przelicznika */ }
      }

      function drawSave(ctx, rows) {
        var m = model();
        var filled = rows.filter(function (row) { return row.status === 'ok'; }).length;
        var wrong = rows.filter(function (row) { return row.status === 'invalid'; }).map(function (row) { return row.short || row.analyteId; });
        var wrongNorms = rows.filter(function (row) { return row.status === 'ok' && row.normError; }).map(function (row) { return row.short; });
        var invalid = wrong.length > 0 || wrongNorms.length > 0;
        // Wiek wizyty łamie się w całości, nie na pojedynczej literze.
        var visit = m.formatVisitAge(m.linkedAgeMonths(ctx.sessionPatient)).replace(/ /g, NBSP);
        // PR7: przy dawnej próbce pasek nazywa dzień pobrania i wiek, dla którego liczona jest ocena.
        var sampleAge = dated() && state.sample.age ? m.formatVisitAge(state.sample.age.years * 12 + state.sample.age.months).replace(/ /g, NBSP) : '';
        parts.saveCtx.textContent = ctx.name + (dated()
          ? ' · pobranie' + NBSP + m.formatDate(state.sample.dateISO) + (sampleAge ? ' · ' + sampleAge : '')
          : visit ? ' · wizyta:' + NBSP + visit : '');
        var waiting = rows.filter(function (row) { return row.status === 'ok' && !!row.pendingStage; }).length;
        // Błędne pole wstrzymuje cały zapis — wiersz mówi to zamiast liczby wyników.
        parts.saveSub.textContent = wrong.length
          ? 'popraw wynik: ' + wrong.join(', ') + ' — do tego czasu zapis jest wstrzymany'
          : wrongNorms.length
            ? 'popraw normę z wydruku: ' + wrongNorms.join(', ') + ' — do tego czasu zapis jest wstrzymany'
          : filled && waiting
            ? 'Stadium niepotwierdzone — ' + filled + ' ' + m.plural(filled, ['wynik zapisze', 'wyniki zapiszą', 'wyników zapisze']) + ' się z oceną według wieku'
          : filled
            ? filled + ' ' + m.plural(filled, ['wynik trafi', 'wyniki trafią', 'wyników trafi']) + ' do Badań w karcie pacjenta'
            : 'wpisz wyniki z wydruku — trafią do Badań w karcie pacjenta';
        parts.saveBtn.textContent = state.busy ? 'Zapisuję…'
          : filled ? 'Zapisz ' + filled + ' ' + m.plural(filled, ['wynik', 'wyniki', 'wyników']) + ' do karty' : 'Zapisz wyniki do karty';
        var current = visitCurrent();
        parts.saveBtn.disabled = state.busy || !filled || invalid || !current;
        if (!current && !state.busy) parts.saveSub.textContent = visitRenewing() ? VISIT_RENEWING : VISIT_CHANGED;
      }

      // P-OCZEKUJACE-WYNIKI (decyzje właściciela 2026-11-15): Jednostki lab. otwarte z oczekującego wyniku w zakładce
      // „Badania”. Przy zapisie pakietu stoi ten sam znacznik co w oknie przypięcia; wpis, znacznik i zamknięcie
      // należą do VildaLabPendingResult. Domyślny stan liczy się z badań, które mają wpisany wynik.
      // Etap 2: bez podpiętego wpisu ten sam moduł pokazuje oczekujące wyniki wczytanego pacjenta (lista albo
      // jeden znacznik, domyślnie nic się nie zamyka); wybór jest zakładany na nowo po zmianie pacjenta albo wpisu.
      function drawPending(rows) {
        var pendingApi = w.VildaLabPendingResult;
        var pending = pendingApi && typeof pendingApi.current === 'function' ? pendingApi.current() : null;
        var pid = patientId(), current = state.pendingChoice;
        var keys = rows.filter(function (row) { return row.status === 'ok'; }).map(function (row) { return row.analyteId; });
        if (!current || current.pending !== pending || !pending && current.patientId !== pid) {
          parts.pendingSlot.textContent = '';
          state.pendingChoice = pendingApi && typeof pendingApi.choice === 'function' && (pending || pid)
            ? pendingApi.choice(parts.pendingSlot, null, { id: 'labPkgPendingClose', scope: 'package', testKeys: keys }) : null;
        }
        parts.pendingSlot.hidden = !state.pendingChoice;
        if (state.pendingChoice) state.pendingChoice.update(keys);
      }
      // Po zapisaniu wyników: zaznaczony znacznik oznacza podpięty wpis jako wykonany. Nigdy nie odrzuca —
      // wyniki są już zapisane, a stan wpisu pokazuje pasek pod tytułem karty.
      function closePending(vault, chosen) {
        var pendingApi = w.VildaLabPendingResult;
        if (!chosen || !pendingApi || typeof pendingApi.commit !== 'function') return Promise.resolve();
        return Promise.resolve(pendingApi.commit(chosen, vault)).catch(function () { /* wyniki są zapisane */ });
      }

      // Co skopiuje przycisk: wyniki wpisane w formularzu, a przy pustym formularzu po zapisie — zapisany zestaw.
      function copySource(rows) {
        var typed = rows.some(function (row) { return row.status !== 'empty'; });
        if (!typed && state.done && state.done.copy) {
          return { ok: true, error: '', text: state.done.copy.text, names: state.done.copy.names, saved: true };
        }
        return model().buildCopyText({ rows: rows, dateISO: parts.date.value, todayISO: today(), dateError: sampleDateError() });
      }
      function drawCopy(rows) {
        var source = copySource(rows);
        parts.copy.textContent = source.saved ? 'Kopiuj zapisane wyniki' : 'Kopiuj wyniki';
        parts.copy.disabled = state.busy || !source.ok;
      }
      function copyResults() {
        if (state.busy) return;
        if (!sameOwner() || context().gate || reviewRequired()) { refresh(); return; }
        syncSample();
        drawPuberty();
        var source = copySource(evaluate());
        if (!source.ok) { refresh(); return; }
        // vilda_schowek.js to jedyne miejsce zapisu do schowka (tekst dla systemu szpitalnego, iOS); zapis musi
        // ruszyć w geście kliknięcia, dlatego bez żadnego czekania przed nim.
        var generation = ownerGeneration;
        var clipboard = w.VildaSchowek, written;
        try {
          written = clipboard && typeof clipboard.kopiuj === 'function' ? clipboard.kopiuj(source.text)
            : w.navigator && w.navigator.clipboard && typeof w.navigator.clipboard.writeText === 'function'
              ? w.navigator.clipboard.writeText(source.text) : Promise.reject(new Error('Brak schowka'));
        } catch (error) { written = Promise.reject(error); }
        Promise.resolve(written).then(function () {
          if (generation === ownerGeneration && sameOwner()) toast('✓ Skopiowano wyniki: ' + source.names);
        }, function () { toast('Nie udało się skopiować — skopiuj ręcznie.'); });
      }

      // Co widać: kreator zamiast formularza; wybór pakietu po zalogowaniu; bramka zamiast pól wyników i oceny.
      function drawGate(gate, account) {
        var creator = state.view === 'creator';
        var info = GATES[gate];
        parts.body.hidden = creator;
        if (parts.creator) parts.creator.hidden = !creator;
        if (parts.pickerStep) parts.pickerStep.hidden = !account;
        parts.gate.hidden = !info;
        parts.entry.hidden = !!gate;
        parts.results.hidden = !!gate;
        if (!info) return;
        parts.gateTitle.textContent = info.title;
        parts.gateText.textContent = info.text;
        parts.gateAction.textContent = info.action;
        parts.gateAction.hidden = !info.action;
      }

      // Wiersz normy z wydruku: jednostka wyniku, błąd i oznaczenie podpowiedzi.
      function drawNormRow(row, definition) {
        var id = definition.id, select = parts.units[id];
        var option = select.options[select.selectedIndex];
        parts.normUnit[id].textContent = option ? option.textContent : select.value;
        var message = row.status === 'ok' && row.normError ? row.normError : '';
        parts.normErrors[id].hidden = !message;
        parts.normErrors[id].textContent = message;
        [parts.normLow[id], parts.normHigh[id]].forEach(function (field) {
          field.setAttribute('aria-invalid', message ? 'true' : 'false');
          field.classList.toggle('is-prefilled', !!state.prefilled[id]);
        });
      }
      function drawNormHints() {
        var m = model();
        var prefilled = state.rows.filter(function (row) { return !!state.prefilled[row.id]; });
        var dates = prefilled.map(function (row) { return typeof state.prefilled[row.id] === 'string' ? m.formatDate(state.prefilled[row.id]) : ''; });
        var oneDate = dates.every(function (date) { return date === dates[0]; });
        parts.prefillHint.hidden = !prefilled.length;
        parts.prefillHint.textContent = !prefilled.length ? ''
          : oneDate
            ? 'Podpowiedź z poprzedniego wyniku pacjenta' + (dates[0] ? ' (' + dates[0] + ')' : '') + ': '
              + prefilled.map(function (row) { return row.short; }).join(', ') + '. Sprawdź z wydrukiem.'
            : 'Podpowiedź z poprzednich wyników pacjenta: '
              + prefilled.map(function (row, index) { return row.short + (dates[index] ? ' (' + dates[index] + ')' : ''); }).join(', ') + '. Sprawdź z wydrukiem.';
        var cleared = state.rows.filter(function (row) { return !!state.unitNotice[row.id]; }).map(function (row) { return row.short; });
        parts.unitNotice.hidden = !cleared.length;
        parts.unitNotice.textContent = cleared.length
          ? 'Zmieniono jednostkę: ' + cleared.join(', ') + ' — norma z wydruku została wyczyszczona, bo była podana w poprzedniej jednostce.' : '';
      }

      function refresh() {
        if (timer != null) w.clearTimeout(timer);
        timer = null;
        if (!card || !grid) return;
        paintMode();
        if (state.mode !== 'package') return;
        if (pane?.hidden && sameOwner()) return;
        build();
        // Własne pakiety mogły się zmienić: zapis kreatora, synchronizacja konta z innego urządzenia.
        var review = reviewRequired(), paused = pausedPackage();
        if (!review && !paused && (loadPackages() || !state.pkg)) selectPackage(state.pkg ? state.pkg.id : preferredPackage());
        var ctx = context();
        // Wybór pakietu i kreator należą do konta: działają po zalogowaniu, także bez wybranego pacjenta.
        var account = ctx.waitingForPlan || ctx.gate === '' || ctx.gate === 'no-patient' || ctx.gate === 'empty';
        if (account) {
          buildPicker();
          adoptLegacy();
        } else if (state.view === 'creator') closeCreator();
        // Wyniki wpisane dla jednego pacjenta nie przechodzą na innego ani poza sesję.
        // Odnowienie może chwilowo zasłonić pola. Zachowaj istniejący wpis
        // tylko do ponownej kontroli w tej samej sesji, dla tej samej osoby.
        if ((ctx.pid !== state.pid || ctx.scope !== state.scope) && !(ctx.waitingForPlan && sameOwner())) {
          resetOwner();
          state.pid = ctx.pid;
          state.scope = ctx.scope;
          if (ctx.pid) {
            buildEntry();
            applyUnits();
          }
        }
        // Nowy cel wolno wybrać tylko na pustym formularzu. Rozpoczęty
        // pakiet weryfikuje powrót do pierwotnej wizyty w visitCurrent().
        if (!ctx.gate && !state.started && !state.busy && !visitCurrent()) {
          beginPackageVisit(ctx.pid);
          if (!visitCurrent()) ctx.gate = 'preparing';
        }
        if (ctx.gate === 'preparing' && !pane?.hidden) {
          // Własna sesja zgłosi gotowość zdarzeniem. Start może jeszcze
          // odtwarzać wizytę w osobnej ramce, więc ponawiamy sprawdzenie.
          if (!visitWaitUntil) {
            visitWaitUntil = w.performance.now() + VAULT_WAIT_MS;
            if (!w.VildaAuthUI) w.VildaSession?.ensureAuthLoaded?.();
          }
          var left = visitWaitUntil - w.performance.now();
          if (left <= 0) ctx.gate = 'visit-unavailable';
          else timer = w.setTimeout(refresh, ctx.pid ? Math.min(left, REFRESH_DELAY_MS) : left);
        } else {
          visitWaitUntil = 0;
        }
        state.gate = ctx.gate;
        drawGate(ctx.gate, account);
        if (account) drawPicker(paused);
        if (state.view === 'creator') { drawCreator(paused); return; }
        if (ctx.gate) return;
        // Po częściowym zapisie także w trakcie kontroli widać,
        // które wyniki zostały już dopisane do karty.
        parts.error.hidden = !state.error;
        parts.error.textContent = state.error;
        parts.done.hidden = !state.done;
        if (state.done) {
          parts.doneTitle.textContent = state.done.title;
          parts.doneText.textContent = state.done.text;
        }
        // Po korekcie zostaw wydruk do sprawdzenia. Nie zmieniaj składu
        // ani norm, nie przeliczaj go na nowych danych i nie kopiuj oceny.
        disableFields(state.busy, review);
        parts.cardsHost.hidden = review;
        if (review) {
          parts.select.disabled = parts.create.disabled = parts.edit.disabled = true;
          parts.pickerNote.hidden = false;
          var renewing = visitRenewing();
          parts.pickerNote.textContent = parts.saveSub.textContent = renewing ? VISIT_RENEWING : VISIT_CHANGED;
          parts.resultsHint.textContent = renewing ? 'Czekamy na potwierdzenie dostępu do wizyty.' : 'Wstrzymano ocenę do sprawdzenia wizyty.';
          parts.clinicalHost.hidden = parts.sources.hidden = parts.pendingSlot.hidden = true;
          parts.stageEditorBox.hidden = true;
          parts.saveBtn.disabled = parts.copy.disabled = true;
          return;
        }
        if (state.previousFor !== state.pid) loadPrevious();

        // PR7: dzień pobrania najpierw — od niego zależy wiek pacjenta dla całego pakietu.
        var sample = syncSample();
        // PR6: opis pokwitania przed oceną — od niego zależy stadium, którym strona ocenia cały pakiet.
        drawPuberty();
        var m = model();
        var dateError = m.validDate(parts.date.value, today()) || sampleDateError();
        // Ocena dla dzisiejszego wieku przy innej dacie pobrania (brak daty urodzenia) — dotychczasowa zasada.
        var otherDay = !dateError && parts.date.value !== today() && !dated();
        state.otherDay = otherDay;
        var described = packagePatient();
        var description = described && described.description || null;
        var rows = evaluate();
        markPendingStage(rows);
        var sources = [];
        rows.forEach(function (row, index) {
          var definition = state.rows[index];
          drawCard(row, definition);
          var error = parts.errors[definition.id];
          error.hidden = row.status !== 'invalid';
          error.textContent = row.status === 'invalid' ? row.error : '';
          parts.inputs[definition.id].setAttribute('aria-invalid', row.status === 'invalid' ? 'true' : 'false');
          drawNormRow(row, definition);
          if (row.status === 'ok' && row.view) row.view.sources.forEach(function (label) { if (sources.indexOf(label) === -1) sources.push(label); });
        });
        hoistClinical();
        parts.sources.hidden = !sources.length;
        parts.sources.textContent = sources.length ? 'Źródła norm: ' + sources.join(' · ') : '';

        var missing = !description || description.missing;
        parts.patient.textContent = missing ? 'Brak wieku i płci w danych pacjenta — przyjęto normy dla dorosłych' : description.text;
        parts.patient.classList.toggle('is-missing', !!missing);
        parts.patientBox.classList.toggle('is-pediatric', !missing && !!described && described.patient.life_stage === 'pediatric');

        // PR6: ocena pokwitaniowa dotyczy danych pacjenta z dnia wpisu — przy innej dacie pobrania zapis ją unieważnia.
        var assessedNames = rows.filter(function (row) { return row.status === 'ok' && !!row.assessment; }).map(function (row) { return row.short; });
        var sampleText = !dateError && dated() ? m.describeSample(sample) : null;
        parts.dateNote.hidden = !dateError && !otherDay && !sampleText;
        parts.dateNote.textContent = dateError || (otherDay
          ? OTHER_DAY_NOTE + (assessedNames.length ? ' Ocena pokwitaniowa (' + assessedNames.join(', ') + ')' + OTHER_DAY_PUBERTY : '')
            + (sample.mode === 'no-birth-date' ? NO_BIRTH_NOTE : '') : '');
        if (sampleText) {
          // PR7: wiek, dla którego pakiet ocenia wyniki, stoi w zdaniu wyróżniony.
          parts.dateNote.appendChild(doc.createTextNode(sampleText.before));
          add(parts.dateNote, 'strong', 'lab-pkg-date-age', sampleText.age);
          parts.dateNote.appendChild(doc.createTextNode(sampleText.after));
        }
        parts.dateNote.classList.toggle('is-error', !!dateError);
        parts.dateNote.classList.toggle('is-sample', !!sampleText);
        var askState = stageSample();
        parts.resultsHint.textContent = dated()
          ? 'na żywo, dla wieku' + (askState && ['confirmed', 'entered', 'same-day'].indexOf(askState.status) !== -1 ? ' i stadium' : '')
            + ' w dniu pobrania · ' + m.formatDate(sample.dateISO)
          : 'na żywo, dla danych pacjenta z karty';

        drawUnitsHint();
        drawNormHints();

        var anyOk = rows.some(function (row) { return row.status === 'ok'; });
        var anyInvalid = rows.some(function (row) { return row.status === 'invalid'; });
        var anyNorm = rows.some(function (row) { return row.status === 'ok' && !!row.norm; });
        var anyNormError = rows.some(function (row) { return row.status === 'ok' && !!row.normError; });
        markStep(parts.step1, true, false);
        markStep(parts.step2, anyOk && !anyInvalid, true);
        markStep(parts.stepNorms, anyNorm && !anyNormError, false);
        markStep(parts.step3, anyOk && !dateError, false);
        markStep(parts.step4, anyOk && !missing && !stagePending(), false);
        parts.step4.classList.toggle('is-ask', stagePending());

        drawSave(ctx, rows);
        drawPending(rows);
        drawCopy(rows);
      }
      function resetOwner() {
        visitWaitUntil = 0;
        if (state.pid !== null) clearValues(false);
        state.pid = null;
        state.scope = null;
        visitBinding = null;
        ownerGeneration++;
        state.loadSeq++;
        state.pendingChoice = null;
        if (parts.pendingSlot) parts.pendingSlot.textContent = '';
        state.stageOpen = false;
        state.previous = null;
        state.previousFor = null;
        state.authAsked = null;
      }
      function schedule() {
        if (timer != null) w.clearTimeout(timer);
        // Ukryty pakiet też traci dane natychmiast. Nie czekamy na wejście do zakładki.
        if (state.pid && !sameOwner()) {
          if (state.mode === 'package') refresh();
          else resetOwner();
          return;
        }
        timer = w.setTimeout(refresh, REFRESH_DELAY_MS);
      }
      function edited() {
        state.started = true;
        state.error = '';
        state.done = null;
        refresh();
      }

      // ── Zapis zbiorczy ──
      function fail(message) { var error = new Error(message); error.forUser = true; return error; }
      function waitForVault(timeout) {
        return new Promise(function (resolve) {
          var started = Date.now();
          (function poll() {
            var vault = w.VildaVault;
            if (vault && typeof vault.savePatientNote === 'function') { resolve(vault); return; }
            if (Date.now() - started > timeout) { resolve(null); return; }
            w.setTimeout(poll, 120);
          })();
        });
      }
      // Sejf załadowany i odblokowany: zaraz po otwarciu strony skrypt sejfu już jest, a sesja jeszcze wraca.
      function waitForUnlocked(timeout) {
        return new Promise(function (resolve) {
          var started = Date.now();
          (function poll() {
            var vault = w.VildaVault, unlocked;
            try { unlocked = !!vault && typeof vault.isUnlocked === 'function' && vault.isUnlocked(); } catch (_) { unlocked = false; }
            if (unlocked) { resolve(vault); return; }
            if (Date.now() - started > timeout) { resolve(null); return; }
            w.setTimeout(poll, 120);
          })();
        });
      }
      function toast(message) {
        try {
          var node = byId('labToast');
          if (!node) return;
          node.textContent = message;
          node.classList.add('is-visible');
          w.setTimeout(function () { node.classList.remove('is-visible'); }, 2400);
        } catch (_) { /* komunikat pomocniczy */ }
      }
      function save() {
        if (state.busy) return;
        var m = model(), ctx = context();
        if (ctx.gate || !sameOwner() || !visitCurrent()) { refresh(); return; }
        var generation = ownerGeneration;
        function current() {
          return generation === ownerGeneration && ctx.pid === state.pid && ctx.scope === state.scope && sameOwner();
        }
        // PR7: ocena policzona dla dnia pobrania zapisuje się jako aktualna dla tego dnia.
        var sample = syncSample();
        drawPuberty();
        var rows = evaluate();
        var origin = visitBinding;
        var plan = m.planSave({
          rows: rows, patientId: ctx.pid, dateISO: parts.date.value, todayISO: today(), comment: parts.comment.value,
          linkedAgeMonths: m.linkedAgeMonths(ctx.sessionPatient), snapshot: snapshot(), assessmentSnapshot: assessmentSnapshot(),
          assessedForISO: sample.mode === 'dated' ? sample.dateISO : today(), dateError: sampleDateError()
        });
        state.done = null;
        if (!plan.ok) { state.error = plan.error; refresh(); return; }
        state.error = '';
        var choice = state.pendingChoice;
        var confirmed = w.VildaLabPendingResult?.captureChoice?.(choice);
        setBusy(true);
        refresh();
        try { if (w.VildaSession && typeof w.VildaSession.ensureAuthLoaded === 'function') w.VildaSession.ensureAuthLoaded(); } catch (_) { /* zapis sprawdzi sejf */ }
        var saved = [], usedVault = null;
        waitForVault(VAULT_WAIT_MS).then(function (vault) {
          if (!current()) return;
          if (!vault) throw fail('Moduł danych nie załadował się — odśwież stronę.');
          usedVault = vault;
          if (typeof vault.isUnlocked !== 'function' || !vault.isUnlocked()) throw fail('Zaloguj się, aby zapisać wyniki w karcie pacjenta.');
          return Promise.resolve().then(function () { return vault.getPatient(ctx.pid); }).catch(function () { return null; }).then(function (patient) {
            if (!patient) throw fail('Nie znalazłem pacjenta w bazie — wczytaj go ponownie z Bazy pacjentów.');
            if (!current()) throw fail('W trakcie zapisu zmienił się pacjent — sprawdź wyniki i zapisz ponownie.');
            return plan.notes.reduce(function (chain, note, index) {
              return chain.then(function () {
                if (!current()) throw fail('Kontekst wizyty się zmienił.');
                if (origin) return origin.save(vault, note);
                return vault.savePatientNote(note);
              }).then(function () { saved.push(plan.rows[index]); });
            }, Promise.resolve());
          });
        }).then(function () {
          // Wszystkie wyniki zapisane: dopiero teraz zamyka się oczekujący wynik (przy błędzie zapisu zostaje).
          if (!current()) return;
          if (choice === state.pendingChoice) return closePending(usedVault, confirmed);
        }).then(function () {
          if (!current()) return;
          var units = {};
          saved.forEach(function (row) { units[row.analyteId] = row.unit; });
          m.rememberUnits(w.VildaPersistence || null, units);
          var names = saved.map(function (row) { return row.short; }).join(', ');
          var count = saved.length;
          var date = m.formatDate(parts.date.value);
          // Tekst zapisanego zestawu zostaje do skopiowania po wyczyszczeniu formularza.
          var copy = m.buildCopyText({ rows: saved, dateISO: parts.date.value, todayISO: today(), dateError: sampleDateError() });
          clearValues(true);
          state.done = {
            title: 'Zapisano ' + count + ' ' + m.plural(count, ['wynik', 'wyniki', 'wyników']) + ' w karcie pacjenta',
            text: names + ' · pobranie ' + date,
            copy: copy.ok ? { text: copy.text, names: copy.names } : null
          };
          applyUnits();
          loadPrevious();
          toast('✓ Zapisano w karcie: ' + names);
        }, function (error) {
          if (!current()) return;
          // Zapisane wiersze znikają z formularza, żeby ponowny zapis ich nie zdublował.
          saved.forEach(function (row) { parts.inputs[row.analyteId].value = ''; });
          var reason = error && error.forUser ? error.message : 'Nie udało się zapisać: ' + (error && error.message ? error.message : error);
          state.error = saved.length
            ? 'Zapisano: ' + saved.map(function (row) { return row.short; }).join(', ') + '. Pozostałe wyniki nie zostały zapisane. ' + reason
            : reason;
        }).then(function () {
          setBusy(false);
          refresh();
        });
      }

      // ── Wyjścia z karty: logowanie, lista pacjentów, zakładka „Badania” ──
      function gateAction() {
        var host = chromeWindow();
        if (state.gate === 'visit-unavailable') {
          visitWaitUntil = 0;
          w.VildaSession?.ensureAuthLoaded?.();
          refresh();
          return;
        }
        if (state.gate === 'locked') {
          // Jak przycisk konta w pasku aplikacji: stos konta ładuje most sesji, ekran logowania otwiera VildaAuthUI.
          if (loggedIn()) { refresh(); return; }
          var session = host.VildaSession;
          var ready = session && typeof session.ensureAuthLoaded === 'function' ? session.ensureAuthLoaded() : null;
          Promise.resolve(ready).then(function () {
            var ui = host.VildaAuthUI;
            if (!ui) return;
            if (typeof ui.isGuestMode === 'function' && ui.isGuestMode() && typeof ui.exitGuestMode === 'function') { ui.exitGuestMode(); return; }
            if (typeof ui.showStartupScreen === 'function') ui.showStartupScreen();
          }).catch(function () { /* ekran logowania niedostępny */ });
          return;
        }
        if (state.gate === 'empty') { openCreator(state.pkg); return; }
        if (state.gate === 'no-patient') {
          // Ta sama droga co pozycja „Baza pacjentów” w menu aplikacji (w powłoce otwiera listę na stronie Start).
          var entry;
          try { entry = host.document.getElementById('patientsListBtnSidebar'); } catch (_) { entry = null; }
          if (entry && typeof entry.click === 'function') entry.click();
        }
      }
      function openCard() {
        var pid = patientId();
        if (!pid || pid !== state.pid) { refresh(); return; }
        var shell = null;
        try { if (w.VildaShell && typeof w.VildaShell.openPatientCardInStart === 'function') shell = w.VildaShell; } catch (_) { shell = null; }
        try {
          if (!shell && w.parent && w.parent !== w && w.parent.VildaShell && typeof w.parent.VildaShell.openPatientCardInStart === 'function') shell = w.parent.VildaShell;
        } catch (_) { shell = null; }
        if (shell) { shell.openPatientCardInStart(pid, { activeTab: 'lab' }); return; }
        var session = w.VildaSession;
        var ready = session && typeof session.ensureAuthLoaded === 'function' ? session.ensureAuthLoaded() : null;
        Promise.resolve(ready).then(function () {
          var ui = w.VildaAuthUI;
          if (ui && typeof ui.showPatientCard === 'function') ui.showPatientCard(pid, null, null, { activeTab: 'lab' });
        }).catch(function () { /* karta niedostępna */ });
      }

      // ── Kreator własnego pakietu (LAB-PAKIETY PR4, makieta zaakceptowana 2026-11-13) ──
      // Otwiera się w zakładce pakietu zamiast formularza; nie wymaga pacjenta. Zapis idzie na konto.
      function buildCreator() {
        if (state.creatorBuilt) return;
        state.creatorBuilt = true;
        var m = model();
        var host = parts.creator = add(card, 'div', 'lab-pkg-creator');
        host.id = 'labPkgCreator';
        host.hidden = true;
        // P-WYLOGUJ-PYTANIE: skład pakietu zmieniają też przyciski, więc liczy się szkic, a nie pola.
        host.vildaUnsaved = function () {
          return !!state.draft && (state.draft.name !== state.draft.original || state.draft.analytes.join() !== state.draft.opened);
        };
        var head = add(host, 'div', 'lab-pkg-creator-head');
        parts.creatorTitle = add(head, 'h2', 'lab-pkg-creator-title');
        parts.creatorTitle.id = 'labPkgCreatorTitle';
        add(head, 'p', 'lab-pkg-hint', 'Pakiety są zapisane na Twoim koncie — widzisz je na każdym urządzeniu.');

        var body = add(host, 'div', 'lab-pkg-creator-body');
        var main = add(body, 'div', 'lab-pkg-creator-main');

        var nameField = add(main, 'div', 'lab-pkg-field lab-pkg-creator-field');
        var nameLabel = add(nameField, 'label', 'lab-pkg-field-label', 'Nazwa pakietu');
        parts.creatorName = add(nameField, 'input', 'lab-pkg-creator-name');
        parts.creatorName.type = 'text';
        parts.creatorName.id = 'labPkgCreatorName';
        parts.creatorName.maxLength = m.LIMITS.name;
        parts.creatorName.setAttribute('autocomplete', 'off');
        parts.creatorName.setAttribute('aria-describedby', 'labPkgCreatorNameError');
        nameLabel.setAttribute('for', parts.creatorName.id);
        add(nameField, 'p', 'lab-pkg-hint', 'Do ' + m.LIMITS.name + ' znaków. Nazwa pojawi się na liście pakietów obok „Tarczyca”.');
        parts.creatorNameError = add(nameField, 'p', 'lab-pkg-creator-error');
        parts.creatorNameError.id = 'labPkgCreatorNameError';
        parts.creatorNameError.setAttribute('role', 'alert');
        parts.creatorNameError.hidden = true;
        parts.creatorName.addEventListener('input', function () {
          if (!state.draft) return;
          state.draft.name = parts.creatorName.value;
          state.draft.error = '';
          refresh();
        });
        parts.creatorName.addEventListener('blur', function () {
          if (!state.draft || state.draft.touched.name) return;
          state.draft.touched.name = true;
          refresh();
        });

        var picked = add(main, 'div', 'lab-pkg-creator-picked');
        var pickedHead = add(picked, 'div', 'lab-pkg-creator-picked-head');
        var pickedTitle = add(pickedHead, 'div', 'lab-step-label', 'Badania w pakiecie');
        add(pickedTitle, 'span', 'lab-step-label-opt', '— w tej kolejności będą w formularzu');
        parts.creatorCount = add(pickedHead, 'span', 'lab-pkg-creator-count');
        parts.creatorCount.id = 'labPkgCreatorCount';
        parts.creatorList = add(picked, 'ol', 'lab-pkg-creator-list');
        parts.creatorList.id = 'labPkgCreatorList';
        parts.creatorEmpty = add(picked, 'p', 'lab-pkg-hint lab-pkg-creator-empty', 'Zaznacz badania na liście „Dodaj badania”.');
        parts.creatorLimit = add(picked, 'p', 'lab-pkg-hint lab-pkg-creator-limit', 'Pakiet może mieć najwyżej ' + m.LIMITS.analytes + ' badań — usuń któreś, żeby dodać inne.');
        parts.creatorLimit.id = 'labPkgCreatorLimit';
        parts.creatorLimit.setAttribute('role', 'status');
        parts.creatorLimit.hidden = true;
        parts.creatorListError = add(picked, 'p', 'lab-pkg-creator-error');
        parts.creatorListError.id = 'labPkgCreatorListError';
        parts.creatorListError.setAttribute('role', 'alert');
        parts.creatorListError.hidden = true;
        parts.creatorOwnNote = add(picked, 'p', 'lab-pkg-creator-own-note');
        parts.creatorOwnNote.id = 'labPkgCreatorOwnNote';
        parts.creatorOwnNote.hidden = true;

        parts.creatorEditNote = add(main, 'p', 'lab-pkg-hint lab-pkg-creator-edit-note',
          'Zmiana nazwy lub składu dotyczy następnych wpisów. Wyniki zapisane wcześniej zostają w karcie pacjenta bez zmian.');
        parts.creatorEditNote.hidden = true;

        var actions = add(main, 'div', 'lab-pkg-creator-actions');
        parts.creatorSave = button(actions, 'lab-pkg-btn lab-pkg-btn-primary', 'Zapisz pakiet', saveDraft);
        parts.creatorSave.id = 'labPkgCreatorSave';
        parts.creatorCancel = button(actions, 'lab-pkg-btn lab-pkg-btn-ghost', 'Anuluj', function () { closeCreator(true); refresh(); });
        parts.creatorCancel.id = 'labPkgCreatorCancel';
        parts.creatorDelete = button(actions, 'lab-pkg-btn lab-pkg-btn-danger-ghost', 'Usuń pakiet', function () {
          if (!state.draft || state.saving) return;
          state.draft.confirm = true;
          refresh();
          try { parts.creatorDeleteCancel.focus(); } catch (_) { /* fokus pomocniczy */ }
        });
        parts.creatorDelete.id = 'labPkgCreatorDelete';
        parts.creatorHint = add(main, 'p', 'lab-pkg-hint lab-pkg-creator-hint');
        parts.creatorHint.id = 'labPkgCreatorHint';
        parts.creatorHint.hidden = true;
        parts.creatorError = add(main, 'p', 'lab-pkg-error');
        parts.creatorError.id = 'labPkgCreatorError';
        parts.creatorError.setAttribute('role', 'alert');
        parts.creatorError.hidden = true;

        parts.creatorConfirm = add(main, 'div', 'lab-pkg-creator-confirm');
        parts.creatorConfirm.id = 'labPkgCreatorConfirm';
        parts.creatorConfirm.setAttribute('role', 'group');
        parts.creatorConfirm.setAttribute('aria-labelledby', 'labPkgCreatorConfirmTitle');
        parts.creatorConfirm.hidden = true;
        parts.creatorConfirmTitle = add(parts.creatorConfirm, 'strong', 'lab-pkg-creator-confirm-title');
        parts.creatorConfirmTitle.id = 'labPkgCreatorConfirmTitle';
        add(parts.creatorConfirm, 'p', 'lab-pkg-creator-confirm-text', 'Pakiet zniknie z listy na wszystkich Twoich urządzeniach. Zapisane wyniki badań nie są usuwane.');
        var confirmActions = add(parts.creatorConfirm, 'div', 'lab-pkg-creator-actions');
        parts.creatorDeleteConfirm = button(confirmActions, 'lab-pkg-btn lab-pkg-btn-danger', 'Usuń pakiet', deleteDraft);
        parts.creatorDeleteConfirm.id = 'labPkgCreatorDeleteConfirm';
        parts.creatorDeleteCancel = button(confirmActions, 'lab-pkg-btn lab-pkg-btn-ghost', 'Zostaw', function () {
          if (!state.draft) return;
          state.draft.confirm = false;
          refresh();
          try { parts.creatorDelete.focus(); } catch (_) { /* fokus pomocniczy */ }
        });
        parts.creatorDeleteCancel.id = 'labPkgCreatorDeleteCancel';

        // Katalog: badania przelicznika w jego grupach; zaznaczenie dodaje badanie na koniec pakietu.
        var catalogBox = add(body, 'div', 'lab-pkg-creator-catalog');
        var catalogHead = add(catalogBox, 'div', 'lab-pkg-creator-picked-head');
        add(catalogHead, 'div', 'lab-step-label', 'Dodaj badania');
        var groups = m.catalog(w.LabUnitsData || null, ownKind);
        var total = groups.reduce(function (sum, group) { return sum + group.items.length; }, 0);
        add(catalogHead, 'span', 'lab-pkg-creator-count', total + ' ' + m.plural(total, ['badanie', 'badania', 'badań']) + ' z „Jednostek lab.”');
        parts.creatorSearch = add(catalogBox, 'input', 'lab-pkg-creator-search');
        parts.creatorSearch.type = 'search';
        parts.creatorSearch.id = 'labPkgCreatorSearch';
        parts.creatorSearch.setAttribute('aria-label', 'Szukaj badania');
        parts.creatorSearch.setAttribute('placeholder', 'Szukaj badania, np. LH, testosteron…');
        parts.creatorSearch.setAttribute('autocomplete', 'off');
        parts.creatorSearch.addEventListener('input', function () {
          if (!m.searchKey(parts.creatorSearch.value)) openGroups();
          filterCatalog();
        });
        var groupsHost = add(catalogBox, 'div', 'lab-pkg-creator-groups');
        groupsHost.id = 'labPkgCreatorGroups';
        parts.creatorOptions = {};
        parts.creatorGroups = [];
        var marks = {};
        groups.forEach(function (group) {
          var box = add(groupsHost, 'details', 'lab-pkg-creator-group');
          var summary = add(box, 'summary', 'lab-pkg-creator-group-title');
          add(summary, 'span', 'lab-pkg-creator-group-name', group.label);
          add(summary, 'span', 'lab-pkg-creator-group-count', '· ' + group.items.length);
          var list = add(box, 'div', 'lab-pkg-creator-group-items');
          var entry = { box: box, items: [] };
          group.items.forEach(function (item) {
            var label = add(list, 'label', 'lab-pkg-creator-option');
            var check = add(label, 'input', 'lab-pkg-creator-check');
            check.type = 'checkbox';
            check.value = item.id;
            check.id = 'labPkgCreatorOpt-' + item.id;
            var caption = add(label, 'span', 'lab-pkg-creator-option-text', item.label);
            if (item.own && OWN_KINDS[item.own]) {
              add(caption, 'span', 'lab-pkg-creator-mark', ' · ' + OWN_KINDS[item.own].mark);
              marks[item.own] = true;
            }
            check.addEventListener('change', function () { toggleAnalyte(item.id, check.checked); });
            parts.creatorOptions[item.id] = { check: check, label: label, item: item, key: m.searchKey(item.label + ' ' + item.id) };
            entry.items.push(item.id);
          });
          parts.creatorGroups.push(entry);
        });
        parts.creatorNoMatch = add(catalogBox, 'p', 'lab-pkg-hint lab-pkg-creator-nomatch', 'Nie ma badania o takiej nazwie.');
        parts.creatorNoMatch.setAttribute('role', 'status');
        parts.creatorNoMatch.hidden = true;
        var legend = add(catalogBox, 'p', 'lab-pkg-hint lab-pkg-creator-legend');
        if (marks.puberty) {
          add(legend, 'strong', '', OWN_KINDS.puberty.mark);
          legend.appendChild(doc.createTextNode(' — ocena według wieku i stadium pokwitania, jak w pojedynczym badaniu. '));
        }
        if (marks.single) {
          add(legend, 'strong', '', OWN_KINDS.single.mark);
          legend.appendChild(doc.createTextNode(' — pełna ocena tylko w pojedynczym badaniu. '));
        }
        legend.appendChild(doc.createTextNode((marks.puberty || marks.single ? 'Pozostałe badania pakiet' : 'Badania pakiet')
          + ' ocenia normą dla wieku, płci i stadium z karty pacjenta.'));
      }

      // Otwarte są grupy z zaznaczonymi badaniami; przy pustym pakiecie — pierwsza.
      function openGroups() {
        var draft = state.draft, any = false;
        parts.creatorGroups.forEach(function (group) {
          var selected = !!draft && group.items.some(function (id) { return draft.analytes.indexOf(id) !== -1; });
          group.box.open = selected;
          any = any || selected;
        });
        if (!any && parts.creatorGroups[0]) parts.creatorGroups[0].box.open = true;
      }
      function filterCatalog() {
        var query = model().searchKey(parts.creatorSearch.value), any = false;
        parts.creatorGroups.forEach(function (group) {
          var visible = 0;
          group.items.forEach(function (id) {
            var option = parts.creatorOptions[id];
            var match = !query || option.key.indexOf(query) !== -1;
            option.label.hidden = !match;
            if (match) visible++;
          });
          group.box.hidden = !visible;
          if (query && visible) group.box.open = true;
          any = any || visible > 0;
        });
        parts.creatorNoMatch.hidden = any;
      }

      // pkg: własny pakiet do edycji; bez niego — nowy pakiet.
      function openCreator(pkg) {
        var m = model();
        if (state.busy || state.saving || !m || !state.custom || legacyBlocked() || pausedPackage()) return;
        var editing = !!pkg && !pkg.builtin;
        if (!editing && state.custom.packages.length >= m.LIMITS.packages) {
          state.pickerNote = 'Możesz mieć najwyżej ' + m.LIMITS.packages + ' własnych pakietów. Usuń któryś, żeby dodać nowy.';
          refresh();
          return;
        }
        state.pickerNote = '';
        buildCreator();
        state.view = 'creator';
        state.draft = {
          id: editing ? pkg.id : null, original: editing ? pkg.label : '', name: editing ? pkg.label : '',
          // Do kreatora trafiają badania, które zna przelicznik — w kolejności pakietu.
          analytes: editing ? pkg.analytes.filter(function (id) { return !!parts.creatorOptions[id]; }) : [],
          touched: {}, confirm: false, error: ''
        };
        state.draft.opened = state.draft.analytes.join();
        parts.creatorName.value = state.draft.name;
        parts.creatorListSig = null;
        parts.creatorSearch.value = '';
        openGroups();
        filterCatalog();
        refresh();
        try { parts.creatorName.focus(); } catch (_) { /* fokus pomocniczy */ }
      }
      function closeCreator(focus) {
        state.view = 'form';
        state.draft = null;
        state.saving = false;
        if (focus) w.setTimeout(function () { try { parts.select.focus(); } catch (_) { /* fokus pomocniczy */ } }, 0);
      }
      function creatorCheck() {
        var draft = state.draft;
        return model().validatePackage({ name: draft.name, analytes: draft.analytes, id: draft.id, custom: state.custom, data: DATA, converter: converter() });
      }
      function toggleAnalyte(id, on) {
        var draft = state.draft;
        if (!draft || state.saving) { refresh(); return; }
        var at = draft.analytes.indexOf(id);
        if (on && at === -1 && draft.analytes.length < model().LIMITS.analytes) draft.analytes.push(id);
        if (!on && at !== -1) draft.analytes.splice(at, 1);
        draft.touched.analytes = true;
        draft.error = '';
        refresh();
      }
      function moveAnalyte(id, direction) {
        var draft = state.draft;
        if (!draft || state.saving) return;
        var at = draft.analytes.indexOf(id), target = at + direction;
        if (at === -1 || target < 0 || target >= draft.analytes.length) return;
        draft.analytes.splice(target, 0, draft.analytes.splice(at, 1)[0]);
        draft.error = '';
        refresh();
        // Lista powstaje od nowa: fokus wraca na przycisk przesuniętego badania (albo sąsiedni, gdy ten jest już nieczynny).
        try {
          var line = parts.creatorList.querySelector('[data-analyte="' + id + '"]');
          var buttons = line ? line.querySelectorAll('button') : [];
          var wanted = buttons[direction < 0 ? 0 : 1], other = buttons[direction < 0 ? 1 : 0];
          (wanted && !wanted.disabled ? wanted : other).focus();
        } catch (_) { /* fokus pomocniczy */ }
      }
      function drawCreator(paused) {
        var m = model(), draft = state.draft;
        if (!draft) return;
        var check = creatorCheck();
        parts.creatorTitle.textContent = draft.id ? 'Edytuj pakiet: ' + draft.original : 'Nowy pakiet';
        // „Podaj nazwę” dopiero po wyjściu z pola albo próbie zapisu; powtórzona nazwa — od razu.
        var nameError = check.errors.name && (draft.touched.name || m.searchKey(draft.name)) ? check.errors.name : '';
        parts.creatorNameError.hidden = !nameError;
        parts.creatorNameError.textContent = nameError;
        parts.creatorName.setAttribute('aria-invalid', nameError ? 'true' : 'false');
        parts.creatorName.disabled = state.saving;

        // Lista powstaje od nowa tylko po zmianie składu albo kolejności: przebudowa przy każdym odświeżeniu
        // (np. po wyjściu z pola nazwy) zabierałaby przycisk spod kliknięcia.
        var listSignature = draft.analytes.join(',');
        var rebuild = listSignature !== parts.creatorListSig;
        parts.creatorListSig = listSignature;
        if (rebuild) parts.creatorList.textContent = '';
        var own = [], assessedOwn = [];
        draft.analytes.forEach(function (id, index) {
          var option = parts.creatorOptions[id];
          if (!option) return;
          var item = option.item;
          if (item.own === 'puberty') assessedOwn.push(item.short);
          else if (item.own) own.push(item.short);
          if (!rebuild) return;
          var line = add(parts.creatorList, 'li', 'lab-pkg-creator-item');
          line.setAttribute('data-analyte', id);
          add(line, 'span', 'lab-pkg-creator-item-num', (index + 1) + '.');
          var caption = add(line, 'div', 'lab-pkg-creator-item-text');
          add(caption, 'span', 'lab-pkg-creator-item-name', item.label);
          add(caption, 'span', 'lab-pkg-creator-item-kind' + (item.own && item.own !== 'puberty' ? ' is-own' : ''), item.own && OWN_KINDS[item.own] ? OWN_KINDS[item.own].badge : 'ocena w pakiecie');
          var actions = add(line, 'div', 'lab-pkg-creator-item-actions');
          var up = button(actions, 'lab-pkg-icon-btn', '↑', function () { moveAnalyte(id, -1); });
          up.setAttribute('aria-label', 'Przesuń ' + item.short + ' w górę');
          var down = button(actions, 'lab-pkg-icon-btn', '↓', function () { moveAnalyte(id, 1); });
          down.setAttribute('aria-label', 'Przesuń ' + item.short + ' w dół');
          var remove = button(actions, 'lab-pkg-icon-btn', '×', function () { toggleAnalyte(id, false); });
          remove.setAttribute('aria-label', 'Usuń ' + item.short + ' z pakietu');
        });
        // Pierwsze badanie nie idzie wyżej, ostatnie — niżej; w trakcie zapisu lista jest nieczynna.
        Array.prototype.forEach.call(parts.creatorList.children, function (line, index, lines) {
          var buttons = line.querySelectorAll('button');
          buttons[0].disabled = state.saving || index === 0;
          buttons[1].disabled = state.saving || index === lines.length - 1;
          buttons[2].disabled = state.saving;
        });
        var count = draft.analytes.length, full = count >= m.LIMITS.analytes;
        parts.creatorCount.textContent = count + ' z ' + m.LIMITS.analytes;
        parts.creatorEmpty.hidden = count > 0;
        parts.creatorLimit.hidden = !full;
        var listError = check.errors.analytes && draft.touched.analytes ? check.errors.analytes : '';
        parts.creatorListError.hidden = !listError;
        parts.creatorListError.textContent = listError;
        // PR6: LH, FSH, inhibina B i testosteron całkowity mają ocenę w pakiecie; bez oceny zostaje AMH.
        var ownNotes = [];
        if (assessedOwn.length) ownNotes.push(assessedOwn.join(', ') + ' — pakiet ocenia jak pojedyncze badanie: według wieku i stadium pokwitania z karty pacjenta.');
        if (own.length) ownNotes.push(own.join(', ') + ' — w pakiecie bez oceny aplikacji. Zapiszesz wartość i, jeśli chcesz, normę z wydruku; pełną ocenę otworzysz jednym kliknięciem w pojedynczym badaniu.');
        parts.creatorOwnNote.hidden = !ownNotes.length;
        parts.creatorOwnNote.textContent = ownNotes.join(' ');
        Object.keys(parts.creatorOptions).forEach(function (id) {
          var option = parts.creatorOptions[id], checked = draft.analytes.indexOf(id) !== -1;
          option.check.checked = checked;
          option.check.disabled = state.saving || (!checked && full);
        });

        parts.creatorEditNote.hidden = !draft.id;
        parts.creatorSave.textContent = state.saving ? 'Zapisuję…' : draft.id ? 'Zapisz zmiany' : 'Zapisz pakiet';
        parts.creatorSave.disabled = state.saving || paused || !check.ok;
        parts.creatorCancel.disabled = state.saving;
        parts.creatorDelete.hidden = !draft.id || draft.confirm;
        parts.creatorDelete.disabled = state.saving || paused;
        // Czego brakuje do zapisu — bez powtarzania komunikatów widocznych już przy polach.
        var missing = [nameError ? '' : check.errors.name, listError ? '' : check.errors.analytes, check.errors.limit].filter(Boolean);
        parts.creatorHint.hidden = !missing.length;
        parts.creatorHint.textContent = missing.join(' ');
        parts.creatorError.hidden = !draft.error;
        parts.creatorError.textContent = draft.error;
        parts.creatorConfirm.hidden = !draft.confirm;
        parts.creatorConfirmTitle.textContent = 'Usunąć pakiet „' + draft.original + '”?';
        parts.creatorDeleteConfirm.disabled = state.saving || paused;
        parts.creatorDeleteCancel.disabled = state.saving;
      }
      /* Zapis listy własnych pakietów na koncie. Preferencja trafia do konta przez sejf, więc najpierw musi być
       * załadowany i odblokowany stos konta (jak przy zapisie wyników); bez niego nic się nie zapisuje. */
      function persistCustom(custom) {
        try { if (w.VildaSession && typeof w.VildaSession.ensureAuthLoaded === 'function') w.VildaSession.ensureAuthLoaded(); } catch (_) { /* zapis sprawdzi sejf */ }
        return waitForUnlocked(VAULT_WAIT_MS).then(function (vault) {
          // Bez rozstrzygniętej starej kopii zapis nadpisałby listę konta pakietami z ekranu.
          return !!vault && loggedIn() && !legacyBlocked() && !pausedPackage() && model().writeCustom(persistence(), custom) === true;
        }).catch(function () { return false; });
      }
      function saveDraft() {
        var m = model(), draft = state.draft;
        if (!draft || state.saving || pausedPackage()) return;
        draft.touched = { name: true, analytes: true };
        var result = m.savePackage({ name: draft.name, analytes: draft.analytes, id: draft.id, custom: state.custom, data: DATA, converter: converter() });
        if (!result.ok) { refresh(); return; }
        var name = result.custom.packages.filter(function (pkg) { return pkg.id === result.id; })[0].name;
        state.saving = true;
        draft.error = '';
        refresh();
        persistCustom(result.custom).then(function (written) {
          if (state.draft !== draft) return;
          state.saving = false;
          if (!written) {
            draft.error = 'Nie udało się zapisać pakietu na koncie — sprawdź, czy jesteś zalogowany, i spróbuj ponownie.';
            refresh();
            return;
          }
          closeCreator(true);
          state.picked = true;
          loadPackages();
          selectPackage(result.id);
          m.rememberPackage(persistence(), result.id);
          refresh();
          toast('✓ Zapisano pakiet: ' + name);
        });
      }
      function deleteDraft() {
        var m = model(), draft = state.draft;
        if (!draft || !draft.id || state.saving || pausedPackage()) return;
        var name = draft.original;
        state.saving = true;
        draft.error = '';
        refresh();
        persistCustom(m.removePackage(state.custom, draft.id)).then(function (written) {
          if (state.draft !== draft) return;
          state.saving = false;
          if (!written) {
            draft.confirm = false;
            draft.error = 'Nie udało się usunąć pakietu z konta — sprawdź, czy jesteś zalogowany, i spróbuj ponownie.';
            refresh();
            return;
          }
          closeCreator(true);
          state.picked = true;
          loadPackages();
          selectPackage(state.packages[0] ? state.packages[0].id : null);
          if (state.pkg) m.rememberPackage(persistence(), state.pkg.id);
          refresh();
          toast('Usunięto pakiet: ' + name);
        });
      }

      // ── Tryb pracy i adres ──
      function paintMode() {
        var on = state.mode === 'package';
        grid.classList.toggle('is-package', on);
        card.hidden = !on;
        // Zakładki (role="tab"): wybrana jest w kolejności tabulacji, drugą osiągają strzałki.
        [[singleBtn, !on], [packageBtn, on]].forEach(function (tab) {
          tab[0].setAttribute('aria-selected', tab[1] ? 'true' : 'false');
          tab[0].setAttribute('tabindex', tab[1] ? '0' : '-1');
        });
        packageBtn.classList.toggle('is-locked', !loggedIn());
      }
      // Klawiatura zakładek: strzałki przełączają, Home/End — pierwsza i ostatnia; fokus zostaje na zakładce.
      function tabKey(event) {
        if (state.busy) return;
        var key = event && event.key, mode;
        if (key === 'ArrowLeft' || key === 'ArrowRight') mode = state.mode === 'package' ? 'single' : 'package';
        else if (key === 'Home') mode = 'single';
        else if (key === 'End') mode = 'package';
        else return;
        event.preventDefault();
        setMode(mode);
        try { (mode === 'package' ? packageBtn : singleBtn).focus(); } catch (_) { /* fokus pomocniczy */ }
      }
      function setMode(mode, focus) {
        if (state.busy) return;
        var entering = mode === 'package' && state.mode !== 'package';
        state.mode = mode === 'package' ? 'package' : 'single';
        // Wejście w pakiet czyta wyniki pacjenta od nowa — w trybie pojedynczym mógł dojść przypięty wynik.
        // Także ukryty pakiet pozostaje powiązany z wersją z chwili wpisu.
        // Zmiana osoby lub wizyty czyści pola w resetOwner(). Korekta tej
        // samej wizyty zostawia je w formularzu do sprawdzenia.
        if (entering) state.previousFor = null;
        refresh();
        if (focus && state.mode === 'package' && !state.gate && state.view !== 'creator' && state.rows.length) {
          try { parts.inputs[state.rows[0].id].focus(); } catch (_) { /* fokus pomocniczy */ }
        }
      }
      // ?pakiet=<slug> otwiera pakiet (np. ze skrótu w zakładce „Badania”; własny pakiet — po identyfikatorze);
      // ?tryb=pakiet otwiera zakładkę „Pakiet badań” z pakietem wybranym ostatnio (pokwitowanie Szybkiej
      // ścieżki, decyzja właściciela 2026-12-01); ?badanie=<id> wraca do pojedynczego badania.
      function applyDeepLink(target) {
        if (state.busy) return;
        var m = model(), wanted, single, packageTab;
        try {
          var search = new URLSearchParams(target.search || '');
          var hash = new URLSearchParams(String(target.hash || '').replace(/^#/, ''));
          wanted = search.get('pakiet') || hash.get('pakiet');
          single = search.get('badanie') || hash.get('badanie');
          packageTab = (search.get('tryb') || hash.get('tryb')) === 'pakiet';
        } catch (_) { wanted = null; single = null; packageTab = false; }
        if ((wanted || packageTab && !single) && pausedPackage()) { setMode('package'); return; }
        if (wanted && m) {
          if (pane && state.started && sameOwner()) {
            setMode('package');
            if (reviewRequired()) return;
            if (wanted !== state.pkg?.id && packagePending()) {
              toast('Pozostawiono otwarty pakiet z niezapisanymi wynikami.');
              return;
            }
          }
          loadPackages();
          var pkg = m.findPackage(state.packages, wanted);
          if (pkg) {
            if (state.view === 'creator') closeCreator();
            state.picked = true;
            selectPackage(pkg.id);
            setMode('package', true);
            return;
          }
        }
        if (packageTab && !single) {
          if (state.view === 'creator') closeCreator();
          setMode('package', true);
          return;
        }
        if (single && state.mode === 'package') setMode('single');
      }

      function bind() {
        grid = doc.querySelector('.lab-grid');
        card = byId('labPackageCard');
        singleBtn = byId('labModeSingle');
        packageBtn = byId('labModePackage');
        if (!grid || !card || !singleBtn || !packageBtn) return;
        if (model()) {
          loadPackages();
          selectPackage(preferredPackage());
        }
        singleBtn.addEventListener('click', function () { setMode('single'); });
        packageBtn.addEventListener('click', function () { setMode('package', true); });
        if (pane) {
          doc.addEventListener('vilda:auth-boot-settled', refresh);
          doc.addEventListener('vilda:lab-visit-changed', schedule);
          // Niezapisane wyniki są tylko w pamięci, także w ukrytej ramce.
          // Przerwanie odświeżenia nie zmienia uprawnień ani pól.
          w.addEventListener('beforeunload', function (event) {
            if (!patientId() || !loggedIn() || !clearReady) return;
            if (!state.busy && !packagePending() && w.VildaLabPinResult?.readClearState?.() === 'ready') return;
            event.preventDefault();
            event.returnValue = '';
          });
          // Powrót z menu może pokazać zachowaną ramkę bez nowego adresu.
          var visibility = new w.MutationObserver(function () {
            if (!pane.hidden && state.mode === 'package') refresh();
          });
          visibility.observe(pane, {attributes: true, attributeFilter: ['hidden']});
          w.addEventListener('pagehide', function (event) { if (!event.persisted) visibility.disconnect(); });
        }
        ['vilda:session-changed', 'vilda:auth-loaded', 'vilda:growth-mode-changed',
          'vilda:patient-loaded', 'vilda:patient-context-changed', 'vilda:zrodlo-pacjenta-zmienione', 'vilda:lab-pending-result-changed'].forEach(function (type) {
          doc.addEventListener(type, schedule);
        });
        w.addEventListener('vilda:user-state-cleared', function () { resetOwner(); schedule(); });
        w.addEventListener('storage', schedule);
        w.addEventListener('focus', schedule);
        w.addEventListener('vilda:shell-navigate-target', function (event) {
          var href = event && event.detail && event.detail.href;
          if (typeof href !== 'string') return;
          try {
            var target = new URL(href, w.location.href);
            if (target.origin === w.location.origin && target.pathname === w.location.pathname) applyDeepLink(target);
          } catch (_) { /* adres spoza strony */ }
        });
        var bar = byId('labModeBar');
        if (bar) {
          bar.addEventListener('keydown', tabKey);
          bar.hidden = false;
        }
        paintMode();
        applyDeepLink(w.location);
        // Jak wiersz przypięcia: druga próba po załadowaniu stosu konta przez most sesji.
        w.setTimeout(schedule, 1200);
        clearReady = true;
      }

      w.VildaLabClearState = Object.freeze({ read: readLabClearState,
        isSaving: function () { return !!(state.busy || w.VildaLabPinResult?.isSaving?.()); }
      });
      return { bind: bind, refresh: refresh, setMode: setMode, state: function () { return state; } };
    }

    var instance = null;
    return Object.freeze({
      version: '1.10.0',
      start: function () {
        if (instance || !win || !win.document) return instance;
        instance = create(win);
        var doc = win.document;
        if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', instance.bind);
        else instance.bind();
        return instance;
      },
      // Tylko do testów: natychmiastowy przebieg bez opóźnienia.
      refresh: function () { if (instance) instance.refresh(); }
    });
  })(root);

  if (typeof module === 'object' && module.exports) module.exports = { data: DATA, model: MODEL, ui: UI };
  if (root) {
    root.VildaLabPackagesData = DATA;
    root.VildaLabPackages = MODEL;
    root.VildaLabPackagesUI = UI;
    UI.start();
  }
})(typeof window !== 'undefined' ? window : null);
