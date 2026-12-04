// Reproduce one bounded extension of the existing immutable runtime family.
// All 51 base modules remain byte-for-byte historical resources; only the
// readable source codec differs in the new family. This is not a bundler.
// The codec now also lives in the module source repository (vilda-source), whose
// builder produces the active family. This tool remains the proof that the
// historical family 67818dc1656f is exactly the base family plus this codec.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE_TREE = 'e410c87255418a499356b314d4e2da79abbba5677fadbe5649e352eac0c5a34e';
const BASE_PREFIX = 'runtime/clinical-workspace-v1/' + BASE_TREE.slice(0, 12) + '/';
const VISIT_CODEC = 'runtime/durable-visits-v1/workspace-source-codec.mjs';
const FAMILY_TREE = '67818dc1656fcd24871e8621feb2131008e2746f70e920dfd628819b869a299c';
const CODEC = 'client/patient-clinical-workspace-source/codec.mjs';
const MANIFEST = 'runtime/clinical-workspace-v1/manifest.json';
const digest = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
function fail(message) { throw new Error('Visit workspace family: ' + message); }

function reproduceVisitWorkspaceFamily(repository, manifest, {baseTree = BASE_TREE, codecPath = VISIT_CODEC, nativeAdapterPath, nativeCapturePath} = {}) {
  const basePrefix = 'runtime/clinical-workspace-v1/' + baseTree.slice(0, 12) + '/';
  const base = manifest.files.concat(manifest.historicalFiles || [])
    .filter(entry => entry.path.startsWith(basePrefix))
    .map(entry => ({ name: entry.path.slice(basePrefix.length), sha256: entry.sha256,
      source: readFileSync(resolve(repository, entry.path), 'utf8') }))
    .sort((left, right) => left.name.localeCompare(right.name));
  if (base.length !== 51 || new Set(base.map(entry => entry.name)).size !== 51
    || base.some(entry => digest(entry.source) !== entry.sha256)
    || digest(JSON.stringify(base.map(({ name, sha256 }) => ({ name, sha256 })))) !== baseTree)
    fail('the original runtime family changed');
  const updates = new Map([[CODEC, codecPath]]);
  if (nativeAdapterPath) updates.set('client/patient-clinical-workspace-native/adapter.mjs', nativeAdapterPath);
  if (nativeCapturePath) updates.set('client/patient-clinical-workspace-native/capture.mjs', nativeCapturePath);
  const current = base.map(entry => {
    if (!updates.has(entry.name)) return entry;
    const source = readFileSync(resolve(repository, updates.get(entry.name)), 'utf8');
    return { name: entry.name, source, sha256: digest(source) };
  });
  const moduleTreeSHA256 = digest(JSON.stringify(current.map(({ name, sha256 }) => ({ name, sha256 }))));
  if (moduleTreeSHA256 === baseTree) fail('missing codec extension');
  const prefix = 'runtime/clinical-workspace-v1/' + moduleTreeSHA256.slice(0, 12) + '/';
  return { base, current, basePrefix, moduleTreeSHA256, prefix,
    sources: new Map(current.map(entry => [prefix + entry.name, entry.source])) };
}

// The historical family is retained: every reproduced module is listed with its
// digest among the historical files and its bytes on disk are unchanged.
export function verifyHistoricalVisitWorkspaceFamily(repository = ROOT) {
  const manifest = JSON.parse(readFileSync(resolve(repository, MANIFEST), 'utf8'));
  const built = reproduceVisitWorkspaceFamily(repository, manifest);
  if (built.moduleTreeSHA256 !== FAMILY_TREE) fail('the historical family differs');
  if (manifest.moduleTreeSHA256 === FAMILY_TREE || manifest.moduleTreeSHA256 === BASE_TREE) fail('the historical family is still active');
  const historical = new Map((manifest.historicalFiles || []).map(entry => [entry.path, entry.sha256]));
  for (const [path, source] of built.sources) {
    if (historical.get(path) !== digest(source)) fail('historical module is not retained: ' + path);
    if (readFileSync(resolve(repository, path), 'utf8') !== source) fail('historical module differs: ' + path);
  }
  const vault = readFileSync(resolve(repository, 'vilda_vault.js'), 'utf8');
  if (vault.includes(BASE_PREFIX) || vault.includes(built.prefix)) fail('vault still selects a historical family');
  return { moduleTreeSHA256: built.moduleTreeSHA256, prefix: built.prefix, sources: built.sources };
}

export function visitWorkspaceFamily(repository = ROOT, options = {}) {
  const manifest = JSON.parse(readFileSync(resolve(repository, MANIFEST), 'utf8'));
  const { base, current, basePrefix, moduleTreeSHA256, prefix, sources } = reproduceVisitWorkspaceFamily(repository, manifest, options);
  if (![options.baseTree || BASE_TREE, moduleTreeSHA256].includes(manifest.moduleTreeSHA256)) fail('unexpected active family');
  const files = current.map(entry => ({ path: prefix + entry.name, sha256: entry.sha256 }));
  const historicalFiles = (manifest.historicalFiles || []).slice();
  for (const entry of base) {
    const path = basePrefix + entry.name;
    if (!historicalFiles.some(previous => previous.path === path)) historicalFiles.push({ path, sha256: entry.sha256 });
  }
  const packFiles = files.concat(historicalFiles).map(entry => ({ ...entry,
    source: sources.get(entry.path) ?? readFileSync(resolve(repository, entry.path), 'utf8') }));
  if (packFiles.some(entry => digest(entry.source) !== entry.sha256)) fail('historical member changed');
  const packBytes = JSON.stringify({ schemaVersion: 1, files: packFiles }) + '\n';
  const packSHA = digest(packBytes);
  const precachePack = { path: prefix + 'precache-' + packSHA.slice(0, 12) + '.json',
    sha256: packSHA, byteLength: Buffer.byteLength(packBytes) };
  // Native source/integration hashes continue to describe the exact original
  // boundary. Its new runtime-prefix hook is covered by the visits delta.
  const next = { ...manifest, moduleTreeSHA256, files, historicalFiles, precachePack };
  const config = { url: '/' + precachePack.path, sha256: packSHA,
    files: files.concat(historicalFiles).map(entry => ({ url: '/' + entry.path, sha256: entry.sha256 })) };
  let worker = readFileSync(resolve(repository, 'service-worker-kalorii.js'), 'utf8');
  const marker = '  // END CLINICAL WORKSPACE PRECACHE V1';
  if (worker.split(marker).length !== 2) fail('precache boundary changed');
  const missing = files.filter(entry => !worker.includes("'/" + entry.path + "'"));
  worker = worker.replace(marker, missing.map(entry => "  '/" + entry.path + "',\n").join('') + marker);
  const pattern = /const CLINICAL_WORKSPACE_PRECACHE_PACK = Object\.freeze\(\{[\s\S]*?\}\);/;
  if (!pattern.test(worker)) fail('precache configuration changed');
  worker = worker.replace(pattern, 'const CLINICAL_WORKSPACE_PRECACHE_PACK = Object.freeze(' + JSON.stringify(config, null, 2) + ');');
  return { moduleTreeSHA256, basePrefix, prefix, sources, manifest: next, manifestBytes: json(next),
    packBytes, precachePack, worker };
}

export function verifyVisitWorkspaceFamily(repository = ROOT, { checkVault = true, ...options } = {}) {
  const built = visitWorkspaceFamily(repository, options);
  for (const [path, source] of built.sources)
    if (readFileSync(resolve(repository, path), 'utf8') !== source) fail('generated module differs: ' + path);
  if (readFileSync(resolve(repository, MANIFEST), 'utf8') !== built.manifestBytes
    || readFileSync(resolve(repository, built.precachePack.path), 'utf8') !== built.packBytes
    || readFileSync(resolve(repository, 'service-worker-kalorii.js'), 'utf8') !== built.worker)
    fail('generated manifest or precache differs');
  if (checkVault) {
    const source = readFileSync(resolve(repository, 'vilda_vault.js'), 'utf8');
    if (source.includes(built.basePrefix) || source.split(built.prefix).length !== 2) fail('vault does not select the current family');
  }
  return built;
}

export function writeVisitWorkspaceFamily(repository = ROOT, options = {}) {
  const built = visitWorkspaceFamily(repository, options);
  for (const [path, source] of built.sources) {
    const absolute = resolve(repository, path);
    if (existsSync(absolute) && readFileSync(absolute, 'utf8') !== source) fail('immutable destination already exists: ' + path);
    mkdirSync(dirname(absolute), { recursive: true }); writeFileSync(absolute, source);
  }
  const archive = resolve(repository, built.precachePack.path);
  if (existsSync(archive) && readFileSync(archive, 'utf8') !== built.packBytes) fail('immutable archive already exists');
  writeFileSync(archive, built.packBytes);
  writeFileSync(resolve(repository, MANIFEST), built.manifestBytes);
  writeFileSync(resolve(repository, 'service-worker-kalorii.js'), built.worker);
  return built;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.length && args[0] !== '--write') fail('usage: node tools/build-visits-workspace-family.mjs [--write]');
  // --write still refuses any active family other than the base or the reproduced one.
  const result = args.length ? writeVisitWorkspaceFamily() : verifyHistoricalVisitWorkspaceFamily();
  process.stdout.write('Visit workspace family: ' + result.moduleTreeSHA256 + ' (51 modules; historical bytes retained).\n');
}
