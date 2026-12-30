// Teksty okna „+ Kontynuacja”/„Popraw” i sekcji „Wpisy leczenia” w otwartej wizycie i poza nią (P-OTYLOSC-DO-KARTY, etap 4, PR C) — każdy
// dosłownie, z warunkiem. PRODUKCYJNE moduły dziennika i karty na PRAWDZIWYM sejfie; atrapą są DOM, stan wizyty i formularz.
// Dane wyłącznie FIKCYJNE.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { DATY, V1, V2, doKosza, dopisz, karta, nowaWizyta, pacjent, punkt } from '../support/karta-wpisow-otylosci.mjs';

beforeEach(ustawZegar);

const DZIEN = '2026-11-10';
/** Pacjent z otwartą wizytą z 10.11.2026 bez wpisu z niej; wcześniejsze: Włączenie 10.05 i Kontynuacje. */
async function wolny(kontynuacje = [{ dateISO: '2026-09-17', dose: '1,7 mg / tydz.', weight: 70 }, { dateISO: '2026-11-05', dose: '2,4 mg / tydz.', weight: 68.4 }]) {
  const U = await urzadzenie('A'), w = await nowaWizyta(U, DZIEN);
  for (const x of kontynuacje) await dopisz(U, w.pid, x);
  return { U, w };
}
async function nowy(gdzie, nad, kontynuacje) {
  const { U, w } = await wolny(kontynuacje), k = await karta(U, w.pid, gdzie, w.wizyta, nad);
  k.przycisk('+\u00a0Kontynuacja').click();
  return Object.assign(k, { U, pid: w.pid });
}
const POMIAR = { weight: 67.9, height: 151.8 };
const wybrany = (k) => k.dialog().querySelectorAll('.vdo-chip').filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent.replace(/\u00a0/g, ' '));
const zapisz = (k) => k.okno().dispatch('submit');
const NOTKA_PACJENTA = 'Wpis zapisuje się od razu w dzienniku leczenia, także na innych Twoich urządzeniach. Nie tworzy wizyty i nie zmienia pomiarów z gabinetu.';

describe('nowy wpis: „Skąd pomiar”', () => {
  it('w otwartej wizycie trzy źródła, domyślnie „Z tej wizyty” z pomiarem tylko do odczytu', async () => {
    const k = await nowy('wizyta', { pomiar: POMIAR });
    expect(k.teksty('vdo-label')).toEqual(['Skąd pomiar', 'Pomiar z tej wizyty', 'Lek', 'Dawka', 'Komentarz (opcjonalnie)']);
    expect(k.teksty('vdo-chip').map((t) => t.replace(/\u00a0/g, ' '))).toEqual(['Z tej wizyty', 'Od pacjenta', 'Wcześniejszy z gabinetu']);
    expect(wybrany(k)).toEqual(['Z tej wizyty']);
    expect(k.teksty('vdo-skad-pomiar')).toEqual(['10.11.2026 · 67,9 kg · 151,8 cm']);
    expect(k.teksty('vdo-hint')).toEqual(['Od wpisu z 05.11.2026: −0,5 kg. Pomiar poprawisz w Analizie.', 'Z ostatniego wpisu. Zmiana leku — w DocPro.', 'Podpowiedziana z wpisu z 05.11.2026.',
      'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.']);
    expect(k.teksty('vdo-note')).toEqual(['Wpis zapisuje się od razu, także na innych Twoich urządzeniach.']);
  });

  it('w starszej wizycie dwa źródła, a dawka z wpisu sprzed jej dnia', async () => {
    const { U, w } = await wolny(), stara = { visitId: V1, clinicalDateISO: '2026-09-18' };
    const k = await karta(U, w.pid, 'wizyta', stara, { pomiar: { weight: 69.1, height: 151 }, starsza: true });
    k.przycisk('+\u00a0Kontynuacja').click();
    expect(k.teksty('vdo-chip')).toEqual(['Z tej wizyty', 'Od pacjenta']);
    expect(k.pole('vdoDose').value).toBe('1,7 mg / tydz.');
    expect(k.teksty('vdo-hint').slice(1)).toEqual(['Z wpisu z 17.09.2026. Zmiana leku — w DocPro.', 'Podpowiedziana z wpisu z 17.09.2026.',
      'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.']);
  });

  it.each([
    ['bez masy w wizycie', { weight: '', height: 151.8 }, '„Z tej wizyty” włączy się, gdy wpiszesz masę w Analizie.'],
    ['formularz jeszcze się wczytuje', { ...POMIAR, gotowy: false }, 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.'],
    ['dawna wizyta bez dnia pomiaru', { ...POMIAR, bezDaty: true }, 'Nie wiadomo, z którego dnia jest pomiar tej wizyty, więc nie można go użyć we wpisie.'],
  ])('%s: „Z tej wizyty” nieaktywne, powód pod przyciskami', async (_nazwa, pomiar, powod) => {
    const k = await nowy('wizyta', { pomiar, dataNiepewna: pomiar.bezDaty }), opis = k.wDialogu('Z tej wizyty').getAttribute('aria-describedby');
    expect([k.wDialogu('Z tej wizyty').disabled, wybrany(k), k.teksty('vdo-hint')[0], k.pole(opis).textContent]).toEqual([true, ['Od pacjenta'], powod, powod]);
    k.wDialogu('Z tej wizyty').click();
    expect(wybrany(k)).toEqual(['Od pacjenta']);
  });

  it('wizyta bez pewnej daty, ale z zapisanym dniem pomiaru, i zwykła wizyta bez dnia pomiaru: pomiar z datą, bez zgadywania', async () => {
    for (const nad of [{ pomiar: { ...POMIAR, dateISO: '2026-11-09' }, dataNiepewna: true }, { pomiar: { ...POMIAR, bezDaty: true } }]) {
      const k = await nowy('wizyta', nad);
      expect([wybrany(k), k.teksty('vdo-skad-pomiar')]).toEqual([['Z tej wizyty'], [`${nad.dataNiepewna ? '09' : '10'}.11.2026 · 67,9 kg · 151,8 cm`]]);
    }
  });

  it('dawna wizyta bez dnia pomiaru: „Wcześniejszy z gabinetu” nie mówi o dacie, której nikt nie zna', async () => {
    const k = await nowy('wizyta', { pomiar: { ...POMIAR, bezDaty: true }, dataNiepewna: true });
    k.wDialogu('Wcześniejszy z gabinetu').click();
    k.wpisz({ vdoDate: DZIEN, vdoW: '68' });
    zapisz(k);
    await vi.waitFor(() => expect([k.pole('vdoDateErr')?.textContent, k.dialog()]).toEqual([undefined, null]));
  });

  it('pomiar wizyty bez wzrostu: „wzrost —”, a podpowiedź o oknie oceny odsyła do Analizy; „Od pacjenta” dalej do pola', async () => {
    const lista0 = [punkt('a', '2026-01-17', { type: 'start' }), punkt('b', '2026-04-10', { dose: '2.4 mg / tydz.' })], U = await urzadzenie('A'), w = await nowaWizyta(U, DZIEN, undefined, undefined, lista0);
    const k = await karta(U, w.pid, 'wizyta', w.wizyta, { lista0, kryteria: true, pomiar: { weight: 67.9, height: null } });
    k.przycisk('+\u00a0Kontynuacja').click();
    expect(k.teksty('vdo-skad-pomiar')).toEqual(['10.11.2026 · 67,9 kg · wzrost —']);
    const OKNO = 'Trwa okno oceny ChPL (od 01.08.2026). Ostatni wzrost: 160 cm z 10.04.2026 — przed oknem. Wpisz wzrost';
    expect(k.teksty('vdo-info')).toEqual([`${OKNO} w Analizie; bez niego ocena odpowiedzi poczeka.`]);
    k.wDialogu('Od pacjenta').click();
    k.wpisz({ vdoDate: DZIEN, vdoW: '67,9' });
    expect(k.teksty('vdo-info')).toEqual([`${OKNO}, jeśli pacjent go zmierzył; bez niego ocena odpowiedzi poczeka.`]);
  });

  it('pomiar wizyty różny od wpisu dopiero na drugim miejscu po przecinku: bez ostrzeżenia', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar: { weight: 74.64, height: 163.04 } });
    expect(k.komunikat()).toBe('');
  });

  it.each([
    [{ weight: 67.4, height: 1635 }, 'Wzrost w tej wizycie (1635 cm) jest poza zakresem. Popraw go w Analizie.'],
    [{ weight: 674, height: 163.5 }, 'Masa w tej wizycie (674 kg) jest poza zakresem. Popraw ją w Analizie.'],
    [{ weight: 674, height: 1635 }, 'Masa w tej wizycie (674 kg) jest poza zakresem. Popraw ją w Analizie. Wzrost w tej wizycie (1635 cm) jest poza zakresem. Popraw go w Analizie.'],
  ])('pomiar wizyty poza zakresem %j: nowy wpis i „Popraw” mówią dlaczego i nic nie zapisują', async (pomiar, tekst) => {
    const k = await nowy('wizyta', { pomiar });
    zapisz(k);
    expect([k.bladOkna(), k.slad]).toEqual([tekst, []]);
    const x = await pacjent(), p = await karta(x.U, x.w.pid, 'wizyta', x.w.wizyta, { pomiar });
    p.przycisk('Popraw', DATY.gabinet).click();
    zapisz(p);
    expect([p.bladOkna(), p.slad]).toEqual([tekst, []]);
  });

  it('wizyta ma już wpis ze swoim pomiarem', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar: POMIAR });
    k.przycisk('+\u00a0Kontynuacja').click();
    expect([k.wDialogu('Z tej wizyty').disabled, k.teksty('vdo-hint')[0]]).toEqual([true, 'Ta wizyta ma już wpis leczenia — popraw go przez „Popraw”.']);
  });

  it.each([
    ['bez', 'Pomiar podany przez pacjenta. Pomiar z gabinetu wpiszesz w otwartej wizycie.'],
    ['okno', 'Pomiar podany przez pacjenta. Pomiar z gabinetu wpiszesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.'],
  ])('bez otwartej wizyty (%s): tylko od pacjenta', async (gdzie, zdanie) => {
    const k = await nowy(gdzie);
    expect([k.teksty('vdo-chip'), k.teksty('vdo-hint')[0], k.teksty('vdo-note')]).toEqual([[], zdanie, [NOTKA_PACJENTA]]);
  });

  it.each([
    ['nowa', POMIAR, 'Z tej wizyty', 'Wpis zapisuje się od razu, także na innych Twoich urządzeniach. Razem z nim zapisze się ta wizyta ze wszystkim, co jest już w formularzu.'],
    ['nowa', { weight: null }, 'Wcześniejszy z gabinetu', 'Wpis zapisuje się od razu, także na innych Twoich urządzeniach. Razem z nim zapisze się ta wizyta, choć nie ma w niej jeszcze masy.'],
    ['nowa', POMIAR, 'Od pacjenta', NOTKA_PACJENTA],
    ['wizyta', POMIAR, 'Wcześniejszy z gabinetu', 'Wpis zapisuje się od razu, także na innych Twoich urządzeniach.'],
    ['wizyta', POMIAR, 'Od pacjenta', NOTKA_PACJENTA],
  ])('notka: wizyta %s, pomiar %j, „%s”', async (gdzie, pomiar, skad, notka) => {
    const k = await nowy(gdzie, { pomiar });
    k.wDialogu(skad).click();
    expect(k.teksty('vdo-note')).toEqual([notka]);
  });

  it.each(['2026-11-10', '2026-11-11'])('„Wcześniejszy z gabinetu” z datą %s: błąd przy dacie, bez zapisu', async (data) => {
    const k = await nowy('wizyta', { pomiar: POMIAR });
    k.wDialogu('Wcześniejszy z gabinetu').click();
    expect(['vdoDate', 'vdoW', 'vdoH'].map((id) => k.pole(id).value)).toEqual(['', '', '']);
    k.wpisz({ vdoDate: data, vdoW: '68' });
    zapisz(k);
    expect(k.teksty('vdo-err')).toEqual(['To data pomiaru z tej wizyty albo późniejsza. Podaj wcześniejszą datę albo wybierz „Z tej wizyty”.']);
    expect(k.slad).toEqual([]);
  });
});

describe('„Popraw”', () => {
  async function popraw(co, gdzie, nad) {
    const x = await pacjent(), k = await karta(x.U, x.w.pid, gdzie, x.w.wizyta, nad);
    k.przycisk('Popraw', DATY[co]).click();
    return Object.assign(k, { U: x.U, id: x.id, wersje: x.wersje });
  }
  // We wpisie z tej wizyty: 74,6 kg i 163 cm z 10.11.2026.
  it.each([
    [{ weight: 74.6, height: 163 }, 'Pomiar poprawisz w Analizie.'],
    [{ weight: 67.4, height: 163 }, 'We wpisie jest jeszcze 74,6 kg. „Zapisz poprawkę” wstawi pomiar z wizyty.'],
    [{ weight: 74.6, height: 151.6 }, 'We wpisie jest jeszcze 163 cm. „Zapisz poprawkę” wstawi pomiar z wizyty.'],
    [{ weight: 67.4, height: 151.6 }, 'We wpisie jest jeszcze 74,6 kg i 163 cm. „Zapisz poprawkę” wstawi pomiar z wizyty.'],
    [{ weight: 74.6, height: 163, dateISO: '2026-11-09' }, 'We wpisie jest jeszcze 74,6 kg z 10.11.2026. „Zapisz poprawkę” wstawi pomiar z wizyty.'],
  ])('wpis z pomiarem tej wizyty, w wizycie %j', async (pomiar, zdanie) => {
    const k = await popraw('gabinet', 'wizyta', { pomiar });
    expect([k.teksty('vdo-label')[0], k.teksty('vdo-hint')]).toEqual(['Pomiar z tej wizyty', [zdanie, 'Zmiana leku — w DocPro.', 'Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.']]);
    expect(k.teksty('vdo-note')).toEqual(['Poprawka zapisuje się od razu, także na innych Twoich urządzeniach.']);
  });

  it('wpis bez wzrostu, w wizycie ze wzrostem', async () => {
    const { U, w } = await wolny([]);
    await dopisz(U, w.pid, { height: null, heightSource: null, weight: 67.4 }, { ...w.wizyta, pomiar: true });
    const k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar: { weight: 67.4, height: 151.8 } });
    k.przycisk('Popraw', DZIEN).click();
    expect(k.teksty('vdo-hint')[0]).toBe('We wpisie jest jeszcze 67,4 kg bez wzrostu. „Zapisz poprawkę” wstawi pomiar z wizyty.');
  });

  it.each([
    ['gabinet', { weight: null }, 'Źródło pomiaru zostaje bez zmian: gabinet.'],
    ['pacjent', POMIAR, 'Źródło pomiaru zostaje bez zmian: pacjent.'],
    ['mieszany', POMIAR, 'Źródło pomiaru zostaje bez zmian: masa – gabinet, wzrost – pacjent.'],
    ['odwrotny', POMIAR, 'Źródło pomiaru zostaje bez zmian: masa – pacjent, wzrost – gabinet.'],
  ])('%s: zdanie o źródle, w nowej wizycie notka według źródła', async (co, pomiar, zdanie) => {
    const k = await popraw(co, 'nowa', { pomiar });
    expect([k.teksty('vdo-hint')[0], k.teksty('vdo-note')]).toEqual([zdanie, [co === 'gabinet'
      ? 'Poprawka zapisuje się od razu, także na innych Twoich urządzeniach. Razem z nią zapisze się ta wizyta ze wszystkim, co jest już w formularzu.' : NOTKA_PACJENTA]]);
  });

  it('zapis bierze obecny pomiar wizyty i oznacza wersję jako jej pomiar', async () => {
    const k = await popraw('gabinet', 'wizyta', { pomiar: POMIAR });
    zapisz(k);
    await vi.waitFor(() => expect(k.dialog()).toBeNull());
    const ostatnia = (await k.wersje(k.id.gabinet)).find((v) => v.dane.weight !== 74.6);
    expect([ostatnia.dane.weight, ostatnia.dane.height, ostatnia.dane.weightSource, ostatnia.wizyta.pomiar]).toEqual([67.9, 151.8, 'gabinet', true]);
    await k.rysuj();
    expect(k.komunikat()).toBe(''); // po „Popraw” bez „Dodano wpis…” i bez ostrzeżenia
  });
});

describe('po dodaniu wpisu', () => {
  const KONIEC = ' Na koniec zapisz wizytę jak zwykle: „Zapisz zmiany” albo „Zakończ wizytę”.';
  it.each([
    ['wizyta', {}, 'Z tej wizyty', `Dodano wpis z 10.11.2026.${KONIEC}`],
    ['nowa', {}, 'Z tej wizyty', `Dodano wpis z 10.11.2026.${KONIEC}`],
    ['wizyta', { starsza: true }, 'Z tej wizyty', 'Dodano wpis z 10.11.2026.'],
    ['wizyta', {}, 'Od pacjenta', 'Dodano wpis z 08.11.2026.'],
    ['bez', {}, null, 'Dodano wpis z 08.11.2026.'],
    ['okno', {}, null, 'Dodano wpis z 08.11.2026.'],
  ])('%s %j „%s”', async (gdzie, nad, skad, tekst) => {
    const k = await nowy(gdzie, { pomiar: POMIAR, ...nad });
    if (skad !== 'Z tej wizyty') {
      if (skad) k.wDialogu(skad).click();
      k.wpisz({ vdoDate: '2026-11-08', vdoW: '68' });
    }
    zapisz(k);
    await vi.waitFor(() => expect(k.dialog()).toBeNull());
    expect(k.zmiana).toEqual({ nowy: true }); // karta przechodzi na „Wpisy”
    await k.rysuj();
    expect(k.komunikat()).toBe(tekst);
    if (gdzie !== 'wizyta' && gdzie !== 'nowa') return;
    expect(k.w.VildaOtyloscKartaUI.dodanyPoZapisie()).toBe(false); // inny pacjent w karcie przeglądarki
    k.w.sessionStorage.setItem('vildaCurrentPatientId', k.pid);
    expect(k.w.VildaOtyloscKartaUI.dodanyPoZapisie()).toBe(true);
  });

  it('pomiar wizyty zmieniony po dodaniu: ostrzeżenie zmienia się w miejscu i znika po powrocie, skasowaniu masy i przy zgodnych', async () => {
    const { U, w } = await pacjent(), pomiar = { weight: 74.6, height: 163 }, k = await karta(U, w.pid, 'wizyta', w.wizyta, { pomiar });
    const teraz = (zmiana) => { Object.assign(pomiar, zmiana); expect(k.w.VildaDziennikOtylosciUI.poZmianieWizyty(k.sekcja())).toBe(false); return k.komunikat(); };
    expect(k.komunikat()).toBe('');
    expect(teraz({ weight: 67.9 })).toBe('W wizycie jest 67,9 kg, a we wpisie 74,6 kg.Popraw');
    expect(teraz({ gotowy: false })).toBe('W wizycie jest 67,9 kg, a we wpisie 74,6 kg.Popraw');
    expect(teraz({ gotowy: true, height: 151.8 })).toBe('W wizycie jest 67,9 kg i 151,8 cm, a we wpisie 74,6 kg i 163 cm.Popraw');
    expect(teraz({ height: null })).toBe('W wizycie jest 67,9 kg bez wzrostu, a we wpisie 74,6 kg i 163 cm.Popraw');
    // „Popraw” stoi przy samym ostrzeżeniu, bo zwinięty wiersz go nie pokazuje, i otwiera okno właściwego wpisu.
    const wOstrzezeniu = () => k.sekcja().querySelector('.vdo-msg-warn').querySelectorAll('button');
    expect(wOstrzezeniu().map((x) => [x.textContent, x.getAttribute('aria-label')])).toEqual([['Popraw', 'Popraw wpis z 10.11.2026']]);
    wOstrzezeniu()[0].click();
    expect([k.pole('vdoDate').value, k.pole('vdoW').value]).toEqual(['2026-11-10', '67,9']); // masa z wizyty, jak w PR C
    k.wDialogu('Anuluj').click();
    await vi.waitFor(() => expect(k.dialog()).toBeNull());
    expect(teraz({ weight: null })).toBe('');
    expect(teraz({ weight: 74.6, height: 163 })).toBe('');
    expect(k.sekcja().querySelectorAll('.vdo-msg-warn button')).toEqual([]);
  });
});

describe('„Usuń” i „Przywróć”', () => {
  it.each([
    ['nowa', 'gabinet', 'Usunąć wpis z 10.11.2026? Usunięcie można cofnąć. Razem z tym zapisze się ta wizyta.', 'Przywrócić wpis z 10.11.2026? Razem z tym zapisze się ta wizyta.'],
    ['wizyta', 'gabinet', 'Usunąć wpis z 10.11.2026? Usunięcie można cofnąć.', null],
    ['nowa', 'mieszany', 'Usunąć wpis z 04.10.2026? Usunięcie można cofnąć.', null],
  ])('wizyta %s, wpis %s', async (gdzie, co, usun, przywroc) => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, gdzie, w.wizyta, { pomiar: POMIAR });
    k.przycisk('Usuń', DATY[co]).click();
    await vi.waitFor(() => expect(k.slad.at(-1)).toEqual(['odśwież']));
    expect(k.pytania).toEqual([usun]);
    krok();
    await k.rysuj();
    k.przycisk('Cofnij').click();
    await vi.waitFor(() => expect(k.slad.filter((x) => x[0] === 'odśwież')).toHaveLength(2));
    expect(k.pytania).toEqual([usun, przywroc].filter(Boolean));
    expect(k.slad.filter((x) => x[0] === 'wizyta')).toHaveLength(co === 'mieszany' ? 0 : 2);
  });
});

describe('sekcja', () => {
  const PIERWSZE = 'Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany. Wpis z masą od pacjenta nie tworzy wizyty i nie zmienia jej pomiarów.';
  it.each([
    ['wizyta', null, null, 'Tu — Kontynuacje.'],
    ['bez', 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w otwartej wizycie.', 'Przywrócisz w otwartej wizycie.', 'Tu — Kontynuacje z pomiarem od pacjenta.'],
    ['okno', 'Wpisy z pomiarem z gabinetu poprawisz i usuniesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.', 'Przywrócisz w Gabinecie, w otwartej wizycie.', 'Tu — Kontynuacje z pomiarem od pacjenta.'],
  ])('%s', async (gdzie, nadLista, zamiast, koniec) => {
    const { U, w } = await pacjent();
    await dopisz(U, w.pid, { dateISO: '2026-10-20' });
    const dawna = await karta(U, w.pid, 'wizyta', w.wizyta);
    dawna.przycisk('Usuń', '2026-10-20').click();
    await vi.waitFor(() => expect(dawna.slad.at(-1)).toEqual(['odśwież']));
    const k = await karta(U, w.pid, gdzie, w.wizyta);
    k.przycisk('Usunięte wpisy (1) ▾').click();
    await k.rysuj();
    expect(k.tekst()).toContain(PIERWSZE);
    expect(k.podpowiedzi().filter((t) => t.endsWith(koniec))).toHaveLength(1);
    expect(k.podpowiedzi().filter((t) => t.startsWith('Wpisy z pomiarem z gabinetu'))).toEqual(nadLista ? [nadLista] : []);
    const usuniety = k.sekcja().querySelector('.vdo-item-deleted');
    expect(usuniety.children.at(-1).textContent).toBe(zamiast || 'Przywróć');
  });

  // „wizyta usunięta” i „wizyty nie ma na tym urządzeniu”: dziennik-otylosci-wizyta.test.mjs.
  it('znaki przy datach', async () => {
    const { U, w } = await pacjent();
    await dopisz(U, w.pid, { dateISO: '2026-10-20' }, w.wizyta);
    const kosz = await nowaWizyta(U, '2026-10-12', w.pid, V2);
    await dopisz(U, w.pid, { dateISO: '2026-10-12' }, { ...kosz.wizyta, pomiar: true });
    await doKosza(U, kosz);
    const k = await karta(U, w.pid, 'wizyta', w.wizyta), znak = (data) => k.sekcja().querySelectorAll('.vdo-item').find((x) => x.getAttribute('data-date') === data).querySelector('.vdo-znak')?.textContent;
    await vi.waitFor(() => expect(['2026-11-10', '2026-10-20', '2026-10-12', '2026-10-05'].map(znak))
      .toEqual(['ta wizyta', 'dodano w tej wizycie', 'wizyta w koszu', undefined]));
  });

  it('otwarcie i zamknięcie wizyty wymaga nowych przycisków, a jej wczytywanie i zapis nie', async () => {
    const { U, w } = await pacjent(), k = await karta(U, w.pid, 'bez', w.wizyta), po = () => k.w.VildaDziennikOtylosciUI.poZmianieWizyty(k.sekcja());
    expect(po()).toBe(false);
    k.przejdz('zajeta'); expect(po()).toBe(false);
    k.przejdz('wizyta'); expect(po()).toBe(true);
    await k.rysuj();
    expect([po(), k.przyciski(DATY.gabinet)]).toEqual([false, ['Popraw', 'Usuń']]);
    k.przejdz('zajeta'); expect(po()).toBe(false);
    k.przejdz('bez'); expect(po()).toBe(true);
  });
});
