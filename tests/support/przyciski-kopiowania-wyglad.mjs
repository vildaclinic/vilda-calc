import { expect } from '@playwright/test';
import { openAnonymousForm } from './gabinet-visit-navigation.mjs';
import { createFictionalAccount, fictionalPatient, loadPatient } from './centile-live-fixture.mjs';
import { createWorkspacePatient } from './gabinet-patient-fixture.mjs';
import { openPatientDocuments, selectDocumentSection } from './patient-documents-ui.mjs';
import { otworzPakiet } from './lab-pakiet-dane.mjs';
import { czekajNaOdtworzenieSesji } from './sesja-czekanie.mjs';

// P-KOPIUJ-WYGLAD (decyzja właściciela 2026-12-02): „żeby w aplikacji zawsze przyciski służące
// do kopiowania jakichś podsumowań były podobne”. Wzorzec to „Skopiuj podsumowanie wyników”
// z zakładki Status karty pacjenta; wspólny wygląd daje para klas
// `vilda-auth-btn vilda-copy-summary-btn` (vilda_chrome.css). Kontekst może zmienić UKŁAD
// (szerokość, marginesy, wysokość, wcięcia, rozmiar pisma w kaflu) — nigdy barw, obrysu,
// zaokrąglenia ani cienia.
//
// Sposób sprawdzenia: w TYM SAMYM dokumencie co prawdziwy przycisk stawiamy goły przycisk
// z samą parą klas i porównujemy wyliczony wygląd obu. Goły przycisk nie ma kontekstu, więc
// każda reguła karty, okna albo skórki, która przemalowałaby prawdziwy przycisk, wyjdzie jako
// różnica. Wartości gołego przycisku sprawdza osobno WZORZEC_* — inaczej zmiana wspólnej
// reguły „przeszłaby” wszędzie naraz.

// Wygląd bez układu: barwy, obrys, zaokrąglenie, cień, grubość pisma, tło obrazkowe,
// rozmycie tła i animacja (dawny obracający się obrys „Podsumowania wyników”).
export function wyglad(locator) {
  return locator.evaluate((b) => {
    const s = getComputedStyle(b);
    return {
      tlo: s.backgroundColor,
      tloObraz: s.backgroundImage,
      kolor: s.color,
      obrys: ['Top', 'Right', 'Bottom', 'Left'].map((k) => `${s[`border${k}Width`]} ${s[`border${k}Style`]} ${s[`border${k}Color`]}`),
      zaokraglenie: [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius],
      cien: s.boxShadow,
      waga: s.fontWeight,
      rozmycieTla: s.backdropFilter,
      animacja: s.animationName,
      wielkoscLiter: s.textTransform,
    };
  });
}

// Goły przycisk z samą parą klas, w tym samym dokumencie; usuwany od razu po pomiarze.
async function wzorzec(scope) {
  const id = 'e2eWzorzecKopiowania';
  await scope.evaluate((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = i;
    b.className = 'vilda-auth-btn vilda-copy-summary-btn';
    b.textContent = 'Wzorzec';
    document.body.appendChild(b);
  }, id);
  const wynik = await wyglad(scope.locator(`#${id}`));
  await scope.evaluate((i) => document.getElementById(i).remove(), id);
  return wynik;
}

// Wartości wzorca (vilda_chrome.css). Grubość obrysu bez liczby: 1.5px Chromium zaokrągla
// zależnie od gęstości pikseli ekranu, a porównanie z gołym przyciskiem i tak ją sprawdza.
const WZORZEC_KOMPUTER = {
  tlo: 'rgb(237, 233, 254)', kolor: 'rgb(91, 33, 182)', obrysKolor: 'rgb(196, 181, 253)', cien: 'rgba(124, 58, 237, 0.2) 0px 3px 10px 0px',
};
const WZORZEC_DOTYK = {
  tlo: 'rgb(245, 243, 255)', kolor: 'rgb(109, 40, 217)', obrysKolor: 'rgb(221, 214, 254)', cien: 'none',
};

export async function sprawdzWzorzec(scope, dotyk) {
  const w = await wzorzec(scope);
  const oczekiwany = dotyk ? WZORZEC_DOTYK : WZORZEC_KOMPUTER;
  expect(w.tlo, 'tło wzorca').toBe(oczekiwany.tlo);
  expect(w.kolor, 'kolor pisma wzorca').toBe(oczekiwany.kolor);
  for (const bok of w.obrys) expect(bok, 'obrys wzorca').toMatch(new RegExp(`^[\\d.]+px solid ${oczekiwany.obrysKolor.replace(/[()]/g, '\\$&')}$`));
  expect(w.zaokraglenie, 'zaokrąglenie wzorca').toEqual(['14px', '14px', '14px', '14px']);
  expect(w.cien, 'cień wzorca').toBe(oczekiwany.cien);
  expect(w.waga, 'grubość pisma wzorca').toBe('650');
  expect(w.tloObraz, 'wzorzec bez gradientu').toBe('none');
  expect(w.rozmycieTla, 'wzorzec bez szkła').toBe('none');
  expect(w.animacja, 'wzorzec bez animacji').toBe('none');
  return w;
}

// Prawdziwy przycisk: widoczny, z parą klas i z wyglądem gołego wzorca z tego samego dokumentu.
// Kursor odsuwamy w róg, bo przycisk pod kursorem ma inne tło (:hover); expect.poll przeczekuje
// przejście tła (0,15 s) po otwarciu karty albo okna.
export async function sprawdzPrzycisk(page, scope, locator, opis) {
  await expect(locator, `${opis}: widoczny`).toBeVisible();
  await expect(locator, `${opis}: wspólna para klas`).toHaveClass(/(^|\s)vilda-auth-btn(\s|$)/);
  await expect(locator, `${opis}: wspólna para klas`).toHaveClass(/(^|\s)vilda-copy-summary-btn(\s|$)/);
  await locator.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const w = await wzorzec(scope);
  await expect.poll(() => wyglad(locator), { message: `${opis}: wygląd jak „Skopiuj podsumowanie wyników” w karcie pacjenta` }).toEqual(w);
}

// Układ nadany przez kontekst: przycisk na całą szerokość pola treści rodzica (±1 px). Wspólne
// width:auto!important nie może cofnąć szerokości, którą przycisk miał przed ujednoliceniem.
export async function pelnaSzerokosc(locator, opis) {
  const { szer, rodzic } = await locator.evaluate((b) => {
    const s = getComputedStyle(b.parentElement);
    const p = b.parentElement.getBoundingClientRect();
    return { szer: b.getBoundingClientRect().width, rodzic: p.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) };
  });
  expect(Math.abs(szer - rodzic), `${opis}: na całą szerokość (${Math.round(szer)} z ${Math.round(rodzic)} px)`).toBeLessThanOrEqual(1);
}

const ZGODA = () => {
  try {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
  } catch (_) { /* brak storage — pomiń */ }
};

// „Podsumowanie wyników” w klasycznym widoku stoi tylko w trybie PRO wyników (przełącznik nad wynikami).
async function trybProWynikow(page) {
  await page.waitForFunction(() => {
    const pro = document.getElementById('resultsModeToggle');
    if (!pro) return false;
    if (!pro.checked) {
      pro.checked = true;
      pro.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return window.professionalMode === true;
  });
}

const zablokujSiec = (page) => page.route(
  (url) => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol),
  (route) => route.abort(),
);

// Wzorzec: zakładka Status karty pacjenta (terminarz) — fikcyjny sejf i fikcyjny pacjent.
export async function kartaPacjenta(page, dotyk) {
  await zablokujSiec(page);
  await page.addInitScript(ZGODA);
  await page.goto('/terminarz.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async () => window.VildaVault.createUser('E2e#Wzorzec!Kopiuj26', { label: 'e2e', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaVault.isUnlocked() && window.VildaAuthUI);
  const id = await page.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Testowy Wzorzec', user: { lastName: 'Testowy', firstName: 'Wzorzec', sex: 'M', age: 9, ageMonths: 3, height: 126, weight: 24 },
  }, { dedup: false })).patientId);
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid), id);
  await sprawdzWzorzec(page, dotyk);
  await sprawdzPrzycisk(page, page, page.getByRole('button', { name: 'Skopiuj podsumowanie wyników', exact: true }), 'Status karty pacjenta');
}

// docpro: karty leczenia (antybiotyk, grypa, ospa, otyłość, GH/IGF-1, B.64). „Podsumowanie wyników”
// docpro trzyma w starym bloku #results, który przy nowym podsumowaniu (karta z zakładkami
// „Podsumowanie” i „Siatka centylowa”) stoi ukryty — ten przycisk sprawdza klasyczny kalkulator.
export async function kartyDocpro(page, dotyk) {
  await zablokujSiec(page);
  await createFictionalAccount(page, {});
  // Okno „Moduł profesjonalny” wyskakuje po chwili od wejścia na stronę — potwierdzamy je, kiedykolwiek przesłoni kartę.
  await page.addLocatorHandler(page.locator('#professionalConfirmBtn'), (potwierdz) => potwierdz.click());
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaB64ChecklistUI) && document.getElementById('toggleAbxTherapy'));
  await page.locator('#age').fill('13');
  await page.locator('#sex').selectOption('M');
  await page.locator('#weight').fill('46');
  await page.locator('#height').fill('158');
  await page.locator('#height').blur();
  await sprawdzWzorzec(page, dotyk);
  const otworz = async (przelacznik, karta) => {
    if (!await page.locator(karta).isVisible()) await page.locator(przelacznik).click();
    await expect(page.locator(karta)).toBeVisible();
  };
  const przycisk = (sel, opis) => sprawdzPrzycisk(page, page, page.locator(sel), opis);

  await otworz('#toggleAbxTherapy', '#antibioticTherapyCard');
  await page.locator('#abxIndication').selectOption('pneumonia_child');
  await page.locator('#abxDrug').selectOption({ index: 1 });
  const formy = await page.locator('#abxForm option').count();
  await page.locator('#abxForm').selectOption({ index: formy - 1 });
  await page.locator('#abxDuration').fill('9');
  await page.locator('#abxDuration').press('Tab');
  await przycisk('#abxCopyRec', 'antybiotykoterapia: „Zalecenia do wklejenia”');
  // Na telefonie (do 600 px) przyciski kart docpro zajmują całą szerokość karty — jak przed ujednoliceniem.
  const telefon = page.viewportSize().width <= 600;
  if (telefon) await pelnaSzerokosc(page.locator('#abxCopyRec'), 'antybiotykoterapia na telefonie');

  await otworz('#toggleFluTherapy', '#fluCard');
  await page.locator('#infectionSelect').selectOption('grypa');
  await page.locator('#fluBrand').selectOption('Ebilfumin');
  await przycisk('#fluCopyRec', 'grypa: „Zalecenia do wklejenia”');
  if (telefon) await pelnaSzerokosc(page.locator('#fluCopyRec'), 'grypa na telefonie');
  await page.locator('#infectionSelect').selectOption({ index: 2 });
  await przycisk('#varCopyRec', 'ospa wietrzna: „Zalecenia do wklejenia”');
  if (telefon) await pelnaSzerokosc(page.locator('#varCopyRec'), 'ospa wietrzna na telefonie');

  await otworz('#toggleObesityTherapy', '#obesityCard');
  const substancje = await page.locator('#obesitySubstance option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  await page.locator('#obesitySubstance').selectOption(substancje[0]);
  const preparaty = await page.locator('#obesityBrand option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  await page.locator('#obesityBrand').selectOption(preparaty[0]);
  await przycisk('#obesityCopyRec', 'leczenie otyłości: „Kopiuj zalecenia”');

  await otworz('#toggleIgfTests', '#ghIgfTherapyCard');
  await przycisk('#copy90days', 'GH: „Wydanie leku na 90 dni”');
  await przycisk('#copy180days', 'GH: „Wydanie leku na 180 dni”');
  await pelnaSzerokosc(page.locator('#copy90days'), 'GH: „Wydanie leku na 90 dni”');

  await otworz('#toggleSgaBirth', '#sgaBirthCard');
  await przycisk('#copyB64ChecklistBtn', 'SGA: „Kopiuj ściągę B.64”');
  if (telefon) await pelnaSzerokosc(page.locator('#copyB64ChecklistBtn'), 'SGA: „Kopiuj ściągę B.64” na telefonie');
}

// Nowy Gabinet (konto PRO): kafel „Podsumowanie wyników”, „Kopiuj zalecenia” w oknie diety,
// kafle „Kopiuj podsumowanie” i „Kopiuj opis pacjenta” w Dokumentach i przycisk kopiowania opisu.
export async function nowyGabinet(page, dotyk) {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
  const dane = fictionalPatient({ firstName: 'Dietetyczny', age: 13, sex: 'M', height: 155, weight: 75 });
  const { frame, id } = await createWorkspacePatient(page, dane, { shell: false });
  await loadPatient(frame, id, 'restore');
  await frame.waitForFunction(() => !window.__vildaPersistRestoring
    && !VildaDataImportExport.isMainSessionRestorePending() && !VildaDobAge.restorePending());
  await sprawdzWzorzec(frame, dotyk);
  await sprawdzPrzycisk(page, frame, frame.locator('#metabolicSummaryBtn'), 'Gabinet: kafel „Podsumowanie wyników”');
  // Kontekst zmienia tylko układ: kafel zostaje kaflem — tej samej wysokości i szerokości co sąsiedni „Wyczyść”.
  const kafel = await frame.locator('#metabolicSummaryBtn').boundingBox();
  const sasiad = await frame.locator('#clearAllDataBtn').boundingBox();
  expect(Math.abs(kafel.height - sasiad.height), 'kafel „Podsumowanie wyników” tej samej wysokości co „Wyczyść”').toBeLessThanOrEqual(1);
  expect(Math.abs(kafel.width - sasiad.width), 'kafel „Podsumowanie wyników” tej samej szerokości co „Wyczyść”').toBeLessThanOrEqual(1);

  await frame.locator('[data-home-diet-open="energy"]').click();
  const dieta = frame.getByRole('dialog', { name: 'Zalecenia dietetyczne', exact: true });
  await expect(dieta).toBeVisible();
  await dieta.getByRole('tab', { name: 'Zalecenia dla pacjenta', exact: true }).click();
  await dieta.locator('#vhomeDietPrepareReport').click();
  await expect(dieta.locator('#vhomeDietEnergy')).toBeVisible();
  await sprawdzPrzycisk(page, frame, dieta.getByRole('button', { name: 'Kopiuj zalecenia', exact: true }), 'Gabinet, dieta: „Kopiuj zalecenia”');
  await page.keyboard.press('Escape');
  await expect(dieta).toBeHidden();

  const dokumenty = await openPatientDocuments(page);
  await sprawdzPrzycisk(page, frame, dokumenty.locator('[data-patient-documents-summary]'), 'Dokumenty: kafel „Kopiuj podsumowanie”');
  await sprawdzPrzycisk(page, frame, dokumenty.locator('[data-patient-documents-description]'), 'Dokumenty: kafel „Kopiuj opis pacjenta”');
  await selectDocumentSection(dokumenty, 'description');
  await sprawdzPrzycisk(page, frame, dokumenty.locator('[data-patient-documents-copy]'), 'Dokumenty, opis pacjenta: przycisk kopiowania');
}

// Klasyczny kalkulator (gość): „Podsumowanie wyników”, „Kopiuj zalecenia energetyczne” i epikryza.
async function daneKalkulatora(page) {
  await page.locator('#sex').selectOption('M');
  await page.locator('#age').fill('12');
  await page.locator('#height').fill('150');
  await page.locator('#weight').fill('62');
  await page.locator('#weight').blur();
}

export async function klasycznyKalkulator(page, dotyk) {
  await page.addInitScript(ZGODA);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.VildaEpicrisisUI));
  await czekajNaOdtworzenieSesji(page);
  await daneKalkulatora(page);
  await trybProWynikow(page);
  await sprawdzWzorzec(page, dotyk);
  await sprawdzPrzycisk(page, page, page.locator('#metabolicSummaryBtn'), 'kalkulator: „Podsumowanie wyników”');
  await pelnaSzerokosc(page.locator('#metabolicSummaryBtn'), 'kalkulator: „Podsumowanie wyników”');

  await page.locator('#dietRecommendationsBtn').click();
  await page.locator('#generateEnergyDietBtn').click();
  await sprawdzPrzycisk(page, page, page.locator('[data-diet-copy-result="energy"]'), 'kalkulator: „Kopiuj zalecenia energetyczne”');

  let komunikat;
  page.once('dialog', async dialog => {
    komunikat = dialog.message();
    await dialog.dismiss();
  });
  expect(await page.evaluate(() => window.VildaEpicrisisUI.show())).toBe(false);
  expect(komunikat).toMatch(/wymaga potwierdzonego planu PRO/);
  await expect(page.getByRole('dialog', { name: 'Generator epikryzy' })).toHaveCount(0);
}

export async function epikryzaPro(page, dotyk) {
  await createFictionalAccount(page, { pro: true, waitForAccountReadyBeforeReload: true });
  await openAnonymousForm(page);
  await daneKalkulatora(page);
  await sprawdzWzorzec(page, dotyk);
  expect(await page.evaluate(() => window.VildaEpicrisisUI.show())).toBe(true);
  await expect(page.getByRole('dialog', { name: 'Generator epikryzy' })).toBeVisible();
  const generuj = page.getByRole('button', { name: /Generuj epikryz/ });
  for (let krok = 0; krok < 12 && !await generuj.isVisible(); krok++) {
    await page.getByRole('button', { name: 'Dalej →' }).click();
  }
  await generuj.click();
  await sprawdzPrzycisk(page, page, page.getByRole('button', { name: 'Kopiuj tekst', exact: true }), 'epikryza: „Kopiuj tekst”');
}

// Przelicznik jednostek: „Kopiuj wyniki” w pakiecie badań (strona bez vilda_auth_ui.css).
export async function pakietBadan(page, dotyk) {
  await otworzPakiet(page);
  await page.locator('#labPkgValue-tsh').fill('6,8');
  await sprawdzWzorzec(page, dotyk);
  await sprawdzPrzycisk(page, page, page.locator('#labPkgCopy'), 'pakiet badań: „Kopiuj wyniki”');
  await pelnaSzerokosc(page.locator('#labPkgCopy'), 'pakiet badań: „Kopiuj wyniki”');
}
