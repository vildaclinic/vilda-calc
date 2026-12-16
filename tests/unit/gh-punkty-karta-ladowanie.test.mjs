// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA, zasada 7 planu): blok „Punkty leczenia” (vilda_gh_punkty_karta.js)
// ładuje vilda_patient_treatment_ui.js na żądanie, przy pierwszym pokazaniu sekcji GH. Test wycina produkcyjne funkcje
// ładowania z pliku (espree) i wykonuje je w atrapie: jedna obietnica na dokument, błąd i limit 15 s usuwają skrypt
// i pozwalają ponowić, moduł innej wersji nie jest używany („Odśwież aplikację”), a start czeka, aż sekcja ma wymiary.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it, vi } from 'vitest';

const ZRODLO = readFileSync(new URL('../../vilda_patient_treatment_ui.js', import.meta.url), 'utf8');
function funkcja(nazwa) {
  const drzewo = parse(ZRODLO, { ecmaVersion: 'latest', range: true }), znalezione = [];
  (function odwiedz(wezel) {
    if (!wezel || typeof wezel !== 'object') return;
    if (wezel.type === 'FunctionDeclaration' && wezel.id?.name === nazwa) znalezione.push(wezel);
    for (const v of Object.values(wezel)) {
      if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v);
    }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczna funkcja: ' + nazwa);
  return ZRODLO.slice(...znalezione[0].range);
}
const stala = (nazwa) => new RegExp(nazwa + " = ('[^']*'|\\d+)").exec(ZRODLO)[1];

class Element {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = new Map(); this.dataset = {}; this.listeners = {}; this.parent = null; this.text = ''; this.connected = true; this.rects = 1; }
  setAttribute(n, v) { this.attrs.set(n, String(v)); }
  getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
  removeAttribute(n) { this.attrs.delete(n); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  replaceChildren(...c) { this.children = []; c.forEach((x) => this.appendChild(x)); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null; } }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  emit(t) { (this.listeners[t] || []).forEach((f) => f({ type: t })); }
  get isConnected() { return this.connected; }
  getClientRects() { return { length: this.rects }; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
}

function srodowisko({ resizeObserver = true } = {}) {
  const head = new Element('head'), timery = [], obserwatory = [];
  const d = { head, documentElement: new Element('html'), createElement: (t) => new Element(t) };
  const w = {
    setTimeout: (f, ms) => { timery.push({ f, ms }); return timery.length; },
    clearTimeout: (i) => { if (timery[i - 1]) timery[i - 1].f = null; },
  };
  if (resizeObserver) {
    w.ResizeObserver = class { constructor(cb) { this.cb = cb; this.polaczony = false; obserwatory.push(this); }
      observe(el) { this.el = el; this.polaczony = true; } disconnect() { this.polaczony = false; } };
  }
  const kontekst = vm.createContext({ w, d, Promise, ghPointsLoading: null,
    GH_POINTS_SRC: eval(stala('GH_POINTS_SRC')), GH_POINTS_VERSION: Number(stala('GH_POINTS_VERSION')),
    node: (tag, cls, text) => { const e = new Element(tag); e.className = cls; if (text != null) e.text = text; return e; },
    current: () => true, render: vi.fn(), ghSection: () => null,
    button: (view, label, action) => { const b = new Element('button'); b.text = label; b.dataset.treatmentAction = action; return b; },
    mountGhPoints: vi.fn((view, slot) => { slot.removeAttribute('aria-busy'); slot.replaceChildren(); view.gh.pointsView = { zamontowany: true }; }) });
  for (const nazwa of ['ghPointsApi', 'loadGhPoints', 'ghPointsMessage', 'startGhPoints', 'whenShown', 'ghPointsBlock']) vm.runInContext(funkcja(nazwa), kontekst);
  const skrypty = () => head.children.filter((c) => c.tagName === 'SCRIPT');
  return { w, d, kontekst, timery, obserwatory, skrypty };
}
const widok = () => ({ gh: { pointsSlot: null, pointsView: null }, renderAbort: new AbortController(), phase: 'ready' });
const czekaj = () => new Promise((r) => { setTimeout(r, 0); });

describe('ładowanie bloku punktów leczenia na żądanie', () => {
  it('adres modułu z wersją w napisie JS (paczka wizyt i strażnik precache go widzą); oczekiwana wersja 2 (rata 3, RW-22)', () => {
    expect(eval(stala('GH_POINTS_SRC'))).toBe('vilda_gh_punkty_karta.js?v=21');
    // Wersja modułu i GH_POINTS_VERSION zmieniają się razem — test krzyżowy z prawdziwym modułem: gh-punkty-karta-model.test.mjs.
    expect(Number(stala('GH_POINTS_VERSION'))).toBe(2);
  });

  it('jedna obietnica i jeden <script async=false> na dokument; po load moduł wersji 2 jest gotowy', async () => {
    const { w, kontekst, skrypty } = srodowisko();
    const a = kontekst.loadGhPoints(), b = kontekst.loadGhPoints();
    expect(a).toBe(b);
    expect(skrypty()).toHaveLength(1);
    expect(skrypty()[0]).toMatchObject({ src: 'vilda_gh_punkty_karta.js?v=21', async: false });
    w.VildaGhPunktyKarta = { wersja: 2, renderInto() {} };
    skrypty()[0].emit('load');
    await expect(a).resolves.toBe(true);
    expect(skrypty()).toHaveLength(1);
    await expect(kontekst.loadGhPoints()).resolves.toBe(true);
    expect(skrypty()).toHaveLength(1);
  });

  it('błąd sieci: skrypt usunięty, obietnica wyzerowana — kolejne wywołanie ponawia', async () => {
    const { kontekst, skrypty } = srodowisko();
    const a = kontekst.loadGhPoints();
    skrypty()[0].emit('error');
    await expect(a).resolves.toBe(false);
    expect(skrypty()).toHaveLength(0);
    expect(kontekst.ghPointsLoading).toBeNull();
    const b = kontekst.loadGhPoints();
    expect(b).not.toBe(a);
    expect(skrypty()).toHaveLength(1);
  });

  it('limit 15 s: brak odpowiedzi kończy się jak błąd (ponowienie możliwe)', async () => {
    const { kontekst, timery, skrypty } = srodowisko();
    const a = kontekst.loadGhPoints();
    expect(timery.map((t) => t.ms)).toEqual([15000]);
    timery[0].f();
    await expect(a).resolves.toBe(false);
    expect(skrypty()).toHaveLength(0);
  });

  it('moduł innej wersji (dokument sprzed aktualizacji): nie jest używany i nie jest ponawiany', async () => {
    const { w, kontekst, skrypty } = srodowisko();
    const a = kontekst.loadGhPoints();
    // „Inna wersja” — przykład spoza wersji oczekiwanej przez gospodarza (rata 3 podnosi moduł do wersji 2, KR-13).
    w.VildaGhPunktyKarta = { wersja: 3, renderInto() {} };
    skrypty()[0].emit('load');
    await expect(a).resolves.toBe(false);
    expect(kontekst.ghPointsApi()).toBeNull();
    await expect(kontekst.loadGhPoints()).resolves.toBe(false);
    expect(skrypty()).toHaveLength(0);
    // Moduł raty 2 (wersja 1) w dokumencie raty 3 — też „inna wersja”.
    const s = srodowisko();
    const b = s.kontekst.loadGhPoints();
    s.w.VildaGhPunktyKarta = { wersja: 1, renderInto() {} };
    s.skrypty()[0].emit('load');
    await expect(b).resolves.toBe(false);
    expect(s.kontekst.ghPointsApi()).toBeNull();
  });

  it('blok: moduł już jest — montaż od razu; inna wersja — „Odśwież aplikację”; brak — „Wczytywanie…” i start przy wymiarach', async () => {
    let s = srodowisko();
    s.w.VildaGhPunktyKarta = { wersja: 2, renderInto() {} };
    let v = widok(), slot = s.kontekst.ghPointsBlock(v);
    expect(s.kontekst.mountGhPoints).toHaveBeenCalledOnce();
    expect(v.gh.pointsSlot).toBe(slot);
    expect(slot.dataset.treatmentGhPoints).toBe('');

    s = srodowisko();
    s.w.VildaGhPunktyKarta = { wersja: 3, renderInto() {} };
    slot = s.kontekst.ghPointsBlock(widok());
    expect(slot.textContent).toBe('Aplikacja ma nową wersję. Odśwież aplikację, aby dodawać punkty leczenia.');
    expect(s.skrypty()).toHaveLength(0);
    s = srodowisko();
    s.w.VildaGhPunktyKarta = { wersja: 1, renderInto() {} };
    slot = s.kontekst.ghPointsBlock(widok());
    expect(slot.textContent).toBe('Aplikacja ma nową wersję. Odśwież aplikację, aby dodawać punkty leczenia.');
    expect(s.kontekst.mountGhPoints).not.toHaveBeenCalled();

    s = srodowisko();
    v = widok();
    slot = s.kontekst.ghPointsBlock(v);
    expect(slot.getAttribute('aria-busy')).toBe('true');
    expect(slot.textContent).toBe('Wczytywanie punktów leczenia…');
    // Ukryta zakładka (bez wymiarów): bez żądania.
    slot.rects = 0;
    s.obserwatory[0].cb();
    expect(s.skrypty()).toHaveLength(0);
    // Sekcja pokazana: jedno żądanie, obserwator odłączony.
    slot.rects = 1;
    s.obserwatory[0].cb();
    expect(s.skrypty()).toHaveLength(1);
    expect(s.obserwatory[0].polaczony).toBe(false);
    s.w.VildaGhPunktyKarta = { wersja: 2, renderInto() {} };
    s.skrypty()[0].emit('load');
    await czekaj();
    expect(s.kontekst.mountGhPoints).toHaveBeenCalledOnce();
    expect(v.gh.pointsView).toEqual({ zamontowany: true });
  });

  it('przebudowa sekcji w trakcie ładowania: stary slot pominięty (strażnik tożsamości slotu); obserwator odłączany przy przebudowie', async () => {
    const s = srodowisko(), v = widok();
    const stary = s.kontekst.ghPointsBlock(v);
    s.obserwatory[0].cb();
    const abort = v.renderAbort; abort.abort();
    expect(s.obserwatory[0].polaczony).toBe(false);
    v.renderAbort = new AbortController();
    const nowy = s.kontekst.ghPointsBlock(v);
    s.obserwatory[1].cb();
    expect(s.skrypty()).toHaveLength(1);
    s.w.VildaGhPunktyKarta = { wersja: 2, renderInto() {} };
    s.skrypty()[0].emit('load');
    await czekaj();
    expect(s.kontekst.mountGhPoints).toHaveBeenCalledOnce();
    expect(s.kontekst.mountGhPoints.mock.calls[0][1]).toBe(nowy);
    expect(stary.getAttribute('aria-busy')).toBe('true');
  });

  it('błąd ładowania: komunikat i „Spróbuj ponownie” (akcja gh-points-retry przebudowuje sekcję)', async () => {
    const s = srodowisko(), v = widok();
    const slot = s.kontekst.ghPointsBlock(v);
    s.obserwatory[0].cb();
    s.skrypty()[0].emit('error');
    await czekaj();
    expect(slot.getAttribute('aria-busy')).toBeNull();
    expect(slot.children.map((c) => c.textContent)).toEqual(['Nie udało się wczytać punktów leczenia. Sprawdź połączenie i spróbuj ponownie.', 'Spróbuj ponownie']);
    expect(slot.children[1].dataset.treatmentAction).toBe('gh-points-retry');
  });

  it('bez ResizeObserver — start od razu po wstawieniu slotu', async () => {
    const s = srodowisko({ resizeObserver: false });
    s.kontekst.ghPointsBlock(widok());
    expect(s.skrypty()).toHaveLength(0);
    await czekaj();
    expect(s.skrypty()).toHaveLength(1);
  });
});

// P-GH-WSKAZNIKI etap 4c-3 (decyzja V5): wiersz „ta wizyta” w tabeli „Analizy” i w liście „Punkty leczenia” wskazuje ten sam punkt.
// Gdy sekcja powstaje, zanim formularz wizyty jest gotowy, oznaczanie czeka (ghMarkLater). Jeśli po odzyskaniu formularza
// moduł punktów nie był jeszcze wczytywany, oznaczanie ma go wczytać przy pokazaniu tabeli — tak jak ghMarkVisit od razu.
describe('wiersz „ta wizyta” w tabeli: oczekiwanie na formularz, potem wczytanie modułu punktów', () => {
  function oznaczanie(odpowiedzi) {
    const timery = [], oznaczone = [], tabela = { klasa: 'vilda-kw' };
    const panel = { querySelector: (s) => (s === '.vilda-kw' ? tabela : null) };
    const kontekst = vm.createContext({
      w: { setTimeout: (f) => { timery.push(f); return timery.length; }, clearTimeout: () => {} },
      current: () => true,
      ghCardApi: () => ({ oznaczWizyte: (p, id) => { oznaczone.push(id); } }),
      ghVisitPoint: vi.fn(() => odpowiedzi.shift() || { id: null, wait: false }),
      whenShown: vi.fn((view, el, f) => { if (el === tabela) f(); }),
      loadGhPoints: vi.fn(() => Promise.resolve(true)),
      GH_MARK_TRIES: 120,
    });
    for (const nazwa of ['ghMarkVisit', 'ghMarkWhenShown', 'ghMarkLater']) vm.runInContext(funkcja(nazwa), kontekst);
    const view = { gh: { markTimer: 0, current: panel } };
    const kolejnyTimer = () => { const f = timery.shift(); f(); };
    return { kontekst, view, panel, oznaczone, kolejnyTimer, timery };
  }

  it('formularz nie gotowy → po odzyskaniu moduł niewczytany: wczytanie przy pokazaniu tabeli i oznaczenie punktu tej wizyty', async () => {
    const { kontekst, view, panel, oznaczone, kolejnyTimer, timery } = oznaczanie([
      { id: null, wait: true },
      { id: null, wait: false, load: true },
      { id: 'p3', wait: false },
    ]);
    kontekst.ghMarkVisit(view, panel, { lista: [] });
    expect(oznaczone).toEqual([null]);
    expect(timery).toHaveLength(1);
    kolejnyTimer();
    expect(kontekst.whenShown).toHaveBeenCalledTimes(1);
    expect(kontekst.loadGhPoints).toHaveBeenCalledTimes(1);
    await czekaj();
    expect(oznaczone).toEqual([null, null, 'p3']);
    expect(timery).toHaveLength(0);
  });

  it('dalsze czekanie na formularz ponawia co 250 ms bez wczytywania modułu; wyczerpany limit kończy pętlę', () => {
    const { kontekst, view, panel, kolejnyTimer, timery } = oznaczanie([{ id: null, wait: true }, { id: null, wait: true }]);
    kontekst.ghMarkLater(view, panel, { lista: [] }, 1);
    kolejnyTimer();
    expect(timery).toHaveLength(0);
    expect(kontekst.loadGhPoints).not.toHaveBeenCalled();
  });
});
