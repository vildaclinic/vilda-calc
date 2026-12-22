import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { createFictionalAccount, shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';
import { wczytajHistorieGh } from './gabinet-gh-wzrost.mjs';

// P-GH-DOCPRO (docs/clinical/ALGORITHMS.md): wiersze punktów terapii GH w ukrytej karcie wzrastania DocPro. Dwie fikcyjne
// osoby; ostatni punkt każdej to pomiar bieżącej wizyty, więc zostaje tylko w formularzu, bez własnego wiersza.
const punkty = (prefiks, wiersze) => wiersze.map(([miesiace, height, weight], i) => ({
  id: `gh-e2e-${prefiks}-${i}`, type: i === 0 ? 'start' : 'continue',
  ageYears: Math.floor(miesiace / 12), ageMonths: miesiace % 12, height, weight,
}));
// tempo: „Średnie tempo wzrastania (wg okresów)” policzone ręcznie z pomiarów na końcach okresu, np. Dorota >10 lat:
// 138 cm w wieku 120 mies. i 150 cm w wieku 144 mies. → 12 cm w 24 mies. = 6,0 cm/rok.
export const DOROTA = {
  user: { lastName: 'Probna', firstName: 'Dorota', sex: 'F', age: 12, ageMonths: 0, height: 150, weight: 52 },
  reczne: [[96, 100, 30], [102, 103, 31.8], [108, 106, 33.6]],
  gh: punkty('dorota', [[120, 138, 40], [126, 141, 43], [132, 144, 46], [138, 147, 49], [144, 150, 52]]),
  tempo: [['5–10 lat', '19,0 cm/rok'], ['>10 lat', '6,0 cm/rok']],
};
export const EDWARD = {
  user: { lastName: 'Probny', firstName: 'Edward', sex: 'M', age: 11, ageMonths: 6, height: 141, weight: 36 },
  reczne: [[84, 112, 20], [96, 117.5, 22]],
  gh: punkty('edward', [[114, 126, 27], [126, 133.5, 31], [138, 141, 36]]),
  tempo: [['5–10 lat', '5,6 cm/rok'], ['>10 lat', '7,5 cm/rok']],
};

export async function otworzPowloke(page) {
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page);
  return start;
}
export const wczytaj = (start, osoba) => wczytajHistorieGh(start, osoba.user,
  osoba.reczne.map(([ageMonths, height, weight]) => ({ ageMonths, height, weight })), osoba.gh);

const ODNOSNIK = { Start: 'index.html', DocPro: 'docpro.html' };
export async function przejdz(page, panel) {
  await (await visibleChromeMenu(page)).locator(`a[href="${ODNOSNIK[panel]}"]`).first().click();
  await expect(page.locator(`iframe.app-pane[title="${panel}"]`)).toBeVisible();
  const ramka = await shellFrame(page, panel);
  await useSavedFixturePlan(ramka);
  await ramka.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.VildaDobAge.restorePending());
  return ramka;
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

// Bieżący pomiar jest tylko w formularzu, tabela tempa jest na miejscu, a wizyta pozostaje zapisana.
export async function oczekujKarty(docpro, id, osoba, opis) {
  const gh = osoba.gh.slice(0, -1);
  const oczekiwane = {
    osoba: id, lustra: gh.map(p => p.id),
    pomiary: [...osoba.reczne, ...gh.map(p => [p.ageYears * 12 + p.ageMonths, p.height, p.weight])],
    tytul: 'Średnie tempo wzrastania (wg okresów)', tempo: osoba.tempo, zapis: 'saved',
  };
  await expect.poll(() => stanKarty(docpro), { message: opis, timeout: 15_000 }).toEqual(oczekiwane);
  // Wskaźnik zapisu porównuje formularz 200 ms po odtworzeniu sesji: stan po tym porównaniu jest taki sam.
  await docpro.page().waitForTimeout(700);
  expect(await stanKarty(docpro), `${opis}: po porównaniu wskaźnika zapisu`).toEqual(oczekiwane);
}

// Pierwsze wejście do DocPro i powrót do otwartej karty.
export async function scenariuszPowrotu(page) {
  const start = await otworzPowloke(page);
  const id = await wczytaj(start, DOROTA);
  await oczekujKarty(await przejdz(page, 'DocPro'), id, DOROTA, 'pierwsze wejście');
  await przejdz(page, 'Start');
  await oczekujKarty(await przejdz(page, 'DocPro'), id, DOROTA, 'powrót do otwartej karty');
}
