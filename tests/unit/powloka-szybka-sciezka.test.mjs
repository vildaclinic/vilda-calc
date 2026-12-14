import { expect, it, vi } from 'vitest';
import { powloka } from '../support/powloka-harness.mjs';

it('po wyczyszczeniu Startu zastępuje także wczytywany formularz, zachowuje pozostałe narzędzia', () => {
  const { shell, load, ramki, tick } = powloka();
  const docpro = ramki.get('docpro.html');
  docpro.contentDocument.documentElement.classList.remove('vilda-embedded');
  load('docpro'); // błąd zaplanował ponowną próbę za 1500 ms
  shell.navigate('lab');
  const lab = load('lab');
  shell.navigate('klirens');
  const klirens = ramki.get('kalkulator-klirens.html'); // wciąż przed load
  shell.navigate('start');
  const start = load('start');
  for (const frame of [docpro, lab, klirens, start]) frame.remove = vi.fn();

  shell.afterRapidClear(start.contentWindow);

  expect(docpro.remove).toHaveBeenCalledOnce();
  expect(klirens.remove).toHaveBeenCalledOnce();
  expect(start.remove).not.toHaveBeenCalled();
  expect(lab.remove).not.toHaveBeenCalled();
  expect(shell.getCurrentRoute()).toBe('start');
  shell.navigate('klirens');
  klirens.dispatchEvent({ type: 'load' }); // spóźniona odpowiedź starej ramki
  expect(load('klirens')).not.toBe(klirens);
  shell.navigate('docpro');
  const nowy = load('docpro');
  expect(nowy).not.toBe(docpro);
  const adres = nowy.src;
  tick(1600);
  expect(nowy.src).toBe(adres);
  shell.navigate('lab');
  expect(load('lab')).toBe(lab);
});

it('ukryty panel lub wciąż wybrany pacjent nie mogą spowodować usunięcia formularza', () => {
  const { shell, load, win } = powloka();
  const docpro = load('docpro');
  docpro.remove = vi.fn();
  shell.navigate('start');
  const start = load('start');
  shell.afterRapidClear(docpro.contentWindow);
  win.sessionStorage.getItem = key => key === 'vildaCurrentPatientId' ? 'pacjent-testowy' : null;
  shell.afterRapidClear(start.contentWindow);
  expect(docpro.remove).not.toHaveBeenCalled();
  shell.navigate('docpro');
  expect(load('docpro')).toBe(docpro);
});
