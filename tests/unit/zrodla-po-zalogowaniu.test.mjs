import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Źródła DS i danych okołoporodowych w zimnym dokumencie (#1217).
//
// Klucz sejfu żyje tylko w pamięci dokumentu, więc pełna nawigacja zaczyna stronę zablokowaną
// i bez pacjenta karty: vilda:persist-restored i vilda:auth-hidden przychodzą, zanim karta zna
// pacjenta. Po zalogowaniu vilda_przerwana_praca.js ustawia pacjenta sesji karty i ogłasza
// vilda:tab-work-restored — bez vilda:patient-loaded. Na audyt pacjent był w karcie od początku
// dokumentu i oba źródła czytały rekord przy auth-hidden. Scenariusz w prawdziwej przeglądarce:
// e2e po-zalogowaniu-zrodla.spec.mjs.
//
// Testy wołają prawdziwe moduły na atrapie okna (dokument i okno jako EventTarget). Dane fikcyjne.

const PACJENT = 'pacjent-fikcyjny-po-zalogowaniu';
const REKORD = {
  name: 'Fikcyjny Dawid Zrodla',
  user: { sex: 'M' },
  clinical: { downSyndrome: true },
  perinatal: { gestationalWeeks: 38, gestationalDays: 0, birthWeightG: 2100, birthLengthCm: 48 },
};

function magazyn() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

const tura = () => new Promise((r) => { setTimeout(r, 0); });

/* Zimny dokument: sejf zablokowany, sesja karty bez pacjenta, wspólny sygnał źródeł. */
function zimneOkno() {
  const w = new EventTarget();
  Object.assign(w, { setTimeout, clearTimeout, debouncedUpdate: vi.fn() });
  w.document = new EventTarget();
  w.document.readyState = 'complete';
  w.sessionStorage = magazyn();
  let odblokowany = false;
  w.VildaVault = {
    odczyty: [],
    isUnlocked: () => odblokowany,
    odblokuj() { odblokowany = true; },
    getPatient(id) { this.odczyty.push(id); return Promise.resolve({ snapshots: [{ payload: REKORD }] }); },
  };
  loadBrowserScript('vilda_zrodla_pacjenta.js', w);
  return w;
}

const ZRODLA = [
  { plik: 'vilda_ds_source.js', stan: (w) => w.VildaPopulacjaPacjenta(), przed: 'OGOLNA', po: 'DS' },
  {
    plik: 'vilda_perinatal_source.js',
    stan: (w) => {
      const k = w.VildaPerinatalSource.zKartyPacjenta();
      return k ? `${k.weeks}+${k.days} tc, ${k.weight} g` : null;
    },
    przed: null,
    po: '38+0 tc, 2100 g',
  },
];

describe.each(ZRODLA)('$plik po zalogowaniu w zimnym dokumencie', ({ plik, stan, przed, po }) => {
  async function zalogowanyZOdtworzonaKarta() {
    const w = zimneOkno();
    loadBrowserScript(plik, w);
    await tura(); // odczyt startowy: sejf zablokowany, brak pacjenta
    w.document.dispatchEvent(new Event('vilda:persist-restored'));
    w.VildaVault.odblokuj();
    w.document.dispatchEvent(new Event('vilda:auth-hidden'));
    await tura();
    expect(w.VildaVault.odczyty).toEqual([]);
    expect(stan(w)).toBe(przed);
    // vilda_przerwana_praca.js: pacjent sesji karty, potem zdarzenie odtworzenia pracy karty.
    w.sessionStorage.setItem('vildaCurrentPatientId', PACJENT);
    w.document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: { userId: 'konto-fikcyjne' } }));
    await tura();
    return w;
  }

  it('vilda:tab-work-restored wczytuje rekord pacjenta odtworzonego w karcie', async () => {
    const w = await zalogowanyZOdtworzonaKarta();
    expect(w.VildaVault.odczyty).toEqual([PACJENT]);
    expect(stan(w)).toBe(po);
    await tura();
    expect(w.debouncedUpdate).toHaveBeenCalledTimes(1);
  });

  it('powtórzone zdarzenie czyta ten sam rekord i nie zamawia drugiego przeliczenia', async () => {
    const w = await zalogowanyZOdtworzonaKarta();
    await tura();
    w.document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: { userId: 'konto-fikcyjne' } }));
    await tura();
    await tura();
    expect(w.VildaVault.odczyty).toEqual([PACJENT, PACJENT]);
    expect(stan(w)).toBe(po);
    expect(w.debouncedUpdate).toHaveBeenCalledTimes(1);
  });

  it('zdarzenie bez pacjenta karty niczego nie czyta', async () => {
    const w = zimneOkno();
    loadBrowserScript(plik, w);
    await tura();
    w.VildaVault.odblokuj();
    w.document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: { userId: 'konto-fikcyjne' } }));
    await tura();
    expect(w.VildaVault.odczyty).toEqual([]);
    expect(stan(w)).toBe(przed);
  });
});
