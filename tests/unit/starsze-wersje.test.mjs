import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-STARSZE-WERSJE: porównanie starszej wersji kartoteki z obecną i przywracanie wybranych danych. Prawdziwy vilda_vault.js
// na magazynie w pamięci; „chmura” to ładunek exportSyncPayload scalany przez mergeSyncPayload. Dane wyłącznie FIKCYJNE.
function magazyn() {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, key: i => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
const magazyny = new WeakMap();
function urzadzenie() {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: magazyn(), sessionStorage: magazyn(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false }, AbortController
  };
  win.window = win; win.self = win; win.top = win;
  loadBrowserScript('vilda_crypto.js', win);
  win.VildaCrypto.KDF_ITERATIONS = 10000;
  loadBrowserScript('vilda_vault.js', win);
  loadBrowserScript('vilda_retention.js', win);
  const magazynKart = win.VildaVault.createInMemoryAdapter();
  win.VildaVault.setStorageAdapter(magazynKart);
  magazyny.set(win.VildaVault, magazynKart);
  return win.VildaVault;
}
const haslo = 'Starsze#Wersje!2026aa';
async function para() {
  const a = urzadzenie(), b = urzadzenie();
  await a.createUser(haslo, { label: 'dev1', iterations: 10000 });
  await b.importSyncCode(await a.exportSyncCode(haslo), haslo, { label: 'dev2' });
  return { a, b };
}
const chwila = () => new Promise(r => { setTimeout(r, 5); });
const kopia = async v => JSON.parse(JSON.stringify(await v.exportSyncPayload()));
const formularz = (nazwisko, dzien, masa) => ({
  name: nazwisko + ' Testowy', user: { lastName: nazwisko, firstName: 'Testowy', sex: 'M', age: 5, ageMonths: 6, height: 110, weight: masa, measuredAtISO: dzien },
  advanced: { data: { measurements: [] } }
});
async function karta(v, nazwisko) {
  const pierwsza = await v.savePatient(formularz(nazwisko, '2026-11-14', 19), { dedup: false });
  await chwila();
  await v.savePatient(formularz(nazwisko, '2026-12-14', 20), { patientId: pierwsza.patientId, dedup: false });
  await v.savePatientNote({ patientId: pierwsza.patientId, title: 'Morfologia', body: 'Bez odchyleń.', category: 'wynik-badania' });
  await chwila();
  return pierwsza.patientId;
}
const wizyty = async (v, id) => (await v.getPatientVisits(id)).map(x => [x.clinicalDateISO, x.payload.user.weight]);
async function usunWizyte(v, id, dzien) {
  const cel = (await v.getPatientVisits(id)).find(x => x.clinicalDateISO === dzien);
  await v.moveVisitToTrash(id, cel.visitId, { snapshotId: cel.snapshotId, revision: cel.revision, contentDigest: v.visitContentDigest(cel.payload) });
  await chwila();
}
async function poprawMase(v, id, dzien, masa) {
  const cel = (await v.getPatientVisits(id)).find(x => x.clinicalDateISO === dzien);
  await v.updateSnapshotPayload(id, cel.snapshotId, { ...cel.payload, user: { ...cel.payload.user, weight: masa } }, { preserveSavedAt: true });
  await chwila();
}
/** Wymiana w obie strony, jak dwie kolejne synchronizacje. */
async function wymien(a, b) {
  await b.mergeSyncPayload(await kopia(a)); await a.mergeSyncPayload(await kopia(b)); await b.mergeSyncPayload(await kopia(a));
}
const nic = { failed: [] };

describe('Starsza wersja kartoteki', () => {
  // Sejf dodaje do chwili usunięcia losowo do 1 s. Tu stale 1 ms, żeby kolejność zmian na dwóch urządzeniach była pewna.
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0); });
  afterEach(() => { vi.restoreAllMocks(); });
  it('bez zmian niczego nie zgłasza, a nowa karta jest tylko „dodana później”', async () => {
    const { a } = await para();
    await karta(a, 'Pierwszy');
    const dawna = await kopia(a);
    await karta(a, 'Drugi');
    expect(await a.compareOlderVersion(dawna)).toEqual({ cards: [], visits: [], changed: [], notes: [], changedNotes: [], details: [], plans: 0, same: 1, added: 1, unreadable: 0 });
  });

  it('przywraca usuniętą kartę z wizytami i notatką, także po synchronizacji z drugim urządzeniem', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Usuniety'), dawna = await kopia(a);
    await wymien(a, b);
    await a.removePatient(id);
    await wymien(a, b);
    const wynik = await a.compareOlderVersion(dawna);
    expect(wynik.cards.map(x => [x.patientId, x.name, x.similar, x.visits.map(y => y.date), x.notes.map(y => y.title)]))
      .toEqual([[id, 'Usuniety Testowy', false, ['2026-12-14', '2026-11-14'], ['Morfologia']]]);
    expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toEqual({ ...nic, cards: 1, visits: 0, changed: 0, notes: 0 });
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toEqual([['2026-12-14', 20], ['2026-11-14', 19]]);
      expect((await v.listPatientNotesForPatient(id)).map(x => x.title)).toEqual(['Morfologia']);
    }
    expect((await a.compareOlderVersion(dawna)).same).toBe(1);
  });

  it('przywraca jedną wizytę i notatkę w istniejącej karcie i zostawia nowsze dane', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Wizyta'), dawna = await kopia(a);
    await wymien(a, b);
    await usunWizyte(b, id, '2026-11-14');
    await b.removePatientNote((await b.listPatientNotesForPatient(id))[0].id);
    await b.savePatient(formularz('Wizyta', '2026-12-28', 21), { patientId: id, dedup: false });
    await wymien(a, b);
    const wynik = await a.compareOlderVersion(dawna);
    expect(wynik.visits.map(x => [x.name, x.date, x.sameDay])).toEqual([['Wizyta Testowy', '2026-11-14', false]]);
    expect(wynik.notes.map(x => x.title)).toEqual(['Morfologia']);
    expect(wynik.changed).toEqual([]);
    expect(await a.restoreOlderVersion(dawna, { visits: wynik.visits, notes: wynik.notes })).toEqual({ ...nic, cards: 0, visits: 1, changed: 0, notes: 1 });
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toEqual([['2026-12-28', 21], ['2026-12-14', 20], ['2026-11-14', 19]]);
      expect((await v.listPatientNotesForPatient(id)).map(x => x.title)).toEqual(['Morfologia']);
      expect((await v.getPatient(id)).header.name).toBe('Wizyta Testowy');
    }
  });

  it('starsza treść wizyty zastępuje obecną, a obecna zostaje w historii; na karcie jest jedna wizyta', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Zmieniony'), dawna = await kopia(a);
    await wymien(a, b);
    await poprawMase(b, id, '2026-12-14', 62);
    await wymien(a, b);
    const { changed } = await a.compareOlderVersion(dawna);
    expect(changed.map(x => [x.date, x.then.user.weight, x.now.user.weight, x.fixed])).toEqual([['2026-12-14', 20, 62, '']]);
    expect((await a.restoreOlderVersion(dawna, { changed })).changed).toBe(1);
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toEqual([['2026-12-14', 20], ['2026-11-14', 19]]);
      const historia = (await v.getPatientVisits(id))[0].payload._visitCorrection;
      expect(historia.history.map(x => x.payload.user.weight)).toEqual([62]);
      expect(historia.alternatives).toEqual([]);
    }
    expect((await a.compareOlderVersion(dawna)).same).toBe(1);
    // Następna zwykła poprawka działa dalej.
    await poprawMase(b, id, '2026-12-14', 20.5);
    await wymien(a, b);
    expect((await wizyty(a, id))[0]).toEqual(['2026-12-14', 20.5]);
  });

  it('nie nadpisuje wizyty zmienionej po obejrzeniu porównania', async () => {
    const { a } = await para();
    const id = await karta(a, 'Wyscig'), dawna = await kopia(a);
    await poprawMase(a, id, '2026-12-14', 62);
    const { changed } = await a.compareOlderVersion(dawna);
    await poprawMase(a, id, '2026-12-14', 63);
    const wynik = await a.restoreOlderVersion(dawna, { changed });
    expect([wynik.changed, wynik.failed.length]).toEqual([0, 1]);
    expect((await wizyty(a, id))[0]).toEqual(['2026-12-14', 63]);
  });

  it('zapis z tła w trakcie przywracania ponawia tylko tę kartę', async () => {
    const { a } = await para();
    const pierwsza = await karta(a, 'Alfa'), druga = await karta(a, 'Beta'), dawna = await kopia(a);
    await a.removePatient(pierwsza); await a.removePatient(druga);
    const adapter = magazyny.get(a), zapis = adapter.commitPatientImportForUser;
    let proby = 0;
    adapter.commitPatientImportForUser = function (...x) {
      if (++proby <= 2) return Promise.reject(Object.assign(new Error('Kartoteka zmieniła się podczas importu.'), { code: 'PATIENT_IMPORT_CHANGED' }));
      return zapis.apply(this, x);
    };
    expect(await a.restoreOlderVersion(dawna, { cards: [pierwsza, druga] })).toEqual({ ...nic, cards: 2, visits: 0, changed: 0, notes: 0 });
    expect(proby).toBe(4);
    adapter.commitPatientImportForUser = () => { proby++; return Promise.reject(Object.assign(new Error('Kartoteka zmieniła się podczas importu.'), { code: 'PATIENT_IMPORT_CHANGED' })); };
    await a.removePatient(druga); proby = 0;
    expect((await a.restoreOlderVersion(dawna, { cards: [druga] })).failed).toHaveLength(1);
    expect(proby).toBe(4);
  });

  it('kartę połączoną z inną uznaje za obecną, a nie usuniętą', async () => {
    const { a } = await para();
    const zostaje = await karta(a, 'Laczony'), znika = await karta(a, 'Laczony'), dawna = await kopia(a);
    await a.mergePatients(znika, zostaje);
    expect(await a.getPatient(znika)).toBeNull();
    const wynik = await a.compareOlderVersion(dawna);
    expect([wynik.cards, wynik.visits, wynik.notes]).toEqual([[], [], []]);
  });

  it('jedna karta, której nie da się przywrócić, nie zatrzymuje pozostałych', async () => {
    const { a } = await para();
    const pierwsza = await karta(a, 'Alfa'), druga = await karta(a, 'Beta'), dawna = await kopia(a);
    await a.removePatient(pierwsza); await a.removePatient(druga);
    dawna.patients.find(x => x.patientId === pierwsza).snapshots[0].payload.visit.patientId = 'obca';
    expect((await a.compareOlderVersion(dawna)).unreadable).toBe(1);
    const wynik = await a.restoreOlderVersion(dawna, { cards: [pierwsza, druga] });
    expect([wynik.cards, wynik.failed.map(x => x.name)]).toEqual([1, ['Alfa Testowy']]);
    expect(await a.getPatient(pierwsza)).toBeNull();
    expect(await wizyty(a, druga)).toHaveLength(2);
  });

  it('mówi o karcie o tym samym nazwisku i nie rusza jej', async () => {
    const { a } = await para();
    const dawnaKarta = await karta(a, 'Podobny'), dawna = await kopia(a);
    await a.removePatient(dawnaKarta);
    const nowa = await karta(a, 'Podobny');
    expect((await a.compareOlderVersion(dawna)).cards[0].similar).toBe(true);
    expect((await a.restoreOlderVersion(dawna, { cards: [dawnaKarta] })).cards).toBe(1);
    expect(await wizyty(a, nowa)).toHaveLength(2);
    expect(await wizyty(a, dawnaKarta)).toHaveLength(2);
  });

  it('w zmienionej notatce podaje obie dawki leku', async () => {
    const { a } = await para();
    const id = await karta(a, 'Lek'), lek = dose => ({ name: 'Fikcyjny lek', action: 'start', dose });
    const { id: idNotatki } = await a.savePatientNote({ patientId: id, title: 'Leczenie', body: 'Start.', category: 'treatment', medication: lek('10 mg') });
    const dawna = await kopia(a), notatka = (await a.listPatientNotesForPatient(id)).find(x => x.id === idNotatki);
    await a.savePatientNote({ ...notatka, medication: lek('20 mg') });
    const [zmiana] = (await a.compareOlderVersion(dawna)).changedNotes;
    expect([zmiana.then.data.medication.dose, zmiana.now.data.medication.dose]).toEqual(['10 mg', '20 mg']);
  });

  it('widzi zmianę odstępu powtarzanej notatki, a nie sam klucz badania', async () => {
    const { a } = await para();
    const id = await karta(a, 'Seria'), wynik = { test: 'TSH', value: '2 mIU/l' };
    const seria = await a.savePatientNote({ patientId: id, title: 'Seria', body: 'Podanie.', category: 'followup', dueDateISO: '2027-01-10', seriesId: 'seria-1', seriesRule: { stepDays: 7, horizonMonths: 3 } });
    const badanie = await a.savePatientNote({ patientId: id, title: 'TSH', body: 'Norma.', category: 'wynik-badania', labResult: wynik });
    const dawna = await kopia(a), notatki = await a.listPatientNotesForPatient(id), po = x => notatki.find(y => y.id === x.id);
    await a.savePatientNote({ ...po(seria), seriesRule: { stepDays: 28, horizonMonths: 3 } });
    await a.savePatientNote({ ...po(badanie), labResult: { ...wynik, testKey: 'tsh' } });
    const { changedNotes } = await a.compareOlderVersion(dawna);
    expect(changedNotes.map(x => [x.then.title, x.then.data.seriesRule.stepDays, x.now.data.seriesRule.stepDays])).toEqual([['Seria', 7, 28]]);
  });

  it('pokazuje notatkę ze zmienionym wiekiem pacjenta', async () => {
    const { a } = await para();
    const id = await karta(a, 'Wiek');
    const { id: idNotatki } = await a.savePatientNote({ patientId: id, title: 'IGF-1', body: 'Wynik.', category: 'wynik-badania', linkedAgeMonths: 66 });
    const dawna = await kopia(a), notatka = async () => (await a.listPatientNotesForPatient(id)).find(x => x.id === idNotatki);
    await a.savePatientNote({ ...(await notatka()), linkedAgeMonths: 66 });
    expect((await a.compareOlderVersion(dawna)).changedNotes).toEqual([]);
    for (const wiek of [72, null]) {
      await a.savePatientNote({ ...(await notatka()), linkedAgeMonths: wiek });
      expect((await a.compareOlderVersion(dawna)).changedNotes.map(x => [x.then.age, x.now.age])).toEqual([[66, wiek]]);
    }
  });

  it('zmienioną notatkę tylko pokazuje', async () => {
    const { a } = await para();
    const id = await karta(a, 'Notatka'), dawna = await kopia(a), [notatka] = await a.listPatientNotesForPatient(id);
    await a.savePatientNote({ ...notatka, body: 'Inna treść.' });
    const wynik = await a.compareOlderVersion(dawna);
    expect(wynik.changedNotes.map(x => [x.then.body, x.now.body])).toEqual([['Bez odchyleń.', 'Inna treść.']]);
    expect(wynik.notes).toEqual([]);
  });

  it.each([['poprawiona w miejscu', false], ['zapisana drugi raz', true]])('nowsza treść wizyty z Kosza nie przepada: %s', async (_, drugiZapis) => {
    const { a, b } = await para();
    const id = await karta(a, 'Kosz'), dawna = await kopia(a);
    if (drugiZapis) await a.savePatient(formularz('Kosz', '2026-12-14', 62), { patientId: id, dedup: false }); else await poprawMase(a, id, '2026-12-14', 62);
    await chwila();
    await usunWizyte(a, id, '2026-12-14');
    await wymien(a, b);
    const { visits } = await a.compareOlderVersion(dawna);
    expect(visits.map(x => [x.date, x.newer, x.fixed])).toEqual([['2026-12-14', true, '']]);
    expect(await a.restoreOlderVersion(dawna, { visits })).toEqual({ ...nic, cards: 0, visits: 1, changed: 0, notes: 0 });
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toEqual([['2026-12-14', 20], ['2026-11-14', 19]]);
      expect((await v.getPatientVisits(id))[0].payload._visitCorrection.history.map(x => x.payload.user.weight)).toEqual([62]);
      expect(await v.listTrashedVisits(id)).toEqual([]);
    }
  });

  it('usunięta karta wraca razem z nowszą treścią swojej wizyty z Kosza', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Calosc'), dawna = await kopia(a);
    await poprawMase(a, id, '2026-12-14', 62);
    await usunWizyte(a, id, '2026-12-14');
    await a.removePatient(id);
    await wymien(a, b);
    const { cards } = await a.compareOlderVersion(dawna);
    expect(cards[0].visits.map(x => [x.date, x.newer])).toEqual([['2026-12-14', true], ['2026-11-14', false]]);
    expect((await a.restoreOlderVersion(dawna, { cards: [id] })).cards).toBe(1);
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toEqual([['2026-12-14', 20], ['2026-11-14', 19]]);
      expect((await v.getPatientVisits(id))[0].payload._visitCorrection.history.map(x => x.payload.user.weight)).toEqual([62]);
    }
  });

  it('wizyta usunięta przed połączeniem kart albo po nim nie przywraca drugiej karty tej samej osoby', async () => {
    const { a } = await para();
    const zostaje = await karta(a, 'Polaczony'), znika = await karta(a, 'Polaczony'), dawna = await kopia(a);
    await usunWizyte(a, znika, '2026-11-14');
    await a.mergePatients(znika, zostaje);
    let wynik = await a.compareOlderVersion(dawna);
    expect([wynik.cards, wynik.visits.map(x => [x.date, x.fixed]), wynik.same]).toEqual([[], [['2026-11-14', 'moved']], 1]);
    for (;;) {
      const cel = (await a.getPatientVisits(zostaje))[0];
      if (!cel) break;
      await usunWizyte(a, zostaje, cel.clinicalDateISO);
    }
    wynik = await a.compareOlderVersion(dawna);
    expect(wynik.cards).toEqual([]);
    expect(wynik.visits.filter(x => x.fixed === 'moved').map(x => x.date).sort()).toEqual(['2026-11-14', '2026-12-14']);
    expect(wynik.same).toBe(0);
    expect((await a.restoreOlderVersion(dawna, { cards: [znika] })).failed).toHaveLength(1);
    expect(await a.getPatient(znika)).toBeNull();
  });

  it('przycięte kopie techniczne połączonej karty nie wyglądają na usuniętą kartę', async () => {
    const { a } = await para();
    const zostaje = await karta(a, 'Przyciety'), znika = await karta(a, 'Przyciety');
    for (let i = 1; i <= 26; i++) await a.savePatient(formularz('Przyciety', '2026-12-14', 20 + i / 10), { patientId: znika, dedup: false });
    await chwila();
    const dawna = await kopia(a);
    expect((await a.pruneSnapshotsForPatient(znika, { recentHours: 0 })).prunedCount).toBeGreaterThan(10);
    expect((await a.compareOlderVersion(dawna)).same).toBe(2);
    await a.mergePatients(znika, zostaje);
    const wynik = await a.compareOlderVersion(dawna);
    expect([wynik.cards, wynik.visits]).toEqual([[], []]);
  });

  it('widzi zmianę daty notatki i danych osobowych, a pomija różnice czysto techniczne', async () => {
    const { a } = await para();
    const id = await karta(a, 'Rozne'), notatka = await a.savePatientNote({ patientId: id, title: 'Kontrola', body: '', category: 'followup', clinicalDateISO: '2027-01-10' });
    await a.savePatient(formularz('Rozne', '2026-12-14', 20), { patientId: id, dedup: false });
    const dawna = await kopia(a);
    const [wizyta] = await a.getPatientVisits(id);
    await a.updateSnapshotPayload(id, wizyta.snapshotId, { ...wizyta.payload, user: { ...wizyta.payload.user, waist: null, hip: '' } }, { preserveSavedAt: true });
    expect((await a.compareOlderVersion(dawna)).same).toBe(1);
    await a.savePatientNote({ ...(await a.listPatientNotesForPatient(id)).find(x => x.id === notatka.id), clinicalDateISO: '2027-06-10' });
    await a.savePatient(formularz('Inaczej', '2026-12-30', 21), { patientId: id, dedup: false });
    const wynik = await a.compareOlderVersion(dawna);
    expect(wynik.changedNotes.map(x => [x.then.date, x.now.date])).toEqual([['2027-01-10', '2027-06-10']]);
    expect(wynik.details.map(x => x.then)).toEqual(['Rozne Testowy']);
    expect(wynik.same).toBe(0);
  });

  it('przywrócone dane nie znikają, gdy urządzenie, które je usunęło, ma spieszący się zegar', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Zegar'), inna = await karta(a, 'Notatka'), dawna = await kopia(a);
    await wymien(a, b);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 7_200_000 });
    try { await b.removePatient(id); await b.removePatientNote((await b.listPatientNotesForPatient(inna))[0].id); } finally { vi.useRealTimers(); }
    await wymien(a, b);
    const { notes } = await a.compareOlderVersion(dawna);
    expect(await a.restoreOlderVersion(dawna, { cards: [id], notes })).toEqual({ ...nic, cards: 1, visits: 0, changed: 0, notes: 1 });
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await wizyty(v, id)).toHaveLength(2);
      expect(await v.listPatientNotesForPatient(id)).toHaveLength(1);
      expect(await v.listPatientNotesForPatient(inna)).toHaveLength(1);
    }
  });

  it('starsza treść wizyty nie cofa danych osobowych pacjenta', async () => {
    const { a } = await para();
    const id = await karta(a, 'Panienskie'), dawna = await kopia(a);
    const [wizyta] = await a.getPatientVisits(id);
    await a.updateSnapshotPayload(id, wizyta.snapshotId, { ...wizyta.payload, name: 'Nowe Testowy', user: { ...wizyta.payload.user, lastName: 'Nowe', sex: 'F', dobISO: '2021-06-01', weight: 62 } }, { preserveSavedAt: true });
    const wynik = await a.compareOlderVersion(dawna);
    expect(wynik.details).toHaveLength(1);
    expect([wynik.changed[0].then.user.lastName, wynik.changed[0].then.user.weight]).toEqual(['Nowe', 20]);
    expect((await a.restoreOlderVersion(dawna, { changed: wynik.changed })).changed).toBe(1);
    const teraz = await a.getPatient(id), tresc = (await a.getPatientVisits(id))[0].payload;
    expect([teraz.header.name, tresc.user.weight, tresc.user.sex, tresc.user.dobISO]).toEqual(['Nowe Testowy', 20, 'F', '2021-06-01']);
    expect((await a.compareOlderVersion(dawna)).changed).toEqual([]);
  });

  it('zmiany w karcie po połączeniu pokazuje jako zmienione, a nie usunięte ani „bez zmian”', async () => {
    const { a } = await para();
    const zostaje = await karta(a, 'Razem'), znika = await karta(a, 'Razem'), dawna = await kopia(a);
    const notatka = (await a.listPatientNotesForPatient(znika))[0].id;
    await a.mergePatients(znika, zostaje);
    const cel = (await a.getPatientVisits(zostaje)).find(x => dawna.patients.find(y => y.patientId === znika).snapshots.some(y => y.snapshotId === x.snapshotId));
    for (let i = 1; i <= 26; i++) await a.savePatient({ ...cel.payload, user: { ...cel.payload.user, weight: 40 + i } }, { patientId: zostaje, dedup: false });
    await chwila();
    await a.pruneSnapshotsForPatient(zostaje, { recentHours: 0 });
    await a.savePatientNote({ ...(await a.listPatientNotesForPatient(zostaje)).find(x => x.id === notatka), body: 'Po połączeniu.' });
    const wynik = await a.compareOlderVersion(dawna);
    expect([wynik.cards, wynik.visits]).toEqual([[], []]);
    expect(wynik.changed.map(x => [x.fixed, x.now.user.weight])).toEqual([['moved', 66]]);
    expect(wynik.changedNotes.map(x => x.now.body)).toEqual(['Po połączeniu.']);
    expect(wynik.same).toBe(1);
  });

  it('przerwane porównanie kończy się od razu', async () => {
    const { a } = await para();
    await karta(a, 'Jeden'); await karta(a, 'Dwa');
    const dawna = await kopia(a), przerwanie = new AbortController();
    await expect(a.compareOlderVersion(dawna, { signal: przerwanie.signal, onProgress: () => przerwanie.abort() })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it.each(['z wersji', 'z Kosza'])('przywrócona najnowsza wizyta nie cofa danych osobowych karty (%s)', async (skad) => {
    const { a, b } = await para();
    const id = await karta(a, 'Panienskie'), dawna = await kopia(a);
    const wizytyPrzed = await a.getPatientVisits(id);
    const najnowsza = [...wizytyPrzed].sort((x, y) => (y.savedAtISO > x.savedAtISO ? 1 : -1))[0], druga = wizytyPrzed.find(x => x !== najnowsza);
    if (skad === 'z Kosza') await a.moveVisitToTrash(id, najnowsza.visitId, { snapshotId: najnowsza.snapshotId, revision: najnowsza.revision, contentDigest: a.visitContentDigest(najnowsza.payload) });
    else await a.deleteSnapshot(id, najnowsza.snapshotId);
    const osoba = { lastName: 'Nowe', sex: 'F', dobISO: '2021-06-01' };
    await a.updateSnapshotPayload(id, druga.snapshotId, { ...druga.payload, name: 'Nowe Testowy', user: { ...druga.payload.user, ...osoba } }, { preserveSavedAt: true });
    const { visits } = await a.compareOlderVersion(dawna);
    expect(visits).toHaveLength(1);
    expect(await a.restoreOlderVersion(dawna, { visits })).toEqual({ ...nic, visits: 1, changed: 0, notes: 0, cards: 0 });
    await wymien(a, b);
    for (const v of [a, b]) {
      const { header } = await v.getPatient(id), wrocila = (await v.getPatientVisits(id)).find(x => x.visitId === najnowsza.visitId).payload;
      expect([header.name, header.sex, header.dobISO]).toEqual(['Nowe Testowy', 'F', '2021-06-01']);
      expect([wrocila.user.age, wrocila.user.weight]).toEqual([najnowsza.payload.user.age, najnowsza.payload.user.weight]);
    }
    expect((await a.compareOlderVersion(dawna)).visits).toEqual([]);
  });

  it.each([['z wersji', 'commitPatientImportForUser'], ['z Kosza', 'commitVisitTrashForUser']])('wizyty zmienionej gdzie indziej w trakcie przywracania nie nadpisuje bez pokazania (%s)', async (skad, metoda) => {
    const { a } = await para();
    const id = await karta(a, 'Wyscig'), dawna = await kopia(a), adapter = magazyny.get(a), konto = (await a.listUsers())[0].userId;
    const cel = (await a.getPatientVisits(id)).find(x => x.clinicalDateISO === '2026-12-14');
    await poprawMase(a, id, '2026-12-14', 63);
    const obca = structuredClone(await adapter.getSnapshotForUser(konto, cel.snapshotId));
    await poprawMase(a, id, '2026-12-14', 20);
    if (skad === 'z Kosza') await usunWizyte(a, id, '2026-12-14'); else await a.deleteSnapshot(id, cel.snapshotId);
    const { visits } = await a.compareOlderVersion(dawna), zapis = adapter[metoda];
    expect(visits).toHaveLength(1);
    let raz = false;
    adapter[metoda] = async function (...x) {
      if (raz) return zapis.apply(this, x);
      raz = true;
      if (skad === 'z Kosza') { const wynik = await zapis.apply(this, x); await adapter.putSnapshotForUser(konto, obca); return wynik; }
      await adapter.putSnapshotForUser(konto, obca);
      return zapis.apply(this, x);
    };
    expect((await a.restoreOlderVersion(dawna, { visits })).failed).toHaveLength(1);
    expect(raz).toBe(true);
    expect(await wizyty(a, id)).toContainEqual(['2026-12-14', 63]);
  });

  it.each([['z wersji', 'commitPatientImportForUser'], ['z Kosza', 'commitVisitTrashForUser']])('danych osobowych poprawionych w trakcie przywracania nie cofa (%s)', async (skad, metoda) => {
    const { a } = await para();
    const id = await karta(a, 'Panienskie'), dawna = await kopia(a), adapter = magazyny.get(a), konto = (await a.listUsers())[0].userId;
    const dzien = async d => (await a.getPatientVisits(id)).find(x => x.clinicalDateISO === d);
    const starsza = await dzien('2026-11-14'), najnowsza = await dzien('2026-12-14'), nowe = p => ({ ...p, name: 'Nowe Testowy', user: { ...p.user, lastName: 'Nowe', sex: 'F' } });
    const przed = structuredClone(await adapter.getSnapshotForUser(konto, starsza.snapshotId));
    await a.updateSnapshotPayload(id, starsza.snapshotId, nowe(starsza.payload), { preserveSavedAt: true });
    const poprawiona = structuredClone(await adapter.getSnapshotForUser(konto, starsza.snapshotId));
    await adapter.putSnapshotForUser(konto, przed);
    if (skad === 'z Kosza') await usunWizyte(a, id, '2026-12-14'); else await a.deleteSnapshot(id, najnowsza.snapshotId);
    const { visits } = await a.compareOlderVersion(dawna), zapis = adapter[metoda];
    let raz = false;
    adapter[metoda] = async function (...x) {
      if (raz) return zapis.apply(this, x);
      raz = true;
      if (skad === 'z Kosza') { const wynik = await zapis.apply(this, x); await adapter.putSnapshotForUser(konto, poprawiona); return wynik; }
      await adapter.putSnapshotForUser(konto, poprawiona);
      return zapis.apply(this, x);
    };
    expect(await a.restoreOlderVersion(dawna, { visits })).toEqual({ ...nic, visits: 1, changed: 0, notes: 0, cards: 0 });
    expect(raz).toBe(true);
    const { header } = await a.getPatient(id);
    expect([header.name, header.sex]).toEqual(['Nowe Testowy', 'F']);
    expect(await wizyty(a, id)).toHaveLength(2);
  });

  const nowe = p => ({ ...p, name: 'Nowe Testowy', user: { ...p.user, lastName: 'Nowe', sex: 'F' } });
  const dzien = async (v, id, d) => (await v.getPatientVisits(id)).find(x => x.clinicalDateISO === d);
  const zmienDane = async (v, id, d) => { const w = await dzien(v, id, d); await v.updateSnapshotPayload(id, w.snapshotId, nowe(w.payload), { preserveSavedAt: true }); await chwila(); };
  const osoba = async (v, id) => { const { header } = await v.getPatient(id); return [header.name, header.sex]; };

  it('karta bez wizyt: przywrócona wizyta bierze dane z nagłówka, nie z dawnego zapisu technicznego', async () => {
    const { a, b } = await para();
    const { patientId: id } = await a.savePatient(formularz('Dawne', '2026-12-14', 20), { dedup: false });
    await chwila();
    const dawna = await kopia(a);
    await usunWizyte(a, id, '2026-12-14');
    const [w] = await a.listTrashedVisits(id);
    await a.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); await chwila();
    await zmienDane(a, id, '2026-12-14');
    await usunWizyte(a, id, '2026-12-14');
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    const { visits } = await a.compareOlderVersion(dawna);
    expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
    await wymien(a, b);
    for (const v of [a, b]) {
      expect(await osoba(v, id)).toEqual(['Nowe Testowy', 'F']);
      expect((await dzien(v, id, '2026-12-14')).payload.user).toMatchObject({ lastName: 'Nowe', weight: 20 });
    }
  });

  // Przywrócona karta ma dane osobowe z wybranej wersji. Jak nazywała się tuż przed usunięciem, nie jest nigdzie zapisane,
  // a w Koszu mogła zostać wizyta innej osoby, zapisana w tej karcie przez pomyłkę.
  const DOBA = 864e5;
  const inna = p => { const x = nowe(p); x.name = 'Obca Testowy'; x.user.lastName = 'Obca'; return x; };
  const zapisz = (a, id, dane) => a.savePatient(dane, { patientId: id, dedup: false });
  it.each([
    ['nowsze nazwisko w wizycie w Koszu', async (a, id) => { await zmienDane(a, id, '2026-12-14'); await usunWizyte(a, id, '2026-12-14'); }],
    ['wszystkie wizyty w Koszu, ostatnia z nowym nazwiskiem', async (a, id, d) => {
      await usunWizyte(a, id, '2026-12-14'); d(); await zmienDane(a, id, '2026-11-14'); await usunWizyte(a, id, '2026-11-14'); }],
    ['pomyłkowe dane innej osoby w wizycie z Kosza, wizyta zapisana od nowa', async (a, id, d) => {
      await zapisz(a, id, inna(formularz('Dawne', '2026-12-14', 60))); d(); await usunWizyte(a, id, '2026-12-14'); d();
      await zapisz(a, id, formularz('Dawne', '2026-12-14', 20)); }],
    ['wizyta innej osoby w Koszu, a wszystkie dawne wizyty też', async (a, id, d) => {
      await zapisz(a, id, formularz('Dawne', '2026-11-15', 19.5)); d(); await usunWizyte(a, id, '2026-11-14'); d();
      await usunWizyte(a, id, '2026-12-14'); d(); await zapisz(a, id, inna(formularz('Dawne', '2026-12-20', 60))); d(); await usunWizyte(a, id, '2026-12-20'); }],
    ['wyrzucony pojedynczy zapis z innym nazwiskiem', async (a, id, d) => {
      const { snapshotId } = await dzien(a, id, '2026-12-14'); await zmienDane(a, id, '2026-12-14'); d(); await a.moveSnapshotToTrash(id, snapshotId); }],
    ['przycięta kopia najnowszej wizyty', async (a, id, d) => {
      await zapisz(a, id, formularz('Dawne', '2026-12-14', 21)); d(3 * DOBA); await a.pruneSnapshotsForPatient(id); }],
    ['wygasły Kosz', async (a, id, d) => { await zmienDane(a, id, '2026-12-14'); await usunWizyte(a, id, '2026-12-14'); d(40 * DOBA); }]
  ])('cała karta wraca z danymi osobowymi z wybranej wersji: %s', async (_, zmiany) => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = (ms = 5000) => vi.setSystemTime(Date.now() + ms);
    try {
      const { patientId: id } = await a.savePatient(inna(formularz('Dawne', '2026-11-14', 19)), { dedup: false }); d();
      await zapisz(a, id, formularz('Dawne', '2026-12-14', 20)); d();
      const dawna = await kopia(a);
      expect(await osoba(a, id)).toEqual(['Dawne Testowy', 'M']);
      await zmiany(a, id, d); d();
      await a.removePatient(id); d();
      expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toMatchObject({ ...nic, cards: 1 }); d();
      await wymien(a, b);
      for (const v of [a, b]) {
        expect(await osoba(v, id)).toEqual(['Dawne Testowy', 'M']);
        expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 20]]);
        expect((await dzien(v, id, '2026-12-14')).payload.user).toMatchObject({ lastName: 'Dawne', sex: 'M' });
      }
      // Drugie przywrócenie nic już nie zmienia.
      const po = await wizyty(a, id); d();
      await a.restoreOlderVersion(dawna, { cards: [id] });
      expect([await osoba(a, id), await wizyty(a, id)]).toEqual([['Dawne Testowy', 'M'], po]);
    } finally { vi.useRealTimers(); }
  });

  it('cała karta: przypięta starsza kopia nie nadaje karcie nazwiska, gdy nowsza została przycięta', async () => {
    const { a } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = (ms = 5000) => vi.setSystemTime(Date.now() + ms);
    try {
      const { patientId: id, snapshotId } = await a.savePatient(formularz('Dawne', '2026-11-14', 19), { dedup: false });
      await a.setSnapshotPinned(id, snapshotId, true); d();
      const druga = await zapisz(a, id, nowe(formularz('Dawne', '2026-11-14', 20))); d();
      const dawna = await kopia(a);
      await zapisz(a, id, nowe(formularz('Dawne', '2026-11-14', 21))); d(3 * DOBA);
      await a.pruneSnapshotsForPatient(id);
      expect((await a.exportSyncPayload()).snapshotTombstones.map(x => x.snapshotId)).toContain(druga.snapshotId); d();
      await a.removePatient(id); d();
      expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toMatchObject({ ...nic, cards: 1 });
      expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    } finally { vi.useRealTimers(); }
  });

  it('przywrócona wizyta nie znika z kartą usuniętą wcześniej na drugim urządzeniu', async () => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    try {
      const id = await karta(a, 'Dawne'), dawna = await kopia(a);
      vi.setSystemTime(Date.now() + 5000);
      await usunWizyte(a, id, '2026-12-14'); await wymien(a, b);
      vi.setSystemTime(Date.now() + 33 * 864e5); await wymien(a, b);
      await b.removePatient(id);
      vi.setSystemTime(Date.now() + 3 * 3600e3);
      const { visits } = await a.compareOlderVersion(dawna);
      expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
      await wymien(a, b);
      for (const v of [a, b]) expect((await wizyty(v, id)).map(x => x[0]).sort()).toEqual(['2026-11-14', '2026-12-14']);
    } finally { vi.useRealTimers(); }
  });

  it('cała karta: dawne nazwisko ze starszej wizyty w Koszu nie wypiera obecnego', async () => {
    const { a } = await para();
    const id = await karta(a, 'Dawne');
    await zmienDane(a, id, '2026-12-14');
    const dawna = await kopia(a);
    await usunWizyte(a, id, '2026-11-14');
    await a.removePatient(id); await chwila();
    expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toMatchObject({ ...nic, cards: 1 });
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    expect((await dzien(a, id, '2026-11-14')).payload.user.lastName).toBe('Dawne');
  });

  it('przywrócona sama notatka nie znika z kartą usuniętą wcześniej na drugim urządzeniu', async () => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    try {
      const id = await karta(a, 'Dawne'), dawna = await kopia(a); d();
      const [notatka] = await a.listPatientNotesForPatient(id);
      await a.removePatientNote(notatka.id); d(); await wymien(a, b); d();
      await b.removePatient(id); d();
      const { notes } = await a.compareOlderVersion(dawna);
      expect(await a.restoreOlderVersion(dawna, { notes })).toMatchObject({ ...nic, notes: 1 }); d();
      await wymien(a, b);
      for (const v of [a, b]) {
        expect(await wizyty(v, id)).toHaveLength(2);
        expect((await v.listPatientNotesForPatient(id)).map(x => x.id)).toEqual([notatka.id]);
      }
    } finally { vi.useRealTimers(); }
  });

  it.each(['karta', 'wizyta'])('brak daty urodzenia i płci w karcie nie jest uzupełniany z innej wizyty (%s)', async co => {
    const { a } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    const bez = p => { const x = structuredClone(p); x.name = 'Nowe Testowy'; x.user.lastName = 'Nowe'; delete x.user.dobISO; delete x.user.sex; return x; };
    try {
      const pelne = formularz('Dawne', '2026-11-14', 19); pelne.user.dobISO = '2019-01-01';
      const { patientId: id } = await a.savePatient(pelne, { dedup: false }); d();
      await a.savePatient(bez(formularz('Dawne', '2026-12-14', 20)), { patientId: id, dedup: false }); d();
      const dawna = await kopia(a), dane = async () => { const { header: h } = await a.getPatient(id); return [h.name, h.sex, h.dobISO]; };
      expect(await dane()).toEqual(['Nowe Testowy', null, null]);
      if (co === 'karta') { await usunWizyte(a, id, '2026-12-14'); d(); await a.removePatient(id); d(); await a.restoreOlderVersion(dawna, { cards: [id] }); }
      else {
        await usunWizyte(a, id, '2026-11-14'); d(); await usunWizyte(a, id, '2026-12-14'); d();
        const { visits } = await a.compareOlderVersion(dawna);
        await a.restoreOlderVersion(dawna, { visits: visits.filter(x => x.date === '2026-11-14') });
      }
      expect(await dane()).toEqual(['Nowe Testowy', null, null]);
    } finally { vi.useRealTimers(); }
  });

  it('dawna treść wizyty nie cofa osoby przyjętej do bazy ani jej kontaktu', async () => {
    const { a } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-14T10:00:00Z') });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    try {
      const { patientId: id } = await a.saveExternalPatient({ firstName: 'Obca', lastName: 'Testowy', birthYear: 2015, contact: 'tel. 111' }); d();
      const dawna = await kopia(a), w = (await a.getPatientVisits(id))[0];
      await a.updateSnapshotPayload(id, w.snapshotId, { ...w.payload, contact: 'tel. 222', user: { ...w.payload.user, birthYear: 2016, weight: 33 } }, { preserveSavedAt: true }); d();
      const przywroc = async () => { const { changed } = await a.compareOlderVersion(dawna); expect(changed).toHaveLength(1); await a.restoreOlderVersion(dawna, { changed }); d(); };
      await przywroc();
      expect((await a.getPatient(id)).header).toMatchObject({ external: true, contact: 'tel. 222', birthYear: 2016 });
      const teraz = (await a.getPatientVisits(id))[0], { external: _e, contact: _c, ...reszta } = teraz.payload;
      await a.updateSnapshotPayload(id, teraz.snapshotId, { ...reszta, user: { ...reszta.user, dobISO: '2016-05-05', weight: 34 } }, { preserveSavedAt: true }); d();
      expect([(await a.listPatients()).length, (await a.listExternalPatients()).length]).toEqual([1, 0]);
      await przywroc();
      expect([(await a.listPatients()).length, (await a.listExternalPatients()).length]).toEqual([1, 0]);
    } finally { vi.useRealTimers(); }
  });

  it('cała karta: starsza wizyta nie jest zmieniana, gdy najnowsza wraca z Kosza', async () => {
    const { a, b } = await para();
    // Karta powstaje przed zatrzymaniem zegara: dwie wizyty zapisane w tej samej chwili nie miałyby kolejności.
    const id = await karta(a, 'Dawne');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    try {
      await zmienDane(a, id, '2026-12-14'); d(); await wymien(a, b); d();
      const dawna = await kopia(a);
      await poprawMase(b, id, '2026-11-14', 44); d();
      await usunWizyte(a, id, '2026-12-14'); d(); await a.removePatient(id); d();
      expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toMatchObject({ ...nic, cards: 1 }); d();
      expect((await dzien(a, id, '2026-11-14')).payload._visitCorrection).toBeUndefined();
      await wymien(a, b);
      for (const v of [a, b]) {
        expect(await osoba(v, id)).toEqual(['Nowe Testowy', 'F']);
        expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 44], ['2026-12-14', 20]]);
        expect((await dzien(v, id, '2026-11-14')).payload._visitCorrection?.alternatives || []).toEqual([]);
      }
    } finally { vi.useRealTimers(); }
  });

  it('cała karta: przerwany powrót z Kosza nie zostawia danych osobowych starszej wizyty', async () => {
    const { a } = await para();
    const id = await karta(a, 'Dawne'); await zmienDane(a, id, '2026-12-14');
    const dawna = await kopia(a), adapter = magazyny.get(a);
    await usunWizyte(a, id, '2026-12-14'); await a.removePatient(id); await chwila();
    const zapis = adapter.commitVisitTrashForUser;
    adapter.commitVisitTrashForUser = async () => { throw new Error('Zapis przerwany'); };
    expect((await a.restoreOlderVersion(dawna, { cards: [id] })).failed).toMatchObject([{ patientId: id, partial: true, message: 'Zapis przerwany' }]);
    adapter.commitVisitTrashForUser = zapis;
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    const { visits } = await a.compareOlderVersion(dawna);
    await a.restoreOlderVersion(dawna, { visits });
    expect([await osoba(a, id), (await wizyty(a, id)).length]).toEqual([['Nowe Testowy', 'F'], 2]);
  });

  it.each(['aplikacja zamknięta', 'dawna wizyta ze sporem korekt'])('cała karta: po przerwanym powrocie reszta wraca bez dawnych danych osobowych (%s)', async co => {
    const { a, b } = await para();
    const id = await karta(a, 'Dawne'); await zmienDane(a, id, '2026-12-14'); await wymien(a, b);
    if (co.includes('spor')) {
      await poprawMase(a, id, '2026-11-14', 31); await poprawMase(b, id, '2026-11-14', 32); await wymien(a, b);
      expect((await dzien(a, id, '2026-11-14')).payload._visitCorrection.alternatives).toHaveLength(1);
    }
    const dawna = await kopia(a), adapter = magazyny.get(a), { commitVisitTrashForUser: kosz, commitPatientImportForUser: zapis } = adapter;
    await usunWizyte(a, id, '2026-12-14'); await a.removePatient(id); await chwila();
    adapter.commitVisitTrashForUser = async () => {
      if (co.includes('zamknięta')) adapter.commitPatientImportForUser = async () => { throw new Error('Zamknięta'); };
      throw new Error('Zapis przerwany');
    };
    expect((await a.restoreOlderVersion(dawna, { cards: [id] })).failed).toMatchObject([{ patientId: id, partial: true, message: 'Zapis przerwany' }]);
    Object.assign(adapter, { commitVisitTrashForUser: kosz, commitPatientImportForUser: zapis });
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    const { visits } = await a.compareOlderVersion(dawna);
    expect(visits.map(x => x.date)).toEqual(['2026-12-14']);
    expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
    expect((await dzien(a, id, '2026-12-14')).payload.user.lastName).toBe('Nowe');
  });

  it.each([['wizyta', false], ['wizyta', true], ['karta', false]])('wizyta z Kosza nie wypiera poprawki, której to urządzenie jeszcze nie zna (%s, poprawka po usunięciu: %s)', async (co, po) => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    try {
      const { patientId: id } = await a.savePatient(formularz('Dawne', '2026-11-14', 19), { dedup: false }); d();
      await a.savePatient(formularz('Dawne', '2026-12-14', 20), { patientId: id, dedup: false }); d(); await wymien(a, b); d();
      const dawna = await kopia(a);
      if (!po) { await poprawMase(b, id, '2026-12-14', 44); d(); }
      await usunWizyte(a, id, '2026-12-14'); d();
      if (po) { await poprawMase(b, id, '2026-12-14', 44); d(); }
      if (co === 'karta') { await a.removePatient(id); d(); await a.restoreOlderVersion(dawna, { cards: [id] }); }
      else { const { visits } = await a.compareOlderVersion(dawna); await a.restoreOlderVersion(dawna, { visits }); }
      expect((await wizyty(a, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 20]]); d();
      await wymien(a, b);
      for (const v of [a, b]) {
        expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 44]]);
        expect(await v.listTrashedVisits(id)).toEqual([]);
      }
    } finally { vi.useRealTimers(); }
  });

  it.each([1, 2])('dane osobowe odebrane w chwili przywracania wizyty z Kosza zostają (odczyt %s)', async ktory => {
    const { a, b } = await para();
    const id = await karta(a, 'Dawne'), dawna = await kopia(a);
    await usunWizyte(a, id, '2026-12-14'); await wymien(a, b); await zmienDane(b, id, '2026-11-14');
    const zmiana = await kopia(b), { visits } = await a.compareOlderVersion(dawna);
    const adapter = magazyny.get(a), odczyt = adapter.getPatientForUser;
    let n = 0;
    // Zmiana z drugiego urządzenia wchodzi zaraz po odczytaniu karty, a przed odczytaniem jej wizyt.
    adapter.getPatientForUser = async function (...x) {
      const wynik = await odczyt.apply(this, x);
      if (++n === ktory) { adapter.getPatientForUser = odczyt; await a.mergeSyncPayload(zmiana); }
      return wynik;
    };
    expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
    expect(n).toBe(ktory);
    await wymien(a, b);
    for (const v of [a, b]) expect(await osoba(v, id)).toEqual(['Nowe Testowy', 'F']);
  });

  it.each([['a', 'wizyta'], ['b', 'wizyta'], ['a', 'karta']])('po synchronizacji przywrócona wizyta jest zwykłą wizytą (Kosz na %s, %s)', async (gdzie, co) => {
    const { a, b } = await para();
    const id = await karta(a), dawna = await kopia(a);
    await wymien(a, b); await usunWizyte(gdzie === 'a' ? a : b, id, '2026-12-14'); await wymien(a, b);
    if (co === 'karta') { await usunWizyte(a, id, '2026-11-14'); await a.removePatient(id); await wymien(a, b); await a.restoreOlderVersion(dawna, { cards: [id] }); }
    else { const { visits } = await a.compareOlderVersion(dawna); await a.restoreOlderVersion(dawna, { visits }); }
    await wymien(a, b); await wymien(a, b);
    for (const v of [a, b]) {
      const zapisy = await v.getPatientVisits(id);
      expect(zapisy).toHaveLength(2);
      expect(JSON.stringify(zapisy)).not.toContain('_visitTrashGroup');
    }
  });

  it.each([['przed', 'wizyta'], ['po', 'wizyta'], ['przed', 'karta'], ['przed', 'sama karta']])('starsza treść z Kosza drugiego urządzenia nie wypiera przywróconej (Kosz na B %s, %s)', async (kiedy, co) => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = () => vi.setSystemTime(Date.now() + 5000);
    try {
      const { patientId: id } = await a.savePatient(formularz('Dawne', '2026-11-14', 19), { dedup: false }); d();
      await a.savePatient(formularz('Dawne', '2026-12-14', 20), { patientId: id, dedup: false }); d(); await wymien(a, b); d();
      await poprawMase(a, id, '2026-12-14', 33); d();
      const dawna = await kopia(a);
      if (kiedy === 'przed') { await usunWizyte(b, id, '2026-12-14'); d(); }
      if (co !== 'sama karta') { await usunWizyte(a, id, '2026-12-14'); d(); }
      if (kiedy === 'po') { await usunWizyte(b, id, '2026-12-14'); d(); }
      if (co !== 'wizyta') { await a.removePatient(id); d(); await a.restoreOlderVersion(dawna, { cards: [id] }); }
      else { const { visits } = await a.compareOlderVersion(dawna); await a.restoreOlderVersion(dawna, { visits }); }
      d(); await wymien(a, b); d(); await wymien(a, b);
      for (const v of [a, b]) {
        expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 33]]);
        expect(JSON.stringify(await v.getPatientVisits(id))).not.toContain('_visitTrashGroup');
      }
    } finally { vi.useRealTimers(); }
  });

  it.each(['zwykłe', 'starsza wersja'])('przywrócona poprawka i niezależna poprawka z Kosza drugiego urządzenia zostają do porównania (%s)', async sposob => {
    const { a, b } = await para();
    const id = await karta(a); await wymien(a, b);
    await poprawMase(b, id, '2026-12-14', 33); await chwila();
    const dawna = await kopia(b);
    await poprawMase(a, id, '2026-12-14', 44); await chwila();
    await usunWizyte(a, id, '2026-12-14'); await usunWizyte(b, id, '2026-12-14');
    if (sposob === 'zwykłe') { const [w] = await b.listTrashedVisits(id); await b.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); }
    else { const { visits } = await b.compareOlderVersion(dawna); await b.restoreOlderVersion(dawna, { visits }); }
    await chwila(); await wymien(a, b); await wymien(a, b);
    for (const v of [a, b]) {
      const wizyta = (await v.getPatientVisits(id)).find(x => x.clinicalDateISO === '2026-12-14');
      expect([wizyta.payload.user.weight, wizyta.payload._visitCorrection.alternatives.map(x => x.payload.user.weight)]).toEqual([44, [33]]);
      expect(JSON.stringify(wizyta)).not.toContain('_visitTrashGroup');
      expect(await v.listTrashedVisits(id)).toEqual([]);
    }
  });

  it('wizyta z karty połączonej, której poprawka leży w Koszu drugiego urządzenia, nie zatrzymuje synchronizacji', async () => {
    const { a, b } = await para();
    const znika = await karta(a, 'Znika'), zostaje = await karta(a, 'Zostaje'); await wymien(a, b);
    await poprawMase(a, znika, '2026-12-14', 22); await chwila();
    await poprawMase(b, znika, '2026-12-14', 33); await chwila(); await usunWizyte(b, znika, '2026-12-14');
    await a.mergePatients(znika, zostaje); await chwila();
    const poprawiona = (await a.getPatientVisits(zostaje)).find(x => x.payload.user.weight === 22);
    await a.setSnapshotPinned(zostaje, poprawiona.snapshotId, true); await chwila();
    await wymien(a, b); await wymien(a, b);
    for (const v of [a, b]) {
      const wizyta = (await v.getPatientVisits(zostaje)).find(x => x.visitId === poprawiona.visitId);
      expect([wizyta.payload.user.weight, wizyta.payload._visitCorrection.alternatives.map(x => x.payload.user.weight)]).toEqual([33, [22]]);
    }
  });

  it.each([false, true])('ta sama poprawka z Kosza drugiego urządzenia nie cofa następnej (najpierw B: %s)', async najpierwB => {
    const { a, b } = await para();
    const id = await karta(a); await wymien(a, b);
    await poprawMase(a, id, '2026-12-14', 33); await chwila(); await poprawMase(a, id, '2026-12-14', 44); await chwila();
    await poprawMase(b, id, '2026-12-14', 33); await chwila(); await usunWizyte(b, id, '2026-12-14'); await usunWizyte(a, id, '2026-12-14');
    const [w] = await a.listTrashedVisits(id);
    await a.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); await chwila();
    if (najpierwB) await wymien(b, a); else await wymien(a, b);
    await wymien(a, b);
    for (const v of [a, b]) expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 44]]);
  });

  it.each([['taka sama', 33, [44, []]], ['inna', 35, [35, [44]]]])('późniejsza %s poprawka z przypięciem nie gubi poprawki z Kosza', async (opis, masa, wynik) => {
    const { a, b } = await para();
    const id = await karta(a); await wymien(a, b);
    await poprawMase(a, id, '2026-12-14', 33); await poprawMase(a, id, '2026-12-14', 44);
    await poprawMase(b, id, '2026-12-14', masa); await usunWizyte(a, id, '2026-12-14');
    const cel = (await b.getPatientVisits(id)).find(x => x.clinicalDateISO === '2026-12-14');
    await b.setSnapshotPinned(id, cel.snapshotId, true); await chwila();
    await wymien(a, b); await wymien(b, a);
    for (const v of [a, b]) {
      const wizyta = (await v.getPatientVisits(id)).find(x => x.clinicalDateISO === '2026-12-14');
      expect([wizyta.payload.user.weight, (wizyta.payload._visitCorrection.alternatives || []).map(x => x.payload.user.weight)]).toEqual(wynik);
      expect(wizyta.payload._visitTrashGroup).toBeUndefined();
    }
  });

  it('zwykłe przywrócenie z Kosza nie wypiera poprawki, której to urządzenie jeszcze nie zna', async () => {
    const { a, b } = await para();
    const id = await karta(a); await wymien(a, b);
    await poprawMase(b, id, '2026-12-14', 44); await chwila();
    await usunWizyte(a, id, '2026-12-14');
    const [w] = await a.listTrashedVisits(id);
    await a.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); await chwila();
    await wymien(a, b); await wymien(a, b);
    for (const v of [a, b]) {
      expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 44]]);
      expect(await v.listTrashedVisits(id)).toEqual([]);
      expect(JSON.stringify(await v.getPatientVisits(id))).not.toContain('_visitTrashGroup');
    }
  });

  it('wizyta po wygaśnięciu Kosza nie wypiera nowszej poprawki z drugiego urządzenia', async () => {
    const { a, b } = await para();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    const d = (ms = 5000) => vi.setSystemTime(Date.now() + ms);
    try {
      const id = await karta(a, 'Dawne'); await wymien(a, b); d();
      const dawna = await kopia(a);
      await usunWizyte(a, id, '2026-12-14'); d(); await poprawMase(b, id, '2026-12-14', 44); d(31 * DOBA);
      const { visits } = await a.compareOlderVersion(dawna);
      expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 }); d();
      await wymien(a, b);
      for (const v of [a, b]) expect((await wizyty(v, id)).sort()).toEqual([['2026-11-14', 19], ['2026-12-14', 44]]);
    } finally { vi.useRealTimers(); }
  });

  it('cała karta bez wizyt trafia na nowe urządzenie', async () => {
    const { a, b } = await para();
    const { patientId: id } = await a.savePatient(formularz('Pusta', '2026-12-14', 20), { dedup: false });
    await a.savePatientNote({ patientId: id, title: 'Morfologia', body: 'Bez odchyleń.', category: 'wynik-badania' }); await chwila();
    await usunWizyte(a, id, '2026-12-14');
    const dawna = await kopia(a);
    await a.removePatient(id); await chwila();
    expect(await a.restoreOlderVersion(dawna, { cards: [id] })).toMatchObject({ ...nic, cards: 1 });
    await wymien(a, b);
    for (const v of [a, b]) { expect((await osoba(v, id))[0]).toBe('Pusta Testowy'); expect(await v.listPatientNotesForPatient(id)).toHaveLength(1); }
  });

  it.each(['karta', 'wizyta'])('przywrócone dane nie wracają do Kosza przez dawne usunięcie z drugiego urządzenia (%s)', async co => {
    const { a, b } = await para();
    const id = await karta(a, 'Powrot'), dawna = await kopia(a);
    await wymien(a, b);
    await usunWizyte(a, id, '2026-12-14'); await wymien(a, b);
    const [w] = await b.listTrashedVisits(id);
    await b.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); await chwila();
    if (co === 'karta') await b.removePatient(id); else await b.deleteSnapshot(id, (await dzien(b, id, '2026-12-14')).snapshotId);
    await chwila();
    // Usunięcie dostaje chwilę do sekundy późniejszą od znanych; człowiek nie przywraca w tym samym ułamku sekundy.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10_000 });
    try {
      const { visits } = await b.compareOlderVersion(dawna);
      await b.restoreOlderVersion(dawna, co === 'karta' ? { cards: [id] } : { visits });
      await wymien(a, b);
      for (const v of [a, b]) expect((await wizyty(v, id)).map(x => x[0]).sort()).toEqual(['2026-11-14', '2026-12-14']);
    } finally { vi.useRealTimers(); }
  });

  it('przywrócona dawna treść nie wypiera nowszej poprawki z drugiego urządzenia', async () => {
    const { a, b } = await para();
    const id = await karta(a, 'Nowsza'), dawna = await kopia(a);
    await wymien(a, b);
    await poprawMase(b, id, '2026-12-14', 62);
    await a.removePatient(id); await chwila();
    await a.restoreOlderVersion(dawna, { cards: [id] });
    await wymien(a, b);
    for (const v of [a, b]) {
      const { payload } = await dzien(v, id, '2026-12-14');
      expect(payload.user.weight).toBe(62);
      expect(payload._visitCorrection?.alternatives || []).toEqual([]);
    }
  });

  it.each(['Kosz', 'bez Kosza'])('nierozstrzygnięty spór wraca z tymi samymi stronami (%s)', async droga => {
    const { a, b } = await para();
    const id = await karta(a, 'Spor');
    await poprawMase(a, id, '2026-12-14', 22); await wymien(a, b);
    await poprawMase(a, id, '2026-12-14', 30); await poprawMase(b, id, '2026-12-14', 40);
    await wymien(a, b);
    const strony = async v => { const { payload: p } = await dzien(v, id, '2026-12-14'); return [p, ...p._visitCorrection.alternatives.map(x => x.payload)].map(x => x.user.weight).sort(); };
    expect(await strony(a)).toEqual([30, 40]);
    const dawna = await kopia(a);
    if (droga === 'Kosz') await usunWizyte(a, id, '2026-12-14'); else await a.deleteSnapshot(id, (await dzien(a, id, '2026-12-14')).snapshotId);
    await zmienDane(a, id, '2026-11-14');
    const { visits } = await a.compareOlderVersion(dawna);
    expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
    await wymien(a, b);
    for (const v of [a, b]) { expect(await strony(v)).toEqual([30, 40]); expect(await osoba(v, id)).toEqual(['Nowe Testowy', 'F']); }
  });

  it('karta bez wizyt: przywrócenie samej notatki nie cofa danych osobowych', async () => {
    const { a } = await para();
    const { patientId: id } = await a.savePatient(formularz('Dawne', '2026-12-14', 20), { dedup: false });
    await a.savePatientNote({ patientId: id, title: 'Morfologia', body: 'Bez odchyleń.', category: 'wynik-badania' }); await chwila();
    const dawna = await kopia(a);
    await usunWizyte(a, id, '2026-12-14');
    const [w] = await a.listTrashedVisits(id);
    await a.restoreTrashedVisit(id, w.visitId, { trashId: w.trashId }); await chwila();
    await zmienDane(a, id, '2026-12-14');
    await usunWizyte(a, id, '2026-12-14');
    await a.removePatientNote((await a.listPatientNotesForPatient(id))[0].id); await chwila();
    const { notes } = await a.compareOlderVersion(dawna);
    expect(await a.restoreOlderVersion(dawna, { notes })).toMatchObject({ ...nic, notes: 1 });
    expect(await a.listPatientNotesForPatient(id)).toHaveLength(1);
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
  });

  it.each([['wygasły Kosz', true], ['wygasły Kosz', false], ['kopia w Koszu', true], ['kopia w Koszu', false], ['bez Kosza', true], ['bez Kosza', false]])(
    'urządzenie, które nadal ma wizytę, nie widzi sporu po jej przywróceniu (%s, wcześniejsza poprawka: %s)', async (droga, poprawka) => {
      const { a, b } = await para();
      const id = await karta(a, 'Linia');
      if (poprawka) await poprawMase(a, id, '2026-12-14', 22);
      const dawna = await kopia(a);
      await wymien(a, b);
      const cel = await dzien(a, id, '2026-12-14');
      if (droga === 'wygasły Kosz') await usunWizyte(a, id, '2026-12-14');
      else if (droga === 'kopia w Koszu') await a.moveSnapshotToTrash(id, cel.snapshotId);
      else await a.deleteSnapshot(id, cel.snapshotId);
      await zmienDane(a, id, '2026-11-14');
      if (droga === 'wygasły Kosz') vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 40 * 86400000 });
      try {
        const { visits } = await a.compareOlderVersion(dawna);
        expect(await a.restoreOlderVersion(dawna, { visits })).toMatchObject({ ...nic, visits: 1 });
        await wymien(a, b);
        for (const v of [a, b]) {
          const w = await dzien(v, id, '2026-12-14');
          expect(w.payload._visitCorrection?.alternatives || []).toEqual([]);
          expect([w.payload.name, w.payload.user.weight]).toEqual(['Nowe Testowy', poprawka ? 22 : 20]);
          expect(await osoba(v, id)).toEqual(['Nowe Testowy', 'F']);
        }
      } finally { vi.useRealTimers(); }
    });

  it.each(['drugi zapis się nie udał', 'wizyta zmieniona zaraz po powrocie'])('przerwane przywracanie z Kosza nie cofa danych osobowych (%s)', async co => {
    const { a } = await para();
    const id = await karta(a, 'Stare');
    await a.savePatient(formularz('Stare', '2026-12-20', 21), { patientId: id, dedup: false }); await chwila();
    const dawna = await kopia(a), adapter = magazyny.get(a), konto = (await a.listUsers())[0].userId;
    const jedna = await dzien(a, id, '2026-12-14');
    await poprawMase(a, id, '2026-12-14', 63);
    const obca = structuredClone(await adapter.getSnapshotForUser(konto, jedna.snapshotId));
    await poprawMase(a, id, '2026-12-14', 20);
    await usunWizyte(a, id, '2026-12-14'); await usunWizyte(a, id, '2026-12-20');
    await zmienDane(a, id, '2026-11-14');
    const { visits } = await a.compareOlderVersion(dawna), zapis = adapter.commitVisitTrashForUser;
    let n = 0;
    adapter.commitVisitTrashForUser = async function (...x) {
      n++;
      if (co.startsWith('drugi') && n === 2) throw new Error('Zapis przerwany');
      const wynik = await zapis.apply(this, x);
      if (!co.startsWith('drugi') && n === 2) await adapter.putSnapshotForUser(konto, obca);
      return wynik;
    };
    const wynik = await a.restoreOlderVersion(dawna, { visits });
    expect(wynik.failed).toMatchObject([{ patientId: id, partial: true }]);
    expect(await osoba(a, id)).toEqual(['Nowe Testowy', 'F']);
  });
});
