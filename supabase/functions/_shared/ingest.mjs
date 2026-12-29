// Prijem dat z Apple Zdravi a Anki. Kazdy token smi zapisovat jen svuj zdroj.
import { json, sha256, pragueDay, validDay, readJson } from './db.mjs';

function num(raw) {
  if (raw == null || raw === '') return null;
  if (Array.isArray(raw)) raw = raw[0];
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const t = String(raw).trim().replace(/\s/g, '').replace(/(kg|kcal|km|min|h|s)$/i, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
function ranged(raw, min, max, dec = 0) {
  const n = num(raw);
  if (n == null || n < min || n > max) return null;
  const k = 10 ** dec;
  return Math.round(n * k) / k;
}

export function healthFields(body) {
  const out = {};
  const set = (k, v) => { if (v != null) out[k] = v; };
  const rawSteps = typeof body.steps === 'string' && /^\d{1,3}([.,]\d{3})+$/.test(body.steps.trim()) ? body.steps.trim().replace(/[.,]/g, '') : body.steps;
  const steps = ranged(rawSteps, 0, 200000);
  if (steps) set('kroky', steps);
  let sleep = ranged(body.sleep_hours, 0, 24, 2);
  if (sleep == null) { const m = ranged(body.sleep_minutes, 0, 1440, 1); if (m != null) sleep = Math.round((m / 60) * 100) / 100; }
  if (sleep == null) { const s = ranged(body.sleep_seconds, 0, 86400); if (s != null) sleep = Math.round((s / 3600) * 100) / 100; }
  if (sleep) set('spanek', sleep);
  set('vaha', ranged(body.weight_kg, 20, 400, 1));
  const kcal = ranged(body.kcal_burned, 0, 20000);
  if (kcal) set('kcal', kcal);
  const run = ranged(body.run_km, 0, 300, 2);
  if (run) set('beh', run);
  return out;
}

const DECK_KEYS = ['total', 'new', 'learning', 'young', 'mature', 'due', 'reviewed'];
export function ankiPayload(body) {
  if (!Array.isArray(body.decks) || body.decks.length > 300) throw Object.assign(new Error('decks'), { status: 400 });
  const seen = new Map();
  for (const d of body.decks) {
    const deck = String((d && d.deck) || '').trim().slice(0, 200);
    if (!deck) continue;
    const row = { deck };
    for (const k of DECK_KEYS) row[k] = ranged(d[k], 0, 1000000) || 0;
    if (row.total > 0) seen.set(deck, row);
  }
  const reviews = [];
  for (const r of Array.isArray(body.reviews) ? body.reviews.slice(0, 60) : []) {
    const c = ranged(r && r.count, 0, 20000);
    if (r && validDay(r.day) && c) reviews.push({ day: r.day, count: c });
  }
  return { decks: [...seen.values()], reviews };
}

export async function handleIngest(req, db, now = new Date()) {
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const token = (req.headers.get('x-link-token') || '').trim();
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return json(401, { error: 'token' });
  const hash = await sha256(token);
  const rows = await db.select('link_tokens', 'select=id,user_id,scope,revoked_at&token_hash=eq.' + hash + '&limit=1');
  const tok = rows && rows[0];
  if (!tok || tok.revoked_at) return json(401, { error: 'token' });
  const at = now.toISOString();
  const uid = tok.user_id;
  try {
    const body = await readJson(req, 200000);
    if (!body || typeof body !== 'object') return json(400, { error: 'body' });
    if (body.source && body.source !== tok.scope) return json(403, { error: 'scope' });
    const obs = [];
    const add = (day, field, value) => obs.push({ user_id: uid, day, field, source: tok.scope, value, observed_at: at });
    let detail = {};
    if (tok.scope === 'health') {
      const list = Array.isArray(body.days) ? body.days.slice(0, 31) : [body];
      for (const d of list) {
        const day = d.day == null || d.day === '' ? pragueDay(now) : String(d.day).slice(0, 10);
        if (!validDay(day)) throw Object.assign(new Error('day'), { status: 400 });
        const f = healthFields(d);
        for (const k of Object.keys(f)) add(day, k, f[k]);
      }
      if (!obs.length) throw Object.assign(new Error('no values'), { status: 400 });
      detail = { fields: [...new Set(obs.map((o) => o.field))] };
    } else if (tok.scope === 'anki') {
      const p = ankiPayload(body);
      const decks = p.decks.map((d) => Object.assign({ user_id: uid, synced_at: at }, d));
      await db.upsert('link_anki_decks', decks, 'user_id,deck');
      await db.remove('link_anki_decks', 'user_id=eq.' + uid + '&synced_at=lt.' + encodeURIComponent(at));
      for (const r of p.reviews) { add(r.day, 'ankiCards', r.count); add(r.day, 'anki', true); }
      detail = { decks: decks.length };
    } else {
      return json(403, { error: 'scope' });
    }
    const unique = [...new Map(obs.map((o) => [o.day + o.field, o])).values()];
    await db.upsert('link_observations', unique, 'user_id,day,field,source');
    await db.upsert('link_sources', [{ user_id: uid, source: tok.scope, last_sync_at: at, last_error: null, last_error_at: null, detail }], 'user_id,source');
    await db.update('link_tokens', 'id=eq.' + tok.id, { last_used_at: at });
    return json(200, { ok: true, source: tok.scope, values: unique.length });
  } catch (err) {
    const status = err.status || 500;
    try {
      await db.upsert('link_sources', [{ user_id: uid, source: tok.scope, last_error: status === 500 ? 'Uložení dat selhalo.' : 'Přišla neplatná data.', last_error_at: at }], 'user_id,source');
    } catch (_e) { /* ignorovat */ }
    return json(status, { error: status === 500 ? 'server' : err.message });
  }
}
