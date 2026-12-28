import fs from 'node:fs';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {atrapaDokumentu} from '../support/atrapa-dom-lekka.mjs';
import {formularz, punkt as punktGh} from '../support/formularz-wzrastania.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {funkcjaZ} from '../support/silnik-bmi.mjs';

// P-WIEK-KOSTNY-ODCZYT w Karcie pacjenta: norma tempa, trajektoria i kafel „Wiek kostny (ost.)” biorą jedno badanie
// (VildaTempoWzrastania.badaniaZapisu). Kod Karty wycięty z vilda_auth_ui.js. Dane wyłącznie fikcyjne.
const AUTH = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  if (i < 0 || j < 0 || AUTH.indexOf(od, i + 1) > -1) throw new Error('vilda_auth_ui.js: brak jednego fragmentu ' + od);
  return AUTH.slice(i, j);
}
beforeAll(() => { globalThis.calcPercentileStats = (h, _plec, wiek) => ({sd:(h - (77 + 6 * wiek)) / 5.5}); });
afterAll(() => { delete globalThis.calcPercentileStats; });

const tryb = (nazwa) => ({pro:() => nazwa === 'pro', free:() => nazwa === 'free', pending:() => false});
const kontekst = (current, last = null) => ({version:1, current, last});
const badanie = (years, atAgeMonths, source = 'measured') => ({years, atAgeMonths, dateISO:null, source});
// Dawna wartość bez daty badania: `mies` to miesiąc wizyty, w której ją zapisano. Bez niego i bez wiersza z tą liczbą nie da się jej przypisać.
const dawna = (years, mies = null) => badanie(years, mies, 'legacy');
const wiersz = (ageMonths, height, weight, boneAgeYears, extra = {}) =>
  ({uid:'m-' + ageMonths, ageMonths, ageYears:ageMonths / 12, height, weight, dateISO:null, boneAgeYears, ...extra});
const gh = (id, type, ageYears, ageMonths, weight, height, extra = {}) => ({id, type, ageYears, ageMonths, weight, height, boneAge:null,
  dose:0.03, doseUnit:'mg/kg/d', drug:'Omnitrope 10 mg', program:'SNP', ...extra});
// Chłopiec fikcyjny: leczenie od 7 l., wizyta w wieku 10 l. 6 mies.
const punkty = (z = {}) => [gh('g-w', 'start', 7, 0, 18, 110, z.w), gh('g-k1', 'continue', 8, 0, 21.3, 118.7, z.k1), gh('g-k2', 'continue', 10, 0, 29.8, 132.4, z.k2)];
const pacjent = (ghTherapyPoints, rows = [], boneAgeContext = kontekst(null), advanced = {}) => ({plec:'M',
  visit:{version:1, visitId:'fikc-wizyta', patientId:'fikc-pacjent'},
  user:{sex:'M', age:10, ageMonths:6, height:135.1, weight:31, measurementUid:'m-teraz', measuredAtISO:'2026-06-17'},
  advanced:{...(boneAgeContext ? {boneAgeContext} : {}), ...advanced, data:{measurements:rows}}, ghTherapyPoints});
const historia = (v) => { const w = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:tryb(v)}); loadBrowserScript('vilda_tempo_wzrastania.js', w); return w; };

describe('Karta: norma tempa i trajektoria z jednego badania', () => {
  const TEMPO = fragment('const tempoFree = i.VildaGrowthMode?.free();', 'var Tm=patientVelocity()');
  const CHIP = fragment('var _b9=null;for(var _i9=0;', '/* P-POKWITANIE-UI: saved axis');
  // Dziewczynka fikcyjna: wizyta w wieku 11 l., pomiary w wieku 10 l. i 10 l. 10 mies.
  function karta(payload, nazwa = 'pro') {
    const w = historia(nazwa), os = [];
    loadBrowserScript('vilda_bone_age.js', Object.assign(w, {addEventListener() {}, document:w.document || {readyState:'complete', getElementById:() => null, addEventListener() {}}}));
    const silnik = w.VildaTempoWzrastania, policz = silnik.policz;
    silnik.policz = (rows, teraz, plec, ctx) => { os.push(ctx.boneAge ?? null); return policz(rows, teraz, plec, ctx); };
    const przed = JSON.stringify(payload), user = payload.user, H = w.VildaGrowthHistory.tempoMeasurements(payload).map((r) => ({...r, ageYears:r.ageMonths / 12}));
    const wynik = new Function('i', 'k', 's', 'b', 'I', 'm', 'D', 'M', 'y', 'S', 'H', 'ae',
      `${TEMPO}\nconst tempo=patientVelocity();var _cx9;${CHIP};return {tempo, trajektoria:_cx9.boneAge ?? null};`)(
      w, {measurements:H}, payload, user.age * 12 + user.ageMonths, user.age * 12 + user.ageMonths, user, user.height, user.weight, payload.advanced, user.sex, H, {});
    expect(JSON.stringify(payload), 'odczyt nie zmienia zapisu').toBe(przed);
    return {norma:os[0], trajektoria:wynik.trajektoria, basis:wynik.tempo && wynik.tempo.basis};
  }
  const zapis = (rows, boneAgeContext, advanced = {}, ghTherapyPoints = []) => ({visit:{version:1, visitId:'fikc-w', patientId:'fikc-p'},
    user:{sex:'F', age:11, ageMonths:0, height:134.8, weight:28, measuredAtISO:'2026-06-17', measurementUid:'m-teraz'},
    advanced:{...(boneAgeContext ? {boneAgeContext} : {}), ...advanced, data:{measurements:rows}}, ghTherapyPoints});
  const obie = (norma) => ({norma, trajektoria:norma});

  it('nowszy wiersz historii zastępuje „ostatni znany” z wcześniejszej wizyty', () => {
    expect(karta(zapis([wiersz(120, 128, 25, 8.5), wiersz(130, 133.5, 27.5, 9)], kontekst(null, badanie(8.5, 120)))))
      .toMatchObject({...obie({baMonths:108, atAgeMonths:130}), basis:'boneAge'});
  });
  it('dawna wartość, której nie da się przypisać, nie zasłania wiersza o znanym czasie', () => {
    const oczekiwane = {...obie({baMonths:108, atAgeMonths:130}), basis:'boneAge'};
    const rows = [wiersz(120, 128, 25, null), wiersz(130, 133.5, 27.5, 9)];
    expect(karta(zapis(rows, kontekst(null, dawna(12))))).toMatchObject(oczekiwane);
    // Liczba skasowana przy pierwszym pomiarze, a zostawiona przy kopii z tej wizyty.
    const undated = [{years:12, atAgeMonths:132, copies:[{uid:'m-120', atAgeMonths:120}, {uid:'m-teraz', atAgeMonths:132}], first:[{uid:'m-120', atAgeMonths:120}], named:[]}];
    expect(karta(zapis(rows, {...kontekst(dawna(12, 132)), undated}))).toMatchObject(oczekiwane);
  });
  it('dawna wartość zapisana tylko przy tej wizycie jest jej badaniem i liczy się przed starszym wierszem', () => {
    const oczekiwane = {...obie({baMonths:144, atAgeMonths:132, przyjete:true}), basis:'boneAgeGeneric'};
    const rows = [wiersz(120, 128, 25, null), wiersz(130, 133.5, 27.5, 9)];
    expect(karta(zapis(rows, null, {boneAgeYears:12}))).toMatchObject(oczekiwane);
    expect(karta(zapis(rows, kontekst(dawna(12, 132))))).toMatchObject(oczekiwane);
  });
  it('dawna wartość przepisana z wiersza do wiersza: norma liczy ją od pierwszego pomiaru, do 12 miesięcy', () => {
    const norma = (pierwszy) => karta(zapis([wiersz(pierwszy, 127, 25, 9), wiersz(130, 133.5, 27.5, 9)], kontekst(dawna(9, 132))));
    expect(norma(120)).toMatchObject({...obie({baMonths:108, atAgeMonths:120, przyjete:true}), basis:'boneAge'});
    expect(norma(119)).toMatchObject({...obie({baMonths:108, atAgeMonths:119, przyjete:true}), basis:'generic'});
  });
  it('wiek kostny zapisany tylko w punkcie leczenia GH tej wizyty wchodzi do obu wyników', () => {
    const punkt = gh('g-1', 'continue', 11, 0, 28, 134.8, {boneAge:9.5, measurementUid:'m-teraz'});
    expect(karta(zapis([wiersz(120, 128, 25, null)], kontekst(null), {}, [punkt]))).toMatchObject(obie({baMonths:114, atAgeMonths:132}));
  });
  it('dwa różne wyniki z jednego miesiąca: żaden wynik nie dostaje wieku kostnego', () => {
    const sporne = [wiersz(120, 128, 25, 8), wiersz(130, 133.5, 27.5, 9), wiersz(130, 133.5, 27.6, 10, {uid:'m-130b'})];
    expect(karta(zapis(sporne, kontekst(null)))).toMatchObject({...obie(null), basis:'generic'});
  });
  it('wcześniejsza wizyta nie korzysta z późniejszych wierszy', () => {
    expect(karta(zapis([wiersz(120, 128, 25, 8.5), wiersz(140, 138, 30, 11)], kontekst(null)))).toMatchObject(obie({baMonths:102, atAgeMonths:120}));
  });
  it('w trybie Free wybór badania bez zmian', () => {
    const p = zapis([wiersz(120, 128, 25, 8.5), wiersz(130, 133.5, 27.5, 9)], kontekst(null, badanie(8.5, 120)));
    expect(karta(p, 'free')).toMatchObject(obie({baMonths:102, atAgeMonths:120}));
  });
});

describe('Karta leczenia GH: kafel „Wiek kostny (ost.)”', () => {
  const KOD = [fragment('function e(t,a,n){', 'function un('), fragment('function Tt(', 'function Pl('),
    fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'), fragment('function bi(', 'function ro(')].join('\n');
  function karta() {
    const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div')), bledy = [];
    if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', {get() { return this.children[0] || null; }});
    if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', {get() { return this.children; }});
    doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
    doc.head = doc.documentElement;
    const w = {document:doc};
    for (const plik of ['vilda_cykle_leczenia.js', 'vilda_tempo_wzrastania.js', 'vilda_gh_wskazniki.js', 'vilda_gh_response_b64.js', 'vilda_trajectory_analysis.js',
      'vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_programy_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js']) loadBrowserScript(plik, w);
    w.VildaGrowthHistory = historia('pro').VildaGrowthHistory;
    const K = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn {Kl_leczenie};`)(w, () => null, (g, b) => bledy.push(`${g}: ${b && b.message}`),
      (t) => { if (t) while (t.firstChild) t.removeChild(t.firstChild); });
    return {...K, w, bledy};
  }
  const kafle = (el) => el.querySelectorAll('.vilda-gha-k').filter((k) => k.textContent === 'Wiek kostny (ost.)').map((k) => {
    const t = k.parentNode, sub = t.querySelector('.vilda-gha-sub');
    return [t.querySelector('.vilda-gha-v').textContent, ...(sub ? (sub.children.length ? sub.children.map((x) => x.textContent) : [sub.textContent]) : [])];
  });
  function pokaz(rekord, opcje = {}) {
    const K = opcje.K || karta(), przed = JSON.stringify(rekord);
    const badania = opcje.free ? null : K.w.VildaTempoWzrastania.badaniaZapisu(rekord);
    const r = K.Kl_leczenie({patientId:'fikc-pacjent', rekord, plec:'M', zaawansowane:rekord.advanced, siatka:null, notatki:[], user:rekord.user,
      zakladka:'<span>Leczenie</span>', badania, ...(opcje.gabinet ? {homeContext:{patientId:'fikc-pacjent'}} : {})});
    expect(K.bledy).toEqual([]);
    expect(JSON.stringify(rekord), 'pokazanie Karty nie zmienia zapisu').toBe(przed);
    // Kafel bywa w dwóch widokach karty GH; każdy ma ten sam tekst.
    const wynik = [...new Set(kafle(r.tresc).map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x));
    return {K, kafel:wynik.length ? wynik[0] : null, ile:wynik.length};
  }

  const BEZ_DATY = ' · daty badania nie zapisano';
  it.each([
    ['tylko wiersz historii', pacjent(punkty(), [wiersz(114, 129, 27, 9)]), ['9 l', '−0,5 l vs metrykalny', 'z wieku 9 l. 6 mies. · z historii pomiarów']],
    ['tylko badanie tej wizyty', pacjent(punkty(), [], kontekst(badanie(9.5, 126))), ['9,5 l', '−1,0 l vs metrykalny', 'z wieku 10 l. 6 mies. · z tej wizyty']],
    ['starszy punkt i nowszy wiersz', pacjent(punkty({k1:{boneAge:7}}), [wiersz(114, 129, 27, 9)]), ['9 l', '−0,5 l vs metrykalny', 'z wieku 9 l. 6 mies. · z historii pomiarów']],
    ['starszy punkt i „ostatni znany”', pacjent(punkty({k1:{boneAge:7}}), [], kontekst(null, badanie(9.25, 123))), ['9,3 l', '−1,0 l vs metrykalny', 'z wieku 10 l. 3 mies. · z wcześniejszej wizyty']],
    ['wiersz i jego punkt różnią się', pacjent(punkty({k2:{boneAge:9.5, measurementUid:'m-120'}}), [wiersz(120, 132.4, 29.8, 9)]), ['9 l', '−1,0 l vs metrykalny', 'z wieku 10 l. 0 mies. · z historii pomiarów']],
    ['wartość bez czasu nie zasłania punktu', pacjent(punkty({k1:{boneAge:7}}), [], kontekst(null, dawna(9.5))), ['7 l', '−1,0 l vs metrykalny', 'z wieku 8 l. 0 mies. · z punktu leczenia GH']],
    ['punkt tej wizyty', pacjent([...punkty(), gh('g-n', 'continue', 10, 6, 31, 135.1, {boneAge:9.5, measurementUid:'m-teraz'})]), ['9,5 l', '−1,0 l vs metrykalny', 'z wieku 10 l. 6 mies. · z punktu leczenia GH']],
    ['tylko wartość bez czasu', pacjent(punkty(), [], kontekst(null, dawna(9.5))), null],
    ['dawna wartość zapisana tylko przy tej wizycie', pacjent(punkty({k1:{boneAge:7}}), [], null, {boneAgeYears:9.5}),
      ['9,5 l', '−1,0 l vs metrykalny', `z wieku 10 l. 6 mies. · z tej wizyty${BEZ_DATY}`]],
    ['dawna wartość przepisana do wierszy: jej pierwszy pomiar', pacjent(punkty({k1:{boneAge:7}}), [wiersz(114, 129, 27, 9), wiersz(122, 133, 30, 9)], kontekst(dawna(9, 126))),
      ['9 l', '−0,5 l vs metrykalny', `z wieku 9 l. 6 mies. · z historii pomiarów${BEZ_DATY}`]],
    ['dawna wartość przepisana do punktów GH: jej pierwszy punkt', pacjent(punkty({k1:{boneAge:7}, k2:{boneAge:7}}), [], kontekst(null, dawna(7, 120))),
      ['7 l', '−1,0 l vs metrykalny', `z wieku 8 l. 0 mies. · z punktu leczenia GH${BEZ_DATY}`]],
    ['dawna wartość z wizyty, której pomiaru już nie ma', pacjent(punkty(), [], kontekst(null, dawna(9.25, 123))),
      ['9,3 l', '−1,0 l vs metrykalny', `z wieku 10 l. 3 mies. · z wcześniejszej wizyty${BEZ_DATY}`]],
    ['nowsze badanie z datą obok dawnej wartości: bez dopisku', pacjent(punkty(), [wiersz(114, 129, 27, 9)], kontekst(badanie(9.5, 126), dawna(9, 114))),
      ['9,5 l', '−1,0 l vs metrykalny', 'z wieku 10 l. 6 mies. · z tej wizyty']],
    ['wartość spoza zakresu w punkcie', pacjent(punkty({k2:{boneAge:114}})), null],
  ])('%s', (_, rekord, oczekiwany) => {
    expect(pokaz(rekord).kafel).toEqual(oczekiwany);
  });

  it('nie da się ustalić najnowszego badania: kreska z powodem zamiast wartości', () => {
    const miesiac = pokaz(pacjent(punkty({k1:{boneAge:7}}), [wiersz(114, 129, 27, 9), wiersz(114, 129, 27.1, 10, {uid:'m-114b'})]));
    expect(miesiac.kafel).toEqual(['—', 'Wiek 9 l. 6 mies. Dwa różne wieki kostne z tego samego miesiąca. Podaj dzień badania albo popraw wartość.']);
    const sporne = {boneAge:9.5, measurementUid:'m-114', ageYears:9, ageMonths:6, height:129, weight:27};
    const punktow = pokaz(pacjent([...punkty({k1:{boneAge:7}}), gh('g-a', 'continue', 9, 6, 27, 129, sporne), gh('g-b', 'continue', 9, 6, 27, 129, {...sporne, boneAge:8})],
      [wiersz(114, 129, 27, null)]));
    expect(punktow.kafel).toEqual(['—', 'Wiek 9 l. 6 mies. Punkty leczenia tego pomiaru mają różny wiek kostny: 9,5 l. i 8,0 l. Do czasu poprawy pomiar jest liczony bez wieku kostnego.']);
  });

  it('bez wspólnego odczytu (tryb Free) kafel jak dotąd: ostatni punkt z wiekiem kostnym', () => {
    expect(pokaz(pacjent(punkty({k1:{boneAge:7}}), [wiersz(114, 129, 27, 9)]), {free:true}).kafel).toEqual(['7 l', '−1,0 l vs metrykalny']);
  });

  it('po zapisaniu punktu kafel zostaje przy badaniu z historii i czyta otwarty formularz', () => {
    const rekord = pacjent(punkty({k1:{boneAge:7}}), [wiersz(114, 129, 27, 9)]), {K} = pokaz(rekord, {gabinet:true});
    const nowe = [...rekord.ghTherapyPoints, gh('g-n', 'continue', 10, 6, 31, 135.1, {measurementUid:'m-teraz'})];
    K.w.VildaBoneAge = {study:() => K.w.VildaTempoWzrastania.badaniaZapisu({...rekord, ghTherapyPoints:nowe})};
    const kafel = () => kafle(K.w.VildaKartaGh.zbuduj('fikc-pacjent', nowe, {}))[0];
    expect(kafel()).toEqual(['9 l', '−0,5 l vs metrykalny', 'z wieku 9 l. 6 mies. · z historii pomiarów']);
    rekord.advanced.data.measurements[0].boneAgeYears = 9.5;
    expect(kafel()[0]).toBe('9,5 l');
    expect(K.bledy).toEqual([]);
  });

  // Decyzja właściciela z 23.12.2026: prognoza tylko z badania nie starszego niż 12 miesięcy w dniu wizyty.
  it('zapisana prognoza z wieku kostnego: znika z powodem, gdy badanie jest starsze niż 12 miesięcy albo bez czasu', () => {
    const zPrognoza = (ctx, rows = []) => {
      const r = pacjent(punkty(), rows, ctx);
      Object.assign(r.advanced.data, {bayleyPinneau:{available:true, predictedAdultHeightCm:172.4}, rwt:{available:true, predictedAdultHeightCm:170.1}});
      return r;
    };
    const widok = (rekord, opcje) => {
      const K = karta(), badania = opcje?.free ? null : K.w.VildaTempoWzrastania.badaniaZapisu(rekord);
      const el = K.Kl_leczenie({patientId:'fikc-pacjent', rekord, plec:'M', zaawansowane:rekord.advanced, siatka:null, notatki:[], user:rekord.user,
        zakladka:'<span>Leczenie</span>', badania}).tresc;
      expect(K.bledy).toEqual([]);
      const linia = el.querySelectorAll('.vilda-gha-sub').filter((x) => x.getAttribute('data-kg-prognoza-wiek-kostny') !== null).map((x) => x.textContent);
      return [['172,4', '170,1'].map((t) => el.textContent.includes(t)), [...new Set(linia)]];
    };
    // Wizyta w wieku 10 l. 6 mies. (126 mies.).
    expect(widok(zPrognoza(kontekst(badanie(9, 126))))).toEqual([[true, true], []]);
    expect(widok(zPrognoza(kontekst(null), [wiersz(114, 129, 27, 9)]))).toEqual([[true, true], []]);
    const STARE = [[false, false], ['Bez prognoz z wieku kostnego: wiek kostny oznaczono więcej niż 12 miesięcy przed tą wizytą.']];
    expect(widok(zPrognoza(kontekst(null), [wiersz(113, 129, 27, 9)]))).toEqual(STARE);
    expect(widok(zPrognoza(kontekst(null, dawna(9)))))
      .toEqual([[false, false], ['Bez prognoz z wieku kostnego: czas oznaczenia wieku kostnego jest nieznany.']]);
    // Dawna wartość bez daty ma wiek z wizyty, w której ją zapisano, albo z pierwszego pomiaru z tą liczbą. Kopia w polu go nie odmładza.
    expect(widok(zPrognoza(kontekst(null, dawna(9, 120))))).toEqual([[true, true], []]);
    expect(widok(zPrognoza(kontekst(null, dawna(9, 113))))).toEqual(STARE);
    expect(widok(zPrognoza(kontekst(dawna(9, 126)), [wiersz(114, 129, 27, 9), wiersz(122, 133, 30, 9)]))).toEqual([[true, true], []]);
    expect(widok(zPrognoza(kontekst(dawna(9, 126)), [wiersz(113, 129, 27, 9), wiersz(122, 133, 30, 9)]))).toEqual(STARE);
    // „Konflikt korekt”: sejf nie podaje pomiarów karty, więc nie wiadomo, z którego jest dawna wartość.
    const wKonflikcie = zPrognoza(kontekst(null, dawna(9, 122)), [wiersz(113, 129, 27, 9), wiersz(122, 133, 30, 9)]);
    expect(widok(wKonflikcie)).toEqual(STARE);
    wKonflikcie._visitCorrection = {alternatives:[{}]};
    expect(widok(wKonflikcie)).toEqual([[false, false], ['Bez prognoz z wieku kostnego: czas oznaczenia wieku kostnego jest nieznany.']]);
    // Karta bez wieku kostnego i tryb Free: jak dotąd.
    expect(widok(zPrognoza(kontekst(null)))[0]).toEqual([true, true]);
    expect(widok(zPrognoza(kontekst(null), [wiersz(113, 129, 27, 9)]), {free:true})).toEqual([[true, true], []]);
  });

  // Starsza wersja liczyła prognozę z wartości zapamiętanej w formularzu, a nie z badania, które się teraz liczy.
  it('zapisana prognoza policzona z innego wieku kostnego niż ten, który się liczy, znika z powodem', () => {
    const widok = (lata, ctx, rows = [], rwt = {enteredBoneAgeYears:lata}) => {
      const K = karta(), rekord = pacjent(punkty(), rows, ctx);
      Object.assign(rekord.advanced.data, {bayleyPinneau:{available:true, predictedAdultHeightCm:172.4, requestedBoneAgeYears:lata},
        rwt:{available:true, predictedAdultHeightCm:170.1, ...rwt}, reinehr:{available:true, predictedAdultHeightCm:168.7, profileModel:{boneAgeYears:lata}}});
      const el = K.Kl_leczenie({patientId:'fikc-pacjent', rekord, plec:'M', zaawansowane:rekord.advanced, siatka:null, notatki:[], user:rekord.user,
        zakladka:'<span>Leczenie</span>', badania:K.w.VildaTempoWzrastania.badaniaZapisu(rekord)}).tresc;
      expect(K.bledy).toEqual([]);
      const linia = el.querySelectorAll('.vilda-gha-sub').filter((x) => x.getAttribute('data-kg-prognoza-wiek-kostny') !== null).map((x) => x.textContent);
      return [['172,4', '170,1', '168,7'].map((t) => el.textContent.includes(t)), [...new Set(linia)]];
    };
    const BRAK = [false, false, false], powod = (t) => ['Bez prognoz z wieku kostnego: ' + t + '.'];
    const swiezy = wiersz(118, 130, 27.5, 10);
    expect(widok(10, kontekst(null), [swiezy])).toEqual([[true, true, true], []]);
    const inny = powod('zapisany wynik policzono z wieku kostnego 9,0 l., a do tej wizyty liczy się 10,0 l. Prognoza policzy się ponownie po otwarciu wizyty');
    expect(widok(9, kontekst(null, badanie(9, 111)), [swiezy])).toEqual([BRAK, inny]);
    // Dawne 9 lat bez czasu albo z wizyty przed badaniem 10 lat nie liczy się do tej wizyty, a z wizyty po nim tak.
    expect(widok(9, kontekst(null, dawna(9)), [swiezy])).toEqual([BRAK, inny]);
    expect(widok(9, kontekst(null, dawna(9, 116)), [swiezy])).toEqual([BRAK, inny]);
    expect(widok(9, kontekst(null, dawna(9, 120)), [swiezy])).toEqual([[true, true, true], []]);
    expect(widok(9, kontekst(null), [wiersz(118, 130, 27.5, 9), {...swiezy, uid:'m-inny', height:130.4}]))
      .toEqual([BRAK, powod('są różne wieki kostne z jednego miesiąca albo pomiaru')]);
    expect(widok(9, kontekst(null, badanie(9, 129)))).toEqual([BRAK, powod('karta nie ma badania oznaczonego najpóźniej w dniu tej wizyty')]);
    // RWT policzone bez wieku kostnego, z wieku metrykalnego, nie zależy od badania.
    expect(widok(9, kontekst(null), [swiezy], {usedChronologicalAgeAsSkeletalAge:true})[0]).toEqual([false, true, false]);
  });

  it('Karta oddaje liście punktów pokazanej wersji wieki kostne ich pomiarów', () => {
    const rekord = pacjent(punkty({k2:{measurementUid:'m-120'}}), [wiersz(120, 132.4, 29.8, 9)]), {K} = pokaz(rekord, {gabinet:true});
    const wieki = K.w.VildaKartaGh.wiekiKostne('fikc-pacjent');
    expect(rekord.ghTherapyPoints.map((p) => [wieki.get(p).lata, wieki.get(p).skad])).toEqual([[null, null], [null, null], [9, 'historia']]);
    expect(K.w.VildaKartaGh.wiekiKostne('inny-pacjent')).toBeNull();
    const wolne = pokaz(rekord, {gabinet:true, free:true}).K;
    expect(wolne.w.VildaKartaGh.wiekiKostne('fikc-pacjent')).toBeNull();
  });
});

// Kod sekcji GH Karty wycięty z vilda_patient_treatment_ui.js, odczyt z prawdziwego otwartego formularza (11 lat 6 mies.).
describe('Karta GH z listy roboczej otwartej wizyty: przebudowa po zmianie wieku kostnego', () => {
  const LECZENIE = fs.readFileSync(new URL('../../vilda_patient_treatment_ui.js', import.meta.url), 'utf8');
  const KARTA_LISTY = LECZENIE.slice(LECZENIE.indexOf('  function ghCardApi() {'), LECZENIE.indexOf('  function dropBuiltGh('));
  function sekcja(opcje) {
    const lista = [punktGh('g1', 120, 8), punktGh('g2', 130, null)], budowy = [];
    const h = formularz({...opcje, punkty:lista}).wczytaj(kontekst(null), [wiersz(114, 129, 27, 9)], {restore:true});
    h.win.VildaKartaGh = {wersja:2, oznaczWizyte() {}, zbuduj:() => {
      const panel = {nodeType:1, remove() {}};
      budowy.push(h.kosc.study()?.badanie?.lata ?? null);
      return panel;
    }};
    const {ghPanelFor} = new Function('w', 'ghVisitPoint', 'dropBuiltGh', 'dateLabel', `${funkcjaZ(LECZENIE, 'ghPointKey')}
      ${funkcjaZ(LECZENIE, 'sameGhList')}\n${KARTA_LISTY}\nreturn {ghPanelFor};`)(h.win, () => ({id:null}), () => {}, String);
    const view = {patientId:'fikc-pacjent', gh:{panel:null, points:[]}}, points = {zrodlo:'wizyta', mode:'edit', lista};
    return {h, budowy, rysuj:() => ghPanelFor(view, points, []).panel};
  }

  it('sama zmiana pola wizyty albo wiersza historii buduje kartę od nowa, bez zmiany zostaje ta sama', () => {
    const {h, budowy, rysuj} = sekcja(), pierwsza = rysuj();
    expect(rysuj()).toBe(pierwsza);
    expect(budowy).toEqual([8]);
    h.wpisz('advBoneAge', '10');
    const poPolu = rysuj();
    expect(poPolu).not.toBe(pierwsza);
    expect(rysuj()).toBe(poPolu);
    h.wpisz('advBoneAge', '');
    rysuj();
    h.popraw(h.wiersze[0], {'.adv-age-years':'11', '.adv-age-months':'0'});
    const poWierszu = rysuj();
    expect(rysuj()).toBe(poWierszu);
    expect(budowy).toEqual([8, 10, 8, 9]);
  });
  it('w trybie Free zmiana pola nie przebudowuje karty', () => {
    const {h, budowy, rysuj} = sekcja({free:true}), pierwsza = rysuj();
    h.wpisz('advBoneAge', '10');
    expect(rysuj()).toBe(pierwsza);
    expect(budowy).toEqual([null]);
  });
});
