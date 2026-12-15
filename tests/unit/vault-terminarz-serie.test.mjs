import { afterEach, describe, expect, it } from 'vitest';
import { naglowek, sprzatnij, urzadzenie, wynik } from './sesja-zapisu-uprzaz.mjs';

// Produkcyjny sejf z szyfrowaniem i osobnym magazynem w pamięci na każdy test.
afterEach(sprzatnij);

const seriesId = 'fikcyjna-seria-terminow';
const externalA = 'Fikcyjna Osoba Alfa';
const externalB = 'Fikcyjna Osoba Beta';

async function cards(options) {
  const d = await urzadzenie(options);
  const a = await d.v.savePatient(naglowek('Alfa'), { dedup: false });
  const b = await d.v.savePatient(naglowek('Beta'), { dedup: false });
  expect(b.patientId).not.toBe(a.patientId);
  return { d, a: a.patientId, b: b.patientId };
}

function appointment(patientId, changes = {}) {
  return {
    patientId, title: 'Fikcyjny termin A', body: 'Fikcyjny opis A', category: 'treatment',
    dueDateISO: '2027-01-11', dueTime: '10:15', durationMin: 30,
    medication: { action: 'start', name: 'Fikcyjny lek A', dose: 'Fikcyjna dawka A' },
    seriesId, seriesRule: { stepDays: 7, horizonMonths: 3 }, ...changes,
  };
}

async function records(d) {
  const uid = d.A.userId;
  return structuredClone({
    notes: await d.baza.listPatientNotesForUser(uid),
    tombstones: await d.baza.listPatientNoteTombstonesForUser(uid),
  });
}

// Odmowa musi poprzedzać zapis, zmianę wersji, dodanie nagrobka i powiadomienie innych widoków.
async function refused(d, operation, code) {
  const before = await records(d);
  const marker = d.znacznik();
  if (code) await expect(operation()).rejects.toMatchObject({ code });
  else await expect(operation()).rejects.toThrow();
  // Sprawdzenie członków serii może odrzucić operację wewnątrz transakcji.
  if (code !== 'NOTE_SERIES_OWNER_MISMATCH') expect(d.po(marker).zapisy).toEqual([]);
  expect(d.po(marker).zdarzenia).toEqual([]);
  expect(await records(d)).toEqual(before);
}

function noteTarget(note) {
  return {
    id: note.id, patientId: note.patientId, baseRev: note.rev, baseUpdatedAtISO: note.updatedAtISO,
    seriesId: note.seriesId, externalName: note.externalName,
  };
}

// Starsze wersje mogły zapisać tę samą serię dla kilku osób.
async function prepareLegacyMix(d, id) {
  const uid = d.A.userId;
  const raw = await d.baza.getPatientNoteForUser(uid, id);
  return () => d.baza.putPatientNoteForUser(uid, { ...raw, seriesId });
}

describe('Terminarz i właściciel istniejącego wpisu', () => {
  it.each([
    ['bez wersji', () => ({})],
    ['z bieżącą wersją', note => ({ baseRev: note.rev })],
    ['ze starszą wersją', note => ({ baseRev: note.rev - 1 })],
    ['z innym czasem zapisu', () => ({ baseUpdatedAtISO: '2025-01-01T00:00:00.000Z' })],
  ])('odmawia zmiany A na B bez udostępniania treści A jako konfliktu (%s)', async (_, version) => {
    const { d, a, b } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a));
    const first = await d.v.getPatientNote(id);
    const edit = { id, patientId: b, title: 'Fikcyjny termin B', body: 'Fikcyjny opis B', seriesId: null, ...version(first) };
    await refused(d, () => d.v.savePatientNote(edit), 'NOTE_OWNER_MISMATCH');
    expect(await d.v.getPatientNote(id)).toEqual(first);
    expect(await d.v.listPatientNotesForPatient(b)).toEqual([]);
  });

  it('zmiana formularza po zleceniu zapisu nie przenosi terminu ani dawki na B', async () => {
    const { d, a, b } = await cards();
    const id = 'fikcyjny-termin-w-kolejce';
    const input = appointment(a, { id });
    const pending = d.v.savePatientNote(input);
    input.patientId = b;
    input.seriesId = 'inna-fikcyjna-seria';
    input.medication.dose = 'Fikcyjna dawka B';
    await pending;
    expect(await d.v.getPatientNote(id)).toMatchObject({
      patientId: a, seriesId, medication: { dose: 'Fikcyjna dawka A' },
    });
    expect(await d.v.listPatientNotesForPatient(b)).toEqual([]);
  });

  it('ponownie sprawdza właściciela, gdy wpis A zastąpiono wpisem B tuż przed zapisem', async () => {
    const { d, a, b } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a, { seriesId: null }));
    const other = await d.v.savePatientNote(appointment(b, { seriesId: null, title: 'Fikcyjny termin B' }));
    const uid = d.A.userId;
    const replacement = { ...await d.baza.getPatientNoteForUser(uid, other.id), id };
    const marker = d.znacznik();
    const race = d.magazyn.przed('putPatientNoteForUser', () => d.baza.putPatientNoteForUser(uid, replacement));
    await expect(d.v.savePatientNote({ id, patientId: a, dueTime: '15:20' }))
      .rejects.toMatchObject({ code: 'NOTE_OWNER_MISMATCH' });
    expect(race.zrobione).toBe(true);
    expect(d.po(marker).zdarzenia).toEqual([]);
    expect(await d.baza.getPatientNoteForUser(uid, id)).toEqual(replacement);
  });

  it('nie zapisuje czekającego terminu na innym koncie po przełączeniu sesji', async () => {
    const { d, a } = await cards();
    const id = 'fikcyjny-termin-po-zmianie-konta';
    const lock = 'vilda-note-' + id;
    const blocker = await d.locks.trzymaj(lock);
    const pending = wynik(d.v.savePatientNote(appointment(a, { id, createOnly: true })));
    await d.locks.czekajNaKolejke(lock);
    const marker = await d.przelacz('B');
    await blocker.zwolnij();
    const result = await pending;
    expect({ first: (await d.trwaly('A')).notatki, second: (await d.trwaly('B')).notatki })
      .toEqual({ first: 0, second: 0 });
    expect(d.po(marker).zapisy).toEqual([]);
    expect(result).toMatchObject({ ok: false, kod: 'SESSION_CHANGED' });
  });

  it('publiczny zapis z flagą przeniesienia nie zastępuje operacji scalenia kartotek', async () => {
    const { d, a, b } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a, { seriesId: null }));
    await refused(d, () => d.v.savePatientNote({ id, patientId: b }, { Bnp_przen: true }), 'NOTE_OWNER_MISMATCH');
  });

  it('nie zastępuje nieczytelnego wpisu serii pełną treścią przesłaną z edytora', async () => {
    const { d, a } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a));
    const uid = d.A.userId;
    const row = await d.baza.getPatientNoteForUser(uid, id);
    const data = row.bodyCipher.data;
    const damaged = (data.startsWith('A') ? 'B' : 'A') + data.slice(1);
    await d.baza.putPatientNoteForUser(uid, { ...row, bodyCipher: { ...row.bodyCipher, data: damaged } });
    await refused(d, () => d.v.savePatientNote(appointment(a, { id, title: 'Fikcyjna zmiana' })));
  });

  it('pozwala zapisać poprawkę dla A i wykrywa dalszą edycję starej wersji', async () => {
    const { d, a } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a));
    const first = await d.v.getPatientNote(id);
    const edit = { id, patientId: a, baseRev: first.rev, title: 'Fikcyjna poprawka' };
    expect(await d.v.savePatientNote(edit)).toMatchObject({ id, isNew: false });
    expect(await d.v.getPatientNote(id)).toMatchObject({
      id, patientId: a, title: edit.title, body: first.body, medication: first.medication,
      rev: first.rev + 1, seriesId,
    });
    expect(await d.v.savePatientNote({ ...edit, title: 'Fikcyjna późniejsza poprawka' }))
      .toMatchObject({ conflict: true, current: { id, patientId: a, title: edit.title } });
  });

  it('jawne scalanie przenosi kompletną serię na kartę docelową', async () => {
    const { d, a, b } = await cards();
    const first = await d.v.savePatientNote(appointment(a));
    const second = await d.v.savePatientNote(appointment(a, { dueDateISO: '2027-01-18' }));
    await d.v.mergePatients(a, b);
    expect(await d.v.listPatientNotesBySeries(seriesId, { patientId: b })).toMatchObject([
      { id: first.id, patientId: b, body: 'Fikcyjny opis A' },
      { id: second.id, patientId: b, body: 'Fikcyjny opis A' },
    ]);
  });
});

describe('Terminarz i wspólne identyfikatory', () => {
  it('nie zamienia osób spoza rejestru przy zapisie i odczycie ich serii', async () => {
    const d = await urzadzenie();
    const patientId = d.v.EXTERNAL_PATIENT_ID;
    const { id } = await d.v.savePatientNote(appointment(patientId, { externalName: externalA }));
    await refused(d, () => d.v.savePatientNote({ id, patientId, externalName: externalB }), 'NOTE_OWNER_MISMATCH');
    await refused(d, () => d.v.savePatientNote(appointment(patientId, { externalName: externalB })), 'NOTE_SERIES_OWNER_MISMATCH');
    await refused(d, () => d.v.listPatientNotesBySeries(seriesId, { patientId, externalName: externalB }), 'NOTE_SERIES_OWNER_MISMATCH');
    await d.v.savePatientNote({ id, patientId, dueTime: '09:45' });
    expect(await d.v.getPatientNote(id)).toMatchObject({ externalName: externalA, dueTime: '09:45' });
  });

  it('nie zwraca wersji osoby A jako konfliktu dla innej osoby spoza rejestru', async () => {
    const d = await urzadzenie();
    const patientId = d.v.EXTERNAL_PATIENT_ID;
    const { id } = await d.v.savePatientNote(appointment(patientId, { externalName: externalA }));
    const { rev: baseRev } = await d.v.getPatientNote(id);
    await d.v.savePatientNote({ id, patientId, baseRev, dueTime: '11:45' });
    const edit = { id, patientId, baseRev, externalName: externalB, body: 'Fikcyjny opis B' };
    await refused(d, () => d.v.savePatientNote(edit), 'NOTE_OWNER_MISMATCH');
    expect(await d.v.savePatientNote({ ...edit, externalName: externalA }))
      .toMatchObject({ conflict: true, current: { id, externalName: externalA, dueTime: '11:45' } });
  });

  it('sprawdza nazwę przed odpowiedzią o konflikcie edycji i usunięcia wspólnego ID', async () => {
    const d = await urzadzenie();
    const patientId = d.v.EXTERNAL_PATIENT_ID;
    const { id } = await d.v.savePatientNote(appointment(patientId, { externalName: externalA }));
    const first = await d.v.getPatientNote(id);
    const change = { id, patientId, baseRev: first.rev, dueTime: '11:45' };
    expect(await d.v.updateExistingPatientNote(change)).toMatchObject({ updated: true });
    const wrong = { ...change, externalName: externalB };
    await refused(d, () => d.v.updateExistingPatientNote(wrong), 'NOTE_OWNER_MISMATCH');
    await refused(d, () => d.v.removeExistingPatientNote(wrong), 'NOTE_OWNER_MISMATCH');
    const baseNote = { ...first, externalName: externalB };
    await refused(d, () => d.v.updateExistingPatientNote({ ...change, baseNote }), 'NOTE_OWNER_MISMATCH');
    expect(await d.v.updateExistingPatientNote({ ...change, externalName: externalA }))
      .toMatchObject({ conflict: true, current: { id, externalName: externalA, dueTime: '11:45' } });
  });

  it('wykrywa dwie różne osoby spoza rejestru w już istniejącej serii o wspólnym ID pacjenta', async () => {
    const d = await urzadzenie();
    const patientId = d.v.EXTERNAL_PATIENT_ID;
    const { id } = await d.v.savePatientNote(appointment(patientId, { externalName: externalA }));
    const first = await d.v.getPatientNote(id);
    const other = await d.v.savePatientNote(appointment(patientId, { externalName: externalB, seriesId: null }));
    const mix = await prepareLegacyMix(d, other.id);
    await mix();
    await refused(d, () => d.v.listPatientNotesBySeries(seriesId), 'NOTE_SERIES_OWNER_MISMATCH');
    await refused(d, () => d.v.removeExistingPatientNote(noteTarget(first), { isCurrent: () => true }), 'NOTE_SERIES_OWNER_MISMATCH');
  });

  it('odróżnia korektę samej nazwy w pojedynczym terminie od podmiany osoby i opisu', async () => {
    const d = await urzadzenie();
    const patientId = d.v.EXTERNAL_PATIENT_ID;
    const { id } = await d.v.savePatientNote(appointment(patientId, { externalName: externalA, seriesId: null }));
    await refused(d, () => d.v.savePatientNote({ id, patientId, externalName: externalB, body: 'Opis B' }), 'NOTE_OWNER_MISMATCH');
    await d.v.savePatientNote({ id, patientId, externalName: 'Fikcyjna Osoba Alfa po korekcie' });
    expect(await d.v.getPatientNote(id)).toMatchObject({ externalName: 'Fikcyjna Osoba Alfa po korekcie', body: 'Fikcyjny opis A' });
  });

  it('pozwala poprawić miejsce zajęć, ale nie dołącza nieobecności do zajęć', async () => {
    const d = await urzadzenie();
    const patientId = d.v.ACTIVITY_PATIENT_ID;
    const { id } = await d.v.savePatientNote({ patientId, title: 'Fikcyjne zajęcia', category: 'lecture', seriesId, externalName: 'Sala A' });
    await d.v.savePatientNote({ id, patientId, externalName: 'Sala B' });
    expect(await d.v.getPatientNote(id)).toMatchObject({ category: 'lecture', externalName: 'Sala B' });
    await refused(d, () => d.v.savePatientNote({ patientId, title: 'Fikcyjny urlop', category: 'absence', seriesId }), 'NOTE_SERIES_OWNER_MISMATCH');
  });
});

describe('Terminarz i granice serii', () => {
  it.each(['zapisany', 'usunięty'])('próba utworzenia terminu nie nadpisuje ID, jeśli termin był już %s', async state => {
    const { d, a } = await cards();
    const id = 'fikcyjny-termin-create-only';
    const payload = appointment(a, { id, createOnly: true });
    expect(await d.v.savePatientNote(payload)).toMatchObject({ id, isNew: true });
    expect(await d.v.getPatientNote(id)).not.toHaveProperty('createOnly');
    if (state === 'usunięty') {
      await d.v.removePatientNote(id);
      expect(await d.v.getPatientNote(id)).toBeNull();
      expect((await records(d)).tombstones).toMatchObject([{ id }]);
    }
    await refused(d, () => d.v.savePatientNote({ ...payload, title: 'Fikcyjna podmiana' }), 'NOTE_ALREADY_EXISTS');
  });

  it('nie dołącza nowego wpisu B do serii A i nie pokazuje tej serii w kontekście B', async () => {
    const { d, a, b } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a));
    await refused(d, () => d.v.savePatientNote(appointment(b)), 'NOTE_SERIES_OWNER_MISMATCH');
    await refused(d, () => d.v.listPatientNotesBySeries(seriesId, { patientId: b }), 'NOTE_SERIES_OWNER_MISMATCH');
    const [note] = await d.v.listPatientNotesBySeries(seriesId, { patientId: a, id });
    expect(note).toMatchObject({ id, patientId: a, seriesId });
    const marker = d.znacznik();
    expect(await d.v.removeExistingPatientNote(noteTarget(note), { isCurrent: () => true })).toMatchObject({ id, removed: true });
    expect(await d.v.getPatientNote(id)).toBeNull();
    expect((await records(d)).tombstones).toMatchObject([{ id, rev: note.rev }]);
    expect(d.po(marker).zdarzenia.filter(event => event.typ === 'patientNoteChanged'))
      .toMatchObject([{ dane: { id, patientId: a, action: 'delete' } }]);
  });

  it('nie otwiera operacji z nieaktualnego wpisu, nawet dla tego samego pacjenta', async () => {
    const { d, a } = await cards();
    await d.v.savePatientNote(appointment(a));
    const { id } = await d.v.savePatientNote(appointment(a, { seriesId: 'inna-fikcyjna-seria' }));
    await refused(d, () => d.v.listPatientNotesBySeries(seriesId, { patientId: a, id }), 'NOTE_SERIES_OWNER_MISMATCH');
  });

  it.each([true, false])('równoległe pierwsze wpisy dwóch osób nie tworzą mieszanej serii (Web Locks %s)', async locks => {
    const { d, a, b } = await cards(locks ? {} : { locks: false });
    const result = await Promise.allSettled([a, b].map(patientId => d.v.savePatientNote(appointment(patientId))));
    expect(result.filter(item => item.status === 'fulfilled')).toHaveLength(1);
    expect(result.find(item => item.status === 'rejected')?.reason).toMatchObject({ code: 'NOTE_SERIES_OWNER_MISMATCH' });
    const [note] = await d.v.listAllPatientNotes();
    expect(note.patientId).toBe(result[0].status === 'fulfilled' ? a : b);
    expect((await records(d)).notes).toHaveLength(1);
  });

  it('w dawnej mieszanej serii pozwala poprawić pojedynczy termin A bez zmiany wpisu B', async () => {
    const { d, a, b } = await cards();
    const { id } = await d.v.savePatientNote(appointment(a));
    const first = await d.v.getPatientNote(id);
    const other = await d.v.savePatientNote(appointment(b, { seriesId: null, title: 'Fikcyjny termin B' }));
    const mix = await prepareLegacyMix(d, other.id);
    await mix();
    const before = structuredClone(await d.baza.getPatientNoteForUser(d.A.userId, other.id));
    const edit = { ...noteTarget(first), baseNote: first, dueTime: '12:30' };
    await refused(d, () => d.v.updateExistingPatientNote({ ...edit, requireSeriesOwner: true }), 'NOTE_SERIES_OWNER_MISMATCH');
    expect(await d.v.updateExistingPatientNote(edit)).toMatchObject({ updated: true });
    expect(await d.v.getPatientNote(id)).toMatchObject({ patientId: a, dueTime: '12:30', rev: first.rev + 1, seriesId });
    expect(await d.baza.getPatientNoteForUser(d.A.userId, other.id)).toEqual(before);
    await refused(d, () => d.v.listPatientNotesBySeries(seriesId, { patientId: a, id }), 'NOTE_SERIES_OWNER_MISMATCH');
  });

  it.each(['po podglądzie', 'tuż przed zatwierdzeniem usunięcia'])(
    'wstrzymuje usunięcie terminu A, gdy do serii dołączono B %s', async timing => {
      const { d, a, b } = await cards();
      await d.v.savePatientNote(appointment(a));
      const [preview] = await d.v.listPatientNotesBySeries(seriesId, { patientId: a });
      const other = await d.v.savePatientNote(appointment(b, { seriesId: 'inna-fikcyjna-seria', title: 'Fikcyjny termin B' }));
      const mix = await prepareLegacyMix(d, other.id);
      const remove = () => d.v.removeExistingPatientNote(noteTarget(preview), { isCurrent: () => true });
      if (timing === 'po podglądzie') {
        await mix();
        await refused(d, () => d.v.listPatientNotesBySeries(seriesId), 'NOTE_SERIES_OWNER_MISMATCH');
        await refused(d, remove, 'NOTE_SERIES_OWNER_MISMATCH');
      } else {
        const marker = d.znacznik();
        const race = d.magazyn.przed('commitPatientImportForUser', mix);
        await expect(remove()).rejects.toMatchObject({ code: 'NOTE_SERIES_OWNER_MISMATCH' });
        expect(race.zrobione).toBe(true);
        expect(d.po(marker).zdarzenia).toEqual([]);
        expect((await records(d)).tombstones).toEqual([]);
      }
      expect(await d.v.getPatientNote(preview.id)).toEqual(preview);
      expect(await d.v.getPatientNote(other.id)).toMatchObject({ patientId: b, title: 'Fikcyjny termin B', seriesId });
    });
});
