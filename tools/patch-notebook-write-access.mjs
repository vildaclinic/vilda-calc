import { readFileSync, writeFileSync } from 'node:fs';

// The notebook predates the tracked builds. Apply these hooks to its retained
// artifact without rebuilding unrelated presentation or subscription code.
const file = new URL('../inline_notatki_00.js', import.meta.url);
const accessSource = `
// BEGIN notebook write access (tools/patch-notebook-write-access.mjs)
const noteAccessMessage = "Do zapisu zmian potrzebujesz aktywnego planu PRO.";
function canEditNotes() {
  try { return u() && window.VildaProAccess?.hasAccess?.() === true; }
  catch { return false; }
}
function refreshNoteEditorAccess() {
  if (!n("noteEditorOverlay").classList.contains("is-open")) return;
  const blocked = !canEditNotes();
  n("noteEditorSave").disabled = blocked;
  n("noteFieldTitle").readOnly = blocked;
  n("noteFieldCategory").disabled = blocked;
  n("noteFieldBody").readOnly = blocked;
  const error = n("noteEditorErr");
  if (blocked) {
    error.textContent = noteAccessMessage;
    error.classList.add("is-shown");
  } else if (error.textContent === noteAccessMessage) {
    error.textContent = "";
    error.classList.remove("is-shown");
  }
}
function allowNoteChange() {
  if (canEditNotes()) return true;
  if (!u()) w();
  else {
    refreshNoteEditorAccess();
    notesPlanAllowsRead();
  }
  return false;
}
function discardNoteEditor() {
  Qn8 = false;
  y();
  n("noteFieldTitle").value = "";
  n("noteFieldCategory").value = "badanie";
  n("noteFieldBody").value = "";
}
// END notebook write access
`;

let source = readFileSync(file, 'utf8');
const first = '// BEGIN notebook write access';
if (source.includes(first)) {
  const block = /\n\/\/ BEGIN notebook write access[^]*?\/\/ END notebook write access\n/g;
  if ([...source.matchAll(block)].length !== 1) throw new Error('Ambiguous notebook access block');
  source = source.replace(block, () => accessSource);
} else {
  const anchor = 'var notesReadGeneration = 0;';
  if (source.split(anchor).length !== 2) throw new Error('Missing notebook initialization');
  source = source.replace(anchor, () => accessSource + anchor);
}
const hooks = [
  ['if (!notesPlanAllowsRead()) return;', 'refreshNoteEditorAccess();\n  if (!notesPlanAllowsRead()) return;'],
  ['function w(){\n', 'function w(){\n  discardNoteEditor();\n'],
  ['try{await t.saveNote({id:e.id', 'if(!allowNoteChange())return;try{await t.saveNote({id:e.id'],
  ['if(window.confirm("Usun', 'if(!allowNoteChange())return;if(window.confirm("Usun'],
  ['var t=p();try{await t.removeNote(e.id)', 'if(!allowNoteChange())return;var t=p();try{await t.removeNote(e.id)'],
  ['function _(e){r.editingId', 'function _(e){if(!allowNoteChange())return;r.editingId'],
  ['.classList.add("is-open"),setTimeout(b,600)', '.classList.add("is-open"),refreshNoteEditorAccess(),setTimeout(b,600)'],
  ['if(!u()){y();return}var t=n("noteFieldTitle")', 'if(!allowNoteChange())return;var t=n("noteFieldTitle")'],
];
for (const [before, after] of hooks) {
  if (source.split(after).length === 2) continue;
  if (source.split(before).length !== 2) throw new Error('Unexpected notebook hook: ' + before);
  source = source.replace(before, () => after);
}
writeFileSync(file, source);
