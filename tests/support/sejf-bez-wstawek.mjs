// Źródła sejfu do porównań w testach P-DZIENNIK-ZDARZEN (E2-PR3a2): sejf bez wstawek i kopia sejfu z licznikiem emisji.
//
// Sejf bez wstawek to kopia tekstu vilda_vault.js, w której każde wywołanie identyfikatora Bem_* albo Bob_* poza blokiem
// P-DZIENNIK-ZDARZEN (drzewo składni acorn; blok między znacznikiem początku a znacznikiem końca) jest zastąpione `void 0`,
// a wywołanie Bob_oznacz(…) daje sam tryb usuwania albo historyczne `false`. Dotyczy to także kroków
// operacji złożonych (Bem_krokStart(), Bem_krokKoniec()). Blok i `_eventLog:Bev_EKSPORT` zostają bez zmian, więc eksport
// _eventLog działa. Poza blokiem pozostają powiązanie tożsamości delty oraz odczyt źródła migracji. Hooki, zapisy i usuwanie konta jak w sejfie, do
// którego nic z bloku nie wpięto. Kopia z licznikiem emisji ma jako pierwszą instrukcję Bem_zmiana wywołanie funkcji
// testu (parametr wykonania, nie pole okna), więc liczy emisje bez dotykania okna; w repozytorium kodu licznika nie ma.
// Kopia z rejestrem łańcucha (E2-PR3a3, test A ≡ B na prawdziwych emiterach) różni się od sejfu dwoma miejscami części
// emisji: Bem_zmiana bez warunku trybu i IndexedDB (urządzenia uprzęży mają sejf na adapterze w pamięci) i Bem_doLancucha,
// które zamiast dopisania oddaje wpis funkcji testu; emitery, kroki, rangi i pomijanie powtórzeń są te same co w sejfie.
// Wykonanie tekstu jak w tests/support/load-browser-script.mjs: new Function('window', 'globalThis', …, tekst).
// Uprząż okna (okno() w tests/unit/sesja-zapisu-uprzaz.mjs, oknoMagazynu w tests/support/okno-magazynu.mjs) ładuje taki
// tekst przez opcję zrodla: { 'vilda_vault.js': (win) => zaladujZrodlo(win, tekst) }.
//
// EKSPORTY
//   SEJF, ZRODLO_SEJFU, POCZATEK_BLOKU, KONIEC_BLOKU, ZNACZNIK_EMISJI
//       Nazwa pliku sejfu, jego tekst z repozytorium (z chwili importu) i znaczniki bloku.
//   granicaBloku(zrodlo) → { a, z } — początek znacznika początku i koniec znacznika końca (pozycje w tekście); brak
//       albo powtórzony znacznik — wyjątek.
//   wywolaniaPozaBlokiem(zrodlo) → [{ nazwa, start, end }] — wywołania (CallExpression z gołym identyfikatorem) nazw
//       Bem_* i Bob_* poza blokiem, w kolejności w pliku; zagnieżdżone w argumentach innego takiego wywołania pominięte.
//   bezWstawek(zrodlo = ZRODLO_SEJFU) → tekst sejfu bez wstawek. Samokontrola przy każdym wywołaniu: wynik parsuje się,
//       poza blokiem nie ma tekstu Bem_ ani Bob_, a poza blokiem pozostaje eksport oraz przypięte wywołania bieżącego zapisu delty i odczytu źródła migracji, gdy występują w danej wersji — inaczej wyjątek.
//   zLicznikiem(zrodlo = ZRODLO_SEJFU, { opakuj } = {}) → { zrodlo, jest }
//       Kopia z instrukcją `__testEmisji.zmiana(kind, klucze, s);` na początku ciała Bem_zmiana (jest: false — źródło
//       bez funkcji Bem_zmiana, np. sejf sprzed E2-PR3a2: kopia = źródło). E2-PR3a4: w funkcjach, które czytają pole
//       bramki poza emisją, licznik tuż przed tym odczytem — `__testEmisji.przeglad(sieroty);` na początku ciała
//       Bem_przeglad (przegląd kolejki) i `__testEmisji.scalenie();` w Bem_zChmury przed instrukcją z Bob_bramka() (pary
//       scalania z chmury, po warunku otwartego kroku); źródło bez tych funkcji — bez tych liczników. Samokontrola: odczyt
//       bramki w Bem_zChmury dokładnie raz, jako instrukcja ciała. E2-PR3b (haki scalania): `__testEmisji.przegrany(p, d);`
//       w Bem_przegrany i `__testEmisji.ratunek(id);` w Bem_ratunek, każde tuż przed instrukcją z Bob_bramka() (w obu
//       dokładnie raz); źródło bez tych funkcji — bez tych liczników. opakuj: true — dodatkowo funkcje Bem_hak,
//       Bem_zHaka, Bem_zmiana, Bem_krokStart i Bem_krokKoniec (synchroniczne; od E2-PR3a4 także Bem_przeglad
//       i Bem_zChmury, od E2-PR3b Bem_przegrane, Bem_przegrany i Bem_ratunek, jeśli są) wywoływane przez opakowanie o tej
//       samej nazwie: `__testEmisji.wejscie(nazwa)`, wywołanie, w finally `__testEmisji.wyjscie(nazwa)`.
//       E3-PR0c (odsyłanie poprawionych wizyt): `__testEmisji.zastosowanie();` w Bem_zastosujEcho tuż przed instrukcją
//       z Bob_bramka() (dokładnie raz) — odczyt bramki przy włączonym przełączniku odsyłania; źródło bez tej funkcji
//       (sejf sprzed E3-PR0c) — bez tego licznika.
//   zRejestremLancucha(zrodlo = ZRODLO_SEJFU) → tekst kopii z rejestrem łańcucha: w Bem_zmiana warunek
//       `if (!T() || !Bob_trybPrywatny() || !Bob_idb()) return;` → `if (!T()) return;`, a ciało Bem_doLancucha zaczyna się
//       od `__testEmisji.lancuch(z); return;` (wpis łańcucha — { kind, klucze, s, uid } albo znacznik partii { uid,
//       znacznik } — trafia do rejestru testu; bez bazy kolejki, szyfrowania i Bob_dopiszZ). Bramka zostaje: okno potrzebuje
//       pola VILDA_EVENT_LOG = true. Samokontrola: znacznik części emisji i każda z dwóch kotwic dokładnie raz, kotwice
//       w części emisji (warunek trybu w ciele Bem_zmiana), wynik parsuje się — inaczej wyjątek (np. sejf sprzed E2-PR3a2).
//       Ładowanie: zaladujZrodlo(win, tekst, { lancuch(z) }). E3-PR0c: trzecia kotwica, opcjonalna — warunek kolejki
//       w Bem_zastosujEcho `if (Bem_kolejka()) return Bev_zastosuj(env);` → `if (!T()) return Bev_zastosuj(env);`
//       (urządzenia uprzęży nie są w trybie „Komputer prywatny”, jak warunek trybu w Bem_zmiana); brak w źródle (sejf
//       sprzed E3-PR0c) — bez zmiany, więcej niż raz albo poza częścią emisji — wyjątek.
//   bezOdsylania(zrodlo = ZRODLO_SEJFU) → { zrodlo, jest } — E3-PR0c: kopia, w której w literale Bev_EKSPORT
//       `applyEncryptedEvent: Bem_zastosuj,` zamieniono na `applyEncryptedEvent: Bev_zastosuj,` (zastosowanie zdarzenia
//       bez przełącznika odsyłania, jak przed E3-PR0c). Samokontrola: kotwica dokładnie raz, w literale Bev_EKSPORT,
//       wynik parsuje się. Źródło bez kotwicy, w którym jest `applyEncryptedEvent: Bev_zastosuj,` (sejf sprzed
//       E3-PR0c) — kopia = źródło, jest: false; bez żadnej z nich — wyjątek.
//   zaladujZrodlo(win, zrodlo, test = null) — wykonanie tekstu w oknie; test — obiekt __testEmisji kopii z licznikiem
//       albo kopii z rejestrem łańcucha.
//   licznikEmisji({ zrodlo = ZRODLO_SEJFU, opakuj = false, przy = null } = {}) → l — licznik jednego okna:
//       l.emisje ([{ kind, klucze, sesja }] każdego wywołania Bem_zmiana, sesja: true — podana sesja operacji),
//       l.przeglady ([{ sieroty }] każdego wywołania Bem_przeglad), l.scalenia ([{}] każdego odczytu bramki
//       w Bem_zChmury), l.przegrane ([{ p, d }] każdego odczytu bramki w Bem_przegrany), l.ratunki ([{ id }] każdego
//       wywołania Bem_ratunek), l.zastosowania ([{}] każdego odczytu bramki w Bem_zastosujEcho, E3-PR0c),
//       l.odczyty() — suma sześciu (odczyty pola bramki z tych funkcji),
//       l.jest, l.wEmisji() (true w trakcie opakowanej funkcji Bem_*; tylko opakuj), l.zaladuj(win) (do opcji zrodla);
//       przy(nazwa, 'wejscie' | 'wyjscie') — wołane synchronicznie na wejściu i wyjściu opakowanej funkcji.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { loadBrowserScript } from './load-browser-script.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SEJF = 'vilda_vault.js';
export const ZRODLO_SEJFU = fs.readFileSync(path.join(KORZEN, SEJF), 'utf8');
export const POCZATEK_BLOKU = '/* P-DZIENNIK-ZDARZEN: poczatek bloku */';
export const KONIEC_BLOKU = '/* P-DZIENNIK-ZDARZEN: koniec bloku */';
export const ZNACZNIK_EMISJI = '/* P-DZIENNIK-ZDARZEN: emisja */';
const EKSPORT = '_eventLog:Bev_EKSPORT';
const ile = (tekst, fragment) => tekst.split(fragment).length - 1;
const drzewo = (zrodlo) => parse(zrodlo, { ecmaVersion: 'latest', sourceType: 'script' });

export function granicaBloku(zrodlo) {
  if (ile(zrodlo, POCZATEK_BLOKU) !== 1 || ile(zrodlo, KONIEC_BLOKU) !== 1) throw new Error('znaczniki bloku P-DZIENNIK-ZDARZEN: nie dokładnie raz');
  const a = zrodlo.indexOf(POCZATEK_BLOKU);
  const z = zrodlo.indexOf(KONIEC_BLOKU) + KONIEC_BLOKU.length;
  if (z < a) throw new Error('znacznik końca bloku przed znacznikiem początku');
  return { a, z };
}

function wezly(ast) {
  const lista = [];
  const idz = (n) => {
    if (!n || typeof n.type !== 'string') return;
    lista.push(n);
    for (const k of Object.keys(n)) {
      const x = n[k];
      if (Array.isArray(x)) x.forEach(idz);
      else if (x && typeof x.type === 'string') idz(x);
    }
  };
  idz(ast);
  return lista;
}

export function wywolaniaPozaBlokiem(zrodlo) {
  const { a, z } = granicaBloku(zrodlo);
  const wywolania = wezly(drzewo(zrodlo))
    .filter((n) => n.type === 'CallExpression' && n.callee.type === 'Identifier' && /^B(?:em|ob)_/.test(n.callee.name))
    .filter((n) => n.end <= a || n.start >= z)
    .map((n) => ({ nazwa: n.callee.name, start: n.start, end: n.end }))
    .sort((x, y) => x.start - y.start);
  const zewnetrzne = [];
  for (const w of wywolania) if (!zewnetrzne.some((x) => x.start <= w.start && w.end <= x.end)) zewnetrzne.push(w);
  return zewnetrzne;
}

// Tekst poza blokiem (blok wycięty) — do samokontroli.
function pozaBlokiem(zrodlo) {
  const { a, z } = granicaBloku(zrodlo);
  return zrodlo.slice(0, a) + zrodlo.slice(z);
}

export function bezWstawek(zrodlo = ZRODLO_SEJFU) {
  let wynik = zrodlo;
  // xa używa trybu uchwyconego przy oznaczeniu także do sprzątania niezwiązanego z kolejką.
  const trybUsuwania = zrodlo.includes('ephemeral=Bru_z.jednorazowy') ? '({jednorazowy:!!yt})' : 'false';
  for (const w of wywolaniaPozaBlokiem(zrodlo).reverse()) {
    wynik = wynik.slice(0, w.start) + (w.nazwa === 'Bob_oznacz' ? trybUsuwania : 'void 0') + wynik.slice(w.end);
  }
  drzewo(wynik);
  const poza = pozaBlokiem(wynik);
  const zostalo = poza.match(/(?<![A-Za-z0-9_$])B(?:em|ob)_[A-Za-z0-9_$]*/g);
  if (zostalo) throw new Error(`sejf bez wstawek: poza blokiem zostało ${zostalo.join(', ')}`);
  const bev = poza.match(/(?<![A-Za-z0-9_$])Bev_[A-Za-z0-9_$]*/g) || [];
  const maNowyTransport = poza.includes('async function LegacyEventSlot(');
  const przypisania = poza.includes('async function PatientTransferMatchesLocal(');
  const sygnowanie = przypisania ? "const plain=await PatientTransferSign(Object.assign({},payload,{eventBinding:Bev_transport(slot,eid)}),'delta');"
    : 'const ciphertext = await V(Object.assign({}, payload, {eventBinding:Bev_transport(slot,eid)}));';
  const przyjecie = 'return Bev_zastosuj(env,{slotId:source.slotId,epoch:0,eid:expected.eid},null,source);';
  const maPrzejscie = poza.includes('function SyncEpochSourceIntake(');
  const publiczneProjekcje = ['const local=Bev_karta(row,await PatientRecordOpenHeader(row,card.patientId),[]);',
    'PatientTransferEqual(Bev_wersja(row,plain),version)'];
  if (ile(poza, EKSPORT) !== 1 || ile(poza, sygnowanie) !== Number(maNowyTransport) ||
      ile(poza, przyjecie) !== Number(maPrzejscie) || publiczneProjekcje.some(fragment => ile(poza,fragment) !== Number(przypisania)) ||
      bev.length !== 1 + Number(maNowyTransport) + Number(maPrzejscie) + Number(przypisania)*publiczneProjekcje.length) {
    throw new Error('sejf bez wstawek: nieoczekiwane odwołanie Bev_ poza blokiem dziennika');
  }
  return wynik;
}

// Deklaracje funkcji najwyższego poziomu części emisji o danej nazwie (dokładnie jedna albo brak).
function deklaracja(ast, nazwa) {
  const d = wezly(ast).filter((n) => n.type === 'FunctionDeclaration' && n.id && n.id.name === nazwa);
  if (d.length > 1) throw new Error(`kopia z licznikiem: ${nazwa} zadeklarowana ${d.length} razy`);
  return d[0] || null;
}
const OPAKOWANE = ['Bem_hak', 'Bem_zHaka', 'Bem_zmiana', 'Bem_krokStart', 'Bem_krokKoniec'];
// Opakowane, gdy są w źródle (od E2-PR3a4).
const OPAKOWANE_PRZEGLADU = ['Bem_przeglad', 'Bem_zChmury', 'Bem_przegrane', 'Bem_przegrany', 'Bem_ratunek'];
// Instrukcja ciała funkcji z odczytem bramki: `if (!Bob_bramka()) …`.
function odczytBramki(f) {
  const l = f.body.body.filter((n) => n.type === 'IfStatement' && n.test.type === 'UnaryExpression' && n.test.operator === '!'
    && n.test.argument.type === 'CallExpression' && n.test.argument.callee.type === 'Identifier' && n.test.argument.callee.name === 'Bob_bramka');
  if (l.length !== 1) throw new Error(`kopia z licznikiem: odczyt bramki w ${f.id.name} nie dokładnie raz (${l.length})`);
  return l[0];
}

export function zLicznikiem(zrodlo = ZRODLO_SEJFU, { opakuj = false } = {}) {
  const ast = drzewo(zrodlo);
  const zmiana = deklaracja(ast, 'Bem_zmiana');
  if (!zmiana) return { zrodlo, jest: false };
  // Zmiany od końca tekstu: [pozycja, usunięte znaki, wstawka].
  const zmiany = [[zmiana.body.start + 1, 0, ' __testEmisji.zmiana(kind, klucze, s);']];
  const przeglad = deklaracja(ast, 'Bem_przeglad');
  if (przeglad) zmiany.push([przeglad.body.start + 1, 0, ` __testEmisji.przeglad(${przeglad.params[0] ? przeglad.params[0].name : 'undefined'});`]);
  const zChmury = deklaracja(ast, 'Bem_zChmury');
  if (zChmury) zmiany.push([odczytBramki(zChmury).start, 0, '__testEmisji.scalenie(); ']);
  const przegrany = deklaracja(ast, 'Bem_przegrany');
  if (przegrany) zmiany.push([odczytBramki(przegrany).start, 0, `__testEmisji.przegrany(${przegrany.params.slice(0, 2).map((x) => x.name).join(', ')}); `]);
  const ratunek = deklaracja(ast, 'Bem_ratunek');
  if (ratunek) zmiany.push([odczytBramki(ratunek).start, 0, `__testEmisji.ratunek(${ratunek.params[0].name}); `]);
  const zastosowanie = deklaracja(ast, 'Bem_zastosujEcho');
  if (zastosowanie) zmiany.push([odczytBramki(zastosowanie).start, 0, '__testEmisji.zastosowanie(); ']);
  if (opakuj) {
    for (const nazwa of [...OPAKOWANE, ...OPAKOWANE_PRZEGLADU.filter((n) => deklaracja(ast, n))]) {
      const f = deklaracja(ast, nazwa);
      if (!f) throw new Error(`kopia z licznikiem: brak ${nazwa}`);
      if (f.async || f.generator) throw new Error(`kopia z licznikiem: ${nazwa} nie jest zwykłą funkcją`);
      zmiany.push([f.id.start, f.id.end - f.id.start, `${nazwa}__wlasciwa`]);
      zmiany.push([f.end, 0, `\nfunction ${nazwa}() { __testEmisji.wejscie('${nazwa}'); try { return ${nazwa}__wlasciwa.apply(this, arguments); } finally { __testEmisji.wyjscie('${nazwa}'); } }`]);
    }
  }
  let wynik = zrodlo;
  for (const [i, n, tekst] of zmiany.sort((x, y) => y[0] - x[0])) wynik = wynik.slice(0, i) + tekst + wynik.slice(i + n);
  drzewo(wynik);
  return { zrodlo: wynik, jest: true };
}

const KOTWICA_TRYBU = 'if (!T() || !Bob_trybPrywatny() || !Bob_idb()) return;';
const KOTWICA_LANCUCHA = 'function Bem_doLancucha(z) {';
const KOTWICA_ECHA = 'if (Bem_kolejka()) return Bev_zastosuj(env);';
export function zRejestremLancucha(zrodlo = ZRODLO_SEJFU) {
  if (ile(zrodlo, ZNACZNIK_EMISJI) !== 1) throw new Error('kopia z rejestrem łańcucha: znacznik części emisji nie dokładnie raz');
  for (const k of [KOTWICA_TRYBU, KOTWICA_LANCUCHA]) {
    if (ile(zrodlo, k) !== 1) throw new Error(`kopia z rejestrem łańcucha: kotwica nie dokładnie raz: ${k}`);
  }
  const { z } = granicaBloku(zrodlo);
  const emisja = zrodlo.indexOf(ZNACZNIK_EMISJI);
  const zmiana = deklaracja(drzewo(zrodlo), 'Bem_zmiana');
  const iTrybu = zrodlo.indexOf(KOTWICA_TRYBU), iLancucha = zrodlo.indexOf(KOTWICA_LANCUCHA);
  if (!zmiana || iTrybu < zmiana.body.start || iTrybu > zmiana.body.end) throw new Error('kopia z rejestrem łańcucha: warunek trybu poza ciałem Bem_zmiana');
  if (iLancucha < emisja || iLancucha > z) throw new Error('kopia z rejestrem łańcucha: Bem_doLancucha poza częścią emisji');
  const kotwicaEcha = zrodlo.includes('if (Bem_kolejka()) return Bev_zastosuj(env, expected);') ? 'if (Bem_kolejka()) return Bev_zastosuj(env, expected);' : KOTWICA_ECHA;
  const nEcha = ile(zrodlo, kotwicaEcha);
  if (nEcha > 1) throw new Error(`kopia z rejestrem łańcucha: kotwica więcej niż raz: ${KOTWICA_ECHA}`);
  if (nEcha === 1) {
    const iEcha = zrodlo.indexOf(kotwicaEcha);
    const f = deklaracja(drzewo(zrodlo), 'Bem_zastosujEcho');
    if (!f || iEcha < f.body.start || iEcha > f.body.end) throw new Error('kopia z rejestrem łańcucha: warunek kolejki poza ciałem Bem_zastosujEcho');
  }
  let wynik = zrodlo.replace(KOTWICA_TRYBU, 'if (!T()) return;')
    .replace(KOTWICA_LANCUCHA, `${KOTWICA_LANCUCHA} __testEmisji.lancuch(z); return;`);
  if (nEcha === 1) wynik = wynik.replace(kotwicaEcha, kotwicaEcha.replace('Bem_kolejka()', '!T()'));
  drzewo(wynik);
  return wynik;
}

const ODSYLANIE = 'applyEncryptedEvent: Bem_zastosuj,';
const BEZ_ODSYLANIA = 'applyEncryptedEvent: Bev_zastosuj,';
const LITERAL_EKSPORTU = 'const Bev_EKSPORT = Object.freeze({';
export function bezOdsylania(zrodlo = ZRODLO_SEJFU) {
  const n = ile(zrodlo, ODSYLANIE);
  if (n === 0) {
    if (ile(zrodlo, BEZ_ODSYLANIA) !== 1) throw new Error('sejf bez odsyłania: brak applyEncryptedEvent w literale Bev_EKSPORT');
    return { zrodlo, jest: false };
  }
  if (n !== 1 || ile(zrodlo, BEZ_ODSYLANIA) !== 0) throw new Error('sejf bez odsyłania: kotwica applyEncryptedEvent nie dokładnie raz');
  if (ile(zrodlo, LITERAL_EKSPORTU) !== 1) throw new Error('sejf bez odsyłania: literał Bev_EKSPORT nie dokładnie raz');
  const lit = zrodlo.indexOf(LITERAL_EKSPORTU);
  const koniec = zrodlo.indexOf('});', lit);
  const i = zrodlo.indexOf(ODSYLANIE);
  if (i < lit || i > koniec) throw new Error('sejf bez odsyłania: kotwica poza literałem Bev_EKSPORT');
  const wynik = zrodlo.replace(ODSYLANIE, BEZ_ODSYLANIA);
  drzewo(wynik);
  return { zrodlo: wynik, jest: true };
}

export function zaladujZrodlo(win, zrodlo, test = null) {
  // Starszy sejf 276 ma własny, historyczny zestaw zależności.
  if (zrodlo.includes('v.VildaSyncEpoch')) loadBrowserScript('vilda_sync_epoch.js', win);
  if (zrodlo.includes('v.VildaPatientRecordCrypto')) {
    loadBrowserScript('vilda_patient_record_crypto.js', win);
    loadBrowserScript('vilda_patient_record_history.js', win);
  }
  // Kopia bez licznika nie odwołuje się do __testEmisji; kopia z licznikiem bez obiektu testu — wyjątek przy emisji.
  new Function('window', 'globalThis', '__testEmisji', zrodlo)(win, win, test);
  return win;
}

export function licznikEmisji({ zrodlo = ZRODLO_SEJFU, opakuj = false, przy = null } = {}) {
  const kopia = zLicznikiem(zrodlo, { opakuj });
  const emisje = [];
  const przeglady = [];
  const scalenia = [];
  const przegrane = [];
  const ratunki = [];
  const zastosowania = [];
  let glebokosc = 0;
  const test = {
    zmiana(kind, klucze, s) { emisje.push({ kind, klucze, sesja: !!(s && typeof s === 'object') }); },
    przeglad(sieroty) { przeglady.push({ sieroty: sieroty === true }); },
    scalenie() { scalenia.push({}); },
    przegrany(p, d) { przegrane.push({ p, d }); },
    ratunek(id) { ratunki.push({ id }); },
    zastosowanie() { zastosowania.push({}); },
    wejscie(nazwa) { glebokosc += 1; if (przy) przy(nazwa, 'wejscie'); },
    wyjscie(nazwa) { glebokosc -= 1; if (przy) przy(nazwa, 'wyjscie'); },
  };
  return {
    emisje,
    przeglady,
    scalenia,
    przegrane,
    ratunki,
    zastosowania,
    odczyty: () => emisje.length + przeglady.length + scalenia.length + przegrane.length + ratunki.length + zastosowania.length,
    jest: kopia.jest,
    wEmisji: () => glebokosc > 0,
    zaladuj: (win) => zaladujZrodlo(win, kopia.zrodlo, test),
  };
}
