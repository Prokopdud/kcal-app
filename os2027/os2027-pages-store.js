/* Uloziste stranek a databazi: IndexedDB v zarizeni (text i obrazky), oddelene od prokop-os2027-v3.
   Do cloudu se nic neposila, dokud nebude schvalena migrace pro tabulku stranek. */
(function (root) {
  const C = root.OS2027PagesCore;
  const DB_NAME = 'prokop-os2027-stranky';
  const DB_VERSION = 1;
  const META_KEY = 'doc';

  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(new Error('IndexedDB není k dispozici')); return; }
      const req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('images')) db.createObjectStore('images');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB je blokovaná'));
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  function reqAsPromise(r) {
    return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  }

  async function idbGet(store, key) {
    const db = await openDb();
    return reqAsPromise(db.transaction(store, 'readonly').objectStore(store).get(key));
  }
  async function idbPut(store, key, value) {
    const db = await openDb();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
  }
  async function idbDelete(store, key) {
    const db = await openDb();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); });
  }
  async function idbAll(store) {
    const db = await openDb();
    const os = db.transaction(store, 'readonly').objectStore(store);
    const [keys, vals] = await Promise.all([reqAsPromise(os.getAllKeys()), reqAsPromise(os.getAll())]);
    const out = {};
    keys.forEach((k, i) => { out[k] = vals[i]; });
    return out;
  }

  // Zaloha v localStorage jen kdyz IndexedDB chybi (starsi nebo soukromy rezim). Obrazky se tam neukladaji.
  const FALLBACK_KEY = 'prokop-os2027-stranky-fallback';

  let doc = null;
  let loadPromise = null;
  let status = 'loading'; // loading | ok | fallback | error
  const listeners = new Set();

  async function load() {
    if (doc) return doc;
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const saved = await idbGet('meta', META_KEY);
        doc = saved ? C.normalizeDoc(saved) : C.createDoc();
        status = 'ok';
      } catch (_e) {
        try {
          const raw = localStorage.getItem(FALLBACK_KEY);
          doc = raw ? C.normalizeDoc(JSON.parse(raw)) : C.createDoc();
          status = 'fallback';
        } catch (_e2) {
          doc = C.createDoc();
          status = 'error';
        }
      }
      return doc;
    })();
    return loadPromise;
  }

  let writeChain = Promise.resolve();
  function persist() {
    const snapshot = C.clone(doc);
    writeChain = writeChain.then(async () => {
      try {
        if (status === 'fallback') localStorage.setItem(FALLBACK_KEY, JSON.stringify(snapshot));
        else await idbPut('meta', META_KEY, snapshot);
      } catch (_e) {
        try { localStorage.setItem(FALLBACK_KEY, JSON.stringify(snapshot)); status = 'fallback'; } catch (_e2) { status = 'error'; }
      }
      listeners.forEach((fn) => { try { fn(status); } catch (_e) {} });
    });
    return writeChain;
  }

  async function save() {
    await load();
    doc.updatedAt = Date.now();
    return persist();
  }

  async function replaceDoc(next) {
    await load();
    doc = C.normalizeDoc(next);
    await persist();
    return doc;
  }

  /* Obrazky */
  const MAX_SIDE = 1600;
  async function shrinkImage(file) {
    if (!/^image\//.test(file.type || '')) throw new Error('Soubor není obrázek.');
    if (file.type === 'image/gif' && file.size < 3 * 1024 * 1024) return file;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('Obrázek nelze načíst')); i.src = url; });
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale === 1 && file.size < 600 * 1024) return file;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));
      return blob || file;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Obrazek se uklada jako { buf: ArrayBuffer, type }, protoze nektere prohlizece (WebKit) neumoznuji
  // ulozit Blob do IndexedDB. Drivejsi zaznamy ulozeny jako Blob se pri cteni dal podporuji.
  async function packImage(blob) {
    return { buf: await blob.arrayBuffer(), type: blob.type || 'image/png' };
  }
  function unpackImage(v) {
    if (!v) return null;
    if (typeof Blob !== 'undefined' && v instanceof Blob) return v;
    if (v.buf) return new Blob([v.buf], { type: v.type || 'image/png' });
    return null;
  }
  async function putImage(file) {
    const blob = await shrinkImage(file);
    const id = C.newId('im');
    await idbPut('images', id, await packImage(blob));
    return id;
  }
  async function getImage(id) {
    try { return unpackImage(await idbGet('images', id)); } catch (_e) { return null; }
  }
  async function deleteImage(id) { try { await idbDelete('images', id); } catch (_e) {} }

  function blobToData(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => { const s = String(r.result || ''); resolve(s.slice(s.indexOf(',') + 1)); };
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  function dataToBlob(data, type) {
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
  }

  function usedImageIds(d) {
    return Object.values(d.blocks).filter((b) => b.type === 'image' && b.imageId).map((b) => b.imageId);
  }

  async function exportAll() {
    await load();
    const images = {};
    const all = await idbAll('images').catch(() => ({}));
    for (const id of usedImageIds(doc)) {
      let blob = all[id];
      blob = unpackImage(blob);
      if (blob) images[id] = { type: blob.type || 'image/jpeg', data: await blobToData(blob) };
    }
    return C.exportBackup(doc, images);
  }

  async function importAll(text, mode) {
    await load();
    const res = C.importBackup(doc, text, mode);
    for (const [id, im] of Object.entries(res.images)) {
      try { await idbPut('images', id, await packImage(dataToBlob(im.data, im.type))); } catch (_e) {}
    }
    doc = res.doc;
    await persist();
    return C.stats(doc);
  }

  /* Zive bloky: jen cteni dat kcal, Fitka a denniho review */
  function readFitkoSnapshot() {
    return new Promise((resolve) => {
      if (!root.indexedDB) { resolve(null); return; }
      let req;
      try { req = root.indexedDB.open('kcal-fitko'); } catch (_e) { resolve(null); return; }
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch (_e) {} };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('snapshot')) { db.close(); resolve(null); return; }
        try {
          const g = db.transaction('snapshot', 'readonly').objectStore('snapshot').get('state');
          g.onsuccess = () => { db.close(); resolve(g.result || null); };
          g.onerror = () => { db.close(); resolve(null); };
        } catch (_e) { db.close(); resolve(null); }
      };
    });
  }

  function localIso(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  async function liveData(source) {
    const today = localIso();
    if (source === 'kcal') {
      const api = root.KcalApp;
      if (!api || typeof api.dayTotals !== 'function') return { ok: false };
      const t = api.dayTotals(today) || {};
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const iso = localIso(d);
        const x = api.dayTotals(iso) || {};
        days.push({ iso, label: ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'][d.getDay()], value: Number(x.kcal) || 0 });
      }
      return { ok: true, today, kcal: Number(t.kcal) || 0, protein: Number(t.protein) || 0, carbs: Number(t.carbs) || 0, fat: Number(t.fat) || 0, days };
    }
    if (source === 'fitko') {
      const snap = await readFitkoSnapshot();
      const sessions = snap && Array.isArray(snap.sessions) ? snap.sessions : [];
      const done = sessions.filter((s) => s && s.ended_at);
      const weekAgo = Date.now() - 7 * 86400000;
      const week = done.filter((s) => new Date(s.started_at).getTime() >= weekAgo);
      const last = done.slice().sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;
      let sets = 0;
      if (last && Array.isArray(last.exercises)) last.exercises.forEach((ex) => { sets += Array.isArray(ex.sets) ? ex.sets.length : 0; });
      return { ok: true, total: done.length, week: week.length, last: last ? { date: localIso(new Date(last.started_at)), title: last.title || last.name || '', exercises: Array.isArray(last.exercises) ? last.exercises.length : 0, sets } : null, available: Boolean(snap) };
    }
    if (source === 'review') {
      const st = root.OS2027Data && root.OS2027Data.state;
      const signed = root.OS2027Data && root.OS2027Data.signedIn;
      const map = (st && st.dailyReviews) || {};
      const r = map[today] || null;
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const iso = localIso(d);
        const x = map[iso];
        days.push({ iso, label: ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'][d.getDay()], value: x && Number(x.spanek) ? Number(x.spanek) : 0 });
      }
      return { ok: true, signedIn: Boolean(signed), count: Object.keys(map).length, review: r ? { spanek: r.spanek, nalada: r.nalada, energie: r.energie, kroky: r.kroky, trenink: r.trenink } : null, days };
    }
    return { ok: false };
  }

  root.OS2027PagesStore = {
    DB_NAME,
    load,
    save,
    replaceDoc,
    get doc() { return doc; },
    get status() { return status; },
    onStatus(fn) { listeners.add(fn); },
    putImage, getImage, deleteImage,
    exportAll, importAll,
    liveData,
    flush() { return writeChain; },
  };
})(window);
