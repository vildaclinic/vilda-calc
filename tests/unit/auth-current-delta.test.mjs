import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  applyClinicalAuditAuth, buildCurrentAuthDelta, describeAuthChange, reverseClinicalAuditAuth,
} from '../../tools/clinical-audit-auth-delta.mjs';

// Warstwa „bieżąca” łańcucha dowodowego Karty (tests/fixtures/current-auth-delta.json) jest generowana:
// po każdej zmianie vilda_auth_ui.js — także po `npm run podbij-wersje`, które przepisuje numery ?v=
// wewnątrz pliku — odtwarza ją `node tools/clinical-audit-auth-delta.mjs --write`. Bez niej każda zmiana
// Karty w `audyt` zrywałaby przypięte skróty obrazów z okresu integracji nowej strony głównej.

const auth = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const current = JSON.parse(readFileSync(new URL('../fixtures/current-auth-delta.json', import.meta.url), 'utf8'));
const syncHome = JSON.parse(readFileSync(new URL('../fixtures/sync-home-auth-delta.json', import.meta.url), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');

function zastosuj(base, changes) {
  const out = [];
  let cursor = 0;
  for (const { offset, before, after } of changes) {
    const old = Buffer.from(before);
    expect(offset).toBeGreaterThanOrEqual(cursor);
    expect(base.subarray(offset, offset + old.length).equals(old)).toBe(true);
    out.push(base.subarray(cursor, offset), Buffer.from(after));
    cursor = offset + old.length;
  }
  out.push(base.subarray(cursor));
  return Buffer.concat(out);
}

describe('warstwa bieżąca łańcucha dowodowego vilda_auth_ui.js', () => {
  it('zaczyna od punktu kontrolnego synchronizacji strony głównej i kończy na dokładnych bajtach pliku', () => {
    expect(current.baseSHA256).toBe(syncHome.integratedSHA256);
    expect(current.integratedSHA256).toBe(sha(auth));
    const przedAudytem = reverseClinicalAuditAuth(auth);
    expect(sha(przedAudytem)).not.toBe(sha(auth));
    expect(applyClinicalAuditAuth(przedAudytem)).toBe(auth);
    expect(applyClinicalAuditAuth(przedAudytem, auth)).toBe(auth);
  });

  it('plik zmieniony bez odtworzenia warstwy daje komunikat z poleceniem naprawy', () => {
    expect(() => reverseClinicalAuditAuth(auth + '\n/* zmiana */')).toThrow('node tools/clinical-audit-auth-delta.mjs --write');
  });

  it.each([
    ['zmiana wiersza', 'a\nb\nc\n', 'a\nB\nc\n'],
    ['usunięcie wiersza', 'a\nb\nc\n', 'a\nc\n'],
    ['wstawienie wiersza', 'a\nc\n', 'a\nb\nc\n'],
    ['koniec bez nowej linii', 'a\nb', 'a\nbc'],
    ['pusty początek', '', 'x\n'],
    ['pusty wynik', 'x\n', ''],
    ['polskie znaki', 'zażółć gęślą jaźń\nkoniec', 'zażółć gęsią jaźń\nkoniec'],
    ['znaki wielobajtowe obok zmiany', '„≈” 27,7\n', '„≈” 27,8 →\n'],
    ['wspólny pierwszy bajt znaku', 'aé\n', 'aè\n'],
    ['długi zminifikowany wiersz', 'x'.repeat(5000) + 'ą' + 'y'.repeat(5000), 'x'.repeat(5000) + 'ę' + 'y'.repeat(5000)],
    ['kilka zmian naraz', '1\n2\n3\n4\n5\n6\n', '0\n1\n3\n4\nX\n6\n7\n'],
  ])('opis zmiany odtwarza dokładne bajty: %s', (_nazwa, przed, po) => {
    const base = Buffer.from(przed), next = Buffer.from(po);
    const changes = describeAuthChange(base, next);
    expect(zastosuj(base, changes).equals(next)).toBe(true);
    for (const change of changes) {
      // Każdy koniec zmiany leży na granicy znaku: tekst w JSON wraca do tych samych bajtów.
      expect(Buffer.from(change.before).toString('utf8')).toBe(change.before);
      expect(change.before.includes('�') || change.after.includes('�')).toBe(false);
    }
    const layer = buildCurrentAuthDelta(base, next);
    expect(layer).toMatchObject({ baseSHA256: sha(base), integratedSHA256: sha(next) });
  });

  it('numer wersji przepisany wewnątrz pliku daje jedną wąską zmianę', () => {
    const base = Buffer.from(auth);
    const wzor = /vilda_icd10_picker\.js\?v=(\d+)/u.exec(auth);
    expect(wzor).not.toBeNull();
    const next = Buffer.from(auth.replace(wzor[0], 'vilda_icd10_picker.js?v=' + (Number(wzor[1]) + 1)));
    const layer = buildCurrentAuthDelta(base, next);
    expect(layer.changes).toHaveLength(1);
    expect(layer.changes[0].before.length).toBeLessThanOrEqual(3);
    expect(zastosuj(base, layer.changes).equals(next)).toBe(true);
  });
});
