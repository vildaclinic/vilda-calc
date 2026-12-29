/* P-NOWE-WEJSCIE: nowe ekrany wejscia, domyslnie WLACZONE.
   Powrot do poprzednich ekranow jest osobny dla przegladarki: adres z „?nowe-wejscie=0” zapisuje localStorage
   „vilda-nowe-wejscie” = „0”, „?nowe-wejscie=1” usuwa ten zapis. Po powrocie do poprzednich: modul nie dodaje klas, nasluchow, zadan ani zapisow, a haki w vilda_auth_ui.js
   (`i.VildaWejscie?.…`) trafiaja w brakujace metody i dziala dotychczasowy kod.
   Modul rysuje ekrany i teksty. Logowanie, zakladanie konta i odtwarzanie wykonuja funkcje vilda_auth_ui.js,
   przekazane przez podlacz(). Tego pliku trzeba uzyc PRZED vilda_auth_ui.js: klasa na <html> musi byc ustawiona,
   zanim ruszy start logowania i okno regulaminu (vilda_terms_gate.js). Brak pliku = dotychczasowe zachowanie. */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaWejscie) return;
  const d = w.document, html = d.documentElement;
  const KLUCZ = 'vilda-nowe-wejscie', REGULAMIN = 'vilda-terms-accepted-v1';
  const CHCE_KOPII = 'vilda-chce-kopii-v1:';

  function wlaczone() {
    try {
      const adres = new URL(w.location.href), wybor = adres.searchParams.get(KLUCZ.slice(6));
      if (wybor === '1' || wybor === '0') {
        if (wybor === '0') w.localStorage.setItem(KLUCZ, '0');
        else w.localStorage.removeItem(KLUCZ);
        adres.searchParams.delete(KLUCZ.slice(6));
        w.history.replaceState(w.history.state, '', adres);
      }
      return w.localStorage.getItem(KLUCZ) !== '0';
    } catch { return true; }
  }
  if (!wlaczone()) {
    w.VildaWejscie = Object.freeze({ on: () => false });
    return;
  }
  html.classList.add('vilda-nowe-wejscie');

  let api = null, pamiec = false;

  // ---- Regulamin -------------------------------------------------------------------------------------------------
  function zaakceptowany() {
    if (pamiec) return true;
    if (w.VildaTermsGate) return w.VildaTermsGate.isAccepted();
    try { return Number(JSON.parse(w.localStorage.getItem(REGULAMIN)).version) === 1; } catch { return false; }
  }
  function zaakceptuj() {
    pamiec = true;
    if (typeof w.VildaTermsGate?.accept === 'function') { w.VildaTermsGate.accept(); return; }
    try { w.localStorage.setItem(REGULAMIN, JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch { /* akceptacja w pamieci karty */ }
  }
  // Czesc stron z logowaniem nie laduje okna regulaminu. Przy nowych ekranach zadna droga nie moze go ominac.
  // Wczytujemy je z podlacz(), czyli gdy modul logowania juz dziala: wczesniej okno otworzyloby sie nad ekranem startu.
  function dolaczRegulamin() {
    if (w.VildaTermsGate || d.querySelector('script[src*="vilda_terms_gate.js"]')) return;
    const skrypt = d.createElement('script');
    skrypt.src = 'vilda_terms_gate.js?v=2';
    skrypt.onerror = () => {
      if (zaakceptowany()) return;
      // Identyfikator okna regulaminu: regula html.vilda-auth-locked ukrywa wszystko poza nim i nakladka logowania.
      const okno = el('div', { id: 'vilda-terms-gate', class: 'vilda-wejscie-przerwa', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Nie wczytano regulaminu' }, [
        el('p', { text: 'Nie udało się wczytać regulaminu. Sprawdź połączenie i spróbuj ponownie.' }),
        el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-primary', text: 'Spróbuj ponownie', onclick: () => w.location.reload() })
      ]);
      d.body.appendChild(okno);
    };
    d.head.appendChild(skrypt);
  }

  // Wejscie bez konta w powloce (app.html) dotyczy tez otwartych juz ramek: inaczej ten sam ekran startu pokazalby sie drugi raz.
  let goscPoStarcie = false;
  const ekranStartu = () => d.querySelector('#vilda-auth-ui-root :is(.vilda-auth-startup, .vilda-auth-picker)');
  function goscZPowloki() {
    try {
      if (w.parent === w) return;
      const powloka = w.parent.document;
      const wejdz = zdarzenie => {
        if (zdarzenie.detail?.guest !== true || w.VildaAuthUI?.isGuestMode?.() || api.sejf()?.isUnlocked?.() || !zaakceptowany()) return;
        if (ekranStartu()) api.wejdzJakoGosc();
        else goscPoStarcie = w.VildaAuthUI?.isBootReady?.() !== true; // ramka dopiero startuje: ekran moze sie zaraz pokazac
      };
      powloka.addEventListener('vilda:guest-mode-changed', wejdz);
      w.addEventListener('pagehide', () => powloka.removeEventListener('vilda:guest-mode-changed', wejdz), { once: true });
    } catch { /* ramka z innej domeny: bez wspolnego wejscia */ }
  }

  // ---- Budowanie ekranow -----------------------------------------------------------------------------------------
  function el(nazwa, cechy, dzieci) {
    const wynik = d.createElement(nazwa);
    for (const [k, v] of Object.entries(cechy || {})) {
      if (k === 'class') wynik.className = v;
      else if (k === 'text') wynik.textContent = v;
      else if (k.startsWith('on')) wynik.addEventListener(k.slice(2), v);
      else wynik.setAttribute(k, v);
    }
    for (const x of dzieci || []) if (x != null) wynik.append(x);
    return wynik;
  }
  const IKONY = {
    gabinet: 'M11 2v2M5 2v2M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1M8 15a6 6 0 0 0 12 0v-3M20 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
    notatnik: 'M4 4h16v16H4zM8 4v16M12 9h5M12 13h5',
    kalendarz: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
    chmura: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A7 7 0 1 0 6 17.7M9 16l2 2 4-4',
    dysk: 'M22 12H2M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6zM6 16h.01M10 16h.01',
    dalej: 'M9 6l6 6-6 6'
  };
  function ikona(nazwa) {
    const NS = 'http://www.w3.org/2000/svg', svg = d.createElementNS(NS, 'svg'), linia = d.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    linia.setAttribute('d', IKONY[nazwa]);
    svg.append(linia);
    return el('span', { class: 'vilda-wejscie-ikona' }, [svg]);
  }
  const przycisk = (tekst, dzialanie, rodzaj) => el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-' + (rodzaj || 'primary'), text: tekst, onclick: dzialanie });
  function tytul(poczatek, akcent) {
    return el('h2', { class: 'vilda-auth-title' }, [poczatek + ' ', el('em', { text: akcent })]);
  }
  const odnosnik = (tekst, adres) => el('a', { href: adres, target: '_blank', rel: 'noopener noreferrer', text: tekst });
  function wybor(nazwaIkony, naglowek, znacznik, opis, dzialanie) {
    return el('button', { type: 'button', class: 'vilda-wejscie-wybor', onclick: dzialanie }, [
      ikona(nazwaIkony),
      el('span', {}, [el('strong', {}, [naglowek, znacznik ? el('span', { class: 'vilda-wejscie-znacznik', text: znacznik }) : null]), el('small', { text: opis })]),
      ikona('dalej')
    ]);
  }
  const uwaga = (tekst, ostrzezenie) => el('p', { class: 'vilda-wejscie-uwaga' + (ostrzezenie ? ' vilda-wejscie-uwaga--ostrzezenie' : ''), text: tekst });

  /** Pole akceptacji. Tresc zastrzezen ma jedno zrodlo: vilda_terms_gate.js. */
  function poleZgody(zaznaczone, rozwiniete) {
    const tresc = w.VildaTermsGate?.TRESC;
    const pole = el('input', { type: 'checkbox', id: 'vilda-wejscie-zgoda' });
    pole.checked = Boolean(zaznaczone);
    const wiersz = el('div', { class: 'vilda-wejscie-zgoda' }, [
      tresc ? el('details', rozwiniete ? { open: '' } : {}, [
        el('summary', { text: 'Zastrzeżenia medyczne' }),
        el('p', { text: tresc.narzedzie }),
        el('p', {}, [el('strong', { text: 'Moduł Profesjonalny (DocPro) wyłącznie dla lekarzy. ' }), tresc.docpro])
      ]) : null,
      el('div', { class: 'vilda-auth-checkbox-row' }, [
        pole,
        el('label', { for: 'vilda-wejscie-zgoda', class: 'vilda-auth-checkbox-label' }, [
          'Przeczytałem(-am) i akceptuję ', odnosnik('Regulamin', 'regulamin.html'), ' wraz z zastrzeżeniami medycznymi oraz ',
          odnosnik('Politykę prywatności', 'polityka-prywatnosci.html'), '.'
        ])
      ])
    ]);
    return { wiersz, pole };
  }

  // ---- Start -----------------------------------------------------------------------------------------------------
  function wykres() {
    const NS = 'http://www.w3.org/2000/svg', svg = d.createElementNS(NS, 'svg');
    const dodaj = (nazwa, cechy, tekst) => {
      const x = d.createElementNS(NS, nazwa);
      for (const [k, v] of Object.entries(cechy)) x.setAttribute(k, v);
      if (tekst) x.textContent = tekst;
      svg.append(x);
    };
    svg.setAttribute('viewBox', '0 0 392 117');
    svg.setAttribute('aria-hidden', 'true');
    [132, 130, 128, 126].forEach((n, k) => {
      dodaj('text', { x: 0, y: 18 + k * 24 }, String(n));
      dodaj('path', { d: 'M25 ' + (14 + k * 24) + 'H375', class: 'siatka' });
    });
    dodaj('path', { d: 'M29 77 115 64 201 45 287 30 373 9V88H29Z', class: 'pole' });
    dodaj('path', { d: 'M29 77 115 64 201 45 287 30 373 9', class: 'linia' });
    [77, 64, 45, 30, 9].forEach((y, k) => {
      dodaj('circle', { cx: 29 + 86 * k, cy: y, r: 4 });
      dodaj('text', { x: 29 + 86 * k, y: 106, 'text-anchor': 'middle' }, ['maj ’25', 'sie ’25', 'lis ’25', 'lut ’26', 'maj ’26'][k]);
    });
    return svg;
  }
  const przyklad = () => el('div', { class: 'vilda-wejscie-przyklad' }, [
    el('p', { class: 'vilda-wejscie-podpis', text: 'Przykład. Dane fikcyjne.' }),
    el('p', {}, [el('strong', { text: 'Maja' }), ' · 9 lat w maju 2026']),
    el('p', {}, ['Wzrost ', el('strong', { class: 'vilda-wejscie-liczba', text: '132,4 cm' })]),
    el('p', { text: '+1,7 cm w 3 mies., +5,6 cm w 12 mies.' }),
    wykres()
  ]);
  function powitanie(baner) {
    if (!api) return false;
    const etapy = [
      ['notatnik', 'Przed wizytą', 'Sprawdź, jak zmieniał się wzrost między wizytami.'],
      ['gabinet', 'W trakcie wizyty', 'Porównaj wyniki tych samych badań z różnych dni.'],
      ['kalendarz', 'Po wizycie', 'Wybierz termin przypomnienia o sprawdzeniu wyniku.']
    ];
    api.pokaz(el('div', { class: 'vilda-auth-screen vilda-auth-startup vilda-wejscie-start' }, [
      api.baner(baner),
      el('p', { class: 'vilda-wejscie-nadtytul', text: 'Narzędzia tworzone przez lekarzy' }),
      tytul('Twoja przestrzeń', 'pracy klinicznej'),
      el('p', { class: 'vilda-auth-subtitle', text: 'Sprawdź, co zmieniło się od ostatniej wizyty. Porównaj wyniki badań, prześledź przebieg leczenia i zaplanuj kolejną kontrolę.' }),
      el('div', { class: 'vilda-wejscie-przyciski' }, [
        przycisk('Załóż konto', () => api.kreator()),
        przycisk('Mam już konto', () => api.inneUrzadzenie(), 'ghost')
      ]),
      przycisk('Korzystaj bez logowania', () => { if (!gosc()) api.wejdzJakoGosc(); }, 'ghost vilda-auth-btn-subtle'),
      przyklad(),
      el('div', { class: 'vilda-wejscie-etapy' }, etapy.map(([i, n, t]) => el('div', {}, [ikona(i), el('span', {}, [el('strong', { text: n }), el('small', { text: t })])])))
    ]));
    return true;
  }

  // ---- Wejscie bez konta -----------------------------------------------------------------------------------------
  /** true = pokazano ekran regulaminu; false = wolno od razu wejsc bez konta. */
  function gosc() {
    if (!api || zaakceptowany()) return false;
    const zgoda = poleZgody(false, true), blad = el('div', { class: 'vilda-auth-error', role: 'alert' });
    zgoda.pole.addEventListener('change', () => { blad.textContent = ''; });
    api.pokaz(el('div', { class: 'vilda-auth-screen vilda-auth-setup vilda-wejscie-gosc' }, [
      tytul('Narzędzia', 'bez konta'),
      el('p', { class: 'vilda-auth-subtitle', text: 'Zanim zaczniesz, zapoznaj się z zasadami.' }),
      uwaga('Bez konta nie zapiszesz kartoteki pacjentów.'),
      zgoda.wiersz, blad,
      el('div', { class: 'vilda-auth-actions' }, [
        przycisk('Wstecz', () => api.start(), 'ghost'),
        przycisk('Przejdź do narzędzi', () => {
          if (!zgoda.pole.checked) { blad.textContent = 'Aby przejść dalej, zaakceptuj regulamin.'; zgoda.pole.focus(); return; }
          zaakceptuj();
          api.wejdzJakoGosc();
        })
      ])
    ]));
    return true;
  }

  // ---- Kreator konta ---------------------------------------------------------------------------------------------
  let zgodaKonta = null;
  /** Nowe konto = nowa osoba, wiec pole pokazujemy takze na urzadzeniu z zapisana wczesniej akceptacja. */
  function zgodaKrok1(kreator) {
    zgodaKonta = poleZgody(kreator?.regulamin, false);
    zgodaKonta.pole.addEventListener('change', () => {
      if (kreator) kreator.regulamin = zgodaKonta.pole.checked;
      const blad = zgodaKonta.wiersz.parentNode?.querySelector('.vilda-auth-error');
      if (blad) blad.textContent = '';
    });
    return zgodaKonta.wiersz;
  }
  /** Tekst bledu albo pusty napis. Akceptacja zapisana przed utworzeniem konta. */
  function sprawdzZgode() {
    if (!zgodaKonta?.pole.checked) { zgodaKonta?.pole.focus(); return 'Aby założyć konto, zaakceptuj regulamin.'; }
    zaakceptuj();
    return '';
  }
  const osoba = () => { try { return api?.sejf()?.getCurrentUser()?.userId || ''; } catch { return ''; } };
  function krok3() {
    if (!api) return false;
    // Wlacznik synchronizacji jest wspolny dla przegladarki: moglo go wlaczyc inne konto.
    const juzWlaczona = Boolean(w.VildaSyncIntegration?.isSyncEnabled?.());
    api.pokaz(el('div', { class: 'vilda-auth-screen vilda-auth-setup vilda-wejscie-krok3' }, [
      el('div', { class: 'vilda-auth-step', text: 'Krok 3 z 4' }),
      tytul('Gdzie trzymać', 'kartotekę?'),
      el('p', { class: 'vilda-auth-subtitle', text: 'Gdy masz PRO, kopię na serwerze włączysz i wyłączysz w Ustawieniach.' }),
      wybor('chmura', 'Na serwerze i na tym urządzeniu', 'PRO', 'Zaszyfrowana kopia i praca na kilku urządzeniach. Wymaga planu PRO. Pierwsze 30 dni za darmo, bez karty.', () => {
        // Synchronizacja bez PRO konczy sie odmowa serwera. Zapisujemy zyczenie, wlaczy ja dopiero aktywacja PRO.
        // Wybor serwera jest zgoda na kontakt z nim: bez zdjecia znacznika PRO aktywowane na innym urzadzeniu nie dotarloby tutaj.
        try {
          w.localStorage.setItem(CHCE_KOPII + osoba(), '1');
          w.localStorage.removeItem('vilda-server-deferred-v1:' + osoba());
        } catch { /* bez zapisu: wlaczenie recznie w Ustawieniach */ }
        api.krok4('serwer');
      }),
      wybor('dysk', 'Tylko na tym urządzeniu', 'bezpłatnie', 'Zapisujesz pacjentów w tej przeglądarce, a kopie robisz do pliku. Gdy później włączysz PRO, kopia na serwerze może włączyć się sama. Wyłączysz ją w Ustawieniach.', () => api.krok4('urzadzenie')),
      juzWlaczona ? uwaga('W tej przeglądarce synchronizacja jest już włączona dla innego konta. Obejmie też to konto, gdy będzie miało PRO.') : null,
      uwaga('Bez kopii na serwerze i bez pliku kopii utrata urządzenia oznacza utratę danych.', true)
    ]));
    return true;
  }
  function tekst4(wybrano) {
    if (wybrano === 'serwer') return 'Konto jest gotowe. Kopia na serwerze jeszcze nie działa: włączy się po aktywacji PRO. Do tego czasu dane są tylko na tym urządzeniu. Po 20 minutach bezczynności zostaniesz automatycznie wylogowany.';
    if (wybrano === 'urzadzenie') return 'Konto jest gotowe. Dane pacjentów zapisujesz na tym urządzeniu. Po 20 minutach bezczynności zostaniesz automatycznie wylogowany.';
    return '';
  }
  function aktywujPro(wybrano) {
    if (wybrano !== 'serwer') return null;
    return przycisk('Przejdź do aktywacji PRO', () => { api.zakoncz(); w.location.href = 'subskrypcja.html'; });
  }

  // ---- Wlaczenie kopii po aktywacji PRO --------------------------------------------------------------------------
  function poZmianiePlanu(zdarzenie) {
    const plan = zdarzenie?.detail, koniec = Date.parse(plan?.validUntil || '');
    if (plan?.plan !== 'pro' || !(koniec > Date.now())) return;
    try {
      const kto = osoba();
      if (!kto || api.sejf().isUnlocked() !== true || w.localStorage.getItem(CHCE_KOPII + kto) !== '1') return;
      const sync = w.VildaSyncIntegration;
      if (typeof sync?.setSyncEnabled !== 'function') return;
      // Konto zalozone na tym urzadzeniu: pytanie „znaleziono dane na serwerze” byloby nieprawdziwe.
      w.sessionStorage.setItem('vilda-probe-done-v1', '1');
      if (!sync.isSyncEnabled?.()) sync.setSyncEnabled(true);
      w.localStorage.removeItem(CHCE_KOPII + kto);
      // Pierwsza wysylka od razu, a nie dopiero po nastepnej zmianie w kartotece.
      Promise.resolve(w.VildaSync?.syncFull?.()).catch(() => { /* blad pokazuje synchronizacja; ponowi przy nastepnej zmianie albo logowaniu */ });
    } catch { /* zyczenie zostaje do nastepnego potwierdzenia planu */ }
  }

  // ---- Plan PRO wygasl -------------------------------------------------------------------------------------------
  // Pokazujemy tylko przy pewnosci: serwer odpowiedzial „free” ORAZ konto mialo kiedys PRO. Stan planu na urzadzeniu nie
  // wystarcza: podpis planu wygasa po 72 h bez internetu takze oplaconemu kontu, a konto bez PRO wyglada tak samo.
  const MIAL_PRO = 'vilda-mial-pro-v1:', POKAZANO = 'vilda-pro-wygasl-pokazano-v1:';
  let logowanie = 0, dawnyPlan = '', obserwowany = null;
  const ulotne = () => { const s = api.sejf(); return Boolean(s.isEphemeralMode?.() || s.isCloudOnlyAdapterActive?.()); };
  function zapisz(klucz, wartosc) {
    try { if (wartosc) w.localStorage.setItem(klucz, wartosc); else w.localStorage.removeItem(klucz); } catch { /* bez zapisu ekran wroci przy nastepnym logowaniu */ }
  }
  const odczytaj = klucz => { try { return w.localStorage.getItem(klucz); } catch { return null; } };
  function sladPlanu(zdarzenie) {
    const kto = osoba(), koniec = Date.parse(zdarzenie?.detail?.validUntil || '');
    if (!kto) return;
    if (w.VildaProAccess?.hasAccess?.()) {
      if (!api.sejf().isEphemeralMode?.() && !odczytaj(MIAL_PRO + kto)) zapisz(MIAL_PRO + kto, '1');
      if (odczytaj(POKAZANO + kto)) zapisz(POKAZANO + kto, null);
      if (d.querySelector('.vilda-wejscie-pro')) api.zamknij();
    } else if (zdarzenie?.detail?.plan === 'pro' && koniec <= Date.now()) dawnyPlan = kto;
  }
  /** Czeka na zdarzenie strony albo okna; false, gdy minal czas (0 = bez limitu). */
  function czekaj(nazwy, limit) {
    return new Promise(gotowe => {
      const cele = [d, w], koniec = wynik => {
        for (const cel of cele) for (const nazwa of nazwy) cel.removeEventListener(nazwa, slyszy);
        w.clearTimeout(zegar);
        gotowe(wynik);
      };
      const slyszy = () => koniec(true), zegar = limit ? w.setTimeout(koniec, limit, false) : 0;
      for (const cel of cele) for (const nazwa of nazwy) cel.addEventListener(nazwa, slyszy);
    });
  }
  function ekranZajety() {
    const korzen = d.getElementById('vilda-auth-ui-root');
    return !zaakceptowany() || Boolean(korzen && w.getComputedStyle(korzen).display !== 'none' && korzen.childElementCount);
  }
  async function poZalogowaniu(info) {
    const kto = osoba(), numer = ++logowanie, pro = w.VildaProAccess;
    // Odtworzenie sesji po przeladowaniu to nie logowanie. Panele powloki maja wlasny dokument, ekran rysuje tylko okno glowne.
    if (!kto || info?.trigger === 'restore' || w.top !== w || typeof pro?.refreshEntitlement !== 'function') return;
    dawnyPlan = '';
    const poczatek = Date.now();
    const aktualne = () => numer === logowanie && osoba() === kto && api.sejf().isUnlocked() === true && !pro.hasAccess();
    try {
      await null; // sejf konczy zmiane sesji w tym samym zadaniu
      if (w.VildaSyncIntegration?.serverContactAllowed?.() === false) return;
      const odpowiedz = await pro.refreshEntitlement();
      if (odpowiedz?.ok !== true || odpowiedz.plan !== 'free' || !aktualne()) return;
      const mialPro = () => dawnyPlan === kto || Boolean(odczytaj(MIAL_PRO + kto));
      // Tryb chmury bez PRO oznacza utrate nowych zmian, a wlaczyc go moglo tylko konto z PRO. Sesja jednorazowa ma za kazdym
      // razem nowy identyfikator, wiec sladu nie bedzie; ekran nie twierdzi tam, ze plan „wygasl”.
      while (!ulotne() && !mialPro()) {
        const zostalo = 5000 - (Date.now() - poczatek);
        if (zostalo <= 0 || !await czekaj(['vildaProAccessChanged'], zostalo)) return;
      }
      if (!ulotne() && odczytaj(POKAZANO + kto)) return;
      // Nie przerywamy pracy, gdy odpowiedz przyszla pozno. W trybie chmury ostrzezenie jest wazniejsze niz przerwa.
      if (!ulotne() && Date.now() - poczatek > 5000) return;
      while (aktualne() && ekranZajety()) await czekaj(['vilda:auth-hidden', 'vilda:terms-accepted'], 0);
      if (!ulotne() && Date.now() - poczatek > 5000) return;
      if (aktualne()) planWygasl(kto);
    } catch { /* bez pewnosci nic nie pokazujemy */ }
  }
  function obserwujSejf() {
    const sejf = api.sejf();
    if (!sejf || sejf === obserwowany || typeof sejf.onUnlock !== 'function') return;
    obserwowany = sejf;
    sejf.onUnlock(poZalogowaniu);
    sejf.onLock?.(() => { logowanie++; });
    d.addEventListener('vildaProAccessChanged', sladPlanu);
    sladPlanu();
  }
  function planWygasl(kto) {
    const chmura = ulotne(), jednorazowo = Boolean(api.sejf().isEphemeralMode?.());
    const serwer = Boolean(w.VildaSyncIntegration?.isSyncEnabled?.());
    const dalej = () => { if (!chmura) zapisz(POKAZANO + kto, '1'); api.zamknij(); };
    const wiersz = (nazwa, stan, dziala) => el('div', {}, [el('dt', { text: nazwa }), el('dd', dziala ? {} : { class: 'vilda-wejscie-wstrzymane' }, [stan])]);
    api.pokaz(el('div', { class: 'vilda-auth-screen vilda-auth-pro vilda-wejscie-pro' }, [
      jednorazowo ? tytul('Plan PRO', 'nie jest aktywny') : tytul('Plan PRO', 'wygasł'),
      el('p', { class: 'vilda-auth-subtitle', text: chmura ? 'Możesz przeglądać kartotekę, ale nowe zmiany nie zapiszą się na serwerze.' : 'Kartoteka działa dalej, bez funkcji PRO.' }),
      el('dl', { class: 'vilda-wejscie-stan' }, chmura ? [
        wiersz('Kartoteka z serwera', 'Do odczytu', true), wiersz('Zapis na serwerze', 'Wstrzymany'), wiersz('Gabinet i DocPro', 'Wymagają PRO')
      ] : [
        wiersz('Kartoteka na tym urządzeniu', 'Dostępna', true),
        serwer ? wiersz('Kopia na serwerze', 'Można pobrać', true) : null,
        serwer ? wiersz('Wysyłanie nowych zmian', 'Wstrzymane') : null,
        wiersz('Gabinet i DocPro', 'Wymagają PRO')
      ]),
      chmura
        ? uwaga('To, co teraz dopiszesz, zniknie po wylogowaniu, także automatycznym, i po zamknięciu karty.' + (jednorazowo ? ' Nie dopisuj tu nowych wizyt.' : ''), true)
        : uwaga((serwer ? 'Do czasu odnowienia planu nowe wizyty zostają tylko na tym urządzeniu.' : 'Nowe wizyty zostają tylko na tym urządzeniu.') + ' Zapisuj kopię do pliku w Ustawieniach.', true),
      chmura && !jednorazowo ? uwaga('Aby zachować nowe zmiany: w Ustawieniach wyłącz tryb chmury, a potem, jeszcze przed wylogowaniem, pobierz kopię konta .wiw. Dopóki tryb chmury jest włączony, aplikacja nie pozwoli pobrać tej kopii.') : null,
      el('div', { class: 'vilda-auth-actions' }, [
        przycisk('Odnów PRO', () => { dalej(); w.location.href = 'subskrypcja.html'; }, 'ghost'),
        przycisk(chmura ? 'Rozumiem, przejdź dalej' : 'Przejdź do aplikacji', dalej)
      ])
    ]));
  }

  // ---- Oprawa wspolna dla ekranow wejscia ------------------------------------------------------------------------
  const EKRANY = ['startup', 'picker', 'setup', 'login', 'recovery', 'restore', 'import-kreator', 'pro'];
  function ozdoba(nakladka, ekran) {
    const rodzaj = EKRANY.find(x => ekran?.classList?.contains('vilda-auth-' + x));
    if (!rodzaj) return;
    nakladka.classList.add('vilda-wejscie');
    if (!ekran.classList.contains('vilda-wejscie-start')) {
      const zdjecie = ['picker', 'login'].includes(rodzaj) || Boolean(ekran.querySelector('.vilda-wejscie-zgoda')) && !ekran.classList.contains('vilda-wejscie-gosc');
      const plik = zdjecie ? 'lekarka-i-pacjentka.webp'
        : ekran.querySelector('.vilda-auth-recovery-key') || rodzaj === 'recovery' ? 'klucz.svg'
          : ekran.classList.contains('vilda-wejscie-gosc') || rodzaj === 'restore' ? 'tarcza.svg' : 'urzadzenia.svg';
      const obraz = el('img', { loading: 'lazy', src: 'wejscie/' + plik, alt: '', decoding: 'async' });
      const podpis = zdjecie ? el('figcaption', { text: 'Ilustracja wygenerowana przez AI' }) : null;
      obraz.addEventListener('error', () => { obraz.remove(); podpis?.remove(); });
      // Grafik nie ma w precache: bez sieci zostaje samo tlo, bez zapytania skazanego na blad.
      const bezSieci = w.navigator?.onLine === false;
      nakladka.append(el('figure', { class: 'vilda-wejscie-obraz' }, bezSieci ? [] : [obraz, podpis]));
    }
    nakladka.append(el('footer', { class: 'vilda-wejscie-stopka' }, [
      odnosnik('Regulamin', 'regulamin.html'), odnosnik('Prywatność', 'polityka-prywatnosci.html'),
      odnosnik('Źródła i metodologia', 'o-aplikacji.html'), odnosnik('Pomoc', 'instrukcja.html')
    ]));
  }

  /** Kazdy ekran od gory i z fokusem na tytule; ekran z polem ustawia fokus sam chwile pozniej. */
  function pokazano(nakladka) {
    if (goscPoStarcie && ekranStartu()) {
      goscPoStarcie = false;
      w.setTimeout(() => { if (ekranStartu() && !api.sejf()?.isUnlocked?.()) api.wejdzJakoGosc(); }, 0);
    }
    if (!nakladka.classList.contains('vilda-wejscie')) return;
    const tytulEkranu = nakladka.querySelector('.vilda-auth-title');
    if (nakladka.parentNode) nakladka.parentNode.scrollTop = 0;
    if (!tytulEkranu) return;
    tytulEkranu.tabIndex = -1;
    tytulEkranu.focus({ preventScroll: true });
  }

  /** Teksty podmieniane na dotychczasowych ekranach; brak wpisu = tekst dotychczasowy. */
  const TEKSTY = Object.freeze({
    ktoSieLoguje: 'Wybierz profil', noweKonto: 'Załóż konto', inneUrzadzenie: 'Zaloguj się',
    inneKonto: 'Użyj innego konta', innyKomputer: 'Wybierz sposób logowania na tym urządzeniu.'
  });

  w.VildaWejscie = Object.freeze({
    on: () => true, podlacz(funkcje) { api = funkcje; dolaczRegulamin(); obserwujSejf(); goscZPowloki(); }, t: klucz => TEKSTY[klucz],
    powitanie, gosc, zgodaKrok1, sprawdzZgode, krok3, tekst4, aktywujPro, ozdoba, pokazano
  });
  d.addEventListener('vildaProAccessChanged', poZmianiePlanu);
  d.addEventListener('vilda:sync-status-changed', zdarzenie => {
    if (zdarzenie?.detail?.state !== 'disabled') return;
    try { const kto = osoba(); if (kto) w.localStorage.removeItem(CHCE_KOPII + kto); } catch { /* bez pamieci przegladarki nie ma zyczenia */ }
  });
  // Strona z modulem logowania w HTML, ktory sie nie wczytal: okno regulaminu mimo to.
  if (d.querySelector('script[src*="vilda_auth_ui.js"]')) w.addEventListener('load', dolaczRegulamin);
})(typeof window !== 'undefined' ? window : null);
