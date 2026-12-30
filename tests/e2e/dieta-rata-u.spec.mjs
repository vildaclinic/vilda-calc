import { expect, test } from '@playwright/test';

// P-DIETA rata U (decyzje właściciela 2026-09-23): u dziecka z otyłością od 10 lat korekta REE × 0,9 (błąd równania)
// osobno od PAL 1,4; podstawa diety = zapotrzebowanie dla masy docelowej (85c) − 200/350/500 kcal (Mazur 2022),
// nie szybciej niż 1/1,5/2 kg/mies.; u 12–18 lat z otyłością domyślna dieta umiarkowana; oś planu PDF: „pierwszy krok”
// tylko na pierwszym szczeblu, bliskie etykiety w drugim rzędzie; zdanie o ruchu prawdziwe; korzyść Reinehra tylko pod
// progiem Reinehra. PRAWDZIWA strona (index i docpro), dane FIKCYJNE.
// P-DIETA rata V (2026-09-23): × 0,9 zastąpione równaniem Molnára 1995 (otyłość 10–18 lat, dane w
// vilda_ree_rownania_data.js); liczby poniżej są liczbami raty V; kaloryczność dziecka to górna granica dnia (w dół do 50).

async function otworz(page, strona) {
  await page.goto(`/${strona || 'index.html'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.update === 'function' && typeof window.buildDietEnergyRecommendationResult === 'function'
    && !!window.VildaRaportPlan && window.VildaRaportPlan.version >= 8 && !!window.VildaBmi);
}

async function stan(page, c) {
  return page.evaluate(async (c) => {
    document.documentElement.classList.remove('vilda-auth-locked');
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; el.value = v == null ? '' : String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.professionalMode = true; window.intakeHistory = null; window.lastLoadedData = null; window.hasUserModifiedAfterLoad = false;
    window.__vildaPlanPalTouched = false; window.__vildaPlanPalDefault = null;
    set('name', 'Testowy Fikcyjny'); set('sex', c.sex); set('age', c.y); set('ageMonths', c.m || 0); set('weight', c.w); set('height', c.h);
    if (typeof window.ensureDietRecommendationsElements === 'function') window.ensureDietRecommendationsElements();
    const jf = document.getElementById('journeyFlag'); if (jf && !jf.checked) { jf.checked = true; jf.dispatchEvent(new Event('change', { bubbles: true })); }
    // P-DIETA rata N2: sama nadwaga 12–18 lat ma domyślnie stabilizację — test diety redukcyjnej wybiera redukcję jawnie
    if (c.redukcja) { window.__vildaDietStrategyTouched = true; const rt = document.getElementById('reduceToggle'); if (rt) rt.checked = true; const sb = document.getElementById('stabilizationToggle'); if (sb) sb.checked = false; }
    window.update();
    await new Promise((r) => { setTimeout(r, 700); });
    if (c.dieta) { const sel = document.getElementById('dietLevel'); if (sel) { sel.value = c.dieta; } if (sel) { sel.dispatchEvent(new Event('change', { bubbles: true })); } if (typeof window.updatePlanFromDiet === 'function') window.updatePlanFromDiet(); window.update(); await new Promise((r) => { setTimeout(r, 700); }); }
    const br = window.buildDietEnergyRecommendationResult();
    const d = br.dane || {};
    const st = window.energyBuildPlanReductionState({ ageYears: c.y + (c.m || 0) / 12, ageMonthsOpt: c.m || 0, sex: c.sex, weightKg: c.w, heightCm: c.h, palInput: null, history: null, intakeKcalPerDay: null, mountId: 'anorexiaTmpMount' });
    const html = window.VildaRaportPlan.html({ patient: { name: 'Testowy Fikcyjny', ageLabel: `${c.y} lat`, sexLabel: 'x', weightLabel: `${c.w} kg`, heightLabel: `${c.h} cm` }, baseResult: br });
    const norm = (s) => String(s || '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      dietLevel: (document.getElementById('dietLevel') || {}).value || null, // docpro nie ma karty planu — selektu może nie być
      silnik: { pal: st.palUsed, fac: st.reeFactor, ree: st.reeKcal, reeAdj: st.reeAdjustedKcal, maint: st.maintenanceKcal, teeT: st.targetTeeKcal, cel: st.targetWeightKg,
        diety: st.diets.map((x) => ({ k: x.key, kcal: x.intake, def: x.deficit, mies: x.monthlyLossKg, sufit: x.tempoSufit, zal: x.zalecana, baza: x.bazaCeluKcal, defCelu: x.deficytCeluKcal })) },
      energia: { podaz: d.energia.podazZaokrKcal, def: d.energia.deficytKcal, dieta: d.energia.dietaKlucz, baza: d.energia.bazaCeluKcal, defCelu: d.energia.deficytCeluKcal, sufit: d.energia.tempoSufit },
      naglowek: (html.match(/vrp-krok-n">([^<]*)<\/div><div class="vrp-krok-s">([^<]*)<\/div>(?:<div class="vrp-krok-o">([^<]*)<\/div>)?/) || []).slice(1).map(norm),
      os: Array.from(html.matchAll(/vrp-zn vrp-t-(\w+)( vrp-zn-dol)?" style="left:([\d.]+)%">.*?vrp-kg">([^<]*)<small>.*?vrp-pd">([^<]*)</g)).map((x) => ({ typ: x[1], dol: !!x[2], kg: norm(x[4]), pod: x[5] })),
      dwaRzedy: /vrp-pasek vrp-pasek-2r/.test(html),
      kafle: Array.from(html.matchAll(/vrp-kafel"><b>([^<]*)<\/b><span>([^<]*)<\/span>/g)).map((x) => norm(x[1] + ' ' + x[2])),
      ruch: norm((html.match(/vrp-ruchdek">(.*?)<\/div>/) || [])[1]).replace(/<[^>]+>/g, ''),
      nota: norm((document.querySelector('.plan-needed-note') || {}).textContent),
      plan: norm(document.getElementById('planResults')?.textContent),
      journey: norm(document.getElementById('bmiJourneyMount')?.textContent),
      tekst: norm(br.textOutput),
    };
  }, c);
}

const CHLOPIEC = { sex: 'M', y: 15, m: 3, w: 102.5, h: 186.7 };

test.describe('P-DIETA rata U — dieta dziecka z otyłością od masy docelowej, korekta REE, oś planu PDF', () => {

  test('RU-3: lekka i intensywna z selektu — rata V: ≤ 2 800 / ≤ 2 550 kcal (górna granica w dół do 50), deficyt 253 / 506', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const l = await stan(page, { ...CHLOPIEC, dieta: 'light' });
    expect(l.energia.podaz).toBe(2800); expect(l.energia.def).toBe(253); expect(l.kafle[0]).toBe('≤ 2 800 kcal dziennie');
    const i = await stan(page, { ...CHLOPIEC, dieta: 'intense' });
    expect(i.energia.podaz).toBe(2550); expect(i.energia.def).toBe(506); expect(i.kafle[0]).toBe('≤ 2 550 kcal dziennie');
  });

});
