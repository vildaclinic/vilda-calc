import { expect, test } from '../support/test-czas.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm, openVisitAnalysis, runCardAction, showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { otworzPomiaryWzrostu } from '../support/gabinet-gh-wzrost.mjs';

// P-GH-NOWY-POMIAR (2026-10-01). Typowa wizyta: lekarz wpisuje bieżący pomiar i robi z niego punkt terapii GH,
// zapisuje pacjenta, a na następnej wizycie wczytuje go i wybiera „Nowy pomiar”.
//
// ZMIERZONE przed zmianą (`audyt` f254852): „Nowy pomiar” przenosił bieżący pomiar wizyty 1 do historii karty
// zaawansowanej jako wiersz RĘCZNY. Mostek chował wtedy wiersz punktu (reguła „wiersz ręczny wygrywa”), więc
// pomiar 13 l. 1 mies. / 139,9 cm wyglądał jak ręczny i dawał się poprawiać bez blokady P-GH-BLOKADA; poprawka
// (140,4) nie wracała do punktu, a po F5 karta pokazywała dwa pomiary z tego samego wieku. Zapis trzymał ten
// pomiar dwa razy (advanced.data.measurements i ghTherapyPoints).
//
// REGUŁA: pomiar, z którego powstał punkt (ten sam miesiąc, wzrost i masa ±0,11 jak w mostku), nie jest dopisywany
// do historii karty jako nowy wiersz ręczny; w historii jest wiersz punktu. Inne pomiary — jak dotąd.
//
// WYJĄTEK (testy D i D2): wiek kostny wizyty wpisany już po utworzeniu punktu. Punkt go nie ma (albo ma inny), więc
// samo pominięcie wiersza gubiło go razem z wizytą. Taki pomiar dostaje zwykły wiersz z wiekiem kostnym, a wiersz
// i punkt to nadal jeden pomiar (P-TEMPO-GH-KOPIA).
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#GhNowyPomiar!26';
const PUNKT = {
  id: 'gh-e2e-nowy', type: 'start', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45,
  dose: 0.033, doseUnit: 'mg/kg/d', doseAbs: 1.49, drug: 'Omnitrope 5 mg', program: 'SNP',
};

function ustawPola(page, pola) {
  return page.evaluate((p) => {
    Object.entries(p).forEach(([id, v]) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    if (typeof window.update === 'function') window.update();
  }, pola);
}

const wiersze = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
  .map((r) => ({
    wiek: `${r.querySelector('.adv-age-years')?.value}/${r.querySelector('.adv-age-months')?.value}`,
    h: r.querySelector('.adv-height')?.value,
    gh: !!r.getAttribute('data-gh-id'),
    blok: !!r.querySelector('.adv-height')?.disabled,
  }))
  .filter((r) => r.h));
const lustra = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#intakeMeasurements .measure-row-intake'))
  .filter((r) => r.dataset.locked !== 'true')
  .map((r) => ({
    wiek: `${r.querySelector('.intake-ageY')?.value}/${r.querySelector('.intake-ageM')?.value}`,
    h: r.querySelector('.intake-ht')?.value,
    gh: !!r.getAttribute('data-gh-id'),
  }))
  .filter((r) => r.h));

async function wizytaPierwsza(page, punkty, { wiekKostny = null } = {}) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await readyForPatient(page);
  await openAnonymousForm(page);
  await page.locator('#lastName').fill('Probna');
  await page.locator('#firstName').fill('Alicja');
  await ustawPola(page, { age: '13', ageMonths: '1', sex: 'F', height: '139.9', weight: '45' });
  const dialog = await otworzPomiaryWzrostu(page);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, value] of ['11', '0', '123.9', '35'].entries()) {
    await row.locator(`[data-growth-history-field="${i}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate(points => {
    window.VildaGhPunkty.zapisz(points);
    return window.importTherapyPointsToAdvancedGrowth();
  }, punkty);
  if (wiekKostny) {
    // Kolejność jest istotą testów D: punkt GH już jest, gdy lekarz wpisuje wiek kostny tej wizyty.
    const dane = await otworzPomiaryWzrostu(page);
    await dane.locator('[data-growth-field="advBoneAge"]').fill(wiekKostny);
    await dane.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dane).toBeHidden();
  }
  await page.locator('#vhomeGabinetAnalysis').getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
  const receipt = page.locator('[data-rapid-receipt]');
  await expect(receipt).toContainText('Utworzono kartotekę i zapisano pierwszą wizytę.');
  const patients = await page.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId));
  expect(patients).toHaveLength(1);
  const [id] = patients;
  await receipt.getByRole('button', { name: 'Otwórz kartę pacjenta', exact: true }).click();
  await expect(page.locator('#vhomePatientOverview > .vilda-auth-card')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('#vhomeGabinetHeader')).toContainText('Alicja');
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(id);
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshotCount, id)).toBe(1);
  return id;
}

async function nowyPomiar(page, pid) {
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(pid);
  await openVisitAnalysis(page, 'new');
  await expect(page.locator('#height')).toHaveValue('');
  await expect(page.locator('#weight')).toHaveValue('');
}

const historiaZapisu = (page, pid) => page.evaluate(async (id) => {
  const p = await window.VildaVault.getPatient(id);
  const pl = p && p.snapshots && p.snapshots[0] && p.snapshots[0].payload;
  return {
    visitId: pl.visit?.visitId,
    advanced: (pl.advanced.data.measurements || []).map((m) => `${m.ageMonths}m ${m.height}`),
    punkty: (pl.ghTherapyPoints || []).map((q) => `${q.ageYears}/${q.ageMonths} ${q.height}`),
  };
}, pid);

test('A: „Nowy pomiar” po wizycie z punktem z bieżącego pomiaru — w historii jeden wiersz punktu, bez kopii ręcznej, także w zapisie i po F5', async ({ page }) => {
  test.setTimeout(240_000);
  const pid = await wizytaPierwsza(page, [PUNKT]);
  await nowyPomiar(page, pid);

  const historia = [{ wiek: '11/0', h: '123.9', gh: false, blok: false }, { wiek: '13/1', h: '139.9', gh: true, blok: true }];
  await expect.poll(() => wiersze(page), { timeout: 15000 }).toEqual(historia);
  await expect.poll(() => lustra(page), { timeout: 15000 }).toEqual([
    { wiek: '11/0', h: '123.9', gh: false }, { wiek: '13/1', h: '139.9', gh: true },
  ]);

  // Wizyta 2: nowy bieżący pomiar; tempo liczy się z punktu sprzed 6 miesięcy.
  await ustawPola(page, { age: '13', ageMonths: '7', height: '144.7', weight: '47.2' });
  await expect.poll(() => page.evaluate(() => Number(window.advancedGrowthData && window.advancedGrowthData.growthVelocityGapM)), { timeout: 15000 }).toBe(6);
  const visit = await page.evaluate(id => window.VildaHomeEncounter.state(id).visitId, pid);
  await page.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect.poll(() => historiaZapisu(page, pid).then(h => h.visitId)).toBe(visit);
  await expect.poll(() => historiaZapisu(page, pid).then((h) => h.advanced), { timeout: 15000 }).toEqual(['132m 123.9']);
  expect((await historiaZapisu(page, pid)).punkty).toEqual(['13/1 139.9']);

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(pid);
  await expect.poll(() => wiersze(page), { timeout: 20000 }).toEqual(historia);
});

test('B: punkt z innym pomiarem w tym samym miesiącu (141,0 cm) — pomiar bieżący trafia do historii jak dotąd, obok wiersza punktu', async ({ page }) => {
  test.setTimeout(180_000);
  const pid = await wizytaPierwsza(page, [{ ...PUNKT, height: 141.0 }]);
  await nowyPomiar(page, pid);
  await expect.poll(() => wiersze(page).then((w) => w.map((r) => `${r.wiek} ${r.h}${r.gh ? ' GH' : ''}`).sort()), { timeout: 15000 })
    .toEqual(['11/0 123.9', '13/1 139.9', '13/1 141 GH']);
});

test('C: bez punktu GH — „Nowy pomiar” przenosi bieżący pomiar do historii jako wiersz ręczny, jak dotąd', async ({ page }) => {
  test.setTimeout(180_000);
  const pid = await wizytaPierwsza(page, []);
  await nowyPomiar(page, pid);
  await expect.poll(() => wiersze(page), { timeout: 15000 }).toEqual([
    { wiek: '11/0', h: '123.9', gh: false, blok: false }, { wiek: '13/1', h: '139.9', gh: false, blok: false },
  ]);
});

// „Dane i pomiary” tak, jak widzi je lekarz: pola każdego wpisu historii, od najstarszego.
async function daneIPomiary(page) {
  const dialog = await otworzPomiaryWzrostu(page);
  await expect(dialog.locator('.vhome-growth-entry').first()).toBeVisible();
  const wpisy = await dialog.locator('.vhome-growth-entry').evaluateAll((lista) => lista.map((wpis) => {
    const pole = (nr) => wpis.querySelector(`[data-growth-history-field="${nr}"]`).value;
    return { wiek: `${pole(0)}/${pole(1)}`, h: pole(2), masa: pole(3), kostny: pole(4) };
  }).reverse());
  await dialog.getByRole('button', { name: 'Zamknij zaawansowane obliczenia wzrostowe', exact: true }).click();
  await expect(dialog).toBeHidden();
  return wpisy;
}

// Najnowszy zapis: wiersze historii, punkty GH i pomiary, które z nich odczytuje sejf (wiersz i punkt razem to jeden).
const kostnyWZapisie = (page, pid) => page.evaluate(async (id) => {
  const pl = (await window.VildaVault.getPatient(id)).snapshots[0].payload;
  const wiersz = (m) => `${m.ageMonths}m ${m.height}/${m.weight} kostny ${m.boneAgeYears ?? 'brak'}`;
  return {
    wiersze: pl.advanced.data.measurements.map(wiersz),
    punkty: pl.ghTherapyPoints.map((q) => `${q.ageYears}/${q.ageMonths} ${q.height} kostny ${q.boneAge ?? 'brak'}`),
    odczyt: window.VildaGrowthHistory.tempoMeasurements(pl).map(wiersz),
  };
}, pid);

const stanZapisu = (page) => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);

async function zakonczWizyte(page, pid) {
  const { visitId } = await page.evaluate((id) => window.VildaHomeEncounter.state(id), pid);
  await runCardAction(page, 'finish');
  await expect.poll(() => page.evaluate((id) => {
    const { mode, busy, visitId: zapisana } = window.VildaHomeEncounter.state(id);
    return { mode, busy, visitId: zapisana };
  }, pid), { timeout: 45_000 }).toEqual({ mode: 'browse', busy: false, visitId });
  expect((await historiaZapisu(page, pid)).visitId).toBe(visitId);
}

for (const { nazwa, punkt, wPunkcie } of [
  { nazwa: 'D: wiek kostny wpisany po utworzeniu punktu GH', punkt: PUNKT, wPunkcie: 'brak' },
  { nazwa: 'D2: punkt GH ma inny wiek kostny (8,5) niż wizyta (9)', punkt: { ...PUNKT, boneAge: 8.5 }, wPunkcie: '8.5' },
]) test(`${nazwa} — po „Nowym pomiarze” poprzedni pomiar jest raz, z wiekiem kostnym 9: w danych, zapisie, po F5 i w kolejnej wizycie`, async ({ page }) => {
  test.setTimeout(300_000);
  const pid = await wizytaPierwsza(page, [punkt], { wiekKostny: '9' });
  const pierwszy = { wiek: '11/0', h: '123.9', masa: '35', kostny: '' };
  const poprzedni = { wiek: '13/1', h: '139.9', masa: '45', kostny: '9' };
  const zapisane = {
    wiersze: ['132m 123.9/35 kostny brak', '157m 139.9/45 kostny 9'],
    punkty: [`13/1 139.9 kostny ${wPunkcie}`],
    odczyt: ['132m 123.9/35 kostny brak', '157m 139.9/45 kostny 9'],
  };

  await nowyPomiar(page, pid);
  await expect.poll(() => daneIPomiary(page), { timeout: 20_000 }).toEqual([pierwszy, poprzedni]);
  await ustawPola(page, { age: '13', ageMonths: '7', height: '144.7', weight: '47.2' });
  await expect.poll(() => page.evaluate(() => Number(window.advancedGrowthData?.growthVelocityGapM)), { timeout: 15_000 }).toBe(6);
  await zakonczWizyte(page, pid);
  expect(await kostnyWZapisie(page, pid)).toEqual(zapisane);

  // Ponowne otwarcie zapisanej wizyty nie jest zmianą do zapisania; F5 odtwarza ją z sesji.
  const otwartaWizyta = async () => {
    await expect(page.locator('#height')).toHaveValue('144.7');
    await expect.poll(() => daneIPomiary(page), { timeout: 20_000 }).toEqual([pierwszy, poprzedni]);
    await expect.poll(() => stanZapisu(page), { timeout: 15_000 }).toBe('saved');
  };
  await openVisitAnalysis(page, 'restore');
  await otwartaWizyta();
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await showResumedVisitAnalysis(page, 'restore');
  await otwartaWizyta();

  // Wizyta 3: pomiar wizyty 1 nadal jest raz, obok pomiaru wizyty 2, w której wieku kostnego nie oceniano.
  await zakonczWizyte(page, pid);
  await nowyPomiar(page, pid);
  await expect.poll(() => daneIPomiary(page), { timeout: 20_000 })
    .toEqual([pierwszy, poprzedni, { wiek: '13/7', h: '144.7', masa: '47.2', kostny: '' }]);
  await ustawPola(page, { age: '14', ageMonths: '1', height: '148.9', weight: '49.5' });
  await zakonczWizyte(page, pid);
  expect(await kostnyWZapisie(page, pid)).toEqual({
    wiersze: [...zapisane.wiersze, '163m 144.7/47.2 kostny brak'],
    punkty: zapisane.punkty,
    odczyt: [...zapisane.odczyt, '163m 144.7/47.2 kostny brak'],
  });
});
