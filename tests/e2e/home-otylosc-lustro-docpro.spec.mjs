// P-OTYLOSC-DO-KARTY, etap 4, PR B: lista leczenia otyłości w wizycie, gdy w tej samej wizycie pracuje się w DocPro.
//   • zapis starszej wizyty z DocPro zmienia tylko jej listę; listy pacjentów i żółta linia w Karcie zostają,
//   • przejście do DocPro i powrót nie oznacza wizyty jako zmienionej,
//   • lek z przycisku „Ustaw” (jest tylko na liście, nie w dzienniku) zostaje po „Zakończ wizytę” na Start (reguła L4).
// Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { CHWILA, LEK_Z_NOTATKI, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { KONTYNUACJA, STARSZA, ZAKONCZENIE, doLeczenia, linia, otworzOstatnia, otworzZDnia, starszaWizyta, tryb, wSejfie, wpis, wskaznik, zakoncz } from '../support/otylosc-lustro.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

async function doDocPro(page) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && window.VildaDocproStatePersistence?.isReady(), null, { timeout: 60_000 });
  await useSavedFixturePlan(docpro);
  const potwierdz = docpro.locator('#professionalConfirmBtn'), przelacznik = docpro.locator('#toggleObesityTherapy');
  await expect(async () => { // pytanie o uprawnienia pojawia się po odtworzeniu strony
    if (await potwierdz.isVisible()) await potwierdz.click();
    if (!(await docpro.locator('#obesityCard').isVisible())) await przelacznik.click({ timeout: 2000 });
    if (!(await docpro.locator('#obesityMonitorSection').isVisible())) await docpro.locator('#obesityTabMonBtn').click({ timeout: 2000 });
    await expect(docpro.locator('#obesityMonitorSection')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 60_000 });
  return docpro;
}
/** Powrót na Start: najpierw ekran „Rozpocznij pracę”, stamtąd do otwartej wizyty. */
async function doStart(page, frame) {
  await (await visibleChromeMenu(page)).locator('a[href="index.html"]').click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  const wroc = frame.getByRole('button', { name: 'Wróć do wizyty', exact: true }), naglowek = frame.locator('#vhomeGabinetHeader');
  await expect(wroc.or(naglowek).filter({ visible: true }).first()).toBeVisible();
  if (await wroc.isVisible()) await wroc.click();
  await expect(naglowek).toBeVisible();
}
const leki = (ramka) => ramka.evaluate(() => (window.obesityTherapyPoints || []).map((p) => p.drug));

test('lek z „Ustaw” zostaje w wizycie, w DocPro i na liście leku po „Zakończ wizytę” na Start', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const bezLeku = OTYLOSC.map((p) => ({ ...p, drug: '', substance: '' }));
  const { frame, id } = await otworz(page, nastolatek({ otylosc: bezLeku }), { przed: LEK_Z_NOTATKI });
  await wpis(frame, id, { ...ZAKONCZENIE, type: 'continue', drug: '', substance: '' });
  await otworzOstatnia(frame, id);
  let docpro = await doDocPro(page);
  await expect.poll(() => leki(docpro), { timeout: 30_000 }).toEqual(['', '', '', '']);
  await docpro.getByRole('button', { name: 'Ustaw', exact: true }).click();
  await expect.poll(() => leki(docpro)).toHaveLength(4);
  const zLekiem = await leki(docpro);
  expect(new Set(zLekiem).size).toBe(1);
  expect(zLekiem[0]).toMatch(/^Wegovy/);
  await page.waitForTimeout(1500); // odczyt dziennika w monitorze
  await doStart(page, frame);
  await zakoncz(frame, id);
  const wZapisie = () => frame.evaluate(async (pid) => (await window.VildaVault.getNewestSnapshot(pid)).payload.obesityTherapyPoints.map((p) => p.drug), id);
  expect(await wZapisie()).toEqual(zLekiem);
  await otworzOstatnia(frame, id);
  expect(await leki(frame)).toEqual(zLekiem);
  docpro = await doDocPro(page);
  await expect.poll(() => leki(docpro), { timeout: 30_000 }).toEqual(zLekiem);
  await doStart(page, frame);
  await zakoncz(frame, id);
  expect(await wZapisie()).toEqual(zLekiem);
  const wegovy = await frame.evaluate(async (pid) => {
    const V = window.VildaVault, n = await V.getNewestSnapshot(pid), p = n.payload.obesityTherapyPoints.at(-1), klucz = window.ObesityResponseCriteria.resolveDrug(p.drug, p.substance).drugKey;
    return { klucz, jest: (await V.previewPatientListRule({ type: 'obesity', drugKey: klucz, scope: 'active' })).patientIds.includes(pid) };
  }, id);
  expect(wegovy).toEqual({ klucz: 'wegovy', jest: true });
});

test('„Ustaw” w DocPro, a dopiero potem pierwszy wpis w Karcie: lek dawnych punktów zostaje po „Zakończ wizytę”', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const bezLeku = OTYLOSC.map((p) => ({ ...p, drug: '', substance: '' }));
  const { frame, id } = await otworz(page, nastolatek({ otylosc: bezLeku }), { przed: LEK_Z_NOTATKI });
  await otworzOstatnia(frame, id);
  const docpro = await doDocPro(page);
  await docpro.getByRole('button', { name: 'Ustaw', exact: true }).click();
  await expect.poll(async () => (await leki(docpro)).filter(Boolean)).toHaveLength(3);
  await page.waitForTimeout(1500); // odczyt dziennika w monitorze
  await doStart(page, frame);
  // Wpis przenosi dawne punkty zapisu do dziennika bez leku, bo zapisana wizyta go jeszcze nie zna.
  await wpis(frame, id, { ...KONTYNUACJA, drug: '', substance: '' });
  await zakoncz(frame, id);
  const po = await frame.evaluate(async (pid) => {
    const V = window.VildaVault, jest = async (scope) => (await V.previewPatientListRule({ type: 'obesity', drugKey: 'wegovy', scope })).patientIds.includes(pid);
    return { lista: (await V.getNewestSnapshot(pid)).payload.obesityTherapyPoints.map((p) => [p.dateISO, /^Wegovy/.test(p.drug)]), ever: await jest('ever'), active: await jest('active') };
  }, id);
  // Nowa Kontynuacja jest bez leku: „aktualnie, lek Wegovy” kończy się zgodnie z ustaleniem 11, a „kiedykolwiek” zostaje.
  expect(po).toEqual({ lista: [...OTYLOSC.map((p) => [p.dateISO, true]), ['2026-12-01', false]], ever: true, active: false });
});

test('przejście do DocPro i powrót nie zmienia wizyty; zapis starszej z DocPro zostawia listy pacjentów i linię', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }), { przed: starszaWizyta });
  await wpis(frame, id, ZAKONCZENIE);
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  await doDocPro(page);
  await page.waitForTimeout(3000);
  await doStart(page, frame);
  await expect.poll(() => wskaznik(frame), { timeout: 15_000 }).toBe('saved');
  await otworzZDnia(frame, id, '2026-09-18');
  await doLeczenia(frame);
  const tekst = STARSZA.replace('24.11.2026', '02.12.2026');
  await expect(linia(frame)).toHaveText(tekst);
  const przed = await wSejfie(frame, id), docpro = await doDocPro(page);
  await expect.poll(() => docpro.evaluate(() => window.obesityTherapyPoints.length), { timeout: 30_000 }).toBe(4); // DocPro czyta dziennik jak dotąd
  await docpro.waitForFunction(() => window.parent.VildaShell.captureHomeVisitWriter(window), null, { timeout: 15_000 });
  expect(await docpro.evaluate((i) => window.parent.VildaShell.captureHomeVisitWriter(window).home.VildaHomeEncounter.save(i, window), id)).toBe(true);
  await doStart(page, frame);
  await doLeczenia(frame);
  await expect(linia(frame)).toHaveText(tekst);
  const po = await wSejfie(frame, id), dawna = (s) => s.wizyty.find((w) => w.data === '2026-09-18');
  expect(po.leczony).toBe(true);
  expect(dawna(po).rev).toBe(dawna(przed).rev + 1);
  expect(dawna(po).lista).toContain('end 2026-12-01');
  expect(po.wizyty.filter((w) => w !== dawna(po))).toEqual(przed.wizyty.filter((w) => w !== dawna(przed)));
});
