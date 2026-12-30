import { describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, oknoZSilnikiem, tablica, wczytajDoOkna } from '../support/silnik-bmi.mjs';
import { okno } from './sesja-zapisu-uprzaz.mjs';

function setup() {
  const win = oknoZSilnikiem({ __VILDA_HOME_GABINET_PREVIEW__: true });
  const files = ['vilda_dob_age.js', 'vilda_masa.js', 'vilda_sds_wzrostu.js', 'vilda_puberty_assessment.js',
    'vilda_trajectory_analysis.js', 'vilda_tempo_wzrastania.js', 'vilda_home_visit_projection.js',
    'vilda_home_visit_comparison_model.js', 'vilda_home_comparison_clinical.js'];
  for (const file of files) wczytajDoOkna(win, file);
  for (const name of ['LMS_INFANT_HEIGHT_BOYS', 'LMS_HEIGHT_WHO_BOYS', 'LMS_HEIGHT_BOYS']) win[name] = tablica(name);
  win.VildaSdsWzrostu.ustawDane({ palCentyl: (s, a, c) => win.VildaCentileInterp.palCentileValue(s, a, c, 'HT') });
  win.BMI = new Function('CM_TO_M', 'return ' + funkcjaZ(appSrc, 'BMI'))(100);
  win.vildaWiekDoSiatek = new Function('window', 'return ' + funkcjaZ(appSrc, 'vildaWiekDoSiatek'))(win);
  return win;
}

function visit(id, when, fields, source = 'OLAF', clinical = {}) {
  return { patientId: 'A', visitId: id, clinicalDateISO: when, origin: 'explicit',
    payload: { user: { measuredAtISO: when, sex: 'M', ...fields }, zscore: { dataSource: source }, clinical } };
}
const first = { age: 8, ageMonths: 2, weight: 26, height: 126, waist: 58, hip: 66 };
const last = { age: 8, ageMonths: 9, weight: 29.5, height: 129, waist: 61, hip: 68 };
const metric = (report, key) => report.rows.find(item => item.key === key);

function measuredVisit(id, date, fields) {
  const row = visit(id, date, {dobISO: '2015-08-07', ...fields});
  row.payload.visit = {patientId: row.patientId, visitId: id, clinicalDateISO: date, origin: 'explicit'};
  return {...row, snapshotId: 'snapshot-' + id, rev: 1};
}

function chart(history) {
  const win = setup(), model = win.VildaHomeVisitComparisonModel;
  const vault = okno({krypto: false, dodatki: {VildaGrowthMode: {pro: () => true, free: () => false}}});
  win.VildaGrowthHistory = vault.win.VildaGrowthHistory;
  const current = measuredVisit('current', '2026-12-18', {age: 11, ageMonths: 4, height: 149, weight: 40, waist: 61, hip: 70});
  const previous = measuredVisit('previous', '2026-03-16', {age: 10, ageMonths: 7, height: 141, weight: 36, waist: 59});
  current.payload.advanced = {data: {measurements: history}};
  const rows = [current, previous];
  const state = {visitId: current.visitId, date: current.clinicalDateISO, snapshotId: current.snapshotId,
    revision: current.rev, mode: 'browse'};
  const select = choice => model.select('A', rows, state, current.payload, null, null, choice);
  const compare = pair => win.VildaHomeComparisonClinical.compare(pair.reference, pair.current);
  return {win, current, previous, rows, state, select, compare};
}

describe('Szybki wybór pomiaru na karcie PRO', () => {
  it('domyślnie pozostaje przy wizycie, odróżnia dwa dni tego samego miesiąca oraz dwa wpisy bez daty', () => {
    const undated = {ageMonths: 129, height: 143, weight: 37};
    const {rows, previous, select, compare} = chart([
      {uid: 'm-visit-previous', ageMonths: 127, height: 141, weight: 36, dateISO: '2026-03-16'},
      {uid: 'm-visit-current', ageMonths: 136, height: 149, weight: 40, dateISO: '2026-12-18'},
      {...undated}, {...undated},
      {uid: 'eleventh', ageMonths: 133, height: 146, weight: 38, dateISO: '2026-09-11'},
      {uid: 'last', ageMonths: 133, height: 147, weight: 38.5, dateISO: '2026-09-24'}
    ]);
    const original = JSON.stringify(rows), initial = select();
    expect(initial.reference).toBe(previous);
    expect(initial.measurements).toHaveLength(5);
    expect(initial.elapsedDays).toBe(277);
    expect(compare(initial).velocity).toMatchObject({value: '10,5 cm/rok', text: expect.stringContaining('277 dni')});
    expect(initial.measurements[0]).toMatchObject({source: 'visit', previous: true, waist: 59});
    const latest = select('latest');
    expect(latest.measurement).toMatchObject({source: 'history', uid: 'last', dateISO: '2026-09-24'});
    expect(latest.elapsedDays).toBe(85);
    expect(compare(latest)).toMatchObject({velocity: null, velocityReason: 'Odstęp poniżej 6 mies.'});
    expect(metric(compare(latest), 'height').delta).toBe(2);
    expect(metric(compare(latest), 'weight').delta).toBe(1.5);
    expect(metric(compare(latest), 'waist')).toBeUndefined();
    const earlier = select(initial.measurements.find(item => item.uid === 'eleventh').id);
    expect(earlier.elapsedDays).toBe(98);
    expect(metric(compare(earlier), 'height').delta).toBe(3);
    const withoutDay = initial.measurements.filter(item => !item.dateISO);
    expect(withoutDay).toHaveLength(2);
    expect(withoutDay[0].id).not.toBe(withoutDay[1].id);
    for (const item of withoutDay) {
      const selected = select(item.id), result = compare(selected);
      expect(selected.elapsedDays).toBeNull();
      expect(result).toMatchObject({velocity: null, velocityReason: 'Brak daty pomiaru', context: []});
      expect(metric(result, 'height').delta).toBe(6);
      expect(result.rows.every(row => row.deltaSds === null && row.interpretation === null)).toBe(true);
    }
    expect(select().reference).toBe(previous);
    expect(JSON.stringify(rows)).toBe(original);
  });

  it('nie rozstrzyga remisów kolejnością wpisów ani datą zapisu i nie myli starszej daty wizyty z datą pomiaru', () => {
    const history = [{uid: 'one', ageMonths: 133, height: 146}, {uid: 'two', ageMonths: 133, height: 148}];
    const {select, previous, compare} = chart(history);
    expect(select().latestMeasurement).toBeNull();
    history.reverse();
    history[0].dateISO = '2026-09-24';
    expect(select().latestMeasurement).toBeNull();
    history[1].dateISO = '2026-09-24';
    expect(select().latestMeasurement).toBeNull();
    expect(metric(compare(select(select().measurements.find(item => item.uid === 'two').id)), 'height').delta).toBe(1);
    previous.payload.user.measuredAtISO = null;
    const selected = select(select().measurements[0].id);
    expect(selected.measurement.source).toBe('visit');
    expect(selected.elapsedDays).toBeNull();
    expect(compare(selected).velocityReason).toBe('Brak daty pomiaru');
  });

  it('na pierwszej otwartej wizycie porównuje osobne pomiary i zachowuje próg 6 miesięcy mimo różnych długości półrocza', () => {
    const point = {uid: 'six', ageMonths: 125, height: 144, dateISO: '2026-01-10'};
    const {win, current, rows, state, select, compare} = chart([point]);
    rows.length = 0;
    Object.assign(state, {mode: 'new', snapshotId: null, revision: null});
    Object.assign(current.payload.user, {age: 10, ageMonths: 11, measuredAtISO: '2026-07-09'});
    expect(select().reference).toBeNull();
    expect(compare(select('latest')).velocityReason).toBe('Odstęp poniżej 6 mies.');
    current.payload.user.measuredAtISO = '2026-07-10';
    const calculate = vi.spyOn(win.VildaTempoWzrastania, 'odcinek');
    const selected = select('latest'), result = compare(selected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(selected.elapsedDays).toBe(181);
    expect(result.velocity.value).toBe('10,1 cm/rok');
    expect(result.rows.map(row => row.key)).toEqual(['height']);
    expect(win.VildaHomeComparisonClinical.compare(selected.current, selected.current).rows).toEqual([]);
    expect(win.VildaHomeComparisonClinical.compare({...selected.reference}, selected.current).rows).toEqual([]);
    point.dateISO = '2026-07-10';
    point.ageMonths = 131;
    state.date = current.payload.visit.clinicalDateISO = '2027-01-10';
    Object.assign(current.payload.user, {age: 11, ageMonths: 5, measuredAtISO: '2027-01-10'});
    expect(select('latest').elapsedDays).toBe(184);
    expect(compare(select('latest')).velocity.value).toBe('9,9 cm/rok');
  });

  it('odrzuca nieaktualny wybór po korekcie dnia, usunięciu, zmianie wersji i zmianie pacjenta', () => {
    const history = [{uid: 'date', ageMonths: 129, dateISO: '2026-05-10', height: 143}];
    const {current, previous, state, select, compare} = chart(history);
    state.mode = 'edit';
    const original = select('latest');
    history[0].dateISO = '2026-05-23';
    expect(select(original.measurement.id)).toMatchObject({measurementMissing: true, measurement: null});
    const corrected = select('latest');
    expect(compare(corrected).velocity.value).not.toBe(compare(original).velocity.value);
    history.pop();
    expect(select(corrected.measurement.id).measurementMissing).toBe(true);
    const stored = select('latest').measurement.id;
    previous.rev++;
    expect(select(stored).measurementMissing).toBe(true);
    const revised = select('latest').measurement.id;
    current.payload.user.measurementUid = 'another-observation';
    expect(select(revised).measurementMissing).toBe(true);
    current.payload.visit.patientId = 'B';
    expect(select(revised)).toMatchObject({measurementMissing: true, current: null, measurements: []});
  });

  it('łączy jedynie zgodne kopie o tym samym UID, zachowuje dodatkową datę i oznacza sprzeczne wersje', () => {
    const archived = {uid: 'm-visit-previous', ageMonths: 127, height: 141, dateISO: '2026-03-16'};
    const {previous, select, compare} = chart([archived]);
    previous.payload.user.measuredAtISO = null;
    expect(select().measurements).toHaveLength(1);
    expect(select('latest').measurement).toMatchObject({dateISO: '2026-03-16', height: 141, weight: 36, waist: 59});
    expect(compare(select('latest')).velocity.value).toBe('10,5 cm/rok');
    expect(previous.payload.user.measuredAtISO).toBeNull();
    archived.height = 142;
    const {measurements, latestMeasurement} = select();
    expect(measurements.map(item => item.source)).toEqual(['visit', 'history']);
    expect(measurements.every(item => item.conflict)).toBe(true);
    expect(latestMeasurement).toBeNull();
    expect(metric(compare(select(measurements[1].id)), 'height').delta).toBe(7);
  });

  it('korekta tej samej migawki unieważnia wybraną wersję z historii i powiązany pomiar z własnym UID', () => {
    const {previous, select} = chart([
      {uid: 'm-visit-previous', ageMonths: 127, height: 142, dateISO: '2026-03-16'},
      {uid: 'linked', visitId: 'previous', snapshotId: 'snapshot-previous', ageMonths: 126, height: 140},
      {uid: 'independent', ageMonths: 125, height: 139}
    ]);
    const history = () => select().measurements.filter(item => item.source === 'history');
    const byUid = uid => history().find(item => item.uid === uid);
    const copy = byUid('m-visit-previous'), linked = byUid('linked'), other = byUid('independent');
    expect(copy.conflict).toBe(true);
    for (const item of [copy, linked, other]) expect(select(item.id).measurement?.id).toBe(item.id);
    previous.rev++;
    previous.payload.user.height = 140.5;
    expect(byUid('m-visit-previous').conflict).toBe(true);
    for (const item of [copy, linked]) {
      expect(select(item.id)).toMatchObject({measurementMissing: true, measurement: null});
      expect(select(byUid(item.uid).id).measurement?.uid).toBe(item.uid);
    }
    expect(select(other.id).measurement?.uid).toBe('independent');
  });

  it.each(['height', 'weight'])('po usunięciu %s z wizyty kopia nie przywraca pomiaru ani BMI', key => {
    const archived = {uid: 'm-visit-previous', ageMonths: 127, height: 141, weight: 36, dateISO: '2026-03-16'};
    const {previous, select, compare} = chart([archived]);
    const original = select('latest');
    expect(metric(compare(original), 'bmi')).toBeDefined();
    previous.rev++;
    previous.payload.user[key] = null;
    expect(select(original.measurement.id).measurementMissing).toBe(true);
    const corrected = select('latest');
    expect(corrected.measurements).toHaveLength(1);
    expect(corrected.measurement[key]).toBeNull();
    const report = compare(corrected);
    expect(metric(report, key)).toBeUndefined();
    expect(metric(report, 'bmi')).toBeUndefined();
    if (key === 'height') expect(report.velocity).toBeNull();
    else expect(report.velocity.value).toBe('10,5 cm/rok');
    expect(archived).toMatchObject({height: 141, weight: 36});
  });

  it.each(['deletedAtISO', 'invalidatedAtISO', 'voidedAtISO'])('odrzuca także kopię wycofanego źródła z własnym UID (%s)', marker => {
    const {previous, select} = chart([{uid: 'promoted', ageMonths: 127, height: 141, dateISO: '2026-03-16'}]);
    previous.payload.user.measurementUid = 'promoted';
    const original = select('latest').measurement;
    previous[marker] = '2026-12-17T12:00:00Z';
    expect(select(original.id)).toMatchObject({measurementMissing: true, measurements: [], latestMeasurement: null});
  });

  it('pomija cudze, usunięte i przyszłe dane, lustra GH i kalkulator Free, zachowuje samą masę', () => {
    const entry = {ageMonths: 133, dateISO: '2026-09-18', weight: 37};
    const {current, rows, previous, select, compare} = chart([
      {...entry, patientId: 'B'}, {...entry, deletedAtISO: '2026-09-19T12:00:00Z'},
      {...entry, uid: 'm-visit-removed'}, {...entry, dateISO: '2026-12-19'},
      {...entry, visitId: 'previous', snapshotId: 'old'},
      {...entry, ghId: 'sole', uid: 'observation'}, {...entry, uid: 'height-only', height: 145, weight: null}
    ]);
    current.payload.growthBasic = {data: {measurements: [entry]}};
    current.payload.ghTherapyPoints = [{id: 'sole', ageYears: 11, ageMonths: 1,
      measurementUid: 'observation', weight: 37, dateISO: entry.dateISO}];
    delete current.payload.user.height;
    const foreign = measuredVisit('foreign', '2026-08-17', {weight: 36});
    foreign.payload.visit.patientId = foreign.patientId = 'B';
    rows.push(foreign, {...previous, rev: 0, snapshotId: 'old'});
    expect(select().measurements.map(item => item.uid)).toEqual(['m-visit-previous', 'observation']);
    // P-TEMPO-GH-KOPIA: dawny punkt GH bez dnia i UID nie dubluje wiersza historii.
    const copy = chart([{uid: 'm-review-x', ageMonths: 130, height: 143, weight: 37}]);
    copy.current.payload.ghTherapyPoints = [{id: 'tx', type: 'continue', ageYears: 10, ageMonths: 10, height: 143, weight: 37}];
    expect(copy.select().measurements.map(item => item.uid)).toEqual(['m-visit-previous', 'm-review-x']);
    expect(copy.select().latestMeasurement?.uid).toBe('m-review-x');
    const onlyWeight = select('latest'), result = compare(onlyWeight);
    expect(onlyWeight.elapsedDays).toBe(91);
    expect(result.rows.map(row => row.key)).toEqual(['weight']);
    expect(metric(result, 'weight').delta).toBe(3);
    expect(result.velocity).toBeNull();
    current.payload.user = {age: 11, ageMonths: 4};
    expect(select()).toMatchObject({hasCurrentMeasurements: false, latestMeasurement: null, measurements: []});
  });
});

describe('zmiana od poprzedniej wizyty', () => {
  // P-TEMPO-GH-KOPIA: wiersz bywa kopią wizyty, której porównanie nie pokazuje (kosz, brak potwierdzonego dnia). Dawny
  // punkt GH powtarza ten wiersz, ale sam jest ważnym zapisem leczenia, więc jego pomiar nadal można wybrać, i to raz.
  it('pomiar dawnego punktu GH zostaje do wyboru, gdy jego wiersz jest kopią wizyty spoza porównania', () => {
    const gh = {id: 'tx', type: 'continue', ageYears: 10, ageMonths: 10, height: 143, weight: 37};
    const wybor = (history, points) => {
      const view = chart(history);
      view.current.payload.ghTherapyPoints = points;
      const pair = view.select();
      return {view, pair, uids: pair.measurements.map(item => item.uid)};
    };
    const kopia = {uid: 'm-visit-removed', ageMonths: 130, height: 143, weight: 37};
    const {view, pair, uids} = wybor([kopia], [gh]);
    expect(uids).toEqual(['m-visit-previous', 'gh-tx']);
    expect(pair.latestMeasurement).toMatchObject({uid: 'gh-tx', ageMonths: 130, height: 143, weight: 37});
    expect(view.select(pair.latestMeasurement.id).measurement?.uid).toBe('gh-tx');
    // Bez punktu GH kopia usuniętej wizyty nadal niczego nie przywraca, a punkt z identyfikatorem tej wizyty też nie.
    expect(wybor([kopia], []).uids).toEqual(['m-visit-previous']);
    expect(wybor([kopia], [{...gh, measurementUid: 'm-visit-removed'}]).uids).toEqual(['m-visit-previous']);
    // Wizyta widoczna w porównaniu: jeden pomiar, bez drugiego wpisu z punktu GH.
    const zwykla = wybor([{uid: 'm-visit-previous', ageMonths: 127, height: 141, weight: 36}],
      [{...gh, ageMonths: 7, height: 141, weight: 36}]);
    expect(zwykla.uids).toEqual(['m-visit-previous']);
    expect(zwykla.pair.latestMeasurement?.uid).toBe('m-visit-previous');
  });

  // Wizyta decyduje o swoim wzroście i masie, a kopia wizyty spoza porównania się nie pokazuje. Punkt GH jest wtedy
  // jedynym miejscem, z którego ten pomiar można wybrać, więc zostaje osobną pozycją, także gdy powtarza wiersz.
  const bezPomiaru = {height: null, weight: null, waist: null};
  it.each([
    ['wizyta bez masy, masa tylko w punkcie', w => { w.previous.payload.user.weight = null; w.wiersz.weight = null; }, ['m-visit-previous', 'gh-tx']],
    ['masa usunięta z wizyty, jej kopia w historii nadal ją ma', w => { w.previous.payload.user.weight = null; }, ['m-visit-previous', 'gh-tx']],
    ['wizyta bez wzrostu', w => { w.previous.payload.user.height = null; }, ['m-visit-previous', 'gh-tx']],
    ['wizyta z własnym identyfikatorem i dwiema wersjami korekty', w => {
      w.previous.payload.user.measurementUid = w.wiersz.uid = 'promoted'; w.previous.payload._visitCorrection = {alternatives: [{}]};
    }, ['gh-tx']],
    ['wizyta z własnym identyfikatorem, bez pomiaru', w => {
      w.previous.payload.user.measurementUid = w.wiersz.uid = 'promoted'; Object.assign(w.previous.payload.user, bezPomiaru);
    }, ['gh-tx']],
    ['wizyta bez pomiaru', w => { Object.assign(w.previous.payload.user, bezPomiaru); }, ['gh-tx']],
    ['wizyta bez daty', w => { w.previous.clinicalDateISO = w.previous.payload.visit.clinicalDateISO = w.previous.payload.user.measuredAtISO = null; }, ['gh-tx']],
    ['otwarta wizyta bez daty', w => { w.state.date = w.current.clinicalDateISO = w.current.payload.visit.clinicalDateISO = w.current.payload.user.measuredAtISO = null; }, ['gh-tx']],
    ['wiersz powiązany z nieznanym zapisem wizyty', w => { Object.assign(w.wiersz, {uid: 'linked', visitId: 'previous', snapshotId: 'old'}); }, ['m-visit-previous', 'gh-tx']],
    ['kopia nieznanego zapisu wizyty, a wizyta bez masy i z innym wzrostem', w => {
      Object.assign(w.wiersz, {visitId: 'previous', snapshotId: 'old', weight: null}); Object.assign(w.previous.payload.user, {height: 140, weight: null});
    }, ['m-visit-previous', 'gh-tx']],
  ])('zapis leczenia GH zostaje do wyboru: %s', (_opis, zmien, oczekiwane) => {
    const punkt = {id: 'tx', type: 'continue', ageYears: 10, ageMonths: 7, height: 141, weight: 36};
    const wybor = points => {
      const wiersz = {uid: 'm-visit-previous', ageMonths: 127, height: 141, weight: 36}, view = chart([wiersz]);
      zmien({...view, wiersz});
      view.current.payload.ghTherapyPoints = points;
      return {view, lista: view.select().measurements};
    };
    const {view, lista} = wybor([punkt]);
    expect(lista.map(item => item.uid)).toEqual(oczekiwane);
    const zapis = view.select(lista.at(-1).id);
    expect(zapis.measurement).toMatchObject({uid: 'gh-tx', source: 'history', ageMonths: 127, height: 141, weight: 36});
    expect(metric(view.compare(zapis), 'weight').delta).toBe(4);
    // Punkt niczego nie dopisuje do wizyty. Bez niego i z identyfikatorem wiersza nie ma osobnej pozycji.
    const reszta = oczekiwane.slice(0, -1), wizyta = item => item && [item.height, item.weight];
    for (const points of [[], [{...punkt, measurementUid: view.current.payload.advanced.data.measurements[0].uid}]]) {
      const bez = wybor(points).lista;
      expect(bez.map(item => item.uid)).toEqual(reszta);
      expect(wizyta(bez[0])).toEqual(wizyta(reszta.length ? lista[0] : undefined));
    }
  });

  it('masa zapisana tylko w punkcie GH należy do pomiaru z wiersza historii bez masy', () => {
    const gh = {id: 'tx', type: 'continue', ageYears: 10, ageMonths: 10, height: 143, weight: 37};
    const wiersz = {uid: 'm-review-x', ageMonths: 130, height: 143};
    const wybierz = points => {
      const view = chart([wiersz]);
      view.current.payload.ghTherapyPoints = points;
      const pair = view.select('latest'), wynik = view.compare(pair);
      return {pair, klucze: wynik.rows.map(row => row.key), masa: metric(wynik, 'weight')?.delta};
    };
    for (const punkt of [gh, {...gh, measurementUid: 'm-review-x'}]) {
      const {pair, klucze, masa} = wybierz([punkt]);
      expect(pair.measurements.map(item => item.uid)).toEqual(['m-visit-previous', 'm-review-x']);
      expect(pair.latestMeasurement).toMatchObject({uid: 'm-review-x', ageMonths: 130, height: 143, weight: 37});
      expect(klucze).toEqual(expect.arrayContaining(['height', 'weight', 'bmi']));
      expect(masa).toBe(3);
    }
    const bez = wybierz([]);
    expect(bez.pair.latestMeasurement.weight ?? null).toBeNull();
    expect(bez.klucze).not.toContain('weight');
  });

  it('zestawia zapis z techniczną datą bez przypisywania przebiegu klinicznego', () => {
    const win = setup(), clinical = win.VildaHomeComparisonClinical;
    const saved = {...visit('wrzesien', '2024-09-15', {...first, measuredAtISO: null}),
      origin: 'legacy-inferred', dateSource: 'savedAt'};
    const current = visit('listopad', '2026-11-15', last);
    const pair = JSON.stringify([saved, current]);
    const compared = clinical.compareUnordered(saved, current);
    expect(compared.rows.map(row => row.key).sort()).toEqual(['bmi', 'height', 'hip', 'waist', 'weight', 'whr']);
    expect(metric(compared, 'weight')).toMatchObject({before: 26, after: 29.5, delta: 3.5, detail: ''});
    expect(compared.rows.every(row => row.interpretation === null && row.deltaSds === null)).toBe(true);
    expect(compared).toMatchObject({velocity: null, context: [], referenceNote: ''});
    expect(clinical.compareUnordered(saved, {...current, patientId: 'B'}).rows).toEqual([]);
    expect(clinical.compareUnordered(current, current).rows).toEqual([]);
    expect(JSON.stringify([saved, current])).toBe(pair);
  });

  it('przy ręcznym wyborze oblicza tempo wyłącznie z potwierdzonych dat pomiarów spełniających kryteria silnika', () => {
    const clinical = setup().VildaHomeComparisonClinical;
    const selected = {...visit('wybrany', '2026-12-20', {...first, measuredAtISO: '2025-01-10'}),
      origin: 'legacy-inferred', dateSource: 'savedAt'};
    const current = visit('otwarty', '2025-08-10', last);
    expect(clinical.compareUnordered(selected, current).velocity?.value).toBe(clinical.compare(selected, current).velocity.value);
    expect(clinical.compareUnordered(current, selected).velocity).toBeNull();
    expect(clinical.compareUnordered(selected, visit('wczesny', '2025-02-10', last)).velocity).toBeNull();
  });

  it('porównuje samą masę dorosłego bez zakładania wzrostu, BMI lub oceny kierunku', () => {
    const win = setup(), clinical = win.VildaHomeComparisonClinical;
    const a = visit('a', '2026-01-01', { age: 45, weight: '92,5' });
    const b = visit('b', '2026-11-01', { age: 46, weight: 90 });
    expect(clinical.hasMeasurements(a)).toBe(true);
    expect(clinical.sharesMeasurements(a, b)).toBe(true);
    expect(clinical.sharesMeasurements(a, visit('c', null, { height: 180 }))).toBe(false);
    expect(clinical.hasMeasurements(visit('c', null, { height: 0, weight: '', waist: -1 }))).toBe(false);
    const result = clinical.compare(a, b);
    expect(result.rows.map(r => r.key)).toEqual(['weight']);
    expect(result.rows[0]).toMatchObject({ before: 92.5, after: 90, delta: -2.5, deltaSds: null, interpretation: null });
    expect(result.rows[0].detail).toContain('2,7%');
    expect(result.velocity).toBeNull();
    expect(clinical.compare(a, {...b, patientId: 'B'}).rows).toEqual([]);
    expect(clinical.compare(a, a).rows).toEqual([]);
  });

  it('stosuje własny wiek i siatkę każdego punktu; BMI i SDS pochodzą z silnika', () => {
    const w = setup();
    const a = visit('a', '2025-01-10', { ...first, dobISO: '2016-11-09' });
    const b = visit('b', '2025-08-10', { ...last, dobISO: '2016-11-09' });
    const original = JSON.stringify([a, b]);
    const result = w.VildaHomeComparisonClinical.compare(a, b), bmi = metric(result, 'bmi');
    const expected = [a, b].map(row => {
      const user = row.payload.user;
      const age = w.VildaDobAge.ageFromDobISO(user.dobISO, new Date(user.measuredAtISO + 'T12:00:00'));
      return w.VildaBmi.ocen({ wiekMies: w.VildaDobAge.exactMonthsFromDays(age.days), plec: 'M',
        bmi: w.BMI(user.weight, user.height), zrodlo: 'OLAF', populacja: 'OGOLNA', dorosly: false });
    });
    expect(bmi.deltaSds).toBeCloseTo(expected[1].sds - expected[0].sds, 8);
    expect(bmi.reference).toBe('OLAF');
    expect(bmi.interpretation.text).toContain('BMI');
    expect(metric(result, 'height').deltaSds).not.toBeNull();
    expect(metric(result, 'cole').before).toBeGreaterThan(0);
    expect(metric(result, 'whr').delta).toBeCloseTo(61 / 68 - 58 / 66);
    expect(metric(result, 'waist').interpretation).toBeNull();
    expect(result.velocity.text).toContain('cm/rok');
    expect(JSON.stringify([a, b])).toBe(original);
  });

  it('odróżnia wybraną siatkę i rzeczywiste źródło każdego pomiaru', () => {
    const w = setup();
    const a = visit('a', '2025-01-10', first), b = visit('b', '2025-08-10', last, 'WHO');
    const changed = w.VildaHomeComparisonClinical.compare(a, b);
    expect(metric(changed, 'bmi').delta).toBeGreaterThan(0);
    expect(metric(changed, 'height').deltaSds).toBeNull();
    expect(metric(changed, 'cole')).toBeUndefined();
    expect(changed.referenceNote).toMatch(/Różne siatki/);
    b.payload.zscore.dataSource = '';
    expect(w.VildaHomeComparisonClinical.compare(a, b).referenceNote).toContain('siatce');
    b.payload.zscore.dataSource = 'OLAF';
    b.payload.user.sex = 'F';
    expect(metric(w.VildaHomeComparisonClinical.compare(a, b), 'bmi').interpretation).toBeNull();
    b.payload.user.sex = 'M';
    w.advHistoryCalcAnthroStatsForSource = vi.fn((weight, sex, age, kind, source) => {
      if (source === 'OLAF' && weight === first.weight) return null;
      return { sd: 0.1, percentile: 54 };
    });
    const fallback = w.VildaHomeComparisonClinical.compare(a, b);
    expect(metric(fallback, 'weight').deltaSds).toBeNull();
    expect(fallback.referenceNote).toMatch(/Różne siatki/);
  });

  it('zachowuje siatki DS po osiemnastych urodzinach i nie nadaje normy tempa populacji ogólnej', () => {
    const w = setup(), ds = { downSyndrome: true };
    const a = visit('a', '2024-01-01', { age: 18, weight: 55, height: 150 }, 'OLAF', ds);
    const b = visit('b', '2025-01-01', { age: 19, weight: 56, height: 152 }, 'WHO', ds);
    const report = w.VildaHomeComparisonClinical.compare(a, b);
    expect(metric(report, 'bmi').reference).toBe('DS');
    expect(report.velocity).toMatchObject({ tone: null });
    expect(report.velocity.text).not.toMatch(/zwolnion|prawidłow/);
  });

  it('tempo wymaga dwóch dat pomiaru i co najmniej sześciu miesięcy rzeczywistego odstępu', () => {
    const w = setup(), a = visit('a', '2025-01-10', first);
    // Celowo stała data *wizyty*. Data zapisu ani duża deklarowana zmiana wieku nie zastępują daty pomiaru.
    for (const measuredAtISO of [undefined, '2025-01-10', '2025-07-09']) {
      const b = visit('b', '2025-12-31', { ...last, measuredAtISO });
      expect(w.VildaHomeComparisonClinical.compare(a, b).velocity).toBeNull();
    }
    const b = visit('b', '2025-07-30', last);
    const report = w.VildaHomeComparisonClinical.compare(a, b);
    expect(report.velocity.text).toContain('5,5 cm/rok');
    expect(metric(report, 'weight').delta).toBe(3.5);
  });

  it('opisuje kategorię BMI dorosłego i chroni kontekst rodzinny dziecka przed stanem innego formularza', () => {
    const w = setup();
    const a = visit('a', '2024-01-01', {age: 35, height: 175, weight: 75});
    const b = visit('b', '2025-01-01', {age: 36, height: 175, weight: 85});
    const adult = metric(w.VildaHomeComparisonClinical.compare(a, b), 'bmi');
    expect(adult.interpretation).toEqual({text: 'Prawidłowe → Nadwaga', tone: 'warn'});
    expect(adult.deltaSds).toBeNull();
    const c = visit('c', '2024-01-01', first), d = visit('d', '2025-01-01', last);
    d.payload.advanced = {motherHeight: 165, fatherHeight: 180};
    w.vildaMpSdsStats = vi.fn(() => { throw new Error('odczyt niezwiązany z wizytą'); });
    const child = w.VildaHomeComparisonClinical.compare(c, d);
    expect(child.context).toContain('Kanał rodzicielski (MPH)');
    expect(w.vildaMpSdsStats).not.toHaveBeenCalled();
    d.payload.zscore.dataSource = '';
    expect(w.VildaHomeComparisonClinical.compare(c, d).velocity.tone).toBeNull();
  });

  it('bierze kontekst nakładających się kursów z porównywanej wizyty, także przy samej masie', () => {
    const w = setup();
    const a = visit('a', '2024-01-01', {age: 35, weight: 100});
    const b = visit('b', '2025-01-01', {age: 36, weight: 90});
    b.payload.obesityTherapyPoints = [{type: 'start', ageYears: 35, ageMonths: 4}];
    b.payload.ghTherapyPoints = [{type: 'start', ageYears: 12}, {type: 'end', ageYears: 14}];
    expect(w.VildaHomeComparisonClinical.compare(a, b).context).toEqual(['Leczenie otyłości']);
    delete b.payload.obesityTherapyPoints;
    expect(w.VildaHomeComparisonClinical.compare(a, b).context).toEqual([]);
  });
});

describe('P-WIEK-PO-ZMIANIE-DATY — porównanie liczy wiek poprzedniej wizyty z aktualnej daty urodzenia', () => {
  const STARA = '2015-06-15', NOWA = '2014-06-15';
  const wczesniej = (zmiany = {}) => measuredVisit('wczesniej', '2025-12-15', {dobISO: STARA, age: 10, ageMonths: 6, height: 140, weight: 36, ...zmiany});
  const pozniej = (zmiany = {}) => measuredVisit('pozniej', '2026-12-21', {dobISO: NOWA, age: 12, ageMonths: 6, height: 146, weight: 40, ...zmiany});
  function porownaj(before, after, {mode = 'browse', chart = NOWA, choice = null, historia, draft} = {}) {
    const win = setup();
    win.VildaGrowthHistory = okno({krypto: false, dodatki: {VildaGrowthMode: {pro: () => true, free: () => false}}}).win.VildaGrowthHistory;
    if (historia) after.payload.advanced = {data: {measurements: historia}};
    const rows = mode === 'new' ? [before] : [after, before], zapis = JSON.stringify(rows);
    const stan = {mode, visitId: after.visitId, date: after.clinicalDateISO,
      snapshotId: mode === 'new' ? null : after.snapshotId, revision: mode === 'new' ? null : after.rev};
    const wybierz = c => win.VildaHomeVisitComparisonModel.select('A', rows, stan, draft || after.payload, null, null, c, chart);
    const pair = wybierz(typeof choice === 'function' ? choice(wybierz(null)) : choice);
    expect(JSON.stringify(rows)).toBe(zapis);
    return {pair, result: win.VildaHomeComparisonClinical.compare(pair.reference, pair.current),
      dopiski: pair.birthDates.map(item => { const n = win.VildaDobAge.comparisonBirthDateNote(item.savedDobISO, item.dobISO, item); return n.title + '. ' + n.text; })};
  }
  const wiek = row => row.payload.user.age * 12 + row.payload.user.ageMonths;
  const centyle = result => { const h = metric(result, 'height'); return [Math.round(h.percentileBefore), Math.round(h.percentileAfter)]; };
  const PRZELICZONO = 'Wizyta zapisana ze starą datą urodzenia. Data w wizycie: 15-06-2015. Data w kartotece: 15-06-2014. W tym porównaniu wiek policzono z daty w kartotece.';
  const ZOSTAL = 'Wizyta zapisana ze starą datą urodzenia. Data w wizycie: 15-06-2015. Data w kartotece: 15-06-2014. W tym porównaniu pozostał wiek zapisany w wizycie.';

  it.each(['new', 'browse', 'edit'])('140 → 146 cm, 2015 → 2014 (%s): 9. i 9. centyl bez deceleracji', mode => {
    const {pair, result, dopiski} = porownaj(wczesniej(), pozniej(), {mode});
    expect([wiek(pair.reference), wiek(pair.current)]).toEqual([138, 150]);
    expect(centyle(result)).toEqual([9, 9]);
    expect(metric(result, 'height').interpretation?.text || '').not.toContain('deceleracja');
    expect(dopiski).toEqual([PRZELICZONO]);
  });
  it('bez znajomości daty z kartoteki dwie wizyty porównuje się tak, jak je zapisano', () => {
    const {result} = porownaj(wczesniej(), pozniej(), {chart: null});
    expect(centyle(result)).toEqual([27, 9]);
    expect(metric(result, 'height').interpretation.text).toContain('deceleracja toru wzrastania');
  });
  it('„Ostatni pomiar” i „Inny pomiar” dają te same oceny co poprzednia wizyta', () => {
    const wzor = porownaj(wczesniej(), pozniej(), {mode: 'new'}).result;
    for (const choice of ['latest', pair => pair.measurements[0].id]) {
      const {pair, result, dopiski} = porownaj(wczesniej(), pozniej(), {mode: 'new', choice,
        historia: [{uid: 'm-visit-wczesniej', ageMonths: 138, height: 140, weight: 36, dateISO: '2025-12-15'}]});
      expect(pair.measurements).toHaveLength(1);
      expect(result.rows).toEqual(wzor.rows);
      expect(dopiski).toEqual([PRZELICZONO]);
    }
  });
  it('dwie wizyty zapisane ze starą datą: obie według kartoteki, razem z historią i punktami leczenia', () => {
    const po = pozniej({dobISO: STARA, age: 11, ageMonths: 6});
    po.payload.ghTherapyPoints = [{type: 'start', ageYears: 10, ageMonths: 8, dateISO: '2026-02-20'}, {type: 'end', ageYears: 11, ageMonths: 2}];
    const historia = [{uid: 'h1', ageMonths: 129, height: 142, weight: 37, dateISO: '2026-03-20'}];
    const {pair, result, dopiski} = porownaj(wczesniej(), po, {historia});
    expect([wiek(pair.reference), wiek(pair.current)]).toEqual([138, 150]);
    expect(pair.current.payload.ghTherapyPoints.map(p => p.ageYears * 12 + p.ageMonths)).toEqual([140, 146]);
    expect(pair.measurements.find(item => item.uid === 'h1').ageMonths).toBe(141);
    expect(centyle(result)).toEqual([9, 9]);
    expect(dopiski).toEqual(['Obie wizyty zapisane ze starą datą urodzenia. Data w wizytach: 15-06-2015. Data w kartotece: 15-06-2014. W tym porównaniu wiek policzono z daty w kartotece.']);
  });
  it('pomiar z pierwszego miesiąca życia: wiek 0 miesięcy jest przeliczony, nie brakujący', () => {
    // 15.01.2024 → 15.01.2025: pomiar z 20.01.2025 ma 0, a wizyty 1 i 2 miesiące zamiast 12, 13 i 14.
    const maly = {dobISO: '2024-01-15', age: 1};
    const {pair} = porownaj(wczesniej({...maly, measuredAtISO: '2025-02-18', ageMonths: 1, height: 55, weight: 4.4}),
      pozniej({...maly, measuredAtISO: '2025-03-20', ageMonths: 2, height: 58, weight: 5.3}), {chart: '2025-01-15',
        historia: [{uid: 'h0', ageMonths: 12, height: 52, weight: 3.6, dateISO: '2025-01-20'}],
        choice: wybor => wybor.measurements.find(item => item.uid === 'h0').id});
    expect(pair.measurements.find(item => item.uid === 'h0').ageMonths).toBe(0);
    expect([wiek(pair.reference), wiek(pair.current)]).toEqual([0, 2]);
  });
  it('jedna z dwóch wizyt bez pewnego dnia: obie zostają przy zapisanym wieku', () => {
    // Zapisany wiek (10 l. 2 mies.) nie wynika z dnia wizyty, a dnia pomiaru nie ma.
    const niepewna = wczesniej({ageMonths: 2, measuredAtISO: null}), po = () => pozniej({dobISO: STARA, age: 11, ageMonths: 6});
    const {pair, result, dopiski} = porownaj(niepewna, po());
    const dawne = porownaj(niepewna, po(), {chart: null});
    expect([wiek(pair.reference), wiek(pair.current)]).toEqual([122, 138]);
    expect(result).toEqual(dawne.result);
    expect(dawne.dopiski).toEqual([]);
    expect(dopiski).toEqual(['Obie wizyty zapisane ze starą datą urodzenia. Data w wizytach: 15-06-2015. Data w kartotece: 15-06-2014. W tym porównaniu pozostał wiek zapisany w wizytach.']);
    const odwrotnie = porownaj(wczesniej(), pozniej({dobISO: STARA, age: 11, ageMonths: 1, measuredAtISO: null}));
    expect([wiek(odwrotnie.pair.reference), wiek(odwrotnie.pair.current)]).toEqual([126, 133]);
  });
  it('nowa wizyta po wizycie bez pewnego dnia: zapisany wiek i dopisek', () => {
    const {pair, dopiski} = porownaj(wczesniej({ageMonths: 2, measuredAtISO: null}), pozniej(), {mode: 'new'});
    expect(wiek(pair.reference)).toBe(122);
    expect(dopiski).toEqual([ZOSTAL]);
  });
  it('wizyta bez dnia pomiaru dostaje wiek z potwierdzonego dnia wizyty', () => {
    const {pair, result} = porownaj(wczesniej({measuredAtISO: null}), pozniej(), {mode: 'new'});
    expect(wiek(pair.reference)).toBe(138);
    expect(centyle(result)[0]).toBe(9);
  });
  it('poprawiana wizyta: data z formularza, a data przejęta z zapisu ustępuje kartotece', () => {
    const zapis = pozniej({dobISO: STARA, age: 11, ageMonths: 6});
    const szkic = {...zapis.payload, user: {...zapis.payload.user, dobISO: '2013-06-15', age: 13, ageMonths: 6}};
    const wpisana = porownaj(wczesniej(), zapis, {mode: 'edit', chart: STARA, draft: szkic});
    expect([wiek(wpisana.pair.reference), wiek(wpisana.pair.current)]).toEqual([150, 162]);
    expect(wpisana.dopiski).toEqual(['Wizyta zapisana ze starą datą urodzenia. Data w wizycie: 15-06-2015. Data w formularzu: 15-06-2013. W tym porównaniu wiek policzono z daty w formularzu.']);
    const przejeta = porownaj(wczesniej(), zapis, {mode: 'edit'});
    expect([wiek(przejeta.pair.reference), wiek(przejeta.pair.current)]).toEqual([138, 150]);
    // Formularz z nową datą i starym wiekiem: przeliczenie wstrzymano, więc poprzednia wizyta też zostaje.
    const wstrzymana = {...szkic, user: {...szkic.user, age: 11, ageMonths: 6}};
    expect(wiek(porownaj(wczesniej(), zapis, {mode: 'edit', chart: STARA, draft: wstrzymana}).pair.reference)).toBe(126);
  });
  it('pierwsza data w kartotece: dopisek tylko przy innym wieku', () => {
    const bezDaty = zmiany => porownaj(wczesniej({dobISO: undefined, ...zmiany}), pozniej(), {mode: 'new'});
    expect(bezDaty({age: 11}).dopiski).toEqual([]);
    expect(wiek(bezDaty().pair.reference)).toBe(138);
    expect(bezDaty().dopiski).toEqual(['Wizyta zapisana bez daty urodzenia. Data w kartotece: 15-06-2014. W tym porównaniu wiek policzono z daty w kartotece.']);
  });
  it('pomiar sprzed nowej daty urodzenia: wiek zostaje', () => {
    const {pair, dopiski} = porownaj(wczesniej(), pozniej({dobISO: '2026-01-10', age: 0, ageMonths: 11}), {mode: 'new', chart: '2026-01-10'});
    expect(wiek(pair.reference)).toBe(126);
    expect(dopiski[0]).toContain('pozostał wiek zapisany');
  });
  it('badanie pokwitania starszej wizyty zostaje na jej osi wieku', () => {
    const po = pozniej({dobISO: STARA, age: 11, ageMonths: 6, pubertyAssessment: {version: 1, sex: 'M',
      observations: {G: {stage: 2, ageMonths: 138, observedAtISO: null, source: 'clinician-entry'}}}});
    const {pair} = porownaj(wczesniej(), po);
    expect(pair.current.payload.user.pubertyAssessment.observations.G.ageMonths).toBe(150);
  });
  // Decyzja właściciela 2026-12-29: wcześniejsza ocena pokwitania z dniem dostaje wiek z nowej daty.
  const etapG = (stage, ageMonths, observedAtISO) => ({version: 1, sex: 'M', observations: {G: {stage, ageMonths, observedAtISO, source: 'clinician-entry'}}});
  it.each(['new', 'browse', 'edit'])('G2 z 20.06.2026 (%s): ten sam opis okresu co przy dacie od początku', mode => {
    const {recalculateRecord} = setup().VildaDobAge;
    const przed = dob => wczesniej({dobISO: dob, age: dob === NOWA ? 11 : 10, height: 141, pubertyAssessment: etapG(2, dob === NOWA ? 144 : 132, '2026-06-20')});
    const po = dob => pozniej({dobISO: dob, age: dob === NOWA ? 12 : 11, pubertyAssessment: etapG(2, dob === NOWA ? 144 : 132, '2026-06-20')});
    // Szkic nowej wizyty i poprawka mają dane przeliczone przez formularz.
    const draft = mode === 'browse' ? undefined : recalculateRecord(po(STARA).payload, NOWA).payload;
    const pozniejsza = porownaj(przed(STARA), po(STARA), {mode, draft}), odRazu = porownaj(przed(NOWA), po(NOWA), {mode});
    expect(odRazu.result.velocity.text).toContain('w trakcie pokwitania (G II)');
    expect(pozniejsza.result.velocity).toEqual(odRazu.result.velocity);
  });
  it.each([
    // dzień oceny, jej wiek, oś zbadana na tej wizycie → wiek w porównaniu
    ['2026-06-20', 132, false, 144], [null, 132, false, 132], ['2014-01-10', 132, false, 132], [null, 138, true, 150],
  ])('starsza wizyta: ocena z %s, wiek %i, z tej wizyty: %s → %i', (dzien, miesiace, tejWizyty, oczekiwany) => {
    const po = pozniej({dobISO: STARA, age: 11, pubertyAssessment: etapG(2, miesiace, dzien),
      pubertyAssessmentVisit: {version: 1, visitId: 'p', ownerPatientId: 'A', currentAxes: tejWizyty ? ['G'] : [], reference: {sex: 'M', ageMonths: 138, measuredAtISO: null}}});
    const {pair} = porownaj(wczesniej(), po);
    expect(pair.current.payload.user.pubertyAssessment.observations.G.ageMonths).toBe(oczekiwany);
  });
  it('bez zmiany daty wynik i zapisy są te same', () => {
    const before = wczesniej({dobISO: NOWA, age: 11}), after = pozniej();
    const {pair, result, dopiski} = porownaj(before, after);
    expect(pair.reference).toBe(before);
    expect(pair.current).toBe(after);
    expect(result).toEqual(porownaj(before, after, {chart: null}).result);
    expect(dopiski).toEqual([]);
  });

  // Kopia wizyty w historii kolejnej wizyty nie ma dnia, gdy wizytę zapisano bez daty pomiaru.
  const kopia = (wizyta, zmiany) => {
    const u = wizyta.payload.user;
    return {uid: 'm-visit-' + wizyta.visitId, ageMonths: u.age * 12 + u.ageMonths, height: u.height, weight: u.weight, ...zmiany};
  };
  const TRYBY = ['new', 'browse', 'edit'];
  it.each(TRYBY)('kopia wizyty bez dnia idzie za swoją wizytą, jeden ostatni pomiar (%s)', mode => {
    const przed = measuredVisit('w1', '2026-06-20', {age: 11, ageMonths: 0, height: 143, weight: 43, dobISO: undefined, measuredAtISO: undefined});
    const po = measuredVisit('w2', '2026-12-21', {age: 11, ageMonths: mode === 'new' ? 5 : 6, height: 146, weight: 46, dobISO: undefined,
      ...(mode === 'new' ? {dobISO: '2015-07-01'} : {})});
    const {pair} = porownaj(przed, po, {mode, chart: '2015-07-01', choice: 'latest', historia: [kopia(przed)]});
    expect(pair.measurements.map(m => [m.uid, m.ageMonths, m.conflict])).toEqual([['m-visit-w1', 131, false]]);
    expect(pair.latestMeasurement?.uid).toBe('m-visit-w1');
    expect(wiek(pair.reference)).toBe(131);
  });
  it('kopia bez dnia o innym wieku, wzroście albo dniu niż jej wizyta nadal jest sprzeczna', () => {
    const przed = measuredVisit('w1', '2026-06-20', {age: 11, ageMonths: 0, height: 143, weight: 43, dobISO: undefined, measuredAtISO: undefined});
    for (const zmiany of [{ageMonths: 135}, {height: 141}, {weight: 45}, {ageMonths: 134, dateISO: '2026-09-20'}]) {
      const po = measuredVisit('w2', '2026-12-21', {age: 11, ageMonths: 6, height: 146, weight: 46, dobISO: undefined});
      const {pair} = porownaj(przed, po, {chart: '2015-07-01', historia: [kopia(przed, zmiany)]});
      expect(pair.measurements.map(m => m.conflict)).toEqual([true, true]);
      expect(pair.latestMeasurement).toBeNull();
    }
  });
  // „Inny pomiar”: obie strony z jednej daty urodzenia albo obie z zapisanym wiekiem.
  it.each(['browse', 'edit'])('„Inny pomiar”: wiersz historii i bieżący pomiar mają wiek z tej samej daty (%s)', mode => {
    const wizytaA = zmiany => measuredVisit('w1', '2025-12-15', {age: 10, ageMonths: 6, height: 140, weight: 40, dobISO: STARA, measuredAtISO: '2025-12-15', ...zmiany});
    const po = () => measuredVisit('w2', '2026-12-15', {age: 11, ageMonths: 6, height: 146, weight: 46, dobISO: STARA, measuredAtISO: '2026-12-15'});
    const wybierz = (przed, wiersz) => porownaj(przed, po(), {mode, historia: [wiersz], choice: pair => pair.measurements.find(m => m.source === 'history').id});
    // Kopia wizyty połączona numerem wizyty, bez dnia: idzie za wizytą.
    const {uid: _uid, ...bezUid} = kopia(wizytaA(), {visitId: 'w1', weight: 40.5});
    const zaWizyta = wybierz(wizytaA(), bezUid);
    expect([zaWizyta.pair.measurement.ageMonths, wiek(zaWizyta.pair.reference), wiek(zaWizyta.pair.current)]).toEqual([138, 138, 150]);
    expect(zaWizyta.dopiski.join()).toContain('wiek policzono z daty');
    // Kopia z dniem, ale jej wizyta nie ma pewnego dnia i zostaje: oba wieki zapisane.
    const niepewna = wizytaA({ageMonths: 2, measuredAtISO: null}), {uid: _uid2, ...zDniem} = kopia(niepewna, {visitId: 'w1', weight: 40.5, dateISO: '2025-12-15'});
    const zapisane = wybierz(niepewna, zDniem);
    expect([zapisane.pair.measurement.ageMonths, wiek(zapisane.pair.reference), wiek(zapisane.pair.current)]).toEqual([122, 122, 138]);
    expect(zapisane.dopiski.join()).toContain('pozostał wiek zapisany');
  });
  it('losowo: każdy wybrany pomiar ma wiek z tej samej daty co bieżący, a dopisek mówi prawdę', () => {
    let ziarno = 777; const los = n => (ziarno = (ziarno * 1103515245 + 12345) % 2147483648) % n;
    const win = setup(), {ageOnDay} = win.VildaDobAge, dni = ['2025-06-15', '2025-12-15', '2026-12-15'], widziane = {};
    win.VildaGrowthHistory = okno({krypto: false, dodatki: {VildaGrowthMode: {pro: () => true, free: () => false}}}).win.VildaGrowthHistory;
    for (let i = 0; i < 400; i += 1) {
      const wizyty = dni.map((dzien, k) => { const m = ageOnDay(STARA, dzien) + (los(4) ? 0 : 3);
        return measuredVisit('w' + k, dzien, {age: Math.floor(m / 12), ageMonths: m % 12, height: 134 + k * 6, weight: 34 + k * 6, dobISO: los(3) ? STARA : undefined, measuredAtISO: los(3) ? dzien : null}); });
      const historia = [0, 1].map(k => { const {uid, ...reszta} = kopia(wizyty[k], {weight: 30.5 + k, ...(los(2) && {dateISO: dni[k]})});
        if (!los(3)) reszta.ageMonths += 2;
        return [{...reszta, visitId: 'w' + k}, {...reszta, uid: 'wl' + k, visitId: 'w' + k}, {...reszta, uid: 'obcy' + k}][los(3)]; });
      const mode = los(2) ? 'browse' : 'edit', rows = [...wizyty].reverse();
      wizyty[2].payload.advanced = {data: {measurements: historia}};
      const stan = {mode, visitId: 'w2', date: dni[2], snapshotId: 'snapshot-w2', revision: 1};
      const wybierz = (chart, choice = null) => win.VildaHomeVisitComparisonModel.select('A', rows, stan, wizyty[2].payload, null, null, choice, chart);
      const zapisane = wybierz(null), nowe = wybierz(NOWA);
      const klucz = m => [m.source, m.row.visitId, m.uid, m.height, m.weight, m.dateISO, m.index].join();
      for (const m of nowe.measurements) {
        const pair = wybierz(NOWA, m.id), dawny = zapisane.measurements.find(x => klucz(x) === klucz(m));
        if (!pair.reference || !dawny || pair.birthDates.length === 0) continue;
        const zDaty = pair.birthDates[0].recalculated;
        widziane[m.source + zDaty] = 1;
        expect(wiek(pair.reference), `${i} ${mode} ${klucz(m)}`).toBe(pair.measurement.ageMonths);
        // Pewny dzień i pewna zmiana o 12 mies. po obu stronach albo po żadnej.
        const przesuniete = [wiek(pair.reference) - dawny.ageMonths, wiek(pair.current) - wiek(zapisane.current)].map(x => x > 6);
        expect(przesuniete, `${i} ${mode} ${klucz(m)}`).toEqual([zDaty, zDaty]);
      }
    }
    expect(Object.keys(widziane).sort()).toEqual(['historyfalse', 'historytrue', 'visitfalse', 'visittrue']);
  });
  it('obcy pomiar bez dnia o tych samych liczbach zostaje przy swoim wieku', () => {
    const przed = measuredVisit('w1', '2026-06-20', {age: 11, ageMonths: 0, height: 143, weight: 43, dobISO: undefined, measuredAtISO: undefined});
    const po = measuredVisit('w2', '2026-12-21', {age: 11, ageMonths: 6, height: 146, weight: 46, dobISO: undefined});
    const {pair} = porownaj(przed, po, {chart: '2015-07-01', historia: [kopia(przed, {uid: 'm-obcy'})]});
    expect(pair.measurements.map(m => [m.uid, m.ageMonths]).sort()).toEqual([['m-obcy', 132], ['m-visit-w1', 131]]);
  });
  it('kopia z dniem przy wizycie bez pewnego dnia: jeden pomiar w zapisanym wieku', () => {
    const przed = wczesniej({ageMonths: 2, measuredAtISO: null}), po = pozniej({dobISO: STARA, age: 11, ageMonths: 6});
    const {pair} = porownaj(przed, po, {choice: 'latest', historia: [kopia(przed, {dateISO: '2025-12-15'})]});
    expect(pair.measurements.map(m => [m.ageMonths, m.conflict])).toEqual([[122, false]]);
    expect([wiek(pair.reference), wiek(pair.current)]).toEqual([122, 138]);
  });
  it('losowe wizyty: data dopisana później daje to samo co zapis od razu z tą datą, w trzech trybach', () => {
    let ziarno = 20261229;
    const los = (a, b) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return a + Math.floor(ziarno / 2147483648 * (b - a + 1)); };
    const plus = (iso, dni) => new Date(Date.parse(iso) + dni * 864e5).toISOString().slice(0, 10);
    const mies = (dob, dzien) => {
      const [a, b, c] = dob.split('-').map(Number), [x, y, z] = dzien.split('-').map(Number);
      return (x - a) * 12 + y - b - (z < c ? 1 : 0);
    };
    let bezDnia = 0;
    for (let i = 0; i < 60; i++) {
      const stara = plus('2012-01-01', los(0, 1500)), nowa = plus(stara, [-365, 365, -30, 30, -1, 1][los(0, 5)]);
      const dni = [plus('2023-01-01', los(0, 400))];
      dni.push(plus(dni[0], los(40, 400)));
      dni.push(plus(dni[1], los(40, 400)));
      const wymiary = dni.map((_, nr) => ({height: 120 + nr * 3 + los(0, 20) / 10, weight: 25 + nr * 2 + los(0, 20) / 10}));
      const pewne = dni.map(() => los(0, 1) === 1), zData = los(0, 1) === 1, dawno = plus(dni[0], -los(100, 400));
      if (!pewne[0] || !pewne[1]) bezDnia++;
      // `dob`: data w zapisie albo undefined; wiek liczony z `os`.
      const zapisz = (dob, os) => {
        const w = dni.map((dzien, nr) => measuredVisit('w' + nr, dzien, {dobISO: dob, age: Math.floor(mies(os, dzien) / 12),
          ageMonths: mies(os, dzien) % 12, ...wymiary[nr], measuredAtISO: pewne[nr] ? dzien : undefined}));
        w[2].payload.advanced = {data: {measurements: [
          {uid: 'h0', ageMonths: mies(os, dawno), height: 117, weight: 24, dateISO: dawno},
          ...[0, 1].map(nr => kopia(w[nr], pewne[nr] ? {dateISO: dni[nr]} : {}))]}};
        return w.reverse();
      };
      const pozniejsza = zapisz(zData ? stara : undefined, stara), odRazu = zapisz(nowa, nowa), zapis = JSON.stringify(pozniejsza);
      const win = setup();
      win.VildaGrowthHistory = okno({krypto: false, dodatki: {VildaGrowthMode: {pro: () => true, free: () => false}}}).win.VildaGrowthHistory;
      const wynik = (wizyty, mode) => {
        const nowaWizyta = mode === 'new', rows = nowaWizyta ? wizyty.slice(1) : wizyty;
        // Nowa wizyta ma już datę z kartoteki, ale historia może jeszcze mieć kopie w wieku z zapisu.
        const payload = nowaWizyta ? {...odRazu[0].payload, advanced: {data: {measurements: wizyty[0].payload.advanced.data.measurements
          .map((p, nr) => p.dateISO ? odRazu[0].payload.advanced.data.measurements[nr] : p)}}} : wizyty[0].payload;
        const stan = {mode, visitId: 'w2', date: dni[2], snapshotId: nowaWizyta ? null : wizyty[0].snapshotId, revision: nowaWizyta ? null : wizyty[0].rev};
        const wybierz = c => win.VildaHomeVisitComparisonModel.select('A', rows, stan, payload, null, null, c, nowa);
        return [null, 'latest', wybierz(null).measurements.at(-1).id].map(c => {
          const pair = wybierz(c), r = win.VildaHomeComparisonClinical.compare(pair.reference, pair.current);
          return {rows: r.rows, tempo: r.velocity, powod: r.velocityReason, dni: pair.elapsedDays,
            pomiary: pair.measurements.map(m => [m.uid, m.ageMonths, m.dateISO, m.conflict]), ostatni: pair.latestMeasurement?.uid};
        });
      };
      for (const mode of TRYBY) {
        const oczekiwane = wynik(odRazu, mode);
        expect(oczekiwane[0].ostatni).toBe('m-visit-w1');
        const otrzymane = wynik(pozniejsza, mode), opis = `${i} ${mode} ${zData ? stara : 'bez daty'} → ${nowa}`;
        if (zData) expect(otrzymane, opis).toEqual(oczekiwane);
        else {
          // Wizyta bez daty, której wiek się nie zmienia, zostaje bez niej: SDS z pełnych miesięcy zamiast z dni.
          const bezRows = lista => lista.map(({rows, ...reszta}) => reszta);
          expect(bezRows(otrzymane), opis).toEqual(bezRows(oczekiwane));
          otrzymane.forEach((r, a) => r.rows.forEach((row, b) => {
            for (const pole of ['sdsBefore', 'sdsAfter']) if (row[pole] != null) expect(Math.abs(row[pole] - oczekiwane[a].rows[b][pole]), opis).toBeLessThan(0.1);
            expect(row.interpretation?.text, opis).toBe(oczekiwane[a].rows[b].interpretation?.text);
          }));
        }
      }
      expect(JSON.stringify(pozniejsza)).toBe(zapis);
    }
    expect(bezDnia).toBeGreaterThan(20);
  });
});
