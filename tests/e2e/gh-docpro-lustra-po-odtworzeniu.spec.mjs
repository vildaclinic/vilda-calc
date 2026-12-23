import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { DOROTA, EDWARD, LENA, oczekujKarty, oczekujStanu, odswiezStrone, odtworzZapis, otworzDocPro, otworzPowloke, przejdz,
  scenariuszPowrotu, stanKarty, wczytaj, zapiszOsoby } from '../support/gh-docpro-lustra.mjs';
import * as karta from '../support/gh-punkty-karta-r3.mjs';

// P-GH-DOCPRO (docs/clinical/ALGORITHMS.md). DocPro wypełnia formularz zapisem wizyty po ustaleniu konta i planu albo po
// „Odtwórz zapis”, a monitor GH buduje wiersze punktów wcześniej, przy pustym formularzu. Punkt bieżącej wizyty dostawał
// wtedy własny wiersz: bieżący pomiar był liczony dwa razy, a tabela „Średnie tempo wzrastania (wg okresów)” znikała do
// ponownego wejścia do DocPro albo zmiany w monitorze i ginęła znowu po odświeżeniu strony.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });
test.setTimeout(240_000);

test('pierwsze wejście do DocPro, powrót i odświeżenie strony: bieżący pomiar raz, tabela tempa, wizyta zapisana', async ({ page }) => {
  await scenariuszPowrotu(page);
});

test('zmiana pacjenta między wejściami do DocPro: wiersze i tabela tempa tylko bieżącej osoby', async ({ page }) => {
  const start = await otworzPowloke(page);
  const pierwsza = await wczytaj(start, EDWARD);
  await oczekujKarty(await przejdz(page, 'DocPro'), pierwsza, EDWARD, 'pierwsza osoba');
  const druga = await wczytaj(await przejdz(page, 'Start'), DOROTA);
  await oczekujKarty(await przejdz(page, 'DocPro'), druga, DOROTA, 'druga osoba');
});

test('„Odtwórz zapis” w samodzielnym DocPro: bieżący pomiar raz, tabela tempa, wizyta zapisana', async ({ page }) => {
  await otworzDocPro(page);
  for (const osoba of [EDWARD, DOROTA]) {
    await oczekujKarty(page, await odtworzZapis(page, osoba), osoba, osoba.user.firstName);
  }
});

// Z wczytanym wiekiem kostnym ocena tempa zależy od normy dla wieku kostnego, nie metrykalnego. Odtworzenie sesji liczy kartę,
// zanim ten wiek jest znany: bez ponownego przeliczenia po powrocie do DocPro było „≥4 cm/rok”, „W normie”.
test('dziecko bez punktów GH: ocena tempa według wieku kostnego w DocPro taka jak na Start, także po powrocie', async ({ page }) => {
  const start = await otworzPowloke(page);
  const id = await wczytaj(start, LENA);
  const oczekujOceny = async (ramka, opis) => {
    const wiersz = ramka.locator('#currentSummaryCard [data-summary-key="velocity"]');
    await expect(wiersz, opis).toHaveText(/^Tempo wzrastania:\s*4,5 cm\/rok \(z 12 mies\.\)\s*Ocena: Do oceny\.$/);
    await expect(wiersz, opis).toHaveAttribute('title', /do oceny \(norma ≥5 cm\/rok — wg wieku kostnego 9 lat 6 mies\.\)/);
  };
  await oczekujOceny(start, 'Start');
  for (const opis of ['pierwsze wejście', 'powrót do otwartej karty']) {
    const docpro = await przejdz(page, 'DocPro');
    await oczekujKarty(docpro, id, LENA, opis);
    await oczekujOceny(docpro, opis);
    await przejdz(page, 'Start');
  }
  await przejdz(page, 'DocPro');
  const docpro = await odswiezStrone(page, 'DocPro');
  await oczekujKarty(docpro, id, LENA, 'odświeżenie strony');
  await oczekujOceny(docpro, 'odświeżenie strony');
});

test.describe('wizyta pół roku po poprzedniej', () => {
  // Poprzedni pomiar (158 cm) jest z 17 czerwca 2026. Dwa pomiary z tego samego wieku na końcu okresu nie dają jego tempa,
  // więc przy nowej wizycie z tego samego dnia tabela nie mogłaby powstać.
  test.use({ chwila: '2026-12-17T10:00:00Z' });

  test('punkt dodany w Karcie pacjenta na tej wizycie nie dubluje jej pomiaru w DocPro', async ({ page }) => {
    const punkty = [karta.point('fikc-lustro-1', 'start', 8, 0, 24, 124, 0.7), karta.point('fikc-lustro-2', 'continue', 9, 3, 26, 130, 0.8),
      karta.point('fikc-lustro-3', 'continue', 11, 3, 33, 142, 1)];
    const start = await otworzPowloke(page);
    const [id, nastepny] = await zapiszOsoby(start, [{ firstName: 'Lustro-Wizyta', gh: punkty }, { firstName: 'Lustro-Nastepny' }]);
    await openPatientOverview(start, id);
    await karta.newVisit(start, id);
    await karta.addVisitPoint(start, '1,2');
    await karta.quiet(start, id);
    const nowy = await start.evaluate(() => window.VildaGhPunkty.wczytaj().at(-1));
    expect([nowy.height, nowy.weight, nowy.dateISO, Boolean(nowy.measurementUid)],
      'punkt ma pomiar, dzień i identyfikator pomiaru wizyty').toEqual([160.4, 47.6, '2026-12-17', true]);

    // Po innym pacjencie formularz DocPro wypełnia dopiero odtworzona sesja, a nie pola wpisane na tej wizycie.
    await karta.finishVisit(start, id);
    await openPatientOverview(start, nastepny);
    await openPatientOverview(start, id);
    const naStart = await stanKarty(start);
    // 5–10 lat: 123,6 cm (84 mies.) → 141 cm (120 mies.) = 17,4 cm w 3 lata; >10 lat: 141 cm → 160,4 cm (162 mies.) = 19,4 cm w 3,5 roku.
    expect(naStart).toMatchObject({ osoba: id, lustra: punkty.map(p => p.id), zapis: 'saved',
      tempo: [['5–10 lat', '5,8 cm/rok'], ['>10 lat', '5,5 cm/rok']] });
    expect(naStart.pomiary.filter(p => p[1] === 160.4), 'bieżący pomiar jest tylko w formularzu').toEqual([]);
    await oczekujStanu(await przejdz(page, 'DocPro'), naStart, 'DocPro jak Start');
  });
});
