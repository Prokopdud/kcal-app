const assert = require('assert');
const parse = require('./parse.js');

const sample = [
  '---',
  'typ: denni-review',
  'datum: 2026-12-13',
  'spanek: "9"        # jinde i 7,5 nebo 9,5',
  'trenink: "0"',
  'nalada: "4"',
  'energie: "6"',
  'stres: "6"',
  'kroky: 8158',
  'kcal:',
  'anki: false',
  '---',
  '',
  'text poznámky se neposílá',
].join('\n');

const fm = parse.parseFrontmatter(sample);
assert.strictEqual(fm.spanek, '9');
assert.strictEqual(fm.energie, '6');
assert.strictEqual(fm.kroky, '8158');
assert.strictEqual(fm.anki, 'false');
assert.strictEqual(fm.kcal, '');
const fields = parse.fieldsFromFrontmatter(fm);
assert.strictEqual(fields.sleep_hours, 9);
assert.strictEqual(fields.energy, 6);
assert.strictEqual(fields.mood, 4);
assert.strictEqual(fields.stress, 6);
assert.strictEqual(fields.trained_manual, 0);
assert.strictEqual(fields.steps, 8158);

assert.strictEqual(parse.parseSleepHours('9,5'), 9.5);
assert.strictEqual(parse.parseSleepHours('9.5'), 9.5);
assert.strictEqual(parse.parseSleepHours('"9,5"'), 9.5);
assert.strictEqual(parse.parseSleepHours('9,30'), 9.3);
assert.strictEqual(parse.parseSleepHours(''), null);
assert.strictEqual(parse.parseSleepHours('25'), null);
assert.strictEqual(parse.parseSleepHours('9 h'), null);

const comma = parse.parseFrontmatter('---\nspanek: "9,5"\nenergie: "7"\n---\n');
assert.deepStrictEqual(parse.fieldsFromFrontmatter(comma), {
  sleep_hours: 9.5,
  energy: 7,
  mood: null,
  stress: null,
  trained_manual: null,
  steps: null,
});

assert.strictEqual(parse.parseFrontmatter('bez frontmatteru'), null);
console.log('parse ok');
