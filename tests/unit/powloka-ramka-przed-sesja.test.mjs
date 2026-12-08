import { describe, expect, it } from 'vitest';
import { powloka } from '../support/powloka-harness.mjs';

// #1217: klucz sejfu żyje tylko w pamięci dokumentu. Ramka powłoki, która wystartowała przy zablokowanej powłoce,
// trzyma w pamięci zablokowany stan bez pacjenta. Po zalogowaniu powłoka odtwarza pracę karty w magazynie karty;
// ramka nie publikuje stanu karty (sesja główna, kopia wspólna, układ kart DocPro), dopóki sama nie dołączy do
// zalogowanej sesji (sejf ramki odblokowany i ustalony). Prawdziwy vilda_shell.js w atrapie przeglądarki,
// wyłącznie fikcyjne obiekty sejfu bez danych.
function przygotuj({ powloka: odblokowanaPowloka = true, ramka = { odblokowana: false, ustalona: false } } = {}) {
  const stan = { powloka: odblokowanaPowloka, ...ramka };
  const p = powloka(null, win => { win.VildaVault = { isUnlocked: () => stan.powloka }; });
  const frame = p.load('docpro'), okno = frame.contentWindow;
  frame.isConnected = true;
  okno.VildaVault = { isUnlocked: () => stan.odblokowana, isUnlockSettled: () => stan.odblokowana && stan.ustalona };
  return { p, okno, stan };
}

describe('ramka powłoki publikuje stan karty dopiero po dołączeniu do zalogowanej sesji', () => {
  it('zalogowana powłoka, ramka jeszcze zablokowana: brak prawa zapisu, a dotychczasowe prawo wygasa', () => {
    const { p, okno, stan } = przygotuj({ ramka: { odblokowana: true, ustalona: true } });
    const wczesniej = p.shell.captureSessionWriter(okno);
    expect(wczesniej).toBeTruthy();
    expect(p.shell.isSessionWriterCurrent(wczesniej, okno)).toBe(true);
    stan.odblokowana = false;
    expect(p.shell.captureSessionWriter(okno)).toBeNull();
    expect(p.shell.isSessionWriterCurrent(wczesniej, okno)).toBe(false);
  });

  it('sejf ramki odblokowany, ale jeszcze nieustalony: nadal brak prawa zapisu', () => {
    const { p, okno, stan } = przygotuj({ ramka: { odblokowana: true, ustalona: false } });
    expect(p.shell.captureSessionWriter(okno)).toBeNull();
    stan.ustalona = true;
    const bilet = p.shell.captureSessionWriter(okno);
    expect(bilet).toBeTruthy();
    expect(p.shell.isSessionWriterCurrent(bilet, okno)).toBe(true);
  });

  it('powłoka zablokowana: ramka zachowuje się jak dotąd, także zablokowana', () => {
    const { p, okno } = przygotuj({ powloka: false });
    expect(p.shell.captureSessionWriter(okno)).toBeTruthy();
  });

  it('ramka bez sejfu (strona bez modułu konta) zachowuje się jak dotąd', () => {
    const { p, okno } = przygotuj();
    delete okno.VildaVault;
    expect(p.shell.captureSessionWriter(okno)).toBeTruthy();
  });

  it('sprzątanie tożsamości przy zablokowanym koncie nie zależy od dołączenia ramki', () => {
    const { p, okno } = przygotuj();
    expect(p.shell.captureSessionWriter(okno)).toBeNull();
    expect(p.shell.canClearLockedSessionIdentity(okno)).toBe(true);
  });
});
