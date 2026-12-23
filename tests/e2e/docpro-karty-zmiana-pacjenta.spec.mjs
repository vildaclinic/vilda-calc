import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-DOCPRO-PACJENT — karty modułów DocPro: pola robocze i układ strony należą do wczytanego pacjenta.
// Kalkulator GH/IGF-1 ma własny plik: gh-kalkulator-zmiana-pacjenta.spec.mjs. Ten plik pilnuje pozostałych kart:
// antybiotyk (z blokiem gotowych zaleceń), infekcje wirusowe, formularz monitorowania otyłości, nadciśnienie,
// tarczyca, formularz monitorowania bisfosfonianów, karta SGA i formularz „Wsteczny punkt” monitora GH.
//
// REGUŁA: po wczytaniu innego pacjenta każde pole karty ma wartość domyślną, żadna karta nie jest otwarta, zakładki
// i przełączniki są domyślne, na stronie nie ma wyniku ani gotowych zaleceń policzonych dla poprzedniego pacjenta,
// a przyciski dodające punkt leczenia bez wpisu lekarza nie tworzą punktu z cudzymi wartościami. Dane, które DocPro
// zapisałby w wizycie, nie zawierają danych urodzeniowych ani punktów poprzedniego pacjenta (D1). Dotyczy to obu dróg
// zmiany pacjenta w powłoce: przeładowanego panelu (D1) i tego samego dokumentu po zamknięciu karty (D2).
// Potwierdzenie „Wyczyść” zamyka karty i czyści ich pola (D2). Wartości i układ tego samego pacjenta wracają
// po F5 (D3).
// Części poprawki i testy jednostkowe: docpro-karty-reset-tozsamosci.test.mjs (kopia robocza, reset pól przy
// wczytaniu), docpro-karty-zmiana-pacjenta.test.mjs (stan kart, układ, żyjący dokument).
//
// Dane wyłącznie FIKCYJNE (tests/support/centile-live-fixture.mjs), własny sejf w efemerycznym profilu, wpisy
// prawdziwymi zdarzeniami przeglądarki. Wartości wpisów nie są zaleceniami klinicznymi — to znaczniki testu.
test.use({ serviceWorkers: 'block' });

const MASA_A = '46';
const MASA_B = '41';

// Wpisy lekarza u pacjenta A: id pola → wartość. Żadna nie jest wartością domyślną karty.
const WPISY_A = {
  abxIndication: 'pneumonia_child', abxDuration: '9',
  infectionSelect: 'grypa', fluBrand: 'Ebilfumin',
  obesityAge: '13', obesityAgeMonths: '5', obesityWeight: '87.5', obesityHeight: '161', obesityMonDrug: 'saxenda', obesityDose: '2.4',
  htnSbp: '157', htnDbp: '99',
  thyPreBeth: 'VI', thyPreCancerType: 'mtc',
  bisphosMonAge: '13', bisphosMonAgeMonths: '5', bisphosMonWeight: '51.5', bisphosMonIndication: 'crmo', bisphosMonDrug: 'zomikos',
  bisphosMonDose: '0.05', bisphosMonCycleDays: '1', bisphosMonInfusion: '45', bisphosMonLsZ: '-3.3', bisphosMonTblhZ: '-2.9',
  bisphosMonFractures: '2', bisphosMonHeightSds: '-1.7', bisphosMonVas: '6',
  sgaBirthWeeks: '34', sgaBirthDays: '3', sgaBirthWeight: '2100', sgaBirthLength: '44', sgaBirthHead: '31',
  ghRetroType: 'continue', ghRetroProg: 'PWS', ghRetroDrug: 'Genotropin 12 mg', ghRetroAge: '12', ghRetroAgeMonths: '3',
  ghRetroWeight: '49.5', ghRetroHeight: '155', ghRetroBoneAge: '11.5', ghRetroDose: '0.031', ghRetroIgf1: '321', ghRetroIgfDays: '5',
};
const POLA_A = Object.keys(WPISY_A);
// Pola kart, w które A wpisuje wartość liczbową albo tekst (pozostałe to listy wyboru).
const LISTY = new Set(['abxIndication', 'infectionSelect', 'fluBrand', 'obesityMonDrug', 'thyPreBeth', 'thyPreCancerType',
  'bisphosMonIndication', 'bisphosMonDrug', 'sgaBirthWeeks', 'sgaBirthDays', 'ghRetroType', 'ghRetroProg', 'ghRetroDrug']);

const KARTY_MODULOW = ['ghIgfTherapyCard', 'antibioticTherapyCard', 'fluCard', 'obesityCard', 'hypertensionCard', 'thyroidCancerKidsCard',
  'bisphosCard', 'zscoreCard', 'sgaBirthCard', 'ghTestsLeft', 'ghTestsRight', 'ogttTestsLeft', 'ogttTestsRight', 'acthTestsLeft', 'acthTestsRight'];
// Elementy z wynikiem albo gotowym tekstem modułu.
const WYNIKI = ['abxResult', 'abxRecSection', 'fluResult', 'htnResult', 'sgaBirthResults'];

const pacjenci = () => ({
  a: fictionalPatient(),
  b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 14, height: 150, weight: 41, note: 'E2E-LIVE-B' }),
});

// „Otwarta” karta = narysowana na stronie. W ukrytym panelu powłoki nic nie jest narysowane, dlatego osobno czytany
// jest styl wpisany w kartę (moduły chowają karty przez style.display).
const otwarteKarty = ctx => ctx.evaluate(ids => ids.filter(id => {
  const karta = document.getElementById(id);
  return !!karta && karta.getClientRects().length > 0;
}), KARTY_MODULOW);
const kartyBezUkrycia = ctx => ctx.evaluate(ids => ids.filter(id => {
  const karta = document.getElementById(id);
  if (!karta) return false;
  if (/^(gh|ogtt|acth)Tests/.test(id)) return karta.classList.contains('active');
  return karta.style.display !== 'none' && getComputedStyle(karta).display !== 'none';
}), KARTY_MODULOW);

// Stan pól: wartość na stronie i wartość domyślna ze znaczników strony (dla listy: opcja domyślna albo pierwsza).
const stanPol = (ctx, ids = POLA_A) => ctx.evaluate(lista => Object.fromEntries(lista.map(id => {
  const pole = document.getElementById(id);
  if (!pole) return [id, null];
  const domyslna = pole.tagName === 'SELECT'
    ? ([...pole.options].find(opcja => opcja.defaultSelected) || pole.options[0] || { value: '' }).value
    : pole.defaultValue;
  return [id, { wartosc: pole.value, domyslna }];
})), ids);
const wartosciPol = async (ctx, ids = POLA_A) => Object.fromEntries(Object.entries(await stanPol(ctx, ids)).map(([id, stan]) => [id, stan?.wartosc ?? null]));
const polaZWartoscia = (stan, wzorzec) => Object.keys(wzorzec).filter(id => stan[id] && stan[id].wartosc === wzorzec[id]);
const polaNiedomyslne = stan => Object.keys(stan).filter(id => stan[id] && stan[id].wartosc !== stan[id].domyslna);

// Tekst liczy się wtedy, gdy element nie jest sam schowany przez moduł (po otwarciu karty byłby widoczny).
const teksty = ctx => ctx.evaluate(ids => Object.fromEntries(ids.map(id => {
  const wezel = document.getElementById(id);
  if (!wezel) return [id, null];
  const schowany = wezel.hidden || wezel.style.display === 'none' || getComputedStyle(wezel).display === 'none';
  return [id, schowany ? '' : wezel.textContent.replace(/\s+/g, ' ').trim()];
})), WYNIKI);

// Wspólna kopia robocza karty przeglądarki: pola kart, które mają w niej wartość wpisaną u A, i nazwane grupy kart.
// (Moduł może sam zapisać w kopii wartość domyślną pola bieżącego pacjenta — to nie jest wpis poprzedniego.)
const kopiaRobocza = ctx => ctx.evaluate(wpisy => {
  const kopia = window.VildaPersistence.readSharedPersist({ ensurePersist: false }) || {};
  const wybierz = (magazyn, klucze) => klucze.filter(klucz => Object.hasOwn(magazyn || {}, klucz));
  return {
    byId: wybierz(kopia.byId, Object.keys(wpisy)).filter(id => String(kopia.byId[id]) === wpisy[id]),
    radio: wybierz(kopia.radio, ['sgaBirthSex', 'thyCancerMode']),
    byName: wybierz(kopia.byName, ['sgaBirthSource']),
  };
}, WPISY_A);

const punkty = ctx => ctx.evaluate(() => ({
  otylosc: (window.obesityTherapyPoints || []).length,
  bisfosfoniany: (window.bisphosTherapyPoints || []).length,
  gh: (window.ghTherapyPoints || []).length,
}));

async function docproGotowe(ctx, patientId, masa) {
  // Plan przed czekaniem na odtworzenie: od #1362 szkic wizyty (np. po F5) odtwarza się
  // dopiero po ustaleniu planu (VildaGrowthMode), a ramka powłoki nie dostaje go sama.
  await useSavedFixturePlan(ctx);
  await ctx.waitForFunction(id => document.readyState === 'complete'
    && sessionStorage.getItem('vildaCurrentPatientId') === id
    && !window.VildaPanelPacjent?.nieaktualny()
    && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, patientId, { timeout: 60_000 });
  const potwierdzenie = ctx.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(ctx.locator('#weight')).toHaveValue(masa);
}

async function docproZMenu(page, patientId, masa) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, patientId, masa);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
  return doc;
}

async function nowaWizyta(ctx, patientId, masa, wzrost) {
  await openPatientOverview(ctx, patientId);
  await openVisitAnalysis(ctx, 'new');
  await ctx.locator('#weight').fill(masa);
  await ctx.locator('#height').fill(wzrost);
  await ctx.locator('#height').blur();
}

// Wybór z listy prawdziwymi klawiszami (zaufane input i change). Strzałki pomijają opcje nieaktywne i nagłówki grup,
// dlatego kierunek jest wyznaczany po każdym kroku z bieżącej pozycji listy.
async function wybierzIndeks(ctx, selektor, indeks) {
  const lista = ctx.locator(selektor);
  await lista.focus();
  let cel = -1;
  for (let proba = 0; proba < 8; proba += 1) {
    const plan = await lista.evaluate((wezel, i) => {
      const docelowy = i < 0 ? wezel.options.length + i : i;
      const biezacy = wezel.selectedIndex;
      const [od, po] = docelowy > biezacy ? [biezacy + 1, docelowy] : [docelowy, biezacy - 1];
      let kroki = 0;
      for (let k = od; k <= po; k += 1) {
        const opcja = wezel.options[k];
        if (opcja && !opcja.disabled && !opcja.hidden && !(opcja.parentElement.tagName === 'OPTGROUP' && opcja.parentElement.disabled)) kroki += 1;
      }
      return { docelowy, biezacy, kroki };
    }, indeks);
    cel = plan.docelowy;
    if (plan.biezacy === cel) break;
    const klawisz = cel > plan.biezacy ? 'ArrowDown' : 'ArrowUp';
    for (let k = 0; k < Math.max(1, plan.kroki); k += 1) await lista.press(klawisz);
  }
  expect(await lista.evaluate(wezel => wezel.selectedIndex), `${selektor}: wybrana opcja nr ${cel}`).toBe(cel);
  await lista.press('Tab');
  return lista.inputValue();
}
async function wybierzZListy(ctx, selektor, wartosc) {
  const lista = ctx.locator(selektor);
  const indeks = await lista.evaluate((wezel, oczekiwana) => [...wezel.options].findIndex(opcja => opcja.value === oczekiwana), wartosc);
  expect(indeks, `${selektor} ma opcję ${wartosc}`).toBeGreaterThanOrEqual(0);
  await wybierzIndeks(ctx, selektor, indeks);
  await expect(lista).toHaveValue(wartosc);
}
async function wpisz(ctx, id) {
  const pole = ctx.locator(`#${id}`);
  await pole.fill(WPISY_A[id]);
  await pole.press('Tab');
}
async function wpiszPola(ctx, ids) {
  for (const id of ids) {
    if (LISTY.has(id)) await wybierzZListy(ctx, `#${id}`, WPISY_A[id]);
    else await wpisz(ctx, id);
  }
}
async function otworzKarte(ctx, przycisk, karta) {
  if (!await ctx.locator(karta).isVisible()) await ctx.locator(przycisk).click();
  await expect(ctx.locator(karta)).toBeVisible();
}

// Prawdziwe wpisy lekarza u A we wszystkich kartach. Zwraca to, co A ma na stronie po wpisach.
async function wpisyPacjentaA(doc) {
  // Antybiotyk: wskazanie, lek, postać, czas — moduł liczy dawkę i buduje blok gotowych zaleceń z przyciskiem kopiowania.
  await otworzKarte(doc, '#toggleAbxTherapy', '#antibioticTherapyCard');
  await wybierzZListy(doc, '#abxIndication', WPISY_A.abxIndication);
  await wybierzIndeks(doc, '#abxDrug', 1);
  await wybierzIndeks(doc, '#abxForm', -1);
  await wpisz(doc, 'abxDuration');
  await expect(doc.locator('#abxCopyRec')).toBeVisible();

  await otworzKarte(doc, '#toggleFluTherapy', '#fluCard');
  await wpiszPola(doc, ['infectionSelect', 'fluBrand']);

  await otworzKarte(doc, '#toggleObesityTherapy', '#obesityCard');
  await doc.locator('#obesityTabMonBtn').click();
  await wpiszPola(doc, ['obesityAge', 'obesityAgeMonths', 'obesityWeight', 'obesityHeight', 'obesityMonDrug', 'obesityDose']);

  await otworzKarte(doc, '#toggleHypertensionTherapy', '#hypertensionCard');
  await wpiszPola(doc, ['htnSbp', 'htnDbp']);

  await otworzKarte(doc, '#toggleThyroidCancerKids', '#thyroidCancerKidsCard');
  await doc.locator('#thyTabCancer').click();
  await wpiszPola(doc, ['thyPreBeth', 'thyPreCancerType']);

  await otworzKarte(doc, '#toggleBisphos', '#bisphosCard');
  await doc.locator('#bisphosTabMonBtn').click();
  await wpiszPola(doc, POLA_A.filter(id => id.startsWith('bisphosMon')));

  // Formularz „Wsteczny punkt” monitora GH: wypełniony, niedodany.
  await otworzKarte(doc, '#toggleIgfTests', '#ghIgfTherapyCard');
  await doc.locator('#ghTabMonBtn').click();
  await doc.locator('#btnGhRetro').click();
  await expect(doc.locator('#ghRetroAge')).toBeVisible();
  await wpiszPola(doc, POLA_A.filter(id => id.startsWith('ghRetro')));

  // Źródło Z-score inne niż domyślne (przełącznik strony).
  await otworzKarte(doc, '#toggleZscore', '#zscoreCard');
  await doc.locator('#btnZscorePalczewska').click();
  await expect(doc.locator('#btnZscorePalczewska')).toHaveClass(/active-toggle/);

  // Karta SGA: dane urodzeniowe A i obliczenie.
  await otworzKarte(doc, '#toggleSgaBirth', '#sgaBirthCard');
  await wpiszPola(doc, POLA_A.filter(id => id.startsWith('sgaBirth')));
  await doc.locator('#sgaBirthCard label:has(input[name="sgaBirthSex"][value="male"])').click();
  await doc.locator('#computeSgaBirth').click();

  const wpisane = await wartosciPol(doc);
  expect(wpisane, 'wpisy A są na stronie').toEqual(WPISY_A);
  // Wpisy trafiają do wspólnej kopii roboczej, a układ do zapisanego stanu kart ze znacznikiem pacjenta A.
  await expect.poll(async () => (await kopiaRobocza(doc)).byId.length, { timeout: 15_000 }).toBe(POLA_A.length);
  const otwarte = await otwarteKarty(doc);
  expect(otwarte.length, 'A ma otwarte karty modułów').toBeGreaterThanOrEqual(3);
  await expect.poll(() => doc.evaluate(() => {
    const stan = window.VildaPersistence.readDocproUi();
    return !!stan && !!stan.patientId && Object.values(stan.ui || {}).filter(Boolean).length;
  }), { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
  return { otwarte, teksty: await teksty(doc) };
}

// To, co lekarz zastaje u B w DocPro, zanim cokolwiek kliknie.
async function stronaBezKlikniec(doc) {
  return {
    otwarte: await otwarteKarty(doc),
    pola: await stanPol(doc),
    kopia: await kopiaRobocza(doc),
    teksty: await teksty(doc),
    przelaczniki: await doc.evaluate(() => ({
      zscoreOlaf: document.getElementById('btnZscoreOlaf').classList.contains('active-toggle'),
      zscorePalczewska: document.getElementById('btnZscorePalczewska').classList.contains('active-toggle'),
      tarczycaGuzki: document.getElementById('thyTabNodules').classList.contains('active-toggle'),
      blokZalecenAntybiotyku: !!document.getElementById('abxRecSection'),
      przyciskKopiowaniaZalecen: !!document.getElementById('abxCopyRec'),
    })),
  };
}

function stronaDomyslna(strona, pacjentA) {
  expect.soft(strona.otwarte, 'karty modułów otwarte bez kliknięcia').toEqual([]);
  expect.soft(polaZWartoscia(strona.pola, WPISY_A), 'pola kart z wartością wpisaną dla poprzedniego pacjenta').toEqual([]);
  expect.soft(polaNiedomyslne(strona.pola), 'pola kart z wartością inną niż domyślna').toEqual([]);
  expect.soft(strona.kopia, 'wpisy poprzedniego pacjenta i nazwane grupy kart we wspólnej kopii roboczej').toEqual({ byId: [], radio: [], byName: [] });
  expect.soft(strona.przelaczniki, 'przełączniki i blok gotowych zaleceń').toEqual({
    zscoreOlaf: true, zscorePalczewska: false, tarczycaGuzki: true, blokZalecenAntybiotyku: false, przyciskKopiowaniaZalecen: false,
  });
  // Wynik karty nadciśnienia jest sprawdzany także jako tekst widoczny po otwarciu karty (kartyOtwieraneRecznie).
  for (const id of ['abxResult', 'fluResult', 'htnResult', 'sgaBirthResults']) {
    if (pacjentA.teksty[id]) expect.soft(strona.teksty[id], `#${id} bez tekstu policzonego dla poprzedniego pacjenta`).not.toBe(pacjentA.teksty[id]);
  }
}

// Lekarz otwiera karty B ręcznie: pierwsza zakładka, pusty formularz, a przyciski dodające punkt bez wpisu nie tworzą punktu.
async function kartyOtwieraneRecznie(page, doc) {
  const komunikaty = [];
  // Lekarz potwierdza pytania modułów (np. punkt bez daty wizyty) — przycisk bez wpisu nie może mimo to utworzyć punktu.
  const obsluga = dialog => { komunikaty.push(dialog.message()); dialog.accept().catch(() => {}); };
  page.on('dialog', obsluga);
  try {
    await otworzKarte(doc, '#toggleAbxTherapy', '#antibioticTherapyCard');
    await expect.soft(doc.locator('#abxCopyRec'), 'przycisk kopiowania gotowych zaleceń').toHaveCount(0);

    await otworzKarte(doc, '#toggleHypertensionTherapy', '#hypertensionCard');
    const wynikNadcisnienia = doc.locator('#htnResult');
    expect.soft(await wynikNadcisnienia.isVisible() ? await wynikNadcisnienia.innerText() : '', 'widoczny wynik karty nadciśnienia bez pomiaru poprzedniego pacjenta')
      .not.toContain(`${WPISY_A.htnSbp}/${WPISY_A.htnDbp}`);

    await otworzKarte(doc, '#toggleObesityTherapy', '#obesityCard');
    await expect.soft(doc.locator('#obesityTabMonPanel'), 'karta otyłości otwiera się na pierwszej zakładce').toBeHidden();
    await doc.locator('#obesityTabMonBtn').click();
    await doc.locator('#obesityCard').getByRole('button', { name: 'Włączenie leczenia', exact: true }).click();

    await otworzKarte(doc, '#toggleBisphos', '#bisphosCard');
    await expect.soft(doc.locator('#bisphosTabMonPanel'), 'karta bisfosfonianów otwiera się na pierwszej zakładce').toBeHidden();
    await doc.locator('#bisphosTabMonBtn').click();
    await doc.locator('#bisphosCard').getByRole('button', { name: 'Włączenie leczenia', exact: true }).click();

    await otworzKarte(doc, '#toggleIgfTests', '#ghIgfTherapyCard');
    await doc.locator('#ghTabMonBtn').click();
    await expect(doc.locator('#btnGhRetro')).toBeVisible();
    await expect.soft(doc.locator('#btnGhRetroAdd'), 'formularz „Wsteczny punkt” nie jest otwarty').toBeHidden();
    if (await doc.locator('#btnGhRetroAdd').isVisible()) await doc.locator('#btnGhRetroAdd').click();

    await expect.poll(() => punkty(doc), { timeout: 5_000 }).toEqual({ otylosc: 0, bisfosfoniany: 0, gh: 0 });
    // Chwila na ewentualny zapis punktu przez moduł — lista ma zostać pusta.
    await doc.waitForTimeout(500);
    expect.soft(await punkty(doc), 'punkty leczenia utworzone bez wpisu lekarza').toEqual({ otylosc: 0, bisfosfoniany: 0, gh: 0 });
  } finally {
    page.off('dialog', obsluga);
  }
  return komunikaty;
}

async function powloka(page) {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, pacjenci());
  await useSavedFixturePlan(start);
  return { start, ids };
}

// 5a (E5 3–4): GH w DocPro tylko do odczytu — formularz „Wsteczny punkt” monitora GH otwiera się tylko w trybie edycji
// DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs). D1 i D2 wypełniają go u A i sprawdzają
// jego reset u B, więc działają w tym trybie; D3 nie dotyka GH.
test.describe('formularz „Wsteczny punkt” monitora GH w trybie edycji DocPro', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('D1 powłoka, panel przeładowany: A wpisuje w kartach DocPro → B w nowej wizycie ma karty domyślne, a dane wizyty B nie niosą danych A', async ({ page }) => {
    test.setTimeout(300_000);
    const { start, ids } = await powloka(page);
    await nowaWizyta(start, ids.a, MASA_A, '158');
    const pacjentA = await wpisyPacjentaA(await docproZMenu(page, ids.a, MASA_A));

    await nowaWizyta(start, ids.b, MASA_B, '150'); // „Baza pacjentów” → B; okno niezapisanych danych: „Odrzuć…”
    const doc = await docproZMenu(page, ids.b, MASA_B);
    stronaDomyslna(await stronaBezKlikniec(doc), pacjentA);
    await kartyOtwieraneRecznie(page, doc);

    // To, co DocPro zapisałby teraz w wizycie B (odczyt bez zapisu): bez danych urodzeniowych A i bez punktów leczenia.
    const ladunek = await doc.evaluate(() => {
      const dane = window.VildaDataImportExport.captureCurrentUserDataReadOnly({}) || {};
      return {
        birth: dane.birth ?? null,
        punkty: [dane.obesityTherapyPoints, dane.bisphosTherapyPoints, dane.ghTherapyPoints].map(lista => (lista || []).length),
      };
    });
    expect.soft(JSON.stringify(ladunek.birth), 'dane urodzeniowe w danych wizyty B bez masy urodzeniowej A').not.toContain(WPISY_A.sgaBirthWeight);
    expect.soft(ladunek.birth?.hasComputed ?? false, 'dane wizyty B bez obliczenia karty SGA').toBe(false);
    expect.soft(ladunek.punkty, 'punkty leczenia (otyłość, bisfosfoniany, GH) w danych wizyty B').toEqual([0, 0, 0]);
  });

  test('D2 powłoka, ten sam dokument: „Wyczyść” zamyka karty i czyści ich pola → B ma karty domyślne', async ({ page }) => {
    test.setTimeout(300_000);
    const { start, ids } = await powloka(page);
    await nowaWizyta(start, ids.a, MASA_A, '158');
    const docA = await docproZMenu(page, ids.a, MASA_A);
    const pacjentA = await wpisyPacjentaA(docA);

    const clear = (await visibleChromeMenu(page)).getByRole('button', { name: 'Wyczyść', exact: true });
    await expect(clear).toHaveAttribute('data-clear-mode', 'patient');
    await clear.click();
    const odrzuc = page.frameLocator('iframe.app-pane:not([hidden])').getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij', exact: true });
    await odrzuc.click();
    await docA.waitForFunction(() => !sessionStorage.getItem('vildaCurrentPatientId') && !window.VildaPersistence.isClearInProgress(), null, { timeout: 30_000 });

    // Dokument DocPro bez pacjenta: karty zamknięte, pola domyślne, bez bloku gotowych zaleceń.
    expect.soft(await kartyBezUkrycia(docA), 'karty otwarte po zamknięciu karty pacjenta').toEqual([]);
    const poZamknieciu = await stanPol(docA);
    expect.soft(polaZWartoscia(poZamknieciu, WPISY_A), 'pola kart z wartością A po zamknięciu karty pacjenta').toEqual([]);
    expect.soft(await docA.locator('#abxCopyRec').count(), 'przycisk kopiowania gotowych zaleceń po zamknięciu karty pacjenta').toBe(0);

    await nowaWizyta(start, ids.b, MASA_B, '150');
    const doc = await docproZMenu(page, ids.b, MASA_B);
    stronaDomyslna(await stronaBezKlikniec(doc), pacjentA);
    await kartyOtwieraneRecznie(page, doc);
  });
});

test('D3 ten sam pacjent: wpisy w kartach DocPro i otwarte karty wracają po F5', async ({ page }) => {
  test.setTimeout(240_000);
  const { start, ids } = await powloka(page);
  await nowaWizyta(start, ids.a, MASA_A, '158');
  const docA = await docproZMenu(page, ids.a, MASA_A);
  const wpisywane = ['infectionSelect', 'fluBrand', 'htnSbp', 'htnDbp'];
  await otworzKarte(docA, '#toggleFluTherapy', '#fluCard');
  await wpiszPola(docA, ['infectionSelect', 'fluBrand']);
  await otworzKarte(docA, '#toggleHypertensionTherapy', '#hypertensionCard');
  await wpiszPola(docA, ['htnSbp', 'htnDbp']);
  const przedF5 = await wartosciPol(docA, wpisywane);
  expect(przedF5).toEqual(Object.fromEntries(wpisywane.map(id => [id, WPISY_A[id]])));
  await expect.poll(() => docA.evaluate(() => {
    const stan = window.VildaPersistence.readDocproUi();
    return { patientId: stan?.patientId ?? null, fluOpen: stan?.ui?.fluOpen ?? null, hypertensionOpen: stan?.ui?.hypertensionOpen ?? null };
  }), { timeout: 10_000 }).toEqual({ patientId: ids.a, fluOpen: true, hypertensionOpen: true });
  await expect.poll(async () => (await kopiaRobocza(docA)).byId.sort(), { timeout: 15_000 }).toEqual([...wpisywane].sort());

  await page.reload({ waitUntil: 'load' });
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await docproGotowe(doc, ids.a, MASA_A);
  expect((await otwarteKarty(doc)).sort(), 'karty tego samego pacjenta wracają otwarte po F5').toEqual(['fluCard', 'hypertensionCard']);
  expect(await wartosciPol(doc, wpisywane), 'wpisy tego samego pacjenta wracają po F5').toEqual(przedF5);
});
