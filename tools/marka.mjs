// Nazwa produktu na stronach HTML, w manifest.json i w napisach JS z jednego miejsca (zasady: docs/MARKA.md).
//   npm run marka -- --sprawdz   # nic nie zapisuje; kod 1, gdy nazwa na stronie nie zgadza się z tools/marka/marka.json
//   npm run marka                # wpisuje nazwę z marka.json; przy jakimkolwiek błędzie nie zapisuje niczego
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wpiszMarkeWszedzie } from '../tests/support/marka.mjs';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const czytaj = (p) => fs.readFileSync(path.join(korzen, p), 'utf8');
const dane = (p) => JSON.parse(czytaj(`tools/marka/${p}.json`));
const sprawdz = process.argv.includes('--sprawdz');
const koniec = (tekst) => { console.error(tekst); process.exit(1); };

const nazwy = [...fs.readdirSync(korzen).filter((p) => p.endsWith('.html') || (p.endsWith('.js') && !p.endsWith('.min.js') && !p.startsWith('service-worker'))).sort(), 'manifest.json'];
const { zmiany, bledy } = wpiszMarkeWszedzie({ pliki: new Map(nazwy.map((p) => [p, czytaj(p)])), marka: dane('marka'), miejsca: dane('miejsca'), wyjatki: dane('wyjatki') });
if (bledy.length) koniec(`Nazwa produktu: ${bledy.length} niezgodności${sprawdz ? '' : ', nic nie zapisano'}.\n  ${bledy.join('\n  ')}`);
if (sprawdz) {
  if (zmiany.size) koniec(`Nazwa produktu inna niż w tools/marka/marka.json: ${[...zmiany.keys()].join(', ')}. Uruchom: npm run marka`);
  console.log(`Nazwa produktu zgodna z tools/marka/marka.json (${nazwy.length} plików).`);
} else if (!zmiany.size) {
  console.log('Nazwa produktu jest już wpisana; nic nie zmieniono.');
} else {
  // Podbicie wersji wymaga aktualnej bazy: sprawdzamy przed pierwszym zapisem, żeby nie zostawić zmian ze starymi wersjami.
  try { execFileSync('git', ['merge-base', '--is-ancestor', 'origin/audyt', 'HEAD'], { cwd: korzen, stdio: 'ignore' }); } catch { koniec('Nic nie zapisano: najpierw git fetch origin audyt i scal origin/audyt.'); }
  for (const [p, tresc] of zmiany) fs.writeFileSync(path.join(korzen, p), tresc);
  console.log(`Wpisano nazwę w plikach: ${[...zmiany.keys()].join(', ')}.\nTeraz wykonaj kroki wersji z AGENTS.md § 6.`);
}
