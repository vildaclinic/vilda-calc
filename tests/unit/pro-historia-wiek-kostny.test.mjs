import vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { czytnikRekordowTegoKonta, profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

// P-WIEK-KOSTNY-ZAPIS: okno „Sprawdź pomiary” a wiek kostny, który ma tylko dawny zapis podstawowy.
// Prawdziwe vilda_vault.js, vilda_tempo_wzrastania.js i funkcja reviewGrowth z vilda_home_gabinet.js.
// Dane wyłącznie fikcyjne.
afterEach(sprzatnij);
const mode = name => ({pro:() => name === 'pro', free:() => name === 'free', pending:() => name === 'pending'});
const current = {isCurrent:() => true};
const blocked = {code:'GROWTH_REVIEW_REQUIRED'};
const pomiar = {ageMonths:126, height:131.5, weight:26.5};
const zapis = (pro, free) => ({
  name:'Kostka Testowa',
  user:{firstName:'Testowa', lastName:'Kostka', sex:'F', age:11, ageMonths:6, height:138, weight:30.2, dobISO:'2015-06-17', measuredAtISO:'2026-12-17'},
  visit:{version:1, visitId:globalThis.crypto.randomUUID(), clinicalDateISO:'2026-12-17', createdAtISO:new Date().toISOString(), origin:'explicit'},
  advanced:{data:{measurements:pro}},
  growthBasic:{data:{measurements:free}},
});

describe('przegląd wcześniejszych pomiarów: odpowiedź lekarza', () => {
  const historia = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode('pro'), crypto:globalThis.crypto}).VildaGrowthHistory;
  const wiersze = payload => payload.advanced.data.measurements;

  it('„To jeden pomiar” dodaje do wiersza PRO wiek kostny, który ma tylko dawny zapis', () => {
    const pro = {...pomiar, uid:'m-pro', dateISO:'2025-12-01', arrowEnabled:true, arrowComment:'Początek leczenia'};
    const dane = zapis([pro], [{...pomiar, dateISO:'2025-12-01', boneAgeYears:9.5}]), przed = structuredClone(dane);
    expect(historia.review(dane)).toHaveLength(1);
    const po = historia.resolve(dane, [{action:'one', target:0}]);
    expect(wiersze(po)).toEqual([{...pro, boneAgeYears:9.5}]);
    expect(po).not.toHaveProperty('growthBasic');
    expect(historia.review(po)).toEqual([]);
    expect(dane).toEqual(przed);
  });

  it('dzień, wzrost i masa zostają z wersji PRO, gdy zapisy różnią się także nimi', () => {
    const pro = {...pomiar, uid:'m-pro', dateISO:'2025-12-03', height:131.8, boneAgeYears:null};
    const dane = zapis([pro], [{...pomiar, boneAgeYears:9.5}]);
    expect(wiersze(historia.resolve(dane, [{action:'one', target:0}]))).toEqual([{...pro, boneAgeYears:9.5}]);
  });

  it('wiek kostny dostaje tylko wskazany wiersz tego miesiąca', () => {
    const pro = [{...pomiar, uid:'m-1', dateISO:'2025-12-01'}, {...pomiar, uid:'m-2', dateISO:'2025-12-20', height:132}];
    const dane = zapis(pro, [{...pomiar, boneAgeYears:9.5}]);
    expect(wiersze(historia.resolve(dane, [{action:'one', target:1}]))).toEqual([pro[0], {...pro[1], boneAgeYears:9.5}]);
  });

  it('bez zmian: wersja PRO bez wieku kostnego, dwa pomiary i dwie różne wartości', () => {
    const pro = {...pomiar, uid:'m-pro', dateISO:'2025-12-01'}, free = {...pomiar, dateISO:'2025-12-01', boneAgeYears:9.5};
    expect(wiersze(historia.resolve(zapis([pro], [free]), [{action:'keep', target:0}]))).toEqual([pro]);
    expect(wiersze(historia.resolve(zapis([pro], [free]), [{action:'both', target:null}])).map(r => r.boneAgeYears ?? null)).toEqual([null, 9.5]);
    const inny = zapis([{...pro, boneAgeYears:10}], [free]);
    expect(historia.review(inny)).toMatchObject([{source:{boneAgeYears:9.5}, candidates:[{point:{boneAgeYears:10}, same:false}]}]);
    expect(() => historia.resolve(inny, [{action:'one', target:0}])).toThrow('Sprawdź ponownie wszystkie wcześniejsze pomiary.');
    expect(wiersze(historia.resolve(inny, [{action:'keep', target:0}]))[0].boneAgeYears).toBe(10);
  });

  it('wiek kostny z punktu GH tego wiersza jest już w PRO: dawny zapis go nie zastępuje', () => {
    const gh = boneAge => ({ghTherapyPoints:[{id:'gh-1', ageYears:10, ageMonths:6, height:131.5, weight:26.5, boneAge}]});
    const uzywany = payload => historia.tempoMeasurements(payload).filter(p => p.ageMonths === 126).map(p => p.boneAgeYears ?? null);
    const inny = {...zapis([{...pomiar, uid:'m-pro'}], [{...pomiar, boneAgeYears:9.5}]), ...gh(10)};
    expect(uzywany(historia.project(inny))).toEqual([10]);
    expect(historia.review(inny)).toMatchObject([{source:{boneAgeYears:9.5}, candidates:[{point:{boneAgeYears:10}, same:false}]}]);
    expect(() => historia.resolve(inny, [{action:'one', target:0}])).toThrow('Sprawdź ponownie wszystkie wcześniejsze pomiary.');
    expect(uzywany(historia.resolve(inny, [{action:'keep', target:0}]))).toEqual([10]);
    const zgodny = {...inny, ...gh('9,5')}, po = historia.resolve(zgodny, [{action:'one', target:0}]);
    expect(historia.review(zgodny)).toMatchObject([{candidates:[{point:{boneAgeYears:9.5}, same:true}]}]);
    expect(wiersze(po)).toEqual([{...pomiar, uid:'m-pro'}]);
    expect(uzywany(po)).toEqual([9.5]);
    // Punkt GH innego pomiaru nie jest wiekiem kostnym tego wiersza.
    const obcy = {...inny, ghTherapyPoints:[{...gh(10).ghTherapyPoints[0], height:133}]};
    expect(wiersze(historia.resolve(obcy, [{action:'one', target:0}]))).toEqual([{...pomiar, uid:'m-pro', boneAgeYears:9.5}]);
  });

  it('dwa równe wiersze PRO bez identyfikatora: 10 lat widać tylko przy tym, który je ma', () => {
    const dane = zapis([{...pomiar, boneAgeYears:10}, {...pomiar}], [{...pomiar, boneAgeYears:9.5}]);
    expect(historia.review(dane)[0].candidates.map(c => c.point.boneAgeYears ?? null)).toEqual([10, null]);
    expect(wiersze(historia.resolve(dane, [{action:'one', target:1}])).map(r => r.boneAgeYears)).toEqual([10, 9.5]);
  });

  it('nie przyjmuje „To jeden pomiar” dla innych wymiarów bez wieku kostnego, dwóch zapisów na jeden wiersz i wpisu z leczenia GH', () => {
    const pro = {...pomiar, uid:'m-pro'};
    const odmowa = (dane, odpowiedzi) => expect(() => historia.resolve(dane, odpowiedzi)).toThrow('Sprawdź ponownie wszystkie wcześniejsze pomiary.');
    odmowa(zapis([{...pro, height:132}], [{...pomiar}]), [{action:'one', target:0}]);
    odmowa(zapis([pro], [{...pomiar, boneAgeYears:9.5}, {...pomiar, boneAgeYears:9.6}]), [{action:'one', target:0}, {action:'one', target:0}]);
    odmowa(zapis([pro], [{...pomiar, boneAgeYears:9.5, ghSync:true, ghId:'gh-1'}]), [{action:'one', target:0}]);
  });

  it('wartości powyżej 20 lat nie przenosi do wersji PRO', () => {
    const dane = zapis([{...pomiar, uid:'m-pro'}], [{...pomiar, boneAgeYears:25}]);
    expect(() => historia.resolve(dane, [{action:'one', target:0}])).toThrow('Sprawdź ponownie wszystkie wcześniejsze pomiary.');
    expect(wiersze(historia.resolve(dane, [{action:'keep', target:0}]))).toEqual([{...pomiar, uid:'m-pro'}]);
  });
});

describe('wynik tempa wzrastania w Karcie po odpowiedzi lekarza', () => {
  // Dziewczynka 11 l. 6 mies., 138 cm; rok wcześniej 133,5 cm. Wiek kostny 9,5 ma tylko dawny zapis podstawowy.
  const win = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode('pro'), crypto:globalThis.crypto});
  loadBrowserScript('vilda_tempo_wzrastania.js', win);
  const {VildaGrowthHistory:historia, VildaTempoWzrastania:silnik} = win;
  // To samo wywołanie co patientVelocity() Karty pacjenta (vilda_auth_ui.js).
  const karta = payload => {
    const pomiary = historia.tempoMeasurements(payload), dzis = {ageMonths:138, height:138, weight:30.2, dateISO:'2026-12-17', uid:'biezacy'};
    const badania = silnik.uporzadkuj(pomiary.filter(r => r.boneAgeYears > 0)), ostatnie = badania.at(-1);
    return silnik.policz(pomiary, dzis, 'F', ostatnie ? {boneAge:{baMonths:Math.round(ostatnie.boneAgeYears * 12), atAgeMonths:ostatnie.ageMonths}} : {});
  };
  const dane = () => zapis([{...pomiar, height:133.5}], [{...pomiar, height:133.5, boneAgeYears:9.5}]);

  it('z dodanym wiekiem kostnym 4,5 cm/rok jest poniżej normy ≥5 cm/rok', () => {
    expect(karta(historia.resolve(dane(), [{action:'one', target:0}])))
      .toMatchObject({cmPerYear:4.5, basis:'boneAge', normLabel:'≥5 cm/rok — wg wieku kostnego 9 lat 6 mies.', slow:true});
  });

  it('bez wieku kostnego ta sama wartość mieści się w normie ≥4 cm/rok, a drugi równy pomiar odbiera wynik', () => {
    expect(karta(historia.resolve(dane(), [{action:'keep', target:0}]))).toMatchObject({cmPerYear:4.5, basis:'generic', slow:false});
    expect(karta(historia.resolve(dane(), [{action:'both', target:null}]))).toBeNull();
  });
});

describe('sejf: wiek kostny po decyzji lekarza', () => {
  const surowy = (pakiet, id) => pakiet.patients.flatMap(p => p.snapshots).find(row => row.snapshotId === id).payload;
  const konto = async () => {
    const d = await urzadzenie({krypto:false});
    d.v.lock();
    await profilTegoSamegoKonta(d.win, d.A.haslo, {label:'Fikcyjna lekarka', iterations:10000});
    await czytnikRekordowTegoKonta(d.win);
    return d;
  };
  const widok = async (d, id) => {
    const glowa = (await d.v.getPatient(id)).snapshots[0].payload;
    return {
      wiersze:glowa.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null]),
      os:(await d.v.listPatientTimelineEvents(id)).filter(e => e.type === 'measurement').map(e => [e.ageMonths, e.boneAgeYears ?? null]),
      tempo:d.win.VildaGrowthHistory.tempoMeasurements(glowa).map(p => [p.ageMonths, p.boneAgeYears ?? null]),
    };
  };

  it('wizyta ma jeden pomiar z wiekiem kostnym 9,5 na obu urządzeniach, a oryginał i decyzja zostają w archiwum', async () => {
    const d = await konto(), v = d.v;
    const {patientId:id, snapshotId:sid} = await v.savePatient(zapis([{...pomiar}], [{...pomiar, boneAgeYears:9.5}]), {dedup:false});
    const stary = await v.exportSyncPayload(), oryginal = surowy(stary, sid);
    d.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', d.win);
    expect((await widok(d, id)).os).toEqual([[138, null], [126, null]]);
    const {ref, items} = await v.getGrowthReview(id, sid, current);
    expect(items).toMatchObject([{source:{boneAgeYears:9.5}, candidates:[{index:0, same:false}], protected:false}]);
    const wybor = [{action:'one', target:0}];
    await v.resolveGrowthHistory(id, ref, wybor, current);
    const oczekiwane = {wiersze:[[126, 9.5]], os:[[138, null], [126, 9.5]], tempo:[[126, 9.5]]};
    const po = await widok(d, id);
    expect({...po, tempo:po.tempo.filter(([m]) => m === 126)}).toEqual(oczekiwane);
    expect(await v.getGrowthReview(id, sid, current)).toBeNull();
    const archiwum = surowy(await v.exportSyncPayload(), sid)._visitCorrection.growth;
    expect(archiwum.originals).toMatchObject([{choices:wybor, original:oryginal}]);

    const drugi = await konto();
    drugi.win.VildaGrowthMode = mode('pro');
    loadBrowserScript('vilda_tempo_wzrastania.js', drugi.win);
    await drugi.v.mergeSyncPayload(stary);
    await drugi.v.mergeSyncPayload(await v.exportSyncPayload());
    const tam = await widok(drugi, id);
    expect({...tam, tempo:tam.tempo.filter(([m]) => m === 126)}).toEqual(oczekiwane);
    expect(surowy(await drugi.v.exportSyncPayload(), sid)._visitCorrection.growth).toEqual(archiwum);
    // Ponowne pobranie dawnego zapisu nie cofa decyzji.
    await drugi.v.mergeSyncPayload(stary);
    expect((await widok(drugi, id)).wiersze).toEqual([[126, 9.5]]);
  });
});

describe('okno „Sprawdź wcześniejsze pomiary”', () => {
  async function otworz(items) {
    const d = atrapaDokumentu(), wyslane = [];
    const utworz = d.createElement;
    d.createElement = tag => {
      const el = utworz(tag);
      if (tag === 'dialog') { el.showModal = () => { el.open = true; }; el.close = () => { el.open = false; el.onclose?.(); }; }
      return el;
    };
    d.removeEventListener = () => {};
    const w = {CustomEvent:class { constructor(type, init) { Object.assign(this, {type}, init); } }, VildaHomeWorkspace:{refresh() {}},
      VildaHomeEncounter:{growthReviewPending:() => true, state:() => ({mode:'edit'}),
        prepareGrowthReview:async () => ({items, current:() => true, submit:async wybor => { wyslane.push(wybor); return true; }})}};
    const reviewGrowth = vm.runInNewContext('async ' + funkcjaZ(zrodlo('vilda_home_gabinet.js'), 'reviewGrowth') + '\nreviewGrowth', {
      w, d, owns:() => true, access:() => true, capturePatientScreen:() => () => true, editDisplayed:async () => true,
      selecting:false, historyView:null, screen:'edit', showMessage() {}, detach() {}, showOverview() {}, schedule() {},
    });
    await reviewGrowth('fikcyjny-pacjent');
    const okno = d.getElementById('gbGrowthReview');
    const wybierz = async tekst => {
      const label = okno.querySelectorAll('label').find(el => el.textContent === tekst);
      label.querySelector('input').onchange();
      await okno.querySelectorAll('button').find(el => el.textContent === 'Zatwierdź pomiary').onclick();
    };
    return {opisy:teksty(okno, 'fieldset p'), opcje:teksty(okno, 'label'), wybierz, wyslane};
  }
  const historia = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:mode('pro'), crypto:globalThis.crypto}).VildaGrowthHistory;
  const pytania = (pro, free) => historia.review(zapis(pro, free));

  it('wiek kostny tylko w dawnym zapisie: lekarz wybiera, czy dodać go do wersji PRO', async () => {
    const okno = await otworz(pytania([{...pomiar, dateISO:'2025-12-01'}], [{...pomiar, dateISO:'2025-12-01', boneAgeYears:9.5}]));
    expect(okno.opisy).toEqual([
      'Dawny zapis podstawowy · 01.12.2025 · 10 lat 6 mies. · 131,5 cm · 26,5 kg · Wiek kostny (lata) 9,5',
      'PRO · 01.12.2025 · 10 lat 6 mies. · 131,5 cm · 26,5 kg']);
    expect(okno.opcje).toEqual(['To jeden pomiar. Dodaj wiek kostny do wersji PRO', 'Zachowaj tę wersję PRO bez wieku kostnego', 'To dwa pomiary']);
    await okno.wybierz('To jeden pomiar. Dodaj wiek kostny do wersji PRO');
    expect(JSON.parse(JSON.stringify(okno.wyslane))).toEqual([[{action:'one', target:0}]]);
  });

  it('dwie różne wartości: okno pokazuje obie i nie proponuje przeniesienia', async () => {
    const okno = await otworz(pytania([{...pomiar, boneAgeYears:10}], [{...pomiar, boneAgeYears:9.5}]));
    expect(okno.opisy[0]).toContain('Wiek kostny (lata) 9,5');
    expect(okno.opisy[1]).toContain('Wiek kostny (lata) 10');
    expect(okno.opcje).toEqual(['Zachowaj tę wersję PRO', 'To dwa pomiary']);
  });

  it('wiek kostny z punktu GH: okno pokazuje go przy wersji PRO', async () => {
    const dane = {...zapis([{...pomiar}], [{...pomiar, boneAgeYears:9.5}]),
      ghTherapyPoints:[{id:'gh-1', ageYears:10, ageMonths:6, height:131.5, weight:26.5, boneAge:10}]};
    const okno = await otworz(historia.review(dane));
    expect(okno.opisy[1]).toBe('PRO · Bez daty · 10 lat 6 mies. · 131,5 cm · 26,5 kg · Wiek kostny (lata) 10');
    expect(okno.opcje).toEqual(['Zachowaj tę wersję PRO', 'To dwa pomiary']);
  });

  it('bez wieku kostnego w dawnym zapisie i dla wpisu z leczenia GH odpowiedzi są jak dotąd', async () => {
    const pro = {...pomiar, uid:'m-pro'}, dawny = {...pomiar, uid:'m-dawny'};
    expect((await otworz(pytania([pro], [dawny]))).opcje).toEqual(['To jeden pomiar', 'To dwa pomiary']);
    expect((await otworz(pytania([{...pro, boneAgeYears:9.5}], [dawny]))).opcje).toEqual(['To jeden pomiar', 'To dwa pomiary']);
    expect((await otworz(pytania([{...pomiar, height:132}], [{...pomiar}]))).opcje).toEqual(['Zachowaj tę wersję PRO', 'To dwa pomiary']);
    expect((await otworz(pytania([], [{...pomiar, boneAgeYears:9.5}]))).opcje).toEqual(['Przenieś pomiar do PRO', 'Pozostaw tylko w archiwum']);
    expect((await otworz(pytania([{...pomiar}], [{...pomiar, boneAgeYears:9.5, ghSync:true}]))).opcje).toEqual(['Pozostaw tylko w archiwum']);
  });

  it('wartości powyżej 20 lat okno nie proponuje przenieść', async () => {
    expect((await otworz(pytania([{...pomiar}], [{...pomiar, boneAgeYears:25}]))).opcje).toEqual(['Zachowaj tę wersję PRO', 'To dwa pomiary']);
  });
});
