// P-STATUS-OSTATNI-POMIAR: fikcyjni pacjenci i odczyt „Statusu” dla status-ostatni-pomiar.spec.mjs. Dane WYŁĄCZNIE fikcyjne; sejf efemeryczny.
import { expect } from '@playwright/test';
import { HEADER, NATIVE, showCardTab } from './leczenie-wariant-a.mjs';
import { WEGOVY } from './otylosc-sekcja.mjs';

export const TERAZ = '2026-12-10T10:00:00Z';
const DZIECKO = '2013-07-04', DOROSLA = '1984-03-02';
const V1 = ['2026-05-14', 155, 62], V2 = ['2026-09-10', 157, 64.5], PUSTA = ['2026-12-03', null, null];
const D1 = ['2026-05-14', 168, 104], D2 = ['2026-09-10', 168, 99.5];
const pacjentka = (dateISO, weight, type = 'continue') => ({ type, dateISO, weight, weightSource: 'pacjent' });
// Wizyta: [data, wzrost, masa, talia]; null — nie zmierzono. leczenie: pierwsze dwa pełne pomiary są też wpisami leczenia.
const P = (dob, wizyty, x = {}) => ({ dob, wizyty, ...x });
export const PACJENCI = {
  pelna: P(DZIECKO, [V1, V2, ['2026-12-03', 158.4, 66.2]]),
  dzieckoPusta: P(DZIECKO, [V1, V2, PUSTA]),
  dzieckoLeczone: P(DZIECKO, [V1, V2, PUSTA], { leczenie: true }),
  dzieckoTelefon: P(DZIECKO, [V1, V2, PUSTA], { leczenie: true, wpisy: [pacjentka('2026-12-03', 65.1, 'end')] }),
  dzieckoDawnyWzrost: P(DZIECKO, [['2025-06-10', 149.2, 54.8], PUSTA], { leczenie: true, wpisy: [pacjentka('2026-12-08', 65.1)] }),
  dzieckoSamaMasa: P(DZIECKO, [V1, V2, ['2026-12-03', null, 66.2]]),
  dzieckoSamWzrost: P(DZIECKO, [V1, V2, ['2026-12-03', 158.4, null]]),
  doroslaPusta: P(DOROSLA, [D1, D2, [...PUSTA, 101]]), // czwarta liczba: obwód talii
  doroslaTelefon: P(DOROSLA, [D1, D2, PUSTA], { leczenie: true, wpisy: [pacjentka('2026-12-03', 95.2, 'end')] }),
  doroslaSamaMasa: P(DOROSLA, [D1, D2, ['2026-12-03', null, 96.3]]),
  osiemnastka: P('2008-08-20', [['2026-05-14', 165.5, 88], PUSTA]),
  osiemnastkaMasa: P('2008-08-20', [['2026-05-14', 165.5, 88], PUSTA], { leczenie: true, wpisy: [pacjentka('2026-12-08', 85.4)] }),
  downPusta: P(DZIECKO, [['2026-05-14', 142.5, 50.5], ['2026-09-10', 144, 52], PUSTA], { down: true }),
  downPelna: P(DZIECKO, [['2026-05-14', 142.5, 50.5], ['2026-09-10', 144, 52]], { down: true }),
  koszZWpisem: P(DZIECKO, [V1, V2, PUSTA], { leczenie: true, kosz: '2026-09-10' }),
  // Kartoteka bez daty urodzenia: ten sam wiek (w latach) wpisany na każdej wizycie. Pierwszy zapis — sam dzień zapisu, następne — dzień wizyty.
  doroslaBezDaty: P(DOROSLA, [['2024-03-10', 168, 99.5], PUSTA], { lata: 42 }),
  dzieckoBezDaty: P(DZIECKO, [['2025-06-10', 149.2, 54.8], ['2025-12-15', 155, 62], PUSTA], { lata: 13 }),
  dzieckoBezDatyMasa: P(DZIECKO, [['2025-12-15', 155, 62], ['2026-12-03', null, 66.2]], { lata: 13 }),
  bezPlci: P(DZIECKO, [V1, V2, PUSTA], { sex: '', leczenie: true, wpisy: [pacjentka('2026-12-08', 65.1)] }),
};

const wiek = (dob, d) => {
  const a = dob.split('-').map(Number), b = d.split('-').map(Number), m = (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0);
  return { age: Math.floor(m / 12), ageMonths: m % 12 };
};
/** Zapis: każda wizyta z zegarem w jej dniu, potem wpisy leczenia i Kosz z zegarem „dziś”. */
export async function zapisz(page, frame, klucz) {
  const c = PACJENCI[klucz], sex = c.sex ?? 'F', name = `Probna ${klucz}`, punkty = [], tor = c.dob === DZIECKO ? [{ ageMonths: 120, height: 141, weight: 44 }] : [];
  let id = null;
  for (const [i, [data, height, weight, waist]] of c.wizyty.entries()) {
    await page.clock.setSystemTime(new Date(`${data}T10:00:00Z`));
    const w = c.lata ? { age: c.lata, ageMonths: 0 } : wiek(c.dob, data), mies = w.age * 12 + w.ageMonths;
    if (c.leczenie && height && weight) punkty.push({ id: `fikc-${i}`, type: i ? 'continue' : 'start', dateISO: data, ageYears: w.age, ageMonths: w.ageMonths,
      weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1), ...WEGOVY, dose: '1,7 mg / tydz.' });
    const payload = { version: 1, name, user: { lastName: 'Probna', firstName: klucz, sex, ...w, height, weight, ...(waist ? { waist } : {}), ...(c.lata ? {} : { dobISO: c.dob, ...(height || weight ? { measuredAtISO: data } : {}) }) },
      ...(c.down ? { clinical: { downSyndrome: true } } : {}), zscore: { resultsMode: true, dataSource: 'OLAF' }, obesityTherapyPoints: structuredClone(punkty),
      advanced: { name, data: { name, sex, currentAgeMonths: mies, currentHeight: height, currentWeight: weight, measurements: structuredClone(tor) } } };
    id = await frame.evaluate(async ({ payload, id, data }) => {
      if (id) payload.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: data });
      return (await window.VildaVault.savePatient(payload, id ? { patientId: id, dedup: false } : { dedup: false })).patientId;
    }, { payload, id, data });
  }
  await page.clock.setSystemTime(new Date(TERAZ));
  const wpisy = (c.wpisy || []).map((x) => { const w = wiek(c.dob, x.dateISO); return { height: null, heightSource: null, dose: '2,4 mg / tydz.', comment: '', ...WEGOVY, ...x, ageYears: w.age, ageMonths: w.ageMonths }; });
  await frame.evaluate(async ({ id, wpisy, kosz, punkty }) => {
    const V = window.VildaVault, D = window.VildaDziennikOtylosci;
    for (const w of wpisy) { const plan = D.planNowego(await D.wczytaj(id, punkty), id, w); if (!plan.ok) throw new Error(JSON.stringify(plan.bledy)); await D.zapisz(id, plan.wersje); }
    if (!kosz) return;
    const x = (await V.getPatientVisits(id)).find((w) => w.clinicalDateISO === kosz);
    await V.moveVisitToTrash(id, x.visitId, { snapshotId: x.snapshotId, revision: x.rev, contentDigest: await V.visitContentDigest(x.payload), isCurrent: () => true });
  }, { id, wpisy, kosz: c.kosz || null, punkty });
  return id;
}
/** Wizyty w sejfie, od najnowszej: [data, wzrost, masa]. */
export const wizyty = (frame, id) => frame.evaluate(async (pid) => (await window.VildaVault.getPatientVisits(pid))
  .map((w) => [w.clinicalDateISO, w.payload.user.height ?? null, w.payload.user.weight ?? null]), id);

export async function status(frame) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await showCardTab(frame, 'antro');
}
/** Sekcja „Pomiar”: naglowek, nota nad kafelkami i kafelki { nazwa: 'kolor wartość | linie' } w kolejności; ocena — słowo z Gabinetu. */
const odczyt = (sel) => {
  const wid = (e) => e.getClientRects().length > 0, t = (e) => [...e.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  const s = [...document.querySelectorAll(`${sel} .vilda-patient-tab-content[data-tab="antro"]`)].filter(wid).pop();
  if (!s) return null;
  const NAZWY = ['Wzrost', 'Waga', 'Masa', 'BMI', "Wskaźnik Cole'a", 'Masa ciała docelowa', 'Obwód talii', 'Talia / wzrost'], kafelki = {}, oceny = {};
  for (const k of [...s.querySelectorAll('.vilda-patient-stat')].filter(wid)) {
    const n = k.querySelector('.vilda-patient-stat-label')?.textContent;
    if (!NAZWY.includes(n)) continue;
    const kolor = (k.className.match(/vilda-patient-stat--([a-z]+)/) || [])[1] || 'neutral', nazwa = n === 'Waga' ? 'Masa' : n;
    const linie = [...k.querySelectorAll('.vilda-patient-stat-sub, .vilda-patient-stat-extra, .vilda-patient-stat-sub-alt, .vilda-patient-stat-zr, .vilda-patient-stat-zm-k, .vilda-patient-stat-zm-v')].map(t);
    kafelki[nazwa] = [`${kolor} ${k.querySelector('.vilda-patient-stat-value').textContent.replace(/\s+/g, ' ').trim()}`, ...linie].join(' | ');
    const o = k.querySelector('.vhome-b1-assessment'); if (o) oceny[nazwa] = o.textContent.trim();
  }
  const nag = [...s.querySelectorAll('.vhome-b1-status-measure *, .vilda-patient-section-h')].filter((e) => wid(e) && /^(Ostatni p|P|Zapisany p)omiar/.test(e.textContent)).map((e) => e.innerText.replace(/\s*\n+\s*/g, ' | '));
  return { naglowek: nag[0] || null, nota: [...s.querySelectorAll('.vilda-patient-age-note')].filter(wid).map((e) => e.textContent).join(' ') || null, kafelki, oceny };
};
export const wGabinecie = (frame) => frame.evaluate(odczyt, NATIVE);
/** „Status” w DocPro; następna Karta zastępuje poprzednią, więc czekamy na nazwisko tego pacjenta. */
export async function wDocPro(page, id, klucz) {
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, null, null, { activeTab: 'antro' }), id);
  const karta = page.locator('.vilda-auth-patient-card');
  await expect(karta).toHaveCount(1);
  await expect(karta).toContainText(new RegExp(`Probna ${klucz}(?![A-Za-z])`));
  await expect(karta.locator('.vilda-patient-tab-content[data-tab="antro"]')).toBeVisible();
  return page.evaluate(odczyt, '.vilda-auth-patient-card');
}
export async function doDocPro(page) {
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady() && !document.documentElement.classList.contains('vilda-auth-locked'));
}
