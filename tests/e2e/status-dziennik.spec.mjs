import { expect, test } from '../support/test-czas.mjs';
import {
  A, A_BEZ_WPISU, A_WPIS_ZE_WZROSTEM, B, BEZ_LECZENIA, C, bezPrzewijaniaWBok, geometriaPomiaru, karta, kartaOtylosci, opisKarty, otworz,
  sekcjaPomiaru, tresc, widokKarty, zakladki, zapiszPacjenta,
} from '../support/status-dziennik.mjs';

// P-STATUS-DZIENNIK (decyzje właściciela 2026-11-28: reguła „≈”, próg 3 miesięcy; makieta zaakceptowana 2026-11-28).
// Zakładka „Status” Karty pacjenta na PRAWDZIWEJ stronie, gdy dziennik leczenia ma masę nowszą niż ostatnia wizyta:
//   SD-1 dziecko, wzrost sprzed miesiąca — Waga z masą od pacjentki i masą z gabinetu pod kreską, BMI i Cole „≈”;
//        „Leczenie → Przegląd”: BMI „≈”, ocena wg ChPL bez zmian;
//   SD-2 dziecko, wzrost starszy niż 3 miesiące — BMI i Cole zmierzone, „potrzebny pomiar wzrostu”;
//   SD-3 dorosły — pełne BMI z nowej masy, masa docelowa przeliczona;
//   SD-4 „+ Kontynuacja” zmienia „Status” bez ponownego otwarcia Karty; usunięcie wpisu przywraca stan wizyty;
//   SD-5 wpis z własnym wzrostem — wszystko zmierzone tego dnia; pacjent bez dziennika — „Status” jak dotąd;
//   SD-6 kafelki sekcji „Pomiar” jednego rozmiaru, bez przewijania w bok (1440 i 1180 px).
// Liczby pochodzą z silników aplikacji (centyle OLAF, VildaBmi). Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-28T12:00:00Z' });

const status = (page) => zakladki(page).filter({ hasText: 'Status' }).click();
const leczenie = (page) => zakladki(page).filter({ hasText: 'Leczenie' }).click();

const KAFELKI_A = [
  { klasa: '--ok', etykieta: 'Wzrost', wartosc: '162,9 cm', linie: ['sub: 64. centyl', 'zr: 13.10.2026 gabinet'] },
  { klasa: '--alert', etykieta: 'Waga', wartosc: '73,4 kg', linie: ['extra: 97. centyl', 'zr: 12.11.2026 pacjent', 'zr: 13.10.2026 gabinet', 'zm-v zm-v--alert: 75,2 kg · 98. centyl'] },
  { klasa: '--szac', etykieta: 'BMI', wartosc: '≈ 27,7 kg/m²', linie: ['sub: ≈ 97. centyl', 'zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 28,3 · 98. centyl'] },
  { klasa: '--szac', etykieta: "Wskaźnik Cole'a", wartosc: '≈ 144,1%', linie: ['zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 148,3%'] },
];
const KAFELKI_WIZYTY_A = [
  { klasa: '--ok', etykieta: 'Wzrost', wartosc: '162,9 cm', linie: ['sub: 64. centyl'] },
  { klasa: '--alert', etykieta: 'Waga', wartosc: '75,2 kg', linie: ['extra: 98. centyl'] },
  { klasa: '--alert', etykieta: 'BMI', wartosc: '28,3 kg/m²', linie: ['extra: 98. centyl'] },
  { klasa: '--alert', etykieta: "Wskaźnik Cole'a", wartosc: '148,3%', linie: [] },
];
const NOTA_WIZYTY_A = 'Dane z wieku 13 lat 6 mies. (aktualnie pacjent ma 13 lat 7 mies.).';

test.describe('Karta pacjenta — „Status” z masą z dziennika leczenia (komputer)', () => {
  test('SD-1 dziecko, wzrost sprzed miesiąca: reguła „≈” w „Statusie” i w „Przeglądzie”; wiek w nagłówku i ocena wg ChPL bez zmian', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapiszPacjenta(page, A);
    await karta(page, pid);
    const s = await sekcjaPomiaru(page);
    expect(s.naglowek).toBe('Pomiar');
    expect(s.tryb).toBe('szacunek');
    expect(s.nota).toBe("Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 13.10.2026 — gabinet. BMI i wskaźnik Cole'a przeliczone z tych dwóch pomiarów (≈), bez oceny kolorem.");
    expect(s.kafelki).toEqual(KAFELKI_A);
    await expect(page.locator('.vilda-patient-hero-meta').first(), 'wiek w nagłówku z ostatniej wizyty').toHaveText('13 lat 6 mies. · F');
    // druga sekcja „Statusu” bez zmian
    await expect(tresc(page, 'antro').locator('.vilda-patient-section-h--secondary')).toHaveText('Wzrastanie i genetyka rodzinna');
    // kafelek „≈”: obrys przerywany, bez tła kategorii; znak „≈” osobnym elementem
    const bmi = tresc(page, 'antro').locator('.vilda-patient-stat--szac').first();
    expect(await bmi.evaluate((k) => getComputedStyle(k).borderTopStyle)).toBe('dashed');
    await expect(bmi.locator('.vilda-patient-stat-value .vilda-szac')).toHaveText('≈');

    await leczenie(page);
    const opis = await opisKarty(page);
    expect(opis.kafelki[2]).toEqual(['Masa', '73,4 kg', '−6,6 kg (−8,2%) od włączenia']);
    expect(opis.kafelki[3]).toEqual(['BMI', '≈ 27,7', 'masa 12.11 · wzrost 13.10 · zmierzone 13.10: 28,3 · próg ChPL ≥5%']);
    await expect(kartaOtylosci(page).locator('.vilda-ko-kafel').nth(3).locator('.vilda-ko-v .vilda-szac')).toHaveText('≈');
    expect(opis.linia, 'ocena wg ChPL nie korzysta z BMI „≈”').toContain('Potrzebny pomiar wzrostu do oceny ChPL');
    await widokKarty(page, 'analiza').click();
    await expect(kartaOtylosci(page).locator('.vilda-gha-tile', { hasText: 'Redukcja BMI' }).locator('.vilda-gha-sub')).toHaveText('ostatni wpis bez wzrostu');
  });

  test('SD-2 dziecko, wzrost starszy niż 3 miesiące: BMI i Cole zmierzone z datą i „potrzebny pomiar wzrostu”', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapiszPacjenta(page, B);
    await karta(page, pid);
    const s = await sekcjaPomiaru(page);
    expect(s.tryb).toBe('zmierzone');
    expect(s.nota).toBe("Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost, BMI i wskaźnik Cole'a z pomiaru 08.07.2026: wzrost ma ponad 3 miesiące, więc BMI nie jest przeliczane z nowej masy.");
    expect(s.kafelki).toEqual([
      { klasa: '--ok', etykieta: 'Wzrost', wartosc: '161,4 cm', linie: ['sub: 60. centyl', 'zr: 08.07.2026 gabinet'] },
      { klasa: '--alert', etykieta: 'Waga', wartosc: '73,4 kg', linie: ['extra: 97. centyl', 'zr: 12.11.2026 pacjent', 'zr: 08.07.2026 gabinet', 'zm-v zm-v--alert: 77,9 kg · 99. centyl'] },
      { klasa: '--alert', etykieta: 'BMI', wartosc: '29,9 kg/m²', linie: ['extra: 99. centyl', 'zr: z pomiaru 08.07.2026', 'zr zr--mocne: potrzebny pomiar wzrostu'] },
      { klasa: '--alert', etykieta: "Wskaźnik Cole'a", wartosc: '157,5%', linie: ['zr: z pomiaru 08.07.2026', 'zr zr--mocne: potrzebny pomiar wzrostu'] },
    ]);
    await leczenie(page);
    expect((await opisKarty(page)).kafelki[3]).toEqual(['BMI', '29,9', 'z wpisu 08.07.2026 · potrzebny pomiar wzrostu · próg ChPL ≥5%']);
    await expect(kartaOtylosci(page).locator('.vilda-ko-kafel').nth(3).locator('.vilda-szac')).toHaveCount(0);
  });

  test('SD-3 dorosły: pełne BMI z nowej masy i wzrostu z wizyty, masa docelowa przeliczona; kafelek skal bez zmian', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapiszPacjenta(page, C);
    await karta(page, pid);
    const s = await sekcjaPomiaru(page);
    expect(s.tryb).toBe('pelne');
    expect(s.nota).toBe('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 08.09.2026 — gabinet. U dorosłego wzrost się nie zmienia, więc BMI i masa docelowa liczą się z nowej masy i tego wzrostu.');
    expect(s.kafelki).toEqual([
      { klasa: '', etykieta: 'Wzrost', wartosc: '178,0 cm', linie: ['sub: 46. centyl', 'sub-alt: odniesienie: 18-latkowie, OLAF', 'zr: 08.09.2026 gabinet'] },
      { klasa: '--alert', etykieta: 'Waga', wartosc: '113,2 kg', linie: ['extra: ocena wg BMI', 'zr: 12.11.2026 pacjent', 'zr: 08.09.2026 gabinet', 'zm-v zm-v--alert: 118,0 kg'] },
      { klasa: '--alert', etykieta: 'BMI', wartosc: '35,7 kg/m²', linie: ['extra: Otyłość II stopnia', 'zr: masa 12.11 · wzrost 08.09'] },
      { klasa: '', etykieta: 'Masa ciała docelowa', wartosc: '78,9 kg', linie: ['sub: −34,3 kg do górnej granicy normy', 'sub-alt: −18,1 kg do BMI 30 — koniec otyłości'] },
      { klasa: '', etykieta: 'Skale odniesienia', wartosc: 'OLAF · BMI', linie: ['sub: wzrost — siatki OLAF (18 lat)', 'sub-alt: masa ciała — standardy BMI dla dorosłych'] },
    ]);
    await expect(page.locator('.vilda-patient-hero-meta').first()).toHaveText('42 lata 6 mies. · M');
    await leczenie(page);
    expect((await opisKarty(page)).kafelki[3]).toEqual(['BMI', '35,7', '−9,1% od włączenia · masa 12.11 · wzrost 08.09']);
  });

  test('SD-4 „+ Kontynuacja” zmienia „Status” bez ponownego otwarcia Karty; usunięcie wpisu przywraca kafelki wizyty', async ({ page }) => {
    test.setTimeout(180_000);
    await otworz(page);
    const pid = await zapiszPacjenta(page, A_BEZ_WPISU);
    await karta(page, pid);
    let s = await sekcjaPomiaru(page);
    expect([s.tryb, s.nota]).toEqual([null, NOTA_WIZYTY_A]);
    expect(s.kafelki).toEqual(KAFELKI_WIZYTY_A);

    await leczenie(page);
    await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await expect(okno).toBeVisible();
    await okno.locator('#vdoDate').fill('2026-11-12');
    await okno.locator('#vdoW').fill('73,4');
    await okno.getByRole('radiogroup', { name: 'Kto zmierzył masę' }).getByRole('radio', { name: 'Pacjent' }).click();
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (3)');

    await status(page);
    await expect(tresc(page, 'antro').locator('.vilda-patient-stats-grid').first()).toHaveAttribute('data-pomiar', 'szacunek');
    s = await sekcjaPomiaru(page);
    expect(s.kafelki).toEqual(KAFELKI_A);
    expect(s.nota).toContain('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia).');
    expect(await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots.length, pid), 'wpis nie tworzy wersji wizyty').toBe(1);

    await leczenie(page);
    await widokKarty(page, 'wpisy').click();
    page.once('dialog', (d) => d.accept());
    await kartaOtylosci(page).getByRole('button', { name: /Usuń wpis z 12.11.2026/ }).click();
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (2)');
    await status(page);
    await expect(tresc(page, 'antro').locator('.vilda-patient-stats-grid').first()).not.toHaveAttribute('data-pomiar', /.+/);
    s = await sekcjaPomiaru(page);
    expect([s.tryb, s.nota]).toEqual([null, NOTA_WIZYTY_A]);
    expect(s.kafelki).toEqual(KAFELKI_WIZYTY_A);
  });

  test('SD-5 wpis z własnym wzrostem: wszystko zmierzone tego dnia; pacjent bez dziennika: „Status” jak dotąd', async ({ page }) => {
    test.setTimeout(180_000);
    await otworz(page);
    const zeWzrostem = await zapiszPacjenta(page, A_WPIS_ZE_WZROSTEM);
    await karta(page, zeWzrostem);
    let s = await sekcjaPomiaru(page);
    expect(s.tryb).toBe('pomiar');
    expect(s.nota).toBe('Masa i wzrost z 12.11.2026 — od pacjenta (Wpisy leczenia).');
    expect(s.kafelki.map((k) => [k.etykieta, k.wartosc, k.linie.filter((l) => l.startsWith('zr')).join(' | ')])).toEqual([
      ['Wzrost', '163,4 cm', 'zr: 12.11.2026 pacjent'], ['Waga', '73,4 kg', 'zr: 12.11.2026 pacjent'], ['BMI', '27,5 kg/m²', ''], ["Wskaźnik Cole'a", '143,2%', '']]);
    await expect(tresc(page, 'antro').locator('.vilda-patient-stat--szac, .vilda-patient-stat-zm')).toHaveCount(0);

    const bez = await zapiszPacjenta(page, BEZ_LECZENIA);
    await karta(page, bez);
    s = await sekcjaPomiaru(page);
    expect([s.tryb, s.nota]).toEqual([null, NOTA_WIZYTY_A]);
    expect(s.kafelki).toEqual(KAFELKI_WIZYTY_A);
    await expect(tresc(page, 'antro').locator('.vilda-patient-stat-zr')).toHaveCount(0);
  });

  test('SD-6 kafelki sekcji „Pomiar” jednego rozmiaru w czterech kolumnach, treść w kafelku, bez przewijania w bok (1440 i 1180 px)', async ({ page }) => {
    test.setTimeout(180_000);
    await otworz(page);
    const ids = [await zapiszPacjenta(page, A), await zapiszPacjenta(page, B), await zapiszPacjenta(page, C)];
    for (const szer of [1440, 1180]) {
      await page.setViewportSize({ width: szer, height: 1000 });
      for (const id of ids) {
        await karta(page, id);
        const g = await geometriaPomiaru(page);
        expect(g.kolumny, `${szer} px: cztery kolumny`).toBe(4);
        expect(g.szerokosci, `${szer} px: jedna szerokość`).toHaveLength(1);
        expect(g.wysokosci, `${szer} px: jedna wysokość`).toHaveLength(1);
        expect(g.wylewa, `${szer} px: treść mieści się w kafelku`).toBe(false);
        expect(await bezPrzewijaniaWBok(page)).toBe(true);
      }
    }
  });
});
