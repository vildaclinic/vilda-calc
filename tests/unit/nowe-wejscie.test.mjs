import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

// P-NOWE-WEJSCIE: nowe ekrany są domyślne; po „?nowe-wejscie=0” moduł nie może nic zmienić.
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
  it('powrót do poprzednich ekranów: bez klasy, nasłuchów, zapisów i haków', () => {
    const { window, document } = uruchom('https://example.test/index.html', { 'vilda-nowe-wejscie': '0' });
    expect(Object.keys(window.VildaWejscie)).toEqual(['on']);
    expect(window.VildaWejscie.on()).toBe(false);
    expect(document.documentElement.classList.add).not.toHaveBeenCalled();
    expect(document.addEventListener).not.toHaveBeenCalled();
    expect(window.addEventListener).not.toHaveBeenCalled();
    expect(document.createElement).not.toHaveBeenCalled();
    expect(window.localStorage.setItem).not.toHaveBeenCalled();
    expect(window.history.replaceState).not.toHaveBeenCalled();
  });
  it('adres zapisuje i zdejmuje powrót do poprzednich ekranów', () => {
    const { window, pamiec } = uruchom('https://example.test/?nowe-wejscie=0');
    expect(window.VildaWejscie.on()).toBe(false);
    expect(pamiec).toEqual({ 'vilda-nowe-wejscie': '0' });
    expect(uruchom('https://example.test/?nowe-wejscie=1', pamiec).window.VildaWejscie.on()).toBe(true);
    expect(pamiec).toEqual({});
  });
  it.each([['bez zapisu', {}], ['z wcześniejszym włączeniem', { 'vilda-nowe-wejscie': '1' }]])('domyślnie nowe ekrany (%s): klasa na <html> przed startem logowania', (_opis, pamiec) => {
    const { window, document } = uruchom('https://example.test/', pamiec);
    expect(window.VildaWejscie.on()).toBe(true);
    expect(document.documentElement.classList.add).toHaveBeenCalledWith('vilda-nowe-wejscie');
  });
  it.each(['vilda_chrome.js', 'vilda_session_bridge.js'])('%s: logowanie wczytane na żądanie ma te same ekrany', plik => {
    const kod = readFileSync(new URL(`../../${plik}`, import.meta.url), 'utf8');
    const [warunek] = kod.match(/\(function\(\)\{try\{return \w\.localStorage\.getItem\("vilda-nowe-wejscie"\).*?\}\)\(\)/);
    const [, okno] = warunek.match(/return (\w)\./);
    const wynik = getItem => vm.runInNewContext(warunek, { [okno]: { localStorage: { getItem } } });
    expect([null, '1', '0'].map(x => wynik(() => x))).toEqual([true, true, false]);
    expect(wynik(() => { throw new Error('zablokowane'); })).toBe(true);
  });
  it('zablokowana pamięć przeglądarki = nowe ekrany', () => {
    const { window } = uruchom('https://example.test/');
    const zablokowane = { ...window, VildaWejscie: undefined };
    Object.defineProperty(zablokowane, 'localStorage', { get() { throw new Error('zablokowane'); } });
    vm.runInNewContext(zrodlo, { window: zablokowane, URL });
    expect(zablokowane.VildaWejscie.on()).toBe(true);
  });
});
