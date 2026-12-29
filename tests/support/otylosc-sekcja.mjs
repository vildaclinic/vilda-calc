// P-OTYLOSC-DO-KARTY, etap 2 (DO7; makieta przyjęta przez właściciela 2026-12-23): wspólne przygotowanie testów sekcji
// „Leczenie otyłości” w zakładce „Leczenie” Karty pacjenta. Sejf efemeryczny; osoby, wpisy i rozpoznania WYŁĄCZNIE fikcyjne.
import { expect } from './test-czas.mjs';
import { HEADER, NATIVE, ROOT, showCardTab, waitReady } from './leczenie-wariant-a.mjs';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';
import { createFictionalVault } from './centile-live-fixture.mjs';

export const CHWILA = '2026-12-10T10:00:00Z';
export const CHOOSER = '#vhomePatientTreatmentChooser';
export const SEKCJA = `${ROOT} [data-treatment-module="otylosc"]`;
export const NAGLOWEK = `${SEKCJA} > .vpt-heading`;
export const OKNO = '.vilda-auth-card[role="dialog"]:has(.vhome-native-patient-card)';
export const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };

const O = (id, type, dateISO, ageYears, ageMonths, weight, height, dose, lek = WEGOVY) => ({ id, type, dateISO, ageYears, ageMonths,
  weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1), dose, ...lek });
const G = (id, type, ageYears, ageMonths, weight, height, mg) => ({ id, type, ageYears, ageMonths, weight, height, boneAge: null,
  dose: mg / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mg });

export const OTYLOSC = [
  O('fikc-ob-1', 'start', '2026-01-17', 12, 7, 72, 145.5, '0,25 mg / tydz.'),
  O('fikc-ob-2', 'continue', '2026-06-17', 13, 0, 70.4, 148.4, '1,7 mg / tydz.'),
  O('fikc-ob-3', 'continue', '2026-09-17', 13, 3, 68.9, 150, '2,4 mg / tydz.')];
export const ZAKONCZONA = [...OTYLOSC.slice(0, 2), { ...OTYLOSC[2], type: 'end' }];
export const DWA_CYKLE = [
  O('fikc-ob-a', 'start', '2025-02-10', 11, 7, 66, 139, '0,6 mg / dobę', SAXENDA), O('fikc-ob-b', 'end', '2025-08-12', 12, 1, 65, 142, '3,0 mg / dobę', SAXENDA), ...OTYLOSC];
const PUNKTY_GH = [G('fikc-gh-1', 'start', 11, 0, 56, 132, 1.4), G('fikc-gh-2', 'continue', 12, 0, 66, 141, 1.6), G('fikc-gh-3', 'continue', 13, 0, 70.4, 148.4, 1.8)];

/** Fikcyjny nastolatek; gh — punkty rhGH ('zakonczone' — z Zakończeniem), otylosc — wpisy leczenia otyłości w zapisie wizyty. */
export function nastolatek({ gh = false, otylosc = [] } = {}) {
  const user = { lastName: 'Fikcyjny', firstName: 'Jan-Sekcja', sex: 'M', age: 13, ageMonths: 5, height: 151, weight: 68.5, dobISO: '2013-06-17', measuredAtISO: '2026-11-24' };
  const name = `${user.lastName} ${user.firstName}`;
  return { version: 1, name, user, zscore: { resultsMode: true, dataSource: 'OLAF' },
    advanced: { name, motherHeight: 165, fatherHeight: 180, data: { name, sex: 'M', currentAgeMonths: 161, currentHeight: 151, currentWeight: 68.5,
      motherHeight: 165, fatherHeight: 180, measurements: [{ ageMonths: 120, height: 128, weight: 50 }, { ageMonths: 132, height: 132, weight: 56 }, { ageMonths: 144, height: 141, weight: 66 }] } },
    ghTherapyPoints: gh === 'zakonczone' ? [...PUNKTY_GH.slice(0, 2), { ...PUNKTY_GH[2], type: 'end' }] : gh ? structuredClone(PUNKTY_GH) : [], obesityTherapyPoints: structuredClone(otylosc) };
}
export const RECZNE = { title: 'Leczenie otyłości', method: 'nonpharmacological', status: 'active', startDateISO: '2026-02-20', notes: 'Fikcyjny plan postępowania.' };
export const DIETA = { title: 'Dieta fikcyjna', method: 'nonpharmacological', status: 'active', startDateISO: '2026-02-20' };

/** Karta na zakładce „Leczenie”; przed(patientId) — funkcja (albo jej tekst) wykonana na stronie po zapisaniu pacjenta, przed otwarciem Karty. */
export async function otworz(page, patient, { episodes = [], przed = null, gotowe = true } = {}) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort(); // fallback — trasy kontekstu z testu też działają
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const frame = fixture.frame;
  const id = await frame.evaluate(async ({ patient, episodes }) => {
    const patientId = (await window.VildaVault.savePatient(patient, { dedup: false })).patientId;
    const scope = window.VildaPatientTreatmentStore.createScope({ vault: window.VildaVault, patientId, isCurrent: () => true });
    for (const entry of episodes) await scope.createEpisode({ ...entry, diagnosisIds: [] });
    scope.dispose();
    return patientId;
  }, { patient, episodes });
  if (przed) await frame.evaluate(typeof przed === 'string' ? `(${przed})(${JSON.stringify(id)})` : przed, id);
  await openPatientOverview(frame, id);
  await leczenie(frame, gotowe);
  return { ...fixture, frame, id };
}
/** Zakładka „Leczenie”; gotowe: false — bez czekania na dokumentację leczenia (test jej błędu). */
export async function leczenie(frame, gotowe = true) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await showCardTab(frame, 'treatment');
  if (gotowe) await waitReady(frame);
}
export async function otworzOkno(frame, id, activeTab = 'treatment') {
  await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeHidden();
  await frame.evaluate(({ patientId, activeTab }) => window.VildaAuthUI.showPatientCard(patientId, null,
    { homePatientPresentation: true, homePatientOpenerId: 'vhomeGabinetAnalysisTab' }, { activeTab }), { patientId: id, activeTab });
  await expect(frame.locator(OKNO)).toBeVisible();
}
/** Sekcja otyłości w Karcie w oknie. */
export const wKarcieWOknie = frame => frame.locator(`${OKNO} [data-treatment-module="otylosc"]`);
/** Element z fokusem naprawdę widać: w jego środku nie leży nic innego (dolny pasek, krawędź okna). */
export const fokusWidac = frame => frame.evaluate(() => {
  const a = document.activeElement, r = a.getBoundingClientRect(), p = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
  return !!(p && (a.contains(p) || p.contains(a)));
});
export const lista = frame => frame.locator(`${ROOT} .vpt-switcher [role="tab"]`);
export const naLiscie = (frame, nazwa) => lista(frame).filter({ hasText: nazwa });
export const wOknie = (frame, nazwa = 'Leczenie otyłości') => frame.locator(CHOOSER).getByRole('button', { name: nazwa });
/** Pacjent i notatki tak, jak leżą w sejfie — do sprawdzenia, że samo oglądanie niczego nie zapisuje. */
export const wSejfie = (frame, id) => frame.evaluate(async patientId => ({
  pacjent: await window.VildaVault.getPatient(patientId),
  notatki: (await window.VildaVault.listPatientNotesForPatient(patientId)).sort((a, b) => a.id.localeCompare(b.id)),
}), id);

// — przygotowanie danych na stronie (przed otwarciem Karty) —
export const LEK_Z_NOTATKI = async id => { await window.VildaVault.savePatientNote({ patientId: id, category: 'medication', clinicalDateISO: '2026-09-01',
  title: 'Wegovy', body: 'Fikcyjna notatka.', medication: { name: 'Wegovy', dose: '0,25 mg', action: 'start' } }); };
export const NIECZYTELNY_WPIS = async id => { await window.VildaVault.savePatientNote({ patientId: id, category: 'leczenie-otylosci',
  clinicalDateISO: '2026-09-01', title: 'Fikcyjny wpis', body: 'Treść nie do odczytania' }); };
export const USUNIETY_WPIS = async id => {
  const D = window.VildaDziennikOtylosci, V = window.VildaVault;
  const stan = async () => D.zloz((await V.listPatientNotesForPatient(id)).filter(n => n.category === D.KATEGORIA), []);
  const zapisz = async plan => { for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id }); };
  await zapisz(D.planNowego(await stan(), id, { type: 'start', dateISO: '2026-06-17', ageYears: 13, ageMonths: 0, weight: 70.4, height: 148.4,
    drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '0,25 mg / tydz.' }, {}));
  const s = await stan(); await zapisz(D.planUsuniecia(s, id, s.wpisy[0].entryId, {}));
};
/** Trzy wpisy tylko w dzienniku (pacjent bez wpisów w zapisie wizyty). */
export const WPISY_W_DZIENNIKU = async id => {
  const D = window.VildaDziennikOtylosci, V = window.VildaVault, drug = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
  const stan = async () => D.zloz((await V.listPatientNotesForPatient(id)).filter(n => n.category === D.KATEGORIA), []);
  for (const [type, dateISO, ageYears, ageMonths, weight, height, dose] of [['start', '2026-01-17', 12, 7, 72, 145.5, '0,25 mg / tydz.'],
    ['continue', '2026-06-17', 13, 0, 70.4, 148.4, '1,7 mg / tydz.'], ['continue', '2026-09-17', 13, 3, 68.9, 150, '2,4 mg / tydz.']]) {
    const plan = D.planNowego(await stan(), id, { type, dateISO, ageYears, ageMonths, weight, height, dose, drug }, {});
    for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id });
  }
};
/** Trzy wpisy w dzienniku i trzy rozpoznania, zapisane przed otwarciem Karty (jej przebudowa po zapisie nie zbiega się z testem). */
export const WPISY_I_ROZPOZNANIA = `async id => {
  await (${WPISY_W_DZIENNIKU})(id);
  const s = window.VildaPatientTreatmentStore.createScope({ vault: window.VildaVault, patientId: id, isCurrent: () => true });
  for (const name of ['Fikcyjna niedoczynność przysadki', 'Fikcyjna otyłość prosta', 'Fikcyjne nadciśnienie tętnicze']) await s.createDiagnosis({ name, code: '', status: 'active', dateISO: '2026-10-19' });
  s.dispose();
}`;
/** Zakończone leczenie w dzienniku; środkowy wpis poprawiony na dwóch urządzeniach naraz. */
export const ZAKONCZONE_DWIE_WERSJE = async id => {
  const D = window.VildaDziennikOtylosci, V = window.VildaVault, drug = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
  const stan = async () => D.zloz((await V.listPatientNotesForPatient(id)).filter(n => n.category === D.KATEGORIA), []);
  const zapisz = async plan => { for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id }); };
  for (const [type, dateISO, ageYears, ageMonths, weight, height, dose] of [['start', '2026-01-17', 12, 7, 72, 145.5, '0,25 mg / tydz.'],
    ['continue', '2026-06-17', 13, 0, 70.4, 148.4, '1,7 mg / tydz.'], ['end', '2026-09-17', 13, 3, 68.9, 150, '2,4 mg / tydz.']]) {
    await zapisz(D.planNowego(await stan(), id, { type, dateISO, ageYears, ageMonths, weight, height, dose, drug }, {}));
  }
  const s = await stan(), wpis = s.wpisy.find(w => w.punkt.dateISO === '2026-06-17');
  for (const plan of [69.4, 71.8].map(weight => D.planPoprawki(s, id, wpis.entryId, { ...wpis.punkt, weight }, {}))) await zapisz(plan);
};
/** Dokumentacji leczenia (epizody, rozpoznania) nie da się odczytać, dopóki window.fikcyjnyBladOdczytu. */
export const BLAD_DOKUMENTACJI = () => {
  const store = window.VildaPatientTreatmentStore; window.fikcyjnyBladOdczytu = true;
  window.VildaPatientTreatmentStore = { ...store, createScope: opcje => {
    const scope = store.createScope(opcje);
    return { ...scope, read: () => (window.fikcyjnyBladOdczytu ? Promise.reject(new Error('fikcyjny błąd odczytu')) : scope.read()) };
  } };
};
/** Kolejne wizyty pacjenta: [data, lata, miesiące, wzrost, masa, wpisy otyłości w zapisie wizyty]. Zwraca listę wizyt z sejfu. */
export const dodajWizyty = (frame, id, wizyty) => frame.evaluate(async ({ id, wizyty }) => {
  const V = window.VildaVault, zapis = (await V.getPatient(id)).snapshots[0].payload;
  for (const [dzien, age, ageMonths, height, weight, punkty] of wizyty) {
    const wizyta = structuredClone(zapis);
    wizyta.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: dzien });
    wizyta.user = { ...wizyta.user, measuredAtISO: dzien, age, ageMonths, height, weight };
    wizyta.obesityTherapyPoints = punkty;
    await V.savePatient(wizyta, { patientId: id, dedup: false });
  }
  return (await V.getPatientVisits(id)).map(w => ({ visitId: w.visitId, dzien: w.clinicalDateISO }));
}, { id, wizyty });
/** Te same trzy wpisy w dzienniku (pacjent bez wpisów w zapisie wizyty); ostatni poprawiony na dwóch urządzeniach naraz. */
export const DWIE_WERSJE = async id => {
  const D = window.VildaDziennikOtylosci, V = window.VildaVault, drug = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
  const stan = async () => D.zloz((await V.listPatientNotesForPatient(id)).filter(n => n.category === D.KATEGORIA), []);
  const zapisz = async plan => { for (const wersja of plan.wersje) await V.savePatientNote({ ...D.zakoduj(id, wersja), patientId: id }); };
  for (const [type, dateISO, ageYears, ageMonths, weight, height, dose] of [['start', '2026-01-17', 12, 7, 72, 145.5, '0,25 mg / tydz.'],
    ['continue', '2026-06-17', 13, 0, 70.4, 148.4, '1,7 mg / tydz.'], ['continue', '2026-09-17', 13, 3, 68.9, 150, '2,4 mg / tydz.']]) {
    await zapisz(D.planNowego(await stan(), id, { type, dateISO, ageYears, ageMonths, weight, height, dose, drug }, {}));
  }
  const s = await stan(), wpis = s.wpisy.find(w => w.punkt.dateISO === '2026-09-17');
  const wersje = [68.4, 69.8].map(weight => D.planPoprawki(s, id, wpis.entryId, { ...wpis.punkt, weight }, {}));
  for (const plan of wersje) await zapisz(plan);
};
