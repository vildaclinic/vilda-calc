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
  'handleIntakeHistoryAdd', '_handleIntakeHistoryAddUntracked', 'handleIntakeHistoryRowRemove', 'vildaBeginGrowthHistoryRestore',
  'vildaReadGrowthHistoryOwner', 'vildaCommitGrowthHistoryRestore', 'vildaBindRestoredMeasurementPairs', 'vildaManualGrowthHistoryRow', 'vildaSameGrowthHistoryMeasurement',
  'vildaGrowthRowMeasurement', 'vildaEmptyGrowthHistoryRow', 'vildaNoteEmptyGrowthHistoryRows', 'vildaPairFirstGrowthHistoryEntry'];

/** Pacjent 13 lat 0 mies., 158 cm, 46 kg. `wzrastanie`: wcześniejsze pomiary, `polaczone`: tabela spożycia już wypełniona.
 * `wizyta`: zapisana wizyta otwarta ponownie z tymi wierszami „Spożycia” ([wartości, uid]). Bez niej: nowy pacjent. */
function formularz({ wzrastanie = [], polaczone = false, wizyta = null, pro = true } = {}) {
  const document = atrapaDokumentu(), dodaj = (tag, id) => { const el = document.createElement(tag); el.id = id; el.style = {}; return document.body.appendChild(el); };
  Object.assign(document, { querySelector: () => null, querySelectorAll: selektor => document.documentElement.querySelectorAll(selektor) });
  for (const [id, value] of Object.entries({ age: '13', ageMonths: '0', height: '158', weight: '46' })) dodaj('input', id).value = value;
  const pal = dodaj('select', 'intakePal');
  Object.assign(pal, { value: '1.6', options: [{ value: '1.6', text: '1,6' }, { value: '1.8', text: '1,8' }], dispatchEvent: vi.fn() });
  const tabele = { wzrastanie: dodaj('div', 'advMeasurements'), spozycie: dodaj('div', 'intakeMeasurements') };
  let adapter = null, uid = 0;
  const win = { document, WeakMap, Event: class { constructor(type) { this.type = type; } }, VildaHomeTools: { register: (_id, wpis) => { adapter = wpis; } },
    VildaAnorexiaRisk: { previewRiskAdjustment() {} }, VildaEstimatedIntakeInputModel: {}, VildaEstimatedIntakeUI: {}, VildaEstimatedIntakeDomMount: {},
    VildaEstimatedIntakeRuntime: {}, VildaEstimatedIntake: {}, VildaGrowthMode: { pro: () => pro },
    VildaDataImportExport: { scheduleMainSessionSave: vi.fn(), newMeasurementUid: (prefiks = '') => `${prefiks}fikcyjny-${++uid}` },
    getUserBasics: () => ({}), vildaPersistScheduleSave: vi.fn(), calcEstimatedIntake: vi.fn(), update: vi.fn(), calculateGrowthAdvanced: vi.fn(),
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
  Object.assign(win, { intakeAddRow: (_dane, opcje) => wiersz('spozycie', undefined, opcje?.current === true), addAdvMeasurementRow: () => wiersz('wzrastanie') });
  // Tak samo jak na stronie: wpis w „Spożyciu” od razu trafia do pary we „Wzrastaniu”.
  // Pierwszy wpis w pustym wierszu wczytanej wizyty najpierw szuka pary (app.js, nasłuch „capture”).
  tabele.spozycie.addEventListener('input', zdarzenie => win.vildaPairFirstGrowthHistoryEntry({ type: 'input', isTrusted: false,
    target: { closest: () => zdarzenie.target.parentNode } }));
  tabele.spozycie.addEventListener('input', zdarzenie => win._syncIntakeRowToAdv(zdarzenie.target.parentNode));
  win.vildaHandleIntakeHistoryAdd = win.handleIntakeHistoryAdd;
  win.vildaHandleIntakeHistoryRowRemove = win.handleIntakeHistoryRowRemove;
  vm.runInContext(zrodlo('vilda_home_tools_intake.js'), context, { filename: 'vilda_home_tools_intake.js' });
  for (const wartosci of wzrastanie) {
    const row = wiersz('wzrastanie', wartosci);
    if (wartosci.some(Boolean) && wartosci[4] !== 'bez uid') row.dataset.measurementUid = `wzrastanie-${wartosci.join('-')}`;
  }
  if (wizyta) {
    Object.assign(win, { vildaCancelIntakeRestoreCalculation() {}, vildaReadIntakeUserResetBasis: () => ({ values: [] }), vildaSameIntakeUserResetBasis: () => true });
    wiersz('spozycie', ['13', '0', '158', '46'], true);
    for (const [wartosci, id] of wizyta) { const row = wiersz('spozycie', wartosci); if (id) row.dataset.measurementUid = id; }
    win.vildaCommitGrowthHistoryRestore(win.vildaBeginGrowthHistoryRestore({ advanced: true, intake: true }));
  }
  if (polaczone) win._pairAdvancedAndIntakeRowsByOrder();

  const stan = tabela => tabele[tabela].children.filter(row => row.dataset.locked !== 'true')
    .map(row => ({ wartosci: POLA[tabela].map(klasa => row.querySelector('.' + klasa).value).join('/'), uid: row.dataset.measurementUid, para: row.dataset.advIntakeSyncId }))
    .filter(row => row.wartosci !== '///').sort((a, b) => parseInt(a.wartosci) - parseInt(b.wartosci));
  return { win, pal, stan, wiersze: tabela => tabele[tabela].children.filter(row => row.dataset.locked !== 'true').length, widoczne: () => adapter.read().rows.filter(row => !row.locked).map(row => Object.values(row.values).join('/')),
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
    ['z jednym wcześniejszym, którego okno jeszcze nie pokazuje', [L10], [L11], [L10, L11]],
    ['z późniejszym od dodanego', [L12], [L11], [L11, L12]],
    ['trzy naraz', [], [L11, L10, L12], [L10, L11, L12]],
    ['jeden wcześniejszy i dwa dodane', [L10], [L11, L12], [L10, L11, L12]],
  ])('u nowego pacjenta zostają: %s', (_opis, wzrastanie, dodane, oczekiwane) => {
    const test = formularz({ wzrastanie });
    expect(test.widoczne()).toEqual([]);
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

  it.each(['46', '46.0'])('usuwany pomiar z wiekiem kostnym, który łączenie tabel odtworzyło: reszta zmian jest zastosowana, a okno mówi o pomiarze (masa %s)', masa => {
    const test = dawnaKopia({ kosc: true, wzrastanie: [L12, L9, L10] });
    test.win.document.getElementById('intakeMeasurements').children[1].querySelector('.intake-wt').value = masa;
    expect(test.zastosuj(rows => nowy(L11)(bez('13', '9')(rows)), '1.8')).toBe(false);
    expect(test.widoczne().filter(row => row !== '///').sort()).toEqual(tekst(L10, L11, BIEZACY));
    expect(zastosowano(test)).toEqual(['1.8', 1, 1, 1, 1]);
    // Po ponownym otwarciu okna usunięcie samej kopii wystarcza.
    expect(test.zastosuj(bez('13'))).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, L11));
  });

  it('odtworzony pomiar jest zgłoszony także wtedy, gdy trafił do pustego wiersza, który był w tabeli', () => {
    const test = dawnaKopia({ kosc: true });
    test.win.vildaHandleIntakeHistoryAdd();
    expect(test.widoczne()).toContain('///');
    expect(test.zastosuj(rows => nowy(L9)(bez('13')(rows)))).toBe(false);
    expect(test.widoczne().filter(row => row !== '///').sort()).toEqual(tekst(L10, BIEZACY, L9));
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

  it.each([['z dodanym pomiarem', [L11]], ['bez dodanego', []]])('usunięcie pustego wiersza nie usuwa pomiaru z „Wzrastania”, którego okno nie pokazało: %s', (_opis, dodane) => {
    const test = formularz({ wzrastanie: [L10] });
    test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow(); test.win.intakeAddRow();
    expect(test.widoczne()).toEqual(['///', '///']);
    let puste = 0;
    expect(test.zastosuj(rows => nowy(...dodane)(rows.filter(row => row.locked || puste++ > 0)), '1.8')).toBe(true);
    expect(test.wynik()).toEqual(tekst(L10, ...dodane));
    expect(test.pal.value).toBe('1.8');
  });

  const wPuste = (...pomiary) => rows => rows.map(row => row.locked || row.values.ageYears || !pomiary.length ? row
    : { ...row, values: nowy(pomiary.shift())([])[0].values });
  it('wartości wpisane w puste wiersze nie nadpisują pomiarów z „Wzrastania”, których okno nie pokazało', () => {
    const test = formularz({ wzrastanie: [L10, L12] });
    test.win.intakeAddRow(undefined, { current: true }); test.win.intakeAddRow(); test.win.intakeAddRow();
    expect(test.widoczne()).toEqual(['///', '///']);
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
      expect(test.widoczne()).toEqual(['///']);
      expect(test.zastosuj(nowy(L10))).toBe(true);
      expect(test.wynik()).toEqual(tekst(L10));
    }
  });

  it('sam wzrost z „Wzrastania” w wieku usuwanego pomiaru to inny pomiar, więc nie daje komunikatu', () => {
    const test = formularz({ wzrastanie: [L10], polaczone: true }), wzrost = ['10', '0', '141', ''];
    const row = test.win.addAdvMeasurementRow();
    row.dataset.measurementUid = 'wzrastanie-sam-wzrost';
    POLA.wzrastanie.forEach((klasa, i) => { row.querySelector('.' + klasa).value = wzrost[i]; });
    expect(test.widoczne()).toEqual(tekst(L10));
    expect(test.zastosuj(rows => nowy(L11)(bez('10')(rows)))).toBe(true);
    expect(test.wynik()).toEqual(tekst(wzrost, L11));
  });

  it('ten sam pomiar, który jest już we „Wzrastaniu”, a okno go nie pokazało, zostaje jeden', () => {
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

    it.each([['bez identyfikatora', [...L10, 'bez uid'], L10], ['z identyfikatorem', L10, L10], ['bez masy', ['10', '0', '141', ''], ['10', '0', '141', '']]])(
      'ten sam pomiar, który jest tylko we „Wzrastaniu” (%s), nie podwaja się', (_opis, zapisany, zostaje) => {
        const test = formularz({ wzrastanie: [zapisany], wizyta: [pusta] });
        expect(test.zastosuj(wPuste(L10))).toBe(true);
        expect(test.widoczne()).toEqual(tekst(L10));
        expect(wartosci(test, 'wzrastanie')).toEqual(tekst(zostaje));
        expect(test.wiersze('wzrastanie')).toBe(1);
      });

    // P-POMIAR-NOWY-W-MIESIACU: zapis wizyty rozpoznaje po identyfikatorze, czy to poprawka dawnego pomiaru, czy nowy wpis.
    it('poprawka dawnego pomiaru bez identyfikatora i nowy wpis dostają różne identyfikatory', () => {
      const poprawka = formularz({ wizyta: [[L10, null], [L12, null]] });
      expect(poprawka.zastosuj(rows => rows.map(row => row.values.weight === '33' ? { ...row, values: { ...row.values, weight: '34' } } : row))).toBe(true);
      expect(poprawka.stan('spozycie').map(row => row.uid)).toEqual([expect.stringMatching(/^m-earlier-/), undefined]);
      const wpis = formularz({ wizyta: [[L12, null]] });
      expect(wpis.zastosuj(nowy(L10))).toBe(true);
      expect(wpis.stan('spozycie').map(row => row.uid)).toEqual([expect.stringMatching(/^fikcyjny-/), undefined]);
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
