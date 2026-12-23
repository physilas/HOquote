const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decimal, hours, parseLine, tableRows } = require('../photo-parser.js');

test('Dezimalstunden und Stunden über 24 im Excel-Zeitformat', () => {
  assert.equal(decimal('1.234,50'), 1234.5);
  assert.equal(hours('797:50'), 797 + 50 / 60);
  assert.equal(hours('777:14'), 777 + 14 / 60);
  assert.ok(Number.isNaN(hours('797:80')));
});

test('Beispielfoto übernimmt den frei verfügbaren Urlaub aus der dritten Spalte', () => {
  const row = parseLine('3,0 3,0 0,0 797:50 777:14 49,4', 92);
  assert.equal(row.officeInput, '797:50');
  assert.equal(row.homeInput, '777:14');
  assert.equal(row.freeLeave, 0);
  assert.equal(row.ratio, 49.4);
  assert.equal(row.confidence, 92);
  assert.equal(parseLine('10,0 3,0 7,0 2,5 797:50 777:14 49,4').freeLeave, 7);
  assert.equal(parseLine('3,0 0,0 797:50 777:14 49,4').freeLeave, 0);
});

test('Drei Stundenspalten, gerundete Quote und leere Jahressummen', () => {
  const row = parseLine('1.234,50 1.100,25 47,13 %');
  assert.equal(row.office, 1234.5);
  assert.equal(row.officeInput, '1234.5');
  assert.equal(row.freeLeave, null);
  assert.equal(parseLine('0 0 0').office, 0);
  assert.equal(parseLine('Summe 800 600 42,9').totalRow, true);
});

test('Unplausible Quote, ungültige Minuten und Urlaubswerte werden zurückgewiesen', () => {
  for (const text of ['800 600 60', '797:80 777:14 49,4', '-800 600 42,9', '3 3 0,3 800 600 42,9', 'Resturlaub 3,0', '87850 77714 49,4']) {
    assert.equal(parseLine(text), null, text);
  }
});

test('OCR-Wörter aus getrennten Textblöcken werden als räumliche Tabellenzeile gelesen', () => {
  const header = 'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';
  const values = ['3,0', '3,0', '0,0', '797:50', '777:14', '49,4'];
  const tsv = header + '\n' + values.map((text, index) =>
    [5, 1, index + 1, 1, 1, 1, index * 120, 100 - index, 80, 24, 94, text].join('\t')).join('\n');
  const rows = tableRows({ tsv });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].freeLeave, 0);
  assert.equal(rows[0].officeInput, '797:50');
});

test('Mehrere passende Zeilen bleiben zur Auswahl erhalten', () => {
  const rows = tableRows({ text: '800 600 42,9\n900 700 43,8\n800 600 42,9', confidence: 90 });
  assert.equal(rows.length, 2);
  assert.deepEqual(tableRows({ text: 'Kein Tabelleninhalt' }), []);
});

test('Tatsächliche Safari-Lesefehler bei Zeit- und Prozenttrennzeichen', () => {
  for (const text of [
    '3,0 3,0 0,0 797:50 777-14 49.4',
    '3,0 3,0 0,0 797-50 777:14 494',
    '3,0 3,0 0,0 797.50 777:14 494',
    '3,0 3,0 0,0 797:50. 777:14.49.4',
    '3,0 3,0 0,0 797:50 777:14494',
  ]) {
    const row = parseLine(text, 90);
    assert.ok(row, text);
    assert.equal(row.officeInput, '797:50', text);
    assert.equal(row.homeInput, '777:14', text);
    assert.equal(row.ratio, 49.4, text);
    assert.equal(row.freeLeave, 0, text);
  }
});

test('Ein fehlendes Prozenttrennzeichen benötigt eine passende Stundenrechnung', () => {
  assert.equal(parseLine('797:50 777:14 999'), null);
  assert.equal(parseLine('797:50 777:14 495'), null);
  assert.equal(parseLine('797:80 777:14 494'), null);
  assert.equal(parseLine('800 600 429').ratio, 42.9);
  assert.equal(parseLine('797.50 777.14 49.4').officeInput, '797.5');
});
