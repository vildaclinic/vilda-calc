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

async function enterWaistAndHip(frame, waist, hip) {
  const toggle = frame.locator('#vhomeOtherToolsToggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await frame.locator('[data-home-tool="whr"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  await expect(dialog).toBeVisible();
  const fields = dialog.frameLocator('iframe[data-home-tool-draft]');
  await fields.getByRole('spinbutton', { name: 'Obwód talii · cm', exact: true }).fill(waist);
  await fields.getByRole('spinbutton', { name: 'Obwód bioder · cm', exact: true }).fill(hip);
  await dialog.locator('.vhome-dialog-apply').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame.evaluate(() => {
    const user = window.VildaPersistence.readMainSession()?.user;
    return [user?.waist, user?.hip];
  })).toEqual([Number(waist), Number(hip)]);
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

// Wolniejsze urządzenie (Chromium: procesor spowolniony 4× od otwarcia nowej wizyty): wiek kostny i narzędzie WHR,
// potem „Zakończ wizytę”. Przeliczenie po zapisie trafia w odczyt wizyt z sejfu; przed poprawką „Zakończ wizytę”
// kończyło się wtedy bez komunikatu, a wizyta zostawała otwarta (lokalnie 2 na 2 przebiegi).
test('wolniejsze urządzenie (procesor 4×): „Zakończ wizytę” zamyka nową wizytę za pierwszym kliknięciem', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'spowolnienie procesora przez CDP jest tylko w Chromium');
  test.setTimeout(300_000);
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const visitsBefore = await frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).length, ids.a);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let visitId;
  try {
    const header = await openNewVisit(frame, ids.a);
    visitId = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a);
    await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
    await enterBoneAge(frame, '11.5');
    await enterWaistAndHip(frame, '70', '80');
    await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    await expect(header.getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeVisible({ timeout: 120_000 });
    await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a), { timeout: 60_000 })
      .toBe('browse');
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
  const visits = await frame.evaluate(async id => window.VildaVault.getPatientVisits(id), ids.a);
  expect(visits).toHaveLength(visitsBefore + 1);
  const saved = visits.find(row => row.visitId === visitId);
  expect(saved?.payload?.advanced?.boneAgeYears).toBe(11.5);
  expect(saved?.payload?.user).toMatchObject({ waist: 70, hip: 80 });
});
