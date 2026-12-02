import { expect, it } from 'vitest';
import { odcisk } from '../support/licznik-odsylania.mjs';
import { zaladujZrodlo } from '../support/sejf-bez-wstawek.mjs';
import { HASLO_A, naglowek, okno, zrodlo } from './sesja-zapisu-uprzaz.mjs';

async function sejf() {
  const licznik = { odciski: 0 };
  const poczatek = 'function Bgw_odcisk(t) {';
  const kod = zrodlo('vilda_vault.js');
  expect(kod.split(poczatek)).toHaveLength(2);
  const zLicznikiem = kod.replace(poczatek,
    'window.odczytPrzedEksportem = Bvisit_read; ' + poczatek + ' __testEmisji.odciski++;');
  const { win } = okno({ krypto: false, locks: false,
    zrodla: { 'vilda_vault.js': w => zaladujZrodlo(w, zLicznikiem, licznik) } });
  const vault = win.VildaVault, crypto = win.VildaCrypto, baza = vault.createInMemoryAdapter();
  vault.setStorageAdapter(baza);
  const { userId } = await vault.createUser(HASLO_A, { iterations: 10000, label: 'Fikcyjna lekarka' });
  const { patientId } = await vault.savePatient(naglowek(1), { dedup: false });
  const [wiersz] = await baza.listSnapshotsForUser(userId, patientId);
  const koperta = crypto.parseEnvelope(await vault.exportVaultBackup());
  const klucz = await crypto.unwrapMasterFromEnvelope(koperta, HASLO_A);
  return {
    patientId, wiersz, licznik, vault, odczyt: win.odczytPrzedEksportem,
    async podstaw(tresc) {
      const payloadCipher = await crypto.encryptJson(klucz, tresc);
      await baza.putSnapshotForUser(userId, { ...wiersz, payloadCipher });
    },
    async eksportuj() {
      const { payload } = crypto.parseEnvelope(await vault.exportVaultBackup());
      const konto = await crypto.decryptJson(klucz, payload.iv, payload.data);
      expect(konto.patients).toHaveLength(1);
      expect(konto.patients[0].snapshots).toHaveLength(1);
      return konto.patients[0].snapshots[0].payload;
    },
  };
}

it('eksportuje te same treści co dotychczasowy odczyt i pomija odcisk przy prawidłowym właścicielu', async () => {
  const s = await sejf();
  const visit = { version: 1, patientId: s.patientId, visitId: '01234567-89ab-4cde-8123-456789abcdef',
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
