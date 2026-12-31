import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar, urzadzenie, wymiana } from '../support/flota-dziennika.mjs';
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
