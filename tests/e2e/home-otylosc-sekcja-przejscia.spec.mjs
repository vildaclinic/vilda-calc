// P-OTYLOSC-DO-KARTY: pierwsze Włączenie w Karcie i jego edycja w DocPro oraz wpisy nie do odczytania.
// Do tego komunikat żółtej linii dla czytnika ekranu: pada raz, także gdy Karta przebudowuje się tuż po nim.
// Pozostałe stany sekcji nie mają testów w przeglądarce (decyzja właściciela 2026-12-30). Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { GH, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { klik, nowaBezWpisow, otworzOkno, poZapisie, wypelnij } from '../support/otylosc-zdarzenia-okna.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { BLAD_DOKUMENTACJI, CHOOSER, CHWILA, NAGLOWEK, NIECZYTELNY_WPIS, OTYLOSC, SEKCJA, USUNIETY_WPIS, leczenie, lista, naLiscie, nastolatek, otworz, wOknie, wSejfie } from '../support/otylosc-sekcja.mjs';
import { wpis } from '../support/otylosc-lustro.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

async function pustaSekcja(frame) {
  await treatmentAdd(frame, ROOT, 'new-therapy');
  await expect(wOknie(frame)).toHaveAccessibleDescription('Lek i kontrole masy · Włączenie leczenia w rozpoczętej wizycie');
  await wOknie(frame).click();
  await expect(frame.locator(CHOOSER)).toHaveCount(0);
  return frame.locator(SEKCJA);
}

test('Włączenie zapisane w Karcie: „Edytuj w DocPro →” otwiera ten wpis w monitorze', async ({ page }) => {
  page.on('dialog', okno => okno.accept());
  const { frame, id } = await otworz(page, nastolatek());
  await nowaBezWpisow(frame, id, '68.5', '151');
  await pustaSekcja(frame);
  await otworzOkno(frame, '+ Włączenie');
  await wypelnij(frame, { lek: 'Wegovy', dawka: '0,25 mg / tydz.' });
  await klik(frame, 'Zapisz Włączenie');
  await poZapisie(frame, id, 'Zapisano Włączenie: Wegovy.');
  await expect(frame.locator(`${NAGLOWEK} .vpt-badge`)).toHaveText('Aktywne');
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toContainText('od 10.12.2026');
  await (await rozwin(frame.locator(`${SEKCJA} .vdo-item[data-date="2026-12-10"]`))).getByRole('button', { name: 'Edytuj w DocPro →' }).click();
  await expect(page).toHaveURL(/#\/docpro$/, { timeout: 30_000 });
  const docpro = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(docpro);
  const zgoda = docpro.locator('#professionalConfirmBtn');
  if (await zgoda.isVisible()) await zgoda.click();
  await expect(docpro.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 30_000 });
  await expect(docpro.locator('#obesityWeight')).toHaveValue('68.5');
});

test('wpisów nie da się odczytać: sekcja nie twierdzi, że ich nie ma, i nie prowadzi do Włączenia', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek(), { przed: NIECZYTELNY_WPIS });
  const sekcja = await pustaSekcja(frame);
  await expect(sekcja).toContainText('Nie udało się odczytać wpisów leczenia.');
  await expect(sekcja).not.toContainText('Nie zapisano jeszcze wpisów leczenia.');
  await expect(sekcja.getByRole('button', { name: /Włączenie/ })).toHaveCount(0);
});

const POZA = 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.';
const ZAKONCZENIE = { type: 'end', dateISO: '2026-12-01', weightSource: 'gabinet', heightSource: 'gabinet' };

/** Teksty, które dostałby czytnik ekranu: zmiana w stałym elemencie albo element wstawiony (przeniesiony) już z tekstem. */
const sluchaj = (frame) => frame.evaluate(() => {
  window.komunikaty = [];
  new MutationObserver((zmiany) => zmiany.forEach((z) => {
    const el = z.target.nodeType === 1 && z.target.closest('.vpt-slot-live');
    if (el && el.textContent) window.komunikaty.push(el.textContent);
    z.addedNodes.forEach((n) => { if (n.nodeType === 1) [n, ...n.querySelectorAll('*')].forEach((x) => { if (x.matches('.vpt-slot-live') && x.textContent) window.komunikaty.push(`od razu z tekstem: ${x.textContent}`); }); });
  })).observe(document.body, { childList: true, subtree: true });
});

test('czytnik ekranu: przebudowa Karty tuż po ogłoszeniu nie przenosi elementu z tekstem, więc komunikat nie pada drugi raz', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  const zywy = frame.locator(`${SEKCJA} > .vpt-slot-live`);
  await expect(zywy).toHaveText('');
  await sluchaj(frame);
  await wpis(frame, id, ZAKONCZENIE);
  await expect(zywy).toHaveText(POZA, { timeout: 15_000 });
  // Ogłoszenie stoi w elemencie 4 s. Notatka zapisana w tym czasie przebudowuje całą Kartę.
  await frame.evaluate(async ({ patientId, sekcja }) => {
    window.dawnaKarta = document.querySelector(sekcja).closest('.vhome-native-patient-card');
    window.przebudowa = new Promise((r) => { new MutationObserver((_, o) => { if (!window.dawnaKarta.isConnected) { o.disconnect(); r(); } }).observe(document.body, { childList: true, subtree: true }); });
    await window.VildaVault.savePatientNote({ patientId, category: 'other', clinicalDateISO: '2026-12-01', title: 'Fikcyjna', body: 'Fikcyjna notatka.' });
  }, { patientId: id, sekcja: SEKCJA });
  await frame.evaluate(() => window.przebudowa);
  await expect(frame.locator(`${SEKCJA} .vdo-listy`)).toHaveText(POZA);
  await page.waitForTimeout(1500);
  expect(await frame.evaluate(() => window.komunikaty)).toEqual([POZA]);
  await expect(zywy).toHaveText('');
});
