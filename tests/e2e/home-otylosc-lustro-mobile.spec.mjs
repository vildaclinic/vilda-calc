// P-OTYLOSC-DO-KARTY, etap 4, PR B, telefon (390 px): żółta linia w karcie „Leczenie otyłości” i lista leczenia w zapisie wizyty.
// Pełny zestaw dróg: home-otylosc-lustro.spec.mjs. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { CHWILA, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { POZA, STARSZA, TA, W_KOSZU, ZAKONCZENIE, doLeczenia, linia, otworzOstatnia, otworzZDnia, sprawdzLinie, starszaWizyta, tryb, wSejfie, wpis, zakoncz } from '../support/otylosc-lustro.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA, viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);

test('telefon: Zakończenie w dzienniku — linia bez wizyty i w wizycie, „Zakończ wizytę” ją usuwa', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await wpis(frame, id, ZAKONCZENIE);
  await sprawdzLinie(frame, POZA);
  const przed = await wSejfie(frame, id);
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await sprawdzLinie(frame, TA);
  await zakoncz(frame, id);
  await doLeczenia(frame);
  await expect(linia(frame)).toBeHidden();
  const po = await wSejfie(frame, id);
  expect(po).toMatchObject({ leczony: false, wizyty: [{ rev: przed.wizyty[0].rev + 1, savedAtISO: przed.wizyty[0].savedAtISO, masa: przed.wizyty[0].masa }] });
  expect(po.wizyty[0].lista).toEqual([...przed.wizyty[0].lista, 'end 2026-12-01']);
});

test('telefon: starsza wizyta i wizyta w Koszu — najdłuższe teksty mieszczą się w karcie', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }), { przed: starszaWizyta });
  await wpis(frame, id, ZAKONCZENIE);
  await otworzZDnia(frame, id, '2026-09-18');
  await doLeczenia(frame);
  await sprawdzLinie(frame, STARSZA.replace('24.11.2026', '02.12.2026'));
  await zakoncz(frame, id);
  for (let zostalo = 3; zostalo; zostalo -= 1) {
    const dzien = await frame.evaluate(async (pid) => (await window.VildaVault.getPatientVisits(pid))[0].clinicalDateISO, id);
    await otworzZDnia(frame, id, dzien);
    expect(await frame.evaluate((pid) => window.VildaHomeEncounter.captureVisitTrash(pid).moveToTrash(), id)).toBeTruthy();
    await tryb(frame, id, 'browse');
  }
  await doLeczenia(frame);
  await sprawdzLinie(frame, W_KOSZU);
});
