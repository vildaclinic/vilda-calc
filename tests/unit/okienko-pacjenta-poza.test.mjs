import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// P-OKIENKO-POZA (decyzja właściciela 2026-12-12): dotknięcie poza okienkiem pacjenta zamyka je
// także wtedy, gdy trafia w treść panelu, czyli w ramkę tej samej domeny. Dane wyłącznie fikcyjne.
const source = fs.readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const start = source.indexOf('/* P-OKIENKO-POZA');
const end = source.indexOf('function _e(){', start);
const popoverSource = source.slice(start, end);

function listeners() {
  const map = new Map();
  return {
    addEventListener: vi.fn((type, fn, capture) => { if (!map.has(type)) map.set(type, new Map()); map.get(type).set(fn, capture); }),
    removeEventListener: vi.fn((type, fn) => map.get(type)?.delete(fn)),
    count: (type) => map.get(type)?.size || 0,
    capture: (type) => [...(map.get(type)?.values() || [])],
    fire: (type) => { for (const fn of [...(map.get(type)?.keys() || [])]) fn({ type }); },
  };
}
function documentWith(frames = []) {
  return { ...listeners(), querySelectorAll: (selector) => selector === 'iframe' ? frames : [] };
}
function frameOf(doc) { return { contentDocument: doc }; }

function harness() {
  const nested = documentWith();
  const card = documentWith([frameOf(nested)]);
  const other = documentWith();
  const crossOrigin = { get contentDocument() { throw new Error('cross-origin'); } };
  const top = documentWith([frameOf(card), frameOf(other), crossOrigin, frameOf(null), frameOf(card)]);
  const chip = { setAttribute: vi.fn() };
  top.getElementById = (id) => id === 'vildaPatientChip' ? chip : null;
  const actions = { _docproFinish: { visitId: 'fikcyjna-wizyta' } };
  const popover = { hidden: false, classList: { remove: vi.fn() },
    querySelector: selector => selector === '[data-vsp-actions]' ? actions : null };
  const api = new Function('o', 'Ch_refreshSaveState', `var O=false,h=null;${popoverSource}
    return { watch: Ch_watchOutside, close: te, open(node) { h = node; O = true; Ch_watchOutside(); }, isOpen: () => O };`)(top, vi.fn());
  return { api, top, card, nested, other, chip, popover, actions };
}

describe('Okienko pacjenta: dotknięcie treści panelu zamyka okienko (P-OKIENKO-POZA)', () => {
  it('nasłuchuje w każdej ramce tej samej domeny, także zagnieżdżonej, raz na dokument', () => {
    const h = harness();
    h.api.open(h.popover);
    for (const doc of [h.card, h.nested, h.other]) {
      expect(doc.count('pointerdown')).toBe(1);
      expect(doc.capture('pointerdown')).toEqual([true]);
    }
    expect(h.top.count('pointerdown')).toBe(0);
  });

  it('dotknięcie w ramce zamyka okienko i zdejmuje nasłuch ze wszystkich ramek', () => {
    const h = harness();
    h.api.open(h.popover);
    h.nested.fire('pointerdown');
    expect(h.api.isOpen()).toBe(false);
    expect(h.actions._docproFinish).toBeNull();
    expect(h.popover.classList.remove).toHaveBeenCalledWith('is-visible');
    expect(h.chip.setAttribute).toHaveBeenCalledWith('aria-expanded', 'false');
    for (const doc of [h.card, h.nested, h.other]) expect(doc.count('pointerdown')).toBe(0);
  });

  it('ponowne otwarcie nie dubluje nasłuchu, a zamknięcie innym sposobem też go zdejmuje', () => {
    const h = harness();
    h.api.open(h.popover);
    h.api.open(h.popover);
    expect(h.card.count('pointerdown')).toBe(1);
    h.api.close();
    for (const doc of [h.card, h.nested, h.other]) expect(doc.count('pointerdown')).toBe(0);
  });
});
