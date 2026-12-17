/* Načítání a ukládání Fitka. Náhled (?nahled=1) zůstane v paměti. */
(function (root) {
  const calc = () => root.GymCalc;
  const catalog = () => root.FitkoCatalog.CATALOG;

  const state = {
    ready: false,
    error: null,
    offline: false,
    pending: [],
    exercises: [],
    profiles: {},
    sessions: [],
    sleep: [],
    measurements: [],
    photos: [],
    overview: null,
  };
  let api = null;
  const saveTimers = new Map();

  function uid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const n = Math.random() * 16 | 0;
      return (ch === 'x' ? n : ((n & 0x3) | 0x8)).toString(16);
    });
  }

  function missingTable(error) {
    if (!error) return false;
    const msg = `${error.code || ''} ${error.message || ''}`;
    return /PGRST205|42P01|does not exist|schema cache|Could not find the table/i.test(msg);
  }

  function missingColumn(error) {
    if (!error) return false;
    const msg = `${error.code || ''} ${error.message || ''} ${error.details || ''}`;
    return /42703|PGRST204|Could not find the '[^']+' column/i.test(msg);
  }

  function notePending(key) {
    if (!state.pending.includes(key)) state.pending.push(key);
  }

  const SETUP_KEYS = ['display_name', 'incline_deg', 'grip', 'setup_note', 'hidden'];

  function withoutSetup(row) {
    const copy = Object.assign({}, row);
    SETUP_KEYS.forEach((key) => { delete copy[key]; });
    return copy;
  }

  function mapExercise(row) {
    return {
      id: row.id,
      name: row.name,
      muscle: row.primary_muscle || row.muscle,
      secondary: row.secondary_muscles || row.secondary || [],
      equipment: row.equipment || '',
      bodyweight: !!(row.is_bodyweight || row.bodyweight),
      rest: row.default_rest_s || row.rest || 90,
      builtin: row.builtin != null ? !!row.builtin : row.owner_id == null,
    };
  }

  function mapSet(row) {
    return {
      id: row.id,
      workout_exercise_id: row.workout_exercise_id,
      user_id: row.user_id,
      set_index: row.set_index,
      set_type: row.set_type || 'working',
      weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
      reps: row.reps == null ? null : Number(row.reps),
      rir: row.rir == null ? null : Number(row.rir),
      rpe: row.rpe == null ? null : Number(row.rpe),
      duration_s: row.duration_s,
      distance_m: row.distance_m,
      completed: !!row.completed,
      completed_at: row.completed_at || null,
    };
  }

  function mapExerciseBlock(row) {
    const sets = (row.workout_sets || row.sets || []).map(mapSet);
    sets.sort((a, b) => a.set_index - b.set_index);
    return {
      id: row.id,
      session_id: row.session_id,
      user_id: row.user_id,
      exercise_id: row.exercise_id,
      position: row.position,
      superset_group: row.superset_group || null,
      notes: row.notes || '',
      display_name: row.display_name || null,
      incline_deg: row.incline_deg == null || row.incline_deg === '' ? null : Number(row.incline_deg),
      grip: row.grip || null,
      setup_note: row.setup_note || null,
      sets,
    };
  }

  function mapSession(row) {
    const exercises = (row.workout_exercises || row.exercises || []).map(mapExerciseBlock);
    exercises.sort((a, b) => a.position - b.position);
    return {
      id: row.id,
      user_id: row.user_id,
      started_at: row.started_at,
      ended_at: row.ended_at || null,
      title: row.title || 'Trénink',
      template_id: row.template_id || null,
      session_rpe: row.session_rpe == null ? null : Number(row.session_rpe),
      fatigue_after: row.fatigue_after == null ? null : Number(row.fatigue_after),
      notes: row.notes || '',
      exercises,
    };
  }

  function sortSessions() {
    state.sessions.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));
  }

  function exerciseById(id) {
    return state.exercises.find((item) => item.id === id) || null;
  }

  function emptyProfile() {
    return { display_name: null, incline_deg: null, grip: null, setup_note: null, hidden: false };
  }

  function profileFor(id) {
    const row = state.profiles[id];
    return row ? Object.assign({}, row) : null;
  }

  function isHidden(id) {
    const row = state.profiles[id];
    return !!(row && row.hidden);
  }

  function exerciseReferenced(exerciseId) {
    return state.sessions.some((session) => session.exercises.some((block) => block.exercise_id === exerciseId));
  }

  function exerciseLabel(exerciseOrId) {
    const exercise = typeof exerciseOrId === 'string' ? exerciseById(exerciseOrId) : exerciseOrId;
    if (!exercise) return 'Cvik';
    const profile = state.profiles[exercise.id];
    if (profile && profile.display_name) return profile.display_name;
    return exercise.name || 'Cvik';
  }

  function blockLabel(block) {
    if (!block) return 'Cvik';
    if (block.display_name) return block.display_name;
    const meta = exerciseById(block.exercise_id);
    return meta && meta.name ? meta.name : 'Cvik';
  }

  function applyProfileStamp(block) {
    const profile = state.profiles[block.exercise_id];
    block.display_name = profile && profile.display_name ? profile.display_name : null;
    block.incline_deg = profile && profile.incline_deg != null ? profile.incline_deg : null;
    block.grip = profile && profile.grip ? profile.grip : null;
    block.setup_note = profile && profile.setup_note ? profile.setup_note : null;
  }

  function sessionById(id) {
    return state.sessions.find((item) => item.id === id) || null;
  }

  function findSet(id) {
    for (const session of state.sessions) {
      for (const exercise of session.exercises) {
        const set = exercise.sets.find((item) => item.id === id);
        if (set) return { session, exercise, set };
      }
    }
    return null;
  }

  function findBlock(id) {
    for (const session of state.sessions) {
      const exercise = session.exercises.find((item) => item.id === id);
      if (exercise) return { session, exercise };
    }
    return null;
  }

  function openSession() {
    return state.sessions.find((item) => !item.ended_at) || null;
  }

  function lastFinished() {
    return state.sessions.find((item) => item.ended_at) || null;
  }

  function sessionsOn(day) {
    return state.sessions.filter((item) => calc().pragueDay(item.started_at) === day);
  }

  function userId() {
    return api && api.userId;
  }

  function setRow(set) {
    return {
      id: set.id,
      workout_exercise_id: set.workout_exercise_id,
      user_id: set.user_id || userId(),
      set_index: set.set_index,
      set_type: set.set_type,
      weight_kg: set.weight_kg,
      reps: set.reps,
      rir: set.rir,
      rpe: set.rpe,
      duration_s: set.duration_s,
      distance_m: set.distance_m,
      completed: !!set.completed,
      completed_at: set.completed_at,
    };
  }

  function sessionRow(session) {
    return {
      id: session.id,
      user_id: session.user_id || userId(),
      started_at: session.started_at,
      ended_at: session.ended_at,
      title: session.title,
      template_id: session.template_id,
      session_rpe: session.session_rpe,
      fatigue_after: session.fatigue_after,
      notes: session.notes || null,
    };
  }

  const NOTE_MAX = 500;

  function noteKey(id) {
    return `note:${id}`;
  }

  function notePayload(text) {
    const trimmed = String(text == null ? '' : text).replace(/[\r\n]+/g, ' ').trim().slice(0, NOTE_MAX);
    return trimmed || null;
  }

  function clearNoteTimer(blockId) {
    const key = noteKey(blockId);
    clearTimeout(saveTimers.get(key));
    saveTimers.delete(key);
  }

  function blockRow(exercise) {
    return {
      id: exercise.id,
      session_id: exercise.session_id,
      user_id: exercise.user_id || userId(),
      exercise_id: exercise.exercise_id,
      position: exercise.position,
      superset_group: exercise.superset_group,
      notes: notePayload(exercise.notes),
      display_name: exercise.display_name || null,
      incline_deg: exercise.incline_deg == null || exercise.incline_deg === '' ? null : Number(exercise.incline_deg),
      grip: exercise.grip || null,
      setup_note: exercise.setup_note || null,
    };
  }

  function foreignKey(error) {
    if (!error) return false;
    const msg = `${error.code || ''} ${error.message || ''} ${error.details || ''}`;
    return /23503|foreign key|violates foreign key/i.test(msg);
  }

  async function remote(op, table, row) {
    if (!api || api.preview) return { ok: true };
    if (state.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      await root.FitkoOffline.enqueue({ op, table, row });
      state.offline = true;
      return { ok: true, queued: true };
    }
    const client = api.client;
    const send = (payload) => (op === 'delete'
      ? client.from(table).delete().eq('id', payload.id)
      : client.from(table).upsert(payload));
    let payload = row;
    let res = await send(payload);
    if (res.error && op !== 'delete' && missingColumn(res.error)) {
      notePending('setup');
      payload = withoutSetup(row);
      res = await send(payload);
    }
    if (res.error) {
      if (missingTable(res.error) || missingColumn(res.error)) {
        if (table === 'user_exercise_profiles' || missingColumn(res.error)) notePending('setup');
        return { ok: false, error: res.error, missing: true };
      }
      if (op === 'delete' && foreignKey(res.error)) return { ok: false, error: res.error, foreignKey: true };
      await root.FitkoOffline.enqueue({ op, table, row: payload });
      state.offline = true;
      return { ok: true, queued: true };
    }
    return { ok: true };
  }

  async function snapshot() {
    if (!api || api.preview) return;
    await root.FitkoOffline.saveSnapshot({
      exercises: state.exercises,
      profiles: state.profiles,
      sessions: state.sessions,
      sleep: state.sleep,
      measurements: state.measurements,
      photos: state.photos.map((photo) => Object.assign({}, photo, { localUrl: null, signedUrl: null })),
    });
  }

  function blankSet(exercise, index, seed) {
    const base = seed || {};
    return {
      id: uid(),
      workout_exercise_id: exercise.id,
      user_id: userId(),
      set_index: index,
      set_type: base.set_type || 'working',
      weight_kg: base.weight_kg == null ? null : Number(base.weight_kg),
      reps: base.reps == null ? null : Number(base.reps),
      rir: null,
      rpe: null,
      duration_s: null,
      distance_m: null,
      completed: false,
      completed_at: null,
    };
  }

  function previousBlock(exerciseId, beforeTs) {
    const list = state.sessions
      .filter((session) => session.ended_at && String(session.started_at) < String(beforeTs))
      .slice()
      .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));
    for (const session of list) {
      const block = session.exercises.find((item) => item.exercise_id === exerciseId);
      if (block) return block;
    }
    return null;
  }

  async function addBlock(session, exerciseId, copyFrom) {
    const position = session.exercises.reduce((max, item) => Math.max(max, item.position), -1) + 1;
    const block = {
      id: uid(),
      session_id: session.id,
      user_id: userId(),
      exercise_id: exerciseId,
      position,
      superset_group: null,
      notes: '',
      display_name: null,
      incline_deg: null,
      grip: null,
      setup_note: null,
      sets: [],
    };
    applyProfileStamp(block);
    const sourceSets = copyFrom && copyFrom.sets.length ? copyFrom.sets : [null];
    sourceSets.forEach((seed, index) => {
      block.sets.push(blankSet(block, index, seed));
    });
    session.exercises.push(block);
    await remote('upsert', 'workout_exercises', blockRow(block));
    for (const set of block.sets) await remote('upsert', 'workout_sets', setRow(set));
    await snapshot();
    return block;
  }

  function makeSession(title) {
    return {
      id: uid(),
      user_id: userId(),
      started_at: new Date().toISOString(),
      ended_at: null,
      title: title || 'Trénink',
      template_id: null,
      session_rpe: null,
      fatigue_after: null,
      notes: '',
      exercises: [],
    };
  }

  async function startEmpty(title) {
    const existing = openSession();
    if (existing) return existing;
    const session = makeSession(title);
    state.sessions.unshift(session);
    await remote('upsert', 'workout_sessions', sessionRow(session));
    await snapshot();
    return session;
  }

  async function startCopy(sessionId) {
    const existing = openSession();
    if (existing) return existing;
    const source = sessionById(sessionId) || lastFinished();
    const session = makeSession(source ? source.title : 'Trénink');
    state.sessions.unshift(session);
    await remote('upsert', 'workout_sessions', sessionRow(session));
    if (source) {
      for (const block of source.exercises) {
        await addBlock(session, block.exercise_id, block);
      }
    }
    await snapshot();
    return session;
  }

  async function addExercise(sessionId, exerciseId) {
    const session = sessionById(sessionId);
    if (!session) return null;
    if (session.exercises.some((item) => item.exercise_id === exerciseId)) return null;
    const prev = previousBlock(exerciseId, session.started_at);
    return addBlock(session, exerciseId, prev);
  }

  async function addCustomExercise(spec) {
    const row = {
      id: uid(),
      owner_id: api.preview ? null : userId(),
      name: String(spec.name || '').trim().slice(0, 120),
      primary_muscle: spec.muscle || 'hrudnik',
      secondary_muscles: [],
      equipment: spec.bodyweight ? 'vlastni vaha' : null,
      is_bodyweight: !!spec.bodyweight,
      default_rest_s: 90,
    };
    if (!row.name) return null;
    const mapped = mapExercise(Object.assign({}, row, { builtin: false }));
    if (!api.preview) mapped.builtin = false;
    state.exercises.push(mapped);
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
    if (!api.preview) {
      await remote('upsert', 'exercises', {
        id: row.id,
        owner_id: userId(),
        name: row.name,
        primary_muscle: row.primary_muscle,
        secondary_muscles: [],
        equipment: row.equipment,
        is_bodyweight: row.is_bodyweight,
        default_rest_s: 90,
      });
    }
    await snapshot();
    return mapped;
  }

  async function removeExercise(blockId) {
    const found = findBlock(blockId);
    if (!found) return;
    clearNoteTimer(blockId);
    found.session.exercises = found.session.exercises.filter((item) => item.id !== blockId);
    await remote('delete', 'workout_exercises', { id: blockId });
    await snapshot();
  }

  async function addSet(blockId) {
    const found = findBlock(blockId);
    if (!found) return null;
    const prev = previousBlock(found.exercise.exercise_id, found.session.started_at);
    const index = found.exercise.sets.reduce((max, set) => Math.max(max, set.set_index), -1) + 1;
    const seed = (prev && prev.sets[index]) || found.exercise.sets[found.exercise.sets.length - 1] || null;
    const set = blankSet(found.exercise, index, seed);
    found.exercise.sets.push(set);
    await remote('upsert', 'workout_sets', setRow(set));
    await snapshot();
    return set;
  }

  function touchSet(set) {
    if (!set) return;
    clearTimeout(saveTimers.get(set.id));
    saveTimers.set(set.id, setTimeout(() => {
      void remote('upsert', 'workout_sets', setRow(set)).then(() => snapshot());
    }, 350));
  }

  function setExerciseNote(blockId, raw) {
    const found = findBlock(blockId);
    if (!found) return;
    found.exercise.notes = String(raw == null ? '' : raw).replace(/[\r\n]+/g, ' ').slice(0, NOTE_MAX);
    const key = noteKey(blockId);
    clearTimeout(saveTimers.get(key));
    saveTimers.set(key, setTimeout(() => {
      saveTimers.delete(key);
      const current = findBlock(blockId);
      if (!current) return;
      void remote('upsert', 'workout_exercises', blockRow(current.exercise)).then(() => snapshot());
    }, 350));
  }

  function commitExerciseNote(blockId) {
    const found = findBlock(blockId);
    if (!found) return '';
    clearNoteTimer(blockId);
    const saved = notePayload(found.exercise.notes) || '';
    found.exercise.notes = saved;
    void remote('upsert', 'workout_exercises', blockRow(found.exercise)).then(() => snapshot());
    return saved;
  }

  async function flushExerciseNote(blockId) {
    const key = noteKey(blockId);
    if (!saveTimers.has(key)) return;
    clearNoteTimer(blockId);
    const found = findBlock(blockId);
    if (!found) return;
    found.exercise.notes = notePayload(found.exercise.notes) || '';
    await remote('upsert', 'workout_exercises', blockRow(found.exercise));
  }

  async function patchSet(setId, patch) {
    const found = findSet(setId);
    if (!found) return null;
    Object.assign(found.set, patch);
    clearTimeout(saveTimers.get(setId));
    await remote('upsert', 'workout_sets', setRow(found.set));
    await snapshot();
    return found;
  }

  async function removeSet(setId) {
    const found = findSet(setId);
    if (!found) return;
    const blockId = found.exercise.id;
    found.exercise.sets = found.exercise.sets.filter((item) => item.id !== setId);
    await commitSetDelete(setId, blockId);
  }

  function takeSet(setId) {
    const found = findSet(setId);
    if (!found) return null;
    const taken = Object.assign({}, found.set);
    found.exercise.sets = found.exercise.sets.filter((item) => item.id !== setId);
    return { taken, blockId: found.exercise.id };
  }

  function restoreSet(blockId, taken) {
    const found = findBlock(blockId);
    if (!found || !taken) return false;
    if (!found.exercise.sets.some((item) => item.id === taken.id)) {
      found.exercise.sets.push(Object.assign({}, taken));
    }
    found.exercise.sets.sort((a, b) => a.set_index - b.set_index);
    return true;
  }

  async function commitSetDelete(setId, blockId) {
    await remote('delete', 'workout_sets', { id: setId });
    const found = findBlock(blockId);
    if (found) {
      found.exercise.sets.sort((a, b) => a.set_index - b.set_index);
      for (let i = 0; i < found.exercise.sets.length; i += 1) {
        if (found.exercise.sets[i].set_index !== i) {
          found.exercise.sets[i].set_index = i;
          await remote('upsert', 'workout_sets', setRow(found.exercise.sets[i]));
        }
      }
    }
    await snapshot();
  }

  function readLimited(value, max, error) {
    const text = String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').trim();
    if (text.length > max) return { error };
    return { value: text || null };
  }

  function readIncline(value) {
    const raw = String(value == null ? '' : value).trim().replace('°', '').trim();
    if (!raw) return { value: null };
    const n = Number(raw.replace(',', '.'));
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < -30 || n > 90) {
      return { error: 'Sklon zadej v celých stupních od -30 do 90, nebo ho nech prázdný.' };
    }
    return { value: n };
  }

  async function writeProfile(exerciseId) {
    const profile = state.profiles[exerciseId];
    if (!profile || !api || api.preview) return { ok: true };
    return remote('upsert', 'user_exercise_profiles', {
      user_id: userId(),
      exercise_id: exerciseId,
      display_name: profile.display_name || null,
      incline_deg: profile.incline_deg == null ? null : profile.incline_deg,
      grip: profile.grip || null,
      setup_note: profile.setup_note || null,
      hidden: !!profile.hidden,
    });
  }

  async function applyExerciseSetup(spec) {
    const exercise = exerciseById(spec.exerciseId);
    if (!exercise) return { error: 'Cvik už v knihovně není.' };
    const name = String(spec.name == null ? '' : spec.name).replace(/[\r\n]+/g, ' ').trim();
    if (!name) return { error: 'Napiš název cviku.' };
    if (name.length > 120) return { error: 'Název je moc dlouhý.' };
    const incline = readIncline(spec.incline);
    if (incline.error) return incline;
    const grip = readLimited(spec.grip, 40, 'Úchop je moc dlouhý.');
    if (grip.error) return grip;
    const setup = readLimited(spec.setup, 60, 'Nastavení je moc dlouhé.');
    if (setup.error) return setup;
    const scope = spec.scope === 'all' ? 'all' : 'forward';
    const origin = spec.blockId ? findBlock(spec.blockId) : null;
    if (scope === 'forward' && !origin) return { error: 'Tenhle trénink už tu není.' };
    const displayName = name === exercise.name ? null : name;
    const prev = state.profiles[exercise.id] || emptyProfile();
    state.profiles[exercise.id] = {
      display_name: displayName,
      incline_deg: incline.value,
      grip: grip.value,
      setup_note: setup.value,
      hidden: !!prev.hidden,
    };
    const targets = [];
    state.sessions.forEach((session) => {
      session.exercises.forEach((block) => {
        if (block.exercise_id !== exercise.id) return;
        if (scope === 'forward' && session.id !== origin.session.id) return;
        block.display_name = displayName;
        block.incline_deg = incline.value;
        block.grip = grip.value;
        block.setup_note = setup.value;
        targets.push(block);
      });
    });
    if (scope === 'all' && !exercise.builtin && (!api || api.preview)) {
      exercise.name = name;
      state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
    }
    if (api && !api.preview) {
      const saved = await writeProfile(exercise.id);
      if (saved && saved.missing) notePending('setup');
      if (scope === 'all' && !exercise.builtin) {
        const renamed = await remote('upsert', 'exercises', {
          id: exercise.id,
          owner_id: userId(),
          name,
          primary_muscle: exercise.muscle || 'hrudnik',
          secondary_muscles: exercise.secondary || [],
          equipment: exercise.equipment || null,
          is_bodyweight: !!exercise.bodyweight,
          default_rest_s: exercise.rest || 90,
        });
        if (renamed.ok && !renamed.missing) {
          exercise.name = name;
          state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
        }
      }
      for (const block of targets) {
        await flushExerciseNote(block.id);
        await remote('upsert', 'workout_exercises', blockRow(block));
      }
    }
    await snapshot();
    return { ok: true, targets: targets.length };
  }

  function stageExerciseRemoval(exerciseId) {
    const exercise = exerciseById(exerciseId);
    if (!exercise) return null;
    const copy = Object.assign({}, exercise);
    const profileBefore = state.profiles[exerciseId] ? Object.assign({}, state.profiles[exerciseId]) : null;
    if (exercise.builtin || exerciseReferenced(exerciseId)) {
      state.profiles[exerciseId] = Object.assign(emptyProfile(), profileBefore || {}, { hidden: true });
      return { mode: 'hide', exercise: copy, profileBefore };
    }
    const index = state.exercises.findIndex((item) => item.id === exerciseId);
    state.exercises.splice(index, 1);
    return { mode: 'delete', exercise: copy, index, profileBefore };
  }

  function undoExerciseRemoval(slot) {
    if (!slot) return;
    if (slot.mode === 'delete' && !exerciseById(slot.exercise.id)) {
      const at = Math.max(0, Math.min(slot.index || 0, state.exercises.length));
      state.exercises.splice(at, 0, slot.exercise);
    }
    if (slot.profileBefore) state.profiles[slot.exercise.id] = Object.assign({}, slot.profileBefore);
    else delete state.profiles[slot.exercise.id];
    state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  }

  async function commitExerciseRemoval(slot) {
    if (!slot) return { ok: true };
    if (slot.mode === 'hide') {
      await writeProfile(slot.exercise.id);
      await snapshot();
      return { ok: true, mode: 'hide' };
    }
    const res = await remote('delete', 'exercises', { id: slot.exercise.id });
    if (res.foreignKey) {
      if (!exerciseById(slot.exercise.id)) state.exercises.push(slot.exercise);
      state.profiles[slot.exercise.id] = Object.assign(emptyProfile(), slot.profileBefore || {}, { hidden: true });
      state.exercises.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
      await writeProfile(slot.exercise.id);
      await snapshot();
      return { ok: true, mode: 'hide' };
    }
    delete state.profiles[slot.exercise.id];
    await snapshot();
    return res.ok ? { ok: true, mode: 'delete' } : res;
  }

  async function rename(sessionId, title) {
    const session = sessionById(sessionId);
    if (!session) return;
    session.title = String(title || '').slice(0, 80);
    clearTimeout(saveTimers.get(sessionId));
    saveTimers.set(sessionId, setTimeout(() => {
      void remote('upsert', 'workout_sessions', sessionRow(session));
    }, 350));
  }

  async function finish(sessionId, extra) {
    const session = sessionById(sessionId);
    if (!session) return null;
    session.ended_at = new Date().toISOString();
    session.fatigue_after = extra && extra.fatigue ? extra.fatigue : null;
    session.notes = extra && extra.notes ? String(extra.notes).slice(0, 2000) : session.notes;
    await remote('upsert', 'workout_sessions', sessionRow(session));
    for (const block of session.exercises) {
      await flushExerciseNote(block.id);
      for (const set of block.sets) await remote('upsert', 'workout_sets', setRow(set));
    }
    sortSessions();
    await snapshot();
    return session;
  }

  async function discard(sessionId) {
    const session = sessionById(sessionId);
    if (session) session.exercises.forEach((block) => clearNoteTimer(block.id));
    state.sessions = state.sessions.filter((item) => item.id !== sessionId);
    await remote('delete', 'workout_sessions', { id: sessionId });
    await snapshot();
  }

  function priorSets(exerciseId, exceptId) {
    const out = [];
    state.sessions.forEach((session) => {
      session.exercises.forEach((block) => {
        if (block.exercise_id !== exerciseId) return;
        block.sets.forEach((set) => {
          if (set.id !== exceptId) out.push(set);
        });
      });
    });
    return out;
  }

  async function saveMeasurement(input) {
    const day = input.measured_on;
    let row = state.measurements.find((item) => item.measured_on === day);
    if (!row) {
      row = { id: uid(), user_id: userId(), measured_on: day, notes: '' };
      state.measurements.push(row);
    }
    Object.assign(row, input, { id: row.id, user_id: row.user_id || userId(), measured_on: day });
    state.measurements.sort((a, b) => String(b.measured_on).localeCompare(String(a.measured_on)));
    if (!api.preview) await remote('upsert', 'body_measurements', row);
    await snapshot();
    return row;
  }

  async function deleteMeasurement(id) {
    state.measurements = state.measurements.filter((item) => item.id !== id);
    await remote('delete', 'body_measurements', { id });
    await snapshot();
  }

  function weightOn(day) {
    const rows = api.weights() || [];
    const hit = rows.find((row) => String(row.logged_on) === day);
    return hit ? Number(hit.kg) : null;
  }

  async function addPhoto(input) {
    const id = uid();
    const taken = input.takenOn || api.todayISO();
    const pose = input.pose || 'front';
    let storagePath = '';
    let width = null;
    let height = null;
    let localUrl = null;
    if (api.preview) {
      const img = await root.FitkoPhotos.resize(input.file, 1080);
      localUrl = URL.createObjectURL(img.blob);
      width = img.width;
      height = img.height;
      storagePath = `preview/${taken}/${pose}-${id}.${img.ext}`;
    } else {
      const up = await root.FitkoPhotos.upload(api.client, userId(), taken, pose, id, input.file);
      storagePath = up.path;
      width = up.width;
      height = up.height;
    }
    const row = {
      id,
      user_id: userId(),
      taken_on: taken,
      pose,
      storage_path: storagePath,
      width,
      height,
      weight_kg_snapshot: weightOn(taken),
      notes: input.notes || null,
      localUrl,
    };
    state.photos.unshift(row);
    if (!api.preview) {
      await remote('upsert', 'progress_photos', {
        id: row.id,
        user_id: userId(),
        taken_on: row.taken_on,
        pose: row.pose,
        storage_path: row.storage_path,
        width: row.width,
        height: row.height,
        weight_kg_snapshot: row.weight_kg_snapshot,
        notes: row.notes,
      });
    }
    await snapshot();
    return row;
  }

  async function deletePhoto(id) {
    const photo = state.photos.find((item) => item.id === id);
    state.photos = state.photos.filter((item) => item.id !== id);
    if (photo && photo.localUrl) URL.revokeObjectURL(photo.localUrl);
    if (photo && !api.preview && api.client) {
      await api.client.storage.from('progress-photos').remove([photo.storage_path]);
      await remote('delete', 'progress_photos', { id });
    }
    await snapshot();
  }

  async function urlForPhoto(photo) {
    if (!photo) return '';
    if (photo.localUrl) return photo.localUrl;
    if (photo.signedUrl && photo.signedExp > Date.now()) return photo.signedUrl;
    if (api.preview || !api.client) return '';
    const url = await root.FitkoPhotos.signedUrl(api.client, photo.storage_path);
    photo.signedUrl = url;
    photo.signedExp = Date.now() + 8 * 60 * 1000;
    return url;
  }

  function sleepOn(day) {
    return state.sleep.find((item) => String(item.day) === day) || null;
  }

  function recentExerciseIds() {
    const ids = [];
    state.sessions.forEach((session) => {
      session.exercises.forEach((block) => {
        if (!ids.includes(block.exercise_id)) ids.push(block.exercise_id);
      });
    });
    return ids;
  }

  function applyBundle(bundle) {
    state.exercises = bundle.exercises || [];
    state.profiles = bundle.profiles || {};
    state.sessions = (bundle.sessions || []).map(mapSession);
    sortSessions();
    state.sleep = bundle.sleep || [];
    state.measurements = bundle.measurements || [];
    state.photos = bundle.photos || [];
  }

  function seedPreview() {
    const c = calc();
    const lib = catalog().map((item) => Object.assign({ builtin: true }, item));
    const today = api.todayISO();
    function recent(weekday, count) {
      const dates = [];
      let cursor = today;
      for (let i = 0; i < 500 && dates.length < count; i += 1) {
        cursor = c.addDays(cursor, -1);
        if (c.weekday(cursor) === weekday) dates.push(cursor);
      }
      return dates;
    }
    function at(day, hour) {
      return `${day}T${String(hour).padStart(2, '0')}:00:00.000Z`;
    }
    function sets(blockId, rows, when) {
      return rows.map((row, index) => ({
        id: uid(),
        workout_exercise_id: blockId,
        user_id: 'preview',
        set_index: index,
        set_type: 'working',
        weight_kg: row.weight,
        reps: row.reps,
        rir: row.rir == null ? null : row.rir,
        rpe: null,
        duration_s: null,
        distance_m: null,
        completed: true,
        completed_at: when,
      }));
    }
    function block(sessionId, exerciseId, position, rows, when) {
      const id = uid();
      return {
        id,
        session_id: sessionId,
        user_id: 'preview',
        exercise_id: exerciseId,
        position,
        superset_group: null,
        notes: '',
        sets: sets(id, rows, when),
      };
    }
    const idOf = (name) => lib.find((item) => item.name === name).id;
    const benchW = [80, 77.5, 77.5, 75, 75, 72.5, 72.5, 70, 70, 67.5];
    const deadW = [150, 145, 140, 140, 135, 130, 125, 120, 115, 110];
    const squatW = [120, 115, 115, 110, 110, 105, 100, 100, 95, 90];
    const fridays = recent(5, 10);
    const wednesdays = recent(3, 10);
    const mondays = recent(1, 10);
    const sessions = [];
    fridays.forEach((day, i) => {
      const started = at(day, 16);
      const ended = at(day, 17);
      const sid = uid();
      const w = benchW[i];
      sessions.push({
        id: sid,
        user_id: 'preview',
        started_at: started,
        ended_at: ended,
        title: 'Push',
        template_id: null,
        session_rpe: null,
        fatigue_after: 6,
        notes: '',
        exercises: [
          block(sid, idOf('Bench press'), 0, [
            { weight: w, reps: 6, rir: 2 },
            { weight: w, reps: 5, rir: 1 },
            { weight: c.round(w - 2.5, 1), reps: 6, rir: 2 },
          ], started),
          block(sid, idOf('Incline DB press'), 1, [
            { weight: 28, reps: 10 },
            { weight: 28, reps: 10 },
            { weight: 28, reps: 9 },
          ], started),
          block(sid, idOf('Upažování'), 2, [
            { weight: 12, reps: 12 },
            { weight: 12, reps: 12 },
          ], started),
        ],
      });
    });
    wednesdays.forEach((day, i) => {
      const started = at(day, 16);
      const sid = uid();
      sessions.push({
        id: sid,
        user_id: 'preview',
        started_at: started,
        ended_at: at(day, 17),
        title: 'Pull',
        template_id: null,
        session_rpe: null,
        fatigue_after: 7,
        notes: '',
        exercises: [
          block(sid, idOf('Mrtvý tah'), 0, [
            { weight: deadW[i], reps: i < 2 ? 2 : 3 },
            { weight: deadW[i], reps: 2 },
          ], started),
          block(sid, idOf('Přítahy v předklonu'), 1, [
            { weight: 70, reps: 8 },
            { weight: 70, reps: 8 },
          ], started),
          block(sid, idOf('Stahování kladky'), 2, [
            { weight: 55, reps: 10 },
            { weight: 55, reps: 10 },
          ], started),
        ],
      });
    });
    mondays.forEach((day, i) => {
      const started = at(day, 16);
      const sid = uid();
      const reps = squatW[i] >= 115 ? 3 : 5;
      sessions.push({
        id: sid,
        user_id: 'preview',
        started_at: started,
        ended_at: at(day, 17),
        title: 'Nohy',
        template_id: null,
        session_rpe: null,
        fatigue_after: 8,
        notes: '',
        exercises: [
          block(sid, idOf('Dřep'), 0, [
            { weight: squatW[i], reps },
            { weight: squatW[i], reps },
          ], started),
          block(sid, idOf('Rumunský mrtvý tah'), 1, [
            { weight: 90, reps: 8 },
            { weight: 90, reps: 8 },
          ], started),
          block(sid, idOf('Leg press'), 2, [
            { weight: 160, reps: 10 },
            { weight: 160, reps: 10 },
          ], started),
        ],
      });
    });
    const sleep = [];
    for (let i = 0; i < 14; i += 1) {
      const day = c.addDays(today, -i);
      sleep.push({
        day,
        sleep_hours: i === 0 ? 7.5 : c.round(6.8 + ((i * 3) % 5) * 0.25, 1),
        energy: i === 0 ? 7 : 5 + (i % 4),
        mood: i === 0 ? 4 : 6,
        stress: i === 0 ? 6 : 4,
        trained_manual: null,
        steps: i === 0 ? 8158 : 7000,
        source: 'obsidian',
      });
    }
    state.exercises = lib;
    state.profiles = {};
    state.sessions = sessions.map(mapSession);
    sortSessions();
    state.sleep = sleep;
    state.measurements = [
      { id: uid(), measured_on: c.addDays(today, -90), waist_cm: 83.5, chest_cm: 100, arm_l_cm: 36, hips_cm: 98, thigh_l_cm: 58, calf_cm: 38, neck_cm: 38 },
      { id: uid(), measured_on: c.addDays(today, -14), waist_cm: 81, chest_cm: 101, arm_l_cm: 36.5, hips_cm: 97, thigh_l_cm: 58.5, calf_cm: 38, neck_cm: 38 },
    ];
    state.photos = [];
    state.ready = true;
    state.error = null;
  }

  async function flush() {
    if (!api || api.preview || !api.client) return;
    const queue = await root.FitkoOffline.listQueue();
    const done = [];
    for (const item of queue) {
      let res = item.op === 'delete'
        ? await api.client.from(item.table).delete().eq('id', item.row.id)
        : await api.client.from(item.table).upsert(item.row);
      if (res.error && item.op !== 'delete' && missingColumn(res.error)) {
        notePending('setup');
        res = await api.client.from(item.table).upsert(withoutSetup(item.row));
      }
      if (res.error && item.table === 'user_exercise_profiles' && (missingTable(res.error) || missingColumn(res.error))) {
        notePending('setup');
        done.push(item.id);
        continue;
      }
      if (res.error) break;
      done.push(item.id);
    }
    await root.FitkoOffline.remove(done);
    if (done.length === queue.length) state.offline = false;
  }

  function mapProfile(row) {
    return {
      display_name: row.display_name || null,
      incline_deg: row.incline_deg == null || row.incline_deg === '' ? null : Number(row.incline_deg),
      grip: row.grip || null,
      setup_note: row.setup_note || null,
      hidden: !!row.hidden,
    };
  }

  async function loadProfiles(client) {
    state.profiles = {};
    const res = await client.from('user_exercise_profiles').select('exercise_id, display_name, incline_deg, grip, setup_note, hidden');
    if (res.error && (missingColumn(res.error) || missingTable(res.error))) {
      notePending('setup');
      return;
    }
    if (res.error) throw res.error;
    (res.data || []).forEach((row) => {
      state.profiles[row.exercise_id] = mapProfile(row);
    });
  }

  async function loadSetupColumns(client) {
    const ids = [];
    state.sessions.forEach((session) => session.exercises.forEach((block) => ids.push(block.id)));
    if (!ids.length) return;
    const res = await client.from('workout_exercises').select('id, display_name, incline_deg, grip, setup_note').in('id', ids);
    if (res.error && (missingColumn(res.error) || missingTable(res.error))) {
      notePending('setup');
      return;
    }
    if (res.error) throw res.error;
    const byId = {};
    (res.data || []).forEach((row) => { byId[row.id] = row; });
    state.sessions.forEach((session) => {
      session.exercises.forEach((block) => {
        const row = byId[block.id];
        if (!row) return;
        block.display_name = row.display_name || null;
        block.incline_deg = row.incline_deg == null ? null : Number(row.incline_deg);
        block.grip = row.grip || null;
        block.setup_note = row.setup_note || null;
      });
    });
  }

  async function loadLive() {
    const client = api.client;
    const today = api.todayISO();
    const since = calc().addDays(today, -400);
    const exercisesRes = await client
      .from('exercises')
      .select('id, owner_id, name, primary_muscle, secondary_muscles, equipment, is_bodyweight, default_rest_s')
      .order('name');
    if (exercisesRes.error && missingTable(exercisesRes.error)) {
      state.error = 'migrace';
      state.ready = true;
      return;
    }
    if (exercisesRes.error) throw exercisesRes.error;

    const embed = 'id, user_id, started_at, ended_at, title, template_id, session_rpe, fatigue_after, notes, workout_exercises(id, session_id, user_id, exercise_id, position, superset_group, notes, workout_sets(id, workout_exercise_id, user_id, set_index, set_type, weight_kg, reps, rir, rpe, duration_s, distance_m, completed, completed_at))';
    let sessionRows;
    const embedded = await client.from('workout_sessions').select(embed).gte('started_at', `${since}T00:00:00Z`).order('started_at', { ascending: false }).limit(400);
    if (!embedded.error) sessionRows = embedded.data || [];
    else if (missingTable(embedded.error)) {
      state.error = 'migrace';
      state.ready = true;
      return;
    } else {
      const plain = await client.from('workout_sessions').select('*').gte('started_at', `${since}T00:00:00Z`).order('started_at', { ascending: false }).limit(400);
      if (plain.error) throw plain.error;
      sessionRows = plain.data || [];
      const ids = sessionRows.map((row) => row.id);
      if (ids.length) {
        const blocks = await client.from('workout_exercises').select('*').in('session_id', ids);
        if (blocks.error) throw blocks.error;
        const blockIds = (blocks.data || []).map((row) => row.id);
        const sets = blockIds.length
          ? await client.from('workout_sets').select('*').in('workout_exercise_id', blockIds)
          : { data: [] };
        if (sets.error) throw sets.error;
        const setsBy = {};
        (sets.data || []).forEach((row) => {
          setsBy[row.workout_exercise_id] = setsBy[row.workout_exercise_id] || [];
          setsBy[row.workout_exercise_id].push(row);
        });
        const bySession = {};
        (blocks.data || []).forEach((row) => {
          row.workout_sets = setsBy[row.id] || [];
          bySession[row.session_id] = bySession[row.session_id] || [];
          bySession[row.session_id].push(row);
        });
        sessionRows.forEach((row) => { row.workout_exercises = bySession[row.id] || []; });
      }
    }

    async function optional(run, key) {
      const res = await run();
      if (res.error && missingTable(res.error)) {
        state.pending.push(key);
        return [];
      }
      if (res.error) throw res.error;
      return res.data || [];
    }

    state.pending = [];
    const sleepRows = await optional(
      () => client.from('sleep_logs').select('day, sleep_hours, energy, mood, stress, trained_manual, steps, source').gte('day', calc().addDays(today, -120)).order('day'),
      'sleep'
    );
    const measureRows = await optional(
      () => client.from('body_measurements').select('*').order('measured_on', { ascending: false }).limit(200),
      'body'
    );
    const photoRows = await optional(
      () => client.from('progress_photos').select('id, taken_on, pose, storage_path, width, height, weight_kg_snapshot, notes').order('taken_on', { ascending: false }).limit(200),
      'photos'
    );
    const overviewRes = await client.from('daily_overview').select('day, kcal, protein_g, weight_kg, trained').gte('day', calc().addDays(today, -120)).order('day');
    state.overview = overviewRes.error ? null : (overviewRes.data || []);

    const map = new Map();
    catalog().forEach((item) => map.set(item.id, Object.assign({ builtin: true }, item)));
    (exercisesRes.data || []).forEach((row) => map.set(row.id, mapExercise(row)));
    state.exercises = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
    state.sessions = sessionRows.map(mapSession);
    sortSessions();
    await loadProfiles(client);
    await loadSetupColumns(client);
    state.sleep = sleepRows.map((row) => ({
      day: row.day,
      sleep_hours: row.sleep_hours == null ? null : Number(row.sleep_hours),
      energy: row.energy == null ? null : Number(row.energy),
      mood: row.mood == null ? null : Number(row.mood),
      stress: row.stress == null ? null : Number(row.stress),
      trained_manual: row.trained_manual,
      steps: row.steps,
      source: row.source,
    }));
    state.measurements = measureRows;
    state.photos = photoRows;
    state.error = null;
    state.offline = false;
    state.ready = true;
    await snapshot();
  }

  async function load() {
    if (!api) return state;
    if (api.preview) {
      seedPreview();
      return state;
    }
    try {
      await flush();
      await loadLive();
    } catch (err) {
      console.warn(err);
      const cached = await root.FitkoOffline.loadSnapshot();
      if (cached) {
        applyBundle(cached);
        state.offline = true;
        state.error = null;
        state.ready = true;
      } else {
        state.error = 'sit';
        state.ready = true;
      }
    }
    return state;
  }

  const data = {
    get ready() { return state.ready; },
    get error() { return state.error; },
    get offline() { return state.offline; },
    get pending() { return state.pending; },
    get exercises() { return state.exercises; },
    get sessions() { return state.sessions; },
    get sleep() { return state.sleep; },
    get measurements() { return state.measurements; },
    get photos() { return state.photos; },
    get overview() { return state.overview; },
    init(next) { api = next; },
    load,
    flush,
    exerciseById,
    exerciseLabel,
    blockLabel,
    profileFor,
    isHidden,
    sessionById,
    findSet: (id) => {
      const found = findSet(id);
      return found ? found.set : null;
    },
    openSession,
    lastFinished,
    sessionsOn,
    previousBlock,
    priorSets,
    recentExerciseIds,
    startEmpty,
    startCopy,
    addExercise,
    addCustomExercise,
    removeExercise,
    addSet,
    touchSet,
    setExerciseNote,
    commitExerciseNote,
    patchSet,
    removeSet,
    takeSet,
    restoreSet,
    commitSetDelete,
    applyExerciseSetup,
    stageExerciseRemoval,
    undoExerciseRemoval,
    commitExerciseRemoval,
    rename,
    finish,
    discard,
    saveMeasurement,
    deleteMeasurement,
    addPhoto,
    deletePhoto,
    urlForPhoto,
    sleepOn,
  };

  root.FitkoData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
