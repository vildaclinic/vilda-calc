import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { quiet } from '../support/gh-punkty-karta-r3.mjs';

// P-ZRODLO-18-0 — PRAWDZIWA strona, dane FIKCYJNE. Otwarcie wizyty z wieku 18 lat 0 mies. nie zmienia siatki wzrostu
// zapisanej z wizytą: Start, DocPro i Karta podają ten sam wynik. Dotąd formularz przechodził na WHO.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(240_000);

const stan = (f) => f.evaluate(() => {
  const r = window.calcPercentileStats(163, 'M', 18, 'HT');
  return { wiek: [document.getElementById('age').value, document.getElementById('ageMonths').value],
    radio: document.querySelector('input[name="dataSource"]:checked').value, zrodlo: window.bmiSource,
    siatka: r.siatka, sds: Number(r.sd.toFixed(2)),
    wylaczone: [...document.querySelectorAll('input[name="dataSource"]')].map((e) => e.disabled) };
});

for (const [zrodlo, sds, tekst] of [['OLAF', -2.46, '−2,46'], ['PALCZEWSKA', -2.48, '−2,48'], ['WHO', -1.76, '−1,76']]) {
  test(`${zrodlo}: chł. 18;0, 163 cm — siatka wizyty zostaje w Karcie, na Starcie i w DocPro`, async ({ page }) => {
    const a = fictionalPatient({ age: 18, height: 163, weight: 60 });
    a.zscore.dataSource = zrodlo;
    delete a.user.dobISO; // wiek wpisany ręcznie: z datą urodzenia pola wieku są tylko do odczytu
    const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: true },
      { a, b: fictionalPatient({ firstName: 'Beata', sex: 'F' }) });
    // Karta otwarta z listy: centyl wzrostu z siatki zapisanej wizyty (dotąd przy OLAF i Palczewskiej 4. centyl z WHO).
    await openPatientOverview(frame, id);
    const karta = frame.locator('[id^="vhomePatientNativePanel-"][id$="-antro"]');
    await expect(karta.locator('.vilda-patient-stat-extra').first()).toHaveText(zrodlo === 'WHO' ? '4. centyl' : '<1. centyl');
    await loadPatient(frame, id, 'restore');
    await quiet(frame, id);
    const oczekiwane = { wiek: ['18', '0'], radio: zrodlo, zrodlo, siatka: zrodlo, sds, wylaczone: [false, false, false] };
    await expect.poll(() => stan(frame)).toEqual(oczekiwane);
    expect(await frame.locator('#results').textContent()).toContain(`hSDS ${tekst}`);

    // Od 18;1 jak dotąd: wzrost wg WHO.
    await frame.evaluate(() => { const m = document.getElementById('ageMonths'); m.value = '1'; m.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect.poll(async () => (await stan(frame)).zrodlo).toBe('WHO');
    await frame.evaluate(() => { const m = document.getElementById('ageMonths'); m.value = '0'; m.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect.poll(() => stan(frame)).toEqual(oczekiwane);

    await page.locator('a.sidebar-link[href="docpro.html"]').click();
    const docpro = await shellFrame(page, 'DocPro');
    await readyForPatient(docpro);
    await loadPatient(docpro, id, 'restore');
    await expect.poll(() => stan(docpro)).toEqual(oczekiwane);
  });
}
