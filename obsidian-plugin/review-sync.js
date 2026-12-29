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
