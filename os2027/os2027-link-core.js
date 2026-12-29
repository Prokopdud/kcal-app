/* Propojeni: spolecna logika denniho zaznamu, konfliktu, planu dne, Anki a cilu. */
(function (root) {
  const MANUAL = ['app', 'obsidian'];
  const AUTO = ['health', 'anki'];
  const SOURCE_LABELS = {
    app: 'Aplikace', obsidian: 'Obsidian', health: 'Apple Zdraví', anki: 'Anki',
    calendar: 'Google Kalendář', goals: 'Cíle',
  };

  const FIELDS = {
    spanek: { label: 'Spánek', kind: 'num', min: 0, max: 24, dec: 2, auto: ['health'] },
    trenink: { label: 'Trénink', kind: 'flag' },
    trava: { label: 'Tráva', kind: 'flag' },
    nalada: { label: 'Nálada', kind: 'num', min: 1, max: 10, dec: 0 },
    energie: { label: 'Energie', kind: 'num', min: 1, max: 10, dec: 0 },
    stres: { label: 'Stres', kind: 'num', min: 1, max: 10, dec: 0 },
    kroky: { label: 'Kroky', kind: 'num', min: 0, max: 200000, dec: 0, auto: ['health'] },
    kcal: { label: 'Spáleno kcal', kind: 'num', min: 0, max: 20000, dec: 0, auto: ['health'] },
    anki: { label: 'Anki', kind: 'bool', auto: ['anki'] },
    ankiCards: { label: 'Anki karet', kind: 'num', min: 0, max: 20000, dec: 0, auto: ['anki'] },
    poznamka: { label: 'Poznámka', kind: 'text', max: 4000 },
    vaha: { label: 'Váha', kind: 'num', min: 20, max: 400, dec: 1, auto: ['health'] },
    beh: { label: 'Běh (km)', kind: 'num', min: 0, max: 300, dec: 2, auto: ['health'] },
    cteni: { label: 'Čtení (str.)', kind: 'num', min: 0, max: 3000, dec: 0 },
    malovani: { label: 'Malování', kind: 'num', min: 0, max: 100, dec: 0 },
    psani: { label: 'Psaní', kind: 'num', min: 0, max: 100, dec: 0 },
  };
  const REVIEW_FIELDS = ['spanek', 'trenink', 'trava', 'nalada', 'energie', 'stres', 'kroky', 'kcal', 'anki', 'ankiCards', 'poznamka'];
  const GOAL_FIELDS = ['beh', 'cteni', 'malovani', 'psani'];

  function normalize(field, raw) {
    const f = FIELDS[field];
    if (!f || raw == null) return null;
    if (f.kind === 'text') {
      const t = String(raw).replace(/\r\n/g, '\n').trim();
      return t ? t.slice(0, f.max) : null;
    }
    if (f.kind === 'flag' || f.kind === 'bool') {
      let b = null;
      if (typeof raw === 'boolean') b = raw;
      else {
        const t = String(raw).trim().toLowerCase();
        if (t === '1' || t === 'true' || t === 'ano') b = true;
        else if (t === '0' || t === 'false' || t === 'ne') b = false;
      }
      if (b == null) return null;
      return f.kind === 'bool' ? b : (b ? 1 : 0);
    }
    let n = raw;
    if (typeof raw === 'string') {
      const t = raw.trim().replace(/\s/g, '').replace(',', '.');
      if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
      n = Number(t);
    }
    if (typeof n !== 'number' || !Number.isFinite(n) || n < f.min || n > f.max) return null;
    const k = Math.pow(10, f.dec);
    return Math.round(n * k) / k;
  }

  const same = (a, b) => (a == null && b == null) || a === b;
  const ms = (t) => { const v = Date.parse(t || ''); return Number.isFinite(v) ? v : 0; };

  /* Jeden zaznam na (den, pole, zdroj). Starsi hodnota stejneho zdroje neprepise novejsi. */
  function putObservation(store, obs) {
    const value = normalize(obs.field, obs.value);
    if (value == null || !/^\d{4}-\d{2}-\d{2}$/.test(String(obs.day))) return false;
    if (!MANUAL.includes(obs.source) && !AUTO.includes(obs.source)) return false;
    const key = obs.day + '|' + obs.field + '|' + obs.source;
    const prev = store[key];
    if (prev && ms(prev.at) > ms(obs.at)) return false;
    if (prev && same(prev.value, value) && same(prev.base, obs.base == null ? null : normalize(obs.field, obs.base))) return false;
    store[key] = {
      day: obs.day, field: obs.field, source: obs.source, value, at: obs.at,
      base: obs.base == null ? null : normalize(obs.field, obs.base),
    };
    return true;
  }

  function resolveField(field, list, resolution) {
    const manual = list.filter((o) => MANUAL.includes(o.source)).sort((a, b) => ms(a.at) - ms(b.at) || a.source.localeCompare(b.source));
    const auto = list.filter((o) => AUTO.includes(o.source));
    const pack = (o, conflict) => ({
      value: o.value, source: o.source, at: o.at, manual: MANUAL.includes(o.source),
      conflict: conflict || null,
      others: list.filter((x) => x !== o).map((x) => ({ source: x.source, value: x.value, at: x.at })),
    });
    if (manual.length === 1) return pack(manual[0]);
    if (manual.length > 1) {
      const older = manual[manual.length - 2];
      const newer = manual[manual.length - 1];
      if (same(older.value, newer.value)) return pack(newer);
      if (newer.base != null && same(newer.base, older.value)) return pack(newer);
      if (resolution) {
        const chosen = manual.find((o) => o.source === resolution.source);
        const other = manual.find((o) => o.source !== resolution.source);
        if (chosen && other && ms(other.at) <= ms(resolution.at)) return pack(chosen);
      }
      return pack(older, [older, newer].map((o) => ({ source: o.source, value: o.value, at: o.at })));
    }
    if (!auto.length) return null;
    const order = (FIELDS[field] && FIELDS[field].auto) || [];
    const rank = (s) => { const i = order.indexOf(s); return i < 0 ? order.length : i; };
    auto.sort((a, b) => rank(a.source) - rank(b.source) || ms(b.at) - ms(a.at));
    return pack(auto[0]);
  }

  /* Normalizovany denni zaznam: { den: { den, fields: { pole: { value, source, at, conflict, others } } } } */
  function buildDays(store, resolutions) {
    const grouped = {};
    Object.values(store || {}).forEach((o) => {
      const d = grouped[o.day] || (grouped[o.day] = {});
      (d[o.field] || (d[o.field] = [])).push(o);
    });
    const out = {};
    Object.keys(grouped).sort().forEach((day) => {
      const fields = {};
      Object.keys(grouped[day]).forEach((f) => {
        const r = resolveField(f, grouped[day][f], resolutions && resolutions[day + '|' + f]);
        if (r) fields[f] = r;
      });
      out[day] = { day, fields };
    });
    return out;
  }

  function conflicts(days) {
    const list = [];
    Object.values(days).forEach((d) => Object.keys(d.fields).forEach((f) => {
      if (d.fields[f].conflict) list.push({ day: d.day, field: f, options: d.fields[f].conflict });
    }));
    return list;
  }

  const val = (days, day, f) => (days[day] && days[day].fields[f] ? days[day].fields[f].value : null);

  /* Ktera pole uzivatel opravdu zmenil. */
  function manualEdits(baseline, entry, touched) {
    const out = [];
    REVIEW_FIELDS.concat(GOAL_FIELDS).forEach((f) => {
      if (!(f in entry)) return;
      const v = normalize(f, entry[f]);
      if (v == null) return;
      const b = baseline ? normalize(f, baseline[f]) : null;
      if (!same(v, b) || (touched && touched[f])) out.push({ field: f, value: v, base: b });
    });
    return out;
  }

  /* ---------- Kalendar ---------- */
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function isExam(title) {
    return /(zkous|zapoc|kolokvi|prijimac|\btest\b|\bexam\b|\bquiz\b|pisemk)/.test(fold(title));
  }
  function hash(s) {
    let h = 5381;
    const t = String(s);
    for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function dayDiff(from, to) {
    const p = (x) => { const a = x.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); };
    return Math.round((p(to) - p(from)) / 86400000);
  }
  function shiftDay(iso, n) {
    const a = iso.split('-').map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)).toISOString().slice(0, 10);
  }
  function czDate(iso) {
    const a = iso.split('-').map(Number);
    const wd = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'][new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay()];
    return wd + ' ' + a[2] + '. ' + a[1] + '.';
  }
  function upcomingExams(events, today, horizon) {
    return (events || []).filter((e) => (e.is_exam || isExam(e.title)) && e.day >= today && dayDiff(today, e.day) <= (horizon || 60))
      .sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || '')));
  }
  function examItems(events, today) {
    return upcomingExams(events, today, 90).slice(0, 20).map((e) => ({
      id: 'calx-' + hash(e.uid), date: czDate(e.day), title: (e.time ? e.time + ' ' : '') + e.title,
    }));
  }

  /* ---------- Plan dne ---------- */
  function suggestEnergy(days, today, sleepGoal) {
    const sleep = val(days, today, 'spanek');
    const energy = val(days, today, 'energie');
    const stress = val(days, today, 'stres');
    if (sleep == null && energy == null) return null;
    const goal = Number(sleepGoal) || 8;
    const reasons = [];
    let s = null;
    if (sleep != null) {
      s = Math.max(15, Math.min(95, 70 + (sleep - goal) * 15));
      reasons.push('spánek ' + String(sleep).replace('.', ',') + ' h');
    }
    let score = s;
    if (energy != null) {
      const e = energy * 10;
      score = s == null ? e : (s + e) / 2;
      reasons.push('energie ' + energy + '/10');
    }
    if (stress != null && stress >= 8) { score -= 10; reasons.push('stres ' + stress + '/10'); }
    score = Math.max(10, Math.min(100, Math.round(score / 5) * 5));
    return { energy: score, level: score <= 40 ? 1 : score >= 85 ? 3 : 2, reason: reasons.join(', ') };
  }

  function isStudyTask(t) {
    return t.areaId === 'anatomie' || t.areaId === 'medicina' || /(anki|ucen|studi|opak|zkous|anatom|chemi|biolog|fyzik)/.test(fold(t.title));
  }

  function studyBoost(events, today) {
    const next = upcomingExams(events, today, 14)[0];
    if (!next) return null;
    const d = dayDiff(today, next.day);
    return { exam: next, days: d, boost: d <= 2 ? 40 : d <= 7 ? 25 : 15 };
  }

  /* ---------- Anki ---------- */
  function deckMastery(d) {
    const total = Number(d.total) || 0;
    if (!total) return 0;
    const score = ((Number(d.mature) || 0) + (Number(d.young) || 0) * 0.6 + (Number(d.learning) || 0) * 0.25) / total;
    return Math.max(0, Math.min(100, Math.round(score * 100)));
  }
  function masteryLevel(pct) {
    if (pct < 28) return 0;
    if (pct < 60) return 1;
    if (pct < 86) return 2;
    return 3;
  }
  function subjectOf(deck) { return String(deck || '').split('::')[0]; }
  function subjects(decks) {
    const map = {};
    (decks || []).forEach((d) => {
      const s = subjectOf(d.deck);
      const m = map[s] || (map[s] = { subject: s, total: 0, new: 0, learning: 0, young: 0, mature: 0, due: 0, reviewed: 0 });
      ['total', 'new', 'learning', 'young', 'mature', 'due', 'reviewed'].forEach((k) => { m[k] += Number(d[k]) || 0; });
    });
    return Object.values(map).filter((m) => m.total > 0).map((m) => Object.assign(m, { mastery: deckMastery(m) }))
      .sort((a, b) => b.total - a.total);
  }
  function areaForDeck(deck, areas) {
    const f = fold(deck);
    const ids = (areas || []).map((a) => a.id);
    const direct = (areas || []).find((a) => f.includes(fold(a.shortLabel || a.label)) || f.includes(fold(a.id)));
    if (direct) return direct.id;
    if (/(anatom|latin|masaz|fbmi)/.test(f) && ids.includes('anatomie')) return 'anatomie';
    if (/(biolog|chemi|fyzik|medic|medina|prijim)/.test(f) && ids.includes('medicina')) return 'medicina';
    return ids.includes('anatomie') ? 'anatomie' : ids[0];
  }

  /* ---------- Cile ---------- */
  function guessGoalFields(goal) {
    const t = fold(goal.title + ' ' + (goal.unit || ''));
    const out = [];
    if (/(beh|bez|\bkm\b|run)/.test(t)) out.push('beh');
    if (/(cten|cti|knih|str\.|stran)/.test(t)) out.push('cteni');
    if (/(malov|kresl|obraz|skic)/.test(t)) out.push('malovani');
    if (/(psan|basn|basen|povid|denik)/.test(t)) out.push('psani');
    return out;
  }
  function goalSum(days, fields, since) {
    let sum = 0;
    Object.keys(days).forEach((day) => {
      if (day < since) return;
      fields.forEach((f) => { const v = val(days, day, f); if (v != null) sum += v; });
    });
    return Math.round(sum * 100) / 100;
  }
  function linkGoal(goal, fields, days, today) {
    return { fields: fields.slice(), base: Number(goal.current) || 0, since: today, offset: goalSum(days, fields, today), applied: Number(goal.current) || 0 };
  }
  function applyGoal(goal, link, days) {
    const cur = Number(goal.current) || 0;
    if (link.applied != null && cur !== link.applied) link.base = Math.round((link.base + (cur - link.applied)) * 100) / 100;
    const next = Math.max(0, Math.round((link.base + goalSum(days, link.fields, link.since) - (link.offset || 0)) * 100) / 100);
    link.applied = next;
    goal.current = next;
    return next;
  }

  /* ---------- Stav zdroju ---------- */
  function sourceStatus(info, now) {
    const i = info || {};
    if (i.error) return { state: 'error', label: 'Chyba', detail: i.error, at: i.lastSync || null };
    if (!i.lastSync) return { state: 'waiting', label: 'Čeká na nastavení', detail: i.prepared ? 'Připraveno, zatím nepřišla žádná data.' : '', at: null };
    const age = (now || Date.now()) - ms(i.lastSync);
    if (i.staleHours && age > i.staleHours * 3600000) {
      return { state: 'error', label: 'Chyba', detail: 'Data nepřišla déle než ' + i.staleHours + ' h. Zkontrolujte nastavení.', at: i.lastSync };
    }
    return { state: 'connected', label: 'Připojeno', detail: i.detail || '', at: i.lastSync };
  }

  /* ---------- Promitnuti do stavu aplikace ---------- */
  function linkState(st) {
    const l = st.link && typeof st.link === 'object' ? st.link : (st.link = {});
    ['applied', 'goals', 'goalsOff', 'skills', 'plan', 'dismissed'].forEach((k) => { if (!l[k] || typeof l[k] !== 'object') l[k] = {}; });
    return l;
  }

  /* Zapise vyresene hodnoty do dailyReviews. Hodnotu, kterou jsme nezapsali my a lisi se, neprepise. */
  function projectReviews(st, days) {
    const l = linkState(st);
    st.dailyReviews = st.dailyReviews || {};
    const kept = [];
    Object.keys(days).forEach((day) => {
      const fields = days[day].fields;
      const keys = REVIEW_FIELDS.filter((f) => fields[f]);
      if (!keys.length) return;
      if (!st.dailyReviews[day]) {
        if (l.applied[day] && l.applied[day].datum) { l.dismissed['rev-' + day] = true; }
        if (l.dismissed['rev-' + day]) return;
        // Grafy potrebuji uplny den. Neuplny den jen predvyplni formular.
        if (!['spanek', 'nalada', 'energie', 'stres'].every((f) => fields[f])) return;
        st.dailyReviews[day] = { datum: day, trenink: 0, trava: 0, kroky: '', kcal: '', anki: false, ankiCards: '', poznamka: '' };
        l.applied[day] = Object.assign({}, st.dailyReviews[day]);
      }
      delete l.dismissed['rev-' + day];
      const row = st.dailyReviews[day];
      const ap = l.applied[day] || (l.applied[day] = {});
      ap.datum = day;
      keys.forEach((f) => {
        const v = fields[f].value;
        const cur = normalize(f, row[f]);
        if (same(cur, v)) { ap[f] = v; return; }
        if (cur == null || (f in ap && same(cur, normalize(f, ap[f])))) { row[f] = v; ap[f] = v; return; }
        kept.push({ day, field: f, current: cur, incoming: v, source: fields[f].source });
      });
    });
    return kept;
  }

  function projectPlan(st, days, events, today, calendarOn) {
    const l = linkState(st);
    const p = l.plan;
    const sleep = val(days, today, 'spanek');
    if (sleep != null) {
      st.sleepHours = sleep;
      const hist = [];
      for (let i = 6; i >= 0; i--) { const v = val(days, shiftDay(today, -i), 'spanek'); if (v != null) hist.push(v); }
      if (hist.length >= 3) st.sleepHistory = hist;
    }
    const sug = suggestEnergy(days, today, st.sleepGoal);
    if (p.energyDay === today && p.energy != null && st.energy !== p.energy) p.manualEnergyDay = today;
    if (sug && p.manualEnergyDay !== today) {
      st.energy = sug.energy;
      st.energyLevel = sug.level;
      p.energy = sug.energy;
      p.energyDay = today;
    }

    st.planner = st.planner || [];
    if (calendarOn) {
      const prevIds = p.calIds || [];
      prevIds.forEach((id) => { if (!st.planner.some((t) => t.id === id)) l.dismissed[id] = today; });
      const todays = (events || []).filter((e) => e.day === today);
      const want = todays.map((e) => ({ e, id: 'cal-' + hash(e.uid) })).filter((x) => !l.dismissed[x.id]);
      const wantIds = new Set(want.map((x) => x.id));
      st.planner = st.planner.filter((t) => !(String(t.id).startsWith('cal-') && prevIds.includes(t.id) && !wantIds.has(t.id)));
      want.slice().reverse().forEach(({ e, id }) => {
        const ex = st.planner.find((t) => t.id === id);
        const item = { id, title: e.title, time: e.time || '', fixed: true, minEnergy: 0, areaId: isExam(e.title) ? 'anatomie' : 'telo', duration: 'Google Kalendář' };
        if (!ex) st.planner.unshift(item);
      });
      p.calIds = want.map((x) => x.id);
    }

    const boost = calendarOn ? studyBoost(events, today) : null;
    const orig = p.boosted || {};
    st.planner.forEach((t) => {
      const o = orig[t.id];
      if (o && t.minEnergy === o.applied) t.minEnergy = o.base;
    });
    p.boosted = {};
    if (boost) {
      const study = [];
      st.planner.forEach((t) => {
        if (t.fixed || !isStudyTask(t)) return;
        const base = Number(t.minEnergy) || 0;
        const applied = Math.max(0, base - boost.boost);
        p.boosted[t.id] = { base, applied };
        t.minEnergy = applied;
        study.push(t);
      });
      const key = today + '|' + boost.exam.uid;
      if (p.boostKey !== key) {
        const fixed = st.planner.filter((t) => t.fixed);
        const rest = st.planner.filter((t) => !t.fixed && !study.includes(t));
        st.planner = fixed.concat(study, rest);
        p.boostKey = key;
      }
    }
    return { energy: sug, boost, manualEnergy: p.manualEnergyDay === today };
  }

  function projectAnki(st, decks) {
    const l = linkState(st);
    const subs = subjects(decks);
    if (!subs.length) return subs;
    subs.slice(0, 12).forEach((s) => {
      const id = 'anki-' + hash(s.subject);
      const lvl = masteryLevel(s.mastery);
      let skill = null;
      (st.areas || []).forEach((a) => { const f = (a.skills || []).find((k) => k.id === id); if (f) skill = f; });
      const rec = l.skills[id];
      if (!skill) {
        if (rec) return; // uzivatel dovednost smazal
        const area = (st.areas || []).find((a) => a.id === areaForDeck(s.subject, st.areas));
        if (!area) return;
        area.skills = area.skills || [];
        area.skills.push({ id, text: 'Anki: ' + s.subject, mastery: lvl });
        l.skills[id] = { applied: lvl };
        return;
      }
      if (rec && skill.mastery === rec.applied) { skill.mastery = lvl; rec.applied = lvl; }
    });
    const anat = subs.find((s) => fold(s.subject).includes('anatom'));
    if (anat) {
      const learned = Math.max(0, anat.total - anat.new);
      if (l.anatApplied == null || st.anatomyCardsDone === l.anatApplied) {
        st.anatomyCardsDone = Math.min(1658, learned);
        l.anatApplied = st.anatomyCardsDone;
      }
    }
    return subs;
  }

  function projectGoals(st, days, today) {
    const l = linkState(st);
    const hasData = (fields) => Object.values(days).some((d) => fields.some((f) => d.fields[f]));
    (st.goals2027 || []).forEach((g) => {
      let link = l.goals[g.id];
      if (!link && !l.goalsOff[g.id]) {
        const fields = guessGoalFields(g);
        if (fields.length && hasData(fields) && g.unit !== '%') {
          link = l.goals[g.id] = linkGoal(g, fields, days, today);
          link.offset = 0; // dnesni zaznam se zapocita
        }
      }
      if (link) applyGoal(g, link, days);
    });
    return Object.keys(l.goals).filter((id) => (st.goals2027 || []).some((g) => g.id === id)).length;
  }

  const api = {
    linkState, projectReviews, projectPlan, projectAnki, projectGoals,
    MANUAL, AUTO, SOURCE_LABELS, FIELDS, REVIEW_FIELDS, GOAL_FIELDS,
    normalize, putObservation, resolveField, buildDays, conflicts, val, manualEdits,
    fold, isExam, hash, dayDiff, shiftDay, czDate, upcomingExams, examItems,
    suggestEnergy, isStudyTask, studyBoost,
    deckMastery, masteryLevel, subjectOf, subjects, areaForDeck,
    guessGoalFields, goalSum, linkGoal, applyGoal, sourceStatus,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OS2027LinkCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
