(function (root) {
  'use strict';

  function text(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'boolean' || Number.isFinite(value)) return String(value);
    return '';
  }

  // CSV has no cell types. Mark text which the spreadsheet could interpret
  // as a formula, number, date or boolean, even after leading invisible text.
  const needsTextMarker = /^[\t\r\n]|^[\s\p{Cc}\p{Cf}]*(?:[=+@\-＝＋＠－0-9]|[.,][0-9]|(?:true|false|prawda|fałsz)\s*$)/iu;

  // In the scheduler, explicit date/time columns should retain spreadsheet sorting.
  const calendarValue = /^(?:[0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{2}\.[0-9]{2}\.[0-9]{4}(?:, godz\. [0-9]{2}:[0-9]{2})?|[0-9]{2}:[0-9]{2}(?:–[0-9]{2}:[0-9]{2}(?: \(\+1 dz\.\))?)?)$/u;

  function csvCell(value, calendarColumn) {
    if (Number.isFinite(value)) return String(value).replace('.', ',');
    let label = text(value);
    if (calendarColumn && calendarValue.test(label)) return label;
    if (needsTextMarker.test(label)) label = "'" + label;
    return /[";\r\n]/.test(label) ? '"' + label.replace(/"/g, '""') + '"' : label;
  }

  function csvRows(rows, calendarColumns = []) {
    return rows.map(row => row.map((value, index) => csvCell(value, calendarColumns.includes(index))).join(';')).join('\r\n');
  }

  function worksheet(xlsx, rows) {
    return xlsx.utils.aoa_to_sheet(rows.map(row => row.map(value => {
      if (value == null || Number.isFinite(value)) return value;
      return { t: 's', v: text(value) };
    })));
  }

  root.VildaSpreadsheetExport = Object.freeze({ text, csvRows, worksheet });
})(typeof window !== 'undefined' ? window : globalThis);
