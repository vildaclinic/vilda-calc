import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { restorePatientProfileBaseline } from '../../tools/patient-profile-vault-delta.mjs';
import { applyRapidVisitDelta, restoreRapidVisitBaseline } from '../../tools/rapid-visit-vault-delta.mjs';
import { deriveClinicalWorkspacePublicBase, verifyClinicalWorkspaceCurrentBase } from '../../tools/check_clinical_workspace_boundary.mjs';

const root = new URL('../../', import.meta.url);
const source = readFileSync(new URL('vilda_vault.js', root), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('runtime/clinical-workspace-v1/manifest.json', root), 'utf8'));
const digest = value => createHash('sha256').update(value).digest('hex');
let temporary;
afterEach(() => { if (temporary) rmSync(temporary, { recursive: true, force: true }); temporary = null; });
function withManifest(change) {
  temporary = mkdtempSync(join(tmpdir(), 'vilda-current-base-'));
  for (const name of [
    'patient-treatment-v1', 'durable-visits-v1', 'visit-trash-v1', 'rapid-visit-v1',
    'patient-profile-v1', 'visit-document-v1', 'profile-trash-v1', 'document-outcomes-v1',
    'treatment-documentation-v1', 'staged-documentation-v1', 'diagnosis-mutation-v1', 'treatment-sync-hydration-v1',
  ]) {
    cpSync(new URL('runtime/' + name, root), join(temporary, 'runtime', name), { recursive: true });
  }
  const directory = join(temporary, 'runtime', 'clinical-workspace-v1'); mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({ ...manifest, ...change }));
  return temporary;
}
describe('current public Vault base for the next private workspace build', () => {
  it('replays rapid intake on the exact published whole-visit trash image', () => {
    const prior = restoreRapidVisitBaseline(source);
    expect(digest(prior)).toBe('512369e1adffccd25c522ca88796fcc255a0c0d9114d780ad5b6679644103820');
    expect(applyRapidVisitDelta(prior)).toBe(restorePatientProfileBaseline(source));
    expect(() => restoreRapidVisitBaseline(source.replace('function RapidVisitDatabase(', 'function ChangedRapidVisitDatabase('))).toThrow();
  });
  it('keeps all public deltas while removing only the exact native fragment and its hooks', () => {
    const result = verifyClinicalWorkspaceCurrentBase(source);
    expect(digest(result.baseSource)).toBe(manifest.baseVaultSHA256);
    expect(result.publicVaultSHA256).toBe(digest(source));
    expect(result.nativeIntegrationBaseVaultSHA256).toBe('732b860ff28846d8237a28a6f8d628c0224c4a7cacea8f3708c095d169b1aa07');
    expect(result.baseSource).toContain('return PatientCheckpointRemoveUser(uid, AccountRemovalResume);');
    expect(source).toContain('return $s.removeUser(uid, AccountRemovalResume);');
    expect(result.baseSource).toContain('/* BEGIN VILDA PATIENT TREATMENT V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA DURABLE VISITS V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA WHOLE VISIT TRASH V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA RAPID VISIT COMMIT V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA PATIENT PROFILE V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA VISIT DOCUMENT V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA PROFILE TRASH V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA DOCUMENT OUTCOMES V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA TREATMENT DOCUMENTATION V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA STAGED DOCUMENTATION V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA DIAGNOSIS MUTATION V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA TREATMENT SYNC HYDRATION V1 */');
    expect(result.baseSource).toContain('/* BEGIN VILDA RECENT VISIT DATE INDEX V1 */');
    expect(result.baseSource).not.toContain('/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */');
  });
  it('rejects a stale current base even when the historical native proof still matches', () => {
    expect(() => verifyClinicalWorkspaceCurrentBase(source, withManifest({ baseVaultSHA256: manifest.nativeIntegrationBaseVaultSHA256 }))).toThrow(/current public base metadata/);
  });
  it('requires the current removal hook even with an authentic historical hook', () => {
    expect(() => deriveClinicalWorkspacePublicBase(source, withManifest({ currentRemovalHook: manifest.nativeHooks[0] })))
      .toThrow(/current account removal hook differs/);
  });
  it('rejects an obsolete position when reconstructing the deployed native fragment', () => {
    expect(() => deriveClinicalWorkspacePublicBase(source, withManifest({ currentNativeFragmentBefore: 'const $s={__vildaVault:' })))
      .toThrow(/current fragment anchor differs/);
  });
  it('rejects a stale public artifact hash', () => {
    expect(() => verifyClinicalWorkspaceCurrentBase(source, withManifest({ publicVaultSHA256: '0'.repeat(64) }))).toThrow(/current public base metadata/);
  });
  it('rejects an unapproved public edit and a protected-fragment edit before deriving a new base', () => {
    expect(() => deriveClinicalWorkspacePublicBase(source + '\n')).toThrow();
    expect(() => deriveClinicalWorkspacePublicBase(source.replace('/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */', '/* CHANGED VILDA CLINICAL WORKSPACE NATIVE V1 */'))).toThrow();
  });
});
