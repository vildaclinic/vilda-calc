// P-WIEK-KOSTNY-ODCZYT na telefonie, w powłoce app.html: zdanie o wartości przepisanej z wcześniejszego pomiaru i przycisk „To badanie jest z tego
// pomiaru” mieszczą się w szerokości ekranu, a przycisk da się nacisnąć palcem. Działanie: wiek-kostny-potwierdzenie.spec.mjs.
// Dane fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { quiet } from '../support/gh-punkty-karta-r3.mjs';
import { dawnaPacjentka, oknoDanych, PRZEPISANA, zapiszPacjentke } from '../support/wiek-kostny-dawny.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(240_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

for (const szerokosc of [390, 320]) test(`telefon ${szerokosc} px: potwierdzenie pomiaru mieści się na ekranie i działa`, async ({ page }) => {
  await page.setViewportSize({ width: szerokosc, height: szerokosc === 390 ? 760 : 568 });
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const id = await zapiszPacjentke(frame, dawnaPacjentka('Ela'));
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await frame.locator('#height').fill('138');
  await frame.locator('#weight').fill('29.5');
  await frame.locator('#weight').blur();
  await quiet(frame, id);
  const okno = await oknoDanych(frame), pytanie = okno.locator('[data-growth-bone-confirm]:visible').first(), przycisk = pytanie.getByRole('button');
  // Przycisk pod kursorem lekko się powiększa, a Playwright bierze to za ruch i przewija okno w pętli. Na telefonie kursora nie ma.
  const nacisnij = async () => { await page.mouse.move(1, 1); await przycisk.click(); };
  await expect(pytanie.locator('span')).toHaveText(PRZEPISANA);
  for (const tekst of ['To badanie jest z tego pomiaru', 'Cofnij']) {
    await expect(przycisk).toHaveText(tekst);
    await przycisk.scrollIntoViewIfNeeded();
    const uklad = await pytanie.evaluate(node => {
      const [zdanie, guzik] = [node.querySelector('span'), node.querySelector('button')].map(x => x.getBoundingClientRect());
      return { lewa: Math.min(zdanie.left, guzik.left), prawa: Math.max(zdanie.right, guzik.right), ekran: innerWidth, wysokosc: guzik.height,
        zachodzi: Math.min(zdanie.right, guzik.right) - Math.max(zdanie.left, guzik.left) > 1 && Math.min(zdanie.bottom, guzik.bottom) - Math.max(zdanie.top, guzik.top) > 1,
        wBok: node.closest('dialog').scrollWidth > node.closest('dialog').clientWidth + 1 };
    });
    expect(uklad.lewa).toBeGreaterThanOrEqual(0);
    expect(uklad.prawa).toBeLessThanOrEqual(uklad.ekran + 0.5);
    expect(uklad.wysokosc).toBeGreaterThanOrEqual(44);
    expect([uklad.zachodzi, uklad.wBok]).toEqual([false, false]);
    await nacisnij();
  }
  await nacisnij();
  await okno.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect.poll(() => frame.evaluate(() => window.VildaBoneAge.study().badanie?.atAgeMonths ?? null)).toBe(132);
});
