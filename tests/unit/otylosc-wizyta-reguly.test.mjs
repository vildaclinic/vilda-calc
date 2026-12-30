import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { D, DATY, PID, SAXENDA, START, V1, V2, WEGOVY, dane, doKosza, dopisz, karta, notatki, nowaWizyta, pacjent, punkt, wizytaZ } from '../support/karta-wpisow-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR C (docs/OTYLOSC_DO_KARTY_PLAN.md, „Etap 4”): reguły wpisu w wizycie i sekcja „Wpisy leczenia”
// w trzech miejscach — otwarta wizyta w Gabinecie, Gabinet bez wizyty, Karta w oknie. PRODUKCYJNE moduły dziennika i karty,
// PRAWDZIWY sejf; atrapą są DOM oraz właściciel wizyty (stan i wiązanie). Dane wyłącznie FIKCYJNE.

const DZIEN = 86400e3;

beforeEach(ustawZegar);
afterEach(() => vi.useRealTimers());

/** Działanie w pamięci: dopisuje do `n` notatki, które zapisałby sejf. */
function N(n, rodzaj, id, wizyta, zmiany) {
  krok();
  const stan = D.zloz(n, []), o = { wizyta };
  const plan = rodzaj === 'przywroc' ? D.planPrzywrocenia(stan, PID, id, o) : D.planDzialania(stan, PID, { rodzaj, id, dane: dane(zmiany) }, o);
  expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
  plan.wersje.forEach((v) => n.unshift({ ...D.zakoduj(PID, v), createdAtISO: new Date().toISOString() }));
  return plan.entryId;
}
describe('pomiar wizyty we wpisie', () => {
  it('liczy się ostatnia wersja z pomiarem tej wizyty, dopóki wpis ma jej datę', () => {
    const n = [], id = N(n, 'dodaj', null, wizytaZ(V1, true));
    const wpis = () => D.wpisPoId(D.zloz(n, []), id);
    expect(D.pomiarWizytyWpisu(wpis(), V1).dane.weight).toBe(74.6);
    expect([D.pomiarWizytyWpisu(wpis(), V2), D.pomiarWizytyWpisu(wpis(), null), D.pomiarWizytyWpisu(null, V1)]).toEqual([null, null, null]);
    N(n, 'popraw', id, wizytaZ(V1, true), { weight: 74.1 });
    expect(D.pomiarWizytyWpisu(wpis(), V1).dane.weight).toBe(74.1);
    N(n, 'popraw', id, wizytaZ(V1), { weight: 74.1, comment: 'Fikcyjny' }); // bez pomiaru, ta sama data
    expect(D.pomiarWizytyWpisu(wpis(), V1).dane.weight).toBe(74.1);
    N(n, 'popraw', id, wizytaZ(V1), { weight: 76, dateISO: '2026-10-01' });
    expect(D.pomiarWizytyWpisu(wpis(), V1)).toBe(null);
  });

  it('drugi wpis z tej wizyty: pomija wskazany, usunięte, od pacjenta i mieszane; przywrócony blokuje znowu', () => {
    const n = [], id = N(n, 'dodaj', null, wizytaZ(V1, true));
    const jest = (pomijaj) => D.wpisZPomiaremWizyty(D.zloz(n, []), V1, pomijaj)?.entryId ?? null;
    expect([jest(), jest(id), D.wpisZPomiaremWizyty(D.zloz(n, []), V2), D.wpisZPomiaremWizyty(null, V1)]).toEqual([id, null, null, null]);
    N(n, 'usun', id, wizytaZ(V1));
    expect(jest()).toBe(null);
    expect(D.pomiarWizytyWpisu(D.wpisPoId(D.zloz(n, []), id), V1)).toBeTruthy(); // „Przywróć” wie, że to pomiar tej wizyty
    N(n, 'przywroc', id, wizytaZ(V1));
    expect(jest()).toBe(id);
    N(n, 'usun', id, wizytaZ(V1));
    N(n, 'dodaj', null, wizytaZ(V1, true), { heightSource: 'pacjent' });
    N(n, 'dodaj', null, wizytaZ(V1), { dateISO: '2026-10-20' });
    expect(jest()).toBe(null);
  });
});

describe('wpisDoPodpowiedzi — zmiana kliniczna: lek i dawka sprzed daty pomiaru', () => {
  const stan = (...punkty) => D.zloz([], punkty);
  const L = [START, punkt('b', '2026-06-17', { dose: '1,7 mg / tydz.' }), punkt('c', '2026-09-17', { dose: '2,4 mg / tydz.' })];
  const id = (s, data) => D.wpisDoPodpowiedzi(s, data)?.id ?? null;

  it.each([['', 'c'], ['2026-11-01', 'c'], ['2026-09-17', 'b'], ['2026-09-16', 'b'], ['2026-06-17', 'fikcyjny-1'], ['2026-05-10', 'fikcyjny-1'], ['2026-05-09', null]])(
    'data „%s” → %s', (data, oczekiwany) => expect(id(stan(...L), data)).toBe(oczekiwany));

  it('Włączenie z tego samego dnia, także po Zakończeniu poprzedniego leku tego dnia', () => {
    const s = stan(START, punkt('k', '2026-09-17', { type: 'end' }), punkt('w', '2026-09-17', { type: 'start', drug: SAXENDA, dose: '0,6 mg / dobę' }));
    expect(D.wpisDoPodpowiedzi(s, '2026-09-17')).toMatchObject({ id: 'w', drug: SAXENDA, dose: '0,6 mg / dobę' });
    expect(id(s, '2026-09-16')).toBe('fikcyjny-1');
  });

  it('dawny wpis bez daty liczy się tylko, gdy żaden z datą nie pasuje; pusty dziennik', () => {
    const bezDaty = punkt('x', '', { type: 'start' });
    expect([id(stan(bezDaty, L[1]), '2026-09-17'), id(stan(bezDaty), '2026-09-17'), id(stan(), '2026-09-17'), id(null, '')]).toEqual(['b', 'x', null, null]);
  });
});

it('punkt bez masy albo rodzaju: tylko do odczytu, plan i zapis go nie ruszają (DO14 d)', () => {
  const s = D.zloz([], [START, punkt('bez-masy', '2026-06-10', { weight: null }), { ...punkt('bez-rodzaju', '2026-07-10'), type: 'inny' }]);
  const wpis = (id) => s.wpisy.find((x) => x.punkt && x.punkt.id === id);
  expect(D.tylkoDoOdczytu(wpis('bez-masy'))).toBe(true);
  expect(D.tylkoDoOdczytu(wpis('fikcyjny-1'))).toBe(false);
  if (wpis('bez-rodzaju')) expect(D.tylkoDoOdczytu(wpis('bez-rodzaju'))).toBe(true);
  expect(D.tylkoDoOdczytu(null)).toBe(false);
  expect(D.planMigracji(s, PID).map((v) => v.legacyPointId)).toEqual(['fikcyjny-1']);
  expect(D.planDzialania(s, PID, { rodzaj: 'usun', id: 'bez-masy' })).toEqual({ ok: false, bledy: ['bez-masy'] });
});

// ── Prawdziwy sejf ───────────────────────────────────────────────────────────────

describe('„Scal pacjentów”: wizyta z Kosza zostaje pod dawną kartą', () => {
  it('po połączeniu kart jest „usunieta”, a nie „brak”; bez kart i dla nieznanej wizyty jak dotąd', async () => {
    const U = await urzadzenie('A'), a = await nowaWizyta(U, '2026-11-10'), zywa = await nowaWizyta(U, '2026-11-12', a.pid);
    const b = await nowaWizyta(U, '2026-11-14');
    const id = await dopisz(U, a.pid, {}, a.wizyta);
    await dopisz(U, a.pid, { dateISO: '2026-11-12' }, zywa.wizyta);
    await doKosza(U, a);
    expect([...await U.D.stanyWizyt(a.pid, [a.visitId], { vault: U.vault })]).toEqual([[a.visitId, 'kosz']]);
    krok();
    await U.vault.mergePatients(a.pid, b.pid);

    const n = await notatki(U, b.pid), stan = D.zloz(n, [START]);
    expect(D.wizytaWpisu(D.wpisPoId(stan, id))).toEqual(a.wizyta); // sam kształt oznaczenia bez zmian
    expect(D.kartyWizyt(stan)).toEqual([a.pid]);
    const pytane = [a.visitId, zywa.visitId, V1];
    const stany = async (karty) => Object.fromEntries(await U.D.stanyWizyt(b.pid, pytane, { vault: U.vault, karty }));
    expect(await stany()).toEqual({ [a.visitId]: 'brak', [zywa.visitId]: 'jest', [V1]: 'brak' });
    expect(await stany(D.kartyWizyt(stan))).toEqual({ [a.visitId]: 'usunieta', [zywa.visitId]: 'jest', [V1]: 'brak' });
    // Dlatego nie „w koszu”: Kosz tej karty jej nie pokazuje.
    expect(await U.vault.listTrashedVisits(b.pid)).toEqual([]);
    krok(31 * DZIEN);
    expect(await stany(D.kartyWizyt(stan))).toEqual({ [a.visitId]: 'usunieta', [zywa.visitId]: 'jest', [V1]: 'brak' });
  });

  it('numer karty stoi tylko przy wersji z wizytą; wpisy bez wizyty i przeniesione zapisują się jak dotąd', () => {
    const v = D.planNowego(D.zloz([], [START]), PID, dane(), {}).wersje, z = D.planNowego(D.zloz([], []), PID, dane(), { wizyta: wizytaZ(V1) }).wersje;
    v.forEach((x) => { const t = D.zakoduj(PID, x); expect(t.body).not.toContain('"karta"'); expect(D.odkoduj(t).karta).toBe(null); });
    expect(D.odkoduj(D.zakoduj(PID, z[0]))).toMatchObject({ wizyta: wizytaZ(V1), karta: PID });
  });
});

// ── Sekcja „Wpisy leczenia” ──────────────────────────────────────────────────────

const ZDANIE = { bez: 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w otwartej wizycie.',
  okno: 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.' };
/** Krótki powód w otwartym wierszu, w miejscu „Popraw” i „Usuń” (P-OTYLOSC-WPISY-WIDOK). */
const POWOD = { [ZDANIE.bez]: 'Wpis poprawisz lub usuniesz w otwartej wizycie.', [ZDANIE.okno]: 'Wpis poprawisz lub usuniesz w Gabinecie, w otwartej wizycie.' };
const ZMIENIONA = 'Wpisu nie zapisano, bo wizyta została usunięta lub zmieniła się. Otwórz ją ponownie i zapisz wpis jeszcze raz.';

describe('gdzie wolno zmieniać wpisy', () => {
  it.each([['wizyta', true, null, '.'], ['nowa', true, null, '.'], ['zajeta', true, null, '.'], 
    [null, false, ZDANIE.okno, ' z pomiarem od pacjenta.'],    ['bez', false, ZDANIE.bez, ' z pomiarem od pacjenta.'], ['okno', false, ZDANIE.okno, ' z pomiarem od pacjenta.']])('%s', async (gdzie, gabinet, zdanie, koniec) => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, gdzie, w.wizyta);
    expect(k.przyciski(DATY.gabinet)).toEqual(gabinet ? ['Popraw', 'Usuń'] : []);
    expect(k.powod(DATY.gabinet)).toBe(zdanie ? POWOD[zdanie] : null);
    for (const z of ['pacjent', 'mieszany', 'odwrotny']) expect([k.przyciski(DATY[z]), k.powod(DATY[z])], z).toEqual([['Popraw', 'Usuń'], null]);
    expect(k.podpowiedzi().filter((t) => t.startsWith('Wpisy z pomiarem'))).toEqual(zdanie ? [zdanie] : []);
    expect(k.podpowiedzi().some((t) => t.endsWith('Tu — Kontynuacje' + koniec))).toBe(true);
    expect(k.tekst()).toContain('Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany. Wpis z masą od pacjenta nie tworzy wizyty i nie zmienia jej pomiarów.');
  });

  it.each(['wizyta', 'bez', 'okno', null])('punkt bez masy nie ma „Popraw” ani „Usuń”: %s', async (gdzie) => {
    const { U, w } = await pacjent();
    const k = await karta(U, w.pid, gdzie, w.wizyta, { lista0: [START, punkt('bez-masy', '2026-06-10', { weight: null })] });
    // Szósty wpis to Włączenie, a ono jest na liście zawsze: nie ma czego odsłaniać.
    expect(k.sekcja().querySelectorAll('.vdo-more').map((b) => b.textContent).filter((t) => t.startsWith('Pokaż'))).toEqual([]);
    expect([k.przyciski('2026-06-10'), k.powod('2026-06-10')]).toEqual([[], 'Dawny, niepełny zapis — tylko do odczytu.']);
  });

  it('znaki: „ta wizyta” z jej pomiarem, „dodano w tej wizycie” przy innym; w innym miejscu bez nich', async () => {
    const { U, w } = await pacjent();
    await dopisz(U, w.pid, { dateISO: '2026-10-20' }, w.wizyta);
    const znaki = (k) => k.doc.documentElement.querySelectorAll('.vdo-znak').map((x) => [x.textContent, x.className]);
    expect(znaki(await karta(U, w.pid, 'wizyta', w.wizyta))).toEqual([['ta wizyta', 'vdo-znak vdo-znak-ta'], ['dodano w tej wizycie', 'vdo-znak vdo-znak-ta']]);
    expect(znaki(await karta(U, w.pid, 'bez', w.wizyta))).toEqual([['', 'vdo-znak'], ['', 'vdo-znak']]);
  });
});

describe('zapis w wizycie i poza nią', () => {
  const koniec = (k) => vi.waitFor(() => expect(k.slad.at(-1)).toEqual(['odśwież']));

  it.each(['pacjent', 'mieszany', 'odwrotny'])('wpis „%s” w nowej wizycie: „Popraw”, „Usuń” i „Cofnij” nie dotykają wizyty', async (z) => {
    const { U, w, id, wersje } = await pacjent(), k = await karta(U, w.pid, 'nowa', w.wizyta);
    k.przycisk('Popraw', DATY[z]).click();
    expect(k.okno().textContent).toContain('Nie tworzy wizyty i nie zmienia pomiarów z gabinetu.');
    k.wpisz({ vdoW: '73,3' });
    k.okno().dispatch('submit');
    await koniec(k);
    await k.rysuj();
    k.przycisk('Usuń', DATY[z]).click();
    await vi.waitFor(() => expect(k.slad).toHaveLength(2));
    await k.rysuj();
    k.przycisk('Cofnij').click();
    await vi.waitFor(() => expect(k.slad).toHaveLength(3));
    expect(k.slad).toEqual([['odśwież'], ['odśwież'], ['odśwież']]);
    expect(k.pytania).toHaveLength(1);
    expect(k.pytania[0]).toMatch(/^Usunąć wpis z \d\d\.10\.2026\? Usunięcie można cofnąć\.$/);
    const v = await wersje(id[z]);
    expect(v.map((x) => [x.op, x.wizyta]).sort()).toEqual([['poprawka', null], ['przywrocenie', null], ['wycofanie', null], ['zapis', null]]);
    v.forEach((x) => expect(D.odPacjenta(x.dane)).toBe(true));
  });

  it('wpis z gabinetu w nowej wizycie: pytanie, zapis wizyty, oznaczona wersja, lista formularza; „Cofnij” tak samo', async () => {
    const { U, w, id, wersje } = await pacjent(), k = await karta(U, w.pid, 'nowa', w.wizyta);
    k.przycisk('Usuń', DATY.gabinet).click();
    await koniec(k);
    await k.rysuj();
    k.przycisk('Cofnij').click();
    await vi.waitFor(() => expect(k.slad).toHaveLength(6));
    const raz = [['wizyta'], ['lista', w.pid, w.visitId], ['odśwież']];
    expect(k.slad).toEqual([...raz, ...raz]);
    expect(k.pytania).toEqual(['Usunąć wpis z 10.11.2026? Usunięcie można cofnąć. Razem z tym zapisze się ta wizyta.', 'Przywrócić wpis z 10.11.2026? Razem z tym zapisze się ta wizyta.']);
    const v = await wersje(id.gabinet);
    expect(v.filter((x) => x.op !== 'zapis').map((x) => x.wizyta)).toEqual([w.wizyta, w.wizyta]);
  });

  it('w zapisanej wizycie bez dodatkowego zdania; bez zgody nic się nie dzieje', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta, { zgoda: false });
    k.przycisk('Usuń', DATY.gabinet).click();
    await Promise.resolve();
    expect([k.pytania, k.slad]).toEqual([['Usunąć wpis z 10.11.2026? Usunięcie można cofnąć.'], []]);
  });

  it('„Popraw” wpisu z gabinetu: wersja z wizytą', async () => {
    const { U, w, id, wersje } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta);
    k.przycisk('Popraw', DATY.gabinet).click();
    k.wpisz({ vdoW: '73,9' });
    k.okno().dispatch('submit');
    await koniec(k);
    expect(k.okno()).toBe(null);
    const p = (await wersje(id.gabinet)).find((x) => x.op === 'poprawka');
    expect([p.dane.weight, p.wizyta]).toEqual([73.9, w.wizyta]);
  });

  it('przerwany zapis: nic nie ginie, a komunikat mówi, co się stało', async () => {
    const { U, w } = await pacjent();
    const ile = async () => (await notatki(U, w.pid)).length, przed = await ile();
    let aktualna = true;
    for (const [nad, tekst] of [
      [{ zapisWizyty: () => false }, 'Nie udało się zapisać wizyty. Spróbuj ponownie.'],
      [{ zapisWizyty: () => { throw Object.assign(new Error('Fikcyjna odmowa wizyty.'), { forUser: true }); } }, 'Fikcyjna odmowa wizyty.'],
      [{ aktualna: () => aktualna, zapisWizyty: () => { aktualna = false; return false; } }, ZMIENIONA],
    ]) {
      const k = await karta(U, w.pid, 'nowa', w.wizyta, nad);
      k.przycisk('Popraw', DATY.gabinet).click();
      k.wpisz({ vdoW: '73,9' });
      k.okno().dispatch('submit');
      await vi.waitFor(() => expect(k.bladOkna()).toBe(tekst));
      expect(k.pole('vdoW').value).toBe('73,9');
      expect(await ile()).toBe(przed);
      expect(k.slad).toEqual([['wizyta']]);
    }
    // Wizyta w Koszu: odmawia sejf, choć wiązanie jeszcze o tym nie wie. „Cofnij” się nie pojawia.
    await doKosza(U, w);
    const k = await karta(U, w.pid, 'wizyta', w.wizyta);
    k.przycisk('Usuń', DATY.gabinet).click();
    await vi.waitFor(() => expect(k.komunikat()).toBe(ZMIENIONA));
    expect(await ile()).toBe(przed);
    await k.rysuj();
    expect(k.przycisk('Cofnij')).toBe(undefined);
  });

  it('trwa zapis wizyty: przyciski są, a działanie każe poczekać', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'zajeta', w.wizyta);
    k.przycisk('Usuń', DATY.gabinet).click();
    await vi.waitFor(() => expect(k.komunikat()).toBe('Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.'));
    expect([k.pytania, k.slad]).toEqual([[], []]);
  });

  it('wpis zapisany, a lista nie dołączyła do formularza — to nie jest błąd wpisu', async () => {
    const { U, w, id, wersje } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta, { lista: new Error('fikcyjny') });
    k.przycisk('Usuń', DATY.gabinet).click();
    await koniec(k);
    expect(k.komunikat()).toBe('');
    expect(await wersje(id.gabinet)).toHaveLength(2);
  });

  it('usunięty wpis z gabinetu: poza wizytą tekst zamiast „Przywróć”; drugi wpis z pomiarem wizyty blokuje przywrócenie', async () => {
    const { U, w, id } = await pacjent();
    const wycofaj = D.planUsuniecia(D.zloz(await notatki(U, w.pid), [START]), w.pid, id.gabinet, {});
    krok();
    await U.D.zapisz(w.pid, wycofaj.wersje, { vault: U.vault });
    for (const [gdzie, tekst] of [['bez', 'Przywrócisz w otwartej wizycie.'], ['okno', 'Przywrócisz w Gabinecie, w otwartej wizycie.']]) {
      const k = await karta(U, w.pid, gdzie, w.wizyta);
      k.przycisk('Usunięte wpisy (1) ▾').click();
      await k.rysuj();
      expect(k.tekst()).toContain(tekst);
      expect(k.przycisk('Przywróć')).toBe(undefined);
    }
    await dopisz(U, w.pid, { weight: 75 }, { ...w.wizyta, pomiar: true });
    const k = await karta(U, w.pid, 'wizyta', w.wizyta);
    k.przycisk('Usunięte wpisy (1) ▾').click();
    await k.rysuj();
    k.przycisk('Przywróć').click();
    await vi.waitFor(() => expect(k.komunikat()).toBe('Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.'));
    expect(k.slad).toEqual([]);
  });

  it('zapiszWpis z pomiarem wizyty: drugi wpis dodany w innym oknie zatrzymuje zapis', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta);
    const zapisz = k.w.VildaDziennikOtylosciUI._internal.zapiszWpis, zbuduj = vi.fn(), przed = (await notatki(U, w.pid)).length;
    const ctx = { patientId: w.pid, migawka: [START], prezentacja: 'gabinet', captureVisitBinding: () => ({ visitContext: { version: 1, ...w.wizyta }, isCurrent: () => true, ensureRecorded: async () => true }) };
    await expect(zapisz(ctx, dane(), zbuduj, { czynnosc: 'dodaj', pomiar: true })).rejects.toMatchObject({ forUser: true, message: 'Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.' });
    await expect(zapisz(ctx, dane(), zbuduj, { czynnosc: 'dodaj', otwarta: { visitId: V2 } })).rejects.toMatchObject({ forUser: true, message: ZMIENIONA });
    await expect(zapisz({ ...ctx, prezentacja: 'okno' }, dane(), zbuduj, { czynnosc: 'dodaj' })).rejects.toMatchObject({ message: 'Pomiar z gabinetu wpiszesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.' });
    expect(zbuduj).toHaveBeenCalledTimes(1); // plan powstaje przed sprawdzeniem: ponowienie rozpoznaje w dzienniku swój wpis
    expect(await notatki(U, w.pid)).toHaveLength(przed);
  });
});

describe('okno „+ Kontynuacja”: skąd lek i dawka', () => {
  const LISTA = [START, punkt('b', '2026-06-17', { dose: '1.7 mg / tydz.' }), punkt('c', '2026-09-17', { dose: '2.4 mg / tydz.' })];
  async function otworz(lista0) {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista0), k = await karta(U, w.pid, 'bez', w.wizyta, { lista0 });
    k.doc.documentElement.querySelectorAll('button').find((b) => b.textContent.endsWith('Kontynuacja')).click();
    const hint = () => k.okno().querySelectorAll('.vdo-hint').map((x) => x.textContent).filter((t) => /^(Z |Podpow)/.test(t));
    return { U, w, k, hint, stan: () => [k.pole('vdoDose').value, ...hint()] };
  }
  const zOst = 'Z ostatniego wpisu. Zmiana leku — w DocPro.', zDnia = (d) => `Z wpisu z ${d}. Zmiana leku — w DocPro.`, dawka = (d) => `Podpowiedziana z wpisu z ${d}.`;

  it('wcześniejsza data bierze dawkę sprzed niej i tak zapisuje; najnowsza ma dzisiejsze teksty', async () => {
    const { U, w, k, stan } = await otworz(LISTA);
    expect(stan()).toEqual(['2,4 mg / tydz.', zOst, dawka('17.09.2026')]);
    k.wpisz({ vdoDate: '2026-11-01' });
    expect(stan()).toEqual(['2,4 mg / tydz.', zOst, dawka('17.09.2026')]);
    k.wpisz({ vdoDate: '2026-09-17' });
    expect(stan()).toEqual(['1,7 mg / tydz.', zDnia('17.06.2026'), `${dawka('17.06.2026')} Wpis z tego dnia ma dawkę 2,4 mg / tydz.`]);
    k.wpisz({ vdoDate: '2026-05-10' });
    expect(stan()).toEqual(['0,25 mg / tydz.', zDnia('10.05.2026'), dawka('10.05.2026')]);
    k.wpisz({ vdoDate: '' });
    expect(stan()).toEqual(['2,4 mg / tydz.', zOst, dawka('17.09.2026')]);
    k.wpisz({ vdoDate: '2026-08-01', vdoW: '78' });
    k.okno().dispatch('submit');
    await vi.waitFor(() => expect(k.slad).toEqual([['odśwież']]));
    const nowy = (await notatki(U, w.pid)).map(D.odkoduj).find((v) => v.op === 'zapis');
    expect([nowy.dane.drug, nowy.dane.dose, nowy.wizyta]).toEqual([WEGOVY, '1,7 mg / tydz.', null]);
  });

  it('dawki wpisanej ręcznie zmiana daty nie nadpisuje, a „Podpowiedziana z wpisu…” znika; ta sama co podpowiedź ręczna nie jest', async () => {
    const { k, stan } = await otworz(LISTA), widoczne = () => k.teksty('vdo-hint').filter((t) => t.startsWith('Podpow'));
    k.wpisz({ vdoDose: '2,0 mg / tydz.' });
    expect(widoczne()).toEqual([]);
    k.wpisz({ vdoDate: '2026-08-01' });
    expect(stan()).toEqual(['2,0 mg / tydz.', zDnia('17.06.2026')]);
    k.wpisz({ vdoDose: '1,7 mg / tydz.' });
    expect(widoczne()).toEqual([dawka('17.06.2026')]);
    k.wpisz({ vdoDate: '' });
    expect(stan()).toEqual(['2,4 mg / tydz.', zOst, dawka('17.09.2026')]);
  });

  it('data zmienia substancję pod dawką wpisaną ręcznie: pytanie przed zapisem; bez zmiany substancji i bez dawki go nie ma', async () => {
    const sax = (id, dateISO, nad) => punkt(id, dateISO, { drug: SAXENDA, dose: '3.0 mg / dobę', ...nad });
    const DWA = [sax('s1', '2025-02-10', { type: 'start' }), sax('s2', '2025-05-12'), sax('s3', '2025-08-12', { type: 'end' }), ...LISTA];
    const PYTANIE = 'Dawkę „1,7 mg / tydz.” wpisano przy leku Wegovy, a dla tej daty lek to Saxenda. Zapisać mimo to?', zapisane = async (x) => (await notatki(x.U, x.w.pid)).map(D.odkoduj).filter((v) => v.op === 'zapis').map((v) => [v.dane.drug, v.dane.dose]);
    const x = await otworz(DWA), { k } = x;
    k.wpisz({ vdoDose: '1,7 mg / tydz.', vdoDate: '2025-07-10', vdoW: '78' });
    k.okno().dispatch('submit');
    expect(k.bladOkna()).toBe(PYTANIE + 'Popraw dawkęZapisz mimo to');
    k.wDialogu('Popraw dawkę').click();
    expect([k.bladOkna(), k.doc.activeElement === k.pole('vdoDose'), await zapisane(x)]).toEqual([null, true, []]);
    k.okno().dispatch('submit');
    k.wDialogu('Zapisz mimo to').click();
    await vi.waitFor(() => expect(k.dialog()).toBeNull());
    expect(await zapisane(x)).toEqual([[SAXENDA, '1,7 mg / tydz.']]);

    for (const pola of [{ vdoDose: '1,8 mg / tydz.', vdoDate: '2026-08-01' }, { vdoDose: '', vdoDate: '2025-07-10' }, { vdoDate: '2025-07-10' }]) {
      const y = await otworz(DWA);
      y.k.wpisz({ ...pola, vdoW: '78' });
      y.k.okno().dispatch('submit');
      await vi.waitFor(() => expect([pola, y.k.bladOkna(), !!y.k.dialog()]).toEqual([pola, null, false]));
    }
  });

  it('Włączenie nowego leku z dnia pomiaru: jego lek i dawka, także w podtytule', async () => {
    const { k, stan } = await otworz([START, punkt('k', '2026-09-17', { type: 'end' }), punkt('w', '2026-09-17', { type: 'start', drug: SAXENDA, dose: '0.6 mg / dobę' }), punkt('z', '2026-10-17', { drug: SAXENDA, dose: '1.2 mg / dobę' })]);
    k.wpisz({ vdoDate: '2026-09-17' });
    expect(stan()).toEqual(['0,6 mg / dobę', zDnia('17.09.2026'), dawka('17.09.2026')]);
    expect(k.doc.documentElement.querySelector('.vdo-dialog-sub').textContent).toContain('Saxenda');
    k.wpisz({ vdoDate: '2026-08-01' });
    expect(k.doc.documentElement.querySelector('.vdo-dialog-sub').textContent).toContain('Wegovy');
  });

  it('przed pierwszym wpisem: bez dawki, lek z najbliższego późniejszego', async () => {
    const { k, stan } = await otworz([punkt('b', '2026-06-17'), punkt('c', '2026-09-17')]);
    k.wpisz({ vdoDate: '2026-06-01' });
    expect(stan()).toEqual(['', zDnia('17.06.2026')]);
  });
});
