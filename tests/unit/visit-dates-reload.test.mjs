import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const patientId = 'fikcyjna-karta-a';
const measuredAtISO = '2026-06-17';
const visit = {
  version: 1, patientId, visitId: '61199b78-dca5-42ef-929f-6186c79a2aa1',
  origin: 'explicit', clinicalDateISO: '2026-11-16', createdAtISO: '2026-11-16T13:00:00Z',
};
const today = new Date(2026, 11, 5, 12);

function form() {
  const fields = { clcrForm: {}, weight: { value: '47' }, height: { value: '158' } };
  const session = new Map([['vildaCurrentPatientId', patientId], ['vildaLoadChoiceV1', 'restore']]);
  const restored = { visit: { ...visit }, user: { weight: 47, height: 158, measuredAtISO } };
  const win = {
    __VILDA_HOME_GABINET_PREVIEW__: true,
    frameElement: { matches: selector => selector === 'iframe.app-pane' },
    document: { readyState: 'loading', addEventListener() {}, getElementById: id => fields[id] },
    sessionStorage: { getItem: key => session.get(key) ?? null },
    VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne-konto' }) },
    VildaPanelPacjent: { wlasciciel: () => patientId, nieaktualny: () => false },
    VildaDataImportExport: { getRestoredVisitReference: id => id === patientId ? restored : null },
    lastLoadedData: { visit: { ...visit }, user: { weight: 46, height: 158, measuredAtISO: '2026-05-01' } },
  };
  loadBrowserScript('vilda_visit_context.js', win);
  loadBrowserScript('vilda_dob_age.js', win);
  const api = win.VildaVisitContext;
  api.load(restored);
  return { win, api, restored, fields, session, date: () => win.VildaDobAge.readMeasuredAtISO(today) };
}

describe('Daty wizyty i pomiaru po odtworzeniu formularza', () => {
  it.each([visit, { ...visit, origin: 'legacy-inferred', clinicalDateISO: null, dateSource: 'unknown' }])(
    'zachowuje datę konsultacji ($origin) w odczycie i podczas automatycznego zapisu',
    original => {
      const { api, restored, win } = form();
      const data = { ...restored, visit: { ...original } };
      api.load(data);
      for (const readOnly of [true, false]) {
        expect(api.capture(data, { patientId, readOnly })).toEqual(original);
      }
      expect(api.capture(null, { patientId, readOnly: true })).toEqual(original);
      expect(api.capture(data, { patientId: 'fikcyjna-karta-b', readOnly: true })).toBeNull();
      win.VildaVault.getCurrentUser = () => ({ userId: 'inne-konto' });
      expect(api.capture(data, { patientId, readOnly: true })).toBeNull();
    });

  it('nadal uznaje datę jawnie otwartej wizyty i odrębne pomiary bez karty', () => {
    const { api, restored, win } = form();
    win.VildaHomeEncounter = { state: () => ({ visitId: visit.visitId, date: '2026-11-21', mode: 'edit' }) };
    expect(api.capture(restored, { patientId }).clinicalDateISO).toBe('2026-11-21');
    api.load({ visit: { ...visit, patientId: null } });
    expect(api.capture({ user: restored.user }, { patientId: null }).clinicalDateISO).toBe(measuredAtISO);
  });

  it('w Klirensie odczytuje datę przyjętej korekty, nie datę poprzedniej wersji', () => {
    const { fields, date } = form();
    expect(date()).toBe(measuredAtISO);
    // Nawet powrót do masy starszego zapisu to zmiana od przyjęcia formularza.
    fields.weight.value = '46';
    expect(date()).toBeNull();
    fields.weight.value = '47';
    fields.height.value = '159';
    expect(date()).toBeNull();
    // Znana data urodzenia pozwala datować nowy pomiar na dzień badania.
    fields.dobInput = { value: '01-01-2011' };
    expect(date()).toBe('2026-12-05');
    fields.height.value = '158';
    expect(date()).toBe(measuredAtISO);
  });

  it('bez znanej daty pomiaru nie dopisuje daty z wcześniejszej wersji ani dnia zapisu', () => {
    const { restored, win, date } = form();
    delete restored.user.measuredAtISO;
    win.lastLoadedData.user.weight = 47;
    restored.timestampISO = '2026-11-16T13:00:00Z';
    expect(date()).toBeNull();
  });

  it('samodzielny kalkulator nadal korzysta z rekordu wczytanego lokalnie', () => {
    const { win, fields, date } = form();
    win.frameElement = null;
    fields.weight.value = '46';
    expect(date()).toBe('2026-05-01');
  });

  it('odrzuca datę nieaktualnego panelu, innego pacjenta i innej wizyty', () => {
    const { win, restored, date } = form();
    win.lastLoadedData.user.weight = 47;
    restored.visit.patientId = 'fikcyjna-karta-b';
    expect(date()).toBeNull();
    restored.visit.patientId = patientId;
    restored.visit.visitId = '2fbf3737-c12a-49e1-8cdc-e51538bba426';
    expect(date()).toBeNull();
    restored.visit.visitId = visit.visitId;
    win.VildaPanelPacjent.nieaktualny = () => true;
    expect(date()).toBeNull();
  });
});
