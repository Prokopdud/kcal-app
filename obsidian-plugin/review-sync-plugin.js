/* Napojeni obousmerneho review na Obsidian a Supabase. */
const rs = require('./review-sync.js');

function install(plugin, obsidian) {
  const { Notice, requestUrl } = obsidian;
  const st = plugin.settings;
  if (st.reviewSync == null) st.reviewSync = true;
  if (st.reviewWriteback == null) st.reviewWriteback = false;
  if (st.reviewAutoFill == null) st.reviewAutoFill = false;
  if (!st.reviewSeen || typeof st.reviewSeen !== 'object') st.reviewSeen = {};
  if (!st.reviewAuto || typeof st.reviewAuto !== 'object') st.reviewAuto = {};
  let busy = false;
  let missing = false;

  async function rest(path, opts) {
    const o = opts || {};
    const token = await plugin.access();
    const headers = { apikey: st.publishableKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    if (o.prefer) headers.Prefer = o.prefer;
    const res = await requestUrl({
      url: st.supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + path,
      method: o.method || 'GET', headers, body: o.body ? JSON.stringify(o.body) : undefined, throw: false,
    });
    if (res.status === 404) { missing = true; throw new Error('chybí migrace propojení'); }
    if (res.status >= 400) throw new Error((res.json && res.json.message) || 'chyba ' + res.status);
    return res.text ? res.json : null;
  }
  const upsert = (table, conflict, body) => rest(table + '?on_conflict=' + conflict, { method: 'POST', body, prefer: 'resolution=merge-duplicates,return=minimal' });
  const toObs = (r) => ({ day: r.day, field: r.field, source: r.source, value: rs.normalize(r.field, r.value), base: r.base_value == null ? null : rs.normalize(r.field, r.base_value), at: r.observed_at });

  function files() {
    const folder = String(st.dailyFolder || '').replace(/\\/g, '/').replace(/\/$/, '');
    const map = new Map();
    plugin.app.vault.getMarkdownFiles().forEach((f) => {
      const day = plugin.dayFromFile(f);
      if (!day) return;
      const parent = f.parent && f.parent.path !== '/' ? f.parent.path : '';
      if (!map.has(day) || parent === folder) map.set(day, f);
    });
    return map;
  }

  async function sync(announce, onlyDay) {
    if (!st.reviewSync || busy || missing || (!st.refreshToken && !plugin.accessToken)) return;
    busy = true;
    let sent = 0, wrote = 0, conflicts = 0;
    try {
      await plugin.access();
      const uid = st.userId;
      const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
      const filter = onlyDay ? 'day=eq.' + onlyDay : 'day=gte.' + since;
      const rows = await rest('link_observations?select=day,field,source,value,base_value,observed_at&user_id=eq.' + uid + '&' + filter + '&limit=10000');
      const resRows = await rest('link_resolutions?select=day,field,source,resolved_at&user_id=eq.' + uid + '&' + filter);
      const byDay = {};
      rows.forEach((r) => { const o = toObs(r); if (o.value != null) (byDay[o.day] || (byDay[o.day] = [])).push(o); });
      const resByDay = {};
      resRows.forEach((r) => { (resByDay[r.day] || (resByDay[r.day] = {}))[r.field] = { source: r.source, at: r.resolved_at }; });

      for (const [day, file] of files()) {
        if (onlyDay ? day !== onlyDay : day < since) continue;
        const text = await plugin.app.vault.read(file);
        const values = rs.readReview(text);
        if (!values) continue;
        const remote = byDay[day] || [];
        const seen = st.reviewSeen[day];
        const at = new Date((file.stat && file.stat.mtime) || Date.now()).toISOString();
        const out = rs.outgoing(day, values, seen, remote, at).map((r) => Object.assign({ user_id: uid }, r));
        if (out.length) {
          await upsert('link_observations', 'user_id,day,field,source', out);
          sent += out.length;
          out.forEach((r) => {
            const i = remote.findIndex((x) => x.field === r.field && x.source === 'obsidian');
            const o = toObs(r);
            if (i >= 0) remote[i] = o; else remote.push(o);
          });
        }
        const nowSeen = Object.assign({}, values);
        if (st.reviewWriteback) {
          const plan = rs.incoming(values, nowSeen, remote, resByDay[day], { auto: st.reviewAutoFill, autoWritten: st.reviewAuto[day] });
          conflicts += plan.conflicts.length;
          if (Object.keys(plan.changes).length) {
            let result = null;
            await plugin.app.vault.process(file, (latest) => {
              if (latest !== text) return latest;
              result = rs.writeReview(latest, plan.changes);
              return result.text;
            });
            if (result && result.written.length) {
              wrote += result.written.length;
              const after = rs.readReview(result.text) || {};
              result.written.forEach((f) => {
                if (after[f] == null) return;
                nowSeen[f] = after[f];
                const src = rs.resolve(f, remote.filter((x) => x.field === f), (resByDay[day] || {})[f]);
                if (src && src.source !== 'app') (st.reviewAuto[day] || (st.reviewAuto[day] = {}))[f] = after[f];
              });
            }
          }
        }
        st.reviewSeen[day] = nowSeen;
      }
      Object.keys(st.reviewSeen).forEach((d) => { if (d < since) { delete st.reviewSeen[d]; delete st.reviewAuto[d]; } });
      await plugin.saveSettings();
      await upsert('link_sources', 'user_id,source', [{ user_id: uid, source: 'obsidian', last_sync_at: new Date().toISOString(), last_error: null, last_error_at: null, detail: { writeback: Boolean(st.reviewWriteback), conflicts } }]);
      if (announce) new Notice('Prokop Sync: odesláno ' + sent + ', zapsáno ' + wrote + (conflicts ? ', konflikty ' + conflicts : ''));
    } catch (err) {
      console.error(err);
      if (!missing && st.userId) {
        try { await upsert('link_sources', 'user_id,source', [{ user_id: st.userId, source: 'obsidian', last_error: 'Synchronizace z Obsidianu selhala.', last_error_at: new Date().toISOString() }]); } catch (_e) { /* offline */ }
      }
      if (announce) new Notice('Prokop Sync: ' + (err.message || 'synchronizace selhala'));
    } finally {
      busy = false;
    }
  }

  plugin.addCommand({ id: 'sync-review', name: 'Synchronizovat denní review', callback: () => sync(true) });
  plugin.app.workspace.onLayoutReady(() => { void sync(false); });
  plugin.registerInterval(window.setInterval(() => { void sync(false); }, 5 * 60 * 1000));
  let timer = null;
  plugin.registerEvent(plugin.app.vault.on('modify', (file) => {
    const day = plugin.dayFromFile(file);
    if (!day) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void sync(false, day); }, 5000);
  }));
  return { sync };
}

function settings(containerEl, plugin, Setting) {
  const st = plugin.settings;
  const toggle = (key, name, desc) => new Setting(containerEl).setName(name).setDesc(desc)
    .addToggle((t) => t.setValue(Boolean(st[key])).onChange(async (v) => { st[key] = v; await plugin.saveSettings(); }));
  toggle('reviewSync', 'Denní review do aplikace 2027', 'Posílá pole denního review včetně poznámky ke dni do vašeho účtu.');
  toggle('reviewWriteback', 'Zapisovat úpravy z aplikace do poznámek', 'Mění jen dotčená pole frontmatteru a sekci Poznámka ke dni. Ostatní obsah zůstává.');
  toggle('reviewAutoFill', 'Doplňovat i automatické hodnoty', 'Kroky, spánek ze Zdraví a Anki doplní jen do prázdných polí. Vyžaduje zapnutý zápis.');
}

module.exports = { install, settings };
