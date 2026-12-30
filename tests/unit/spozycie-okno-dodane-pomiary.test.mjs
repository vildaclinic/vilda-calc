import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

// P-SPOZYCIE-OKNO (docs/clinical/ALGORITHMS.md): pomiar zatwierdzony w oknie „Szacowane spożycie energii” zostaje w obu
// tabelach raz i z wpisanymi wartościami. Prawdziwe okno (vilda_home_tools_intake.js), prawdziwe łączenie tabel
// (vilda_advanced_growth.js) i prawdziwe funkcje tabel z app.js; atrapą jest tylko dokument. Dane fikcyjne.

const POLA = {
  spozycie: ['intake-ageY', 'intake-ageM', 'intake-ht', 'intake-wt'],
  wzrastanie: ['adv-age-years', 'adv-age-months', 'adv-height', 'adv-weight'],
};
const FUNKCJE = ['getVildaAdvancedGrowthAdapter', '_callAdvIntakeHelper', '_getAdvIntakeHelperOptions', '_advRows', '_intkRows', '_getIntakeHistoryRows',
  '_isAdvIntakeSyncSuspended', '_runWithAdvIntakeSyncSuspended', '_nextAdvIntakeSyncId', '_getAdvIntakeSyncId', '_setAdvIntakeSyncId',
  '_getUserBasics', '_getCompleteHistoryCurrentBasics', '_historyApproxEq', '_advRowAgeMonths', '_intakeRowAgeMonths', '_rowMatchesCurrentBasicsByMetrics',
  '_intakeHistoryRowDuplicatesCurrentBasics', '_advancedHistoryRowDuplicatesCurrentBasics', '_pruneDuplicateCurrentHistoryRows',
  '_pruneBlankAdvancedRows', '_pruneBlankIntakeHistoryRows', '_rowHasAnyData', '_advRowHasAnyData', '_intakeRowHasAnyData',
  '_isProtectedAdvancedHistoryRow', '_isProtectedIntakeHistoryRow', '_updateIntakeFirstRowFromUserBasics', '_ensureAtLeastOneAdvancedHistoryRow',
  '_ensureAtLeastOneIntakeHistoryRow', '_getRawInputValue', '_findAdvRowBySyncId', '_findIntakeHistoryRowBySyncId', '_getAdvIntakeRowOperationOptions',
  '_getAdvIntakePairingOptions', '_getAdvIntakeHandlerOptions', '_copyValueIfTargetEmpty', '_syncAdvRowToIntake', '_syncIntakeRowToAdv', '_backfillIntakeRowFromAdv',
  '_backfillAdvRowFromIntake', 'vildaCurrentGrowthHistoryRestore', 'vildaShouldPreserveRestoredGrowthSync', 'vildaFindCreatedGrowthHistoryPair',
  'vildaCanSyncCreatedGrowthHistoryRow', 'vildaCreateOwnedGrowthHistoryPair', '_pairAdvancedAndIntakeRowsByOrder', '_pairAdvancedAndIntakeRowsByOrderUntracked',
  'handleIntakeHistoryAdd', '_handleIntakeHistoryAddUntracked', 'handleIntakeHistoryRowRemove', 'handleAdvancedMeasurementRowRemove', 'vildaBeginGrowthHistoryRestore',
  'vildaReadGrowthHistoryOwner', 'vildaCommitGrowthHistoryRestore', 'vildaBindRestoredMeasurementPairs', 'vildaManualGrowthHistoryRow', 'vildaSameGrowthHistoryMeasurement',
  'vildaGrowthRowMeasurement', 'vildaEmptyGrowthHistoryRow', 'vildaNoteEmptyGrowthHistoryRows', 'vildaPairFirstGrowthHistoryEntry', 'vildaAddGrowthMeasurementToIntake', 'vildaWithdrawMeasurementFromIntake', 'vildaJoinIntakeCopyToGrowth'];

/** Pacjent 13 lat 0 mies., 158 cm, 46 kg. `wzrastanie`: wcześniejsze pomiary, `polaczone`: tabela spożycia już wypełniona.
 * `zapisane`: pomiary wizyty osoby dorosłej, których formularz nie pokazuje.
 * `wizyta`: zapisana wizyta otwarta ponownie z tymi wierszami „Spożycia” ([wartości, uid]). Bez niej: nowy pacjent. */
function formularz({ wzrastanie = [], polaczone = false, wizyta = null, pro = true, wiek = [13, 158, 46], zapisane = null } = {}) {
  const document = atrapaDokumentu(), dodaj = (tag, id) => { const el = document.createElement(tag); el.id = id; el.style = {}; return document.body.appendChild(el); };
  Object.assign(document, { querySelector: () => null, querySelectorAll: selektor => document.documentElement.querySelectorAll(selektor) });
  for (const [id, value] of Object.entries({ age: String(wiek[0]), ageMonths: '0', height: String(wiek[1]), weight: String(wiek[2]) })) dodaj('input', id).value = value;
  const pal = dodaj('select', 'intakePal');
  Object.assign(pal, { value: '1.6', options: [{ value: '1.6', text: '1,6' }, { value: '1.8', text: '1,8' }], dispatchEvent: vi.fn() });
  const tabele = { wzrastanie: dodaj('div', 'advMeasurements'), spozycie: dodaj('div', 'intakeMeasurements') };
  let adapter = null, uid = 0;
  const win = { document, WeakMap, Event: class { constructor(type) { this.type = type; } }, VildaHomeTools: { register: (_id, wpis) => { adapter = wpis; } },
    VildaAnorexiaRisk: { previewRiskAdjustment() {} }, VildaEstimatedIntakeInputModel: {}, VildaEstimatedIntakeUI: {}, VildaEstimatedIntakeDomMount: {},
    VildaEstimatedIntakeRuntime: {}, VildaEstimatedIntake: {}, VildaGrowthMode: { pro: () => pro },
    VildaDataImportExport: { scheduleMainSessionSave: vi.fn(), visitGrowthRows: () => zapisane, newMeasurementUid: () => `fikcyjny-${++uid}` },
    getUserBasics: () => ({ ageYears: wiek[0], ageMonths: wiek[0] * 12, height: wiek[1], weight: wiek[2] }), vildaPersistScheduleSave: vi.fn(), calcEstimatedIntake: vi.fn(), update: vi.fn(), calculateGrowthAdvanced: vi.fn(),
    debouncedIntakeCalc: vi.fn(), updateIntakeRemoveButtons() {}, _lockIntakeFirstRow() {}, _refreshAdvIntakeRowUi() {},
    _syncAdvancedGrowthMeasurementsFromDom() {}, _notifyAdvIntakeHistoryMutated() {} };
  win.window = win; win.globalThis = win;
  function wiersz(tabela, wartosci = ['', '', '', ''], biezacy = false) {
    const row = document.createElement('div');
    row.dataset = biezacy ? { locked: 'true' } : {};
    row.className = tabela === 'spozycie' ? 'measure-row-intake' : 'measure-row';
    POLA[tabela].forEach((klasa, i) => {
      const input = row.appendChild(document.createElement('input'));
      Object.assign(input, { className: klasa, value: wartosci[i], dispatchEvent: zdarzenie => input.dispatch(zdarzenie.type) });
    });
    return tabele[tabela].appendChild(row);
  }
  const context = vm.createContext(win);
  vm.runInContext('let vildaGrowthHistoryRestoreState=null,__advIntakePairSeq=0;', context);
  vm.runInContext(zrodlo('vilda_advanced_growth.js'), context, { filename: 'vilda_advanced_growth.js' });
  for (const nazwa of FUNKCJE) vm.runInContext(funkcjaZ(appSrc, nazwa), context, { filename: `app.js:${nazwa}` });
  // Moduł wystawia też funkcję, która rysuje wiersz z HTML. Atrapa dokumentu ma własną.
  Object.assign(win, { intakeAddRow: (dane, opcje) => {
    const row = wiersz('spozycie', dane && [Math.floor(dane.ageMonths / 12), dane.ageMonths % 12, dane.height ?? '', dane.weight ?? ''].map(String), opcje?.current === true);
    for (const [pole, wartosc] of Object.entries({ measurementUid: dane?.uid, measurementDate: dane?.dateISO, ghId: dane?.ghId, ghSync: dane?.ghSync && 'true' })) if (wartosc) row.dataset[pole] = wartosc;
    if (dane?.ghId) row.setAttribute('data-gh-id', dane.ghId);
    return row;
  }, addAdvMeasurementRow: () => wiersz('wzrastanie') });
  // Tak samo jak na stronie: wpis w „Spożyciu” od razu trafia do pary we „Wzrastaniu”.
  // Pierwszy wpis w pustym wierszu wczytanej wizyty najpierw szuka pary (app.js, nasłuch „capture”).
  tabele.spozycie.addEventListener('input', zdarzenie => win.vildaPairFirstGrowthHistoryEntry({ type: 'input', isTrusted: false,
    target: { closest: () => zdarzenie.target.parentNode } }));
  tabele.spozycie.addEventListener('input', zdarzenie => win._syncIntakeRowToAdv(zdarzenie.target.parentNode));
  win.vildaHandleIntakeHistoryAdd = win.handleIntakeHistoryAdd;
  win.vildaHandleIntakeHistoryRowRemove = win.handleIntakeHistoryRowRemove;
  win.vildaHandleAdvancedMeasurementRowRemove = win.handleAdvancedMeasurementRowRemove;
  vm.runInContext(zrodlo('vilda_home_tools_intake.js'), context, { filename: 'vilda_home_tools_intake.js' });
  for (const wartosci of wzrastanie) {
    const row = wiersz('wzrastanie', wartosci);
    if (wartosci.some(Boolean) && wartosci[4] !== 'bez uid') row.dataset.measurementUid = `wzrastanie-${wartosci.join('-')}`;
  }
  if (wizyta) {
    Object.assign(win, { vildaCancelIntakeRestoreCalculation() {}, vildaReadIntakeUserResetBasis: () => ({ values: [] }), vildaSameIntakeUserResetBasis: () => true });
    wiersz('spozycie', [wiek[0], 0, wiek[1], wiek[2]].map(String), true);
    for (const [wartosci, id] of wizyta) { const row = wiersz('spozycie', wartosci); if (id) row.dataset.measurementUid = id; }
    win.vildaCommitGrowthHistoryRestore(win.vildaBeginGrowthHistoryRestore({ advanced: true, intake: true }));
  }
  if (polaczone) win._pairAdvancedAndIntakeRowsByOrder();

  const stan = tabela => tabele[tabela].children.filter(row => row.dataset.locked !== 'true')
    .map(row => ({ wartosci: POLA[tabela].map(klasa => row.querySelector('.' + klasa).value).join('/'), uid: row.dataset.measurementUid, para: row.dataset.advIntakeSyncId }))
    .filter(row => row.wartosci !== '///').sort((a, b) => parseInt(a.wartosci) - parseInt(b.wartosci));
  return { win, pal, stan, polaczone: () => adapter.read().rows.filter(row => row.linked).map(row => Object.values(row.values).join('/')), wiersze: tabela => tabele[tabela].children.filter(row => row.dataset.locked !== 'true').length, odczyt: () => adapter.read().rows, tylkoWzrastanie: () => adapter.read().rows.filter(row => row.source && !row.included).map(row => Object.values(row.values).join('/')), czeka: () => adapter.pending(adapter.read()), status: () => adapter.status(adapter.read()),
    widoczne: () => adapter.read().rows.filter(row => !row.locked && (!row.source || row.included)).map(row => Object.values(row.values).join('/')),
    /** „Zastosuj dane”: zmiana dostaje wiersze pokazane w oknie i oddaje wiersze po edycji. */
    zastosuj(zmien, wybranyPal) {
      const draft = structuredClone(adapter.read());
      draft.rows = zmien(draft.rows); if (wybranyPal) draft.pal = wybranyPal;
      expect(adapter.validate(draft)).toBe(true);
      return adapter.apply(draft, () => true);
    },
    wynik() {
      const spozycie = stan('spozycie'), wzr = stan('wzrastanie');
      expect(wzr, 'obie tabele mają te same pomiary, identyfikatory i pary').toEqual(spozycie);
      expect(new Set(spozycie.map(row => row.uid)).size).toBe(spozycie.length);
      return spozycie.map(row => row.wartosci);
    } };
}
const nowy = (...pomiary) => rows => [...rows, ...pomiary.map(([ageYears, ageMonths, height, weight]) =>
  ({ id: null, locked: false, gh: false, ghId: null, syncId: null, values: { ageYears, ageMonths, height, weight } }))];
const L8 = ['8', '0', '129', '27'], L9 = ['9', '0', '135', '30'], L10 = ['10', '0', '141', '33'], L11 = ['11', '0', '147', '36'], L12 = ['12', '0', '153', '40'];
const tekst = (...pomiary) => pomiary.map(p => p.join('/'));

describe('P-SPOZYCIE-OKNO: pomiary dodane w oknie „Szacowane spożycie energii”', () => {
  it.each([
    ['bez wcześniejszych pomiarów', [], [L11], [L11]],
    ['z jednym wcześniejszym, który jest tylko we „Wzrastaniu”', [L10], [L11], [L10, L11]],
    ['z późniejszym od dodanego', [L12], [L11], [L11, L12]],
    ['trzy naraz', [], [L11, L10, L12], [L10, L11, L12]],
    ['jeden wcześniejszy i dwa dodane', [L10], [L11, L12], [L10, L11, L12]],
  ])('u nowego pacjenta zostają: %s', (_opis, wzrastanie, dodane, oczekiwane) => {
    const test = formularz({ wzrastanie });
    expect(test.widoczne()).toEqual(tekst(...wzrastanie));
    expect(test.zastosuj(nowy(...dodane))).toBe(true);
    expect(test.wynik()).toEqual(tekst(...oczekiwane));
    expect(test.win.calcEstimatedIntake).toHaveBeenCalledOnce();
    expect(test.win.VildaDataImportExport.scheduleMainSessionSave).toHaveBeenCalledOnce();
    expect(test.pal.dispatchEvent, 'PAL, którego lekarz nie zmienił, zostaje domyślny').not.toHaveBeenCalled();
    expect(test.win.__vildaIntakePalTouched).toBeUndefined();
  });

  it('zostają wszystkie także wtedy, gdy tabela ma już dwa pomiary', () => {
    const test = formularz({ wzrastanie: [L10, L12], polaczone: true });
    expect(test.zastosuj(nowy(L11, L9, L8))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L8, L9, L10, L11, L12));
  });

  it('nie giną przy poprawce, usunięciu i zmianie PAL w tym samym zatwierdzeniu', () => {
    const test = formularz({ wzrastanie: [L10, L12], polaczone: true });
    expect(test.zastosuj(rows => nowy(L11, L9)(rows.filter(row => row.values.ageYears !== '10')
      .map(row => row.values.ageYears === '12' ? { ...row, values: { ...row.values, weight: '41' } } : row)), '1.8')).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L11, ['12', '0', '153', '41']));
    expect(test.pal.value).toBe('1.8');
    expect(test.pal.dispatchEvent.mock.calls.map(([zdarzenie]) => zdarzenie.type)).toEqual(['change']);
    expect(test.win).toMatchObject({ __vildaIntakePalTouched: true, __vildaIntakePalDefault: null });
  });

  /** Kopia bieżącej wizyty bez identyfikatora, jak w dawnych zapisach. `kosc`: ma wiek kostny we „Wzrastaniu”. */
  const BIEZACY = ['13', '0', '158', '46'];
  function dawnaKopia({ kosc = false, wzrastanie = [L12, L10] } = {}) {
    const test = formularz({ wzrastanie, polaczone: true });
    for (const [id, tabela, i] of [['advMeasurements', 'wzrastanie', 0], ['intakeMeasurements', 'spozycie', 1]]) {
      const row = test.win.document.getElementById(id).children[i];
      delete row.dataset.measurementUid;
      POLA[tabela].forEach((klasa, pole) => { row.querySelector('.' + klasa).value = BIEZACY[pole]; });
    }
    if (kosc) {
      const pole = test.win.document.createElement('input');
      Object.assign(pole, { className: 'adv-bone-age', value: '12.5' });
      test.win.document.getElementById('advMeasurements').children[0].appendChild(pole);
    }
    return test;
  }
  const bez = (...lata) => rows => rows.filter(row => row.locked || !lata.includes(row.values.ageYears));
  const zastosowano = test => [test.pal.value, test.win.calcEstimatedIntake, test.win.update, test.win.vildaPersistScheduleSave,
    test.win.VildaDataImportExport.scheduleMainSessionSave].map(x => typeof x === 'string' ? x : x.mock.calls.length);

  it('usuwany pomiar, który łączenie tabel zdążyło zdjąć samo, nie przerywa reszty zmian', () => {
    const test = dawnaKopia();
    expect(test.widoczne()).toEqual(tekst(BIEZACY, L10));
    expect(test.zastosuj(rows => nowy(L11)(bez('13')(rows)))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, L11));
  });

  it('usunięte razem: kopia bieżącego pomiaru z wiekiem kostnym i wszystkie inne pomiary nie wracają', () => {
    const test = dawnaKopia({ kosc: true });
    expect(test.zastosuj(rows => rows.filter(row => row.locked))).toBe(true);
    expect(test.wynik()).toEqual([]);
  });

  it.each(['46', '46.0'])('usuwana kopia bieżącego pomiaru z wiekiem kostnym nie wraca, a reszta zmian jest zastosowana (masa %s)', masa => {
    const test = dawnaKopia({ kosc: true, wzrastanie: [L12, L9, L10] });
    test.win.document.getElementById('intakeMeasurements').children[1].querySelector('.intake-wt').value = masa;
    expect(test.zastosuj(rows => nowy(L11)(bez('13', '9')(rows)), '1.8')).toBe(true);
    expect(zastosowano(test)).toEqual(['1.8', 1, 1, 1, 1]);
    expect(test.wynik()).toEqual(tekst(L10, L11));
  });

  it('usuwana kopia nie wraca także wtedy, gdy w tabeli był pusty wiersz', () => {
    const test = dawnaKopia({ kosc: true });
    test.win.vildaHandleIntakeHistoryAdd();
    expect(test.widoczne()).toContain('///');
    expect(test.zastosuj(rows => nowy(L9)(bez('13')(rows)))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L10));
  });

  it('kopia bieżącego pomiaru usunięta obok takiego samego pomiaru z identyfikatorem to nie jest pomiar odtworzony', () => {
    const test = dawnaKopia({ wzrastanie: [L12, BIEZACY] });
    let usunieta = false;
    expect(test.zastosuj(rows => nowy(L11)(rows.filter(row => row.locked || row.uid || (usunieta = true, false))))).toBe(true);
    expect(usunieta).toBe(true);
    expect(test.wynik()).toEqual(tekst(L11, BIEZACY));
  });

  it('kopia bieżącego pomiaru usunięta i wpisana od nowa zostaje jednym pomiarem z identyfikatorem, bez komunikatu', () => {
    const test = dawnaKopia();
    expect(test.zastosuj(rows => nowy(BIEZACY)(bez('13')(rows)))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, BIEZACY));
  });

  it('usunięcie pustego wiersza, gdy zostaje drugi pusty, nie daje komunikatu', () => {
    const test = formularz({ wzrastanie: [L10] });
    expect(test.zastosuj(nowy(L10, L9))).toBe(true);
    test.win.intakeAddRow(); test.win.intakeAddRow();
    expect(test.widoczne().filter(row => row === '///').length).toBeGreaterThan(1);
    let puste = 0;
    expect(test.zastosuj(rows => nowy(L11)(rows.filter(row => row.locked || row.values.ageYears || puste++ > 0)), '1.8')).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L10, L11));
    expect(test.pal.value).toBe('1.8');
  });

  it.each([['po pomiarze', false], ['przed pomiarem', true]])('usunięcie jedynego pomiaru i pustego wiersza %s nie daje komunikatu, choć tabela zostawia pusty wiersz', (_opis, najpierwPusty) => {
    const test = formularz({ wzrastanie: [L10], polaczone: true }), pusty = test.win.intakeAddRow();
    if (najpierwPusty) pusty.parentNode.insertBefore(pusty, pusty.parentNode.children[1]);
    expect(test.widoczne()).toEqual(najpierwPusty ? ['///', L10.join('/')] : [L10.join('/'), '///']);
    expect(test.zastosuj(rows => rows.filter(row => row.locked), '1.8')).toBe(true);
    expect(test.widoczne()).toEqual(['///']);
    expect(zastosowano(test)).toEqual(['1.8', 1, 1, 1, 1]);
  });

  it.each([['z dodanym pomiarem', [L11]], ['bez dodanego', []]])('usunięcie pustego wiersza nie usuwa pomiaru z „Wzrastania”: %s', (_opis, dodane) => {
    const test = formularz({ wzrastanie: [L10] });
    test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow(); test.win.intakeAddRow();
    expect(test.widoczne()).toEqual(['///', '///', L10.join('/')]);
    let puste = 0;
    expect(test.zastosuj(rows => nowy(...dodane)(rows.filter(row => row.locked || row.values.ageYears || puste++ > 0)), '1.8')).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, ...dodane));
    expect(test.pal.value).toBe('1.8');
  });

  const wPuste = (...pomiary) => rows => rows.map(row => row.locked || row.values.ageYears || !pomiary.length ? row
    : { ...row, values: nowy(pomiary.shift())([])[0].values });
  it('wartości wpisane w puste wiersze nie nadpisują pomiarów z „Wzrastania”', () => {
    const test = formularz({ wzrastanie: [L10, L12] });
    test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow(); test.win.intakeAddRow();
    expect(test.widoczne()).toEqual(['///', '///', ...tekst(L10, L12)]);
    expect(test.zastosuj(wPuste(L11, L9))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L10, L11, L12));
  });

  it('pomiar wpisany w pusty wiersz w miejsce usuniętego o tych samych wartościach nie jest powodem do komunikatu', () => {
    const test = formularz({ wzrastanie: [L10, L12], polaczone: true });
    test.win.vildaHandleIntakeHistoryAdd();
    expect(test.widoczne()).toEqual([...tekst(L10, L12), '///']);
    expect(test.zastosuj(rows => wPuste(L10)(bez('10')(rows)))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, L12));
  });

  it('wartości wpisane w kilka pustych wierszy zostają, choć łączenie tabel usuwa zbędne puste wiersze', () => {
    const test = formularz({ wzrastanie: [L10], polaczone: true });
    for (let i = 0; i < 3; i += 1) test.win.vildaHandleIntakeHistoryAdd();
    const puste = test.widoczne().filter(row => row === '///').length;
    expect(puste).toBeGreaterThan(1);
    expect(test.zastosuj(wPuste(L11, L9))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L10, L11));
  });

  it('ten sam pomiar zostaje jeden także wtedy, gdy łączenie tabel wpisało go w pusty wiersz, a jego masa jest nowa', () => {
    for (const wzrastanie of [L10, ['10', '0', '141', '']]) {
      const test = formularz({ wzrastanie: [wzrastanie] });
      test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow();
      expect(test.widoczne()).toEqual(['///', wzrastanie.join('/')]);
      expect(test.zastosuj(nowy(L10))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10));
    }
  });

  it('sam wzrost z „Wzrastania” w wieku usuwanego pomiaru to inny pomiar, więc nie daje komunikatu', () => {
    const test = formularz({ wzrastanie: [L10], polaczone: true }), wzrost = ['10', '0', '141', ''];
    const row = test.win.addAdvMeasurementRow();
    row.dataset.measurementUid = 'wzrastanie-sam-wzrost';
    POLA.wzrastanie.forEach((klasa, i) => { row.querySelector('.' + klasa).value = wzrost[i]; });
    expect(test.widoczne()).toEqual(tekst(L10, wzrost));
    expect(test.zastosuj(rows => nowy(L11)(rows.filter(r => r.values.weight !== '33')))).toBe(true);
    expect(test.wynik()).toEqual(tekst(wzrost, L11));
  });

  it('ten sam pomiar, który jest już we „Wzrastaniu”, wpisany drugi raz zostaje jeden', () => {
    const test = formularz({ wzrastanie: [L10] });
    expect(test.zastosuj(nowy(L10, L11))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, L11));
  });

  it('wpisany pomiar bieżącej wizyty, której okno jeszcze nie pokazuje, nie staje się drugim pomiarem', () => {
    const test = formularz();
    expect(test.zastosuj(nowy(['13', '0', '158', '46'], L11))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L11));
  });

  it('masa dopisana do samego wzrostu z „Wzrastania” uzupełnia ten pomiar', () => {
    const test = formularz({ wzrastanie: [['10', '0', '141', '']] });
    expect(test.zastosuj(nowy(L10))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10));
  });

  it('z samego wzrostu i pełnego pomiaru w tym samym wieku wpisany pomiar jest tym pełnym', () => {
    const test = formularz({ wzrastanie: [['10', '0', '141', ''], L10] });
    expect(test.zastosuj(nowy(L10))).toBe(true);
    expect(test.wynik()).toEqual(tekst(['10', '0', '141', ''], L10));
  });

  it.each([
    ['wzrost i masa', ['10', '0', '142', '34']],
    ['sam wzrost', ['10', '0', '142', '33']],
    ['sama masa', ['10', '0', '141', '34']],
    ['sam miesiąc', ['10', '1', '141', '33']],
  ])('inne wartości nie nadpisują pomiaru z „Wzrastania”: %s', (_opis, inny) => {
    const test = formularz({ wzrastanie: [L10] });
    expect(test.zastosuj(nowy(inny))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, inny));
  });

  it('punkt leczenia GH z tymi samymi wartościami zostaje bez zmian, a pomiar jest osobno', () => {
    const test = formularz({ wzrastanie: [L10] }), [punkt] = test.win.document.getElementById('advMeasurements').children;
    punkt.setAttribute('data-gh-id', 'gh-fikcyjny');
    delete punkt.dataset.measurementUid;
    expect(test.zastosuj(nowy(L10))).toBe(true);
    const wiersze = test.win.document.getElementById('intakeMeasurements').children
      .filter(row => row.dataset.locked !== 'true' && row.querySelector('.intake-wt').value === '33');
    expect(wiersze.map(row => [row.getAttribute('data-gh-id'), !!row.dataset.measurementUid])).toEqual([['gh-fikcyjny', false], [null, true]]);
  });

  it('nie wpisuje niczego do wiersza, który ma już dane', () => {
    const test = formularz({ wzrastanie: [L10] }), dodaj = test.win.vildaHandleIntakeHistoryAdd;
    // Pusty wiersz znika, zanim okno go znajdzie: ostatni nowy wiersz to już cudzy pomiar.
    test.win.vildaHandleIntakeHistoryAdd = () => { const wynik = dodaj(); test.win.document.getElementById('intakeMeasurements').children.at(-1).remove(); return wynik; };
    expect(test.zastosuj(nowy(L11))).toBe(false);
    expect(test.win.document.getElementById('intakeMeasurements').children.map(row => row.querySelector('.intake-wt').value)).toEqual(['46', '33']);
  });

  it('dwa takie same wiersze wpisane w oknie zostają dwa, bo oba były widoczne', () => {
    const test = formularz();
    expect(test.zastosuj(nowy(L11, L11))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L11, L11));
  });

  // Zapisana wizyta z dwiema historiami: aplikacja nie łączy jej wierszy po kolejności, a okno ma jeden pusty wiersz.
  describe('wpis w pustym wierszu ponownie otwartej wizyty', () => {
    const PUSTY = ['', '', '', ''], pusta = [PUSTY], uidL10 = `wzrastanie-${L10.join('-')}`;
    const wartosci = (test, tabela) => test.stan(tabela).map(row => row.wartosci);

    it.each([['PRO', true], ['Free', false]])('bez wcześniejszych pomiarów: jeden pomiar w obu tabelach, z jednym identyfikatorem, bez pustego wiersza (%s)', (_opis, pro) => {
      const test = formularz({ wzrastanie: [PUSTY], wizyta: [pusta], pro });
      expect(test.widoczne()).toEqual(['///']);
      expect(test.zastosuj(wPuste(L10))).toBe(true);
      expect(test.widoczne()).toEqual(tekst(L10));
      expect(test.wiersze('wzrastanie')).toBe(1);
      const [spozycie] = test.stan('spozycie'), [wzr] = test.stan('wzrastanie');
      expect(wzr).toEqual(spozycie);
      expect(!!spozycie.uid).toBe(pro);
      // Późniejsza poprawka obejmuje obie tabele.
      expect(test.zastosuj(rows => rows.map(row => row.locked ? row : { ...row, values: { ...row.values, weight: '34' } }))).toBe(true);
      for (const tabela of ['spozycie', 'wzrastanie']) expect(wartosci(test, tabela)).toEqual(tekst(['10', '0', '141', '34']));
    });

    it.each([['bez identyfikatora', [...L10, 'bez uid'], L10], ['z identyfikatorem', L10, L10], ['bez masy', ['10', '0', '141', ''], L10]])(
      'ten sam pomiar, który jest tylko we „Wzrastaniu” (%s), nie podwaja się', (_opis, zapisany, zostaje) => {
        const test = formularz({ wzrastanie: [zapisany], wizyta: [pusta] });
        expect(test.zastosuj(wPuste(L10))).toBe(true);
        expect(test.widoczne()).toEqual(tekst(L10));
        expect(wartosci(test, 'wzrastanie')).toEqual(tekst(zostaje));
        expect(test.wiersze('wzrastanie')).toBe(1);
        // Późniejsza poprawka obejmuje obie tabele.
        expect(test.zastosuj(rows => rows.map(row => row.locked ? row : { ...row, values: { ...row.values, weight: '34' } }))).toBe(true);
        expect(test.wynik()).toEqual(tekst(['10', '0', '141', '34']));
      });

    it('inne wartości w tym samym miesiącu wieku to osobny pomiar: zostają oba, bez pustego wiersza', () => {
      const inny = ['10', '0', '142', '34'], test = formularz({ wzrastanie: [L10], wizyta: [pusta] });
      expect(test.zastosuj(wPuste(inny))).toBe(true);
      expect(test.widoczne()).toEqual(tekst(inny));
      expect(wartosci(test, 'wzrastanie')).toEqual(tekst(L10, inny));
    });

    it('dwa takie same wpisy naraz: jeden to pomiar z „Wzrastania”, drugi jest osobny', () => {
      const test = formularz({ wzrastanie: [L10], wizyta: [pusta] });
      expect(test.zastosuj(rows => nowy(L10)(wPuste(L10)(rows)))).toBe(true);
      for (const tabela of ['spozycie', 'wzrastanie']) expect(wartosci(test, tabela)).toEqual(tekst(L10, L10));
    });

    it('wpis w pustym wierszu i dodany pomiar w tym samym miesiącu wieku: oba w obu tabelach', () => {
      const inny = ['10', '0', '142', '34'], test = formularz({ wzrastanie: [PUSTY], wizyta: [pusta] });
      expect(test.zastosuj(rows => nowy(inny, L11)(wPuste(L10)(rows)))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10, inny, L11));
      expect(test.widoczne()).toEqual(tekst(L10, inny, L11));
    });

    it.each([['te same wartości', L10], ['inne wartości', ['10', '0', '142', '34']]])('usunięcie pomiaru i wpis w tym samym wieku (%s): zostaje wpisany, w obu tabelach', (_opis, wpis) => {
      const test = formularz({ wzrastanie: [L10], wizyta: [[L10, uidL10], pusta] });
      expect(test.zastosuj(rows => wPuste(wpis)(bez('10')(rows)))).toBe(true);
      expect(test.wynik()).toEqual(tekst(wpis));
      expect(test.widoczne()).toEqual(tekst(wpis));
    });

    it('wpis w pustym wierszu czeka na poprawki innych wierszy, choć stoi przed nimi', () => {
      const test = formularz({ wzrastanie: [L10], wizyta: [pusta, [L10, uidL10]] });
      expect(test.zastosuj(rows => rows.map(row => row.locked ? row
        : { ...row, values: nowy(row.values.ageYears ? L11 : L10)([])[0].values }))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10, L11));
      expect(test.widoczne()).toEqual(tekst(L10, L11));
    });
  });

  // P-SPOZYCIE-WZRASTANIE: pomiary, które ma tylko „Wzrastanie”, są w oknie od razu.
  describe('pomiar tylko we „Wzrastaniu”', () => {
    const PUSTY = ['', '', '', ''], uid = p => `wzrastanie-${p.join('-')}`;
    const dodaj = (...lata) => rows => rows.map(row => row.source && lata.includes(row.values.ageYears) ? { ...row, included: true } : row);
    const zmien = (lata, zmiana) => rows => rows.map(row => row.values.ageYears === lata ? { ...row, values: { ...row.values, ...zmiana } } : row);
    const poprawka = test => {
      expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
      expect(test.wynik().filter(w => w.startsWith('10/'))).toEqual(['10/0/141/34']);
    };

    it('nowy pacjent: liczy się od razu, „Zastosuj dane” działa bez innej zmiany, a bieżąca wizyta jest w oknie', () => {
      const test = formularz({ wzrastanie: [L10] });
      expect(test.widoczne()).toEqual(tekst(L10));
      expect(test.czeka()).toBe(true);
      expect(test.status()).toBe('Historia · 1 tylko we „Wzrastaniu”');
      expect(test.zastosuj(rows => (expect(rows.map(row => row.locked)).toEqual([true, false]), rows))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10));
      expect(test.czeka()).toBe(false);
      expect(test.status()).toBe('Historia · 1 wcześniejszy pomiar');
    });

    it('nowy pacjent: poprawka i usunięcie w oknie obejmują obie tabele', () => {
      const test = formularz({ wzrastanie: [L10, L11, L12] });
      expect(test.zastosuj(rows => zmien('12', { weight: '41' })(bez('11')(rows)))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10, ['12', '0', '153', '41']));
    });

    it('ponownie otwarta wizyta: bez decyzji lekarza pomiar nie wchodzi do obliczenia, a zmiana PAL go nie dodaje', () => {
      const test = formularz({ wzrastanie: [L10, L12], wizyta: [[L12, uid(L12)]] });
      expect([test.widoczne(), test.tylkoWzrastanie(), test.czeka()]).toEqual([tekst(L12), tekst(L10), false]);
      expect(test.status()).toBe('Historia · 1 wcześniejszy pomiar · 1 tylko we „Wzrastaniu”');
      expect(test.zastosuj(rows => rows, '1.8')).toBe(true);
      expect([test.widoczne(), test.tylkoWzrastanie()]).toEqual([tekst(L12), tekst(L10)]);
    });

    it.each([['z identyfikatorem', L10], ['bez identyfikatora', [...L10, 'bez uid']]])('dodany jednym kliknięciem jest w obu tabelach raz, a poprawka i usunięcie obejmują obie (%s)', (_opis, zapisany) => {
      const test = formularz({ wzrastanie: [zapisany, L12], wizyta: [[L12, uid(L12)], [PUSTY]] });
      expect(test.zastosuj(dodaj('10'))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10, L12));
      expect([test.widoczne().sort(), test.tylkoWzrastanie()]).toEqual([tekst(L10, L12), []]);
      poprawka(test);
      expect(test.zastosuj(bez('10'))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L12));
    });

    it('ten sam pomiar wpisany przyciskiem „Dodaj pomiar” nie podwaja się i łączy się z tym z „Wzrastania”', () => {
      const test = formularz({ wzrastanie: [L10], wizyta: [[PUSTY]] });
      expect(test.zastosuj(nowy(L10))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10));
      poprawka(test);
    });

    it('sam wzrost wchodzi dopiero z masą, a masa uzupełnia też „Wzrastanie”', () => {
      const wzrost = ['10', '0', '141', ''], test = formularz({ wzrastanie: [wzrost], wizyta: [[PUSTY]] });
      expect(test.tylkoWzrastanie()).toEqual(tekst(wzrost));
      expect(() => test.zastosuj(dodaj('10'))).toThrow();
      expect(test.zastosuj(rows => zmien('10', { weight: '33' })(dodaj('10')(rows)))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10));
    });

    it('dawna kopia bez identyfikatora i kopia z samym wzrostem to ten sam pomiar, więc okno nie pokazuje go drugi raz', () => {
      const test = formularz({ wzrastanie: [L10, ['11', '0', '147', '']], wizyta: [[L10], [L11]] });
      expect(test.tylkoWzrastanie()).toEqual([]);
      const dwa = formularz({ wzrastanie: [L10, [...L10, 'bez uid']], wizyta: [[L10]] });
      expect(dwa.tylkoWzrastanie()).toEqual(tekst(L10));
    });

    it('punkt leczenia GH: dodany jako kopia punktu, bez zmiany wartości; ten sam pomiar i punkt nie są pokazane dwa razy', () => {
      const test = formularz({ wzrastanie: [L10, L12], wizyta: [[L12, uid(L12)]] }), [punkt, wiersz] = test.win.document.getElementById('advMeasurements').children;
      delete punkt.dataset.measurementUid;
      for (const row of [punkt, wiersz]) Object.assign(row.dataset, row === punkt ? { ghId: 'gh-fikcyjny', ghSync: 'true' } : {});
      punkt.setAttribute('data-gh-id', 'gh-fikcyjny');
      expect(test.tylkoWzrastanie()).toEqual(tekst(L10));
      expect(() => test.zastosuj(rows => zmien('10', { weight: '34' })(dodaj('10')(rows)))).toThrow();
      expect(test.zastosuj(dodaj('10'))).toBe(true);
      const kopie = test.win.document.getElementById('intakeMeasurements').children.filter(row => row.dataset.ghId === 'gh-fikcyjny');
      expect(kopie).toHaveLength(1);
      expect(kopie[0].dataset.measurementUid).toBeUndefined();
      expect([test.widoczne().sort(), test.tylkoWzrastanie()]).toEqual([tekst(L10, L12), []]);
      expect(test.win.document.getElementById('advMeasurements').children).toHaveLength(2);
    });

    it('osoba dorosła: pomiar zapisanej wizyty, którego formularz nie pokazuje, dostaje kopię z tym samym identyfikatorem', () => {
      const P39 = ['39', '6', '170', '70'], zapisane = [{ ageMonths: 474, height: 170, weight: 70, uid: 'fikcyjny-dorosly' }];
      for (const zmiana of [rows => rows.map(row => row.source ? { ...row, included: true } : row), nowy(P39)]) {
        const test = formularz({ wzrastanie: [PUSTY], wizyta: [[PUSTY]], wiek: [40, 170, 58], zapisane });
        expect(test.tylkoWzrastanie()).toEqual(tekst(P39));
        expect(test.zastosuj(zmiana)).toBe(true);
        expect(test.stan('spozycie')).toMatchObject([{ wartosci: P39.join('/'), uid: 'fikcyjny-dorosly' }]);
        expect(test.stan('wzrastanie'), 'zapisany pomiar zostaje w module zapisu, bez drugiego wiersza').toEqual([]);
        expect(test.tylkoWzrastanie()).toEqual([]);
      }
    });

    it('nowy pacjent: poprawka pomiaru bez identyfikatora obejmuje obie tabele i nadaje jeden identyfikator', () => {
      const test = formularz({ wzrastanie: [[...L10, 'bez uid']] });
      expect(test.zastosuj(rows => rows)).toBe(true);
      expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
      expect(test.wynik()).toEqual(tekst(['10', '0', '141', '34']));
    });

    it('wpis równy pokazanemu pomiarowi łączy się z nim, a drugi taki wpis jest osobnym pomiarem', () => {
      const test = formularz({ wzrastanie: [L10, L11], wizyta: [[PUSTY]] });
      expect(test.zastosuj(nowy(L10, L10))).toBe(true);
      expect(test.widoczne()).toEqual(tekst(L10, L10));
      expect(test.tylkoWzrastanie()).toEqual(tekst(L11));
    });

    it('oznacza pomiar, którego poprawka i usunięcie obejmą też „Wzrastanie”, także po dodaniu z ramki', () => {
      const test = formularz({ wzrastanie: [L10, L11], wizyta: [[L10, `wzrastanie-${L10.join('-')}`], [L12]] });
      expect(test.polaczone(), 'wiersz bez pary (12 lat) nie obiecuje zmiany obu miejsc').toEqual(tekst(L10));
      expect(test.zastosuj(rows => rows.map(row => row.source ? { ...row, included: true } : row))).toBe(true);
      expect(test.polaczone()).toEqual(tekst(L10, L11));
      expect(test.zastosuj(rows => rows.filter(row => row.values.ageYears !== '11'))).toBe(true);
      expect(test.stan('wzrastanie').map(row => row.wartosci)).toEqual(tekst(L10));
    });

    // Decyzja 3B właściciela (28.12.2026): „Usuń z obliczenia” zostawia pomiar we „Wzrastaniu”.
    describe('„Usuń z obliczenia”', () => {
      const wycofaj = (...lata) => rows => rows.map(row => lata.includes(row.values.ageYears) ? { ...row, withdrawn: true } : row);
      const moznaWycofac = test => test.odczyt().filter(row => row.kept).map(row => Object.values(row.values).join('/'));
      const wartosci = (test, tabela) => test.stan(tabela).map(row => row.wartosci);

      it('pomiar połączony znika tylko ze „Spożycia”, wraca do ramki i nie zostawia śladu po parze', () => {
        const test = formularz({ wzrastanie: [L10, L12], wizyta: [[L10, uid(L10)], [L12, uid(L12)]] });
        const wiersz = test.win.document.getElementById('advMeasurements').children[0];
        wiersz.dataset.measurementDate = '2020-02-03';
        test.win.document.getElementById('intakeMeasurements').children[1].dataset.measurementDate = '2020-02-03';
        expect(moznaWycofac(test)).toEqual(tekst(L10, L12));
        expect(test.zastosuj(wycofaj('10'))).toBe(true);
        expect([test.widoczne(), test.tylkoWzrastanie()]).toEqual([tekst(L12), tekst(L10)]);
        expect(test.win.document.getElementById('advMeasurements').children[0]).toBe(wiersz);
        expect({ ...wiersz.dataset }).toEqual({ measurementUid: uid(L10), measurementDate: '2020-02-03' });
        expect(test.win.vildaCurrentGrowthHistoryRestore().createdPairs.map(para => para.uid)).toEqual([uid(L12)]);
        expect(test.win.calcEstimatedIntake).toHaveBeenCalledOnce();
        // Zmiana PAL niczego nie przywraca, a kliknięcie w ramce znowu łączy oba miejsca.
        expect(test.zastosuj(rows => rows, '1.8')).toBe(true);
        expect(test.tylkoWzrastanie()).toEqual(tekst(L10));
        expect(test.zastosuj(dodaj('10'))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L10, L12));
        poprawka(test);
      });

      it('jedyny pomiar: zostaje pusty wiersz do wpisania, a nowy wpis jest osobnym pomiarem w obu tabelach', () => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10, uid(L10)]] });
        expect(test.zastosuj(wycofaj('10'))).toBe(true);
        expect([test.widoczne(), test.tylkoWzrastanie()]).toEqual([['///'], tekst(L10)]);
        expect(test.zastosuj(wPuste(L11))).toBe(true);
        expect([wartosci(test, 'spozycie'), wartosci(test, 'wzrastanie')]).toEqual([tekst(L11), tekst(L10, L11)]);
      });

      it('razem z poprawką, dodaniem i usunięciem innych pomiarów: każda zmiana działa na swój pomiar', () => {
        const test = formularz({ wzrastanie: [L9, L10, L12], wizyta: [[L9, uid(L9)], [L10, uid(L10)], [L12, uid(L12)]] });
        expect(test.zastosuj(rows => nowy(L11)(wycofaj('10')(zmien('12', { weight: '41' })(bez('9')(rows)))))).toBe(true);
        const L12b = ['12', '0', '153', '41'];
        expect([wartosci(test, 'spozycie'), wartosci(test, 'wzrastanie')]).toEqual([tekst(L11, L12b), tekst(L10, L11, L12b)]);
        expect(test.tylkoWzrastanie()).toEqual(tekst(L10));
      });

      it('pomiar wycofany i wpisany od nowa zostaje jeden, w obu tabelach', () => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10, uid(L10)]] });
        expect(test.zastosuj(rows => nowy(L10)(wycofaj('10')(rows)))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L10));
      });

      it('punkt leczenia GH: znika kopia, punkt we „Wzrastaniu” zostaje', () => {
        const test = formularz({ wzrastanie: [L10, L12], wizyta: [[L12, uid(L12)]] }), punkt = test.win.document.getElementById('advMeasurements').children[0];
        delete punkt.dataset.measurementUid;
        Object.assign(punkt.dataset, { ghId: 'gh-fikcyjny', ghSync: 'true' }); punkt.setAttribute('data-gh-id', 'gh-fikcyjny');
        expect(test.zastosuj(dodaj('10'))).toBe(true);
        expect(moznaWycofac(test).sort()).toEqual(tekst(L10, L12));
        expect(test.zastosuj(wycofaj('10'))).toBe(true);
        expect([test.widoczne(), test.tylkoWzrastanie()]).toEqual([tekst(L12), tekst(L10)]);
        expect(wartosci(test, 'wzrastanie')).toEqual(tekst(L10, L12));
        expect(punkt.getAttribute('data-gh-id')).toBe('gh-fikcyjny');
      });

      it('osoba dorosła: kopia znika, zapisany pomiar zostaje, a moduł zapisu nie dostaje polecenia usunięcia', () => {
        const P39 = ['39', '6', '170', '70'], zapisane = [{ ageMonths: 474, height: 170, weight: 70, uid: 'fikcyjny-dorosly' }];
        const test = formularz({ wzrastanie: [PUSTY], wizyta: [[P39, 'fikcyjny-dorosly']], wiek: [40, 170, 58], zapisane });
        const zapomnij = test.win.VildaDataImportExport.forgetVisitGrowthRow = vi.fn(), wtedy = [],
          zachowaj = test.win.VildaDataImportExport.keepVisitGrowthRow = vi.fn(() => wtedy.push(wartosci(test, 'spozycie')));
        expect(test.polaczone()).toEqual(tekst(P39));
        expect(test.zastosuj(wycofaj('39'))).toBe(true);
        expect(test.tylkoWzrastanie()).toEqual(tekst(P39));
        expect(test.stan('spozycie')).toEqual([]);
        expect(zapomnij).not.toHaveBeenCalled();
        expect(zachowaj).toHaveBeenCalledWith('fikcyjny-dorosly');
        expect(wtedy, 'moduł zapisu odczytuje poprawkę z kopii, zanim ona zniknie').toEqual([tekst(P39)]);
      });

      it.each([
        ['nowy pacjent: aplikacja sama łączy obie tabele', { wzrastanie: [L10], polaczone: true }],
        ['bieżąca wizyta i jej kopia', { wzrastanie: [['13', '0', '158', '46']], wizyta: [[['13', '0', '158', '46'], uid(['13', '0', '158', '46'])]] }],
        ['pomiar tylko w „Spożyciu”', { wzrastanie: [L10], wizyta: [[L12]] }],
        ['„Wzrastanie” nie ma masy, którą ma „Spożycie”', { wzrastanie: [['10', '0', '141', '']], wizyta: [[L10, uid(['10', '0', '141', ''])]] }],
        ['konto Free', { wzrastanie: [L10], wizyta: [[L10, uid(L10)]], pro: false }],
      ])('nie ma go tam, gdzie pomiar wróciłby sam albo by zginął: %s', (_opis, opcje) => {
        const test = formularz(opcje), lata = opcje.wizyta?.[0][0][0] || '10';
        expect(moznaWycofac(test)).toEqual([]);
        expect(() => test.zastosuj(wycofaj(lata))).toThrow();
      });
    });

    // Decyzja 2B właściciela (28.12.2026): dawna kopia bez identyfikatora zmienia się w obu miejscach, gdy pasuje dokładnie jeden pomiar.
    describe('dawna kopia bez identyfikatora (P-SPOZYCIE-OBA-MIEJSCA)', () => {
      const wartosci = (test, tabela) => test.stan(tabela).map(row => row.wartosci), L10b = ['10', '0', '141', '34'];
      const tabela = (test, id) => test.win.document.getElementById(id).children.filter(row => row.dataset.locked !== 'true');
      const punktGh = (test, dane) => { test.win.ghTherapyPoints = [{ id: 'gh-fikcyjny', ageYears: 10, ageMonths: 0, height: 141, weight: 33, ...dane }]; };

      it.each([['„Wzrastanie” z identyfikatorem', L10], ['oba miejsca bez identyfikatora', [...L10, 'bez uid']]])('poprawka zmienia oba miejsca, a dalsza poprawka i usunięcie też (%s)', (_opis, zapisany) => {
        const test = formularz({ wzrastanie: [zapisany, L12], wizyta: [[L10], [L12, uid(L12)]] });
        expect(test.polaczone()).toEqual(tekst(L10, L12));
        expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L10b, L12));
        expect(test.zastosuj(zmien('10', { height: '142', ageMonths: '1' }))).toBe(true);
        expect(test.wynik()).toEqual(tekst(['10', '1', '142', '34'], L12));
        expect(test.zastosuj(bez('10'))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L12));
      });

      it('usunięcie obejmuje oba miejsca, a „Usuń z obliczenia” zostawia „Wzrastanie” bez zmian', () => {
        const usuniety = formularz({ wzrastanie: [L10, L12], wizyta: [[L10], [L12, uid(L12)]] });
        expect(usuniety.zastosuj(bez('10'))).toBe(true);
        expect(usuniety.wynik()).toEqual(tekst(L12));
        const test = formularz({ wzrastanie: [[...L10, 'bez uid'], L12], wizyta: [[L10], [L12, uid(L12)]] });
        expect(test.odczyt().filter(row => row.kept).map(row => row.values.ageYears)).toEqual(['10', '12']);
        expect(test.zastosuj(rows => rows.map(row => row.values.ageYears === '10' ? { ...row, withdrawn: true } : row))).toBe(true);
        expect([wartosci(test, 'spozycie'), test.tylkoWzrastanie()]).toEqual([tekst(L12), tekst(L10)]);
        expect({ ...tabela(test, 'advMeasurements')[0].dataset }).toEqual({});
      });

      it.each([['przyciskiem', nowy(L10)], ['w pustym wierszu', wPuste(L10)]])('usunięty i wpisany od nowa %s to ten sam pomiar: zostaje jeden, z dniem i resztą danych', (_opis, wpisz) => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10], [PUSTY]] }), wiersz = tabela(test, 'advMeasurements')[0];
        wiersz.dataset.measurementDate = '2020-02-03';
        expect(test.zastosuj(rows => wpisz(bez('10')(rows)))).toBe(true);
        expect([wartosci(test, 'spozycie'), wartosci(test, 'wzrastanie')]).toEqual([tekst(L10), tekst(L10)]);
        expect(tabela(test, 'advMeasurements')[0]).toBe(wiersz);
        expect(wiersz.dataset.measurementDate).toBe('2020-02-03');
      });

      it('samo otwarcie okna, zmiana PAL i poprawka innego pomiaru niczego nie oznaczają', () => {
        const test = formularz({ wzrastanie: [[...L10, 'bez uid'], L12], wizyta: [[L10], [L12, uid(L12)]] });
        expect(test.zastosuj(zmien('12', { weight: '41' }), '1.8')).toBe(true);
        expect([test.stan('spozycie')[0], test.stan('wzrastanie')[0]]).toEqual(Array(2).fill({ wartosci: L10.join('/'), uid: undefined, para: undefined }));
      });

      it('inny pomiar w tym samym miesiącu wieku nie przeszkadza, bo pasuje dokładnie jeden', () => {
        const drugi = ['10', '0', '142', '36'], test = formularz({ wzrastanie: [L10, drugi], wizyta: [[L10], [drugi]] });
        expect(test.zastosuj(rows => rows.map(row => row.values.weight === '33' ? { ...row, values: { ...row.values, weight: '34' } } : row))).toBe(true);
        expect([wartosci(test, 'spozycie'), wartosci(test, 'wzrastanie')]).toEqual(Array(2).fill(tekst(L10b, drugi)));
      });

      it('dzień badania z „Wzrastania” przechodzi na kopię, a wieku wynikającego z daty nie można zmienić', () => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10]] });
        tabela(test, 'advMeasurements')[0].dataset.measurementDate = '2020-02-03';
        test.win.VildaDobAge = { readISO: () => '2010-02-03' };
        expect(() => test.zastosuj(zmien('10', { ageMonths: '1' }))).toThrow();
        expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L10b));
        expect(tabela(test, 'intakeMeasurements').at(-1).dataset.measurementDate).toBe('2020-02-03');
      });

      const dwa = [[...L10, 'bez uid'], L10];
      it.each([
        ['dwa takie same pomiary we „Wzrastaniu”', { wzrastanie: dwa, wizyta: [[L10]] }],
        ['dwie takie same kopie w „Spożyciu”', { wzrastanie: [L10], wizyta: [[L10], [L10]] }],
        ['identyfikator powtórzony we „Wzrastaniu”', { wzrastanie: [L10, L12], wizyta: [[L10]] }, test => { tabela(test, 'advMeasurements')[1].dataset.measurementUid = uid(L10); }],
        ['inna masa', { wzrastanie: [['10', '0', '141', '33.2']], wizyta: [[L10]] }],
        ['„Wzrastanie” bez masy', { wzrastanie: [['10', '0', '141', '']], wizyta: [[L10]] }],
        ['kopia ma inny identyfikator', { wzrastanie: [L10], wizyta: [[L10, 'inny-fikcyjny']] }],
        ['kopia ma dzień, którego „Wzrastanie” nie ma', { wzrastanie: [L10], wizyta: [[L10]] }, test => { tabela(test, 'intakeMeasurements')[0].dataset.measurementDate = '2020-02-03'; }],
        ['obie strony pochodzą z innych wizyt', { wzrastanie: [L10], wizyta: [[L10]] }, test => {
          tabela(test, 'intakeMeasurements')[0].dataset.visitId = 'fikcyjna-1'; tabela(test, 'advMeasurements')[0].dataset.visitId = 'fikcyjna-2'; }],
        ['osobny punkt leczenia GH o tych samych wartościach', { wzrastanie: [L10], wizyta: [[L10]] }, test => punktGh(test, {})],
      ])('bez pewnej pary poprawka zostaje w „Spożyciu”: %s', (_opis, opcje, przygotuj) => {
        const test = formularz(opcje), przed = wartosci(test, 'wzrastanie');
        przygotuj?.(test);
        expect(test.polaczone()).toEqual([]);
        let zmieniony = false;
        expect(test.zastosuj(rows => rows.map(row => row.locked || row.source || zmieniony || !(zmieniony = true) ? row : { ...row, values: { ...row.values, weight: '34' } }))).toBe(true);
        expect(wartosci(test, 'spozycie')).toContain(L10b.join('/'));
        expect(wartosci(test, 'wzrastanie')).toEqual(przed);
      });

      it('punkt GH zapisany z tego samego pomiaru nie jest drugim pomiarem', () => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10]] });
        punktGh(test, { measurementUid: uid(L10) });
        expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
        expect(test.wynik()).toEqual(tekst(L10b));
      });

      it('konto Free: poprawka zostaje w „Spożyciu”, jak dotąd', () => {
        const test = formularz({ wzrastanie: [L10], wizyta: [[L10]], pro: false });
        expect(test.polaczone()).toEqual([]);
        expect(test.zastosuj(zmien('10', { weight: '34' }))).toBe(true);
        expect([wartosci(test, 'spozycie'), wartosci(test, 'wzrastanie')]).toEqual([tekst(L10b), tekst(L10)]);
      });

      it.each([['z identyfikatorem', 'fikcyjny-dorosly', []], ['bez identyfikatora', undefined, ['nadany-fikcyjny']]])('osoba dorosła: kopia dostaje identyfikator zapisanego pomiaru, więc zapis zmieni oba miejsca (%s)', (_opis, id, nadane) => {
        const P39 = ['39', '6', '170', '70'], zapisane = [{ ageMonths: 474, height: 170, weight: 70, ...id && { uid: id } }];
        const test = formularz({ wzrastanie: [PUSTY], wizyta: [[P39]], wiek: [40, 170, 58], zapisane });
        test.win.VildaDataImportExport.nameVisitGrowthRow = vi.fn(record => (record.uid = 'nadany-fikcyjny'));
        expect(test.polaczone()).toEqual(tekst(P39));
        expect(test.zastosuj(zmien('39', { weight: '71' }))).toBe(true);
        expect(test.stan('spozycie')).toMatchObject([{ wartosci: '39/6/170/71', uid: id || nadane[0] }]);
        expect(test.win.VildaDataImportExport.nameVisitGrowthRow).toHaveBeenCalledTimes(nadane.length);
      });
    });

    it('konto Free nie ma pomiarów „Wzrastania” w tym oknie', () => {
      expect(formularz({ wzrastanie: [L10], wizyta: [[PUSTY]], pro: false }).tylkoWzrastanie()).toEqual([]);
    });
  });

  it('poprawka dawnej kopii bieżącego pomiaru nie ginie, gdy pusty wiersz z wpisem stoi przed nią', () => {
    const test = dawnaKopia({ wzrastanie: [L12, L9] }), pusty = test.win.intakeAddRow();
    pusty.parentNode.insertBefore(pusty, pusty.parentNode.children[1]);
    expect(test.widoczne()).toEqual(['///', ...tekst(BIEZACY, L9)]);
    expect(test.zastosuj(rows => wPuste(L10)(rows).map(row => row.locked || row.values.ageYears !== '13' ? row
      : { ...row, values: { ...row.values, weight: '47' } }))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L9, L10, ['13', '0', '158', '47']));
  });

  it('nowy pacjent: wpis w pustym wierszu, który nie ma jeszcze pary, nie zostawia obok drugiego pustego', () => {
    const test = formularz();
    test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow();
    expect(test.zastosuj(wPuste(L10))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10));
    expect(test.widoczne()).toEqual(tekst(L10));
  });

  it('samo otwarcie okna niczego nie dopisuje do tabel', () => {
    const test = formularz({ wzrastanie: [L10] });
    test.widoczne();
    expect(test.win.document.getElementById('intakeMeasurements').children).toEqual([]);
    expect(test.win.document.getElementById('advMeasurements').children).toHaveLength(1);
  });
});
