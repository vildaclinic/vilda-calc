/* P-OSTRZEZENIE-KODU: ostrzeżenie na urządzeniu lekarza, gdy ktoś używa kodu odzyskiwania, i ograniczenia urządzenia,
   które weszło samym kodem. Plik wczytuje na żądanie vilda_epoch_sync.js, dopiero gdy odpowiedź `state` zawiera
   `recoveryNotice` albo `restrictedUntil`; bez tych pól nic się nie wczytuje i nic nie widać.
   Pasek stoi w nagłówku okna głównego. Ekrany są we własnym <dialog>, a nie w nakładce logowania: tam może być otwarta
   baza pacjentów z niezapisanym formularzem. Blokada konta usuwa pasek i ekran.
   P-PONOWNE-POLACZENIE: ten sam pasek i to samo okno przywracają synchronizację urządzeniu, które straciło powiązanie.
   O dostępie decyduje tylko serwer. Przeglądarka pamięta wyłącznie, które zgłoszenia lekarz już uznał za swoje. */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaOstrzezenieKodu) return;
  const d = w.document, DOBA = 24 * 60 * 60 * 1000, SPRZECIW = 14 * DOBA, OGRANICZENIE = 7 * DOBA, MINUTA = 60000;
  const WIDZIANE = 'vilda-kod-widziane-v1:', ZMIANA = 'vilda-zmiana-kodu-v1';
  let sprawa = null, rozlaczone = null, qr = null, pasek = null, okno = null, zegar = 0, obserwowany = null, otwierajacy = null;
  const pamiec = {};

  // ---- Stan ------------------------------------------------------------------------------------------------------
  const sejf = () => w.VildaVault;
  const osoba = () => { try { return sejf()?.isUnlocked?.() === true && sejf().getCurrentUser()?.userId || ''; } catch { return ''; } };
  const liczba = x => Number.isSafeInteger(x) && x > 0 ? x : null;
  function zgloszenia(x) {
    const pierwsze = liczba(x?.firstAt), ostatnie = liczba(x?.lastAt), otwarcie = liczba(x?.opensAt);
    return pierwsze && ostatnie && otwarcie ? { firstAt: pierwsze, lastAt: ostatnie, opensAt: otwarcie } : null;
  }
  function widziane() {
    let zapisane = null;
    try { zapisane = JSON.parse(w.localStorage.getItem(WIDZIANE + sprawa.userId)); } catch { /* zostaje pamięć karty */ }
    return { ...(zapisane && typeof zapisane === 'object' ? zapisane : {}), ...pamiec[sprawa.userId] };
  }
  function zapamietaj(zmiana) {
    const calosc = { ...widziane(), ...zmiana };
    try { w.localStorage.setItem(WIDZIANE + sprawa.userId, JSON.stringify(calosc)); delete pamiec[sprawa.userId]; } catch { pamiec[sprawa.userId] = calosc; /* do przeładowania strony */ }
  }
  /** Zgłoszenie, którego lekarz jeszcze nie uznał za swoje. `kod`: chwila, w której samo to urządzenie weszło kodem. */
  function noweZgloszenia(prosby) {
    if (!prosby) return false;
    const w0 = widziane();
    if (prosby.lastAt <= (w0.lastAt || 0)) return false;
    return !(prosby.firstAt === prosby.lastAt && prosby.lastAt <= (w0.kod || 0));
  }
  const niepewne = lista => lista.filter(x => x.restricted && !x.wlasne);
  /** Pełne prawa przyszły same po 7 dniach: serwer już o tym urządzeniu nie ostrzega, a nikt go nie rozpoznał. */
  const dojrzale = lista => lista.filter(x => !x.restricted && !x.wlasne && x.pelneOd && x.pelneOd - x.dodane >= OGRANICZENIE && !(widziane().moje || []).includes(x.hash));
  const nierozpoznane = lista => [...niepewne(lista), ...dojrzale(lista)];

  /** Nowa odpowiedź serwera; woła vilda_epoch_sync.js. false = to nie jest konto otwarte w tym oknie. */
  function stan(nowy) {
    if (!nowy || !osoba() || nowy.userId !== osoba()) return false;
    obserwuj();
    const uwaga = nowy.notice;
    sprawa = {
      userId: nowy.userId, tylkoOdczyt: nowy.readOnly === true,
      pelneOd: nowy.readOnly === true ? null : liczba(nowy.restrictedUntil),
      zgloszenia: zgloszenia(uwaga?.requests), sprzeciw: liczba(uwaga?.objectedAt),
      urzadzenia: Number.isSafeInteger(uwaga?.devices) && uwaga.devices > 0 ? uwaga.devices : 0
    };
    if (sprawa.pelneOd) {
      if (sprawa.pelneOd - OGRANICZENIE > (widziane().kod || 0)) zapamietaj({ kod: sprawa.pelneOd - OGRANICZENIE });
      if (widziane().ograniczenia !== sprawa.pelneOd) przywitaj(sprawa.pelneOd);
    }
    rysuj();
    return true;
  }
  function obserwuj() {
    if (obserwowany === sejf()) return;
    obserwowany = sejf();
    obserwowany.onLock?.(sprzatnij);
  }
  function sprzatnij() {
    w.clearTimeout(zegar);
    sprawa = null;
    rozlaczone = null;
    pasek?.remove();
    pasek = null;
    otwierajacy = null;
    zamknij();
  }

  // ---- Teksty i budowanie ----------------------------------------------------------------------------------------
  const godzina = czas => new Date(czas).toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' });
  const dzien = czas => new Date(czas).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
  const termin = czas => dzien(czas) + ', ' + godzina(czas);
  function el(nazwa, cechy, dzieci) {
    const wynik = d.createElement(nazwa);
    for (const [k, v] of Object.entries(cechy || {})) {
      if (k === 'text') wynik.textContent = v;
      else if (k === 'onclick') wynik.addEventListener('click', v);
      else wynik.setAttribute(k, v);
    }
    for (const x of dzieci || []) if (x != null) wynik.append(x);
    return wynik;
  }
  const przycisk = (tekst, dzialanie, rodzaj) => el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-' + (rodzaj || 'primary'), text: tekst, onclick: dzialanie });
  const tytul = (poczatek, akcent) => el('h2', { class: 'vilda-auth-title', id: 'vilda-kod-tytul', tabindex: '-1' }, [poczatek + ' ', el('em', { text: akcent })]);
  const opis = tekst => el('p', { class: 'vilda-auth-subtitle', text: tekst });
  const wiersze = lista => el('dl', { class: 'vilda-wejscie-stan' }, lista.filter(Boolean).map(([nazwa, stanWiersza, wstrzymane]) =>
    el('div', {}, [el('dt', { text: nazwa }), el('dd', { text: stanWiersza, ...(wstrzymane ? { class: 'vilda-wejscie-wstrzymane' } : {}) })])));
  const uwaga = (mocne, reszta, ostrzezenie) => el('p', { class: 'vilda-wejscie-uwaga' + (ostrzezenie ? ' vilda-wejscie-uwaga--ostrzezenie' : '') }, [mocne ? el('strong', { text: mocne + ' ' }) : null, reszta]);
  const poleBledu = () => el('div', { class: 'vilda-auth-error', role: 'alert' });
  function opisBledu(x) {
    if (x?.name === 'AbortError' || x instanceof TypeError || x?.code === 'TIMEOUT') return 'Brak odpowiedzi serwera. Sprawdź internet i spróbuj ponownie.';
    if (x?.code === 'SYNC_EPOCH_CONFLICT') return 'Lista urządzeń się zmieniła. Zamknij to okno i otwórz je ponownie.';
    return typeof x?.message === 'string' && x.message ? x.message : 'Nie udało się. Spróbuj ponownie.';
  }
  /** Jedno działanie naraz na całym ekranie; po blokadzie konta albo zamknięciu ekranu nic już nie rysujemy. */
  function wykonaj(guzik, blad, wToku, zadanie) {
    return async () => {
      const obszar = guzik.closest('.vilda-kod-ekran, .vilda-kod-pasek');
      if (!obszar || obszar.dataset.zajety) return;
      if (!okno) otwierajacy = guzik;
      const czyje = osoba(), napis = guzik.textContent;
      const aktualne = () => guzik.isConnected && Boolean(sprawa || rozlaczone) && czyje !== '' && osoba() === czyje;
      obszar.dataset.zajety = '1';
      blad.textContent = '';
      guzik.disabled = true;
      guzik.textContent = wToku;
      try { await zadanie(aktualne); } catch (x) { if (aktualne()) blad.textContent = opisBledu(x); }
      delete obszar.dataset.zajety;
      guzik.disabled = false;
      guzik.textContent = napis;
    };
  }
  const guzikZadania = (tekst, wToku, blad, zadanie, rodzaj) => {
    const guzik = przycisk(tekst, () => dzialaj(), rodzaj), dzialaj = wykonaj(guzik, blad, wToku, zadanie);
    return guzik;
  };

  // ---- Pasek -----------------------------------------------------------------------------------------------------
  function trescPaska() {
    const s = sprawa;
    if (rozlaczone) return ['Synchronizacja na tym urządzeniu jest zatrzymana. Połącz je ponownie.', 'Połącz', async () => ekranPolaczenia()];
    if (!s) return null;
    if (s.tylkoOdczyt) return ['To urządzenie tylko czyta kartotekę. Nowe zmiany nie wysyłają się na serwer. Potwierdź je na innym swoim urządzeniu.', 'Szczegóły', () => ograniczenia()];
    if (s.sprzeciw) {
      const trwa = Date.now() < s.sprzeciw + SPRZECIW;
      if (s.urzadzenia) return [trwa ? 'Urządzenie dodane Twoim kodem odzyskiwania czeka na Twoją decyzję. Sprawdź je i zmień kod.'
        : 'Urządzenie dodane Twoim kodem odzyskiwania czyta kartotekę, a kod znów pokazuje dane każdemu, kto go ma. Usuń nieznane urządzenie i zmień kod.', 'Sprawdź', sprawdz];
      return [trwa ? 'Zgłoszenie jest zatrzymane do ' + dzien(s.sprzeciw + SPRZECIW) + '. Zmień kod odzyskiwania.'
        : 'Kod odzyskiwania znów pokazuje kartotekę do odczytu każdemu, kto go ma. Zmień kod teraz.', 'Zmień kod', zmienKod];
    }
    if (s.urzadzenia) return ['Ktoś wszedł do kartoteki Twoim kodem odzyskiwania.', 'Sprawdź', sprawdz];
    if (noweZgloszenia(s.zgloszenia)) {
      return ['Ktoś wysłał zgłoszenie Twoim kodem odzyskiwania. ' + (Date.now() < s.zgloszenia.opensAt ? 'Kartoteka otworzy się najwcześniej ' : 'Wejście jest możliwe od ') + termin(s.zgloszenia.opensAt) + '.', 'Sprawdź', sprawdz];
    }
    return null;
  }
  function rysuj() {
    const tresc = trescPaska();
    if (!tresc) { pasek?.remove(); pasek = null; return; }
    const naglowek = d.querySelector('body > header'), miejsce = naglowek?.getClientRects().length ? naglowek : d.body;
    if (pasek?.isConnected && pasek.dataset.tresc === tresc[0]) return;
    pasek?.remove();
    // Klasa paska „Zapis w chmurze”: nagłówek mierzy swoją wysokość, więc menu i panele zaczynają się pod paskiem.
    const blad = el('p', { role: 'status' });
    const guzik = guzikZadania(tresc[1], 'Sprawdzanie…', blad, tresc[2], 'ghost');
    pasek = el('section', { class: 'vilda-cloud-publication-warning vilda-kod-pasek', 'aria-label': rozlaczone ? 'Synchronizacja' : 'Kod odzyskiwania' }, [el('p', { role: 'alert', text: tresc[0] }), guzik, blad]);
    pasek.dataset.tresc = tresc[0];
    miejsce.append(pasek);
  }

  // ---- Okno ------------------------------------------------------------------------------------------------------
  function zamknij() {
    przerwijQr();
    if (!okno) return;
    const zamykane = okno;
    okno = null;
    zamykane.close();
    zamykane.remove();
    const cel = otwierajacy?.isConnected && !otwierajacy.disabled ? otwierajacy : pasek?.querySelector('button');
    otwierajacy = null;
    if (cel) { if (cel.disabled) w.setTimeout(() => { if (cel.isConnected && d.activeElement === d.body) cel.focus({ preventScroll: true }); }, 0); else cel.focus({ preventScroll: true }); }
  }
  function pokaz(dzieci, nazwa) {
    przerwijQr();
    const ekran = el('div', { class: 'vilda-auth-screen vilda-auth-recovery vilda-wejscie-kod vilda-kod-ekran' }, dzieci);
    const nakladka = el('div', { class: 'vilda-auth-overlay' }, [el('div', { class: 'vilda-auth-card' }, [w.VildaWejscie?.znak?.(), ekran])]);
    w.VildaWejscie?.ozdoba?.(nakladka, ekran);
    nakladka.querySelector('.vilda-wejscie-obraz img')?.setAttribute('src', nazwa === 'polaczenie' ? 'wejscie/urzadzenia.svg' : 'wejscie/tarcza.svg');
    if (!okno?.isConnected) {
      okno = el('dialog', { class: 'vilda-kod-okno', 'aria-labelledby': 'vilda-kod-tytul' });
      okno.addEventListener('close', zamknij);
      okno.addEventListener('cancel', zdarzenie => { if (qr?.konczy) zdarzenie.preventDefault(); });
      d.body.append(okno);
      if (d.activeElement !== d.body) otwierajacy = d.activeElement;
      okno.showModal();
    }
    okno.dataset.ekran = nazwa || '';
    okno.replaceChildren(nakladka);
    okno.scrollTop = 0;
    ekran.querySelector('.vilda-auth-title')?.focus({ preventScroll: true });
  }

  // ---- Rozmowa z serwerem ----------------------------------------------------------------------------------------
  /** Pełna lista. Na `state` nie czekamy: pasek zmienia się od razu po odpowiedzi. */
  async function pobierz(aktualne) {
    const odpowiedz = await w.VildaEpochSync.recoveryDevices(sejf());
    if (!aktualne()) return null;
    const lista = (Array.isArray(odpowiedz.devices) ? odpowiedz.devices : []).filter(x => typeof x?.deviceHash === 'string' && liczba(x.addedAt))
      .map(x => ({ hash: x.deviceHash, dodane: x.addedAt, pelneOd: liczba(x.fullAt), restricted: x.restricted === true, tylkoOdczyt: x.readOnly === true, wlasne: x.deviceHash === odpowiedz.ownDevice }))
      .sort((a, b) => a.dodane - b.dodane);
    const wlasne = lista.find(x => x.wlasne);
    if (wlasne && wlasne.dodane > (widziane().kod || 0)) zapamietaj({ kod: wlasne.dodane });
    sprawa = { ...sprawa, zgloszenia: zgloszenia(odpowiedz.requests), sprzeciw: liczba(odpowiedz.objectedAt), urzadzenia: niepewne(lista).length };
    rysuj();
    return { lista, zmianaOd: Math.max(liczba(odpowiedz.codeChangeAt) || 0, w.VildaProAccess?.hasAccess?.() === true ? 0 : liczba(odpowiedz.freeChangeAt) || 0) };
  }
  async function sprawdz(aktualne) {
    const dane = await pobierz(aktualne);
    if (dane) kieruj(dane);
  }
  function kieruj(dane) {
    const obce = dane.lista.filter(x => !x.wlasne), czekaja = nierozpoznane(dane.lista);
    if (czekaja.length) { if (!sprawa.sprzeciw && obce.length === 1 && obce[0].restricted) ekranWejscia(obce[0]); else ekranListy(dane); return; }
    if (sprawa.sprzeciw) ekranZatrzymane(dane);
    else if (noweZgloszenia(sprawa.zgloszenia)) ekranZgloszenia(dane);
    else { zamknij(); rysuj(); }
  }
  async function sprzeciw(aktualne) {
    await w.VildaEpochSync.objectRecovery(sejf());
    if (aktualne()) await sprawdz(aktualne);
  }
  /** Lekarz rozpoznał urządzenie. Zgłoszenie, z którego ono nie mogło powstać, wymaga osobnej decyzji. */
  async function potwierdz(urzadzenie, aktualne) {
    await w.VildaEpochSync.reviewRecoveryDevice(sejf(), urzadzenie.hash, 'confirm');
    if (!aktualne()) return;
    zapamietaj({ moje: [...(widziane().moje || []), urzadzenie.hash].slice(-64) });
    const prosby = sprawa.zgloszenia;
    if (prosby && prosby.firstAt === prosby.lastAt && prosby.lastAt <= urzadzenie.dodane) zapamietaj({ lastAt: Math.max(prosby.lastAt, widziane().lastAt || 0) });
    await sprawdz(aktualne);
  }
  async function zmienKod(aktualne) {
    const dane = await pobierz(aktualne);
    if (!dane) return;
    if (niepewne(dane.lista).length) { ekranListy(dane, 'Najpierw zdecyduj o każdym urządzeniu, które czeka na potwierdzenie.'); return; }
    if (dane.zmianaOd > Date.now()) throw new Error('Kod można zmienić ponownie od ' + termin(Math.ceil(dane.zmianaOd / MINUTA) * MINUTA) + '.');
    zamknij();
    // Znacznik otwiera właściwą część Ustawień (inline_ustawienia_04.js), także gdy są już otwarte w panelu albo w tym oknie.
    try { w.sessionStorage.setItem(ZMIANA, String(Date.now())); } catch { /* otworzy się sama sekcja */ }
    const adres = 'ustawienia.html#settings-section-sync';
    if (typeof w.VildaShell?.navigate === 'function') w.VildaShell.navigate('ustawienia', w.location.hash !== '#/ustawienia', adres);
    else if (d.getElementById('syncEpochSettings')) d.dispatchEvent(new w.Event('vilda:zmiana-kodu'));
    else { w.VildaSession?.noteAppNavigation?.(); w.location.href = adres; }
  }
  const guzikZmiany = (blad, rodzaj) => guzikZadania('Zmień kod odzyskiwania', 'Sprawdzanie…', blad, zmienKod, rodzaj);

  // ---- Ekrany ----------------------------------------------------------------------------------------------------
  function ekranZgloszenia(dane) {
    const prosby = sprawa.zgloszenia, blad = poleBledu(), jedno = prosby.firstAt === prosby.lastAt;
    pokaz([
      tytul('Ktoś użył Twojego', 'kodu odzyskiwania'),
      wiersze([
        [jedno ? 'Wysłano zgłoszenie' : 'Pierwsze zgłoszenie', termin(prosby.firstAt)],
        jedno ? null : ['Ostatnie zgłoszenie', termin(prosby.lastAt)],
        [Date.now() < prosby.opensAt ? 'Kartoteka otworzy się najwcześniej' : 'Wejście możliwe od', termin(prosby.opensAt)]
      ]),
      uwaga('To nie Ty? Zatrzymaj to teraz.', 'Przez 14 dni nikt nie wejdzie tym kodem. Potem kod pokazałby dane do odczytu, dlatego od razu go zmienisz.', true),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [
        guzikZadania('To nie ja, zatrzymaj', 'Zatrzymywanie…', blad, sprzeciw),
        przycisk('To ja, wszystko w porządku', () => { zapamietaj({ lastAt: prosby.lastAt }); zamknij(); rysuj(); }, 'ghost')
      ]),
      dane.lista.some(x => !x.wlasne) ? przycisk('Urządzenia dodane samym kodem', () => ekranListy(dane), 'ghost vilda-auth-btn-subtle') : null
    ]);
  }
  function ekranWejscia(urzadzenie) {
    const blad = poleBledu();
    pokaz([
      tytul('Ktoś wszedł Twoim', 'kodem odzyskiwania'),
      wiersze([
        ['Dodano urządzenie', termin(urzadzenie.dodane)],
        ['Teraz może', urzadzenie.tylkoOdczyt ? 'Tylko czytać' : 'Czytać i zapisywać', true],
        urzadzenie.pelneOd ? ['Pełne prawa', termin(urzadzenie.pelneOd), true] : null
      ]),
      uwaga('To nie Ty? Zatrzymaj to teraz.', 'To urządzenie nie zapisze już żadnych zmian. Potem usuniesz je i zmienisz kod.', true),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [
        guzikZadania('To nie ja, zatrzymaj', 'Zatrzymywanie…', blad, sprzeciw),
        guzikZadania('To ja, potwierdź urządzenie', 'Potwierdzanie…', blad, aktualne => potwierdz(urzadzenie, aktualne), 'ghost')
      ])
    ]);
  }
  function ekranListy(dane, komunikat) {
    const blad = poleBledu(), pelne = dojrzale(dane.lista), zapisuja = niepewne(dane.lista).filter(x => !x.tylkoOdczyt);
    const poTerminie = sprawa.sprzeciw && Date.now() >= sprawa.sprzeciw + SPRZECIW;
    if (komunikat) blad.textContent = komunikat;
    const wiersz = x => {
      const kiedy = 'Dodane ' + termin(x.dodane);
      const guziki = x.wlasne ? [] : [
        x.restricted || pelne.includes(x) ? guzikZadania('To moje', '…', blad, aktualne => potwierdz(x, aktualne), 'ghost vilda-auth-btn-small') : null,
        przycisk('Usuń', () => ekranUsuwania(x, dane), 'ghost vilda-auth-btn-small')
      ];
      guziki.forEach(g => g?.setAttribute('aria-describedby', 'vilda-kod-' + x.hash.slice(0, 12)));
      return el('li', {}, [
        el('p', { id: 'vilda-kod-' + x.hash.slice(0, 12) }, [el('strong', { text: kiedy }),
          x.wlasne ? 'To urządzenie' : x.tylkoOdczyt ? 'Tylko czyta dane, do potwierdzenia' : x.restricted ? 'Pełne prawa od ' + dzien(x.pelneOd) : pelne.includes(x) ? 'Ma już pełne prawa, do potwierdzenia' : 'Ma pełne prawa']),
        el('div', {}, guziki)
      ]);
    };
    pokaz([
      tytul('Urządzenia dodane', 'samym kodem'),
      opis('Potwierdź tylko te, które rozpoznajesz.'),
      el('ul', { class: 'vilda-kod-lista' }, dane.lista.map(wiersz)),
      uwaga('', [pelne.length ? 'Urządzenia z pełnymi prawami nie da się zatrzymać, trzeba je usunąć.' : '', poTerminie ? 'Minęło 14 dni od zatrzymania, więc obecny kod znów pokazuje dane każdemu, kto go ma.' : '',
        'Najpierw usuń wszystkie nieznane urządzenia, potem zmień kod.'].filter(Boolean).join(' '), true),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [
        zapisuja.length ? guzikZadania(zapisuja.length > 1 ? 'To nie ja, zatrzymaj wszystkie' : 'To nie ja, zatrzymaj', 'Zatrzymywanie…', blad, sprzeciw) : null,
        guzikZmiany(blad, zapisuja.length ? 'ghost' : 'primary'),
        przycisk('Zamknij', zamknij, 'ghost')
      ])
    ]);
  }
  function ekranUsuwania(urzadzenie, dane) {
    const blad = poleBledu();
    pokaz([
      tytul('Usunąć to', 'urządzenie?'),
      wiersze([['Dodane', termin(urzadzenie.dodane)], ['Dostęp do kartoteki', 'Zniknie od razu', true]]),
      uwaga('', 'Pacjenci i wizyty zostają na Twoich urządzeniach i na serwerze. Danych, które to urządzenie już pobrało, nie da się cofnąć.'),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [
        guzikZadania('Usuń urządzenie', 'Usuwanie…', blad, async aktualne => {
          await w.VildaEpochSync.reviewRecoveryDevice(sejf(), urzadzenie.hash, 'remove');
          if (aktualne()) await sprawdz(aktualne);
        }),
        przycisk('Anuluj', () => ekranListy(dane), 'ghost')
      ])
    ]);
  }
  function ekranZatrzymane(dane) {
    const blad = poleBledu(), koniec = sprawa.sprzeciw + SPRZECIW, trwa = Date.now() < koniec;
    pokaz([
      trwa ? tytul('Zgłoszenie', 'zatrzymane') : tytul('Zmień', 'kod odzyskiwania'),
      trwa ? opis('Do ' + termin(koniec) + ' nikt nie wejdzie tym kodem.') : null,
      trwa ? uwaga('Został jeszcze jeden krok: zmień kod.', 'Po ' + dzien(koniec) + ' obecny kod pokaże dane do odczytu każdemu, kto go ma. Nowy kod zamyka tę drogę.', true)
        : uwaga('Minęło 14 dni od zatrzymania.', 'Obecny kod pokazuje dane do odczytu każdemu, kto go ma. Nowy kod zamyka tę drogę.', true),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [guzikZmiany(blad), przycisk('Zrobię to później', zamknij, 'ghost')]),
      dane.lista.some(x => !x.wlasne) ? przycisk('Urządzenia dodane samym kodem', () => ekranListy(dane), 'ghost vilda-auth-btn-subtle') : null
    ]);
  }
  function ograniczenia() {
    if (!sprawa) return;
    const odczyt = sprawa.tylkoOdczyt, kiedy = odczyt ? 'Po potwierdzeniu' : 'Od ' + dzien(sprawa.pelneOd);
    pokaz([
      odczyt ? tytul('To urządzenie', 'tylko czyta') : tytul('Kartoteka', 'jest otwarta'),
      opis(odczyt ? 'Na innym urządzeniu z tą kartoteką wybrano „To nie ja”.' : 'To urządzenie weszło samym kodem, więc przez 7 dni ma mniejsze prawa.'),
      wiersze([
        ...(odczyt ? [['Odczyt kartoteki', 'Działa'], ['Wysyłanie nowych zmian', kiedy, true]] : [['Odczyt i zapis wizyt', 'Działa']]),
        ['Zmiana kodu odzyskiwania', kiedy, true], ['Dodawanie urządzeń', kiedy, true], ['Kasowanie konta', kiedy, true]
      ]),
      odczyt ? uwaga('To Twoje urządzenie?', 'Wybierz „To moje” na innym swoim urządzeniu z kartoteką. Do tego czasu nie dopisuj tu nowych wizyt.', true)
        : uwaga('', 'Masz inne urządzenie z kartoteką? Wybierz na nim „To moje”, a pełne prawa dostaniesz od razu.'),
      el('div', { class: 'vilda-auth-actions' }, [przycisk(odczyt ? 'Rozumiem' : 'Przejdź do kartoteki', zamknij)])
    ]);
  }
  /** Raz po wejściu kodem. Czeka, aż zniknie ekran logowania, pierwsze pobieranie danych, regulamin albo inne okno. */
  function przywitaj(kiedy) {
    w.clearTimeout(zegar);
    zegar = w.setTimeout(() => {
      if (!sprawa || sprawa.pelneOd !== kiedy || !osoba() || widziane().ograniczenia === kiedy) return;
      const logowanie = d.getElementById('vilda-auth-ui-root');
      const zajete = Boolean(okno) || w.VildaNoweUrzadzenie?.czyAktywne?.() || d.querySelector('dialog[open], #vilda-terms-gate') || logowanie && w.getComputedStyle(logowanie).display !== 'none' && logowanie.childElementCount;
      if (zajete || d.visibilityState === 'hidden') { przywitaj(kiedy); return; }
      zapamietaj({ ograniczenia: kiedy });
      ograniczenia();
    }, 700);
  }

  // ---- Ponowne połączenie ----------------------------------------------------------------------------------------
  const tryb = () => { try { return sejf().isEphemeralMode?.() ? 'jednorazowo' : sejf().isCloudOnlyMode?.() ? 'chmura' : 'trwale'; } catch { return 'trwale'; } };
  /** Urządzenie straciło powiązanie; woła vilda_epoch_sync.js. `otworz`: lekarz wybrał „Połącz ponownie” w Ustawieniach. */
  async function rozlaczenie({ userId, otworz }) {
    if (!osoba() || userId !== osoba()) return;
    let stanSejfu;
    try { stanSejfu = await sejf().getSyncEpochStatus(); } catch { return; }
    if (userId !== osoba() || !stanSejfu.relinkRequired || stanSejfu.erased) return;
    obserwuj();
    if (rozlaczone?.userId !== userId) {
      rozlaczone = { userId };
      sprawa = null;
      w.clearTimeout(zegar);
      zamknij();
      rysuj();
    }
    if (otworz && okno?.dataset.ekran !== 'polaczenie') ekranPolaczenia();
  }
  /** Powiązanie mogło wrócić w innej karcie albo po odczycie, który serwer znów przyjął. */
  async function sprawdzPolaczenie() {
    const czyje = rozlaczone;
    if (!czyje) return;
    let stanSejfu;
    try { stanSejfu = await sejf().getSyncEpochStatus(); } catch { return; }
    if (rozlaczone !== czyje || stanSejfu.relinkRequired) return;
    if (qr?.konczy) return;
    polaczono();
    if (okno?.dataset.ekran === 'polaczenie') zamknij();
    void wyslijZalegle();
  }
  function polaczono() { rozlaczone = null; rysuj(); }
  /** Bez trwałego zapisu każdy panel ma własną kopię danych: to okno i panele, których zmian serwer nie potwierdził. */
  function oknaZeZmianami() {
    const czekaja = tryb() === 'trwale' ? [] : w.VildaSession?.getUnsentWindows?.(true) || [];
    return [w, ...czekaja.filter(x => x !== w)];
  }
  function przerwijQr() {
    const stary = qr;
    qr = null;
    if (stary && !stary.konczy) { stary.przerwij.abort(); if (stary.token) try { sejf().cancelQRLogin(stary.token); } catch { /* kod i tak wygaśnie */ } }
  }
  async function zapiszKopie(aktualne, stanKopii) {
    if (tryb() === 'trwale' && w.VildaFileExport?.exportVaultBackupToFile) await w.VildaFileExport.exportVaultBackupToFile();
    else {
      const kopie = [];
      for (const x of oknaZeZmianami()) kopie.push(await x.VildaVault.exportVaultBackup());
      if (!aktualne()) return;
      const teraz = new Date(), dzien = new Date(teraz - teraz.getTimezoneOffset() * MINUTA).toISOString().slice(0, 10);
      kopie.forEach((kopia, i) => {
        const adres = w.URL.createObjectURL(new w.Blob([JSON.stringify(kopia)], { type: 'application/octet-stream' }));
        const odnosnik = el('a', { href: adres, download: 'kopia_konta_' + dzien + (i ? '_' + (i + 1) : '') + '.wiw' });
        d.body.append(odnosnik);
        odnosnik.click();
        odnosnik.remove();
        w.setTimeout(() => w.URL.revokeObjectURL(adres), 30000);
      });
      if (kopie.length > 1) {
        stanKopii.textContent = 'Sprawdź, czy zapisały się wszystkie pliki (' + kopie.length + '). Zachowaj je razem: zmiany z otwartych paneli są w osobnych plikach. Otworzy je hasło tego konta.';
        return;
      }
    }
    if (aktualne()) stanKopii.textContent = 'Sprawdź, czy plik się zapisał. Otworzy go hasło tego konta.';
  }
  function ekranPolaczenia(komunikat) {
    const blad = poleBledu(), stanKopii = el('p', { class: 'vilda-auth-side-note', role: 'status' }), jak = tryb();
    if (komunikat) blad.textContent = komunikat;
    pokaz([
      tytul('Połącz to urządzenie', 'ponownie'),
      opis('Na innym Twoim urządzeniu prawdopodobnie zmieniono kod odzyskiwania albo odłączono to urządzenie.'),
      wiersze([
        jak === 'trwale' ? ['Pacjenci i wizyty', 'Są na tym urządzeniu'] : ['Niewysłane zmiany', 'Tylko w tej otwartej karcie', true],
        ['Wysyłanie i pobieranie', 'Wstrzymane', true]
      ]),
      uwaga('', 'Pokaż kod QR i zeskanuj go urządzeniem, na którym zmieniono kod. Niewysłane zmiany stąd wyślą się po połączeniu.'),
      jak === 'jednorazowo' ? uwaga('Nie wylogowuj się i nie zamykaj karty.', 'Zmiany, które nie zostały wysłane, przepadną.', true)
        : jak === 'chmura' ? uwaga('Nie wylogowuj się i nie zamykaj karty.', 'Jeśli to nie Twoja zmiana albo nie możesz teraz połączyć urządzenia, najpierw zapisz kopię do pliku.', true)
          : uwaga('To nie Twoja zmiana?', 'Zapisz kopię do pliku i nie usuwaj kartoteki z tego urządzenia.', true),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [
        guzikZadania('Pokaż kod QR', 'Przygotowywanie…', blad, ekranQr),
        jak === 'jednorazowo' ? null : guzikZadania('Zapisz kopię do pliku', 'Zapisywanie…', blad, aktualne => zapiszKopie(aktualne, stanKopii), 'ghost'),
        przycisk('Później', zamknij, 'ghost')
      ]),
      stanKopii
    ], 'polaczenie');
  }
  let biblioteka = null;
  function wczytajQr() {
    if (typeof w.QRCode === 'function') return Promise.resolve();
    biblioteka ??= new Promise((gotowe, odmowa) => {
      const skrypt = el('script', { src: 'qrcode.min.js?v=1' });
      skrypt.onload = gotowe;
      skrypt.onerror = () => { biblioteka = null; skrypt.remove(); odmowa(new Error('Nie udało się przygotować kodu QR. Sprawdź internet i spróbuj ponownie.')); };
      d.head.append(skrypt);
    });
    return biblioteka;
  }
  async function ekranQr(aktualne) {
    await wczytajQr();
    if (!aktualne()) return;
    przerwijQr();
    const nowy = { przerwij: new AbortController(), token: '', konczy: false };
    const prosba = await sejf().initiateQRLogin({ relink: true, signal: nowy.przerwij.signal });
    if (!aktualne()) { sejf().cancelQRLogin(prosba.transferToken); return; }
    nowy.token = prosba.transferToken;
    nowy.koniec = Date.now() + prosba.expiresIn * 1000;
    const kod = el('div', { class: 'vilda-kod-qr', role: 'img', 'aria-label': 'Kod QR do zeskanowania drugim urządzeniem' });
    const numer = el('div', { class: 'vilda-qr-numer', hidden: 'hidden' }), tresc = el('code', { text: prosba.qrData });
    nowy.stan = el('p', { class: 'vilda-auth-side-note', role: 'status', text: 'Kod jest ważny 2 minuty.' });
    const wybor = tryb() === 'jednorazowo' ? 'Zaloguj jednorazowo' : 'Zapamiętaj mój profil';
    nowy.wroc = przycisk('Wróć', () => ekranPolaczenia(), 'ghost');
    pokaz([
      tytul('Zeskanuj', 'kod QR'),
      opis('Na drugim urządzeniu otwórz Ustawienia → „Logowanie na innych urządzeniach” → „Skanuj kod QR” i zatwierdź „' + wybor + '”. Pacjenci na tym urządzeniu zostaną. Jeśli w tym czasie zmieniono hasło konta, może ono zastąpić hasło na tym urządzeniu.'),
      kod, numer, nowy.stan,
      el('details', { class: 'vilda-kod-bez-kamery' }, [el('summary', { text: 'Drugie urządzenie nie ma kamery?' }), tresc,
        przycisk('Kopiuj kod', async zdarzenie => { const guzik = zdarzenie.currentTarget; try { await w.navigator.clipboard.writeText(prosba.qrData); guzik.textContent = 'Skopiowano'; } catch { w.getSelection()?.selectAllChildren(tresc); } }, 'ghost vilda-auth-btn-small')]),
      el('div', { class: 'vilda-auth-actions' }, [nowy.wroc])
    ], 'polaczenie');
    qr = nowy;
    new w.QRCode(kod, { text: prosba.qrData, width: 220, height: 220, colorDark: '#00464d', colorLight: '#ffffff', correctLevel: w.QRCode.CorrectLevel.M });
    kod.removeAttribute('title');
    void w.VildaAuthUI?.showQrNumber?.(numer, prosba.qrData, 'Drugie urządzenie pokaże ten sam numer. Jeśli jest inny, nie zatwierdzaj.');
    void czekajNaZgode(nowy);
  }
  async function czekajNaZgode(biezacy) {
    try {
      for (;;) {
        await new Promise(dalej => { w.setTimeout(dalej, 2000); });
        if (qr !== biezacy) return;
        if (Date.now() >= biezacy.koniec - 1000) throw new Error('Kod QR wygasł. Pokaż nowy.');
        const zgoda = await sejf().pollQRLoginStatus(biezacy.token);
        if (qr !== biezacy) return;
        if (!zgoda) continue;
        biezacy.konczy = true;
        biezacy.wroc.disabled = true;
        biezacy.stan.textContent = 'Łączenie…';
        await sejf().relinkQRLogin(biezacy.token, zgoda.encryptedPayload);
        const widoczny = qr === biezacy;
        polaczono();
        if (widoczny) biezacy.stan.textContent = 'Połączono. Wysyłanie zmian…';
        const blad = await wyslijZalegle();
        if (qr === biezacy) ekranPolaczono(blad);
        return;
      }
    } catch (x) {
      if (qr === biezacy) { qr = null; if (rozlaczone) ekranPolaczenia(opisBledu(x)); else zamknij(); }
    }
  }
  /** '' po potwierdzonej wysyłce, inaczej powód, dla którego zmiany jeszcze czekają. */
  async function wyslijZalegle() {
    const reczna = w.VildaSyncIntegration;
    if (tryb() !== 'jednorazowo' && reczna?.isSyncEnabled?.() === false) return 'Synchronizacja jest wyłączona w Ustawieniach.';
    let powod = '';
    // Kolejno: następne okno dołącza to, co wysłało poprzednie.
    for (const x of oknaZeZmianami()) {
      try {
        const potwierdz = x.VildaSession?.beginSending?.();
        if (!x.VildaSync) await x.VildaSession.ensureSyncLoaded();
        await x.VildaSync.syncPush();
        potwierdz?.();
      } catch (blad) { powod ||= opisBledu(blad); try { x.VildaSyncIntegration?.sendWaitingChanges?.(); } catch { /* panel zamknięto */ } }
    }
    return powod || (tryb() !== 'trwale' && w.VildaSession?.getUnsentWindows?.(true).length ? 'Część zmian jeszcze czeka. Nie zamykaj karty.' : '');
  }
  function ekranPolaczono(blad) {
    pokaz([
      tytul('Urządzenie', 'połączone'),
      wiersze([['Pacjenci i wizyty', tryb() === 'trwale' ? 'Są na tym urządzeniu' : 'Są w tej karcie'], [tryb() === 'trwale' ? 'Zmiany z tego urządzenia' : 'Zmiany z tej karty', blad ? 'Czekają na wysłanie' : 'Wysłane', Boolean(blad)]]),
      blad ? uwaga('', blad, true) : null,
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Przejdź do kartoteki', zamknij)])
    ], 'polaczenie');
  }
  w.addEventListener('vilda:sync-relink-changed', sprawdzPolaczenie);
  w.addEventListener('storage', zdarzenie => { if (rozlaczone && zdarzenie.key === 'vilda-sync-v4-relink:' + rozlaczone.userId) void sprawdzPolaczenie(); });

  // Decyzja w innej karcie tej przeglądarki.
  w.addEventListener('storage', zdarzenie => { if (sprawa && zdarzenie.key === WIDZIANE + sprawa.userId) rysuj(); });
  w.VildaOstrzezenieKodu = Object.freeze({ stan, rozlaczenie });
})(typeof window !== 'undefined' ? window : null);
