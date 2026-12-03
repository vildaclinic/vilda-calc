import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const xlsx = require('../../xlsx.full.min.js');
const sample = readFileSync(new URL('../../zscore_przyklad_olaf.xlsx',import.meta.url));
function fixture(rows,type) {
  const workbook=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook,xlsx.utils.aoa_to_sheet([['Dane fikcyjne'],...Array.from({length:rows},(_,i)=>[i])]),'Test');
  return xlsx.write(workbook,{bookType:type,type:'buffer',compression:true});
}
test('odczytuje ograniczony XLS i XLSX, odrzuca zbyt duży plik i zbyt wiele wierszy',async ({page})=>{
  await page.goto('/tests/fixtures/service-worker-runner.html');
  const shifted=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(shifted,{A100:{t:'s',v:'Przykład'},A200:{t:'n',v:2},A299:{t:'n',v:4},'!ref':'A100:A299'},'Test');
  const lateRows=xlsx.write(shifted,{bookType:'xlsx',type:'buffer'});
  for(const [bytes,kind] of [[sample,'ok'],[fixture(2,'biff8'),'ok'],[fixture(251,'xlsx'),'rows'],[lateRows,'rows'],[null,'size']]){
    const result=await page.evaluate(async ({encoded})=>{
      const file=new Blob([encoded?Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0)):new Uint8Array(4*1024*1024+1)]);
      const worker=new Worker('/vilda_professional_module.js');
      try{
        return await new Promise((resolve,reject)=>{
          worker.onerror=event=>reject(new Error(event.message));
          worker.onmessage=event=>resolve(event.data);
          worker.postMessage(file);
        });
      }finally{worker.terminate();}
    },{encoded:bytes?Buffer.from(bytes).toString('base64'):null});
    if(kind==='ok')expect(result.rows.length).toBeGreaterThan(0);
    else expect(result.error).toMatch(kind==='size'?/limit/:/250/);
  }
});
