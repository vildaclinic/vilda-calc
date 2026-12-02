import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { extname, posix } from 'node:path';
// P-NOTATKI rata 3 (G30): dane testowe nie mogą brzmieć jak prawdziwy pacjent.
import { znajdzNaruszenia as naruszeniaNazwisk } from './regula-nazwisk-testowych.mjs';
import { readPinnedReferenceArchive } from './pinned-reference-archive.mjs';

const repositoryFiles = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  },
)
  .split('\0')
  // Git emits repository-relative POSIX paths. Preserve literal backslashes
  // in Unix filenames: normalizing them could alias the exact source pin.
  .filter(Boolean);

const forbiddenPathRules = [
  {
    label: 'eksport danych .wiw',
    matches: (file) => /\.wiw$/i.test(file),
  },
  {
    label: 'plik środowiskowy lub dane lokalne Workera',
    matches: (file) => {
      const name = posix.basename(file).toLowerCase();
      return (
        ((name === '.env' || name.startsWith('.env.')) && name !== '.env.example') ||
        ((name === '.dev.vars' || name.startsWith('.dev.vars.')) &&
          name !== '.dev.vars.example') ||
        (name === '.npmrc' && name !== '.npmrc.example') ||
        file.split('/').includes('.wrangler') ||
        file.split('/').includes('.cache')
      );
    },
  },
  {
    label: 'lokalna baza danych',
    matches: (file) => /\.(?:sqlite3?|db|sql|dump)$/i.test(file),
  },
  {
    label: 'klucz lub certyfikat prywatny',
    matches: (file) => /\.(?:pem|key|p12|pfx|jks|keystore)$/i.test(file),
  },
  {
    label: 'lokalna kopia lub archiwum',
    matches: (file) =>
      /\.(?:bak|backup|old|tmp|swp|zip|7z|rar|tar|tar\.gz|tgz|gz)$/i.test(file) ||
      /~$/.test(file),
  },
  {
    label: 'katalog zależności lub eksportów',
    matches: (file) =>
      file.split('/').some((part) =>
        ['node_modules', 'backup', 'backups', 'exports', 'patient-data', 'dane-pacjentow'].includes(
          part.toLowerCase(),
        ),
      ),
  },
  {
    label: 'metadane systemowe',
    matches: (file) => {
      const parts = file.split('/');
      const name = parts.at(-1) || '';
      return (
        name === '.DS_Store' ||
        name === 'Thumbs.db' ||
        name === 'Desktop.ini' ||
        name === '.AppleDouble' ||
        name.startsWith('._') ||
        name.startsWith('~$') ||
        parts.includes('__MACOSX')
      );
    },
  },
  {
    label: 'backup lub eksport danych w pliku użytkowym',
    matches: (file) =>
      /(?:backup|kopia|export|pacjent|patient)/i.test(posix.basename(file)) &&
      /\.(?:json|csv|xlsx?|wiw|zip|db)$/i.test(file),
  },
];

const textExtensions = new Set([
  '.cjs',
  '.conf',
  '.css',
  '.html',
  '.ini',
  '.js',
  '.json',
  '.md',
  '.mjs',
  '.sh',
  '.toml',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
]);

const secretRules = [
  ['nagłówek klucza prywatnego', /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/],
  ['token GitHub', /(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,})/],
  ['klucz AWS', /AKIA[0-9A-Z]{16}/],
  ['token Slack', /xox[baprs]-[A-Za-z0-9-]{10,}/],
  ['sekretny klucz Stripe', /sk_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['klucz OpenAI', /(?<![A-Za-z0-9_-])sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}/],
  ['klucz Google API', /AIza[0-9A-Za-z_-]{30,}/],
  ['token SendGrid', /SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ['token npm', /\/\/[\w.-]+\/?:_authToken\s*=\s*(?!\$\{)[A-Za-z0-9_-]{16,}/],
];

const violations = [];

// Skrót SHA-256 (64 znaki szesnastkowe, np. w tests/fixtures/wersje-zasobow.json) to wynik funkcji
// skrótu, nie identyfikator osoby. Jego 11-cyfrowy fragment może przypadkiem mieć poprawną sumę
// kontrolną PESEL (P-LAB-TREND-CONVERT, 2026-10-14: tak trafił skrót vilda_session_bridge.js
// w wersji 64). Całe skróty wycinamy przed szukaniem kandydatów; każdy inny ciąg 11 cyfr,
// także w nazwie pliku, w tekście czy w krótszym ciągu szesnastkowym, jest sprawdzany jak dotąd.
const SKROT_SHA256 = /(?<![0-9A-Za-z])[0-9a-f]{64}(?![0-9A-Za-z])/g;

function hasValidPesel(content) {
  const weights = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
  const candidates = content.replace(SKROT_SHA256, ' ').match(/(?<!\d)\d{11}(?!\d)/g) || [];

  return candidates.some((candidate) => {
    const sum = weights.reduce(
      (total, weight, index) => total + weight * Number(candidate[index]),
      0,
    );
    return (10 - (sum % 10)) % 10 === Number(candidate[10]);
  });
}

for (const file of repositoryFiles) {
  let referenceText;
  try { referenceText = readPinnedReferenceArchive(file); }
  catch (error) { violations.push(`${file}: ${error.message}`); continue; }
  for (const rule of forbiddenPathRules) {
    if (referenceText !== null && rule.label === 'lokalna kopia lub archiwum') continue;
    if (rule.matches(file)) {
      violations.push(`${file}: ${rule.label}`);
      break;
    }
  }

  if (referenceText === null && !textExtensions.has(extname(file).toLowerCase())) continue;

  let size;
  try {
    size = statSync(file).size;
  } catch {
    violations.push(`${file}: nie można odczytać śledzonego pliku`);
    continue;
  }

  // Duży plik tekstowy nie może po cichu ominąć skanu treści.
  // The one pinned primary source has already passed BOTH exact byte/hash
  // checks and bounded decompression. Its entire 12.7 MB XML is scanned below.
  if (referenceText === null && size > 8 * 1024 * 1024) {
    violations.push(`${file}: plik tekstowy przekracza limit skanu 8 MiB`);
    continue;
  }

  const content = referenceText === null ? readFileSync(file, 'utf8') : referenceText;
  // Upstream SheetJS contains numerical constants that match the PESEL checksum.
  // Limit the exception to the exact, byte-for-byte official release.
  const officialSheetJs = file === 'xlsx.full.min.js'
    && createHash('sha256').update(readFileSync(file)).digest('hex') ===
      'cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41';
  if (file === 'xlsx.full.min.js' && !officialSheetJs) violations.push(`${file}: niezgodny SHA-256 wydania SheetJS`);
  if (!officialSheetJs && hasValidPesel(content)) violations.push(`${file}: wykryto numer o poprawnej sumie PESEL`);
  for (const [label, pattern] of secretRules) {
    if (pattern.test(content)) violations.push(`${file}: wykryto ${label}`);
  }
  violations.push(...naruszeniaNazwisk(file, content));
}

if (violations.length) {
  console.error('Kontrola polityki repozytorium nie powiodła się:');
  for (const violation of violations) console.error(`- ${violation}`);
  console.error('\nNie commituj danych pacjentów ani sekretów. Zobacz docs/DATA_PROTECTION.md.');
  process.exit(1);
}

console.log(`Polityka repozytorium: sprawdzono ${repositoryFiles.length} plików.`);
