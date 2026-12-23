import { expect, test } from '@playwright/test';
import { prepareGabinet as prepare, choosePatient } from '../support/gabinet-patient-fixture.mjs';

// P-TEMPO-WIEK-KOSTNY (zlecenie właściciela 2026-12-01). Ocena tempa wzrastania PRO
// zależy od wieku kostnego wizyty. Zmiana wieku kostnego przelicza ją od razu, także w edycji
// zapisanej wizyty z odtworzoną historią wzrastania, a „Zakończ wizytę” zapisuje ocenę zgodną
// z wpisanym wiekiem kostnym. Scenariusze tego pliku dotyczą edycji zapisanej wizyty (jak tabela
// P-TEMPO-WIEK-KOSTNY w ALGORITHMS.md); nowej wizyty z bieżącym wzrostem tu nie sprawdzamy.
// Wyłącznie fikcyjny sejf i prawdziwe przyciski Gabinetu.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(240_000);

// Lustro pól (custom-fixes.js) rozsyła zdarzenia change ok. 3,2 s po otwarciu wizyty i przy okazji
// przelicza wzrastanie PRO. Scenariusz „po lustrze” czeka dłużej, żeby nie ono przeliczało.
const AFTER_MIRROR_MS = 4500;

async function openGrowthData(frame) {
  await frame.locator('#vhomeGrowthExpand').click();
  const dialog = frame.locator('#vhomeGrowthDialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  return dialog;
}

async function setBoneAge(frame, header, value) {
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  const dialog = await openGrowthData(frame);
  const bone = dialog.locator('[data-growth-field="advBoneAge"]');
  await expect(bone).toBeEditable();
  await bone.fill(value);
  await dialog.locator('.vhome-dialog-apply').click();
  await expect(dialog).toBeHidden();
}

async function activeTempo(frame) {
  return frame.evaluate(() => ({
    bone: document.getElementById('advBoneAge').value,
    basic: Object.hasOwn(window, 'basicGrowthData'), tempo: window.advancedGrowthData?.tempo?.normLabel ?? null,
  }));
}

async function finishVisit(frame, header, patientId) {
  await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, patientId)).toBe('browse');
}

async function savedVisit(frame, patientId, visitId) {
  return frame.evaluate(async ({ id, visit }) => {
    const row = (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visit);
    return { bone: row?.payload?.advanced?.boneAgeYears ?? null, basic: Object.hasOwn(row.payload, 'growthBasic'), tempo: row.payload.advanced?.data?.tempo?.normLabel ?? null };
  }, { id: patientId, visit: visitId });
}

async function editVisit(frame, header, patientId) {
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByRole('button', { name: /^Edytuj wizytę z / }).click();
  await frame.waitForFunction(id => window.VildaHomeEncounter.state(id).mode === 'edit', patientId, { timeout: 0 });
  return frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, patientId);
}

// Zapisana wizyta z wiekiem kostnym 11,5 roku, otwarta ponownie do edycji.
// Od #1363 (P-TEMPO-DATY) tempo wymaga bieżącego wzrostu wizyty: nowa wizyta bez pomiaru nie ma
// tempa, a ostatni wiersz historii nie zastępuje bieżącego pomiaru. Wiek kostny trafia więc do
// zapisanej wizyty z pomiarem (13 lat, 158 cm). Jej para z pomiarem w wieku 12 lat (153 cm) nie
// zależy od dnia przebiegu testu.
async function savedVisitInEdit(page) {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  const visitId = await editVisit(frame, header, ids.a);
  await setBoneAge(frame, header, '11.5');
  await expect.poll(() => activeTempo(frame)).toMatchObject({ basic: false, tempo: expect.stringContaining('11 lat 6 mies.') });
  await finishVisit(frame, header, ids.a);
  expect(await savedVisit(frame, ids.a, visitId)).toMatchObject({basic: false, tempo: expect.stringContaining('11 lat 6 mies.')});
  expect(await editVisit(frame, header, ids.a)).toBe(visitId);
  return { frame, header, patientId: ids.a, visitId };
}

test('edycja po lustrze pól: nowy wiek kostny od razu w ocenie tempa i w zapisanej wizycie', async ({ page }) => {
  const { frame, header, patientId, visitId } = await savedVisitInEdit(page);
  await page.waitForTimeout(AFTER_MIRROR_MS);
  await setBoneAge(frame, header, '12');
  // Bez czekania na lustro: przeliczenie wynika ze zmiany wieku kostnego.
  expect(await activeTempo(frame)).toMatchObject({ bone: '12', basic: false, tempo: expect.stringContaining('wieku kostnego 12 lat') });
  await finishVisit(frame, header, patientId);
  expect(await savedVisit(frame, patientId, visitId)).toMatchObject({ bone: 12, basic: false, tempo: expect.stringContaining('wieku kostnego 12 lat') });
});

test('szybkie „Zakończ wizytę” zaraz po zmianie wieku kostnego kończy wizytę z aktualną oceną', async ({ page }) => {
  const { frame, header, patientId, visitId } = await savedVisitInEdit(page);
  await setBoneAge(frame, header, '12');
  await finishVisit(frame, header, patientId);
  expect(await savedVisit(frame, patientId, visitId)).toMatchObject({ bone: 12, basic: false, tempo: expect.stringContaining('wieku kostnego 12 lat') });
});

test('zmiana formularza w trakcie odczytu zapisu: wizyta zostaje otwarta z komunikatem, nie po cichu', async ({ page }) => {
  const { frame, header, patientId } = await savedVisitInEdit(page);
  await setBoneAge(frame, header, '12');
  // Lekarz poprawia wiek kostny, zanim „Zakończ wizytę” odczyta zapisaną wersję wizyty.
  const hooked = await frame.evaluate(() => {
    const vault = window.VildaVault, original = vault.getPatientVisits;
    let armed = true;
    try {
      vault.getPatientVisits = async function (...args) {
        const rows = await original.apply(this, args);
        if (armed) {
          armed = false;
          const field = document.getElementById('advBoneAge');
          field.value = '12.5';
          field.dispatchEvent(new Event('input', { bubbles: true }));
          field.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return rows;
      };
    } catch (_) { return false; }
    return vault.getPatientVisits !== original;
  });
  expect(hooked, 'odczyt wizyt można przechwycić w teście').toBe(true);
  await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect(frame.getByRole('status').filter({ hasText: 'Wizyta pozostaje otwarta' })).toBeVisible();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, patientId)).toBe('edit');
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
});
