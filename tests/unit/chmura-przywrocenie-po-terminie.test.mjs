import { fictionalCloudLicense } from '../support/fictional-cloud-license.mjs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-CHMURA-OPIS (decyzja właściciela 2026-10-26, B: sprzątanie danych sesji trybu chmurowego i jednorazowego przy
// wylogowaniu, blokadzie i po upływie sesji).
//
// Przeglądarka, która przywraca karty, odtwarza sessionStorage. Gdy klucz sesji jest nieważny (po terminie albo bez
// konta w magazynie), sejf (tryRestoreSession, _a) w trybie chmurowym sprząta dane sesji karty tak jak ur() przy
// blokadzie. Przed terminem właściciel odzyskuje dane po ponownym podaniu hasła. Zimny dokument zawsze czyści jawne pola.
//
// Prawdziwe vilda_persistence_adapter.js, vilda_crypto.js i vilda_vault.js na atrapie okna. Dane wyłącznie FIKCYJNE.

function magazyn(poczatek = {}) {
  const m = Object.assign(Object.create(null), poczatek);
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
    klucze: () => Object.keys(m),
    zrzut: () => Object.assign({}, m),
  };
}

function okno(sesja, lokalny) {
  const win = {
    VildaProAccess: fictionalCloudLicense,
    name: '',
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: lokalny, sessionStorage: sesja,
    setTimeout: setTimeout.bind(globalThis), clearTimeout: clearTimeout.bind(globalThis),
    setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    navigator: {},
    document: {
      addEventListener() {}, removeEventListener() {}, hidden: false,
      documentElement: { classList: { add() {}, remove() {}, contains() { return false; } } },
    },
    AbortController,
  };
  win.window = win; win.self = win; win.top = win;
  loadBrowserScript('vilda_persistence_adapter.js', win);
  loadBrowserScript('vilda_crypto.js', win);
  loadBrowserScript('vilda_vault.js', win);
  return win;
}

const chwila = (ms) => new Promise((r) => { setTimeout(r, ms); });
const HASLO = 'Chmura#Przywrocenie!2026aa';
const pacjent = { name: 'Testowy Jan', user: { lastName: 'Testowy', firstName: 'Jan', dobISO: '2016-03-12', sex: 'M', height: 120, weight: 22 } };

/* Sesja w karcie A (tryb chmurowy albo zwykły); karta przywrócona po (albo przed) upływie czasu bezczynności — okno B
   na kopii pamięci karty. */
async function przywroconaKarta({ chmurowy, poTerminie, bezKonta = false }) {
  const lokalny = magazyn({ vildaRetention: '0' });
  const A = okno(magazyn(), lokalny);
  const dysk = A.VildaVault.createInMemoryAdapter();
  A.VildaVault.setStorageAdapter(dysk);
  await A.VildaVault.createUser(HASLO, { label: 'Fikcyjna Lekarka', iterations: 1000, storageMode: chmurowy ? 'cloud-only' : 'local' });
  expect(A.VildaVault.isCloudOnlyMode()).toBe(chmurowy);
  A.VildaPersistence.writeShared({ name: 'Testowy Jan', age: 9, weight: 22 });
  const zapis = await A.VildaVault.savePatient(pacjent, { dedup: false });
  await chwila(30);
  const kopia = A.sessionStorage.zrzut();
  const sesja = JSON.parse(kopia['vilda-vault-session-v2']);
  if (poTerminie) sesja.expiresAtISO = new Date(Date.now() - 60000).toISOString();
  kopia['vilda-vault-session-v2'] = JSON.stringify(sesja);
  const B = okno(magazyn(kopia), lokalny);
  // bezKonta: konta nie ma już w magazynie (usunięte w innej karcie, wyczyszczona IndexedDB) — pusty magazyn.
  B.VildaVault.setStorageAdapter(bezKonta ? B.VildaVault.createInMemoryAdapter() : dysk);
  const odtworzona = await B.VildaVault.tryRestoreSession();
  await chwila(30);
  return { A, B, kopia, odtworzona, zapis };
}

const jawne = (win) => win.sessionStorage.klucze().filter((k) => (win.sessionStorage.getItem(k) || '').includes('Testowy'));

describe('P-CHMURA-OPIS: przywrócona karta z nieważnym kluczem sesji', () => {
  it('tryb chmurowy po terminie: pamięć karty bez danych sesji i bez znacznika trybu', async () => {
    const { B, kopia, odtworzona } = await przywroconaKarta({ chmurowy: true, poTerminie: true });
    expect(Object.keys(kopia), 'przed zamknięciem: zrzut, znacznik i stan formularza w pamięci karty').toEqual(
      expect.arrayContaining(['veph:cloud-only:per-user-v1', 'vilda-cloud-only-session-v1', 'veph:s:sharedUserData']));
    expect(odtworzona).toBe(false);
    expect(B.VildaVault.isUnlocked()).toBe(false);
    const klucze = B.sessionStorage.klucze();
    expect(klucze).not.toContain('vilda-vault-session-v2');
    expect(klucze).not.toContain('vilda-cloud-only-session-v1');
    expect(klucze.filter((k) => k.startsWith('veph:')), 'zrzut i stan formularzy trybu chmurowego').toEqual([]);
    expect(jawne(B), 'jawne dane pacjenta w pamięci karty').toEqual([]);
    expect(JSON.stringify(B.VildaPersistence.readShared({ ensurePersist: false }) || null)).not.toContain('Testowy');
    expect(B.VildaPersistence.isCloudOnlyMode()).toBe(false);
  });

  it('przed terminem zachowuje szyfrogramy do ponownego odblokowania, czyści stan formularza', async () => {
    const { A, B, odtworzona, zapis } = await przywroconaKarta({ chmurowy: true, poTerminie: false });
    expect(odtworzona).toBe(false);
    expect(B.VildaVault.isUnlocked()).toBe(false);
    expect(jawne(B)).toEqual([]);
    await B.VildaVault.unlockUser(A.VildaVault.getCurrentUser().userId, HASLO);
    expect(B.VildaVault.isCloudOnlyMode()).toBe(true);
    expect((await B.VildaVault.listPatients()).map(p => p.patientId)).toEqual([zapis.patientId]);
  });

  it('tryb chmurowy przed terminem, bez konta w magazynie: pamięć karty bez danych sesji i bez znacznika trybu', async () => {
    const { B, kopia, odtworzona } = await przywroconaKarta({ chmurowy: true, poTerminie: false, bezKonta: true });
    expect(Object.keys(kopia)).toEqual(expect.arrayContaining(['veph:cloud-only:per-user-v1', 'vilda-cloud-only-session-v1']));
    expect(odtworzona).toBe(false);
    const klucze = B.sessionStorage.klucze();
    expect(klucze).not.toContain('vilda-vault-session-v2');
    expect(klucze).not.toContain('vilda-cloud-only-session-v1');
    expect(klucze.filter((k) => k.startsWith('veph:'))).toEqual([]);
    expect(jawne(B)).toEqual([]);
  });

  // P-USUN-KONTO-KARTY (E2-PR3a1c): karta, której konta nie ma w magazynie, zapamiętuje w sessionStorage znacznik karty
  // (tylko identyfikator konta) — ekran logowania pokazuje wtedy baner „Konto zostało usunięte z tej przeglądarki.”.
  it('tryb zwykły bez konta w magazynie: zdjęty klucz sesji, dochodzi znacznik karty z identyfikatorem konta', async () => {
    const { B, kopia, odtworzona } = await przywroconaKarta({ chmurowy: false, poTerminie: false, bezKonta: true });
    expect(odtworzona).toBe(false);
    expect(kopia.sharedUserData).toContain('Testowy');
    expect(jawne(B)).toEqual([]);
    const oczekiwane = [...Object.keys(kopia).filter((k) => !['vilda-vault-session-v2', 'sharedUserData'].includes(k)), 'vilda-vault-removed-v1'].sort();
    expect(B.sessionStorage.klucze().sort()).toEqual(oczekiwane);
    const { userId } = JSON.parse(kopia['vilda-vault-session-v2']);
    expect(JSON.parse(B.sessionStorage.getItem('vilda-vault-removed-v1')), 'znacznik karty').toEqual({ v: 1, userId });
  });

  it('tryb zwykły po terminie: usuwa znacznik sesji i nie udostępnia jawnego formularza', async () => {
    const { B, kopia, odtworzona } = await przywroconaKarta({ chmurowy: false, poTerminie: true });
    expect(odtworzona).toBe(false);
    expect(kopia.sharedUserData).toContain('Testowy');
    expect(jawne(B)).toEqual([]);
    const oczekiwane = Object.keys(kopia).filter((k) => !['vilda-vault-session-v2', 'sharedUserData'].includes(k)).sort();
    expect(B.sessionStorage.klucze().sort()).toEqual(oczekiwane);
    expect(B.sessionStorage.klucze()).not.toContain('vilda-cloud-only-session-v1');
  });
});
