import {readFileSync} from 'node:fs';

// Run the production UMD with the same verified-plan interface as the clinical screen.
// This account is local to the fixture and does not change the process's global plan.
export function fictionalEpicrisis(){
  const module={exports:{}};
  const source=readFileSync(new URL('../../vilda_epicrisis.js',import.meta.url),'utf8');
  new Function('self','module',source)({VildaProAccess:{hasAccess:()=>true}},module);
  return module.exports;
}
