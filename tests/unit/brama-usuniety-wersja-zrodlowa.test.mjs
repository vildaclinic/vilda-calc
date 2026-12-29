import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { SEJF_Z_AUDYT } from '../support/free-jak-audyt.mjs';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';

// P-BRAMA-USUNIETY: zapis, z którego otwarto formularz, może znów mieć starszą treść z nowszą chwilą zmiany (Kosz i „Przywróć” na urządzeniu,
// które pomiaru nie znało, starsza aplikacja, okno otwarte przed synchronizacją). Brak pomiaru dowodzi usunięcia tylko wtedy, gdy obecna treść
// pochodzi od treści, z której otwarto formularz. Dwa prawdziwe sejfy PRO z synchronizacją, dane fikcyjne.
afterEach(koniec);
const tabela = p => p.advanced.data.measurements, X = [120, 127, 24], Y = [132, 134.9, 28];
const wiersze = p => tabela(p).map(r => [r.ageMonths, r.height, r.weight]).sort((a, b) => a[0] - b[0]);
const PO_ZAPISIE = [X, [126, 131.5, 26.5], Y, [138, 138, 29.5], [139, 138.7, 29.9]];
const usunY = p => { p.advanced.data.measurements = tabela(p).filter(r => r.ageMonths !== 132); };
const usunX = p => { p.advanced.data.measurements = tabela(p).filter(r => r.ageMonths !== 120); };
const notatka = p => { p.user.notatka = 'fikcyjna'; };
const nastepna = async (d, s, wizyta) => (await wizyta(d.a, '2026-08-20', 8, 139.1, 30.05)).zapisz();

// Karta z dwiema wizytami. Kroki po kolei: X — B dopisuje pomiar do ostatniej wizyty, O — B otwiera z niej nową, E i D — A poprawia tę wizytę
// (notatka, usunięty inny pomiar), G — A usuwa z niej dopisany pomiar, K i R — A przenosi wersję do Kosza i przywraca, a i b — synchronizacja z A do B i z B do A.
async function przebieg(kroki, { uid, zrodla, odpowiedz = 'scal', inne = {} }) {
  const d = await dwaUrzadzenia(p => { p.ghTherapyPoints = []; if (!uid) for (const r of tabela(p)) delete r.uid; }, 'pro', zrodla);
  let m = 0; const dalej = () => zegar(++m);
  d.odpowiadaj(odpowiedz);
  const wizyta = async (v, dzien, mies, wzrost, masa) => {
    const n = await d.otworzNowa(v);
    n.f.visit.clinicalDateISO = n.f.user.measuredAtISO = dzien; Object.assign(n.f.user, { ageMonths: mies, height: wzrost, weight: masa });
    return n;
  };
  dalej(); await (await wizyta(d.a, '2026-07-20', 7, 138.7, 29.9)).zapisz(); await d.sync(d.a, d.b);
  const s = (await d.ostatnia(d.a)).snapshotId; let nowa;
  const krok = {
    X: () => d.popraw(d.b, p => { tabela(p).push({ ageMonths: 120, ageYears: 10, height: 127, weight: 24, ...(uid && { uid: 'm-f-nowy' }) }); }),
    O: async () => { nowa = await wizyta(d.b, '2026-09-20', 9, 139.6, 30.2); expect(nowa.opcje.zrodloWizyty.snapshotId).toBe(s); },
    E: () => d.popraw(d.a, notatka), D: () => d.popraw(d.a, usunY), G: () => d.popraw(d.a, usunX),
    K: () => d.a.moveSnapshotToTrash(d.patientId, s), R: () => d.a.restoreTrashedSnapshot(d.patientId, s),
    a: () => d.sync(d.a, d.b), b: () => d.sync(d.b, d.a),
    ...Object.fromEntries(Object.entries(inne).map(([k, f]) => [k, () => f(d, s, wizyta, nowa)])),
  };
  for (const k of kroki) { dalej(); await krok[k](); }
  dalej(); await nowa.zapisz();
  const zapis = (await d.b.getPatientVisits(d.patientId)).find(r => r.visitId === nowa.visitId).payload;
  const wynik = { pytania: d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.height, i.pomiar.weight]), wiersze: wiersze(zapis) };
  await koniec();
  return wynik;
}
const pola = [['z identyfikatorem', true], ['bez identyfikatora', false]];

describe('P-BRAMA-USUNIETY • Kosz i „Przywróć” na urządzeniu, które nie znało pomiaru', () => {
  // Na B wraca starsza treść tego samego zapisu. E i D: poprawka wizyty na A przed Koszem albo po nim, też bez wiedzy o pomiarze z B.
  // „XOKRa”: A przywraca przed synchronizacją, więc na B zostaje jego własna, późniejsza treść.
  const kolejnosci = ['XOKaRa', 'XOKRa', 'XOEKaRa', 'XEOKaRa', 'EXOKaRa', 'XODKaRa', 'XOKaREa', 'XOKaRaE'];
  it.each(kolejnosci.flatMap(k => pola.map(([nazwa, uid]) => [k, nazwa, uid])))('%s, pomiar %s: zostaje bez pytania, jak na audyt', async (kroki, _, uid) => {
    for (const zrodla of [undefined, SEJF_Z_AUDYT]) expect(await przebieg(kroki, { uid, zrodla })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
  });

  it.each(pola)('po przywróceniu na A powstała jeszcze następna wizyta, pomiar %s: zostaje bez pytania', async (_, uid) => {
    for (const kroki of ['XOKaRNa', 'XOEKaRNa']) expect(await przebieg(kroki, { uid, inne: { N: nastepna } })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
  });

  // Kosz nie zasłania prawdziwego usunięcia, gdy A znało pomiar i go usunęło: treść z A pochodzi wtedy od treści z B.
  it.each(['XObGa', 'XObGKaRa', 'XObKaRaGa'].flatMap(k => pola.map(([nazwa, uid]) => [k, nazwa, uid])))('%s, A usunęło pomiar %s: okno pyta', async (kroki, _, uid) => {
    const pytania = [['usuniety', ...X]];
    expect(await przebieg(kroki, { uid })).toEqual({ pytania, wiersze: PO_ZAPISIE.slice(1) });
    expect(await przebieg(kroki, { uid, odpowiedz: 'nadpisz' })).toEqual({ pytania, wiersze: PO_ZAPISIE });
  });

  // Granica: po Koszu treść z A nie pochodzi od wczytanej na B, więc usunięcie innego pomiaru też nie jest pewne.
  it('A usunęło inny pomiar, ale nie znało poprawki z B: wraca bez pytania', async () => {
    expect((await przebieg('XODKaRa', { uid: true })).wiersze).toContainEqual(Y);
  });
});

describe('P-BRAMA-USUNIETY • inne drogi starszej treści do zapisu źródłowego', () => {
  // Aplikacja sprzed 16.12.2026 poprawiała wizytę bez śladu poprzedniej treści. Dwie takie poprawki nie dają konfliktu: wygrywa późniejsza.
  const BEZ_SLADU = { 'vilda_vault.js': win => {
    const kod = readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8'), z = '  Bses_pilnuj(session);\n  return written;';
    expect(kod.split(z)).toHaveLength(2);
    for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
    new Function('window', 'globalThis', kod.replace(z, () => '  Bses_pilnuj(session);\n  if (!pin) delete written._visitCorrection;\n  return written;'))(win, win);
  } };
  it.each(['XOEa', 'XODa'].flatMap(k => pola.map(([nazwa, uid]) => [k, nazwa, uid])))('starsza aplikacja, %s, pomiar %s: zostaje bez pytania', async (kroki, _, uid) => {
    expect(await przebieg(kroki, { uid, zrodla: BEZ_SLADU })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
  });

  // Okno na A, otwarte przed synchronizacją, oddaje starszą kopię całego zapisu. Zapisana jako następna poprawka udawałaby usunięcie pomiaru z B.
  it.each(pola)('okno na A otwarte przed synchronizacją nie zapisuje starszej kopii, pomiar %s zostaje', async (_, uid) => {
    let kopia, blad;
    const inne = { P: async d => { kopia = klon((await d.a.getPatient(d.patientId)).snapshots[0].payload); },
      S: async (d, s) => { notatka(kopia); blad = await d.a.updateSnapshotPayload(d.patientId, s, kopia, { preserveSavedAt: true }).catch(e => e.code); } };
    expect(await przebieg('PXObSa', { uid, inne })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
    expect(blad).toBe('VISIT_REVISION_CHANGED');
    // Bez zmian od otwarcia okna zapis działa jak dotąd.
    expect(await przebieg('XObPSa', { uid, inne })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
    expect(blad?.code ?? blad).not.toBe('VISIT_REVISION_CHANGED');
  });

  // „Scal kopię konta” na A z pliku sprzed poprawki, także gdy ten zapis jest właśnie w Koszu: wraca wtedy z niego starsza treść.
  it.each(['PXObIa', 'PXObKIa', 'PXObKaIa', 'PXOKaIa', 'PXOEKaIa'].flatMap(k => pola.map(([nazwa, uid]) => [k, nazwa, uid])))('kopia konta wczytana na A, %s, pomiar %s: zostaje bez pytania', async (kroki, _, uid) => {
    let plik;
    const inne = { P: async d => { plik = await d.a.exportVaultBackup(); }, I: d => d.a.mergeVaultBackup(plik, d.A.konto.haslo) };
    expect(await przebieg(kroki, { uid, inne })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
  });

  // Formularz otwarty w starszej wersji aplikacji (szkic po odświeżeniu) nie mówi, którą treść pokazuje.
  it('formularz bez identyfikatora wczytanej treści: usunięty pomiar wraca bez pytania', async () => {
    const inne = { Z: async (d, s, w, nowa) => { delete nowa.opcje.zrodloWizyty.versionId; } };
    expect(await przebieg('XObGa', { uid: true })).toMatchObject({ pytania: [['usuniety', ...X]] });
    expect(await przebieg('XOZbGa', { uid: true, inne })).toEqual({ pytania: [], wiersze: PO_ZAPISIE });
  });
});

// Drugi dowód: najnowsza wizyta powstała ze źródłowej i z wcześniejszej, która miała pomiar od pierwszego zapisu.
describe('P-BRAMA-USUNIETY • pomiar wpisany ponownie po dawnym usunięciu', () => {
  // Pierwsza wizyta ma dawny pomiar bez identyfikatora. Na A usunięto go w następnej (W), a na B wpisano go w niej ponownie (X). A, które tego
  // nie wie, zapisuje jeszcze jedną (N). Nikt nie usunął pomiaru z B.
  it.each(pola)('nowy pomiar %s o tych samych wartościach zostaje bez pytania', async (_, nowyUid) => {
    const d = await dwaUrzadzenia(p => { p.ghTherapyPoints = []; tabela(p).unshift({ ageMonths: 120, ageYears: 10, height: 127, weight: 24 }); });
    zegar(1); const v2 = await d.otworzNowa(d.a); usunX(v2.f); v2.f.visit.clinicalDateISO = v2.f.user.measuredAtISO = '2026-07-20';
    Object.assign(v2.f.user, { ageMonths: 7, height: 138.7, weight: 29.9 }); await v2.zapisz(); await d.sync(d.a, d.b);
    zegar(2); await d.popraw(d.b, p => { tabela(p).push({ ageMonths: 120, ageYears: 10, height: 127, weight: 24, ...(nowyUid && { uid: 'm-f-nowy' }) }); });
    zegar(3); const nowa = await d.otworzNowa(d.b);
    zegar(4); const v3 = await d.otworzNowa(d.a); v3.f.visit.clinicalDateISO = v3.f.user.measuredAtISO = '2026-08-20'; await v3.zapisz(); await d.sync(d.a, d.b);
    zegar(5); await nowa.zapisz();
    expect(d.pytania.b.flat().map(i => i.rodzaj)).not.toContain('usuniety');
    expect(wiersze(await d.glowa(d.b))).toContainEqual(X);
  });
});
