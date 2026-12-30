/* Propojeni: nacitani zdroju, obrazovka Propojeni a napojeni na obrazovky aplikace 2027. */
(function (root) {
  const C = root.OS2027LinkCore;
  const data = () => root.OS2027Data;
  const CACHE = 'os2027-link-cache';

  const S = {
    uid: null, obs: {}, res: {}, pending: [], pendingRes: [],
    sources: {}, tokens: [], events: [], decks: [],
    days: {}, status: 'idle', error: '', loading: false, lastLoad: 0,
    newToken: null, kept: [], plan: {}, subjects: [], goalCount: 0,
    baseline: null, touched: {}, draftDay: null, msg: '',
  };
  const defaultExams = data() ? data().EXAM_SCHEDULE.slice() : [];

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const nowIso = () => new Date().toISOString();
  const fmt = (v) => (v == null ? '' : typeof v === 'boolean' ? (v ? 'ano' : 'ne') : typeof v === 'number' ? String(v).replace('.', ',') : String(v));
  const when = (t) => {
    if (!t) return 'zatím nikdy';
    const d = new Date(t);
    return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' }) + ' ' + d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  };
  function api() {
    const a = root.KcalApp;
    return a && !a.preview && a.client && a.userId ? a : null;
  }
  function rerender() {
    const scr = document.getElementById('screen-os2027');
    if (scr && scr.classList.contains('active') && root.OS2027) root.OS2027.render();
  }
  function toast(m) { S.msg = m; const a = root.KcalApp; if (a && a.toast) a.toast(m, 2600); }

  /* ---------- Uloziste ---------- */
  function persist() {
    if (!S.uid) return;
    try {
      localStorage.setItem(CACHE, JSON.stringify({ uid: S.uid, obs: S.obs, res: S.res, pending: S.pending, pendingRes: S.pendingRes, sources: S.sources, events: S.events, decks: S.decks }));
    } catch (_e) { /* plne uloziste */ }
  }
  function restore(uid) {
    S.uid = uid; S.obs = {}; S.res = {}; S.pending = []; S.pendingRes = []; S.sources = {}; S.events = []; S.decks = []; S.tokens = [];
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && c.uid === uid) Object.assign(S, { obs: c.obs || {}, res: c.res || {}, pending: c.pending || [], pendingRes: c.pendingRes || [], sources: c.sources || {}, events: c.events || [], decks: c.decks || [] });
    } catch (_e) { /* prazdne */ }
    S.days = C.buildDays(S.obs, S.res);
  }
  function forget() {
    S.uid = null; S.obs = {}; S.res = {}; S.pending = []; S.pendingRes = []; S.sources = {}; S.events = []; S.decks = []; S.tokens = []; S.days = {}; S.status = 'idle'; S.newToken = null;
    try { localStorage.removeItem(CACHE); } catch (_e) { /* nic */ }
  }
  const rowOf = (o) => ({ user_id: S.uid, day: o.day, field: o.field, source: o.source, value: o.value, base_value: o.base == null ? null : o.base, observed_at: o.at });
  const obsOf = (r) => ({ day: r.day, field: r.field, source: r.source, value: r.value, base: r.base_value, at: r.observed_at });

  function record(day, field, value, base) {
    if (!S.uid) return false;
    const o = { day, field, source: 'app', value, base, at: nowIso() };
    if (!C.putObservation(S.obs, o)) return false;
    const key = day + '|' + field + '|app';
    S.pending = S.pending.filter((k) => k !== key).concat(key);
    return true;
  }
  async function flush() {
    const a = api();
    if (!a || a.userId !== S.uid) return;
    if (S.pending.length) {
      const keys = S.pending.slice();
      const rows = keys.map((k) => S.obs[k]).filter(Boolean).map(rowOf);
      const { error } = await a.client.from('link_observations').upsert(rows, { onConflict: 'user_id,day,field,source' });
      if (error) throw error;
      S.pending = S.pending.filter((k) => !keys.includes(k));
    }
    if (S.pendingRes.length) {
      const keys = S.pendingRes.slice();
      const rows = keys.map((k) => { const [day, field] = k.split('|'); return { user_id: S.uid, day, field, source: S.res[k].source, resolved_at: S.res[k].at }; });
      const { error } = await a.client.from('link_resolutions').upsert(rows, { onConflict: 'user_id,day,field' });
      if (error) throw error;
      S.pendingRes = S.pendingRes.filter((k) => !keys.includes(k));
    }
    persist();
  }
  function commit() {
    S.days = C.buildDays(S.obs, S.res);
    persist();
    void flush().catch(() => { S.error = 'Úpravy se zatím nepodařilo odeslat. Zkusí se znovu.'; });
  }

  async function q(p) { const { data: d, error } = await p; if (error) throw error; return d || []; }

  async function load(force) {
    const a = api();
    if (!a) { if (S.uid) { forget(); rerender(); } return; }
    if (S.uid !== a.userId) restore(a.userId);
    if (S.loading || (!force && Date.now() - S.lastLoad < 60000)) return;
    S.loading = true;
    const c = a.client;
    const uid = a.userId;
    const since = C.shiftDay(today(), -120);
    try {
      if (S.cloudReady !== uid) { try { await data().loadCloud(); } catch (_e) { /* offline */ } S.cloudReady = uid; }
      await flush();
      const [obs, res, src, tok, ev, decks] = await Promise.all([
        q(c.from('link_observations').select('day,field,source,value,base_value,observed_at').eq('user_id', uid).gte('day', since).limit(10000)),
        q(c.from('link_resolutions').select('day,field,source,resolved_at').eq('user_id', uid).gte('day', since)),
        q(c.from('link_sources').select('source,last_sync_at,last_error,last_error_at,detail').eq('user_id', uid)),
        q(c.from('link_tokens').select('id,scope,label,created_at,last_used_at,revoked_at').eq('user_id', uid)),
        q(c.from('link_calendar_events').select('uid,day,time,title,is_exam').eq('user_id', uid).order('day')),
        q(c.from('link_anki_decks').select('deck,total,new,learning,young,mature,due,reviewed,synced_at').eq('user_id', uid)),
      ]);
      if (S.uid !== uid) return;
      const store = {};
      obs.forEach((r) => C.putObservation(store, obsOf(r)));
      S.pending.forEach((k) => { if (S.obs[k]) store[k] = S.obs[k]; });
      // Starsi plugin posila jen do sleep_logs.
      const hasObs = src.some((s) => s.source === 'obsidian');
      if (!hasObs) {
        try {
          const logs = await q(c.from('sleep_logs').select('day,sleep_hours,energy,mood,stress,trained_manual,steps,source_mtime,updated_at').eq('user_id', uid).gte('day', since));
          const map = { sleep_hours: 'spanek', energy: 'energie', mood: 'nalada', stress: 'stres', trained_manual: 'trenink', steps: 'kroky' };
          let last = null;
          logs.forEach((l) => {
            const at = l.source_mtime || l.updated_at;
            if (!last || at > last) last = at;
            Object.keys(map).forEach((k) => { if (l[k] != null) C.putObservation(store, { day: l.day, field: map[k], source: 'obsidian', value: Number(l[k]), at }); });
          });
          if (last) src.push({ source: 'obsidian', last_sync_at: last, detail: { legacy: true } });
        } catch (_e) { /* sleep_logs nemusi existovat */ }
      }
      S.obs = store;
      const rmap = {};
      res.forEach((r) => { rmap[r.day + '|' + r.field] = { source: r.source, at: r.resolved_at }; });
      S.pendingRes.forEach((k) => { rmap[k] = S.res[k]; });
      S.res = rmap;
      S.sources = {};
      src.forEach((s) => { S.sources[s.source] = s; });
      S.tokens = tok.filter((t) => !t.revoked_at);
      S.events = ev;
      S.decks = decks;
      S.days = C.buildDays(S.obs, S.res);
      S.status = 'ready';
      S.error = '';
      persist();
      const cal = S.sources.calendar;
      if (cal && (!cal.last_sync_at || Date.now() - Date.parse(cal.last_sync_at) > 30 * 60000) && (!cal.last_error_at || Date.now() - Date.parse(cal.last_error_at) > 10 * 60000)) {
        S.loading = false;
        S.lastLoad = Date.now();
        await calendar('refresh');
        return;
      }
    } catch (err) {
      const code = err && (err.code || '');
      S.status = code === '42P01' || code === 'PGRST205' ? 'missing' : 'error';
      S.error = S.status === 'missing' ? 'Propojení ještě není nasazené na serveru.' : 'Data propojení se nepodařilo načíst.';
    } finally {
      S.loading = false;
      S.lastLoad = Date.now();
      rerender();
    }
  }

  async function calendar(action, url) {
    const a = api();
    if (!a) return false;
    try {
      const { data: d, error } = await a.client.functions.invoke('link-calendar', { body: { action, url } });
      if (error) {
        let m = 'Kalendář se nepodařilo připojit.';
        try { const b = await error.context.json(); if (b && b.error && b.error.length > 12) m = b.error; } catch (_e) { /* bez tela */ }
        if (action !== 'refresh') toast(m);
        else S.sources.calendar = Object.assign({}, S.sources.calendar, { last_error: m, last_error_at: nowIso() });
        if (action === 'refresh') { rerender(); return false; }
        return false;
      }
      if (action === 'disconnect') {
        const st = data().state;
        const l = C.linkState(st);
        st.planner = st.planner.filter((t) => !(l.plan.calIds || []).includes(t.id));
        l.plan.calIds = [];
        C.projectPlan(st, {}, [], today(), true);
        l.plan.boostKey = null;
        data().save();
      }
      await load(true);
      return Boolean(d && d.ok);
    } catch (_e) {
      toast('Kalendář se nepodařilo připojit.');
      return false;
    }
  }

  async function createToken(scope) {
    const a = api();
    if (!a) return;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await a.client.from('link_tokens').insert({ user_id: a.userId, scope, label: C.SOURCE_LABELS[scope], token_hash: hash });
    if (error) { toast('Token se nepodařilo vytvořit.'); return; }
    S.newToken = { scope, token };
    await load(true);
  }
  async function revokeToken(id) {
    const a = api();
    if (!a) return;
    const { error } = await a.client.from('link_tokens').update({ revoked_at: nowIso() }).eq('id', id).eq('user_id', a.userId);
    toast(error ? 'Token se nepodařilo zrušit.' : 'Token byl zrušen.');
    await load(true);
  }

  /* ---------- Promitnuti ---------- */
  function prepare(st) {
    const a = api();
    if (a && S.uid !== a.userId) restore(a.userId);
    if (!a && S.uid) forget();
    const exams = data().EXAM_SCHEDULE;
    if (!S.uid) {
      if (exams.some((e) => String(e.id).startsWith('calx-'))) exams.splice(0, exams.length, ...defaultExams);
      S.kept = []; S.plan = {}; S.subjects = []; S.goalCount = 0;
      return;
    }
    if (S.cloudReady !== S.uid) return;
    const t = today();
    if (st.link && st.link.uid && st.link.uid !== S.uid) delete st.link;
    const before = JSON.stringify([st.dailyReviews, st.planner, st.goals2027, st.areas, st.energy, st.sleepHours, st.anatomyCardsDone, st.link]);
    C.linkState(st).uid = S.uid;
    S.kept = C.projectReviews(st, S.days);
    const calOn = Boolean(S.sources.calendar && S.sources.calendar.last_sync_at);
    S.plan = C.projectPlan(st, S.days, S.events, t, calOn);
    S.subjects = C.projectAnki(st, S.decks);
    S.goalCount = C.projectGoals(st, S.days, t);
    const list = calOn ? C.examItems(S.events, t) : defaultExams;
    exams.splice(0, exams.length, ...list);
    const after = JSON.stringify([st.dailyReviews, st.planner, st.goals2027, st.areas, st.energy, st.sleepHours, st.anatomyCardsDone, st.link]);
    if (before !== after && S.status === 'ready' && S.cloudReady === S.uid) data().save();
  }

  function suggestions(st, list) {
    if (!S.uid) return list;
    const boost = S.plan && S.plan.boost;
    const low = S.plan && S.plan.energy && S.plan.energy.level === 1;
    if (!boost && !low) return list;
    const all = [];
    (st.areas || []).forEach((ar) => (ar.skills || []).forEach((sk) => {
      if (sk.mastery <= 1) all.push({ type: 'skill', areaId: ar.id, areaLabel: ar.label, id: sk.id, text: sk.text, mastery: sk.mastery });
    }));
    const study = (s) => s.areaId === 'anatomie' || s.areaId === 'medicina' || String(s.id).startsWith('anki-');
    const examWords = boost ? C.fold(boost.exam.title).split(/\W+/).filter((w) => w.length > 4) : [];
    const score = (s) => {
      let v = s.mastery === 0 ? 1 : 0;
      if (boost && study(s)) v += 5;
      if (examWords.some((w) => C.fold(s.text + ' ' + s.areaLabel).includes(w.slice(0, 5)))) v += 3;
      if (low && s.mastery === 1) v += 2;
      return v;
    };
    return all.map((s, i) => ({ s, i })).sort((x, y) => score(y.s) - score(x.s) || x.i - y.i).slice(0, 3).map((x) => x.s);
  }

  function weights(list) {
    if (!S.uid) return list;
    const a = root.KcalApp;
    const map = {};
    (a && a.weights ? a.weights() : []).forEach((w) => { map[w.logged_on] = Number(w.kg); });
    let any = false;
    Object.values(S.days).forEach((d) => { if (d.fields.vaha && map[d.day] == null) { map[d.day] = d.fields.vaha.value; any = true; } });
    if (!any) return list;
    const out = Object.keys(map).sort().slice(-7).map((k) => map[k]);
    return out.length >= 2 ? out : list;
  }

  /* ---------- Ulozeni review ---------- */
  function wrapSave() {
    const d = data();
    if (!d || d.saveDailyReview.linkWrapped) return;
    const orig = d.saveDailyReview;
    const wrapped = (day, entry) => {
      if (!S.uid || S.status === 'missing') return orig(day, entry);
      const base = S.draftDay === day ? S.baseline : null;
      const edits = C.manualEdits(base || {}, entry, S.draftDay === day ? S.touched : {});
      const fields = (S.days[day] && S.days[day].fields) || {};
      edits.forEach((e) => {
        const cur = fields[e.field];
        record(day, e.field, e.value, cur ? cur.value : null);
      });
      const st = d.state;
      const l = C.linkState(st);
      const clean = Object.assign({ datum: day }, entry);
      const ap = l.applied[day] || (l.applied[day] = {});
      const keptHere = S.kept.filter((k) => k.day === day).map((k) => k.field);
      C.REVIEW_FIELDS.forEach((f) => {
        if (keptHere.includes(f) && !edits.some((e) => e.field === f)) return;
        if (clean[f] !== undefined) ap[f] = clean[f];
      });
      commit();
      const saved = orig(day, clean);
      S.baseline = Object.assign({}, entry);
      S.touched = {};
      return saved;
    };
    wrapped.linkWrapped = true;
    d.saveDailyReview = wrapped;
  }

  /* ---------- Obrazovka Propojeni ---------- */
  function statusOf(src) {
    if (!S.uid) return C.sourceStatus({});
    if (S.status === 'missing') return C.sourceStatus({});
    if (S.status === 'error') return C.sourceStatus({ error: S.error, lastSync: S.sources[src] && S.sources[src].last_sync_at });
    const s = S.sources[src] || {};
    const failed = s.last_error && (!s.last_sync_at || Date.parse(s.last_error_at || 0) >= Date.parse(s.last_sync_at));
    const prepared = S.tokens.some((t) => t.scope === src);
    let detail = '';
    const dt = s.detail || {};
    if (src === 'obsidian') detail = dt.legacy ? 'Starší verze pluginu, jen čtení.' : dt.writeback ? 'Obousměrně' : 'Jen čtení z Obsidianu';
    if (src === 'calendar' && dt.events != null) detail = dt.events + ' událostí na 90 dní';
    if (src === 'anki' && dt.decks != null) detail = dt.decks + ' balíčků';
    if (src === 'health' && dt.fields) detail = dt.fields.map((f) => C.FIELDS[f] ? C.FIELDS[f].label : f).join(', ');
    return C.sourceStatus({ lastSync: s.last_sync_at, error: failed ? s.last_error : '', prepared, detail, staleHours: src === 'calendar' ? 24 : 0 });
  }
  function goalsStatus() {
    if (!S.uid) return C.sourceStatus({});
    let last = null;
    Object.values(S.obs).forEach((o) => { if (C.GOAL_FIELDS.includes(o.field) && (!last || o.at > last)) last = o.at; });
    if (!S.goalCount || !last) return C.sourceStatus({ prepared: false });
    return C.sourceStatus({ lastSync: last, detail: 'Napojených cílů: ' + S.goalCount });
  }
  const endpoint = () => ((root.KCAL_SUPABASE && root.KCAL_SUPABASE.url) || '') + '/functions/v1/link-ingest';

  function tokenBlock(scope) {
    if (!S.uid || S.status !== 'ready') return '';
    const list = S.tokens.filter((t) => t.scope === scope);
    const fresh = S.newToken && S.newToken.scope === scope ? S.newToken.token : '';
    return `
      ${fresh ? `<div class="lk-token"><div class="os-micro">Token se zobrazí jen teď</div><code>${esc(fresh)}</code>
        <div class="os-row"><button type="button" class="os-btn sm primary" data-lk="copy-token">Kopírovat token</button><button type="button" class="os-btn sm" data-lk="hide-token">Skrýt</button></div></div>` : ''}
      ${list.map((t) => `<div class="lk-line"><span class="os-meta">Token z ${esc(when(t.created_at))} · použit ${esc(when(t.last_used_at))}</span><button type="button" class="os-btn sm" data-lk="revoke" data-id="${esc(t.id)}">Zrušit</button></div>`).join('')}
      <div class="os-row"><button type="button" class="os-btn sm primary" data-lk="token" data-scope="${scope}">Vytvořit token</button></div>`;
  }

  function card(id, title, desc, stt, body, help) {
    return `<div class="os-card lk-card" data-lk-source="${id}" data-lk-state="${stt.state}">
      <div class="os-card-head"><div><h3 class="os-h2">${esc(title)}</h3><div class="os-meta">${esc(desc)}</div></div>
      <span class="lk-pill lk-${stt.state}">${esc(stt.label)}</span></div>
      <div class="os-meta lk-sync">Poslední synchronizace: ${esc(when(stt.at))}</div>
      ${stt.detail ? `<div class="os-meta lk-detail">${esc(stt.detail)}</div>` : ''}
      ${body || ''}
      ${help ? `<details class="lk-help"><summary>Jak nastavit</summary>${help}</details>` : ''}
    </div>`;
  }

  function render(st) {
    const ready = S.uid && S.status === 'ready';
    const conf = C.conflicts(S.days);
    const cal = statusOf('calendar');
    const calOn = Boolean(S.sources.calendar);
    const l = st.link || {};
    const goals = (st.goals2027 || []).filter((g) => C.guessGoalFields(g).length || (l.goals && l.goals[g.id]));
    const latest = (f) => { const k = Object.keys(S.days).filter((d) => S.days[d].fields[f]).sort().pop(); return k ? S.days[k].fields[f].value : null; };
    return `<div class="os-stack lk-screen">
      <div class="os-card">
        <div class="os-card-head"><div><span class="os-micro">JEDEN SYSTÉM</span><h3 class="os-h2">Propojení</h3></div>
        ${S.uid ? '<button type="button" class="os-btn sm" data-lk="reload">Obnovit</button>' : ''}</div>
        <p class="os-meta">Každou věc zapíšete jednou a použije se v review, plánu dne, stromu i cílech. Vaše ruční úprava má vždy přednost před automatickou hodnotou.</p>
        ${!S.uid ? '<p class="lk-note">Pro propojení se nejdřív přihlaste ke svému účtu.</p>' : ''}
        ${S.error ? `<p class="lk-note">${esc(S.error)}</p>` : ''}
      </div>
      ${conf.length || S.kept.length ? `<div class="os-card lk-conflicts"><div class="os-card-head"><h3 class="os-h2">Rozhodněte, co platí</h3><span class="os-badge">${conf.length + S.kept.length}</span></div>
        ${conf.slice(0, 20).map((c) => `<div class="lk-conf"><div class="lk-conf-t">${esc(C.czDate(c.day))} · ${esc(C.FIELDS[c.field].label)}</div><div class="os-row">
          ${c.options.map((o) => `<button type="button" class="os-btn sm" data-lk="resolve" data-day="${c.day}" data-field="${c.field}" data-src="${o.source}">${esc(C.SOURCE_LABELS[o.source])}: ${esc(fmt(o.value).slice(0, 40))}</button>`).join('')}</div></div>`).join('')}
        ${S.kept.slice(0, 20).map((k) => `<div class="lk-conf"><div class="lk-conf-t">${esc(C.czDate(k.day))} · ${esc(C.FIELDS[k.field].label)}</div><div class="os-row">
          <button type="button" class="os-btn sm" data-lk="keep" data-day="${k.day}" data-field="${k.field}">Ponechat: ${esc(fmt(k.current).slice(0, 40))}</button>
          <button type="button" class="os-btn sm" data-lk="take" data-day="${k.day}" data-field="${k.field}">${esc(C.SOURCE_LABELS[k.source])}: ${esc(fmt(k.incoming).slice(0, 40))}</button></div></div>`).join('')}
      </div>` : ''}
      <div class="os-grid-equal">
        ${card('obsidian', 'Obsidian', 'Denní review oběma směry', statusOf('obsidian'), '',
          '<ol><li>Zkopírujte obsah složky obsidian-plugin/bundle do .obsidian/plugins/prokop-sync ve svém vaultu.</li><li>V nastavení pluginu Prokop Sync se přihlaste.</li><li>Zapněte „Zapisovat úpravy z aplikace do poznámek“.</li></ol>')}
        ${card('calendar', 'Google Kalendář', 'Zkoušky a plán dne automaticky', cal,
          ready ? (calOn ? '<div class="os-row"><button type="button" class="os-btn sm primary" data-lk="cal-refresh">Načíst teď</button><button type="button" class="os-btn sm" data-lk="cal-off">Odpojit</button></div>'
            : '<div class="lk-form"><input class="os-input" id="lk-cal-url" type="password" autocomplete="off" placeholder="Tajná adresa ve formátu iCal" /><button type="button" class="os-btn sm primary" data-lk="cal-on">Připojit</button></div>') : '',
          '<ol><li>V Google Kalendáři na webu otevřete nastavení svého kalendáře.</li><li>Zkopírujte „Tajná adresa ve formátu iCal“.</li><li>Vložte ji sem. Uloží se jen na serveru.</li></ol>')}
        ${card('anki', 'Anki', 'Počty karet a pokrok podle předmětů', statusOf('anki'), tokenBlock('anki'),
          '<ol><li>Vytvořte token.</li><li>Na počítači s Windows spusťte integrations/anki-sync.ps1 s přepínačem -Setup a vložte token.</li><li>Anki musí být otevřené. Opakování z iPadu se objeví až po synchronizaci přes AnkiWeb do počítače.</li></ol>')}
        ${card('health', 'Apple Zdraví', 'Kroky, spánek a váha', statusOf('health'),
          (latest('vaha') != null ? `<div class="os-meta">Poslední váha: ${esc(fmt(latest('vaha')))} kg</div>` : '') + tokenBlock('health'),
          `<ol><li>Vytvořte token.</li><li>V aplikaci Zkratky na iPhonu sestavte zkratku podle integrations/README.md.</li><li>Adresa pro odeslání: <code>${esc(endpoint())}</code></li></ol><p>Web nemůže číst Zdraví přímo. Data přijdou jen tehdy, když zkratka proběhne.</p>`)}
        ${card('goals', 'Cíle', 'Běh, čtení, malování a psaní z denních záznamů', goalsStatus(),
          ready ? goals.map((g) => { const on = Boolean(l.goals && l.goals[g.id]); return `<div class="lk-line"><span class="os-meta">${esc(g.title)}</span><button type="button" class="os-btn sm ${on ? 'primary' : ''}" data-lk="goal" data-id="${esc(g.id)}">${on ? 'Napojeno' : 'Napojit'}</button></div>`; }).join('') : '',
          '<p>Zapisujte aktivity v Denním review nebo v Obsidianu do polí beh, cteni, malovani a psani.</p>')}
      </div>
    </div>`;
  }

  /* ---------- Doplneni ostatnich obrazovek ---------- */
  const html = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };

  function enhanceReview(el, ui, st) {
    const note = el.querySelector('#os-rev-note');
    const draft = ui.reviewDraft;
    if (!draft) return;
    if (S.draftDay !== draft.datum || S.draftRef !== draft) {
      S.draftDay = draft.datum; S.draftRef = draft; S.touched = {};
      S.baseline = Object.assign({}, draft);
    }
    const fields = (S.days[draft.datum] && S.days[draft.datum].fields) || {};
    if (!note) return;
    const keys = Object.keys(fields).filter((f) => C.REVIEW_FIELDS.includes(f));
    const info = keys.length ? keys.map((f) => `<span class="os-badge">${esc(C.FIELDS[f].label)}: ${esc(C.SOURCE_LABELS[fields[f].source])}</span>`).join('') : '<span class="os-meta">Pro tento den zatím nejsou žádná propojená data. Uloží se jen pole, která změníte.</span>';
    const box = html(`<div class="lk-review"><div class="os-micro">Zdroje hodnot</div><div class="os-row lk-badges">${info}</div>
      <div class="os-micro">Aktivity pro cíle</div><div class="lk-acts">${C.GOAL_FIELDS.map((f) => `<label><span class="os-meta">${esc(C.FIELDS[f].label)}</span><input class="os-input" type="text" inputmode="decimal" data-lk-act="${f}" value="${esc(fields[f] ? fmt(fields[f].value) : '')}" /></label>`).join('')}</div>
      <button type="button" class="os-btn sm" data-lk="acts" data-day="${draft.datum}">Uložit aktivity</button></div>`);
    const field = note.closest('.os-form-field');
    field.parentNode.insertBefore(box, field);
  }

  function enhancePlan(el) {
    const stack = el.querySelector('.os-wrap > .os-stack');
    if (!stack) return;
    const p = S.plan || {};
    const bits = [];
    if (p.energy) bits.push('Doporučená energie ' + p.energy.energy + ' % (' + p.energy.reason + ')' + (p.manualEnergy ? '. Dnes platí vaše ruční nastavení.' : '.'));
    if (p.boost) bits.push('Studium má přednost: ' + p.boost.exam.title + (p.boost.days === 0 ? ' je dnes.' : ' za ' + p.boost.days + ' d.'));
    if (!bits.length) return;
    const box = html(`<div class="os-card lk-plan"><span class="os-micro">PODLE VAŠICH DAT</span>${bits.map((b) => `<div class="lk-plan-t">${esc(b)}</div>`).join('')}
      ${p.manualEnergy && p.energy ? '<button type="button" class="os-btn sm" data-lk="energy-auto">Použít doporučení</button>' : ''}</div>`);
    stack.insertBefore(box, stack.children[1] || null);
  }

  function enhanceStudy(el, st) {
    if (!S.subjects.length) return;
    const wrap = el.querySelector('.os-wrap');
    const box = html(`<div class="os-card lk-anki"><div class="os-card-head"><div><span class="os-micro">ANKI</span><h3 class="os-h2">Pokrok podle předmětů</h3></div></div>
      ${S.subjects.map((s) => { const lv = data().ANKI_LEVELS[C.masteryLevel(s.mastery)]; return `<div class="os-goal-item lk-subj"><div class="lk-line"><span><span class="os-anki-dot os-anki-${lv.key}"></span> <strong>${esc(s.subject)}</strong></span><span class="os-meta">${s.mastery} %</span></div>
        <div class="os-goal-track"><div class="os-goal-fill" style="width:${s.mastery}%"></div></div>
        <div class="os-meta">${s.total} karet · nové ${s.new} · naučené ${s.mature} · k opakování ${s.due} · dnes ${s.reviewed}</div></div>`; }).join('')}</div>`);
    const grid = wrap.querySelector(':scope > .os-grid-equal');
    wrap.insertBefore(box, grid || null);
    const anat = S.subjects.find((s) => C.fold(s.subject).includes('anatom'));
    const badge = el.querySelector('.os-grid-equal .os-card-head .os-badge');
    if (anat && badge && st.link && st.link.anatApplied === st.anatomyCardsDone) badge.textContent = (anat.total - anat.new) + ' / ' + anat.total + ' karet';
  }

  function enhanceHome(el, st) {
    const l = st.link || {};
    el.querySelectorAll('[data-os-goal-step]').forEach((b) => {
      const link = l.goals && l.goals[b.dataset.osGoalStep];
      if (!link) return;
      const item = b.closest('.os-goal-item');
      item.appendChild(html(`<div class="os-meta lk-goal">Z denních záznamů: ${esc(link.fields.map((f) => C.FIELDS[f].label).join(', '))}</div>`));
      b.dataset.lkGoal = b.dataset.osGoalStep;
    });
    const area = (st.areas || []).find((a) => a.id === st.selectedArea) || (st.areas || [])[0];
    const mine = S.subjects.filter((s) => area && C.areaForDeck(s.subject, st.areas) === area.id);
    const chip = el.querySelector('[data-os-cycle-skill]');
    if (mine.length && chip) {
      const host = chip.closest('.os-card');
      host.appendChild(html(`<div class="os-meta lk-tree">Anki: ${mine.map((s) => esc(s.subject) + ' ' + s.mastery + ' %').join(' · ')}</div>`));
    }
  }

  function enhance(el, ui) {
    const st = data().state;
    bind(el);
    if (st.section === 'propojeni') { void load(false); return; }
    if (!S.uid || S.status === 'missing') return;
    const d = ui.reviewDraft;
    if (d && (S.draftDay !== d.datum || S.draftRef !== d)) { S.draftDay = d.datum; S.draftRef = d; S.touched = {}; S.baseline = Object.assign({}, d); }
    if (st.section === 'review') enhanceReview(el, ui, st);
    else if (st.section === 'dnes') enhancePlan(el);
    else if (st.section === 'studium') enhanceStudy(el, st);
    else if (!st.section || st.section === 'home') enhanceHome(el, st);
  }

  /* Pred vykreslenim doplni do rozpracovaneho review nove hodnoty, pokud je uzivatel nemenil. */
  function beforeRender(st, ui) {
    prepare(st);
    const d = ui.reviewDraft;
    if (!S.uid || !d || S.draftRef !== d) return;
    const fields = (S.days[d.datum] && S.days[d.datum].fields) || {};
    C.REVIEW_FIELDS.forEach((f) => {
      if (!fields[f] || S.touched[f]) return;
      if (S.kept.some((k) => k.day === d.datum && k.field === f)) return;
      if (C.normalize(f, d[f]) === C.normalize(f, S.baseline[f])) { d[f] = fields[f].value; S.baseline[f] = d[f]; }
    });
  }

  /* Novy rozpracovany den dostane propojene hodnoty misto vychozich. */
  function draftCreated(draft) {
    if (!S.uid || !draft) return draft;
    const fields = (S.days[draft.datum] && S.days[draft.datum].fields) || {};
    const defs = { spanek: 8, nalada: 7, energie: 7, stres: 4 };
    C.REVIEW_FIELDS.forEach((f) => {
      if (fields[f] && !S.kept.some((k) => k.day === draft.datum && k.field === f)) draft[f] = fields[f].value;
      else if (draft[f] == null && defs[f] != null) draft[f] = defs[f];
    });
    return draft;
  }

  function bind(el) {
    if (el.dataset.lkBound) return;
    el.dataset.lkBound = '1';
    el.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-os-rev-scale],[data-os-rev-bool],[data-os-rev-sleep],[data-os-rev-steps]');
      if (t) {
        const f = t.dataset.osRevScale ? t.dataset.osRevScale.split(':')[0] : t.dataset.osRevBool ? t.dataset.osRevBool.split(':')[0] : t.dataset.osRevSleep ? 'spanek' : 'kroky';
        S.touched[f] = true;
      }
      if (ev.target.closest('[data-os-energy],[data-os-energy-lvl]') && S.uid) C.linkState(data().state).plan.manualEnergyDay = today();
      const g = ev.target.closest('[data-lk-goal]');
      if (g) { ev.stopPropagation(); ev.preventDefault(); onAction({ dataset: { lk: 'goal-step', id: g.dataset.lkGoal } }, el); return; }
      const b = ev.target.closest('[data-lk]');
      if (b) onAction(b, el);
    }, true);
    el.addEventListener('input', (ev) => {
      const map = { 'os-rev-kroky': 'kroky', 'os-rev-kcal': 'kcal', 'os-rev-anki-cards': 'ankiCards', 'os-rev-note': 'poznamka' };
      if (map[ev.target.id]) S.touched[map[ev.target.id]] = true;
      if (ev.target.id === 'os-energy-slider' && S.uid) C.linkState(data().state).plan.manualEnergyDay = today();
    }, true);
  }

  function onAction(b, el) {
    const st = data().state;
    const l = C.linkState(st);
    const act = b.dataset.lk;
    const done = () => { data().save(); rerender(); };
    if (act === 'reload') void load(true);
    else if (act === 'token') void createToken(b.dataset.scope);
    else if (act === 'revoke') void revokeToken(b.dataset.id);
    else if (act === 'copy-token' && S.newToken && navigator.clipboard) void navigator.clipboard.writeText(S.newToken.token).then(() => toast('Token zkopírován.'));
    else if (act === 'hide-token') { S.newToken = null; rerender(); }
    else if (act === 'cal-on') {
      const inp = el.querySelector('#lk-cal-url');
      const url = inp.value.trim();
      inp.value = '';
      if (url) { b.disabled = true; void calendar('connect', url).then((ok) => { if (ok) toast('Kalendář je připojený.'); rerender(); }); }
    } else if (act === 'cal-refresh') void calendar('refresh');
    else if (act === 'cal-off') void calendar('disconnect');
    else if (act === 'resolve') {
      const k = b.dataset.day + '|' + b.dataset.field;
      S.res[k] = { source: b.dataset.src, at: nowIso() };
      S.pendingRes = S.pendingRes.filter((x) => x !== k).concat(k);
      commit(); rerender();
    } else if (act === 'keep' || act === 'take') {
      const k = S.kept.find((x) => x.day === b.dataset.day && x.field === b.dataset.field);
      if (!k) return;
      const ap = l.applied[k.day] || (l.applied[k.day] = {});
      if (act === 'keep') { record(k.day, k.field, k.current, k.incoming); ap[k.field] = k.current; commit(); }
      else { st.dailyReviews[k.day][k.field] = k.incoming; ap[k.field] = k.incoming; }
      done();
    } else if (act === 'goal') {
      const g = st.goals2027.find((x) => x.id === b.dataset.id);
      if (!g) return;
      if (l.goals[g.id]) { delete l.goals[g.id]; l.goalsOff[g.id] = true; }
      else { delete l.goalsOff[g.id]; l.goals[g.id] = C.linkGoal(g, C.guessGoalFields(g), S.days, today()); }
      done();
    } else if (act === 'goal-step') {
      const g = st.goals2027.find((x) => x.id === b.dataset.id);
      const link = g && l.goals[g.id];
      if (!link) return;
      const f = link.fields[0];
      const cur = C.val(S.days, today(), f);
      record(today(), f, (cur || 0) + (Number(g.step) || 1), cur);
      commit(); rerender();
    } else if (act === 'acts') {
      const day = b.dataset.day;
      el.querySelectorAll('[data-lk-act]').forEach((i) => {
        const f = i.dataset.lkAct;
        const v = C.normalize(f, i.value);
        const cur = C.val(S.days, day, f);
        if (v != null && v !== cur) record(day, f, v, cur);
      });
      commit(); toast('Aktivity uloženy.'); rerender();
    } else if (act === 'energy-auto') {
      l.plan.manualEnergyDay = null; l.plan.energy = null; done();
    }
  }

  wrapSave();
  document.addEventListener('kcal-ready', () => { void load(false); });
  document.addEventListener('kcal-data', () => { void load(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(false); });
  setInterval(() => { if (!document.hidden) void load(false); }, 5 * 60000);
  setTimeout(() => { void load(false); }, 1500);

  function calendarEvents() {
    const a = api();
    if (!a || !S.uid || S.uid !== a.userId) return [];
    if (!(S.sources.calendar && S.sources.calendar.last_sync_at)) return [];
    return S.events.slice();
  }
  root.OS2027Link = { render, enhance, beforeRender, draftCreated, suggestions, weights, load, calendarEvents };
})(window);
