// P-GH-DO-KARTY, etap 1 na telefonie (powłoka app.html z dolnym menu): okno wyboru rodzaju leczenia leży nad dolnym
// menu, strona nie przewija się w bok, a wybór GH przewija do sekcji GH i daje jej fokus (także po dotknięciu).
// Osoby i punkty leczenia są fikcyjne.
import { expect, test } from '@playwright/test';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

const NATIVE = '.vhome-native-patient-card';
const TREATMENT = `${NATIVE} [data-treatment-root]`;
const CHOOSER = '#vhomePatientTreatmentChooser';
const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(240_000);

async function setup(page, payload) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  let id = fixture.ids.a;
  if (payload) id = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, payload);
  await openPatientOverview(fixture.frame, id);
  const frame = fixture.frame;
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  // P-LECZENIE-WARIANT-A: „Dodaj leczenie” jest widocznym przyciskiem tylko u pacjenta bez zapisów; u leczonego — w menu „⋯”.
  await expect(frame.locator(TREATMENT)).not.toHaveAttribute('aria-busy', 'true');
  await expect(frame.locator(`${TREATMENT} .vpt-dx-line`)).toBeVisible();
  return { ...fixture, id };
}
async function dockTop(page) {
  const dock = page.locator('#mobileBottomDock');
  await expect(dock, 'kontrola dodatnia: dolne menu powłoki jest na ekranie').toBeVisible();
  return dock.evaluate(node => node.getBoundingClientRect().top);
}
async function frameOffset(frame) {
  const element = await frame.frameElement();
  return element.evaluate(node => node.getBoundingClientRect().top);
}

test('telefon: okno wyboru leży nad dolnym menu i mieści się bez przewijania w bok', async ({ page }) => {
  const { frame } = await setup(page);
  await expect(frame.locator(`${TREATMENT} .vpt-no-therapy [data-treatment-action="new-therapy"]`)).toBeEnabled();
  const top = await dockTop(page), offset = await frameOffset(frame);
  await frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`).tap();
  const chooser = frame.locator(CHOOSER); await expect(chooser).toBeVisible();
  await expect(chooser.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' })).toBeFocused();
  const box = await chooser.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: innerWidth,
      scroll: document.documentElement.scrollWidth - innerWidth, inner: node.scrollWidth - node.clientWidth };
  });
  expect(box.bottom + offset, `dół okna (${Math.round(box.bottom + offset)}) nad dolnym menu (${Math.round(top)})`).toBeLessThanOrEqual(top + 1);
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.left).toBeGreaterThanOrEqual(0); expect(box.right).toBeLessThanOrEqual(box.width + 1);
  expect(box.scroll).toBeLessThanOrEqual(1); expect(box.inner).toBeLessThanOrEqual(1);
  await chooser.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).tap();
  await expect(chooser).toHaveCount(0);
  const section = frame.locator(GH);
  await expect(section).toBeFocused();
  const placed = await section.evaluate(node => { const rect = node.getBoundingClientRect(); return { top: rect.top, height: innerHeight }; });
  expect(placed.top).toBeGreaterThanOrEqual(0); expect(placed.top).toBeLessThan(placed.height / 2);
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await section.getByRole('button', { name: 'Anuluj', exact: true }).tap();
  await expect(frame.locator(`${TREATMENT} [data-treatment-action="new-therapy"]`)).toBeFocused();
});

test('telefon: pacjent leczony ma sekcję GH z dzisiejszym panelem bez przewijania w bok', async ({ page }) => {
  const patient = fictionalPatient({ firstName: 'Jan-Telefon', age: 10, height: 139, weight: 30.2 });
  patient.ghTherapyPoints = [{ id: 'fictional-tel-gh', type: 'start', ageYears: 9, ageMonths: 0, weight: 24.7, height: 128,
    drug: 'Omnitrope 10 mg', program: 'SNP', dose: 0.7 / 24.7, doseAbs: 0.7, doseUnit: 'mg/kg/d' }];
  const { frame } = await setup(page, patient);
  const section = frame.locator(GH);
  await expect(section).toBeVisible();
  await expect(section.locator('.vilda-kg-karta').getByRole('tab', { name: 'Przegląd', exact: true })).toBeVisible();
  // 5a (E5 6): bez „Przejdź do DocPro” — sekcja leczonego pacjenta nie ma stopki; dawkę liczy zakładka „Wydanie leku”.
  await expect(section.getByRole('link', { name: 'Przejdź do DocPro' })).toHaveCount(0);
  await expect(section.locator('.vpt-gh-footer')).toHaveCount(0);
  await expect(section.locator('.vilda-kg-karta').getByRole('tab', { name: 'Wydanie leku', exact: true })).toBeVisible();
  // P-GH-DO-KARTY etap 4a (rata 2): blok „Punkty leczenia” w układzie telefonu (wiersze dwulinijkowe) — w zakładce
  // „Punkty leczenia” karty GH (decyzje właściciela 2026-12-09).
  await section.locator('.vilda-kg-karta').getByRole('tab', { name: 'Punkty leczenia', exact: true }).tap();
  await expect(section.locator('.vpt-ghp tbody tr')).toHaveCount(1);
  await expect(section.locator('.vpt-ghp thead')).toBeHidden();
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  expect(await section.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});
