// Zakładka Karty kliknięta, gdy otwarta wizyta jeszcze się wczytuje, zmienia tylko widok. „Zakończ wizytę” bez zmian
// w formularzu niczego wtedy nie zapisuje, a prawdziwa zmiana nadal tworzy nową wersję wizyty. Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { HEADER, NATIVE, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { CHWILA, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { gotowa, tryb, wSejfie, zakoncz } from '../support/otylosc-lustro.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(60_000);

/** Wizyta otwarta do poprawy, której formularz nie jest jeszcze gotowy (jak przy trwającym odtwarzaniu daty urodzenia). */
async function otwartaPrzedGotowoscia(page) {
  page.on('dialog', (d) => d.accept());
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  // Zapis tej wizyty ma mniej pól niż formularz (jak starsze wizyty): bez zapamiętanego formularza wygląda na zmieniony.
  await gotowa(frame, id);
  const przed = await wSejfie(frame, id);
  // Wizyta jest już w edycji, a formularz czeka jeszcze na drugie przyjęcie daty urodzenia (na zwykłym komputerze ok. 0,5 s).
  // Wstrzymane jest tylko to jedno zadanie (jak w visit-checkpoint-finish); reszta działa naprawdę.
  await frame.evaluate(() => {
    const dawny = window.setTimeout, plan = dawny.bind(window);
    let otworz, pierwsza = true;
    const brama = new Promise((r) => { otworz = r; });
    document.addEventListener('vilda:dob-restored', () => { pierwsza = false; }, { once: true });
    window.setTimeout = (fn, ms, ...a) => (!pierwsza && fn?.name === 'przyjmijIOglos' && ms === 0 ? plan(() => brama.then(() => fn(...a)), ms) : plan(fn, ms, ...a));
    window.odslon = () => { window.setTimeout = dawny; otworz(); };
  });
  await runCardAction(frame, 'edit');
  await tryb(frame, id, 'edit');
  expect(await frame.evaluate(() => window.VildaDataImportExport.getSaveReadiness().reason)).toBe('dob-restore-pending');
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click(); // ta zakładka miała już wyjątek
  await expect(frame.locator(NATIVE)).toBeVisible();
  return { frame, id, przed };
}

test('zakładka „Leczenie” przed gotowością formularza: „Zakończ wizytę” bez zmian nie tworzy nowej wersji', async ({ page }) => {
  const { frame, id, przed } = await otwartaPrzedGotowoscia(page);
  await showCardTab(frame, 'treatment');
  await showCardTab(frame, 'notes');
  await showCardTab(frame, 'treatment');
  await frame.evaluate(() => window.odslon());
  await zakoncz(frame, id);
  expect(await wSejfie(frame, id)).toEqual(przed);
});

test('zmiana masy po takim kliknięciu nadal zapisuje nową wersję wizyty', async ({ page }) => {
  const { frame, id, przed } = await otwartaPrzedGotowoscia(page);
  await showCardTab(frame, 'treatment');
  await frame.evaluate(() => window.odslon());
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await fillMeasurement(frame, { height: '151', weight: '66' });
  await zakoncz(frame, id);
  const po = await wSejfie(frame, id);
  expect(po.wizyty[0]).toMatchObject({ rev: przed.wizyty[0].rev + 1, masa: 66 });
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('lista „Sekcja karty” zmieniona klawiaturą przed gotowością: „Zakończ wizytę” bez zmian nie tworzy nowej wersji', async ({ page }) => {
    const { frame, id, przed } = await otwartaPrzedGotowoscia(page);
    // Prawdziwe klawisze: selectOption wysyła zdarzenia, które aplikacja pomija jako niepochodzące od człowieka.
    const lista = frame.locator('.vhome-b1-mobile-select'), dawna = await lista.inputValue();
    await lista.focus();
    await page.keyboard.press('ArrowDown');
    await expect(lista).not.toHaveValue(dawna);
    await frame.evaluate(() => window.odslon());
    await zakoncz(frame, id);
    expect(await wSejfie(frame, id)).toEqual(przed);
  });
});
