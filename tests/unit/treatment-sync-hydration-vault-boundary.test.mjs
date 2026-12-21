import { applyNotebookVaultDelta, restoreNotebookVaultBaseline } from '../../tools/notebook-vault-delta.mjs';
import { restoreProGrowthVaultBaseline } from '../../tools/pro-growth-vault-delta.mjs';
import { applySyncImportSource, priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { applyBackupVisitFingerprintDelta, restoreBackupVisitFingerprintBaseline } from '../../tools/backup-visit-fingerprint-vault-delta.mjs';
import { applyGroupedRecentVisitSourcesDelta, restoreGroupedRecentVisitSourcesBaseline } from '../../tools/grouped-recent-visit-sources-vault-delta.mjs';
import { applyPendingPatientCardDelta, restorePendingPatientCardBaseline } from '../../tools/pending-patient-card-vault-delta.mjs';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { applyTreatmentSyncHydrationDelta, restoreTreatmentSyncHydrationBaseline } from '../../tools/treatment-sync-hydration-vault-delta.mjs';
import { applyDirectoryVisitHistoryDelta, applyVisitHeaderNameDelta, restoreVisitHeaderNameBaseline } from '../../tools/visit-header-name-delta.mjs';
import { applyRecentVisitDateIndexDelta, restoreRecentVisitDateIndexBaseline } from '../../tools/recent-visit-date-index-vault-delta.mjs';

import { applyPatientDirectoryChangeDelta, restorePatientDirectoryChangeBaseline } from '../../tools/patient-directory-change-vault-delta.mjs';

import { applyPersistentRecentVisitIndexDelta, restorePersistentRecentVisitIndexBaseline } from '../../tools/persistent-recent-visit-index-vault-delta.mjs';

import { applyBatchedRecentVisitReaderDelta, restoreBatchedRecentVisitReaderBaseline } from '../../tools/batched-recent-visit-reader-vault-delta.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const deployedVault = read('vilda_vault.js');
const backup = priorSyncImportSource('vilda_vault.js', deployedVault);
const grouped = restoreBackupVisitFingerprintBaseline(backup);
const card = restoreGroupedRecentVisitSourcesBaseline(grouped);
const published = restorePendingPatientCardBaseline(card);
const indexed = restoreBatchedRecentVisitReaderBaseline(published);
const deployed = restorePersistentRecentVisitIndexBaseline(indexed);
const current = restorePatientDirectoryChangeBaseline(deployed);
const integrated = restoreVisitHeaderNameBaseline(current);
const manifest = JSON.parse(read('runtime/treatment-sync-hydration-v1/manifest.json'));
const hash = value => createHash('sha256').update(value).digest('hex');
const native = value => value.slice(value.indexOf('/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */'),
  value.indexOf('/* END VILDA CLINICAL WORKSPACE NATIVE V1 */') + '/* END VILDA CLINICAL WORKSPACE NATIVE V1 */'.length);

describe('treatment sync hydration exact outer Vault layer', () => {
  it('replays the complete deployed image and the exact native fragment before the record-bound family', () => {
    expect(applySyncImportSource('vilda_vault.js', backup)).toBe(deployedVault);
    const previousFamily = priorSyncImportSource('vilda_vault.js', deployedVault, '380ea052ef7990f5899380c5ec525ee3453ac3fc0fa2a476595f01e19b341fb7');
    expect(native(previousFamily)).toBe(native(backup));
    const recordLayer = JSON.parse(read('tests/fixtures/record-binding-source-delta.json'))['vilda_vault.js'];
    const recordImage = transformSource(previousFamily, false, recordLayer);
    expect(hash(recordImage)).toBe(recordLayer.integratedSHA256);
    // P-BRAMA-MIESIAC: one exact replacement outside the native fragment over the record-bound image.
    const gateLayer = JSON.parse(read('tests/fixtures/brama-zrodlo-wizyty-source-delta.json'))['vilda_vault.js'];
    expect(gateLayer.changes).toHaveLength(1);
    const gateImage = transformSource(recordImage, false, gateLayer);
    expect(hash(gateImage)).toBe(gateLayer.integratedSHA256);
    expect(native(gateImage)).toBe(native(recordImage));

    const qrLayer = JSON.parse(read('tests/fixtures/qr-pairing-source-delta.json'))['vilda_vault.js'];
    expect(qrLayer.baseSHA256).toBe(gateLayer.integratedSHA256);
    const qrImage = priorSyncImportSource('vilda_vault.js', deployedVault, qrLayer.integratedSHA256);
    expect(transformSource(gateImage, false, qrLayer)).toBe(qrImage);
    expect(transformSource(qrImage, true, qrLayer)).toBe(gateImage);
    expect(native(qrImage)).toBe(native(gateImage));
    const release = JSON.parse(read('tests/fixtures/workspace-recovery-source-delta.json'))['vilda_vault.js'];
    const workspace = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
    expect(release.baseSHA256).toBe(qrLayer.integratedSHA256);
    expect(release.changes).toHaveLength(1);
    const previousImport = 'runtime/clinical-workspace-v1/4e66d55ea4b2/client/';
    const currentImport = 'runtime/clinical-workspace-v1/' + workspace.moduleTreeSHA256.slice(0, 12) + '/client/';
    expect(release.changes[0]).toMatchObject({ before: previousImport, after: currentImport });
    const releaseImage = transformSource(qrImage, false, release);
    expect(hash(releaseImage)).toBe(release.integratedSHA256);
    expect(native(qrImage).replace(previousImport, currentImport)).toBe(native(releaseImage));
    // P-PRZYPOMNIENIA-STAN: the opt-in unreadable-patient report changes only
    // CalendarReadContext, outside the native fragment, over the release image.
    const calendar = JSON.parse(read('tests/fixtures/przypomnienia-nieczytelna-kartoteka-source-delta.json'))['vilda_vault.js'];
    expect(calendar.baseSHA256).toBe(release.integratedSHA256);
    const calendarImage = transformSource(releaseImage, false, calendar);
    expect(hash(calendarImage)).toBe(calendar.integratedSHA256);
    expect(transformSource(calendarImage, true, calendar)).toBe(releaseImage);
    expect(native(calendarImage)).toBe(native(releaseImage));
    const bytes = Buffer.from(releaseImage), first = bytes.indexOf('function CalendarReadContext(options) {');
    const last = bytes.indexOf('function PatientListReader(options) {', first);
    expect(first).toBeGreaterThan(0); expect(last).toBeGreaterThan(first);
    expect(calendar.changes).toHaveLength(5);
    for (const change of calendar.changes) {
      expect(change.offset).toBeGreaterThan(first);
      expect(change.offset + Buffer.byteLength(change.before)).toBeLessThan(last);
    }
    // P-PLANY-ODCZYT: one patient's care plans, profile notes, lab series and treatment
    // periods read only that patient's notes. Four replacements outside the native
    // fragment, over the calendar image, each inside its own reader.
    const plans = JSON.parse(read('tests/fixtures/plany-odczyt-source-delta.json'))['vilda_vault.js'];
    expect(plans.baseSHA256).toBe(calendar.integratedSHA256);
    const plansImage = transformSource(calendarImage, false, plans);
    expect(hash(plansImage)).toBe(plans.integratedSHA256);
    expect(transformSource(plansImage, true, plans)).toBe(calendarImage);
    expect(native(plansImage)).toBe(native(calendarImage));
    const calendarBytes = Buffer.from(calendarImage);
    const reader = (start, end) => {
      const from = calendarBytes.indexOf(start), to = calendarBytes.indexOf(end, from + 1);
      expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from);
      expect(calendarBytes.indexOf(start, from + 1)).toBe(-1);
      return [from, to];
    };
    const readers = [
      reader('async function CareMvpList(options) {', 'async function CareMvpDetachHistoricalParent('),
      reader('async function Po(t) {', 'async function Ao(t){'),
      reader('async function Ao(t){', 'function Fr(t,e){'),
      reader('async function ProfileRawNotes(patientId, check, index) {', 'async function ProfileLegacyToken(data) {')
    ];
    expect(plans.changes).toHaveLength(4);
    plans.changes.forEach((change, index) => {
      const [from, to] = readers[index];
      expect(change.offset).toBeGreaterThanOrEqual(from);
      expect(change.offset + Buffer.byteLength(change.before)).toBeLessThan(to);
      expect(change.after).toContain('P-PLANY-ODCZYT');
    });
    // P-PRZYPOMNIENIA-KARTA: the reminders window opened from a patient card reads that
    // patient's due notes only. A new reader before CalendarReadContext and its export
    // after listPatientNotesDueByDate, both outside the native fragment, over the plans image.
    const reminders = JSON.parse(read('tests/fixtures/przypomnienia-karta-source-delta.json'))['vilda_vault.js'];
    expect(reminders.baseSHA256).toBe(plans.integratedSHA256);
    const remindersImage = transformSource(plansImage, false, reminders);
    expect(hash(remindersImage)).toBe(reminders.integratedSHA256);
    expect(transformSource(remindersImage, true, reminders)).toBe(plansImage);
    expect(native(remindersImage)).toBe(native(plansImage));
    const plansBytes = Buffer.from(plansImage), nativeStart = plansBytes.indexOf('/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */'),
      nativeEnd = plansBytes.indexOf('/* END VILDA CLINICAL WORKSPACE NATIVE V1 */');
    expect(nativeStart).toBeGreaterThan(0); expect(nativeEnd).toBeGreaterThan(nativeStart);
    expect(reminders.changes).toHaveLength(2);
    expect(reminders.changes[0].before).toBe('function CalendarReadContext(options) {\n');
    expect(reminders.changes[0].after.endsWith('function CalendarReadContext(options) {\n')).toBe(true);
    expect(reminders.changes[0].after).toContain('P-PRZYPOMNIENIA-KARTA');
    expect(reminders.changes[0].offset + Buffer.byteLength(reminders.changes[0].before)).toBeLessThan(nativeStart);
    expect(reminders.changes[1]).toMatchObject({ before: 'listPatientNotesDueByDate:_o,',
      after: 'listPatientNotesDueByDate:_o,listPatientNotesDueForPatient:RemDueForPatient,' });
    expect(reminders.changes[1].offset).toBeGreaterThan(nativeEnd);
    // The anonymous form's identity check and the atomic rapid-profile commit
    // sit above the reminders image and below the Notebook write-access layer.
    const rapid = JSON.parse(read('tests/fixtures/rapid-identity-source-delta.json'))['vilda_vault.js'];
    expect(rapid.baseSHA256).toBe(reminders.integratedSHA256);
    const rapidImage = transformSource(remindersImage, false, rapid);
    expect(hash(rapidImage)).toBe(rapid.integratedSHA256);
    expect(transformSource(rapidImage, true, rapid)).toBe(remindersImage);
    expect(native(rapidImage)).toBe(native(remindersImage));
    const raw = Buffer.from(remindersImage);
    const start = raw.indexOf('async function Bpz_zapisWSesji(');
    const finish = raw.indexOf('Bcommit_remember(f,Bk0.Bcommit_json,Bcommit_scope);', start);
    const atomicStart = raw.indexOf('/* BEGIN VILDA RAPID VISIT COMMIT V1 */');
    const atomicEnd = raw.indexOf('/* END VILDA RAPID VISIT COMMIT V1 */');
    expect(rapid.changes).toHaveLength(10);
    for (const {offset, before} of rapid.changes) {
      const end = offset + Buffer.byteLength(before);
      expect(offset > start && end < finish || offset > atomicStart && end < atomicEnd).toBe(true);
    }
    expect(applyNotebookVaultDelta(rapidImage)).toBe(deployedVault);
    expect(restoreNotebookVaultBaseline(deployedVault)).toBe(rapidImage);
    // The growth layer guards the original call across the asynchronous
    // workspace lease. Check the exact wrapper and every byte outside it.
    const previousNative = native(releaseImage);
    expect(native(restoreProGrowthVaultBaseline(deployedVault))).toBe(previousNative);
    const priorGuard = `  function wrapped(fn, name) {
    return async function () {
      var args = arguments, receiver = this;`;
    const currentGuard = `  const growthWrites = new Set(['savePatient','updateSnapshotPayload','setSnapshotPinned','resolveGrowthHistory',
    'restoreSnapshotAsNew','mergePatients','updateMeasurementRow','deleteMeasurementRow','importLegacyJsonPatient']);
  function wrapped(operation, name) {
    return async function () {
      var args = arguments, receiver = this;
      // Preserve the plan at admission across the asynchronous workspace
      // lease as well as across the later patient lock and native commit.
      const mode = growthWrites.has(name) ? MeasurementMode() : null;
      const fn = mode ? function () { GrowthCheck(mode); return operation.apply(this,arguments); } : operation;`;
    expect(previousNative.split(priorGuard)).toHaveLength(2);
    expect(native(deployedVault)).toBe(previousNative.replace(priorGuard,currentGuard));
  });
  it('limits the growth recovery change in the backup reader to the two import validators', () => {
    const file = 'vilda_crypto.js', current = read(file);
    const prior = JSON.parse(read('tests/fixtures/wiw-integrity-source-delta.json'))[file];
    const layer = JSON.parse(read('tests/fixtures/pro-growth-crypto-source-delta.json'))[file];
    expect(layer.baseSHA256).toBe(prior.integratedSHA256);
    const before = priorSyncImportSource(file, current, prior.integratedSHA256);
    expect(transformSource(before, false, layer)).toBe(current);
    expect(applySyncImportSource(file, priorSyncImportSource(file,current))).toBe(current);
    const bytes = Buffer.from(before);
    const form = bytes.indexOf('function checkPatientFormData(form) {');
    const card = bytes.indexOf('function checkPatientCardData(payload) {',form);
    const end = bytes.indexOf('function patientFileKind(head) {',card);
    expect(form).toBeGreaterThan(0);
    expect(layer.changes).toHaveLength(2);
    for (const [index,change] of layer.changes.entries()) {
      expect(change.offset).toBeGreaterThan(index ? card : form);
      expect(change.offset + Buffer.byteLength(change.before)).toBeLessThan(index ? end : card);
    }
  });
  it.each([
    ['vilda_vault.js', 'brama-zrodlo-wizyty-source-delta.json', 'let QrPairingPending = null', 'function QrContinuitySessionRecord('],
    ['inline_ustawienia_04.js', 'epoch-pull-source-delta.json', 'let reviewedQrCode = ', 'function hideRecoveryResult()']
  ])('limits the QR layer in %s to its pairing code', (file, previousLayer, start, end) => {
    const layer = JSON.parse(read('tests/fixtures/qr-pairing-source-delta.json'))[file];
    expect(layer.baseSHA256).toBe(JSON.parse(read('tests/fixtures/' + previousLayer))[file].integratedSHA256);
    const current = priorSyncImportSource(file, read(file), layer.integratedSHA256);
    const previous = transformSource(current, true, layer);
    expect(transformSource(previous, false, layer)).toBe(current);
    const bytes = Buffer.from(previous);
    const first = bytes.indexOf(start), last = bytes.indexOf(end, first);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(last).toBeGreaterThan(first);
    for (const change of layer.changes) {
      expect(change.offset).toBeGreaterThanOrEqual(first);
      expect(change.offset + Buffer.byteLength(change.before)).toBeLessThanOrEqual(last);
    }
  });
  it('replays the backup visit read over the deployed grouped-reader image', () => {
    expect(hash(grouped)).toBe('8645a218496adb171a90c093ad2eb1a0edcbe78ce54d6858f63258ff3f9cd320');
    expect(applyBackupVisitFingerprintDelta(grouped)).toBe(backup);
    expect(applyBackupVisitFingerprintDelta(backup)).toBe(backup);
    expect(restoreBackupVisitFingerprintBaseline(grouped)).toBe(grouped);
    expect(native(backup)).toBe(native(grouped));
    expect(() => restoreBackupVisitFingerprintBaseline(backup + '\n')).toThrow(/input image/);
  });
  it('replays the grouped IndexedDB reads over the exact deployed card-read image', () => {
    expect(hash(card)).toBe('20041b20f5fae9296115a7ee853fb6a1d736d8060bbeeafa05171b2dfacf7032');
    expect(applyGroupedRecentVisitSourcesDelta(card)).toBe(grouped);
    expect(applyGroupedRecentVisitSourcesDelta(grouped)).toBe(grouped);
    expect(restoreGroupedRecentVisitSourcesBaseline(card)).toBe(card);
    expect(native(grouped)).toBe(native(card));
    expect(() => restoreGroupedRecentVisitSourcesBaseline(grouped + '\n')).toThrow(/input image/);
  });
  it('rebuilds the pending card read over the exact deployed Vault without changing the native workspace', () => {
    expect(hash(published)).toBe('b788b8e401e3ba9dae4b16d19caac5794da7f1e1ac6efab4dc144b774c0b8c0b');
    expect(applyPendingPatientCardDelta(published)).toBe(card);
    expect(applyPendingPatientCardDelta(card)).toBe(card);
    expect(restorePendingPatientCardBaseline(published)).toBe(published);
    expect(native(card)).toBe(native(published));
    expect(() => restorePendingPatientCardBaseline(card + '\n')).toThrow(/input image/);
    expect(() => applyPendingPatientCardDelta(published + '\n')).toThrow(/input image/);
  });
  it('replays the bounded reader over the exact encrypted-index image and preserves the sealed native block', () => {
    expect(hash(indexed)).toBe('563ebc2a3e8cf14adbe3434fc325d961e372c1aa4f940164ea25b4ee496ac543');
    expect(applyBatchedRecentVisitReaderDelta(indexed)).toBe(published);
    expect(applyBatchedRecentVisitReaderDelta(published)).toBe(published);
    expect(restoreBatchedRecentVisitReaderBaseline(indexed)).toBe(indexed);
    expect(native(published)).toBe(native(indexed));
    expect(() => restoreBatchedRecentVisitReaderBaseline(published + '\n')).toThrow(/input image/);
    expect(() => applyBatchedRecentVisitReaderDelta(indexed + '\n')).toThrow(/input image/);
  });
  it('replays the persistent recent visit index over the exact directory change revision', () => {
    expect(hash(deployed)).toBe('612c83324e8b3ec5eeaa0a310c0d26374d2da4b94831550b492be188a7578704');
    expect(applyPersistentRecentVisitIndexDelta(deployed)).toBe(indexed);
    expect(applyPersistentRecentVisitIndexDelta(indexed)).toBe(indexed);
    expect(restorePersistentRecentVisitIndexBaseline(deployed)).toBe(deployed);
    expect(native(indexed)).toBe(native(deployed));
    expect(() => restorePersistentRecentVisitIndexBaseline(indexed + '\n')).toThrow(/integrated image/);
    expect(() => applyPersistentRecentVisitIndexDelta(deployed + '\n')).toThrow(/input/);
  });
  it('reproduces the native directory signal without altering its predecessor or private workspace bytes', () => {
    expect(hash(current)).toBe('0e441afe3860d4b15aa95751c41c3ef74285c27c381dd4ea59115748d0021ffd');
    expect(applyPatientDirectoryChangeDelta(current)).toBe(deployed);
    expect(applyPatientDirectoryChangeDelta(deployed)).toBe(deployed);
    expect(restorePatientDirectoryChangeBaseline(current)).toBe(current);
    expect(native(deployed)).toBe(native(current));
    expect(() => restorePatientDirectoryChangeBaseline(deployed + '\n')).toThrow(/integrated image/);
    expect(() => applyPatientDirectoryChangeDelta(current + '\n')).toThrow(/input/);
  });
  it('replays the directory name projection over the unchanged hydration image', () => {
    const directory = applyVisitHeaderNameDelta(integrated);
    expect(restoreVisitHeaderNameBaseline(directory)).toBe(integrated);
    expect(applyDirectoryVisitHistoryDelta(directory)).toBe(restoreRecentVisitDateIndexBaseline(current));
    expect(native(current)).toBe(native(integrated));
    expect(() => restoreVisitHeaderNameBaseline(current + '\n')).toThrow(/integrated image/);
  });
  it('replays the recent visit projection over the exact published directory image', () => {
    const directory = restoreRecentVisitDateIndexBaseline(current);
    expect(applyRecentVisitDateIndexDelta(directory)).toBe(current);
    expect(restoreRecentVisitDateIndexBaseline(directory)).toBe(directory);
    expect(native(current)).toBe(native(directory));
    expect(() => restoreRecentVisitDateIndexBaseline(current.replace(
      'getRecentVisitDay:RecentVisitDay,', 'getRecentVisitDay:Bvisit_list,'
    ))).toThrow(/integrated image/);
    expect(() => applyRecentVisitDateIndexDelta(directory + '\n')).toThrow(/input image/);
  });
  it('replays over the exact reviewed image without changing the sealed native block', () => {
    const base = restoreTreatmentSyncHydrationBaseline(integrated);
    expect(hash(integrated)).toBe(manifest.integratedVaultSHA256);
    expect(hash(base)).toBe(manifest.baseVaultSHA256);
    expect(base).not.toContain('/* BEGIN VILDA TREATMENT SYNC HYDRATION V1 */');
    expect(base).not.toContain('TreatmentSyncHydrationCandidate');
    expect(applyTreatmentSyncHydrationDelta(base)).toBe(integrated);
    expect(native(base)).toBe(native(integrated));
    expect(restoreTreatmentSyncHydrationBaseline(base)).toBe(base);
  });
  it('rejects an unrelated image change instead of blessing a new baseline', () => {
    const base = restoreTreatmentSyncHydrationBaseline(integrated);
    expect(() => restoreTreatmentSyncHydrationBaseline(integrated + '\n')).toThrow(/integrated image/);
    expect(() => applyTreatmentSyncHydrationDelta(base + '\n')).toThrow(/reviewed base/);
  });
  it('carries its readable source verbatim inside the image, in three named hooks', () => {
    const fragment = read(manifest.source);
    expect(hash(fragment)).toBe(manifest.sourceSHA256);
    expect(integrated).toContain('/* BEGIN VILDA TREATMENT SYNC HYDRATION V1 */\n' + fragment + '/* END VILDA TREATMENT SYNC HYDRATION V1 */\n');
    expect(manifest.hooks.map(hook => hook.name)).toEqual(['hydration-admit-pair', 'hydration-under-lock', 'hydration-readable-source']);
  });
});
