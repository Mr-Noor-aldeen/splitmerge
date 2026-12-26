/* Run with: node test.js */
const assert = require('assert');
const S = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

test('splits on a comma', () => {
  assert.deepStrictEqual(S.splitValue('Ana,Ruiz,Spain', { delimiter: 'comma' }), ['Ana', 'Ruiz', 'Spain']);
});

test('splits on a semicolon', () => {
  assert.deepStrictEqual(S.splitValue('Ana;Ruiz', { delimiter: 'semicolon' }), ['Ana', 'Ruiz']);
});

test('splits on runs of spaces without leaving empty pieces', () => {
  assert.deepStrictEqual(S.splitValue('Ana   Ruiz  Spain', { delimiter: 'space' }), ['Ana', 'Ruiz', 'Spain']);
});

test('splits on a custom character', () => {
  assert.deepStrictEqual(S.splitValue('a|b|c', { delimiter: '|' }), ['a', 'b', 'c']);
});

test('trims each piece', () => {
  assert.deepStrictEqual(S.splitValue(' Ana , Ruiz ', { delimiter: 'comma' }), ['Ana', 'Ruiz']);
});

test('can keep the pieces untrimmed', () => {
  assert.deepStrictEqual(S.splitValue(' a , b ', { delimiter: 'comma', trim: false }), [' a ', ' b ']);
});

test('keeps the rest together when a limit is set', () => {
  assert.deepStrictEqual(S.splitValue('a,b,c,d', { delimiter: 'comma', maxPieces: 2 }), ['a', 'b,c,d']);
});

test('returns nothing for an empty value', () => {
  assert.deepStrictEqual(S.splitValue('', { delimiter: 'comma' }), []);
});

test('adds the new columns next to the original and keeps every row', () => {
  const rows = [['name', 'age'], ['Ana Ruiz', '34'], ['Ben', '41']];
  const out = S.splitColumn(rows, 0, { delimiter: 'space' });
  assert.deepStrictEqual(out.rows[0], ['name', 'name 1', 'name 2', 'age']);
  assert.deepStrictEqual(out.rows[1], ['Ana Ruiz', 'Ana', 'Ruiz', '34']);
  assert.deepStrictEqual(out.rows[2], ['Ben', 'Ben', '', '41']);
});

test('can replace the original column instead of adding to it', () => {
  const rows = [['name', 'age'], ['Ana Ruiz', '34']];
  const out = S.splitColumn(rows, 0, { delimiter: 'space', dropOriginal: true });
  assert.deepStrictEqual(out.rows[0], ['name 1', 'name 2', 'age']);
  assert.deepStrictEqual(out.rows[1], ['Ana', 'Ruiz', '34']);
});

test('widens to the longest value in the column', () => {
  const rows = [['address'], ['1 Main Street, Flat 2, Lisbon']];
  const out = S.splitColumn(rows, 0, { delimiter: 'comma' });
  assert.strictEqual(out.width, 3);
  assert.strictEqual(out.rows[0].length, 4);
});

test('joins two columns with a space', () => {
  const rows = [['first', 'last'], ['Ana', 'Ruiz']];
  const out = S.mergeColumns(rows, [0, 1], { separator: ' ' });
  assert.deepStrictEqual(out.rows[0], ['first', 'last', 'first + last']);
  assert.deepStrictEqual(out.rows[1], ['Ana', 'Ruiz', 'Ana Ruiz']);
});

test('joins with a custom separator', () => {
  const rows = [['a', 'b'], ['1', '2']];
  const out = S.mergeColumns(rows, [0, 1], { separator: ' / ' });
  assert.strictEqual(out.rows[1][2], '1 / 2');
});

test('skips empty values when joining', () => {
  const rows = [['street', 'city'], ['Main Street', '']];
  const out = S.mergeColumns(rows, [0, 1], { separator: ', ' });
  assert.strictEqual(out.rows[1][2], 'Main Street');
});

test('can keep the gaps when asked', () => {
  const rows = [['street', 'city'], ['Main Street', '']];
  const out = S.mergeColumns(rows, [0, 1], { separator: ', ', skipEmpty: false });
  assert.strictEqual(out.rows[1][2], 'Main Street, ');
});

test('names the joined column after the ones it joins', () => {
  const rows = [['first', 'last'], ['Ana', 'Ruiz']];
  const out = S.mergeColumns(rows, [0, 1], {});
  assert.strictEqual(out.label, 'first + last');
});

test('handles a row shorter than the header', () => {
  const rows = [['a', 'b', 'c'], ['1']];
  const out = S.mergeColumns(rows, [0, 1], { separator: '-' });
  assert.strictEqual(out.rows[1][3], '1');
});

test('reads header names and fills the unnamed ones', () => {
  assert.deepStrictEqual(S.headerNames([['id', '', 'x']]), ['id', 'column 2', 'x']);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = S.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = S.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
