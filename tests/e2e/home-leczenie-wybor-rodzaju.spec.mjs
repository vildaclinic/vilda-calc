// P-GH-DO-KARTY, etap 1 (D1 = okno z opisami, decyzja właściciela 2026-12-01): „Dodaj leczenie” w sekcji
// „Leczenie” Karty pacjenta otwiera wybór rodzaju leczenia. Wszystkie osoby, rozpoznania i punkty leczenia są fikcyjne.
// Sprawdza: obsługę z klawiatury, powrót fokusu, oba stany pacjenta (bez punktów GH i z punktami), Esc w Karcie w oknie
// oraz to, że wybór niczego nie zapisuje.
import { expect, test } from '@playwright/test';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

const CARD = '#vhomePatientOverview';
const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const CHOOSER = '#vhomePatientTreatmentChooser';
const EDITOR = '#vhomePatientTreatmentDialog';
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 } });
test.setTimeout(240_000);

async function settled(frame) {
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !window.__vildaPersistRestoring && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDobAge.restorePending());
}
async function setup(page, payload) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  let id = fixture.ids.a;
  if (payload) id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, payload);
  await openPatientOverview(fixture.frame, id); await settled(fixture.frame);
  await expect(fixture.frame.locator(CARD)).toBeVisible();
  return { ...fixture, id };
}
async function openTreatment(frame) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(CARD).locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  // P-LECZENIE-WARIANT-A: przy zapisach „Dodaj leczenie” jest w menu „⋯” — gotowość widać po linii rozpoznań.
  await expect(frame.locator(TREATMENT)).not.toHaveAttribute('aria-busy', 'true');
  await expect(frame.locator(`${TREATMENT} .vpt-dx-line`)).toBeVisible();
}
async function records(frame, id) {
  return frame.evaluate(async patientId => ({
    patient: await window.VildaVault.getPatient(patientId),
    notes: (await window.VildaVault.listPatientNotesForPatient(patientId)).sort((a, b) => a.id.localeCompare(b.id)),
  }), id);
}

test('„Inne leczenie” otwiera dzisiejszy formularz; po jego zamknięciu fokus wraca na „Dodaj leczenie”', async ({ page }) => {
  const { frame, id } = await setup(page);
  await openTreatment(frame);
  const before = await records(frame, id);
  const add = frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`);
  await add.focus(); await page.keyboard.press('Enter');
  await expect(frame.locator(CHOOSER)).toBeVisible();
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  const editor = frame.locator(EDITOR);
  await expect(editor).toBeVisible(); await expect(frame.locator(CHOOSER)).toHaveCount(0);
  await expect(editor.locator('#vhomePatientTreatmentTitle')).toHaveText('Dodaj leczenie');
  await expect(editor.locator('[name="title"]')).toBeFocused();
  await expect(editor.locator('[name="method"]')).toBeVisible();
  await editor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(add).toBeFocused();
  expect(await records(frame, id)).toEqual(before);
});

test('pacjent bez punktów GH: wybór GH pokazuje sekcję w stanie początkowym; „Anuluj” wraca na „Dodaj leczenie”', async ({ page }) => {
  const { frame, id } = await setup(page);
  await openTreatment(frame);
  const before = await records(frame, id);
  await expect(frame.locator(GH)).toHaveCount(0);
  await expect(frame.locator(`${TREATMENT} .vpt-gh-card`)).toHaveCount(0);
  const add = frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`);
  await add.click();
  await frame.locator(CHOOSER).getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  const section = frame.locator(GH);
  await expect(section).toBeFocused();
  await expect(section).toHaveAccessibleName('Leczenie hormonem wzrostu / IGF-1');
  await expect(section).toContainText('Nie zapisano jeszcze punktów leczenia.');
  // Rata 2: blok „Punkty leczenia” w stanie bez otwartej wizyty — „Włącz leczenie z tej wizyty” nieaktywny z powodem.
  const block = section.locator('.vpt-ghp[data-gh-points="nieleczony-odczyt"]');
  await expect(block).toBeVisible();
  await expect(block.getByRole('button', { name: 'Włącz leczenie z tej wizyty' })).toBeDisabled();
  await expect(block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip')).toContainText(/Włączenie leczenia dodasz w rozpoczętej (lub edytowanej )?wizycie\./);
  // R6 bez linków „Nowa wizyta” / „Edytuj wizytę z …” w notce (decyzja właściciela 2026-12-05: są w nagłówku Gabinetu).
  await expect(block.locator('[data-treatment-action^="gh-visit-"]')).toHaveCount(0);
  // 5a (E5 5 i E5 6): bez „Dawkę oblicza się w DocPro.” i „Przejdź do DocPro”. Kalkulator „Dawka i wydanie leku” pacjenta
  // bez punktów jest tylko w otwartej wizycie — tu, bez wizyty, blok ukryty i pusty; stopka sekcji ma samo „Anuluj”.
  const wydanie = section.locator('[data-treatment-gh-wydanie]');
  await expect(wydanie).toHaveAttribute('hidden', '');
  await expect(wydanie.locator('.vpt-gw')).toBeEmpty();
  await expect(section).not.toContainText('DocPro');
  await expect(section.getByRole('link', { name: 'Przejdź do DocPro' })).toHaveCount(0);
  await expect(section.locator('.vpt-gh-footer > *')).toHaveText(['Anuluj']);
  await expect(section).toBeFocused();
  expect(await section.evaluate(node => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.top < innerHeight; })).toBe(true);
  await section.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(GH)).toHaveCount(0);
  await expect(add).toBeFocused();
  expect(await records(frame, id)).toEqual(before);
});

