import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

// P-KLIRENS-INNA-OSOBA: wartości startowe ukrytych pól o próbce muszą zgadzać się z ich definicją.
const root = new URL('../../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const workflow = read('clcr_ui_workflow.js');
const start = workflow.indexOf('  function isSpecimenContextField(');
const functions = workflow.slice(start, workflow.indexOf('\n  function newMeasurement(', start));
const { isField, initial } = vm.runInNewContext(`(() => { ${functions}
  return { isField: isSpecimenContextField, initial: specimenContextDefault }; })()`);

const hidden = new Map();
for (const [tag] of read('kalkulator-klirens.html').matchAll(/<input[^>]*type="hidden"[^>]*>/g))
  hidden.set(tag.match(/ id="([^"]+)"/)[1], tag.match(/ value="([^"]*)"/)[1]);
for (const file of readdirSync(root).filter(name => /^clcr_.*_ui\.js$/.test(name)))
  for (const [, id, value] of read(file).matchAll(/\{ id: "([^"]+)",[^}]*type: "hidden", value: "([^"]*)"/g)) hidden.set(id, value);

// Sposób wpisu, jednostki i wariant wzoru nie są danymi poprzedniej osoby.
const SETTINGS = /(_inputMode|_entry_mode|_outputUnit|_reportedUnit)$|^ktvVariant$/;

describe('Klirens — ukryte pola o próbce po „OK – to inna osoba”', () => {
  it('każde ukryte pole jest ustawieniem albo ma znaną wartość startową', () => {
    expect(hidden.size).toBeGreaterThan(60);
    expect([...hidden.keys()].filter(id => isField(id) === SETTINGS.test(id))).toEqual([]);
  });

  it('wartość startowa zgadza się z definicją pola', () => {
    const fields = [...hidden].filter(([id]) => isField(id));
    expect(Object.fromEntries(fields.map(([id]) => [id, initial(id)]))).toEqual(Object.fromEntries(fields));
  });
});
