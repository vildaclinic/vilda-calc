import { expect } from '@playwright/test';
import { readyForPatient } from './centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { openPatientDocuments } from './patient-documents-ui.mjs';
import { otworzStrone, orientacja, wygenerujPdf } from './siatka-poziomo.mjs';

export async function zapisanaWizytaSiatki(page, { niemowle = false, historia = [] } = {}) {
  await otworzStrone(page);
  await readyForPatient(page);
  const id = await page.evaluate(async ({ niemowle, historia }) => {
    const user = { firstName: 'Wiktor', lastName: 'Testowy', sex: 'M', age: niemowle ? 0 : 10,
      ageMonths: niemowle ? 8 : 0, height: niemowle ? 70 : 141, weight: niemowle ? 8.2 : 33,
      measuredAtISO: new Date().toISOString().slice(0, 10) };
    const name = 'Testowy Wiktor';
    return (await window.VildaVault.savePatient({ name, user, advanced: { name, data: { name,
      sex: user.sex, currentAgeMonths: user.age * 12 + user.ageMonths, currentHeight: user.height,
      currentWeight: user.weight, measurements: historia } } }, { dedup: false })).patientId;
  }, { niemowle, historia });
  await otworzZapisanaWizyte(page, id);
  return id;
}

export async function otworzZapisanaWizyte(page, id) {
  await openPatientOverview(page, id);
  await openVisitAnalysis(page, 'restore');
  await page.getByRole('combobox', { name: 'Siatki referencyjne', exact: true }).selectOption('PALCZEWSKA');
  await page.waitForFunction(() => window.getCentileChartState().source === 'PALCZEWSKA');
}

export async function otworzWyborSiatki(page) {
  const docs = await openPatientDocuments(page);
  await docs.locator('[data-patient-documents-charts]').click();
  const charts = page.getByRole('dialog', { name: 'Generuj siatki', exact: true });
  await expect(charts).toBeVisible();
  return charts;
}

export async function ustawieniaSiatki(page) {
  const dialog = await otworzWyborSiatki(page);
  await dialog.getByRole('button', { name: 'Ustawienia publikacji i komentarze', exact: true }).click();
  return dialog;
}

export async function pdfSiatki(page, layout) {
  const dialog = await otworzWyborSiatki(page);
  await dialog.locator(`[data-chart-preset="pal-${layout}"]`).click();
  await expect(dialog.getByRole('combobox', { name: 'Układ PDF', exact: true })).toHaveValue(layout);
  const pages = await wygenerujPdf(page, () => document.querySelector('#vhomeGrowthChartsDialog .vhome-dialog-apply').click());
  return pages.map(orientacja);
}
