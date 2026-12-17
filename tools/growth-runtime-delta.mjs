// Verify the compact legacy code against the release immediately preceding
// isolation. New, readable blocks are edited directly in the runtime sources.
// node tools/growth-runtime-delta.mjs [directory-containing-baseline-files]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = '6804f26edec18a84560f7e923c4e5d96747df40f';
function once(source, key, value) {
  const pos = source.indexOf(key);
  if (pos < 0 || source.indexOf(key, pos+1) >= 0) throw new Error('Expected one occurrence of ' + key.slice(0, 65));
  return source.slice(0, pos) + value + source.slice(pos + key.length);
}
function range(source, first, last) {
  const a = source.indexOf(first), b = source.indexOf(last, a + first.length);
  if (a < 0 || b < 0) throw new Error('Missing range ' + first + ' … ' + last);
  return source.slice(a,b);
}
function app(before, readable) {
  let s = once(before,
    range(before, 'if(writeResultsModeStorage(professionalMode?', 'if(typeof updateAdvancedGrowthAccess'),
    'writeResultsModeStorage(professionalMode?"professional":"standard");\ndispatchResultsModeSyncEvent(professionalMode);\n');
  const collect = 'function collectAdvancedMeasurements(e)';
  s = once(s, collect, '\n' + range(readable, '// History rows in the intake editor', collect) + collect);
  s = once(s, range(s, 'typeof window.syncAdvancedGrowthRowsToBasic==', 'typeof window.vildaPersistScheduleSave=='), '');
  s = once(s, range(s, 'syncAdvancedGrowthRowsToBasic:typeof', 'vildaPersistScheduleSave:typeof'), '');
  s = once(s, 'basic:presence.basic===true,', '');
  const pair = 'function vildaShouldPreserveRestoredGrowthSync(source,target){';
  s = once(s, pair, range(readable, pair, '\n  const remembered='));
  s = once(s, '"advName","basicGrowthName",', '"advName",...(window.VildaGrowthMode?.free()?["basicGrowthName"]:[]),');
  s = once(s, 'advanced:null,growthBasic:null,', 'advanced:null,...(window.VildaGrowthMode?.free()?{growthBasic:null}:{}),');
  for (const name of ['addBasicGrowthMeasurementRow','calculateBasicGrowth']) {
    s = once(s, name + ':typeof window<"u"&&typeof window.' + name + '=="function"?window.' + name + ':null',
      '...(window.VildaGrowthMode?.free()?{' + name + ':window.' + name + '}:{})');
  }
  const intake = '"app:row"),t.appendChild(n),e){';
  s = once(s, intake, intake + 'globalThis.vildaRestoreIntakeObservation?.(n,e,options);');
  for (const [anchor, name] of [['months:r,weight:i,height:o','t'], ['ageYears:t.ageYears,height:t.height,weight:t.weight','t'],
    ['months:e.months,weight:e.weight,height:e.height','e']]) {
    s = once(s, anchor, anchor + ',...globalThis.vildaIntakeObservationMetadata?.(' + name + ')');
  }
  return s;
}
function estimatedIntake(before) {
  let s = once(before, 'months:g,weight:l,height:y', 'months:g,weight:l,height:y,...m.vildaIntakeObservationMetadata?.(n)');
  s = once(s, 'Number(t.height):t.height}}function q(t)', 'Number(t.height):t.height,...m.vildaIntakeObservationMetadata?.(t)}}function q(t)');
  return s;
}
function advanced(before, readable) {
  let s = once(before, '    syncAdvancedGrowthRowsToBasic() {},\n', '');
  for (const [fn,result] of [['Ap','false'], ['kt','[]'], ['mn','[]']]) {
    const start = 'function ' + fn + '(){';
    s = once(s, start, start + 'if(i.VildaGrowthHistory?.pending?.())return ' + result + ';');
  }
  s = once(s, range(s, 't.syncAdvancedGrowthRowsToBasic!==', 't.schedulePersist!=='), '');
  s = once(s, 'k=B(t,"syncAdvancedGrowthRowsToBasic"),', '');
  s = once(s, 'syncAdvancedGrowthRowsToBasic:typeof k=="function"?k:null,', '');
  const metadata = 'function reconcileAdvancedIntakeGhIdentity';
  s = once(s, metadata, range(readable, '// Carry the observation ID', metadata) + metadata);
  for (const [name, row, fromAdvanced] of [['wa','r',true],['ba','r',false],['ma','t',true],['va','t',false]]) {
    const target = row === 'r' ? 'if(!r||typeof r.querySelector!="function")return!1;' : 'return!1;';
    const anchor = range(s,'function ' + name + '(e,t){',target) + target;
    s = once(s, anchor, anchor + 'if(!shareObservation(e,' + row + ',' + fromAdvanced + '))return!1;');
  }
  s = once(s,'const N=l().find(I=>!Pgh.has(I)&&!Ggh0(I)&&Ggh2(A,I));','const N=anonymousGhTwin(s(),l(),Pgh,A);');
  s = once(s,'(!!n||Ggh2(e,t))?Ggh1','(!!n||!i.VildaGrowthMode?.pro()&&Ggh2(e,t))?Ggh1');
  const start = 'previousLine:29101})}';
  const reset = 'function refreshAdvancedResult(callback, element)';
  s = once(s,reset,range(readable,'function clearAdvancedResultEmphasis(result)',reset)+reset);
  s = once(s,'r.style.borderColor="",r.style.fontSize="",','clearAdvancedResultEmphasis(r),');
  return once(s, start, range(readable, start, 'typeof d=="function"&&d();const O=Zn('));
}
function free(before, readable) {
  const program = parse(before, {ecmaVersion:'latest'});
  const functions = new Map(program.body[0].expression.callee.body.body
    .filter(node => node.type === 'FunctionDeclaration')
    .map(node => [node.id.name, before.slice(node.start, node.end)]));
  const select = names => names.split(' ').map(name => functions.get(name)).join('\n');
  const addRow = select('O').replace(/([ri])\.addEventListener\(/g,'listen($1,');
  const guard = range(readable, 'function refreshBasicResult(', 'function z(){');
  const calculate = select('z').split('if(Z(),R())')[0]
    .replace('function z(){','function z(){\n  ').replace('const PB=ye();','const PB=false;') + 'Z()}';
  const chart = select('Ce').split('const n=Ge(),a=typeof window.advancedGrowthData')[0]
    + range(readable,'\n  try {\n    await t({source:', '\nfunction Z(){');
  return readable.slice(0, readable.indexOf('const basicGrowthRowMetadata='))
    + 'const basicGrowthRowMetadata=new WeakMap;\n'
    + select('readSupportedBasicGrowthRowMetadata withBasicGrowthRowMetadata l ne q ge h x S fe P de D _') + '\n'
    + addRow + '\n' + select('X we Ge Bba') + '\n' + guard + calculate + '\n' + chart + '\n'
    + select('Z W Ne ke') + readable.slice(readable.indexOf('\n\n// A Free measurement'));
}

for (const [name, apply] of [['app.js',app], ['vilda_advanced_growth.js',advanced], ['growth-basic-module.js',free], ['vilda_estimated_intake.js',estimatedIntake]]) {
  const before = process.argv[2] ? readFileSync(join(process.argv[2],name),'utf8') :
    execFileSync('git',['show',baseline + ':' + name],{cwd:root,encoding:'utf8',maxBuffer:2**23});
  const current = readFileSync(join(root,name),'utf8');
  const compiled = apply(before,current);
  if (compiled !== current) {
    let i=0;
    while (compiled[i] === current[i]) i++;
    throw new Error(name + ' unexpected change at character ' + i + ': ' + JSON.stringify(compiled.slice(i,i+65)) + ' ≠ ' + JSON.stringify(current.slice(i,i+65)));
  }
  console.log(name + ' OK');
}
