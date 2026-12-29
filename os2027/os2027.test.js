const test = require('node:test');
const assert = require('node:assert/strict');
const { parseIcs, parseVideoUrl, toObsidianMarkdown, buildDailyReviewMarkdown, computeSleepDebt, computeCorrelations, evaluateHabitWeek, buildWeeklyReviewMarkdown, computeMonthlyWrapped } = require('./os2027-ics.js');

test('parseIcs parsuje udalosti z Apple i Google Kalendare', () => {
  const sample = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:evt-1',
    'DTSTART:20270106T160000Z',
    'SUMMARY:Etika zkouska',
    'LOCATION:FBMI Kladno',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-2',
    'DTSTART;VALUE=DATE:20270109',
    'SUMMARY:Zkouska z ',
    ' anatomie',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const events = parseIcs(sample);
  assert.equal(events.length, 2);
  assert.equal(events[0].date, '2027-01-06');
  assert.equal(events[0].time, '16:00');
  assert.equal(events[0].title, 'Etika zkouska');
  assert.equal(events[1].date, '2027-01-09');
  assert.equal(events[1].time, 'Celý den');
  assert.equal(events[1].title, 'Zkouska z anatomie');
});

test('parseVideoUrl rozpozna TikTok, YouTube Shorts i Instagram Reels', () => {
  const tt = parseVideoUrl('https://www.tiktok.com/@prokop/video/7312345678901234567');
  assert.equal(tt.platform, 'tiktok');
  assert.equal(tt.embedUrl, 'https://www.tiktok.com/embed/v2/7312345678901234567');

  const yt = parseVideoUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(yt.platform, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');

  const ig = parseVideoUrl('https://www.instagram.com/reel/C9xYz123AbC/');
  assert.equal(ig.platform, 'instagram');
  assert.equal(ig.embedUrl, 'https://www.instagram.com/reel/C9xYz123AbC/embed');

  assert.equal(parseVideoUrl('https://example.com/nepodporovano'), null);
});

test('toObsidianMarkdown generuje cisty YAML frontmatter bez dlouhych pomlcek', () => {
  const md = toObsidianMarkdown({
    title: 'Anatomie poznamka',
    body: 'Kratsi souhrn.',
    kind: 'poznamka',
    tags: ['anatomie', 'inbox'],
    createdAt: '2026-12-28',
  });
  assert.ok(md.startsWith('---\nzdroj: prokop-os-2027'));
  assert.ok(md.includes('stitky: [anatomie, inbox]'));
  assert.ok(!md.includes('\u2014'));
});

test('buildDailyReviewMarkdown generuje presny Obsidian YAML bez dlouhych pomlcek', () => {
  const md = buildDailyReviewMarkdown({
    datum: '2026-12-29',
    spanek: 8.5,
    trenink: 1,
    trava: 0,
    nalada: 8,
    energie: 7,
    stres: 3,
    kroky: 10200,
    kcal: 3150,
    anki: true,
    ankiCards: 90,
    poznamka: 'Skvělý den, zvládnuta anatomie.',
  });
  assert.ok(md.includes('typ: denni-review'));
  assert.ok(md.includes('datum: 2026-12-29'));
  assert.ok(md.includes('title: 📊 Denní review'));
  assert.ok(md.includes('date: 2026-12-29'));
  assert.ok(md.includes('allDay: true'));
  assert.ok(md.includes('type: single'));
  assert.ok(md.includes('spanek: 8,5'));
  assert.ok(md.includes('trenink: 1'));
  assert.ok(md.includes('trava: 0'));
  assert.ok(md.includes('nalada: 8'));
  assert.ok(md.includes('energie: 7'));
  assert.ok(md.includes('stres: 3'));
  assert.ok(md.includes('kroky: 10200'));
  assert.ok(md.includes('kcal: 3150'));
  assert.ok(md.includes('anki: true (90 karet)'));
  assert.ok(md.includes('## Poznámka ke dni'));
  assert.ok(!md.includes('\u2014'));
});

test('buildWeeklyReviewMarkdown generuje tydenni souhrn bez dlouhych pomlcek', () => {
  const md = buildWeeklyReviewMarkdown({
    weekId: '2026-W52',
    avgSleep: 8.5,
    avgMood: 7.2,
    avgEnergy: 6.8,
    avgStress: 3.5,
    avgSteps: 6400,
    workouts: 3,
    ankiDays: 6,
    habitsPct: 82,
    bestDay: '2000-01-02 (nálada 8)',
    worstDay: '2000-01-01 (nálada 3)',
  }, { worked: 'Pravidelné Anki ráno.', improve: 'Chodit spát dřív.' });
  assert.ok(md.includes('typ: tydenni-review'));
  assert.ok(md.includes('tyden: 2026-W52'));
  assert.ok(md.includes('prumer_spanek: 8,5'));
  assert.ok(md.includes('## Co fungovalo'));
  assert.ok(!md.includes('\u2014'));
});

test('computeCorrelations pocita prumery pro trenink, spanek a travu', () => {
  const corr = computeCorrelations({
    '2000-01-01': { datum: '2000-01-01', spanek: 7.0, trenink: 0, trava: 0, nalada: 5, energie: 5, stres: 6 },
    '2000-01-02': { datum: '2000-01-02', spanek: 8.5, trenink: 1, trava: 1, nalada: 8, energie: 8, stres: 3 },
    '2000-01-03': { datum: '2000-01-03', spanek: 9.0, trenink: 1, trava: 0, nalada: 9, energie: 8, stres: 2 },
  });
  assert.equal(corr.training.yes.n, 2);
  assert.equal(corr.training.yes.mood, 8.5);
  assert.equal(corr.sleep.high.n, 2);
  assert.equal(corr.sleep.low.n, 1);
  assert.equal(corr.weed.yes.n, 1);
  assert.equal(corr.weed.yes.nextSleep, 9.0);
});

test('computeSleepDebt vraci spankovy dluh a cas usinani', () => {
  const res = computeSleepDebt([7, 7, 7.5, 8, 7.5, 8, 7], 8, '07:00');
  assert.equal(res.debtHours, -4);
  assert.match(res.recommendedBedtime, /^\d{2}:\d{2}$/);
});

test('evaluateHabitWeek podporuje frekvencni navyky a Streak Freeze', () => {
  const weekDates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
  const freq = evaluateHabitWeek({ targetPerWeek: 3, days: [1, 0, 1, 0, 1, 0, 0] }, [], weekDates);
  assert.equal(freq.met, true);
  assert.equal(freq.doneCount, 3);
  const frozen = evaluateHabitWeek({ targetPerWeek: 4, days: [1, 0, 1, 0, 1, 0, 0] }, ['2026-12-24'], weekDates);
  assert.equal(frozen.frozenCount, 1);
  assert.equal(frozen.met, true);
});

test('computeMonthlyWrapped shrnuje mesic bez dlouhych pomlcek', () => {
  const w = computeMonthlyWrapped({
    '2000-01-01': { datum: '2000-01-01', spanek: 7, trenink: 0, nalada: 3, kroky: 4000, anki: true },
    '2000-01-02': { datum: '2000-01-02', spanek: 8, trenink: 1, nalada: 8, kroky: 5500, anki: true },
  }, [{ id: 'h1', paused: false, days: [1, 1, 1, 0, 1, 1, 0] }], '2000-01');
  assert.equal(w.workouts, 1);
  assert.equal(w.totalSteps, 9500);
  assert.equal(w.bestStreak, 3);
  assert.ok(!w.summaryText.includes('\u2014'));
});

function loadData(store, api) {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const path = require('node:path');
  const window = { KcalApp: api };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'os2027-data.js'), 'utf8'), { window, localStorage, setTimeout: () => 0, clearTimeout() {} });
  return window.OS2027Data;
}

function fakeCloud(payload, fail) {
  const db = { payload, writes: 0 };
  const client = { from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => (fail ? { error: {} } : { data: db.payload ? { payload: JSON.parse(JSON.stringify(db.payload)) } : null }) }) }),
    upsert: async (row) => { db.writes++; db.payload = JSON.parse(JSON.stringify(row.payload)); return {}; },
  }) };
  return { db, api: { preview: false, client, userId: 'u1' } };
}

const rv = (datum, nalada) => ({ datum, nalada });

test('vychozi stav nema zadna denni review a ulozena lokalni zustanou', () => {
  assert.equal(Object.keys(loadData({}).state.dailyReviews).length, 0);
  const store = { 'prokop-os2027-v3': JSON.stringify({ dailyReviews: { '2000-01-01': rv('2000-01-01', 5) } }) };
  assert.equal(loadData(store).state.dailyReviews['2000-01-01'].nalada, 5);
});

test('po prihlaseni se denni review slouci s cloudem po dnech', async () => {
  const store = { 'prokop-os2027-v3': JSON.stringify({ dailyReviews: { '2000-01-01': rv('2000-01-01', 5), '2000-01-02': rv('2000-01-02', 2) } }) };
  const { db, api } = fakeCloud({ dailyReviews: { '2000-01-02': rv('2000-01-02', 6), '2000-01-03': rv('2000-01-03', 7) } });
  const d = loadData(store, api);
  await d.syncNow();
  assert.deepEqual(Object.keys(db.payload.dailyReviews).sort(), ['2000-01-01', '2000-01-02', '2000-01-03']);
  assert.equal(db.payload.dailyReviews['2000-01-02'].nalada, 6);
  d.saveDailyReview('2000-01-02', rv('2000-01-02', 9));
  await d.syncNow();
  assert.equal(db.payload.dailyReviews['2000-01-02'].nalada, 9);
  d.resetToDefault();
  assert.equal(Object.keys(d.state.dailyReviews).length, 3);
});

test('chyba pri nacteni cloudu nic neprepise', async () => {
  const { db, api } = fakeCloud({ dailyReviews: { '2000-01-01': rv('2000-01-01', 5) } }, true);
  await loadData({}, api).syncNow();
  assert.equal(db.writes, 0);
});
