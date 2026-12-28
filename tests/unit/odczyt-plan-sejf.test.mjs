import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// P-ODCZYT-PLAN. Po otwarciu strony plan konta bywa ustalony dopiero w trakcie odczytu karty. Odczyt oddaje wtedy kartę
// w bieżącym planie, a nie błąd. Zapis zaczęty w innym planie nadal jest odrzucany. Dane fikcyjne.
afterEach(sprzatnij);
const zmieniona = { code: 'VISIT_REVISION_CHANGED' };
const plan = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => name === 'pending' });
const punkt = { ageMonths: 133, height: 146, weight: 38 };
const karta = (dzien, masa = 38) => ({
  name: 'Fikcyjna Hanna',
  user: { firstName: 'Hanna', lastName: 'Fikcyjna', sex: 'F', age: 11, ageMonths: 1 },
  puberty: { tanner: { breast: 3 } },
  visit: { version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO: dzien, createdAtISO: dzien + 'T08:00:00.000Z', origin: 'explicit' },
  advanced: { data: { measurements: [{ ...punkt, weight: masa, uid: 'm-pro' }] } },
  growthBasic: { data: { measurements: [{ ...punkt, weight: masa, uid: 'm-dawny' }] } },
});
const PODSTAWOWE = /growthBasic|basicGrowth/;
// Konto z osobnym magazynem planu opieki czyta kartę z profilem drugą drogą. Test wybiera ją, zdejmując pierwszą.
const osobnyMagazyn = { krypto: false, zrodla: { 'vilda_vault.js': win => {
  const sejf = readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8');
  const pierwsza = "if (ProfileEnabled() && T() && PatientClinicalSelectionFor(b).mode==='legacy') return ProfileReadCard(patientId);";
  expect(sejf.split(pierwsza)).toHaveLength(2);
  for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
  new Function('window', 'globalThis', sejf.replace(pierwsza, ''))(win, win);
} } };

async function przygotuj(opcje = { krypto: false }) {
  // Każda strona aplikacji czyta kartę razem z kartoteką (profilem pacjenta).
  const d = await urzadzenie({ dodatki: { __VILDA_HOME_GABINET_PREVIEW__: true }, ...opcje }), v = d.v;
  const { patientId: id } = await v.savePatient(karta('2026-06-25', 33), { dedup: false });
  const { snapshotId: sid } = await v.savePatient(karta('2026-12-17'), { patientId: id, dedup: false });
  const ustaw = nazwa => { d.win.VildaGrowthMode = plan(nazwa); };
  // Zmiana planu w środku odczytu: karta jest już pobrana z magazynu, a jej wersje jeszcze nie.
  const wTrakcie = akcja => d.magazyn.przed('listSnapshotsForUser', akcja);
  return { d, v, id, sid, ustaw, wTrakcie };
}
const odczyty = {
  getPatient: async ({ v, id }) => (await v.getPatient(id)).snapshots,
  getPatientVisits: ({ v, id }) => v.getPatientVisits(id),
  getLatestSnapshot: async ({ v, id }) => [await v.getLatestSnapshot(id)],
};

describe('P-ODCZYT-PLAN: plan ustalony w trakcie odczytu karty', () => {
  it.each(Object.keys(odczyty).flatMap(nazwa => [[nazwa, 'pending', 'free'], [nazwa, 'pending', 'pro'], [nazwa, 'pro', 'pending'], [nazwa, 'free', 'pro']]))(
    '%s, %s → %s: ta sama karta co przy odczycie w nowym planie', async (nazwa, przed, po) => {
      const s = await przygotuj(), czytaj = odczyty[nazwa];
      s.ustaw(po);
      const wzor = await czytaj(s);
      s.ustaw(przed);
      const hak = s.wTrakcie(() => s.ustaw(po));
      const wynik = await czytaj(s);
      expect(hak.zrobione).toBe(true);
      expect(wynik).toEqual(wzor);
      expect(wynik[0].payload.puberty).toEqual({ tanner: { breast: 3 } });
      // Tabelę podstawową widzi tylko konto Free, jak dotąd.
      for (const wiersz of wynik) expect(PODSTAWOWE.test(JSON.stringify(wiersz.payload))).toBe(po === 'free');
    });

  // Plan zmienia się między odszyfrowaniem dwóch wersji, a w drugim przypadku wraca do poprzedniego jeszcze przed końcem.
  it.each(['getPatient', 'getPatientVisits'].flatMap(nazwa => [
    [nazwa, 'pending → free', 'pending', ['free'], 'free'],
    [nazwa, 'pro → free → pro', 'pro', ['free', 'pro'], 'pro'],
  ]))('%s, %s między wersjami karty: wszystkie wersje w jednym planie', async (odczyt, _, przed, zmiany, koniec) => {
    const s = await przygotuj({});
    s.ustaw(koniec);
    const wzor = await odczyty[odczyt](s);
    s.ustaw(przed);
    const haki = zmiany.map((nazwa, nr) => s.d.krypto.po({ metoda: 'decrypt', wStosie: 'openSnapshot', ktory: nr + 1 },
      () => s.ustaw(nazwa)));
    expect(await odczyty[odczyt](s)).toEqual(wzor);
    expect(haki.map(hak => hak.zrobione)).toEqual(haki.map(() => true));
  });

  // Profil pacjenta jest czytany po wersjach karty. Plan ustalony dopiero wtedy też obowiązuje całą kartę.
  const wProfilu = (s, nazwa) => s.d.magazyn.przed({ metoda: 'listPatientNotesForUser', wStosie: /\bProfileRead\b/ }, () => s.ustaw(nazwa));
  it.each([[undefined, 'zwykłe'], [osobnyMagazyn, 'z osobnym magazynem planu opieki']].flatMap(([opcje, konto]) =>
    [['pending', 'free'], ['pending', 'pro'], ['free', 'pro'], ['pro', 'free']].map(([przed, po]) => [przed, po, konto, opcje])))(
    'getPatient, %s → %s w trakcie odczytu profilu, konto %s: karta w bieżącym planie', async (przed, po, _, opcje) => {
      const s = await przygotuj(opcje), { v, id } = s;
      s.ustaw(po);
      const wzor = await v.getPatient(id);
      s.ustaw(przed);
      const hak = wProfilu(s, po), wynik = await v.getPatient(id);
      expect(hak.zrobione).toBe(true);
      expect(wynik).toEqual(wzor);
      expect(wynik.profile).toMatchObject({ status: 'legacy', data: { user: { firstName: 'Hanna', lastName: 'Fikcyjna' } } });
      for (const wiersz of wynik.snapshots) expect(PODSTAWOWE.test(JSON.stringify(wiersz.payload))).toBe(po === 'free');
    });

  it('poprawka nazwiska zapisana zaraz po odczycie nie gubi tabeli podstawowej konta Free', async () => {
    const s = await przygotuj(), { v, id, sid } = s;
    s.ustaw('pending');
    const hak = wProfilu(s, 'free'), [wiersz] = (await v.getPatient(id)).snapshots;
    expect([hak.zrobione, wiersz.snapshotId]).toEqual([true, sid]);
    await v.updateSnapshotPayload(id, sid, { ...wiersz.payload, name: 'Fikcyjna-Probna Hanna',
      user: { ...wiersz.payload.user, lastName: 'Fikcyjna-Probna' } }, { preserveSavedAt: true });
    const zapisana = (await v.getPatientVisits(id)).find(r => r.snapshotId === sid).payload;
    expect(zapisana.user.lastName).toBe('Fikcyjna-Probna');
    expect(zapisana.growthBasic.data.measurements).toEqual([{ ...punkt, weight: 38, uid: 'm-dawny' }]);
  });

  it('lista zadań nie gubi pacjenta, którego nazwisko czyta w chwili ustalenia planu', async () => {
    const s = await przygotuj(), { v, id } = s;
    await v.savePatientNote({ patientId: id, title: 'Fikcyjna kontrola', category: 'kontrola', dueDateISO: '2026-12-28' });
    const zakres = () => v.listPatientNotesInRange('2026-12-27', '2026-12-29T23:59:59.999Z');
    s.ustaw('pending');
    s.wTrakcie(() => s.ustaw('free'));
    expect((await zakres()).map(wpis => [wpis.title, wpis.patientName])).toEqual([['Fikcyjna kontrola', 'Fikcyjna Hanna']]);
  });

  it.each([...Object.keys(odczyty).map(nazwa => [nazwa]), ['getPatient', osobnyMagazyn]])('%s: zmiana planu razem z blokadą albo nowym logowaniem nadal odrzuca odczyt', async (nazwa, opcje) => {
    for (const wariant of ['blokada', 'A', 'B']) {
      const s = await przygotuj(opcje);
      s.ustaw('pending');
      s.d.magazyn.po('listSnapshotsForUser', async () => { s.ustaw('free'); await s.d.przelacz(wariant); });
      await expect(odczyty[nazwa](s)).rejects.toBeDefined();
    }
  });
});

describe('P-ODCZYT-PLAN: zapis zostaje w planie, w którym go zaczęto', () => {
  const zapisy = {
    setSnapshotPinned: ({ v, id, sid }) => v.setSnapshotPinned(id, sid, true),
    restoreSnapshotAsNew: ({ v, id, sid }) => v.restoreSnapshotAsNew(id, sid),
    savePatient: ({ v, id }) => v.savePatient(karta('2026-12-20', 39), { patientId: id, dedup: false }),
    updateSnapshotPayload: async ({ v, id, sid, d }) => {
      const wiersz = (await v.getPatientVisits(id)).find(r => r.snapshotId === sid);
      const expectedVisit = { isCurrent: () => true, patientId: id, snapshotId: sid, visitId: wiersz.visitId, revision: wiersz.rev,
        contentDigest: await v.visitContentDigest(wiersz.payload) };
      d.gotowe();
      return v.updateSnapshotPayload(id, sid, { ...wiersz.payload, lab: { TSH: [1] } }, { expectedVisit });
    },
  };
  it.each(Object.keys(zapisy))('%s: zmiana planu w trakcie odczytu przed zapisem odrzuca zapis, a karta się nie zmienia', async nazwa => {
    const s = await przygotuj(), przedZapisem = JSON.stringify(await s.v.exportSyncPayload().then(p => p.patients));
    s.ustaw('free');
    const uzbroj = () => { s.hak = s.d.magazyn.przed({ metoda: 'listSnapshotsForUser', wStosie: /\bct\b/ }, () => s.ustaw('pro')); };
    s.d.gotowe = uzbroj;
    if (nazwa !== 'updateSnapshotPayload') uzbroj();
    await expect(zapisy[nazwa](s)).rejects.toMatchObject(zmieniona);
    expect(s.hak.zrobione).toBe(true);
    expect(JSON.stringify(await s.v.exportSyncPayload().then(p => p.patients))).toBe(przedZapisem);
  });
});
