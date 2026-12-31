// P-STATUS-OSTATNI-POMIAR (PR 5b; tabela przyjęta przez właściciela 2026-12-30, docs/clinical/ALGORITHMS.md): „Status” po wizycie bez pomiaru.
// Numery wierszy — z tabeli w ALGORITHMS.md; tu tylko wybrane. Pozostałe reguły bez przeglądarki: tests/unit/status-ostatni-pomiar.test.mjs. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';
import { createFictionalAccount, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { NATIVE } from '../support/leczenie-wariant-a.mjs';
import { wiersz } from '../support/otylosc-kontynuacja.mjs';
import { TERAZ, doDocPro, status, wDocPro, wGabinecie, wizyty, zapisz } from '../support/status-ostatni-pomiar.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: TERAZ });
test.setTimeout(180_000);
const COLE = "Wskaźnik Cole'a", CEL = 'Masa ciała docelowa';
const Z1009 = { Wzrost: 'ok 157,0 cm | 34. centyl', Masa: 'improve 64,5 kg | 92. centyl', BMI: 'improve 26,2 kg/m² | 96. centyl', [COLE]: 'alert 138,3%' };
const PO_1009 = { naglowek: 'Pomiar · 10.09.2026 | 13 lat 2 mies.', nota: null, kafelki: Z1009, oceny: { BMI: 'Nadwaga', [COLE]: 'Otyłość' } };
const MASA_PACJENTKI = (dzien, cole) => ({ Wzrost: 'ok 157,0 cm | 34. centyl | 10.09.2026 gabinet',
  Masa: `improve 65,1 kg | 92. centyl | ${dzien}.2026 pacjent | 10.09.2026 gabinet | 64,5 kg · 92. centyl`,
  BMI: `szac ≈ 26,4 kg/m² | ≈ 96. centyl | masa ${dzien} · wzrost 10.09 | zmierzone 10.09.2026 | 26,2 · 96. centyl`,
  [COLE]: `szac ≈ ${cole}% | masa ${dzien} · wzrost 10.09 | zmierzone 10.09.2026 | 138,3%` });
const BRAK_MASY = 'z pomiaru 10.09.2026 | potrzebny pomiar masy';
const W168 = 'neutral 168,0 cm | 69. centyl | odniesienie: 18-latkowie, OLAF';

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
  { nr: 7, k: 'osiemnastka', naglowek: 'Pomiar · 14.05.2026 | 17 lat 8 mies.', docpro: 'Pomiar z 14.05.2026, w wieku 17 lat 8 mies.', oceny: { BMI: 'Otyłość', [COLE]: 'Otyłość' },
    kafelki: { Wzrost: 'ok 165,5 cm | 54. centyl', Masa: 'alert 88,0 kg | >99. centyl', BMI: 'alert 32,1 kg/m² | >99. centyl', [COLE]: 'alert 156,0%' } },
  { nr: '2, bez daty urodzenia', k: 'doroslaBezDaty', naglowek: 'Zapisany pomiar · z zapisu 10.03.2024 | 42 lata', docpro: 'Pomiar z zapisu 10.03.2024, w wieku 42 lata.',
    kafelki: { Wzrost: W168, Masa: 'alert 99,5 kg | ocena wg BMI', BMI: 'alert 35,3 kg/m² | Otyłość II stopnia', [CEL]: 'neutral 70,3 kg | −29,2 kg do górnej granicy normy | −14,8 kg do BMI 30 — koniec otyłości' } },
];
// Wiersze 11 i 12 przyjęte przez właściciela 2026-12-30; przy wyłączeniu reguły (POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = false) ten test usunąć.
const WIERSZE_11_12 = [
  { nr: 11, k: 'dzieckoSamaMasa', naglowek: 'Pomiar', kafelki: { Wzrost: 'ok 157,0 cm | 34. centyl | 10.09.2026 gabinet', Masa: 'improve 66,2 kg | 93. centyl | 03.12.2026 gabinet',
    BMI: 'szac ≈ 26,9 kg/m² | ≈ 97. centyl | masa 03.12 · wzrost 10.09 | zmierzone 10.09.2026 | 26,2 · 96. centyl', [COLE]: 'szac ≈ 141,4% | masa 03.12 · wzrost 10.09 | zmierzone 10.09.2026 | 138,3%' } },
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

test('ostatnia wizyta bez pomiaru albo z częścią pomiaru: wybrane wiersze tabeli w Gabinecie i DocPro', async ({ page }) => { await sprawdzWiersze(page, [...WIERSZE, ...WIERSZE_11_12]); });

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
