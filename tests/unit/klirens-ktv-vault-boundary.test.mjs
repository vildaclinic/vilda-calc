import { restoreVisitTrashBaseline } from '../../tools/visit-trash-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { restoreKtvVaultBaseline } from '../../tools/klirens-ktv-vault-delta.mjs';
import { restoreDurableVisitsBaseline } from '../../tools/visits-vault-delta.mjs';
import { restorePatientTreatmentBaseline } from '../../tools/patient-treatment-vault-delta.mjs';
import { reduceClinicalWorkspaceVault } from '../../tools/check_clinical_workspace_boundary.mjs';

const deployed = readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8');
const source = restorePatientTreatmentBaseline(restoreVisitTrashBaseline(deployed));
const manifest = JSON.parse(readFileSync(new URL('../../runtime/clinical-workspace-v1/manifest.json', import.meta.url), 'utf8'));
const digest = value => createHash('sha256').update(value).digest('hex');
const checked = restoreKtvVaultBaseline(restoreDurableVisitsBaseline(source));

describe('reviewed signed URR compatibility preserves native integrity proof', () => {
  it('restores the exact published image and the pinned non-workspace base', () => {
    expect(digest(checked)).toBe(manifest.integratedVaultSHA256);
    expect(digest(reduceClinicalWorkspaceVault(source))).toBe((manifest.nativeIntegrationBaseVaultSHA256 || manifest.baseVaultSHA256));
    expect(digest(reduceClinicalWorkspaceVault(deployed))).toBe((manifest.nativeIntegrationBaseVaultSHA256 || manifest.baseVaultSHA256));
  });
  it('leaves the exact native artifact without the optional URR delta unchanged', () => {
    expect(restoreKtvVaultBaseline(checked)).toBe(checked);
    expect(digest(reduceClinicalWorkspaceVault(checked))).toBe((manifest.nativeIntegrationBaseVaultSHA256 || manifest.baseVaultSHA256));
  });
});
