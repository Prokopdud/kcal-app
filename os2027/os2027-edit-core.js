/* Logika uprav gesty pro Osobni aplikaci 2027 (bez zavislosti na DOM) */
(function (root) {
  const BLOCKS = [
    { id: 'morning', label: 'Start dne', desc: 'Ranní karta a úroveň energie' },
    { id: 'dnesHero', label: 'Dnes a úkoly', desc: 'Skóre dne a hlavní úkoly' },
    { id: 'visual', label: 'Životní oblasti', desc: '3D cesta, radar, strom a Sisyfové' },
    { id: 'goals', label: 'Cíle 2027', desc: 'Dlouhodobé cíle s postupem' },
    { id: 'milestones', label: 'Milníky', desc: 'Odpočet důležitých dat' },
    { id: 'widgets', label: 'Mini widgety', desc: 'Voda, spánek, váha a čtení' },
    { id: 'matrix', label: 'Návyky', desc: 'Týdenní matice návyků' },
    { id: 'review', label: 'Denní review', desc: 'Graf nálady, energie a stresu' },
    { id: 'now', label: 'Co mám teď dělat?', desc: 'Doporučený další krok' },
    { id: 'daily', label: 'Denní a kreativní cíle', desc: 'Malé cíle na každý den', extra: true },
    { id: 'reading', label: 'Čtení', desc: 'Seznam knih a rozečtených textů', extra: true },
  ];
  const MINIS = [
    { id: 'water', label: 'Voda', desc: 'Počítadlo sklenic vody' },
    { id: 'sleep', label: 'Spánek', desc: 'Spánek a spánkový dluh' },
    { id: 'weight', label: 'Váha a kalorie', desc: 'Přehled z kalorického deníku' },
    { id: 'read', label: 'Čtení a studium', desc: 'Minuty čtení za den' },
  ];
  const SIZES = ['s', 'm', 'l'];
  const DEFAULT_ORDER = ['morning', 'dnesHero', 'visual', 'goals', 'milestones', 'widgets', 'matrix', 'review', 'now'];

  let seq = 0;
  function newId(prefix) {
    seq += 1;
    return prefix + '-' + Date.now().toString(36) + '-' + seq.toString(36) + Math.random().toString(36).slice(2, 5);
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function arr(st, key) { if (!Array.isArray(st[key])) st[key] = []; return st[key]; }
  function obj(st, key) { if (!st[key] || typeof st[key] !== 'object' || Array.isArray(st[key])) st[key] = {}; return st[key]; }
  function localIso(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function num(v, fallback) {
    if (v === '' || v == null) return fallback;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    const full = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
    try {
      const p = new URL(full);
      return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : '';
    } catch (_e) { return ''; }
  }
  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  /* Vychozi seznamy z kodu se ukladaji jako zmeny, aby nove vychozi polozky zustaly dostupne */
  function overlay(st, key) {
    const o = obj(st, key);
    if (!o.edits || typeof o.edits !== 'object') o.edits = {};
    if (!Array.isArray(o.removed)) o.removed = [];
    if (!Array.isArray(o.added)) o.added = [];
    if (!Array.isArray(o.order)) o.order = [];
    return o;
  }
  function overlayList(st, key, defaults) {
    const o = st[key];
    if (!o || typeof o !== 'object') return defaults.map((d) => Object.assign({}, d));
    const removed = Array.isArray(o.removed) ? o.removed : [];
    const edits = o.edits || {};
    const base = defaults.filter((d) => !removed.includes(d.id)).map((d) => Object.assign({}, d, edits[d.id] || {}, { id: d.id }));
    const all = base.concat((o.added || []).map((d) => Object.assign({}, d)));
    const order = Array.isArray(o.order) ? o.order : [];
    if (!order.length) return all;
    const rank = (id, i) => { const r = order.indexOf(id); return r < 0 ? order.length + i : r; };
    return all.map((x, i) => ({ x, r: rank(x.id, i) })).sort((a, b) => a.r - b.r).map((e) => e.x);
  }
  function examDefaults(src) { return (src || []).map((e) => ({ id: e.id, date: e.date, title: e.title })); }
  function pageDefaults(src) { return (src || []).map((p) => ({ id: 'pg-' + hash(String(p.url || p.title)), title: p.title, cat: p.cat, url: p.url })); }
  function exams(st, src) { return overlayList(st, 'examEdits', examDefaults(src)); }
  function pages(st, src) { return overlayList(st, 'pageEdits', pageDefaults(src)); }

  function overlayStore(st, key, defaults) {
    return {
      list: () => overlayList(st, key, defaults),
      add(item) { overlay(st, key).added.push(item); },
      update(id, patch) {
        const o = overlay(st, key);
        const own = o.added.find((x) => x.id === id);
        if (own) Object.assign(own, patch, { id });
        else o.edits[id] = Object.assign({}, o.edits[id] || {}, patch);
      },
      remove(id) {
        const o = overlay(st, key);
        if (o.added.some((x) => x.id === id)) o.added = o.added.filter((x) => x.id !== id);
        else if (!o.removed.includes(id)) o.removed.push(id);
      },
      reorder(ids) { overlay(st, key).order = ids.slice(); },
      snapshot: () => clone(st[key] || null),
      restore(s) { if (s) st[key] = clone(s); else delete st[key]; },
    };
  }
  function arrayStore(get, set) {
    return {
      list: () => get(),
      add(item) { get().push(item); },
      update(id, patch) { const it = get().find((x) => x.id === id); if (it) Object.assign(it, patch, { id }); },
      remove(id) { set(get().filter((x) => x.id !== id)); },
      reorder(ids) {
        const cur = get();
        const byId = new Map(cur.map((x) => [x.id, x]));
        const next = ids.map((id) => byId.get(id)).filter(Boolean);
        cur.forEach((x) => { if (!ids.includes(x.id)) next.push(x); });
        set(next);
      },
      snapshot: () => clone(get()),
      restore(s) { set(clone(s)); },
    };
  }

  const T = (key, label, extra) => Object.assign({ key, label, type: 'text' }, extra || {});
  const N = (key, label, min, max, extra) => Object.assign({ key, label, type: 'number', min, max }, extra || {});
  const B = (key, label) => ({ key, label, type: 'bool' });
  const S = (key, label, options) => ({ key, label, type: 'select', options });

  const LISTS = {
    habits: {
      title: 'Návyk', addTitle: 'Nový návyk', prefix: 'h', nameKey: 'title',
      fields: () => [T('title', 'Název', { required: true }), T('minLabel', 'Minimální verze pro dny s nízkou energií'),
        N('targetPerWeek', 'Kolikrát týdně', 1, 7), N('xp', 'Body XP', 0, 500), B('paused', 'Pozastaveno')],
      defaults: () => ({ title: '', minLabel: '', targetPerWeek: 7, xp: 15, paused: false, days: [0, 0, 0, 0, 0, 0, 0] }),
    },
    top3: {
      title: 'Úkol', addTitle: 'Nový úkol', prefix: 't', nameKey: 'title',
      fields: () => [T('title', 'Úkol', { required: true }), T('tag', 'Kategorie'), B('done', 'Splněno')],
      defaults: () => ({ title: '', tag: 'Osobní', done: false }),
    },
    goals2027: {
      title: 'Cíl', addTitle: 'Nový cíl', prefix: 'g', nameKey: 'title',
      fields: () => [T('title', 'Cíl', { required: true }), N('current', 'Aktuální hodnota', 0, 1e7), N('target', 'Cílová hodnota', 0.1, 1e7),
        T('unit', 'Jednotka'), N('step', 'Krok tlačítka +', 0.1, 1e7)],
      defaults: () => ({ title: '', current: 0, target: 100, unit: '%', step: 10 }),
    },
    dailyGoals: {
      title: 'Denní cíl', addTitle: 'Nový denní cíl', prefix: 'dg', nameKey: 'title',
      fields: () => [T('title', 'Cíl', { required: true }), S('category', 'Druh', ['Kreativní', 'Pohyb', 'Čtení', 'Osobní', 'Studium']),
        T('note', 'Poznámka'), B('doneToday', 'Dnes splněno')],
      defaults: () => ({ title: '', category: 'Kreativní', note: '', doneDate: '' }),
    },
    readingItems: {
      title: 'Čtení', addTitle: 'Nová kniha', prefix: 'rd', nameKey: 'title',
      fields: () => [T('title', 'Název', { required: true }), T('author', 'Autor'), N('current', 'Přečteno', 0, 1e6),
        N('total', 'Celkem', 1, 1e6), T('unit', 'Jednotka'), N('step', 'Krok tlačítka +', 1, 1e6)],
      defaults: () => ({ title: '', author: '', current: 0, total: 200, unit: 'str.', step: 10 }),
    },
    milestones: {
      title: 'Milník', addTitle: 'Nový milník', prefix: 'ms', nameKey: 'title',
      fields: () => [T('title', 'Milník', { required: true }), { key: 'date', label: 'Datum', type: 'date', required: true }, N('readiness', 'Připravenost (%)', 0, 100)],
      defaults: () => ({ title: '', date: localIso(), readiness: 0 }),
    },
    exams: {
      title: 'Zkouška', addTitle: 'Nová zkouška', prefix: 'ex', nameKey: 'title',
      fields: () => [T('title', 'Zkouška', { required: true }), T('date', 'Termín', { required: true, placeholder: 'např. Po 4. 1.' }), B('done', 'Splněno')],
      defaults: () => ({ title: '', date: '' }),
    },
    pages: {
      title: 'Odkaz', addTitle: 'Nový odkaz', prefix: 'pg', nameKey: 'title',
      fields: () => [T('title', 'Název', { required: true }), S('cat', 'Kategorie', ['Kvízy', 'Anatomie', 'Plán']), { key: 'url', label: 'Adresa odkazu', type: 'url', required: true }],
      defaults: () => ({ title: '', cat: 'Kvízy', url: '' }),
    },
    planner: {
      title: 'Plánovaný úkol', addTitle: 'Nový úkol do plánu', prefix: 'p', nameKey: 'title',
      fields: (st) => [T('title', 'Úkol', { required: true }), T('time', 'Čas', { placeholder: 'např. 10:00' }), T('duration', 'Délka'),
        N('minEnergy', 'Minimální energie (%)', 0, 100), S('areaId', 'Oblast', (st.areas || []).map((a) => [a.id, a.label])),
        B('fixed', 'Pevný termín'), B('done', 'Splněno')],
      defaults: (st) => ({ title: '', time: '', duration: '30 min', minEnergy: 0, areaId: st.areas && st.areas[0] ? st.areas[0].id : '', fixed: false }),
    },
    areas: {
      title: 'Životní oblast', addTitle: 'Nová životní oblast', prefix: 'area', nameKey: 'label',
      fields: () => [T('label', 'Název', { required: true }), T('shortLabel', 'Krátký název'), N('level', 'Úroveň', 1, 99), T('nextGoal', 'Další cíl')],
      defaults: () => ({ label: '', shortLabel: '', level: 1, nextGoal: '', skills: [] }),
    },
    skills: {
      title: 'Dovednost', addTitle: 'Nová dovednost', prefix: 'sk', nameKey: 'text',
      fields: (st) => [T('text', 'Dovednost', { required: true }),
        S('mastery', 'Jak to umíte', [['0', 'Ještě neumím'], ['1', 'Učím se'], ['2', 'Umím'], ['3', 'Snadné']]),
        S('areaId', 'Oblast', (st.areas || []).map((a) => [a.id, a.label]))],
      defaults: (st, ctx) => ({ text: '', mastery: 0, areaId: ctx }),
    },
    reviews: {
      title: 'Denní review', addTitle: 'Nové denní review', prefix: 'rv', nameKey: 'datum', noReorder: true,
      fields: () => [{ key: 'datum', label: 'Datum', type: 'date', required: true }, N('spanek', 'Spánek (h)', 0, 24), N('nalada', 'Nálada (1 až 10)', 1, 10),
        N('energie', 'Energie (1 až 10)', 1, 10), N('stres', 'Stres (1 až 10)', 1, 10), N('kroky', 'Kroky', 0, 200000), N('kcal', 'Kalorie', 0, 20000),
        N('ankiCards', 'Karty Anki', 0, 10000), B('trenink', 'Trénink'), B('anki', 'Anki'), B('trava', 'Tráva'), T('poznamka', 'Poznámka')],
      defaults: () => ({ datum: localIso(), spanek: 8, nalada: 7, energie: 7, stres: 4, kroky: 0, kcal: 0, ankiCards: 0, trenink: 0, anki: false, trava: 0, poznamka: '' }),
    },
  };

  function store(st, kind, ctx, src) {
    src = src || {};
    if (kind === 'exams') return overlayStore(st, 'examEdits', examDefaults(src.exams));
    if (kind === 'pages') return overlayStore(st, 'pageEdits', pageDefaults(src.pages));
    if (kind === 'skills') {
      const area = (st.areas || []).find((a) => a.id === ctx);
      if (!area) return null;
      return arrayStore(() => arr(area, 'skills'), (v) => { area.skills = v; });
    }
    if (kind === 'reviews') {
      const map = () => obj(st, 'dailyReviews');
      return {
        list: () => Object.keys(map()).sort().reverse().map((k) => Object.assign({}, map()[k], { id: k })),
        add(item) { const c = Object.assign({}, item); delete c.id; map()[c.datum] = c; },
        update(id, patch) {
          const c = Object.assign({}, map()[id], patch); delete c.id;
          if (c.datum !== id) delete map()[id];
          map()[c.datum] = c;
        },
        remove(id) { delete map()[id]; },
        reorder() {},
        snapshot: () => clone(map()),
        restore(s) { st.dailyReviews = clone(s); },
      };
    }
    return arrayStore(() => arr(st, kind), (v) => { st[kind] = v; });
  }

  function find(st, kind, id, ctx, src) {
    const s = store(st, kind, ctx, src);
    return s ? s.list().find((x) => x.id === id) || null : null;
  }

  function formValues(st, kind, id, ctx, src) {
    const def = LISTS[kind];
    const item = id ? find(st, kind, id, ctx, src) : null;
    const v = Object.assign({}, item || def.defaults(st, ctx));
    if (kind === 'exams') v.done = Boolean(id && (st.doneExams || []).includes(id));
    if (kind === 'planner') v.done = Boolean(id && (st.donePlanner || []).includes(id));
    if (kind === 'dailyGoals') v.doneToday = v.doneDate === localIso();
    if (kind === 'skills') { v.areaId = ctx; v.mastery = String(Number(v.mastery) || 0); }
    if (kind === 'reviews') { v.trenink = Number(v.trenink) === 1; v.trava = Number(v.trava) === 1; v.anki = Boolean(v.anki); }
    return v;
  }

  function setFlag(st, key, id, on) {
    const list = arr(st, key).filter((x) => x !== id);
    if (on) list.push(id);
    st[key] = list;
  }

  /* Ulozi novou nebo upravenou polozku. Vraci { ok, id } nebo { ok:false, error } */
  function saveItem(st, kind, id, raw, ctx, src) {
    const def = LISTS[kind];
    const s = store(st, kind, ctx, src);
    if (!def || !s) return { ok: false, error: 'Seznam nebyl nalezen.' };
    const prev = id ? find(st, kind, id, ctx, src) : null;
    if (id && !prev) return { ok: false, error: 'Položka už neexistuje.' };
    const base = prev || def.defaults(st, ctx);
    const patch = {};
    for (const f of def.fields(st)) {
      let v = raw[f.key];
      if (f.type === 'bool') { patch[f.key] = Boolean(v); continue; }
      if (f.type === 'number') {
        const fb = num(base[f.key], f.min);
        patch[f.key] = clamp(num(v, fb), f.min, f.max);
        continue;
      }
      v = String(v == null ? '' : v).trim();
      if (f.type === 'url') {
        const u = safeUrl(v);
        if (!u) return { ok: false, error: 'Zadejte platnou webovou adresu.' };
        v = u;
      }
      if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { ok: false, error: 'Vyberte datum.' };
      if (f.required && !v) return { ok: false, error: 'Vyplňte pole „' + f.label + '“.' };
      patch[f.key] = v;
    }
    const itemId = id || newId(def.prefix);
    let moveTo = null;
    if (kind === 'exams') { setFlag(st, 'doneExams', itemId, patch.done); delete patch.done; }
    if (kind === 'planner') { setFlag(st, 'donePlanner', itemId, patch.done); delete patch.done; }
    if (kind === 'dailyGoals') { patch.doneDate = patch.doneToday ? localIso() : (base.doneDate && base.doneDate !== localIso() ? base.doneDate : ''); delete patch.doneToday; }
    if (kind === 'habits') patch.targetPerWeek = Math.round(patch.targetPerWeek);
    if (kind === 'areas') {
      patch.level = Math.round(patch.level);
      if (!patch.shortLabel) patch.shortLabel = patch.label.slice(0, 11);
    }
    if (kind === 'skills') {
      patch.mastery = clamp(Math.round(num(patch.mastery, 0)), 0, 3);
      if (patch.areaId && patch.areaId !== ctx) moveTo = store(st, 'skills', patch.areaId);
      delete patch.areaId;
    }
    if (kind === 'reviews') {
      patch.trenink = patch.trenink ? 1 : 0;
      patch.trava = patch.trava ? 1 : 0;
      if (patch.datum !== id && st.dailyReviews && st.dailyReviews[patch.datum]) return { ok: false, error: 'Pro tento den už záznam existuje.' };
    }
    if (prev) {
      s.update(id, patch);
      if (moveTo) {
        const moved = Object.assign({}, prev, patch);
        s.remove(id);
        moveTo.add(moved);
      }
    } else {
      const item = Object.assign(clone(base), patch, { id: itemId });
      delete item.areaId;
      if (kind === 'planner') item.areaId = patch.areaId;
      (moveTo || s).add(item);
      if (kind === 'areas') st.selectedArea = itemId;
    }
    return { ok: true, id: kind === 'reviews' ? patch.datum : itemId };
  }

  /* Smaze polozku a vrati funkci pro vraceni zpet */
  function deleteItem(st, kind, id, ctx, src) {
    const s = store(st, kind, ctx, src);
    if (!s) return { ok: false, error: 'Seznam nebyl nalezen.' };
    const list = s.list();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return { ok: false, error: 'Položka už neexistuje.' };
    if (kind === 'areas' && list.length <= 1) return { ok: false, error: 'Ponechte alespoň jednu životní oblast.' };
    const item = clone(list[idx]);
    const def = LISTS[kind];
    let undo;
    if (kind === 'exams' || kind === 'pages') {
      const key = kind === 'exams' ? 'examEdits' : 'pageEdits';
      const wasOwn = (overlay(st, key).added).some((x) => x.id === id);
      const orderBefore = list.map((x) => x.id);
      s.remove(id);
      undo = (cur) => {
        const o = overlay(cur, key);
        if (wasOwn) { if (!o.added.some((x) => x.id === id)) o.added.push(clone(item)); }
        else o.removed = o.removed.filter((x) => x !== id);
        const now = store(cur, kind, ctx, src).list().map((x) => x.id);
        const rest = now.filter((x) => x !== id);
        const prevId = orderBefore.slice(0, idx).reverse().find((x) => rest.includes(x));
        rest.splice(prevId ? rest.indexOf(prevId) + 1 : 0, 0, id);
        o.order = rest;
      };
    } else if (kind === 'reviews') {
      s.remove(id);
      undo = (cur) => { const c = clone(item); delete c.id; obj(cur, 'dailyReviews')[id] = c; };
    } else {
      const prevSel = st.selectedArea;
      s.remove(id);
      if (kind === 'habits') {
        const arch = arr(st, 'habitArchive').filter((h) => h.id !== id);
        arch.unshift(Object.assign(clone(item), { deletedAt: localIso() }));
        st.habitArchive = arch;
      }
      if (kind === 'areas' && st.selectedArea === id) st.selectedArea = st.areas[0].id;
      undo = (cur) => {
        const cs = store(cur, kind, ctx, src);
        if (!cs) return;
        const now = cs.list().slice();
        if (!now.some((x) => x.id === id)) {
          now.splice(Math.min(idx, now.length), 0, clone(item));
          cs.restore(now);
        }
        if (kind === 'habits') cur.habitArchive = arr(cur, 'habitArchive').filter((h) => h.id !== id);
        if (kind === 'areas' && prevSel === id) cur.selectedArea = id;
      };
    }
    return { ok: true, label: String(item[def.nameKey] || def.title), undo };
  }

  function restoreHabit(st, id) {
    const h = arr(st, 'habitArchive').find((x) => x.id === id);
    if (!h) return false;
    const c = clone(h);
    delete c.deletedAt;
    st.habitArchive = st.habitArchive.filter((x) => x.id !== id);
    if (!arr(st, 'habits').some((x) => x.id === id)) st.habits.push(c);
    return true;
  }
  function habitsWithArchive(st) {
    const live = st.habits || [];
    const arch = (st.habitArchive || []).filter((h) => !live.some((x) => x.id === h.id));
    return live.concat(arch);
  }

  function togglePause(st, id) {
    const h = (st.habits || []).find((x) => x.id === id);
    if (!h) return null;
    h.paused = !h.paused;
    return h.paused;
  }

  /* Presune polozku v ramci viditelne podmnoziny seznamu */
  function moveInSubset(ids, subset, id, toIndex) {
    const sub = subset.filter((x) => ids.includes(x));
    const from = sub.indexOf(id);
    if (from < 0) return ids.slice();
    sub.splice(from, 1);
    sub.splice(clamp(toIndex, 0, sub.length), 0, id);
    let k = 0;
    return ids.map((x) => (subset.includes(x) ? sub[k++] : x));
  }
  function reorderItem(st, kind, id, toIndex, subset, ctx, src) {
    const s = store(st, kind, ctx, src);
    if (!s) return false;
    const ids = s.list().map((x) => x.id);
    const next = moveInSubset(ids, subset || ids, id, toIndex);
    if (next.join('\n') === ids.join('\n')) return false;
    s.reorder(next);
    return true;
  }

  /* Gesta */
  function gestureAxis(dx, dy) {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 10) return null;
    return ax > ay * 1.4 ? 'x' : 'y';
  }
  function swipeOutcome(offset, width, leftW, rightW, velocity) {
    const full = Math.max(leftW + 60, Math.min(width * 0.62, 320));
    if (offset <= -full) return 'delete';
    if (offset < 0) return (offset <= -leftW * 0.4 || (velocity < -0.5 && offset < -24)) ? 'open-left' : 'close';
    if (offset > 0) return (offset >= rightW * 0.4 || (velocity > 0.5 && offset > 24)) ? 'open-right' : 'close';
    return 'close';
  }
  function swipeOffset(raw, width, rightW) {
    if (raw < 0) return Math.max(raw, -width);
    if (raw > rightW) return rightW + (raw - rightW) * 0.25;
    return raw;
  }

  /* Widgety na Prehledu */
  function ensureBlocks(st) {
    if (!Array.isArray(st.blockOrder)) st.blockOrder = DEFAULT_ORDER.slice();
    arr(st, 'hiddenBlocks');
    if (!st.editBlocksSeeded) {
      ['daily', 'reading'].forEach((id) => {
        if (st.blockOrder.includes(id)) return;
        const at = st.blockOrder.indexOf('goals');
        if (id === 'daily' && at >= 0) st.blockOrder.splice(at + 1, 0, id);
        else if (id === 'reading' && st.blockOrder.includes('daily')) st.blockOrder.splice(st.blockOrder.indexOf('daily') + 1, 0, id);
        else st.blockOrder.push(id);
      });
      if (!Array.isArray(st.dailyGoals)) st.dailyGoals = [];
      if (!Array.isArray(st.readingItems)) st.readingItems = [];
      st.editBlocksSeeded = true;
      return true;
    }
    return false;
  }
  function blockInfo(st, id) {
    const b = BLOCKS.find((x) => x.id === id);
    if (b) return b;
    const c = (st.customWidgets || []).find((w) => w.id === id);
    return c ? { id, label: c.title, desc: c.kind === 'counter' ? 'Vlastní počítadlo' : 'Vlastní poznámka', custom: true } : { id, label: id, desc: '' };
  }
  function visibleBlocks(st) {
    const hidden = st.hiddenBlocks || [];
    return (st.blockOrder || []).filter((b) => !hidden.includes(b));
  }
  function removeBlock(st, id) {
    st.hiddenBlocks = Array.from(new Set(arr(st, 'hiddenBlocks').concat(id)));
    return (cur) => { cur.hiddenBlocks = arr(cur, 'hiddenBlocks').filter((x) => x !== id); };
  }
  function addBlock(st, id) {
    if (!Array.isArray(st.blockOrder)) st.blockOrder = DEFAULT_ORDER.slice();
    st.hiddenBlocks = arr(st, 'hiddenBlocks').filter((x) => x !== id);
    if (!st.blockOrder.includes(id)) st.blockOrder.push(id);
  }
  function moveBlock(st, id, toIndex) {
    const vis = visibleBlocks(st);
    st.blockOrder = moveInSubset(st.blockOrder, vis, id, toIndex);
  }
  function galleryBlocks(st) {
    const vis = visibleBlocks(st);
    const all = BLOCKS.map((b) => b.id).concat((st.customWidgets || []).map((w) => w.id));
    return all.filter((id) => !vis.includes(id)).map((id) => blockInfo(st, id));
  }
  function setSize(st, key, id, size) {
    const m = obj(st, key);
    if (SIZES.includes(size)) m[id] = size; else delete m[id];
  }
  function saveCustomWidget(st, id, raw) {
    const title = String(raw.title || '').trim();
    if (!title) return { ok: false, error: 'Vyplňte pole „Název“.' };
    const list = arr(st, 'customWidgets');
    let w = id ? list.find((x) => x.id === id) : null;
    if (!w) {
      w = { id: newId('cw'), kind: raw.kind === 'counter' ? 'counter' : 'note' };
      list.push(w);
      addBlock(st, w.id);
    }
    w.title = title;
    if (w.kind === 'counter') {
      w.value = Math.max(0, num(raw.value, 0));
      w.target = Math.max(0.1, num(raw.target, 10));
      w.step = Math.max(0.1, num(raw.step, 1));
      w.unit = String(raw.unit || '').trim();
    } else w.text = String(raw.text || '').trim();
    return { ok: true, id: w.id };
  }

  function miniState(st) {
    const m = obj(st, 'miniWidgets');
    const ids = MINIS.map((x) => x.id);
    m.order = (Array.isArray(m.order) ? m.order : []).filter((x, i, a) => ids.includes(x) && a.indexOf(x) === i);
    ids.forEach((x) => { if (!m.order.includes(x)) m.order.push(x); });
    m.hidden = (Array.isArray(m.hidden) ? m.hidden : []).filter((x) => ids.includes(x));
    if (!m.size || typeof m.size !== 'object') m.size = {};
    return m;
  }
  function visibleMinis(st) { const m = miniState(st); return m.order.filter((x) => !m.hidden.includes(x)); }
  function moveMini(st, id, toIndex) { const m = miniState(st); m.order = moveInSubset(m.order, visibleMinis(st), id, toIndex); }
  function removeMini(st, id) {
    const m = miniState(st);
    if (!m.hidden.includes(id)) m.hidden.push(id);
    return (cur) => { const c = miniState(cur); c.hidden = c.hidden.filter((x) => x !== id); };
  }
  function addMini(st, id) { const m = miniState(st); m.hidden = m.hidden.filter((x) => x !== id); }

  const api = {
    BLOCKS, MINIS, SIZES, LISTS, newId, clone, localIso, num, safeUrl, exams, pages, store, find, formValues, saveItem, deleteItem,
    restoreHabit, habitsWithArchive, togglePause, moveInSubset, reorderItem, gestureAxis, swipeOutcome, swipeOffset,
    ensureBlocks, blockInfo, visibleBlocks, removeBlock, addBlock, moveBlock, galleryBlocks, setSize, saveCustomWidget,
    miniState, visibleMinis, moveMini, removeMini, addMini,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OS2027EditCore = api;
})(typeof window !== 'undefined' ? window : null);
