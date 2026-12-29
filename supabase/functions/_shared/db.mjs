// Minimalni pristup k PostgREST pro edge funkce. Bez zavislosti, testovatelne v Node.
export function envKeys(get) {
  const pick = (json, single, legacy) => {
    const raw = get(json);
    if (raw) {
      try { const o = JSON.parse(raw); if (o.default) return o.default; } catch (_e) { /* dalsi moznost */ }
    }
    return get(single) || get(legacy) || '';
  };
  return {
    url: (get('SUPABASE_URL') || '').replace(/\/$/, ''),
    secret: pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
    publishable: pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY'),
  };
}

export function makeDb(keys, fetchImpl = fetch) {
  const headers = (extra) => {
    const h = Object.assign({ apikey: keys.secret, 'Content-Type': 'application/json' }, extra || {});
    if (keys.secret.startsWith('eyJ')) h.Authorization = 'Bearer ' + keys.secret;
    return h;
  };
  async function call(path, opts = {}) {
    const res = await fetchImpl(keys.url + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: headers(opts.prefer ? { Prefer: opts.prefer } : {}),
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    if (!res.ok) throw new Error('db ' + res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    select: (table, query) => call(table + '?' + query),
    upsert: (table, rows, conflict) => rows.length
      ? call(table + '?on_conflict=' + conflict, { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' })
      : Promise.resolve(null),
    update: (table, query, body) => call(table + '?' + query, { method: 'PATCH', body, prefer: 'return=minimal' }),
    remove: (table, query) => call(table + '?' + query, { method: 'DELETE', prefer: 'return=minimal' }),
    async userFromJwt(jwt) {
      if (!jwt) return null;
      const res = await fetchImpl(keys.url + '/auth/v1/user', { headers: { apikey: keys.publishable || keys.secret, Authorization: 'Bearer ' + jwt } });
      if (!res.ok) return null;
      const u = await res.json();
      return u && u.id ? u.id : null;
    },
  };
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function json(status, body, extra) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, extra || {}) });
}

export function pragueDay(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function validDay(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T00:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

export async function readJson(req, limit) {
  const text = await req.text();
  if (text.length > limit) throw Object.assign(new Error('too large'), { status: 413 });
  try { return JSON.parse(text); } catch (_e) { throw Object.assign(new Error('bad json'), { status: 400 }); }
}
