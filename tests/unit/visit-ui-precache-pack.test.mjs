import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildVisitUIPrecache, verifyVisitUIPrecache } from '../../tools/build-visit-ui-precache.mjs';

const built = verifyVisitUIPrecache();
const config = built.config, urls = config.files.map(file => file.url);
const bytes = Buffer.from(built.bytes);
const members = new Map(JSON.parse(bytes).files.map(({ path, source }) => ['/' + path, source]));
const source = readFileSync(new URL('../../service-worker-kalorii.js', import.meta.url), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
function worker({ scope = '/', response, memberResponse, failPut = () => false } = {}) {
  const base = new URL(scope, 'https://vilda.test'), requests = [], writes = [], entries = new Map();
  const key = input => { const url = new URL(typeof input === 'string' ? input : input.url, base); return url.pathname + url.search; };
  const cache = {
    async put(input, value) {
      const path = key(input); if (failPut(path)) throw new Error('cache write failed');
      const copy = value.clone(); await value.arrayBuffer(); entries.set(path, copy); writes.push(path);
    },
    async match(input) { return entries.get(key(input))?.clone(); },
  };
  const self = { location: new URL('service-worker-kalorii.js', base), crypto: webcrypto,
    registration: {}, clients: { claim: async () => {} }, skipWaiting() {}, addEventListener() {} };
  const fetch = async request => {
    requests.push(request);
    const url = new URL(request.url);
    const relative = '/' + url.pathname.slice(base.pathname.length) + url.search;
    if (relative.startsWith('/runtime/visit-ui-precache/precache-')) return response ? response(request) : new Response(bytes);
    if (memberResponse && members.has(relative)) return memberResponse(relative);
    throw new Error('unexpected individual resource fetch');
  };
  const execute = new Function('self', 'caches', 'fetch', source + '\nreturn { createVisitUIPrecacheState, createClinicalWorkspacePrecacheState, fetchAndStorePrecacheUrl, VISIT_UI_PRECACHE_PACK, readFromShellCache };');
  const api = execute(self, { open: async () => cache }, fetch);
  const installUI = async (state = api.createVisitUIPrecacheState()) => {
    for (const url of urls) await api.fetchAndStorePrecacheUrl(url, { required: true, visitUIPack: state });
  };
  return { api, cache, requests, writes, installUI };
}

function previousShell(entries = members) {
  return { async match(url) { if (entries.has(url)) return new Response(entries.get(url)); } };
}

describe('independent visit UI resources in one verified transport', () => {
  it('rebuilds against the worker inventory after a branch changes the version numbers', () => {
    const repository = mkdtempSync(join(tmpdir(), 'vilda-visit-precache-'));
    try {
      for (const { path } of built.manifest.files) {
        const name = path.split('?')[0];
        copyFileSync(new URL('../../' + name, import.meta.url), join(repository, name));
      }
      const contextUrl = urls.find(url => url.startsWith('/vilda_visit_context.js?v='));
      const stale = source.replace(JSON.stringify(contextUrl), '"/vilda_visit_context.js?v=999999"');
      expect(stale).not.toBe(source);
      writeFileSync(join(repository, 'service-worker-kalorii.js'), stale);
      expect(buildVisitUIPrecache(repository).config).toEqual(config);
    } finally {
      rmSync(repository, { recursive: true, force: true });
    }
  });

  it.each(['/', '/vilda-calc/'])('caches every original body and MIME under its own offline URL in %s', async scope => {
    const w = worker({ scope }); await w.installUI();
    expect(w.api.VISIT_UI_PRECACHE_PACK).toEqual(config);
    expect(urls).toHaveLength(83);
    expect(urls).toContain('/inline_kontakt_00.css?v=2');
    expect(urls).toContain('/kontakt.js?v=1');
    expect(urls).toContain('/inline_o_aplikacji_00.css?v=2');
    expect(urls).toContain('/o-aplikacji.js?v=1');
    expect(urls).toContain('/vilda_clear_recovery.js?v=2');
    expect(urls).toContain('/inter-font.css?v=1');
    expect(urls).toContain('/vilda_gh_wydanie.js?v=1');
    expect(urls).toContain('/vilda_gh_wydanie_karta.js?v=5');
    expect(urls).toContain('/vilda_gh_wskazniki.js?v=3');
    expect(urls).toContain('/vilda_spreadsheet_export.js?v=1');
    expect(urls).toContain('/vilda_patient_record_crypto.js?v=1');
    expect(urls).toContain('/vilda_patient_record_history.js?v=1');
    expect(urls).toContain('/vilda_przerwana_praca.js?v=1');
    expect(urls).toContain('/vilda_sync_epoch.js?v=7');
    expect(urls).toContain('/vilda_epoch_sync.js?v=10');
    // P-GH-DO-KARTY etap 4a (rata 2): blok punktów leczenia ładowany na żądanie z vilda_patient_treatment_ui.js.
    expect(urls).toContain('/vilda_gh_punkty_karta.js?v=30');
    expect(urls).toContain('/vilda_docpro_visit_guard.js?v=11');
    // P-GH-DO-KARTY 5b: odbiornik skoku z Karty do DocPro, wydzielony z gh_therapy_monitor.js.
    expect(urls).toContain('/vilda_skok_docpro.js?v=2');
    // P-OTYLOSC-LEKI-DANE: tabela leków, którą w DocPro czyta obesity_therapy.js.
    expect(urls).toContain('/vilda_otylosc_leki_dane.js?v=2');
    expect(urls).toContain('/vilda_otylosc_karta_ui.js?v=8');
    expect(urls).toContain('/vilda_otylosc_wpisy.js?v=1');
    // P-GH-KALKULATOR: kalkulator dawki GH z menu (skrypt, arkusz) i dane programów GH.
    expect(urls).toContain('/vilda_gh_kalkulator.js?v=1');
    expect(urls).toContain('/vilda_gh_kalkulator.css?v=2');
    expect(urls).toContain('/vilda_gh_programy_dane.js?v=4');
    expect(urls).toContain('/vilda_home_gabinet.css?v=30');
    expect(urls).toContain('/vilda_home_gabinet_start.css?v=21');
    expect(urls).toContain('/vilda_home_gabinet_quick.js?v=1');
    expect(urls).toContain('/vilda_home_gabinet_start.js?v=30');
    expect(urls).toContain('/vilda_home_encounter.js?v=50');
    expect(urls).toContain('/vilda_home_gabinet.js?v=68');
    expect(urls).toContain('/vilda_home_visit_scene.css?v=3');
    expect(urls).toContain('/vilda_home_visit_detail.css?v=2');
    expect(urls).toContain('/vilda_home_visit_projection.js?v=4');
    expect(urls).toContain('/vilda_home_visit_scene.js?v=3');
    expect(urls).toContain('/vilda_home_visit_detail.js?v=9');
    expect(urls).toContain('/vilda_home_visit_history.js?v=13');
    expect(urls).toContain('/vilda_home_visit_comparison_model.js?v=6');
    expect(urls).toContain('/vilda_home_comparison_clinical.js?v=6');
    expect(urls).toContain('/vilda_home_visit_comparison.js?v=8');
    expect(urls).toContain('/vilda_home_visit_comparison.css?v=7');
    expect(urls).toContain('/vilda_ui_intents.js?v=9');
    expect(urls).toContain('/vilda_home_perinatal.js?v=5');
    expect(urls).toContain('/vilda_home_growth.js?v=25');
    expect(urls).toContain('/vilda_sga_birth_results.css?v=1');
    expect(urls).toContain('/vilda_patient_sga_ui.css?v=1');
    expect(urls).toContain('/vilda_home_growth_views.js?v=9');
    expect(urls).toContain('/vilda_home_growth_views.css?v=18');
    expect(urls).toContain('/vilda_home_growth_charts.js?v=7');
    expect(urls).toContain('/vilda_home_diet.js?v=14');
    expect(urls).toContain('/vilda_home_diet_bmi.css?v=1');
    expect(urls).toContain('/vilda_home_diet.css?v=6');
    expect(urls).toContain('/vilda_home_dialog_history.js?v=3');
    expect(urls).toContain('/vilda_home_patient_data.js?v=4');
    expect(urls).toContain('/vilda_home_patient_note_host.js?v=3');
    expect(urls).toContain('/vilda_home_patient_note_host.css?v=1');
    expect(urls).toContain('/vilda_home_patient.js?v=17');
    expect(urls).toContain('/vilda_home_patient.css?v=2');
    expect(urls).toContain('/vilda_home_patient_native.js?v=39');
    expect(urls).toContain('/vilda_home_patient_native.css?v=16');
    expect(urls).toContain('/vilda_patient_treatment_ui.js?v=54');
    expect(urls).toContain('/vilda_patient_treatment_ui.css?v=28');
    expect(urls).toContain('/vilda_home_patient_native_note.js?v=4');
    expect(urls).toContain('/vilda_icd10_pl_data.js?v=1');
    expect(urls).toContain('/vilda_icd10_search.js?v=1');
    expect(urls).toContain('/vilda_icd10_favorites.js?v=1');
    expect(urls).toContain('/vilda_icd10_picker.js?v=3');
    expect(urls).toContain('/vilda_icd10_picker.css?v=5');
    expect(urls).toContain('/vilda_home_reminders.js?v=5');
    expect(urls).toContain('/vilda_home_reminders.css?v=5');
    expect(urls).toContain('/vilda_home_reminders_runtime.js?v=6');
    expect(urls).toContain('/vilda_home_tools.css?v=7');
    expect(urls).toContain('/vilda_home_tools.js?v=14');
    expect(urls).toContain('/vilda_home_tools_vitals.js?v=3');
    expect(urls).toContain('/vilda_home_tools_anthropometry.js?v=3');
    expect(urls).toContain('/vilda_home_tools_nutrition.js?v=2');
    expect(urls).toContain('/vilda_home_tools_intake.js?v=11');
    expect(urls).toContain('/vilda_home_workspace.js?v=19');
    expect(urls).toContain('/vilda_home_workspace.css?v=13');
    expect(w.requests).toHaveLength(1);
    expect(w.requests[0].url).toBe('https://vilda.test' + scope + config.url.slice(1));
    expect(w.requests[0].cache).toBe('reload'); expect(w.requests[0].redirect).toBe('error');
    expect(w.writes).toEqual(urls);
    for (const url of urls) {
      const response = await w.api.readFromShellCache(new Request('https://vilda.test' + scope + url.slice(1)));
      const original = readFileSync(new URL('../../' + url.slice(1).split('?')[0], import.meta.url));
      const cachedBytes = Buffer.from(await response.arrayBuffer());
      expect(cachedBytes.equals(original), url).toBe(true);
      expect(response.headers.get('content-type')).toBe(url.includes('.css?') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(Number(response.headers.get('content-length'))).toBe(original.byteLength);
    }
    expect(await w.cache.match(config.url)).toBeUndefined();
  });

  it('rechecks the archive for a new install and never uses an unchecked stale asset', async () => {
    const w = worker();
    for (const url of urls) await w.cache.put(url, new Response('old'));
    await w.installUI(); await w.installUI();
    expect(w.requests).toHaveLength(2);
    for (const url of urls) expect(await (await w.cache.match(url)).text()).not.toBe('old');
  });

  it('reuses all exact previous bodies and emits canonical MIME without a network request', async () => {
    const w = worker({ scope: '/vilda-calc/' });
    const invalid = new Map([[urls[0], 'invalid cached bytes']]);
    await w.installUI(w.api.createVisitUIPrecacheState(config, [previousShell(invalid), previousShell()]));
    expect(w.requests).toEqual([]);
    expect(w.writes).toEqual(urls);
    for (const url of urls) {
      const cached = await w.cache.match(url);
      expect(await cached.text()).toBe(members.get(url));
      expect(cached.headers.get('content-type')).toBe(url.includes('.css?') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
    }
  });

  it.each([1, 3])('fetches exactly %d missing members at their scoped, versioned URL', async count => {
    const w = worker({ scope: '/vilda-calc/', memberResponse: url => new Response(members.get(url)) });
    const entries = new Map(members), missing = urls.slice(-count);
    for (const url of missing) {
      entries.delete(url);
      entries.set(url.replace(/\?v=\d+$/, '?v=0'), members.get(url));
    }
    await w.installUI(w.api.createVisitUIPrecacheState(config, [previousShell(entries)]));
    expect(w.requests.map(request => request.url)).toEqual(missing.map(url => 'https://vilda.test/vilda-calc' + url));
    for (const request of w.requests) {
      expect(request.cache).toBe('reload');
      expect(request.redirect).toBe('error');
    }
    expect(w.writes).toEqual(urls);
  });

  it('loads the checked archive directly when more than three entries need recovery', async () => {
    const w = worker();
    const entries = new Map(members);
    for (const url of urls.slice(0, 4)) entries.delete(url);
    await w.installUI(w.api.createVisitUIPrecacheState(config, [previousShell(entries)]));
    expect(w.requests.map(request => new URL(request.url).pathname)).toEqual([config.url]);
    expect(w.writes).toEqual(urls);
  });

  it.each([false, true])('rejects a wrong member and verifies the whole fallback before writing, bad archive %s', async corruptArchive => {
    const missing = urls.slice(-2), entries = new Map(members);
    for (const url of missing) entries.delete(url);
    const w = worker({
      memberResponse: url => new Response(url === missing[0] ? members.get(url) : 'wrong individual bytes'),
      response: () => {
        expect(w.writes).toEqual([]);
        return new Response(corruptArchive ? 'wrong archive bytes' : bytes);
      },
    });
    const install = w.installUI(w.api.createVisitUIPrecacheState(config, [previousShell(entries)]));
    if (corruptArchive) await expect(install).rejects.toThrow('Verified precache pack digest mismatch');
    else await install;
    expect(w.requests.map(request => request.url)).toEqual([...missing, config.url].map(url => 'https://vilda.test' + url));
    expect(w.writes).toEqual(corruptArchive ? [] : urls);
  });

  it.each(['network', '503', 'truncated', 'wrong digest', 'redirected'])('rejects %s before any member is cached', async failure => {
    const w = worker({ response: () => {
      if (failure === 'network') throw new Error('network unavailable');
      if (failure === '503') return new Response(bytes, { status: 503 });
      if (failure === 'truncated') return new Response(bytes.subarray(0, -1));
      if (failure === 'wrong digest') return new Response(Buffer.concat([bytes, Buffer.from(' ')]));
      const response = new Response(bytes); Object.defineProperty(response, 'redirected', { value: true }); return response;
    } });
    const state = w.api.createVisitUIPrecacheState();
    for (const url of urls) await expect(w.api.fetchAndStorePrecacheUrl(url, { required: true, visitUIPack: state })).rejects.toThrow();
    expect(w.requests).toHaveLength(1); expect(w.writes).toEqual([]);
  });

  it.each([
    ['missing member', value => value.files.pop()],
    ['duplicate member', value => { value.files[2] = value.files[0]; }],
    ['extra member', value => value.files.push(value.files[0])],
    ['wrong body', value => { value.files[2].source += '/* changed */'; }],
    ['wrong home UI body', value => { value.files[3].source += '/* changed */'; }],
    ['wrong member digest', value => { value.files[0].sha256 = '0'.repeat(64); }],
    ['wrong URL', value => { value.files[1].path = 'style.css?v=1'; }],
    ['member MIME override', value => { value.files[2].mime = 'text/javascript'; }],
    ['home UI MIME override', value => { value.files[4].mime = 'text/javascript'; }],
    ['schema change', value => { value.schemaVersion = 2; }],
  ])('rejects %s even with the matching archive hash', async (_name, mutate) => {
    const value = JSON.parse(bytes); mutate(value);
    const corrupt = Buffer.from(JSON.stringify(value)), digest = hash(corrupt);
    const w = worker({ response: () => new Response(corrupt) });
    const state = w.api.createVisitUIPrecacheState({ ...config, sha256: digest,
      url: '/runtime/visit-ui-precache/precache-' + digest.slice(0, 12) + '.json' });
    await expect(w.installUI(state)).rejects.toThrow(); expect(w.writes).toEqual([]);
  });

  it('keeps both fixed resource allowlists separate', () => {
    const w = worker();
    expect(() => w.api.createClinicalWorkspacePrecacheState(config)).toThrow();
    const changed = structuredClone(config); changed.files[0].url = '/style.css?v=1';
    expect(() => w.api.createVisitUIPrecacheState(changed)).toThrow();
    const mime = structuredClone(config); mime.files[2].mime = 'text/javascript';
    expect(() => w.api.createVisitUIPrecacheState(mime)).toThrow();
    expect(() => w.api.createVisitUIPrecacheState({ ...config, url: 'https://other.test/archive.json' })).toThrow();
  });

  it('fails on a required cache write and fetches afresh on the next install', async () => {
    let failing = true;
    const w = worker({ failPut: url => failing && url === urls[0] });
    await expect(w.installUI()).rejects.toThrow('cache write failed'); expect(w.writes).toEqual([]);
    failing = false; await w.installUI(); expect(w.requests).toHaveLength(2); expect(w.writes).toEqual(urls);
  });
});
