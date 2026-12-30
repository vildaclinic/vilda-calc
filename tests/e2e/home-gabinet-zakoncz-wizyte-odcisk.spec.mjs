// P-ZAKONCZ-WIZYTE-ODCISK: „Zakończ wizytę” w nowej wizycie zamyka ją za pierwszym kliknięciem także wtedy,
// gdy zaawansowane wzrastanie przelicza się dopiero po zapisie. Zapis nadaje wizycie datę pomiaru, a przeliczenie
// zmienia wyłącznie pochodny odcisk obliczeń (`advanced.data.calculationFingerprint`). Porównanie archiwum wizyty
// (`captureVisitArchiveSubmission`) pomija ten odcisk, tak jak porównanie formularza przy odtwarzaniu sesji;
// każde inne pole `advanced.data` nadal liczy się jako zmiana.
import { expect, test } from '@playwright/test';
import { prepareGabinet as prepare, choosePatient } from '../support/gabinet-patient-fixture.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

async function openNewVisit(frame, id) {
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await frame.waitForFunction(patientId => window.VildaHomeEncounter.state(patientId).mode === 'new', id, { timeout: 0 });
  return header;
}

async function enterBoneAge(frame, value) {
  await frame.locator('#vhomeGrowthExpand').click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  const bone = dialog.locator('[data-growth-field="advBoneAge"]');
  await expect(bone).toBeEditable();
  await bone.fill(value);
  await dialog.locator('.vhome-dialog-apply').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame.evaluate(() => window.VildaPersistence.readMainSession()?.advanced?.boneAgeYears))
    .toBe(Number(value));
}

test('archiwum wizyty: odcisk obliczeń zaawansowanego wzrastania nie jest zmianą, inne pole advanced.data jest', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = await openNewVisit(frame, ids.a);
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await enterBoneAge(frame, '11.5');
  const result = await frame.evaluate(id => {
    const { visitId } = window.VildaHomeEncounter.state(id);
    const api = window.VildaDataImportExport;
    const data = window.advancedGrowthData;
    const fingerprint = data.calculationFingerprint;
    const archive = api.captureVisitArchiveSubmission(id, visitId);
    const out = { fingerprint: typeof fingerprint, start: archive.isCurrent() };
    try {
      // Ta sama zmiana co po zapisie: odcisk z datą pomiaru wizyty zamiast null.
      data.calculationFingerprint = `${fingerprint}~"measuredAtISO":"2026-12-14"`;
      out.afterFingerprint = archive.isCurrent();
      out.newArchiveMatches = api.captureVisitArchiveSubmission(id, visitId).sameSubmission(archive);
      data.calculationFingerprint = fingerprint;
      data.testowePoleWyniku = 1;
      out.afterOtherField = archive.isCurrent();
    } finally {
      data.calculationFingerprint = fingerprint;
      delete data.testowePoleWyniku;
    }
    out.restored = archive.isCurrent();
    return out;
  }, ids.a);
  expect(result).toEqual({ fingerprint: 'string', start: true, afterFingerprint: true, newArchiveMatches: true,
    afterOtherField: false, restored: true });
});

