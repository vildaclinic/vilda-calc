// P-OTYLOSC-DO-KARTY, etap 2: sekcja „Leczenie otyłości”, gdy wpisy są gdzie indziej, niż patrzy Karta, albo odczyt się nie udał,
// oraz skok z Notatek i Karta w oknie. Usterki potwierdzone w niezależnej recenzji 2026-12-23. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { NATIVE, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { BLAD_DOKUMENTACJI, CHOOSER, CHWILA, DIETA, LEK_Z_NOTATKI, NAGLOWEK, OKNO, OTYLOSC, SEKCJA, USUNIETY_WPIS, WPISY_I_ROZPOZNANIA, WPISY_W_DZIENNIKU,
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

test('same usunięte wpisy w starszej wizycie, dawne wpisy w najnowszej: nagłówek nie twierdzi, że wpisów nie ma', async ({ page }) => {
  page.on('dialog', okno => okno.accept());
  const { frame, id } = await otworz(page, nastolatek());
  const wizyty = await dodajWizyty(frame, id, [['2026-01-10', 12, 6, 145, 72.5, []], ['2026-12-01', 13, 5, 151.2, 68.1, OTYLOSC]]);
  await frame.evaluate(USUNIETY_WPIS, id);
  await openVisitAnalysis(frame, 'restore', wizyty.find(w => w.dzien === '2026-01-10').visitId);
  await leczenie(frame);
  await expect(frame.locator(SEKCJA).getByRole('button', { name: /^Usunięte wpisy \(1\)/ })).toBeVisible();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('W tej wizycie nie ma wpisów leczenia. Wpisy są w najnowszej wizycie (01.12.2026). Otwórz ją, aby je zobaczyć. Nie dodawaj drugiego Włączenia.');
});

test('lek z notatki i usunięty wpis: nagłówek nie mówi o wpisach, których nie widać', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek(), { przed: USUNIETY_WPIS });
  await frame.evaluate(LEK_Z_NOTATKI, id);
  const opis = frame.locator(`${NAGLOWEK} .vpt-meta`);
  await expect(opis).toHaveText('Wegovy · dane tylko z notatek o lekach');
  await page.waitForTimeout(5_500); // dłużej niż SLOT_WAIT_MS, po którym zmieniał się opis
  await expect(opis).toHaveText('Wegovy · dane tylko z notatek o lekach');
  await expect(frame.locator(SEKCJA).getByRole('button', { name: /^Usunięte wpisy \(1\)/ })).toBeVisible();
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

test('Karta w oknie: łącze z Notatek kliknięte, zanim wczyta się dokumentacja leczenia — wpisy zostają na ekranie', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: WPISY_I_ROZPOZNANIA, episodes: [DIETA] });
  await frame.evaluate(() => {
    const store = window.VildaPatientTreatmentStore;
    window.VildaPatientTreatmentStore = { ...store, createScope: opcje => {
      const scope = store.createScope(opcje);
      return { ...scope, read: async () => { await new Promise(koniec => { window.dokonczOdczyt = koniec; }); return scope.read(); } };
    } };
  });
  await otworzOkno(frame, id, 'notes');
  await frame.locator(`${OKNO} .vilda-ob-dz-notes-link button`).click();
  const wpisy = wKarcieWOknie(frame).getByRole('tab', { name: /^Wpisy/ });
  await expect(wpisy).toBeFocused(); await expect(frame.locator(`${OKNO} [data-treatment-root]`)).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => fokusWidac(frame)).toBe(true); await page.waitForTimeout(1200);
  await frame.evaluate(() => window.dokonczOdczyt());
  await expect(frame.locator(`${OKNO} [data-treatment-therapy-module="otylosc"]`)).toHaveCount(1);
  await expect(wpisy).toBeFocused(); await expect.poll(() => fokusWidac(frame)).toBe(true);
});

test('Karta w oknie: wpis przychodzi w tle, a okno nie przeskakuje, gdy lekarz przewinął gdzie indziej', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { episodes: [DIETA] });
  await otworzOkno(frame, id);
  await frame.locator(`${OKNO} [data-treatment-action="new-therapy"]`).first().click(); await wOknie(frame).click();
  await expect(wKarcieWOknie(frame)).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  const przewiniecie = (doGory = false) => frame.evaluate(({ okno, doGory }) => {
    let box = document.querySelector(`${okno} [data-treatment-root]`);
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (doGory) box.scrollTop = 0;
    return box.scrollTop;
  }, { okno: OKNO, doGory });
  expect(await przewiniecie()).toBeGreaterThan(0); expect(await przewiniecie(true)).toBe(0);
  await expect(wKarcieWOknie(frame)).not.toBeInViewport();
  await frame.evaluate(WPISY_W_DZIENNIKU, id);
  await expect(wKarcieWOknie(frame).locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026', { timeout: 20_000 });
  await expect(wKarcieWOknie(frame).locator('[data-widok="wpisy"]')).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await page.waitForTimeout(500); expect(await przewiniecie()).toBe(0);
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
    // Karta w oknie czyta notatki sprzed wpisu i sama się już nie odświeża; ponowienie całej dokumentacji mają testy niżej.
    const odczyt = V.listPatientNotesForPatient; window.fikcyjnieBezWpisow = false;
    V.listPatientNotesForPatient = async function () {
      const notatki = await odczyt.apply(V, arguments);
      return window.fikcyjnieBezWpisow ? notatki.filter(n => n.category !== D.KATEGORIA) : notatki;
    };
    const wczytaj = D.wczytaj; window.fikcyjnyBladDziennika = false;
    window.VildaDziennikOtylosci = Object.freeze({ ...D, wczytaj: (...a) => (window.fikcyjnyBladDziennika ? Promise.reject(new Error('fikcyjny błąd odczytu')) : wczytaj(...a)) });
  } });
  await frame.evaluate(() => { window.fikcyjnieBezWpisow = true; window.fikcyjnyBladDziennika = true; });
  await otworzOkno(frame, id);
  const okno = frame.locator(OKNO), korzen = okno.locator('[data-treatment-root]');
  await expect(korzen).not.toHaveAttribute('aria-busy', 'true'); await expect(korzen.locator('[data-treatment-module="otylosc"]')).toHaveCount(0);
  await okno.locator('[data-treatment-action="new-therapy"]').first().click(); await wOknie(frame).click();
  const sekcja = wKarcieWOknie(frame);
  await expect(sekcja).toContainText('Nie udało się odczytać wpisów leczenia.');
  await frame.evaluate(() => { window.fikcyjnieBezWpisow = false; window.fikcyjnyBladDziennika = false; });
  await sekcja.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.06.2026', { timeout: 15_000 });
  await expect(sekcja.locator('[data-widok="wpisy"]')).toHaveText('Wpisy (1)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(sekcja.locator('.vpt-slot-empty')).toHaveCount(0);
  await expect(sekcja).toBeFocused(); await expect(sekcja).toBeInViewport();
});

for (const wOknieKarty of [false, true]) {
  test(`${wOknieKarty ? 'Karta w oknie' : 'Gabinet'}, notatki nie do odczytania przy otwieraniu Karty: „Spróbuj ponownie” pokazuje też leczenie otyłości`, async ({ page }) => {
    const awaria = async id => {
      const D = window.VildaDziennikOtylosci, V = window.VildaVault;
      const plan = D.planNowego(await D.wczytaj(id, []), id, { type: 'start', dateISO: '2026-06-17', ageYears: 13, ageMonths: 0, weight: 70.4, height: 148.4, drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '0,25 mg / tydz.' }, {});
      await D.zapisz(id, plan.wersje);
      const odczyt = V.listPatientNotesForPatient; window.fikcyjnyBladNotatek = true;
      V.listPatientNotesForPatient = function () { return window.fikcyjnyBladNotatek ? Promise.reject(new Error('fikcyjny błąd odczytu')) : odczyt.apply(V, arguments); };
    };
    const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: awaria, gotowe: false });
    if (wOknieKarty) await otworzOkno(frame, id);
    const korzen = frame.locator(wOknieKarty ? `${OKNO} [data-treatment-root]` : ROOT);
    await expect(korzen).toContainText('Nie udało się odczytać dokumentacji leczenia.');
    await frame.evaluate(() => { window.fikcyjnyBladNotatek = false; });
    await korzen.locator('.vpt-content > .vpt-button', { hasText: 'Spróbuj ponownie' }).click();
    await expect(korzen.locator('[data-treatment-module="otylosc"] > .vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.06.2026', { timeout: 15_000 });
    await expect(korzen.locator('[data-treatment-module="otylosc"] [data-widok="wpisy"]')).toHaveText('Wpisy (1)'); // liczba wpisów stoi na zakładce, nie w nagłówku
    await expect(korzen).not.toContainText('Nie zapisano jeszcze leczenia.');
  });
}

test('Karta w oknie, wpisy zapisane podczas błędu dokumentacji: po „Spróbuj ponownie” pusta sekcja nie powtarza, że wpisów nie ma', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: `() => { (${BLAD_DOKUMENTACJI})(); window.fikcyjnyBladOdczytu = false; }` });
  await otworzOkno(frame, id);
  const okno = frame.locator(OKNO), sekcja = wKarcieWOknie(frame);
  await okno.locator('[data-treatment-action="new-therapy"]').first().click(); await wOknie(frame).click();
  await expect(sekcja).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await frame.evaluate(() => { window.fikcyjnyBladOdczytu = true; });
  await frame.evaluate(WPISY_W_DZIENNIKU, id);
  await expect(okno.locator('[data-treatment-root]')).toContainText('Nie udało się odczytać dokumentacji leczenia.', { timeout: 15_000 });
  await frame.evaluate(() => { window.fikcyjnyBladOdczytu = false; });
  const ponow = okno.locator('.vpt-content > .vpt-button', { hasText: 'Spróbuj ponownie' });
  // Karta mogła już sama wczytać się ponownie i przycisk znika; o wyniku mówi nagłówek sekcji niżej.
  if (await ponow.count()) await ponow.click({ timeout: 3000 }).catch(() => {});
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026', { timeout: 15_000 });
  await expect(sekcja.locator('[data-widok="wpisy"]')).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await expect(sekcja).not.toContainText('Nie zapisano jeszcze wpisów leczenia.');
});

test('Karta w oknie z błędem dokumentacji: GH ma własny nagłówek, a nagłówek otyłości idzie za zapisanym wpisem', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }), { gotowe: false, przed: BLAD_DOKUMENTACJI });
  await otworzOkno(frame, id);
  const korzen = frame.locator(`${OKNO} [data-treatment-root]`), sekcja = wKarcieWOknie(frame);
  await expect(korzen).toContainText('Nie udało się odczytać dokumentacji leczenia.');
  await expect(sekcja.locator('.vilda-kl-gh')).toHaveCount(0);
  await expect(korzen.locator('.vilda-kl-gh .vilda-gh-summary-head')).toBeVisible();
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026');
  await expect(sekcja.locator('[data-widok="wpisy"]')).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  await sekcja.getByRole('button', { name: 'Kontynuacja' }).click();
  await frame.locator('#vdoDate').fill('2026-12-01'); await frame.locator('#vdoW').fill('67,8');
  await frame.getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await expect(sekcja.getByRole('tab', { name: 'Wpisy (4)' })).toBeVisible({ timeout: 20_000 });
  await expect(sekcja.locator('.vpt-heading .vpt-meta')).toHaveText('Wegovy · od 17.01.2026');
  await expect(sekcja.locator('[data-widok="wpisy"]')).toHaveText('Wpisy (4)'); // liczba wpisów stoi na zakładce, nie w nagłówku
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
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026', { timeout: 20_000 });
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  const widziane = await frame.evaluate(() => [...window.widziane]);
  expect(widziane.filter(t => /Nie udało się|nie pokazuje/.test(t))).toEqual([]);
});
