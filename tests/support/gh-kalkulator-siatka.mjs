// P-GH-DO-KARTY, etap 2, krok 1: siatka przypadków kalkulatora GH/IGF-1 (gh_igf_therapy.js) z zamrożonym wynikiem.
//
// Kalkulator działa w PRAWDZIWYM Chromium na minimalnej stronie: te same znaczniki <script> (adres z ?v=, kolejność,
// defer) co w docpro.html, tylko dla plików, z których korzysta karta, oraz te same pola formularza (#weight, #height,
// #age, #ageMonths) i przełącznik #toggleIgfTests. Lekarz działa prawdziwymi zdarzeniami (fill, selectOption, click):
// karta odrzuca syntetyczne zdarzenia w polach dawki, a zapis obliczenia w wizycie reaguje tylko na zaufane.
// Data dnia jest zamrożona (page.clock), bo daty kontroli i zalecenia zależą od dzisiejszej daty.
//
// Strona zastępuje tylko otoczenie, którego karta szuka w oknie, i niczego nie liczy:
// - VildaDataImportExport.setVisitGhCalculation i VildaShell.captureHomeVisitWriter — odbierają zapis obliczenia
//   w wizycie (payload.ghCalculation), tak jak w powłoce robi to bieżąca wizyta;
// - navigator.clipboard.writeText — odbiera teksty zaleceń z przycisków „kliknij i skopiuj”;
// - VildaDymek.pokaz — odbiera komunikaty dla lekarza.
// Wszystkie dane są fikcyjne.
import { readFileSync } from 'node:fs';

const KORZEN = new URL('../../', import.meta.url);
export const PLIK_WZORCA = new URL('../fixtures/gh-kalkulator-wzorzec.json', import.meta.url);
export const ADRES = 'http://127.0.0.1:4173/__gh-kalkulator-siatka.html';

// Pliki karty w kolejności i z atrybutami z docpro.html. Monitor (gh_therapy_monitor.js) nie wchodzi: kalkulator liczy
// bez niego, a siatka zamraża wyłącznie kalkulator.
// Od P-GH-DO-KARTY etap 2 krok 3 karta czyta tabelę programów z vilda_gh_programy_dane.js.
export const PLIKI = ['vilda_html.js', 'vilda_gh_opakowania_dane.js', 'vilda_gh_opakowania.js', 'vilda_gh_dawka_dane.js',
  'vilda_gh_dawka.js', 'vilda_gh_programy_dane.js', 'gh_igf_therapy.js', 'vilda_schowek.js'];

export function znacznikiSkryptow() {
  const html = readFileSync(new URL('docpro.html', KORZEN), 'utf8');
  const znaczniki = [];
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(\?v=[^"]*)?"[^>]*>\s*<\/script>/g)) {
    if (PLIKI.includes(m[1])) znaczniki.push(m[0]);
  }
  const brak = PLIKI.filter((plik) => !znaczniki.some((z) => z.includes(`src="${plik}`)));
  if (brak.length) throw new Error('docpro.html nie ładuje: ' + brak.join(', '));
  return znaczniki;
}

export function stronaTestowa() {
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Siatka kalkulatora GH</title>
<script>
  window.__siatka = { zapisy: [], kopie: [], dymki: [] };
  window.VildaDataImportExport = { setVisitGhCalculation(wynik) { window.__siatka.zapisy.push(JSON.parse(JSON.stringify(wynik))); } };
  window.VildaShell = { captureHomeVisitWriter() { return { isCurrent: () => true }; } };
  window.VildaDymek = { pokaz(tekst, opcje) { window.__siatka.dymki.push({ tekst: String(tekst), ton: opcje && opcje.ton || '' }); } };
  Object.defineProperty(navigator, 'clipboard', { configurable: true,
    value: { writeText(tekst) { window.__siatka.kopie.push(String(tekst)); return Promise.resolve(); } } });
</script>
${znacznikiSkryptow().join('\n')}
</head><body>
<label>Wiek <input type="number" id="age" min="0" max="130" value="10"></label>
<label>Miesiące <input type="number" id="ageMonths" min="0" max="11" step="1" value="0"></label>
<label>Masa <input type="number" id="weight" min="2" max="300" step="0.1"></label>
<label>Wzrost <input type="number" id="height" min="45" max="250" step="0.1" value="140"></label>
<div id="igfButtonWrapper" class="module-btn-wrapper"><button type="button" id="toggleIgfTests">Leczenie hormonem wzrostu / IGF-1</button></div>
</body></html>`;
}

// Data dnia dla siatki głównej: wtorek 2026-12-01, 9:00 czasu polskiego (dzień roboczy, poza świętami).
export const DZIS = '2026-12-01T09:00:00+01:00';
export const MASY = ['8.5', '15', '33', '62.5', '107'];
export const DNI = ['', '30', '120', '365'];

// Dawka wpisana przez lekarza, osobno dla rodzaju preparatu. Pola i jednostki jak w karcie: therDailyDose — mg/kg/d
// (Ngenla: mg/kg/tydz), therDailyDoseAbs — mg/d (Ngenla: mg/tydz, Increlex: mg na podanie), therDoseKgPod — Increlex,
// mg/kg na podanie. Brak wpisu = propozycja programu.
export const DAWKI = {
  dobowy: [null, { pole: 'therDailyDose', wartosc: '0.035' }, { pole: 'therDailyDose', wartosc: '0.07' }, { pole: 'therDailyDoseAbs', wartosc: '1.2' }],
  tygodniowy: [null, { pole: 'therDailyDose', wartosc: '0.5' }, { pole: 'therDailyDoseAbs', wartosc: '17' }],
  naPodanie: [null, { pole: 'therDoseKgPod', wartosc: '0.06' }, { pole: 'therDoseKgPod', wartosc: '0.15' }, { pole: 'therDailyDoseAbs', wartosc: '1.3' }],
};

// Siatka dat: daty kontroli i zalecenia dla trzech rodzajów preparatów. Daty dnia obejmują weekend, okres świąt
// Bożego Narodzenia (od 2025 r. także 24 grudnia), okolice Wielkanocy i zmianę czasu; ręczna data kontroli — brak,
// za 45 dni i za 200 dni.
export const DATY = ['2026-12-01', '2026-12-19', '2026-12-23', '2027-01-02', '2027-02-27', '2027-03-26', '2028-12-30', '2029-10-28', '2030-04-18'];
export const PREPARATY_DAT = [['SNP', 'Omnitrope 10 mg'], ['SNP', 'Ngenla 24 mg'], ['IGF-1', 'Increlex 40 mg']];
export const RECZNE_DATY = [null, 45, 200];

export function dataPlus(iso, dni) {
  const [r, m, d] = iso.split('-').map(Number);
  const wynik = new Date(Date.UTC(r, m - 1, d + dni));
  return wynik.toISOString().slice(0, 10);
}

export async function otworzStrone(page, dzis) {
  await page.clock.setFixedTime(new Date(dzis));
  await page.goto(ADRES);
  await page.waitForFunction(() => document.readyState === 'complete'
    && Boolean(window.VildaGhVisitCalculationUI && window.VildaGhDawka && window.VildaGhOpakowania && window.VildaHtml && window.VildaSchowek));
}

// Programy i preparaty z karty (lista pola Program i lista preparatów po wyborze programu) — siatka nie zakłada ich z góry.
export async function preparatyProgramow(page) {
  await otworzStrone(page, DZIS);
  await page.fill('#weight', '33');
  await page.click('#toggleIgfTests');
  const programy = await page.locator('#therProg option').evaluateAll((opcje) => opcje.map((o) => o.value).filter(Boolean));
  const wynik = {};
  for (const program of programy) {
    await page.selectOption('#therProg', program);
    wynik[program] = await page.locator('#therDrug option').evaluateAll((opcje) => opcje.map((o) => o.value).filter(Boolean));
  }
  return wynik;
}

export function rodzajPreparatu(lek) {
  if (/^Ngenla/.test(lek)) return 'tygodniowy';
  if (/^Increlex/.test(lek)) return 'naPodanie';
  return 'dobowy';
}

export function przypadkiGlowne(preparaty) {
  const przypadki = [];
  for (const [program, leki] of Object.entries(preparaty)) {
    for (const lek of leki) {
      for (const masa of MASY) {
        for (const dawka of DAWKI[rodzajPreparatu(lek)]) {
          const dni = DNI[przypadki.length % DNI.length];
          przypadki.push({ id: [program, lek, masa, dawka ? dawka.pole + '=' + dawka.wartosc : 'propozycja', 'dni=' + (dni || '-')].join(' | '),
            dzis: DZIS, program, lek, masa, dawka, dni, recznaData: null });
        }
      }
    }
  }
  return przypadki;
}

export function przypadkiDat() {
  const przypadki = [];
  for (const data of DATY) {
    for (const [program, lek] of PREPARATY_DAT) {
      for (const reczna of RECZNE_DATY) {
        const recznaData = reczna == null ? null : dataPlus(data, reczna);
        przypadki.push({ id: [data, program, lek, 'kontrola=' + (recznaData || '-')].join(' | '),
          dzis: data + 'T09:00:00' + (/-(0[4-9]|10)-/.test(data) ? '+02:00' : '+01:00'),
          program, lek, masa: '33', dawka: null, dni: '', recznaData });
      }
    }
  }
  return przypadki;
}

// Jeden przypadek na świeżej stronie: masa, otwarcie karty, program, preparat, dawka lekarza, ręczna data kontroli,
// liczba dni; potem odczyt wszystkiego, co karta pokazuje, i tekstów zaleceń z przycisków „kliknij i skopiuj”.
export async function wykonaj(page, p) {
  await otworzStrone(page, p.dzis);
  await page.fill('#weight', p.masa);
  await page.click('#toggleIgfTests');
  if (await page.inputValue('#therProg') !== p.program) await page.selectOption('#therProg', p.program);
  if (await page.inputValue('#therDrug') !== p.lek) await page.selectOption('#therDrug', p.lek);
  if (p.dawka) await page.fill('#' + p.dawka.pole, p.dawka.wartosc);
  if (p.recznaData) {
    // Pole ręcznej daty jest tylko do odczytu (wybór z kalendarza); kalendarz ustawia wartość i wysyła zdarzenie change.
    await page.evaluate((data) => {
      const pole = document.getElementById('manualControlDate');
      pole.value = data;
      pole.dispatchEvent(new Event('change', { bubbles: true }));
    }, p.recznaData);
  }
  // Karta wysyła zapis obliczenia w wizycie tylko wtedy, gdy zdarzenie lekarza zmienia wynik. Pomocnicze 7 dni (spoza DNI)
  // przed docelową liczbą dni sprawia, że ostatni zapis zawsze opisuje stan końcowy przypadku.
  await page.fill('#therCustomDays', '7');
  await page.fill('#therCustomDays', p.dni);
  return page.evaluate(async () => {
    const el = (id) => document.getElementById(id);
    const tekst = (id) => { const e = el(id); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
    const widoczny = (id) => { const e = el(id); return e ? e.style.display !== 'none' && !e.hidden : null; };
    const wynik = {
      pola: { mgNaKg: el('therDailyDose').value, podawana: el('therDailyDoseAbs').value, mgNaKgNaPodanie: el('therDoseKgPod')?.value ?? null,
        kotwica: el('therDailyDoseAbs').dataset.vildaDawka || '', etykietaDawki: tekst('therDoseLabelText'), etykietaPodawanej: tekst('therDoseAbsLabelText') },
      notki: { dawka: tekst('therDoseNote'), wstrzykiwacz: tekst('therPenNote'), krok: tekst('therDoseStepNote'), zaokraglenie: tekst('therDoseRoundNote'), opakowania: tekst('therOpakNote') },
      ostrzezenie: widoczny('therWarning') ? tekst('therWarning') : null,
      podsumowanie: tekst('therSummary'),
      ilosci: { d90: tekst('ther90'), d180: tekst('ther180'), wlasne: widoczny('therCustomRow') ? [tekst('therCustomLabel'), tekst('therCustom')] : null,
        reczne: widoczny('therManualRow') ? [tekst('therManualLabel'), tekst('therManual')] : null },
      zalecenia: { rozpoczecie90: tekst('startAdvice90'), rozpoczecie180: tekst('startAdvice180'), rozpoczecieReczne: tekst('manualStartAdvice'),
        przycisk90: widoczny('rec90Group') ? tekst('copy90days') : null, przycisk180: widoczny('rec180Group') ? tekst('copy180days') : null,
        przyciskReczny: widoczny('copyManualDays') ? tekst('copyManualDays') : null },
      obliczenie: window.ghTherapyCalc ? JSON.parse(JSON.stringify(window.ghTherapyCalc)) : null,
      zapisWizyty: window.__siatka.zapisy.length ? window.__siatka.zapisy[window.__siatka.zapisy.length - 1] : 'brak zapisu',
      zapisow: window.__siatka.zapisy.length,
    };
    const kopie = {};
    for (const [klucz, id] of [['d90', 'copy90days'], ['d180', 'copy180days'], ['reczne', 'copyManualDays']]) {
      const przycisk = el(id);
      if (!przycisk || przycisk.style.display === 'none' || przycisk.closest('[style*="display: none"]')) continue;
      const przed = window.__siatka.kopie.length;
      przycisk.click();
      await Promise.resolve();
      kopie[klucz] = window.__siatka.kopie.length > przed ? window.__siatka.kopie[window.__siatka.kopie.length - 1] : null;
    }
    wynik.kopie = kopie;
    wynik.dymki = window.__siatka.dymki.slice();
    return wynik;
  });
}

// Liczby w wyniku porównujemy co do bitu (JSON z pełną precyzją), teksty dosłownie.
export function wczytajWzorzec() { return JSON.parse(readFileSync(PLIK_WZORCA, 'utf8')); }
