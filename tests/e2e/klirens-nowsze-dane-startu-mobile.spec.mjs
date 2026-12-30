import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient } from '../support/centile-live-fixture.mjs';
import { INNA, pokaz, pola, wpisz, zapiszZMenu, zKreatynina } from '../support/klirens-nowsze-dane.mjs';
import { planPaneluPrzyStarcie } from '../support/plan-panelu-przy-starcie.mjs';

// P-KLIRENS-NOWSZE-DANE, P-KLIRENS-INNA-OSOBA na telefonie: zapis z wysuwanego menu. Dane fikcyjne.
test.use({ reducedMotion: 'reduce', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.setTimeout(240_000);

test('telefon, Free: pierwszy zapis innej osoby na Starcie nie omija pytania i nie wiąże z nią cudzej kreatyniny', async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => { pytania.push(okno.message()); void okno.accept(); });
  const { start, klirens } = await zKreatynina(page);
  await wpisz(start, { lastName: 'Zmyślona', firstName: 'Ewa', ...INNA });
  await zapiszZMenu(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 20_000 }).toBeTruthy();
  const id = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  // Już ta pierwsza wizyta nie ma kreatyniny poprzedniej osoby.
  expect(await start.evaluate(async patient => (await window.VildaVault.getPatientVisits(patient)).map(v =>
    [v.payload.user.age, v.payload.clcr?.inputs?.Scr || '']), id)).toEqual([[60, '']]);
  await pokaz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  await pola(klirens, { ...INNA, fullName: 'Zmyślona Ewa', Scr: '' });
  await pokaz(page, 'start');
  await zapiszZMenu(page);
  await expect.poll(() => start.evaluate(async patient => (await window.VildaVault.getPatientVisits(patient)).map(v =>
    [v.payload.user.age, v.payload.clcr?.inputs?.Scr || '']), id), { timeout: 20_000 }).toEqual([[60, '']]);
  await pokaz(page, 'klirens');
  expect(pytania).toHaveLength(1);
});

test('telefon, PRO: korekta pomiaru zapisanej wizyty przechodzi przez Klirens i DocPro do zapisu', async ({ page }) => {
  await planPaneluPrzyStarcie(page, ['kalkulator-klirens.html', 'docpro.html']);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await loadPatient(start, ids.a, 'restore');
  const klirens = await pokaz(page, 'klirens', { pro: true });
  await pola(klirens, { age: '13', height: '158', weight: '46' });
  await wpisz(klirens, { formulaPicker: 'ckid_u25', Scr: '0.6' });
  await expect(klirens.locator('#clcrInfo')).toContainText('107');
  await pokaz(page, 'start');
  await wpisz(start, { weight: '37', height: '147' });
  await pokaz(page, 'klirens', { pro: true });
  await pola(klirens, { height: '147', weight: '37', Scr: '0.6' });
  await expect(klirens.locator('#clcrInfo')).toContainText('100');
  await pola(await pokaz(page, 'docpro'), { height: '147', weight: '37' });
  await pokaz(page, 'start');
  await pola(start, { height: '147', weight: '37' });
  await zapiszZMenu(page);
  await expect.poll(() => start.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(v =>
    [v.rev, v.payload.user.height, v.payload.user.weight, v.payload.clcr?.inputs?.weight, v.payload.clcr?.inputs?.Scr]), ids.a),
  { timeout: 20_000 }).toEqual([[1, 147, 37, '37', '0.6']]);
});
