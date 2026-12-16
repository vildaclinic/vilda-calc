import fs from 'node:fs';
import { expect, test, vi } from 'vitest';
import { nasluchy } from '../support/powloka-harness.mjs';

// Run the calculator binding itself. Stub only the DOM, owner and source
// changes. Playwright covers the real computations and storage adapter.
const source = fs.readFileSync(new URL('../../custom-fixes.js', import.meta.url), 'utf8');
const marker = source.indexOf('window.__vildaBindSteroidPatient = observe');
const binding = source.slice(source.lastIndexOf('(function () {', marker), source.indexOf('})()', marker) + 4);

function mounted(tool) {
  const fields = {};
  const field = id => fields[id] ??= nasluchy({ id, value: '', style: {}, options: [] });
  const doc = nasluchy({ getElementById: field, querySelector: () => field('form') });
  const session = { visit: { visitId: 'SYNTHETIC-VISIT' },
    user: { weight: 46, height: 158, age: 12, sex: 'M', tannerStage: 1 } };
  const growth = { kind: 'G', stage: 2, usableForGrowth: true };
  const reset = vi.fn(), compute = vi.fn(), save = vi.fn();
  const pane = { hidden: false };
  let token = 1;
  const win = nasluchy({
    frameElement: pane,
    location: { pathname: '/' + tool + '.html' },
    parent: { VildaShell: { getPatientContextToken: () => token } },
    sessionStorage: { getItem: () => null },
    VildaPersistence: { readMainSession: () => session },
    VildaPubertyAssessmentContext: { readActiveContext: () => ({ assessmentContext: { status: 'ready' }, growth }) },
    resetHoma: reset, computeHoma: compute,
  });
  new Function('window', 'document', binding)(win, doc);
  if (tool === 'steroidy') win.__vildaBindSteroidPatient({reset, compute, save});
  return {
    fields, session, growth, reset, compute, save, pane,
    sync() { win.dispatchEvent({type: 'storage', key: 'vildaMainSessionV1'}); },
    changeToken() { token++; doc.dispatchEvent({type: 'vilda:patient-context-changed'}); },
    input(id, value) { fields[id].value = value; fields.form.dispatchEvent({type:'input', target: fields[id]}); },
  };
}

test.each(['', '46'])('Steroidy traktują jako ręczny także wpis „%s” i odwołują wybór po zmianie kontekstu', value => {
  const view = mounted('steroidy');
  view.input('weight', value);
  Object.assign(view.session.user, { weight: 37, height: 147 });
  view.sync();
  expect(view.fields.weight.value).toBe(value);
  expect(view.fields.height.value).toBe('147');
  expect(view.fields.calculationReview.hidden).toBe(false);
  view.changeToken();
  expect(view.reset).toHaveBeenCalledTimes(2);
  expect(view.fields.weight.value).toBe('37');
  expect(view.fields.calculationReview.hidden).toBe(true);
  expect(view.fields.calculationLocal.textContent).toBe('');
});

test('HOMA odróżnia G2 i G4 również w tej samej kategorii i nie wraca do starej liczby przy utracie kwalifikacji', () => {
  const view = mounted('homa-ir');
  view.fields.stage.options = [{value: 'pub', textContent: 'Pokwitanie'}];
  expect(view.fields.stage.value).toBe('pub');
  view.input('stage', 'pre');
  view.sync();
  expect(view.fields.calculationReview.hidden).toBe(true);
  view.growth.stage = 4;
  view.sync();
  expect(view.fields.stage.value).toBe('pre');
  expect(view.fields.calculationSource.textContent).toContain('pokwitanie (G4)');
  expect(view.fields.calculationReview.hidden).toBe(false);
  view.fields.useVisitData.dispatchEvent({type:'click'});
  expect(view.fields.stage.value).toBe('pub');
  view.growth.usableForGrowth = false;
  view.sync();
  expect(view.fields.stage.value).toBe('');
  expect(view.fields.calculationReview.hidden).toBe(true);
});

test('Steroidy utrwalają potrzebę sprawdzenia dopiero po pokazaniu panelu tej samej wizyty', () => {
  const view = mounted('steroidy');
  view.input('height', '155');
  view.pane.hidden = true;
  view.session.user.height = 147;
  view.sync();
  view.fields.confirmLocalData.dispatchEvent({type:'click'});
  expect(view.save).not.toHaveBeenCalled();
  expect(view.fields.calculationReview.hidden).toBe(false);
  view.pane.hidden = false;
  view.sync();
  view.sync();
  expect(view.save).toHaveBeenCalledOnce();
  expect(view.save).toHaveBeenCalledWith(expect.objectContaining({review: true}));
  view.pane.hidden = true;
  view.session.user.height = 158;
  view.sync();
  view.changeToken();
  view.pane.hidden = false;
  view.sync();
  expect(view.save).toHaveBeenCalledOnce();
  expect(view.fields.calculationReview.hidden).toBe(true);
  expect(view.fields.height.value).toBe('158');
});

test('Sprzeczność właściciela przerywa sprawdzanie lokalnego wpisu, mimo zachowanego identyfikatora wizyty', () => {
  const view = mounted('steroidy');
  view.input('weight', '41');
  view.session.user.weight = 37;
  view.sync();
  expect(view.fields.calculationReview.hidden).toBe(false);
  view.session.patientId = 'FICTIONAL-OTHER';
  view.fields.confirmLocalData.dispatchEvent({type:'click'});
  expect(view.fields.calculationReview.hidden).toBe(true);
  expect(view.fields.calculationSource.textContent).toBe('');
  expect(view.save).toHaveBeenCalledOnce();
  delete view.session.patientId;
  view.sync();
  expect(view.fields.weight.value).toBe('37');
  expect(view.fields.calculationReview.hidden).toBe(true);
});
