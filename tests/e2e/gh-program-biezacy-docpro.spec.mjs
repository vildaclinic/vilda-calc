import { expect, test } from '../support/test-czas.mjs';
import { acceptPatientInForm } from '../support/accepted-patient-load.mjs';
import { zaloguj } from '../support/gh-wznowienie.mjs';
import { G1, G_DO_I, INC_PACJENT, I_DO_G } from '../support/karta-leczenie.mjs';

// P-GH-PROGRAM-BIEZACY (decyzja właściciela 2026-11-23: „popraw program w formularzu monitora DocPro”;
// docs/clinical/ALGORITHMS.md) — komputer. PRAWDZIWE DocPro: pole „Program terapeutyczny” (#therProg, zablokowane przy
// punktach) i wiersz „Program terapeutyczny: …” nad tabelą biorą program bieżący kursu (jak Karta pacjenta), nie program
// Włączenia; lista preparatów, podpowiedź dawki, nowy punkt z karty, formularz wsteczny i wizyta kontrolna w Terminarzu
// idą za polem. Dotąd (audyt e163b85a) po Włączeniu Increlex (IGF-1) i Kontynuacjach Genotropin (SNP) — IGF-1.
// Listę punktów zasiewamy w pamięci modułu, jak inne testy GH. Dane wyłącznie FIKCYJNE; własne konto sejfu.
// P-GH-PROGRAM-EDYCJA (decyzja właściciela 2026-11-23: „popraw edycję punktu (pytanie 17)”): przy edycji punktu pole
// i program zapisany edycją = program edytowanego punktu (bez programu — program bieżący kursu z chwili punktu), nie
// program Włączenia — GPB-9, GPB-10 i zmienione GPB-7. Dotąd (audyt 77cb60dc) edycja Kontynuacji Genotropin po I→G
// zapisywała IGF-1. Po przeglądzie (2026-11-23) — GPB-11: punkt bez programu bierze rodzaj z preparatu wybranego
// w formularzu edycji, a formularz wsteczny otwarty w trakcie edycji — program i lek bieżący kursu.
test.use({ serviceWorkers: 'block' });

const LEKI_RHGH = ['Omnitrope 5 mg', 'Omnitrope 10 mg', 'Genotropin 5,3 mg', 'Genotropin 12 mg', 'Ngenla 24 mg', 'Ngenla 60 mg'];
const SNP = 'SNP (Somatotropinowa niedoczynność przysadki)';

// Pomiar bieżącej wizyty jak lekarz (zdarzenia input/change), bez dotykania karty GH.
const wizyta = (page, lata, mies, masa, wzrost) => page.evaluate(({ l, m, w, h }) => {
  const set = (id, v) => {
    const e = document.getElementById(id);
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  };
  set('age', String(l)); set('ageMonths', String(m)); set('sex', 'M'); set('height', String(h)); set('weight', String(w));
  if (typeof window.update === 'function') window.update();
  document.getElementById('name').value = 'Fikcyjny Program';
}, { l: lata, m: mies, w: masa, h: wzrost });

// DocPro z kartą GH/IGF-1 na wierzchu strony; `program`, `lek` i `data` (ręczna data kontroli, jak z kalendarza karty) —
// stan karty przed wczytaniem punktów (np. stan zapisany przy dawnym polu IGF-1), potem lista punktów w pamięci modułu
// i zakładka „Monitorowanie”.
async function docPro(page, punkty, { program = null, lek = null, data = null, wiek = [8, 6, 22.5, 116] } = {}) {
  await zaloguj(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi)
    && Boolean(window.VildaGhDawka) && Boolean(window.VildaTrajectoryAnalysis) && Boolean(window.VildaGhPunkty), null, { timeout: 60000 });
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
  await wizyta(page, ...wiek);
  await page.evaluate(({ lista, prog, lekKarty, dataKontroli }) => {
    const zmien = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    if (prog) zmien('therProg', prog);
    if (lekKarty) zmien('therDrug', lekKarty);
    if (dataKontroli) {
      const d = document.getElementById('manualControlDate');
      d.style.color = '#000';
      zmien('manualControlDate', dataKontroli);
    }
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', lista, { force: true });
    window.refreshGHTherapyMonitor();
    window.ghActivateTab('mon');
  }, { lista: punkty, prog: program, lekKarty: lek, dataKontroli: data });
  await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(punkty.length);
}

const karta = (page) => page.evaluate(() => ({
  program: document.getElementById('therProg').value,
  zablokowane: document.getElementById('therProg').disabled,
  wiersz: (document.querySelector('#ghTherapyTbody tr.gh-program-row') || { textContent: null }).textContent,
  leki: [...document.getElementById('therDrug').options].map((o) => o.value),
  lek: document.getElementById('therDrug').value,
}));
// Pola dawki i ręcznej daty kontroli karty (wynik kalkulatora z ręcznej daty: #therManual).
const dawkaIData = (page) => page.evaluate(() => ({
  dawka: document.getElementById('therDailyDose').value,
  data: document.getElementById('manualControlDate').value,
  wydanie: (document.getElementById('therManual') || { textContent: '' }).textContent.trim() !== '',
}));
const DATA = '2027-02-15';
const ostatni = (page) => page.evaluate(() => {
  const p = window.ghTherapyPoints[window.ghTherapyPoints.length - 1];
  return { type: p.type, ageYears: p.ageYears, ageMonths: p.ageMonths, drug: p.drug, program: p.program };
});

// 5a (E5 3–4): GH w DocPro tylko do odczytu — Włączenie, Kontynuacja, Wsteczny punkt, Edytuj i Usuń w monitorze oraz
// „Dodaj wizytę kontrolną do Terminarza” w karcie GH nic nie zmieniają. Testy, które dodają, poprawiają albo usuwają
// punkt w monitorze DocPro albo dodają z karty wizytę kontrolną (GPB-1–3, GPB-6–7, GPB-9–11), działają w trybie edycji
// DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs). GPB-4, GPB-5 i GPB-8 tylko czytają pole
// i wiersz programu, więc zostają w trybie produkcyjnym.
test.describe('GPB-1–3 w trybie edycji DocPro: Kontynuacja z karty, formularz wsteczny, wizyta w Terminarzu, edycja punktu', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('GPB-1 I→G: „Program terapeutyczny” SNP (zablokowane), wiersz „Program terapeutyczny: SNP”, lista SNP z Genotropin 12 mg; Kontynuacja z karty, formularz wsteczny i wizyta w Terminarzu — SNP', async ({ page }) => {
    test.setTimeout(150_000);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    // Karta przed wczytaniem: program IGF-1 (lista: Increlex 40 mg) z ręczną datą kontroli — jak stan karty zapisany przy
    // dawnym polu. Przeliczenie listy: dawka zalecana programu SNP 0,025 mg/kg/d na kroku wstrzykiwacza Genotropin 12 mg
    // (0,6 mg/d przy 22,5 kg = 0,027 mg/kg/d; dotąd 0,08 mg/kg/d Increlexu), ręczna data kontroli zostaje.
    await docPro(page, I_DO_G.ghTherapyPoints, { program: 'IGF-1', data: DATA });
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    await expect(page.locator('#therDoseNote')).toContainText('zalecana dawka dla programu SNP');
    expect(await dawkaIData(page)).toEqual({ dawka: '0.027', data: DATA, wydanie: true });

    // Kontynuacja z karty terapii (bieżąca wizyta 8 l. 6 mies.) — program SNP, Genotropin 12 mg.
    await page.click('#btnGhContinue');
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.length)).toBe(4);
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    expect(await ostatni(page)).toEqual({ type: 'continue', ageYears: 8, ageMonths: 6, drug: 'Genotropin 12 mg', program: 'SNP' });
    expect((await karta(page)).program).toBe('SNP');

    // Formularz wsteczny kopiuje pole: SNP i preparat karty.
    await page.click('#btnGhRetro');
    await expect(page.locator('#ghTherapyRetroContainer')).toBeVisible();
    await expect(page.locator('#ghRetroProg')).toHaveValue('SNP');
    await expect(page.locator('#ghRetroDrug')).toHaveValue('Genotropin 12 mg');
    await page.evaluate(() => window.ghCancelRetroForm());

    // Wizyta kontrolna w Terminarzu z karty (zapis przechwycony w stronie, bez sejfu).
    await page.evaluate(() => {
      window._vildaCurrentPatientId = 'pacjent-e2e-program';
      window.__wpis = null;
      window.VildaVault.savePatientNote = (p) => { window.__wpis = p; return Promise.resolve(); };
      window.ghActivateTab('rec');
    });
    await page.click('#tzAdd90');
    await expect(page.locator('#tzGhVisitOverlay')).toContainText(`program ${SNP}`);
    await page.click('#tzGhConfirm');
    await page.waitForFunction(() => Boolean(window.__wpis));
    const wpis = await page.evaluate(() => window.__wpis);
    expect(wpis.title).toBe('Leczenie rhGH');
    expect(wpis.body).toContain(`Program: ${SNP}.`);
    expect(wpis.body).toContain('Preparat: Genotropin 12 mg.');
    expect(bledy).toEqual([]);
  });

  test('GPB-2 G→I: „Program terapeutyczny” IGF-1, lista Increlex 40 mg, podpowiedź dawki IGF-1; Kontynuacja z karty — IGF-1 + Increlex; cały kurs IGF-1 — lista Increlex', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, G_DO_I.ghTherapyPoints, { wiek: [8, 0, 20.5, 118] });
    expect(await karta(page)).toEqual({ program: 'IGF-1', zablokowane: true, wiersz: 'Program terapeutyczny: IGF-1', leki: ['Increlex 40 mg'], lek: 'Increlex 40 mg' });
    await expect(page.locator('#therDoseNote')).toContainText('IGF‑1 (mekasermina)');
    // Dawka zalecana karty dla IGF-1 (dotąd 0,027 mg/kg/d Omnitrope 10 mg przy liście rhGH).
    expect((await dawkaIData(page)).dawka).toBe('0.08');
    await page.click('#btnGhContinue');
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.length)).toBe(3);
    expect(await ostatni(page)).toEqual({ type: 'continue', ageYears: 8, ageMonths: 0, drug: 'Increlex 40 mg', program: 'IGF-1' });

    // Cały kurs Increlex (IGF-1) po wczytaniu przy karcie z listą rhGH: lista idzie za polem.
    await page.evaluate((lista) => {
      window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', lista, { force: true });
      window.refreshGHTherapyMonitor();
    }, INC_PACJENT.ghTherapyPoints);
    await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(2);
    expect(await karta(page)).toEqual({ program: 'IGF-1', zablokowane: true, wiersz: 'Program terapeutyczny: IGF-1', leki: ['Increlex 40 mg'], lek: 'Increlex 40 mg' });
  });

  test('GPB-3 I→G, edycja Włączenia Increlex: pole IGF-1 podczas edycji, po zapisie edycji — SNP; Włączenie dalej IGF-1', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, I_DO_G.ghTherapyPoints, { program: 'IGF-1' });
    await page.click('.edit-gh-pt-btn[data-id="ig-s"]');
    await page.evaluate(() => {
      const o = document.getElementById('ghEditOverlay');
      const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
      if (b) b.click();
    });
    await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
    await expect(page.locator('#therProg')).toHaveValue('IGF-1');
    await expect(page.locator('#therProg')).toBeDisabled();
    await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: SNP');
    // Preparaty programu w formularzu edycji (lista monitora) = lista karty dla tego programu (gh_igf_therapy.js).
    const lekiEdycji = () => page.evaluate(() => [...document.getElementById('ghEditDrug').options].map((o) => o.value));
    expect(await lekiEdycji()).toEqual(['Increlex 40 mg']);
    await page.click('#btnGhStart'); // zapis edycji bez zmian
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    expect(await page.evaluate(() => window.ghTherapyPoints.find((p) => p.id === 'ig-s'))).toMatchObject({ type: 'start', drug: 'Increlex 40 mg', program: 'IGF-1' });
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    await page.click('.edit-gh-pt-btn[data-id="ig-c2"]');
    await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
    expect(await lekiEdycji()).toEqual(LEKI_RHGH);
  });
});

test('GPB-4 bez zmian: cały kurs SNP, cały kurs IGF-1 i wznowienie (kurs 1 Increlex, kurs 2 Genotropin) — pole i wiersz jak dotąd', async ({ page }) => {
  test.setTimeout(150_000);
  await docPro(page, G1.ghTherapyPoints, { wiek: [10, 6, 30.5, 134] });
  const odczyt = async () => { const k = await karta(page); return [k.program, k.zablokowane, k.wiersz]; };
  expect(await odczyt()).toEqual(['SNP', true, 'Program terapeutyczny: SNP']);
  const wczytaj = (lista) => page.evaluate((l) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', l, { force: true });
    window.refreshGHTherapyMonitor();
  }, lista);
  await wczytaj(INC_PACJENT.ghTherapyPoints);
  await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(2);
  expect(await odczyt()).toEqual(['IGF-1', true, 'Program terapeutyczny: IGF-1']);
  const P = (id, type, lata, drug, program) => ({
    id, type, ageYears: lata, ageMonths: 0, weight: 18 + 2 * (lata - 7), height: 110 + 5 * (lata - 7), dose: drug.startsWith('Increlex') ? 0.08 : 0.033,
    doseAbs: (drug.startsWith('Increlex') ? 0.08 : 0.033) * (18 + 2 * (lata - 7)), doseUnit: 'mg/kg/d', drug, program, igf1: null,
  });
  await wczytaj([P('r-w1', 'start', 7, 'Increlex 40 mg', 'IGF-1'), P('r-z1', 'end', 8, 'Increlex 40 mg', 'IGF-1'),
    P('r-w2', 'start', 9, 'Genotropin 12 mg', 'SNP'), P('r-k2', 'continue', 10, 'Genotropin 12 mg', 'SNP')]);
  await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(4);
  await expect(page.locator('#ghTherapyTbody tr.gh-kurs-row')).toHaveText(['Kurs 2 — wznowienie w wieku 9 l. 0 mies.']);
  expect(await odczyt()).toEqual(['SNP', true, 'Program terapeutyczny: SNP']);
});

test('GPB-5 I→G z sejfu: wczytanie pacjenta na DocPro, karta i „Monitorowanie” — SNP; po odświeżeniu strony (F5) dalej SNP z listą SNP', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const pid = await page.evaluate(async (r) => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, I_DO_G);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi)
    && typeof window.applyLoadedData === 'function', null, { timeout: 60000 });
  await acceptPatientInForm(page, pid);
  await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(3);
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    document.getElementById('ghIgfTherapyCard').style.display = 'block';
    window.ghActivateTab('mon');
  });
  await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: SNP');
  const pole = () => page.evaluate(() => ({
    program: document.getElementById('therProg').value, zablokowane: document.getElementById('therProg').disabled,
    lekNaLiscie: [...document.getElementById('therDrug').options].some((o) => o.value === 'Genotropin 12 mg'),
  }));
  expect(await pole()).toEqual({ program: 'SNP', zablokowane: true, lekNaLiscie: true });
  await page.waitForTimeout(800); // zapis stanu DocPro (z opóźnieniem po zmianie)
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 60000 });
  await page.waitForTimeout(2500); // odtworzenie stanu DocPro
  await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(3);
  expect(await pole()).toEqual({ program: 'SNP', zablokowane: true, lekNaLiscie: true });
  await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: SNP');
});

// S1–S2 (przegląd 2026-11-23): bieżący preparat rhGH (Genotropin), a program pola IGF-1 — zapis Genotropinu z programem
// IGF-1 (S1) albo edycja ostatniej Kontynuacji zapisana bez zmian (S2, program z Włączenia przy edycji — pytanie 17;
// od P-GH-PROGRAM-EDYCJA edycja tego stanu już nie tworzy — GPB-7 zmieniony).
// Program pola przeczy rodzajowi preparatu: karta zostaje przy Genotropinie, bez przeliczania listy — jak dotąd.
const PK = (id, type, lata, mies, drug, program) => ({
  id, type, ageYears: lata, ageMonths: mies, weight: 18 + 2 * (lata - 7), height: 110 + 5 * (lata - 7),
  dose: drug.startsWith('Increlex') ? 0.08 : 0.033, doseAbs: (drug.startsWith('Increlex') ? 0.08 : 0.033) * (18 + 2 * (lata - 7)),
  doseUnit: 'mg/kg/d', drug, program, igf1: null,
});
const S1 = [PK('s1-w', 'start', 7, 0, 'Increlex 40 mg', 'IGF-1'), PK('s1-k1', 'continue', 7, 6, 'Genotropin 12 mg', 'IGF-1'),
  PK('s1-k2', 'continue', 8, 0, 'Genotropin 12 mg', 'IGF-1')];

// 5a (E5 3–4): Kontynuacja z karty i edycja punktu w monitorze — tryb edycji DocPro (opis nad GPB-1–3).
test.describe('GPB-6–7 w trybie edycji DocPro: Kontynuacja z karty i edycja punktu', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('GPB-6 S1 Genotropin z programem IGF-1, karta na Genotropin 12 mg: pole IGF-1, karta (preparat, lista, dawka, data kontroli) bez zmian; Kontynuacja z karty — Genotropin', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, S1, { program: 'SNP', lek: 'Genotropin 12 mg', data: DATA });
    expect(await karta(page)).toEqual({ program: 'IGF-1', zablokowane: true, wiersz: 'Program terapeutyczny: IGF-1', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    const przed = await dawkaIData(page);
    expect(przed.data).toBe(DATA);
    await page.evaluate(() => window.refreshGHTherapyMonitor());
    expect(await dawkaIData(page)).toEqual(przed);
    await page.click('#btnGhContinue');
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.length)).toBe(4);
    expect(await ostatni(page)).toEqual({ type: 'continue', ageYears: 8, ageMonths: 6, drug: 'Genotropin 12 mg', program: 'IGF-1' });
    expect((await karta(page)).lek).toBe('Genotropin 12 mg');
  });

  // GPB-7 — zmienione oczekiwanie od P-GH-PROGRAM-EDYCJA (pytanie 17): edycja zapisuje program punktu (SNP), więc nie tworzy
  // już stanu „Genotropin z programem IGF-1”; pole wraca do SNP, Kontynuacja z karty — SNP (dotąd IGF-1 w punkcie, polu
  // i w następnej Kontynuacji). Karta i data kontroli bez zmian — jak dotąd.
  test('GPB-7 S2 I→G, karta na Genotropin 12 mg: edycja ostatniej Kontynuacji zapisana bez zmian — od P-GH-PROGRAM-EDYCJA program SNP (dotąd IGF-1); karta i data kontroli bez zmian; Kontynuacja z karty — Genotropin, SNP', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, I_DO_G.ghTherapyPoints, { program: 'SNP', lek: 'Genotropin 12 mg', data: DATA });
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    const przed = await dawkaIData(page);
    await page.click('.edit-gh-pt-btn[data-id="ig-c2"]');
    await page.evaluate(() => {
      const o = document.getElementById('ghEditOverlay');
      const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
      if (b) b.click();
    });
    await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
    await expect(page.locator('#therProg')).toHaveValue('SNP');
    await page.click('#btnGhContinue'); // zapis edycji bez zmian
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    expect(await page.evaluate(() => window.ghTherapyPoints.find((p) => p.id === 'ig-c2'))).toMatchObject({ drug: 'Genotropin 12 mg', program: 'SNP' });
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    expect((await dawkaIData(page)).data).toBe(przed.data);
    await page.click('#btnGhContinue');
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.length)).toBe(4);
    expect(await ostatni(page)).toEqual({ type: 'continue', ageYears: 8, ageMonths: 6, drug: 'Genotropin 12 mg', program: 'SNP' });
  });
});

test('GPB-8 G→I z sejfu: wczytanie przy karcie z listą rhGH — IGF-1, Increlex 40 mg, 0,08 mg/kg/d; stan zapisu pacjenta „zapisano” (zdarzenia karty nie są zmianą danych pacjenta)', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const pid = await page.evaluate(async (r) => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, G_DO_I);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi)
    && typeof window.applyLoadedData === 'function', null, { timeout: 60000 });
  await acceptPatientInForm(page, pid);
  await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(2);
  await page.waitForTimeout(1500);
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    document.getElementById('ghIgfTherapyCard').style.display = 'block';
    window.ghActivateTab('mon');
  });
  await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: IGF-1');
  expect(await karta(page)).toEqual({ program: 'IGF-1', zablokowane: true, wiersz: 'Program terapeutyczny: IGF-1', leki: ['Increlex 40 mg'], lek: 'Increlex 40 mg' });
  expect((await dawkaIData(page)).dawka).toBe('0.08');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
});

// Zdarzenie „load” nie znaczy, że nowy dokument wznowił już zalogowaną sesję. Do tego czasu sejf odmawia
// odczytu („Zaloguj się, by pobrać pacjenta.”), więc test czeka przed pierwszym `getPatient`.
const czekajNaKonto = (page) => page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked()
  && window.VildaDataImportExport?.getSaveReadiness().ready);

test('DocPro: samo zdarzenie o wczytaniu pacjenta nie potwierdza zapisu jego kopii', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const pid = await page.evaluate(async r => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, G_DO_I);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await czekajNaKonto(page);
  await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  const przed = await page.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    const snapshot = patient.snapshots[0];
    // Symulacja starego nadawcy, który nie przekazuje potwierdzenia z operacji wczytania.
    window.applyLoadedData(structuredClone(snapshot.payload));
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
      detail: { patientId: id, savedAtISO: snapshot.savedAtISO, snapshotCount: patient.snapshotCount, source: 'pick' },
    }));
    return patient.snapshots;
  }, pid);
  await expect.poll(() => page.evaluate(() => ({
    punkty: window.ghTherapyPoints?.length,
    niepotwierdzony: window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(),
    stan: window.VildaSaveStatusIndicator.getState(),
  }))).toEqual({ punkty: 2, niepotwierdzony: true, stan: 'dirty' });
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, pid)).toEqual(przed);
});

test('DocPro: odrzuca inną osobę w wizycie i spóźniony odczyt A po zmianie osoby lub konta', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const ids = await page.evaluate(async records => {
    const result = [];
    for (const record of records) result.push((await window.VildaVault.savePatient(record, { dedup: false })).patientId);
    return result;
  }, [I_DO_G, G_DO_I]);
  const [a, b] = ids;
  expect(a).not.toBe(b);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await czekajNaKonto(page);
  const historia = () => page.evaluate(ids => Promise.all(ids.map(async id => (await window.VildaVault.getPatient(id)).snapshots)), ids);
  const przed = await historia();
  await acceptPatientInForm(page, a);

  // Odczyt rozpoczęty dla A. Zachowujemy w tym dokumencie rzeczywiste uprawnienie
  // do dokończenia wczytania, z danymi z sejfu, bez ich stosowania w formularzu.
  const rozpocznij = () => page.evaluateHandle(async id => {
    const api = window.VildaDataImportExport;
    const token = api.captureAcceptedPatientLoad({ patientId: id });
    const data = (await window.VildaVault.getPatient(id)).snapshots[0].payload;
    if (!api.isAcceptedPatientLoadCurrent(token)) throw new Error('Nie rozpoczęto wczytywania A');
    return other => {
      const payload = other ? { ...data, visit: { ...data.visit, patientId: other } } : data;
      const calls = [];
      const ok = api.runAcceptedPatientLoad(token, payload, {
        apply: () => calls.push('apply'), publish: () => calls.push('publish'),
      });
      return { ok, calls };
    };
  }, a);
  const odrzucony = { ok: false, calls: [] };
  const bledny = await rozpocznij();
  expect(await bledny.evaluate((finish, id) => finish(id), b)).toEqual(odrzucony);

  const opozniony = await rozpocznij();
  await acceptPatientInForm(page, b);
  expect(await opozniony.evaluate(finish => finish())).toEqual(odrzucony);
  await expect(page.locator('#firstName')).toHaveValue('Gerwazy');
  expect(await page.evaluate(() => window.ghTherapyPoints.map(point => point.id))).toEqual(['gi-s', 'gi-c']);
  await acceptPatientInForm(page, a);
  expect(await opozniony.evaluate(finish => finish())).toEqual(odrzucony);
  await expect(page.locator('#firstName')).toHaveValue('Ignacy');
  expect(await page.evaluate(() => window.ghTherapyPoints.map(point => point.id))).toEqual(['ig-s', 'ig-c1', 'ig-c2']);
  expect(await historia()).toEqual(przed);

  const poprzednieKonto = await rozpocznij();
  const konto = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.evaluate(() => window.VildaVault.createUser('DrugieFikcyjne#2026', { label: 'Drugie konto testowe', iterations: 10000 }));
  expect(await page.evaluate(() => window.VildaVault.getCurrentUser().userId)).not.toBe(konto);
  expect(await poprzednieKonto.evaluate(finish => finish())).toEqual(odrzucony);
});

// Edycja punktu z tabeli: „Edytuj” w wierszu i „Rozumiem” w nakładce, jak lekarz.
async function edytuj(page, id) {
  await page.click(`.edit-gh-pt-btn[data-id="${id}"]`);
  await page.evaluate(() => {
    const o = document.getElementById('ghEditOverlay');
    const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
    if (b) b.click();
  });
  await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
}
const formularzEdycji = (page) => page.evaluate(() => ({
  program: document.getElementById('therProg').value,
  zablokowane: document.getElementById('therProg').disabled,
  leki: [...document.getElementById('ghEditDrug').options].map((o) => o.value),
  lek: document.getElementById('ghEditDrug').value,
}));
const punkt = (page, id) => page.evaluate((x) => window.ghTherapyPoints.find((p) => p.id === x), id);

// 5a (E5 3–4): edycja i usuwanie punktów w monitorze, formularz wsteczny — tryb edycji DocPro (opis nad GPB-1–3).
test.describe('GPB-9–11 w trybie edycji DocPro: edycja i usuwanie punktu, formularz wsteczny w trakcie edycji', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('GPB-9 I→G, edycja Kontynuacji Genotropin 7;6 bez zmian: pole SNP podczas edycji (dotąd IGF-1), zapis z SNP, karta — SNP i Genotropin 12 mg; usunięcie edytowanego punktu kończy edycję, pole SNP, Kontynuacja z karty SNP', async ({ page }) => {
    test.setTimeout(150_000);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await docPro(page, I_DO_G.ghTherapyPoints, { program: 'IGF-1' });
    const oryginal = await punkt(page, 'ig-c1');
    await edytuj(page, 'ig-c1');
    expect(await formularzEdycji(page)).toEqual({ program: 'SNP', zablokowane: true, leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    await page.click('#btnGhContinue'); // zapis edycji bez zmian
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    // Punkt jak przed edycją: program SNP (dotąd IGF-1); dawka podawana z formularza wraca jako doseAbs, a dose = doseAbs
    // / masa (zapis edycji jak dotąd).
    const zapisany = await punkt(page, 'ig-c1');
    expect(zapisany).toMatchObject({ ...oryginal, program: 'SNP', dose: zapisany.dose, doseAbs: zapisany.doseAbs });
    expect(zapisany.doseAbs).toBeCloseTo(oryginal.doseAbs, 9);
    expect(zapisany.dose).toBeCloseTo(oryginal.doseAbs / oryginal.weight, 9);
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });

    // Koniec edycji bez zapisu: usunięcie edytowanego punktu (przycisk „Usuń” w wierszu i w nakładce).
    await edytuj(page, 'ig-c2');
    await expect(page.locator('#therProg')).toHaveValue('SNP');
    await page.click('.delete-gh-pt-btn[data-id="ig-c2"]');
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('#ghDeleteOverlay button')).find((x) => x.textContent === 'Usuń');
      b.click();
    });
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.map((p) => p.id))).toEqual(['ig-s', 'ig-c1']);
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    expect(await karta(page)).toEqual({ program: 'SNP', zablokowane: true, wiersz: 'Program terapeutyczny: SNP', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    await page.click('#btnGhContinue');
    await expect.poll(() => page.evaluate(() => window.ghTherapyPoints.length)).toBe(3);
    expect(await ostatni(page)).toEqual({ type: 'continue', ageYears: 8, ageMonths: 6, drug: 'Genotropin 12 mg', program: 'SNP' });
    expect(bledy).toEqual([]);
  });

  // Punkt bez programu i punkt niespójny (fikcyjne zapisy w starym kształcie).
  const BEZ_PROGRAMU = [I_DO_G.ghTherapyPoints[0], I_DO_G.ghTherapyPoints[1], { ...I_DO_G.ghTherapyPoints[2], program: null }];

  test('GPB-10 punkt bez programu (ostatnia Kontynuacja Genotropin po I→G): pole SNP — program bieżący kursu z chwili punktu, wszystkie preparaty z Genotropin 12 mg, zapis SNP (dotąd IGF-1); punkt niespójny (Genotropin z programem IGF-1) — pole IGF-1, bez cichej poprawki, zapis bez zmian odmawia jak dotąd, karta bez zmian', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, BEZ_PROGRAMU, { program: 'SNP', lek: 'Genotropin 12 mg' });
    await edytuj(page, 'ig-c2');
    expect(await formularzEdycji(page)).toEqual({ program: 'SNP', zablokowane: true, leki: [...LEKI_RHGH, 'Increlex 40 mg'], lek: 'Genotropin 12 mg' });
    await page.click('#btnGhContinue');
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    expect(await punkt(page, 'ig-c2')).toMatchObject({ drug: 'Genotropin 12 mg', program: 'SNP' });

    // Punkt niespójny: lista preparatów edycji programu IGF-1 (Increlex 40 mg) nie ma Genotropinu — preparat pusty, zapis
    // odmawia komunikatem (jak dotąd); punkt, karta i lista bez zmian.
    await page.evaluate((lista) => {
      window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', lista, { force: true });
      window.refreshGHTherapyMonitor();
    }, S1);
    await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(3);
    const przedEdycja = await karta(page);
    expect(przedEdycja).toEqual({ program: 'IGF-1', zablokowane: true, wiersz: 'Program terapeutyczny: IGF-1', leki: LEKI_RHGH, lek: 'Genotropin 12 mg' });
    await edytuj(page, 's1-k2');
    expect(await formularzEdycji(page)).toEqual({ program: 'IGF-1', zablokowane: true, leki: ['Increlex 40 mg'], lek: '' });
    await page.click('#btnGhContinue');
    await expect(page.locator('#ghInfoOverlay')).toContainText('Wybierz program i preparat');
    expect(await page.evaluate(() => window.ghTherapyPoints)).toEqual(S1);
    expect((await karta(page)).lek).toBe('Genotropin 12 mg');
  });

  test('GPB-11 punkt bez programu po I→G: wybór Increlex 40 mg w formularzu edycji — pole od razu IGF-1, zapis Increlex 40 mg + IGF-1 (przed przeglądem: SNP); formularz wsteczny otwarty w trakcie edycji Włączenia Increlex — program i lek bieżący (SNP, Genotropin 12 mg; dotąd IGF-1, Increlex 40 mg)', async ({ page }) => {
    test.setTimeout(150_000);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await docPro(page, BEZ_PROGRAMU, { program: 'SNP', lek: 'Genotropin 12 mg' });
    await edytuj(page, 'ig-c2');
    await expect(page.locator('#therProg')).toHaveValue('SNP');
    await page.selectOption('#ghEditDrug', 'Increlex 40 mg');
    await expect(page.locator('#therProg')).toHaveValue('IGF-1');
    await expect(page.locator('#therProg')).toBeDisabled();
    await page.selectOption('#ghEditDrug', 'Genotropin 12 mg');
    await expect(page.locator('#therProg')).toHaveValue('SNP');
    await page.selectOption('#ghEditDrug', 'Increlex 40 mg');
    await page.fill('#ghEditDose', '0.8');
    await page.click('#btnGhContinue');
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    expect(await punkt(page, 'ig-c2')).toMatchObject({ drug: 'Increlex 40 mg', program: 'IGF-1' });

    // Formularz wsteczny otwarty w trakcie edycji Włączenia Increlex: nowy punkt — program i lek bieżący kursu.
    await page.evaluate((lista) => {
      window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', lista, { force: true });
      window.refreshGHTherapyMonitor();
    }, I_DO_G.ghTherapyPoints);
    await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn')).toHaveCount(3);
    await edytuj(page, 'ig-s');
    await expect(page.locator('#therProg')).toHaveValue('IGF-1');
    await page.click('#btnGhRetro');
    await expect(page.locator('#ghTherapyRetroContainer')).toBeVisible();
    await expect(page.locator('#ghRetroProg')).toHaveValue('SNP');
    await expect(page.locator('#ghRetroDrug')).toHaveValue('Genotropin 12 mg');
    await expect(page.locator('#ghTherapyEditContainer')).toBeVisible();
    await expect(page.locator('#therProg')).toHaveValue('IGF-1');
    expect(bledy).toEqual([]);
  });
});
