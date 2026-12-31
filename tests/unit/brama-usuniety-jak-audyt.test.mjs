import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';

// Pomiar, którego nie ma w najnowszym zapisie, a formularz go ma. Gdy tamto urządzenie go tylko nie znało, okno nie pyta i pomiar zostaje, tak jak
// przed P-BRAMA-DWA-OKNA: ten układ idzie na dwóch sejfach, dzisiejszym i bez tej warstwy. O pomiar naprawdę usunięty okno pyta (P-SLAD-USUNIECIA).
// Dwa prawdziwe urządzenia PRO z synchronizacją, dane fikcyjne.
afterEach(koniec);
const T = p => p.advanced.data.measurements, X = [120, 127, 24];
const PELNE = [X, [126, 131.5, 26.5], [132, 134.9, 28], [138, 138, 29.5], [139, 138.7, 29.9]];
const dopisz = ([ageMonths, height, weight], uid) => p => { T(p).push({ ageMonths, ageYears: ageMonths / 12, height, weight, ...(uid && { uid }) }); };
const usun = miesiac => p => { p.advanced.data.measurements = T(p).filter(r => r.ageMonths !== miesiac); };
const notatka = p => { p.user.notatka = 'fikcyjna'; };

let bezChwili = false; // Pierwszy zapis jak w aplikacji sprzed 27.10.2026: bez chwili treści (_contentAtISO).
const kody = {};
const sejf = audyt => ({ 'vilda_vault.js': win => {
  kody[audyt] ||= (() => {
    const kod = readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8'), hak = 'return Bgw_ustaw(tresc, chwila,';
    const zrodlo = audyt ? restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(kod))))) : kod;
    expect(zrodlo.split(hak)).toHaveLength(2);
    return new Function('window', 'globalThis', zrodlo.replace(hak, () =>
      'if (window.__bezChwili()) { const dawna = {...tresc}; delete dawna._contentAtISO; delete dawna._pinnedState; delete dawna._visitCorrection; return dawna; }\n  ' + hak));
  })();
  win.__bezChwili = () => bezChwili;
  for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
  kody[audyt](win, win);
} });

// Kroki po kolei; wielka litera to praca, mała synchronizacja (a: z A do B, b: z B do A).
// X: B dopisuje pomiar do ostatniej wizyty; O: B otwiera z niej nową; N: A zapisuje następną wizytę bez wiedzy o pomiarze z B, jeśli go nie dostało;
// E: A poprawia notatkę; G: A usuwa pomiar X w wizycie, C: w Karcie, V: „Przywróć tę wersję” na A, D: A usuwa inny; W: A zapisuje następną i usuwa w niej X; K, R: A przenosi wersję do Kosza i przywraca;
// Y: B zapisuje dane pacjenta („Edytuj” w Karcie), więc ta sama wizyta ma drugą, nowszą wersję; k: B przenosi starszą wersję do Kosza, l: robi to A;
// P: A otwiera okno „+ Nowy pomiar” (kopia zapisu), S: zapisuje z niego starszy pomiar; J: A eksportuje kopię konta, I: wczytuje ją.
async function przebieg(kroki, { audyt = false, uid = true, odpowiedz = 'scal', dawna = false, bezZrodla = false, wFormularzu } = {}) {
  bezChwili = dawna;
  const d = await dwaUrzadzenia(p => { p.ghTherapyPoints = []; if (!uid) for (const r of T(p)) delete r.uid; }, 'pro', sejf(audyt));
  let minuta = 0; const dalej = () => zegar(++minuta), pid = d.patientId;
  d.odpowiadaj(odpowiedz);
  const wizyta = async (v, dzien, mies, wzrost, masa) => {
    const n = await d.otworzNowa(v);
    n.f.visit.clinicalDateISO = n.f.user.measuredAtISO = dzien; Object.assign(n.f.user, { ageMonths: mies, height: wzrost, weight: masa });
    return n;
  };
  dalej(); await (await wizyta(d.a, '2026-07-20', 7, 138.7, 29.9)).zapisz(); await d.sync(d.a, d.b);
  bezChwili = false;
  const s = (await d.ostatnia(d.a)).snapshotId;
  let nowa, okno, kopia, odmowa = null;
  const krok = {
    X: () => d.popraw(d.b, dopisz(X, uid && 'm-f-nowy')),
    O: async () => { nowa = await wizyta(d.b, '2026-09-20', 9, 139.6, 30.2); if (bezZrodla) { delete nowa.opcje.zrodloWizyty; delete nowa.opcje.firstVisit; } },
    N: async () => (await wizyta(d.a, '2026-08-20', 8, 139.1, 30.05)).zapisz(),
    W: async () => { const n = await wizyta(d.a, '2026-08-20', 8, 139.1, 30.05); usun(120)(n.f); await n.zapisz(); },
    E: () => d.popraw(d.a, notatka), G: () => d.popraw(d.a, usun(120)), D: () => d.popraw(d.a, usun(132)),
    C: async () => { const x = T(await d.glowa(d.a)).find(r => r.ageMonths === 120);
      await d.a.deleteMeasurementRow(pid, { key: '120|127.00|24.00', uid: x.uid || null, dateISO: null }); },
    V: () => d.a.restoreSnapshotAsNew(pid, s),
    K: () => d.a.moveSnapshotToTrash(pid, s), R: () => d.a.restoreTrashedSnapshot(pid, s),
    k: () => d.b.moveSnapshotToTrash(pid, s), l: () => d.a.moveSnapshotToTrash(pid, s),
    Y: async () => { const p = klon((await d.b.getPatient(pid)).snapshots[0].payload); delete p._visitCorrection; p.contact = { phone: '000' };
      await d.b.savePatient(p, { patientId: pid, dedup: false, baseSnapshotId: s }); },
    P: async () => { okno = klon((await d.a.getPatient(pid)).snapshots[0].payload); expect('_contentAtISO' in okno).toBe(!dawna); },
    S: async () => { dopisz([115, 124.4, 22.2], 'm-f-starszy')(okno); odmowa = await d.a.updateSnapshotPayload(pid, s, okno, { preserveSavedAt: true }).then(() => null, e => e.code); },
    J: async () => { kopia = await d.a.exportVaultBackup(); }, I: () => d.a.mergeVaultBackup(kopia, d.A.konto.haslo),
    a: () => d.sync(d.a, d.b), b: () => d.sync(d.b, d.a),
  };
  for (const k of kroki) { dalej(); await krok[k](); }
  wFormularzu?.(nowa.f);
  dalej();
  const blad = await nowa.zapisz().then(() => null, e => e.code || e.message);
  const zapis = (await d.b.getPatientVisits(pid)).find(r => r.visitId === nowa.visitId)?.payload;
  const wynik = { pytania: d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.height, i.pomiar.weight]), blad, odmowa,
    wiersze: zapis && T(zapis).map(r => [r.ageMonths, r.height, r.weight]).sort((a, b) => a[0] - b[0]) };
  await koniec();
  return wynik;
}
// Ten sam wynik na obu sejfach po każdej odpowiedzi. Zwraca wynik po „Przyjmij dane z bazy”.
async function jakNaAudyt(kroki, opcje) {
  let przyjete;
  for (const odpowiedz of ['scal', 'nadpisz', 'okno bez odpowiedzi']) {
    const dzis = await przebieg(kroki, { ...opcje, odpowiedz });
    expect([odpowiedz, dzis]).toEqual([odpowiedz, await przebieg(kroki, { ...opcje, odpowiedz, audyt: true })]);
    przyjete ||= dzis;
  }
  return przyjete;
}
// Pomiar usunięty na A: okno pyta tylko o niego. Znika po „Przyjmij dane z bazy”, a po każdej innej odpowiedzi zostaje.
async function pytaOUsuniety(kroki, opcje, pomiar = X, wZapisie = pomiar) {
  for (const odpowiedz of ['scal', 'nadpisz', 'okno bez odpowiedzi']) {
    const inne = PELNE.filter(r => r[0] !== pomiar[0]), x = await przebieg(kroki, { ...opcje, odpowiedz });
    expect([odpowiedz, x]).toEqual([odpowiedz, { pytania: [['usuniety', ...pomiar]], blad: null, odmowa: null,
      wiersze: odpowiedz === 'scal' ? inne : [...inne, wZapisie].sort((a, b) => a[0] - b[0]) }]);
  }
}
const pola = [['z identyfikatorem', true], ['bez identyfikatora', false]];
const uklady = lista => lista.flatMap(([opis, kroki]) => pola.map(([nazwa, uid]) => [opis, nazwa, kroki, uid]));

describe('PRO • pomiar usunięty gdzie indziej: okno pyta (P-SLAD-USUNIECIA)', () => {
  it.each(uklady([
    ['w wizycie na drugim urządzeniu', 'XObGa'],
    ['w Karcie na drugim urządzeniu', 'XObCa'],
    ['a potem wizyta z drugiego urządzenia przywrócona jako nowa wersja', 'XObGVa'],
    ['a potem wersja w Koszu i przywrócona', 'XObGKaRa'],
    ['po przywróceniu wersji z pomiarem z Kosza', 'XObKaRaGa'],
    ['dopiero w następnej wizycie', 'XObWa'],
    ['a potem zapisano następną wizytę', 'XObGNa'],
  ]))('%s, pomiar %s', (_, _nazwa, kroki, uid) => pytaOUsuniety(kroki, { uid }));

  // A nie znało pomiaru X i usunęło inny: pytanie jest tylko o ten usunięty.
  it.each(pola)('inny pomiar usunięty na urządzeniu, które nie znało poprawki, a wersję przywrócono z Kosza, pomiar %s', (_, uid) =>
    pytaOUsuniety('XODKaRa', { uid }, PELNE[2]));

  it.each(pola)('„Zapisz dane” poza nową wizytą, pomiar %s', (_, uid) => pytaOUsuniety('XObGa', { uid, bezZrodla: true }));

  it.each(pola)('pomiar %s poprawiony w formularzu zostaje z poprawką tylko bez zgody na usunięcie', (_, uid) =>
    pytaOUsuniety('XObGa', { uid, wFormularzu: f => { T(f).find(r => r.ageMonths === 120).weight = 25; } }, X, [120, 127, 25]));
});

describe('PRO • pomiar, którego nie ma w bazie, zostaje bez pytania, jak na audyt', () => {
  it.each(uklady([
    ['Kosz i „Przywróć” na urządzeniu, które pomiaru nie znało', 'XOKaRa'],
    ['tak samo, po poprawce notatki', 'XOEKaRa'],
    ['tak samo, poprawka po przywróceniu', 'XOKaREa'],
    ['kopia konta sprzed poprawki wczytana na drugim urządzeniu', 'JXObIa'],
  ]))('%s, pomiar %s', async (_, _nazwa, kroki, uid) => {
    expect(await jakNaAudyt(kroki, { uid })).toEqual({ pytania: [], blad: null, odmowa: null, wiersze: PELNE });
  });

  it.each(uklady([
    ['następna wizyta z urządzenia, które pomiaru nie znało', 'XONa'],
    // Drugi układ z ostatniej kontroli: dwie wersje jednej wizyty, starsza w Koszu.
    ['starsza wersja wizyty w Koszu na B, następna wizyta z A', 'XYkONa'],
    ['starsza wersja wizyty w Koszu po otwarciu formularza', 'XYONka'],
    ['starsza wersja wizyty w Koszu na A', 'XYONla'],
  ]))('%s, pomiar %s', async (_, _nazwa, kroki, uid) => {
    const { pytania, blad, wiersze } = await jakNaAudyt(kroki, { uid });
    expect([pytania, blad]).toEqual([[], null]);
    expect(wiersze.map(String)).toEqual(expect.arrayContaining(PELNE.map(String)));
  });

  // Starsza kopia zapisana z okna „+ Nowy pomiar” kasuje w bazie pomiar z drugiego urządzenia. Zapis nowej wizyty go przywraca.
  it.each([true, false].flatMap(dawna => pola.map(([nazwa, uid]) => [dawna ? 'dawny zapis bez _contentAtISO' : 'zwykły zapis', nazwa, dawna, uid])))(
    'okno „+ Nowy pomiar” otwarte przed synchronizacją, %s, pomiar %s', async (_, _nazwa, dawna, uid) => {
      const x = await jakNaAudyt('PXObSa', { uid, dawna });
      expect(x).toMatchObject({ pytania: [['dodany', 115, 124.4, 22.2]], blad: null, odmowa: null });
      expect(x.wiersze).toEqual([[115, 124.4, 22.2], ...PELNE]);
    });
});

// Jedno okno o pomiarze poprawionym w obu miejscach i o usuniętym: „Przyjmij dane z bazy” robi dokładnie to, co okno nazwało.
describe('PRO • pomiar poprawiony w obu miejscach i drugi usunięty gdzie indziej', () => {
  it.each(pola)('jedno okno nazywa oba, pomiar %s', async (_, uid) => {
    const d = await dwaUrzadzenia(p => { p.ghTherapyPoints = []; if (!uid) for (const r of T(p)) delete r.uid; dopisz(X, uid && 'm-f-nowy')(p); });
    zegar(1); const nowa = await d.otworzNowa(d.b);
    zegar(2); await d.popraw(d.a, p => { usun(120)(p); T(p).find(r => r.ageMonths === 126).weight = 26.9; });
    zegar(3); await d.sync(d.a, d.b); T(nowa.f).find(r => r.ageMonths === 126).weight = 27;
    zegar(4); await nowa.zapisz();
    expect(d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.weight])).toEqual([['zmieniony', 126, 26.9], ['usuniety', 120, 24]]);
    expect(T(await d.glowa(d.b)).map(r => [r.ageMonths, r.height, r.weight])).toEqual(expect.arrayContaining([[126, 131.5, 26.9], [132, 134.9, 28]]));
    expect(T(await d.glowa(d.b)).some(r => r.ageMonths === 120)).toBe(false);
  });
});
