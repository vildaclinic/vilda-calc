import { readFile } from 'node:fs/promises';
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';
import { DOCUMENTS_DIALOG, openPatientDocuments, selectDocumentSection } from '../support/patient-documents-ui.mjs';

// P-PDF-TLO-GABINETU (2026-12-28) — raport z wizyty i dieta powstają z Gabinetu.
//
// html2canvas 1.4.1 przy każdym rysowaniu czyta obliczone tło <html> i <body> strony i nie zna
// zapisu color(srgb …). Tło powierzchni roboczej Gabinetu liczone przez color-mix() kończyło
// więc „Dokumenty” komunikatem o błędzie zamiast pliku. Test idzie drogą lekarza na odblokowanym
// koncie, bo bez konta tego tła nie ma. Sprawdza też treść stron: pusty obraz to nie raport.
// Dane FIKCYJNE.

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

// Strony raportu to obrazy JPEG w PDF. Zwraca udział pikseli wyraźnie ciemniejszych od tła.
async function pokrycieStron(page, plik) {
  const bajty = await readFile(plik);
  expect(bajty.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const obrazy = [];
  for (let od = bajty.indexOf('/DCTDecode'); od >= 0; od = bajty.indexOf('/DCTDecode', od + 1)) {
    const start = bajty.indexOf(Buffer.from([0xff, 0xd8, 0xff]), od);
    const koniec = bajty.indexOf('endstream', start);
    if (start >= 0 && koniec > start) obrazy.push(bajty.subarray(start, koniec).toString('base64'));
  }
  return page.evaluate((lista) => Promise.all(lista.map(async (dane) => {
    const obraz = new Image();
    obraz.src = `data:image/jpeg;base64,${dane}`;
    await obraz.decode();
    const plotno = document.createElement('canvas');
    plotno.width = 400;
    plotno.height = Math.round((400 * obraz.naturalHeight) / obraz.naturalWidth);
    const rysunek = plotno.getContext('2d');
    rysunek.drawImage(obraz, 0, 0, plotno.width, plotno.height);
    const { data } = rysunek.getImageData(0, 0, plotno.width, plotno.height);
    let ciemne = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 600) ciemne += 1;
    return ciemne / (data.length / 4);
  })), obrazy);
}

for (const { nazwa, shell, wybor, plik } of [
  { nazwa: 'powłoka: raport z wizyty', shell: true, wybor: 'visit', plik: /^Raport_po_wizycie_.*\.pdf$/u },
  { nazwa: 'powłoka: dieta', shell: true, wybor: 'diet', plik: /^Raport_zalecen_dietetycznych_.*\.pdf$/u },
  { nazwa: 'samodzielny Start: raport z wizyty', shell: false, wybor: 'visit', plik: /^Raport_po_wizycie_.*\.pdf$/u },
]) {
  test(`${nazwa} z „Dokumentów” powstaje jako PDF z treścią`, async ({ page }) => {
    const { frame, ids } = await createFictionalVault(
      page,
      { shell, waitForAccountReadyBeforeReload: true },
      { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Barnaba' }) },
    );
    await loadPatient(frame, ids.a, 'restore');
    // Warunek testu: to jest strona z tłem Gabinetu, a nie z białym tłem gościa.
    expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--vhome-workspace-background').trim())).not.toBe('');
    // Przyczyna błędu wprost, zanim test zacznie czekać na plik.
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toMatch(/^rgba?\(/u);

    const okno = await openPatientDocuments(page);
    const pola = page.locator(`${DOCUMENTS_DIALOG} input[name="patientReportPdfChoice"]`);
    if (!await pola.first().isVisible()) await selectDocumentSection(okno, 'package');
    for (const pole of await pola.all()) {
      if (await pole.isEnabled()) await pole.setChecked(await pole.inputValue() === wybor, { force: true });
    }
    const pobranie = page.waitForEvent('download', { predicate: (d) => plik.test(d.suggestedFilename()), timeout: 90_000 });
    await page.locator(`${DOCUMENTS_DIALOG} [data-patient-documents-generate]`).click();
    const strony = await pokrycieStron(page, await (await pobranie).path());
    expect(strony.length).toBeGreaterThan(0);
    for (const pokrycie of strony) expect(pokrycie).toBeGreaterThan(0.02);
  });
}
