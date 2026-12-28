/* Osobní aplikace 2027 : hlavní interaktivní modul sjednocený s kcal-app */
(function (root) {
  const data = () => root.OS2027Data;
  const ics = () => root.OS2027Ics;

  const ui = {
    captureOpen: false,
    videoOpen: false,
    videoPlatformsOpen: false,
    feedFilter: 'vse',
    catalogFilter: 'Vše',
    activeMdId: null,
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    if (root.KcalApp && typeof root.KcalApp.toast === 'function') {
      root.KcalApp.toast(msg);
    }
  }

  function award(branchId, amount, msg) {
    const st = data().state;
    st.xp = Math.max(0, (st.xp || 0) + amount);
    if (branchId) {
      st.branchBoost = st.branchBoost || {};
      st.branchBoost[branchId] = (st.branchBoost[branchId] || 0) + 1;
    }
    data().save();
    if (msg) toast(msg + ' (+' + amount + ' XP)');
  }

  function progressPct() {
    const st = data().state;
    return Math.min(100, Math.round(((st.xp || 0) / 140) * 100));
  }

  function liveNutritionSummary() {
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

  function renderTreeSvg(st, pct) {
    const isPaper = st.theme === 'paper';
    const skyTop = isPaper ? '#E7F2EC' : '#0D1715';
    const skyBot = isPaper ? '#FAF6EE' : '#131D1A';
    const trunk = isPaper ? '#6D4F35' : '#7D5F44';
    const accent = isPaper ? '#0E8A62' : '#34D399';
    const sky = isPaper ? '#0277B5' : '#38BDF8';
    const amber = isPaper ? '#C97A10' : '#FBBF24';
    const violet = isPaper ? '#6D4AFF' : '#A78BFA';
    const textCol = isPaper ? '#1C1917' : '#F3F6F4';
    const mutedCol = isPaper ? '#57534E' : '#B1BEB7';
    const cardCol = isPaper ? '#FFFDF9' : '#141A18';

    const colMap = { accent, sky, amber, violet };
    const coords = {
      anatomie: { x: 145, y: 120, cx: 235, cy: 162 },
      medicina: { x: 300, y: 62, cx: 300, cy: 118 },
      fitko: { x: 455, y: 120, cx: 365, cy: 162 },
      vyziva: { x: 138, y: 202, cx: 225, cy: 208 },
      projekty: { x: 462, y: 202, cx: 375, cy: 208 },
    };

    const scale = 0.78 + (pct / 100) * 0.34;
    const branchesHtml = st.branches.map((b) => {
      const c = coords[b.id] || { x: 300, y: 120, cx: 300, cy: 160 };
      const col = colMap[b.color] || accent;
      const boost = (st.branchBoost && st.branchBoost[b.id]) || 0;
      const active = st.selectedBranch === b.id;
      const r = Math.min(34, 20 + boost * 4 + (active ? 3 : 0));
      const lv = b.level + Math.floor(boost / 2);
      const fill = boost > 0 ? col : cardCol;
      const lvInk = boost > 0 ? '#07130E' : textCol;
      return `
        <g data-os-branch="${esc(b.id)}" style="cursor:pointer">
          <path d="M 300 185 Q ${c.cx} ${c.cy} ${c.x} ${c.y}" fill="none" stroke="${active ? col : trunk}" stroke-width="${active ? 5.5 : 3.8}" stroke-linecap="round"></path>
          <circle cx="${c.x}" cy="${c.y}" r="${r + 8}" fill="${col}" opacity="${active ? 0.24 : boost > 0 ? 0.14 : 0.05}"></circle>
          <circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${fill}" stroke="${col}" stroke-width="${active ? 3 : 2}"></circle>
          <circle cx="${c.x - 16}" cy="${c.y - 14}" r="${boost > 0 ? 8.5 : 4.5}" fill="${col}" opacity="${boost > 0 ? 0.85 : 0.25}"></circle>
          <circle cx="${c.x + 16}" cy="${c.y - 12}" r="${boost > 0 ? 7.5 : 4}" fill="${col}" opacity="${boost > 0 ? 0.78 : 0.22}"></circle>
          ${boost >= 2 ? `<circle cx="${c.x}" cy="${c.y - r - 6}" r="5.5" fill="${amber}"></circle>` : ''}
          <text x="${c.x}" y="${c.y + 4}" text-anchor="middle" fill="${lvInk}" font-size="11" font-weight="700">Lv.${lv}</text>
          <text x="${c.x}" y="${c.y + r + 16}" text-anchor="middle" fill="${textCol}" font-size="12" font-weight="${active ? 700 : 500}">${esc(b.label)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="os-svg-frame" viewBox="0 0 600 315" role="img" aria-label="Růstový strom dovedností">
        <defs>
          <linearGradient id="osTreeSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyTop}"></stop>
            <stop offset="100%" stop-color="${skyBot}"></stop>
          </linearGradient>
          <radialGradient id="osTreeGlow" cx="50%" cy="45%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.25"></stop>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"></stop>
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="600" height="315" fill="url(#osTreeSky)"></rect>
        <circle cx="300" cy="145" r="${Math.round(135 * scale)}" fill="url(#osTreeGlow)"></circle>
        <ellipse cx="300" cy="288" rx="220" ry="18" fill="${accent}" opacity="0.14"></ellipse>
        <path d="M 276 288 Q 292 268 293 218 Q 295 168 296 134 L 304 134 Q 305 168 307 218 Q 308 268 324 288 Z" fill="${trunk}"></path>
        ${branchesHtml}
        <text x="18" y="26" fill="${mutedCol}" font-size="12" font-weight="700">Růstový strom dovedností · dnešní růst ${pct} %</text>
        <text x="18" y="43" fill="${mutedCol}" font-size="11" opacity="0.8">Klepněte na větev pro rozkliknutí splněných milníků</text>
      </svg>
    `;
  }

  function renderSisyphusSvg(st, pct) {
    const isPaper = st.theme === 'paper';
    const accent = isPaper ? '#0E8A62' : '#34D399';
    const amber = isPaper ? '#C97A10' : '#FBBF24';
    const textCol = isPaper ? '#1C1917' : '#F3F6F4';
    const mutedCol = isPaper ? '#57534E' : '#B1BEB7';
    const t = Math.max(0.06, Math.min(0.94, pct / 100));
    const x = 68 + t * 442;
    const y = 274 - t * 190;
    const sunY = 175 - t * 112;
    const skyTop = isPaper ? (pct > 65 ? '#FCEBD2' : '#DCE9F5') : (pct > 65 ? '#1B263B' : '#0B101B');
    const skyBot = isPaper ? (pct > 65 ? '#F8D4B0' : '#F4EFE6') : (pct > 65 ? '#3A2838' : '#16202A');
    const mTop = isPaper ? '#D6CEC0' : '#26322E';
    const mBot = isPaper ? '#B8AEA0' : '#121816';
    const stars = !isPaper
      ? `<g opacity="${Math.max(0.15, 0.9 - t * 0.7).toFixed(2)}"><circle cx="95" cy="54" r="1.5" fill="#fff"></circle><circle cx="170" cy="36" r="1.2" fill="#fff"></circle><circle cx="245" cy="64" r="1.8" fill="#fff"></circle><circle cx="385" cy="40" r="1.4" fill="#fff"></circle><circle cx="470" cy="52" r="1.6" fill="#fff"></circle></g>`
      : '';

    return `
      <svg class="os-svg-frame" viewBox="0 0 600 315" role="img" aria-label="Sisyfův výstup na horu">
        <defs>
          <linearGradient id="osSisySky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${skyTop}"></stop>
            <stop offset="100%" stop-color="${skyBot}"></stop>
          </linearGradient>
          <linearGradient id="osMtn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${mTop}"></stop>
            <stop offset="100%" stop-color="${mBot}"></stop>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="600" height="315" fill="url(#osSisySky)"></rect>
        ${stars}
        <circle cx="490" cy="${sunY.toFixed(1)}" r="34" fill="${amber}" opacity="0.24"></circle>
        <circle cx="490" cy="${sunY.toFixed(1)}" r="18" fill="${amber}" opacity="0.92"></circle>
        <polygon points="0,285 180,175 340,285" fill="${mBot}" opacity="0.6"></polygon>
        <polygon points="36,285 535,70 578,285" fill="url(#osMtn)"></polygon>
        <line x1="68" y1="274" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${accent}" stroke-width="5" stroke-linecap="round"></line>
        <circle cx="535" cy="70" r="7" fill="${amber}"></circle>
        <text x="530" y="54" text-anchor="end" fill="${textCol}" font-size="11" font-weight="700">Vrchol dne (100 %)</text>
        <circle cx="${(x + 20).toFixed(1)}" cy="${(y - 18).toFixed(1)}" r="18" fill="${accent}" opacity="0.22"></circle>
        <circle cx="${(x + 20).toFixed(1)}" cy="${(y - 18).toFixed(1)}" r="14" fill="${accent}"></circle>
        <circle cx="${(x - 5).toFixed(1)}" cy="${(y - 26).toFixed(1)}" r="6" fill="${textCol}"></circle>
        <line x1="${(x - 5).toFixed(1)}" y1="${(y - 20).toFixed(1)}" x2="${(x - 11).toFixed(1)}" y2="${(y - 6).toFixed(1)}" stroke="${textCol}" stroke-width="2.8" stroke-linecap="round"></line>
        <line x1="${(x - 6).toFixed(1)}" y1="${(y - 16).toFixed(1)}" x2="${(x + 6).toFixed(1)}" y2="${(y - 18).toFixed(1)}" stroke="${textCol}" stroke-width="2.8" stroke-linecap="round"></line>
        <line x1="${(x - 11).toFixed(1)}" y1="${(y - 6).toFixed(1)}" x2="${(x - 18).toFixed(1)}" y2="${(y + 4).toFixed(1)}" stroke="${textCol}" stroke-width="2.8" stroke-linecap="round"></line>
        <line x1="${(x - 11).toFixed(1)}" y1="${(y - 6).toFixed(1)}" x2="${(x - 2).toFixed(1)}" y2="${(y + 2).toFixed(1)}" stroke="${textCol}" stroke-width="2.8" stroke-linecap="round"></line>
        <text x="18" y="26" fill="${textCol}" font-size="12" font-weight="700">Sisyfův výstup · ${pct} % svahu · ${st.xp || 0} XP</text>
        <text x="18" y="43" fill="${mutedCol}" font-size="11">Každý splněný návyk a úkol posouvá balvan výš a rozjasňuje oblohu</text>
      </svg>
    `;
  }

  function renderFeedTab(st) {
    const live = liveNutritionSummary();
    const items = (st.feedItems || []).filter((it) => {
      if (ui.feedFilter === 'vse') return true;
      if (ui.feedFilter === 'video') return it.kind === 'video';
      if (ui.feedFilter === 'poznamka') return it.kind !== 'video';
      if (ui.feedFilter === 'ulozene') return (st.savedIds || []).includes(it.id);
      return true;
    });

    const cardsHtml = items.length === 0
      ? `
        <div class="os-card">
          <div class="os-badge sky">Čistý osobní feed</div>
          <h3 class="os-h2" style="margin-top:8px">Váš For You Feed je připravený</h3>
          <p class="os-p">Feed je záměrně bez vygenerovaných otázek. Vložte si odkaz na krátké video z TikToku, YouTube Shorts nebo Instagram Reels, případně napište rychlou poznámku.</p>
          <div class="os-row">
            <button type="button" class="os-btn primary" data-os-action="toggle-video">+ Přidat krátké video</button>
            <button type="button" class="os-btn" data-os-action="toggle-capture">+ Rychlý zápis</button>
          </div>
        </div>
      `
      : items.map((it) => {
          const isSaved = (st.savedIds || []).includes(it.id);
          const videoBlock = it.embedUrl
            ? `
              <div style="position:relative;width:100%;max-width:340px;margin:0 auto 12px;aspect-ratio:9/16;border-radius:16px;overflow:hidden;background:#000;border:1px solid var(--os-border)">
                <iframe src="${esc(it.embedUrl)}" title="${esc(it.title)}" style="width:100%;height:100%;border:0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
              </div>
            `
            : '';
          return `
            <div class="os-card ${isSaved ? 'saved' : ''}">
              <div class="os-card-head">
                <span class="os-badge ${it.kind === 'video' ? 'amber' : 'sky'}">${esc(it.platformLabel || 'Vlastní karta')}</span>
                <span class="os-meta">${esc(it.createdAt || '')}</span>
              </div>
              <h3 class="os-h2">${esc(it.title)}</h3>
              ${it.body ? `<p class="os-p">${esc(it.body)}</p>` : ''}
              ${videoBlock}
              <div class="os-row">
                <button type="button" class="os-btn sm ${isSaved ? 'primary' : ''}" data-os-save="${esc(it.id)}">${isSaved ? 'Uloženo v Obsidianu' : 'Uložit do Obsidianu'}</button>
                ${it.videoUrl ? `<a class="os-btn sm" href="${esc(it.videoUrl)}" target="_blank" rel="noopener noreferrer">Otevřít originál</a>` : ''}
                <button type="button" class="os-btn sm danger" data-os-del-feed="${esc(it.id)}">Smazat</button>
              </div>
            </div>
          `;
        }).join('');

    return `
      <div class="os-grid-cards">
        <div class="os-card">
          <div class="os-meta">Živá data z kcal-app (dnes)</div>
          <div style="font-size:20px;font-weight:800;margin-top:4px">${live.kcal} kcal · ${live.protein} g B</div>
          <div class="os-meta" style="margin-top:4px">Propojeno s jídelním deníkem</div>
        </div>
        <div class="os-card">
          <div class="os-meta">Nejbližší klíčový termín</div>
          <div style="font-size:20px;font-weight:800;margin-top:4px">Po 4. 1. · Biochemie</div>
          <div class="os-meta" style="margin-top:4px">Zkouška z anatomie: So 9. 1. 2027</div>
        </div>
      </div>

      <div class="os-row">
        <button type="button" class="os-btn primary" data-os-action="toggle-video">${ui.videoOpen ? 'Zavřít video' : '+ Přidat krátké video'}</button>
        <button type="button" class="os-btn" data-os-action="toggle-capture">${ui.captureOpen ? 'Zavřít zápis' : '+ Rychlý zápis'}</button>
        <button type="button" class="os-btn" data-os-action="toggle-platforms">Připojení TikTok / YouTube</button>
      </div>

      ${ui.videoOpen ? `
        <div class="os-card saved">
          <h3 class="os-h2">Přidat krátké video (TikTok, YouTube Shorts, Instagram Reels)</h3>
          <p class="os-p">Vložte odkaz na video. Přehraje se přímo zde ve vertikálním 9:16 přehrávači.</p>
          <div style="display:flex;flex-direction:column;gap:8px">
            <input class="os-input" id="os-video-url" type="url" placeholder="https://www.tiktok.com/@.../video/... nebo youtube.com/shorts/..." />
            <input class="os-input" id="os-video-title" type="text" placeholder="Volitelný popisek nebo štítek (např. Anatomie ramene)" />
            <div class="os-row">
              <button type="button" class="os-btn primary" data-os-action="save-video">Přidat do Feedu</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${ui.captureOpen ? `
        <div class="os-card saved">
          <h3 class="os-h2">Rychlý zápis (Feed + Obsidian 00 Inbox)</h3>
          <div style="display:flex;flex-direction:column;gap:8px">
            <textarea class="os-textarea" id="os-capture-text" rows="3" placeholder="Napište nápad, poznámku z přednášky nebo myšlenku..."></textarea>
            <div class="os-row">
              <select class="os-select" id="os-capture-branch" style="max-width:220px">
                <option value="projekty">Štítek: Kód a systémy</option>
                <option value="anatomie">Štítek: Anatomie</option>
                <option value="medicina">Štítek: Medicína 2027</option>
                <option value="fitko">Štítek: Fitko</option>
                <option value="vyziva">Štítek: Výživa</option>
              </select>
              <button type="button" class="os-btn primary" data-os-action="save-capture">Uložit do Feedu</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${ui.videoPlatformsOpen ? `
        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Připojení video platforem (TikTok a YouTube)</h3>
            <span class="os-badge violet">OAuth připraveno</span>
          </div>
          <p class="os-p">Oficiální TikTok Display API umožňuje po přihlášení načítat jen vaše vlastní nahraná videa, nikoli cizí algoritmický For You feed. YouTube Data API dovoluje načítat vaše vlastní playlisty a lajknutá Shorts. Pro okamžité sledování libovolných videí stačí vložit URL tlačítkem Přidat krátké video.</p>
          <div class="os-grid-2 os-grid-equal">
            <div style="padding:12px;border-radius:14px;background:var(--os-card-alt);border:1px solid var(--os-border)">
              <div style="font-weight:700;margin-bottom:6px">TikTok účet (Display API slot)</div>
              <input class="os-input" id="os-tt-handle" type="text" value="${esc((st.videoAccounts && st.videoAccounts.tiktokHandle) || '')}" placeholder="@vas_ucet" style="margin-bottom:8px" />
              <button type="button" class="os-btn sm" data-os-action="save-video-accounts">Uložit účet</button>
            </div>
            <div style="padding:12px;border-radius:14px;background:var(--os-card-alt);border:1px solid var(--os-border)">
              <div style="font-weight:700;margin-bottom:6px">YouTube Shorts playlist</div>
              <input class="os-input" id="os-yt-playlist" type="text" value="${esc((st.videoAccounts && st.videoAccounts.youtubePlaylist) || '')}" placeholder="URL nebo ID playlistu" style="margin-bottom:8px" />
              <button type="button" class="os-btn sm" data-os-action="save-video-accounts">Uložit playlist</button>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="os-pills">
        <button type="button" class="os-pill sky ${ui.feedFilter === 'vse' ? 'active' : ''}" data-os-feed-filter="vse">Vše (${(st.feedItems || []).length})</button>
        <button type="button" class="os-pill sky ${ui.feedFilter === 'video' ? 'active' : ''}" data-os-feed-filter="video">Krátká videa</button>
        <button type="button" class="os-pill sky ${ui.feedFilter === 'poznamka' ? 'active' : ''}" data-os-feed-filter="poznamka">Poznámky</button>
        <button type="button" class="os-pill sky ${ui.feedFilter === 'ulozene' ? 'active' : ''}" data-os-feed-filter="ulozene">Uložené (${(st.savedIds || []).length})</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px">${cardsHtml}</div>
    `;
  }

  function renderGoalsTab(st, pct) {
    const activeBranch = st.branches.find((b) => b.id === st.selectedBranch) || st.branches[0];
    const visual = st.goalMode === 'sisyfos' ? renderSisyphusSvg(st, pct) : renderTreeSvg(st, pct);
    const habitsHtml = st.habits.map((h) => {
      const done = (st.doneHabits || []).includes(h.id);
      return `
        <div class="os-check-item ${done ? 'done' : ''}" data-os-habit="${esc(h.id)}">
          <div>
            <div style="font-size:14px;font-weight:600">${done ? '✓ ' : '○ '}${esc(h.title)}</div>
            <div class="os-meta">${esc(h.meta || ('+' + h.xp + ' XP'))}</div>
          </div>
          <span class="os-badge ${done ? '' : 'sky'}">${done ? 'Splněno' : 'Splnit'}</span>
        </div>
      `;
    }).join('');

    const branchCard = st.goalMode === 'strom'
      ? `
        <div class="os-card" style="margin-top:12px">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Větev: ${esc(activeBranch.label)}</h3>
            <span class="os-badge">Úroveň ${activeBranch.level + Math.floor(((st.branchBoost && st.branchBoost[activeBranch.id]) || 0) / 2)}</span>
          </div>
          <p class="os-meta" style="margin:0 0 10px">Další milník: ${esc(activeBranch.nextGoal)}</p>
          <div class="os-chip-list" style="margin-bottom:12px">
            ${activeBranch.skills.map((s) => `<span class="os-chip">${esc(s)}</span>`).join('')}
          </div>
          <div class="os-row">
            <input class="os-input" id="os-new-skill" type="text" placeholder="Přidat splněnou dovednost nebo milník..." style="flex:1;min-width:170px" />
            <button type="button" class="os-btn primary" data-os-action="add-skill">+ Rozrůst</button>
          </div>
        </div>
      `
      : '';

    return `
      <div class="os-row" style="justify-content:space-between">
        <div class="os-pills">
          <button type="button" class="os-pill ${st.goalMode === 'strom' ? 'active' : ''}" data-os-goal-mode="strom">Růstový strom</button>
          <button type="button" class="os-pill amber ${st.goalMode === 'sisyfos' ? 'active' : ''}" data-os-goal-mode="sisyfos">Sisyfův výstup</button>
        </div>
        <span class="os-badge">Dnes ${pct} % (${st.xp || 0} XP)</span>
      </div>

      <div class="os-grid-2">
        <div>
          ${visual}
          ${branchCard}
        </div>
        <div class="os-card">
          <h3 class="os-h2">Dnešní cíle a návyky</h3>
          <p class="os-meta" style="margin:0 0 10px">Zaškrtnutím posouváte Sisyfa výš a rozkvétáte větve stromu.</p>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">${habitsHtml}</div>
          <div class="os-row">
            <input class="os-input" id="os-new-habit" type="text" placeholder="Přidat vlastní denní cíl..." style="flex:1;min-width:160px" />
            <button type="button" class="os-btn" data-os-action="add-habit">+ Přidat</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderPlannerTab(st) {
    const energy = st.energy == null ? 65 : st.energy;
    const modeLabel = energy <= 35 ? 'Režim šetření (Low Power)' : energy <= 75 ? 'Běžný den' : 'Deep Focus';
    const badgeCls = energy <= 35 ? 'violet' : energy <= 75 ? '' : 'sky';

    const todayItems = st.planner.filter((t) => {
      if (t.fixed) return true;
      const ov = st.manualMove && st.manualMove[t.id];
      if (ov === 'today') return true;
      if (ov === 'tomorrow') return false;
      return t.minEnergy <= energy;
    });
    const tomorrowItems = st.planner.filter((t) => !todayItems.some((x) => x.id === t.id));

    return `
      <div class="os-card saved">
        <div class="os-card-head">
          <div>
            <span class="os-badge ${badgeCls}">Energy Mode Planner (styl Ebb)</span>
            <h3 class="os-h2" style="margin-top:6px">${energy} % · ${modeLabel}</h3>
          </div>
          <div class="os-pills">
            <button type="button" class="os-pill violet ${energy === 25 ? 'active' : ''}" data-os-energy="25">25 %</button>
            <button type="button" class="os-pill ${energy === 65 ? 'active' : ''}" data-os-energy="65">65 %</button>
            <button type="button" class="os-pill sky ${energy === 95 ? 'active' : ''}" data-os-energy="95">95 %</button>
          </div>
        </div>
        <input class="os-range" id="os-energy-slider" type="range" min="0" max="100" step="5" value="${energy}" aria-label="Posuvník denní energie" />
      </div>

      <div class="os-card">
        <div class="os-card-head">
          <h3 class="os-h2" style="margin:0">Přidat úkol nebo importovat kalendář (.ics)</h3>
          <label class="os-btn sm" style="cursor:pointer">
            Import .ics (Apple / Google)
            <input id="os-ics-input" type="file" accept=".ics,text/calendar" hidden />
          </label>
        </div>
        <div class="os-row">
          <input class="os-input" id="os-new-task" type="text" placeholder="Nový úkol do plánu..." style="flex:1;min-width:170px" />
          <select class="os-select" id="os-new-task-type" style="max-width:165px">
            <option value="flex">Flexibilní úkol</option>
            <option value="fixed">Pevný termín</option>
          </select>
          <button type="button" class="os-btn primary" data-os-action="add-task">+ Přidat</button>
        </div>
      </div>

      <div class="os-grid-2 os-grid-equal">
        <div class="os-card">
          <h3 class="os-h2">Dnes v plánu (${todayItems.length})</h3>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${todayItems.map((t) => {
              const done = (st.donePlanner || []).includes(t.id);
              return `
                <div class="os-check-item ${done ? 'done' : ''}" style="flex-direction:column;align-items:stretch;gap:6px">
                  <div style="display:flex;justify-content:space-between;gap:8px" data-os-plan-done="${esc(t.id)}">
                    <span style="font-size:14px;font-weight:600">${done ? '✓ ' : '○ '}${t.time ? esc(t.time) + ' · ' : ''}${esc(t.title)}</span>
                    <span class="os-badge ${t.fixed ? 'amber' : ''}">${t.fixed ? 'Pevné' : esc(t.duration || '30 min')}</span>
                  </div>
                  ${!t.fixed ? `<div><button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:tomorrow">Odložit na zítřek →</button></div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="os-card">
          <h3 class="os-h2">Odloženo na zítřek (${tomorrowItems.length})</h3>
          ${tomorrowItems.length === 0
            ? '<p class="os-p">Při aktuální energii zvládnete všechny plánované bloky. Zkuste stáhnout posuvník pod 50 %.</p>'
            : `<div style="display:flex;flex-direction:column;gap:8px">${tomorrowItems.map((t) => `
                <div class="os-check-item" style="flex-direction:column;align-items:stretch;gap:6px;opacity:0.85">
                  <div style="font-size:14px;font-weight:600">${esc(t.title)}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <span class="os-meta">Min. energie ${t.minEnergy} %</span>
                    <button type="button" class="os-btn sm" data-os-move="${esc(t.id)}:today">← Vrátit na dnes</button>
                  </div>
                </div>
              `).join('')}</div>`
          }
        </div>
      </div>
    `;
  }

  function renderStudyTab(st) {
    const cardsDone = st.anatomyCardsDone || 0;
    const cardsPct = Math.min(100, Math.round((cardsDone / 1658) * 100));
    const med = st.medTopics || { biologie: 20, fyzika: 10, chemie: 15 };
    const pages = data().EXISTING_PAGES.filter((p) => ui.catalogFilter === 'Vše' || p.cat === ui.catalogFilter);

    return `
      <div class="os-grid-2">
        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Pokrok z anatomie a plánovač zkoušek</h3>
            <span class="os-badge amber">Zkouška 9. 1. 2027</span>
          </div>
          <p class="os-meta" style="margin:0 0 8px">Plán do 3. 1.: ${cardsDone} / 1 658 nových karet (${cardsPct} %)</p>
          <div class="os-progress-track" style="margin-bottom:10px">
            <div class="os-progress-fill" style="width:${cardsPct}%"></div>
          </div>
          <div class="os-row" style="margin-bottom:14px">
            <button type="button" class="os-btn sm primary" data-os-anat-cards="50">+50 karet</button>
            <button type="button" class="os-btn sm" data-os-anat-cards="100">+100 karet</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${data().EXAM_SCHEDULE.map((ex) => {
              const done = (st.doneExams || []).includes(ex.id);
              return `
                <div class="os-check-item ${done ? 'done' : ''}" data-os-exam="${esc(ex.id)}">
                  <div>
                    <div style="font-size:13.5px;font-weight:600">${done ? '✓ ' : '○ '}${esc(ex.date)} · ${esc(ex.title)}</div>
                  </div>
                  <span class="os-badge ${done ? '' : 'amber'}">${done ? 'Hotovo' : esc(ex.tag)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Medicína 2027</h3>
            <span class="os-badge sky">Přihlášky 28. 2. 2027</span>
          </div>
          <p class="os-p">Sledování probraných okruhů k přijímacím zkouškám (červen 2027).</p>
          ${['biologie', 'fyzika', 'chemie'].map((subj) => {
            const val = med[subj] || 0;
            const label = subj === 'biologie' ? 'Biologie' : subj === 'fyzika' ? 'Fyzika' : 'Chemie';
            return `
              <div style="margin-bottom:12px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
                  <span style="font-size:13.5px;font-weight:600">${label}: ${val} %</span>
                  <button type="button" class="os-btn sm" data-os-med="${subj}">+5 %</button>
                </div>
                <div class="os-progress-track"><div class="os-progress-fill" style="width:${val}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="os-card">
        <div class="os-card-head">
          <h3 class="os-h2" style="margin:0">Vaše studijní Pages (14 modulů bez Studovny)</h3>
          <div class="os-pills">
            ${['Vše', 'Kvízy', 'Anatomie', 'Plán'].map((c) => `
              <button type="button" class="os-pill ${ui.catalogFilter === c ? 'active' : ''}" data-os-cat="${c}">${c}</button>
            `).join('')}
          </div>
        </div>
        <div class="os-grid-cards">
          ${pages.map((p) => `
            <a class="os-card" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit;background:var(--os-card-alt)">
              <span class="os-badge sky" style="margin-bottom:6px">${esc(p.cat)}</span>
              <div style="font-size:13.5px;font-weight:700;line-height:1.35">${esc(p.title)}</div>
            </a>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderObsidianTab(st) {
    const saved = (st.feedItems || []).filter((it) => (st.savedIds || []).includes(it.id));
    const current = saved.find((it) => it.id === ui.activeMdId) || saved[0] || null;
    const md = current
      ? ics().toObsidianMarkdown(current)
      : ['---', 'zdroj: prokop-os-2027', 'stav: inbox', '---', '', '# Zatím žádné uložené karty', '', 'Uložte libovolné video nebo poznámku ve For You Feedu.'].join('\n');

    return `
      <div class="os-grid-2">
        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Fronta pro Obsidian 00 Inbox (${saved.length})</h3>
            <span class="os-badge">Prokop Sync</span>
          </div>
          <p class="os-p">Plugin Prokop Sync ve vašem vaultu na iCloudu umí číst denní spánek (včetně desetinné čárky 9,5) a nově i stahovat uložené položky z této fronty.</p>
          ${saved.length === 0
            ? '<p class="os-meta">Zatím prázdná fronta. Klikněte u libovolné karty ve Feedu na Uložit do Obsidianu.</p>'
            : `<div style="display:flex;flex-direction:column;gap:8px">${saved.map((it) => `
                <div class="os-check-item ${current && current.id === it.id ? 'done' : ''}" data-os-pick-md="${esc(it.id)}">
                  <div>
                    <div style="font-size:13.5px;font-weight:600">${esc(it.title)}</div>
                    <div class="os-meta">00 Inbox/${esc(it.id)}.md</div>
                  </div>
                </div>
              `).join('')}</div>`
          }
        </div>

        <div class="os-card">
          <div class="os-card-head">
            <h3 class="os-h2" style="margin:0">Náhled Markdownu (.md)</h3>
            <div class="os-row">
              <button type="button" class="os-btn sm primary" data-os-action="copy-md">Kopírovat</button>
              <button type="button" class="os-btn sm" data-os-action="download-md">Stáhnout .md</button>
            </div>
          </div>
          <pre class="os-code" id="os-md-preview">${esc(md)}</pre>
        </div>
      </div>
    `;
  }

  function render() {
    const el = document.getElementById('screen-os2027');
    if (!el) return;
    const st = data().state;
    const pct = progressPct();
    el.classList.toggle('os-theme-paper', st.theme === 'paper');

    let body = '';
    if (st.tab === 'feed') body = renderFeedTab(st);
    else if (st.tab === 'cile') body = renderGoalsTab(st, pct);
    else if (st.tab === 'dnes') body = renderPlannerTab(st);
    else if (st.tab === 'studium') body = renderStudyTab(st);
    else body = renderObsidianTab(st);

    el.innerHTML = `
      <div class="os-wrap">
        <div class="os-header">
          <div class="os-brand">
            <div class="os-avatar">P27</div>
            <div>
              <div class="os-title">Osobní aplikace 2027</div>
              <div class="os-sub">Dnešní pokrok ${pct} % · ${st.xp || 0} XP · jednotná PWA s kcal-app</div>
            </div>
          </div>
          <div class="os-row">
            <button type="button" class="os-btn sm" data-os-action="toggle-theme">${st.theme === 'paper' ? 'Tmavé studio' : 'Teplý papír'}</button>
          </div>
        </div>

        <div class="os-progress-track">
          <div class="os-progress-fill" style="width:${pct}%"></div>
        </div>

        <div class="os-pills" role="tablist" aria-label="Moduly 2027">
          <button type="button" class="os-pill ${st.tab === 'feed' ? 'active' : ''}" data-os-tab="feed">For You</button>
          <button type="button" class="os-pill ${st.tab === 'cile' ? 'active' : ''}" data-os-tab="cile">Cíle a Pokrok</button>
          <button type="button" class="os-pill ${st.tab === 'dnes' ? 'active' : ''}" data-os-tab="dnes">Dnes (Energie)</button>
          <button type="button" class="os-pill ${st.tab === 'studium' ? 'active' : ''}" data-os-tab="studium">Anatomie a Testy</button>
          <button type="button" class="os-pill ${st.tab === 'obsidian' ? 'active' : ''}" data-os-tab="obsidian">Obsidian</button>
        </div>

        ${body}
      </div>
    `;

    bindEvents(el);
  }

  function bindEvents(el) {
    const st = data().state;

    el.querySelectorAll('[data-os-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.tab = btn.dataset.osTab;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-goal-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.goalMode = btn.dataset.osGoalMode;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-branch]').forEach((node) => {
      node.addEventListener('click', () => {
        st.selectedBranch = node.dataset.osBranch;
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-habit]').forEach((node) => {
      node.addEventListener('click', () => {
        const id = node.dataset.osHabit;
        const h = st.habits.find((x) => x.id === id);
        if (!h) return;
        st.doneHabits = st.doneHabits || [];
        if (st.doneHabits.includes(id)) {
          st.doneHabits = st.doneHabits.filter((x) => x !== id);
          st.xp = Math.max(0, (st.xp || 0) - h.xp);
          data().save();
        } else {
          st.doneHabits.push(id);
          award(h.branch, h.xp, 'Splněno: ' + h.title);
        }
        render();
      });
    });

    el.querySelectorAll('[data-os-energy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.energy = Number(btn.dataset.osEnergy);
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
        const reader = new FileReader();
        reader.onload = () => {
          const parsed = ics().parseIcs(String(reader.result || ''));
          if (!parsed.length) {
            toast('V souboru .ics nebyly nalezeny žádné události.');
            return;
          }
          parsed.slice(0, 12).forEach((ev) => {
            if (!st.planner.some((p) => p.id === ev.id)) {
              st.planner.unshift({
                id: ev.id,
                title: ev.title + ' (' + ev.date + ')',
                time: ev.time,
                fixed: true,
                minEnergy: 0,
                branch: 'anatomie',
                duration: 'Kalendář',
              });
            }
          });
          data().save();
          toast('Naimportováno ' + Math.min(12, parsed.length) + ' pevných událostí z kalendáře.');
          render();
        };
        reader.readAsText(file);
      });
    }

    el.querySelectorAll('[data-os-plan-done]').forEach((node) => {
      node.addEventListener('click', () => {
        const id = node.dataset.osPlanDone;
        const item = st.planner.find((x) => x.id === id);
        st.donePlanner = st.donePlanner || [];
        if (st.donePlanner.includes(id)) {
          st.donePlanner = st.donePlanner.filter((x) => x !== id);
          data().save();
        } else {
          st.donePlanner.push(id);
          award(item ? item.branch : 'projekty', 15, 'Úkol splněn');
        }
        render();
      });
    });

    el.querySelectorAll('[data-os-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parts = btn.dataset.osMove.split(':');
        st.manualMove = st.manualMove || {};
        st.manualMove[parts[0]] = parts[1];
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-exam]').forEach((node) => {
      node.addEventListener('click', () => {
        const id = node.dataset.osExam;
        st.doneExams = st.doneExams || [];
        if (st.doneExams.includes(id)) {
          st.doneExams = st.doneExams.filter((x) => x !== id);
          data().save();
        } else {
          st.doneExams.push(id);
          award('anatomie', 15, 'Příprava na zkoušku odškrtnuta');
        }
        render();
      });
    });

    el.querySelectorAll('[data-os-anat-cards]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const add = Number(btn.dataset.osAnatCards);
        st.anatomyCardsDone = Math.min(1658, (st.anatomyCardsDone || 0) + add);
        award('anatomie', 15, '+' + add + ' karet anatomie');
        render();
      });
    });

    el.querySelectorAll('[data-os-med]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subj = btn.dataset.osMed;
        st.medTopics = st.medTopics || { biologie: 20, fyzika: 10, chemie: 15 };
        st.medTopics[subj] = Math.min(100, (st.medTopics[subj] || 0) + 5);
        award('medicina', 10, 'Pokrok Medicína 2027 aktualizován');
        render();
      });
    });

    el.querySelectorAll('[data-os-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.catalogFilter = btn.dataset.osCat;
        render();
      });
    });

    el.querySelectorAll('[data-os-feed-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.feedFilter = btn.dataset.osFeedFilter;
        render();
      });
    });

    el.querySelectorAll('[data-os-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.osSave;
        const item = (st.feedItems || []).find((x) => x.id === id);
        st.savedIds = st.savedIds || [];
        if (st.savedIds.includes(id)) {
          st.savedIds = st.savedIds.filter((x) => x !== id);
          toast('Odebráno z Obsidian fronty');
        } else {
          st.savedIds.unshift(id);
          ui.activeMdId = id;
          if (item) void data().enqueueObsidian(item, ics().toObsidianMarkdown(item));
          toast('Uloženo do fronty Obsidian 00 Inbox');
        }
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-del-feed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.osDelFeed;
        st.feedItems = (st.feedItems || []).filter((x) => x.id !== id);
        st.savedIds = (st.savedIds || []).filter((x) => x !== id);
        data().save();
        render();
      });
    });

    el.querySelectorAll('[data-os-pick-md]').forEach((node) => {
      node.addEventListener('click', () => {
        ui.activeMdId = node.dataset.osPickMd;
        render();
      });
    });

    el.querySelectorAll('[data-os-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.osAction;
        if (act === 'toggle-theme') {
          st.theme = st.theme === 'paper' ? 'dark' : 'paper';
          data().save();
          render();
        } else if (act === 'toggle-video') {
          ui.videoOpen = !ui.videoOpen;
          if (ui.videoOpen) ui.captureOpen = false;
          render();
        } else if (act === 'toggle-capture') {
          ui.captureOpen = !ui.captureOpen;
          if (ui.captureOpen) ui.videoOpen = false;
          render();
        } else if (act === 'toggle-platforms') {
          ui.videoPlatformsOpen = !ui.videoPlatformsOpen;
          render();
        } else if (act === 'save-video') {
          const urlVal = (el.querySelector('#os-video-url') || {}).value || '';
          const titleVal = (el.querySelector('#os-video-title') || {}).value || '';
          const parsed = ics().parseVideoUrl(urlVal);
          if (!parsed) {
            toast('Vložte platný odkaz na TikTok, YouTube Shorts nebo Instagram Reel.');
            return;
          }
          const item = {
            id: 'vid-' + Date.now(),
            kind: 'video',
            platformLabel: parsed.platformLabel,
            title: titleVal.trim() || (parsed.platformLabel + ' video'),
            body: '',
            videoUrl: parsed.url,
            embedUrl: parsed.embedUrl,
            tags: ['video', parsed.platform],
            createdAt: new Date().toISOString().slice(0, 10),
            source: parsed.platformLabel,
          };
          st.feedItems = [item].concat(st.feedItems || []);
          ui.videoOpen = false;
          award('projekty', 5, 'Krátké video přidáno do Feedu');
          render();
        } else if (act === 'save-capture') {
          const txt = ((el.querySelector('#os-capture-text') || {}).value || '').trim();
          const br = (el.querySelector('#os-capture-branch') || {}).value || 'projekty';
          if (!txt) return;
          const item = {
            id: 'note-' + Date.now(),
            kind: 'poznamka',
            platformLabel: 'Rychlý zápis',
            title: txt.length > 68 ? txt.slice(0, 68) + '...' : txt,
            body: txt,
            tags: ['inbox', br],
            createdAt: new Date().toISOString().slice(0, 10),
            source: 'Rychlý zápis',
          };
          st.feedItems = [item].concat(st.feedItems || []);
          st.savedIds = [item.id].concat(st.savedIds || []);
          ui.activeMdId = item.id;
          ui.captureOpen = false;
          void data().enqueueObsidian(item, ics().toObsidianMarkdown(item));
          award(br, 10, 'Zápis uložen do Feedu i Obsidian fronty');
          render();
        } else if (act === 'save-video-accounts') {
          st.videoAccounts = {
            tiktokHandle: ((el.querySelector('#os-tt-handle') || {}).value || '').trim(),
            youtubePlaylist: ((el.querySelector('#os-yt-playlist') || {}).value || '').trim(),
          };
          data().save();
          toast('Nastavení video platforem uloženo.');
        } else if (act === 'add-skill') {
          const txt = ((el.querySelector('#os-new-skill') || {}).value || '').trim();
          if (!txt) return;
          const br = st.branches.find((b) => b.id === st.selectedBranch);
          if (br) br.skills.push(txt);
          award(st.selectedBranch, 15, 'Nový milník přidán na větev');
          render();
        } else if (act === 'add-habit') {
          const txt = ((el.querySelector('#os-new-habit') || {}).value || '').trim();
          if (!txt) return;
          st.habits.push({ id: 'hb-' + Date.now(), title: txt, branch: 'projekty', xp: 15, meta: 'Vlastní cíl · +15 XP' });
          data().save();
          toast('Denní cíl přidán');
          render();
        } else if (act === 'add-task') {
          const txt = ((el.querySelector('#os-new-task') || {}).value || '').trim();
          const kind = (el.querySelector('#os-new-task-type') || {}).value || 'flex';
          if (!txt) return;
          st.planner.push({
            id: 'pl-' + Date.now(),
            title: txt,
            fixed: kind === 'fixed',
            minEnergy: kind === 'fixed' ? 0 : 40,
            branch: 'projekty',
            duration: '30 min',
          });
          data().save();
          toast('Úkol přidán do plánovače');
          render();
        } else if (act === 'copy-md') {
          const pre = el.querySelector('#os-md-preview');
          if (pre && navigator.clipboard) {
            void navigator.clipboard.writeText(pre.textContent || '');
            toast('Markdown zkopírován do schránky');
          }
        } else if (act === 'download-md') {
          const pre = el.querySelector('#os-md-preview');
          if (!pre) return;
          const blob = new Blob([pre.textContent || ''], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'os2027-inbox-' + new Date().toISOString().slice(0, 10) + '.md';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          toast('Soubor .md stažen pro 00 Inbox');
        }
      });
    });
  }

  function open(route) {
    const st = data().state;
    const sub = String(route || '').split('/')[1];
    if (sub && ['feed', 'cile', 'dnes', 'studium', 'obsidian'].includes(sub)) {
      st.tab = sub;
    }
    render();
    void data().loadCloud().then((changed) => {
      if (changed) render();
    });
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
