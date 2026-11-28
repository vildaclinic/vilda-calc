import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyTreatmentDocumentationDelta, restoreTreatmentDocumentationBaseline } from '../../tools/treatment-documentation-vault-delta.mjs';
import { restoreDocumentOutcomesBaseline } from '../../tools/document-outcomes-vault-delta.mjs';
import { restoreStagedDocumentationBaseline } from '../../tools/staged-documentation-vault-delta.mjs';
import { applyDiagnosisMutationDelta, restoreDiagnosisMutationBaseline } from '../../tools/diagnosis-mutation-vault-delta.mjs';
import { restoreTreatmentSyncHydrationBaseline } from '../../tools/treatment-sync-hydration-vault-delta.mjs';
const source=restoreStagedDocumentationBaseline(readFileSync(new URL('../../vilda_vault.js',import.meta.url),'utf8'));
const manifest=JSON.parse(readFileSync(new URL('../../runtime/treatment-documentation-v1/manifest.json',import.meta.url),'utf8'));
const hash=value=>createHash('sha256').update(value).digest('hex');
const native=value=>value.slice(value.indexOf('/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */'),
  value.indexOf('/* END VILDA CLINICAL WORKSPACE NATIVE V1 */')+'/* END VILDA CLINICAL WORKSPACE NATIVE V1 */'.length);
describe('strict treatment-document durability outer layer',()=>{
  it('replays diagnosis mutation over the exact staged image without changing the sealed native block',()=>{
    const integrated=restoreTreatmentSyncHydrationBaseline(readFileSync(new URL('../../vilda_vault.js',import.meta.url),'utf8'));
    const base=restoreDiagnosisMutationBaseline(integrated);
    expect(hash(base)).toBe('e81664683e3ba5f1fce10fafa8b4927469076c0ade3e37970231f076b3eca9cc');
    expect(applyDiagnosisMutationDelta(base)).toBe(integrated);
    expect(native(base)).toBe(native(integrated));
    expect(()=>restoreDiagnosisMutationBaseline(integrated+'\n')).toThrow(/integrated image/);
    expect(()=>applyDiagnosisMutationDelta(base+'\n')).toThrow(/reviewed base/);
  });
  it('replays over the exact frozen outcome image and preserves the protected native source',()=>{
    const base=restoreTreatmentDocumentationBaseline(source);
    expect(hash(base)).toBe('c6913f1a9c665429ce9ac27f49b86d5ac80ac15bd14273dc329f3044943770f5');
    expect(applyTreatmentDocumentationDelta(base)).toBe(source); expect(hash(source)).toBe(manifest.integratedVaultSHA256);
    expect(native(source)).toBe(native(base)); expect(native(source)).not.toBe('');
    expect(restoreDocumentOutcomesBaseline(source)).toBe(restoreDocumentOutcomesBaseline(base));
  });
  it('rejects a changed input and any unrelated generated-artifact mutation',()=>{
    expect(()=>applyTreatmentDocumentationDelta(restoreTreatmentDocumentationBaseline(source)+'\n')).toThrow(/reviewed base/);
    expect(()=>restoreTreatmentDocumentationBaseline(source+'\n')).toThrow(/integrated image/);
  });
});
