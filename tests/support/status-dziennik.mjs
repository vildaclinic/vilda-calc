/**
 * P-STATUS-DZIENNIK — wspólne dane i pomocnicy specyfikacji status-dziennik.spec.mjs (komputer)
 * i status-dziennik-mobile.spec.mjs (telefon). Pacjenci jak na zaakceptowanej makiecie (dane wyłącznie FIKCYJNE):
 *   A — dziecko, wizyta 13.10.2026 (75,2 kg / 162,9 cm), masa od pacjentki 12.11.2026 (73,4 kg): reguła „≈”;
 *   B — dziecko, ostatni wzrost 08.07.2026, potem same masy od pacjentki: wzrost starszy niż 3 miesiące;
 *   C — dorosły, wizyta 08.09.2026 (118,0 kg / 178 cm), masy od pacjenta: pełne BMI z nowej masy.
 */
export { bezPrzewijaniaWBok, karta, kartaOtylosci, opisKarty, otworz, tresc, widokKarty, zakladki } from './karta-leczenie.mjs';

const LEK = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const POMIARY = [{ ageMonths: 132, height: 150.2, weight: 63.0 }, { ageMonths: 144, height: 155.0, weight: 70.5 }, { ageMonths: 156, height: 160.0, weight: 80.0 }];
const DOB_DZIECKA = '2013-04-11';
const DOB_DOROSLEGO = '1984-03-02';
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
export const B = {
  rekord: {
    name: 'Testowa Hanna',
    user: { lastName: 'Testowa', firstName: 'Hanna', sex: 'F', age: 13, ageMonths: 2, height: 161.4, weight: 77.9, dobISO: DOB_DZIECKA, measuredAtISO: '2026-07-08' },
    advanced: { data: { measurements: POMIARY } },
    obesityTherapyPoints: [punkt('b-start', 'start', '2026-04-14', 13, 0, 80, 160, '0,25 mg'), punkt('b-lip', 'continue', '2026-07-08', 13, 2, 77.9, 161.4, '1,7 mg')],
  },
  wpisy: [
    { dateISO: '2026-08-12', ageYears: 13, ageMonths: 4, weight: 76.9, dose: '2,4 mg' },
    { dateISO: '2026-09-11', ageYears: 13, ageMonths: 5, weight: 76.0, dose: '2,4 mg' },
    { dateISO: '2026-10-13', ageYears: 13, ageMonths: 6, weight: 75.2, dose: '2,4 mg' },
    { dateISO: '2026-11-12', ageYears: 13, ageMonths: 7, weight: 73.4, dose: '2,4 mg' },
  ],
};
export const C = {
  rekord: {
    name: 'Testowy Marek',
    user: { lastName: 'Testowy', firstName: 'Marek', sex: 'M', age: 42, ageMonths: 6, height: 178, weight: 118, dobISO: DOB_DOROSLEGO, measuredAtISO: '2026-09-08' },
    obesityTherapyPoints: [punkt('c-start', 'start', '2026-06-02', 42, 3, 124.6, 178, '0,25 mg'), punkt('c-wrz', 'continue', '2026-09-08', 42, 6, 118, 178, '1,7 mg')],
  },
  wpisy: [
    { dateISO: '2026-10-13', ageYears: 42, ageMonths: 7, weight: 115.4, dose: '2,4 mg' },
    { dateISO: '2026-11-12', ageYears: 42, ageMonths: 8, weight: 113.2, dose: '2,4 mg' },
  ],
};
/** Pacjentka A bez wpisów dziennika — stan wyjściowy „Statusu” przed „+ Kontynuacja”. */
export const A_BEZ_WPISU = { rekord: { ...A.rekord, name: 'Testowa Zofia', user: { ...A.rekord.user, firstName: 'Zofia' } }, wpisy: [] };
/** Pacjentka A z wpisem, który ma własny wzrost zmierzony przez pacjentkę (tryb „pomiar”). */
export const A_WPIS_ZE_WZROSTEM = {
  rekord: { ...A.rekord, name: 'Testowa Zenobia', user: { ...A.rekord.user, firstName: 'Zenobia' } },
  wpisy: [{ dateISO: '2026-11-12', ageYears: 13, ageMonths: 7, weight: 73.4, dose: '2,4 mg', height: 163.4, heightSource: 'pacjent' }],
};
/** Dziecko bez leczenia otyłości (bez dziennika). */
export const BEZ_LECZENIA = { rekord: { name: 'Testowa Zyta', user: { ...A.rekord.user, firstName: 'Zyta' }, advanced: { data: { measurements: POMIARY } } }, wpisy: [] };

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

/** Geometria kafelków sekcji „Pomiar”: szerokości, wysokości, kolumny i to, czy treść mieści się w kafelku. */
export const geometriaPomiaru = (page) => page.evaluate(() => {
  const siatka = document.querySelector('.vilda-patient-tab-content[data-tab="antro"] .vilda-patient-stats-grid');
  const kafle = [...siatka.children].map((k) => k.getBoundingClientRect());
  return {
    szerokosci: [...new Set(kafle.map((r) => Math.round(r.width)))],
    wysokosci: [...new Set(kafle.map((r) => Math.round(r.height)))],
    kolumny: new Set(kafle.map((r) => Math.round(r.left))).size,
    wylewa: [...siatka.children].some((k) => k.scrollWidth > k.clientWidth + 1 || [...k.querySelectorAll('*')].some((x) => x.getBoundingClientRect().right > k.getBoundingClientRect().right + 0.5)),
  };
});
