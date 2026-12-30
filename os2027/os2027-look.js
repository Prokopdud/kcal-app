/* Vzhled Sklo s Mission pro Osobni aplikaci 2027.
   Pridava na Prehled zalozky Prehled / Dnes / Tyden / Rok / Oblasti a obrazovky
   inspirovane nahledy. Pouziva jen skutecna data ze stavu aplikace. */
(function (root) {
  const data = () => root.OS2027Data;
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const MONTHS = ['LED', 'ÚNO', 'BŘE', 'DUB', 'KVĚ', 'ČVN', 'ČVC', 'SRP', 'ZÁŘ', 'ŘÍJ', 'LIS', 'PRO'];
  const MONTHS_FULL = ['LEDEN', 'ÚNOR', 'BŘEZEN', 'DUBEN', 'KVĚTEN', 'ČERVEN', 'ČERVENEC', 'SRPEN', 'ZÁŘÍ', 'ŘÍJEN', 'LISTOPAD', 'PROSINEC'];
  const DAYS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
  const TABS = [['prehled', 'Přehled'], ['dnes', 'Dnes'], ['tyden', 'Týden'], ['rok', 'Rok'], ['oblasti', 'Oblasti']];
  const SHOW = {
    prehled: null,
    dnes: ['morning', 'dnesHero', 'widgets', 'matrix', 'now', 'daily'],
    tyden: ['matrix', 'goals'],
    rok: ['visual', 'goals', 'milestones', 'matrix'],
    oblasti: ['visual', 'goals'],
  };

  const ui = { tab: 'prehled', rokView: 'cesta', area: null, day: null };
  try { const t = sessionStorage.getItem('os-look-tab'); if (TABS.some((x) => x[0] === t)) ui.tab = t; } catch (_e) {}

  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function weekDates() {
    const d = new Date();
    const idx = (d.getDay() + 6) % 7;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - idx);
    return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
  }
  function dayOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 1);
    return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000) + 1;
  }
  function daysInYear(y) { return dayOfYear(new Date(y, 11, 31)); }
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dn = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dn);
    const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - ys) / 86400000 + 1) / 7);
  }
  function dec(v) { return String(Math.round(v * 10) / 10).replace('.', ','); }

  function ring(pct, size, label, sub, cls) {
    const sw = Math.max(6, Math.round(size * 0.075));
    const r = (size - sw) / 2 - 2;
    const c = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const gid = 'gmRing' + Math.round(size) + (cls || '');
    return `<div class="gm-ring ${cls || ''}" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--os-accent-2)"></stop><stop offset="100%" stop-color="var(--os-accent)"></stop></linearGradient></defs>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--gm-ring-track)" stroke-width="${sw}"></circle>
        <circle class="gm-ring-val" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${gid})" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c - (c * p) / 100).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>
      </svg>
      <div class="gm-ring-txt"><strong style="font-size:${Math.round(size * 0.27)}px">${label}</strong>${sub ? `<span>${sub}</span>` : ''}</div>
    </div>`;
  }

  function dots(done, target) {
    const n = Math.max(1, Math.min(7, Number(target) || 7));
    let out = '';
    for (let i = 0; i < n; i++) out += `<i class="${i < done ? 'on' : ''}"></i>`;
    return `<span class="gm-dots" aria-label="${done} z ${n}">${out}</span>`;
  }

  function habitDoneCount(h) { return (h.days || []).filter(Boolean).length; }

  function habitRows(st, list) {
    const todayIdx = (new Date().getDay() + 6) % 7;
    if (!list.length) return '<p class="os-meta">Zatím tu nic není.</p>';
    return `<div class="gm-list">${list.map((h) => {
      const done = Boolean((h.days || [])[todayIdx]);
      const cnt = habitDoneCount(h);
      return `<div class="gm-row ${done ? 'done' : ''}" data-os-dot="${esc(h.id)}:${todayIdx}" role="button" tabindex="0">
        <span class="os-circle">${done ? '✓' : ''}</span>
        <span class="gm-row-title">${esc(h.title)}</span>
        <span class="gm-row-tail">${dots(cnt, h.targetPerWeek)}<em>${h.targetPerWeek || 7}D</em></span>
      </div>`;
    }).join('')}</div>`;
  }

  function panel(icon, title, right, body, cls) {
    return `<section class="gm-panel ${cls || ''}">
      <header class="gm-panel-head"><span class="gm-ico" aria-hidden="true">${icon}</span><h3>${title}</h3>${right ? `<span class="gm-right">${right}</span>` : ''}</header>
      ${body}
    </section>`;
  }

  function tabsHtml(st) {
    return `<nav class="gm-tabs" role="tablist" aria-label="Pohledy Přehledu">${TABS.map(([id, lbl]) => `<button type="button" role="tab" class="gm-tab ${ui.tab === id ? 'active' : ''}" aria-selected="${ui.tab === id}" data-gm-tab="${id}">${lbl}</button>`).join('')}</nav>`;
  }

  /* ---------- Dnes (Mission: Dnes) ---------- */
  function heroToday(st, score) {
    const now = new Date();
    const doy = dayOfYear(now);
    const total = daysInYear(now.getFullYear());
    const hour = now.getHours();
    const greet = hour < 5 ? 'Dobrou noc.' : hour < 10 ? 'Dobré ráno.' : hour < 18 ? 'Dobrý den.' : 'Dobrý večer.';
    const top = st.top3 || [];
    return `<section class="gm-hero">
      <div class="gm-hero-main">
        <div class="gm-hero-date"><span>${MONTHS[now.getMonth()]}</span><b>${now.getDate()}</b></div>
        <div class="gm-hero-greet">${greet}</div>
        <div class="gm-hero-sub">Top 3: ${top.filter((x) => x.done).length} z ${top.length} hotovo</div>
      </div>
      ${ring(score, 84, score + '<small>%</small>', 'dnes', 'hero')}
      <div class="gm-hero-foot">
        <div class="gm-hero-meta"><span>DEN ${doy} Z ${total}</span><span>${MONTHS_FULL[now.getMonth()]} ${now.getFullYear()}</span></div>
        <div class="gm-year-track"><div style="width:${((doy / total) * 100).toFixed(1)}%"></div></div>
      </div>
    </section>`;
  }

  /* ---------- Tyden (Mission: Tyden) ---------- */
  function weekBoard(st) {
    const dates = weekDates();
    const today = iso(new Date());
    const habits = (st.habits || []).filter((h) => !h.paused);
    const planner = st.planner || [];
    return panel('▦', 'TÝDEN ' + isoWeek(new Date()), 'splněné návyky po dnech', `<div class="gm-week-scroll"><div class="gm-week">${dates.map((d, i) => {
      const di = iso(d);
      const blocks = habits.filter((h) => (h.days || [])[i]).map((h) => `<div class="gm-block lit">${esc(h.title)}</div>`);
      return `<div class="gm-day ${di === today ? 'today' : ''} ${ui.day === i ? 'sel' : ''}" data-gm-day="${i}"><div class="gm-day-name">${DAYS[i]}</div><div class="gm-day-num">${d.getDate()}</div><div class="gm-day-blocks">${blocks.join('') || '<div class="gm-block empty"></div>'}</div></div>`;
    }).join('')}</div></div>${ui.day != null ? dayDetail(st, ui.day) : ''}${todayPlan(st)}`);
  }
  /* Datum polozky planu cteme jen pro zobrazeni. Ulozena data se nemeni.
     Vychozi a rucne importovane polozky maji datum v zavorkach nazvu,
     udalosti z Google Kalendare ho maji v OS2027Link. */
  const WEEKDAYS = { po: 1, 'út': 2, ut: 2, st: 3, 'čt': 4, ct: 4, 'pá': 5, pa: 5, so: 6, ne: 0,
    'pondělí': 1, 'úterý': 2, 'středa': 3, 'čtvrtek': 4, 'pátek': 5, sobota: 6, 'neděle': 0 };
  function makeDay(y, m, d) {
    const dt = new Date(y, m - 1, d, 12);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function parsePlanDate(value, now) {
    const s = String(value == null ? '' : value).trim();
    if (!s) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    const rel = { dnes: 0, 'zítra': 1, zitra: 1, 'pozítří': 2, pozitri: 2, 'včera': -1, vcera: -1 };
    const low = s.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(rel, low)) {
      return iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + rel[low], 12));
    }
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i);
    if (m) {
      const dt = makeDay(Number(m[1]), Number(m[2]), Number(m[3]));
      if (!dt) return null;
      if (m[6]) {
        const at = new Date(s.replace(' ', 'T'));
        if (!Number.isNaN(at.getTime())) return iso(at);
      }
      return iso(dt);
    }
    m = s.match(/^(?:([A-Za-zÀ-ž]+)[\s,]+)?(\d{1,2})\s*\.\s*(\d{1,2})\s*(?:\.\s*(\d{4})?|\s+(\d{4}))$/);
    if (!m) return null;
    let wd = null;
    if (m[1]) {
      const k = m[1].toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(WEEKDAYS, k)) return null;
      wd = WEEKDAYS[k];
    }
    const d = Number(m[2]), mo = Number(m[3]);
    const year = m[4] || m[5];
    if (year) {
      const dt = makeDay(Number(year), mo, d);
      return dt ? iso(dt) : null;
    }
    const nearest = (matchWeekday) => {
      let best = null, bestDist = Infinity;
      const range = matchWeekday ? 12 : 4;
      for (let y = now.getFullYear() - range; y <= now.getFullYear() + range; y++) {
        const dt = makeDay(y, mo, d);
        if (!dt || (matchWeekday && dt.getDay() !== wd)) continue;
        const dist = Math.abs(Math.round((dt - today) / 86400000));
        if (dist < bestDist || (dist === bestDist && dt > today)) { best = dt; bestDist = dist; }
      }
      return best;
    };
    const best = (wd != null && nearest(true)) || nearest(false);
    return best ? iso(best) : null;
  }

  function calendarEvents() {
    try {
      const l = root.OS2027Link;
      return l && typeof l.calendarEvents === 'function' ? (l.calendarEvents() || []) : [];
    } catch (_e) { return []; }
  }

  function planDate(p, now, events) {
    for (const key of ['date', 'day', 'datum', 'dueDate']) {
      if (p[key] != null && String(p[key]).trim() !== '') {
        return { explicit: true, date: parsePlanDate(p[key], now) };
      }
    }
    const id = String(p.id == null ? '' : p.id);
    const core = root.OS2027LinkCore;
    if (id.startsWith('cal-') && core && core.hash) {
      const ev = (events || []).find((e) => 'cal-' + core.hash(e.uid) === id);
      if (ev && ev.day) return { explicit: true, date: parsePlanDate(ev.day, now) };
    }
    const title = String(p.title == null ? '' : p.title);
    const parts = title.match(/\(([^()]*)\)/g) || [];
    for (let i = parts.length - 1; i >= 0; i--) {
      const date = parsePlanDate(parts[i].slice(1, -1), now);
      if (date) return { explicit: true, date };
    }
    for (const value of [p.time, p.duration]) {
      const date = parsePlanDate(value, now);
      if (date) return { explicit: true, date };
    }
    const tail = title.match(/(?:^|[\s·,])(\d{4}-\d{2}-\d{2})\s*$/);
    if (tail) {
      const date = parsePlanDate(tail[1], now);
      if (date) return { explicit: true, date };
    }
    return { explicit: false, date: null };
  }

  function splitPlan(st, now) {
    now = now || new Date();
    const today = iso(now);
    const events = calendarEvents();
    const result = { today: [], upcoming: [], other: [] };
    const planner = st.planner || [];
    planner.forEach((p) => {
      const when = planDate(p, now, events);
      const entry = { p, date: when.date };
      if (!when.explicit || when.date === today) result.today.push(entry);
      else if (when.date && when.date > today) result.upcoming.push(entry);
      else result.other.push(entry);
    });
    const core = root.OS2027LinkCore;
    if (core && core.hash) {
      const dismissed = (st.link && st.link.dismissed) || {};
      events.forEach((e) => {
        const date = parsePlanDate(e.day, now);
        const id = 'cal-' + core.hash(e.uid);
        if (!date || date <= today || dismissed[id] || planner.some((p) => p.id === id)) return;
        result.upcoming.push({ p: { id, title: e.title, time: e.time || '', duration: 'Google Kalendář' }, date });
      });
    }
    result.upcoming.sort((a, b) => (a.date + ' ' + (a.p.time || '')).localeCompare(b.date + ' ' + (b.p.time || '')));
    return result;
  }

  function todayPlan(st) {
    const planner = st.planner || [];
    const plan = splitPlan(st);
    if (!planner.length && !plan.upcoming.length) return '';
    const e = st.energy == null ? 65 : st.energy;
    const row = ({ p, date }, upcoming) => {
      const done = (st.donePlanner || []).includes(p.id);
      let label = '';
      if (upcoming && date) {
        const a = date.split('-').map(Number);
        const dt = new Date(a[0], a[1] - 1, a[2], 12);
        label = DAYS[(dt.getDay() + 6) % 7] + ' ' + a[2] + '. ' + a[1] + '.';
        const title = String(p.title == null ? '' : p.title);
        if (title.includes('(' + label + ')') || title.includes('(' + date + ')')) label = '';
      }
      const prefix = [label, p.time].filter(Boolean).map(esc).join(' · ');
      return `<div class="gm-row ${done ? 'done' : ''}"><span class="os-circle">${done ? '✓' : ''}</span><span class="gm-row-title">${prefix ? prefix + ' · ' : ''}${esc(p.title)}</span><span class="gm-row-tail"><em>${esc(p.duration || '')}</em></span></div>`;
    };
    const rows = plan.today.map((x) => row(x, false)).join('') || '<p class="os-meta">Na dnešek tu nic naplánovaného není.</p>';
    let upcoming = '';
    if (plan.upcoming.length) {
      const first = plan.upcoming.slice(0, 5);
      const rest = plan.upcoming.slice(5);
      upcoming = `<div class="gm-upcoming"><div class="gm-panel-head"><span class="gm-ico">→</span><h3>NADCHÁZEJÍCÍ</h3></div><div class="gm-list">${first.map((x) => row(x, true)).join('')}</div>${rest.length ? `<details class="gm-more-plan"><summary>Další nadcházející (${rest.length})</summary><div class="gm-list">${rest.map((x) => row(x, true)).join('')}</div></details>` : ''}</div>`;
    }
    return `<div class="gm-plan" style="margin-top:12px"><div class="gm-panel-head"><span class="gm-ico">◷</span><h3>DNEŠNÍ PLÁN</h3><span class="gm-right">energie ${e} %</span></div><div class="gm-list" data-gm-plan="today">${rows}</div>${upcoming}<button type="button" class="gm-back" style="margin-top:10px" data-os-sec="dnes">Otevřít plán dne ›</button></div>`;
  }

  function dayDetail(st, i) {
    const d = weekDates()[i];
    const habits = (st.habits || []).filter((h) => !h.paused);
    const done = habits.filter((h) => (h.days || [])[i]);
    return `<div class="gm-daydetail"><strong>${DAYS[i]} ${d.getDate()}. ${d.getMonth() + 1}.</strong> ${done.length ? 'Splněno: ' + done.map((h) => esc(h.title)).join(', ') : 'Žádný splněný návyk.'}</div>`;
  }

  /* ---------- Rok (Mission: Rok + Sklo: Cesta rokem) ---------- */
  function roadSvg(st, score) {
    const cols = 8;
    const rows = 9;
    const total = cols * rows;
    const lit = Math.round((Math.max(0, Math.min(100, score)) / 100) * total);
    const W = 600, H = 330;
    const hz = 70;
    const vx = 300;
    const yAt = (t) => hz + (H - 10 - hz) * Math.pow(t, 1.7);
    const xAt = (t, k) => vx + (k - cols / 2) * (18 + 62 * Math.pow(t, 1.35)) * 1.0;
    let tiles = '';
    let n = 0;
    for (let r = rows - 1; r >= 0; r--) {
      const t0 = r / rows, t1 = (r + 1) / rows;
      for (let c = 0; c < cols; c++) {
        const idx = (rows - 1 - r) * cols + c;
        const on = idx < lit;
        const pts = [[xAt(t0, c), yAt(t0)], [xAt(t0, c + 1), yAt(t0)], [xAt(t1, c + 1), yAt(t1)], [xAt(t1, c), yAt(t1)]].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
        tiles += `<polygon class="gm-tile ${on ? 'on' : ''}" points="${pts}" style="transition-delay:${(idx * 12)}ms"></polygon>`;
        n++;
      }
    }
    return `<svg class="gm-road" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cesta rokem, rozsvíceno ${lit} z ${total} dlaždic">
      <defs><linearGradient id="gmRoadSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--gm-road-top)"></stop><stop offset="1" stop-color="var(--gm-road-bot)"></stop></linearGradient>
      <linearGradient id="gmTileOn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--os-accent-2)"></stop><stop offset="1" stop-color="var(--os-accent)"></stop></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#gmRoadSky)"></rect>
      <g fill="#fff" opacity="0.7"><circle cx="80" cy="30" r="1.5"></circle><circle cx="180" cy="50" r="1.2"></circle><circle cx="420" cy="26" r="1.6"></circle><circle cx="520" cy="48" r="1.2"></circle><circle cx="330" cy="18" r="1.3"></circle></g>
      <polygon points="0,${hz + 30} 90,${hz - 20} 170,${hz + 20} 260,${hz - 34} 350,${hz + 18} 440,${hz - 26} 530,${hz + 16} 600,${hz - 10} 600,${hz + 40} 0,${hz + 40}" fill="var(--gm-road-mount)" opacity="0.9"></polygon>
      <polygon points="0,${hz + 40} 120,${hz + 2} 230,${hz + 34} 330,${hz - 4} 470,${hz + 36} 600,${hz + 6} 600,${hz + 44} 0,${hz + 44}" fill="var(--gm-road-mount2)"></polygon>
      ${tiles}
    </svg>`;
  }

  function radarMini(st) {
    return '';
  }

  function goalsGrid(st) {
    const goals = st.goals2027 || [];
    if (!goals.length) return '<p class="os-meta">Zatím žádné cíle.</p>';
    return `<div class="gm-goals">${goals.map((g) => {
      const p = Math.max(0, Math.min(100, Math.round((Number(g.current) / Math.max(1, Number(g.target))) * 100)));
      return `<div class="gm-goal" data-gm-goal="${esc(g.id)}"><div class="gm-goal-title">${esc(g.title)}</div><div class="os-goal-track"><div class="os-goal-fill" style="width:${p}%"></div></div><div class="gm-goal-meta">${p} % · ${esc(g.current)} / ${esc(g.target)} ${esc(g.unit || '')}</div></div>`;
    }).join('')}</div>`;
  }

  function yearLabel() {
    const now = new Date();
    if (now.getFullYear() === 2027) return 'den ' + dayOfYear(now) + ' z ' + daysInYear(2027);
    if (now.getFullYear() < 2027) { const d = Math.ceil((new Date(2027, 0, 1) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000); return 'začíná za ' + d + (d === 1 ? ' den' : d < 5 ? ' dny' : ' dní'); }
    return 'rok 2027 skončil';
  }

  function yearHeat(st, score) {
    const y = new Date().getFullYear() === 2027 ? 2027 : 2027;
    const total = daysInYear(y);
    const today = new Date();
    const todayDoy = today.getFullYear() === y ? dayOfYear(today) : today.getFullYear() > y ? total + 1 : 0;
    let cells = '';
    for (let i = 1; i <= total; i++) {
      const cls = i === todayDoy ? 'today' : i < todayDoy ? 'past' : '';
      cells += `<i class="${cls}"></i>`;
    }
    return `<div class="gm-heat" aria-label="Rok ${y}, den ${Math.max(0, Math.min(total, todayDoy))} z ${total}">${cells}</div>`;
  }

  function rokHtml(st, score) {
    const seg = [['cesta', 'Cesta'], ['ukoly', 'Úkoly'], ['karty', 'Karty']].map(([id, l]) => `<button type="button" role="tab" class="gm-seg-btn ${ui.rokView === id ? 'active' : ''}" data-gm-rok="${id}">${l}</button>`).join('');
    const top = st.top3 || [];
    const habits = (st.habits || []).filter((h) => !h.paused);
    let body = '';
    if (ui.rokView === 'cesta') {
      body = `<section class="gm-journey">
        ${ring(score, 132, String(score), '', 'big')}
        ${roadSvg(st, score)}
        <div class="gm-journey-card">
          <h3>Odškrtněte a cesta se rozsvítí</h3>
          <div class="gm-list">${top.map((t) => `<div class="gm-row glass ${t.done ? 'done' : ''}" data-os-top3="${esc(t.id)}" role="button" tabindex="0"><span class="os-circle">${t.done ? '✓' : ''}</span><span class="gm-row-title">${esc(t.title)}</span></div>`).join('') || '<p class="os-meta">Top 3 je prázdné.</p>'}</div>
        </div>
      </section>`;
    } else if (ui.rokView === 'ukoly') {
      body = panel('≡', 'SEZNAM', habits.filter((h) => !((h.days || [])[(new Date().getDay() + 6) % 7])).length + ' dnes otevřených', habitRows(st, habits) + '<p class="gm-hint">Klepnutím označíte dnešek. Upravovat, mazat a řadit lze v matici návyků níže.</p>')
        + panel('◎', 'CÍLE 2027', (st.goals2027 || []).length + ' cílů', goalsGrid(st));
    } else {
      const ms = st.milestones || [];
      body = `<div class="gm-cards">
        <div class="gm-panel gm-stat"><span class="os-micro">DNES</span><div class="gm-stat-num">${score}<small>%</small></div><span class="os-meta">skóre dneška</span></div>
        <div class="gm-panel gm-stat"><span class="os-micro">TOP 3</span><div class="gm-stat-num">${top.filter((x) => x.done).length}<small>/${top.length}</small></div><span class="os-meta">hotovo</span></div>
        <div class="gm-panel gm-stat"><span class="os-micro">NÁVYKY</span><div class="gm-stat-num">${habits.filter((h) => (h.days || [])[(new Date().getDay() + 6) % 7]).length}<small>/${habits.length}</small></div><span class="os-meta">dnes splněno</span></div>
        <div class="gm-panel gm-stat"><span class="os-micro">MILNÍKY</span><div class="gm-stat-num">${ms.length}</div><span class="os-meta">${ms.length ? 'nejbližší ' + esc([...ms].sort((a, b) => String(a.date).localeCompare(String(b.date)))[0].title) : 'žádné'}</span></div>
      </div>` + panel('▦', 'ROK 2027', yearLabel(), yearHeat(st, score));
    }
    return `<div class="gm-seg" role="tablist" aria-label="Pohled na rok">${seg}</div><div class="gm-stack">${body}</div>`;
  }

  /* ---------- Oblasti (Sklo: Oblasti) ---------- */
  function spark(vals, kind) {
    const v = vals.length ? vals : [0];
    if (kind === 'bars') {
      const max = Math.max(1, ...v);
      return `<svg class="gm-spark" viewBox="0 0 120 56" aria-hidden="true">${v.map((x, i) => { const h = 6 + (x / max) * 46; return `<rect x="${i * (120 / v.length) + 3}" y="${54 - h}" width="${Math.max(4, 120 / v.length - 7)}" height="${h}" rx="3" fill="var(--os-accent-2)" opacity="${0.55 + 0.45 * (i / v.length)}"></rect>`; }).join('')}</svg>`;
    }
    const max = Math.max(1, ...v), min = Math.min(0, ...v);
    const pts = v.map((x, i) => `${(i / Math.max(1, v.length - 1)) * 112 + 4},${50 - ((x - min) / Math.max(1, max - min)) * 42}`).join(' ');
    return `<svg class="gm-spark" viewBox="0 0 120 56" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"></polyline></svg>`;
  }

  function areaCards(st) {
    const areas = st.areas || [];
    return `<div class="gm-areas">${areas.map((a, i) => {
      const skills = a.skills || [];
      const done = skills.filter((s) => Number(s.mastery) >= 2).length;
      const vals = skills.map((s) => Number(s.mastery) || 0);
      const kind = i % 3;
      const art = kind === 2
        ? '<span class="gm-photos" aria-hidden="true"><i></i><i></i></span>'
        : spark(vals, kind === 0 ? 'bars' : 'line');
      return `<button type="button" class="gm-area tone-${i % 3} ${st.selectedArea === a.id ? 'sel' : ''}" data-gm-area="${esc(a.id)}">
        <span class="gm-area-txt"><strong>${esc(a.label)}</strong><span>${esc(a.nextGoal || (skills.length + ' dovedností'))}</span><em>${done}/${skills.length} zvládnuto ›</em></span>
        ${art}
      </button>`;
    }).join('')}</div>`;
  }

  function gapCard(st) {
    const areas = st.areas || [];
    if (!areas.length) return '';
    return panel('', 'Chci a dělám', '<span class="gm-legend"><i></i> Zvládnuto <i class="b"></i> Zbývá</span>', `<div class="gm-gaps">${areas.map((a) => {
      const p = data().areaProgress(a);
      return `<div class="gm-gap" data-os-area="${esc(a.id)}" role="button" tabindex="0"><div class="gm-gap-col"><div class="gm-gap-done" style="height:${p}%"></div><div class="gm-gap-rest" style="height:${100 - p}%"></div></div><span>${esc(a.shortLabel || a.label)}</span></div>`;
    }).join('')}</div>`);
  }

  function areaDetail(st) {
    const a = (st.areas || []).find((x) => x.id === ui.area);
    if (!a) return '';
    const skills = a.skills || [];
    const p = data().areaProgress(a);
    return `<div class="gm-stack">
      <button type="button" class="gm-back" data-gm-area-back>‹ Oblasti</button>
      <section class="gm-area-hero tone-${Math.max(0, (st.areas || []).indexOf(a)) % 3}"><span class="os-micro">OBLAST</span><h2>${esc(a.label)}</h2><p>${esc(a.nextGoal || '')}</p><div class="os-goal-track"><div class="os-goal-fill" style="width:${p}%"></div></div></section>
      ${panel('≡', 'DOVEDNOSTI', p + ' %', `<div class="gm-list">${skills.map((s) => `<button type="button" class="gm-row ${Number(s.mastery) >= 2 ? 'done' : ''}" data-os-cycle-skill="${esc(a.id)}:${esc(s.id)}"><span class="os-circle">${Number(s.mastery) >= 2 ? '✓' : ''}</span><span class="gm-row-title">${esc(s.text)}</span><span class="gm-row-tail"><em>${Number(s.mastery) || 0}/3</em></span></button>`).join('') || '<p class="os-meta">Zatím žádné dovednosti.</p>'}</div><p class="gm-hint">Klepnutím posunete úroveň dovednosti.</p>`)}
    </div>`;
  }

  function oblastiHtml(st) {
    if (ui.area && (st.areas || []).some((a) => a.id === ui.area)) return areaDetail(st);
    return `<div class="gm-stack">${areaCards(st)}${gapCard(st)}</div>`;
  }

  /* ---------- Prehled (Sklo s Mission) ---------- */
  function overviewChips(st) {
    const areas = st.areas || [];
    return `<div class="gm-chips" role="tablist" aria-label="Oblasti"><button type="button" class="gm-chip active" data-gm-tab="prehled" aria-label="Všechny oblasti">Vše</button>${areas.map((a) => `<button type="button" class="gm-chip" data-gm-area-jump="${esc(a.id)}">${esc(a.shortLabel || a.label)}</button>`).join('')}</div>`;
  }

  function renderLook(st, score) {
    if ((st.section || 'home') !== 'home') return '';
    let body = '';
    if (ui.tab === 'prehled') body = overviewChips(st);
    else if (ui.tab === 'dnes') body = `<div class="gm-stack">${heroToday(st, score)}</div>`;
    else if (ui.tab === 'tyden') body = `<div class="gm-stack gm-mission">${weekBoard(st)}</div>`;
    else if (ui.tab === 'rok') body = rokHtml(st, score);
    else if (ui.tab === 'oblasti') body = oblastiHtml(st);
    return `<div class="gm-head" data-gm-view="${ui.tab}">${tabsHtml(st)}</div>${body}`;
  }

  function applyVisibility(screen, st) {
    const home = (st.section || 'home') === 'home';
    screen.dataset.gmTab = home ? ui.tab : 'section';
    const editing = screen.classList.contains('oe-editing');
    const show = home && !editing ? SHOW[ui.tab] : null;
    screen.querySelectorAll('[data-oe-block]').forEach((b) => {
      const id = b.dataset.oeBlock;
      const own = root.OS2027Edit && root.OS2027Edit.isOwnBlock(st, id);
      let hide = false;
      if (show) hide = !(show.includes(id) || (own && (ui.tab === 'dnes' || ui.tab === 'prehled')));
      if (home && !editing && ui.tab === 'oblasti' && ui.area) hide = true;
      if (home && !editing && ui.tab === 'rok' && ui.rokView !== 'ukoly' && (id === 'matrix' || id === 'goals' || id === 'milestones')) hide = true;
      if (home && !editing && ui.tab === 'rok' && ui.rokView === 'cesta' && id === 'visual') hide = true;
      b.classList.toggle('gm-hidden', hide);
    });
    const studio = screen.querySelector('.os-wrap > .os-card');
    screen.querySelectorAll('.oe-addbar.center').forEach((f) => f.classList.toggle('gm-hidden', home && !editing && ui.tab !== 'prehled'));
  }

  function bind(screen) {
    screen.querySelectorAll('[data-gm-tab]').forEach((b) => b.addEventListener('click', () => {
      ui.tab = b.dataset.gmTab;
      if (ui.tab !== 'oblasti') ui.area = null;
      try { sessionStorage.setItem('os-look-tab', ui.tab); } catch (_e) {}
      root.OS2027.render();
      const sc = document.getElementById('screens'); if (sc) sc.scrollTop = 0;
    }));
    screen.querySelectorAll('[data-gm-rok]').forEach((b) => b.addEventListener('click', () => { ui.rokView = b.dataset.gmRok; root.OS2027.render(); }));
    screen.querySelectorAll('[data-gm-day]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.gmDay); ui.day = ui.day === i ? null : i; root.OS2027.render(); }));
    screen.querySelectorAll('[data-gm-area]').forEach((b) => b.addEventListener('click', () => { ui.area = b.dataset.gmArea; data().state.selectedArea = ui.area; root.OS2027.render(); }));
    screen.querySelectorAll('[data-gm-area-jump]').forEach((b) => b.addEventListener('click', () => { ui.tab = 'oblasti'; ui.area = b.dataset.gmAreaJump; data().state.selectedArea = ui.area; try { sessionStorage.setItem('os-look-tab', ui.tab); } catch (_e) {} root.OS2027.render(); }));
    screen.querySelectorAll('[data-gm-area-back]').forEach((b) => b.addEventListener('click', () => { ui.area = null; root.OS2027.render(); }));
  }
  function enhance(screen, state) {
    const st = data().state;
    applyVisibility(screen, st);
    bind(screen);
  }

  root.OS2027Look = { renderLook, enhance, ui, splitPlan, parsePlanDate };
})(window);
