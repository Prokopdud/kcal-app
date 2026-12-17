/* Nastavení cviku, smazání série a schování cviku proti paměťovému Supabase. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

require('./gym-calc.js');
require('./catalog.js');

function memoryClient(flags) {
  const db = {
    exercises: [],
    workout_sessions: [],
    workout_exercises: [],
    workout_sets: [],
    user_exercise_profiles: [],
  };
  const calls = [];
  flags = flags || {};

  function rowsOf(table) {
    return db[table] || [];
  }

  function match(row, filters) {
    return filters.every(([op, col, val]) => {
      if (op === 'eq') return row[col] === val;
      if (op === 'in') return val.includes(row[col]);
      if (op === 'gte') return String(row[col]) >= String(val);
      return true;
    });
  }

  function from(table) {
    const state = { table, op: 'select', filters: [], payload: null, cols: '' };
    function fail(code, message) {
      return { data: null, error: { code, message } };
    }
    function blocked() {
      if (table === 'user_exercise_profiles' && flags.noProfiles) {
        return fail('PGRST205', 'Could not find the table public.user_exercise_profiles in the schema cache');
      }
      if (flags.noColumns && table === 'workout_exercises') {
        const cols = `${state.cols || ''} ${JSON.stringify(state.payload || {})}`;
        if (/incline_deg|display_name|setup_note/.test(cols)) {
          return fail('PGRST204', "Could not find the 'incline_deg' column of 'workout_exercises' in the schema cache");
        }
      }
      if (flags.fk && state.op === 'delete' && table === 'exercises' && flags.fkIds && flags.fkIds.includes(state.payloadId)) {
        return fail('23503', 'insert or update violates foreign key constraint');
      }
      return null;
    }
    function exec() {
      const early = blocked();
      if (early) return early;
      calls.push({ table, op: state.op, payload: state.payload, filters: state.filters.slice() });
      const rows = rowsOf(table);
      if (state.op === 'select') {
        let data = rows.filter((row) => match(row, state.filters)).map((row) => Object.assign({}, row));
        if (table === 'workout_sessions') {
          data = data.map((session) => Object.assign({}, session, {
            workout_exercises: db.workout_exercises
              .filter((block) => block.session_id === session.id)
              .map((block) => Object.assign({}, block, {
                workout_sets: db.workout_sets.filter((set) => set.workout_exercise_id === block.id).map((set) => Object.assign({}, set)),
              })),
          }));
        }
        return { data, error: null };
      }
      if (state.op === 'delete') {
        const id = state.filters.find((item) => item[0] === 'eq' && item[1] === 'id');
        state.payloadId = id && id[2];
        const fk = flags.fk && table === 'exercises' && flags.fkIds && flags.fkIds.includes(state.payloadId)
          ? fail('23503', 'violates foreign key constraint')
          : null;
        if (fk) return fk;
        db[table] = rows.filter((row) => !match(row, state.filters));
        return { data: null, error: null };
      }
      const incoming = Array.isArray(state.payload) ? state.payload : [state.payload];
      incoming.forEach((row) => {
        const key = table === 'user_exercise_profiles'
          ? (item) => item.user_id === row.user_id && item.exercise_id === row.exercise_id
          : (item) => item.id === row.id;
        const index = rows.findIndex(key);
        if (index >= 0) rows[index] = Object.assign({}, rows[index], row);
        else rows.push(Object.assign({}, row));
      });
      return { data: null, error: null };
    }
    const api = {
      select(cols) { state.cols = cols || ''; return api; },
      upsert(row) { state.op = 'upsert'; state.payload = row; return api; },
      delete() { state.op = 'delete'; return api; },
      eq(col, val) { state.filters.push(['eq', col, val]); return api; },
      in(col, val) { state.filters.push(['in', col, val]); return api; },
      gte(col, val) { state.filters.push(['gte', col, val]); return api; },
      order() { return api; },
      limit() { return api; },
      then(resolve, reject) { return Promise.resolve(exec()).then(resolve, reject); },
    };
    return api;
  }

  return { db, calls, from };
}

function boot(flags) {
  const client = memoryClient(flags);
  global.FitkoOffline = {
    listQueue: async () => [],
    remove: async () => {},
    enqueue: async () => {},
    saveSnapshot: async (snap) => { client.snapshot = snap; },
    loadSnapshot: async () => null,
  };
  const code = fs.readFileSync(path.join(__dirname, 'gym-data.js'), 'utf8');
  eval(code);
  const data = global.FitkoData;
  data.init({
    preview: false,
    client: { from: client.from },
    userId: 'user-1',
    todayISO: () => '2026-12-17',
  });
  return { data, client };
}

const BENCH = '00000000-0000-4000-8000-000000000001';

async function sessionWith(data, exerciseId) {
  const session = await data.startEmpty('Trénink');
  const block = await data.addExercise(session.id, exerciseId);
  await data.finish(session.id, {});
  return { session: data.sessionById(session.id), block };
}

(async () => {
  {
    const { data, client } = boot();
    await data.load();
    assert.strictEqual(data.ready, true);
    const bench = data.exerciseById(BENCH);
    assert.strictEqual(bench.builtin, true);
    const past = await sessionWith(data, BENCH);
    const current = await data.startEmpty('Push');
    const block = await data.addExercise(current.id, BENCH);
    const res = await data.applyExerciseSetup({
      exerciseId: BENCH,
      blockId: block.id,
      name: 'Bench 30',
      incline: '30',
      grip: 'Široký úchop',
      setup: '',
      scope: 'forward',
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(data.blockLabel(block), 'Bench 30');
    assert.strictEqual(block.incline_deg, 30);
    assert.strictEqual(block.grip, 'Široký úchop');
    assert.strictEqual(past.block.display_name, null);
    assert.strictEqual(past.block.incline_deg, null);
    assert.strictEqual(data.exerciseById(BENCH).name, 'Bench press');
    assert.strictEqual(client.calls.some((call) => call.table === 'exercises' && call.op === 'upsert'), false);
    assert.ok(client.db.user_exercise_profiles.some((row) => row.exercise_id === BENCH && row.display_name === 'Bench 30'));
    const ids = new Set();
    data.sessions.forEach((session) => session.exercises.forEach((item) => ids.add(item.exercise_id)));
    assert.deepStrictEqual([...ids], [BENCH]);
    assert.ok(data.priorSets(BENCH, 'none').length >= 1);

    await data.finish(current.id, {});
    const next = await data.startEmpty('Další');
    const copied = await data.addExercise(next.id, BENCH);
    assert.strictEqual(copied.display_name, 'Bench 30');
    assert.strictEqual(copied.incline_deg, 30);

    const all = await data.applyExerciseSetup({
      exerciseId: BENCH,
      blockId: copied.id,
      name: 'Bench press',
      incline: '15',
      grip: '',
      setup: 'Sedadlo 4',
      scope: 'all',
    });
    assert.strictEqual(all.ok, true);
    data.sessions.forEach((session) => {
      session.exercises.filter((item) => item.exercise_id === BENCH).forEach((item) => {
        assert.strictEqual(item.incline_deg, 15);
        assert.strictEqual(item.setup_note, 'Sedadlo 4');
        assert.strictEqual(item.display_name, null);
      });
    });
    const bad = await data.applyExerciseSetup({
      exerciseId: BENCH,
      blockId: copied.id,
      name: 'Bench',
      incline: '91',
      grip: '',
      setup: '',
      scope: 'forward',
    });
    assert.ok(bad.error);
    assert.strictEqual(copied.incline_deg, 15);
  }

  {
    const { data, client } = boot();
    await data.load();
    const made = await data.addCustomExercise({ name: 'Kladka', muscle: 'zada' });
    assert.strictEqual(made.builtin, false);
    const past = await sessionWith(data, made.id);
    const open = await data.startEmpty('Teď');
    const block = await data.addExercise(open.id, made.id);
    await data.applyExerciseSetup({
      exerciseId: made.id,
      blockId: block.id,
      name: 'Kladka široká',
      incline: '',
      grip: 'Široký',
      setup: '',
      scope: 'forward',
    });
    assert.strictEqual(data.exerciseById(made.id).name, 'Kladka');
    assert.strictEqual(block.display_name, 'Kladka široká');
    assert.strictEqual(past.block.display_name, null);
    await data.applyExerciseSetup({
      exerciseId: made.id,
      blockId: block.id,
      name: 'Kladka široká',
      incline: '',
      grip: 'Široký',
      setup: '',
      scope: 'all',
    });
    assert.strictEqual(data.exerciseById(made.id).name, 'Kladka široká');
    assert.strictEqual(past.block.incline_deg, null);
    assert.strictEqual(past.block.grip, 'Široký');
    assert.ok(client.db.exercises.some((row) => row.id === made.id && row.name === 'Kladka široká'));
    assert.strictEqual(past.block.exercise_id, made.id);
  }

  {
    const { data } = boot();
    await data.load();
    const session = await data.startEmpty('Série');
    const block = await data.addExercise(session.id, BENCH);
    await data.addSet(block.id);
    await data.addSet(block.id);
    assert.strictEqual(block.sets.length, 3);
    const middle = block.sets[1];
    const exerciseId = block.exercise_id;
    const taken = data.takeSet(middle.id);
    assert.strictEqual(block.sets.length, 2);
    assert.ok(data.exerciseById(exerciseId));
    assert.strictEqual(data.sessionById(session.id).exercises.length, 1);
    data.restoreSet(block.id, taken.taken);
    assert.strictEqual(block.sets.length, 3);
    data.takeSet(middle.id);
    await data.commitSetDelete(middle.id, block.id);
    assert.deepStrictEqual(block.sets.map((set) => set.set_index), [0, 1]);
    assert.ok(block.sets.every((set) => set.id !== middle.id));
  }

  {
    const { data, client } = boot();
    await data.load();
    const fresh = await data.addCustomExercise({ name: 'Jednou', muscle: 'paze' });
    const staged = data.stageExerciseRemoval(fresh.id);
    assert.strictEqual(staged.mode, 'delete');
    assert.strictEqual(data.exerciseById(fresh.id), null);
    data.undoExerciseRemoval(staged);
    assert.ok(data.exerciseById(fresh.id));
    const again = data.stageExerciseRemoval(fresh.id);
    await data.commitExerciseRemoval(again);
    assert.strictEqual(data.exerciseById(fresh.id), null);
    assert.ok(!client.db.exercises.some((row) => row.id === fresh.id));

    const used = await data.addCustomExercise({ name: 'Použitý', muscle: 'nohy' });
    await sessionWith(data, used.id);
    const hidden = data.stageExerciseRemoval(used.id);
    assert.strictEqual(hidden.mode, 'hide');
    assert.ok(data.exerciseById(used.id));
    assert.strictEqual(data.isHidden(used.id), true);
    await data.commitExerciseRemoval(hidden);
    assert.strictEqual(client.db.user_exercise_profiles.find((row) => row.exercise_id === used.id).hidden, true);
    assert.ok(client.db.exercises.some((row) => row.id === used.id));
    data.undoExerciseRemoval(hidden);
    assert.strictEqual(data.isHidden(used.id), false);

    const builtin = data.stageExerciseRemoval(BENCH);
    assert.strictEqual(builtin.mode, 'hide');
    assert.ok(data.exerciseById(BENCH));
    assert.strictEqual(data.isHidden(BENCH), true);
    assert.ok(!client.calls.some((call) => call.table === 'exercises' && call.op === 'delete' && call.filters.some((item) => item[2] === BENCH)));
  }

  {
    const { data, client } = boot({ fk: true, fkIds: [] });
    await data.load();
    const row = await data.addCustomExercise({ name: 'Cizí vazba', muscle: 'zada' });
    client.db.exercises.push({ id: row.id, owner_id: 'user-1', name: row.name });
    const flags = client;
    flags.db = client.db;
    const staged = data.stageExerciseRemoval(row.id);
    assert.strictEqual(staged.mode, 'delete');
    const hooked = boot({ fk: true, fkIds: [row.id] });
    hooked.client.db.exercises.push({ id: row.id, owner_id: 'user-1', name: 'Cizí vazba', primary_muscle: 'zada' });
    hooked.data.exercises.push(Object.assign({}, row));
    const gone = hooked.data.stageExerciseRemoval(row.id);
    const committed = await hooked.data.commitExerciseRemoval(gone);
    assert.strictEqual(committed.mode, 'hide');
    assert.strictEqual(hooked.data.isHidden(row.id), true);
    assert.ok(hooked.data.exerciseById(row.id));
  }

  {
    const { data } = boot({ noProfiles: true, noColumns: true });
    await data.load();
    assert.ok(data.pending.includes('setup'));
    const session = await data.startEmpty('Offline schéma');
    const block = await data.addExercise(session.id, BENCH);
    const res = await data.applyExerciseSetup({
      exerciseId: BENCH,
      blockId: block.id,
      name: 'Bench v telefonu',
      incline: '20',
      grip: 'Úzký',
      setup: '',
      scope: 'forward',
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(block.incline_deg, 20);
    assert.strictEqual(data.blockLabel(block), 'Bench v telefonu');
    assert.ok(data.pending.includes('setup'));
  }

  console.log('gym-setup ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
