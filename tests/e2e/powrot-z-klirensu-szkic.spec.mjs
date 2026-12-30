import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { planPaneluPrzyStarcie } from '../support/plan-panelu-przy-starcie.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

const TYTUL = { start: 'Start', klirens: 'Kalkulator klirensu', docpro: 'DocPro', lab: 'Jednostki laboratoryjne' };
const ADRES = { start: 'index.html', klirens: 'kalkulator-klirens.html', docpro: 'docpro.html', lab: 'przelicznik-jednostek.html' };
const OSOBA = { lastName: 'Fikcyjny', firstName: 'Adam', sex: 'M' };
const DOROSLY = { ...OSOBA, age: '35', ageMonths: '0', height: '180', weight: '95' };
const DZIECKO = { ...OSOBA, age: '8', ageMonths: '0', height: '128', weight: '26' };

async function gotowy(panel) {
  await panel.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady?.()
    && window.VildaDataImportExport?.getInitialMainSessionRestoreState?.()
    && !window.VildaDataImportExport.isMainSessionRestorePending() && !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.(), null, { timeout: 60_000 });
  // Późne zapisy pól ze wspólnego stanu i opóźniony zapis szkicu.
  await panel.waitForTimeout(900);
  return panel;
}
async function klik(page, klucz) {
  const menu = await visibleChromeMenu(page);
  const pozycja = menu.locator(`a[href="${ADRES[klucz]}"]`).first();
  if (!await pozycja.isVisible()) await menu.locator('[aria-controls="chrome-sidebar-calculators"]').click();
  await pozycja.click();
}
const widoczny = (page, klucz) => page.locator(`iframe.app-pane[title="${TYTUL[klucz]}"]`);
async function przejdz(page, klucz) {
  await klik(page, klucz);
  await expect(widoczny(page, klucz), `przejście: ${klucz}`).toBeVisible();
  return gotowy(await shellFrame(page, TYTUL[klucz]));
}
async function wpisz(panel, dane) {
  for (const [id, wartosc] of Object.entries(dane)) {
    const pole = panel.locator('#' + id);
    if (id === 'sex') await pole.selectOption(wartosc);
    else { await pole.fill(wartosc); await pole.blur(); }
  }
  await panel.waitForTimeout(1200);
}
async function osobaNaStarcie(page, dane, pro = false) {
  if (pro) await planPaneluPrzyStarcie(page, Object.values(ADRES));
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro });
  // W PRO nową osobę bez karty wpisuje się w DocPro. „Szybka ścieżka” Gabinetu odrzuca przy wyjściu niezapisane dane po pytaniu.
  if (pro) {
    const docpro = await przejdz(page, 'docpro');
    const lekarz = docpro.locator('#professionalConfirmBtn');
    if (await lekarz.isVisible()) await lekarz.click();
    await wpisz(docpro, dane);
    return docpro;
  }
  await start.locator('#lastName').waitFor({ state: 'visible' });
  await start.waitForTimeout(1200);
  await wpisz(start, dane);
  return start;
}
async function badanie(klirens, wzor, kreatynina) {
  if (wzor) await klirens.evaluate(id => window.ClcrUiWorkflow.selectFormula(id), wzor);
  if (kreatynina) await wpisz(klirens, { Scr: kreatynina });
  await klirens.waitForTimeout(1200);
}
const szkic = page => page.evaluate(() => {
  const dane = window.VildaPersistence.readMainSession(), klirens = window.VildaPersistence.readClcrSession();
  const badania = { ...klirens?.preservedInputs, ...klirens?.inputs };
  return { wizyta: dane.visit?.visitId, osoba: [dane.name, dane.user.sex, dane.user.age, dane.user.ageMonths, dane.user.height, dane.user.weight],
    urodzony: dane.user.dobISO ?? null, dzien: dane.user.measuredAtISO ?? null, kreatynina: badania.Scr || null, albumina: badania.U_Alb || null,
    rodzice: [dane.advanced?.motherHeight, dane.advanced?.fatherHeight], pal: [dane.plan?.palFactor, dane.plan?.palWybrany],
    dieta: [dane.plan?.dietLevel, dane.plan?.dietaWybrana] };
});
async function odswiez(page, klucz) {
  await page.reload({ waitUntil: 'load' });
  await expect(widoczny(page, klucz)).toBeVisible();
  return gotowy(await shellFrame(page, TYTUL[klucz]));
}
async function pola(start, dane) {
  for (const [id, wartosc] of Object.entries(dane)) await expect(start.locator('#' + id), id).toHaveValue(wartosc);
}
// Wraca na Start i dalej do innego narzędzia: nic nie zginęło, a wizyta jest ta sama.
async function wracaBezStrat(page, dane, przed) {
  const start = await przejdz(page, 'start');
  await pola(start, dane);
  expect(await szkic(page)).toEqual(przed);
  await klik(page, 'lab');
  await expect(widoczny(page, 'lab'), 'przejście: lab').toBeVisible();
  await przejdz(page, 'start');
  expect(await szkic(page)).toEqual(przed);
  return start;
}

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

async function dataUrodzenia(start) {
  await start.locator('#dobInput').evaluate(pole => {
    const dzien = new Date(); dzien.setFullYear(dzien.getFullYear() - 8);
    pole.value = [dzien.getFullYear(), String(dzien.getMonth() + 1).padStart(2, '0'), '01'].join('-');
    for (const typ of ['input', 'change', 'blur']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
  });
}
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

// Wzór ACR z wpisanymi wynikami: wiek w ułamku, bez wieku i z daty urodzenia.
const CIALO = { ...OSOBA, height: '120', weight: '22' };
for (const [nazwa, dane, zData] of [['wiek 6,5', { ...CIALO, age: '6.5' }], ['bez wieku', CIALO], ['data urodzenia', CIALO, true]])
  for (const poF5 of ['', 'klirens', 'start']) test(`ACR, ${nazwa}: Klirens → ${poF5 ? `F5 (${TYTUL[poF5]}) → ` : ''}Start`, async ({ page }) => {
    const start = await osobaNaStarcie(page, dane);
    if (zData) { await dataUrodzenia(start); await start.waitForTimeout(1200); }
    const klirens = await przejdz(page, 'klirens');
    await badanie(klirens, 'ACR');
    await wpisz(klirens, { U_Alb: '45', Ucr_spot: '100' });
    const przed = await szkic(page);
    expect(przed.albumina).toBe('45');
    if (poF5 === 'klirens') await odswiez(page, 'klirens');
    if (poF5 === 'start') {
      await page.evaluate(() => history.replaceState(null, '', '#/start'));
      await odswiez(page, 'start');
    }
    await wracaBezStrat(page, dane, przed);
  });

test('wzrost rodziców wpisany na Starcie nie blokuje powrotu z „Klirensu”', async ({ page }) => {
  const start = await osobaNaStarcie(page, DZIECKO);
  await start.evaluate(() => {
    for (const [id, wartosc] of [['advMotherHeight', '165'], ['advFatherHeight', '180']]) {
      const pole = document.getElementById(id);
      pole.value = wartosc;
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    }
  });
  await start.waitForTimeout(1500);
  await badanie(await przejdz(page, 'klirens'), 'ckid_u25', '0.5');
  const przed = await szkic(page);
  expect(przed.rodzice).toEqual([165, 180]);
  await odswiez(page, 'klirens');
  await wracaBezStrat(page, DZIECKO, przed);
});

for (const [wiek, height, weight] of [['0', '50', '3.4'], ['2', '87', '12.5']])
  for (const poF5 of [false, true]) test(`wiek ${wiek} r.ż.: Klirens → ${poF5 ? 'F5 → ' : ''}Start`, async ({ page }) => {
    const dane = { ...OSOBA, age: wiek, ageMonths: '0', height, weight };
    await osobaNaStarcie(page, dane);
    await przejdz(page, 'klirens');
    const przed = await szkic(page);
    if (poF5) await odswiez(page, 'klirens');
    await wracaBezStrat(page, dane, przed);
  });

test('PAL 1,8 z „Zaleceń dietetycznych”: DocPro → F5 → Start', async ({ page }) => {
  const start = await osobaNaStarcie(page, DOROSLY);
  await start.locator('#dietRecommendationsBtn').click();
  await start.getByRole('button', { name: '1,8', exact: true }).filter({ visible: true }).first().click();
  await expect(start.locator('#palFactor')).toHaveValue('1.8');
  await start.waitForTimeout(1500);
  await przejdz(page, 'docpro');
  const przed = await szkic(page);
  expect(przed.pal).toEqual([1.8, true]);
  await odswiez(page, 'docpro');
  const powrot = await wracaBezStrat(page, DOROSLY, przed);
  await expect(powrot.locator('#palFactor')).toHaveValue('1.8');
});

// „Klirens” nie ma pól planu. PAL i dieta wybrane na Starcie nie zatrzymują tam nikogo i zostają w szkicu.
const NASTOLATEK = { ...OSOBA, age: '13', ageMonths: '0', height: '158', weight: '70' };
for (const [nazwa, dane, wybor, wzor] of [
  ['35 lat, PAL 1,8', DOROSLY, 'pal', 'egfr'],
  ['13 lat, PAL 1,8', NASTOLATEK, 'pal', 'ckid_u25'],
  ['35 lat, wybrana dieta', DOROSLY, 'dieta', 'egfr'],
]) for (const poF5 of [false, true]) test(`„Zalecenia dietetyczne”, ${nazwa}: Klirens → ${poF5 ? 'F5 → ' : ''}Start`, async ({ page }) => {
  const start = await osobaNaStarcie(page, dane);
  await start.locator('#dietRecommendationsBtn').click();
  await start.waitForTimeout(500);
  const przycisk = wybor === 'pal' ? start.getByRole('button', { name: '1,8', exact: true }) : start.getByRole('button', { name: /^intensywna/ });
  await przycisk.filter({ visible: true }).first().click();
  await start.waitForTimeout(500);
  const klirens = await przejdz(page, 'klirens');
  const wybrane = await szkic(page);
  if (wybor === 'pal') expect(wybrane.pal).toEqual([1.8, true]);
  else expect(wybrane.dieta).toEqual(['intense', true]);
  await badanie(klirens, wzor, '0.8');
  const przed = await szkic(page);
  expect(przed).toEqual({ ...wybrane, kreatynina: '0.8' });
  if (poF5) await odswiez(page, 'klirens');
  await wracaBezStrat(page, dane, przed);
  await przejdz(page, 'docpro');
  await przejdz(page, 'start');
  expect(await szkic(page)).toEqual(przed);
});

// Przy wolnym ładowaniu strona pokazuje inny wynik wyliczony niż szkic. Wpisana kreatynina jest ta sama.
for (const [nazwa, wzor] of [['wzór niedostępny w tym wieku', 'cg'], ['wzór dostępny', 'ckid_u25']])
  test(`Klirens → F5 z opóźnionymi skryptami → Start: ${nazwa}`, async ({ page }) => {
    await osobaNaStarcie(page, DZIECKO);
    const klirens = await przejdz(page, 'klirens');
    await badanie(klirens, wzor);
    await wpisz(klirens, { Scr: '0.5' });
    const przed = await szkic(page);
    expect(przed.kreatynina).toBe('0.5');
    await page.route(/clcr_ui_workflow\.js/, async route => { await new Promise(gotowe => { setTimeout(gotowe, 300); }); await route.continue(); });
    await odswiez(page, 'klirens');
    await wracaBezStrat(page, DZIECKO, przed);
  });

// Nowa osoba: w „Klirensie” dochodzi kreatynina i poprawiona masa. Obie mają zostać przy tej samej wizycie.
const NOWA = { ...OSOBA, height: '128', weight: '26' };
// Masa jest widoczna przy wzorze, który jej używa.
async function noweBadanie(klirens) {
  await badanie(klirens, 'cg');
  await wpisz(klirens, { weight: '27' });
  await badanie(klirens, 'ckid_u25', '0.6');
}
const poprawiony = przed => ({ masa: przed.osoba[5], kreatynina: przed.kreatynina });
const ekranBadania = klirens => klirens.evaluate(() => [document.getElementById('Scr').value, document.getElementById('formulaPicker').value]);
// Drugie F5, zanim strona odtworzy formularz: pierwsze wyjście nie może zapisać pustego formularza.
async function dwaRazyF5(page, ms) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(ms);
  return odswiez(page, 'klirens');
}
for (const [nazwa, procesor, przerwy] of [['zwykły komputer', 1, [0, 0.5, 1, 20, 60, 120]], ['wolny komputer', 4, [0, 60, 150, 300]]])
  test(`dwa szybkie F5 w „Klirensie” zachowują kreatyninę, wzór i powrót: ${nazwa}`, async ({ page }) => {
    // Kilka odświeżeń z rzędu przy zwolnionym procesorze trwa dłużej niż pozostałe przypadki.
    test.setTimeout(300_000);
    await osobaNaStarcie(page, DOROSLY);
    await badanie(await przejdz(page, 'klirens'), 'egfr', '0.8');
    const przed = await szkic(page);
    const cdp = await page.context().newCDPSession(page);
    for (const ms of przerwy) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: procesor });
      const klirens = await dwaRazyF5(page, ms);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      expect(await ekranBadania(klirens), `drugie F5 po ${ms} ms`).toEqual(['0.8', 'egfr']);
    }
    await wracaBezStrat(page, DOROSLY, przed);
  });

test('kreatynina wyczyszczona przez lekarza pozostaje pusta po dwóch szybkich F5', async ({ page }) => {
  await osobaNaStarcie(page, DOROSLY);
  const klirens = await przejdz(page, 'klirens');
  await badanie(klirens, 'egfr', '0.8');
  await wpisz(klirens, { Scr: '' });
  expect(await ekranBadania(await dwaRazyF5(page, 0))).toEqual(['', 'egfr']);
  // Także wtedy, gdy strona odświeża się od razu po wyczyszczeniu, przed zapisem z opóźnieniem.
  const drugi = await shellFrame(page, TYTUL.klirens);
  await wpisz(drugi, { Scr: '0.9' });
  await drugi.locator('#Scr').fill('');
  expect(await ekranBadania(await dwaRazyF5(page, 1))).toEqual(['', 'egfr']);
  const start = await przejdz(page, 'start');
  await pola(start, DOROSLY);
  expect((await szkic(page)).kreatynina).toBeNull();
});

// Porównanie ze szkicem nie zależy od tego, czy „Klirens” zdążył wcześniej odtworzyć własną kopię.
test('powrót po F5, gdy „Klirens” odtwarza swoją kopię dopiero po szkicu', async ({ page }) => {
  await osobaNaStarcie(page, DOROSLY);
  await badanie(await przejdz(page, 'klirens'), 'egfr', '0.8');
  const przed = await szkic(page);
  await page.addInitScript(() => {
    const zwykly = window.setTimeout;
    window.setTimeout = (zadanie, ms, ...reszta) => zwykly(zadanie, !ms && String(zadanie).includes('restoreStateBtn') ? 2500 : ms, ...reszta);
  });
  const klirens = await odswiez(page, 'klirens');
  await expect.poll(() => ekranBadania(klirens)).toEqual(['0.8', 'egfr']);
  await klirens.waitForTimeout(3000);
  await wracaBezStrat(page, DOROSLY, przed);
});

// Ukrycie i pokazanie karty: najpierw dokument powłoki, potem panele (tak jak w przeglądarce).
const ukryj = (page, tak = true) => page.evaluate(ukryte => {
  const okna = [window, ...[...document.querySelectorAll('iframe')].map(ramka => ramka.contentWindow)];
  for (const { document: dokument } of okna) {
    if (ukryte) {
      Object.defineProperty(dokument, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(dokument, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else {
      delete dokument.hidden;
      delete dokument.visibilityState;
    }
  }
  for (const okno of okna) okno.document.dispatchEvent(new okno.Event('visibilitychange'));
}, tak);
// Dowód wizyty służy tylko odświeżeniu tej samej karty. Karta przywrócona po zamknięciu w tle i jej druga kopia pokazują dane,
// ale nie wracają do wizyty, więc dwie karty nie zapisują jej naraz. Szkic zostaje nietknięty.
for (const [nazwa, opuszczona] of [['zamkniętej przez system w tle', false], ['opuszczonej na innej stronie', true]])
  test(`dwie kopie karty ${nazwa} nie przejmują jej wizyty, a szkic zostaje`, async ({ page, context }) => {
    await osobaNaStarcie(page, DOROSLY);
    await badanie(await przejdz(page, 'klirens'), 'egfr', '0.8');
    const przed = await szkic(page);
    if (opuszczona) await page.goto('/kontakt.html', { waitUntil: 'load' });
    else await ukryj(page);
    // Kopia dostaje sessionStorage z chwili ukrycia (bez zdarzenia pagehide) albo po wyjściu ze strony.
    const pamiec = await page.evaluate(() => ({ ...sessionStorage }));
    expect('vildaShellDraftVisitV1' in pamiec).toBe(opuszczona);
    await page.close();
    for (let numer = 0; numer < 2; numer += 1) {
      const kopia = await context.newPage();
      await kopia.addInitScript(dane => {
        if (window !== top || sessionStorage.__przywrocono) return;
        for (const [klucz, wartosc] of Object.entries({ ...dane, __przywrocono: '1' })) sessionStorage.setItem(klucz, wartosc);
      }, pamiec);
      await kopia.goto('/app.html#/klirens');
      await expect(widoczny(kopia, 'klirens')).toBeVisible();
      const klirens = await gotowy(await shellFrame(kopia, TYTUL.klirens));
      expect(await ekranBadania(klirens)).toEqual(['0.8', 'egfr']);
      expect(await klirens.evaluate(() => window.VildaVisitContext.capture(null, { patientId: null, readOnly: true })?.visitId ?? null)).not.toBe(przed.wizyta);
      await klik(kopia, 'start');
      await expect(klirens.getByText('Nie udało się potwierdzić zapisu kopii roboczej').first()).toBeVisible();
      expect(await szkic(kopia)).toEqual(przed);
    }
  });

// Pytanie „Klirensu” pada, gdy szkic nazywa już nową osobę, a badania wpisano dla poprzedniej.
for (const inna of [true, false]) test(`nowa osoba na Starcie → F5 → „Klirens” → ${inna ? '„OK, inna osoba” → F5 → Start' : '„Anuluj”: badania zostają'}`, async ({ page }) => {
  const pytania = [];
  page.on('dialog', okno => {
    if (okno.type() !== 'beforeunload') pytania.push(okno.message());
    return inna || okno.type() === 'beforeunload' ? okno.accept() : okno.dismiss();
  });
  const NOWA = { lastName: 'Zmyślony', firstName: 'Jan', age: '60', height: '160', weight: '70' };
  await osobaNaStarcie(page, DOROSLY);
  await badanie(await przejdz(page, 'klirens'), 'egfr', '0.8');
  await wpisz(await przejdz(page, 'start'), NOWA);
  await odswiez(page, 'start');
  const { wizyta } = await szkic(page);
  const klirens = await przejdz(page, 'klirens');
  await expect.poll(() => pytania.length).toBe(1);
  expect(pytania[0]).toContain('Fikcyjny Adam');
  const sekcja = () => page.evaluate(() => {
    const { name, visit, clcr } = window.VildaPersistence.readMainSession(), dane = { ...clcr.preservedInputs, ...clcr.inputs };
    return [name, visit.visitId, dane.fullName, dane.Scr];
  });
  if (!inna) {
    expect((await ekranBadania(klirens))[0]).toBe('0.8');
    expect(await sekcja()).toEqual(['Zmyślony Jan', wizyta, 'Fikcyjny Adam', '0.8']);
    return;
  }
  await expect.poll(sekcja).toEqual(['Zmyślony Jan', wizyta, 'Zmyślony Jan', '']);
  await odswiez(page, 'klirens');
  await wracaBezStrat(page, NOWA, { ...await szkic(page), wizyta, kreatynina: null });
  expect(pytania).toHaveLength(1);
});

for (const pro of [false, true]) for (const trasa of [['klirens', 'start'], ['klirens', 'F5', 'start', 'F5'], ['docpro', 'klirens', 'F5', 'docpro', 'F5', 'start']])
  test(`Nowa osoba, ${pro ? 'PRO: DocPro' : 'Free: Start'} → ${trasa.join(' → ')}`, async ({ page }) => {
    const start = await osobaNaStarcie(page, NOWA, pro);
    await dataUrodzenia(start);
    await start.waitForTimeout(1500);
    const { wizyta } = await szkic(page);
    let gdzie = pro ? 'docpro' : 'start', przed = null;
    for (const krok of trasa) {
      const panel = krok === 'F5' ? await odswiez(page, gdzie) : await przejdz(page, gdzie = krok);
      if (krok === 'klirens') {
        await noweBadanie(panel);
        przed = await szkic(page);
        expect(poprawiony(przed)).toEqual({ masa: 27, kreatynina: '0.6' });
        expect(przed.wizyta).toBe(wizyta);
      }
    }
    expect(poprawiony(await szkic(page))).toEqual({ masa: 27, kreatynina: '0.6' });
    // Start zna dzień poprawionego pomiaru i dopisuje go do szkicu.
    await przejdz(page, 'start');
    await klik(page, 'lab');
    await expect(widoczny(page, 'lab')).toBeVisible();
    await wracaBezStrat(page, { ...NOWA, weight: '27' }, await szkic(page));
    expect(await szkic(page)).toMatchObject({ wizyta, osoba: przed.osoba, urodzony: przed.urodzony, kreatynina: '0.6' });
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

test('Nowa osoba, Free: ocena pokwitania bez daty urodzenia przechodzi przez „Klirens” i wraca', async ({ page }) => {
  const start = await osobaNaStarcie(page, { ...OSOBA, age: '13', ageMonths: '0', height: '158', weight: '46' });
  await start.evaluate(() => document.querySelector('[data-puberty-axis="G"][data-puberty-stage="3"]').click());
  await start.waitForTimeout(1500);
  const ocena = () => page.evaluate(() => {
    const { visit, user } = window.VildaPersistence.readMainSession();
    return [visit.visitId, user.pubertyAssessment?.observations?.G?.stage ?? null];
  });
  const przed = await ocena();
  expect(przed[1]).toBe(3);
  await przejdz(page, 'docpro');
  const klirens = await przejdz(page, 'klirens');
  await badanie(klirens, 'cg');
  await wpisz(klirens, { weight: '47' });
  await odswiez(page, 'klirens');
  await pola(await przejdz(page, 'start'), { weight: '47' });
  await przejdz(page, 'docpro');
  await przejdz(page, 'start');
  expect(await ocena()).toEqual(przed);
});

test('Nowa osoba, PRO: samodzielne strony DocPro i „Klirens” zachowują wizytę, masę i kreatyninę', async ({ page }) => {
  await createFictionalAccount(page, { shell: false, waitForAccountReadyBeforeReload: true, pro: true });
  const otworz = async klucz => {
    await page.goto('/' + ADRES[klucz], { waitUntil: 'load' });
    await gotowy(page);
    const lekarz = page.locator('#professionalConfirmBtn');
    if (await lekarz.isVisible()) await lekarz.click();
    return page;
  };
  const strona = await otworz('docpro');
  await wpisz(strona, NOWA);
  await dataUrodzenia(strona);
  await strona.waitForTimeout(1500);
  const { wizyta } = await szkic(page);
  await noweBadanie(await otworz('klirens'));
  for (const klucz of ['F5', 'docpro', 'F5', 'start', 'F5']) {
    if (klucz === 'F5') { await page.reload({ waitUntil: 'load' }); await gotowy(page); } else await otworz(klucz);
    expect(await page.evaluate(() => VildaDataImportExport.hasUnconfirmedMainSessionWrite()), klucz).toBe(false);
    const teraz = await szkic(page);
    expect({ wizyta: teraz.wizyta, ...poprawiony(teraz) }, klucz).toEqual({ wizyta, masa: 27, kreatynina: '0.6' });
  }
  await pola(page, { lastName: 'Fikcyjny', height: '128', weight: '27' });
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
  await gotowy(await shellFrame(page, TYTUL.klirens));
  const obcy = await page.evaluate(() => window.__obcy);
  expect(obcy).toBeTruthy();
  await klik(page, 'start');
  // Szkicu cudzej karty panel nie zapisuje wcale, więc nie zatrzymuje też przejścia (jak przed zmianą).
  if (wychodzi) {
    await expect(widoczny(page, 'start')).toBeVisible();
    await gotowy(await shellFrame(page, TYTUL.start));
  } else {
    await expect((await shellFrame(page, TYTUL.klirens)).getByText('Nie udało się potwierdzić zapisu kopii roboczej').first()).toBeVisible();
    await expect(widoczny(page, 'klirens')).toBeVisible();
  }
  // Odczyt pomija techniczny znacznik planu, reszta szkicu ma być nietknięta.
  const { _vildaGrowthPlan, ...oczekiwany } = JSON.parse(obcy);
  expect(await page.evaluate(() => window.VildaPersistence.readMainSession())).toEqual(oczekiwany);
});
