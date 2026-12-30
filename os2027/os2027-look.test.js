
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('./os2027-link-core.js');

function load() {
  const Fixed = class extends Date {
    constructor(...args) { if (args.length) super(...args); else super(2026, 11, 30, 12, 0, 0); }
    static now() { return new Date(2026, 11, 30, 12, 0, 0).getTime(); }
  };
  const window = { sessionStorage: { getItem() { return 'tyden'; }, setItem() {} }, OS2027LinkCore: core };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'os2027-look.js'), 'utf8'), { window, Date: Fixed, console });
  return { window, look: window.OS2027Look };
}
const ids = (list) => Array.from(list, (x) => x.p.id);
const now = new Date(2026, 11, 30, 12);

test('dnesni plan oddeli jina data a nemeni ulozena data', () => {
  const { look } = load();
  const st = { planner: [
    { id: 'future', title: 'Test A (Po 4. 1.)', time: '10:00', fixed: true },
    { id: 'today', title: 'Test B (St 30. 12.)', fixed: true },
    { id: 'undated', title: 'Volný úkol (čtení / psaní)', time: '10:00', duration: '30 min' },
    { id: 'explicit', title: 'Test C', date: '2026-12-30' },
    { id: 'day', title: 'Test D', day: '2026-12-31' },
    { id: 'ics', title: 'Test E (2027-01-05)' },
    { id: 'past', title: 'Test F (2026-12-29)' },
    { id: 'unknown', title: 'Test G', date: 'někdy' },
    { id: 'czech', title: 'Test H (30. 12. 2026)' },
  ] };
  const before = JSON.stringify(st);
  const r = look.splitPlan(st, now);
  assert.deepEqual(ids(r.today), ['today', 'undated', 'explicit', 'czech']);
  assert.deepEqual(ids(r.upcoming), ['day', 'future', 'ics']);
  assert.deepEqual(ids(r.other), ['past', 'unknown']);
  look.ui.tab = 'tyden'; const html = look.renderLook(st, 50);
  const today = html.split('data-gm-plan="today">')[1].split('</div>')[0];
  assert.ok(today.includes('Test B'));
  assert.ok(!today.includes('Test A'));
  assert.ok(html.includes('NADCHÁZEJÍCÍ'));
  assert.equal(JSON.stringify(st), before);
});

test('datum bez roku funguje pres prelom roku i po terminu', () => {
  const { look } = load();
  assert.equal(look.parsePlanDate('Po 4. 1.', now), '2027-01-04');
  assert.equal(look.parsePlanDate('4. 1.', now), '2027-01-04');
  assert.equal(look.parsePlanDate('Po 4. 1.', new Date(2027, 0, 4, 0, 15)), '2027-01-04');
  assert.equal(look.parsePlanDate('Po 4. 1.', new Date(2027, 0, 5, 12)), '2027-01-04');
  assert.equal(look.parsePlanDate('zítra', now), '2026-12-31');
  assert.equal(look.parsePlanDate('10:00', now), null);
  assert.equal(look.parsePlanDate('2027-02-30', now), null);
  const st = { planner: [{ id: 'a', title: 'Test (Po 4. 1.)' }] };
  assert.deepEqual(ids(look.splitPlan(st, new Date(2027, 0, 4, 12)).today), ['a']);
  assert.deepEqual(ids(look.splitPlan(st, new Date(2027, 0, 5, 12)).other), ['a']);
});

test('propojeny kalendar urcuje datum svych udalosti', () => {
  const { window, look } = load();
  const events = [
    { uid: 'a', day: '2026-12-29', time: '08:00', title: 'Stará událost' },
    { uid: 'b', day: '2026-12-30', time: '09:00', title: 'Dnešní událost' },
    { uid: 'c', day: '2027-01-02', time: '11:00', title: 'Budoucí událost' },
    { uid: 'd', day: '2027-01-03', time: '', title: 'Odebraná událost' },
  ];
  window.OS2027Link = { calendarEvents: () => events };
  const id = (u) => 'cal-' + core.hash(u);
  const st = { planner: [
    { id: id('a'), title: events[0].title, fixed: true },
    { id: id('b'), title: events[1].title, fixed: true },
  ], link: { dismissed: { [id('d')]: '2026-12-30' } } };
  const r = look.splitPlan(st, now);
  assert.deepEqual(ids(r.today), [id('b')]);
  assert.deepEqual(ids(r.upcoming), [id('c')]);
  assert.deepEqual(ids(r.other), [id('a')]);
});
