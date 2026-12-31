import { expect, test } from '@playwright/test';

// P-RAPORT rata T (decyzje właściciela 2026-09-23): zdanie o wysokim wzroście w nagłówku „Raportu po wizycie”
// zależy od potencjału genetycznego wzrostu (MPH): W1 w paśmie (żółte, opisowe), W2 pogranicze, W3 alarm 3–10 lat
// (przedwczesne dojrzewanie nazwane), W3′ < 3 lat (obserwacja), MPH niezależnie od trybu, liczba SDS tylko w trybie
// profesjonalnym, brak dwóch „Dodatkowo …” o tej samej osi. PRAWDZIWA strona (index i docpro); dane FIKCYJNE.
// Tryb przełączany przez #resultsModeToggle (zbieracz czyta leksykalny `professionalMode` z app.js, nie window.*).

const NB = ' ';

async function otworz(page, strona) {
  await page.goto(`/${strona || 'index.html'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && typeof window.patientReportBuildModel === 'function'
    && !!window.VildaRaportNaglowek && window.VildaRaportNaglowek.WERSJA >= 3);
}

async function model(page, s) {
  return page.evaluate(async (s) => {
    document.documentElement.classList.remove('vilda-auth-locked');
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; el.value = v == null ? '' : String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const pro = s.pro !== false;
    const tgl = document.getElementById('resultsModeToggle');
    if (tgl && tgl.checked !== pro) { tgl.checked = pro; tgl.dispatchEvent(new Event('change', { bubbles: true })); }
    window.intakeHistory = null; window.lastLoadedData = null; window.hasUserModifiedAfterLoad = false;
    ['bpSystolic', 'bpDiastolic', 'heartRate', 'respRate', 'waistCm', 'hipCm', 'headCircumference', 'chestCircumference', 'customGoalKg'].forEach((id) => set(id, ''));
    set('name', 'Testowy Fikcyjny'); set('sex', s.sex); set('age', s.age); set('ageMonths', s.months || 0);
    set('weight', ''); set('height', ''); window.update(); // źródło siatki ustala się w update()
    set('weight', s.w); set('height', s.h);
    set('advMotherHeight', s.mo == null ? '' : s.mo); set('advFatherHeight', s.fa == null ? '' : s.fa);
    window.update();
    await new Promise((r) => { setTimeout(r, 500); });
    const m = window.patientReportBuildModel();
    return {
      proLeksykalny: typeof professionalMode !== 'undefined' ? professionalMode : null,
      hl: m.headline,
      podsumowanieMph: (m.summaryLines || []).filter((l) => /mpSDS|MPH/.test(String(l))),
      html: window.patientReportBuildHtml(m),
    };
  }, s);
}

const SZESCIOLATEK = { age: 6, months: 0, sex: 'M', w: 24, h: 129 };

test.describe('P-RAPORT rata T — wysoki wzrost a potencjał genetyczny wzrostu', () => {

  test('RT-2: chłopiec 6 lat, 129,0 cm, rodzice 158/168 (tryb profesjonalny) — W3 czerwone, wartości w tytule i zdaniu, różnica jak w linii podsumowania, bez drugiej osi', async ({ page }) => {
    await otworz(page);
    const r = await model(page, { ...SZESCIOLATEK, mo: 158, fa: 168 });
    expect(r.hl.badge).toBe('Wysoki wzrost — do oceny'); expect(r.hl.tone).toBe('danger');
    expect(r.hl.title).toMatch(new RegExp(`^Wzrost jest wysoki jak na wiek: 129,0${NB}cm, 9[89]\\. centyl — wyraźnie wyższy, niż wynika ze wzrostu rodziców\\.$`));
    const m = r.hl.text.match(new RegExp(`^Potencjał genetyczny wzrostu \\(MPH\\) to 169,5${NB}cm \\((\\d+)\\. centyl dorosłych\\); różnica wynosi (\\+\\d,\\d\\d)${NB}SDS\\. Taki wynik wymaga dalszej oceny, m\\.in\\. w kierunku przedwczesnego dojrzewania \\(tempo wzrastania, objawy dojrzewania, wiek kostny\\)\\.$`));
    expect(m, r.hl.text).not.toBeNull();
    expect(Number(m[2].replace(',', '.'))).toBeGreaterThanOrEqual(2);
    const linia = r.podsumowanieMph.find((l) => /hSDS - mpSDS/.test(l));
    expect(linia).toMatch(new RegExp(`hSDS - mpSDS: ${m[2].replace('+', '\\+')}$`)); // jedna liczba w nagłówku i podsumowaniu
    expect(r.hl.text).not.toMatch(/Plan ustalono|Dodatkowo wzrost/);
    expect(r.hl.dodatkowe).toEqual([]);
    expect(r.html).toContain('tone-danger');
  });

});
