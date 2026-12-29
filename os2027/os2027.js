/* Osobni aplikace 2027 v3: Sklo nad horami + Mission Control + 3D Cesta + Radar + Strom + Sisyfove + Bento widgety */
(function (root) {
  const data = () => root.OS2027Data;
  const ics = () => root.OS2027Ics;

  let renderedHabitDate = null;
  const ui = {
    drawerOpen: false,
    editMode: false,
    openStudyMenu: true,
    openObsMenu: true,
    catalogFilter: 'Vše',
    islandTimer: null,
    lastScore: null,
    manageHabits: false,
    showPaused: false,
    editingHabitId: null,
    reviewDraft: null,
    eveningOpen: false,
    reviewTab: 'dnes', // dnes | tyden | historie | wrapped
    historySearch: '',
    historyFilter: 'all', // all | energy7 | stress6 | train | anki | weed
    wrappedMonth: new Date().toISOString().slice(0, 7),
    pwaActionHandled: false,
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtCzechDecimal(val) {
    return String(Number(val).toFixed(1)).replace('.', ',');
  }

  function czechShortDate() {
    const d = new Date();
    const days = ['NE', 'PO', 'ÚT', 'ST', 'ČT', 'PÁ', 'SO'];
    const months = ['LED', 'ÚNO', 'BŘE', 'DUB', 'KVĚ', 'ČVN', 'ČVC', 'SRP', 'ZÁŘ', 'ŘÍJ', 'LIS', 'PRO'];
    return days[d.getDay()] + ' ' + d.getDate() + '. ' + months[d.getMonth()];
  }

  function showIsland(msg) {
    let el = document.getElementById('os-island');
    if (el) el.remove();
    el = document.createElement('div');
    el.id = 'os-island';
    el.className = 'os-island';
    el.textContent = msg;
    document.body.appendChild(el);
    clearTimeout(ui.islandTimer);
    ui.islandTimer = setTimeout(() => {
      if (el && el.parentNode) el.remove();
    }, 2200);
  }

  function spawnFloatXp(ev, text) {
    const x = ev && ev.clientX ? ev.clientX : window.innerWidth / 2;
    const y = ev && ev.clientY ? ev.clientY : 160;
    const badge = document.createElement('div');
    badge.className = 'os-float-xp';
    badge.textContent = text;
    badge.style.left = x + 'px';
    badge.style.top = y + 'px';
    document.body.appendChild(badge);
    setTimeout(() => badge.remove(), 880);
  }

  function award(amount, msg, ev) {
    const st = data().state;
    st.xp = Math.max(0, (st.xp || 0) + amount);
    data().save();
    if (ev) spawnFloatXp(ev, '+' + amount + ' XP');
    if (msg) showIsland(msg);
  }

  function liveKcalAndWeight() {
    const api = root.KcalApp;
    let kcal = 0;
    let protein = 0;
    let weights = [74.2, 74.0, 73.8, 73.9, 73.6, 73.5];
    if (api && typeof api.dayTotals === 'function' && typeof api.todayISO === 'function') {
      try {
        const t = api.dayTotals(api.todayISO());
        kcal = Math.round((t && t.kcal) || 0);
        protein = Math.round((t && (t.protein || t.protein_g)) || 0);
      } catch (_e) {}
    }
    if (api && typeof api.weights === 'function') {
      try {
        const w = api.weights();
        if (Array.isArray(w) && w.length >= 2) {
          weights = w.slice(-7).map((x) => Number(x.weight_kg || x.kg || x.value || 74)).filter((n) => Number.isFinite(n));
        }
      } catch (_e) {}
    }
    return { kcal, protein, weights };
  }

  /* 1. Pozadi nocnich zasnezenych hor, jezera a polarni zare (Sklo nad horami) */
  function renderAlpineBackdrop() {
    return `
      <div class="os-backdrop" aria-hidden="true">
        <svg viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="osNightSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#050b18"></stop>
              <stop offset="48%" stop-color="#0d1e36"></stop>
              <stop offset="76%" stop-color="#17314e"></stop>
              <stop offset="100%" stop-color="#081322"></stop>
            </linearGradient>
            <radialGradient id="osAurora1" cx="28%" cy="22%" r="44%">
              <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.28"></stop>
              <stop offset="55%" stop-color="#10b981" stop-opacity="0.12"></stop>
              <stop offset="100%" stop-color="#10b981" stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="osAurora2" cx="76%" cy="28%" r="42%">
              <stop offset="0%" stop-color="#ff8a2b" stop-opacity="0.18"></stop>
              <stop offset="60%" stop-color="#6366f1" stop-opacity="0.11"></stop>
              <stop offset="100%" stop-color="#6366f1" stop-opacity="0"></stop>
            </radialGradient>
            <linearGradient id="osLakeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#112844"></stop>
              <stop offset="100%" stop-color="#050c17"></stop>
            </linearGradient>
          </defs>
          <rect width="1200" height="900" fill="url(#osNightSky)"></rect>
          <ellipse cx="340" cy="210" rx="520" ry="200" fill="url(#osAurora1)"></ellipse>
          <ellipse cx="900" cy="260" rx="460" ry="180" fill="url(#osAurora2)"></ellipse>
          <!-- Hvezdy -->
          <g fill="#ffffff">
            <circle class="os-firefly" cx="120" cy="88" r="1.6"></circle>
            <circle class="os-firefly" cx="240" cy="145" r="1.2" style="animation-delay:0.8s"></circle>
            <circle class="os-firefly" cx="410" cy="72" r="1.8" style="animation-delay:1.5s"></circle>
            <circle class="os-firefly" cx="590" cy="110" r="1.3" style="animation-delay:2.1s"></circle>
            <circle class="os-firefly" cx="740" cy="64" r="1.7" style="animation-delay:0.5s"></circle>
            <circle class="os-firefly" cx="890" cy="130" r="1.4" style="animation-delay:1.9s"></circle>
            <circle class="os-firefly" cx="1060" cy="86" r="1.9" style="animation-delay:1.1s"></circle>
            <circle cx="315" cy="195" r="1" opacity="0.55"></circle>
            <circle cx="670" cy="175" r="1.1" opacity="0.5"></circle>
            <circle cx="965" cy="190" r="1" opacity="0.6"></circle>
          </g>
          <!-- Mesic -->
          <circle cx="980" cy="155" r="46" fill="#fef3c7" opacity="0.09"></circle>
          <circle cx="980" cy="155" r="21" fill="#fef3c7" opacity="0.88"></circle>
          <!-- Vzdalene zasnezene hory -->
          <polygon points="0,600 185,370 360,540 545,320 750,535 955,345 1130,520 1200,450 1200,640 0,640" fill="#0d1e33"></polygon>
          <polygon points="545,320 595,388 564,398 544,370 518,392" fill="#dbeafe" opacity="0.24"></polygon>
          <polygon points="955,345 998,402 972,412 952,386 924,405" fill="#dbeafe" opacity="0.22"></polygon>
          <!-- Predni hreben -->
          <polygon points="0,640 120,470 310,600 470,450 680,610 860,465 1080,615 1200,535 1200,660 0,660" fill="#081526"></polygon>
          <!-- Zrcadlici se jezero -->
          <rect x="0" y="640" width="1200" height="260" fill="url(#osLakeGrad)"></rect>
          <polygon points="470,640 545,785 620,640" fill="#22d3ee" opacity="0.06"></polygon>
          <polygon points="910,640 980,790 1050,640" fill="#ff8a2b" opacity="0.09"></polygon>
          <line x1="940" y1="675" x2="1020" y2="675" stroke="#fef3c7" stroke-width="2" opacity="0.25"></line>
          <line x1="955" y1="705" x2="1008" y2="705" stroke="#fef3c7" stroke-width="1.5" opacity="0.18"></line>
          <line x1="965" y1="735" x2="995" y2="735" stroke="#ff8a2b" stroke-width="1.5" opacity="0.20"></line>
        </svg>
      </div>
    `;
  }

  function renderRingMini(pct) {
    const r = 13;
    const c = 2 * Math.PI * r;
    const dash = c - (Math.max(0, Math.min(100, pct)) / 100) * c;
    return `
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" style="flex-shrink:0">
        <circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--os-border)" stroke-width="3.5"></circle>
        <circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--os-accent)" stroke-width="3.5" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}" transform="rotate(-90 17 17)"
          style="transition:stroke-dashoffset 0.55s cubic-bezier(0.22,1,0.36,1)"></circle>
        <text x="17" y="20.5" text-anchor="middle" fill="var(--os-text)" font-size="8.5" font-weight="800">${pct}%</text>
      </svg>
    `;
  }

  /* 2. 3D Izometricka cesta (Video 2 @humzabuilds) */
  function renderIsometricPathSvg(st, score) {
    const isPaper = st.theme === 'paper';
    const bgTop = isPaper ? '#EDE4D6' : st.theme === 'mission' ? '#0C0E13' : '#091526';
    const bgBot = isPaper ? '#F7F1E7' : st.theme === 'mission' ? '#141720' : '#0F223B';
    const totalTiles = 10;
    const activeCount = Math.max(1, Math.min(totalTiles, Math.round((score / 100) * totalTiles)));

    // 10 isometric tiles winding smoothly upward right
    const coords = [
      [88, 250], [142, 232], [196, 214], [250, 196], [292, 172],
      [346, 154], [400, 136], [442, 112], [496, 94], [546, 74],
    ];

    const tilesHtml = coords.map(([cx, cy], idx) => {
      const lit = idx < activeCount;
      const isCurrent = idx === activeCount - 1;
      const topFill = lit ? 'url(#osTileLit)' : (isPaper ? '#D9CEBE' : '#1B2A40');
      const leftFill = lit ? '#C85A17' : (isPaper ? '#BFB2A0' : '#111D2E');
      const rightFill = lit ? '#9C410D' : (isPaper ? '#A89B89' : '#0B1422');
      const strokeCol = lit ? '#FFD29D' : (isPaper ? '#B5A896' : '#2C415E');

      return `
        <g style="transition:all 0.45s ease">
          ${lit ? `<ellipse cx="${cx}" cy="${cy + 18}" rx="26" ry="10" fill="var(--os-accent)" opacity="0.22"></ellipse>` : ''}
          <!-- Left side depth -->
          <polygon points="${cx - 26},${cy} ${cx},${cy + 13} ${cx},${cy + 23} ${cx - 26},${cy + 10}" fill="${leftFill}"></polygon>
          <!-- Right side depth -->
          <polygon points="${cx + 26},${cy} ${cx},${cy + 13} ${cx},${cy + 23} ${cx + 26},${cy + 10}" fill="${rightFill}"></polygon>
          <!-- Top diamond face -->
          <polygon points="${cx},${cy - 13} ${cx + 26},${cy} ${cx},${cy + 13} ${cx - 26},${cy}" fill="${topFill}" stroke="${strokeCol}" stroke-width="${isCurrent ? 1.8 : 1}"></polygon>
          <text x="${cx}" y="${cy + 3}" text-anchor="middle" fill="${lit ? '#1C0D02' : (isPaper ? '#57534E' : '#7C93B0')}" font-size="8.5" font-weight="900">${idx + 1}</text>
        </g>
      `;
    }).join('');

    const [px, py] = coords[activeCount - 1] || coords[0];

    return `
      <svg class="os-svg-scene" viewBox="0 0 600 300" role="img" aria-label="3D izometrická cesta pokroku">
        <defs>
          <linearGradient id="osIsoBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${bgTop}"></stop>
            <stop offset="100%" stop-color="${bgBot}"></stop>
          </linearGradient>
          <linearGradient id="osTileLit" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FFB347"></stop>
            <stop offset="100%" stop-color="#FF6B1A"></stop>
          </linearGradient>
        </defs>
        <rect width="600" height="300" fill="url(#osIsoBg)"></rect>
        <!-- Vzdalena silueta hor + hvezdy -->
        <polygon points="0,230 130,130 270,215 410,110 560,205 600,175 600,300 0,300" fill="${isPaper ? '#DFD5C5' : '#0B1A2F'}" opacity="0.65"></polygon>
        <circle class="os-firefly" cx="95" cy="48" r="1.8" fill="#ffb347"></circle>
        <circle class="os-firefly" cx="235" cy="36" r="1.6" fill="#38bdf8" style="animation-delay:1s"></circle>
        <circle class="os-firefly" cx="465" cy="40" r="1.8" fill="#ffb347" style="animation-delay:1.8s"></circle>
        ${tilesHtml}
        <!-- Izometricka postavicka skakajici po dlazdicich -->
        <g transform="translate(${px}, ${py - 12})" style="transition:transform 0.65s cubic-bezier(0.34, 1.56, 0.64, 1)">
          <g class="os-char-hop">
            <ellipse cx="0" cy="11" rx="10" ry="4" fill="#000000" opacity="0.32"></ellipse>
            <!-- Nohy -->
            <rect x="-5" y="1" width="3.8" height="9" rx="1.9" fill="#1E293B"></rect>
            <rect x="1.2" y="1" width="3.8" height="9" rx="1.9" fill="#1E293B"></rect>
            <!-- Trup (bunda) -->
            <rect x="-7.5" y="-13" width="15" height="16" rx="6" fill="#FFFFFF"></rect>
            <rect x="-4" y="-9" width="8" height="6" rx="2" fill="var(--os-accent)"></rect>
            <!-- Hlava + kapuce -->
            <circle cx="0" cy="-21" r="7.5" fill="#FDE68A"></circle>
            <path d="M -7 -23 Q 0 -31 7 -23" fill="var(--os-accent)"></path>
            <circle cx="2.5" cy="-21" r="1.1" fill="#1C1917"></circle>
          </g>
        </g>
        <text x="16" y="24" fill="${isPaper ? '#1C1917' : '#F6F8FC'}" font-size="12.5" font-weight="800">3D Cesta dneška · krok ${activeCount} / ${totalTiles} (${score} %)</text>
        <text x="16" y="41" fill="${isPaper ? '#695E53' : '#9EB3CC'}" font-size="10.5">Zaškrtněte úkol v Top 3 nebo návyk a postavička skočí na další dlaždici</text>
      </svg>
    `;
  }

  /* 3. Hexagonalni radarovy graf TELO & MYSL (Video 1 @notanotheragency.ai) */
  function renderHexRadarSvg(st) {
    const isPaper = st.theme === 'paper';
    const bg = isPaper ? '#F3ECE0' : st.theme === 'mission' ? '#0D0F14' : '#0A1628';
    const gridCol = isPaper ? 'rgba(68,52,34,0.16)' : 'rgba(255,255,255,0.12)';
    const textCol = isPaper ? '#1C1917' : '#F3F6FB';
    const areas = (st.areas || []).slice(0, 6);
    const cx = 300;
    const cy = 176;
    const maxR = 94;

    function pt(idx, total, ratio) {
      const ang = (-Math.PI / 2) + (idx * 2 * Math.PI) / total;
      return [cx + Math.cos(ang) * maxR * ratio, cy + Math.sin(ang) * maxR * ratio];
    }

    const rings = [0.25, 0.5, 0.75, 1.0].map((r) => {
      const pts = areas.map((_, i) => pt(i, areas.length, r).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="${gridCol}" stroke-width="1"></polygon>`;
    }).join('');

    const spokes = areas.map((_, i) => {
      const [x, y] = pt(i, areas.length, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-width="1"></line>`;
    }).join('');

    const polyPoints = areas.map((a, i) => {
      const pct = Math.max(14, data().areaProgress(a)) / 100;
      return pt(i, areas.length, pct).map((v) => v.toFixed(1)).join(',');
    }).join(' ');

    const vertices = areas.map((a, i) => {
      const pct = data().areaProgress(a);
      const anki = data().ankiColorForPct(pct);
      const [vx, vy] = pt(i, areas.length, Math.max(14, pct) / 100);
      const [lx, ly] = pt(i, areas.length, 1.24);
      const selected = st.selectedArea === a.id;
      return `
        <g data-os-area="${esc(a.id)}" style="cursor:pointer">
          <circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="${selected ? 9.5 : 6.5}" fill="${anki.color}" stroke="#ffffff" stroke-width="${selected ? 2.2 : 1.2}" style="transition:all 0.3s ease"></circle>
          <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="${selected ? 'var(--os-accent)' : textCol}" font-size="11.5" font-weight="${selected ? 900 : 700}">${esc(a.shortLabel || a.label)} (${pct}%)</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="os-svg-scene" viewBox="0 0 600 315" role="img" aria-label="Hexagonální radarový graf Tělo a Mysl">
        <rect width="600" height="315" fill="${bg}"></rect>
        ${rings}
        ${spokes}
        <polygon points="${polyPoints}" fill="var(--os-accent)" fill-opacity="0.26" stroke="var(--os-accent)" stroke-width="2.6" stroke-linejoin="round" style="transition:all 0.45s ease"></polygon>
        ${vertices}
        <text x="16" y="23" fill="var(--os-muted)" font-size="11" font-weight="800" letter-spacing="0.06em">TĚLO &amp; MYSL · KLEPNUTÍM NA VRCHOL OTEVŘETE OBLAST</text>
      </svg>
    `;
  }

  /* 4. Botanicky Rustovy strom */
  function renderBotanicalTreeSvg(st) {
    const isPaper = st.theme === 'paper';
    const skyTop = isPaper ? '#E5F2EA' : st.theme === 'mission' ? '#0C0E13' : '#081524';
    const skyBot = isPaper ? '#FBF7EF' : st.theme === 'mission' ? '#151822' : '#10243A';
    const bark = isPaper ? '#6B4C35' : '#805E45';
    const textCol = isPaper ? '#1C1917' : '#F4F7F5';
    const areas = st.areas || [];
    const slots = [
      { x: 122, y: 122, cx1: 252, cy1: 185, cx2: 186, cy2: 148 },
      { x: 236, y: 72, cx1: 282, cy1: 155, cx2: 260, cy2: 106 },
      { x: 374, y: 72, cx1: 318, cy1: 155, cx2: 348, cy2: 106 },
      { x: 478, y: 126, cx1: 348, cy1: 185, cx2: 418, cy2: 150 },
      { x: 156, y: 204, cx1: 258, cy1: 218, cx2: 206, cy2: 210 },
      { x: 444, y: 204, cx1: 342, cy1: 218, cx2: 394, cy2: 210 },
    ];

    const nodesHtml = areas.slice(0, 6).map((a, idx) => {
      const p = slots[idx] || slots[0];
      const pct = data().areaProgress(a);
      const anki = data().ankiColorForPct(pct);
      const selected = st.selectedArea === a.id;
      const r = selected ? 24 : 20;
      const ringR = r + 5;
      const ringC = 2 * Math.PI * ringR;
      const dash = ringC - (pct / 100) * ringC;
      return `
        <g data-os-area="${esc(a.id)}" style="cursor:pointer">
          <path d="M 300 198 C ${p.cx1} ${p.cy1}, ${p.cx2} ${p.cy2}, ${p.x} ${p.y}" fill="none" stroke="${selected ? anki.color : bark}" stroke-width="${selected ? 5.5 : 4}" stroke-linecap="round"></path>
          <g class="os-canopy-sway">
            <circle cx="${p.x - 15}" cy="${p.y - 14}" r="12" fill="${anki.color}" opacity="0.2"></circle>
            <circle cx="${p.x + 15}" cy="${p.y - 12}" r="11" fill="${anki.color}" opacity="0.18"></circle>
          </g>
          <circle cx="${p.x}" cy="${p.y}" r="${ringR}" fill="none" stroke="${anki.color}" stroke-opacity="0.24" stroke-width="3"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="${ringR}" fill="none" stroke="${anki.color}" stroke-width="3.2" stroke-linecap="round"
            stroke-dasharray="${ringC.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}" transform="rotate(-90 ${p.x} ${p.y})"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${anki.color}" opacity="0.92"></circle>
          <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800">${pct}%</text>
          <text x="${p.x}" y="${p.y + r + 16}" text-anchor="middle" fill="${textCol}" font-size="11" font-weight="${selected ? 800 : 600}">${esc(a.shortLabel || a.label)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="os-svg-scene" viewBox="0 0 600 315" role="img" aria-label="Růstový strom dovedností">
        <defs>
          <linearGradient id="osBotSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyTop}"></stop>
            <stop offset="100%" stop-color="${skyBot}"></stop>
          </linearGradient>
        </defs>
        <rect width="600" height="315" fill="url(#osBotSky)"></rect>
        <ellipse cx="300" cy="292" rx="225" ry="18" fill="var(--os-accent)" opacity="0.11"></ellipse>
        <path d="M 248 292 Q 282 280 288 256 Q 292 218 293 176 L 307 176 Q 308 218 312 256 Q 318 280 352 292 Q 320 288 300 286 Q 280 288 248 292 Z" fill="${bark}"></path>
        ${nodesHtml}
        <text x="16" y="23" fill="var(--os-muted)" font-size="11" font-weight="700">Barvy jako v Anki: červená → oranžová → zelená → modrá</text>
      </svg>
    `;
  }

  /* 5. Multi-Sisyfos */
  function renderAthleticClimber(x, y, boulderColor, inkColor, rotDeg, scale) {
    const s = scale || 1;
    return `
      <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${s})" style="transition:transform 0.7s cubic-bezier(0.22,1,0.36,1)">
        <g transform="translate(22, -19) rotate(${rotDeg.toFixed(0)})">
          <circle cx="0" cy="0" r="15" fill="${boulderColor}"></circle>
          <circle cx="-4" cy="-3" r="2.5" fill="#000" opacity="0.2"></circle>
          <circle cx="5" cy="4" r="3" fill="#000" opacity="0.22"></circle>
        </g>
        <circle cx="-3" cy="-29" r="5" fill="${inkColor}"></circle>
        <path d="M -5 -23 L -13 -8 L -7 -7 L 1 -19 Z" fill="${inkColor}"></path>
        <path d="M -3 -20 L 8 -20" stroke="${inkColor}" stroke-width="3.5" stroke-linecap="round"></path>
        <path d="M -11 -9 L -19 2 L -13 5" fill="none" stroke="${inkColor}" stroke-width="3.5" stroke-linecap="round"></path>
        <path d="M -8 -8 L -2 2 L 3 2" fill="none" stroke="${inkColor}" stroke-width="3.5" stroke-linecap="round"></path>
      </g>
    `;
  }

  function renderSisyphusHeroSvg(st, area) {
    const isPaper = st.theme === 'paper';
    const pct = data().areaProgress(area);
    const anki = data().ankiColorForPct(pct);
    const t = Math.max(0.08, Math.min(0.92, pct / 100));
    const x = 64 + t * 442;
    const y = 268 - t * 184;
    const ink = isPaper ? '#1C1917' : '#F4F7F5';
    return `
      <svg class="os-svg-scene" viewBox="0 0 600 300" role="img" aria-label="Sisyfův výstup na horu">
        <rect width="600" height="300" fill="${isPaper ? '#EBE2D5' : '#0B1525'}"></rect>
        <polygon points="34,280 536,68 584,280" fill="${isPaper ? '#C5B8A5' : '#1A293E'}"></polygon>
        <line x1="64" y1="268" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${anki.color}" stroke-width="5.5" stroke-linecap="round"></line>
        <circle cx="536" cy="68" r="7" fill="#ffb347"></circle>
        ${renderAthleticClimber(x, y, anki.color, ink, t * 480, 1)}
        <text x="16" y="24" fill="${ink}" font-size="13" font-weight="800">${esc(area.label)} · ${pct} %</text>
      </svg>
    `;
  }

  /* 6. 4 Mission Control Mini-Widgety (Voda, Spanek, Vaha/Kalorie, Cteni) */
  function renderWidgetsBlock(st) {
    const waterPct = Math.min(100, Math.round(((st.water || 0) / Math.max(1, st.waterGoal || 8)) * 100));
    // Liquid top Y inside glass (empty = 76, full = 14)
    const liquidY = 76 - (waterPct / 100) * 60;

    const sleepHist = st.sleepHistory || [7, 6.5, 8, 7.5, 6, 8.5, st.sleepHours || 7.5];
    const sleepBars = sleepHist.map((h, idx) => {
      const barH = Math.max(6, Math.min(48, (h / 10) * 48));
      const isToday = idx === sleepHist.length - 1;
      return `<rect x="${idx * 18 + 4}" y="${52 - barH}" width="11" height="${barH}" rx="3.5" fill="${isToday ? 'var(--os-accent)' : 'rgba(255,138,43,0.42)'}" style="transition:all 0.35s ease"></rect>`;
    }).join('');

    const { kcal, protein, weights } = liveKcalAndWeight();
    const minW = Math.min.apply(null, weights) - 0.5;
    const maxW = Math.max.apply(null, weights) + 0.5;
    const spanW = Math.max(0.5, maxW - minW);
    const wPts = weights.map((val, i) => {
      const px = (i / Math.max(1, weights.length - 1)) * 116 + 4;
      const py = 46 - ((val - minW) / spanW) * 36;
      return px.toFixed(1) + ',' + py.toFixed(1);
    }).join(' ');
    const latestW = weights[weights.length - 1] || 73.5;

    const readMin = st.readingMin || 0;
    const readGoal = st.readingGoal || 30;
    const readPct = Math.min(100, Math.round((readMin / readGoal) * 100));
    const rr = 20;
    const rc = 2 * Math.PI * rr;
    const rDash = rc - (readPct / 100) * rc;
    const readHist = st.readingHistory || [15, 25, 10, 30, 20, 35, readMin];
    const readBars = readHist.map((m, i) => {
      const bh = Math.max(5, Math.min(34, (m / 45) * 34));
      return `<rect x="${i * 11 + 2}" y="${36 - bh}" width="7" height="${bh}" rx="2.5" fill="${i === readHist.length - 1 ? 'var(--os-accent)' : 'rgba(255,138,43,0.38)'}"></rect>`;
    }).join('');

    return `
      <div class="os-widgets-grid">
        <!-- VODA (animovana tekutina ve sklenici) -->
        <div class="os-mini-widget">
          <div class="os-card-head" style="margin-bottom:0">
            <span class="os-micro">VODA</span>
            <span class="os-badge">${st.water} / ${st.waterGoal}</span>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <svg width="58" height="84" viewBox="0 0 64 88" aria-label="Hladina vody">
              <defs>
                <clipPath id="osGlassClip">
                  <path d="M 10 10 L 54 10 L 48 78 Q 47 82 42 82 L 22 82 Q 17 82 16 78 Z"></path>
                </clipPath>
                <linearGradient id="osWaterFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#FFB347"></stop>
                  <stop offset="100%" stop-color="#FF6B1A"></stop>
                </linearGradient>
              </defs>
              <g clip-path="url(#osGlassClip)">
                <g transform="translate(0, ${liquidY.toFixed(1)})" style="transition:transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)">
                  <path class="os-water-wave" d="M -28 4 Q -21 0 -14 4 T 0 4 T 14 4 T 28 4 T 42 4 T 56 4 T 70 4 T 84 4 L 84 90 L -28 90 Z" fill="url(#osWaterFill)"></path>
                </g>
              </g>
              <path d="M 10 10 L 54 10 L 48 78 Q 47 82 42 82 L 22 82 Q 17 82 16 78 Z" fill="none" stroke="var(--os-border)" stroke-width="2.2"></path>
            </svg>
            <div style="display:flex;flex-direction:column;gap:6px;flex:1">
              <div class="os-big-num">${waterPct}%</div>
              <div class="os-row" style="gap:5px">
                <button type="button" class="os-btn sm" data-os-water="-1" aria-label="Ubírat vodu">−</button>
                <button type="button" class="os-btn sm primary" data-os-water="1" aria-label="Přidat sklenici vody">+</button>
              </div>
            </div>
          </div>
        </div>

        <!-- SPANEK + SPANKOVY DLUH (#5) -->
        <div class="os-mini-widget">
          <div class="os-card-head" style="margin-bottom:0">
            <span class="os-micro">SPÁNEK</span>
            <span class="os-badge">${(() => { const sd = ics().computeSleepDebt(sleepHist, st.sleepGoal || 8, st.wakeTime || '07:00'); return (sd.debtHours >= 0 ? '+' : '') + fmtCzechDecimal(sd.debtHours) + ' h'; })()}</span>
          </div>
          <div class="os-big-num">${fmtCzechDecimal(st.sleepHours || 7.5)} h</div>
          <svg viewBox="0 0 130 48" width="100%" height="44" aria-label="Graf spánku">${sleepBars}</svg>
          <div class="os-meta">Usnout do <strong>${ics().computeSleepDebt(sleepHist, st.sleepGoal || 8, st.wakeTime || '07:00').recommendedBedtime}</strong> (budík ${esc(st.wakeTime || '07:00')})</div>
          <div class="os-row" style="gap:5px">
            <button type="button" class="os-btn sm" data-os-sleep="-0.5">−0,5 h</button>
            <button type="button" class="os-btn sm primary" data-os-sleep="0.5">+0,5 h</button>
          </div>
        </div>

        <!-- VAHA & KALORIE + AUTO-PROPOJENI FITKA (#12) -->
        <div class="os-mini-widget">
          <div class="os-card-head" style="margin-bottom:0">
            <span class="os-micro">VÁHA &amp; KCAL</span>
            <span class="os-meta">${fmtCzechDecimal(latestW)} kg</span>
          </div>
          <div class="os-big-num">${kcal} <span style="font-size:12px;font-weight:700;color:var(--os-muted)">kcal</span></div>
          ${hasGymWorkoutToday(st) ? '<span class="os-training-pill">Tréninkový den: cíl bílkovin a kcal</span>' : ''}
          <svg viewBox="0 0 124 44" width="100%" height="38" aria-label="Trend váhy">
            <polyline points="${wPts}" fill="none" stroke="var(--os-accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></polyline>
          </svg>
          <div class="os-row" style="justify-content:space-between">
            <span class="os-meta">${protein} g bílk.</span>
            <button type="button" class="os-btn sm" data-os-nav-app="kalorie">Deník →</button>
          </div>
        </div>

        <!-- CTENI / STUDIUM -->
        <div class="os-mini-widget">
          <div class="os-card-head" style="margin-bottom:0">
            <span class="os-micro">ČTENÍ / STUDIUM</span>
            <span class="os-meta">${readMin}/${readGoal}m</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <svg width="52" height="52" viewBox="0 0 52 52" style="flex-shrink:0">
              <circle cx="26" cy="26" r="${rr}" fill="none" stroke="var(--os-border)" stroke-width="4.5"></circle>
              <circle cx="26" cy="26" r="${rr}" fill="none" stroke="var(--os-accent)" stroke-width="4.5" stroke-linecap="round"
                stroke-dasharray="${rc.toFixed(1)}" stroke-dashoffset="${rDash.toFixed(1)}" transform="rotate(-90 26 26)"
                style="transition:stroke-dashoffset 0.5s cubic-bezier(0.22,1,0.36,1)"></circle>
              <text x="26" y="30" text-anchor="middle" fill="var(--os-text)" font-size="11" font-weight="800">${readPct}%</text>
            </svg>
            <svg viewBox="0 0 80 38" width="100%" height="36" aria-label="Týdenní čtení">${readBars}</svg>
          </div>
          <button type="button" class="os-btn sm primary" data-os-read="5" style="width:100%">+5 min čtení</button>
        </div>
      </div>
    `;
  }

  /* 7. Rocni Heatmapa 2027 (GitHub-style) */
  function renderHeatmap2027(score) {
    const cells = [];
    const st = data().state;
    const today = todayIsoLocal();
    const first = shiftIsoDate(today, -103);
    for (let i = 0; i < 104; i++) {
      const day = shiftIsoDate(first, i);
      const pct = data().habitsPctOnDate(st, day);
      const lv = pct >= 80 ? 4 : pct >= 55 ? 3 : pct >= 30 ? 2 : pct > 0 ? 1 : 0;
      const label = shortCzDate(day) + ' ' + day.slice(0, 4) + ': ' + pct + ' % návyků';
      cells.push(`<span class="os-hm-cell ${lv ? 'l' + lv : ''}" title="${esc(label)}" aria-label="${esc(label)}"></span>`);
    }
    return `<div class="os-heatmap">${cells.join('')}</div>
      <div class="os-row" style="justify-content:space-between;margin-top:6px">
        <span class="os-meta">${shortCzDate(first)} ${first.slice(0, 4)}</span>
        <span class="os-meta">Dnes ${shortCzDate(today)} ${today.slice(0, 4)}</span>
      </div>`;
  }

  function renderHabitHistory(st) {
    const habits = st.habits || [];
    const weeks = new Set();
    habits.forEach((h) => Object.keys(h.history || {}).forEach((w) => weeks.add(w)));
    const sorted = Array.from(weeks).sort().reverse();
    const dayNames = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
    return `
      <details class="os-card" ${ui.habitHistoryOpen ? 'open' : ''} id="os-habit-history">
        <summary class="os-h2" style="cursor:pointer">Předchozí týdny</summary>
        ${sorted.length ? sorted.map((w) => {
          return `
            <h4 style="margin:16px 0 8px">${esc(shortCzDate(w))} ${esc(w.slice(0, 4))} až ${esc(shortCzDate(shiftIsoDate(w, 6)))} ${esc(shiftIsoDate(w, 6).slice(0, 4))}</h4>
            <table class="os-matrix-table">
              <thead><tr><th>Návyk</th>${dayNames.map((d) => `<th>${d}</th>`).join('')}</tr></thead>
              <tbody>
                ${habits.filter((h) => h.history && Array.isArray(h.history[w])).map((h) => `
                  <tr><td>${esc(h.title)}</td>${dayNames.map((d, i) => {
                    const day = shiftIsoDate(w, i);
                    const done = Boolean(h.history[w][i]);
                    const frozen = (st.streakFreezes && st.streakFreezes[day.slice(0, 7)] || []).includes(day);
                    return `<td style="text-align:center" aria-label="${esc(h.title)} ${esc(day)}: ${done ? 'splněno' : frozen ? 'zmrazeno' : 'bez záznamu'}">${done ? '✓' : frozen ? '❄' : '·'}</td>`;
                  }).join('')}</tr>`).join('')}
              </tbody>
            </table>`;
        }).join('') : '<p class="os-meta">Až začne nový týden, předchozí záznamy najdete tady.</p>'}
      </details>`;
  }

  function hasGymWorkoutToday(st) {
    const today = todayIsoLocal();
    if (st && st.dailyReviews && st.dailyReviews[today] && Number(st.dailyReviews[today].trenink) === 1) return true;
    try {
      const gd = root.GymData;
      if (gd && typeof gd.sessionsOn === 'function') {
        const list = gd.sessionsOn(today);
        if (Array.isArray(list) && list.length > 0) return true;
      }
      if (gd && gd.state && Array.isArray(gd.state.sessions)) {
        if (gd.state.sessions.some((s) => String(s.started_at || '').slice(0, 10) === today)) return true;
      }
    } catch (_e) {}
    return false;
  }

  function currentWeekDates() {
    const d = new Date();
    const dayIdx = (d.getDay() + 6) % 7; // 0 = Po .. 6 = Ne
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayIdx);
    const out = [];
    for (let i = 0; i < 7; i++) {
      const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      out.push(cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0'));
    }
    return out;
  }

  function isoWeekId(dateObj) {
    const d = dateObj || new Date();
    const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
    return tmp.getUTCFullYear() + '-W' + String(weekNo).padStart(2, '0');
  }

  function daysUntilIso(targetIso) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const p = String(targetIso || '').split('-').map(Number);
    if (p.length !== 3) return 0;
    const end = new Date(p[0], p[1] - 1, p[2]);
    return Math.round((end - start) / 86400000);
  }

  function renderCorrelationsBox(st) {
    const corr = ics().computeCorrelations(st.dailyReviews || {});
    const fmt = (v) => v == null ? '-'.replace('\u2014', '-') : fmtCzechDecimal(v);
    return `
      <div class="os-card">
        <div class="os-card-head" style="margin-bottom:8px">
          <div>
            <span class="os-micro">AUTOMATICKÉ KORELACE Z VAŠICH DAT</span>
            <h3 class="os-h2">Co nejvíc ovlivňuje váš den</h3>
          </div>
        </div>
        <div class="os-corr-cards">
          <div class="os-corr-box">
            <span class="os-micro">Trénink vs. bez tréninku</span>
            <div style="font-size:12.5px">S tréninkem (n=${corr.training.yes.n}): <strong>Nálada ${fmt(corr.training.yes.mood)}</strong> · Energie ${fmt(corr.training.yes.energy)}</div>
            <div class="os-meta">Bez tréninku (n=${corr.training.no.n}): Nálada ${fmt(corr.training.no.mood)} · Energie ${fmt(corr.training.no.energy)}</div>
          </div>
          <div class="os-corr-box">
            <span class="os-micro">Spánek 8+ h vs. pod 8 h</span>
            <div style="font-size:12.5px">8+ h (n=${corr.sleep.high.n}): <strong>Energie ${fmt(corr.sleep.high.energy)}</strong> · Stres ${fmt(corr.sleep.high.stress)}</div>
            <div class="os-meta">Pod 8 h (n=${corr.sleep.low.n}): Energie ${fmt(corr.sleep.low.energy)} · Stres ${fmt(corr.sleep.low.stress)}</div>
          </div>
          <div class="os-corr-box">
            <span class="os-micro">Tráva vs. bez trávy</span>
            <div style="font-size:12.5px">S trávou (n=${corr.weed.yes.n}): Nálada ${fmt(corr.weed.yes.mood)} · Energie ${fmt(corr.weed.yes.energy)}</div>
            <div class="os-meta">Bez (n=${corr.weed.no.n}): Nálada ${fmt(corr.weed.no.mood)} · Další spánek: ${corr.weed.yes.nextSleep == null ? '-' : fmtCzechDecimal(corr.weed.yes.nextSleep) + ' h'}</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildCurrentWeekSummary(st) {
    const weekDates = currentWeekDates();
    const map = st.dailyReviews || {};
    const weekList = weekDates.map((d) => map[d]).filter(Boolean);
    const list = weekList.length ? weekList : Object.keys(map).sort().slice(-7).map((k) => map[k]);
    const avg = (k) => list.length ? Math.round((list.reduce((s, r) => s + (Number(r[k]) || 0), 0) / list.length) * 10) / 10 : 0;
    const stepsArr = list.filter((r) => Number(r.kroky) > 0);
    const avgSteps = stepsArr.length ? Math.round(stepsArr.reduce((s, r) => s + Number(r.kroky), 0) / stepsArr.length) : 0;
    const sortedMood = list.slice().sort((a, b) => (Number(b.nalada) || 0) - (Number(a.nalada) || 0));
    const best = sortedMood[0];
    const worst = sortedMood[sortedMood.length - 1];
    return {
      weekId: isoWeekId(new Date()),
      count: list.length,
      avgSleep: avg('spanek'),
      avgMood: avg('nalada'),
      avgEnergy: avg('energie'),
      avgStress: avg('stres'),
      avgSteps,
      workouts: list.filter((r) => Number(r.trenink) === 1).length,
      ankiDays: list.filter((r) => Boolean(r.anki)).length,
      habitsPct: activeHabitsPct(st),
      bestDay: best ? shortCzDate(best.datum) + ' (nálada ' + best.nalada + '/10)' : 'zatím bez dat',
      worstDay: worst ? shortCzDate(worst.datum) + ' (nálada ' + worst.nalada + '/10)' : 'zatím bez dat',
    };
  }

  function renderEveningModal(st) {
    if (!ui.eveningOpen) return '';
    const today = todayIsoLocal();
    const todayIdx = (new Date().getDay() + 6) % 7;
    const unfinished = (st.habits || []).filter((h) => !h.paused && !(h.days && h.days[todayIdx]));
    const draft = getReviewDraft(Object.assign({}, st, { reviewDate: today }));
    if (hasGymWorkoutToday(st)) draft.trenink = 1;

    return `
      <div class="os-modal-back" data-os-action="close-evening">
        <div class="os-modal-card" data-os-stop-prop="1">
          <div class="os-card-head">
            <div>
              <span class="os-micro">RYCHLÝ VEČERNÍ CHECK-IN (10 S)</span>
              <h3 class="os-h2">Uzavřít dnešek (${shortCzDate(today)})</h3>
            </div>
            <button type="button" class="os-icon-btn" data-os-action="close-evening" aria-label="Zavřít">×</button>
          </div>

          <div class="os-micro" style="margin-bottom:6px">Nedokončené aktivní návyky (${unfinished.length})</div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px">
            ${unfinished.length ? unfinished.map((h) => `
              <div class="os-check-row" data-os-dot="${esc(h.id)}:${todayIdx}">
                <div>
                  <div style="font-size:13px;font-weight:700">${esc(h.title)}</div>
                  ${Number(st.energyLevel) === 1 && h.minLabel ? `<span class="os-min-badge">Min. verze: ${esc(h.minLabel)}</span>` : ''}
                </div>
                <span class="os-badge">Splnit</span>
              </div>
            `).join('') : '<div class="os-meta" style="color:#10b981;font-weight:700">Všechny dnešní návyky jsou splněny!</div>'}
          </div>

          <div class="os-row" style="margin-bottom:10px;justify-content:space-between">
            <div>
              <div class="os-micro" style="margin-bottom:4px">Trénink</div>
              <button type="button" class="os-btn sm ${draft.trenink ? 'primary' : ''}" data-os-rev-bool="trenink:${draft.trenink ? 0 : 1}">${draft.trenink ? '✓ Ano (1)' : 'Ne (0)'}</button>
            </div>
            <div>
              <div class="os-micro" style="margin-bottom:4px">Anki</div>
              <button type="button" class="os-btn sm ${draft.anki ? 'primary' : ''}" data-os-rev-bool="anki:${draft.anki ? 0 : 1}">${draft.anki ? '✓ Splněno' : 'Ne'}</button>
            </div>
            <div>
              <div class="os-micro" style="margin-bottom:4px">Tráva</div>
              <button type="button" class="os-btn sm ${draft.trava ? 'primary' : ''}" data-os-rev-bool="trava:${draft.trava ? 0 : 1}">${draft.trava ? 'Ano (1)' : 'Ne (0)'}</button>
            </div>
          </div>

          <div class="os-form-field">
            <span class="os-micro">Nálada: <strong>${draft.nalada}</strong></span>
            <div class="os-scale-row">${[1,2,3,4,5,6,7,8,9,10].map((n) => `<button type="button" class="os-scale-btn ${Number(draft.nalada) === n ? 'active' : ''}" data-os-rev-scale="nalada:${n}">${n}</button>`).join('')}</div>
          </div>
          <div class="os-form-field">
            <span class="os-micro">Energie: <strong>${draft.energie}</strong></span>
            <div class="os-scale-row">${[1,2,3,4,5,6,7,8,9,10].map((n) => `<button type="button" class="os-scale-btn ${Number(draft.energie) === n ? 'active' : ''}" data-os-rev-scale="energie:${n}">${n}</button>`).join('')}</div>
          </div>
          <div class="os-form-field">
            <span class="os-micro">Stres: <strong>${draft.stres}</strong></span>
            <div class="os-scale-row">${[1,2,3,4,5,6,7,8,9,10].map((n) => `<button type="button" class="os-scale-btn ${Number(draft.stres) === n ? 'active' : ''}" data-os-rev-scale="stres:${n}">${n}</button>`).join('')}</div>
          </div>

          <button type="button" class="os-btn primary" data-os-action="save-evening" style="width:100%;margin-top:8px">Uložit a dobrou noc</button>
        </div>
      </div>
    `;
  }

  function todayIsoLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function shiftIsoDate(iso, deltaDays) {
    const parts = String(iso || todayIsoLocal()).split('-').map(Number);
    const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    dt.setDate(dt.getDate() + deltaDays);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  function shortCzDate(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return iso;
    return Number(p[2]) + '. ' + Number(p[1]) + '.';
  }

  function getReviewDraft(st) {
    const date = st.reviewDate || todayIsoLocal();
    if (ui.reviewDraft && ui.reviewDraft.datum === date) return ui.reviewDraft;
    const saved = (st.dailyReviews && st.dailyReviews[date]) || null;
    ui.reviewDraft = saved
      ? Object.assign({}, saved)
      : {
          datum: date,
          spanek: st.sleepHours || 8.0,
          trenink: 0,
          trava: 0,
          nalada: 7,
          energie: 7,
          stres: 4,
          kroky: 6000,
          kcal: 2800,
          anki: true,
          ankiCards: 70,
          poznamka: '',
        };
    return ui.reviewDraft;
  }

  function getReviewsInRange(st) {
    const map = st.dailyReviews || {};
    const keys = Object.keys(map).sort();
    const maxCount = Number(st.reviewRange) || 14;
    return keys.slice(-maxCount).map((k) => map[k]);
  }

  function activeHabitsPct(st) {
    const active = (st.habits || []).filter((h) => !h.paused);
    if (!active.length) return 0;
    const totalDots = active.length * 7;
    const doneDots = active.reduce((sum, h) => sum + (h.days || []).filter(Boolean).length, 0);
    return Math.round((doneDots / totalDots) * 100);
  }

  function renderMoodEnergyStressChart(st, list) {
    const isPaper = st.theme === 'paper';
    const bg = isPaper ? '#F3ECE0' : st.theme === 'mission' ? '#0D0F14' : '#0A1628';
    const grid = isPaper ? 'rgba(68,52,34,0.12)' : 'rgba(255,255,255,0.10)';
    const w = 560;
    const h = 195;
    const padL = 32;
    const padR = 20;
    const padT = 18;
    const padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    if (!list.length) return '<p class="os-meta">Zatím nejsou uložena žádná denní review.</p>';

    function xFor(i) {
      if (list.length === 1) return padL + plotW / 2;
      return padL + (i / (list.length - 1)) * plotW;
    }
    function yFor(v) {
      const clamped = Math.max(1, Math.min(10, Number(v) || 5));
      return padT + plotH - ((clamped - 1) / 9) * plotH;
    }

    function linePath(key) {
      return list.map((r, i) => xFor(i).toFixed(1) + ',' + yFor(r[key]).toFixed(1)).join(' ');
    }

    const avg = (key) => (list.reduce((s, r) => s + (Number(r[key]) || 0), 0) / list.length);

    const gridLines = [2, 5, 8, 10].map((val) => {
      const y = yFor(val).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="${grid}" stroke-width="1"></line>
        <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" fill="var(--os-muted)" font-size="9.5">${val}</text>`;
    }).join('');

    const xLabels = list.map((r, i) => `<text x="${xFor(i).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="var(--os-muted)" font-size="9.5">${shortCzDate(r.datum)}</text>`).join('');

    const dots = (key, color) => list.map((r, i) => `<circle cx="${xFor(i).toFixed(1)}" cy="${yFor(r[key]).toFixed(1)}" r="4" fill="${color}" stroke="${bg}" stroke-width="1.5"></circle>`).join('');

    return `
      <div class="os-chart-legend" style="margin-bottom:8px">
        <span class="os-legend-item"><span class="os-anki-dot" style="background:#10b981"></span>Nálada (Ø ${fmtCzechDecimal(avg('nalada'))})</span>
        <span class="os-legend-item"><span class="os-anki-dot" style="background:#38bdf8"></span>Energie (Ø ${fmtCzechDecimal(avg('energie'))})</span>
        <span class="os-legend-item"><span class="os-anki-dot" style="background:#ef4444"></span>Stres (Ø ${fmtCzechDecimal(avg('stres'))})</span>
      </div>
      <svg class="os-svg-scene" viewBox="0 0 ${w} ${h}" role="img" aria-label="Graf nálady, energie a stresu">
        <rect width="${w}" height="${h}" fill="${bg}"></rect>
        ${gridLines}
        <polyline points="${linePath('nalada')}" fill="none" stroke="#10b981" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></polyline>
        <polyline points="${linePath('energie')}" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></polyline>
        <polyline points="${linePath('stres')}" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-dasharray="5 3" stroke-linecap="round" stroke-linejoin="round"></polyline>
        ${dots('nalada', '#10b981')}
        ${dots('energie', '#38bdf8')}
        ${dots('stres', '#ef4444')}
        ${xLabels}
      </svg>
    `;
  }

  function renderSleepStepsChart(st, list) {
    const isPaper = st.theme === 'paper';
    const bg = isPaper ? '#F3ECE0' : st.theme === 'mission' ? '#0D0F14' : '#0A1628';
    const w = 560;
    const h = 175;
    const padL = 32;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    if (!list.length) return '';

    const avgSleep = list.reduce((s, r) => s + (Number(r.spanek) || 0), 0) / list.length;
    const stepsList = list.filter((r) => Number(r.kroky) > 0);
    const avgSteps = stepsList.length ? Math.round(stepsList.reduce((s, r) => s + Number(r.kroky), 0) / stepsList.length) : 0;
    const kcalList = list.filter((r) => Number(r.kcal) > 0);
    const avgKcal = kcalList.length ? Math.round(kcalList.reduce((s, r) => s + Number(r.kcal), 0) / kcalList.length) : 0;

    const goalY = (padT + plotH - (8 / 11) * plotH).toFixed(1);
    const slotW = plotW / list.length;
    const barW = Math.min(34, Math.max(12, slotW * 0.56));

    const bars = list.map((r, i) => {
      const val = Math.max(0, Math.min(11, Number(r.spanek) || 0));
      const bh = (val / 11) * plotH;
      const bx = padL + i * slotW + (slotW - barW) / 2;
      const by = padT + plotH - bh;
      return `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="var(--os-accent)" opacity="0.88"></rect>
        <text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" fill="var(--os-text)" font-size="9.5" font-weight="800">${fmtCzechDecimal(val)}</text>
        <text x="${(bx + barW / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="var(--os-muted)" font-size="9.5">${shortCzDate(r.datum)}</text>
      `;
    }).join('');

    return `
      <div class="os-row" style="margin-bottom:8px;justify-content:space-between">
        <span class="os-badge">Ø spánek: ${fmtCzechDecimal(avgSleep)} h</span>
        <span class="os-badge">Ø kroky: ${avgSteps.toLocaleString('cs-CZ')}</span>
        <span class="os-badge">Ø spáleno: ${avgKcal.toLocaleString('cs-CZ')} kcal</span>
      </div>
      <svg class="os-svg-scene" viewBox="0 0 ${w} ${h}" role="img" aria-label="Graf spánku s linií cíle 8 hodin">
        <rect width="${w}" height="${h}" fill="${bg}"></rect>
        <line x1="${padL}" y1="${goalY}" x2="${w - padR}" y2="${goalY}" stroke="#10b981" stroke-width="1.4" stroke-dasharray="5 4"></line>
        <text x="${padL - 5}" y="${Number(goalY) + 3}" text-anchor="end" fill="#10b981" font-size="9.5" font-weight="800">8h</text>
        ${bars}
      </svg>
    `;
  }

  function renderCorrelationChart(st, list) {
    return `
      <div style="display:flex;flex-direction:column;gap:6px">
        <div class="os-corr-row" style="background:transparent;border:none;font-weight:800;color:var(--os-muted)">
          <span>Den</span><span>Trénink</span><span>Anki</span><span>Tráva</span><span>Aktivní návyky</span>
        </div>
        ${list.slice(-7).map((r) => {
            const habPct = data().habitsPctOnDate(st, r.datum);
            return `
          <div class="os-corr-row">
            <span style="font-weight:800">${shortCzDate(r.datum)}</span>
            <span><span class="os-anki-dot" style="display:inline-block;margin-right:4px;background:${r.trenink ? '#10b981' : 'rgba(255,255,255,0.18)'}"></span>${r.trenink ? 'Ano' : 'Ne'}</span>
            <span><span class="os-anki-dot" style="display:inline-block;margin-right:4px;background:${r.anki ? '#38bdf8' : 'rgba(255,255,255,0.18)'}"></span>${r.anki ? 'Splněno' : 'Ne'}</span>
            <span><span class="os-anki-dot" style="display:inline-block;margin-right:4px;background:${r.trava ? '#f59e0b' : 'rgba(255,255,255,0.18)'}"></span>${r.trava ? 'Ano' : 'Ne'}</span>
            <div style="display:flex;align-items:center;gap:6px">
              <div class="os-goal-track" style="flex:1;height:6px"><div class="os-goal-fill" style="width:${habPct}%"></div></div>
              <span style="font-weight:800">${habPct}%</span>
            </div>
          </div>
        `;
          }).join('')}
      </div>
    `;
  }

  function renderHabitMatrixInner(st, alwaysManage) {
    const dayNames = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
    const weekDates = currentWeekDates();
    const today = todayIsoLocal();
    const ym = today.slice(0, 7);
    const monthFreezes = (st.streakFreezes && st.streakFreezes[ym]) || [];
    const frozenList = Object.values(st.streakFreezes || {}).reduce((all, days) => all.concat(Array.isArray(days) ? days : []), []);
    const frozenToday = frozenList.includes(today);
    const remainingFreezes = Math.max(0, 2 - monthFreezes.length);
    const isLowEnergy = Number(st.energyLevel) === 1;
    const active = (st.habits || []).filter((h) => !h.paused);
    const paused = (st.habits || []).filter((h) => h.paused);
    const showMgr = alwaysManage || ui.manageHabits || ui.editMode;

    return `
      <div class="os-row" style="margin-bottom:8px;justify-content:space-between">
        ${isLowEnergy ? '<span class="os-min-badge">Nízká energie: zobrazeny Min. verze návyků</span>' : '<span class="os-meta">Frekvenční cíle 1 až 7x týdně</span>'}
        <button type="button" class="os-btn sm ${frozenToday ? 'primary' : ''}" data-os-action="freeze-today">❄ ${frozenToday ? 'Den zmrazen' : 'Zmrazit den'} (${remainingFreezes}/2)</button>
      </div>
      <table class="os-matrix-table">
        <thead>
          <tr>
            <th>Aktivní návyk (${active.length})</th>
            ${dayNames.map((d) => `<th>${d}<div class="os-meta">${shortCzDate(weekDates[dayNames.indexOf(d)])}</div></th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${active.map((h) => {
            const evalWk = ics().evaluateHabitWeek(h, frozenList, weekDates);
            const isEditing = ui.editingHabitId === h.id;
            return `
              <tr>
                <td>
                  ${isEditing ? `
                    <div class="os-row" style="gap:4px">
                      <input class="os-input" id="os-rename-habit-inp" value="${esc(h.title)}" style="min-width:95px;padding:5px 8px;font-size:12px" />
                      <input class="os-input" id="os-rename-habit-min" value="${esc(h.minLabel || '')}" placeholder="Min. verze" style="min-width:85px;padding:5px 8px;font-size:12px" />
                      <select class="os-input" id="os-rename-habit-freq" style="width:66px;padding:5px 6px;font-size:12px">
                        ${[1,2,3,4,5,6,7].map((n) => `<option value="${n}" ${(Number(h.targetPerWeek) || 7) === n ? 'selected' : ''}>${n}x/t</option>`).join('')}
                      </select>
                      <button type="button" class="os-btn sm primary" data-os-save-habit-name="${esc(h.id)}">OK</button>
                    </div>
                  ` : `
                    <div>${esc(h.title)}<span class="os-habit-stat">${evalWk.doneCount}/${evalWk.target}${evalWk.met ? ' Splněno' : ''}</span></div>
                    ${isLowEnergy && h.minLabel ? `<div class="os-min-badge">Min. verze: ${esc(h.minLabel)}</div>` : ''}
                    ${showMgr ? `
                      <div class="os-row" style="gap:4px;margin-top:4px">
                        <button type="button" class="os-btn sm" data-os-edit-habit="${esc(h.id)}">Upravit</button>
                        <button type="button" class="os-btn sm" data-os-pause-habit="${esc(h.id)}">Pozastavit</button>
                        <button type="button" class="os-btn sm danger" data-os-del-habit="${esc(h.id)}">Smazat</button>
                      </div>
                    ` : ''}
                  `}
                </td>
                ${(h.days || [0,0,0,0,0,0,0]).map((val, di) => {
                  const isFrozenDay = !val && frozenList.includes(weekDates[di]);
                  return `<td><button type="button" class="os-dot-btn ${val ? 'on' : isFrozenDay ? 'frozen' : ''}" data-os-dot="${esc(h.id)}:${di}" aria-label="${esc(h.title)} ${dayNames[di]}">${isFrozenDay ? '❄' : ''}</button></td>`;
                }).join('')}
              </tr>
            `;
          }).join('') || '<tr><td colspan="8" class="os-meta">Žádné aktivní návyky. Přidejte si vlastní níže.</td></tr>'}
        </tbody>
      </table>

      <div class="os-row" style="margin-top:11px;gap:6px">
        <input class="os-input" id="os-add-habit-name" type="text" placeholder="Nový návyk (např. Běh 5 km)..." style="flex:1;min-width:130px" />
        <input class="os-input" id="os-add-habit-min" type="text" placeholder="Min. verze (volitelné)" style="width:135px" />
        <select class="os-input" id="os-add-habit-freq" style="width:74px" aria-label="Frekvence týdně">
          <option value="7" selected>7x/t</option>
          <option value="6">6x/t</option>
          <option value="5">5x/t</option>
          <option value="4">4x/t</option>
          <option value="3">3x/t</option>
          <option value="2">2x/t</option>
          <option value="1">1x/t</option>
        </select>
        <button type="button" class="os-btn sm primary" data-os-action="add-habit">+ Přidat</button>
      </div>

      ${paused.length ? `
        <div class="os-paused-box">
          <div class="os-card-head" style="margin-bottom:${ui.showPaused ? '8px' : '0'}">
            <span class="os-micro">Pozastavené návyky (${paused.length}) · nepočítají se do skóre</span>
            <button type="button" class="os-btn sm" data-os-action="toggle-paused">${ui.showPaused ? 'Skrýt' : 'Zobrazit'}</button>
          </div>
          ${ui.showPaused ? `
            <div style="display:flex;flex-direction:column;gap:6px">
              ${paused.map((h) => {
                const cnt = (h.days || []).filter(Boolean).length;
                return `
                  <div class="os-check-row" style="cursor:default">
                    <div>
                      <div style="font-size:13px;font-weight:700;opacity:0.8">${esc(h.title)} <span class="os-habit-stat">${cnt}/7</span></div>
                      <div class="os-meta">Historie zachována</div>
                    </div>
                    <div class="os-row" style="gap:5px">
                      <button type="button" class="os-btn sm primary" data-os-resume-habit="${esc(h.id)}">Obnovit</button>
                      <button type="button" class="os-btn sm danger" data-os-del-habit="${esc(h.id)}">Smazat</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      ` : ''}
    `;
  }

  function renderHabitsSection(st) {
    const score = data().computeTodayScore(st);
    return `
      <div class="os-stack">
        <div class="os-card">
          <div class="os-card-head">
            <div>
              <span class="os-micro">SPRÁVA A TÝDENNÍ MATICE</span>
              <h3 class="os-h2">Habit Tracker</h3>
            </div>
            <span class="os-badge">Aktivní splnění: ${activeHabitsPct(st)} %</span>
          </div>
          <p class="os-meta" style="margin-bottom:10px">Přidávejte, upravujte nebo dočasně pozastavujte návyky. Pozastavené návyky si pamatují historii, ale nekazí denní skóre.</p>
          ${renderHabitMatrixInner(st, true)}
        </div>
        ${renderHabitHistory(st)}
        <div class="os-card">
          <div class="os-card-head">
            <span class="os-micro">NÁVYKY ZA POSLEDNÍCH 104 DNÍ</span>
            <span class="os-meta">${data().habitsPctOnDate(st, todayIsoLocal())} % dnes</span>
          </div>
          ${renderHeatmap2027(score)}
        </div>
      </div>
    `;
  }

  function renderDailyReviewSection(st) {
    const draft = getReviewDraft(st);
    if (draft.datum === todayIsoLocal() && hasGymWorkoutToday(st)) draft.trenink = 1;
    const list = getReviewsInRange(st);
    const ranges = [7, 14, 30];
    const sleepHist = list.map((r) => Number(r.spanek) || 0).filter((n) => n > 0);
    const sleepDebt = ics().computeSleepDebt(sleepHist.length ? sleepHist : (st.sleepHistory || []), st.sleepGoal || 8, st.wakeTime || '07:00');

    const scaleBtns = (field, cur) => [1,2,3,4,5,6,7,8,9,10].map((n) => `
      <button type="button" class="os-scale-btn ${Number(cur) === n ? 'active' : ''}" data-os-rev-scale="${field}:${n}">${n}</button>
    `).join('');

    let tabBody = '';
    if (ui.reviewTab === 'tyden') {
      const ws = buildCurrentWeekSummary(st);
      const ref = (st.weeklyReflections && st.weeklyReflections[ws.weekId]) || { worked: '', improve: '' };
      tabBody = `
        <div class="os-card">
          <div class="os-card-head">
            <div>
              <span class="os-micro">NEDĚLNÍ SOUHRN · ${esc(ws.weekId)}</span>
              <h3 class="os-h2">Týdenní review</h3>
            </div>
            <div class="os-row" style="gap:5px;flex-wrap:nowrap;flex-shrink:0">
              <button type="button" class="os-btn sm primary" data-os-action="copy-weekly-md">Kopírovat .md</button>
              <button type="button" class="os-btn sm" data-os-action="dl-weekly-md">Stáhnout ${esc(ws.weekId)}.md</button>
            </div>
          </div>
          <div class="os-wrapped-stats">
            <div class="os-wrapped-stat"><div class="os-micro">Ø Spánek</div><div class="os-big-num">${fmtCzechDecimal(ws.avgSleep)} h</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Ø Nálada / Energie</div><div class="os-big-num">${fmtCzechDecimal(ws.avgMood)} / ${fmtCzechDecimal(ws.avgEnergy)}</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Tréninky · Anki</div><div class="os-big-num">${ws.workouts} · ${ws.ankiDays} d</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Aktivní návyky</div><div class="os-big-num">${ws.habitsPct}%</div></div>
          </div>
          <div class="os-row" style="margin-bottom:12px;gap:8px">
            <span class="os-badge">Nejlepší den: ${esc(ws.bestDay)}</span>
            <span class="os-badge">Nejslabší den: ${esc(ws.worstDay)}</span>
            <span class="os-badge">Ø kroky: ${ws.avgSteps.toLocaleString('cs-CZ')}</span>
          </div>
          <div class="os-form-field">
            <span class="os-micro">Co fungovalo</span>
            <textarea class="os-textarea" id="os-wk-worked" rows="2" placeholder="Co se tento týden povedlo...">${esc(ref.worked || '')}</textarea>
          </div>
          <div class="os-form-field">
            <span class="os-micro">Co zlepšit příští týden</span>
            <textarea class="os-textarea" id="os-wk-improve" rows="2" placeholder="Jedna konkrétní věc na příští týden...">${esc(ref.improve || '')}</textarea>
          </div>
          <button type="button" class="os-btn primary" data-os-action="save-weekly-ref">Uložit týdenní reflexi</button>
        </div>
      `;
    } else if (ui.reviewTab === 'historie') {
      const map = st.dailyReviews || {};
      const q = String(ui.historySearch || '').trim().toLowerCase();
      const all = Object.keys(map).sort().reverse().map((k) => map[k]).filter((r) => {
        if (q && !(String(r.poznamka || '').toLowerCase().includes(q) || String(r.datum || '').includes(q))) return false;
        if (ui.historyFilter === 'energy7') return Number(r.energie) >= 7;
        if (ui.historyFilter === 'stress6') return Number(r.stres) >= 6;
        if (ui.historyFilter === 'train') return Number(r.trenink) === 1;
        if (ui.historyFilter === 'anki') return Boolean(r.anki);
        if (ui.historyFilter === 'weed') return Number(r.trava) === 1;
        return true;
      });
      const filters = [
        ['all', 'Vše'], ['energy7', 'Energie 7+'], ['stress6', 'Stres 6+'],
        ['train', 'S tréninkem'], ['anki', 'S Anki'], ['weed', 'S trávou'],
      ];
      tabBody = `
        <div class="os-card">
          <div class="os-card-head">
            <div>
              <span class="os-micro">CHYTRÝ FILTR A HLEDÁNÍ</span>
              <h3 class="os-h2">Historie záznamů (${all.length})</h3>
            </div>
          </div>
          <input class="os-input" id="os-hist-search" type="text" value="${esc(ui.historySearch)}" placeholder="Hledat v poznámkách ke dni nebo podle data..." style="margin-bottom:9px" />
          <div class="os-row" style="margin-bottom:12px;gap:5px">
            ${filters.map(([id, lbl]) => `<button type="button" class="os-btn sm ${ui.historyFilter === id ? 'primary' : ''}" data-os-hist-filter="${id}">${lbl}</button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${all.map((r) => `
              <div class="os-check-row" data-os-open-rev-date="${esc(r.datum)}">
                <div>
                  <div style="font-size:13.5px;font-weight:800">${shortCzDate(r.datum)} · Nálada ${r.nalada}/10 · Energie ${r.energie}/10 · Spánek ${fmtCzechDecimal(r.spanek || 0)} h</div>
                  <div class="os-meta">${r.trenink ? 'Trénink · ' : ''}${r.anki ? 'Anki · ' : ''}${r.trava ? 'Tráva · ' : ''}${esc(r.poznamka || 'Bez poznámky')}</div>
                </div>
                <span class="os-badge">Upravit</span>
              </div>
            `).join('') || '<p class="os-meta">Žádné záznamy neodpovídají zvolenému filtru.</p>'}
          </div>
        </div>
      `;
    } else if (ui.reviewTab === 'wrapped') {
      const wrapped = ics().computeMonthlyWrapped(st.dailyReviews || {}, st.habits || [], ui.wrappedMonth);
      tabBody = `
        <div class="os-wrapped-card">
          <div class="os-card-head">
            <div>
              <span class="os-micro">MĚSÍČNÍ SOUHRN</span>
              <h3 class="os-h2">Měsíční Wrapped (${esc(wrapped.yearMonth)})</h3>
            </div>
            <div class="os-row" style="gap:6px">
              <input class="os-input" id="os-wrapped-month" type="month" value="${esc(ui.wrappedMonth)}" style="width:142px;padding:5px 8px;font-size:12.5px" />
              <button type="button" class="os-btn sm primary" data-os-action="copy-wrapped">Kopírovat shrnutí</button>
            </div>
          </div>
          <div class="os-wrapped-stats">
            <div class="os-wrapped-stat"><div class="os-micro">Tréninky</div><div class="os-big-num">${wrapped.workouts}</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Spánek celkem</div><div class="os-big-num">${fmtCzechDecimal(wrapped.totalSleep)} h</div><div class="os-meta">Ø ${fmtCzechDecimal(wrapped.avgSleep)} h</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Kroky celkem</div><div class="os-big-num">${wrapped.totalSteps.toLocaleString('cs-CZ')}</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Dny s Anki</div><div class="os-big-num">${wrapped.ankiDays}</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Nejdelší série</div><div class="os-big-num">${wrapped.bestStreak} d</div></div>
            <div class="os-wrapped-stat"><div class="os-micro">Ø Nálada</div><div class="os-big-num">${fmtCzechDecimal(wrapped.avgMood)}/10</div></div>
          </div>
        </div>
      `;
    } else {
      tabBody = `
        <div class="os-grid-equal">
          <div class="os-card">
            <div class="os-card-head">
              <div>
                <span class="os-micro">OBSIDIAN ŠABLONA · 10 SEKUND</span>
                <h3 class="os-h2">Denní review</h3>
              </div>
              <div class="os-row" style="gap:4px">
                <button type="button" class="os-btn sm" data-os-rev-shift="-1" aria-label="Předchozí den">‹</button>
                <input class="os-input" id="os-rev-date" type="date" value="${esc(draft.datum)}" style="width:136px;padding:5px 8px;font-size:12.5px" />
                <button type="button" class="os-btn sm" data-os-rev-shift="1" aria-label="Další den">›</button>
              </div>
            </div>

            <div class="os-form-field">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="os-micro">Spánek (minulou noc)</span>
                <div class="os-row" style="gap:6px">
                  <button type="button" class="os-btn sm" data-os-rev-sleep="-0.5">−0,5</button>
                  <strong style="font-size:15px">${fmtCzechDecimal(draft.spanek == null ? 8 : draft.spanek)} h</strong>
                  <button type="button" class="os-btn sm primary" data-os-rev-sleep="0.5">+0,5</button>
                </div>
              </div>
              <div class="os-row" style="justify-content:space-between;margin-top:4px">
                <span class="os-meta">7d dluh: <strong>${sleepDebt.debtHours >= 0 ? '+' : ''}${fmtCzechDecimal(sleepDebt.debtHours)} h</strong> · Usnout: <strong>${sleepDebt.recommendedBedtime}</strong></span>
                <label class="os-meta" style="display:inline-flex;align-items:center;gap:4px">Budík <input class="os-input" id="os-wake-time" type="time" value="${esc(st.wakeTime || '07:00')}" style="width:86px;padding:3px 6px;font-size:11.5px" /></label>
              </div>
            </div>

            <div class="os-row" style="margin-bottom:12px;justify-content:space-between">
              <div>
                <div class="os-micro" style="margin-bottom:4px">Trénink</div>
                <div class="os-row" style="gap:4px">
                  <button type="button" class="os-btn sm ${draft.trenink ? 'primary' : ''}" data-os-rev-bool="trenink:1">Ano (1)</button>
                  <button type="button" class="os-btn sm ${!draft.trenink ? 'primary' : ''}" data-os-rev-bool="trenink:0">Ne (0)</button>
                </div>
              </div>
              <div>
                <div class="os-micro" style="margin-bottom:4px">Tráva</div>
                <div class="os-row" style="gap:4px">
                  <button type="button" class="os-btn sm ${draft.trava ? 'primary' : ''}" data-os-rev-bool="trava:1">Ano (1)</button>
                  <button type="button" class="os-btn sm ${!draft.trava ? 'primary' : ''}" data-os-rev-bool="trava:0">Ne (0)</button>
                </div>
              </div>
              <div>
                <div class="os-micro" style="margin-bottom:4px">Anki</div>
                <button type="button" class="os-btn sm ${draft.anki ? 'primary' : ''}" data-os-rev-bool="anki:${draft.anki ? 0 : 1}">${draft.anki ? '✓ Splněno' : 'Nesplněno'}</button>
              </div>
            </div>

            <div class="os-form-field">
              <span class="os-micro">Nálada (1 až 10): <strong>${draft.nalada}</strong></span>
              <div class="os-scale-row">${scaleBtns('nalada', draft.nalada)}</div>
            </div>
            <div class="os-form-field">
              <span class="os-micro">Energie (1 až 10): <strong>${draft.energie}</strong></span>
              <div class="os-scale-row">${scaleBtns('energie', draft.energie)}</div>
            </div>
            <div class="os-form-field">
              <span class="os-micro">Stres (1 až 10): <strong>${draft.stres}</strong></span>
              <div class="os-scale-row">${scaleBtns('stres', draft.stres)}</div>
            </div>

            <div class="os-row" style="margin-bottom:10px">
              <div style="flex:1;min-width:120px"><div class="os-micro" style="margin-bottom:4px">Kroky</div><input class="os-input" id="os-rev-kroky" type="number" inputmode="numeric" value="${esc(draft.kroky == null ? '' : draft.kroky)}" /></div>
              <div style="flex:1;min-width:110px"><div class="os-micro" style="margin-bottom:4px">Spáleno kcal</div><input class="os-input" id="os-rev-kcal" type="number" inputmode="numeric" value="${esc(draft.kcal == null ? '' : draft.kcal)}" /></div>
              <div style="width:88px"><div class="os-micro" style="margin-bottom:4px">Anki karet</div><input class="os-input" id="os-rev-anki-cards" type="number" inputmode="numeric" value="${esc(draft.ankiCards == null ? '' : draft.ankiCards)}" /></div>
            </div>
            <div class="os-row" style="margin-bottom:11px;gap:5px">
              <button type="button" class="os-btn sm" data-os-rev-steps="6000">6 000 kroků</button>
              <button type="button" class="os-btn sm" data-os-rev-steps="10000">10 000 kroků</button>
              <button type="button" class="os-btn sm" data-os-rev-steps="+1000">+1 000</button>
            </div>

            <div class="os-form-field">
              <span class="os-micro">Poznámka ke dni</span>
              <textarea class="os-textarea" id="os-rev-note" rows="2" placeholder="Poznámka do Obsidianu...">${esc(draft.poznamka || '')}</textarea>
            </div>

            <div class="os-row">
              <button type="button" class="os-btn primary" data-os-action="save-review" style="flex:1">Uložit denní review</button>
              <button type="button" class="os-btn sm" data-os-action="copy-review-md">Kopírovat .md</button>
              <button type="button" class="os-btn sm" data-os-action="dl-review-md">Stáhnout .md</button>
            </div>
          </div>

          <div class="os-stack">
            <div class="os-card">
              <div class="os-card-head">
                <div><span class="os-micro">GRAF 1 · VÝVOJ</span><h3 class="os-h2">Nálada, Energie a Stres</h3></div>
                <div class="os-seg" style="width:165px">
                  ${ranges.map((d) => `<button type="button" class="os-seg-btn ${Number(st.reviewRange || 14) === d ? 'active' : ''}" data-os-rev-range="${d}">${d} d</button>`).join('')}
                </div>
              </div>
              ${renderMoodEnergyStressChart(st, list)}
            </div>
            <div class="os-card">
              <div class="os-card-head" style="margin-bottom:8px"><div><span class="os-micro">GRAF 2 · REGENERACE</span><h3 class="os-h2">Spánek (h) &amp; Kroky</h3></div></div>
              ${renderSleepStepsChart(st, list)}
            </div>
            <div class="os-card">
              <div class="os-card-head" style="margin-bottom:8px"><div><span class="os-micro">GRAF 3 · KORELACE A NÁVYKY</span><h3 class="os-h2">Trénink · Anki · Tráva · Návyky</h3></div></div>
              ${renderCorrelationChart(st, list)}
            </div>
          </div>
        </div>
        ${renderCorrelationsBox(st)}
      `;
    }

    return `
      <div class="os-stack">
        <div class="os-seg">
          <button type="button" class="os-seg-btn ${ui.reviewTab === 'dnes' ? 'active' : ''}" data-os-rev-tab="dnes">Dnes &amp; Grafy</button>
          <button type="button" class="os-seg-btn ${ui.reviewTab === 'tyden' ? 'active' : ''}" data-os-rev-tab="tyden">Týdenní review</button>
          <button type="button" class="os-seg-btn ${ui.reviewTab === 'historie' ? 'active' : ''}" data-os-rev-tab="historie">Historie</button>
          <button type="button" class="os-seg-btn ${ui.reviewTab === 'wrapped' ? 'active' : ''}" data-os-rev-tab="wrapped">Wrapped</button>
        </div>
        ${tabBody}
      </div>
    `;
  }

  function renderBlockControls(blockId, idx, total) {
    if (!ui.editMode) return '';
    return `
      <div class="os-edit-bar">
        <span>Blok: ${esc(blockId)}</span>
        <div class="os-row" style="gap:4px">
          <button type="button" class="os-btn sm" data-os-move-block="${blockId}:up" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="os-btn sm" data-os-move-block="${blockId}:down" ${idx === total - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="os-btn sm danger" data-os-hide-block="${blockId}">Skrýt</button>
        </div>
      </div>
    `;
  }

  function renderEditStudioPanel(st) {
    if (!ui.editMode) return '';
    const themes = [
      ['aurora', 'Sklo nad horami'],
      ['mission', 'Mission Control'],
      ['paper', 'Teplý papír'],
      ['ocean', 'Půlnoční oceán'],
    ];
    const layouts = [
      ['bento', 'Bento (2 sl.)'],
      ['classic', 'Klasické'],
      ['compact', 'Kompaktní'],
    ];
    return `
      <div class="os-card" style="border-color:var(--os-accent)">
        <div class="os-card-head">
          <h3 class="os-h2">Editační studio</h3>
          <span class="os-badge">Ukládá se automaticky</span>
        </div>
        <div class="os-micro" style="margin-bottom:6px">Barevné téma (4 témata)</div>
        <div class="os-row" style="margin-bottom:12px">
          ${themes.map(([id, lbl]) => `
            <button type="button" class="os-btn sm ${st.theme === id ? 'primary' : ''}" data-os-set-theme="${id}">${lbl}</button>
          `).join('')}
        </div>
        <div class="os-micro" style="margin-bottom:6px">Rozložení stránky</div>
        <div class="os-row" style="margin-bottom:12px">
          ${layouts.map(([id, lbl]) => `
            <button type="button" class="os-btn sm ${st.layout === id ? 'primary' : ''}" data-os-set-layout="${id}">${lbl}</button>
          `).join('')}
        </div>
        ${(st.hiddenBlocks || []).length ? `
          <div class="os-micro" style="margin-bottom:6px">Skryté bloky</div>
          <div class="os-row" style="margin-bottom:12px">
            ${st.hiddenBlocks.map((b) => `<button type="button" class="os-btn sm" data-os-show-block="${esc(b)}">+ Zobrazit ${esc(b)}</button>`).join('')}
          </div>
        ` : ''}
        <div class="os-micro" style="margin-bottom:6px">Nová životní oblast (přidá vrchol do Radaru, větev i Sisyfa)</div>
        <div class="os-row" style="margin-bottom:12px">
          <input class="os-input" id="os-new-area-name" type="text" placeholder="Např. Finance, Hudba, Angličtina..." style="flex:1;min-width:160px" />
          <button type="button" class="os-btn primary sm" data-os-action="add-area">+ Oblast</button>
        </div>
        <div class="os-row">
          <span class="os-badge">${data().cloudStatus === 'synced' ? 'Synchronizováno se Supabase' : 'Lokální uložení'}</span>
          <button type="button" class="os-btn sm" data-os-action="sync-cloud">Synchronizovat</button>
          <button type="button" class="os-btn sm" data-os-action="export-json">Zálohovat JSON</button>
          <button type="button" class="os-btn sm danger" data-os-action="reset-all">Obnovit výchozí</button>
        </div>
      </div>
    `;
  }

  function renderHomeSection(st) {
    const score = data().computeTodayScore(st);
    const activeArea = st.areas.find((a) => a.id === st.selectedArea) || st.areas[0];
    const umim = activeArea.skills.filter((s) => s.mastery >= 2);
    const neumim = activeArea.skills.filter((s) => s.mastery < 2);

    const r = 56;
    const c = 2 * Math.PI * r;
    const dash = c - (score / 100) * c;

    const suggestions = [];
    for (const a of st.areas) {
      for (const sk of a.skills) {
        if (sk.mastery <= 1 && suggestions.length < 3) {
          suggestions.push({ type: 'skill', areaId: a.id, areaLabel: a.label, id: sk.id, text: sk.text, mastery: sk.mastery });
        }
      }
    }

    const order = (st.blockOrder || ['dnesHero', 'visual', 'widgets', 'goals', 'matrix', 'now']).filter((b) => !(st.hiddenBlocks || []).includes(b));

    const blocksHtml = order.map((bId, idx) => {
      const ctrl = renderBlockControls(bId, idx, order.length);

      if (bId === 'morning') {
        const today = todayIsoLocal();
        if (st.morningDismissedDate === today && !ui.editMode) return '';
        const sleepDebt = ics().computeSleepDebt(st.sleepHistory || [], st.sleepGoal || 8, st.wakeTime || '07:00');
        const elv = Number(st.energyLevel) || 2;
        return `
          <div class="os-card os-span-12">
            ${ctrl}
            <div class="os-card-head" style="margin-bottom:8px">
              <div>
                <span class="os-micro">RANNÍ KARTA DNE · ${czechShortDate()}</span>
                <h3 class="os-h2">Start dne &amp; Energy Mode</h3>
              </div>
              <button type="button" class="os-btn sm" data-os-action="dismiss-morning">Skrýt pro dnešek</button>
            </div>
            <div class="os-row" style="justify-content:space-between;gap:10px">
              <div class="os-row" style="gap:6px">
                <span class="os-badge">Spánek: ${fmtCzechDecimal(st.sleepHours || 7.5)} h (${sleepDebt.debtHours >= 0 ? '+' : ''}${fmtCzechDecimal(sleepDebt.debtHours)} h)</span>
                <span class="os-badge">Top 3: ${st.top3.filter((x) => x.done).length}/${st.top3.length}</span>
                <span class="os-badge">${hasGymWorkoutToday(st) ? 'Trénink zapsán' : 'Plán: Fitko / běh'}</span>
              </div>
              <div class="os-seg" style="width:240px">
                <button type="button" class="os-seg-btn ${elv === 1 ? 'active' : ''}" data-os-energy-lvl="1">Nízká</button>
                <button type="button" class="os-seg-btn ${elv === 2 ? 'active' : ''}" data-os-energy-lvl="2">Střední</button>
                <button type="button" class="os-seg-btn ${elv === 3 ? 'active' : ''}" data-os-energy-lvl="3">Vysoká</button>
              </div>
            </div>
          </div>
        `;
      }

      if (bId === 'milestones') {
        const msList = st.milestones || [];
        return `
          <div class="os-card os-span-12">
            ${ctrl}
            <div class="os-card-head" style="margin-bottom:8px">
              <div>
                <span class="os-micro">ODPOČET HLAVNÍCH DAT</span>
                <h3 class="os-h2">MILNÍKY 2027</h3>
              </div>
              <span class="os-badge">${msList.length} milníků</span>
            </div>
            <div class="os-milestone-grid">
              ${msList.map((m) => {
                const days = daysUntilIso(m.date);
                return `
                  <div class="os-ms-card">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
                      <span style="font-size:13px;font-weight:800">${esc(m.title)}</span>
                      ${ui.editMode ? `<button type="button" class="os-btn sm danger" data-os-del-ms="${esc(m.id)}">×</button>` : ''}
                    </div>
                    <div class="os-ms-days">${days >= 0 ? 'Za ' + days + ' dní' : 'Proběhlo'}</div>
                    <div class="os-meta">Termín: ${shortCzDate(m.date)} · Připravenost ${m.readiness}%</div>
                    <div class="os-goal-track"><div class="os-goal-fill" style="width:${m.readiness}%"></div></div>
                    <button type="button" class="os-btn sm" data-os-ms-boost="${esc(m.id)}">+5 % příprava</button>
                  </div>
                `;
              }).join('')}
            </div>
            ${ui.editMode ? `
              <div class="os-row" style="margin-top:10px;gap:6px">
                <input class="os-input" id="os-new-ms-title" type="text" placeholder="Nový milník 2027..." style="flex:1;min-width:140px" />
                <input class="os-input" id="os-new-ms-date" type="date" value="2027-05-01" style="width:140px" />
                <button type="button" class="os-btn sm primary" data-os-action="add-ms">+ Milník</button>
              </div>
            ` : ''}
          </div>
        `;
      }

      if (bId === 'dnesHero') {
        return `
          <div class="os-card os-span-12">
            ${ctrl}
            <div class="os-dnes-grid">
              <div class="os-dnes-ring-box">
                <span class="os-micro">DNES · ${czechShortDate()}</span>
                <svg width="144" height="144" viewBox="0 0 144 144" aria-label="Dnešní skóre">
                  <defs>
                    <linearGradient id="osDnesGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stop-color="var(--os-accent)"></stop>
                      <stop offset="100%" stop-color="var(--os-accent-2)"></stop>
                    </linearGradient>
                  </defs>
                  <circle cx="72" cy="72" r="${r}" fill="none" stroke="var(--os-border)" stroke-width="11"></circle>
                  <circle cx="72" cy="72" r="${r}" fill="none" stroke="url(#osDnesGrad)" stroke-width="11" stroke-linecap="round"
                    stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}" transform="rotate(-90 72 72)"
                    style="transition:stroke-dashoffset 0.65s cubic-bezier(0.22,1,0.36,1);filter:drop-shadow(0 0 10px rgba(255,138,43,0.45))"></circle>
                  <text id="os-dnes-num" x="72" y="79" text-anchor="middle" class="os-dnes-pct">${score}%</text>
                </svg>
                <span class="os-meta">Živé skóre dneška</span>
              </div>

              <div style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
                <div class="os-card-head" style="margin-bottom:0">
                  <div>
                    <span class="os-micro">HLAVNÍ PRIORITY</span>
                    <h3 class="os-h2">TOP 3 DNES</h3>
                  </div>
                  <span class="os-badge">${st.top3.filter((x) => x.done).length} / ${st.top3.length} hotovo</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px">
                  ${st.top3.map((item) => `
                    <div class="os-check-row ${item.done ? 'done' : ''}" data-os-top3="${esc(item.id)}">
                      <div style="display:flex;align-items:center;gap:10px;min-width:0">
                        <span class="os-circle">${item.done ? '✓' : ''}</span>
                        <div style="min-width:0">
                          <div style="font-size:13.5px;font-weight:700;${item.done ? 'text-decoration:line-through;opacity:0.75' : ''}">${esc(item.title)}</div>
                          <div class="os-meta">${esc(item.tag)}</div>
                        </div>
                      </div>
                      <span class="os-badge">${item.done ? 'Hotovo' : 'Splnit'}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        `;
      }

      if (bId === 'visual') {
        let visualSvg = '';
        if (st.heroView === 'radar') visualSvg = renderHexRadarSvg(st);
        else if (st.heroView === 'strom') visualSvg = renderBotanicalTreeSvg(st);
        else if (st.heroView === 'sisyfos') {
          visualSvg = renderSisyphusHeroSvg(st, activeArea) +
            `<div class="os-sisy-grid">${st.areas.map((a) => {
              const p = data().areaProgress(a);
              const an = data().ankiColorForPct(p);
              return `<div class="os-mini-sisy ${st.selectedArea === a.id ? 'selected' : ''}" data-os-area="${esc(a.id)}">
                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800"><span>${esc(a.shortLabel || a.label)}</span><span style="color:${an.color}">${p}%</span></div>
                <div class="os-goal-track" style="margin-top:6px"><div class="os-goal-fill" style="width:${p}%;background:${an.color}"></div></div>
              </div>`;
            }).join('')}</div>`;
        } else {
          visualSvg = renderIsometricPathSvg(st, score);
        }

        return `
          <div class="os-card os-span-7">
            ${ctrl}
            <div class="os-seg" style="margin-bottom:12px">
              <button type="button" class="os-seg-btn ${st.heroView === 'path3d' ? 'active' : ''}" data-os-hero="path3d">3D Cesta</button>
              <button type="button" class="os-seg-btn ${st.heroView === 'radar' ? 'active' : ''}" data-os-hero="radar">Radar</button>
              <button type="button" class="os-seg-btn ${st.heroView === 'strom' ? 'active' : ''}" data-os-hero="strom">Strom</button>
              <button type="button" class="os-seg-btn ${st.heroView === 'sisyfos' ? 'active' : ''}" data-os-hero="sisyfos">Sisyfové</button>
            </div>
            ${visualSvg}
            <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--os-border)">
              <div class="os-card-head" style="margin-bottom:6px">
                <h3 class="os-h2">${esc(activeArea.label)}</h3>
                <span class="os-badge">${data().areaProgress(activeArea)} % · Lv.${activeArea.level}</span>
              </div>
              <div class="os-meta" style="margin-bottom:6px;color:var(--anki-green);font-weight:700">Co už umím (${umim.length})</div>
              <div class="os-row" style="margin-bottom:8px">
                ${umim.map((s) => {
                  const lv = data().ANKI_LEVELS[s.mastery] || data().ANKI_LEVELS[2];
                  return `<button type="button" class="os-anki-chip" data-os-cycle-skill="${esc(activeArea.id)}:${esc(s.id)}"><span class="os-anki-dot os-anki-${lv.key}"></span>${esc(s.text)}</button>`;
                }).join('') || '<span class="os-meta">Zatím prázdné</span>'}
              </div>
              <div class="os-meta" style="margin-bottom:6px;color:var(--anki-orange);font-weight:700">Co ještě neumím (${neumim.length})</div>
              <div class="os-row" style="margin-bottom:8px">
                ${neumim.map((s) => {
                  const lv = data().ANKI_LEVELS[s.mastery] || data().ANKI_LEVELS[0];
                  return `<button type="button" class="os-anki-chip" data-os-cycle-skill="${esc(activeArea.id)}:${esc(s.id)}"><span class="os-anki-dot os-anki-${lv.key}"></span>${esc(s.text)}</button>`;
                }).join('') || '<span class="os-meta">Vše zvládnuto!</span>'}
              </div>
              <div class="os-row">
                <input class="os-input" id="os-new-skill-txt" type="text" placeholder="Přidat dovednost do ${esc(activeArea.label)}..." style="flex:1;min-width:150px" />
                <button type="button" class="os-btn sm primary" data-os-action="add-skill">+ Přidat</button>
              </div>
            </div>
          </div>
        `;
      }

      if (bId === 'goals') {
        return `
          <div class="os-card os-span-5">
            ${ctrl}
            <div class="os-card-head">
              <div>
                <span class="os-micro">DLOUHODOBÝ SMĚR</span>
                <h3 class="os-h2">CÍLE 2027</h3>
              </div>
              <span class="os-badge">${st.goals2027.length} cílů</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:9px">
              ${st.goals2027.map((g) => {
                const gp = Math.min(100, Math.round((g.current / Math.max(1, g.target)) * 100));
                return `
                  <div class="os-goal-item">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                      <span style="font-size:13px;font-weight:700">${esc(g.title)}</span>
                      <div class="os-row" style="gap:6px">
                        <span class="os-meta" style="font-weight:800;color:var(--os-text)">${g.current} / ${g.target} ${esc(g.unit)}</span>
                        <button type="button" class="os-btn sm primary" data-os-goal-step="${esc(g.id)}">+${g.step}</button>
                      </div>
                    </div>
                    <div class="os-goal-track"><div class="os-goal-fill" style="width:${gp}%"></div></div>
                  </div>
                `;
              }).join('')}
            </div>
            ${ui.editMode ? `
              <div class="os-row" style="margin-top:10px">
                <input class="os-input" id="os-new-goal-txt" type="text" placeholder="Nový cíl 2027..." style="flex:1;min-width:140px" />
                <button type="button" class="os-btn sm primary" data-os-action="add-goal">+ Cíl</button>
              </div>
            ` : ''}
          </div>
        `;
      }

      if (bId === 'widgets') {
        return `
          <div class="os-span-12">
            ${ctrl}
            ${renderWidgetsBlock(st)}
          </div>
        `;
      }

      if (bId === 'matrix') {
        return `
          <div class="os-card os-span-7">
            ${ctrl}
            <div class="os-card-head">
              <div>
                <span class="os-micro">TÝDENNÍ KONZISTENCE</span>
                <h3 class="os-h2">MATICE NÁVYKŮ &amp; HISTORIE</h3>
              </div>
              <div class="os-row" style="gap:6px">
                <button type="button" class="os-btn sm ${ui.manageHabits ? 'primary' : ''}" data-os-action="toggle-manage-habits">${ui.manageHabits ? 'Hotovo' : 'Spravovat'}</button>
                <button type="button" class="os-btn sm" data-os-sec="habits">Vše →</button>
              </div>
            </div>
            ${renderHabitMatrixInner(st, false)}
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--os-border)">
              <div class="os-card-head" style="margin-bottom:8px">
                <span class="os-micro">NÁVYKY ZA POSLEDNÍCH 104 DNÍ</span>
                <span class="os-meta">${data().habitsPctOnDate(st, todayIsoLocal())} % dnes</span>
              </div>
              ${renderHeatmap2027(score)}
            </div>
          </div>
        `;
      }

      if (bId === 'review') {
        const list = getReviewsInRange(st);
        const last = list[list.length - 1];
        return `
          <div class="os-card os-span-5">
            ${ctrl}
            <div class="os-card-head">
              <div>
                <span class="os-micro">OBSIDIAN REVIEW &amp; GRAFY</span>
                <h3 class="os-h2">DENNÍ REVIEW</h3>
              </div>
              <button type="button" class="os-btn sm primary" data-os-sec="review">Vyplnit a grafy →</button>
            </div>
            ${last ? `
              <div class="os-row" style="margin-bottom:10px;gap:6px">
                <span class="os-badge">Poslední: ${shortCzDate(last.datum)}</span>
                <span class="os-badge">Nálada ${last.nalada}/10</span>
                <span class="os-badge">Spánek ${fmtCzechDecimal(last.spanek)} h</span>
              </div>
            ` : ''}
            ${renderMoodEnergyStressChart(st, list.slice(-7))}
          </div>
        `;
      }

      return `
        <div class="os-card os-span-5">
          ${ctrl}
          <div class="os-card-head">
            <div>
              <span class="os-micro">DALŠÍ KROK</span>
              <h3 class="os-h2">CO MÁM TEĎ DĚLAT?</h3>
            </div>
            <span class="os-badge">Anki priorita</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${suggestions.map((sg) => `
              <div class="os-check-row" data-os-now-act="skill:${esc(sg.areaId)}:${esc(sg.id)}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0">
                  <span class="os-anki-dot ${sg.mastery === 0 ? 'os-anki-red' : 'os-anki-orange'}"></span>
                  <div>
                    <div style="font-size:13px;font-weight:700">${esc(sg.text)}</div>
                    <div class="os-meta">${esc(sg.areaLabel)}</div>
                  </div>
                </div>
                <span class="os-badge">Posunout</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');

    const containerCls = st.layout === 'bento' ? 'os-blocks-bento' : 'os-stack';
    return `
      ${renderEditStudioPanel(st)}
      <div class="${containerCls}">${blocksHtml}</div>
    `;
  }

  function renderEnergySection(st) {
    const e = st.energy == null ? 65 : st.energy;
    const label = e <= 35 ? 'Režim šetření (Low Power)' : e <= 75 ? 'Běžný den' : 'Deep Focus';
    const today = st.planner.filter((t) => {
      if (t.fixed) return true;
      const ov = st.manualMove && st.manualMove[t.id];
      if (ov === 'today') return true;
      if (ov === 'tomorrow') return false;
      return t.minEnergy <= e;
    });
    const tomorrow = st.planner.filter((t) => !today.some((x) => x.id === t.id));

    return `
      <div class="os-stack">
        <div class="os-card">
          <div class="os-card-head">
            <div>
              <span class="os-badge">Energy Mode Planner</span>
              <h3 class="os-h2" style="margin-top:6px">${e} % · ${label}</h3>
            </div>
            <div class="os-seg" style="width:190px">
              <button type="button" class="os-seg-btn ${e === 25 ? 'active' : ''}" data-os-energy="25">25 %</button>
              <button type="button" class="os-seg-btn ${e === 65 ? 'active' : ''}" data-os-energy="65">65 %</button>
              <button type="button" class="os-seg-btn ${e === 95 ? 'active' : ''}" data-os-energy="95">95 %</button>
            </div>
          </div>
          <div class="os-energy-capsule">
            <div class="os-energy-fill" style="width:${e}%;background:linear-gradient(90deg, var(--os-accent), var(--os-accent-2))"></div>
            <input class="os-energy-range" id="os-energy-slider" type="range" min="0" max="100" step="5" value="${e}" aria-label="Posuvník energie" />
          </div>
          <div class="os-row" style="justify-content:space-between">
            <span class="os-meta">Tažením upravte dnešní kapacitu</span>
            <label class="os-btn sm" style="cursor:pointer">
              Import .ics kalendáře
              <input id="os-ics-input" type="file" accept=".ics,text/calendar" hidden />
            </label>
          </div>
        </div>
        <div class="os-grid-equal">
          <div class="os-card">
            <div class="os-card-head"><h3 class="os-h2">Dnes v plánu (${today.length})</h3></div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${today.map((t) => {
                const done = (st.donePlanner || []).includes(t.id);
                return `<div class="os-check-row ${done ? 'done' : ''}">
                  <div style="display:flex;align-items:center;gap:10px;flex:1" data-os-plan-done="${esc(t.id)}">
                    <span class="os-circle">${done ? '✓' : ''}</span>
                    <div><div style="font-size:13.5px;font-weight:700">${t.time ? esc(t.time) + ' · ' : ''}${esc(t.title)}</div><div class="os-meta">${esc(t.duration)}</div></div>
                  </div>
                  ${!t.fixed ? `<button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:tomorrow">→</button>` : '<span class="os-badge">Pevné</span>'}
                </div>`;
              }).join('')}
            </div>
          </div>
          <div class="os-card">
            <div class="os-card-head"><h3 class="os-h2">Odloženo na zítřek (${tomorrow.length})</h3></div>
            ${tomorrow.length === 0 ? '<p class="os-meta">Při aktuální energii stíháte celý plán.</p>' : `<div style="display:flex;flex-direction:column;gap:8px">${tomorrow.map((t) => `
              <div class="os-check-row"><div><div style="font-size:13.5px;font-weight:700">${esc(t.title)}</div><div class="os-meta">Min. energie ${t.minEnergy} %</div></div><button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:today">← Dnes</button></div>
            `).join('')}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderStudySection(st) {
    const cardsDone = st.anatomyCardsDone || 0;
    const pct = Math.min(100, Math.round((cardsDone / 1658) * 100));
    const pages = data().EXISTING_PAGES.filter((p) => ui.catalogFilter === 'Vše' || p.cat === ui.catalogFilter);
    return `
      <div class="os-grid-equal">
        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2">Anatomie a zkoušky</h3>
            <span class="os-badge">${cardsDone} / 1 658 (${pct} %)</span>
          </div>
          <div class="os-row" style="margin-bottom:10px">
            <button type="button" class="os-btn sm primary" data-os-anat="50">+50 karet Anki</button>
            <button type="button" class="os-btn sm" data-os-anat="100">+100 karet</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${data().EXAM_SCHEDULE.map((ex) => {
              const done = (st.doneExams || []).includes(ex.id);
              return `<div class="os-check-row ${done ? 'done' : ''}" data-os-exam="${esc(ex.id)}">
                <div style="display:flex;align-items:center;gap:10px"><span class="os-circle">${done ? '✓' : ''}</span><div style="font-size:13px;font-weight:700">${esc(ex.date)} · ${esc(ex.title)}</div></div>
              </div>`;
            }).join('')}
          </div>
        </div>
        <div class="os-card">
          <div class="os-card-head"><h3 class="os-h2">Testy a kvízy (14 Pages bez Studovny)</h3></div>
          <div class="os-seg" style="margin-bottom:10px">
            ${['Vše', 'Kvízy', 'Anatomie', 'Plán'].map((c) => `<button type="button" class="os-seg-btn ${ui.catalogFilter === c ? 'active' : ''}" data-os-cat="${c}">${c}</button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:7px">
            ${pages.map((p) => `<a class="os-check-row" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit"><span style="font-size:13px;font-weight:600">${esc(p.title)}</span><span class="os-badge">${esc(p.cat)}</span></a>`).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderObsidianSection() {
    const md = data().buildTreeObsidianMarkdown();
    return `
      <div class="os-grid-equal">
        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2">Export do Obsidianu (Co umím / Co neumím)</h3>
            <div class="os-row">
              <button type="button" class="os-btn sm primary" data-os-action="copy-tree-md">Kopírovat</button>
              <button type="button" class="os-btn sm" data-os-action="dl-tree-md">Stáhnout .md</button>
            </div>
          </div>
          <pre class="os-code" id="os-tree-md">${esc(md)}</pre>
        </div>
        <div class="os-card">
          <div class="os-card-head"><h3 class="os-h2">Načíst zpět z Obsidianu</h3></div>
          <textarea class="os-textarea" id="os-import-md" rows="7" placeholder="## Anatomie a FBMI
- umim: Klouby HK a DK
- neumim: Canalis inguinalis"></textarea>
          <div class="os-row" style="margin-top:10px">
            <button type="button" class="os-btn primary" data-os-action="import-tree-md">Synchronizovat do stromu</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderDrawer(st) {
    return `
      <div class="os-drawer-back ${ui.drawerOpen ? 'open' : ''}" data-os-action="close-drawer"></div>
      <aside class="os-drawer ${ui.drawerOpen ? 'open' : ''}" aria-label="Hlavní menu">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div style="font-size:17px;font-weight:800">Prokop OS 2027</div>
          <button type="button" class="os-icon-btn" data-os-action="close-drawer" aria-label="Zavřít menu">×</button>
        </div>
        <div class="os-drawer-group">Přehled</div>
        <button type="button" class="os-drawer-item ${st.section === 'home' ? 'active' : ''}" data-os-sec="home"><span>Hlavní přehled 2027</span></button>
        <button type="button" class="os-drawer-item ${st.section === 'habits' ? 'active' : ''}" data-os-sec="habits"><span>Habit Tracker (úpravy &amp; pauza)</span></button>
        <button type="button" class="os-drawer-item ${st.section === 'review' && ui.reviewTab !== 'wrapped' ? 'active' : ''}" data-os-sec="review"><span>Denní review &amp; Grafy</span></button>
        <button type="button" class="os-drawer-item ${st.section === 'review' && ui.reviewTab === 'wrapped' ? 'active' : ''}" data-os-action="open-wrapped"><span>Měsíční Wrapped</span></button>
        <button type="button" class="os-drawer-item ${st.section === 'dnes' ? 'active' : ''}" data-os-sec="dnes"><span>Dnes (Energy Mode + .ics)</span></button>

        <div class="os-drawer-group">Výživa a tělo (kcal-app)</div>
        <button type="button" class="os-drawer-item" data-os-nav-app="kalorie"><span>Kalorie a jídelní deník</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="progres"><span>Progres a váha</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="fitko"><span>Fitko a tréninky</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="jidla"><span>Jídla a zásoby</span><span>→</span></button>

        <div class="os-drawer-group">Studium a znalosti</div>
        <button type="button" class="os-drawer-item" data-os-action="toggle-study-menu"><span>Studium</span><span>${ui.openStudyMenu ? '▾' : '▸'}</span></button>
        ${ui.openStudyMenu ? `<div class="os-drawer-sub"><button type="button" class="os-drawer-item ${st.section === 'studium' ? 'active' : ''}" data-os-sec="studium"><span>Anatomie, Anki a 14 Pages</span></button></div>` : ''}

        <button type="button" class="os-drawer-item" data-os-action="toggle-obs-menu"><span>Obsidian Bridge</span><span>${ui.openObsMenu ? '▾' : '▸'}</span></button>
        ${ui.openObsMenu ? `<div class="os-drawer-sub"><button type="button" class="os-drawer-item ${st.section === 'obsidian' ? 'active' : ''}" data-os-sec="obsidian"><span>Sync Co umím / Co neumím</span></button></div>` : ''}

        <div class="os-drawer-group">Vzhled a úpravy</div>
        <button type="button" class="os-drawer-item" data-os-action="toggle-edit-from-drawer"><span>${ui.editMode ? 'Ukončit editační studio' : 'Otevřít editační studio'}</span></button>
      </aside>
    `;
  }

  function animateScoreNumber(fromVal, toVal) {
    const el = document.getElementById('os-dnes-num');
    if (!el || fromVal === toVal) return;
    const start = performance.now();
    const dur = 420;
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = Math.round(fromVal + (toVal - fromVal) * eased);
      el.textContent = cur + '%';
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function render() {
    const el = document.getElementById('screen-os2027');
    if (!el) return;
    data().ensureHabitWeek();
    renderedHabitDate = todayIsoLocal();
    const scroller = document.getElementById('screens');
    const prevScroll = scroller ? scroller.scrollTop : 0;

    const st = data().state;
    const score = data().computeTodayScore(st);
    const prevScore = ui.lastScore == null ? score : ui.lastScore;
    ui.lastScore = score;

    el.classList.remove('os-theme-aurora', 'os-theme-mission', 'os-theme-paper', 'os-theme-ocean', 'os-layout-compact');
    el.classList.add('os-theme-' + (st.theme || 'aurora'));
    if (st.layout === 'compact') el.classList.add('os-layout-compact');

    const titles = {
      home: 'Přehled 2027',
      habits: 'Habit Tracker',
      review: 'Denní review & Grafy',
      dnes: 'Dnes · Energie',
      studium: 'Studium a testy',
      obsidian: 'Obsidian Sync',
    };

    let content = '';
    if (st.section === 'habits') content = renderHabitsSection(st);
    else if (st.section === 'review') content = renderDailyReviewSection(st);
    else if (st.section === 'dnes') content = renderEnergySection(st);
    else if (st.section === 'studium') content = renderStudySection(st);
    else if (st.section === 'obsidian') content = renderObsidianSection();
    else content = renderHomeSection(st);

    el.innerHTML = `
      ${renderAlpineBackdrop()}
      ${renderDrawer(st)}${renderEveningModal(st)}
      <div class="os-wrap">
        <header class="os-topbar">
          <button type="button" class="os-icon-btn" data-os-action="open-drawer" aria-label="Otevřít menu">☰ Menu</button>
          <div class="os-top-center">
            ${renderRingMini(score)}
            <div>
              <div class="os-top-title">${titles[st.section] || 'Přehled 2027'}</div>
              <div class="os-top-sub">${st.xp || 0} XP dnes</div>
            </div>
          </div>
          <div class="os-row" style="gap:6px">
            <button type="button" class="os-icon-btn" data-os-action="open-evening">Večer<span class="os-hide-xs"> (10 s)</span></button>
            <button type="button" class="os-icon-btn ${ui.editMode ? 'active' : ''}" data-os-action="toggle-edit">${ui.editMode ? 'Hotovo' : 'Upravit'}</button>
          </div>
        </header>
        ${content}
      </div>
    `;

    bindEvents(el);
    if (scroller) scroller.scrollTop = prevScroll;
    if (prevScore !== score) animateScoreNumber(prevScore, score);
  }

  function bindEvents(el) {
    const st = data().state;
    const historyDetails = el.querySelector('#os-habit-history');
    if (historyDetails) historyDetails.addEventListener('toggle', () => { if (historyDetails.isConnected) ui.habitHistoryOpen = historyDetails.open; });

    el.querySelectorAll('[data-os-sec]').forEach((b) => {
      b.addEventListener('click', () => {
        st.section = b.dataset.osSec;
        ui.drawerOpen = false;
        data().save();
        render();
        const sc = document.getElementById('screens');
        if (sc) sc.scrollTop = 0;
      });
    });

    el.querySelectorAll('[data-os-nav-app]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.drawerOpen = false;
        if (root.KcalApp && typeof root.KcalApp.navigate === 'function') {
          root.KcalApp.navigate(b.dataset.osNavApp);
        }
      });
    });

    el.querySelectorAll('[data-os-top3]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        const item = st.top3.find((x) => x.id === n.dataset.osTop3);
        if (!item) return;
        item.done = !item.done;
        if (item.done) award(20, 'Splněno: ' + item.title, ev);
        else data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-water]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const delta = Number(b.dataset.osWater);
        st.water = Math.max(0, Math.min(16, (st.water || 0) + delta));
        if (delta > 0) award(5, 'Voda: ' + st.water + ' / ' + st.waterGoal, ev);
        else data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-sleep]').forEach((b) => {
      b.addEventListener('click', () => {
        const delta = Number(b.dataset.osSleep);
        st.sleepHours = Math.max(3, Math.min(12, Math.round(((st.sleepHours || 7.5) + delta) * 2) / 2));
        if (Array.isArray(st.sleepHistory) && st.sleepHistory.length) {
          st.sleepHistory[st.sleepHistory.length - 1] = st.sleepHours;
        }
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-read]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const add = Number(b.dataset.osRead);
        st.readingMin = Math.min(240, (st.readingMin || 0) + add);
        if (Array.isArray(st.readingHistory) && st.readingHistory.length) {
          st.readingHistory[st.readingHistory.length - 1] = st.readingMin;
        }
        award(10, '+' + add + ' min čtení / studia', ev);
        render();
      });
    });

    el.querySelectorAll('[data-os-goal-step]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const g = st.goals2027.find((x) => x.id === b.dataset.osGoalStep);
        if (!g) return;
        g.current = Math.min(g.target, g.current + g.step);
        award(15, g.title + ': ' + g.current + ' / ' + g.target + ' ' + g.unit, ev);
        render();
      });
    });

    el.querySelectorAll('[data-os-dot]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const [hId, dayIdx] = b.dataset.osDot.split(':');
        if (data().ensureHabitWeek() === 2 || (b.closest('.os-modal-card') && renderedHabitDate !== todayIsoLocal())) { data().save(); render(); return; }
        const h = st.habits.find((x) => x.id === hId);
        if (!h || !h.days) return;
        const i = Number(dayIdx);
        h.days[i] = h.days[i] ? 0 : 1;
        if (h.days[i]) award(10, h.title + ' splněno', ev);
        else data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-hero]').forEach((b) => {
      b.addEventListener('click', () => {
        st.heroView = b.dataset.osHero;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-area]').forEach((n) => {
      n.addEventListener('click', () => {
        st.selectedArea = n.dataset.osArea;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-cycle-skill]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const [aId, sId] = b.dataset.osCycleSkill.split(':');
        const area = st.areas.find((a) => a.id === aId);
        const sk = area && area.skills.find((s) => s.id === sId);
        if (!sk) return;
        sk.mastery = ((Number(sk.mastery) || 0) + 1) % 4;
        award(10, sk.text + ': ' + data().ANKI_LEVELS[sk.mastery].label, ev);
        render();
      });
    });

    el.querySelectorAll('[data-os-now-act]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        const [, aId, id] = n.dataset.osNowAct.split(':');
        const area = st.areas.find((a) => a.id === aId);
        const sk = area && area.skills.find((s) => s.id === id);
        if (sk) {
          sk.mastery = Math.min(3, (Number(sk.mastery) || 0) + 1);
          award(15, 'Posunuto: ' + sk.text, ev);
          render();
        }
      });
    });

    el.querySelectorAll('[data-os-set-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        st.theme = b.dataset.osSetTheme;
        data().save();
        showIsland('Téma aktivováno');
        render();
      });
    });

    el.querySelectorAll('[data-os-set-layout]').forEach((b) => {
      b.addEventListener('click', () => {
        st.layout = b.dataset.osSetLayout;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-move-block]').forEach((b) => {
      b.addEventListener('click', () => {
        const [id, dir] = b.dataset.osMoveBlock.split(':');
        const arr = (st.blockOrder || []).slice();
        const i = arr.indexOf(id);
        const j = dir === 'up' ? i - 1 : i + 1;
        if (i >= 0 && j >= 0 && j < arr.length) {
          const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
          st.blockOrder = arr;
          data().save();
          render();
        }
      });
    });

    el.querySelectorAll('[data-os-hide-block]').forEach((b) => {
      b.addEventListener('click', () => {
        st.hiddenBlocks = Array.from(new Set((st.hiddenBlocks || []).concat(b.dataset.osHideBlock)));
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-show-block]').forEach((b) => {
      b.addEventListener('click', () => {
        st.hiddenBlocks = (st.hiddenBlocks || []).filter((x) => x !== b.dataset.osShowBlock);
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-energy]').forEach((b) => {
      b.addEventListener('click', () => { st.energy = Number(b.dataset.osEnergy); data().save(); render(); });
    });

    const slider = el.querySelector('#os-energy-slider');
    if (slider) slider.addEventListener('input', (e) => { st.energy = Number(e.target.value); data().save(); render(); });

    const icsInput = el.querySelector('#os-ics-input');
    if (icsInput) {
      icsInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => {
          const evs = ics().parseIcs(String(r.result || ''));
          evs.slice(0, 10).forEach((ev) => {
            if (!st.planner.some((p) => p.id === ev.id)) {
              st.planner.unshift({ id: ev.id, title: ev.title + ' (' + ev.date + ')', time: ev.time, fixed: true, minEnergy: 0, areaId: 'anatomie', duration: 'Kalendář' });
            }
          });
          data().save();
          showIsland('Naimportováno ' + Math.min(10, evs.length) + ' událostí (.ics)');
          render();
        };
        r.readAsText(file);
      });
    }

    el.querySelectorAll('[data-os-plan-done]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        const id = n.dataset.osPlanDone;
        st.donePlanner = st.donePlanner || [];
        if (st.donePlanner.includes(id)) st.donePlanner = st.donePlanner.filter((x) => x !== id);
        else { st.donePlanner.push(id); award(15, 'Úkol splněn', ev); }
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-move]').forEach((b) => {
      b.addEventListener('click', () => {
        const [id, dest] = b.dataset.osMove.split(':');
        st.manualMove = st.manualMove || {};
        st.manualMove[id] = dest;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-anat]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const add = Number(b.dataset.osAnat);
        st.anatomyCardsDone = Math.min(1658, (st.anatomyCardsDone || 0) + add);
        award(15, '+' + add + ' karet anatomie', ev);
        render();
      });
    });

    el.querySelectorAll('[data-os-exam]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        const id = n.dataset.osExam;
        st.doneExams = st.doneExams || [];
        if (st.doneExams.includes(id)) st.doneExams = st.doneExams.filter((x) => x !== id);
        else { st.doneExams.push(id); award(15, 'Zkouška odškrtnuta', ev); }
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-cat]').forEach((b) => {
      b.addEventListener('click', () => { ui.catalogFilter = b.dataset.osCat; render(); });
    });



    // Stop propagation inside evening modal card
    el.querySelectorAll('[data-os-stop-prop]').forEach((n) => n.addEventListener('click', (e) => e.stopPropagation()));

    // Energy level (#7, #8)
    el.querySelectorAll('[data-os-energy-lvl]').forEach((b) => {
      b.addEventListener('click', () => {
        st.energyLevel = Number(b.dataset.osEnergyLvl);
        st.energy = st.energyLevel === 1 ? 25 : st.energyLevel === 2 ? 65 : 95;
        data().save();
        showIsland(st.energyLevel === 1 ? 'Nízká energie: aktivovány Min. verze návyků' : 'Energy Mode upraven');
        render();
      });
    });

    // Milestones (#11)
    el.querySelectorAll('[data-os-ms-boost]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const m = (st.milestones || []).find((x) => x.id === b.dataset.osMsBoost);
        if (m) { m.readiness = Math.min(100, (Number(m.readiness) || 0) + 5); award(10, m.title + ': ' + m.readiness + ' %', ev); render(); }
      });
    });
    el.querySelectorAll('[data-os-del-ms]').forEach((b) => {
      b.addEventListener('click', () => {
        st.milestones = (st.milestones || []).filter((x) => x.id !== b.dataset.osDelMs);
        data().save();
        render();
      });
    });

    // Review sub-tabs, wake time, history search/filter, wrapped month
    el.querySelectorAll('[data-os-rev-tab]').forEach((b) => {
      b.addEventListener('click', () => { ui.reviewTab = b.dataset.osRevTab; render(); });
    });
    const wakeInp = el.querySelector('#os-wake-time');
    if (wakeInp) wakeInp.addEventListener('change', (e) => { st.wakeTime = e.target.value || '07:00'; data().save(); render(); });

    const histInp = el.querySelector('#os-hist-search');
    if (histInp) histInp.addEventListener('input', (e) => { ui.historySearch = e.target.value; render(); });
    el.querySelectorAll('[data-os-hist-filter]').forEach((b) => {
      b.addEventListener('click', () => { ui.historyFilter = b.dataset.osHistFilter; render(); });
    });
    el.querySelectorAll('[data-os-open-rev-date]').forEach((n) => {
      n.addEventListener('click', () => {
        st.reviewDate = n.dataset.osOpenRevDate;
        ui.reviewDraft = null;
        ui.reviewTab = 'dnes';
        data().save();
        render();
      });
    });
    const wrapInp = el.querySelector('#os-wrapped-month');
    if (wrapInp) wrapInp.addEventListener('change', (e) => { ui.wrappedMonth = e.target.value || ui.wrappedMonth; render(); });

    // Habit Tracker management (edit, save rename, pause, resume, delete)
    el.querySelectorAll('[data-os-edit-habit]').forEach((b) => {
      b.addEventListener('click', () => { ui.editingHabitId = b.dataset.osEditHabit; render(); });
    });
    el.querySelectorAll('[data-os-save-habit-name]').forEach((b) => {
      b.addEventListener('click', () => {
        const inp = el.querySelector('#os-rename-habit-inp');
        const minInp = el.querySelector('#os-rename-habit-min');
        const freqSel = el.querySelector('#os-rename-habit-freq');
        const txt = (inp && inp.value || '').trim();
        const h = st.habits.find((x) => x.id === b.dataset.osSaveHabitName);
        if (h && txt) {
          h.title = txt;
          h.minLabel = (minInp && minInp.value || '').trim();
          h.targetPerWeek = Math.max(1, Math.min(7, Number(freqSel && freqSel.value) || 7));
        }
        ui.editingHabitId = null;
        data().save();
        showIsland('Návyk přejmenován');
        render();
      });
    });
    el.querySelectorAll('[data-os-pause-habit]').forEach((b) => {
      b.addEventListener('click', () => {
        const h = st.habits.find((x) => x.id === b.dataset.osPauseHabit);
        if (h) { h.paused = true; ui.showPaused = true; data().save(); showIsland('Návyk pozastaven: ' + h.title); render(); }
      });
    });
    el.querySelectorAll('[data-os-resume-habit]').forEach((b) => {
      b.addEventListener('click', () => {
        const h = st.habits.find((x) => x.id === b.dataset.osResumeHabit);
        if (h) { h.paused = false; data().save(); showIsland('Návyk obnoven: ' + h.title); render(); }
      });
    });
    el.querySelectorAll('[data-os-del-habit]').forEach((b) => {
      b.addEventListener('click', () => {
        st.habits = st.habits.filter((x) => x.id !== b.dataset.osDelHabit);
        data().save();
        showIsland('Návyk smazán');
        render();
      });
    });

    // Daily Review bindings
    const syncReviewInputs = () => {
      const draft = getReviewDraft(st);
      const kr = el.querySelector('#os-rev-kroky');
      const kc = el.querySelector('#os-rev-kcal');
      const ac = el.querySelector('#os-rev-anki-cards');
      const nt = el.querySelector('#os-rev-note');
      if (kr) draft.kroky = kr.value === '' ? '' : Number(kr.value);
      if (kc) draft.kcal = kc.value === '' ? '' : Number(kc.value);
      if (ac) draft.ankiCards = ac.value === '' ? '' : Number(ac.value);
      if (nt) draft.poznamka = nt.value;
      return draft;
    };

    const revDateInp = el.querySelector('#os-rev-date');
    if (revDateInp) {
      revDateInp.addEventListener('change', (e) => {
        st.reviewDate = e.target.value || todayIsoLocal();
        ui.reviewDraft = null;
        data().save();
        render();
      });
    }
    el.querySelectorAll('[data-os-rev-shift]').forEach((b) => {
      b.addEventListener('click', () => {
        st.reviewDate = shiftIsoDate(st.reviewDate || todayIsoLocal(), Number(b.dataset.osRevShift));
        ui.reviewDraft = null;
        data().save();
        render();
      });
    });
    el.querySelectorAll('[data-os-rev-sleep]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = syncReviewInputs();
        d.spanek = Math.max(3, Math.min(14, Math.round(((Number(d.spanek) || 8) + Number(b.dataset.osRevSleep)) * 2) / 2));
        render();
      });
    });
    el.querySelectorAll('[data-os-rev-bool]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = syncReviewInputs();
        const [f, v] = b.dataset.osRevBool.split(':');
        d[f] = f === 'anki' ? v === '1' : Number(v);
        render();
      });
    });
    el.querySelectorAll('[data-os-rev-scale]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = syncReviewInputs();
        const [f, v] = b.dataset.osRevScale.split(':');
        d[f] = Number(v);
        render();
      });
    });
    el.querySelectorAll('[data-os-rev-steps]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = syncReviewInputs();
        const v = b.dataset.osRevSteps;
        d.kroky = v === '+1000' ? (Number(d.kroky) || 0) + 1000 : Number(v);
        render();
      });
    });
    el.querySelectorAll('[data-os-rev-range]').forEach((b) => {
      b.addEventListener('click', () => {
        st.reviewRange = Number(b.dataset.osRevRange);
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-action]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const act = b.dataset.osAction;
        if (act === 'open-drawer') { ui.drawerOpen = true; render(); }
        else if (act === 'toggle-manage-habits') { ui.manageHabits = !ui.manageHabits; ui.editingHabitId = null; render(); }
        else if (act === 'toggle-paused') { ui.showPaused = !ui.showPaused; render(); }
        else if (act === 'add-habit') {
          const inp = el.querySelector('#os-add-habit-name');
          const minInp = el.querySelector('#os-add-habit-min');
          const freqSel = el.querySelector('#os-add-habit-freq');
          const txt = (inp && inp.value || '').trim();
          if (!txt) return;
          const freq = Math.max(1, Math.min(7, Number(freqSel && freqSel.value) || 7));
          st.habits.push({ id: 'h-' + Date.now(), title: txt, minLabel: (minInp && minInp.value || '').trim(), targetPerWeek: freq, xp: 15, paused: false, days: [0,0,0,0,0,0,0] });
          data().save();
          showIsland('Návyk přidán (' + freq + 'x/týden)');
          render();
        } else if (act === 'freeze-today') {
          const res = data().toggleStreakFreeze(todayIsoLocal());
          showIsland(res.ok ? (res.frozen ? 'Den zmrazen (zbývá ' + res.remaining + '/2)' : 'Zmrazení zrušeno') : 'Vyčerpali jste oba žolíky na tento měsíc');
          render();
        } else if (act === 'open-evening') {
          ui.eveningOpen = true;
          render();
        } else if (act === 'close-evening') {
          ui.eveningOpen = false;
          render();
        } else if (act === 'save-evening') {
          const today = todayIsoLocal();
          const d = getReviewDraft(Object.assign({}, st, { reviewDate: today }));
          data().saveDailyReview(today, d);
          ui.eveningOpen = false;
          award(25, 'Dnešek uzavřen, dobrou noc!', ev);
          render();
        } else if (act === 'dismiss-morning') {
          st.morningDismissedDate = todayIsoLocal();
          data().save();
          render();
        } else if (act === 'add-ms') {
          const t = (el.querySelector('#os-new-ms-title')?.value || '').trim();
          const dt = el.querySelector('#os-new-ms-date')?.value || '2027-05-01';
          if (!t) return;
          st.milestones = st.milestones || [];
          st.milestones.push({ id: 'ms-' + Date.now(), title: t, date: dt, readiness: 20 });
          data().save();
          showIsland('Milník přidán');
          render();
        } else if (act === 'open-wrapped') {
          st.section = 'review';
          ui.reviewTab = 'wrapped';
          ui.drawerOpen = false;
          data().save();
          render();
        } else if (act === 'save-weekly-ref') {
          const ws = buildCurrentWeekSummary(st);
          st.weeklyReflections = st.weeklyReflections || {};
          st.weeklyReflections[ws.weekId] = {
            worked: el.querySelector('#os-wk-worked')?.value || '',
            improve: el.querySelector('#os-wk-improve')?.value || '',
          };
          data().save();
          showIsland('Týdenní reflexe uložena');
        } else if (act === 'copy-weekly-md' || act === 'dl-weekly-md') {
          const ws = buildCurrentWeekSummary(st);
          const ref = {
            worked: el.querySelector('#os-wk-worked')?.value || (st.weeklyReflections?.[ws.weekId]?.worked || ''),
            improve: el.querySelector('#os-wk-improve')?.value || (st.weeklyReflections?.[ws.weekId]?.improve || ''),
          };
          const md = ics().buildWeeklyReviewMarkdown(ws, ref);
          if (act === 'copy-weekly-md' && navigator.clipboard) { void navigator.clipboard.writeText(md); showIsland('Týdenní .md zkopírováno'); }
          else {
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const u = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = u; a.download = ws.weekId + '.md'; a.click();
            setTimeout(() => URL.revokeObjectURL(u), 1000);
            showIsland('Staženo ' + ws.weekId + '.md');
          }
        } else if (act === 'copy-wrapped') {
          const w = ics().computeMonthlyWrapped(st.dailyReviews || {}, st.habits || [], ui.wrappedMonth);
          if (navigator.clipboard) { void navigator.clipboard.writeText(w.summaryText); showIsland('Měsíční Wrapped zkopírován'); }
        } else if (act === 'sync-cloud') {
          void data().syncNow().then((ok) => {
            showIsland(ok ? 'Synchronizováno se Supabase' : 'Uloženo lokálně (nepřihlášen)');
            render();
          });
        } else if (act === 'save-review') {
          const d = syncReviewInputs();
          data().saveDailyReview(d.datum, d);
          award(25, 'Denní review uloženo (' + shortCzDate(d.datum) + ')', ev);
          render();
        } else if (act === 'copy-review-md') {
          const d = syncReviewInputs();
          const md = ics().buildDailyReviewMarkdown(d);
          if (navigator.clipboard) { void navigator.clipboard.writeText(md); showIsland('Obsidian .md zkopírováno'); }
        } else if (act === 'dl-review-md') {
          const d = syncReviewInputs();
          const md = ics().buildDailyReviewMarkdown(d);
          const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = u; a.download = d.datum + '.md'; a.click();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
          showIsland('Staženo ' + d.datum + '.md');
        }
        else if (act === 'close-drawer') { ui.drawerOpen = false; render(); }
        else if (act === 'toggle-edit') { ui.editMode = !ui.editMode; render(); }
        else if (act === 'toggle-edit-from-drawer') { ui.editMode = !ui.editMode; ui.drawerOpen = false; st.section = 'home'; render(); }
        else if (act === 'toggle-study-menu') { ui.openStudyMenu = !ui.openStudyMenu; render(); }
        else if (act === 'toggle-obs-menu') { ui.openObsMenu = !ui.openObsMenu; render(); }
        else if (act === 'add-skill') {
          const inp = el.querySelector('#os-new-skill-txt');
          const txt = (inp && inp.value || '').trim();
          const area = st.areas.find((a) => a.id === st.selectedArea);
          if (!txt || !area) return;
          area.skills.push({ id: 'sk-' + Date.now(), text: txt, mastery: 0 });
          award(10, 'Přidáno do ' + area.label, ev);
          render();
        } else if (act === 'add-goal') {
          const inp = el.querySelector('#os-new-goal-txt');
          const txt = (inp && inp.value || '').trim();
          if (!txt) return;
          st.goals2027.push({ id: 'g-' + Date.now(), title: txt, current: 0, target: 100, unit: '%', step: 10 });
          data().save();
          showIsland('Cíl přidán');
          render();
        } else if (act === 'add-area') {
          const inp = el.querySelector('#os-new-area-name');
          const txt = (inp && inp.value || '').trim();
          if (!txt) return;
          const id = 'area-' + Date.now();
          st.areas.push({ id, shortLabel: txt.slice(0, 11), label: txt, level: 1, nextGoal: 'První krok', skills: [{ id: 's-' + Date.now(), text: 'Začít: ' + txt, mastery: 0 }] });
          st.selectedArea = id;
          data().save();
          showIsland('Nová oblast přidána');
          render();
        } else if (act === 'copy-tree-md') {
          const pre = el.querySelector('#os-tree-md');
          if (pre && navigator.clipboard) { void navigator.clipboard.writeText(pre.textContent || ''); showIsland('Markdown zkopírován'); }
        } else if (act === 'dl-tree-md') {
          const pre = el.querySelector('#os-tree-md');
          if (!pre) return;
          const blob = new Blob([pre.textContent || ''], { type: 'text/markdown;charset=utf-8' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = u; a.download = 'rustovy-strom-2027.md'; a.click();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
        } else if (act === 'import-tree-md') {
          const ta = el.querySelector('#os-import-md');
          const cnt = data().importTreeMarkdown(ta ? ta.value : '');
          showIsland(cnt > 0 ? 'Synchronizováno ' + cnt + ' položek' : 'Nebyl nalezen řádek - umim: / - neumim:');
          render();
        } else if (act === 'export-json') {
          const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = u; a.download = 'prokop-os2027-zaloha.json'; a.click();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
          showIsland('Záloha JSON stažena');
        } else if (act === 'reset-all') {
          data().resetToDefault();
          showIsland('Obnoveno výchozí rozvržení');
          render();
        }
      });
    });
  }

  function open(route) {
    const st = data().state;
    const sub = String(route || '').split('/')[1];
    if (sub && ['home', 'habits', 'review', 'dnes', 'studium', 'obsidian'].includes(sub)) st.section = sub;
    if (!ui.pwaActionHandled) {
      ui.pwaActionHandled = true;
      const act = new URLSearchParams(location.search).get('action');
      if (act === 'evening') ui.eveningOpen = true;
      else if (act === 'habits') st.section = 'habits';
      else if (act === 'water') {
        st.water = Math.min(16, (st.water || 0) + 1);
        data().save();
        showIsland('Přidána sklenice vody (' + st.water + '/' + (st.waterGoal || 8) + ')');
      }
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    }
    render();
    void data().loadCloud().then((changed) => { if (changed) render(); });
  }

  document.addEventListener('kcal-data', () => {
    const scr = document.getElementById('screen-os2027');
    if (scr && scr.classList.contains('active')) render();
  });

  function refreshHabitDate() {
    const scr = document.getElementById('screen-os2027');
    if (!scr || !scr.classList.contains('active')) return;
    if (renderedHabitDate === todayIsoLocal()) return;
    const active = document.activeElement;
    if (active && scr.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    render();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshHabitDate(); });
  setInterval(refreshHabitDate, 30000);

  root.OS2027 = { open, render };
  const initScr = document.getElementById('screen-os2027');
  if (initScr && initScr.classList.contains('active')) {
    open(decodeURIComponent((location.hash || '').replace(/^#/, '')));
  }
})(window);
