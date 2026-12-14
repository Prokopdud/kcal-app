/* Čisté výpočty Fitka: e1RM (Epley), průměry, objem. Bez DOM a bez sítě. */
(function (root) {
  function parseNum(value) {
    if (typeof value === 'number') return value;
    if (value == null) return NaN;
    const text = String(value).trim().replace(/\s/g, '').replace(',', '.');
    if (!text) return NaN;
    return Number(text);
  }

  function round(n, digits) {
    const p = 10 ** (digits ?? 0);
    return Math.round(Number(n) * p) / p;
  }

  function addDays(iso, days) {
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + days);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${mm}-${dd}`;
  }

  function weekStart(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const day = new Date(y, m - 1, d).getDay();
    const diff = day === 0 ? -6 : 1 - day;
    return addDays(iso, diff);
  }

  function weekday(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  }

  function pragueDay(value) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Prague',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(value));
    const get = (type) => parts.find((part) => part.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  }

  function fold(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function formatNum(n, digits) {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    return Number(n).toLocaleString('cs-CZ', {
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? 0,
    });
  }

  function formatKg(n) {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    const v = round(n, 1);
    const digits = Number.isInteger(v) ? 0 : 1;
    return formatNum(v, digits);
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.round(Number(ms) / 1000));
    const s = total % 60;
    const m = Math.floor(total / 60);
    if (m >= 60) {
      const h = Math.floor(m / 60);
      return `${h}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /* Epley, jen série 1–10 opakování. Nad 10 vrací null (v UI zůstane nejlepší série). */
  function e1rm(weight, reps) {
    const w = Number(weight);
    const r = Number(reps);
    if (!Number.isFinite(w) || !Number.isFinite(r)) return null;
    if (w <= 0 || r < 1 || r > 10) return null;
    return round(w * (1 + r / 30), 1);
  }

  function countsForVolume(set) {
    return !!(set && set.completed && set.set_type !== 'warmup');
  }

  function bestE1rm(sets) {
    let best = null;
    (sets || []).forEach((set) => {
      if (!countsForVolume(set)) return;
      const est = e1rm(set.weight_kg, set.reps);
      if (est == null) return;
      if (!best || est > best.e1rm) best = { e1rm: est, set };
    });
    return best;
  }

  function bestWeightSet(sets) {
    let best = null;
    (sets || []).forEach((set) => {
      if (!countsForVolume(set) || !(Number(set.weight_kg) > 0)) return;
      const reps = Number(set.reps) || 0;
      if (!best || set.weight_kg > best.weight_kg || (set.weight_kg === best.weight_kg && reps > best.reps)) {
        best = { weight_kg: Number(set.weight_kg), reps, set };
      }
    });
    return best;
  }

  function prAgainst(set, priorSets) {
    if (!countsForVolume(set)) return null;
    const est = e1rm(set.weight_kg, set.reps);
    if (est == null) return null;
    let prev = null;
    (priorSets || []).forEach((item) => {
      if (!countsForVolume(item)) return;
      const value = e1rm(item.weight_kg, item.reps);
      if (value != null && (prev == null || value > prev)) prev = value;
    });
    if (prev != null && est <= prev + 0.05) return null;
    return { e1rm: est, delta: prev == null ? null : round(est - prev, 1), weight_kg: Number(set.weight_kg), reps: Number(set.reps) };
  }

  function sessionTotals(session) {
    let tonnage = 0;
    let sets = 0;
    (session.exercises || []).forEach((exercise) => {
      (exercise.sets || []).forEach((set) => {
        if (!countsForVolume(set)) return;
        sets += 1;
        const w = Number(set.weight_kg);
        const r = Number(set.reps);
        if (w > 0 && r > 0) tonnage += w * r;
      });
    });
    return { tonnage: Math.round(tonnage), sets };
  }

  function rollingAverage(rows) {
    return rows.map((row) => {
      const start = addDays(row.date, -6);
      const slice = rows.filter((item) => item.date >= start && item.date <= row.date);
      const avg = slice.reduce((sum, item) => sum + Number(item.kg), 0) / slice.length;
      return round(avg, 2);
    });
  }

  function muscleVolume(sessions, fromIso, toIso, byId) {
    const totals = {};
    (sessions || []).forEach((session) => {
      if (!session.ended_at) return;
      const day = pragueDay(session.started_at);
      if (day < fromIso || day > toIso) return;
      (session.exercises || []).forEach((exercise) => {
        const meta = byId[exercise.exercise_id];
        if (!meta) return;
        const working = (exercise.sets || []).filter(countsForVolume).length;
        if (!working) return;
        totals[meta.muscle] = (totals[meta.muscle] || 0) + working;
        (meta.secondary || []).forEach((muscle) => {
          totals[muscle] = (totals[muscle] || 0) + working * 0.5;
        });
      });
    });
    return totals;
  }

  function seriesForExercise(sessions, exerciseId) {
    const points = [];
    (sessions || []).forEach((session) => {
      if (!session.ended_at) return;
      const exercise = (session.exercises || []).find((item) => item.exercise_id === exerciseId);
      if (!exercise) return;
      const best = bestE1rm(exercise.sets);
      const heavy = bestWeightSet(exercise.sets);
      if (!best && !heavy) return;
      points.push({
        date: pragueDay(session.started_at),
        at: session.started_at,
        e1rm: best ? best.e1rm : null,
        weight_kg: heavy ? heavy.weight_kg : null,
        reps: heavy ? heavy.reps : null,
      });
    });
    points.sort((a, b) => (a.at < b.at ? -1 : 1));
    return points;
  }

  const api = {
    parseNum,
    round,
    addDays,
    weekStart,
    weekday,
    pragueDay,
    fold,
    formatNum,
    formatKg,
    formatClock,
    e1rm,
    countsForVolume,
    bestE1rm,
    bestWeightSet,
    prAgainst,
    sessionTotals,
    rollingAverage,
    muscleVolume,
    seriesForExercise,
  };
  root.GymCalc = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
