/*
 * vilda_publication_creator.js
 * ─────────────────────────────
 * Kreator adnotacji siatek do publikacji (funkcja PRO).
 *
 * Moduł pełni dwie role:
 *  1. Jest JEDYNYM źródłem geometrii strzałek/ramek z komentarzami na siatkach
 *     publikacyjnych (Palczewska 1–18 lat). Generator siatek (inline_index_07.js)
 *     deleguje rysowanie adnotacji do VildaPublicationCreator.drawAnnotations(),
 *     dzięki czemu podgląd w kreatorze i wyeksportowany plik są identyczne
 *     co do piksela (WYSIWYG).
 *  2. Dostarcza interaktywny kreator (panel inline na pełną szerokość karty,
 *     z przybliżaniem/oddalaniem siatki): przeciąganie ramek z komentarzami,
 *     edycję treści w miejscu oraz dodawanie/usuwanie strzałek kliknięciem
 *     w punkt pomiaru — dla siatki wzrostu i masy ciała.
 *
 * Zwykłe siatki OLAF i Palczewskiej 1–18 lat współdzielą jeden zapis:
 *     chartCreatorData.growth = { version: 1, layout, free, shared, legacy }
 * Ręcznie ustawiony środek ramki to frame:{ageMonths,value}, a wysokość
 * poprzeczki klamry to bracketValue (cm/kg). Piksele oblicza aktualna siatka.
 * Starsze osobne zapisy migrują raz; legacy przechowuje oryginalne układy
 * potrzebne do przeliczenia dawnych przesunięć pikselowych. Opcje dokumentu
 * i własne położenia poziomego PDF pozostają w magazynie danego kontekstu.
 * Potwierdzona populacja DS wybiera krzywe Zemel 2015 przez istniejący
 * VildaDsCentileModels. Kontekst zapisu adnotacji pozostaje ten sam co
 * w podglądzie pacjenta; creatorDs jest wyłącznie stanem roboczym widoku.
 *
 * Układ adnotacji i nadpisania per siatka są zapisywane w danych karty:
 *     advancedGrowthData.pubLayout = {
 *       height: { "a<wiekMies>": {dx,dy,en,txt}, cur: {...} },
 *       weight: { ... }
 *     }
 * Pola wpisu (wszystkie opcjonalne):
 *   dx,dy — ręczne przesunięcie ramki w pikselach kanwy eksportu (2480×3508),
 *           niezależne od skali podglądu;
 *   en:0  — adnotacja UKRYTA na tej siatce (na drugiej pozostaje widoczna);
 *   txt   — treść komentarza TYLKO dla tej siatki (nadpisuje wspólną);
 *   fs    — rozmiar czcionki ramki na tej siatce (px kanwy; domyślnie 40).
 *
 * Adnotacje WOLNE (niepowiązane z punktem pomiaru) żyją per siatka w:
 *     advancedGrowthData.pubFree = { height: [wpis, ...], weight: [...] }
 * Wpis: { id, ageMonths, value, txt, arrow, fs, dx, dy }
 *   ageMonths/value — kotwica w JEDNOSTKACH DANYCH (wiek w mies., cm/kg),
 *                     dzięki czemu pozycja przeżywa zmianę zakresu osi Y;
 *   arrow:true      — strzałka do kotwicy (z ramką, gdy txt niepusty;
 *                     sama strzałka, gdy txt pusty);
 *   arrow:false     — samodzielna etykieta tekstowa (ramka wyśrodkowana na
 *                     kotwicy, bez strzałki);
 *   fs              — rozmiar czcionki (px kanwy; domyślnie 40);
 *   dx,dy           — przesunięcie ramki (lub ogona samej strzałki) względem
 *                     pozycji automatycznej, w px kanwy.
 *
 * Strona A4 poziomo (P-KREATOR-POZIOM, wariant C właściciela 2026-10-18):
 * zwykła siatka Palczewskiej 1–18 lat może mieć PDF na jednej stronie
 * poziomej (vilda_centile_landscape.js), gdzie pole wykresu jest mniejsze.
 * Treść adnotacji jest wspólna dla obu układów, położenie ramek — osobne:
 *     chartCreatorData.palRegular.posL = {
 *       height: { "<klucz adnotacji>": {dx,dy,bdy}, ... }, weight: { ... }
 *     }
 * Obecność wpisu = własne położenie w poziomie (także zerowe = automatyczne).
 * Bez wpisu strona pozioma bierze przesunięcie z pionu przemnożone przez
 * stosunek pól wykresu (dx·sx, dy·sy, bdy·sy). Magazyn powstaje dopiero przy
 * pierwszym przesunięciu ramki w Kreatorze poziomym.
 *
 * Wspólne pola pomiaru (arrowEnabled/arrowComment) pozostają domyślne dla OBU
 * siatek — bez nadpisań adnotacje są identyczne (jak dotychczas).
 * Klucz "a<wiekMies>" odnosi się do pomiaru o danym wieku (zaokrąglonym do
 * pełnych miesięcy), "cur" — do bieżącego pomiaru. Obiekt advancedGrowthData
 * jest klonowany w snapshotach persystencji, więc układ wędruje do zapisu
 * pacjenta razem z resztą danych karty.
 *
 * Automatyczne rozmieszczenie ramek (punkt startowy przed ręcznym przesunięciem)
 * odtwarza DOKŁADNIE dotychczasowy algorytm generatora: łamanie komentarza co
 * 12 znaków, czcionka 40 px, wnętrze 20 px, kolizje rozwiązywane opuszczaniem
 * ramki o 10 jednostek wartości (maks. 10 iteracji).
 */
(function (w) {
  'use strict';
  if (!w || (w.VildaPublicationCreator && w.VildaPublicationCreator.__vildaPublicationCreator)) return;

  var OVERLAY_ID = 'vilda-pub-creator-overlay';
  var CANVAS_W = 2480;
  var CANVAS_H = 3508;
  var FONT_PX = 40;              // domyślny rozmiar czcionki komentarza (px kanwy eksportu)
  var FONT_CHOICES = [28, 40, 52, 64]; // dostępne rozmiary czcionki ramek
  var PAD_X = 20;                // wewnętrzny margines poziomy ramki
  var PAD_Y = 20;                // wewnętrzny margines pionowy ramki
  var WRAP_CHARS = 12;           // twarde łamanie komentarza co N znaków
  var TIP_GAP = 15;              // odstęp grotu strzałki od punktu pomiaru
  var HEAD_LEN = 10;             // długość grotu strzałki
  var HEAD_HALF = 10;            // połowa szerokości podstawy grotu
  var BOX_GAP = 5;               // odstęp ramki od końca linii strzałki
  var DROP_UNITS = 10;           // krok opuszczania ramki przy kolizji (jednostki wartości)
  var COLLISION_MAX = 10;        // maks. liczba iteracji rozwiązywania kolizji
  var BRACKET_STUB = 46;         // długość ogonka od środka klamry do ramki (px kanwy)

  var COLORS = {
    primary: '#00838d',
    secondary: '#00b0a6',
    text: '#1a1a1a',
    muted: '#6b7280',
    border: '#d0dede',
    card: '#f5f9f9',
    danger: '#c62828',
    accent: '#b45309'
  };
  var GRADIENT = 'linear-gradient(135deg,' + COLORS.primary + ',' + COLORS.secondary + ')';

  /* ══════════════ Geometria adnotacji (wspólna: eksport + podgląd) ══════════════ */

  function lineWidthOf(name, fallback) {
    try {
      if (typeof w.getCentileChartLineWidth === 'function') return w.getCentileChartLineWidth(name, fallback);
    } catch (e) { /* ignore */ }
    return fallback;
  }

  function toNum(v) {
    if (v === null || v === undefined || v === '') return NaN;
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isNaN(n) ? NaN : n;
  }

  // P-TEMPO-GH-KOPIA: the same list as the dots, one measurement for a row and its treatment point.
  function drawnMeasurements(adv) {
    var read = w.VildaBoneAge && w.VildaBoneAge.measurementsForReading;
    return read ? read(adv.measurements) : adv.measurements;
  }

  function arrowKey(kind, ageMonths) {
    return kind === 'cur' ? 'cur' : 'a' + Math.round(ageMonths);
  }

  function wrapComment(comment) {
    var t = String(comment || '').trim();
    var lines = [];
    for (var i = 0; i < t.length; i += WRAP_CHARS) lines.push(t.substring(i, i + WRAP_CHARS));
    return lines;
  }

  /* ══════════ Konteksty kreatora (centralny kreator siatek) ══════════
     'pub'        — siatki do publikacji; magazyn w danych karty
                    (advancedGrowthData.pubLayout/pubFree/pubOptions),
     'palRegular' — zwykła (kolorowa) siatka Palczewskiej 1–18 lat z karty
                    Centyle i BMI; magazyn centralny window.chartCreatorData
                    .palRegular, zapisywany z pacjentem niezależnie od podmian
                    advancedGrowthData przy generowaniu siatek.
     Wirtualny obiekt advForContext podstawia magazyn kontekstu pod pola
     pubLayout/pubFree (prototypem pozostaje advancedGrowthData, więc pomiary
     i wiek są wspólne) — cała geometria i edycja działają bez zmian.
     W kontekście zwykłym włączenie/treść adnotacji punktu pomiaru NIE dotyka
     checkboxów karty zaawansowanej — żyje w chartCreatorData.palRegular.shared. */
  var creatorContext = 'pub';
  // The reference population and the patient-owned annotation store are
  // independent. Zemel keeps the same store used by the existing live chart.
  var creatorDs = false;
  var creatorOwnerId = null;
  var creatorOwnerRoot = null;

  function dsPatient() {
    return typeof w.VildaPopulacjaPacjenta === 'function' && w.VildaPopulacjaPacjenta() === 'DS';
  }

  function creatorPatientId() {
    try { if (w.sessionStorage) return w.sessionStorage.getItem('vildaCurrentPatientId') || null; } catch (_) { /* unavailable storage */ }
    return typeof w._vildaCurrentPatientId === 'string' ? w._vildaCurrentPatientId || null : null;
  }

  function sameCreatorPatient() {
    return creatorOwnerId === creatorPatientId() && (!creatorOwnerRoot || creatorOwnerRoot === w.chartCreatorData);
  }

  function dsCreatorCurrent() {
    if (!sameCreatorPatient() || !dsPatient()) return false;
    var source = w.VildaDsSource && typeof w.VildaDsSource.getState === 'function' && w.VildaDsSource.getState();
    return !creatorOwnerId || !!(source && source.patientId === creatorOwnerId && source.status === 'ready' && source.population === 'DS');
  }

  function dsAnnotationContext(months) {
    var selected = document.querySelector('input[name="dataSource"]:checked');
    var source = String(selected && selected.value || 'OLAF').toUpperCase();
    return source === 'PALCZEWSKA' ? months < 36 ? 'palInfant' : 'palRegular' : source === 'WHO' ? 'who' : 'olaf';
  }

  function hasDsAnnotations(context) {
    var root = w.chartCreatorData || {};
    return (sharesGrowth(context) ? [root.growth, root.olaf, root.palRegular] : [root[context]]).some(function (store) {
      if (!store) return false;
      return Object.keys(store.shared || {}).length > 0 || ['height', 'weight'].some(function (metric) {
        return Object.keys(store.layout && store.layout[metric] || {}).length > 0 ||
          !!(store.free && Array.isArray(store.free[metric]) && store.free[metric].length);
      });
    });
  }

  // No LMS tables or clinical calculation here: the native Zemel producer
  // supplies every curve sample, age boundary and presentation range.
  function buildDsPageCanvas(args) {
    if (!w.VildaDsCentileModels || typeof w.VildaDsCentileModels.build !== 'function' ||
        typeof w.drawCentileGrid !== 'function' || typeof w.getCentilePlotMetrics !== 'function') return null;
    var ageEl = document.getElementById('age'), monthsEl = document.getElementById('ageMonths');
    var sexEl = document.getElementById('sex'), heightEl = document.getElementById('height'), weightEl = document.getElementById('weight');
    var input = args || {};
    if (!args) {
      if (!ageEl || !sexEl || !heightEl || !weightEl) return null;
      input = { sex: sexEl.value, userAgeMonths: typeof w.getCurrentCentileChartAgeMonths === 'function'
        ? w.getCurrentCentileChartAgeMonths() : Math.round((parseFloat(ageEl.value) || 0) * 12 + (parseFloat(monthsEl && monthsEl.value) || 0)),
      userHeight: parseFloat(heightEl.value), userWeight: parseFloat(weightEl.value) };
    }
    var advanced = input.growthData || (typeof w.getEffectiveCentileGrowthDataState === 'function'
      ? w.getEffectiveCentileGrowthDataState() : w.advancedGrowthData) || {};
    advanced = Object.assign(Object.create(advanced), { currentAgeMonths: input.userAgeMonths,
      currentHeight: input.userHeight, currentWeight: input.userWeight });
    var models = w.VildaDsCentileModels.build(Object.assign({}, input, { growthData: advanced }));
    if (!models) return null;
    var context = input.annotationContext || dsAnnotationContext(input.userAgeMonths);
    var page = document.createElement('canvas');
    page.width = CANVAS_W; page.height = CANVAS_H;
    var ctx = page.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, page.width, page.height);
    var previous = renderContextId;
    renderContextId = context;
    try {
      ['height', 'weight'].forEach(function (metric, index) {
        var model = models[metric];
        var rect = { x: 80, y: index ? Math.floor(page.height / 2) + 60 : 40,
          w: page.width - 160, h: Math.floor(page.height / 2) - (index ? 120 : 100) };
        var plot = w.getCentilePlotMetrics(rect.x, rect.y, rect.w, rect.h);
        w.drawCentileGrid(ctx, Object.assign({}, rect, model, { plotMetrics: plot,
          bandReferenceVisible: isElementEnabled('bandReference'),
          valueLabelVisible: isElementEnabled(metric === 'height' ? 'heightLabel' : 'weightLabel') }));
        if (typeof w.drawCentileMeasurementSeries === 'function') {
          w.drawCentileMeasurementSeries(ctx, Object.assign({}, rect, { plotMetrics: plot,
            minX: model.minX, maxX: model.maxX, minY: model.minY, maxY: model.maxY,
            points: model.points, valueKey: metric, pointRadius: 8, lastPointRadius: 8,
            lineWidth: typeof w.getCentileChartLineWidth === 'function' ? w.getCentileChartLineWidth('historyPath', 3) : 3 }));
        }
        // Register the Creator's actual geometry during preview, but a plain
        // export without annotations must not initialize any patient store.
        if (suppressPainting || hasDsAnnotations(context)) {
          drawAnnotations(ctx, { ctxId: context, source: 'DS', growthData: advanced, chartType: metric,
            plotX: plot.px, plotY: plot.py, plotW: plot.pw, plotH: plot.ph,
            ageMin: model.minX, ageMax: model.maxX, minY: model.minY, maxY: model.maxY });
        }
      });
      if (isElementEnabled('footer')) {
        ctx.save(); ctx.font = '30px sans-serif'; ctx.fillStyle = '#555555'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText('Dane DS: Zemel et al., Pediatrics 2015 (0–20 lat)', page.width - 120, page.height - 30);
        ctx.textAlign = 'left'; ctx.fillText('vildaclinic.pl', 120, page.height - 30); ctx.restore();
      }
    } finally { renderContextId = previous; }
    return page;
  }

  async function generateDsChart(options) {
    var request = options?.returnBlob === true && typeof options.isCurrent === 'function' ? options : null;
    if (request && !request.isCurrent()) return;
    var owner = w.chartCreatorData;
    var patientId = creatorPatientId();
    var population = dsPatient();
    var page = buildDsPageCanvas();
    if (!page) { alert('Nie udało się przygotować siatki Zemel 2015. Sprawdź dane i wiek 0–20 lat.'); return; }
    try {
      if (typeof w.vildaEnsurePdfLibraries === 'function') await w.vildaEnsurePdfLibraries();
    } catch (_) {
      if ((!request || request.isCurrent()) && owner === w.chartCreatorData && patientId === creatorPatientId()) {
        alert('Nie udało się wczytać bibliotek PDF. Spróbuj ponownie.');
      }
      return;
    }
    // A delayed library download must not publish another patient's page.
    if ((request && !request.isCurrent()) || owner !== w.chartCreatorData || population !== dsPatient() ||
        patientId !== creatorPatientId()) return;
    var Pdf = typeof w.vildaRequireFunction === 'function'
      ? w.vildaRequireFunction('jspdf.jsPDF', { moduleName: 'inline-pdf-export' }) : w.jspdf && w.jspdf.jsPDF;
    if (typeof Pdf !== 'function') { alert('Brakuje biblioteki jsPDF potrzebnej do wygenerowania pliku PDF.'); return; }
    var pdf = new Pdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    pdf.addImage(page.toDataURL('image/jpeg', 1), 'JPEG', 0, 0, 210, 297);
    var blob = pdf.output('blob');
    if (request) return blob;
    w.open(w.URL.createObjectURL(blob), '_blank');
  }

  /* Konteksty inne niż publikacyjny (magazyn centralny per rodzaj siatki). */
  var STORE_CONTEXTS = { palRegular: 1, olaf: 1, palInfant: 1, who: 1 };

  /* Konteksty stron „dwa wykresy na jednej kanwie A4" (wspólny budowniczy). */
  var PAGE_CONTEXTS = { olaf: 1, palInfant: 1, who: 1 };

  /* Adnotacje są własnością pacjenta, a nie populacji odniesienia.
     Opcje dokumentu i własny układ poziomy pozostają per kontekst. */
  function sharesGrowth(ctxId) {
    return ctxId === 'olaf' || ctxId === 'palRegular';
  }

  function copyData(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function initAnnotations(s) {
    if (!s.layout || typeof s.layout !== 'object') s.layout = {};
    if (!s.free || typeof s.free !== 'object') s.free = {};
    ['height', 'weight'].forEach(function (c) {
      if (!s.layout[c] || typeof s.layout[c] !== 'object') s.layout[c] = {};
      if (!Array.isArray(s.free[c])) s.free[c] = [];
    });
    if (!s.shared || typeof s.shared !== 'object') s.shared = {};
    return s;
  }

  function growthRoot(rootOverride) {
    var root = rootOverride === undefined ? w.chartCreatorData : rootOverride;
    if (!root || typeof root !== 'object') {
      root = {};
      if (rootOverride === undefined) w.chartCreatorData = root;
    }
    if (root.growth && root.growth.version === 1) return initAnnotations(root.growth);
    var g = initAnnotations({ version: 1, legacy: {} });
    var used = {};
    var nextId = 1;
    function idFor(oldId) {
      var id = Number(oldId);
      if (!(id > 0) || used[id]) {
        while (used[nextId]) nextId++;
        id = nextId++;
      }
      used[id] = true;
      return id;
    }
    function legacyPosition(item, context, key, original) {
      if (original && (original.dx || original.dy || original.bdy)) {
        item.legacyPos = { context: context, key: key };
      }
    }
    ['palRegular', 'olaf'].forEach(function (context) {
      var old = root[context];
      if (!old || typeof old !== 'object') return;
      var snapshot = initAnnotations(copyData({ layout: old.layout, free: old.free, shared: old.shared }));
      var oldPositions = old.posL && copyData(old.posL);
      var newPositions = oldPositions && copyData(oldPositions);
      if (newPositions) ['height', 'weight'].forEach(function (c) {
        snapshot.free[c].forEach(function (f) {
          if (f && newPositions[c]) delete newPositions[c]['f' + String(f.id)];
        });
      });
      g.legacy[context] = snapshot;
      Object.keys(snapshot.shared).forEach(function (key) {
        var sh = snapshot.shared[key];
        if (!sh || typeof sh !== 'object') return;
        if (!g.shared[key]) {
          g.shared[key] = copyData(sh);
          ['height', 'weight'].forEach(function (c) {
            var ov = snapshot.layout[c][key];
            if (!ov) return;
            g.layout[c][key] = copyData(ov);
            legacyPosition(g.layout[c][key], context, key, ov);
          });
          return;
        }
        /* Dwa różne komentarze tego samego pomiaru: zachowaj drugi jako
           dodatkową adnotację nadal podążającą za tym pomiarem. */
        ['height', 'weight'].forEach(function (c) {
          var ov = snapshot.layout[c][key] || {};
          var primary = g.layout[c][key] || {};
          var text = typeof ov.txt === 'string' ? ov.txt : sh.txt || '';
          var primaryText = typeof primary.txt === 'string' ? primary.txt : g.shared[key].txt || '';
          /* Nawet równe piksele na różnych siatkach mogą oznaczać inne
             współrzędne danych. Zachowaj oba ręczne układy. */
          var samePosition = !(ov.dx || ov.dy || primary.dx || primary.dy);
          if (ov.en === 0 || (primary.en !== 0 && text === primaryText && samePosition && (Number(ov.fs) || FONT_PX) === (Number(primary.fs) || FONT_PX))) return;
          var alternate = { id: idFor(null), pointKey: key, txt: text, arrow: true, fs: Number(ov.fs) || FONT_PX };
          if (ov.dx) alternate.dx = ov.dx;
          if (ov.dy) alternate.dy = ov.dy;
          legacyPosition(alternate, context, key, ov);
          g.free[c].push(alternate);
        });
      });
      /* Zachowaj również nadpisania punktów chwilowo nieobecnych w karcie. */
      ['height', 'weight'].forEach(function (c) {
        Object.keys(snapshot.layout[c]).forEach(function (key) {
          if (g.layout[c][key] || snapshot.shared[key]) return;
          g.layout[c][key] = copyData(snapshot.layout[c][key]);
          legacyPosition(g.layout[c][key], context, key, snapshot.layout[c][key]);
        });
        snapshot.free[c].forEach(function (original) {
          if (!original || typeof original !== 'object') return;
          var item = copyData(original);
          item.id = idFor(original.id);
          legacyPosition(item, context, 'f' + String(original.id), original);
          g.free[c].push(item);
          if (context === 'palRegular' && oldPositions && oldPositions[c]) {
            var pos = oldPositions[c]['f' + String(original.id)];
            if (pos) newPositions[c]['f' + String(item.id)] = copyData(pos);
          }
        });
      });
      if (newPositions) old.posL = newPositions;
      delete old.layout;
      delete old.free;
      delete old.shared;
    });
    root.growth = g;
    return g;
  }

  function annotationRoot(ctxId, rootOverride) {
    return sharesGrowth(ctxId) ? growthRoot(rootOverride) : ctxRoot(ctxId, rootOverride);
  }

  function documentRoot(ctxId, rootOverride) {
    var root = rootOverride === undefined ? w.chartCreatorData : rootOverride;
    if (!root || typeof root !== 'object') {
      root = {};
      if (rootOverride === undefined) w.chartCreatorData = root;
    }
    var s = root[ctxId];
    if (!s || typeof s !== 'object') s = root[ctxId] = {};
    return s;
  }

  function ctxRoot(ctxId, rootOverride) {
    return initAnnotations(documentRoot(ctxId, rootOverride));
  }

  function regRoot() {
    return annotationRoot(creatorContext !== 'pub' ? creatorContext : 'palRegular');
  }

  function advForContext(adv, ctxId, options) {
    if (!STORE_CONTEXTS[ctxId] || !adv || typeof adv !== 'object') return adv;
    var readOnly = options?.readOnly === true;
    // Adnotacje i siatki pobierają te same pomiary PRO. Jawne dane podglądu
    // mają pierwszeństwo przed stanem bieżącej wizyty.
    if (!readOnly && sharesGrowth(ctxId) && adv === w.advancedGrowthData && typeof w.getEffectiveCentileGrowthDataState === 'function') {
      try {
        var effective = w.getEffectiveCentileGrowthDataState();
        if (effective && typeof effective === 'object' && effective.sourceModule !== 'basicGrowth') adv = effective;
      } catch (e) { /* ignore */ }
    }
    var explicitRoot = options?.root;
    var s = annotationRoot(ctxId, explicitRoot);
    var v = Object.create(adv);
    v.__ctxRegular = true;
    v.pubLayout = s.layout;
    v.pubFree = s.free;
    v.pubShared = s.shared;
    v.__creatorContext = ctxId;
    v.__sharedGrowth = sharesGrowth(ctxId);
    v.__growthRoot = v.__sharedGrowth ? s : null;
    /* położenia strony poziomej — czytane bez tworzenia magazynu */
    var presentationRoot = explicitRoot === undefined ? w.chartCreatorData : explicitRoot;
    var presentation = presentationRoot && presentationRoot[ctxId];
    v.pubPosL = presentation && presentation.posL && typeof presentation.posL === 'object' ? presentation.posL : null;
    v.__detachedAnnotations = explicitRoot !== undefined;
    if (readOnly) {
      v.__readOnlySnapshot = true;
      v.__sourceGeometries = options.sourceGeometries || {};
    }
    return v;
  }

  /* Read-only panel: migration and position resolution run on a private copy.
     Explicit original PDF geometries preserve legacy dx/dy semantics without
     consulting the active patient's data, Creator UI, or geometry caches. */
  function computeSnapshotLayout(ctx, advanced, root, ctxId, chartType, geom, options) {
    if (!STORE_CONTEXTS[ctxId]) return [];
    var privateRoot = copyData(root && typeof root === 'object' ? root : {});
    var privateAdvanced = Object.assign({}, advanced || {});
    var adv = advForContext(privateAdvanced, ctxId, {
      readOnly: true,
      root: privateRoot,
      sourceGeometries: options && options.sourceGeometries
    });
    return computeLayout(ctx, adv, chartType, geom);
  }

  /*
   * Przesunięcie ramki w układzie geometrii (P-KREATOR-POZIOM). src to
   * przesunięcie z pionu {dx,dy,bdy}. Geometria bez posScale (pion, OLAF, WHO,
   * 0–3, publikacja) zwraca src bez zmian. Strona pozioma: własny wpis z posL
   * albo przesunięcie z pionu w skali pola wykresu.
   */
  function framePos(adv, chartType, key, geom, src) {
    var s = geom && geom.posScale;
    if (!s) return { dx: src.dx, dy: src.dy, bdy: src.bdy, source: null };
    var map = adv && adv.pubPosL && adv.pubPosL[chartType];
    var own = map && map[key];
    if (own && typeof own === 'object') {
      return {
        dx: Number.isFinite(Number(own.dx)) ? Number(own.dx) : 0,
        dy: Number.isFinite(Number(own.dy)) ? Number(own.dy) : 0,
        bdy: Number.isFinite(Number(own.bdy)) ? Number(own.bdy) : 0,
        source: 'own'
      };
    }
    return { dx: src.dx * s.x, dy: src.dy * s.y, bdy: src.bdy * s.y, source: 'scaled' };
  }

  /* Wspólny (dla obu siatek) wpis adnotacji punktu pomiaru w kontekście
     zwykłym: obecność wpisu = adnotacja włączona; txt = wspólna treść. */
  function sharedEntry(adv, key) {
    var sh = adv && adv.pubShared;
    var e = sh && sh[key];
    return e && typeof e === 'object' ? e : null;
  }

  /* Zakres osi wieku siatki — z geometrii przekazanej przez generator
     (ageMin/ageMax w px kanwy); domyślnie 12–216 mies. (Palczewska 1–18).
     Kontekst OLAF pracuje na 36–216 mies. */
  function ageMinOf(geom) {
    return geom && Number.isFinite(geom.ageMin) ? geom.ageMin : 12;
  }

  function ageMaxOf(geom) {
    return geom && Number.isFinite(geom.ageMax) ? geom.ageMax : 216;
  }

  function ageSpanOf(geom) {
    var span = ageMaxOf(geom) - ageMinOf(geom);
    return span > 0 ? span : 204;
  }

  /* Nadpisanie per siatka dla danego klucza adnotacji (albo null). */
  function chartOverride(adv, chartType, key) {
    var ov = adv && adv.pubLayout && adv.pubLayout[chartType] && adv.pubLayout[chartType][key];
    return ov && typeof ov === 'object' ? ov : null;
  }

  /*
   * Zbiera strzałki widoczne na danej siatce (height/weight) z danych karty.
   * Baza = wspólne pola pomiaru (identyczne kryteria jak dotychczasowy blok
   * w generatorze); nadpisania per siatka: en:0 ukrywa adnotację na tej
   * siatce, txt podmienia treść tylko na tej siatce.
   */
  function collectArrows(adv, chartType) {
    var out = [];
    if (!adv || typeof adv !== 'object') return out;
    function push(kind, ageMonths, value, sharedComment) {
      var key = arrowKey(kind, ageMonths);
      var ov = chartOverride(adv, chartType, key);
      if (ov && ov.en === 0) return;
      out.push({
        kind: kind,
        key: key,
        ageMonths: ageMonths,
        value: value,
        comment: ov && typeof ov.txt === 'string' ? ov.txt : sharedComment,
        ownText: !!(ov && typeof ov.txt === 'string'),
        fs: ov && Number(ov.fs) > 0 ? Number(ov.fs) : FONT_PX,
        arrow: true
      });
    }
    var regular = !!adv.__ctxRegular;
    if (Array.isArray(adv.measurements)) {
      drawnMeasurements(adv).forEach(function (m) {
        if (!m) return;
        var a = toNum(m.ageMonths);
        var v = chartType === 'height' ? toNum(m.height) : toNum(m.weight);
        if (!Number.isFinite(a) || !Number.isFinite(v)) return;
        var sh = regular ? sharedEntry(adv, arrowKey('m', a)) : null;
        if (regular ? !sh : !m.arrowEnabled) return;
        push('m', a, v, regular
          ? (typeof sh.txt === 'string' ? sh.txt : '')
          : (typeof m.arrowComment === 'string' ? m.arrowComment : ''));
      });
    }
    var shc = regular ? sharedEntry(adv, 'cur') : null;
    if (regular ? shc : adv.currentArrowEnabled) {
      var ca = toNum(adv.currentAgeMonths);
      var cv = chartType === 'height' ? toNum(adv.currentHeight) : toNum(adv.currentWeight);
      if (Number.isFinite(ca) && Number.isFinite(cv)) {
        push('cur', ca, cv, regular
          ? (shc && typeof shc.txt === 'string' ? shc.txt : '')
          : (typeof adv.currentArrowComment === 'string' ? adv.currentArrowComment : ''));
      }
    }
    out.sort(function (x, y) { return x.ageMonths - y.ageMonths; });
    return out;
  }

  /*
   * Adnotacje wolne (pubFree) danej siatki — strzałki do dowolnego miejsca
   * i samodzielne etykiety, z kotwicą w jednostkach danych.
   */
  function collectFree(adv, chartType) {
    var out = [];
    var list = adv && adv.pubFree && Array.isArray(adv.pubFree[chartType]) ? adv.pubFree[chartType] : [];
    list.forEach(function (f) {
      if (!f || typeof f !== 'object') return;
      if (f.br) {
        /* klamra spinająca dwa punkty pomiaru (wiek w miesiącach obu końców) */
        var b1 = toNum(f.a1);
        var b2 = toNum(f.a2);
        if (!Number.isFinite(b1) || !Number.isFinite(b2)) return;
        out.push({
          kind: 'free',
          bracket: true,
          key: 'f' + String(f.id),
          id: f.id,
          a1: Math.round(b1),
          a2: Math.round(b2),
          ageMonths: Math.min(b1, b2),
          comment: typeof f.txt === 'string' ? f.txt : '',
          arrow: false,
          fs: Number(f.fs) > 0 ? Number(f.fs) : FONT_PX,
          dx: Number.isFinite(Number(f.dx)) ? Number(f.dx) : 0,
          dy: Number.isFinite(Number(f.dy)) ? Number(f.dy) : 0,
          bdy: Number.isFinite(Number(f.bdy)) ? Number(f.bdy) : 0
        });
        return;
      }
      var a = f.pointKey === 'cur' ? toNum(adv.currentAgeMonths)
        : f.pointKey ? toNum(String(f.pointKey).slice(1)) : toNum(f.ageMonths);
      var v = f.pointKey === 'cur' ? toNum(chartType === 'height' ? adv.currentHeight : adv.currentWeight)
        : f.pointKey ? toNum(measurementPointValue(adv, chartType, a)) : toNum(f.value);
      if (!Number.isFinite(a) || !Number.isFinite(v)) return;
      out.push({
        kind: 'free',
        key: 'f' + String(f.id),
        id: f.id,
        ageMonths: a,
        value: v,
        comment: typeof f.txt === 'string' ? f.txt : '',
        arrow: f.arrow !== false,
        fs: Number(f.fs) > 0 ? Number(f.fs) : FONT_PX,
        dx: Number.isFinite(Number(f.dx)) ? Number(f.dx) : 0,
        dy: Number.isFinite(Number(f.dy)) ? Number(f.dy) : 0
      });
    });
    return out;
  }

  /* Wartość pomiaru (wzrost/masa) dla punktu o danym wieku — do rozwiązywania
     końców klamry na żywo (klamra podąża za edycją pomiarów). */
  function measurementPointValue(adv, chartType, ageMonths) {
    var target = Math.round(toNum(ageMonths));
    if (!Number.isFinite(target)) return null;
    var found = null;
    if (Array.isArray(adv.measurements)) {
      drawnMeasurements(adv).forEach(function (m) {
        if (!m || Math.round(toNum(m.ageMonths)) !== target) return;
        var v = chartType === 'height' ? toNum(m.height) : toNum(m.weight);
        if (Number.isFinite(v)) found = v;
      });
    }
    if (found === null && Math.round(toNum(adv.currentAgeMonths)) === target) {
      var cv = chartType === 'height' ? toNum(adv.currentHeight) : toNum(adv.currentWeight);
      if (Number.isFinite(cv)) found = cv;
    }
    return found;
  }

  /*
   * Wszystkie punkty pomiarowe (kandydaci do adnotacji) dla danej siatki —
   * także te bez włączonej strzałki. Używane do klikania w punkty w kreatorze.
   */
  function collectPoints(adv, chartType, geom) {
    var pts = [];
    if (!adv || typeof adv !== 'object') return pts;
    var aMin = ageMinOf(geom);
    var aMax = ageMaxOf(geom);
    var regular = !!adv.__ctxRegular;
    function regState(kind, ageMonths) {
      var sh = sharedEntry(adv, arrowKey(kind, ageMonths));
      return { enabled: !!sh, comment: sh && typeof sh.txt === 'string' ? sh.txt : '' };
    }
    function pushPoint(kind, ageMonths, value, enabled, sharedComment) {
      var key = arrowKey(kind, ageMonths);
      var ov = chartOverride(adv, chartType, key);
      pts.push({
        kind: kind,
        key: key,
        ageMonths: ageMonths,
        value: value,
        enabled: enabled,
        hiddenHere: !!(enabled && ov && ov.en === 0),
        ownText: !!(ov && typeof ov.txt === 'string'),
        comment: ov && typeof ov.txt === 'string' ? ov.txt : sharedComment,
        sharedComment: sharedComment,
        fs: ov && Number(ov.fs) > 0 ? Number(ov.fs) : FONT_PX
      });
    }
    if (Array.isArray(adv.measurements)) {
      drawnMeasurements(adv).forEach(function (m) {
        if (!m) return;
        var a = toNum(m.ageMonths);
        var v = chartType === 'height' ? toNum(m.height) : toNum(m.weight);
        if (!Number.isFinite(a) || !Number.isFinite(v) || a < aMin || a > aMax) return;
        if (regular) {
          var rs = regState('m', a);
          pushPoint('m', a, v, rs.enabled, rs.comment);
        } else {
          pushPoint('m', a, v, !!m.arrowEnabled, typeof m.arrowComment === 'string' ? m.arrowComment : '');
        }
      });
    }
    var ca = toNum(adv.currentAgeMonths);
    var cv = chartType === 'height' ? toNum(adv.currentHeight) : toNum(adv.currentWeight);
    if (Number.isFinite(ca) && Number.isFinite(cv) && ca >= aMin && ca <= aMax) {
      if (regular) {
        var rc = regState('cur', ca);
        pushPoint('cur', ca, cv, rc.enabled, rc.comment);
      } else {
        pushPoint('cur', ca, cv, !!adv.currentArrowEnabled, typeof adv.currentArrowComment === 'string' ? adv.currentArrowComment : '');
      }
    }
    return pts;
  }

  /*
   * Wyznacza pełny układ adnotacji: pozycje automatyczne (algorytm zgodny 1:1
   * z dotychczasowym generatorem) + zastosowane ręczne przesunięcia z pubLayout.
   * geom: { plotX, plotY, plotW, plotH, minY, maxY }
   */
  function computeLayout(ctx, adv, chartType, geom) {
    var items = [];
    if (!geom || !(geom.maxY > geom.minY)) return items;
    var pxPerMonth = geom.plotW / ageSpanOf(geom);
    var pxPerUnit = geom.plotH / (geom.maxY - geom.minY);
    var dropStep = DROP_UNITS * pxPerUnit;
    var boxBorder = lineWidthOf('publicationArrowBoxBorder', 3);
    var offsets = (adv && adv.pubLayout && adv.pubLayout[chartType]) || {};
    var arrows = collectArrows(adv, chartType);
    var free = collectFree(adv, chartType);
    if (!arrows.length && !free.length) return items;
    ctx.save();
    var placed = [];
    function inRange(age, value) {
      return !adv.__sharedGrowth || (age >= ageMinOf(geom) && age <= ageMaxOf(geom) && value >= geom.minY && value <= geom.maxY);
    }

    function measureBox(lines, fs) {
      ctx.font = 'normal ' + fs + 'px sans-serif';
      var maxTextW = 0;
      lines.forEach(function (l) {
        var tw = ctx.measureText(l).width;
        if (tw > maxTextW) maxTextW = tw;
      });
      return {
        w: lines.length > 0 ? PAD_X * 2 + maxTextW : 0,
        h: lines.length > 0 ? PAD_Y * 2 + lines.length * fs * 1.3 : 0
      };
    }

    /* Adnotacje pomiarowe — algorytm automatyczny zgodny 1:1 z dotychczasowym
       generatorem (ramka wyśrodkowana pod punktem, kolizje rozwiązywane
       opuszczaniem o krok). */
    arrows.forEach(function (ar) {
      if (!inRange(ar.ageMonths, ar.value)) return;
      var px = geom.plotX + (ar.ageMonths - ageMinOf(geom)) * pxPerMonth;
      var py = geom.plotY + geom.plotH - (ar.value - geom.minY) * pxPerUnit;
      var lines = wrapComment(ar.comment);
      var dims = measureBox(lines, ar.fs);
      var boxW = dims.w;
      var boxH = dims.h;
      var tipY = py + TIP_GAP;
      var drop = dropStep;
      var boxX = px - boxW / 2;
      var boxY;
      function boundsRect() {
        boxY = tipY + drop + BOX_GAP;
        return { x0: boxX - boxBorder, y0: boxY - boxBorder, x1: boxX + boxW + boxBorder, y1: boxY + boxH + boxBorder };
      }
      var rect = boundsRect();
      if (lines.length > 0) {
        var guard = 0;
        for (;;) {
          var hit = false;
          for (var i = 0; i < placed.length; i++) {
            var q = placed[i];
            if (!(rect.x1 < q.x0 || rect.x0 > q.x1 || rect.y1 < q.y0 || rect.y0 > q.y1)) { hit = true; break; }
          }
          if (!hit) break;
          drop += dropStep;
          rect = boundsRect();
          guard++;
          if (guard > COLLISION_MAX) break;
        }
        placed.push(rect);
      } else {
        boxY = tipY + drop + BOX_GAP;
      }
      var off = offsets && offsets[ar.key];
      var pos = framePos(adv, chartType, ar.key, geom, {
        dx: off && Number.isFinite(Number(off.dx)) ? Number(off.dx) : 0,
        dy: off && Number.isFinite(Number(off.dy)) ? Number(off.dy) : 0,
        bdy: 0
      });
      var dx = pos.dx;
      var dy = pos.dy;
      items.push({
        kind: ar.kind,
        key: ar.key,
        ageMonths: ar.ageMonths,
        value: ar.value,
        comment: (ar.comment || '').trim(),
        ownText: !!ar.ownText,
        arrow: true,
        fs: ar.fs,
        lines: lines,
        px: px,
        py: py,
        tipY: tipY,
        drop: drop,
        autoX: boxX,
        autoY: boxY,
        x: boxX + dx,
        y: boxY + dy,
        w: boxW,
        h: boxH,
        moved: !!(dx || dy),
        posSource: pos.source
      });
    });

    /* Adnotacje wolne: strzałka do kotwicy (pozycja automatyczna jak przy
       pomiarach, sama strzałka = pionowo pod kotwicą) albo etykieta
       wyśrodkowana na kotwicy (bez strzałki i bez kolizji — miejsce wybiera
       użytkownik). */
    free.forEach(function (fr) {
      var fpos = framePos(adv, chartType, fr.key, geom, { dx: fr.dx, dy: fr.dy, bdy: fr.bracket ? fr.bdy : 0 });
      if (fr.bracket) {
        /* Klamra: dwie pionowe linie od punktów, pozioma spinka nad wyższym
           z nich (domyślnie) albo na wysokości wybranej przeciągnięciem
           poprzeczki (bdy w px kanwy — także pod punktami), ogonek ze środka
           do ramki z tekstem. Końce rozwiązywane na żywo z pomiarów — brak
           któregoś punktu pomija klamrę. */
        var val1 = measurementPointValue(adv, chartType, fr.a1);
        var val2 = measurementPointValue(adv, chartType, fr.a2);
        if (val1 === null || val2 === null) return;
        if (!inRange(fr.a1, val1) || !inRange(fr.a2, val2)) return;
        var ax1 = geom.plotX + (Math.min(fr.a1, fr.a2) - ageMinOf(geom)) * pxPerMonth;
        var ax2 = geom.plotX + (Math.max(fr.a1, fr.a2) - ageMinOf(geom)) * pxPerMonth;
        var ay1 = geom.plotY + geom.plotH - ((fr.a1 <= fr.a2 ? val1 : val2) - geom.minY) * pxPerUnit;
        var ay2 = geom.plotY + geom.plotH - ((fr.a1 <= fr.a2 ? val2 : val1) - geom.minY) * pxPerUnit;
        var ybAuto = Math.min(ay1, ay2) - dropStep;
        var yb = Math.max(geom.plotY, Math.min(geom.plotY + geom.plotH, ybAuto + fpos.bdy));
        var midX = (ax1 + ax2) / 2;
        /* ramka po stronie poprzeczki odwróconej od punktów */
        var bBelow = yb > (ay1 + ay2) / 2;
        var bLines = wrapComment(fr.comment);
        var bDims = measureBox(bLines, fr.fs);
        var bAutoX = bLines.length > 0 ? midX - bDims.w / 2 : midX;
        var bAutoY = bBelow
          ? yb + BRACKET_STUB
          : (bLines.length > 0 ? yb - BRACKET_STUB - bDims.h : yb - BRACKET_STUB);
        items.push({
          kind: 'free',
          bracket: true,
          key: fr.key,
          id: fr.id,
          ageMonths: fr.ageMonths,
          a1: fr.a1,
          a2: fr.a2,
          comment: (fr.comment || '').trim(),
          ownText: false,
          arrow: false,
          fs: fr.fs,
          lines: bLines,
          x1: ax1,
          y1: ay1,
          x2: ax2,
          y2: ay2,
          yb: yb,
          ybAuto: ybAuto,
          bdy: fpos.bdy,
          px: midX,
          py: yb,
          tipY: yb,
          drop: BRACKET_STUB,
          autoX: bAutoX,
          autoY: bAutoY,
          x: bAutoX + fpos.dx,
          y: bAutoY + fpos.dy,
          w: bDims.w,
          h: bDims.h,
          moved: !!(fpos.dx || fpos.dy),
          posSource: fpos.source
        });
        return;
      }
      if (!inRange(fr.ageMonths, fr.value)) return;
      var px = geom.plotX + (fr.ageMonths - ageMinOf(geom)) * pxPerMonth;
      var py = geom.plotY + geom.plotH - (fr.value - geom.minY) * pxPerUnit;
      var lines = wrapComment(fr.comment);
      var dims = measureBox(lines, fr.fs);
      var boxW = dims.w;
      var boxH = dims.h;
      var tipY = py + TIP_GAP;
      var autoX;
      var autoY;
      if (!fr.arrow) {
        autoX = px - boxW / 2;
        autoY = py - boxH / 2;
      } else if (lines.length > 0) {
        autoX = px - boxW / 2;
        autoY = tipY + dropStep + BOX_GAP;
        placed.push({ x0: autoX + fpos.dx - boxBorder, y0: autoY + fpos.dy - boxBorder, x1: autoX + fpos.dx + boxW + boxBorder, y1: autoY + fpos.dy + boxH + boxBorder });
      } else {
        /* sama strzałka: „ogon” pionowo pod kotwicą */
        autoX = px;
        autoY = tipY + dropStep;
      }
      items.push({
        kind: 'free',
        key: fr.key,
        id: fr.id,
        ageMonths: fr.ageMonths,
        value: fr.value,
        comment: (fr.comment || '').trim(),
        ownText: false,
        arrow: fr.arrow,
        fs: fr.fs,
        lines: lines,
        px: px,
        py: py,
        tipY: tipY,
        drop: dropStep,
        autoX: autoX,
        autoY: autoY,
        x: autoX + fpos.dx,
        y: autoY + fpos.dy,
        w: boxW,
        h: boxH,
        moved: !!(fpos.dx || fpos.dy),
        posSource: fpos.source
      });
    });
    ctx.restore();
    if (adv.__sharedGrowth) applyDataPositions(ctx, adv, chartType, geom, items);
    return items;
  }

  var geomByContext = {};
  var layoutCache = {};
  var preparingGeometry = false;
  var geometryOwner = null;
  var geometryStamp = '';

  function checkGeometryOwner() {
    if (preparingGeometry) return;
    var adv = w.advancedGrowthData || {};
    var sex = typeof document !== 'undefined' && document.getElementById('sex');
    var stamp = JSON.stringify([adv.measurements, adv.currentAgeMonths, adv.currentHeight, adv.currentWeight,
      adv.motherHeight, adv.fatherHeight, adv.targetHeight,
      sex && sex.value]);
    if (geometryOwner === w.chartCreatorData && geometryStamp === stamp) return;
    Object.keys(geomByContext).forEach(function (key) { delete geomByContext[key]; });
    geometryOwner = w.chartCreatorData;
    geometryStamp = stamp;
  }

  function positionEntry(adv, chartType, key) {
    if (key.charAt(0) !== 'f') return adv.pubLayout && adv.pubLayout[chartType] && adv.pubLayout[chartType][key];
    var list = adv.pubFree && adv.pubFree[chartType] || [];
    for (var i = 0; i < list.length; i++) if (list[i] && 'f' + String(list[i].id) === key) return list[i];
    return null;
  }

  function dataAt(geom, x, y) {
    return {
      ageMonths: ageMinOf(geom) + (x - geom.plotX) * ageSpanOf(geom) / geom.plotW,
      value: geom.minY + (geom.plotY + geom.plotH - y) * (geom.maxY - geom.minY) / geom.plotH
    };
  }

  /* Starszy zapis zawiera piksele. Geometria pochodzi zawsze z prawdziwego
     generatora źródła, również gdy jako pierwszy otwarto drugi rodzaj siatki. */
  function sourceGeometry(context, chartType, adv, currentGeom) {
    if (adv.__readOnlySnapshot) {
      var geometries = adv.__sourceGeometries;
      var source = geometries && geometries[context] && geometries[context][chartType];
      if (!source) throw new Error('Missing source geometry for ' + context + '/' + chartType);
      return source;
    }
    checkGeometryOwner();
    if (context === adv.__creatorContext && !currentGeom.posScale && currentGeom.source !== 'DS') return currentGeom;
    if (geomByContext[context] && geomByContext[context][chartType]) return geomByContext[context][chartType];
    if (preparingGeometry || typeof document === 'undefined') return null;
    var previousContext = creatorContext;
    var previousSuppress = suppressPainting;
    var previousRenderContext = renderContextId;
    var previousRegularRender = regularRenderActive;
    var previousGeom = { height: geomStore.height, weight: geomStore.weight };
    preparingGeometry = true;
    try {
      creatorContext = context;
      buildPreviewCanvases('portrait', true);
    } finally {
      creatorContext = previousContext;
      suppressPainting = previousSuppress;
      renderContextId = previousRenderContext;
      regularRenderActive = previousRegularRender;
      geomStore.height = previousGeom.height;
      geomStore.weight = previousGeom.weight;
      preparingGeometry = false;
    }
    return geomByContext[context] && geomByContext[context][chartType] || null;
  }

  function applyDataPositions(ctx, adv, chartType, geom, items) {
    var g = adv.__growthRoot;
    var ownMap = geom.posScale && adv.pubPosL && adv.pubPosL[chartType];
    items.forEach(function (item) {
      var entry = positionEntry(adv, chartType, item.key);
      if (!entry) return;
      if (entry.legacyPos || entry.positionContext) {
        var legacy = entry.legacyPos;
        var context = legacy ? legacy.context : entry.positionContext;
        var sourceGeom = sourceGeometry(context, chartType, adv, geom);
        if (sourceGeom) {
          var original = legacy && g.legacy && g.legacy[context];
          var sourceAdv = Object.create(adv);
          sourceAdv.__sharedGrowth = false;
          sourceAdv.pubLayout = original ? original.layout : adv.pubLayout;
          sourceAdv.pubFree = original ? original.free : adv.pubFree;
          sourceAdv.pubShared = original ? original.shared : adv.pubShared;
          sourceAdv.pubPosL = null;
          var oldKey = legacy ? legacy.key : item.key;
          var originalItems = computeLayout(ctx, sourceAdv, chartType, sourceGeom);
          var originalItem = originalItems.filter(function (it) { return it.key === oldKey; })[0];
          if (originalItem) {
            if (entry.dx || entry.dy) entry.frame = dataAt(sourceGeom, originalItem.x + originalItem.w / 2, originalItem.y + originalItem.h / 2);
            if (originalItem.bracket && entry.bdy) entry.bracketValue = dataAt(sourceGeom, sourceGeom.plotX, originalItem.yb).value;
            delete entry.legacyPos;
            delete entry.positionContext;
          }
        }
      }
      /* Własny układ poziomy nadal jest świadomym nadpisaniem układu strony. */
      if (ownMap && ownMap[item.key] && typeof ownMap[item.key] === 'object') return;
      if (item.bracket && Number.isFinite(entry.bracketValue)) {
        item.yb = geom.plotY + geom.plotH - (entry.bracketValue - geom.minY) * geom.plotH / (geom.maxY - geom.minY);
        item.bdy = item.yb - item.ybAuto;
        item.py = item.tipY = item.yb;
        item.autoY = item.yb > (item.y1 + item.y2) / 2 ? item.yb + BRACKET_STUB : item.yb - BRACKET_STUB - item.h;
        item.y = item.autoY;
      }
      var frame = entry.frame;
      if (frame && Number.isFinite(frame.ageMonths) && Number.isFinite(frame.value)) {
        item.x = geom.plotX + (frame.ageMonths - ageMinOf(geom)) * geom.plotW / ageSpanOf(geom) - item.w / 2;
        item.y = geom.plotY + geom.plotH - (frame.value - geom.minY) * geom.plotH / (geom.maxY - geom.minY) - item.h / 2;
        item.moved = Math.abs(item.x - item.autoX) > 0.001 || Math.abs(item.y - item.autoY) > 0.001;
      }
    });
    if (adv.__detachedAnnotations) return;
    if (!geom.posScale && geom.source !== 'DS') {
      checkGeometryOwner();
      if (!geomByContext[adv.__creatorContext]) geomByContext[adv.__creatorContext] = {};
      geomByContext[adv.__creatorContext][chartType] = geom;
    }
    if (!layoutCache[adv.__creatorContext]) layoutCache[adv.__creatorContext] = {};
    layoutCache[adv.__creatorContext][chartType] = { root: g, geom: geom, items: items };
  }

  function capturePosition(chartType, key, entry, patch) {
    if (!sharesGrowth(creatorContext) || editingLandscape()) return;
    var movedFrame = Object.prototype.hasOwnProperty.call(patch, 'dx') || Object.prototype.hasOwnProperty.call(patch, 'dy');
    var movedBar = Object.prototype.hasOwnProperty.call(patch, 'bdy');
    if (!movedFrame && !movedBar) return;
    if (movedFrame && patch.dx === undefined && patch.dy === undefined) {
      delete entry.frame;
      delete entry.legacyPos;
      delete entry.positionContext;
      return;
    }
    var cache = layoutCache[creatorContext] && layoutCache[creatorContext][chartType];
    var item = cache && cache.root === regRoot() && cache.items.filter(function (it) { return it.key === key; })[0];
    if (!item) {
      delete entry.frame;
      delete entry.bracketValue;
      delete entry.legacyPos;
      entry.positionContext = creatorContext;
      return;
    }
    if (movedFrame) {
      var dx = Object.prototype.hasOwnProperty.call(patch, 'dx') ? Number(patch.dx) || 0 : item.x - item.autoX;
      var dy = Object.prototype.hasOwnProperty.call(patch, 'dy') ? Number(patch.dy) || 0 : item.y - item.autoY;
      if (!dx && !dy) delete entry.frame;
      else entry.frame = dataAt(cache.geom, item.autoX + dx + item.w / 2, item.autoY + dy + item.h / 2);
    }
    if (movedBar && item.bracket) {
      if (!patch.bdy) delete entry.bracketValue;
      else entry.bracketValue = dataAt(cache.geom, cache.geom.plotX,
        Math.max(cache.geom.plotY, Math.min(cache.geom.plotY + cache.geom.plotH, item.ybAuto + Number(patch.bdy)))).value;
    }
    delete entry.legacyPos;
    delete entry.positionContext;
  }

  /*
   * Rysuje adnotacje na kontekście kanwy. Ramki bez ręcznego przesunięcia
   * rysowane są identycznie jak dotąd (pionowa strzałka pod punktem);
   * ramki przesunięte ręcznie dostają łącznik od środka ramki do punktu
   * pomiaru z grotem przy punkcie. Samodzielne etykiety (arrow:false) mają
   * tylko ramkę; sama strzałka bez treści — linię z grotem do kotwicy.
   */
  function drawItems(ctx, items) {
    if (!items || !items.length) return;
    var boxBorder = lineWidthOf('publicationArrowBoxBorder', 3);
    var arrowLine = lineWidthOf('publicationArrowLine', 6);
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    items.forEach(function (it) {
      ctx.font = 'normal ' + it.fs + 'px sans-serif';
      ctx.lineWidth = arrowLine;
      if (it.bracket) {
        /* klamra: pionowe linie od punktów (z odstępem od kropki) w stronę
           poprzeczki — nad albo pod punktami, zależnie gdzie ją przeciągnięto —
           pozioma spinka, ogonek ze środka do ramki (lub wolnego końca, gdy
           bez tekstu); noga krótsza niż odstęp od kropki jest pomijana */
        ctx.beginPath();
        if (Math.abs(it.yb - it.y1) > TIP_GAP) {
          ctx.moveTo(it.x1, it.yb < it.y1 ? it.y1 - TIP_GAP : it.y1 + TIP_GAP);
          ctx.lineTo(it.x1, it.yb);
        }
        if (Math.abs(it.yb - it.y2) > TIP_GAP) {
          ctx.moveTo(it.x2, it.yb < it.y2 ? it.y2 - TIP_GAP : it.y2 + TIP_GAP);
          ctx.lineTo(it.x2, it.yb);
        }
        ctx.moveTo(it.x1, it.yb);
        ctx.lineTo(it.x2, it.yb);
        var bTx = it.lines.length > 0 ? it.x + it.w / 2 : it.x;
        var bTy = it.lines.length > 0 ? it.y + it.h / 2 : it.y;
        ctx.moveTo(it.px, it.yb);
        ctx.lineTo(bTx, bTy);
        ctx.stroke();
      } else if (it.arrow === false) {
        /* samodzielna etykieta — bez strzałki */
      } else if (!it.moved) {
        ctx.beginPath();
        ctx.moveTo(it.px, it.tipY + HEAD_LEN);
        ctx.lineTo(it.px, it.tipY + it.drop);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(it.px, it.tipY);
        ctx.lineTo(it.px - HEAD_HALF, it.tipY + HEAD_LEN);
        ctx.lineTo(it.px + HEAD_HALF, it.tipY + HEAD_LEN);
        ctx.closePath();
        ctx.fill();
      } else {
        /* Grot „na orbicie”: wierzchołek zawsze w odległości TIP_GAP od punktu,
           po stronie ramki (na promieniu punkt→środek ramki), skierowany w punkt.
           Dzięki temu ramka nad punktem daje grot nad punktem, a ramka idealnie
           w poziomie — poziomą strzałkę, bez łamania linii. */
        var cx = it.x + it.w / 2;
        var cy = it.y + it.h / 2;
        var vx = cx - it.px;
        var vy = cy - it.py;
        var vlen = Math.sqrt(vx * vx + vy * vy);
        var nx = vlen > 0.001 ? vx / vlen : 0;
        var ny = vlen > 0.001 ? vy / vlen : 1;
        var tipX = it.px + nx * TIP_GAP;
        var tipYm = it.py + ny * TIP_GAP;
        var baseX = tipX + nx * HEAD_LEN;
        var baseY = tipYm + ny * HEAD_LEN;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        var wxOff = -ny * HEAD_HALF;
        var wyOff = nx * HEAD_HALF;
        ctx.beginPath();
        ctx.moveTo(tipX, tipYm);
        ctx.lineTo(baseX + wxOff, baseY + wyOff);
        ctx.lineTo(baseX - wxOff, baseY - wyOff);
        ctx.closePath();
        ctx.fill();
      }
      if (it.lines.length > 0) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = boxBorder;
        ctx.beginPath();
        ctx.rect(it.x, it.y, it.w, it.h);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        it.lines.forEach(function (line, li) {
          ctx.fillText(line, it.x + PAD_X, it.y + PAD_Y + li * it.fs * 1.3);
        });
        ctx.restore();
      }
    });
    ctx.restore();
  }

  /*
   * Punkt wejścia generatora (inline_index_07.js). Zapamiętuje geometrię
   * wykresu (potrzebną w kreatorze), a następnie — o ile podgląd kreatora
   * nie wyłączył malowania — rysuje adnotacje do kanwy eksportu.
   */
  var geomStore = {};
  /* P-KREATOR-POZIOM: geometria wykresów strony poziomej we współrzędnych
     całej strony (pole wykresu przesunięte o miejsce kolumny na stronie)
     z prostokątem kolumny (clip) — dla podglądu Kreatora poziomego. */
  var geomStoreL = {};
  var suppressPainting = false;

  /* Geometria pola wykresu na stronie poziomej: skala przesunięć względem
     pola wykresu w pionie (layout.refPlot) i — gdy znane jest miejsce
     kolumny — kopia we współrzędnych strony do geomStoreL. */
  function landscapeGeom(plotGeom, chartType, layout) {
    var ref = layout.refPlot || {};
    plotGeom.posScale = {
      x: ref.width > 0 ? plotGeom.plotW / ref.width : 1,
      y: ref.height > 0 ? plotGeom.plotH / ref.height : 1
    };
    var o = layout.origins && layout.origins[chartType];
    if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
    var page = {};
    Object.keys(plotGeom).forEach(function (k) { page[k] = plotGeom[k]; });
    page.plotX = plotGeom.plotX + o.x;
    page.plotY = plotGeom.plotY + o.y;
    page.clip = { x: o.x, y: o.y, w: layout.width, h: layout.height };
    geomStoreL[chartType] = page;
  }

  function drawAnnotations(ctx, geom) {
    if (!ctx || !geom || !geom.chartType) return;
    /* Kontekst malowania wynika z trybu renderu: siatki publikacyjne czytają
       magazyn karty (pubLayout/pubFree); generator stron OLAF/WHO przekazuje
       ctxId w geometrii ('olaf' albo null = strona bez kontekstu kreatora,
       np. WHO — wtedy nie rysujemy i nie nadpisujemy geometrii); ścieżka
       Palczewskiej 1–18 (bez ctxId) → magazyn zwykłej siatki. Pusty magazyn
       = nic do narysowania. */
    var renderCtx;
    if (geom.ctxId !== undefined) {
      /* strony z budowniczego OLAF/WHO nigdy nie są publikacyjne — ctxId
         rozstrzyga, nawet gdy tryb publikacji jest gdzieś włączony */
      renderCtx = geom.ctxId;
    } else {
      renderCtx = w.publicationCharts ? 'pub' : 'palRegular';
    }
    if (!renderCtx) return;
    var plotGeom = {
      plotX: geom.plotX, plotY: geom.plotY, plotW: geom.plotW, plotH: geom.plotH,
      minY: geom.minY, maxY: geom.maxY,
      ageMin: Number.isFinite(geom.ageMin) ? geom.ageMin : undefined,
      ageMax: Number.isFinite(geom.ageMax) ? geom.ageMax : undefined
    };
    if (geom.source === 'DS') plotGeom.source = 'DS';
    /* P-PAL-POZIOM: strona A4 poziomo rysuje wykres na mniejszym polu niż podgląd
       kreatora. Taki render (transient) maluje adnotacje we własnej geometrii,
       ale nie nadpisuje geometrii podglądu — inaczej klikanie w podgląd po
       wygenerowaniu PDF trafiałoby obok punktów. P-KREATOR-POZIOM: geometria
       strony poziomej trafia do osobnego magazynu geomStoreL, a przesunięcia
       ramek czyta z położeń poziomu (framePos). */
    if (geom.layout && geom.layout.format === 'landscape') landscapeGeom(plotGeom, geom.chartType, geom.layout);
    if (!geom.transient) geomStore[geom.chartType] = plotGeom;
    if (sharesGrowth(renderCtx) && !plotGeom.posScale && geom.source !== 'DS') {
      checkGeometryOwner();
      if (!geomByContext[renderCtx]) geomByContext[renderCtx] = {};
      geomByContext[renderCtx][geom.chartType] = plotGeom;
    }
    if (suppressPainting) return;
    var adv = geom.growthData || w.advancedGrowthData;
    if (!adv) return;
    // Resolving legacy positions can write to the annotation store. During
    // export those writes belong to this render, with the usual PDF geometry.
    var options = STORE_CONTEXTS[renderCtx] ? { root: copyData(w.chartCreatorData || {}) } : undefined;
    var items = computeLayout(ctx, advForContext(adv, renderCtx, options), geom.chartType, plotGeom);
    drawItems(ctx, items);
  }

  /* ══════════════ Synchronizacja z polami karty (źródło prawdy: DOM) ══════════════ */

  function rowAgeMonths(row) {
    var yEl = row.querySelector('.adv-age-years');
    var mEl = row.querySelector('.adv-age-months');
    var y = yEl ? parseFloat(yEl.value) : NaN;
    var m = mEl ? parseFloat(mEl.value) : NaN;
    if (isNaN(y) && isNaN(m)) return NaN;
    return Math.round((isNaN(y) ? 0 : y) * 12 + (isNaN(m) ? 0 : m));
  }

  function findMeasurementRow(ageMonths) {
    var rows = document.querySelectorAll('#advMeasurements .measure-row');
    var target = Math.round(ageMonths);
    for (var i = 0; i < rows.length; i++) {
      if (rowAgeMonths(rows[i]) === target) return rows[i];
    }
    return null;
  }

  function dispatchOn(el, type) {
    try { el.dispatchEvent(new Event(type, { bubbles: true })); } catch (e) { /* ignore */ }
  }

  function recalc() {
    try { if (typeof w.calculateGrowthAdvanced === 'function') w.calculateGrowthAdvanced(); } catch (e) { /* ignore */ }
  }

  var lastCreatorSaveSignature = null;

  function creatorSaveSignature() {
    var adv = w.advancedGrowthData || {};
    try {
      return JSON.stringify([w.chartCreatorData || null, adv.pubLayout, adv.pubFree, adv.pubOptions]);
    } catch (e) { return null; }
  }

  function scheduleSave() {
    try { if (typeof w.vildaPersistScheduleSave === 'function') w.vildaPersistScheduleSave(); } catch (e) { /* ignore */ }
    var signature = creatorSaveSignature();
    if (signature !== null && signature !== lastCreatorSaveSignature) {
      lastCreatorSaveSignature = signature;
      try { document.dispatchEvent(new w.CustomEvent('vilda:centile-creator-changed')); } catch (e2) { /* ignore */ }
    }
  }

  function setArrowEnabled(point, enabled) {
    if (creatorContext !== 'pub') {
      /* kontekst zwykłej siatki: wpis w magazynie centralnym, bez dotykania
         checkboxów strzałek karty zaawansowanej */
      var rs = regRoot();
      var rk = arrowKey(point.kind, point.ageMonths);
      if (enabled) {
        if (!rs.shared[rk] || typeof rs.shared[rk] !== 'object') rs.shared[rk] = { on: 1 };
      } else {
        delete rs.shared[rk];
      }
      scheduleSave();
      return;
    }
    if (point.kind === 'cur') {
      var cb = document.getElementById('advCurrentArrowEnable');
      if (cb && !!cb.checked !== !!enabled) {
        cb.checked = !!enabled;
        dispatchOn(cb, 'change');
      }
    } else {
      var row = findMeasurementRow(point.ageMonths);
      var rcb = row ? row.querySelector('.adv-arrow-enable') : null;
      if (rcb && !!rcb.checked !== !!enabled) {
        rcb.checked = !!enabled;
        dispatchOn(rcb, 'change');
      }
    }
    recalc();
    scheduleSave();
  }

  function setArrowComment(point, text) {
    if (creatorContext !== 'pub') {
      var rs = regRoot();
      var rk = arrowKey(point.kind, point.ageMonths);
      var re = rs.shared[rk];
      if (!re || typeof re !== 'object') re = rs.shared[rk] = { on: 1 };
      re.txt = String(text || '');
      scheduleSave();
      return;
    }
    var input;
    if (point.kind === 'cur') {
      input = document.getElementById('advCurrentArrowComment');
    } else {
      var row = findMeasurementRow(point.ageMonths);
      input = row ? row.querySelector('.adv-arrow-comment') : null;
    }
    if (input) {
      input.value = text;
      dispatchOn(input, 'input');
    }
    recalc();
    scheduleSave();
  }

  function layoutStore() {
    if (creatorContext !== 'pub') return regRoot().layout;
    var adv = w.advancedGrowthData;
    if (!adv || typeof adv !== 'object') return null;
    if (!adv.pubLayout || typeof adv.pubLayout !== 'object') adv.pubLayout = {};
    if (!adv.pubLayout.height || typeof adv.pubLayout.height !== 'object') adv.pubLayout.height = {};
    if (!adv.pubLayout.weight || typeof adv.pubLayout.weight !== 'object') adv.pubLayout.weight = {};
    return adv.pubLayout;
  }

  /*
   * Scala łatkę z wpisem nadpisań ({dx,dy,en,txt}); wartość undefined usuwa
   * pole. Wpis znika, gdy nie zostaje w nim nic znaczącego (zerowe przesunięcie,
   * brak ukrycia, brak własnej treści).
   */
  function updateOverride(chartType, key, patch) {
    var store = layoutStore();
    if (!store) return;
    var ov = store[chartType][key];
    if (!ov || typeof ov !== 'object') ov = store[chartType][key] = {};
    Object.keys(patch).forEach(function (k) {
      if (patch[k] === undefined) delete ov[k];
      else ov[k] = patch[k];
    });
    capturePosition(chartType, key, ov, patch);
    if (!ov.dx) delete ov.dx;
    if (!ov.dy) delete ov.dy;
    if (ov.en !== 0) delete ov.en;
    if (typeof ov.txt !== 'string') delete ov.txt;
    if (!(Number(ov.fs) > 0) || Number(ov.fs) === FONT_PX) delete ov.fs;
    if (!Object.keys(ov).length) delete store[chartType][key];
  }

  /* ── Położenia ramek strony poziomej (P-KREATOR-POZIOM, wariant C) ──
     editLayout ustawia Kreator: 'landscape', gdy edytowana jest strona A4
     poziomo zwykłej siatki 1–18 lat. Wtedy przeciąganie zapisuje położenie
     tylko do posL, a pion zostaje nietknięty. */
  var editLayout = 'portrait';

  function editingLandscape() {
    return editLayout === 'landscape' && creatorContext === 'palRegular';
  }

  function posLStore() {
    var s = documentRoot(creatorContext);
    if (!s.posL || typeof s.posL !== 'object') s.posL = {};
    if (!s.posL.height || typeof s.posL.height !== 'object') s.posL.height = {};
    if (!s.posL.weight || typeof s.posL.weight !== 'object') s.posL.weight = {};
    return s.posL;
  }

  /* Przesunięcie z pionu dla klucza adnotacji (punkt pomiaru albo wolna). */
  function portraitPos(chartType, key) {
    var out = { dx: 0, dy: 0, bdy: 0 };
    var src = null;
    if (key.charAt(0) === 'f') {
      var free = freeStore();
      var list = free && Array.isArray(free[chartType]) ? free[chartType] : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && 'f' + String(list[i].id) === key) { src = list[i]; break; }
      }
    } else {
      var store = layoutStore();
      src = store && store[chartType] ? store[chartType][key] : null;
    }
    if (src && typeof src === 'object') {
      ['dx', 'dy', 'bdy'].forEach(function (k) {
        if (Number.isFinite(Number(src[k]))) out[k] = Number(src[k]);
      });
    }
    return out;
  }

  /* Skala pól wykresu poziom/pion z geometrii strony poziomej (podgląd
     Kreatora poziomego buduje ją przed pierwszą edycją). */
  function landscapeScale(chartType) {
    var g = geomStoreL[chartType];
    return g && g.posScale ? g.posScale : { x: 1, y: 1 };
  }

  /* Zapis położenia w poziomie. Pierwszy zapis klucza kopiuje bieżące
     (przeliczone z pionu) położenie, żeby np. przeciągnięcie samej poprzeczki
     klamry nie przestawiło jej ramki. Wpis zostaje także z zerami — oznacza
     „automatyczne w poziomie”, niezależnie od przesunięcia w pionie. */
  function writePos(chartType, key, patch) {
    var store = posLStore();
    var cur = store[chartType][key];
    if (!cur || typeof cur !== 'object') {
      var p = portraitPos(chartType, key);
      var s = landscapeScale(chartType);
      var cache = layoutCache[creatorContext] && layoutCache[creatorContext][chartType];
      var item = cache && cache.root === regRoot() && cache.geom.posScale
        && cache.items.filter(function (it) { return it.key === key; })[0];
      cur = store[chartType][key] = {
        dx: item ? item.x - item.autoX : Math.round(p.dx * s.x),
        dy: item ? item.y - item.autoY : Math.round(p.dy * s.y),
        bdy: item ? item.bdy || 0 : Math.round(p.bdy * s.y)
      };
    }
    Object.keys(patch).forEach(function (k) { cur[k] = patch[k]; });
    ['dx', 'dy', 'bdy'].forEach(function (k) {
      if (!cur[k]) delete cur[k];
    });
  }

  function setOffset(chartType, key, dx, dy) {
    if (editingLandscape()) {
      writePos(chartType, key, { dx: Math.round(dx), dy: Math.round(dy) });
      return;
    }
    updateOverride(chartType, key, { dx: Math.round(dx), dy: Math.round(dy) });
  }

  function setChartHidden(chartType, key, hidden) {
    updateOverride(chartType, key, { en: hidden ? 0 : undefined });
  }

  function setChartText(chartType, key, txt) {
    updateOverride(chartType, key, { txt: typeof txt === 'string' ? txt : undefined });
  }

  function clearAnnotationOverrides(key) {
    ['height', 'weight'].forEach(function (c) {
      updateOverride(c, key, { en: undefined, txt: undefined, fs: undefined });
    });
  }

  /* ── Przełączniki elementów siatki per wydruk ──
     Kontekst 'pub': magazyn w danych karty (pubOptions). Kontekst 'palRegular':
     magazyn centralny (chartCreatorData.palRegular.options). Poza kreatorem
     i trybami renderu (kontekst 'default') isElementEnabled zwraca wartości
     domyślne, czyli dokładnie dotychczasowe zachowanie zwykłych siatek —
     dzięki temu helpery widoczności mogą pytać kreator bezwarunkowo.
     Wartości startowe trzech opcji widoczności są przepisywane z globalnych
     flag Ustawień. Ramka podsumowania: publikacja domyślnie wyłączona
     (jak dotychczas), zwykła siatka domyślnie włączona (jak dotychczas). */

  var PUB_OPTION_DEFS = [
    { key: 'patientName', label: 'Wiersz „Patient” (imię i nazwisko)', regLabel: 'Imię i nazwisko w nagłówku', group: 'header' },
    { key: 'parentsHeader', label: 'Wzrosty rodziców i MPH w nagłówku', group: 'header' },
    { key: 'footer', label: 'Stopka „Data source …” (źródło danych)', regLabel: 'Stopka „wagaiwzrost.pl”', group: 'header' },
    { key: 'mph', label: 'Romb MPH na siatce', group: 'chart' },
    { key: 'boneAge', label: 'Znaczniki wieku kostnego', group: 'chart' },
    { key: 'bandReference', label: 'Linie odniesienia kanału centylowego', group: 'chart' },
    { key: 'heightLabel', label: 'Etykieta przy ostatnim pomiarze wzrostu', group: 'chart' },
    { key: 'weightLabel', label: 'Etykieta przy ostatnim pomiarze wagi', group: 'chart' },
    { key: 'summary', label: 'Ramka podsumowania', group: 'chart' }
  ];

  /* Flaga renderu zwykłej siatki Palczewskiej 1–18 — ustawiana przez generator
     (ze w inline_index_07.js) na czas budowy kanw, żeby bramki elementów
     wiedziały, że mają czytać opcje kontekstu zwykłego. */
  var regularRenderActive = false;

  /* Kontekst renderu ustawiany przez budowniczego stron OLAF/WHO
     (buildCentilePageCanvas): 'olaf' na czas budowy strony OLAF, null dla
     stron bez kontekstu kreatora. Bramki elementów strony czytają przez to
     opcje właściwego kontekstu. */
  var renderContextId = null;

  function defaultOptionValue(name, ctxId) {
    if (name === 'summary') return ctxId === 'palRegular' || ctxId === 'olaf' || ctxId === 'palInfant';
    /* surowe flagi globalne (nie helpery — te pytają z powrotem kreator,
       co dałoby rekurencję) */
    if (name === 'bandReference') return !(w.centileShowBandReference === false);
    if (name === 'heightLabel') return !(w.centileShowHeightValueLabel === false);
    if (name === 'weightLabel') return !(w.centileShowWeightValueLabel === false);
    return true;
  }

  /* Kontekst, którego opcje obowiązują w tej chwili: otwarty kreator ma
     pierwszeństwo (jego podglądy budują się z przypiętą flagą), potem tryb
     publikacji, potem trwający render zwykłej siatki Palczewskiej. */
  function optionsContext() {
    if (ui) return creatorContext === 'pub' ? 'pub' : creatorContext;
    if (renderContextId) return renderContextId;
    if (w.publicationCharts) return 'pub';
    if (regularRenderActive) return 'palRegular';
    return 'default';
  }

  /*
   * Publiczne: czy element siatki jest włączony w tym wydruku. Wołane przez
   * generator (inline_index_07.js) i helpery widoczności rdzenia
   * (inline_index_03.js); poza kreatorem i trybami renderu zwraca domyślne
   * wartości globalne (zachowanie dotychczasowe).
   */
  function isElementEnabled(name) {
    var ctxId = optionsContext();
    if (STORE_CONTEXTS[ctxId]) {
      /* czytaj bez tworzenia magazynu — zwykły render nie może zostawiać
         śladów w danych użytkowników, którzy kreatora nie używają */
      var cc = w.chartCreatorData;
      var o2 = cc && cc[ctxId] && cc[ctxId].options;
      if (o2 && typeof o2 === 'object' && Object.prototype.hasOwnProperty.call(o2, name)) return o2[name] !== false;
      return defaultOptionValue(name, ctxId);
    }
    if (ctxId === 'pub') {
      var adv = w.advancedGrowthData;
      var o = adv && adv.pubOptions;
      if (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, name)) return o[name] !== false;
      return defaultOptionValue(name, 'pub');
    }
    return defaultOptionValue(name, 'default');
  }

  function snapshotElementEnabled(name, ctxId, root) {
    var options = root && root[ctxId] && root[ctxId].options;
    if (options && Object.prototype.hasOwnProperty.call(options, name)) return options[name] !== false;
    return defaultOptionValue(name, ctxId);
  }

  function setOption(name, value) {
    if (creatorContext !== 'pub') {
      var s = documentRoot(creatorContext);
      if (!s.options || typeof s.options !== 'object') {
        s.options = {};
        PUB_OPTION_DEFS.forEach(function (d) { s.options[d.key] = defaultOptionValue(d.key, creatorContext); });
      }
      s.options[name] = !!value;
      return;
    }
    var adv = w.advancedGrowthData;
    if (!adv || typeof adv !== 'object') return;
    if (!adv.pubOptions || typeof adv.pubOptions !== 'object') {
      adv.pubOptions = {};
      PUB_OPTION_DEFS.forEach(function (d) { adv.pubOptions[d.key] = defaultOptionValue(d.key, 'pub'); });
    }
    adv.pubOptions[name] = !!value;
  }

  /* ── Magazyn adnotacji wolnych (pubFree) ── */

  function freeStore() {
    if (creatorContext !== 'pub') return regRoot().free;
    var adv = w.advancedGrowthData;
    if (!adv || typeof adv !== 'object') return null;
    if (!adv.pubFree || typeof adv.pubFree !== 'object') adv.pubFree = {};
    if (!Array.isArray(adv.pubFree.height)) adv.pubFree.height = [];
    if (!Array.isArray(adv.pubFree.weight)) adv.pubFree.weight = [];
    return adv.pubFree;
  }

  function addFree(chartType, data) {
    var store = freeStore();
    if (!store) return null;
    var maxId = 0;
    ['height', 'weight'].forEach(function (c) {
      store[c].forEach(function (f) {
        if (f && Number(f.id) > maxId) maxId = Number(f.id);
      });
    });
    var item;
    if (data.br) {
      item = {
        id: maxId + 1,
        br: 1,
        a1: Math.round(toNum(data.a1)),
        a2: Math.round(toNum(data.a2)),
        txt: typeof data.txt === 'string' ? data.txt : '',
        fs: Number(data.fs) > 0 ? Number(data.fs) : FONT_PX
      };
    } else {
      item = {
        id: maxId + 1,
        ageMonths: Math.round(data.ageMonths * 10) / 10,
        value: Math.round(data.value * 10) / 10,
        txt: typeof data.txt === 'string' ? data.txt : '',
        arrow: data.arrow !== false,
        fs: Number(data.fs) > 0 ? Number(data.fs) : FONT_PX
      };
    }
    store[chartType].push(item);
    return item.id;
  }

  function updateFree(chartType, id, patch) {
    var store = freeStore();
    if (!store) return;
    var item = null;
    for (var i = 0; i < store[chartType].length; i++) {
      if (store[chartType][i] && store[chartType][i].id === id) { item = store[chartType][i]; break; }
    }
    if (!item) return;
    /* w Kreatorze poziomym położenie trafia do posL, treść — do wpisu */
    var posPatch = null;
    if (editingLandscape()) {
      ['dx', 'dy', 'bdy'].forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(patch, k)) return;
        if (!posPatch) posPatch = {};
        posPatch[k] = patch[k];
      });
    }
    Object.keys(patch).forEach(function (k) {
      if (posPatch && Object.prototype.hasOwnProperty.call(posPatch, k)) return;
      if (patch[k] === undefined) delete item[k];
      else item[k] = patch[k];
    });
    if (!posPatch) capturePosition(chartType, 'f' + String(item.id), item, patch);
    if (!item.dx) delete item.dx;
    if (!item.dy) delete item.dy;
    if (!item.bdy) delete item.bdy;
    if (posPatch) writePos(chartType, 'f' + String(item.id), posPatch);
  }

  function removeFree(chartType, id) {
    var store = freeStore();
    if (!store) return;
    store[chartType] = store[chartType].filter(function (f) { return f && f.id !== id; });
    /* identyfikator wolnej adnotacji może wrócić przy następnym dodaniu —
       jej położenie w poziomie nie może przejść na nową adnotację */
    if (creatorContext !== 'pub') {
      var root = w.chartCreatorData;
      var presentation = root && root[sharesGrowth(creatorContext) ? 'palRegular' : creatorContext];
      var posL = presentation && presentation.posL;
      if (posL && posL[chartType] && typeof posL[chartType] === 'object') delete posL[chartType]['f' + String(id)];
    }
  }

  /* „Przywróć układ automatyczny” cofa tylko położenia ramek na aktywnej
     siatce (także wolnych adnotacji) — ukrycia i osobne treści zostają.
     W Kreatorze poziomym cofa tylko położenia strony poziomej: każda ramka
     dostaje własne położenie zerowe (automatyczne), pion zostaje bez zmian. */
  function resetLayout(chartType) {
    if (editingLandscape()) {
      var pos = posLStore();
      pos[chartType] = {};
      var lay = layoutStore();
      Object.keys((lay && lay[chartType]) || {}).forEach(function (key) {
        var ov = lay[chartType][key];
        if (ov && (ov.dx || ov.dy || ov.frame)) pos[chartType][key] = {};
      });
      var fr = freeStore();
      ((fr && fr[chartType]) || []).forEach(function (f) {
        if (f && (f.dx || f.dy || f.bdy || f.frame || Number.isFinite(f.bracketValue))) pos[chartType]['f' + String(f.id)] = {};
      });
      return;
    }
    var store = layoutStore();
    if (!store) return;
    Object.keys(store[chartType]).forEach(function (key) {
      updateOverride(chartType, key, { dx: undefined, dy: undefined, frame: undefined, legacyPos: undefined, positionContext: undefined });
    });
    var free = freeStore();
    if (free) {
      free[chartType].forEach(function (f) {
        if (f) {
          delete f.dx; delete f.dy; delete f.bdy;
          delete f.frame; delete f.bracketValue; delete f.legacyPos; delete f.positionContext;
        }
      });
    }
  }

  /* ══════════════ Interaktywny kreator (panel inline w karcie) ══════════════ */

  var ui = null;

  /*
   * Globalny arkusz aplikacji stylizuje wszystkie <button> (width:100%,
   * margin-top, tło turkusowe), a liquid glass (ios26-v2.css) przemalowuje je
   * regułą `.liquid-ios26 button{background:#fff3!important;...}` — style
   * inline przegrywają z !important. Dlatego moduł wstrzykuje własny arkusz
   * z selektorami o wyższej specyficzności (#vilda-pub-creator-overlay .pubc-*)
   * i !important — tak samo robią inne funkcje aplikacji (np. przyciski kart
   * mają dedykowane reguły w ios26-v2.css).
   */
  var BTN_BASE = 'width:auto;margin:0;box-shadow:none;font-family:inherit;line-height:1.2;cursor:pointer;';

  var STYLE_ID = 'vilda-pub-creator-style';

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    var css =
      '#openPublicationCreatorBtn{background:' + GRADIENT + '!important;color:#fff!important;' +
      'border:none!important;border-radius:8px!important;box-shadow:none!important;' +
      'backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;margin:0!important}' +
      '#' + OVERLAY_ID + ' button{width:auto!important;margin:0!important;box-shadow:none!important;' +
      'backdrop-filter:none!important;-webkit-backdrop-filter:none!important;transition:none!important}' +
      '#' + OVERLAY_ID + ' .pubc-primary{background:' + GRADIENT + '!important;color:#fff!important;border:none!important;border-radius:8px!important}' +
      '#' + OVERLAY_ID + ' .pubc-outline{background:#ffffff!important;color:' + COLORS.primary + '!important;border:1.5px solid ' + COLORS.primary + '!important;border-radius:8px!important}' +
      '#' + OVERLAY_ID + ' .pubc-neutral{background:#ffffff!important;color:' + COLORS.text + '!important;border:1px solid ' + COLORS.border + '!important;border-radius:8px!important}' +
      '#' + OVERLAY_ID + ' .pubc-danger{background:#ffffff!important;color:' + COLORS.danger + '!important;border:1px solid ' + COLORS.danger + '!important;border-radius:8px!important}' +
      '#' + OVERLAY_ID + ' .pubc-ghost{background:transparent!important;color:' + COLORS.muted + '!important;border:none!important;border-radius:8px!important}' +
      '#' + OVERLAY_ID + ' .pubc-tab{background:#ffffff!important;color:' + COLORS.text + '!important;border:1px solid ' + COLORS.border + '!important;border-radius:999px!important}' +
      '#' + OVERLAY_ID + ' .pubc-tab[aria-selected="true"]{background:' + COLORS.primary + '!important;color:#ffffff!important;border-color:' + COLORS.primary + '!important}' +
      '#' + OVERLAY_ID + ' .pubc-tool[aria-pressed="true"]{background:' + COLORS.primary + '!important;color:#ffffff!important;border-color:' + COLORS.primary + '!important}' +
      '#' + OVERLAY_ID + ' select{background:#ffffff!important;color:' + COLORS.text + '!important;border:1px solid ' + COLORS.border + '!important;border-radius:6px!important;width:auto!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
      /* Lista adnotacji pod siatką (wiersze zamiast chipów) */
      '#' + OVERLAY_ID + ' .pubc-list{border:1px solid ' + COLORS.border + ';border-radius:10px;overflow:hidden;background:#ffffff;text-align:left}' +
      '#' + OVERLAY_ID + ' .pubc-list-head{display:flex;align-items:center;gap:.6rem;padding:.45rem .75rem;background:' + COLORS.card + ';border-bottom:1px solid ' + COLORS.border + ';font-size:.78rem}' +
      '#' + OVERLAY_ID + ' .pubc-cnt{font-weight:700;color:' + COLORS.primary + '}' +
      '#' + OVERLAY_ID + ' .pubc-hint{margin-left:auto;color:' + COLORS.muted + ';font-size:.72rem}' +
      '#' + OVERLAY_ID + ' .pubc-lrow{display:grid;grid-template-columns:4.6rem 7.4rem 1fr auto;gap:.6rem;align-items:center;padding:.4rem .75rem;border-bottom:1px solid #e4ecec;font-size:.8rem;cursor:pointer;background:#ffffff}' +
      '#' + OVERLAY_ID + ' .pubc-lrow:last-child{border-bottom:none}' +
      '#' + OVERLAY_ID + ' .pubc-lrow:hover{background:rgba(0,131,141,.06)}' +
      '#' + OVERLAY_ID + ' .pubc-lrow.pubc-selected{background:rgba(0,131,141,.11);box-shadow:inset 3px 0 0 ' + COLORS.primary + '}' +
      '#' + OVERLAY_ID + ' .pubc-lage{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap;color:' + COLORS.text + '}' +
      '#' + OVERLAY_ID + ' .pubc-ltype{display:inline-flex;align-items:center;gap:5px;font-size:.72rem;color:' + COLORS.muted + ';white-space:nowrap}' +
      '#' + OVERLAY_ID + ' .pubc-lic{width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:.62rem;font-weight:800;color:#fff;background:' + COLORS.primary + ';flex:0 0 auto}' +
      '#' + OVERLAY_ID + ' .pubc-lic-free{background:' + COLORS.secondary + '}' +
      '#' + OVERLAY_ID + ' .pubc-lic-label{background:#607d8b}' +
      '#' + OVERLAY_ID + ' .pubc-ltxt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:' + COLORS.text + '}' +
      '#' + OVERLAY_ID + ' .pubc-lempty{color:' + COLORS.muted + ';font-style:italic}' +
      '#' + OVERLAY_ID + ' .pubc-lbadge{border:1px solid currentColor;border-radius:999px;padding:0 6px;font-size:.62rem;font-weight:700;white-space:nowrap;margin-left:6px}' +
      '#' + OVERLAY_ID + ' .pubc-lacts{display:inline-flex;gap:2px}' +
      '#' + OVERLAY_ID + ' .pubc-lacts button{border:none!important;background:transparent!important;color:' + COLORS.muted + '!important;font-size:.85rem;padding:2px 6px!important;border-radius:6px!important;line-height:1;cursor:pointer}' +
      '#' + OVERLAY_ID + ' .pubc-lacts button:hover{background:rgba(0,0,0,.06)!important;color:' + COLORS.text + '!important}' +
      '#' + OVERLAY_ID + ' .pubc-lsub{padding:.3rem .75rem;font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;color:' + COLORS.muted + ';background:#fafcfc;border-bottom:1px solid #e4ecec}' +
      '#' + OVERLAY_ID + ' .pubc-lhidden{color:' + COLORS.muted + '}' +
      '#' + OVERLAY_ID + ' .pubc-lhidden .pubc-ltxt{color:' + COLORS.muted + ';text-decoration:line-through}' +
      '#' + OVERLAY_ID + ' .pubc-lmsg{padding:.55rem .75rem;font-size:.82rem;color:' + COLORS.muted + ';font-style:italic}' +
      /* Rozwijany panel elementów siatki */
      '#' + OVERLAY_ID + ' .pubc-opts{flex:0 0 auto;overflow:hidden;max-height:0;opacity:0;background:#ffffff;border-bottom:1px solid transparent;transform:translateY(-4px);transition:max-height .3s ease,opacity .22s ease,transform .3s ease,border-color .3s ease}' +
      '#' + OVERLAY_ID + ' .pubc-opts.pubc-opts-open{opacity:1;transform:translateY(0);border-bottom-color:' + COLORS.border + '}' +
      '@media (prefers-reduced-motion: reduce){#' + OVERLAY_ID + ' .pubc-opts{transition:none;transform:none}}' +
      /* Przełącznik „Układ” (strona A4 poziomo zwykłej siatki 1–18 lat) */
      '#' + OVERLAY_ID + ' .pubc-seg{display:inline-flex;align-items:stretch;gap:0.3rem;flex-wrap:nowrap}' +
      '#' + OVERLAY_ID + ' .pubc-seg-label{align-self:center;font-size:0.76rem;color:' + COLORS.muted + ';margin-right:0.1rem}' +
      '@media (max-width:640px){' +
      '#' + OVERLAY_ID + ' .pubc-long{display:none}' +
      '#' + OVERLAY_ID + ' .pubc-lrow{grid-template-columns:4.2rem 1fr auto;grid-template-areas:"age txt acts" "age type acts"}' +
      '#' + OVERLAY_ID + ' .pubc-lrow .pubc-lage{grid-area:age}' +
      '#' + OVERLAY_ID + ' .pubc-lrow .pubc-ltype{grid-area:type}' +
      '#' + OVERLAY_ID + ' .pubc-lrow .pubc-ltxt{grid-area:txt}' +
      '#' + OVERLAY_ID + ' .pubc-lrow .pubc-lacts{grid-area:acts}' +
      '}';
    var styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = css;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  var ZOOM_MIN = 0.5;
  var ZOOM_MAX = 3;
  var ZOOM_STEP = 0.25;

  /* Promień magnesu w pikselach EKRANU — przeliczany na piksele kanwy wg
     aktualnego powiększenia, żeby siła przyciągania była stała wizualnie. */
  var SNAP_DISPLAY_PX = 8;

  /*
   * Magnetyczne przyciąganie przeciąganej ramki (czysta funkcja — testowana
   * jednostkowo). Przyjmuje element układu (autoX/autoY/w/h + px/py punktu),
   * proponowane przesunięcie {dx,dy} i próg w px kanwy. Zwraca skorygowane
   * przesunięcie oraz flagi aktywnych magnesów:
   *  - auto: ramka blisko pozycji automatycznej → wraca dokładnie do niej,
   *  - v:    środek ramki blisko pionu przez punkt → idealnie pionowa strzałka,
   *  - h:    środek ramki blisko poziomu przez punkt → idealnie pozioma strzałka.
   */
  function applySnap(item, dx, dy, threshold) {
    var out = { dx: dx, dy: dy, v: false, h: false, auto: false };
    if (!item || !(threshold > 0)) return out;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
      out.dx = 0;
      out.dy = 0;
      out.auto = true;
      return out;
    }
    var centerX = item.autoX + item.w / 2 + dx;
    if (Math.abs(centerX - item.px) < threshold) {
      out.dx = item.px - (item.autoX + item.w / 2);
      out.v = true;
    }
    var centerY = item.autoY + item.h / 2 + dy;
    if (Math.abs(centerY - item.py) < threshold) {
      out.dy = item.py - (item.autoY + item.h / 2);
      out.h = true;
    }
    return out;
  }

  /* Blokada przewijania strony pod pełnoekranowym kreatorem — wariant odporny
     na iOS Safari: body zostaje przypięte w miejscu, pozycję przywracamy przy
     zamknięciu. */
  var savedScrollY = 0;

  function lockBodyScroll() {
    try {
      savedScrollY = window.scrollY || window.pageYOffset || 0;
      var b = document.body;
      b.style.position = 'fixed';
      b.style.top = (-savedScrollY) + 'px';
      b.style.left = '0';
      b.style.right = '0';
      b.style.width = '100%';
      b.style.overflow = 'hidden';
    } catch (e) { /* ignore */ }
  }

  function unlockBodyScroll() {
    try {
      var b = document.body;
      b.style.position = '';
      b.style.top = '';
      b.style.left = '';
      b.style.right = '';
      b.style.width = '';
      b.style.overflow = '';
      window.scrollTo(0, savedScrollY || 0);
    } catch (e) { /* ignore */ }
  }

  function el(tag, css, attrs, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    if (text !== null && text !== undefined) n.textContent = text;
    return n;
  }

  function append(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }

  /* Moduł strony A4 poziomo (vilda_centile_landscape.js) — gdy jest załadowany. */
  function landscapeModule() {
    var L = w.VildaCentileLandscape;
    return L && typeof L.buildPage === 'function' && typeof L.readLayout === 'function' ? L : null;
  }

  /* Układ PDF zwykłej siatki 1–18 lat wybrany przez użytkownika (ten sam
     wybór co przełącznik „Układ PDF” pod przyciskiem siatki). */
  function preferredLayout() {
    var L = landscapeModule();
    if (!L) return 'portrait';
    try {
      return L.readLayout() === L.LAYOUT_LANDSCAPE ? 'landscape' : 'portrait';
    } catch (e) {
      return 'portrait';
    }
  }

  function buildPreviewCanvases(layout, generalGeometry) {
    if (creatorDs && !generalGeometry) {
      var dsPage;
      suppressPainting = true;
      try { dsPage = buildDsPageCanvas(); }
      finally { suppressPainting = false; }
      if (!dsPage) return null;
      var dsCopy = document.createElement('canvas');
      dsCopy.width = dsPage.width; dsCopy.height = dsPage.height;
      dsCopy.getContext('2d').drawImage(dsPage, 0, 0);
      return { height: dsPage, weight: dsCopy };
    }
    var ageEl = document.getElementById('age');
    var ageMEl = document.getElementById('ageMonths');
    var sexEl = document.getElementById('sex');
    var wtEl = document.getElementById('weight');
    var htEl = document.getElementById('height');
    if (!ageEl || !sexEl) return null;
    var months = Math.round((parseFloat(ageEl.value) || 0) * 12 + (ageMEl && parseFloat(ageMEl.value) || 0));
    var sex = sexEl.value === 'M' ? 'M' : 'F';
    var wt = wtEl ? parseFloat(wtEl.value) : NaN;
    var ht = htEl ? parseFloat(htEl.value) : NaN;
    if (creatorContext === 'olaf' || creatorContext === 'who') {
      /* Strony OLAF / WHO: jedna kanwa A4 z dwoma wykresami — budowana tak
         samo jak przez „Generuj siatkę OLAF/WHO" (stan efektywny podstawiony
         na czas budowy; obie zakładki kreatora pokazują pełną stronę). */
      if (typeof w.buildCentilePageCanvas !== 'function') return null;
      var isWho = creatorContext === 'who';
      var effAdv = null;
      try {
        if (typeof w.getEffectiveCentileGrowthDataState === 'function') effAdv = w.getEffectiveCentileGrowthDataState();
      } catch (e) { effAdv = null; }
      var hadAdv = Object.prototype.hasOwnProperty.call(w, 'advancedGrowthData');
      var prevAdv = w.advancedGrowthData;
      suppressPainting = true;
      var page;
      try {
        if (effAdv && typeof effAdv === 'object') w.advancedGrowthData = effAdv;
        page = w.buildCentilePageCanvas({
          rangeMinX: isWho ? 0 : 36,
          rangeMaxX: isWho ? 35 : 216,
          sex: sex,
          userAgeMonths: months,
          userWeight: wt,
          userHeight: ht,
          headerTitle: sex === 'M' ? 'Siatka centylowa chłopcy' : 'Siatka centylowa dziewczynki',
          headerSubtitle: isWho ? 'Dane: WHO, wiek 0 - 3 lata' : 'Badanie OLAF (3–18 lat)',
          footerText: isWho ? 'Dane do siatek: WHO (0–<3 lata)' : '',
          chartSource: isWho ? 'WHO' : 'OLAF'
        });
      } catch (e) {
        page = null;
      } finally {
        suppressPainting = false;
        if (effAdv && typeof effAdv === 'object') {
          if (hadAdv) w.advancedGrowthData = prevAdv;
          else { try { delete w.advancedGrowthData; } catch (e2) { w.advancedGrowthData = undefined; } }
        }
      }
      if (!page) return null;
      var copy = document.createElement('canvas');
      copy.width = page.width;
      copy.height = page.height;
      try { copy.getContext('2d').drawImage(page, 0, 0); } catch (e3) { /* ignore */ }
      return { height: page, weight: copy };
    }
    if (creatorContext === 'palInfant') {
      /* Strona Palczewskiej 0–3: jedna kanwa A4 z dwoma wykresami — budowana
         tak samo jak przez „Generuj siatkę Palczewska" (bez podstawiania
         stanu efektywnego, jak w ścieżce przycisku). */
      if (typeof w.buildPalczewskaInfantPageCanvas !== 'function') return null;
      var pinInf = w.publicationCharts;
      suppressPainting = true;
      var pageInf;
      try {
        w.publicationCharts = false;
        pageInf = w.buildPalczewskaInfantPageCanvas({ sex: sex, userAgeMonths: months, userWeight: wt, userHeight: ht });
      } catch (eInf) {
        pageInf = null;
      } finally {
        suppressPainting = false;
        w.publicationCharts = pinInf;
      }
      if (!pageInf) return null;
      var copyInf = document.createElement('canvas');
      copyInf.width = pageInf.width;
      copyInf.height = pageInf.height;
      try { copyInf.getContext('2d').drawImage(pageInf, 0, 0); } catch (eInf2) { /* ignore */ }
      return { height: pageInf, weight: copyInf };
    }
    if (layout === 'landscape' && creatorContext === 'palRegular') {
      /* P-KREATOR-POZIOM: strona A4 poziomo — ta sama funkcja co PDF
         (buildPage), więc podgląd jest WYSIWYG; obie zakładki pokazują
         całą stronę, a geometria wykresów trafia do geomStoreL. */
      var L = landscapeModule();
      if (!L) return null;
      var pinL = w.publicationCharts;
      suppressPainting = true;
      var pageL;
      try {
        w.publicationCharts = false;
        pageL = L.buildPage({ sex: sex, userAgeMonths: months, userWeight: wt, userHeight: ht });
      } catch (eL) {
        pageL = null;
      } finally {
        suppressPainting = false;
        w.publicationCharts = pinL;
      }
      if (!pageL) return null;
      var copyL = document.createElement('canvas');
      copyL.width = pageL.width;
      copyL.height = pageL.height;
      try { copyL.getContext('2d').drawImage(pageL, 0, 0); } catch (eL2) { /* ignore */ }
      return { height: pageL, weight: copyL };
    }
    if (typeof w.buildPalczewskaExtendedCanvases !== 'function') return null;
    /* Kontekst zwykłej siatki: podgląd renderowany w kolorowym, polskim stylu
       (publicationCharts przypięte na false na czas budowy kanw). */
    var pinFlag = creatorContext === 'palRegular';
    var prevFlag = w.publicationCharts;
    suppressPainting = true;
    var pair;
    try {
      if (pinFlag) w.publicationCharts = false;
      pair = w.buildPalczewskaExtendedCanvases({ sex: sex, userAgeMonths: months, userWeight: wt, userHeight: ht });
    } finally {
      suppressPainting = false;
      if (pinFlag) w.publicationCharts = prevFlag;
    }
    if (!pair || pair.length < 2) return null;
    return { height: pair[0], weight: pair[1] };
  }

  /*
   * Przebudowa kanw bazowych podglądu (po zmianie przełączników elementów
   * siatki) z zachowaniem powiększenia i adnotacji.
   */
  function refreshPreview() {
    if (!ui) return false;
    var canvases = buildPreviewCanvases(ui.layout);
    if (!canvases) return false;
    ['height', 'weight'].forEach(function (chart) {
      var old = ui.bases[chart];
      canvases[chart].style.cssText = old.style.cssText;
      old.parentNode.replaceChild(canvases[chart], old);
      ui.bases[chart] = canvases[chart];
      /* nakładka ma wymiary strony podglądu (pion 2480×3508, poziom 3508×2480) */
      var dims = overlayDims(ui.layout, canvases[chart]);
      if (ui.overlays[chart].width !== dims.w) ui.overlays[chart].width = dims.w;
      if (ui.overlays[chart].height !== dims.h) ui.overlays[chart].height = dims.h;
    });
    applyZoom();
    renderOverlay();
    return true;
  }

  function closeCreator(abandon) {
    if (!ui) return;
    if (creatorDs && !sameCreatorPatient()) abandon = true;
    // Ownership changes must never roll back a fresh label in the next
    // patient's store. User-initiated close retains its normal Cancel path.
    if (abandon !== true) { try { dismissEditor(); } catch (e) { /* ignore */ } }
    try { document.removeEventListener('keydown', ui.onKeyDown); } catch (e) { /* ignore */ }
    try { ui.panel.remove(); } catch (e) { /* ignore */ }
    unlockBodyScroll();
    ui = null;
    creatorContext = 'pub';
    creatorDs = false;
    creatorOwnerId = null;
    creatorOwnerRoot = null;
    editLayout = 'portrait';
  }

  /* ── Strona A4 poziomo w Kreatorze (P-KREATOR-POZIOM) ── */

  /* Wymiary nakładki: strona pozioma — wymiary strony z budowniczego,
     pozostałe podglądy — dotychczasowa kanwa A4 pionowo. */
  function overlayDims(layout, base) {
    if (layout === 'landscape' && base && base.width > 0 && base.height > 0) return { w: base.width, h: base.height };
    return { w: CANVAS_W, h: CANVAS_H };
  }

  function isLandscapeUi() {
    return !!ui && ui.layout === 'landscape';
  }

  /* Geometria wykresu w układzie podglądu: pion — kanwa wykresu, poziom —
     współrzędne całej strony. */
  function geomFor(chart) {
    return isLandscapeUi() ? geomStoreL[chart] || null : geomStore[chart] || null;
  }

  /* Wykres strony poziomej pod punktem kanwy (kolumna wykresu) albo null. */
  function chartAtPos(pos) {
    if (!isLandscapeUi() || !pos) return null;
    var charts = ['height', 'weight'];
    for (var i = 0; i < charts.length; i++) {
      var g = geomStoreL[charts[i]];
      var c = g && g.clip;
      if (c && pos.x >= c.x && pos.x < c.x + c.w && pos.y >= c.y && pos.y < c.y + c.h) return charts[i];
    }
    return null;
  }

  /* Na wąskim ekranie strona pozioma startuje w powiększeniu, w którym
     aktywny wykres zajmuje całą szerokość podglądu; „Dopasuj” pokazuje całą stronę. */
  var LANDSCAPE_NARROW_PX = 720;

  /* Szerokość „Dopasuj” (100%): pion — szerokość kontenera; poziom — cała
     strona mieści się w kontenerze w obu osiach. */
  function computeFitWidth() {
    var scroll = ui.scrolls[ui.active];
    var avail = scroll.clientWidth - 16;
    if (isLandscapeUi()) {
      var availH = scroll.clientHeight - 16;
      var base = ui.bases[ui.active];
      if (availH > 100 && base.height > 0) avail = Math.min(avail, availH * (base.width / base.height));
    }
    return avail > 200 ? avail : ui.fitWidth;
  }

  /* „Wąski ekran” liczony z szerokości kontenera, nie z dopasowania — niskie okno
     na komputerze ma małe dopasowanie strony poziomej, ale pokazuje ją całą. */
  function startZoom() {
    if (!isLandscapeUi()) return 1;
    var scroll = ui.scrolls[ui.active];
    return scroll && scroll.clientWidth - 16 < LANDSCAPE_NARROW_PX ? 2 : 1;
  }

  /* Przewija podgląd strony poziomej tak, by kolumna wykresu była na środku. */
  function scrollToChart(chart) {
    if (!isLandscapeUi()) return;
    var g = geomStoreL[chart];
    var scroll = ui.scrolls[chart];
    var base = ui.bases[chart];
    if (!g || !g.clip || !scroll || !base) return;
    var scale = base.getBoundingClientRect().width / (base.width || 1);
    if (!(scale > 0)) return;
    scroll.scrollLeft = Math.max(0, 8 + (g.clip.x + g.clip.w / 2) * scale - scroll.clientWidth / 2);
  }

  /* Etykiety zależne od układu (tytuł, pomoc, przyciski stopki, przełącznik). */
  function syncLayoutUi() {
    if (!ui) return;
    var land = isLandscapeUi();
    var p = ui.layoutParts;
    if (p.seg) {
      p.segBtns.portrait.setAttribute('aria-pressed', land ? 'false' : 'true');
      p.segBtns.landscape.setAttribute('aria-pressed', land ? 'true' : 'false');
    }
    p.titleSuffix.hidden = !land;
    p.dragHint.textContent = land ? ' — zmień położenie w tym układzie' : ' — zmień położenie';
    p.otherHint.hidden = !land;
    p.resetLong.hidden = !land;
    p.resetBtn.title = land ? 'Cofa przesunięcia ramek tylko na stronie poziomej' : '';
    p.genPortrait.hidden = land;
    p.genLandscape.hidden = !land;
  }

  /* Zmiana układu z paska Kreatora: zapis tego samego wyboru co pod przyciskiem
     siatki (preferencja konta), przebudowa podglądu i odświeżenie przycisków karty. */
  function setLayout(layout) {
    if (!ui || creatorContext !== 'palRegular' || creatorDs) return;
    var L = landscapeModule();
    if (!L || typeof L.writeLayout !== 'function') return;
    var want = layout === 'landscape' ? 'landscape' : 'portrait';
    if (want === ui.layout) return;
    dismissEditor();
    if (ui.placeMode) setPlaceMode(ui.placeMode);
    try { L.writeLayout(want === 'landscape' ? L.LAYOUT_LANDSCAPE : L.LAYOUT_PORTRAIT); } catch (e) { /* ignore */ }
    /* podgląd ma pokazywać to, co wygeneruje PDF — czyli zapisany wybór */
    var prev = ui.layout;
    ui.layout = preferredLayout();
    if (ui.layout === prev) { syncLayoutUi(); return; }
    editLayout = ui.layout;
    ui.selectedKey = null;
    if (!refreshPreview()) {
      /* podgląd nie powstał — wróć do poprzedniego układu także w wyborze PDF */
      try { L.writeLayout(prev === 'landscape' ? L.LAYOUT_LANDSCAPE : L.LAYOUT_PORTRAIT); } catch (e3) { /* ignore */ }
      ui.layout = prev;
      editLayout = prev;
      refreshPreview();
    }
    ui.fitWidth = computeFitWidth();
    ui.zoom = startZoom();
    applyZoom();
    syncLayoutUi();
    renderOverlay();
    if (isLandscapeUi()) scrollToChart(ui.active);
    if (typeof w.updateCentileButtons === 'function') {
      try { w.updateCentileButtons(); } catch (e2) { /* ignore */ }
    }
  }

  function flashSaveNote() {
    if (!ui) return;
    ui.saveNote.textContent = '✓ zapisano';
    ui.saveNote.style.opacity = '1';
    clearTimeout(ui.saveNoteTimer);
    ui.saveNoteTimer = setTimeout(function () {
      if (ui) ui.saveNote.style.opacity = '0.55';
    }, 1800);
  }

  function activeGeom() {
    return geomFor(ui.active);
  }

  /* Dane karty widziane przez UI kreatora w aktywnym kontekście.
     Kontekst OLAF pracuje na stanie efektywnym (scalone dane zaawansowane
     + podstawowe) — dokładnie tym, którego używa przycisk „Generuj siatkę
     OLAF" (generateCentileChart podstawia go na czas renderu). */
  function activeAdv() {
    var base = w.advancedGrowthData || null;
    if ((sharesGrowth(creatorContext) || creatorContext === 'who') && typeof w.getEffectiveCentileGrowthDataState === 'function') {
      try {
        var eff = w.getEffectiveCentileGrowthDataState();
        if (eff && typeof eff === 'object') base = eff;
      } catch (e) { /* ignore */ }
    }
    return advForContext(base, creatorContext);
  }

  function renderOverlay() {
    if (!ui) return;
    var chart = ui.active;
    var overlay = ui.overlays[chart];
    var ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    var geom = geomFor(chart);
    var adv = activeAdv() || {};
    /* Na stronie poziomej PDF przycina adnotacje do kolumny wykresu
       (kanwa wykresu) — podgląd przycina tak samo. */
    function drawClipped(g, list) {
      if (!g || !g.clip) { drawItems(ctx, list); return; }
      ctx.save();
      ctx.beginPath();
      ctx.rect(g.clip.x, g.clip.y, g.clip.w, g.clip.h);
      ctx.clip();
      drawItems(ctx, list);
      ctx.restore();
    }
    /* Kontekst OLAF: oba wykresy leżą na jednej stronie, więc nakładka
       aktywnej zakładki dorysowuje też adnotacje drugiego wykresu (bez
       interakcji) — podgląd strony jest zawsze kompletny. Tak samo strona
       A4 poziomo zwykłej siatki 1–18 lat. */
    if (creatorDs || PAGE_CONTEXTS[creatorContext] || isLandscapeUi()) {
      var other = chart === 'height' ? 'weight' : 'height';
      var geomOther = geomFor(other);
      if (geomOther) drawClipped(geomOther, computeLayout(ctx, adv, other, geomOther));
    }
    var items = geom ? computeLayout(ctx, adv, chart, geom) : [];
    drawClipped(geom, items);
    ui.items[chart] = items;
    /* aktywny wykres strony poziomej — przerywana ramka kolumny (tylko podgląd) */
    if (geom && geom.clip) {
      ctx.save();
      ctx.strokeStyle = COLORS.primary;
      ctx.lineWidth = 6;
      ctx.setLineDash([24, 16]);
      ctx.strokeRect(geom.clip.x + 6, geom.clip.y + 6, geom.clip.w - 12, geom.clip.h - 12);
      ctx.restore();
    }
    var points = geom ? collectPoints(adv, chart, geom) : [];
    ui.points[chart] = points;
    /* Warstwa pomocnicza podglądu (nie trafia do eksportu): turkusowe
       pierścienie oznaczają klikalne punkty pomiarowe, obwódka — zaznaczoną ramkę. */
    if (geom) {
      var pxPerMonth = geom.plotW / ageSpanOf(geom);
      var pxPerUnit = geom.plotH / (geom.maxY - geom.minY);
      ctx.save();
      /* Prowadnice magnesów (tylko podgląd, nie trafiają do eksportu) */
      if (ui.snapGuides) {
        ctx.strokeStyle = COLORS.secondary;
        ctx.lineWidth = 4;
        ctx.setLineDash([16, 14]);
        if (ui.snapGuides.v !== null && ui.snapGuides.v !== undefined) {
          ctx.beginPath();
          ctx.moveTo(ui.snapGuides.v, geom.plotY);
          ctx.lineTo(ui.snapGuides.v, geom.plotY + geom.plotH);
          ctx.stroke();
        }
        if (ui.snapGuides.h !== null && ui.snapGuides.h !== undefined) {
          ctx.beginPath();
          ctx.moveTo(geom.plotX, ui.snapGuides.h);
          ctx.lineTo(geom.plotX + geom.plotW, ui.snapGuides.h);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      points.forEach(function (p) {
        var x = geom.plotX + (p.ageMonths - ageMinOf(geom)) * pxPerMonth;
        var y = geom.plotY + geom.plotH - (p.value - geom.minY) * pxPerUnit;
        ctx.beginPath();
        if (p.hiddenHere) {
          /* adnotacja istnieje, ale jest ukryta na tej siatce — przerywany pierścień */
          ctx.setLineDash([10, 8]);
          ctx.strokeStyle = 'rgba(0,131,141,0.55)';
          ctx.lineWidth = 5;
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = p.enabled ? COLORS.primary : 'rgba(0,131,141,0.45)';
          ctx.lineWidth = p.enabled ? 8 : 5;
        }
        ctx.arc(x, y, 30, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.setLineDash([]);
      });
      /* pierwszy wybrany punkt klamry — wyróżnienie do czasu drugiego kliknięcia */
      if (ui.bracketFirst) {
        points.forEach(function (p) {
          if (p.key !== ui.bracketFirst.key) return;
          var bx = geom.plotX + (p.ageMonths - ageMinOf(geom)) * pxPerMonth;
          var by = geom.plotY + geom.plotH - (p.value - geom.minY) * pxPerUnit;
          ctx.beginPath();
          ctx.setLineDash([]);
          ctx.strokeStyle = COLORS.secondary;
          ctx.lineWidth = 10;
          ctx.arc(bx, by, 42, 0, 2 * Math.PI);
          ctx.stroke();
        });
      }
      if (ui.selectedKey) {
        items.forEach(function (it) {
          if (it.key !== ui.selectedKey || !it.w) return;
          ctx.strokeStyle = COLORS.primary;
          ctx.lineWidth = 6;
          ctx.setLineDash([18, 12]);
          ctx.strokeRect(it.x - 10, it.y - 10, it.w + 20, it.h + 20);
          ctx.setLineDash([]);
        });
      }
      ctx.restore();
    }
    renderAnnList();
  }

  /* ── Lista adnotacji pod siatką (wiersze wg wieku, akcje, sekcja ukrytych) ── */

  function annAgeText(ageMonths) {
    return (ageMonths / 12).toFixed(1).replace('.', ',') + ' r.ż.';
  }

  /* Podświetla adnotację na siatce i przewija kontener tak, by była widoczna.
     Zwraca współrzędne kanwy środka adnotacji (do pozycjonowania edytora). */
  function focusItem(key) {
    ui.selectedKey = key;
    renderOverlay();
    var overlay = ui.overlays[ui.active];
    var scroll = ui.scrolls[ui.active];
    var rect = overlay.getBoundingClientRect();
    if (!rect.width) return null;
    var it = itemForKey(key);
    var cx;
    var cy;
    if (it) {
      cx = it.w ? it.x + it.w / 2 : it.x;
      cy = it.h ? it.y + it.h / 2 : it.y;
    } else {
      /* adnotacja ukryta na tej siatce — wycentruj na punkcie pomiaru */
      var geomA = activeGeom();
      var pts = ui.points[ui.active] || [];
      for (var i = 0; i < pts.length; i++) {
        if (pts[i].key === key && geomA) {
          cx = geomA.plotX + (pts[i].ageMonths - ageMinOf(geomA)) * (geomA.plotW / ageSpanOf(geomA));
          cy = geomA.plotY + geomA.plotH - (pts[i].value - geomA.minY) * (geomA.plotH / (geomA.maxY - geomA.minY));
          break;
        }
      }
    }
    if (cx === undefined) return null;
    scroll.scrollLeft = cx * (rect.width / overlay.width) - scroll.clientWidth / 2;
    scroll.scrollTop = cy * (rect.height / overlay.height) - scroll.clientHeight / 2;
    return { cx: cx, cy: cy };
  }

  function editFromList(key) {
    var pos = focusItem(key);
    var it = itemForKey(key);
    var overlay = ui.overlays[ui.active];
    var rect = overlay.getBoundingClientRect();
    var sx = rect.width / overlay.width;
    var sy = rect.height / overlay.height;
    var left;
    var top;
    if (it) {
      left = rect.left + it.x * sx;
      top = rect.top + (it.y + it.h) * sy + 10;
    } else if (pos) {
      left = rect.left + pos.cx * sx;
      top = rect.top + pos.cy * sy + 10;
    } else return;
    if (it && it.kind === 'free') {
      openEditor(freeTarget(it), { left: left, top: top });
    } else {
      var p = pointForKey(key);
      if (p) openEditor(p, { left: left, top: top });
    }
  }

  function deleteAnnotation(target) {
    if (target.kind === 'free') {
      removeFree(ui.active, target.id);
    } else {
      var point = pointForKey(target.key);
      if (point) setArrowEnabled(point, false);
      clearAnnotationOverrides(target.key);
    }
    scheduleSave();
    closeEditor();
    ui.selectedKey = null;
    renderOverlay();
    flashSaveNote();
  }

  function confirmDeleteAnnotation(target) {
    var name = target.comment ? '„' + target.comment + '”' : 'tę adnotację';
    var q = target.kind === 'free'
      ? 'Usunąć ' + name + ' z tej siatki?'
      : 'Usunąć ' + name + ' z obu siatek?';
    var ok = true;
    try { ok = window.confirm(q); } catch (e) { /* ignore */ }
    if (ok) deleteAnnotation(target);
  }

  function renderAnnList() {
    if (!ui) return;
    var list = ui.listEl;
    list.textContent = '';
    var items = (ui.items[ui.active] || []).slice().sort(function (a, b) { return a.ageMonths - b.ageMonths; });
    var hiddenPts = (ui.points[ui.active] || []).filter(function (p) { return p.hiddenHere; });

    function actBtn(symbol, title) {
      return el('button', null, { type: 'button', title: title, 'aria-label': title }, symbol);
    }

    var head = el('div', null, { class: 'pubc-list-head' });
    append(head, el('span', null, { class: 'pubc-cnt' }, 'Adnotacje na tej siatce: ' + (items.length + hiddenPts.length)));
    append(head, el('span', null, { class: 'pubc-hint' }, 'kliknij wiersz, aby podświetlić na siatce'));
    append(list, head);

    if (!items.length && !hiddenPts.length) {
      append(list, el('div', null, { class: 'pubc-lmsg' },
        'Brak adnotacji — kliknij punkt pomiaru na siatce albo użyj „+ Strzałka” / „+ Etykieta”.'));
      return;
    }

    items.forEach(function (it) {
      var row = el('div', null, { class: 'pubc-lrow' + (ui.selectedKey === it.key ? ' pubc-selected' : '') });
      var ageLabel = it.bracket
        ? (Math.min(it.a1, it.a2) / 12).toFixed(1).replace('.', ',') + '–' + (Math.max(it.a1, it.a2) / 12).toFixed(1).replace('.', ',') + ' r.ż.'
        : annAgeText(it.ageMonths);
      append(row, el('span', null, { class: 'pubc-lage' }, ageLabel));
      var type = el('span', null, { class: 'pubc-ltype' });
      var icCls = it.kind === 'free' ? (it.bracket ? ' pubc-lic-label' : it.arrow ? ' pubc-lic-free' : ' pubc-lic-label') : '';
      var icTxt = it.kind === 'free' ? (it.bracket ? '⊓' : it.arrow ? '↗' : 'T') : '●';
      append(type, el('span', null, { class: 'pubc-lic' + icCls }, icTxt),
        document.createTextNode(it.kind === 'free' ? (it.bracket ? 'klamra' : it.arrow ? 'wolna strzałka' : 'etykieta') : 'pomiar'));
      append(row, type);
      var txt = el('span', null, { class: 'pubc-ltxt' });
      if (it.comment) txt.appendChild(document.createTextNode(it.comment));
      else append(txt, el('span', null, { class: 'pubc-lempty' },
        it.bracket ? 'klamra (bez tekstu)' : it.kind === 'free' && it.arrow ? 'sama strzałka (bez treści)' : '(bez komentarza)'));
      /* strona pozioma: ramka bez własnego położenia stoi tam, gdzie w pionie
         (przesunięcie przeliczone skalą wykresu) — lista mówi to wprost */
      if (it.moved && it.posSource === 'scaled') append(txt, el('span', 'color:' + COLORS.muted + ';', { class: 'pubc-lbadge' }, 'położenie przeliczone z pionu'));
      else if (it.moved) append(txt, el('span', 'color:' + COLORS.accent + ';', { class: 'pubc-lbadge' }, 'przesunięta'));
      if (it.ownText) append(txt, el('span', 'color:' + COLORS.primary + ';', { class: 'pubc-lbadge' }, 'treść tej siatki'));
      if (it.fs !== FONT_PX) append(txt, el('span', 'color:' + COLORS.primary + ';', { class: 'pubc-lbadge' }, it.fs + ' px'));
      append(row, txt);
      var acts = el('span', null, { class: 'pubc-lacts' });
      var editBtn = actBtn('✎', 'Edytuj');
      editBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        editFromList(it.key);
      });
      append(acts, editBtn);
      if (it.kind !== 'free') {
        var hideBtn = actBtn('👁', 'Ukryj na tej siatce');
        hideBtn.addEventListener('click', function (evt) {
          evt.stopPropagation();
          setChartHidden(ui.active, it.key, true);
          scheduleSave();
          closeEditor();
          renderOverlay();
          flashSaveNote();
        });
        append(acts, hideBtn);
      }
      var delBtn = actBtn('🗑', 'Usuń');
      delBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        confirmDeleteAnnotation(it);
      });
      append(acts, delBtn);
      append(row, acts);
      row.addEventListener('click', function () { focusItem(it.key); });
      append(list, row);
    });

    if (hiddenPts.length) {
      append(list, el('div', null, { class: 'pubc-lsub' }, 'Ukryte na tej siatce'));
      hiddenPts.forEach(function (p) {
        var row = el('div', null, { class: 'pubc-lrow pubc-lhidden' });
        append(row, el('span', null, { class: 'pubc-lage' }, annAgeText(p.ageMonths)));
        var type = el('span', null, { class: 'pubc-ltype' });
        append(type, el('span', null, { class: 'pubc-lic' }, '●'), document.createTextNode('pomiar'));
        append(row, type);
        var txt = el('span', null, { class: 'pubc-ltxt' });
        txt.appendChild(document.createTextNode(p.comment || '(bez komentarza)'));
        append(row, txt);
        var acts = el('span', null, { class: 'pubc-lacts' });
        var showBtn = actBtn('👁', 'Pokaż na tej siatce');
        showBtn.addEventListener('click', function (evt) {
          evt.stopPropagation();
          setChartHidden(ui.active, p.key, false);
          scheduleSave();
          renderOverlay();
          flashSaveNote();
        });
        append(acts, showBtn);
        var delBtn = actBtn('🗑', 'Usuń');
        delBtn.addEventListener('click', function (evt) {
          evt.stopPropagation();
          confirmDeleteAnnotation({ kind: p.kind, key: p.key, comment: p.comment });
        });
        append(acts, delBtn);
        append(row, acts);
        row.addEventListener('click', function () { focusItem(p.key); });
        append(list, row);
      });
    }
  }

  function overlayCoords(evt) {
    var overlay = ui.overlays[ui.active];
    var rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: (evt.clientX - rect.left) * (overlay.width / rect.width),
      y: (evt.clientY - rect.top) * (overlay.height / rect.height),
      scale: rect.width / overlay.width,
      rect: rect
    };
  }

  function hitBox(pos) {
    var items = ui.items[ui.active] || [];
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (it.w) {
        if (pos.x >= it.x - 12 && pos.x <= it.x + it.w + 12 && pos.y >= it.y - 12 && pos.y <= it.y + it.h + 12) return it;
      } else if (it.kind === 'free') {
        /* sama strzałka: chwytamy za „ogon” */
        var dx = pos.x - it.x;
        var dy = pos.y - it.y;
        if (Math.sqrt(dx * dx + dy * dy) < 60) return it;
      }
    }
    return null;
  }

  function itemForKey(key) {
    var items = ui.items[ui.active] || [];
    for (var i = 0; i < items.length; i++) if (items[i].key === key) return items[i];
    return null;
  }

  /* Poprzeczka klamry (pozioma spinka z ogonkiem) — chwytana do regulacji
     wysokości: przeciąganie w pionie przesuwa ją nad albo pod punkty. */
  function hitBracketBar(pos) {
    var items = ui.items[ui.active] || [];
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (!it.bracket) continue;
      if (pos.x >= it.x1 - 25 && pos.x <= it.x2 + 25 && Math.abs(pos.y - it.yb) < 40) return it;
    }
    return null;
  }

  function freeTarget(it) {
    return { free: true, key: it.key, id: it.id, comment: it.comment, fs: it.fs, arrow: it.arrow };
  }

  function setPlaceMode(mode) {
    if (!ui) return;
    ui.placeMode = ui.placeMode === mode ? null : mode;
    ui.bracketFirst = null;
    ui.toolBtns.arrow.setAttribute('aria-pressed', ui.placeMode === 'arrow' ? 'true' : 'false');
    ui.toolBtns.label.setAttribute('aria-pressed', ui.placeMode === 'label' ? 'true' : 'false');
    ui.toolBtns.bracket.setAttribute('aria-pressed', ui.placeMode === 'bracket' ? 'true' : 'false');
    ['height', 'weight'].forEach(function (c) {
      ui.overlays[c].style.cursor = ui.placeMode ? 'crosshair' : 'pointer';
    });
    renderOverlay();
  }

  function hitPoint(pos) {
    var geom = activeGeom();
    if (!geom) return null;
    var pxPerMonth = geom.plotW / ageSpanOf(geom);
    var pxPerUnit = geom.plotH / (geom.maxY - geom.minY);
    var points = ui.points[ui.active] || [];
    var best = null;
    var bestD = 70; // promień trafienia w px kanwy
    points.forEach(function (p) {
      var x = geom.plotX + (p.ageMonths - ageMinOf(geom)) * pxPerMonth;
      var y = geom.plotY + geom.plotH - (p.value - geom.minY) * pxPerUnit;
      var d = Math.sqrt((pos.x - x) * (pos.x - x) + (pos.y - y) * (pos.y - y));
      if (d < bestD) { bestD = d; best = p; }
    });
    return best;
  }

  function closeEditor() {
    if (ui && ui.editor) {
      ui.editor.style.display = 'none';
      ui.editor._point = null;
      ui.editor._fresh = null;
    }
  }

  /*
   * Zamknięcie edytora BEZ zapisu. Jeżeli edytor dotyczył świeżo utworzonej
   * adnotacji (klik w punkt pomiaru albo nowa etykieta), porzucenie edycji
   * wycofuje jej utworzenie — na siatce nie zostaje „goła” strzałka.
   * (Wolna strzałka bez treści jest kompletna sama w sobie, więc zostaje.)
   */
  function dismissEditor() {
    if (ui && ui.editor && ui.editor._fresh) {
      var f = ui.editor._fresh;
      ui.editor._fresh = null;
      if (f.kind === 'm') {
        var p = pointForKey(f.key);
        if (p && p.enabled) setArrowEnabled(p, false);
        clearAnnotationOverrides(f.key);
      } else if (f.kind === 'label') {
        removeFree(ui.active, f.id);
      }
      scheduleSave();
      closeEditor();
      ui.selectedKey = null;
      renderOverlay();
      return;
    }
    closeEditor();
  }

  /* P-WYLOGUJ-PYTANIE: edytor stoi w dokumencie także po zamknięciu, więc sam pamięta wartości z otwarcia. */
  function editorValues(ed) {
    var own = ed.querySelector('.pubc-scope-own');
    return JSON.stringify([ed.querySelector('textarea').value.trim(), !!(own && own.checked), ed.querySelector('.pubc-fs').value]);
  }

  function openEditor(point, displayPos) {
    if (!ui) return;
    var ed = ui.editor;
    ed._point = point;
    ed._fresh = null;
    ed.querySelector('textarea').value = point.comment || '';
    /* Wolne adnotacje nie mają rozdzielania treści ani ukrywania per siatka
       (żyją tylko na jednej siatce) */
    ui.editorParts.scopeRow.style.display = point.free ? 'none' : '';
    ui.editorParts.hideBtn.style.display = point.free ? 'none' : '';
    ui.editorParts.fsSelect.value = String(FONT_CHOICES.indexOf(Number(point.fs)) >= 0 ? Number(point.fs) : FONT_PX);
    var own = ed.querySelector('.pubc-scope-own');
    var shared = ed.querySelector('.pubc-scope-shared');
    if (own) own.checked = !!point.ownText;
    if (shared) shared.checked = !point.ownText;
    var hideBtn = ed.querySelector('.pubc-hide');
    if (hideBtn) hideBtn.textContent = point.hiddenHere ? 'Pokaż na tej siatce' : 'Ukryj na tej siatce';
    /* Edytor pozycjonowany w kontenerze kanwy (position:relative), więc
       przewija się razem z powiększoną siatką. */
    var inner = ui.inners[ui.active];
    var innerRect = inner.getBoundingClientRect();
    var left = Math.max(6, Math.min(Math.max(6, innerRect.width - 276), displayPos.left - innerRect.left));
    var top = Math.max(6, Math.min(Math.max(6, innerRect.height - 220), displayPos.top - innerRect.top));
    ed.style.left = left + 'px';
    ed.style.top = top + 'px';
    ed.style.display = 'block';
    ed._opened = editorValues(ed);
    try { ed.querySelector('textarea').focus(); } catch (e) { /* ignore */ }
  }

  function pointForKey(key) {
    var points = ui.points[ui.active] || [];
    for (var i = 0; i < points.length; i++) if (points[i].key === key) return points[i];
    return null;
  }

  function setupInteractions() {
    var downHandlers = {};
    ['height', 'weight'].forEach(function (chart) {
      var overlay = ui.overlays[chart];
      var drag = null;
      overlay.style.touchAction = 'none';
      function onPointerDown(evt) {
        if (ui.active !== chart) return;
        var pos = overlayCoords(evt);
        if (!pos) return;
        /* Strona pozioma: klik w kolumnę drugiego wykresu przełącza na niego
           zakładkę (z tym samym przewinięciem) i od razu działa jak klik na
           tamtym wykresie — kolejne zdarzenia wskaźnika trafiają do jego nakładki. */
        var hitChart = chartAtPos(pos);
        if (hitChart && hitChart !== chart) {
          ui.bracketFirst = null;
          activateChart(hitChart, { keepScroll: true });
          var other = ui.overlays[hitChart];
          try { other.setPointerCapture(evt.pointerId); } catch (e0) { /* ignore */ }
          downHandlers[hitChart](evt);
          return;
        }
        if (ui.placeMode) {
          dismissEditor();
          /* tryb wstawiania wolnej adnotacji: klik = miejsce kotwicy */
          drag = { place: pos, startX: pos.x, startY: pos.y, moved: false };
          return;
        }
        var box = hitBox(pos);
        var freshRef = ui.editor ? ui.editor._fresh : null;
        if (box && freshRef && ((freshRef.kind === 'm' && box.key === freshRef.key) ||
            (freshRef.kind === 'label' && box.kind === 'free' && box.id === freshRef.id))) {
          /* interakcja ze świeżą adnotacją (np. przeciągnięcie jej ramki)
             to nie rezygnacja — zamknij edytor, adnotacja zostaje */
          closeEditor();
        } else {
          dismissEditor();
          /* wycofanie świeżej adnotacji mogło zmienić układ — przelicz trafienie */
          box = hitBox(pos);
        }
        if (box) {
          drag = {
            key: box.key,
            freeId: box.kind === 'free' ? box.id : null,
            startX: pos.x,
            startY: pos.y,
            baseDx: box.x - box.autoX,
            baseDy: box.y - box.autoY,
            moved: false
          };
          ui.selectedKey = box.key;
          renderOverlay();
          try { overlay.setPointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
          evt.preventDefault();
          return;
        }
        var bar = hitBracketBar(pos);
        if (bar) {
          drag = {
            barKey: bar.key,
            freeId: bar.id,
            startX: pos.x,
            startY: pos.y,
            baseBdy: bar.bdy || 0,
            moved: false
          };
          ui.selectedKey = bar.key;
          renderOverlay();
          try { overlay.setPointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
          evt.preventDefault();
          return;
        }
        var pt = hitPoint(pos);
        if (pt) {
          drag = { pointToggle: pt, startX: pos.x, startY: pos.y, moved: false };
          return;
        }
        /* klik w puste pole siatki gasi podświetlenie zaznaczonej ramki */
        if (ui.selectedKey) {
          ui.selectedKey = null;
          renderOverlay();
        }
      }
      downHandlers[chart] = onPointerDown;
      overlay.addEventListener('pointerdown', onPointerDown);
      overlay.addEventListener('pointermove', function (evt) {
        if (!drag || ui.active !== chart) return;
        var pos = overlayCoords(evt);
        if (!pos) return;
        var dx = pos.x - drag.startX;
        var dy = pos.y - drag.startY;
        if (Math.abs(dx) > 25 || Math.abs(dy) > 25) drag.moved = true;
        if (drag.barKey && drag.moved) {
          /* regulacja wysokości poprzeczki klamry (tylko pion);
             magnes wraca do pozycji automatycznej, Alt go wyłącza */
          var nbdy = drag.baseBdy + dy;
          ui.snapGuides = null;
          var barIt = itemForKey(drag.barKey);
          if (!evt.altKey && Math.abs(nbdy) < SNAP_DISPLAY_PX / pos.scale) {
            nbdy = 0;
            if (barIt) ui.snapGuides = { v: null, h: barIt.ybAuto };
          }
          updateFree(chart, drag.freeId, { bdy: Math.round(nbdy) });
          renderOverlay();
          return;
        }
        if (drag.key && drag.moved) {
          var ndx = drag.baseDx + dx;
          var ndy = drag.baseDy + dy;
          ui.snapGuides = null;
          /* Magnesy: pion/poziom przez punkt + powrót do pozycji automatycznej.
             Przytrzymanie Alt wyłącza przyciąganie (standard programów graficznych). */
          if (!evt.altKey) {
            var items = ui.items[chart] || [];
            var dragged = null;
            for (var di = 0; di < items.length; di++) {
              if (items[di].key === drag.key) { dragged = items[di]; break; }
            }
            if (dragged) {
              var snapped = applySnap(dragged, ndx, ndy, SNAP_DISPLAY_PX / pos.scale);
              ndx = snapped.dx;
              ndy = snapped.dy;
              if (snapped.v || snapped.h || snapped.auto) {
                ui.snapGuides = {
                  v: (snapped.v || snapped.auto) ? dragged.px : null,
                  h: (snapped.h || snapped.auto) ? dragged.py : null
                };
              }
            }
          }
          if (drag.freeId !== null && drag.freeId !== undefined) updateFree(chart, drag.freeId, { dx: Math.round(ndx), dy: Math.round(ndy) });
          else setOffset(chart, drag.key, ndx, ndy);
          renderOverlay();
        }
      });
      overlay.addEventListener('pointerup', function (evt) {
        if (!drag || ui.active !== chart) { drag = null; return; }
        var d = drag;
        drag = null;
        ui.snapGuides = null;
        if (d.place && !d.moved && ui.placeMode) {
          if (ui.placeMode === 'bracket') {
            /* klamra: dwa kliknięcia w punkty pomiaru */
            var ptB = hitPoint(d.place);
            if (ptB) {
              if (!ui.bracketFirst) {
                ui.bracketFirst = { key: ptB.key, ageMonths: ptB.ageMonths };
                renderOverlay();
              } else if (Math.round(ptB.ageMonths) !== Math.round(ui.bracketFirst.ageMonths)) {
                var brId = addFree(ui.active, { br: 1, a1: ui.bracketFirst.ageMonths, a2: ptB.ageMonths, txt: '', fs: FONT_PX });
                setPlaceMode('bracket');
                scheduleSave();
                ui.selectedKey = 'f' + brId;
                renderOverlay();
                /* klamra jest kompletna bez tekstu (jak sama strzałka) —
                   zamknięcie edytora bez zapisu jej nie wycofuje */
                var itBr = itemForKey('f' + brId);
                if (itBr) openEditor(freeTarget(itBr), { left: evt.clientX, top: evt.clientY + 14 });
                flashSaveNote();
              }
            }
            return;
          }
          /* Wstawienie wolnej adnotacji w klikniętym miejscu siatki */
          var geomA = activeGeom();
          if (geomA) {
            var ppm = geomA.plotW / ageSpanOf(geomA);
            var ppu = geomA.plotH / (geomA.maxY - geomA.minY);
            var age = Math.max(ageMinOf(geomA), Math.min(ageMaxOf(geomA), ageMinOf(geomA) + (d.place.x - geomA.plotX) / ppm));
            var val = Math.max(geomA.minY, Math.min(geomA.maxY, geomA.minY + (geomA.plotY + geomA.plotH - d.place.y) / ppu));
            var isLabel = ui.placeMode === 'label';
            var newId = addFree(ui.active, { ageMonths: age, value: val, txt: isLabel ? 'Etykieta' : '', arrow: !isLabel });
            setPlaceMode(ui.placeMode);
            scheduleSave();
            ui.selectedKey = 'f' + newId;
            renderOverlay();
            var itNew = itemForKey('f' + newId);
            if (itNew) {
              openEditor(freeTarget(itNew), { left: evt.clientX, top: evt.clientY + 14 });
              /* świeża etykieta bez zapisu = rezygnacja (sama strzałka zostaje) */
              if (isLabel) ui.editor._fresh = { kind: 'label', id: newId };
            }
            flashSaveNote();
          }
          return;
        }
        if (d.barKey) {
          if (d.moved) {
            scheduleSave();
            flashSaveNote();
            renderOverlay();
          } else {
            /* klik w poprzeczkę bez przeciągnięcia = edycja klamry */
            var itBar = itemForKey(d.barKey);
            if (itBar) openEditor(freeTarget(itBar), { left: evt.clientX, top: evt.clientY + 14 });
          }
          return;
        }
        if (d.key) {
          if (d.moved) {
            scheduleSave();
            flashSaveNote();
            renderOverlay();
          } else {
            var itc = itemForKey(d.key);
            if (itc && itc.kind === 'free') {
              openEditor(freeTarget(itc), { left: evt.clientX, top: evt.clientY + 14 });
            } else {
              var point = pointForKey(d.key);
              if (point) openEditor(point, { left: evt.clientX, top: evt.clientY + 14 });
            }
          }
          return;
        }
        if (d.pointToggle && !d.moved) {
          /* Klik w pusty punkt tworzy wspólną adnotację (obie siatki — domyślnie
             to samo); klik w punkt opisany otwiera edytor, w którym można
             rozdzielić treść lub ukryć adnotację na aktywnej siatce.
             Usunięcie — wyłącznie przyciskiem „Usuń” w edytorze. */
          var p = d.pointToggle;
          var created = false;
          if (!p.enabled) {
            setArrowEnabled(p, true);
            created = true;
            flashSaveNote();
          }
          ui.selectedKey = p.key;
          renderOverlay();
          var fresh = pointForKey(p.key);
          if (fresh) {
            openEditor(fresh, { left: evt.clientX, top: evt.clientY + 14 });
            /* świeżo utworzona adnotacja: porzucenie edycji ją wycofa */
            if (created) ui.editor._fresh = { kind: 'm', key: p.key };
          }
        }
      });
      overlay.addEventListener('pointercancel', function () {
        drag = null;
        if (ui && ui.snapGuides) { ui.snapGuides = null; renderOverlay(); }
      });
    });

    var ed = ui.editor;
    ed.querySelector('.pubc-save').addEventListener('click', function () {
      var point = ed._point;
      ed._fresh = null;
      if (point) {
        var text = ed.querySelector('textarea').value.trim();
        var fsVal = Number(ui.editorParts.fsSelect.value) || FONT_PX;
        if (point.free) {
          updateFree(ui.active, point.id, { txt: text, fs: fsVal });
          scheduleSave();
        } else {
          var ownScope = ed.querySelector('.pubc-scope-own');
          if (ownScope && ownScope.checked) {
            /* Treść tylko dla aktywnej siatki — wspólny komentarz bez zmian */
            setChartText(ui.active, point.key, text);
            scheduleSave();
          } else {
            setChartText(ui.active, point.key, undefined);
            setArrowComment(point, text);
          }
          updateOverride(ui.active, point.key, { fs: fsVal });
          scheduleSave();
        }
      }
      closeEditor();
      ui.selectedKey = null;
      renderOverlay();
      flashSaveNote();
    });
    ed.querySelector('.pubc-cancel').addEventListener('click', function () {
      dismissEditor();
      ui.selectedKey = null;
      renderOverlay();
    });
    /* Powrót do treści wspólnej pokazuje wspólny komentarz jako punkt wyjścia */
    ed.querySelector('.pubc-scope-shared').addEventListener('change', function () {
      if (ed._point) ed.querySelector('textarea').value = ed._point.sharedComment || '';
    });
    ed.querySelector('.pubc-hide').addEventListener('click', function () {
      var point = ed._point;
      ed._fresh = null;
      closeEditor();
      if (point) {
        setChartHidden(ui.active, point.key, !point.hiddenHere);
        scheduleSave();
      }
      ui.selectedKey = null;
      renderOverlay();
      flashSaveNote();
    });
    ed.querySelector('.pubc-del').addEventListener('click', function () {
      var point = ed._point;
      if (!point) { closeEditor(); return; }
      confirmDeleteAnnotation({
        kind: point.free ? 'free' : 'm',
        id: point.id,
        key: point.key,
        comment: point.comment
      });
    });
  }

  function switchTab(chart, opts) {
    if (!ui) return;
    dismissEditor();
    var prev = ui.active;
    var prevScroll = ui.scrolls[prev];
    var keepLeft = prevScroll ? prevScroll.scrollLeft : 0;
    var keepTop = prevScroll ? prevScroll.scrollTop : 0;
    ui.active = chart;
    ui.selectedKey = null;
    ['height', 'weight'].forEach(function (c) {
      ui.wraps[c].style.display = c === chart ? '' : 'none';
      /* Kolory aktywnej zakładki pochodzą z wstrzykniętego arkusza (.pubc-tab[aria-selected]) */
      ui.tabs[c].setAttribute('aria-selected', c === chart ? 'true' : 'false');
    });
    /* Strona pozioma: obie zakładki pokazują tę samą stronę — zmiana zakładki
       zachowuje przewinięcie w pionie i przesuwa podgląd na kolumnę wykresu
       (klik w drugi wykres zachowuje też przewinięcie w poziomie). */
    if (isLandscapeUi() && prev !== chart) {
      var sc = ui.scrolls[chart];
      sc.scrollTop = keepTop;
      if (opts && opts.keepScroll) sc.scrollLeft = keepLeft;
      else scrollToChart(chart);
    }
    renderOverlay();
  }

  /* Edytor musi „podążać” za aktywną siatką */
  function activateChart(chart, opts) {
    if (!ui) return;
    ui.inners[chart].appendChild(ui.editor);
    switchTab(chart, opts);
  }

  function applyZoom() {
    if (!ui) return;
    ui.zoomLabel.textContent = Math.round(ui.zoom * 100) + '%';
    var width = Math.max(220, Math.round(ui.fitWidth * ui.zoom));
    ['height', 'weight'].forEach(function (chart) {
      ui.bases[chart].style.width = width + 'px';
    });
  }

  function setZoom(z) {
    if (!ui) return;
    ui.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    applyZoom();
  }

  function openCreator(opts) {
    if (typeof document === 'undefined') return;
    if (ui) { closeCreator(); return; }
    lastCreatorSaveSignature = creatorSaveSignature();
    var ctxId = opts && STORE_CONTEXTS[opts.context] ? opts.context : 'pub';
    /* Odśwież dane karty PRZED bramkami i budową podglądu — bez tego na
       podglądzie mogłoby zabraknąć np. świeżo wpisanego wieku kostnego
       (advancedGrowthData bywa nieprzeliczone, m.in. po odtworzeniu sesji).
       Przeliczenie musi poprzedzać sprawdzenie publicationCharts, bo może
       zaktualizować także stan trybu publikacji. */
    recalc();
    var useDs = dsPatient();
    if ((ctxId !== 'pub' || useDs) && w.VildaDsSource && typeof w.VildaDsSource.getState === 'function') {
      var dsState = w.VildaDsSource.getState();
      var patientId = creatorPatientId();
      if (patientId && (!dsState || dsState.patientId !== patientId || dsState.status !== 'ready')) {
        alert('Poczekaj na wczytanie danych pacjenta, a następnie otwórz kreator.');
        return;
      }
    }
    if (w.VildaProAccess && typeof w.VildaProAccess.hasAccess === 'function' && !w.VildaProAccess.hasAccess()) {
      alert('Kreator siatek jest funkcj\u0105 PRO. Uaktywnij plan PRO, aby korzysta\u0107 z tej funkcji.');
      return;
    }
    if (ctxId === 'pub' && !useDs && !w.publicationCharts) {
      alert('W\u0142\u0105cz najpierw prze\u0142\u0105cznik \u201eSiatki do publikacji\u201d, aby otworzy\u0107 kreator adnotacji.');
      return;
    }
    if (ctxId !== 'pub' || useDs) {
      var ageEl0 = document.getElementById('age');
      var ageMEl0 = document.getElementById('ageMonths');
      var months0 = Math.round((ageEl0 && parseFloat(ageEl0.value) || 0) * 12 + (ageMEl0 && parseFloat(ageMEl0.value) || 0));
      if (useDs) ctxId = dsAnnotationContext(months0);
      var minMo = useDs ? 0 : ctxId === 'olaf' ? 36 : (ctxId === 'palInfant' || ctxId === 'who' ? 0 : 12);
      var maxMo = useDs ? 240 : ctxId === 'who' ? 35 : 216;
      if (!(months0 >= minMo && months0 <= maxMo)) {
        alert(useDs ? 'Kreator siatek Zemel 2015 jest dostępny dla wieku 0–20 lat.' : ctxId === 'olaf'
          ? 'Kreator siatki OLAF (3\u201318 lat) jest dost\u0119pny dla wieku od 3 do 18 lat.'
          : (ctxId === 'who'
            ? 'Kreator siatki WHO (0\u20133 lata) jest dost\u0119pny dla wieku do 3 lat.'
            : (ctxId === 'palInfant'
            ? 'Kreator siatki Palczewskiej 0\u20133 lata jest dost\u0119pny dla wieku od 0 do 18 lat.'
            : 'Kreator siatki Palczewskiej 1\u201318 lat jest dost\u0119pny dla wieku od 1 do 18 lat.')));
        return;
      }
    }
    creatorContext = ctxId;
    creatorDs = useDs;
    creatorOwnerId = useDs ? creatorPatientId() : null;
    creatorOwnerRoot = null;
    ensureStyle();
    /* P-KREATOR-POZIOM: zwykła siatka 1–18 lat z wybranym PDF „1 strona A4
       poziomo” edytuje stronę poziomą; gdy jej podgląd nie powstanie, PDF
       też wraca do pionu (generator), więc Kreator zostaje w pionie. */
    var layout = !useDs && ctxId === 'palRegular' ? preferredLayout() : 'portrait';
    editLayout = layout;
    var canvases = buildPreviewCanvases(layout);
    if (!canvases && layout === 'landscape') {
      layout = 'portrait';
      editLayout = layout;
      canvases = buildPreviewCanvases(layout);
    }
    if (!canvases) {
      editLayout = 'portrait';
      alert('Nie uda\u0142o si\u0119 przygotowa\u0107 podgl\u0105du siatek. Uzupe\u0142nij wiek, p\u0142e\u0107, mas\u0119 i wzrost, a nast\u0119pnie spr\u00f3buj ponownie.');
      return;
    }

    /* Pe\u0142noekranowy tryb roboczy: warstwa na ca\u0142y viewport, strona pod spodem
       zablokowana (lockBodyScroll). */
    var isRegular = !useDs && ctxId === 'palRegular';
    var isOlaf = !useDs && ctxId === 'olaf';
    var isInfant = !useDs && ctxId === 'palInfant';
    var isWho = !useDs && ctxId === 'who';
    var creatorTitle = useDs ? 'Kreator siatek — zespół Downa · Zemel 2015' : isOlaf
      ? 'Kreator siatek — OLAF 3–18 lat'
      : (isWho
        ? 'Kreator siatek — WHO 0–3 lata'
        : (isInfant
        ? 'Kreator siatek — Palczewska 0–3 lata'
        : (isRegular ? 'Kreator siatek — Palczewska 1–18 lat' : 'Kreator siatek do publikacji')));
    var panel = el('div', 'position:fixed;inset:0;z-index:10000;box-sizing:border-box;background:#ffffff;display:flex;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;', { id: OVERLAY_ID, role: 'dialog', 'aria-modal': 'true', 'aria-label': creatorTitle });
    ['pointerdown', 'pointermove', 'pointerup', 'click', 'keydown'].forEach(function (event) {
      panel.addEventListener(event, function (e) {
        if (!ui || ui.panel !== panel) { e.stopImmediatePropagation(); return; }
        if (creatorDs && !dsCreatorCurrent()) {
          e.preventDefault(); e.stopImmediatePropagation();
          closeCreator(!sameCreatorPatient());
        }
      }, true);
    });

    /* Nag\u0142\u00f3wek */
    var head = el('div', 'display:flex;align-items:center;gap:0.6rem;padding:0.65rem 0.9rem;background:' + COLORS.card + ';border-bottom:1px solid ' + COLORS.border + ';flex-wrap:wrap;');
    var title = el('span', 'font-weight:700;color:' + COLORS.primary + ';font-size:0.95rem;', null, creatorTitle);
    var proSup = el('sup', 'font-size:0.62em;font-weight:800;margin-left:2px;', { class: 'pro-superscript' }, 'PRO');
    title.appendChild(proSup);
    var titleSuffix = el('small', 'font-weight:600;color:' + COLORS.muted + ';margin-left:0.4rem;', { class: 'pubc-long' }, '· A4 poziomo');
    titleSuffix.hidden = true;
    title.appendChild(titleSuffix);
    var tabs = el('div', 'display:flex;gap:0.35rem;margin-left:auto;', { role: 'tablist' });
    var tabCss = BTN_BASE + 'padding:0.3rem 0.9rem;font-size:0.85rem;font-weight:600;';
    var tabH = el('button', tabCss, { type: 'button', role: 'tab', class: 'pubc-tab' }, 'Wzrost');
    var tabW = el('button', tabCss, { type: 'button', role: 'tab', class: 'pubc-tab' }, 'Masa cia\u0142a');
    append(tabs, tabH, tabW);
    var closeBtn = el('button', BTN_BASE + 'font-size:1.25rem;padding:0.15rem 0.4rem;', { type: 'button', class: 'pubc-ghost', 'aria-label': 'Zamknij kreator' }, '\u2715');
    append(head, title, tabs, closeBtn);

    /* Pasek narz\u0119dzi: zoom + status zapisu */
    var toolbar = el('div', 'display:flex;align-items:center;gap:0.4rem;padding:0.5rem 0.9rem;border-bottom:1px solid ' + COLORS.border + ';flex-wrap:wrap;background:#fff;');
    var zoomCss = BTN_BASE + 'padding:0.25rem 0.65rem;font-size:0.95rem;font-weight:700;';
    var zoomOut = el('button', zoomCss, { type: 'button', class: 'pubc-neutral', 'aria-label': 'Oddal siatk\u0119' }, '\u2212');
    var zoomLabel = el('span', 'min-width:3.2rem;text-align:center;font-size:0.82rem;color:' + COLORS.text + ';font-variant-numeric:tabular-nums;', { 'aria-live': 'polite' }, '100%');
    var zoomIn = el('button', zoomCss, { type: 'button', class: 'pubc-neutral', 'aria-label': 'Przybli\u017c siatk\u0119' }, '+');
    var zoomFit = el('button', BTN_BASE + 'padding:0.25rem 0.65rem;font-size:0.8rem;font-weight:600;', { type: 'button', class: 'pubc-outline' }, 'Dopasuj');
    var saveNote = el('span', 'font-size:0.76rem;color:#2e7d32;opacity:0.55;transition:opacity 0.2s;margin-left:auto;', { title: 'Uk\u0142ad zapisywany automatycznie w danych karty' }, '\u2713 zapisano');
    /* Narz\u0119dzia wolnych adnotacji: strza\u0142ka do dowolnego miejsca / etykieta */
    var toolSep = el('span', 'width:1px;align-self:stretch;background:' + COLORS.border + ';margin:0 0.3rem;');
    var toolCss = BTN_BASE + 'padding:0.25rem 0.65rem;font-size:0.8rem;font-weight:600;';
    var addArrowBtn = el('button', toolCss, { type: 'button', class: 'pubc-neutral pubc-tool', 'aria-pressed': 'false', title: 'Kliknij, a potem wska\u017c miejsce na siatce' }, '+ Strza\u0142ka');
    var addLabelBtn = el('button', toolCss, { type: 'button', class: 'pubc-neutral pubc-tool', 'aria-pressed': 'false', title: 'Kliknij, a potem wska\u017c miejsce na siatce' }, '+ Etykieta');
    var addBracketBtn = el('button', toolCss, { type: 'button', class: 'pubc-neutral pubc-tool', 'aria-pressed': 'false', title: 'Kliknij, a potem wska\u017c DWA punkty pomiaru do spi\u0119cia klamr\u0105; poprzeczk\u0119 mo\u017cna potem przeci\u0105gn\u0105\u0107 wy\u017cej lub ni\u017cej' }, '+ Klamra');
    var elemBtn = el('button', toolCss, { type: 'button', class: 'pubc-neutral pubc-tool', 'aria-pressed': 'false', title: 'Poka\u017c/ukryj elementy siatki w tym wydruku' }, 'Elementy siatki');
    append(toolbar, zoomOut, zoomLabel, zoomIn, zoomFit, toolSep, addArrowBtn, addLabelBtn, addBracketBtn, elemBtn);
    /* Przełącznik układu PDF zwykłej siatki 1–18 lat — ten sam wybór co
       „Układ PDF” pod przyciskiem siatki (siatki do publikacji, OLAF, WHO
       i 0–3 lata mają zawsze jedną stronę pionowo). */
    var layoutSeg = null;
    var segBtns = {};
    var landMod = landscapeModule();
    if (isRegular && landMod && typeof landMod.writeLayout === 'function') {
      layoutSeg = el('span', null, { class: 'pubc-seg', role: 'group', 'aria-label': 'Układ PDF' });
      /* separator w grupie — zawija się razem z przełącznikiem na wąskim ekranie */
      append(layoutSeg, el('span', 'width:1px;align-self:stretch;background:' + COLORS.border + ';margin:0 0.3rem;'),
        el('span', null, { class: 'pubc-seg-label' }, 'Układ'));
      [['portrait', '2 strony · ', 'pion'], ['landscape', '1 strona · ', 'poziom']].forEach(function (d) {
        var b = el('button', toolCss, { type: 'button', class: 'pubc-neutral pubc-tool', 'aria-pressed': 'false', 'data-layout': d[0] });
        append(b, el('span', null, { class: 'pubc-long' }, d[1]), document.createTextNode(d[2]));
        segBtns[d[0]] = b;
        append(layoutSeg, b);
      });
      append(toolbar, layoutSeg);
    }
    append(toolbar, saveNote);

    /* Panel prze\u0142\u0105cznik\u00f3w element\u00f3w siatki (per wydruk) \u2014 rozwijany z animacj\u0105
       (klasa pubc-opts we wstrzykiwanym arkuszu; max-height ustawiane z JS) */
    var optsPanel = el('div', null, { class: 'pubc-opts' });
    var optsWrap = el('div', 'display:flex;flex-wrap:wrap;gap:0.5rem 2rem;padding:0.5rem 0.9rem 0.6rem;');
    ['header', 'chart'].forEach(function (group) {
      var col = el('div', 'display:flex;flex-direction:column;gap:0.2rem;min-width:16rem;');
      append(col, el('span', 'font-size:0.68rem;letter-spacing:0.06em;text-transform:uppercase;color:' + COLORS.muted + ';margin-bottom:2px;', null,
        group === 'header' ? 'Nag\u0142\u00f3wek i stopka' : 'Elementy siatki'));
      PUB_OPTION_DEFS.forEach(function (def) {
        if (def.group !== group) return;
        if (useDs && ['footer', 'bandReference', 'heightLabel', 'weightLabel'].indexOf(def.key) < 0) return;
        /* strona OLAF nie rysuje stopki — opcja bez zastosowania */
        if (isOlaf && def.key === 'footer') return;
        /* strona 0–3 nie ma wiersza rodziców ani rombu MPH (MPH leży na 18 r.ż.) */
        if (isInfant && (def.key === 'parentsHeader' || def.key === 'mph')) return;
        /* strona WHO nie rysuje wiersza rodziców, rombu MPH ani ramki
           podsumowania (budowniczy pomija ją dla zakresu do 35 mies.) */
        if (isWho && (def.key === 'parentsHeader' || def.key === 'mph' || def.key === 'summary')) return;
        var lab = el('label', 'display:flex;align-items:center;gap:7px;cursor:pointer;margin:0;font-size:0.8rem;color:' + COLORS.text + ';width:auto;');
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'pubc-optcb';
        cb.setAttribute('data-opt', def.key);
        cb.style.cssText = 'width:auto;margin:0;padding:0;accent-color:' + COLORS.primary + ';';
        cb.addEventListener('change', function () {
          setOption(def.key, cb.checked);
          scheduleSave();
          flashSaveNote();
          refreshPreview();
        });
        append(lab, cb, document.createTextNode(useDs && def.key === 'footer' ? 'Źródło danych i stopka'
          : (isRegular || isOlaf || isInfant || isWho) && def.regLabel ? def.regLabel : def.label));
        append(col, lab);
      });
      append(optsWrap, col);
    });
    append(optsPanel, optsWrap);

    function syncOptionCheckboxes() {
      optsPanel.querySelectorAll('.pubc-optcb').forEach(function (cb) {
        cb.checked = isElementEnabled(cb.getAttribute('data-opt'));
      });
    }
    elemBtn.addEventListener('click', function () {
      var open = !optsPanel.classList.contains('pubc-opts-open');
      if (open) {
        syncOptionCheckboxes();
        optsPanel.classList.add('pubc-opts-open');
        optsPanel.style.maxHeight = optsPanel.scrollHeight + 'px';
      } else {
        /* start animacji zwijania od aktualnej wysokości */
        optsPanel.style.maxHeight = optsPanel.scrollHeight + 'px';
        void optsPanel.offsetHeight;
        optsPanel.classList.remove('pubc-opts-open');
        optsPanel.style.maxHeight = '0px';
      }
      elemBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
      elemBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    /* Po rozwinięciu zdejmij sztywny max-height — inaczej późniejsze
       zawinięcie tekstu lub zmiana szerokości okna przycina dolne checkboxy. */
    optsPanel.addEventListener('transitionend', function (ev) {
      if (ev.propertyName !== 'max-height') return;
      if (optsPanel.classList.contains('pubc-opts-open')) optsPanel.style.maxHeight = 'none';
    });

    /* Obszar tre\u015bci: przewija si\u0119 w pionie (siatka + pomoc + lista adnotacji),
       a sama siatka ma sta\u0142\u0105 wysoko\u015b\u0107 z w\u0142asnym przewijaniem w obu osiach \u2014
       dzi\u0119ki temu lista pod siatk\u0105 jest zawsze osi\u0105galna. */
    var body = el('div', 'flex:1 1 auto;min-height:0;overflow-y:auto;padding:0.55rem 0.9rem;');
    var wraps = {};
    var inners = {};
    var scrolls = {};
    var bases = {};
    var overlays = {};
    ['height', 'weight'].forEach(function (chart) {
      var wrap = el('div', chart === 'weight' ? 'display:none;' : '');
      var scroll = el('div', 'height:min(62vh, 820px);overflow:auto;border:1px solid ' + COLORS.border + ';border-radius:8px;background:#eef3f3;padding:8px;box-sizing:border-box;');
      var inner = el('div', 'position:relative;width:fit-content;margin:0 auto;');
      var base = canvases[chart];
      base.style.cssText = 'display:block;width:900px;height:auto;background:#fff;';
      var overlay = document.createElement('canvas');
      var dims = overlayDims(layout, base);
      overlay.width = dims.w;
      overlay.height = dims.h;
      overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:pointer;';
      append(inner, base, overlay);
      append(scroll, inner);
      append(wrap, scroll);
      wraps[chart] = wrap;
      inners[chart] = inner;
      scrolls[chart] = scroll;
      bases[chart] = base;
      overlays[chart] = overlay;
      body.appendChild(wrap);
    });
    var help = el('div', 'display:flex;gap:0.4rem 1rem;flex-wrap:wrap;font-size:0.76rem;color:' + COLORS.muted + ';margin-top:0.55rem;justify-content:center;');
    var helpTexts = {};
    [['Kliknij punkt', 'dodaj / edytuj komentarz'], ['Przeci\u0105gnij ramk\u0119', 'zmie\u0144 po\u0142o\u017cenie', 'drag'], ['Kliknij ramk\u0119', 'edytuj / rozdziel tre\u015b\u0107 mi\u0119dzy siatki'], ['Kliknij drugi wykres', 'prze\u0142\u0105cz aktywny wykres', 'other']].forEach(function (pair) {
      var s = el('span', null, null, null);
      var t = document.createTextNode(' \u2014 ' + pair[1]);
      append(s, el('b', 'color:' + COLORS.text + ';font-weight:600;', null, pair[0]), t);
      if (pair[2]) helpTexts[pair[2]] = { item: s, text: t };
      append(help, s);
    });
    helpTexts.other.item.hidden = true;
    body.appendChild(help);
    var listEl = el('div', 'margin-top:0.55rem;', { class: 'pubc-list' });
    body.appendChild(listEl);

    /* Edytor komentarza (nak\u0142adka pozycjonowana przy ramce, przewija si\u0119 z siatk\u0105).
       Pozwala rozdzieli\u0107 tre\u015b\u0107 mi\u0119dzy siatki (wsp\u00f3lna / tylko ta siatka) oraz
       ukry\u0107 adnotacj\u0119 na aktywnej siatce, zostawiaj\u0105c j\u0105 na drugiej. */
    var editor = el('div', 'position:absolute;z-index:30;background:#fff;border:1.5px solid ' + COLORS.primary + ';border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,0.25);padding:0.55rem;width:264px;box-sizing:border-box;display:none;');
    editor.className = 'pubc-edytor';
    editor.vildaUnsaved = function () { return editor.style.display !== 'none' && editorValues(editor) !== editor._opened; };
    var ta = document.createElement('textarea');
    ta.maxLength = 120;
    ta.setAttribute('aria-label', 'Tre\u015b\u0107 komentarza');
    ta.style.cssText = 'width:100%;height:64px;resize:none;border:1px solid ' + COLORS.border + ';border-radius:6px;font-family:inherit;font-size:0.85rem;padding:0.35rem 0.45rem;box-sizing:border-box;background:#fff;color:' + COLORS.text + ';box-shadow:none;margin:0;';
    var scopeRow = el('div', 'display:flex;flex-direction:column;gap:2px;margin-top:0.4rem;');
    function scopeOption(cls, label) {
      var lab = el('label', 'display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;font-size:0.76rem;color:' + COLORS.text + ';width:auto;');
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'pubc-scope';
      input.className = cls;
      input.style.cssText = 'width:auto;margin:0;padding:0;accent-color:' + COLORS.primary + ';';
      append(lab, input, document.createTextNode(label));
      return lab;
    }
    var scopeShared = scopeOption('pubc-scope-shared', 'Tre\u015b\u0107 wsp\u00f3lna dla obu siatek');
    var scopeOwn = scopeOption('pubc-scope-own', 'Tre\u015b\u0107 tylko dla tej siatki');
    append(scopeRow, scopeShared, scopeOwn);
    /* Rozmiar czcionki ramki */
    var fsRow = el('div', 'display:flex;align-items:center;gap:6px;margin-top:0.4rem;font-size:0.76rem;color:' + COLORS.text + ';');
    var fsSelect = document.createElement('select');
    fsSelect.className = 'pubc-fs';
    fsSelect.style.cssText = 'width:auto;flex:1;margin:0;padding:0.15rem 0.3rem;border:1px solid ' + COLORS.border + ';border-radius:6px;font-size:0.78rem;background:#fff;color:' + COLORS.text + ';font-family:inherit;';
    var fsLabels = { 28: 'ma\u0142a', 40: 'normalna', 52: 'du\u017ca', 64: 'bardzo du\u017ca' };
    FONT_CHOICES.forEach(function (fsVal) {
      var opt = document.createElement('option');
      opt.value = String(fsVal);
      opt.textContent = (fsLabels[fsVal] || fsVal) + ' (' + fsVal + ' px)';
      fsSelect.appendChild(opt);
    });
    append(fsRow, el('span', 'white-space:nowrap;', null, 'Czcionka:'), fsSelect);
    var edBtnCss = BTN_BASE + 'flex:1;padding:0.32rem 0.4rem;font-size:0.78rem;font-weight:600;';
    var edBtns = el('div', 'display:flex;gap:0.4rem;margin-top:0.45rem;');
    var edSave = el('button', edBtnCss, { type: 'button', class: 'pubc-save pubc-primary' }, 'Zapisz');
    var edCancel = el('button', edBtnCss, { type: 'button', class: 'pubc-cancel pubc-neutral' }, 'Anuluj');
    append(edBtns, edSave, edCancel);
    var edBtns2 = el('div', 'display:flex;gap:0.4rem;margin-top:0.4rem;');
    var edHide = el('button', edBtnCss, { type: 'button', class: 'pubc-hide pubc-neutral' }, 'Ukryj na tej siatce');
    var edDel = el('button', edBtnCss, { type: 'button', class: 'pubc-del pubc-danger' }, 'Usu\u0144');
    append(edBtns2, edHide, edDel);
    append(editor, ta, scopeRow, fsRow, edBtns, edBtns2);
    inners.height.appendChild(editor);

    /* Stopka */
    var foot = el('div', 'display:flex;align-items:center;justify-content:flex-end;gap:0.5rem;padding:0.6rem 0.9rem;border-top:1px solid ' + COLORS.border + ';background:' + COLORS.card + ';flex-wrap:wrap;');
    var resetBtn = el('button', BTN_BASE + 'padding:0.5rem 0.8rem;font-size:0.85rem;font-weight:600;', { type: 'button', class: 'pubc-outline' }, 'Przywr\u00f3\u0107 uk\u0142ad automatyczny');
    var resetLong = el('span', null, null, ' (poziom)');
    resetLong.hidden = true;
    resetBtn.appendChild(resetLong);
    var genBtn = el('button', BTN_BASE + 'padding:0.55rem 0.9rem;font-size:0.88rem;font-weight:700;', { type: 'button', class: 'pubc-primary' });
    var genPortrait = el('span', null, null, 'Generuj siatki (PDF)');
    var genLandscape = el('span', null, null, 'Generuj PDF');
    append(genLandscape, el('span', null, { class: 'pubc-long' }, ' \u00b7 1 strona A4 poziomo'));
    genLandscape.hidden = true;
    append(genBtn, genPortrait, genLandscape);
    append(foot, resetBtn, genBtn);

    append(panel, head, toolbar, optsPanel, body, foot);
    document.body.appendChild(panel);
    lockBodyScroll();

    ui = {
      panel: panel,
      wraps: wraps,
      inners: inners,
      scrolls: scrolls,
      bases: bases,
      overlays: overlays,
      tabs: { height: tabH, weight: tabW },
      listEl: listEl,
      editor: editor,
      saveNote: saveNote,
      saveNoteTimer: null,
      zoomLabel: zoomLabel,
      zoom: 1,
      fitWidth: 900,
      active: 'height',
      selectedKey: null,
      snapGuides: null,
      placeMode: null,
      bracketFirst: null,
      toolBtns: { arrow: addArrowBtn, label: addLabelBtn, bracket: addBracketBtn },
      editorParts: { scopeRow: scopeRow, fsRow: fsRow, fsSelect: fsSelect, hideBtn: edHide },
      items: {},
      points: {},
      layout: layout,
      layoutParts: {
        seg: layoutSeg,
        segBtns: segBtns,
        titleSuffix: titleSuffix,
        dragHint: helpTexts.drag.text,
        otherHint: helpTexts.other.item,
        resetBtn: resetBtn,
        resetLong: resetLong,
        genPortrait: genPortrait,
        genLandscape: genLandscape
      },
      onKeyDown: function (evt) {
        if (evt.key !== 'Escape') return;
        /* Escape najpierw wyłącza tryb wstawiania, dopiero potem zamyka kreator */
        if (ui && ui.placeMode) setPlaceMode(ui.placeMode);
        else closeCreator();
      }
    };
    /* Dopasowanie 100% = szeroko\u015b\u0107 kontenera przewijania (bez paddingu);
       strona pozioma mie\u015bci si\u0119 w nim ca\u0142a, a na w\u0105skim ekranie startuje
       w powi\u0119kszeniu z aktywnym wykresem na ca\u0142\u0105 szeroko\u015b\u0107 */
    ui.fitWidth = computeFitWidth();
    ui.zoom = startZoom();
    applyZoom();
    syncLayoutUi();
    Object.keys(segBtns).forEach(function (k) {
      segBtns[k].addEventListener('click', function () { setLayout(k); });
    });

    tabH.addEventListener('click', function () { activateChart('height'); });
    tabW.addEventListener('click', function () { activateChart('weight'); });
    closeBtn.addEventListener('click', closeCreator);
    document.addEventListener('keydown', ui.onKeyDown);
    zoomIn.addEventListener('click', function () { setZoom(ui.zoom + ZOOM_STEP); });
    zoomOut.addEventListener('click', function () { setZoom(ui.zoom - ZOOM_STEP); });
    zoomFit.addEventListener('click', function () { setZoom(1); });
    addArrowBtn.addEventListener('click', function () { setPlaceMode('arrow'); });
    addLabelBtn.addEventListener('click', function () { setPlaceMode('label'); });
    addBracketBtn.addEventListener('click', function () { setPlaceMode('bracket'); });
    resetBtn.addEventListener('click', function () {
      resetLayout(ui.active);
      scheduleSave();
      renderOverlay();
      flashSaveNote();
    });
    genBtn.addEventListener('click', function () {
      try {
        if (creatorDs) { generateDsChart().catch(function () { alert('Nie udało się wygenerować pliku PDF. Spróbuj ponownie.'); }); return; }
        if (creatorContext === 'olaf' || creatorContext === 'who') {
          /* PDF strony OLAF/WHO tą samą ścieżką co przycisk karty (źródło
             przypięte na czas asynchronicznego generowania) */
          if (typeof w.generateCentileChart !== 'function') return;
          var prevSrc = w.overrideCentileSource;
          w.overrideCentileSource = creatorContext === 'who' ? 'WHO' : 'OLAF';
          Promise.resolve(w.generateCentileChart())
            .catch(function () { /* ignore */ })
            .then(function () {
              if (prevSrc === undefined) { try { delete w.overrideCentileSource; } catch (e2) { w.overrideCentileSource = undefined; } }
              else w.overrideCentileSource = prevSrc;
            });
          return;
        }
        if (typeof w.generatePalczewskaCentileCharts !== 'function') return;
        if (creatorContext === 'palRegular' || creatorContext === 'palInfant') {
          /* WYSIWYG: PDF z kreatora zwykłej siatki zawsze w kolorowym stylu,
             nawet gdy przełącznik publikacji jest gdzieś włączony */
          var pf = w.publicationCharts;
          w.publicationCharts = false;
          Promise.resolve(w.generatePalczewskaCentileCharts())
            .catch(function () { /* ignore */ })
            .then(function () { w.publicationCharts = pf; });
        } else {
          w.generatePalczewskaCentileCharts();
        }
      } catch (e) { /* ignore */ }
    });

    setupInteractions();
    switchTab('height');
    scrollToChart('height');
    creatorOwnerRoot = useDs ? w.chartCreatorData : null;
  }

  /* Arkusz wstrzykiwany od razu, żeby przycisk „Kreator adnotacji” w wierszu
     przełącznika miał właściwe kolory także pod liquid glass. */
  if (typeof document !== 'undefined') {
    try { ensureStyle(); } catch (e) { /* ignore */ }
    ['vilda:patient-loaded', 'vilda:user-state-cleared'].forEach(function (event) {
      document.addEventListener(event, function () { if (ui && creatorDs) closeCreator(true); });
    });
    document.addEventListener('vilda:ds-source-state', function () {
      if (ui && creatorDs && !dsCreatorCurrent()) closeCreator(!sameCreatorPatient());
    });
    document.addEventListener('vilda:persist-restored', function () {
      if (ui && creatorDs && !dsCreatorCurrent()) closeCreator(!sameCreatorPatient());
    });
  }

  w.VildaPublicationCreator = {
    __vildaPublicationCreator: true,
    drawAnnotations: drawAnnotations,
    computeSnapshotLayout: computeSnapshotLayout,
    snapshotElementEnabled: snapshotElementEnabled,
    open: openCreator,
    buildDsPageCanvas: buildDsPageCanvas,
    generateDsChart: generateDsChart,
    close: closeCreator,
    /* Eksport wewnętrznych funkcji geometrii na potrzeby testów jednostkowych
       (testy wołają PRAWDZIWE funkcje produkcyjne — zob. AGENTS.md §3.5). */
    _wrapComment: wrapComment,
    _collectArrows: collectArrows,
    _collectFree: collectFree,
    _addFree: addFree,
    _updateFree: updateFree,
    _removeFree: removeFree,
    _collectPoints: collectPoints,
    _computeLayout: computeLayout,
    isElementEnabled: isElementEnabled,
    _setOption: setOption,
    _drawItems: drawItems,
    _applySnap: applySnap,
    _updateOverride: updateOverride,
    _arrowKey: arrowKey,
    _setSuppress: function (v) { suppressPainting = !!v; },
    _geomStore: geomStore,
    _geomStoreL: geomStoreL,
    _framePos: framePos,
    _resetLayout: resetLayout,
    _setOffset: setOffset,
    _setEditLayout: function (v) { editLayout = v === 'landscape' ? 'landscape' : 'portrait'; },
    _setContext: function (c) { creatorContext = STORE_CONTEXTS[c] ? c : 'pub'; },
    _advForContext: advForContext,
    _regRoot: regRoot,
    _growthRoot: growthRoot,
    _geomByContext: geomByContext,
    _setRegularRender: function (v) { regularRenderActive = !!v; },
    _setRenderContext: function (c) { renderContextId = STORE_CONTEXTS[c] ? c : null; }
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
