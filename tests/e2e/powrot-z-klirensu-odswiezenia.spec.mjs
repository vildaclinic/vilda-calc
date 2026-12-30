import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { TYTUL, DOROSLY, gotowy, klik, widoczny, przejdz, wpisz, osobaNaStarcie, badanie, szkic, odswiez, pola, wracaBezStrat, NOWA, ekranBadania } from '../support/powrot-z-klirensu.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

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
