// P-OTYLOSC-DO-KARTY, etap 2: sekcja „Leczenie otyłości”, gdy wpisy są gdzie indziej, niż patrzy Karta, albo odczyt się nie udał,
// oraz skok z Notatek i Karta w oknie. Usterki potwierdzone w niezależnej recenzji 2026-12-23. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { NATIVE, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { BLAD_DOKUMENTACJI, CHOOSER, CHWILA, NAGLOWEK, OKNO, OTYLOSC, SEKCJA, WPISY_W_DZIENNIKU,
  dodajWizyty, fokusWidac, leczenie, nastolatek, otworz, otworzOkno, wKarcieWOknie, wOknie } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', chwila: CHWILA });
test.setTimeout(240_000);

const DOCPRO = { name: 'Włączenie w DocPro →' };
async function pustaSekcja(frame) {
  await treatmentAdd(frame, ROOT, 'new-therapy'); await wOknie(frame).click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  return frame.locator(SEKCJA);
}

test('starsza wizyta w edycji, dawne wpisy tylko w najnowszej: sekcja mówi, gdzie są, i nie prowadzi do drugiego Włączenia', async ({ page }) => {
  page.on('dialog', okno => okno.accept());
  const { frame, id } = await otworz(page, nastolatek());
  const wizyty = await dodajWizyty(frame, id, [['2026-01-10', 12, 6, 145, 72.5, []], ['2026-12-01', 13, 5, 151.2, 68.1, OTYLOSC]]);
  await openVisitAnalysis(frame, 'restore', wizyty.find(w => w.dzien === '2026-01-10').visitId);
  await leczenie(frame);
  const sekcja = await pustaSekcja(frame);
  await expect(sekcja).toContainText('W tej wizycie nie ma wpisów leczenia.');
  await expect(sekcja).toContainText('Wpisy są w najnowszej wizycie (01.12.2026). Otwórz ją, aby je zobaczyć. Nie dodawaj drugiego Włączenia.');
  await expect(sekcja).not.toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await expect(sekcja.getByRole('button', DOCPRO)).toHaveCount(0);
  await expect(sekcja.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveCount(0);
});

test('wpisy tylko w starszej wizycie: sekcja o nich mówi, Włączenie zostaje dostępne', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek());
  await dodajWizyty(frame, id, [['2026-10-01', 13, 3, 150, 69, OTYLOSC], ['2026-12-01', 13, 5, 151.2, 68.1, []]]);
  await leczenie(frame);
  const sekcja = await pustaSekcja(frame);
  await expect(sekcja).toContainText('W tej wizycie nie ma wpisów leczenia.');
  await expect(sekcja).toContainText('Wpisy są w wizycie z 01.10.2026. Sprawdź je, zanim dodasz Włączenie.');
  await expect(sekcja.getByRole('button', DOCPRO)).toHaveCount(1);
});

test('lek z notatki i nieczytelny wpis: nagłówek nie twierdzi, że są tylko notatki', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek(), { przed: async id => {
    await window.VildaVault.savePatientNote({ patientId: id, category: 'leczenie-otylosci', clinicalDateISO: '2026-09-01', title: 'Fikcyjny wpis', body: 'Treść nie do odczytania' });
    await window.VildaVault.savePatientNote({ patientId: id, category: 'medication', clinicalDateISO: '2026-09-01', title: 'Wegovy', body: 'Fikcyjna notatka.',
      medication: { name: 'Wegovy', dose: '0,25 mg', action: 'start' } });
  } });
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne (wg notatek)');
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · nie udało się odczytać wpisów leczenia');
});

test('czytnik ekranu i klawiatura: wynik sprawdzenia trafia do stałego komunikatu, powód nieaktywnego przycisku da się usłyszeć', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek());
  await frame.evaluate(() => {
    window.komunikaty = [];
    new MutationObserver(zmiany => zmiany.forEach(z => {
      const zywy = z.target.nodeType === 1 && z.target.closest('[role="status"]');
      if (zywy && zywy.textContent) window.komunikaty.push(zywy.textContent);
    })).observe(document.body, { childList: true, subtree: true });
  });
  const sekcja = await pustaSekcja(frame);
  await expect.poll(() => frame.evaluate(() => window.komunikaty)).toContain('Nie zapisano jeszcze wpisów leczenia. Pierwszym wpisem jest Włączenie. Dodaje się je na razie w DocPro, w rozpoczętej wizycie. Kolejne wpisy dodasz już tutaj przyciskiem „+\u00a0Kontynuacja”. Rozpocznij wizytę, aby dodać Włączenie.');
  await expect(sekcja).toBeFocused();
  await page.keyboard.press('Tab');
  const przycisk = sekcja.getByRole('button', DOCPRO);
  await expect(przycisk).toBeFocused(); await expect(przycisk).toHaveAttribute('aria-disabled', 'true');
  await expect(przycisk).toHaveAccessibleDescription('Rozpocznij wizytę, aby dodać Włączenie.');
  await page.keyboard.press('Enter');
  await expect(sekcja).toBeVisible(); await expect(page).not.toHaveURL(/docpro/);
  await expect(sekcja.locator('.vpt-slot-live')).toHaveText('', { timeout: 10_000 });
});

test('Karta w oknie: łącze z Notatek przewija okno do wpisów otyłości', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: WPISY_W_DZIENNIKU });
  await otworzOkno(frame, id, 'notes');
  await frame.locator(`${OKNO} .vilda-ob-dz-notes-link button`).click();
  const sekcja = wKarcieWOknie(frame);
  await expect(sekcja.getByRole('tab', { name: /^Wpisy/ })).toBeFocused();
  await expect.poll(() => fokusWidac(frame)).toBe(true);
  await expect(sekcja.locator('.vpt-heading h4')).toBeInViewport(); await expect(sekcja.locator('.vdo-item').first()).toBeInViewport();
  // Płynne przewijanie z vilda_auth_ui.js nie cofa potem okna.
  await page.waitForTimeout(1200);
  await expect(sekcja.locator('.vpt-heading h4')).toBeInViewport(); expect(await fokusWidac(frame)).toBe(true);
});

test('Karta w oknie: „Anuluj” pustej sekcji oddaje fokus przyciskowi widocznemu na ekranie', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { episodes: [{ title: 'Dieta fikcyjna', method: 'nonpharmacological', status: 'active', startDateISO: '2026-02-20' }] });
  await otworzOkno(frame, id);
  const dodaj = frame.locator(`${OKNO} [data-treatment-action="new-therapy"]`).first();
  await dodaj.click(); await wOknie(frame).click();
  await expect(wKarcieWOknie(frame)).toBeFocused();
  await wKarcieWOknie(frame).getByRole('button', { name: 'Anuluj', exact: true }).press('Enter');
  await expect(wKarcieWOknie(frame)).toHaveCount(0); await expect(dodaj).toBeFocused();
  expect(await fokusWidac(frame)).toBe(true);
});

test('Karta w oknie po chwilowym błędzie odczytu wpisów: otwarcie sekcji i „Spróbuj ponownie” pokazują leczenie', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: async id => {
    const D = window.VildaDziennikOtylosci, V = window.VildaVault;
    const plan = D.planNowego(await D.wczytaj(id, []), id, { type: 'start', dateISO: '2026-06-17', ageYears: 13, ageMonths: 0, weight: 70.4, height: 148.4, drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '0,25 mg / tydz.' }, {});
    await D.zapisz(id, plan.wersje);
    const odczyt = V.listPatientNotesForPatient; window.fikcyjnyBladNotatek = false;
    V.listPatientNotesForPatient = function () { return window.fikcyjnyBladNotatek ? Promise.reject(new Error('fikcyjny błąd odczytu')) : odczyt.apply(V, arguments); };
    const wczytaj = D.wczytaj; window.fikcyjnyBladDziennika = false;
    window.VildaDziennikOtylosci = Object.freeze({ ...D, wczytaj: (...a) => (window.fikcyjnyBladDziennika ? Promise.reject(new Error('fikcyjny błąd odczytu')) : wczytaj(...a)) });
  } });
  await frame.evaluate(() => { window.fikcyjnyBladNotatek = true; });
  await otworzOkno(frame, id);
  const okno = frame.locator(OKNO), korzen = okno.locator('[data-treatment-root]');
  await expect(korzen).toContainText('Nie udało się odczytać dokumentacji leczenia.');
  await frame.evaluate(() => { window.fikcyjnyBladNotatek = false; window.fikcyjnyBladDziennika = true; });
  await korzen.locator('.vpt-content > .vpt-button', { hasText: 'Spróbuj ponownie' }).click();
  await okno.locator('[data-treatment-action="new-therapy"]').first().click(); await wOknie(frame).click();
  const sekcja = wKarcieWOknie(frame);
  await expect(sekcja).toContainText('Nie udało się odczytać wpisów leczenia.');
  await frame.evaluate(() => { window.fikcyjnyBladDziennika = false; });
  await sekcja.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.06.2026 · 1 wpis', { timeout: 15_000 });
  await expect(sekcja.locator('.vpt-slot-empty')).toHaveCount(0);
  await expect(sekcja).toBeFocused(); await expect(sekcja).toBeInViewport();
});

test('Karta w oknie z błędem dokumentacji: GH ma własny nagłówek, a nagłówek otyłości idzie za zapisanym wpisem', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { gotowe: false, przed: BLAD_DOKUMENTACJI });
  await otworzOkno(frame, id);
  const korzen = frame.locator(`${OKNO} [data-treatment-root]`), sekcja = wKarcieWOknie(frame);
  await expect(korzen).toContainText('Nie udało się odczytać dokumentacji leczenia.');
  await expect(sekcja.locator('.vilda-kl-gh')).toHaveCount(0);
  await expect(korzen.locator('.vilda-kl-gh .vilda-gh-summary-head')).toBeVisible();
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026 · 3 wpisy');
  await sekcja.getByRole('button', { name: 'Kontynuacja' }).click();
  await frame.locator('#vdoDate').fill('2026-12-01'); await frame.locator('#vdoW').fill('67,8');
  await frame.getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await expect(sekcja.getByRole('tab', { name: 'Wpisy (4)' })).toBeVisible({ timeout: 20_000 });
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026 · 4 wpisy');
  await expect(korzen.locator('.vilda-kl-gh .vilda-gh-summary-head')).toBeVisible();
});

test('pierwszy wpis zapisany w tle: otwarta pusta sekcja przechodzi w leczenie bez komunikatu o błędzie', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }));
  const sekcja = await pustaSekcja(frame);
  await expect(sekcja).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await frame.evaluate(sel => {
    window.widziane = new Set();
    const klatka = () => { const s = document.querySelector(sel); if (s) window.widziane.add(s.querySelector('.vpt-heading .vpt-meta')?.textContent); requestAnimationFrame(klatka); }; klatka();
  }, `${NATIVE} [data-treatment-module="otylosc"]`);
  await frame.evaluate(WPISY_W_DZIENNIKU, id);
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026 · 3 wpisy', { timeout: 20_000 });
  const widziane = await frame.evaluate(() => [...window.widziane]);
  expect(widziane.filter(t => /Nie udało się|nie pokazuje/.test(t))).toEqual([]);
});
