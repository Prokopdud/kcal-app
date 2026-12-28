const test = require('node:test');
const assert = require('node:assert/strict');
const { parseIcs, parseVideoUrl, toObsidianMarkdown } = require('./os2027-ics.js');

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
