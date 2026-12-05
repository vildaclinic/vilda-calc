#!/usr/bin/env node
// P-GABINET-OTWARCIE-KARTY: pomiar otwarcia karty pacjenta z listy ostatnich wizyt
// w Gabinecie przy 900 fikcyjnych kartach. Narzędzie lokalne, poza CI.
//
//   node tests/scripts/pomiar-otwarcia-karty.mjs --profil=<katalog> [--tryb=komputer|telefon]
//        [--wejscie=app|index] [--powtorzenia=5] [--port=4199] [--cpu=<katalog>]
//        [--wynik=<plik.json>] [--zrzut=<plik.json>]
//
// Pierwsze uruchomienie z pustym katalogiem profilu zakłada fikcyjne konto i zapisuje
// 2700 fikcyjnych wizyt (tests/support/gabinet-wydajnosc-dane.mjs). Kolejne uruchomienia
// używają tej samej bazy, więc pomiar „przed” i „po” dotyczy identycznych danych.
// Tryb „telefon” to emulacja iPhone 13 i 4-krotne spowolnienie procesora (CDP).
//
// Każde powtórzenie otwiera nową kartę przeglądarki (czysty sessionStorage), loguje się,
// wchodzi do Gabinetu, czeka na wyciszenie odczytów i klika pierwszy wiersz ostatnich
// wizyt. Czasy liczone są od zaufanego kliknięcia. Plik --wynik nie zawiera danych z kart,
// wyłącznie czasy i liczniki. Plik --zrzut zawiera końcowy stan fikcyjnej karty (bez klucza
// sesji sejfu) do porównania wersji; trzymaj go poza repozytorium.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import { exposeFictionalPlan, registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { seedGabinetPerformanceData } from '../support/gabinet-wydajnosc-dane.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PASSWORD = 'E2e#SiatkaNowyPomiar!2026';
const LABEL = 'Fikcyjny sejf testu panelu siatek';
const args = Object.fromEntries(process.argv.slice(2).map(arg => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.length ? rest.join('=') : 'true'];
}));
if (!args.profil) {
  console.error('Podaj --profil=<katalog> na trwały profil przeglądarki z fikcyjną bazą.');
  process.exit(2);
}
const mode = args.tryb === 'telefon' ? 'telefon' : 'komputer';
const entry = args.wejscie === 'index' ? 'index' : 'app';
const repeats = Math.max(1, Number(args.powtorzenia) || 5);
const port = Number(args.port) || 4199;
const origin = `http://127.0.0.1:${port}`;
const timeout = mode === 'telefon' ? 240_000 : 120_000;

// Instrumentacja w każdym dokumencie przed skryptami aplikacji. Zapisuje wyłącznie
// znaczniki czasu etapów, bez wartości pól, nazw ani treści zapisów.
function instrument() {
  try { if (window !== window.top && !window.frameElement) return; } catch { return; }
  const now = () => performance.timeOrigin + performance.now();
  const probe = window.__vildaPomiarOtwarcia = { events: [], active: 0, last: now(), armed: false, longTasks: [] };
  function mark(name, extra) {
    if (!probe.armed) return;
    probe.events.push(Object.assign({ name, at: now() }, extra || {}));
  }
  probe.mark = mark;
  try {
    new PerformanceObserver(list => {
      if (!probe.armed) return;
      for (const entry of list.getEntries()) probe.longTasks.push({ start: performance.timeOrigin + entry.startTime, ms: entry.duration });
    }).observe({ type: 'longtask', buffered: false });
  } catch {}
  function wrapAsync(owner, name, label) {
    const original = owner[name];
    if (typeof original !== 'function') return owner;
    owner[name] = function (...callArgs) {
      const started = now();
      probe.active++;
      const done = ok => { probe.active--; probe.last = now(); mark(label + ':koniec', { trwanieMs: Math.round(now() - started), ok }); };
      mark(label + ':start');
      try {
        const value = original.apply(this, callArgs);
        if (value && typeof value.then === 'function') value.then(() => done(true), () => done(false));
        else done(true);
        return value;
      } catch (error) { done(false); throw error; }
    };
    return owner;
  }
  function intercept(name, wrap) {
    let current;
    Object.defineProperty(window, name, { configurable: true, get() { return current; }, set(value) {
      current = value && typeof value === 'object' ? wrap(value) : value;
    } });
  }
  intercept('VildaVault', vault => {
    for (const method of ['getPatientVisits', 'getPatient', 'listPatients', 'listPatientDirectory', 'getRecentVisit',
      'getLatestSnapshot', 'listPatientNotes', 'listPatientNotesDueByDate', 'listCarePlans', 'getPatientNotes', 'createCalendarReader']) wrapAsync(vault, method, 'vault.' + method);
    return vault;
  });
  intercept('VildaHomeEncounter', api => {
    const copy = { ...api };
    wrapAsync(copy, 'load', 'encounter.load');
    return Object.freeze(copy);
  });
  // Okno ramki przechodzi z początkowego about:blank na właściwy dokument, a obiekt
  // okna zostaje. Nasłuch na oknie (faza przechwytywania) obejmuje każdy dokument.
  for (const type of ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:home-encounter-changed', 'vilda:load-choice-applied']) {
    window.addEventListener(type, event => mark('zdarzenie:' + type, { source: event.detail?.source || null }), true);
  }
  window.addEventListener('click', event => {
    if (event.isTrusted && probe.armed && !probe.clickAt) probe.clickAt = now();
  }, true);
  // Liczniki pracy prezentacji: ile razy przebudowano kartę podsumowania i ile
  // wymuszonych układów (getClientRects) zażądał kod w czasie otwierania karty.
  probe.counts = {};
  function count(name, ms) {
    if (!probe.armed) return;
    const entry = probe.counts[name] || (probe.counts[name] = { calls: 0, ms: 0 });
    entry.calls++; entry.ms += ms || 0;
  }
  for (const type of ['vilda:professional-summary-updated', 'vilda:summary-chart-state']) {
    window.addEventListener(type, () => count('zdarzenie:' + type), true);
  }
  const rects = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function () {
    if (!probe.armed) return rects.call(this);
    const started = performance.now();
    try { return rects.call(this); } finally { count('getClientRects', performance.now() - started); }
  };
  window.addEventListener('load', () => {
    for (const name of ['renderProfessionalSummaryCardImmediately', 'calculateGrowthAdvanced', 'calcEstimatedIntake', 'adjustSummaryCardsHeight']) {
      const original = window[name];
      if (typeof original !== 'function') continue;
      window[name] = function (...callArgs) {
        if (!probe.armed) return original.apply(this, callArgs);
        const started = performance.now();
        try { return original.apply(this, callArgs); } finally { count(name, performance.now() - started); }
      };
    }
  }, { once: true });
  probe.observe = function () {
    const check = () => {
      if (!probe.armed || !probe.clickAt) return;
      const h1 = document.querySelector('#vhomeGabinetHeader h1');
      if (!probe.headerAt && probe.expectName && h1?.textContent?.includes(probe.expectName)) {
        probe.headerAt = now();
        // Pierwsza klatka po zmianie DOM: callback po rAF wykonuje się po malowaniu.
        requestAnimationFrame(() => setTimeout(() => { probe.headerPaintAt = now(); }, 0));
      }
      if (!probe.placeholderAt && document.querySelector('#vhomePatientOverview .vhome-patient-empty[role="status"]')) probe.placeholderAt = now();
      if (!probe.cardAt && document.querySelector('.vhome-native-patient-card')) {
        probe.cardAt = now();
        requestAnimationFrame(() => setTimeout(() => { probe.cardPaintAt = now(); }, 0));
      }
    };
    probe.observer?.disconnect();
    probe.observer = new MutationObserver(check);
    probe.observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  };
}

function startServer() {
  const server = spawn(process.execPath, [path.join(root, 'tests/support/static-server.mjs')], {
    cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 30_000;
    (async function poll() {
      try { const res = await fetch(origin + '/index.html'); if (res.ok) return resolve(server); } catch {}
      if (Date.now() > deadline) { server.kill(); return reject(new Error('Serwer statyczny nie wystartował.')); }
      setTimeout(poll, 200);
    })();
  });
}

async function preferences(page) {
  await registerFictionalPlan(page.context());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    localStorage.setItem('pwzNumber', '0000000');
    const pro = () => {
      const access = window.VildaProAccess;
      if (!access) return;
      window.useFictionalPlan(access);
      access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    document.addEventListener('DOMContentLoaded', pro, { once: true });
    document.addEventListener('vilda:session-changed', pro);
  });
  await page.addInitScript(instrument);
}

async function startFrame(page) {
  if (entry === 'index') return page.mainFrame();
  await page.waitForFunction(() => {
    const iframe = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === 'Start');
    return iframe?.contentWindow?.VildaVault && iframe.contentDocument?.readyState === 'complete';
  }, null, { timeout });
  return (await page.$('iframe.app-pane[title="Start"]')).contentFrame();
}

async function proReady(owner) {
  await owner.evaluate(exposeFictionalPlan);
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady(), null, { timeout });
  await owner.evaluate(() => {
    const access = window.VildaProAccess;
    window.useFictionalPlan(access);
    if (!access.hasAccess()) access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: access.getSnapshot() }));
  });
}

async function seed(context) {
  const page = await context.newPage();
  await preferences(page);
  await page.goto(origin + '/app.html#/start', { waitUntil: 'load' });
  let frame = await startFrame(page);
  const users = await frame.evaluate(async () => (await window.VildaVault.listUsers()).length);
  if (users) { await page.close(); return false; }
  console.log('Zakładam fikcyjne konto i 900 fikcyjnych kart (2700 wizyt)…');
  await frame.evaluate(password => window.VildaVault.createUser(password, { label: 'Fikcyjny sejf testu panelu siatek', iterations: 10000 }), PASSWORD);
  await proReady(page);
  await proReady(frame);
  const started = Date.now();
  const counts = await seedGabinetPerformanceData(frame);
  console.log('Zapisano', counts.patientCount, 'kart i', counts.snapshotCount, 'wizyt w', Math.round((Date.now() - started) / 1000), 's');
  await page.close();
  return true;
}

async function signIn(page) {
  const login = page.locator('#vilda-auth-ui-root');
  await login.getByRole('button', { name: new RegExp(LABEL) }).click({ timeout });
  await login.locator('input[type=password]').fill(PASSWORD);
  await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'), null, { timeout });
}

// Wyciszenie: brak aktywnych odczytów sejfu w dokumencie Startu przez podany czas.
async function quiet(frame, ms) {
  await frame.waitForFunction(window_ms => {
    const probe = window.__vildaPomiarOtwarcia;
    return probe && probe.active === 0 && performance.timeOrigin + performance.now() - probe.last >= window_ms;
  }, ms, { timeout, polling: 100 });
}

async function run(context, index, cpuDir) {
  const page = await context.newPage();
  await preferences(page);
  const cdp = await context.newCDPSession(page);
  if (mode === 'telefon') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(origin + (entry === 'app' ? '/app.html#/start' : '/index.html'), { waitUntil: 'load' });
  await signIn(page);
  if (entry === 'app' && new URL(page.url()).pathname.endsWith('/index.html')) {
    await page.goto(origin + '/app.html#/start', { waitUntil: 'domcontentloaded' });
  }
  if (entry === 'index' && !new URL(page.url()).pathname.endsWith('/index.html')) {
    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  }
  const frame = await startFrame(page);
  await proReady(page);
  if (frame !== page.mainFrame()) await proReady(frame);
  await frame.locator('#vhomeGabinetStart [data-entry="office"]').click({ timeout });
  const rows = frame.locator('#vhomeGabinetStart button.vgs-recent-row');
  await rows.nth(2).waitFor({ state: 'visible', timeout });
  await quiet(frame, 1500);
  const row = rows.first();
  const name = (await row.locator('span').first().textContent()).trim();
  // Nagłówek pokazuje „Imię Nazwisko”; wiersz „Nazwisko Imię”. Sprawdzamy imię.
  const firstName = name.split(/\s+/).slice(1).join(' ') || name;
  await frame.evaluate(expectName => {
    const probe = window.__vildaPomiarOtwarcia;
    Object.assign(probe, { events: [], longTasks: [], counts: {}, armed: true, clickAt: 0, headerAt: 0, headerPaintAt: 0, cardAt: 0, cardPaintAt: 0, placeholderAt: 0, expectName });
    probe.observe();
  }, firstName);
  if (cpuDir) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }
  await row.click({ timeout });
  try {
    await frame.waitForFunction(() => {
      const probe = window.__vildaPomiarOtwarcia;
      return probe.headerPaintAt && probe.cardPaintAt;
    }, null, { timeout, polling: 50 });
  } catch (error) {
    console.error('Stan pomiaru po przekroczeniu czasu:', JSON.stringify(await frame.evaluate(() => {
      const probe = window.__vildaPomiarOtwarcia;
      return { clickAt: !!probe.clickAt, headerAt: !!probe.headerAt, cardAt: !!probe.cardAt, expectName: probe.expectName,
        header: document.querySelector('#vhomeGabinetHeader h1')?.textContent || null,
        card: !!document.querySelector('.vhome-native-patient-card'), events: probe.events.map(event => event.name) };
    })));
    throw error;
  }
  await quiet(frame, 1500);
  let cpuFile = null;
  if (cpuDir) {
    const { profile } = await cdp.send('Profiler.stop');
    cpuFile = path.join(cpuDir, `${mode}-${entry}-${index + 1}.cpuprofile`);
    await writeFile(cpuFile, JSON.stringify(profile));
  }
  const sample = await frame.evaluate(() => {
    const probe = window.__vildaPomiarOtwarcia, t0 = probe.clickAt;
    probe.armed = false;
    probe.observer?.disconnect();
    const rel = value => value ? Math.round(value - t0) : null;
    const end = probe.events.reduce((max, event) => Math.max(max, event.at), 0);
    return {
      clickToHeaderMs: rel(probe.headerAt), clickToHeaderPaintMs: rel(probe.headerPaintAt),
      clickToCardMs: rel(probe.cardAt), clickToCardPaintMs: rel(probe.cardPaintAt), clickToPlaceholderMs: rel(probe.placeholderAt),
      placeholderVisibleMs: probe.placeholderAt && probe.cardAt ? Math.round(probe.cardAt - probe.placeholderAt) : null,
      lastActivityMs: rel(end),
      counts: Object.fromEntries(Object.entries(probe.counts).map(([key, value]) => [key, { calls: value.calls, ms: Math.round(value.ms) }])),
      longTasksAfterClick: probe.longTasks.filter(task => task.start >= t0).map(task => ({ startMs: rel(task.start), ms: Math.round(task.ms) })),
      events: probe.events.filter(event => event.at >= t0).map(({ at, ...rest }) => ({ ms: rel(at), ...rest })),
    };
  });
  sample.patientCheck = await frame.evaluate(() => window.VildaHomePatient?.isInlineOpen?.() === true);
  // --zrzut: końcowy stan po otwarciu karty (fikcyjne dane, tylko do porównania
  // wersji „przed” i „po” w katalogu roboczym; nie trafia do repozytorium).
  if (args.zrzut) sample.state = await frame.evaluate(() => {
    const text = selector => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const markup = selector => document.querySelector(selector)?.innerHTML ?? null;
    const data = window.collectUserData?.();
    if (data) delete data.timestampISO;
    const session = {};
    for (let index = 0; index < sessionStorage.length; index++) {
      const key = sessionStorage.key(index);
      // Klucz sesji sejfu nie jest stanem formularza; nie zapisujemy go nawet z fikcyjnego konta.
      if (!key.startsWith('e2e') && key !== 'vilda-vault-session-v2') session[key] = sessionStorage.getItem(key);
    }
    const patientId = sessionStorage.getItem('vildaCurrentPatientId');
    return {
      header: text('#vhomeGabinetHeader'), card: text('.vhome-native-patient-card'),
      summaryLines: window.getFormattedProfessionalSummaryLines?.() ?? null,
      summary: markup('#currentSummaryContent'), advanced: markup('#advancedGrowthResults'), basic: markup('#basicGrowthResults'),
      intake: markup('#estimatedIntakeResults'), saveState: window.VildaSaveStatusIndicator?.getState?.() ?? null,
      saveDecision: JSON.stringify(window.VildaSaveStatusIndicator?.getCurrentDecision?.() ?? null),
      encounter: window.VildaHomeEncounter?.state(patientId) ?? null, data, session,
    };
  });
  sample.cpuFile = cpuFile;
  await cdp.detach();
  await page.close();
  return sample;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const server = await startServer();
let context;
try {
  const device = mode === 'telefon' ? devices['iPhone 13'] : { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } };
  await mkdir(args.profil, { recursive: true });
  context = await chromium.launchPersistentContext(args.profil, {
    ...device, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block', reducedMotion: 'reduce',
    // Jak playwright.config.mjs: lokalna przeglądarka, gdy przypięta wersja nie jest pobrana.
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'] } : {}),
  });
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => route.abort());
  for (const page of context.pages()) await page.close();
  await seed(context);
  const cpuDir = args.cpu ? path.resolve(args.cpu) : null;
  if (cpuDir) await mkdir(cpuDir, { recursive: true });
  const samples = [];
  for (let index = 0; index < repeats; index++) {
    const sample = await run(context, index, cpuDir);
    samples.push(sample);
    console.log(`#${index + 1}`, mode, entry, 'nagłówek', sample.clickToHeaderMs, 'ms; karta', sample.clickToCardMs,
      'ms; „Wczytywanie…”', sample.placeholderVisibleMs, 'ms; ostatni odczyt', sample.lastActivityMs, 'ms');
  }
  const summary = {
    mode, entry, repeats, chromium: context.browser()?.version() || null,
    medianClickToHeaderMs: median(samples.map(s => s.clickToHeaderMs)),
    medianClickToHeaderPaintMs: median(samples.map(s => s.clickToHeaderPaintMs)),
    medianClickToCardMs: median(samples.map(s => s.clickToCardMs)),
    medianClickToCardPaintMs: median(samples.map(s => s.clickToCardPaintMs)),
    medianPlaceholderVisibleMs: median(samples.map(s => s.placeholderVisibleMs)),
    rangeClickToHeaderMs: [Math.min(...samples.map(s => s.clickToHeaderMs)), Math.max(...samples.map(s => s.clickToHeaderMs))],
    rangeClickToCardMs: [Math.min(...samples.map(s => s.clickToCardMs)), Math.max(...samples.map(s => s.clickToCardMs))],
  };
  console.log(JSON.stringify(summary));
  if (args.wynik) await writeFile(args.wynik, JSON.stringify({ summary, samples: samples.map(({ state, ...rest }) => rest) }, null, 2));
  if (args.zrzut) await writeFile(args.zrzut, JSON.stringify(samples.map(sample => sample.state), null, 2));
} finally {
  await context?.close();
  server.kill();
}
