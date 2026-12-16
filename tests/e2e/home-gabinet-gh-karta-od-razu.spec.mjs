// P-GH-WSKAZNIKI, etap 4c-3 (decyzje właściciela 2026-12-10; makieta etapu 4c: S1–S7; plan: docs/GH_DO_KARTY_PLAN.md,
// „4c-3”). W nowej wizycie karta GH w Gabinecie liczy punkt tej wizyty od razu po zapisie (decyzja 1) — bez linii
// „przeliczą się po zakończeniu wizyty”; tabela wskaźników zaznacza wiersz „ta wizyta” (2); prognoza zostaje z zapisanej
// wizyty z własną linią, tylko w nowej wizycie (3); teksty kończą się „Wskaźniki przeliczone.” (4); przy punkcie preparat
// i wiek kostny (5); pierwsze Włączenie pokazuje kartę z zakładkami otwartą na
// „Punktach leczenia” (7). Telefon (6): home-gabinet-gh-karta-od-razu-mobile.spec.mjs.
// P-GH-JEDEN-PUNKT (decyzje właściciela 2026-12-11, U5.3, H1–H8): przy jednym punkcie kursu „Odpowiedź (ΔhSDS)”
// i „Przyrost całkowity” to „—” w zwykłym kolorze z „po następnej kontroli” (dotąd zielone „0,00” i „0,0 cm”).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { BLOCK, DIALOG, GH, HEADER, NATIVE, chooseGhTab, finishVisit, measure, point, quiet, setup, showGhBlock }
  from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(300_000);

const G = 'Genotropin 12 mg';
// Kurs z Włączeniem w 9 l. 5 mies., wizyty co 6 mies.; od 11 l. 5 mies. Genotropin (zmiana preparatu w kursie).
const KURS = [
  point('fikc-od-1', 'start', 9, 5, 27.0, 131.0, 0.8, { boneAge: 8 }),
  point('fikc-od-2', 'continue', 9, 11, 28.5, 134.4, 0.85),
  point('fikc-od-3', 'continue', 10, 5, 30.2, 137.6, 0.9),
  point('fikc-od-4', 'continue', 10, 11, 32.0, 140.6, 0.95, { boneAge: 10.5 }),
  point('fikc-od-5', 'continue', 11, 5, 34.0, 143.4, 1.0, { drug: G }),
  point('fikc-od-6', 'continue', 11, 11, 36.0, 146.0, 1.05, { drug: G }),
  point('fikc-od-7', 'continue', 12, 5, 38.5, 148.5, 1.1, { drug: G, boneAge: 12 }),
  point('fikc-od-8', 'continue', 12, 11, 41.0, 150.6, 1.15, { drug: G }),
];

async function treatment(frame, tab) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await showGhBlock(frame, tab);
}
const status = frame => frame.locator(`${BLOCK} .vpt-ghp-status`);
const taWizyta = frame => frame.locator(`${GH} .vilda-kw-tab tbody tr.is-this-visit`);
const kafel = (frame, nazwa) => frame.locator(`${GH} .vilda-kg-widok--przeglad .vilda-ko-kafel`).filter({ hasText: nazwa });

test('nowa wizyta: punkt z tej wizyty — karta przeliczona od razu, wiersz „ta wizyta”, prognoza z zapisanej wizyty, dopiski przy punktach', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const last = KURS[KURS.length - 1];
  const { frame, id } = await setup(page, { points: KURS, firstName: 'Od-Razu', age: 13, height: last.height, weight: last.weight });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '152.4', '43.0');
  await quiet(frame, id);
  await treatment(frame, 'Przegląd');
  const tempoPrzed = await kafel(frame, 'Tempo wzrastania').innerText();
  await chooseGhTab(frame, 'Punkty leczenia');

  // Każdy punkt ma własny preparat. Tylko wiek kostny zostaje pod pomiarem.
  const wiersz = pointId => frame.locator(`${BLOCK} tbody tr[data-gh-point-id="${pointId}"]`);
  await frame.locator(BLOCK).getByRole('button', { name: 'Pokaż wszystkie 8 punktów leczenia' }).click();
  await expect(frame.locator(`${BLOCK} tbody .vpt-ghp-c-preparat:visible`)).toHaveText(KURS.map(p => p.drug).reverse(), { useInnerText: true });
  await expect(frame.locator(`${BLOCK} .vpt-ghp-c-nakg .vpt-ghp-dop`)).toHaveCount(0);
  await expect(wiersz('fikc-od-7').locator('.vpt-ghp-c-pomiar .vpt-ghp-dop:visible')).toHaveText('wiek kostny 12,0 l.');
  await expect(wiersz('fikc-od-7').locator('.vpt-ghp-c-dop')).toBeHidden();
  await expect(wiersz('fikc-od-8').locator('.vpt-ghp-dop, .vpt-ghp-c-dop')).toHaveCount(0);

  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill('1,2');
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  // Decyzje 1 i 4: komunikat jak w edycji wizyty; bez linii „przeliczą się po zakończeniu wizyty”; zakładka zostaje.
  await expect(status(frame)).toContainText('Wskaźniki przeliczone.', { timeout: 30_000 });
  await expect(frame.locator(`${BLOCK} tr.is-this-visit .vpt-ghp-c-preparat`)).toHaveText(G);
  await expect(frame.locator('[data-treatment-gh-stale]')).toHaveCount(0);
  await expect(frame.locator(`${GH} .vilda-kg-seg [role="tab"][aria-selected="true"]`)).toHaveText('Punkty leczenia');
  await expect(frame.locator(`${GH} .vilda-kl-gh`)).toHaveCount(1);

  await chooseGhTab(frame, 'Przegląd');
  await expect(kafel(frame, 'Tempo wzrastania')).not.toHaveText(tempoPrzed);
  await expect(frame.locator(`${GH} .vilda-kl-gh`)).toContainText('9 punktów kontrolnych');

  // Decyzje 2 i 3: wiersz „ta wizyta” na górze tabeli; prognoza z zapisanej wizyty z linią nowej wizyty.
  await chooseGhTab(frame, 'Analiza');
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`)).toHaveCount(9);
  await expect(taWizyta(frame)).toHaveCount(1);
  await expect(taWizyta(frame).locator('td').first()).toContainText('ta wizyta');
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`).first()).toHaveClass('is-this-visit');
  await expect(frame.locator(`${GH} [data-kg-prognoza-wizyta]`)).toHaveText(/^Prognoza z wizyty z \d{2}\.\d{2}\.\d{4} — przeliczy się po zakończeniu wizyty\.$/);
  await expect(frame.locator(`${GH} .vilda-kg-widok--analiza`)).not.toContainText('Prognozy wg danych z');

  // Po zakończeniu wizyty: karta zapisanej wizyty, wiersz „ta wizyta” w „Tylko odczyt”, bez linii prognozy nowej wizyty.
  await finishVisit(frame, id);
  await treatment(frame, 'Analiza');
  await expect(taWizyta(frame)).toHaveCount(1);
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`).first()).toHaveClass('is-this-visit');
  await expect(frame.locator(`${GH} [data-kg-prognoza-wizyta]`)).toHaveCount(0);
  await expect(frame.locator(`${GH} .vilda-kg-widok--analiza`)).toContainText('Prognozy wg danych z');
  expect(errors).toEqual([]);
});

// V (decyzje właściciela 2026-12-10, makieta V1–V3): odznaka „ta wizyta” (lista i tabela), ostrzeżenie o innym pomiarze
// i dymek „Ta wizyta ma już punkt…” — tylko przy punkcie DODANYM w tej wizycie. Punkt z wcześniejszej wizyty z tego samego
// wieku (lata i miesiące): bez odznaki, bez ostrzeżenia, dymek o punkcie z wcześniejszej wizyty (brzmienie WK6 w. 4, 2026-12-11);
// także w „Tylko odczyt” po zakończeniu.
test('V: punkt z wcześniejszej wizyty w tym samym wieku — bez odznaki i ostrzeżenia, dymek „z wcześniejszej wizyty”', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const wczesniejszy = point('fikc-od-9', 'continue', 13, 5, 42.6, 152.1, 1.2, { drug: G });
  const lista = [...KURS, wczesniejszy];
  const { frame, id } = await setup(page, { points: lista, firstName: 'Bez-Odznaki', age: 13, height: 152.1, weight: 42.6 });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '152.4', '43.0'); // inny pomiar niż punkt z wcześniejszej wizyty (152,1 cm, 42,6 kg)
  await quiet(frame, id);
  await treatment(frame, 'Punkty leczenia');
  // Powiązanie rozstrzygnięte (wizyty pacjenta wczytane): w tej wizycie nie dodano punktu.
  const punktWizyty = () => frame.evaluate(({ pid, lista }) => window.VildaGhPunktyKarta.punktWizyty(pid, lista, 13 * 12 + 5), { pid: id, lista });
  await expect.poll(punktWizyty, { timeout: 30_000 }).toEqual({ stan: 'ok', id: null });
  await expect(frame.locator(`${BLOCK} tbody tr[data-gh-point-id="fikc-od-9"]`)).toBeVisible();
  await expect(frame.locator(`${BLOCK} tr.is-this-visit, ${BLOCK} .vpt-ghp-badge`)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} [data-gh-points-measure-differs]`)).toHaveCount(0);
  const przycisk = frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(przycisk).toHaveAttribute('aria-disabled', 'true');
  const dymek = await przycisk.evaluate(b => (b.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
    .map(i => (document.getElementById(i) || {}).textContent || '').join(' '));
  expect(dymek).toContain('W wieku 13 l. 5 mies. pacjent ma już punkt leczenia GH z wcześniejszej wizyty.');
  expect(dymek).not.toContain('Ta wizyta ma już punkt leczenia');
  await chooseGhTab(frame, 'Analiza');
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`)).toHaveCount(9);
  await expect(taWizyta(frame)).toHaveCount(0);
  await expect(frame.locator(`${GH} .vilda-kw-ta`)).toHaveCount(0);

  // „Tylko odczyt” tej wizyty: wcześniejsza wizyta (z tym punktem) jest wcześniejsza — w tabeli dalej bez odznaki.
  await finishVisit(frame, id);
  await treatment(frame, 'Analiza');
  await expect.poll(punktWizyty, { timeout: 30_000 }).toEqual({ stan: 'ok', id: null });
  await expect(frame.locator(`${GH} .vilda-kw-tab tbody tr`)).toHaveCount(9);
  await expect(taWizyta(frame)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('decyzja 7: pierwsze Włączenie w nowej wizycie — karta z zakładkami od razu, otwarta na „Punktach leczenia”', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const { frame, id } = await setup(page, { points: [], firstName: 'Pierwsze-Wlaczenie', age: 9, height: 131.0, weight: 27.0 });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '131.0', '27.0');
  await quiet(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await frame.locator(`${NATIVE} [data-treatment-root] [data-treatment-action="new-therapy"]`).click();
  await frame.locator('#vhomePatientTreatmentChooser').getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1' }).click();
  await expect(frame.locator(`${GH} .vilda-kg-seg`)).toHaveCount(0); // bez punktów — bloki bez zakładek
  await frame.locator(BLOCK).getByRole('button', { name: 'Włącz leczenie z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await dialog.getByLabel('Dawka podawana (mg/dobę)').pressSequentially('0,8');
  await dialog.getByRole('button', { name: 'Zapisz Włączenie', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await expect(status(frame)).toContainText('Wskaźniki przeliczone.', { timeout: 30_000 });
  await expect(frame.locator(`${GH} .vilda-kg-seg [role="tab"][aria-selected="true"]`)).toHaveText('Punkty leczenia');
  await expect(frame.locator(`${GH} .vilda-kg-seg [role="tab"]`)).toHaveText(['Przegląd', 'Wydanie leku', 'Punkty leczenia', 'Trend dawki', 'Analiza']);
  await expect(frame.locator(`${GH}`)).not.toContainText('pojawią się po zakończeniu wizyty');
  await expect(status(frame)).toBeFocused();
  await chooseGhTab(frame, 'Przegląd');
  await expect(frame.locator(`${GH} .vilda-kg-widok--przeglad`)).toContainText('0,03 mg/kg/d');
  // U5.3 (H1, H2): jeden punkt — bez zielonego „0,00”
  const odp = kafel(frame, 'Odpowiedź (ΔhSDS)');
  await expect(odp.locator('.vilda-ko-v')).toHaveText('—');
  await expect(odp.locator('.vilda-ko-sub')).toHaveText('po następnej kontroli');
  await expect(odp).not.toHaveClass(/vilda-kg-kafel--good/);
  await chooseGhTab(frame, 'Analiza');
  await expect(taWizyta(frame)).toHaveCount(1);
  const analiza = nazwa => frame.locator(`${GH} .vilda-gha-tile`).filter({ has: frame.locator('.vilda-gha-k', { hasText: nazwa }) });
  await expect(analiza('Odpowiedź (ΔhSDS)')).toHaveClass('vilda-gha-tile');
  await expect(analiza('Odpowiedź (ΔhSDS)').locator('.vilda-gha-v')).toHaveText('—');
  await expect(analiza('Przyrost całkowity').locator('.vilda-gha-v')).toHaveText('—');
  await expect(analiza('Przyrost całkowity').locator('.vilda-gha-sub')).toHaveText('po następnej kontroli');
  expect(errors).toEqual([]);
});
