// P-OTYLOSC-DO-KARTY, etap 4: „+ Kontynuacja” z pomiarem otwartej wizyty na prawdziwym formularzu. Reguły i teksty:
// tests/unit/otylosc-wizyta-reguly, otylosc-karta-teksty i otylosc-karta-zapis. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { dodaj, nowaWizyta, okno, wiersz, zakonczPoZmianie, zapisana, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { wSejfie } from '../support/otylosc-lustro.mjs';
import { CHWILA, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const DZIS = '2026-12-10';

test('nowa wizyta: wpis z jej pomiarem zapisuje ją, a „Zakończ wizytę” zapisuje listę leczenia', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await nowaWizyta(frame, id, '67.4', '151.6');
  await dodaj(frame);
  await expect(okno(frame).getByRole('radio', { name: 'Z tej wizyty' })).toHaveAttribute('aria-checked', 'true');
  await zapiszOkno(frame);
  await zapisana(frame, id);
  await expect(wiersz(frame, DZIS)).toContainText('ta wizyta');
  await zakonczPoZmianie(frame, id);
  const { wizyty } = await wSejfie(frame, id);
  expect(wizyty.map((w) => [w.data, w.masa])).toEqual([['2026-11-24', 68.5], [DZIS, 67.4]]);
  expect(wizyty[1].lista).toEqual([...OTYLOSC.map((p) => `${p.type} ${p.dateISO}`), `continue ${DZIS}`]);
  const punkt = await frame.evaluate(async (pid) => (await window.VildaDziennikOtylosci.wczytaj(pid, [])).punkty.at(-1), id);
  expect(punkt).toMatchObject({ type: 'continue', dateISO: DZIS, weight: 67.4, height: 151.6, weightSource: 'gabinet', heightSource: 'gabinet' });
});
