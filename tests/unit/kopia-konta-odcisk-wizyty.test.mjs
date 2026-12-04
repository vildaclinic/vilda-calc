import { expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { odcisk } from '../support/licznik-odsylania.mjs';
import { zaladujZrodlo } from '../support/sejf-bez-wstawek.mjs';
import { HASLO_A, naglowek, okno, zrodlo } from './sesja-zapisu-uprzaz.mjs';

async function sejf(historyczny = false) {
  const licznik = { odciski: 0 };
  const poczatek = 'function Bgw_odcisk(t) {';
  const kod = zrodlo('vilda_vault.js');
  expect(kod.split(poczatek)).toHaveLength(2);
  const zLicznikiem = kod.replace(poczatek,
    'window.odczytPrzedEksportem = Bvisit_read; window.przypisanieHistoryczne = Bvisit_owner; window.zaszyfrujWersje = PatientRecordSealSnapshot; ' + poczatek + ' __testEmisji.odciski++;');
  const { win } = okno({ krypto: false, locks: false,
    zrodla: { 'vilda_vault.js': w => zaladujZrodlo(w, zLicznikiem, licznik) } });
  const dawny = historyczny ? okno({krypto:false,locks:false,zrodla:{
    'vilda_vault.js': w => loadBrowserScript('tests/fixtures/vilda_vault-276.js.txt',w),
  }}).win : win;
  const persistKey = 'fikcyjna-historia-eksportu';
  const zapis = dawny.VildaVault, vault = win.VildaVault, crypto = win.VildaCrypto;
  const baza = zapis.createInMemoryAdapter({persistKey});
  zapis.setStorageAdapter(baza);
  const { userId } = await zapis.createUser(HASLO_A, { iterations: 10000, label: 'Fikcyjna lekarka' });
  const { patientId } = await zapis.savePatient(naglowek(1), { dedup: false });
  const [wiersz] = await baza.listSnapshotsForUser(userId, patientId);
  const koperta = crypto.parseEnvelope(await zapis.exportVaultBackup());
  const klucz = await crypto.unwrapMasterFromEnvelope(koperta, HASLO_A);
  return {
    patientId, wiersz, licznik, vault, odczyt: historyczny ? win.przypisanieHistoryczne : win.odczytPrzedEksportem,
    async podstaw(tresc) {
      const payloadCipher = historyczny
        ? await crypto.encryptJson(klucz, tresc)
        : await win.zaszyfrujWersje(patientId, wiersz.snapshotId, tresc);
      await baza.putSnapshotForUser(userId, { ...wiersz, payloadCipher });
      if (historyczny) {
        baza.flushPersist();
        win.sessionStorage.setItem(persistKey, dawny.sessionStorage.getItem(persistKey));
        vault.setStorageAdapter(vault.createInMemoryAdapter({persistKey}));
        await vault.unlockUser(userId,HASLO_A);
        await vault.ensurePatientRecordHistory();
      }
    },
    async eksportuj() {
      const kopia = crypto.parseEnvelope(await vault.exportVaultBackup());
      const { payload: konto } = await crypto.readEnvelopeContents(kopia, klucz);
      expect(konto.patients).toHaveLength(1);
      expect(konto.patients[0].snapshots).toHaveLength(1);
      return konto.patients[0].snapshots[0].payload;
    },
  };
}

it('eksportuje te same treści co dotychczasowy odczyt i pomija odcisk przy prawidłowym właścicielu', async () => {
  const aktualny = await sejf();
  const visit = { version: 1, patientId: aktualny.patientId, visitId: '01234567-89ab-4cde-8123-456789abcdef',
    clinicalDateISO: '2026-10-12', createdAtISO: '2026-10-12T10:00:00.000Z', origin: 'explicit' };
  const bezWlasciciela = { ...visit };
  delete bezWlasciciela.patientId;
  const obca = { ...visit, patientId: 'inna-fikcyjna-karta' };
  for (const [opis, tozsamosc, znacznik, przed, po, dodatkowePole] of [
    ['aktualny odcisk', visit, 'aktualny', 2, 0],
    ['nieaktualny odcisk', visit, 'stary', 1, 0],
    ['przypięcie bez odcisku', visit, 'brak', 0, 0],
    ['starsze przypięcie bez rejestru', visit, null, 0, 0],
    ['inna karta', obca, 'aktualny', 2, 2],
    ['inna karta ze starym odciskiem', obca, 'stary', 1, 1],
    ['brak właściciela', bezWlasciciela, 'aktualny', 2, 2],
    ['historyczna wizyta', null, 'aktualny', 2, 2],
    ['dodatkowe pole JSON w treści', visit, 'aktualny', 2, 2, 'tresc'],
    ['dodatkowe pole JSON w tożsamości', visit, 'aktualny', 2, 2, 'visit'],
    ['dodatkowe pole JSON w przypięciu', visit, 'aktualny', 2, 2, '_pinnedState'],
  ]) {
    // Koperty sprzed zmiany magazynu mogą przechowywać poprzednią kartę lub nie zawierać jej identyfikatora.
    const s = tozsamosc === obca || tozsamosc === bezWlasciciela ? await sejf(true) : aktualny;
    const tresc = { name: 'Fikcyjny pacjent', user: { measuredAtISO: visit.clinicalDateISO }, _pinned: true };
    if (tozsamosc) tresc.visit = { ...tozsamosc };
    if (znacznik) tresc._pinnedState = { pin: true, at: visit.createdAtISO };
    if (dodatkowePole) {
      const obiekt = dodatkowePole === 'tresc' ? tresc : tresc[dodatkowePole];
      Object.defineProperty(obiekt, '__proto__', { value: 'dodatkowe fikcyjne pole JSON', enumerable: true });
    }
    if (znacznik === 'aktualny') tresc._pinnedState.h = odcisk(tresc);
    if (znacznik === 'stary') tresc._pinnedState.h = 'stary-odcisk';
    await s.podstaw(tresc);
    s.licznik.odciski = 0;
    const oczekiwana = await s.odczyt(tresc, s.patientId, s.wiersz);
    expect(s.licznik.odciski, opis).toBe(przed);
    s.licznik.odciski = 0;
    const zKopii = await s.eksportuj();
    expect(JSON.stringify(zKopii), opis).toBe(JSON.stringify(oczekiwana));
    expect(zKopii.visit.patientId, opis).toBe(s.patientId);
    if (!tozsamosc) expect(zKopii.visit.origin).toBe('legacy-inferred');
    expect(s.licznik.odciski, opis).toBe(po);
  }
});

it('odrzuca uszkodzoną tożsamość także wtedy, gdy patientId pasuje do karty', async () => {
  const s = await sejf();
  await s.podstaw({ visit: { version: 1, patientId: s.patientId, visitId: 'uszkodzona' } });
  await expect(s.vault.exportVaultBackup()).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
});
