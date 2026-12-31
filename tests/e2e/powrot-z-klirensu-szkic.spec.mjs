import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { TYTUL, OSOBA, DOROSLY, DZIECKO, gotowy, klik, widoczny, przejdz, wpisz, osobaNaStarcie, badanie, szkic, odswiez, wracaBezStrat, dataUrodzenia, ukryj } from '../support/powrot-z-klirensu.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

for (const [nazwa, dane, wzor, kreatynina] of [
  ['dziecko z kreatyniną', DZIECKO, 'ckid_u25', '0.5'],
  ['dziecko z wybranym wzorem, bez kreatyniny', DZIECKO, 'ckid_u25', null],
  ['dziecko bez wzoru', DZIECKO, null, null],
  ['dorosły z kreatyniną', DOROSLY, 'egfr', '0.8'],
  ['dorosły bez wzoru', DOROSLY, null, null],
  ['niemowlę z wybranym wzorem ACR', { ...OSOBA, age: '0', ageMonths: '1', height: '54', weight: '4.3' }, 'ACR', null],
]) test(`Klirens → F5 → Start: ${nazwa}`, async ({ page }) => {
  await osobaNaStarcie(page, dane);
  await badanie(await przejdz(page, 'klirens'), wzor, kreatynina);
  const przed = await szkic(page);
  expect(przed.kreatynina).toBe(kreatynina);
  await odswiez(page, 'klirens');
  await wracaBezStrat(page, dane, przed);
});

test('Klirens → dwa razy F5 → Start: osoba z datą urodzenia', async ({ page }) => {
  const start = await osobaNaStarcie(page, OSOBA);
  await dataUrodzenia(start);
  await wpisz(start, { height: '128', weight: '26' });
  await badanie(await przejdz(page, 'klirens'), 'ckid_u25', '0.5');
  const przed = await szkic(page);
  expect(przed.urodzony).not.toBeNull();
  expect(przed.dzien).not.toBeNull();
  await odswiez(page, 'klirens');
  await odswiez(page, 'klirens');
  await wracaBezStrat(page, { ...OSOBA, height: '128', weight: '26' }, przed);
});

// window.open i „Duplikuj kartę” kopiują sessionStorage. Kopia jest osobnym stanowiskiem i nie dostaje tej samej wizyty.
for (const [panel, ukryta] of [['start'], ['klirens'], ['start', true], ['klirens', true]]) test(`druga karta przeglądarki (${TYTUL[panel]}${ukryta ? ', kopia karty będącej w tle' : ''}) nie przejmuje wizyty, a pierwsza po F5 nadal wraca na Start`, async ({ page }) => {
  await osobaNaStarcie(page, DZIECKO);
  await badanie(await przejdz(page, 'klirens'), 'ckid_u25', '0.5');
  if (panel === 'start') await przejdz(page, 'start');
  const przed = await szkic(page);
  if (ukryta) await ukryj(page);
  const [druga] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.open(location.href); })]);
  const wizytaPanelu = async () => (await gotowy(await shellFrame(druga, TYTUL[panel])))
    .evaluate(() => window.VildaVisitContext.capture(null, { patientId: null, readOnly: true })?.visitId ?? null);
  await expect(widoczny(druga, panel)).toBeVisible();
  // Druga karta ma kopię szkicu, ale nie może jej zapisywać jako tej samej wizyty, także po własnym F5.
  expect(await wizytaPanelu()).not.toBe(przed.wizyta);
  expect((await szkic(druga)).wizyta).toBe(przed.wizyta);
  await druga.reload({ waitUntil: 'load' });
  expect(await wizytaPanelu()).not.toBe(przed.wizyta);
  if (ukryta) await ukryj(page, false);
  await page.bringToFront();
  await odswiez(page, panel);
  await wracaBezStrat(page, DZIECKO, przed);
});

// Szkic podmieniony na inną osobę lub inny pomiar, zanim panel po F5 go odczyta: panel nie może go uznać za swój
// ani nadpisać. Pola panelu pochodzą ze wspólnego stanu, więc pokazują nadal pierwszą osobę.
for (const [nazwa, zmiana, wychodzi] of [
  ['inna osoba', dane => { dane.name = 'Fikcyjna Ewa'; dane.user.firstName = 'Ewa'; dane.user.lastName = 'Fikcyjna'; }],
  ['inny pomiar masy', dane => { dane.user.weight = 31; }],
  ['inny wzrost', dane => { dane.user.height = 135; }],
  ['inna płeć', dane => { dane.user.sex = 'F'; }],
  ['wcześniejszy pomiar innej osoby', dane => { dane.advanced.data = { measurements: [{ ageYears: 6, ageMonths: 72, height: 110, weight: 19 }] }; }],
  ['inna kreatynina', dane => { dane.clcr.inputs.Scr = '1.9'; }],
  ['wizyta innej karty', dane => { dane.visit.patientId = 'c1e2aea8-7e35-49be-b691-beda603793dc'; }, true],
]) test(`po F5 obcy szkic nie jest przejmowany ani nadpisywany: ${nazwa}`, async ({ page }) => {
  await osobaNaStarcie(page, DZIECKO);
  await badanie(await przejdz(page, 'klirens'), 'ckid_u25', '0.5');
  await page.addInitScript(kod => {
    if (window !== window.top || window.__podmieniono) return;
    window.__podmieniono = true;
    for (const klucz of Object.keys(sessionStorage)) {
      let dane; try { dane = JSON.parse(sessionStorage.getItem(klucz)); } catch { continue; }
      if (!dane?.visit?.visitId || !dane.user) continue;
      (0, eval)(`(${kod})`)(dane);
      window.__obcy = JSON.stringify(dane);
      sessionStorage.setItem(klucz, window.__obcy);
    }
  }, String(zmiana));
  await page.reload({ waitUntil: 'load' });
  await expect(widoczny(page, 'klirens')).toBeVisible();
  const klirens = await gotowy(await shellFrame(page, TYTUL.klirens));
  const obcy = await page.evaluate(() => window.__obcy);
  expect(obcy).toBeTruthy();
  // Komunikat sam znika po kilku sekundach, więc test czeka na niego już od kliknięcia, a nie dopiero po nim.
  const komunikat = wychodzi ? null : expect(klirens.getByText('Nie udało się potwierdzić zapisu kopii roboczej').first()).toBeVisible({ timeout: 15_000 });
  await Promise.all([klik(page, 'start'), komunikat]);
  // Szkicu cudzej karty panel nie zapisuje wcale, więc nie zatrzymuje też przejścia (jak przed zmianą).
  if (wychodzi) {
    await expect(widoczny(page, 'start')).toBeVisible();
    await gotowy(await shellFrame(page, TYTUL.start));
  } else {
    await expect(widoczny(page, 'klirens')).toBeVisible();
  }
  // Odczyt pomija techniczny znacznik planu, reszta szkicu ma być nietknięta.
  const { _vildaGrowthPlan, ...oczekiwany } = JSON.parse(obcy);
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession())).toEqual(oczekiwany);
});
