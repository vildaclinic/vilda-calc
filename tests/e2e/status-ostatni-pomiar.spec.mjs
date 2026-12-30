// P-STATUS-OSTATNI-POMIAR (PR 5b; tabela czeka na akceptację właściciela, docs/clinical/ALGORITHMS.md): „Status” po wizycie bez pomiaru.
// Numery wierszy — z tabeli w ALGORITHMS.md. Reguły bez przeglądarki: tests/unit/status-ostatni-pomiar.test.mjs. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';
import { createFictionalAccount, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { bezPrzewijaniaWBok } from '../support/karta-leczenie.mjs';
import { NATIVE } from '../support/leczenie-wariant-a.mjs';
import { dodaj, okno, wiersz, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { doLeczenia, otworzZDnia, tryb, widok, zakoncz } from '../support/otylosc-lustro.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';
import { TERAZ, doDocPro, status, wDocPro, wGabinecie, wizyty, zapisz } from '../support/status-ostatni-pomiar.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: TERAZ });
test.setTimeout(180_000);
const COLE = "Wskaźnik Cole'a", CEL = 'Masa ciała docelowa';
const Z1009 = { Wzrost: 'ok 157,0 cm | 34. centyl', Masa: 'improve 64,5 kg | 92. centyl', BMI: 'improve 26,2 kg/m² | 96. centyl', [COLE]: 'alert 138,3%' };
const PO_1009 = { naglowek: 'Pomiar · 10.09.2026 | 13 lat 2 mies.', nota: null, kafelki: Z1009, oceny: { BMI: 'Nadwaga', [COLE]: 'Otyłość' } };
const PO_1405 = { naglowek: 'Pomiar · 14.05.2026 | 12 lat 10 mies.', nota: null, oceny: { BMI: 'Nadwaga', [COLE]: 'Otyłość' },
  kafelki: { Wzrost: 'ok 155,0 cm | 30. centyl', Masa: 'improve 62,0 kg | 91. centyl', BMI: 'improve 25,8 kg/m² | 96. centyl', [COLE]: 'alert 138,0%' } };
const MASA_PACJENTKI = (dzien, cole) => ({ Wzrost: 'ok 157,0 cm | 34. centyl | 10.09.2026 gabinet',
  Masa: `improve 65,1 kg | 92. centyl | ${dzien}.2026 pacjent | 10.09.2026 gabinet | 64,5 kg · 92. centyl`,
  BMI: `szac ≈ 26,4 kg/m² | ≈ 96. centyl | masa ${dzien} · wzrost 10.09 | zmierzone 10.09.2026 | 26,2 · 96. centyl`,
  [COLE]: `szac ≈ ${cole}% | masa ${dzien} · wzrost 10.09 | zmierzone 10.09.2026 | 138,3%` });
const BRAK_WZROSTU = 'z pomiaru 10.06.2025 | potrzebny pomiar wzrostu', BRAK_MASY = 'z pomiaru 10.09.2026 | potrzebny pomiar masy';
const W168 = 'neutral 168,0 cm | 69. centyl | odniesienie: 18-latkowie, OLAF';

const BEZ_DATY = { Wzrost: 'ok 155,0 cm | 26. centyl', Masa: 'ok 62,0 kg | 90. centyl', BMI: 'improve 25,8 kg/m² | 96. centyl', [COLE]: 'alert 137,3%' };
const WIERSZE = [
  // Bez płci pierwszy: DocPro z wczytanym pacjentem bez płci prosi o jej uzupełnienie.
  { nr: 17, k: 'bezPlci', naglowek: 'Pomiar', kafelki: { Wzrost: 'neutral 157,0 cm | 10.09.2026 gabinet', Masa: 'neutral 65,1 kg | 08.12.2026 pacjent | 10.09.2026 gabinet | 64,5 kg',
    BMI: 'szac ≈ 26,4 kg/m² | masa 08.12 · wzrost 10.09 | zmierzone 10.09.2026 | 26,2' } },
  { nr: 1, k: 'dzieckoPusta', ...PO_1009, docpro: 'Pomiar z 10.09.2026, w wieku 13 lat 2 mies.' },
  { nr: 2, k: 'doroslaPusta', naglowek: 'Pomiar · 10.09.2026 | 42 lata 6 mies.', docpro: 'Pomiar z 10.09.2026, w wieku 42 lata 6 mies.',
    kafelki: { Wzrost: W168, Masa: 'alert 99,5 kg | ocena wg BMI', BMI: 'alert 35,3 kg/m² | Otyłość II stopnia', [CEL]: 'neutral 70,3 kg | −29,2 kg do górnej granicy normy | −14,8 kg do BMI 30 — koniec otyłości',
      // Talia z pustej wizyty: z własną datą i bez „Talia / wzrost” z dawnego wzrostu.
      'Obwód talii': 'alert 101,0 cm | znacznie podwyższone ryzyko (kobiety ≥ 88 cm) | progi WHO, populacja europejska | 03.12.2026 gabinet' } },
  { nr: 3, k: 'dzieckoTelefon', naglowek: 'Pomiar', kafelki: MASA_PACJENTKI('03.12', '139,0') },
  { nr: 4, k: 'doroslaTelefon', naglowek: 'Pomiar', kafelki: { Wzrost: `${W168} | 10.09.2026 gabinet`, Masa: 'alert 95,2 kg | ocena wg BMI | 03.12.2026 pacjent | 10.09.2026 gabinet | 99,5 kg',
    BMI: 'alert 33,7 kg/m² | Otyłość I stopnia | masa 03.12 · wzrost 10.09', [CEL]: 'neutral 70,3 kg | −24,9 kg do górnej granicy normy | −10,5 kg do BMI 30 — koniec otyłości' } },
  { nr: 6, k: 'dzieckoDawnyWzrost', naglowek: 'Pomiar', kafelki: { Wzrost: 'ok 149,2 cm | 27. centyl | 10.06.2025 gabinet', Masa: 'improve 65,1 kg | 92. centyl | 08.12.2026 pacjent | 10.06.2025 gabinet | 54,8 kg · 87. centyl',
    BMI: `improve 24,6 kg/m² | 95. centyl | ${BRAK_WZROSTU}`, [COLE]: `alert 136,6% | ${BRAK_WZROSTU}` } },
  { nr: 7, k: 'osiemnastka', naglowek: 'Pomiar · 14.05.2026 | 17 lat 8 mies.', docpro: 'Pomiar z 14.05.2026, w wieku 17 lat 8 mies.', oceny: { BMI: 'Otyłość', [COLE]: 'Otyłość' },
    kafelki: { Wzrost: 'ok 165,5 cm | 54. centyl', Masa: 'alert 88,0 kg | >99. centyl', BMI: 'alert 32,1 kg/m² | >99. centyl', [COLE]: 'alert 156,0%' } },
  { nr: 8, k: 'downPusta', naglowek: 'Pomiar · 10.09.2026 | 13 lat 2 mies.', docpro: 'Pomiar z 10.09.2026, w wieku 13 lat 2 mies.', oceny: { BMI: 'Prawidłowe', [COLE]: 'Nadwaga' },
    kafelki: { Wzrost: 'ok 144,0 cm | 71. centyl', Masa: 'ok 52,0 kg | 76. centyl', BMI: 'ok 25,1 kg/m² | 72. centyl', [COLE]: 'improve 113,0%' } },
  // Bez daty urodzenia: dzień dawnej wizyty albo zapisu w nagłówku, więc pomiar nie wygląda jak dzisiejszy.
  { nr: '2, bez daty urodzenia', k: 'doroslaBezDaty', naglowek: 'Zapisany pomiar · z zapisu 10.03.2024 | 42 lata', docpro: 'Pomiar z zapisu 10.03.2024, w wieku 42 lata.',
    kafelki: { Wzrost: W168, Masa: 'alert 99,5 kg | ocena wg BMI', BMI: 'alert 35,3 kg/m² | Otyłość II stopnia', [CEL]: 'neutral 70,3 kg | −29,2 kg do górnej granicy normy | −14,8 kg do BMI 30 — koniec otyłości' } },
  { nr: '1, bez daty urodzenia', k: 'dzieckoBezDaty', naglowek: 'Zapisany pomiar · z wizyty 15.12.2025 | 13 lat', docpro: 'Pomiar z wizyty 15.12.2025, w wieku 13 lat.', oceny: { BMI: 'Nadwaga', [COLE]: 'Otyłość' }, kafelki: BEZ_DATY },
  { nr: 15, k: 'koszZWpisem', naglowek: 'Pomiar', kafelki: { Wzrost: 'ok 157,0 cm | 34. centyl | 10.09.2026 gabinet', Masa: 'improve 64,5 kg | 92. centyl | 10.09.2026 gabinet', BMI: Z1009.BMI, [COLE]: Z1009[COLE] } },
];
// Wiersze 11 i 12 przyjęte przez właściciela 2026-12-30; przy wyłączeniu reguły (POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = false) ten test usunąć.
const WIERSZE_11_12 = [
  { nr: 11, k: 'dzieckoSamaMasa', naglowek: 'Pomiar', kafelki: { Wzrost: 'ok 157,0 cm | 34. centyl | 10.09.2026 gabinet', Masa: 'improve 66,2 kg | 93. centyl | 03.12.2026 gabinet',
    BMI: 'szac ≈ 26,9 kg/m² | ≈ 97. centyl | masa 03.12 · wzrost 10.09 | zmierzone 10.09.2026 | 26,2 · 96. centyl', [COLE]: 'szac ≈ 141,4% | masa 03.12 · wzrost 10.09 | zmierzone 10.09.2026 | 138,3%' } },
  { nr: 11, k: 'doroslaSamaMasa', naglowek: 'Pomiar', kafelki: { Wzrost: `${W168} | 10.09.2026 gabinet`, Masa: 'alert 96,3 kg | ocena wg BMI | 03.12.2026 gabinet',
    BMI: 'alert 34,1 kg/m² | Otyłość I stopnia | masa 03.12 · wzrost 10.09', [CEL]: 'neutral 70,3 kg | −26,0 kg do górnej granicy normy | −11,6 kg do BMI 30 — koniec otyłości' } },
  // Wpisany wiek ten sam, ale między zapisem a wizytą jest 11 miesięcy: bez „≈”.
  { nr: '11, bez daty urodzenia', k: 'dzieckoBezDatyMasa', naglowek: 'Pomiar', kafelki: { Wzrost: `${BEZ_DATY.Wzrost} | zapis 15.12.2025 gabinet`, Masa: 'improve 66,2 kg | 94. centyl | wizyta 03.12.2026 gabinet',
    BMI: `${BEZ_DATY.BMI} | z zapisu 15.12.2025 | potrzebny pomiar wzrostu`, [COLE]: `${BEZ_DATY[COLE]} | z zapisu 15.12.2025 | potrzebny pomiar wzrostu` } },
  { nr: 12, k: 'dzieckoSamWzrost', naglowek: 'Pomiar', kafelki: { Wzrost: 'ok 158,4 cm | 38. centyl | 03.12.2026 gabinet', Masa: 'improve 64,5 kg | 92. centyl | 10.09.2026 gabinet',
    BMI: `improve 26,2 kg/m² | 96. centyl | ${BRAK_MASY}`, [COLE]: `alert 138,3% | ${BRAK_MASY}` } },
];

async function start(page) {
  page.on('dialog', (d) => d.accept());
  await zaakceptujRegulamin(page.context());
  await page.addInitScript(() => {
    window.__schowek = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__schowek.push(String(t)); },
      write: async (lista) => { for (const x of lista) window.__schowek.push(await (await x.getType('text/plain')).text()); } } });
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  return createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
}
const pola = (o) => o.evaluate(() => [document.getElementById('height').value, document.getElementById('weight').value]);
/** Otwiera pacjenta na „Statusie” i czeka na podane kafelki. */
async function sprawdzGabinet(frame, w) {
  await expect.poll(() => wGabinecie(frame), `wiersz ${w.nr}: Gabinet`).toMatchObject({ naglowek: w.naglowek, kafelki: w.kafelki, oceny: w.oceny || {} });
  expect(Object.keys((await wGabinecie(frame)).kafelki), `wiersz ${w.nr}: bez innych kafelków pomiaru`).toEqual(Object.keys(w.kafelki));
}
async function sprawdzWiersze(page, wiersze) {
  const frame = await start(page), ids = {};
  for (const w of wiersze) ids[w.k] = await zapisz(page, frame, w.k);
  for (const w of wiersze) {
    await openPatientOverview(frame, ids[w.k]);
    await status(frame);
    await sprawdzGabinet(frame, w);
  }
  await doDocPro(page);
  for (const w of wiersze) {
    const s = await wDocPro(page, ids[w.k], w.k);
    expect(s.kafelki, `wiersz ${w.nr}: DocPro`).toEqual(w.kafelki);
    if (w.docpro) expect(s.nota).toBe(w.docpro);
  }
}

test('ostatnia wizyta bez pomiaru: wiersze tabeli w Gabinecie i DocPro', async ({ page }) => { await sprawdzWiersze(page, WIERSZE); });
test('ostatnia wizyta z samą masą albo samym wzrostem: wiersze 11 i 12 w Gabinecie i DocPro', async ({ page }) => { await sprawdzWiersze(page, WIERSZE_11_12); });

test('dawny pomiar nie trafia do pól, dawki GH ani schowka', async ({ page }) => {
  let frame = await start(page);
  const pelna = await zapisz(page, frame, 'pelna'), pusta = await zapisz(page, frame, 'dzieckoPusta');
  // Pacjent z pomiarem na ostatniej wizycie to próba kontrolna: te same kroki dają u niego masę, dawkę i liczby w schowku.
  for (const [id, h, w, zPomiarem] of [[pelna, '158.4', '66.2', true], [pusta, '', '', false]]) {
    await openPatientOverview(frame, id);
    await status(frame);
    await expect.poll(async () => (await wGabinecie(frame))?.kafelki.Masa).toContain(zPomiarem ? '66,2 kg' : '64,5 kg');
    await expect.poll(() => pola(frame)).toEqual([h, w]);
    await frame.evaluate(() => { window.__schowek.length = 0; });
    await frame.locator(`${NATIVE} .vilda-copy-summary-btn`).click();
    if (id === pelna) await expect.poll(() => frame.evaluate(() => window.__schowek.at(-1) || '')).toMatch(/66,2 kg[\s\S]*158,4 cm/);
    else {
      await expect(frame.getByText('Brak danych do skopiowania.')).toBeVisible();
      expect(await frame.evaluate(() => window.__schowek)).toEqual([]);
    }

    await doDocPro(page);
    await useSavedFixturePlan(page);
    await page.waitForFunction((pid) => sessionStorage.getItem('vildaCurrentPatientId') === pid && window.VildaDocproStatePersistence?.isReady()
      && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring, id);
    if (await page.locator('#professionalConfirmBtn').isVisible()) await page.locator('#professionalConfirmBtn').click();
    if (!await page.locator('#therProg').isVisible()) await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
    await page.locator('#therProg').selectOption('SNP');
    await page.locator('#therDrug').selectOption('Omnitrope 10 mg');
    expect(await pola(page)).toEqual([h, w]);
    const dawka = () => page.evaluate(() => [document.getElementById('therDailyDoseAbs').value, window.ghTherapyCalc?.perDayMg ? window.ghTherapyCalc.perDayMg.toFixed(2) : null]);
    await expect.poll(dawka).toEqual(zPomiarem ? ['1.7', '1.70'] : ['', null]);
    if (id === pusta) break;
    await page.goto('/app.html#/start');
    frame = await shellFrame(page);
    await readyForPatient(frame);
  }
});

test('trwająca nowa wizyta i jej zapis bez pomiaru: poprzedni pomiar widać, nic się nie dopisuje; zespół Downa zostaje', async ({ page }) => {
  const frame = await start(page), id = await zapisz(page, frame, 'downPelna');
  const down = WIERSZE.find((w) => w.nr === 8), przed = await wizyty(frame, id);
  await openPatientOverview(frame, id);
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  await status(frame);
  await sprawdzGabinet(frame, { ...down, naglowek: down.naglowek.replace('Pomiar', 'Ostatni pomiar') });
  expect(await pola(frame)).toEqual(['', '']);
  expect(await wizyty(frame, id)).toEqual(przed);
  await frame.evaluate((i) => window.VildaHomeEncounter.captureDocumentationBinding(i).ensureRecorded(), id);
  await expect.poll(() => wizyty(frame, id)).toEqual([['2026-12-10', null, null], ...przed]);
  await zakoncz(frame, id);
  await status(frame);
  await sprawdzGabinet(frame, down);
  expect(await pola(frame)).toEqual(['', '']);
  expect(await wizyty(frame, id)).toEqual([['2026-12-10', null, null], ...przed]);
  expect(await frame.evaluate(async (i) => (await window.VildaVault.getPatientVisits(i))[0].payload.clinical?.downSyndrome, id)).toBe(true);
});

test('starsza wizyta pokazuje własny pomiar; Kosz i przywrócenie zmieniają źródło', async ({ page }) => {
  const frame = await start(page), id = await zapisz(page, frame, 'dzieckoPusta');
  await openPatientOverview(frame, id);
  await status(frame);
  await sprawdzGabinet(frame, { nr: 1, ...PO_1009 });
  await otworzZDnia(frame, id, '2026-05-14');
  await status(frame);
  await expect.poll(async () => (await wGabinecie(frame)).kafelki).toEqual(PO_1405.kafelki);
  expect(await pola(frame)).toEqual(['155', '62']);
  await zakoncz(frame, id);

  await otworzZDnia(frame, id, '2026-09-10');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByText('Przenieś wizytę do kosza', { exact: true }).click();
  await frame.getByRole('dialog', { name: 'Przenieść wizytę do kosza?' }).getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect.poll(() => wizyty(frame, id), { timeout: 15_000 }).toEqual([['2026-12-03', null, null], ['2026-05-14', 155, 62]]);
  await tryb(frame, id, 'browse');
  await status(frame);
  await sprawdzGabinet(frame, { nr: 9, ...PO_1405 });
  expect(await pola(frame)).toEqual(['', '']);

  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  await frame.locator('#vhomeVisitHistory').getByRole('button', { name: 'Kosz wizyt', exact: true }).click();
  await frame.getByRole('dialog', { name: 'Kosz wizyt' }).getByRole('button', { name: 'Przywróć wizytę', exact: true }).click();
  await expect(frame.getByRole('dialog', { name: 'Kosz wizyt' })).toBeHidden();
  await expect.poll(async () => (await wizyty(frame, id)).length).toBe(3);
  await status(frame);
  await sprawdzGabinet(frame, { nr: 1, ...PO_1009 });
});

test('dodanie i usunięcie wpisu leczenia odświeża „Status” bez ponownego otwarcia Karty', async ({ page }) => {
  const frame = await start(page), id = await zapisz(page, frame, 'dzieckoLeczone'), przed = await wizyty(frame, id);
  await openPatientOverview(frame, id);
  await status(frame);
  await sprawdzGabinet(frame, { nr: 1, ...PO_1009 });
  await doLeczenia(frame);
  await dodaj(frame);
  await okno(frame).locator('#vdoDate').fill('2026-12-08');
  await okno(frame).locator('#vdoW').fill('65,1');
  await zapiszOkno(frame);
  await status(frame);
  await sprawdzGabinet(frame, { nr: '1 + masa od pacjentki', naglowek: 'Pomiar', kafelki: MASA_PACJENTKI('08.12', '138,9') });
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  await (await rozwin(wiersz(frame, '2026-12-08'))).getByRole('button', { name: /Usuń wpis z 08.12.2026/ }).click();
  await expect(wiersz(frame, '2026-12-08')).toHaveCount(0);
  await status(frame);
  await sprawdzGabinet(frame, { nr: 1, ...PO_1009 });
  expect(await wizyty(frame, id)).toEqual(przed);
});

test('390 px: Gabinet i DocPro bez przewijania w bok, treść mieści się w kafelkach', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const frame = await start(page), ids = {};
  for (const k of ['dzieckoPusta', 'dzieckoTelefon', 'osiemnastkaMasa', 'doroslaBezDaty', 'dzieckoBezDatyMasa']) ids[k] = await zapisz(page, frame, k);
  const wystaje = (o) => o.locator('.vilda-patient-stat').evaluateAll((l) => l.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText));
  for (const id of Object.values(ids)) {
    await openPatientOverview(frame, id);
    await status(frame);
    await expect.poll(async () => Object.keys((await wGabinecie(frame))?.kafelki || {}).length).toBeGreaterThan(2);
    expect(await bezPrzewijaniaWBok(frame)).toBe(true);
    expect(await wystaje(frame)).toEqual([]);
  }
  await doDocPro(page);
  for (const [k, id] of Object.entries(ids)) {
    expect(Object.keys((await wDocPro(page, id, k)).kafelki).length).toBeGreaterThan(2);
    expect(await bezPrzewijaniaWBok(page)).toBe(true);
    expect(await wystaje(page)).toEqual([]);
  }
});
