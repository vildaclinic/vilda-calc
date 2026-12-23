import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { createFictionalAccount, fictionalPatient, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';
import { wczytajHistorieGh } from './gabinet-gh-wzrost.mjs';

// P-GH-DOCPRO (docs/clinical/ALGORITHMS.md): wiersze punktów terapii GH w ukrytej karcie wzrastania DocPro. Fikcyjne
// osoby; ostatni punkt GH każdej to pomiar bieżącej wizyty, więc zostaje tylko w formularzu, bez własnego wiersza.
const punkty = (prefiks, wiersze) => wiersze.map(([miesiace, height, weight], i) => ({
  id: `gh-e2e-${prefiks}-${i}`, type: i === 0 ? 'start' : 'continue',
  ageYears: Math.floor(miesiace / 12), ageMonths: miesiace % 12, height, weight,
}));
// reczne: [wiek w miesiącach, wzrost, masa, wiek kostny w latach]. tempo: „Średnie tempo wzrastania (wg okresów)” policzone
// ręcznie z pomiarów na końcach okresu, np. Dorota >10 lat: 138 cm w wieku 120 mies. i 150 cm w wieku 144 mies. → 12 cm
// w 24 mies. = 6,0 cm/rok.
export const DOROTA = {
  user: { lastName: 'Probna', firstName: 'Dorota', sex: 'F', age: 12, ageMonths: 0, height: 150, weight: 52 },
  reczne: [[96, 100, 30], [102, 103, 31.8], [108, 106, 33.6]],
  gh: punkty('dorota', [[120, 138, 40], [126, 141, 43], [132, 144, 46], [138, 147, 49], [144, 150, 52]]),
  tempo: [['5–10 lat', '19,0 cm/rok'], ['>10 lat', '6,0 cm/rok']],
};
// Masa 46 kg, bo z nią Start pokazuje wczytaną wizytę jako zapisaną. Przy 36 kg zgłasza „Niezapisane zmiany” zaraz po
// wczytaniu, także bez DocPro (osobny, starszy błąd), więc porównanie stanu zapisu niczego by nie mówiło o DocPro.
export const EDWARD = {
  user: { lastName: 'Probny', firstName: 'Edward', sex: 'M', age: 11, ageMonths: 6, height: 141, weight: 46 },
  reczne: [[84, 112, 25], [96, 117.5, 28]],
  gh: punkty('edward', [[114, 126, 34], [126, 133.5, 40], [138, 141, 46]]),
  tempo: [['5–10 lat', '5,6 cm/rok'], ['>10 lat', '7,5 cm/rok']],
};
// Bez leczenia GH, z opóźnionym wiekiem kostnym: 135,5 cm w wieku 132 mies. i 140 cm w wieku 144 mies. → 4,5 cm/rok, a wiek
// kostny 9 lat 6 mies. daje normę ≥5 cm/rok (próg dla 5–10 lat). Pomiary są w jednym okresie życia, więc tabeli okresów nie ma.
export const LENA = {
  user: { lastName: 'Probna', firstName: 'Lena', sex: 'F', age: 12, ageMonths: 0, height: 140, weight: 35 },
  reczne: [[120, 131, 28], [132, 135.5, 31], [138, 137.8, 33, 9.5]],
  gh: [],
  tempo: null,
};
const TYTUL = 'Średnie tempo wzrastania (wg okresów)';
const reczneWiersze = osoba => osoba.reczne.map(([ageMonths, height, weight, boneAgeYears]) => ({ ageMonths, height, weight, boneAgeYears }));

export async function otworzPowloke(page) {
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page, start);
  // Na wolnej maszynie pusty formularz powstaje w planie Free, zanim fikcyjne konto dostanie PRO. Po takiej zmianie planu
  // aplikacja wstrzymuje szkic do wyczyszczenia formularza, więc scenariusz zaczyna się od czystego formularza w planie PRO.
  await start.evaluate(() => window.clearAllData());
  await start.waitForFunction(() => !window.VildaPersistence.isClearInProgress() && !window.VildaPersistence.isGrowthSessionBlocked());
  return start;
}
export const wczytaj = (start, osoba) => wczytajHistorieGh(start, osoba.user, reczneWiersze(osoba), osoba.gh);
// Same zapisy w sejfie (chłopiec 13 lat, 158 cm, 46 kg, 17 czerwca 2026): Kartę pacjenta otwiera dopiero test.
export const zapiszOsoby = (start, osoby) => start.evaluate(async zapisy => {
  const ids = [];
  for (const zapis of zapisy) ids.push((await window.VildaVault.savePatient(zapis, { dedup: false })).patientId);
  return ids;
}, osoby.map(({ firstName, gh = [] }) => ({ ...fictionalPatient({ firstName }), ghTherapyPoints: gh })));

// Samodzielne docpro.html: karta pacjenta z bazy, „Wczytaj tego pacjenta” i „Odtwórz zapis”.
export async function otworzDocPro(page) {
  await createFictionalAccount(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  await page.locator('#professionalConfirmBtn').click();
}
export async function odtworzZapis(docpro, osoba) {
  const id = await docpro.evaluate(async ({ user, measurements, ghTherapyPoints }) => {
    const name = `${user.lastName} ${user.firstName}`, measuredAtISO = new Date().toISOString().slice(0, 10);
    return (await window.VildaVault.savePatient({ name, user: { ...user, measuredAtISO }, ghTherapyPoints,
      advanced: { name, data: { name, sex: user.sex, currentAgeMonths: user.age * 12 + user.ageMonths,
        currentHeight: user.height, currentWeight: user.weight, measurements } } }, { dedup: false })).patientId;
  }, { user: osoba.user, measurements: reczneWiersze(osoba), ghTherapyPoints: osoba.gh });
  await loadPatient(docpro, id, 'restore');
  return id;
}

const ODNOSNIK = { Start: 'index.html', DocPro: 'docpro.html' };
async function odtworzonaRamka(page, panel) {
  const ramka = await shellFrame(page, panel);
  await useSavedFixturePlan(ramka);
  await ramka.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.VildaDobAge.restorePending());
  return ramka;
}
export async function przejdz(page, panel) {
  await (await visibleChromeMenu(page)).locator(`a[href="${ODNOSNIK[panel]}"]`).first().click();
  await expect(page.locator(`iframe.app-pane[title="${panel}"]`)).toBeVisible();
  return odtworzonaRamka(page, panel);
}
export async function odswiezStrone(page, panel) {
  await page.reload({ waitUntil: 'load' });
  await useSavedFixturePlan(page);
  return odtworzonaRamka(page, panel);
}

export const stanKarty = docpro => docpro.evaluate(() => {
  const okresy = document.querySelector('#advResults .velocity-periods-table');
  const zapis = window.VildaSaveStatusIndicator.getCurrentDecision();
  return {
    osoba: sessionStorage.getItem('vildaCurrentPatientId'),
    lustra: [...document.querySelectorAll('#advMeasurements .measure-row[data-gh-sync="true"]')].map(w => w.dataset.ghId),
    pomiary: (window.advancedGrowthData?.measurements || []).map(p => [p.ageMonths, p.height, p.weight]),
    tytul: document.querySelector('#advResults .velocity-periods-title')?.textContent.trim() ?? null,
    tempo: okresy && [...okresy.querySelectorAll('tbody tr')].map(w => [w.cells[0].firstChild.textContent.trim(), w.cells[1].textContent.trim()]),
    zapis: zapis.ready && zapis.state,
  };
});

export async function oczekujStanu(docpro, oczekiwany, opis) {
  await expect.poll(() => stanKarty(docpro), { message: opis, timeout: 30_000 }).toEqual(oczekiwany);
  // Wskaźnik zapisu porównuje formularz 200 ms po odtworzeniu sesji: stan po tym porównaniu jest taki sam.
  await docpro.waitForTimeout(700);
  expect(await stanKarty(docpro), `${opis}: po porównaniu wskaźnika zapisu`).toEqual(oczekiwany);
}
// Bieżący pomiar jest tylko w formularzu, tabela tempa jest na miejscu, a wizyta pozostaje zapisana.
export function oczekujKarty(docpro, id, osoba, opis) {
  const gh = osoba.gh.slice(0, -1);
  return oczekujStanu(docpro, {
    osoba: id, lustra: gh.map(p => p.id),
    pomiary: [...osoba.reczne.map(wiersz => wiersz.slice(0, 3)), ...gh.map(p => [p.ageYears * 12 + p.ageMonths, p.height, p.weight])],
    tytul: osoba.tempo && TYTUL, tempo: osoba.tempo, zapis: 'saved',
  }, opis);
}

// Pierwsze wejście do DocPro, powrót do otwartej karty i odświeżenie strony.
export async function scenariuszPowrotu(page) {
  const start = await otworzPowloke(page);
  const id = await wczytaj(start, DOROTA);
  await oczekujKarty(await przejdz(page, 'DocPro'), id, DOROTA, 'pierwsze wejście');
  await przejdz(page, 'Start');
  await oczekujKarty(await przejdz(page, 'DocPro'), id, DOROTA, 'powrót do otwartej karty');
  await oczekujKarty(await odswiezStrone(page, 'DocPro'), id, DOROTA, 'odświeżenie strony');
}
