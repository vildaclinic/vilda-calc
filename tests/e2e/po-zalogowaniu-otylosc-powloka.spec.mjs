import { expect, test } from '../support/test-czas.mjs';
import {
  createFictionalVault, FICTIONAL_VAULT_PASSWORD, fictionalPatient, loadPatient, shellFrame, useSavedFixturePlan,
} from '../support/centile-live-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// „Leczenie otyłości” w ramce DocPro powłoki (app.html) po #1217 — PRAWDZIWA powłoka, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. F5 zaczyna nowy dokument ZABLOKOWANY i bez
// pacjenta; po zalogowaniu lekarza vilda:tab-work-restored ustawia pacjenta karty, a pola formularza wypełnia
// odroczone odtworzenie sesji głównej, zakończone vilda:main-session-restored (bez vilda:patient-loaded).
// obesity_therapy_monitor.js rysuje wtedy tabelę od nowa (płeć z odtworzenia) i czyta dziennik leczenia.
//
// To samo zdarzenie vilda:main-session-restored wysyła jednak KAŻDE odtworzenie sesji głównej, także przy każdym
// przejściu Start → DocPro w zalogowanej powłoce. Ten plik przypina zachowanie z audyt w obu drogach:
//
//   1. Ciepła powłoka: pacjentka z wpisem „od pacjenta” w dzienniku (dopisanym w Karcie przed wczytaniem)
//      wczytana na Start, potem DocPro. Monitor zostaje przy liście z zapisu wizyty, formularz zostaje
//      „zapisany”. Przejścia Start → DocPro nie czytają dziennika, także gdy w Karcie przybył kolejny wpis.
//      Gdy monitor czytał dziennik przy każdym przejściu, lista dostawała wpisy z Karty, a wskaźnik pokazywał
//      „Niezapisane zmiany”.
//   2. Zimna ramka: F5 na app.html#/docpro, 5 s na zablokowanym dokumencie, zalogowanie. Ramka DocPro liczy
//      BMI-SDS z siatki dziewcząt, ma listę substancji według ChPL dla wieku i czyta dziennik leczenia (wpis
//      z Karty na liście) — jak na audyt przy starcie dokumentu. Odczyt niczego nie zapisuje. F5 nie pyta
//      o opuszczenie strony (formularz był zapisany). Kolejne przejście Start → DocPro w zalogowanej już ramce
//      znów nie czyta dziennika.
//
// Dziennik czyta się przy starcie dokumentu i po wczytaniu pacjenta (vilda:patient-loaded) — nie przy samym
// przejściu między ramkami powłoki.
//
// Lista monitora po odczycie dziennika ma wpis z Karty, którego nie ma w ostatnim zapisie wizyty, więc wskaźnik
// pokazuje wtedy zmiany do zapisania — tak samo na audyt po F5 (odczyt dziennika po odtworzeniu sesji). Tego
// plik nie przypina: to osobna decyzja właściciela.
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
  version: 1, name: 'Fikcyjna Otylia Powłokowa',
  user: { lastName: 'Fikcyjna', firstName: 'Otylia Powłokowa', sex: 'F', age: 9, ageMonths: 0, dobISO: '2017-11-10', height: 138, weight: 44.5 },
  obesityTherapyPoints: [
    PUNKT('p-start', 'start', '2026-05-12', 8, 6, 46, 135),
    PUNKT('p-sie', 'continue', '2026-08-11', 8, 9, 45.4, 137),
  ],
};
const DRUGI = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 });
const Z_ZAPISU_WIZYTY = [['start', '2026-05-12', 46, null], ['continue', '2026-08-11', 45.4, null]];
const Z_DZIENNIKA = [
  ['start', '2026-05-12', 46, 'gabinet'], ['continue', '2026-08-11', 45.4, 'gabinet'], ['continue', '2026-10-20', 44.2, 'pacjent'],
];
const NOTATKI = [
  'Leczenie otyłości — Kontynuacja 11.08.2026', 'Leczenie otyłości — Kontynuacja 20.10.2026', 'Leczenie otyłości — Włączenie 12.05.2026',
];

const WPIS_20_10 = { type: 'continue', dateISO: '2026-10-20', ageYears: 8, ageMonths: 11, weight: 44.2, weightSource: 'pacjent', drug: WEGOVY, dose: '2,4 mg / tydz.' };
const WPIS_10_11 = { type: 'continue', dateISO: '2026-11-10', ageYears: 9, ageMonths: 0, weight: 44, weightSource: 'pacjent', drug: WEGOVY, dose: '2,4 mg / tydz.' };
const NOTATKI_Z_10_11 = [...NOTATKI, 'Leczenie otyłości — Kontynuacja 10.11.2026'].sort();

/** Wpis „od pacjenta” zapisany w dzienniku tak, jak robi to okno „+ Kontynuacja” w Karcie pacjenta. */
async function wpisOdPacjenta(frame, patientId, dane) {
  await frame.evaluate(async ({ id, d }) => {
    const D = window.VildaDziennikOtylosci;
    const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    const plan = D.planNowego(await D.wczytaj(id, migawka), id, d);
    await D.zapisz(id, plan.wersje);
  }, { id: patientId, d: dane });
}

// Powłoka z kontem, pacjentką z wpisem z Karty w dzienniku, wczytaną na Start, i otwarta ramka DocPro.
async function powlokaZPacjentkaWDocPro(page) {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: PACJENTKA, b: DRUGI });
  await useSavedFixturePlan(start);
  await wpisOdPacjenta(start, ids.a, WPIS_20_10);
  expect(await notatkiDziennika(start, ids.a)).toEqual(NOTATKI);
  await loadPatient(start, ids.a, 'restore');
  const zapis = await zapisWSejfie(start, ids.a);
  expect(zapis.punkty).toBe(2);
  const doc = await przejdzDoDocPro(page, ids.a);
  return { ids, zapis, doc };
}

async function przejdzDoDocPro(page, patientId) {
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const doc = await shellFrame(page, 'DocPro');
  await doc.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id && window._vildaCurrentPatientId === id, patientId);
  return doc;
}

// Start, opcjonalnie czynność w ramce Start (np. wpis z Karty), i z powrotem DocPro.
async function przejdzStartIDocPro(page, patientId, naStarcie = null) {
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  if (naStarcie) await naStarcie(await shellFrame(page, 'Start'));
  await page.waitForTimeout(1500);
  return przejdzDoDocPro(page, patientId);
}

// Stan zapisu formularza ramki po chwili na ewentualny (asynchroniczny) odczyt dziennika.
async function decyzjaPoChwili(frame) {
  await frame.waitForTimeout(3000);
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  return frame.evaluate(() => {
    const d = window.VildaSaveStatusIndicator.getCurrentDecision();
    return { ready: d.ready, state: d.state };
  });
}

const pacjentKarty = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const punkty = frame => frame.evaluate(() => (window.obesityTherapyPoints || []).map(p => [p.type, p.dateISO, p.weight, p.weightSource || null]));
const substancje = frame => frame.evaluate(() => {
  const lista = document.getElementById('obesitySubstance');
  return [...lista.querySelectorAll('optgroup')].map(g => [g.label, [...g.querySelectorAll('option')].map(o => o.textContent)]);
});
// Ile zapisów wizyty ma pacjentka w sejfie i ile punktów leczenia ma ostatni z nich.
const zapisWSejfie = (frame, patientId) => frame.evaluate(async id => {
  const rekord = await window.VildaVault.getPatient(id);
  return { zapisy: rekord.snapshots.length, punkty: (rekord.snapshots[0].payload.obesityTherapyPoints || []).length };
}, patientId);
const notatkiDziennika = (frame, patientId) => frame.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id))
  .filter(n => n.category === 'leczenie-otylosci').map(n => n.title).sort(), patientId);
// Kolumna „BMI-SDS” wiersza tabeli monitora (po dacie wizyty).
const bmiSds = (frame, data) => frame.locator('#obesityTherapyTableWrap tr', { hasText: data }).locator('td').nth(5);
// Oczekiwany BMI-SDS punktu z silnika VildaBmi — ta sama droga i to samo źródło siatki co monitor — w formacie tabeli.
const sdsZSilnika = (frame, plec, punkt) => frame.evaluate(({ plec, punkt }) => {
  const zrodlo = typeof window.advHistoryGetPreferredSource === 'function' ? window.advHistoryGetPreferredSource()
    : window.bmiSource ? String(window.bmiSource).toUpperCase() : 'OLAF';
  const { sds } = window.VildaBmi.policz({ bmi: punkt.weight / Math.pow(punkt.height / 100, 2), plec,
    wiekMies: punkt.ageYears * 12 + punkt.ageMonths, zrodlo });
  const tekst = Math.abs(sds).toFixed(2);
  return (parseFloat(tekst) === 0 ? '' : sds > 0 ? '+' : '−') + tekst.replace('.', ',');
}, { plec, punkt });
async function bmiSdsDziewczynki(frame) {
  for (const punkt of PACJENTKA.obesityTherapyPoints) {
    const data = punkt.dateISO.split('-').reverse().join('.');
    const [dziewczynki, chlopcy] = [await sdsZSilnika(frame, 'F', punkt), await sdsZSilnika(frame, 'M', punkt)];
    expect(dziewczynki, `siatki dziewcząt i chłopców różnią się dla ${data}`).not.toBe(chlopcy);
    await expect(bmiSds(frame, data), `BMI-SDS ${data}`).toHaveText(dziewczynki);
  }
}

function zbierajOkna(page) {
  const okna = [];
  page.on('dialog', dialog => {
    okna.push(`${dialog.type()}:${dialog.message()}`);
    // Pytanie przy opuszczaniu strony przepuszczamy, żeby F5 doszło do skutku; samo jego pojawienie się jest błędem.
    (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()).catch(() => {});
  });
  return okna;
}

test('powłoka: pacjentka z wpisem z Karty wczytana na Start, potem DocPro i powrót — formularz zostaje zapisany, monitor przy liście z zapisu wizyty, jak na audyt', async ({ page }) => {
  const okna = zbierajOkna(page);
  const { ids, zapis } = await powlokaZPacjentkaWDocPro(page);
  okna.length = 0;
  let doc = await shellFrame(page, 'DocPro');

  expect(await decyzjaPoChwili(doc)).toEqual({ ready: true, state: 'saved' });
  expect(await punkty(doc)).toEqual(Z_ZAPISU_WIZYTY);

  // Każde przejście Start → DocPro odtwarza sesję główną ramki (vilda:main-session-restored). Monitor nie czyta
  // przy tym dziennika, także gdy w Karcie (na Start) przybył kolejny wpis „od pacjenta” — nic się nie zmienia.
  for (let raz = 0; raz < 2; raz += 1) {
    doc = await przejdzStartIDocPro(page, ids.a, raz === 0 ? start => wpisOdPacjenta(start, ids.a, WPIS_10_11) : null);
    expect(await decyzjaPoChwili(doc), `przejście ${raz + 1}`).toEqual({ ready: true, state: 'saved' });
    expect(await punkty(doc), `przejście ${raz + 1}`).toEqual(Z_ZAPISU_WIZYTY);
  }
  expect(await zapisWSejfie(doc, ids.a)).toEqual(zapis);
  expect(await notatkiDziennika(doc, ids.a)).toEqual(NOTATKI_Z_10_11);
  expect(await pacjentKarty(page)).toBe(ids.a);
  expect(okna).toEqual([]);
});

test('powłoka: F5 na DocPro i zalogowanie po 5 s — ramka DocPro czyta dziennik leczenia i liczy BMI-SDS dziewczynki, jak na audyt', async ({ page }) => {
  const okna = zbierajOkna(page);
  const { ids, zapis, doc: ciepla } = await powlokaZPacjentkaWDocPro(page);
  okna.length = 0;
  // Przed F5 formularz jest zapisany, więc przeglądarka nie pyta o opuszczenie strony.
  expect(await decyzjaPoChwili(ciepla)).toEqual({ ready: true, state: 'saved' });

  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    // Zablokowany dokument nie zna pacjenta.
    expect(await pacjentKarty(page)).toBeNull();
  });
  expect(await pacjentKarty(page)).toBe(ids.a);
  let doc = await shellFrame(page, 'DocPro');
  await expect.poll(() => doc.evaluate(() => document.getElementById('name')?.value ?? null), { timeout: 20_000 }).toBe('Fikcyjna Otylia Powłokowa');
  await expect(doc.locator('#sex')).toHaveValue('F');

  // Monitor na dzienniku leczenia: wpis „od pacjenta” z Karty jest na liście, ze źródłem; BMI-SDS z siatki dziewcząt.
  await expect.poll(() => punkty(doc), { timeout: 15_000 }).toEqual(Z_DZIENNIKA);
  await expect(doc.locator('#obesityTherapyTableWrap tr', { hasText: '20.10.2026' })).toContainText('44,2 (pacjent)');
  await expect(bmiSds(doc, '12.05.2026')).toHaveText('+2,25');
  await bmiSdsDziewczynki(doc);
  // Liraglutyd jest zgodny z ChPL w tym wieku; semaglutyd (od 12 r.ż.), naltrekson z bupropionem i tirzepatyd (od 18 r.ż.) — nie.
  await expect.poll(() => substancje(doc), { timeout: 10_000 }).toEqual([
    ['✅ Zgodne z ChPL', [expect.stringMatching(/^Liraglutyd \(agonista receptora GLP.1\)$/u)]],
    ['⚠️ Poza ChPL dla tego wieku', [
      expect.stringMatching(/^Semaglutyd \(agonista receptora GLP.1\) — ChPL od 12 r\.ż\.$/u),
      'Naltrekson + bupropion — ChPL od 18 r.ż.',
      expect.stringMatching(/^Tirzepatyd \(agonista receptorów GIP\/GLP.1\) — ChPL od 18 r\.ż\.$/u),
    ]],
  ]);

  // Odczyt dziennika niczego nie zapisuje: zapis wizyty w sejfie i dziennik bez zmian.
  const poZalogowaniu = await decyzjaPoChwili(doc);
  expect(await zapisWSejfie(doc, ids.a)).toEqual(zapis);
  expect(await notatkiDziennika(doc, ids.a)).toEqual(NOTATKI);

  // Zalogowana już ramka: kolejne przejście Start → DocPro (znów vilda:main-session-restored) nie czyta dziennika,
  // także po nowym wpisie z Karty — lista i stan zapisu bez zmian.
  doc = await przejdzStartIDocPro(page, ids.a, start => wpisOdPacjenta(start, ids.a, WPIS_10_11));
  expect(await decyzjaPoChwili(doc)).toEqual(poZalogowaniu);
  expect(await punkty(doc)).toEqual(Z_DZIENNIKA);
  await bmiSdsDziewczynki(doc);
  expect(await zapisWSejfie(doc, ids.a)).toEqual(zapis);
  expect(await notatkiDziennika(doc, ids.a)).toEqual(NOTATKI_Z_10_11);
  expect(await pacjentKarty(page)).toBe(ids.a);
  expect(okna).toEqual([]);
});
