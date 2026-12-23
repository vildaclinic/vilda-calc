// Wiek kostny oznaczony w dniu wizyty z danych testowych. Sama liczba w `advanced.boneAgeYears` to dawny zapis bez daty badania,
// a taki nie wchodzi do prognozy wzrostu (P-WIEK-KOSTNY-ODCZYT).
export function badanieTejWizyty(rekord, lata) {
  const { age, ageMonths = 0, measuredAtISO = null } = rekord.user;
  const kontekst = { version: 1, current: { years: lata, atAgeMonths: age * 12 + ageMonths, dateISO: measuredAtISO, source: 'measured' }, last: null };
  Object.assign(rekord.advanced, { boneAgeYears: lata, boneAgeContext: kontekst });
  rekord.advanced.data = { ...rekord.advanced.data, boneAgeMonths: Math.round(lata * 12), boneAgeContext: structuredClone(kontekst) };
  return rekord;
}
