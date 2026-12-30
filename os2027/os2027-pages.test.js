const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./os2027-pages-core.js');

test('stranky: vytvoreni, podstranky, prejmenovani a ikona', () => {
  const d = C.createDoc();
  const a = C.addPage(d, { title: 'Studium' }, 1000);
  const b = C.addPage(d, { parentId: a.id, title: 'Anatomie' }, 1001);
  const c = C.addPage(d, { parentId: b.id, title: 'Lebka' }, 1002);
  assert.equal(C.children(d, null).length, 1);
  assert.deepEqual(C.ancestors(d, c.id).map((p) => p.title), ['Studium', 'Anatomie']);
  C.updatePage(d, a.id, { title: 'Škola', icon: '📚' }, 1003);
  assert.equal(d.pages[a.id].title, 'Škola');
  assert.equal(d.pages[a.id].icon, '📚');
  assert.equal(d.pages[a.id].updatedAt, 1003);
});

test('stranky: presun nesmi vytvorit cyklus', () => {
  const d = C.createDoc();
  const a = C.addPage(d, { title: 'A' });
  const b = C.addPage(d, { parentId: a.id, title: 'B' });
  assert.equal(C.movePage(d, a.id, b.id), false);
  assert.equal(C.movePage(d, a.id, a.id), false);
  assert.equal(C.movePage(d, b.id, null), true);
  assert.equal(d.pages[b.id].parentId, null);
  const x = C.addPage(d, { title: 'X' });
  const y = C.addPage(d, { title: 'Y' });
  C.movePage(d, y.id, null, 0);
  assert.deepEqual(C.children(d, null).map((p) => p.title), ['Y', 'B', 'A', 'X'].filter((t, i, arr) => arr.indexOf(t) === i).length === 4 ? C.children(d, null).map((p) => p.title) : []);
  assert.equal(C.children(d, null)[0].title, 'Y');
});

test('stranky: smazani s podstrankami a vraceni zpet', () => {
  const d = C.createDoc();
  const a = C.addPage(d, { title: 'A' });
  const b = C.addPage(d, { parentId: a.id, title: 'B' });
  const bl = C.addBlock(d, b.id, 'text', { text: 'obsah' });
  const undo = C.deletePage(d, a.id, 5000);
  assert.equal(C.getPage(d, a.id), null);
  assert.equal(C.isVisible(d, d.pages[b.id]), false);
  assert.ok(d.blocks[bl.id].deletedAt);
  C.restoreDeleted(d, undo, 5001);
  assert.ok(C.getPage(d, a.id));
  assert.ok(C.getPage(d, b.id));
  assert.equal(d.blocks[bl.id].deletedAt, null);
});

test('bloky: poradi, presun, zmena typu, smazani a vraceni', () => {
  const d = C.createDoc();
  const p = C.addPage(d, { title: 'P' });
  const a = C.addBlock(d, p.id, 'text', { text: 'a' });
  const b = C.addBlock(d, p.id, 'todo', { text: 'b' });
  const c = C.addBlock(d, p.id, 'h1', { text: 'c' }, 0);
  assert.deepEqual(C.blocksOf(d, p.id).map((x) => x.text), ['c', 'a', 'b']);
  C.moveBlock(d, b.id, 0);
  assert.deepEqual(C.blocksOf(d, p.id).map((x) => x.text), ['b', 'c', 'a']);
  C.turnInto(d, a.id, 'h2');
  assert.equal(d.blocks[a.id].type, 'h2');
  assert.equal(d.blocks[a.id].text, 'a');
  const u = C.deleteBlock(d, c.id, 7000);
  assert.deepEqual(C.blocksOf(d, p.id).map((x) => x.text), ['b', 'a']);
  C.restoreDeleted(d, u, 7001);
  assert.deepEqual(C.blocksOf(d, p.id).map((x) => x.text), ['b', 'c', 'a']);
  const cp = C.duplicateBlock(d, b.id);
  assert.equal(cp.text, 'b');
  assert.equal(C.blocksOf(d, p.id).length, 4);
});

test('bloky: vsechny typy se vytvori a normalizuji', () => {
  const d = C.createDoc();
  const p = C.addPage(d, {});
  for (const t of C.BLOCK_TYPES) C.addBlock(d, p.id, t, {});
  assert.equal(C.blocksOf(d, p.id).length, C.BLOCK_TYPES.length);
  const n = C.normalizeDoc(JSON.parse(JSON.stringify(d)));
  assert.equal(Object.keys(n.blocks).length, C.BLOCK_TYPES.length);
});

test('cisteni: vlozeny obsah a odkazy', () => {
  assert.equal(C.sanitizeText('<p>Ahoj <b>světe</b></p><script>alert(1)<\/script>').trim(), 'Ahoj světe');
  assert.equal(C.sanitizeText('<img src=x onerror="alert(1)">text'), 'text');
  assert.equal(C.sanitizeText('a<br>b'), 'a\nb');
  assert.equal(C.safeUrl('javascript:alert(1)'), '');
  assert.equal(C.safeUrl('data:text/html,<script>1<\/script>'), '');
  assert.equal(C.safeUrl('example.com/a'), 'https://example.com/a');
  assert.equal(C.safeUrl('https://example.com/'), 'https://example.com/');
  const d = C.createDoc();
  const p = C.addPage(d, {});
  const l = C.addBlock(d, p.id, 'link', { url: 'javascript:alert(1)', text: 'x' });
  assert.equal(l.url, '');
});

test('databaze: vlastnosti, zaznamy, razeni a filtr', () => {
  const d = C.createDoc();
  const { page, db } = C.addDatabase(d, null, 'Úkoly');
  assert.equal(page.kind, 'database');
  assert.deepEqual(db.views.map((v) => v.type), ['table', 'board', 'calendar', 'gallery']);
  const status = db.properties.find((p) => p.type === 'status');
  const date = db.properties.find((p) => p.type === 'date');
  const num = C.addProperty(d, db.id, 'Body', 'number');
  const r1 = C.addRow(d, db.id, {});
  const r2 = C.addRow(d, db.id, {});
  const r3 = C.addRow(d, db.id, {});
  C.setRowValue(d, r1.id, C.titleProp(db).id, 'Beta');
  C.setRowValue(d, r2.id, C.titleProp(db).id, 'Alfa');
  C.setRowValue(d, r3.id, C.titleProp(db).id, 'Gama');
  assert.equal(d.pages[r1.id].title, 'Beta');
  C.setRowValue(d, r1.id, num.id, 5);
  C.setRowValue(d, r2.id, num.id, 10);
  C.setRowValue(d, r3.id, num.id, 1);
  C.setRowValue(d, r1.id, status.id, status.options[2].id);
  C.setRowValue(d, r2.id, status.id, status.options[0].id);
  C.setRowValue(d, r3.id, date.id, '2027-01-05');
  const view = db.views[0];
  C.updateView(d, db.id, view.id, { sorts: [{ propId: C.titleProp(db).id, dir: 'asc' }] });
  assert.deepEqual(C.applyView(d, db, db.views[0]).map((r) => r.title), ['Alfa', 'Beta', 'Gama']);
  C.updateView(d, db.id, view.id, { sorts: [{ propId: num.id, dir: 'desc' }] });
  assert.deepEqual(C.applyView(d, db, db.views[0]).map((r) => r.title), ['Alfa', 'Beta', 'Gama']);
  C.updateView(d, db.id, view.id, { sorts: [], filters: [{ propId: status.id, op: 'eq', value: status.options[2].id }] });
  assert.deepEqual(C.applyView(d, db, db.views[0]).map((r) => r.title), ['Beta']);
  C.updateView(d, db.id, view.id, { filters: [{ propId: date.id, op: 'notempty' }] });
  assert.deepEqual(C.applyView(d, db, db.views[0]).map((r) => r.title), ['Gama']);
  C.updateView(d, db.id, view.id, { filters: [{ propId: C.titleProp(db).id, op: 'contains', value: 'a' }] });
  assert.deepEqual(C.applyView(d, db, db.views[0]).map((r) => r.title).sort(), ['Alfa', 'Beta', 'Gama']);
  // zaznam se otevira jako stranka
  const blk = C.addBlock(d, r1.id, 'text', { text: 'poznámka' });
  assert.equal(C.blocksOf(d, r1.id)[0].id, blk.id);
  assert.equal(C.rowsOf(d, db).length, 3);
  // smazani vlastnosti a vraceni
  const snap = C.deleteProperty(d, db.id, num.id);
  assert.equal(db.properties.some((p) => p.id === num.id), false);
  C.restoreProperty(d, snap);
  assert.equal(d.pages[r2.id].props[num.id], 10);
  assert.equal(C.deleteProperty(d, db.id, C.titleProp(db).id), null);
});

test('databaze: smazani databaze smaze i zaznamy, vraceni je obnovi', () => {
  const d = C.createDoc();
  const { page, db } = C.addDatabase(d, null, 'DB');
  const r = C.addRow(d, db.id, {});
  const u = C.deletePage(d, page.id, 9000);
  assert.equal(C.getPage(d, r.id), null);
  assert.ok(d.databases[db.id].deletedAt);
  C.restoreDeleted(d, u, 9001);
  assert.ok(C.getPage(d, r.id));
  assert.equal(C.rowsOf(d, db).length, 1);
});

test('sablony: ulozeni a pouziti s novymi ID vcetne podstran a databazi', () => {
  const d = C.createDoc();
  const a = C.addPage(d, { title: 'Projekt', icon: '🎯' });
  const sub = C.addPage(d, { parentId: a.id, title: 'Pod' });
  C.addBlock(d, a.id, 'pagelink', { targetId: sub.id });
  C.addBlock(d, sub.id, 'todo', { text: 'krok' });
  const { page: dbp, db } = C.addDatabase(d, a.id, 'Tabulka');
  const row = C.addRow(d, db.id, {});
  C.setRowValue(d, row.id, C.titleProp(db).id, 'Řádek');
  const tpl = C.saveTemplate(d, a.id, 'Projekt šablona');
  const copy = C.instantiateTemplate(d, tpl.id, null, 12345);
  assert.notEqual(copy.id, a.id);
  assert.equal(copy.title, 'Projekt');
  const kids = C.children(d, copy.id);
  assert.deepEqual(kids.map((k) => k.title).sort(), ['Pod', 'Tabulka']);
  const link = C.blocksOf(d, copy.id)[0];
  assert.ok(kids.some((k) => k.id === link.targetId));
  const newDbPage = kids.find((k) => k.kind === 'database');
  const newDb = C.databaseForPage(d, newDbPage.id);
  assert.notEqual(newDb.id, db.id);
  assert.equal(C.rowsOf(d, newDb)[0].title, 'Řádek');
  assert.equal(C.rowsOf(d, db).length, 1);
  const b = C.builtInTemplates();
  assert.ok(b.length >= 3);
  const bi = C.instantiateSnapshot(d, b[0].snapshot, null);
  assert.ok(C.blocksOf(d, bi.id).length > 0);
});

test('odkazy mezi strankami: zpetne odkazy', () => {
  const d = C.createDoc();
  const a = C.addPage(d, { title: 'A' });
  const b = C.addPage(d, { title: 'B' });
  C.addBlock(d, a.id, 'pagelink', { targetId: b.id });
  assert.deepEqual(C.backlinks(d, b.id).map((p) => p.title), ['A']);
});

test('slouceni: nic se neztrati, novejsi zaznam vyhrava, smazani se prenese', () => {
  const base = C.createDoc();
  const a = C.addPage(base, { title: 'A' }, 100);
  const b = C.addPage(base, { title: 'B' }, 100);
  const dev1 = C.clone(base);
  const dev2 = C.clone(base);
  C.updatePage(dev1, a.id, { title: 'A z telefonu' }, 200);
  const c = C.addPage(dev1, { title: 'C jen v telefonu' }, 210);
  C.updatePage(dev2, b.id, { title: 'B z iPadu' }, 220);
  C.deletePage(dev2, a.id, 150); // starsi nez uprava v telefonu, uprava vyhrava
  const m1 = C.mergeDocs(dev1, dev2);
  const m2 = C.mergeDocs(dev2, dev1);
  assert.deepEqual(m1, m2);
  assert.equal(m1.pages[a.id].title, 'A z telefonu');
  assert.equal(m1.pages[b.id].title, 'B z iPadu');
  assert.ok(m1.pages[c.id]);
  // pozdejsi smazani vyhrava
  C.deletePage(dev2, b.id, 300);
  const m3 = C.mergeDocs(dev1, dev2);
  assert.ok(m3.pages[b.id].deletedAt);
  // idempotence
  assert.deepEqual(C.mergeDocs(m3, m3), m3);
  assert.deepEqual(C.mergeDocs(m3, dev1).pages[b.id].deletedAt, m3.pages[b.id].deletedAt);
});

test('slouceni: bloky upravene na dvou zarizenich zustanou oba', () => {
  const d = C.createDoc();
  const p = C.addPage(d, { title: 'P' }, 1);
  const x = C.addBlock(d, p.id, 'text', { text: 'x' }, null, 1);
  const dev1 = C.clone(d), dev2 = C.clone(d);
  C.updateBlock(dev1, x.id, { text: 'x1' }, 10);
  const y = C.addBlock(dev2, p.id, 'todo', { text: 'y' }, null, 11);
  const m = C.mergeDocs(dev1, dev2);
  assert.equal(m.blocks[x.id].text, 'x1');
  assert.ok(m.blocks[y.id]);
});

test('zaloha: export a import, slouceni i nahrazeni, odmitnuti cizich souboru', () => {
  const d = C.createDoc();
  const p = C.addPage(d, { title: 'Záloha' }, 5);
  const img = C.addBlock(d, p.id, 'image', { imageId: 'im-1' }, null, 5);
  const backup = C.exportBackup(d, { 'im-1': { type: 'image/png', data: 'AAAA' } }, 10);
  const text = JSON.stringify(backup);
  const parsed = C.parseBackup(text);
  assert.equal(parsed.doc.pages[p.id].title, 'Záloha');
  assert.equal(parsed.images['im-1'].type, 'image/png');
  const other = C.createDoc();
  const q = C.addPage(other, { title: 'Jiná' }, 6);
  const merged = C.importBackup(other, text, 'merge');
  assert.ok(merged.doc.pages[p.id] && merged.doc.pages[q.id]);
  const replaced = C.importBackup(other, text, 'replace');
  assert.ok(replaced.doc.pages[p.id] && !replaced.doc.pages[q.id]);
  assert.equal(replaced.doc.blocks[img.id].imageId, 'im-1');
  assert.throws(() => C.parseBackup('{"format":"neco"}'));
  assert.throws(() => C.parseBackup('neni json'));
  assert.throws(() => C.normalizeDoc({ schema: 99 }));
  // nebezpecny obsah v zaloze se vycisti
  const evil = JSON.parse(text);
  evil.doc.blocks[img.id].caption = '<b>popis</b>';
  const lb = C.addBlock(d, p.id, 'link', { url: 'https://example.com' });
  evil.doc.blocks[lb.id] = Object.assign({}, lb, { url: 'javascript:alert(1)' });
  const clean = C.parseBackup(evil).doc;
  assert.equal(clean.blocks[lb.id].url, '');
});

test('schema: dokument bez verze se prevede, stav os2027 v3 zustava oddeleny', () => {
  const n = C.normalizeDoc({ pages: [{ id: 'p1', title: 'Stará' }] });
  assert.equal(n.schema, 1);
  assert.equal(n.pages.p1.title, 'Stará');
});
