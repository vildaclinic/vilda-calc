import { afterEach, expect, it } from 'vitest';
import { naglowek, sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);

it('Komputer w pracy zapisuje brakującą datę w kartotece i pozwala zapisać następną wizytę', async () => {
  const d = await urzadzenie({ chmura: true, dodatki: { __VILDA_HOME_GABINET_PREVIEW__: true } });
  const vault = d.v;
  expect(vault.isCloudOnlyAdapterActive()).toBe(true);
  const { patientId } = await vault.savePatient(naglowek(1, { dob: null }), { dedup: false });
  const readProfile = async () => (await vault.getPatient(patientId)).profile;
  const legacy = await readProfile();
  const guardian = { name: 'Fikcyjny opiekun' };
  const before = await vault.savePatientProfile({
    patientId, expectedRevisionId: legacy.revisionId, data: { ...legacy.data, guardian }
  });
  expect(before.status).toBe('ready');
  expect(before.data.user.dobISO).toBeFalsy();

  // W tym trybie nagrobki wizyt w meta są w magazynie trwałym, a karta i jej
  // rewizje w sesji. Porównanie meta z pustą kopią w RAM zgłaszało
  // VISIT_REVISION_CHANGED już przy pierwszym zapisie nowej wizyty.
  async function saveVisit(profile, dob, day) {
    const source = await vault.getLatestSnapshot(patientId);
    const visit = { version: 1, patientId, visitId: crypto.randomUUID(), origin: 'explicit',
      clinicalDateISO: day, createdAtISO: day + 'T12:00:00Z' };
    const draft = { ...naglowek(1, { dob }), visit };
    await vault.savePatient(draft, {
      patientId, dedup: false, baselinePayload: source.payload,
      firstVisit: { patientId, visitId: visit.visitId, isCurrent: () => true },
      zrodloWizyty: { snapshotId: source.snapshotId, rev: source.rev, updatedAtISO: source.updatedAtISO || source.savedAtISO,
        contentDigest: await vault.visitContentDigest(source.payload), profileRevisionId: profile.revisionId }
    });
    const saved = (await vault.getPatientVisits(patientId)).find(row => row.visitId === visit.visitId);
    expect(saved.payload.user.dobISO).toBe(dob);
  }

  await saveVisit(before, '2016-03-12', '2026-10-12');
  const filled = await readProfile();
  expect(filled.data).toEqual({ ...before.data, user: { ...before.data.user, dobISO: '2016-03-12' } });
  expect(filled.history).toHaveLength(before.history.length + 1);
  await saveVisit(filled, filled.data.user.dobISO, '2026-11-12');
  expect(await readProfile()).toEqual(filled);
  expect(d.stanSesjiChmury()).toMatchObject({ A: { karty: 1, wersje: 3 } });
  expect(await d.trwaly('A')).toMatchObject({ karty: 0, wersje: 0, notatki: 0 });
});
