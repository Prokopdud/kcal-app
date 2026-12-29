// Google Kalendar pres tajnou iCal adresu ulozenou jen na serveru.
import { json, sha256, pragueDay, readJson } from './db.mjs';

const TZ = 'Europe/Prague';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (s, b) => json(s, b, CORS);

export function validFeedUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch (_e) { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'calendar.google.com' || u.port || u.username || u.password) return null;
  if (!/^\/calendar\/ical\/[^/]+\/(private-[A-Za-z0-9]+|public)\/basic\.ics$/.test(u.pathname)) return null;
  return u.origin + u.pathname;
}

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const isExam = (t) => /(zkous|zapoc|kolokvi|prijimac|\btest\b|\bexam\b|\bquiz\b|pisemk)/.test(fold(t));

function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return o;
}
function zonedToUtc(y, mo, d, h, mi, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t), tz);
    const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    t += guess - shown;
  }
  return t;
}
function safeTz(tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch (_e) { return TZ; }
}

function parseDt(params, value) {
  const m = String(value).trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const tzid = (params.match(/TZID=([^;:]+)/i) || [])[1];
  return {
    y: +m[1], mo: +m[2], d: +m[3], h: m[4] ? +m[4] : 0, mi: m[5] ? +m[5] : 0,
    allDay: !m[4], tz: m[7] ? 'UTC' : safeTz(tzid ? tzid.replace(/"/g, '') : TZ),
  };
}
const isoOf = (y, mo, d) => new Date(Date.UTC(y, mo - 1, d)).toISOString().slice(0, 10);
function local(dt, y = dt.y, mo = dt.mo, d = dt.d) {
  if (dt.allDay) return { day: isoOf(y, mo, d), time: null };
  const p = parts(new Date(zonedToUtc(y, mo, d, dt.h, dt.mi, dt.tz)), TZ);
  return { day: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute };
}
const keyOf = (l) => l.day + 'T' + (l.time || '');
const unescape = (s) => String(s || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

function occurrences(ev, from, to) {
  const start = ev.start;
  const first = local(start);
  if (!ev.rrule) return [first];
  const r = Object.fromEntries(ev.rrule.split(';').map((x) => x.split('=')));
  const freq = r.FREQ;
  const interval = Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1);
  const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
  const untilDt = r.UNTIL ? parseDt('', r.UNTIL) : null;
  const until = untilDt ? local(untilDt).day : '9999-12-31';
  const base = Date.UTC(start.y, start.mo - 1, start.d);
  const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const out = [];
  let n = 0;
  const emit = (t) => {
    const dd = new Date(t);
    const l = local(start, dd.getUTCFullYear(), dd.getUTCMonth() + 1, dd.getUTCDate());
    if (l.day > until || n >= count) return false;
    n++;
    if (l.day >= from && l.day <= to) out.push(l);
    return l.day <= to;
  };
  for (let i = 0; i < 5000; i++) {
    let batch = [];
    if (freq === 'DAILY') batch = [base + i * interval * 86400000];
    else if (freq === 'WEEKLY') {
      const wd = new Date(base).getUTCDay();
      const monday = base - ((wd + 6) % 7) * 86400000 + i * interval * 7 * 86400000;
      const days = r.BYDAY ? r.BYDAY.split(',').map((x) => WD[x.slice(-2)]).filter((x) => x != null) : [wd];
      batch = days.map((x) => monday + ((x + 6) % 7) * 86400000).sort((a, b) => a - b).filter((t) => t >= base);
    } else if (freq === 'MONTHLY') {
      const t = new Date(Date.UTC(start.y, start.mo - 1 + i * interval, start.d));
      batch = t.getUTCDate() === start.d ? [t.getTime()] : [];
    } else if (freq === 'YEARLY') {
      batch = [Date.UTC(start.y + i * interval, start.mo - 1, start.d)];
    } else return [first];
    for (const t of batch) if (!emit(t)) return out;
    if (i > 0 && !batch.length && freq === 'MONTHLY' && i * interval > 1200) break;
  }
  return out;
}

export function parseCalendar(text, from, to) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events = [];
  let cur = null;
  let depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { ex: new Set() }; depth = 0; continue; }
    if (!cur) continue;
    if (line === 'END:VEVENT') { if (cur.start && cur.uid) events.push(cur); cur = null; continue; }
    if (line.startsWith('BEGIN:')) { depth++; continue; }
    if (line.startsWith('END:')) { depth--; continue; }
    if (depth) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i);
    const val = line.slice(i + 1);
    const name = head.split(';')[0].toUpperCase();
    if (name === 'UID') cur.uid = val.trim();
    else if (name === 'SUMMARY') cur.title = unescape(val);
    else if (name === 'DTSTART') cur.start = parseDt(head, val);
    else if (name === 'RRULE') cur.rrule = val.trim();
    else if (name === 'STATUS') cur.status = val.trim().toUpperCase();
    else if (name === 'RECURRENCE-ID') { const d = parseDt(head, val); if (d) cur.rid = keyOf(local(d)); }
    else if (name === 'EXDATE') val.split(',').forEach((v) => { const d = parseDt(head, v); if (d) cur.ex.add(keyOf(local(d))); });
  }
  const overrides = new Set(events.filter((e) => e.rid).map((e) => e.uid + '|' + e.rid));
  const out = new Map();
  for (const e of events) {
    if (e.status === 'CANCELLED' || !e.title) continue;
    for (const o of occurrences(e, from, to)) {
      if (o.day < from || o.day > to) continue;
      const k = keyOf(o);
      if (e.rrule && (e.ex.has(k) || overrides.has(e.uid + '|' + k))) continue;
      const uid = (e.rrule ? e.uid + '|' + k : e.rid ? e.uid + '|' + e.rid : e.uid).slice(0, 300);
      const title = e.title.slice(0, 300);
      out.set(uid, { uid, day: o.day, time: o.time, title, is_exam: isExam(title) });
    }
  }
  return [...out.values()].sort((a, b) => keyOf(a).localeCompare(keyOf(b))).slice(0, 1500);
}

async function fetchFeed(url, fetchImpl) {
  const res = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('Kalendář odpověděl chybou ' + res.status + '.');
  const text = await res.text();
  if (text.length > 8000000 || !text.includes('BEGIN:VCALENDAR')) throw new Error('Adresa nevrátila platný kalendář.');
  return text;
}

async function syncUser(db, uid, url, now, fetchImpl) {
  const at = now.toISOString();
  try {
    const today = pragueDay(now);
    const events = parseCalendar(await fetchFeed(url, fetchImpl), addDays(today, -1), addDays(today, 90));
    await db.upsert('link_calendar_events', events.map((e) => Object.assign({ user_id: uid, synced_at: at }, e)), 'user_id,uid');
    await db.remove('link_calendar_events', 'user_id=eq.' + uid + '&synced_at=lt.' + encodeURIComponent(at));
    await db.upsert('link_sources', [{ user_id: uid, source: 'calendar', last_sync_at: at, last_error: null, last_error_at: null, detail: { events: events.length } }], 'user_id,source');
    return { ok: true, events: events.length };
  } catch (err) {
    const msg = /^Kalendář|^Adresa/.test(err.message) ? err.message : 'Kalendář se nepodařilo načíst.';
    await db.upsert('link_sources', [{ user_id: uid, source: 'calendar', last_error: msg, last_error_at: at }], 'user_id,source');
    return { ok: false, error: msg };
  }
}

export async function handleCalendar(req, db, opts = {}) {
  const now = opts.now || new Date();
  const fetchImpl = opts.fetchImpl || fetch;
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  try {
    const cron = req.headers.get('x-cron-secret');
    if (cron) {
      if (!opts.cronSecret || opts.cronSecret.length < 24 || (await sha256(cron)) !== (await sha256(opts.cronSecret))) return reply(401, { error: 'cron' });
      const feeds = await db.select('link_calendar_feeds', 'select=user_id,ics_url');
      let ok = 0;
      for (const f of feeds || []) if ((await syncUser(db, f.user_id, f.ics_url, now, fetchImpl)).ok) ok++;
      return reply(200, { ok: true, synced: ok });
    }
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const uid = await db.userFromJwt(jwt);
    if (!uid) return reply(401, { error: 'auth' });
    const body = await readJson(req, 4000);
    const action = body && body.action;
    if (action === 'connect') {
      const url = validFeedUrl(body.url);
      if (!url) return reply(400, { error: 'Zadejte tajnou adresu ve formátu iCal z Google Kalendáře.' });
      try { await fetchFeed(url, fetchImpl); } catch (_e) { return reply(400, { error: 'Kalendář na této adrese nejde načíst.' }); }
      await db.upsert('link_calendar_feeds', [{ user_id: uid, ics_url: url, updated_at: now.toISOString() }], 'user_id');
      const r = await syncUser(db, uid, url, now, fetchImpl);
      return reply(r.ok ? 200 : 502, r);
    }
    if (action === 'disconnect') {
      await db.remove('link_calendar_feeds', 'user_id=eq.' + uid);
      await db.remove('link_calendar_events', 'user_id=eq.' + uid);
      await db.remove('link_sources', 'user_id=eq.' + uid + '&source=eq.calendar');
      return reply(200, { ok: true });
    }
    if (action === 'refresh') {
      const feeds = await db.select('link_calendar_feeds', 'select=ics_url&user_id=eq.' + uid);
      if (!feeds || !feeds[0]) return reply(404, { error: 'not connected' });
      const r = await syncUser(db, uid, feeds[0].ics_url, now, fetchImpl);
      return reply(r.ok ? 200 : 502, r);
    }
    return reply(400, { error: 'action' });
  } catch (err) {
    return reply(err.status || 500, { error: err.status ? err.message : 'server' });
  }
}
