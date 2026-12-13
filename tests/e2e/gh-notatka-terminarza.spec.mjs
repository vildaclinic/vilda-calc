import fs from 'node:fs';
import { expect, test } from '../support/test-czas.mjs';

// P-GH-DO-KARTY, etap 2, krok 3 (notatka wizyty kontrolnej do Terminarza, 2026-12-02). Wizyta kontrolna z karty
// GH/IGF-1 na prawdziwym DocPro: przyciski „Dodaj wizytę kontrolną do Terminarza” (90 dni, 180 dni, ustalona data),
// okno „Dodaj wizytę kontrolną” i CAŁY wpis przekazany do VildaVault.savePatientNote (tytuł, treść, dawka, jawne
// pola). Wzorzec (tests/fixtures/gh-notatka-terminarza-wzorzec.json) wygenerowano na kodzie sprzed przeniesienia
// notatki do VildaGhTerminarz (audyt f870baa6), tym samym testem z GH_NOTATKA_ZAPISZ=1; przeniesienie ma dać wpisy
// i okno identyczne co do znaku. Dzień jest ustalony (tests/support/czas.mjs, 17.06.2026), więc daty też.
// Zapis przechwytujemy w stronie: nie zapisujemy wpisów w sejfie. Dane wyłącznie FIKCYJNE; własne konto sejfu
// w efemerycznym profilu.
// 5a (E5 3–4): GH w DocPro tylko do odczytu — „Dodaj wizytę kontrolną do Terminarza” w karcie GH DocPro jest nieaktywne,
// a „Włączenie leczenia” w monitorze nic nie zmienia. Ten plik sprawdza wpis kontrolny z karty DocPro (i w N2 dodaje punkt
// w monitorze), więc działa w trybie edycji DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs).
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const HASLO = 'E2e#GhNotatka!2026';
const WZORZEC = new URL('../fixtures/gh-notatka-terminarza-wzorzec.json', import.meta.url);
const ZAPISZ = process.env.GH_NOTATKA_ZAPISZ === '1';

async function zaloguj(page) {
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
}

// Jak w gh-punkty-charakterystyka: karta GH/IGF-1 z monitorem siedzi na DocPro w ukrytej sekcji modułów,
// więc do klikania jak lekarz przenosimy ją na wierzch strony.
async function otworzDocPro(page) {
  await zaloguj(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function'
    && Boolean(window.vildaGhIgfPersistApi) && Boolean(window.VildaGhDawka), null, { timeout: 60000 });
  await page.waitForTimeout(2500); // odtworzenie stanu DocPro biegnie do ~1,5 s po starcie strony
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    const k = document.getElementById('ghIgfTherapyCard');
    const pudlo = document.createElement('div');
    pudlo.style.cssText = 'position:relative;z-index:99999;background:#fff;padding:8px';
    document.body.prepend(pudlo);
    pudlo.appendChild(k);
    k.style.display = 'block';
  });
  // Pacjent „zapisany” (identyfikator i imię) — inaczej okno blokuje „Dodaj do Terminarza”.
  await page.evaluate(() => {
    document.getElementById('name').value = 'Fikcyjny Test Notatki';
    window._vildaCurrentPatientId = 'pacjent-e2e-notatka';
    window.__wpisy = [];
    window.VildaVault.savePatientNote = (p) => { window.__wpisy.push(JSON.parse(JSON.stringify(p))); return Promise.resolve(); };
  });
}

// Dane pacjenta, program i preparat — jak z formularza (zdarzenia input/change).
async function ustaw(page, { masa, program, lek, recznaData = '' }) {
  await page.evaluate((p) => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', '9'); set('ageMonths', '0'); set('sex', 'M'); set('height', '130'); set('weight', String(p.masa));
    if (typeof window.update === 'function') window.update();
    set('therProg', p.program);
    set('therDrug', p.lek);
    // Pole ustalonej daty jest tylko do odczytu (wybór z kalendarza); kalendarz ustawia wartość i wysyła change.
    set('manualControlDate', p.recznaData);
  }, { masa, program, lek, recznaData });
  await expect.poll(() => page.evaluate(() => window.ghTherapyCalc && window.ghTherapyCalc.drug)).toBe(lek);
}

// Klik przycisku, odczyt okna, opcjonalnie godzina i długość, potwierdzenie; zwraca okno i przechwycony wpis.
async function wizyta(page, przycisk, { godzina = null, minuty = null } = {}) {
  const przed = await page.evaluate(() => window.__wpisy.length);
  await page.evaluate(() => window.ghActivateTab('rec'));
  await expect(page.locator('#' + przycisk)).toBeVisible();
  await page.click('#' + przycisk);
  const okno = page.locator('#tzGhVisitOverlay');
  await expect(okno).toBeVisible();
  const tekstOkna = (await okno.innerText()).replace(/[ \t]+/g, ' ').trim();
  if (godzina) await page.fill('#tzGhTime', godzina);
  if (minuty) await page.fill('#tzGhDur', minuty);
  await page.click('#tzGhConfirm');
  await page.waitForFunction((n) => window.__wpisy.length > n, przed);
  await expect(okno).toHaveCount(0);
  return { okno: tekstOkna, wpis: await page.evaluate(() => window.__wpisy.at(-1)) };
}

// Wizyty bez punktu leczenia: wpis z bieżącej karty (bez ghPointId).
const Z_KARTY = [
  { id: 'omnitrope-90-godzina', masa: 38, program: 'SNP', lek: 'Omnitrope 10 mg', przycisk: 'tzAdd90', godzina: '08:15', minuty: '30' },
  { id: 'omnitrope-180', masa: 38, program: 'SNP', lek: 'Omnitrope 10 mg', przycisk: 'tzAdd180' },
  { id: 'genotropin-zt-90', masa: 24.7, program: 'ZT', lek: 'Genotropin 12 mg', przycisk: 'tzAdd90' },
  { id: 'ngenla24-90', masa: 33, program: 'SNP', lek: 'Ngenla 24 mg', przycisk: 'tzAdd90' },
  { id: 'ngenla60-180', masa: 40, program: 'SNP', lek: 'Ngenla 60 mg', przycisk: 'tzAdd180', minuty: '45' },
  { id: 'increlex-90', masa: 20, program: 'IGF-1', lek: 'Increlex 40 mg', przycisk: 'tzAdd90' },
  { id: 'omnitrope-ustalona', masa: 38, program: 'SNP', lek: 'Omnitrope 10 mg', przycisk: 'tzAddManual', recznaData: '2026-09-15' },
  { id: 'ngenla24-ustalona', masa: 33, program: 'SNP', lek: 'Ngenla 24 mg', przycisk: 'tzAddManual', recznaData: '2026-09-15', godzina: '12:40' },
];

function porownaj(klucz, wynik) {
  if (ZAPISZ) return;
  const wzorzec = JSON.parse(fs.readFileSync(WZORZEC, 'utf8'));
  expect(wynik, klucz).toEqual(wzorzec[klucz]);
}
function zapisz(klucz, wynik) {
  if (!ZAPISZ) return;
  const wzorzec = fs.existsSync(WZORZEC) ? JSON.parse(fs.readFileSync(WZORZEC, 'utf8')) : {};
  wzorzec[klucz] = wynik;
  fs.writeFileSync(WZORZEC, JSON.stringify(wzorzec, null, 1) + '\n');
}

test('N1: wizyta kontrolna z karty bez punktu — okno i cały wpis do Terminarza jak przed przeniesieniem notatki', async ({ page }) => {
  test.setTimeout(240_000);
  await otworzDocPro(page);
  const wynik = {};
  for (const p of Z_KARTY) {
    await ustaw(page, p);
    wynik[p.id] = await wizyta(page, p.przycisk, p);
  }
  // Kotwice niezależne od wzorca: tytuły i jednostki dla trzech klas leków.
  expect(wynik['omnitrope-90-godzina'].wpis).toMatchObject({ title: 'Leczenie rhGH', dueTime: '08:15', durationMin: 30 });
  expect(wynik['ngenla24-90'].wpis.medication).toMatchObject({ doseUnit: 'mg/kg/tydz', freq: 'tydzień' });
  expect(wynik['increlex-90'].wpis.title).toBe('Leczenie IGF-1 (mekasermina)');
  expect(wynik['increlex-90'].wpis.body).toContain('mg/kg na podanie');
  for (const w of Object.values(wynik)) expect('ghPointId' in w.wpis).toBe(false);
  zapisz('N1', wynik);
  porownaj('N1', wynik);
});

test('N2: wizyta kontrolna przy zgodnym punkcie leczenia — wpis z punktu (ghPointId, wiek, rodzaj), potem po zmianie dawki z karty', async ({ page }) => {
  test.setTimeout(180_000);
  await otworzDocPro(page);
  const wynik = {};
  for (const [klucz, p] of [['omnitrope', { masa: 38, program: 'SNP', lek: 'Omnitrope 10 mg' }],
    ['ngenla', { masa: 33, program: 'SNP', lek: 'Ngenla 24 mg' }]]) {
    await page.evaluate(() => {
      window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', [], { force: true });
      window.refreshGHTherapyMonitor();
    });
    await ustaw(page, p);
    await page.evaluate(() => window.ghActivateTab('mon'));
    await page.click('#btnGhStart');
    await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(1);
    // Identyfikator punktu jest losowy: we wzorcu zastępujemy go stałą, a powiązanie sprawdzamy wprost.
    const idPunktu = await page.evaluate(() => String(window.ghTherapyPoints[0].id));
    const zPunktu = await wizyta(page, 'tzAdd90');
    expect(zPunktu.wpis.ghPointId).toBe(idPunktu);
    zPunktu.wpis.ghPointId = 'ID-PUNKTU';
    wynik[klucz + '-z-punktu'] = zPunktu;
    const pole = '#therDailyDoseAbs';
    const dawka = await page.evaluate(() => (/^Ngenla/.test(window.ghTherapyCalc.drug)
      ? window.ghTherapyCalc.perWeekMg : window.ghTherapyCalc.perDayMg));
    await page.fill(pole, String(Math.round((dawka + (p.lek.startsWith('Ngenla') ? 2 : 0.3)) * 10) / 10));
    await page.press(pole, 'Tab');
    const zKarty = await wizyta(page, 'tzAdd180');
    expect('ghPointId' in zKarty.wpis).toBe(false);
    wynik[klucz + '-z-karty'] = zKarty;
  }
  expect(wynik['omnitrope-z-punktu'].wpis.medication.action).toBe('start');
  expect(wynik['omnitrope-z-karty'].wpis.medication.action).toBe('change');
  zapisz('N2', wynik);
  porownaj('N2', wynik);
});

// P-GH-KONTROLA-DOWIAZANIE (decyzja właściciela 2026-12-09, pytanie 13, makieta P2): ostatni punkt ma tę samą dawkę
// na kg co karta (1,1 mg/d przy 38 kg i 1,4 mg/d przy 47,6 kg — obie 0,029 mg/kg/d), ale inną masę i dawkę w mg/d.
// Okno i wpis biorą wartości z karty, bez ghPointId (dawniej: dawka i pomiar starego punktu).
test('N3: punkt z tą samą dawką na kg, ale inną masą i mg/d — okno i wpis z karty, bez dowiązania punktu', async ({ page }) => {
  test.setTimeout(180_000);
  await otworzDocPro(page);
  const punkt = { id: 'fikc-n3-stary', type: 'continue', ageYears: 12, ageMonths: 3, weight: 38, height: 149, boneAge: null,
    dose: 1.1 / 38, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
    igf1DaysSinceDose: null, doseAbs: 1.1 };
  await page.evaluate((p) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', [p], { force: true });
    window.refreshGHTherapyMonitor();
  }, punkt);
  await ustaw(page, { masa: 47.6, program: 'SNP', lek: 'Omnitrope 10 mg' });
  await page.evaluate(() => window.ghActivateTab('rec'));
  await page.fill('#therDailyDoseAbs', '1.4');
  await page.press('#therDailyDoseAbs', 'Tab');
  await expect.poll(() => page.evaluate(() => Math.round(window.ghTherapyCalc.perDayMg * 100) / 100)).toBe(1.4);
  const { okno, wpis } = await wizyta(page, 'tzAdd90');
  expect(okno).toContain('0,029 mg/kg/d · 1,40 mg/d');
  expect(okno).toContain('47,6 kg · 130,0 cm');
  expect(okno).not.toContain('38,0 kg');
  expect('ghPointId' in wpis).toBe(false);
  expect(wpis.body).toContain('Masa: 47,6 kg.');
  expect(wpis.medication).toMatchObject({ action: 'change', doseUnit: 'mg/kg/d' });
});
