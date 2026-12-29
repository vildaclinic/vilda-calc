import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { dziennikZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: „zmieni listy” znaczy różne FAKTY list, nie różne tablice. Równe fakty muszą dawać ten sam
// wynik PRAWDZIWEJ reguły sejfu (previewPatientListRule). Losowe listy mają stałe ziarno. Dane wyłącznie FIKCYJNE.

const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.', SEMA = 'Semaglutyd (agonista receptora GLP‑1)';
const LEKI = [[WEGOVY, SEMA], ['Saxenda (liraglutyd) – s.c. 1×/dobę', 'Liraglutyd (agonista receptora GLP‑1)'], ['Lek Fikcyjny Żółty', 'Substancja  fikcyjna'], ['', ''],
  ['', 'semaglutyd'], ['Ozempic', ''], [undefined, 7]];
const REGULY = ['active', 'ever'].flatMap((scope) => [
  ...['', 'wegovy', 'saxenda', 'mysimba', 'mounjaro'].map((drugKey) => ({ type: 'obesity', drugKey, scope })),
  ...['wegovy', 'glp‑1', 'liraglutyd', 'fikcyjna', '1x', 'zolty', 'ozempic', 'semaglutyd'].map((value) => ({ type: 'medication', value, scope })),
]);
let U, D;
beforeEach(async () => { ustawZegar(); U = await urzadzenie('A'); D = U.D; });
afterEach(() => vi.useRealTimers());

let ziarno = 7;
const r = (n) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor(ziarno / 65536) % n; };
function losowa(n) {
  return Array.from({ length: r(4) }, (_, i) => {
    const [drug, substance] = LEKI[r(LEKI.length)], m = r(5);
    return { id: `p${n}-${i}`, type: ['start', 'continue', 'end', 'continue', 'inny'][r(5)], ageYears: 47, ageMonths: m, weight: 100, height: 170, drug, substance,
      dateISO: r(6) ? `2026-0${m + 1}-1${r(2)}` : ['', '31.02.2026', `1${r(2)}.0${m + 1}.2026`][r(3)] };
  });
}
async function wyniki(listy) {
  const pac = [];
  for (const [i, l] of listy.entries()) {
    krok(1000);
    pac.push((await U.vault.savePatient({ name: `Fikcyjny Numer${i} ${ziarno}`, user: { sex: 'M', age: 47, height: 170, weight: 112 }, obesityTherapyPoints: l }, { dedup: false })).patientId);
  }
  krok(); // pamięć podręczna list w sejfie trwa 5 s
  const w = pac.map(() => '');
  for (const g of REGULY) {
    const s = new Set((await U.vault.previewPatientListRule(g)).patientIds);
    pac.forEach((p, i) => { w[i] += s.has(p) ? '1' : '0'; });
  }
  return w;
}

describe('faktyList wobec prawdziwej reguły list sejfu', () => {
  it('równe fakty dają zawsze ten sam wynik wszystkich reguł', async () => {
    const listy = Array.from({ length: 90 }, (_, i) => losowa(i)), w = await wyniki(listy), f = listy.map(D.faktyList);
    let rowne = 0, rozneWyniki = 0;
    for (let i = 0; i < listy.length; i++) {
      for (let j = i + 1; j < listy.length; j++) {
        if (f[i] === f[j]) { rowne++; expect(w[i], JSON.stringify([listy[i], listy[j]])).toBe(w[j]); } else if (w[i] !== w[j]) rozneWyniki++;
      }
    }
    expect(rowne).toBeGreaterThan(100);
    expect(rozneWyniki).toBeGreaterThan(1000);
    expect(new Set(w).size).toBeGreaterThan(10);
  }, 60_000);

  const P = (type, dateISO, inne = {}) => ({ type, dateISO, ageYears: 47, ageMonths: 1, weight: 100, drug: WEGOVY, substance: SEMA, ...inne });
  const BAZA = [P('start', '2026-01-10'), P('continue', '2026-03-10')];
  it.each([
    ['kolejna Kontynuacja tego samego leku', [...BAZA, P('continue', '2026-05-10', { weight: 95, dose: '2,4 mg' })], true],
    ['inna masa i dawka', [BAZA[0], { ...BAZA[1], weight: 90, dose: '1 mg' }], true],
    ['Zakończenie', [...BAZA, P('end', '2026-05-10')], false],
    ['inny lek', [...BAZA, P('continue', '2026-05-10', { drug: 'Saxenda (liraglutyd)', substance: '' })], false],
    ['Kontynuacja bez leku', [...BAZA, P('continue', '2026-05-10', { drug: '', substance: '' })], false],
    ['wszystko wycofane', [], false],
    ['punkt nieznanego rodzaju', [...BAZA, { type: 'inny', drug: 'Lek Fikcyjny' }], true],
  ])('%s', async (_, lista, zgodne) => {
    const w = await wyniki([BAZA, lista]);
    expect(D.zgodneListy(BAZA, lista)).toBe(zgodne);
    expect(w[0] === w[1]).toBe(zgodne);
  });

  it('bez listy i bez modułu kryteriów leku liczy jak sejf; przełącznik na fakty nie wpływa', async () => {
    expect(D.faktyList(null)).toBe(D.faktyList([]));
    const W = dziennikZWylaczonaLista(U.win);
    expect(W.faktyList(BAZA)).toBe(D.faktyList(BAZA));
    const K = U.win.ObesityResponseCriteria;
    delete U.win.ObesityResponseCriteria;
    try {
      expect(JSON.parse(D.faktyList([P('start', '2026-01-10'), P('end', '2026-02-10', { drug: 'tirzepatyd', substance: '' })]))).toMatchObject({ leki: ['mounjaro', 'wegovy'], teraz: null });
    } finally { U.win.ObesityResponseCriteria = K; }
  });
});
