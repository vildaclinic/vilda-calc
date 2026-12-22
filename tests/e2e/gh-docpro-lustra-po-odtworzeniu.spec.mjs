import { expect, test } from '../support/test-czas.mjs';
import { DOROTA, EDWARD, oczekujKarty, otworzPowloke, przejdz, scenariuszPowrotu, stanKarty, wczytaj } from '../support/gh-docpro-lustra.mjs';
import * as karta from '../support/gh-punkty-karta-r3.mjs';

// P-GH-DOCPRO (docs/clinical/ALGORITHMS.md). DocPro odtwarza sesję karty po ustaleniu konta i planu, a monitor GH buduje
// wiersze punktów wcześniej, przy pustym formularzu. Punkt bieżącej wizyty dostawał wtedy własny wiersz: bieżący pomiar
// był liczony dwa razy, a tabela „Średnie tempo wzrastania (wg okresów)” znikała do pierwszej zmiany w monitorze.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });
test.setTimeout(240_000);

test('pierwsze wejście do DocPro i powrót do otwartej karty: bieżący pomiar raz, tabela tempa, wizyta zapisana', async ({ page }) => {
  await scenariuszPowrotu(page);
});

test('zmiana pacjenta między wejściami do DocPro: wiersze i tabela tempa tylko bieżącej osoby', async ({ page }) => {
  const start = await otworzPowloke(page);
  const pierwsza = await wczytaj(start, EDWARD);
  await oczekujKarty(await przejdz(page, 'DocPro'), pierwsza, EDWARD, 'pierwsza osoba');
  const druga = await wczytaj(await przejdz(page, 'Start'), DOROTA);
  await oczekujKarty(await przejdz(page, 'DocPro'), druga, DOROTA, 'druga osoba');
});

test('punkt dodany w Karcie pacjenta na tej wizycie nie dubluje jej pomiaru w DocPro', async ({ page }) => {
  // Dwa wcześniejsze punkty do 10. roku życia i jeden po nim: z bieżącym pomiarem tempo jest w dwóch okresach (tabela).
  const punkty = [karta.point('fikc-lustro-1', 'start', 8, 0, 24, 124, 0.7), karta.point('fikc-lustro-2', 'continue', 9, 3, 26, 130, 0.8),
    karta.point('fikc-lustro-3', 'continue', 11, 3, 33, 142, 1)];
  const { frame: start, id } = await karta.setup(page, { points: punkty, firstName: 'Lustro-Wizyta', shell: true });
  await karta.newVisit(start, id);
  await karta.addVisitPoint(start, '1,2');
  await karta.quiet(start, id);
  const nowy = await start.evaluate(() => window.VildaGhPunkty.wczytaj().at(-1));
  expect([nowy.height, nowy.weight, Boolean(nowy.measurementUid)], 'punkt ma pomiar i identyfikator pomiaru wizyty').toEqual([160.4, 47.6, true]);

  const docpro = await przejdz(page, 'DocPro');
  await expect.poll(async () => {
    const { osoba, lustra, pomiary, tytul } = await stanKarty(docpro);
    return { osoba, lustra, biezacy: pomiary.filter(p => p[1] === 160.4), tytul };
  }, { timeout: 15_000 }).toEqual({ osoba: id, lustra: punkty.map(p => p.id), biezacy: [], tytul: 'Średnie tempo wzrastania (wg okresów)' });
});
