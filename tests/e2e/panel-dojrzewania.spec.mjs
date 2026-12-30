import { expect, test } from '../support/test-czas.mjs';
import { fixturePreferences } from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

// GROWTH-PUB-ONE / GROWTH-HV-KARTA — panel „Dojrzewanie płciowe" w formularzu głównym
// jako jedyne miejsce wpisu (decyzja właściciela 2026-09-09) i HV-SDS w karcie wzrostowej.
//
// Pomiar idzie przez prawdziwy formularz: rozwinięcie panelu, wpis, zapis do rekordu
// i powrót po ponownym wczytaniu. Sprzeczności sprawdzamy na żywym DOM, bo to jedyny
// sposób potwierdzenia, że pola faktycznie ze sobą rozmawiają.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PanelDojrz!26aa';

async function otworz(page) {
  await fixturePreferences(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000, deferServerContact: true }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await prepareDocProUserFlow(page);
  await czekajNaOdtworzenieSesji(page);
}

const etap = (page, n) => page.locator('.vpa-segments [data-puberty-axis="G"][data-puberty-stage="' + (n ?? '') + '"]');
async function otworzPanel(page, opcjonalne = true) {
  await page.locator('#tannerToggleBtn').click();
  if (opcjonalne && !await page.locator('#pubertyOptionalDetails').evaluate(el => el.open)) {
    await page.locator('#pubertyOptionalDetails > summary').click();
  }
}

test.describe('Panel jest jednym miejscem wpisu', () => {

});

test.describe('Sprzeczności są pokazywane, nie rozstrzygane', () => {
  test('Tanner I przy wpisanym starcie pokwitania', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await page.locator('#age').fill('12');
    await etap(page, 1).click();
    await page.locator('#pubertyOnsetAge').fill('10');

    const nota = page.locator('#pubertyConflicts');
    await expect(nota).toBeVisible();
    await expect(nota).toContainText('nie jest przedpokwitaniowe');
    // Nic nie zostało za lekarza poprawione ani skasowane.
    await expect(etap(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#pubertyOnsetAge')).toHaveValue('10');
  });

});

test.describe('Panel zapisuje do rekordu i z niego wraca', () => {
  test('zapis pacjenta niesie sekcję puberty, wczytanie odtwarza pola', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await page.locator('#pubertyOnsetAge').fill('10.5');
    await page.locator('#pubertyMenarcheAge').fill('12.5');
    await page.locator('#pubertyMenarcheHeight').fill('152.5');
    await page.locator('#pubertyMenarcheBoneAge').fill('13');
    await page.locator('#pubertyGnrhaStatus').selectOption('zakonczone');
    await expect(page.locator('#pubertyGnrhaStartAge')).toBeVisible();
    await page.locator('#pubertyGnrhaStartAge').fill('8');
    await page.locator('#pubertyGnrhaStopAge').fill('11');
    await page.locator('#pubertyCdgp').selectOption('tak');

    const zebrane = await page.evaluate(() => window.collectUserData().puberty);
    expect(zebrane).toEqual({
      onsetAgeYears: 10.5, menarcheAgeYears: 12.5, heightAtMenarcheCm: 152.5, boneAgeAtMenarcheYears: 13,
      gnrhaStatus: 'zakonczone', gnrhaStartAgeYears: 8, gnrhaStopAgeYears: 11, cdgpDeclared: 'tak',
    });

    // Wczytanie rekordu odtwarza panel — bez tego lekarz nadpisałby własne dane pustymi polami.
    await page.evaluate(() => {
      ['pubertyOnsetAge', 'pubertyMenarcheAge', 'pubertyMenarcheHeight', 'pubertyMenarcheBoneAge',
        'pubertyGnrhaStatus', 'pubertyGnrhaStartAge', 'pubertyGnrhaStopAge', 'pubertyCdgp'].forEach((id) => {
        document.getElementById(id).value = '';
      });
      window.applyLoadedData({
        user: { age: 12, sex: 'K', height: 145, weight: 35 },
        puberty: { onsetAgeYears: 9.8, menarcheAgeYears: 11.9, heightAtMenarcheCm: 143, boneAgeAtMenarcheYears: 12.5, gnrhaStatus: 'w-trakcie', gnrhaStartAgeYears: 10.2, cdgpDeclared: 'nie' },
      });
    });
    await expect(page.locator('#pubertyGnrhaStatus')).toHaveValue('w-trakcie');
    await expect(page.locator('#pubertyGnrhaStartAge')).toHaveValue('10.2');
    await expect(page.locator('#pubertyGnrhaStopAge')).toBeDisabled();
    await expect(page.locator('#pubertyOnsetAge')).toHaveValue('9.8');
    await expect(page.locator('#pubertyMenarcheAge')).toHaveValue('11.9');
    await expect(page.locator('#pubertyMenarcheHeight')).toHaveValue('143');
    await expect(page.locator('#pubertyMenarcheBoneAge')).toHaveValue('12.5');
    await expect(page.locator('#pubertyCdgp')).toHaveValue('nie');
  });

  test('GROWTH-PRED-PUB4: zmiana statusu GnRHa czyści wiek, który przestał mieć sens — do rekordu nie wchodzą ukryte pola', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await page.locator('#pubertyGnrhaStatus').selectOption('zakonczone');
    await page.locator('#pubertyGnrhaStartAge').fill('8');
    await page.locator('#pubertyGnrhaStopAge').fill('11');
    expect(await page.evaluate(() => window.collectUserData().puberty)).toEqual({ gnrhaStatus: 'zakonczone', gnrhaStartAgeYears: 8, gnrhaStopAgeYears: 11 });
    await page.locator('#pubertyGnrhaStatus').selectOption('w-trakcie');
    await expect(page.locator('#pubertyGnrhaStopAge')).toHaveValue('');
    await expect(page.locator('#pubertyGnrhaStopAge')).toBeDisabled();
    expect(await page.evaluate(() => window.collectUserData().puberty)).toEqual({ gnrhaStatus: 'w-trakcie', gnrhaStartAgeYears: 8 });
    await page.locator('#pubertyGnrhaStatus').selectOption('brak');
    await expect(page.locator('#pubertyGnrhaStartAge')).toHaveValue('');
    expect(await page.evaluate(() => window.collectUserData().puberty)).toEqual({ gnrhaStatus: 'brak' });
  });

  test('rekord bez sekcji czyści pola — nie zostaje po poprzednim pacjencie', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await page.locator('#pubertyOnsetAge').fill('10.5');
    await page.evaluate(() => window.applyLoadedData({ user: { age: 8, sex: 'M' } }));
    await expect(page.locator('#pubertyOnsetAge')).toHaveValue('');
    expect(await page.evaluate(() => window.collectUserData().puberty)).toBeNull();
  });
});

test.describe('HV-SDS w karcie wzrostowej', () => {
  // Od #1363 (P-TEMPO-DATY) tempo liczy się z bieżącym pomiarem wizyty (currentHeight), a ostatni
  // wiersz historii nie zastępuje go już po cichu. Ten sam przedział podajemy więc jako historię
  // i pomiar bieżący, tak jak robi to karta.
  const KARTA = async (page, opcje) => page.evaluate((o) => {
    const biezacy = o.pomiary[o.pomiary.length - 1];
    const model = window.VildaTrajectoryAnalysis.analyze({
      sex: o.sex,
      currentAgeMonths: o.nowM,
      currentHeight: biezacy.height,
      currentWeight: biezacy.weight,
      measurements: o.pomiary.slice(0, -1),
      source: 'PALCZEWSKA',
    });
    return model ? window.VildaTrajectoryAnalysis.buildHtml(model) : null;
  }, opcje);

});

test.describe('Wzrost przy menarche (GROWTH-PRED-TW2B) w panelu', () => {
  test('pole mieszka w panelu i zgłasza sprzeczności: u chłopca; większy niż wzrost obecny', async ({ page }) => {
    await otworz(page);
    await page.locator('#sex').selectOption('M');
    await otworzPanel(page);
    const pole = page.locator('#pubertyMenarcheHeight');
    await expect(pole).toBeVisible();
    await pole.fill('140');
    await expect(page.locator('#pubertyConflicts')).toContainText('Wzrost przy menarche wpisany u chłopca.');
    await page.locator('#sex').selectOption('F');
    await page.locator('#height').fill('135');
    await page.locator('#pubertyMenarcheAge').fill('12');
    await pole.fill('140');
    await expect(page.locator('#pubertyConflicts')).toContainText('Wzrost przy menarche (140 cm) większy niż wzrost obecny (135 cm)');
    await pole.fill('130');
    await expect(page.locator('#pubertyConflicts')).toBeHidden();
    // GROWTH-PRED-TW2C: wiek kostny przy menarche bez wieku menarche i u chłopca.
    await page.locator('#pubertyMenarcheAge').fill('');
    await page.locator('#pubertyMenarcheBoneAge').fill('13');
    await expect(page.locator('#pubertyConflicts')).toContainText('Wpisano wiek kostny przy menarche bez wieku menarche.');
    await page.locator('#sex').selectOption('M');
    await page.locator('#pubertyMenarcheBoneAge').fill('12.5');
    await expect(page.locator('#pubertyConflicts')).toContainText('Wiek kostny przy menarche wpisany u chłopca.');
    // GROWTH-PRED-PUB1: sprzeczności GnRHa na żywym DOM.
    await page.locator('#pubertyMenarcheBoneAge').fill('');
    await page.locator('#pubertyGnrhaStatus').selectOption('zakonczone');
    await page.locator('#pubertyGnrhaStartAge').fill('9');
    await page.locator('#pubertyGnrhaStopAge').fill('8');
    await expect(page.locator('#pubertyConflicts')).toContainText('Wiek zakończenia GnRHa wcześniejszy niż wiek rozpoczęcia.');
  });
});

test.describe('„Wyczyść wszystkie pola” zostawia formularz w stanie wyjściowym', () => {
  test('czyści pola pokwitaniowe i zwija panel', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await etap(page, 3).click();
    await page.locator('#pubertyOnsetAge').fill('11');
    await page.locator('#pubertyMenarcheAge').fill('12.5');
    await page.locator('#pubertyMenarcheHeight').fill('152.5');
    await page.locator('#pubertyMenarcheBoneAge').fill('13');
    await page.locator('#pubertyGnrhaStatus').selectOption('w-trakcie');
    await page.locator('#pubertyGnrhaStartAge').fill('9');
    await page.locator('#pubertyCdgp').selectOption('tak');

    await page.locator('#clearAllDataBtn').click();
    await expect(page.getByRole('dialog', { name: 'Zapisać wpisane dane przed wyczyszczeniem?' })).toBeVisible();
    await page.getByRole('button', { name: 'Odrzuć dane i wyczyść', exact: true }).click();

    // Bez czyszczenia tych pól wiek startu pokwitania poprzedniego pacjenta
    // zostawał w formularzu i wchodził do rekordu następnego.
    await expect(page.locator('#tannerStage')).toBeHidden();
    await expect(page.getByRole('button', { name: '+ Dane pokwitaniowe' })).toBeVisible();
    const wartosci = await page.evaluate(() => ['tannerStage', 'pubertyOnsetAge',
      'pubertyMenarcheAge', 'pubertyMenarcheHeight', 'pubertyMenarcheBoneAge', 'pubertyGnrhaStatus', 'pubertyGnrhaStartAge', 'pubertyGnrhaStopAge', 'pubertyCdgp'].map((id) => document.getElementById(id).value));
    expect(wartosci).toEqual(['', '', '', '', '', '', '', '', '']);
    expect(await page.evaluate(() => window.collectUserData().puberty)).toBeNull();
    expect(await page.evaluate(() => window.VildaPubertyAssessmentState.capture().present)).toBe(false);
  });
});

test.describe('Objętość jąder mieszka w panelu, nie w karcie zaawansowanej', () => {

  test('u dziewczynki pole jest schowane tą samą regułą co dotąd', async ({ page }) => {
    await otworz(page);
    await otworzPanel(page);
    await page.selectOption('#sex', 'F');
    await expect(page.locator('#advTesticularVolume')).toBeHidden();
    await expect(page.locator('#pubertyAssessmentEditor'), 'reszta panelu zostaje').toBeVisible();
    await page.selectOption('#sex', 'M');
    await expect(page.locator('#advTesticularVolume')).toBeVisible();
  });

  test('rekord z objętością jąder nie otwiera panelu (zostaje zwinięty), a wartość nadal wchodzi do rekordu (KOWD)', async ({ page }) => {
    await otworz(page);
    await expect(page.locator('#advTesticularVolume')).toBeHidden();
    await page.evaluate(() => window.applyLoadedData({
      user: { age: 13, sex: 'M', height: 150, weight: 40 },
      advanced: { testicularVolume: '4to6' },
    }));
    // P-PANEL-ZWINIETY (2026-09-16): wczytany rekord nie odsłania panelu; wartość jest w polu i w rekordzie.
    // Kotwicą jest WARTOŚĆ, nie zwinięcie: panel jest zwinięty także PRZED wczytaniem, więc samo
    // toBeHidden() przepuszczało test dalej, zanim rekord zdążył się zastosować (P-PANEL-NAPIS).
    await expect(page.locator('#advTesticularVolume')).toHaveValue('4to6');
    await expect(page.locator('#advTesticularVolume')).toBeHidden();
    await expect(page.getByRole('button', { name: '+ Dane pokwitaniowe (wpisane)', exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.collectUserData().advanced.testicularVolume)).toBe('4to6');
    await otworzPanel(page);
    await expect(page.locator('#advTesticularVolume')).toBeVisible();
  });
});

test.describe('Napis na zwiniętym panelu nie zależy od tego, kiedy wypełniono pole', () => {
  // P-PANEL-NAPIS (2026-09-19). Zwinięty panel mówi „(wpisane)", żeby lekarz wiedział, że
  // pod spodem coś jest. Napis przeliczało WYŁĄCZNIE updateTannerVisibility(), a nasłuchy na
  // polach panelu wołały tylko pokazSprzecznosci — więc wpis do pola nigdy sam napisu nie
  // odświeżał. applyLoadedData woła updateTannerVisibility PRZED blokiem, który wypełnia
  // advTesticularVolume, i po wypełnieniu już nic go nie odświeżało.
  //
  // Test istniejący wyżej przechodził PRZYPADKIEM: inline_index_02.js miał po zdarzeniu
  // `load` trzy timery (0/200/800 ms), a przy małym obciążeniu ostatni z nich odpalał się
  // PO wywołaniu applyLoadedData i naprawiał napis. W pełnym przebiegu na 6 workerach
  // timery zdążały wcześniej i test wywalał się powtarzalnie.
  //
  // Dlatego tutaj najpierw PRZEWIJAMY zegar poza te timery, a dopiero potem wczytujemy
  // rekord: sprawdzamy regułę, nie wyścig.
  async function poTimerachStartowych(page) {
    await page.clock.runFor(1500);
  }

  test('samo wypełnienie pola przelicza napis — bez kliknięcia w przycisk i bez wczytywania rekordu', async ({ page }) => {
    // Sedno reguły: napis zależy od WARTOŚCI pól, a nie od tego, która ścieżka je wypełniła.
    // Ustawiamy pole przy ZWINIĘTYM panelu (jak robi to kod wczytujący rekord) i patrzymy,
    // czy napis nadąża. Bez nasłuchu na polu napis zostawał stary.
    await otworz(page);
    await poTimerachStartowych(page);
    await expect(page.locator('#tannerToggleBtn')).toHaveText('+ Dane pokwitaniowe');
    await page.evaluate(() => {
      const e = document.getElementById('advTesticularVolume');
      e.value = '4to6';
      e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#tannerToggleBtn')).toHaveText('+ Dane pokwitaniowe (wpisane)');
    await page.evaluate(() => {
      const e = document.getElementById('advTesticularVolume');
      e.value = '';
      e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#tannerToggleBtn')).toHaveText('+ Dane pokwitaniowe');
  });

  test('wiek GnRHa nie znika przy pisaniu w innym polu — napis odświeża się bez reszty rutyny', async ({ page }) => {
    // Kontrola do poprawki: napis wydzielono z updateTannerVisibility celowo, bo pełna rutyna
    // woła pokazWiekGnrha(), a ta CZYŚCI wiek GnRHa. Gdyby nasłuch pola uruchamiał całą rutynę,
    // wpis w sąsiednim polu kasowałby lekarzowi wpisany wiek.
    await otworz(page);
    await otworzPanel(page);
    await page.locator('#pubertyGnrhaStatus').selectOption('w-trakcie');
    await page.locator('#pubertyGnrhaStartAge').fill('11.2');
    await page.locator('#pubertyOnsetAge').fill('10.5');
    await expect(page.locator('#pubertyGnrhaStartAge')).toHaveValue('11.2');
  });
});
