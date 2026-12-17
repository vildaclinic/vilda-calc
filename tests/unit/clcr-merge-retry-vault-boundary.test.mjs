import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyClcrMergeRetryDelta, restoreClcrMergeRetryBaseline } from '../../tools/clcr-merge-retry-vault-delta.mjs';
import { applyFirstVisitDelta, restoreFirstVisitBaseline } from '../../tools/visit-first-owner-delta.mjs';
import { applyMeasurementHistoryDelta, restoreMeasurementHistoryBaseline } from '../../tools/measurement-history-vault-delta.mjs';
import { restoreProGrowthVaultBaseline } from '../../tools/pro-growth-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const fragment = read('tools/clcr-merge-retry-vault.fragment.txt');
// The projected clinical payload identifies the full, sealed revision. Only
// the digest provider in the ClCr retry path changes at the growth boundary.
const originalDigest = 'contentDigest:await CareMvpValueDigest(moved.payload)';
const projectedDigest = 'contentDigest:await GrowthDigest(moved.payload)';
const deployedFragment = fragment.replace(originalDigest, projectedDigest);
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));

describe('ClCr retry after a patient merge preserves the first-visit vault boundary', () => {
  it('replays the exact reviewed first-visit image with the readable retry fragment', () => {
    const base = restoreClcrMergeRetryBaseline(vault);
    expect(digest(base)).toBe('7d61814d2ef27f4e0dc42064d98a1e0407e13753fa82bb14facd450c6d2d3e64');
    expect(digest(vault)).toBe(manifest.publicVaultSHA256);
    expect(fragment.split(originalDigest)).toHaveLength(2);
    expect(restoreProGrowthVaultBaseline(vault).split(fragment)).toHaveLength(2);
    expect(vault.split(deployedFragment)).toHaveLength(2);
    expect(base).not.toContain('async function rememberClcrMerge(');
    expect(restoreClcrMergeRetryBaseline(base)).toBe(base);
    expect(applyClcrMergeRetryDelta(base)).toBe(vault);
  });

  it('retains the pinned bases and replays earlier layers through the new public image', () => {
    const first = restoreFirstVisitBaseline(vault);
    expect(digest(first)).toBe('e5b441fbaa2f55fb83c0550ef25a99859a9bfa9ada5abedc3d01b45bd67cb876');
    expect(applyFirstVisitDelta(first)).toBe(vault);
    const history = restoreMeasurementHistoryBaseline(vault);
    expect(digest(history)).toBe('9db5e4371c51402389e4cd5f555f07dbd2310664499764cfefcc84e6ba007c2a');
    expect(applyMeasurementHistoryDelta(history)).toBe(vault);
  });

  it('rejects changes to the input, retry fragment, ownership check or unrelated bytes', () => {
    const base = restoreClcrMergeRetryBaseline(vault);
    expect(() => applyClcrMergeRetryDelta(base + '\n')).toThrow();
    for (const altered of [
      vault.replace(deployedFragment, ''),
      vault.replace(deployedFragment, fragment),
      vault.replace('clcrMerge?.source||n.zrodloWizyty', 'n.zrodloWizyty'),
      vault.replace('FirstVisitFence(snapshots, rows, lists);', ''),
      vault + '\n',
    ]) {
      expect(altered).not.toBe(vault);
      expect(() => applyClcrMergeRetryDelta(restoreClcrMergeRetryBaseline(altered))).toThrow();
    }
  });
});
