/* P-OSTRZEZENIE-KODU: ostrzeżenie na urządzeniu lekarza, gdy ktoś używa kodu odzyskiwania, i ograniczenia urządzenia,
   które weszło samym kodem. Plik wczytuje na żądanie vilda_epoch_sync.js, dopiero gdy odpowiedź `state` zawiera
   `recoveryNotice` albo `restrictedUntil`; bez tych pól nic się nie wczytuje i nic nie widać.
   Pasek stoi w nagłówku okna głównego. Ekrany są we własnym <dialog>, a nie w nakładce logowania: tam może być otwarta
   baza pacjentów z niezapisanym formularzem. Blokada konta usuwa pasek i ekran.
   P-PONOWNE-POLACZENIE: ten sam pasek i to samo okno przywracają synchronizację urządzeniu, które straciło powiązanie.
   P-ZMIANA-KODU: zmiana kodu odzyskiwania w trzech krokach, dokończenie przerwanej zmiany i sprawdzenie zapisanego kodu.
   Hasło i nowy kod są tylko w pamięci otwartego okna; znikają z jego zamknięciem i z blokadą konta.
   P-STARSZE-WERSJE: lista starszych wersji kartoteki, porównanie z obecną i przywracanie wybranych danych.
   O dostępie decyduje tylko serwer. Przeglądarka pamięta wyłącznie, które zgłoszenia lekarz już uznał za swoje. */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaOstrzezenieKodu) return;
  const d = w.document, DOBA = 24 * 60 * 60 * 1000, SPRZECIW = 14 * DOBA, OGRANICZENIE = 7 * DOBA, MINUTA = 60000;
  const WIDZIANE = 'vilda-kod-widziane-v1:';
  let sprawa = null, rozlaczone = null, zmiana = null, niedokonczona = null, zakonczona = null, starsze = null, trwaZmiana = false, sprzatnijWydruk = null, qr = null, pasek = null, okno = null, zegar = 0, obserwowany = null, otwierajacy = null;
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
    niedokonczona = null;
    zakonczona = null;
    starsze?.przerwanie?.abort();
    starsze = null;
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
  function pole(nazwa, wezel) {
    wezel.classList.add('vilda-auth-input');
    return el('label', { class: 'vilda-wejscie-pole' }, [el('span', { text: nazwa }), wezel]);
  }
  const krok = numer => el('div', { class: 'vilda-auth-step', text: 'Krok ' + numer + ' z 3' });
  const poleKodu = () => el('textarea', { rows: '4', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  /** Enter w polu hasła działa jak główny przycisk. */
  function poleHasla(guzik) {
    const haslo = el('input', { type: 'password', autocomplete: 'current-password' });
    haslo.addEventListener('keydown', zdarzenie => { if (zdarzenie.key === 'Enter' && !zdarzenie.isComposing) { zdarzenie.preventDefault(); guzik().click(); } });
    return haslo;
  }
  const poleBledu = () => el('div', { class: 'vilda-auth-error', role: 'alert' });
  function opisBledu(x) {
    const oZmianie = ['zmiana', 'niedokonczona'].includes(okno?.dataset.ekran);
    if (x?.name === 'AbortError' || x instanceof TypeError || x?.code === 'TIMEOUT') return 'Brak odpowiedzi serwera. Sprawdź internet i spróbuj ponownie.';
    if (x?.code === 'SYNC_EPOCH_CONFLICT') return oZmianie ? 'W tym czasie zapisało dane inne urządzenie. Spróbuj ponownie.' : 'Lista urządzeń się zmieniła. Zamknij to okno i otwórz je ponownie.';
    if (x?.code === 'BAD_PASSWORD') return 'To hasło nie pasuje do konta. Sprawdź je i spróbuj ponownie.';
    if (x?.code === 'SYNC_EPOCH_PERSISTENT_REQUIRED') return 'Kod zmienisz na własnym urządzeniu, na którym konto jest zapisane na stałe.';
    if (x?.code === 'SYNC_RECOVERY_INVALID') return 'To nie jest cały kod odzyskiwania. Zaczyna się od „vsr4.”.';
    if (oZmianie && x?.code === 'PRO_REQUIRED') return 'Serwer nie przyjął zmiany bez aktywnego planu PRO.';
    if (oZmianie && x?.remoteCode === 'code_change_limited') return 'Kod zmieniono niedawno. Bez aktywnego planu PRO następna zmiana jest możliwa po 24 godzinach.';
    if (oZmianie && x?.code === 'RATE_LIMITED') return 'Za dużo prób w krótkim czasie. Spróbuj ponownie za kilka minut.';
    if (oZmianie && x?.httpStatus === 507) return 'Na serwerze brakuje miejsca na zmianę kodu.';
    if (oZmianie && (x?.httpStatus === 413 || x?.code === 'SYNC_PAYLOAD_TOO_LARGE')) return 'Kartoteka przekracza limit wielkości synchronizacji.';
    if (oZmianie && x?.httpStatus) return 'Serwer nie wykonał zmiany (' + x.httpStatus + '). Spróbuj ponownie za chwilę.';
    return typeof x?.message === 'string' && x.message ? x.message : 'Nie udało się. Spróbuj ponownie.';
  }
  /** Jedno działanie naraz na całym ekranie; po blokadzie konta albo zamknięciu ekranu nic już nie rysujemy. */
  function wykonaj(guzik, blad, wToku, zadanie) {
    return async () => {
      const obszar = guzik.closest('.vilda-kod-ekran, .vilda-kod-pasek');
      if (!obszar || obszar.dataset.zajety) return;
      if (!okno) otwierajacy = guzik;
      const czyje = osoba(), napis = guzik.textContent;
      const aktualne = () => guzik.isConnected && Boolean(sprawa || rozlaczone || zmiana || niedokonczona || zakonczona || starsze) && czyje !== '' && osoba() === czyje;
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
    if (niedokonczona) return ['Zmiana kodu odzyskiwania nie jest dokończona. Wysyłanie i pobieranie są wstrzymane.', 'Dokończ', async () => ekranNiedokonczona()];
    if (zakonczona) return ['Zmiana kodu odzyskiwania jest dokończona. Działa nowy kod.', 'Szczegóły', async () => { void ekranZmieniono(); }];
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
    pasek = el('section', { class: 'vilda-cloud-publication-warning vilda-kod-pasek', 'aria-label': rozlaczone || niedokonczona || zakonczona ? 'Synchronizacja' : 'Kod odzyskiwania' }, [el('p', { role: 'alert', text: tresc[0] }), guzik, blad]);
    pasek.dataset.tresc = tresc[0];
    miejsce.append(pasek);
  }

  // ---- Okno ------------------------------------------------------------------------------------------------------
  function zamknij() {
    przerwijQr();
    if (!okno) return;
    const zamykane = okno;
    okno = null;
    sprzatnijWydruk?.();
    if (!trwaZmiana) zmiana = null;
    starsze?.przerwanie?.abort();
    starsze = null;
    zamykane.close();
    zamykane.remove();
    const cel = otwierajacy?.isConnected && !otwierajacy.disabled ? otwierajacy : pasek?.querySelector('button');
    otwierajacy = null;
    if (cel) { if (cel.disabled) w.setTimeout(() => { if (cel.isConnected && d.activeElement === d.body) cel.focus({ preventScroll: true }); }, 0); else cel.focus({ preventScroll: true }); }
  }
  function pokaz(dzieci, nazwa) {
    przerwijQr();
    sprzatnijWydruk?.();
    const ekran = el('div', { class: 'vilda-auth-screen vilda-auth-recovery vilda-wejscie-kod vilda-kod-ekran' }, dzieci);
    const nakladka = el('div', { class: 'vilda-auth-overlay' }, [el('div', { class: 'vilda-auth-card' }, [w.VildaWejscie?.znak?.(), ekran])]);
    w.VildaWejscie?.ozdoba?.(nakladka, ekran);
    nakladka.querySelector('.vilda-wejscie-obraz img')?.setAttribute('src', nazwa === 'polaczenie' ? 'wejscie/urzadzenia.svg' : nazwa === 'zmiana' || nazwa === 'niedokonczona' ? 'wejscie/klucz.svg' : 'wejscie/tarcza.svg');
    if (!okno?.isConnected) {
      okno = el('dialog', { class: 'vilda-kod-okno', 'aria-labelledby': 'vilda-kod-tytul' });
      okno.addEventListener('close', zamknij);
      okno.addEventListener('cancel', zdarzenie => { if (qr?.konczy || trwaZmiana || starsze?.trwa) zdarzenie.preventDefault(); });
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
  /** `limitBezPro`: serwer właśnie odmówił z powodu limitu, więc plan PRO zapamiętany na urządzeniu jest nieaktualny. */
  async function pobierz(aktualne, limitBezPro) {
    const odpowiedz = await w.VildaEpochSync.recoveryDevices(sejf());
    if (!aktualne()) return null;
    sprawa ??= { userId: osoba() };
    const lista = (Array.isArray(odpowiedz.devices) ? odpowiedz.devices : []).filter(x => typeof x?.deviceHash === 'string' && liczba(x.addedAt))
      .map(x => ({ hash: x.deviceHash, dodane: x.addedAt, pelneOd: liczba(x.fullAt), restricted: x.restricted === true, tylkoOdczyt: x.readOnly === true, wlasne: x.deviceHash === odpowiedz.ownDevice }))
      .sort((a, b) => a.dodane - b.dodane);
    const wlasne = lista.find(x => x.wlasne);
    if (wlasne && wlasne.dodane > (widziane().kod || 0)) zapamietaj({ kod: wlasne.dodane });
    sprawa = { ...sprawa, zgloszenia: zgloszenia(odpowiedz.requests), sprzeciw: liczba(odpowiedz.objectedAt), urzadzenia: niepewne(lista).length };
    rysuj();
    return { lista, limit: liczba(odpowiedz.codeChangeAt), zmianaOd: Math.max(liczba(odpowiedz.codeChangeAt) || 0, !limitBezPro && w.VildaProAccess?.hasAccess?.() === true ? 0 : liczba(odpowiedz.freeChangeAt) || 0) };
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
  /** „Zmień kod” z paska i z ekranów ostrzeżenia. */
  async function zmienKod(aktualne) {
    zmiana = { userId: osoba() };
    await zacznijZmiane(aktualne);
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
      trwa ? uwaga('Został jeszcze jeden krok: zmień kod.', 'Po ' + dzien(koniec) + ' obecny kod pokaże dane do odczytu każdemu, kto go ma. Po zmianie nowe dane otworzy tylko nowy kod.', true)
        : uwaga('Minęło 14 dni od zatrzymania.', 'Obecny kod pokazuje dane do odczytu każdemu, kto go ma. Po zmianie nowe dane otworzy tylko nowy kod.', true),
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

  // ---- Zmiana kodu -----------------------------------------------------------------------------------------------
  const blokada = (userId, opcje, zadanie) => w.navigator.locks.request('vilda-zmiana-kodu:' + userId, opcje, zadanie);
  /** Woła vilda_epoch_sync.js. `krok`: 'zmien' albo 'sprawdz' z Ustawień; pusty, gdy synchronizacja trafiła na niedokończoną zmianę. */
  async function zmianaKodu({ userId, krok: dokad }) {
    if (!osoba() || userId !== osoba() || trwaZmiana) return;
    let stanSejfu;
    try { stanSejfu = await sejf().getSyncEpochStatus(); } catch { return; }
    // Zmiana trwająca w innej karcie nie jest przerwana.
    const wTrakcie = stanSejfu.started && await blokada(userId, { ifAvailable: true }, zamek => !zamek);
    if (userId !== osoba() || trwaZmiana) return;
    obserwuj();
    if (stanSejfu.relinkRequired) { if (dokad) await rozlaczenie({ userId, otworz: true }); return; }
    if (!stanSejfu.active || stanSejfu.erased) return;
    // Serwer mógł przyjąć zmianę mimo zerwanego połączenia. Pierwsza zwykła synchronizacja domyka ją wtedy sama.
    const byla = niedokonczona, domknieta = Boolean(niedokonczona) && !stanSejfu.started && stanSejfu.codeTag === niedokonczona.kod;
    niedokonczona = stanSejfu.started && !wTrakcie ? { userId, tag: stanSejfu.deviceTag, kod: stanSejfu.startedCode } : null;
    // „Dokończona” dotyczy tylko kodu, który obowiązuje teraz, i nigdy nie stoi obok nowszej rozpoczętej zmiany.
    if (domknieta) zakonczona = byla;
    else if (stanSejfu.started || zakonczona?.kod !== stanSejfu.codeTag) zakonczona = null;
    rysuj();
    // Krok 2 albo 3 z tym samym kodem, który właśnie zaczął działać dzięki innej karcie.
    const otwarta = zmiana, dokonczonaObok = Boolean(otwarta?.kod) && !stanSejfu.started && await zgodny(otwarta.kod);
    if (dokonczonaObok || okno?.dataset.ekran === 'niedokonczona' && !niedokonczona) {
      if (!zakonczona && !dokonczonaObok) { zamknij(); return; }
      if (osoba() === userId && okno && !trwaZmiana && zmiana === otwarta) void ekranZmieniono();
      return;
    }
    if (!dokad || wTrakcie || okno) return;
    if (niedokonczona) { ekranNiedokonczona(); return; }
    zmiana = { userId };
    const biezaca = zmiana;
    if (dokad === 'sprawdz') ekranSprawdzenia();
    else await zacznijZmiane(() => zmiana === biezaca && osoba() === userId);
  }
  /** Czy ten kod jest teraz kodem konta, według zapisu na tym urządzeniu. */
  const zgodny = kod => sejf().checkRecoveryCode(kod).then(x => x === true, () => false);
  /** Najpierw urządzenia czekające na decyzję i termin następnej zmiany. Bez odpowiedzi rozstrzyga sama zmiana. */
  async function zacznijZmiane(aktualne) {
    let dane = null;
    try { dane = await pobierz(aktualne); } catch { /* np. starszy serwer bez tej listy */ }
    if (!aktualne()) return;
    zmiana ??= { userId: osoba() };
    if (dane && niepewne(dane.lista).length) ekranListy(dane, 'Najpierw zdecyduj o każdym urządzeniu, które czeka na potwierdzenie.');
    else if (dane?.zmianaOd > Date.now()) ekranTerminu(dane);
    else ekranHasla();
  }
  /** Po „To nie ja” obecny kod przez 14 dni nie otwiera niczego, a potem tylko pokazuje dane. */
  const wierszKodu = () => !sprawa?.sprzeciw ? ['Obecny kod', 'Działa'] : ['Obecny kod', Date.now() < sprawa.sprzeciw + SPRZECIW ? 'Zatrzymany' : 'Tylko odczyt', true];
  function ekranTerminu(dane) {
    const od = Math.ceil(dane.zmianaOd / MINUTA) * MINUTA;
    pokaz([
      tytul('Kod zmienisz', 'od ' + dzien(od)),
      wiersze([['Następna zmiana', new Date(od).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + godzina(od), true], wierszKodu(), ['Synchronizacja', 'Bez zmian']]),
      uwaga('', dane.limit && dane.limit >= dane.zmianaOd ? 'Kod można zmienić najwyżej 8 razy w ciągu 30 dni.' : 'Bez aktywnego planu PRO kod można zmienić raz na 24 godziny.'),
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Rozumiem', zamknij)])
    ], 'zmiana');
  }
  function ekranHasla() {
    const blad = poleBledu();
    const dalej = guzikZadania('Pokaż nowy kod', 'Sprawdzanie hasła…', blad, async aktualne => {
      if (!haslo.value) { haslo.focus(); throw new Error('Wpisz hasło do konta.'); }
      const { recoveryCode } = await sejf().prepareSyncEpoch(haslo.value);
      if (!aktualne()) return;
      zmiana = { userId: osoba(), haslo: haslo.value, kod: recoveryCode };
      ekranKodu();
    });
    const haslo = poleHasla(() => dalej);
    pokaz([
      krok(1), tytul('Zmień kod', 'odzyskiwania'),
      wiersze([['To urządzenie', 'Pracuje dalej'], ['Pozostałe urządzenia', 'Połączysz ponownie', true], ['Logowania jednorazowe', 'Zakończą się', true], ['Obecny kod', 'Nie otworzy nowych danych', true]]),
      uwaga('Masz kartotekę także na innym urządzeniu?', 'Najpierw otwórz ją tam z internetem i poczekaj na „Wysyłka potwierdzona”.', true),
      pole('Hasło do konta', haslo), blad,
      el('div', { class: 'vilda-auth-actions' }, [dalej, przycisk('Anuluj', zamknij, 'ghost')])
    ], 'zmiana');
  }
  const trescZapisu = () => 'Kod odzyskiwania wagaiwzrost.pl\nPrzygotowany: ' + new Date().toLocaleString('pl-PL') + '\n\n' + zmiana.kod +
    '\n\nTen kod zacznie działać po ostatnim kroku zmiany w aplikacji. Do tego czasu obowiązuje poprzedni.\nTrzymaj go poza urządzeniem z kartoteką. Kto go ma, może otworzyć kartotekę.\n';
  function zapiszKod() {
    const adres = w.URL.createObjectURL(new w.Blob([trescZapisu()], { type: 'text/plain;charset=utf-8' })), odnosnik = el('a', { href: adres, download: 'kod-odzyskiwania-wagaiwzrost.txt' });
    d.body.append(odnosnik);
    odnosnik.click();
    odnosnik.remove();
    w.setTimeout(() => w.URL.revokeObjectURL(adres), 30000);
  }
  /** Na papier idzie sam kod, bez strony pod spodem. */
  function drukujKod() {
    sprzatnijWydruk?.();
    const kartka = el('div', { class: 'vilda-kod-wydruk', text: trescZapisu() });
    const posprzataj = () => { kartka.remove(); sprzatnijWydruk = null; d.documentElement.classList.remove('vilda-kod-drukuje'); };
    d.body.append(kartka);
    d.documentElement.classList.add('vilda-kod-drukuje');
    w.addEventListener('afterprint', posprzataj, { once: true });
    sprzatnijWydruk = posprzataj;
    w.print();
  }
  function ekranKodu() {
    const stanZapisu = el('p', { class: 'vilda-auth-side-note', role: 'status' }), kod = el('code', { text: zmiana.kod });
    pokaz([
      krok(2), tytul('Zapisz', 'nowy kod'),
      el('div', { class: 'vilda-kod-nowy' }, [el('span', { text: 'Nowy kod odzyskiwania' }), kod]),
      el('div', { class: 'vilda-kod-zapis' }, [
        przycisk('Kopiuj', async () => {
          try { await w.navigator.clipboard.writeText(kod.textContent); stanZapisu.textContent = 'Skopiowano. Wklej kod w bezpieczne miejsce.'; }
          catch { w.getSelection()?.selectAllChildren(kod); stanZapisu.textContent = 'Kod jest zaznaczony. Skopiuj go ręcznie.'; }
        }, 'ghost'),
        przycisk('Zapisz do pliku', () => { zapiszKod(); stanZapisu.textContent = 'Sprawdź, czy plik się zapisał, i przenieś go poza to urządzenie.'; }, 'ghost'),
        przycisk('Drukuj', drukujKod, 'ghost')
      ]),
      stanZapisu,
      uwaga('', 'Trzymaj kod poza tym urządzeniem, na przykład w menedżerze haseł albo na wydruku. Kto go ma, może otworzyć kartotekę.'),
      uwaga(!sprawa?.sprzeciw ? 'Obecny kod jeszcze działa.' : Date.now() < sprawa.sprzeciw + SPRZECIW ? 'Obecny kod jest zatrzymany.' : 'Obecny kod tylko pokazuje dane.', 'Zmieni się dopiero po ostatnim kroku.'),
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Kod zapisany, dalej', ekranPotwierdzenia), przycisk('Anuluj', zamknij, 'ghost')])
    ], 'zmiana');
  }
  const bezOdstepow = tekst => tekst.replace(/\s+/g, '');
  function ekranPotwierdzenia() {
    const blad = poleBledu(), kopia = poleKodu(), klucze = el('input', { type: 'checkbox' });
    const dalej = guzikZadania('Zmień kod', 'Zmienianie kodu…', blad, async aktualne => {
      if (bezOdstepow(kopia.value) !== zmiana.kod) { kopia.focus(); throw new Error('To nie jest nowy kod. Wklej cały kod z miejsca, w którym go zapisano.'); }
      await przeprowadz(aktualne, { keepRecoveryPasskeys: klucze.checked });
    });
    pokaz([
      krok(3), tytul('Sprawdź', 'swój zapis'),
      opis('Wklej nowy kod z miejsca, w którym go zapisano.'),
      pole('Zapisany kod', kopia),
      el('label', { class: 'vilda-kod-klucze' }, [klucze, el('span', {}, [el('strong', { text: 'Zachowaj odzyskiwanie kluczem dostępu' }),
        ' Bez zaznaczenia klucze dostępu przestaną odzyskiwać kartotekę. Nie zaznaczaj, jeśli któryś może być na utraconym urządzeniu.'])]),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [dalej, przycisk('Pokaż kod jeszcze raz', ekranKodu, 'ghost')])
    ], 'zmiana');
  }
  /** Jedna próba powtarza się sama, gdy inne urządzenie zapisało dane w tej samej chwili. Okna nie da się w tym czasie zamknąć. */
  async function przeprowadz(aktualne, opcje, dokanczanie) {
    const biezaca = zmiana, nasze = () => osoba() === biezaca.userId, bylaNiedokonczona = niedokonczona || (dokanczanie ? zakonczona : null);
    // Wynik poprzedniej zmiany nie mówi nic o tej.
    if (!dokanczanie) zakonczona = null;
    const pola = [...okno.querySelectorAll('button, input, textarea')].filter(x => !x.disabled);
    let wynik, blad = null, tagPrzed = bylaNiedokonczona?.tag;
    trwaZmiana = true;
    pola.forEach(x => { x.disabled = true; });
    try {
      wynik = await blokada(biezaca.userId, { ifAvailable: true }, async zamek => {
        if (!zamek) throw new Error('Zmiana kodu trwa w innej karcie. Poczekaj na jej koniec.');
        if (!w.VildaSync) await w.VildaSession?.ensureSyncLoaded?.();
        tagPrzed ??= (await sejf().getSyncEpochStatus()).deviceTag;
        if (dokanczanie) biezaca.kod = (await sejf().prepareSyncEpoch(biezaca.haslo, true)).recoveryCode;
        for (let powtorka = false; ; powtorka = true) {
          try { return await w.VildaSync.activateSyncEpoch(biezaca.haslo, biezaca.kod, opcje); }
          catch (x) { if (x?.code !== 'SYNC_EPOCH_CONFLICT' || powtorka) throw x; }
        }
      });
    } catch (x) { blad = x; }
    finally { trwaZmiana = false; }
    if (!nasze()) { zmiana = null; return; }
    let stanSejfu = null, dokonana = !blad;
    if (blad) {
      // Zmianę mogła w tym czasie domknąć zwykła synchronizacja albo inna karta. O tym, który kod działa, mówi zapis w sejfie.
      const pasuje = Boolean(biezaca.kod) && await zgodny(biezaca.kod);
      try { stanSejfu = await sejf().getSyncEpochStatus(); } catch { /* bez tej wiedzy zmiana zostaje do dokończenia */ }
      if (!nasze()) { zmiana = null; return; }
      dokonana = Boolean(stanSejfu) && !stanSejfu.started && (pasuje || Boolean(bylaNiedokonczona) && stanSejfu.codeTag === bylaNiedokonczona.kod);
    }
    pola.forEach(x => { x.disabled = false; });
    if (dokonana) {
      niedokonczona = null;
      sprawa = null;
      rysuj();
      void wyslijZalegle();
      void ekranZmieniono(wynik);
      return;
    }
    if (stanSejfu?.relinkRequired) { zmiana = null; await rozlaczenie({ userId: biezaca.userId, otworz: true }); return; }
    const powod = opisBledu(blad);
    niedokonczona = !stanSejfu ? bylaNiedokonczona || { userId: biezaca.userId } : stanSejfu.started ? { userId: biezaca.userId, tag: stanSejfu.deviceTag, kod: stanSejfu.startedCode } : null;
    zakonczona = null;
    rysuj();
    // Ani dokonana, ani cofnięta: uprawnienia urządzenia wymieniono obok, np. ponownym połączeniem. Nie twierdzimy, który kod działa.
    if (stanSejfu && !stanSejfu.started && tagPrzed && stanSejfu.deviceTag !== tagPrzed) throw new Error('W tym czasie to urządzenie połączono ponownie. Zachowaj oba kody i otwórz zmianę kodu jeszcze raz.');
    if (niedokonczona) { ekranNiedokonczona(dokanczanie || blad?.code === 'BAD_PASSWORD' ? powod : ''); return; }
    // Zmiana jest cofnięta. Zwykły zapis na starym kodzie zamyka drogę jej spóźnionym odpowiedziom.
    void wyslijZalegle();
    if (blad?.code === 'RATE_LIMITED' || blad?.code === 'PRO_REQUIRED') {
      const dane = await pobierz(nasze, blad.remoteCode === 'code_change_limited').catch(() => null);
      if (!nasze()) return;
      if (dane?.zmianaOd > Date.now()) { ekranTerminu(dane); return; }
    }
    if (dokanczanie || !aktualne()) ekranCofnieto(powod); else throw blad;
  }
  /** Zdania na ostatnim ekranie, które są prawdą tylko przy włączonych funkcjach serwera. */
  async function poZmianie(wynik) {
    const [czekanie, wersje] = await Promise.all([
      sejf().recoveryWaits().catch(() => false),
      w.VildaEpochSync.olderVersions(sejf()).then(x => Array.isArray(x.versions) ? x.versions : []).catch(() => [])
    ]);
    // Od najnowszej; bez wyniku chodzi o ostatnią zmianę.
    const zachowana = wersje.find(x => x?.kind === 'code' && (!wynik || x.epoch === wynik.epoch - 1) && liczba(x.until));
    return { czekanie, zachowajDo: zachowana ? zachowana.until : null };
  }
  function przejdz(sekcja) {
    zamknij();
    const adres = 'ustawienia.html#' + sekcja;
    if (typeof w.VildaShell?.navigate === 'function') w.VildaShell.navigate('ustawienia', w.location.hash !== '#/ustawienia', adres);
    else if (d.getElementById(sekcja)) { const cel = d.getElementById(sekcja); cel.open = true; cel.scrollIntoView({ block: 'start' }); cel.querySelector('summary')?.focus({ preventScroll: true }); }
    else { w.VildaSession?.noteAppNavigation?.(); w.location.href = adres; }
  }
  /** Pokazuje wynik od razu. Zdania zależne od serwera dochodzą później, o ile ten ekran jest jeszcze otwarty. */
  async function ekranZmieniono(wynik) {
    const polacz = uwaga('Połącz pozostałe urządzenia kodem QR.', 'Zeskanuje go to urządzenie.'), dopisek = el('div', { role: 'status' });
    zmiana = { userId: osoba() };
    zakonczona = null;
    rysuj();
    pokaz([
      tytul('Kod jest', 'zmieniony'),
      wiersze([['Nowy kod', 'Działa'], ['To urządzenie', 'Pracuje dalej'], ['Pozostałe urządzenia', 'Połącz ponownie', true]]),
      polacz, dopisek,
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Połącz inne urządzenie', () => przejdz('settings-section-login')), przycisk('Przejdź do kartoteki', zamknij, 'ghost')])
    ], 'zmiana');
    const { czekanie, zachowajDo } = await poZmianie(wynik);
    if (!dopisek.isConnected) return;
    if (czekanie) polacz.append(' Wejście samym kodem odzyskiwania oznacza 72 godziny czekania.');
    if (zachowajDo) dopisek.append(uwaga('Poprzedni kod zachowaj do ' + dzien(zachowajDo) + '.', 'Tylko on otworzy wersje kartoteki sprzed zmiany.'));
  }
  function ekranNiedokonczona(komunikat) {
    const blad = poleBledu();
    zmiana = { userId: osoba() };
    if (komunikat) blad.textContent = komunikat;
    const dalej = guzikZadania('Dokończ zmianę', 'Kończenie zmiany…', blad, async aktualne => {
      if (!haslo.value) { haslo.focus(); throw new Error('Wpisz hasło do konta.'); }
      zmiana = { userId: osoba(), haslo: haslo.value };
      await przeprowadz(aktualne, {}, true);
    });
    const haslo = poleHasla(() => dalej);
    pokaz([
      tytul('Zmiana kodu', 'nie jest dokończona'),
      opis('Połączenie przerwało się w trakcie.'),
      wiersze([['Pacjenci i wizyty', 'Są na tym urządzeniu'], ['Wysyłanie i pobieranie', 'Wstrzymane', true]]),
      uwaga('Zachowaj oba kody, poprzedni i nowy.', 'Który działa, okaże się po dokończeniu.', true),
      pole('Hasło do konta', haslo), blad,
      el('div', { class: 'vilda-auth-actions' }, [dalej, przycisk('Zrobię to później', zamknij, 'ghost')])
    ], 'niedokonczona');
  }
  function ekranCofnieto(powod) {
    const blad = poleBledu();
    pokaz([
      tytul('Kod nie został', 'zmieniony'),
      wiersze([wierszKodu(), ['Nowy kod', 'Nie działa', true], ['Synchronizacja', 'Bez zmian']]),
      uwaga('', powod), blad,
      el('div', { class: 'vilda-auth-actions' }, [guzikZadania('Spróbuj ponownie', 'Sprawdzanie…', blad, zacznijZmiane), przycisk('Zamknij', zamknij, 'ghost')])
    ], 'zmiana');
  }
  function ekranSprawdzenia() {
    const blad = poleBledu(), kopia = poleKodu(), wynik = el('div', { role: 'status' });
    kopia.addEventListener('input', () => { if (wynik.childElementCount) { wynik.replaceChildren(); guziki.replaceChildren(...przed); } });
    const sprawdzenie = guzikZadania('Sprawdź kod', 'Sprawdzanie…', blad, async aktualne => {
      wynik.replaceChildren();
      const zgodny = await sejf().checkRecoveryCode(bezOdstepow(kopia.value));
      if (!aktualne()) return;
      if (zgodny === null) throw new Error('To urządzenie nie zna obecnego kodu, więc nie może go sprawdzić.');
      if (!zgodny) throw new Error('To nie jest obecny kod tego konta. Poszukaj nowszego zapisu albo zmień kod.');
      const zatrzymany = sprawa?.sprzeciw;
      wynik.replaceChildren(zatrzymany
        ? uwaga('Kod się zgadza, ale ' + (Date.now() < zatrzymany + SPRZECIW ? 'jest zatrzymany.' : 'tylko pokazuje dane.'), 'Po „To nie ja” trzeba go zmienić.', true)
        : uwaga('Kod się zgadza.', 'Zadziała, o ile nie zmieniono go później na innym urządzeniu.'));
      const gotowe = przycisk('Gotowe', zamknij);
      guziki.replaceChildren(gotowe, nowy);
      gotowe.focus({ preventScroll: true });
    });
    const nowy = guzikZadania('Zmień kod', 'Sprawdzanie…', blad, zacznijZmiane, 'ghost'), przed = [sprawdzenie, przycisk('Zamknij', zamknij, 'ghost')];
    const guziki = el('div', { class: 'vilda-auth-actions' }, przed);
    pokaz([
      tytul('Sprawdź', 'zapisany kod'),
      opis('Kod sprawdza to urządzenie. Nic nie jest wysyłane.'),
      pole('Zapisany kod', kopia), wynik, blad,
      guziki
    ], 'zmiana');
  }
  // Zmiana dokończona albo zaczęta w innej karcie.
  w.addEventListener('storage', zdarzenie => { if (osoba() && zdarzenie.key === 'vilda-sync-v4:' + osoba()) void zmianaKodu({ userId: osoba() }); });
  w.addEventListener('vilda:sync-epoch-required', () => { if (niedokonczona || zmiana?.kod) void zmianaKodu({ userId: osoba() }); });

  // ---- Starsze wersje kartoteki ----------------------------------------------------------------------------------
  /* P-STARSZE-WERSJE. Oglądanie i porównanie niczego nie zapisują. Wybrane dane wracają jako nowe zmiany, po zapisaniu kopii obecnej
     kartoteki. Odszyfrowana wersja jest tylko w pamięci otwartego okna i znika z jego zamknięciem albo z blokadą konta. */
  const ODMIANY = { karta: ['karta', 'karty', 'kart'], wizyta: ['wizyta', 'wizyty', 'wizyt'], notatka: ['notatka', 'notatki', 'notatek'], rok: ['rok', 'lata', 'lat'], miesiac: ['miesiąc', 'miesiące', 'miesięcy'] };
  function ile(n, slowo) {
    const [jedna, kilka, wiele] = ODMIANY[slowo];
    return n + ' ' + (n === 1 ? jedna : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? kilka : wiele);
  }
  const kalendarz = czas => new Date(czas - new Date(czas).getTimezoneOffset() * MINUTA).toISOString().slice(0, 10);
  function zastapiona(czas) {
    const dnia = kalendarz(czas), dzis = Date.now();
    return (dnia === kalendarz(dzis) ? 'dziś' : dnia === kalendarz(dzis - DOBA) ? 'wczoraj' : dzien(czas)) + ', ' + godzina(czas);
  }
  /** Data wizyty: rok tylko wtedy, gdy nie jest bieżący. */
  function dataWizyty(iso) {
    if (!/^\d{4}-\d\d-\d\d$/.test(iso || '')) return 'bez daty';
    const [rok, miesiac, dnia] = iso.split('-').map(Number);
    return new Date(rok, miesiac - 1, dnia).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', ...(rok !== new Date().getFullYear() && { year: 'numeric' }) });
  }
  const nazwaWersji = x => x.kind === 'last' || !liczba(x.replacedAt) ? 'tuż przed obecną' : 'do ' + zastapiona(x.replacedAt);
  const wielka = tekst => tekst.charAt(0).toUpperCase() + tekst.slice(1);
  const megabajty = n => n < 100000 ? 'poniżej 0,1 MB' : (n / 1e6).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' MB';
  const dzial = tekst => el('h3', { class: 'vilda-kod-dzial', text: tekst });
  const malyGuzik = (tekst, dzialanie, opisany) => { const guzik = przycisk(tekst, dzialanie, 'ghost vilda-auth-btn-small'); if (opisany) guzik.setAttribute('aria-describedby', opisany); return guzik; };
  const maPro = () => { try { return typeof w.VildaProAccess?.hasAccess !== 'function' || w.VildaProAccess.hasAccess() === true; } catch { return false; } };
  /** Plan jest właśnie potwierdzany: chwilę później odpowiedź może być inna, więc niczego nie obiecujemy. */
  const planNieznany = () => { try { return !maPro() && w.VildaProAccess?.getDisplayState?.() === 'unknown'; } catch { return false; } };
  /** Powód, dla którego to urządzenie tylko ogląda, albo ''. */
  function tylkoOgladanie() {
    if (!w.VildaEpochSync.publicationAllowed(sejf())) return 'To urządzenie ma dostęp tylko do odczytu, więc nie może przywracać danych.';
    if (planNieznany()) return 'Aplikacja sprawdza jeszcze Twój plan. Otwórz tę wersję ponownie za chwilę.';
    return tryb() === 'chmura' && !maPro() ? 'Plan PRO jest nieaktywny, a to konto nie zapisuje kartoteki na tym komputerze. Przywrócone dane nie miałyby gdzie zostać.' : '';
  }

  /** Woła vilda_epoch_sync.js po wybraniu „Pokaż starsze wersje” w Ustawieniach. */
  async function starszeWersje({ userId }) {
    if (!osoba() || userId !== osoba() || trwaZmiana || okno || tryb() === 'jednorazowo') return;
    let stanSejfu;
    try { stanSejfu = await sejf().getSyncEpochStatus(); } catch { return; }
    if (userId !== osoba() || okno) return;
    obserwuj();
    if (stanSejfu.relinkRequired) { await rozlaczenie({ userId, otworz: true }); return; }
    if (stanSejfu.started) { await zmianaKodu({ userId, krok: 'zmien' }); return; }
    if (!stanSejfu.active || stanSejfu.erased) return;
    await pokazListe();
  }
  const zamknijWersje = () => przycisk('Zamknij', zamknij, 'ghost');
  /** Ekran na czas pobierania. Zwraca warunek: to okno nadal czeka na ten sam wynik. */
  function czekaj(dalszy, poczatek, akcent, tekst) {
    starsze?.przerwanie?.abort();
    const userId = osoba(), biezace = starsze = { ...dalszy, userId };
    pokaz([tytul(poczatek, akcent), el('p', { class: 'vilda-auth-subtitle', role: 'status', text: tekst }), el('div', { class: 'vilda-auth-actions' }, [zamknijWersje()])], 'starsze');
    return () => starsze === biezace && osoba() === userId && okno?.dataset.ekran === 'starsze';
  }
  async function pokazListe(komunikat) {
    const aktualne = czekaj({}, 'Starsze wersje', 'kartoteki', 'Pobieranie listy…');
    let odpowiedz;
    try { odpowiedz = await w.VildaEpochSync.olderVersions(sejf()); }
    catch (x) { if (aktualne()) ekranBezWersji(x, () => pokazListe()); return; }
    if (aktualne()) ekranWersji(odpowiedz, komunikat);
  }
  function ekranWersji(odpowiedz, komunikat) {
    const wersje = (Array.isArray(odpowiedz.versions) ? odpowiedz.versions : []).filter(x => liczba(x?.epoch) && liczba(x.sequence) && typeof x.digest === 'string' && x.epoch <= odpowiedz.currentEpoch);
    const koperta = x => (Array.isArray(odpowiedz.capsules) ? odpowiedz.capsules : []).find(y => y?.epoch === x.epoch)?.recoveryCapsule || '';
    const obecne = wersje.filter(x => x.epoch === odpowiedz.currentEpoch), wszystkieDawne = wersje.filter(x => x.epoch !== odpowiedz.currentEpoch), dawne = wszystkieDawne.filter(koperta);
    const blad = poleBledu();
    if (komunikat) blad.textContent = komunikat;
    const wiersz = (x, i, dawna) => {
      const id = 'vilda-kod-wersja-' + (dawna ? 'd' : 'o') + i;
      return el('li', {}, [
        el('p', { id }, [el('strong', { text: wielka(nazwaWersji(x)) }),
          (liczba(x.until) ? 'Zachowana do ' + dzien(x.until) : 'Zniknie przy następnym zapisie') + (liczba(x.size) ? ', ' + megabajty(x.size) : ''),
          dawna ? el('span', { text: 'Potrzebny poprzedni kod' }) : null]),
        el('div', {}, [malyGuzik('Zobacz', () => { if (dawna) ekranPoprzedniegoKodu(x, koperta(x)); else void otworzWersje(x); }, id)])
      ]);
    };
    pokaz([
      tytul('Starsze wersje', 'kartoteki'),
      opis(wersje.length ? 'Gdy coś zostało usunięte lub zmienione przez pomyłkę. Samo oglądanie niczego nie zmienia.' : 'Serwer nie ma jeszcze żadnej starszej wersji. Pojawią się po kolejnych zapisach.'),
      obecne.length ? el('ul', { class: 'vilda-kod-lista' }, obecne.map((x, i) => wiersz(x, i))) : null,
      ...(dawne.length ? [dzial('Sprzed zmiany kodu'), el('ul', { class: 'vilda-kod-lista' }, dawne.map((x, i) => wiersz(x, i, true)))] : []),
      dawne.length < wszystkieDawne.length ? uwaga('', 'Części wersji sprzed zmiany kodu nie można stąd otworzyć.') : null,
      blad,
      el('div', { class: 'vilda-auth-actions' }, [zamknijWersje()])
    ], 'starsze');
  }
  function ekranPoprzedniegoKodu(wersja, koperta, komunikat) {
    const blad = poleBledu(), kod = poleKodu();
    if (komunikat) blad.textContent = komunikat;
    pokaz([
      tytul('Wpisz', 'poprzedni kod'),
      opis('Ta wersja jest sprzed zmiany kodu. Otworzy ją tylko kod, który działał wcześniej.'),
      pole('Poprzedni kod odzyskiwania', kod),
      uwaga('', 'Kod sprawdza to urządzenie. Hasło ani nowy kod nie otworzą tej wersji.'), blad,
      el('div', { class: 'vilda-auth-actions' }, [
        przycisk('Otwórz wersję', () => {
          if (!kod.value.trim()) { blad.textContent = 'Wpisz poprzedni kod.'; kod.focus(); return; }
          void otworzWersje(wersja, { code: bezOdstepow(kod.value), capsule: koperta });
        }),
        przycisk('Wstecz', () => { void pokazListe(); }, 'ghost')
      ])
    ], 'starsze');
  }
  async function otworzWersje(wersja, poprzedni) {
    const przerwanie = new AbortController();
    const aktualne = czekaj({ wersja, przerwanie }, 'Wersja', nazwaWersji(wersja), 'Pobieranie i porównywanie z obecną kartoteką…'), postep = okno.querySelector('[role=status]');
    try {
      // Najpierw zmiany z innych urządzeń, żeby nowa wizyta nie wyglądała na usuniętą. Samo pobranie nie kasuje żadnej wersji.
      let niepelne = true;
      if (w.VildaSyncIntegration?.isSyncEnabled?.() !== false) {
        try { if (!w.VildaSync) await w.VildaSession?.ensureSyncLoaded?.(); await w.VildaSync.syncPull(); niepelne = false; } catch { /* porównanie pokaże ostrzeżenie */ }
        if (!aktualne()) return;
      }
      try { await w.VildaProAccess?.waitForRenewal?.(); } catch { /* plan sprawdza każdy ekran */ }
      if (!aktualne()) return;
      const dane = await w.VildaEpochSync.readOlderVersion(sejf(), wersja, poprzedni);
      if (!aktualne()) return;
      const wynik = await sejf().compareOlderVersion(dane, { signal: przerwanie.signal, onProgress: (ktora, razem) => { if (razem > 50 && ktora % 10 === 0 && aktualne()) postep.textContent = 'Porównywanie kart: ' + ktora + ' z ' + razem + '…'; } });
      if (!aktualne()) return;
      starsze = { userId: osoba(), wersja, dane, wynik, niepelne, wybor: new Map(), obejrzane: new Set() };
      ekranPorownania();
    } catch (x) {
      if (!aktualne()) return;
      if (x?.code === 'SYNC_PREVIOUS_CODE_OTHER' || x?.code === 'SYNC_RECOVERY_INVALID') { ekranPoprzedniegoKodu(wersja, poprzedni?.capsule, opisBledu(x)); return; }
      if (x?.remoteCode === 'version_not_found') { void pokazListe('Tej wersji już nie ma na serwerze. Wybierz inną.'); return; }
      ekranBezWersji(x, () => otworzWersje(wersja, poprzedni));
    }
  }
  function ekranBezWersji(x, ponow) {
    const siec = x?.name === 'AbortError' || x instanceof TypeError || x?.code === 'TIMEOUT';
    pokaz([
      tytul('Nie można teraz', 'odczytać wersji'),
      opis('Obecna kartoteka działa bez zmian.'),
      wiersze([['Pacjenci i wizyty', tryb() === 'trwale' ? 'Są na tym urządzeniu' : 'Bez zmian'], ['Starsze wersje', 'Chwilowo niedostępne', true]]),
      uwaga('', siec ? 'Brak odpowiedzi serwera. Sprawdź internet i spróbuj ponownie.' : x?.httpStatus || !x?.message ? 'Spróbuj za kilka minut. Jeśli to się powtarza, napisz do nas.' : opisBledu(x)),
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Spróbuj ponownie', () => { void ponow(); }), zamknijWersje()])
    ], 'starsze');
  }

  // Treść wizyty: pola opisane po polsku, a reszta pod nazwą, pod którą jest zapisana.
  const POLA = new Map([['user.weight', 'Masa ciała'], ['user.height', 'Wzrost'], ['name', 'Imię i nazwisko'], ['user.firstName', 'Imię'], ['user.lastName', 'Nazwisko'], ['visitTitle', 'Tytuł wizyty'],
    ['visit.clinicalDateISO', 'Data wizyty'], ['user.measuredAtISO', 'Data pomiaru'], ['user.dobISO', 'Data urodzenia'], ['user.sex', 'Płeć'], ['user.age', 'Wiek, lata'], ['user.ageMonths', 'Wiek, dodatkowe miesiące'],
    ['user.waist', 'Obwód talii'], ['user.hip', 'Obwód bioder'], ['user.tannerStage', 'Stopień Tannera'], ['bp.systolic', 'Ciśnienie skurczowe'], ['bp.diastolic', 'Ciśnienie rozkurczowe'], ['bp.heartRate', 'Tętno'],
    ['advanced.boneAgeYears', 'Wiek kostny, lata'], ['advanced.motherHeight', 'Wzrost matki'], ['advanced.fatherHeight', 'Wzrost ojca'],
    // Notatka.
    ['category', 'Rodzaj'], ['medication.name', 'Lek'], ['medication.action', 'Leczenie'], ['medication.dose', 'Dawka'], ['medication.doseNum', 'Dawka, liczba'], ['medication.doseUnit', 'Dawka, jednostka'], ['medication.freq', 'Jak często'], ['medication.previousDose', 'Poprzednia dawka'],
    ['labResult.test', 'Badanie'], ['labResult.value', 'Wynik'], ['labResult.valueNum', 'Wynik, liczba'], ['labResult.unit', 'Jednostka'], ['labResult.norm', 'Norma'], ['igf1.value', 'IGF-1'], ['igf1.unit', 'IGF-1, jednostka'],
    ['dueDateISO', 'Termin'], ['dueTime', 'Godzina'], ['durationMin', 'Czas trwania'], ['completedAtISO', 'Wykonano'], ['noShowAtISO', 'Nieobecność'], ['externalName', 'Osoba spoza bazy'], ['procedureType', 'Procedura'], ['waitlistPriority', 'Pilność'], ['recheckDays', 'Kontrola za, dni'],
    ['seriesRule.stepDays', 'Powtarzanie co, dni'], ['seriesRule.horizonMonths', 'Powtarzanie przez, miesiące'], ['seriesRule.anchorISO', 'Powtarzanie od'], ['seriesRule.time', 'Powtarzanie, godzina'], ['seriesRule.durationMin', 'Powtarzanie, czas trwania']]);
  const JEDNOSTKI = { 'user.weight': 'kg', 'user.height': 'cm', 'user.waist': 'cm', 'user.hip': 'cm', 'advanced.motherHeight': 'cm', 'advanced.fatherHeight': 'cm', 'bp.systolic': 'mmHg', 'bp.diastolic': 'mmHg', 'bp.heartRate': '/min', durationMin: 'min', 'seriesRule.durationMin': 'min' };
  const ZNACZENIA = { category: { followup: 'Kontrola', observation: 'Obserwacja', treatment: 'Leczenie', 'wynik-badania': 'Badanie', 'wynik-klirens': 'Klirens', procedura: 'Procedura', absence: 'Nieobecność', 'gh-therapy': 'Terapia GH', 'reminder-contact': 'Kontakt z pacjentem', 'reminder-exam': 'Organizacja badania', 'reminder-task': 'Sprawa do wykonania', 'reminder-other': 'Inne' },
    'medication.action': { start: 'rozpoczęcie', change: 'zmiana', stop: 'zakończenie' }, waitlistPriority: { urgent: 'pilne', normal: 'zwykłe' } };
  const TECHNICZNE = /^(_|timestampISO|removedMeasurements|visitContext\.|treatmentContext\.(schemaVersion|version|kind|id)$|treatmentContext\..*(\.id|diagnosisIds\[\d+\])$|treatmentContext\..*visitContext\.|labResult\.\w+\.(schemaVersion|kind)$|visit\.(?!clinicalDateISO)|.*easurementUid$)/;
  function tresc(payload) {
    const pola = new Map();
    const dodaj = (sciezka, x) => {
      if (TECHNICZNE.test(sciezka) || x == null || x === '') return;
      if (typeof x === 'object') { for (const [k, y] of Object.entries(x)) dodaj(sciezka + (Array.isArray(x) ? '[' + (Number(k) + 1) + ']' : '.' + k), y); return; }
      pola.set(sciezka, x);
    };
    for (const [k, x] of Object.entries(payload || {})) dodaj(k, x);
    // Te same dwie liczby zapisane drugi raz.
    for (const [kopia, zrodlo] of [['advanced.data.currentHeight', 'user.height'], ['advanced.data.currentWeight', 'user.weight']]) if (pola.get(kopia) === pola.get(zrodlo)) pola.delete(kopia);
    return pola;
  }
  function wartosc(sciezka, x) {
    if (x === undefined) return 'brak';
    if (typeof x === 'boolean') return x ? 'tak' : 'nie';
    if (/ISO$/.test(sciezka) && /^\d{4}-\d\d-\d\d$/.test(x)) return x.split('-').reverse().join('.');
    if (sciezka === 'dueDateISO') return x.slice(0, 10).split('-').reverse().join('.');
    if (sciezka === 'completedAtISO' || sciezka === 'noShowAtISO') return kalendarz(Date.parse(x)).split('-').reverse().join('.') + ', ' + godzina(Date.parse(x));
    if (ZNACZENIA[sciezka]?.[x]) return ZNACZENIA[sciezka][x];
    if (sciezka === 'user.sex') return x === 'M' ? 'męska' : x === 'F' || x === 'K' ? 'żeńska' : String(x);
    return (typeof x === 'number' ? String(x).replace('.', ',') : String(x)) + (JEDNOSTKI[sciezka] ? ' ' + JEDNOSTKI[sciezka] : '');
  }
  const nazwane = sciezki => [...POLA.keys()].filter(x => sciezki.has(x)), pozostale = sciezki => [...sciezki].filter(x => !POLA.has(x));
  /** Zwijana część z długą listą pól; rysowana dopiero po otwarciu. */
  function zwiniete(napis, buduj) {
    const calosc = el('details', { class: 'vilda-kod-bez-kamery' }, [el('summary', { text: napis })]);
    calosc.addEventListener('toggle', () => { if (calosc.open && calosc.childElementCount === 1) calosc.append(buduj()); });
    return calosc;
  }
  function tabela(sciezki, obecna, zWersji) {
    const komorka = (tekst, cechy) => el('td', { text: tekst, ...cechy });
    return el('table', { class: 'vilda-kod-porownanie' }, [
      el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', 'aria-label': 'Pole' }), el('th', { scope: 'col', text: 'Obecna' }), el('th', { scope: 'col', text: 'Z tej wersji' })])]),
      el('tbody', {}, sciezki.map(x => el('tr', obecna.get(x) !== zWersji.get(x) ? { class: 'vilda-kod-inne' } : {}, [el('th', { scope: 'row', text: POLA.get(x) || x }), komorka(wartosc(x, obecna.get(x))), komorka(wartosc(x, zWersji.get(x)))])))
    ]);
  }
  function widokWizyty(payload) {
    const pola = tresc(payload), sciezki = new Set(pola.keys()), inne = pozostale(sciezki);
    return [wiersze(nazwane(sciezki).map(x => [POLA.get(x), wartosc(x, pola.get(x))])),
      inne.length ? zwiniete('Pozostałe zapisane pola (' + inne.length + ')', () => wiersze(inne.map(x => [x, wartosc(x, pola.get(x))]))) : null];
  }
  const nazwaNotatki = x => (x.title ? 'Notatka „' + x.title + '”' : 'Notatka') + (x.date ? ', ' + dataWizyty(x.date) : '');

  const uwagaDoPrzeniesionej = x => x.fixed === 'trash' ? 'Nowsza treść jest w Koszu zapisów, przywróć ją stamtąd' : 'Karta jest połączona z inną' + (x.target ? ' (' + x.target + ')' : '') + '. Sprawdź jej Kosz zapisów';
  function wrocDoPorownania(klucz) {
    const miejsce = starsze.przewiniecie || 0;
    ekranPorownania();
    okno.scrollTop = miejsce;
    [...okno.querySelectorAll('[data-klucz]')].find(x => x.dataset.klucz === klucz)?.focus({ preventScroll: true });
  }
  function ekranPorownania() {
    const { wersja, wynik, wybor, obejrzane } = starsze, odczyt = tylkoOgladanie(), nazwa = nazwaWersji(wersja);
    const usuniete = [
      ...wynik.cards.map(x => ({ klucz: 'k' + x.patientId, rodzaj: 'cards', x, osoba: x.name || 'Karta bez nazwiska', opis: ['Cała karta: ' + ile(x.visits.length, 'wizyta') + (x.notes.length ? ', ' + ile(x.notes.length, 'notatka') : ''), x.similar ? 'W kartotece jest inna karta o tym nazwisku' : ''] })),
      ...wynik.visits.map(x => ({ klucz: 'w' + x.patientId + '/' + x.visitId, rodzaj: 'visits', x, osoba: x.name, stala: Boolean(x.fixed), opis: ['1 wizyta, ' + dataWizyty(x.date),
        x.fixed ? uwagaDoPrzeniesionej(x) : x.newer ? 'Nowsza treść z Kosza zostanie w jej historii' : '', x.sameDay ? 'W karcie jest inna wizyta z tego dnia' : ''] })),
      ...wynik.notes.map(x => ({ klucz: 'n' + x.id, rodzaj: 'notes', x, osoba: x.name, stala: Boolean(x.fixed), opis: [nazwaNotatki(x), x.fixed ? 'Karta jest połączona z inną' + (x.target ? ' (' + x.target + ')' : '') + '. Tej notatki nie ma w Koszu, skopiuj jej treść z podglądu' : ''] }))
    ];
    const zmienione = [
      ...wynik.changed.map(x => ({ klucz: 'z' + x.patientId + '/' + x.visitId, rodzaj: 'changed', x, osoba: x.name, stala: Boolean(x.fixed), opis: ['1 wizyta, ' + dataWizyty(x.date), x.fixed ? 'Tylko do obejrzenia' : ''] })),
      ...wynik.changedNotes.map(x => ({ klucz: 'm' + x.id, rodzaj: 'changedNotes', x, osoba: x.name, stala: true, opis: [nazwaNotatki({ ...x.then, date: x.date }), 'Tylko do obejrzenia'] })),
      ...wynik.details.map(x => ({ klucz: 'o' + x.patientId, x, osoba: x.name || x.then, stala: true, bezPodgladu: true, opis: ['Dane osobowe pacjenta', x.then && x.then !== x.name ? 'W tej wersji: ' + x.then : 'Zmienione, tylko do wiadomości'] }))
    ];
    const doPrzywrocenia = usuniete.filter(p => !p.stala);
    const liczby = wiersze([wynik.plans ? ['Zmienione plany opieki', wynik.plans + ', bez porównania'] : null, wynik.same ? ['Bez zmian', ile(wynik.same, 'karta')] : null, wynik.added ? ['Dodane później', ile(wynik.added, 'karta') + (odczyt ? '' : wynik.added === 1 ? ', zostanie' : ', zostaną')] : null,
      wynik.unreadable ? ['Nie udało się porównać', ile(wynik.unreadable, 'karta'), true] : null]);
    const zakres = uwaga('', 'Porównujemy karty, wizyty i notatki pacjentów. Notatnika, list pacjentów i terminów spoza kart tu nie ma.');
    const ostrzezenie = starsze.niepelne ? uwaga('Nie pobrano zmian z innych urządzeń.', 'Część danych może być na nich nadal, choć tu wygląda na usuniętą.', true) : null;
    if (!usuniete.length && !zmienione.length) {
      pokaz([
        tytul('Nie ma nic', 'do przywrócenia'),
        opis((wynik.unreadable ? 'W pozostałych kartach nic nie zginęło: wizyty i notatki pacjentów z wersji ' : 'Karty, wizyty i notatki pacjentów z wersji ') + nazwa + ' są w obecnej kartotece.'), ostrzezenie, liczby, zakres,
        uwaga('', 'Szukasz czegoś usuniętego wcześniej? Sprawdź starszą wersję. Pojedyncze wizyty mogą też być w Koszu zapisów.'),
        el('div', { class: 'vilda-auth-actions' }, [przycisk('Inna wersja', () => { void pokazListe(); }), przycisk('Kosz zapisów', () => przejdz('settings-section-backup'), 'ghost')])
      ], 'starsze');
      return;
    }
    const dalej = przycisk('Dalej', ekranPrzywracania), odswiez = () => { dalej.disabled = !wybor.size; dalej.textContent = wybor.size ? 'Dalej, wybrane: ' + wybor.size : 'Zaznacz, co ma wrócić'; };
    let numer = 0;
    const wiersz = (p, porownaj) => {
      const id = 'vilda-kod-dane-' + ++numer, napisy = el('span', { id }, [el('strong', { text: p.osoba }), ...p.opis.filter(Boolean).map(t => el('span', { text: t }))]);
      const otworz = () => { starsze.przewiniecie = okno.scrollTop; if (porownaj) ekranRoznicy(p); else ekranPodgladu(p); };
      if (p.bezPodgladu) return el('li', {}, [el('p', {}, [napisy])]);
      const guzik = malyGuzik(porownaj ? 'Porównaj' : 'Zobacz', otworz, id);
      guzik.dataset.klucz = p.klucz;
      if (odczyt || p.stala) return el('li', {}, [el('p', {}, [napisy]), el('div', {}, [guzik])]);
      const znacznik = el('input', { type: 'checkbox' });
      znacznik.checked = wybor.has(p.klucz);
      znacznik.addEventListener('change', () => {
        // Starszej treści nie wybiera się w ciemno.
        if (znacznik.checked && porownaj && !obejrzane.has(p.klucz)) { znacznik.checked = false; otworz(); return; }
        if (znacznik.checked) wybor.set(p.klucz, p); else wybor.delete(p.klucz);
        odswiez();
      });
      return el('li', {}, [el('label', { class: 'vilda-kod-klucze' }, [znacznik, napisy]), el('div', {}, [guzik])]);
    };
    const lista = (pozycje, porownaj) => el('ul', { class: 'vilda-kod-lista' }, pozycje.map(p => wiersz(p, porownaj)));
    odswiez();
    pokaz([
      ...(odczyt ? [tytul('Tu możesz tylko', 'oglądać'), opis(odczyt)] : [tytul('Wersja', nazwa), opis('Porównanie z obecną kartoteką. Zaznacz, co ma wrócić.')]),
      ostrzezenie,
      ...(usuniete.length ? [dzial('Usunięte później'), lista(usuniete)] : []),
      !odczyt && doPrzywrocenia.length > 3 ? przycisk('Zaznacz wszystkie usunięte', () => { doPrzywrocenia.forEach(p => wybor.set(p.klucz, p)); starsze.przewiniecie = okno.scrollTop; wrocDoPorownania(''); }, 'ghost vilda-auth-btn-subtle') : null,
      ...(zmienione.length ? [dzial('Zmienione później'), lista(zmienione, true)] : []),
      liczby, zakres,
      odczyt && !planNieznany() ? uwaga('', w.VildaEpochSync.publicationAllowed(sejf()) ? 'Po włączeniu PRO otwórz tę wersję jeszcze raz i przywróć dane.' : 'Otwórz tę samą wersję na urządzeniu z pełnymi prawami i tam przywróć dane.') : null,
      el('div', { class: 'vilda-auth-actions' }, [odczyt ? null : dalej, przycisk('Inna wersja', () => { void pokazListe(); }, 'ghost')])
    ], 'starsze');
  }
  function ekranPodgladu({ klucz, rodzaj, x, osoba: kto }) {
    const notatka = n => el('div', {}, [el('p', { class: 'vilda-kod-tresc', text: n.category === 'care-plan' ? 'Plan opieki. Jego treść zobaczysz po przywróceniu.' : n.body || 'Bez treści.' }),
      ...(n.category !== 'care-plan' && tresc(n.data).size ? widokWizyty(n.data) : [])]);
    pokaz([
      rodzaj === 'cards' ? tytul(kto, 'cała karta') : tytul(kto, rodzaj === 'visits' ? dataWizyty(x.date) : x.title || 'notatka'),
      opis('Tak wyglądały te dane w wersji ' + nazwaWersji(starsze.wersja) + '.'),
      ...(rodzaj === 'cards' ? [
        ...x.visits.map(y => zwiniete('Wizyta, ' + dataWizyty(y.date), () => el('div', {}, widokWizyty(y.payload)))),
        ...x.notes.map(y => zwiniete(nazwaNotatki(y), () => notatka(y)))
      ] : rodzaj === 'visits' ? widokWizyty(x.payload) : [notatka(x)]),
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Wstecz', () => wrocDoPorownania(klucz), 'ghost')])
    ], 'starsze');
  }
  function ekranRoznicy(p) {
    const { x, klucz } = p, wstecz = przycisk('Wstecz', () => wrocDoPorownania(klucz), 'ghost');
    if (p.rodzaj === 'changedNotes') {
      const inne = ['title', 'body', 'date', 'age'].every(y => x.now[y] === x.then[y]), innyWiek = x.now.age !== x.then.age;
      const wiek = n => typeof n !== 'number' ? 'nie podano' : [n >= 12 ? ile(Math.floor(n / 12), 'rok') : '', n % 12 || !n ? ile(n % 12, 'miesiac') : ''].filter(Boolean).join(' i ');
      const strona = (nazwa, n) => [dzial(nazwa), n.date ? opis('Data: ' + dataWizyty(n.date)) : null, innyWiek ? opis('Wiek pacjenta: ' + wiek(n.age)) : null, n.title ? el('p', { class: 'vilda-kod-tresc' }, [el('strong', { text: n.title })]) : null, el('p', { class: 'vilda-kod-tresc', text: n.body || 'Bez treści.' })];
      const dane = [x.now, x.then].map(n => tresc({ ...n.data, category: n.category })), pola = new Set([...dane[0].keys(), ...dane[1].keys()].filter(y => dane[0].get(y) !== dane[1].get(y)));
      const glowne = nazwane(pola), reszta = pozostale(pola);
      pokaz([tytul(x.name, 'notatka'),
        ...(inne ? [opis('Tytuł, treść i data są takie same.'), ...strona('Notatka', x.now)] : [...strona('Obecna', x.now), ...strona('Z tej wersji', x.then)]),
        inne && !pola.size ? opis('Różnią się tylko powiązania tej notatki, na przykład z wizytą.') : null,
        glowne.length ? dzial('Różnice') : null, glowne.length ? tabela(glowne, ...dane) : null,
        reszta.length ? zwiniete('Pozostałe różnice (' + reszta.length + ')', () => tabela(reszta, ...dane)) : null,
        uwaga('', 'Notatek nie da się tędy podmienić. Potrzebny fragment możesz skopiować do nowej notatki.'),
        el('div', { class: 'vilda-auth-actions' }, [wstecz])], 'starsze');
      return;
    }
    const obecna = tresc(x.now), zWersji = tresc(x.then), wszystkie = new Set([...obecna.keys(), ...zWersji.keys()]);
    const rozne = new Set([...wszystkie].filter(y => obecna.get(y) !== zWersji.get(y))), glowne = nazwane(new Set([...rozne, ...['user.weight', 'user.height'].filter(y => wszystkie.has(y))])), inne = pozostale(rozne);
    starsze.obejrzane.add(klucz);
    const tylko = tylkoOgladanie() || p.stala;
    const opcja = (nazwa, tekst, zaznaczona) => {
      const pole1 = el('input', { type: 'radio', name: 'vilda-kod-tresc' });
      pole1.checked = zaznaczona;
      return [pole1, el('label', { class: 'vilda-kod-klucze' }, [pole1, el('span', {}, [el('strong', { text: nazwa }), tekst])])];
    };
    const [, zostaw] = opcja('Obecna', 'Nic się nie zmieni.', !starsze.wybor.has(klucz)), [starsza, przywroc] = opcja('Z tej wersji', 'Obecna treść zostanie w historii tej wizyty.', starsze.wybor.has(klucz));
    pokaz([
      tytul(x.name, dataWizyty(x.date)),
      opis(tylko ? 'Ta wizyta była później zmieniona.' : 'Ta wizyta była później zmieniona. Która treść ma obowiązywać?'),
      tabela(glowne, obecna, zWersji),
      inne.length ? zwiniete('Pozostałe różnice (' + inne.length + ')', () => tabela(inne, obecna, zWersji)) : null,
      p.stala ? uwaga('', x.fixed === 'conflict' ? 'Ta wizyta ma nierozstrzygnięte korekty. Najpierw porównaj je w Gabinecie.' : x.fixed === 'moved' ? 'Ta karta jest teraz połączona z inną. Popraw wizytę w połączonej karcie na podstawie tego porównania.' : x.fixed === 'pending' ? 'Aplikacja sprawdza jeszcze Twój plan. Otwórz tę wersję ponownie za chwilę.' : 'Tej treści nie da się przywrócić automatycznie. Popraw wizytę ręcznie na podstawie tego porównania.') : null,
      ...(tylko ? [] : [el('div', { class: 'vilda-kod-wybor', role: 'radiogroup', 'aria-label': 'Obowiązująca treść wizyty' }, [zostaw, przywroc])]),
      el('div', { class: 'vilda-auth-actions' }, [
        tylko ? null : przycisk('Zapisz wybór', () => { if (starsza.checked) starsze.wybor.set(klucz, p); else starsze.wybor.delete(klucz); wrocDoPorownania(klucz); }), wstecz
      ])
    ], 'starsze');
  }
  const wierszeWyniku = x => [x.cards ? ['Karty pacjentów', String(x.cards)] : null, x.visits ? ['Pojedyncze wizyty', String(x.visits)] : null, x.changed ? ['Starsza treść wizyty', String(x.changed)] : null, x.notes ? ['Notatki', String(x.notes)] : null];
  function ekranPrzywracania() {
    if (tylkoOgladanie()) { ekranPorownania(); return; }
    const biezace = starsze, blad = poleBledu(), stanKopii = el('p', { class: 'vilda-auth-side-note', role: 'status' }), pro = maPro();
    const wybrane = rodzaj => [...biezace.wybor.values()].filter(p => p.rodzaj === rodzaj).map(p => p.x);
    const wybor = { cards: wybrane('cards').map(x => x.patientId), visits: wybrane('visits'), changed: wybrane('changed'), notes: wybrane('notes') };
    const guzik = guzikZadania('Zapisz kopię i przywróć', 'Przywracanie…', blad, async aktualne => {
      const pola = [...okno.querySelectorAll('button')].filter(x => !x.disabled);
      biezace.trwa = true;
      pola.forEach(x => { x.disabled = true; });
      let wynik;
      try {
        // Bez kopii niczego nie zmieniamy.
        const kopia = await zapiszKopie(aktualne, stanKopii);
        if (!aktualne()) return;
        // Prawa mogły się zmienić, odkąd ten ekran jest otwarty.
        if (tylkoOgladanie()) { ekranPorownania(); return; }
        wynik = { ...await sejf().restoreOlderVersion(biezace.dane, wybor), kopia };
      } finally { biezace.trwa = false; pola.forEach(x => { x.disabled = false; }); }
      if (aktualne()) void ekranPrzywrocono(wynik, pro);
    });
    pokaz([
      pro ? tytul('Przywróć', 'wybrane dane') : tytul('Przywróć', 'na tym urządzeniu'),
      wiersze([...wierszeWyniku({ cards: wybor.cards.length, visits: wybor.visits.length, changed: wybor.changed.length, notes: wybor.notes.length }), ['Obecne dane', 'Zostają'], pro ? null : ['Wysyłka na serwer', 'Po włączeniu PRO', true]]),
      pro ? uwaga('Najpierw aplikacja przygotuje plik z kopią obecnej kartoteki.', 'Potem doda wybrane dane. Pojawią się też na innych Twoich urządzeniach.')
        : uwaga('Plan PRO jest nieaktywny.', 'Dane wrócą na to urządzenie, ale nie trafią na serwer ani na inne urządzenia.', true),
      pro ? null : uwaga('', 'Najpierw aplikacja przygotuje plik z kopią obecnej kartoteki.'),
      biezace.niepelne ? uwaga('Nie pobrano zmian z innych urządzeń.', 'Sprawdź najpierw, czy tych danych tam nie ma.', true) : null,
      stanKopii, blad,
      el('div', { class: 'vilda-auth-actions' }, [guzik, przycisk('Wstecz', () => wrocDoPorownania(''), 'ghost')])
    ], 'starsze');
  }
  /** Dane są już na urządzeniu. Wysyłka trwa dalej, także po zamknięciu tego ekranu. */
  async function ekranPrzywrocono(wynik, pro) {
    const cokolwiek = wynik.cards + wynik.visits + wynik.changed + wynik.notes > 0;
    starsze = { userId: osoba() };
    const lista = wiersze([...wierszeWyniku(wynik), cokolwiek ? ['Wysyłka na serwer', pro ? 'Trwa…' : 'Po włączeniu PRO', !pro] : null]), komunikat = el('div', { role: 'status' });
    pokaz([
      cokolwiek ? tytul('Dane są', 'przywrócone') : wynik.failed.some(x => x.partial) ? tytul('Wróciła', 'część danych') : tytul('Nic nie zostało', 'przywrócone'), lista,
      ...wynik.failed.map(x => uwaga((x.name || 'Jedna karta') + (x.partial ? ': wróciła tylko część danych.' : ': nie udało się.'), x.message, true)),
      wynik.kopia === 'fsa' ? uwaga('', 'Plik z kopią sprzed przywrócenia jest zapisany.') : uwaga('Sprawdź, czy plik z kopią się zapisał.', 'Szukaj go w pobranych plikach.'),
      komunikat,
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Przejdź do kartoteki', zamknij), przycisk('Starsze wersje', () => { void pokazListe(); }, 'ghost')])
    ], 'starsze');
    if (!cokolwiek || !pro) return;
    const powod = await wyslijZalegle(), stanWysylki = [...lista.querySelectorAll('dd')].at(-1);
    if (!stanWysylki.isConnected) return;
    stanWysylki.textContent = powod ? 'Czeka' : 'Potwierdzona';
    if (powod) { stanWysylki.classList.add('vilda-wejscie-wstrzymane'); komunikat.append(uwaga('', powod + (tryb() === 'trwale' ? ' Dane są na tym urządzeniu.' : ' Dane są tylko w tej otwartej karcie. Nie zamykaj jej, dopóki się nie wyślą.'), true)); }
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
      niedokonczona = null;
      zakonczona = null;
      w.clearTimeout(zegar);
      // Trwające przywracanie kończy się i pokazuje wynik. Rozłączenie zgłasza pasek.
      if (!starsze?.trwa) zamknij();
      rysuj();
    }
    if (otworz && !starsze?.trwa && okno?.dataset.ekran !== 'polaczenie') ekranPolaczenia();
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
    let sposob = 'download';
    if (tryb() === 'trwale' && w.VildaFileExport?.exportVaultBackupToFile) sposob = (await w.VildaFileExport.exportVaultBackupToFile())?.method;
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
        return sposob;
      }
    }
    if (aktualne()) stanKopii.textContent = 'Sprawdź, czy plik się zapisał. Otworzy go hasło tego konta.';
    return sposob;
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
  w.VildaOstrzezenieKodu = Object.freeze({ stan, rozlaczenie, zmiana: zmianaKodu, starsze: starszeWersje });
})(typeof window !== 'undefined' ? window : null);
