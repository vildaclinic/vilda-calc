// Minimalne strony testowe ładują moduły rekordu w tej samej kolejności
// co aplikacja. Listę sprawdza test kolejności skryptów w piny-wersji.
export const VAULT_RECORD_MODULES = Object.freeze([
  'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js', 'vilda_vault.js',
]);
