import { profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { zrodlo } from '../support/silnik-bmi.mjs';

// P-NOTATKI rata 1 (audyt „Dodaj notatkę do wizyty", 2026-09-18) — integralność notatek PACJENTA
// na PRAWDZIWYM sejfie (vilda_vault.js + vilda_crypto.js w adapterze pamięciowym). Każdy test
// odtwarza scenariusz z audytu, zmierzony czerwony przed poprawką:
//  G2  usunięcie pacjenta zostawiało notatki w sejfie i w chmurze (okno obiecuje ich usunięcie),
//  G3  re-import karty .wiw po usunięciu nie kasował nagrobka pacjenta — pacjent znikał po pull,
//  D2  sejf przyjmował notatkę do usuniętego pacjenta (niewidoczna wszędzie, wracała przy imporcie),
//  G6  wskrzeszenie notatki (P5 „Zostaw notatkę") zerowało rev — nowsza treść przegrywała,
//  G12 nieodszyfrowalna notatka wychodziła z urządzenia jako „(błąd odczytu)" i nadpisywała treść,
//  G5  scalenie duplikatów + równoległa edycja wracały notatkę pod usunięte źródło.
//  G6b–G6g (E2-PR3c3, decyzja 5 z 2026-11-10) „Zostaw notatkę” na dwóch urządzeniach: numer nagrobka notatki bez
//      notatek ładunku — późniejszy tekst wskrzeszenia przegrywał, skasowana treść wracała; każde urządzenie zostawało
//      z własną chwilą utworzenia notatki.
// Dane wyłącznie FIKCYJNE.

function makeStorage() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; }, key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

let licznik = 0;
async function dev(label) {
  const win = {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: makeStorage(), sessionStorage: makeStorage(),
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  loadBrowserScript('vilda_crypto.js', win); loadBrowserScript('vilda_vault.js', win);
  const vault = win.VildaVault;
  const adapter = vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  licznik += 1;
  await profilTegoSamegoKonta(win, `Notatki#Rata1!${label}${licznik}`, { label, iterations: 10000 });
  return { vault, adapter, uid: vault.getCurrentUser().userId };
}

const sync = async (cel, zrodlo) => cel.vault.mergeSyncPayload(await zrodlo.vault.exportSyncPayload());
const PACJENT = { name: 'Testowy Fikcyjny-Notatka', user: { sex: 'M', age: 8, ageMonths: 2, height: 126, weight: 26 } };
const idPacjenta = (p) => p.patientId || p.id;

describe('G2 — usunięcie pacjenta zabiera jego notatki (decyzja właściciela: tak, jak obiecuje okno)', () => {
  it('notatki znikają lokalnie, mają nagrobki i znikają na drugim urządzeniu po synchronizacji', async () => {
    const A = await dev('A'), B = await dev('B');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    await A.vault.savePatientNote({ patientId: pid, title: 'Kontrola wzrostu', body: 'zalecenia' });
    await sync(B, A);
    expect((await B.vault.listAllPatientNotes()).length, 'kontrola: notatka dotarła na B').toBe(1);

    await A.vault.removePatient(pid);
    expect(await A.vault.listAllPatientNotes(), 'lokalnie notatek już nie ma').toEqual([]);
    expect((await A.vault.exportSyncPayload()).patientNotes, 'nie jadą też w ładunku synchronizacji').toEqual([]);

    await sync(B, A);
    expect(await B.vault.listAllPatientNotes(), 'kasowanie doszło na drugie urządzenie').toEqual([]);
  });

  it('notatki modułów (pseudopacjent Terminarza) zostają nietknięte', async () => {
    const A = await dev('A');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    await A.vault.savePatientNote({ patientId: pid, title: 'Kontrola' });
    await A.vault.savePatientNote({ patientId: A.vault.ACTIVITY_PATIENT_ID, title: 'Dyżur nocny', category: 'duty', dueDateISO: '2026-09-20' });
    await A.vault.removePatient(pid);
    const zostaly = await A.vault.listAllPatientNotes();
    expect(zostaly.map((n) => n.title)).toEqual(['Dyżur nocny']);
  });
});

describe('G3 — re-import karty pacjenta po usunięciu', () => {
  it('pacjent zostaje po imporcie także po pierwszej synchronizacji (nagrobek skasowany)', async () => {
    const A = await dev('A'), pusty = await dev('P');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    await A.vault.savePatientNote({ patientId: pid, title: 'Kontrola wzrostu' });
    const koperta = await A.vault.exportPatientEnvelope(pid);

    await A.vault.removePatient(pid);
    expect(await A.vault.listPatients()).toEqual([]);

    const imp = await A.vault.importPatientFromEnvelope(koperta);
    expect(imp.isNew).toBe(true);
    expect((await A.vault.listPatients()).length, 'pacjent wrócił po imporcie').toBe(1);

    expect((await A.vault.listAllPatientNotes()).map((n) => n.title), 'notatki wróciły razem z kartą').toEqual(['Kontrola wzrostu']);

    await sync(A, pusty); // pierwsze pobranie: lokalne nagrobki nie mogą skasować tego, co właśnie przywrócono
    expect((await A.vault.listPatients()).length, 'i zostaje po synchronizacji').toBe(1);
    expect((await A.vault.listAllPatientNotes()).length, 'notatki też zostają').toBe(1);
  });
});

describe('D2 — notatka nie trafia do usuniętego pacjenta', () => {
  it('zapis odmawia z czytelnym komunikatem, a pseudopacjenci modułów działają dalej', async () => {
    const A = await dev('A');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    await A.vault.removePatient(pid);
    await expect(A.vault.savePatientNote({ patientId: pid, title: 'Kontrola' })).rejects.toThrow(/usuni/i);
    await expect(A.vault.savePatientNote({ patientId: A.vault.ACTIVITY_PATIENT_ID, title: 'Urlop', category: 'absence', dueDateISO: '2026-09-21' })).resolves.toBeTruthy();
  });
});

describe('G6 — wskrzeszenie notatki nie cofa numeru wersji', () => {
  it('po „Zostaw notatkę" nowsza treść wygrywa ze starszą wersją z drugiego urządzenia', async () => {
    const A = await dev('A'), B = await dev('B');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    const n = await A.vault.savePatientNote({ patientId: pid, title: 'Notatka', body: 'wersja 1' });
    await A.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'wersja 2' });
    await sync(B, A);
    expect((await B.vault.listAllPatientNotes())[0].body, 'kontrola: B ma wersję 2').toBe('wersja 2');

    await A.vault.removePatientNote(n.id);
    const wskrzeszona = await A.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'wersja 3 po wskrzeszeniu' });
    expect(wskrzeszona.isNew, 'to jest ścieżka P5 — sejf zgłasza wskrzeszenie').toBe(true);

    await sync(B, A);
    expect((await B.vault.listAllPatientNotes())[0].body, 'dopisek z urządzenia wskrzeszającego nie ginie').toBe('wersja 3 po wskrzeszeniu');
  });
});

describe('G6b–G6g — „Zostaw notatkę” na dwóch urządzeniach (E2-PR3c3, decyzja 5 z 2026-11-10)', () => {
  /* Numer nagrobka notatki w scalaniu (Le) brał najwyższy znany rev z nagrobków i notatek tutejszych, ale nie z notatek
     ładunku: B usuwa notatkę, której poprawki (rev 3) zrobiono na A, nagrobek B dostawał rev 1, a „Zostaw notatkę” na B
     dawało rev 2 — niższy niż wersja A. Skutek (także dziś, przy pełnych kopiach i deltach): późniejszy tekst
     wskrzeszenia przegrywał z wcześniejszym (G6b), a stara, skasowana treść wracała z urządzenia, które o usunięciu nie
     wiedziało (G6c, G6d). Chwila utworzenia notatki: każde „Zostaw notatkę” zakłada notatkę z chwilą „teraz”, więc po
     dwóch wskrzeszeniach każde urządzenie zostawało z własną chwilą (G6e, trzy przypadki). [CZERWONE na bazie 79483d97]:
     G6b–G6e i strażnik G6g; G6f — kontrola (zielona na bazie). Dane wyłącznie fikcyjne. */
  const chwila = (ms = 6) => new Promise((r) => { setTimeout(r, ms); });
  const tresc = async (d) => (await d.vault.listAllPatientNotes()).map((n) => n.body);
  const rekord = async (d, id) => (await d.adapter.listPatientNotesForUser(d.uid)).find((n) => n.id === id) || null;
  const nagrobek = async (d, id) => (await d.adapter.listPatientNoteTombstonesForUser(d.uid)).find((n) => n.id === id) || null;
  // A: pacjent i notatka n poprawiona dwa razy (rev 3, „A3”); B zna tylko pierwszą wersję (rev 1); B usuwa n.
  async function przygotuj(trzy = false) {
    const A = await dev('A'), B = await dev('B'), C = trzy ? await dev('C') : null;
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    const n = await A.vault.savePatientNote({ patientId: pid, title: 'Notatka', body: 'A1' });
    await sync(B, A);
    await chwila();
    await A.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'A2' });
    await chwila();
    await A.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'A3' });
    if (C) await sync(C, A);
    expect((await rekord(A, n.id)).rev, 'kontrola: A ma rev 3').toBe(3);
    await chwila();
    await B.vault.removePatientNote(n.id);
    return { A, B, C, pid, id: n.id };
  }
  const zostaw = (d, u, body) => d.vault.savePatientNote({ id: u.id, patientId: u.pid, title: 'Notatka', body });

  it('G6b [CZERWONY na bazie] pełne kopie do zgody, potem „Zostaw notatkę” na A (wcześniej) i na B (później): na obu tekst B, rev 4; nagrobek po usunięciu rev 3 na obu', async () => {
    const u = await przygotuj();
    await sync(u.B, u.A);
    await sync(u.A, u.B);
    expect((await nagrobek(u.B, u.id)).rev, 'B: nagrobek niesie rev wersji A').toBe(3);
    expect((await nagrobek(u.A, u.id)).rev).toBe(3);
    await chwila();
    await zostaw(u.A, u, 'wskrzeszona na A (wcześniej)');
    await chwila();
    await zostaw(u.B, u, 'wskrzeszona na B (później)');
    await sync(u.A, u.B); await sync(u.B, u.A);
    for (const d of [u.A, u.B]) {
      expect(await tresc(d)).toEqual(['wskrzeszona na B (później)']);
      expect((await rekord(d, u.id)).rev).toBe(4);
    }
  });

  it('G6c [CZERWONY na bazie] B usuwa, pobiera kopię A (A3) i wskrzesza, zanim A pozna usunięcie: na obu tekst wskrzeszenia, skasowana treść nie wraca', async () => {
    const u = await przygotuj();
    await sync(u.B, u.A);
    expect(await tresc(u.B), 'nagrobek B wygrywa z wcześniejszą wersją A3').toEqual([]);
    await chwila();
    await zostaw(u.B, u, 'wskrzeszona na B');
    expect((await rekord(u.B, u.id)).rev).toBe(4);
    await sync(u.A, u.B); await sync(u.B, u.A);
    for (const d of [u.A, u.B]) expect(await tresc(d)).toEqual(['wskrzeszona na B']);
  });

  it('G6d [CZERWONY na bazie] trzy urządzenia: C ma A3 i jest poza siecią, B usuwa i wskrzesza; C wraca — wszędzie tekst wskrzeszenia', async () => {
    const u = await przygotuj(true);
    await sync(u.B, u.A);
    await chwila();
    await zostaw(u.B, u, 'wskrzeszona na B');
    await sync(u.A, u.B);
    await sync(u.C, u.A); await sync(u.A, u.C); await sync(u.B, u.A); await sync(u.C, u.B);
    for (const d of [u.A, u.B, u.C]) expect(await tresc(d)).toEqual(['wskrzeszona na B']);
  });

  it.each([['A, potem B'], ['B, potem A']])('G6e [CZERWONY na bazie] dwa równoległe „Zostaw notatkę” (wymiana: %s): ta sama, najwcześniejsza chwila utworzenia na obu', async (kolejnosc) => {
    const u = await przygotuj();
    await sync(u.B, u.A); await sync(u.A, u.B);
    await chwila();
    await zostaw(u.A, u, 'wskrzeszona na A (wcześniej)');
    await chwila();
    await zostaw(u.B, u, 'wskrzeszona na B (później)');
    const a = (await rekord(u.A, u.id)).createdAtISO, c = (await rekord(u.B, u.id)).createdAtISO;
    expect(a < c, 'kontrola: wskrzeszenie na A wcześniejsze').toBe(true);
    if (kolejnosc.startsWith('A')) { await sync(u.B, u.A); await sync(u.A, u.B); } else { await sync(u.A, u.B); await sync(u.B, u.A); }
    for (const d of [u.A, u.B]) {
      expect((await rekord(d, u.id)).createdAtISO, `chwila utworzenia na ${d === u.A ? 'A' : 'B'}`).toBe(a);
      expect(await tresc(d)).toEqual(['wskrzeszona na B (później)']);
    }
  });

  it('G6e [CZERWONY na bazie] dwa „Zostaw notatkę”, potem poprawka na A (wygrywa wersja z wcześniejszą chwilą utworzenia z ładunku): ta sama, najwcześniejsza chwila utworzenia na obu', async () => {
    const u = await przygotuj();
    await sync(u.B, u.A); await sync(u.A, u.B);
    await chwila();
    await zostaw(u.A, u, 'wskrzeszona na A');
    await chwila();
    await zostaw(u.B, u, 'wskrzeszona na B');
    await chwila();
    await zostaw(u.A, u, 'poprawka A po wskrzeszeniu');
    const a = (await rekord(u.A, u.id)).createdAtISO;
    expect(a < (await rekord(u.B, u.id)).createdAtISO, 'kontrola: chwila utworzenia na A wcześniejsza').toBe(true);
    await sync(u.B, u.A); await sync(u.A, u.B);
    for (const d of [u.A, u.B]) {
      expect(await tresc(d)).toEqual(['poprawka A po wskrzeszeniu']);
      expect((await rekord(d, u.id)).createdAtISO).toBe(a);
    }
  });

  it('G6f [kontrola] zwykła poprawka bez usunięcia: chwila utworzenia i treść jak dotąd (późniejsza poprawka wygrywa, chwila utworzenia z pierwszego zapisu)', async () => {
    const A = await dev('A'), B = await dev('B');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    const n = await A.vault.savePatientNote({ patientId: pid, title: 'Notatka', body: 'pierwsza' });
    await sync(B, A);
    const pierwsza = (await rekord(A, n.id)).createdAtISO;
    await chwila();
    await B.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'poprawka B' });
    await sync(A, B); await sync(B, A);
    for (const d of [A, B]) {
      expect(await tresc(d)).toEqual(['poprawka B']);
      expect((await rekord(d, n.id)).createdAtISO).toBe(pierwsza);
    }
  });

  it('G6g strażnik źródła: rev nagrobka z notatek ładunku; chwila utworzenia najwcześniejsza w obu gałęziach, zapis samej chwili pod blokadą notatki na świeżym odczycie', () => {
    const src = zrodlo('vilda_vault.js');
    expect(src).toContain('X.forEach(function(S){S&&Qrv(S.id,S.rev)}),/* E2-PR3c3');
    expect(src).toContain('j.forEach(function(S){S&&Qrv(S.id,S.rev)});');
    expect(src).toContain('createdAtISO:Bnp_utworzona(M&&M.createdAtISO,g.createdAtISO)||g.updatedAtISO');
    // E2-PR3c4: przed zapisem chwili utworzenia — reguła karty notatki (zapis samej karty, Bnp_zmienKarte).
    // E3-PR0b2b (P-NOTATKA-POZNIEJSZA): gałąź „wygrywa tutejsza” w filtrze wstępnym woła Bnp_tutejszaWygrywa — pod
    // blokadą notatki, na świeżym odczycie, jednym zapisem: chwila utworzenia (najwcześniejsza), rev = najwyższy
    // i oznaczenie z ładunku, gdy jest ściśle późniejsze; przy zmianie widocznej — zdarzenie „merge” i licznik.
    // Dawna Bnp_wczesniejUtworzona może zostać jako część tej funkcji, więc sprawdzamy oba ciała razem.
    expect(src).toMatch(/Qdn\.add\(g\.id\)\}if\(await Bnp_tutejszaWygrywa\(P,g,Ej,e\)\)\{Qch\.push\(\{[^}]*action:"merge"\}\);Qdn\.has\(g\.id\)\|\|\(Nt\+\+,Qdn\.add\(g\.id\)\)\}continue\}/);
    expect(src, 'dawne wywołanie samej chwili utworzenia w filtrze wstępnym zastąpione').not.toContain('Qdn.add(g.id)}await Bnp_wczesniejUtworzona(P,g,Ej,e);continue}');
    const cialo = (nazwa) => { const a = src.indexOf(`async function ${nazwa}(`); return a < 0 ? '' : src.slice(a, src.indexOf('\n}\n', a)); };
    const fn = cialo('Bnp_tutejszaWygrywa');
    expect(fn, 'Bnp_tutejszaWygrywa').not.toBe('');
    expect(fn).toContain('await Ac(g.id,');
    expect(fn).toContain('getPatientNoteForUser(b, g.id)');
    const zapisy = fn + cialo('Bnp_tutejszaZapis') + cialo('Bnp_wczesniejUtworzona');
    expect(zapisy, 'chwila utworzenia najwcześniejsza').toMatch(/createdAtISO/);
    expect(zapisy).toContain('putPatientNoteForUser(');
    const odczyt = fn.indexOf('getPatientNoteForUser(b, g.id)');
    expect(fn.indexOf('Bses_pilnuj(opcje)'), 'sprawdzenie sesji przed świeżym odczytem').toBeLessThan(odczyt);
    expect(zapisy.lastIndexOf('Bses_pilnuj(opcje)'), 'sprawdzenie sesji przed zapisem').toBeLessThan(zapisy.lastIndexOf('putPatientNoteForUser('));
  });
});

describe('G12 — nieodszyfrowalna notatka zostaje na urządzeniu', () => {
  async function uszkodz(D, id) {
    const rekordy = await D.adapter.listPatientNotesForUser(D.uid);
    const r = rekordy.find((x) => x.id === id);
    await D.adapter.putPatientNoteForUser(D.uid, Object.assign({}, r, { bodyCipher: { iv: 'AAAAAAAAAAAAAAAA', data: 'AAAAAAAAAAAAAAAAAAAAAAAA' } }));
  }

  it('nie wychodzi deltą ani pełnym ładunkiem i nie nadpisuje czytelnej kopii na drugim urządzeniu', async () => {
    const A = await dev('A'), B = await dev('B');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    const n = await A.vault.savePatientNote({ patientId: pid, title: 'Notatka', body: 'dobra treść' });
    await sync(B, A);
    await A.vault.savePatientNote({ id: n.id, patientId: pid, title: 'Notatka', body: 'nowsza treść' });
    await uszkodz(A, n.id);

    expect(await A.vault.buildNoteDelta(n.id), 'delta nie powstaje dla uszkodzonej notatki').toBeNull();
    const ladunek = await A.vault.exportSyncPayload();
    expect(ladunek.patientNotes.map((x) => x.id), 'uszkodzona notatka nie jedzie w pełnym ładunku').not.toContain(n.id);

    await B.vault.mergeSyncPayload(ladunek);
    expect((await B.vault.listAllPatientNotes())[0].body, 'B zachowuje swoją czytelną kopię').toBe('dobra treść');
  });

  it('kontrola pozytywna: czytelna notatka nadal jedzie i deltą, i ładunkiem', async () => {
    const A = await dev('A');
    const pid = idPacjenta(await A.vault.savePatient(PACJENT));
    const n = await A.vault.savePatientNote({ patientId: pid, title: 'Notatka', body: 'treść' });
    expect(await A.vault.buildNoteDelta(n.id)).toBeTruthy();
    expect((await A.vault.exportSyncPayload()).patientNotes.map((x) => x.id)).toContain(n.id);
  });
});

describe('G5 — scalenie duplikatów kontra równoległa edycja notatki', () => {
  it('notatka zostaje pod rekordem docelowym, a nie wraca pod usunięte źródło', async () => {
    const A = await dev('A'), B = await dev('B');
    const zrodlo = idPacjenta(await A.vault.savePatient({ name: 'Testowa Fikcyjna-Duplikat', user: { sex: 'F', age: 9, ageMonths: 0, height: 132, weight: 29 } }, { dedup: false }));
    const cel = idPacjenta(await A.vault.savePatient({ name: 'Testowa Fikcyjna-Duplikat', user: { sex: 'F', dobISO: '2017-03-04', age: 9, ageMonths: 6, height: 134, weight: 30 } }, { dedup: false, forceNew: true }));
    const n = await A.vault.savePatientNote({ patientId: zrodlo, title: 'Kontrola za 6 mies.', dueDateISO: '2027-03-01' });
    await sync(B, A);

    await A.vault.mergePatients(zrodlo, cel);
    expect((await A.vault.listAllPatientNotes())[0].patientId, 'kontrola: scalenie przepięło notatkę').toBe(cel);

    // B (offline, bez wiedzy o scaleniu) przesuwa termin w tej samej notatce.
    // Odstęp 5 ms: obie strony kończą na tym samym `rev`, więc rozstrzyga `updatedAtISO`,
    // a znacznik ma rozdzielczość milisekundy — bez odstępu wynik zależałby od obciążenia maszyny.
    await new Promise((r) => { setTimeout(r, 5); });
    await B.vault.savePatientNote({ id: n.id, patientId: zrodlo, title: 'Kontrola za 6 mies.', dueDateISO: '2027-04-01' });
    await sync(A, B);

    const poScaleniu = (await A.vault.listAllPatientNotes())[0];
    expect(String(poScaleniu.dueDateISO), 'treść/termin z ostatniego zapisu').toContain('2027-04-01');
    expect(poScaleniu.patientId, 'przynależność od celu scalenia').toBe(cel);
    expect((await A.vault.listPatientNotesForPatient(cel)).length, 'widać ją w karcie celu').toBe(1);
  });
});

describe('strażnik źródeł — interfejs (G7, G4, G27)', () => {
  it('edytor notatki znika przy zablokowaniu sejfu (nakładka nie przeżywa blokady)', () => {
    const s = zrodlo('vilda_auth_ui.js');
    expect(s).toContain('i.__vildaNoteEditorLockBound=!0,a.onLock(function(){');
    expect(s).toContain('querySelectorAll(".vilda-patient-note-editor-overlay")');
  });

  it('bramka przycisku gasi się po usunięciu wczytanego pacjenta', () => {
    const s = zrodlo('custom-fixes.js');
    expect(s).toContain('typeof n.onPatientDeleted=="function"&&n.onPatientDeleted(function(Qe)');
    expect(s).toContain('Qc===Qp&&I()');
  });

  it('skok GH publikuje zaakceptowany rekord przez kanoniczny nasłuch i weryfikuje oba konteksty', () => {
    const { parse } = createRequire(import.meta.url)('espree');
    const source = zrodlo('vilda_skok_docpro.js'), custom = zrodlo('custom-fixes.js');
    const nodes = (root, predicate) => {
      const found = [];
      function visit(node, ancestors = []) {
        if (!node || typeof node !== 'object') return;
        if (predicate(node, ancestors)) found.push(node);
        ancestors.push(node);
        for (const [key, value] of Object.entries(node)) {
          if (['range', 'loc', 'tokens', 'comments'].includes(key)) continue;
          if (Array.isArray(value)) value.forEach(child => visit(child, ancestors));
          else if (value && typeof value === 'object') visit(value, ancestors);
        }
        ancestors.pop();
      }
      visit(root);
      return found;
    };
    const ast = parse(source, { ecmaVersion: 'latest', range: true });
    const slice = (text, node) => text.slice(...node.range);
    const member = (node, object, property) => node?.type === 'MemberExpression'
      && !node.computed && node.object?.name === object && node.property?.name === property;
    const call = (node, name, args) => node?.type === 'CallExpression' && node.callee?.name === name
      && node.arguments.length === args.length && node.arguments.every((arg, index) =>
        typeof args[index] === 'boolean' ? arg.value === args[index] : arg.name === args[index]);
    const receiver = nodes(ast, node => node.type === 'FunctionDeclaration' && node.id?.name === '_consumeGhJump');
    expect(receiver).toHaveLength(1);
    const publishers = nodes(receiver[0], node => node.type === 'VariableDeclarator'
      && node.id?.name === 'publish' && node.init?.type === 'FunctionExpression');
    expect(publishers).toHaveLength(1);
    const publish = publishers[0].init;
    const dispatches = nodes(publish, node => node.type === 'CallExpression'
      && member(node.callee, 'document', 'dispatchEvent'));
    expect(dispatches).toHaveLength(1);
    const event = dispatches[0].arguments[0];
    expect(event.type).toBe('NewExpression');
    expect(member(event.callee, 'window', 'CustomEvent')).toBe(true);
    expect(event.arguments[0].value).toBe('vilda:patient-loaded');
    const detail = event.arguments[1].properties.find(property => property.key?.name === 'detail').value;
    const spread = detail.properties.findIndex(property => property.type === 'SpreadElement'
      && property.argument?.name === 'operationDetail');
    const acceptedId = detail.properties.findIndex(property => property.key?.name === 'patientId');
    expect(spread).toBeGreaterThanOrEqual(0);
    expect(acceptedId).toBe(detail.properties.length - 1);
    expect(acceptedId).toBeGreaterThan(spread);
    expect(detail.properties[acceptedId].value).toMatchObject({ type: 'Identifier', name: 'recordPatientId' });
    const recordIds = nodes(receiver[0], node => node.type === 'VariableDeclarator'
      && node.id?.name === 'recordPatientId');
    expect(recordIds).toHaveLength(1);
    expect(recordIds[0].init).toMatchObject({ type: 'LogicalExpression', operator: '&&',
      left: { type: 'Identifier', name: 'record' } });
    expect(member(recordIds[0].init.right, 'record', 'patientId')).toBe(true);
    const before = publish.body.body[0], after = publish.body.body.at(-1);
    for (const guard of [before, after]) {
      expect(guard.type).toBe('IfStatement');
      // Czytelny odbiornik: `if (…) { throw … }` — blok z jedną instrukcją jest tym samym co samo `throw`.
      const consequent = guard.consequent.type === 'BlockStatement' && guard.consequent.body.length === 1
        ? guard.consequent.body[0] : guard.consequent;
      expect(consequent.type).toBe('ThrowStatement');
      expect(nodes(guard.test, node => call(node, 'ghJumpCurrent', ['claim', true]))).toHaveLength(1);
      expect(nodes(guard.test, node => call(node, 'ghJumpPublisherCurrent', ['publisher']))).toHaveLength(1);
    }
    expect(before.range[1]).toBeLessThan(dispatches[0].range[0]);
    expect(after.range[0]).toBeGreaterThan(dispatches[0].range[1]);
    const postchecks = nodes(after.test, node => node.type === 'BinaryExpression'
      && node.operator === '!==' && node.right?.name === 'recordPatientId');
    expect(postchecks.some(node => member(node.left, 'window', '_vildaCurrentPatientId'))).toBe(true);
    const storedId = node => node?.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
      && member(node.callee.object, 'window', 'sessionStorage')
      && node.callee.property?.name === 'getItem' && node.arguments[0]?.value === 'vildaCurrentPatientId';
    expect(postchecks.some(node => storedId(node.left))).toBe(true);
    expect(nodes(receiver[0], node => node.type === 'AssignmentExpression'
      && member(node.left, 'window', '_vildaCurrentPatientId'))).toHaveLength(0);
    expect(nodes(receiver[0], node => node.type === 'CallExpression'
      && ['setItem', 'removeItem'].includes(node.callee?.property?.name)
      && member(node.callee.object, 'window', 'sessionStorage')
      && node.arguments[0]?.value === 'vildaCurrentPatientId')).toHaveLength(0);

    // Execute the production event expression and the actual canonical callback
    // inside custom-fixes S. The full production _consumeGhJump authority/cancellation paths
    // are exercised separately by gh-obesity-owned-import.test.mjs.
    const callbacks = nodes(parse(custom, { ecmaVersion: 'latest', range: true }), (node, ancestors) =>
      node.type === 'CallExpression' && member(node.callee, 'document', 'addEventListener')
      && node.arguments[0]?.value === 'vilda:patient-loaded'
      && ancestors.some(parent => parent.type === 'FunctionDeclaration' && parent.id?.name === 'S')
      && nodes(node.arguments[1], child => child.type === 'AssignmentExpression'
        && member(child.left, 'window', '_vildaCurrentPatientId')).length === 1);
    expect(callbacks).toHaveLength(1);
    const patient = 'fikcyjny-pacjent-kanoniczny/Ć', storage = makeStorage(), writes = [], refreshed = [];
    storage.setItem('vildaCurrentPatientId', 'fikcyjny-poprzedni-pacjent');
    const setItem = storage.setItem;
    storage.setItem = (key, value) => { writes.push([key, value]); setItem(key, value); };
    const window = { _vildaCurrentPatientId: 'fikcyjny-poprzedni-pacjent', sessionStorage: storage,
      CustomEvent: class extends Event { constructor(type, options) { super(type); this.detail = options.detail; } } };
    const document = new EventTarget();
    const refresh = () => refreshed.push([window._vildaCurrentPatientId, storage.getItem('vildaCurrentPatientId')]);
    const listener = new Function('window', 'a', 'return (' + slice(custom, callbacks[0].arguments[1]) + ');')(window, refresh);
    document.addEventListener('vilda:patient-loaded', listener);
    const obesity = nodes(ast, node => node.type === 'FunctionDeclaration' && node.id?.name === 'ghJumpObesity');
    const choice = nodes(ast, node => node.type === 'FunctionDeclaration' && node.id?.name === 'ghJumpAsksLoadChoice');
    expect(obesity).toHaveLength(1); expect(choice).toHaveLength(1);
    const build = new Function('window', 'snapshot', 'record', 'intent', 'operationDetail', 'recordPatientId',
      slice(source, obesity[0]) + '\n' + slice(source, choice[0]) + '\nreturn (' + slice(source, event) + ');');
    const published = build(window, { savedAtISO: '2026-11-03T10:00:00Z', payload: { name: 'Pacjent fikcyjny G27' } },
      { snapshotCount: 1 }, { patientId: patient, ghPointId: 'fikcyjny-punkt-GH' },
      { patientId: 'fikcyjny-obcy-identyfikator', acceptedLoadId: 'fikcyjny-zaakceptowany-odczyt' }, patient);
    expect(published.detail).toMatchObject({ patientId: patient, source: 'pick', skipLoadChoice: true,
      acceptedLoadId: 'fikcyjny-zaakceptowany-odczyt', snapshotCount: 1 });
    document.dispatchEvent(published);
    expect(window._vildaCurrentPatientId).toBe(patient);
    expect(storage.getItem('vildaCurrentPatientId')).toBe(patient);
    expect(writes).toEqual([['vildaCurrentPatientId', patient]]);
    expect(refreshed).toEqual([[patient, patient]]);
  });

  it('sejf: nagrobek notatki niesie rev w obu adapterach', () => {
    const s = zrodlo('vilda_vault.js');
    expect(s).toContain('typeof a.rev=="number"&&isFinite(a.rev)&&a.rev>0&&(c.rev=a.rev)');
    expect(s).toContain('typeof f.rev=="number"&&isFinite(f.rev)&&f.rev>0&&(E.rev=f.rev)');
  });
});
