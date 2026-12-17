/* Obrazovky Fitka. Od kcal appky bere jen window.KcalApp. */
(function (root) {
  const calc = () => root.GymCalc;
  const data = () => root.FitkoData;
  const charts = () => root.FitkoCharts;
  const ui = {
    theme: 'dark',
    sheet: null,
    q: '',
    rirFor: null,
    range: '3m',
    exerciseId: null,
    bodyTab: 'vaha',
    photoMode: 'side',
    pose: 'front',
    fatigue: 6,
    pr: null,
    rest: null,
    menu: false,
    scope: 'forward',
    setupBlock: null,
    draft: null,
  };
  let route = 'fitko';
  let booted = false;
  let prTimer = null;
  let api = null;
  let noteRenderHold = false;
  let openSwipeId = null;
  let swipeDrag = null;
  let suppressUntil = 0;
  let swipeEpoch = 0;
  let undoSlot = null;
  const SWIPE_OPEN_RATIO = 0.35;
  const SWIPE_DELETE_RATIO = 0.7;
  const SWIPE_FLING = 1.15;
  const SWIPE_AXIS = 8;
  const UNDO_MS = 4000;

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function serieWord(count) {
    const n = Number(count) || 0;
    if (n === 1) return '1 série';
    if (n >= 2 && n <= 4) return `${n} série`;
    return `${n} sérií`;
  }

  function field(n) {
    if (n == null || !Number.isFinite(Number(n))) return '';
    return String(n).replace('.', ',');
  }

  function themeLabel() {
    if (ui.theme === 'light') return 'Světlý';
    if (ui.theme === 'system') return 'Systém';
    return 'Tmavý';
  }

  function applyTheme() {
    const screen = document.getElementById('screen-fitko');
    if (screen) screen.dataset.theme = ui.theme || 'dark';
  }

  function chrome(back, opts) {
    const date = api.formatDate ? api.formatDate(api.todayISO()) : api.todayISO();
    const backBtn = back
      ? `<button type="button" class="fk-back" data-go="${esc(back)}">‹ Zpět</button>`
      : '<div class="fk-logo">Fitko<i>.</i></div>';
    const more = opts && opts.more ? moreButton() : '';
    const row = opts && opts.more && ui.menu ? moreRow() : '';
    return `<div class="fk-head"><div class="fk-head-start">${backBtn}${more}</div><span class="fk-date">${esc(date)}</span><button type="button" class="fk-chip" data-action="theme">${themeLabel()}</button></div>${row}`;
  }

  function moreButton() {
    const open = ui.menu ? 'true' : 'false';
    const controls = ui.menu ? ' aria-controls="fk-discard-menu"' : '';
    return `<button type="button" class="fk-icon fk-more" data-action="menu" aria-label="Další akce" aria-haspopup="menu" aria-expanded="${open}"${controls}>⋯</button>`;
  }

  function moreRow() {
    return `<div class="fk-menu-row" id="fk-discard-menu" role="menu"><button type="button" class="fk-menu-item" role="menuitem" data-action="discard-ask">Zahodit trénink</button></div>`;
  }

  function ring(value, label, sub, color, size, hook) {
    const r = 26;
    const c = 2 * Math.PI * r;
    const offset = (c * (1 - Math.max(0, Math.min(1, value)))).toFixed(2);
    return `<div class="fk-ring-wrap" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--fk-line)" stroke-width="6"></circle>
        <circle ${hook ? `id="${hook}"` : ''} cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset}" transform="rotate(-90 32 32)"></circle>
      </svg>
      <div class="fk-ring-label" ${hook ? 'id="fk-rest-label"' : ''}>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
    </div>`;
  }

  function banners() {
    const bits = [];
    const pending = data().pending || [];
    if (data().offline) bits.push('<div class="fk-banner">Bez sítě. Ukazuji poslední data z telefonu, nový zápis se odešle později.</div>');
    if (pending.some((key) => key !== 'setup')) bits.push('<div class="fk-banner">Část Fitka čeká na další SQL migraci (spánek, míry nebo fotky).</div>');
    if (pending.includes('setup')) bits.push('<div class="fk-banner">Nastavení a schování cviků se tady ukáže hned. Do účtu se uloží až po SQL migraci 20261217120000_exercise_setup.sql.</div>');
    return bits.join('');
  }

  function gearSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"></path></svg>';
  }

  function trashSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"></path></svg>';
  }

  function setupBits(source) {
    if (!source) return [];
    const bits = [];
    if (source.incline_deg != null && source.incline_deg !== '') bits.push(`Sklon ${source.incline_deg}°`);
    if (source.grip) bits.push(source.grip);
    if (source.setup_note) bits.push(source.setup_note);
    return bits;
  }

  function setupHtml(source) {
    const bits = setupBits(source);
    if (!bits.length) return '';
    return `<div class="fk-setup">${bits.map((bit) => `<span>${esc(bit)}</span>`).join('')}</div>`;
  }

  function sinceIso() {
    const today = api.todayISO();
    if (ui.range === '1m') return calc().addDays(today, -30);
    if (ui.range === '1r') return calc().addDays(today, -365);
    if (ui.range === 'all') return '1970-01-01';
    return calc().addDays(today, -92);
  }

  function weightRows() {
    return (api.weights() || [])
      .map((row) => ({ date: String(row.logged_on), kg: Number(row.kg) }))
      .filter((row) => row.date && Number.isFinite(row.kg))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function weightSummary() {
    const rows = weightRows().filter((row) => row.date <= api.todayISO());
    if (!rows.length) return null;
    const avgs = calc().rollingAverage(rows);
    const latest = rows[rows.length - 1];
    const avg = avgs[avgs.length - 1];
    let prev = null;
    const cutoff = calc().addDays(latest.date, -7);
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (rows[i].date <= cutoff) {
        prev = avgs[i];
        break;
      }
    }
    return { latest, avg, delta: prev == null ? null : calc().round(avg - prev, 1) };
  }

  function renderHome() {
    const c = calc();
    const today = api.todayISO();
    const summary = weightSummary();
    const sleep = data().sleepOn(today) || data().sleep.slice().sort((a, b) => String(b.day).localeCompare(String(a.day)))[0];
    const open = data().openSession();
    const last = data().lastFinished();
    const weekStart = c.weekStart(today);
    const days = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map((label, index) => {
      const iso = c.addDays(weekStart, index);
      const done = data().sessions.some((session) => session.ended_at && c.pragueDay(session.started_at) === iso);
      return { label, iso, done, today: iso === today };
    });
    const doneCount = days.filter((day) => day.done).length;
    const bench = data().exercises.find((item) => item.name === 'Bench press');
    const series = bench ? c.seriesForExercise(data().sessions, bench.id).filter((point) => point.e1rm != null) : [];
    const shown = series.slice(-10);
    const prIndex = shown.reduce((best, point, index) => (best < 0 || point.e1rm >= shown[best].e1rm ? index : best), -1);
    const best = series.reduce((max, point) => Math.max(max, point.e1rm || 0), 0);
    const totals = api.dayTotals(today);
    const weightHtml = summary
      ? `<div class="fk-num">${esc(c.formatKg(summary.latest.kg))} <span>kg</span></div>
         <div class="fk-delta">⌀ 7 dní ${esc(c.formatKg(summary.avg))}${summary.delta == null ? '' : ` · ${summary.delta > 0 ? '+' : ''}${esc(c.formatNum(summary.delta, 1))}`}</div>`
      : '<p class="fk-note">Ještě není zapsaná.</p>';
    const sleepHours = sleep && sleep.sleep_hours != null ? sleep.sleep_hours : null;
    const sleepHtml = sleepHours == null
      ? '<p class="fk-note">Bere se z Obsidianu.</p>'
      : `<div class="fk-sleep">${ring(Math.min(1, sleepHours / 8), String(sleepHours).replace('.', ','), 'spánek', 'var(--fk-sleep)', 54)}
          <div><div class="fk-label">Obsidian</div><div style="font-size:12.5px;font-weight:700">${sleep.energy ? `energie ${sleep.energy}/10` : 'spánek'}</div></div></div>`;
    const lastLine = last
      ? `Naposledy: ${last.title} · ${api.formatDate(c.pragueDay(last.started_at))}`
      : 'První trénink';
    const cta = open
      ? `<button type="button" class="fk-cta" data-action="continue"><span><strong>▶ Pokračovat</strong><small>${esc(open.title)}</small></span></button>`
      : `<button type="button" class="fk-cta" data-action="repeat"><span><strong>▶ Začít trénink</strong><small>${esc(lastLine)}</small></span><span class="fk-cta-chip">Zopakovat</span></button>`;
    const chart = shown.length >= 2
      ? charts().spark({
        data: shown.map((point) => point.e1rm),
        h: 72,
        prIndex,
        labels: [api.formatDate(shown[0].date), api.formatDate(shown[shown.length - 1].date)],
        label: 'Odhad maxima bench pressu',
      })
      : '<p class="fk-note">Až budou aspoň dva tréninky, objeví se křivka.</p>';
    return `<div class="fk-stack">
      ${chrome()}
      ${banners()}
      <div class="fk-grid-2">
        <button type="button" class="fk-card" data-action="weight" style="text-align:left">
          <div class="fk-label">Váha ráno</div>${weightHtml}
        </button>
        <div class="fk-card">${sleepHtml}</div>
      </div>
      ${cta}
      ${last && !open ? '<button type="button" class="fk-btn-ghost" data-action="empty">Prázdný trénink</button>' : ''}
      <div class="fk-card">
        <div class="fk-row"><div class="fk-title">Tento týden</div><span class="fk-chip accent">${doneCount} ${doneCount === 1 ? 'trénink' : doneCount >= 2 && doneCount <= 4 ? 'tréninky' : 'tréninků'}</span></div>
        <div class="fk-week">${days.map((day) => `<div class="fk-day"><div class="fk-dot${day.done ? ' on' : ''}${day.today ? ' today' : ''}">${day.done ? '✓' : ''}</div>${day.label}</div>`).join('')}</div>
      </div>
      <div class="fk-card">
        <div class="fk-row"><div class="fk-title">Bench press · e1RM</div>${best ? `<span class="fk-chip pr">PR ${esc(c.formatKg(best))} kg</span>` : ''}</div>
        ${chart}
      </div>
      <button type="button" class="fk-card fk-row" data-go="prehled" style="width:100%;text-align:left">
        <div><div class="fk-label">Dnes z jídelníčku</div><div class="fk-title">${esc(c.formatNum(totals.kcal, 0))} kcal · ${esc(c.formatNum(totals.protein, 0))} g bílkovin</div></div>
        <span class="fk-chip">Dnes ›</span>
      </button>
      <div class="fk-links">
        <button type="button" data-go="fitko/progres">Progres</button>
        <button type="button" data-go="fitko/telo">Tělo</button>
        <button type="button" data-go="fitko/historie">Historie</button>
      </div>
      ${sheetHtml()}
    </div>`;
  }

  function workoutSession() {
    const parts = route.split('/');
    if (parts[2]) return data().sessionById(parts[2]);
    return data().openSession();
  }

  function renderStart() {
    const last = data().lastFinished();
    return `<div class="fk-stack">
      ${chrome('fitko')}
      <div class="fk-card"><div class="fk-title">Nový trénink</div><p class="fk-note">Série se předvyplní z minula. Stačí je odškrtnout, nebo číslo upravit.</p></div>
      ${last ? `<button type="button" class="fk-cta" data-action="repeat"><span><strong>Zopakovat ${esc(last.title)}</strong><small>${esc(api.formatDate(calc().pragueDay(last.started_at)))}</small></span></button>` : ''}
      <button type="button" class="fk-btn" data-action="empty">Prázdný trénink</button>
    </div>`;
  }

  function renderWorkout() {
    const session = workoutSession();
    if (!session) return renderStart();
    const c = calc();
    const totals = c.sessionTotals(session);
    const elapsed = session.ended_at
      ? new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()
      : Date.now() - new Date(session.started_at).getTime();
    const blocks = session.exercises.map((block) => {
      const name = data().blockLabel(block);
      const active = block.sets.find((set) => !set.completed);
      const rows = block.sets.map((set, index) => {
        const pr = set.completed ? c.prAgainst(set, data().priorSets(block.exercise_id, set.id)) : null;
        const state = set.completed ? 'done' : (active && active.id === set.id ? 'active' : '');
        const prev = prevLabel(session, block.exercise_id, set.set_index);
        const rirOpen = ui.rirFor === set.id;
        const open = openSwipeId === set.id;
        return `${swipeWrap(set.id, 'set', open, `Smazat sérii ${index + 1}`, `<div class="fk-swipe-face fk-set ${state}">
          <span class="n">${index + 1}</span>
          <span class="prev">${esc(prev)}${pr ? '<span class="pr"> · PR</span>' : ''}${set.set_type === 'warmup' ? ' · rozcvička' : ''}</span>
          <input data-set="${set.id}" data-field="kg" inputmode="decimal" autocomplete="off" aria-label="Kilogramy" value="${esc(field(set.weight_kg))}" />
          <input data-set="${set.id}" data-field="reps" inputmode="numeric" autocomplete="off" aria-label="Opakování" value="${esc(field(set.reps))}" />
          <button type="button" class="fk-rir" data-action="rir" data-set="${set.id}" aria-label="RIR">${set.rir == null ? '–' : set.rir}</button>
          <button type="button" class="fk-check${set.completed ? ' on' : ''}" data-action="check" data-set="${set.id}" aria-label="Odškrtnout sérii">${set.completed ? '✓' : ''}</button>
        </div>`)}${rirOpen ? `<div class="fk-rir-pick">${[0, 1, 2, 3, 4].map((n) => `<button type="button" data-action="rir-set" data-set="${set.id}" data-rir="${n}" class="${set.rir === n ? 'on' : ''}">${n}</button>`).join('')}<button type="button" data-action="rir-set" data-set="${set.id}" data-rir="">×</button></div>` : ''}`;
      }).join('');
      const prevNote = previousNoteText(session, block);
      return `<div class="fk-card" data-exercise-card="${block.id}">
        <div class="fk-ex-head">
          <div class="fk-ex-id">
            <div class="fk-ex-name">${esc(name)}</div>
            ${setupHtml(block)}
          </div>
          <div class="fk-ex-tools">
            <button type="button" class="fk-gear" data-action="setup" data-block="${block.id}" aria-label="Nastavení cviku">${gearSvg()}</button>
            <button type="button" class="fk-link" data-go="fitko/cvik/${esc(block.exercise_id)}">Historie ›</button>
          </div>
        </div>
        <div class="fk-sethead"><span></span><span>Minule</span><span>kg</span><span>opak.</span><span>RIR</span><span></span></div>
        ${rows || '<p class="fk-note">Zatím žádná série.</p>'}
        ${prevNote ? `<p class="fk-prev-note">Minule: ${esc(prevNote)}</p>` : ''}
        <input type="text" class="fk-ex-note" maxlength="500" data-field="ex-note" data-block="${block.id}" placeholder="Poznámka k cviku…" aria-label="${esc(`Poznámka k cviku ${name}`)}" value="${esc(block.notes || '')}" autocomplete="off" enterkeyhint="done" />
        <div class="fk-row">
          <button type="button" class="fk-link" data-action="add-set" data-block="${block.id}">+ série</button>
          <button type="button" class="fk-muted-link" data-action="warmup" data-set="${(active || block.sets[block.sets.length - 1] || {}).id || ''}">Rozcvička</button>
          <button type="button" class="fk-muted-link" data-action="remove-exercise" data-block="${block.id}">Smazat cvik</button>
        </div>
      </div>`;
    }).join('');
    const rest = ui.rest && !session.ended_at ? renderRest() : '';
    const pr = ui.pr ? `<div class="fk-pr-banner"><span aria-hidden="true">🏆</span><div><strong>Nový rekord!</strong><div class="fk-note">${esc(ui.pr.text)}</div></div></div><div class="fk-confetti" aria-hidden="true">${confetti()}</div>` : '';
    return `<div class="fk-stack" data-session="${session.id}">
      ${chrome('fitko', session.ended_at ? null : { more: true })}
      <div class="fk-work-top">
        <div style="flex:1">
          <input data-field="title" data-session="${session.id}" aria-label="Název tréninku" value="${esc(session.title)}" />
          <div class="fk-note"><span id="fk-elapsed">${esc(c.formatClock(elapsed))}</span> · ${serieWord(totals.sets)} · ${esc(c.formatNum(totals.tonnage, 0))} kg</div>
        </div>
        ${session.ended_at ? '' : '<button type="button" class="fk-btn" data-action="finish-open">Dokončit</button>'}
      </div>
      ${rest}${pr}${blocks}
      <button type="button" class="fk-btn" data-action="add-exercise">Přidat cvik</button>
      ${sheetHtml(session)}
    </div>`;
  }

  function previousNoteText(session, block) {
    const prev = data().previousBlock(block.exercise_id, session.started_at);
    const text = prev ? String(prev.notes || '').trim() : '';
    if (!text || text === String(block.notes || '').trim()) return '';
    return text;
  }

  function prevLabel(session, exerciseId, setIndex) {
    const prev = data().previousBlock(exerciseId, session.started_at);
    const set = prev && prev.sets.find((item) => item.set_index === setIndex);
    if (!set || set.weight_kg == null) return '—';
    return `${calc().formatKg(set.weight_kg)} × ${set.reps == null ? '—' : set.reps}`;
  }

  function renderRest() {
    const left = Math.max(0, ui.rest.endsAt - Date.now());
    const ratio = ui.rest.total ? 1 - left / ui.rest.total : 1;
    return `<div class="fk-rest${left <= 0 ? ' done' : ''}" id="fk-rest">
      ${ring(ratio, calc().formatClock(left), 'pauza', 'var(--fk-accent)', 46, 'fk-rest-ring')}
      <div class="fk-rest-meta"><strong>${left <= 0 ? 'Pauza hotová' : 'Pauza po sérii'}</strong><div class="fk-note">${esc(ui.rest.label || '')}</div></div>
      <button type="button" data-action="rest-add">+30 s</button>
    </div>`;
  }

  function confetti() {
    const colors = ['var(--fk-accent)', 'var(--fk-pr)', 'var(--fk-good)', 'var(--fk-sleep)'];
    return Array.from({ length: 10 }, (_, i) => `<i style="left:${8 + i * 9}%;background:${colors[i % 4]};animation-delay:${i * 30}ms"></i>`).join('');
  }

  function rangeChips() {
    return ['1m', '3m', '1r'].map((key) => {
      const label = key === '1m' ? '1M' : key === '3m' ? '3M' : '1R';
      return `<button type="button" class="fk-chip${ui.range === key ? ' on' : ''}" data-action="range" data-range="${key}">${label}</button>`;
    }).join('');
  }

  function renderProgress() {
    const c = calc();
    const id = ensureExercise();
    const meta = data().exerciseById(id);
    const from = sinceIso();
    const series = c.seriesForExercise(data().sessions, id).filter((point) => point.date >= from && point.e1rm != null);
    const prIndex = series.reduce((best, point, index) => (best < 0 || point.e1rm >= series[best].e1rm ? index : best), -1);
    const first = series[0];
    const last = series[series.length - 1];
    const delta = first && last ? c.round(last.e1rm - first.e1rm, 1) : null;
    const chart = series.length >= 2
      ? charts().spark({
        data: series.map((point) => point.e1rm),
        h: 96,
        prIndex,
        labels: [api.formatDate(series[0].date), api.formatDate(series[series.length - 1].date)],
        label: `e1RM ${data().exerciseLabel(meta)}`,
      })
      : '<p class="fk-note">Na tohle období ještě nejsou dvě měření.</p>';
    const options = data().exercises.filter((item) => progressChoice(item) || item.id === id).map((item) => `<option value="${item.id}"${item.id === id ? ' selected' : ''}>${esc(data().exerciseLabel(item))}</option>`).join('');
    const weekStart = c.weekStart(api.todayISO());
    const volume = c.muscleVolume(data().sessions, weekStart, c.addDays(weekStart, 6), Object.fromEntries(data().exercises.map((item) => [item.id, item])));
    const maxVol = Math.max(8, ...Object.values(volume), 1);
    const bars = root.FitkoCatalog.MUSCLES.map(([key, label]) => {
      const value = volume[key] || 0;
      if (!value) return '';
      return `<div class="fk-bar"><span>${esc(label)}</span><div class="fk-track"><i style="width:${Math.min(100, (value / maxVol) * 100)}%"></i></div><b>${esc(c.formatNum(value, value % 1 ? 1 : 0))}</b></div>`;
    }).join('');
    const prs = prList();
    return `<div class="fk-stack">
      ${chrome('fitko')}
      <div class="fk-seg">
        <button type="button" class="on" data-go="fitko/progres">Cviky</button>
        <button type="button" data-go="fitko/telo">Tělo</button>
        <button type="button" data-go="fitko/spolecne">Jídlo + fitko</button>
      </div>
      <div class="fk-card">
        <div class="fk-row">
          <select id="fk-ex" aria-label="Cvik">${options}</select>
          <div style="display:flex;gap:4px">${rangeChips()}</div>
        </div>
        <div class="fk-row" style="margin-top:8px;align-items:baseline">
          <div class="fk-num">${last ? `${esc(c.formatKg(last.e1rm))} <span>kg e1RM</span>` : '<span>zatím bez odhadu</span>'}</div>
          ${delta == null ? '' : `<span class="fk-delta">${delta > 0 ? '▲' : delta < 0 ? '▼' : '·'} ${esc(c.formatNum(Math.abs(delta), 1))}</span>`}
        </div>
        ${chart}
        <p class="fk-note">Epley, jen série do 10 opakování. Je to trend, ne skutečné maximum. Při bolesti se obrať na odborníka.</p>
      </div>
      <div class="fk-card">
        <div class="fk-row"><div class="fk-title">Série za týden / sval</div><span class="fk-note">${esc(api.formatDate(weekStart))}–${esc(api.formatDate(c.addDays(weekStart, 6)))}</span></div>
        <div class="fk-bars">${bars || '<p class="fk-note">Tento týden ještě bez dokončeného tréninku.</p>'}</div>
      </div>
      <div class="fk-card">
        <div class="fk-title">Osobní rekordy</div>
        ${prs || '<p class="fk-note">Jakmile odškrtneš sérii, rekord se spočítá sám.</p>'}
      </div>
    </div>`;
  }

  function progressChoice(item) {
    if (!data().isHidden(item.id)) return true;
    return data().sessions.some((session) => session.exercises.some((block) => block.exercise_id === item.id));
  }

  function ensureExercise() {
    if (ui.exerciseId && data().exerciseById(ui.exerciseId)) return ui.exerciseId;
    const bench = data().exercises.find((item) => item.name === 'Bench press');
    ui.exerciseId = bench ? bench.id : (data().exercises[0] && data().exercises[0].id);
    return ui.exerciseId;
  }

  function prList() {
    const rows = [];
    data().exercises.forEach((exercise) => {
      const sets = [];
      data().sessions.forEach((session) => {
        session.exercises.forEach((block) => {
          if (block.exercise_id !== exercise.id) return;
          block.sets.forEach((set) => sets.push(Object.assign({ at: session.started_at }, set)));
        });
      });
      const best = calc().bestWeightSet(sets);
      if (!best) return;
      const when = best.set.at ? calc().pragueDay(best.set.at) : '';
      rows.push({
        weight: best.weight_kg,
        html: `<button type="button" class="fk-hit" data-go="fitko/cvik/${exercise.id}"><span>${esc(data().exerciseLabel(exercise))}</span><span><span class="fk-chip pr">${esc(calc().formatKg(best.weight_kg))} × ${best.reps}</span> <span class="fk-note">${when ? esc(api.formatDate(when)) : ''}</span></span></button>`,
      });
    });
    rows.sort((a, b) => b.weight - a.weight);
    return rows.slice(0, 6).map((row) => row.html).join('');
  }

  function renderShared() {
    const c = calc();
    const today = api.todayISO();
    const start = c.addDays(today, -13);
    let trainKcal = [];
    let restKcal = [];
    let trainP = [];
    let restP = [];
    let trainDays = 0;
    for (let i = 0; i < 14; i += 1) {
      const day = c.addDays(start, i);
      const intake = dayIntake(day);
      const trained = data().sessionsOn(day).some((session) => session.ended_at);
      if (trained) trainDays += 1;
      if (!intake.logged) continue;
      (trained ? trainKcal : restKcal).push(intake.kcal);
      (trained ? trainP : restP).push(intake.protein);
    }
    const avg = (list) => (list.length ? Math.round(list.reduce((sum, n) => sum + n, 0) / list.length) : null);
    const summary = weightSummary();
    return `<div class="fk-stack">
      ${chrome('fitko')}
      <div class="fk-seg">
        <button type="button" data-go="fitko/progres">Cviky</button>
        <button type="button" data-go="fitko/telo">Tělo</button>
        <button type="button" class="on">Jídlo + fitko</button>
      </div>
      <div class="fk-card">
        <div class="fk-title">Posledních 14 dní</div>
        <p class="fk-note">${trainDays} tréninkových dní. Dny bez jídla se do průměru nepočítají.</p>
        <div class="fk-hit"><span>kcal v tréninkový den</span><b>${avg(trainKcal) == null ? '—' : esc(calc().formatNum(avg(trainKcal), 0))}</b></div>
        <div class="fk-hit"><span>kcal v den bez tréninku</span><b>${avg(restKcal) == null ? '—' : esc(calc().formatNum(avg(restKcal), 0))}</b></div>
        <div class="fk-hit"><span>bílkoviny v tréninkový den</span><b>${avg(trainP) == null ? '—' : `${esc(calc().formatNum(avg(trainP), 0))} g`}</b></div>
        <div class="fk-hit"><span>bílkoviny v den bez tréninku</span><b>${avg(restP) == null ? '—' : `${esc(calc().formatNum(avg(restP), 0))} g`}</b></div>
        <div class="fk-hit"><span>změna ⌀ váhy za 7 dní</span><b>${summary && summary.delta != null ? esc(c.formatNum(summary.delta, 1)) + ' kg' : '—'}</b></div>
        <p class="fk-note">Souvislost není příčina. Grafy ukazují trendy, ne závěry.</p>
      </div>
    </div>`;
  }

  function dayIntake(day) {
    const row = (data().overview || []).find((item) => String(item.day) === day);
    if (row && row.kcal != null) return { kcal: Number(row.kcal), protein: Number(row.protein_g) || 0, logged: true };
    const totals = api.dayTotals(day);
    return { kcal: totals.kcal, protein: totals.protein, logged: totals.kcal > 0 };
  }

  function renderBody() {
    const tab = ui.bodyTab;
    const seg = `<div class="fk-seg">
      <button type="button" class="${tab === 'vaha' ? 'on' : ''}" data-action="body" data-tab="vaha">Váha</button>
      <button type="button" class="${tab === 'miry' ? 'on' : ''}" data-action="body" data-tab="miry">Míry</button>
      <button type="button" class="${tab === 'fotky' ? 'on' : ''}" data-action="body" data-tab="fotky">Fotky</button>
    </div>`;
    return `<div class="fk-stack">
      ${chrome('fitko')}
      ${seg}
      ${tab === 'miry' ? renderMeasures() : tab === 'fotky' ? renderPhotos() : renderWeightChart()}
      ${sheetHtml()}
    </div>`;
  }

  function renderWeightChart() {
    const rows = weightRows().filter((row) => row.date >= sinceIso() && row.date <= api.todayISO());
    const avgs = rows.length ? calc().rollingAverage(rows) : [];
    const chart = rows.length >= 2
      ? charts().spark({
        data: rows.map((row) => row.kg),
        avg: avgs,
        h: 88,
        labels: [api.formatDate(rows[0].date), api.formatDate(rows[rows.length - 1].date)],
        label: 'Tělesná váha',
      })
      : '<p class="fk-note">Až budou dvě váhy, nakreslí se křivka.</p>';
    return `<div class="fk-card">
      <div class="fk-row"><div class="fk-title">Tělesná váha</div><div style="display:flex;gap:4px">${rangeChips()}</div></div>
      <p class="fk-note">● denní &nbsp;<span style="color:var(--fk-accent)">— ⌀ 7 dní</span></p>
      ${chart}
      <button type="button" class="fk-btn" data-action="weight">Zapsat váhu</button>
    </div>`;
  }

  function renderMeasures() {
    const rows = data().measurements.slice().sort((a, b) => String(a.measured_on).localeCompare(String(b.measured_on)));
    const latest = rows[rows.length - 1];
    const first = rows[0];
    const cells = [
      ['Pas', 'waist_cm'],
      ['Hrudník', 'chest_cm'],
      ['Paže', 'arm_l_cm'],
    ].map(([label, key]) => {
      const now = latest && latest[key] != null ? Number(latest[key]) : null;
      const was = first && first !== latest && first[key] != null ? Number(first[key]) : null;
      const delta = now != null && was != null ? calc().round(now - was, 1) : null;
      return `<div class="fk-card"><div class="fk-label">${label}</div><strong>${now == null ? '—' : `${esc(calc().formatKg(now))} cm`}</strong><div class="fk-note">${delta == null ? '' : `${delta > 0 ? '+' : ''}${esc(calc().formatNum(delta, 1))} / období`}</div></div>`;
    }).join('');
    const list = data().measurements.map((row) => `<div class="fk-hit"><span>${esc(api.formatDate(row.measured_on))}</span><button type="button" class="fk-muted-link" data-action="delete-measure" data-id="${row.id}">Smazat</button></div>`).join('');
    return `<div class="fk-metrics">${cells}</div><div class="fk-card">${list || '<p class="fk-note">Míry zatím nejsou. Jednou za týden až dva stačí.</p>'}<button type="button" class="fk-btn" data-action="measure">Zapsat míry</button></div>`;
  }

  function renderPhotos() {
    const pose = ui.pose;
    const photos = data().photos.filter((item) => item.pose === pose).slice().sort((a, b) => String(a.taken_on).localeCompare(String(b.taken_on)));
    const older = photos[Math.max(0, photos.length - 2)];
    const newer = photos[photos.length - 1];
    const poseChips = [['front', 'přední'], ['side', 'bok'], ['back', 'záda']].map(([key, label]) =>
      `<button type="button" class="fk-chip${pose === key ? ' on' : ''}" data-action="pose" data-pose="${key}">${label}</button>`
    ).join('');
    const modes = [['side', 'Vedle sebe'], ['slider', 'Posuvník']].map(([key, label]) =>
      `<button type="button" class="fk-chip${ui.photoMode === key ? ' on' : ''}" data-action="photo-mode" data-mode="${key}">${label}</button>`
    ).join('');
    let view = '<p class="fk-note">Stejné místo, světlo a vzdálenost. Fotka se zmenší v telefonu a uloží jen k tobě.</p>';
    if (newer && ui.photoMode === 'slider' && older && older !== newer) {
      view = `<div class="fk-slider">
        <img data-photo="${older.id}" alt="" />
        <img id="fk-front" data-photo="${newer.id}" alt="" style="clip-path: inset(0 ${100 - 55}% 0 0)" />
        <input type="range" min="0" max="100" value="55" data-field="slider" aria-label="Posuvník porovnání" />
      </div>`;
    } else if (newer) {
      const pair = [older && older !== newer ? older : null, newer].filter(Boolean);
      view = `<div class="fk-photo-grid">${pair.map((photo) => `<div><div class="fk-photo">${silhouette()}<img data-photo="${photo.id}" alt="" /></div><div class="fk-note" style="text-align:center">${esc(api.formatDate(photo.taken_on))}${photo.weight_kg_snapshot ? ` · ${esc(calc().formatKg(photo.weight_kg_snapshot))} kg` : ''}</div></div>`).join('')}</div>`;
    } else {
      view = `<div class="fk-photo">${silhouette()}</div><p class="fk-note">Zatím žádná fotka v téhle póze.</p>`;
    }
    return `<div class="fk-card">
      <div class="fk-row"><div class="fk-title">Porovnání</div><div style="display:flex;gap:4px">${poseChips}</div></div>
      ${view}
      <div class="fk-row" style="margin-top:8px">${modes}</div>
      <label class="fk-btn" style="display:block;text-align:center;margin-top:8px">Přidat fotku
        <input id="fk-photo-file" type="file" accept="image/*" hidden />
      </label>
    </div>`;
  }

  function silhouette() {
    return '<svg viewBox="0 0 80 140" width="70%" aria-hidden="true"><circle cx="40" cy="22" r="12" fill="var(--fk-muted)" opacity="0.45"></circle><path d="M22 40 Q40 32 58 40 L64 78 L52 80 L50 132 L42 132 L40 92 L38 132 L30 132 L28 80 L16 78 Z" fill="var(--fk-muted)" opacity="0.45"></path></svg>';
  }

  function renderHistory() {
    const groups = data().sessions.map((session) => {
      const totals = calc().sessionTotals(session);
      const day = calc().pragueDay(session.started_at);
      const open = session.ended_at ? '' : ' · rozjeté';
      return `<button type="button" class="fk-hit" data-go="fitko/trenink/${session.id}"><span><b>${esc(session.title)}</b><span class="fk-note"> ${esc(api.formatDate(day))}${open}</span></span><span class="fk-note">${serieWord(totals.sets)} · ${esc(calc().formatNum(totals.tonnage, 0))} kg</span></button>`;
    }).join('');
    return `<div class="fk-stack">${chrome('fitko')}<div class="fk-card">${groups || '<p class="fk-note">Historie je prázdná.</p>'}</div></div>`;
  }

  function renderExercise(id) {
    const meta = data().exerciseById(id);
    const series = calc().seriesForExercise(data().sessions, id);
    const chart = series.filter((point) => point.e1rm != null).length >= 2
      ? charts().spark({
        data: series.filter((point) => point.e1rm != null).map((point) => point.e1rm),
        h: 88,
        label: meta ? meta.name : 'Cvik',
      })
      : '';
    const lines = [];
    data().sessions.forEach((session) => {
      const block = session.exercises.find((item) => item.exercise_id === id);
      if (!block) return;
      const text = block.sets.filter((set) => set.completed && set.set_type !== 'warmup').map((set) => `${calc().formatKg(set.weight_kg)}×${set.reps}`).join(' · ');
      const note = String(block.notes || '').trim();
      if (!text && !note) return;
      const right = text ? `<span class="fk-note">${esc(text)}</span>` : '';
      lines.push(`<div class="fk-hit"><span>${esc(api.formatDate(calc().pragueDay(session.started_at)))}</span>${right}</div>${note ? `<p class="fk-saved-note">${esc(note)}</p>` : ''}`);
    });
    const profile = data().profileFor(id);
    return `<div class="fk-stack">${chrome('fitko/progres')}<div class="fk-card"><div class="fk-title">${esc(data().exerciseLabel(meta))}</div>${setupHtml(profile)}${chart}${lines.join('') || '<p class="fk-note">Zatím bez sérií.</p>'}</div></div>`;
  }

  function sheetHtml(session) {
    if (ui.sheet === 'exercise') return exerciseSheet(session);
    if (ui.sheet === 'custom') return customSheet();
    if (ui.sheet === 'finish') return finishSheet(session);
    if (ui.sheet === 'weight') return weightSheet();
    if (ui.sheet === 'measure') return measureSheet();
    if (ui.sheet === 'discard') return discardSheet();
    if (ui.sheet === 'setup') return setupSheet();
    return '';
  }

  function discardSheet() {
    return `<div class="fk-confirm">
      <div class="fk-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fk-discard-title" aria-describedby="fk-discard-copy">
        <div class="fk-title" id="fk-discard-title">Zahodit celý trénink?</div>
        <p class="fk-note" id="fk-discard-copy">Série, váhy i poznámky z tohohle tréninku zmizí. Vrátit to nepůjde.</p>
        <div class="fk-dialog-actions">
          <button type="button" class="fk-btn-ghost" data-action="discard-cancel">Zrušit</button>
          <button type="button" class="fk-btn fk-btn-danger" data-action="discard">Zahodit trénink</button>
        </div>
      </div>
    </div>`;
  }

  function exerciseSheet(session) {
    return `<div class="fk-modal" role="dialog" aria-modal="true" aria-label="Přidat cvik">
      <button type="button" class="fk-modal-back" data-action="close-sheet" aria-label="Zavřít"></button>
      <div class="fk-sheet">
        <div class="fk-row"><div class="fk-title">Přidat cvik</div><button type="button" class="fk-link" data-action="close-sheet">Zavřít</button></div>
        <input class="fk-search" data-field="search" placeholder="Hledat bez diakritiky" value="${esc(ui.q)}" aria-label="Hledat cvik" />
        <p class="fk-note">Doleva řádek odhalí Smazat. Cvik s historií se jen schová, staré tréninky zůstanou.</p>
        <div id="fk-ex-list">${exerciseResults(session)}</div>
        <button type="button" class="fk-btn-ghost" data-action="custom">+ Vlastní cvik</button>
      </div>
    </div>`;
  }

  function exerciseResults(session) {
    const q = calc().fold(ui.q);
    const recent = data().recentExerciseIds();
    let list = data().exercises.filter((item) => !data().isHidden(item.id));
    if (!q) {
      list.sort((a, b) => {
        const ia = recent.indexOf(a.id);
        const ib = recent.indexOf(b.id);
        if (ia === -1 && ib === -1) return data().exerciseLabel(a).localeCompare(data().exerciseLabel(b), 'cs');
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    } else {
      list = list.filter((item) => {
        const label = data().exerciseLabel(item);
        return calc().fold(label).includes(q) || calc().fold(item.name).includes(q);
      });
    }
    const sid = session ? session.id : (workoutSession() || {}).id || '';
    const rows = list.slice(0, 30).map((item) => {
      const open = openSwipeId === item.id;
      const label = data().exerciseLabel(item);
      return swipeWrap(item.id, 'exercise', open, `Smazat cvik ${label}`, `<button type="button" class="fk-swipe-face fk-hit" data-action="pick" data-session="${sid}" data-exercise="${item.id}"><span>${esc(label)}</span><span class="fk-note">${esc(root.FitkoCatalog.muscleLabel(item.muscle))}</span></button>`);
    }).join('');
    return rows || '<p class="fk-note">Nic jsem nenašel.</p>';
  }

  function workoutBlock(id) {
    const session = workoutSession();
    if (!session) return null;
    return session.exercises.find((item) => item.id === id) || null;
  }

  function setupField(key, fallback) {
    if (ui.draft && Object.prototype.hasOwnProperty.call(ui.draft, key)) return ui.draft[key];
    return fallback;
  }

  function readSetupDraft() {
    const name = document.getElementById('fk-setup-name');
    if (!name) return;
    ui.draft = {
      name: name.value,
      incline: document.getElementById('fk-setup-incline').value,
      grip: document.getElementById('fk-setup-grip').value,
      setup: document.getElementById('fk-setup-pos').value,
    };
  }

  function setupSheet() {
    const block = workoutBlock(ui.setupBlock);
    if (!block) return '';
    const name = setupField('name', data().blockLabel(block));
    const incline = setupField('incline', block.incline_deg == null ? '' : String(block.incline_deg));
    const grip = setupField('grip', block.grip || '');
    const pos = setupField('setup', block.setup_note || '');
    const choice = (key, title, text) => `<button type="button" class="fk-choice${ui.scope === key ? ' on' : ''}" data-action="scope" data-scope="${key}" aria-pressed="${ui.scope === key ? 'true' : 'false'}"><strong>${title}</strong><span>${text}</span></button>`;
    return `<div class="fk-modal" role="dialog" aria-modal="true" aria-labelledby="fk-setup-title">
      <button type="button" class="fk-modal-back" data-action="close-sheet" aria-label="Zavřít"></button>
      <div class="fk-sheet">
        <div class="fk-row"><div class="fk-title" id="fk-setup-title">Nastavení cviku</div><button type="button" class="fk-link" data-action="close-sheet">Zavřít</button></div>
        <label class="fk-field"><span>Název cviku</span><input id="fk-setup-name" maxlength="120" autocomplete="off" value="${esc(name)}" /></label>
        <label class="fk-field"><span>Sklon</span><span class="fk-inline"><input id="fk-setup-incline" inputmode="numeric" autocomplete="off" placeholder="30" value="${esc(incline)}" aria-label="Sklon ve stupních" /><em>°</em></span></label>
        <label class="fk-field"><span>Úchop / adaptér</span><input id="fk-setup-grip" maxlength="40" autocomplete="off" placeholder="Široký úchop" value="${esc(grip)}" /></label>
        <label class="fk-field"><span>Nastavení / pozice</span><input id="fk-setup-pos" maxlength="60" autocomplete="off" placeholder="Sedadlo 4" value="${esc(pos)}" /></label>
        <div class="fk-label">Použít na</div>
        ${choice('all', 'Všechny záznamy tohoto cviku', 'Minulé, dnešní i příští tréninky.')}
        ${choice('forward', 'Jen odteď (tento a budoucí tréninky)', 'Starší tréninky zůstanou, jak jsou.')}
        <button type="button" class="fk-btn" data-action="save-setup" data-block="${block.id}">Uložit</button>
        <button type="button" class="fk-btn-ghost" data-action="close-sheet">Zrušit</button>
      </div>
    </div>`;
  }

  function customSheet() {
    const options = root.FitkoCatalog.MUSCLES.map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join('');
    return `<div class="fk-sheet"><div class="fk-title">Vlastní cvik</div>
      <input id="fk-custom-name" placeholder="Název" maxlength="120" aria-label="Název cviku" />
      <select id="fk-custom-muscle" aria-label="Sval">${options}</select>
      <button type="button" class="fk-btn" data-action="save-custom">Uložit cvik</button>
      <button type="button" class="fk-btn-ghost" data-action="close-sheet">Zrušit</button></div>`;
  }

  function finishSheet(session) {
    if (!session) return '';
    const totals = calc().sessionTotals(session);
    const today = api.dayTotals(api.todayISO());
    const scale = Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `<button type="button" class="${ui.fatigue === n ? 'on' : ''}" data-action="fatigue" data-n="${n}">${n}</button>`).join('');
    return `<div class="fk-sheet"><div class="fk-title">Souhrn</div>
      <p class="fk-note">${esc(calc().formatClock(Date.now() - new Date(session.started_at).getTime()))} · ${serieWord(totals.sets)} · ${esc(calc().formatNum(totals.tonnage, 0))} kg</p>
      <div class="fk-label">Únava po tréninku</div>
      <div class="fk-scale">${scale}</div>
      <textarea id="fk-notes" maxlength="2000" placeholder="Poznámka">${esc(session.notes || '')}</textarea>
      <p class="fk-note">Dnes z jídelníčku: ${esc(calc().formatNum(today.kcal, 0))} kcal · ${esc(calc().formatNum(today.protein, 0))} g bílkovin</p>
      <button type="button" class="fk-btn" data-action="finish-save" data-session="${session.id}">Uložit trénink</button></div>`;
  }

  function weightSheet() {
    const summary = weightSummary();
    return `<div class="fk-sheet"><div class="fk-title">Ranní váha</div>
      <input id="fk-weight" inputmode="decimal" autocomplete="off" aria-label="Váha v kilogramech" value="${summary ? esc(field(summary.latest.kg)) : ''}" />
      <button type="button" class="fk-btn" data-action="save-weight">Uložit váhu</button>
      <button type="button" class="fk-btn-ghost" data-action="close-sheet">Zrušit</button></div>`;
  }

  function measureSheet() {
    const fields = [['waist_cm', 'Pas'], ['chest_cm', 'Hrudník'], ['arm_l_cm', 'Paže'], ['hips_cm', 'Boky'], ['thigh_l_cm', 'Stehno'], ['calf_cm', 'Lýtko'], ['neck_cm', 'Krk']];
    return `<div class="fk-sheet"><div class="fk-title">Míry (cm)</div>
      ${fields.map(([key, label]) => `<label class="fk-note">${label}<input data-measure="${key}" inputmode="decimal" autocomplete="off" /></label>`).join('')}
      <button type="button" class="fk-btn" data-action="save-measure">Uložit míry</button>
      <button type="button" class="fk-btn-ghost" data-action="close-sheet">Zrušit</button></div>`;
  }

  function page() {
    if (!data().ready) return '<p class="fk-note">Načítám fitko…</p>';
    if (data().error === 'migrace') {
      return `<div class="fk-stack">${chrome()}<div class="fk-card"><div class="fk-title">Fitko čeká na databázi</div><p class="fk-note">V projektu kcal-app je potřeba ručně spustit čtyři soubory ve složce supabase/migrations, od 20261215120000_gym_core.sql po 20261215120300_daily_overview.sql. Náhled bez účtu je na ?nahled=1.</p></div></div>`;
    }
    if (data().error === 'sit') {
      return `<div class="fk-stack">${chrome()}<div class="fk-card"><div class="fk-title">Fitko se nenačetlo</div><p class="fk-note">Zkus to znovu, až bude připojení.</p><button type="button" class="fk-btn" data-action="reload">Znovu</button></div></div>`;
    }
    if (route.startsWith('fitko/trenink')) return renderWorkout();
    if (route.startsWith('fitko/progres')) return renderProgress();
    if (route.startsWith('fitko/spolecne')) return renderShared();
    if (route.startsWith('fitko/telo')) return renderBody();
    if (route.startsWith('fitko/historie')) return renderHistory();
    if (route.startsWith('fitko/cvik/')) return renderExercise(route.split('/')[2]);
    return renderHome();
  }

  function render() {
    const el = document.getElementById('fitko-root');
    if (!el) return;
    const active = document.activeElement;
    const focus = active && el.contains(active) && active.dataset && active.dataset.field === 'ex-note'
      ? { block: active.dataset.block, start: active.selectionStart, end: active.selectionEnd }
      : null;
    applyTheme();
    noteRenderHold = true;
    el.innerHTML = page();
    noteRenderHold = false;
    if (focus && focus.block) {
      const next = el.querySelector(`input[data-field="ex-note"][data-block="${focus.block}"]`);
      if (next) {
        next.focus({ preventScroll: true });
        const start = focus.start == null ? next.value.length : focus.start;
        const end = focus.end == null ? start : focus.end;
        try { next.setSelectionRange(start, end); } catch (err) { /* ignore */ }
      }
    } else if (ui.sheet === 'discard') {
      const cancel = el.querySelector('[data-action="discard-cancel"]');
      if (cancel) cancel.focus({ preventScroll: true });
    }
    tick();
    setScrollLock(ui.sheet === 'setup' || ui.sheet === 'exercise' || ui.sheet === 'discard');
    void hydratePhotos();
  }

  async function hydratePhotos() {
    const images = document.querySelectorAll('#fitko-root img[data-photo]');
    for (const img of images) {
      const photo = data().photos.find((item) => item.id === img.dataset.photo);
      if (!photo) continue;
      try {
        const url = await data().urlForPhoto(photo);
        if (url) img.src = url;
      } catch (err) {
        console.warn(err);
      }
    }
  }

  function tick() {
    const session = workoutSession();
    const elapsed = document.getElementById('fk-elapsed');
    if (elapsed && session && !session.ended_at) {
      elapsed.textContent = calc().formatClock(Date.now() - new Date(session.started_at).getTime());
    }
    const ringEl = document.getElementById('fk-rest-ring');
    const label = document.getElementById('fk-rest-label');
    if (!ui.rest || !ringEl || !label) return;
    const left = ui.rest.endsAt - Date.now();
    const ratio = ui.rest.total ? 1 - Math.max(0, left) / ui.rest.total : 1;
    const c = 2 * Math.PI * 26;
    ringEl.style.strokeDasharray = String(c);
    ringEl.style.strokeDashoffset = String(c * (1 - Math.max(0, Math.min(1, ratio))));
    const text = label.firstChild;
    if (text) text.nodeValue = calc().formatClock(Math.max(0, left));
    if (left <= 0 && !ui.rest.buzzed) {
      ui.rest.buzzed = true;
      const box = document.getElementById('fk-rest');
      if (box) box.classList.add('done');
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    }
  }

  function showPr(pr, name) {
    const delta = pr.delta == null ? '' : ` (+${calc().formatNum(pr.delta, 1)})`;
    ui.pr = { text: `${name}: ${calc().formatKg(pr.weight_kg)} × ${pr.reps} · e1RM ${calc().formatKg(pr.e1rm)} kg${delta}` };
    clearTimeout(prTimer);
    prTimer = setTimeout(() => {
      ui.pr = null;
      render();
    }, 3000);
  }

  function startRest(meta, next) {
    const total = ((meta && meta.rest) || 90) * 1000;
    ui.rest = { endsAt: Date.now() + total, total, label: meta ? data().exerciseLabel(meta) : '', next: next || '', buzzed: false };
    try { sessionStorage.setItem('fitko-rest', JSON.stringify(ui.rest)); } catch (err) { /* ignore */ }
    if (navigator.vibrate) navigator.vibrate(12);
  }

  async function onAction(action, btn) {
    const session = workoutSession();
    if (action === 'theme') {
      ui.theme = ui.theme === 'dark' ? 'light' : ui.theme === 'light' ? 'system' : 'dark';
      try { localStorage.setItem('fitko-theme', ui.theme); } catch (err) { /* ignore */ }
      render();
      return;
    }
    if (action === 'reload') {
      try { await data().load(); } catch (err) { console.warn(err); }
      render();
      return;
    }
    if (action === 'repeat') {
      const created = await data().startCopy();
      api.navigate(`fitko/trenink/${created.id}`);
      return;
    }
    if (action === 'empty') {
      const created = await data().startEmpty('Trénink');
      api.navigate(`fitko/trenink/${created.id}`);
      return;
    }
    if (action === 'continue' && data().openSession()) {
      api.navigate(`fitko/trenink/${data().openSession().id}`);
      return;
    }
    if (action === 'close-sheet') {
      ui.sheet = null;
      render();
      return;
    }
    if (action === 'add-exercise' && session) {
      ui.sheet = 'exercise';
      ui.q = '';
      render();
      return;
    }
    if (action === 'custom') {
      ui.sheet = 'custom';
      render();
      return;
    }
    if (action === 'pick') {
      await data().addExercise(btn.dataset.session, btn.dataset.exercise);
      ui.sheet = null;
      render();
      return;
    }
    if (action === 'save-custom') {
      const name = document.getElementById('fk-custom-name').value;
      const muscle = document.getElementById('fk-custom-muscle').value;
      const created = await data().addCustomExercise({ name, muscle, bodyweight: false });
      if (!created) {
        api.toast('Napiš název cviku.');
        return;
      }
      if (session) await data().addExercise(session.id, created.id);
      ui.sheet = null;
      render();
      return;
    }
    if (action === 'add-set') {
      await data().addSet(btn.dataset.block);
      render();
      return;
    }
    if (action === 'remove-exercise') {
      await flushUndo();
      await data().removeExercise(btn.dataset.block);
      render();
      return;
    }
    if (action === 'setup') {
      await flushUndo();
      ui.sheet = 'setup';
      ui.setupBlock = btn.dataset.block;
      ui.scope = 'forward';
      ui.draft = null;
      openSwipeId = null;
      render();
      return;
    }
    if (action === 'scope') {
      readSetupDraft();
      ui.scope = btn.dataset.scope === 'all' ? 'all' : 'forward';
      render();
      return;
    }
    if (action === 'save-setup') {
      const block = workoutBlock(btn.dataset.block);
      if (!block) return;
      const scope = ui.scope === 'all' ? 'all' : 'forward';
      const res = await data().applyExerciseSetup({
        exerciseId: block.exercise_id,
        blockId: block.id,
        name: document.getElementById('fk-setup-name').value,
        incline: document.getElementById('fk-setup-incline').value,
        grip: document.getElementById('fk-setup-grip').value,
        setup: document.getElementById('fk-setup-pos').value,
        scope,
      });
      if (!res || res.error) {
        api.toast(res && res.error ? res.error : 'Nastavení se nepodařilo uložit.');
        return;
      }
      ui.sheet = null;
      ui.draft = null;
      api.toast(scope === 'all' ? 'Uloženo pro všechny záznamy.' : 'Uloženo odteď.');
      render();
      return;
    }
    if (action === 'check') {
      const set = data().findSet(btn.dataset.set);
      if (!set) return;
      const completed = !set.completed;
      await data().patchSet(set.id, { completed, completed_at: completed ? new Date().toISOString() : null });
      if (completed && session) {
        const block = session.exercises.find((item) => item.sets.some((itemSet) => itemSet.id === set.id));
        const meta = block ? data().exerciseById(block.exercise_id) : null;
        const pr = block ? calc().prAgainst(data().findSet(set.id), data().priorSets(block.exercise_id, set.id)) : null;
        if (pr) showPr(pr, block ? data().blockLabel(block) : 'Cvik');
        if (!session.ended_at) startRest(meta);
      }
      render();
      return;
    }
    if (action === 'rir') {
      ui.rirFor = ui.rirFor === btn.dataset.set ? null : btn.dataset.set;
      render();
      return;
    }
    if (action === 'rir-set') {
      const n = btn.dataset.rir === '' ? null : Number(btn.dataset.rir);
      await data().patchSet(btn.dataset.set, { rir: n });
      ui.rirFor = null;
      render();
      return;
    }
    if (action === 'warmup') {
      const set = data().findSet(btn.dataset.set);
      if (!set) return;
      await data().patchSet(set.id, { set_type: set.set_type === 'warmup' ? 'working' : 'warmup' });
      render();
      return;
    }
    if (action === 'finish-open') {
      ui.sheet = 'finish';
      render();
      return;
    }
    if (action === 'fatigue') {
      const area = document.getElementById('fk-notes');
      if (session && area) session.notes = area.value;
      ui.fatigue = Number(btn.dataset.n);
      render();
      return;
    }
    if (action === 'finish-save') {
      await flushUndo();
      const notes = document.getElementById('fk-notes');
      await data().finish(btn.dataset.session, { fatigue: ui.fatigue, notes: notes ? notes.value : '' });
      ui.sheet = null;
      ui.rest = null;
      ui.pr = null;
      api.toast('Trénink uložený.');
      api.navigate('fitko');
      paintToday();
      return;
    }
    if (action === 'menu') {
      ui.menu = !ui.menu;
      render();
      return;
    }
    if (action === 'discard-ask') {
      if (!session || session.ended_at) return;
      ui.menu = false;
      ui.sheet = 'discard';
      render();
      return;
    }
    if (action === 'discard-cancel') {
      ui.sheet = null;
      render();
      return;
    }
    if (action === 'discard') {
      if (!session || session.ended_at || ui.sheet !== 'discard') return;
      await flushUndo();
      ui.sheet = null;
      ui.menu = false;
      await data().discard(session.id);
      ui.rest = null;
      try { sessionStorage.removeItem('fitko-rest'); } catch (err) { /* ignore */ }
      api.toast('Trénink zahozený.');
      api.navigate('fitko');
      paintToday();
      return;
    }
    if (action === 'rest-add' && ui.rest) {
      ui.rest.endsAt += 30000;
      ui.rest.total += 30000;
      ui.rest.buzzed = false;
      render();
      return;
    }
    if (action === 'weight') {
      ui.sheet = 'weight';
      render();
      return;
    }
    if (action === 'save-weight') {
      const kg = calc().parseNum(document.getElementById('fk-weight').value);
      const res = await api.saveWeight(kg);
      if (!res || res.error) {
        api.toast(res && res.error ? res.error : 'Váhu se nepodařilo uložit.');
        return;
      }
      ui.sheet = null;
      api.toast('Váha uložená.');
      render();
      return;
    }
    if (action === 'range') {
      ui.range = btn.dataset.range;
      render();
      return;
    }
    if (action === 'body') {
      ui.bodyTab = btn.dataset.tab;
      render();
      return;
    }
    if (action === 'pose') {
      ui.pose = btn.dataset.pose;
      render();
      return;
    }
    if (action === 'photo-mode') {
      ui.photoMode = btn.dataset.mode;
      render();
      return;
    }
    if (action === 'measure') {
      ui.sheet = 'measure';
      render();
      return;
    }
    if (action === 'save-measure') {
      const input = { measured_on: api.todayISO() };
      let any = false;
      document.querySelectorAll('[data-measure]').forEach((el) => {
        const n = calc().parseNum(el.value);
        if (Number.isFinite(n)) {
          input[el.dataset.measure] = n;
          any = true;
        }
      });
      if (!any) {
        api.toast('Vyplň aspoň jednu míru.');
        return;
      }
      await data().saveMeasurement(input);
      ui.sheet = null;
      api.toast('Míry uložené.');
      render();
      return;
    }
    if (action === 'delete-measure') {
      await data().deleteMeasurement(btn.dataset.id);
      render();
    }
  }

  function onInput(event) {
    const el = event.target;
    if (el.dataset.field === 'kg' || el.dataset.field === 'reps') {
      const set = data().findSet(el.dataset.set);
      if (!set) return;
      const n = calc().parseNum(el.value);
      set[el.dataset.field === 'kg' ? 'weight_kg' : 'reps'] = Number.isFinite(n) ? n : null;
      data().touchSet(set);
      return;
    }
    if (el.dataset.field === 'ex-note') {
      data().setExerciseNote(el.dataset.block, el.value);
      return;
    }
    if (el.dataset.field === 'title') {
      void data().rename(el.dataset.session, el.value);
      return;
    }
    if (el.dataset.field === 'search') {
      ui.q = el.value;
      const list = document.getElementById('fk-ex-list');
      if (list) list.innerHTML = exerciseResults(workoutSession());
      return;
    }
    if (el.dataset.field === 'slider') {
      const front = document.getElementById('fk-front');
      if (front) front.style.clipPath = `inset(0 ${100 - Number(el.value)}% 0 0)`;
    }
  }

  async function onChange(event) {
    if (event.target.id === 'fk-ex') {
      ui.exerciseId = event.target.value;
      render();
      return;
    }
    if (event.target.id === 'fk-photo-file') {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        await data().addPhoto({ file, pose: ui.pose, takenOn: api.todayISO() });
        api.toast('Fotka uložená.');
        render();
      } catch (err) {
        console.warn(err);
        api.toast('Fotku se nepodařilo uložit. Bucket progress-photos musí být nasazený.');
      }
    }
  }

  function swipeWrap(id, kind, open, label, face) {
    return `<div class="fk-swipe${open ? ' is-open' : ''}" data-swipe="${esc(id)}" data-kind="${kind}">
      <div class="fk-swipe-under">
        <button type="button" class="fk-swipe-del" data-swipe-delete tabindex="${open ? '0' : '-1'}" aria-hidden="${open ? 'false' : 'true'}" aria-label="${esc(label)}">${trashSvg()}<span>Smazat</span></button>
      </div>
      ${face}
    </div>`;
  }

  function cssAttr(value) {
    const text = String(value);
    if (window.CSS && typeof CSS.escape === 'function') return CSS.escape(text);
    return text.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  function motionOff() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function swipeOpenPx(el) {
    const n = parseFloat(getComputedStyle(el).getPropertyValue('--fk-swipe'));
    return Number.isFinite(n) && n > 0 ? n : 88;
  }

  function setDeleteExposed(el, exposed) {
    const btn = el && el.querySelector('[data-swipe-delete]');
    if (!btn) return;
    btn.tabIndex = exposed ? 0 : -1;
    btn.setAttribute('aria-hidden', exposed ? 'false' : 'true');
  }

  function shiftFace(el, x) {
    const face = el.querySelector('.fk-swipe-face');
    if (!face) return;
    const slide = Math.min(0, x);
    face.style.transform = `translate3d(${slide}px,0,0)`;
    const back = -slide;
    Array.from(face.children).forEach((node) => {
      node.style.transform = back ? `translate3d(${back}px,0,0)` : '';
    });
  }

  function clearShift(el) {
    const face = el.querySelector('.fk-swipe-face');
    if (!face) return;
    face.style.transform = '';
    Array.from(face.children).forEach((node) => { node.style.transform = ''; });
  }

  function restClosed(el) {
    if (!el) return;
    el.classList.remove('is-open', 'is-dragging');
    setDeleteExposed(el, false);
    if (openSwipeId === el.dataset.swipe) openSwipeId = null;
    requestAnimationFrame(() => {
      if (el.isConnected) clearShift(el);
    });
  }

  function restOpen(el) {
    if (!el) return;
    closeOpenSwipes(el.dataset.swipe);
    el.classList.remove('is-dragging');
    el.classList.add('is-open');
    setDeleteExposed(el, true);
    openSwipeId = el.dataset.swipe;
    requestAnimationFrame(() => {
      if (el.isConnected) clearShift(el);
    });
  }

  function closeOpenSwipes(exceptId) {
    document.querySelectorAll('#fitko-root .fk-swipe.is-open').forEach((el) => {
      if (exceptId && el.dataset.swipe === exceptId) return;
      restClosed(el);
    });
  }

  function setScrollLock(on) {
    const scroller = document.getElementById('screens');
    if (!scroller) return;
    scroller.style.overflow = on ? 'hidden' : '';
    scroller.style.zIndex = on ? '25' : '';
  }

  function endSwipePointer() {
    window.removeEventListener('pointermove', onSwipeMove);
    window.removeEventListener('pointerup', onSwipeUp);
    window.removeEventListener('pointercancel', onSwipeUp);
  }

  function onSwipeDown(event) {
    if (event.button != null && event.button !== 0) return;
    const wrap = event.target.closest('#fitko-root .fk-swipe');
    if (!wrap || wrap.classList.contains('is-collapsing')) return;
    if (swipeDrag) onSwipeUp(null, true);
    const openPx = swipeOpenPx(wrap);
    const open = wrap.classList.contains('is-open');
    swipeDrag = {
      id: wrap.dataset.swipe,
      kind: wrap.dataset.kind,
      el: wrap,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: open ? -openPx : 0,
      x: open ? -openPx : 0,
      axis: null,
      width: wrap.getBoundingClientRect().width || 1,
      lastX: event.clientX,
      lastT: performance.now(),
      t0: performance.now(),
      velocity: 0,
    };
    if (openSwipeId && openSwipeId !== wrap.dataset.swipe) closeOpenSwipes();
    window.addEventListener('pointermove', onSwipeMove, { passive: false });
    window.addEventListener('pointerup', onSwipeUp);
    window.addEventListener('pointercancel', onSwipeUp);
  }

  function onSwipeMove(event) {
    const drag = swipeDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < SWIPE_AXIS) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.axis === 'y') {
        window.removeEventListener('pointermove', onSwipeMove);
        return;
      }
      drag.el.classList.add('is-dragging');
      setScrollLock(true);
      const active = document.activeElement;
      if (active && drag.el.contains(active) && active.blur) active.blur();
      try { drag.el.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    }
    if (drag.axis !== 'x') return;
    if (event.cancelable) event.preventDefault();
    const now = performance.now();
    const dt = now - drag.lastT;
    if (dt >= 8 && dt < 64) {
      const inst = (event.clientX - drag.lastX) / dt;
      drag.velocity = drag.velocity * 0.4 + inst * 0.6;
    } else if (dt >= 64) drag.velocity = 0;
    drag.lastX = event.clientX;
    drag.lastT = now;
    let x = drag.origin + dx;
    const limit = -drag.width;
    if (x < limit) x = limit + (x - limit) * 0.15;
    if (x > 0) x = x * 0.2;
    drag.x = x;
    shiftFace(drag.el, x);
  }

  function onSwipeUp(event, force) {
    const drag = swipeDrag;
    if (!drag) return;
    if (!force && event && event.pointerId != null && event.pointerId !== drag.pointerId) return;
    swipeDrag = null;
    endSwipePointer();
    setScrollLock(ui.sheet === 'setup' || ui.sheet === 'exercise' || ui.sheet === 'discard');
    try { drag.el.releasePointerCapture(drag.pointerId); } catch (err) { /* ignore */ }
    const moved = event ? Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) : 0;
    if (drag.axis !== 'x' || !drag.el.isConnected) {
      drag.el.classList.remove('is-dragging');
      if (drag.axis || moved > SWIPE_AXIS) armSuppress(400);
      return;
    }
    armSuppress(120);
    const dist = Math.max(0, -drag.x);
    const ratio = dist / Math.max(drag.width, 1);
    const elapsed = performance.now() - drag.t0;
    const flicked = elapsed < 360;
    const flingLeft = flicked && drag.velocity < -SWIPE_FLING && dist > 48;
    const flingRight = flicked && drag.velocity > SWIPE_FLING;
    if (!flingRight && (ratio >= SWIPE_DELETE_RATIO || flingLeft)) {
      beginRowDelete(drag.el);
      return;
    }
    if (ratio >= SWIPE_OPEN_RATIO && !flingRight) restOpen(drag.el);
    else restClosed(drag.el);
  }

  function armSuppress(ms) {
    const until = performance.now() + ms;
    suppressUntil = until;
    setTimeout(() => {
      if (suppressUntil === until) suppressUntil = 0;
    }, ms + 30);
  }

  function onFitkoScroll() {
    if (swipeDrag) return;
    if (openSwipeId) closeOpenSwipes();
  }

  function onOutsideSwipe(event) {
    if (!openSwipeId || swipeDrag) return;
    if (event.target.closest('#fitko-root .fk-swipe.is-open')) return;
    closeOpenSwipes();
  }

  function animateRowAway(el, done) {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done();
    };
    if (!el || !el.isConnected || motionOff()) {
      finish();
      return;
    }
    const height = el.getBoundingClientRect().height;
    el.classList.remove('is-dragging');
    el.classList.add('is-collapsing');
    el.style.height = height + 'px';
    el.style.marginTop = '0px';
    el.style.marginBottom = '0px';
    void el.offsetHeight;
    requestAnimationFrame(() => {
      if (!el.isConnected) {
        finish();
        return;
      }
      el.style.height = '0px';
      el.style.opacity = '0';
    });
    el.addEventListener('transitionend', (event) => {
      if (event.target === el && event.propertyName === 'height') finish();
    });
    setTimeout(finish, 420);
  }

  function showUndo(run) {
    if (api && api.showUndo) api.showUndo(run);
    else if (api) api.toast('Smazáno.');
  }

  async function flushUndo() {
    const slot = undoSlot;
    if (!slot || slot.done) return;
    slot.done = true;
    clearTimeout(slot.timer);
    undoSlot = null;
    await slot.commit();
  }

  function queueUndo(slot) {
    const prev = undoSlot;
    if (prev && !prev.done) {
      prev.done = true;
      clearTimeout(prev.timer);
      undoSlot = null;
      void prev.commit();
    }
    undoSlot = slot;
    slot.timer = setTimeout(() => {
      if (slot.done || undoSlot !== slot) return;
      slot.done = true;
      undoSlot = null;
      void slot.commit();
    }, UNDO_MS);
    showUndo(() => {
      if (slot.done || undoSlot !== slot) return;
      slot.done = true;
      clearTimeout(slot.timer);
      undoSlot = null;
      slot.undo();
      swipeEpoch += 1;
      if (openSwipeId === slot.id) openSwipeId = null;
      render();
      api.toast('Vráceno.');
    });
  }

  function beginRowDelete(el) {
    if (!el) return;
    if (el.dataset.kind === 'exercise') beginExerciseDelete(el.dataset.swipe, el);
    else beginSetDelete(el.dataset.swipe, el);
  }

  function beginSetDelete(id, el) {
    const found = el || document.querySelector(`#fitko-root .fk-swipe[data-swipe="${cssAttr(id)}"]`);
    const taken = data().takeSet(id);
    if (!taken) return;
    const epoch = ++swipeEpoch;
    if (openSwipeId === id) openSwipeId = null;
    queueUndo({
      id,
      done: false,
      timer: 0,
      undo() { data().restoreSet(taken.blockId, taken.taken); },
      commit() { return data().commitSetDelete(id, taken.blockId); },
    });
    animateRowAway(found, () => {
      if (epoch !== swipeEpoch) return;
      render();
    });
  }

  function beginExerciseDelete(id, el) {
    const found = el || document.querySelector(`#fitko-root .fk-swipe[data-swipe="${cssAttr(id)}"]`);
    const staged = data().stageExerciseRemoval(id);
    if (!staged) return;
    const epoch = ++swipeEpoch;
    if (openSwipeId === id) openSwipeId = null;
    queueUndo({
      id,
      done: false,
      timer: 0,
      undo() { data().undoExerciseRemoval(staged); },
      commit() { return data().commitExerciseRemoval(staged); },
    });
    animateRowAway(found, () => {
      if (epoch !== swipeEpoch) return;
      render();
    });
  }

  function bind() {
    const el = document.getElementById('fitko-root');
    el.addEventListener('click', (event) => {
      if (performance.now() < suppressUntil) return;
      const del = event.target.closest('[data-swipe-delete]');
      if (del && el.contains(del)) {
        const wrap = del.closest('.fk-swipe');
        if (wrap) beginRowDelete(wrap);
        return;
      }
      const openSwipe = event.target.closest('.fk-swipe.is-open');
      if (openSwipe && el.contains(openSwipe)) {
        restClosed(openSwipe);
        return;
      }
      if (event.target.classList && event.target.classList.contains('fk-confirm')) {
        ui.sheet = null;
        ui.menu = false;
        render();
        return;
      }
      if (ui.menu && !event.target.closest('.fk-more, .fk-menu-row')) {
        ui.menu = false;
        if (!event.target.closest('[data-action], [data-go]')) {
          render();
          return;
        }
      }
      const go = event.target.closest('[data-go]');
      if (go && el.contains(go)) {
        api.navigate(go.dataset.go);
        return;
      }
      const btn = event.target.closest('[data-action]');
      if (!btn || !el.contains(btn)) return;
      void onAction(btn.dataset.action, btn);
    });
    el.addEventListener('pointerdown', onSwipeDown);
    document.getElementById('screens').addEventListener('scroll', onFitkoScroll, { passive: true });
    document.addEventListener('pointerdown', onOutsideSwipe);
    window.addEventListener('pagehide', () => { void flushUndo(); });
    el.addEventListener('input', onInput);
    el.addEventListener('change', (event) => { void onChange(event); });
    el.addEventListener('focusout', (event) => {
      const input = event.target;
      if (!input || !input.dataset || input.dataset.field !== 'ex-note' || noteRenderHold) return;
      const saved = data().commitExerciseNote(input.dataset.block);
      if (input.isConnected && input.value !== saved) input.value = saved;
    });
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !event.target.dataset || event.target.dataset.field !== 'ex-note') return;
      event.preventDefault();
      event.target.blur();
    });
    const slot = document.getElementById('fitko-today');
    if (slot) {
      slot.addEventListener('click', (event) => {
        if (event.target.closest('#fitko-today-open')) api.navigate('fitko/trenink');
      });
    }
    document.addEventListener('kcal-data', () => {
      paintToday();
      const screen = document.getElementById('screen-fitko');
      if (!screen || !screen.classList.contains('active')) return;
      if (route === 'fitko' || route.startsWith('fitko/telo') || route.startsWith('fitko/spolecne')) render();
    });
    root.addEventListener('online', () => {
      void data().flush().then(() => data().load()).then(() => {
        paintToday();
        render();
      });
    });
  }

  function paintToday() {
    const slot = document.getElementById('fitko-today');
    if (!slot || !data().ready || data().error) return;
    const today = api.todayISO();
    const open = data().openSession();
    const done = data().sessions.filter((session) => session.ended_at && calc().pragueDay(session.started_at) === today);
    const session = open || done[0];
    if (!session) {
      slot.innerHTML = '';
      return;
    }
    const totals = calc().sessionTotals(session);
    const label = open ? 'Rozjetý trénink' : 'Dnešní trénink';
    slot.innerHTML = `<button type="button" class="card fitko-today" id="fitko-today-open"><div class="water-title">${esc(label)}</div><p class="note">${esc(session.title)} · ${serieWord(totals.sets)}</p></button>`;
  }

  function open(name) {
    route = name || 'fitko';
    ui.sheet = null;
    ui.menu = false;
    render();
  }

  function closeSheet() {
    if (!ui.sheet && !ui.menu) return false;
    ui.sheet = null;
    ui.menu = false;
    render();
    return true;
  }

  function boot() {
    api = root.KcalApp;
    if (!api || !api.ready) return;
    try { ui.theme = localStorage.getItem('fitko-theme') || 'dark'; } catch (err) { ui.theme = 'dark'; }
    if (!booted) {
      booted = true;
      data().init(api);
      bind();
      try {
        const saved = JSON.parse(sessionStorage.getItem('fitko-rest') || 'null');
        if (saved && saved.endsAt > Date.now()) ui.rest = saved;
      } catch (err) { /* ignore */ }
      setInterval(tick, 250);
    }
    void data().load().then(() => {
      const hash = decodeURIComponent((location.hash || '').replace(/^#/, ''));
      if (hash.startsWith('fitko')) open(hash);
      else paintToday();
    });
  }

  root.Fitko = { open, paintToday, closeSheet, boot };
  document.addEventListener('kcal-ready', boot);
  if (root.KcalApp && root.KcalApp.ready) boot();
})(window);
