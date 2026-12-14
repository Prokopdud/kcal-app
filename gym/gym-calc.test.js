const assert = require('assert');
const calc = require('./gym-calc.js');
const catalog = require('./catalog.js');
const fs = require('fs');
const path = require('path');

assert.strictEqual(calc.e1rm(80, 6), 96);
assert.strictEqual(calc.e1rm(82.5, 7), 101.8);
assert.strictEqual(calc.e1rm(80, 11), null);
assert.strictEqual(calc.e1rm(0, 5), null);
assert.strictEqual(calc.parseNum('82,5'), 82.5);
assert.strictEqual(calc.parseNum('82.5'), 82.5);

const rows = [
  { date: '2026-12-01', kg: 79.1 },
  { date: '2026-12-03', kg: 78.6 },
  { date: '2026-12-08', kg: 78.4 },
];
const avg = calc.rollingAverage(rows);
assert.strictEqual(avg[0], 79.1);
assert.strictEqual(avg[2], 78.5);

const day = calc.pragueDay('2026-12-14T12:00:00.000Z');
assert.strictEqual(day, '2026-12-14');
assert.strictEqual(calc.weekStart('2026-12-14'), '2026-12-14');
assert.strictEqual(calc.weekStart('2026-12-16'), '2026-12-14');

const bench = catalog.CATALOG[0].id;
const sessions = [{
  started_at: '2026-12-12T12:00:00.000Z',
  ended_at: '2026-12-12T13:00:00.000Z',
  exercises: [{
    exercise_id: bench,
    sets: [
      { completed: true, set_type: 'working', weight_kg: 80, reps: 6 },
      { completed: true, set_type: 'warmup', weight_kg: 40, reps: 10 },
    ],
  }],
}];
const byId = {};
catalog.CATALOG.forEach((item) => { byId[item.id] = item; });
const volume = calc.muscleVolume(sessions, '2026-12-01', '2026-12-31', byId);
assert.strictEqual(volume.hrudnik, 1);
assert.strictEqual(volume.ramena, 0.5);
assert.strictEqual(volume.paze, 0.5);

const prior = [{ completed: true, set_type: 'working', weight_kg: 80, reps: 6 }];
const hit = calc.prAgainst({ completed: true, set_type: 'working', weight_kg: 82.5, reps: 7 }, prior);
assert.ok(hit && hit.e1rm === 101.8 && hit.delta === 5.8);
assert.strictEqual(calc.prAgainst({ completed: true, set_type: 'working', weight_kg: 70, reps: 5 }, prior), null);

const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261215120000_gym_core.sql'), 'utf8');
catalog.CATALOG.forEach((item) => {
  assert.ok(sql.includes(item.id), item.id);
  assert.ok(sql.includes(item.name), item.name);
});
assert.ok(sql.includes('security_invoker'));
assert.ok(sql.includes('enable row level security'));
assert.ok(!/service_role/i.test(sql));

console.log('gym-calc ok');
