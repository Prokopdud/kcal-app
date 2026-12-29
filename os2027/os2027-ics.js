/* Čisté prohlížečové parsery: .ics kalendář, Markdown pro Obsidian a URL krátkých videí */
(function (root) {
  function unfoldLines(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n[ \t]/g, '');
  }

  function parseIcsDate(raw) {
    const val = String(raw || '').trim();
    const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (!m) return null;
    const date = m[1] + '-' + m[2] + '-' + m[3];
    const time = m[4] && m[5] ? m[4] + ':' + m[5] : 'Celý den';
    return { date, time };
  }

  function unescapeIcs(str) {
    return String(str || '')
      .replace(/\\n/gi, ' ')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();
  }

  function parseIcs(icsText) {
    const unfolded = unfoldLines(icsText);
    const lines = unfolded.split('\n');
    const events = [];
    let current = null;

    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') {
        current = {};
      } else if (line === 'END:VEVENT' && current) {
        if (current.summary && current.start) {
          events.push({
            id: 'ics-' + (current.uid || (current.start.date + '-' + current.summary.slice(0, 12))),
            title: current.summary,
            date: current.start.date,
            time: current.start.time,
            location: current.location || '',
            source: 'ics',
          });
        }
        current = null;
      } else if (current) {
        const sep = line.indexOf(':');
        if (sep === -1) continue;
        const rawKey = line.slice(0, sep);
        const key = rawKey.split(';')[0].toUpperCase();
        const val = line.slice(sep + 1);
        if (key === 'SUMMARY') current.summary = unescapeIcs(val);
        else if (key === 'LOCATION') current.location = unescapeIcs(val);
        else if (key === 'UID') current.uid = val.trim();
        else if (key === 'DTSTART') current.start = parseIcsDate(val);
      }
    }

    events.sort((a, b) => (a.date + ' ' + a.time).localeCompare(b.date + ' ' + b.time));
    return events;
  }

  function parseVideoUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return null;

    // TikTok: https://www.tiktok.com/@user/video/7123456789012345678
    const tt = url.match(/tiktok\.com\/(?:@[^/]+\/)?(?:video|photo)\/(\d+)/i);
    if (tt) {
      return {
        platform: 'tiktok',
        platformLabel: 'TikTok',
        videoId: tt[1],
        url,
        embedUrl: 'https://www.tiktok.com/embed/v2/' + tt[1],
      };
    }

    // YouTube Shorts / watch / youtu.be
    const ytShort = url.match(/youtube\.com\/shorts\/([A-Za-z0-9_-]{6,})/i);
    if (ytShort) {
      return {
        platform: 'youtube',
        platformLabel: 'YouTube Shorts',
        videoId: ytShort[1],
        url,
        embedUrl: 'https://www.youtube.com/embed/' + ytShort[1] + '?rel=0',
      };
    }
    const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (ytWatch) {
      return {
        platform: 'youtube',
        platformLabel: 'YouTube',
        videoId: ytWatch[1],
        url,
        embedUrl: 'https://www.youtube.com/embed/' + ytWatch[1] + '?rel=0',
      };
    }

    // Instagram Reels / post
    const ig = url.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
    if (ig) {
      return {
        platform: 'instagram',
        platformLabel: 'Instagram Reels',
        videoId: ig[1],
        url,
        embedUrl: 'https://www.instagram.com/reel/' + ig[1] + '/embed',
      };
    }

    return null;
  }

  function toObsidianMarkdown(item) {
    const tags = Array.isArray(item.tags) && item.tags.length ? item.tags : ['inbox'];
    const lines = [
      '---',
      'zdroj: prokop-os-2027',
      'kategorie: ' + (item.kind || 'poznamka'),
      'datum: ' + (item.createdAt || new Date().toISOString().slice(0, 10)),
      'stitky: [' + tags.join(', ') + ']',
      'stav: inbox',
      '---',
      '',
      '# ' + String(item.title || 'Uložená položka'),
      '',
      String(item.body || ''),
    ];
    if (item.videoUrl) {
      lines.push('', 'Video odkaz: ' + String(item.videoUrl));
    }
    if (item.source) {
      lines.push('', 'Původ: ' + String(item.source));
    }
    return lines.join('\n');
  }


  function buildDailyReviewMarkdown(entry) {
    const e = entry || {};
    const date = String(e.datum || e.date || new Date().toISOString().slice(0, 10));
    const spanekVal = e.spanek == null || e.spanek === '' ? '' : String(e.spanek).replace('.', ',');
    const ankiLine = typeof e.anki === 'boolean'
      ? (e.anki ? (e.ankiCards ? 'true (' + Number(e.ankiCards) + ' karet)' : 'true') : 'false')
      : String(e.anki || 'false');
    const lines = [
      '---',
      'typ: denni-review',
      'datum: ' + date,
      'title: 📊 Denní review',
      'date: ' + date,
      'allDay: true',
      'type: single',
      'spanek: ' + spanekVal,
      'trenink: ' + (e.trenink ? 1 : 0),
      'trava: ' + (e.trava ? 1 : 0),
      'nalada: ' + (e.nalada == null ? '' : Number(e.nalada)),
      'energie: ' + (e.energie == null ? '' : Number(e.energie)),
      'stres: ' + (e.stres == null ? '' : Number(e.stres)),
      'kroky: ' + (e.kroky == null || e.kroky === '' ? '' : Number(e.kroky)),
      'kcal: ' + (e.kcal == null || e.kcal === '' ? '' : Number(e.kcal)),
      'anki: ' + ankiLine,
      '---',
      '',
      '## Poznámka ke dni',
      String(e.poznamka || '').trim(),
      '',
    ];
    return lines.join('\n').replace(/\u2014/g, '-');
  }


  function computeSleepDebt(sleepValues, goalHours, wakeTimeHHMM) {
    const goal = Number(goalHours) || 8;
    const vals = (Array.isArray(sleepValues) ? sleepValues : []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    const slice = vals.slice(-7);
    const avgHours = slice.length ? Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 10) / 10 : goal;
    const debtHours = Math.round((slice.reduce((acc, h) => acc + (h - goal), 0)) * 10) / 10;
    const parts = String(wakeTimeHHMM || '07:00').split(':').map(Number);
    const wakeMin = ((parts[0] || 7) * 60) + (parts[1] || 0);
    // Add 30 min buffer to fall asleep + extra recovery if in debt (capped at +60 min)
    const recoveryMin = debtHours < 0 ? Math.min(60, Math.round(Math.abs(debtHours) * 15)) : 0;
    const needMin = Math.round(goal * 60) + 20 + recoveryMin;
    const bedMin = ((wakeMin - needMin) % 1440 + 1440) % 1440;
    const bh = String(Math.floor(bedMin / 60)).padStart(2, '0');
    const bm = String(Math.round((bedMin % 60) / 5) * 5 % 60).padStart(2, '0');
    return { debtHours, avgHours, recommendedBedtime: bh + ':' + bm };
  }

  function computeCorrelations(reviewsMap) {
    const list = Object.keys(reviewsMap || {}).sort().map((k) => reviewsMap[k]).filter(Boolean);
    const avgOf = (arr, key) => arr.length ? Math.round((arr.reduce((s, r) => s + (Number(r[key]) || 0), 0) / arr.length) * 10) / 10 : null;

    const withTrain = list.filter((r) => Number(r.trenink) === 1);
    const noTrain = list.filter((r) => Number(r.trenink) !== 1);

    const sleepHigh = list.filter((r) => Number(r.spanek) >= 8);
    const sleepLow = list.filter((r) => Number(r.spanek) > 0 && Number(r.spanek) < 8);

    const withWeed = list.filter((r) => Number(r.trava) === 1);
    const noWeed = list.filter((r) => Number(r.trava) !== 1);
    const nextDaySleepAfterWeed = [];
    for (let i = 0; i < list.length - 1; i++) {
      if (Number(list[i].trava) === 1 && Number(list[i + 1].spanek) > 0) {
        nextDaySleepAfterWeed.push(Number(list[i + 1].spanek));
      }
    }
    const nextDayWeedSleep = nextDaySleepAfterWeed.length
      ? Math.round((nextDaySleepAfterWeed.reduce((a, b) => a + b, 0) / nextDaySleepAfterWeed.length) * 10) / 10
      : null;

    return {
      training: {
        yes: { n: withTrain.length, mood: avgOf(withTrain, 'nalada'), energy: avgOf(withTrain, 'energie') },
        no: { n: noTrain.length, mood: avgOf(noTrain, 'nalada'), energy: avgOf(noTrain, 'energie') },
      },
      sleep: {
        high: { n: sleepHigh.length, energy: avgOf(sleepHigh, 'energie'), stress: avgOf(sleepHigh, 'stres') },
        low: { n: sleepLow.length, energy: avgOf(sleepLow, 'energie'), stress: avgOf(sleepLow, 'stres') },
      },
      weed: {
        yes: { n: withWeed.length, mood: avgOf(withWeed, 'nalada'), energy: avgOf(withWeed, 'energie'), nextSleep: nextDayWeedSleep },
        no: { n: noWeed.length, mood: avgOf(noWeed, 'nalada'), energy: avgOf(noWeed, 'energie') },
      },
    };
  }

  function evaluateHabitWeek(habit, frozenDates, weekDates) {
    const target = Math.max(1, Math.min(7, Number(habit && habit.targetPerWeek) || 7));
    const days = (habit && Array.isArray(habit.days)) ? habit.days : [0, 0, 0, 0, 0, 0, 0];
    const frozenSet = new Set(Array.isArray(frozenDates) ? frozenDates : []);
    let doneCount = 0;
    let frozenCount = 0;
    for (let i = 0; i < 7; i++) {
      if (days[i]) doneCount++;
      else if (weekDates && weekDates[i] && frozenSet.has(weekDates[i])) frozenCount++;
    }
    const effective = doneCount + frozenCount;
    const met = effective >= target;
    const effectiveRatio = Math.min(1, effective / target);
    return { doneCount, frozenCount, target, met, effectiveRatio };
  }

  function buildWeeklyReviewMarkdown(summary, reflection) {
    const s = summary || {};
    const ref = reflection || {};
    const weekId = String(s.weekId || '2026-W52');
    const lines = [
      '---',
      'typ: tydenni-review',
      'tyden: ' + weekId,
      'prumer_spanek: ' + String(s.avgSleep == null ? 0 : s.avgSleep).replace('.', ','),
      'prumer_nalada: ' + String(s.avgMood == null ? 0 : s.avgMood).replace('.', ','),
      'prumer_energie: ' + String(s.avgEnergy == null ? 0 : s.avgEnergy).replace('.', ','),
      'prumer_stres: ' + String(s.avgStress == null ? 0 : s.avgStress).replace('.', ','),
      'prumer_kroky: ' + (s.avgSteps || 0),
      'treninky: ' + (s.workouts || 0),
      'anki_dny: ' + (s.ankiDays || 0),
      'navyky_pct: ' + (s.habitsPct || 0),
      '---',
      '',
      '# Týdenní review (' + weekId + ')',
      '',
      '- Nejlepší den: ' + (s.bestDay || 'zatím bez záznamu'),
      '- Nejslabší den: ' + (s.worstDay || 'zatím bez záznamu'),
      '',
      '## Co fungovalo',
      String(ref.worked || '').trim(),
      '',
      '## Co zlepšit příští týden',
      String(ref.improve || '').trim(),
      '',
    ];
    return lines.join('\n').replace(/\u2014/g, '-');
  }

  function computeMonthlyWrapped(reviewsMap, habits, yearMonth) {
    const ym = String(yearMonth || new Date().toISOString().slice(0, 7));
    const list = Object.keys(reviewsMap || {}).sort().filter((k) => k.startsWith(ym)).map((k) => reviewsMap[k]);
    const workouts = list.filter((r) => Number(r.trenink) === 1).length;
    const totalSleep = Math.round(list.reduce((s, r) => s + (Number(r.spanek) || 0), 0) * 10) / 10;
    const avgSleep = list.length ? Math.round((totalSleep / list.length) * 10) / 10 : 0;
    const totalSteps = list.reduce((s, r) => s + (Number(r.kroky) || 0), 0);
    const ankiDays = list.filter((r) => Boolean(r.anki)).length;
    const avgMood = list.length ? Math.round((list.reduce((s, r) => s + (Number(r.nalada) || 0), 0) / list.length) * 10) / 10 : 0;
    const active = (Array.isArray(habits) ? habits : []).filter((h) => !h.paused);
    let bestStreak = 0;
    active.forEach((h) => {
      let cur = 0;
      let days = h.days || [];
      if (h.habitWeek) {
        const recorded = {};
        const weeks = Object.assign({}, h.history || {}, { [h.habitWeek]: h.days || [] });
        Object.keys(weeks).forEach((w) => {
          const p = w.split('-').map(Number);
          (weeks[w] || []).forEach((v, i) => {
            const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + i));
            recorded[d.toISOString().slice(0, 10)] = v;
          });
        });
        const p = ym.split('-').map(Number);
        const count = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
        days = Array.from({ length: count }, (_, i) => recorded[ym + '-' + String(i + 1).padStart(2, '0')] || 0);
      }
      days.forEach((d) => {
        if (d) { cur++; if (cur > bestStreak) bestStreak = cur; } else cur = 0;
      });
    });
    const summaryText = [
      'Měsíční Wrapped (' + ym + ')',
      'Tréninky: ' + workouts,
      'Spánek celkem: ' + String(totalSleep).replace('.', ',') + ' h (průměr ' + String(avgSleep).replace('.', ',') + ' h)',
      'Kroky celkem: ' + totalSteps.toLocaleString('cs-CZ'),
      'Dny s Anki: ' + ankiDays,
      'Průměrná nálada: ' + String(avgMood).replace('.', ',') + ' / 10',
      'Nejdelší série návyků: ' + bestStreak + ' dnů',
    ].join('\n');
    return { yearMonth: ym, count: list.length, workouts, totalSleep, avgSleep, totalSteps, ankiDays, avgMood, bestStreak, summaryText };
  }

  const api = {
    parseIcs,
    parseVideoUrl,
    toObsidianMarkdown,
    buildDailyReviewMarkdown,
    computeSleepDebt,
    computeCorrelations,
    evaluateHabitWeek,
    buildWeeklyReviewMarkdown,
    computeMonthlyWrapped,
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OS2027Ics = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
