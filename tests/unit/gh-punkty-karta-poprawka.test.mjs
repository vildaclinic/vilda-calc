// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA, kanał „poprawka”: „Tylko odczyt” najnowszej wizyty; projekt raty 3,
// sekcje 4.3 i 6.1, krytyka KR-15). Ładunek poprawki z prawdziwego modelu Karty (VildaGhPunktyKarta.model: zbudujPoprawke
// z operacją liczoną na liście wiersza, ocen*, rownaLista, wierszPacjenta) zapisany prawdziwym sejfem (vilda_vault.js w Node, adapter w pamięci) przez
// updateSnapshotPayload z expectedVisit — wzorzec tests/unit/durable-visits-vault.test.mjs. Sprawdza: pokwitowanie
// (isUpdate, visitRevision), łańcuch dwóch poprawek z rewizją z pokwitowania, VISIT_REVISION_CHANGED (stara rewizja,
// isCurrent fałszywe, ładunek z payload.visit innego pacjenta), isCurrent rzucające (sejf przepuszcza wyjątek bez kodu —
// okno Karty musi je opakować, projekt 4.3 p. 6), integralność: odczyt getPatientVisits po poprawce = odczyt przed nią
// z wyjątkiem ghTherapyPoints oraz — od decyzji właściciela 10 A (2026-12-04), gdy zmieniany albo usuwany punkt ma kopię
// pomiaru w historii pomiarów — intake.history (kopia poprawiona w tym samym zapisie);
// visit, user, advanced i pozostałe pola bez zmian, bez nowej wersji, data zapisu wersji bez zmian; druga karta (pacjent B,
// te same id punktów) nietknięta; operacja na wierszu jednego pacjenta daje listę wyłącznie z jego wiersza (lista pokazana
// z drugiej karty → „lista-zmieniona”). Dane wyłącznie FIKCYJNE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const HASLO = 'Fikcyjne#Poprawki!2026Aa';
const kopia = (x) => JSON.parse(JSON.stringify(x));
function magazyn() {
  const dane = new Map();
  return { getItem: (k) => dane.get(k) ?? null, setItem: (k, v) => dane.set(k, String(v)), removeItem: (k) => dane.delete(k),
    key: (i) => [...dane.keys()][i] ?? null, get length() { return dane.size; } };
}
async function sejf() {
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(), setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false } };
  win.window = win; win.self = win; win.top = win; win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win); loadBrowserScript('vilda_retention.js', win); loadBrowserScript('vilda_vault.js', win);
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser(HASLO, { label: 'Fikcyjne testy poprawki punktów', iterations: 10000 });
  return vault;
}
// Model Karty na prawdziwych modułach (jak gh-punkty-karta-model.test.mjs) i model porównania wizyt (CMP.latest).
const PLIKI = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js',
  'vilda_gh_punkty_karta.js', 'vilda_home_visit_comparison_model.js'];
const okno = { __VILDA_HOME_GABINET_PREVIEW__: true, addEventListener() {},
  document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener() {} } };
for (const plik of PLIKI) loadBrowserScript(plik, okno);
const M = okno.VildaGhPunktyKarta.model, CMP = okno.VildaHomeVisitComparisonModel;

function zegar(iso) { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); }
afterEach(() => vi.useRealTimers());

const punkt = (id, type, ageYears, ageMonths, weight, height, mgDobe, extra = {}) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgDobe / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mgDobe, ...extra });
// Te same id punktów u obu pacjentów (id nie są unikalne między pacjentami — ustalenia D).
const PUNKTY_A = [punkt('fp-1', 'start', 7, 0, 21, 117, 0.5), punkt('fp-2', 'continue', 7, 6, 22, 119.5, 0.6),
  punkt('fp-3', 'continue', 8, 0, 23, 120, 0.6), punkt('fp-4', 'continue', 8, 6, 24, 122.6, 0.7)];
const PUNKTY_B = [punkt('fp-1', 'start', 6, 0, 19, 111, 0.4), punkt('fp-2', 'continue', 6, 6, 19.6, 113.2, 0.45)];
function wizyta(dzien) {
  return { version: 1, visitId: globalThis.crypto.randomUUID(), patientId: null, clinicalDateISO: dzien,
    createdAtISO: new Date().toISOString(), origin: 'explicit' };
}
function ladunek(imie, metadane, lata, mies, wzrost, masa, punkty) {
  return { name: imie + ' Fikcyjny', user: { firstName: imie, lastName: 'Fikcyjny', sex: 'M', dobISO: '2018-01-01', age: lata, ageMonths: mies,
    height: wzrost, weight: masa, measuredAtISO: metadane.clinicalDateISO },
  advanced: { data: { measurements: [{ ageMonths: lata * 12 + mies - 6, height: wzrost - 2, weight: masa - 1, dateISO: '2026-01-10' }] } },
  intake: { history: [{ ageMonths: 90, height: 119.5, weight: 22 }] },
  ghTherapyPoints: kopia(punkty), visit: metadane };
}
// Dwóch fikcyjnych pacjentów: A — dwie wizyty (starsza i najnowsza), B — jedna wizyta.
async function dwochPacjentow() {
  zegar('2026-06-01T10:00:00.000Z');
  const vault = await sejf();
  const a1 = await vault.savePatient(ladunek('Antoni', wizyta('2026-06-01'), 8, 6, 122.6, 24, PUNKTY_A.slice(0, 3)), { dedup: false });
  const pidA = a1.patientId;
  vi.setSystemTime(new Date('2026-07-01T10:00:00.000Z'));
  await vault.savePatient(ladunek('Antoni', wizyta('2026-07-01'), 8, 7, 123, 24.2, PUNKTY_A), { patientId: pidA, dedup: false });
  vi.setSystemTime(new Date('2026-07-02T10:00:00.000Z'));
  const b1 = await vault.savePatient(ladunek('Bogdan', wizyta('2026-07-02'), 6, 7, 113.5, 19.8, PUNKTY_B), { dedup: false });
  vi.setSystemTime(new Date('2026-07-03T10:00:00.000Z'));
  return { vault, pidA, pidB: b1.patientId };
}
async function najnowsza(vault, pid) {
  const row = CMP.latest(pid, await vault.getPatientVisits(pid));
  expect(M.wierszPacjenta(row, pid)).toBe(true);
  return row;
}
const oczekiwana = async (vault, row, isCurrent = () => true) => ({ expectedVisit: {
  patientId: row.patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
  contentDigest: await vault.visitContentDigest(row.payload), isCurrent
} });
// Treść poza listą punktów. Pola, które sejf prowadzi sam przy każdej zmianie treści (vilda_vault.js, P-POZNIEJSZA-POPRAWKA
// i rejestr gwiazdki): _contentAtISO — chwila ostatniej zmiany treści, _pinnedState.h — odcisk treści.
// Pochodzenie poprawki _visitCorrection sprawdzamy osobno.
const bezPunktow = (payload) => {
  const { ghTherapyPoints, _contentAtISO, _pinnedState, _visitCorrection, ...reszta } = payload;
  const { h, ...gwiazdka } = _pinnedState || {};
  return { ...reszta, _pinnedState: gwiazdka };
};
const pomiar = (lata, miesiace, wzrost, masa) => M.pomiarZPol({ lata, miesiace, wzrost, masa, wiekKostny: '' });
const SNP = { program: 'SNP', preparat: 'Omnitrope 10 mg' };
const wsteczny = (lata, miesiace, wzrost, masa) => ({ rodzaj: 'wsteczny', pomiar: pomiar(lata, miesiace, wzrost, masa),
  wybor: { typ: 'continue', ...SNP, podawana: '0,5' } });
const usuniecie = (lista, id) => ({ rodzaj: 'usuniecie', id, odcisk: M.odciskPunktu(lista.find((x) => x.id === id)) });
function edycja(lista, id, zmianyPomiaru) {
  const p = lista.find((x) => x.id === id), d = M.domyslneEdycji(p, lista);
  return { rodzaj: 'edycja', id, odcisk: M.odciskPunktu(p), pomiar: M.pomiarZPol({ ...d, ...zmianyPomiaru }), wybor: d };
}

describe('PRO zachowuje ukryty przez punkt GH pomiar z wcześniejszej wizyty', () => {
  const win = { ...okno, VildaGhPunktyKarta: undefined, setTimeout, clearTimeout, location: { pathname: '/index.html' },
    document: { ...okno.document, querySelectorAll: () => [] }, localStorage: magazyn(), sessionStorage: magazyn(),
    VildaGrowthMode: { free: () => false, pro: () => true, pending: () => false } };
  win.window = win; win.self = win;
  loadBrowserScript('vilda_data_import_export.js', win);
  loadBrowserScript('vilda_gh_punkty_karta.js', win);
  const model = win.VildaGhPunktyKarta.model;
  const zbuduj = (aktualna, poprzednie, op = usuniecie(PUNKTY_A, 'fp-4')) => {
    const r = model.zbudujPoprawke(aktualna, aktualna.patientId, op, { wizyty: [aktualna, ...poprzednie] });
    expect(r.ok, r.komunikat || r.kod).toBe(true);
    return r.payload.advanced.data.measurements;
  };
  async function wizyty() {
    const { vault, pidA } = await dwochPacjentow();
    const aktualna = await najnowsza(vault, pidA);
    const zrodlo = (await vault.getPatientVisits(pidA)).find(r => r.visitId !== aktualna.visitId);
    zrodlo.payload.ghTherapyPoints = kopia(PUNKTY_A);
    zrodlo.payload.user.measurementUid = 'wczesniejszy-pomiar';
    zrodlo.payload.user.measuredAtISO = '2026-05-30';
    return { aktualna, zrodlo };
  }
  it('korekta GH przywraca identyfikator, datę i wartości użytkownika, ponowna zmiana nie nadpisuje poprawionego pomiaru', async () => {
    const { aktualna, zrodlo } = await wizyty();
    const oryginal = kopia(zrodlo);
    const zmiana = edycja(PUNKTY_A, 'fp-4', { miesiace: '5', wzrost: '122,9' });
    const historia = zbuduj(aktualna, [zrodlo], zmiana);
    expect(historia).toHaveLength(2);
    expect(historia[1]).toMatchObject({uid: 'wczesniejszy-pomiar', dateISO: '2026-05-30', ageMonths: 102, height: 122.6, weight: 24});
    expect(zrodlo).toEqual(oryginal);
    historia[1].height = 122.7;
    aktualna.payload.advanced.data.measurements = historia;
    expect(zbuduj(aktualna, [zrodlo])).toEqual(historia);
  });
  it('nie odtwarza wpisu z obcej, usuniętej lub zastąpionej wersji, z samych liczb ani z innego identyfikatora GH', async () => {
    const { aktualna, zrodlo } = await wizyty();
    const bezZmian = aktualna.payload.advanced.data.measurements;
    const zmienione = kopia(zrodlo);
    zmienione.rev++;
    zmienione.payload.user.height = 123.5;
    const innyPunkt = kopia(zrodlo);
    innyPunkt.payload.ghTherapyPoints[3].id = 'inny-punkt';
    const obcy = kopia(zrodlo);
    obcy.payload.visit.patientId = 'inny-pacjent';
    for (const poprzednie of [[], [obcy], [innyPunkt], [zmienione], [zrodlo, zmienione],
      [{...zrodlo, rev: null}], [{...zrodlo, deletedAtISO: '2026-07-02T10:00:00Z'}],
      [{...zrodlo, payload: {...zrodlo.payload, ghTherapyPoints: []}}]]) {
      expect(zbuduj(aktualna, poprzednie)).toEqual(bezZmian);
    }
  });
});

describe('kanał „poprawka”: zbudujPoprawke + updateSnapshotPayload z expectedVisit na prawdziwym sejfie (dwóch fikcyjnych pacjentów)', () => {
  it('edycja punktu bez kopii pomiaru w historii: nowa rewizja tej samej wersji (bez nowej wersji), zmienia się wyłącznie ghTherapyPoints; pacjent B nietknięty', async () => {
    const { vault, pidA, pidB } = await dwochPacjentow();
    const row = await najnowsza(vault, pidA);
    const przedA = kopia(await vault.getPatientVisits(pidA)), przedB = kopia(await vault.getPatientVisits(pidB));
    const wersjiPrzed = (await vault.getPatient(pidA)).snapshots.length;
    const baza = row.payload.ghTherapyPoints, p = baza.find((x) => x.id === 'fp-4');
    expect(M.rownaLista(baza, PUNKTY_A)).toBe(true);
    const d = M.domyslneEdycji(p, baza);
    const op = edycja(baza, 'fp-4', { wzrost: '122,9' });
    expect(M.ocenEdycji(baza, 'fp-4', M.odciskPunktu(p), M.pomiarZPol({ ...d, wzrost: '122,9' }), d))
      .toMatchObject({ ok: true, bezZmian: false, punkt: { id: 'fp-4', height: 122.9 } });
    const bud = M.zbudujPoprawke(row, pidA, op, { przed: PUNKTY_A });
    expect(bud.ok).toBe(true);
    const r = bud.ocena;
    expect(r).toMatchObject({ ok: true, bezZmian: false, punkt: { id: 'fp-4', height: 122.9 } });
    expect(bud.payload.ghTherapyPoints).toEqual(r.lista);
    expect(bud.payload.visit).toEqual(row.payload.visit);

    const pokwitowanie = await vault.updateSnapshotPayload(pidA, row.snapshotId, bud.payload, await oczekiwana(vault, row));
    expect(pokwitowanie).toMatchObject({ patientId: pidA, snapshotId: row.snapshotId, isUpdate: true, visitRevision: row.rev + 1 });

    const po = await najnowsza(vault, pidA);
    expect(po).toMatchObject({ visitId: row.visitId, snapshotId: row.snapshotId, rev: row.rev + 1, savedAtISO: row.savedAtISO });
    expect(po.payload.ghTherapyPoints).toEqual(r.lista);
    expect(po.payload.ghTherapyPoints.find((x) => x.id === 'fp-4').height).toBe(122.9);
    // KR-15: cały payload poza ghTherapyPoints równy odczytowi sprzed poprawki (visit, user, intake, advanced).
    const rowPrzed = przedA.find((x) => x.visitId === row.visitId);
    expect(bezPunktow(po.payload)).toEqual(bezPunktow(rowPrzed.payload));
    for (const pole of ['visit', 'user', 'intake', 'advanced']) expect(po.payload[pole], pole).toEqual(rowPrzed.payload[pole]);
    expect(po.payload).not.toHaveProperty('growthBasic');
    // Pola sejfu: chwila zmiany treści = chwila poprawki (synchronizacja: wygrywa późniejsza poprawka), gwiazdka bez zmian.
    expect(rowPrzed.payload._contentAtISO).toBe('2026-07-01T10:00:00.000Z');
    expect(po.payload._contentAtISO).toBe('2026-07-03T10:00:00.000Z');
    expect(po.payload._pinnedState).toMatchObject({ pin: rowPrzed.payload._pinnedState.pin, at: rowPrzed.payload._pinnedState.at });
    expect(po.payload._pinnedState.h).not.toBe(rowPrzed.payload._pinnedState.h);
    expect(po.payload._visitCorrection).toEqual({version:1, ancestors:[expect.stringMatching(/^[a-f0-9]{64}$/)],
      history:[], alternatives:[]});
    // Starsza wizyta A bez zmian; bez nowej wersji (poprawka w miejscu).
    const poA = await vault.getPatientVisits(pidA);
    expect(poA).toHaveLength(2);
    expect(poA.find((x) => x.visitId !== row.visitId)).toEqual(przedA.find((x) => x.visitId !== row.visitId));
    expect((await vault.getPatient(pidA)).snapshots).toHaveLength(wersjiPrzed);
    // Pacjent B (te same id punktów) — nietknięty.
    expect(await vault.getPatientVisits(pidB)).toEqual(przedB);
  });

  it('łańcuch „Zapisz i dodaj kolejny”: druga poprawka z rewizją z pokwitowania i listą bazową = lista po pierwszej; stara rewizja → VISIT_REVISION_CHANGED', async () => {
    const { vault, pidA } = await dwochPacjentow();
    const row = await najnowsza(vault, pidA);
    // 1. punkt wsteczny K 7;3 (przecinek dziesiętny przez model).
    const r1 = M.zbudujPoprawke(row, pidA, wsteczny('7', '3', '118,9', '20,6'), { przed: PUNKTY_A });
    expect(r1).toMatchObject({ ok: true, ocena: { ok: true, punkt: { ageYears: 7, ageMonths: 3, height: 118.9, weight: 20.6 } } });
    const k1 = await vault.updateSnapshotPayload(pidA, row.snapshotId, r1.payload, await oczekiwana(vault, row));
    expect(k1.visitRevision).toBe(row.rev + 1);
    const lancuch = { rev: k1.visitRevision, lista: r1.ocena.lista };
    // 2. odczyt po pierwszej: wiersz sejfu ma rewizję łańcucha, lista bazowa = lista łańcucha.
    const row2 = await najnowsza(vault, pidA);
    expect(row2.rev).toBe(lancuch.rev);
    expect(M.rownaLista(row2.payload.ghTherapyPoints, lancuch.lista)).toBe(true);
    // Lista pokazana przy otwarciu okna (sprzed łańcucha) nie jest już listą wiersza — model odmawia (T16).
    expect(M.zbudujPoprawke(row2, pidA, wsteczny('7', '9', '119,8', '21,2'), { przed: PUNKTY_A }))
      .toEqual({ ok: false, kod: 'lista-zmieniona', komunikat: M.TEKSTY.poprawkaLista, pola: [] });
    const r2 = M.zbudujPoprawke(row2, pidA, wsteczny('7', '9', '119,8', '21,2'), { przed: lancuch.lista });
    expect(r2.ok).toBe(true);
    // Rewizja okna sprzed łańcucha (K.revision) jest już nieaktualna — sejf odmawia, nic nie zapisuje.
    const przed = kopia(await vault.getPatientVisits(pidA));
    await expect(vault.updateSnapshotPayload(pidA, row2.snapshotId, r2.payload, await oczekiwana(vault, row)))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    // Sama aktualna rewizja nie upoważnia do ponowienia na podstawie treści sprzed pierwszej poprawki.
    const nieaktualna = await oczekiwana(vault, { ...row, rev: lancuch.rev });
    await expect(vault.updateSnapshotPayload(pidA, row2.snapshotId, r2.payload, nieaktualna))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    expect(await vault.getPatientVisits(pidA)).toEqual(przed);
    // Druga poprawka z rewizją łańcucha i treścią odczytaną po pierwszej poprawce.
    const k2 = await vault.updateSnapshotPayload(pidA, row2.snapshotId, r2.payload,
      await oczekiwana(vault, { ...row2, rev: lancuch.rev }));
    expect(k2).toMatchObject({ isUpdate: true, visitRevision: row.rev + 2 });
    const row3 = await najnowsza(vault, pidA);
    expect(row3).toMatchObject({ snapshotId: row.snapshotId, rev: row.rev + 2 });
    expect(row3.payload.ghTherapyPoints.map((x) => [x.ageYears, x.ageMonths])).toEqual([[7, 0], [7, 6], [8, 0], [8, 6], [7, 3], [7, 9]]);
    expect(bezPunktow(row3.payload)).toEqual(bezPunktow(row.payload));
    expect(row3.payload._visitCorrection.ancestors).toHaveLength(2);
    expect(row3.payload._visitCorrection.ancestors).toEqual(expect.arrayContaining(row2.payload._visitCorrection.ancestors));
  });

  it('usunięcie punktu (ocenUsuniecia) — poprawka w miejscu; reszta payload bez zmian', async () => {
    const { vault, pidA } = await dwochPacjentow();
    const row = await najnowsza(vault, pidA);
    const baza = row.payload.ghTherapyPoints, p = baza.find((x) => x.id === 'fp-3');
    const r = M.ocenUsuniecia(baza, 'fp-3', M.odciskPunktu(p), { kanal: 'poprawka' });
    expect(r.ok).toBe(true);
    const bud = M.zbudujPoprawke(row, pidA, usuniecie(baza, 'fp-3'), { przed: baza });
    expect(bud.ocena).toEqual(r);
    await vault.updateSnapshotPayload(pidA, row.snapshotId, bud.payload, await oczekiwana(vault, row));
    const po = await najnowsza(vault, pidA);
    expect(po.payload.ghTherapyPoints.map((x) => x.id)).toEqual(['fp-1', 'fp-2', 'fp-4']);
    expect(bezPunktow(po.payload)).toEqual(bezPunktow(row.payload));
  });

  it('isCurrent fałszywe → VISIT_REVISION_CHANGED; isCurrent rzucające — sejf przepuszcza wyjątek bez kodu (okno musi je opakować); nic nie zapisano', async () => {
    const { vault, pidA } = await dwochPacjentow();
    const row = await najnowsza(vault, pidA);
    const przed = kopia(await vault.getPatientVisits(pidA));
    const payload = M.zbudujPoprawke(row, pidA, usuniecie(row.payload.ghTherapyPoints, 'fp-4')).payload;
    expect(payload.ghTherapyPoints).toEqual(row.payload.ghTherapyPoints.slice(0, 3));
    await expect(vault.updateSnapshotPayload(pidA, row.snapshotId, payload, await oczekiwana(vault, row, () => false)))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    const blad = new Error('fikcyjny błąd sprawdzenia tożsamości');
    const odrzucenie = await vault.updateSnapshotPayload(pidA, row.snapshotId, payload, await oczekiwana(vault, row, () => { throw blad; }))
      .then(() => null, (e) => e);
    expect(odrzucenie).toBe(blad);
    expect(odrzucenie.code).toBeUndefined();
    expect(await vault.getPatientVisits(pidA)).toEqual(przed);
  });

  it('tożsamość pacjenta: wiersz B nie daje ładunku dla A; ładunek z payload.visit innego pacjenta → VISIT_REVISION_CHANGED w obie strony; obie karty nietknięte', async () => {
    const { vault, pidA, pidB } = await dwochPacjentow();
    const rowA = await najnowsza(vault, pidA), rowB = await najnowsza(vault, pidB);
    const przedA = kopia(await vault.getPatientVisits(pidA)), przedB = kopia(await vault.getPatientVisits(pidB));
    // Model: wiersz innego pacjenta albo z wizytą innego pacjenta — bez ładunku.
    expect(M.zbudujPoprawke(rowB, pidA, usuniecie(rowA.payload.ghTherapyPoints, 'fp-4'))).toEqual({ ok: false, kod: 'obcy' });
    expect(M.zbudujPoprawke(rowA, pidB, usuniecie(rowB.payload.ghTherapyPoints, 'fp-2'))).toEqual({ ok: false, kod: 'obcy' });
    // Sejf: ładunek B (payload.visit pacjenta B) w wersji A z oczekiwaną wizytą A — odmowa; i odwrotnie.
    const ladunekB = M.zbudujPoprawke(rowB, pidB, usuniecie(rowB.payload.ghTherapyPoints, 'fp-2')).payload;
    expect(ladunekB.ghTherapyPoints).toEqual(PUNKTY_B.slice(0, 1));
    await expect(vault.updateSnapshotPayload(pidA, rowA.snapshotId, ladunekB, await oczekiwana(vault, rowA)))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    const ladunekA = M.zbudujPoprawke(rowA, pidA, usuniecie(rowA.payload.ghTherapyPoints, 'fp-4')).payload;
    await expect(vault.updateSnapshotPayload(pidB, rowB.snapshotId, ladunekA, await oczekiwana(vault, rowB)))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    // Wizyta A oczekiwana przy wersji B (pomyłka pacjenta po stronie wywołującego) — odmowa.
    await expect(vault.updateSnapshotPayload(pidB, rowB.snapshotId, ladunekA, await oczekiwana(vault, rowA)))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    expect(await vault.getPatientVisits(pidA)).toEqual(przedA);
    expect(await vault.getPatientVisits(pidB)).toEqual(przedB);
  });

  it('te same id punktów, inna treść: operacja na wierszu A daje i zapisuje listę wyłącznie z wiersza A; lista z karty B jako „przed” → „lista-zmieniona”, nic nie zapisano', async () => {
    const { vault, pidA, pidB } = await dwochPacjentow();
    const rowA = await najnowsza(vault, pidA), rowB = await najnowsza(vault, pidB);
    const LA = rowA.payload.ghTherapyPoints, LB = rowB.payload.ghTherapyPoints;
    expect(LB.map((x) => x.id)).toEqual(LA.slice(0, 2).map((x) => x.id));
    LB.forEach((x, i) => expect(M.odciskPunktu(x), x.id).not.toBe(M.odciskPunktu(LA[i])));
    const przedA = kopia(await vault.getPatientVisits(pidA)), przedB = kopia(await vault.getPatientVisits(pidB));
    // Lista pokazana z karty B przy zapisie na wierszu A — odmowa dla każdej operacji, bez ładunku.
    const T16 = { ok: false, kod: 'lista-zmieniona', komunikat: M.TEKSTY.poprawkaLista, pola: [] };
    expect(M.zbudujPoprawke(rowA, pidA, edycja(LA, 'fp-2', { wzrost: '119,8' }), { przed: LB })).toEqual(T16);
    expect(M.zbudujPoprawke(rowA, pidA, usuniecie(LA, 'fp-2'), { przed: LB })).toEqual(T16);
    expect(M.zbudujPoprawke(rowA, pidA, wsteczny('7', '3', '118,9', '20,6'), { przed: LB })).toEqual(T16);
    // Operacja przygotowana na punkcie karty B (odcisk B) na wierszu A — punkt zmieniony.
    expect(M.zbudujPoprawke(rowA, pidA, usuniecie(LB, 'fp-2'))).toMatchObject({ ok: false, kod: 'punkt-zmieniony' });
    expect(M.zbudujPoprawke(rowA, pidA, edycja(LB, 'fp-2', { wzrost: '119,8' }))).toMatchObject({ ok: false, kod: 'punkt-zmieniony' });
    // Edycja „fp-2” na wierszu A z listą A: lista „po” z wiersza A (pozostałe punkty A bez zmian, żaden punkt B).
    const bud = M.zbudujPoprawke(rowA, pidA, edycja(LA, 'fp-2', { wzrost: '119,8' }), { przed: LA });
    expect(bud.ok).toBe(true);
    expect(bud.payload.ghTherapyPoints.map((x) => x.id)).toEqual(['fp-1', 'fp-2', 'fp-3', 'fp-4']);
    bud.payload.ghTherapyPoints.forEach((x, i) => { if (x.id !== 'fp-2') expect(x, x.id).toEqual(LA[i]); });
    expect(bud.payload.ghTherapyPoints[1]).toMatchObject({ id: 'fp-2', height: 119.8, weight: LA[1].weight, doseAbs: LA[1].doseAbs });
    expect(bud.payload.ghTherapyPoints[0]).not.toEqual(LB[0]);
    expect(await vault.getPatientVisits(pidA)).toEqual(przedA);
    await vault.updateSnapshotPayload(pidA, rowA.snapshotId, bud.payload, await oczekiwana(vault, rowA));
    const poA = await najnowsza(vault, pidA);
    expect(poA.payload.ghTherapyPoints).toEqual(bud.payload.ghTherapyPoints);
    // Decyzja właściciela 2026-12-04, 10 A: kopia pomiaru „fp-2” (7 l. 6 mies., 119,5 cm, 22 kg — bez pokrycia w pomiarach wizyt
    // i karty) w intake.history dostaje nowy wzrost w tym samym zapisie; reszta ładunku bez zmian.
    const kopiaPo = [{ ageMonths: 90, ageYears: 7.5, height: 119.8, weight: 22 }];
    expect(bezPunktow(poA.payload)).toEqual({ ...bezPunktow(rowA.payload), intake: { history: kopiaPo } });
    expect(poA.payload).not.toHaveProperty('growthBasic');
    expect(bezPunktow(poA.payload)).toEqual(bezPunktow(bud.payload));
    // Karta B nietknięta.
    expect(await vault.getPatientVisits(pidB)).toEqual(przedB);
  });
});

// Projekt raty 3 (RW-21, K10), ALGORITHMS.md P-GH-PUNKTY-KARTA rata 3, ograniczenie (5): poprawka w miejscu nie tworzy wersji,
// więc do listy sprzed poprawki nie ma powrotu. „Przywróć tę wersję” starszej wizyty (restoreSnapshotAsNew) zapisuje nową
// wersję TAMTEJ wizyty — najnowsza wizyta z poprawką zostaje najnowszą. Kosz najnowszej wizyty zabiera cały jej zapis razem
// z poprawką; przywrócenie z kosza przywraca ją z poprawką.
describe('poprawka w miejscu a „Przywróć tę wersję” i kosz (prawdziwy sejf)', () => {
  async function poPoprawce() {
    const { vault, pidA } = await dwochPacjentow();
    const row = await najnowsza(vault, pidA);
    const bud = M.zbudujPoprawke(row, pidA, edycja(row.payload.ghTherapyPoints, 'fp-4', { wzrost: '122,9' }), { przed: PUNKTY_A });
    expect(bud.ok).toBe(true);
    await vault.updateSnapshotPayload(pidA, row.snapshotId, bud.payload, await oczekiwana(vault, row));
    const wersje = (await vault.getPatient(pidA)).snapshots;
    // Wersji sprzed poprawki nie ma: żadna zapisana wersja nie ma listy najnowszej wizyty sprzed poprawki.
    expect(wersje).toHaveLength(2);
    expect(wersje.filter((x) => M.rownaLista(x.payload.ghTherapyPoints || [], PUNKTY_A))).toEqual([]);
    const starsza = wersje.find((x) => x.snapshotId !== row.snapshotId);
    expect(M.rownaLista(starsza.payload.ghTherapyPoints, PUNKTY_A.slice(0, 3))).toBe(true);
    const poprawiona = (await najnowsza(vault, pidA)).payload.ghTherapyPoints;
    expect(poprawiona.find((x) => x.id === 'fp-4').height).toBe(122.9);
    return { vault, pidA, row, starsza, poprawiona };
  }
  it('„Przywróć tę wersję” starszej wizyty: nowa wersja starszej wizyty (jej lista), najnowsza wizyta z poprawką bez zmian', async () => {
    const { vault, pidA, row, starsza, poprawiona } = await poPoprawce();
    vi.setSystemTime(new Date('2026-07-04T10:00:00.000Z'));
    const przywrocona = await vault.restoreSnapshotAsNew(pidA, starsza.snapshotId);
    const nowa = (await vault.getPatient(pidA)).snapshots.find((x) => x.snapshotId === przywrocona.newSnapshotId);
    expect(nowa.payload.visit.visitId).toBe(starsza.payload.visit.visitId);
    expect(M.rownaLista(nowa.payload.ghTherapyPoints, PUNKTY_A.slice(0, 3))).toBe(true);
    const teraz = await najnowsza(vault, pidA);
    expect(teraz).toMatchObject({ snapshotId: row.snapshotId, visitId: row.visitId, rev: row.rev + 1 });
    expect(teraz.payload.ghTherapyPoints).toEqual(poprawiona);
  });
  it('kosz najnowszej wizyty: najnowszą staje się starsza wizyta — poprawka znika razem z całym zapisem; przywrócenie z kosza wraca z poprawką', async () => {
    const { vault, pidA, row, starsza, poprawiona } = await poPoprawce();
    vi.setSystemTime(new Date('2026-07-04T10:00:00.000Z'));
    await vault.moveSnapshotToTrash(pidA, row.snapshotId);
    const teraz = await najnowsza(vault, pidA);
    expect(teraz.snapshotId).toBe(starsza.snapshotId);
    expect(M.rownaLista(teraz.payload.ghTherapyPoints, PUNKTY_A.slice(0, 3))).toBe(true);
    expect(await vault.getPatientVisits(pidA)).toHaveLength(1);
    expect((await vault.listTrashedSnapshots()).some((x) => x.snapshotId === row.snapshotId)).toBe(true);
    vi.setSystemTime(new Date('2026-07-05T10:00:00.000Z'));
    await vault.restoreTrashedSnapshot(pidA, row.snapshotId);
    const wrocona = await najnowsza(vault, pidA);
    expect(wrocona.visitId).toBe(row.visitId);
    expect(wrocona.payload.ghTherapyPoints).toEqual(poprawiona);
  });
});
