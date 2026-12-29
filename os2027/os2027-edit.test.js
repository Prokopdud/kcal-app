const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require('./os2027-edit-core.js');

const SRC = {
  exams: [{ id: 'x1', date: 'Po 1. 2.', title: 'Zkouška A' }, { id: 'x2', date: 'Út 2. 2.', title: 'Zkouška B' }],
  pages: [{ title: 'Odkaz A', cat: 'Kvízy', url: 'https://example.com/a' }, { title: 'Odkaz B', cat: 'Plán', url: 'https://example.com/b' }],
};
function state() {
  return {
    habits: [{ id: 'h1', title: 'Návyk A', targetPerWeek: 7, xp: 10, paused: false, days: [1, 1, 0, 0, 0, 0, 0], history: { '2027-01-04': [1, 0, 0, 0, 0, 0, 0] } }],
    top3: [{ id: 't1', title: 'Úkol A', tag: 'X', done: false }, { id: 't2', title: 'Úkol B', tag: 'Y', done: false }],
    goals2027: [{ id: 'g1', title: 'Cíl A', current: 1, target: 10, unit: 'x', step: 1 }],
    milestones: [{ id: 'm1', title: 'Milník A', date: '2027-02-01', readiness: 10 }],
    planner: [{ id: 'p1', title: 'Plán A', time: '', fixed: false, minEnergy: 10, areaId: 'a1', duration: '10 min' }],
    areas: [{ id: 'a1', label: 'Oblast A', shortLabel: 'A', level: 1, nextGoal: '', skills: [{ id: 's1', text: 'Dovednost A', mastery: 0 }] },
      { id: 'a2', label: 'Oblast B', shortLabel: 'B', level: 1, nextGoal: '', skills: [] }],
    selectedArea: 'a1',
    dailyGoals: [{ id: 'd1', title: 'Denní A', category: 'Kreativní', note: '', doneDate: '' }],
    readingItems: [{ id: 'r1', title: 'Kniha A', author: '', current: 0, total: 100, unit: 'str.', step: 10 }],
    dailyReviews: { '2027-01-05': { datum: '2027-01-05', spanek: 8, nalada: 7, energie: 7, stres: 3, kroky: 100, kcal: 100, ankiCards: 0, trenink: 0, anki: false, trava: 0, poznamka: '' } },
    doneExams: [], donePlanner: [],
  };
}
const reload = (st) => JSON.parse(JSON.stringify(st));

test('kazdy seznam umi pridat, upravit, smazat a vratit zpet', () => {
  for (const kind of Object.keys(C.LISTS)) {
    const st = state();
    const ctx = kind === 'skills' ? 'a1' : null;
    const def = C.LISTS[kind];
    const v = C.formValues(st, kind, null, ctx, SRC);
    for (const f of def.fields(st)) {
      if (f.type === 'url') v[f.key] = 'https://example.com/c';
      else if (f.type === 'date') v[f.key] = '2027-03-03';
      else if (f.type === 'text' && !v[f.key]) v[f.key] = 'Test';
    }
    const before = C.store(st, kind, ctx, SRC).list().length;
    const added = C.saveItem(st, kind, null, v, ctx, SRC);
    assert.ok(added.ok, kind + ' ' + added.error);
    assert.equal(C.store(st, kind, ctx, SRC).list().length, before + 1, kind);
    const ev = C.formValues(st, kind, added.id, ctx, SRC);
    const key = kind === 'reviews' ? 'poznamka' : def.nameKey;
    ev[key] = 'Změna';
    assert.ok(C.saveItem(st, kind, added.id, ev, ctx, SRC).ok, kind);
    assert.equal(C.find(st, kind, added.id, ctx, SRC)[key], 'Změna', kind);
    const del = C.deleteItem(st, kind, added.id, ctx, SRC);
    assert.ok(del.ok, kind);
    assert.equal(C.find(st, kind, added.id, ctx, SRC), null, kind);
    del.undo(st);
    assert.ok(C.find(st, kind, added.id, ctx, SRC), kind);
  }
});

test('smazana vychozi polozka se po nacteni nevrati', () => {
  const store = new Map();
  const window = {};
  const ctx = { window, console, setTimeout, clearTimeout, localStorage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) } };
  const load = () => { vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'os2027-data.js'), 'utf8'), ctx); return window.OS2027Data; };
  let api = load();
  const src = { exams: api.EXAM_SCHEDULE, pages: api.EXISTING_PAGES };
  const goal = api.state.goals2027[0].id;
  const exam = api.EXAM_SCHEDULE[0].id;
  C.deleteItem(api.state, 'goals2027', goal);
  C.deleteItem(api.state, 'exams', exam, null, src);
  api.state.top3.slice().forEach((t) => C.deleteItem(api.state, 'top3', t.id));
  C.ensureBlocks(api.state);
  C.removeBlock(api.state, 'daily');
  api.save();
  api = load();
  C.ensureBlocks(api.state);
  assert.ok(!api.state.goals2027.some((g) => g.id === goal));
  assert.ok(!C.exams(api.state, api.EXAM_SCHEDULE).some((x) => x.id === exam));
  assert.equal(api.state.top3.length, 0);
  assert.ok(!C.visibleBlocks(api.state).includes('daily'));
});

test('uprava vychozi zkousky zachova nove vychozi polozky', () => {
  const st = state();
  C.saveItem(st, 'exams', 'x1', { title: 'Upraveno', date: 'St 3. 2.', done: true }, null, SRC);
  const next = SRC.exams.concat({ id: 'x3', date: 'Čt 4. 2.', title: 'Zkouška C' });
  const list = C.exams(reload(st), next);
  assert.equal(list.length, 3);
  assert.equal(list[0].title, 'Upraveno');
  assert.deepEqual(st.doneExams, ['x1']);
});

test('smazany navyk si ponecha historii', () => {
  const st = state();
  const del = C.deleteItem(st, 'habits', 'h1');
  assert.equal(st.habits.length, 0);
  assert.deepEqual(st.habitArchive[0].days, [1, 1, 0, 0, 0, 0, 0]);
  assert.ok(st.habitArchive[0].history['2027-01-04']);
  assert.equal(C.habitsWithArchive(st).length, 1);
  del.undo(st);
  assert.equal(st.habits.length, 1);
  assert.equal(st.habitArchive.length, 0);
  C.deleteItem(st, 'habits', 'h1');
  assert.ok(C.restoreHabit(st, 'h1'));
  assert.equal(st.habits[0].deletedAt, undefined);
  assert.equal(C.togglePause(st, 'h1'), true);
});

test('uprava zachova ostatni pole a validuje vstup', () => {
  const st = state();
  C.saveItem(st, 'habits', 'h1', { title: 'Nový', minLabel: '', targetPerWeek: '12', xp: '5', paused: false });
  assert.equal(st.habits[0].targetPerWeek, 7);
  assert.deepEqual(st.habits[0].days, [1, 1, 0, 0, 0, 0, 0]);
  assert.equal(C.saveItem(st, 'top3', null, { title: '  ' }).ok, false);
  assert.equal(C.saveItem(st, 'pages', null, { title: 'A', cat: 'Plán', url: 'javascript:alert(1)' }, null, SRC).ok, false);
  C.saveItem(st, 'goals2027', 'g1', { title: 'Cíl', current: '2,5', target: '10', unit: 'km', step: '0,5' });
  assert.equal(st.goals2027[0].current, 2.5);
  const p = C.saveItem(st, 'planner', null, { title: 'P', time: '', duration: '', minEnergy: 20, areaId: 'a2', fixed: false, done: false });
  assert.equal(C.find(st, 'planner', p.id).areaId, 'a2');
});

test('oblasti a dovednosti', () => {
  const st = state();
  C.saveItem(st, 'skills', 's1', { text: 'Dovednost A', mastery: '2', areaId: 'a2' }, 'a1');
  assert.equal(st.areas[0].skills.length, 0);
  assert.equal(st.areas[1].skills[0].mastery, 2);
  const del = C.deleteItem(st, 'areas', 'a1');
  assert.equal(st.selectedArea, 'a2');
  assert.equal(C.deleteItem(st, 'areas', 'a2').ok, false);
  del.undo(st);
  assert.equal(st.selectedArea, 'a1');
  assert.equal(st.areas[0].id, 'a1');
});

test('razeni polozek v podmnozine', () => {
  assert.deepEqual(C.moveInSubset(['a', 'x', 'b', 'c'], ['a', 'b', 'c'], 'c', 0), ['c', 'x', 'a', 'b']);
  const st = state();
  assert.ok(C.reorderItem(st, 'top3', 't2', 0));
  assert.equal(st.top3[0].id, 't2');
  assert.ok(C.reorderItem(st, 'exams', 'x2', 0, null, null, SRC));
  assert.equal(C.exams(st, SRC.exams)[0].id, 'x2');
});

test('rozpoznani gesta', () => {
  assert.equal(C.gestureAxis(4, 3), null);
  assert.equal(C.gestureAxis(5, 30), 'y');
  assert.equal(C.gestureAxis(20, 18), 'y');
  assert.equal(C.gestureAxis(-30, 5), 'x');
  assert.equal(C.swipeOutcome(-20, 340, 96, 96, 0), 'close');
  assert.equal(C.swipeOutcome(-90, 340, 96, 96, 0), 'open-left');
  assert.equal(C.swipeOutcome(-260, 340, 96, 96, 0), 'delete');
  assert.equal(C.swipeOutcome(80, 340, 96, 96, 0), 'open-right');
  assert.equal(C.swipeOffset(-500, 340, 96), -340);
  assert.ok(C.swipeOffset(200, 340, 96) < 130);
});

test('widgety na Prehledu', () => {
  const st = { blockOrder: ['morning', 'goals', 'now'], hiddenBlocks: [] };
  assert.ok(C.ensureBlocks(st));
  assert.ok(!C.ensureBlocks(st));
  assert.deepEqual(st.blockOrder, ['morning', 'goals', 'daily', 'reading', 'now']);
  const undo = C.removeBlock(st, 'goals');
  C.moveBlock(st, 'daily', 0);
  assert.deepEqual(C.visibleBlocks(st), ['daily', 'morning', 'reading', 'now']);
  assert.ok(C.galleryBlocks(st).some((b) => b.id === 'goals'));
  undo(st);
  assert.ok(C.visibleBlocks(st).includes('goals'));
  C.addBlock(st, 'matrix');
  assert.ok(C.visibleBlocks(st).includes('matrix'));
  C.setSize(st, 'blockSizes', 'matrix', 'l');
  assert.equal(st.blockSizes.matrix, 'l');
  const w = C.saveCustomWidget(st, null, { kind: 'counter', title: 'Počítadlo', value: 1, target: 5, step: 1, unit: 'x' });
  assert.ok(C.visibleBlocks(st).includes(w.id));
  assert.equal(C.blockInfo(st, w.id).label, 'Počítadlo');
  C.moveMini(st, 'read', 0);
  assert.equal(C.visibleMinis(st)[0], 'read');
  const u2 = C.removeMini(st, 'water');
  assert.ok(!C.visibleMinis(reload(st)).includes('water'));
  u2(st);
  assert.ok(C.visibleMinis(st).includes('water'));
});

test('texty bez dlouhych pomlcek', () => {
  for (const f of ['os2027-edit-core.js', 'os2027-edit.js', 'os2027-edit.css']) {
    assert.ok(!fs.readFileSync(path.join(__dirname, f), 'utf8').includes('\u2014'), f);
  }
});

test('vstupni pole maji aspon 16 px a priblizeni prsty zustava povolene', () => {
  const root = path.join(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.match(css, /input, select, textarea[^{]*\{ font-size: max\(16px, 1rem\) !important; \}/);
  assert.match(css, /html, body \{ touch-action: manipulation; \}/);
  const os = fs.readFileSync(path.join(__dirname, 'os2027.css'), 'utf8');
  assert.match(os, /\.os-input, \.os-textarea \{\s*font-size: max\(16px, 1rem\);/);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const vp = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.ok(!/maximum-scale|user-scalable/.test(vp));
});
