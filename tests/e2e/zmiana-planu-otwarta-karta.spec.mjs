import { expect, test } from '../support/test-czas.mjs';
import { loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openAnonymousForm, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { anuluj, BEZ_ZAPISU, bezStarychDanych, bezZmian, kafel, kartaOtwarta, kartoteka, konto, lista, odpowiedz, odrzuc, otworzBaze, planPrzyStarcie,
  sprawdzOkno, stan, SZKIC, ustawPlan, wpisz, wybierzZBazy } from '../support/zmiana-planu-okno.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): zmiana planu w otwartej karcie przeglądarki.
// Dane wpisane w innym planie zostają odizolowane. Lekarz może je odrzucić albo anulować
// czynność; po odrzuceniu wybrana czynność dochodzi do końca bez odświeżania strony.
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(240_000);

test('zakup PRO: „Anuluj” zostawia dane z Free, a „Odrzuć” otwiera pacjenta wybranego z Bazy i pozwala zapisać wizytę', async ({ page }) => {
  const { ids, komunikaty } = await konto(page, 'free');
  const zapisane = await kartoteka(page);
  await wpisz(page);
  await ustawPlan('pro', page);
  await expect(kafel(page, 'rapid')).toBeVisible();
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null, pola: { lastName: 'Testowa', weight: '30' } });

  await kafel(page, 'rapid').click();
  await anuluj(page, 'dalej', przed);
  await expect(kafel(page, 'rapid')).toBeVisible();

  await otworzBaze(page);
  await wybierzZBazy(page, ids.a);
  await anuluj(page, 'dalej', przed);
  await expect(lista(page)).toBeVisible();
  await wybierzZBazy(page, ids.a);
  await odrzuc(page, 'dalej');
  await kartaOtwarta(page, ids.a, 'Antoni');
  await bezStarychDanych(page);
  expect(await kartoteka(page)).toEqual(zapisane);

  // Wpis i zapis w PRO działają bez odświeżania strony.
  await openVisitAnalysis(page, 'new');
  await page.locator('#height').fill('160');
  await page.locator('#weight').fill('48');
  await page.locator('#weight').blur();
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => page.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
    .map(wizyta => [wizyta.payload.user.height, wizyta.payload.user.weight].map(Number)), ids.a)).toContainEqual([160, 48]);
  expect(komunikaty).toEqual([]);
});

test('zakup PRO: „Wyczyść” w menu odrzuca dane z Free, a Szybka ścieżka działa potem bez pytania', async ({ page }) => {
  const { komunikaty } = await konto(page, 'free');
  await wpisz(page);
  await ustawPlan('pro', page);
  await expect(kafel(page, 'rapid')).toBeVisible();
  const przed = await stan(page);
  const wyczysc = (await visibleChromeMenu(page)).locator('[data-menu-clear]');
  await expect(wyczysc).toBeEnabled();
  await expect(wyczysc).toHaveAttribute('title', 'Odrzuć dane z innego planu lub sprzed zalogowania i wyczyść formularz');
  await wyczysc.click();
  await anuluj(page, 'wyczysc', przed);
  await wyczysc.click();
  await odrzuc(page, 'wyczysc');
  await bezStarychDanych(page);
  await expect(wyczysc).toBeDisabled();

  await kafel(page, 'rapid').click();
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  await wpisz(page, { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' });
  await page.locator('[data-rapid-save]').click();
  await expect(page.locator('[data-rapid-receipt]')).toBeVisible();
  await expect.poll(async () => (await kartoteka(page)).map(karta => karta.snapshots[0].payload.user.firstName).sort()).toEqual(['Antoni', 'Beata', 'Zofia']);
  expect(komunikaty).toEqual([]);
});

test('po odświeżeniu strony w PRO Szybka ścieżka pyta o szkic z Free, a okno mieści się na telefonie', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const { komunikaty } = await konto(page, 'free');
  await wpisz(page);
  await planPrzyStarcie(page, 'pro');
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { pro: true });
  await expect(kafel(page, 'rapid')).toBeVisible();
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pola: { lastName: '', weight: '' } });
  expect(przed.szkic).toContain('Testowa');
  // Najpierw strona sama pyta o szkic (stary-szkic-pytanie.spec.mjs). Po „Zostaw” pytają czynności.
  await odpowiedz(page, 'Zostaw');

  await kafel(page, 'rapid').click();
  const pytanie = await sprawdzOkno(page, 'dalejSzkic');
  const uklad = await pytanie.evaluate(element => {
    const ramka = element.getBoundingClientRect(), strona = document.scrollingElement;
    return { lewa: ramka.left >= 0, prawa: ramka.right <= innerWidth, gora: ramka.top >= 0, dol: ramka.bottom <= innerHeight,
      poziomo: strona.scrollWidth <= strona.clientWidth && element.scrollWidth <= element.clientWidth };
  });
  expect(uklad).toEqual({ lewa: true, prawa: true, gora: true, dol: true, poziomo: true });
  await anuluj(page, 'dalejSzkic', przed);

  await kafel(page, 'rapid').click();
  await odrzuc(page, 'dalejSzkic');
  await expect(page.locator('#gbRapidTitle')).toBeVisible();
  await bezStarychDanych(page);
  await wpisz(page, { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' });
  expect(await stan(page)).toMatchObject({ blokada: false, gotowe: true });
  expect(komunikaty).toEqual([]);
});

test('zakup PRO z wczytanym pacjentem: „Otwórz kartę” pyta raz, a po odrzuceniu pokazuje zapisaną wizytę i pozwala ją edytować', async ({ page }) => {
  const { ids, komunikaty } = await konto(page, 'free');
  const zapisane = await kartoteka(page);
  await loadPatient(page, ids.a, 'new');
  for (const [id, wartosc] of [['height', '159'], ['weight', '47']]) await page.locator('#' + id).fill(wartosc);
  await page.locator('#weight').blur();
  await expect.poll(() => page.evaluate(() => {
    window.vildaPersistFlushNow({ force: true });
    return Number(window.VildaPersistence.readMainSession()?.user?.height);
  })).toBe(159);
  await ustawPlan('pro', page);
  const otworz = page.locator('.vgs-open-card [data-open-card="open"]');
  await expect(otworz).toHaveText('Otwórz kartę');
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: ids.a });

  await otworz.click();
  await anuluj(page, 'dalej', przed);
  const karta = (await visibleChromeMenu(page)).locator('[data-menu-patient-card]');
  await karta.click();
  await odrzuc(page, 'dalej');
  await kartaOtwarta(page, ids.a, 'Antoni');
  await expect(page.locator('.vug-backdrop')).toHaveCount(0);
  expect((await stan(page)).szkic || '').not.toContain('"height":159');
  expect(await kartoteka(page)).toEqual(zapisane);

  await openVisitAnalysis(page, 'restore');
  await expect(page.locator('#height')).toHaveValue('158');
  await bezZmian(page);
  await page.locator('#weight').fill('46.5');
  await page.locator('#weight').blur();
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  expect(komunikaty).toEqual([]);
});

test('wygaśnięcie PRO: zapis wyjaśnia blokadę, a „Wyczyść” ją zdejmuje i pozwala pracować w Free', async ({ page }) => {
  const { komunikaty } = await konto(page, 'pro');
  await openAnonymousForm(page);
  await wpisz(page);
  await ustawPlan('free', page);
  await expect(page.getByRole('button', { name: 'Otwórz kalkulator podstawowy', exact: true })).toBeVisible();
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pola: { lastName: 'Testowa', weight: '30' } });

  // Po wygaśnięciu PRO Gabinet jeszcze przez chwilę zamyka swój formularz wizyty.
  await page.waitForFunction(() => window.VildaHomeGabinet.getVisibleFormContext() === null);
  await page.locator('#saveDataBtnSidebar').click();
  await expect(page.getByText(BEZ_ZAPISU).filter({ visible: true }).first()).toBeVisible();
  expect(await stan(page)).toEqual(przed);

  await page.locator('#clearAllDataBtn').click();
  await anuluj(page, 'wyczysc', przed);
  await (await visibleChromeMenu(page)).locator('[data-menu-clear]').click();
  await odrzuc(page, 'wyczysc');
  await bezStarychDanych(page);
  await expect.poll(async () => (await stan(page)).pola).toEqual({ lastName: '', firstName: '', age: '', height: '', weight: '' });

  // W Free można dalej wpisywać i zapisywać. Dane należą już do planu Free.
  await wpisz(page, { ...SZKIC, lastName: 'Fikcyjna', firstName: 'Zofia', weight: '31' });
  await expect.poll(() => page.evaluate(() => window.VildaDataImportExport.getSaveReadiness())).toEqual({ ready: true, reason: null });
  expect(komunikaty).toEqual([]);
});

test('wygaśnięcie PRO: bez odrzucenia dane z PRO wracają po odnowieniu planu i odświeżeniu strony', async ({ page }) => {
  const { komunikaty } = await konto(page, 'pro');
  await openAnonymousForm(page);
  await wpisz(page);
  await ustawPlan('free', page);
  const szkic = (await stan(page)).szkic;
  await page.locator('#weight').fill('33');
  await page.locator('#weight').blur();
  await ustawPlan('pro', page);
  expect(await stan(page)).toMatchObject({ blokada: true, gotowe: false, szkic });

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { pro: true });
  await expect.poll(async () => { const { blokada, gotowe, pola } = await stan(page); return { blokada, gotowe, pola }; })
    .toEqual({ blokada: false, gotowe: true, pola: { lastName: 'Testowa', firstName: 'Ewa', age: '9', height: '135', weight: '30' } });
  expect(komunikaty).toEqual([]);
});

test('wizyta w edycji po wygaśnięciu i odnowieniu PRO: „Zakończ wizytę” podaje powód, a wybór innego pacjenta pyta o dane z tej wizyty', async ({ page }) => {
  const { ids, komunikaty } = await konto(page, 'pro');
  const zapisane = await kartoteka(page);
  await loadPatient(page, ids.a, 'restore');
  await page.locator('#weight').fill('47.5');
  await page.locator('#weight').blur();
  await expect.poll(() => page.evaluate(() => {
    window.vildaPersistFlushNow({ force: true });
    return Number(window.VildaPersistence.readMainSession()?.user?.weight);
  })).toBe(47.5);
  await ustawPlan('free', page);
  // Po wygaśnięciu PRO Gabinet zamyka kartę wizyty i wraca na Start. Dopiero potem plan zostaje odnowiony.
  await page.waitForFunction(() => window.VildaHomeGabinet.getVisibleFormContext() === null);
  await ustawPlan('pro', page);
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: ids.a });

  await page.locator('.vgs-open-card').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect(page.locator('#vildaDymek')).toContainText('Dane wpisano w innym planie lub przed zalogowaniem');
  expect(await kartoteka(page)).toEqual(zapisane);

  await otworzBaze(page);
  await wybierzZBazy(page, ids.b);
  await anuluj(page, 'dalej', przed);
  await wybierzZBazy(page, ids.b);
  await odrzuc(page, 'dalej');
  await kartaOtwarta(page, ids.b, 'Beata');
  await bezStarychDanych(page, { lastName: 'Antoni', weight: '47.5' });
  expect(await kartoteka(page)).toEqual(zapisane);
  expect(komunikaty).toEqual([]);
});

test('wygaśnięcie PRO: podpowiedź zapisanego pacjenta pyta także po wpisaniu samego nazwiska', async ({ page }) => {
  const { ids, komunikaty } = await konto(page, 'pro');
  const zapisane = await kartoteka(page);
  await openAnonymousForm(page);
  await wpisz(page, { lastName: 'Fikc' });
  await ustawPlan('free', page);
  const nazwisko = page.locator('#lastName'), podpowiedz = page.locator('.vilda-ac-dd .vilda-ac-nm').filter({ hasText: 'Antoni' });
  await nazwisko.focus();
  await nazwisko.fill('Fikcyjny');
  await expect(podpowiedz.first()).toBeVisible();
  const przed = await stan(page);
  expect(przed).toMatchObject({ blokada: true, gotowe: false, pacjent: null });
  await podpowiedz.first().click();
  await anuluj(page, 'dalej', przed);

  await nazwisko.focus();
  await nazwisko.fill('Fikcyjn');
  await podpowiedz.first().click();
  await odrzuc(page, 'dalej');
  await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible({ timeout: 60_000 });
  await page.locator('#vildaLcmRestore').click();
  await expect.poll(async () => { const { blokada, pacjent, pola } = await stan(page); return { blokada, pacjent, wzrost: pola.height }; },
    { timeout: 30_000 }).toEqual({ blokada: false, pacjent: ids.a, wzrost: '158' });
  expect(await kartoteka(page)).toEqual(zapisane);
  expect(komunikaty).toEqual([]);
});

test('pacjent wybrany na innej stronie: Start pyta o dane z Free, a po odrzuceniu wczytuje tego pacjenta', async ({ page }) => {
  const { ids, komunikaty } = await konto(page, 'free');
  await wpisz(page);
  await page.evaluate(async id => { await window.VildaUiIntents.prepare('pending-patient-load', { patientId: id }); }, ids.b);
  await planPrzyStarcie(page, 'pro');
  await page.goto('/index.html', { waitUntil: 'load' });
  await odrzuc(page, 'dalejSzkic');
  await expect.poll(async () => { const { blokada, pacjent } = await stan(page); return { blokada, pacjent }; }, { timeout: 30_000 })
    .toEqual({ blokada: false, pacjent: ids.b });
  await bezStarychDanych(page);
  expect(komunikaty).toEqual([]);
});

test('zakup PRO: „Pokaż punkt leczenia” z notatki pyta o dane z Free i otwiera leczenie właściwego pacjenta', async ({ page }) => {
  const { komunikaty } = await konto(page, 'free');
  const { id, notatka } = await page.evaluate(async () => {
    const sejf = window.VildaVault;
    const punkt = (id, type, ageYears, weight, height, doseAbs) => ({ id, type, ageYears, ageMonths: 0, weight, height, boneAge: null,
      dose: doseAbs / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs });
    const { patientId } = await sejf.savePatient({ version: 1, name: 'Probny Cezary',
      user: { lastName: 'Probny', firstName: 'Cezary', sex: 'M', age: 10, ageMonths: 0, height: 136, weight: 29 },
      ghTherapyPoints: [punkt('fikc-plan-1', 'start', 9, 26, 130, 0.8), punkt('fikc-plan-2', 'continue', 10, 29, 136, 0.9)] }, { dedup: false });
    const zapis = await sejf.savePatientNote({ patientId, title: 'Wizyta kontrolna', body: 'Kontrola.', category: 'treatment', ghPointId: 'fikc-plan-2',
      medication: { name: 'Somatropina', action: 'change', doseUnit: 'mg/kg/d', doseNum: 0.03 } });
    return { id: patientId, notatka: (await sejf.listPatientNotesForPatient(patientId)).find(wpis => wpis.id === zapis.id) };
  });
  const zapisane = await kartoteka(page);
  await wpisz(page);
  await ustawPlan('pro', page);
  await expect(kafel(page, 'rapid')).toBeVisible();
  const przed = await stan(page);
  const skok = async () => {
    await page.evaluate(dane => window.VildaAuthUI.showPatientNoteEditor({ patientId: dane.id, note: dane.notatka }), { id, notatka });
    await page.locator('.vilda-pne button').filter({ hasText: 'Pokaż punkt leczenia' }).click();
  };
  await skok();
  await anuluj(page, 'dalej', przed);
  await skok();
  await odrzuc(page, 'dalej');
  await expect(page.locator('.vhome-native-patient-card tbody tr[data-gh-point-id="fikc-plan-2"]')).toBeVisible({ timeout: 30_000 });
  expect((await stan(page)).pacjent).toBe(id);
  await bezStarychDanych(page);
  expect(await kartoteka(page)).toEqual(zapisane);
  expect(komunikaty).toEqual([]);
});
