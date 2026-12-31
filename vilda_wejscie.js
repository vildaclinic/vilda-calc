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
    dalej: 'M9 6l6 6-6 6',
    narzedzia: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    tarcza: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    pomoc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.8-1.1 1.8M12 17h.01',
    strzalka: 'M5 12h14M13 6l6 6-6 6',
    wejdz: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
    kalkulator: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
    zamknij: 'M6 6l12 12M18 6L6 18'
  };
  function ikona(nazwa) {
    const NS = 'http://www.w3.org/2000/svg', svg = d.createElementNS(NS, 'svg'), linia = d.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    linia.setAttribute('d', IKONY[nazwa]);
    svg.append(linia);
    return el('span', { class: 'vilda-wejscie-ikona' }, [svg]);
  }
  const przycisk = (tekst, dzialanie, rodzaj) => el('button', { type: 'button', class: 'vilda-auth-btn vilda-auth-btn-' + (rodzaj || 'primary'), text: tekst, onclick: dzialanie });
  /** Przycisk ze znakiem; nazwa dostepna zostaje samym tekstem. */
  function przyciskZeZnakiem(tekst, znak, dzialanie, rodzaj, przed) {
    const wynik = przycisk(tekst, dzialanie, rodzaj);
    wynik.classList.add('vilda-wejscie-ze-znakiem');
    if (przed) wynik.prepend(ikona(znak)); else wynik.append(ikona(znak));
    return wynik;
  }
  function tytul(poczatek, akcent) {
    return el('h2', { class: 'vilda-auth-title' }, [poczatek + ' ', el('em', { text: akcent })]);
  }
  // „#dokument”: strona otwiera sie bez menu aplikacji (prosty widok, koniec vilda_chrome.js). Kotwica, nie parametr:
  // adres pozostaje ten sam dla pamieci offline.
  const odnosnik = (tekst, adres) => el('a', { href: adres + '#dokument', target: '_blank', rel: 'noopener noreferrer', text: tekst });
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
  const wiersze = (nazwa, dane) => el('table', { class: 'vilda-wejscie-tabela' }, [
    el('caption', { text: nazwa }),
    el('thead', {}, [el('tr', {}, dane[0].map(x => el('th', { scope: 'col', text: x })))]),
    el('tbody', {}, dane.slice(1).map(rzad => el('tr', {}, rzad.map((x, k) => el(k ? 'td' : 'th', k ? { text: x } : { scope: 'row', text: x })))))
  ]);
  /** Karta fikcyjnej pacjentki z trzema zakladkami. Zwraca wezel i funkcje wyboru zakladki. */
  function przyklad() {
    const tresci = [
      ['Wzrastanie', [
        el('div', { class: 'vilda-wejscie-pomiar' }, [
          el('p', {}, ['Wzrost', el('strong', { class: 'vilda-wejscie-liczba', text: '132,4 cm' })]),
          el('p', {}, [el('b', { text: '+1,7 cm w 3 mies.' }), '+5,6 cm w 12 mies.'])
        ]), wykres()]],
      ['Badania', [wiersze('Wyniki tych samych badań', [['Badanie', '12 lutego', '12 maja'], ['TSH (mIU/l)', '3,12', '2,76'], ['fT4 (pmol/l)', '15,9', '16,4']])]],
      ['Plan opieki', [wiersze('Przypomnienia po wizycie', [['Zadanie', 'Termin'], ['Sprawdź wyniki badań', '22 maja'], ['Kontrola wzrastania', '12 sierpnia']])]]
    ];
    const zakladki = tresci.map(([nazwa], k) => el('button', { type: 'button', role: 'tab', id: 'vilda-wejscie-zakladka-' + k, 'aria-controls': 'vilda-wejscie-panel-' + k, text: nazwa, onclick: () => pokaz(k) }));
    const panele = tresci.map(([, dzieci], k) => el('div', { role: 'tabpanel', id: 'vilda-wejscie-panel-' + k, 'aria-labelledby': 'vilda-wejscie-zakladka-' + k }, dzieci));
    function pokaz(numer) {
      zakladki.forEach((x, k) => { x.setAttribute('aria-selected', String(k === numer)); x.tabIndex = k === numer ? 0 : -1; panele[k].hidden = k !== numer; });
    }
    const lista = el('div', { class: 'vilda-wejscie-karta-zakladki', role: 'tablist', 'aria-label': 'Przykładowa karta pacjentki', onkeydown: zdarzenie => {
      const krok = { ArrowRight: 1, ArrowLeft: -1 }[zdarzenie.key], teraz = zakladki.indexOf(d.activeElement);
      if (!krok || teraz < 0) return;
      zdarzenie.preventDefault();
      const nowa = (teraz + krok + zakladki.length) % zakladki.length;
      pokaz(nowa);
      zakladki[nowa].focus();
    } }, zakladki);
    pokaz(0);
    const wezel = el('div', { class: 'vilda-wejscie-przyklad' }, [el('div', { class: 'vilda-wejscie-karta' }, [
      el('div', { class: 'vilda-wejscie-osoba' }, [el('span', { 'aria-hidden': 'true', text: 'M' }), el('p', {}, [el('strong', { text: 'Maja' }), '9 lat w maju 2026'])]),
      lista, el('div', { class: 'vilda-wejscie-panele' }, panele),
      el('p', { class: 'vilda-wejscie-podpis' }, [el('span', { text: 'Wizyta 12 maja 2026' }), el('span', { text: 'Przykład. Dane fikcyjne.' })])
    ])]);
    return { wezel, wybierz(k) { pokaz(k); wezel.scrollIntoView({ block: 'nearest', behavior: w.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };
  }

  // ---- Zakladki u gory startu --------------------------------------------------------------------------------------
  function okno(naglowek, dzieci) {
    const nakladka = d.querySelector('#vilda-auth-ui-root .vilda-wejscie');
    if (!nakladka) return null;
    const wynik = el('dialog', { class: 'vilda-wejscie-okno', 'aria-labelledby': 'vilda-wejscie-okno-tytul' }, [
      el('div', { class: 'vilda-wejscie-okno-gora' }, [
        el('h2', { id: 'vilda-wejscie-okno-tytul', text: naglowek }),
        el('button', { type: 'button', 'aria-label': 'Zamknij', onclick: () => wynik.close() }, [ikona('zamknij')])
      ]), ...dzieci
    ]);
    wynik.addEventListener('close', () => wynik.remove());
    wynik.addEventListener('click', zdarzenie => { if (zdarzenie.target === wynik) wynik.close(); });
    nakladka.append(wynik);
    wynik.showModal();
    return wynik;
  }
  const punkt = (znak, naglowek, tekst) => el('div', { class: 'vilda-wejscie-punkt' }, [ikona(znak), el('p', {}, [el('strong', { text: naglowek }), tekst])]);
  // Tylko to, co dziala dzis i co mowi polityka prywatnosci. Nowe zabezpieczenia dopisujemy razem z ich wlaczeniem.
  const bezpieczenstwo = () => okno('Bezpieczeństwo', [
    punkt('tarcza', 'Zaszyfrowana kartoteka', 'Dane pacjentów zapisane na koncie są szyfrowane na Twoim urządzeniu. Klucz do nich jest zapisany na stałe tylko w postaci zaszyfrowanej.'),
    punkt('chmura', 'Kopia na serwerze', 'Gdy włączysz synchronizację, na serwer trafia zaszyfrowana kopia. Nie możemy odczytać danych pacjentów.'),
    punkt('dysk', 'Klucz odzyskiwania', 'Otwiera konto na urządzeniu, na którym to konto jest, oraz plik kopii .wiw. Przechowuj go osobno od hasła.'),
    uwaga('Loguj się tylko na komputerach, którym ufasz. Wydruki, pliki PDF i arkusze nie są szyfrowane.', true),
    el('p', { class: 'vilda-wejscie-wiecej' }, [odnosnik('Szczegóły w Polityce prywatności', 'polityka-prywatnosci.html')])
  ]);
  const pomoc = () => {
    const wynik = okno('Pomoc', [
      wybor('wejdz', 'Nie mogę się zalogować', '', 'Inne urządzenie, zapomniane hasło, klucz odzyskiwania albo kopia z pliku.', () => { wynik.close(); api.inneUrzadzenie(); }),
      el('p', { class: 'vilda-wejscie-wiecej' }, [odnosnik('Instrukcja aplikacji', 'instrukcja.html'), odnosnik('Kontakt', 'kontakt.html')])
    ]);
  };
  const bezKonta = () => { if (!gosc()) api.wejdzJakoGosc(); };
  const zakladkiGorne = () => el('nav', { class: 'vilda-wejscie-gorne', 'aria-label': 'Informacje' }, [
    ['narzedzia', 'Narzędzia kliniczne', bezKonta], ['tarcza', 'Bezpieczeństwo', bezpieczenstwo], ['pomoc', 'Pomoc', pomoc]
  ].map(([znak, nazwa, dzialanie]) => el('button', { type: 'button', 'aria-label': nazwa, title: nazwa, onclick: dzialanie }, [ikona(znak), el('span', { text: nazwa })])));

  function powitanie(baner) {
    if (!api) return false;
    const karta = przyklad();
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
        przyciskZeZnakiem('Załóż konto', 'strzalka', () => api.kreator()),
        przyciskZeZnakiem('Mam już konto', 'wejdz', () => api.inneUrzadzenie(), 'ghost')
      ]),
      przyciskZeZnakiem('Korzystaj bez logowania', 'kalkulator', bezKonta, 'ghost vilda-auth-btn-subtle', true),
      karta.wezel,
      el('div', { class: 'vilda-wejscie-etapy' }, etapy.map(([i, n, t], k) => el('button', { type: 'button', onclick: () => karta.wybierz(k) }, [ikona(i), el('span', {}, [el('strong', { text: n }), el('small', { text: t })]), ikona('dalej')])))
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

  // ---- Wejscie samym kodem, gdy serwer kaze czekac (P-ODZYSKIWANIE-Z-OCZEKIWANIEM) --------------------------------
  // Numer zgloszenia nie otwiera konta bez kodu. Zapisujemy go w przegladarce razem ze skrotem kodu; samego kodu nigdy.
  // O waznosci numeru decyduje tylko serwer: sprzeciw przesuwa oba terminy, a zegar urzadzenia moze sie mylic. Stad
  // duzy zapas przed usunieciem wpisu (najdluzej numer zyje 45 dni) i brak zapisanej poprawki zegara.
  const ZGLOSZENIA = 'vilda-zgloszenia-v1', MINUTA = 60000, TRZYMAJ = 60 * 24 * 60 * MINUTA;
  const teraz = sprawa => Date.now() + (sprawa.skew || 0);
  function zapiszZgloszenia(wpisy) { zapisz(ZGLOSZENIA, wpisy.length ? JSON.stringify(wpisy) : null); }
  function zgloszenia() {
    let wpisy;
    try { wpisy = JSON.parse(w.localStorage.getItem(ZGLOSZENIA)); } catch { /* uszkodzony wpis */ }
    if (!Array.isArray(wpisy)) return [];
    const dobre = wpisy.filter(x => typeof x?.number === 'string' && Number.isFinite(x.opensAt) && Number.isFinite(x.expiresAt) && Math.abs(Date.now() - x.zapisano) < TRZYMAJ);
    if (dobre.length !== wpisy.length) zapiszZgloszenia(dobre);
    return dobre.sort((a, b) => a.opensAt - b.opensAt);
  }
  async function skrotKodu(kod) {
    const bajty = new Uint8Array(await w.crypto.subtle.digest('SHA-256', new TextEncoder().encode(kod.trim())));
    return Array.from(bajty.slice(0, 12), x => x.toString(16).padStart(2, '0')).join('');
  }
  /** Jeden kod moze miec kilka numerow, np. z dwoch komputerow. Zaden nie wypiera drugiego. */
  function zapamietaj(skrot, { skew: _skew, ...sprawa }) {
    zapiszZgloszenia([...zgloszenia().filter(x => x.number !== sprawa.number), { ...sprawa, kod: skrot, zapisano: Date.now() }]);
  }
  const zapomnij = ktore => zapiszZgloszenia(zgloszenia().filter(x => !ktore(x)));
  /** Otwarcie w gore, koniec w dol do pelnej minuty: podany czas nigdy nie jest korzystniejszy niz prawdziwy. */
  function termin(czas, zDniem) {
    return new Date(czas).toLocaleDateString('pl-PL', { ...(zDniem ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' }) + ', ' +
      new Date(czas).toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' });
  }
  const otwarcie = sprawa => termin(Math.ceil(sprawa.opensAt / MINUTA) * MINUTA, true);
  function odmiana(n, jeden, kilka, wiele) {
    if (n === 1) return n + ' ' + jeden;
    return n + ' ' + (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? kilka : wiele);
  }
  function zostalo(sprawa) {
    // Serwer zaokragla termin w gore do sekundy: zaraz po wyslaniu maja byc 72 godziny, nie 73.
    const minuty = Math.max(1, Math.ceil((sprawa.opensAt - teraz(sprawa)) / MINUTA));
    return minuty < 60 ? odmiana(minuty, 'minuta', 'minuty', 'minut') : odmiana(Math.ceil((minuty - 1) / 60), 'godzina', 'godziny', 'godzin');
  }
  const wierszStanu = (nazwa, stan, wstrzymane) => el('div', {}, [el('dt', { text: nazwa }), el('dd', wstrzymane ? { class: 'vilda-wejscie-wstrzymane' } : {}, [stan])]);
  function pole(nazwa, wezel) {
    wezel.classList.add('vilda-auth-input');
    return el('label', { class: 'vilda-wejscie-pole' }, [el('span', { text: nazwa }), wezel]);
  }
  const wazne = (mocne, reszta, ostrzezenie) => el('p', { class: 'vilda-wejscie-uwaga' + (ostrzezenie ? ' vilda-wejscie-uwaga--ostrzezenie' : '') }, [mocne ? el('strong', { text: mocne + ' ' }) : null, reszta]);
  const ekranKodu = dzieci => el('div', { class: 'vilda-auth-screen vilda-auth-recovery vilda-wejscie-kod' }, dzieci);
  const poleKodu = kod => { const x = el('textarea', { rows: '3', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }); x.value = kod || ''; return x; };
  // Blad fetch i przekroczony czas maja tylko angielski opis przegladarki.
  const bezOdpowiedzi = x => x?.name === 'AbortError' || x instanceof TypeError;
  /** Klikniecie z jednym zadaniem naraz; blad na ekranie, a po przejsciu na inny ekran nic nie zmieniamy. */
  function wykonaj(guzik, blad, wToku, zadanie) {
    return async () => {
      if (guzik.disabled) return;
      const napis = guzik.textContent;
      blad.textContent = '';
      guzik.disabled = true;
      guzik.textContent = wToku;
      try { await zadanie(() => guzik.isConnected); } catch (x) { if (guzik.isConnected) blad.textContent = bezOdpowiedzi(x) ? 'Brak odpowiedzi serwera. Sprawdź internet i spróbuj ponownie.' : x?.message || 'Nie udało się. Spróbuj ponownie.'; }
      guzik.disabled = false;
      guzik.textContent = napis;
    };
  }
  const poleBledu = () => el('div', { class: 'vilda-auth-error', role: 'alert' });

  /** Karta „Uzyj zapasowego kodu”. Bez odpowiedzi serwera, ze trzeba czekac, dziala dotychczasowy ekran. */
  async function kod() {
    const ekran = d.querySelector('#vilda-auth-ui-root .vilda-auth-screen'), wpisy = zgloszenia();
    if (wpisy.length === 1) return pokazSprawe(wpisy[0], { zPamieci: true });
    // Kilka zgloszen: wlasciwe wskaze dopiero wpisany kod.
    if (wpisy.length) return wyslijKod();
    const czekac = await Promise.race([Promise.resolve(api.sejf()?.recoveryWaits?.()), new Promise(gotowe => { w.setTimeout(gotowe, 2500); })]);
    if (ekran && !ekran.isConnected) return undefined;
    return czekac === true ? wyslijKod() : api.zapasowyKod();
  }
  function wyslijKod(poczatkowy) {
    const tresc = poleKodu(poczatkowy), blad = poleBledu();
    const wyslij = przycisk('Wyślij zgłoszenie', () => dzialaj());
    const dzialaj = wykonaj(wyslij, blad, 'Wysyłanie…', async aktualne => {
      const wpisany = tresc.value.trim();
      if (!wpisany) { tresc.focus(); throw new Error('Wklej kod odzyskiwania.'); }
      // Starszy rodzaj kodu nie ma oczekiwania.
      if (/^vsc\d/i.test(wpisany)) { api.zapasowyKod(wpisany); return; }
      // Najpierw numery juz wydane dla tego kodu: nowy oznacza nowe czekanie. Usuwamy tylko te, ktore odrzucil serwer.
      const skrot = await skrotKodu(wpisany), sejf = api.sejf();
      for (const dawna of zgloszenia().filter(x => x.kod === skrot)) {
        try {
          const sprawa = await sejf.requestRecovery(wpisany, dawna.number);
          if (sprawa) zapamietaj(skrot, sprawa);
          // Serwer juz wpuszcza: zapisane daty (sprzed sprzeciwu albo wedlug zlego zegara) nie maja znaczenia.
          if (aktualne()) { if (sprawa) pokazSprawe(sprawa, { kod: wpisany }); else wejdzZNumerem({ ...dawna, opensAt: 0, expiresAt: Infinity }, wpisany); }
          return;
        } catch (x) {
          if (!['SYNC_RECOVERY_CASE_INVALID', 'SYNC_RECOVERY_CASE_USED'].includes(x?.code)) throw x;
          zapomnij(y => y.number === dawna.number);
        }
      }
      const sprawa = await sejf.requestRecovery(wpisany);
      if (sprawa) zapamietaj(skrot, sprawa);
      if (!aktualne()) return;
      if (sprawa) pokazSprawe(sprawa, { kod: wpisany }); else api.zapasowyKod(wpisany);
    });
    api.pokaz(ekranKodu([
      tytul('Odzyskaj dostęp', 'kodem'),
      el('p', { class: 'vilda-auth-subtitle', text: 'Gdy nie masz przy sobie żadnego urządzenia z kartoteką.' }),
      pole('Kod odzyskiwania', tresc),
      wazne('Ze względów bezpieczeństwa kartoteka otworzy się po 72 godzinach.', 'Dzięki temu ktoś, kto znajdzie Twój kod, nie wejdzie od razu.'),
      wazne('', 'Masz telefon lub komputer z kartoteką? Zaloguj się kodem QR. Bez czekania.'),
      blad,
      el('div', { class: 'vilda-auth-actions' }, [wyslij, przycisk('Zaloguj się kodem QR', () => api.kodQR(), 'ghost'), przycisk('Wstecz', () => api.inneUrzadzenie(), 'ghost')]),
      przycisk('Mam już numer zgłoszenia', () => wejdzZNumerem(null, tresc.value), 'ghost vilda-auth-btn-subtle')
    ]));
  }
  const ramkaNumeru = sprawa => el('div', { class: 'vilda-wejscie-numer' }, [
    el('span', { text: 'Numer zgłoszenia' }), el('strong', {}, [sprawa.number.slice(0, 15), el('br'), sprawa.number.slice(15)])
  ]);
  function pobierzNumer(sprawa) {
    const tresc = ['Numer zgłoszenia do odzyskania dostępu do kartoteki', '', sprawa.number, '',
      'Kartoteka otworzy się: ' + otwarcie(sprawa), 'Numer działa do: ' + termin(sprawa.expiresAt), '',
      'Do wejścia potrzebny będzie ten numer i kod odzyskiwania. Kod trzymaj osobno.', ''].join('\r\n');
    const adres = w.URL.createObjectURL(new w.Blob(['\ufeff' + tresc], { type: 'text/plain;charset=utf-8' }));
    const plik = el('a', { href: adres, download: 'numer-zgloszenia.txt' });
    d.body.append(plik);
    plik.click();
    plik.remove();
    w.setTimeout(() => w.URL.revokeObjectURL(adres), 10000);
  }
  function kopiujNumer(sprawa) {
    const guzik = przycisk('Kopiuj numer', async () => {
      let wynik = 'Skopiowano';
      try { await w.navigator.clipboard.writeText(sprawa.number); } catch { wynik = 'Nie skopiowano. Przepisz numer.'; }
      guzik.textContent = wynik;
      w.setTimeout(() => { guzik.textContent = 'Kopiuj numer'; }, 3000);
    }, 'ghost');
    guzik.setAttribute('aria-live', 'polite');
    return guzik;
  }
  function pokazSprawe(sprawa, { kod: wpisanyKod, zPamieci } = {}) {
    if (teraz(sprawa) >= sprawa.opensAt) return wejdzZNumerem(sprawa, wpisanyKod, zPamieci);
    // Zegar urzadzenia moze sie spozniac, a zapisany termin mogl sie zmienic: probe zawsze rozstrzyga serwer.
    const inne = [zPamieci ? przycisk('Wejdź z tym numerem', () => wejdzZNumerem(sprawa, wpisanyKod, zPamieci), 'ghost vilda-auth-btn-subtle') : null,
      przycisk('Mam inny numer zgłoszenia', () => wejdzZNumerem(null, wpisanyKod), 'ghost vilda-auth-btn-subtle'),
      przycisk('Użyj innego kodu', () => wyslijKod(), 'ghost vilda-auth-btn-subtle')];
    const zapisNumeru = rodzaj => [przycisk('Pobierz numer do pliku', () => pobierzNumer(sprawa), rodzaj), kopiujNumer(sprawa)];
    const czyje = zPamieci ? skadZgloszenie(sprawa) : null, koniec = wierszStanu('Numer działa do', termin(sprawa.expiresAt));
    const zamknij = przycisk('Zamknij', () => api.start(), 'ghost');
    const ile = el('dd', { text: zostalo(sprawa) });
    const ekran = ekranKodu(sprawa.objected ? [
      tytul('Zgłoszenie', 'wstrzymane'), czyje,
      el('p', { class: 'vilda-auth-subtitle', text: 'Na urządzeniu z dostępem do tej kartoteki wybrano „To nie ja”.' }),
      el('dl', { class: 'vilda-wejscie-stan' }, [wierszStanu('Kartoteka otworzy się', otwarcie(sprawa)), wierszStanu('Dostęp', 'Tylko do odczytu', true), koniec]),
      wazne('To Twoje konto?', 'Jeśli masz urządzenie z kartoteką, zaloguj się z niego kodem QR. Jeśli nie, zachowaj kod i numer: po tym terminie odczytasz wszystkie dane.', true),
      ramkaNumeru(sprawa),
      el('div', { class: 'vilda-auth-actions' }, [przycisk('Zaloguj się kodem QR', () => api.kodQR()), ...zapisNumeru('ghost'), zamknij]), ...inne
    ] : [
      tytul('Zgłoszenie', 'przyjęte'), czyje,
      el('dl', { class: 'vilda-wejscie-stan' }, [
        wierszStanu('Kartoteka otworzy się', otwarcie(sprawa)), el('div', {}, [el('dt', { text: 'Zostało' }), ile]), koniec
      ]),
      ramkaNumeru(sprawa),
      wazne('Zapisz numer i zachowaj kod.', 'Do wejścia potrzebne będą oba. Bez numeru trzeba czekać od nowa, ale dane nie przepadną.', true),
      el('div', { class: 'vilda-auth-actions' }, [...zapisNumeru(), zamknij]), ...inne
    ]);
    api.pokaz(ekran);
    const zegar = w.setInterval(() => {
      if (!ekran.isConnected) return w.clearInterval(zegar);
      if (teraz(sprawa) < sprawa.opensAt) ile.textContent = zostalo(sprawa);
      else { w.clearInterval(zegar); wejdzZNumerem(sprawa, wpisanyKod, zPamieci); }
      return undefined;
    }, 15000);
    return true;
  }
  const skadZgloszenie = sprawa => el('p', { class: 'vilda-auth-subtitle', text: 'Zgłoszenie zapisane w tej przeglądarce: ' + termin(sprawa.openedAt) + '. Jeśli to nie Twoje, wybierz „Użyj innego kodu”.' });
  function wejdzZNumerem(sprawa, wpisanyKod, zPamieci) {
    const numer = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    numer.value = sprawa?.number || '';
    const tresc = poleKodu(wpisanyKod), haslo = el('input', { type: 'password', autocomplete: 'new-password' }), powtorz = el('input', { type: 'password', autocomplete: 'new-password' });
    const blad = poleBledu(), stop = (wezel, tekst) => { wezel.focus(); throw new Error(tekst); };
    const otworz = przycisk('Otwórz kartotekę', () => dzialaj());
    const dzialaj = wykonaj(otworz, blad, 'Otwieranie…', async aktualne => {
      const sejf = api.sejf(), wpisany = tresc.value.trim();
      let podany = sejf.recoveryCaseNumber(numer.value);
      if (!podany) stop(numer, 'Numer zgłoszenia ma 24 znaki. Sprawdź, czy jest wpisany w całości.');
      if (!wpisany) stop(tresc, 'Wklej kod odzyskiwania.');
      const sila = sejf.validatePasswordStrength?.(haslo.value);
      if (!haslo.value || sila?.ok === false) stop(haslo, sila?.message || 'Podaj nowe hasło.');
      if (haslo.value !== powtorz.value) stop(powtorz, 'Hasła nie są takie same.');
      const skrot = await skrotKodu(wpisany), wlasne = zgloszenia().filter(x => x.kod === skrot);
      // Numer podpowiedziany z pamieci mogl nalezec do innego kodu z tej samej przegladarki.
      if (podany === sprawa?.number && wlasne.length && !wlasne.some(x => x.number === podany)) podany = numer.value = wlasne[0].number;
      try {
        await sejf.importSyncCode(wpisany, haslo.value, { recoveryCase: podany });
      } catch (x) {
        const odrzucony = ['SYNC_RECOVERY_CASE_INVALID', 'SYNC_RECOVERY_CASE_USED'].includes(x?.code);
        if (odrzucony) {
          zapomnij(y => y.number === podany && y.kod === skrot);
          nowe.textContent = 'Wyślij nowe zgłoszenie';
        } else if (!x?.recoveryCase && !['SYNC_EPOCH_REPAIR_REQUIRED', 'SYNC_RECOVERY_INVALID'].includes(x?.code) && !wlasne.some(y => y.number === podany)) {
          // Odpowiedz mogla zginac po przyjeciu urzadzenia: wpisany recznie numer zostaje, zeby nie prosic o nowy.
          zapamietaj(skrot, { number: podany, openedAt: Date.now(), opensAt: Date.now(), expiresAt: Date.now() + 14 * 24 * 60 * MINUTA });
        }
        if (!x?.recoveryCase) throw x;
        zapamietaj(skrot, x.recoveryCase);
        if (aktualne()) pokazSprawe(x.recoveryCase, { kod: wpisany });
        return;
      }
      zapomnij(x => x.kod === skrot);
      // Takze po „Wstecz” w trakcie: konto jest juz otwarte, ekran logowania nie moze zostac nad nim.
      api.zamknij();
    });
    powtorz.addEventListener('keydown', zdarzenie => { if (zdarzenie.key === 'Enter') dzialaj(); });
    const nowe = przycisk(zPamieci ? 'Użyj innego kodu' : 'Wyślij nowe zgłoszenie', () => wyslijKod(tresc.value), 'ghost vilda-auth-btn-subtle');
    const po = sprawa && teraz(sprawa) >= sprawa.opensAt, wygasl = sprawa && teraz(sprawa) >= sprawa.expiresAt;
    const opis = !sprawa ? 'Podaj numer zgłoszenia i ten sam kod, którym je wysłano.'
      : wygasl ? 'Zapisany termin ważności numeru już minął, ale numer może jeszcze działać.'
        : !po ? 'Podaj kod, którym wysłano zgłoszenie. Jeśli jest za wcześnie, zobaczysz aktualny termin.'
          : sprawa.objected ? 'Minął termin podany w zgłoszeniu. Kartoteka otworzy się tylko do odczytu.' : 'Minęły 72 godziny od zgłoszenia.';
    api.pokaz(ekranKodu([
      po && !wygasl ? tytul('Możesz już', 'wejść') : tytul('Wejdź', 'z numerem'),
      el('p', { class: 'vilda-auth-subtitle', text: opis }),
      zPamieci ? skadZgloszenie(sprawa) : null,
      pole('Numer zgłoszenia', numer), pole('Kod odzyskiwania', tresc),
      pole('Nowe hasło na tym urządzeniu', haslo), pole('Powtórz nowe hasło', powtorz), blad,
      el('div', { class: 'vilda-auth-actions' }, [otworz, przycisk('Wstecz', () => api.inneUrzadzenie(), 'ghost')]),
      nowe
    ]));
    return true;
  }
  /** Dotychczasowy ekran kodu dostal od serwera zgloszenie zamiast konta. */
  function zgloszenie(sprawa, wpisanyKod, widoczny) {
    if (!api) return false;
    skrotKodu(wpisanyKod).then(skrot => zapamietaj(skrot, sprawa)).catch(() => {});
    return widoczny ? pokazSprawe(sprawa, { kod: wpisanyKod }) : true;
  }

  // ---- Oprawa wspolna dla ekranow wejscia ------------------------------------------------------------------------
  const EKRANY = ['startup', 'picker', 'setup', 'login', 'recovery', 'restore', 'import-kreator', 'pro'];
  function ozdoba(nakladka, ekran) {
    const rodzaj = EKRANY.find(x => ekran?.classList?.contains('vilda-auth-' + x));
    if (!rodzaj) return;
    nakladka.classList.add('vilda-wejscie');
    if (ekran.classList.contains('vilda-wejscie-start')) nakladka.querySelector('.vilda-auth-card')?.prepend(zakladkiGorne());
    else {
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
    powitanie, gosc, zgodaKrok1, sprawdzZgode, krok3, tekst4, aktywujPro, ozdoba, pokazano, kod, zgloszenie, znak: () => api?.znak?.()
  });
  d.addEventListener('vildaProAccessChanged', poZmianiePlanu);
  d.addEventListener('vilda:sync-status-changed', zdarzenie => {
    if (zdarzenie?.detail?.state !== 'disabled') return;
    try { const kto = osoba(); if (kto) w.localStorage.removeItem(CHCE_KOPII + kto); } catch { /* bez pamieci przegladarki nie ma zyczenia */ }
  });
  // Strona z modulem logowania w HTML, ktory sie nie wczytal: okno regulaminu mimo to.
  if (d.querySelector('script[src*="vilda_auth_ui.js"]')) w.addEventListener('load', dolaczRegulamin);
})(typeof window !== 'undefined' ? window : null);
