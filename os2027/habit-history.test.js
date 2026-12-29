const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('habit tracker archives each week and keeps paused habits across years', async () => {
  let now = new Date(2027, 0, 3, 23, 59, 0);
  class FakeDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(now.getTime()); }
    static now() { return now.getTime(); }
  }
  const legacy = {
    habits: [
      { id: 'a', title: 'Anki', paused: false, targetPerWeek: 7, days: [0,0,0,0,1,1,1] },
      { id: 'b', title: 'Běh', paused: true, targetPerWeek: 3, days: [1,0,0,0,0,0,0] },
    ],
  };
  const store = new Map([['prokop-os2027-v3', JSON.stringify(legacy)]]);
  let cloud = null;
  const window = {};
  const context = {
    window, Date: FakeDate, console, setTimeout, clearTimeout,
    localStorage: {
      getItem: (k) => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, v),
    },
  };
  const load = () => vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'os2027-data.js'), 'utf8'), context);
  load();
  let api = window.OS2027Data;
  assert.equal(api.state.habits[0].habitWeek, '2026-12-28');
  assert.deepEqual(Array.from(api.state.habits[0].days), [0,0,0,0,1,1,1]);

  now = new Date(2027, 0, 4, 0, 1, 0);
  assert.equal(api.ensureHabitWeek(), 2);
  assert.deepEqual(Array.from(api.state.habits[0].days), [0,0,0,0,0,0,0]);
  assert.equal(api.habitOnDate(api.state.habits[0], '2027-01-03'), true);
  assert.equal(api.habitOnDate(api.state.habits[0], '2027-01-04'), false);
  assert.equal(api.habitOnDate(api.state.habits[1], '2026-12-28'), true);
  assert.equal(api.habitsPctOnDate(api.state, '2027-01-03'), 100);

  load();
  api = window.OS2027Data;
  assert.equal(api.ensureHabitWeek(), 0);
  api.state.habits[0].days[0] = 1;
  api.save();
  cloud = JSON.parse(store.get('prokop-os2027-v3'));

  now = new Date(2027, 0, 18, 12, 0, 0);
  const query = {
    select() { return query; },
    eq() { return query; },
    async maybeSingle() { return { data: { payload: cloud }, error: null }; },
    async upsert() { return { error: null }; },
  };
  window.KcalApp = { client: { from() { return query; } }, userId: 'test' };
  assert.equal(await api.loadCloud(), true);
  assert.equal(api.state.habits[0].habitWeek, '2027-01-18');
  assert.equal(api.habitOnDate(api.state.habits[0], '2027-01-04'), true);
  assert.equal(api.habitOnDate(api.state.habits[0], '2027-01-01'), true);

  const { computeMonthlyWrapped } = require('./os2027-ics.js');
  assert.equal(computeMonthlyWrapped({}, [api.state.habits[0]], '2027-01').bestStreak, 4);
  assert.equal(computeMonthlyWrapped({}, [api.state.habits[0]], '2027-02').bestStreak, 0);

  api.resetToDefault();
  assert.equal(api.state.habits.every((h) => h.days.every((d) => !d)), true);
  await new Promise((r) => setTimeout(r, 550));
});
