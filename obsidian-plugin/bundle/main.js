(function () {
  var __mods = {}, __cache = {};
  __mods['./parse.js'] = function (module, exports, require) {
/* Čtení frontmatteru denní poznámky. Desetinná čárka není platné YAML číslo,
   proto se pole čtou jako text. spanek je desetinné hodiny: „9,5“ i „9.5“
   znamenají 9,5 h (9 h 30 min). „9,30“ je 9,3 h, ne 9 h 30 min. */

function stripComment(raw) {
  let quote = null;
  const text = String(raw ?? '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') return text.slice(0, i).trim();
  }
  return text.trim();
}

function unquote(raw) {
  const text = String(raw ?? '').trim();
  if (text.length >= 2) {
    const a = text[0];
    const b = text[text.length - 1];
    if ((a === '"' && b === '"') || (a === "'" && b === "'")) return text.slice(1, -1);
  }
  return text;
}

function parseFrontmatter(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  if (!src.startsWith('---')) return null;
  const end = src.indexOf('\n---', 3);
  if (end < 0) return null;
  const block = src.slice(src.indexOf('\n') + 1, end);
  const out = {};
  block.split(/\r?\n/).forEach((line) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const match = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!match) return;
    out[match[1]] = unquote(stripComment(match[2]));
  });
  return out;
}

function parseDecimal(raw) {
  if (raw == null) return null;
  const text = unquote(raw).trim().replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/** Desetinné hodiny. 9,5 a 9.5 → 9.5. Mimo 0–24 vrací null. */
function parseSleepHours(raw) {
  const n = parseDecimal(raw);
  if (n == null || n < 0 || n > 24) return null;
  return Math.round(n * 100) / 100;
}

function parseScale(raw) {
  const n = parseDecimal(raw);
  if (n == null) return null;
  const i = Math.round(n);
  if (i < 1 || i > 10) return null;
  return i;
}

function parseSteps(raw) {
  const n = parseDecimal(raw);
  if (n == null || n < 0 || n > 200000) return null;
  return Math.round(n);
}

function parseFlag(raw) {
  const text = unquote(raw).trim().toLowerCase();
  if (text === '1' || text === 'true' || text === 'ano') return 1;
  if (text === '0' || text === 'false' || text === 'ne') return 0;
  return null;
}

function fieldsFromFrontmatter(fm) {
  const src = fm || {};
  return {
    sleep_hours: parseSleepHours(src.spanek),
    energy: parseScale(src.energie),
    mood: parseScale(src.nalada),
    stress: parseScale(src.stres),
    trained_manual: parseFlag(src.trenink),
    steps: parseSteps(src.kroky),
  };
}

const api = {
  stripComment,
  unquote,
  parseFrontmatter,
  parseDecimal,
  parseSleepHours,
  parseScale,
  parseSteps,
  parseFlag,
  fieldsFromFrontmatter,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;

  };
  __mods['./review-sync.js'] = function (module, exports, require) {
/* Obousmerna synchronizace denniho review. Ciste funkce bez zavislosti na Obsidianu. */
const parse = require('./parse.js');

const NUM = {
  spanek: [0, 24, 2], nalada: [1, 10, 0], energie: [1, 10, 0], stres: [1, 10, 0],
  kroky: [0, 200000, 0], kcal: [0, 20000, 0], ankiCards: [0, 20000, 0], vaha: [20, 400, 1],
  beh: [0, 300, 2], cteni: [0, 3000, 0], malovani: [0, 100, 0], psani: [0, 100, 0],
};
const FLAGS = ['trenink', 'trava'];
const CORE_KEYS = ['spanek', 'trenink', 'trava', 'nalada', 'energie', 'stres', 'kroky', 'kcal', 'anki'];
const EXTRA_KEYS = ['beh', 'cteni', 'malovani', 'psani', 'vaha'];
const NOTE_HEAD = /^##\s+(?:📝\s*)?Poznámka ke dni\s*$/i;

function normalize(field, raw) {
  if (raw == null) return null;
  if (field === 'poznamka') {
    const t = String(raw).replace(/\r\n/g, '\n').trim();
    return t ? t.slice(0, 4000) : null;
  }
  if (FLAGS.includes(field) || field === 'anki') {
    let b = null;
    if (typeof raw === 'boolean') b = raw;
    else {
      const t = String(raw).trim().toLowerCase();
      if (t === '1' || t === 'true' || t === 'ano') b = true;
      else if (t === '0' || t === 'false' || t === 'ne') b = false;
    }
    if (b == null) return null;
    return field === 'anki' ? b : (b ? 1 : 0);
  }
  const r = NUM[field];
  if (!r) return null;
  const n = typeof raw === 'number' ? raw : parse.parseDecimal(raw);
  if (n == null || !Number.isFinite(n) || n < r[0] || n > r[1]) return null;
  const k = Math.pow(10, r[2]);
  return Math.round(n * k) / k;
}

function splitNote(text) {
  const src = String(text || '');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  if (lines[0].replace(/^\uFEFF/, '') !== '---') return null;
  const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (end < 0) return null;
  return { lines, end, eol };
}

function noteRange(lines, from) {
  const h = lines.findIndex((l, i) => i > from && NOTE_HEAD.test(l));
  if (h < 0) return null;
  let e = h + 1;
  while (e < lines.length && !/^#{1,6}\s/.test(lines[e])) e++;
  return { h, e };
}

function readReview(text) {
  const s = splitNote(text);
  if (!s) return null;
  const fm = parse.parseFrontmatter(text) || {};
  const out = {};
  CORE_KEYS.concat(EXTRA_KEYS).forEach((k) => {
    if (k === 'anki') return;
    const v = normalize(k, fm[k]);
    if (v != null) out[k] = v;
  });
  if (fm.anki != null && fm.anki !== '') {
    const raw = String(fm.anki).trim();
    const m = raw.match(/^(true|false|ano|ne)\b(?:\s*\((\d+))?/i);
    if (m) {
      out.anki = normalize('anki', m[1]);
      if (m[2]) { const c = normalize('ankiCards', m[2]); if (c != null) out.ankiCards = c; }
    } else {
      const c = normalize('ankiCards', raw);
      if (c != null) { out.anki = c > 0; if (c > 1) out.ankiCards = c; }
    }
  }
  const r = noteRange(s.lines, s.end);
  if (r) {
    const n = normalize('poznamka', s.lines.slice(r.h + 1, r.e).join('\n'));
    if (n != null) out.poznamka = n;
  }
  return out;
}

function formatValue(field, value, prevRaw) {
  if (field === 'anki') return value ? 'true' : 'false';
  const t = String(value);
  const prev = String(prevRaw || '');
  if (field === 'spanek' || prev.includes(',')) return t.replace('.', ',');
  return t;
}

/* Zapise jen zadana pole. Ostatni radky zustavaji beze zmeny. */
function writeReview(text, changes) {
  const s = splitNote(text);
  if (!s) return { text, written: [], skipped: Object.keys(changes) };
  const lines = s.lines.slice();
  let end = s.end;
  const written = [];
  const skipped = [];
  const current = readReview(text) || {};
  const fields = Object.assign({}, changes);
  if ('ankiCards' in fields) {
    const on = 'anki' in fields ? fields.anki : (current.anki != null ? current.anki : true);
    fields.anki = on;
  }
  Object.keys(fields).forEach((f) => {
    if (f === 'ankiCards' || f === 'poznamka') return;
    if (!CORE_KEYS.includes(f) && !EXTRA_KEYS.includes(f)) { skipped.push(f); return; }
    const value = normalize(f, fields[f]);
    if (value == null) { skipped.push(f); return; }
    const re = new RegExp('^' + f + '\\s*:');
    const idx = lines.findIndex((l, i) => i > 0 && i < end && re.test(l));
    let formatted;
    if (idx >= 0) {
      const line = lines[idx];
      const colon = line.indexOf(':');
      const rest = line.slice(colon + 1);
      const rawVal = parse.stripComment(rest);
      const next = lines[idx + 1] || '';
      if (/^[|>[{&*!]/.test(rawVal) || (!rawVal && idx + 1 < end && /^\s+\S|^-\s/.test(next))) { skipped.push(f); return; }
      formatted = formatValue(f, value, rawVal);
      if (f === 'anki' && value) {
        const cards = 'ankiCards' in fields ? normalize('ankiCards', fields.ankiCards) : current.ankiCards;
        if (cards) formatted = 'true (' + cards + ' karet)';
      }
      const quoted = /^(['"]).*\1$/.test(rawVal) ? rawVal[0] : '';
      const commentAt = rawVal ? rest.indexOf(rawVal) + rawVal.length : -1;
      const tail = commentAt >= 0 ? rest.slice(commentAt) : (rest.includes('#') ? ' ' + rest.trim() : '');
      lines[idx] = line.slice(0, colon + 1) + ' ' + quoted + formatted + quoted + tail;
    } else {
      formatted = formatValue(f, value, '');
      if (f === 'anki' && value && 'ankiCards' in fields && normalize('ankiCards', fields.ankiCards)) {
        formatted = 'true (' + normalize('ankiCards', fields.ankiCards) + ' karet)';
      }
      lines.splice(end, 0, f + ': ' + formatted);
      end++;
    }
    written.push(f);
    if (f === 'anki' && 'ankiCards' in fields) written.push('ankiCards');
  });
  if ('poznamka' in fields) {
    const v = normalize('poznamka', fields.poznamka);
    const r = noteRange(lines, end);
    if (v == null || !r || v.split('\n').some((l) => /^#{1,6}\s/.test(l))) skipped.push('poznamka');
    else {
      const body = lines.slice(r.h + 1, r.e);
      let lead = 0;
      while (lead < body.length && !body[lead].trim()) lead++;
      let trail = 0;
      while (trail < body.length - lead && !body[body.length - 1 - trail].trim()) trail++;
      const empty = lead === body.length;
      const before = empty ? [] : body.slice(0, lead);
      const after = empty ? body.slice(0) : body.slice(body.length - trail);
      lines.splice(r.h + 1, body.length, ...before, ...v.split('\n'), ...after);
      written.push('poznamka');
    }
  }
  return { text: written.length ? lines.join(s.eol) : text, written, skipped };
}

const ms = (t) => { const v = Date.parse(t || ''); return Number.isFinite(v) ? v : 0; };
const MANUAL = ['app', 'obsidian'];
const AUTO_ORDER = { health: 0, anki: 0 };

/* Stejna pravidla jako os2027/os2027-link-core.js (resolveField). */
function resolve(field, list, resolution) {
  const manual = list.filter((o) => MANUAL.includes(o.source)).sort((a, b) => ms(a.at) - ms(b.at) || a.source.localeCompare(b.source));
  if (manual.length === 1) return { value: manual[0].value, source: manual[0].source, conflict: false };
  if (manual.length > 1) {
    const older = manual[manual.length - 2];
    const newer = manual[manual.length - 1];
    const pick = (o, c) => ({ value: o.value, source: o.source, conflict: Boolean(c) });
    if (older.value === newer.value) return pick(newer);
    if (newer.base != null && newer.base === older.value) return pick(newer);
    if (resolution) {
      const chosen = manual.find((o) => o.source === resolution.source);
      const other = manual.find((o) => o.source !== resolution.source);
      if (chosen && other && ms(other.at) <= ms(resolution.at)) return pick(chosen);
    }
    return pick(older, true);
  }
  const auto = list.filter((o) => o.source in AUTO_ORDER).sort((a, b) => ms(b.at) - ms(a.at));
  return auto.length ? { value: auto[0].value, source: auto[0].source, conflict: false } : null;
}

/* Co poslat z poznamky nahoru. seen = hodnoty naposledy videne v teto poznamce. */
function outgoing(day, values, seen, remote, at) {
  const rows = [];
  Object.keys(values).forEach((f) => {
    const v = values[f];
    const prev = seen ? seen[f] : undefined;
    if (prev !== undefined && prev === v) return;
    const mine = remote.find((o) => o.field === f && o.source === 'obsidian');
    if (mine && mine.value === v) return;
    let base = prev !== undefined ? prev : null;
    if (base == null && mine) base = mine.value;
    rows.push({ day, field: f, source: 'obsidian', value: v, base_value: base, observed_at: at });
  });
  return rows;
}

/* Co zapsat zpet do poznamky. Prepisuje jen pole, ktere se v poznamce od posledni synchronizace nezmenilo. */
function incoming(values, seen, remote, resolutions, opts) {
  const o = opts || {};
  const byField = {};
  remote.forEach((r) => { (byField[r.field] || (byField[r.field] = [])).push(r); });
  const changes = {};
  const conflicts = [];
  Object.keys(byField).forEach((f) => {
    const r = resolve(f, byField[f], resolutions && resolutions[f]);
    if (!r) return;
    if (r.conflict) { conflicts.push(f); return; }
    const cur = values[f] == null ? null : values[f];
    if (cur === r.value) return;
    if (r.source === 'obsidian') return;
    if (!MANUAL.includes(r.source)) {
      if (!o.auto) return;
      if (cur != null && !(o.autoWritten && o.autoWritten[f] === cur)) return;
    }
    if (cur != null && seen && seen[f] !== undefined && seen[f] !== cur) { conflicts.push(f); return; }
    if (cur != null && (!seen || seen[f] === undefined)) {
      const mine = byField[f].find((x) => x.source === 'obsidian');
      if (!mine || mine.value !== cur) { conflicts.push(f); return; }
    }
    changes[f] = r.value;
  });
  return { changes, conflicts };
}

module.exports = { normalize, readReview, writeReview, resolve, outgoing, incoming, splitNote };

  };
  __mods['./review-sync-plugin.js'] = function (module, exports, require) {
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

  };
  __mods['./main.js'] = function (module, exports, require) {
/* Prokop Sync - směr Obsidian → appka (sleep_logs).
   Souhrn tréninku zpátky do poznámky je pozdější krok a tady není.
   Do nastavení patří jen veřejný (publishable) klíč, nikdy service-role. */
const { Plugin, PluginSettingTab, Setting, Notice, requestUrl } = require('obsidian');
const parse = require('./parse.js');
const reviewSync = require('./review-sync-plugin.js');

const DEFAULT_SETTINGS = {
  supabaseUrl: 'https://fsbuccsnbwxjxzshfndu.supabase.co',
  publishableKey: 'sb_publishable_KIVx0elWKBlTPR0NroqF2w_tm0oWz9Q',
  email: '',
  refreshToken: '',
  userId: '',
  dailyFolder: '03 Kalendář/Denní poznámky',
};

module.exports = class ProkopSync extends Plugin {
  async onload() {
    await this.loadSettings();
    this.password = '';
    this.accessToken = '';
    this.accessExp = 0;
    this.timers = new Map();
    this.addSettingTab(new ProkopSettingTab(this.app, this));
    this.reviewSync = reviewSync.install(this, require('obsidian'));
    this.addCommand({
      id: 'sync-fitko',
      name: 'Synchronizovat Fitko',
      callback: () => this.syncRecent(true),
    });
    this.registerEvent(this.app.vault.on('modify', (file) => this.onFile(file)));
    this.app.workspace.onLayoutReady(() => {
      void this.syncRecent(false);
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    const data = Object.assign({}, this.settings);
    await this.saveData(data);
  }

  dayFromFile(file) {
    if (!file || file.extension !== 'md') return null;
    if (/conflict/i.test(file.path)) return null;
    const match = file.name.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    if (!match) return null;
    const folder = String(this.settings.dailyFolder || '').replace(/\\/g, '/').replace(/\/$/, '');
    const parent = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '';
    if (parent === folder || parent === '') return match[1];
    return null;
  }

  onFile(file) {
    const day = this.dayFromFile(file);
    if (!day) return;
    clearTimeout(this.timers.get(file.path));
    this.timers.set(file.path, setTimeout(() => {
      void this.syncFile(file, false);
    }, 4000));
  }

  async syncRecent(announce) {
    if (!this.settings.refreshToken && !this.accessToken) {
      if (announce) new Notice('Prokop Sync: nejdřív se přihlas v nastavení.');
      return;
    }
    const folder = String(this.settings.dailyFolder || '').replace(/\\/g, '/').replace(/\/$/, '');
    const files = this.app.vault.getMarkdownFiles().filter((file) => {
      const day = this.dayFromFile(file);
      if (!day) return false;
      const parent = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '';
      if (parent !== folder && parent !== '') return false;
      return day >= daysAgo(120);
    });
    let ok = 0;
    for (const file of files) {
      const done = await this.syncFile(file, announce);
      if (done) ok += 1;
    }
    if (announce) new Notice(`Prokop Sync: odesláno ${ok} dní.`);
  }

  async syncFile(file, announce) {
    const day = this.dayFromFile(file);
    if (!day) return false;
    const text = await this.app.vault.read(file);
    const fm = parse.parseFrontmatter(text);
    if (!fm) return false;
    const fields = parse.fieldsFromFrontmatter(fm);
    try {
      await this.upsertSleep(day, fields, file.stat && file.stat.mtime);
      return true;
    } catch (err) {
      console.error(err);
      if (announce) new Notice('Prokop Sync: ' + (err.message || 'synchronizace selhala'));
      return false;
    }
  }

  async login(email, password) {
    const data = await this.auth({ grant: 'password', email, password });
    this.accessToken = data.access_token;
    this.accessExp = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    this.settings.email = email;
    this.settings.refreshToken = data.refresh_token || '';
    this.settings.userId = (data.user && data.user.id) || jwtSub(data.access_token);
    this.password = '';
    await this.saveSettings();
  }

  async logout() {
    this.accessToken = '';
    this.accessExp = 0;
    this.settings.refreshToken = '';
    this.settings.userId = '';
    await this.saveSettings();
  }

  async access() {
    if (this.accessToken && this.accessExp - 60000 > Date.now()) return this.accessToken;
    if (!this.settings.refreshToken) throw new Error('nejsi přihlášený');
    const data = await this.auth({ grant: 'refresh_token', refresh_token: this.settings.refreshToken });
    this.accessToken = data.access_token;
    this.accessExp = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    if (data.refresh_token) this.settings.refreshToken = data.refresh_token;
    this.settings.userId = this.settings.userId || jwtSub(data.access_token);
    await this.saveSettings();
    return this.accessToken;
  }

  async auth(body) {
    const base = this.settings.supabaseUrl.replace(/\/$/, '');
    const key = this.settings.publishableKey;
    if (!base || !key) throw new Error('chybí adresa nebo veřejný klíč');
    if (/service_role/i.test(key)) throw new Error('service-role klíč do pluginu nepatří');
    const grant = body.grant === 'password' ? 'password' : 'refresh_token';
    const payload = grant === 'password'
      ? { email: body.email, password: body.password }
      : { refresh_token: body.refresh_token };
    const res = await requestUrl({
      url: `${base}/auth/v1/token?grant_type=${grant}`,
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      throw: false,
    });
    const data = res.json || {};
    if (res.status >= 400) throw new Error(data.error_description || data.msg || 'přihlášení selhalo');
    return data;
  }

  async upsertSleep(day, fields, mtime) {
    const token = await this.access();
    const userId = this.settings.userId || jwtSub(token);
    if (!userId) throw new Error('chybí user id');
    const base = this.settings.supabaseUrl.replace(/\/$/, '');
    const row = {
      user_id: userId,
      day,
      sleep_hours: fields.sleep_hours,
      energy: fields.energy,
      mood: fields.mood,
      stress: fields.stress,
      trained_manual: fields.trained_manual,
      steps: fields.steps,
      source: 'obsidian',
      source_mtime: mtime ? new Date(mtime).toISOString() : new Date().toISOString(),
    };
    const res = await requestUrl({
      url: `${base}/rest/v1/sleep_logs?on_conflict=user_id,day`,
      method: 'POST',
      headers: {
        apikey: this.settings.publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
      throw: false,
    });
    if (res.status >= 400) {
      const msg = (res.json && (res.json.message || res.json.error)) || 'zápis sleep_logs selhal';
      throw new Error(msg);
    }
  }
};

class ProkopSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: 'Prokop Sync' });
    containerEl.createEl('p', {
      text: 'Posílá spanek, energii, náladu, stres, kroky a ruční trenink z denní poznámky do sleep_logs. Text poznámky se neposílá. Souhrn tréninku zpátky do poznámky tahle verze nezapisuje.',
    });

    new Setting(containerEl)
      .setName('Složka denních poznámek')
      .setDesc('Vault Prokop na iCloudu. Plugin hledá i YYYY-MM-DD.md v kořeni vaultu.')
      .addText((text) => text
        .setValue(this.plugin.settings.dailyFolder)
        .onChange(async (value) => {
          this.plugin.settings.dailyFolder = value.trim();
          await this.plugin.saveSettings();
        }));

    reviewSync.settings(containerEl, this.plugin, Setting);

    new Setting(containerEl)
      .setName('Adresa Supabase')
      .addText((text) => text
        .setValue(this.plugin.settings.supabaseUrl)
        .onChange(async (value) => {
          this.plugin.settings.supabaseUrl = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Veřejný klíč')
      .setDesc('Stejný publishable klíč jako v config.js. Service-role sem nepatří.')
      .addText((text) => text
        .setValue(this.plugin.settings.publishableKey)
        .onChange(async (value) => {
          this.plugin.settings.publishableKey = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('E-mail')
      .addText((text) => text
        .setValue(this.plugin.settings.email)
        .onChange(async (value) => {
          this.plugin.settings.email = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Heslo')
      .setDesc('Jen pro přihlášení. Do nastavení se neukládá, zůstane jen obnovovací token v tomhle zařízení.')
      .addText((text) => {
        text.inputEl.type = 'password';
        text.setPlaceholder('heslo jako v kcal appce');
        text.onChange((value) => { this.plugin.password = value; });
      });

    new Setting(containerEl)
      .setName(this.plugin.settings.refreshToken ? `Přihlášeno (${this.plugin.settings.email || 'účet'})` : 'Nepřihlášeno')
      .addButton((btn) => btn.setButtonText('Přihlásit').setCta().onClick(async () => {
        try {
          await this.plugin.login(this.plugin.settings.email, this.plugin.password);
          new Notice('Prokop Sync: přihlášeno');
          this.display();
        } catch (err) {
          new Notice(err.message || 'Přihlášení selhalo');
        }
      }))
      .addButton((btn) => btn.setButtonText('Odhlásit').onClick(async () => {
        await this.plugin.logout();
        new Notice('Prokop Sync: odhlášeno');
        this.display();
      }))
      .addButton((btn) => btn.setButtonText('Synchronizovat').onClick(() => this.plugin.syncRecent(true)));
  }
}

function jwtSub(token) {
  try {
    const part = String(token || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = part + '='.repeat((4 - (part.length % 4)) % 4);
    const json = JSON.parse(atob(pad));
    return json.sub || '';
  } catch (err) {
    return '';
  }
}

function daysAgo(count) {
  const date = new Date();
  date.setDate(date.getDate() - count);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

  };
  function __req(name) {
    if (!__mods[name]) return require(name);
    if (!__cache[name]) { var m = { exports: {} }; __cache[name] = m; __mods[name](m, m.exports, __req); }
    return __cache[name].exports;
  }
  module.exports = __req('./main.js');
})();
