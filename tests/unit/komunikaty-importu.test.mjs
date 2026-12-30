import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nazwa, etykieta, program } from '../support/nazwa-produktu.mjs';

// Sejf jest przypięty, więc dwa jego komunikaty z nazwą produktu ekran importu zastępuje własnymi zdaniami.
const zrodlo = fs.readFileSync('vilda_auth_ui.js', 'utf8');
const kod = zrodlo.slice(zrodlo.indexOf('const IMPORT_ERROR_TEXT'), zrodlo.indexOf('function acceptBackupReview('));
const tekst = new Function(`${kod}; return importErrorText;`)();
const blad = (message, code) => Object.assign(new Error(message), code && { code });

describe('komunikaty błędów przy imporcie i odtwarzaniu', () => {
  it.each(['NOT_LEGACY_PAYLOAD', 'WRONG_KIND_PATIENT'])('%s: zdanie bez nazwy produktu', (code) => {
    const t = tekst(blad(`Tekst z sejfu ${etykieta}`, code));
    expect(t).toMatch(/^(Plik nie wygląda na zapis pacjenta z tej aplikacji\.|To kopia pojedynczego pacjenta, a nie całego konta\.)/);
    for (const n of [nazwa, etykieta, program, 'wagaiwzrost']) expect(t).not.toContain(n);
  });

  it('oba kody nadal pochodzą z sejfu', () => {
    const sejf = fs.readFileSync('vilda_vault.js', 'utf8');
    for (const code of ['NOT_LEGACY_PAYLOAD', 'WRONG_KIND_PATIENT']) expect(sejf).toContain(`"${code}"`);
  });

  it.each([['Nieprawidłowe hasło.', undefined], ['Kopia jest uszkodzona.', 'BACKUP_INTEGRITY'], ['Zły rodzaj.', 'WRONG_KIND'], ['Obcy kod.', 'toString']])('inny błąd zachowuje własną treść: %s', (message, code) => {
    expect(tekst(blad(message, code))).toBe(message);
  });

  it('bez błędu zwraca pusty tekst, więc działa zdanie domyślne', () => {
    expect(tekst(null)).toBe('');
    expect(tekst(undefined)).toBe('');
  });

  it('korzystają z niego oba ekrany', () => {
    expect(zrodlo.match(/importErrorText\(/g)).toHaveLength(3);
  });
});
