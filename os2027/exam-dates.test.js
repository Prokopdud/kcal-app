const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('exam schedule matches calendar and corrects only unchanged saved defaults', async () => {
  const legacy = {
    milestones: [{ id: 'ms-anat', title: 'Zkoušky Anatomie FBMI', date: '2027-01-04', readiness: 68 }],
    goals2027: [{ id: 'g1', title: 'Anatomie zkouška 9. 1.', current: 65 }],
    areas: [{ id: 'anatomie', nextGoal: 'Zápočet 6. 1. a zkouška 9. 1. 2027' }],
  };
  const store = new Map([['prokop-os2027-v3', JSON.stringify(legacy)]]);
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'os2027-data.js'), 'utf8'), {
    window, Date, console, setTimeout, clearTimeout,
    localStorage: { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v) },
  });
  const api = window.OS2027Data;
  assert.deepEqual(Array.from(api.EXAM_SCHEDULE, e => e.date + ' | ' + e.title), [
    'Po 4. 1. | 10:00 Zápočet biochemie',
    'Po 4. 1. | 15:00 Zápočtový test angličtina',
    'Po 4. 1. | 16:00 Zkouška z masáží',
    'Út 5. 1. | 15:00 Zápočet management',
    'St 6. 1. | 16:00 Zkouška z etiky',
    '11. až 15. 1. | Termíny zkoušek z anatomie',
  ]);
  assert.equal(api.state.milestones[0].date, '2027-01-11');
  assert.equal(api.state.goals2027[0].title, 'Termíny zkoušek z anatomie 11. až 15. 1.');
  assert.equal(api.state.goals2027[0].current, 65);
  assert.equal(api.state.areas[0].nextGoal, 'Termíny zkoušek 11. až 15. 1. 2027');

  let cloud = structuredClone(legacy);
  const query = {
    select() { return query; },
    eq() { return query; },
    async maybeSingle() { return { data: { payload: structuredClone(cloud) }, error: null }; },
  };
  window.KcalApp = { client: { from() { return query; } }, userId: 'test' };
  assert.equal(await api.loadCloud(), true);
  assert.equal(api.state.milestones[0].date, '2027-01-11');

  cloud = structuredClone(legacy);
  cloud.milestones[0].date = '2027-01-13';
  cloud.goals2027[0].title = 'Můj vlastní cíl';
  assert.equal(await api.loadCloud(), true);
  assert.equal(api.state.milestones[0].date, '2027-01-13');
  assert.equal(api.state.goals2027[0].title, 'Můj vlastní cíl');
});
