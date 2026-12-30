import { expect, test } from '../support/test-czas.mjs';
import {
  O1,
  aktywna,
  bezPrzewijaniaWBok,
  karta,
  kartaOtylosci,
  opisKarty,
  otworz,
  paski,
  uGory,
  widokKarty,
  zakladki,
  zapisz
} from '../support/karta-leczenie.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

// P-KARTA-LECZENIE, etap 2 (makieta hybrydy zaakceptowana 2026-11-19, „zaczynaj etap 2” 2026-11-21;
// docs/KARTA_LECZENIE_PLAN.md). Karta pacjenta na PRAWDZIWEJ stronie (komputer): grupa leczenia otyłości w zakładce
// „Leczenie” jest jedną kartą leczenia z „+ Kontynuacja” w nagłówku i przełącznikiem „Przegląd | Wpisy (N) | Analiza”.
// Dane wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-19T11:00:00Z' });

const O1_PRZEGLAD = [['Aktualna dawka', '2,4 mg', '1×/tydz. · od 10.11.2026'], ['Czas leczenia', '20 tyg.', 'od 23.06.2026 (17 l. 6 mies.)'],
  ['Masa', '84 kg', '−7,9 kg (−8,6%) od włączenia'], ['BMI', '34,1', '−8,6% od włączenia · próg ChPL ≥5%']];
// P-OCENA-OD-DAWKI (Z32): termin z wpisu z 2,4 mg (10.11.2026 + 12 tyg.); dotąd „oceń po 12 tyg.”, liczone z założonego czasu zwiększania dawki.
const O1_LINIA = '⏳Za wcześnie na ocenę — oceń od 02.02.2027Dawka 2,4 mg we wpisach od 10.11.2026.Szczegóły oceny';

async function leczenie(page) {
  await zakladki(page).filter({ hasText: 'Leczenie' }).click();
  await expect(kartaOtylosci(page)).toBeVisible();
}
async function kontynuacja(page, { data, masa, wzrost }) {
  await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
  const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
  await expect(okno).toBeVisible();
  await okno.locator('#vdoDate').fill(data);
  await okno.locator('#vdoW').fill(masa);
  if (wzrost) await okno.locator('#vdoH').fill(wzrost);
  await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
  await expect(okno).toBeHidden();
}
const wpisy = (page) => page.locator('.vilda-ko-karta .vdo-list:not(.vdo-list-deleted) > .vdo-item');

test.describe('Karta pacjenta — karta leczenia otyłości z przełącznikiem (komputer)', () => {
  test('KO-1 O1: nagłówek z „+ Kontynuacja”, „Przegląd” (4 kafelki 1 × 4, linia oceny), „Szczegóły oceny” → „Analiza”, „Wpisy (2)”', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapisz(page, O1);
    await karta(page, pid);
    await leczenie(page);
    const k = kartaOtylosci(page);

    // Nagłówek: znacznik, stan, „+ Kontynuacja” po prawej; bez pól podsumowania (Lek, Substancja, Włączenie, …).
    await expect(k.locator('.vilda-gh-summary-head > .vilda-gh-summary-badge')).toHaveText('Leczenie otyłości — Wegovy');
    await expect(k.locator('.vilda-gh-summary-head > .vilda-gh-summary-chip')).toHaveText('aktywne');
    const dodaj = k.locator('.vilda-gh-summary-head').getByRole('button', { name: 'Kontynuacja' });
    await expect(dodaj).toBeVisible();
    await expect(k.locator('.vilda-gh-summary-grid')).toHaveCount(0);
    const uklad = await k.evaluate((el) => {
      const r = (s) => el.querySelector(s).getBoundingClientRect();
      return { karta: r(':scope > .vilda-gh-summary-head').right, przycisk: r('.vdo-add').right, odznaka: r('.vilda-gh-summary-badge').right, przyciskL: r('.vdo-add').left };
    });
    expect(uklad.karta - uklad.przycisk, '„+ Kontynuacja” przy prawej krawędzi').toBeLessThan(2);
    expect(uklad.przyciskL).toBeGreaterThan(uklad.odznaka);

    // Przełącznik i „Przegląd”.
    expect(await opisKarty(page)).toEqual({ przelacznik: ['Przegląd', 'Wpisy (2)', 'Analiza'], wybrany: 'Przegląd', widoczne: ['przeglad'],
      kafelki: O1_PRZEGLAD, linia: O1_LINIA });
    await expect(page.getByRole('tablist', { name: /Leczenie otyłości/ })).toBeVisible();
    await expect(widokKarty(page, 'przeglad')).toHaveAttribute('aria-selected', 'true');
    const kafelki = await k.locator('.vilda-ko-kafel').evaluateAll((ts) => ts.map((t) => Math.round(t.getBoundingClientRect().top)));
    expect(new Set(kafelki).size, 'komputer: kafelki 1 × 4').toBe(1);
    await expect(k.locator('.vilda-ko-werdykt')).toHaveCSS('border-top-style', 'dashed');
    await expect(k.locator('.vdo')).toBeHidden();
    await expect(k.locator('.vilda-gha-panel')).toBeHidden();

    // „Szczegóły oceny” → „Analiza”, pole oceny u góry widoku; panel bez belki „Dane analityczne — otyłość”.
    await k.getByRole('button', { name: 'Szczegóły oceny' }).click();
    await expect(widokKarty(page, 'analiza')).toHaveAttribute('aria-selected', 'true');
    const pole = k.locator('.vilda-oba-verdict');
    await expect(pole).toBeVisible();
    await expect(pole.locator('.vilda-oba-vt')).toHaveText('Za wcześnie na ocenę — oceń od 02.02.2027');
    await expect.poll(() => uGory(page, () => document.querySelector('.vilda-ko-karta .vilda-oba-verdict')), { message: 'pole oceny u góry widoku' }).toBe(true);
    await expect(pole).toBeFocused();
    await expect(k.locator('.vilda-gha-btn')).toHaveCount(0);
    await expect(k.locator('.vilda-ko-cicha')).toHaveText('Wegovy (semaglutyd) – s.c. 1×/tydz. · Semaglutyd (agonista receptora GLP‑1) · 2 punkty kontrolne');
    await expect(k.locator('.vilda-gha-sec')).toHaveText(['Przebieg leczenia otyłościA', 'Odpowiedź na leczenieB', 'Dawka a przebieg leczeniaA']);
    await expect(k.locator('.vilda-oba-chartbox svg')).toBeVisible();
    await k.locator('.vilda-oba-seg button[data-p="bmi"]').click();
    await expect(k.locator('.vilda-oba-legend')).toContainText('BMI (kg/m²)');
    await expect(dodaj, '„+ Kontynuacja” w każdym widoku').toBeVisible();

    // „Wpisy (2)”: sekcja bez nagłówka; „Jak działa dziennik leczenia ⌄” rozwija objaśnienia.
    await widokKarty(page, 'wpisy').click();
    await expect(k.locator('.vdo')).toBeVisible();
    await expect(k.locator('.vdo-title')).toHaveCount(0);
    await expect(wpisy(page)).toHaveCount(2);
    const jak = k.getByRole('button', { name: 'Jak działa dziennik leczenia' });
    await expect(jak).toHaveAttribute('aria-expanded', 'false');
    await expect(k.locator('.vdo-intro')).toBeHidden();
    await jak.click();
    await expect(jak).toHaveAttribute('aria-expanded', 'true');
    await expect(k.locator('.vdo-intro')).toHaveText('Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany. Wpis z masą od pacjenta nie tworzy wizyty i nie zmienia jej pomiarów.');
    await expect(k.locator('.vdo-jak-tresc .vdo-hint').first()).toBeVisible();
    await expect(k.getByRole('button', { name: 'Edytuj w DocPro →' })).toHaveCount(0);
    await expect((await rozwin(wpisy(page).last())).getByRole('button', { name: 'Edytuj w DocPro →' })).toBeVisible();
    await expect(dodaj).toBeVisible();
    expect(await bezPrzewijaniaWBok(page)).toBe(true);
  });

  test('KO-2 zapis wpisu z „Wpisów” zostawia „Wpisy” (N + 1, Przegląd i pasek przeliczone); zapis z „Przeglądu” przechodzi na „Wpisy”', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapisz(page, O1);
    await karta(page, pid);
    await leczenie(page);
    await widokKarty(page, 'wpisy').click();
    await kontynuacja(page, { data: '2026-11-17', masa: '82,5', wzrost: '157' });
    await expect(wpisy(page)).toHaveCount(3);
    expect(await opisKarty(page)).toEqual(expect.objectContaining({ przelacznik: ['Przegląd', 'Wpisy (3)', 'Analiza'], wybrany: 'Wpisy (3)', widoczne: ['wpisy'] }));
    await expect(aktywna(page)).toHaveText('Leczenie');
    await expect(paski(page).locator('.vilda-kl-pasek-t')).toHaveText('2,4 mg · 21 tyg. · BMI −10,2%');
    await widokKarty(page, 'przeglad').click();
    expect((await opisKarty(page)).kafelki).toEqual([['Aktualna dawka', '2,4 mg', '1×/tydz. · od 10.11.2026'], ['Czas leczenia', '21 tyg.', 'od 23.06.2026 (17 l. 6 mies.)'],
      ['Masa', '82,5 kg', '−9,4 kg (−10,2%) od włączenia'], ['BMI', '33,5', '−10,2% od włączenia · próg ChPL ≥5%']]);

    // zapis z „Przeglądu” — karta pokazuje nowy wpis na liście (P-OTYLOSC-DO-KARTY, etap 4, PR C; dotąd zostawała na „Przeglądzie”)
    await kontynuacja(page, { data: '2026-11-18', masa: '82,1', wzrost: '157' });
    await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (4)');
    expect(await opisKarty(page)).toEqual(expect.objectContaining({ wybrany: 'Wpisy (4)', widoczne: ['wpisy'] }));
    await widokKarty(page, 'przeglad').click();
    expect((await opisKarty(page)).kafelki[2]).toEqual(['Masa', '82,1 kg', '−9,8 kg (−10,7%) od włączenia']);
    await expect(paski(page).locator('.vilda-kl-pasek-t')).toHaveText('2,4 mg · 21 tyg. · BMI −10,7%');
  });

  test('KO-6 dwa cykle: „Przegląd” z bieżącego cyklu, przełącznik cykli w „Analizie” (zmienia panel, nie „Przegląd”)', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const W = O1.obesityTherapyPoints[0];
    const cykl1 = [{ ...W, id: 'c1-w', dateISO: '2025-06-10', ageYears: 16, ageMonths: 6, weight: 95, height: 156 },
      { ...W, id: 'c1-k', type: 'continue', dateISO: '2025-10-14', ageYears: 16, ageMonths: 10, weight: 92, height: 156.5, dose: '1 mg' },
      { ...W, id: 'c1-z', type: 'end', dateISO: '2025-12-09', ageYears: 16, ageMonths: 11, weight: 92.5, height: 156.5, dose: '' }];
    const pid = await zapisz(page, { ...O1, obesityTherapyPoints: [...cykl1, ...O1.obesityTherapyPoints] });
    await karta(page, pid);
    await leczenie(page);
    const k = kartaOtylosci(page);
    await expect(k.locator('.vilda-gh-summary-head .vilda-gh-summary-chip')).toHaveText(['aktywne', 'cykl 2 z 2']);
    expect(await opisKarty(page)).toEqual(expect.objectContaining({ kafelki: O1_PRZEGLAD, linia: O1_LINIA }));
    await widokKarty(page, 'analiza').click();
    await expect(k.locator('.vilda-ko-cicha')).toHaveText('Wegovy (semaglutyd) – s.c. 1×/tydz. · Semaglutyd (agonista receptora GLP‑1) · 2 punkty kontrolne w cyklu (5 łącznie)');
    const cykle = k.locator('.vilda-ob-seg button');
    await expect(cykle).toHaveText(['Cykl 2 · Wegovy · bieżący', 'Cykl 1 · Wegovy']);
    await cykle.nth(1).click();
    await expect(k.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText(/^Cykl zakończony/);
    expect(await opisKarty(page)).toEqual(expect.objectContaining({ wybrany: 'Analiza', kafelki: O1_PRZEGLAD, linia: O1_LINIA }));
    // „Szczegóły oceny” z „Przeglądu” (linia opisuje cykl 2) — panel wraca do bieżącego cyklu
    await widokKarty(page, 'przeglad').click();
    await k.getByRole('button', { name: 'Szczegóły oceny' }).click();
    await expect(widokKarty(page, 'analiza')).toHaveAttribute('aria-selected', 'true');
    await expect(cykle.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(k.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Za wcześnie na ocenę — oceń od 02.02.2027');
    await expect(k.locator('.vilda-oba-verdict')).toBeFocused();
  });

});
