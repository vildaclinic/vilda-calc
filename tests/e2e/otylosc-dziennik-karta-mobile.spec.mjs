import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

// P-OTYLOSC-DZIENNIK na telefonie (projekt mobile-chromium): sekcja „Wpisy leczenia” i okno „+ Kontynuacja” mieszczą się
// na ekranie bez przewijania w bok, cele dotyku mają co najmniej 44 px, a wpis z masą od pacjenta zapisuje się z telefonu.
// P-OTYLOSC-PORZADEK (makieta T1–T3): tak samo pasek i okno wyboru wersji oraz listy powtórek.
// P-OTYLOSC-PRZYWROC (makieta T4 i T5): powód przy nieaktywnym „Przywróć” i pytanie o datę w oknie „Popraw”.
// Dane wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T12:00:00Z' });
test.setTimeout(150_000);

const HASLO = 'E2e#DziennikMobile!26';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const P = (id, type, dateISO, mies, weight, height, dose = '2,4 mg / tydz.') => ({
  id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height, drug: WEGOVY, substance: '', dose,
});
const bezPrzewijaniaWBok = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const wEkranie = (locator) => locator.evaluate((el) => {
  const b = el.getBoundingClientRect();
  return b.left >= -1 && b.right <= document.documentElement.clientWidth + 1;
});
const wysokosc = (locator) => locator.evaluate((el) => Math.round(el.getBoundingClientRect().height));

/** Sejf i fikcyjna pacjentka z dwoma dawnymi punktami; `przygotuj` dopisuje do jej dziennika, zanim otworzy się Karta. */
async function otworzKarte(page, przygotuj) {
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked() && Boolean(window.VildaDziennikOtylosciUI));
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  // 2,4 mg od Włączenia: okno oceny zaczyna się wtedy wg schematu, 27.10.2026 (P-OCENA-OD-DAWKI, Z32: liczy się dawka z wpisów).
  const pid = await page.evaluate(async (pts) => (await window.VildaVault.savePatient({
    name: 'Testowa Zuzanna',
    user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: '2013-04-11' },
    obesityTherapyPoints: pts,
  }, { dedup: false })).patientId, [P('a', 'start', '2026-04-14', 0, 80, 160), P('b', 'continue', '2026-10-13', 6, 75.2, 162.9)]);
  if (przygotuj) await page.evaluate(przygotuj, pid);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  // P-KARTA-LECZENIE (etap 1): bloki leczenia stoją w zakładce „Leczenie” (druga, po „Status”).
  await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
}
// P-KARTA-LECZENIE (etap 2): „Wpisy leczenia” — widok „Wpisy” karty leczenia (domyślnie „Przegląd”).
const widok = (page, nazwa) => page.locator('.vilda-ko-seg').getByRole('tab', { name: nazwa });

test('telefon: „Wpisy leczenia” i okno „+ Kontynuacja” bez przewijania w bok; zapis wpisu od pacjenta', async ({ page }) => {
  await otworzKarte(page);
  await widok(page, /^Wpisy/).click();
  const sekcja = page.locator('.vdo');
  await sekcja.scrollIntoViewIfNeeded();
  await expect(sekcja).toBeVisible();
  expect(await wEkranie(sekcja)).toBe(true);
  const dodaj = page.getByRole('button', { name: 'Kontynuacja' });
  expect(await wysokosc(dodaj)).toBeGreaterThanOrEqual(44);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);

  await dodaj.click();
  const okno = page.locator('.vdo-dialog');
  await expect(okno).toBeVisible();
  expect(await wEkranie(okno)).toBe(true);
  const data = okno.locator('#vdoDate'), masa = okno.locator('#vdoW');
  await expect(data).toBeFocused();
  await data.fill('2026-11-10');
  await masa.fill('74,6');
  await expect(masa).toHaveValue('74,6');
  // Karta bez otwartej wizyty: źródła się nie wybiera. Wysokość przycisków „Skąd pomiar”: otylosc-kontynuacja-wizyta-mobile.spec.mjs.
  await expect(okno).toContainText('Pomiar podany przez pacjenta.');
  await expect(okno.locator('#vdoHInfo')).toBeVisible();
  expect(await wEkranie(okno.locator('#vdoHInfo'))).toBe(true);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
  const zapisz = okno.getByRole('button', { name: 'Zapisz wpis' });
  await zapisz.scrollIntoViewIfNeeded();
  expect(await wysokosc(zapisz)).toBeGreaterThanOrEqual(44);
  await zapisz.click();
  await expect(okno).toBeHidden();
  const wpis = page.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item').first();
  await expect(wpis).toContainText('74,6 kg');
  await expect(wpis).toContainText('10.11.2026');
  await expect(wpis.locator('.vdo-src-pacjent')).toHaveCount(1);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);

  // Wybór pola w tej samej kolejce co otwarcie pozwala sprawdzić kolejność
  // bez opóźniania przeglądarki i bez pomijania początkowego fokusu na dacie.
  const wyborMasy = await dodaj.evaluate(async przycisk => {
    przycisk.click();
    const pole = document.querySelector('.vdo-dialog #vdoW');
    pole.focus();
    const przed = document.activeElement.id;
    await new Promise(resolve => { setTimeout(resolve, 0); });
    return [przed, document.activeElement.id];
  });
  expect(wyborMasy).toEqual(['vdoW', 'vdoW']);
  await okno.getByRole('button', { name: 'Anuluj' }).click();
  await expect(okno).toBeHidden();
});

test('telefon: pasek i okno wyboru wersji bez przewijania w bok, przyciski co najmniej 44 px', async ({ page }) => {
  await otworzKarte(page, async (id) => {
    const D = window.VildaDziennikOtylosci;
    const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const dane = { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.6, height: 163.4, drug: migawka[0].drug, dose: '2,4 mg / tydz.' };
    const nowy = D.planNowego(await D.wczytaj(id, migawka), id, dane);
    await D.zapisz(id, nowy.wersje);
    const baza = await D.wczytaj(id, migawka);
    await D.zapisz(id, D.planPoprawki(baza, id, nowy.entryId, { ...dane, weight: 74.1 }, { urzadzenie: 'komputer' }).wersje);
    await D.zapisz(id, D.planPoprawki(baza, id, nowy.entryId, { ...dane, weight: 74.4, weightSource: 'pacjent', comment: `https://przyklad.example/${'fikcyjny'.repeat(12)}` }, { urzadzenie: 'telefon' }).wersje);
    const drugi = baza.wpisy.find((x) => x.punkt.type === 'continue' && x.entryId !== nowy.entryId);
    for (const [weight, urzadzenie] of [[75.4, 'komputer'], [75.9, 'telefon']]) await D.zapisz(id, D.planPoprawki(baza, id, drugi.entryId, { ...drugi.punkt, weight }, { urzadzenie }).wersje);
  });
  const pasek = page.locator('.vilda-ko-karta > .vdo-wersje');
  await expect(pasek).toContainText('Wpis z 10.11.2026 ma dwie różne wersje');
  await expect(pasek.locator('.vdo-wersje-wpis')).toHaveCount(2);
  // Przycisk stoi pod zdaniem, więc musi być wyraźnie bliżej swojego wpisu niż następnego.
  const odstepy = await pasek.locator('.vdo-wersje-wpis').evaluateAll(([a, b]) => {
    const przycisk = a.querySelector('button').getBoundingClientRect();
    return [przycisk.top - a.querySelector('p').getBoundingClientRect().bottom, b.querySelector('p').getBoundingClientRect().top - przycisk.bottom];
  });
  expect(odstepy[0]).toBeGreaterThanOrEqual(4);
  expect(odstepy[1]).toBeGreaterThanOrEqual(odstepy[0] + 6);
  const wybierz = pasek.getByRole('button', { name: 'Wybierz wersję wpisu z 10.11.2026' });
  expect(await wEkranie(pasek)).toBe(true);
  expect(await wysokosc(wybierz)).toBeGreaterThanOrEqual(44);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
  await wybierz.click();
  const okno = page.getByRole('dialog', { name: 'Ten wpis ma dwie różne wersje', exact: true });
  await expect(okno.locator('.vdo-version')).toHaveCount(2);
  expect(await wEkranie(okno)).toBe(true);
  // „×” to kwadrat obok tytułu; wspólny styl telefonu rozciągał go na połowę okna.
  expect(await okno.getByRole('button', { name: 'Zamknij' }).evaluate((x) => [x.offsetWidth, x.offsetHeight])).toEqual([44, 44]);
  const zostaw = okno.getByRole('button', { name: 'Zostaw tę wersję' });
  for (const i of [0, 1]) expect(await wysokosc(zostaw.nth(i))).toBeGreaterThanOrEqual(44);
  // Długi adres w komentarzu zawija się: zaznaczenie różnicy nie wychodzi poza swoją wersję.
  expect(await okno.locator('.vdo-version').evaluateAll((w) => w.every((x) => [...x.querySelectorAll('.vdo-diff')].every((d) => d.getBoundingClientRect().right <= x.getBoundingClientRect().right)))).toBe(true);
  // Wersje stoją jedna pod drugą.
  expect(await okno.locator('.vdo-version').evaluateAll(([a, b]) => b.getBoundingClientRect().top - a.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(8);
  await zostaw.last().scrollIntoViewIfNeeded();
  await zostaw.last().click();
  await expect(okno).toBeHidden();
  await expect(pasek.locator('.vdo-wersje-wpis')).toHaveCount(1);
  await pasek.getByRole('button', { name: /^Wybierz wersję wpisu z / }).click();
  await zostaw.first().click();
  await expect(okno).toBeHidden();
  await expect(pasek).toHaveCount(0);
  await widok(page, /^Wpisy/).click();
  await expect(page.locator('.vdo-list > .vdo-item').first()).toContainText('74,4 kg');
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
});

test('telefon: połączone i możliwe powtórki bez przewijania w bok', async ({ page }) => {
  await otworzKarte(page, async (id) => {
    const D = window.VildaDziennikOtylosci;
    const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const dane = { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.1, height: 163.4, drug: migawka[0].drug, dose: '2,4 mg / tydz.' };
    const nowy = D.planNowego(await D.wczytaj(id, migawka), id, dane);
    await D.zapisz(id, nowy.wersje);
    const p = (await D.wczytaj(id, migawka)).punkty.find((x) => x.id === nowy.entryId);
    await D.zapisz(id, D.planMigracji({ niezmigrowane: [{ id: String(p.id), punkt: p }] }, id));
    await D.zapisz(id, D.planNowego(await D.wczytaj(id, migawka), id, dane).wersje); // ten sam pomiar wpisany drugi raz
  });
  await widok(page, /^Wpisy/).click();
  await expect(widok(page, /^Wpisy/)).toHaveText('Wpisy (4)');
  const dopisek = page.locator('.vdo-list > .vdo-item .vdo-dop');
  await expect(dopisek).toHaveText(['Możliwa powtórka wpisu z 10.11.2026. Jeżeli to ten sam pomiar, usuń jeden z nich.']);
  await expect(page.locator('.vdo-list > .vdo-item .vdo-tag:visible')).toHaveText(['możliwa powtórka']);
  const zPowtorka = page.locator('.vdo-list > .vdo-item').filter({ has: page.locator('.vdo-tag') });
  expect(await wEkranie(await rozwin(zPowtorka))).toBe(true);
  await expect(dopisek).toBeVisible();
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
  const powtorki = page.getByRole('button', { name: /^Połączone powtórki \(1\)/ });
  await powtorki.scrollIntoViewIfNeeded();
  expect(await wysokosc(powtorki)).toBeGreaterThanOrEqual(44);
  await powtorki.click();
  await expect(powtorki).toHaveAttribute('aria-expanded', 'true');
  const polaczone = page.locator('.vdo-list-copies');
  await expect(polaczone).toContainText('Liczy się raz, jako wpis z 10.11.2026.');
  expect(await wEkranie(polaczone)).toBe(true);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
});

test('telefon: powód przy „Przywróć” i pytanie o datę bez przewijania w bok, przyciski co najmniej 44 px', async ({ page }) => {
  await otworzKarte(page, async (id) => {
    const D = window.VildaDziennikOtylosci;
    const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const dane = { ageYears: 13, ageMonths: 6, weight: 74.1, height: 163.4, drug: migawka[0].drug, dose: '2,4 mg / tydz.' };
    const dodaj = async (d) => { const p = D.planNowego(await D.wczytaj(id, migawka), id, { ...dane, ...d }); await D.zapisz(id, p.wersje); return p.entryId; };
    const usuniety = await dodaj({ type: 'continue', dateISO: '2026-11-12' });
    await D.zapisz(id, D.planUsuniecia(await D.wczytaj(id, migawka), id, usuniety).wersje);
    await dodaj({ type: 'end', dateISO: '2026-10-20' });
    await dodaj({ type: 'start', dateISO: '2026-11-14' });
    await dodaj({ type: 'continue', dateISO: '2026-11-17', weightSource: 'pacjent', heightSource: 'pacjent' }); // od pacjenta: „Popraw” działa bez wizyty
  });
  await widok(page, /^Wpisy/).click();
  await page.getByRole('button', { name: /^Usunięte wpisy \(1\)/ }).click();
  const usuniete = page.locator('.vdo-list-deleted'), przywroc = usuniete.getByRole('button', { name: 'Przywróć' });
  await przywroc.scrollIntoViewIfNeeded();
  await expect(przywroc).toBeDisabled();
  await expect(usuniete.locator('.vdo-dop')).toHaveText('Nie można przywrócić: 12.11.2026 wypada w przerwie między cyklami leczenia (Zakończenie 20.10.2026, Włączenie 14.11.2026).');
  expect(await wysokosc(przywroc)).toBeGreaterThanOrEqual(44);
  expect(await wEkranie(usuniete)).toBe(true);
  expect(await bezPrzewijaniaWBok(page)).toBe(true);

  await (await rozwin(page.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="2026-11-17"]'))).getByRole('button', { name: 'Popraw wpis z 17.11.2026' }).click();
  const okno = page.locator('.vdo-dialog'), pytanie = okno.locator('.vdo-msg-warn');
  await okno.locator('#vdoDate').fill('2026-10-17');
  await okno.getByRole('button', { name: 'Zapisz poprawkę' }).click();
  await expect(pytanie).toContainText('Nowa data przenosi wpis z cyklu 2 do cyklu 1 (Wegovy, 14.04–20.10.2026). Zapisać poprawkę?');
  for (const nazwa of ['Popraw datę', 'Zapisz mimo to']) {
    const przycisk = pytanie.getByRole('button', { name: nazwa });
    await expect(przycisk).toBeInViewport();
    expect(await wysokosc(przycisk)).toBeGreaterThanOrEqual(44);
  }
  expect(await wEkranie(pytanie)).toBe(true);
  expect(await okno.evaluate((x) => x.scrollWidth <= x.clientWidth + 1)).toBe(true);
  await pytanie.getByRole('button', { name: 'Zapisz mimo to' }).click();
  await expect(okno).toBeHidden();
  await expect(page.locator('.vdo-list:not(.vdo-list-deleted) .vdo-date')).toHaveText(['14.11.2026', '20.10.2026', '17.10.2026', '13.10.2026', '14.04.2026']);
});
