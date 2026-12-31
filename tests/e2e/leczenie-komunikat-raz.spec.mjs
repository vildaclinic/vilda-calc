// Żółta linia „Listy pacjentów zobaczą zmianę…” w „Leczeniu”: czytnik ekranu dostaje jej tekst raz, także gdy Karta przebudowuje się
// tuż po ogłoszeniu. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { CHWILA, OTYLOSC, SEKCJA, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { wpis } from '../support/otylosc-lustro.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(60_000);
const POZA = 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.';
const ZAKONCZENIE = { type: 'end', dateISO: '2026-12-01', weightSource: 'gabinet', heightSource: 'gabinet' };

/** Teksty, które dostałby czytnik ekranu: zmiana w stałym elemencie albo element wstawiony (przeniesiony) już z tekstem. */
const sluchaj = (frame) => frame.evaluate(() => {
  window.komunikaty = [];
  new MutationObserver((zmiany) => zmiany.forEach((z) => {
    const el = z.target.nodeType === 1 && z.target.closest('.vpt-slot-live');
    if (el && el.textContent) window.komunikaty.push(el.textContent);
    z.addedNodes.forEach((n) => { if (n.nodeType === 1) [n, ...n.querySelectorAll('*')].forEach((x) => { if (x.matches('.vpt-slot-live') && x.textContent) window.komunikaty.push(`od razu z tekstem: ${x.textContent}`); }); });
  })).observe(document.body, { childList: true, subtree: true });
});

test('czytnik ekranu: przebudowa Karty tuż po ogłoszeniu nie przenosi elementu z tekstem, więc komunikat nie pada drugi raz', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  const zywy = frame.locator(`${SEKCJA} > .vpt-slot-live`);
  await expect(zywy).toHaveText('');
  await sluchaj(frame);
  await wpis(frame, id, ZAKONCZENIE);
  await expect(zywy).toHaveText(POZA, { timeout: 15_000 });
  // Ogłoszenie stoi w elemencie 4 s. Notatka zapisana w tym czasie przebudowuje całą Kartę.
  await frame.evaluate(async ({ patientId, sekcja }) => {
    window.dawnaKarta = document.querySelector(sekcja).closest('.vhome-native-patient-card');
    window.przebudowa = new Promise((r) => { new MutationObserver((_, o) => { if (!window.dawnaKarta.isConnected) { o.disconnect(); r(); } }).observe(document.body, { childList: true, subtree: true }); });
    await window.VildaVault.savePatientNote({ patientId, category: 'other', clinicalDateISO: '2026-12-01', title: 'Fikcyjna', body: 'Fikcyjna notatka.' });
  }, { patientId: id, sekcja: SEKCJA });
  await frame.evaluate(() => window.przebudowa);
  await expect(frame.locator(`${SEKCJA} .vdo-listy`)).toHaveText(POZA);
  await page.waitForTimeout(1500);
  expect(await frame.evaluate(() => window.komunikaty)).toEqual([POZA]);
  await expect(zywy).toHaveText('');
});
