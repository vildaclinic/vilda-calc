import { describe, expect, it } from 'vitest';
import { bezKomentarzy, funkcjaZ, oknoZSilnikiem, zrodlo } from '../support/silnik-bmi.mjs';

// P-TON rata 1 (audyt werdyktów, punkt 3 — decyzja właściciela „ruszaj z punktami 3 i 4").
//
// Ton kafelka BMI (kolor + puls) powstawał z DOPASOWANIA WYŚWIETLANEJ ETYKIETY:
// `n.toLowerCase().includes("otyłość")`, `includes("nadwaga")`, `includes("niedowaga")`.
// Silnik liczył komplet {etykieta, klucz, kolor} i oddawał tylko etykietę, a kod niżej
// odtwarzał z niej kolor. Werdykt kliniczny zależał więc od brzmienia tekstu dla człowieka:
// zmiana jednego słowa, wielkiej litery albo tłumaczenia cicho przestawiała logikę.

const APP = zrodlo('app.js');
const PREP = zrodlo('vilda_update_prep.js');

const kod = bezKomentarzy;

const win = oknoZSilnikiem();

describe('P-TON-1 — silnik oddaje kategorię, nie sam napis', () => {
  it('kategoria niesie klucz i kolor, nie tylko etykietę', () => {
    const k = win.VildaBmi.ocen({ bmi: 26, plec: 'M', wiekMies: 120, zrodlo: 'OLAF' }).kategoria;
    expect(k).toHaveProperty('etykieta');
    expect(k).toHaveProperty('klucz');
    expect(k).toHaveProperty('kolor');
    expect(typeof k.klucz).toBe('string');
  });

  it('karta główna prowadzi obiekt kategorii przez stan i wystawia go globalnie', () => {
    expect(PREP).toContain('function vildaUpdatePrepKategoriaBmi(e)');
    expect(PREP, 'obiekt trafia do stanu karty').toContain('c.bmiKategoria=K0');
    expect(PREP, 'puls dostaje obiekt, nie napis').toContain('window.lastBmiKategoria=e.bmiKategoria||null');
  });
});

describe('P-TON-1 — koniec czytania werdyktu z etykiety', () => {
  /** Ciało applyProModePulse BEZ komentarzy — strażnik ma sprawdzać kod, nie prozę. */
  const puls = () => kod(APP.slice(APP.indexOf('function applyProModePulse('), APP.indexOf('window.setPulseMode')));
  const severity = new Function('window', [
    funkcjaZ(PREP, 'vildaUpdatePrepResolveBmiSeverity'),
    'return vildaUpdatePrepResolveBmiSeverity;',
  ].join('\n'))({});

  it('ton wychodzi z koloru silnika', () => {
    expect(severity({ bmiKategoria: { kolor: 'alert' }, proActive: true })).toBe('danger');
    expect(severity({ bmiKategoria: { kolor: 'improve' }, proActive: true })).toBe('warning');
    expect(severity({ bmiKategoria: { kolor: null }, proActive: true })).toBe(null);
  });

  it('poza trybem profesjonalnym nadal bez tonu — ta rata tego nie zmienia', () => {
    expect(severity({ bmiKategoria: { kolor: 'alert' }, proActive: false })).toBe(null);
  });

  it('brak kategorii nie zgaduje tonu', () => {
    expect(severity({ bmiKategoria: null, proActive: true })).toBe(null);
    expect(severity({ proActive: true })).toBe(null);
    expect(severity(null)).toBe(null);
  });

});

describe('P-TON-1 — zmierzone różnice wobec dawnego czytania etykiety', () => {
  // Te dwa przypadki ZMIENIAJĄ ton (tylko w trybie profesjonalnym) i są przypięte celowo,
  // żeby nikt nie uznał ich później za przypadek. Reszta skali jest bez zmian.
  const dawny = (cat, centyl) => {
    if (typeof cat !== 'string') return null;
    const o = cat.toLowerCase();
    if (o.includes('otyłość')) return 'danger';
    if (o.includes('nadwaga')) return 'warning';
    if (o.includes('niedowaga')) {
      if (typeof centyl === 'number' && !isNaN(centyl)) return Math.round(centyl) <= 3 ? 'danger' : 'warning';
      return 'warning';
    }
    return null;
  };
  const nowy = (kolor) => (kolor === 'alert' ? 'danger' : kolor === 'improve' ? 'warning' : null);

  it('dorosły z BMI poniżej 18,5: ostrzeżenie staje się alarmem', () => {
    // Dawniej dorosły dostawał „warning", bo centyl BMI jest dla dorosłego niedostępny
    // i gałąź niedowagi spadała do wartości domyślnej. To był skutek implementacji,
    // nie decyzja: silnik klasyfikuje niedowagę dorosłego jako alert.
    const k = win.VildaBmi.kategoriaDorosly(17.2);
    expect(k.klucz).toBe('niedowaga');
    expect(k.kolor).toBe('alert');
    expect(dawny(k.etykieta, null), 'dawniej').toBe('warning');
    expect(nowy(k.kolor), 'teraz').toBe('danger');
  });

});

describe('P-TON-2 — kategoria Cole\'a i bramki karty też z klucza', () => {
  const stan = () => kod(funkcjaZ(PREP, 'vildaUpdatePrepComputeColeState'));

  it('kategoria Cole\'a pochodzi z silnika, nie z ręcznej kopii progów', () => {
    // Karta wołała T0.cole(...), brała SAMĄ LICZBĘ i przeklasyfikowywała ją własnym
    // wyrażeniem `c<90 / c>110&&c<120 / c>=120` — czwarta kopia progów Cole'a, stojąca
    // obok silnika, który tę kategorię właśnie policzył.
    const c = stan();
    expect(c, 'kategoria z silnika').toContain('KC=q0&&q0.kategoria||null');
    expect(c, 'koniec ręcznej kopii progów').not.toContain('c<90?m=');
    expect(c, 'koniec ręcznej kopii progów').not.toContain('c>=120&&');
  });

  it('sześć flag porównania BMI↔Cole idzie z kluczy, nie z etykiet', () => {
    const c = stan();
    expect(c).toContain('kb=KB&&KB.klucz||""');
    expect(c).toContain('kc=KC&&KC.klucz||""');
    for (const odcisk of ['==="Nadwaga"', '==="Niedowaga"', '==="W normie"', 'startsWith("Oty']) {
      expect(c, `flaga nie czyta etykiety: ${odcisk}`).not.toContain(odcisk);
    }
  });

  it('baner z zalecanymi badaniami pierwszego rzutu nie wisi już na napisie', () => {
    // Zalecenie TSH / 25-OHD / oGTT / lipidogramu dla dziecka z otyłością było włączane
    // przez dopasowanie etykiety Cole'a. Zmiana jej brzmienia wyłączała całe zalecenie.
    const r = kod(funkcjaZ(PREP, 'vildaUpdatePrepRenderColeMetrics'));
    expect(r).toContain('coleObesityKidsBanner');
    expect(r).toContain('o.coleKategoria&&o.coleKategoria.klucz');
    expect(r, 'żadna bramka tej karty nie czyta już etykiety').not.toContain('o.coleCat===');
  });

  it('kolor kafelka Cole\'a z koloru silnika', () => {
    const r = kod(funkcjaZ(PREP, 'vildaUpdatePrepRenderColeMetrics'));
    expect(r).toContain('clearPulse(i.coleInfoEl)');
    expect(r).toContain('o.coleKategoria&&o.coleKategoria.kolor');
  });
});

describe('P-TON-2 — zmierzone skutki przepięcia Cole\'a', () => {
  // Progi silnika Cole'a (PROGI.COLE) kontra dawne ręczne wyrażenie w karcie.
  const silnik = (c) => (!isFinite(c) ? { e: '', k: 'brak', kolor: null }
    : c < 90 ? { e: 'Niedowaga', k: 'niedowaga', kolor: 'alert' }
      : c <= 110 ? { e: 'W normie', k: 'norma', kolor: null }
        : c < 120 ? { e: 'Nadwaga', k: 'nadwaga', kolor: 'improve' }
          : { e: 'Otyłość', k: 'otylosc', kolor: 'alert' });
  const reczna = (c) => {
    let m = 'W normie';
    if (c < 90) m = 'Niedowaga'; else if (c > 110 && c < 120) m = 'Nadwaga'; else if (c >= 120) m = 'Otyłość';
    return m;
  };
  const przemiataj = (fn) => {
    const rozne = [];
    for (let c = 60; c <= 200.0001; c += 0.1) { const x = Math.round(c * 10) / 10; if (fn(x)) rozne.push(x); }
    return rozne;
  };

});

describe('P-TON-3 — ton podsumowania przestaje czytać wydrukowany tekst', () => {
  const RAPORT = zrodlo('vilda_patient_report.js');
  const ton = () => kod(funkcjaZ(RAPORT, 'getProfessionalSummaryLineTone'));

  it('BMI: ton z koloru silnika, nie z dopasowania etykiety', () => {
    const f = ton();
    expect(f).toContain('bmiKategoriaChild');
    expect(f).toContain('bmiKategoriaDorosly');
    expect(f, 'koniec dopasowania etykiety').not.toContain('b.includes("Oty');
  });

});

describe('P-TON-3 — zmierzone skutki odejścia od wydrukowanej liczby', () => {
  // Wiersz podsumowania niesie centyl ZAOKRĄGLONY (formatCentile), więc odczytywanie go
  // z tekstu dawało ton liczony na innej liczbie niż ta, z której wiersz powstał.
  const formatCentile = (e) => (e < 1 ? '<1' : e > 99 ? '>99' : String(Math.round(e)));
  const dawnyWaga = (raw) => {
    const t = formatCentile(raw);
    const s = t === '<1' ? 0 : t === '>99' ? 100 : parseFloat(t);
    return s <= 3 || s >= 97 ? 'danger' : (s > 3 && s < 10) || (s >= 90 && s < 97) ? 'warn' : 'normal';
  };
  const nowyWaga = (raw) => {
    const k = raw < 3 ? 'alert' : raw < 10 ? 'improve' : raw < 90 ? null : raw < 97 ? 'improve' : 'alert';
    return k === 'alert' ? 'danger' : k === 'improve' ? 'warn' : 'normal';
  };

  it('BMI: niedowaga przestaje być łagodniejsza w podsumowaniu niż na karcie', () => {
    const dawny = (etykieta) => (String(etykieta).includes('Otyłość') ? 'danger'
      : etykieta === 'Niedowaga' || etykieta === 'Nadwaga' ? 'warn' : 'normal');
    const nowy = (kolor) => (kolor === 'alert' ? 'danger' : kolor === 'improve' ? 'warn' : 'normal');
    // Dziecko z centylem BMI poniżej 3 — silnik daje alert.
    expect(dawny('Niedowaga')).toBe('warn');
    expect(nowy('alert')).toBe('danger');
    // Dorosły z BMI < 18,5 — tak samo.
    expect(nowy(win.VildaBmi.kategoriaDorosly(17.2).kolor)).toBe('danger');
    // Reszta skali bez zmian.
    expect(nowy(win.VildaBmi.kategoriaDorosly(27).kolor)).toBe(dawny('Nadwaga'));
    expect(nowy(win.VildaBmi.kategoriaDorosly(32).kolor)).toBe(dawny('Otyłość I stopnia'));
    expect(nowy(win.VildaBmi.kategoriaDorosly(22).kolor)).toBe(dawny('Prawidłowe'));
  });
});

describe('P-TON-3 — co jeszcze czyta tekst (dług przypięty, żeby nie rósł)', () => {
  const RAPORT = zrodlo('vilda_patient_report.js');

});

describe('P-TON-3b — nagłówek raportu zgadza się z kafelkiem Cole\'a', () => {
  const RAPORT = zrodlo('vilda_patient_report.js');

  it('klasyfikator Cole\'a w raporcie bierze ton z koloru silnika', () => {
    // Rata 2 przepięła kafelek Cole'a na kolor silnika (niedowaga = alert), a ten
    // klasyfikator został przy zaszytym "warn" — przez chwilę karta i nagłówek raportu
    // mówiły o tym samym dziecku co innego. Rozbieżność powstała w racie 2, tu jest domykana.
    const f = kod(funkcjaZ(RAPORT, 'patientReportClassifyCole'));
    expect(f).toContain('KC.kolor==="alert"?"danger"');
    expect(f, 'żadnego tonu zaszytego na sztywno').not.toMatch(/tone:"(warn|danger)"/);
    expect((f.match(/tone:T/g) || []).length, 'trzy pasma biorą ton z silnika').toBe(3);
  });

  it('niedowaga Cole\'a mówi to samo w obu miejscach', () => {
    const kolor = win.VildaBmi.kategoriaCole(85).kolor;
    expect(kolor).toBe('alert');
    const ton = kolor === 'alert' ? 'danger' : kolor === 'improve' ? 'warn' : 'normal';
    expect(ton, 'kafelek po racie 2 i nagłówek po racie 3b').toBe('danger');
  });

  it('wartość do nagłówka pochodzi z wyniku, a tekst jest już tylko zapasem', () => {
    const f = kod(funkcjaZ(RAPORT, 'patientReportBuildFlaggedSummaryHeadline'));
    expect(f).toContain('window.colePercentValue');
    expect(f, 'regex odpala się dopiero, gdy wartości nie ma').toContain('cv0===null?o.line.match');
  });
});

describe('P-TON-3c — cztery bramki widoczności przestają zależeć od napisu', () => {
  it('karta planu redukcji: bramka z klucza kategorii', () => {
    // Ta jedna bramka steruje CAŁĄ kartą planu redukcji, kartą konsultacji dziecięcej
    // i ostrzeżeniami 5–9 lat. Liczona z etykiety: zmiana brzmienia ukryłaby wszystko naraz,
    // bez żadnego sygnału błędu — gałąź else po prostu chowa elementy.
    const f = kod(funkcjaZ(PREP, 'vildaUpdatePrepRenderReductionPlanUi'));
    expect(f).toContain('kn=a.kategoria&&a.kategoria.klucz');
    expect(f).toContain('kn==="nadwaga"||kn==="olbrzymia"||kn.indexOf("otylosc")===0');
    expect(PREP, 'obiekt kategorii dociera do karty').toContain('kategoria:p.kategoria');
    expect(PREP).toContain('function vildaUpdatePrepKategoriaNormalizacji(e,a,t)');
  });

  it('bramka niedowagi przy normalizacji BMI też z klucza', () => {
    expect(PREP).toContain('p.kategoria.klucz==="niedowaga"');
  });

  it('karta masa-do-długości: koniec pętli napis→napis w jednej funkcji', () => {
    // Etykieta powstawała tu z z-score, a kilka instrukcji niżej była dopasowywana z powrotem,
    // żeby wybrać treść ostrzeżenia. Teraz klucz liczy się raz i to on wybiera treść.
    const f = kod(funkcjaZ(PREP, 'vildaUpdatePrepComputeWflState'));
    expect(f).toContain('const kw=r<-2?"niedowaga":r<=2?"norma":r<=3?"nadwaga":"otylosc"');
    expect(f).toContain('kw==="niedowaga"?w=');
    expect(f, 'treść ostrzeżenia nie jest już wybierana po etykiecie').not.toContain('l==="Niedowaga"');
    expect(f, 'klucz idzie dalej w stanie karty').toContain('n.klucz=kw');
  });

  it('sugestia WHR dostaje klucz kategorii Cole\'a, nie napis', () => {
    expect(PREP, 'klucz jest wystawiony globalnie obok etykiety').toContain('window.coleKluczValue=o.coleKategoria&&o.coleKategoria.klucz');
    expect(PREP).toContain('window.coleKluczValue=="string"&&window.coleKluczValue');
    const f = kod(funkcjaZ(APP, 'shouldSuggestWHR'));
    expect(f).toContain('ok==="nadwaga"||ok==="otylosc"');
  });

});
