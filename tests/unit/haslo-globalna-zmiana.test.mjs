import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';
import { naglowek, okno } from './sesja-zapisu-uprzaz.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// U2 z audytu sekcji „Ustawienia": zmiana hasła obowiązywała TYLKO na urządzeniu, które ją
// wykonało. `changePassword` przepakowuje klucz główny pod nowym hasłem i zapisuje wynik do
// lokalnego `userMeta`; `passwordSalt` i `encryptedMasterByPassword` nigdy nie wchodziły do
// `exportSyncPayload` ani nie były scalane. Na drugim urządzeniu dalej działało STARE hasło —
// przy zmianie motywowanej podejrzeniem wycieku to jest fałszywe poczucie zamknięcia sprawy.
//
// Teraz koperta hasła (sól + iteracje + zaszyfrowany klucz główny) jedzie w ładunku
// synchronizacji. Ładunek jest szyfrowany kluczem głównym, więc serwer nadal widzi wyłącznie
// szyfrogram, a urządzenie, które potrafi go odczytać, i tak ma już klucz główny.
//
// Rzeczy, których te testy pilnują szczególnie, bo błąd oznacza sejf nie do otwarcia:
//  - trójka jest niepodzielna (sól z jednej wersji + szyfrogram z innej = klucz nie do odzyskania);
//  - `kdfIterations` klucza ODZYSKIWANIA nie może zostać nadpisane iteracjami hasła;
//  - ścieżki odtworzenia konta (QR, kod zapasowy, passkey, plik .wiw) NIE rozsyłają swojej
//    koperty — inaczej narzuciłyby całemu kontu hasło tymczasowe z jednego urządzenia.

function makeStorage() {
  const m = Object.create(null);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

function loadDevice() {
  const win = {
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    setTimeout: setTimeout.bind(globalThis),
    clearTimeout: clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  };
  win.window = win; win.self = win; win.top = win;
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  const vault = win.VildaVault;
  const adapter = vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  vault.__adapter = adapter;
  vault.__win = win;
  return vault;
}

const ITER = 10000;
let licznik = 0;

// Dwa urządzenia tego samego konta: B odtwarza konto z ładunku A, jak przy pierwszym
// logowaniu na nowym sprzęcie.
async function paraUrzadzen(haslo) {
  licznik += 1;
  const A = loadDevice();
  await A.createUser(haslo, { label: `A${licznik}`, iterations: ITER });
  const B = loadDevice();
  // Real second device: the public full sync code restores the same DEK and SIS.
  // Independent createUser calls produce unrelated keys, even with the same recovery text.
  const restored = await B.importSyncCode(await A.exportSyncCode(haslo), haslo, { label: `B${licznik}` });
  expect((await B.getSyncMaterial()).slotId, 'oba urządzenia mają tę samą tożsamość synchronizacji').toBe((await A.getSyncMaterial()).slotId);
  const proof = { fictional: 'Wspólny klucz tego samego konta', devicePair: licznik };
  const cipher = await A.encryptPayloadForCurrentUser(proof);
  expect(await B.decryptPayloadForCurrentUser(cipher.iv, cipher.data), 'drugi sejf odczytuje prawdziwy szyfrogram pierwszego').toEqual(proof);
  return { A, B, recoveryKey: restored.recoveryKey };
}

const meta = async (v) => v.__adapter.getUserMeta(v.getCurrentUser().userId);

async function otworzPonownie(v, haslo) {
  const userId = v.getCurrentUser().userId;
  v.lock();
  await v.unlockUser(userId, haslo);
  return true;
}

describe('globalna zmiana hasła', () => {
  it('QR V4 zachowuje hasło nowego urządzenia po pobraniu, a późniejsza zmiana hasła konta obejmuje także to urządzenie', async () => {
    const pwA = 'Fikcyjne#Konto2026', pwB = 'Fikcyjne#Urzadzenie2026', nowe = 'Fikcyjne#NoweKonto2026';
    const origin = 'https://sync.example.invalid';
    function openProfile(previous) {
      const indexedDB = previous?.indexedDB ?? utworzIndexedDB();
      const { win } = okno({ krypto: false, dodatki: { indexedDB, VILDA_SYNC_WORKER_URL: origin,
        ...(previous && { localStorage: previous.win.localStorage }) } });
      const vault = win.VildaVault;
      const adapter = previous?.adapter ?? vault.createInMemoryAdapter();
      vault.setStorageAdapter(adapter);
      loadBrowserScript('vilda_sync.js', win);
      return { win, vault, adapter, indexedDB };
    }

    const a = openProfile(), b = openProfile(), legacy = loadDevice();
    const created = await a.vault.createUser(pwA, { label: 'Konto fikcyjne A', iterations: ITER });
    await a.vault.unlockUser(created.userId, pwA);
    await legacy.importSyncCode(await a.vault.exportSyncCode(pwA), pwA);
    const { patientId } = await a.vault.savePatient(naglowek(1), { dedup: false });
    const original = await a.vault.exportSyncPayload();
    expect(original.credential).toBeTruthy();
    const { recoveryCode } = await a.vault.prepareSyncEpoch(pwA);
    const draft = await a.vault.beginSyncEpochTransition(pwA, recoveryCode);
    const sealed = await a.win.VildaEpochSync.seal(draft.slotId, 1, 1, draft.syncEncKey, original);
    let bytes = sealed.bytes;
    let head = { protocol: 4, slotId: draft.slotId, epoch: 1, sequence: 1, digest: sealed.digest };
    await draft.stageSubmission({ ...sealed, sequence: 1, sourceEtag: 'none', sourceHead: 0 });
    await draft.commit(head);
    await (await a.vault.getEpochSyncContext({ forTransport: true })).finishRetirement();

    let transferToken, expiresAt;
    const devices = new Set([draft.deviceHash]);
    let request, delivery, lastGrant;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
      const { origin: host, pathname, searchParams } = new URL(url);
      expect(host).toBe(origin);
      if (pathname === '/v3/transfer' && options.method === 'POST') {
        transferToken = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
        expiresAt = Date.now() + 120000;
        delivery = null;
        request = JSON.parse(options.body);
        return Response.json({ transferToken, expiresAt, payloadVersion: 3 });
      }
      if (pathname === '/v3/transfer/' + transferToken) {
        if (options.method === 'PUT') {
          delivery = JSON.parse(options.body);
          return Response.json({ ok: true, payloadVersion: 3 });
        }
        return Response.json(delivery
          ? { status: 'ready', payloadVersion: 3, expiresAt, encryptedPayload: delivery, accountLabel: delivery.accountLabel }
          : { status: 'pending', ...request, expiresAt });
      }
      const prefix = '/v4/slots/' + draft.slotId + '/';
      expect(pathname.startsWith(prefix)).toBe(true);
      const bearer = new Headers(options.headers).get('authorization').slice('Bearer '.length);
      expect(devices.has(await a.win.VildaSyncEpoch.digest(bearer))).toBe(true);
      switch (pathname.slice(prefix.length)) {
        case 'grant': {
          const grant = JSON.parse(options.body);
          lastGrant = grant;
          expect(grant.epoch).toBe(head.epoch);
          devices.add(grant.deviceHash);
          return Response.json(head);
        }
        case 'state': return Response.json({ ...head, recoveryRecipients: [] });
        case 'blob':
          expect(searchParams.get('digest')).toBe(head.digest);
          return new Response(bytes);
        case 'commit': {
          expect(searchParams.get('previous')).toBe(head.digest);
          expect(Number(searchParams.get('sequence'))).toBe(head.sequence + 1);
          bytes = options.body;
          const digest = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
          expect(searchParams.get('digest')).toBe(digest);
          head = { ...head, sequence: head.sequence + 1, digest };
          return Response.json(head);
        }
        default: throw new Error('Nieoczekiwany endpoint ' + pathname);
      }
    });
    try {
      const challenge = await b.vault.initiateQRLogin();
      await a.vault.approveQRLogin(challenge.qrData, pwA, 'add-device');
      const transfer = await b.vault.pollQRLoginStatus(challenge.transferToken);
      const recipient = await b.vault.completeQRLogin(challenge.transferToken, transfer.encryptedPayload,
        { newPassword: pwB, label: transfer.label });
      expect(devices.size).toBe(2);
      expect(lastGrant.ephemeral).toBeUndefined();
      // The relay transports both QR generations. Only temporary legacy QR is compatible with an epoch grant.
      const visitor = openProfile();
      const session = await visitor.vault.initiateQRLogin({ephemeral:true});
      await a.vault.approveQRLogin(session.qrData, pwA, 'temporary-session');
      expect(lastGrant.ephemeral).toBe(true);
      const packet = await visitor.vault.pollQRLoginStatus(session.transferToken);
      await expect(visitor.vault.completeQRLogin(session.transferToken, packet.encryptedPayload, {newPassword:pwA}))
        .rejects.toMatchObject({code:'QR_MODE_CHANGED'});
      await expect(visitor.vault.completeQRLoginEphemeral(session.transferToken, packet.encryptedPayload, packet.label))
        .resolves.toMatchObject({ephemeral:true});
      expect(await visitor.adapter.listRegistry()).toEqual([]);
      const older = openProfile(), olderSession = await older.vault.initiateQRLogin({ephemeral:true});
      const olderCode = olderSession.qrData.replace('vsc4e-qr:', 'vsc3e-qr:');
      await a.vault.approveQRLogin(olderCode, pwA, 'temporary-session');
      expect(lastGrant.ephemeral).toBe(true);
      expect(delivery.epochEnvelope).toEqual(expect.any(String));

      expect((await b.vault.exportSyncPayload()).credential).toBeNull();
      expect((await b.win.VildaSync.syncPull({ pierwszePobranie: true })).action).toBe('merged');
      const afterPull = await b.vault.exportSyncPayload();
      expect(afterPull.patients.map(p => p.patientId)).toContain(patientId);
      expect(afterPull.credential).toEqual(original.credential);
      await legacy.mergeSyncPayload(afterPull);
      await expect(otworzPonownie(legacy, pwA)).resolves.toBe(true);

      b.vault.lock();
      const reopened = openProfile(b);
      await expect(reopened.vault.unlockUser(recipient.userId, pwB)).resolves.toBeTruthy();
      expect((await reopened.vault.exportSyncPayload()).credential).toEqual(original.credential);
      expect((await reopened.win.VildaSync.syncPush()).action).toBe('uploaded');
      expect((await a.win.VildaSync.syncPull()).action).toBe('merged');
      expect((await a.vault.exportSyncPayload()).credential).toEqual(original.credential);

      await a.vault.changePassword(pwA, nowe);
      expect((await a.win.VildaSync.syncPush()).action).toBe('uploaded');
      const rotated = (await a.vault.exportSyncPayload()).credential;
      expect(rotated.updatedAtISO > original.credential.updatedAtISO).toBe(true);
      expect((await reopened.win.VildaSync.syncPull()).mergeResult.credentialUpdated).toBe(true);
      const forwarded = await reopened.vault.exportSyncPayload();
      expect(forwarded.credential).toEqual(rotated);
      await legacy.mergeSyncPayload(forwarded);
      const legacyId = legacy.getCurrentUser().userId;
      legacy.lock();
      await expect(legacy.unlockUser(legacyId, pwA)).rejects.toThrow(/hasło/i);
      await expect(legacy.unlockUser(legacyId, nowe)).resolves.toBeTruthy();
      reopened.vault.lock();
      await expect(reopened.vault.unlockUser(recipient.userId, pwB)).rejects.toThrow(/hasło/i);
      await expect(reopened.vault.unlockUser(recipient.userId, nowe)).resolves.toBeTruthy();
    } finally { fetch.mockRestore(); }
  }, 20000);

  it('nowe hasło działa na drugim urządzeniu, stare przestaje', async () => {
    const STARE = 'Stare#Haslo!2026aa';
    const NOWE = 'Nowe#Haslo!2026bb';
    const { A, B } = await paraUrzadzen(STARE);

    await A.changePassword(STARE, NOWE);
    const ladunek = await A.exportSyncPayload();
    const wynik = await B.mergeSyncPayload(ladunek);

    // Najpierw zachowanie, dopiero potem kształt ładunku: to zachowanie było zepsute
    // i to na nim ma padać pomiar na kodzie sprzed poprawki.
    await expect(otworzPonownie(B, NOWE), 'B otwiera się NOWYM hasłem').resolves.toBe(true);
    await expect(otworzPonownie(B, STARE), 'B NIE otwiera się starym').rejects.toThrow();

    expect(ladunek.credential, 'koperta jedzie w ładunku').toBeTruthy();
    expect(wynik.credentialUpdated, 'scalanie zgłasza przyjęcie koperty').toBe(true);
  });

  it('klucz odzyskiwania działa po przyjęciu cudzej koperty', async () => {
    // Iteracje KDF są wspólne dla koperty hasła i koperty klucza odzyskiwania. Gdyby przyjęcie
    // koperty hasła nadpisało `kdfIterations`, zabrałoby użytkownikowi ostatnią drogę wejścia.
    const STARE = 'Stare#Haslo!2026cc';
    const NOWE = 'Nowe#Haslo!2026dd';
    const { A, B, recoveryKey } = await paraUrzadzen(STARE);

    await A.changePassword(STARE, NOWE);
    await B.mergeSyncPayload(await A.exportSyncPayload());

    const userId = B.getCurrentUser().userId;
    B.lock();
    await expect(B.unlockUserWithRecoveryKey(userId, recoveryKey),
      'klucz odzyskiwania nietknięty').resolves.toBeTruthy();
  });

  it('spóźniona koperta nie cofa nowszej zmiany hasła', async () => {
    const P1 = 'Pierwsze#Haslo!26ee';
    const P2 = 'Drugie#Haslo!26fff';
    const P3 = 'Trzecie#Haslo!26gg';
    const { A, B } = await paraUrzadzen(P1);

    await A.changePassword(P1, P2);
    const stary = await A.exportSyncPayload();

    await new Promise((r) => { setTimeout(r, 5); });
    await B.mergeSyncPayload(stary);
    await B.changePassword(P2, P3);

    const wynik = await B.mergeSyncPayload(stary);
    expect(wynik.credentialUpdated, 'starsza koperta odrzucona').toBe(false);
    await expect(otworzPonownie(B, P3), 'nowsze hasło zostaje').resolves.toBe(true);
  });

  it('znacznik zmiany nie może być starszy niż poprzedni mimo cofniętego zegara', async () => {
    // Ta sama pułapka co przy nagrobkach notatek w 1.0.832: dwie sekundy różnicy zegarów
    // wystarczyły, żeby świeża zmiana przegrała ze starszą. Tutaj cofnęłaby hasło.
    const P1 = 'Pierwsze#Haslo!26hh';
    const P2 = 'Drugie#Haslo!26iii';
    const A = loadDevice();
    await A.createUser(P1, { label: 'zegar', iterations: ITER });

    const przed = await meta(A);
    const PrawdziweDate = Date;
    const przesuniecie = -120000; // urządzenie spóźnione o 2 minuty
    class CofnietyDate extends PrawdziweDate {
      constructor(...args) {
        if (args.length === 0) super(PrawdziweDate.now() + przesuniecie);
        else super(...args);
      }
      static now() { return PrawdziweDate.now() + przesuniecie; }
    }
    A.__win.Date = CofnietyDate;
    globalThis.Date = CofnietyDate;
    try {
      await A.changePassword(P1, P2);
    } finally {
      globalThis.Date = PrawdziweDate;
      A.__win.Date = PrawdziweDate;
    }
    const po = await meta(A);
    expect(po.passwordUpdatedAtISO > przed.passwordUpdatedAtISO,
      'znacznik idzie do przodu mimo cofniętego zegara').toBe(true);
  });

  it('ładunek bez koperty niczego nie nadpisuje', async () => {
    // Starszy klient (z cache) wyśle ładunek bez pola `credential`. Nie wolno wtedy tknąć
    // lokalnej koperty — inaczej jedno stare urządzenie zamykałoby konto reszcie floty.
    const STARE = 'Stare#Haslo!2026jj';
    const NOWE = 'Nowe#Haslo!2026kkk';
    const { A, B } = await paraUrzadzen(STARE);

    await B.changePassword(STARE, NOWE);
    const przed = await meta(B);

    const ladunek = await A.exportSyncPayload();
    delete ladunek.credential;
    const wynik = await B.mergeSyncPayload(ladunek);

    expect(wynik.credentialUpdated).toBe(false);
    const po = await meta(B);
    expect(po.passwordSalt).toBe(przed.passwordSalt);
    expect(po.encryptedMasterByPassword.data).toBe(przed.encryptedMasterByPassword.data);
    await expect(otworzPonownie(B, NOWE), 'nowe hasło B nadal działa').resolves.toBe(true);
  });

  it('uszkodzona koperta nie jest przyjmowana', async () => {
    const STARE = 'Stare#Haslo!2026ll';
    const NOWE = 'Nowe#Haslo!2026mmm';
    const { A, B } = await paraUrzadzen(STARE);
    await A.changePassword(STARE, NOWE);

    const przed = await meta(B);
    for (const psuj of [
      (l) => { l.credential.passwordSalt = null; },
      (l) => { l.credential.encryptedMasterByPassword = { iv: 'x' }; },
      (l) => { l.credential.kdfIterations = 0; },
      (l) => { l.credential.updatedAtISO = ''; },
    ]) {
      const ladunek = await A.exportSyncPayload();
      psuj(ladunek);
      const wynik = await B.mergeSyncPayload(ladunek);
      expect(wynik.credentialUpdated, 'niekompletna koperta odrzucona').toBe(false);
    }
    const po = await meta(B);
    expect(po.passwordSalt, 'sól nietknięta').toBe(przed.passwordSalt);
    await expect(otworzPonownie(B, STARE), 'B nadal otwiera się swoim hasłem').resolves.toBe(true);
  });

  it('trójka jest niepodzielna: sól i szyfrogram zawsze z tej samej wersji', async () => {
    const STARE = 'Stare#Haslo!2026nn';
    const NOWE = 'Nowe#Haslo!2026ooo';
    const { A, B } = await paraUrzadzen(STARE);
    await A.changePassword(STARE, NOWE);

    const ladunek = await A.exportSyncPayload();
    await B.mergeSyncPayload(ladunek);

    const metaA = await meta(A);
    const metaB = await meta(B);
    expect(metaB.passwordSalt).toBe(metaA.passwordSalt);
    expect(metaB.encryptedMasterByPassword.iv).toBe(metaA.encryptedMasterByPassword.iv);
    expect(metaB.encryptedMasterByPassword.data).toBe(metaA.encryptedMasterByPassword.data);
    expect(metaB.passwordKdfIterations).toBe(metaA.passwordKdfIterations);
    expect(metaB.passwordUpdatedAtISO).toBe(metaA.passwordUpdatedAtISO);
  });

  it('przyjęcie cudzej zmiany zostawia ślad dla komunikatu na przegranym urządzeniu', async () => {
    const STARE = 'Stare#Haslo!2026pp';
    const NOWE = 'Nowe#Haslo!2026qqq';
    const { A, B } = await paraUrzadzen(STARE);

    const zapisane = [];
    B.__win.VildaPersistence = {
      writePreferenceRaw: (k, v) => { zapisane.push([k, v]); return true; },
    };
    await A.changePassword(STARE, NOWE);
    await B.mergeSyncPayload(await A.exportSyncPayload());

    const wpis = zapisane.find((x) => x[0] === 'PASSWORD_CHANGED_REMOTELY_AT');
    expect(wpis, 'ślad zapisany').toBeTruthy();
    expect(wpis[1], 'ślad niesie znacznik zmiany').toBe((await meta(A)).passwordUpdatedAtISO);
  });

  it('świeże konto ma znacznik, więc od razu bierze udział w rozstrzyganiu', async () => {
    const v = loadDevice();
    await v.createUser('Swieze#Haslo!2026rr', { label: 'nowe', iterations: ITER });
    const m = await meta(v);
    expect(typeof m.passwordUpdatedAtISO).toBe('string');
    expect(m.passwordUpdatedAtISO).toBe(m.createdAtISO);
    expect(m.passwordKdfIterations).toBe(ITER);
    const ladunek = await v.exportSyncPayload();
    expect(ladunek.credential).toBeTruthy();
    expect(ladunek.credential.kdfIterations).toBe(ITER);
  });
});

describe('karta „Zmień hasło" mówi prawdę o zasięgu', () => {
  // Plik trzyma polskie znaki jako sekwencje \\uXXXX, więc przed porównaniem odkodowujemy
  // źródło — inaczej asercja szukałaby „ę", a w pliku stoi „\\u0119".
  const zrodlo = () => readFileSync(path.join(repoRoot, 'inline_ustawienia_04.js'), 'utf8')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

  it('komunikat po zmianie nie obiecuje natychmiastowości ani odcięcia dostępu', () => {
    const s = zrodlo();
    expect(s, 'stara obietnica „przy następnym logowaniu" zniknęła')
      .not.toContain('Przy następnym logowaniu użyj nowego hasła');
    expect(s, 'mówi, że zmiana dotyczy całego konta')
      .toContain('Hasło zmienione dla całego konta');
    expect(s, 'mówi, kiedy zadziała na pozostałych urządzeniach')
      .toContain('po ich najbliższej synchronizacji');
    expect(s, 'ostrzega, że urządzenie bez sieci nadal otworzy się starym hasłem')
      .toContain('otworzy się starym hasłem');
    expect(s, 'kieruje do właściwego narzędzia, gdy chodzi o odcięcie dostępu')
      .toContain('Wyloguj wszystkie urządzenia');
  });

  it('karta czyta ślad po przyjęciu cudzej zmiany, ale sama go nie kasuje', () => {
    const s = zrodlo();
    expect(s).toContain('PASSWORD_CHANGED_REMOTELY_AT');
    expect(s, 'komunikat na przegranym urządzeniu')
      .toContain('zostało zmienione na innym urządzeniu');
    // U2b: ślad gasi wyłącznie potwierdzenie modala. Gdy kasowała go też otwarta sekcja konta,
    // wejście w Ustawienia mogło zetrzeć sygnał, zanim modal zdążył się pokazać.
    expect(s, 'karta jest tylko zapasowym kanałem, nie właścicielem śladu')
      .not.toContain('d&&d.open&&typeof t.writePreferenceRaw');
  });
});
