/**
 * P-STATUS-DZIENNIK — dane i pomocnicy specyfikacji status-dziennik.spec.mjs. Pacjentka jak na zaakceptowanej makiecie
 * (dane wyłącznie FIKCYJNE): dziecko, wizyta 13.10.2026 (75,2 kg / 162,9 cm), masa od pacjentki 12.11.2026 (73,4 kg).
 */
export { bezPrzewijaniaWBok, karta, kartaOtylosci, opisKarty, otworz, tresc, widokKarty, zakladki } from './karta-leczenie.mjs';

const LEK = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const POMIARY = [{ ageMonths: 132, height: 150.2, weight: 63.0 }, { ageMonths: 144, height: 155.0, weight: 70.5 }, { ageMonths: 156, height: 160.0, weight: 80.0 }];
const DOB_DZIECKA = '2013-04-11';
const punkt = (id, type, dateISO, lata, mies, weight, height, dose) => ({
  id, type, dateISO, ageYears: lata, ageMonths: mies, weight, height, bmi: +(weight / Math.pow(height / 100, 2)).toFixed(1), ...LEK, dose,
});

// Karta A: 2,4 mg od Włączenia, więc okno oceny trwa wg schematu od 27.10.2026 (P-OCENA-OD-DAWKI, Z32: liczy się dawka z wpisów).
export const A = {
  rekord: {
    name: 'Testowa Zuzanna',
    user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: DOB_DZIECKA, measuredAtISO: '2026-10-13' },
    advanced: { data: { measurements: POMIARY } },
    obesityTherapyPoints: [punkt('a-start', 'start', '2026-04-14', 13, 0, 80, 160, '2,4 mg'), punkt('a-paz', 'continue', '2026-10-13', 13, 6, 75.2, 162.9, '2,4 mg')],
  },
  wpisy: [{ dateISO: '2026-11-12', ageYears: 13, ageMonths: 7, weight: 73.4, dose: '2,4 mg' }],
};
/** Pacjentka A bez wpisów dziennika — stan wyjściowy „Statusu” przed „+ Kontynuacja”. */
export const A_BEZ_WPISU = { rekord: { ...A.rekord, name: 'Testowa Zofia', user: { ...A.rekord.user, firstName: 'Zofia' } }, wpisy: [] };

/** Zapisuje pacjenta i jego wpisy dziennika tak jak „+ Kontynuacja” (planNowego → zapisz); masa od pacjenta. */
export const zapiszPacjenta = (page, p) => page.evaluate(async ({ r, wpisy, lek }) => {
  const id = (await window.VildaVault.savePatient(r, { dedup: false })).patientId;
  const D = window.VildaDziennikOtylosci;
  const migawka = r.obesityTherapyPoints || [];
  for (const w of wpisy) {
    const dane = { type: 'continue', dateISO: w.dateISO, ageYears: w.ageYears, ageMonths: w.ageMonths, weight: w.weight, weightSource: 'pacjent',
      height: w.height || null, heightSource: w.height ? w.heightSource : null, drug: lek.drug, substance: lek.substance, dose: w.dose, comment: '' };
    const plan = D.planNowego(await D.wczytaj(id, migawka), id, dane);
    if (!plan || !plan.ok) throw new Error('plan dziennika');
    await D.zapisz(id, plan.wersje);
  }
  return id;
}, { r: p.rekord, wpisy: p.wpisy, lek: LEK });

/** Sekcja „Pomiar” zakładki „Status”: linia nad kafelkami, tryb reguły i kafelki (klasa, etykieta, wartość, linie). */
export const sekcjaPomiaru = (page) => page.evaluate(() => {
  const s = document.querySelector('.vilda-patient-tab-content[data-tab="antro"]');
  const siatka = s.querySelector('.vilda-patient-stats-grid');
  const t = (el) => (el ? el.textContent : null);
  return {
    naglowek: t(s.querySelector('.vilda-patient-section-h')),
    nota: t(s.querySelector('.vilda-patient-age-note')),
    tryb: siatka.getAttribute('data-pomiar'),
    kafelki: [...siatka.children].map((k) => ({
      klasa: k.className.replace(/vilda-patient-stat/g, '').trim(),
      etykieta: t(k.querySelector('.vilda-patient-stat-label')),
      wartosc: t(k.querySelector('.vilda-patient-stat-value')),
      linie: [...k.querySelectorAll('.vilda-patient-stat-sub, .vilda-patient-stat-extra, .vilda-patient-stat-sub-alt, .vilda-patient-stat-zr, .vilda-patient-stat-zm-k, .vilda-patient-stat-zm-v')]
        .map((x) => `${x.className.replace(/vilda-patient-stat-/g, '')}: ${[...x.childNodes].map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()}`),
    })),
  };
});

