// P-OTYLOSC-DO-KARTY, etap 4, PR C, telefon (390 px): okno „+ Kontynuacja” z „Skąd pomiar”, znaki i ostrzeżenie bez przewijania w bok.
// Pełny zestaw dróg: otylosc-kontynuacja-wizyta.spec.mjs. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { dodaj, komunikatNaWierzchu, komunikaty, nowaWizyta, okno, pomiar, wiersz, zapisana, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { doLeczenia, widok, wpis } from '../support/otylosc-lustro.mjs';
import { CHWILA, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA, viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);
const wBok = (frame) => frame.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('telefon: źródła w dwóch rzędach po co najmniej 44 px, zapis z pomiarem wizyty, ostrzeżenie mieści się w karcie', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  const r = await okno(frame).locator('.vdo-skad .vdo-chip').evaluateAll((bs) => bs.map((b) => { const p = b.getBoundingClientRect(); return { x: p.x, y: p.y, w: p.width, h: p.height, wylewa: b.scrollWidth > b.clientWidth }; }));
  expect(r).toHaveLength(3);
  for (const p of r) { expect(p.h).toBeGreaterThanOrEqual(44); expect(p.wylewa).toBe(false); }
  expect([r[0].y === r[1].y, r[2].y > r[0].y, r[2].x === r[0].x, r[2].w > 1.9 * r[0].w]).toEqual([true, true, true, true]);
  await page.screenshot({ path: test.info().outputPath('okno.png') });
  expect(await okno(frame).evaluate((o) => o.scrollWidth <= o.clientWidth)).toBe(true);
  expect(await wBok(frame)).toBeLessThanOrEqual(0);
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await expect(wiersz(frame, '2026-12-10')).toContainText('ta wizyta');
  await pomiar(frame, '67.9', '151.8');
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  await expect(komunikaty(frame).last()).toHaveText(/^W wizycie jest 67,9\s?kg i 151,8\s?cm, a we wpisie 67,4\s?kg i 151,6\s?cm\.\s*Popraw$/);
  expect((await komunikaty(frame).last().getByRole('button', { name: 'Popraw wpis z 10.12.2026' }).boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await wBok(frame)).toBeLessThanOrEqual(0);
});

test('telefon: najdłuższy znak przy wpisie mieści się w karcie, a w „Popraw” i we „Wcześniejszym z gabinetu” da się dojść do każdego pola i przycisku', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await wpis(frame, id, { type: 'continue', dateISO: '2026-12-01', weightSource: 'gabinet', heightSource: 'pacjent' });
  // Wpis z wizyty, której to urządzenie nie ma (np. zapisanej na innym, przed synchronizacją).
  await frame.evaluate(async (pid) => {
    const D = window.VildaDziennikOtylosci, V = window.VildaVault, stan = await D.wczytaj(pid, (await V.getNewestSnapshot(pid)).payload.obesityTherapyPoints);
    const plan = D.planNowego(stan, pid, { type: 'continue', dateISO: '2026-12-03', ageYears: 13, ageMonths: 5, weight: 67.9, height: 151, dose: '2,4 mg / tydz.', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', weightSource: 'gabinet', heightSource: 'gabinet' },
      { wizyta: { visitId: '99999999-9999-4999-8999-999999999999', clinicalDateISO: '2026-12-03' } });
    for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(pid, wersja), patientId: pid });
  }, id);
  await widok(frame, 'wpisy').click();
  const znak = wiersz(frame, '2026-12-03').locator('.vdo-znak');
  await expect(znak).toHaveText('wizyty nie ma na tym urządzeniu');
  expect(await znak.evaluate((el) => { const r = el.getBoundingClientRect(), k = el.closest('.vdo-item').getBoundingClientRect(); return [r.left >= k.left, r.right <= k.right, el.scrollWidth <= el.clientWidth + 1]; })).toEqual([true, true, true]);
  expect(await wBok(frame)).toBeLessThanOrEqual(0);

  /** Każdy element okna po przewinięciu leży na wierzchu i w szerokości okna. */
  const dostepne = async (nazwy) => {
    for (const nazwa of nazwy) {
      const x = okno(frame).locator(nazwa);
      // Przewinięcie palcem: pole na środek okna (scrollIntoView jest na telefonie wyłączone, a dół okna zasłania pasek przycisków).
      await x.evaluate((el) => { let s = el.parentElement; while (s && !(s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
        if (s && !el.closest('.vdo-actions, .vdo-dialog-head')) s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight / 2; });
      expect([nazwa, await x.evaluate((el) => { const r = el.getBoundingClientRect(), p = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        return r.left >= 0 && r.right <= innerWidth && !!p && (el.contains(p) || p.contains(el)); })]).toEqual([nazwa, true]);
    }
  };
  const PRZYCISKI = ['.vdo-actions button[type="button"]', '.vdo-actions button[type="submit"]', '.vdo-x'];
  await (await rozwin(wiersz(frame, '2026-12-01'))).getByRole('button', { name: /Popraw/ }).click();
  await dostepne(['#vdoDate', '#vdoW', '#vdoH', '#vdoDose', '#vdoNote', ...PRZYCISKI]);
  await okno(frame).getByRole('button', { name: 'Anuluj', exact: true }).click();
  await nowaWizyta(frame, id);
  await dodaj(frame);
  await okno(frame).locator('[data-skad="wczesniejszy"]').click();
  await dostepne(['[data-skad="pacjent"]', '#vdoDate', '#vdoW', '#vdoH', '#vdoDose', '#vdoNote', ...PRZYCISKI]);
  expect(await wBok(frame)).toBeLessThanOrEqual(0);
});

test('telefon: odmowa zapisu jest na wierzchu, nad paskiem przycisków', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  await frame.evaluate(() => { document.getElementById('weight').value = '66.1'; });
  await okno(frame).getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await komunikatNaWierzchu(frame, 'Pomiar wizyty się zmienił');
  await page.screenshot({ path: test.info().outputPath('odmowa.png') });
});
