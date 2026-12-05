import { beforeEach } from 'vitest';

// Symuluje wielokrotną lokalną rejestrację tego samego fikcyjnego konta.
// Każde urządzenie ma własny magazyn, userId i hasło. Między testami klucz jest inny.
let kluczKonta;
const oknaSejfow = new WeakMap();
beforeEach(() => {
  kluczKonta = globalThis.crypto.getRandomValues(new Uint8Array(32));
});

export async function profilTegoSamegoKonta(win, haslo, opcje) {
  const poprzednie = win.VildaCrypto;
  win.VildaCrypto = { ...poprzednie, generateMasterKeyBytes: () => kluczKonta.slice() };
  try {
    const user = await win.VildaVault.createUser(haslo, opcje);
    oknaSejfow.set(win.VildaVault,win);
    return user;
  }
  finally { win.VildaCrypto = poprzednie; }
}

// Independent reader of records belonging to the fictional account shared by this test's devices.
export function czytnikRekordowTegoKonta(win) {
  return win.VildaPatientRecordCrypto.forAccount(kluczKonta.slice(),()=>{});
}

// Independent encoder/reader for fixtures that keep only the vault reference.
export function kontekstRekordowSejfu(vault) {
  const win = oknaSejfow.get(vault);
  if (!win) throw new Error('Nieznane fikcyjne urządzenie.');
  return czytnikRekordowTegoKonta(win);
}
