import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Keep source hashes for the smoke diagnostic and the three scripts run by npm run test:pro.
export const NON_PRECACHE_DIAGNOSTICS = [
  'vilda_smoke_tests.js',
  'vilda_pro_access_regression_test.js',
  'vilda_pro_access_l2_regression_test.js',
  'vilda_pro_access_l3_regression_test.js',
];

// Production files that no page loads yet; a later stage connects them. Nothing asks for them offline, so the worker does
// not install them. The exemption ends by itself: once any page, script, stylesheet or the worker names the file,
// changedResources() requires its precache entry and its removal from this list.
export const NOT_LOADED_YET = [
  'vilda_otylosc_wpisy.js',
];

// A URL in the rollback document hash table is not an installation key.
// Read the same assembled array as the real worker; never dispatch its events.
export function precacheUrls(tree) {
  const source = fs.readFileSync(path.join(tree, 'service-worker-kalorii.js'), 'utf8');
  const self = { location: new URL('http://localhost/service-worker-kalorii.js'), addEventListener() {} };
  return runInNewContext(source + '\n;PRECACHE_URLS', { self, URL });
}

function referencesFor(urls, name) {
  return urls.filter(url => url.split('?')[0] === '/' + name);
}

function filesNaming(tree, name) {
  return fs.readdirSync(tree).filter(file => file !== name && /\.(?:html|js|css|webmanifest)$/u.test(file)
    && fs.readFileSync(path.join(tree, file), 'utf8').includes(name));
}

export function changedResources(tree, names, nonPrecacheDocuments = [], notLoadedYet = NOT_LOADED_YET) {
  const urls = precacheUrls(tree);
  return names.map(name => {
    const references = referencesFor(urls, name);
    // Historical URLs stay append-only. Hash the highest current numeric key.
    references.sort((left, right) => Number(new URL(left, 'http://fixture').searchParams.get('v') || 0)
      - Number(new URL(right, 'http://fixture').searchParams.get('v') || 0));
    const cachedUrl = references.at(-1);
    if (notLoadedYet.includes(name)) {
      const users = filesNaming(tree, name);
      if (users.length) throw new Error(`File listed as not loaded yet is already in use: ${name} (${users.join(', ')}) — add it to precache and remove it from NOT_LOADED_YET`);
    } else if (!cachedUrl && !nonPrecacheDocuments.includes(name)) throw new Error('Changed production asset is missing from precache: ' + name);
    return { url: cachedUrl || '/' + name, sha256: sha256(fs.readFileSync(path.join(tree, name))), precached: Boolean(cachedUrl) };
  });
}

// The old deployment must cover every changed file that actually existed then.
// A current addition may be absent only when the archived tree and Git's Added
// status independently agree. It still receives the full current cache/hash check.
export function upgradeResourceInventories({ baselineTree, currentTree, names, addedNames, nonPrecacheDocuments = [], notLoadedYet = NOT_LOADED_YET }) {
  if (new Set(names).size !== names.length) throw new Error('Changed asset inventory contains duplicate paths');
  const additions = new Set(addedNames);
  const previousNames = [], introducedNames = [];
  const previousUrls = precacheUrls(baselineTree);
  for (const name of names) {
    const existed = fs.existsSync(path.join(baselineTree, name));
    if (existed && additions.has(name)) throw new Error('Git Added status conflicts with archived production file: ' + name);
    if (existed) { previousNames.push(name); continue; }
    if (!additions.has(name)) throw new Error('Missing archived production asset is not a Git addition: ' + name);
    if (referencesFor(previousUrls, name).length) throw new Error('New production asset unexpectedly has an archived precache reference: ' + name);
    introducedNames.push(name);
  }
  const oldResources = changedResources(baselineTree, previousNames, nonPrecacheDocuments, notLoadedYet);
  const newResources = changedResources(currentTree, names, nonPrecacheDocuments, notLoadedYet);
  const introducedResources = introducedNames.map(name => ({
    name, existedInBaseline: false, gitAdded: true,
    current: newResources[names.indexOf(name)],
  }));
  return { oldResources, newResources, introducedResources };
}
