import { describe, expect, it } from 'vitest';
import { KOTWICA_TYLKO_ODCZYT, monitorWTrybieEdycji, rodzaje, utworzAtrapeMonitoraGh, zrodlo }
  from '../support/gh-monitor-atrapa.mjs';

// P-GH-DO-KARTY etap 5a (decyzje właściciela E5 3–4 z 2026-12-12 i 5A 1–12 z 2026-12-13; makieta E5-5, E5-10, 5A1–5A3).
// GH w DocPro jest tylko do odczytu: punkty leczenia dodaje się i poprawia w Karcie pacjenta w Gabinecie. Na PRAWDZIWYM
// monitorze (gh_therapy_monitor.js w atrapie tests/support/gh-monitor-atrapa.mjs, opcja tylkoOdczyt: true — jak
// w produkcji):
// - Włączenie, Kontynuacja, Zakończenie, Wsteczny punkt, Edytuj i Usuń są nieaktywne z jednym dymkiem;
// - wywołanie ich obsługi (także wprost, jak atrybut onclick) niczego nie zapisuje i nie otwiera formularzy ani nakładek;
// - lista punktów i tabela zostają do podglądu.
// Logika zapisu monitora zostaje do etapu 5b jako droga cofnięcia 5a: kontrola pozytywna (tryb edycji) zapisuje punkt.
// Dane wyłącznie FIKCYJNE.

const POWOD = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
const punkt = (id, type, nadpisania = {}) => ({
  id, type, ageYears: 9, ageMonths: 0, weight: 32, height: 130, boneAge: null, dose: 0.025, doseUnit: 'mg/kg/d',
  drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.8,
  ...nadpisania,
});
const WLACZENIE = punkt('fikc-odczyt-start', 'start');
const KONTYNUACJA = punkt('fikc-odczyt-kont', 'continue', { ageYears: 10, weight: 36, height: 138, doseAbs: 0.9 });
const LISTA = [WLACZENIE, KONTYNUACJA];
const KARTA = { drug: 'Omnitrope 10 mg', weight: 36, perDayMg: 0.9, perWeekMg: 6.3 };
const WSTECZNY = {
  ghRetroType: 'continue', ghRetroProg: 'SNP', ghRetroDrug: 'Omnitrope 10 mg', ghRetroAge: '9', ghRetroAgeMonths: '6',
  ghRetroWeight: '33', ghRetroHeight: '133', ghRetroDose: '0.8',
};
const zapisy = (wpisy) => rodzaje(wpisy).filter((r) => r === 'M' || r === 'RM' || r === 'BC');
const PASEK = ['btnGhStart', 'btnGhContinue', 'btnGhEnd', 'btnGhRetro'];

function atrapaOdczytu() {
  const a = utworzAtrapeMonitoraGh({ tylkoOdczyt: true, punkty: LISTA, ghTherapyCalc: KARTA });
  a.wyczyscDziennik();
  return a;
}

function dymek(a, btn) {
  const wrap = btn.parentNode;
  const tip = wrap && wrap.querySelector ? wrap.querySelector('.gh-tip') : null;
  return {
    opakowanie: !!(wrap && wrap.classList && wrap.classList.contains('gh-tipwrap')),
    ariaDisabled: btn.getAttribute('aria-disabled'),
    znacznik: btn.hasAttribute('data-gh-wczesniejszy'),
    opis: tip ? btn.getAttribute('aria-describedby') === tip.id && !!tip.id : false,
    rola: tip ? tip.getAttribute('role') : null,
    tekst: tip ? tip.textContent : null,
  };
}
const DYMEK = { opakowanie: true, ariaDisabled: 'true', znacznik: true, opis: true, rola: 'tooltip', tekst: POWOD };

describe('P-GH-DO-KARTY 5a — GH w DocPro tylko do odczytu (prawdziwy monitor)', () => {
  it('jedna kotwica trybu w monitorze i w karcie GH: produkcja ma tryb tylko do odczytu', () => {
    const monitor = zrodlo('gh_therapy_monitor.js');
    expect(monitor.split(KOTWICA_TYLKO_ODCZYT)).toHaveLength(2);
    expect(monitor).toContain(`const GH_ODCZYT_POWOD = '${POWOD}';`);
    expect(monitorWTrybieEdycji(monitor)).not.toContain(KOTWICA_TYLKO_ODCZYT);
    const karta = zrodlo('gh_igf_therapy.js');
    expect(karta.split('var GH_TYLKO_ODCZYT = true;')).toHaveLength(2);
    expect(karta).toContain('Leczenie hormonem wzrostu prowadzisz w Karcie pacjenta. Tu dane są tylko do odczytu');
    expect(karta).toContain('id="ghTylkoOdczytKarta"');
  });

  it('lista i tabela do podglądu; karta oznaczona gh-odczyt; pasek, Edytuj i Usuń nieaktywne z jednym dymkiem', () => {
    const a = atrapaOdczytu();
    expect(a.stan().okno).toEqual(LISTA);
    expect(a.idWierszy()).toEqual(LISTA.map((p) => p.id));
    expect(a.pole('ghTherapyMonitorCard').classList.contains('gh-odczyt')).toBe(true);
    for (const id of PASEK) expect(dymek(a, a.pole(id)), id).toEqual(DYMEK);
    const tbody = a.pole('ghTherapyTbody');
    const wierszowe = [...tbody.querySelectorAll('.edit-gh-pt-btn'), ...tbody.querySelectorAll('.delete-gh-pt-btn')];
    expect(wierszowe).toHaveLength(4);
    for (const btn of wierszowe) expect(dymek(a, btn)).toEqual(DYMEK);
    // Każdy przycisk ma własny dymek (aria-describedby wskazuje inny element).
    const idDymkow = [...PASEK.map((id) => a.pole(id)), ...wierszowe].map((b) => b.getAttribute('aria-describedby'));
    expect(new Set(idDymkow).size).toBe(idDymkow.length);
  });

  it('Włączenie, Kontynuacja i Zakończenie z karty niczego nie zapisują', () => {
    for (const typ of ['start', 'continue', 'end']) {
      const a = atrapaOdczytu();
      const wpisy = a.dodajZKarty(typ);
      expect(zapisy(wpisy), typ).toEqual([]);
      expect(a.stan().okno, typ).toEqual(LISTA);
      expect(a.stan().modul, typ).toEqual(LISTA);
      expect(a.stan().komunikat, typ).toBeNull();
      expect(a.stan().powiadomienia, typ).toEqual([]);
    }
  });

  it('Wsteczny punkt: formularz się nie otwiera, a wywołanie zapisu wprost niczego nie dodaje', () => {
    const a = atrapaOdczytu();
    a.kliknij('btnGhRetro');
    expect(a.stan().wstecznyWidoczny).toBe(false);
    a.win.ghOpenRetroForm();
    expect(a.stan().wstecznyWidoczny).toBe(false);
    const wpisy = a.dodajWsteczny(WSTECZNY, { otworz: false });
    expect(zapisy(wpisy)).toEqual([]);
    expect(a.stan().okno).toEqual(LISTA);
  });

  it('Edytuj i Usuń: bez formularza edycji, bez nakładki potwierdzenia, bez zapisu', () => {
    const a = atrapaOdczytu();
    const poEdycji = a.edytuj(KONTYNUACJA.id, { weight: '37' }, 'continue');
    expect(zapisy(poEdycji)).toEqual([]);
    expect(a.stan().edycjaWidoczna).toBe(false);
    expect(a.pole('ghEditOverlay')).toBeNull();
    const poUsunieciu = a.usun(WLACZENIE.id);
    expect(zapisy(poUsunieciu)).toEqual([]);
    expect(a.pole('ghDeleteOverlay')).toBeNull();
    expect(a.stan().okno).toEqual(LISTA);
    expect(a.stan().modul).toEqual(LISTA);
  });

  it('kontrola pozytywna: ten sam monitor w trybie edycji (cofnięcie 5a) zapisuje punkt i nie zakłada dymków', () => {
    const a = utworzAtrapeMonitoraGh({ punkty: LISTA, ghTherapyCalc: KARTA, pola: { age: '11', ageMonths: '0' } });
    a.wyczyscDziennik();
    expect(a.pole('ghTherapyMonitorCard').classList.contains('gh-odczyt')).toBe(false);
    for (const id of PASEK) expect(a.pole(id).hasAttribute('data-gh-wczesniejszy'), id).toBe(false);
    const wpisy = a.dodajZKarty('continue');
    expect(zapisy(wpisy)).toEqual(['M', 'BC']);
    expect(a.stan().okno).toHaveLength(3);
  });
});
