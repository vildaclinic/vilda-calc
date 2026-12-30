// Pomoc jest wspólna dla Startu i DocPro. W powłoce jej właścicielem jest
// dokument z nagłówkiem. Wczytane w tle ramki nie tworzą kontrolek ani dialogu.
(() => {
  'use strict';

  // Zachowaj warunkowe chowanie dawnej podpowiedzi przy wąskim formularzu.
  // W tym samym elemencie mogą pojawić się też inne komunikaty aplikacji.
  function watchComparisonHint() {
    const hint = document.getElementById('compareInstruction');
    if (!hint) return;
    let frame;
    function update() {
      const text = hint.textContent.replace(/\s+/gu, ' ');
      const standard =
        text.includes('Uzupełnij wymagane pola') &&
        text.includes('podaj imię') &&
        text.includes('pojawi się porównanie aktualnych danych z poprzednimi') &&
        hint.dataset.wwGuideEmbedded !== 'true' &&
        !hint.classList.contains('ww-compare-guide-host');
      const [first, second] = document.querySelectorAll('#calcForm > .half');
      const stacked =
        standard &&
        first &&
        second &&
        Math.abs(first.getBoundingClientRect().top - second.getBoundingClientRect().top) > 24;
      hint.classList.toggle(
        'ww-compare-instruction-suppressed',
        standard && (stacked || matchMedia('(max-width: 700px)').matches)
      );
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    new MutationObserver(schedule).observe(hint, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: ['class', 'style', 'hidden', 'data-ww-guide-embedded']
    });
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    update();
    schedule();
    setTimeout(schedule, 260);
  }

  function start() {
    watchComparisonHint();
    if (window.parent !== window || !window.VildaHtml) return;
    installHelp();
  }

  // Wyłącznie własne, stałe szablony. Nie podstawiamy danych z formularzy, konta ani adresu strony.
  function paint(node, markup) {
    window.VildaHtml.setTrustedHtml(node, markup, { context: 'tutorial:guide' });
  }

  function icon(name) {
    const svg = window.lucide.createElement(window.lucide.icons[name]);
    svg.classList.add('ww-ic');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    return svg;
  }

  const material = (mobile, drawer) => {
    const menu = drawer ? 'Otwórz menu w lewym górnym rogu i wybierz' : 'W menu po lewej wybierz';
    const steps = {
      pro: [
        [
          'Pacjent',
          'Zacznij od <em>pacjenta</em>',
          'Na ekranie <b>Start</b> wybierz <b>Gabinet</b>. W sekcji <b>Pacjenci</b> wpisz nazwisko lub datę urodzenia. Sprawdź dane i wybierz nazwisko, aby otworzyć kartę.',
          'UserRoundPlus',
          'Pacjenta nie ma w bazie?',
          'Pod komunikatem o braku wyników wybierz <b>Dodaj pacjenta</b>. Wypełnij formularz i zatwierdź dane.',
          'patient'
        ],
        [
          'Wizyta',
          'Zapisz <em>przebieg wizyty</em>',
          mobile
            ? 'W karcie pacjenta dotknij nazwiska u góry i wybierz <b>Nowa wizyta</b>. W zakładce <b>Analiza</b> wpisz pomiary. Aby zapisać zmiany, ponownie dotknij nazwiska.'
            : 'W nagłówku karty wybierz <b>Nowa wizyta</b>. W zakładce <b>Analiza</b> wpisz pomiary. Sprawdź wyniki i ustalenia, a następnie wybierz <b>Zakończ wizytę</b>.',
          'Save',
          'Zapis w trakcie pracy',
          mobile
            ? 'Wybierz <b>Zapisz zmiany</b>, aby kontynuować pracę. Po sprawdzeniu wpisu wybierz <b>Zakończ wizytę</b>.'
            : menu + ' <b>Zapisz zmiany</b>. Wizyta pozostanie otwarta.',
          'visit'
        ],
        [
          'Kontrola',
          'Przygotuj się <em>do kontroli</em>',
          'W zakładce <b>Historia wizyt</b> wybierz widok <b>Lista</b>. Otwórz poprzednią wizytę i sprawdź ustalenia. Następnie wybierz <b>Rozpocznij nową wizytę</b>.',
          'RefreshCw',
          'Pracujesz na innym urządzeniu?',
          'Użyj tego samego konta. Włącz synchronizację na obu urządzeniach i sprawdź, czy widzisz ostatni wpis.',
          'history'
        ]
      ],
      local: [
        [
          'Dane',
          'Zacznij od <em>pomiarów</em>',
          'Na ekranie <b>Start</b> podaj wiek lub datę urodzenia, sprawdź płeć i wpisz masę ciała w kilogramach oraz wzrost w centymetrach.',
          'ChartNoAxesCombined',
          'Gdzie są wyniki?',
          'Po uzupełnieniu danych wyniki pojawią się pod formularzem. Przed zapisem sprawdź wpisane wartości.',
          'results'
        ],
        [
          'Zapis',
          'Zapisz <em>dane pacjenta</em>',
          'Uzupełnij imię i nazwisko pacjenta. Sprawdź dane oraz pomiary. ' + menu + ' <b>Zapisz dane</b>.',
          'HardDrive',
          'Zapis w tej przeglądarce',
          'Konto bez PRO przechowuje kartotekę lokalnie. Dane nie synchronizują się automatycznie z innymi urządzeniami.',
          'visit'
        ],
        [
          'Powrót',
          'Otwórz <em>zapisaną kartę</em>',
          menu +
            ' <b>Baza pacjentów</b>. Wyszukaj pacjenta po imieniu i nazwisku. Wybierz nazwisko, aby otworzyć kartę.',
          'Files',
          'Przed zmianą urządzenia',
          'W ustawieniach otwórz <b>Kopie zapasowe pacjentów</b> i zapisz kopię do pliku.',
          'patient'
        ]
      ],
      guest: [
        [
          'Dane',
          'Zacznij <em>bez konta</em>',
          'Na ekranie <b>Start</b> podaj wiek, sprawdź płeć i wpisz masę ciała w kilogramach oraz wzrost w centymetrach.',
          'ShieldCheck',
          'Nie wpisuj imienia ani nazwiska',
          'Do obliczeń wystarczy wiek zamiast daty urodzenia. Bez konta nie zapiszesz kartoteki.',
          'visit'
        ],
        [
          'Wyniki',
          'Sprawdź <em>wyniki</em>',
          'Przewiń ekran poniżej formularza. Wyniki pojawiają się automatycznie. W sekcji <b>Centyle i BMI</b> sprawdzisz wynik dla wpisanych pomiarów.',
          'ChartSpline',
          'Pomiary dziecka',
          'Na siatce centylowej możesz porównać pomiar z wynikami dzieci w tym samym wieku i tej samej płci.',
          'results'
        ],
        [
          'Koniec',
          'Wyczyść <em>formularz</em>',
          'Po obliczeniach wybierz <b>Wyczyść wszystkie pola</b> pod formularzem. Przed kolejnym obliczeniem upewnij się, że nie ma w nim poprzednich danych.',
          'ShieldCheck',
          'Na wspólnym urządzeniu',
          'Przeglądarka może przywrócić formularz po zamknięciu karty. Zawsze sprawdź, czy pola są puste.',
          'privacy'
        ]
      ],
      doc: [
        [
          'Moduł',
          'Poznaj <em>DocPro</em>',
          'W DocPro sprawdzisz informacje kliniczne i wykonasz obliczenia. To moduł edukacyjny dla lekarzy korzystających z planu <b>Vilda PRO</b>.',
          'Stethoscope',
          'Gdzie prowadzić dokumentację?',
          'Na ekranie <b>Start</b> wybierz <b>Gabinet</b>. Tam udokumentujesz przebieg leczenia.',
          'visit'
        ],
        [
          'Wiedza',
          'Sprawdź <em>znaczenie skrótu</em>',
          'Chcesz sprawdzić, co oznacza <b>pTNM</b>? Otwórz <b>Rak tarczycy u dzieci</b> i wybierz <b>Informacje dodatkowe</b>.',
          'BookOpen',
          'Słownik pojęć',
          'Rozwiń hasło <b>pTNM</b>, aby przeczytać objaśnienie klasyfikacji pooperacyjnej.',
          'book'
        ],
        [
          'Obliczenia',
          'Wypróbuj <em>kalkulator</em>',
          'Otwórz <b>Kalkulator Z‑score</b>. Pobierz <b>Przykładowy plik OLAF (XLSX)</b> i wybierz <b>Dane OLAF</b>.',
          'Calculator',
          'Jak uzyskać wynik?',
          'Wskaż pobrany plik i wybierz <b>Oblicz Z‑score</b>. Wyniki znajdziesz w nowym arkuszu.',
          'calculator'
        ]
      ]
    };
    return steps;
  };

  // Ilustracje z zatwierdzonej makiety. Lokalne identyfikatory gradientów i masek.
  const artwork = (() => {
    const grad = (id, a, b, c, rot = 'x1="0" x2="0.85" y1="0" y2="1"') =>
      '<linearGradient id="ww-art-' +
      id +
      '" ' +
      rot +
      '><stop stop-color="' +
      a +
      '"/><stop offset=".5" stop-color="' +
      b +
      '"/><stop offset="1" stop-color="' +
      c +
      '"/></linearGradient>';
    const fill = (n) => 'fill="url(#ww-art-' + n + ')"';
    const fg = (n) => 'filter="url(#ww-art-' + n + ')"';
    const defs =
      '<defs>' +
      grad('folderBack', '#03aca9', '#01888a', '#00505d') +
      grad('folder', '#65e8d1', '#12b6ac', '#007b82') +
      grad('paper', '#fff', '#fff', '#e4f5f4') +
      grad('edge', '#f6ffff', '#a9ddd8', '#73bab6') +
      grad('ring', '#fff', '#e0f9f6', '#8acbc8') +
      grad('glass', '#cef7ef', '#edfffc', '#ade4e0') +
      grad('rubber', '#004756', '#02767b', '#003d51', 'x1="0" y1="0" x2="1" y2="0"') +
      grad('green', '#6be5c2', '#12b6a4', '#008482') +
      grad('shade', '#89e8d7', '#bbeee4', '#ffffff', 'x1="0" x2="0" y1="0" y2="1"') +
      grad('surface', '#cafff3', '#6ed2c7', '#16a9a9') +
      ['shadow', 'light', 'dark']
        .map(
          (k, i) =>
            '<filter id="ww-art-' +
            k +
            '" x="-60%" y="-70%" width="240%" height="260%" color-interpolation-filters="sRGB"><feDropShadow dx="' +
            [1, 0, 1][i] +
            '" dy="' +
            [14, 4, 8][i] +
            '" stdDeviation="' +
            [12, 3, 6][i] +
            '" flood-color="#034c56" flood-opacity="' +
            [0.23, 0.14, 0.24][i] +
            '"/></filter>'
        )
        .join('') +
      '<clipPath id="ww-art-loupe"><circle r="41"/></clipPath></defs>';
    const lines = (x, y, w, short, d = 13, sw = 5) =>
      '<path d="M' +
      x +
      ' ' +
      y +
      'h' +
      w +
      'm-' +
      w +
      ' ' +
      d +
      'h' +
      short +
      '" stroke="#b3dbd9" stroke-linecap="round" stroke-width="' +
      sw +
      '"/>';
    const avatar = (x, y, s) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><circle r="23" fill="#d2f3ee"/><circle cy="-6" r="7" ${fill('folder')}/><path d="M-13 12C-13 -2 13 -2 13 12V14H-13Z" ${fill('folderBack')}/></g>`;
    const logo = (x, y, s) => `<image href="logo_znak.webp" width="${s}" height="${s}" x="${x}" y="${y}"/>`;
    const folder = `<g transform="rotate(-8 189 181)" ${fg('shadow')}>
 <path d="M65 241V94Q65 78 81 78H147C162 78 164 93 178 93H298Q315 93 315 111L311 234Q311 262 290 262H89Q65 262 65 241Z" ${fill('folderBack')} stroke="#007d80"/>
 <path d="M66 107V94Q66 79 82 79H147C162 79 164 94 178 94H299" fill="none" stroke="#52d2c3" stroke-width="2"/>
 <g transform="rotate(13 200 151)"><rect x="101" y="58" width="192" height="166" rx="14" ${fill('edge')}/><rect x="101" y="56" width="192" height="166" rx="14" fill="#e1f7f5"/></g>
 <g transform="rotate(5 185 159)" ${fg('light')}>
 <rect x="92" y="44" width="188" height="200" rx="14" ${fill('paper')} stroke="#d4eeee"/>
 ${avatar(130, 87, 1.08)}${lines(172, 82, 60, 45, 13, 6)}${logo(241, 57, 25)}
 <path d="M112 123H253" stroke="#c1dfdf" stroke-width="1.5"/>
 <path d="M112 155H143L151 142L162 166L175 130L188 163L199 148H255" stroke="#06aaa7" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
 </g>
 <path d="M64 238L49 143Q47 125 64 125H119Q131 125 136 135L146 151C150 158 155 160 166 160L295 160Q311 160 314 178L327 244C330 258 323 267 309 267H93Q69 267 64 238Z" ${fill('folder')} stroke="#4cd0c4" stroke-width="1"/>
 <path d="M61 216L49 143Q47 125 64 125H119Q131 125 136 135L146 151C150 158 155 160 166 160L295 160Q311 160 314 178" stroke="#c9fff5" stroke-width="2.1" fill="none"/>
 <path d="M66 239C71 260 77 264 95 264H310Q326 264 327 252" fill="none" stroke="#00737b" opacity=".32" stroke-width="4"/>
 <g transform="translate(128 207)" ${fg('light')}><rect x="-9" y="-26" width="18" height="52" rx="4" fill="white"/><rect x="-26" y="-9" width="52" height="18" rx="4" fill="white"/></g></g>
 <g transform="translate(270 177) rotate(-39)" ${fg('dark')}>
 <rect x="-7" y="42" width="14" height="42" fill="#086769"/>
 <rect x="-13" y="65" width="26" height="71" rx="12" ${fill('rubber')}/>
 <path d="M5 74V121" stroke="#66acac" stroke-width="2" opacity=".6" stroke-linecap="round"/>
 <rect x="-13" y="65" width="26" height="7" rx="3.5" ${fill('ring')}/>
 <circle cy="3" r="54" fill="#137576"/><circle r="54" ${fill('ring')} stroke="white" stroke-width="1.5"/>
 <circle r="43" fill="#55b5b3"/><circle r="41" ${fill('glass')}/>
 <g clip-path="url(#ww-art-loupe)" transform="rotate(30)">${avatar(0, 0, 1.51)}
 <path d="M-66 16L4 -65H30L-52 35Z" fill="#fff" opacity=".5"/>
 <path d="M-35 47L41 -42" stroke="white" stroke-width="7" opacity=".38"/></g>
 <path d="M-43 -17A46 46 0 0 1 4 -46" stroke="white" stroke-linecap="round" stroke-width="3" fill="none"/></g>`;
    const seal = (type) =>
      `<g transform="translate(279 214)" ${fg('dark')}><circle r="59" ${fill('ring')}/><circle r="50" ${fill('green')} stroke="white" stroke-width="1.4"/>${type === 'time' ? '<g stroke="white" stroke-width="4" stroke-linecap="round" fill="none"><circle r="34"/><path d="M0 -19V0L17 11"/></g>' : type === 'lock' ? '<g fill="white"><path fill="none" stroke="white" stroke-width="6" d="M-15 -4V-14A15 15 0 1 1 15 -14V-4"/><rect x="-25" y="-5" rx="6" width="50" height="33"/><path d="M0 8V17" stroke="#008982" stroke-width="6" stroke-linecap="round"/></g>' : '<path d="M-22 0L-6 16L24 -16" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="10" fill="none"/>'}</g>`;
    const check =
      `<g transform="rotate(-10 190 150)" ${fg('shadow')}>
 <rect x="82" y="37" width="210" height="244" rx="20" ${fill('folderBack')}/><rect x="80" y="32" width="210" height="244" rx="20" ${fill('folder')} stroke="#67e2d0" stroke-width="1.5"/>
 <rect x="94" y="48" width="182" height="212" rx="10" ${fill('edge')}/><rect x="94" y="44" width="182" height="210" rx="10" ${fill('paper')}/>
 <rect x="141" y="24" width="88" height="37" rx="11" ${fill('rubber')} ${fg('light')}/><path d="M157 47H213" stroke="#80d5c9" stroke-width="4" stroke-linecap="round"/>
 ${logo(113, 81, 35)}${lines(165, 91, 80, 54)}
 ${[148, 184, 220].map((y) => '<g transform="translate(127 ' + y + ')"><rect x="-12" y="-12" width="24" height="24" rx="6" fill="#cdf2ec"/><path d="M-6 0L-2 4L6 -5" fill="none" stroke="#029f9a" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>' + lines(30, -5, 83, 56, 10, 4) + '</g>').join('')}
 </g>` + seal('ok');
    const chart = (type) =>
      `<g transform="rotate(-7 200 148)" ${fg('shadow')}>
 <rect x="79" y="44" width="234" height="183" rx="17" ${fill('folder')} transform="rotate(14 198 139)"/>
 <rect x="57" y="58" width="250" height="191" rx="18" ${fill('edge')}/><rect x="57" y="54" width="250" height="190" rx="18" ${fill('paper')}/>
 ${logo(77, 71, 36)}${lines(131, 83, 83, 57)}
 <path d="M80 132H285M80 162H285M80 192H285M80 222H285" stroke="#c6e4e6" stroke-dasharray="4 3" />
 <path d="M81 202L121 176L151 184L195 148L235 154L277 121V221H81Z" ${fill('shade')}/>
 <path d="M81 202L121 176L151 184L195 148L235 154L277 121" fill="none" stroke="#00a299" stroke-width="4" stroke-linecap="round"/>
 ${[
   [81, 202],
   [121, 176],
   [151, 184],
   [195, 148],
   [235, 154],
   [277, 121]
 ]
   .map(
     ([x, y]) =>
       '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="white" stroke="#008885" stroke-width="3"/>'
   )
   .join('')}
 </g>` + seal(type);
    const book = `<g transform="rotate(-8 195 155)" ${fg('shadow')}>
 <rect x="88" y="46" width="207" height="238" rx="21" ${fill('folderBack')}/>
 <rect x="94" y="240" width="197" height="35" rx="12" ${fill('edge')}/>
 <path d="M108 253H290M108 264H290" stroke="#77bcbc" stroke-width="2"/>
 <path d="M233 243H265V290L249 279L233 290Z" ${fill('rubber')}/>
 <path d="M109 28H276Q296 28 296 48V228Q296 245 277 245H112Q88 245 88 267V50Q88 28 109 28Z" ${fill('folder')} stroke="#a7fff5" stroke-width="2"/>
 <path d="M118 33V238" stroke="#fff" opacity=".55" stroke-width="3"/>
 <path d="M157 175H255M174 193H238" stroke="#bafbf3" stroke-width="7" stroke-linecap="round"/>
 <circle cx="205" cy="106" r="44" ${fill('paper')} ${fg('light')}/>${logo(178,79,54)}
 </g>`;
    const calculator = `<g transform="rotate(9 195 155)" ${fg('shadow')}>
 <rect x="92" y="36" width="206" height="250" rx="30" ${fill('folderBack')}/>
 <rect x="92" y="25" width="206" height="250" rx="30" ${fill('folder')} stroke="#adfdf5" stroke-width="2"/>
 <rect x="110" y="44" width="170" height="62" rx="14" ${fill('rubber')}/>
 <path d="M200 86H211M224 86H235M248 86H259" stroke="#9cf9e3" stroke-width="6" stroke-linecap="round"/>
 ${Array.from({ length: 9 }, (_, i) =>
    `<rect x="${111 + (i % 3) * 59}" y="${122 + Math.floor(i / 3) * 47}" width="49" height="39" rx="11" ${fill(i === 8 ? 'rubber' : 'paper')} ${fg('light')}/>`
  ).join('')}
 <path d="M125 142H146M135 132V152M184 142H205M245 134L261 150M245 150L261 134" stroke="#007578" stroke-linecap="round" stroke-width="5"/>
 <path d="M244 230H263M244 240H263" stroke="#fff" stroke-linecap="round" stroke-width="4"/>
 </g>`;
    const icons = {
      book,
      calculator,
      patient: folder,
      visit: check,
      history: chart('time'),
      results: chart('ok'),
      privacy: chart('lock')
    };
    return { defs, icons };
  })();

  const sidebar = matchMedia('(min-width: 992px)');
  function usesDrawer() {
    return !sidebar.matches || document.documentElement.classList.contains('vilda-phone');
  }

  function openGuide(mode, opener, onDismiss) {
    const dialog = document.createElement('dialog');
    dialog.id = 'ww-guide';
    dialog.className = 'ww-onboarding-overlay is-open';
    dialog.setAttribute('aria-labelledby', 'ww-heading');
    const select = (selector) => dialog.querySelector(selector);
    paint(
      dialog,
      `
      <div class="ww-wrap">
        <div class="ww-heading">
          <img src="logo_znak.webp" alt="">
          <span id="ww-heading">Pierwsze kroki</span>
          <button type="button" id="ww-close" aria-label="Zamknij pomoc"></button>
        </div>
        <div class="ww-scene" aria-hidden="true">
          <div class="ww-radar"><i></i><i></i><i></i></div>
          <svg viewBox="0 0 390 310" focusable="false">${artwork.defs}<g data-drawing></g></svg>
        </div>
        <div class="ww-steps" role="group" aria-label="Wybierz krok">
          <button type="button"><span></span><b></b></button><i></i>
          <button type="button"><span></span><b></b></button><i></i>
          <button type="button"><span></span><b></b></button>
        </div>
        <article aria-live="polite" aria-atomic="true">
          <h1 id="ww-headline" tabindex="-1" autofocus></h1>
          <p id="ww-description"></p>
          <div class="ww-tip"><span id="ww-symbol"></span>
            <div><h2 id="ww-tipTitle"></h2><p id="ww-advice"></p></div>
          </div>
        </article>
        <div class="ww-actions">
          <button type="button" id="ww-back">Wstecz</button>
          <button type="button" id="ww-skip">Pomiń przewodnik</button>
          <button type="button" id="ww-next"></button>
        </div>
      </div>`
    );
    // Karta przenosi działania do paska pacjenta przy 680 px. Menu boczne zmienia się osobno.
    const compact = matchMedia('(max-width: 680px)');
    const buttons = Array.from(dialog.querySelectorAll('.ww-steps button'));
    const headline = select('#ww-headline');
    const next = select('#ww-next');
    const back = select('#ww-back');
    const skip = select('#ww-skip');
    const close = select('#ww-close');
    const drawing = select('[data-drawing]');
    close.append(icon('X'));
    back.prepend(icon('ArrowLeft'));
    let index = 0;

    function redraw() {
      const steps = material(compact.matches, usesDrawer())[mode];
      const [, title, description, symbol, hintTitle, hint, picture] = steps[index];
      buttons.forEach((button, i) => {
        button.querySelector('span').replaceChildren(i < index ? icon('Check') : String(i + 1));
        button.querySelector('b').textContent = steps[i][0];
        button.setAttribute('aria-label', 'Krok ' + (i + 1) + ' z ' + steps.length + '. ' + steps[i][0]);
        button.classList.toggle('ww-done', i < index);
        if (i === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      paint(drawing, artwork.icons[picture]);
      paint(headline, title);
      paint(select('#ww-description'), description);
      select('#ww-symbol').replaceChildren(icon(symbol));
      select('#ww-tipTitle').textContent = hintTitle;
      paint(select('#ww-advice'), hint);
      back.hidden = index === 0;
      skip.hidden = !back.hidden;
      const last = index === steps.length - 1;
      next.replaceChildren(last ? 'Gotowe' : 'Dalej', icon(last ? 'Check' : 'ArrowRight'));
      dialog.scrollTop = 0;
    }

    function move(step, focus = true) {
      if (step < 0 || step >= buttons.length) return;
      index = step;
      redraw();
      if (focus) headline.focus({ preventScroll: true });
    }

    function dismiss(restore = true) {
      compact.removeEventListener('change', redraw);
      sidebar.removeEventListener('change', redraw);
      dialog.close();
      dialog.remove();
      onDismiss();
      if (restore && opener?.isConnected) opener.focus({ preventScroll: true });
    }

    buttons.forEach((button, i) => {
      button.onclick = () => move(i, false);
    });
    skip.onclick = close.onclick = () => dismiss();
    back.onclick = () => move(index - 1);
    next.onclick = () => (index === buttons.length - 1 ? dismiss() : move(index + 1));
    dialog.oncancel = (event) => {
      event.preventDefault();
      dismiss();
    };
    let backdrop;
    dialog.onpointerdown = (event) => {
      backdrop = event.target === dialog;
    };
    dialog.onclick = (event) => {
      event.stopPropagation();
      if (event.target === dialog && backdrop) dismiss();
    };
    dialog.onkeydown = (event) => {
      event.stopPropagation();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault();
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (['ArrowRight', 'ArrowLeft'].includes(event.key)) {
        event.preventDefault();
        move(index + (event.key === 'ArrowRight' ? 1 : -1));
      }
    };
    redraw();
    document.body.append(dialog);
    dialog.showModal();
    compact.addEventListener('change', redraw);
    sidebar.addEventListener('change', redraw);
    return { mode, dismiss };
  }

  // Najpierw ustalamy, która strona rzeczywiście jest na wierzchu.
  // Numer PWZ, plan i ekran potwierdzenia nadal obsługuje DocPro.
  function visiblePage() {
    const shell = window.VildaShell;
    if (!shell) return document;
    if (!['start', 'docpro'].includes(shell.getCurrentRoute())) return null;
    const frame = document.querySelector('#appPanes > iframe.app-pane:not([hidden])');
    return frame?.contentDocument ?? null;
  }

  const gates = ['consent-banner', 'professionalOverlay', 'rememberPwzOverlay'];

  // Nakładka powłoki nie może przykryć komunikatu o ochronie danych ani
  // potwierdzenia w ramce. Szuflada zamyka się przy przekazaniu fokusu.
  function blocked(doc) {
    if (doc.documentElement.classList.contains('vilda-auth-locked')) return true;
    if (gates.some(id => doc.getElementById(id)?.getClientRects().length)) return true;
    for (const layer of doc.querySelectorAll('dialog[open], [aria-modal="true"]')) {
      if (!layer.closest('#ww-guide, [data-vilda-chrome-drawer]') && layer.getClientRects().length) return true;
    }
    return false;
  }

  function modeFor(page) {
    if (!page?.body) return null;
    const win = page.defaultView;
    if (!win?.VildaAuthUI?.isBootReady?.() || blocked(page) || (page !== document && blocked(document))) return null;
    const docPro = page.location.pathname.endsWith('/docpro.html');
    if (win.VildaAuthUI.isGuestMode?.() || win.VildaGuestMode) return docPro ? null : 'guest';
    if (!win.VildaVault?.isUnlocked?.()) return null;
    if (win.VildaProAccess?.hasAccess()) return docPro ? 'doc' : 'pro';
    return docPro ? null : 'local';
  }

  function installHelp() {
    const events = [
      'vilda:auth-boot-settled',
      'vilda:session-changed',
      'vilda:guest-mode-changed',
      'vildaProAccessChanged',
      'vilda:auth-hidden'
    ];
    const panes = document.getElementById('appPanes');
    let activePage,
      guide,
      queued = false;
    const hostObserver = new MutationObserver(schedule);
    const pageObserver = new MutationObserver(schedule);
    sidebar.addEventListener('change', schedule);

    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(refresh);
    }

    function observePage(page) {
      if (page !== activePage) {
        if (activePage) events.forEach((name) => activePage.removeEventListener(name, schedule));
        activePage = page;
        if (page) events.forEach((name) => page.addEventListener(name, schedule));
      }
      pageObserver.disconnect();
      if (!page?.body) return;
      if (page !== document) {
        pageObserver.observe(page.documentElement, { attributeFilter: ['class'] });
        pageObserver.observe(page.body, { childList: true });
      }
      for (const gate of gates) {
        const node = page.getElementById(gate);
        if (node) pageObserver.observe(node, { attributeFilter: ['class', 'style', 'hidden'] });
      }
    }

    function open(event) {
      event.stopPropagation();
      const page = visiblePage();
      const mode = modeFor(page);
      if (!mode || page !== activePage || guide) return;
      const button = event.currentTarget;
      const fromDrawer = button.closest('[data-vilda-chrome-drawer]');
      if (fromDrawer) window.VildaChrome.closeDrawer({ reason: 'handoff' });
      const origin = fromDrawer ? document.querySelector('[data-vilda-chrome-menu-btn]') : button;
      guide = openGuide(mode, origin, () => {
        guide = null;
      });
    }

    function launcher() {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.wwHelpOpen = '';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-label', 'Pomoc');
      const label = document.createElement('span');
      label.textContent = 'Pomoc';
      button.append(icon('CircleHelp'), label);
      button.onclick = open;
      return button;
    }

    // Gdy nagłówek pokazuje pacjenta lub stan zapisu, zachowujemy całą
    // szerokość tego pola. Pomoc jest wtedy w nawigacji bocznej i w szufladzie.
    function refresh() {
      queued = false;
      const page = visiblePage();
      const mode = modeFor(page);
      if (guide && (page !== activePage || mode !== guide.mode)) guide.dismiss(false);
      observePage(page);
      const search = document.getElementById('vildaHeaderSearch');
      if (!search) return;
      const status = document.getElementById('vildaHeaderSaveStatus');
      if (status) hostObserver.observe(status, { attributeFilter: ['hidden', 'data-header-patient'] });
      // Na komputerze stan zapisu jest także w menu. Samo wpisanie
      // pomiaru bez wybrania pacjenta nie przesuwa wtedy przycisku.
      const busy = status && !status.hidden && (usesDrawer() || status.hasAttribute('data-header-patient'));
      let header = search.parentElement.querySelector('[data-ww-help-open]');
      if (mode && !busy && !header) {
        header = launcher();
        search.before(header);
      }
      if (header && header.hidden !== (!mode || busy)) header.hidden = !mode || busy;
      for (const nav of document.querySelectorAll('.sidebar-nav, .chrome-drawer-nav')) {
        let row = nav.querySelector('[data-ww-help-row]');
        if (mode && busy && !row) {
          const list = nav.querySelector('.chrome-menu-clinical > ul');
          if (!list) continue;
          row = document.createElement('li');
          row.dataset.wwHelpRow = '';
          const button = launcher();
          button.className = nav.classList.contains('sidebar-nav') ? 'sidebar-link' : 'chrome-drawer-btn';
          row.append(button);
          list.append(row);
        }
        if (row && row.hidden !== (!mode || !busy)) row.hidden = !mode || !busy;
      }
    }

    hostObserver.observe(document.documentElement, { attributeFilter: ['class'] });
    hostObserver.observe(document.body, { childList: true });
    const banner = document.getElementById('consent-banner');
    if (banner) hostObserver.observe(banner, { attributeFilter: ['style', 'class', 'hidden'] });
    if (panes) {
      hostObserver.observe(panes, { childList: true, subtree: true, attributeFilter: ['hidden'] });
      panes.addEventListener('load', schedule, true);
      events.forEach((name) => document.addEventListener(name, schedule));
    }
    window.addEventListener('pageshow', schedule);
    window.addEventListener('pagehide', () => guide?.dismiss(false));
    refresh();
  }

  if (typeof window.vildaOnReady === 'function') window.vildaOnReady('tutorial:boot', start);
  else if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
