(async function () {
  const LEGACY_KEY = 'kcal-app-state-v1';
  const IMPORT_FLAG = 'kcal-app-import-done-v1';
  const UI_KEY = 'kcal-app-ui-v1';
  const ACT_KEY = 'kcal-app-activities-v1';
  const AMOUNT_KEY = 'kcal-app-amount-v1';
  const APP_ROUTES = ['prehled', 'kalorie', 'progres', 'jidla', 'vice', 'nastaveni', 'zasoby', 'mikro', 'fitko', 'os2027'];
  const WEEKDAYS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
  const SALT_GOAL = 5;
  const SUGAR_GOAL = 50;
  const FIBER_DEFAULT = 30;
  const WATER_GOAL = 2500;
  const FOOD_BASE = 'id, owner_id, source, legacy_id, barcode, name, brand, kcal, protein, carbs, fat, fiber, micros, package_g, piece_g, default_serving_g';
  const PAGE = 50;
  const CATEGORIES = [
    { id: 'all', label: 'Vše', terms: [] },
    { id: 'mlecne', label: 'Mléčné', terms: ['jogurt', 'mleko', 'syr', 'tvaroh'] },
    { id: 'maso', label: 'Maso', terms: ['kure', 'maso', 'hovez', 'losos'] },
    { id: 'pecivo', label: 'Pečivo', terms: ['chleb', 'rohlik', 'peciv'] },
    { id: 'ovoce', label: 'Ovoce', terms: ['banan', 'jablko', 'ovoce'] },
    { id: 'zelenina', label: 'Zelenina', terms: ['brokol', 'spenat', 'zelenin'] },
    { id: 'prilohy', label: 'Přílohy', terms: ['ryze', 'brambor', 'testov', 'oves'] },
    { id: 'sladke', label: 'Sladké', terms: ['cokol', 'susen', 'tatrank'] },
    { id: 'napoje', label: 'Nápoje', terms: ['kofola', 'dzus', 'napoj'] },
  ];
  const PRESETS = [
    { name: 'Chůze 30 min', kcal: 140 },
    { name: 'Běh 30 min', kcal: 300 },
    { name: 'Kolo 30 min', kcal: 250 },
    { name: 'Posilování 40 min', kcal: 220 },
  ];
  const SWIPE_OPEN_RATIO = 0.35;
  const SWIPE_DELETE_RATIO = 0.7;
  const SWIPE_FLING = 1.15;
  const SWIPE_AXIS = 8;
  const DIARY_UNDO_MS = 4000;

  const previewMode = new URLSearchParams(location.search).has('nahled');
  const initialHash = location.hash || '';
  let recoveryPending = initialHash.includes('type=recovery');
  let pendingAuthError = '';
  if (initialHash.includes('error=')) {
    const params = new URLSearchParams(initialHash.replace(/^#/, ''));
    pendingAuthError = params.get('error_description') || 'Odkaz vypršel. Pošli si nový.';
  }

  let supabase = null;
  let extraCols = true;
  let addMeal = 'obed';
  let addIntent = 'log';
  let scanIntent = 'log';
  let pantryLoc = 'vse';
  let foodCategory = 'all';
  let foodSegment = 'frequent';
  let searchPage = 0;
  let searchToken = 0;
  let jidlaToken = 0;
  let searchTimer = null;
  let nutrientsOpen = true;
  const mealOpen = {};
  let openMenu = null;
  let amountCtx = null;
  let foodCtx = null;
  let pantryCtx = null;
  let saving = false;
  let ringShown = null;
  let suppressClick = false;
  let openSwipeId = null;
  let entryDrag = null;
  let suppressEntryUntil = 0;
  let ghostClickTimer = 0;
  let diaryUndo = null;
  let swipeEpoch = 0;
  let scrollGuardUntil = 0;
  let sessionUser = null;
  let appUserId = null;
  let activeLoad = null;
  let authMode = 'login';
  let diarySince = null;
  const loadedDays = new Set();
  let mediaStream = null;
  let detectTimer = null;
  let scanning = false;
  let zxingLoading = null;
  let barcodeAbort = null;

  const state = {
    selectedDate: null,
    openedOn: null,
    diary: [],
    goals: [],
    pantry: [],
    water: [],
    weights: [],
    ready: false,
  };
  const foodCache = new Map();
  let bundledCache = null;
  let frequentFoods = [];
  let recentFoods = [];
  let activities = {};
  try {
    activities = JSON.parse(localStorage.getItem(ACT_KEY) || '{}') || {};
  } catch (_) {
    activities = {};
  }

  function todayISO() {
    return pragueDate(new Date());
  }

  function pragueDate(value) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Prague',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(value));
    const get = (type) => parts.find((p) => p.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  }

  function isISO(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function parseISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function toISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(iso, days) {
    const date = parseISO(iso);
    date.setDate(date.getDate() + days);
    return toISO(date);
  }

  function weekStart(iso) {
    const date = parseISO(iso);
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + diff);
    return toISO(date);
  }

  function round(n, d) {
    const p = 10 ** (d ?? 0);
    return Math.round(n * p) / p;
  }

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(value) {
    if (typeof value === 'number') return value;
    if (value == null || value === '') return NaN;
    return parseFloat(String(value).replace(',', '.').trim());
  }

  function fold(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function likeTerm(value) {
    return fold(value).replace(/[%_\\,().]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function normalizeBarcode(code) {
    const cleaned = String(code || '').replace(/\D/g, '');
    return /^[0-9]{6,14}$/.test(cleaned) ? cleaned : '';
  }

  function positiveOrNull(value) {
    const n = num(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  function optionalMacro(value) {
    if (value == null || value === '') return null;
    const n = num(value);
    return Number.isFinite(n) ? n : null;
  }

  function scaled(value, grams, digits) {
    const n = num(value);
    if (!Number.isFinite(n)) return null;
    return round(n * (grams / 100), digits);
  }

  function scaleMicros(micros, scale, digits) {
    const out = {};
    if (!micros || typeof micros !== 'object') return out;
    for (const [key, value] of Object.entries(micros)) {
      const n = num(value);
      if (!Number.isFinite(n)) continue;
      out[key] = round(n * scale, digits);
    }
    return out;
  }

  function totalsFromPer100(per100, grams) {
    const scale = grams / 100;
    return {
      kcal: round(num(per100.kcal) * scale, 2),
      protein: scaled(per100.protein, grams, 2),
      carbs: scaled(per100.carbs, grams, 2),
      fat: scaled(per100.fat, grams, 2),
      fiber: scaled(per100.fiber, grams, 2),
      micros: scaleMicros(per100.micros, scale, 4),
    };
  }

  function snapshotFromFood(food, grams) {
    const per100 = {
      kcal: num(food.kcal),
      protein: optionalMacro(food.protein),
      carbs: optionalMacro(food.carbs),
      fat: optionalMacro(food.fat),
      fiber: optionalMacro(food.fiber),
      micros: food.micros && typeof food.micros === 'object' ? food.micros : {},
    };
    const scaledTotals = totalsFromPer100(per100, grams);
    return {
      food_name_snapshot: String(food.name).slice(0, 200),
      kcal_per_100g: per100.kcal,
      protein_per_100g: per100.protein,
      carbs_per_100g: per100.carbs,
      fat_per_100g: per100.fat,
      fiber_per_100g: per100.fiber,
      micros_per_100g: per100.micros,
      kcal: scaledTotals.kcal,
      protein: scaledTotals.protein,
      carbs: scaledTotals.carbs,
      fat: scaledTotals.fat,
      fiber: scaledTotals.fiber,
      micros: scaledTotals.micros,
    };
  }

  function addNum(sum, value) {
    const n = num(value);
    return Number.isFinite(n) ? sum + n : sum;
  }

  function mealLabel(id) {
    return (KCAL.mealLabels && KCAL.mealLabels[id]) || id;
  }

  function mealMeta(id) {
    return (KCAL.meals || []).find((meal) => meal.id === id) || { id, label: mealLabel(id), emoji: '🍽️' };
  }

  function splitBrand(name, brand) {
    if (brand) return { name, brand };
    const match = String(name || '').match(/^(.*)\s+\(([^)]+)\)\s*$/);
    if (!match) return { name, brand: '' };
    const inside = match[2].trim();
    if (!/^[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ0-9]/.test(inside) || inside.length < 2) return { name, brand: '' };
    return { name: match[1].trim(), brand: inside };
  }

  function safeImage(url) {
    if (!url || typeof url !== 'string') return '';
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' ? parsed.href : '';
    } catch (_) {
      return '';
    }
  }

  function foodEmoji(food) {
    const blob = fold(`${food.category || ''} ${food.name || ''} ${food.brand || ''}`);
    const rules = [
      [/jogurt|mleko|syr|tvaroh|mlecn/, '🥛'],
      [/kure|maso|hovez|vepr|ryb|losos|sunk|protein/, '🍗'],
      [/banan|jabl|ovoce|pomeranc|jahod/, '🍌'],
      [/brokol|spenat|zelenin|salat|okurk|rajc/, '🥦'],
      [/chleb|peciv|rohlik|housk/, '🍞'],
      [/cokol|slad|susen|tatrank|orech/, '🍫'],
      [/kofola|dzus|napoj|limon|caj|voda/, '🥤'],
      [/ryze|testov|bramb|oves|cocka/, '🍚'],
      [/vejce/, '🥚'],
      [/olej|maslo/, '🫒'],
    ];
    for (const [re, emoji] of rules) {
      if (re.test(blob)) return emoji;
    }
    return '🍽️';
  }

  function matchesCategory(food, catId) {
    if (!catId || catId === 'all') return true;
    const cat = CATEGORIES.find((item) => item.id === catId);
    if (!cat || !cat.terms.length) return true;
    const blob = fold(`${food.name} ${food.brand || ''} ${food.category || ''}`);
    return cat.terms.some((term) => blob.includes(term));
  }

  function foodSelect() {
    return extraCols ? FOOD_BASE + ', category, image_url' : FOOD_BASE;
  }

  function mapDbFood(row) {
    if (!row) return null;
    const parts = splitBrand(row.name, row.brand || '');
    return {
      dbId: row.id,
      id: row.legacy_id || ('db:' + row.id),
      legacyId: row.legacy_id || null,
      name: parts.name,
      brand: parts.brand || '',
      category: row.category || '',
      image_url: safeImage(row.image_url),
      barcode: row.barcode || '',
      kcal: num(row.kcal),
      protein: optionalMacro(row.protein),
      carbs: optionalMacro(row.carbs),
      fat: optionalMacro(row.fat),
      fiber: optionalMacro(row.fiber),
      micros: row.micros || {},
      package_g: positiveOrNull(row.package_g),
      piece_g: positiveOrNull(row.piece_g),
      default_serving_g: positiveOrNull(row.default_serving_g) || 100,
      source: row.source,
      owned: !!row.owner_id,
      custom: !!row.owner_id,
      off: row.source === 'off',
    };
  }

  function mapBundled(food) {
    const id = String(food.id);
    const parts = splitBrand(food.name, food.brand || '');
    return {
      dbId: null,
      id,
      legacyId: id,
      name: parts.name,
      brand: parts.brand || '',
      category: food.category || '',
      image_url: safeImage(food.image_url),
      barcode: food.barcode ? String(food.barcode) : '',
      kcal: num(food.kcal),
      protein: optionalMacro(food.protein),
      carbs: optionalMacro(food.carbs),
      fat: optionalMacro(food.fat),
      fiber: optionalMacro(food.fiber),
      micros: food.micros || {},
      package_g: positiveOrNull(food.package_g),
      piece_g: positiveOrNull(food.piece_g),
      default_serving_g: positiveOrNull(food.default_serving_g) || 100,
      source: id.startsWith('off:') ? 'off' : 'builtin',
      owned: false,
      custom: false,
      off: id.startsWith('off:'),
    };
  }

  function cacheFood(food) {
    if (!food) return null;
    if (food.dbId != null) foodCache.set('db:' + food.dbId, food);
    if (food.id) foodCache.set('id:' + food.id, food);
    if (food.legacyId) foodCache.set('leg:' + food.legacyId, food);
    if (food.barcode) foodCache.set('bc:' + food.barcode, food);
    return food;
  }

  function foodById(id) {
    if (id == null || id === '') return null;
    const key = String(id);
    return foodCache.get('db:' + key)
      || foodCache.get('id:' + key)
      || foodCache.get('leg:' + key)
      || foodCache.get('bc:' + key)
      || null;
  }

  function bundledFoods() {
    if (bundledCache) return bundledCache;
    bundledCache = (KCAL.foods || []).map((food) => cacheFood(mapBundled(food)));
    return bundledCache;
  }

  function allKnownFoods() {
    const map = new Map();
    for (const food of bundledFoods()) map.set(food.id, food);
    for (const food of foodCache.values()) map.set(food.id, food);
    return [...map.values()];
  }

  function goalsFor(date) {
    let best = null;
    for (const row of state.goals) {
      if (row.effective_from <= date && (!best || row.effective_from > best.effective_from)) best = row;
    }
    return best;
  }

  function entriesOn(date) {
    return state.diary.filter((entry) => entry.date === date);
  }

  function dayTotals(date) {
    const totals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micros: {} };
    for (const entry of entriesOn(date)) {
      totals.kcal = addNum(totals.kcal, entry.kcal);
      totals.protein = addNum(totals.protein, entry.protein);
      totals.carbs = addNum(totals.carbs, entry.carbs);
      totals.fat = addNum(totals.fat, entry.fat);
      totals.fiber = addNum(totals.fiber, entry.fiber);
      for (const [key, value] of Object.entries(entry.micros || {})) {
        const n = num(value);
        if (!Number.isFinite(n)) continue;
        totals.micros[key] = (totals.micros[key] || 0) + n;
      }
    }
    totals.kcal = round(totals.kcal);
    totals.protein = round(totals.protein, 1);
    totals.carbs = round(totals.carbs, 1);
    totals.fat = round(totals.fat, 1);
    totals.fiber = round(totals.fiber, 1);
    return totals;
  }

  function saltFromMicros(micros) {
    if (!micros) return 0;
    if (micros.salt_g != null && Number.isFinite(num(micros.salt_g))) return num(micros.salt_g);
    if (micros.na_mg != null && Number.isFinite(num(micros.na_mg))) return num(micros.na_mg) * 2.5 / 1000;
    return 0;
  }

  function sugarFromMicros(micros) {
    if (!micros || micros.sugars_g == null) return 0;
    const n = num(micros.sugars_g);
    return Number.isFinite(n) ? n : 0;
  }

  function nutrientEaten(date, key) {
    const totals = dayTotals(date);
    if (key === 'salt') return round(entriesOn(date).reduce((sum, entry) => sum + saltFromMicros(entry.micros), 0), 2);
    if (key === 'sugars') return round(entriesOn(date).reduce((sum, entry) => sum + sugarFromMicros(entry.micros), 0), 1);
    return totals[key] || 0;
  }

  function activityKcal(date) {
    return round((activities[date] || []).reduce((sum, item) => sum + num(item.kcal), 0));
  }

  function saveActivities() {
    try { localStorage.setItem(ACT_KEY, JSON.stringify(activities)); } catch (_) {}
  }

  function streakCount() {
    const today = todayISO();
    let cursor = dayTotals(today).kcal > 0 ? today : addDays(today, -1);
    if (dayTotals(cursor).kcal <= 0) return 0;
    let count = 0;
    while (dayTotals(cursor).kcal > 0 && count < 400) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  }

  function dayWord(count) {
    if (count === 1) return 'den';
    if (count >= 2 && count <= 4) return 'dny';
    return 'dní';
  }

  function formatDate(iso) {
    return parseISO(iso).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
  }

  function formatLong(iso) {
    const today = todayISO();
    if (iso === today) return 'dnes, ' + formatDate(iso);
    if (iso === addDays(today, -1)) return 'včera, ' + formatDate(iso);
    if (iso === addDays(today, 1)) return 'zítra, ' + formatDate(iso);
    return parseISO(iso).toLocaleDateString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' });
  }

  function toast(msg, ms) {
    const el = document.getElementById('toast');
    el.classList.remove('toast-action');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), ms || 2400);
  }

  function showUndoToast(run) {
    const el = document.getElementById('toast');
    clearTimeout(toast._t);
    const label = document.createElement('span');
    label.textContent = 'Smazáno';
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.textContent = '·';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo';
    btn.textContent = 'Vrátit';
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      clearTimeout(toast._t);
      el.classList.remove('show', 'toast-action');
      run();
    });
    el.classList.add('toast-action');
    el.replaceChildren(label, dot, btn);
    el.classList.add('show');
    toast._t = setTimeout(() => {
      el.classList.remove('show', 'toast-action');
      if (!el.classList.contains('show')) el.replaceChildren();
    }, DIARY_UNDO_MS);
  }

  function persistUi() {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({
        selectedDate: state.selectedDate,
        openedOn: state.openedOn,
      }));
    } catch (_) {}
  }

  function readLegacy() {
    try {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function loadUiDate() {
    const today = todayISO();
    try {
      const saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
      if (saved && saved.openedOn === today && isISO(saved.selectedDate)) return saved.selectedDate;
    } catch (_) {}
    const legacy = readLegacy();
    if (legacy && legacy.openedOn === today && isISO(legacy.selectedDate)) return legacy.selectedDate;
    return today;
  }

  function hasRealLegacy(saved) {
    if (!saved) return false;
    const diary = Array.isArray(saved.diary) ? saved.diary : [];
    if (diary.some((entry) => entry && entry.id && !/^d\d{1,2}$/.test(String(entry.id)))) return true;
    if (Array.isArray(saved.customFoods) && saved.customFoods.length) return true;
    if (Array.isArray(saved.offFoods) && saved.offFoods.length) return true;
    if (saved.foodOverrides && typeof saved.foodOverrides === 'object' && Object.keys(saved.foodOverrides).length) return true;
    return false;
  }

  function cleanImportFood(food) {
    if (!food || typeof food !== 'object') return null;
    const copy = { ...food };
    const code = normalizeBarcode(copy.barcode);
    if (code) copy.barcode = code;
    else delete copy.barcode;
    return copy;
  }

  async function maybeImport(userId) {
    if (localStorage.getItem(IMPORT_FLAG)) return null;
    const saved = readLegacy();
    if (!hasRealLegacy(saved)) {
      localStorage.setItem(IMPORT_FLAG, userId);
      return null;
    }
    const payload = {
      diary: saved.diary || [],
      customFoods: (saved.customFoods || []).map(cleanImportFood).filter(Boolean),
      offFoods: (saved.offFoods || []).map(cleanImportFood).filter(Boolean),
      foodOverrides: saved.foodOverrides || {},
    };
    const { data, error } = await supabase.rpc('import_local_state', { payload });
    if (error) throw error;
    localStorage.setItem(IMPORT_FLAG, userId);
    return data;
  }

  function mapGoal(row) {
    return {
      id: row.id,
      effective_from: row.effective_from,
      kcal: num(row.kcal),
      protein_g: num(row.protein_g),
      carbs_g: num(row.carbs_g),
      fat_g: num(row.fat_g),
      fiber_g: row.fiber_g == null ? null : num(row.fiber_g),
    };
  }

  function mapEntry(row) {
    const per = (value) => (value == null || value === '' ? null : num(value));
    return {
      id: String(row.id),
      dbId: row.id,
      date: row.eaten_on,
      meal: row.meal,
      foodId: row.food_id == null ? null : String(row.food_id),
      grams: num(row.grams),
      name: row.food_name_snapshot,
      kcal: per(row.kcal),
      protein: per(row.protein),
      carbs: per(row.carbs),
      fat: per(row.fat),
      fiber: per(row.fiber),
      micros: row.micros || {},
      per100: {
        kcal: per(row.kcal_per_100g),
        protein: per(row.protein_per_100g),
        carbs: per(row.carbs_per_100g),
        fat: per(row.fat_per_100g),
        fiber: per(row.fiber_per_100g),
        micros: row.micros_per_100g || {},
      },
    };
  }

  function mapPantry(row) {
    const embedded = Array.isArray(row.foods) ? row.foods[0] : row.foods;
    return {
      id: row.id,
      foodId: row.food_id,
      name: (embedded && embedded.name) || 'Neznámá potravina',
      brand: (embedded && embedded.brand) || '',
      loc: row.loc,
      qty: num(row.quantity),
      unit: row.unit,
      expiry: row.expiry || '',
      opened: !!row.opened,
    };
  }

  function entriesForMeal(date, mealId) {
    return entriesOn(date).filter((entry) => entry.meal === mealId || (mealId === 'odpoledni' && entry.meal === 'svacina'));
  }

  async function refreshPantry() {
    const cols = extraCols ? 'name, brand, category, image_url' : 'name, brand';
    const embedded = await supabase.from('pantry_items').select(`id, loc, quantity, unit, expiry, opened, food_id, foods(${cols})`).order('id');
    if (!embedded.error) {
      state.pantry = (embedded.data || []).map(mapPantry);
      return;
    }
    const plain = await supabase.from('pantry_items').select('id, loc, quantity, unit, expiry, opened, food_id').order('id');
    if (plain.error) throw plain.error;
    state.pantry = (plain.data || []).map(mapPantry);
  }

  async function loadRecents() {
    const cols = foodSelect();
    const pull = async (order) => supabase
      .from('food_recents')
      .select(`food_id, last_used_at, use_count, foods(${cols})`)
      .order(order, { ascending: false })
      .limit(PAGE);
    let freq = await pull('use_count');
    if (freq.error && extraCols) {
      extraCols = false;
      freq = await pull('use_count');
    }
    const recent = freq.error ? { data: [] } : await pull('last_used_at');
    const mapRows = (rows) => (rows || []).map((row) => row.foods && cacheFood(mapDbFood(row.foods))).filter(Boolean);
    frequentFoods = mapRows(freq.data);
    recentFoods = mapRows(recent.data);
  }

  async function loadAll(session) {
    let imported = null;
    try {
      imported = await maybeImport(session.user.id);
    } catch (err) {
      console.warn(err);
      toast('Starý deník z prohlížeče se nepodařilo přenést.', 4200);
    }
    const probe = await supabase.from('foods').select('id, category, image_url').limit(1);
    extraCols = !probe.error;
    const today = todayISO();
    diarySince = addDays(today, -180);
    const [diaryRes, goalsRes, waterRes, weightRes] = await Promise.all([
      supabase.from('diary_entries').select('*').gte('eaten_on', diarySince).order('id', { ascending: true }),
      supabase.from('user_goals').select('id, effective_from, kcal, protein_g, carbs_g, fat_g, fiber_g').order('effective_from'),
      supabase.from('water_logs').select('id, logged_at, ml').order('logged_at', { ascending: false }).limit(180),
      supabase.from('weight_logs').select('id, logged_on, kg').order('logged_on', { ascending: false }).limit(400),
    ]);
    if (diaryRes.error) throw diaryRes.error;
    if (goalsRes.error) throw goalsRes.error;
    state.diary = (diaryRes.data || []).map(mapEntry);
    state.goals = (goalsRes.data || []).map(mapGoal);
    state.water = (waterRes.data || []).map((row) => ({ id: row.id, date: pragueDate(row.logged_at), ml: num(row.ml) }));
    state.weights = weightRes.data || [];
    await refreshPantry();
    try { await loadRecents(); } catch (err) { console.warn(err); }
    state.selectedDate = loadUiDate();
    state.openedOn = today;
    state.ready = true;
    if (imported && Number(imported.entries_imported) > 0) toast(`Přenesený deník: ${imported.entries_imported} zápisů.`, 3600);
  }

  async function ensureDay(iso) {
    if (previewMode || !supabase || !diarySince || iso >= diarySince || loadedDays.has(iso)) return;
    loadedDays.add(iso);
    const { data, error } = await supabase.from('diary_entries').select('*').eq('eaten_on', iso);
    if (error) return;
    const fresh = (data || []).map(mapEntry);
    state.diary = state.diary.filter((entry) => entry.date !== iso).concat(fresh);
  }

  async function ensureFoodRow(food) {
    if (!food) throw new Error('missing food');
    if (previewMode) {
      if (!food.id) food.id = 'u' + Date.now().toString(36);
      cacheFood(food);
      return food.dbId || food.id;
    }
    if (food.dbId) return food.dbId;
    const userId = sessionUser && sessionUser.id;
    if (!userId) throw new Error('no session');
    const legacy = food.legacyId || (food.id && !String(food.id).startsWith('db:') ? String(food.id) : null);
    const barcode = normalizeBarcode(food.barcode);
    if (barcode) {
      const { data } = await supabase.from('foods').select(foodSelect()).eq('barcode', barcode).limit(5);
      const rows = data || [];
      const own = rows.find((row) => row.owner_id === userId);
      if (own) {
        cacheFood(mapDbFood(own));
        return own.id;
      }
      const shared = rows.find((row) => !row.owner_id);
      if (shared && food.source !== 'off' && !food.off) return shared.id;
    }
    if (legacy && food.source !== 'off' && !food.off) {
      const { data } = await supabase.from('foods').select('id').is('owner_id', null).eq('legacy_id', legacy).limit(1);
      if (data && data[0]) return data[0].id;
    }
    const source = food.off || food.source === 'off' || (legacy && String(legacy).startsWith('off:')) ? 'off' : 'manual';
    const payload = {
      owner_id: userId,
      source,
      legacy_id: legacy,
      barcode: barcode || null,
      name: String(food.name || '').trim().slice(0, 120),
      brand: food.brand ? String(food.brand).trim().slice(0, 80) : null,
      category: food.category ? String(food.category).trim().slice(0, 40) : null,
      image_url: safeImage(food.image_url) || null,
      kcal: num(food.kcal),
      protein: optionalMacro(food.protein),
      carbs: optionalMacro(food.carbs),
      fat: optionalMacro(food.fat),
      fiber: optionalMacro(food.fiber),
      micros: food.micros && typeof food.micros === 'object' ? food.micros : {},
      package_g: positiveOrNull(food.package_g),
      piece_g: positiveOrNull(food.piece_g),
      default_serving_g: positiveOrNull(food.default_serving_g) || 100,
    };
    if (!payload.name || !Number.isFinite(payload.kcal)) throw new Error('invalid food');
    let body = { ...payload };
    if (!extraCols) {
      delete body.category;
      delete body.image_url;
    }
    let res = await supabase.from('foods').insert(body).select(foodSelect()).single();
    if (res.error && /category|image_url/.test(String(res.error.message || ''))) {
      extraCols = false;
      delete body.category;
      delete body.image_url;
      res = await supabase.from('foods').insert(body).select(foodSelect()).single();
    }
    if (res.error && res.error.code === '23505') {
      const { data: rows } = await supabase.from('foods').select(foodSelect()).eq('owner_id', userId).limit(20);
      const again = (rows || []).find((row) => (legacy && row.legacy_id === legacy) || (barcode && row.barcode === barcode));
      if (again) {
        cacheFood(mapDbFood(again));
        return again.id;
      }
    }
    if (res.error) throw res.error;
    cacheFood(mapDbFood(res.data));
    return res.data.id;
  }

  function filterLocal(query, category) {
    const term = fold(query.trim());
    return allKnownFoods().filter((food) => {
      if (!matchesCategory(food, category)) return false;
      if (!term) return category !== 'all';
      const hay = fold(`${food.name} ${food.brand || ''} ${food.category || ''}`); const words = term.split(/\s+/).filter(Boolean); return words.every((w) => hay.includes(w));
    });
  }

  async function searchFoods(query, category, page) {
    const local = filterLocal(query, category);
    if (previewMode || !supabase) return local.slice(page * PAGE, page * PAGE + PAGE);
    const term = likeTerm(query);
    const cat = CATEGORIES.find((item) => item.id === category);
    const from = page * PAGE;
    let req = supabase.from('foods').select(foodSelect());
    if (term) { const words = term.split(/\s+/).filter(Boolean); for (const w of words) req = req.ilike('name_search', `%${w}%`); }
    else if (cat && cat.terms.length) req = req.or(cat.terms.slice(0, 4).map((item) => `name_search.ilike.%${item}%`).join(','));
    else return local.slice(0, PAGE);
    let res = await req.range(from, from + PAGE - 1);
    if (res.error) {
      extraCols = false;
      const safe = (term || (cat && cat.terms[0]) || '').replace(/[%_,.()]/g, '');
      let req2 = supabase.from('foods').select(FOOD_BASE);
      if (safe) req2 = req2.or(`name.ilike.%${safe}%,brand.ilike.%${safe}%`);
      res = await req2.range(from, from + PAGE - 1);
    }
    if (res.error) return page === 0 ? local.slice(0, PAGE) : [];
    let remote = (res.data || []).map((row) => cacheFood(mapDbFood(row))).filter(Boolean);
    if (category !== 'all') remote = remote.filter((food) => matchesCategory(food, category));
    if (page === 0) {
      const seen = new Set();
      remote.forEach((food) => {
        if (food.barcode) seen.add(String(food.barcode));
        if (food.legacyId) seen.add(String(food.legacyId));
      });
      for (const food of local) {
        if (remote.length >= PAGE) break;
        const key = food.barcode || food.legacyId;
        if (key && seen.has(String(key))) continue;
        remote.push(food);
      }
    }
    return remote;
  }

  function gramsFromText(text) {
    const source = String(text || '').toLowerCase().replace(',', '.');
    if (!source) return null;
    const multi = source.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g)\b/);
    if (multi) {
      const amount = Number(multi[1]) * Number(multi[2]);
      return multi[3] === 'kg' ? amount * 1000 : amount;
    }
    const one = source.match(/(\d+(?:\.\d+)?)\s*(kg|g)\b/);
    if (!one) return null;
    const amount = Number(one[1]);
    return one[2] === 'kg' ? amount * 1000 : amount;
  }

  function gramsFromOff(product) {
    const unit = String(product.product_quantity_unit || '').trim().toLowerCase();
    const quantity = num(product.product_quantity);
    if (Number.isFinite(quantity) && quantity > 0) {
      if (unit === 'kg') return quantity * 1000;
      if (unit === 'g' || unit === 'gr' || unit === 'gram' || unit === 'grams') return quantity;
      if (unit === 'mg') return quantity / 1000;
      if (unit) return null;
    }
    return gramsFromText(product.quantity);
  }

  function servingGrams(product) {
    const fromSize = gramsFromText(product.serving_size);
    if (fromSize) return fromSize;
    const quantity = num(product.serving_quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return null;
    const size = String(product.serving_size || '').toLowerCase();
    if (/ml|cl|dl|\bl\b/.test(size)) return null;
    if (/\bkg\b/.test(size)) return quantity * 1000;
    return quantity;
  }

  function offNutrition(nutriments) {
    const source = nutriments || {};
    let kcal = num(source['energy-kcal_100g']);
    if (!Number.isFinite(kcal)) kcal = num(source['energy-kcal']);
    if (!Number.isFinite(kcal)) {
      const kj = num(source['energy-kj_100g']);
      if (Number.isFinite(kj)) kcal = kj / 4.184;
    }
    if (!Number.isFinite(kcal) || kcal < 0 || kcal > 2000) return null;
    const macro = (key) => {
      if (!(key in source) || source[key] == null || source[key] === '') return null;
      const value = num(source[key]);
      if (!Number.isFinite(value) || value < 0 || value > 100) return null;
      return round(value, 1);
    };
    const micros = {};
    const sugars = macro('sugars_100g');
    if (sugars != null) micros.sugars_g = sugars;
    let salt = macro('salt_100g');
    if (salt == null) {
      const sodium = num(source['sodium_100g']);
      if (Number.isFinite(sodium) && sodium >= 0 && sodium <= 40) salt = round(sodium * 2.5, 2);
    }
    if (salt != null) micros.salt_g = salt;
    return {
      kcal: round(kcal, 1),
      protein: macro('proteins_100g'),
      carbs: macro('carbohydrates_100g'),
      fat: macro('fat_100g'),
      fiber: macro('fiber_100g'),
      micros,
    };
  }

  function offCategory(product) {
    const tags = product.categories_tags_cs || product.categories_tags;
    if (Array.isArray(tags) && tags.length) {
      return String(tags[tags.length - 1]).replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').slice(0, 40);
    }
    const parts = String(product.categories || '').split(',').map((part) => part.trim()).filter(Boolean);
    return parts.length ? parts[parts.length - 1].slice(0, 40) : '';
  }

  function mapOffProduct(product) {
    if (!product) return null;
    const code = normalizeBarcode(product.code);
    const name = String(product.product_name_cs || product.product_name || '').trim().slice(0, 120);
    if (!code || !name) return null;
    const nutrition = offNutrition(product.nutriments);
    const pack = gramsFromOff(product);
    const piece = servingGrams(product);
    const image = safeImage(product.image_front_small_url || product.image_front_url || product.image_url || '');
    const food = {
      id: 'off:' + code,
      legacyId: 'off:' + code,
      dbId: null,
      name,
      brand: String(product.brands || '').split(',')[0].trim().slice(0, 60),
      category: offCategory(product),
      image_url: image,
      barcode: code,
      off: true,
      owned: true,
      custom: true,
      source: 'off',
      micros: nutrition ? nutrition.micros : {},
      kcal: nutrition ? nutrition.kcal : null,
      protein: nutrition ? nutrition.protein : null,
      carbs: nutrition ? nutrition.carbs : null,
      fat: nutrition ? nutrition.fat : null,
      fiber: nutrition ? nutrition.fiber : null,
      default_serving_g: piece || 100,
    };
    if (pack && pack > 0 && pack <= 20000) food.package_g = round(pack, 1);
    if (piece && piece > 0 && piece <= 5000) food.piece_g = round(piece, 1);
    return food;
  }

  async function offGet(url, signal) {
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (response.status === 404) return null;
      if (response.status !== 503 && response.status !== 429) break;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
    if (!response || !response.ok) throw new Error('Open Food Facts ' + (response && response.status));
    return response.json();
  }

  async function fetchOffByCode(code, signal) {
    const fields = 'code,product_name,product_name_cs,brands,categories,categories_tags,categories_tags_cs,image_front_small_url,image_front_url,image_url,quantity,product_quantity,product_quantity_unit,serving_quantity,serving_size,nutriments';
    const data = await offGet(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`,
      signal
    );
    if (!data || data.status !== 1 || !data.product) return null;
    return mapOffProduct(data.product);
  }

  async function fetchFoodByBarcode(code) {
    if (previewMode || !supabase) {
      return allKnownFoods().find((food) => food.barcode === code) || null;
    }
    let res = await supabase.from('foods').select(foodSelect()).eq('barcode', code).limit(5);
    if (res.error && extraCols) {
      extraCols = false;
      res = await supabase.from('foods').select(foodSelect()).eq('barcode', code).limit(5);
    }
    if (res.error) throw res.error;
    const rows = res.data || [];
    const own = rows.find((row) => row.owner_id);
    const hit = own || rows[0];
    return hit ? cacheFood(mapDbFood(hit)) : null;
  }

  function loggedAtFor(iso) {
    if (iso === todayISO()) return new Date().toISOString();
    return new Date(iso + 'T10:00:00Z').toISOString();
  }

  function isMealConstraint(err) {
    const msg = String((err && (err.message || err.details)) || '');
    return err && (err.code === '23514' || /diary_meal_check/.test(msg));
  }

  function mealConstraintToast() {
    toast('Dopolední svačina, odpolední svačina a druhá večeře potřebují SQL v supabase/migrations/20261214_meals_and_food_display.sql. Snídaně, oběd a večeře jdou zapsat hned.', 5600);
  }

  function redirectUrl() {
    const url = new URL(location.href);
    url.hash = '';
    url.search = '';
    return url.origin + url.pathname;
  }

  function czechAuthError(err) {
    const code = String((err && (err.code || err.error_code)) || '');
    const msg = String((err && err.message) || '');
    const hay = (code + ' ' + msg).toLowerCase();
    if (code === 'password_mismatch') return 'Hesla se neshodují.';
    if (hay.includes('invalid_credentials') || hay.includes('invalid login')) return 'E-mail nebo heslo nesedí.';
    if (hay.includes('email_not_confirmed') || hay.includes('not confirmed')) return 'Nejdřív potvrď e-mail, pak se přihlas.';
    if (hay.includes('user_already_exists') || hay.includes('already registered') || hay.includes('already been registered')) {
      return 'Účet s tímhle e-mailem už existuje. Přihlas se.';
    }
    if (hay.includes('email_address_not_authorized')) return 'Na tuhle adresu teď nejde poslat e-mail.';
    if (hay.includes('over_email_send_rate_limit') || hay.includes('email rate limit')) return 'E-mailů bylo moc najednou. Zkus to za chvíli.';
    if (hay.includes('email_address_invalid') || (hay.includes('invalid') && hay.includes('email'))) return 'E-mail nevypadá správně.';
    if (hay.includes('weak_password') || (hay.includes('password') && (hay.includes('short') || hay.includes('least') || hay.includes('6')))) {
      return 'Heslo musí mít aspoň 6 znaků.';
    }
    if (hay.includes('redirect')) return 'Tahle adresa není v Supabase povolená jako návrat z e-mailu.';
    return 'Nepovedlo se to. Zkus to znovu.';
  }

  function showAuthError(message) {
    const error = document.getElementById('auth-error');
    const info = document.getElementById('auth-info');
    if (info) info.hidden = true;
    if (!error) return;
    error.hidden = !message;
    error.textContent = message || '';
  }

  function showAuthInfo(message) {
    const error = document.getElementById('auth-error');
    const info = document.getElementById('auth-info');
    if (error) error.hidden = true;
    if (!info) return;
    info.hidden = !message;
    info.textContent = message || '';
  }

  function showAuthMode(mode) {
    authMode = mode;
    const titles = { login: 'Přihlášení', signup: 'Nový účet', reset: 'Zapomenuté heslo', recovery: 'Nové heslo' };
    const leads = {
      login: 'Deník, potraviny a cíle se ukládají k tvému účtu.',
      signup: 'Po odeslání přijde e-mail s odkazem. Heslo má aspoň 6 znaků.',
      reset: 'Pošleme odkaz na nové heslo. Otevři ho v tomhle prohlížeči.',
      recovery: 'Nastav si nové heslo k tomuto účtu.',
    };
    const submits = { login: 'Přihlásit se', signup: 'Vytvořit účet', reset: 'Poslat odkaz', recovery: 'Uložit heslo' };
    document.getElementById('auth-title').textContent = titles[mode];
    document.getElementById('auth-lead').textContent = leads[mode];
    document.getElementById('auth-form').hidden = false;
    document.getElementById('auth-links').hidden = mode === 'recovery';
    document.getElementById('auth-email-field').hidden = mode === 'recovery';
    document.getElementById('auth-password-field').hidden = mode === 'reset';
    document.getElementById('auth-password2-field').hidden = mode !== 'signup' && mode !== 'recovery';
    document.getElementById('auth-submit').textContent = submits[mode];
    document.getElementById('auth-submit').disabled = false;
    const password = document.getElementById('auth-password');
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    document.getElementById('auth-password-label').textContent = mode === 'recovery' ? 'Nové heslo' : 'Heslo';
    const toggle = document.getElementById('auth-toggle');
    const reset = document.getElementById('auth-reset');
    if (mode === 'login') {
      toggle.hidden = false;
      toggle.textContent = 'Nemám účet — vytvořit';
      reset.hidden = false;
    } else if (mode === 'signup') {
      toggle.hidden = false;
      toggle.textContent = 'Už účet mám — přihlásit';
      reset.hidden = true;
    } else if (mode === 'reset') {
      toggle.hidden = false;
      toggle.textContent = 'Zpět na přihlášení';
      reset.hidden = true;
    }
    showShell('auth');
  }

  function showLoading(message) {
    document.getElementById('auth-title').textContent = message;
    document.getElementById('auth-lead').textContent = 'Chvilku.';
    document.getElementById('auth-form').hidden = true;
    document.getElementById('auth-links').hidden = true;
    showAuthError('');
    showShell('auth');
  }

  function showShell(mode) {
    const loggedIn = mode === 'app';
    document.getElementById('bottom-nav').hidden = !loggedIn;
    document.getElementById('topbar').hidden = !loggedIn;
    if (!loggedIn) {
      document.querySelectorAll('.screen').forEach((screen) => {
        screen.classList.toggle('active', screen.id === 'screen-auth');
      });
    }
  }

  function routeFromHash() {
    const raw = decodeURIComponent((location.hash || '').replace(/^#/, ''));
    if (!raw || raw.includes('=') || raw.includes('&')) return 'prehled';
    if (raw === 'dnes' || raw === 'pridat') return 'prehled';
    if (raw === 'os2027' || raw.startsWith('os2027/')) return raw;
    if (raw === 'fitko' || raw.startsWith('fitko/')) return 'prehled';
    return APP_ROUTES.includes(raw) ? raw : 'prehled';
  }

  function cleanAuthHash() {
    const hash = location.hash || '';
    if (!(hash.includes('access_token') || hash.includes('error=') || hash.includes('refresh_token'))) return;
    const route = recoveryPending ? '' : '#' + routeFromHash();
    history.replaceState(null, '', location.pathname + location.search + route);
  }

  function navKey(name) {
    if (name === 'zasoby' || name === 'mikro' || name === 'nastaveni') return 'vice';
    if (String(name).startsWith('fitko')) return 'fitko';
    if (String(name).startsWith('os2027') || name === 'kalorie') return 'prehled';
    return name;
  }

  function activeScreen() {
    const active = document.querySelector('.screen.active');
    return active ? active.id.replace('screen-', '') : 'prehled';
  }

  async function enterApp(session) {
    if (!session || !session.user || recoveryPending) return;
    if (appUserId === session.user.id && state.ready) {
      showShell('app');
      navigate(routeFromHash());
      return;
    }
    if (activeLoad) return activeLoad;
    activeLoad = (async () => {
      sessionUser = session.user;
      showLoading('Načítám deník…');
      try {
        await loadAll(session);
        appUserId = session.user.id;
        cleanAuthHash();
        publishApi();
        showShell('app');
        navigate(routeFromHash());
      } catch (err) {
        console.warn(err);
        state.ready = false;
        appUserId = null;
        showAuthMode('login');
        showAuthError('Deník se nepodařilo načíst. Zkus to znovu.');
      } finally {
        activeLoad = null;
      }
    })();
    return activeLoad;
  }

  function onAuth(event, session) {
    cleanAuthHash();
    if (recoveryPending || event === 'PASSWORD_RECOVERY') {
      recoveryPending = true;
      sessionUser = session ? session.user : sessionUser;
      showAuthMode('recovery');
      return;
    }
    if (!session) {
      appUserId = null;
      sessionUser = null;
      state.ready = false;
      state.diary = [];
      state.goals = [];
      state.pantry = [];
      showAuthMode(authMode === 'signup' || authMode === 'reset' ? authMode : 'login');
      if (pendingAuthError) {
        showAuthError(pendingAuthError);
        pendingAuthError = '';
      }
      return;
    }
    void enterApp(session);
  }

  function setRing(el, ratio) {
    const r = Number(el.getAttribute('r')) || 46;
    const circ = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    el.style.strokeDasharray = String(circ);
    el.style.strokeDashoffset = String(circ * (1 - clamped));
  }

  function paintKcalRing(kcal, goalKcal) {
    const ring = document.getElementById('kcal-ring');
    const wrap = document.getElementById('kcal-wrap');
    const ratio = goalKcal ? kcal / goalKcal : 0;
    const sameDay = ringShown && ringShown.date === state.selectedDate;
    if (!sameDay) {
      ring.style.transition = 'none';
      setRing(ring, ratio);
      void ring.getBoundingClientRect();
      ring.style.transition = '';
    } else {
      setRing(ring, ratio);
      if (kcal > ringShown.kcal) {
        wrap.classList.remove('pulse');
        void wrap.offsetWidth;
        wrap.classList.add('pulse');
      }
    }
    ringShown = { date: state.selectedDate, kcal };
  }

  function paintDate() {
    const label = document.getElementById('date-pill-label');
    if (label && state.selectedDate) label.textContent = formatLong(state.selectedDate);
    const input = document.getElementById('date-input');
    if (input && state.selectedDate && document.activeElement !== input) input.value = state.selectedDate;
    const jump = document.getElementById('jump-today');
    if (jump) jump.hidden = !state.selectedDate || state.selectedDate === todayISO();
  }

  function setSelectedDate(iso) {
    if (!isISO(iso) || iso === state.selectedDate) return;
    state.selectedDate = iso;
    persistUi();
    paintDate();
    const name = activeScreen();
    const draw = () => renderScreen(name);
    if (!previewMode) void ensureDay(iso).then(draw);
    else draw();
  }

  function waterOn(date) {
    return round(state.water.filter((row) => row.date === date).reduce((sum, row) => sum + num(row.ml), 0));
  }

  function renderWeek() {
    const start = weekStart(state.selectedDate);
    const root = document.getElementById('week-days');
    root.innerHTML = WEEKDAYS.map((label, index) => {
      const iso = addDays(start, index);
      const selected = iso === state.selectedDate;
      const today = iso === todayISO();
      const logged = dayTotals(iso).kcal > 0;
      const dayNum = parseISO(iso).getDate();
      return `<button type="button" class="day-btn${selected ? ' selected' : ''}${today ? ' today' : ''}${logged ? ' has-log' : ''}" data-date="${iso}" role="option" aria-selected="${selected}">
        <span>${label}</span>
        <span class="day-num">${dayNum}</span>
        <span class="day-dot"></span>
      </button>`;
    }).join('');
  }

  function renderNutrients() {
    const goal = goalsFor(state.selectedDate);
    const items = [
      ['protein', 'Bílkoviny', goal ? goal.protein_g : null],
      ['carbs', 'Sacharidy', goal ? goal.carbs_g : null],
      ['fat', 'Tuky', goal ? goal.fat_g : null],
      ['fiber', 'Vláknina', goal && goal.fiber_g != null ? goal.fiber_g : FIBER_DEFAULT],
      ['salt', 'Sůl', SALT_GOAL],
      ['sugars', 'Cukry', SUGAR_GOAL],
    ];
    document.getElementById('nutrient-body').innerHTML = items.map(([key, label, target]) => {
      const eaten = nutrientEaten(state.selectedDate, key);
      const has = target != null && Number(target) > 0;
      const ratio = has ? eaten / target : 0;
      const pct = has ? Math.round(ratio * 100) : 0;
      const shown = key === 'salt' ? round(eaten, 2) : round(eaten, 1);
      return `<div class="nutrient">
        <div class="n-label">${label}</div>
        <div class="n-val">${shown} g</div>
        <div class="mini-wrap">
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle class="ring-bg" cx="22" cy="22" r="16"></circle>
            <circle class="ring-fg mini" cx="22" cy="22" r="16"></circle>
          </svg>
          <div class="mini-pct">${has ? pct + ' %' : '–'}</div>
        </div>
        <div class="n-goal">${has ? round(target, key === 'salt' ? 1 : 0) + ' g' : 'bez cíle'}</div>
      </div>`;
    }).join('');
    document.querySelectorAll('#nutrient-body .mini').forEach((circle, index) => {
      const target = items[index][2];
      const eaten = nutrientEaten(state.selectedDate, items[index][0]);
      setRing(circle, target ? eaten / target : 0);
    });
    document.getElementById('nutrient-card').classList.toggle('collapsed', !nutrientsOpen);
    document.getElementById('nutrient-toggle').setAttribute('aria-expanded', nutrientsOpen ? 'true' : 'false');
  }

  function renderMeals() {
    const box = document.getElementById('meals');
    box.innerHTML = (KCAL.meals || []).map((meal) => {
      const items = entriesForMeal(state.selectedDate, meal.id);
      const kcal = round(items.reduce((sum, entry) => sum + (num(entry.kcal) || 0), 0));
      if (mealOpen[meal.id] == null) mealOpen[meal.id] = false;
      const open = mealOpen[meal.id];
      const rows = items.map((entry) => {
        const protein = entry.protein == null ? '—' : round(entry.protein, 1);
        const carbs = entry.carbs == null ? '—' : round(entry.carbs, 1);
        const fat = entry.fat == null ? '—' : round(entry.fat, 1);
        return `<div class="entry-swipe${openSwipeId === entry.id ? ' is-open' : ''}" data-swipe="${esc(entry.id)}">
          <div class="entry-under">
            <button type="button" class="entry-delete" data-swipe-delete tabindex="-1" aria-hidden="true" aria-label="Smazat ${esc(entry.name || 'jídlo')}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"></path></svg>
              <span>Smazat</span>
            </button>
          </div>
          <button type="button" class="entry" data-entry="${esc(entry.id)}">
            <span class="entry-main"><span class="food-name">${esc(entry.name || 'Jídlo')}</span><span class="meta">${entry.grams} g · B ${protein} · S ${carbs} · T ${fat}</span></span>
            <span class="kcal">${entry.kcal == null ? '—' : round(entry.kcal)} kcal</span>
          </button>
        </div>`;
      }).join('');
      const menu = openMenu === meal.id
        ? `<div class="meal-pop"><button type="button" class="pack-btn" data-clear-meal="${meal.id}">Smazat položky</button></div>`
        : '';
      return `<section class="meal${open ? ' open' : ''}" data-meal="${meal.id}">
        <div class="meal-head">
          <button type="button" class="collapse-head" data-toggle-meal="${meal.id}">
            <span class="meal-emoji">${meal.emoji}</span>
            <span class="meal-name">${esc(meal.label)}</span>
            <span class="meal-kcal">${kcal ? kcal + ' kcal' : ''}</span>
          </button>
          <button type="button" class="meal-menu" data-menu="${meal.id}" aria-label="Menu ${esc(meal.label)}">⋯</button>
          <button type="button" class="meal-add" data-add-meal="${meal.id}" aria-label="Přidat do ${esc(meal.label)}">+</button>
        </div>
        <div class="meal-body">${menu}${rows || '<div class="empty-meal">Zatím prázdné</div>'}</div>
      </section>`;
    }).join('');
    if (openSwipeId) {
      const kept = box.querySelector(`.entry-swipe[data-swipe="${cssAttr(openSwipeId)}"]`);
      if (kept) setDeleteExposed(kept, true);
      else openSwipeId = null;
    }
  }

  function renderWater() {
    const ml = waterOn(state.selectedDate);
    document.getElementById('water-ml').textContent = String(ml);
    document.getElementById('water-goal').textContent = String(WATER_GOAL);
    document.getElementById('water-fill').style.width = Math.min(100, (ml / WATER_GOAL) * 100) + '%';
  }

  function paintOverview() {
    const totals = dayTotals(state.selectedDate);
    const goal = goalsFor(state.selectedDate);
    const burned = activityKcal(state.selectedDate);
    const streak = streakCount();
    paintDate();
    renderWeek();
    document.getElementById('eaten-kcal').textContent = String(totals.kcal);
    document.getElementById('kcal-center-num').textContent = String(totals.kcal);
    document.getElementById('activity-kcal').textContent = String(burned);
    const goalEl = document.getElementById('kcal-center-goal');
    const pctEl = document.getElementById('kcal-pct');
    if (goal) {
      goalEl.textContent = '/ ' + round(goal.kcal) + ' kcal';
      pctEl.hidden = false;
      pctEl.textContent = Math.round((totals.kcal / goal.kcal) * 100) + ' %';
    } else {
      goalEl.textContent = 'bez cíle';
      pctEl.hidden = true;
    }
    paintKcalRing(totals.kcal, goal && goal.kcal);
    const streakEl = document.getElementById('streak-pill');
    streakEl.hidden = streak <= 0;
    streakEl.textContent = `🔥 ${streak} ${dayWord(streak)}`;
    const balance = document.getElementById('balance-line');
    if (burned > 0) {
      balance.hidden = false;
      balance.textContent = `Bilance ${Math.max(0, round(totals.kcal - burned))} kcal`;
    } else {
      balance.hidden = true;
    }
    renderNutrients();
  }

  function renderPrehled() {
    paintOverview();
    renderMeals();
    renderWater();
    if (window.Fitko) window.Fitko.paintToday();
  }

  function renderProgres() {
    const start = weekStart(state.selectedDate);
    const days = WEEKDAYS.map((label, index) => {
      const iso = addDays(start, index);
      const kcal = dayTotals(iso).kcal;
      const goal = goalsFor(iso);
      return { label, iso, kcal, goal: goal ? goal.kcal : 0 };
    });
    const max = Math.max(1, ...days.map((day) => Math.max(day.kcal, day.goal || 0)));
    const bars = days.map((day) => {
      const h = Math.max(4, Math.round((day.kcal / max) * 110));
      return `<div class="bar-col"><div class="bar" style="height:${h}px"><i style="height:100%"></i></div><span>${day.label}</span></div>`;
    }).join('');
    const avg = round(days.reduce((sum, day) => sum + day.kcal, 0) / 7);
    const weights = state.weights.slice().sort((a, b) => String(a.logged_on).localeCompare(String(b.logged_on))).slice(-8);
    const weightRows = weights.map((row) => `<div class="stat-row"><span>${esc(formatDate(row.logged_on))}</span><b>${round(num(row.kg), 1)} kg</b></div>`).join('');
    const waterWeek = days.reduce((sum, day) => sum + waterOn(day.iso), 0);
    document.getElementById('progres-root').innerHTML = `
      <div class="card">
        <div class="water-title">Energie v týdnu</div>
        <p class="note">Průměr ${avg} kcal / den</p>
        <div class="bars">${bars}</div>
      </div>
      <div class="card">
        <div class="water-title">Voda v týdnu</div>
        <p class="note">${round(waterWeek)} ml</p>
      </div>
      <form class="card" id="weight-form">
        <div class="water-title">Váha</div>
        ${weightRows || '<p class="note">Zatím bez váhy.</p>'}
        <label class="field">Dnešní váha (kg)
          <input id="weight-input" inputmode="decimal" autocomplete="off" />
        </label>
        <button class="btn-primary" type="submit">Uložit váhu</button>
      </form>`;
    document.getElementById('weight-form').addEventListener('submit', (event) => { void saveWeight(event); });
  }

  async function renderJidla() {
    const token = ++jidlaToken;
    const query = document.getElementById('jidla-search').value || '';
    const root = document.getElementById('jidla-root');
    let foods;
    if (query.trim()) foods = await searchFoods(query, 'all', 0);
    else foods = (frequentFoods.length ? frequentFoods : bundledFoods().slice(0, 16));
    if (token !== jidlaToken) return;
    const head = query.trim() ? '' : '<p class="note">Nejčastější</p>';
    root.innerHTML = head + (foods.map(foodRowHtml).join('') || '<p class="note">Nic jsem nenašel.</p>');
  }

  function renderVice() {
    const email = sessionUser && sessionUser.email ? sessionUser.email : '';
    document.getElementById('account-email').textContent = email ? email : '';
  }

  function renderNastaveni() {
    const today = todayISO();
    const goal = goalsFor(today);
    const status = document.getElementById('goals-status');
    if (!goal) status.textContent = 'Zatím žádný cíl. Vyplň ho a ulož — platí od dneška.';
    else if (goal.effective_from === today) status.textContent = 'Dnešní cíl. Uložení ho přepíše.';
    else status.textContent = `Teď platí cíl od ${formatDate(goal.effective_from)}. Uložení založí nový od dneška.`;
    const form = document.getElementById('goals-form');
    if (form.contains(document.activeElement)) return;
    document.getElementById('goal-kcal').value = goal ? String(round(goal.kcal)) : '';
    document.getElementById('goal-p').value = goal ? String(goal.protein_g) : '';
    document.getElementById('goal-c').value = goal ? String(goal.carbs_g) : '';
    document.getElementById('goal-f').value = goal ? String(goal.fat_g) : '';
    document.getElementById('goal-fiber').value = goal && goal.fiber_g != null ? String(goal.fiber_g) : '';
  }

  function sortedPantry() {
    const list = state.pantry.filter((item) => pantryLoc === 'vse' || item.loc === pantryLoc);
    return list.slice().sort((a, b) => {
      if (a.expiry && b.expiry && a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1;
      if (a.expiry && !b.expiry) return -1;
      if (!a.expiry && b.expiry) return 1;
      return String(a.name).localeCompare(String(b.name), 'cs');
    });
  }

  function renderZasoby() {
    document.querySelectorAll('.loc-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.loc === pantryLoc);
    });
    const today = todayISO();
    const soonLimit = addDays(today, 3);
    const list = sortedPantry();
    const root = document.getElementById('pantry-list');
    if (!list.length) {
      root.innerHTML = '<p class="note">Tady nic není. Přidej potravinu hledáním nebo skenem.</p>';
      return;
    }
    root.innerHTML = list.map((item) => {
      const expired = item.expiry && item.expiry < today;
      const soon = item.expiry && !expired && item.expiry <= soonLimit;
      const qty = `${round(item.qty, 3)} ${item.unit}`;
      const when = item.expiry ? ` · do ${item.expiry.split('-').reverse().join('.')}` : '';
      const loc = KCAL.locLabels[item.loc] || item.loc;
      const badge = expired ? '<span class="badge expired">Prošlé</span>' : soon ? '<span class="badge soon">Do 3 dnů</span>' : '';
      return `<button type="button" class="pantry-item${expired ? ' expired' : ''}${soon ? ' soon' : ''}" data-pantry="${item.id}">
        <span><span class="food-name">${esc(item.name)}</span><span class="sub">${esc(loc)} · ${qty}${item.opened ? ' · otevřeno' : ''}${when}</span></span>
        ${badge}
      </button>`;
    }).join('');
  }

  function renderMikro() {
    const totals = dayTotals(state.selectedDate);
    const today = state.selectedDate === todayISO();
    document.getElementById('mikro-note').textContent = today
      ? 'Vitaminy a minerály vs. denní orientační cíl (EFSA, dospělý muž). Není to lékařská rada.'
      : `Vitaminy a minerály za ${formatDate(state.selectedDate)}. Není to lékařská rada.`;
    document.getElementById('mikro-list').innerHTML = (KCAL.themes || []).map((theme) => {
      const rows = (KCAL.targets || []).filter((target) => target.theme === theme.id).map((target) => {
        const val = totals.micros[target.key] || 0;
        const pct = Math.min(100, (val / target.target) * 100);
        const valTxt = val < 10 ? round(val, 2) : round(val, 1);
        return `<div class="nutrient-line"><strong>${esc(target.label)}</strong> ${Math.round((val / target.target) * 100)} %
          <div class="hint">${valTxt} / ${target.target} ${target.unit}</div>
          <div class="mini-bar"><i style="width:${pct}%"></i></div></div>`;
      }).join('');
      return `<section class="theme-block"><h3>${esc(theme.label)}</h3><div class="card">${rows}</div></section>`;
    }).join('');
  }

  function renderScreen(name) {
    paintDate();
    if (name === 'prehled' || name === 'kalorie') renderPrehled();
    else if (name === 'progres') renderProgres();
    else if (name === 'jidla') void renderJidla();
    else if (name === 'vice') renderVice();
    else if (name === 'nastaveni') renderNastaveni();
    else if (name === 'zasoby') renderZasoby();
    else if (name === 'mikro') renderMikro();
  }

  function navigate(name) {
    if (name === 'dnes' || name === 'pridat') name = 'prehled';
    const fitko = String(name).startsWith('fitko');
    const os2027 = name === 'prehled' || String(name).startsWith('os2027');
    if (!fitko && !os2027 && !APP_ROUTES.includes(name)) name = 'prehled';
    openMenu = null;
    openSwipeId = null;
    const hash = '#' + name;
    if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
    const phoneEl = document.querySelector('.phone');
    if (phoneEl) phoneEl.classList.toggle('os2027-wide', os2027);
    document.querySelectorAll('.screen').forEach((screen) => {
      screen.classList.toggle('active', screen.id === 'screen-' + (fitko ? 'fitko' : os2027 ? 'os2027' : name === 'kalorie' ? 'prehled' : name));
    });
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === navKey(name));
    });
    const top = document.getElementById('topbar');
    if (top && !document.getElementById('bottom-nav').hidden) top.hidden = fitko || os2027;
    if (fitko) {
      if (window.Fitko) window.Fitko.open(name);
      return;
    }
    if (os2027) {
      if (window.OS2027) window.OS2027.open(name);
      return;
    }
    if (top) top.hidden = document.getElementById('bottom-nav').hidden;
    renderScreen(name);
  }

  function foodRowHtml(food) {
    const src = safeImage(food.image_url);
    const brand = food.brand ? `<span class="food-brand">${esc(food.brand)}</span>` : '';
    const kcal = Number.isFinite(num(food.kcal)) ? `${round(num(food.kcal))} kcal` : 'kcal ?';
    const img = src ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${esc(src)}" />` : '';
    return `<div class="food-line" data-pick="${esc(food.id)}" role="button" tabindex="0">
      <span class="thumb"><span>${foodEmoji(food)}</span>${img}</span>
      <span><span class="food-name">${esc(food.name)}</span>${brand}</span>
      <span class="food-kcal">${kcal}</span>
      <span class="food-plus" aria-hidden="true">+</span>
    </div>`;
  }

  function paintChips() {
    document.getElementById('category-chips').innerHTML = CATEGORIES.map((cat) =>
      `<button type="button" class="chip${cat.id === foodCategory ? ' active' : ''}" data-cat="${cat.id}">${cat.label}</button>`
    ).join('');
  }

  async function renderFoodSheet(append) {
    const token = ++searchToken;
    const page = searchPage;
    const query = document.getElementById('food-search').value || '';
    const status = document.getElementById('food-status');
    const segs = document.getElementById('food-segs');
    const more = document.getElementById('food-more');
    const searching = query.trim().length > 0 || foodCategory !== 'all';
    segs.hidden = query.trim().length > 0;
    let foods = [];
    if (searching) {
      status.textContent = 'Hledám…';
      foods = await searchFoods(query, foodCategory, page);
      if (token !== searchToken) return;
      status.textContent = foods.length ? '' : 'Nic jsem nenašel. Můžeš ji založit.';
      more.hidden = foods.length < PAGE;
    } else {
      more.hidden = true;
      foods = foodSegment === 'recent' ? recentFoods : frequentFoods;
      if (!foods.length) {
        foods = bundledFoods().slice(0, 16);
        status.textContent = 'Zatím bez historie — ukázka z katalogu.';
      } else status.textContent = '';
    }
    const html = foods.map(foodRowHtml).join('');
    const root = document.getElementById('food-results');
    if (append) root.insertAdjacentHTML('beforeend', html);
    else root.innerHTML = html;
  }

  function openAddSheet(meal) {
    if (meal) addMeal = meal;
    addIntent = 'log';
    searchPage = 0;
    foodCategory = 'all';
    document.getElementById('add-back').hidden = false;
    document.getElementById('food-search').value = '';
    paintChips();
    document.getElementById('seg-frequent').classList.toggle('active', foodSegment === 'frequent');
    document.getElementById('seg-recent').classList.toggle('active', foodSegment === 'recent');
    void renderFoodSheet(false);
    document.getElementById('food-search').focus();
  }

  function closeAddSheet() {
    document.getElementById('add-back').hidden = true;
  }

  function pickFood(food) {
    if (!food) return;
    if (food.kcal == null || !Number.isFinite(num(food.kcal))) {
      toast('U téhle potraviny chybí kcal na 100 g.');
      openFoodForm({ create: false, food, barcode: food.barcode, name: food.name, brand: food.brand });
      return;
    }
    closeAddSheet();
    if (addIntent === 'pantry') openPantryForm({ create: true, food });
    else openAmount({
      mode: 'add',
      food,
      foodId: food.id,
      grams: food.default_serving_g || 100,
      meal: addMeal,
      date: state.selectedDate,
    });
  }

  function chipOn(id, meal) {
    if (meal === 'svacina') return id === 'odpoledni';
    return id === meal;
  }

  function paintMealChips() {
    document.getElementById('meal-chips').innerHTML = (KCAL.meals || []).map((meal) =>
      `<button type="button" data-meal="${meal.id}" class="${chipOn(meal.id, amountCtx.meal) ? 'active' : ''}">${meal.emoji} ${esc(meal.label)}</button>`
    ).join('');
  }

  function formatAmount(value, digits) {
    const n = round(num(value), digits);
    if (!Number.isFinite(n)) return '';
    return String(n).replace('.', ',');
  }

  function amountKeys(food, foodId) {
    const keys = [];
    if (foodId != null && foodId !== '') keys.push('fid:' + foodId);
    if (food) {
      if (food.dbId != null) keys.push('db:' + food.dbId);
      if (food.id) keys.push('id:' + food.id);
      if (food.legacyId) keys.push('leg:' + food.legacyId);
      if (food.barcode) keys.push('bc:' + food.barcode);
    }
    return [...new Set(keys)];
  }

  function readAmountPrefs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(AMOUNT_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function readAmountPref(food, foodId) {
    const all = readAmountPrefs();
    for (const key of amountKeys(food, foodId)) {
      const row = all[key];
      if (row && row.unit) return row;
    }
    return null;
  }

  function writeAmountPref(food, foodId, unitId, count) {
    const keys = amountKeys(food, foodId);
    if (!keys.length || !unitId || !(count > 0)) return;
    const all = readAmountPrefs();
    const value = { unit: unitId, count: round(count, 2) };
    keys.forEach((key) => { all[key] = value; });
    try { localStorage.setItem(AMOUNT_KEY, JSON.stringify(all)); } catch (_) {}
  }

  function unitOptions(food) {
    const options = [];
    const piece = positiveOrNull(food && food.piece_g);
    const pack = positiveOrNull(food && food.package_g);
    const serving = positiveOrNull(food && food.default_serving_g);
    if (piece) options.push({ id: 'piece', grams: piece, label: `1 kus (${formatAmount(piece, 2)} g)` });
    if (pack) options.push({ id: 'package', grams: pack, label: `Celé balení (${formatAmount(pack, 2)} g)` });
    if (serving) {
      const same = options.some((option) => Math.abs(option.grams - serving) < 0.05)
        || Math.abs(serving - 100) < 0.05
        || Math.abs(serving - 1) < 0.05;
      if (!same) options.push({ id: 'serving', grams: serving, label: `Porce (${formatAmount(serving, 2)} g)` });
    }
    options.push({ id: 'g100', grams: 100, label: '100 g' });
    options.push({ id: 'g1', grams: 1, label: '1 g' });
    return options;
  }

  function defaultUnitId(food, options) {
    if (options.some((option) => option.id === 'piece')) return 'piece';
    const serving = positiveOrNull(food && food.default_serving_g);
    if (serving) {
      const match = options.find((option) => option.id !== 'g1' && Math.abs(option.grams - serving) < 0.05);
      if (match) return match.id;
    }
    return options.some((option) => option.id === 'g100') ? 'g100' : options[0].id;
  }

  function cleanMultiple(grams, unitG) {
    if (!(unitG > 0) || !(grams > 0)) return null;
    const raw = grams / unitG;
    const candidates = [Math.round(raw), Math.round(raw * 2) / 2];
    let best = null;
    for (const count of candidates) {
      if (!(count >= 0.5) || count > 9999) continue;
      const diff = Math.abs(count * unitG - grams);
      if (!(diff <= 0.05 || diff / grams <= 0.001)) continue;
      if (best == null || Math.abs(count - raw) < Math.abs(best - raw)) best = count;
    }
    return best == null ? null : round(best, 2);
  }

  function reconstructPortion(grams, options) {
    const ranked = ['piece', 'package', 'serving', 'g100'];
    let best = null;
    ranked.forEach((id, rank) => {
      const unit = options.find((option) => option.id === id);
      if (!unit) return;
      const count = cleanMultiple(grams, unit.grams);
      if (count == null || count > 40) return;
      const score = Math.abs(Math.log(count)) * 10 + (Number.isInteger(count) ? 0 : 5) + rank;
      if (!best || score < best.score) best = { unitId: id, count, score };
    });
    if (best) return { unitId: best.unitId, count: best.count };
    return { unitId: 'g1', count: grams };
  }

  function initialPortion(food, foodId, mode, grams) {
    const options = unitOptions(food);
    if (mode === 'edit' && Number.isFinite(num(grams)) && num(grams) > 0) {
      return { options, ...reconstructPortion(num(grams), options) };
    }
    const pref = readAmountPref(food, foodId);
    const count = pref ? num(pref.count) : NaN;
    if (pref && options.some((option) => option.id === pref.unit) && Number.isFinite(count) && count > 0) {
      return { options, unitId: pref.unit, count };
    }
    return { options, unitId: defaultUnitId(food, options), count: 1 };
  }

  function selectedUnit() {
    if (!amountCtx || !amountCtx.units) return null;
    return amountCtx.units.find((unit) => unit.id === amountCtx.unitId) || null;
  }

  function setUnitMenu(open) {
    const menu = document.getElementById('unit-menu');
    const toggle = document.getElementById('unit-toggle');
    if (!menu || !toggle) return;
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function paintUnitControl() {
    const unit = selectedUnit();
    document.getElementById('unit-current').textContent = unit ? unit.label : '1 g';
    const menu = document.getElementById('unit-menu');
    menu.innerHTML = (amountCtx && amountCtx.units || []).map((option) =>
      `<button type="button" class="unit-option${option.id === amountCtx.unitId ? ' active' : ''}" data-unit="${esc(option.id)}" role="option" aria-selected="${option.id === amountCtx.unitId ? 'true' : 'false'}">${esc(option.label)}</button>`
    ).join('');
  }

  function openAmount(ctx) {
    const food = ctx.food || (ctx.foodId ? foodById(ctx.foodId) : null);
    const per100 = ctx.per100 || (food ? {
      kcal: food.kcal,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      fiber: food.fiber,
      micros: food.micros || {},
    } : null);
    const name = (food && food.name) || ctx.name;
    if (!name || !per100 || !Number.isFinite(num(per100.kcal))) {
      toast('Tu potravinu už v katalogu nemám.');
      return;
    }
    const foodId = ctx.foodId || (food && (food.dbId != null ? food.dbId : food.id));
    const portion = initialPortion(food, foodId, ctx.mode, ctx.grams);
    amountCtx = { ...ctx, food, foodId, per100, name, units: portion.options, unitId: portion.unitId };
    document.getElementById('amount-title').textContent = name;
    document.getElementById('amount-sub').textContent = `${round(per100.kcal)} kcal / 100 g · ${formatLong(ctx.date)}`;
    document.getElementById('count-input').value = formatAmount(portion.count, 2);
    document.getElementById('amount-save').textContent = ctx.mode === 'edit' ? 'Uložit' : 'Zapsat';
    document.getElementById('amount-delete').hidden = ctx.mode !== 'edit';
    paintMealChips();
    setUnitMenu(false);
    paintUnitControl();
    document.getElementById('amount-back').hidden = false;
    paintPreview();
    const input = document.getElementById('count-input');
    input.focus();
    input.select();
  }

  async function openEntryAmount(row) {
    let food = row.foodId ? foodById(row.foodId) : null;
    if (!food && row.foodId && !previewMode && supabase) {
      try {
        let res = await supabase.from('foods').select(foodSelect()).eq('id', row.foodId).limit(1);
        if (res.error && extraCols) {
          extraCols = false;
          res = await supabase.from('foods').select(FOOD_BASE).eq('id', row.foodId).limit(1);
        }
        if (res.data && res.data[0]) food = cacheFood(mapDbFood(res.data[0]));
      } catch (err) {
        console.warn(err);
      }
    }
    openAmount({
      mode: 'edit',
      entryId: row.id,
      food,
      foodId: row.foodId,
      grams: row.grams,
      meal: row.meal,
      date: row.date,
      name: row.name,
      per100: row.per100,
    });
  }

  function closeAmount() {
    amountCtx = null;
    setUnitMenu(false);
    document.getElementById('amount-back').hidden = true;
  }

  function currentCount() {
    const count = num(document.getElementById('count-input').value);
    if (!Number.isFinite(count) || count <= 0) return null;
    return count;
  }

  function currentGrams() {
    const unit = selectedUnit();
    const count = currentCount();
    if (!unit || count == null) return null;
    const grams = round(unit.grams * count, 1);
    if (!Number.isFinite(grams) || grams <= 0) return null;
    return grams;
  }

  function rememberAmountChoice(extraFood, extraId) {
    if (!amountCtx || !amountCtx.unitId) return;
    const count = currentCount();
    if (count == null) return;
    writeAmountPref(amountCtx.food, amountCtx.foodId, amountCtx.unitId, count);
    if (extraFood || (extraId != null && extraId !== '')) {
      writeAmountPref(extraFood, extraId != null && extraId !== '' ? extraId : extraFood && extraFood.dbId, amountCtx.unitId, count);
    }
  }

  function stepCount(delta) {
    const current = num(document.getElementById('count-input').value);
    const base = Number.isFinite(current) ? current : 0;
    let next = round(base + delta, 2);
    if (next < 0.1) next = 0.1;
    if (next > 9999) next = 9999;
    document.getElementById('count-input').value = formatAmount(next, 2);
    paintPreview();
  }

  function paintPreview() {
    const root = document.getElementById('amount-preview');
    const save = document.getElementById('amount-save');
    if (!amountCtx) return;
    const grams = currentGrams();
    const unit = selectedUnit();
    const count = currentCount();
    if (grams == null || !unit) {
      root.innerHTML = '<p class="note">Napiš počet větší než 0.</p>';
      save.disabled = true;
      return;
    }
    if (grams > 20000) {
      root.innerHTML = `<p class="note">Vyšlo by ${formatAmount(grams, 1)} g. Nejvýš 20 000.</p>`;
      save.disabled = true;
      return;
    }
    save.disabled = saving;
    const macros = totalsFromPer100(amountCtx.per100, grams);
    root.innerHTML = `<div class="preview-grams"><strong>${formatAmount(grams, 1)}</strong> g</div>
      <div class="note">${esc(formatAmount(count, 2))} × ${esc(unit.label)}</div>
      <div class="preview-kcal"><strong>${round(macros.kcal)}</strong> kcal</div>
      <div class="preview-macros"><span>B ${macros.protein == null ? '—' : round(macros.protein, 1)} g</span><span>S ${macros.carbs == null ? '—' : round(macros.carbs, 1)} g</span><span>T ${macros.fat == null ? '—' : round(macros.fat, 1)} g</span></div>
      <div class="note">${esc(mealLabel(amountCtx.meal === 'svacina' ? 'odpoledni' : amountCtx.meal))}</div>`;
  }

  function entryFromFood(food, grams, meal, date, id) {
    const snap = snapshotFromFood(food, grams);
    return {
      id: id || ('p' + Date.now()),
      dbId: null,
      date,
      meal,
      foodId: String(food.dbId || food.id),
      grams,
      name: food.name,
      kcal: snap.kcal,
      protein: snap.protein,
      carbs: snap.carbs,
      fat: snap.fat,
      fiber: snap.fiber,
      micros: snap.micros,
      per100: {
        kcal: snap.kcal_per_100g,
        protein: snap.protein_per_100g,
        carbs: snap.carbs_per_100g,
        fat: snap.fat_per_100g,
        fiber: snap.fiber_per_100g,
        micros: snap.micros_per_100g,
      },
    };
  }

  async function commitAmount() {
    if (!amountCtx || saving) return;
    const grams = currentGrams();
    if (grams == null || grams > 20000) {
      toast(grams == null ? 'Zadej počet větší než 0.' : 'Gramů je moc. Nejvýš 20000.');
      return;
    }
    saving = true;
    document.getElementById('amount-save').disabled = true;
    try {
      if (amountCtx.mode === 'edit') {
        const entry = state.diary.find((item) => item.id === amountCtx.entryId);
        if (!entry) {
          closeAmount();
          return;
        }
        const scaledTotals = totalsFromPer100(entry.per100, grams);
        const meal = amountCtx.meal;
        if (previewMode) {
          Object.assign(entry, { grams, meal, ...scaledTotals });
        } else {
          const { data, error } = await supabase.from('diary_entries').update({
            grams,
            meal,
            kcal: scaledTotals.kcal,
            protein: scaledTotals.protein,
            carbs: scaledTotals.carbs,
            fat: scaledTotals.fat,
            fiber: scaledTotals.fiber,
            micros: scaledTotals.micros,
          }).eq('id', entry.dbId).select('*').single();
          if (error) throw error;
          const mapped = mapEntry(data);
          const index = state.diary.findIndex((item) => item.id === entry.id);
          if (index >= 0) state.diary[index] = mapped;
          await refreshPantry();
        }
        rememberAmountChoice();
        closeAmount();
        toast('Uloženo.');
        renderScreen(activeScreen() === 'prehled' ? 'prehled' : 'prehled');
        navigate('prehled');
        return;
      }
      const food = amountCtx.food || foodById(amountCtx.foodId);
      if (!food || !Number.isFinite(num(food.kcal))) {
        toast('Tahle potravina nemá kcal.');
        return;
      }
      let savedFood = food;
      if (previewMode) {
        state.diary.push(entryFromFood(food, grams, amountCtx.meal, amountCtx.date));
      } else {
        const foodId = await ensureFoodRow(food);
        savedFood = foodById(foodId) || food;
        const snap = snapshotFromFood(savedFood, grams);
        const { data, error } = await supabase.from('diary_entries').insert({
          user_id: sessionUser.id,
          eaten_on: amountCtx.date,
          meal: amountCtx.meal,
          food_id: foodId,
          grams,
          ...snap,
        }).select('*').single();
        if (error) throw error;
        state.diary.push(mapEntry(data));
        await refreshPantry();
        try { await loadRecents(); } catch (_) {}
      }
      const mealName = mealLabel(amountCtx.meal);
      rememberAmountChoice(savedFood, savedFood && (savedFood.dbId != null ? savedFood.dbId : savedFood.id));
      closeAmount();
      toast(`Přidáno do ${mealName}.`);
      navigate('prehled');
    } catch (err) {
      console.warn(err);
      if (isMealConstraint(err)) mealConstraintToast();
      else toast('Zápis se nepodařilo uložit.', 3400);
      document.getElementById('amount-save').disabled = false;
    } finally {
      saving = false;
    }
  }

  async function deleteDiaryEntryNow(entry) {
    if (previewMode || !entry || entry.dbId == null) return;
    const { error } = await supabase.from('diary_entries').delete().eq('id', entry.dbId);
    if (error) throw error;
    await refreshPantry();
  }

  async function deleteEntry(id) {
    const entry = state.diary.find((item) => item.id === id);
    if (!entry || saving) return;
    if (!window.confirm(`Smazat „${entry.name}“ (${entry.grams} g)?`)) return;
    saving = true;
    try {
      if (diaryUndo && !diaryUndo.done) await commitDiaryUndo(diaryUndo);
      await deleteDiaryEntryNow(entry);
      state.diary = state.diary.filter((item) => item.id !== id);
      closeAmount();
      toast('Smazáno.');
      renderPrehled();
    } catch (err) {
      console.warn(err);
      toast('Smazání se nepovedlo.', 3200);
    } finally {
      saving = false;
    }
  }

  async function clearMeal(mealId) {
    const items = entriesForMeal(state.selectedDate, mealId);
    if (!items.length) return;
    if (!window.confirm(`Smazat ${mealLabel(mealId).toLowerCase()} (${items.length})?`)) return;
    if (diaryUndo && !diaryUndo.done) await commitDiaryUndo(diaryUndo);
    for (const entry of items) {
      if (!previewMode && entry.dbId) {
        const { error } = await supabase.from('diary_entries').delete().eq('id', entry.dbId);
        if (error) {
          toast('Něco se nepodařilo smazat.');
          break;
        }
      }
      state.diary = state.diary.filter((item) => item.id !== entry.id);
    }
    if (!previewMode) {
      try { await refreshPantry(); } catch (_) {}
    }
    openMenu = null;
    renderPrehled();
  }

  function openFoodForm(seed) {
    const food = seed && seed.food;
    const create = !food || seed.create || !food.dbId;
    foodCtx = {
      create,
      id: food && food.id,
      dbId: food && food.dbId,
      owned: !!(food && food.owned),
      then: seed && seed.then,
    };
    document.getElementById('food-title').textContent = create ? 'Nová potravina' : 'Upravit potravinu';
    document.getElementById('food-name').value = (seed && seed.name) || (food && food.name) || '';
    document.getElementById('food-brand').value = (seed && seed.brand) || (food && food.brand) || '';
    document.getElementById('food-barcode').value = (seed && seed.barcode) || (food && food.barcode) || '';
    document.getElementById('food-kcal').value = food && food.kcal != null ? String(food.kcal) : '';
    document.getElementById('food-p').value = food && food.protein != null ? String(food.protein) : '';
    document.getElementById('food-c').value = food && food.carbs != null ? String(food.carbs) : '';
    document.getElementById('food-f').value = food && food.fat != null ? String(food.fat) : '';
    document.getElementById('food-pack').value = food && food.package_g ? String(food.package_g) : '';
    document.getElementById('food-hint').textContent = 'Hodnoty na 100 g. Uloží se jen k tvému účtu.';
    document.getElementById('food-delete').hidden = !(food && food.owned && food.dbId);
    document.getElementById('food-back').hidden = false;
    document.getElementById('food-name').focus();
  }

  function closeFoodForm() {
    foodCtx = null;
    document.getElementById('food-back').hidden = true;
  }

  function readFoodForm() {
    const name = document.getElementById('food-name').value.trim();
    const brand = document.getElementById('food-brand').value.trim();
    const barcode = normalizeBarcode(document.getElementById('food-barcode').value);
    const kcal = num(document.getElementById('food-kcal').value);
    const readMacro = (id) => {
      const raw = document.getElementById(id).value.trim();
      return raw === '' ? 0 : num(raw);
    };
    const protein = readMacro('food-p');
    const carbs = readMacro('food-c');
    const fat = readMacro('food-f');
    const packRaw = document.getElementById('food-pack').value.trim();
    const pack = packRaw === '' ? null : num(packRaw);
    if (!name) return { error: 'Napiš název.' };
    if (!Number.isFinite(kcal) || kcal < 0 || kcal > 2000) return { error: 'kcal na 100 g dej mezi 0 a 2000.' };
    if (![protein, carbs, fat].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) return { error: 'Makra na 100 g dej mezi 0 a 100 g.' };
    if (document.getElementById('food-barcode').value.trim() && !barcode) return { error: 'EAN má být 6 až 14 číslic.' };
    if (pack != null && (!Number.isFinite(pack) || pack <= 0 || pack > 20000)) return { error: 'Balení zadej v gramech, nebo nech prázdné.' };
    return { name, brand, barcode, kcal, protein, carbs, fat, package_g: pack };
  }

  async function saveFoodForm() {
    if (!foodCtx || saving) return;
    const draft = readFoodForm();
    if (draft.error) {
      toast(draft.error, 3200);
      return;
    }
    saving = true;
    try {
      if (foodCtx.create || !foodCtx.dbId) {
        const legacy = 'u' + Date.now().toString(36);
        const food = {
          id: legacy,
          legacyId: legacy,
          name: draft.name,
          brand: draft.brand,
          barcode: draft.barcode,
          kcal: draft.kcal,
          protein: draft.protein,
          carbs: draft.carbs,
          fat: draft.fat,
          fiber: 0,
          custom: true,
          owned: true,
          off: false,
          source: 'manual',
          micros: {},
          default_serving_g: 100,
          ...(draft.package_g ? { package_g: draft.package_g } : {}),
        };
        if (!previewMode) {
          const dbId = await ensureFoodRow(food);
          food.dbId = dbId;
          food.id = 'db:' + dbId;
        }
        cacheFood(food);
        frequentFoods.unshift(food);
        closeFoodForm();
        toast(`Uloženo: ${draft.name}`);
        pickFood(food);
        return;
      }
      const patch = {
        name: draft.name,
        brand: draft.brand || null,
        barcode: draft.barcode || null,
        kcal: draft.kcal,
        protein: draft.protein,
        carbs: draft.carbs,
        fat: draft.fat,
        package_g: draft.package_g || null,
      };
      if (previewMode) {
        const food = foodById(foodCtx.id) || foodById(foodCtx.dbId);
        if (food) Object.assign(food, patch, { brand: draft.brand });
      } else {
        const { data, error } = await supabase.from('foods').update(patch).eq('id', foodCtx.dbId).select(foodSelect()).single();
        if (error) throw error;
        cacheFood(mapDbFood(data));
      }
      closeFoodForm();
      toast(`Upraveno: ${draft.name}`);
      renderScreen(activeScreen());
    } catch (err) {
      console.warn(err);
      toast('Potravinu se nepodařilo uložit.', 3200);
    } finally {
      saving = false;
    }
  }

  async function deleteCustomFood() {
    if (!foodCtx || !foodCtx.dbId || saving) return;
    const food = foodById(foodCtx.dbId) || foodById(foodCtx.id);
    if (!food || !window.confirm(`Smazat potravinu „${food.name}“?`)) return;
    saving = true;
    try {
      if (!previewMode) {
        const { error } = await supabase.from('foods').delete().eq('id', food.dbId);
        if (error) throw error;
      }
      closeFoodForm();
      toast('Potravina smazaná.');
    } catch (err) {
      console.warn(err);
      toast('Nejde smazat. Ještě je v deníku, zásobách nebo receptu.', 3600);
    } finally {
      saving = false;
    }
  }

  function openPantryForm(ctx) {
    pantryCtx = ctx;
    const food = ctx.food || null;
    const item = ctx.item || null;
    document.getElementById('pantry-title').textContent = item ? 'Upravit zásobu' : 'Nová zásoba';
    document.getElementById('pantry-sub').textContent = (food && food.name) || (item && item.name) || '';
    document.getElementById('pantry-loc').value = (item && item.loc) || 'lednice';
    document.getElementById('pantry-qty').value = item ? String(item.qty) : '1';
    document.getElementById('pantry-unit').value = (item && item.unit) || 'ks';
    document.getElementById('pantry-expiry').value = (item && item.expiry) || '';
    document.getElementById('pantry-opened').checked = !!(item && item.opened);
    document.getElementById('pantry-delete').hidden = !item;
    document.getElementById('pantry-back').hidden = false;
  }

  function closePantryForm() {
    pantryCtx = null;
    document.getElementById('pantry-back').hidden = true;
  }

  async function savePantry() {
    if (!pantryCtx || saving) return;
    const qty = num(document.getElementById('pantry-qty').value);
    const unit = document.getElementById('pantry-unit').value;
    const loc = document.getElementById('pantry-loc').value;
    const expiry = document.getElementById('pantry-expiry').value;
    const opened = document.getElementById('pantry-opened').checked;
    if (!Number.isFinite(qty) || qty < 0 || qty > 100000) {
      toast('Množství zadej od 0 do 100000.');
      return;
    }
    if (!['g', 'ml', 'ks'].includes(unit) || !['lednice', 'mrazak', 'spiz'].includes(loc)) return;
    if (expiry && !isISO(expiry)) {
      toast('Datum spotřeby nesedí.');
      return;
    }
    saving = true;
    try {
      if (pantryCtx.item) {
        const patch = { loc, quantity: qty, unit, expiry: expiry || null, opened };
        if (previewMode) Object.assign(pantryCtx.item, patch, { qty, expiry: expiry || '' });
        else {
          const { error } = await supabase.from('pantry_items').update(patch).eq('id', pantryCtx.item.id);
          if (error) throw error;
          await refreshPantry();
        }
      } else {
        const food = pantryCtx.food;
        if (!food) throw new Error('missing food');
        if (previewMode) {
          state.pantry.push({
            id: Date.now(),
            foodId: food.id,
            name: food.name,
            brand: food.brand || '',
            loc,
            qty,
            unit,
            expiry: expiry || '',
            opened,
          });
        } else {
          const foodId = await ensureFoodRow(food);
          const { error } = await supabase.from('pantry_items').insert({
            user_id: sessionUser.id,
            food_id: foodId,
            loc,
            quantity: qty,
            unit,
            expiry: expiry || null,
            opened,
          });
          if (error) throw error;
          await refreshPantry();
        }
      }
      closePantryForm();
      toast('Zásoba uložená.');
      navigate('zasoby');
    } catch (err) {
      console.warn(err);
      toast('Zásobu se nepodařilo uložit.', 3200);
    } finally {
      saving = false;
    }
  }

  async function deletePantry() {
    if (!pantryCtx || !pantryCtx.item || saving) return;
    if (!window.confirm('Smazat tuhle zásobu?')) return;
    saving = true;
    try {
      if (!previewMode) {
        const { error } = await supabase.from('pantry_items').delete().eq('id', pantryCtx.item.id);
        if (error) throw error;
        await refreshPantry();
      } else {
        state.pantry = state.pantry.filter((item) => item.id !== pantryCtx.item.id);
      }
      closePantryForm();
      toast('Zásoba smazaná.');
      renderZasoby();
    } catch (err) {
      console.warn(err);
      toast('Smazání se nepovedlo.', 3200);
    } finally {
      saving = false;
    }
  }

  async function addWater(ml) {
    const date = state.selectedDate;
    if (previewMode) {
      state.water.push({ id: 'w' + Date.now(), date, ml });
      renderWater();
      return;
    }
    const { data, error } = await supabase.from('water_logs').insert({
      user_id: sessionUser.id,
      ml,
      logged_at: loggedAtFor(date),
    }).select('id, logged_at, ml').single();
    if (error) {
      toast('Vodu se nepodařilo zapsat.');
      return;
    }
    state.water.push({ id: data.id, date: pragueDate(data.logged_at), ml: num(data.ml) });
    renderWater();
  }

  async function removeWater() {
    const rows = state.water.filter((row) => row.date === state.selectedDate);
    const last = rows[rows.length - 1];
    if (!last) return;
    if (!previewMode) {
      const { error } = await supabase.from('water_logs').delete().eq('id', last.id);
      if (error) {
        toast('Dávku se nepodařilo ubrat.');
        return;
      }
    }
    state.water = state.water.filter((row) => row.id !== last.id);
    renderWater();
  }

  function renderActivity() {
    const list = activities[state.selectedDate] || [];
    document.getElementById('activity-list').innerHTML = PRESETS.map((preset) =>
      `<button type="button" class="preset" data-preset="${esc(preset.name)}" data-kcal="${preset.kcal}"><span>${esc(preset.name)}</span><span>${preset.kcal} kcal</span></button>`
    ).join('') + list.map((item) =>
      `<div class="activity-row"><span>${esc(item.name)} · ${item.kcal} kcal</span><button type="button" data-del-act="${esc(item.id)}">Smazat</button></div>`
    ).join('');
  }

  function openActivity() {
    renderActivity();
    document.getElementById('activity-back').hidden = false;
  }

  function addActivity(name, kcal) {
    const n = num(kcal);
    if (!name || !Number.isFinite(n) || n <= 0 || n > 5000) {
      toast('Napiš název a kcal větší než 0.');
      return;
    }
    const date = state.selectedDate;
    activities[date] = activities[date] || [];
    activities[date].push({ id: 'a' + Date.now(), name: String(name).slice(0, 40), kcal: round(n) });
    saveActivities();
    renderActivity();
    if (activeScreen() === 'prehled') renderPrehled();
    toast('Aktivita zapsaná. Drží se jen v tomhle prohlížeči.');
  }

  async function saveWeightKg(kg, date) {
    const day = date || todayISO();
    if (!Number.isFinite(kg) || kg <= 0 || kg > 500) return { error: 'Váhu zadej v kg.' };
    const rounded = round(kg, 1);
    if (previewMode) {
      state.weights = state.weights.filter((row) => row.logged_on !== day);
      state.weights.push({ id: Date.now(), logged_on: day, kg: rounded });
      if (activeScreen() === 'progres') renderProgres();
      notifyFitko();
      return { ok: true };
    }
    const { data, error } = await supabase.from('weight_logs').upsert({
      user_id: sessionUser.id,
      logged_on: day,
      kg: rounded,
    }, { onConflict: 'user_id,logged_on' }).select('id, logged_on, kg').single();
    if (error) return { error: 'Váhu se nepodařilo uložit.' };
    state.weights = state.weights.filter((row) => row.logged_on !== data.logged_on).concat(data);
    if (activeScreen() === 'progres') renderProgres();
    notifyFitko();
    return { ok: true };
  }

  async function saveWeight(event) {
    event.preventDefault();
    const res = await saveWeightKg(num(document.getElementById('weight-input').value));
    toast(res.error || 'Váha uložená.');
  }

  function notifyFitko() {
    document.dispatchEvent(new CustomEvent('kcal-data'));
  }

  function publishApi() {
    window.KcalApp = {
      get ready() { return state.ready; },
      get preview() { return previewMode; },
      get client() { return supabase; },
      get userId() { return sessionUser ? sessionUser.id : null; },
      todayISO,
      addDays,
      formatDate,
      formatLong,
      dayTotals,
      weights() { return state.weights.slice(); },
      saveWeight: saveWeightKg,
      toast,
      showUndo: showUndoToast,
      navigate,
    };
    document.dispatchEvent(new CustomEvent('kcal-ready'));
  }

  function readGoalsForm() {
    const kcal = num(document.getElementById('goal-kcal').value);
    const protein = num(document.getElementById('goal-p').value);
    const carbs = num(document.getElementById('goal-c').value);
    const fat = num(document.getElementById('goal-f').value);
    const fiberRaw = document.getElementById('goal-fiber').value.trim();
    const fiber = fiberRaw === '' ? null : num(fiberRaw);
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 20000) return { error: 'kcal musí být větší než 0.' };
    if (![protein, carbs, fat].every((n) => Number.isFinite(n) && n >= 0)) return { error: 'Bílkoviny, sacharidy a tuky vyplň číslem od 0.' };
    if (protein > 1000 || carbs > 2000 || fat > 1000) return { error: 'Některé makro je moc vysoké.' };
    if (fiber != null && (!Number.isFinite(fiber) || fiber < 0 || fiber > 500)) return { error: 'Vlákninu nech prázdnou, nebo dej číslo od 0.' };
    return {
      kcal: round(kcal),
      protein_g: round(protein, 1),
      carbs_g: round(carbs, 1),
      fat_g: round(fat, 1),
      fiber_g: fiber == null ? null : round(fiber, 1),
    };
  }

  async function saveGoals(event) {
    event.preventDefault();
    if (saving) return;
    const parsed = readGoalsForm();
    if (parsed.error) {
      toast(parsed.error, 3400);
      return;
    }
    const today = todayISO();
    if (previewMode) {
      const current = state.goals.find((row) => row.effective_from === today);
      if (current) Object.assign(current, parsed);
      else state.goals.push({ id: Date.now(), effective_from: today, ...parsed });
      toast('Cíle uložené.');
      renderNastaveni();
      return;
    }
    const current = state.goals.find((row) => row.effective_from === today);
    saving = true;
    document.getElementById('goals-save').disabled = true;
    try {
      const result = current
        ? await supabase.from('user_goals').update(parsed).eq('id', current.id).select('id, effective_from, kcal, protein_g, carbs_g, fat_g, fiber_g').single()
        : await supabase.from('user_goals').insert({ ...parsed, user_id: sessionUser.id, effective_from: today }).select('id, effective_from, kcal, protein_g, carbs_g, fat_g, fiber_g').single();
      if (result.error) throw result.error;
      const mapped = mapGoal(result.data);
      state.goals = state.goals.filter((row) => row.id !== mapped.id).concat(mapped);
      toast('Cíle uložené.');
      renderNastaveni();
    } catch (err) {
      console.warn(err);
      toast('Cíle se nepodařilo uložit.', 3200);
    } finally {
      saving = false;
      document.getElementById('goals-save').disabled = false;
    }
  }

  function offerCreate(code, partial) {
    stopScan();
    openFoodForm({
      create: true,
      barcode: code,
      name: partial && partial.name,
      brand: partial && partial.brand,
      then: scanIntent,
    });
  }

  async function applyBarcode(code) {
    const cleaned = normalizeBarcode(code);
    if (!cleaned) {
      toast('Zadej nebo naskenuj EAN (6–14 číslic).');
      return;
    }
    document.getElementById('barcode').value = cleaned;
    toast('Hledám kód…', 1600);
    try {
      const known = await fetchFoodByBarcode(cleaned);
      if (known) {
        stopScan();
        closeAddSheet();
        if (scanIntent === 'pantry') openPantryForm({ create: true, food: known });
        else openAmount({
          mode: 'add',
          food: known,
          grams: known.default_serving_g || 100,
          meal: addMeal,
          date: state.selectedDate,
        });
        return;
      }
      if (barcodeAbort) barcodeAbort.abort();
      const controller = new AbortController();
      barcodeAbort = controller;
      const food = await fetchOffByCode(cleaned, controller.signal);
      if (controller.signal.aborted) return;
      if (!food) {
        offerCreate(cleaned);
        toast('Kód není v katalogu ani v Open Food Facts. Doplň ho ručně.', 3600);
        return;
      }
      if (food.kcal == null) {
        offerCreate(cleaned, food);
        toast('Open Food Facts u toho nemá kcal na 100 g.', 3600);
        return;
      }
      if (!previewMode) {
        const dbId = await ensureFoodRow(food);
        const saved = foodById(dbId) || food;
        stopScan();
        closeAddSheet();
        toast('Uloženo k tvému účtu: ' + saved.name);
        if (scanIntent === 'pantry') openPantryForm({ create: true, food: saved });
        else openAmount({ mode: 'add', food: saved, grams: saved.default_serving_g || 100, meal: addMeal, date: state.selectedDate });
      } else {
        cacheFood(food);
        stopScan();
        closeAddSheet();
        if (scanIntent === 'pantry') openPantryForm({ create: true, food });
        else openAmount({ mode: 'add', food, grams: food.default_serving_g || 100, meal: addMeal, date: state.selectedDate });
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.warn(err);
      toast('Open Food Facts teď neodpovídá. Můžeš kód založit ručně.', 3600);
      offerCreate(cleaned);
    }
  }

  function stopScan() {
    scanning = false;
    if (detectTimer) {
      clearTimeout(detectTimer);
      detectTimer = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
    const video = document.getElementById('scan-video');
    if (video) video.srcObject = null;
    const back = document.getElementById('scan-back');
    if (back) back.hidden = true;
  }

  function loadZXing() {
    if (window.ZXing && window.ZXing.MultiFormatReader) return Promise.resolve(window.ZXing);
    if (zxingLoading) return zxingLoading;
    zxingLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.19.1/umd/index.min.js';
      script.async = true;
      script.onload = () => (window.ZXing ? resolve(window.ZXing) : reject(new Error('ZXing chybí')));
      script.onerror = () => reject(new Error('ZXing se nenačetl'));
      document.head.appendChild(script);
    });
    return zxingLoading;
  }

  async function decodeFromCanvas(canvas) {
    const ZXing = await loadZXing();
    const reader = new ZXing.MultiFormatReader();
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [
      ZXing.BarcodeFormat.EAN_13,
      ZXing.BarcodeFormat.EAN_8,
      ZXing.BarcodeFormat.UPC_A,
      ZXing.BarcodeFormat.UPC_E,
    ]);
    reader.setHints(hints);
    const source = new ZXing.HTMLCanvasElementLuminanceSource(canvas);
    const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(source));
    return reader.decode(bitmap);
  }

  function startNativeDetect(video) {
    let detector;
    try {
      detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    } catch (_) {
      detector = new BarcodeDetector();
    }
    const tick = async () => {
      if (!scanning) return;
      try {
        const codes = await detector.detect(video);
        if (codes && codes.length) {
          scanning = false;
          stopScan();
          void applyBarcode(codes[0].rawValue);
          return;
        }
      } catch (_) {}
      detectTimer = setTimeout(tick, 220);
    };
    detectTimer = setTimeout(tick, 220);
  }

  async function startZXingLoop(video) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await loadZXing();
    const tick = async () => {
      if (!scanning) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const width = Math.min(video.videoWidth, 800);
        const height = Math.round(video.videoHeight * (width / video.videoWidth));
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(video, 0, 0, width, height);
        try {
          const result = await decodeFromCanvas(canvas);
          if (result && result.getText) {
            scanning = false;
            const text = result.getText();
            stopScan();
            void applyBarcode(text);
            return;
          }
        } catch (_) {}
      }
      detectTimer = setTimeout(tick, 200);
    };
    detectTimer = setTimeout(tick, 200);
  }

  async function startScan(intent) {
    scanIntent = intent || 'log';
    document.getElementById('scan-back').hidden = false;
    document.getElementById('scan-status').textContent = 'Povol fotoaparát a namiř zadní kameru na EAN. Čtení zůstane v telefonu.';
    if (scanning) return;
    if (!window.isSecureContext) {
      document.getElementById('scan-status').textContent = 'Kamera potřebuje HTTPS (na iPhonu Safari i Firefox). Zatím kód opiš.';
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      document.getElementById('scan-status').textContent = 'Tenhle prohlížeč kameru nepustí. Opis EAN nebo vyfoť kód.';
      return;
    }
    scanning = true;
    const video = document.getElementById('scan-video');
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.muted = true;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      video.srcObject = mediaStream;
      await video.play();
      if ('BarcodeDetector' in window) {
        try {
          const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
          await detector.detect(video);
          startNativeDetect(video);
          return;
        } catch (err) {
          console.warn(err);
        }
      }
      await startZXingLoop(video);
    } catch (err) {
      console.warn(err);
      scanning = false;
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
        mediaStream = null;
      }
      const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      document.getElementById('scan-status').textContent = denied
        ? 'Přístup ke kameře je zamítnutý. V iOS ho povol u Safari nebo Firefoxu, nebo kód opiš.'
        : 'Kameru se nepodařilo spustit. Kód můžeš opsat nebo vyfotit.';
    }
  }

  async function decodeImageFile(file) {
    if (!file) return;
    const status = document.getElementById('photo-status');
    status.hidden = false;
    status.textContent = 'Čtu kód z fotky…';
    try {
      if ('BarcodeDetector' in window) {
        const bmp = await createImageBitmap(file);
        const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const codes = await detector.detect(bmp);
        if (bmp.close) bmp.close();
        if (codes && codes.length) {
          status.textContent = 'Hotovo.';
          void applyBarcode(codes[0].rawValue);
          return;
        }
      }
      const url = URL.createObjectURL(file);
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      URL.revokeObjectURL(url);
      const result = await decodeFromCanvas(canvas);
      if (result && result.getText) {
        status.textContent = 'Hotovo.';
        void applyBarcode(result.getText());
        return;
      }
      status.textContent = 'Na fotce kód nevidím.';
    } catch (err) {
      console.warn(err);
      status.textContent = 'Na fotce kód nevidím. Zkus ostřejší foto nebo číslo opiš.';
    }
  }

  function closeTopSheet() {
    const stack = ['pantry-back', 'activity-back', 'food-back', 'amount-back', 'scan-back', 'add-back'];
    const id = stack.find((key) => !document.getElementById(key).hidden);
    if (id === 'scan-back') stopScan();
    else if (id === 'amount-back') closeAmount();
    else if (id === 'food-back') closeFoodForm();
    else if (id === 'activity-back') document.getElementById('activity-back').hidden = true;
    else if (id === 'pantry-back') closePantryForm();
    else if (id === 'add-back') closeAddSheet();
    else openMenu = null;
  }

  function cssAttr(value) {
    const text = String(value);
    if (window.CSS && typeof CSS.escape === 'function') return CSS.escape(text);
    return text.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  function motionOff() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function swipeOpenPx(el) {
    const n = parseFloat(getComputedStyle(el).getPropertyValue('--swipe-open'));
    return Number.isFinite(n) && n > 0 ? n : 88;
  }

  function setDeleteExposed(el, exposed) {
    const btn = el && el.querySelector('[data-swipe-delete]');
    if (!btn) return;
    btn.tabIndex = exposed ? 0 : -1;
    btn.setAttribute('aria-hidden', exposed ? 'false' : 'true');
  }

  function shiftEntry(el, x) {
    const face = el.querySelector('.entry');
    if (!face) return;
    const slide = Math.min(0, x);
    face.style.transform = `translate3d(${slide}px,0,0)`;
    const back = -slide;
    face.querySelectorAll('.entry-main, .kcal').forEach((node) => {
      node.style.transform = back ? `translate3d(${back}px,0,0)` : '';
    });
  }

  function clearShift(el) {
    const face = el.querySelector('.entry');
    if (!face) return;
    face.style.transform = '';
    face.querySelectorAll('.entry-main, .kcal').forEach((node) => { node.style.transform = ''; });
  }

  function restClosed(el) {
    if (!el) return;
    const face = el.querySelector('.entry');
    el.classList.remove('is-open', 'is-dragging');
    setDeleteExposed(el, false);
    if (openSwipeId === el.dataset.swipe) openSwipeId = null;
    if (!face) return;
    requestAnimationFrame(() => {
      if (face.isConnected) clearShift(el);
    });
  }

  function restOpen(el) {
    if (!el) return;
    closeOpenSwipes(el.dataset.swipe);
    el.classList.remove('is-dragging');
    el.classList.add('is-open');
    setDeleteExposed(el, true);
    openSwipeId = el.dataset.swipe;
    const face = el.querySelector('.entry');
    if (!face) return;
    requestAnimationFrame(() => {
      if (face.isConnected) clearShift(el);
    });
  }

  function closeOpenSwipes(exceptId) {
    document.querySelectorAll('#meals .entry-swipe.is-open').forEach((el) => {
      if (exceptId && el.dataset.swipe === exceptId) return;
      restClosed(el);
    });
  }

  function mealSectionId(mealId) {
    return mealId === 'svacina' ? 'odpoledni' : mealId;
  }

  function revealMeal(mealId) {
    mealOpen[mealSectionId(mealId)] = true;
  }

  function paintMealKcal(mealId) {
    const sectionId = mealSectionId(mealId);
    const section = document.querySelector(`#meals .meal[data-meal="${cssAttr(sectionId)}"]`);
    if (!section) return;
    const items = entriesForMeal(state.selectedDate, sectionId);
    const kcal = round(items.reduce((sum, entry) => sum + (num(entry.kcal) || 0), 0));
    const label = section.querySelector('.meal-kcal');
    if (label) label.textContent = kcal ? kcal + ' kcal' : '';
  }

  function takeDiaryEntry(id) {
    const index = state.diary.findIndex((item) => item.id === id);
    if (index < 0) return null;
    const [entry] = state.diary.splice(index, 1);
    return { entry, index };
  }

  function restoreDiaryEntry(entry, index) {
    const at = Math.max(0, Math.min(index, state.diary.length));
    state.diary.splice(at, 0, entry);
  }

  async function commitDiaryUndo(slot) {
    if (!slot || slot.done) return;
    if (diaryUndo === slot) diaryUndo = null;
    slot.done = true;
    clearTimeout(slot.timer);
    try {
      await deleteDiaryEntryNow(slot.entry);
    } catch (err) {
      console.warn(err);
      restoreDiaryEntry(slot.entry, slot.index);
      revealMeal(slot.entry.meal);
      swipeEpoch += 1;
      renderPrehled();
      toast('Smazání se nepovedlo.', 3200);
    }
  }

  function queueDiaryUndo(entry, index) {
    const prev = diaryUndo;
    if (prev && !prev.done) {
      prev.done = true;
      clearTimeout(prev.timer);
      diaryUndo = null;
      void deleteDiaryEntryNow(prev.entry).catch((err) => {
        console.warn(err);
        restoreDiaryEntry(prev.entry, prev.index);
        revealMeal(prev.entry.meal);
        swipeEpoch += 1;
        renderPrehled();
        if (diaryUndo && !diaryUndo.done) showUndoToast(() => undoDiaryDelete(diaryUndo));
        else toast('Smazání se nepovedlo.', 3200);
      });
    }
    const slot = { entry, index, done: false, timer: 0 };
    diaryUndo = slot;
    slot.timer = setTimeout(() => { void commitDiaryUndo(slot); }, DIARY_UNDO_MS);
    showUndoToast(() => undoDiaryDelete(slot));
  }

  function undoDiaryDelete(slot) {
    if (!slot || slot.done || diaryUndo !== slot) return;
    slot.done = true;
    clearTimeout(slot.timer);
    diaryUndo = null;
    swipeEpoch += 1;
    restoreDiaryEntry(slot.entry, slot.index);
    revealMeal(slot.entry.meal);
    if (openSwipeId === slot.entry.id) openSwipeId = null;
    renderPrehled();
    toast('Vráceno.');
  }

  function animateRowAway(el, done) {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done();
    };
    if (!el || !el.isConnected || motionOff()) {
      finish();
      return;
    }
    const height = el.getBoundingClientRect().height;
    el.classList.remove('is-dragging');
    el.classList.add('is-collapsing');
    el.style.height = height + 'px';
    void el.offsetHeight;
    requestAnimationFrame(() => {
      if (!el.isConnected) {
        finish();
        return;
      }
      el.style.height = '0px';
      el.style.opacity = '0';
    });
    const onEnd = (event) => {
      if (event.target === el && event.propertyName === 'height') finish();
    };
    el.addEventListener('transitionend', onEnd);
    setTimeout(finish, 420);
  }

  function beginSwipeDelete(id) {
    if (saving) return;
    const taken = takeDiaryEntry(id);
    if (!taken) return;
    const epoch = ++swipeEpoch;
    if (openSwipeId === id) openSwipeId = null;
    scrollGuardUntil = performance.now() + 480;
    const el = document.querySelector(`#meals .entry-swipe[data-swipe="${cssAttr(id)}"]`);
    paintOverview();
    paintMealKcal(taken.entry.meal);
    queueDiaryUndo(taken.entry, taken.index);
    animateRowAway(el, () => {
      if (epoch !== swipeEpoch) return;
      renderMeals();
    });
  }

  function endEntryPointer() {
    window.removeEventListener('pointermove', onEntryPointerMove);
    window.removeEventListener('pointerup', onEntryPointerUp);
    window.removeEventListener('pointercancel', onEntryPointerUp);
  }

  function onEntryPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    const wrap = event.target.closest('.entry-swipe');
    if (!wrap || wrap.classList.contains('is-collapsing')) return;
    if (entryDrag) onEntryPointerUp(null, true);
    const openPx = swipeOpenPx(wrap);
    entryDrag = {
      id: wrap.dataset.swipe,
      el: wrap,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: wrap.classList.contains('is-open') ? -openPx : 0,
      x: wrap.classList.contains('is-open') ? -openPx : 0,
      axis: null,
      width: wrap.getBoundingClientRect().width || 1,
      lastX: event.clientX,
      lastT: performance.now(),
      t0: performance.now(),
      velocity: 0,
    };
    if (openSwipeId && openSwipeId !== wrap.dataset.swipe) closeOpenSwipes();
    window.addEventListener('pointermove', onEntryPointerMove, { passive: false });
    window.addEventListener('pointerup', onEntryPointerUp);
    window.addEventListener('pointercancel', onEntryPointerUp);
  }

  function onEntryPointerMove(event) {
    const drag = entryDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < SWIPE_AXIS) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.axis === 'y') {
        window.removeEventListener('pointermove', onEntryPointerMove);
        return;
      }
      drag.el.classList.add('is-dragging');
      try { drag.el.setPointerCapture(event.pointerId); } catch (_) {}
    }
    if (drag.axis !== 'x') return;
    if (event.cancelable) event.preventDefault();
    const now = performance.now();
    const dt = now - drag.lastT;
    if (dt >= 8 && dt < 64) {
      const inst = (event.clientX - drag.lastX) / dt;
      drag.velocity = drag.velocity * 0.4 + inst * 0.6;
    } else if (dt >= 64) drag.velocity = 0;
    drag.lastX = event.clientX;
    drag.lastT = now;
    let x = drag.origin + dx;
    const limit = -drag.width;
    if (x < limit) x = limit + (x - limit) * 0.15;
    if (x > 0) x = x * 0.2;
    drag.x = x;
    shiftEntry(drag.el, x);
  }

  function onEntryPointerUp(event, force) {
    const drag = entryDrag;
    if (!drag) return;
    if (!force && event && event.pointerId != null && event.pointerId !== drag.pointerId) return;
    entryDrag = null;
    endEntryPointer();
    scrollGuardUntil = performance.now() + 120;
    try { drag.el.releasePointerCapture(drag.pointerId); } catch (_) {}
    const moved = event ? Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) : 0;
    if (drag.axis !== 'x' || !drag.el.isConnected) {
      drag.el.classList.remove('is-dragging');
      if (drag.axis || moved > SWIPE_AXIS) armGhostClick(400);
      return;
    }
    armGhostClick(120);
    const dist = Math.max(0, -drag.x);
    const ratio = dist / Math.max(drag.width, 1);
    const elapsed = performance.now() - drag.t0;
    const flicked = elapsed < 360;
    const flingLeft = flicked && drag.velocity < -SWIPE_FLING && dist > 48;
    const flingRight = flicked && drag.velocity > SWIPE_FLING;
    if (!flingRight && (ratio >= SWIPE_DELETE_RATIO || flingLeft)) {
      beginSwipeDelete(drag.id);
      return;
    }
    if (ratio >= SWIPE_OPEN_RATIO && !flingRight) restOpen(drag.el);
    else restClosed(drag.el);
  }

  function armGhostClick(ms) {
    const until = performance.now() + ms;
    suppressEntryUntil = until;
    clearTimeout(ghostClickTimer);
    ghostClickTimer = setTimeout(() => {
      if (suppressEntryUntil === until) suppressEntryUntil = 0;
    }, ms + 30);
  }

  function onDiaryScroll() {
    if (entryDrag || performance.now() < scrollGuardUntil) return;
    if (openSwipeId) closeOpenSwipes();
  }

  function onOutsidePointerDown(event) {
    if (!openSwipeId || entryDrag) return;
    if (event.target.closest('.entry-swipe.is-open')) return;
    closeOpenSwipes();
  }

  function bindDiarySwipe() {
    const box = document.getElementById('meals');
    box.addEventListener('pointerdown', onEntryPointerDown);
    document.getElementById('screens').addEventListener('scroll', onDiaryScroll, { passive: true });
    document.addEventListener('pointerdown', onOutsidePointerDown);
    window.addEventListener('pagehide', () => {
      const slot = diaryUndo;
      if (!slot || slot.done) return;
      slot.done = true;
      diaryUndo = null;
      clearTimeout(slot.timer);
      if (previewMode || !slot.entry || slot.entry.dbId == null || !supabase) return;
      void supabase.from('diary_entries').delete().eq('id', slot.entry.dbId);
    });
  }

  function bindSwipe(el) {
    let swipe = null;
    el.addEventListener('pointerdown', (event) => {
      if (event.target.closest('input, a, label, .meal-add, .meal-menu, .q-plus, .q-scan, .q-icon')) {
        swipe = null;
        return;
      }
      swipe = { x: event.clientX, y: event.clientY };
    });
    el.addEventListener('pointerup', (event) => {
      if (!swipe) return;
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
      suppressClick = true;
      setSelectedDate(addDays(state.selectedDate, dx < 0 ? 1 : -1));
    });
  }

  function enterPreview() {
    const today = todayISO();
    bundledFoods();
    state.selectedDate = today;
    state.openedOn = today;
    state.ready = true;
    state.goals = [{ id: 1, effective_from: '2000-01-01', kcal: 2500, protein_g: 140, carbs_g: 280, fat_g: 70, fiber_g: 30 }];
    const spec = [
      [0, 'snidane', 'f5', 60],
      [0, 'snidane', 'f6', 120],
      [0, 'snidane', 'f4', 150],
      [0, 'obed', 'f1', 150],
      [0, 'obed', 'f2', 200],
      [0, 'obed', 'f9', 100],
      [0, 'odpoledni', 'f11', 50],
      [0, 'vecere', 'f10', 140],
      [-1, 'obed', 'f1', 160],
      [-2, 'snidane', 'f3', 120],
      [-3, 'vecere', 'f10', 120],
    ];
    state.diary = spec.map(([offset, meal, id, grams], index) => {
      const food = foodById(id);
      return entryFromFood(food, grams, meal, addDays(today, offset), 'preview-' + index);
    });
    const branded = bundledFoods().filter((food) => food.brand);
    frequentFoods = branded.slice(0, 6).concat(bundledFoods().slice(0, 8));
    recentFoods = branded.slice(2, 10);
    state.pantry = [
      { id: 1, foodId: 'f6', name: 'Banán', brand: '', loc: 'lednice', qty: 3, unit: 'ks', expiry: addDays(today, -2), opened: false },
      { id: 2, foodId: 'f4', name: 'Bílý jogurt 1,5 %', brand: '', loc: 'lednice', qty: 400, unit: 'g', expiry: addDays(today, 2), opened: true },
      { id: 3, foodId: 'f11', name: 'Celozrnný chléb', brand: '', loc: 'spiz', qty: 250, unit: 'g', expiry: addDays(today, 1), opened: true },
      { id: 4, foodId: 'f2', name: 'Rýže vařená', brand: '', loc: 'spiz', qty: 800, unit: 'g', expiry: addDays(today, 40), opened: false },
    ];
    state.water = [{ id: 1, date: today, ml: 500 }, { id: 2, date: today, ml: 250 }];
    if (!activities[today] || !activities[today].length) activities[today] = [{ id: 'a1', name: 'Běh 30 min', kcal: 300 }];
    const kilos = [79.6, 79.2, 79.4, 78.9, 79.0, 78.6, 78.8, 78.3, 78.5, 78.1, 78.4, 78.0, 78.2, 77.9, 78.1, 77.8, 78.0, 77.7, 78.4];
    state.weights = kilos.map((kg, index) => ({
      id: index + 1,
      logged_on: addDays(today, -(kilos.length - 1 - index)),
      kg,
    }));
    sessionUser = { id: 'preview', email: 'nahled@kcal.app' };
    publishApi();
    showShell('app');
    navigate(routeFromHash());
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.go));
  });
  document.getElementById('tab-plus').addEventListener('click', () => openAddSheet(addMeal));
  document.getElementById('quick-add').addEventListener('click', () => openAddSheet(addMeal));
  document.getElementById('quick-scan').addEventListener('click', () => { void startScan('log'); });
  document.getElementById('quick-activity').addEventListener('click', openActivity);
  document.getElementById('open-activity').addEventListener('click', openActivity);
  document.getElementById('add-close').addEventListener('click', closeAddSheet);
  document.getElementById('add-barcode').addEventListener('click', () => { void startScan(addIntent === 'pantry' ? 'pantry' : 'log'); });
  document.getElementById('add-camera').addEventListener('click', () => { void startScan(addIntent === 'pantry' ? 'pantry' : 'log'); });
  document.getElementById('add-create').addEventListener('click', () => openFoodForm({ create: true, name: document.getElementById('food-search').value.trim() }));
  document.getElementById('food-search').addEventListener('input', () => {
    searchPage = 0;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { void renderFoodSheet(false); }, 280);
  });
  document.getElementById('seg-frequent').addEventListener('click', () => {
    foodSegment = 'frequent';
    document.getElementById('seg-frequent').classList.add('active');
    document.getElementById('seg-recent').classList.remove('active');
    void renderFoodSheet(false);
  });
  document.getElementById('seg-recent').addEventListener('click', () => {
    foodSegment = 'recent';
    document.getElementById('seg-recent').classList.add('active');
    document.getElementById('seg-frequent').classList.remove('active');
    void renderFoodSheet(false);
  });
  document.getElementById('food-more').addEventListener('click', () => {
    searchPage += 1;
    void renderFoodSheet(true);
  });
  document.getElementById('category-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-cat]');
    if (!chip) return;
    foodCategory = chip.dataset.cat;
    searchPage = 0;
    paintChips();
    void renderFoodSheet(false);
  });
  document.getElementById('food-results').addEventListener('click', (event) => {
    const row = event.target.closest('[data-pick]');
    if (!row) return;
    pickFood(foodById(row.dataset.pick));
  });
  document.getElementById('jidla-root').addEventListener('click', (event) => {
    const row = event.target.closest('[data-pick]');
    if (!row) return;
    addIntent = 'log';
    pickFood(foodById(row.dataset.pick));
  });
  document.getElementById('jidla-search').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { void renderJidla(); }, 280);
  });

  document.getElementById('nutrient-toggle').addEventListener('click', () => {
    nutrientsOpen = !nutrientsOpen;
    renderNutrients();
  });
  document.getElementById('meals').addEventListener('click', (event) => {
    const add = event.target.closest('[data-add-meal]');
    if (add) {
      openAddSheet(add.dataset.addMeal);
      return;
    }
    const menu = event.target.closest('[data-menu]');
    if (menu) {
      openMenu = openMenu === menu.dataset.menu ? null : menu.dataset.menu;
      mealOpen[menu.dataset.menu] = true;
      renderMeals();
      return;
    }
    const clear = event.target.closest('[data-clear-meal]');
    if (clear) {
      void clearMeal(clear.dataset.clearMeal);
      return;
    }
    const del = event.target.closest('[data-swipe-delete]');
    if (del) {
      const wrap = del.closest('.entry-swipe');
      if (wrap && performance.now() >= suppressEntryUntil) beginSwipeDelete(wrap.dataset.swipe);
      return;
    }
    const entry = event.target.closest('[data-entry]');
    if (entry) {
      if (performance.now() < suppressEntryUntil) return;
      const wrap = entry.closest('.entry-swipe');
      if (wrap && wrap.classList.contains('is-open')) {
        restClosed(wrap);
        return;
      }
      const row = state.diary.find((item) => item.id === entry.dataset.entry);
      if (row) void openEntryAmount(row);
      return;
    }
    const toggle = event.target.closest('[data-toggle-meal]');
    if (toggle) {
      const id = toggle.dataset.toggleMeal;
      mealOpen[id] = !mealOpen[id];
      if (!mealOpen[id]) openMenu = null;
      renderMeals();
    }
  });
  document.getElementById('water-plus').addEventListener('click', () => { void addWater(250); });
  document.getElementById('water-minus').addEventListener('click', () => { void removeWater(); });
  document.getElementById('week-days').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-date]');
    if (!btn) return;
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    setSelectedDate(btn.dataset.date);
  });
  bindSwipe(document.getElementById('week-days'));
  bindSwipe(document.querySelector('.hero-card'));
  bindDiarySwipe();

  document.getElementById('scan-stop').addEventListener('click', stopScan);
  document.getElementById('barcode-go').addEventListener('click', () => { void applyBarcode(document.getElementById('barcode').value); });
  document.getElementById('barcode').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') void applyBarcode(event.target.value);
  });
  document.getElementById('barcode-camera').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    void decodeImageFile(file);
    event.target.value = '';
  });
  document.getElementById('barcode-gallery').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    void decodeImageFile(file);
    event.target.value = '';
  });

  document.getElementById('meal-chips').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-meal]');
    if (!btn || !amountCtx) return;
    amountCtx.meal = btn.dataset.meal;
    addMeal = amountCtx.meal;
    paintMealChips();
    paintPreview();
  });
  document.getElementById('count-input').addEventListener('input', paintPreview);
  document.getElementById('count-minus').addEventListener('click', () => stepCount(-1));
  document.getElementById('count-plus').addEventListener('click', () => stepCount(1));
  document.getElementById('unit-toggle').addEventListener('click', (event) => {
    event.stopPropagation();
    const open = document.getElementById('unit-toggle').getAttribute('aria-expanded') === 'true';
    setUnitMenu(!open);
  });
  document.getElementById('unit-menu').addEventListener('click', (event) => {
    event.stopPropagation();
    const btn = event.target.closest('[data-unit]');
    if (!btn || !amountCtx) return;
    if (!amountCtx.units.some((option) => option.id === btn.dataset.unit)) return;
    amountCtx.unitId = btn.dataset.unit;
    setUnitMenu(false);
    paintUnitControl();
    paintPreview();
  });
  document.querySelector('#amount-back .sheet').addEventListener('click', (event) => {
    if (event.target.closest('#unit-toggle, #unit-menu')) return;
    setUnitMenu(false);
  });
  document.getElementById('amount-cancel').addEventListener('click', closeAmount);
  document.getElementById('amount-save').addEventListener('click', () => { void commitAmount(); });
  document.getElementById('amount-delete').addEventListener('click', () => {
    if (amountCtx && amountCtx.entryId) void deleteEntry(amountCtx.entryId);
  });
  document.getElementById('amount-back').addEventListener('click', (event) => {
    if (event.target.id === 'amount-back') closeAmount();
  });

  document.getElementById('food-cancel').addEventListener('click', closeFoodForm);
  document.getElementById('food-save').addEventListener('click', () => { void saveFoodForm(); });
  document.getElementById('food-delete').addEventListener('click', () => { void deleteCustomFood(); });
  document.getElementById('food-back').addEventListener('click', (event) => {
    if (event.target.id === 'food-back') closeFoodForm();
  });

  document.getElementById('activity-close').addEventListener('click', () => {
    document.getElementById('activity-back').hidden = true;
  });
  document.getElementById('activity-back').addEventListener('click', (event) => {
    if (event.target.id === 'activity-back') document.getElementById('activity-back').hidden = true;
  });
  document.getElementById('activity-list').addEventListener('click', (event) => {
    const preset = event.target.closest('[data-preset]');
    if (preset) {
      addActivity(preset.dataset.preset, preset.dataset.kcal);
      return;
    }
    const del = event.target.closest('[data-del-act]');
    if (!del) return;
    const date = state.selectedDate;
    activities[date] = (activities[date] || []).filter((item) => item.id !== del.dataset.delAct);
    saveActivities();
    renderActivity();
    if (activeScreen() === 'prehled') renderPrehled();
  });
  document.getElementById('activity-custom-save').addEventListener('click', () => {
    addActivity(document.getElementById('activity-custom-name').value.trim(), document.getElementById('activity-custom-kcal').value);
  });

  document.getElementById('pantry-add').addEventListener('click', () => {
    addIntent = 'pantry';
    searchPage = 0;
    foodCategory = 'all';
    document.getElementById('add-back').hidden = false;
    document.getElementById('food-search').value = '';
    paintChips();
    void renderFoodSheet(false);
  });
  document.getElementById('pantry-scan').addEventListener('click', () => { void startScan('pantry'); });
  document.getElementById('loc-tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-loc]');
    if (!tab) return;
    pantryLoc = tab.dataset.loc;
    renderZasoby();
  });
  document.getElementById('pantry-list').addEventListener('click', (event) => {
    const row = event.target.closest('[data-pantry]');
    if (!row) return;
    const item = state.pantry.find((entry) => String(entry.id) === row.dataset.pantry);
    if (item) openPantryForm({ item });
  });
  document.getElementById('pantry-cancel').addEventListener('click', closePantryForm);
  document.getElementById('pantry-save').addEventListener('click', () => { void savePantry(); });
  document.getElementById('pantry-delete').addEventListener('click', () => { void deletePantry(); });
  document.getElementById('pantry-back').addEventListener('click', (event) => {
    if (event.target.id === 'pantry-back') closePantryForm();
  });

  document.getElementById('goals-form').addEventListener('submit', (event) => { void saveGoals(event); });
  document.getElementById('logout').addEventListener('click', () => {
    if (previewMode) {
      toast('Náhled nemá účet.');
      return;
    }
    void supabase.auth.signOut();
  });
  document.getElementById('auth-form').addEventListener('submit', (event) => { void onAuthSubmit(event); });
  const appleBtn = document.getElementById('auth-apple');
  if (appleBtn) {
    appleBtn.addEventListener('click', async () => {
      showAuthError('');
      if (!supabase) {
        showAuthError('Supabase klient není připravený.');
        return;
      }
      appleBtn.disabled = true;
      try {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'apple',
          options: { redirectTo: location.origin + location.pathname },
        });
        if (error) throw error;
      } catch (err) {
        showAuthError('Přihlášení přes Apple / iCloud vyžaduje zapnutí Apple provideru v Supabase Dashboard (Authentication -> Providers -> Apple).');
      } finally {
        appleBtn.disabled = false;
      }
    });
  }
  document.getElementById('auth-toggle').addEventListener('click', () => {
    showAuthError('');
    showAuthInfo('');
    if (authMode === 'signup' || authMode === 'reset') showAuthMode('login');
    else showAuthMode('signup');
  });
  document.getElementById('auth-reset').addEventListener('click', () => {
    showAuthError('');
    showAuthInfo('');
    showAuthMode('reset');
  });
  document.getElementById('jump-today').addEventListener('click', () => setSelectedDate(todayISO()));
  document.getElementById('date-input').addEventListener('change', (event) => {
    if (isISO(event.target.value)) setSelectedDate(event.target.value);
  });
  document.getElementById('add-back').addEventListener('click', (event) => {
    if (event.target.id === 'add-back') closeAddSheet();
  });
  document.getElementById('scan-back').addEventListener('click', (event) => {
    if (event.target.id === 'scan-back') stopScan();
  });

  document.body.addEventListener('error', (event) => {
    const img = event.target;
    if (img && img.tagName === 'IMG' && img.closest('.thumb')) img.remove();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const menu = document.getElementById('unit-menu');
      if (menu && !menu.hidden) {
        setUnitMenu(false);
        return;
      }
      if (window.Fitko && window.Fitko.closeSheet()) return;
      closeTopSheet();
      return;
    }
    if (event.target.closest('input, textarea, select')) return;
    if (!state.ready) return;
    if (activeScreen() === 'fitko') return;
    if (event.key === 'ArrowLeft') setSelectedDate(addDays(state.selectedDate, -1));
    if (event.key === 'ArrowRight') setSelectedDate(addDays(state.selectedDate, 1));
  });

  window.addEventListener('pagehide', stopScan);

  async function onAuthSubmit(event) {
    event.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const password2 = document.getElementById('auth-password2').value;
    showAuthError('');
    showAuthInfo('');
    if (authMode !== 'recovery' && !email) {
      showAuthError('Napiš e-mail.');
      return;
    }
    if (authMode !== 'reset' && password.length < 6) {
      showAuthError('Heslo musí mít aspoň 6 znaků.');
      return;
    }
    if ((authMode === 'signup' || authMode === 'recovery') && password !== password2) {
      showAuthError('Hesla se neshodují.');
      return;
    }
    const submit = document.getElementById('auth-submit');
    submit.disabled = true;
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectUrl() },
        });
        if (error) throw error;
        if (!data.session) {
          showAuthInfo('Účet je založený. Otevři odkaz v e-mailu. Pak se přihlas heslem, nebo se sem rovnou vrátíš, když odkaz otevřeš v tomhle prohlížeči.');
          showAuthMode('login');
          document.getElementById('auth-email').value = email;
        }
      } else if (authMode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
        if (error) throw error;
        showAuthInfo('Pokud k e-mailu účet patří, poslali jsme odkaz na nové heslo.');
        showAuthMode('login');
        document.getElementById('auth-email').value = email;
      } else if (authMode === 'recovery') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        recoveryPending = false;
        toast('Heslo je změněné.');
        const { data } = await supabase.auth.getSession();
        await enterApp(data.session);
      }
    } catch (err) {
      console.warn(err);
      showAuthError(czechAuthError(err));
    } finally {
      submit.disabled = false;
    }
  }

  if (previewMode) {
    enterPreview();
    return;
  }

  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm');
    const cfg = window.KCAL_SUPABASE || {};
    if (!cfg.url || !cfg.publishableKey) throw new Error('missing config');
    supabase = mod.createClient(cfg.url, cfg.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit',
      },
    });
  } catch (err) {
    console.warn(err);
    const error = document.getElementById('auth-error');
    if (error) {
      error.hidden = false;
      error.textContent = 'Přihlášení se nenačetlo. Zkontroluj připojení a obnov stránku.';
    }
    return;
  }

  supabase.auth.onAuthStateChange((event, session) => {
    setTimeout(() => onAuth(event, session), 0);
  });

  if (pendingAuthError && !recoveryPending) {
    showAuthMode('login');
    showAuthError(pendingAuthError);
    pendingAuthError = '';
  }
})();
