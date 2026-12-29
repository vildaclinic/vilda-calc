// P-GH-DO-KARTY 5a, poprawka 15 (decyzja właściciela 5A14 15, 2026-12-14; plansza 5A14; opis: docs/clinical/ALGORITHMS.md,
// P-GH-DO-KARTY-5A). Strona otwarta osobno, poza powłoką aplikacji (tu docpro.html wpisane w adres): Karta pacjenta otwiera
// się w układzie bez Gabinetu — karta GH ma tylko „Przegląd”, „Trend dawki” i „Analiza”, bez „Punktów leczenia”.
// „↗ Pokaż punkt leczenia” z notatki prowadzi tam do „Leczenie › Analiza”:
//   - punkt w tabeli „Wskaźniki w kolejnych punktach” — jego wiersz podświetlony na 3 s i z fokusem, jak wiersz „Punktów
//     leczenia” w Gabinecie (to samo tło --line-teal i obrys fokusu);
//   - punktu nie ma na liście — bursztynowa linia z ikoną „i” pod przełącznikiem widoków (5A 8);
//   - punkt z wcześniejszego kursu (tabela pokazuje obecny kurs) — bursztynowa linia z wiekiem punktu.
// Notatka bez punktu („↗ Trend dawki / punkt GH”) zostaje przy „Trendzie dawki” (5A 9). Karta w Gabinecie (powłoka,
// Start) — bez zmian: gh-docpro-tylko-odczyt.spec.mjs (skok z notatki na „Punkty leczenia”).
// Komputer (1440 px) i telefon (390 × 844). Dane wyłącznie fikcyjne, własne konto sejfu w efemerycznym profilu przeglądarki.
import { expect, test } from '../support/test-czas.mjs';

test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SkokBezGabinetu!26';
const SKOK_BRAK = 'Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo unieważniony.';
const SKOK_WCZESNIEJSZY = 'Punkt 6 l. 0 mies. jest z wcześniejszego kursu leczenia — tabela pokazuje obecny kurs.';

// Dwa kursy: 5–7 l. (Włączenie, Kontynuacja, Zakończenie) i od 8 l. (Włączenie, Kontynuacje 9 l. i 10 l.).
const GH = (id, type, ageYears, weight, height) => ({ id, type, ageYears, ageMonths: 0, weight, height, boneAge: null,
  dose: 0.033, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs: +(0.033 * weight).toFixed(2) });
const PUNKTY = [
  GH('fikc-5a14-w1', 'start', 5, 17.1, 106.0), GH('fikc-5a14-k1', 'continue', 6, 19.2, 112.4), GH('fikc-5a14-z1', 'end', 7, 21.0, 117.9),
  GH('fikc-5a14-w2', 'start', 8, 22.4, 120.2), GH('fikc-5a14-k2', 'continue', 9, 25.9, 128.1), GH('fikc-5a14-k3', 'continue', 10, 29.8, 135.0),
];

async function otworz(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch { /* brak storage — pomiń */ }
  });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => typeof window.applyLoadedData === 'function' && Boolean(window.VildaAuthUI));
  // docpro.html osobno: bez powłoki i bez Gabinetu — Karta otworzy się w oknie.
  expect(await page.evaluate(() => window.top === window && !window.VildaPatientTreatment)).toBe(true);
}

const zalozPacjenta = (page) => page.evaluate(async (punkty) => (await window.VildaVault.savePatient({
  name: 'Probny Bartosz',
  user: { lastName: 'Probny', firstName: 'Bartosz', sex: 'M', age: 10, ageMonths: 0, height: 135, weight: 29.8 },
  ghTherapyPoints: punkty,
}, { dedup: false })).patientId, PUNKTY);

// Notatka leczenia GH; z ghPointId ma „↗ Pokaż punkt leczenia”, bez niego „↗ Trend dawki / punkt GH”.
const zalozNotatke = (page, patientId, ghPointId) => page.evaluate(async (d) => {
  const w = await window.VildaVault.savePatientNote({ patientId: d.patientId, title: 'Somatropina', body: 'Dawka kontrolna.',
    category: 'treatment', ...(d.ghPointId ? { ghPointId: d.ghPointId } : {}),
    medication: { name: 'Somatropina', action: 'change', previousDose: '0,033 mg/kg/d', doseUnit: 'mg/kg/d', doseNum: 0.033 } });
  return (await window.VildaVault.listPatientNotesForPatient(d.patientId)).find((n) => n.id === w.id);
}, { patientId, ghPointId });

// Arkusz notatki i prawdziwy przycisk skoku; wynik — Karta pacjenta w oknie na „Leczeniu” i jej karta GH.
async function skocz(page, patientId, notatka, napis) {
  await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({ patientId: d.patientId, note: d.notatka }), { patientId, notatka });
  const przycisk = page.locator('.vilda-pne button', { hasText: napis });
  await expect(przycisk).toHaveText(`↗ ${napis}`);
  await przycisk.click();
  const karta = page.locator('.vilda-auth-card[role="dialog"]')
    .filter({ has: page.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
  await expect(karta).toBeVisible({ timeout: 30_000 });
  await expect(karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]'))
    .toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 30_000 });
  await expect(page.locator('.vilda-pne')).toHaveCount(0);
  const gh = karta.locator('.vilda-kg-karta');
  await expect(gh).toBeVisible();
  // Karta bez Gabinetu: przełącznik bez „Wydania leku” i „Punktów leczenia”.
  await expect(gh.locator('.vilda-kg-seg [role="tab"]')).toHaveText(['Przegląd', 'Trend dawki', 'Analiza']);
  return gh;
}

const zakladka = (gh, nazwa) => gh.locator('.vilda-kg-seg').getByRole('tab', { name: nazwa, exact: true });

// Wybrany widok karty GH i widoczny panel.
async function widok(gh, nazwa, id) {
  await expect(zakladka(gh, nazwa)).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
  await expect(gh.locator(`.vilda-kg-widok--${id}`)).toBeVisible();
}

// Pomiar czasu podświetlenia w stronie: od pojawienia się wiersza tr.is-jump w tabeli wskaźników do jego zniknięcia. Obserwator
// zmian widzi obie chwile od razu; pomiar po klatkach na obciążonym komputerze zaczynał się za późno i skracał czas.
const mierzPodswietlenie = (page) => page.evaluate(() => {
  const m = { od: null, do: null };
  window.__podswietlenie = m;
  const obserwator = new MutationObserver(() => {
    const jest = !!document.querySelector('.vilda-kw-tab tbody tr.is-jump');
    if (jest && m.od == null) m.od = performance.now();
    if (!jest && m.od != null) { m.do = performance.now(); obserwator.disconnect(); }
  });
  obserwator.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
});

async function scenariusze(page, opis) {
  await otworz(page);
  const id = await zalozPacjenta(page);
  const naLiscie = await zalozNotatke(page, id, 'fikc-5a14-k2');
  const usuniety = await zalozNotatke(page, id, 'fikc-5a14-usuniety');
  const wczesniejszy = await zalozNotatke(page, id, 'fikc-5a14-k1');
  const bezPunktu = await zalozNotatke(page, id, null);

  // 1. Punkt jest na liście (obecny kurs): „Analiza”, wiersz 9 l. 0 mies. podświetlony 3 s i z fokusem.
  await mierzPodswietlenie(page);
  let gh = await skocz(page, id, naLiscie, 'Pokaż punkt leczenia');
  await widok(gh, 'Analiza', 'analiza');
  const tabela = gh.locator('.vilda-kw-tab');
  await expect(tabela.locator('tbody tr'), `${opis}: tabela — obecny kurs, najnowszy na górze`).toHaveCount(3);
  await expect(tabela.locator('tbody tr').first()).toHaveAttribute('data-kw-punkt', 'fikc-5a14-k3');
  const wiersz = tabela.locator('tbody tr[data-kw-punkt="fikc-5a14-k2"]');
  await expect(wiersz).toHaveClass(/\bis-jump\b/);
  await expect(tabela.locator('tbody tr.is-jump')).toHaveCount(1);
  await expect(wiersz.locator('td').first()).toHaveText('9 l. 0 mies.');
  await expect(wiersz, `${opis}: fokus na wierszu punktu`).toBeFocused();
  await expect(wiersz).toHaveAttribute('tabindex', '-1');
  await expect(wiersz, `${opis}: wiersz w widoku`).toBeInViewport();
  // Wygląd jak wiersz „Punktów leczenia” w Gabinecie: tło --line-teal, obrys fokusu 3 px w kolorze --primary.
  const wyglad = await wiersz.evaluate((tr) => {
    const s = getComputedStyle(tr), probka = document.createElement('div');
    probka.style.cssText = 'background: var(--line-teal); outline-color: var(--primary)';
    document.body.appendChild(probka);
    const wzor = getComputedStyle(probka), w = { tlo: s.backgroundColor, tloWzor: wzor.backgroundColor, obrys: s.outlineStyle,
      gruby: s.outlineWidth, kolor: s.outlineColor, kolorWzor: wzor.outlineColor };
    probka.remove();
    return w;
  });
  expect(wyglad.tlo, `${opis}: podświetlenie --line-teal`).toBe(wyglad.tloWzor);
  expect(wyglad.tlo).toBe('rgba(0, 131, 141, 0.16)');
  expect({ obrys: wyglad.obrys, gruby: wyglad.gruby, kolor: wyglad.kolor }).toEqual({ obrys: 'solid', gruby: '3px', kolor: wyglad.kolorWzor });
  await expect(gh.locator('.vilda-kg-skok'), `${opis}: punkt na liście — bez bursztynowej linii`).toHaveCount(0);
  // Podświetlenie gaśnie po 3 s; fokus i tabindex zostają na wierszu.
  await expect(tabela.locator('tbody tr.is-jump')).toHaveCount(0, { timeout: 10_000 });
  const czas = await page.evaluate(() => window.__podswietlenie);
  expect(czas.od, `${opis}: podświetlenie zmierzone`).not.toBeNull();
  expect(czas.do - czas.od, `${opis}: podświetlenie trwa ok. 3 s`).toBeGreaterThanOrEqual(2500);
  await expect(wiersz).toBeFocused();
  await expect(wiersz).toHaveAttribute('tabindex', '-1');

  // 2. Punktu nie ma na liście: „Analiza” i bursztynowa linia z ikoną „i” pod przełącznikiem widoków, bez podświetlenia.
  gh = await skocz(page, id, usuniety, 'Pokaż punkt leczenia');
  await widok(gh, 'Analiza', 'analiza');
  const linia = gh.locator('.vilda-kg-skok');
  await expect(linia).toHaveText(SKOK_BRAK, { timeout: 15_000 });
  await expect(linia).toHaveAttribute('role', 'status');
  await expect(linia.locator('svg')).toHaveCount(1);
  await expect(linia).toBeVisible();
  // Poprawka po przeglądzie: linia jest pierwszym elementem panelu „Analiza”, a na ekranie — zaraz pod przełącznikiem (między
  // dolną krawędzią przełącznika a linią nie ma żadnego widocznego elementu: odstęp 10 px to dolny margines przełącznika).
  const polozenie = await linia.evaluate((p) => {
    const seg = p.closest('.vilda-kg-karta').querySelector('.vilda-kg-seg');
    return {
      pierwszaWAnalizie: p.parentElement.classList.contains('vilda-kg-widok--analiza') && p.parentElement.firstElementChild === p,
      odstep: Math.round(p.getBoundingClientRect().top - seg.getBoundingClientRect().bottom),
      tlo: getComputedStyle(p).backgroundColor, kolor: getComputedStyle(p).color,
    };
  });
  expect(polozenie, `${opis}: linia pod przełącznikiem, w panelu „Analiza”, kolory linii informacyjnej Gabinetu`)
    .toEqual({ pierwszaWAnalizie: true, odstep: 10, tlo: 'rgb(255, 243, 224)', kolor: 'rgb(122, 75, 0)' });
  await expect(gh.locator('.vilda-kw-tab tbody tr.is-jump')).toHaveCount(0);
  await expect(zakladka(gh, 'Analiza'), `${opis}: fokus na „Analizie”`).toBeFocused();
  // Linia należy do „Analizy”, jak linia stanu „Punktów leczenia” w Gabinecie (chowa się z tą zakładką): po wyborze
  // „Przeglądu” i „Trendu dawki” jej nie widać, po powrocie do „Analizy” — znowu jest, z tym samym tekstem.
  await zakladka(gh, 'Przegląd').click();
  await widok(gh, 'Przegląd', 'przeglad');
  await expect(linia, `${opis}: linia skoku niewidoczna w „Przeglądzie”`).toBeHidden();
  await zakladka(gh, 'Trend dawki').click();
  await widok(gh, 'Trend dawki', 'trend');
  await expect(linia, `${opis}: linia skoku niewidoczna nad „Trendem dawki”`).toBeHidden();
  await zakladka(gh, 'Analiza').click();
  await widok(gh, 'Analiza', 'analiza');
  await expect(linia).toBeVisible();
  await expect(linia).toHaveText(SKOK_BRAK);

  // 3. Punkt z wcześniejszego kursu (6 l. 0 mies.): tabela ma tylko obecny kurs — bursztynowa linia z wiekiem punktu.
  gh = await skocz(page, id, wczesniejszy, 'Pokaż punkt leczenia');
  await widok(gh, 'Analiza', 'analiza');
  await expect(gh.locator('.vilda-kg-skok')).toHaveText(SKOK_WCZESNIEJSZY, { timeout: 15_000 });
  await expect(gh.locator('.vilda-kg-skok')).toHaveCount(1);
  await expect(gh.locator('.vilda-kw-tab tbody tr[data-kw-punkt="fikc-5a14-k1"]')).toHaveCount(0);
  await expect(gh.locator('.vilda-kw-tab tbody tr.is-jump')).toHaveCount(0);
  await expect(zakladka(gh, 'Analiza')).toBeFocused();
  // Tekst „tabela pokazuje obecny kurs” nie stoi nad wykresem „Trendu dawki”, który pokazuje oba kursy.
  await zakladka(gh, 'Trend dawki').click();
  await widok(gh, 'Trend dawki', 'trend');
  await expect(gh.locator('.vilda-kg-skok'), `${opis}: linia wcześniejszego kursu niewidoczna nad „Trendem dawki”`).toBeHidden();

  // 4. Notatka bez punktu: „↗ Trend dawki / punkt GH” — „Trend dawki”, bez linii i bez podświetlenia (5A 9).
  gh = await skocz(page, id, bezPunktu, 'Trend dawki / punkt GH');
  await widok(gh, 'Trend dawki', 'trend');
  await expect(zakladka(gh, 'Trend dawki')).toBeFocused();
  await expect(gh.locator('.vilda-kg-skok')).toHaveCount(0);
  await expect(gh.locator('.vilda-kw-tab tbody tr.is-jump')).toHaveCount(0);
}

// 5a, decyzja właściciela 5A18 4 (2026-12-14; plansze 5A16 i 5A18): na liście nie ma żadnego punktu leczenia (tu pacjent bez
// punktów — tak samo po usunięciu albo unieważnieniu jedynego punktu lub kursu), a notatka wskazuje punkt. Karty GH nie ma, więc
// ta sama bursztynowa linia stoi na górze zakładki „Leczenie”, nad „Rozpoznaniami pacjenta” (odstęp jak między blokami
// zakładki), a fokus jest na zakładce „Leczenie”.
async function pustaLista(page, opis) {
  await otworz(page);
  const id = await page.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Probny Cezary',
    user: { lastName: 'Probny', firstName: 'Cezary', sex: 'M', age: 10, ageMonths: 0, height: 135, weight: 29.8 },
    ghTherapyPoints: [],
  }, { dedup: false })).patientId);
  const notatka = await zalozNotatke(page, id, 'fikc-5a18-usuniety');
  await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({ patientId: d.id, note: d.notatka }), { id, notatka });
  const przycisk = page.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' });
  await expect(przycisk).toHaveText('↗ Pokaż punkt leczenia');
  await przycisk.click();
  const karta = page.locator('.vilda-auth-card[role="dialog"]')
    .filter({ has: page.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
  await expect(karta).toBeVisible({ timeout: 30_000 });
  const leczenie = karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]');
  await expect(leczenie).toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 30_000 });
  await expect(karta.locator('.vilda-kg-karta'), `${opis}: bez karty GH`).toHaveCount(0);
  const tresc = karta.locator('.vilda-kl-tresc');
  const linia = tresc.locator('.vilda-kg-skok');
  await expect(linia).toHaveText(SKOK_BRAK, { timeout: 15_000 });
  await expect(linia).toHaveCount(1);
  await expect(linia).toHaveAttribute('role', 'status');
  await expect(linia.locator('svg')).toHaveCount(1);
  await expect(linia).toBeVisible();
  await expect(linia, `${opis}: linia w widoku`).toBeInViewport();
  await expect(karta.locator('.vilda-kr'), `${opis}: „Rozpoznania pacjenta” pod linią`).toBeVisible();
  const polozenie = await linia.evaluate((p) => {
    const nast = p.nextElementSibling;
    return {
      pierwsza: p.parentElement.firstElementChild === p, nastepny: nast ? nast.getAttribute('aria-label') : null,
      odstep: Math.round(nast.getBoundingClientRect().top - p.getBoundingClientRect().bottom),
      tlo: getComputedStyle(p).backgroundColor, kolor: getComputedStyle(p).color,
    };
  });
  expect(polozenie, `${opis}: linia na górze zakładki nad „Rozpoznaniami pacjenta”, odstęp jak między blokami, kolory linii`)
    .toEqual({ pierwsza: true, nastepny: 'Rozpoznania pacjenta', odstep: 18, tlo: 'rgb(255, 243, 224)', kolor: 'rgb(122, 75, 0)' });
  await expect(leczenie, `${opis}: fokus na zakładce „Leczenie”`).toBeFocused();
}

test.describe('komputer', () => {
  test('5A18 4: pusta lista punktów — linia „nie ma już na liście” na górze zakładki „Leczenie”', async ({ page }) => {
    test.setTimeout(120_000);
    await pustaLista(page, 'komputer');
  });

  test('5A14 15: „↗ Pokaż punkt leczenia” w Karcie bez Gabinetu — „Analiza” ze wskazaniem punktu albo bursztynowa linia', async ({ page }) => {
    test.setTimeout(240_000);
    await scenariusze(page, 'komputer');
  });
});

test.describe('telefon 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('5A18 4 (telefon): pusta lista punktów — linia „nie ma już na liście” na górze zakładki „Leczenie”', async ({ page }) => {
    test.setTimeout(120_000);
    await pustaLista(page, 'telefon');
  });
  test('5A14 15 (telefon): „↗ Pokaż punkt leczenia” w Karcie bez Gabinetu — „Analiza” ze wskazaniem punktu albo bursztynowa linia', async ({ page }) => {
    test.setTimeout(240_000);
    await scenariusze(page, 'telefon');
  });
});
