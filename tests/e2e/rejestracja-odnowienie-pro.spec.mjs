import { expect, test } from '@playwright/test';
import { expectShellSignIn, expectTabEnded, shellDocument } from '../support/bezczynnosc-karta.mjs';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.setTimeout(150_000);

async function chooseDiagnosis(frame, form) {
  await form.getByRole('button', { name: 'Wybierz z ICD-10', exact: true }).click();
  const picker = frame.getByRole('dialog', { name: 'Wybierz rozpoznanie', exact: true });
  await picker.getByLabel('Kod ICD-10 lub nazwa', { exact: true }).fill('Q90.9');
  await picker.locator('[data-icd10-code="Q90.9"]').click();
  await picker.getByRole('button', { name: 'Dodaj do formularza', exact: true }).click();
  await expect(form.locator('.vpt-optional-diagnosis')).toContainText('Q90.9');
}

async function registerPatient(page, { diagnosis = true, holdDiagnosis = false } = {}) {
  await fictionalCareCloud().attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await frame.locator('#vhomeGabinetStart [data-entry="new"]').click();
  const form = frame.locator('#vhomeGabinetRegistration .gb-registration-form');
  await form.getByLabel('Nazwisko', { exact: true }).fill('Fikcyjna Karta');
  await form.getByLabel('Imię', { exact: true }).fill('Lidia');
  await form.getByLabel('Pełna data urodzenia', { exact: true }).fill('17-06-2016');
  if (diagnosis) await chooseDiagnosis(frame, form);

  // Po rzeczywistym zapisie kartoteki albo rozpoznania zatrzymujemy samo
  // potwierdzenie. Do formularza wróci podczas kontroli nowego podpisu PRO.
  await frame.evaluate(holdDiagnosis => {
    const vault = window.VildaVault;
    const { savePatient, savePatientNoteOnce, getEntitlementSlotId } = vault;
    const probe = window.registrationProbe = { saves: 0, diagnoses: [] };
    const check = new Promise(resolve => { probe.releaseSlot = resolve; });
    async function holdResponse() {
      await new Promise(resolve => { probe.releaseSave = resolve; });
      probe.deliveredDuringRenewal = window.VildaProAccess.isRenewing();
    }
    vault.savePatient = async function (...args) {
      probe.saves++;
      const result = await savePatient.apply(this, args);
      probe.patientId = result.patientId;
      if (!holdDiagnosis) await holdResponse();
      return result;
    };
    vault.savePatientNoteOnce = async function (note, ...args) {
      if (note.treatmentContext?.kind !== 'diagnosis') return savePatientNoteOnce.call(this, note, ...args);
      probe.diagnoses.push({ id: note.id, patientId: note.patientId, authorized: window.VildaProAccess.hasAccess() });
      const result = await savePatientNoteOnce.call(this, note, ...args);
      if (holdDiagnosis && probe.diagnoses.length === 1 && result.saved) await holdResponse();
      return result;
    };
    vault.getEntitlementSlotId = async function (...args) {
      const slot = await getEntitlementSlotId.apply(this, args);
      if (probe.releaseSave && window.VildaProAccess.isRenewing()) {
        probe.waiting = true;
        await check;
      }
      return slot;
    };
  }, holdDiagnosis);
  await form.getByRole('button', { name: 'Dodaj pacjenta', exact: true }).click();
  await frame.waitForFunction(() => !!window.registrationProbe.releaseSave, null, { timeout: 20_000 });
  expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
  await frame.waitForFunction(() => window.registrationProbe.waiting && !window.VildaProAccess.hasAccess(),
    null, { timeout: 15_000 });
  await frame.evaluate(() => {
    window.registrationProbe.checked = window.VildaProAccess.ensureEntitled();
    window.registrationProbe.releaseSave();
  });
  await frame.waitForFunction(() => window.registrationProbe.deliveredDuringRenewal, null, { timeout: 10_000 });
  await expect(form).toHaveJSProperty('inert', true);
  expect(await frame.evaluate(() => window.registrationProbe.diagnoses.length)).toBe(holdDiagnosis ? 1 : 0);
  return { frame, form, ids };
}

for (const [title, diagnosis, holdDiagnosis] of [
  ['z rozpoznaniem ICD-10', true, false],
  ['bez rozpoznania', false, false],
  ['po ponowieniu niepotwierdzonego zapisu rozpoznania', true, true],
]) {
  test(`Dodaj pacjenta po odnowieniu PRO otwiera jedną kartotekę ${title}`, async ({ page }) => {
    const { frame, form, ids } = await registerPatient(page, { diagnosis, holdDiagnosis });
    const patientId = await frame.evaluate(() => window.registrationProbe.patientId);
    expect(await frame.evaluate(() => {
      window.registrationProbe.releaseSlot();
      return window.registrationProbe.checked;
    })).toBe(true);
    if (holdDiagnosis) {
      // Zapis się udał, lecz moduł ICD-10 nie mógł zweryfikować go bez dostępu.
      const retry = form.getByRole('button', { name: 'Ponów zapis rozpoznania', exact: true });
      await expect(retry).toBeEnabled();
      await retry.click();
    }
    await expect(form).toHaveCount(0, { timeout: 20_000 });
    const card = frame.locator('#vhomePatientOverview .vhome-native-patient-card');
    await expect(card).toHaveAttribute('data-home-patient-id', patientId, { timeout: 20_000 });
    await expect(frame.locator('#vhomeGabinetHeader')).toContainText('Lidia');
    await card.getByRole('tab', { name: 'Leczenie', exact: true }).click();
    const line = card.locator('[data-treatment-root] .vpt-dx-line');
    await expect(line).toBeVisible();
    await expect(line).toContainText(diagnosis ? 'Q90.9' : 'nie uzupełniono');

    const result = await frame.evaluate(async id => {
      const vault = window.VildaVault;
      const patients = await vault.listPatients({ strict: true });
      const notes = await vault.listPatientNotesForPatient(id);
      return {
        selected: sessionStorage.getItem('vildaCurrentPatientId'),
        patients: patients.map(row => row.patientId).sort(),
        saves: window.registrationProbe.saves,
        writes: window.registrationProbe.diagnoses,
        diagnoses: notes.filter(note => note.treatmentContext?.kind === 'diagnosis'),
      };
    }, patientId);
    expect(result.selected).toBe(patientId);
    expect(result.patients).toEqual([ids.a, ids.b, patientId].sort());
    expect(result.saves).toBe(1);
    expect(result.diagnoses).toMatchObject(diagnosis ? [{
      patientId, treatmentContext: { code: 'Q90.9', codingSystem: 'ICD-10', status: 'active' },
    }] : []);
    const write = { id: result.diagnoses[0]?.id, patientId, authorized: true };
    expect(result.writes).toEqual(holdDiagnosis ? [write, write] : diagnosis ? [write] : []);
  });
}

test('Blokada sejfu podczas odnawiania PRO zatrzymuje zapis rozpoznania i otwarcie karty', async ({ page }) => {
  const { frame } = await registerPatient(page);
  const before = await shellDocument(page);
  const patientId = await frame.evaluate(() => window.registrationProbe.patientId);
  const result = await frame.evaluate(async () => {
    const probe = window.registrationProbe;
    window.VildaVault.lock();
    probe.releaseSlot();
    const granted = await probe.checked;
    return { granted, saves: probe.saves, diagnoses: probe.diagnoses };
  });
  expect(result).toEqual({ granted: false, saves: 1, diagnoses: [] });
  await expectShellSignIn(page, before);
  await expectTabEnded(page, patientId);
  expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
});
