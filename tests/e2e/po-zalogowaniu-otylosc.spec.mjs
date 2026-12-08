import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// „Leczenie otyłości” w DocPro po zimnym dokumencie (#1217) — PRAWDZIWA strona docpro.html, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja (F5, przejście
// na stronę) zaczyna nowy dokument ZABLOKOWANY i bez pacjenta: moduły startują na pustym formularzu
// (wiek pusty, płeć domyślna „M”, brak pacjenta karty). Dopiero po zalogowaniu lekarza aplikacja
// odtwarza pracę karty: vilda:tab-work-restored ustawia pacjenta karty, a pola formularza wypełnia
// później odroczone odtworzenie sesji głównej, zakończone zdarzeniem vilda:main-session-restored.
// Nie ma przy tym vilda:patient-loaded ani vilda:state-restored, a odtworzenie wpisuje wiek, masę
// i wzrost bez zdarzeń input/change. Na audyt pacjent i pola były w dokumencie od początku.
//
// Ten plik przypina zachowanie z audyt po zimnym zalogowaniu:
//
//   1. obesity_therapy.js — lista „Substancja czynna” 9-letniej pacjentki jest podzielona według
//      wieku („✅ Zgodne z ChPL” / „⚠️ Poza ChPL dla tego wieku”) i ma dopiski „— ChPL od N r.ż.”.
//      Bez poprawki zostawała płaska lista zbudowana przy pustym wieku zablokowanego dokumentu.
//   2. obesity_therapy_monitor.js — BMI-SDS w tabeli liczy się z siatki dziewcząt także u pacjentki
//      bez dziennika leczenia. Odtworzenie sesji rysuje tabelę, zanim ustawi płeć, więc bez poprawki
//      zostawał BMI-SDS z siatki chłopców (płeć „M” zablokowanego dokumentu).
//   3. obesity_therapy_monitor.js — monitor pracuje na dzienniku leczenia: widać wpis „od pacjenta”
//      dopisany w Karcie, a usunięcie punktu w monitorze zapisuje wersję „usunięty” w dzienniku
//      (komunikat „Zapisano w dzienniku leczenia…”) i punkt nie wraca po „Zapisz dane” i kolejnym F5.
//      Bez poprawki monitor zostawał przy kopii z sesji (bez wpisu z Karty), nie pisał do dziennika,
//      a usunięty punkt wracał po zapisie i F5.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa te błędy
// kolejności zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie.
// Poprawki tylko przeliczają widok i ponownie czytają dziennik po odtworzeniu sesji głównej: nie zapisują
// niczego (ani wizyty w sejfie, ani dziennika), nie wczytują innego pacjenta i nie otwierają okien. Bez dziennika
// formularz zostaje „zapisany”; z dziennikiem lista monitora staje się jego projekcją (z wpisem z Karty), więc
// wskaźnik pokazuje zmiany do zapisania — jak na audyt, gdy odczyt dziennika kończy się po odtworzeniu sesji.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T12:00:00Z' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 5000;
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const PUNKT = (id, type, dateISO, ageYears, ageMonths, weight, height) => ({
  id, type, dateISO, ageYears, ageMonths, weight, height,
  bmi: +(weight / Math.pow(height / 100, 2)).toFixed(1), drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.',
});
// Dziewczynka 9 l. 0 mies. w chwili testu (2026-11-18): semaglutyd jest u niej poza ChPL (od 12 r.ż.).
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Otylia Monitorowa',
  user: { lastName: 'Fikcyjna', firstName: 'Otylia Monitorowa', sex: 'F', age: 9, ageMonths: 0, dobISO: '2017-11-10', height: 138, weight: 44.5 },
  obesityTherapyPoints: [
    PUNKT('p-start', 'start', '2026-05-12', 8, 6, 46, 135),
    PUNKT('p-sie', 'continue', '2026-08-11', 8, 9, 45.4, 137),
  ],
};
const ZAPISANO_W_DZIENNIKU = 'Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.';
const USUNAC = 'Usunąć ten punkt leczenia?';

async function zalozIWczytaj(owner, rekord) {
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);
  await loadPatient(owner, patientId, 'restore');
  return patientId;
}

/** Wpis „od pacjenta” zapisany w dzienniku tak, jak robi to okno „+ Kontynuacja” w Karcie pacjenta. */
async function wpisOdPacjenta(page, patientId, dane) {
  await page.evaluate(async ({ id, d }) => {
    const D = window.VildaDziennikOtylosci;
    const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const plan = D.planNowego(await D.wczytaj(id, migawka), id, d);
    await D.zapisz(id, plan.wersje);
  }, { id: patientId, d: dane });
}

// F5, kilka sekund na zablokowanym dokumencie, potem logowanie tego samego fikcyjnego konta.
async function przeladujIZaloguj(page) {
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    // Zablokowany dokument nie zna pacjenta.
    expect(await pacjentKarty(page)).toBeNull();
  });
  await readyClearPage(page);
}

async function otworzKarteOtylosci(page) {
  const karta = page.locator('#obesityCard');
  await expect.poll(async () => {
    if (await karta.isVisible()) return true;
    const przelacznik = page.locator('#toggleObesityTherapy');
    if (await przelacznik.isVisible()) await przelacznik.click();
    return karta.isVisible();
  }, { timeout: 20_000 }).toBe(true);
}

const pacjentKarty = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const imieWFormularzu = page => page.evaluate(() => document.getElementById('name')?.value ?? null);
const decyzjaZapisu = page => page.evaluate(() => {
  const d = window.VildaSaveStatusIndicator.getCurrentDecision();
  return { ready: d.ready, state: d.state };
});
const substancje = page => page.evaluate(() => {
  const lista = document.getElementById('obesitySubstance');
  return [...lista.querySelectorAll('optgroup')].map(g => [g.label, [...g.querySelectorAll('option')].map(o => o.textContent)]);
});
const punkty = page => page.evaluate(() => (window.obesityTherapyPoints || []).map(p => [p.type, p.dateISO, p.weight, p.weightSource || null]));
// Ile zapisów wizyty ma pacjent w sejfie i ile punktów leczenia ma ostatni z nich.
const zapisWSejfie = (page, patientId) => page.evaluate(async id => {
  const rekord = await window.VildaVault.getPatient(id);
  return { zapisy: rekord.snapshots.length, punkty: (rekord.snapshots[0].payload.obesityTherapyPoints || []).length };
}, patientId);
const notatkiDziennika = (page, patientId) => page.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id))
  .filter(n => n.category === 'leczenie-otylosci').map(n => n.title).sort(), patientId);
// Kolumna „BMI-SDS” wiersza tabeli monitora (po dacie wizyty).
const bmiSds = (page, data) => page.locator('#obesityTherapyTableWrap tr', { hasText: data }).locator('td').nth(5);
// Oczekiwany BMI-SDS punktu z silnika VildaBmi — ta sama droga i to samo źródło siatki co monitor — w formacie tabeli.
const sdsZSilnika = (page, plec, punkt) => page.evaluate(({ plec, punkt }) => {
  const zrodlo = typeof window.advHistoryGetPreferredSource === 'function' ? window.advHistoryGetPreferredSource()
    : window.bmiSource ? String(window.bmiSource).toUpperCase() : 'OLAF';
  const { sds } = window.VildaBmi.policz({ bmi: punkt.weight / Math.pow(punkt.height / 100, 2), plec,
    wiekMies: punkt.ageYears * 12 + punkt.ageMonths, zrodlo });
  const tekst = Math.abs(sds).toFixed(2);
  return (parseFloat(tekst) === 0 ? '' : sds > 0 ? '+' : '−') + tekst.replace('.', ',');
}, { plec, punkt });
// Każdy punkt pacjentki ma w tabeli BMI-SDS z siatki dziewcząt (siatka chłopców daje tu inne liczby).
async function bmiSdsDziewczynki(page) {
  for (const punkt of PACJENTKA.obesityTherapyPoints) {
    const data = punkt.dateISO.split('-').reverse().join('.');
    const [dziewczynki, chlopcy] = [await sdsZSilnika(page, 'F', punkt), await sdsZSilnika(page, 'M', punkt)];
    expect(dziewczynki, `siatki dziewcząt i chłopców różnią się dla ${data}`).not.toBe(chlopcy);
    await expect(bmiSds(page, data), `BMI-SDS ${data}`).toHaveText(dziewczynki);
  }
}

test('pacjentka bez dziennika leczenia po zimnym zalogowaniu: substancje czynne według ChPL dla wieku i BMI-SDS z siatki dziewcząt, jak na audyt', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { path: '/docpro.html', pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);
  okna.length = 0;

  await przeladujIZaloguj(page);
  expect(await pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => imieWFormularzu(page), { timeout: 15_000 }).toBe('Fikcyjna Otylia Monitorowa');
  await expect(page.locator('#age')).toHaveValue('9');

  await otworzKarteOtylosci(page);
  await page.locator('#obesityTabRecBtn').click();
  await expect(page.locator('#obesitySubstance')).toBeVisible();
  // Liraglutyd jest zgodny z ChPL w tym wieku; semaglutyd (od 12 r.ż.), naltrekson z bupropionem i tirzepatyd (od 18 r.ż.) — nie.
  await expect.poll(() => substancje(page), { timeout: 10_000 }).toEqual([
    ['✅ Zgodne z ChPL', [expect.stringMatching(/^Liraglutyd \(agonista receptora GLP.1\)$/u)]],
    ['⚠️ Poza ChPL dla tego wieku', [
      expect.stringMatching(/^Semaglutyd \(agonista receptora GLP.1\) — ChPL od 12 r\.ż\.$/u),
      'Naltrekson + bupropion — ChPL od 18 r.ż.',
      expect.stringMatching(/^Tirzepatyd \(agonista receptorów GIP\/GLP.1\) — ChPL od 18 r\.ż\.$/u),
    ]],
  ]);

  // Pacjentka bez dziennika leczenia: monitor zostaje przy punktach z zapisu wizyty, a BMI-SDS liczy się
  // z siatki dziewcząt (Włączenie 12.05.2026: +2,25; siatka chłopców dałaby +2,09).
  await page.locator('#obesityTabMonBtn').click();
  await expect(page.locator('#obesityMonitorSection')).toBeVisible();
  expect(await punkty(page)).toEqual([['start', '2026-05-12', 46, null], ['continue', '2026-08-11', 45.4, null]]);
  await expect(bmiSds(page, '12.05.2026')).toHaveText('+2,25');
  await bmiSdsDziewczynki(page);

  // Przeliczenie listy i tabeli niczego nie zapisuje ani nie oznacza jako zmienione.
  await page.waitForTimeout(2000);
  expect(await decyzjaZapisu(page)).toEqual({ ready: true, state: 'saved' });
  expect(await pacjentKarty(page)).toBe(patientId);
  expect(okna).toEqual([]);
});

test('monitor leczenia otyłości po zimnym zalogowaniu: dziennik z Karty, BMI-SDS dziewczynki, usunięcie zapisane w dzienniku i trwałe po F5', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => {
    // Pytanie przeglądarki przy opuszczaniu strony przepuszczamy, żeby F5 doszło do skutku (niżej, dlaczego się pojawia).
    if (dialog.type() === 'beforeunload') { dialog.accept().catch(() => {}); return; }
    okna.push(dialog.message());
    (dialog.message() === USUNAC ? dialog.accept() : dialog.dismiss()).catch(() => {});
  });
  const { owner } = await openFictionalClearAccount(page, context, { path: '/docpro.html', pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);
  await wpisOdPacjenta(page, patientId, {
    type: 'continue', dateISO: '2026-10-20', ageYears: 8, ageMonths: 11, weight: 44.2, weightSource: 'pacjent', drug: WEGOVY, dose: '2,4 mg / tydz.',
  });
  const notatkiPrzed = [
    'Leczenie otyłości — Kontynuacja 11.08.2026', 'Leczenie otyłości — Kontynuacja 20.10.2026', 'Leczenie otyłości — Włączenie 12.05.2026',
  ];
  expect(await notatkiDziennika(page, patientId)).toEqual(notatkiPrzed);
  const zapisPrzed = await zapisWSejfie(page, patientId);
  expect(zapisPrzed.punkty).toBe(2);
  okna.length = 0;

  await przeladujIZaloguj(page);
  expect(await pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => imieWFormularzu(page), { timeout: 15_000 }).toBe('Fikcyjna Otylia Monitorowa');
  await expect(page.locator('#sex')).toHaveValue('F');

  // Monitor na dzienniku leczenia: wpis „od pacjenta” z Karty jest na liście, ze źródłem.
  await expect.poll(() => punkty(page), { timeout: 15_000 }).toEqual([
    ['start', '2026-05-12', 46, 'gabinet'], ['continue', '2026-08-11', 45.4, 'gabinet'], ['continue', '2026-10-20', 44.2, 'pacjent'],
  ]);
  // Odczyt dziennika niczego nie zapisuje: zapis wizyty w sejfie i dziennik bez zmian. Lista formularza wizyty
  // ma teraz wpis z Karty, którego nie ma w ostatnim zapisie wizyty, więc wskaźnik pokazuje zmiany do zapisania —
  // tak samo na audyt, gdy odczyt dziennika kończy się po odtworzeniu sesji głównej.
  await page.waitForTimeout(2000);
  expect(await zapisWSejfie(page, patientId)).toEqual(zapisPrzed);
  expect(await notatkiDziennika(page, patientId)).toEqual(notatkiPrzed);

  await otworzKarteOtylosci(page);
  if (!(await page.locator('#obesityMonitorSection').isVisible())) await page.locator('#obesityTabMonBtn').click();
  await expect(page.locator('#obesityTherapyTableWrap tr', { hasText: '20.10.2026' })).toContainText('44,2 (pacjent)');
  await bmiSdsDziewczynki(page);

  // Usunięcie punktu w monitorze to wersja „usunięty” w dzienniku leczenia.
  const id = await page.evaluate(() => String(window.obesityTherapyPoints.find(p => p.dateISO === '2026-08-11').id));
  await page.locator(`#obesityTherapyTableWrap button.obm-del[data-id="${id}"]`).click();
  await expect(page.locator('#obesityTherapyActionMsg')).toHaveText(ZAPISANO_W_DZIENNIKU);
  expect(await notatkiDziennika(page, patientId)).toEqual([
    'Leczenie otyłości — Kontynuacja 11.08.2026', 'Leczenie otyłości — Kontynuacja 11.08.2026 (usunięty)',
    'Leczenie otyłości — Kontynuacja 20.10.2026', 'Leczenie otyłości — Włączenie 12.05.2026',
  ]);
  const poUsunieciu = [['start', '2026-05-12', 46, 'gabinet'], ['continue', '2026-10-20', 44.2, 'pacjent']];
  expect(await punkty(page)).toEqual(poUsunieciu);

  // „Zapisz dane” i kolejne F5: usunięty punkt nie wraca. (Po zapisie z projekcją dziennika wskaźnik znów pokazuje
  // zmiany i przeglądarka pyta przy F5 — tak samo na audyt i na tej gałęzi bez poprawki; tego plik nie przypina.)
  expect(await page.evaluate(async () => (await window.VildaDataImportExport.saveUserDataWithReceipt())?.saved)).toBe(true);
  await przeladujIZaloguj(page);
  expect(await pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => punkty(page), { timeout: 15_000 }).toEqual(poUsunieciu);
  await page.waitForTimeout(3000);
  expect(await punkty(page)).toEqual(poUsunieciu);
  expect(await notatkiDziennika(page, patientId)).toEqual([
    'Leczenie otyłości — Kontynuacja 11.08.2026', 'Leczenie otyłości — Kontynuacja 11.08.2026 (usunięty)',
    'Leczenie otyłości — Kontynuacja 20.10.2026', 'Leczenie otyłości — Włączenie 12.05.2026',
  ]);
  // Jedyne okno to potwierdzenie usunięcia klikniętego przez lekarza.
  expect(okna).toEqual([USUNAC]);
});
