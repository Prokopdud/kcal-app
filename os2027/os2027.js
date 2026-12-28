/* Osobni aplikace 2027: nativni iOS / iPadOS rozhrani s levym drawerem, editacnim modem, Stromem a vice Sisyfy */
(function (root) {
  const data = () => root.OS2027Data;
  const ics = () => root.OS2027Ics;

  const ui = {
    drawerOpen: false,
    editMode: false,
    openStudyMenu: true,
    openObsMenu: true,
    catalogFilter: 'Vše',
    islandTimer: null,
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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
    }, 2300);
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
    setTimeout(() => badge.remove(), 900);
  }

  function award(amount, msg, ev) {
    const st = data().state;
    st.xp = Math.max(0, (st.xp || 0) + amount);
    data().save();
    if (ev) spawnFloatXp(ev, '+' + amount + ' XP');
    if (msg) showIsland(msg + ' (+' + amount + ' XP)');
  }

  function dailyPct() {
    const st = data().state;
    return Math.min(100, Math.round(((st.xp || 0) / 140) * 100));
  }

  function liveKcal() {
    const api = root.KcalApp;
    if (!api || typeof api.dayTotals !== 'function' || typeof api.todayISO !== 'function') {
      return { kcal: 0, protein: 0 };
    }
    try {
      const t = api.dayTotals(api.todayISO());
      return {
        kcal: Math.round((t && t.kcal) || 0),
        protein: Math.round((t && (t.protein || t.protein_g)) || 0),
      };
    } catch (_e) {
      return { kcal: 0, protein: 0 };
    }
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
          style="transition:stroke-dashoffset 0.5s cubic-bezier(0.22,1,0.36,1)"></circle>
        <text x="17" y="20.5" text-anchor="middle" fill="var(--os-text)" font-size="8.5" font-weight="800">${pct}%</text>
      </svg>
    `;
  }

  function renderBotanicalTreeSvg(st) {
    const isPaper = st.theme === 'paper';
    const skyTop = isPaper ? '#E5F2EA' : st.theme === 'ocean' ? '#071426' : st.theme === 'gold' ? '#1A1611' : '#0B1613';
    const skyBot = isPaper ? '#FBF7EF' : st.theme === 'ocean' ? '#0F223D' : st.theme === 'gold' ? '#261F17' : '#13201B';
    const bark = isPaper ? '#6B4C35' : '#7D5C43';
    const barkDark = isPaper ? '#513724' : '#583E2B';
    const textCol = isPaper ? '#1C1917' : '#F4F7F5';
    const mutedCol = isPaper ? '#57534E' : '#A9B8B0';

    const areas = st.areas || [];
    const slots = [
      { x: 132, y: 126, cx1: 252, cy1: 185, cx2: 190, cy2: 150 },
      { x: 240, y: 74, cx1: 282, cy1: 155, cx2: 262, cy2: 108 },
      { x: 378, y: 76, cx1: 318, cy1: 155, cx2: 348, cy2: 108 },
      { x: 472, y: 132, cx1: 348, cy1: 185, cx2: 418, cy2: 152 },
      { x: 158, y: 204, cx1: 258, cy1: 218, cx2: 208, cy2: 212 },
      { x: 444, y: 204, cx1: 342, cy1: 218, cx2: 394, cy2: 212 },
    ];

    const nodesHtml = areas.slice(0, 6).map((a, idx) => {
      const p = slots[idx] || slots[0];
      const pct = data().areaProgress(a);
      const anki = data().ankiColorForPct(pct);
      const selected = st.selectedArea === a.id;
      const r = selected ? 26 : 22;
      const ringR = r + 5;
      const ringC = 2 * Math.PI * ringR;
      const dash = ringC - (pct / 100) * ringC;
      const shortLbl = a.label.length > 18 ? a.label.slice(0, 17) + '…' : a.label;

      return `
        <g data-os-area="${esc(a.id)}" style="cursor:pointer">
          <path d="M 300 200 C ${p.cx1} ${p.cy1}, ${p.cx2} ${p.cy2}, ${p.x} ${p.y}" fill="none"
            stroke="${selected ? anki.color : bark}" stroke-width="${selected ? 6 : 4.2}" stroke-linecap="round"
            style="transition:stroke 0.35s ease, stroke-width 0.25s ease"></path>
          <g class="os-canopy-sway">
            <circle cx="${p.x - 18}" cy="${p.y - 16}" r="14" fill="${anki.color}" opacity="0.20"></circle>
            <circle cx="${p.x + 19}" cy="${p.y - 14}" r="12" fill="${anki.color}" opacity="0.18"></circle>
            <circle cx="${p.x}" cy="${p.y - 20}" r="15" fill="${anki.color}" opacity="0.14"></circle>
          </g>
          <circle cx="${p.x}" cy="${p.y}" r="${ringR}" fill="none" stroke="${anki.color}" stroke-opacity="0.25" stroke-width="3"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="${ringR}" fill="none" stroke="${anki.color}" stroke-width="3.2" stroke-linecap="round"
            stroke-dasharray="${ringC.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}" transform="rotate(-90 ${p.x} ${p.y})"
            style="transition:stroke-dashoffset 0.55s cubic-bezier(0.22,1,0.36,1), stroke 0.35s ease"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${anki.color}" opacity="${selected ? 0.96 : 0.86}"
            style="transition:all 0.3s cubic-bezier(0.34,1.56,0.64,1)"></circle>
          <circle cx="${p.x - 6}" cy="${p.y - 7}" r="5" fill="#ffffff" opacity="0.28"></circle>
          <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">${pct}%</text>
          <text x="${p.x}" y="${p.y + r + 18}" text-anchor="middle" fill="${textCol}" font-size="11.5" font-weight="${selected ? 800 : 600}">${esc(shortLbl)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="os-svg-scene" viewBox="0 0 600 325" role="img" aria-label="Růstový strom dovedností">
        <defs>
          <linearGradient id="osBotSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyTop}"></stop>
            <stop offset="100%" stop-color="${skyBot}"></stop>
          </linearGradient>
          <radialGradient id="osBotGlow" cx="50%" cy="44%" r="50%">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.22"></stop>
            <stop offset="100%" stop-color="#10b981" stop-opacity="0"></stop>
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="600" height="325" fill="url(#osBotSky)"></rect>
        <circle cx="300" cy="148" r="165" fill="url(#osBotGlow)"></circle>
        <circle class="os-firefly" cx="88" cy="78" r="2.2" fill="#fbbf24"></circle>
        <circle class="os-firefly" cx="512" cy="86" r="2.4" fill="#34d399" style="animation-delay:1.1s"></circle>
        <circle class="os-firefly" cx="298" cy="36" r="2" fill="#38bdf8" style="animation-delay:2.1s"></circle>
        <ellipse cx="300" cy="298" rx="235" ry="20" fill="#10b981" opacity="0.13"></ellipse>
        <path d="M 244 299 Q 282 288 288 262 Q 292 222 293 176 L 307 176 Q 308 222 312 262 Q 318 288 356 299 Q 322 295 300 292 Q 278 295 244 299 Z" fill="${bark}"></path>
        <path d="M 294 276 Q 296 226 297 182" fill="none" stroke="${barkDark}" stroke-width="2.5" opacity="0.6"></path>
        <path d="M 304 270 Q 303 224 302 186" fill="none" stroke="${barkDark}" stroke-width="2" opacity="0.5"></path>
        ${nodesHtml}
        <text x="16" y="24" fill="${mutedCol}" font-size="11.5" font-weight="700">Barvy jako v Anki: červená → oranžová → zelená → modrá</text>
      </svg>
    `;
  }

  function renderAthleticClimber(x, y, boulderColor, inkColor, rotDeg, scale) {
    const s = scale || 1;
    return `
      <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${s})" style="transition:transform 0.75s cubic-bezier(0.22,1,0.36,1)">
        <!-- Textured boulder with craters and shadow -->
        <g transform="translate(22, -19) rotate(${rotDeg.toFixed(0)})" style="transition:transform 0.75s cubic-bezier(0.22,1,0.36,1)">
          <circle cx="0" cy="0" r="19" fill="${boulderColor}" opacity="0.22"></circle>
          <circle cx="0" cy="0" r="15" fill="${boulderColor}"></circle>
          <path d="M -10 -5 A 13 13 0 0 1 8 -10" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.35"></path>
          <circle cx="-4" cy="-3" r="2.6" fill="#000000" opacity="0.20"></circle>
          <circle cx="5" cy="4" r="3.1" fill="#000000" opacity="0.22"></circle>
          <circle cx="-5" cy="6" r="1.8" fill="#000000" opacity="0.16"></circle>
        </g>
        <!-- Athletic leaning climber silhouette -->
        <circle cx="-3" cy="-29" r="5.2" fill="${inkColor}"></circle>
        <path d="M -5 -23 L -13 -8 L -7 -7 L 1 -19 Z" fill="${inkColor}"></path>
        <path d="M -3 -20 L 8 -20" stroke="${inkColor}" stroke-width="3.6" stroke-linecap="round"></path>
        <path d="M -5 -16 L 7 -14" stroke="${inkColor}" stroke-width="3.2" stroke-linecap="round"></path>
        <path d="M -11 -9 L -20 2 L -14 5" fill="none" stroke="${inkColor}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"></path>
        <path d="M -8 -8 L -2 2 L 3 2" fill="none" stroke="${inkColor}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"></path>
      </g>
    `;
  }

  function renderSisyphusHeroSvg(st, area) {
    const isPaper = st.theme === 'paper';
    const pct = data().areaProgress(area);
    const anki = data().ankiColorForPct(pct);
    const t = Math.max(0.08, Math.min(0.92, pct / 100));
    const x = 64 + t * 442;
    const y = 278 - t * 192;
    const sunY = 175 - t * 114;
    const rotDeg = t * 520;
    const skyTop = isPaper ? (pct > 55 ? '#FDECD2' : '#DCE9F6') : (pct > 55 ? '#1B2840' : '#090F1B');
    const skyBot = isPaper ? (pct > 55 ? '#F7D2AD' : '#F4EFE6') : (pct > 55 ? '#3C283B' : '#16212D');
    const ridgeFar = isPaper ? '#DED6C9' : '#131D24';
    const ridgeMid = isPaper ? '#CFC6B7' : '#1C282B';
    const ridgeFront = isPaper ? '#BFB4A3' : '#25332F';
    const ink = isPaper ? '#1C1917' : '#F4F7F5';
    const muted = isPaper ? '#57534E' : '#B2C0B9';

    return `
      <svg class="os-svg-scene" viewBox="0 0 600 320" role="img" aria-label="Sisyfův výstup na horu">
        <defs>
          <linearGradient id="osSiSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyTop}"></stop>
            <stop offset="100%" stop-color="${skyBot}"></stop>
          </linearGradient>
          <linearGradient id="osSiTrail" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stop-color="${anki.color}" stop-opacity="0.2"></stop>
            <stop offset="100%" stop-color="${anki.color}" stop-opacity="1"></stop>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="600" height="320" fill="url(#osSiSky)"></rect>
        ${!isPaper ? `<g class="os-firefly"><circle cx="84" cy="48" r="1.5" fill="#fff"></circle><circle cx="164" cy="34" r="1.3" fill="#fff"></circle><circle cx="255" cy="58" r="1.8" fill="#fff"></circle><circle cx="378" cy="36" r="1.4" fill="#fff"></circle><circle cx="465" cy="46" r="1.6" fill="#fff"></circle></g>` : ''}
        <circle cx="496" cy="${sunY.toFixed(1)}" r="40" fill="#fbbf24" opacity="0.20"></circle>
        <circle cx="496" cy="${sunY.toFixed(1)}" r="19" fill="#fbbf24" opacity="0.92"></circle>
        <polygon points="0,290 150,158 290,290" fill="${ridgeFar}" opacity="0.75"></polygon>
        <polygon points="180,290 385,132 580,290" fill="${ridgeMid}" opacity="0.82"></polygon>
        <polygon points="34,290 536,72 584,290" fill="${ridgeFront}"></polygon>
        <line x1="64" y1="278" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="url(#osSiTrail)" stroke-width="6" stroke-linecap="round"></line>
        <circle cx="536" cy="72" r="12" fill="#fbbf24" opacity="0.25"></circle>
        <circle cx="536" cy="72" r="6" fill="#fbbf24"></circle>
        ${renderAthleticClimber(x, y, anki.color, ink, rotDeg, 1)}
        <text x="16" y="25" fill="${ink}" font-size="13" font-weight="800">${esc(area.label)} · ${pct} % (${esc(anki.label)})</text>
        <text x="16" y="43" fill="${muted}" font-size="11">Další vrchol: ${esc(area.nextGoal)}</text>
      </svg>
    `;
  }

  function renderMiniSisyphusCard(st, area) {
    const isPaper = st.theme === 'paper';
    const pct = data().areaProgress(area);
    const anki = data().ankiColorForPct(pct);
    const t = Math.max(0.1, Math.min(0.9, pct / 100));
    const x = 18 + t * 124;
    const y = 74 - t * 50;
    const ink = isPaper ? '#1C1917' : '#F4F7F5';
    const selected = st.selectedArea === area.id;

    return `
      <div class="os-mini-sisy ${selected ? 'selected' : ''}" data-os-area="${esc(area.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
          <span style="font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(area.label)}</span>
          <span style="font-size:11.5px;font-weight:800;color:${anki.color}">${pct}%</span>
        </div>
        <svg viewBox="0 0 170 86" width="100%" style="display:block;border-radius:10px;background:var(--os-bg-subtle)">
          <polygon points="10,78 154,18 164,78" fill="var(--os-card)" opacity="0.9"></polygon>
          <line x1="18" y1="74" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${anki.color}" stroke-width="3.2" stroke-linecap="round"></line>
          ${renderAthleticClimber(x, y, anki.color, ink, t * 400, 0.52)}
        </svg>
        <div class="os-meta" style="margin-top:4px">${esc(anki.label)} · ${area.skills.length} cílů</div>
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
      ['dark', 'Tmavé studio'],
      ['paper', 'Teplý papír'],
      ['ocean', 'Půlnoční oceán'],
      ['gold', 'Zlatý úsvit'],
    ];
    const layouts = [
      ['classic', 'Klasické'],
      ['compact', 'Kompaktní'],
      ['bento', 'Bento (2 sl.)'],
    ];
    return `
      <div class="os-card" style="border-color:var(--os-accent)">
        <div class="os-card-head">
          <h3 class="os-h2">Editační studio</h3>
          <span class="os-badge">Vše se ukládá automaticky</span>
        </div>
        <div class="os-meta" style="margin-bottom:6px">Barevné téma aplikace (4 témata)</div>
        <div class="os-row" style="margin-bottom:12px">
          ${themes.map(([id, lbl]) => `
            <button type="button" class="os-btn sm ${st.theme === id ? 'primary' : ''}" data-os-set-theme="${id}">${lbl}</button>
          `).join('')}
        </div>
        <div class="os-meta" style="margin-bottom:6px">Rozložení Přehledu</div>
        <div class="os-row" style="margin-bottom:12px">
          ${layouts.map(([id, lbl]) => `
            <button type="button" class="os-btn sm ${st.layout === id ? 'primary' : ''}" data-os-set-layout="${id}">${lbl}</button>
          `).join('')}
        </div>
        ${(st.hiddenBlocks || []).length ? `
          <div class="os-meta" style="margin-bottom:6px">Skryté bloky (klepnutím vrátíte zpět)</div>
          <div class="os-row" style="margin-bottom:12px">
            ${st.hiddenBlocks.map((b) => `<button type="button" class="os-btn sm" data-os-show-block="${esc(b)}">+ Zobrazit ${esc(b)}</button>`).join('')}
          </div>
        ` : ''}
        <div class="os-meta" style="margin-bottom:6px">Přidat novou životní oblast (přidá větev i vlastního Sisyfa)</div>
        <div class="os-row" style="margin-bottom:12px">
          <input class="os-input" id="os-new-area-name" type="text" placeholder="Např. Finance, Hudba, Angličtina..." style="flex:1;min-width:170px" />
          <button type="button" class="os-btn primary sm" data-os-action="add-area">+ Nová oblast</button>
        </div>
        <div class="os-row">
          <button type="button" class="os-btn sm" data-os-action="export-json">Zálohovat JSON</button>
          <button type="button" class="os-btn sm danger" data-os-action="reset-all">Obnovit výchozí</button>
        </div>
      </div>
    `;
  }

  function renderHomeSection(st) {
    const activeArea = st.areas.find((a) => a.id === st.selectedArea) || st.areas[0];
    const umim = activeArea.skills.filter((s) => s.mastery >= 2);
    const neumim = activeArea.skills.filter((s) => s.mastery < 2);
    const kcal = liveKcal();

    // Smart "Co mám teď dělat?" picks top red/orange skills + unfinished habits
    const suggestions = [];
    for (const a of st.areas) {
      for (const sk of a.skills) {
        if (sk.mastery <= 1 && suggestions.length < 2) {
          suggestions.push({ type: 'skill', areaId: a.id, areaLabel: a.label, id: sk.id, text: sk.text, mastery: sk.mastery });
        }
      }
    }
    const nextHabit = st.habits.find((h) => !(st.doneHabits || []).includes(h.id));
    if (nextHabit) {
      suggestions.push({ type: 'habit', id: nextHabit.id, areaLabel: 'Dnešní návyk', text: nextHabit.title, xp: nextHabit.xp });
    }

    const order = (st.blockOrder || ['hero', 'now', 'habits', 'kcal']).filter((b) => !(st.hiddenBlocks || []).includes(b));

    const blocksHtml = order.map((bId, idx) => {
      const ctrl = renderBlockControls(bId, idx, order.length);

      if (bId === 'hero') {
        const heroVisual = st.heroView === 'sisyfos'
          ? renderSisyphusHeroSvg(st, activeArea) +
            `<div class="os-sisy-grid">${st.areas.map((a) => renderMiniSisyphusCard(st, a)).join('')}</div>`
          : renderBotanicalTreeSvg(st);

        return `
          <div class="os-card">
            ${ctrl}
            <div class="os-seg" style="margin-bottom:12px">
              <button type="button" class="os-seg-btn ${st.heroView === 'strom' ? 'active' : ''}" data-os-hero="strom">Růstový strom</button>
              <button type="button" class="os-seg-btn ${st.heroView === 'sisyfos' ? 'active' : ''}" data-os-hero="sisyfos">Sisyfové (${st.areas.length} oblastí)</button>
            </div>
            ${heroVisual}
            <div style="margin-top:13px;padding-top:12px;border-top:1px solid var(--os-border)">
              <div class="os-card-head" style="margin-bottom:6px">
                <h3 class="os-h2">${esc(activeArea.label)}</h3>
                <span class="os-badge">${data().areaProgress(activeArea)} % · Lv.${activeArea.level}</span>
              </div>
              ${ui.editMode ? `
                <div class="os-row" style="margin-bottom:10px">
                  <input class="os-input" id="os-edit-area-name" value="${esc(activeArea.label)}" style="flex:1;min-width:140px" />
                  <button type="button" class="os-btn sm primary" data-os-action="rename-area">Uložit název</button>
                  ${st.areas.length > 1 ? `<button type="button" class="os-btn sm danger" data-os-action="delete-area">Smazat</button>` : ''}
                </div>
              ` : ''}
              <div class="os-meta" style="margin-bottom:8px">Klepnutím na dovednost posunete Anki barvu (červená → oranžová → zelená → modrá):</div>

              <div class="os-meta" style="font-weight:700;margin-bottom:5px;color:var(--anki-green)">Co už umím (${umim.length})</div>
              <div class="os-row" style="margin-bottom:10px">
                ${umim.length ? umim.map((s) => {
                  const lv = data().ANKI_LEVELS[s.mastery] || data().ANKI_LEVELS[2];
                  return `<button type="button" class="os-anki-chip" data-os-cycle-skill="${esc(activeArea.id)}:${esc(s.id)}"><span class="os-anki-dot os-anki-${lv.key}"></span>${esc(s.text)}</button>`;
                }).join('') : '<span class="os-meta">Zatím nic zvládnutého.</span>'}
              </div>

              <div class="os-meta" style="font-weight:700;margin-bottom:5px;color:var(--anki-orange)">Co ještě neumím / na čem pracuji (${neumim.length})</div>
              <div class="os-row" style="margin-bottom:10px">
                ${neumim.length ? neumim.map((s) => {
                  const lv = data().ANKI_LEVELS[s.mastery] || data().ANKI_LEVELS[0];
                  return `<button type="button" class="os-anki-chip" data-os-cycle-skill="${esc(activeArea.id)}:${esc(s.id)}"><span class="os-anki-dot os-anki-${lv.key}"></span>${esc(s.text)}</button>`;
                }).join('') : '<span class="os-meta">Vše v této oblasti je zvládnuto!</span>'}
              </div>

              <div class="os-row">
                <input class="os-input" id="os-new-skill-txt" type="text" placeholder="Přidat dovednost nebo cíl do ${esc(activeArea.label)}..." style="flex:1;min-width:170px" />
                <button type="button" class="os-btn sm primary" data-os-action="add-skill">+ Přidat</button>
              </div>
            </div>
          </div>
        `;
      }

      if (bId === 'now') {
        return `
          <div class="os-card">
            ${ctrl}
            <div class="os-card-head">
              <h3 class="os-h2">Co mám teď dělat?</h3>
              <span class="os-badge">Chytrý výběr</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${suggestions.map((sg) => `
                <div class="os-check-row" data-os-now-act="${sg.type}:${esc(sg.areaId || '')}:${esc(sg.id)}">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0">
                    <span class="os-anki-dot ${sg.type === 'habit' ? 'os-anki-green' : sg.mastery === 0 ? 'os-anki-red' : 'os-anki-orange'}"></span>
                    <div>
                      <div style="font-size:13.5px;font-weight:700">${esc(sg.text)}</div>
                      <div class="os-meta">${esc(sg.areaLabel)}</div>
                    </div>
                  </div>
                  <span class="os-badge">Jdu na to</span>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }

      if (bId === 'habits') {
        return `
          <div class="os-card">
            ${ctrl}
            <div class="os-card-head">
              <h3 class="os-h2">Denní návyky</h3>
              <span class="os-meta">${(st.doneHabits || []).length} / ${st.habits.length} hotovo</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px">
              ${st.habits.map((h) => {
                const done = (st.doneHabits || []).includes(h.id);
                return `
                  <div class="os-check-row ${done ? 'done' : ''}" data-os-habit="${esc(h.id)}">
                    <div style="display:flex;align-items:center;gap:10px">
                      <span class="os-circle">${done ? '✓' : ''}</span>
                      <div>
                        <div style="font-size:13.5px;font-weight:700">${esc(h.title)}</div>
                        <div class="os-meta">+${h.xp} XP</div>
                      </div>
                    </div>
                    ${ui.editMode ? `<button type="button" class="os-btn sm danger" data-os-del-habit="${esc(h.id)}">×</button>` : `<span class="os-meta">${done ? 'Hotovo' : 'Splnit'}</span>`}
                  </div>
                `;
              }).join('')}
            </div>
            <div class="os-row">
              <input class="os-input" id="os-new-habit-txt" type="text" placeholder="Přidat vlastní denní návyk..." style="flex:1;min-width:160px" />
              <button type="button" class="os-btn sm" data-os-action="add-habit">+ Přidat</button>
            </div>
          </div>
        `;
      }

      return `
        <div class="os-card" data-os-nav-app="kalorie" style="cursor:pointer">
          ${ctrl}
          <div class="os-card-head" style="margin-bottom:4px">
            <h3 class="os-h2">Kalorie a Fitko (živě)</h3>
            <span class="os-badge">Otevřít deník →</span>
          </div>
          <div style="font-size:21px;font-weight:800;margin-bottom:3px">${kcal.kcal} kcal · ${kcal.protein} g bílkovin</div>
          <div class="os-meta">Klepnutím otevřete kompletní jídelní deník a zásoby kcal-app</div>
        </div>
      `;
    }).join('');

    const containerCls = st.layout === 'bento' ? 'os-blocks-bento' : 'os-stack';
    return `
      ${renderEditStudioPanel(st)}
      <div class="${containerCls} os-view-enter">${blocksHtml}</div>
    `;
  }

  function renderEnergySection(st) {
    const e = st.energy == null ? 65 : st.energy;
    const label = e <= 35 ? 'Režim šetření (Low Power)' : e <= 75 ? 'Běžný den' : 'Deep Focus';
    const fillCol = e <= 35 ? '#a78bfa' : e <= 75 ? '#10b981' : '#38bdf8';

    const today = st.planner.filter((t) => {
      if (t.fixed) return true;
      const ov = st.manualMove && st.manualMove[t.id];
      if (ov === 'today') return true;
      if (ov === 'tomorrow') return false;
      return t.minEnergy <= e;
    });
    const tomorrow = st.planner.filter((t) => !today.some((x) => x.id === t.id));

    return `
      <div class="os-stack os-view-enter">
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
            <div class="os-energy-fill" style="width:${e}%;background:linear-gradient(90deg, ${fillCol}, var(--os-accent))"></div>
            <input class="os-energy-range" id="os-energy-slider" type="range" min="0" max="100" step="5" value="${e}" aria-label="Posuvník energie" />
          </div>
          <div class="os-row" style="justify-content:space-between">
            <span class="os-meta">Přejeďte prstem po kapsli nebo klepněte na předvolbu</span>
            <label class="os-btn sm" style="cursor:pointer">
              Import .ics kalendáře
              <input id="os-ics-input" type="file" accept=".ics,text/calendar" hidden />
            </label>
          </div>
        </div>

        <div class="os-grid-equal">
          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Dnes v plánu (${today.length})</h3>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${today.map((t) => {
                const done = (st.donePlanner || []).includes(t.id);
                return `
                  <div class="os-check-row ${done ? 'done' : ''}">
                    <div style="display:flex;align-items:center;gap:10px;flex:1" data-os-plan-done="${esc(t.id)}">
                      <span class="os-circle">${done ? '✓' : ''}</span>
                      <div>
                        <div style="font-size:13.5px;font-weight:700">${t.time ? esc(t.time) + ' · ' : ''}${esc(t.title)}</div>
                        <div class="os-meta">${t.fixed ? 'Pevný termín' : esc(t.duration || '30 min')}</div>
                      </div>
                    </div>
                    ${!t.fixed ? `<button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:tomorrow" aria-label="Odložit">→</button>` : '<span class="os-badge">Pevné</span>'}
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Odloženo na zítřek (${tomorrow.length})</h3>
            </div>
            ${tomorrow.length === 0
              ? '<p class="os-p">Při aktuální energii stíháte celý plán. Stáhněte kapsli pod 50 % pro úsporný režim.</p>'
              : `<div style="display:flex;flex-direction:column;gap:8px">${tomorrow.map((t) => `
                  <div class="os-check-row" style="opacity:0.84">
                    <div>
                      <div style="font-size:13.5px;font-weight:700">${esc(t.title)}</div>
                      <div class="os-meta">Min. energie ${t.minEnergy} %</div>
                    </div>
                    <button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:today">← Dnes</button>
                  </div>
                `).join('')}</div>`
            }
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
      <div class="os-stack os-view-enter">
        <div class="os-grid-2">
          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Anatomie a zkoušky</h3>
              <span class="os-badge">${cardsDone} / 1 658 karet (${pct} %)</span>
            </div>
            <div class="os-row" style="margin-bottom:12px">
              <button type="button" class="os-btn sm primary" data-os-anat="50">+50 karet Anki</button>
              <button type="button" class="os-btn sm" data-os-anat="100">+100 karet</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${data().EXAM_SCHEDULE.map((ex) => {
                const done = (st.doneExams || []).includes(ex.id);
                return `
                  <div class="os-check-row ${done ? 'done' : ''}" data-os-exam="${esc(ex.id)}">
                    <div style="display:flex;align-items:center;gap:10px">
                      <span class="os-circle">${done ? '✓' : ''}</span>
                      <div>
                        <div style="font-size:13.5px;font-weight:700">${esc(ex.date)} · ${esc(ex.title)}</div>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Testy a kvízy (Pages bez Studovny)</h3>
            </div>
            <div class="os-seg" style="margin-bottom:10px">
              ${['Vše', 'Kvízy', 'Anatomie', 'Plán'].map((c) => `
                <button type="button" class="os-seg-btn ${ui.catalogFilter === c ? 'active' : ''}" data-os-cat="${c}">${c}</button>
              `).join('')}
            </div>
            <div style="display:flex;flex-direction:column;gap:7px">
              ${pages.map((p) => `
                <a class="os-check-row" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit">
                  <span style="font-size:13.5px;font-weight:600">${esc(p.title)}</span>
                  <span class="os-badge">${esc(p.cat)}</span>
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderObsidianSection(st) {
    const md = data().buildTreeObsidianMarkdown();
    return `
      <div class="os-stack os-view-enter">
        <div class="os-grid-2">
          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Export do Obsidianu (Co umím / Co neumím)</h3>
              <div class="os-row">
                <button type="button" class="os-btn sm primary" data-os-action="copy-tree-md">Kopírovat</button>
                <button type="button" class="os-btn sm" data-os-action="dl-tree-md">Stáhnout .md</button>
              </div>
            </div>
            <p class="os-p">Automaticky vygenerovaný Markdown se všemi větvemi vašeho stromu, jejich Anki procenty a seznamy umim / neumim pro vault Prokop na iCloudu.</p>
            <pre class="os-code" id="os-tree-md">${esc(md)}</pre>
          </div>

          <div class="os-card">
            <div class="os-card-head">
              <h3 class="os-h2">Načíst zpět z Obsidianu do stromu</h3>
            </div>
            <p class="os-p">Vložte upravený Markdown z Obsidianu (řádky - umim: a - neumim:) a strom okamžitě přebarví uzly podle vašeho aktuálního stavu.</p>
            <textarea class="os-textarea" id="os-import-md" rows="6" placeholder="## Anatomie a FBMI
- umim: Klouby HK a DK; Lebka a svaly DK
- neumim: Canalis inguinalis"></textarea>
            <div class="os-row" style="margin-top:10px">
              <button type="button" class="os-btn primary" data-os-action="import-tree-md">Synchronizovat do stromu</button>
            </div>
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
        <button type="button" class="os-drawer-item ${st.section === 'home' ? 'active' : ''}" data-os-sec="home"><span>Hlavní přehled (Strom a Sisyfos)</span></button>
        <button type="button" class="os-drawer-item ${st.section === 'dnes' ? 'active' : ''}" data-os-sec="dnes"><span>Dnes (Energy Mode + .ics)</span></button>

        <div class="os-drawer-group">Výživa a tělo (kcal-app)</div>
        <button type="button" class="os-drawer-item" data-os-nav-app="kalorie"><span>Kalorie a jídelní deník</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="progres"><span>Progres a váha</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="fitko"><span>Fitko a tréninky</span><span>→</span></button>
        <button type="button" class="os-drawer-item" data-os-nav-app="jidla"><span>Jídla a zásoby</span><span>→</span></button>

        <div class="os-drawer-group">Studium a znalosti</div>
        <button type="button" class="os-drawer-item" data-os-action="toggle-study-menu"><span>Studium</span><span>${ui.openStudyMenu ? '▾' : '▸'}</span></button>
        ${ui.openStudyMenu ? `
          <div class="os-drawer-sub">
            <button type="button" class="os-drawer-item ${st.section === 'studium' ? 'active' : ''}" data-os-sec="studium"><span>Anatomie, Anki a zkoušky</span></button>
            <button type="button" class="os-drawer-item" data-os-sec="studium"><span>Testy a kvízy (14 Pages)</span></button>
          </div>
        ` : ''}

        <button type="button" class="os-drawer-item" data-os-action="toggle-obs-menu"><span>Obsidian Bridge</span><span>${ui.openObsMenu ? '▾' : '▸'}</span></button>
        ${ui.openObsMenu ? `
          <div class="os-drawer-sub">
            <button type="button" class="os-drawer-item ${st.section === 'obsidian' ? 'active' : ''}" data-os-sec="obsidian"><span>Sync Co umím / Co neumím</span></button>
          </div>
        ` : ''}

        <div class="os-drawer-group">Vzhled a úpravy</div>
        <button type="button" class="os-drawer-item" data-os-action="toggle-edit-from-drawer"><span>${ui.editMode ? 'Ukončit editační mód' : 'Otevřít editační mód'}</span></button>
      </aside>
    `;
  }

  function render() {
    const el = document.getElementById('screen-os2027');
    if (!el) return;
    const scroller = document.getElementById('screens');
    const prevScroll = scroller ? scroller.scrollTop : 0;

    const st = data().state;
    const pct = dailyPct();

    el.classList.remove('os-theme-paper', 'os-theme-ocean', 'os-theme-gold', 'os-layout-compact');
    if (st.theme === 'paper') el.classList.add('os-theme-paper');
    else if (st.theme === 'ocean') el.classList.add('os-theme-ocean');
    else if (st.theme === 'gold') el.classList.add('os-theme-gold');
    if (st.layout === 'compact') el.classList.add('os-layout-compact');

    const titles = {
      home: 'Přehled 2027',
      dnes: 'Dnes · Energie',
      studium: 'Studium a testy',
      obsidian: 'Obsidian Sync',
    };

    let content = '';
    if (st.section === 'dnes') content = renderEnergySection(st);
    else if (st.section === 'studium') content = renderStudySection(st);
    else if (st.section === 'obsidian') content = renderObsidianSection(st);
    else content = renderHomeSection(st);

    el.innerHTML = `
      ${renderDrawer(st)}
      <div class="os-wrap">
        <header class="os-topbar">
          <button type="button" class="os-icon-btn" data-os-action="open-drawer" aria-label="Otevřít menu">☰ Menu</button>
          <div class="os-top-center">
            ${renderRingMini(pct)}
            <div>
              <div class="os-top-title">${titles[st.section] || 'Přehled 2027'}</div>
              <div class="os-top-sub">${st.xp || 0} XP dnes</div>
            </div>
          </div>
          <button type="button" class="os-icon-btn ${ui.editMode ? 'active' : ''}" data-os-action="toggle-edit">${ui.editMode ? 'Hotovo' : 'Upravit'}</button>
        </header>
        ${content}
      </div>
    `;

    bindEvents(el);
    if (scroller) scroller.scrollTop = prevScroll;
  }

  function bindEvents(el) {
    const st = data().state;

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
        if (!area) return;
        const sk = area.skills.find((s) => s.id === sId);
        if (!sk) return;
        sk.mastery = ((Number(sk.mastery) || 0) + 1) % 4;
        const lv = data().ANKI_LEVELS[sk.mastery];
        award(10, sk.text + ': ' + lv.label, ev);
        render();
      });
    });

    el.querySelectorAll('[data-os-now-act]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        const [type, aId, id] = n.dataset.osNowAct.split(':');
        if (type === 'skill') {
          const area = st.areas.find((a) => a.id === aId);
          const sk = area && area.skills.find((s) => s.id === id);
          if (sk) {
            sk.mastery = Math.min(3, (Number(sk.mastery) || 0) + 1);
            award(15, 'Posunuto: ' + sk.text, ev);
          }
        } else if (type === 'habit') {
          st.doneHabits = st.doneHabits || [];
          if (!st.doneHabits.includes(id)) {
            st.doneHabits.push(id);
            award(20, 'Návyk splněn', ev);
          }
        }
        render();
      });
    });

    el.querySelectorAll('[data-os-habit]').forEach((n) => {
      n.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('[data-os-del-habit]')) return;
        const id = n.dataset.osHabit;
        const h = st.habits.find((x) => x.id === id);
        if (!h) return;
        st.doneHabits = st.doneHabits || [];
        if (st.doneHabits.includes(id)) {
          st.doneHabits = st.doneHabits.filter((x) => x !== id);
          st.xp = Math.max(0, (st.xp || 0) - h.xp);
          data().save();
        } else {
          st.doneHabits.push(id);
          award(h.xp, 'Splněno: ' + h.title, ev);
        }
        render();
      });
    });

    el.querySelectorAll('[data-os-del-habit]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        st.habits = st.habits.filter((h) => h.id !== b.dataset.osDelHabit);
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-set-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        st.theme = b.dataset.osSetTheme;
        data().save();
        showIsland('Téma změněno');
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
        const arr = (st.blockOrder || ['hero', 'now', 'habits', 'kcal']).slice();
        const i = arr.indexOf(id);
        const j = dir === 'up' ? i - 1 : i + 1;
        if (i >= 0 && j >= 0 && j < arr.length) {
          const tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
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
      b.addEventListener('click', () => {
        st.energy = Number(b.dataset.osEnergy);
        data().save();
        render();
      });
    });

    const slider = el.querySelector('#os-energy-slider');
    if (slider) {
      slider.addEventListener('input', (e) => {
        st.energy = Number(e.target.value);
        data().save();
        render();
      });
    }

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
        if (st.donePlanner.includes(id)) {
          st.donePlanner = st.donePlanner.filter((x) => x !== id);
          data().save();
        } else {
          st.donePlanner.push(id);
          award(15, 'Úkol splněn', ev);
        }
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
        else { st.doneExams.push(id); award(15, 'Zkouškový blok odškrtnut', ev); }
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.catalogFilter = b.dataset.osCat;
        render();
      });
    });

    el.querySelectorAll('[data-os-action]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        const act = b.dataset.osAction;
        if (act === 'open-drawer') { ui.drawerOpen = true; render(); }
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
        } else if (act === 'add-habit') {
          const inp = el.querySelector('#os-new-habit-txt');
          const txt = (inp && inp.value || '').trim();
          if (!txt) return;
          st.habits.push({ id: 'hb-' + Date.now(), title: txt, areaId: st.selectedArea, xp: 15 });
          data().save();
          showIsland('Návyk přidán');
          render();
        } else if (act === 'add-area') {
          const inp = el.querySelector('#os-new-area-name');
          const txt = (inp && inp.value || '').trim();
          if (!txt) return;
          const id = 'area-' + Date.now();
          st.areas.push({ id, label: txt, level: 1, nextGoal: 'První milník', skills: [{ id: 's-' + Date.now(), text: 'První krok v ' + txt, mastery: 0 }] });
          st.selectedArea = id;
          data().save();
          showIsland('Nová oblast ' + txt + ' přidána');
          render();
        } else if (act === 'rename-area') {
          const inp = el.querySelector('#os-edit-area-name');
          const txt = (inp && inp.value || '').trim();
          const area = st.areas.find((a) => a.id === st.selectedArea);
          if (txt && area) { area.label = txt; data().save(); showIsland('Oblast přejmenována'); render(); }
        } else if (act === 'delete-area') {
          if (st.areas.length <= 1) return;
          st.areas = st.areas.filter((a) => a.id !== st.selectedArea);
          st.selectedArea = st.areas[0].id;
          data().save();
          showIsland('Oblast smazána');
          render();
        } else if (act === 'copy-tree-md') {
          const pre = el.querySelector('#os-tree-md');
          if (pre && navigator.clipboard) { void navigator.clipboard.writeText(pre.textContent || ''); showIsland('Markdown zkopírován'); }
        } else if (act === 'dl-tree-md') {
          const pre = el.querySelector('#os-tree-md');
          if (!pre) return;
          const blob = new Blob([pre.textContent || ''], { type: 'text/markdown;charset=utf-8' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u;
          a.download = 'rustovy-strom-2027.md';
          a.click();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
          showIsland('Soubor .md stažen');
        } else if (act === 'import-tree-md') {
          const ta = el.querySelector('#os-import-md');
          const cnt = data().importTreeMarkdown(ta ? ta.value : '');
          showIsland(cnt > 0 ? 'Synchronizováno ' + cnt + ' položek do stromu' : 'Nebyl nalezen žádný řádek - umim: / - neumim:');
          render();
        } else if (act === 'export-json') {
          const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u;
          a.download = 'prokop-os2027-zaloha.json';
          a.click();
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
    if (sub && ['home', 'dnes', 'studium', 'obsidian'].includes(sub)) {
      st.section = sub;
    }
    render();
    void data().loadCloud().then((changed) => { if (changed) render(); });
  }

  document.addEventListener('kcal-data', () => {
    const scr = document.getElementById('screen-os2027');
    if (scr && scr.classList.contains('active')) render();
  });

  root.OS2027 = { open, render };
  const initScr = document.getElementById('screen-os2027');
  if (initScr && initScr.classList.contains('active')) {
    open(decodeURIComponent((location.hash || '').replace(/^#/, '')));
  }
})(window);
