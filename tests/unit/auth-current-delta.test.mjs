import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { applyClinicalAuditAuth, reverseClinicalAuditAuth } from '../../tools/clinical-audit-auth-delta.mjs';

// Warstwa „bieżąca” łańcucha dowodowego Karty (tests/fixtures/current-auth-delta.json) jest generowana:
// po każdej zmianie vilda_auth_ui.js — także po `npm run podbij-wersje`, które przepisuje numery ?v=
// wewnątrz pliku — odtwarza ją `node tools/clinical-audit-auth-delta.mjs --write`. Bez niej każda zmiana
// Karty w `audyt` zrywałaby przypięte skróty obrazów z okresu integracji nowej strony głównej.

const auth = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const current = JSON.parse(readFileSync(new URL('../fixtures/current-auth-delta.json', import.meta.url), 'utf8'));
const syncHome = JSON.parse(readFileSync(new URL('../fixtures/sync-home-auth-delta.json', import.meta.url), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');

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
});
