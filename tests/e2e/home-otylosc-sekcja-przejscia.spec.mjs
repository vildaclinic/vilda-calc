// P-OTYLOSC-DO-KARTY, etap 2: przejścia sekcji „Leczenie otyłości” — zapis wpisu, skok z Notatek, pusta sekcja z drogą do
// DocPro i powrotem, stany błędu. Stany i kolejność na liście: home-otylosc-sekcja.spec.mjs. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { GH, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { BLAD_DOKUMENTACJI, CHOOSER, CHWILA, NAGLOWEK, NIECZYTELNY_WPIS, OTYLOSC, SEKCJA, USUNIETY_WPIS, leczenie, lista, naLiscie, nastolatek, otworz, wOknie, wSejfie } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

const dodaj = frame => frame.locator(`${ROOT} [data-treatment-action="new-therapy"]`);
async function pustaSekcja(frame) {
  await treatmentAdd(frame, ROOT, 'new-therapy');
  await expect(wOknie(frame)).toHaveAccessibleDescription('Lek i kontrole masy · Włączenie na razie w DocPro');
  await wOknie(frame).click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  return frame.locator(SEKCJA);
}

test('„+ Kontynuacja” z sekcji: nagłówek i lista leczeń idą za zapisem, wybór leczenia zostaje', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  await naLiscie(frame, 'Wegovy').click();
  const sekcja = frame.locator(SEKCJA);
  await sekcja.getByRole('button', { name: 'Kontynuacja' }).click();
  await frame.locator('#vdoDate').fill('2026-12-01'); await frame.locator('#vdoW').fill('67,8');
  await frame.getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026', { timeout: 20_000 });
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (4)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(sekcja).toBeVisible(); await expect(frame.locator(GH)).toBeHidden();
  await expect(naLiscie(frame, 'Wegovy')).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator(`${ROOT} .vilda-ko-karta`)).toHaveCount(1);
});

test('łącze z Notatek otwiera „Wpisy” otyłości, choć ostatnio wybrane było GH', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { przed: async id => {
    const D = window.VildaDziennikOtylosci, migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const plan = D.planNowego(await D.wczytaj(id, migawka), id, { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 4, weight: 68.1, weightSource: 'pacjent', dose: '2,4 mg / tydz.' });
    await D.zapisz(id, plan.wersje);
  } });
  await expect(frame.locator(GH)).toBeVisible(); await expect(frame.locator(SEKCJA)).toBeHidden();
  await showCardTab(frame, 'notes');
  await frame.locator('.vilda-ob-dz-notes-link button').click();
  const sekcja = frame.locator(SEKCJA), wpisy = sekcja.getByRole('tab', { name: /^Wpisy/ });
  await expect(sekcja).toBeVisible();
  await expect(wpisy).toHaveAttribute('aria-selected', 'true'); await expect(wpisy).toBeFocused();
  await expect(sekcja.locator('.vdo-item').first()).toBeInViewport();
  await expect(naLiscie(frame, 'Wegovy')).toHaveAttribute('aria-selected', 'true');
  // Zwykłe przejście na „Leczenie” po skoku nie wybiera już otyłości samo.
  await naLiscie(frame, 'rhGH').click(); await showCardTab(frame, 'notes'); await showCardTab(frame, 'treatment');
  await expect(frame.locator(GH)).toBeVisible(); await expect(sekcja).toBeHidden();
});

test('łącze z Notatek przy samych usuniętych wpisach też prowadzi do sekcji otyłości', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }), { przed: USUNIETY_WPIS });
  await showCardTab(frame, 'notes');
  await frame.locator('.vilda-ob-dz-notes-link button').click();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  await expect(frame.locator(`${SEKCJA} .vdo-title`)).toBeFocused();
});

test('pacjent bez wpisów, „Tylko odczyt”: sekcja mówi o Włączeniu w DocPro, przycisk czeka na wizytę, „Anuluj” oddaje fokus', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek());
  const przed = await wSejfie(frame, id), sekcja = await pustaSekcja(frame);
  await expect(sekcja).toBeFocused();
  await expect(sekcja).toHaveAccessibleName('Leczenie otyłości');
  await expect(sekcja).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await expect(sekcja).toContainText('Pierwszym wpisem jest Włączenie. Dodaje się je na razie w DocPro, w rozpoczętej wizycie. Kolejne wpisy dodasz już tutaj przyciskiem „+ Kontynuacja”.');
  const przycisk = sekcja.getByRole('button', { name: 'Włączenie w DocPro →' });
  await expect(przycisk).toBeDisabled();
  await expect(przycisk).toHaveAccessibleDescription('Rozpocznij wizytę, aby dodać Włączenie.');
  await expect(frame.getByText('Nie zapisano jeszcze leczenia.')).toHaveCount(0);
  await sekcja.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(SEKCJA)).toHaveCount(0);
  await expect(dodaj(frame)).toBeFocused();
  await expect(frame.getByText('Nie zapisano jeszcze leczenia.')).toBeVisible();
  expect(await wSejfie(frame, id)).toEqual(przed);
});

test('pusta sekcja obok GH: ostatnia na liście, „Anuluj” wraca do GH', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }));
  const sekcja = await pustaSekcja(frame);
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Otyłość']);
  await expect(naLiscie(frame, 'Otyłość')).toHaveAttribute('aria-selected', 'true');
  await expect(sekcja).toBeVisible(); await expect(frame.locator(GH)).toBeHidden();
  await sekcja.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(GH)).toBeVisible(); await expect(frame.locator(SEKCJA)).toHaveCount(0);
  await expect(frame.locator(`${ROOT} .vpt-menu-button`)).toBeFocused();
});

test('pierwsze Włączenie: Karta → DocPro → zapis → powrót, sekcja pokazuje leczenie zamiast pustej', async ({ page }) => {
  page.on('dialog', okno => okno.accept());
  const { frame, id } = await otworz(page, nastolatek());
  await runCardAction(frame, 'start');
  await expect.poll(() => frame.evaluate(pid => window.VildaHomeEncounter.state(pid).mode, id)).toBe('new');
  await leczenie(frame);
  const sekcja = await pustaSekcja(frame), przycisk = sekcja.getByRole('button', { name: 'Włączenie w DocPro →' });
  await expect(przycisk).toBeEnabled(); await expect(sekcja).not.toContainText('Rozpocznij wizytę');
  await przycisk.click();
  await expect(page).toHaveURL(/#\/docpro$/, { timeout: 30_000 });
  const docpro = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(docpro);
  const zgoda = docpro.locator('#professionalConfirmBtn');
  if (await zgoda.isVisible()) await zgoda.click();
  await expect(docpro.locator('#obesityTherapyActionMsg')).toContainText('Wpisz pomiary z tej wizyty', { timeout: 30_000 });
  await expect(docpro.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await docpro.locator('#obesityAge').fill('13'); await docpro.locator('#obesityAgeMonths').fill('5');
  await docpro.locator('#obesityWeight').fill('68,5'); await docpro.locator('#obesityHeight').fill('151');
  await docpro.locator('#obesityMonDrug').selectOption({ index: 1 });
  await docpro.locator('#obesityDose').fill('0,25 mg / tydz.'); await docpro.locator('#obesityDate').fill('2026-12-10');
  await docpro.locator('#obesityMonitorSection .obm-visit button', { hasText: 'Włączenie leczenia' }).click();
  await expect.poll(() => docpro.evaluate(async pid => (await window.VildaDziennikOtylosci.wczytaj(pid, [])).wpisy.length, id), { timeout: 20_000 }).toBe(1);
  await (await visibleChromeMenu(page)).getByRole('link', { name: 'Start', exact: true }).click();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await frame.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await leczenie(frame);
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne', { timeout: 30_000 });
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toContainText('od 10.12.2026');
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (1)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(sekcja.getByRole('button', { name: 'Kontynuacja' })).toBeVisible();
  await expect(sekcja.locator('.vpt-slot-empty')).toHaveCount(0);
});

test('wpisów nie da się odczytać: sekcja nie twierdzi, że ich nie ma, i nie prowadzi do Włączenia', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek(), { przed: NIECZYTELNY_WPIS });
  const sekcja = await pustaSekcja(frame);
  await expect(sekcja).toContainText('Nie udało się odczytać wpisów leczenia.');
  await expect(sekcja).toContainText('Ten pacjent może mieć wpisy, których teraz nie widać. Nie dodawaj Włączenia, dopóki się nie wczytają.');
  await expect(sekcja).not.toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await expect(sekcja.getByRole('button', { name: 'Włączenie w DocPro →' })).toHaveCount(0);
  await sekcja.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(sekcja).toBeFocused();
  await expect(sekcja).toContainText('Nie udało się odczytać wpisów leczenia.');
  await sekcja.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(frame.locator(SEKCJA)).toHaveCount(0);
});

test('błąd odczytu dokumentacji leczenia: karta otyłości zostaje widoczna przy GH; po udanym odczycie wraca lista leczeń', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { gotowe: false, przed: BLAD_DOKUMENTACJI });
  await expect(frame.locator(ROOT)).toContainText('Nie udało się odczytać dokumentacji leczenia.');
  await expect(frame.locator(`${SEKCJA} .vilda-ko-karta`)).toBeVisible();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026');
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(frame.locator(SEKCJA)).not.toHaveAttribute('role', 'tabpanel');
  // Karta GH stoi osobno, z własnym nagłówkiem — nie pod nagłówkiem „Leczenie otyłości”.
  await expect(frame.locator(`${SEKCJA} .vilda-kl-gh`)).toHaveCount(0);
  await expect(frame.locator(`${ROOT} .vilda-kl-gh .vilda-gh-summary-head`)).toContainText('Leczony hormonem wzrostu (rhGH)');
  await expect(frame.locator(`${ROOT} .vilda-kl-gh .vilda-gh-summary-head`)).toBeVisible();
  await frame.evaluate(() => { window.fikcyjnyBladOdczytu = false; });
  await frame.locator(`${ROOT} .vpt-content`).getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(lista(frame)).toHaveText(['rhGH· aktywne', 'Wegovy· aktywne']);
  await expect(frame.locator(GH)).toBeVisible(); await expect(frame.locator(SEKCJA)).toBeHidden();
});
