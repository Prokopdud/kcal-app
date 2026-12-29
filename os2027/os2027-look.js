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
    const gid = 'lkRing' + Math.round(size) + (cls || '');
    return `<div class="lk-ring ${cls || ''}" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--os-accent-2)"></stop><stop offset="100%" stop-color="var(--os-accent)"></stop></linearGradient></defs>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--lk-ring-track)" stroke-width="${sw}"></circle>
        <circle class="lk-ring-val" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${gid})" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c - (c * p) / 100).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>
      </svg>
      <div class="lk-ring-txt"><strong style="font-size:${Math.round(size * 0.27)}px">${label}</strong>${sub ? `<span>${sub}</span>` : ''}</div>
    </div>`;
  }

  function dots(done, target) {
    const n = Math.max(1, Math.min(7, Number(target) || 7));
    let out = '';
    for (let i = 0; i < n; i++) out += `<i class="${i < done ? 'on' : ''}"></i>`;
    return `<span class="lk-dots" aria-label="${done} z ${n}">${out}</span>`;
  }

  function habitDoneCount(h) { return (h.days || []).filter(Boolean).length; }

  function habitRows(st, list) {
    const todayIdx = (new Date().getDay() + 6) % 7;
    if (!list.length) return '<p class="os-meta">Zatím tu nic není.</p>';
    return `<div class="lk-list">${list.map((h) => {
      const done = Boolean((h.days || [])[todayIdx]);
      const cnt = habitDoneCount(h);
      return `<div class="lk-row ${done ? 'done' : ''}" data-os-dot="${esc(h.id)}:${todayIdx}" role="button" tabindex="0">
        <span class="os-circle">${done ? '✓' : ''}</span>
        <span class="lk-row-title">${esc(h.title)}</span>
        <span class="lk-row-tail">${dots(cnt, h.targetPerWeek)}<em>${h.targetPerWeek || 7}D</em></span>
      </div>`;
    }).join('')}</div>`;
  }

  function panel(icon, title, right, body, cls) {
    return `<section class="lk-panel ${cls || ''}">
      <header class="lk-panel-head"><span class="lk-ico" aria-hidden="true">${icon}</span><h3>${title}</h3>${right ? `<span class="lk-right">${right}</span>` : ''}</header>
      ${body}
    </section>`;
  }

  function tabsHtml(st) {
    return `<nav class="lk-tabs" role="tablist" aria-label="Pohledy Přehledu">${TABS.map(([id, lbl]) => `<button type="button" role="tab" class="lk-tab ${ui.tab === id ? 'active' : ''}" aria-selected="${ui.tab === id}" data-lk-tab="${id}">${lbl}</button>`).join('')}</nav>`;
  }

  /* ---------- Dnes (Mission: Dnes) ---------- */
  function heroToday(st, score) {
    const now = new Date();
    const doy = dayOfYear(now);
    const total = daysInYear(now.getFullYear());
    const hour = now.getHours();
    const greet = hour < 5 ? 'Dobrou noc.' : hour < 10 ? 'Dobré ráno.' : hour < 18 ? 'Dobrý den.' : 'Dobrý večer.';
    const top = st.top3 || [];
    return `<section class="lk-hero">
      <div class="lk-hero-main">
        <div class="lk-hero-date"><span>${MONTHS[now.getMonth()]}</span><b>${now.getDate()}</b></div>
        <div class="lk-hero-greet">${greet}</div>
        <div class="lk-hero-sub">Top 3: ${top.filter((x) => x.done).length} z ${top.length} hotovo</div>
      </div>
      ${ring(score, 84, score + '<small>%</small>', 'dnes', 'hero')}
      <div class="lk-hero-foot">
        <div class="lk-hero-meta"><span>DEN ${doy} Z ${total}</span><span>${MONTHS_FULL[now.getMonth()]} ${now.getFullYear()}</span></div>
        <div class="lk-year-track"><div style="width:${((doy / total) * 100).toFixed(1)}%"></div></div>
      </div>
    </section>`;
  }

  /* ---------- Tyden (Mission: Tyden) ---------- */
  function weekBoard(st) {
    const dates = weekDates();
    const today = iso(new Date());
    const habits = (st.habits || []).filter((h) => !h.paused);
    const planner = st.planner || [];
    return panel('▦', 'TÝDEN ' + isoWeek(new Date()), 'splněné návyky po dnech', `<div class="lk-week-scroll"><div class="lk-week">${dates.map((d, i) => {
      const di = iso(d);
      const blocks = habits.filter((h) => (h.days || [])[i]).map((h) => `<div class="lk-block lit">${esc(h.title)}</div>`);
      return `<div class="lk-day ${di === today ? 'today' : ''} ${ui.day === i ? 'sel' : ''}" data-lk-day="${i}"><div class="lk-day-name">${DAYS[i]}</div><div class="lk-day-num">${d.getDate()}</div><div class="lk-day-blocks">${blocks.join('') || '<div class="lk-block empty"></div>'}</div></div>`;
    }).join('')}</div></div>${ui.day != null ? dayDetail(st, ui.day) : ''}${todayPlan(st)}`);
  }
  function todayPlan(st) {
    const planner = st.planner || [];
    if (!planner.length) return '';
    const e = st.energy == null ? 65 : st.energy;
    const rows = planner.map((p) => {
      const done = (st.donePlanner || []).includes(p.id);
      return `<div class="lk-row ${done ? 'done' : ''}"><span class="os-circle">${done ? '✓' : ''}</span><span class="lk-row-title">${p.time ? esc(p.time) + ' · ' : ''}${esc(p.title)}</span><span class="lk-row-tail"><em>${esc(p.duration || '')}</em></span></div>`;
    }).join('');
    return `<div style="margin-top:12px"><div class="lk-panel-head"><span class="lk-ico">◷</span><h3>DNEŠNÍ PLÁN</h3><span class="lk-right">energie ${e} %</span></div><div class="lk-list">${rows}</div><button type="button" class="lk-back" style="margin-top:10px" data-os-sec="dnes">Otevřít plán dne ›</button></div>`;
  }

  function dayDetail(st, i) {
    const d = weekDates()[i];
    const habits = (st.habits || []).filter((h) => !h.paused);
    const done = habits.filter((h) => (h.days || [])[i]);
    return `<div class="lk-daydetail"><strong>${DAYS[i]} ${d.getDate()}. ${d.getMonth() + 1}.</strong> ${done.length ? 'Splněno: ' + done.map((h) => esc(h.title)).join(', ') : 'Žádný splněný návyk.'}</div>`;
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
        tiles += `<polygon class="lk-tile ${on ? 'on' : ''}" points="${pts}" style="transition-delay:${(idx * 12)}ms"></polygon>`;
        n++;
      }
    }
    return `<svg class="lk-road" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cesta rokem, rozsvíceno ${lit} z ${total} dlaždic">
      <defs><linearGradient id="lkRoadSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--lk-road-top)"></stop><stop offset="1" stop-color="var(--lk-road-bot)"></stop></linearGradient>
      <linearGradient id="lkTileOn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--os-accent-2)"></stop><stop offset="1" stop-color="var(--os-accent)"></stop></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#lkRoadSky)"></rect>
      <g fill="#fff" opacity="0.7"><circle cx="80" cy="30" r="1.5"></circle><circle cx="180" cy="50" r="1.2"></circle><circle cx="420" cy="26" r="1.6"></circle><circle cx="520" cy="48" r="1.2"></circle><circle cx="330" cy="18" r="1.3"></circle></g>
      <polygon points="0,${hz + 30} 90,${hz - 20} 170,${hz + 20} 260,${hz - 34} 350,${hz + 18} 440,${hz - 26} 530,${hz + 16} 600,${hz - 10} 600,${hz + 40} 0,${hz + 40}" fill="var(--lk-road-mount)" opacity="0.9"></polygon>
      <polygon points="0,${hz + 40} 120,${hz + 2} 230,${hz + 34} 330,${hz - 4} 470,${hz + 36} 600,${hz + 6} 600,${hz + 44} 0,${hz + 44}" fill="var(--lk-road-mount2)"></polygon>
      ${tiles}
    </svg>`;
  }

  function radarMini(st) {
    return '';
  }

  function goalsGrid(st) {
    const goals = st.goals2027 || [];
    if (!goals.length) return '<p class="os-meta">Zatím žádné cíle.</p>';
    return `<div class="lk-goals">${goals.map((g) => {
      const p = Math.max(0, Math.min(100, Math.round((Number(g.current) / Math.max(1, Number(g.target))) * 100)));
      return `<div class="lk-goal" data-lk-goal="${esc(g.id)}"><div class="lk-goal-title">${esc(g.title)}</div><div class="os-goal-track"><div class="os-goal-fill" style="width:${p}%"></div></div><div class="lk-goal-meta">${p} % · ${esc(g.current)} / ${esc(g.target)} ${esc(g.unit || '')}</div></div>`;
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
    return `<div class="lk-heat" aria-label="Rok ${y}, den ${Math.max(0, Math.min(total, todayDoy))} z ${total}">${cells}</div>`;
  }

  function rokHtml(st, score) {
    const seg = [['cesta', 'Cesta'], ['ukoly', 'Úkoly'], ['karty', 'Karty']].map(([id, l]) => `<button type="button" role="tab" class="lk-seg-btn ${ui.rokView === id ? 'active' : ''}" data-lk-rok="${id}">${l}</button>`).join('');
    const top = st.top3 || [];
    const habits = (st.habits || []).filter((h) => !h.paused);
    let body = '';
    if (ui.rokView === 'cesta') {
      body = `<section class="lk-journey">
        ${ring(score, 132, String(score), '', 'big')}
        ${roadSvg(st, score)}
        <div class="lk-journey-card">
          <h3>Odškrtněte a cesta se rozsvítí</h3>
          <div class="lk-list">${top.map((t) => `<div class="lk-row glass ${t.done ? 'done' : ''}" data-os-top3="${esc(t.id)}" role="button" tabindex="0"><span class="os-circle">${t.done ? '✓' : ''}</span><span class="lk-row-title">${esc(t.title)}</span></div>`).join('') || '<p class="os-meta">Top 3 je prázdné.</p>'}</div>
        </div>
      </section>`;
    } else if (ui.rokView === 'ukoly') {
      body = panel('≡', 'SEZNAM', habits.filter((h) => !((h.days || [])[(new Date().getDay() + 6) % 7])).length + ' dnes otevřených', habitRows(st, habits) + '<p class="lk-hint">Klepnutím označíte dnešek. Upravovat, mazat a řadit lze v matici návyků níže.</p>')
        + panel('◎', 'CÍLE 2027', (st.goals2027 || []).length + ' cílů', goalsGrid(st));
    } else {
      const ms = st.milestones || [];
      body = `<div class="lk-cards">
        <div class="lk-panel lk-stat"><span class="os-micro">DNES</span><div class="lk-stat-num">${score}<small>%</small></div><span class="os-meta">skóre dneška</span></div>
        <div class="lk-panel lk-stat"><span class="os-micro">TOP 3</span><div class="lk-stat-num">${top.filter((x) => x.done).length}<small>/${top.length}</small></div><span class="os-meta">hotovo</span></div>
        <div class="lk-panel lk-stat"><span class="os-micro">NÁVYKY</span><div class="lk-stat-num">${habits.filter((h) => (h.days || [])[(new Date().getDay() + 6) % 7]).length}<small>/${habits.length}</small></div><span class="os-meta">dnes splněno</span></div>
        <div class="lk-panel lk-stat"><span class="os-micro">MILNÍKY</span><div class="lk-stat-num">${ms.length}</div><span class="os-meta">${ms.length ? 'nejbližší ' + esc([...ms].sort((a, b) => String(a.date).localeCompare(String(b.date)))[0].title) : 'žádné'}</span></div>
      </div>` + panel('▦', 'ROK 2027', yearLabel(), yearHeat(st, score));
    }
    return `<div class="lk-seg" role="tablist" aria-label="Pohled na rok">${seg}</div><div class="lk-stack">${body}</div>`;
  }

  /* ---------- Oblasti (Sklo: Oblasti) ---------- */
  function spark(vals, kind) {
    const v = vals.length ? vals : [0];
    if (kind === 'bars') {
      const max = Math.max(1, ...v);
      return `<svg class="lk-spark" viewBox="0 0 120 56" aria-hidden="true">${v.map((x, i) => { const h = 6 + (x / max) * 46; return `<rect x="${i * (120 / v.length) + 3}" y="${54 - h}" width="${Math.max(4, 120 / v.length - 7)}" height="${h}" rx="3" fill="var(--os-accent-2)" opacity="${0.55 + 0.45 * (i / v.length)}"></rect>`; }).join('')}</svg>`;
    }
    const max = Math.max(1, ...v), min = Math.min(0, ...v);
    const pts = v.map((x, i) => `${(i / Math.max(1, v.length - 1)) * 112 + 4},${50 - ((x - min) / Math.max(1, max - min)) * 42}`).join(' ');
    return `<svg class="lk-spark" viewBox="0 0 120 56" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"></polyline></svg>`;
  }

  function areaCards(st) {
    const areas = st.areas || [];
    return `<div class="lk-areas">${areas.map((a, i) => {
      const skills = a.skills || [];
      const done = skills.filter((s) => Number(s.mastery) >= 2).length;
      const vals = skills.map((s) => Number(s.mastery) || 0);
      const kind = i % 3;
      const art = kind === 2
        ? '<span class="lk-photos" aria-hidden="true"><i></i><i></i></span>'
        : spark(vals, kind === 0 ? 'bars' : 'line');
      return `<button type="button" class="lk-area tone-${i % 3} ${st.selectedArea === a.id ? 'sel' : ''}" data-lk-area="${esc(a.id)}">
        <span class="lk-area-txt"><strong>${esc(a.label)}</strong><span>${esc(a.nextGoal || (skills.length + ' dovedností'))}</span><em>${done}/${skills.length} zvládnuto ›</em></span>
        ${art}
      </button>`;
    }).join('')}</div>`;
  }

  function gapCard(st) {
    const areas = st.areas || [];
    if (!areas.length) return '';
    return panel('', 'Chci a dělám', '<span class="lk-legend"><i></i> Zvládnuto <i class="b"></i> Zbývá</span>', `<div class="lk-gaps">${areas.map((a) => {
      const p = data().areaProgress(a);
      return `<div class="lk-gap" data-os-area="${esc(a.id)}" role="button" tabindex="0"><div class="lk-gap-col"><div class="lk-gap-done" style="height:${p}%"></div><div class="lk-gap-rest" style="height:${100 - p}%"></div></div><span>${esc(a.shortLabel || a.label)}</span></div>`;
    }).join('')}</div>`);
  }

  function areaDetail(st) {
    const a = (st.areas || []).find((x) => x.id === ui.area);
    if (!a) return '';
    const skills = a.skills || [];
    const p = data().areaProgress(a);
    return `<div class="lk-stack">
      <button type="button" class="lk-back" data-lk-area-back>‹ Oblasti</button>
      <section class="lk-area-hero tone-${Math.max(0, (st.areas || []).indexOf(a)) % 3}"><span class="os-micro">OBLAST</span><h2>${esc(a.label)}</h2><p>${esc(a.nextGoal || '')}</p><div class="os-goal-track"><div class="os-goal-fill" style="width:${p}%"></div></div></section>
      ${panel('≡', 'DOVEDNOSTI', p + ' %', `<div class="lk-list">${skills.map((s) => `<button type="button" class="lk-row ${Number(s.mastery) >= 2 ? 'done' : ''}" data-os-cycle-skill="${esc(a.id)}:${esc(s.id)}"><span class="os-circle">${Number(s.mastery) >= 2 ? '✓' : ''}</span><span class="lk-row-title">${esc(s.text)}</span><span class="lk-row-tail"><em>${Number(s.mastery) || 0}/3</em></span></button>`).join('') || '<p class="os-meta">Zatím žádné dovednosti.</p>'}</div><p class="lk-hint">Klepnutím posunete úroveň dovednosti.</p>`)}
    </div>`;
  }

  function oblastiHtml(st) {
    if (ui.area && (st.areas || []).some((a) => a.id === ui.area)) return areaDetail(st);
    return `<div class="lk-stack">${areaCards(st)}${gapCard(st)}</div>`;
  }

  /* ---------- Prehled (Sklo s Mission) ---------- */
  function overviewChips(st) {
    const areas = st.areas || [];
    return `<div class="lk-chips" role="tablist" aria-label="Oblasti"><button type="button" class="lk-chip active" data-lk-tab="prehled">Přehled</button>${areas.map((a) => `<button type="button" class="lk-chip" data-lk-area-jump="${esc(a.id)}">${esc(a.shortLabel || a.label)}</button>`).join('')}</div>`;
  }

  function renderLook(st, score) {
    if ((st.section || 'home') !== 'home') return '';
    let body = '';
    if (ui.tab === 'prehled') body = overviewChips(st);
    else if (ui.tab === 'dnes') body = `<div class="lk-stack">${heroToday(st, score)}</div>`;
    else if (ui.tab === 'tyden') body = `<div class="lk-stack lk-mission">${weekBoard(st)}</div>`;
    else if (ui.tab === 'rok') body = rokHtml(st, score);
    else if (ui.tab === 'oblasti') body = oblastiHtml(st);
    return `<div class="lk-head" data-lk-view="${ui.tab}">${tabsHtml(st)}</div>${body}`;
  }

  function applyVisibility(screen, st) {
    const home = (st.section || 'home') === 'home';
    screen.dataset.lkTab = home ? ui.tab : 'section';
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
      b.classList.toggle('lk-hidden', hide);
    });
    const studio = screen.querySelector('.os-wrap > .os-card');
    screen.querySelectorAll('.oe-addbar.center').forEach((f) => f.classList.toggle('lk-hidden', home && !editing && ui.tab !== 'prehled'));
  }

  function bind(screen) {
    screen.querySelectorAll('[data-lk-tab]').forEach((b) => b.addEventListener('click', () => {
      ui.tab = b.dataset.lkTab;
      if (ui.tab !== 'oblasti') ui.area = null;
      try { sessionStorage.setItem('os-look-tab', ui.tab); } catch (_e) {}
      root.OS2027.render();
      const sc = document.getElementById('screens'); if (sc) sc.scrollTop = 0;
    }));
    screen.querySelectorAll('[data-lk-rok]').forEach((b) => b.addEventListener('click', () => { ui.rokView = b.dataset.lkRok; root.OS2027.render(); }));
    screen.querySelectorAll('[data-lk-day]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.lkDay); ui.day = ui.day === i ? null : i; root.OS2027.render(); }));
    screen.querySelectorAll('[data-lk-area]').forEach((b) => b.addEventListener('click', () => { ui.area = b.dataset.lkArea; data().state.selectedArea = ui.area; root.OS2027.render(); }));
    screen.querySelectorAll('[data-lk-area-jump]').forEach((b) => b.addEventListener('click', () => { ui.tab = 'oblasti'; ui.area = b.dataset.lkAreaJump; data().state.selectedArea = ui.area; try { sessionStorage.setItem('os-look-tab', ui.tab); } catch (_e) {} root.OS2027.render(); }));
    screen.querySelectorAll('[data-lk-area-back]').forEach((b) => b.addEventListener('click', () => { ui.area = null; root.OS2027.render(); }));
  }
  function enhance(screen, state) {
    const st = data().state;
    applyVisibility(screen, st);
    bind(screen);
  }

  root.OS2027Look = { renderLook, enhance, ui };
})(window);
