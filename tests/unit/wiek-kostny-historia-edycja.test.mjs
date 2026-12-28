import fs from 'node:fs';
import {describe, expect, it} from 'vitest';
import {atrapaDokumentu} from '../support/atrapa-dom-lekka.mjs';
import {wytnijFunkcje} from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ODCZYT w Historii: wiek kostny pomiaru na liście i w oknie „Edytuj”. Prawdziwe funkcje $r i hi wycięte
// z vilda_auth_ui.js. Do sejfu trafia wiek kostny tylko wtedy, gdy lekarz go zmienił. Dane wyłącznie fikcyjne.
const AUTH = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const wytnij = (nazwa) => { try { return wytnijFunkcje(AUTH, nazwa); } catch { return ''; } };
const FUNKCJE = ['e', 'GhBa', 'GhL', 'Wk_lata', 'Wk_ostrzezenieHistorii', 'measurementCopyNote', 'wiekLataMianownik', 'Le', '$r', 'hi'];
const tryb = (nazwa) => ({pro:() => nazwa === 'pro', free:() => nazwa === 'free', pending:() => false});

function strona({nazwa = 'pro', sejf = {}} = {}) {
  const doc = atrapaDokumentu(), okno = {document:doc, VildaGrowthMode:tryb(nazwa), CustomEvent:class { constructor(t) { this.type = t; } }, alert() {}};
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  // Jak w przeglądarce: atrybut value ustawia początkową wartość pola.
  const nowy = doc.createElement;
  doc.createElement = (tag) => {
    const el = Object.assign(nowy.call(doc, tag), {style:{setProperty() {}}, value:''}), wpisz = el.setAttribute;
    el.setAttribute = (n, v) => { wpisz.call(el, n, v); if (n === 'value') el.value = String(v); };
    return el;
  };
  const srodowisko = {i:okno, tl() {}, tr() {}, fr() {}, vr() {}, hr() {}, jt:() => sejf, Ot() {}, openPatientInHome:() => null, patientLoadCapture:() => ({}), patientLoadCurrent:() => true,
    Kt() {}, Bzw_czekaj:() => undefined, Bzw_koniec() {}, Bzw_usunieta:() => false, Bzw_blad:(b) => String(b && b.message)};
  const kod = FUNKCJE.map(wytnij).join('\n');
  const funkcje = new Function(...Object.keys(srodowisko), `${kod}\nreturn {$r, hi};`)(...Object.values(srodowisko));
  return {doc, ...funkcje};
}

const zdarzenie = (dodatki = {}) => ({type:'measurement', ageMonths:126, height:131.5, weight:26.5, bmi:15.3, ...dodatki});
const linie = (el) => el.children.map((x) => x.textContent);

describe('lista Historii: wiek kostny pomiaru', () => {
  it('pokazuje wiek kostny z przecinkiem przy BMI, a pomiar bez wieku kostnego — jak dotąd', () => {
    const {$r} = strona();
    expect(linie($r(zdarzenie({boneAgeYears:9.5})))).toEqual(['Wzrost 131.5 cm · Waga 26.5 kg', 'BMI 15.3 · Wiek kostny 9,5 l.']);
    expect(linie($r(zdarzenie({boneAgeYears:9.25})))[1]).toBe('BMI 15.3 · Wiek kostny 9,25 l.');
    expect(linie($r(zdarzenie()))).toEqual(['Wzrost 131.5 cm · Waga 26.5 kg', 'BMI 15.3']);
  });

  it('dwa różne wieki kostne pomiaru: krótkie ostrzeżenie z obiema wartościami', () => {
    const {$r} = strona();
    const el = $r(zdarzenie({boneAgeYears:9, boneAgeConflict:{liczona:9, wPunktach:[9.5]}}));
    const uwaga = el.querySelector('.vilda-timeline-bone-warning');
    expect(uwaga.textContent).toBe('⚠ Różne wieki kostne tego pomiaru: 9,0 l. i 9,5 l. Sprawdź wynik badania.');
    // Punkty leczenia nie zgadzają się ze sobą, a wiersz jest pusty: bez wartości przy pomiarze, z ostrzeżeniem.
    const bez = $r(zdarzenie({boneAgeYears:null, boneAgeConflict:{liczona:null, wPunktach:[9.5, 8]}}));
    expect(linie(bez)).toEqual(['Wzrost 131.5 cm · Waga 26.5 kg', 'BMI 15.3', '⚠ Różne wieki kostne tego pomiaru: 9,5 l. i 8,0 l. Sprawdź wynik badania.']);
    expect($r(zdarzenie({boneAgeYears:9})).querySelector('.vilda-timeline-bone-warning')).toBeNull();
  });

  it('w trybie Free lista bez zmian', () => {
    const {$r} = strona({nazwa:'free'});
    expect(linie($r(zdarzenie({boneAgeYears:9, boneAgeConflict:{liczona:9, wPunktach:[9.5]}})))).toEqual(['Wzrost 131.5 cm · Waga 26.5 kg', 'BMI 15.3']);
  });
});

describe('okno „Edytuj” pomiaru z Historii: „Wiek kostny (lata)”', () => {
  const PID = 'fikc-pacjent';
  async function okno({boneAgeYears = null, nazwa = 'pro'} = {}) {
    const zapisy = [], sejf = {isUnlocked:() => true, savePatient() {}, updateSnapshotPayload() {}, todayISO:() => '2026-12-20',
      getPatient:async () => ({snapshots:[{snapshotId:'s-1', payload:{user:{age:11, ageMonths:0, height:134.8, weight:28, sex:'M'}}}]}),
      updateMeasurementRow:async (pid, ref, zmiana) => { zapisy.push(zmiana); }};
    const s = strona({nazwa, sejf});
    await s.hi(PID, {mode:'edit', snapshotId:'s-1', rowRef:{current:false, uid:'m-1', dateISO:'2026-06-10', snapshotId:'s-1'},
      rowValues:{ageMonths:126, height:131.5, weight:26.5, boneAgeYears}});
    const pola = s.doc.body.querySelectorAll('input'), pole = pola.find((x) => x.id === 'vildaQuickMeasureBoneAge') || null;
    const zapisz = async () => { s.doc.body.querySelectorAll('button').find((b) => /^Zapisz/.test(b.textContent)).click(); await new Promise((r) => { setTimeout(r); }); };
    return {...s, pole, pola, zapisy, zapisz, blad:() => s.doc.body.querySelector('.vilda-quick-measure-error').textContent};
  }

  it('pole ma etykietę i podpowiedź powiązane z polem oraz wartość z przecinkiem', async () => {
    const o = await okno({boneAgeYears:9.5});
    expect(o.pole.value).toBe('9,5');
    const etykieta = o.doc.body.querySelectorAll('label').find((l) => l.getAttribute('for') === 'vildaQuickMeasureBoneAge');
    expect(etykieta.textContent).toBe('Wiek kostny (lata)');
    const opis = o.doc.body.querySelectorAll('div').find((x) => x.id === o.pole.getAttribute('aria-describedby'));
    expect(opis.textContent).toBe('Opcjonalnie. Wiek kostny z punktu leczenia GH poprawisz przy tym punkcie.');
    expect((await okno()).pole.value).toBe('');
  });

  it('nietknięte pole nie trafia do zapisu, także gdy lekarz zmienia inną wartość', async () => {
    const o = await okno({boneAgeYears:9.5});
    o.pola.find((x) => x.value === '131.5').value = '132';
    await o.zapisz();
    expect(o.zapisy).toEqual([{ageMonths:126, height:132, weight:26.5, dateISO:'2026-06-10'}]);
    const inaczej = await okno({boneAgeYears:9.5});
    inaczej.pole.value = ' 9.50 ';
    await inaczej.zapisz();
    expect(inaczej.zapisy[0]).not.toHaveProperty('boneAgeYears');
  });

  it.each([['przecinek', 9, '9,5', 9.5], ['kropka', 9, '9.5', 9.5], ['nowa wartość', null, '8,25', 8.25], ['górna granica', 9, '20', 20],
    ['usunięcie', 9, '', null]])('zmieniona wartość trafia do zapisu jako liczba albo null: %s', async (_, boneAgeYears, wpis, oczekiwany) => {
    const o = await okno({boneAgeYears});
    o.pole.value = wpis;
    await o.zapisz();
    expect(o.zapisy).toEqual([{ageMonths:126, height:131.5, weight:26.5, dateISO:'2026-06-10', boneAgeYears:oczekiwany}]);
  });

  it.each(['0', '-1', '20,5', '114', 'dziewięć'])('wartość %s poza zakresem: komunikat, fokus w polu, bez zapisu', async (wpis) => {
    const o = await okno({boneAgeYears:9});
    o.pole.value = wpis;
    await o.zapisz();
    expect(o.zapisy).toEqual([]);
    expect(o.blad()).toBe('Wiek kostny musi być większy od 0 i nie większy niż 20 lat.');
    expect(o.doc.activeElement).toBe(o.pole);
  });

  it('w trybie Free okno bez pola wieku kostnego', async () => {
    const o = await okno({boneAgeYears:9.5, nazwa:'free'});
    expect(o.pole).toBeNull();
    await o.zapisz();
    expect(o.zapisy[0]).not.toHaveProperty('boneAgeYears');
  });
});
