// P-GH-DO-KARTY, etap 1 (D1 = okno z opisami, decyzja właściciela 2026-12-01): „Dodaj leczenie” w sekcji
// „Leczenie” Karty pacjenta otwiera wybór rodzaju leczenia. Wszystkie osoby, rozpoznania i punkty leczenia są fikcyjne.
// Sprawdza: obsługę z klawiatury, powrót fokusu, oba stany pacjenta (bez punktów GH i z punktami), Esc w Karcie w oknie
// oraz to, że wybór niczego nie zapisuje.
import { expect, test } from '@playwright/test';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { treatmentMenuAction } from '../support/leczenie-dzialania.mjs';

const CARD = '#vhomePatientOverview';
const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';
const DIALOG = '.vilda-auth-card[role="dialog"]:has(.vhome-native-patient-card)';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const CHOOSER = '#vhomePatientTreatmentChooser';
const EDITOR = '#vhomePatientTreatmentDialog';
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 } });
test.setTimeout(240_000);

function ghPatient({ closed = false } = {}) {
  const patient = fictionalPatient({ firstName: 'Jan-Wybor', age: 10, height: 139, weight: 30.2 });
  patient.ghTherapyPoints = [
    { id: 'fictional-wybor-gh-1', type: 'start', ageYears: 9, ageMonths: 0, weight: 24.7, height: 128,
      drug: 'Omnitrope 10 mg', program: 'SNP', dose: 0.7 / 24.7, doseAbs: 0.7, doseUnit: 'mg/kg/d' },
    { id: 'fictional-wybor-gh-2', type: closed ? 'end' : 'continue', ageYears: 9, ageMonths: 6, weight: 26, height: 132,
      drug: 'Omnitrope 10 mg', program: 'SNP', dose: 0.78 / 26, doseAbs: 0.78, doseUnit: 'mg/kg/d' },
  ];
  patient.obesityTherapyPoints = [{ id: 'fictional-wybor-ob', type: 'start', ageYears: 9, ageMonths: 0,
    weight: 40, height: 128, drug: 'Wegovy', substance: 'semaglutyd', dose: '0,5 mg', dateISO: '2026-01-15' }];
  return patient;
}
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
async function focusedName(frame) {
  return frame.evaluate(() => {
    const node = document.activeElement;
    return node?.closest('[data-treatment-module]')?.dataset.treatmentModule || node?.dataset.treatmentAction || node?.getAttribute('aria-label') || node?.tagName;
  });
}

test('wybór z klawiatury: okno z nazwą, fokus na pierwszej pozycji, fokus w oknie, Esc wraca na „Dodaj leczenie”', async ({ page }) => {
  const { frame, id } = await setup(page);
  await openTreatment(frame);
  const before = await records(frame, id);
  const add = frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`);
  await expect(add).toHaveAttribute('aria-haspopup', 'dialog');
  await add.focus(); await page.keyboard.press('Enter');
  const chooser = frame.getByRole('dialog', { name: 'Wybierz rodzaj leczenia' });
  await expect(chooser).toBeVisible();
  await expect(chooser).toHaveAttribute('aria-modal', 'true');
  await expect(chooser.locator('.vpt-chooser-owner')).toHaveText(/Fikcyjn/);
  const gh = chooser.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' });
  await expect(gh).toBeFocused();
  // P-GH-DO-KARTY etap 4a (rata 2): pierwszy punkt kursu dodaje się w Karcie, w rozpoczętej wizycie.
  await expect(gh).toHaveAccessibleDescription('Program lekowy · Włączenie leczenia w rozpoczętej wizycie');
  await expect(chooser.getByRole('button', { name: 'Inne leczenie', exact: true }))
    .toHaveAccessibleDescription('Wpis ręczny: nazwa leczenia, metoda, preparat i dawka');
  // Tab and Shift+Tab cycle inside the window only.
  const order = [];
  // P-OTYLOSC-DO-KARTY, etap 2: „Leczenie otyłości” między GH a „Innym leczeniem”.
  for (let step = 0; step < 5; step += 1) { await page.keyboard.press('Tab'); order.push(await focusedName(frame)); }
  expect(order).toEqual(['otylosc', 'other', 'Zamknij wybór leczenia', 'gh-igf', 'otylosc']);
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  expect(await focusedName(frame)).toBe('Zamknij wybór leczenia');
  await expect(chooser.getByRole('button', { name: 'Leczenie otyłości', exact: true })).toHaveAccessibleDescription('Lek i kontrole masy · Włączenie na razie w DocPro');
  await page.keyboard.press('Escape');
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect(frame.locator(NATIVE)).toBeVisible();
  // Close button behaves the same way.
  await page.keyboard.press('Enter'); await expect(chooser).toBeVisible();
  await chooser.getByRole('button', { name: 'Zamknij wybór leczenia' }).click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0); await expect(add).toBeFocused();
  expect(await records(frame, id)).toEqual(before);
});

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

test('pacjent leczony: sekcja GH od wejścia z dzisiejszym panelem, pozycja na liście leczeń i opis stanu w oknie', async ({ page }) => {
  const { frame, id } = await setup(page, ghPatient());
  await openTreatment(frame);
  const before = await records(frame, id);
  const section = frame.locator(GH);
  await expect(section).toBeVisible();
  await expect(section).toHaveAccessibleName('Leczenie hormonem wzrostu (rhGH)');
  await expect(section.locator('.vpt-heading .vpt-meta')).toHaveText('Program lekowy SNP · od 9 l. 0 mies. · 2 punkty leczenia');
  const panel = section.locator('.vilda-kg-karta');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('tab', { name: 'Przegląd', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.locator('.vilda-gh-summary-head')).toBeHidden();
  // 5a (E5 6): bez „Przejdź do DocPro” — sekcja pacjenta z punktami nie ma stopki (dawkę liczy „Wydanie leku” w Karcie).
  await expect(section.getByRole('link', { name: 'Przejdź do DocPro' })).toHaveCount(0);
  await expect(section.locator('.vpt-gh-footer')).toHaveCount(0);
  // Etap 3: blok „Dawka i wydanie leku” zamiast stopki „Dawkę oblicza się w DocPro.” — w zakładce „Wydanie leku” karty GH
  // (decyzje właściciela 2026-12-09, makieta Z1–Z6); moduł bloku wczytuje się przy pokazaniu zakładki.
  await panel.getByRole('tab', { name: 'Wydanie leku', exact: true }).click();
  await expect(section.locator('[data-treatment-gh-wydanie] .vpt-gw')).toContainText('Dawka i wydanie leku');
  await expect(section).not.toContainText('Dawkę oblicza się w DocPro.');
  // Rata 2: blok „Punkty leczenia” w swojej zakładce — tylko odczyt, bez otwartej wizyty.
  await panel.getByRole('tab', { name: 'Punkty leczenia', exact: true }).click();
  await expect(section.locator('.vpt-ghp[data-gh-points="odczyt"] tbody tr')).toHaveCount(2);
  // Today's panel switch keeps working inside the section.
  await panel.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(panel.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  // P-OTYLOSC-DO-KARTY, etap 2: the obesity card has its own section and place on the list; GH is selected first.
  const obesity = frame.locator(`${TREATMENT} [data-treatment-module="otylosc"]`), tabs = frame.locator(`${TREATMENT} .vpt-switcher [role="tab"]`);
  await expect(tabs).toHaveText(['rhGH· aktywne', 'Wegovy· aktywne']);
  await expect(obesity).toBeHidden();
  await expect(obesity.locator('.vilda-kg-karta')).toHaveCount(0);
  await tabs.nth(1).click();
  await expect(obesity.locator('.vilda-ko-karta')).toBeVisible(); await expect(section).toBeHidden();
  await tabs.nth(0).click();
  await expect(section).toBeVisible(); await expect(obesity).toBeHidden();
  // Therapies derived from points, without a stored episode. P-LECZENIE-WARIANT-A: no tile with „Przebieg”;
  // state and start age stand in the section heading; „Dodaj leczenie” is in the „⋯” menu.
  await expect(frame.locator(`${TREATMENT} .vpt-gh-card`)).toHaveCount(0);
  await expect(section.locator('.vpt-title-row .vpt-badge')).toHaveText('Aktywne');
  await treatmentMenuAction(frame, TREATMENT, 'new-therapy');
  const option = frame.locator(CHOOSER).getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' });
  await expect(option).toHaveAccessibleDescription('Aktywne · pokaż przebieg leczenia');
  await option.click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  await expect(section).toBeFocused();
  const state = await frame.evaluate(async patientId => {
    const scope = window.VildaPatientTreatmentStore.createScope({ vault: window.VildaVault, patientId, isCurrent: () => true });
    try { return await scope.read(); } finally { scope.dispose(); }
  }, id);
  expect(state.episodes).toEqual([]); expect(state.diagnoses).toEqual([]);
  expect(await records(frame, id)).toEqual(before);
});

test('pacjent po Zakończeniu leczenia GH: stan „Zakończone” na liście i w oknie wyboru', async ({ page }) => {
  const { frame } = await setup(page, ghPatient({ closed: true }));
  await openTreatment(frame);
  await expect(frame.locator(`${GH} .vpt-title-row .vpt-badge`)).toHaveText('Zakończone');
  await treatmentMenuAction(frame, TREATMENT, 'new-therapy');
  await expect(frame.locator(CHOOSER).getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }))
    .toHaveAccessibleDescription('Zakończone · pokaż przebieg leczenia');
});

test('Karta w oknie: Esc zamyka tylko okno wyboru, nie okno Karty', async ({ page }) => {
  const { frame, id } = await setup(page, ghPatient());
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeHidden();
  await frame.evaluate(patientId => window.VildaAuthUI.showPatientCard(patientId, null,
    { homePatientPresentation: true, homePatientOpenerId: 'vhomeGabinetAnalysisTab' }, { activeTab: 'treatment' }), id);
  const card = frame.locator(DIALOG); await expect(card).toBeVisible();
  const add = frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`);
  await expect(add).toBeEnabled();
  await expect(frame.locator(GH)).toBeVisible();
  await add.focus(); await page.keyboard.press('Enter');
  await expect(frame.locator(CHOOSER)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(add).toBeFocused();
});
