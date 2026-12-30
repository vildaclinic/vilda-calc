import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const win = {__VILDA_HOME_GABINET_PREVIEW__: true};
loadBrowserScript('vilda_home_visit_comparison_model.js', win);
loadBrowserScript('vilda_home_comparison_clinical.js', win);
const model = win.VildaHomeVisitComparisonModel;

function row(visitId, date, user = {}, meta = {}) {
  const visit = {patientId: 'a', visitId, clinicalDateISO: date, origin: 'explicit', ...meta};
  return {...visit, snapshotId: 's-' + visitId, rev: 2, payload: {visit, user}};
}
function state(item, mode = 'browse') {
  return {mode, visitId: item.visitId, date: item.clinicalDateISO, snapshotId: item.snapshotId, revision: item.rev};
}
const latest = row('third', '2026-11-22', {weight: '80,5'});
const sameDay = row('second', '2026-11-22', {weight: 81, measuredAtISO: '2026-11-20'});
const early = row('first', '2026-09-21', {weight: 85, height: 180});
const dayOnly = row('unknown', '2026-12-01', {weight: 70}, {origin: 'legacy-inferred', dateSource: 'savedAt'});
const foreign = row('foreign', '2026-12-02', {height: 169}, {patientId: 'b'});
const ordered = [foreign, dayOnly, latest, sameDay, early];

describe('Visit comparison uses canonical visits and explicit clinical dates', () => {
  it('validates the recorded calendar day and keeps the complete save instant and offset for display', () => {
    const read = savedAtISO => model.savedTimestamp({savedAtISO});
    expect(read('2026-09-15T00:30:00+02:00')).toBe(Date.UTC(2026, 8, 14, 22, 30));
    expect(read('2024-02-29T12:00:00Z')).toBe(Date.UTC(2024, 1, 29, 12));
    expect(read('2026-02-29T12:00:00Z')).toBeNull();
    expect(read('2026-09-15T00:30:00')).toBeNull();
    expect(read('2026-09-15')).toBeNull();
  });
  it('selects the latest clinical record even when another save is newer or belongs to another patient', () => {
    expect(model.latest('a', ordered)).toBe(latest);
    expect(model.latest('a', [dayOnly])).toBe(dayOnly);
    expect(model.latest('b', [dayOnly])).toBeNull();
    expect(model.clinicalDate(dayOnly)).toBeNull();
    expect(model.clinicalDate({...dayOnly, origin: 'legacy-inferred', dateSource: 'measuredAt'})).toBe('2026-12-01');
  });
  it('compares distinct same-day visits in the vault order, without inventing a measurement day', () => {
    const result = model.select('a', ordered, state(latest), foreign.payload);
    expect(result).toMatchObject({current: latest, previous: sameDay, reference: sameDay, earlierMeasured: null, elapsedDays: 0});
    expect(model.measurementDate(latest)).toBeNull();
    expect(model.measurementDate(sameDay)).toBe('2026-11-20');
  });
  it('orders a legacy visit by its measurement date without reporting a consultation interval on either side', () => {
    const measured = row('measured', '2026-11-07', {weight: 83}, {origin: 'legacy-inferred', dateSource: 'measuredAt'});
    const rows = [latest, measured, early];
    expect(model.clinicalDate(measured)).toBe('2026-11-07');
    expect(model.measurementDate(measured)).toBe('2026-11-07');
    expect(model.confirmedVisitDate(measured)).toBeNull();
    expect(model.confirmedVisitDate(latest)).toBe('2026-11-22');
    expect(model.confirmedVisitDate(row('invalid', '2026-02-31'))).toBeNull();
    expect(model.select('a', rows, state(latest), null)).toMatchObject({
      previous: measured, reference: measured, manualReference: null, elapsedDays: null});
    expect(model.select('a', rows, state(measured), null)).toMatchObject({
      previous: early, reference: early, manualReference: null, elapsedDays: null});
  });
  it('an empty predecessor stays visible; an explicit selection uses a single eligible earlier visit', () => {
    const partial = row('partial', '2026-11-15', {height: 180});
    const empty = row('empty', '2026-11-18');
    const rows = [latest, empty, partial, early];
    const pick = id => model.select('a', rows, state(latest), null, id);
    expect(pick(null)).toMatchObject({previous: empty, reference: empty, elapsedDays: 4, earlierMeasured: early});
    expect(pick(early.visitId)).toMatchObject({previous: empty, reference: early, elapsedDays: 62});
    expect(pick(partial.visitId).reference).toBe(empty);
  });
  it('uses only the earlier visits of the edited historical consultation', () => {
    const fresh = {...sameDay.payload, user: {weight: 79}};
    const match = model.select('a', ordered, state(sameDay, 'edit'), fresh);
    expect(match.previous).toBe(early);
    expect(match.current.payload.user.weight).toBe(79);
    expect(model.select('a', ordered, state(sameDay, 'edit'), latest.payload).current).toBeNull();
    expect(model.select('a', ordered, {...state(sameDay), revision: 1}, null).current).toBeNull();
    expect(model.select('a', ordered, state(sameDay, 'edit'), foreign.payload).current).toBeNull();
  });
  it('recognises a new consultation before and after a provisional save with its own visitId', () => {
    const draft = row('draft', '2026-11-22');
    const fresh = {...draft.payload, user: {weight: 80}};
    const editing = {...state(draft, 'new'), sourceDownSyndrome: true};
    const first = model.select('a', ordered, {...editing, snapshotId: null, revision: null}, fresh);
    expect(first.previous).toBe(latest);
    expect(first.current.payload.clinical.downSyndrome).toBe(true);
    expect(first.current.payload.user).toEqual({weight: 80});
    expect(model.select('a', [draft, ...ordered], editing, fresh).previous).toBe(latest);
    expect(model.select('a', [latest, draft, sameDay, early], editing, fresh).previous).toBe(sameDay);
  });
  it('never turns dates inferred from technical saves into a clinical interval', () => {
    const unknown = model.select('a', ordered, state(dayOnly), null);
    expect(unknown).toMatchObject({current: dayOnly, previous: null, elapsedDays: null});
    expect(model.measurementDate(row('empty', '2026-11-22', {measuredAtISO: '2026-11-22'}))).toBeNull();
    expect(model.measurementDate(row('x', '2026-11-22', {height: 176, measuredAtISO: '2026-02-31'}))).toBeNull();
  });

  it('counts distinct undated visits even if saved later and never automatically uses their measurements', () => {
    const unmeasured = row('empty', null);
    const noOverlap = row('hip-only', '2026-11-17', {hip: 94}, {origin: 'legacy-inferred', dateSource: 'timestamp'});
    const oldRevision = {...dayOnly, snapshotId: 'older-revision', rev: 1};
    const damaged = {...unmeasured, visitId: 'mismatched'};
    const trashed = {...row('removed', null, {weight: 73}), deletedAtISO: '2026-11-22T12:00:00Z'};
    const identity = row('directory-only', null);
    identity.payload._visitPatientIdentityOnly = true;
    const rows = [foreign, dayOnly, latest, noOverlap, unmeasured, oldRevision, damaged, trashed, identity];
    const select = manual => model.select('a', rows, state(latest), null, null, manual);
    expect(select(null)).toMatchObject({previous: null, reference: null, elapsedDays: null, undatedCount: 3,
      undatedMeasuredCount: 2, manualCandidates: [dayOnly, noOverlap], manualReference: null});
    expect(select(dayOnly)).toMatchObject({previous: null, reference: dayOnly, manualReference: dayOnly, elapsedDays: null});
    expect(model.measurementDate(dayOnly)).toBeNull();
    expect(select(noOverlap).manualReference).toBe(noOverlap);
    expect(select(oldRevision).manualReference).toBeNull();
    for (const invalid of [latest, foreign, unmeasured, trashed, {visitId: dayOnly.visitId},
      {...dayOnly, rev: dayOnly.rev + 1}, {...dayOnly, snapshotId: 'other-snapshot'}]) {
      expect(select(invalid).reference).toBeNull();
    }
  });

  it('can explicitly compare an undated current visit with another measured record without ordering them', () => {
    const undated = row('another', null, {height: 178});
    const rows = [dayOnly, latest, undated, early];
    const select = manual => model.select('a', rows, state(dayOnly), null, null, manual);
    expect(select(null)).toMatchObject({current: dayOnly, previous: null, reference: null, undatedCount: 1,
      undatedMeasuredCount: 1, manualCandidates: [latest, undated, early]});
    for (const choice of [latest, undated]) {
      expect(select(choice)).toMatchObject({manualReference: choice, reference: choice, elapsedDays: null});
    }
    expect(select(dayOnly).manualReference).toBeNull();
  });

  it('keeps both the dated predecessor and alternative when entering and leaving manual comparison', () => {
    const empty = row('empty', '2026-11-18');
    const rows = [dayOnly, latest, empty, early];
    const select = manual => model.select('a', rows, state(latest, 'edit'), latest.payload, early.visitId, manual);
    expect(select(dayOnly)).toMatchObject({current: {visitId: latest.visitId}, previous: empty, earlierMeasured: early,
      manualReference: dayOnly, reference: dayOnly, elapsedDays: null});
    expect(select(null)).toMatchObject({previous: empty, earlierMeasured: early, manualReference: null,
      reference: early, elapsedDays: 62});
    expect(select(early).manualReference).toBeNull();
  });

  it('requires a current measurement for manual selection and never counts a provisional save as another visit', () => {
    const draft = row('draft', null);
    const rows = [dayOnly, draft, early];
    const select = user => model.select('a', rows, state(draft, 'new'), {...draft.payload, user}, null, dayOnly);
    expect(select({})).toMatchObject({manualCandidates: [], manualReference: null, undatedCount: 1, undatedMeasuredCount: 1});
    expect(select({weight: 75})).toMatchObject({manualCandidates: [dayOnly, early], manualReference: dayOnly, elapsedDays: null});
    expect(model.select('a', rows, {...state(draft), revision: 0}, null, null, dayOnly)).toMatchObject({
      current: null, undatedCount: 0, undatedMeasuredCount: 0, manualCandidates: [], manualReference: null});
  });
});

describe('P-WIEK-PO-ZMIANIE-DATY — pomiar wizyty zapisanej z inną datą urodzenia', () => {
  const okno = {__VILDA_HOME_GABINET_PREVIEW__: true};
  for (const plik of ['vilda_dob_age.js', 'vilda_vault.js', 'vilda_tempo_wzrastania.js', 'vilda_home_visit_projection.js',
    'vilda_home_visit_comparison_model.js', 'vilda_home_comparison_clinical.js']) loadBrowserScript(plik, okno);
  function wybor(kopia = {}, nowaData = '2014-06-15') {
    const uid = 'm-visit-wczesniej';
    const saved = row('wczesniej', '2025-12-15', {sex: 'M', dobISO: '2015-06-15', age: 10, ageMonths: 6, height: 140, weight: 40, measuredAtISO: '2025-12-15'});
    const before = JSON.stringify(saved);
    const draft = {visit: {patientId: 'a', visitId: 'nowa', clinicalDateISO: '2026-12-21', origin: 'explicit'}, clinical: {},
      user: {sex: 'M', dobISO: nowaData, age: 12, ageMonths: 6, height: 146, weight: 46, measuredAtISO: '2026-12-21'},
      advanced: {data: {measurements: [{uid, ageMonths: 138, height: 140, weight: 40, dateISO: '2025-12-15', ...kopia}]}}};
    const pair = okno.VildaHomeVisitComparisonModel.select('a', [saved],
      {mode: 'new', visitId: 'nowa', date: '2026-12-21', snapshotId: null, revision: null}, draft, null, null, 'latest');
    expect(JSON.stringify(saved)).toBe(before);
    return pair;
  }
  it('wizyta i jej kopia z wiekiem według nowej daty to jeden, ostatni pomiar', () => {
    const pair = wybor();
    expect(pair.measurements).toHaveLength(1);
    expect(pair.latestMeasurement).toMatchObject({ageMonths: 138, dateISO: '2025-12-15', conflict: false});
    expect(pair.reference.payload.user).toMatchObject({dobISO: '2014-06-15', age: 11, ageMonths: 6});
    expect(pair.elapsedDays).toBe(371);
  });
  it.each([
    ['inny wzrost', {height: 141}], ['inna masa', {weight: 41}], ['inny dzień', {dateISO: '2025-12-14'}],
    ['wiek niewynikający z nowej daty', {ageMonths: 137}], ['ta sama data urodzenia', {}, '2015-06-15'],
  ])('%s: sprzeczność zostaje', (_, kopia, data) => {
    const pair = wybor(kopia, data);
    expect(pair.measurements).toHaveLength(2);
    expect(pair.measurements.some(item => item.conflict)).toBe(true);
    expect(pair.latestMeasurement).toBeNull();
  });
});
