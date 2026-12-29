import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256, envKeys } from './_shared/db.mjs';
import { handleIngest } from './_shared/ingest.mjs';
import { handleCalendar, parseCalendar, validFeedUrl } from './_shared/calendar.mjs';

function memDb(seed = {}) {
  const t = Object.assign({}, seed);
  const match = (query) => {
    const conds = query.split('&').filter((p) => /=eq\.|=lt\./.test(p)).map((p) => {
      const [k, v] = p.split('=');
      const i = v.indexOf('.');
      return [k, v.slice(0, i), decodeURIComponent(v.slice(i + 1))];
    });
    return (r) => conds.every(([k, op, v]) => (op === 'eq' ? String(r[k]) === v : String(r[k]) < v));
  };
  return {
    t,
    select: async (n, q) => (t[n] || []).filter(match(q)),
    upsert: async (n, rows, c) => {
      const keys = c.split(',');
      t[n] = t[n] || [];
      for (const r of rows) {
        const ex = t[n].find((x) => keys.every((k) => x[k] === r[k]));
        if (ex) Object.assign(ex, r); else t[n].push(Object.assign({}, r));
      }
    },
    update: async (n, q, b) => (t[n] || []).filter(match(q)).forEach((r) => Object.assign(r, b)),
    remove: async (n, q) => { t[n] = (t[n] || []).filter((r) => !match(q)(r)); },
    userFromJwt: async (j) => (j === 'user-jwt' ? 'u1' : null),
  };
}
const TOKEN = 'a'.repeat(43);
const post = (body, headers) => new Request('https://x.test/', { method: 'POST', headers, body: JSON.stringify(body) });
async function tokenDb(scope, extra = {}) {
  return memDb({ link_tokens: [Object.assign({ id: 't1', user_id: 'u1', scope, token_hash: await sha256(TOKEN), revoked_at: null }, extra)] });
}
const NOW = new Date('2030-01-10T12:00:00Z');

test('klice prostredi', () => {
  const k = envKeys((n) => ({ SUPABASE_URL: 'https://p.test/', SUPABASE_SECRET_KEYS: '{"default":"s"}' })[n]);
  assert.equal(k.url, 'https://p.test');
  assert.equal(k.secret, 's');
});

test('ingest: Zdravi, opakovani bez duplicit', async () => {
  const db = await tokenDb('health');
  const body = { day: '2030-01-10', steps: '8 123', sleep_minutes: 450, weight_kg: '70,5' };
  for (let i = 0; i < 2; i++) assert.equal((await handleIngest(post(body, { 'x-link-token': TOKEN }), db, NOW)).status, 200);
  const o = Object.fromEntries(db.t.link_observations.map((r) => [r.field, r.value]));
  assert.deepEqual(o, { kroky: 8123, spanek: 7.5, vaha: 70.5 });
  assert.equal(db.t.link_observations.length, 3);
  assert.equal(db.t.link_sources[0].source, 'health');
  assert.ok(db.t.link_tokens[0].last_used_at);
});

test('ingest: neplatny, zruseny a cizi rozsah', async () => {
  const db = await tokenDb('health');
  assert.equal((await handleIngest(post({}, { 'x-link-token': 'b'.repeat(43) }), db, NOW)).status, 401);
  assert.equal((await handleIngest(post({ source: 'anki', steps: 5 }, { 'x-link-token': TOKEN }), db, NOW)).status, 403);
  assert.equal((await handleIngest(post({ day: '2030-02-31', steps: 5 }, { 'x-link-token': TOKEN }), db, NOW)).status, 400);
  assert.ok(db.t.link_sources[0].last_error);
  const rev = await tokenDb('health', { revoked_at: '2030-01-01' });
  assert.equal((await handleIngest(post({ steps: 5 }, { 'x-link-token': TOKEN }), rev, NOW)).status, 401);
});

test('ingest: Anki balicky a opakovani', async () => {
  const db = await tokenDb('anki');
  db.t.link_anki_decks = [{ user_id: 'u1', deck: 'Stary', total: 1, synced_at: '2029-01-01T00:00:00.000Z' }];
  const r = await handleIngest(post({ source: 'anki', decks: [{ deck: 'Predmet::A', total: 10, mature: 4 }], reviews: [{ day: '2030-01-10', count: 12 }] }, { 'x-link-token': TOKEN }), db, NOW);
  assert.equal(r.status, 200);
  assert.deepEqual(db.t.link_anki_decks.map((d) => d.deck), ['Predmet::A']);
  assert.equal(db.t.link_observations.find((o) => o.field === 'ankiCards').value, 12);
});

const FEED = 'https://calendar.google.com/calendar/ical/test%40example.com/private-abc123/basic.ics';
const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:1', 'DTSTART:20300111T090000Z', 'SUMMARY:Zkouška z předmětu', 'BEGIN:VALARM', 'SUMMARY:x', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:2', 'DTSTART;TZID=Europe/Prague:20300107T180000', 'RRULE:FREQ=WEEKLY;COUNT=3', 'EXDATE;TZID=Europe/Prague:20300114T180000', 'SUMMARY:Kroužek', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:3', 'DTSTART;VALUE=DATE:20300112', 'SUMMARY:Volno', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:4', 'DTSTART;VALUE=DATE:20300112', 'STATUS:CANCELLED', 'SUMMARY:Zrušeno', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('kalendar: cas, opakovani, vyjimky', () => {
  const ev = parseCalendar(ICS, '2030-01-01', '2030-02-01');
  const exam = ev.find((e) => e.uid === '1');
  assert.equal(exam.time, '10:00');
  assert.equal(exam.is_exam, true);
  assert.equal(exam.title, 'Zkouška z předmětu');
  assert.deepEqual(ev.filter((e) => e.title === 'Kroužek').map((e) => e.day), ['2030-01-07', '2030-01-21']);
  assert.equal(ev.find((e) => e.uid === '3').time, null);
  assert.ok(!ev.some((e) => e.uid === '4'));
});

test('kalendar: jen Google iCal a adresa se nevraci', async () => {
  assert.equal(validFeedUrl(FEED), FEED);
  assert.equal(validFeedUrl('https://example.com/calendar/ical/a/public/basic.ics'), null);
  assert.equal(validFeedUrl('http://calendar.google.com/calendar/ical/a/public/basic.ics'), null);
  const db = memDb();
  const opts = { now: NOW, fetchImpl: async () => new Response(ICS), cronSecret: 'c'.repeat(32) };
  assert.equal((await handleCalendar(post({ action: 'connect', url: FEED }, {}), db, opts)).status, 401);
  const r = await handleCalendar(post({ action: 'connect', url: FEED }, { authorization: 'Bearer user-jwt' }), db, opts);
  assert.equal(r.status, 200);
  assert.ok(!(await r.text()).includes('private-abc123'));
  assert.ok(db.t.link_calendar_events.length > 0);
  assert.equal((await handleCalendar(post({}, { 'x-cron-secret': 'c'.repeat(32) }), db, opts)).status, 200);
  assert.equal((await handleCalendar(post({}, { 'x-cron-secret': 'nope' }), db, opts)).status, 401);
  const bad = await handleCalendar(post({ action: 'refresh' }, { authorization: 'Bearer user-jwt' }), db, Object.assign({}, opts, { fetchImpl: async () => new Response('', { status: 404 }) }));
  assert.equal(bad.status, 502);
  assert.match(db.t.link_sources[0].last_error, /404/);
  await handleCalendar(post({ action: 'disconnect' }, { authorization: 'Bearer user-jwt' }), db, opts);
  assert.equal(db.t.link_calendar_feeds.length, 0);
});
