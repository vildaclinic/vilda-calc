import { afterEach, describe, expect, it, vi } from 'vitest';
import { kartaPoZmianiePlanu, chwila, KARTA, PACJENT, SZKIC } from '../support/karta-po-zmianie-planu.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';

// P-PRO-HISTORY (decyzja właściciela 2026-12-22): po otwarciu strony niezapisany szkic z innego
// planu lub sprzed zalogowania pyta sam, raz w tej karcie przeglądarki. Blokada bez żadnych danych
// znika bez pytania; gdy treści nie da się ocenić, zostaje. Dane wyłącznie fikcyjne.

const WSPOLNY = 'sharedUserData', PAMIEC = 'vilda:planDraftKept';
const szkic = (plan, dane = { name: 'Fikcyjna Ewa', user: { age: 9, weight: 30 } }) =>
  ({ version: 1, timestampISO: '2026-12-22T10:00:00.000Z', _vildaGrowthPlan: plan, ...dane });
const teksty = h => ['vug-kicker', 'vug-ttl', 'vug-body', 'vug-note'].map(klasa => h.okno().querySelector('.' + klasa)?.textContent);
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
const przycisk = (h, tekst) => h.okno().querySelectorAll('button').find(element => element.textContent === tekst);
const zdarzeniePrzegladarki = (type, dane) => ({ type, isTrusted: true, zatrzymane: false, domyslne: true, stopPropagation() {},
  stopImmediatePropagation() { this.zatrzymane = true; }, preventDefault() { this.domyslne = false; }, ...dane });
// Zdarzenie przeglądarki na tle okna: osłona musi je przepuścić albo zatrzymać.
function naOknie(h, type, dane = {}) {
  let tlo = h.okno();
  while (!tlo.classList.contains('vug-backdrop')) tlo = tlo.parentNode;
  const event = zdarzeniePrzegladarki(type, { detail: 1, target: h.okno(), ...dane });
  for (const funkcja of tlo.sluchacze.get(type)) { funkcja(event); if (event.zatrzymane) return false; }
  return true;
}
// Prawdziwy dotyk albo kliknięcie w przycisk: przyciśnięcie, puszczenie i kliknięcie.
function kliknij(h, tekst, dane = {}) {
  const cel = przycisk(h, tekst);
  naOknie(h, 'pointerdown', { target: cel });
  if (naOknie(h, 'click', { target: cel, ...dane })) cel.click();
}
// Prawdziwy klawisz: osłona w dokumencie, potem okno, a na końcu to, co robi sama przeglądarka.
function klawisz(h, key, dane = {}) {
  const event = zdarzeniePrzegladarki('keydown', { key, target: h.doc.activeElement, ...dane });
  h.doc.dispatchEvent(event);
  const okno = h.okno();
  if (event.zatrzymane || !okno) return;
  for (const element of okno.querySelectorAll('button')) element.getClientRects = () => [{}];
  if (h.doc.activeElement && okno.contains(h.doc.activeElement)) for (const funkcja of okno.sluchacze.get('keydown')) funkcja(event);
  if (!event.domyslne) return;
  const lista = okno.querySelectorAll('button').filter(element => !element.hidden), cel = lista.indexOf(h.doc.activeElement);
  if (key === 'Tab') lista[cel + (dane.shiftKey ? -1 : 1)]?.focus();
  else if ((key === 'Enter' || key === ' ') && cel !== -1 && naOknie(h, 'click', { detail: 0, target: lista[cel] })) lista[cel].click();
}
const pisz = (h, ...klawisze) => { for (const key of klawisze) { klawisz(h, key); vi.advanceTimersByTime(120); } };
const wFormularzu = (h, key) => h.doc.dispatchEvent(zdarzeniePrzegladarki('keydown', { key, target: h.pola.name }));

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
    // Fokus ma samo okno. Enter i Spacja wciśnięte w trakcie pisania nie trafiają w żaden przycisk.
    expect(h.doc.activeElement).toBe(h.okno());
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
    // Formularz wypełniono już w bieżącym planie, więc okno nie mówi o nim, że to dane z innego planu.
    h.pola.weight.value = '30';
    czynnosc('load');
    expect(teksty(h).slice(0, 3)).toEqual(['Niezapisany szkic', 'Odrzucić szkic i przejść dalej?',
      'W tej karcie przeglądarki czeka niezapisany szkic z planu PRO. Dopóki go nie odrzucisz, nie zapiszesz nowych danych. ' +
      'Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. Zapisane karty pacjentów się nie zmienią.']);
    expect(h.przyciski()).toEqual(['Odrzuć szkic i przejdź dalej', 'Anuluj']);
    h.nacisnij('Anuluj');
    h.zmienPlan('pro');
    czynnosc('clear');
    expect(['vug-kicker', 'vug-ttl', 'vug-body'].map(klasa => h.okno().querySelector('.' + klasa).textContent)).toEqual(['Niezapisany szkic', 'Odrzucić szkic i wyczyścić formularz?',
      'W tej karcie przeglądarki czeka niezapisany szkic. Aby do niego wrócić, wybierz „Anuluj” i odśwież stronę. ' +
      'Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. Zapisane karty pacjentów się nie zmienią.']);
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
    expect(h.przyciski()).toEqual(['Odrzuć szkic i przejdź dalej', 'Anuluj']);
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

describe('odpowiedzią jest tylko świadomy dotyk albo klawisz', () => {
  afterEach(() => { vi.useRealTimers(); });
  // Plan potwierdza się w środku pisania. Formularz ma fokus, a okno otwiera się dopiero po przerwie.
  function pisanie(opcje) {
    vi.useFakeTimers();
    const h = strona({ plan: 'pending', ...opcje });
    vi.advanceTimersByTime(20);
    h.pola.name.focus(); h.pola.name.value = 'Now'; wFormularzu(h, 'w');
    return h;
  }
  const otwarte = opcje => { const h = pisanie(opcje); h.zmienPlan('free'); vi.advanceTimersByTime(2100); expect(h.okno()).not.toBeNull(); return h; };
  const nietkniety = h => {
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
    expect(h.session.getItem(PAMIEC)).toBeNull();
    expect(h.pola.name.value).toBe('Now');
  };

  it('okno nie przerywa pisania: czeka na dwie sekundy przerwy', () => {
    const h = pisanie();
    h.zmienPlan('free');
    for (let i = 0; i < 40; i++) { vi.advanceTimersByTime(300); wFormularzu(h, 'a'); if (i % 8 === 0) zdarzenie(h, 'focusin'); }
    expect(h.okno()).toBeNull();
    expect(h.doc.activeElement).toBe(h.pola.name);
    vi.advanceTimersByTime(1900);
    expect(h.okno()).toBeNull();
    vi.advanceTimersByTime(2200);
    expect(h.okno()).not.toBeNull();
    nietkniety(h);
  });

  for (const [opis, klawisze] of [
    ['„Tab, Anna Maria”', ['Tab', 'A', 'n', 'n', 'a', ' ', 'M', 'a', 'r', 'i', 'a']],
    ['„Tab, Ewa, Enter”', ['Tab', 'E', 'w', 'a', 'Enter']],
    ['„Tab, 137, Tab, Enter”', ['Tab', '1', '3', '7', 'Tab', 'Enter']],
    ['„Tab, Tab, Enter”', ['Tab', 'Tab', 'Enter']],
    ['„Tab, Tab, Spacja”', ['Tab', 'Tab', ' ']],
    ['„Esc”', ['Escape']],
  ]) it('dalsze pisanie ' + opis + ' po otwarciu okna niczego nie wybiera', () => {
    const h = otwarte();
    pisz(h, ...klawisze);
    expect(h.okno()).not.toBeNull();
    expect(h.doc.activeElement).toBe(h.okno());
    nietkniety(h);
    // Wolne pisanie po sekundzie spokoju: litera zabiera fokus z przycisku.
    vi.advanceTimersByTime(1100);
    klawisz(h, 'Tab');
    expect(h.doc.activeElement.textContent).toBe('Zostaw');
    klawisz(h, 'Tab');
    expect(h.doc.activeElement.textContent).toBe('Odrzuć szkic');
    for (const key of ['A', ' ', 'Enter']) { klawisz(h, key); vi.advanceTimersByTime(1200); }
    expect(h.okno()).not.toBeNull();
    nietkniety(h);
  });

  it('po sekundzie spokoju klawiatura wybiera, a przytrzymany klawisz nie', () => {
    let h = otwarte();
    expect(h.okno().classList.contains('vug--wait')).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(h.okno().classList.contains('vug--wait')).toBe(false);
    klawisz(h, 'Enter'); klawisz(h, ' ');
    expect(h.okno()).not.toBeNull();
    klawisz(h, 'Tab', { shiftKey: true });
    expect(h.doc.activeElement.textContent).toBe('Zostaw');
    klawisz(h, 'Enter', { repeat: true });
    expect(h.okno()).not.toBeNull();
    vi.advanceTimersByTime(1100);
    klawisz(h, 'Enter');
    expect(h.okno()).toBeNull();
    expect(h.session.getItem(PAMIEC)).not.toBeNull();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
    vi.useRealTimers();

    h = otwarte();
    vi.advanceTimersByTime(1100);
    klawisz(h, 'Tab'); klawisz(h, 'Tab'); klawisz(h, ' ');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.session.getItem(SZKIC)).toBeNull();
    vi.useRealTimers();

    h = otwarte();
    vi.advanceTimersByTime(1100);
    klawisz(h, 'Escape');
    expect(h.okno()).toBeNull();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  it('stuknięcie, które otworzyło okno, podwójne kliknięcie i dotyk w pierwszej sekundzie nie są odpowiedzią', () => {
    vi.useFakeTimers();
    const h = strona();
    h.doc.dispatchEvent(zdarzeniePrzegladarki('pointerdown', { target: h.pola.name }));
    expect(h.okno()).not.toBeNull();
    vi.advanceTimersByTime(3000); // Palec nadal leży na ekranie.
    expect(naOknie(h, 'click', { target: przycisk(h, 'Odrzuć szkic') })).toBe(false);
    h.doc.dispatchEvent(zdarzeniePrzegladarki('pointerup', {}));
    // Każdy zbyt szybki dotyk zaczyna sekundę od nowa.
    for (let i = 0; i < 5; i++) { vi.advanceTimersByTime(700); kliknij(h, 'Odrzuć szkic'); kliknij(h, 'Zostaw'); }
    vi.advanceTimersByTime(1100);
    kliknij(h, 'Odrzuć szkic', { detail: 2 });
    expect(h.okno()).not.toBeNull();
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(PAMIEC)).toBeNull();
    vi.advanceTimersByTime(1100);
    kliknij(h, 'Odrzuć szkic');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
    expect(h.session.getItem(SZKIC)).toBeNull();
  });

  it('osłona liczy się od pokazania okna, a dotyk z czasu, gdy strona była zajęta, nie jest odpowiedzią', () => {
    vi.useFakeTimers();
    const klatki = [], h = strona({ przed: karta => karta.zaslony.push({ getClientRects: () => [{}] }) });
    vi.advanceTimersByTime(20);
    const start = Date.now();
    Object.assign(h.win, { requestAnimationFrame: klatka => klatki.push(klatka), performance: { now: () => Date.now() - start } });
    h.zaslony.length = 0;
    vi.advanceTimersByTime(5000); // Okno jest w dokumencie, ale przeglądarka jeszcze go nie narysowała.
    kliknij(h, 'Odrzuć szkic', { timeStamp: 4900 });
    klatki.shift()(); klatki.shift()();
    vi.advanceTimersByTime(1000);
    const cel = przycisk(h, 'Odrzuć szkic');
    naOknie(h, 'pointerdown', { target: cel, timeStamp: 5900 });
    expect(naOknie(h, 'click', { target: cel, timeStamp: 5950 })).toBe(false);
    expect(h.wyczysc).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    naOknie(h, 'pointerdown', { target: cel, timeStamp: 7100 });
    expect(naOknie(h, 'click', { target: cel, timeStamp: 7150 })).toBe(true);
  });

  it('fokus nie zostaje w polu pod oknem', async () => {
    const h = await zPytaniem();
    h.pola.name.focus();
    h.doc.dispatchEvent({ type: 'focusin', target: h.pola.name });
    expect(h.doc.activeElement).toBe(h.okno());
    // Ekran logowania dostaje fokus bez przeszkód, a pytanie znika.
    h.zaslony.push({ getClientRects: () => [{}] });
    h.pola.age.focus();
    h.doc.dispatchEvent({ type: 'focusin', target: h.pola.age });
    expect(h.doc.activeElement).toBe(h.pola.age);
    expect(h.okno()).toBeNull();
  });
});

describe('pytanie znika bez wyboru, gdy przestaje być aktualne', () => {
  for (const [opis, zmien, wraca] of [
    ['pokazało się inne okno', h => { h.zaslony.push({ getClientRects: () => [{}] }); }, h => { h.zaslony.length = 0; }],
    ['wybrano pacjenta na innej stronie', h => h.session.setItem('vilda:pendingPatientLoad', 'fikcyjny'), h => h.session.removeItem('vilda:pendingPatientLoad')],
    ['lekarz przeszedł do innego panelu', h => { h.win.frameElement = { hidden: true }; }, h => { h.win.frameElement.hidden = false; }],
    ['w innym panelu wybrano „Zostaw”', h => { h.session.setItem(PAMIEC, h.zapisy.keptGrowthDraft().id); }],
    ['w innym panelu odrzucono szkic', h => { h.session.removeItem(SZKIC); h.zapisy.releaseClearedGrowthEditor(); }],
    ['bieżący plan ma już własny szkic', h => { h.szkicWSesji(szkic('free', { name: 'Fikcyjny Jan' })); }],
  ]) it(opis, async () => {
    const h = await zPytaniem(), szkicPrzed = h.session.getItem(SZKIC);
    zmien(h);
    await vi.waitFor(() => expect(h.okno()).toBeNull(), { timeout: 3000 });
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(komunikaty(h)).toEqual([]);
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.okno()).toBeNull();
    if (!wraca) return;
    expect(h.session.getItem(PAMIEC)).toBeNull();
    expect(h.session.getItem(SZKIC)).toBe(szkicPrzed);
    wraca(h);
    zdarzenie(h, 'focusin');
    expect(h.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
  });

  it('w DocPro czeka na okno „Moduł profesjonalny”', async () => {
    let koniec = null;
    const h = await otwarta({ przed: karta => {
      karta.doc.body.appendChild(Object.assign(karta.doc.createElement('div'), { id: 'professionalOverlay' }));
      karta.win.VildaDataImportExport = { ...karta.api, getInitialMainSessionRestoreState: () => koniec };
    } });
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.okno()).toBeNull();
    koniec = { restored: false };
    zdarzenie(h, 'vilda:initial-main-session-restore-settled');
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
  });
});

// Strona przywrócona przez „Wstecz” ma jeszcze otwarte okno, a w pamięci karty jest już inny szkic.
describe('odpowiedź dotyczy tylko szkicu, o który pyta okno', () => {
  const nowy = h => h.szkicWSesji({ ...szkic('guest', { name: 'Fikcyjny Jan' }), timestampISO: '2026-12-22T12:00:00.000Z' });

  it('pytanie po otwarciu strony: inny szkic dostaje własne pytanie', async () => {
    const h = await zPytaniem();
    nowy(h);
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjny Jan');
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
    expect(teksty(h)[0]).toBe('Niezapisany szkic sprzed zalogowania');
    h.nacisnij('Odrzuć szkic');
    expect(h.session.getItem(SZKIC)).toBeNull();
  });

  it('pytanie przy czynności po „Zostaw”: inny szkic zostaje, a czynność trzeba powtórzyć', async () => {
    const h = await zPytaniem(), dalej = vi.fn();
    h.nacisnij('Zostaw');
    h.straznik.run({ reason: 'load', onProceed: dalej });
    nowy(h);
    h.nacisnij('Odrzuć szkic i przejdź dalej');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(dalej).not.toHaveBeenCalled();
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjny Jan');
    expect(komunikaty(h)).toEqual(['Formularz zmienił się. Wykonaj tę czynność ponownie.']);
  });

  it('gdy szkic wizyty i wspólny szkic są z różnych planów, okno podaje ten, który blokuje', async () => {
    const h = await zPytaniem({ od: 'free', przed: karta => karta.session.setItem(WSPOLNY, JSON.stringify({ name: 'Fikcyjna Ewa', _vildaGrowthPlan: 'pro' })) });
    expect(teksty(h)[0]).toBe('Niezapisany szkic z planu PRO');
    expect(h.zapisy.keptGrowthDraft()).toMatchObject({ from: 'pro', returned: false });
  });
});

// Po odświeżeniu strony kalkulatory nie są otwarte, ale ich dane są nadal w pamięci karty przeglądarki.
const MAKRO = 'wagaiwzrost_cukrzyca_macro_bt_draft_v1', DAWKA = 'wagaiwzrost_cukrzyca_dawka_do_posilku_settings_v2';
const miejsce = dane => ({ diabetesContexts: 1, entries: { 'fikcyjne-miejsce': dane } });
const STEROIDY = { version: 3, owner: 'fikcyjny-wlasciciel', source: 'steroids', manual: [], review: false, targetDrug: 'pred', weight: '30', height: '135', cycleLen: '12',
  rows: [{ drugId: 'hc', dose: '', unit: 'mg' }], hptaOnly: false, compareDrugs: [] };
const DOCPRO = zmiany => ({ version: 2, buttons: {}, moduleStates: { sgaBirth: { sourceChoice: 'niklasson', sourceKeys: ['niklasson'], sex: 'M', weeks: '', days: '0', weight: '', length: '', head: '', hasComputed: false },
  ghTherapy: { program: 'snp', drug: 'fikcyjny', dailyDose: '', dailyDoseAbs: '', customDays: '', manualControlDate: '' }, antibiotic: { indication: 'a', dose: '50', duration: '5', customDoseActive: false }, ...zmiany } });
const ZAPISY = [
  ['tabela przeliczników w Cukrzycy', 'wagaiwzrost_cukrzyca_przeliczniki_doposilkowe_v1', miejsce({ version: 1, days: { '2026-12-22': { date: '2026-12-22', meals: { breakfast: { ratio: 10 } } } } })],
  ['makroskładniki w Cukrzycy', MAKRO, miejsce({ rows: [{ name: '', mass: '150', carbs100: '', protein100: '', fat100: '' }] })],
  ['inny próg korekty w Cukrzycy', DAWKA, miejsce({ correctionThreshold: 160, targetGlucose: 130, usePracticalValues: true })],
  ['wyłączone wartości praktyczne w Cukrzycy', DAWKA, miejsce({ correctionThreshold: 140, targetGlucose: 130, usePracticalValues: false })],
  ['dawka w Steroidach', 'vildaSteroidsSessionV1', { ...STEROIDY, rows: [{ drugId: 'hc', dose: '44', unit: 'mg' }] }],
  ['masa poprawiona w Steroidach', 'vildaSteroidsSessionV1', { ...STEROIDY, manual: ['weight'] }],
  ['inny odstęp dawek w Steroidach', 'vildaSteroidsSessionV1', { ...STEROIDY, cycleLen: '8' }],
  ['nieznany zapis Steroidów', 'vildaSteroidsSessionV1', { ...STEROIDY, version: 4 }],
  ['punkt leczenia GH', 'ghTherapyPoints', [{ id: 'fikcyjny-punkt', dose: 0.03 }]],
  ['masa urodzeniowa w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ sgaBirth: { weeks: '38', days: '0', weight: '2900', length: '', head: '' } })],
  ['data kontroli GH w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ ghTherapy: { dailyDose: '', manualControlDate: '2026-12-22' } })],
  ['dawka GH na kilogram w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ ghTherapy: { dailyDose: '0,03', dailyDoseAbs: '' } })],
  ['dawka podawana GH w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ ghTherapy: { dailyDose: '', dailyDoseAbs: '0,9' } })],
  ['własna dawka antybiotyku w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ antibiotic: { indication: 'a', dose: '50', customDoseActive: true } })],
  ['edytowany punkt terapii w DocPro', 'wagaiwzrost:docproUi:v2', DOCPRO({ ghMonitor: { currentEditingId: 'fikcyjny-punkt', fields: { dose: '0,03' } } })],
  ['kreatynina w Klirensie', 'vildaClcrSessionV1', { inputs: { fullName: 'Fikcyjna Ewa', weight: '30', Scr: '0,6' }, preservedInputs: {} }],
  ['nieczytelny zapis', MAKRO, '{uszkodzony'],
];
const zapisz = (klucz, dane) => h => h.session.setItem(klucz, typeof dane === 'string' ? dane : JSON.stringify(dane));
const USUNIE_TEZ = 'Usunie też dane wpisane w innych kalkulatorach. ';

describe('zapisane dane kalkulatorów, których panele nie są otwarte', () => {
  for (const [opis, klucz, dane] of ZAPISY) it(`${opis}: okna uprzedzają o usunięciu, a „Odrzuć szkic” usuwa`, async () => {
    const h = await zPytaniem({ przed: zapisz(klucz, dane) }), zapis = h.session.getItem(klucz);
    expect(teksty(h)[2]).toContain('„Odrzuć szkic” usunie je i wyczyści formularz. ' + USUNIE_TEZ + 'Zapisane karty');
    h.nacisnij('Zostaw');
    expect(h.session.getItem(klucz)).toBe(zapis);
    for (const reason of ['load', 'clear', 'closePatient']) {
      h.straznik.run({ reason, onProceed: vi.fn() });
      expect(teksty(h)[2]).toContain('Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. ' + USUNIE_TEZ);
      h.nacisnij('Anuluj');
    }
    h.straznik.run({ reason: 'load', onProceed: vi.fn() });
    h.nacisnij('Odrzuć szkic i przejdź dalej');
    expect(h.session.getItem(klucz)).toBeNull();
  });

  it('uprzedza też, gdy dane z innego planu są w formularzu otwartej strony', async () => {
    const h = kartaPoZmianiePlanu({ plan: 'pro' }), [, klucz, dane] = ZAPISY[0];
    h.wpisz();
    zapisz(klucz, dane)(h);
    h.zmienPlan('free');
    h.straznik.run({ reason: 'load', onProceed: vi.fn() });
    expect(teksty(h)[2]).toContain('Odrzucenie usunie wszystko z formularza. ' + USUNIE_TEZ);
  });

  it('gdy przybyło ich w czasie pytania, pyta ponownie z prawdziwym tekstem', async () => {
    const h = await zPytaniem(), [, klucz, dane] = ZAPISY[0];
    expect(teksty(h)[2]).not.toContain(USUNIE_TEZ);
    zapisz(klucz, dane)(h);
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
    expect(teksty(h)[2]).toContain(USUNIE_TEZ);
  });

  // Te zapisy powstają bez wpisu lekarza: po otwarciu panelu albo z danych formularza.
  const DOMYSLNE = [
    ['wagaiwzrost_cukrzyca_przeliczniki_doposilkowe_v1', miejsce({ version: 1, days: {} })],
    [MAKRO, miejsce({ rows: [{ name: '', mass: '', carbs100: '', protein100: '', fat100: '' }] })],
    [DAWKA, miejsce({ correctionThreshold: 140, targetGlucose: 130, usePracticalValues: true })],
    ['vildaSteroidsSessionV1', STEROIDY], ['ghTherapyPoints', []], ['wagaiwzrost:docproUi:v2', DOCPRO()],
    ['vildaClcrSessionV1', { inputs: { fullName: 'Fikcyjna Ewa', weight: '30', height: '135', urineHours: '24' }, preservedInputs: {},
      summary: { clcr: [{ text: 'Powierzchnia ciała (Haycock) 1.06 m²', isOut: false }], elec: [] } }],
  ];
  it('wartości domyślne i powtórzone z formularza nie są osobnymi danymi', async () => {
    const h = await zPytaniem({ przed: karta => DOMYSLNE.forEach(([klucz, dane]) => zapisz(klucz, dane)(karta)) });
    expect(teksty(h)[2]).not.toContain(USUNIE_TEZ);
  });
  it('na stronie Klirensu i DocPro ich własny zapis nie jest innym kalkulatorem', async () => {
    const zapis = nazwa => zapisz(...ZAPISY.find(([opis]) => opis === nazwa).slice(1));
    expect(teksty(await zPytaniem({ klirens: true, przed: zapis('kreatynina w Klirensie') }))[2]).not.toContain(USUNIE_TEZ);
    expect(teksty(await zPytaniem({ przed(karta) {
      karta.win.vildaDocproKartyApi = { hasEntries: () => false };
      zapis('masa urodzeniowa w DocPro')(karta);
    } }))[2]).not.toContain(USUNIE_TEZ);
  });

  // Dane w kalkulatorach są przypisane do tej samej wizyty co szkic. Usunięcie samego szkicu odcięłoby do nich dostęp.
  for (const [opis, klucz, dane] of ZAPISY) it(`${opis} przy pustym szkicu: blokada nie znika sama, a okno nie zgaduje planu tych danych`, async () => {
    const h = await pusta(null, { przed: zapisz(klucz, dane) }), przed = [SZKIC, WSPOLNY, klucz].map(nazwa => h.session.getItem(nazwa));
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
    expect(h.api.releaseEmptyGrowthConflict()).toBe(false);
    expect(h.blokada()).toBe(true);
    expect([SZKIC, WSPOLNY, klucz].map(nazwa => h.session.getItem(nazwa))).toEqual(przed);
    expect(teksty(h).slice(0, 3)).toEqual(['Niezapisany szkic', 'Odrzucić niezapisany szkic?', 'W kalkulatorach są niezapisane dane. Mogą pochodzić z planu PRO. ' +
      '„Odrzuć szkic” usunie je i wyczyści formularz. Zapisane karty pacjentów się nie zmienią.']);
    h.nacisnij('Odrzuć szkic');
    expect(h.session.getItem(klucz)).toBeNull();
    expect(h.blokada()).toBe(false);
  });
  it('same wartości domyślne w kalkulatorach nie zatrzymują pustej blokady', async () => {
    const h = await pusta(null, { przed: karta => DOMYSLNE.slice(0, 6).forEach(([klucz, dane]) => zapisz(klucz, dane)(karta)) });
    expect(h.blokada()).toBe(false);
    expect(h.okno()).toBeNull();
  });
});

describe('okno mówi, co usunie', () => {
  // Start z wpisami w ukrytych Steroidach i w Jednostkach lab. Panele mają własne formularze.
  async function powloka({ steroidy = '', lab = 'ready', ...opcje } = {}) {
    const okno = kartaPoZmianiePlanu({ plan: 'free' });
    const narzedzie = { location: { pathname: '/steroidy.html' }, VildaGrowthMode: okno.win.VildaGrowthMode, document: atrapaDokumentu() };
    const pole = Object.assign(narzedzie.document.createElement('input'), { type: 'text', value: steroidy, defaultValue: '' });
    narzedzie.document.querySelectorAll = () => [pole];
    okno.stanLab = lab;
    okno.win.VildaShell = { getLabClearState: () => okno.stanLab };
    const h = await zPytaniem({ ...opcje, przed(karta) {
      const ramka = Object.assign(karta.doc.createElement('iframe'), { hidden: false, contentWindow: karta.win, className: 'app-pane' });
      okno.doc.querySelectorAll = selektor => selektor.includes('iframe.app-pane') ? [ramka, { hidden: true, contentWindow: narzedzie }] : [];
      karta.win.parent = okno.win; karta.win.frameElement = ramka;
      opcje.przed?.(karta);
    } });
    return { h, okno, pole };
  }
  const tresc = h => teksty(h)[2];
  const FORMULARZ = '„Odrzuć szkic” usunie je i wszystko, co jest teraz w formularzu. ';
  const INNE = 'Usunie też dane wpisane w innych kalkulatorach. ';

  it('wpisy w formularzu i w innych kalkulatorach', async () => {
    expect(tresc((await powloka()).h)).toContain('„Odrzuć szkic” usunie je i wyczyści formularz. Zapisane karty');
    expect(tresc((await powloka({ steroidy: '44' })).h)).toContain('„Odrzuć szkic” usunie je i wyczyści formularz. ' + INNE + 'Zapisane karty');
    expect(tresc((await powloka({ przed: h => { h.pola.weight.value = '31'; } })).h)).toContain(FORMULARZ + 'Zapisane karty');
    const { h } = await powloka({ steroidy: '44', przed: karta => { karta.pola.weight.value = '31'; } });
    expect(tresc(h)).toContain(FORMULARZ + INNE + 'Zapisane karty');
    h.nacisnij('Zostaw');
    h.straznik.run({ reason: 'load', onProceed: vi.fn() });
    expect(tresc(h)).toContain('Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu. ' + INNE);
  });

  it('gdy w czasie pytania przybyło wpisów, pyta ponownie z prawdziwym tekstem', async () => {
    const { h, pole } = await powloka();
    pole.value = '44';
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).not.toHaveBeenCalled();
    expect(h.session.getItem(PAMIEC)).toBeNull();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 3000 });
    expect(tresc(h)).toContain(INNE);
    h.nacisnij('Odrzuć szkic');
    expect(h.wyczysc).toHaveBeenCalledTimes(1);
  });

  it('niezapisane wyniki w Jednostkach lab. zatrzymują odrzucenie', async () => {
    for (const [stan, komunikat] of [['pending', 'W Jednostkach lab. są niezapisane wyniki. Zapisz je lub wyczyść pola badania.'],
      ['busy', 'Nie można teraz sprawdzić wyników. Dokończ pracę w Jednostkach lab. i spróbuj ponownie.']]) {
      const { h, okno } = await powloka({ lab: stan });
      h.nacisnij('Odrzuć szkic');
      expect(h.okno().querySelector('.vug-err').textContent).toBe(komunikat);
      expect(h.wyczysc).not.toHaveBeenCalled();
      expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
      okno.stanLab = 'ready';
      h.nacisnij('Odrzuć szkic');
      expect(h.wyczysc).toHaveBeenCalledTimes(1);
      expect(h.blokada()).toBe(false);
    }
  });

  it('odrzucenie usuwa też szkic Szybkiej ścieżki, a „Zostaw” go nie rusza', async () => {
    for (const [odpowiedz, ile] of [['Zostaw', 0], ['Odrzuć szkic', 1]]) {
      const h = await zPytaniem(), clear = vi.fn();
      h.win.VildaUiIntents = { clear };
      h.nacisnij(odpowiedz);
      expect(clear.mock.calls).toEqual(Array(ile).fill(['rapid-draft']));
    }
  });

  it('rozpoznanie z Szybkiej ścieżki nie przechodzi do pacjenta wczytanego po odrzuceniu', async () => {
    const h = await zPytaniem(), kolejnosc = [];
    h.win.VildaUiIntents = { clear: nazwa => { kolejnosc.push(nazwa); } };
    h.nacisnij('Zostaw');
    const wybor = h.wybierz();
    h.straznik.run({ reason: 'load', onProceed: () => { kolejnosc.push('wczytanie'); h.wczytaj(wybor); } });
    h.nacisnij('Anuluj');
    expect(kolejnosc).toEqual([]);
    h.straznik.run({ reason: 'load', onProceed: () => { kolejnosc.push('wczytanie'); h.wczytaj(wybor); } });
    h.nacisnij('Odrzuć szkic i przejdź dalej');
    await vi.waitFor(() => expect(h.session.getItem(KARTA)).toBe(PACJENT), { timeout: 3000 });
    expect(kolejnosc).toEqual(['rapid-draft', 'wczytanie']);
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

  it('sprawdza też osobny szkic Klirensu', async () => {
    const osobny = Scr => h => h.session.setItem('vildaClcrSessionV1', JSON.stringify({ ...kopia(PUSTY.clcr), inputs: { ...PUSTY.clcr.inputs, Scr } }));
    const zDanymiKlirensu = await pusta(null, { przed: osobny('5,5') });
    expect(zDanymiKlirensu.blokada()).toBe(true);
    expect(zDanymiKlirensu.przyciski()).toEqual(['Odrzuć szkic', 'Zostaw']);
    const bezDanych = await pusta(null, { przed: osobny('') });
    expect(bezDanych.blokada()).toBe(false);
    expect(bezDanych.session.getItem('vildaClcrSessionV1')).toBeNull();
  });

  // Lekarz zaczął pisać, zanim plan się potwierdził. Te dane należą do bieżącego planu.
  it('znika mimo wpisu zaczętego przed potwierdzeniem planu, a wpis trafia do nowego szkicu', async () => {
    const h = await pusta(null, { plan: 'pending' });
    h.win.vildaPersistFlushNow = vi.fn();
    h.pola.weight.value = '30';
    h.zmienPlan('free');
    expect(h.zapisy.readMainSession()).toBeNull();
    expect(h.blokada()).toBe(true);
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.blokada()).toBe(false);
    expect(h.pola.weight.value).toBe('30');
    expect(h.win.vildaPersistFlushNow).toHaveBeenCalledWith({ force: true });
    // Bez następnego znaku: szkic tej karty też zapisuje się od razu.
    expect(JSON.parse(h.session.getItem(SZKIC))).toMatchObject({ _vildaGrowthPlan: 'free', user: { weight: 30 } });
  });

  for (const [opis, dalej] of [
    ['plan zmienił się po wpisie', h => { h.zmienPlan('free'); h.blokada(); h.session.setItem(SZKIC, JSON.stringify({ ...szkic('free', { user: { sex: 'M' } }) })); h.session.removeItem(WSPOLNY); h.zmienPlan('pro'); }],
    ['konto zmieniło się po wpisie', h => { h.zmienPlan('free'); h.blokada(); h.zmienKonto('fikcyjne-konto-2'); h.zmienPlan('free'); }],
  ]) it('nie oddaje wpisu innemu planowi ani kontu, gdy ' + opis, async () => {
    // Drugi panel nie wczytał się do końca, więc blokada nie mogła zniknąć wcześniej.
    const h = await pusta(null, { plan: 'pending', przed: karta => { karta.session.setItem(KARTA, PACJENT); } });
    h.win.vildaPersistFlushNow = vi.fn();
    h.win.vildaSession.saveNow = vi.fn();
    h.pola.weight.value = '30';
    dalej(h);
    h.session.removeItem(KARTA);
    h.zapisy.readMainSession();
    expect(h.blokada()).toBe(true);
    expect(h.api.releaseEmptyGrowthConflict()).toBe(false);
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.blokada()).toBe(true);
    expect(h.pola.weight.value).toBe('30');
    expect(h.win.vildaPersistFlushNow).not.toHaveBeenCalled();
    expect(h.win.vildaSession.saveNow).not.toHaveBeenCalled();
  });

  it('bez żadnych danych w szkicu nie ma pytania o szkic, nawet gdy blokada musi zostać', async () => {
    const h = await pusta(null, { plan: 'pending', przed: karta => karta.session.setItem(KARTA, PACJENT) });
    h.pola.weight.value = '30';
    h.zmienPlan('free');
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.blokada()).toBe(true);
    expect(h.okno()).toBeNull();
  });

  it('dotknięcie pola albo kursor w polu nie przeładowuje strony, a zdjęcie blokady z zegara może', async () => {
    for (const [dotyk, kursor] of [[true, false], [false, true], [false, false]]) {
      const h = await pusta(null, { przed: karta => { karta.win.__vildaPersistRestoring = true; } }), slady = [];
      h.doc.addEventListener('vilda:growth-editor-released', event => slady.push(event.detail.touched));
      expect(h.blokada()).toBe(true);
      h.win.__vildaPersistRestoring = false;
      if (kursor) h.pola.weight.focus();
      zdarzenie(h, dotyk ? 'pointerdown' : 'vilda:initial-main-session-restore-settled');
      await chwila();
      expect(h.blokada()).toBe(false);
      expect(slady).toEqual([dotyk || kursor]);
    }
  });

  it('pod otwartą Bazą pacjentów albo Kartą czeka, bo odświeżenie Startu zamknęłoby ją lekarzowi', async () => {
    const okna = [{ getClientRects: () => [{}] }];
    const h = await pusta(null, { przed: karta => {
      const szukaj = karta.doc.querySelectorAll;
      karta.doc.querySelectorAll = selektor => selektor.startsWith('#vilda-auth-ui-root .vilda-auth-patients') ? okna : szukaj(selektor);
    } });
    for (const typ of ['focusin', 'pointerdown', 'vilda:growth-mode-changed']) {
      zdarzenie(h, typ);
      await chwila();
      expect(h.blokada()).toBe(true);
      expect(h.okno()).toBeNull();
    }
    okna.length = 0;
    zdarzenie(h, 'vilda:auth-hidden');
    await chwila();
    expect(h.blokada()).toBe(false);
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

  // Przy starcie plan bywa przez chwilę bezpłatny, zanim usługa potwierdzi PRO. Pusta strona nie ma czego bronić.
  it('plan bezpłatny przez chwilę przy starcie nie ukrywa pytania o szkic', async () => {
    const h = strona({ plan: 'pending', od: 'free' });
    h.zmienPlan('free');
    expect(h.zapisy.readMainSession()?.name).toBe('Fikcyjna Ewa');
    h.zmienPlan('pro');
    expect(h.zapisy.keptGrowthDraft()).toBeNull();
    await vi.waitFor(() => expect(h.okno()).not.toBeNull(), { timeout: 5000 });
    expect(teksty(h)[0]).toBe('Niezapisany szkic z planu bezpłatnego');
    h.nacisnij('Zostaw');
    zdarzenie(h, 'focusin');
    await chwila();
    expect(h.okno()).toBeNull();
    expect(h.api.saveReadinessMessage('growth-plan-changed')).toContain('czeka niezapisany szkic');
    expect(h.zapisy.readMainSession()).toBeNull();
    expect(h.wpisz()).toBe(false);
    expect(h.session.getItem(SZKIC)).toContain('Fikcyjna Ewa');
  });

  // Dwa panele powłoki i okno powłoki: wspólny magazyn, osobne formularze i osobne blokady.
  async function powloka(zmienPanel) {
    const h = kartaPoZmianiePlanu({ plan: 'pro' }), drugi = kartaPoZmianiePlanu({ plan: 'pro', session: h.session, klirens: true });
    const okno = kartaPoZmianiePlanu({ plan: 'pro', session: h.session });
    delete okno.win.VildaDataImportExport;
    // Każdy panel zna plan konta, także Steroidy i Jednostki lab.
    const narzedzie = { location: { pathname: '/steroidy.html' }, VildaGrowthMode: okno.win.VildaGrowthMode, document: Object.assign(atrapaDokumentu(), { querySelectorAll: () => [] }) };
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

  // Bez wpisu w drugim panelu ten sam wpis na Starcie zdejmuje blokadę (pierwszy krok testu).
  it('wpis zaczęty przed potwierdzeniem planu nie zdejmuje blokady, gdy inny panel też ma wpis', async () => {
    for (const inny of ['', 'Fikcyjna Ewa']) {
      const h = kartaPoZmianiePlanu({ plan: 'pending' }), drugi = kartaPoZmianiePlanu({ plan: 'pending', session: h.session });
      const okno = kartaPoZmianiePlanu({ plan: 'free', session: h.session });
      delete okno.win.VildaDataImportExport;
      okno.win.VildaShell = {};
      const ramki = [h, drugi].map(panel => ({ hidden: panel !== h, contentWindow: panel.win }));
      okno.doc.querySelectorAll = selektor => selektor.includes('iframe.app-pane') ? ramki : [];
      [h, drugi].forEach((panel, numer) => { panel.win.parent = okno.win; panel.win.frameElement = ramki[numer]; });
      h.win.vildaPersistFlushNow = vi.fn();
      h.szkicWSesji(szkic('pro', { user: { sex: 'F' } }));
      h.pola.weight.value = '30';
      drugi.pola.name.value = inny;
      for (const panel of [drugi, h]) panel.zmienPlan('free');
      for (const panel of [drugi, h]) panel.zapisy.readMainSession();
      expect(h.api.releaseEmptyGrowthConflict()).toBe(!inny);
      expect(h.blokada()).toBe(!!inny);
      expect(drugi.pola.name.value).toBe(inny);
      const { _vildaGrowthPlan: plan, user } = JSON.parse(h.session.getItem(SZKIC));
      expect([plan, user.weight ?? null]).toEqual(inny ? ['pro', null] : ['free', 30]);
    }
  });

  it('w powłoce znika we wszystkich oknach naraz', async () => {
    const { h, drugi, okno } = await powloka();
    for (const panel of [h, drugi, okno]) expect(panel.blokada()).toBe(false);
    expect(h.wpisz()).toBe(true);
    for (const panel of [h, drugi, okno]) expect(panel.blokada()).toBe(false);
  });

  // Te panele same wpisują wartości, które nie są danymi pacjenta.
  for (const [opis, dane, adres] of [
    ['Ustawienia mają swoje pola', { type: 'number', id: 'ustawienie', value: '15' }, '/ustawienia.html'],
    ['w Notatniku jest otwarta notatka', { type: 'textarea', id: 'noteFieldBody', value: 'Fikcyjna notatka' }, '/notatki.html'],
    ['kalkulator GH ma dawkę domyślną', { type: 'text', id: 'vptGw1-kg', value: '0,025' }, '/kalkulator-gh.html'],
    ['Cukrzyca ma dzisiejszą datę', { type: 'date', id: 'calcDate', value: '2026-12-22' }],
    ['Cukrzyca ma domyślne ustawienie dawki', { type: 'number', id: 'doseTargetGlucose', value: '130' }],
  ]) it('w powłoce znika, gdy ' + opis, async () => {
    const { h, drugi } = await powloka(({ narzedzie }) => {
      const pole = Object.assign(narzedzie.document.createElement('input'), { defaultValue: '', ...dane });
      narzedzie.document.querySelectorAll = () => [pole];
      if (adres) narzedzie.location.pathname = adres;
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
