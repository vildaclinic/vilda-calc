import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar, urzadzenie, wymiana } from '../support/flota-dziennika.mjs';
import { DZIEN, kartaZdarzen } from '../support/karta-zdarzen-otylosci.mjs';
import { punkt } from '../support/wizyta-listy-otylosci.mjs';
import { D, START, V1, dane, karta, notatki, nowaWizyta, pacjent, wizytaZ } from '../support/karta-wpisow-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 6, PR 6a (docs/OTYLOSC_ETAP6_USTALENIA.md): unieważnienie wpisu w dzienniku i w Karcie oraz blokady.
// PRODUKCYJNY dziennik i Karta, PRAWDZIWY sejf. „Dawny” to moduł sprzed etapu 4 — urządzenie jeszcze niezaktualizowane.
// Dane wyłącznie FIKCYJNE.
const DAWNY = readFileSync(new URL('../fixtures/otylosc-dziennik-przed-wizyta.js.txt', import.meta.url), 'utf8');
const oknoDawne = Object.create({});
new Function('window', DAWNY)(oknoDawne);
const S = oknoDawne.VildaDziennikOtylosci;

beforeEach(ustawZegar);
afterEach(() => vi.useRealTimers());

const OMYLKA = { kod: 'omylkowy' }, W1 = wizytaZ(V1);
const wpisZ = (stan, id) => D.wpisPoId(stan, id);
const stanU = async (U, pid, M = D) => M.zloz(await notatki(U, pid), [START]);
async function zapisz(U, pid, plan) {
  expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
  krok();
  await D.zapisz(pid, plan.wersje, { vault: U.vault });
  krok();
}
/** Pacjent z wpisem z gabinetu (`id`), na jednym urządzeniu. */
async function scena() {
  const { U, w, id } = await pacjent();
  return { U, w, pid: w.pid, id: id.gabinet, stan: () => stanU(U, w.pid) };
}
/** Wersje z notatek, bez sejfu: kilka urządzeń naraz to kilka planów z tego samego stanu. */
function wPamieci() {
  let n = [];
  const X = { stan: (M = D) => M.zloz(n, []), notatki: () => n, odwroc() { n = [...n].reverse(); },
    dopisz(...plany) {
      for (const p of plany) {
        expect(p.ok, JSON.stringify(p.bledy)).toBe(true);
        krok();
        const iso = new Date().toISOString();
        n = [...n, ...p.wersje.map((v) => ({ ...D.zakoduj('fikcyjny', v), createdAtISO: iso, updatedAtISO: iso }))];
      }
      krok();
      return X;
    } };
  const p = D.planNowego(X.stan(), 'fikcyjny', dane());
  X.id = p.entryId;
  return X.dopisz(p);
}
const plan = (X) => ({
  usun: () => D.planUsuniecia(X.stan(), 'fikcyjny', X.id), popraw: (nad, M = D) => M.planPoprawki(X.stan(M), 'fikcyjny', X.id, dane(nad)),
  uniewaznij: (p = OMYLKA) => D.planUniewaznienia(X.stan(), 'fikcyjny', X.id, p), przywroc: (M = D) => M.planPrzywrocenia(X.stan(M), 'fikcyjny', X.id),
  wybierz: (wersjaId, M = D) => M.planRozstrzygniecia(X.stan(M), 'fikcyjny', X.id, wersjaId),
});
const opisz = (X) => { const x = wpisZ(X.stan(), X.id); return [x.stan, x.uniewaznienie && x.uniewaznienie.kod]; };

describe('przyczyna w notatce', () => {
  it('zapis: trzy przyczyny, opis tylko przy innej; bez przyczyny albo opisu nie ma planu', () => {
    expect(D.PRZYCZYNY).toEqual({ omylkowy: 'Wpis omyłkowy', zdublowany: 'Wpis zdublowany', inna: 'Inna przyczyna' });
    expect(D.przyczynaZapisu({ kod: 'zdublowany', opis: 'pomijany' })).toEqual({ ok: true, przyczyna: { kod: 'zdublowany', opis: '' } });
    expect(D.przyczynaZapisu({ kod: 'inna', opis: '  Fikcyjny powód ' })).toEqual({ ok: true, przyczyna: { kod: 'inna', opis: 'Fikcyjny powód' } });
    for (const zla of [null, {}, { kod: 'nieznana' }, { kod: 'toString' }]) expect(D.przyczynaZapisu(zla)).toEqual({ ok: false, bledy: ['przyczyna'] });
    expect(D.przyczynaZapisu({ kod: 'inna', opis: ' ' })).toEqual({ ok: false, bledy: ['opis'] });
    const X = wPamieci();
    expect([plan(X).uniewaznij(null).bledy, plan(X).uniewaznij({ kod: 'inna' }).bledy]).toEqual([['przyczyna'], ['opis']]);
  });

  it('`op` zostaje „wycofanie”, a przyczyna jest w tytule, treści i danych; opis z nową linią i z początkiem danych nie psuje odczytu', () => {
    for (const [p, opis] of [[OMYLKA, 'Wpis omyłkowy'], [{ kod: 'inna', opis: 'Fikcyjny\n{"vildaOtylosc":1} powód' }, 'Fikcyjny\n{"vildaOtylosc":1} powód']]) {
      const v = plan(wPamieci()).uniewaznij(p).wersje.at(-1), n = D.zakoduj('fikcyjny', v), o = D.odkoduj(n);
      expect([v.op, n.title.endsWith(' (unieważniony)'), n.body.startsWith('Unieważniony: ')]).toEqual(['wycofanie', true, true]);
      expect(n.body).toContain(`\nPrzyczyna: ${opis.replace('\n', ' ')}\n`);
      expect([o.nieczytelna, o.retracted, D.opisPrzyczyny(o.przyczyna)]).toEqual([undefined, true, opis]);
    }
  });

  it('zwykłe usunięcie i pozostałe wersje zapisują się tak samo jak przed etapem 6', () => {
    const X = wPamieci(), P = plan(X);
    const wersje = [D.planNowego(X.stan(), 'fikcyjny', dane({ comment: 'Fikcyjny\nkomentarz' })), P.popraw({ weight: 73 }), P.usun()].map((p) => p.wersje.at(-1));
    for (const v of wersje) expect(D.zakoduj('fikcyjny', v)).toEqual(S.zakoduj('fikcyjny', v));
  });

  it('nieznany kod z nowszej aplikacji to nadal unieważnienie; zły typ i przyczyna przy żywej wersji — nie', () => {
    const X = wPamieci(), n = D.zakoduj('fikcyjny', plan(X).uniewaznij().wersje.at(-1));
    const z = (przyczyna, nad = {}) => { const i = n.body.lastIndexOf('\n'); return D.odkoduj({ ...n, body: `${n.body.slice(0, i)}\n${JSON.stringify({ ...JSON.parse(n.body.slice(i + 1)), przyczyna, ...nad })}` }); };
    expect(z({ kod: 'przyszly', opis: 'Opis z nowszej' })).toMatchObject({ retracted: true, przyczyna: { kod: 'przyszly', opis: 'Opis z nowszej' } });
    expect(D.opisPrzyczyny({ kod: 'przyszly', opis: '' })).toBe('');
    for (const zla of ['omylkowy', 7, [], { kod: 5 }, {}, null]) expect(z(zla)).toMatchObject({ retracted: true, przyczyna: null });
    expect(z(OMYLKA, { retracted: false }).przyczyna).toBeNull();
  });

  it('starsza aplikacja czyta unieważniony wpis jako usunięty, a przez synchronizację przyczyna przechodzi bez zmian', async () => {
    const { U: A, w, pid, id } = await scena(), B = await urzadzenie('B');
    await zapisz(A, pid, D.planUniewaznienia(await stanU(A, pid), pid, id, { kod: 'inna', opis: 'Fikcyjny powód' }, { wizyta: w.wizyta }));
    await wymiana([A, B]);
    const dawny = S.zloz(await notatki(B, pid), [START]);
    expect([S.wpisPoId(dawny, id).stan, dawny.nieczytelne.length]).toEqual(['usuniety', 0]);
    expect(wpisZ(await stanU(B, pid), id).uniewaznienie).toMatchObject({ kod: 'inna', opis: 'Fikcyjny powód', dzienISO: expect.stringMatching(/^2026-11-/) });
    // Ten sam numer notatki z inną przyczyną: sejf odmawia, pierwsza treść zostaje.
    const v = D.odkoduj((await notatki(A, pid)).find((n) => D.odkoduj(n).przyczyna));
    await expect(D.zapisz(pid, [{ ...v, przyczyna: OMYLKA }], { vault: A.vault })).rejects.toThrow();
    expect(wpisZ(await stanU(A, pid), id).uniewaznienie.opis).toBe('Fikcyjny powód');
  });
});

describe('stan „unieważniony” ze wszystkich wersji', () => {
  it('późniejsze zwykłe usunięcie z drugiego urządzenia go nie znosi, w każdej kolejności notatek', () => {
    for (const najpierw of ['uniewaznij', 'usun']) {
      const X = wPamieci(), P = plan(X), oba = { uniewaznij: P.uniewaznij(), usun: P.usun() };
      X.dopisz(oba[najpierw], oba[najpierw === 'usun' ? 'uniewaznij' : 'usun']);
      expect(opisz(X)).toEqual(['usuniety', 'omylkowy']);
      X.odwroc();
      expect(opisz(X)).toEqual(['usuniety', 'omylkowy']);
      expect(P.przywroc()).toMatchObject({ ok: false, bledy: ['uniewazniony'] });
    }
  });

  it('równoległa poprawka: dwie wersje i wpis zostaje na listach; usunięta wersja do wyboru to ta z przyczyną', () => {
    const X = wPamieci(), P = plan(X), [u, z, p] = [P.uniewaznij(), P.usun(), P.popraw({ weight: 73.2 })];
    X.dopisz(u, z, p);
    const wpis = wpisZ(X.stan(), X.id);
    expect([wpis.stan, wpis.uniewaznienie, X.stan().punkty.length]).toEqual(['konflikt', null, 1]);
    const wybor = D.doWyboru(wpis).sort((a, b) => b.retracted - a.retracted); // zapisane w tej samej chwili: kolejność dowolna
    expect(wybor.map((v) => [v.retracted, !!v.przyczyna])).toEqual([[true, true], [false, false]]);
    expect(wybor.every((v) => wpis.liscie.includes(v))).toBe(true);
    expect(D.roznice(wybor)).toBe('jedna unieważniona, druga 73,2 kg');
  });

  it('wybór żywej wersji znosi unieważnienie (DO2 f): późniejsze zwykłe usunięcie jest zwykłe, a ponowne unieważnienie działa', () => {
    const X = wPamieci(), P = plan(X), [u, p] = [P.uniewaznij(), P.popraw({ weight: 73.2 })];
    X.dopisz(u, p);
    X.dopisz(P.wybierz(p.wersje.at(-1).id));
    expect(opisz(X)).toEqual(['ok', null]);
    X.dopisz(P.usun());
    expect([opisz(X), P.przywroc().ok]).toEqual([['usuniety', null], true]);
    X.dopisz(P.przywroc()).dopisz(P.uniewaznij({ kod: 'zdublowany' }));
    expect(opisz(X)).toEqual(['usuniety', 'zdublowany']);
  });

  it('wybór unieważnionej wersji: nadal unieważniony, także gdy wybrała ją starsza aplikacja, która przyczyny nie zna', () => {
    for (const M of [D, S]) {
      const X = wPamieci(), P = plan(X), [u, p] = [P.uniewaznij(), P.popraw({ weight: 73.2 })];
      X.dopisz(u, p);
      const wybor = P.wybierz(u.wersje.at(-1).id, M);
      expect(!!wybor.wersje.at(-1).przyczyna).toBe(M === D);
      X.dopisz(wybor);
      expect(opisz(X)).toEqual(['usuniety', 'omylkowy']);
    }
  });

  it('starsza aplikacja przywróciła wpis: jest żywy i widoczny, a po następnym usunięciu znów unieważniony', () => {
    const X = wPamieci(), P = plan(X);
    X.dopisz(P.uniewaznij()).dopisz(P.przywroc(S));
    expect([opisz(X), X.stan().punkty.length]).toEqual([['ok', null], 1]);
    X.dopisz(P.usun());
    expect(opisz(X)).toEqual(['usuniety', 'omylkowy']);
  });

  it('powtórka unieważniona w osobnym wierszu, potem dołączona: nie unieważnia wpisu; unieważnienie, które objęło oba, obowiązuje', () => {
    /** Wpis i jego powtórka z dawnej listy, dołączona do niego. */
    const zPowtorka = () => {
      const X = wPamieci(), kopia = D.planMigracji({ niezmigrowane: [{ id: X.id, punkt: dane() }] }, 'fikcyjny');
      X.dopisz({ ok: true, wersje: kopia });
      X.kopia = kopia[0].id;
      return X;
    };
    const INNY = { dateISO: '2026-11-12', weight: 70 }, X = zPowtorka(), P = plan(X);
    // Powtórkę poprawiono na urządzeniu, które wpisu nie znało: stoi w osobnym wierszu.
    const v = D.planPoprawki(D.zloz(X.notatki().slice(1), []), 'fikcyjny', X.kopia, dane(INNY)).wersje.at(-1);
    X.dopisz({ ok: true, wersje: [{ ...v, parents: [X.kopia] }] });
    expect(X.stan().wpisy.map((x) => [x.entryId, x.stan])).toEqual(expect.arrayContaining([[X.id, 'ok'], [X.kopia, 'ok']]));
    X.dopisz(D.planUniewaznienia(X.stan(), 'fikcyjny', X.kopia, { kod: 'zdublowany' }));
    expect([opisz(X), wpisZ(X.stan(), X.kopia).uniewaznienie.kod]).toEqual([['ok', null], 'zdublowany']);
    X.dopisz(P.popraw(INNY));
    expect(wpisZ(X.stan(), X.id).powtorki).toHaveLength(1);
    X.dopisz(P.usun());
    expect([opisz(X), P.przywroc().ok]).toEqual([['usuniety', null], true]);
    // Jeden wiersz z dołączoną powtórką: unieważnienie dotyczy obu, także gdy wpis usunięto potem zwykle na drugim urządzeniu.
    const Y = zPowtorka(), Q = plan(Y), usun = Q.usun();
    expect(wpisZ(Y.stan(), Y.id).powtorki).toHaveLength(1);
    Y.dopisz(Q.uniewaznij(), usun);
    expect(opisz(Y)).toEqual(['usuniety', 'omylkowy']);
    // To samo na urządzeniu, które znało tylko powtórkę.
    const Z = zPowtorka(), sama = D.planUniewaznienia(D.zloz(Z.notatki().slice(1), []), 'fikcyjny', Z.kopia, OMYLKA), zwykle = plan(Z).usun();
    Z.dopisz(sama, zwykle);
    expect(opisz(Z)).toEqual(['usuniety', 'omylkowy']);
  });

  it('szczegóły wizyty: „Unieważniono: …” z przyczyną; zwykłe usunięcie bez zmian', () => {
    const X = wPamieci();
    X.dopisz(D.planUniewaznienia(X.stan(), 'fikcyjny', X.id, OMYLKA, { wizyta: W1 }));
    expect(D.pozycjeWizyty(X.notatki(), V1)).toEqual([{ entryId: X.id, rodzaj: 'uniewazniono', tytul: 'Unieważniono: Kontynuacja z 10.11.2026', tresc: 'Wpis omyłkowy' }]);
    const Y = wPamieci();
    Y.dopisz(D.planUsuniecia(Y.stan(), 'fikcyjny', Y.id, { wizyta: W1 }));
    expect(D.pozycjeWizyty(Y.notatki(), V1)).toEqual([{ entryId: Y.id, rodzaj: 'usunieto', tytul: 'Usunięto: Kontynuacja z 10.11.2026', tresc: '' }]);
  });
});

describe('blokady', () => {
  it('poprawka usuniętego i unieważnionego, przywrócenie unieważnionego: odmowa z kodem', () => {
    for (const [zrob, kod] of [['usun', 'usuniety'], ['uniewaznij', 'uniewazniony']]) {
      const X = wPamieci(), P = plan(X);
      X.dopisz(P[zrob]());
      expect(P.popraw({ weight: 70 })).toEqual({ ok: false, bledy: [kod] });
      expect(D.planDzialania(X.stan(), 'fikcyjny', { rodzaj: 'popraw', id: X.id, dane: dane() })).toEqual({ ok: false, bledy: [kod] });
      expect(P.uniewaznij()).toEqual({ ok: false, bledy: [kod] });
      expect(P.usun()).toEqual({ ok: false, bledy: ['brak-wpisu'] }); // jak dotąd: tak odpowiada monitorowi
      expect(P.przywroc().ok).toBe(kod === 'usuniety');
    }
  });

  it('nieświeży odczyt nie ożywia wpisu po cichu: powstają dwie wersje do wyboru', () => {
    const X = wPamieci(), P = plan(X), popraw = P.popraw({ weight: 70 });
    X.dopisz(P.uniewaznij(), popraw);
    expect(opisz(X)[0]).toBe('konflikt');
  });

  it('dawny punkt z listy: unieważnienie przenosi go do dziennika i wycofuje z przyczyną', () => {
    const p = D.planDzialania(D.zloz([], [START]), 'fikcyjny', { rodzaj: 'uniewaznij', id: START.id, przyczyna: OMYLKA });
    expect([p.ok, p.wersje.map((v) => [v.op, v.przyczyna?.kod])]).toEqual([true, [['migracja', undefined], ['wycofanie', 'omylkowy']]]);
    expect(D.planDzialania(D.zloz([], [START]), 'fikcyjny', { rodzaj: 'uniewaznij', id: START.id })).toEqual({ ok: false, bledy: ['przyczyna'] });
  });
});

describe('Karta', () => {
  const lista = async (k) => {
    if (!k.przycisk('Usunięte wpisy (1) ▴')) k.przycisk('Usunięte wpisy (1) ▾').click();
    await k.rysuj();
    return k.sekcja().querySelector('.vdo-item-deleted').textContent;
  };

  it('„Usunięte wpisy”: dzień i przyczyna zamiast „Przywróć”, w wizycie i poza nią; zwykłe usunięcie bez zmian', async () => {
    const { U, w, pid, id } = await scena();
    await zapisz(U, pid, D.planUniewaznienia(await stanU(U, pid), pid, id, OMYLKA, { wizyta: w.wizyta }));
    for (const gdzie of ['wizyta', 'bez', 'okno']) {
      const k = await karta(U, pid, gdzie, w.wizyta);
      expect(await lista(k)).toBe('10.11.2026 · Kontynuacja · 74,6 kg — unieważniono 18.11.2026 · Wpis omyłkowy');
      expect([k.przycisk('Przywróć'), k.przycisk('Cofnij')]).toEqual([undefined, undefined]);
    }
    const Y = await scena();
    await zapisz(Y.U, Y.pid, D.planUsuniecia(await Y.stan(), Y.pid, Y.id));
    const k = await karta(Y.U, Y.pid, 'wizyta', Y.w.wizyta);
    expect(await lista(k)).toBe('10.11.2026 · Kontynuacja · 74,6 kg — usunięto 18.11.2026Przywróć');
  });

  it('„Przywróć” z Karty narysowanej przed unieważnieniem: wpis nie wraca po cichu, są dwie wersje do wyboru', async () => {
    const { U, w, pid, id } = await scena();
    await zapisz(U, pid, D.planUsuniecia(await stanU(U, pid), pid, id));
    const k = await karta(U, pid, 'wizyta', w.wizyta);
    await lista(k);
    // Drugie urządzenie unieważniło ten sam wpis: jego wersja nie zna zwykłego usunięcia.
    const przed = (await notatki(U, pid)).filter((n) => !D.odkoduj(n).retracted);
    await zapisz(U, pid, D.planUniewaznienia(D.zloz(przed, [START]), pid, id, OMYLKA));
    k.przycisk('Przywróć').click();
    await vi.waitFor(() => expect(k.slad.some((x) => x[0] === 'odśwież')).toBe(true));
    const wpis = wpisZ(await stanU(U, pid), id);
    expect([wpis.stan, D.doWyboru(wpis).filter((v) => v.przyczyna).length]).toEqual(['konflikt', 1]);
  });

  it('„Cofnij” po usunięciu w Karcie znika, gdy drugie urządzenie ten sam wpis unieważniło', async () => {
    const { U, w, pid, id } = await scena(), k = await karta(U, pid, 'wizyta', w.wizyta), przed = await stanU(U, pid);
    k.usun('2026-11-10');
    await vi.waitFor(async () => expect(wpisZ(await stanU(U, pid), id).stan).toBe('usuniety'));
    await k.rysuj();
    expect(k.przycisk('Cofnij')).toBeDefined();
    await zapisz(U, pid, D.planUniewaznienia(przed, pid, id, OMYLKA));
    await k.rysuj();
    expect(k.przycisk('Cofnij')).toBeUndefined();
  });

  it('„Wybierz wersję”: stan i przyczyna przy unieważnionej, kreska przy drugiej; bez przyczyny okno jak dotąd', async () => {
    const { U, w, pid, id } = await scena(), s = await stanU(U, pid);
    const okno = async (usuniecie) => {
      await zapisz(U, pid, usuniecie);
      const k = await karta(U, pid, 'bez', w.wizyta);
      k.doc.documentElement.querySelectorAll('button').find((b) => /^Wybierz wersję/.test(b.textContent)).click();
      return k.dialog().textContent;
    };
    await zapisz(U, pid, D.planPoprawki(s, pid, id, dane({ weight: 73.2 })));
    const zwykle = await okno(D.planUsuniecia(s, pid, id));
    expect([zwykle.includes('usunięty'), zwykle.includes('Przyczyna')]).toEqual([true, false]);
    const t = await okno(D.planUniewaznienia(s, pid, id, { kod: 'inna', opis: 'Fikcyjny powód' }));
    expect(t).toContain('unieważniony');
    expect(t.match(/Przyczyna/g)).toHaveLength(2);
    expect(t).toMatch(/Przyczyna:?\s*—/);
    expect(t).toMatch(/Przyczyna:?\s*Fikcyjny powód/);
  });
});

// Małe okno „Unieważnij” (PR 6c), włączone w PR 6d. Przełącznik UNIEWAZNIANIE_W_KARCIE = false przywraca „Edytuj w DocPro →”.
describe('okno „Unieważnij” w Karcie', () => {
  const SAX = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
  const WL = punkt('fikc-1', 'start', '2026-03-10', 80), KO = punkt('fikc-2', 'continue', '2026-06-10', 76), ZA = punkt('fikc-3', 'end', '2026-09-08', 75);
  const ZMIANA = [WL, { ...ZA, dateISO: '2026-06-10' }, punkt('fikc-4', 'start', '2026-06-10', 75, SAX)], KTO = 'Fikcyjna Lustrzana · Wegovy';
  const wlaczone = (lista, gdzie = 'edycja', inne = {}) => kartaZdarzen(gdzie, { lista, ...inne });
  const otworz = (X, nazwa) => {
    X.przyWpisie(`Unieważnij ${nazwa}`).click();
    return [...X.teksty('vdo-dialog-title'), ...X.teksty('vdo-dialog-sub'), ...X.okno().querySelectorAll('.vdo-male-t p').map((x) => x.textContent)];
  };
  const zaznacz = (X, kod) => { const r = X.pole(`vdoPrzyczyna-${kod}`); r.checked = true; r.dispatch('change'); };
  const zatwierdz = async (X) => { X.wOknie('Unieważnij').click(); await X.koniec(); };

  it('przełącznik wyłączony: „Edytuj w DocPro →” i żadnego okna; dziennik odmawia zapisu', async () => {
    expect((await kartaZdarzen('edycja', { lista: [WL] })).D.UNIEWAZNIANIE_W_KARCIE).toBe(true); // tak jest w aplikacji
    const X = await kartaZdarzen('edycja', { lista: [WL, KO], uniewaznianie: false });
    expect(X.D.UNIEWAZNIANIE_W_KARCIE).toBe(false);
    expect([X.akcje('2026-03-10').slice(0, 2), X.przyWpisie('Unieważnij Włączenie z 10.03.2026')]).toEqual([['Popraw', 'Edytuj w DocPro →'], undefined]);
    expect(X.karta.sekcja.textContent).not.toContain('Unieważnij');
  });

  it('nic niezaznaczone, fokus na tytule; bez przyczyny i bez opisu odmowa przy polu; „Wróć” niczego nie zapisuje', async () => {
    const X = await wlaczone([WL, KO]);
    expect(X.akcje('2026-03-10').slice(0, 2)).toEqual(['Popraw', 'Unieważnij']);
    expect(otworz(X, 'Włączenie z 10.03.2026')).toEqual(['Unieważnić Włączenie z 10.03.2026?', KTO, 'Bez Włączenia ocena leczenia się wstrzyma.', 'Tego nie można cofnąć.']);
    await vi.waitFor(() => expect(X.dom.activeElement.classList.contains('vdo-dialog-title')).toBe(true));
    expect([X.okno().querySelectorAll('.vdo-check').map((x) => x.textContent), X.okno().querySelectorAll('input').some((x) => x.checked), X.pola().includes('vdoPrzyczynaOpis')]).toEqual([['Wpis omyłkowy', 'Wpis zdublowany', 'Inna przyczyna'], false, false]);
    X.wOknie('Unieważnij').click();
    expect([X.bledy(), X.dom.activeElement.id]).toEqual(['Zaznacz przyczynę.', 'vdoPrzyczyna-omylkowy']);
    zaznacz(X, 'inna');
    expect([X.bledy(), X.pola().includes('vdoPrzyczynaOpis')]).toEqual(['', true]);
    X.wOknie('Unieważnij').click();
    expect([X.bledy(), X.dom.activeElement.id]).toEqual(['Opisz przyczynę.', 'vdoPrzyczynaOpis']);
    X.wOknie('Wróć').click();
    expect([X.okno(), (await notatki({ vault: X.prawdziwy }, X.pid)).map(X.D.odkoduj).filter((v) => v?.op === 'wycofanie').length]).toEqual([null, 0]);
  });

  it('przyczyna z opisem trafia do dziennika; bez „Cofnij” i „Przywróć”, listy pacjentów od razu', async () => {
    const X = await wlaczone([WL, KO, ZA]);
    expect(await X.leczony()).toBe(false);
    expect(otworz(X, 'Zakończenie z 08.09.2026')).toEqual(['Unieważnić Zakończenie z 08.09.2026?', KTO, 'Leczenie Wegovy będzie znowu aktywne.', 'Tego nie można cofnąć.']);
    zaznacz(X, 'inna'); X.wpisz({ vdoPrzyczynaOpis: '  Fikcyjny powód ' }); await zatwierdz(X);
    expect([X.okno(), X.komunikat(), X.cofnij(), await X.leczony()]).toEqual([null, 'Unieważniono Zakończenie z 08.09.2026.', null, true]);
    const wpis = (await X.stan()).wpisy.find((x) => x.uniewaznienie);
    expect(wpis.uniewaznienie).toMatchObject({ kod: 'inna', opis: 'Fikcyjny powód' });
    const [usuniety] = await X.usuniete();
    expect([usuniety[0].includes('unieważniono'), usuniety.join(' ').includes('Fikcyjny powód'), usuniety.includes('Przywróć')]).toEqual([true, true, false]);
  });

  it('Włączenie w zakończonym leczeniu: zdanie, że pomyłkę zmienia się przez „Popraw”', async () => {
    const X = await wlaczone([WL, KO, ZA]);
    expect(otworz(X, 'Włączenie z 10.03.2026').slice(2)).toEqual(['Bez Włączenia ocena leczenia się wstrzyma.', 'Błędną datę, masę lub dawkę zmień przez „Popraw”.', 'Tego nie można cofnąć.']);
  });

  it('zmiana leku bez dalszych wpisów: oba wpisy naraz; z dalszymi — samo Włączenie, a Zakończenie nieaktywne z powodem', async () => {
    const X = await wlaczone(ZMIANA);
    expect(otworz(X, 'Zakończenie z 10.06.2026')).toEqual(['Unieważnić zmianę leku z 10.06.2026?', 'Fikcyjna Lustrzana', 'Unieważni się Zakończenie Wegovy i Włączenie Saxendy.', 'Leczenie Wegovy będzie znowu aktywne.', 'Tego nie można cofnąć.']);
    zaznacz(X, 'omylkowy'); await zatwierdz(X);
    expect([X.komunikat(), await X.wpisy(), await X.leczony('wegovy'), await X.leczony('saxenda')]).toEqual(['Unieważniono zmianę leku z 10.06.2026.', ['start 2026-03-10 80'], true, false]);
    const Y = await wlaczone([...ZMIANA, punkt('fikc-5', 'continue', '2026-09-08', 74, SAX)]);
    expect(otworz(Y, 'Włączenie z 10.06.2026')[0]).toBe('Unieważnić Włączenie z 10.06.2026?');
    Y.wOknie('Wróć').click();
    const zak = Y.przyWpisie('Unieważnij Zakończenie z 10.06.2026');
    expect(zak.getAttribute('aria-disabled')).toBe('true');
    zak.click();
    expect(Y.okno()).toBe(null);
  });

  it('rada „Najpierw unieważnij Włączenie…” tylko wtedy, gdy potem Zakończenie naprawdę da się unieważnić', async () => {
    const powod = (X, dzien) => {
      const b = X.przyWpisie(`Unieważnij Zakończenie z ${dzien}`);
      return [b.getAttribute('aria-disabled') === 'true', X.karta.sekcja.textContent.match(/Najpierw unieważnij [^.]*\.|Po tym Zakończeniu jest następne leczenie[^.]*\./)?.[0]];
    };
    const NIE = [true, 'Po tym Zakończeniu jest następne leczenie, dlatego nie można go unieważnić.'];
    // Ten sam lek włączony ponownie tego samego dnia: to nie zmiana leku, więc wpisy unieważnia się po kolei.
    const X = await wlaczone([WL, { ...ZA, dateISO: '2026-06-10' }, punkt('fikc-4', 'start', '2026-06-10', 75)]);
    expect(powod(X, '10.06.2026')).toEqual([true, 'Najpierw unieważnij Włączenie Wegovy z tego dnia.']);
    otworz(X, 'Włączenie z 10.06.2026'); zaznacz(X, 'omylkowy'); await zatwierdz(X);
    otworz(X, 'Zakończenie z 10.06.2026'); zaznacz(X, 'omylkowy'); await zatwierdz(X);
    expect(await X.wpisy()).toEqual(['start 2026-03-10 80']);
    // Dalsze wpisy nowego leku: samo unieważnienie Włączenia nie pomoże.
    expect(powod(await wlaczone([...ZMIANA, punkt('fikc-5', 'continue', '2026-09-08', 74, SAX)]), '10.06.2026')).toEqual(NIE);
    // Włączenie dodane w tej wizycie się usuwa, a nie unieważnia, więc rada „unieważnij” byłaby błędna.
    const Y = await wlaczone([WL, { ...ZA, dateISO: DZIEN }]);
    await Y.dopisz({ ...Y.D.normalizuj(punkt('fikc-4', 'start', DZIEN, 75, SAX)).dane, weightSource: 'gabinet', heightSource: 'gabinet' });
    expect(powod(Y, DZIEN.split('-').reverse().join('.'))).toEqual(NIE);
  });

  it('po niepewnym zapisie przyczyna zostaje zablokowana, a ponowienie niczego nie dubluje', async () => {
    const X = await wlaczone([WL, KO, ZA]);
    otworz(X, 'Zakończenie z 08.09.2026'); zaznacz(X, 'omylkowy');
    X.awaria.savePatientNoteOnce = async (f, ...a) => {
      await f(...a);
      X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); };
      throw new Error('fikcyjna awaria');
    };
    await zatwierdz(X);
    expect([X.pole('vdoPrzyczyna-omylkowy').disabled, X.wOknie('Spróbuj ponownie') !== undefined, X.wOknie('Zamknij') !== undefined]).toEqual([true, true, true]);
    delete X.awaria.savePatientNoteOnce; delete X.awaria.listPatientNotesForPatient;
    X.wOknie('Spróbuj ponownie').click(); await X.koniec();
    const wycofania = (await notatki({ vault: X.prawdziwy }, X.pid)).map(X.D.odkoduj).filter((v) => v?.op === 'wycofanie');
    expect([X.okno(), X.komunikat(), wycofania.length]).toEqual([null, 'Unieważniono Zakończenie z 08.09.2026.', 1]);
  });

  it('dodane w tej wizycie — „Usuń”, w starszej wizycie i w Karcie w oknie — bez przycisku', async () => {
    const X = await wlaczone([WL, KO]);
    await X.otworz('Zakończ leczenie'); X.zapisz(); await X.koniec();
    expect(X.akcje(DZIEN)).toEqual(['Popraw', 'Usuń']);
    for (const [gdzie, prezentacja] of [['starsza', 'gabinet'], ['edycja', 'okno']]) {
      const Y = await wlaczone([WL, KO], gdzie, { prezentacja });
      expect(Y.karta.sekcja.textContent).not.toContain('Unieważnij');
    }
  });
});
