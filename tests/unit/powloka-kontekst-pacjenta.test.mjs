import { expect, it, vi } from 'vitest';
import { powloka } from '../support/powloka-harness.mjs';

function workspace() {
  const values = new Map([
    ['vildaCurrentPatientId', 'fictional-a'],
    ['vilda-vault-session-v2', JSON.stringify({userId:'fictional-owner'})],
  ]);
  const env = powloka(null, host => { host.sessionStorage.getItem = key => values.get(key) ?? null; });
  const docpro = env.load('docpro');
  function select(key, value) {
    if (value) values.set(key, value);
    else values.delete(key);
    env.win.dispatchEvent({type:'storage', key});
  }
  return {...env, docpro, select, token:env.shell.getPatientContextToken};
}

it('ten sam wybór trwa między panelami, natomiast A → B → A nie przywraca uprawnień starej operacji', async () => {
  const {shell, load, select, token} = workspace();
  const first = token();
  expect(first).not.toContain('fictional');
  shell.navigate('lab');
  const lab = load('lab'), change = vi.fn();
  lab.contentDocument.addEventListener('vilda:patient-context-changed', change);
  shell.navigate('start');
  load('start');
  expect(token()).toBe(first);
  select('vildaCurrentPatientId','fictional-b');
  const second = token();
  expect(second).not.toBe(first);
  select('vildaCurrentPatientId','fictional-a');
  expect([first,second]).not.toContain(token());
  await Promise.resolve();
  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0][0].detail).toBeUndefined();
  shell.navigate('lab');
  expect(load('lab')).toBe(lab);
});

it('przyjęcie innej wizyty i konta zmienia kontekst, odświeżenie tej samej sesji go zachowuje', () => {
  const {docpro, token, select} = workspace();
  const current = {visitId:'first', patientId:'fictional-a'};
  docpro.contentWindow.VildaVisitContext = {capture:() => current};
  const signal = () => docpro.contentDocument.dispatchEvent({type:'vilda:home-encounter-changed'});
  signal();
  const first = token();
  signal();
  select('vilda-vault-session-v2', JSON.stringify({userId:'fictional-owner',expiresAtISO:'2026-12-31'}));
  expect(token()).toBe(first);
  current.visitId = 'second';
  signal();
  expect(token()).not.toBe(first);
  const second = token();
  select('vilda-vault-session-v2',JSON.stringify({userId:'other'}));
  expect(token()).not.toBe(second);
});

it.each(['gh','homa','steroidy','cukrzyca'])('ukryty kalkulator %s zostaje dla tego samego wyboru i jest zastępowany po zmianie', route => {
  const {shell, load, select} = workspace();
  shell.navigate(route);
  const old = load(route);
  old.remove = vi.fn();
  shell.navigate('start');
  load('start');
  shell.navigate(route);
  expect(load(route)).toBe(old);
  shell.navigate('start');
  select('vildaCurrentPatientId','fictional-b');
  shell.navigate(route);
  expect(old.remove).toHaveBeenCalledOnce();
  expect(load(route)).not.toBe(old);
});

it('dwa puste wejścia w Szybką ścieżkę są różnymi szkicami', () => {
  const {shell, load, select, token, docpro} = workspace();
  docpro.remove = vi.fn();
  shell.navigate('start');
  const home = load('start');
  select('vildaCurrentPatientId',null);
  const empty = token();
  shell.afterRapidClear(home.contentWindow);
  const first = token();
  shell.afterRapidClear(home.contentWindow);
  expect(first).not.toBe(empty);
  expect(token()).not.toBe(first);
});

it('osłona uniemożliwia wejście do poprzedniego dokumentu do chwili przyjęcia nowego', () => {
  const {shell, docpro, load, replaceDocument} = workspace();
  shell.navigate('start');
  load('start');
  docpro.contentWindow.VildaPanelPacjent = {nieaktualny:() => true, utrwal:vi.fn()};
  docpro.contentWindow.location = {reload:vi.fn()};
  shell.navigate('docpro');
  expect(docpro.contentWindow.location.reload).toHaveBeenCalledOnce();
  expect(docpro.inert).toBe(true);
  expect(docpro.contentDocument.documentElement.inert).toBe(true);
  load('docpro');
  expect(docpro.inert).toBe(true);
  replaceDocument('docpro');
  load('docpro');
  expect(docpro.inert).toBe(false);
});
