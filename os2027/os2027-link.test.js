const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./os2027-link-core.js');

const D = '2030-01-10';
const T = (h) => '2030-01-10T' + String(h).padStart(2, '0') + ':00:00.000Z';
function store(list) { const s = {}; list.forEach(([field, source, value, h, base, day]) => C.putObservation(s, { day: day || D, field, source, value, at: T(h), base })); return s; }

test('normalizace prijima desetinnou carku a odmita nesmysly', () => {
  assert.equal(C.normalize('spanek', '7,5'), 7.5);
  assert.equal(C.normalize('nalada', 11), null);
  assert.equal(C.normalize('trenink', true), 1);
  assert.equal(C.normalize('anki', '1'), true);
  assert.equal(C.normalize('kroky', ''), null);
});

test('zadne duplicity a starsi hodnota neprepise novejsi', () => {
  const s = store([['kroky', 'health', 5000, 10]]);
  assert.equal(C.putObservation(s, { day: D, field: 'kroky', source: 'health', value: 100, at: T(9) }), false);
  assert.equal(C.putObservation(s, { day: D, field: 'kroky', source: 'health', value: 5000, at: T(11) }), false);
  assert.equal(Object.keys(s).length, 1);
  assert.equal(C.buildDays(s)[D].fields.kroky.value, 5000);
});

test('rucni uprava vyhrava nad automatickou hodnotou', () => {
  const f = C.buildDays(store([['kroky', 'app', 4000, 8], ['kroky', 'health', 9000, 12]]))[D].fields.kroky;
  assert.equal(f.value, 4000);
  assert.equal(f.source, 'app');
  assert.equal(f.at, T(8));
  assert.equal(f.others[0].value, 9000);
});

test('navazujici uprava plati, soubezna je konflikt', () => {
  const seq = C.buildDays(store([['nalada', 'obsidian', 5, 8], ['nalada', 'app', 7, 9, 5]]));
  assert.equal(seq[D].fields.nalada.value, 7);
  assert.equal(C.conflicts(seq).length, 0);
  const s = store([['nalada', 'obsidian', 5, 8], ['nalada', 'app', 7, 9, 3]]);
  const days = C.buildDays(s);
  assert.equal(days[D].fields.nalada.value, 5);
  assert.equal(C.conflicts(days).length, 1);
  const res = C.buildDays(s, { [D + '|nalada']: { source: 'app', at: T(10) } });
  assert.equal(res[D].fields.nalada.value, 7);
  assert.equal(C.conflicts(res).length, 0);
});

test('ukladaji se jen zmenena nebo dotcena pole', () => {
  const e = C.manualEdits({ spanek: 8, kroky: 6000, nalada: 7 }, { spanek: 7, kroky: 6000, nalada: 7 }, { nalada: true });
  assert.deepEqual(e.map((x) => x.field), ['spanek', 'nalada']);
});

test('promitnuti do review neprepise cizi hodnotu', () => {
  const days = C.buildDays(store([['spanek', 'obsidian', 7, 8], ['nalada', 'obsidian', 6, 8], ['energie', 'obsidian', 6, 8], ['stres', 'obsidian', 3, 8]]));
  const st = { dailyReviews: {} };
  assert.equal(C.projectReviews(st, days).length, 0);
  assert.equal(st.dailyReviews[D].spanek, 7);
  const other = { dailyReviews: { [D]: { datum: D, spanek: 9 } } };
  const kept = C.projectReviews(other, days);
  assert.equal(other.dailyReviews[D].spanek, 9);
  assert.equal(kept[0].field, 'spanek');
  delete st.dailyReviews[D];
  C.projectReviews(st, days);
  assert.equal(st.dailyReviews[D], undefined);
  const partial = { dailyReviews: {} };
  C.projectReviews(partial, C.buildDays(store([['kroky', 'health', 100, 8]])));
  assert.deepEqual(partial.dailyReviews, {});
});

test('spanek meni energii a zkouska zveda studium', () => {
  const days = C.buildDays(store([['spanek', 'health', 5, 7]]));
  const st = { energy: 65, sleepGoal: 8, planner: [
    { id: 'a', title: 'Úklid', minEnergy: 20, areaId: 'x' },
    { id: 'b', title: 'Anki opakování', minEnergy: 50, areaId: 'anatomie' },
  ] };
  const ev = [{ uid: 'e1', day: D, time: '09:00', title: 'Schůzka' }, { uid: 'e2', day: '2030-01-12', time: '10:00', title: 'Zkouška z předmětu' }];
  const r = C.projectPlan(st, days, ev, D, true);
  assert.equal(r.energy.level, 1);
  assert.equal(st.energy, r.energy.energy);
  assert.equal(st.planner[0].title, 'Schůzka');
  assert.equal(st.planner[1].id, 'b');
  assert.equal(st.planner[1].minEnergy, 10);
  C.projectPlan(st, days, ev, D, true);
  assert.equal(st.planner.length, 3);
  assert.equal(st.planner.find((t) => t.id === 'b').minEnergy, 10);
  st.energy = 90;
  C.projectPlan(st, days, ev, D, true);
  assert.equal(st.energy, 90);
  st.planner = st.planner.filter((t) => t.title !== 'Schůzka');
  C.projectPlan(st, days, ev, D, true);
  assert.ok(!st.planner.some((t) => t.title === 'Schůzka'));
  C.projectPlan(st, days, [], D, true);
  assert.equal(st.planner.find((t) => t.id === 'b').minEnergy, 50);
  assert.equal(C.examItems(ev, D)[0].title, '10:00 Zkouška z předmětu');
});

test('Anki plni strom a respektuje rucni zmenu', () => {
  const st = { areas: [{ id: 'anatomie', shortLabel: 'Anatomie', skills: [] }, { id: 'medicina', shortLabel: 'Medicína', skills: [] }] };
  const decks = [{ deck: 'Anatomie::A', total: 100, mature: 100 }, { deck: 'Anatomie::B', total: 100, new: 100 }];
  const subs = C.projectAnki(st, decks);
  assert.equal(subs[0].total, 200);
  assert.equal(subs[0].mastery, 50);
  const sk = st.areas[0].skills[0];
  assert.equal(sk.mastery, 1);
  assert.equal(st.anatomyCardsDone, 100);
  sk.mastery = 3;
  C.projectAnki(st, decks);
  assert.equal(sk.mastery, 3);
  st.areas[0].skills = [];
  C.projectAnki(st, decks);
  assert.equal(st.areas[0].skills.length, 0);
});

test('cile se pocitaji z dennich zaznamu', () => {
  const st = { goals2027: [{ id: 'g', title: 'Běhání', current: 10, target: 100, unit: 'km' }, { id: 'h', title: 'Malování a psaní', current: 0, target: 10, unit: 'děl' }] };
  const s = store([['beh', 'app', 5, 8], ['malovani', 'app', 1, 8], ['psani', 'obsidian', 2, 8]]);
  assert.equal(C.projectGoals(st, C.buildDays(s), D), 2);
  assert.equal(st.goals2027[0].current, 15);
  assert.equal(st.goals2027[1].current, 3);
  C.putObservation(s, { day: '2030-01-11', field: 'beh', source: 'app', value: 2.5, at: T(9) });
  C.projectGoals(st, C.buildDays(s), '2030-01-11');
  assert.equal(st.goals2027[0].current, 17.5);
  st.goals2027[0].current = 20;
  C.projectGoals(st, C.buildDays(s), '2030-01-11');
  assert.equal(st.goals2027[0].current, 20);
});

test('stav zdroje nikdy nepredstira pripojeni', () => {
  assert.equal(C.sourceStatus({}).state, 'waiting');
  assert.equal(C.sourceStatus({ prepared: true }).state, 'waiting');
  assert.equal(C.sourceStatus({ lastSync: T(8) }).state, 'connected');
  assert.equal(C.sourceStatus({ lastSync: T(8), error: 'x' }).state, 'error');
  assert.equal(C.sourceStatus({ lastSync: T(8), staleHours: 1 }, Date.parse(T(12))).state, 'error');
});
