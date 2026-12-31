// P-ZAKONCZ-AKTYWNY (decyzja właściciela B, 2026-12-13; makieta „Zakończ wizytę” aktywne w czasie zapisu wizyty przez Kartę
// GH): w czasie zapisu tej samej otwartej wizyty, który nie jest jej zakończeniem (aktor Karty po punkcie), „Zakończ wizytę”
// w nagłówku Gabinetu zostaje aktywne. Kliknięcie od razu je wyłącza, zakończenie czeka na koniec zapisu i kończy wizytę
// (P-ZAKONCZ-W-TRAKCIE-ZAPISU). „Opcje” i „Zamknij kartę” są w tym czasie wyłączone jak dotąd; w czasie samego kończenia
// wizyty przycisk jest wyłączony. Zapis wstrzymany w sejfie, żeby sprawdzić stan w trakcie (w aplikacji 0,2–0,5 s).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { HEADER, point, setup, encounter, quiet, measure } from '../support/gh-punkty-karta-r3.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-za-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-za-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-za-3', 'continue', 11, 3, 33, 142, 1.0)];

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
