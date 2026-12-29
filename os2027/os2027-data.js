/* Datova vrstva Osobni aplikace 2027 (v3: Sklo nad horami, Mission Control, 6 oblasti radaru, widgety, cile, matice a heatmapa) */
(function (root) {
  const STORAGE_KEY = 'prokop-os2027-v3';
  const CLOUD_TABLE = 'os2027_state';

  const ANKI_LEVELS = [
    { level: 0, key: 'red', label: 'Ještě neumím', color: '#ef4444' },
    { level: 1, key: 'orange', label: 'Učím se', color: '#f59e0b' },
    { level: 2, key: 'green', label: 'Umím', color: '#10b981' },
    { level: 3, key: 'blue', label: 'Snadné (Anki)', color: '#3b82f6' },
  ];

  const EXAM_SCHEDULE = [
    { id: 'ex-1', date: 'Po 4. 1.', title: '10:00 Zápočet biochemie · 15:00 Angličtina test' },
    { id: 'ex-2', date: 'Út 5. 1.', title: '10:00 Biochemie (opravný) · 13:00 Etika' },
    { id: 'ex-3', date: 'St 6. 1.', title: '13:00 Anatomie zápočet · 15:00 Chemie (třetí)' },
    { id: 'ex-4', date: 'Čt 7. 1.', title: '09:00 Zápočet ošetřovatelství' },
    { id: 'ex-5', date: 'So 9. 1.', title: '09:00 Zkouška z anatomie (hlavní vrchol)' },
  ];

  const EXISTING_PAGES = [
    { title: 'Kvíz: Chemie (FBMI)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/141f3502-7151-4090-be48-55869b27a1db' },
    { title: 'Kvíz: Biochemie (FBMI)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/05d191a1-5b9a-4169-9f91-78405c2276a4' },
    { title: 'Rozcestník testů (FBMI)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/f92c8a28-7290-4271-8c1b-7343295d6219' },
    { title: 'Anatomie: Lebka (3D)', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/8218c652-498c-4484-aa0b-c588394dc0fd' },
    { title: 'Anatomie: Klouby a šlachy (3D)', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/5e7bd564-169a-4361-a6e1-7ff056bb9728' },
    { title: 'Anatomie: Svaly dolní končetiny', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/73011386-0c50-4673-97f9-9c0c20015003' },
    { title: 'Anatomie: Svaly trupu a hrudníku', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/dc5578f2-d064-4820-90b5-8f30ef5040d0' },
    { title: 'Anatomie: Svaly horní končetiny', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/835a1d53-9825-445e-a646-7112e592cc1a' },
    { title: 'Anatomie: Svaly hlavy a krku', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/62c85258-e5e7-4479-a6fa-508fb8b0993e' },
    { title: 'Anatomie: Páteř a žebra', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/30106202-01c2-437e-bc14-2736f0b17f6e' },
    { title: 'Anatomie: Přehled kapitol', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/7e23d95a-0c85-4dd5-af26-08358a578028' },
    { title: 'Školní přehled 2026/27', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/c51500c8-9356-4810-ad12-2d0377c8995a' },
    { title: 'Zkouškový sprint 4. 1. až 9. 1.', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/2c8832c4-5d28-4d62-a2c0-b60675324e4c' },
    { title: 'Týdenní plán studia', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/a27a8286-8d95-406d-a49d-a92cf8d7b249' },
  ];

  function createDefaultState() {
    return {
      version: 3,
      section: 'home',
      theme: 'aurora', // aurora (Sklo nad horami) | mission (Mission Control) | paper | ocean
      layout: 'bento', // bento | classic | compact
      heroView: 'path3d', // path3d | radar | strom | sisyfos
      blockOrder: ['morning', 'dnesHero', 'visual', 'goals', 'milestones', 'widgets', 'matrix', 'review', 'now'],
      hiddenBlocks: [],
      xp: 65,
      energy: 65,
      energyLevel: 2, // 1 = Nizka (Min. verze), 2 = Stredni, 3 = Vysoka
      morningDismissedDate: null,
      wakeTime: '07:00',
      sleepGoal: 8,
      streakFreezes: {}, // { '2026-12': ['2026-12-27'] } max 2 za mesic
      weeklyReflections: {}, // { '2026-W52': { worked: '', improve: '' } }
      milestones: [
        { id: 'ms-anat', title: 'Zkoušky Anatomie FBMI', date: '2027-01-04', readiness: 68 },
        { id: 'ms-med', title: 'Přijímačky na medicínu 2027', date: '2027-06-15', readiness: 42 },
        { id: 'ms-sum', title: 'Letní prázdniny / cíl formy 2027', date: '2027-07-01', readiness: 55 },
      ],
      selectedArea: 'anatomie',
      anatomyCardsDone: 310,
      doneExams: [],
      donePlanner: [],
      manualMove: {},

      top3: [
        { id: 't1', title: 'Anki anatomie (90 nových karet)', tag: 'Studium', done: true },
        { id: 't2', title: 'Trénink ve fitku nebo 30 min běh', tag: 'Tělo', done: true },
        { id: 't3', title: 'Opakování Canalis inguinalis + biochemie', tag: 'Zkoušky', done: false },
      ],

      // Mission Control mini-widgets
      water: 5,
      waterGoal: 8,
      sleepHours: 7.5,
      sleepHistory: [7.0, 6.5, 8.0, 7.5, 6.0, 8.5, 7.5],
      readingMin: 20,
      readingGoal: 30,
      readingHistory: [15, 25, 10, 30, 20, 35, 20],

      // 2027 Goals with orange progress bars
      goals2027: [
        { id: 'g1', title: 'Anatomie zkouška 9. 1.', current: 65, target: 100, unit: '%', step: 5 },
        { id: 'g2', title: 'Začít pravidelně běhat', current: 8, target: 30, unit: 'km', step: 3 },
        { id: 'g3', title: 'Malování a psaní básniček', current: 4, target: 12, unit: 'děl', step: 1 },
        { id: 'g4', title: 'Přečíst knihu v roce 2027', current: 95, target: 300, unit: 'str.', step: 15 },
        { id: 'g5', title: 'Přijímačky na medicínu 2027', current: 42, target: 100, unit: '%', step: 5 },
      ],

      // Weekly Habit Matrix (Po-Ne) s podporou pozastaveni, frekvence (1-7x) a Min. verze
      habits: [
        { id: 'h-anki', title: 'Anki anatomie', minLabel: '5 min Anki', targetPerWeek: 7, xp: 20, paused: false, days: [0,0,0,0,0,0,0] },
        { id: 'h-fitko', title: 'Pohyb / běh / fitko', minLabel: '10 min procházka', targetPerWeek: 4, xp: 20, paused: false, days: [0,0,0,0,0,0,0] },
        { id: 'h-kcal', title: 'Zápis kalorií', minLabel: 'Zapsat aspoň 2 jídla', targetPerWeek: 7, xp: 15, paused: false, days: [0,0,0,0,0,0,0] },
        { id: 'h-read', title: 'Čtení / kreativita', minLabel: '5 stran knihy', targetPerWeek: 4, xp: 15, paused: false, days: [0,0,0,0,0,0,0] },
        { id: 'h-sleep', title: 'Spánek 7,5+ h', minLabel: 'Do postele do 23:30', targetPerWeek: 6, xp: 15, paused: false, days: [0,0,0,0,0,0,0] },
      ],

      // Denni review podle Obsidian sablony (01 Atlas/Sablony/Denni review.md)
      reviewRange: 14,
      reviewDate: new Date().toISOString().slice(0, 10),
      dailyReviews: {
        '2026-12-18': { datum: '2026-12-18', spanek: 9, trenink: 0, trava: 0, nalada: 4, energie: 5, stres: 4, kroky: 3500, kcal: 2600, anki: true, ankiCards: 65, poznamka: '' },
        '2026-12-20': { datum: '2026-12-20', spanek: 8.5, trenink: 1, trava: 1, nalada: 7, energie: 7, stres: 4, kroky: 6000, kcal: 3200, anki: true, ankiCards: 80, poznamka: '' },
        '2026-12-26': { datum: '2026-12-26', spanek: 10, trenink: 0, trava: 0, nalada: 6, energie: 5, stres: 3, kroky: 4800, kcal: 2700, anki: true, ankiCards: 73, poznamka: 'Anki Anatomie: +27 nových karet (21 áčkových), celkem 73 opakování.' },
      },

      // 6 life areas -> perfect hexagon for TĚLO & MYSL Radar + Growth Tree + Multi-Sisyphus
      areas: [
        {
          id: 'anatomie',
          shortLabel: 'Anatomie',
          label: 'Anatomie a FBMI',
          level: 4,
          nextGoal: 'Zápočet 6. 1. a zkouška 9. 1. 2027',
          skills: [
            { id: 'a1', text: 'Klouby HK a DK', mastery: 3 },
            { id: 'a2', text: 'Svaly hrudníku a HK', mastery: 2 },
            { id: 'a3', text: '3D orientace obratlů', mastery: 2 },
            { id: 'a4', text: 'Lebka a svaly DK', mastery: 0 },
            { id: 'a5', text: 'Canalis inguinalis', mastery: 1 },
          ],
        },
        {
          id: 'medicina',
          shortLabel: 'Medicína',
          label: 'Medicína 2027',
          level: 2,
          nextGoal: 'Testy biologie, chemie a fyziky',
          skills: [
            { id: 'm1', text: 'Biochemie FBMI základy', mastery: 2 },
            { id: 'm2', text: 'Kvízy chemie bez chyb', mastery: 2 },
            { id: 'm3', text: 'Fyzika k přijímačkám', mastery: 1 },
            { id: 'm4', text: 'Modelové otázky LF', mastery: 1 },
          ],
        },
        {
          id: 'telo',
          shortLabel: 'Fitko',
          label: 'Fitko a tělo',
          level: 3,
          nextGoal: 'Pravidelný trénink + běh 3x týdně',
          skills: [
            { id: 't1', text: 'Fitko log a PR záznamy', mastery: 3 },
            { id: 't2', text: 'Mobilita a regenerace', mastery: 2 },
            { id: 't3', text: 'Pravidelný běh 5 km', mastery: 1 },
          ],
        },
        {
          id: 'vyziva',
          shortLabel: 'Výživa',
          label: 'Výživa a spánek',
          level: 3,
          nextGoal: 'Bílkoviny denně + 7,5 h spánku',
          skills: [
            { id: 'v1', text: 'Zápis jídel v kcal-app', mastery: 3 },
            { id: 'v2', text: 'Pitný režim 8 sklenic', mastery: 2 },
            { id: 'v3', text: 'Pravidelná večerka', mastery: 1 },
          ],
        },
        {
          id: 'social',
          shortLabel: 'Vztahy',
          label: 'Sociální život a vztahy',
          level: 3,
          nextGoal: 'Čas na přítelkyni, kamarády a rodinu',
          skills: [
            { id: 's1', text: 'Společný čas s přítelkyní', mastery: 3 },
            { id: 's2', text: 'Vidět se s kamarády', mastery: 2 },
            { id: 's3', text: 'Věnovat pozornost rodině', mastery: 2 },
            { id: 's4', text: 'Společný víkendový výlet', mastery: 1 },
          ],
        },
        {
          id: 'kreativita',
          shortLabel: 'Kreativita',
          label: 'Osobní cíle a kreativita',
          level: 2,
          nextGoal: 'Běhání, malování, básničky a kniha',
          skills: [
            { id: 'k1', text: 'Začít pravidelně běhat', mastery: 1 },
            { id: 'k2', text: 'Malování a skicování', mastery: 1 },
            { id: 'k3', text: 'Psaní básniček', mastery: 0 },
            { id: 'k4', text: 'Najít si knížku na čtení', mastery: 2 },
          ],
        },
      ],

      planner: [
        { id: 'p-1', title: 'Zápočet biochemie (Po 4. 1.)', time: '10:00', fixed: true, minEnergy: 0, areaId: 'anatomie', duration: 'Pevný termín' },
        { id: 'p-2', title: 'Angličtina test (Po 4. 1.)', time: '15:00', fixed: true, minEnergy: 0, areaId: 'anatomie', duration: 'Pevný termín' },
        { id: 'p-3', title: 'Anki anatomie: nutné opakování', time: '', fixed: false, minEnergy: 15, areaId: 'anatomie', duration: '35 min' },
        { id: 'p-4', title: 'Zápis jídel a zásob v kcal-app', time: '', fixed: false, minEnergy: 10, areaId: 'vyziva', duration: '10 min' },
        { id: 'p-5', title: 'Anki anatomie: 90 nových karet', time: '', fixed: false, minEnergy: 55, areaId: 'anatomie', duration: '70 min' },
        { id: 'p-6', title: 'Běh / Fitko + strečink', time: '', fixed: false, minEnergy: 60, areaId: 'telo', duration: '50 min' },
        { id: 'p-7', title: 'Kreativní chvilka (malování / kniha)', time: '', fixed: false, minEnergy: 40, areaId: 'kreativita', duration: '30 min' },
      ],
    };
  }

  function areaProgress(area) {
    if (!area || !Array.isArray(area.skills) || area.skills.length === 0) return 0;
    const maxPts = area.skills.length * 3;
    const pts = area.skills.reduce((s, sk) => s + Math.max(0, Math.min(3, Number(sk.mastery) || 0)), 0);
    return Math.round((pts / maxPts) * 100);
  }

  function ankiColorForPct(pct) {
    if (pct < 28) return ANKI_LEVELS[0];
    if (pct < 60) return ANKI_LEVELS[1];
    if (pct < 86) return ANKI_LEVELS[2];
    return ANKI_LEVELS[3];
  }

  function computeTodayScore(st) {
    ensureHabitWeek();
    const top3Done = (st.top3 || []).filter((t) => t.done).length;
    const top3Total = Math.max(1, (st.top3 || []).length);
    const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Po .. 6 = Ne
    const todayIso = habitLocalIso(new Date());
    const ym = todayIso.slice(0, 7);
    const frozenToday = Array.isArray(st.streakFreezes && st.streakFreezes[ym]) && st.streakFreezes[ym].includes(todayIso);
    const activeHabits = (st.habits || []).filter((h) => !h.paused);
    const habDone = activeHabits.filter((h) => {
      if (frozenToday) return true;
      if (h.days && h.days[todayIdx]) return true;
      const target = Math.max(1, Math.min(7, Number(h.targetPerWeek) || 7));
      const weekCnt = (h.days || []).filter(Boolean).length;
      return target < 7 && weekCnt >= target;
    }).length;
    const habTotal = Math.max(1, activeHabits.length);
    const waterRatio = Math.min(1, (st.water || 0) / Math.max(1, st.waterGoal || 8));
    const readRatio = Math.min(1, (st.readingMin || 0) / Math.max(1, st.readingGoal || 30));
    const weighted = (top3Done / top3Total) * 0.42 + (habDone / habTotal) * 0.30 + waterRatio * 0.14 + readRatio * 0.14;
    return Math.min(100, Math.max(0, Math.round(weighted * 100)));
  }

  function loadLocal() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return Object.assign(def, parsed);
    } catch (_e) {
      return def;
    }
  }

  function habitLocalIso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function habitWeekStart(d = new Date()) {
    return habitLocalIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
  }

  function habitWeekDates(start) {
    const p = start.split('-').map(Number);
    return Array.from({ length: 7 }, (_, i) => habitLocalIso(new Date(p[0], p[1] - 1, p[2] + i)));
  }

  function ensureHabitWeek() {
    if (!state || !Array.isArray(state.habits)) return 0;
    const week = habitWeekStart();
    let changed = 0;
    state.habits.forEach((h) => {
      if (!h) return;
      if (!Array.isArray(h.days)) h.days = [0, 0, 0, 0, 0, 0, 0];
      if (!h.history || typeof h.history !== 'object' || Array.isArray(h.history)) h.history = {};
      if (!h.habitWeek) {
        h.habitWeek = week;
        changed = Math.max(changed, 1);
      } else if (h.habitWeek < week) {
        h.history[h.habitWeek] = h.days.slice();
        h.days = Array.isArray(h.history[week]) ? h.history[week].slice() : [0, 0, 0, 0, 0, 0, 0];
        delete h.history[week];
        h.habitWeek = week;
        changed = 2;
      }
    });
    if (changed) {
      try {
        if (localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_e) {}
    }
    return changed;
  }

  function habitOnDate(h, dateIso) {
    if (!h || !dateIso) return false;
    const week = h.habitWeek || habitWeekStart();
    let idx = habitWeekDates(week).indexOf(dateIso);
    if (idx >= 0) return Boolean(h.days && h.days[idx]);
    const p = String(dateIso).split('-').map(Number);
    if (p.length !== 3 || p.some((n) => !Number.isFinite(n))) return false;
    const d = new Date(p[0], p[1] - 1, p[2]);
    const start = habitWeekStart(d);
    idx = (d.getDay() + 6) % 7;
    return Boolean(h.history && Array.isArray(h.history[start]) && h.history[start][idx]);
  }

  function habitsPctOnDate(st, dateIso) {
    const habits = (st.habits || []).filter((h) => !h.paused || habitOnDate(h, dateIso));
    if (!habits.length) return 0;
    const done = habits.filter((h) => habitOnDate(h, dateIso)).length;
    return Math.round((done / habits.length) * 100);
  }

  let state = loadLocal();
  if (ensureHabitWeek()) {
    try {
      if (localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {}
  }
  let syncTimer = null;
  let cloudStatus = 'local'; // local | syncing | synced

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {}
  }

  async function saveCloud() {
    if (ensureHabitWeek()) saveLocal();
    const api = root.KcalApp;
    if (!api || api.preview || !api.client || !api.userId) {
      cloudStatus = 'local';
      return false;
    }
    try {
      cloudStatus = 'syncing';
      const { error } = await api.client
        .from(CLOUD_TABLE)
        .upsert({ user_id: api.userId, payload: state, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      cloudStatus = error ? 'local' : 'synced';
      return !error;
    } catch (_e) {
      cloudStatus = 'local';
      return false;
    }
  }

  async function syncNow() {
    const pulled = await loadCloud();
    const pushed = await saveCloud();
    return pulled || pushed;
  }

  function toggleStreakFreeze(dateIso) {
    const d = String(dateIso || new Date().toISOString().slice(0, 10));
    const ym = d.slice(0, 7);
    state.streakFreezes = state.streakFreezes || {};
    const list = Array.isArray(state.streakFreezes[ym]) ? state.streakFreezes[ym].slice() : [];
    if (list.includes(d)) {
      state.streakFreezes[ym] = list.filter((x) => x !== d);
      save();
      return { ok: true, frozen: false, remaining: 2 - state.streakFreezes[ym].length };
    }
    if (list.length >= 2) {
      return { ok: false, frozen: false, remaining: 0 };
    }
    list.push(d);
    state.streakFreezes[ym] = list;
    save();
    return { ok: true, frozen: true, remaining: 2 - list.length };
  }

  function save() {
    ensureHabitWeek();
    saveLocal();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { void saveCloud(); }, 500);
  }

  async function loadCloud() {
    const api = root.KcalApp;
    if (!api || api.preview || !api.client || !api.userId) return false;
    try {
      const { data, error } = await api.client
        .from(CLOUD_TABLE)
        .select('payload')
        .eq('user_id', api.userId)
        .maybeSingle();
      if (error || !data || !data.payload) { cloudStatus = 'local'; return false; }
      state = Object.assign(createDefaultState(), data.payload);
      ensureHabitWeek();
      cloudStatus = 'synced';
      saveLocal();
      return true;
    } catch (_e) {
      return false;
    }
  }

  function buildTreeObsidianMarkdown() {
    const lines = ['# Růstový strom 2027 (Obsidian Sync)', ''];
    for (const a of state.areas) {
      const umim = a.skills.filter((s) => s.mastery >= 2).map((s) => s.text);
      const neumim = a.skills.filter((s) => s.mastery < 2).map((s) => s.text);
      lines.push('## ' + a.label + ' (' + areaProgress(a) + ' %)');
      lines.push('- umim: ' + (umim.join('; ') || '(zatím prázdné)'));
      lines.push('- neumim: ' + (neumim.join('; ') || '(vše zvládnuto)'));
      lines.push('');
    }
    return lines.join('\n');
  }

  function importTreeMarkdown(mdText) {
    const lines = String(mdText || '').split(/\r?\n/);
    let current = null;
    let updated = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('## ')) {
        const heading = line.slice(3).replace(/\(\d+\s*%\)/, '').trim().toLowerCase();
        current = state.areas.find((a) => a.label.toLowerCase().includes(heading) || heading.includes(a.label.toLowerCase()));
      } else if (current && (line.startsWith('- umim:') || line.startsWith('- neumim:'))) {
        const isUmim = line.startsWith('- umim:');
        const items = line.split(':').slice(1).join(':').split(';').map((x) => x.trim()).filter((x) => x && !x.startsWith('('));
        items.forEach((txt) => {
          const existing = current.skills.find((s) => s.text.toLowerCase() === txt.toLowerCase());
          if (existing) {
            existing.mastery = isUmim ? Math.max(2, existing.mastery) : Math.min(1, existing.mastery);
          } else {
            current.skills.push({ id: 'sk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), text: txt, mastery: isUmim ? 2 : 0 });
          }
          updated++;
        });
      }
    }
    if (updated > 0) save();
    return updated;
  }

  function saveDailyReview(dateIso, entry) {
    state.dailyReviews = state.dailyReviews || {};
    const clean = Object.assign({ datum: dateIso }, entry);
    state.dailyReviews[dateIso] = clean;
    const todayIso = new Date().toISOString().slice(0, 10);
    if (dateIso === todayIso && clean.spanek != null && Number.isFinite(Number(clean.spanek))) {
      state.sleepHours = Number(clean.spanek);
      if (Array.isArray(state.sleepHistory) && state.sleepHistory.length) {
        state.sleepHistory[state.sleepHistory.length - 1] = state.sleepHours;
      }
    }
    save();
    return clean;
  }

  function resetToDefault() {
    state = createDefaultState();
    save();
    return state;
  }

  root.OS2027Data = {
    get state() { return state; },
    get cloudStatus() { return cloudStatus; },
    ANKI_LEVELS,
    EXAM_SCHEDULE,
    EXISTING_PAGES,
    areaProgress,
    ankiColorForPct,
    computeTodayScore,
    save,
    ensureHabitWeek,
    habitOnDate,
    habitsPctOnDate,
    loadCloud,
    buildTreeObsidianMarkdown,
    importTreeMarkdown,
    saveDailyReview,
    syncNow,
    toggleStreakFreeze,
    resetToDefault,
  };
})(window);
