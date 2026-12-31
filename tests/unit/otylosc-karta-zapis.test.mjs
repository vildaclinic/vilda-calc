// Okno „+ Kontynuacja”/„Popraw”, „Wybierz wersję” i „Usuń” w Karcie: niezapisane zmiany (vildaUnsaved), przerwany zapis, komunikat, który
// przeżywa przebudowę Karty, i znacznik okna odrzucenia (P-OTYLOSC-DO-KARTY, etap 4, PR C). PRODUKCYJNE moduły na PRAWDZIWYM sejfie.
// Dane wyłącznie FIKCYJNE.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { D, DATY, START, V2, dane, dopisz, karta, notatki, nowaWizyta, pacjent } from '../support/karta-wpisow-otylosci.mjs';

beforeEach(ustawZegar);

const POMIAR = () => ({ weight: 67.9, height: 151.8 });
/** Obietnica do rozwiązania w teście: zapis, który trwa. */
function wstrzymany() { const x = {}; x.p = new Promise((ok, zle) => { Object.assign(x, { ok, zle }); }); return x; }
/** Koordynator okien Karty: `okna` — zgłoszone i jeszcze niezwolnione. */
function gospodarz() {
  const okna = [], h = { okna, historia: [], actorLifetimeVersion: 1, isCurrent: () => true, onDialog(element, opcje) {
    const wpis = { element, ...opcje }; okna.push(wpis); h.historia.push(opcje.kind);
    return Object.assign(() => { const i = okna.indexOf(wpis); if (i >= 0) okna.splice(i, 1); }, { actorLifetimeVersion: 1 });
  } };
  return h;
}
async function wWizycie(gdzie = 'wizyta', nad = {}, kontynuacje = [{ dateISO: '2026-11-05' }]) {
  const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
  for (const x of kontynuacje) await dopisz(U, w.pid, x);
  const h = gospodarz(), k = await karta(U, w.pid, gdzie, w.wizyta, { pomiar: POMIAR(), homeContext: h, ...nad });
  return Object.assign(k, { U, pid: w.pid, h, ile: async () => (await notatki(U, w.pid)).map(D.odkoduj).filter((v) => v.op !== 'migracja').length });
}
const otworz = (k) => { k.przycisk('+\u00a0Kontynuacja').click(); return k.dialog(); };
const zapisz = (k) => k.okno().dispatch('submit');

describe('vildaUnsaved: o co pyta „Wyloguj się”', () => {
  it('nowy wpis: po otwarciu i po podpowiedziach false; każda zmiana lekarza true, także samo „Skąd pomiar”; cofnięta — znów false', async () => {
    const k = await wWizycie(), okno = otworz(k);
    expect(okno.vildaUnsaved()).toBe(false);
    k.wDialogu('Od pacjenta').click();
    expect(okno.vildaUnsaved()).toBe(true);
    k.wDialogu('Z tej wizyty').click();
    expect(okno.vildaUnsaved()).toBe(false);
    for (const id of ['vdoNote', 'vdoDose']) {
      const przed = k.pole(id).value;
      k.wpisz({ [id]: 'fikcyjna zmiana' });
      expect(okno.vildaUnsaved()).toBe(true);
      k.wpisz({ [id]: przed });
      expect([id, okno.vildaUnsaved()]).toEqual([id, false]);
    }
    k.wDialogu('Anuluj').click();
    expect([k.dialog(), okno.vildaUnsaved(), k.h.okna]).toEqual([null, false, []]);
  });

  it('poza wizytą i w „Popraw”: data, masa i wzrost; zmiana daty zmienia też podpowiedzianą dawkę, ale o zmianie decyduje data', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'bez', w.wizyta);
    for (const [otwarcie, pola] of [[() => k.przycisk('+\u00a0Kontynuacja').click(), ['vdoDate', 'vdoW', 'vdoH']], [() => k.przycisk('Popraw', DATY.pacjent).click(), ['vdoDate', 'vdoW', 'vdoH', 'vdoDose', 'vdoNote']]]) {
      otwarcie();
      const okno = k.dialog();
      expect(okno.vildaUnsaved()).toBe(false);
      for (const id of pola) {
        const przed = k.pole(id).value;
        k.wpisz({ [id]: id === 'vdoDate' ? '2026-10-01' : '71' });
        expect([id, okno.vildaUnsaved()]).toEqual([id, true]);
        k.wpisz({ [id]: przed });
        expect([id, okno.vildaUnsaved()]).toEqual([id, false]);
      }
      k.wDialogu('Anuluj').click();
    }
  });

  it('zapis w toku: true, a okna nie da się zamknąć; po zapisie false', async () => {
    const zapis = wstrzymany(), k = await wWizycie('nowa', { zapisWizyty: () => zapis.p }), okno = otworz(k);
    zapisz(k);
    expect([okno.vildaUnsaved(), k.wDialogu('Anuluj').disabled, k.wDialogu('Zapisywanie…').disabled]).toEqual([true, true, true]);
    k.wDialogu('×').click(); k.h.okna[0].requestClose(); zapisz(k);
    k.doc.dispatchEvent({ type: 'keydown', key: 'Escape', stopPropagation() {} });
    okno.parentNode.dispatch('mousedown');
    expect([k.dialog() === okno, k.h.okna.length, k.wyjscie()]).toEqual([true, 1, true]);
    zapis.ok(true);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect([okno.vildaUnsaved(), k.h.okna, k.slad.filter((x) => x[0] === 'wizyta')]).toEqual([false, [], [['wizyta']]]);
    expect(await k.ile()).toBe(2);
  });

  it('niepewny wynik: true do udanego ponowienia, które nie tworzy drugiego wpisu; odmowa, przy której nic nie zapisano: false', async () => {
    const k = await wWizycie(), okno = otworz(k), prawdziwy = k.w.VildaVault.savePatientNoteOnce;
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: async (...a) => { await prawdziwy(...a); throw new Error('fikcyjna przerwa'); } };
    zapisz(k);
    await vi.waitFor(() => expect(k.bladOkna()).toBe('Nie zapisano wpisu: fikcyjna przerwa Spróbuj ponownie.'));
    expect([okno.vildaUnsaved(), k.wDialogu('Anuluj').disabled]).toEqual([true, false]);
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: prawdziwy };
    zapisz(k);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect([await k.ile(), okno.vildaUnsaved()]).toEqual([2, false]);

    const inny = await wWizycie('nowa', { zapisWizyty: () => false }), drugie = otworz(inny);
    zapisz(inny);
    await vi.waitFor(() => expect(inny.bladOkna()).toBe('Nie udało się zapisać wizyty. Spróbuj ponownie.'));
    expect([drugie.vildaUnsaved(), await inny.ile()]).toEqual([false, 1]);
  });

  it('Esc i kliknięcie w tło zamykają okno, gdy nic się nie zapisuje', async () => {
    const k = await wWizycie();
    otworz(k); k.doc.dispatchEvent({ type: 'keydown', key: 'Escape', stopPropagation() {} });
    expect(k.dialog()).toBeNull();
    otworz(k).parentNode.dispatch('mousedown');
    expect(k.dialog()).toBeNull();
  });

  it('odświeżenie strony: przeglądarka pyta tylko przy niezapisanych zmianach w otwartym oknie', async () => {
    const k = await wWizycie();
    otworz(k);
    expect(k.wyjscie()).toBe(false);
    k.wpisz({ vdoNote: 'Fikcyjna' });
    expect(k.wyjscie()).toBe(true);
    k.wDialogu('Anuluj').click();
    expect(k.wyjscie()).toBe(false);
  });

  it('okno zamknięte razem z Kartą w trakcie zapisu: o nieudanym zapisie mówi sekcja', async () => {
    const zapis = wstrzymany(), k = await wWizycie('nowa', { zapisWizyty: () => zapis.p });
    otworz(k); zapisz(k);
    k.h.okna[0].dispose();
    zapis.ok(false);
    await vi.waitFor(() => expect(k.komunikat()).toBe('Nie udało się zapisać wizyty. Spróbuj ponownie.'));
  });

  it('wizyta zmieniona poza tym formularzem: tekst mówi, żeby otworzyć ją ponownie, a wpis nie powstaje; „Usuń” tak samo', async () => {
    const ZMIENIONA = 'Wpisu nie zapisano, bo wizyta została usunięta lub zmieniła się. Otwórz ją ponownie i zapisz wpis jeszcze raz.';
    const k = await wWizycie('wizyta', { zapisWizyty: () => false });
    otworz(k); zapisz(k);
    await vi.waitFor(() => expect(k.bladOkna()).toBe(ZMIENIONA));
    expect(await k.ile()).toBe(1);
    k.wDialogu('Anuluj').click();
    k.usun('2026-11-05');
    await vi.waitFor(() => expect(k.dialog().querySelector('.vdo-msg-t')?.textContent).toBe(ZMIENIONA));
    expect(await k.ile()).toBe(1);
  });

  it('wizyta zapisana, a wpis nie: notka nie obiecuje już jej zapisu, a fokus wraca na „Zapisz wpis”', async () => {
    const k = await wWizycie('nowa', { zapisWizyty: () => { k.przejdz('wizyta'); return true; } }), prawdziwy = k.w.VildaVault.savePatientNoteOnce;
    otworz(k);
    expect(k.teksty('vdo-note')[0]).toContain('Razem z nim zapisze się ta wizyta');
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: async () => { throw new Error('fikcyjna przerwa.'); } };
    zapisz(k);
    await vi.waitFor(() => expect(k.bladOkna()).toContain('fikcyjna przerwa.'));
    expect([k.teksty('vdo-note'), k.doc.activeElement.textContent]).toEqual([['Wpis zapisuje się od razu, także na innych Twoich urządzeniach.'], 'Zapisz wpis']);
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: prawdziwy };
  });

  it('zamknięcie razem z Kartą (wylogowanie, blokada sejfu): false', async () => {
    const k = await wWizycie(), okno = otworz(k);
    k.wpisz({ vdoNote: 'Fikcyjna' });
    k.h.okna[0].dispose();
    expect([okno.vildaUnsaved(), k.dialog()]).toEqual([false, null]);
  });

  it('„Wybierz wersję”: bez wyboru false, w trakcie zapisu i po niepewnym wyniku true', async () => {
    const { U, w } = await pacjent(), stan = D.zloz(await notatki(U, w.pid), [START]), id = stan.wpisy.find((x) => x.punkt.dateISO === DATY.pacjent).entryId;
    for (const weight of [70.1, 70.9]) {
      krok();
      await U.D.zapisz(w.pid, D.planPoprawki(stan, w.pid, id, dane({ dateISO: DATY.pacjent, weight, weightSource: 'pacjent', heightSource: 'pacjent' })).wersje, { vault: U.vault });
    }
    const k = await karta(U, w.pid, 'bez', w.wizyta), prawdziwy = k.w.VildaVault.savePatientNoteOnce, zapis = wstrzymany();
    k.przycisk('Wybierz wersję').click();
    const okno = k.dialog();
    expect(okno.vildaUnsaved()).toBe(false);
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: () => zapis.p };
    k.wDialogu('Zostaw tę wersję').click();
    k.wDialogu('×').click();
    expect([okno.vildaUnsaved(), k.dialog() === okno]).toEqual([true, true]);
    zapis.zle(new Error('fikcyjna przerwa'));
    await vi.waitFor(() => expect(okno.textContent).toContain('Nie zapisano wyboru: fikcyjna przerwa'));
    expect(okno.vildaUnsaved()).toBe(true);
    k.w.VildaVault = { ...k.w.VildaVault, savePatientNoteOnce: prawdziwy };
    k.wDialogu('Zostaw tę wersję').click();
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect(okno.vildaUnsaved()).toBe(false);
  });
});

describe('okno otwarte, zanim formularz wizyty się wczytał', () => {
  const TRWA = 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.', wybrane = (k) => k.dialog().querySelectorAll('.vdo-chip').find((b) => b.getAttribute('aria-checked') === 'true').textContent;
  it('nietknięte: samo bierze pomiar wizyty, a dawkę z wpisu sprzed jej dnia; to nie jest niezapisana zmiana', async () => {
    const pomiar = { ...POMIAR(), gotowy: false }, k = await wWizycie('wizyta', { pomiar }, [{ dateISO: '2026-11-05', dose: '0,5 mg / tydz.' }, { dateISO: '2026-11-20', dose: '1,7 mg / tydz.' }]), okno = otworz(k);
    expect([wybrane(k), k.wDialogu('Z tej wizyty').disabled, k.pole('vdoDose').value, k.teksty('vdo-hint').includes(TRWA)]).toEqual(['Od pacjenta', true, '1,7 mg / tydz.', true]);
    pomiar.gotowy = true;
    await vi.waitFor(() => expect(wybrane(k)).toBe('Z tej wizyty'));
    expect([k.teksty('vdo-skad-pomiar'), k.pole('vdoDose').value, k.teksty('vdo-hint').includes(TRWA), okno.vildaUnsaved()]).toEqual([['10.11.2026 · 67,9 kg · 151,8 cm'], '0,5 mg / tydz.', false, false]);
  });

  it('po zmianie lekarza: „Z tej wizyty” się włącza, ale wybór i wpisane dane zostają', async () => {
    const pomiar = { ...POMIAR(), gotowy: false }, k = await wWizycie('wizyta', { pomiar }), okno = otworz(k);
    k.wpisz({ vdoDate: '2026-11-07', vdoW: '68,1' });
    pomiar.gotowy = true;
    await vi.waitFor(() => expect(k.wDialogu('Z tej wizyty').disabled).toBe(false));
    expect([wybrane(k), k.pole('vdoDate').value, k.pole('vdoW').value, okno.vildaUnsaved()]).toEqual(['Od pacjenta', '2026-11-07', '68,1', true]);
  });

  it('wizyta ma już swój wpis: „Z tej wizyty” zostaje nieaktywne; „Popraw” tego wpisu bierze pomiar wizyty', async () => {
    const { U, w } = await pacjent(), pomiar = { weight: 75.2, height: 163, gotowy: false }, k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar });
    k.przycisk('+\u00a0Kontynuacja').click();
    pomiar.gotowy = true;
    await vi.waitFor(() => expect(k.teksty('vdo-hint')).toContain('Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.'));
    await new Promise((ok) => { setTimeout(ok, 120); });
    expect([wybrane(k), k.wDialogu('Z tej wizyty').disabled]).toEqual(['Od pacjenta', true]);
    k.wDialogu('Anuluj').click();
    pomiar.gotowy = false;
    k.przycisk('Popraw', DATY.gabinet).click();
    expect(k.teksty('vdo-krotka')).toEqual([]);
    pomiar.gotowy = true;
    await vi.waitFor(() => expect(k.teksty('vdo-krotka')).toEqual(['10.11.2026', '75,2 kg · 163 cm']));
    expect(k.dialog().vildaUnsaved()).toBe(false);
  });
});

describe('pomiar wizyty w chwili zapisu', () => {
  const INNY = 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.';
  it.each([
    ['przed zapisem', (k, pomiar, zmien) => zmien(), 0],
    ['w trakcie zapisu wizyty', () => {}, 1],
  ])('zmieniony %s: bez wpisu, nowe wartości w oknie, drugie „Zapisz wpis” je zapisuje', async (_kiedy, przed, zapisy) => {
    const pomiar = POMIAR(), zmien = () => { pomiar.weight = 66.6; };
    const k = await wWizycie('nowa', { pomiar, zapisWizyty: () => { if (zapisy) zmien(); return true; } });
    otworz(k);
    przed(k, pomiar, zmien);
    zapisz(k);
    await vi.waitFor(() => expect(k.bladOkna()).toBe(INNY));
    expect([await k.ile(), k.slad.length, k.teksty('vdo-skad-pomiar')]).toEqual([1, zapisy, ['10.11.2026 · 66,6 kg · 151,8 cm']]);
    zapisz(k);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect((await notatki(k.U, k.pid)).map(D.odkoduj).find((v) => v.wizyta?.pomiar).dane.weight).toBe(66.6);
  });

  it('po pierwszym zapisie wizyty formularz przez chwilę nie jest gotowy: zapis czeka, a po 8 s prosi o ponowienie', async () => {
    const pomiar = POMIAR(), k = await wWizycie('nowa', { pomiar, zapisWizyty: () => { pomiar.gotowy = false; setTimeout(() => { pomiar.gotowy = true; }, 200); return true; } });
    otworz(k); zapisz(k);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect(await k.ile()).toBe(2);
    const zawsze = POMIAR(), K = k.w.VildaOtyloscKartaUI, wizyta = { visitId: 'fikcyjna' };
    vi.useFakeTimers();
    try {
      zawsze.gotowy = false; Object.assign(pomiar, zawsze);
      let wynik = null; K.gotowyPomiar(wizyta).then((x) => { wynik = x; });
      await vi.advanceTimersByTimeAsync(7900); expect(wynik).toBe(null);
      await vi.advanceTimersByTimeAsync(200); expect(wynik).toEqual({ gotowy: false });
    } finally { vi.useRealTimers(); }
  });

  it('masa skasowana w trakcie: „Z tej wizyty” gaśnie, wpis się nie zapisuje; formularz niegotowy: prosi o chwilę', async () => {
    const pomiar = POMIAR(), k = await wWizycie('wizyta', { pomiar });
    otworz(k);
    pomiar.gotowy = false; zapisz(k);
    expect(k.bladOkna()).toBe('Trwa przygotowanie danych wizyty. Spróbuj za chwilę.');
    Object.assign(pomiar, { gotowy: true, weight: null }); zapisz(k);
    expect([k.bladOkna(), k.wDialogu('Z tej wizyty').disabled, k.wDialogu('Od pacjenta').getAttribute('aria-checked'), k.pole('vdoW').value]).toEqual([INNY, true, 'true', '']);
    expect([await k.ile(), k.slad]).toEqual([1, []]);
  });

  it('„Popraw”, gdy z wizyty zniknęła masa: wracają pola z wartościami wpisu', async () => {
    const pomiar = POMIAR(), { U, w } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar });
    k.przycisk('Popraw', DATY.gabinet).click();
    expect(k.teksty('vdo-krotka')).toHaveLength(2);
    pomiar.weight = null; k.zapiszZmiany();
    expect([k.bladOkna(), k.pole('vdoW').value, k.pole('vdoH').value, k.teksty('vdo-krotka')]).toEqual([INNY, '74,6', '163', []]);
  });
});

describe('źródła i leki', () => {
  it('trzy źródła nowego wpisu: co trafia do dziennika', async () => {
    for (const [skad, oczekiwane] of [['Z tej wizyty', ['gabinet', 'gabinet', { visitId: true, pomiar: true }]], ['Od pacjenta', ['pacjent', 'pacjent', null]], ['Wcześniejszy z gabinetu', ['gabinet', 'gabinet', { visitId: true, pomiar: false }]]]) {
      const k = await wWizycie('nowa');
      otworz(k);
      if (skad !== 'Z tej wizyty') { k.wDialogu(skad).click(); k.wpisz({ vdoDate: '2026-11-08', vdoW: '68', vdoH: '151' }); }
      zapisz(k);
      await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
      const v = (await notatki(k.U, k.pid)).map(D.odkoduj).find((x) => x.dane.dateISO !== '2026-11-05');
      expect([v.dane.weightSource, v.dane.heightSource, v.wizyta && { visitId: !!v.wizyta.visitId, pomiar: v.wizyta.pomiar === true }]).toEqual(oczekiwane);
      expect(k.slad.some((x) => x[0] === 'wizyta')).toBe(skad !== 'Od pacjenta');
    }
  });

  it('wpisy bez leku z dawką „1 mg”: Kontynuacja zapisuje się bez pytań', async () => {
    const bezLeku = { ...START, drug: '', dose: '1 mg' };
    const k = await wWizycie('wizyta', { lista0: [bezLeku] }, []);
    otworz(k);
    expect(k.pole('vdoDose').value).toBe('1 mg');
    zapisz(k);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
  });
});

describe('„Usuń”: małe okno', () => {
  it('na czas zapisu wstrzymuje przebudowę Karty i zwalnia ją po wyniku', async () => {
    const { U, w } = await pacjent(), h = gospodarz(), zapis = wstrzymany();
    const k = await karta(U, w.pid, 'nowa', w.wizyta, { pomiar: POMIAR(), homeContext: h, zapisWizyty: () => zapis.p });
    k.usun(DATY.gabinet);
    await vi.waitFor(() => expect(h.okna.map((x) => [x.kind, x.isOpen()])).toEqual([['obesity-diary', true]]));
    h.okna[0].requestClose(); // w trakcie zapisu okna nie da się zamknąć
    expect([!!k.dialog(), k.dialog().vildaUnsaved()]).toEqual([true, true]);
    zapis.ok(true);
    await vi.waitFor(() => expect(h.okna).toEqual([]));
    expect(D.zloz(await notatki(U, w.pid), [START]).wpisy.filter((x) => x.stan === 'usuniety')).toHaveLength(1);
  });

  it('nieudany zapis: zdanie jest w oknie także po przebudowie Karty, a gdy okno zniknęło razem z Kartą — w niej, do następnego działania', async () => {
    let znika = false;
    const { U, w } = await pacjent(), h = gospodarz(), k = await karta(U, w.pid, 'nowa', w.wizyta, { pomiar: POMIAR(), homeContext: h, zapisWizyty: () => k.rysuj().then(() => { if (znika) h.okna[0].dispose(); return false; }) });
    k.usun(DATY.gabinet);
    await vi.waitFor(() => expect(k.dialog().querySelector('.vdo-msg-t')?.textContent).toBe('Nie zapisano. Spróbuj ponownie.'));
    expect([k.wDialogu('Usuń').disabled, k.wDialogu('Wróć').disabled]).toEqual([false, false]);
    znika = true;
    k.wDialogu('Usuń').click();
    await vi.waitFor(() => expect(k.komunikat()).toContain('Nie zapisano. Spróbuj ponownie.'));
    expect(k.dialog()).toBe(null);
    await k.rysuj();
    expect(k.komunikat()).toContain('Nie zapisano. Spróbuj ponownie.');
    otworz(k);
    expect(k.komunikat()).not.toContain('Nie zapisano.');
  });
});

describe('podwójne kliknięcie i działania w trakcie „Usuń”', () => {
  it('dwa „Usuń”: jedno pytanie i jedna wersja; przyciski wpisów są nieaktywne do wyniku, a „Popraw” się nie otwiera', async () => {
    const { U, w } = await pacjent(), h = gospodarz(), zapis = wstrzymany(), ile = async () => (await notatki(U, w.pid)).length;
    const k = await karta(U, w.pid, 'nowa', w.wizyta, { pomiar: POMIAR(), homeContext: h, zapisWizyty: () => zapis.p }), przed = await ile(), K = k.w.VildaOtyloscKartaUI;
    const usun = k.przycisk('Usuń', DATY.gabinet), stany = () => ['Usuń', 'Popraw'].map((t) => k.przycisk(t, DATY.gabinet).disabled).concat(k.przycisk('+\u00a0Kontynuacja').disabled);
    usun.focus();
    k.usun(DATY.gabinet);
    const okno = k.dialog();
    k.wDialogu('Zapisywanie…').click(); usun.click(); k.przycisk('Popraw', DATY.gabinet).click(); k.przycisk('+\u00a0Kontynuacja').click();
    expect([k.pytania.length, k.dialog() === okno, k.doc.documentElement.querySelectorAll('.vdo-dialog').length, stany(), k.wyjscie(), K.trwaZdarzenie(w.pid), K.trwaZdarzenie('inny')]).toEqual([1, true, 1, [true, true, true], true, true, false]);
    await k.rysuj(); // np. rozwinięcie listy w trakcie zapisu
    expect(stany()).toEqual([true, true, true]);
    zapis.ok(true);
    await vi.waitFor(() => expect(K.trwaZdarzenie(w.pid)).toBe(false));
    expect([await ile(), k.wyjscie(), k.dialog()]).toEqual([przed + 1, false, null]);
    await k.rysuj();
    const cofnij = k.przycisk('Cofnij');
    cofnij.click(); cofnij.click();
    await vi.waitFor(() => expect(k.w.VildaOtyloscKartaUI.zapisBezOkna(w.pid)).toBe(null));
    expect(await ile()).toBe(przed + 2);
  });

  it('nieudane „Usuń”: przyciski i fokus wracają, a czekający („Wyloguj się”) dowiaduje się, że wpis się nie zmienił', async () => {
    const { U, w } = await pacjent(), zapis = wstrzymany();
    const k = await karta(U, w.pid, 'nowa', w.wizyta, { pomiar: POMIAR(), homeContext: gospodarz(), zapisWizyty: () => zapis.p }), usun = k.przycisk('Usuń', DATY.gabinet);
    usun.focus(); k.usun(DATY.gabinet);
    const wynik = k.w.VildaOtyloscKartaUI.trwajacyZapis();
    zapis.ok(false);
    expect(await wynik).toBe(false);
    await vi.waitFor(() => expect(k.wDialogu('Usuń').disabled).toBe(false));
    k.wDialogu('Wróć').click();
    await vi.waitFor(() => expect([usun.disabled, k.doc.activeElement === usun]).toEqual([false, true]));
  });
});

describe('znacznik okna odrzucenia i komunikat', () => {
  async function dodany() {
    const k = await wWizycie(), K = k.w.VildaOtyloscKartaUI;
    k.w.sessionStorage.setItem('vildaCurrentPatientId', k.pid);
    expect(K.dodanyPoZapisie()).toBe(false);
    otworz(k); zapisz(k);
    await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
    expect([K.dodanyPoZapisie(), K.komunikat(k.pid)?.rodzaj]).toEqual([true, 'info']);
    expect(k.w.sessionStorage.getItem('vildaOtyloscDodanyWpis')).not.toContain(k.pid); // same numery wizyty i wpisów
    await k.rysuj();
    return { k, K };
  }

  it('po F5 (nowy moduł, ta sama karta przeglądarki) nadal true; w innej wizycie i bez wizyty false', async () => {
    const { k, K } = await dodany();
    const { VildaOtyloscKartaUI: _dawny, ...reszta } = k.w, strona = reszta;
    const { loadBrowserScript } = await import('../support/load-browser-script.mjs');
    loadBrowserScript('vilda_otylosc_karta_ui.js', strona);
    expect([strona.VildaOtyloscKartaUI.dodanyPoZapisie(), strona.VildaOtyloscKartaUI.komunikat(k.pid)]).toEqual([true, null]);
    k.w.sessionStorage.setItem('vildaCurrentPatientId', 'inny-fikcyjny'); expect(K.dodanyPoZapisie()).toBe(false);
    k.w.sessionStorage.setItem('vildaCurrentPatientId', k.pid);
    const stan = k.w.VildaHomeEncounter.state;
    k.w.VildaHomeEncounter.state = () => ({ ...stan(), visitId: V2 });
    expect(K.dodanyPoZapisie()).toBe(false);
    k.przejdz('bez'); k.w.VildaHomeEncounter.state = stan;
    expect(K.dodanyPoZapisie()).toBe(false);
  });

  it('dwa wpisy: usunięcie jednego nie gasi zdania, usunięcie obu tak, a „Cofnij” je przywraca', async () => {
    const k = await wWizycie(), K = k.w.VildaOtyloscKartaUI, stan = [];
    k.w.sessionStorage.setItem('vildaCurrentPatientId', k.pid);
    for (const data of ['2026-11-07', '2026-11-08']) {
      otworz(k); k.wDialogu('Od pacjenta').click(); k.wpisz({ vdoDate: data, vdoW: '68' }); zapisz(k);
      await vi.waitFor(() => expect([k.bladOkna(), !!k.dialog()]).toEqual([null, false]));
      await k.rysuj();
    }
    const kliknij = async (napis, data) => { if (napis === 'Usuń') k.usun(data); else k.przycisk(napis, data).click(); await vi.waitFor(() => expect([K.zapisBezOkna(k.pid), K.trwaZdarzenie(k.pid)]).toEqual([null, false])); await k.rysuj(); stan.push(K.dodanyPoZapisie()); };
    await kliknij('Usuń', '2026-11-08');
    await kliknij('Usuń', '2026-11-07');
    await kliknij('Cofnij');
    expect(stan).toEqual([true, false, true]);
  });

  it('blokada sejfu czyści znacznik i komunikat; wczytanie pacjenta tylko komunikat, a zapis wizyty („save”) go zostawia', async () => {
    const blokady = [], { k, K } = await dodany(), wczytano = (source) => k.doc.dispatchEvent({ type: 'vilda:patient-loaded', detail: { source, patientId: k.pid } });
    wczytano('save'); expect(K.komunikat(k.pid)?.rodzaj).toBe('info');
    wczytano('vault'); expect([K.komunikat(k.pid), K.dodanyPoZapisie()]).toEqual([null, true]);
    K.zapamietaj(k.pid, 'info', 'Fikcyjny');
    k.w.VildaVault = { ...k.w.VildaVault, onLock: (fn) => { blokady.push(fn); } };
    K.dodanyPoZapisie();
    blokady.forEach((fn) => fn());
    expect([blokady.length, K.komunikat(k.pid), K.dodanyPoZapisie()]).toEqual([1, null, false]);
  });

  it('zapis wizyty, usunięcie tego wpisu i wyczyszczenie danych go zdejmują', async () => {
    const { k, K } = await dodany();
    k.usun('2026-11-10');
    await vi.waitFor(() => expect(K.dodanyPoZapisie()).toBe(false));
    const drugi = await dodany();
    await nowaWizyta(drugi.k.U, '2026-11-12', drugi.k.pid);
    expect([drugi.K.dodanyPoZapisie(), drugi.K.komunikat(drugi.k.pid)]).toEqual([false, null]);
    const trzeci = await dodany();
    trzeci.k.doc.dispatchEvent({ type: 'vilda:user-state-cleared' });
    expect([trzeci.K.dodanyPoZapisie(), trzeci.K.komunikat(trzeci.k.pid)]).toEqual([false, null]);
  });
});
