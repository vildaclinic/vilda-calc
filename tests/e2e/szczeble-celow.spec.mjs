import { expect, test } from '@playwright/test';

// P-SZCZEBLE na PRAWDZIWEJ stronie: szczeble pośrednie w karcie „Droga do normy BMI".
//
// Testy jednostkowe pilnują silnika i dwóch funkcji karty. Ten test pilnuje tego, co lekarz
// naprawdę zobaczy po wpisaniu pomiaru — łącznie z tym, że dziecko z BMI w normie NIE
// dostaje podpowiedzi schudnięcia. Dane wyłącznie FIKCYJNE.

async function policz(page, d) {
  return page.evaluate((x) => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    set('age', x.age); set('ageMonths', x.months || 0); set('sex', x.sex);
    set('weight', x.weight); set('height', x.height);
    window.update();
    const host = document.getElementById('bmiJourneyMount');
    const box = host ? host.querySelector('.bmi-journey-goalbox') : null;
    return {
      jest: !!box,
      // UWAGA: normalizacja zwija też wąską spację nierozdzielającą (U+202F), której
      // karta używa między liczbą a jednostką — w oczekiwaniach piszemy zwykłą spację.
      tekst: box ? box.textContent.replace(/\s+/g, ' ').trim() : '',
      ile: box ? box.querySelectorAll('.bmi-journey-g4').length : 0,
    };
  }, d);
}

async function otworz(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && !!window.VildaBmi
    && typeof window.VildaBmi.drabinkaCelow === 'function');
}

test.describe('P-SZCZEBLE — Droga do normy BMI', () => {
  test('SZCZEBLE-1: dorosły z otyłością III stopnia — dwa najbliższe szczeble: −5 % masy, potem BMI 35 (rata Z2)', async ({ page }) => {
    test.setTimeout(90_000);
    await otworz(page);
    const r = await policz(page, { age: 47, sex: 'M', weight: 112.4, height: 167 });

    expect(r.jest).toBe(true);
    expect(r.tekst, 'cel bez zmian').toContain('−43,0');
    expect(r.ile, 'dwa szczeble').toBe(2);
    expect(r.tekst).toContain('Po drodze: −14,8 kg → BMI 35 — wyjście z otyłości III stopnia'); // rata R (K1): etykieta wg stanu wyjsciowego
    // P-DIETA rata Z2: najbliżej −5 % masy (Wing 2011); karta pokazuje dwa najbliższe szczeble (SZCZEBLE_MAX), więc BMI 30 odpada
    expect(r.tekst).toContain('Po drodze: −5,6 kg → −5 % masy — próg poprawy: ciśnienie, trójglicerydy, HDL (Wing 2011)');
    expect(r.tekst).not.toContain('→ BMI 30');
    expect(r.tekst.indexOf('−5 % masy'), 'bliższy szczebel pierwszy')
      .toBeLessThan(r.tekst.indexOf('BMI 35'));
  });

  test('SZCZEBLE-2: dziecko z otyłością dostaje próg Reinehra ze źródłem', async ({ page }) => {
    test.setTimeout(90_000);
    await otworz(page);
    const r = await policz(page, { age: 12, sex: 'M', weight: 75, height: 150 });

    expect(r.jest).toBe(true);
    expect(r.ile).toBe(2);
    expect(r.tekst, 'próg poprawy bliżej niż granica otyłości').toContain('−7,8 kg');
    expect(r.tekst).toContain('BMI-SDS');
    expect(r.tekst).toContain('próg poprawy');
    expect(r.tekst, 'jedyny nowy próg w aplikacji ma podane źródło').toContain('Reinehr 2016');
    expect(r.tekst).toContain('97. centyl — koniec otyłości');
  });

});
