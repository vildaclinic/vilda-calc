// The clinical fixtures have already filled the form for this fictional
// patient. Match the session and panel to the same selection without issuing
// a second patient-loaded event that would invalidate the prepared sample.
function setSelection({ sessionId, calculatorId = sessionId }) {
  const key = 'vildaCurrentPatientId', api = window.ClcrVisitSave;
  const previous = { sessionId: sessionStorage.getItem(key), calculatorId: api.resolveCurrentPatientId() };
  if (sessionId === null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, sessionId);
  window.VildaPanelPacjent.wczytanie();
  api._setPatientId(calculatorId);
  return previous;
}

export async function withKlirensPatient(page, patientId, run) {
  const previous = await page.evaluate(setSelection, { sessionId: patientId });
  try { return await run(); }
  finally { await page.evaluate(setSelection, previous); }
}
