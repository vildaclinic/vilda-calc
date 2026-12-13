// P-ZAKONCZ-AKTYWNY (decyzja właściciela B, 2026-12-13; makieta „Zakończ wizytę” aktywne w czasie zapisu wizyty przez Kartę
// GH): w czasie zapisu tej samej otwartej wizyty, który nie jest jej zakończeniem (aktor Karty po punkcie), „Zakończ wizytę”
// w nagłówku Gabinetu zostaje aktywne. Kliknięcie od razu je wyłącza, zakończenie czeka na koniec zapisu i kończy wizytę
// (P-ZAKONCZ-W-TRAKCIE-ZAPISU). „Opcje” i „Zamknij kartę” są w tym czasie wyłączone jak dotąd; w czasie samego kończenia
// wizyty przycisk jest wyłączony. Zapis wstrzymany w sejfie, żeby sprawdzić stan w trakcie (w aplikacji 0,2–0,5 s).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import {
  BLOCK, DIALOG, HEADER, point, setup, newVisit, editVisit, openTreatment, encounter, visitRow, fill, openRetro, quiet,
  measure, watchBlock, blockLog
} from '../support/gh-punkty-karta-r3.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-za-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-za-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-za-3', 'continue', 11, 3, 33, 142, 1.0)];
const BEZ_ZMIANY = 'Wizyta zapisała się bez zmiany punktów. Sprawdź listę i wprowadź zmianę ponownie.';
const NIE_ZAPISANO = 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.';

// Pierwszy zapis wizyty w sejfie (savePatient albo updateSnapshotPayload) wstrzymany do zwolnienia.
const pauseVisitWrite = frame => frame.evaluate(() => {
  const vault = window.VildaVault, originals = {};
  let open; const gate = new Promise(resolve => { open = resolve; });
  const restore = () => { for (const [name, fn] of Object.entries(originals)) vault[name] = fn; };
  window.__zaW = { paused: 0, release: () => { restore(); open(); } };
  for (const name of ['savePatient', 'updateSnapshotPayload']) {
    originals[name] = vault[name];
    vault[name] = function (...args) {
      window.__zaW.paused += 1; restore();
      return gate.then(() => originals[name].apply(vault, args));
    };
  }
});
const paused = frame => frame.evaluate(() => window.__zaW ? window.__zaW.paused : -1);
const release = frame => frame.evaluate(() => window.__zaW.release());
// Dwie klatki: nagłówek Gabinetu odświeża stan przycisków w requestAnimationFrame.
const settled = frame => frame.evaluate(() => new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
const finishButton = frame => frame.locator(`${HEADER} [data-home-encounter]`);

for (const tryb of ['new', 'edit']) {
  test(`${tryb === 'new' ? 'nowa wizyta' : 'edycja najnowszej'}: w czasie zapisu wizyty przez Kartę „Zakończ wizytę” jest aktywne, „Opcje” i „Zamknij kartę” wyłączone; kliknięcie wyłącza przycisk, a wizyta kończy się po zapisie, z punktem`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Zakoncz-Aktywny-' + tryb });
    let visitId;
    if (tryb === 'new') visitId = await newVisit(frame, id);
    else { await openTreatment(frame); await editVisit(frame, id); visitId = (await encounter(frame, id)).visitId; }
    const dialog = await openRetro(frame);
    // 12 l. 1 mies. — miesiąc bez innego pomiaru (jak home-gabinet-gh-punkty-aktor.spec.mjs).
    await fill(dialog, { lata: '12', miesiace: '1', wzrost: '150,1', masa: '39,5', dawka: '1,1' });
    await watchBlock(frame);
    await pauseVisitWrite(frame);
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await expect.poll(() => paused(frame), { timeout: 20_000 }).toBe(1);
    await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toHaveText('Zapisywanie wizyty…');
    await settled(frame);
    const button = finishButton(frame);
    expect(await encounter(frame, id)).toMatchObject({ mode: tryb, busy: true, finishAfterSave: true });
    await expect(button).toHaveText('Zakończ wizytę');
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveAttribute('title', /./);
    await expect(frame.locator(`${HEADER} [data-visit-actions]`)).toBeDisabled();
    for (const close of await frame.locator(`${HEADER} [data-close-patient]`).all()) await expect(close).toBeDisabled();
    await button.click();
    // Zakończenie czeka na zapis Karty: przycisk wyłączony od razu i przez cały czas oczekiwania (drugie kliknięcie nie działa).
    await expect(button).toBeDisabled();
    await settled(frame);
    await expect(button).toBeDisabled();
    expect(await encounter(frame, id)).toMatchObject({ mode: tryb, busy: true, finishAfterSave: false });
    await release(frame);
    await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('browse');
    await expect(button).toHaveText('Nowa wizyta');
    await expect(button).toBeEnabled();
    const row = await visitRow(frame, id, visitId);
    expect(row.points.map(p => p.id).slice(0, 3)).toEqual(POINTS.map(p => p.id));
    expect(row.points).toHaveLength(4);
    expect(row.points.at(-1)).toMatchObject({ age: [12, 1], weight: 39.5, height: 150.1, doseAbs: 1.1 });
    await page.waitForTimeout(1_500);
    const statuses = (await blockLog(frame)).map(x => x.status);
    expect(statuses, JSON.stringify(statuses)).not.toContain(NIE_ZAPISANO);
    expect(statuses, JSON.stringify(statuses)).not.toContain(BEZ_ZMIANY);
    expect(errors).toEqual([]);
  });
}

test('w czasie samego kończenia wizyty „Zakończ wizytę” jest wyłączone (zapis zakończenia wstrzymany), potem wizyta w „Tylko odczyt”', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Zakoncz-Aktywny-Konczenie' });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  await pauseVisitWrite(frame);
  const button = finishButton(frame);
  await button.click();
  await expect.poll(() => paused(frame), { timeout: 20_000 }).toBe(1);
  await settled(frame);
  expect(await encounter(frame, id)).toMatchObject({ mode: 'new', busy: true, finishAfterSave: false });
  await expect(button).toBeDisabled();
  await expect(frame.locator(`${HEADER} [data-visit-actions]`)).toBeDisabled();
  await release(frame);
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('browse');
  await expect(button).toHaveText('Nowa wizyta');
  expect(errors).toEqual([]);
});
