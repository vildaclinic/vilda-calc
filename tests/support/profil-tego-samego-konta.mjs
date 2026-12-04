import { beforeEach } from 'vitest';

// Symuluje wielokrotną lokalną rejestrację tego samego fikcyjnego konta.
// Każde urządzenie ma własny magazyn, userId i hasło. Między testami klucz jest inny.
let kluczKonta;
beforeEach(() => {
  kluczKonta = globalThis.crypto.getRandomValues(new Uint8Array(32));
});

export async function profilTegoSamegoKonta(win, haslo, opcje) {
  const poprzednie = win.VildaCrypto;
  win.VildaCrypto = { ...poprzednie, generateMasterKeyBytes: () => kluczKonta.slice() };
  try { return await win.VildaVault.createUser(haslo, opcje); }
  finally { win.VildaCrypto = poprzednie; }
}

// Independent reader of records belonging to the fictional account shared by this test's devices.
export function czytnikRekordowTegoKonta(win) {
  return win.VildaPatientRecordCrypto.forAccount(kluczKonta.slice(),()=>{});
}
