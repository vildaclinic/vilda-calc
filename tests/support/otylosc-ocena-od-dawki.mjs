import { expect } from '@playwright/test';
import { kartaOtylosci, opisKarty, opisPaska, paski, tresc, widokKarty, zakladki } from './karta-leczenie.mjs';

/**
 * P-OCENA-OD-DAWKI (Z32) — wspólne dane i pomocnicy specyfikacji otylosc-ocena-od-dawki.spec.mjs (komputer) i
 * otylosc-ocena-od-dawki-mobile.spec.mjs (telefon). Pacjenci z tabeli przypadków w docs/clinical/ALGORITHMS.md
 * (dane wyłącznie FIKCYJNE). Każdy ma już otwarte okno wg schematu ChPL, więc przed Z32 Karta pisała przy nim „odstawić”
 * (po Zakończeniu: „odpowiedź była niewystarczająca wg ChPL”).
 */
const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const MYSIMBA = { drug: 'Mysimba (naltrekson/bupropion) – p.o.', substance: 'Naltrekson + bupropion' };
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' };

/** wpisy: [data, dawka, masa, rodzaj]; bez rodzaju pierwszy wpis to Włączenie, a następne to Kontynuacje. */
function pacjent({ imie, sex, dob, wzrost, lek, wpisy }) {
  const punkty = wpisy.map(([dateISO, dose, weight, type], j) => {
    const [y1, m1, d1] = dob.split('-').map(Number), [y2, m2, d2] = dateISO.split('-').map(Number);
    const mies = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
    return { id: `od-${j}`, type: type || (j ? 'continue' : 'start'), dateISO, ageYears: Math.floor(mies / 12), ageMonths: mies % 12,
      weight, height: wzrost, bmi: +(weight / Math.pow(wzrost / 100, 2)).toFixed(1), ...lek, dose };
  });
  const z = punkty[punkty.length - 1];
  return { name: `Fikcyjny ${imie}`, obesityTherapyPoints: punkty,
    user: { lastName: 'Fikcyjny', firstName: imie, sex, dobISO: dob, age: z.ageYears, ageMonths: z.ageMonths, height: z.height, weight: z.weight } };
}

/** Z32-A: nastolatek zwiększa dawkę Wegovy wolniej niż w schemacie; 28. tydzień leczenia, ale 4. na dawce 2,4 mg; BMI −3,0%. */
export const Z32_A = pacjent({ imie: 'Aleks', sex: 'M', dob: '2011-11-20', wzrost: 165, lek: WEGOVY, wpisy: [
  ['2026-01-05', '0,25 mg', 90], ['2026-05-11', '1,7 mg', 88], ['2026-06-22', '2,4 mg', 87.5], ['2026-07-20', '2,4 mg', 87.3]] });
/** Z32-B: dorosły na Saxendzie, który nie doszedł do 3,0 mg; 16. tydzień leczenia, masa −4,0%. */
export const Z32_B = pacjent({ imie: 'Borys', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 120], ['2026-02-02', '1,2 mg', 118.5], ['2026-03-16', '1,8 mg', 117], ['2026-04-27', '2,4 mg', 115.2]] });
/** Nastolatka od 28 tygodni na tej samej niższej dawce (1,7 mg), BMI −3,0%: może to być maksymalna dawka tolerowana. */
export const NIZSZA = pacjent({ imie: 'Celina', sex: 'F', dob: '2011-11-20', wzrost: 165, lek: WEGOVY, wpisy: [
  ['2026-01-05', '0,25 mg', 90], ['2026-03-30', '1,7 mg', 88.5], ['2026-10-12', '1,7 mg', 87.3]] });
/** Dorosła na Saxendzie, pole „Dawka” puste we wszystkich wpisach; 16. tydzień leczenia, masa −4,0%. */
export const PUSTE = pacjent({ imie: 'Dorota', sex: 'F', dob: '1985-06-15', wzrost: 170, lek: SAXENDA, wpisy: [
  ['2026-01-05', '', 112], ['2026-03-02', '', 109.5], ['2026-04-27', '', 107.5]] });

/**
 * P-OTYLOSC-WIEK-WLACZENIA (Z37): leczenie włączone w wieku 17 lat, 18. urodziny 15.06.2026, ostatnia wizyta 20.07.2026, po
 * pełnych 12 tygodniach dawki z ChPL. Wegovy: BMI −3,0%. Saxenda: BMI −4,5%, czyli między progiem 4% BMI (12–17 l.) a 5% masy (dorośli).
 */
export const OD_17_WEGOVY = pacjent({ imie: 'Olga', sex: 'F', dob: '2008-06-15', wzrost: 165, lek: WEGOVY, wpisy: [
  ['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 98], ['2026-07-20', '2,4 mg', 97]] });
export const OD_17_SAXENDA = pacjent({ imie: 'Paweł', sex: 'M', dob: '2008-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 110], ['2026-02-02', '3,0 mg', 108], ['2026-07-20', '3,0 mg', 105]] });
/** P-OTYLOSC-SAXENDA-18 (Z41): ten sam przebieg co wyżej, ale BMI −3,0% — próg 4% BMI nieosiągnięty, a zmiany bmiSDS po 18. urodzinach nie policzono. */
export const OD_17_SAXENDA_3 = pacjent({ imie: 'Roman', sex: 'M', dob: '2008-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 110], ['2026-02-02', '3,0 mg', 108], ['2026-07-20', '3,0 mg', 106.7]] });

/**
 * Dawkę zmniejszono po pełnych 12 tygodniach bez efektu. Nastolatek: 2,4 mg od 27.04.2026, na wizycie oceny 20.07.2026 dawka
 * zmniejszona do 1,7 mg, BMI −3,0%.
 */
const WEGOVY_PO_12_TYG = [['2026-01-05', '0,25 mg', 90], ['2026-04-27', '2,4 mg', 89.1], ['2026-07-20', '1,7 mg', 87.3]];
export const ZMNIEJSZENIE = pacjent({ imie: 'Edward', sex: 'M', dob: '2011-11-20', wzrost: 165, lek: WEGOVY, wpisy: WEGOVY_PO_12_TYG });
/** Ten sam przebieg i wizyta po następnych 12 tygodniach na 1,7 mg: „Analiza” podaje wtedy oba okresy (najdłuższy opis). */
export const ZMNIEJSZENIE_24 = pacjent({ imie: 'Feliks', sex: 'M', dob: '2011-11-20', wzrost: 165, lek: WEGOVY, wpisy: [...WEGOVY_PO_12_TYG, ['2026-10-12', '1,7 mg', 86.4]] });
/** Dorosły na Saxendzie: 3,0 mg od 02.02.2026 (12 tygodni minęło 27.04.2026), od 22.06.2026 już 2,4 mg, masa −3,0%. */
const SAXENDA_PO_12_TYG = [['2026-01-05', '0,6 mg', 120], ['2026-02-02', '3,0 mg', 118.8], ['2026-06-22', '2,4 mg', 116.4]];
export const ZMNIEJSZENIE_DOROSLY = pacjent({ imie: 'Gustaw', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [...SAXENDA_PO_12_TYG, ['2026-07-20', '2,4 mg', 116.4]] });
export const ZMNIEJSZENIE_KONIEC = pacjent({ imie: 'Hubert', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [...SAXENDA_PO_12_TYG, ['2026-07-20', '', 116.4, 'end']] });
/**
 * Dorosła na Saxendzie, 3,0 mg już od Włączenia: pełne 12 tygodni minęło 30.03.2026 i tego dnia dawkę zmniejszono, czyli przed terminem
 * ze schematu ChPL (27.04.2026). ZMNIEJSZENIE_WCZESNE_27 — z wizytą w dniu tego terminu.
 */
const SAXENDA_WCZESNIE = [['2026-01-05', '3,0 mg', 120], ['2026-03-30', '2,4 mg', 116.4]];
export const ZMNIEJSZENIE_WCZESNE = pacjent({ imie: 'Jolanta', sex: 'F', dob: '1985-06-15', wzrost: 170, lek: SAXENDA, wpisy: SAXENDA_WCZESNIE });
export const ZMNIEJSZENIE_WCZESNE_27 = pacjent({ imie: 'Karolina', sex: 'F', dob: '1985-06-15', wzrost: 170, lek: SAXENDA, wpisy: [...SAXENDA_WCZESNIE, ['2026-04-27', '2,4 mg', 116.4]] });
/** Przerwa w leczeniu wpisana jako „0 mg”: po pełnych 12 tygodniach dawki 3,0 mg (od 22.06.2026) i przed ich upływem (od 30.03.2026). */
export const PRZERWA = pacjent({ imie: 'Leon', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 120], ['2026-02-02', '3,0 mg', 118.8], ['2026-06-22', '0 mg', 116.4], ['2026-07-20', '0 mg', 116.4]] });
export const PRZERWA_WCZESNA = pacjent({ imie: 'Marta', sex: 'F', dob: '1985-06-15', wzrost: 170, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 120], ['2026-02-02', '3,0 mg', 117.6], ['2026-03-30', '0 mg', 117.6], ['2026-04-27', '0 mg', 117.6]] });
/** P-OTYLOSC-PRZERWA: próg jest osiągnięty (masa −6,0%), a od 22.06.2026 trwa przerwa („0 mg”). */
export const PRZERWA_PO_PROGU = pacjent({ imie: 'Norbert', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 120], ['2026-02-02', '3,0 mg', 118], ['2026-04-27', '3,0 mg', 114], ['2026-06-22', '0 mg', 112.8], ['2026-07-20', '0 mg', 112.8]] });
/** Mysimba: po 17 tygodniach −6,0%, od 22.06.2026 przerwa zapisana jako „odstawiono” i „0 tabl.”, na wizycie 14.09.2026 masa −3,0%. */
export const PRZERWA_MYSIMBA = pacjent({ imie: 'Olgierd', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: MYSIMBA, wpisy: [
  ['2026-01-05', '1 tabl.', 120], ['2026-02-02', '4 tabl.', 118], ['2026-05-04', '4 tabl.', 112.8], ['2026-06-22', 'odstawiono', 114], ['2026-09-14', '0 tabl.', 116.4]] });
/** P-OTYLOSC-OCENIA-LEKARZ (Z44 a): nastolatka, „0 mg” wpisane na wizycie oceny, BMI −3,0%. */
export const PRZERWA_NA_OCENIE = pacjent({ imie: 'Sabina', sex: 'F', dob: '2011-11-20', wzrost: 165, lek: WEGOVY, wpisy: [
  ['2026-01-05', '0,25 mg', 90], ['2026-04-27', '2,4 mg', 88], ['2026-07-20', '0 mg', 87.3]] });
/** (Z44 d) Dorosły na Saxendzie, masa −6,0%, a ostatnia dawka zapisana słowami, których Karta nie odczyta. */
export const NIEODCZYTANA = pacjent({ imie: 'Tadeusz', sex: 'M', dob: '1985-06-15', wzrost: 175, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 120], ['2026-02-02', '3,0 mg', 118], ['2026-07-20', 'lek odstawiono', 112.8]] });
/** (Z46 d) Nastolatek na Saxendzie, BMI −3,0%, w kartotece brak płci. */
export const BEZ_PLCI = pacjent({ imie: 'Ula', sex: '', dob: '2011-11-20', wzrost: 165, lek: SAXENDA, wpisy: [
  ['2026-01-05', '0,6 mg', 90], ['2026-02-02', '3,0 mg', 88.5], ['2026-07-20', '3,0 mg', 87.3]] });
/** Mysimba, wizyta 111. dnia od Włączenia (dotąd zaokrąglane do 16 tygodni), masa −4,0%. */
export const MYSIMBA_111 = pacjent({ imie: 'Irena', sex: 'F', dob: '1985-06-15', wzrost: 170, lek: MYSIMBA, wpisy: [['2026-01-05', '1 tabl.', 110], ['2026-04-26', '4 tabl.', 105.6]] });

/** Trzy miejsca oceny w Karcie, od pigułki na pasku po „Analizę”. Zostawia Kartę na „Przeglądzie”. */
export async function ocena(page) {
  const { pigulka } = await opisPaska(paski(page).first());
  await zakladki(page).filter({ hasText: 'Leczenie' }).click();
  await expect(kartaOtylosci(page)).toBeVisible();
  await widokKarty(page, 'przeglad').click();
  const { linia, kafelki } = await opisKarty(page);
  await widokKarty(page, 'analiza').click();
  const pole = kartaOtylosci(page).locator('.vilda-oba-verdict');
  await expect(pole).toBeVisible();
  const [tytul, opis] = [await pole.locator('.vilda-oba-vt').textContent(), await pole.locator('.vilda-oba-vd').textContent()];
  await widokKarty(page, 'przeglad').click();
  return { pigulka, linia, dawka: kafelki[0], tytul, opis };
}

/** Wykres „Dawka a przebieg leczenia” w „Analizie”: podpisy dawek po kolei, wierzchołki linii dawki [x, y] i podpisy, które na siebie zachodzą. */
export async function wykresDawki(page) {
  await widokKarty(page, 'analiza').click();
  const svg = kartaOtylosci(page).locator('.vilda-oba-chartbox svg');
  await svg.scrollIntoViewIfNeeded();
  await expect(svg).toBeVisible();
  return svg.evaluate((s) => {
    const T = [...s.querySelectorAll('text')].map((t) => { const { x, y, width, height } = t.getBBox(); return { t: t.textContent, x, y, w: width, h: height }; });
    const wspolne = (a, b) => [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)];
    // 4 jednostki w pionie: pole tekstu z getBBox jest wyższe niż same cyfry.
    const zachodza = T.flatMap((a, i) => T.slice(i + 1).filter((b) => { const [w, h] = wspolne(a, b); return w > 1 && h > 4; }).map((b) => `${a.t} / ${b.t}`));
    const r = s.getBoundingClientRect();
    return { dawki: T.filter((t) => / mg$/.test(t.t)).map((t) => t.t), zachodza, naEkranie: r.width > 0 && r.left >= 0 && r.right <= document.documentElement.clientWidth,
      linia: [...s.querySelector('path').getAttribute('d').matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]) };
  });
}

/** Panel „Postępy” dorosłego: ostrzeżenia i legenda widocznego wykresu masy. */
export async function postepy(page) {
  await page.locator('.vilda-patient-tab[data-tab="traj"]').click();
  const panel = tresc(page, 'traj').locator('.vilda-pd-host');
  await expect(panel).toBeVisible();
  return (await panel.textContent()) || '';
}
