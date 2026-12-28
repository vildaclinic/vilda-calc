import {describe, expect, it} from 'vitest';
import {utworzAtrapeMonitoraGh} from '../support/gh-monitor-atrapa.mjs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

// P-WIEK-KOSTNY-ODCZYT przy punktach leczenia GH: listy w Karcie i w DocPro pokazują wiek kostny pomiaru punktu i ostrzegają
// o dwóch różnych wartościach, „Wybierz z historii” bierze poprawiony wiersz, a okno i nowy punkt przyjmują tylko poprawną
// wartość tej wizyty. Prawdziwe: monitor GH, VildaGhPunkty, blok Karty, parowanie punktów z wierszami (VildaAdvancedGrowth)
// i wspólny odczyt (VildaTempoWzrastania). VildaBoneAge.study() zastępuje ten sam odczyt z pól atrapy. Dane fikcyjne.
const PID = 'fikc-pacjent';
const gh = (id, type, ageYears, ageMonths, weight, height, extra = {}) => ({id, type, ageYears, ageMonths, weight, height, boneAge:null,
  dose:0.03, doseUnit:'mg/kg/d', drug:'Omnitrope 10 mg', program:'SNP', igf1:null, igf1Unit:'ng/mL', igf1DaysSinceDose:null, doseAbs:0.8, ...extra});
const START = gh('g-w', 'start', 9, 0, 23, 122);
const K123 = (extra) => gh('g-123', 'continue', 10, 3, 25.5, 129.8, extra);
const wiersz = (ageMonths, height, weight, boneAge, extra = {}) => ({uid:'m-' + ageMonths, ageMonths, height, weight, boneAge, ...extra});
const W123 = (boneAge, extra) => wiersz(123, 129.8, 25.5, boneAge, extra);
const kontekst = (current, last = null) => ({version:1, current, last});
const badanie = (years, atAgeMonths, source = 'measured') => ({years, atAgeMonths, dateISO:null, source});
const liczba = (v) => (v == null || String(v).trim() === '' ? null : Number(String(v).replace(',', '.')));

function strona({punkty, wiersze = [], wizyta = {}, kontekstBadania = kontekst(null), bezOdczytu = false, tylkoOdczyt = true}) {
  const w = {ageMonths:132, height:134.8, weight:28, uid:'m-teraz', ...wizyta};
  const a = utworzAtrapeMonitoraGh({punkty, tylkoOdczyt, pola:{age:String(Math.floor(w.ageMonths / 12)), ageMonths:String(w.ageMonths % 12),
    weight:String(w.weight), height:String(w.height)}});
  const {win, doc} = a, proto = Object.getPrototypeOf(doc.createElement('div'));
  proto.append = function (...x) { x.forEach((n) => this.appendChild(typeof n === 'string' ? doc.createTextNode(n) : n)); };
  proto.replaceChildren = function (...x) { this.textContent = ''; this.append(...x); };
  proto.isEqualNode = () => false; // blok rysuje się od nowa
  const klatki = [];
  Object.assign(win, {AbortController, requestAnimationFrame:(f) => klatki.push(f)});
  for (const plik of ['vilda_tempo_wzrastania.js', 'vilda_gh_programy_dane.js', 'vilda_advanced_growth.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, win);
  const tabela = doc.createElement('div');
  tabela.id = 'advMeasurements';
  doc.body.appendChild(tabela);
  for (const r of wiersze) {
    const el = doc.createElement('div');
    el.className = 'measure-row';
    if (r.uid) el.setAttribute('data-measurement-uid', r.uid);
    for (const [klasa, v] of [['adv-age-years', Math.floor(r.ageMonths / 12)], ['adv-age-months', r.ageMonths % 12], ['adv-height', r.height], ['adv-weight', r.weight],
      ['adv-bone-age', r.boneAge]]) {
      const pole = doc.createElement('input');
      pole.className = klasa; pole.value = v == null ? '' : String(v);
      el.appendChild(pole);
    }
    tabela.appendChild(el);
  }
  const wezly = () => tabela.querySelectorAll('.measure-row').filter((r) => !r.hasAttribute('data-gh-id'));
  const pole = (r, k) => liczba(r.querySelector('.' + k).value);
  win.VildaBoneAge.study = bezOdczytu ? () => null : () => {
    const wpisy = new Map(wezly().map((r) => [r, {uid:r.getAttribute('data-measurement-uid'), ageMonths:pole(r, 'adv-age-years') * 12 + pole(r, 'adv-age-months'),
      height:pole(r, 'adv-height'), weight:pole(r, 'adv-weight'), boneAgeYears:pole(r, 'adv-bone-age')}])), pary = [];
    win.VildaAdvancedGrowth.ghTherapyCopies(win.ghTherapyPoints, wezly()).forEach((r, punkt) => { if (r) pary.push({punkt, pomiar:wpisy.get(r)}); });
    return win.VildaTempoWzrastania.badaniaKostne({wizyta:w, kontekst:kontekstBadania, pomiary:[...wpisy.values()], punkty:win.ghTherapyPoints, pary});
  };
  a.wyczyscDziennik();
  return {...a, win, doc, klatka:() => klatki.splice(0).forEach((f) => f()), wiersz:(i) => wezly()[i], wpisz:(el, v) => { el.value = v; el.dispatchEvent(new win.Event('change', {bubbles:true})); }};
}

/** Lista „Punkty leczenia” Karty: otwarta wizyta (lista robocza) albo pokazana wersja. */
function karta(s, {zrodlo = 'wizyta', wieki = null} = {}) {
  const {win, doc} = s;
  Object.assign(win, {VildaHomeEncounter:{state:() => ({mode:'browse', visitId:null, busy:false})}, VildaDataImportExport:{}, VildaVault:{}});
  if (wieki) win.VildaKartaGh = {wiekiKostne:() => wieki};
  loadBrowserScript('vilda_gh_punkty_karta.js', win);
  const slot = doc.createElement('div');
  doc.body.appendChild(slot);
  win.VildaGhPunktyKarta.renderInto(slot, {patientId:PID, presentation:'gabinet', isCurrent:() => true, captureVisitBinding:() => null,
    points:() => ({lista:win.ghTherapyPoints, zrodlo, niespojna:false})});
  const wiersze = () => slot.querySelectorAll('tr').filter((r) => r.getAttribute('data-gh-point-id')).map((r) => {
    const teksty = (k) => r.querySelectorAll('.' + k).map((x) => x.textContent);
    expect(teksty('vpt-ghp-c-dop'), 'wąski ekran pokazuje to samo').toEqual(teksty('vpt-ghp-dop'));
    return [r.getAttribute('data-gh-point-id'), teksty('vpt-ghp-dop'), r.hasAttribute('data-gh-point-bone-age-differs')];
  });
  return {slot, wiersze, ostrzezenia:() => slot.querySelectorAll('[data-gh-points-bone-age-differs]').map((x) => [x.className, x.textContent])};
}
const docpro = (s) => ({
  ostrzezenia:() => s.pole('ghTherapyTbody').querySelectorAll('.gh-bone-conflict-row').map((x) => x.textContent),
  komorki:() => s.pole('ghTherapyTbody').querySelectorAll('tr').filter((r) => r.children.length > 5).map((r) => r.children[4].childNodes.map((n) => n.textContent)),
});
const BRAK = '—';

describe('listy punktów GH: wiek kostny pomiaru i ostrzeżenie o dwóch wartościach', () => {
  const OPIS = 'Wiek 10 l. 3 mies. Punkt leczenia ma wiek kostny 9,5 l., a historia pomiarów 9,0 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.';

  it.each([['po identyfikatorze pomiaru', {measurementUid:'m-123'}], ['dawny punkt, po równych wymiarach', {}]])(
    'punkt 9,5 i wiersz historii 9,0 (%s): ostrzeżenie nad listą i przy punkcie, w Karcie i w DocPro', (_, wiazanie) => {
      const s = strona({punkty:[START, K123({boneAge:9.5, ...wiazanie})], wiersze:[W123(9)]}), k = karta(s), d = docpro(s);
      expect(k.ostrzezenia()).toEqual([['vpt-ghp-warn', OPIS]]);
      expect(k.wiersze()).toEqual([['g-123', ['wiek kostny 9,5 l.', 'w historii pomiarów 9,0 l.'], true], ['g-w', [], false]]);
      s.wpisz(s.pole('advBoneAge'), '');
      expect(d.ostrzezenia()).toEqual(['⚠ ' + OPIS]);
      expect(d.komorki()).toEqual([[BRAK], ['9,50', 'w historii pomiarów 9,0 l.']]);
      // Odczyt niczego nie zapisuje.
      expect(s.dziennik.filter((x) => ['M', 'RM', 'BC', 'E'].includes(x.rodzaj))).toEqual([]);
    });

  it('po poprawie wiersza ostrzeżenie znika samo w Karcie i w DocPro', () => {
    const s = strona({punkty:[START, K123({boneAge:9.5, measurementUid:'m-123'})], wiersze:[W123(9)]}), k = karta(s), d = docpro(s);
    s.wpisz(s.pole('advBoneAge'), '');
    expect([k.ostrzezenia().length, d.ostrzezenia().length]).toEqual([1, 1]);
    s.wpisz(s.wiersz(0).querySelector('.adv-bone-age'), '9,5');
    s.klatka();
    expect([k.ostrzezenia(), d.ostrzezenia()]).toEqual([[], []]);
    expect(k.wiersze()[0]).toEqual(['g-123', ['wiek kostny 9,5 l.'], false]);
    expect(d.komorki()[1]).toEqual(['9,50']);
  });

  it.each([
    ['ta sama wartość zapisana inaczej', {boneAge:9}, '9,0', ['wiek kostny 9,0 l.']],
    ['wartość tylko w punkcie', {boneAge:9.5}, null, ['wiek kostny 9,5 l.']],
    ['wartość tylko w wierszu', {}, 9, ['wiek kostny 9,0 l. (z historii pomiarów)']],
    ['wartość wiersza spoza zakresu', {boneAge:9.5}, 95, ['wiek kostny 9,5 l.']],
    ['nigdzie', {}, null, []],
  ])('bez ostrzeżenia: %s', (_, wPunkcie, wWierszu, oczekiwane) => {
    const s = strona({punkty:[START, K123({measurementUid:'m-123', ...wPunkcie})], wiersze:[W123(wWierszu)]}), k = karta(s);
    expect(k.ostrzezenia()).toEqual([]);
    expect(k.wiersze()[0]).toEqual(['g-123', oczekiwane, false]);
  });

  it('DocPro: punkt bez własnej wartości pokazuje wiek kostny swojego pomiaru ze źródłem', () => {
    const s = strona({punkty:[START, K123({measurementUid:'m-123'})], wiersze:[W123(9)]}), d = docpro(s);
    s.wpisz(s.pole('advBoneAge'), '');
    expect(d.komorki()).toEqual([[BRAK], ['9,00 (z historii pomiarów)']]);
  });

  it('dwa punkty jednego pomiaru nie zgadzają się, a wiersz jest pusty', () => {
    const dwa = [START, K123({boneAge:9.5, measurementUid:'m-123'}), {...K123({boneAge:8, measurementUid:'m-123'}), id:'g-123b'}];
    const k = karta(strona({punkty:dwa, wiersze:[W123(null)]}));
    expect(k.ostrzezenia()).toEqual([['vpt-ghp-warn', 'Wiek 10 l. 3 mies. Punkty leczenia tego pomiaru mają różny wiek kostny: 9,5 l. i 8,0 l. '
      + 'Do czasu poprawy pomiar jest liczony bez wieku kostnego.']]);
    expect(k.wiersze().filter((r) => r[2]).map((r) => r[1][1])).toEqual(['inny punkt tego pomiaru ma inny wiek kostny', 'inny punkt tego pomiaru ma inny wiek kostny']);
  });

  it('punkt tej wizyty: różnica z polem wizyty jest zgłoszona, wartość pola widać przy punkcie bez własnej', () => {
    const tej = (extra) => [START, gh('g-t', 'continue', 11, 0, 28, 134.8, {measurementUid:'m-teraz', ...extra})], pole = kontekst(badanie(9, 132));
    const rozne = karta(strona({punkty:tej({boneAge:9.5}), kontekstBadania:pole}));
    expect(rozne.ostrzezenia()[0][1]).toBe('Wiek 11 l. 0 mies. Punkt leczenia ma wiek kostny 9,5 l., a pole wieku kostnego tej wizyty 9,0 l. '
      + 'Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.');
    expect(rozne.wiersze()[0]).toEqual(['g-t', ['wiek kostny 9,5 l.', 'w polu tej wizyty 9,0 l.'], true]);
    const puste = karta(strona({punkty:tej(), kontekstBadania:pole}));
    expect([puste.ostrzezenia(), puste.wiersze()[0]]).toEqual([[], ['g-t', ['wiek kostny 9,0 l. (z tej wizyty)'], false]]);
  });

  it('pole wizyty różni się tylko od jej wiersza historii: punkt GH zgodny z polem jest bez ostrzeżenia', () => {
    const tej = (boneAge) => [START, gh('g-t', 'continue', 11, 0, 28, 134.8, {measurementUid:'m-teraz', boneAge})];
    const wiersze = [wiersz(132, 134.8, 28, 8, {uid:'m-teraz'})], pole = kontekst(badanie(9, 132));
    const zgodny = strona({punkty:tej(9), wiersze, kontekstBadania:pole});
    expect(zgodny.win.VildaBoneAge.study().konflikty).toMatchObject([{gdzie:'wizyta', liczona:9, wiersz:8, wPunktach:[9]}]);
    expect([karta(zgodny).ostrzezenia(), karta(zgodny).wiersze()[0]]).toEqual([[], ['g-t', ['wiek kostny 9,0 l.'], false]]);
    // Puste pole: liczy się wiersz tej wizyty, więc tekst mówi o historii pomiarów.
    expect(karta(strona({punkty:tej(9), wiersze})).ostrzezenia()[0][1]).toBe('Wiek 11 l. 0 mies. Punkt leczenia ma wiek kostny 9,0 l., '
      + 'a historia pomiarów 8,0 l. Obliczenia korzystają z 8,0 l. Sprawdź wynik badania i popraw błędną wartość.');
  });

  // Dawne 8 lat bez daty badania: punkt tej wizyty (11 l. 0 mies.) i punkt z 10 l. 3 mies., oba bez własnej wartości.
  it.each([
    ['kopia przy tej wizycie: tylko punkt pierwszego pomiaru', 8, kontekst(badanie(8, 132, 'legacy')), [], ['wiek kostny 8,0 l. (z historii pomiarów)']],
    ['stoi tylko w polu tej wizyty: jej punkt', null, kontekst(badanie(8, 132, 'legacy')), ['wiek kostny 8,0 l. (z tej wizyty)'], []],
    ['nie wiadomo, z której wizyty: żaden punkt', null, kontekst(null, badanie(8, null, 'legacy')), [], []],
  ])('dawna wartość bez daty badania, %s', (_, wWierszu, kontekstBadania, tejWizyty, wczesniejszy) => {
    const s = strona({punkty:[START, gh('g-t', 'continue', 11, 0, 28, 134.8, {measurementUid:'m-teraz'}), K123({measurementUid:'m-123'})],
      wiersze:[W123(wWierszu)], kontekstBadania}), k = karta(s);
    expect([k.ostrzezenia(), k.wiersze().map((r) => r[1])]).toEqual([[], [tejWizyty, wczesniejszy, []]]);
    expect(s.win.VildaBoneAge.study().bezCzasu).toBe(tejWizyty.length + wczesniejszy.length ? null : 8);
  });

  it('pokazana wersja czyta wieki kostne z zapisu Karty, a bez wspólnego odczytu (tryb Free) lista jak dotąd', () => {
    const s = strona({punkty:[START, K123({measurementUid:'m-123'})], wiersze:[W123(9)]});
    const zapisane = new Map([[s.win.ghTherapyPoints[1], {lata:8.5, skad:'historia', rozny:null}]]);
    expect(karta(s, {zrodlo:'pokazana', wieki:zapisane}).wiersze()[0][1]).toEqual(['wiek kostny 8,5 l. (z historii pomiarów)']);
    const wolna = karta(strona({punkty:[START, K123({boneAge:9.5, measurementUid:'m-123'})], wiersze:[W123(9)], bezOdczytu:true}));
    expect([wolna.ostrzezenia(), wolna.wiersze()[0]]).toEqual([[], ['g-123', ['wiek kostny 9,5 l.'], false]]);
  });
});

describe('„Wybierz z historii pomiarów”: wiek kostny z poprawionego wiersza', () => {
  const {win} = strona({punkty:[START]});
  loadBrowserScript('vilda_gh_punkty_karta.js', win);
  const M = win.VildaGhPunktyKarta.model;
  win.VildaBoneAge.visitYearsFor ||= (advanced, at) => (advanced?.boneAgeContext?.current?.source === 'legacy' ? null : win.VildaBoneAge.currentYearsFor(advanced, at));
  const wizyta = (visitId, ageMonths, height, weight, uid, clinicalDateISO, boneAgeContext, measurements = []) => ({patientId:PID, visitId, snapshotId:visitId + '-s', rev:1,
    origin:'explicit', clinicalDateISO, payload:{visit:{version:1, patientId:PID, visitId}, user:{sex:'M', age:Math.floor(ageMonths / 12), ageMonths:ageMonths % 12, height, weight,
      measuredAtISO:clinicalDateISO, measurementUid:uid}, advanced:{boneAgeContext, data:{measurements}}}});
  const zapis = (uid, ageMonths, boneAgeYears) => ({uid, ageMonths, ageYears:ageMonths / 12, height:131.5, weight:26.5, dateISO:'2026-06-10', ...(boneAgeYears === undefined ? {} : {boneAgeYears})});
  const dawna = (ctx = kontekst(badanie(9, 126))) => wizyta('v1', 126, 131.5, 26.5, 'm-1', '2026-06-10', ctx);
  const nowa = (wiersze) => wizyta('v2', 132, 134.8, 28, 'm-2', '2026-12-10', kontekst(null, badanie(9, 126)), wiersze);
  const lista = (wizyty, punkty = [START]) => M.wierszeHistorii(wizyty, PID, punkty).map((x) => [x.wiekMies, x.wiekKostny, x.pola.wiekKostny, x.zajety, x.powod, x.tekst]);

  it('wiersz poprawiony w nowszej wizycie zastępuje wartość dawnej wizyty', () => {
    expect(lista([nowa([zapis('m-1', 126, 9.5)]), dawna()])[1]).toEqual([126, 9.5, '9,5', false, null, '10.06.2026 · 10 l. 6 mies. · 131,5 cm · 26,5 kg · wiek kostny 9,5 l.']);
  });
  it('wiersz opróżniony w nowszej wizycie też zastępuje dawną wartość, a wiersz bez tego identyfikatora — nie', () => {
    expect(lista([nowa([zapis('m-1', 126)]), dawna()])[1]).toEqual([126, null, '', false, null, '10.06.2026 · 10 l. 6 mies. · 131,5 cm · 26,5 kg']);
    expect(lista([nowa([zapis('m-inny', 126)]), dawna()])[1].slice(0, 3)).toEqual([126, 9, '9']);
  });
  it('pomiar najnowszej wizyty zostaje przy jej własnym polu', () => {
    const v = wizyta('v2', 132, 134.8, 28, 'm-2', '2026-12-10', kontekst(badanie(10, 132)), [{...zapis('m-2', 132), height:134.8, weight:28}]);
    expect(lista([v])[0].slice(0, 3)).toEqual([132, 10, '10']);
  });
  it('pomiar, którego punkt stoi w innym miesiącu, jest zajęty', () => {
    const punkt = gh('g-132', 'continue', 11, 0, 28, 134.8, {boneAge:9.5, measurementUid:'m-1'});
    const v = wizyta('v2', 138, 138, 29.5, 'm-2', '2026-12-10', kontekst(null), [zapis('m-1', 131, null)]);
    expect(lista([v], [START, punkt])[1]).toEqual([131, null, '', true, 'Ten pomiar ma już punkt leczenia GH w wieku 11 l. 0 mies.', '10.06.2026 · 10 l. 11 mies. · 131,5 cm · 26,5 kg']);
    expect(lista([v])[1][3]).toBe(false);
  });
  it.each([['z identyfikatorem', false], ['bez identyfikatora, jak w dawnych kartach', true]])('kopii dawnej liczby nie podpowiada, a przy pierwszym pomiarze z nią tak (wiersze %s)', (_, bezNumeru) => {
    const sejf = loadBrowserScript('vilda_vault.js', {VildaGrowthMode:{pro:() => true, free:() => false, pending:() => false}}), {VildaGrowthHistory:atrapa} = win;
    win.VildaGrowthHistory = sejf.VildaGrowthHistory;
    const pomiary = [[114, 9], [120, 9], [126, 9.5]].map(([m, lata]) => ({...zapis(bezNumeru ? undefined : 'm-' + m, m, lata), height:100 + m / 4}));
    const v = wizyta('v2', 132, 134.8, 28, 'm-2', '2026-12-10', kontekst(null, badanie(9, 120, 'legacy')), pomiary);
    const zwykla = lista([v]).map((x) => x.slice(0, 3));
    v.payload._visitCorrection = {alternatives:[{}, {}]}; // „Konflikt korekt”: lista jest z głównej wersji
    const konflikt = lista([v]).map((x) => x.slice(0, 3));
    win.VildaGrowthHistory = atrapa;
    for (const wiersze of [zwykla, konflikt]) expect(wiersze).toEqual([[132, null, ''], [126, 9.5, '9,5'], [120, null, ''], [114, 9, '9']]);
  });
  it('wartości bez czasu oznaczenia i spoza zakresu nie podpowiada', () => {
    expect(lista([dawna(kontekst(badanie(8.5, 126, 'legacy')))])[0].slice(1, 3)).toEqual([null, '']);
    expect(lista([nowa([zapis('m-1', 126, 114)])])[1].slice(1, 3)).toEqual([null, '']);
  });

  const WYBOR = {typ:'continue', program:'SNP', preparat:'Omnitrope 10 mg', podawana:'0,8', igf1:'', dniIgf:''};
  const ZAKRES = 'Wiek kostny musi być większy od 0 i nie większy niż 20 lat.';
  it('okno punktu odmawia wieku kostnego spoza zakresu i wskazuje pole', () => {
    const ocen = (wiekKostny) => M.ocenWstecznego([START], M.pomiarZPol({lata:'10', miesiace:'0', wzrost:'132', masa:'29', wiekKostny}), WYBOR, {historia:[], wiersze:[]});
    for (const v of ['0', '-1', '20,5', '114']) expect(ocen(v), v).toEqual({ok:false, kod:'wiek-kostny', komunikat:ZAKRES, pola:['wiekKostny']});
    expect(['9,5', '20', ''].map((v) => ocen(v).punkt.boneAge)).toEqual([9.5, 20, null]);
  });
  it('edycja: dawna wartość spoza zakresu nie zatrzymuje poprawki innego pola, zmiana na inną złą — tak', () => {
    const punkt = K123({boneAge:114}), L = [START, punkt], pola = M.domyslneEdycji(punkt, L);
    const ocen = (zmiany) => M.ocenEdycji(L, 'g-123', M.odciskPunktu(punkt), M.pomiarZPol({...pola, ...zmiany}), {...pola, ...zmiany});
    expect(ocen({wzrost:'130'})).toMatchObject({ok:true});
    expect(ocen({wiekKostny:'115'})).toEqual({ok:false, kod:'wiek-kostny', komunikat:ZAKRES, pola:['wiekKostny']});
    expect(ocen({wiekKostny:'9,5'}).lista.at(-1).boneAge).toBe(9.5);
  });
  it('punkt z tej wizyty w Karcie nie bierze wartości bez czasu oznaczenia', () => {
    const snap = (source) => ({user:{age:11, ageMonths:0, height:134.8, weight:28}, advanced:{boneAgeYears:8.5, boneAgeContext:kontekst(badanie(8.5, 132, source))}});
    expect([M.pomiarZSnapshotu(snap('measured')).wiekKostny, M.pomiarZSnapshotu(snap('legacy')).wiekKostny]).toEqual([8.5, null]);
    expect(M.pomiarZSnapshotu({...snap('measured'), advanced:{boneAgeYears:8.5}}).wiekKostny).toBeNull();
  });
});

describe('DocPro: nowy punkt z karty (tryb edycji monitora)', () => {
  it.each([['badanie tej wizyty', 'measured', 8.5], ['wartość bez czasu oznaczenia', 'legacy', null]])('%s', (_, source, oczekiwany) => {
    const s = strona({punkty:[START], tylkoOdczyt:false}), B = s.win.VildaBoneAge;
    s.win.ghTherapyCalc = {drug:'Omnitrope 10 mg', weight:28, perDayMg:0.8, perWeekMg:5.6};
    s.pole('advBoneAge').value = '8.5';
    B.capture = () => kontekst(badanie(8.5, 132, source));
    B.visitYearsFor ||= (advanced, at) => (advanced?.boneAgeContext?.current?.source === 'legacy' ? null : B.currentYearsFor(advanced, at));
    s.kliknij('btnGhContinue');
    expect(s.win.ghTherapyPoints.map((p) => p.boneAge)).toEqual([null, oczekiwany]);
  });
});
