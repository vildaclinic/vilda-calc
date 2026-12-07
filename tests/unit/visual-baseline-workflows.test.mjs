import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const workflow = (name) => fs.readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8');

describe('porównanie i zatwierdzenie wzorców wizualnych', () => {
  it('wykonuje kod PR-a z odczytem i zapisuje obrazy jako artefakty dla konkretnej próby', () => {
    const source = workflow('wyglad');
    expect(source.match(/^permissions:\n  contents: read\n\n/gm)).toHaveLength(1);
    expect(source).not.toMatch(/^ +permissions:|write|github\.token|secrets\.|git push|gh workflow|pull_request_target|workflow_run/mi);
    const checkouts = source.match(/uses: actions\/checkout@[^\n]+\n        with:\n(?:          [^\n]+\n)+/g);
    expect(checkouts).toHaveLength(2);
    for (const checkout of checkouts) expect(checkout).toContain('persist-credentials: false');
    expect(checkouts[1]).toContain('github.event.pull_request.head.repo.full_name');
    expect(checkouts[1]).toContain('github.event.pull_request.head.sha');
    expect(source).toContain('npm run test:visual -- --update-snapshots=none');
    expect(source).toContain('zrzuty-wygladu-roznice');
    expect(source).toContain('wzorce-${{ github.run_id }}-${{ github.run_attempt }}-${{ github.event.pull_request.head.sha }}');
  });

  it('zapis udostępnia tylko ręczne uruchomienie z audyt i wykonuje wyłącznie zaufany skrypt', () => {
    const source = workflow('wzorce');
    expect(source).toMatch(/\non:\n  workflow_dispatch:/);
    expect(source).not.toMatch(/pull_request(?:_target)?:|workflow_run:|\npush:|actions: write/);
    expect(source).toContain("github.repository == 'vildaclinic/vilda-calc' && github.ref == 'refs/heads/audyt'");
    expect(source).toContain('\npermissions:\n  contents: read\n');
    const saveJob = source.split(/^  zapisz:\n/m)[1].split(/^  \S/m)[0];
    expect(saveJob).toContain('    permissions:\n      actions: read\n      contents: write\n      pull-requests: read\n');
    expect(source.match(/:\s*write\s*$/gm)).toHaveLength(1);
    expect(source).toContain('ref: ${{ github.sha }}\n          persist-credentials: false');
    expect(source.match(/^\s*run: .+$/gm).map((s) => s.trim())).toEqual(['run: python3 tools/visual-baselines.py']);
    expect(source.match(/^\s*(?:- )?uses: .+$/gm).map((s) => s.trim())).toEqual([
      expect.stringMatching(/^- uses: actions\/checkout@[0-9a-f]{40} # v\d+\.\d+\.\d+$/),
    ]);
  });

  it('sprawdza pochodzenie artefaktu, PR, aktualny SHA i zbiór zmienianych obrazów', () => {
    execFileSync('python3', ['-B', 'tests/scripts/visual-baselines-policy.py'], { cwd: root, stdio: 'pipe' });
  });
});
