import { afterEach, describe, expect, it } from 'vitest';
import { freeJakNaAudyt } from '../support/free-jak-audyt.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// Decyzja właściciela 2026-12-28: na koncie Free nie ma ochrony z P-BRAMA-DWA-OKNA ani P-BRAMA-USUNIETY. Losowe tabele
// i losowe poprawki w dwóch oknach, stałe ziarno. Dzisiejszy sejf i sejf sprzed obu reguł mają dać to samo pytanie i ten
// sam zapis. Dane fikcyjne.
afterEach(sprzatnij);
const los = ziarno => () => { // mulberry32
  ziarno = ziarno + 0x6d2b79f5 | 0;
  let t = Math.imul(ziarno ^ ziarno >>> 15, 1 | ziarno);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const copy = value => structuredClone(value), tidy = value => JSON.parse(JSON.stringify(value));
const wizyta = clinicalDateISO => ({ version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO, createdAtISO: '2026-09-20T10:00:00.000Z', origin: 'explicit' });

function uklad(ziarno) {
  const r = los(ziarno), z = lista => lista[Math.floor(r() * lista.length)];
  const wiek = ageMonths => ({ ageMonths, ageYears: ageMonths / 12 }), dzien = () => z(['2025-11-20', '2025-12-17', '2026-01-20']);
  let numer = 0;
  // Mało miesięcy i wartości, żeby wiersze często miały ten sam klucz.
  const nowy = () => ({ ...wiek(z([148, 150, 151])), height: z([151, 155]), weight: z([39, 43]),
    ...(r() < 0.5 && { uid: `m-${ziarno}-${numer++}` }), ...(r() < 0.5 && { dateISO: dzien() }) });
  const zmiany = () => Object.assign({}, ...Array.from({ length: z([1, 1, 2]) }, () => z([
    () => ({ weight: z([39, 44, 45]) }), () => ({ height: z([151, 156]) }), () => wiek(z([148, 149, 150])), () => ({ dateISO: dzien() }),
    () => ({ boneAgeYears: z([11.5, 12]) }), () => ({ arrowEnabled: true, arrowComment: z(['fikcyjny A', 'fikcyjny B']) })])()));
  const ruchy = () => Array.from({ length: z([0, 1, 1, 2]) }, () => ({ co: z(['popraw', 'popraw', 'popraw', 'usun', 'dodaj']), i: Math.floor(r() * 3), zmiany: zmiany(), nowy: nowy(), zKopia: r() < 0.6 }));
  const wykonaj = (lista, payload) => {
    for (const { co, i, zmiany: pola, nowy: row, zKopia } of lista) for (const rows of [payload.advanced.data.measurements, ...(zKopia ? [payload.intake.history] : [])]) {
      if (co === 'dodaj') rows.push(copy(row));
      else if (rows[i]) co === 'usun' ? rows.splice(i, 1) : Object.assign(rows[i], pola);
    }
    return payload;
  };
  const wiersze = Array.from({ length: z([1, 2, 3]) }, nowy), tam = ruchy(), tutaj = r() < 0.25 ? tam : ruchy();
  const zapis = tidy({ name: 'Testowy Jan', visit: wizyta('2026-09-20'),
    user: { firstName: 'Jan', lastName: 'Testowy', sex: 'M', age: 13, ageMonths: 3, height: 160, weight: 48, dobISO: '2013-06-17', measuredAtISO: '2026-09-20' },
    advanced: { data: { measurements: wiersze } }, intake: { pal: '1.6', estKcalPerDay: 2100, history: r() < 0.7 ? wiersze : [] } });
  return { zapis, tam: dane => wykonaj(tam, dane), tutaj: dane => wykonaj(tutaj, dane), opis: { wiersze, tam, tutaj } };
}

// Drugi zapis tego samego formularza sprawdza, czy pierwszy nie zostawił po sobie innej podstawy.
async function zapisz({ plan, zapis, tam, tutaj, decyzja, sejf }) {
  const d = await urzadzenie({ krypto: false, ...sejf }), { v } = d, pytania = [];
  d.win.VildaGrowthMode = { pro: () => plan === 'pro', free: () => plan === 'free', pending: () => false };
  const { patientId } = await v.savePatient(copy(zapis), { dedup: false });
  const glowa = async () => (await v.getLatestSnapshot(patientId)).payload;
  const wczytane = await glowa();
  await v.savePatient(tam(copy(wczytane)), { patientId });
  // Dwa zapisy z tej samej milisekundy nie mają kolejności.
  await new Promise(resolve => { setTimeout(resolve, 5); });
  v.setSaveConflictResolver(decyzja === 'bez okna' ? null : async ({ foreign }) => { pytania.push(foreign); return decyzja; });
  const payload = Object.assign(tutaj(copy(wczytane)), { visit: wizyta('2026-12-20') });
  const zapisany = () => v.savePatient(copy(payload), { patientId, baselinePayload: copy(wczytane) }).catch(error => error);
  const wynik = await zapisany(), pierwszy = await glowa();
  await zapisany();
  return { pytania, wynik, zapisane: [pierwszy, await glowa()] };
}

describe('Konto Free działa tak samo jak przed P-BRAMA-DWA-OKNA i P-BRAMA-USUNIETY', () => {
  const rodzaje = new Set();
  it.each([1, 2, 3, 4, 5, 6])('losowe poprawki w dwóch oknach, część %s', async czesc => {
    for (let i = 0; i < 25; i++) {
      const ziarno = czesc * 1000 + i, dane = uklad(ziarno);
      try {
        for (const rodzaj of await freeJakNaAudyt(zapisz, dane, i % 5 ? ['scal'] : undefined)) rodzaje.add(rodzaj);
      } catch (error) {
        error.message = `ziarno ${ziarno}: ${JSON.stringify(dane.opis)}\n${error.message}`;
        throw error;
      }
      sprzatnij();
    }
  }, 60_000);
  it('układy obejmują pytania dawnej bramy, a nowej pozycji nie ma', () => {
    expect([...rodzaje].sort()).toEqual(['dodany', 'zmieniony']);
  });
});
