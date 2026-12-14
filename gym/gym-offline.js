/* Poslední snímek Fitka a fronta zápisů, když ve fitku není síť. */
(function (root) {
  const DB = 'kcal-fitko';
  const VERSION = 1;

  function open() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('no idb'));
        return;
      }
      const req = root.indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('snapshot')) db.createObjectStore('snapshot');
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('abort'));
    });
  }

  async function saveSnapshot(data) {
    const db = await open();
    const tx = db.transaction('snapshot', 'readwrite');
    tx.objectStore('snapshot').put(data, 'state');
    await txDone(tx);
    db.close();
  }

  async function loadSnapshot() {
    const db = await open();
    const tx = db.transaction('snapshot', 'readonly');
    const req = tx.objectStore('snapshot').get('state');
    const value = await new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  }

  async function enqueue(item) {
    const db = await open();
    const tx = db.transaction('queue', 'readwrite');
    tx.objectStore('queue').add({ op: item.op, table: item.table, row: item.row, at: Date.now() });
    await txDone(tx);
    db.close();
  }

  async function listQueue() {
    const db = await open();
    const tx = db.transaction('queue', 'readonly');
    const req = tx.objectStore('queue').getAll();
    const rows = await new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  }

  async function remove(ids) {
    if (!ids.length) return;
    const db = await open();
    const tx = db.transaction('queue', 'readwrite');
    ids.forEach((id) => tx.objectStore('queue').delete(id));
    await txDone(tx);
    db.close();
  }

  root.FitkoOffline = {
    async saveSnapshot(data) {
      try { await saveSnapshot(data); } catch (err) { console.warn(err); }
    },
    async loadSnapshot() {
      try { return await loadSnapshot(); } catch (err) { console.warn(err); return null; }
    },
    async enqueue(item) {
      try { await enqueue(item); } catch (err) { console.warn(err); }
    },
    async listQueue() {
      try { return await listQueue(); } catch (err) { console.warn(err); return []; }
    },
    async remove(ids) {
      try { await remove(ids); } catch (err) { console.warn(err); }
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
