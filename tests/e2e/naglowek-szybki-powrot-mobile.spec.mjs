import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';

// P-NAGLOWEK-SZYBKI-POWROT: nagłówek telefonu nie gubi pacjenta, gdy po „Wróć do wizyty”
// lekarz od razu (w ciągu ok. 0,25 s) przechodzi na inny panel. Dawniej Karta pacjenta na Starcie
// odświeżała swój widok tylko przy widocznej ramce, więc przejście w tym oknie zostawiało
// `getHeaderPatient()` z `null` aż do powrotu na Start. Tylko fikcyjni pacjenci.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const LAB = 'Jednostki laboratoryjne';
const headerMode = page => page.evaluate(() => window.VildaShell.getHeaderPatient()?.mode ?? null);

test('telefon: przejście na Lab tuż po „Wróć do wizyty” zostawia w nagłówku pacjenta i otwartą wizytę', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const header = start.locator('#vhomeGabinetHeader');
  await runCardAction(start, 'start');
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await start.evaluate(() => window.saveUserData());
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Wizyta \d{2}\.\d{2} · zapisano$/u);
  const id = await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const first = await start.evaluate(() => window.VildaHomeGabinet.getHeaderPatient().firstName);
  expect(await headerMode(page)).toBe('new');

  await page.evaluate(() => window.VildaShell.navigate('lab'));
  await shellFrame(page, LAB);
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('lab');
  await expect.poll(() => headerMode(page), { message: 'na Lab nagłówek zna otwartą wizytę' }).toBe('new');

  // „Wróć do wizyty” i od razu znowu Lab — jedno zadanie przeglądarki, bez oczekiwania na Start.
  const returned = await page.evaluate(async () => {
    const back = window.VildaShell.captureVisitReturn();
    if (!back) return 'brak powrotu';
    const opened = await back.open();
    window.VildaShell.navigate('lab');
    return opened;
  });
  expect(returned).toBe(true);
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('lab');

  await expect.poll(() => page.evaluate(() => {
    const value = window.VildaShell.getHeaderPatient();
    return value && { patientId: value.patientId, mode: value.mode };
  }), { message: 'nagłówek na Lab znowu zna pacjenta i otwartą wizytę', timeout: 10_000 }).toEqual({ patientId: id, mode: 'new' });
  await expect(pill.locator('[data-header-patient-line]')).toContainText(first);
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Wizyta \d{2}\.\d{2} · zapisano$/u);

  // Okienko pacjenta (P-OKIENKO-PACJENTA-A), a nie ogólne „Status zapisu danych pacjenta”.
  await pill.click();
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
  await expect(popover).toBeVisible();
  await expect(popover).toHaveClass(/\bvsp-patient\b/u);
  await expect(popover.locator('.vsp-identity-name')).toContainText(first);
  await expect(popover.locator('[data-vsp-context]')).toHaveText(/^Nowa wizyta \d{2}\.\d{2}\.\d{4} · od \d{2}:\d{2}/u);
  await expect(popover.locator('.vsp-main-btn')).toHaveText('Wróć do wizyty');
  await pill.click();
  await expect(popover).toBeHidden();
});

test('telefon: Lab dotknięty w trakcie powrotu na Start — nagłówek i pigułka wracają z pacjentem razem', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const header = start.locator('#vhomeGabinetHeader');
  await runCardAction(start, 'start');
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await start.evaluate(() => window.saveUserData());
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Wizyta \d{2}\.\d{2} · zapisano$/u);
  const id = await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));

  await page.evaluate(() => window.VildaShell.navigate('lab'));
  await shellFrame(page, LAB);
  await expect.poll(() => headerMode(page), { message: 'na Lab nagłówek zna otwartą wizytę' }).toBe('new');

  // Start przywraca formularz po powrocie; Lab wraca, zanim to się skończy. Pomiar w jednym
  // zadaniu strony: od przejścia na Lab do chwili, gdy API i pigułka znają pacjenta.
  const result = await page.evaluate(async () => {
    const back = window.VildaShell.captureVisitReturn();
    if (!back) return null;
    const opening = Promise.resolve(back.open());
    await new Promise(resolve => { setTimeout(resolve, 100); });
    window.VildaShell.navigate('lab');
    const t0 = performance.now();
    let apiMs = null, pillMs = null;
    while (performance.now() - t0 < 10_000 && (apiMs === null || pillMs === null)) {
      await new Promise(resolve => { requestAnimationFrame(resolve); });
      const now = Math.round(performance.now() - t0);
      if (apiMs === null && window.VildaShell.getHeaderPatient()) apiMs = now;
      if (pillMs === null && document.querySelector('#vildaHeaderSaveStatus [data-header-patient-line]')?.textContent) pillMs = now;
    }
    await opening;
    return { apiMs, pillMs, route: window.VildaShell.getCurrentRoute() };
  });
  expect(result).not.toBeNull();
  expect(result.route).toBe('lab');
  expect(result.apiMs, 'API nagłówka znowu zna pacjenta').not.toBeNull();
  expect(result.pillMs, 'pigułka pokazuje pacjenta').not.toBeNull();
  expect(result.pillMs - result.apiMs, 'pigułka odświeża się razem z API, bez czekania na przypadkowe zdarzenie')
    .toBeLessThanOrEqual(500);
  expect(await page.evaluate(() => {
    const value = window.VildaShell.getHeaderPatient();
    return value && { patientId: value.patientId, mode: value.mode };
  })).toEqual({ patientId: id, mode: 'new' });
});

test('telefon po zmianie osoby pokazuje jej imię także wtedy, gdy Start zniknął przed pierwszym odczytem karty', async ({page}) => {
  const {frame:start, ids} = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  await expect(page.locator('[data-header-patient-line]').first()).toContainText('Antoni');
  const menu = start.locator('#vhomeGabinetStart');
  await start.locator('#vhomeGabinetHeader [data-start]').click();
  const office = menu.locator('[data-entry="office"]'), search = menu.getByRole('searchbox');
  await expect(office.or(search).filter({visible:true})).toBeVisible();
  if (await office.isVisible()) await office.click();
  await search.fill('Beata');
  // Leave immediately after the native selection, before Start paints the new card.
  await start.evaluate(id => {
    function picked(event) {
      if (event.detail?.patientId !== id || event.detail.source !== 'pick') return;
      document.removeEventListener('vilda:patient-loaded', picked);
      window.parent.setTimeout(() => window.parent.VildaShell.navigate('docpro'), 0);
    }
    document.addEventListener('vilda:patient-loaded', picked);
  }, ids.b);
  await menu.locator('#vgs-results').getByRole('button', {name:/Beata/}).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await shellFrame(page, 'DocPro');
  // Nowy dokument DocPro odtwarza sesję dopiero przy potwierdzonym planie w swoim dokumencie (P-PRO-HISTORY,
  // #1362). Fikcyjny plan nie ma tokenu, więc test potwierdza go sam; bez tego „growth-plan-pending”.
  await useSavedFixturePlan(docpro);
  await expect(docpro.locator('#firstName')).toHaveValue('Beata');
  await expect.poll(() => page.evaluate(() => window.VildaShell.getHeaderPatient()?.patientId),
    {timeout:15000}).toBe(ids.b);
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-patient-line]')).toContainText('Beata');
  await expect(page.locator('aside.sidebar-v2 [data-menu-patient-name]')).toContainText('Beata');
  expect(await page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('docpro');
});
