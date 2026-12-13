// Krok 5-0, C (decyzje właściciela K5 6–10, 2026-12-12; makieta etapu 4c, plansze K5-5, K5-6): w otwartej wizycie okno
// „Dodaj punkt wsteczny” ma odnośnik „Dodaj wcześniejszy kurs leczenia”; okno kursu zapisuje Włączenie i Zakończenie
// wcześniejszego kursu razem (te same reguły kursów co dziś), a Kontynuacje między nimi dopisuje się potem zwykłym „Dodaj
// punkt wsteczny”. Po „Zakończ wizytę” i ponownym otwarciu wizyty ten sam stan. Wszystkie osoby i punkty leczenia są
// fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, visitRow, finishVisit, openRetro, quiet, measure, showGhBlock, fill,
  invalidFields
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(240_000);

// Makieta K5-5: pacjent przeniesiony z innego ośrodka — obecny kurs: Włączenie 10 l. 0 mies., Kontynuacja 11 l. 0 mies.
const POINTS = [point('fikc-k50c-w10', 'start', 10, 0, 28, 131, 0.8), point('fikc-k50c-k11', 'continue', 11, 0, 31, 137, 0.9)];
const ZASADA = 'Wcześniejszy kurs musi się zakończyć przed pierwszym punktem obecnego leczenia (10 l. 0 mies.); Zakończenie co '
  + 'najmniej miesiąc po Włączeniu.';
const ZAPISANO = 'Zapisano wcześniejszy kurs leczenia: Włączenie 6 l. 0 mies., Zakończenie 8 l. 0 mies. Kontynuacje między nimi '
  + 'dopiszesz przez „Dodaj punkt wsteczny”.';
const working = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => [p.type, p.ageYears, p.ageMonths]));
// Zapisana wizyta: rodzaj i wzrost punktu (pomiar rozróżnia punkty fikstury: 131, 137, 108, 121, 123,6 cm).
const savedPoints = async (frame, id, visitId) => ((await visitRow(frame, id, visitId))?.points || []).map(p => [p.type, p.height]);

async function sekcja(dialog, s, { lata, miesiace, wzrost, masa, dawka }) {
  const f = k => dialog.locator(`[data-gh-field="${s}-${k}"]`);
  if (lata != null) await f('lata').fill(lata);
  if (miesiace != null) await f('miesiace').fill(miesiace);
  if (wzrost != null) await f('wzrost').fill(wzrost);
  if (masa != null) await f('masa').fill(masa);
  if (dawka != null) await f('podawana').fill(dawka);
}
async function openCourse(frame, { telefon = false } = {}) {
  const retro = await openRetro(frame);
  const link = retro.getByRole('button', { name: 'Dodaj wcześniejszy kurs leczenia' });
  // Komputer: pytanie i odnośnik pod podpowiedzią okna; telefon (R12): sam krótki odnośnik w wierszu „+ Wynik IGF‑1”.
  await expect(link.locator('xpath=..')).toHaveText(telefon ? '+ Wcześniejszy kurs' : 'Przed obecnym leczeniem był osobny kurs, '
    + 'zakończony przerwą? Dodaj wcześniejszy kurs leczenia', { useInnerText: true });
  if (telefon) {
    const row = await retro.locator('.vpt-ghp-more-row').evaluate(node => {
      const [a, b] = [...node.querySelectorAll('.vpt-ghp-kurs-link button, .vpt-ghp-more')].map(x => x.getBoundingClientRect());
      return { sameRow: Math.abs((a.top + a.bottom) - (b.top + b.bottom)) / 2 < 2, linkHeight: Math.round(a.height),
        noOverlap: a.right <= b.left };
    });
    expect(row).toEqual({ sameRow: true, linkHeight: 44, noOverlap: true });
  }
  await link.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'kurs-wcz');
  await expect(dialog).toBeVisible();
  return dialog;
}

test('C: „Dodaj wcześniejszy kurs leczenia” z okna punktu wstecznego — Włączenie i Zakończenie razem, odmowy z zasadą kursu, potem Kontynuacja przez „Dodaj punkt wsteczny”; po „Zakończ wizytę” bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kurs-Wczesniejszy' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const dialog = await openCourse(frame);
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Dodaj wcześniejszy kurs leczenia');
  await expect(dialog).toHaveAccessibleName('Dodaj wcześniejszy kurs leczenia');
  await expect(dialog.locator('.vpt-ghp-owner .vpt-ghp-long')).toHaveText(/ · uzupełnienie dokumentacji$/);
  await expect(dialog.locator('.vpt-ghp-kurs-opis .vpt-ghp-long')).toHaveText('Kurs zakończony przed obecnym leczeniem — np. '
    + 'leczenie w innym ośrodku, potem przerwa. Wpisz jego Włączenie i Zakończenie; Kontynuacje między nimi dopiszesz potem przez '
    + '„Dodaj punkt wsteczny”.');
  await expect(dialog.getByLabel('Program', { exact: true })).toHaveValue('SNP');
  await expect(dialog.getByLabel('Preparat', { exact: true })).toHaveValue('Omnitrope 10 mg');
  await expect(dialog.locator('.vpt-ghp-sect h3')).toHaveText(['Włączenie leczenia', 'Zakończenie leczenia']);
  await expect(dialog.getByRole('group', { name: 'Włączenie leczenia' }).locator('label'))
    .toHaveText(['Wiek: lata', 'miesiące', 'Wzrost (cm)', 'Masa (kg)', 'Dawka (mg/dobę)']);
  await expect(dialog.getByRole('group', { name: 'Zakończenie leczenia' }).locator('label'))
    .toHaveText(['Wiek: lata', 'miesiące', 'Wzrost (cm)', 'Masa (kg)', 'Dawka (mg/dobę)']);
  await expect(dialog.locator('.vpt-ghp-kurs-zasada')).toHaveText(ZASADA);
  await expect(dialog.locator('[data-gh-field="w-lata"]')).toBeFocused();
  await expect(dialog.locator('[data-gh-field="w-lata"]')).toHaveAccessibleDescription(ZASADA);
  await expect(dialog.locator('.vpt-ghp-dfoot button')).toHaveText(['Zamknij', 'Zapisz kurs']);

  // Puste pola — wszystkie złe pola naraz (puste miesiące to 0, jak w „Dodaj punkt wsteczny”).
  const save = dialog.getByRole('button', { name: 'Zapisz kurs' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).not.toHaveText('');
  expect(await invalidFields(dialog)).toEqual(['w-lata', 'w-wzrost', 'w-masa', 'w-podawana', 'z-lata', 'z-wzrost', 'z-masa',
    'z-podawana']);

  // Zakończenie wchodzi na obecny kurs — odmowa z zasadą kursu, złe pola wieku.
  await sekcja(dialog, 'w', { lata: '6', miesiace: '0', wzrost: '108,0', masa: '17,5', dawka: '0,45' });
  await sekcja(dialog, 'z', { lata: '10', miesiace: '6', wzrost: '134,0', masa: '30,0', dawka: '0,65' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ZASADA);
  expect(await invalidFields(dialog)).toEqual(['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace']);
  expect(await working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0]]);

  // Zakończenie przed Włączeniem.
  await sekcja(dialog, 'z', { lata: '5', miesiace: '0' });
  await save.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ZASADA);
  expect(await invalidFields(dialog)).toEqual(['z-lata', 'z-miesiace']);

  // „Wybierz z historii pomiarów” w sekcji Zakończenia — jedna lista rozwinięta naraz.
  const histW = dialog.locator('[data-gh-point-action="history"][data-gh-course-section="w"]');
  const histZ = dialog.locator('[data-gh-point-action="history"][data-gh-course-section="z"]');
  await histZ.click();
  await expect(histZ).toHaveAttribute('aria-expanded', 'true');
  await expect(histW).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#' + await histZ.getAttribute('aria-controls'))).toBeVisible();
  await histW.click();
  await expect(histZ).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#' + await histZ.getAttribute('aria-controls'))).toBeHidden();
  await histW.click();
  await expect(histW).toHaveAttribute('aria-expanded', 'false');

  await sekcja(dialog, 'z', { lata: '8', miesiace: '0', wzrost: '121,0', masa: '23,0', dawka: '0,65' });
  await save.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText(ZAPISANO, { timeout: 20_000 });
  expect(await working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0], ['start', 6, 0], ['end', 8, 0]]);
  const added = await frame.evaluate(() => window.VildaGhPunkty.wczytaj().slice(2));
  expect(added.map(p => [p.program, p.drug, p.height, p.weight, p.doseAbs])).toEqual([['SNP', 'Omnitrope 10 mg', 108, 17.5, 0.45],
    ['SNP', 'Omnitrope 10 mg', 121, 23, 0.65]]);

  // K5 7: Kontynuacja wcześniejszego kursu — zwykłe „Dodaj punkt wsteczny” (pomiar 7 l. 0 mies. z historii pomiarów fikstury).
  const retro = await openRetro(frame);
  await fill(retro, { lata: '7', miesiace: '0', wzrost: '123,6', masa: '23,9', typ: 'continue', dawka: '0,55' });
  await retro.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0], ['start', 6, 0], ['end', 8, 0],
    ['continue', 7, 0]]);

  // Aktor zapisał wizytę z oboma punktami kursu i Kontynuacją; potem „Zakończ wizytę” — ten sam stan.
  await expect.poll(() => savedPoints(frame, id, visitId), { timeout: 20_000 }).toEqual([['start', 131], ['continue', 137], ['start', 108], ['end', 121], ['continue', 123.6]]);
  await finishVisit(frame, id);
  await quiet(frame, id);
  expect(await savedPoints(frame, id, visitId)).toEqual([['start', 131], ['continue', 137], ['start', 108], ['end', 121], ['continue', 123.6]]);
  const kursy = await frame.evaluate(() => window.VildaTrajectoryAnalysis.ghKursy(window.VildaGhPunkty.wczytaj())
    .map(k => [k.a, k.b, k.punkty.length]));
  expect(kursy).toEqual([[72, 96, 3], [120, null, 2]]);
  expect(errors).toEqual([]);
});

test('C (KC6 1–2): obecne leczenie bez Włączenia — w „Dodaj punkt wsteczny” bez odnośnika do wcześniejszego kursu; po „Zapisz i dodaj kolejny” z Włączeniem odnośnik wraca', async ({ page }) => {
  const points = [point('fikc-k50c-k10', 'continue', 10, 0, 28, 131, 0.8), point('fikc-k50c-k11', 'continue', 11, 0, 31, 137, 0.9)];
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points, firstName: 'Kurs-Bez-Wlaczenia' });
  await newVisit(frame, id);
  const retro = await openRetro(frame);
  const link = retro.getByRole('button', { name: 'Dodaj wcześniejszy kurs leczenia' });
  await expect(retro.getByLabel('Rodzaj punktu')).toHaveValue('start');
  await expect(link).toBeHidden();
  await expect(retro.locator('.vpt-ghp-kurs-link')).toBeHidden();
  // Włączenie obecnego leczenia (początek po przerwie) — potem wcześniejszy kurs przechodzi (unit: ocenWczesniejszegoKursu).
  await fill(retro, { lata: '9', miesiace: '6', wzrost: '128,0', masa: '26,0', typ: 'start', dawka: '0,8' });
  await retro.getByRole('button', { name: 'Zapisz i dodaj kolejny' }).click();
  await expect(retro.locator('.vpt-ghp-done')).not.toHaveText('', { timeout: 20_000 });
  await expect(link).toBeVisible();
  expect(await working(frame)).toEqual([['continue', 10, 0], ['continue', 11, 0], ['start', 9, 6]]);
  await link.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'kurs-wcz');
  await expect(dialog.locator('.vpt-ghp-kurs-zasada')).toContainText('przed pierwszym punktem obecnego leczenia (9 l. 6 mies.)');
  expect(errors).toEqual([]);
});

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.describe('telefon', () => {
  test.use({ ...iphone });
  test('telefon (K5-6): okno kursu — krótki opis i etykiety, nagłówki sekcji widoczne, pola dwa w wierszu, „Zapisz kurs” na całą szerokość, bez przewijania w bok', async ({ page }) => {
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kurs-Telefon', shell: true });
    await openVisitAnalysis(frame, 'new');
    await quiet(frame, id);
    await measure(frame, '160.4', '47.6');
    await quiet(frame, id);
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
    await showGhBlock(frame, 'Punkty leczenia');
    const dialog = await openCourse(frame, { telefon: true });
    await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
    const layout = await dialog.evaluate(node => {
      const visible = x => !!x && getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0;
      const box = x => { const r = x.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width) }; };
      return { opis: [...node.querySelectorAll('.vpt-ghp-kurs-opis span')].filter(visible).map(x => x.innerText),
        heads: [...node.querySelectorAll('.vpt-ghp-sect h3')].filter(visible).map(x => x.innerText),
        labels: [...node.querySelectorAll('.vpt-ghp-kurs-pomiar')][0] ? [...node.querySelectorAll('.vpt-ghp-kurs-pomiar')[0].querySelectorAll('label')].map(x => x.innerText) : [],
        fields: [...node.querySelectorAll('.vpt-ghp-kurs-pomiar')[0].querySelectorAll('.vpt-ghp-field')].map(box),
        foot: [...node.querySelectorAll('.vpt-ghp-dfoot button')].filter(visible).map(x => ({ text: x.innerText, ...box(x) })),
        dialogW: Math.round(node.getBoundingClientRect().width),
        scroll: node.querySelector('.vpt-ghp-dbody').scrollWidth - node.querySelector('.vpt-ghp-dbody').clientWidth };
    });
    expect(layout.opis).toEqual(['Kontynuacje dopiszesz potem przez „Dodaj punkt wsteczny”.']);
    expect(layout.heads.map(h => h.toLowerCase())).toEqual(['włączenie leczenia', 'zakończenie leczenia']);
    expect(layout.labels).toEqual(['Lata', 'Mies.', 'Wzrost', 'Masa', 'Dawka (mg/dobę)']);
    // Dwa w wierszu: lata | mies., wzrost | masa, dawka na całą szerokość.
    expect(layout.fields[0].top).toBe(layout.fields[1].top);
    expect(layout.fields[2].top).toBe(layout.fields[3].top);
    expect(layout.fields[2].top).toBeGreaterThan(layout.fields[0].top);
    expect(layout.fields[4].w).toBeGreaterThan(layout.fields[0].w * 1.8);
    expect(layout.foot.map(b => b.text)).toEqual(['Zapisz kurs']);
    expect(layout.foot[0].w).toBeGreaterThan(layout.dialogW * 0.8);
    expect(layout.scroll).toBeLessThanOrEqual(0);
    // Zapis z telefonu.
    await sekcja(dialog, 'w', { lata: '6', miesiace: '0', wzrost: '108', masa: '17.5', dawka: '0.45' });
    await sekcja(dialog, 'z', { lata: '8', miesiace: '0', wzrost: '121', masa: '23', dawka: '0.65' });
    await dialog.getByRole('button', { name: 'Zapisz kurs' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await expect(frame.locator(BLOCK).locator('.vpt-ghp-status')).toHaveText(ZAPISANO, { timeout: 20_000 });
    expect(await working(frame)).toEqual([['start', 10, 0], ['continue', 11, 0], ['start', 6, 0], ['end', 8, 0]]);
  });
});
