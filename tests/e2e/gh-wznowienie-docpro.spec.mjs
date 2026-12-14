import { expect, test } from '../support/test-czas.mjs';
import {
  K10, K8, KONTYNUACJA_PO_Z, KURS_2, W7, Z9, docPro, komunikat, punkty, wizyta, wsteczny, zaloguj, zamknijKomunikat,
} from '../support/gh-wznowienie.mjs';
import { otworzPomiaryWzrostu, przyciskPunktuGh, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';
import { karta, tresc } from '../support/karta-leczenie.mjs';

// P-GH-WZNOWIENIE, część 2 (decyzje właściciela 2026-11-20, W2; docs/clinical/ALGORITHMS.md) — komputer. Wpis
// wznowienia leczenia GH na PRAWDZIWYM DocPro: Włączenie po Zakończeniu przyciskiem karty i formularzem wstecznym,
// odmowa Kontynuacji po Zakończeniu bez nowego Włączenia, tabela z wierszem „Kurs 2 — …”, metryki i B.64 z kursu 2;
// lista z monitora w Karcie pacjenta („kurs 2 z 2”); wiersz na Start po Zakończeniu prowadzi do Włączenia (5a: przez okno
// „Dodaj punkt wsteczny” Karty pacjenta zamiast panelu wiersza).
// Listę startową zasiewamy w pamięci modułu, jak inne testy GH. Dane wyłącznie FIKCYJNE; własne konto sejfu.
test.use({ serviceWorkers: 'block' });

// 5a (E5 3–4): GH w DocPro jest tylko do odczytu. GW-E1 i GW-E2 sprawdzają zapis, odmowy i edycję punktów w monitorze
// DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs), więc działają w trybie edycji DocPro.
test.describe('GW-E1–E2 w trybie edycji DocPro: wznowienie i odmowy w monitorze GH', () => {
  test.use({ ghDocProTrybEdycji: true });

  test('GW-E1: wznowienie przyciskiem karty po Zakończeniu, odmowa Kontynuacji po Zakończeniu, tabela „Kurs 2”, metryki i B.64 z kursu 2, edycja Zakończenia kursu 1, Karta pacjenta „kurs 2 z 2”', async ({ page }) => {
    test.setTimeout(150_000);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await docPro(page, [W7, K8, Z9]);
    await expect(page.locator('#ghTherapyStartHint')).toBeVisible();
    await expect(page.locator('#ghTherapyStartHint')).toHaveText('Aby wznowić leczenie, dodaj „Włączenie leczenia”.');

    // Kontynuacja z bieżącej wizyty (10 l. 0 mies.) po Zakończeniu — odmowa, lista bez zmian.
    await page.click('#btnGhContinue');
    await expect(komunikat(page)).toHaveText(KONTYNUACJA_PO_Z);
    await zamknijKomunikat(page);
    expect(await punkty(page)).toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0]]);

    // Włączenie (wznowienie) przyciskiem karty — przyjęte.
    await page.click('#btnGhStart');
    await expect.poll(() => punkty(page)).toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0], ['start', 10, 0]]);
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    await expect(page.locator('#ghTherapyStartHint')).toBeHidden();
    await expect(page.locator('#ghTherapyTbody tr.gh-kurs-row')).toHaveText([KURS_2]);
    // Kurs 2 ma tylko Włączenie: B.64 nie ocenia przerwy ani kursu 1.
    await expect(page.locator('#ghB64ResponseNote')).toHaveCount(0);

    // Kontynuacja 11 l. 0 mies. formularzem wstecznym (rodzaje: Włączenie niedostępne).
    await page.click('#btnGhRetro');
    await expect(page.locator('#ghRetroType option[value="start"]')).toBeDisabled();
    await expect(page.locator('#ghRetroType')).toHaveValue('continue');
    await page.evaluate(() => window.ghCancelRetroForm());
    await wsteczny(page, 'continue', 11, 0, 30, 137, '0.9');
    await expect.poll(() => punkty(page)).toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0], ['start', 10, 0], ['continue', 11, 0]]);
    const ids = await page.evaluate(() => Array.from(document.querySelectorAll('#ghTherapyTbody tr')).map((tr) => (tr.classList.contains('gh-kurs-row')
      ? `#${tr.textContent}` : (tr.querySelector('.edit-gh-pt-btn') || { getAttribute: () => null }).getAttribute('data-id'))).filter(Boolean));
    const [w10, k11] = await page.evaluate(() => window.ghTherapyPoints.slice(3).map((p) => String(p.id)));
    expect(ids).toEqual([W7.id, K8.id, Z9.id, `#${KURS_2}`, w10, k11]);
    await expect(page.locator('#ghTherapyMetricsBody tr.gh-kurs-row')).toHaveText([KURS_2]);
    await expect(page.locator('#ghB64ResponseNote')).toContainText('wynosi 7,0 cm/rok (z 12 mies.)');
    const metryki = await page.evaluate(() => window.ghTherapyMetrics.map((m) => [m.Gw_kurs, m.gv_abs == null ? null : Math.round(m.gv_abs * 10) / 10]));
    expect(metryki).toEqual([[1, null], [1, 7], [1, 6], [2, null], [2, 7]]);

    // Przegląd: Zakończenie kursu 1 po wznowieniu da się edytować (poprawka wzrostu) — kursy zostają dwa.
    await page.click(`.edit-gh-pt-btn[data-id="${Z9.id}"]`);
    await page.evaluate(() => {
      const o = document.getElementById('ghEditOverlay');
      const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
      if (b) b.click();
    });
    await page.fill('#ghEditHeight', '123.5');
    await page.click('#btnGhEnd');
    await expect(page.locator('#ghTherapyEditContainer')).toBeHidden();
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
    expect(await page.evaluate((id) => window.ghTherapyPoints.find((p) => p.id === id).height, Z9.id)).toBe(123.5);
    await expect(page.locator('#ghTherapyTbody tr.gh-kurs-row')).toHaveText([KURS_2]);

    // Lista z monitora w rekordzie pacjenta → Karta pacjenta: kurs 2 z 2, Włączenie z kursu 2.
    const pid = await page.evaluate(async () => (await window.VildaVault.savePatient({
      name: 'Fikcyjny Wznowiony',
      user: { lastName: 'Fikcyjny', firstName: 'Wznowiony', sex: 'M', age: 11, ageMonths: 0, height: 137, weight: 30 },
      ghTherapyPoints: window.ghTherapyPoints,
    }, { dedup: false })).patientId);
    await karta(page, pid);
    await page.getByRole('button', { name: 'Leczony hormonem wzrostu (rhGH): otwórz zakładkę Leczenie' }).click();
    const lecz = tresc(page, 'leczenie');
    await expect(lecz.locator('.vilda-gh-summary-head .vilda-gh-summary-chip')).toHaveText(['aktywne', 'kurs 2 z 2']);
    // P-KARTA-LECZENIE, etap 3 (zmiana zamierzona): pole „Włączenie” zniknęło z karty GH — wiek Włączenia kursu jest
    // podpisem kafelka „Czas leczenia” (dotąd „Włączeniew wieku 10 l. 0 mies.”).
    await expect(lecz.locator('.vilda-gh-summary')).toContainText('Czas leczenia');
    await expect(lecz.locator('.vilda-ko-kafel', { hasText: 'Czas leczenia' }).locator('.vilda-ko-sub')).toHaveText('od 10 l. 0 mies.');
    expect(bledy).toEqual([]);
  });

  test('GW-E2: stary zapis W2 (Kontynuacja po Zakończeniu): podpowiedź, dopisanie Włączenia formularzem wstecznym (później niż pierwszy punkt — odmowa; w wieku Kontynuacji — odmowa „wiek zajęty”, P-GH-JEDEN-WIEK)', async ({ page }) => {
    test.setTimeout(150_000);
    await docPro(page, [W7, Z9, K10]);
    await expect(page.locator('#ghTherapyStartHint')).toContainText('Kurs 2 (po „Zakończeniu leczenia”) nie ma punktu „Włączenie leczenia”.');
    await expect(page.locator('#ghTherapyTbody tr.gh-kurs-row')).toHaveText(['Kurs 2 — bez Włączenia (pierwszy punkt w wieku 10 l. 0 mies.)']);
    // Formularz wsteczny: Włączenie dostępne i wybrane (kurs bez Włączenia).
    await page.click('#btnGhRetro');
    await expect(page.locator('#ghRetroType')).toHaveValue('start');
    await expect(page.locator('#ghRetroType option[value="end"]')).toBeEnabled();
    await page.evaluate(() => window.ghCancelRetroForm());
    await wsteczny(page, 'start', 10, 6, 28, 133);
    await expect(komunikat(page)).toHaveText('„Włączenie leczenia” nie może być późniejsze niż pierwszy punkt tego kursu leczenia.');
    await zamknijKomunikat(page);
    await page.evaluate(() => window.ghCancelRetroForm());
    // ZM 5 (P-GH-JEDEN-WIEK): w wieku Kontynuacji 10 l. 0 mies. — odmowa „wiek zajęty”, nic nie zapisano.
    await wsteczny(page, 'start', 10, 0, 27, 130);
    await expect(komunikat(page)).toHaveText('W wieku 10 l. 0 mies. pacjent ma już punkt leczenia GH.');
    await zamknijKomunikat(page);
    expect(await punkty(page)).toEqual([['start', 7, 0], ['end', 9, 0], ['continue', 10, 0]]);
    await page.evaluate(() => window.ghCancelRetroForm());
    await wsteczny(page, 'start', 9, 6, 26, 127);
    await expect.poll(() => punkty(page)).toEqual([['start', 7, 0], ['end', 9, 0], ['continue', 10, 0], ['start', 9, 6]]);
    await expect(page.locator('#ghTherapyTbody tr.gh-kurs-row')).toHaveText(['Kurs 2 — wznowienie w wieku 9 l. 6 mies.']);
    await expect(page.locator('#ghTherapyStartHint')).toBeHidden();
    // Kontynuacja z karty (bieżąca wizyta 10 l. 0 mies. → 11 l. 0 mies.) znów przechodzi.
    await wizyta(page, 11, 0, 30, 137);
    await page.click('#btnGhContinue');
    await expect.poll(() => punkty(page).then((l) => l.length)).toBe(5);
    await expect(page.locator('#ghInfoOverlay')).toHaveCount(0);
  });
});

// 5a (E5 8, 5A 5–6): panel wiersza („＋ Zapisz jako punkt leczenia GH”) jest zawsze nieaktywny i się nie otwiera — punkt
// z pomiaru wiersza dodaje się w Karcie pacjenta: „Dodaj punkt GH w Karcie pacjenta” otwiera Kartę na „Punktach leczenia”
// z oknem „Dodaj punkt wsteczny” z pomiarem wiersza. Reguła kursów po Zakończeniu bez zmian: Kontynuacja w wieku wiersza —
// odmowa (tekst KONTYNUACJA_PO_Z, nic nie zapisano), Zakończenie nieaktywne, „Włączenie leczenia” (wznowienie) — zapis.
test('GW-E3: wiersz na Start po Zakończeniu — „Dodaj punkt GH w Karcie pacjenta”, okno punktu wstecznego z pomiarem wiersza: Kontynuacja — odmowa, zapis wznowienia „Włączenie leczenia”', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await page.waitForFunction(() => Boolean(window.VildaProAccess) && Boolean(window.VildaGhPunktZWiersza));
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const t = document.getElementById('resultsModeToggle');
    if (t && !t.checked) { t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }
    const b = document.getElementById('consent-banner');
    if (b) b.remove();
  });
  const name = 'Fikcyjny Wznowiony';
  await wczytajWizyteWzrostowa(page, {
    name, user: { lastName: 'Fikcyjny', firstName: 'Wznowiony', sex: 'M', age: 10, ageMonths: 6, height: 133, weight: 28, measuredAtISO: '2026-06-17' },
    advanced: { name, data: { name, sex: 'M', currentAgeMonths: 126, currentHeight: 133, currentWeight: 28,
      measurements: [{ ageMonths: 120, height: 130, weight: 27 }] } },
    ghTherapyPoints: [W7, K8, Z9],
  });
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(3);
  const manualIndex = await page.locator('#advMeasurements .measure-row').evaluateAll(rows =>
    rows.findIndex(row => !row.getAttribute('data-gh-id') && row.querySelector('.adv-height').value === '130'));
  // Dawny przycisk panelu wiersza: nieaktywny; stan pomiaru „gotowy” — po Zakończeniu ten wiek przyjmie Włączenie (nie przerwa).
  const dawny = page.locator('#advMeasurements .measure-row').nth(manualIndex).locator('.gh-z-wiersza-btn');
  await expect(dawny).toBeDisabled();
  await expect(dawny).toHaveAttribute('title', 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.');
  await expect(dawny).toHaveAttribute('data-gh-stan', 'gotowy');
  await expect(dawny).toHaveAttribute('data-gh-powod', '');
  const dialog = await otworzPomiaryWzrostu(page);
  const dodaj = await przyciskPunktuGh(dialog, manualIndex);
  await expect(dodaj).toHaveText('Dodaj punkt GH w Karcie pacjenta');
  await expect(dodaj).not.toHaveAttribute('aria-disabled', 'true');
  await expect(dialog.locator(`[id="${await dodaj.getAttribute('aria-describedby')}"]`))
    .toHaveText('Otworzy Kartę pacjenta: „Punkty leczenia” › „Dodaj punkt wsteczny” z tym pomiarem (10 l. 0 mies., 130 cm, 27 kg).');
  await dodaj.click();
  await expect(dialog).toBeHidden();
  const okno = page.locator('#vhomeGhPointDialog');
  await expect(okno).toBeVisible();
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(okno).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  await expect(page.locator('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vilda-kg-seg')
    .getByRole('tab', { name: 'Punkty leczenia', exact: true })).toHaveAttribute('aria-selected', 'true');
  // Pomiar wiersza w oknie.
  await expect(okno.getByLabel('Wiek: lata', { exact: true })).toHaveValue('10');
  await expect(okno.getByLabel('miesiące', { exact: true })).toHaveValue('0');
  await expect(okno.getByLabel('Wzrost (cm)', { exact: true })).toHaveValue('130,0');
  await expect(okno.getByLabel('Masa (kg)', { exact: true })).toHaveValue('27,0');
  // Rodzaj po Zakończeniu: Zakończenie nieaktywne; Kontynuacja w wieku wiersza — odmowa przy zapisie, lista bez zmian.
  const rodzaj = okno.getByLabel('Rodzaj punktu');
  expect(await rodzaj.locator('option').evaluateAll(list => list.map(o => [o.value, o.disabled])))
    .toEqual([['start', false], ['continue', false], ['end', true]]);
  await okno.getByLabel('Dawka podawana (mg/dobę)', { exact: true }).fill('0.8');
  await rodzaj.selectOption('continue');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno.locator('.vpt-ghp-alert')).toHaveText(KONTYNUACJA_PO_Z);
  await expect(rodzaj).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => window.VildaGhPunkty.wczytaj().map((p) => [p.type, p.ageYears, p.ageMonths])))
    .toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0]]);
  // Włączenie leczenia (wznowienie) z pomiaru wiersza — zapis.
  await rodzaj.selectOption('start');
  await okno.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(okno).toBeHidden();
  await expect(page.locator('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp .vpt-ghp-status'))
    .toHaveText('Zapisano punkt „Włączenie leczenia” (10 l. 0 mies., 0,8 mg/d). Wskaźniki przeliczone.');
  const modul = await page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).map((p) => [p.type, p.ageYears, p.ageMonths]));
  expect(modul).toEqual([['start', 7, 0], ['continue', 8, 0], ['end', 9, 0], ['start', 10, 0]]);
  expect(await page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []).slice(-1)
    .map((p) => [p.height, p.weight, p.doseAbs])[0])).toEqual([130, 27, 0.8]);
});
