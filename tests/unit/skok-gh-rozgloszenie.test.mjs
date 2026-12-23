import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// P-NOTATKI rata 3d — skok z monitora GH do punktu pacjenta.
//
// G27c (znalezisko z rozpoznania G27b, poważniejsze od niego samego). `Gr` ustawiało
// `location.hash` WŁASNEGO okna. Zmierzone: powłoka trzyma własny hash (`#/start`) i montuje
// zakładki jako ramki, a odbiornik skoku jest wpięty WYŁĄCZNIE na `docpro.html` —
// skok z ramki Terminarza ustawiał więc hash dokumentu terminarza i nie robił nic. Zmierzone
// także, że ustawienie hasha na wartość, którą hash JUŻ ma, nie wywołuje `hashchange`
// (licznik 1 → 1), więc drugi skok w obrębie jednego dokumentu też był bezczynny.
//
// G27b (odłożone z raty 1). Skok wczytywał pacjenta do formularza i nic o tym nie mówił:
// nasłuchy `vilda:patient-loaded` zostawały przy poprzednim dziecku.
//
// Zachowanie w przeglądarce pilnuje `tests/e2e/skok-gh-rozgloszenie.spec.mjs` (od 5a: skok kończy się w Karcie pacjenta,
// `tests/e2e/gh-docpro-tylko-odczyt.spec.mjs`); tutaj są strażniki źródła dla rzeczy, których e2e nie odróżni od
// przypadkowej zgodności.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (n) => fs.readFileSync(path.join(korzen, n), 'utf8');

const MONITOR = zrodlo('gh_therapy_monitor.js');
// Odbiornik skoku: do 2026-12-22 część monitora GH, od P-GH-DO-KARTY 5b osobny plik (działa także bez monitora). Kotwice
// porównujemy na tekście ze zwiniętymi odstępami — łamanie linii ich nie zmienia.
const ODBIORNIK = zrodlo('vilda_skok_docpro.js');
const ODBIORNIK_ZWARTY = ODBIORNIK.replace(/\s+/g, ' ');
const AUTH_UI = zrodlo('vilda_auth_ui.js');
const FIXES = zrodlo('custom-fixes.js');

describe('G27c — skok dociera tam, gdzie miał', () => {
  // P-GH-DO-KARTY 5a (decyzja właściciela E5 9, 2026-12-13): skok do punktu GH z Notatek i Terminarza kończy się w Karcie
  // pacjenta (sekcja „Leczenie”, „Punkty leczenia”, wiersz podświetlony), a nie w monitorze DocPro. Zamiar „gh-jump”
  // i jego konsumpcja w odbiorniku (niżej) zostają dla skoku do leczenia otyłości w DocPro.
  const gr = () => {
    const i = AUTH_UI.indexOf('function Gr(t,a){');
    expect(i).toBeGreaterThan(0);
    return AUTH_UI.slice(i, AUTH_UI.indexOf('function UiIntentBoundary(', i));
  };

  it('prosi moduł leczenia tej ramki i ramek powłoki o punkt, potem otwiera Kartę na „Punktach leczenia”', () => {
    const g = gr();
    const prosba = g.indexOf('api.showGhPoint(t,String(a))');
    // 5a, poprawka 15 (5A14 15): Karta dostaje też id punktu — Karta bez Gabinetu pokazuje go w „Analizie”.
    const karta = g.indexOf('se(t,null,null,{activeTab:"leczenie",widokGh:"punkty",ghPointId:String(a)})');
    expect(prosba).toBeGreaterThan(0);
    expect(karta).toBeGreaterThan(prosba);
    expect(g).toContain('var top=i.top;if(top&&top!==i){okna.push(top);for(var k=0;k<top.frames.length;k+=1)');
  });

  it('nie przechodzi do DocPro i nie zapisuje zamiaru — skok jest wywołaniem w pamięci', () => {
    const g = gr();
    for (const zakazane of ['gh-jump', 'docpro', 'sessionStorage', 'location', 'navigate(', 'prepare(', 'await ', 'hashchange']) {
      expect(g, zakazane).not.toContain(zakazane);
    }
    expect(g.startsWith('function Gr(t,a){')).toBe(true);
  });

  it('używa tego samego wzorca mostka, co przycisk Terminarza w tym samym pliku', () => {
    // Kontrola pozytywna: mostek powłoki zostaje dla przycisku Terminarza.
    expect(AUTH_UI).toContain('j.navigate("terminarz",!0)');
    expect(AUTH_UI).toContain('i.document.documentElement.classList.contains("vilda-embedded")');
  });

  it('odbiornik konsumuje zamiar także ze zdarzenia storage z innej ramki', () => {
    expect(ODBIORNIK_ZWARTY).toContain("if (ev.key === 'vilda:gh-jump') { setTimeout(_consumeGhJump, 700); }");
    // Kontrola pozytywna: gałąź punktów GH zostaje w monitorze.
    expect(MONITOR).toContain('/ghTherapyPoints/.test(String(key))');
  });
});

describe('G27b — skok mówi reszcie aplikacji, że zmienił się pacjent', () => {
  const rozgloszenie = () => {
    const i = ODBIORNIK_ZWARTY.indexOf("new window.CustomEvent('vilda:patient-loaded'");
    expect(i, 'rozgłoszenie w vilda_skok_docpro.js').toBeGreaterThan(0);
    return ODBIORNIK_ZWARTY.slice(i - 200, i + 600);
  };

  it('rozgłasza vilda:patient-loaded ze znacznikiem skipLoadChoice', () => {
    // P-OTYLOSC-SKOK: znacznik liczony z zamiaru — skok do punktu GH wycisza modal jak dotąd; nie wycisza go tylko
    // skok „Włączenie w DocPro” z Karty (nowy cykl leczenia otyłości zwykle zaczyna się na nowej wizycie).
    expect(rozgloszenie()).toContain("source: 'pick', skipLoadChoice: !ghJumpAsksLoadChoice(intent)");
    expect(ODBIORNIK_ZWARTY).toContain("function ghJumpAsksLoadChoice(n) { return ghJumpObesity(n) && n.obesity.tryb === 'wlaczenie'; }");
    expect(ODBIORNIK_ZWARTY).toContain("function ghJumpObesity(n) { const o = n && n.obesity; return !!( o && typeof o === 'object' && (o.tryb === 'edytuj' || o.tryb === 'ponownie' || o.tryb === 'wlaczenie') ); }");
  });

  it('detal ma ten sam kształt, co istniejące ścieżki source:"pick"', () => {
    const r = rozgloszenie();
    for (const pole of ['patientId:', 'savedAtISO:', 'snapshotCount:', 'name:']) {
      expect(r, pole).toContain(pole);
    }
  });

  it('odświeża chip pacjenta — inaczej zostałby przy poprzednim nazwisku', () => {
    expect(ODBIORNIK).toContain('window.VildaChrome.refreshPatientChip()');
  });

  it('rozgłasza synchronicznie, przed setTimeout-em odświeżającym monitor', () => {
    const dispatch = ODBIORNIK_ZWARTY.indexOf("new window.CustomEvent('vilda:patient-loaded'");
    const timeout = ODBIORNIK_ZWARTY.indexOf("if (typeof window.refreshGHTherapyMonitor === 'function') { window.refreshGHTherapyMonitor(); } } catch {} ghJumpLand(intent, true);");
    // Punkt GH zachowuje dotychczasowe _scrollToGhPoint() (w artefakcie pe()) i opóźnienie. Nowa gałąź
    // otyłości ma własną, zachowaną do zakończenia autoryzację odbioru.
    expect(ODBIORNIK_ZWARTY).toContain('function ghJumpLand(n) { _scrollToGhPoint(n.ghPointId); }');
    expect(ODBIORNIK_ZWARTY).toContain('if (ghJumpObesity(intent)) { if (!ghJumpLandOwned(claim, true)) { ghJumpFinish(claim); } } else { setTimeout(');
    expect(ODBIORNIK_ZWARTY).toContain('Object.assign({}, claim.intent.obesity, { patientId: claim.intent.patientId, poWczytaniu: !!loaded, })');
    // Bez tej asercji test byłby zielony także wtedy, gdy rozgłoszenia nie ma wcale (indexOf → −1).
    expect(dispatch, 'rozgłoszenie istnieje').toBeGreaterThan(0);
    expect(timeout).toBeGreaterThan(dispatch);
  });

  it('korzysta z istniejącego synchronicznego wydawcy obu kontekstów pacjenta', () => {
    expect(ODBIORNIK).not.toMatch(/window\.sessionStorage\.setItem\(['"]vildaCurrentPatientId['"]/);
    expect(ODBIORNIK).not.toMatch(/window\._vildaCurrentPatientId = [A-Za-z]+\.patientId/);
    expect(FIXES).toContain('window._vildaCurrentPatientId=c;try{window.sessionStorage.setItem("vildaCurrentPatientId",c)}');
    expect(ODBIORNIK_ZWARTY).toContain("publisher.isInitialized.call(publisher.init, 'custom-fixes:sidebar-menu') === true");
    expect(ODBIORNIK_ZWARTY).toContain("window._vildaCurrentPatientId !== recordPatientId || window.sessionStorage.getItem('vildaCurrentPatientId') !== recordPatientId");
  });
});

describe('G27b — bramka modalu „Co chcesz zrobić?" jest wąska', () => {
  it('wycisza modal tylko dla zdarzenia, które samo o to prosi', () => {
    expect(FIXES).toContain('if(n&&n.detail&&n.detail.skipLoadChoice===!0)return;');
  });

  it.each([true, false])('zwykłe wczytanie pacjenta dostaje modal (potwierdzone przyjęcie=%s)', accepted => {
    // Wykonujemy rzeczywisty nasłuch; atrapy wyznaczają tylko granicę modalu
    // i prezentacji, bez odtwarzania reguły skipLoadChoice w teście.
    const start = FIXES.indexOf('document.addEventListener("vilda:patient-loaded",function(n){/* P-ODTWORZ-NAWIGACJA:');
    const end = FIXES.indexOf(',document.addEventListener("vilda:user-state-cleared"', start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    let listener;
    const captured = [], scheduled = [], shown = [], finished = [];
    const ticket = accepted ? Object.freeze({}) : null;
    const window = {
      sessionStorage: { removeItem() {} },
      VildaDataImportExport: { capturePatientLoadChoicePresentation(detail) {
        captured.push(detail);
        return ticket;
      } },
    };
    const document = { addEventListener(type, callback) {
      expect(type).toBe('vilda:patient-loaded');
      listener = callback;
    } };
    new Function('window', 'document', 'setTimeout', 'M', 'j', 'finishLoadChoicePresentation', FIXES.slice(start, end))(
      window, document,
      (callback, delay) => { scheduled.push({ callback, delay }); },
      (...args) => { expect(captured).toEqual([args[0]]); shown.push(args); },
      () => { throw new Error('Zwykły wybór nie odtwarza historycznej wersji'); },
      value => finished.push(value),
    );
    const detail = { source: 'pick', patientId: 'fikcyjny-pacjent-skok-gh', applySequence: 7 };
    listener({ detail: { ...detail, skipLoadChoice: true } });
    expect(captured).toEqual([]);
    expect(scheduled).toEqual([]);
    expect(shown).toEqual([]);
    listener({ detail });
    expect(captured).toHaveLength(1);
    expect(captured[0]).toBe(detail);
    if (accepted) {
      // Exact accepted native publication mounts before the task returns.
      expect(scheduled).toHaveLength(0);
      expect(scheduled).toEqual([]);
    } else {
      // Unscoped historical events keep their original deferred behavior.
      expect(scheduled).toHaveLength(1);
      expect(scheduled[0].delay).toBe(0);
      expect(shown).toEqual([]);
      scheduled[0].callback();
    }
    expect(shown).toHaveLength(1);
    expect(shown[0][0]).toBe(detail);
    expect(shown[0][1]).toBe(ticket);
    expect(finished).toEqual([]);
  });
});
