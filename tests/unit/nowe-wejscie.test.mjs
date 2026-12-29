import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

// P-NOWE-WEJSCIE: wyłączony wyłącznik nie może nic zmienić dla użytkowników.
const zrodlo = readFileSync(new URL('../../vilda_wejscie.js', import.meta.url), 'utf8');

function uruchom(href, pamiec = {}) {
  const document = { documentElement: { classList: { add: vi.fn() } }, addEventListener: vi.fn(), querySelector: () => ({}), createElement: vi.fn() };
  const window = {
    document, addEventListener: vi.fn(), location: { href }, history: { state: null, replaceState: vi.fn() },
    localStorage: { getItem: k => pamiec[k] ?? null, setItem: vi.fn((k, v) => { pamiec[k] = v; }), removeItem: vi.fn(k => { delete pamiec[k]; }) }
  };
  vm.runInNewContext(zrodlo, { window, URL });
  return { window, document, pamiec };
}

describe('nowe ekrany wejścia', () => {
  it('wyłączone: bez klasy, nasłuchów, zapisów i haków', () => {
    const { window, document } = uruchom('https://example.test/index.html');
    expect(Object.keys(window.VildaWejscie)).toEqual(['on']);
    expect(window.VildaWejscie.on()).toBe(false);
    expect(document.documentElement.classList.add).not.toHaveBeenCalled();
    expect(document.addEventListener).not.toHaveBeenCalled();
    expect(window.addEventListener).not.toHaveBeenCalled();
    expect(document.createElement).not.toHaveBeenCalled();
    expect(window.localStorage.setItem).not.toHaveBeenCalled();
    expect(window.history.replaceState).not.toHaveBeenCalled();
  });
  it('zablokowana pamięć przeglądarki = dotychczasowe ekrany', () => {
    const window = { document: { documentElement: { classList: { add: vi.fn() } } }, location: { href: 'https://example.test/' }, get localStorage() { throw new Error('zablokowane'); } };
    vm.runInNewContext(zrodlo, { window, URL });
    expect(window.VildaWejscie.on()).toBe(false);
  });
  it('włączone: klasa na <html> przed startem logowania', () => {
    const { window, document } = uruchom('https://example.test/', { 'vilda-nowe-wejscie': '1' });
    expect(window.VildaWejscie.on()).toBe(true);
    expect(document.documentElement.classList.add).toHaveBeenCalledWith('vilda-nowe-wejscie');
  });
});
