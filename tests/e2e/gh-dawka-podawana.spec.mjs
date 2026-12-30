import { expect, test } from '../support/test-czas.mjs';

// P-GH-DAWKA-PODAWANA (2026-10-05). Decyzje właściciela: główną dawką w karcie „Leczenie hormonem wzrostu /
// IGF-1” i w monitorze jest dawka PODAWANA — mg/dobę (Omnitrope, Genotropin), mg/tydzień (Ngenla); pole mg/kg
// to przelicznik. Zaokrąglenie do najbliższego kroku wstrzykiwacza zostaje automatyczne. Karta pilnuje limitu
// jednego wstrzyknięcia (Genotropin GoQuick, Ngenla), podpowiada większy wstrzykiwacz, a dawkę Ngenla ponad
// limit dzieli na równe części w krokach. Ngenla bez przeliczeń na dobę i IU.
//
// ZMIERZONE przed zmianą (`audyt` 53d6a9e), te same kroki:
// - Omnitrope 10 mg, 35 kg, wpis 0,033 mg/kg/d → 1,2 mg/d; po zmianie masy na 38 kg karta liczyła od nowa
//   z mg/kg: 1,3 mg/d (dawka podawana zmieniała się sama).
// - Odtworzenie zapisanego stanu (1,1 mg/d przy 35 kg) przy masie 40 kg: 1,2 mg/d zamiast 1,1.
// - Ngenla 24 mg, 40 kg: „Pacjent: 26,4 mg/tydz 0,094 mg/kg/d = 0,66 mg/kg/tydz (1,98 IU/kg/tydz) 3,771 mg/d”,
//   notka „(≈ 0,094 mg/kg/d). (0,014–0,047 mg/kg/d)”; bez słowa o limicie 12 mg na wstrzyknięcie i o tym,
//   że dawka jest większa niż cały wstrzykiwacz.
// - Punkt Ngenla 60 mg dodany przy 43 kg: doseAbs × 7 = 28,38 mg/tydz (0,66 × 43), choć karta pokazywała
//   28,5 mg/tydz po zaokrągleniu do kroku 0,5 mg; tabela „28,380 mg/tydz = 0,660 mg/kg/tydz”. Edycja punktu
//   brała „Dawka (mg/kg/tydz)” 0,66, a zmiana masy w edycji na 45 kg zmieniała dawkę podawaną na 29,7 mg/tydz.
// - Wizyta kontrolna z karty, Ngenla 60 mg, 40 kg: okno „0,662 mg/kg/tydz · 3,79 mg/d”, a wpis do Terminarza
//   „Dawka: 0,662 mg/kg/d (3,79 mg/d).” — wartość mg/kg/tydz z etykietą mg/kg/d.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const HASLO = 'E2e#GhDawka!2026a';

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

// Karta na Start: montujemy ją jawnie i pokazujemy, żeby wpisywać dawkę jak lekarz (zdarzenia zaufane).
async function otworzKarte(page) {
  await zaloguj(page);
  await page.mouse.click(5, 5); // pierwsza interakcja ładuje leniwie moduł karty GH/IGF-1
  await page.waitForFunction(() => Boolean(window.vildaGhIgfPersistApi), null, { timeout: 15000 });
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    document.getElementById('ghIgfTherapyCard').style.display = 'block';
  });
  await page.waitForSelector('#therDailyDoseAbs', { state: 'attached', timeout: 15000 });
}

// Dane pacjenta i wybór programu/preparatu — jak z formularza (zdarzenia input/change).
function ustaw(page, { masa, program, lek }) {
  return page.evaluate((p) => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', '9'); set('ageMonths', '0'); set('sex', 'M'); set('height', '130'); set('weight', String(p.masa));
    if (typeof window.update === 'function') window.update();
    if (p.program) set('therProg', p.program);
    if (p.lek) set('therDrug', p.lek);
  }, { masa, program, lek });
}

function zmienMase(page, masa) {
  return page.evaluate((m) => {
    const e = document.getElementById('weight');
    e.value = String(m);
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, masa);
}

// Lekarz wpisuje wartość i wychodzi z pola (Tab) — tak jak w karcie.
async function wpisz(page, sel, wartosc) {
  await page.fill(sel, wartosc);
  await page.press(sel, 'Tab');
}

const stan = (page) => page.evaluate(() => {
  const t = (id) => {
    const e = document.getElementById(id);
    return e ? e.textContent.replace(/\s+/g, ' ').trim() : null;
  };
  const widac = (id) => {
    const e = document.getElementById(id);
    return Boolean(e && !e.hidden && e.style.display !== 'none' && e.textContent.trim());
  };
  const c = window.ghTherapyCalc || {};
  return {
    lek: document.getElementById('therDrug').value,
    podawana: document.getElementById('therDailyDoseAbs').value,
    naKg: document.getElementById('therDailyDose').value,
    etykieta: t('therDoseAbsLabelText'),
    etykietaKg: t('therDoseLabelText'),
    krok: t('therDoseStepNote'),
    zaokraglenie: widac('therDoseRoundNote') ? t('therDoseRoundNote') : '',
    // Komunikat wstrzykiwacza: tytuł | treść (przyciski osobno).
    wstrzykiwacz: widac('therPenNote')
      ? ['strong', 'span'].map((sel) => document.querySelector(`#therPenNote [role="status"] > ${sel}`))
        .map((x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '')).join(' | ')
      : '',
    przyciski: Array.from(document.querySelectorAll('#therPenNote button')).map((b) => b.textContent.trim()),
    ostrzezenie: widac('therWarning') ? t('therWarning') : '',
    notka: t('therDoseNote'),
    pacjent: t('therSummary'),
    mgNaDobe: c.perDayMg,
    mgNaTydzien: c.perWeekMg,
  };
});

const blisko = (x, y) => Math.abs(x - y) < 1e-9;

test('A: Omnitrope 10 mg, 35 kg — wpis 0,033 mg/kg/d daje 1,2 mg/d; zmiana masy nie zmienia dawki podawanej', async ({ page }) => {
  test.setTimeout(120_000);
  await otworzKarte(page);
  await ustaw(page, { masa: 35, program: 'SNP', lek: 'Omnitrope 10 mg' });
  let s = await stan(page);
  // Domyślna dawka programu 0,025 mg/kg/d × 35 kg = 0,875 → krok 0,1 mg.
  expect(s.etykieta).toBe('Dawka podawana (mg/dobę)');
  expect(s.etykietaKg).toBe('Dawka na kg (mg/kg/dobę)');
  expect(s.podawana).toBe('0.9');
  expect(s.krok).toBe('Krok 0,1 mg (Omnitrope 10 mg)');

  await wpisz(page, '#therDailyDose', '0.033');
  s = await stan(page);
  expect(s.podawana).toBe('1.2');
  expect(blisko(s.mgNaDobe, 1.2)).toBe(true);
  expect(s.zaokraglenie).toBe('Wpisano 0,033 mg/kg/d × 35 kg = 1,155 mg/d. Zaokrąglono do najbliższego kroku 0,1 mg: '
    + '1,2 mg/d (0,034 mg/kg/d).');

  await zmienMase(page, 38);
  s = await stan(page);
  expect(blisko(s.mgNaDobe, 1.2)).toBe(true);
  expect(s.podawana).toBe('1.2');
  expect(s.naKg).toBe('0.032');
  expect(s.zaokraglenie).toBe('');
  expect(s.pacjent).toContain('Pacjent: 1,2 mg/d');

  // Wpis wprost w mg/dobę spoza kroku: zaokrąglenie do najbliższego kroku z wyjaśnieniem.
  await wpisz(page, '#therDailyDoseAbs', '1.13');
  s = await stan(page);
  expect(s.podawana).toBe('1.1');
  expect(s.zaokraglenie).toBe('Wpisano 1,13 mg/d. Zaokrąglono do najbliższego kroku 0,1 mg: 1,1 mg/d (0,029 mg/kg/d).');
});

test('B: Ngenla 24 mg, 40 kg — limit 12 mg na wstrzyknięcie, podpowiedź 60 mg; zmiana zachowuje dawkę i zaokrągla do 0,5 mg', async ({ page }) => {
  test.setTimeout(120_000);
  await otworzKarte(page);
  await ustaw(page, { masa: 40, program: 'SNP', lek: 'Ngenla 24 mg' });
  let s = await stan(page);
  expect(s.etykieta).toBe('Dawka podawana (mg/tydzień)');
  expect(s.etykietaKg).toBe('Dawka na kg (mg/kg/tydzień)');
  expect(s.podawana).toBe('26.4');
  expect(s.krok).toBe('Krok 0,2 mg; jedno wstrzyknięcie 0,2–12 mg');
  expect(s.wstrzykiwacz).toBe('Ta dawka nie zmieści się w jednym wstrzyknięciu | 26,4 mg to więcej niż 12 mg — tyle najwięcej '
    + 'podaje jedno wstrzyknięcie wstrzykiwacza Ngenla 24 mg — i więcej niż cały wstrzykiwacz (24 mg). Ta dawka wymaga '
    + '3 wstrzyknięć po 8,8 mg. Ngenla 60 mg podaje 0,5–30 mg w jednym wstrzyknięciu, krok 0,5 mg (ChPL Ngenla, pkt 4.2).');
  expect(s.przyciski).toEqual(['Zmień na Ngenla 60 mg', 'Zostaw 24 mg']);
  // Ngenla bez przeliczeń na dobę i IU — w ramce „Pacjent” i w notce programu.
  expect(s.pacjent).toBe('Pacjent: 26,4 mg/tydz 0,66 mg/kg/tydz 3 wstrzyknięcia po 8,8 mg');
  expect(s.notka).toBe('Somatrogon (Ngenla): zalecana dawka 0,66 mg/kg/tydz.');
  expect(s.ostrzezenie).toBe('');

  // Lekarz potwierdza dawkę 26,4 mg/tydz, potem przechodzi na wstrzykiwacz 60 mg przyciskiem.
  await wpisz(page, '#therDailyDoseAbs', '26.4');
  await page.click('#therPenNote button:has-text("Zmień na Ngenla 60 mg")');
  s = await stan(page);
  expect(s.lek).toBe('Ngenla 60 mg');
  expect(s.podawana).toBe('26.5');
  expect(blisko(s.mgNaTydzien, 26.5)).toBe(true);
  expect(s.zaokraglenie).toBe('Zmieniono preparat. Dawkę 26,4 mg/tydz zaokrąglono do najbliższego kroku 0,5 mg: '
    + '26,5 mg/tydz (0,662 mg/kg/tydz).');
  expect(s.wstrzykiwacz).toBe('');
  expect(s.pacjent).toBe('Pacjent: 26,5 mg/tydz 0,662 mg/kg/tydz 1 wstrzyknięcie');
  // 26,5 mg to dawka 0,66 mg/kg/tydz po zaokrągleniu do kroku 0,5 mg — bez ostrzeżenia o dawce zalecanej.
  expect(s.ostrzezenie).toBe('');
});

// ---- Monitor (DocPro): nowy punkt z karty, edycja, punkt wsteczny, stary punkt Ngenla ----

// ---- P-GH-INCRELEX-PODANIE: Increlex — dawka na podanie 2× na dobę, start 0,04 mg/kg, krok 0,1 mg, nie więcej niż 0,12 mg/kg ----
//
// ZMIERZONE przed zmianą (`audyt` cff739c), te same kroki:
// - Increlex, 20 kg, dawka domyślna: „Pacjent: 2 × 2,4 mg na dobę … 0,24 mg/kg/d · 0,12 mg/kg/dawkę 4,8 mg/d” — domyślną
//   była dawka największa (0,12 mg/kg na podanie), nie początkowa 0,04 mg/kg (ChPL Increlex, pkt 4.2).
// - 13 kg, 0,24 mg/kg/d: „2 × 1,6 mg” (1,56 mg zaokrąglone w górę do 1,6 mg = 0,123 mg/kg na podanie), bez komunikatu.
// - Punkt z karty: tabela „4,800 mg/d / 0,240 mg/kg/d”; edycja i punkt wsteczny pytały o „Dawka podawana (mg/dobę)”;
//   procent dawki w Karcie pacjenta liczony do 0,12 mg/kg/d, więc dawka największa (0,24 mg/kg/d) wychodziła 200%.

const twin = (page) => page.inputValue('#therDoseKgPod');
// Pole pokazane w karcie kalkulatora: ani ono, ani żaden jego przodek do #ghIgfTherapyCard nie jest ukryty (atrybut hidden
// albo display: none). Nie zależy od tego, czy cała strona analizy wizyty jest teraz widoczna — na Starcie bez otwartej
// wizyty jest ukryta (visibility: hidden), więc page.isVisible dawało false dla każdego pola karty.
const wKarcie = (page, sel) => page.evaluate((s) => {
  const karta = document.getElementById('ghIgfTherapyCard');
  let e = document.querySelector(s);
  for (; e && e !== karta; e = e.parentElement) if (e.hidden || getComputedStyle(e).display === 'none') return false;
  return !!e;
}, sel);

test('I: Increlex, 20 kg — dawka początkowa 0,04 mg/kg na podanie = 2 × 0,8 mg; przy 13 kg 0,12 mg/kg zaokrąglone w dół do 1,5 mg', async ({ page }) => {
  test.setTimeout(120_000);
  await otworzKarte(page);
  await ustaw(page, { masa: 20, program: 'IGF-1', lek: 'Increlex 40 mg' });
  let s = await stan(page);
  expect(s.etykieta).toBe('Dawka na podanie, 2× na dobę (mg)');
  expect(s.podawana).toBe('0.8');
  expect(await twin(page)).toBe('0.040');
  expect(await wKarcie(page, '#therDoseKgPod')).toBe(true);
  expect(await wKarcie(page, '#therDailyDose')).toBe(false);
  expect(s.krok).toBe('Krok 0,1 mg = 1 j. strzykawki U-100');
  expect(s.pacjent).toContain('Pacjent: 2 × 0,8 mg na dobę');
  expect(s.pacjent).toContain('8 j. insulinówki U-100 na podanie');
  expect(s.pacjent).toContain('0,04 mg/kg na podanie · 0,08 mg/kg/d');
  expect(s.notka).toBe('IGF‑1 (mekasermina): dawka początkowa 0,04 mg/kg na podanie, 2× na dobę; zwiększanie co 0,04 mg/kg '
    + 'do 0,12 mg/kg na podanie — nie więcej (ChPL Increlex, pkt 4.2). (0,04–0,12 mg/kg na podanie)');
  expect(blisko(s.mgNaDobe, 1.6)).toBe(true);
  expect(s.ostrzezenie).toBe('');

  // 13 kg: 0,04 × 13 = 0,52 → krok 0,1 mg = 0,5 mg (0,038 mg/kg) — dawka początkowa po zaokrągleniu, bez „poza zakresem”.
  await zmienMase(page, 13);
  s = await stan(page);
  expect(s.podawana).toBe('0.5');
  expect(s.ostrzezenie).toBe('');

  // Lekarz wpisuje 0,12 mg/kg na podanie: 1,56 mg → krok 1,6 mg to 0,123 mg/kg, więc w dół do 1,5 mg.
  await wpisz(page, '#therDoseKgPod', '0.12');
  s = await stan(page);
  expect(s.podawana).toBe('1.5');
  expect(blisko(s.mgNaDobe, 3)).toBe(true);
  expect(s.wstrzykiwacz).toBe('Zaokrąglono w dół | Wpisano 0,12 mg/kg na podanie × 13 kg = 1,56 mg. Najbliższy krok to '
    + '1,6 mg, czyli 0,123 mg/kg na podanie — więcej niż największa dawka 0,12 mg/kg na podanie (ChPL Increlex, pkt 4.2). '
    + 'Dawka na podanie: 1,5 mg (0,115 mg/kg na podanie).');
  expect(s.zaokraglenie).toBe('');
  expect(s.pacjent).toContain('Pacjent: 2 × 1,5 mg na dobę');
  expect(s.ostrzezenie).toBe('');

  // Wpis wprost 1,6 mg na podanie: ten sam limit, w dół do 1,5 mg z komunikatem.
  await wpisz(page, '#therDailyDoseAbs', '1.6');
  s = await stan(page);
  expect(s.podawana).toBe('1.5');
  expect(s.wstrzykiwacz).toBe('Zaokrąglono w dół | Wpisano 1,6 mg, czyli 0,123 mg/kg na podanie — więcej niż największa '
    + 'dawka 0,12 mg/kg na podanie (ChPL Increlex, pkt 4.2). Dawka na podanie: 1,5 mg (0,115 mg/kg na podanie).');

  // Wpis spoza kroku poniżej limitu: zwykłe zaokrąglenie do najbliższego kroku.
  await wpisz(page, '#therDailyDoseAbs', '0.83');
  s = await stan(page);
  expect(s.podawana).toBe('0.8');
  expect(s.wstrzykiwacz).toBe('');
  expect(s.zaokraglenie).toBe('Wpisano 0,83 mg na podanie. Zaokrąglono do najbliższego kroku 0,1 mg: 0,8 mg na podanie '
    + '(0,062 mg/kg na podanie).');

  // Powrót do GH: pole mg/kg/dobę wraca, pole „na podanie” znika.
  await ustaw(page, { masa: 20, program: 'SNP', lek: 'Omnitrope 10 mg' });
  expect(await wKarcie(page, '#therDailyDose')).toBe(true);
  expect(await wKarcie(page, '#therDoseKgPod')).toBe(false);
  expect((await stan(page)).etykieta).toBe('Dawka podawana (mg/dobę)');
});

