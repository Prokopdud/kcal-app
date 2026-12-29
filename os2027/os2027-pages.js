/* Stranky a databaze (jako Notion) pro Osobni aplikaci 2027: uzivatelske rozhrani.
   Napojuje se na levou nabidku bez zasahu do ostatnich obrazovek. Data jsou jen v zarizeni (IndexedDB). */
(function (root) {
  const C = root.OS2027PagesCore;
  const S = root.OS2027PagesStore;
  if (!C || !S) return;

  const UI_KEY = 'prokop-os2027-stranky-ui';
  const ICONS = ['📄', '📝', '📚', '🎯', '🏃', '🎨', '💡', '🧠', '🍎', '💪', '🌱', '⭐', '🔥', '📌', '🗂️', '📅', '🧪', '🎵', '✈️', '❤️', '🏠', '💼', '🛒', '🎓'];
  const BLOCK_MENU = [
    { type: 'text', label: 'Text', desc: 'Běžný odstavec', icon: 'T', keys: 'text odstavec' },
    { type: 'todo', label: 'Úkol', desc: 'Zaškrtávací políčko', icon: '☑', keys: 'ukol todo zaskrtnout' },
    { type: 'h1', label: 'Nadpis 1', desc: 'Velký nadpis', icon: 'H1', keys: 'nadpis heading' },
    { type: 'h2', label: 'Nadpis 2', desc: 'Střední nadpis', icon: 'H2', keys: 'nadpis heading' },
    { type: 'h3', label: 'Nadpis 3', desc: 'Malý nadpis', icon: 'H3', keys: 'nadpis heading' },
    { type: 'bullet', label: 'Odrážky', desc: 'Seznam s tečkami', icon: '•', keys: 'odrazky seznam' },
    { type: 'numbered', label: 'Číslovaný seznam', desc: 'Seznam s čísly', icon: '1.', keys: 'cisla seznam' },
    { type: 'quote', label: 'Citace', desc: 'Zvýrazněný text', icon: '❝', keys: 'citace' },
    { type: 'image', label: 'Obrázek', desc: 'Fotka z galerie', icon: '🖼', keys: 'obrazek foto' },
    { type: 'table', label: 'Tabulka', desc: 'Jednoduchá tabulka', icon: '▦', keys: 'tabulka' },
    { type: 'chart', label: 'Graf', desc: 'Sloupcový nebo čárový', icon: '📊', keys: 'graf' },
    { type: 'link', label: 'Odkaz', desc: 'Odkaz na web', icon: '🔗', keys: 'odkaz web url' },
    { type: 'pagelink', label: 'Odkaz na stránku', desc: 'Propojení se stránkou', icon: '↪', keys: 'stranka odkaz propojeni' },
    { type: 'live:kcal', label: 'Živě: Kalorie', desc: 'Dnešní kcal a makra', icon: '🍽', keys: 'zive kalorie kcal' },
    { type: 'live:fitko', label: 'Živě: Fitko', desc: 'Tréninky z Fitka', icon: '🏋', keys: 'zive fitko trenink' },
    { type: 'live:review', label: 'Živě: Denní review', desc: 'Spánek, nálada, energie', icon: '🌙', keys: 'zive review spanek' },
    { type: 'divider', label: 'Oddělovač', desc: 'Vodorovná čára', icon: '―', keys: 'oddelovac cara' },
    { type: 'subpage', label: 'Podstránka', desc: 'Nová stránka uvnitř', icon: '📄', keys: 'podstranka stranka' },
    { type: 'subdb', label: 'Databáze', desc: 'Tabulka, nástěnka, kalendář', icon: '🗂️', keys: 'databaze' },
  ];
  const TYPE_LABEL = { text: 'Text', todo: 'Úkol', h1: 'Nadpis 1', h2: 'Nadpis 2', h3: 'Nadpis 3', bullet: 'Odrážky', numbered: 'Číslovaný seznam', quote: 'Citace', divider: 'Oddělovač', image: 'Obrázek', table: 'Tabulka', chart: 'Graf', link: 'Odkaz', pagelink: 'Odkaz na stránku', live: 'Živá data' };
  const PROP_LABEL = { title: 'Název', text: 'Text', number: 'Číslo', select: 'Výběr', multi: 'Více možností', status: 'Stav', date: 'Datum', checkbox: 'Zaškrtávátko', url: 'Odkaz' };
  const VIEW_LABEL = { table: 'Tabulka', board: 'Nástěnka', calendar: 'Kalendář', gallery: 'Galerie' };
  const VIEW_ICON = { table: '▦', board: '▥', calendar: '📅', gallery: '▢' };
  const OP_LABEL = { eq: 'je', neq: 'není', contains: 'obsahuje', empty: 'je prázdné', notempty: 'není prázdné', gt: 'větší než', lt: 'menší než', before: 'před', after: 'po', checked: 'zaškrtnuto', unchecked: 'nezaškrtnuto' };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function reduced() { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? Number(m[3]) + '. ' + Number(m[2]) + '. ' + m[1] : String(iso || '');
  }
  function localIso(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function numFmt(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('cs-CZ'); }

  const doc = () => S.doc;

  /* ---------- Stav obrazovky ---------- */
  const ui = { open: false, stack: [], expanded: {}, calMonth: {}, search: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      ui.open = Boolean(saved.open);
      ui.stack = Array.isArray(saved.stack) ? saved.stack.filter((x) => typeof x === 'string') : [];
      ui.expanded = saved.expanded && typeof saved.expanded === 'object' ? saved.expanded : {};
    }
  } catch (_e) {}
  function saveUi() {
    try { localStorage.setItem(UI_KEY, JSON.stringify({ open: ui.open, stack: ui.stack, expanded: ui.expanded })); } catch (_e) {}
  }
  const currentId = () => (ui.stack.length ? ui.stack[ui.stack.length - 1] : null);

  let rootEl = null;
  let ready = false;
  let focusAfter = null; // { id, caret }

  function rerender() {
    const b = document.querySelector('#screen-os2027 [data-os-action="close-drawer"]');
    if (b && document.querySelector('#screen-os2027 .os-drawer.open')) b.click();
    else if (root.OS2027 && root.OS2027.render) root.OS2027.render();
    schedule();
  }

  function commit() { void S.save(); paint(); }

  /* ---------- Vrstva: toast, bottom sheet ---------- */
  const VARS = ['--os-bg', '--os-card', '--os-card-elev', '--os-glass-blur', '--os-border', '--os-border-strong', '--os-text', '--os-muted', '--os-accent', '--os-accent-2', '--os-accent-soft', '--os-accent-text', '--os-shadow', '--os-radius', '--os-font'];
  function host() {
    let el = document.getElementById('op-host');
    if (!el) { el = document.createElement('div'); el.id = 'op-host'; el.className = 'op-host'; document.body.appendChild(el); }
    const scr = document.getElementById('screen-os2027');
    if (scr) {
      const cs = getComputedStyle(scr);
      VARS.forEach((v) => el.style.setProperty(v, cs.getPropertyValue(v)));
      const theme = Array.from(scr.classList).find((c) => c.startsWith('os-theme-'));
      if (theme) el.dataset.theme = theme.slice(9);
    }
    return el;
  }

  let toastTimer = null;
  function toast(msg, undo) {
    const hs = host();
    const old = hs.querySelector('.op-toast');
    if (old) old.remove();
    clearTimeout(toastTimer);
    const t = h('<div class="op-toast" role="status" aria-live="polite"><span>' + esc(msg) + '</span></div>');
    if (undo) {
      const b = h('<button type="button" class="op-btn op-undo">Vrátit zpět</button>');
      b.addEventListener('click', () => { t.remove(); undo(); });
      t.appendChild(b);
    }
    hs.appendChild(t);
    toastTimer = setTimeout(() => t.remove(), undo ? 6500 : 2600);
  }

  const sheets = [];
  function closeSheet(all) {
    do { 
      const s = sheets.pop();
      if (!s) return;
      document.removeEventListener('keydown', s.key, true);
      s.el.classList.add('closing');
      setTimeout(() => s.el.remove(), reduced() ? 0 : 180);
      if (s.prev && s.prev.isConnected) s.prev.focus({ preventScroll: true });
    } while (all && sheets.length);
  }
  function openSheet(title, body, opts) {
    opts = opts || {};
    if (!opts.stack) closeSheet(true);
    closeSwipe();
    const el = h('<div class="op-sheet-back"><div class="op-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="op-grab" aria-hidden="true"></div><div class="op-sheet-head"><h3>' + esc(title) + '</h3></div></div></div>');
    const panel = el.firstElementChild;
    const x = h('<button type="button" class="op-icon" aria-label="Zavřít">×</button>');
    x.addEventListener('click', () => closeSheet());
    panel.querySelector('.op-sheet-head').appendChild(x);
    panel.appendChild(body);
    el.addEventListener('click', (e) => { if (e.target === el) closeSheet(); });
    // stazeni sheetu dolu za horni cast
    let sy = null;
    const grab = panel.querySelector('.op-grab');
    [grab, panel.querySelector('.op-sheet-head')].forEach((g) => {
      g.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; sy = e.clientY; });
      g.addEventListener('pointermove', (e) => { if (sy != null) { const dy = Math.max(0, e.clientY - sy); panel.style.transform = 'translateY(' + dy + 'px)'; } });
      const up = (e) => { if (sy == null) return; const dy = e.clientY - sy; sy = null; panel.style.transform = ''; if (dy > 80) closeSheet(); };
      g.addEventListener('pointerup', up);
      g.addEventListener('pointercancel', () => { sy = null; panel.style.transform = ''; });
    });
    const key = (e) => {
      if (sheets[sheets.length - 1] && sheets[sheets.length - 1].el !== el) return;
      if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); }
    };
    document.addEventListener('keydown', key, true);
    sheets.push({ el, key, prev: document.activeElement });
    host().appendChild(el);
    const target = (opts.focus && panel.querySelector(opts.focus)) || null;
    if (target) setTimeout(() => target.focus({ preventScroll: true }), 30);
    return panel;
  }

  function menuSheet(title, items) {
    const body = h('<div class="op-menu"></div>');
    items.filter(Boolean).forEach((it) => {
      const b = h('<button type="button" class="op-menu-item' + (it.danger ? ' danger' : '') + '"' + (it.attr || '') + '><span class="op-menu-ico" aria-hidden="true">' + esc(it.icon || '') + '</span><span>' + esc(it.label) + '</span></button>');
      b.addEventListener('click', () => { if (!it.keepOpen) closeSheet(); setTimeout(() => it.fn(), it.keepOpen ? 200 : 0); });
      body.appendChild(b);
    });
    return openSheet(title, body);
  }

  function formSheet(title, fields, values, submitLabel, submit) {
    const form = h('<form class="op-form" novalidate><div class="op-fields"></div><p class="op-error" role="alert" hidden></p><div class="op-form-actions"><button type="submit" class="op-btn primary">' + esc(submitLabel || 'Uložit') + '</button></div></form>');
    const box = form.querySelector('.op-fields');
    fields.forEach((f) => {
      const id = 'op-f-' + f.key;
      const v = values[f.key] == null ? '' : values[f.key];
      let input;
      if (f.type === 'select') input = '<select class="op-input" id="' + id + '" name="' + f.key + '">' + f.options.map((o) => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(v) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') + '</select>';
      else if (f.type === 'textarea') input = '<textarea class="op-input" rows="4" id="' + id + '" name="' + f.key + '">' + esc(v) + '</textarea>';
      else input = '<input class="op-input" type="' + (f.type || 'text') + '"' + (f.type === 'number' ? ' inputmode="decimal"' : '') + (f.type === 'url' ? ' inputmode="url" autocapitalize="off"' : '') + ' id="' + id + '" name="' + f.key + '" value="' + esc(v) + '"' + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + ' autocomplete="off">';
      box.appendChild(h('<div class="op-field"><label for="' + id + '">' + esc(f.label) + '</label>' + input + '</div>'));
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      fields.forEach((f) => { const el = form.elements[f.key]; out[f.key] = el ? el.value : ''; });
      const err = submit(out);
      if (typeof err === 'string') { const p = form.querySelector('.op-error'); p.textContent = err; p.hidden = false; return; }
      closeSheet();
    });
    return openSheet(title, form, { focus: '.op-input', stack: true });
  }

  function confirmSheet(title, text, label, fn) {
    const body = h('<div class="op-confirm"><p>' + esc(text) + '</p><div class="op-form-actions"><button type="button" class="op-btn" data-no>Zrušit</button><button type="button" class="op-btn danger" data-yes>' + esc(label) + '</button></div></div>');
    body.querySelector('[data-no]').addEventListener('click', () => closeSheet());
    body.querySelector('[data-yes]').addEventListener('click', () => { closeSheet(); fn(); });
    openSheet(title, body, { stack: true });
  }

  /* ---------- Navigace ---------- */
  function openHome() {
    ui.open = true; ui.stack = []; saveUi();
    const st = root.OS2027Data && root.OS2027Data.state;
    rerender();
    scrollTop();
  }
  function openPage(id, replace) {
    if (!C.getPage(doc(), id)) return;
    ui.open = true;
    if (replace && ui.stack.length) ui.stack[ui.stack.length - 1] = id;
    else if (currentId() !== id) ui.stack.push(id);
    if (ui.stack.length > 30) ui.stack.shift();
    saveUi();
    rerender();
    scrollTop();
  }
  function goBack() {
    ui.stack.pop();
    saveUi();
    rerender();
    scrollTop();
  }
  function scrollTop() { const sc = document.getElementById('screens'); if (sc) sc.scrollTop = 0; }

  /* ---------- Napojeni na aplikaci ---------- */
  function afterRender() {
    const scr = document.getElementById('screen-os2027');
    if (!scr || !ready) return;
    const drawer = scr.querySelector('.os-drawer');
    if (drawer && !drawer.querySelector('[data-op-open]')) {
      const group = h('<div class="os-drawer-group" data-op-group>Stránky</div>');
      const btn = h('<button type="button" class="os-drawer-item' + (ui.open ? ' active' : '') + '" data-op-open><span>Stránky a databáze</span></button>');
      btn.addEventListener('click', () => { openHome(); });
      const anchor = Array.from(drawer.querySelectorAll('.os-drawer-group')).find((g) => /Studium/.test(g.textContent));
      if (anchor) { drawer.insertBefore(group, anchor); drawer.insertBefore(btn, anchor); }
      else { drawer.appendChild(group); drawer.appendChild(btn); }
    }
    if (!ui.open) { if (rootEl && !rootEl.hidden) rootEl.hidden = true; return; }
    if (drawer) drawer.querySelectorAll('.os-drawer-item.active').forEach((b) => { if (!b.hasAttribute('data-op-open')) b.classList.remove('active'); });
    const wrap = scr.querySelector('.os-wrap');
    if (!wrap) return;
    Array.from(wrap.children).forEach((ch) => { if (ch !== rootEl && !ch.classList.contains('os-topbar') && ch.style.display !== 'none') { ch.style.display = 'none'; ch.dataset.opHidden = '1'; } });
    if (!rootEl) { rootEl = document.createElement('div'); rootEl.className = 'op-root'; }
    if (rootEl.hidden) rootEl.hidden = false;
    if (rootEl.parentNode !== wrap || wrap.lastElementChild !== rootEl) wrap.appendChild(rootEl);
    const title = wrap.querySelector('.os-top-title');
    if (title) title.textContent = 'Stránky';
    if (rootEl.dataset.opPainted !== paintKey()) paint();
  }

  function paintKey() { return ui.stack.join('/') + '|' + (currentId() || 'home'); }

  // Klik na jinou polozku menu nebo spodni listy opusti stranky
  document.addEventListener('click', (e) => {
    if (!ui.open) return;
    const t = e.target;
    if (t.closest && (t.closest('[data-os-sec]') || t.closest('[data-os-action="open-wrapped"]') || t.closest('[data-os-action="toggle-edit-from-drawer"]'))) {
      ui.open = false; saveUi();
    }
  }, true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#bottom-nav .nav-btn');
    if (b && ui.open && b.dataset.nav !== 'prehled') { ui.open = false; saveUi(); }
  }, true);

  // os2027.js vola svuj vnitrni render primo, proto se obsah doplnuje po kazde zmene DOM obrazovky
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    Promise.resolve().then(() => { scheduled = false; try { afterRender(); } catch (e) { console.error(e); } });
  }
  function install() {
    const scr = document.getElementById('screen-os2027');
    if (!scr || scr.__opObserved) return;
    scr.__opObserved = true;
    new MutationObserver(schedule).observe(scr, { childList: true, subtree: true });
  }

  /* ---------- Vykresleni ---------- */
  function paint() {
    if (!rootEl || !doc()) return;
    rootEl.dataset.opPainted = paintKey();
    const active = document.activeElement;
    const keep = active && rootEl.contains(active) && active.dataset && active.dataset.opKey ? { key: active.dataset.opKey, start: active.selectionStart, end: active.selectionEnd } : null;
    const id = currentId();
    const page = id ? C.getPage(doc(), id) : null;
    if (id && (!page || !C.isVisible(doc(), page))) { ui.stack = ui.stack.filter((x) => { const p = C.getPage(doc(), x); return p && C.isVisible(doc(), p); }); saveUi(); return paint(); }
    rootEl.innerHTML = '';
    if (!page) rootEl.appendChild(renderHome());
    else if (page.kind === 'database') rootEl.appendChild(renderDatabase(page));
    else rootEl.appendChild(renderPage(page));
    if (focusAfter) {
      const f = rootEl.querySelector('[data-op-key="' + focusAfter.key + '"]');
      focusAfter = null;
      if (f) { f.focus({ preventScroll: true }); if (f.setSelectionRange && f.value != null) { const n = f.value.length; try { f.setSelectionRange(n, n); } catch (_e) {} } }
    } else if (keep) {
      const f = rootEl.querySelector('[data-op-key="' + keep.key + '"]');
      if (f) { f.focus({ preventScroll: true }); try { if (keep.start != null) f.setSelectionRange(keep.start, keep.end); } catch (_e) {} }
    }
    fillImages();
    fillLive();
  }

  function crumbs(page) {
    const nav = h('<div class="op-crumbs"></div>');
    const back = h('<button type="button" class="op-btn op-back" aria-label="Zpět">‹ ' + (ui.stack.length > 1 ? 'Zpět' : 'Všechny stránky') + '</button>');
    back.addEventListener('click', goBack);
    nav.appendChild(back);
    const path = h('<div class="op-crumb-path"></div>');
    const home = h('<button type="button" class="op-crumb">Stránky</button>');
    home.addEventListener('click', () => { ui.stack = []; saveUi(); rerender(); });
    path.appendChild(home);
    if (page) {
      C.ancestors(doc(), page.id).filter((p) => !p.deletedAt).forEach((p) => {
        path.appendChild(h('<span class="op-crumb-sep">/</span>'));
        const b = h('<button type="button" class="op-crumb">' + esc((p.icon ? p.icon + ' ' : '') + (p.title || 'Bez názvu')) + '</button>');
        b.addEventListener('click', () => { const i = ui.stack.lastIndexOf(p.id); if (i >= 0) ui.stack = ui.stack.slice(0, i + 1); else ui.stack.push(p.id); saveUi(); rerender(); });
        path.appendChild(b);
      });
    }
    nav.appendChild(path);
    return nav;
  }

  /* ---------- Domovska obrazovka ---------- */
  function renderHome() {
    const box = h('<div class="op-home"></div>');
    const head = h('<div class="op-hero"><div><div class="os-micro">MŮJ SYSTÉM</div><h2 class="op-hero-title">Stránky a databáze</h2><p class="op-muted">Vlastní stránky, poznámky a databáze. Uloženo v tomto zařízení.</p></div></div>');
    const more = h('<button type="button" class="op-icon op-more" aria-label="Možnosti stránek" aria-haspopup="dialog">⋯</button>');
    more.addEventListener('click', homeMenu);
    head.appendChild(more);
    box.appendChild(head);

    const actions = h('<div class="op-actions"></div>');
    actions.appendChild(actionBtn('+ Nová stránka', 'primary', () => createPage(null)));
    actions.appendChild(actionBtn('+ Databáze', '', () => createDatabase(null)));
    actions.appendChild(actionBtn('Šablony', '', () => templatesSheet(null)));
    box.appendChild(actions);

    const search = h('<div class="op-search"><input class="op-input" type="search" placeholder="Hledat stránku" aria-label="Hledat stránku" data-op-key="search" value="' + esc(ui.search) + '"></div>');
    search.querySelector('input').addEventListener('input', (e) => {
      ui.search = e.target.value;
      const list = box.querySelector('.op-tree');
      const fresh = renderTree();
      list.replaceWith(fresh);
      bindTree(fresh);
    });
    box.appendChild(search);

    const favs = Object.values(doc().pages).filter((p) => !p.deletedAt && p.favorite && C.isVisible(doc(), p));
    if (favs.length) {
      const f = h('<div class="op-section"><div class="os-micro">OBLÍBENÉ</div><div class="op-favs"></div></div>');
      favs.forEach((p) => {
        const b = h('<button type="button" class="op-chip">' + esc((p.icon || iconFor(p)) + ' ' + (p.title || 'Bez názvu')) + '</button>');
        b.addEventListener('click', () => openPage(p.id));
        f.lastElementChild.appendChild(b);
      });
      box.appendChild(f);
    }

    const tree = renderTree();
    box.appendChild(tree);
    bindTree(tree);

    const st = S.status;
    box.appendChild(h('<p class="op-foot op-muted">' + (st === 'fallback' ? 'Úložiště IndexedDB není dostupné, stránky se ukládají omezeně. Obrázky se neuloží.' : 'Stránky se ukládají jen v tomto zařízení. Pro přenos použijte zálohu v nabídce ⋯.') + '</p>'));
    return box;
  }

  function actionBtn(label, cls, fn) {
    const b = h('<button type="button" class="op-btn ' + (cls || '') + '">' + esc(label) + '</button>');
    b.addEventListener('click', fn);
    return b;
  }

  function iconFor(p) { return p.kind === 'database' ? '🗂️' : p.kind === 'row' ? '▪' : '📄'; }

  function renderTree() {
    const wrap = h('<div class="op-tree op-section"></div>');
    const q = fold(ui.search.trim());
    if (q) {
      const hits = C.searchPages(doc(), '').filter((p) => fold(p.title).includes(q));
      wrap.appendChild(h('<div class="os-micro">VÝSLEDKY (' + hits.length + ')</div>'));
      const list = h('<div class="op-list"></div>');
      hits.forEach((p) => list.appendChild(pageRow(p, 0, false)));
      if (!hits.length) list.appendChild(h('<p class="op-muted op-empty">Nic nenalezeno.</p>'));
      wrap.appendChild(list);
      return wrap;
    }
    wrap.appendChild(h('<div class="os-micro">STRÁNKY</div>'));
    const list = h('<div class="op-list"></div>');
    const roots = C.children(doc(), null);
    const add = (p, depth) => {
      list.appendChild(pageRow(p, depth, true));
      if (ui.expanded[p.id]) C.children(doc(), p.id).forEach((c) => add(c, depth + 1));
    };
    roots.forEach((p) => add(p, 0));
    if (!roots.length) list.appendChild(h('<div class="op-empty"><p class="op-muted">Zatím tu nic není. Založte si první stránku tlačítkem + Nová stránka.</p></div>'));
    wrap.appendChild(list);
    return wrap;
  }

  function pageRow(p, depth, expandable) {
    const kids = expandable ? C.children(doc(), p.id) : [];
    const row = h('<div class="op-swipe" data-op-page="' + esc(p.id) + '"><div class="op-actions-layer"><button type="button" class="op-act del">Smazat</button></div>' +
      '<div class="op-front op-page-row" style="--depth:' + depth + '">' +
      (expandable ? (kids.length ? '<button type="button" class="op-caret' + (ui.expanded[p.id] ? ' open' : '') + '" aria-label="' + (ui.expanded[p.id] ? 'Sbalit' : 'Rozbalit') + ' podstránky" aria-expanded="' + Boolean(ui.expanded[p.id]) + '">›</button>' : '<span class="op-caret-sp"></span>') : '') +
      '<button type="button" class="op-page-open"><span class="op-page-ico" aria-hidden="true">' + esc(p.icon || iconFor(p)) + '</span><span class="op-page-title">' + esc(p.title || 'Bez názvu') + '</span>' +
      (p.kind === 'database' ? '<span class="op-tag">Databáze</span>' : '') + (p.kind === 'row' ? '<span class="op-tag">Záznam</span>' : '') + (kids.length ? '<span class="op-count">' + kids.length + '</span>' : '') + '</button>' +
      '<button type="button" class="op-more" aria-label="Možnosti: ' + esc(p.title || 'Bez názvu') + '" aria-haspopup="dialog">⋯</button></div></div>');
    return row;
  }

  function bindTree(tree) {
    tree.querySelectorAll('.op-swipe').forEach((sw) => {
      const id = sw.dataset.opPage;
      sw.querySelector('.op-page-open').addEventListener('click', () => openPage(id));
      sw.querySelector('.op-more').addEventListener('click', () => pageMenu(id, true));
      const caret = sw.querySelector('button.op-caret');
      if (caret) caret.addEventListener('click', () => { ui.expanded[id] = !ui.expanded[id]; saveUi(); const fresh = renderTree(); tree.replaceWith(fresh); bindTree(fresh); });
      sw.querySelector('.op-act.del').addEventListener('click', () => deletePageWithUndo(id));
      attachSwipe(sw, () => deletePageWithUndo(id));
    });
  }

  function homeMenu() {
    menuSheet('Stránky a databáze', [
      { icon: '+', label: 'Nová stránka', fn: () => createPage(null) },
      { icon: '🗂️', label: 'Nová databáze', fn: () => createDatabase(null) },
      { icon: '⧉', label: 'Šablony', fn: () => templatesSheet(null) },
      { icon: '⇩', label: 'Exportovat zálohu', fn: exportBackup },
      { icon: '⇧', label: 'Importovat zálohu', fn: importBackup },
    ]);
  }

  /* ---------- Akce se strankami ---------- */
  function createPage(parentId, template) {
    const p = C.addPage(doc(), { parentId: parentId || null, title: '', icon: '' });
    if (parentId) ui.expanded[parentId] = true;
    void S.save();
    openPage(p.id);
    focusAfter = { key: 'title' };
    setTimeout(() => { const t = rootEl && rootEl.querySelector('[data-op-key="title"]'); if (t) t.focus(); }, 60);
    return p;
  }

  function createDatabase(parentId) {
    const { page } = C.addDatabase(doc(), parentId || null, 'Nová databáze');
    if (parentId) ui.expanded[parentId] = true;
    void S.save();
    openPage(page.id);
  }

  function renameSheet(id) {
    const p = doc().pages[id];
    formSheet('Přejmenovat', [{ key: 'title', label: 'Název' }], { title: p.title }, 'Uložit', (v) => { C.updatePage(doc(), id, { title: v.title }); commit(); });
  }

  function iconSheet(id) {
    const p = doc().pages[id];
    const body = h('<div class="op-icons"></div>');
    ICONS.forEach((ic) => {
      const b = h('<button type="button" class="op-icon-choice' + (p.icon === ic ? ' active' : '') + '" aria-label="Ikona ' + ic + '">' + ic + '</button>');
      b.addEventListener('click', () => { C.updatePage(doc(), id, { icon: ic }); closeSheet(); commit(); });
      body.appendChild(b);
    });
    const none = h('<button type="button" class="op-btn op-icon-none">Bez ikony</button>');
    none.addEventListener('click', () => { C.updatePage(doc(), id, { icon: '' }); closeSheet(); commit(); });
    body.appendChild(none);
    openSheet('Ikona stránky', body, { stack: true });
  }

  function moveSheet(id) {
    const p = doc().pages[id];
    const body = h('<div class="op-menu"></div>');
    const pick = (label, parentId, depth, icon) => {
      const b = h('<button type="button" class="op-menu-item' + (p.parentId === parentId || (!p.parentId && !parentId) ? ' current' : '') + '" style="padding-left:' + (12 + depth * 18) + 'px"><span class="op-menu-ico">' + esc(icon) + '</span><span>' + esc(label) + '</span></button>');
      b.addEventListener('click', () => {
        if (C.movePage(doc(), id, parentId)) { if (parentId) ui.expanded[parentId] = true; closeSheet(); commit(); toast('Stránka přesunuta'); }
        else toast('Sem stránku přesunout nelze');
      });
      body.appendChild(b);
    };
    if (p.kind === 'row') { toast('Záznam databáze zůstává ve své databázi'); return; }
    pick('Nejvyšší úroveň', null, 0, '🏠');
    const walk = (parentId, depth) => {
      C.children(doc(), parentId).forEach((c) => {
        if (c.id === id) return;
        if (c.kind !== 'database') pick(c.title || 'Bez názvu', c.id, depth, c.icon || iconFor(c));
        if (c.kind !== 'database' && C.canMove(doc(), id, c.id)) walk(c.id, depth + 1);
      });
    };
    walk(null, 1);
    openSheet('Přesunout do', body, { stack: true });
  }

  function deletePageWithUndo(id) {
    const p = doc().pages[id];
    if (!p) return;
    const undo = C.deletePage(doc(), id);
    if (!undo) return;
    const wasIn = ui.stack.includes(id);
    if (wasIn) { const i = ui.stack.indexOf(id); ui.stack = ui.stack.slice(0, i); }
    void S.save();
    if (wasIn) rerender(); else paint();
    const n = undo.pages.length - 1;
    toast((p.kind === 'database' ? 'Databáze smazána' : 'Stránka smazána') + (n > 0 ? ' i s ' + n + ' podstránkami' : ''), () => {
      C.restoreDeleted(doc(), undo);
      void S.save();
      if (wasIn) openPage(id); else paint();
    });
  }

  function pageMenu(id, fromList) {
    const p = doc().pages[id];
    if (!p) return;
    menuSheet(p.title || 'Bez názvu', [
      !fromList ? null : { icon: '↗', label: 'Otevřít', fn: () => openPage(id) },
      { icon: '✎', label: 'Přejmenovat', fn: () => renameSheet(id) },
      { icon: '☺', label: 'Změnit ikonu', fn: () => iconSheet(id) },
      p.kind !== 'row' ? { icon: '⇥', label: 'Přesunout', fn: () => moveSheet(id) } : null,
      { icon: p.favorite ? '★' : '☆', label: p.favorite ? 'Odebrat z oblíbených' : 'Přidat do oblíbených', fn: () => { C.updatePage(doc(), id, { favorite: !p.favorite }); commit(); } },
      p.kind === 'page' ? { icon: '+', label: 'Nová podstránka', fn: () => createPage(id) } : null,
      p.kind === 'page' ? { icon: '🗂️', label: 'Nová databáze uvnitř', fn: () => createDatabase(id) } : null,
      { icon: '⧉', label: 'Uložit jako šablonu', fn: () => saveAsTemplate(id) },
      p.kind !== 'database' ? { icon: '⧉', label: 'Použít šablonu', fn: () => templatesSheet(id, true) } : null,
      { icon: '🗑', label: 'Smazat', danger: true, fn: () => deletePageWithUndo(id) },
    ]);
  }

  /* ---------- Sablony ---------- */
  function saveAsTemplate(id) {
    const p = doc().pages[id];
    formSheet('Uložit jako šablonu', [{ key: 'name', label: 'Název šablony' }], { name: p.title || '' }, 'Uložit', (v) => {
      C.saveTemplate(doc(), id, v.name || p.title || 'Šablona');
      commit();
      toast('Šablona uložena');
    });
  }

  function templatesSheet(parentId, intoPage) {
    const body = h('<div class="op-templates"></div>');
    const own = Object.values(doc().templates).filter((t) => !t.deletedAt);
    const use = (snapOrId, builtin) => {
      let created;
      if (builtin) created = C.instantiateSnapshot(doc(), builtin.snapshot, intoPage ? null : parentId);
      else created = C.instantiateTemplate(doc(), snapOrId, intoPage ? null : parentId);
      if (!created) return;
      if (intoPage && parentId) {
        // obsah sablony se prenese do otevrene stranky: bloky se presunou, koren sablony se zahodi
        const target = doc().pages[parentId];
        const blocks = C.blocksOf(doc(), created.id);
        blocks.forEach((b, i) => C.moveBlock(doc(), b.id, C.blocksOf(doc(), target.id).length));
        C.children(doc(), created.id).forEach((c) => C.movePage(doc(), c.id, target.id));
        if (!target.title && created.title) C.updatePage(doc(), target.id, { title: created.title, icon: created.icon });
        C.deletePage(doc(), created.id);
        closeSheet();
        commit();
        return;
      }
      closeSheet();
      void S.save();
      openPage(created.id);
    };
    if (!intoPage) {
      const top = h('<div class="op-actions"></div>');
      top.appendChild(actionBtn('+ Nová stránka', 'primary', () => { closeSheet(); createPage(parentId); }));
      top.appendChild(actionBtn('+ Databáze', '', () => { closeSheet(); createDatabase(parentId); }));
      body.appendChild(top);
    }
    const sec = (label, list, builtin) => {
      body.appendChild(h('<div class="os-micro">' + esc(label) + '</div>'));
      const l = h('<div class="op-list"></div>');
      list.forEach((t) => {
        const row = h('<div class="op-tpl-row"><button type="button" class="op-tpl"><span class="op-page-ico">' + esc(t.icon || '📄') + '</span><span class="op-page-title">' + esc(t.name) + '</span><em>Použít</em></button>' + (builtin ? '' : '<button type="button" class="op-more" aria-label="Smazat šablonu ' + esc(t.name) + '">🗑</button>') + '</div>');
        row.querySelector('.op-tpl').addEventListener('click', () => use(t.id, builtin ? t : null));
        const del = row.querySelector('.op-more');
        if (del) del.addEventListener('click', () => {
          C.deleteTemplate(doc(), t.id);
          void S.save();
          closeSheet();
          templatesSheet(parentId, intoPage);
          toast('Šablona smazána', () => { const x = doc().templates[t.id]; if (x) { x.deletedAt = null; x.updatedAt = Date.now(); commit(); } });
        });
        l.appendChild(row);
      });
      if (!list.length) l.appendChild(h('<p class="op-muted op-empty">Zatím žádné vlastní šablony. Uložíte je v nabídce ⋯ u stránky.</p>'));
      body.appendChild(l);
    };
    sec('MOJE ŠABLONY', own, false);
    sec('PŘIPRAVENÉ ŠABLONY', C.builtInTemplates(), true);
    openSheet('Šablony', body);
  }

  /* ---------- Zaloha ---------- */
  async function exportBackup() {
    try {
      const data = await S.exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'stranky-zaloha-' + localIso() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('Záloha připravena');
    } catch (_e) { toast('Zálohu se nepodařilo vytvořit'); }
  }

  function importBackup() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json,.json';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const text = await f.text();
      try { C.parseBackup(text); } catch (e) { toast(e.message || 'Zálohu nelze načíst'); return; }
      const body = h('<div class="op-confirm"><p>Sloučit přidá stránky ze zálohy a u stejných stránek ponechá novější verzi. Nahradit smaže současné stránky a nahradí je zálohou.</p><div class="op-form-actions"><button type="button" class="op-btn primary" data-merge>Sloučit</button><button type="button" class="op-btn danger" data-replace>Nahradit</button></div></div>');
      const run = async (mode) => {
        closeSheet();
        try { const st = await S.importAll(text, mode); ui.stack = []; paint(); toast('Záloha načtena, stránek: ' + st.pages); } catch (e) { toast(e.message || 'Zálohu nelze načíst'); }
      };
      body.querySelector('[data-merge]').addEventListener('click', () => run('merge'));
      body.querySelector('[data-replace]').addEventListener('click', () => run('replace'));
      openSheet('Import zálohy', body);
    });
    inp.click();
  }

  /* ---------- Stranka ---------- */
  function renderPage(page) {
    const box = h('<article class="op-page" data-op-current="' + esc(page.id) + '"></article>');
    box.appendChild(crumbs(page));
    const head = h('<div class="op-page-head"></div>');
    const icon = h('<button type="button" class="op-page-icon" aria-label="Změnit ikonu">' + esc(page.icon || iconFor(page)) + '</button>');
    icon.addEventListener('click', () => iconSheet(page.id));
    head.appendChild(icon);
    const title = h('<textarea class="op-title" rows="1" placeholder="Bez názvu" aria-label="Název stránky" data-op-key="title">' + esc(page.title) + '</textarea>');
    title.addEventListener('input', () => { C.updatePage(doc(), page.id, { title: title.value }); autoGrow(title); void S.save(); });
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } });
    head.appendChild(title);
    const more = h('<button type="button" class="op-more" aria-label="Možnosti stránky" aria-haspopup="dialog">⋯</button>');
    more.addEventListener('click', () => pageMenu(page.id, false));
    head.appendChild(more);
    box.appendChild(head);
    setTimeout(() => autoGrow(title), 0);

    if (page.kind === 'row') box.appendChild(renderRowProps(page));

    const list = h('<div class="op-blocks" data-op-blocks="' + esc(page.id) + '"></div>');
    const blocks = C.blocksOf(doc(), page.id);
    let num = 0;
    blocks.forEach((b, i) => {
      num = b.type === 'numbered' ? num + 1 : 0;
      list.appendChild(blockEl(b, i, num));
    });
    box.appendChild(list);
    bindBlocks(list, page.id);

    const add = h('<div class="op-addbar"><button type="button" class="op-btn op-add" data-op-add>+ Přidat</button><span class="op-muted op-hint">Nebo napište / do textu</span></div>');
    add.querySelector('button').addEventListener('click', () => blockPicker(page.id, null, null));
    box.appendChild(add);

    const subs = C.children(doc(), page.id);
    if (subs.length) {
      const s = h('<div class="op-section op-subpages"><div class="os-micro">PODSTRÁNKY</div><div class="op-list"></div></div>');
      subs.forEach((c) => s.lastElementChild.appendChild(pageRow(c, 0, false)));
      box.appendChild(s);
      bindTree(s);
    }

    const back = C.backlinks(doc(), page.id);
    if (back.length) {
      const s = h('<details class="op-section op-backlinks"><summary>Odkazuje sem (' + back.length + ')</summary><div class="op-list"></div></details>');
      back.forEach((c) => s.lastElementChild.appendChild(pageRow(c, 0, false)));
      box.appendChild(s);
      bindTree(s);
    }
    return box;
  }

  function autoGrow(t) { if (!t || !t.isConnected) return; t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight, 28) + 'px'; }

  /* ---------- Bloky ---------- */
  function blockEl(b, index, num) {
    const sw = h('<div class="op-swipe op-block" data-op-block="' + esc(b.id) + '" data-type="' + b.type + '"><div class="op-actions-layer"><button type="button" class="op-act del">Smazat</button></div><div class="op-front"></div></div>');
    const front = sw.querySelector('.op-front');
    const content = h('<div class="op-content"></div>');
    const key = 'bl-' + b.id;
    const textTypes = ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'];
    if (textTypes.includes(b.type)) {
      if (b.type === 'todo') {
        const cb = h('<button type="button" class="op-check' + (b.checked ? ' on' : '') + '" role="checkbox" aria-checked="' + Boolean(b.checked) + '" aria-label="Splněno">' + (b.checked ? '✓' : '') + '</button>');
        cb.addEventListener('click', () => { C.updateBlock(doc(), b.id, { checked: !b.checked }); void S.save(); paint(); });
        content.appendChild(cb);
      } else if (b.type === 'bullet') content.appendChild(h('<span class="op-marker">•</span>'));
      else if (b.type === 'numbered') content.appendChild(h('<span class="op-marker">' + num + '.</span>'));
      const ta = h('<textarea class="op-text op-' + b.type + (b.type === 'todo' && b.checked ? ' done' : '') + '" rows="1" data-op-key="' + key + '" data-op-text="' + esc(b.id) + '" placeholder="' + esc(placeholderFor(b.type)) + '" aria-label="' + esc(TYPE_LABEL[b.type]) + '">' + esc(b.text) + '</textarea>');
      content.appendChild(ta);
      setTimeout(() => autoGrow(ta), 0);
    } else if (b.type === 'divider') {
      content.appendChild(h('<hr class="op-divider">'));
    } else if (b.type === 'image') {
      const fig = h('<figure class="op-image"></figure>');
      if (b.imageId) fig.appendChild(h('<img alt="' + esc(b.caption || 'Obrázek') + '" data-op-img="' + esc(b.imageId) + '">'));
      else {
        const pick = h('<button type="button" class="op-image-empty">🖼 Vybrat obrázek</button>');
        pick.addEventListener('click', () => pickImage(b.id));
        fig.appendChild(pick);
      }
      const cap = h('<input class="op-caption" type="text" placeholder="Popisek" aria-label="Popisek obrázku" data-op-key="cap-' + b.id + '" value="' + esc(b.caption || '') + '">');
      cap.addEventListener('input', () => { C.updateBlock(doc(), b.id, { caption: cap.value }); void S.save(); });
      fig.appendChild(cap);
      content.appendChild(fig);
    } else if (b.type === 'table') {
      content.appendChild(tableEl(b));
    } else if (b.type === 'chart') {
      content.appendChild(chartEl(b));
    } else if (b.type === 'link') {
      if (b.url) {
        const a = h('<a class="op-link" target="_blank" rel="noopener noreferrer" href="' + esc(b.url) + '"><span class="op-link-ico">🔗</span><span class="op-link-text">' + esc(b.text || b.url) + '</span><span class="op-link-url">' + esc(hostOf(b.url)) + '</span></a>');
        content.appendChild(a);
      } else {
        const e = h('<button type="button" class="op-link empty">🔗 Přidat odkaz</button>');
        e.addEventListener('click', () => linkSheet(b.id));
        content.appendChild(e);
      }
    } else if (b.type === 'pagelink') {
      const t = b.targetId ? C.getPage(doc(), b.targetId) : null;
      const ok = t && C.isVisible(doc(), t);
      const btn = h('<button type="button" class="op-pagelink' + (ok ? '' : ' missing') + '"><span class="op-link-ico">' + esc(ok ? (t.icon || iconFor(t)) : '↪') + '</span><span>' + esc(ok ? (t.title || 'Bez názvu') : b.targetId ? 'Stránka byla smazána' : 'Vybrat stránku') + '</span></button>');
      btn.addEventListener('click', () => { if (ok) openPage(t.id); else pagePicker(b.id); });
      content.appendChild(btn);
    } else if (b.type === 'live') {
      content.appendChild(h('<div class="op-live" data-op-live="' + esc(b.source) + '"><div class="op-muted">Načítám…</div></div>'));
    }
    front.appendChild(content);
    const handle = h('<button type="button" class="op-handle" aria-label="Přesunout blok: ' + esc(TYPE_LABEL[b.type]) + '. Podržte a táhněte." tabindex="0">⠿</button>');
    front.appendChild(handle);
    const more = h('<button type="button" class="op-more" aria-label="Možnosti bloku: ' + esc(TYPE_LABEL[b.type]) + '" aria-haspopup="dialog">⋯</button>');
    more.addEventListener('click', () => blockMenu(b.id));
    front.appendChild(more);
    return sw;
  }

  function placeholderFor(t) {
    if (t === 'h1' || t === 'h2' || t === 'h3') return 'Nadpis';
    if (t === 'todo') return 'Úkol';
    if (t === 'bullet' || t === 'numbered') return 'Položka';
    if (t === 'quote') return 'Citace';
    return 'Pište, nebo / pro příkazy';
  }
  function hostOf(u) { try { return new URL(u).host; } catch (_e) { return ''; } }

  function bindBlocks(list, pageId) {
    list.querySelectorAll('.op-block').forEach((sw) => {
      const id = sw.dataset.opBlock;
      sw.querySelector('.op-act.del').addEventListener('click', () => deleteBlockWithUndo(id));
      attachSwipe(sw, () => deleteBlockWithUndo(id));
      const handle = sw.querySelector('.op-handle');
      attachHoldDrag(handle, sw, list, id);
      const ta = sw.querySelector('textarea[data-op-text]');
      if (ta) bindText(ta, id, pageId);
    });
  }

  function bindText(ta, id, pageId) {
    let slashAt = -1;
    ta.addEventListener('input', (e) => {
      autoGrow(ta);
      const b = doc().blocks[id];
      let v = ta.value;
      // markdown zkratky na zacatku
      const md = /^(#{1,3}|\[\]|\[ \]|-|\*|1\.|>)\s$/.exec(v);
      if (md && b.type === 'text') {
        const map = { '#': 'h1', '##': 'h2', '###': 'h3', '[]': 'todo', '[ ]': 'todo', '-': 'bullet', '*': 'bullet', '1.': 'numbered', '>': 'quote' };
        C.turnInto(doc(), id, map[md[1]]);
        C.updateBlock(doc(), id, { text: '' });
        void S.save();
        focusAfter = { key: 'bl-' + id };
        paint();
        return;
      }
      if (e.inputType === 'insertText' && e.data === '/' && (ta.selectionStart === 1 || v[ta.selectionStart - 2] === '\n' || v[ta.selectionStart - 2] === ' ')) {
        slashAt = ta.selectionStart - 1;
        slashMenu(id, pageId, () => slashAt);
      }
      C.updateBlock(doc(), id, { text: v });
      void S.save();
    });
    ta.addEventListener('paste', (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      const html = cd.getData('text/html');
      const plain = cd.getData('text/plain');
      if (!html && !plain) return;
      e.preventDefault();
      const clean = C.sanitizeText(html ? htmlToText(html) : plain);
      const start = ta.selectionStart, end = ta.selectionEnd;
      ta.value = ta.value.slice(0, start) + clean + ta.value.slice(end);
      const pos = start + clean.length;
      try { ta.setSelectionRange(pos, pos); } catch (_e) {}
      C.updateBlock(doc(), id, { text: ta.value });
      void S.save();
      autoGrow(ta);
    });
    ta.addEventListener('keydown', (e) => {
      const b = doc().blocks[id];
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const pos = ta.selectionStart;
        const before = ta.value.slice(0, pos), after = ta.value.slice(pos);
        const listType = ['todo', 'bullet', 'numbered'].includes(b.type);
        if (listType && !ta.value.trim()) { C.turnInto(doc(), id, 'text'); void S.save(); focusAfter = { key: 'bl-' + id }; paint(); return; }
        C.updateBlock(doc(), id, { text: before });
        const list = C.blocksOf(doc(), pageId);
        const i = list.findIndex((x) => x.id === id);
        const nb = C.addBlock(doc(), pageId, listType ? b.type : 'text', { text: after }, i + 1);
        void S.save();
        focusAfter = { key: 'bl-' + nb.id };
        paint();
        const f = rootEl.querySelector('[data-op-key="bl-' + nb.id + '"]');
        if (f) { try { f.setSelectionRange(0, 0); } catch (_e) {} }
      } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
        if (b.type !== 'text' && !ta.value) { e.preventDefault(); C.turnInto(doc(), id, 'text'); void S.save(); focusAfter = { key: 'bl-' + id }; paint(); return; }
        const list = C.blocksOf(doc(), pageId);
        const i = list.findIndex((x) => x.id === id);
        if (i > 0 && ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'].includes(list[i - 1].type)) {
          e.preventDefault();
          const prev = list[i - 1];
          const plen = prev.text.length;
          C.updateBlock(doc(), prev.id, { text: prev.text + (prev.text && ta.value ? '\n' : '') + ta.value });
          C.deleteBlock(doc(), id);
          void S.save();
          paint();
          const f = rootEl.querySelector('[data-op-key="bl-' + prev.id + '"]');
          if (f) { f.focus(); try { f.setSelectionRange(plen, plen); } catch (_e) {} }
        } else if (!ta.value && i >= 0) {
          e.preventDefault();
          C.deleteBlock(doc(), id);
          void S.save();
          paint();
        }
      }
    });
  }

  function htmlToText(html) {
    // DOMParser nevklada obsah do dokumentu, skripty se nespusti
    try {
      const d = new DOMParser().parseFromString(String(html), 'text/html');
      d.querySelectorAll('script,style,iframe,object,embed,noscript,template,svg,math').forEach((n) => n.remove());
      d.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
      d.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr,blockquote,pre').forEach((n) => n.append('\n'));
      return d.body ? d.body.textContent || '' : '';
    } catch (_e) { return ''; }
  }

  function deleteBlockWithUndo(id) {
    const b = doc().blocks[id];
    if (!b) return;
    const undo = C.deleteBlock(doc(), id);
    void S.save();
    paint();
    toast('Blok smazán', () => { C.restoreDeleted(doc(), undo); commit(); });
  }

  function blockMenu(id) {
    const b = doc().blocks[id];
    if (!b) return;
    const list = C.blocksOf(doc(), b.pageId);
    const i = list.findIndex((x) => x.id === id);
    menuSheet(TYPE_LABEL[b.type] || 'Blok', [
      { icon: '＋', label: 'Přidat blok pod', fn: () => blockPicker(b.pageId, i + 1, null) },
      ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'].includes(b.type) ? { icon: '⇄', label: 'Změnit typ', fn: () => blockPicker(b.pageId, null, id) } : null,
      b.type === 'image' ? { icon: '🖼', label: b.imageId ? 'Vyměnit obrázek' : 'Vybrat obrázek', fn: () => pickImage(id) } : null,
      b.type === 'link' ? { icon: '🔗', label: 'Upravit odkaz', fn: () => linkSheet(id) } : null,
      b.type === 'pagelink' ? { icon: '↪', label: 'Vybrat stránku', fn: () => pagePicker(id) } : null,
      b.type === 'chart' ? { icon: '📊', label: 'Upravit graf', fn: () => chartSheet(id) } : null,
      b.type === 'live' ? { icon: '⚡', label: 'Změnit zdroj dat', fn: () => liveSourceSheet(id) } : null,
      i > 0 ? { icon: '↑', label: 'Posunout nahoru', fn: () => { C.moveBlock(doc(), id, i - 1); commit(); } } : null,
      i < list.length - 1 ? { icon: '↓', label: 'Posunout dolů', fn: () => { C.moveBlock(doc(), id, i + 1); commit(); } } : null,
      { icon: '⧉', label: 'Duplikovat', fn: () => { C.duplicateBlock(doc(), id); commit(); } },
      { icon: '🗑', label: 'Smazat', danger: true, fn: () => deleteBlockWithUndo(id) },
    ]);
  }

  // Vyber typu bloku: + Pridat, menu /, zmena typu
  function blockPicker(pageId, index, turnId, filter, onPick) {
    const body = h('<div class="op-picker"><input class="op-input" type="search" placeholder="Filtrovat" aria-label="Filtrovat bloky" data-op-picker-filter><div class="op-picker-list"></div></div>');
    const listEl = body.querySelector('.op-picker-list');
    const fill = (q) => {
      listEl.innerHTML = '';
      const f = fold(q);
      BLOCK_MENU.filter((m) => !turnId || ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'].includes(m.type))
        .filter((m) => !f || fold(m.label + ' ' + m.keys).includes(f))
        .forEach((m) => {
          const b = h('<button type="button" class="op-pick" data-op-pick="' + m.type + '"><span class="op-pick-ico">' + esc(m.icon) + '</span><span><strong>' + esc(m.label) + '</strong><small>' + esc(m.desc) + '</small></span></button>');
          b.addEventListener('click', () => { closeSheet(); if (onPick) onPick(); setTimeout(() => insertBlock(pageId, index, turnId, m.type), 0); });
          listEl.appendChild(b);
        });
      if (!listEl.children.length) listEl.appendChild(h('<p class="op-muted op-empty">Nic nenalezeno.</p>'));
    };
    body.querySelector('input').addEventListener('input', (e) => fill(e.target.value));
    fill(filter || '');
    openSheet(turnId ? 'Změnit typ' : 'Přidat blok', body);
  }

  function slashMenu(id, pageId, getSlash) {
    const b = doc().blocks[id];
    const list = C.blocksOf(doc(), pageId);
    const i = list.findIndex((x) => x.id === id);
    blockPicker(pageId, i + 1, b.text.trim() === '/' || !b.text.replace('/', '').trim() ? id : null, '', () => {
      const cur = doc().blocks[id];
      const at = getSlash();
      if (cur && at >= 0) C.updateBlock(doc(), id, { text: cur.text.slice(0, at) + cur.text.slice(at + 1) });
    });
  }

  function insertBlock(pageId, index, turnId, type) {
    let target = null;
    if (type === 'subpage') { createPage(pageId); return; }
    if (type === 'subdb') { createDatabase(pageId); return; }
    let extra = {};
    let realType = type;
    if (type.startsWith('live:')) { realType = 'live'; extra.source = type.slice(5); }
    if (turnId) {
      const cur = doc().blocks[turnId];
      if (cur && ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'].includes(realType)) {
        target = C.turnInto(doc(), turnId, realType);
      } else {
        target = C.addBlock(doc(), pageId, realType, extra, index == null ? null : index - 1);
        if (cur && !cur.text.trim()) C.deleteBlock(doc(), turnId);
      }
    } else {
      target = C.addBlock(doc(), pageId, realType, extra, index);
    }
    void S.save();
    if (target && ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote'].includes(target.type)) focusAfter = { key: 'bl-' + target.id };
    paint();
    if (target && target.type === 'image' && !target.imageId) pickImage(target.id);
    if (target && target.type === 'link') linkSheet(target.id);
    if (target && target.type === 'pagelink') pagePicker(target.id);
  }

  /* ---------- Obrazky ---------- */
  function pickImage(blockId) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const imgId = await S.putImage(f);
        C.updateBlock(doc(), blockId, { imageId: imgId });
        commit();
      } catch (e) { toast(e.message || 'Obrázek se nepodařilo uložit'); }
    });
    inp.click();
  }

  const imgUrls = {};
  function fillImages() {
    if (!rootEl) return;
    rootEl.querySelectorAll('img[data-op-img]').forEach(async (img) => {
      const id = img.dataset.opImg;
      if (!imgUrls[id]) {
        const blob = await S.getImage(id);
        if (!blob) { img.replaceWith(h('<div class="op-image-empty">Obrázek není v tomto zařízení</div>')); return; }
        imgUrls[id] = URL.createObjectURL(blob);
      }
      img.src = imgUrls[id];
    });
  }

  /* ---------- Odkazy ---------- */
  function linkSheet(id) {
    const b = doc().blocks[id];
    formSheet('Odkaz', [{ key: 'url', label: 'Adresa', type: 'url', placeholder: 'https://' }, { key: 'text', label: 'Text odkazu' }], { url: b.url, text: b.text }, 'Uložit', (v) => {
      const url = C.safeUrl(v.url);
      if (!url) return 'Zadejte platnou adresu začínající http:// nebo https://.';
      C.updateBlock(doc(), id, { url, text: v.text });
      commit();
    });
  }

  function pagePicker(blockId) {
    const b = doc().blocks[blockId];
    const body = h('<div class="op-picker"><input class="op-input" type="search" placeholder="Hledat stránku" aria-label="Hledat stránku"><div class="op-picker-list"></div></div>');
    const listEl = body.querySelector('.op-picker-list');
    const fill = (q) => {
      listEl.innerHTML = '';
      C.searchPages(doc(), '').filter((p) => fold(p.title).includes(fold(q))).forEach((p) => {
        const btn = h('<button type="button" class="op-pick" data-op-target="' + esc(p.id) + '"><span class="op-pick-ico">' + esc(p.icon || iconFor(p)) + '</span><span><strong>' + esc(p.title || 'Bez názvu') + '</strong><small>' + esc(C.ancestors(doc(), p.id).map((a) => a.title || 'Bez názvu').join(' / ')) + '</small></span></button>');
        btn.addEventListener('click', () => { C.updateBlock(doc(), blockId, { targetId: p.id }); closeSheet(); commit(); });
        listEl.appendChild(btn);
      });
      if (!listEl.children.length) listEl.appendChild(h('<p class="op-muted op-empty">Žádná stránka.</p>'));
    };
    body.querySelector('input').addEventListener('input', (e) => fill(e.target.value));
    fill('');
    openSheet('Odkaz na stránku', body);
  }

  /* ---------- Tabulka v bloku ---------- */
  function tableEl(b) {
    const wrap = h('<div class="op-table-wrap"></div>');
    const table = h('<table class="op-table"></table>');
    b.rows.forEach((r, ri) => {
      const tr = h('<tr></tr>');
      r.forEach((c, ci) => {
        const cell = h(ri === 0 ? '<th></th>' : '<td></td>');
        const inp = h('<input class="op-cell" type="text" aria-label="Buňka ' + (ri + 1) + ', ' + (ci + 1) + '" data-op-key="cell-' + b.id + '-' + ri + '-' + ci + '" value="' + esc(c) + '">');
        inp.addEventListener('input', () => {
          const rows = C.clone(doc().blocks[b.id].rows);
          rows[ri][ci] = inp.value;
          C.updateBlock(doc(), b.id, { rows });
          void S.save();
          refreshChartsFor(b.id);
        });
        cell.appendChild(inp);
        tr.appendChild(cell);
      });
      table.appendChild(tr);
    });
    wrap.appendChild(table);
    const bar = h('<div class="op-table-bar"></div>');
    const mod = (fn) => { const rows = C.clone(doc().blocks[b.id].rows); fn(rows); C.updateBlock(doc(), b.id, { rows }); commit(); refreshChartsFor(b.id); };
    bar.appendChild(actionBtn('+ Řádek', 'sm', () => mod((rows) => rows.push(rows[0].map(() => '')))));
    bar.appendChild(actionBtn('+ Sloupec', 'sm', () => mod((rows) => rows.forEach((r) => r.push('')))));
    bar.appendChild(actionBtn('− Řádek', 'sm', () => mod((rows) => { if (rows.length > 1) rows.pop(); })));
    bar.appendChild(actionBtn('− Sloupec', 'sm', () => mod((rows) => { if (rows[0].length > 1) rows.forEach((r) => r.pop()); })));
    wrap.appendChild(bar);
    return wrap;
  }

  /* ---------- Graf ---------- */
  function chartData(b) {
    const src = b.chart && b.chart.sourceBlockId ? doc().blocks[b.chart.sourceBlockId] : null;
    if (src && !src.deletedAt && src.type === 'table' && src.rows.length > 1) {
      const body = src.rows.slice(1);
      return { labels: body.map((r) => r[0]), values: body.map((r) => { const n = Number(String(r[1] == null ? '' : r[1]).replace(',', '.')); return Number.isFinite(n) ? n : 0; }) };
    }
    return { labels: b.chart.labels, values: b.chart.values };
  }

  function chartSvg(kind, labels, values) {
    const W = 320, H = 170, padL = 30, padB = 26, padT = 12;
    const max = Math.max(1, ...values.map((v) => Math.abs(v)));
    const n = Math.max(1, values.length);
    const iw = (W - padL - 8) / n;
    let s = '<svg class="op-chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Graf">';
    [0, 0.5, 1].forEach((f) => {
      const y = padT + (H - padT - padB) * (1 - f);
      s += '<line x1="' + padL + '" x2="' + (W - 8) + '" y1="' + y + '" y2="' + y + '" class="op-chart-grid"/><text x="' + (padL - 4) + '" y="' + (y + 3) + '" text-anchor="end" class="op-chart-lbl">' + esc(numFmt(max * f)) + '</text>';
    });
    const yOf = (v) => padT + (H - padT - padB) * (1 - Math.max(0, v) / max);
    if (kind === 'line') {
      const pts = values.map((v, i) => (padL + iw * i + iw / 2) + ',' + yOf(v));
      s += '<polyline class="op-chart-line" points="' + pts.join(' ') + '"/>';
      values.forEach((v, i) => { s += '<circle class="op-chart-dot" cx="' + (padL + iw * i + iw / 2) + '" cy="' + yOf(v) + '" r="3.5"/>'; });
    } else {
      values.forEach((v, i) => {
        const bw = Math.max(4, iw * 0.62);
        const x = padL + iw * i + (iw - bw) / 2;
        const y = yOf(v);
        s += '<rect class="op-chart-bar" x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(0, H - padB - y) + '" rx="4"/>';
      });
    }
    labels.forEach((l, i) => {
      if (n > 10 && i % 2) return;
      s += '<text x="' + (padL + iw * i + iw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="op-chart-lbl">' + esc(String(l).slice(0, 8)) + '</text>';
    });
    return s + '</svg>';
  }

  function chartEl(b) {
    const wrap = h('<div class="op-chart" data-op-chart="' + esc(b.id) + '"></div>');
    const d = chartData(b);
    wrap.innerHTML = chartSvg(b.chart.kind, d.labels, d.values);
    const edit = h('<button type="button" class="op-btn sm op-chart-edit">Upravit graf</button>');
    edit.addEventListener('click', () => chartSheet(b.id));
    wrap.appendChild(edit);
    return wrap;
  }

  function refreshChartsFor(tableId) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-op-chart]').forEach((el) => {
      const b = doc().blocks[el.dataset.opChart];
      if (b && b.chart && b.chart.sourceBlockId === tableId) {
        const d = chartData(b);
        el.querySelector('svg').outerHTML = chartSvg(b.chart.kind, d.labels, d.values);
      }
    });
  }

  function chartSheet(id) {
    const b = doc().blocks[id];
    const tables = C.blocksOf(doc(), b.pageId).filter((x) => x.type === 'table');
    const body = h('<div class="op-form"><div class="op-fields"></div></div>');
    const f = body.querySelector('.op-fields');
    const kind = h('<div class="op-field"><label for="op-chart-kind">Typ grafu</label><select class="op-input" id="op-chart-kind"><option value="bar">Sloupcový</option><option value="line">Čárový</option></select></div>');
    kind.querySelector('select').value = b.chart.kind;
    f.appendChild(kind);
    const src = h('<div class="op-field"><label for="op-chart-src">Data</label><select class="op-input" id="op-chart-src"><option value="">Vlastní hodnoty</option>' + tables.map((t, i) => '<option value="' + esc(t.id) + '">Tabulka ' + (i + 1) + ' na stránce</option>').join('') + '</select></div>');
    src.querySelector('select').value = b.chart.sourceBlockId || '';
    f.appendChild(src);
    const vals = h('<div class="op-field"><label for="op-chart-vals">Hodnoty (název: číslo, každá na řádku)</label><textarea class="op-input" id="op-chart-vals" rows="5">' + esc(b.chart.labels.map((l, i) => l + ': ' + String(b.chart.values[i]).replace('.', ',')).join('\n')) + '</textarea></div>');
    f.appendChild(vals);
    const save = h('<div class="op-form-actions"><button type="button" class="op-btn primary">Uložit</button></div>');
    save.querySelector('button').addEventListener('click', () => {
      const lines = vals.querySelector('textarea').value.split('\n').map((x) => x.trim()).filter(Boolean);
      const labels = [], values = [];
      lines.forEach((ln) => { const i = ln.lastIndexOf(':'); if (i < 0) { labels.push(ln); values.push(0); } else { labels.push(ln.slice(0, i).trim()); values.push(ln.slice(i + 1).trim()); } });
      C.updateBlock(doc(), id, { chart: { kind: kind.querySelector('select').value, sourceBlockId: src.querySelector('select').value || null, labels, values } });
      closeSheet();
      commit();
    });
    body.appendChild(save);
    openSheet('Graf', body);
  }

  /* ---------- Zive bloky ---------- */
  function liveSourceSheet(id) {
    const b = doc().blocks[id];
    menuSheet('Zdroj dat', [
      { icon: '🍽', label: 'Kalorie', fn: () => { C.updateBlock(doc(), id, { source: 'kcal' }); commit(); } },
      { icon: '🏋', label: 'Fitko', fn: () => { C.updateBlock(doc(), id, { source: 'fitko' }); commit(); } },
      { icon: '🌙', label: 'Denní review', fn: () => { C.updateBlock(doc(), id, { source: 'review' }); commit(); } },
    ]);
  }

  function miniBars(days, unit) {
    const max = Math.max(1, ...days.map((d) => d.value));
    return '<div class="op-live-bars">' + days.map((d) => '<div class="op-live-bar"><div class="op-live-col"><i style="height:' + Math.round((d.value / max) * 100) + '%"></i></div><span>' + esc(d.label) + '</span></div>').join('') + '</div>';
  }

  function fillLive() {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-op-live]').forEach(async (el) => {
      const src = el.dataset.opLive;
      const d = await S.liveData(src);
      if (!el.isConnected) return;
      if (!d.ok) { el.innerHTML = '<p class="op-muted">Data nejsou dostupná.</p>'; return; }
      if (src === 'kcal') {
        el.innerHTML = '<div class="op-live-head"><span class="os-micro">ŽIVĚ · KALORIE DNES</span></div><div class="op-live-num">' + esc(numFmt(d.kcal)) + ' <small>kcal</small></div>' +
          '<div class="op-live-macros"><span>Bílkoviny ' + esc(numFmt(d.protein)) + ' g</span><span>Sacharidy ' + esc(numFmt(d.carbs)) + ' g</span><span>Tuky ' + esc(numFmt(d.fat)) + ' g</span></div>' + miniBars(d.days);
      } else if (src === 'fitko') {
        el.innerHTML = '<div class="op-live-head"><span class="os-micro">ŽIVĚ · FITKO</span></div><div class="op-live-num">' + esc(d.week) + ' <small>tréninků za 7 dní</small></div>' +
          '<div class="op-live-macros"><span>Celkem ' + esc(d.total) + '</span>' + (d.last ? '<span>Poslední ' + esc(fmtDate(d.last.date)) + (d.last.exercises ? ' · ' + esc(d.last.exercises) + ' cviků' : '') + '</span>' : '<span>' + (d.available ? 'Zatím žádný trénink' : 'Fitko zatím nemá uložené tréninky') + '</span>') + '</div>';
      } else if (src === 'review') {
        const r = d.review;
        el.innerHTML = '<div class="op-live-head"><span class="os-micro">ŽIVĚ · DENNÍ REVIEW</span></div>' +
          (r ? '<div class="op-live-macros big"><span><b>' + esc(r.spanek == null ? '–' : String(r.spanek).replace('.', ',')) + '</b> h spánku</span><span><b>' + esc(r.nalada == null ? '–' : r.nalada) + '</b> nálada</span><span><b>' + esc(r.energie == null ? '–' : r.energie) + '</b> energie</span><span><b>' + esc(r.kroky == null ? '–' : r.kroky) + '</b> kroků</span></div>'
            : '<p class="op-muted">' + (d.count ? 'Dnešní review zatím není vyplněné.' : 'Denní review se načte po přihlášení, nebo ho vyplňte v sekci Denní review.') + '</p>') + miniBars(d.days);
      }
    });
  }

  /* ---------- Gesta: swipe doleva a podrzeni ---------- */
  let openSw = null;
  function closeSwipe() {
    if (openSw) { openSw.querySelector('.op-front').style.transform = ''; openSw.classList.remove('open'); openSw = null; }
  }
  function attachSwipe(sw, onDelete) {
    const front = sw.querySelector('.op-front');
    let sx = 0, sy = 0, axis = null, dx = 0, pid = null, t0 = 0, base = 0;
    front.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.op-handle')) return;
      if (openSw && openSw !== sw) closeSwipe();
      sx = e.clientX; sy = e.clientY; axis = null; pid = e.pointerId; t0 = Date.now();
      base = sw.classList.contains('open') ? -88 : 0;
    });
    front.addEventListener('pointermove', (e) => {
      if (pid !== e.pointerId) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!axis) {
        if (Math.max(Math.abs(mx), Math.abs(my)) < 10) return;
        axis = Math.abs(mx) > Math.abs(my) * 1.4 ? 'x' : 'y';
        if (axis === 'x') { try { front.setPointerCapture(pid); } catch (_e) {} front.classList.add('dragging'); }
      }
      if (axis !== 'x') return;
      dx = Math.min(0, base + mx);
      front.style.transform = 'translateX(' + Math.max(dx, -sw.clientWidth) + 'px)';
    });
    const end = (e) => {
      if (pid !== e.pointerId) return;
      pid = null;
      front.classList.remove('dragging');
      if (axis !== 'x') return;
      const v = dx / Math.max(1, Date.now() - t0);
      const w = sw.clientWidth;
      if (dx < -Math.min(w * 0.55, 260) || (v < -0.6 && dx < -60)) {
        sw.classList.add('gone');
        front.style.transform = 'translateX(-100%)';
        openSw = null;
        setTimeout(() => onDelete(), reduced() ? 0 : 170);
      } else if (dx < -40) {
        front.style.transform = 'translateX(-88px)';
        sw.classList.add('open');
        openSw = sw;
      } else {
        front.style.transform = '';
        sw.classList.remove('open');
        if (openSw === sw) openSw = null;
      }
      sw.dataset.swiped = '1';
      setTimeout(() => { delete sw.dataset.swiped; }, 50);
    };
    front.addEventListener('pointerup', end);
    front.addEventListener('pointercancel', (e) => { if (pid === e.pointerId) { pid = null; axis = null; front.classList.remove('dragging'); front.style.transform = sw.classList.contains('open') ? 'translateX(-88px)' : ''; } });
    front.addEventListener('click', (e) => { if (sw.dataset.swiped) { e.stopPropagation(); e.preventDefault(); } else if (sw.classList.contains('open') && !e.target.closest('.op-act')) { closeSwipe(); } }, true);
  }

  // Podrzeni ucha nebo bloku a tazeni
  function attachHoldDrag(handle, sw, list, id) {
    let timer = null, active = false, sx = 0, sy = 0, pid = null, to = -1, from = -1, items = [];
    const startDrag = () => {
      active = true;
      items = Array.from(list.querySelectorAll('.op-block'));
      from = items.indexOf(sw);
      to = from;
      sw.classList.add('lifted');
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (_e) {}
      try { handle.setPointerCapture(pid); } catch (_e) {}
    };
    handle.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      pid = e.pointerId; sx = e.clientX; sy = e.clientY;
      // ucho lze tahnout hned, podrzeni je potreba jen pri dotyku mimo nej; tady staci kratke podrzeni 120 ms proti nahodnemu dotyku
      timer = setTimeout(startDrag, e.pointerType === 'mouse' ? 0 : 120);
    });
    handle.addEventListener('pointermove', (e) => {
      if (pid !== e.pointerId) return;
      if (!active) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { clearTimeout(timer); } return; }
      e.preventDefault();
      sw.style.transform = 'translateY(' + (e.clientY - sy) + 'px) scale(1.02)';
      let best = from, bd = Infinity;
      items.forEach((n, i) => {
        const r = n.getBoundingClientRect();
        const d = Math.abs(e.clientY - (r.top + r.height / 2));
        if (d < bd) { bd = d; best = i; }
      });
      to = best;
      items.forEach((n, i) => { n.classList.toggle('drop-before', i === to && to < from); n.classList.toggle('drop-after', i === to && to > from); });
      const sc = document.getElementById('screens');
      if (sc) { if (e.clientY < 90) sc.scrollTop -= 8; else if (e.clientY > root.innerHeight - 120) sc.scrollTop += 8; }
    });
    const up = (e) => {
      if (pid !== e.pointerId) return;
      clearTimeout(timer);
      pid = null;
      if (!active) return;
      active = false;
      sw.classList.remove('lifted');
      sw.style.transform = '';
      items.forEach((n) => n.classList.remove('drop-before', 'drop-after'));
      if (e.type === 'pointerup' && to !== from && to >= 0) { C.moveBlock(doc(), id, to); commit(); }
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
    handle.addEventListener('keydown', (e) => {
      const items2 = C.blocksOf(doc(), doc().blocks[id].pageId);
      const i = items2.findIndex((x) => x.id === id);
      if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); C.moveBlock(doc(), id, i - 1); commit(); }
      if (e.key === 'ArrowDown' && i < items2.length - 1) { e.preventDefault(); C.moveBlock(doc(), id, i + 1); commit(); }
    });
    handle.addEventListener('contextmenu', (e) => e.preventDefault());

    // podrzeni samotneho bloku otevre moznosti (dotyk), pokud se nehybe
    const front = sw.querySelector('.op-front');
    let holdT = null, hx = 0, hy = 0;
    front.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      if (e.target.closest('input, textarea, a, button')) return;
      hx = e.clientX; hy = e.clientY;
      holdT = setTimeout(() => { holdT = null; blockMenu(id); }, 550);
    });
    front.addEventListener('pointermove', (e) => { if (holdT && Math.hypot(e.clientX - hx, e.clientY - hy) > 8) { clearTimeout(holdT); holdT = null; } });
    ['pointerup', 'pointercancel'].forEach((ev) => front.addEventListener(ev, () => { if (holdT) { clearTimeout(holdT); holdT = null; } }));
  }

  /* ---------- Databaze ---------- */
  function renderDatabase(page) {
    const db = C.databaseForPage(doc(), page.id);
    const box = h('<section class="op-db" data-op-current="' + esc(page.id) + '"></section>');
    box.appendChild(crumbs(page));
    const head = h('<div class="op-page-head"></div>');
    const icon = h('<button type="button" class="op-page-icon" aria-label="Změnit ikonu">' + esc(page.icon || '🗂️') + '</button>');
    icon.addEventListener('click', () => iconSheet(page.id));
    head.appendChild(icon);
    const title = h('<textarea class="op-title" rows="1" placeholder="Nová databáze" aria-label="Název databáze" data-op-key="title">' + esc(page.title) + '</textarea>');
    title.addEventListener('input', () => { C.updatePage(doc(), page.id, { title: title.value }); autoGrow(title); void S.save(); });
    head.appendChild(title);
    const more = h('<button type="button" class="op-more" aria-label="Možnosti databáze" aria-haspopup="dialog">⋯</button>');
    more.addEventListener('click', () => dbMenu(page.id, db));
    head.appendChild(more);
    box.appendChild(head);
    setTimeout(() => autoGrow(title), 0);
    if (!db) { box.appendChild(h('<p class="op-muted">Databáze není dostupná.</p>')); return box; }

    const tabs = h('<div class="op-views" role="tablist" aria-label="Zobrazení"></div>');
    db.views.forEach((v) => {
      const t = h('<button type="button" role="tab" class="op-view-tab' + (v.id === db.activeViewId ? ' active' : '') + '" aria-selected="' + (v.id === db.activeViewId) + '" data-op-view="' + esc(v.id) + '"><span aria-hidden="true">' + VIEW_ICON[v.type] + '</span> ' + esc(v.name) + '</button>');
      t.addEventListener('click', () => { db.activeViewId = v.id; db.updatedAt = Date.now(); commit(); });
      tabs.appendChild(t);
    });
    const addV = h('<button type="button" class="op-view-tab add" aria-label="Přidat zobrazení">+</button>');
    addV.addEventListener('click', () => viewTypeSheet(db));
    tabs.appendChild(addV);
    box.appendChild(tabs);

    const view = db.views.find((v) => v.id === db.activeViewId) || db.views[0];
    const tools = h('<div class="op-db-tools"></div>');
    const fCount = view.filters.length, sCount = view.sorts.length;
    tools.appendChild(actionBtn('Filtr' + (fCount ? ' (' + fCount + ')' : ''), 'sm' + (fCount ? ' on' : ''), () => filterSheet(db, view)));
    tools.appendChild(actionBtn('Řazení' + (sCount ? ' (' + sCount + ')' : ''), 'sm' + (sCount ? ' on' : ''), () => sortSheet(db, view)));
    tools.appendChild(actionBtn('Vlastnosti', 'sm', () => propsSheet(db)));
    tools.appendChild(actionBtn('Zobrazení ⋯', 'sm', () => viewMenu(db, view)));
    box.appendChild(tools);

    const rows = C.applyView(doc(), db, view);
    const body = h('<div class="op-db-body" data-op-dbview="' + view.type + '"></div>');
    if (view.type === 'table') body.appendChild(dbTable(db, view, rows));
    else if (view.type === 'board') body.appendChild(dbBoard(db, view, rows));
    else if (view.type === 'calendar') body.appendChild(dbCalendar(db, view, rows));
    else body.appendChild(dbGallery(db, view, rows));
    box.appendChild(body);

    const add = h('<div class="op-addbar"><button type="button" class="op-btn op-add primary" data-op-add-row>+ Nový záznam</button><span class="op-muted">' + rows.length + ' ' + (rows.length === 1 ? 'záznam' : rows.length >= 2 && rows.length <= 4 ? 'záznamy' : 'záznamů') + '</span></div>');
    add.querySelector('button').addEventListener('click', () => newRow(db, view));
    box.appendChild(add);
    return box;
  }

  function dbMenu(pageId, db) {
    const p = doc().pages[pageId];
    menuSheet(p.title || 'Databáze', [
      { icon: '✎', label: 'Přejmenovat', fn: () => renameSheet(pageId) },
      { icon: '☺', label: 'Změnit ikonu', fn: () => iconSheet(pageId) },
      { icon: '⇥', label: 'Přesunout', fn: () => moveSheet(pageId) },
      db ? { icon: '⚙', label: 'Vlastnosti', fn: () => propsSheet(db) } : null,
      { icon: '⧉', label: 'Uložit jako šablonu', fn: () => saveAsTemplate(pageId) },
      { icon: '🗑', label: 'Smazat', danger: true, fn: () => deletePageWithUndo(pageId) },
    ]);
  }

  function newRow(db, view, preset) {
    const row = C.addRow(doc(), db.id, preset || {});
    void S.save();
    openPage(row.id);
    focusAfter = { key: 'title' };
    setTimeout(() => { const t = rootEl && rootEl.querySelector('[data-op-key="title"]'); if (t) t.focus(); }, 60);
  }

  function optionChip(prop, id) {
    const o = prop.options.find((x) => x.id === id);
    if (!o) return '';
    return '<span class="op-opt c-' + esc(o.color) + '">' + esc(o.name) + '</span>';
  }

  function cellHtml(db, row, prop) {
    const v = C.propValue(db, row, prop);
    if (prop.type === 'title') return '<span class="op-row-title">' + esc(row.icon ? row.icon + ' ' : '') + esc(row.title || 'Bez názvu') + '</span>';
    if (prop.type === 'select' || prop.type === 'status') return optionChip(prop, v) || '<span class="op-muted">–</span>';
    if (prop.type === 'multi') return (Array.isArray(v) ? v : []).map((x) => optionChip(prop, x)).join(' ') || '<span class="op-muted">–</span>';
    if (prop.type === 'checkbox') return '<span class="op-check small' + (v ? ' on' : '') + '">' + (v ? '✓' : '') + '</span>';
    if (prop.type === 'date') return v ? esc(fmtDate(v)) : '<span class="op-muted">–</span>';
    if (prop.type === 'url') { const u = C.safeUrl(v); return u ? '<a class="op-cell-link" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(u) || u) + '</a>' : '<span class="op-muted">–</span>'; }
    if (prop.type === 'number') return v === '' || v == null ? '<span class="op-muted">–</span>' : esc(String(v).replace('.', ','));
    return v ? esc(v) : '<span class="op-muted">–</span>';
  }

  function dbTable(db, view, rows) {
    const wrap = h('<div class="op-db-table-wrap"></div>');
    const t = h('<table class="op-db-table"><thead><tr></tr></thead><tbody></tbody></table>');
    const hr = t.querySelector('tr');
    db.properties.forEach((p) => {
      const th = h('<th><button type="button" class="op-col">' + esc(p.name) + ' <small>' + esc(PROP_LABEL[p.type]) + '</small></button></th>');
      th.querySelector('button').addEventListener('click', () => propSheet(db, p.id));
      hr.appendChild(th);
    });
    hr.appendChild(h('<th><button type="button" class="op-col add" aria-label="Přidat vlastnost">+</button></th>'));
    hr.lastElementChild.querySelector('button').addEventListener('click', () => propSheet(db, null));
    const tb = t.querySelector('tbody');
    rows.forEach((r) => {
      const tr = h('<tr class="op-swipe-tr" data-op-row="' + esc(r.id) + '"></tr>');
      db.properties.forEach((p) => {
        const td = h('<td></td>');
        if (p.type === 'title') {
          const b = h('<button type="button" class="op-cell-btn open" data-op-open-row="' + esc(r.id) + '">' + cellHtml(db, r, p) + '</button>');
          b.addEventListener('click', () => openPage(r.id));
          td.appendChild(b);
        } else if (p.type === 'checkbox') {
          const b = h('<button type="button" class="op-cell-btn" aria-label="' + esc(p.name) + '">' + cellHtml(db, r, p) + '</button>');
          b.addEventListener('click', () => { C.setRowValue(doc(), r.id, p.id, !C.propValue(db, r, p)); commit(); });
          td.appendChild(b);
        } else {
          const b = h('<button type="button" class="op-cell-btn">' + cellHtml(db, r, p) + '</button>');
          b.addEventListener('click', () => editCell(db, r, p));
          td.appendChild(b);
        }
        tr.appendChild(td);
      });
      const td = h('<td><button type="button" class="op-more" aria-label="Možnosti záznamu ' + esc(r.title || 'Bez názvu') + '">⋯</button></td>');
      td.querySelector('button').addEventListener('click', () => pageMenu(r.id, true));
      tr.appendChild(td);
      tb.appendChild(tr);
    });
    if (!rows.length) tb.appendChild(h('<tr><td colspan="' + (db.properties.length + 1) + '" class="op-muted op-empty">Zatím žádné záznamy.</td></tr>'));
    wrap.appendChild(t);
    return wrap;
  }

  function editCell(db, row, prop) {
    const v = C.propValue(db, row, prop);
    if (prop.type === 'select' || prop.type === 'status' || prop.type === 'multi') {
      const multi = prop.type === 'multi';
      const sel = new Set(multi ? (Array.isArray(v) ? v : []) : v ? [v] : []);
      const body = h('<div class="op-menu"></div>');
      const draw = () => {
        body.innerHTML = '';
        prop.options.forEach((o) => {
          const b = h('<button type="button" class="op-menu-item' + (sel.has(o.id) ? ' current' : '') + '">' + optionChip(prop, o.id) + (sel.has(o.id) ? '<span class="op-tick">✓</span>' : '') + '</button>');
          b.addEventListener('click', () => {
            if (multi) { if (sel.has(o.id)) sel.delete(o.id); else sel.add(o.id); C.setRowValue(doc(), row.id, prop.id, Array.from(sel)); void S.save(); draw(); }
            else { C.setRowValue(doc(), row.id, prop.id, sel.has(o.id) ? '' : o.id); closeSheet(); commit(); }
          });
          body.appendChild(b);
        });
        const add = h('<button type="button" class="op-menu-item"><span class="op-menu-ico">+</span><span>Nová možnost</span></button>');
        add.addEventListener('click', () => {
          formSheet('Nová možnost', [{ key: 'name', label: 'Název' }], {}, 'Přidat', (val) => {
            if (!val.name.trim()) return 'Zadejte název.';
            const opts = C.clone(prop.options);
            const o = { id: C.newId('op'), name: val.name, color: C.COLORS[opts.length % C.COLORS.length] };
            opts.push(o);
            C.updateProperty(doc(), db.id, prop.id, { options: opts });
            if (multi) { sel.add(o.id); C.setRowValue(doc(), row.id, prop.id, Array.from(sel)); } else C.setRowValue(doc(), row.id, prop.id, o.id);
            void S.save();
            setTimeout(() => { paint(); }, 0);
          });
        });
        body.appendChild(add);
        if (!multi && v) {
          const clr = h('<button type="button" class="op-menu-item"><span class="op-menu-ico">×</span><span>Vymazat</span></button>');
          clr.addEventListener('click', () => { C.setRowValue(doc(), row.id, prop.id, ''); closeSheet(); commit(); });
          body.appendChild(clr);
        }
        if (multi) {
          const done = h('<button type="button" class="op-btn primary op-done">Hotovo</button>');
          done.addEventListener('click', () => { closeSheet(); paint(); });
          body.appendChild(done);
        }
      };
      draw();
      openSheet(prop.name, body);
      return;
    }
    const type = prop.type === 'number' ? 'number' : prop.type === 'date' ? 'date' : prop.type === 'url' ? 'url' : 'text';
    formSheet(prop.name, [{ key: 'v', label: prop.name, type }], { v }, 'Uložit', (val) => {
      let out = val.v;
      if (prop.type === 'number') out = out === '' ? '' : Number(String(out).replace(',', '.'));
      if (prop.type === 'url' && out && !C.safeUrl(out)) return 'Zadejte platnou adresu.';
      if (prop.type === 'url' && out) out = C.safeUrl(out);
      C.setRowValue(doc(), row.id, prop.id, out);
      commit();
    });
  }

  function groupProp(db, view) {
    return db.properties.find((p) => p.id === view.groupBy && (p.type === 'select' || p.type === 'status')) || db.properties.find((p) => p.type === 'status' || p.type === 'select') || null;
  }

  function dbBoard(db, view, rows) {
    const gp = groupProp(db, view);
    const wrap = h('<div class="op-board"></div>');
    if (!gp) {
      wrap.appendChild(h('<p class="op-muted op-empty">Nástěnka potřebuje vlastnost typu Výběr nebo Stav.</p>'));
      wrap.appendChild(actionBtn('+ Přidat vlastnost Stav', 'sm', () => { C.addProperty(doc(), db.id, 'Stav', 'status', [{ name: 'Nezačato' }, { name: 'Probíhá' }, { name: 'Hotovo' }]); commit(); }));
      return wrap;
    }
    const cols = [...gp.options.map((o) => ({ id: o.id, name: o.name, color: o.color })), { id: '', name: 'Bez ' + gp.name.toLowerCase(), color: 'gray' }];
    cols.forEach((c) => {
      const items = rows.filter((r) => (C.propValue(db, r, gp) || '') === c.id || (!c.id && !gp.options.some((o) => o.id === C.propValue(db, r, gp))));
      const col = h('<div class="op-board-col" data-op-col="' + esc(c.id) + '"><div class="op-board-head"><span class="op-opt c-' + esc(c.color) + '">' + esc(c.name) + '</span><span class="op-count">' + items.length + '</span></div><div class="op-board-cards"></div></div>');
      items.forEach((r) => col.querySelector('.op-board-cards').appendChild(recordCard(db, r, gp.id)));
      const add = h('<button type="button" class="op-btn sm op-board-add">+ Nový</button>');
      add.addEventListener('click', () => { const pre = {}; if (c.id) pre[gp.id] = c.id; newRow(db, view, pre); });
      col.appendChild(add);
      wrap.appendChild(col);
    });
    return wrap;
  }

  function recordCard(db, r, skipProp) {
    const card = h('<div class="op-swipe op-card-swipe" data-op-row="' + esc(r.id) + '"><div class="op-actions-layer"><button type="button" class="op-act del">Smazat</button></div><div class="op-front"><button type="button" class="op-record"></button><button type="button" class="op-more" aria-label="Možnosti záznamu ' + esc(r.title || 'Bez názvu') + '">⋯</button></div></div>');
    const inner = card.querySelector('.op-record');
    inner.innerHTML = '<div class="op-record-title">' + esc(r.icon ? r.icon + ' ' : '') + esc(r.title || 'Bez názvu') + '</div>' +
      db.properties.filter((p) => p.type !== 'title' && p.id !== skipProp).slice(0, 3).map((p) => {
        const txt = C.displayValue(db, r, p);
        if (!txt || (p.type === 'checkbox' && !C.propValue(db, r, p))) return '';
        return '<div class="op-record-prop"><small>' + esc(p.name) + '</small> ' + (p.type === 'select' || p.type === 'status' || p.type === 'multi' ? cellHtml(db, r, p) : esc(p.type === 'date' ? fmtDate(txt) : txt)) + '</div>';
      }).join('');
    inner.addEventListener('click', () => openPage(r.id));
    card.querySelector('.op-more').addEventListener('click', () => pageMenu(r.id, true));
    card.querySelector('.op-act.del').addEventListener('click', () => deletePageWithUndo(r.id));
    attachSwipe(card, () => deletePageWithUndo(r.id));
    return card;
  }

  function dateProp(db, view) {
    return db.properties.find((p) => p.id === view.dateProp && p.type === 'date') || db.properties.find((p) => p.type === 'date') || null;
  }

  function dbCalendar(db, view, rows) {
    const dp = dateProp(db, view);
    const wrap = h('<div class="op-cal"></div>');
    if (!dp) {
      wrap.appendChild(h('<p class="op-muted op-empty">Kalendář potřebuje vlastnost typu Datum.</p>'));
      wrap.appendChild(actionBtn('+ Přidat vlastnost Datum', 'sm', () => { C.addProperty(doc(), db.id, 'Datum', 'date'); commit(); }));
      return wrap;
    }
    const key = db.id;
    if (!ui.calMonth[key]) { const d = new Date(); ui.calMonth[key] = { y: d.getFullYear(), m: d.getMonth() }; }
    const { y, m } = ui.calMonth[key];
    const months = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
    const head = h('<div class="op-cal-head"><button type="button" class="op-icon" aria-label="Předchozí měsíc">‹</button><strong>' + months[m] + ' ' + y + '</strong><button type="button" class="op-icon" aria-label="Další měsíc">›</button></div>');
    const [prev, , next] = head.children;
    prev.addEventListener('click', () => { ui.calMonth[key] = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }; paint(); });
    next.addEventListener('click', () => { ui.calMonth[key] = m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }; paint(); });
    wrap.appendChild(head);
    const grid = h('<div class="op-cal-grid"></div>');
    ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].forEach((d) => grid.appendChild(h('<div class="op-cal-dow">' + d + '</div>')));
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const today = localIso();
    for (let i = 0; i < offset; i++) grid.appendChild(h('<div class="op-cal-day empty"></div>'));
    for (let d = 1; d <= days; d++) {
      const iso = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const items = rows.filter((r) => String(C.propValue(db, r, dp) || '').slice(0, 10) === iso);
      const cell = h('<div class="op-cal-day' + (iso === today ? ' today' : '') + '" data-op-day="' + iso + '"><button type="button" class="op-cal-num" aria-label="Nový záznam ' + d + '. ' + (m + 1) + '.">' + d + '</button><div class="op-cal-items"></div></div>');
      cell.querySelector('.op-cal-num').addEventListener('click', () => { const pre = {}; pre[dp.id] = iso; newRow(db, view, pre); });
      items.forEach((r) => {
        const b = h('<button type="button" class="op-cal-item" data-op-open-row="' + esc(r.id) + '">' + esc(r.title || 'Bez názvu') + '</button>');
        b.addEventListener('click', () => openPage(r.id));
        cell.querySelector('.op-cal-items').appendChild(b);
      });
      grid.appendChild(cell);
    }
    wrap.appendChild(grid);
    const undated = rows.filter((r) => !C.propValue(db, r, dp));
    if (undated.length) {
      const u = h('<div class="op-section"><div class="os-micro">BEZ DATA (' + undated.length + ')</div><div class="op-list"></div></div>');
      undated.forEach((r) => u.lastElementChild.appendChild(pageRow(r, 0, false)));
      wrap.appendChild(u);
      bindTree(u);
    }
    return wrap;
  }

  function dbGallery(db, view, rows) {
    const wrap = h('<div class="op-gallery"></div>');
    rows.forEach((r) => {
      const img = C.blocksOf(doc(), r.id).find((b) => b.type === 'image' && b.imageId);
      const card = recordCard(db, r, null);
      card.classList.add('gallery');
      const cover = h('<div class="op-cover">' + (img ? '<img alt="" data-op-img="' + esc(img.imageId) + '">' : '<span>' + esc(r.icon || (r.title || '·').slice(0, 1).toUpperCase()) + '</span>') + '</div>');
      card.querySelector('.op-record').prepend(cover);
      wrap.appendChild(card);
    });
    if (!rows.length) wrap.appendChild(h('<p class="op-muted op-empty">Zatím žádné záznamy.</p>'));
    return wrap;
  }

  function renderRowProps(page) {
    const db = doc().databases[page.databaseId];
    const box = h('<div class="op-row-props"></div>');
    if (!db || db.deletedAt) return box;
    db.properties.filter((p) => p.type !== 'title').forEach((p) => {
      const r = h('<div class="op-row-prop"><span class="op-row-prop-name">' + esc(p.name) + '</span></div>');
      const b = h('<button type="button" class="op-cell-btn" data-op-prop="' + esc(p.id) + '">' + cellHtml(db, page, p) + '</button>');
      b.addEventListener('click', () => { if (p.type === 'checkbox') { C.setRowValue(doc(), page.id, p.id, !C.propValue(db, page, p)); commit(); } else editCell(db, page, p); });
      r.appendChild(b);
      box.appendChild(r);
    });
    const add = h('<button type="button" class="op-btn sm">+ Vlastnost</button>');
    add.addEventListener('click', () => propSheet(db, null));
    box.appendChild(add);
    return box;
  }

  /* ---------- Vlastnosti, razeni, filtry, zobrazeni ---------- */
  function propsSheet(db) {
    const body = h('<div class="op-menu"></div>');
    db.properties.forEach((p) => {
      const b = h('<button type="button" class="op-menu-item"><span class="op-menu-ico">⚙</span><span>' + esc(p.name) + '</span><small class="op-muted">' + esc(PROP_LABEL[p.type]) + '</small></button>');
      b.addEventListener('click', () => propSheet(db, p.id));
      body.appendChild(b);
    });
    const add = h('<button type="button" class="op-menu-item"><span class="op-menu-ico">+</span><span>Přidat vlastnost</span></button>');
    add.addEventListener('click', () => propSheet(db, null));
    body.appendChild(add);
    openSheet('Vlastnosti', body);
  }

  function propSheet(db, propId) {
    const p = propId ? db.properties.find((x) => x.id === propId) : null;
    const types = C.PROP_TYPES.filter((t) => t !== 'title').map((t) => ({ value: t, label: PROP_LABEL[t] }));
    const fields = [{ key: 'name', label: 'Název' }];
    if (!p || p.type !== 'title') fields.push({ key: 'type', label: 'Typ', type: 'select', options: types });
    if (!p || ['select', 'status', 'multi'].includes(p.type)) fields.push({ key: 'options', label: 'Možnosti (oddělte čárkou)', placeholder: 'např. Nízká, Střední, Vysoká' });
    const values = p ? { name: p.name, type: p.type, options: p.options.map((o) => o.name).join(', ') } : { name: '', type: 'text', options: '' };
    const panel = formSheet(p ? 'Vlastnost' : 'Nová vlastnost', fields, values, 'Uložit', (v) => {
      if (!v.name.trim()) return 'Zadejte název.';
      const parseOpts = (s, old) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean).map((name, i) => {
        const ex = (old || []).find((o) => o.name === name);
        return ex || { id: C.newId('op'), name, color: C.COLORS[i % C.COLORS.length] };
      });
      if (p) {
        const patch = { name: v.name };
        if (p.type !== 'title' && v.type) patch.type = v.type;
        const t = patch.type || p.type;
        if (['select', 'status', 'multi'].includes(t) && 'options' in v) patch.options = parseOpts(v.options, p.options);
        C.updateProperty(doc(), db.id, p.id, patch);
      } else {
        const np = C.addProperty(doc(), db.id, v.name, v.type, []);
        if (['select', 'status', 'multi'].includes(v.type)) C.updateProperty(doc(), db.id, np.id, { options: parseOpts(v.options, []) });
      }
      commit();
    });
    if (p && p.type !== 'title') {
      const del = h('<button type="button" class="op-btn danger op-prop-del">Smazat vlastnost</button>');
      del.addEventListener('click', () => {
        closeSheet(true);
        const snap = C.deleteProperty(doc(), db.id, p.id);
        commit();
        toast('Vlastnost smazána', () => { C.restoreProperty(doc(), snap); commit(); });
      });
      panel.appendChild(del);
    }
  }

  function sortSheet(db, view) {
    const body = h('<div class="op-form"><div class="op-sorts"></div></div>');
    const box = body.querySelector('.op-sorts');
    const draw = () => {
      box.innerHTML = '';
      view.sorts.forEach((s, i) => {
        const r = h('<div class="op-rule"><select class="op-input" aria-label="Řadit podle">' + db.properties.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === s.propId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>' +
          '<select class="op-input" aria-label="Směr"><option value="asc">Vzestupně</option><option value="desc">Sestupně</option></select><button type="button" class="op-icon" aria-label="Odebrat řazení">×</button></div>');
        const [ps, ds] = r.querySelectorAll('select');
        ds.value = s.dir;
        ps.addEventListener('change', () => { view.sorts[i].propId = ps.value; save(); });
        ds.addEventListener('change', () => { view.sorts[i].dir = ds.value; save(); });
        r.querySelector('button').addEventListener('click', () => { view.sorts.splice(i, 1); save(); draw(); });
        box.appendChild(r);
      });
      if (!view.sorts.length) box.appendChild(h('<p class="op-muted">Bez řazení, záznamy jsou v pořadí vytvoření.</p>'));
    };
    const save = () => { C.updateView(doc(), db.id, view.id, { sorts: view.sorts }); void S.save(); paint(); };
    draw();
    const add = h('<button type="button" class="op-btn">+ Přidat řazení</button>');
    add.addEventListener('click', () => { view.sorts.push({ propId: db.properties[0].id, dir: 'asc' }); save(); draw(); });
    body.appendChild(add);
    openSheet('Řazení', body);
  }

  function opsFor(prop) {
    if (!prop) return ['contains'];
    if (prop.type === 'number') return ['eq', 'neq', 'gt', 'lt', 'empty', 'notempty'];
    if (prop.type === 'date') return ['eq', 'before', 'after', 'empty', 'notempty'];
    if (prop.type === 'checkbox') return ['checked', 'unchecked'];
    if (prop.type === 'select' || prop.type === 'status' || prop.type === 'multi') return ['eq', 'neq', 'empty', 'notempty'];
    return ['contains', 'eq', 'neq', 'empty', 'notempty'];
  }

  function filterSheet(db, view) {
    const body = h('<div class="op-form"><div class="op-filters"></div></div>');
    const box = body.querySelector('.op-filters');
    const save = () => { C.updateView(doc(), db.id, view.id, { filters: view.filters }); void S.save(); paint(); };
    const draw = () => {
      box.innerHTML = '';
      view.filters.forEach((f, i) => {
        const prop = db.properties.find((p) => p.id === f.propId) || db.properties[0];
        const r = h('<div class="op-rule filter"><select class="op-input" aria-label="Vlastnost">' + db.properties.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === f.propId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>' +
          '<select class="op-input" aria-label="Podmínka">' + opsFor(prop).map((o) => '<option value="' + o + '"' + (o === f.op ? ' selected' : '') + '>' + OP_LABEL[o] + '</option>').join('') + '</select>' +
          '<span class="op-rule-val"></span><button type="button" class="op-icon" aria-label="Odebrat filtr">×</button></div>');
        const [ps, os] = r.querySelectorAll('select');
        const slot = r.querySelector('.op-rule-val');
        if (!['empty', 'notempty', 'checked', 'unchecked'].includes(f.op)) {
          let inp;
          if (prop.type === 'select' || prop.type === 'status' || prop.type === 'multi') inp = h('<select class="op-input" aria-label="Hodnota"><option value="">Vyberte</option>' + prop.options.map((o) => '<option value="' + esc(o.id) + '"' + (o.id === f.value ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('') + '</select>');
          else inp = h('<input class="op-input" type="' + (prop.type === 'date' ? 'date' : prop.type === 'number' ? 'number' : 'text') + '" aria-label="Hodnota" value="' + esc(f.value) + '">');
          inp.addEventListener('change', () => { f.value = inp.value; save(); });
          slot.appendChild(inp);
        }
        ps.addEventListener('change', () => { f.propId = ps.value; const np = db.properties.find((p) => p.id === f.propId); f.op = opsFor(np)[0]; f.value = ''; save(); draw(); });
        os.addEventListener('change', () => { f.op = os.value; save(); draw(); });
        r.querySelector('button').addEventListener('click', () => { view.filters.splice(i, 1); save(); draw(); });
        box.appendChild(r);
      });
      if (!view.filters.length) box.appendChild(h('<p class="op-muted">Bez filtru, zobrazují se všechny záznamy.</p>'));
    };
    draw();
    const add = h('<button type="button" class="op-btn">+ Přidat filtr</button>');
    add.addEventListener('click', () => { const p = db.properties[0]; view.filters.push({ propId: p.id, op: opsFor(p)[0], value: '' }); save(); draw(); });
    body.appendChild(add);
    openSheet('Filtr', body);
  }

  function viewTypeSheet(db) {
    menuSheet('Nové zobrazení', C.VIEW_TYPES.map((t) => ({ icon: VIEW_ICON[t], label: VIEW_LABEL[t], fn: () => { C.addView(doc(), db.id, t); commit(); } })));
  }

  function viewMenu(db, view) {
    menuSheet('Zobrazení ' + view.name, [
      { icon: '✎', label: 'Přejmenovat zobrazení', fn: () => formSheet('Přejmenovat zobrazení', [{ key: 'name', label: 'Název' }], { name: view.name }, 'Uložit', (v) => { C.updateView(doc(), db.id, view.id, { name: v.name }); commit(); }) },
      { icon: '⇄', label: 'Změnit typ zobrazení', fn: () => menuSheet('Typ zobrazení', C.VIEW_TYPES.map((t) => ({ icon: VIEW_ICON[t], label: VIEW_LABEL[t], fn: () => { C.updateView(doc(), db.id, view.id, { type: t }); commit(); } }))) },
      view.type === 'board' ? { icon: '▥', label: 'Seskupit podle', fn: () => pickPropSheet(db, view, 'groupBy', (p) => p.type === 'select' || p.type === 'status') } : null,
      view.type === 'calendar' ? { icon: '📅', label: 'Datum podle', fn: () => pickPropSheet(db, view, 'dateProp', (p) => p.type === 'date') } : null,
      db.views.length > 1 ? { icon: '🗑', label: 'Smazat zobrazení', danger: true, fn: () => { const snap = C.deleteView(doc(), db.id, view.id); commit(); toast('Zobrazení smazáno', () => { C.restoreView(doc(), snap); commit(); }); } } : null,
    ]);
  }

  function pickPropSheet(db, view, key, pred) {
    const opts = db.properties.filter(pred);
    menuSheet(key === 'groupBy' ? 'Seskupit podle' : 'Datum podle', opts.map((p) => ({ icon: '•', label: p.name, fn: () => { const patch = {}; patch[key] = p.id; C.updateView(doc(), db.id, view.id, patch); commit(); } })));
  }

  /* ---------- Start ---------- */
  install();
  S.load().then(() => {
    ready = true;
    ui.stack = ui.stack.filter((x) => { const p = C.getPage(doc(), x); return p && C.isVisible(doc(), p); });
    schedule();
  });
  document.addEventListener('kcal-data', () => { if (ui.open) fillLive(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void S.flush(); });
  root.OS2027Pages = { open: openHome, openPage, get doc() { return doc(); } };
})(window);
