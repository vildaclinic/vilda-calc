// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): blok „Punkty leczenia” w Karcie pacjenta otwartej w oknie
// (VildaAuthUI.showPatientCard, okno nad Gabinetem). Wariant zalecany Q1: lista widoczna, przyciski nieaktywne z powodem
// „Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.” (T3, rata 3 — także wsteczny i „Edytuj”), bez linków do wizyt. Karta innej osoby przy otwartej wizycie: jej własna
// lista z jej wersji, bez działań; otwarta wizyta i lista robocza pierwszej osoby bez zmian. Drugi test sprawdza wariant
// alternatywny Q1 (przełącznik w module podmieniony tylko w teście): okno punktu leży nad Kartą w oknie (z-index 999999)
// i Esc zamyka tylko okno punktu. Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

const HEADER = '#vhomeGabinetHeader';
const CARD = '.vilda-auth-card[role="dialog"]:has(.vhome-native-patient-card)';
const GH = `${CARD} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const DIALOG = '#vhomeGhPointDialog';
const IN_WINDOW = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS_A = [point('fikc-okno-a1', 'start', 9, 3, 26, 130, 0.8), point('fikc-okno-a2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-okno-a3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-okno-a4', 'continue', 12, 3, 38, 149, 1.1)];
const POINTS_B = [point('fikc-okno-b1', 'start', 8, 2, 24, 124, 0.5), point('fikc-okno-b2', 'continue', 9, 2, 27, 130, 0.6),
  point('fikc-okno-b3', 'continue', 10, 2, 30, 136, 0.7)];

async function setup(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
  const a = fictionalPatient({ firstName: 'Okno-Pierwszy', age: 13, height: 158, weight: 46 });
  a.ghTherapyPoints = POINTS_A;
  const b = fictionalPatient({ firstName: 'Okno-Druga', sex: 'F', age: 11, height: 140, weight: 32 });
  b.ghTherapyPoints = POINTS_B;
  const ids = await fixture.frame.evaluate(async values => {
    const out = [];
    for (const value of values) out.push((await window.VildaVault.savePatient(value, { dedup: false })).patientId);
    return out;
  }, [a, b]);
  const frame = fixture.frame;
  await openPatientOverview(frame, ids[0]);
  await openVisitAnalysis(frame, 'new');
  for (const [field, value] of [['#weight', '47.6'], ['#height', '160.4']]) {
    await frame.locator(field).fill(value); await frame.locator(field).dispatchEvent('change');
  }
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  const visit = await frame.evaluate(id => {
    const state = window.VildaHomeEncounter.state(id);
    return { mode: state.mode, visitId: state.visitId };
  }, ids[0]);
  expect(visit.mode).toBe('new');
  return { frame, a: ids[0], b: ids[1], visit };
}
// Karta w oknie nad Gabinetem (jak z katalogu pacjentów), od razu na „Leczeniu”; wzór home-leczenie-wybor-rodzaju.spec.mjs.
async function openCardWindow(frame, patientId) {
  await frame.evaluate(id => window.VildaAuthUI.showPatientCard(id, null,
    { homePatientPresentation: true, homePatientOpenerId: 'vhomeGabinetAnalysisTab' }, { activeTab: 'treatment' }), patientId);
  await expect(frame.locator(CARD)).toBeVisible();
  // Karta w oknie z Gabinetu: zakładki Przegląd · Punkty leczenia · Trend dawki · Analiza (bez „Wydania leku”, W9);
  // moduł bloku wczytuje się dopiero przy pokazaniu zakładki „Punkty leczenia”.
  const tab = frame.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name: 'Punkty leczenia', exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(BLOCK)).toBeVisible();
}
async function closeCardWindow(frame) {
  await frame.locator(CARD).getByRole('button', { name: /^Zamknij/ }).first().click();
  await expect(frame.locator(CARD)).toHaveCount(0);
}
const records = (frame, ids) => frame.evaluate(async list => Promise.all(list.map(async id =>
  (await window.VildaVault.getPatientVisits(id)).map(row => ({ visitId: row.visitId, rev: row.rev,
    points: (row.payload.ghTherapyPoints || []).map(p => p.id) })))), ids);
const working = frame => frame.evaluate(() => ({ store: window.VildaGhPunkty.wczytaj().map(p => p.id),
  document: (window.ghTherapyPoints || []).map(p => p.id), owner: window.VildaPanelPacjent.wlasciciel(),
  current: sessionStorage.getItem('vildaCurrentPatientId') }));

test('Karta w oknie (Q1): lista widoczna, przyciski nieaktywne z powodem, bez linków; Karta innej osoby przy otwartej wizycie pokazuje jej listę', async ({ page }) => {
  const { frame, a, b, visit } = await setup(page);
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  const before = await records(frame, [a, b]);
  const workingBefore = await working(frame);
  expect(workingBefore).toEqual({ store: POINTS_A.map(p => p.id), document: POINTS_A.map(p => p.id), owner: a, current: a });

  // Ta sama osoba, otwarta wizyta: lista robocza tej wizyty, dodawanie tylko w Karcie w Gabinecie.
  await openCardWindow(frame, a);
  let block = frame.locator(BLOCK);
  await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
  await expect(block).toHaveAttribute('data-gh-points-state', '4');
  await expect(block.locator('.vpt-ghp-meta')).toContainText('4 punkty leczenia · najnowsze na górze');
  await expect(block.locator('tbody tr').first()).toContainText('12 l. 3 mies.');
  let add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toBeDisabled();
  await expect(add).toHaveAccessibleDescription(IN_WINDOW);
  // Powód w dymku przycisku (decyzja właściciela 2026-12-08, bez notki w bloku), bez linków.
  await expect(block.locator('.vpt-ghp-tipwrap[data-gh-tip="glowny"] .vpt-ghp-tip')).toHaveText(IN_WINDOW);
  await expect(block.locator('.vpt-ghp-note')).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-tip button, .vpt-ghp-tip a')).toHaveCount(0);
  // Rata 3 (RW-4): punkt wsteczny i „Edytuj” też nieaktywne, z tym samym powodem w dymkach.
  const retro = block.getByRole('button', { name: 'Dodaj punkt wsteczny' });
  await expect(retro).toBeDisabled();
  await expect(retro).toHaveAccessibleDescription(IN_WINDOW);
  for (const edit of await block.locator('tbody [data-treatment-action="gh-edit"]').all()) {
    await expect(edit).toBeDisabled();
    await expect(edit).toHaveAccessibleDescription(IN_WINDOW);
  }
  await retro.evaluate(node => node.click());
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  // Nieaktywny przycisk nie otwiera okna punktu (także wywołany z kodu).
  await add.evaluate(node => node.click());
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await closeCardWindow(frame);

  // Karta innej osoby (B) przy otwartej wizycie A: lista i nagłówek z wersji B, bez działań i bez punktów A.
  await openCardWindow(frame, b);
  block = frame.locator(BLOCK);
  await expect(frame.locator(`${GH} .vpt-heading .vpt-meta`)).toHaveText('Program lekowy SNP · 3 punkty leczenia');
  await expect(block).toHaveAttribute('data-gh-points', 'odczyt');
  await expect(block).toHaveAttribute('data-gh-points-state', '4');
  await expect(block.locator('.vpt-ghp-meta')).toContainText('3 punkty leczenia · najnowsze na górze');
  await expect(block.locator('tbody tr')).toHaveCount(3);
  await expect(block.locator('tbody tr').first()).toContainText('10 l. 2 mies.');
  await expect(block.locator('tbody tr').first()).toContainText('0,7 mg/d');
  for (const age of ['12 l. 3 mies.', '11 l. 3 mies.', '13 l.']) await expect(block.locator('tbody')).not.toContainText(age);
  await expect(block.locator('tbody tr.is-this-visit')).toHaveCount(0);
  add = block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toBeDisabled();
  await expect(add).toHaveAccessibleDescription(IN_WINDOW);
  await expect(block.locator('.vpt-ghp-tip button, .vpt-ghp-tip a')).toHaveCount(0);
  await expect(block.locator('[data-gh-points-measure-differs]')).toHaveCount(0);
  await closeCardWindow(frame);

  // Otwarta wizyta A, jej lista robocza i sejf obu osób bez zmian.
  expect(await frame.evaluate(id => {
    const state = window.VildaHomeEncounter.state(id);
    return { mode: state.mode, visitId: state.visitId };
  }, a)).toEqual(visit);
  expect(await working(frame)).toEqual(workingBefore);
  expect(await records(frame, [a, b])).toEqual(before);
});

test('Karta w oknie, wariant alternatywny Q1 (przełącznik podmieniony w teście): okno punktu nad Kartą w oknie, Esc zamyka tylko okno punktu', async ({ page }) => {
  const { frame, a, b } = await setup(page);
  // Jedna linia w module (DECYZJE.dodawanieWKarcieWOknie) zmienia wariant — ten test pilnuje, że wtedy okno punktu
  // (warstwa górna <dialog>) przykrywa Kartę w oknie (z-index 999999), a nie leży pod nią. Trasa po setup: późniejsza
  // trasa Playwrighta ma pierwszeństwo przed ogólną z setup, a moduł wczytuje się dopiero przy pokazaniu sekcji GH.
  let swapped = 0;
  await page.route('**/vilda_gh_punkty_karta.js*', async route => {
    const response = await route.fetch();
    const body = await response.text();
    const changed = body.replace('dodawanieWKarcieWOknie: false,', 'dodawanieWKarcieWOknie: true,');
    if (changed !== body) swapped += 1;
    await route.fulfill({ response, body: changed });
  });
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  const before = await records(frame, [a, b]);
  await openCardWindow(frame, a);
  expect(swapped, 'kontrola: moduł z przełącznikiem w wariancie alternatywnym').toBe(1);
  const card = frame.locator(CARD);
  // Karta w oknie leży w #vilda-auth-ui-root (z-index 999999, --z-auth-root), nie w warstwie górnej.
  expect(await card.evaluate(node => {
    const root = node.closest('#vilda-auth-ui-root');
    return { zIndex: root && getComputedStyle(root).zIndex, modal: node.matches(':modal') };
  })).toEqual({ zIndex: '999999', modal: false });
  const add = frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await expect(add).toBeEnabled();
  await add.click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  const layers = await dialog.evaluate(node => {
    const rect = node.getBoundingClientRect(), card = document.querySelector('.vilda-auth-card[role="dialog"]');
    const cardRect = card.getBoundingClientRect();
    const hit = (x, y) => document.elementFromPoint(x, y);
    // Środek okna punktu oraz punkt Karty poza oknem punktu (tło okna punktu).
    const inside = hit(rect.left + rect.width / 2, rect.top + 20);
    const outsideX = cardRect.left + 8 < rect.left ? cardRect.left + 8 : cardRect.right - 8;
    const outside = hit(outsideX, cardRect.top + 8);
    return { modal: node.matches(':modal'), inside: node.contains(inside), outsideIsBackdrop: outside === node,
      cardUnder: !card.contains(inside) && !card.contains(outside) };
  });
  expect(layers).toEqual({ modal: true, inside: true, outsideIsBackdrop: true, cardUnder: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(add).toBeFocused();
  expect(await records(frame, [a, b])).toEqual(before);
});
