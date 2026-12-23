import { describe, expect, it } from 'vitest';
import {
  ZEGAR_START, idDawneMonitora, idDeterministyczne, utworzAtrapeMonitoraGh, zrodlo,
} from '../support/gh-monitor-atrapa.mjs';

// P-GH-NOWE-ID-MONITOR (2026-10-21). Monitor punktów terapii GH (gh_therapy_monitor.js) nadaje id nowemu punktowi z karty
// (He) i punktowi wstecznemu (ghAddRetroPoint) przez VildaGhPunkty.noweId() (vilda_gh_punkty.js, P-GH-NOWE-ID), a nie
// własnym String(Date.now() + Math.random()). Wszystkie drogi tworzenia punktu w ramce mają więc jeden licznik: punkty
// z karty i z formularza wstecznego w tej samej milisekundzie dostają różne id. Test idzie na PRAWDZIWYM monitorze
// i PRAWDZIWYM module w atrapie tests/support/gh-monitor-atrapa.mjs, która podaje swój zegar monitorowi i modułowi.
// Kontrola negatywna: kopia monitora z dawnym wzorem (replace) przy stojącym zegarze daje cztery razy to samo id. Przy
// stałym Math.random() atrapy dawny wzór powtarza id w każdej parze z tej samej milisekundy; w przeglądarce średnio raz
// na ok. 4000 par (P-GH-NOWE-ID). Wyniki kliniczne bez zmian. Dane wyłącznie FIKCYJNE.

const KARTA = { drug: 'Omnitrope 10 mg', weight: 32, perDayMg: 0.8, perWeekMg: 5.6 };
const WSTECZNY = {
  ghRetroType: 'continue', ghRetroProg: 'SNP', ghRetroDrug: 'Omnitrope 10 mg', ghRetroAge: '9', ghRetroAgeMonths: '6',
  ghRetroWeight: '32', ghRetroHeight: '133', ghRetroDose: '0.96',
};
// Miejsca nadania id w czytelnym monitorze po łatce i dawny wzór (monitor do wersji 59) w tym samym zapisie.
const ID_KARTY = 'const point = {\n        id: pointsApi.noweId(),';
const ID_WSTECZNEGO = 'pointsApi.punkt(pointsApi.noweId(), fields.pola)';
const DAWNE_ID_KARTY = 'const point = {\n        id: String(Date.now() + Math.random()),';
const DAWNE_ID_WSTECZNEGO = 'pointsApi.punkt(String(Date.now() + Math.random()), fields.pola)';

// Cztery nowe punkty na przemian: Włączenie z karty, Kontynuacja wsteczna, Kontynuacja z karty, Kontynuacja wsteczna.
// Kontynuacja z karty w innym wieku niż Włączenie (11 l. 3 mies.): od ZM 5 (2026-12-11) jeden punkt na wiek w latach
// i miesiącach — drugi punkt z karty w tym samym wieku (10 l. 3 mies. atrapy) monitor odrzuca.
const KARTA_KONTYNUACJI = { age: '11' };
function czteryPunkty(opcje = {}) {
  const atrapa = utworzAtrapeMonitoraGh({ ghTherapyCalc: KARTA, ...opcje });
  atrapa.dodajZKarty('start');
  atrapa.dodajWsteczny(WSTECZNY);
  atrapa.dodajZKarty('continue', KARTA_KONTYNUACJI);
  atrapa.dodajWsteczny({ ...WSTECZNY, ghRetroAge: '10', ghRetroAgeMonths: '0' });
  return atrapa;
}
const idListy = (atrapa) => atrapa.stan().okno.map((p) => p.id);

describe('P-GH-NOWE-ID-MONITOR: monitor GH nadaje id nowym punktom przez VildaGhPunkty.noweId()', () => {
  it('w monitorze: oba miejsca nadania id wołają pointsApi.noweId(), własnego wzoru id nie ma', () => {
    const tekst = zrodlo('gh_therapy_monitor.js');
    expect(tekst.split(ID_KARTY).length - 1).toBe(1);
    expect(tekst.split(ID_WSTECZNEGO).length - 1).toBe(1);
    expect(tekst).not.toContain('Math.random');
    // Od P-GH-DO-KARTY 5b (2026-12-22) odbiornik skoku ma własny plik, więc monitor nie czyta zegara wcale.
    expect(tekst.split('Date.now()').length - 1).toBe(0);
    // Oba odczyty zegara w odbiorniku (vilda_skok_docpro.js) dotyczą wyłącznie ważności zamiaru GH, nie id punktu:
    // czasu oczekiwania i zegara aktualnej odszyfrowanej dzierżawy. Transport
    // sprawdza ten sam pierwotny znacznik czasu przed wydaniem dzierżawy.
    const odbiornik = zrodlo('vilda_skok_docpro.js');
    expect(odbiornik).not.toContain('Math.random');
    expect(odbiornik.split('Date.now()').length - 1).toBe(2);
    const transport = zrodlo('vilda_ui_intents.js');
    expect(transport.split('GH_TTL = 60000').length - 1).toBe(1);
    expect(transport.split("function expired(kind, value) { return kind === 'gh-jump' && typeof value.ts === 'number' && Date.now() - value.ts > GH_TTL; }").length - 1).toBe(1);
    expect(transport.split("if (expired(kind, value)) { retire(owner, reservation, raw); return null; }").length - 1).toBe(1);
    expect(odbiornik.split('claim.transportLease = lease;\n      const intent = lease.value;\n      claim.intent = intent;').length - 1).toBe(1);
    expect(odbiornik.split("if (typeof intent.ts === 'number') {\n        claim.expiry = window.setTimeout(\n          function () {\n            ghJumpCancel(claim);\n          },\n          Math.max(0, Math.min(60000, 60000 - (Date.now() - intent.ts))),").length - 1).toBe(1);
    expect(odbiornik.split("if (intent && typeof intent.ts === 'number') {\n        claim.expiry = window.setTimeout(cancel, Math.max(0, Math.min(60000, 60000 - (Date.now() - intent.ts))));").length - 1).toBe(1);
  });

  it('k-ty nowy punkt (z karty albo wsteczny) ma id wydane w tej chwili przez noweId() modułu: idDeterministyczne(k)', () => {
    const atrapa = utworzAtrapeMonitoraGh({ ghTherapyCalc: KARTA });
    const api = atrapa.win.VildaGhPunkty;
    const wydane = [];
    atrapa.win.VildaGhPunkty = { ...api, noweId: () => { const id = api.noweId(); wydane.push(id); return id; } };

    atrapa.dodajZKarty('start');
    expect(wydane).toEqual([idDeterministyczne(0)]);
    atrapa.dodajWsteczny(WSTECZNY);
    atrapa.dodajZKarty('continue', KARTA_KONTYNUACJI);
    atrapa.dodajWsteczny({ ...WSTECZNY, ghRetroAge: '10', ghRetroAgeMonths: '0' });

    expect(wydane).toEqual([0, 1, 2, 3].map(idDeterministyczne));
    expect(idListy(atrapa)).toEqual(wydane);
    expect(atrapa.stan().modul.map((p) => p.id)).toEqual(wydane);
    // Postać z P-GH-NOWE-ID na zegarze atrapy: "<Date.now()>.<trzy cyfry>", start Math.floor(0,25 · 500) = 125.
    expect(ZEGAR_START).toBe(1767225600000);
    expect(wydane[0]).toBe('1767225600000.125');
    expect(wydane[3]).toBe('1767225603000.125');
    expect(atrapa.ostrzezenia).toEqual([]);
  });

  it('zegar stoi: cztery punkty w jednej milisekundzie, z karty i wsteczne na przemian — cztery różne, rosnące id; edycja i usunięcie trafiają w jeden punkt', () => {
    const atrapa = czteryPunkty({ krokZegara: 0 });
    const id = idListy(atrapa);

    expect(id).toEqual(['1767225600000.125', '1767225600000.126', '1767225600000.127', '1767225600000.128']);
    expect(new Set(atrapa.idWierszy())).toEqual(new Set(id));
    expect(atrapa.idWierszy()).toHaveLength(4);
    expect(atrapa.stan().modul.map((p) => p.id)).toEqual(id);

    // Edycja trzeciego punktu (Kontynuacja z karty): zmienia się tylko on.
    const przed = atrapa.stan().okno;
    atrapa.edytuj(id[2], { ghEditHeight: '139' }, 'continue');
    const poEdycji = atrapa.stan().okno;
    expect(poEdycji.map((p) => p.id)).toEqual(id);
    expect(poEdycji[2].height).toBe(139);
    expect([poEdycji[0], poEdycji[1], poEdycji[3]]).toEqual([przed[0], przed[1], przed[3]]);

    // Usunięcie drugiego punktu (Kontynuacja wsteczna) zostawia trzy pozostałe.
    atrapa.usun(id[1]);
    expect(idListy(atrapa)).toEqual([id[0], id[2], id[3]]);
    expect(atrapa.stan().modul.map((p) => p.id)).toEqual([id[0], id[2], id[3]]);
    expect(atrapa.ostrzezenia).toEqual([]);
  });

  it('kontrola negatywna: kopia monitora z dawnym wzorem przy stojącym zegarze — cztery razy to samo id; usunięcie jednego punktu zabrałoby wszystkie, więc od M 10 „Usuń” tylko pokazuje dymek', () => {
    const tekst = zrodlo('gh_therapy_monitor.js');
    const dawny = tekst.replace(ID_KARTY, () => DAWNE_ID_KARTY).replace(ID_WSTECZNEGO, () => DAWNE_ID_WSTECZNEGO);
    expect(dawny.split('pointsApi.noweId()').length - 1).toBe(0);

    const atrapa = czteryPunkty({ krokZegara: 0, zrodla: { 'gh_therapy_monitor.js': dawny } });
    const id = idListy(atrapa);
    expect(id).toEqual(Array(4).fill(idDawneMonitora(0)));
    expect(id[0]).toBe('1767225600000.25');

    // Dotąd filtr po String(id) zabierał wszystkie cztery punkty. Od M 10 (decyzja właściciela 2026-12-11, P-GH-NAPRAWA)
    // „Usuń” punktu z powtórzonym identyfikatorem jest nieaktywny z dymkiem: bez zapisu, lista bez zmian.
    const przed = atrapa.stan().okno;
    expect(atrapa.usun(id[1])).toEqual([]);
    expect(atrapa.stan().okno).toEqual(przed);
    expect(atrapa.stan().okno).toHaveLength(4);
  });
});
