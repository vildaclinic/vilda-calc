import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { zwartyCss } from '../support/css-zwarty.mjs';

// P-KOPIUJ-WYGLAD (decyzja właściciela 2026-12-02): „żeby w aplikacji zawsze przyciski służące
// do kopiowania jakichś podsumowań były podobne”. Wzorzec: „Skopiuj podsumowanie wyników”
// z zakładki Status karty pacjenta. Wspólny wygląd daje para klas
// `vilda-auth-btn vilda-copy-summary-btn`; reguła stoi w vilda_chrome.css, bo ten arkusz ładuje
// każda strona aplikacji (przelicznik jednostek nie ładuje vilda_auth_ui.css).
//
// Strażnik statyczny pilnuje czterech rzeczy:
//   1. wspólna reguła żyje w JEDNYM miejscu (vilda_chrome.css) i ma barwy wzorca;
//   2. każdy znany przycisk kopiujący podsumowanie, wyniki albo zalecenia niesie parę klas;
//   3. każda strona, która ładuje taki przycisk, ładuje też vilda_chrome.css;
//   4. żaden arkusz ani styl w znaczniku nie przemalowuje tych przycisków — kontekst zmienia
//      tylko układ (szerokość, marginesy, wysokość, wcięcia), nigdy barw, obrysu ani cienia.
// Wygląd na prawdziwych stronach (komputer i telefon): tests/e2e/przyciski-kopiowania-wyglad*.spec.mjs.

const korzen = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const czytaj = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8');
const bezKomentarzy = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const PARA = 'vilda-auth-btn vilda-copy-summary-btn';

// [plik, fragment źródła z parą klas, opis przycisku]
const PRZYCISKI = [
  ['vilda_auth_ui.js', `e("button",{class:"${PARA}",type:"button",text:"Skopiuj podsumowanie wynik\\xF3w"`, 'wzorzec: zakładka Status karty pacjenta'],
  ['vilda_home_gabinet.js', `copy.className = '${PARA}'; copy.dataset.rapidCopy`, 'Szybka ścieżka: pokwitowanie po zapisie'],
  ['antibiotic_therapy.js', `<button id="abxCopyRec" type="button" class="${PARA}">`, 'antybiotykoterapia'],
  ['docpro.html', `id="fluCopyRec" class="${PARA}"`, 'grypa'],
  ['docpro.html', `id="varCopyRec" class="${PARA}"`, 'ospa wietrzna'],
  ['docpro.html', `id="obesityCopyRec" class="${PARA}"`, 'leczenie otyłości'],
  ['docpro.html', `id="metabolicSummaryBtn" data-metabolic-summary-btn class="${PARA}"`, '„Podsumowanie wyników” (docpro)'],
  ['index.html', `id="metabolicSummaryBtn" data-metabolic-summary-btn class="${PARA}"`, '„Podsumowanie wyników” (kalkulator i kafel Gabinetu)'],
  ['index.html', `class="${PARA}" data-diet-copy-result="energy"`, 'zalecenia energetyczne (kalkulator)'],
  ['gh_igf_therapy.js', `id="copy90days" class="${PARA}"`, 'GH: wydanie leku na 90 dni'],
  ['gh_igf_therapy.js', `id="copy180days" class="${PARA}"`, 'GH: wydanie leku na 180 dni'],
  ['gh_igf_therapy.js', `id="copyManualDays" class="${PARA}"`, 'GH: wydanie leku na własną liczbę dni'],
  ['vilda_home_diet.js', `button('Kopiuj zalecenia', copyReport, '${PARA}')`, 'Gabinet: okno diety'],
  ['vilda_patient_narrative_ui.js', `b.className = '${PARA}';`, '„Kopiuj opis pacjenta” (karta wyników)'],
  ['vilda_patient_documents.js', "copyLook(action('Kopiuj podsumowanie'", 'Dokumenty: kafel „Kopiuj podsumowanie”'],
  ['vilda_patient_documents.js', "copyLook(action('Kopiuj opis pacjenta'", 'Dokumenty: kafel „Kopiuj opis pacjenta”'],
  ['vilda_patient_documents.js', "copyLook(button(doc, 'Kopiuj opis pacjenta', 'data-patient-documents-copy'))", 'Dokumenty: kopiowanie opisu'],
  ['vilda_patient_documents.js', "node.classList.add('vilda-auth-btn', 'vilda-copy-summary-btn')", 'Dokumenty: pomocnik copyLook()'],
  ['vilda_b64_checklist_ui.js', `b.className = '${PARA}';`, 'SGA: „Kopiuj ściągę B.64”'],
  ['vilda_epicrisis_ui.js', `{type:"button",class:"${PARA}"},"Kopiuj tekst")`, 'epikryza: „Kopiuj tekst”'],
  ['vilda_lab_packages.js', `button(results, 'lab-pkg-copy ${PARA}', 'Kopiuj wyniki', copyResults)`, 'pakiet badań: „Kopiuj wyniki”'],
  ['app.js', `<button type="button" class="adv-copy-analysis-btn ${PARA}">Kopiuj dane</button>`, 'analiza pomiaru historycznego: „Kopiuj dane”'],
];

// Selektory, którymi arkusze sięgają do tych przycisków (identyfikatory, klasy i atrybuty).
const CELE = [
  'vilda-copy-summary-btn', '#abxCopyRec', '#fluCopyRec', '#varCopyRec', '#obesityCopyRec',
  '#metabolicSummaryBtn', '#copy90days', '#copy180days', '#copyManualDays', '#copyB64ChecklistBtn',
  'lab-pkg-copy', 'adv-copy-analysis-btn', 'data-home-diet-action=copy', '[data-patient-documents-copy]',
  '[data-patient-documents-summary]', '[data-patient-documents-description]', 'data-diet-copy-result',
  'data-rapid-copy', 'data-patient-narrative-copy',
];

// Własności wyglądu, których kontekst nie może zmienić (układ — szerokość, wysokość, marginesy,
// wcięcia, flex, wyrównanie i rozmiar pisma w kaflu — wolno).
const WYGLAD = /^(-webkit-)?(background|color|border|box-shadow|backdrop-filter|animation|font-weight|font-family|filter|opacity|outline)/;

const arkusze = () => fs.readdirSync(korzen).filter((plik) => plik.endsWith('.css'));

// Reguły (selektor, deklaracje) z arkusza w postaci zwartej; @media rozwinięte do reguł w środku.
function reguly(css) {
  const wynik = [];
  for (const m of bezKomentarzy(zwartyCss(css)).matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    wynik.push({ selektor: m[1].trim(), deklaracje: m[2] });
  }
  return wynik;
}

// Czy selektor sięga do przycisku kopiującego — część w :not(...) wyklucza, więc jej nie liczymy.
const celuje = (selektor) => {
  const bezNot = selektor.replace(/:not\([^)]*\)/g, '');
  return CELE.some((cel) => bezNot.includes(cel));
};

const wlasnosci = (deklaracje) => deklaracje.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);

describe('P-KOPIUJ-WYGLAD: wspólny wygląd przycisków kopiujących podsumowania', () => {
  it('wspólna reguła stoi w vilda_chrome.css i ma barwy wzorca z karty pacjenta', () => {
    const css = zwartyCss(czytaj('vilda_chrome.css'));
    for (const fragment of [
      '.vilda-auth-btn.vilda-copy-summary-btn{',
      'border:1.5px solid #c4b5fd!important;border-radius:var(--radius-14)!important;color:#5b21b6!important;background:#ede9fe!important;box-shadow:0 3px 10px #7c3aed33!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;',
      '.vilda-auth-btn.vilda-copy-summary-btn:hover{background:#e3ddfc!important}',
      '.vilda-auth-btn.vilda-copy-summary-btn:active{background:#d6ccfa!important;transform:translateY(1px)}',
      '@media(max-width:720px),(pointer:coarse)and (max-width:1366px){.vilda-auth-btn.vilda-copy-summary-btn{border-color:#ddd6fe!important;color:#6d28d9!important;background:#f5f3ff!important;box-shadow:none!important}',
    ]) expect(css, fragment).toContain(fragment);
  });

  it('vilda_auth_ui.css nie ma już własnej kopii reguły — zostaje tylko dymek potwierdzenia', () => {
    const css = bezKomentarzy(czytaj('vilda_auth_ui.css'));
    expect(css).not.toMatch(/\.vilda-copy-summary-btn\b/);
    expect(css).not.toMatch(/\.vilda-copy-summary-row\b/);
    expect(css).toMatch(/\.vilda-copy-summary-toast\b/);
  });

  it.each(PRZYCISKI)('%s: przycisk niesie parę klas wspólnego wyglądu (%#)', (plik, fragment) => {
    expect(czytaj(plik)).toContain(fragment);
  });

  it('każda strona, która ładuje przycisk kopiujący, ładuje też vilda_chrome.css', () => {
    const zrodla = [...new Set(PRZYCISKI.map(([plik]) => plik).filter((plik) => plik.endsWith('.js')))];
    const strony = fs.readdirSync(korzen).filter((plik) => plik.endsWith('.html'));
    const bez = [];
    for (const strona of strony) {
      const html = czytaj(strona);
      const laduje = zrodla.filter((js) => new RegExp(`<script[^>]*src="(\\./)?${js.replace('.', '\\.')}[?"]`).test(html));
      const maPrzycisk = laduje.length > 0 || /class="[^"]*vilda-copy-summary-btn/.test(html);
      if (maPrzycisk && !/href="(\.\/)?vilda_chrome\.css[?"]/.test(html)) bez.push(strona);
    }
    expect(bez).toEqual([]);
  });

  it('żaden arkusz nie zmienia barw, obrysu ani cienia przycisków kopiujących — kontekst zmienia tylko układ', () => {
    const naruszenia = [];
    for (const plik of arkusze()) {
      for (const { selektor, deklaracje } of reguly(czytaj(plik))) {
        if (!celuje(selektor)) continue;
        if (plik === 'vilda_chrome.css' && /^\.vilda-auth-btn\.vilda-copy-summary-btn(:hover|:active|:focus-visible)?$/.test(selektor)) continue;
        // Pseudoelement wyłączony (dawny obrys „Podsumowania wyników”) to nie przemalowanie.
        if (/::?(after|before)$/.test(selektor) && /^content:none(!important)?$/.test(deklaracje.trim())) continue;
        const zle = wlasnosci(deklaracje).filter((w) => WYGLAD.test(w));
        if (zle.length) naruszenia.push(`${plik}: ${selektor.slice(0, 160)} → ${zle.join(', ')}`);
      }
    }
    expect(naruszenia).toEqual([]);
  });

  it('styl w znaczniku przycisku kopiującego zmienia tylko układ', () => {
    const naruszenia = [];
    for (const plik of [...new Set(PRZYCISKI.map(([p]) => p))]) {
      const tekst = czytaj(plik);
      for (const m of tekst.matchAll(/<button\b[^>]*vilda-copy-summary-btn[^>]*>/g)) {
        const styl = /style="([^"]*)"/.exec(m[0]);
        if (!styl) continue;
        const zle = wlasnosci(styl[1]).filter((w) => WYGLAD.test(w));
        if (zle.length) naruszenia.push(`${plik}: ${m[0].slice(0, 120)} → ${zle.join(', ')}`);
      }
    }
    expect(naruszenia).toEqual([]);
  });

  it('„Podsumowanie wyników” nie ma już obracającego się obrysu ani jego animacji', () => {
    for (const plik of arkusze()) {
      const css = bezKomentarzy(czytaj(plik));
      expect(css, plik).not.toContain('rotateSummaryBorder');
    }
    // Zmienna animowana tylko na potrzeby obrysu znikła razem z nim.
    expect(bezKomentarzy(czytaj('style.css'))).not.toMatch(/@property\s+--angle\b/);
  });

  it('karty leczenia w skórce iOS nie nakładają szkła na przyciski kopiujące', () => {
    const css = bezKomentarzy(czytaj('ios26-v2.css'));
    for (const id of ['#abxCopyRec', '#fluCopyRec', '#varCopyRec', '#obesityCopyRec', '#copy90days', '#copy180days']) {
      expect(css, id).not.toContain(id);
    }
  });
});
