import { readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { expectedWorkerBytes } from '../support/worker-navigation-bytes.mjs';

// P-POWLOKA-DOMYSLNA: a bare visit to the site root or index.html continues in app.html#/start.
const root = new URL('../../', import.meta.url);
const source = path => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(root).filter(name => name.endsWith('.html')).sort();
const index = source('index.html');
const redirectPattern = /<script data-vilda-shell-default>([\s\S]*?)<\/script>/;
const redirect = index.match(redirectPattern)?.[1];
const KEY = 'vilda-start-shell-v1';
const BOOT = 'vilda-start-shell-boot-v1';

function storage(initial = {}, { broken = false } = {}) {
  const data = new Map(Object.entries(initial));
  const fail = () => { if (broken) throw new Error('SecurityError'); };
  return {
    data,
    getItem: key => { fail(); return data.has(key) ? data.get(key) : null; },
    setItem: (key, value) => { fail(); data.set(key, String(value)); },
    removeItem: key => { fail(); data.delete(key); },
  };
}

// Runs the inline script against a fake top-level window and reports where it sent the tab.
function visit(address = 'https://example.invalid/vilda-calc/', options = {}) {
  const {
    framed = false, navigation = 'navigate', state = null, onLine = true, webdriver = false, userAgent,
    controller = false, marked = false, serviceWorker = true, local = {}, session = {}, broken = false,
  } = options;
  const url = new URL(address);
  const replaced = [];
  const window = {
    location: {
      protocol: url.protocol, pathname: url.pathname, search: url.search, hash: url.hash,
      replace: target => replaced.push(target),
    },
    history: { state },
    performance: { getEntriesByType: type => (type === 'navigation' && navigation ? [{ type: navigation }] : []) },
    navigator: {
      onLine, webdriver, userAgent,
      serviceWorker: serviceWorker ? { controller: controller ? {} : null } : undefined,
    },
    localStorage: storage(local, { broken }),
    sessionStorage: storage(session, { broken }),
  };
  window.top = framed ? {} : window;
  const document = { currentScript: { hasAttribute: name => marked && name === 'data-vilda-shell-worker' } };
  runInNewContext(redirect, { window, document, URLSearchParams });
  return { replaced, local: window.localStorage.data, session: window.sessionStorage.data };
}

describe('strona główna otwiera się w powłoce aplikacji', () => {
  it('skrypt stoi tylko w index.html, przed analityką i resztą strony, i zawiera wyłącznie ASCII', () => {
    expect(redirect).toBeTruthy();
    expect(pages.filter(name => /<script\b[^>]*data-vilda-shell-default/.test(source(name)))).toEqual(['index.html']);
    expect(index.indexOf('data-vilda-shell-worker>')).toBe(-1);
    const scripts = [...index.matchAll(/<script\b[^>]*>/g)].map(match => match[0]);
    expect(scripts.slice(0, 3)).toEqual([
      '<script data-vilda-home-entry>', '<script data-vilda-frame-access>', '<script data-vilda-shell-default>',
    ]);
    // eslint-disable-next-line no-control-regex
    expect(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(redirect)).toBe(true);
    // One decision at parse time: no listeners, no timers, no reads of vault, PRO or sync state.
    const code = redirect.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/addEventListener|setTimeout|setInterval|\bVilda[A-Z]|indexedDB|fetch\(/);
    expect(code).not.toMatch(/vault|sejf|entitlement|\bpro\b|sync/i);
  });

  it.each([
    'https://example.invalid/', 'https://example.invalid/index.html',
    'https://example.invalid/vilda-calc/', 'https://example.invalid/vilda-calc/index.html',
    'http://127.0.0.1:4173/index.html',
  ])('świeże wejście na %s przechodzi do app.html#/start bez wpisu w historii', address => {
    const result = visit(address);
    expect(result.replaced).toEqual(['app.html#/start']);
    expect(result.session.get(BOOT)).toBe('1');
  });

  it.each([
    ['inna strona', 'https://example.invalid/vilda-calc/app.html', {}],
    ['podobna nazwa', 'https://example.invalid/vilda-calc/index.htm', {}],
    ['plik lokalny', 'file:///home/user/index.html', {}],
    ['ramka (panel Start w powłoce)', 'https://example.invalid/vilda-calc/index.html', { framed: true }],
    ['adres z zapytaniem', 'https://example.invalid/vilda-calc/index.html?embedded=1', {}],
    ['adres z kotwicą', 'https://example.invalid/vilda-calc/index.html#gabinet', {}],
    ['wstecz/dalej', 'https://example.invalid/vilda-calc/', { navigation: 'back_forward' }],
    ['przeładowanie', 'https://example.invalid/vilda-calc/', { navigation: 'reload' }],
    ['wpis historii ze stanem', 'https://example.invalid/vilda-calc/', { state: { view: 'gabinet' } }],
    ['bez sieci', 'https://example.invalid/vilda-calc/', { onLine: false }],
    ['stary service worker', 'https://example.invalid/vilda-calc/', { controller: true, marked: false }],
    ['wyłączona powłoka', 'https://example.invalid/vilda-calc/', { local: { 'vilda-spa-shell-v1': 'off' } }],
    ['wyłączone w Ustawieniach', 'https://example.invalid/vilda-calc/', { local: { [KEY]: 'off' } }],
    ['wyłączone w tej karcie', 'https://example.invalid/vilda-calc/', { session: { [KEY]: 'off' } }],
    ['automat przeglądarki', 'https://example.invalid/vilda-calc/', { webdriver: true }],
    ['powłoka nie wystartowała', 'https://example.invalid/vilda-calc/', { session: { [BOOT]: '1' } }],
    ['zablokowana pamięć', 'https://example.invalid/vilda-calc/', { broken: true }],
  ])('zostaje na index.html: %s', (_, address, options) => {
    const result = visit(address, options);
    expect(result.replaced).toEqual([]);
    if (!options.broken && !options.session?.[BOOT]) expect(result.session.has(BOOT)).toBe(false);
  });

  // Owner decision 2026-12-07 (option a): crawlers keep index.html, the canonical page with description and robots.
  it.each([
    ['Googlebot (smartfon)', 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.7390.122 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
    ['Googlebot (komputer)', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/141.0.7390.122 Safari/537.36'],
    ['Google Search Console', 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)'],
    ['Bingbot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36'],
    ['Applebot', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)'],
    ['YandexBot', 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)'],
    ['podgląd linku Facebooka', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'],
  ])('robot zostaje na kanonicznej stronie głównej: %s', (_, userAgent) => {
    const result = visit(undefined, { userAgent });
    expect(result.replaced).toEqual([]);
    expect(result.session.has(BOOT)).toBe(false);
  });

  it.each([
    ['Chrome na komputerze', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'],
    ['Safari na iPhonie', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'],
    ['telefon CUBOT (słowo „bot” w nazwie modelu)', 'Mozilla/5.0 (Linux; Android 12; CUBOT KINGKONG 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'],
  ])('przeglądarka człowieka przechodzi do powłoki: %s', (_, userAgent) => {
    expect(visit(undefined, { userAgent }).replaced).toEqual(['app.html#/start']);
  });

  it('?standalone=1 zostaje i zapamiętuje wybór tylko dla tej karty', () => {
    const result = visit('https://example.invalid/vilda-calc/index.html?standalone=1');
    expect(result.replaced).toEqual([]);
    expect(result.session.get(KEY)).toBe('off');
    expect(result.local.has(KEY)).toBe(false);
    // The next bare visit in this tab stays standalone too.
    expect(visit('https://example.invalid/vilda-calc/', { session: Object.fromEntries(result.session) }).replaced).toEqual([]);
  });

  it('przechodzi, gdy stronę podał service worker znający zmianę, albo gdy nie ma workera', () => {
    expect(visit(undefined, { controller: true, marked: true }).replaced).toEqual(['app.html#/start']);
    expect(visit(undefined, { serviceWorker: false }).replaced).toEqual(['app.html#/start']);
    expect(visit(undefined, { navigation: null }).replaced).toEqual(['app.html#/start']);
  });

  it('test, który sam włącza powłokę domyślną, przechodzi także pod automatem przeglądarki', () => {
    expect(visit(undefined, { webdriver: true, local: { [KEY]: 'on' } }).replaced).toEqual(['app.html#/start']);
    // 'on' is a test opt-in only; for people only 'off' changes anything.
    expect(visit(undefined, { local: { [KEY]: 'on' } }).replaced).toEqual(['app.html#/start']);
  });
});

describe('service worker i powłoka współpracują z przekierowaniem', () => {
  const swSource = source('service-worker-kalorii.js');
  const self = { location: new URL('https://example.invalid/vilda-calc/service-worker-kalorii.js'),
    registration: { scope: 'https://example.invalid/vilda-calc/' }, addEventListener() {}, crypto: globalThis.crypto };
  const worker = new Function('self', swSource + '\nreturn { homeNavigationResponse, CORE_SHELL_URLS, DOCUMENT_PATHS };')(self);
  const html = (body, headers = {}) => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers } });

  it('app.html należy do wymaganej pamięci workera, więc przekierowanie nie trafia w pustkę offline', () => {
    expect(worker.CORE_SHELL_URLS).toContain('/app.html');
    expect(worker.CORE_SHELL_URLS).toContain('/index.html');
    // It stays a document too, so navigations to it are still handled as pages.
    expect(worker.DOCUMENT_PATHS.has('/app.html')).toBe(true);
  });

  it('worker oznacza skrypt przekierowania tylko w index.html', async () => {
    const marked = await (await worker.homeNavigationResponse(html(index), '/index.html')).text();
    expect(marked).toContain('<script data-vilda-shell-default data-vilda-shell-worker>');
    expect(marked).toContain('<script data-vilda-home-entry data-vilda-home-worker>');
    // Another page that carried the same text by mistake is never authorized to redirect.
    const other = source('app.html').replace('<script data-vilda-home-entry>',
      '<script data-vilda-home-entry></script><script data-vilda-shell-default>');
    const otherMarked = await (await worker.homeNavigationResponse(html(other), '/app.html')).text();
    expect(otherMarked).not.toContain('data-vilda-shell-worker');
  });

  it('pomocnik testów offline oczekuje dokładnie tych bajtów, które podaje worker (index.html i inna strona)', async () => {
    const navigation = path => ({ request: () => ({ isNavigationRequest: () => true }), url: () => 'http://127.0.0.1:4173' + path });
    for (const [file, path] of [['index.html', '/index.html'], ['docpro.html', '/docpro.html']]) {
      const original = Buffer.from(source(file));
      const served = await (await worker.homeNavigationResponse(html(source(file)), path)).text();
      expect(expectedWorkerBytes(navigation(path), original).toString('utf8'), file).toBe(served);
    }
  });

  it('„Otwórz bezpośrednio” w błędzie powłoki otwiera samodzielną stronę główną, a uruchomiona powłoka zwalnia bezpiecznik', () => {
    const shell = source('vilda_shell.js');
    expect(shell).toContain('a.location.href=p==="index.html"?"index.html?standalone=1":p');
    const boot = shell.match(/function pt\(\)\{[\s\S]*?Rt\(\);/)?.[0];
    expect(boot).toContain('a.sessionStorage.removeItem("vilda-start-shell-boot-v1")');
    expect(boot.indexOf('classList.remove("js-loading")')).toBeLessThan(boot.indexOf('vilda-start-shell-boot-v1'));
  });
});

describe('przełącznik w Ustawieniach', () => {
  const settings = source('ustawienia.html');
  const script = settings.match(/<script>\s*\/\* P-POWLOKA-DOMYSLNA[\s\S]*?<\/script>/)?.[0]
    .replace(/^<script>/, '').replace(/<\/script>$/, '');

  function settingsPage(local = {}) {
    let onChange = null;
    const checkbox = { checked: false, addEventListener: (type, fn) => { if (type === 'change') onChange = fn; } };
    const window = { localStorage: storage(local) };
    const document = { getElementById: id => (id === 'startInShellSetting' ? checkbox : null) };
    runInNewContext(script, { window, document });
    return { checkbox, local: window.localStorage.data, change: checked => { checkbox.checked = checked; onChange(); } };
  }

  it('zastępuje „Szybki dock (wersja testowa)” i jest domyślnie włączony', () => {
    expect(settings).not.toMatch(/<span>Szybki dock/);
    expect(settings).not.toContain('fastDockShellSetting');
    expect(settings).toMatch(/<span>Otwieraj stronę główną w powłoce aplikacji<\/span>\s*<label class="switch">\s*<input type="checkbox" id="startInShellSetting" checked>/);
    expect(script).toBeTruthy();
    expect(settingsPage().checkbox.checked).toBe(true);
    expect(settingsPage({ [KEY]: 'on' }).checkbox.checked).toBe(true);
    expect(settingsPage({ [KEY]: 'off' }).checkbox.checked).toBe(false);
  });

  it('wyłączenie zapisuje „off” na tym urządzeniu, włączenie niczego nie zostawia; awaryjny klucz powłoki zostaje nietknięty', () => {
    const page = settingsPage({ 'vilda-spa-shell-v1': 'on' });
    page.change(false);
    expect(page.local.get(KEY)).toBe('off');
    expect(visit(undefined, { local: Object.fromEntries(page.local) }).replaced).toEqual([]);
    page.change(true);
    expect(page.local.has(KEY)).toBe(false);
    expect(page.local.get('vilda-spa-shell-v1')).toBe('on');
    expect(visit(undefined, { local: Object.fromEntries(page.local) }).replaced).toEqual(['app.html#/start']);
  });
});

describe('„Start” w menu i docku idzie za tym samym wyborem', () => {
  it('menu boczne samodzielnej strony nie przejmuje „Start”, gdy urządzenie albo karta wybrały samodzielną stronę', () => {
    const chrome = source('vilda_chrome.js');
    const handoff = chrome.match(/if\(!zt\(\)\)return;[\s\S]*?e\.preventDefault\(\);r\.location\.href="app\.html#\/"\+l;/)?.[0];
    expect(handoff).toBeTruthy();
    expect(handoff).toContain('if(l==="start"){var Sd_off=false;try{Sd_off=r.localStorage.getItem("vilda-start-shell-v1")==="off"'
      + '||r.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{}if(Sd_off)return}');
  });

  it('dock zostawia „Start” na index.html przy wyborze samodzielnej strony; inne narzędzia zachowują linki do powłoki', () => {
    const ui = source('ios26-ui.js');
    // One reader for both stores and the kill switch, used when the dock is built and again whenever Start is used.
    expect(ui).toContain('const Sd_read=()=>{let k,f;try{k=window.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{k=!0}'
      + 'try{f=window.localStorage.getItem("vilda-start-shell-v1")==="off"||window.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{f=!1}'
      + 'return k&&!f};Sd_off=!Sd_read();');
    expect(ui).toContain('return o&&!(Sd_off&&u==="index.html")&&Object.prototype.hasOwnProperty.call(n,u)&&(L=n[u])');
  });

  it('dock czyta wybór ponownie przy użyciu „Start”, więc zmiana w Ustawieniach działa bez przeładowania', () => {
    const ui = source('ios26-ui.js');
    const sync = ui.match(/s\.path==="index\.html"&&o&&[\s\S]*?\}\)\(\),/)?.[0];
    expect(sync).toBeTruthy();
    expect(sync).toContain('Sd_sync=()=>{u.setAttribute("href",Sd_read()?n["index.html"]:Sd_plain)}');
    for (const type of ['pointerdown', 'focus', 'click', 'auxclick', 'contextmenu']) expect(sync).toContain(`"${type}"`);
    expect(sync).toContain('forEach(f=>u.addEventListener(f,Sd_sync,!0))');
    expect(sync).toContain('window.addEventListener("pageshow",Sd_sync)');
    expect(sync).toContain('f.key==="vilda-start-shell-v1"||f.key==="vilda-spa-shell-v1"');
  });
});
