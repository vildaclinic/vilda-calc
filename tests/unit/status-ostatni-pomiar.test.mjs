import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-STATUS-OSTATNI-POMIAR: „Status” po wizycie bez pomiaru (tabela 17 wierszy w ALGORITHMS.md; czeka na akceptację właściciela).
//   1. VildaDziennikOtylosci.zrodloPomiaru — z której wizyty są masa i wzrost;
//   2. VildaDziennikOtylosci.pomiarStatusu — to źródło razem z dziennikiem leczenia i regułą „≈”;
//   3. vilda_auth_ui.js — funkcje Sp_* i miejsca, w których bieżąca wizyta zostaje bieżącą wizytą.
// Liczby z siatek i cały ekran sprawdza test w przeglądarce. Dane wyłącznie FIKCYJNE.
// Wiersze 11 i 12 (przyjęte przez właściciela 2026-12-30) mają osobny blok na końcu: przy wyłączeniu reguły usuwa się tylko ten blok.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');
const CYKLE = czytaj('vilda_cykle_leczenia.js');
const AUTH = czytaj('vilda_auth_ui.js');
const D = loadBrowserScript('vilda_cykle_leczenia.js', {}).VildaDziennikOtylosci;

// Dziecko ur. 04.07.2013, dorosła ur. 02.03.1984, prawie dorosła ur. 20.08.2008.
const DZIECKO = '2013-07-04';
const DOROSLA = '1984-03-02';
const PRAWIE = '2008-08-20';
const mies = (dob, d) => {
  const [a, b] = [dob, d].map((x) => x.split('-').map(Number));
  return (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0);
};
const wiz = (dob, dataISO, wzrost = null, masa = null, nad = {}) => ({ dataISO, wzrost, masa, wiekMies: mies(dob, dataISO), wiekDokl: null, ...nad });
const wpis = (dob, dateISO, weight, nad = {}) => {
  const m = mies(dob, dateISO);
  return { id: `w-${dateISO}`, type: 'continue', dateISO, ageYears: Math.floor(m / 12), ageMonths: m % 12, weight, weightSource: 'pacjent', height: null, ...nad };
};
const PUSTA = wiz(DZIECKO, '2026-12-03');
const WRZ = wiz(DZIECKO, '2026-09-10', 157, 64.5);
const MAJ = wiz(DZIECKO, '2026-05-14', 155, 62);
const daty = (z) => z && [z.masa, z.wzrost, z.pelny, z.baza].map((x) => x && x.dataISO);
const status = (wizyty, punkty) => D.pomiarStatusu(D.zrodloPomiaru(wizyty), punkty);

describe('zrodloPomiaru — z której wizyty są masa i wzrost', () => {
  it('ostatnia wizyta z masą i wzrostem — null, niczego nie zmieniamy', () => {
    expect(D.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', 158.4, 66.2), WRZ, MAJ])).toBeNull();
  });

  it('puste wizyty pod rząd — ostatnia wizyta z obiema wartościami, z jej wiekiem i datą', () => {
    const z = D.zrodloPomiaru([PUSTA, wiz(DZIECKO, '2026-11-05'), WRZ, MAJ]);
    expect(daty(z)).toEqual(['2026-09-10', '2026-09-10', '2026-09-10', '2026-09-10']);
    expect(z.baza).toMatchObject({ masa: 64.5, wzrost: 157, wiekMies: 158, dataISO: '2026-09-10' });
  });

  it('nigdy nie zmierzono albo nie ma czego dodać — null', () => {
    expect(D.zrodloPomiaru([PUSTA])).toBeNull();
    expect(D.zrodloPomiaru([PUSTA, wiz(DZIECKO, '2026-09-10')])).toBeNull();
    expect(D.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', null, 66.2), wiz(DZIECKO, '2026-09-10', null, 64)]), 'wzrostu nie ma nigdzie').toBeNull();
    expect(D.zrodloPomiaru([])).toBeNull();
    expect(D.zrodloPomiaru(null)).toBeNull();
  });

  it('wzrost i masa nigdy razem — każde z ostatniej wizyty, w której było', () => {
    expect(daty(D.zrodloPomiaru([PUSTA, wiz(DZIECKO, '2026-09-10', null, 64.5), wiz(DZIECKO, '2026-05-14', 155)]))).toEqual(['2026-09-10', '2026-05-14', null, '2026-05-14']);
  });

  it('wartość bez wieku pomiaru się nie liczy; brak daty nie przeszkadza', () => {
    expect(daty(D.zrodloPomiaru([PUSTA, { ...WRZ, wiekMies: null }, MAJ]))[3]).toBe('2026-05-14');
    expect(D.zrodloPomiaru([PUSTA, { ...WRZ, dataISO: null }]).baza).toMatchObject({ dataISO: null, wiekMies: 158, masa: 64.5 });
  });

  it('wyłączenie reguły wierszy 11 i 12 to jedna zmiana: połowa pomiaru jak dotąd, pusta wizyta działa dalej', () => {
    const linia = /var POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = (?:true|false);/g;
    expect(CYKLE.match(linia)).toHaveLength(1);
    const w = {};
    new Function('window', 'globalThis', CYKLE.replace(linia, 'var POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = false;'))(w, w);
    const N = w.VildaDziennikOtylosci;
    expect(N.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', null, 66.2), WRZ])).toBeNull();
    expect(N.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', 158.4), WRZ])).toBeNull();
    expect(daty(N.zrodloPomiaru([PUSTA, WRZ]))[3]).toBe('2026-09-10');
  });
});

describe('pomiarStatusu — źródło razem z dziennikiem leczenia', () => {
  it('wszystko z jednej wizyty — null (zwykłe kafelki); wpis nie nowszy od tej wizyty niczego nie zmienia', () => {
    expect(status([PUSTA, WRZ], [])).toBeNull();
    expect(status([PUSTA, WRZ], null)).toBeNull();
    expect(status([PUSTA, WRZ], [wpis(DZIECKO, '2026-09-10', 64.1)]), 'ta sama data: liczy się wizyta').toBeNull();
    expect(D.pomiarStatusu(null, [wpis(DZIECKO, '2026-12-08', 65)])).toBeNull();
  });

  it('wiersze 3 i 6: masa pacjenta po pustej wizycie, „≈” do 3 miesięcy, dalej wartość zmierzona', () => {
    const m = status([PUSTA, WRZ, MAJ], [wpis(DZIECKO, '2026-12-03', 65.1, { type: 'end' })]);
    expect(m.masa).toEqual({ wartosc: 65.1, wiekMies: 160, wiekDokl: null, dataISO: '2026-12-03', dataZ: null, zrodlo: 'pacjent', zWizyty: false });
    expect(m.wzrost).toMatchObject({ wartosc: 157, wiekMies: 158, dataISO: '2026-09-10', zrodlo: 'gabinet' });
    expect([m.tryb, m.masaPodKreska.masa, m.odniesienie.dataISO, m.brak]).toEqual(['szacunek', 64.5, '2026-09-10', null]);
    const s = status([PUSTA, wiz(DZIECKO, '2025-06-10', 149.2, 54.8)], [wpis(DZIECKO, '2026-12-08', 65.1)]);
    expect([s.tryb, s.wzrost.wiekMies, s.odniesienie.masa]).toEqual(['zmierzone', 143, 54.8]);
  });

  it('granica 3 miesięcy między wzrostem z wizyty a masą z wizyty', () => {
    const tryb = (d) => status([wiz(DZIECKO, '2026-12-20'), wiz(DZIECKO, d, null, 66.2), WRZ], []).tryb;
    expect([tryb('2026-12-10'), tryb('2026-12-11')]).toEqual(['szacunek', 'zmierzone']);
  });

  it('wiersz 4: dorosła — pełne BMI; wiersz 13: wzrost sprzed 18. urodzin — zmierzone', () => {
    expect(status([wiz(DOROSLA, '2026-12-03'), wiz(DOROSLA, '2026-09-10', 168, 99.5)], [wpis(DOROSLA, '2026-12-03', 95.2)]).tryb).toBe('pelne');
    const m = status([wiz(PRAWIE, '2026-12-03'), wiz(PRAWIE, '2026-05-14', 165.5, 88)], [wpis(PRAWIE, '2026-12-08', 85.4)]);
    expect([m.tryb, m.masa.wiekMies, m.wzrost.wiekMies]).toEqual(['zmierzone', 219, 212]);
  });

  it('granica 18 lat: oba pomiary od 216. miesiąca — pełne BMI, wzrost miesiąc wcześniej — „≈”', () => {
    const tryb = (wW) => status([PUSTA, wiz(DZIECKO, '2026-12-02', null, 80, { wiekMies: 217 }), wiz(DZIECKO, '2026-11-05', 170, 81, { wiekMies: wW })], []).tryb;
    expect([tryb(216), tryb(215)]).toEqual(['pelne', 'szacunek']);
  });

  it('wiersze 14 i 15: wpis z gabinetu z masą i wzrostem — wszystko z tego dnia, bez masy pod kreską', () => {
    const g = { weightSource: 'gabinet', height: 158.4, heightSource: 'gabinet' };
    const m = status([PUSTA, WRZ], [wpis(DZIECKO, '2026-12-08', 65.1, g)]);
    expect([m.tryb, m.masa.dataISO, m.wzrost.dataISO, m.masaPodKreska, m.odniesienie]).toEqual(['pomiar', '2026-12-08', '2026-12-08', null, null]);
    // wizyta z 10.09 jest w Koszu, więc nie ma jej na liście, a jej wpis leczenia nadal się liczy
    expect(status([PUSTA, MAJ], [wpis(DZIECKO, '2026-09-10', 64.5, { ...g, height: 157 })])).toMatchObject({ tryb: 'pomiar', masa: { dataISO: '2026-09-10' } });
  });

  it('wiersz 16: nigdy razem — oba z datami, bez pomiaru odniesienia', () => {
    const m = status([PUSTA, wiz(DZIECKO, '2026-09-10', null, 64.5), wiz(DZIECKO, '2026-05-14', 155)], []);
    expect([m.masa.dataISO, m.wzrost.dataISO, m.tryb, m.odniesienie]).toEqual(['2026-09-10', '2026-05-14', 'zmierzone', null]);
  });

  it('pod kreską stoi ostatnia masa z gabinetu: z wizyty z samą masą albo z wpisu leczenia bez wzrostu', () => {
    const pod = (wizyty, punkty) => { const m = status(wizyty, punkty); return [m.masa.wartosc, m.masaPodKreska?.masa, m.masaPodKreska?.dataISO, m.odniesienie?.dataISO]; };
    const pacjent = wpis(DZIECKO, '2026-12-08', 65.1), gabinet = (d, kg) => wpis(DZIECKO, d, kg, { weightSource: 'gabinet' });
    expect(pod([PUSTA, wiz(DZIECKO, '2026-11-20', null, 66.2), WRZ], [pacjent])).toEqual([65.1, 66.2, '2026-11-20', '2026-09-10']);
    expect(pod([PUSTA, WRZ], [gabinet('2026-11-05', 63), pacjent]), 'wpis nowszy od wizyty').toEqual([65.1, 63, '2026-11-05', '2026-09-10']);
    expect(pod([PUSTA, WRZ], [gabinet('2026-08-05', 63), pacjent]), 'wpis starszy od wizyty').toEqual([65.1, 64.5, '2026-09-10', '2026-09-10']);
    expect(pod([PUSTA, WRZ], [wpis(DZIECKO, '2026-11-05', 63), pacjent]), 'wcześniejsza masa od pacjenta się nie liczy').toEqual([65.1, 64.5, '2026-09-10', '2026-09-10']);
    expect(pod([PUSTA, WRZ], [gabinet('2026-11-05', 63)]), 'nowa masa z gabinetu nie powtarza się pod kreską').toEqual([63, 64.5, '2026-09-10', '2026-09-10']);
  });

  it('masa i wzrost z jednego dnia, ale z dwóch zapisów — zwykła wartość', () => {
    const m = status([PUSTA, wiz(DZIECKO, '2026-11-20', 158.4), WRZ], [wpis(DZIECKO, '2026-11-20', 65.1)]);
    expect([m.tryb, m.masa.wartosc, m.wzrost.wartosc, m.masaPodKreska.masa]).toEqual(['pomiar', 65.1, 158.4, 64.5]);
  });

  it('wzrost nowszy od masy (dwie wcześniejsze wizyty) — u dziecka bez „≈” i brak masy, u dorosłej pełne BMI', () => {
    const m = status([PUSTA, wiz(DZIECKO, '2026-11-20', 158.4), WRZ], []), a = status([wiz(DOROSLA, '2026-12-03'), wiz(DOROSLA, '2026-11-20', 168), wiz(DOROSLA, '2026-09-10', 168, 99.5)], []);
    expect([m.tryb, m.brak, m.odniesienie.dataISO]).toEqual(['zmierzone', 'masa', '2026-09-10']);
    expect([a.tryb, a.brak]).toEqual(['pelne', null]);
  });

  it('wizyta bez pewnej daty — rozstrzyga miesiąc życia', () => {
    const bezDaty = { ...WRZ, dataISO: null };
    expect(status([PUSTA, bezDaty], [wpis(DZIECKO, '2026-09-20', 65)]), 'ten sam miesiąc życia').toBeNull();
    expect(status([PUSTA, bezDaty], [wpis(DZIECKO, '2026-10-20', 65)]).masa.wartosc).toBe(65);
  });

  it('bez pewnego odstępu między wzrostem a masą dziecka nie ma „≈”', () => {
    const tryb = (wzr, masa) => { const m = status([PUSTA, { ...wiz(DZIECKO, '2026-11-20', null, 66.2), ...masa }, { ...WRZ, ...wzr }], []); return [m.tryb, m.odstepPewny]; };
    const reczny = { wiekPewny: false, wiekMies: 156 }, dzien = (dataZ) => ({ ...reczny, dataZ });
    expect(tryb(dzien('wizyta'), dzien('wizyta')), 'dni obu wizyt wystarczą').toEqual(['szacunek', true]);
    expect(tryb({ ...dzien('wizyta'), dataISO: '2025-12-15' }, dzien('wizyta')), 'ten sam wpisany wiek, a między wizytami 11 miesięcy').toEqual(['zmierzone', true]);
    expect(tryb(dzien('zapis'), dzien('wizyta')), 'dawny zapis: pomiar mógł być wcześniej').toEqual(['zmierzone', false]);
    expect(tryb(dzien('zapis'), { ...dzien('zapis'), dataISO: '2026-09-10' }), 'ten sam dzień zapisu').toEqual(['zmierzone', false]);
    expect(tryb({ ...reczny, dataISO: null }, dzien('wizyta')), 'tylko wiek wpisany ręcznie').toEqual(['zmierzone', false]);
    expect(tryb({ dataISO: null }, {}), 'wiek z daty urodzenia — reguła jak dotąd').toEqual(['szacunek', true]);
    const a = status([PUSTA, { ...wiz(DOROSLA, '2026-11-20', null, 96.3), ...dzien('wizyta'), wiekMies: 504 }, { ...wiz(DOROSLA, '2024-03-10', 168, 99.5), ...dzien('zapis'), wiekMies: 504 }], []);
    expect(a.tryb, 'dorosła: wzrost się nie zmienia').toBe('pelne');
  });
});

// ── Karta: prawdziwe funkcje wycięte z vilda_auth_ui.js ──────────────────────────────────────────────────────────
function fragment(od, dok) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(dok, i + od.length);
  if (i < 0 || j < 0 || AUTH.indexOf(od, i + 1) >= 0) throw new Error(`vilda_auth_ui.js: ${od}`);
  return AUTH.slice(i, j);
}
const KOD = [fragment('function e(t,a,n){', 'function oe('), fragment('function et(ct){', 'var Wt="";'),
  fragment('function Sp_dataPL(', '/* KONIEC P-STATUS-DZIENNIK */'), fragment('function Ob_dzSiatki(', 'function Ob_zrMetryki(')].join('\n');
const SIATKA = { 36: [1, 23.5, 0.1], 216: [1, 23.5, 0.1] }; // syntetyczna: sprawdzamy wybór wartości i wieku, nie normę

function srodowisko() {
  const doc = atrapaDokumentu();
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  const w = { document: doc }, bledy = [], sluchacze = [], centyle = [];
  loadBrowserScript('vilda_cykle_leczenia.js', w);
  loadBrowserScript('vilda_bmi.js', w);
  w.VildaBmi.ustawDane({ LMS_BMI_OLAF_GIRLS: SIATKA, LMS_BMI_OLAF_BOYS: SIATKA });
  w.vildaWiekPomiaruMies = (r, _iso, pelne) => (r.user.measuredAtISO ? pelne + 0.2 : null);
  const K = new Function('i', 'Ot', 'Le', 'Ob_dzSluchacze', 'Ob_dzPunkty', `${KOD}
    return { xt, et, St, Sp_zrodlo, Sp_opisZrodla, Sp_model, Sp_kafelki, Sp_nota, Sp_sekcja, Ob_dzSiatki };`)(
    w, (k, x) => bledy.push([k, String(x && x.stack || x)]), (m) => `${Math.floor(m / 12)} lat ${m % 12} mies.`, sluchacze, (r) => r.punkty);
  const En = (wartosc, plec, lata, metryka, zrodlo, wp) => { centyle.push([wartosc, Math.round(lata * 12), metryka, wp.wiekMies]); return { percentile: 50 }; };
  const vault = { calcAgeFromDOB: (dob, iso) => ({ totalMonths: mies(dob, iso.slice(0, 10)) }) };
  return { w, doc, K, bledy, sluchacze, centyle, En, vault };
}
let numer = 0;
const wiersz = (dob, data, height = null, weight = null, nad = {}) => {
  const m = mies(dob, data), id = `mig-${numer += 1}`;
  return { snapshotId: id, savedAtISO: `${data}T10:00:00`, clinicalDateISO: data, origin: 'explicit',
    payload: { user: { dobISO: dob, age: Math.floor(m / 12), ageMonths: m % 12, height, weight, ...(height || weight ? { measuredAtISO: data } : {}), ...nad } } };
};
/** Sekcja „Pomiar” tak, jak buduje ją showPatientCard: wiersze getPatientVisits → źródło → kafelki. */
function sekcja(wiersze, { punkty = [], plec = 'F', kafelki } = {}) {
  const s = srodowisko(), { K } = s, c = wiersze[0], u = c.payload.user;
  const zrodlo = K.Sp_zrodlo(wiersze, c, { wiekMies: u.age * 12 + u.ageMonths, vault: s.vault, populacja: 'OGOLNA' });
  if (!zrodlo) return { ...s, zrodlo };
  const host = s.doc.body.appendChild(s.doc.createElement('div')), b = zrodlo.baza;
  const bazowe = kafelki || [['Wzrost', b.wzrost && `${b.wzrost} cm`], ['Waga', b.masa && `${b.masa} kg`], ['BMI', b.masa && b.wzrost && '26 kg/m²'], ["Wskaźnik Cole'a", '138%']]
    .filter((x) => x[1]).map(([l, v]) => K.xt(l, v, '92. centyl', 'improve', null));
  const o = { host, zrodloPomiaru: zrodlo, bezPlci: !plec, kafelki: bazowe, nota: K.Sp_opisZrodla(b), patientId: 'pac-1', rekord: { punkty }, notatki: [], migawka: c, user: u,
    wiekMies: b.wiekMies, wiekDokladny: b.wiekDokl, masa: b.masa, wzrost: b.wzrost, plec, zrodlo: 'OLAF', populacja: 'OGOLNA', bmi: s.w.VildaBmi,
    odniesienieDoroslego: { wiekMies: 216, zrodlo: 'OLAF' }, vault: s.vault, xt: K.xt, et: K.et, St: K.St, En: s.En };
  const wynik = K.Sp_sekcja(o);
  const siatka = () => host.children[host.children.length - 1];
  return { ...s, zrodlo, host, bazowe, wynik, siatka, nota: () => host.querySelectorAll('.vilda-patient-age-note').map((x) => x.textContent)[0] ?? null,
    kafle: () => siatka().children.map((k) => ({
      klasa: k.className.replace(/vilda-patient-stat/g, '').trim(),
      tekst: k.querySelectorAll('.vilda-patient-stat-label, .vilda-patient-stat-value, .vilda-patient-stat-sub, .vilda-patient-stat-extra, .vilda-patient-stat-zr, .vilda-patient-stat-zm-k, .vilda-patient-stat-zm-v').map((x) => x.textContent) })) };
}

describe('Sp_zrodlo — wizyty z sejfu', () => {
  it('data i wiek zawsze ze źródła; data z pomiaru, zapisu albo potwierdzonej wizyty', () => {
    const z = (r) => { const s = srodowisko(), c = wiersz(DZIECKO, '2026-12-03'); return s.K.Sp_zrodlo([c, r], c, { wiekMies: 160, vault: s.vault }).baza; };
    expect(z(wiersz(DZIECKO, '2026-09-10', 157, 64.5))).toMatchObject({ dataISO: '2026-09-10', wiekMies: 158, wiekDokl: 158.2 });
    expect(z({ ...wiersz(DZIECKO, '2026-09-10', 157, 64.5, { measuredAtISO: null }), savedAtISO: '2026-12-01T10:00:00' }).dataISO, 'późniejszy zapis').toBe('2026-09-10');
    expect(z({ ...wiersz(DZIECKO, '2026-09-10', 157, 64.5, { measuredAtISO: null }), savedAtISO: '2026-09-25T10:00:00' }).dataISO, 'zapis w tym samym miesiącu życia').toBe('2026-09-10');
    expect(z({ ...wiersz(DZIECKO, '2026-09-10', 157, 64.5, { measuredAtISO: null }), savedAtISO: '2026-12-01T10:00:00', origin: 'legacy-inferred' })).toMatchObject({ dataISO: null, wiekMies: 158 });
    expect(z(wiersz(DZIECKO, '2026-09-10', 157, 64.5, { age: null, ageMonths: null })).wiekMies, 'wiek na dzień pomiaru, nie na dziś').toBe(158);
  });

  it('korekta usuwająca pomiar: liczy się obowiązująca, pusta wersja', () => {
    const s = srodowisko(), c = wiersz(DZIECKO, '2026-12-03');
    expect(s.K.Sp_zrodlo([c, wiersz(DZIECKO, '2026-09-10'), wiersz(DZIECKO, '2026-05-14', 155, 62)], c, { wiekMies: 160, vault: s.vault }).baza.dataISO).toBe('2026-05-14');
  });

  it('starsza wizyta, zapis spoza listy, pomiar bez wieku i pełna wizyta — null', () => {
    const s = srodowisko(), stara = wiersz(DZIECKO, '2026-05-14'), nowa = wiersz(DZIECKO, '2026-09-10', 157, 64.5), k = { wiekMies: 154, vault: s.vault };
    expect(s.K.Sp_zrodlo([nowa, stara, wiersz(DZIECKO, '2026-02-01', 153, 60)], stara, k), 'nowsza wizyta ma pomiar').toBeNull();
    expect(s.K.Sp_zrodlo([nowa], stara, k)).toBeNull();
    expect(s.K.Sp_zrodlo([nowa, wiersz(DZIECKO, '2026-02-01', 153, 60)], nowa, k)).toBeNull();
    const pol = wiersz(DZIECKO, '2026-12-03', null, 66.2);
    expect(s.K.Sp_zrodlo([pol, nowa], pol, { wiekMies: null, vault: s.vault })).toBeNull();
    expect(s.K.Sp_zrodlo(null, nowa, k)).toBeNull();
  });
});

describe('Sekcja „Pomiar”', () => {
  const WR = () => wiersz(DZIECKO, '2026-09-10', 157, 64.5);

  it('wiersz 1: zwykłe kafelki z datą i wiekiem pomiaru; wpis pacjenta i jego usunięcie odświeżają sekcję', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03'), WR()]);
    expect(x.nota()).toBe('Pomiar z 10.09.2026, w wieku 13 lat 2 mies.');
    expect(x.siatka().children).toEqual(x.bazowe);
    x.sluchacze[0].fn({ punkty: [wpis(DZIECKO, '2026-12-08', 65.1)] });
    expect(x.siatka().getAttribute('data-pomiar')).toBe('szacunek');
    expect(x.nota()).toContain('Masa z 08.12.2026 — od pacjenta (Wpisy leczenia). Wzrost z 10.09.2026 — gabinet.');
    x.sluchacze[0].fn({ punkty: [] });
    expect(x.siatka().children).toEqual(x.bazowe);
    expect(x.nota()).toBe('Pomiar z 10.09.2026, w wieku 13 lat 2 mies.');
    expect(x.bledy).toEqual([]);
  });

  it('pomiar bez pewnej daty: dzień wizyty albo zapisu, a bez niego „z wcześniejszej wizyty”', () => {
    const opis = (x) => srodowisko().K.Sp_opisZrodla({ dataISO: '2024-03-10', wiekMies: 158, ...x });
    expect(opis({ dataZ: 'wizyta' })).toBe('Pomiar z wizyty 10.03.2024, w wieku 13 lat 2 mies.');
    expect(opis({ dataZ: 'zapis' })).toBe('Pomiar z zapisu 10.03.2024, w wieku 13 lat 2 mies.');
    expect(opis({ dataISO: null, dataZ: null })).toBe('Pomiar z wcześniejszej wizyty, w wieku 13 lat 2 mies.');
  });

  it('kartoteka bez daty urodzenia: dni wizyt w kafelkach i zdaniu, próg 3 miesięcy z tych dni', () => {
    const bez = (d, h, w, nad = {}) => wiersz(DZIECKO, d, h, w, { dobISO: null, measuredAtISO: null, age: 13, ageMonths: 0, ...nad });
    const PACJENT = [wpis(DZIECKO, '2026-12-08', 65.1)];
    const x = sekcja([bez('2026-12-03'), bez('2025-12-15', 155, 62)], { punkty: PACJENT });
    expect(x.kafle()[0].tekst.at(-1)).toBe('wizyta 15.12.2025gabinet');
    expect(x.kafle()[2].tekst).toEqual(expect.arrayContaining(['z wizyty 15.12.2025', 'potrzebny pomiar wzrostu']));
    expect(x.nota()).toContain("BMI i wskaźnik Cole'a z wizyty 15.12.2025: wzrost ma ponad 3 miesiące");
    const zapis = { ...bez('2026-11-15', 155, 62), origin: 'legacy-inferred' };
    const y = sekcja([bez('2026-12-03'), zapis], { punkty: PACJENT });
    expect(y.kafle()[0].tekst.at(-1)).toBe('zapis 15.11.2026gabinet');
    expect(y.siatka().getAttribute('data-pomiar')).toBe('zmierzone');
    expect(y.nota()).toBe("Masa z 08.12.2026 — od pacjenta (Wpisy leczenia). Wzrost z zapisu 15.11.2026 — gabinet. BMI i wskaźnik Cole'a z zapisu 15.11.2026."
      + ' Nie wiadomo, ile czasu minęło między tymi pomiarami, więc BMI nie jest przeliczane z nowej masy.');
    // data pomiaru zapisana w wizycie jest pewna także bez daty urodzenia
    const z = sekcja([bez('2026-12-03'), bez('2026-11-15', 155, 62, { measuredAtISO: '2026-11-15' })], { punkty: PACJENT });
    expect([z.kafle()[0].tekst.at(-1), z.siatka().getAttribute('data-pomiar')]).toEqual(['15.11.2026gabinet', 'szacunek']);
    expect([...x.bledy, ...y.bledy, ...z.bledy]).toEqual([]);
  });

  it('wiersz 13: 18 lat przy masie, 17 przy wzroście — bez oceny masy i bez wskaźnika Cole’a', () => {
    const x = sekcja([wiersz(PRAWIE, '2026-12-03'), wiersz(PRAWIE, '2026-05-14', 165.5, 88)], { punkty: [wpis(PRAWIE, '2026-12-08', 85.4)] });
    expect(x.kafle().map((k) => k.tekst[0])).toEqual(['Wzrost', 'Waga', 'BMI']);
    expect(x.kafle()[1]).toEqual({ klasa: '', tekst: ['Waga', '85,4 kg', '08.12.2026pacjent', '14.05.2026gabinet', '88,0 kg · 50. centyl'] });
    expect(x.kafle()[2].tekst).toEqual(expect.arrayContaining(['z pomiaru 14.05.2026', 'potrzebny pomiar wzrostu']));
  });

  it('wiersz 16: wzrost i masa nigdy razem — dwa kafelki z datami, bez BMI', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03'), wiersz(DZIECKO, '2026-09-10', null, 64.5), wiersz(DZIECKO, '2026-05-14', 155)]);
    expect(x.kafle().map((k) => k.tekst)).toEqual([['Wzrost', '155,0 cm', '50. centyl', '14.05.2026gabinet'], ['Waga', '64,5 kg', '50. centyl', '10.09.2026gabinet']]);
  });

  it('wiersz 17: brak płci — same liczby, a nowsza masa z datą i dopiskiem', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03'), WR()], { plec: '' });
    expect(x.kafle()).toEqual([{ klasa: '', tekst: ['Wzrost', '157 cm'] }, { klasa: '', tekst: ['Waga', '64.5 kg'] }, { klasa: '', tekst: ['BMI', '26 kg/m²'] }]);
    expect(x.siatka().hasAttribute('data-bez-plci')).toBe(true);
    x.sluchacze[0].fn({ punkty: [wpis(DZIECKO, '2026-12-08', 65.1)] });
    expect(x.kafle().map((k) => k.klasa)).toEqual(['', '', '--szac']);
    expect(x.kafle()[1].tekst).toEqual(['Waga', '65,1 kg', '08.12.2026pacjent', '10.09.2026gabinet', '64,5 kg']);
    expect(x.kafle()[2].tekst).toEqual(['BMI', '≈ 26,4 kg/m²', 'masa 08.12 · wzrost 10.09', 'zmierzone 10.09.2026', '26,2']);
    expect(x.nota()).not.toContain('Cole');
    expect(x.centyle).toEqual([]);
    expect(x.bledy).toEqual([]);
  });

  it('masa z dziennika starsza niż wzrost z wizyty: zdanie mówi, skąd jest BMI', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03'), wiersz(DZIECKO, '2026-11-20', 158.4), WR()], { punkty: [wpis(DZIECKO, '2026-11-05', 65.1)] });
    expect(x.nota()).toBe("Masa z 05.11.2026 — od pacjenta (Wpisy leczenia). Wzrost z 20.11.2026 — gabinet. BMI i wskaźnik Cole'a z pomiaru 10.09.2026, bo masa jest starsza niż wzrost.");
  });
});

describe('siatki: wizyta bez pomiaru nie zasłania masy pacjenta z tego samego miesiąca', () => {
  it('Karta (Ob_dzSiatki)', () => {
    const { K } = srodowisko(), punkty = [wpis(DZIECKO, '2026-12-03', 65.1)];
    expect(K.Ob_dzSiatki([], punkty, { ageMonths: 160, weight: null, height: null, sex: 'F' }).map((p) => p.weight)).toEqual([65.1]);
    expect(K.Ob_dzSiatki([], punkty, { ageMonths: 160, weight: 66.2, height: null, sex: 'F' })).toEqual([]);
    expect(K.Ob_dzSiatki([], punkty, { ageMonths: 160, weight: null, height: 158.4, sex: 'F' })).toEqual([]);
  });
});

describe('granice: dawny pomiar tylko w „Statusie”', () => {
  it('kafelki „Pomiar” liczą się na źródle, a po nich wracają wartości bieżącej wizyty', () => {
    const od = AUTH.indexOf('var PsZ=null;'), kolejne = [...AUTH.slice(od).matchAll(/PsUstaw\((PsBaza|PsBiez)\)/g)].map((x) => x[1]);
    expect(kolejne).toEqual(['PsBaza', 'PsBiez', 'PsBaza', 'PsBiez', 'PsBaza', 'PsBiez']);
    expect(AUTH.slice(od)).toMatch(/^var PsZ=null;if\(HomeJournalStatus&&c&&!\(D>0&&M>0\)&&/);
    // między parami: nagłówek, zakładki i leczenie; w talii: bieżący wzrost
    const czesci = AUTH.slice(od).split(/PsUstaw\((?:PsBaza|PsBiez)\);/);
    expect(czesci[2]).toContain('Kl_leczenie({patientId:t');
    expect(czesci[4]).toContain('ocenWHtR(');
    expect(czesci[6]).toContain('hvSdsKafelek({measurements:H,currentAgeMonths:I');
    expect([czesci[1], czesci[3], czesci[5]].join('')).not.toMatch(/patientVelocity\(|Kl_leczenie\(|buildSummaryTextFromPayload/);
  });

  it('skopiowane podsumowanie bierze zapis bieżącej wizyty, a sam dawny pomiar nie daje przycisku', () => {
    expect(AUTH).toContain('buildSummaryTextFromPayload(s,{tempo:Tm,populacja:KartaPopulacja})');
    expect(AUTH).toContain('(PsZ?D!=null||M!=null||PsDodatkowe>0:At.length>0)||ce.length>0)&&i.VildaPatientSummaryCopy');
  });
});

// Przyjęte przez właściciela 2026-12-30; przy wyłączeniu reguły (POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY = false) usunąć ten blok
// i test wierszy 11 i 12 w tests/e2e/status-ostatni-pomiar.spec.mjs. Pozostałe testy przechodzą przy obu odpowiedziach.
describe('wiersze 11 i 12: ostatnia wizyta z samą masą albo samym wzrostem', () => {
  it('sama masa i sam wzrost w ostatniej wizycie (wiersze 11 i 12) — brakująca wartość z wcześniejszej', () => {
    expect(daty(D.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', null, 66.2), WRZ]))).toEqual(['2026-12-03', '2026-09-10', '2026-09-10', '2026-09-10']);
    expect(daty(D.zrodloPomiaru([wiz(DZIECKO, '2026-12-03', 158.4), WRZ]))).toEqual(['2026-09-10', '2026-12-03', '2026-09-10', '2026-09-10']);
  });

  it('wiersz 11: sama masa — masa z wizyty, bez masy pod kreską; ta sama data z dziennika przegrywa z wizytą', () => {
    const wizyty = [wiz(DZIECKO, '2026-12-03', null, 66.2), WRZ];
    for (const punkty of [[], [wpis(DZIECKO, '2026-12-03', 65.1)], [wpis(DZIECKO, '2026-11-05', 65)]]) {
      const m = status(wizyty, punkty);
      expect([m.masa.wartosc, m.masa.zWizyty, m.tryb, m.masaPodKreska]).toEqual([66.2, true, 'szacunek', null]);
    }
  });

  it('wiersz 12: wzrost nowszy od masy — u dziecka bez „≈” i „potrzebny pomiar masy”, u dorosłej pełne BMI', () => {
    const m = status([wiz(DZIECKO, '2026-12-03', 158.4), WRZ], []);
    expect([m.tryb, m.brak, m.odniesienie.dataISO, m.masa.dataISO, m.wzrost.dataISO]).toEqual(['zmierzone', 'masa', '2026-09-10', '2026-09-10', '2026-12-03']);
    const a = status([wiz(DOROSLA, '2026-12-03', 168), wiz(DOROSLA, '2026-09-10', 168, 99.5)], []);
    expect([a.tryb, a.brak]).toEqual(['pelne', null]);
  });

  it('wiersz 11: centyl masy z jej wieku, wzrostu z jego wieku; daty w kafelkach, bez zdania i bez masy pod kreską', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03', null, 66.2), wiersz(DZIECKO, '2026-09-10', 157, 64.5)], { punkty: [wpis(DZIECKO, '2026-12-03', 65.1)] });
    expect(x.nota()).toBeNull();
    expect(x.kafle().map((k) => k.tekst).slice(0, 2)).toEqual([['Wzrost', '157,0 cm', '50. centyl', '10.09.2026gabinet'], ['Waga', '66,2 kg', '50. centyl', '03.12.2026gabinet']]);
    expect(x.kafle()[2]).toMatchObject({ klasa: '--szac' });
    expect(x.kafle()[2].tekst).toEqual(expect.arrayContaining(['BMI', '≈ 26,9 kg/m²', 'masa 03.12 · wzrost 10.09', 'zmierzone 10.09.2026']));
    expect(x.centyle).toEqual([[157, 158, 'HT', 158.2], [66.2, 160, 'WT', 160.2]]);
  });

  it('wiersz 12: „potrzebny pomiar masy”, BMI z ostatniego pełnego pomiaru', () => {
    const x = sekcja([wiersz(DZIECKO, '2026-12-03', 158.4), wiersz(DZIECKO, '2026-09-10', 157, 64.5)]);
    expect(x.kafle()[0].tekst).toEqual(['Wzrost', '158,4 cm', '50. centyl', '03.12.2026gabinet']);
    expect(x.kafle()[2].tekst).toEqual(expect.arrayContaining(['26,2 kg/m²', 'z pomiaru 10.09.2026', 'potrzebny pomiar masy']));
    expect(x.kafle()[3].tekst).toContain('potrzebny pomiar masy');
    expect(x.centyle[0]).toEqual([158.4, 160, 'HT', 160.2]);
  });
});
