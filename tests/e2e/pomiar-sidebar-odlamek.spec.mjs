import {spawn} from 'node:child_process';
import {test,expect} from '@playwright/test';
test.describe.configure({retries:0});
test('Dwa przejścia między modułami na czterech workerach oryginalnego odłamka',async()=>{
  test.setTimeout(20*60_000);
  const others=['patient-chip-all-routes.spec.mjs','patient-load-menu-stability.spec.mjs','visit-identity.spec.mjs'];
  const names=['sidebar-navigation-stability.spec.mjs',...others].map(name=>'tests/e2e/'+name);
  const pattern=['desktop slow CPU, (cold and warm forms|clinical tool roundtrip)',...others].join('|');
  const result=await new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test',...names,'--workers=4',
      '--retries=0','--config=pomiar-sidebar.config.mjs','--project=desktop-chromium','--reporter=list',
      '--output=test-results-obciazenie','--trace=retain-on-failure','--grep',pattern],{stdio:'inherit'});
    p.on('error',reject);p.on('close',resolve);
  });
  expect(result).toBe(0);
});
