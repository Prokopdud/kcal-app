/* Datova vrstva Osobni aplikace 2027: Anki urovne, vice Sisyfu, Editačni mod, 4 temata */
(function (root) {
  const STORAGE_KEY = 'prokop-os2027-v2';

  // Anki mastery levels: 0=red (neumim), 1=orange (ucim se), 2=green (zvladnuto), 3=blue (mistrovstvi)
  const ANKI_LEVELS = [
    { id: 0, key: 'red', label: 'Ještě neumím', color: '#ef4444' },
    { id: 1, key: 'orange', label: 'Učím se', color: '#f59e0b' },
    { id: 2, key: 'green', label: 'Zvládnuto', color: '#10b981' },
    { id: 3, key: 'blue', label: 'Mistrovství', color: '#3b82f6' },
  ];

  const DEFAULT_AREAS = [
    {
      id: 'anatomie',
      label: 'Anatomie a FBMI',
      level: 4,
      nextGoal: 'Zápočet 6. 1. a zkouška 9. 1. 2027',
      skills: [
        { id: 's1', text: 'Klouby HK a DK', mastery: 3 },
        { id: 's2', text: 'Svaly hrudníku a HK', mastery: 2 },
        { id: 's3', text: '3D orientace obratlů', mastery: 2 },
        { id: 's4', text: 'Lebka a svaly DK', mastery: 0 },
        { id: 's5', text: 'Canalis inguinalis', mastery: 1 },
      ],
    },
    {
      id: 'medicina',
      label: 'Medicína 2027',
      level: 2,
      nextGoal: 'Přihlášky 28. 2. 2027 a modelovky',
      skills: [
        { id: 'm1', text: 'Biologie buňky a viry', mastery: 2 },
        { id: 'm2', text: 'Přehled kmenů a oborů LF UK', mastery: 3 },
        { id: 'm3', text: 'Modelové otázky chemie', mastery: 0 },
        { id: 'm4', text: 'Fyzika k přijímačkám', mastery: 1 },
      ],
    },
    {
      id: 'telo',
      label: 'Tělo, fitko a výživa',
      level: 3,
      nextGoal: '3 tréninky týdně a spánek 8+ h',
      skills: [
        { id: 't1', text: 'Zápis jídel a bílkovin v kcal-app', mastery: 3 },
        { id: 't2', text: 'Pravidelný silový trénink', mastery: 2 },
        { id: 't3', text: 'Spánek nad 8 h denně', mastery: 1 },
      ],
    },
    {
      id: 'social',
      label: 'Sociální život a vztahy',
      level: 3,
      nextGoal: 'Čas na přítelkyni, kamarády a rodinu',
      skills: [
        { id: 'so1', text: 'Společný čas s přítelkyní', mastery: 3 },
        { id: 'so2', text: 'Ozvání se kamarádům a setkání', mastery: 1 },
        { id: 'so3', text: 'Čas s rodinou', mastery: 2 },
      ],
    },
    {
      id: 'kreativita',
      label: 'Osobní cíle a kreativita',
      level: 1,
      nextGoal: 'Každý den malý krok pro radost',
      skills: [
        { id: 'k1', text: 'Začít pravidelně běhat', mastery: 0 },
        { id: 'k2', text: 'Malování', mastery: 0 },
        { id: 'k3', text: 'Psaní básniček', mastery: 1 },
        { id: 'k4', text: 'Najít si knížku na čtení', mastery: 1 },
      ],
    },
  ];

  const DEFAULT_HABITS = [
    { id: 'hb1', title: 'Anki anatomie (denní limit)', areaId: 'anatomie', xp: 25 },
    { id: 'hb2', title: 'Bílkoviny 150 g+ a spánek 8+ h', areaId: 'telo', xp: 20 },
    { id: 'hb3', title: 'Napsat blízkým / čas na vztahy', areaId: 'social', xp: 15 },
    { id: 'hb4', title: '20 min pro osobní cíl (běh, čtení, malování)', areaId: 'kreativita', xp: 20 },
    { id: 'hb5', title: '1 blok přípravy na Medicínu 2027', areaId: 'medicina', xp: 20 },
  ];

  const DEFAULT_PLANNER = [
    { id: 'pl1', title: 'Zápočet biochemie (Po 4. 1.)', time: '10:00', fixed: true, minEnergy: 0, areaId: 'anatomie', duration: '60 min' },
    { id: 'pl2', title: 'Angličtina test (Po 4. 1.)', time: '15:00', fixed: true, minEnergy: 0, areaId: 'anatomie', duration: '45 min' },
    { id: 'pl3', title: 'Anki anatomie: nutné opakování', fixed: false, minEnergy: 15, areaId: 'anatomie', duration: '35 min' },
    { id: 'pl4', title: 'Zápis jídel a zásob v kcal-app', fixed: false, minEnergy: 20, areaId: 'telo', duration: '10 min' },
    { id: 'pl5', title: 'Anki anatomie: 90 nových karet', fixed: false, minEnergy: 50, areaId: 'anatomie', duration: '70 min' },
    { id: 'pl6', title: 'Fitko nebo výběh venku', fixed: false, minEnergy: 60, areaId: 'telo', duration: '50 min' },
    { id: 'pl7', title: 'Večerní čtení / básnička / malování', fixed: false, minEnergy: 40, areaId: 'kreativita', duration: '20 min' },
  ];

  const EXAM_SCHEDULE = [
    { id: 'ex1', date: 'Po 4. 1. 2027', title: 'Zápočet biochemie (10:00) + Angličtina test (15:00)', tag: 'Blízko' },
    { id: 'ex2', date: 'Út 5. 1. 2027', title: 'Management zápočet (15:00)', tag: 'Plán' },
    { id: 'ex3', date: 'St 6. 1. 2027', title: 'Zápočtový test z anatomie + Etika zkouška (16:00)', tag: 'Klíčové' },
    { id: 'ex4', date: 'So 9. 1. 2027', title: 'Zkouška z anatomie (plán 1 658 nových karet)', tag: 'Hlavní cíl' },
    { id: 'ex5', date: '28. 2. 2027', title: 'Uzávěrka přihlášek (Medicína 2027 / PřF UK)', tag: 'Milník' },
  ];

  const EXISTING_PAGES = [
    { title: 'Studijní plán: anatomie 9. 12. až 9. 1.', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/0856a073-279b-45ae-9875-9b9b2fb1b45a' },
    { title: '3D simulace kloubních plošek obratlů', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/a71621e0-6f00-49fb-86a8-97adb86b95d6' },
    { title: 'Kahoot: Svaly horní končetiny', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/7518eced-58ad-45d6-afcb-5b77226cd737' },
    { title: 'Kahoot: Svaly břicha, bránice a hrudník', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/7faffdaf-3f86-4ee6-9d8b-2b1479843af2' },
    { title: 'Kvíz: klouby a vazy dolní končetiny', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/ce21999c-f326-4c71-acea-a99ff7982aaa' },
    { title: 'Interaktivní test: klouby HK', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/1de34b05-41a2-4b5a-9ec5-f85aa9074cd1' },
    { title: 'Biologie: 3 testy (buňka, viry, var. B)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/2f122509-9a01-4ff5-b661-332b76068b4d' },
    { title: 'Masáže ABCD: minulá skupina', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/9b4c4181-0a10-4a2c-977a-04bf7f402b97' },
    { title: 'Tibia/fibula, Canalis inguinalis, Hlava a krk', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/70bfacc3-0d79-4636-aa58-45f47c9fe83d' },
    { title: 'Můj ikigai deník', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/86a4ef5e-d94c-413a-b411-cef88ec91000' },
    { title: 'Cesta do vědy + Základní kmeny LF UK', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/258eed2f-8002-4673-9d5e-66d02fcd5479' },
  ];

  function defaultState() {
    return {
      theme: 'dark',
      layout: 'classic',
      section: 'home',
      heroView: 'strom',
      selectedArea: 'anatomie',
      blockOrder: ['hero', 'now', 'habits', 'kcal'],
      hiddenBlocks: [],
      energy: 65,
      xp: 45,
      areas: JSON.parse(JSON.stringify(DEFAULT_AREAS)),
      habits: JSON.parse(JSON.stringify(DEFAULT_HABITS)),
      doneHabits: [],
      planner: JSON.parse(JSON.stringify(DEFAULT_PLANNER)),
      donePlanner: [],
      manualMove: {},
      doneExams: [],
      anatomyCardsDone: 0,
      medTopics: { biologie: 20, fyzika: 10, chemie: 15 },
      obsidianNotes: [],
    };
  }

  let state = defaultState();
  let cloudAvailable = true;
  let syncTimer = null;

  function areaProgress(area) {
    const skills = (area && area.skills) || [];
    if (!skills.length) return 0;
    const sum = skills.reduce((acc, s) => acc + (Number(s.mastery) || 0), 0);
    return Math.round((sum / (skills.length * 3)) * 100);
  }

  function ankiColorForPct(pct) {
    if (pct < 25) return ANKI_LEVELS[0];
    if (pct < 55) return ANKI_LEVELS[1];
    if (pct < 85) return ANKI_LEVELS[2];
    return ANKI_LEVELS[3];
  }

  function missingTable(err) {
    if (!err) return false;
    const msg = String(err.code || '') + ' ' + String(err.message || '');
    return /PGRST205|42P01|does not exist|schema cache|Could not find the table/i.test(msg);
  }

  function loadLocal() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state = Object.assign(defaultState(), parsed);
      }
    } catch (e) {
      console.warn('OS2027 loadLocal:', e);
    }
  }

  function saveLocal() {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('OS2027 saveLocal:', e);
    }
    scheduleCloudSave();
  }

  function scheduleCloudSave() {
    const api = root.KcalApp;
    if (!cloudAvailable || !api || api.preview || !api.client || !api.userId) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        const { error } = await api.client
          .from('os2027_state')
          .upsert({ user_id: api.userId, payload: state, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (missingTable(error)) cloudAvailable = false;
      } catch (_e) {
        cloudAvailable = false;
      }
    }, 1200);
  }

  async function loadCloud() {
    const api = root.KcalApp;
    if (!cloudAvailable || !api || api.preview || !api.client || !api.userId) return false;
    try {
      const { data, error } = await api.client
        .from('os2027_state')
        .select('payload')
        .eq('user_id', api.userId)
        .maybeSingle();
      if (missingTable(error)) {
        cloudAvailable = false;
        return false;
      }
      if (data && data.payload && typeof data.payload === 'object') {
        state = Object.assign(defaultState(), data.payload);
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      }
    } catch (_e) {
      cloudAvailable = false;
    }
    return false;
  }

  function buildTreeObsidianMarkdown() {
    const lines = [
      '---',
      'zdroj: prokop-os-2027',
      'typ: rustovy-strom',
      'aktualizovano: ' + new Date().toISOString().slice(0, 10),
      'xp: ' + (state.xp || 0),
      '---',
      '',
      '# Růstový strom a stav dovedností',
      '',
    ];
    for (const a of state.areas) {
      const pct = areaProgress(a);
      const col = ankiColorForPct(pct);
      const umim = a.skills.filter((s) => s.mastery >= 2).map((s) => s.text);
      const neumim = a.skills.filter((s) => s.mastery < 2).map((s) => s.text);
      lines.push('## ' + a.label + ' (' + pct + ' %, ' + col.label + ')');
      lines.push('- umim: ' + (umim.length ? umim.join('; ') : 'zatím nic'));
      lines.push('- neumim: ' + (neumim.length ? neumim.join('; ') : 'vše zvládnuto'));
      lines.push('');
    }
    return lines.join('\n');
  }

  function importTreeMarkdown(mdText) {
    const lines = String(mdText || '').split(/\r?\n/);
    let currentArea = null;
    let updated = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('## ')) {
        const name = line.slice(3).replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
        currentArea = state.areas.find((a) => a.label.toLowerCase() === name) || null;
      } else if (currentArea && (line.startsWith('- umim:') || line.startsWith('- neumim:'))) {
        const isUmim = line.startsWith('- umim:');
        const body = line.replace(/^- (umim|neumim):\s*/i, '').trim();
        if (!body || body === 'zatím nic' || body === 'vše zvládnuto') continue;
        const items = body.split(';').map((x) => x.trim()).filter(Boolean);
        for (const txt of items) {
          const existing = currentArea.skills.find((s) => s.text.toLowerCase() === txt.toLowerCase());
          if (existing) {
            existing.mastery = isUmim ? Math.max(existing.mastery, 2) : Math.min(existing.mastery, 1);
          } else {
            currentArea.skills.push({ id: 'imp-' + Date.now() + '-' + updated, text: txt, mastery: isUmim ? 2 : 0 });
          }
          updated += 1;
        }
      }
    }
    if (updated > 0) saveLocal();
    return updated;
  }

  function resetToDefault() {
    state = defaultState();
    saveLocal();
  }

  loadLocal();

  root.OS2027Data = {
    get state() { return state; },
    ANKI_LEVELS,
    EXAM_SCHEDULE,
    EXISTING_PAGES,
    areaProgress,
    ankiColorForPct,
    save: saveLocal,
    loadCloud,
    buildTreeObsidianMarkdown,
    importTreeMarkdown,
    resetToDefault,
  };
})(window);
