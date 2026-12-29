const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const rs = require('./review-sync.js');
const C = require('../os2027/os2027-link-core.js');

const NOTE = [
  '---', 'typ: denni-review', 'datum: 2030-01-10', 'tags:', '  - test', 'spanek: 7,5 # noc', 'trenink: 0',
  'nalada: 6', 'energie:', 'kroky: "4000"', 'anki: true (20 karet)', '---', '',
  '# Úvod', 'Jiný obsah.', '', '## 📝 Poznámka ke dni', 'Původní text.', '', '## Další', 'Zůstane.', '',
].join('\n');

test('cteni review', () => {
  assert.deepEqual(rs.readReview(NOTE), { spanek: 7.5, trenink: 0, nalada: 6, kroky: 4000, anki: true, ankiCards: 20, poznamka: 'Původní text.' });
  assert.equal(rs.readReview('bez frontmatteru'), null);
});

test('zapis meni jen dotcena pole', () => {
  const r = rs.writeReview(NOTE, { spanek: 8.25, energie: 7, kroky: 5000, stres: 3, poznamka: 'Nový text.' });
  const expected = NOTE.replace('spanek: 7,5 # noc', 'spanek: 8,25 # noc').replace('energie:', 'energie: 7')
    .replace('kroky: "4000"', 'kroky: "5000"').replace('anki: true (20 karet)\n---', 'anki: true (20 karet)\nstres: 3\n---')
    .replace('Původní text.', 'Nový text.');
  assert.equal(r.text, expected);
});

test('CRLF a opakovany zapis', () => {
  const crlf = NOTE.replace(/\n/g, '\r\n');
  const a = rs.writeReview(crlf, { nalada: 8 }).text;
  assert.equal(a, crlf.replace('nalada: 6', 'nalada: 8'));
  assert.equal(rs.writeReview(a, { nalada: 8 }).text, a);
});

test('nebezpecne zapisy se preskoci', () => {
  const block = '---\nnalada: |\n  text\n---\n';
  const r = rs.writeReview(block, { nalada: 5, poznamka: 'x' });
  assert.equal(r.text, block);
  assert.deepEqual(r.skipped, ['nalada', 'poznamka']);
  assert.deepEqual(rs.writeReview(NOTE, { poznamka: '## nadpis' }).skipped, ['poznamka']);
});

test('pravidla konfliktu jsou stejna jako v aplikaci', () => {
  const vals = [4, 5];
  for (const a of vals) for (const b of vals) for (const base of [null, 4, 5]) for (const res of [null, { source: 'app', at: '2030-01-10T12:00:00Z' }]) {
    const list = [
      { source: 'obsidian', value: a, at: '2030-01-10T08:00:00Z', base: null },
      { source: 'app', value: b, at: '2030-01-10T09:00:00Z', base },
      { source: 'health', value: 3, at: '2030-01-10T10:00:00Z', base: null },
    ];
    const x = C.resolveField('nalada', list, res);
    const y = rs.resolve('nalada', list, res);
    assert.equal(y.value, x.value);
    assert.equal(y.conflict, Boolean(x.conflict));
  }
});

test('zpetny zapis respektuje konflikt a automaticke hodnoty', () => {
  const remote = [
    { field: 'nalada', source: 'obsidian', value: 6, at: '2030-01-10T08:00:00Z', base: null },
    { field: 'nalada', source: 'app', value: 8, at: '2030-01-10T09:00:00Z', base: 6 },
    { field: 'kroky', source: 'health', value: 9000, at: '2030-01-10T09:00:00Z', base: null },
  ];
  assert.deepEqual(rs.incoming({ nalada: 6 }, { nalada: 6 }, remote, {}).changes, { nalada: 8 });
  assert.deepEqual(rs.incoming({ nalada: 6, kroky: 100 }, { nalada: 6, kroky: 100 }, remote, {}, { auto: true }).changes, { nalada: 8 });
  assert.deepEqual(rs.incoming({ nalada: 6 }, { nalada: 6 }, remote, {}, { auto: true }).changes, { nalada: 8, kroky: 9000 });
  const c = rs.incoming({ nalada: 6 }, { nalada: 6 }, [remote[0], Object.assign({}, remote[1], { base: 2 })], {});
  assert.deepEqual(c.changes, {});
  assert.deepEqual(c.conflicts, ['nalada']);
});

test('plugin: obousmerna synchronizace nad testovacim vaultem', async () => {
  global.window = { setInterval: () => 0 };
  const day = new Date().toISOString().slice(0, 10);
  const file = { path: 'D/' + day + '.md', name: day + '.md', extension: 'md', parent: { path: 'D' }, stat: { mtime: Date.now() - 60000 } };
  let content = '---\nnalada: 6\n---\n\n## 📝 Poznámka ke dni\n\n';
  const db = { link_observations: [], link_resolutions: [], link_sources: [] };
  const requestUrl = async (o) => {
    const table = o.url.split('/rest/v1/')[1].split('?')[0];
    if (o.method === 'POST') {
      for (const r of JSON.parse(o.body)) {
        const i = db[table].findIndex((x) => x.day === r.day && x.field === r.field && x.source === r.source);
        if (i >= 0) db[table][i] = r; else db[table].push(r);
      }
      return { status: 201, text: '' };
    }
    return { status: 200, text: '[]', json: db[table].map((x) => Object.assign({}, x)) };
  };
  const plugin = {
    settings: { dailyFolder: 'D', supabaseUrl: 'https://p.test', publishableKey: 'k', userId: 'u1', refreshToken: 'r', reviewWriteback: true },
    access: async () => 'tok', saveSettings: async () => {}, addCommand() {}, registerInterval() {}, registerEvent() {},
    dayFromFile: (f) => f.name.slice(0, 10),
    app: { workspace: { onLayoutReady() {} }, vault: { getMarkdownFiles: () => [file], read: async () => content, process: async (_f, fn) => { content = fn(content); }, on() {} } },
  };
  const sync = require('./review-sync-plugin.js').install(plugin, { Notice: class {}, requestUrl });
  await sync.sync(false);
  assert.equal(db.link_observations[0].value, 6);
  db.link_observations.push({ day, field: 'nalada', source: 'app', value: 9, base_value: 6, observed_at: new Date().toISOString() });
  await sync.sync(false);
  assert.match(content, /nalada: 9/);
  await sync.sync(false);
  assert.equal(db.link_observations.find((o) => o.source === 'obsidian').value, 6);
  content = content.replace('nalada: 9', 'nalada: 7');
  file.stat.mtime = Date.now() + 1000;
  await sync.sync(false);
  const mine = db.link_observations.find((o) => o.source === 'obsidian');
  assert.equal(mine.value, 7);
  assert.equal(mine.base_value, 9);
  assert.match(content, /nalada: 7/);
});

test('sestaveny plugin odpovida zdrojum', () => {
  const bundle = fs.readFileSync(path.join(__dirname, 'bundle', 'main.js'), 'utf8');
  for (const m of ['parse.js', 'review-sync.js', 'review-sync-plugin.js', 'main.js']) {
    assert.ok(bundle.includes(fs.readFileSync(path.join(__dirname, m), 'utf8').replace(/\u2014/g, '-')), m);
  }
});
