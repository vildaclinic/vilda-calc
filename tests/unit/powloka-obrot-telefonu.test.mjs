import { describe, expect, it, vi } from 'vitest';
import { nasluchy, powloka } from '../support/powloka-harness.mjs';

// Cały produkcyjny vilda_shell.js. Atrapa pozwala rozdzielić sygnały, które
// Safari może doręczyć w innych klatkach: viewport, orientacja i chrome.
function telefon({ phone = true, standalone = false } = {}) {
  const writes = [], observers = [];
  const geometry = { top: 59, header: 91, dock: 105, viewport: 956, layout: 956 };
  let main, header, dock;
  const p = powloka(null, (win, doc) => {
    if (phone) doc.documentElement.classList.add('vilda-phone');
    win.innerWidth = 440; win.innerHeight = 956; win.cancelAnimationFrame = win.clearTimeout;
    Object.defineProperty(doc.documentElement, 'clientHeight', { get: () => geometry.layout });
    win.navigator.userAgent = 'iPhone';
    win.navigator.standalone = standalone;
    win.visualViewport = nasluchy({ scale: 1, offsetTop: 0, get height() { return geometry.viewport; } });
    main = doc.createElement('main'); header = doc.createElement('header'); dock = doc.createElement('nav');
    Object.defineProperty(main.style, 'height', {
      get: () => writes.at(-1), set(value) { writes.push(value); },
    });
    Object.defineProperty(header, 'offsetTop', { get: () => geometry.top });
    header.getBoundingClientRect = () => ({ height: geometry.header });
    dock.getBoundingClientRect = () => {
      const top = geometry.layout - geometry.dock, height = Math.min(geometry.dock, 84);
      return { top, height, bottom: top + height };
    };
    const oldGetById = doc.getElementById;
    doc.getElementById = (id) => id === 'mobileBottomDock' ? dock : oldGetById(id);
    const create = doc.createElement;
    doc.createElement = (tag) => {
      const element = create(tag);
      if (tag === 'iframe') {
        const child = element.contentDocument, getById = child.getElementById;
        child.getElementById = (id) => child.body.children.find(node => node.id === id) || getById(id);
      }
      return element;
    };
    doc.querySelector = (selector) => selector === '.app-shell-main' ? main : selector === 'header' ? header : null;
    win.ResizeObserver = class {
      constructor(callback) { this.callback = callback; this.nodes = new Set(); observers.push(this); }
      observe(node) { this.nodes.add(node); }
      unobserve(node) { this.nodes.delete(node); }
    };
    win.scrollTo = vi.fn(() => { win.scrollY = 0; });
  });
  const frame = p.load('docpro');
  p.tick(100); writes.length = 0;
  function resize({ width = 956, height = 440, mode = true, focused = false, keyboard = 0, visualHeight = height - keyboard } = {}) {
    p.win.innerWidth = width; p.win.innerHeight = height - keyboard;
    geometry.layout = height; geometry.viewport = visualHeight;
    geometry.top = mode ? 0 : 59; geometry.header = mode ? 52 : 91; geometry.dock = mode ? 77 : 105;
    if (focused) frame.contentDocument.activeElement = { tagName: 'INPUT', getAttribute: () => 'text' };
    p.doc.documentElement.classList.toggle('vilda-phone-landscape', mode);
    p.doc.dispatchEvent({ type: 'vilda:phone-layout-changed', detail: { phone, landscape: mode } });
    p.win.dispatchEvent({ type: 'resize' });
    p.win.visualViewport.dispatchEvent({ type: 'resize' });
    p.win.dispatchEvent({ type: 'orientationchange' });
  }
  return { p, frame, writes, geometry, observers, main, header, dock, resize };
}

describe('powłoka — zaniżony visualViewport w pionie po powrocie z tła', () => {
  it('w PWA nie skraca panelu ani rezerwy Docka przy wznowieniu, kolejnych pomiarach i powrocie do pionu', () => {
    const h = telefon({ standalone: true });
    const spacer = h.frame.contentDocument.body.children.find(el => el.id === 'vilda-shell-dock-spacer');
    h.p.doc.hidden = true;
    h.p.doc.dispatchEvent({ type: 'visibilitychange' });
    h.geometry.viewport = 320;
    h.p.doc.hidden = false;
    h.p.doc.dispatchEvent({ type: 'visibilitychange' });
    h.p.win.dispatchEvent({ type: 'pageshow', persisted: true });
    h.p.win.visualViewport.dispatchEvent({ type: 'resize' });
    h.p.tick(250);
    expect(h.writes).toEqual([]);
    expect(spacer.style.height).toBe('105px');
    h.resize();
    h.p.tick(16);
    h.resize({ width: 440, height: 956, mode: false, visualHeight: 320 });
    h.p.tick(16);
    expect(h.writes).toEqual(['388px', '806px']);
    expect(spacer.style.height).toBe('105px');
  });

  it.each([
    ['zwykłe Safari', h => { h.p.win.navigator.standalone = false; }],
    ['powiększenie', h => { h.p.win.visualViewport.scale = 1.5; }],
    ['obszar przesunięty nad klawiaturą', h => { h.p.win.visualViewport.offsetTop = 300; }],
    ['Dock ukryty przez klawiaturę', h => { h.dock.classList.add('is-keyboard-hidden'); }],
    ['edycja w powłoce', h => { h.p.doc.activeElement = { shadowRoot: { activeElement: { closest: () => true } } }; }],
    ['brak Docka', h => { h.geometry.dock = 0; }],
    ['rozbieżne wysokości okna i dokumentu', h => { h.p.win.innerHeight = 600; }],
  ])('zachowuje dotychczasowy pomiar – %s', (_, setup) => {
    const h = telefon({ standalone: true });
    setup(h);
    h.geometry.viewport = 600;
    h.p.doc.dispatchEvent({ type: 'visibilitychange' });
    expect(h.writes).toEqual(['450px']);
  });

  it('w poziomie zachowuje świeży odczyt również w zainstalowanej PWA', () => {
    const h = telefon({ standalone: true });
    h.resize({ visualHeight: 350 });
    h.p.tick(16);
    expect(h.writes).toEqual(['298px']);
  });

  it('w PWA z aktywnym polem nie zmienia fokusu, wysokości ani przewinięcia nad klawiaturą', () => {
    const h = telefon({ standalone: true });
    const input = { tagName: 'INPUT', getAttribute: () => 'text' };
    h.frame.contentDocument.activeElement = { shadowRoot: { activeElement: input } };
    h.geometry.viewport = 320;
    h.p.win.scrollY = 38;
    h.p.doc.dispatchEvent({ type: 'visibilitychange' });
    h.p.win.visualViewport.dispatchEvent({ type: 'resize' });
    h.p.tick(250);
    expect(h.writes).toEqual([]);
    expect(h.frame.contentDocument.activeElement.shadowRoot.activeElement).toBe(input);
    expect(h.p.win.scrollY).toBe(38);
    expect(h.p.win.scrollTo).not.toHaveBeenCalled();
  });
});

describe('powłoka — spójny pomiar przy obrocie telefonu', () => {
  it('zmiana trybu uzgadnia wysokość od razu, a reszta zdarzeń nie dodaje zapisu ani poprawki po 200 ms', () => {
    const h = telefon(); h.resize();
    expect(h.writes).toEqual(['388px']);
    h.p.tick(15); expect(h.writes).toEqual(['388px']);
    h.p.tick(1); expect(h.writes).toEqual(['388px']);
    expect([...h.p.timery.values()].some(timer => timer.ms === 200)).toBe(false);
    h.p.tick(250); expect(h.writes).toEqual(['388px']);
  });

  it('safe-area-first nie pozostawia wysokości portretu w pierwszej docelowej klatce poziomej', () => {
    const h = telefon();
    h.geometry.top = 0; // Nowe insets, lecz dokument i nagłówek nadal pionowe.
    h.observers[0].callback([{ target: h.p.doc.body }]); h.p.tick(16);
    expect(h.writes).toEqual(['865px']);
    // Kolejny observer zdążył już zamówić następne rAF przed zmianą trybu.
    h.observers[0].callback([{ target: h.p.doc.body }]);
    h.resize();
    expect(h.writes.at(-1), 'nie czekamy na kolejną klatkę z 865px + 52px = 917px').toBe('388px');
    h.p.tick(16); expect(h.writes).toEqual(['865px', '388px']);
  });

  it('wczesna fizyczna orientacja nie wymusza nieaktualnego rozmiaru', () => {
    const h = telefon();
    h.p.win.dispatchEvent({ type: 'orientationchange' });
    h.p.tick(16); expect(h.writes).toEqual([]);
    h.resize(); h.p.tick(16);
    expect(h.writes).toEqual(['388px']);
    h.p.win.dispatchEvent({ type: 'orientationchange' });
    h.p.tick(250); expect(h.writes).toEqual(['388px']);
  });

  it('rzeczywista późniejsza zmiana nagłówka odświeża wysokość przez ResizeObserver', () => {
    const h = telefon(); h.resize(); h.p.tick(16);
    const observer = h.observers.find(o => o.nodes.has(h.header));
    expect(observer.nodes.has(h.dock)).toBe(true);
    expect(observer.nodes.has(h.main), 'nie obserwujemy wysokości, którą sami zapisujemy').toBe(false);
    h.geometry.header = 56;
    observer.callback([{ target: h.header }]); observer.callback([{ target: h.header }]);
    expect(h.writes, 'RO uzgadnia wysokość jeszcze przed malowaniem').toEqual(['388px', '384px']);
    h.p.tick(250); expect(h.writes, 'echo observera nie powoduje pętli ani kolejnych zapisów').toEqual(['388px', '384px']);
  });

  it('późny safe-area przesuwa nagłówek bez zmiany jego wysokości — content-box body uruchamia pomiar', () => {
    const h = telefon(); h.resize(); h.p.tick(16);
    const observer = h.observers.find(o => o.nodes.has(h.p.doc.body));
    expect(observer).toBeTruthy();
    h.geometry.top = 6;
    observer.callback([{ target: h.p.doc.body }]);
    expect(h.writes, 'sam inset nie wymaga oczekiwania na kolejne rAF').toEqual(['388px', '382px']);
    h.p.tick(16); expect(h.writes).toEqual(['388px', '382px']);
  });

  it('zmiana Docka aktualizuje rezerwę w aktywnym i ukrytym dokumencie w tej samej klatce', () => {
    const h = telefon();
    h.p.shell.navigate('start'); const other = h.p.load('start'); h.p.shell.navigate('docpro');
    h.resize(); h.p.tick(16);
    const spacer = frame => frame.contentDocument.body.children.find(el => el.id === 'vilda-shell-dock-spacer');
    expect(spacer(h.frame).style.height).toBe('77px');
    expect(spacer(other).style.height).toBe('77px');
  });

  it('sama klawiatura nadal zamraża wysokość i zachowuje przesunięcie powłoki i fokus', () => {
    const h = telefon();
    const input = { tagName: 'INPUT', getAttribute: () => 'text' };
    h.frame.contentDocument.activeElement = input;
    h.p.win.innerHeight = 620; h.geometry.viewport = 620; h.p.win.scrollY = 40;
    h.p.win.dispatchEvent({ type: 'resize' }); h.p.win.visualViewport.dispatchEvent({ type: 'resize' });
    h.p.tick(250);
    expect(h.writes).toEqual([]);
    expect(h.p.win.scrollY).toBe(40);
    expect(h.p.win.scrollTo).not.toHaveBeenCalled();
    expect(h.frame.contentDocument.activeElement).toBe(input);
  });

  it('rzeczywisty obrót z aktywnym polem porzuca wysokość pionową, lecz nie mierzy samego pasa nad klawiaturą', () => {
    const h = telefon(); h.p.win.scrollY = 40;
    h.resize({ focused: true, keyboard: 200 });
    const input = h.frame.contentDocument.activeElement;
    h.p.tick(16);
    expect(h.writes).toEqual(['388px']);
    expect(h.p.win.scrollY).toBe(40);
    expect(h.frame.contentDocument.activeElement).toBe(input);
    const spacer = h.frame.contentDocument.body.children.find(el => el.id === 'vilda-shell-dock-spacer');
    expect(spacer.style.height).toBe('77px');
    h.geometry.viewport = 200; h.p.win.innerHeight = 200;
    h.p.win.visualViewport.dispatchEvent({ type: 'resize' }); h.p.win.dispatchEvent({ type: 'resize' });
    h.p.tick(250); expect(h.writes).toEqual(['388px']); expect(h.p.win.scrollY).toBe(40);
  });

  it('powrót do pionu przy aktywnym polu odbudowuje pełną wysokość pionową', () => {
    const h = telefon(); h.resize({ focused: true, keyboard: 200 }); h.p.tick(16);
    h.resize({ width: 440, height: 956, mode: false, focused: true, keyboard: 336 }); h.p.tick(16);
    expect(h.writes).toEqual(['388px', '806px']);
  });

  it('spóźniony visualViewport poprzedniej orientacji nie zatruwa zamrożonej bazy aktywnego pola', () => {
    const h = telefon(); h.resize({ focused: true, keyboard: 200, visualHeight: 956 });
    // VV jeszcze portretowy PRZED synchronicznym sygnałem nowego trybu.
    h.p.tick(16); expect(h.writes).toEqual(['388px']);
    h.geometry.viewport = 240; h.p.win.visualViewport.dispatchEvent({ type: 'resize' });
    h.p.tick(16); expect(h.writes).toEqual(['388px']);
    h.resize({ width: 440, height: 956, mode: false, focused: true, keyboard: 336, visualHeight: 240 });
    // Odwrotna kolejność przy powrocie do pionu.
    h.p.tick(16); expect(h.writes).toEqual(['388px', '806px']);
    h.geometry.viewport = 620; h.p.win.visualViewport.dispatchEvent({ type: 'resize' });
    h.p.tick(16); expect(h.writes).toEqual(['388px', '806px']);
  });

  it('bez aktywnego pola opóźniony VV nie cofa już uzgodnionego panelu ani rezerwy Docka', () => {
    const h = telefon(); h.resize({ visualHeight: 956 });
    const spacer = () => h.frame.contentDocument.body.children.find(el => el.id === 'vilda-shell-dock-spacer');
    expect(h.writes).toEqual(['388px']); expect(spacer().style.height).toBe('77px');
    h.p.tick(16);
    expect(h.writes).toEqual(['388px']); expect(spacer().style.height).toBe('77px');
    h.geometry.viewport = 440; h.p.win.visualViewport.dispatchEvent({ type: 'resize' }); h.p.tick(16);
    expect(h.writes).toEqual(['388px']); expect(spacer().style.height).toBe('77px');
    // Późniejsza zwykła zmiana wysokości paska przeglądarki znowu korzysta z VV.
    h.geometry.viewport = 430; h.p.win.visualViewport.dispatchEvent({ type: 'resize' }); h.p.tick(16);
    expect(h.writes).toEqual(['388px', '378px']);
  });

  it.each([1, 1.25])('już świeży VV przy zmianie trybu nie jest uznawany za stary pomiar (scale=%s)', scale => {
    const h = telefon();
    h.p.win.visualViewport.scale = scale;
    h.resize({ visualHeight: 350 });
    expect(h.writes, 'aktualny pas 350px minus nagłówek 52px, nie pełny layout440').toEqual(['298px']);
    h.p.tick(250); expect(h.writes).toEqual(['298px']);
  });

  it('zoom kończy ochronę starego VV także gdy jego wysokość przypadkowo jest taka sama', () => {
    const h = telefon(); h.resize({ visualHeight: 956 });
    h.p.tick(16); expect(h.writes).toEqual(['388px']);
    h.p.win.visualViewport.scale = 1.25;
    h.p.win.visualViewport.dispatchEvent({ type: 'resize' }); h.p.tick(16);
    expect(h.writes).toEqual(['388px', '904px']);
  });

  it('po obrocie z fokusem późny chrome i safe-area korygują geometrię, ale sama klawiatura jej nie zmienia', () => {
    const h = telefon(); h.resize({ focused: true, keyboard: 200 }); h.p.tick(16);
    h.geometry.header = 54; h.geometry.top = 6;
    const observer = h.observers.find(o => o.nodes.has(h.header));
    observer.callback([{ target: h.header }, { target: h.p.doc.body }]);
    h.p.tick(16); expect(h.writes).toEqual(['388px', '380px']);
    h.geometry.viewport = 180; h.p.win.innerHeight = 180;
    h.p.win.visualViewport.dispatchEvent({ type: 'resize' }); h.p.tick(250);
    expect(h.writes).toEqual(['388px', '380px']);
  });

  it('focusout odblokowuje aktualny pomiar, a przejście do kolejnego pola zachowuje freeze', () => {
    const h = telefon(); h.resize({ focused: true, keyboard: 200 }); h.p.tick(16);
    h.geometry.viewport = 180; h.p.win.innerHeight = 180;
    h.frame.contentDocument.dispatchEvent({ type: 'focusout' }); h.p.tick(16);
    expect(h.writes).toEqual(['388px']);
    h.frame.contentDocument.activeElement = h.frame.contentDocument.body;
    h.geometry.viewport = 438; h.p.win.innerHeight = 438;
    h.frame.contentDocument.dispatchEvent({ type: 'focusout' }); h.p.tick(16);
    expect(h.writes).toEqual(['388px', '386px']);
  });

  it('zwykły obrót wyrównuje tylko powłokę — nigdy przewinięcie dokumentu pacjenta', () => {
    const h = telefon();
    h.frame.contentWindow.scrollY = 500; h.frame.contentWindow.scrollTo = vi.fn();
    h.p.win.scrollY = 30; h.resize(); h.p.tick(16);
    expect(h.p.win.scrollY).toBe(0);
    expect(h.frame.contentWindow.scrollY).toBe(500);
    expect(h.frame.contentWindow.scrollTo).not.toHaveBeenCalled();
  });

  it('desktop zachowuje dotychczasowy bezpośredni pomiar resize', () => {
    const h = telefon({ phone: false });
    h.geometry.viewport = 900; h.p.win.dispatchEvent({ type: 'resize' });
    expect(h.writes).toEqual(['750px']);
  });
});
