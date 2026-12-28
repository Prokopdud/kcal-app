/* Datová vrstva Osobní aplikace 2027: localStorage + volitelný Supabase sync s bezpečným fallbackem */
(function (root) {
  const STORAGE_KEY = 'prokop-os2027-v1';

  const DEFAULT_BRANCHES = [
    {
      id: 'anatomie',
      label: 'Anatomie a FBMI',
      color: 'accent',
      level: 4,
      skills: ['Klouby HK a DK', 'Svaly hrudníku, břicha a HK', '3D orientace obratlů', 'Canalis inguinalis'],
      nextGoal: 'Zápočet 6. 1. a zkouška 9. 1. 2027',
    },
    {
      id: 'medicina',
      label: 'Medicína 2027',
      color: 'sky',
      level: 2,
      skills: ['19 kmenů a 43 oborů LF UK', 'Přehled Cesta do vědy', 'Biologie buňky a viry'],
      nextGoal: 'Přihlášky do 28. 2. 2027 a modelové otázky',
    },
    {
      id: 'fitko',
      label: 'Fitko a síla',
      color: 'amber',
      level: 3,
      skills: ['Modul Fitko v kcal-app', 'Knihovna 33 cviků', 'Pravidelný log tréninků'],
      nextGoal: '12 týdnů v kuse po 3 trénincích',
    },
    {
      id: 'vyziva',
      label: 'Výživa a spánek',
      color: 'accent',
      level: 4,
      skills: ['Katalog 16 145 potravin + EAN skener', 'Hlídání domácích zásob', 'Spánek z Obsidianu (Prokop Sync)'],
      nextGoal: 'Průměr spánku nad 8,0 h v lednu',
    },
    {
      id: 'projekty',
      label: 'Kód a systémy',
      color: 'violet',
      level: 3,
      skills: ['PWA kcal-app na Supabase', 'Obsidian plugin Prokop Sync', 'Ikigai deník'],
      nextGoal: 'Provoz Osobní aplikace 2027',
    },
  ];

  const DEFAULT_HABITS = [
    { id: 'hb1', title: 'Anki anatomie (denní limit)', branch: 'anatomie', xp: 25, meta: 'Studium · +25 XP' },
    { id: 'hb2', title: 'Bílkoviny 150 g+ v kcal-app', branch: 'vyziva', xp: 15, meta: 'Výživa · +15 XP' },
    { id: 'hb3', title: 'Trénink ve fitku nebo mobilita', branch: 'fitko', xp: 20, meta: 'Fitko · +20 XP' },
    { id: 'hb4', title: 'Spánek 8+ h (zapsáno v Obsidianu)', branch: 'vyziva', xp: 15, meta: 'Prokop Sync · +15 XP' },
    { id: 'hb5', title: '1 okruh na Medicínu 2027', branch: 'medicina', xp: 15, meta: 'Přijímačky · +15 XP' },
  ];

  const DEFAULT_PLANNER = [
    { id: 'pl1', title: 'Zápočet biochemie (Po 4. 1.)', time: '10:00', fixed: true, minEnergy: 0, branch: 'anatomie', duration: '60 min' },
    { id: 'pl2', title: 'Angličtina test (Po 4. 1.)', time: '15:00', fixed: true, minEnergy: 0, branch: 'anatomie', duration: '45 min' },
    { id: 'pl3', title: 'Anki anatomie: nutné opakování', fixed: false, minEnergy: 15, branch: 'anatomie', duration: '35 min' },
    { id: 'pl4', title: 'Zápis jídel a kontrola zásob v kcal-app', fixed: false, minEnergy: 25, branch: 'vyziva', duration: '10 min' },
    { id: 'pl5', title: 'Anki anatomie: 90 nových karet', fixed: false, minEnergy: 50, branch: 'anatomie', duration: '70 min' },
    { id: 'pl6', title: 'Fitko: silový trénink', fixed: false, minEnergy: 60, branch: 'fitko', duration: '60 min' },
    { id: 'pl7', title: 'Medicína 2027: 1 blok biologie', fixed: false, minEnergy: 75, branch: 'medicina', duration: '45 min' },
  ];

  const EXAM_SCHEDULE = [
    { id: 'ex1', date: 'Po 4. 1. 2027', title: 'Zápočet biochemie (10:00) + Angličtina test (15:00)', tag: 'Blízko' },
    { id: 'ex2', date: 'Út 5. 1. 2027', title: 'Management zápočet (15:00)', tag: 'Plán' },
    { id: 'ex3', date: 'St 6. 1. 2027', title: 'Zápočtový test z anatomie (ze všeho) + Etika zkouška (16:00)', tag: 'Klíčové' },
    { id: 'ex4', date: 'So 9. 1. 2027', title: 'Zkouška z anatomie (plán 1 658 nových karet)', tag: 'Hlavní cíl' },
    { id: 'ex5', date: 'Konec ledna', title: 'Volitelně oprava biologie', tag: 'Rezerva' },
    { id: 'ex6', date: '28. 2. 2027', title: 'Uzávěrka přihlášek na vysoké školy (Medicína / PřF UK)', tag: 'Milník' },
  ];

  const EXISTING_PAGES = [
    { title: 'Studijní plán: anatomie 9. 12. až 9. 1.', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/0856a073-279b-45ae-9875-9b9b2fb1b45a' },
    { title: '3D simulace kloubních plošek obratlů (Th vs. L vs. C)', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/a71621e0-6f00-49fb-86a8-97adb86b95d6' },
    { title: 'Kahoot: Svaly horní končetiny', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/7518eced-58ad-45d6-afcb-5b77226cd737' },
    { title: 'Kahoot: Svaly břicha, bránice a hrudník', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/7faffdaf-3f86-4ee6-9d8b-2b1479843af2' },
    { title: 'Kvíz: klouby a vazy dolní končetiny', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/ce21999c-f326-4c71-acea-a99ff7982aaa' },
    { title: 'Interaktivní test: klouby HK', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/1de34b05-41a2-4b5a-9ec5-f85aa9074cd1' },
    { title: 'Biologie: test varianta B (3. 12. 2024)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/2f122509-9a01-4ff5-b661-332b76068b4d' },
    { title: 'Biologie: 1. přednáška (Biochemické složení buňky)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/c8880abc-9465-4a9d-bb53-8a589bf2cd3d' },
    { title: 'Biologie: 2. přednáška (Nebuněčné organismy)', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/0156c414-95e2-4277-8960-8ec5af3c75ed' },
    { title: 'Masáže ABCD: minulá skupina', cat: 'Kvízy', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/9b4c4181-0a10-4a2c-977a-04bf7f402b97' },
    { title: 'Tibia a fibula, Canalis inguinalis, Svaly hlavy a krku', cat: 'Anatomie', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/70bfacc3-0d79-4636-aa58-45f47c9fe83d' },
    { title: 'Můj ikigai deník', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/86a4ef5e-d94c-413a-b411-cef88ec91000' },
    { title: 'Cesta do vědy (Praha a okolí)', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/258eed2f-8002-4673-9d5e-66d02fcd5479' },
    { title: 'Základní kmeny a specializace lékařů (LF UK)', cat: 'Plán', url: 'https://cursor.com/canvas/store-3325e8e5-739e-47c5-ba9b-7c556141c1e6/ef91d7e2-04fc-4462-8e70-791d00c5f027' },
  ];

  function defaultState() {
    return {
      theme: 'dark',
      tab: 'feed',
      goalMode: 'strom',
      selectedBranch: 'anatomie',
      energy: 65,
      xp: 40,
      branchBoost: { anatomie: 1, medicina: 0, fitko: 0, vyziva: 1, projekty: 0 },
      branches: JSON.parse(JSON.stringify(DEFAULT_BRANCHES)),
      habits: JSON.parse(JSON.stringify(DEFAULT_HABITS)),
      doneHabits: [],
      planner: JSON.parse(JSON.stringify(DEFAULT_PLANNER)),
      donePlanner: [],
      manualMove: {},
      feedItems: [],
      savedIds: [],
      doneExams: [],
      anatomyCardsDone: 0,
      medTopics: { biologie: 20, fyzika: 10, chemie: 15 },
      videoAccounts: { tiktokHandle: '', youtubePlaylist: '' },
    };
  }

  let state = defaultState();
  let cloudAvailable = true;
  let syncTimer = null;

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

  async function enqueueObsidian(item, markdown) {
    const api = root.KcalApp;
    if (!cloudAvailable || !api || api.preview || !api.client || !api.userId) return { queuedCloud: false };
    try {
      const slug = String(item.id || ('note-' + Date.now())).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
      const { error } = await api.client.from('obsidian_inbox_queue').insert({
        user_id: api.userId,
        slug,
        title: String(item.title || 'Poznámka'),
        markdown,
        tags: Array.isArray(item.tags) ? item.tags : ['inbox'],
      });
      if (missingTable(error)) {
        cloudAvailable = false;
        return { queuedCloud: false };
      }
      return { queuedCloud: !error };
    } catch (_e) {
      return { queuedCloud: false };
    }
  }

  loadLocal();

  root.OS2027Data = {
    get state() { return state; },
    get cloudAvailable() { return cloudAvailable; },
    EXAM_SCHEDULE,
    EXISTING_PAGES,
    save: saveLocal,
    loadCloud,
    enqueueObsidian,
  };
})(window);
