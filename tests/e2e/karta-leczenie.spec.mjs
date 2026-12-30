import { expect, test } from '../support/test-czas.mjs';
import {
  O1,
  aktywna,
  bezPrzewijaniaWBok,
  karta,
  opisPaska,
  otworz,
  paski,
  polozenieZakladek,
  tresc,
  zakladki,
  zapisz
} from '../support/karta-leczenie.mjs';

// P-KARTA-LECZENIE, etap 1 (decyzje właściciela 2026-11-19, D1–D5; docs/KARTA_LECZENIE_PLAN.md). Karta pacjenta na
// PRAWDZIWEJ stronie (komputer): bloki leczenia w zakładce „Leczenie” (druga, po „Status”), nad paskiem zakładek pasek
// leczenia — przycisk otwierający zakładkę. Pacjenci jak na zaakceptowanej makiecie: O1 (nastolatka na Wegovy, 2 punkty,
// przed oknem oceny), G1 (chłopiec na GH, 7 punktów), X1 (GH zakończone + Wegovy trwa) i pacjent bez leczenia.
// Dane wyłącznie FIKCYJNE; sejf zakładany w teście. Pigułka od P-OCENA-OD-DAWKI (Z32) podaje datę: 12 tyg. od wpisu z 2,4 mg (10.11.2026).
test.use({ serviceWorkers: 'block', chwila: '2026-11-19T11:00:00Z' });

test.describe('Karta pacjenta — zakładka „Leczenie” i pasek leczenia (komputer)', () => {
  test('KL-1 O1: Status pod zakładkami, pasek z wartościami i pigułką; klik → „Leczenie”; „+ Kontynuacja” przebudowuje grupę w zakładce i pasek', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    const pid = await zapisz(page, O1);
    await karta(page, pid);

    // Status domyślnie; siedem zakładek, „Leczenie” druga; bloki leczenia schowane w zakładce, nad zakładkami tylko pasek.
    await expect(zakladki(page)).toHaveText(['Status', 'Leczenie', 'Siatki centylowe', 'Notatki', 'Historia', 'Badania', 'Plany opieki']);
    await expect(aktywna(page)).toHaveText('Status');
    await expect(tresc(page, 'antro')).toBeVisible();
    await expect(tresc(page, 'leczenie')).toBeHidden();
    await expect(page.locator('.vdo')).toBeHidden();
    await expect(page.locator('.vilda-auth-patient-card > .vilda-gh-summary, .vilda-auth-patient-card > .vilda-ob-dz')).toHaveCount(0);
    const kolejnosc = await page.evaluate(() => [...document.querySelector('.vilda-auth-patient-card').children]
      .map((c) => c.className.split(' ')[0]).filter((c) => /hero|kl-paski|patient-tabs$/.test(c)));
    expect(kolejnosc).toEqual(['vilda-patient-hero', 'vilda-kl-paski', 'vilda-patient-tabs']);

    await expect(paski(page)).toHaveCount(1);
    const pasek = page.getByRole('button', { name: 'Leczenie otyłości — Wegovy: otwórz zakładkę Leczenie' });
    await expect(pasek).toBeVisible();
    expect(await opisPaska(pasek)).toEqual({ odznaka: 'Leczenie otyłości — Wegovy', stan: 'aktywne', wartosci: '2,4 mg · 20 tyg. · BMI −8,6%',
      pigulka: '⏳ oceń od 02.02.2027', pominiete: '0', wysokosc: expect.any(Number) });
    const opis = await opisPaska(pasek);
    expect(opis.wysokosc, 'komputer: jedna linia, ok. 52 px').toBeLessThanOrEqual(56);
    await expect(pasek.locator('.vilda-kl-pasek-idz')).toHaveText('Leczenie →');
    await expect(pasek.locator('.vilda-kl-pasek-idz')).toBeVisible();
    await expect(pasek.locator('.vilda-kl-pasek-chev')).toBeHidden();
    expect(await bezPrzewijaniaWBok(page)).toBe(true);

    // Klik paska: zakładka „Leczenie”, pasek zakładek w tym samym miejscu Karty, przewinięcie do początku zawartości.
    const przed = await polozenieZakladek(page);
    await pasek.click();
    await expect(aktywna(page)).toHaveText('Leczenie');
    await expect(tresc(page, 'leczenie')).toBeVisible();
    await expect(tresc(page, 'antro')).toBeHidden();
    // P-KARTA-LECZENIE, etap 2: karta leczenia na „Przeglądzie” jest krótka — przy 1000 px cała zakładka mieści się
    // w oknie i Karty nie da się przewinąć dalej; wtedy pasek zakładek zostaje tam, gdzie był (dotąd zawsze < 40 px).
    await expect.poll(() => page.evaluate(() => {
      const z = document.querySelector('.vilda-auth-patient-card .vilda-patient-tabs').getBoundingClientRect().top;
      const r = document.getElementById('vilda-auth-ui-root');
      return z < 40 || r.scrollTop >= r.scrollHeight - r.clientHeight - 1;
    }), { message: 'pasek zakładek u góry widoku albo Karta przewinięta do końca' }).toBe(true);
    expect((await polozenieZakladek(page)).wKarcie, 'D4: pasek zakładek nie zmienia położenia w Karcie').toBe(przed.wKarcie);
    await expect(paski(page), 'pasek leczenia zostaje nad zakładkami').toHaveCount(1);

    // Bloki działają w zakładce: podsumowanie, „Wpisy leczenia”, „Dane analityczne — otyłość” z oceną.
    // P-KARTA-LECZENIE, etap 2: panel otyłości to widok „Analiza” karty leczenia (dotąd belka „Dane analityczne — otyłość”).
    const lecz = tresc(page, 'leczenie');
    await expect(lecz.locator('.vilda-gh-summary-badge')).toHaveText('Leczenie otyłości — Wegovy');
    await expect(lecz.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item')).toHaveCount(2);
    await lecz.getByRole('tab', { name: 'Analiza' }).click();
    await expect(lecz.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Za wcześnie na ocenę — oceń od 02.02.2027');

    // „+ Kontynuacja” otwiera okno; zapis wpisu przebudowuje grupę W ZAKŁADCE i odświeża pasek.
    await lecz.getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await expect(okno).toBeVisible();
    await okno.locator('#vdoDate').fill('2026-11-17');
    await okno.locator('#vdoW').fill('82,5');
    await okno.locator('#vdoH').fill('157');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(lecz.locator('.vdo-list:not(.vdo-list-deleted) > .vdo-item')).toHaveCount(3);
    await expect(page.locator('.vilda-auth-patient-card .vdo')).toHaveCount(1);
    await expect(page.locator('.vilda-auth-patient-card > .vilda-ob-dz, .vilda-auth-patient-card > .vilda-gh-summary')).toHaveCount(0);
    await expect(aktywna(page)).toHaveText('Leczenie');
    await expect(paski(page)).toHaveCount(1);
    await expect(paski(page).locator('.vilda-kl-pasek-t')).toHaveText('2,4 mg · 21 tyg. · BMI −10,2%');
    await expect(paski(page).locator('.vilda-kl-pigulka')).toHaveText('⏳ oceń od 02.02.2027');
    expect((await polozenieZakladek(page)).wKarcie).toBe(przed.wKarcie);
  });

});
