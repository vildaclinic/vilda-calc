import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dziennikZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { szybka } from '../support/szybka-sciezka-sejf.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: „Szybka ścieżka” zapisuje listę leczenia z dziennika zamiast kopii z poprzedniej wizyty.
// Prawdziwy sejf, dziennik i zapis wizyty; dane wyłącznie FIKCYJNE.

const WEGOVY = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' }, BEZ_LEKU = { drug: '', substance: '' };
const punkt = (id, type, dateISO, weight, inne = {}) => ({ id, type, dateISO, ageYears: 13, ageMonths: 4, weight, height: 150, bmi: +(weight / 2.25).toFixed(1), dose: '1 mg / tydz.', ...WEGOVY, ...inne });
const START = punkt('dawny-start', 'start', '2026-01-10', 80), KONT = { ...punkt('', 'continue', '2026-06-10', 75), weightSource: 'gabinet', heightSource: 'gabinet' };
const opis = (l) => (l || []).map((p) => `${p.type} ${p.dateISO} ${p.weight}`);
const kopia = (x) => JSON.parse(JSON.stringify(x));
const przerwa = () => new Promise((r) => { setTimeout(r, 3); }); // sejf porządkuje zapisy według chwili zapisu

async function urzadzenie() {
  const d = await szybka();
  loadBrowserScript('vilda_cykle_leczenia.js', d.win);
  const D = d.win.VildaDziennikOtylosci, v = d.vault;
  Object.assign(d.draft.user, { dobISO: '2013-01-05', age: 13, ageMonths: 10 });
  d.wizyta = async (dzien, lista, pid, inne = {}) => {
    await przerwa();
    const r = await v.savePatient({ ...kopia(d.draft), visit: d.win.VildaVisitContext.create({ patientId: pid || null, clinicalDateISO: dzien }), obesityTherapyPoints: lista, ...inne }, pid ? { patientId: pid, dedup: false } : { dedup: false });
    await przerwa();
    return r.patientId;
  };
  d.stan = async (pid) => D.zloz(await v.listPatientNotesForPatient(pid), (await v.getNewestSnapshot(pid)).payload.obesityTherapyPoints || []);
  d.wykonaj = async (pid, plan) => { expect(plan.bledy || []).toEqual([]); await przerwa(); await D.zapisz(pid, plan.wersje, { vault: v }); await przerwa(); };
  d.dodaj = async (pid, dane) => d.wykonaj(pid, D.planNowego(await d.stan(pid), pid, dane));
  d.nowa = async (pid) => {
    expect(await d.save('2026-11-24', { choice: { patientId: pid } })).toMatchObject({ status: 'saved', patientId: pid });
    return (await v.getPatientVisits(pid)).find((w) => w.clinicalDateISO === '2026-11-24').payload;
  };
  return Object.assign(d, { D });
}

describe('lista leczenia otyłości w „Szybkiej ścieżce”', () => {
  it('nowa wizyta ma wpis dodany do dziennika po poprzedniej wizycie, a dawna wizyta zostaje bez zmian', async () => {
    const d = await urzadzenie(), pid = await d.wizyta('2026-10-01', [START]);
    await d.dodaj(pid, KONT);
    const [dawna] = kopia(await d.vault.getPatientVisits(pid));
    expect(opis((await d.nowa(pid)).obesityTherapyPoints)).toEqual(['start 2026-01-10 80', 'continue 2026-06-10 75']);
    expect((await d.vault.getPatientVisits(pid)).find((w) => w.snapshotId === dawna.snapshotId)).toEqual(dawna);
  });

  it('wszystkie wpisy wycofane: lista jest pusta, kopia z poprzedniej wizyty nie wraca', async () => {
    const d = await urzadzenie(), pid = await d.wizyta('2026-10-01', [START]);
    await d.dodaj(pid, KONT);
    for (let i = 0; i < 2; i += 1) { const s = await d.stan(pid); await d.wykonaj(pid, d.D.planUsuniecia(s, pid, s.wpisy.find((x) => x.punkt).entryId)); }
    expect((await d.nowa(pid)).obesityTherapyPoints).toEqual([]);
  });

  it('najpóźniej zapisana wizyta nie jest tą z najpóźniejszą datą: dawne Zakończenie z późniejszej daty zostaje (L1)', async () => {
    const d = await urzadzenie(), pid = await d.wizyta('2026-10-01', [START, punkt('dawny-koniec', 'end', '2026-09-10', 70)]);
    await d.wizyta('2026-07-01', [START], pid);
    await d.dodaj(pid, KONT);
    expect(opis((await d.nowa(pid)).obesityTherapyPoints)).toEqual(['start 2026-01-10 80', 'continue 2026-06-10 75', 'end 2026-09-10 70']);
  });

  it('lek z „Ustaw” zostaje przy każdym punkcie (L4), a leczenie GH i bisfosfoniany przechodzą jak dotąd', async () => {
    const d = await urzadzenie(), inne = { ghTherapyPoints: [{ id: 'gh', ageMonths: 120 }], bisphosTherapyPoints: [{ id: 'bf', ageMonths: 121 }] };
    const pid = await d.wizyta('2026-09-01', [{ ...START, ...BEZ_LEKU }]);
    await d.dodaj(pid, { ...KONT, ...BEZ_LEKU });
    await d.wizyta('2026-10-01', (await d.stan(pid)).punkty.map((p) => ({ ...p, ...WEGOVY })), pid, inne);
    const p = await d.nowa(pid);
    expect(p.obesityTherapyPoints.map((x) => x.drug)).toEqual([WEGOVY.drug, WEGOVY.drug]);
    expect(p).toMatchObject(inne);
  });

  it.each(['listPatientNotesForPatient', 'getNewestSnapshot'])('nieudany odczyt (%s): wizyta zapisuje się z listą z poprzedniej', async (metoda) => {
    const d = await urzadzenie(), pid = await d.wizyta('2026-10-01', [START]);
    await d.dodaj(pid, KONT);
    const blad = vi.spyOn(d.vault, metoda).mockRejectedValueOnce(new Error('fikcyjny błąd'));
    const p = await d.nowa(pid);
    expect(blad).toHaveBeenCalled();
    expect(opis(p.obesityTherapyPoints)).toEqual(['start 2026-01-10 80']);
  });

  it('bez dziennika, bez modułu i z wyłączonym przełącznikiem: kopia z poprzedniej wizyty', async () => {
    for (const jak of ['bez dziennika', 'bez modułu', 'wyłączony']) {
      const d = await urzadzenie(), pid = await d.wizyta('2026-10-01', [START, { ...punkt('x', 'continue', '2026-02-10', 79), dodatek: 1 }]);
      if (jak !== 'bez dziennika') await d.dodaj(pid, KONT);
      if (jak === 'bez modułu') delete d.win.VildaDziennikOtylosci;
      if (jak === 'wyłączony') d.win.VildaDziennikOtylosci = dziennikZWylaczonaLista(d.win);
      const [dawna] = await d.vault.getPatientVisits(pid);
      expect((await d.nowa(pid)).obesityTherapyPoints, jak).toEqual(dawna.payload.obesityTherapyPoints);
    }
  });
});
