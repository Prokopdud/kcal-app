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

  const api = { parseIcs, parseVideoUrl, toObsidianMarkdown, buildDailyReviewMarkdown };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OS2027Ics = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
