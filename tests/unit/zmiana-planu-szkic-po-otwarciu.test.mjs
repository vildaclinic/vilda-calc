import { describe, expect, it, vi } from 'vitest';
import { kartaPoZmianiePlanu, chwila, KARTA, PACJENT, SZKIC } from '../support/karta-po-zmianie-planu.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): po otwarciu strony niezapisany szkic z innego
// planu lub sprzed zalogowania pyta sam, raz w tej karcie przeglądarki. Blokada bez żadnych danych
// znika bez pytania; gdy treści nie da się ocenić, zostaje. Dane wyłącznie fikcyjne.

const WSPOLNY = 'sharedUserData', PAMIEC = 'vilda:planDraftKept';
const szkic = (plan, dane = { name: 'Fikcyjna Ewa', user: { age: 9, weight: 30 } }) =>
  ({ version: 1, timestampISO: '2026-12-22T10:00:00.000Z', _vildaGrowthPlan: plan, ...dane });
const teksty = h => ['vug-kicker', 'vug-ttl', 'vug-body', 'vug-note'].map(klasa => h.okno().querySelector('.' + klasa).textContent);
const komunikaty = h => h.win.alert.mock.calls.flat();

// Strona otwarta (albo odświeżona) w karcie, w której czeka szkic. `przed` działa przed startem strony.
function strona({ plan = 'free', od = 'pro', dane, session, przed, ...opcje } = {}) {
  const h = kartaPoZmianiePlanu({ plan, session, ...opcje });
  if (!session && od) h.szkicWSesji(szkic(od, dane));
  h.zaslony = [];
  const szukaj = h.doc.querySelectorAll;
  h.doc.querySelectorAll = selektor => selektor.includes('dialog[open]') ? h.zaslony : szukaj(selektor);
  h.win.getComputedStyle = element => ({ visibility: element.widocznosc || 'visible' });
  przed?.(h);
  h.zapisy.readMainSession();
  return h;
}
const zdarzenie = (h, type) => h.doc.dispatchEvent({ type });
async function otwarta(opcje) { const h = strona(opcje); await chwila(); return h; }
// Pytanie otwiera się po zerowym timerze, który na zajętym komputerze bywa późniejszy niż stała chwila.
const zPytaniem = async opcje => { const h = strona(opcje); await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 5000 }); return h; };
// Zdarzenie przeglądarki na tle okna: osłona musi je przepuścić albo zatrzymać.
function naOknie(h, type, dane = {}) {
  let tlo = h.okno();
  while (!tlo.classList.contains('vug-backdrop')) tlo = tlo.parentNode;
  const event = { type, isTrusted: true, detail: 1, target: h.okno(), stopImmediatePropagation: vi.fn(), ...dane };
  for (const funkcja of tlo.sluchacze.get(type)) { funkcja(event); if (event.stopImmediatePropagation.mock.calls.length) return false; }
  return true;
}

describe('pytanie o niezapisany szkic po otwarciu strony', () => {
  const KONIEC = ' „Odrzuć szkic” usunie je i wyczyści formularz. Zapisane karty pacjentów się nie zmienią.';
  const ZOSTAW = '„Zostaw” zachowa szkic do wylogowania (także automatycznego) lub zamknięcia tej karty przeglądarki. ';
  const CZEKA = ZOSTAW + 'Dopóki go nie odrzucisz, nie zapiszesz tu nowych danych.';
  for (const [od, plan, skad, tresc, dopisek] of [
    ['pro', 'free', 'z planu PRO', 'Te dane wpisano w planie PRO. W planie bezpłatnym nie można ich zapisać.',
      ZOSTAW + 'Jeśli wcześniej odnowisz PRO, szkic wróci po odświeżeniu strony. Do tego czasu nie zapiszesz tu nowych danych.'],
    ['free', 'pro', 'z planu bezpłatnego', 'Te dane wpisano w planie bezpłatnym. Nie można ich przenieść do PRO.', CZEKA],
    ['guest', 'free', 'sprzed zalogowania', 'Te dane wpisano przed zalogowaniem na to konto. Nie można ich na nim zapisać.', CZEKA],
    ['guest', 'pro', 'sprzed zalogowania', 'Te dane wpisano przed zalogowaniem na to konto. Nie można ich na nim zapisać.', CZEKA],
  ]) for (const klirens of [false, true]) it(`szkic „${od}” na koncie ${plan}${klirens ? ' w Klirensie' : ''}: „Zostaw” nic nie usuwa, a „Odrzuć szkic” zdejmuje blokadę`, async () => {
    const h = await zPytaniem({ od, plan, klirens }), przed = h.session.getItem(SZKIC);
    expect(teksty(h)).toEqual(['Niezapisany szkic ' + skad, 'Odrzucić niezapisany szkic?', tresc + KONIEC, dopisek]);
    expect(h.okno().textContent).not.toMatch(/Fikcyjna|Ewa/);
    expect(h.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
    expect(h.doc.activeElement.textContent).toBe('Zostaw');
    h.nacisnij('Zostaw');
    expect(h.okno()).toBeNull();
    expect(h.session.getItem(SZKIC)).toBe(przed);
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.blokada()).toBe(true);

    h.session.removeItem(PAMIEC);
    zdarzenie(h, 'vilda:auth-hidden');
    await chwila();
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.session.getItem(SZKIC)).toBeNull();
    expect(h.blokada()).toBe(false);
    await chwila();
    expect(h.okno()).toBeNull();
    expect(komunikaty(h)).toEqual([]);
  });

  it('po „Zostaw” nie pyta na następnych stronach tej karty, a po zmianie szkicu, konta lub planu pyta znowu', async () => {
    const h = await zPytaniem(), { session } = h;
    h.doc.dispatchEvent({ type: 'keydown', key: 'Escape', stopPropagation() {} });
    expect(h.okno()).toBeNull();
    expect(session.getItem(PAMIEC)).not.toMatch(/Fikcyjna|Ewa/);
    for (const opcje of [{}, { klirens: true }, {}]) {
      const nastepna = await otwarta({ session, ...opcje });
      expect(nastepna.blokada()).toBe(true);
      zdarzenie(nastepna, 'focusin');
      await chwila();
      expect(nastepna.okno()).toBeNull();
    }
    expect((await otwarta({ session, przed: inne => inne.zmienKonto('fikcyjne-konto-2') })).okno()).not.toBeNull();
    session.setItem(SZKIC, JSON.stringify({ ...szkic('pro'), timestampISO: '2026-12-22T11:00:00.000Z' }));
    expect((await otwarta({ session })).okno()).not.toBeNull();
    // Powrót PRO: szkic się odczytuje i nie ma o co pytać.
    const pro = await otwarta({ session, plan: 'pro' });
    expect(pro.okno()).toBeNull();
    expect(pro.blokada()).toBe(false);
    expect(pro.zapisy.readMainSession().name).toBe('Fikcyjna Ewa');
  });

  it('po „Zostaw” nowe dane nie trafiają do szkicu, a zapis podaje prawdziwy powód', async () => {
    const h = await zPytaniem(), przed = h.session.getItem(SZKIC);
    h.nacisnij('Zostaw');
    expect(h.wpisz({ version: 1, name: 'Fikcyjny Jan', user: { age: 10 } })).toBe(false);
    // Klirens czyta swój szkic obok danych osoby, także po powrocie poprzedniego planu.
    expect(h.zapisy.writeClcrSession({ inputs: { Scr: '5.5' } })).toBe(false);
    expect(h.zapisy.readClcrSession()).toBeNull();
    expect(h.session.getItem(SZKIC)).toBe(przed);
    expect(h.api.saveReadinessMessage(h.api.getSaveReadiness().reason)).toBe('W tej karcie przeglądarki czeka niezapisany szkic. ' +
      'Nowych danych nie można zapisać, dopóki go nie odrzucisz. Wyczyść formularz, aby go odrzucić i pracować dalej.');
    // PRO wróciło przy otwartej stronie: szkic nie wymaga pytania, tylko odświeżenia.
    h.zmienPlan('pro');
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.api.saveReadinessMessage('growth-plan-changed')).toBe('W tej karcie przeglądarki czeka niezapisany szkic. ' +
      'Odśwież stronę, aby do niego wrócić, albo wyczyść formularz, aby go odrzucić.');
    expect(h.session.getItem(SZKIC)).toBe(przed);
  });

  for (const [opis, przed, po, koniec] of [
    ['plan nie jest potwierdzony', h => h.zmienPlan('pending'), h => h.zmienPlan('free')],
    ['trwa start logowania', h => { h.win.VildaAuthUI.isBootReady = () => false; }, h => { h.win.VildaAuthUI.isBootReady = () => true; }, 'vilda:auth-boot-settled'],
    ['trwa odtwarzanie', h => { h.win.__vildaPersistRestoring = true; }, h => { h.win.__vildaPersistRestoring = false; }, 'vilda:initial-main-session-restore-settled'],
    ['pacjent wybrany na innej stronie czeka na wczytanie', h => h.session.setItem('vilda:pendingPatientLoad', 'fikcyjny'), h => h.session.removeItem('vilda:pendingPatientLoad'), 'focusin'],
    ['stronę zasłania inne okno', h => h.zaslony.push({ getClientRects: () => [{}] }), h => { h.zaslony[0].widocznosc = 'hidden'; }, 'pointerdown'],
    ['sejf jest zablokowany', h => h.doc.documentElement.classList.add('vilda-auth-locked'), h => h.doc.documentElement.classList.remove('vilda-auth-locked'), 'vilda:auth-hidden'],
    ['karta przeglądarki jest w tle', h => { h.doc.visibilityState = 'hidden'; }, h => { h.doc.visibilityState = 'visible'; }, 'focusin'],
    ['panel powłoki jest ukryty', h => { h.win.frameElement = { hidden: true }; }, h => { h.win.frameElement.hidden = false; }, 'focusin'],
  ]) it('czeka, gdy ' + opis, async () => {
    const h = await otwarta({ przed });
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
    po(h);
    if (koniec) zdarzenie(h, koniec);
    await chwila();
    expect(h.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
    expect(komunikaty(h)).toEqual([]);
  });

  it('stuknięcie, które otworzyło okno, nie jest odpowiedzią', async () => {
    const h = await zPytaniem();
    // Ten sam dotyk trafia w miejsce, w którym właśnie pojawił się przycisk; drugi dotyk jest zbyt szybki.
    expect(naOknie(h, 'click')).toBe(false);
    naOknie(h, 'pointerdown');
    expect(naOknie(h, 'click')).toBe(false);
    await new Promise(gotowe => { setTimeout(gotowe, 450); });
    expect(naOknie(h, 'click')).toBe(false);
    // Klawiatura i dotyk zaczęty w widocznym oknie są odpowiedzią.
    expect(naOknie(h, 'click', { detail: 0 })).toBe(true);
    naOknie(h, 'pointerdown');
    expect(naOknie(h, 'click')).toBe(true);
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  it('po powrocie do karty przeglądarki pyta bez czekania na stuknięcie', async () => {
    const h = await otwarta({ przed: karta => { karta.doc.visibilityState = 'hidden'; } });
    expect(h.okno()).toBeNull();
    // Zwykłe ponowienia są coraz rzadsze i w końcu ustają, więc powrót musi sprawdzić od razu.
    h.win.setTimeout = vi.fn(setTimeout);
    h.doc.visibilityState = 'visible';
    zdarzenie(h, 'visibilitychange');
    expect(h.win.setTimeout).toHaveBeenCalledWith(expect.any(Function), 0);
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 5000 });
  });

  it('pytanie przy czynności mówi o zachowanym szkicu, a po powrocie planu – jak do niego wrócić', async () => {
    const h = await zPytaniem(), czynnosc = reason => h.straznik.run({ reason, onProceed: vi.fn() });
    h.nacisnij('Zostaw');
    czynnosc('load');
    expect(teksty(h)[1]).toBe('Odrzucić te dane i przejść dalej?');
    expect(teksty(h)[3]).toBe('Odrzucenie usunie też niezapisany szkic, który czeka w tej karcie przeglądarki.');
    h.nacisnij('Anuluj');
    h.zmienPlan('pro');
    czynnosc('clear');
    expect(['vug-kicker', 'vug-ttl', 'vug-body'].map(klasa => h.okno().querySelector('.' + klasa).textContent)).toEqual(['Niezapisany szkic', 'Odrzucić szkic i wyczyścić formularz?',
      'W tej karcie przeglądarki czeka niezapisany szkic. Aby do niego wrócić, wybierz „Anuluj” i odśwież stronę. ' +
      'Odrzucenie usunie szkic i wszystko z formularza. Zapisane karty pacjentów się nie zmienią.']);
    expect(h.przyciski()).toEqual(['Odrzuć szkic i wyczyść', 'Anuluj']);
    h.nacisnij('Anuluj');
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  it('bez zdarzenia sprawdza ponownie sama', async () => {
    const h = await otwarta({ przed: karta => karta.zaslony.push({ getClientRects: () => [{}] }) });
    h.zaslony.length = 0;
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
  });

  it('nie odrzuca, gdy w czasie pytania zmienił się plan albo wybrano pacjenta', async () => {
    for (const zmien of [h => h.zmienPlan('pro'), h => h.zmienKonto('fikcyjne-konto-2'), h => { h.session.setItem(KARTA, PACJENT); }]) {
      const h = await zPytaniem(), przed = h.session.getItem(SZKIC);
      zmien(h);
      h.nacisnij('Odrzuć szkic');
      expect(h.wyczysc).not.toHaveBeenCalled();
      expect(h.session.getItem(SZKIC)).toBe(przed);
      expect(h.session.getItem(PAMIEC)).toBeNull();
      expect(komunikaty(h)).toEqual(['Formularz zmienił się. Wykonaj tę czynność ponownie.']);
    }
    const h = await zPytaniem(), wybor = h.wybierz();
    expect(wybor).toBeTruthy();
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  it('czynność lekarza zastępuje pytanie swoim, a „Anuluj” nie znaczy „Zostaw”', async () => {
    const h = await zPytaniem(), dalej = vi.fn(), anuluj = vi.fn();
    h.straznik.run({ reason: 'load', onProceed: dalej, onCancel: anuluj });
    expect(h.doc.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(h.przyciski()).toEqual(['Odrzuć dane i przejdź dalej', 'Anuluj']);
    h.nacisnij('Anuluj');
    expect(anuluj).toHaveBeenCalledTimes(1);
    expect(h.session.getItem(PAMIEC)).toBeNull();
    zdarzenie(h, 'focusin');
    expect(h.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
  });

  it('dane widoczne w formularzu mają pytanie dopiero przy czynności', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    h.wpisz();
    h.zmienPlan('free');
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.api.saveReadinessMessage('growth-plan-changed')).toBe('Dane wpisano w innym planie lub przed zalogowaniem. ' +
      'Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.');
  });
});

// Pusty formularz zapisuje wartości domyślne. Takie same dają puste strony aplikacji.
const PUSTY = {
  name: '', user: { sex: 'M', age: null, weight: null }, doctor: { isDoctor: true }, bisphos: { indication: 'oi', drug: null, doseNumber: 'first' },
  clcr: { version: 2, legacyVersion: 1, source: 'klirens', savedAtISO: '2026-12-22T10:00:00.000Z', currentVersion: '', selectedFormula: '',
    inputs: { sex: 'M', ScrUnit: 'mg/dl', albuminMode: 'concentration', dialysis: false, urineHours: '24', collection: 'assumed-24h', Scr: '' },
    preservedInputs: {}, summary: { rows: [], notes: [] } },
};
const PUSTY_WSPOLNY = { sex: 'M', _vildaPersist: { v: 1, updatedAtISO: '2026-12-22T10:00:00.000Z', datasetById: { dataToggleContainer: { manual: '1' } },
  byId: { isDoctor: true, sex: 'M', name: '' }, byName: {}, radio: {},
  globals: { advancedGrowthData: { currentAgeMonths: 0, measurements: [] }, intakeRowsUI: [{ ageY: '0', ageM: '0', ht: '', wt: '', locked: true, ghId: '' }],
    foodRows: [], clcrCurrentVersion: '' } } };
const kopia = wartosc => JSON.parse(JSON.stringify(wartosc));
const zDanymi = (zmien) => { const main = kopia(PUSTY), wspolny = kopia(PUSTY_WSPOLNY); zmien?.(main, wspolny._vildaPersist); return { main, wspolny }; };
function pusta(zmien, { plan = 'free', od = 'pro', ...opcje } = {}) {
  const { main, wspolny } = zDanymi(zmien);
  return otwarta({ plan, od, dane: main, ...opcje, przed(h) {
    h.session.setItem(WSPOLNY, JSON.stringify({ ...wspolny, _vildaGrowthPlan: od }));
    opcje.przed?.(h);
  } });
}

describe('blokada bez żadnych danych', () => {
  for (const [od, plan] of [['pro', 'free'], ['free', 'pro'], ['guest', 'free']]) it(`${od} → ${plan}: same wartości domyślne znikają bez pytania, a wpis należy do nowego planu`, async () => {
    const h = await pusta(null, { od, plan });
    expect(h.okno()).toBeNull();
    expect(h.blokada()).toBe(false);
    expect([SZKIC, WSPOLNY].map(klucz => h.session.getItem(klucz))).toEqual([null, null]);
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.wpisz()).toBe(true);
    expect(JSON.parse(h.session.getItem(SZKIC))._vildaGrowthPlan).toBe(plan);
  });

  for (const [opis, zmien] of [
    ['kreatynina', main => { main.clcr.inputs.Scr = '0,6'; }],
    ['zero w polu Klirensu', main => { main.clcr.inputs.Scr = '0'; }],
    ['inny czas zbiórki moczu', main => { main.clcr.inputs.urineHours = '12'; }],
    ['zaznaczona dializa', main => { main.clcr.inputs.dialysis = true; }],
    ['zachowane oznaczenie Klirensu', main => { main.clcr.preservedInputs.Scr = '0,6'; }],
    ['wybrany wzór Klirensu', main => { main.clcr.selectedFormula = 'ckid_u25'; }],
    ['nieznane pole Klirensu', main => { main.clcr.noweOznaczenie = '1'; }],
    ['bisfosfonian', main => { main.bisphos.drug = 'zol'; }],
    ['inna dawka bisfosfonianu', main => { main.bisphos.doseNumber = 'next'; }],
    ['samo nazwisko', main => { main.name = 'Fikcyjna Ewa'; }],
    ['nieznana sekcja', main => { main.nowaSekcja = { wartosc: '1' }; }],
    ['pole karty DocPro tylko we wspólnym szkicu', (_, wspolny) => { wspolny.byId.igfWartosc = '210'; }],
    ['zaznaczone pole wspólnego szkicu', (_, wspolny) => { wspolny.byId.objaw = true; }],
    ['wiersz spożycia', (_, wspolny) => { wspolny.globals.intakeRowsUI.push({ ageY: '8', ageM: '', ht: '', wt: '', locked: false }); }],
    ['punkt GH', (_, wspolny) => { wspolny.globals.intakeRowsUI[0].ghId = 'fikcyjny-punkt'; }],
    ['nieznane dane wspólnego szkicu', (_, wspolny) => { wspolny.globals.noweDane = [{ wartosc: 0 }]; }],
  ]) it('zostaje, gdy w szkicu jest ' + opis, async () => {
    const h = await pusta(zmien), przed = [SZKIC, WSPOLNY].map(klucz => h.session.getItem(klucz));
    expect(h.blokada()).toBe(true);
    expect(h.api.releaseEmptyGrowthConflict()).toBe(false);
    expect([SZKIC, WSPOLNY].map(klucz => h.session.getItem(klucz))).toEqual(przed);
    expect(h.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
  });

  it('zostaje, gdy szkicu nie da się odczytać, czeka Szybka ścieżka albo otwarta jest karta', async () => {
    for (const przed of [h => h.szkicWSesji('{uszkodzony'), h => h.session.setItem(WSPOLNY, '[1]'), h => h.session.setItem('vilda:rapidDraft', 'zaszyfrowany'),
      h => h.session.setItem(KARTA, PACJENT), h => { h.win.VildaPersistence.readShared(); h.szkicWSesji('{'); }]) {
      const h = await pusta(null, { przed });
      h.zapisy.readShared();
      expect(h.api.releaseEmptyGrowthConflict()).toBe(false);
      expect(h.blokada()).toBe(true);
    }
  });

  it('po zmianie planu w otwartej stronie znika przed pierwszym wpisem', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' });
    expect(h.wpisz({ version: 1, user: { sex: 'F' } })).toBe(true);
    h.pola.weight.value = '';
    h.zmienPlan('free');
    expect(h.blokada()).toBe(true);
    zdarzenie(h, 'focusin');
    expect(h.blokada()).toBe(false);
    expect(h.wpisz()).toBe(true);
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.stan.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' });
  });

  // Dwa panele powłoki i okno powłoki: wspólny magazyn, osobne formularze i osobne blokady.
  async function powloka(zmienPanel) {
    const h = kartaPoZmianiePlanu({ plan: 'pro' }), drugi = kartaPoZmianiePlanu({ plan: 'pro', session: h.session, klirens: true });
    const okno = kartaPoZmianiePlanu({ plan: 'pro', session: h.session });
    delete okno.win.VildaDataImportExport;
    const narzedzie = { document: Object.assign(atrapaDokumentu(), { querySelectorAll: () => [] }) };
    const ramka = panel => ({ hidden: panel !== h.win, contentWindow: panel });
    const ramki = [ramka(h.win), ramka(drugi.win), ramka(narzedzie)];
    okno.win.VildaShell = {};
    okno.doc.querySelectorAll = selektor => selektor.includes('iframe.app-pane') ? ramki : [];
    for (const [panel, element] of [[h, ramki[0]], [drugi, ramki[1]]]) { panel.win.parent = okno.win; panel.win.frameElement = element; }
    for (const panel of [h, drugi, okno]) expect(panel.zapisy.writeMainSession({ version: 1, user: { sex: 'F' } })).toBe(true);
    zmienPanel?.({ h, drugi, okno, narzedzie });
    for (const panel of [drugi, okno, h]) panel.zmienPlan('free');
    await chwila();
    return { h, drugi, okno, narzedzie };
  }

  it('w powłoce znika we wszystkich oknach naraz', async () => {
    const { h, drugi, okno } = await powloka();
    for (const panel of [h, drugi, okno]) expect(panel.blokada()).toBe(false);
    expect(h.wpisz()).toBe(true);
    for (const panel of [h, drugi, okno]) expect(panel.blokada()).toBe(false);
  });

  // Te panele same wpisują wartości, które nie są danymi pacjenta.
  for (const [opis, dane, tryb] of [
    ['Ustawienia mają swoje pola', { type: 'number', id: 'ustawienie', value: '15' }, { pending: () => false, free: () => true }],
    ['Cukrzyca ma dzisiejszą datę', { type: 'date', id: 'calcDate', value: '2026-12-22' }],
    ['Cukrzyca ma domyślne ustawienie dawki', { type: 'number', id: 'doseTargetGlucose', value: '130' }],
  ]) it('w powłoce znika, gdy ' + opis, async () => {
    const { h, drugi } = await powloka(({ narzedzie }) => {
      const pole = Object.assign(narzedzie.document.createElement('input'), { defaultValue: '', ...dane });
      narzedzie.document.querySelectorAll = () => [pole];
      if (tryb) narzedzie.VildaGrowthMode = tryb;
    });
    expect(h.blokada()).toBe(false);
    expect(drugi.blokada()).toBe(false);
  });

  for (const [opis, zmien] of [
    ['ukryty panel ma wpis', ({ drugi }) => { drugi.pole('fullName').value = 'Fikcyjna Ewa'; }],
    ['narzędzie ma wpisaną datę', ({ narzedzie }) => { const pole = Object.assign(narzedzie.document.createElement('input'),
      { type: 'date', id: 'inneBadanie', value: '2026-12-01', defaultValue: '' }); narzedzie.document.querySelectorAll = () => [pole]; }],
    ['narzędzie ma wpisaną wartość', ({ narzedzie }) => { const pole = narzedzie.document.createElement('input');
      narzedzie.document.body.appendChild(Object.assign(pole, { type: 'text', value: '30', defaultValue: '' })); narzedzie.document.querySelectorAll = () => [pole]; }],
    ['panel się jeszcze wczytuje', ({ narzedzie }) => { narzedzie.document.readyState = 'loading'; }],
    ['panel potwierdza plan', ({ narzedzie }) => { narzedzie.VildaGrowthMode = { pending: () => true, free: () => false }; }],
    ['panel zna jeszcze poprzedni plan', ({ narzedzie }) => { narzedzie.VildaGrowthMode = { pending: () => false, free: () => false }; }],
  ]) it('w powłoce zostaje, gdy ' + opis, async () => {
    const { h, drugi } = await powloka(zmien);
    expect(h.blokada()).toBe(true);
    expect(drugi.blokada()).toBe(true);
    expect(h.session.getItem(SZKIC)).not.toBeNull();
    expect(h.okno()).toBeNull();
  });
});
