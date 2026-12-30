import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';
// P-DZIENNIK-ZDARZEN (E2-PR2b, E2-PR3a1, E2-PR3a2, E2-PR3a4) — kolejka zmian jest uśpiona: przy zamkniętej bramce zwykła
// praca z sejfem w trybie „Zaloguj jednorazowo” nie otwiera i nie tworzy bazy kolejki (vilda_sync_<userId>), nie szyfruje
// zdarzeń, nie zapisuje ani nie usuwa kluczy vilda-sync-* w localStorage i nie wysyła żądań. Sprzątanie po koncie nie sięga
// w tym trybie do bazy kolejki, jej kluczy ani blokad Web Locks. Emisja zmiany i przegląd kolejki przy odblokowaniu to po
// jednym odczycie pola bramki (BRAMKA). Pozostałe tryby i warianty bramki sprawdza test jednostkowy.
// Bieżący vilda_vault.js na stronie-uprzęży z serwera testów; skrypt startowy strony (przed skryptami sejfu) liczy na
// krok: odczyty pola okna VILDA_EVENT_LOG (getter), wywołania IDBFactory.prototype.open / deleteDatabase / databases,
// SubtleCrypto.prototype.encrypt, LockManager.prototype.request z nazwą vilda-sync*, Storage.prototype.setItem /
// removeItem; strona liczy żądania sieci po załadowaniu. Literały kroków (BRAMKA, ENCRYPT, DATABASES) zmierzone w Chromium.
// Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';

const PAGE = '/__fikcyjny-dziennik-zdarzen-uspienie.html';
const HASLO = 'Fikcyjne#UspienieKolejki2026!';
const HASLO_2 = 'Fikcyjne#UspienieKolejki2026?';
// Skrypty sejfu jak na stronie aplikacji (moduły punktu odzyskiwania są potrzebne do usunięcia konta).
const SKRYPTY = ['vilda_crypto.js', 'vilda_retention.js', 'vilda_clinical_crypto.js', 'vilda_patient_checkpoint_store.js',
  'vilda_patient_checkpoint.js', 'vilda_care_plan_model.js', 'vilda_care_template_model.js', 'vilda_care_template_store.js',
  'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js', 'vilda_vault.js'].map((p) => `<script src="/${p}"></script>`).join('');
const KROKI = ['konto', 'karta', 'wersja', 'kosz', 'przywróć', 'notatka', 'szablon', 'lista', 'druga karta', 'scal pacjentów',
  'trzecia karta', 'usuń pacjenta', 'zmiana hasła', 'blokada', 'odblokowanie', 'usunięcie konta'];
// SubtleCrypto.prototype.encrypt na krok (bez szyfrowania zdarzeń) — pomiar w Chromium.
// Trwałe wizyty: „kosz” szyfruje dodatkowo sam {version: 1, visitId}; „scal pacjentów”
// ponownie szyfruje jeden przenoszony zapis po zmianie visit.patientId (UUID i dane kliniczne
// zostają, odcisk treści jest aktualizowany). To operacje sejfu, bez uruchamiania kolejki.
const ENCRYPT = [2, 2, 2, 2, 2, 1, 1, 1, 2, 3, 2, 0, 1, 0, 0, 0];
// Każdy chroniony zapis sprawdza rzeczywisty marker routingu; tworzenie karty także odczytuje listę.
const DATABASES = [0, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 2];

// Odczyty pola okna VILDA_EVENT_LOG na krok (E2-PR3a2: jeden na emisję zmiany) — pomiar
// w Chromium. Emitują: zapis karty i wersji, kosz (wpis kosza), „Przywróć”, notatka, szablon, lista, „Scal pacjentów”
// (przeniesiona wersja, wersja karty celu i nagrobek karty źródłowej), „Usuń pacjenta” i zmiana hasła; konto, blokada,
// odblokowanie i usunięcie konta — bez emisji. E2-PR3a4: przegląd kolejki przy odblokowaniu to jeden odczyt pola —
// w krokach „konto” (zalogowanie po założeniu) i „odblokowanie”.
const BRAMKA = [1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 1, 1, 0, 1, 0];
const KARTA = { name: 'Testowy Jan', user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', height: 120, weight: 22, dobISO: '2016-03-12' } };

// Skrypt startowy strony (wykonywany w przeglądarce, przed skryptami sejfu).
function skryptStartowy() {
  const z = { bramka: 0, open: [], deleteDatabase: [], databases: 0, setItem: [], removeItem: [], encrypt: 0, blokady: [] };
  Object.defineProperty(window, '__uspienie', { value: z });
  Object.defineProperty(window, 'VILDA_EVENT_LOG', { get() { z.bramka += 1; return undefined; }, configurable: true });
  const P = IDBFactory.prototype;
  const open = P.open;
  const usun = P.deleteDatabase;
  const lista = P.databases;
  P.open = function zapisOpen(nazwa, ...a) { z.open.push(String(nazwa)); return open.call(this, nazwa, ...a); };
  P.deleteDatabase = function zapisDeleteDatabase(nazwa, ...a) { z.deleteDatabase.push(String(nazwa)); return usun.call(this, nazwa, ...a); };
  P.databases = function zapisDatabases(...a) { z.databases += 1; return lista.apply(this, a); };
  const setItem = Storage.prototype.setItem;
  const removeItem = Storage.prototype.removeItem;
  Storage.prototype.setItem = function zapisSetItem(klucz, ...a) { z.setItem.push(String(klucz)); return setItem.call(this, klucz, ...a); };
  Storage.prototype.removeItem = function zapisRemoveItem(klucz, ...a) { z.removeItem.push(String(klucz)); return removeItem.call(this, klucz, ...a); };
  const encrypt = SubtleCrypto.prototype.encrypt;
  SubtleCrypto.prototype.encrypt = function zapisEncrypt(...a) { z.encrypt += 1; return encrypt.apply(this, a); };
  if (typeof LockManager === 'function') {
    const request = LockManager.prototype.request;
    LockManager.prototype.request = function zapisRequest(nazwa, ...a) {
      const opcje = typeof a[0] === 'object' && a[0] ? a[0] : {};
      if (String(nazwa).startsWith('vilda-sync')) z.blokady.push({ nazwa: String(nazwa), tryb: opcje.mode || 'exclusive' });
      return request.call(this, nazwa, ...a);
    };
  }
}

// Scenariusz zwykłego użycia (wykonywany w przeglądarce); liczniki skryptu startowego na krok.
async function scenariuszTrybu({ haslo, haslo2, karta }) {
  const v = window.VildaVault;
  const z = window.__uspienie;
  const kroki = [];
  const syncKlucz = (lista) => lista.filter((k) => k.startsWith('vilda-sync-')).length;
  const syncBaza = (lista) => lista.filter((n) => n.startsWith('vilda_sync_')).length;
  const zrzut = () => ({ b: z.bramka, d: z.databases, e: z.encrypt, l: z.blokady.length, s: syncKlucz(z.setItem), r: syncKlucz(z.removeItem), o: syncBaza(z.open), x: syncBaza(z.deleteDatabase) });
  const krok = async (nazwa, fn) => {
    const a = zrzut();
    const blokady = z.blokady.length;
    const wynik = await fn();
    await new Promise((ok) => { setTimeout(ok, 50); });
    const b = zrzut();
    kroki.push({
      krok: nazwa, bramka: b.b - a.b, databases: b.d - a.d, encrypt: b.e - a.e, blokady: z.blokady.slice(blokady).map((x) => x.tryb),
      setItemSync: b.s - a.s, removeItemSync: b.r - a.r, openSync: b.o - a.o, deleteSync: b.x - a.x,
      wynik: wynik === undefined ? null : typeof wynik === 'object' ? (wynik === null ? null : 'obiekt') : wynik,
    });
  };
  const jednorazowo = () => v.setEphemeralMode(true);
  const s = {};
  await krok('konto', async () => {
    jednorazowo();
    s.uid = (await v.createUser(haslo, { label: 'Fikcyjna Lekarka Uśpienie', iterations: 10000 })).userId;
  });
  await krok('karta', async () => { const r = await v.savePatient(karta, { dedup: false }); s.P1 = r.patientId; s.S1 = r.snapshotId; });
  await krok('wersja', async () => { await v.savePatient({ ...karta, user: { ...karta.user, weight: 23 } }, { dedup: false, patientId: s.P1 }); });
  await krok('kosz', async () => { await v.moveSnapshotToTrash(s.P1, s.S1); });
  await krok('przywróć', async () => { await v.restoreTrashedSnapshot(s.P1, s.S1); });
  await krok('notatka', async () => { await v.savePatientNote({ patientId: s.P1, title: 'Fikcyjna notatka', body: 'Fikcyjna treść.', category: 'inne' }); });
  await krok('szablon', async () => { await window.saveFictionalLibraryNote({ title: 'Fikcyjny szablon', body: 'Fikcyjna treść.', category: 'wlasne' }); });
  await krok('lista', async () => { await v.savePatientList({ name: 'Fikcyjna lista', memberIds: [s.P1] }); });
  await krok('druga karta', async () => { s.P2 = (await v.savePatient({ ...karta, name: 'Testowy Jan2', user: { ...karta.user, firstName: 'Jan2' } }, { dedup: false })).patientId; });
  await krok('scal pacjentów', async () => { await v.mergePatients(s.P2, s.P1); });
  await krok('trzecia karta', async () => { s.P3 = (await v.savePatient({ ...karta, name: 'Testowy Jan3', user: { ...karta.user, firstName: 'Jan3' } }, { dedup: false })).patientId; });
  await krok('usuń pacjenta', async () => { await v.removePatient(s.P3); });
  await krok('zmiana hasła', async () => { await v.changePassword(haslo, haslo2); });
  await krok('blokada', async () => { v.lock('manual'); });
  await krok('odblokowanie', async () => { jednorazowo(); await v.unlockUser(s.uid, haslo2); });
  await krok('usunięcie konta', async () => v.removeUser(s.uid, haslo2));
  return kroki;
}

async function strona(page) {
  await registerFictionalPlan(page.context());
  await page.addInitScript(skryptStartowy);
  await page.route(`**${PAGE}`, (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><meta charset="utf-8"><title>Fikcyjny dziennik zdarzeń</title>'
      + '<script>localStorage.setItem("vildaRetention", "0")</script>' + SKRYPTY,
  }));
  await page.goto(PAGE);
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaVault.createUser));
  const zadania = [];
  page.on('request', (r) => { zadania.push(r.url()); });
  return zadania;
}

async function slad(page) {
  return page.evaluate(async () => ({
    ...window.__uspienie,
    haki: [IDBFactory.prototype.open.name, IDBFactory.prototype.deleteDatabase.name, IDBFactory.prototype.databases.name,
      Storage.prototype.setItem.name, Storage.prototype.removeItem.name, SubtleCrypto.prototype.encrypt.name],
    bazy: (await indexedDB.databases()).map((d) => d.name),
  }));
}

function bezKolejki(s) {
  expect(s.haki, 'zapis otwarć, kasowań, list baz, kluczy i szyfrowania działa')
    .toEqual(['zapisOpen', 'zapisDeleteDatabase', 'zapisDatabases', 'zapisSetItem', 'zapisRemoveItem', 'zapisEncrypt']);
  expect(s.setItem, 'zapis kluczy (skrypt strony)').toContain('vildaRetention');
  expect({
    open: s.open.filter((n) => n.startsWith('vilda_sync_')),
    deleteDatabase: s.deleteDatabase.filter((n) => n.startsWith('vilda_sync_')),
    bazy: s.bazy.filter((n) => n.startsWith('vilda_sync_')),
    setItem: s.setItem.filter((k) => k.startsWith('vilda-sync-')),
    removeItem: s.removeItem.filter((k) => k.startsWith('vilda-sync-')),
  }, 'baza kolejki i klucze vilda-sync-* (identyfikator urządzenia, znacznik ponowienia)').toEqual({ open: [], deleteDatabase: [], bazy: [], setItem: [], removeItem: [] });
}

test.describe('Dziennik zdarzeń: kolejka zmian uśpiona w prawdziwej przeglądarce', () => {
  test('„Zaloguj jednorazowo” (strażnik regresji): konto, karta, wersja, kosz, „Przywróć”, notatka, szablon, lista, „Scal pacjentów”, „Usuń pacjenta”, zmiana hasła, blokada, odblokowanie i usunięcie konta — liczniki na krok, bez bazy kolejki, kluczy vilda-sync-* i żądań', async ({ page }) => {
    const zadania = await strona(page);
    const kroki = await page.evaluate(scenariuszTrybu, { haslo: HASLO, haslo2: HASLO_2, karta: KARTA });
    expect(kroki.map((k) => k.krok), 'kroki scenariusza').toEqual(KROKI);
    expect(kroki.find((k) => k.krok === 'usunięcie konta').wynik, 'removeUser').toBe(true);
    const kolumna = (pole) => kroki.map((k) => k[pole]);
    expect({
      bramka: kolumna('bramka'), encrypt: kolumna('encrypt'), databases: kolumna('databases'), blokady: kolumna('blokady'),
    }, 'liczniki na krok (odczyty pola bramki, encrypt, databases(), blokady vilda-sync*)').toEqual({
      bramka: BRAMKA, encrypt: ENCRYPT, databases: DATABASES, blokady: KROKI.map(() => []),
    });
    for (const pole of ['setItemSync', 'removeItemSync', 'openSync', 'deleteSync']) expect(kolumna(pole), pole).toEqual(KROKI.map(() => 0));
    const s = await slad(page);
    bezKolejki(s);
    expect(zadania, 'żądania sieci po załadowaniu strony').toEqual([]);
  });
});
