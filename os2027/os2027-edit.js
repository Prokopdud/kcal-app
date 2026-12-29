/* Upravy gesty: prejeti radku, spodni panel pro upravu a sprava widgetu na Prehledu */
(function (root) {
  const C = root.OS2027EditCore;
  const data = () => root.OS2027Data;
  const S = () => data().state;
  const src = () => ({ exams: data().EXAM_SCHEDULE, pages: data().EXISTING_PAGES });
  let ui = {};
  let screen = null;
  const mem = { areasOpen: false, archiveOpen: false };

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function reduced() { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function commit() { data().save(); root.OS2027.render(); }
  function btn(label, cls, attrs) { return h('<button type="button" class="oe-btn ' + (cls || '') + '" ' + (attrs || '') + '>' + label + '</button>'); }
  function on(el, fn) { el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(e); }); return el; }

  /* ---------- Vrstva nad aplikaci ---------- */
  const VARS = ['--os-bg', '--os-card', '--os-card-elev', '--os-glass-blur', '--os-border', '--os-border-strong', '--os-text', '--os-muted', '--os-accent', '--os-accent-2', '--os-accent-soft', '--os-accent-text', '--os-shadow', '--os-radius', '--os-font'];
  function host() {
    let el = document.getElementById('oe-host');
    if (!el) { el = document.createElement('div'); el.id = 'oe-host'; el.className = 'oe-host'; document.body.appendChild(el); }
    const scr = document.getElementById('screen-os2027');
    if (scr) {
      const cs = getComputedStyle(scr);
      VARS.forEach((v) => el.style.setProperty(v, cs.getPropertyValue(v)));
      el.dataset.theme = S().theme || 'aurora';
    }
    return el;
  }

  let toastTimer = null;
  function toast(msg, undo) {
    const hs = host();
    const old = hs.querySelector('.oe-toast');
    if (old) old.remove();
    clearTimeout(toastTimer);
    const t = h('<div class="oe-toast" role="status" aria-live="polite"><span>' + esc(msg) + '</span></div>');
    if (undo) t.appendChild(on(btn('Vrátit zpět', 'oe-undo'), () => { t.remove(); undo(S()); commit(); }));
    hs.appendChild(t);
    toastTimer = setTimeout(() => t.remove(), undo ? 6500 : 2600);
  }

  let sheet = null;
  function closeSheet() {
    if (!sheet) return;
    const s = sheet;
    sheet = null;
    document.removeEventListener('keydown', s.key, true);
    s.el.classList.add('closing');
    setTimeout(() => s.el.remove(), reduced() ? 0 : 180);
    if (s.prev && s.prev.isConnected) s.prev.focus({ preventScroll: true });
  }
  function openSheet(title, body, opts) {
    closeSheet();
    closeOpen();
    const el = h('<div class="oe-sheet-back"><div class="oe-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="oe-grab" aria-hidden="true"></div><div class="oe-sheet-head"><h3>' + esc(title) + '</h3></div></div></div>');
    const panel = el.firstElementChild;
    panel.querySelector('.oe-sheet-head').appendChild(on(btn('×', 'oe-icon', 'aria-label="Zavřít"'), closeSheet));
    panel.appendChild(body);
    el.addEventListener('click', (e) => { if (e.target === el) closeSheet(); });
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); }
      if (e.key === 'Tab') {
        const f = Array.from(panel.querySelectorAll('button, input, select, textarea')).filter((x) => !x.disabled);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', key, true);
    sheet = { el, key, prev: document.activeElement };
    host().appendChild(el);
    const target = (opts && opts.focus && panel.querySelector(opts.focus)) || panel.querySelector('.oe-sheet-head button');
    if (target) target.focus({ preventScroll: true });
    return panel;
  }

  function fieldHtml(f, v) {
    const id = 'oe-f-' + f.key;
    const val = v == null ? '' : v;
    if (f.type === 'bool') return '<label class="oe-check"><input type="checkbox" name="' + f.key + '"' + (val ? ' checked' : '') + '><span>' + esc(f.label) + '</span></label>';
    let input;
    if (f.type === 'select') {
      input = '<select class="os-input" id="' + id + '" name="' + f.key + '">' + f.options.map((o) => {
        const [ov, ol] = Array.isArray(o) ? o : [o, o];
        return '<option value="' + esc(ov) + '"' + (String(ov) === String(val) ? ' selected' : '') + '>' + esc(ol) + '</option>';
      }).join('') + '</select>';
    } else if (f.type === 'textarea') {
      input = '<textarea class="os-textarea" rows="4" id="' + id + '" name="' + f.key + '">' + esc(val) + '</textarea>';
    } else {
      const type = f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'url' ? 'url' : 'text';
      const mode = f.type === 'number' ? ' inputmode="decimal"' : '';
      input = '<input class="os-input" type="' + type + '"' + mode + ' id="' + id + '" name="' + f.key + '" value="' + esc(val) + '"' + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + ' autocomplete="off">';
    }
    return '<div class="oe-field' + (f.type === 'number' ? ' half' : '') + '"><label for="' + id + '">' + esc(f.label) + '</label>' + input + '</div>';
  }
  function openForm(title, fields, values, submit, extra) {
    const form = h('<form class="oe-form" novalidate><div class="oe-fields">' + fields.map((f) => fieldHtml(f, values[f.key])).join('') + '</div>' +
      '<p class="oe-error" role="alert" hidden></p><div class="oe-form-actions"><button type="submit" class="oe-btn primary">Uložit</button></div></form>');
    if (extra) form.querySelector('.oe-form-actions').prepend(extra);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = {};
      fields.forEach((f) => { const i = form.elements[f.key]; raw[f.key] = f.type === 'bool' ? i.checked : i.value; });
      const res = submit(raw);
      if (res && res.ok === false) {
        const err = form.querySelector('.oe-error');
        err.textContent = res.error; err.hidden = false;
        return;
      }
      closeSheet();
      commit();
    });
    const coarse = root.matchMedia && root.matchMedia('(pointer: coarse)').matches;
    openSheet(title, form, { focus: coarse ? null : 'input, select, textarea' });
  }

  function editItem(kind, id, ctx, after) {
    const def = C.LISTS[kind];
    const st = S();
    const values = C.formValues(st, kind, id, ctx, src());
    if (!id && after && after.preset) Object.assign(values, after.preset);
    const del = id ? on(btn('Smazat', 'danger'), () => { closeSheet(); removeItem(kind, id, ctx); }) : null;
    openForm(id ? 'Upravit: ' + def.title : def.addTitle, def.fields(st), values, (raw) => {
      const cur = S();
      const res = C.saveItem(cur, kind, id, raw, ctx, src());
      if (res.ok) {
        if (kind === 'reviews') ui.reviewDraft = null;
        if (kind === 'habits' && raw.paused) ui.showPaused = true;
        if (!id && after && after.done) after.done(cur, res.id);
      }
      return res;
    }, del);
  }

  function removeItem(kind, id, ctx) {
    const res = C.deleteItem(S(), kind, id, ctx, src());
    if (!res.ok) { toast(res.error); root.OS2027.render(); return; }
    if (kind === 'reviews') ui.reviewDraft = null;
    commit();
    toast((kind === 'habits' ? 'Návyk smazán, historie zůstala: ' : 'Smazáno: ') + res.label, res.undo);
  }
  function pauseHabit(id) {
    const p = C.togglePause(S(), id);
    if (p == null) return;
    if (p) ui.showPaused = true;
    commit();
    toast(p ? 'Návyk pozastaven' : 'Návyk obnoven', (cur) => { const x = (cur.habits || []).find((y) => y.id === id); if (x) x.paused = !p; });
  }

  /* ---------- Radek s gestem ---------- */
  const rows = new Map();
  let openRow = null;
  function closeOpen() { if (openRow) settle(openRow, 0); }
  function place(r, x) {
    r.x = x;
    r.front.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : '';
    r.layer.classList.toggle('oe-on', x !== 0);
    r.layer.classList.toggle('oe-left', x < 0);
    r.layer.classList.toggle('oe-right', x > 0);
    r.layer.classList.toggle('oe-full', x < 0 && C.swipeOutcome(x, r.width(), r.leftW, r.rightW, 0) === 'delete');
    r.front.classList.toggle('oe-moved', x !== 0);
    r.layer.style.setProperty('--oe-x', Math.abs(x) + 'px');
    if (r.isTr && x !== 0) positionTr(r);
  }
  function settle(r, x) {
    r.front.classList.remove('oe-dragging');
    place(r, x);
    if (x) { if (openRow && openRow !== r) settle(openRow, 0); openRow = r; }
    else if (openRow === r) openRow = null;
    r.layer.querySelectorAll('button').forEach((b) => { b.tabIndex = x ? 0 : -1; });
  }
  function positionTr(r) {
    const top = r.front.getBoundingClientRect().top - r.box.getBoundingClientRect().top;
    r.layer.style.top = top + 'px';
    r.layer.style.height = r.front.offsetHeight + 'px';
  }

  function attach(el, kind, id, ctx, opts) {
    opts = opts || {};
    const def = C.LISTS[kind];
    const item = C.find(S(), kind, id, ctx, src());
    if (!item || el.dataset.oeRow) return null;
    el.dataset.oeRow = kind;
    el.dataset.oeId = id;
    const name = String(item[def.nameKey] || def.title);
    const isTr = el.tagName === 'TR';
    const layer = h('<div class="oe-actions"><div class="oe-act-right"></div><div class="oe-act-left"></div></div>');
    const right = layer.firstElementChild, left = layer.lastElementChild;
    const r = { el, kind, id, ctx, isTr, layer, x: 0, name, group: opts.group || kind + ':' + (ctx || '') };
    right.appendChild(on(btn('Upravit', 'oe-act edit'), () => { settle(r, 0); editItem(kind, id, ctx); }));
    if (kind === 'habits') right.appendChild(on(btn(item.paused ? 'Obnovit' : 'Pozastavit', 'oe-act pause'), () => pauseHabit(id)));
    left.appendChild(on(btn('Smazat', 'oe-act del'), () => animateDelete(r)));
    layer.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; });
    r.leftW = 96;
    r.rightW = kind === 'habits' ? 192 : 96;

    const more = on(btn('⋯', 'oe-more', 'aria-haspopup="dialog" aria-label="Možnosti: ' + esc(name) + '"'), () => openMenu(r));
    const handle = ui.editMode && !def.noReorder ? btn('⠿', 'oe-handle', 'aria-label="Přesunout: ' + esc(name) + '"') : null;

    if (isTr) {
      const table = el.closest('table');
      let box = table.parentElement;
      if (!box.classList.contains('oe-table-box')) {
        box = document.createElement('div');
        box.className = 'oe-table-box';
        table.parentNode.insertBefore(box, table);
        box.appendChild(table);
      }
      box.appendChild(layer);
      r.box = box;
      r.front = el;
      el.classList.add('oe-front');
      const td = el.firstElementChild;
      const inner = document.createElement('div');
      inner.className = 'oe-td';
      const txt = document.createElement('div');
      txt.className = 'oe-td-text';
      while (td.firstChild) txt.appendChild(td.firstChild);
      if (handle) inner.appendChild(handle);
      inner.appendChild(more);
      inner.appendChild(txt);
      td.appendChild(inner);
      r.item = el;
    } else {
      const box = document.createElement('div');
      box.className = 'oe-swipe';
      const front = document.createElement('div');
      front.className = 'oe-front';
      el.parentNode.insertBefore(box, el);
      box.appendChild(layer);
      box.appendChild(front);
      if (handle) front.appendChild(handle);
      front.appendChild(el);
      front.appendChild(more);
      r.box = box;
      r.front = front;
      r.item = box;
    }
    r.width = () => r.box.clientWidth || 320;
    if (handle) dragHandle(handle, r.item, () => groupRows(r).map((x) => x.item), (to) => reorderRow(r, to));
    rows.set(r.front, r);
    return r;
  }
  function groupRows(r) { return Array.from(rows.values()).filter((x) => x.group === r.group && x.item.isConnected); }
  function reorderRow(r, to) {
    const subset = groupRows(r).map((x) => x.id);
    if (C.reorderItem(S(), r.kind, r.id, to, subset, r.ctx, src())) commit();
  }
  function animateDelete(r) {
    if (r.kind === 'areas' && (S().areas || []).length <= 1) { settle(r, 0); removeItem(r.kind, r.id, r.ctx); return; }
    if (reduced()) { removeItem(r.kind, r.id, r.ctx); return; }
    r.front.classList.remove('oe-dragging');
    place(r, -r.width());
    setTimeout(() => removeItem(r.kind, r.id, r.ctx), 170);
  }

  function openMenu(r) {
    const def = C.LISTS[r.kind];
    const body = h('<div class="oe-menu"></div>');
    const add = (label, cls, fn, disabled) => {
      const b = on(btn(label, 'oe-menu-item ' + (cls || '')), () => { closeSheet(); fn(); });
      if (disabled) b.disabled = true;
      body.appendChild(b);
    };
    add('Upravit', '', () => editItem(r.kind, r.id, r.ctx));
    if (r.kind === 'habits') {
      const hb = C.find(S(), 'habits', r.id);
      add(hb && hb.paused ? 'Obnovit' : 'Pozastavit', '', () => pauseHabit(r.id));
    }
    if (!def.noReorder) {
      const gr = groupRows(r);
      const i = gr.indexOf(r);
      if (gr.length > 1) {
        add('Posunout nahoru', '', () => reorderRow(r, i - 1), i <= 0);
        add('Posunout dolů', '', () => reorderRow(r, i + 1), i >= gr.length - 1);
      }
    }
    add('Smazat', 'danger', () => removeItem(r.kind, r.id, r.ctx));
    openSheet(r.name, body, { focus: '.oe-menu-item' });
  }

  /* Dotykova gesta */
  let g = null;
  let swallowUntil = 0;
  function rowFrom(t) {
    if (!t || !t.closest) return null;
    const f = t.closest('.oe-front');
    return f ? rows.get(f) || null : null;
  }
  function start(target, x, y, type) {
    if (g) end(true);
    const r = rowFrom(target);
    if (openRow && openRow !== r && !(target.closest && target.closest('.oe-actions'))) closeOpen();
    if (!r) return;
    if (target.closest('input, select, textarea, .oe-handle')) return;
    g = { r, x0: x, y0: y, base: r.x, axis: null, type, lastX: x, lastT: performance.now(), v: 0 };
    g.timer = setTimeout(() => {
      if (!g || g.axis) return;
      const rr = g.r;
      g = null;
      swallowUntil = performance.now() + 900;
      if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_e) {} }
      openMenu(rr);
    }, 520);
  }
  function move(x, y, e) {
    if (!g) return;
    const dx = x - g.x0, dy = y - g.y0;
    if (!g.axis) {
      g.axis = C.gestureAxis(dx, dy);
      if (!g.axis) return;
      clearTimeout(g.timer);
      if (g.axis === 'y') { g = null; return; }
      g.r.front.classList.add('oe-dragging');
      if (openRow && openRow !== g.r) closeOpen();
    }
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - g.lastT);
    g.v = 0.6 * g.v + 0.4 * ((x - g.lastX) / dt);
    g.lastX = x; g.lastT = now;
    place(g.r, C.swipeOffset(g.base + dx, g.r.width(), g.r.rightW));
  }
  function end(cancel) {
    if (!g) return;
    const s = g;
    g = null;
    clearTimeout(s.timer);
    if (s.axis !== 'x') return;
    swallowUntil = performance.now() + 400;
    const r = s.r;
    if (cancel) { settle(r, 0); return; }
    const o = C.swipeOutcome(r.x, r.width(), r.leftW, r.rightW, s.v);
    if (o === 'delete') animateDelete(r);
    else if (o === 'open-left') settle(r, -r.leftW);
    else if (o === 'open-right') settle(r, r.rightW);
    else settle(r, 0);
  }

  function bindGlobal(el) {
    if (el.dataset.oeBound) return;
    el.dataset.oeBound = '1';
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { end(true); return; }
      const t = e.touches[0];
      start(e.target, t.clientX, t.clientY, 'touch');
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (!g || g.type !== 'touch') return;
      const t = e.touches[0];
      if (t) move(t.clientX, t.clientY, e);
    }, { passive: false });
    el.addEventListener('touchend', (e) => {
      if (g && g.type === 'touch') {
        const swiped = g.axis === 'x';
        end(false);
        if (swiped && e.cancelable) e.preventDefault();
      } else if (performance.now() < swallowUntil && e.cancelable) e.preventDefault();
    }, { passive: false });
    el.addEventListener('touchcancel', () => end(true));
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      start(e.target, e.clientX, e.clientY, 'mouse');
    });
    document.addEventListener('pointermove', (e) => { if (g && g.type === 'mouse') move(e.clientX, e.clientY, e); });
    document.addEventListener('pointerup', () => { if (g && g.type === 'mouse') end(false); });
    el.addEventListener('contextmenu', (e) => {
      const r = rowFrom(e.target);
      if (!r || e.target.closest('input, textarea')) return;
      e.preventDefault();
      if (g) { clearTimeout(g.timer); g = null; }
      if (!sheet) openMenu(r);
    });
    el.addEventListener('dragstart', (e) => { if (rowFrom(e.target)) e.preventDefault(); });
    document.addEventListener('click', (e) => {
      if (performance.now() < swallowUntil && rowFrom(e.target)) {
        swallowUntil = 0;
        e.preventDefault(); e.stopPropagation();
        return;
      }
      const r = rowFrom(e.target);
      if (r && r.x !== 0) { e.preventDefault(); e.stopPropagation(); settle(r, 0); }
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openRow) closeOpen();
      const r = rowFrom(e.target);
      if (r && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); openMenu(r); }
    });
  }

  /* ---------- Pretahovani poradi ---------- */
  function dragHandle(handle, item, siblings, drop) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      e.stopPropagation();
      const list = siblings();
      const from = list.indexOf(item);
      if (from < 0) return;
      const scroller = document.getElementById('screens');
      const s0 = scroller ? scroller.scrollTop : 0;
      const x0 = e.clientX, y0 = e.clientY;
      const b0 = item.getBoundingClientRect();
      let to = from, px = x0, py = y0, raf = 0;
      item.classList.add('oe-lifted');
      try { handle.setPointerCapture(e.pointerId); } catch (_e) {}
      const update = () => {
        const ds = scroller ? scroller.scrollTop - s0 : 0;
        item.style.transform = 'translate3d(' + (px - x0) + 'px,' + (py - y0 + ds) + 'px,0) scale(1.02)';
        let best = from, bd = Infinity;
        list.forEach((n, i) => {
          const b = n === item ? { left: b0.left, top: b0.top - ds, width: b0.width, height: b0.height } : n.getBoundingClientRect();
          const inside = px >= b.left && px <= b.left + b.width && py >= b.top && py <= b.top + b.height;
          const d = inside ? -1 : Math.hypot(px - (b.left + b.width / 2), py - (b.top + b.height / 2));
          if (d < bd) { bd = d; best = i; }
        });
        to = best;
        list.forEach((n, i) => {
          n.classList.toggle('oe-drop-before', i === to && to < from);
          n.classList.toggle('oe-drop-after', i === to && to > from);
        });
      };
      const tick = () => {
        if (scroller) {
          const edge = 80;
          if (py < edge && py < y0 - 10) { scroller.scrollTop -= 10; update(); }
          else if (py > root.innerHeight - edge - 40 && py > y0 + 10) { scroller.scrollTop += 10; update(); }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      const mv = (ev) => { px = ev.clientX; py = ev.clientY; update(); };
      const up = (ev) => {
        cancelAnimationFrame(raf);
        handle.removeEventListener('pointermove', mv);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        item.classList.remove('oe-lifted');
        item.style.transform = '';
        list.forEach((n) => n.classList.remove('oe-drop-before', 'oe-drop-after'));
        if (ev.type === 'pointerup' && to !== from) setTimeout(() => drop(to), 0);
      };
      handle.addEventListener('pointermove', mv);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    handle.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    handle.addEventListener('touchmove', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });
    handle.addEventListener('touchend', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });
    handle.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    handle.addEventListener('keydown', (e) => {
      const list = siblings();
      const i = list.indexOf(item);
      if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); drop(i - 1); }
      if (e.key === 'ArrowDown' && i < list.length - 1) { e.preventDefault(); drop(i + 1); }
    });
  }

  /* ---------- Tlacitko Pridat ---------- */
  function addButton(kind, ctx, after) {
    const def = C.LISTS[kind];
    return on(btn('+ Přidat', 'oe-add', 'data-oe-add="' + kind + '" aria-label="Přidat: ' + esc(def.title) + '"'), () => editItem(kind, null, ctx, after));
  }
  function addBar(kind, ctx, after) {
    const bar = h('<div class="oe-addbar"></div>');
    bar.appendChild(addButton(kind, ctx, after));
    return bar;
  }
  function replaceForm(sel, node) {
    const inp = screen.querySelector(sel);
    if (!inp) return false;
    inp.parentElement.replaceWith(node);
    return true;
  }

  /* ---------- Vlastni bloky ---------- */
  function isOwnBlock(st, id) { return id === 'daily' || id === 'reading' || (st.customWidgets || []).some((w) => w.id === id); }
  function renderOwnBlock(st, id, ctrl) {
    const today = C.localIso();
    if (id === 'daily') {
      const list = st.dailyGoals || [];
      const done = list.filter((x) => x.doneDate === today).length;
      return '<div class="os-card os-span-6">' + ctrl + '<div class="os-card-head"><div><span class="os-micro">KAŽDÝ DEN</span><h3 class="os-h2">DENNÍ A KREATIVNÍ CÍLE</h3></div><span class="os-badge">' + done + ' / ' + list.length + '</span></div>' +
        '<div class="oe-list" data-oe-list="dailyGoals">' + (list.map((x) => {
          const d = x.doneDate === today;
          return '<div class="os-check-row ' + (d ? 'done' : '') + '" data-oe-daily="' + esc(x.id) + '" role="checkbox" tabindex="0" aria-checked="' + d + '"><div class="oe-rowmain"><span class="os-circle">' + (d ? '✓' : '') + '</span><div><div class="oe-title">' + esc(x.title) + '</div><div class="os-meta">' + esc(x.category) + (x.note ? ' · ' + esc(x.note) : '') + '</div></div></div></div>';
        }).join('') || '<p class="os-meta">Přidejte si malý cíl na každý den, třeba běh, malování nebo psaní.</p>') + '</div></div>';
    }
    if (id === 'reading') {
      const list = st.readingItems || [];
      return '<div class="os-card os-span-6">' + ctrl + '<div class="os-card-head"><div><span class="os-micro">KNIHOVNA</span><h3 class="os-h2">ČTENÍ</h3></div><span class="os-badge">' + list.length + '</span></div>' +
        '<div class="oe-list" data-oe-list="readingItems">' + (list.map((x) => {
          const p = Math.min(100, Math.round((x.current / Math.max(1, x.total)) * 100));
          return '<div class="os-goal-item" data-oe-read="' + esc(x.id) + '"><div class="oe-split"><div><div class="oe-title">' + esc(x.title) + '</div><div class="os-meta">' + (x.author ? esc(x.author) + ' · ' : '') + esc(x.current) + ' / ' + esc(x.total) + ' ' + esc(x.unit) + '</div></div>' +
            '<button type="button" class="os-btn sm primary" data-oe-read-step="' + esc(x.id) + '">+' + esc(x.step || 10) + '</button></div><div class="os-goal-track"><div class="os-goal-fill" style="width:' + p + '%"></div></div></div>';
        }).join('') || '<p class="os-meta">Přidejte si knihu nebo text, který právě čtete.</p>') + '</div></div>';
    }
    const w = st.customWidgets.find((x) => x.id === id);
    const head = '<div class="os-card-head"><div><span class="os-micro">VLASTNÍ WIDGET</span><h3 class="os-h2">' + esc(w.title) + '</h3></div><button type="button" class="oe-btn oe-more" data-oe-cw="' + esc(w.id) + '" aria-label="Upravit widget ' + esc(w.title) + '">⋯</button></div>';
    if (w.kind === 'counter') {
      const p = Math.min(100, Math.round((w.value / Math.max(0.1, w.target)) * 100));
      return '<div class="os-card os-span-6">' + ctrl + head + '<div class="os-big-num">' + esc(w.value) + ' / ' + esc(w.target) + ' <span class="os-meta">' + esc(w.unit) + '</span></div><div class="os-goal-track" style="margin:10px 0"><div class="os-goal-fill" style="width:' + p + '%"></div></div>' +
        '<div class="os-row"><button type="button" class="oe-btn" data-oe-cw-step="' + esc(w.id) + ':-1">−' + esc(w.step) + '</button><button type="button" class="oe-btn primary" data-oe-cw-step="' + esc(w.id) + ':1">+' + esc(w.step) + '</button></div></div>';
    }
    return '<div class="os-card os-span-6">' + ctrl + head + '<p class="oe-note">' + esc(w.text || 'Zatím bez textu.') + '</p></div>';
  }
  function customForm(id, kind) {
    const w = id ? (S().customWidgets || []).find((x) => x.id === id) : null;
    const k = w ? w.kind : kind;
    const fields = [{ key: 'title', label: 'Název', type: 'text' }].concat(k === 'counter' ? [
      { key: 'value', label: 'Aktuálně', type: 'number' }, { key: 'target', label: 'Cíl', type: 'number' },
      { key: 'step', label: 'Krok', type: 'number' }, { key: 'unit', label: 'Jednotka', type: 'text' },
    ] : [{ key: 'text', label: 'Text', type: 'textarea' }]);
    openForm(w ? 'Upravit widget' : k === 'counter' ? 'Nové počítadlo' : 'Nová poznámka', fields, w || { title: '', value: 0, target: 10, step: 1, unit: '', text: '' },
      (raw) => C.saveCustomWidget(S(), id, Object.assign({ kind: k }, raw)));
  }

  /* ---------- Widgety ---------- */
  const SIZE_LABEL = { s: 'Malý', m: 'Střední', l: 'Velký' };
  function widgetBar(label, idx, total, cfg) {
    const bar = h('<div class="os-edit-bar oe-wbar"><div class="oe-wname"></div><div class="oe-wctl"></div></div>');
    const name = bar.firstElementChild, ctl = bar.lastElementChild;
    const handle = btn('⠿', 'oe-handle', 'aria-label="Přesunout widget ' + esc(label) + '"');
    name.appendChild(handle);
    name.appendChild(h('<span>' + esc(label) + '</span>'));
    const up = on(btn('↑', 'oe-icon', 'aria-label="Posunout nahoru: ' + esc(label) + '" data-oe-w="up"'), () => cfg.move(idx - 1));
    const dn = on(btn('↓', 'oe-icon', 'aria-label="Posunout dolů: ' + esc(label) + '" data-oe-w="down"'), () => cfg.move(idx + 1));
    up.disabled = idx === 0; dn.disabled = idx === total - 1;
    ctl.appendChild(up); ctl.appendChild(dn);
    ctl.appendChild(on(btn(cfg.size ? SIZE_LABEL[cfg.size] : 'Velikost', 'oe-size', 'aria-label="Změnit velikost: ' + esc(label) + '" data-oe-w="size"'), () => {
      const body = h('<div class="oe-menu"></div>');
      [['', 'Výchozí'], ['s', 'Malý'], ['m', 'Střední'], ['l', 'Velký']].forEach(([k, l]) => {
        body.appendChild(on(btn(l + ((cfg.size || '') === k ? ' ✓' : ''), 'oe-menu-item', 'data-oe-size="' + k + '"'), () => { closeSheet(); cfg.resize(k); }));
      });
      openSheet('Velikost: ' + label, body, { focus: '.oe-menu-item' });
    }));
    if (cfg.edit) ctl.appendChild(on(btn('Nastavit', '', 'data-oe-w="edit"'), cfg.edit));
    ctl.appendChild(on(btn('Odebrat', 'danger', 'aria-label="Odebrat: ' + esc(label) + '" data-oe-w="remove"'), cfg.remove));
    dragHandle(handle, cfg.el, cfg.siblings, cfg.move);
    return bar;
  }
  function miniEdit(id) {
    const map = {
      water: [{ key: 'water', label: 'Vypito sklenic', type: 'number' }, { key: 'waterGoal', label: 'Denní cíl', type: 'number' }],
      sleep: [{ key: 'sleepHours', label: 'Spánek (h)', type: 'number' }, { key: 'sleepGoal', label: 'Cíl spánku (h)', type: 'number' }, { key: 'wakeTime', label: 'Budík', type: 'time' }],
      read: [{ key: 'readingMin', label: 'Dnes (min)', type: 'number' }, { key: 'readingGoal', label: 'Denní cíl (min)', type: 'number' }],
    };
    if (!map[id]) return null;
    return () => openForm('Nastavit: ' + C.MINIS.find((m) => m.id === id).label, map[id], S(), (raw) => {
      const cur = S();
      const lim = { water: [0, 16], waterGoal: [1, 16], sleepHours: [0, 24], sleepGoal: [1, 16], readingMin: [0, 1440], readingGoal: [1, 1440] };
      Object.keys(raw).forEach((k) => {
        if (k === 'wakeTime') { if (raw[k]) cur.wakeTime = raw[k]; return; }
        cur[k] = Math.min(lim[k][1], Math.max(lim[k][0], C.num(raw[k], cur[k])));
      });
      return { ok: true };
    });
  }
  function gallery() {
    const st = S();
    const body = h('<div class="oe-gallery"></div>');
    const card = (label, desc, attr, fn) => {
      body.appendChild(on(h('<button type="button" class="oe-gcard" ' + attr + '><strong>' + esc(label) + '</strong><span>' + esc(desc) + '</span><em>+ Přidat</em></button>'), fn));
    };
    C.galleryBlocks(st).forEach((b) => card(b.label, b.desc, 'data-oe-gal="' + esc(b.id) + '"', () => { C.addBlock(S(), b.id); closeSheet(); commit(); toast('Přidáno: ' + b.label); }));
    const m = C.miniState(st);
    C.MINIS.filter((x) => m.hidden.includes(x.id)).forEach((x) => card(x.label, x.desc, 'data-oe-gal-mini="' + x.id + '"', () => {
      C.addMini(S(), x.id); C.addBlock(S(), 'widgets'); closeSheet(); commit(); toast('Přidáno: ' + x.label);
    }));
    card('Vlastní poznámka', 'Text, který chcete mít na očích', 'data-oe-gal-new="note"', () => customForm(null, 'note'));
    card('Vlastní počítadlo', 'Libovolná hodnota s cílem', 'data-oe-gal-new="counter"', () => customForm(null, 'counter'));
    openSheet('Galerie widgetů', body, { focus: '.oe-gcard' });
  }
  function enhanceWidgets() {
    const st = S();
    const blocks = Array.from(screen.querySelectorAll('[data-oe-block]'));
    const sizes = st.blockSizes || {};
    blocks.forEach((b, i) => {
      const id = b.dataset.oeBlock;
      if (sizes[id]) b.classList.add('oe-size-' + sizes[id]);
      const old = b.querySelector(':scope > .os-edit-bar');
      if (!old) return;
      const info = C.blockInfo(st, id);
      old.replaceWith(widgetBar(info.label, i, blocks.length, {
        el: b, size: sizes[id],
        siblings: () => Array.from(screen.querySelectorAll('[data-oe-block]')),
        move: (to) => { C.moveBlock(S(), id, to); commit(); },
        resize: (k) => { C.setSize(S(), 'blockSizes', id, k); commit(); },
        edit: info.custom ? () => customForm(id) : null,
        remove: () => { const u = C.removeBlock(S(), id); commit(); toast('Widget odebrán: ' + info.label, u); },
      }));
    });

    const grid = screen.querySelector('.os-widgets-grid');
    if (grid) {
      const nodes = Array.from(grid.querySelectorAll(':scope > .os-mini-widget'));
      const byId = {};
      C.MINIS.forEach((m, i) => { if (nodes[i]) { byId[m.id] = nodes[i]; nodes[i].dataset.oeMini = m.id; } });
      const ms = C.miniState(st);
      const vis = C.visibleMinis(st);
      nodes.forEach((n) => n.remove());
      vis.forEach((id, i) => {
        const n = byId[id];
        if (!n) return;
        grid.appendChild(n);
        if (ms.size[id]) n.classList.add('oe-mini-' + ms.size[id]);
        if (!ui.editMode) return;
        const info = C.MINIS.find((m) => m.id === id);
        n.prepend(widgetBar(info.label, i, vis.length, {
          el: n, size: ms.size[id],
          siblings: () => Array.from(grid.querySelectorAll('[data-oe-mini]')),
          move: (to) => { C.moveMini(S(), id, to); commit(); },
          resize: (k) => { const c = C.miniState(S()); if (k) c.size[id] = k; else delete c.size[id]; commit(); },
          edit: miniEdit(id),
          remove: () => { const u = C.removeMini(S(), id); commit(); toast('Widget odebrán: ' + info.label, u); },
        }));
      });
      if (!vis.length) grid.appendChild(h('<p class="os-meta">Všechny mini widgety jsou odebrané. Přidáte je v galerii widgetů.</p>'));
    }

    if (!ui.editMode) return;
    const themeBtn = screen.querySelector('[data-os-set-theme]');
    if (!themeBtn) return;
    const studio = themeBtn.closest('.os-card');
    const hiddenBtn = studio.querySelector('[data-os-show-block]');
    if (hiddenBtn) { const row = hiddenBtn.parentElement; if (row.previousElementSibling) row.previousElementSibling.remove(); row.remove(); }
    const sec = h('<div class="oe-studio"><div class="os-micro">Widgety na Přehledu</div><p class="os-meta">Widgety přesunete tažením za ⠿ nebo šipkami. Velikost a odebrání najdete přímo u widgetu.</p></div>');
    sec.appendChild(on(btn('+ Přidat widget', 'oe-add', 'data-oe-gallery'), gallery));
    studio.querySelector('.os-card-head').after(sec);
    const areaInp = studio.querySelector('#os-new-area-name');
    if (areaInp) {
      const row = areaInp.parentElement;
      const lbl = row.previousElementSibling;
      if (lbl) lbl.textContent = 'Životní oblasti';
      const wrap = h('<div class="oe-studio-areas"></div>');
      row.replaceWith(wrap);
      wrap.appendChild(areaList(st, 'studio'));
      wrap.appendChild(addBar('areas'));
    }
    const container = screen.querySelector('.os-wrap > .os-blocks-bento, .os-wrap > .os-stack');
    if (container) {
      const foot = h('<div class="oe-addbar center"></div>');
      foot.appendChild(on(btn('+ Přidat widget', 'oe-add', 'data-oe-gallery'), gallery));
      container.after(foot);
    }
  }

  function areaList(st, group) {
    const list = h('<div class="oe-list"></div>');
    (st.areas || []).forEach((a) => {
      const p = data().areaProgress(a);
      const row = h('<div class="os-check-row' + (st.selectedArea === a.id ? ' done' : '') + '" role="button" tabindex="0"><div class="oe-rowmain"><div><div class="oe-title">' + esc(a.label) + '</div><div class="os-meta">' + esc(a.nextGoal || 'Bez dalšího cíle') + '</div></div></div><span class="os-badge">' + p + ' %</span></div>');
      const pick = () => { S().selectedArea = a.id; commit(); };
      row.addEventListener('click', pick);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      list.appendChild(row);
      attach(row, 'areas', a.id, null, { group: 'areas-' + group });
    });
    return list;
  }

  /* ---------- Napojeni seznamu ---------- */
  function q(sel) { return Array.from(screen.querySelectorAll(sel)); }
  function block(id) { return screen.querySelector('[data-oe-block="' + id + '"]'); }

  function enhanceLists() {
    const st = S();
    const sec = st.section || 'home';

    /* Navyky */
    q('[data-os-action="toggle-manage-habits"]').forEach((b) => b.remove());
    q('[data-os-edit-habit], [data-os-pause-habit], [data-os-del-habit]').forEach((b) => {
      const p = b.parentElement;
      if (!p) return;
      if (p.querySelector('[data-os-resume-habit]')) b.remove(); else p.remove();
    });
    q('.os-matrix-table tbody tr').forEach((tr) => {
      const dot = tr.querySelector('[data-os-dot]');
      if (!dot) return;
      const id = dot.dataset.osDot.slice(0, dot.dataset.osDot.lastIndexOf(':'));
      attach(tr, 'habits', id, null, { group: 'habits' });
    });
    q('[data-os-resume-habit]').forEach((b) => attach(b.closest('.os-check-row'), 'habits', b.dataset.osResumeHabit, null, { group: 'habits-paused' }));
    const habitInp = screen.querySelector('#os-add-habit-name');
    if (habitInp) {
      const bar = addBar('habits');
      habitInp.parentElement.replaceWith(bar);
      const arch = st.habitArchive || [];
      if (arch.length) {
        const d = h('<details class="oe-details"' + (mem.archiveOpen ? ' open' : '') + '><summary>Historie smazaných návyků (' + arch.length + ')</summary><div class="oe-list"></div></details>');
        d.addEventListener('toggle', () => { if (d.isConnected) mem.archiveOpen = d.open; });
        arch.forEach((a) => {
          const weeks = Object.keys(a.history || {}).length;
          const cnt = (a.days || []).filter(Boolean).length;
          const row = h('<div class="os-check-row oe-static"><div><div class="oe-title">' + esc(a.title) + '</div><div class="os-meta">Smazáno ' + esc(a.deletedAt || '') + ' · ' + cnt + '× v posledním týdnu' + (weeks ? ' · ' + weeks + ' starších týdnů' : '') + '</div></div></div>');
          row.appendChild(on(btn('Obnovit', ''), () => { C.restoreHabit(S(), a.id); commit(); toast('Návyk obnoven i s historií'); }));
          d.lastElementChild.appendChild(row);
        });
        bar.after(d);
      }
    }

    /* Ukoly dne */
    const hero = block('dnesHero');
    if (hero) {
      q('[data-os-top3]').forEach((n) => attach(n, 'top3', n.dataset.osTop3));
      const col = hero.querySelector('.os-dnes-grid > div:last-child');
      if (col) col.appendChild(addBar('top3'));
    }
    /* Cile */
    const goals = block('goals');
    if (goals) {
      q('[data-os-goal-step]').forEach((b) => attach(b.closest('.os-goal-item'), 'goals2027', b.dataset.osGoalStep));
      if (!replaceForm('#os-new-goal-txt', addBar('goals2027'))) goals.appendChild(addBar('goals2027'));
    }
    /* Milniky */
    const ms = block('milestones');
    if (ms) {
      q('[data-os-del-ms]').forEach((b) => b.remove());
      q('[data-os-ms-boost]').forEach((b) => attach(b.closest('.os-ms-card'), 'milestones', b.dataset.osMsBoost));
      if (!replaceForm('#os-new-ms-title', addBar('milestones'))) ms.appendChild(addBar('milestones'));
    }
    /* Denni cile a cteni */
    q('[data-oe-daily]').forEach((n) => {
      const id = n.dataset.oeDaily;
      const flip = () => { const x = (S().dailyGoals || []).find((y) => y.id === id); if (!x) return; const t = C.localIso(); x.doneDate = x.doneDate === t ? '' : t; commit(); };
      n.addEventListener('click', flip);
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      attach(n, 'dailyGoals', id);
    });
    q('[data-oe-read]').forEach((n) => attach(n, 'readingItems', n.dataset.oeRead));
    q('[data-oe-read-step]').forEach((b) => on(b, () => {
      const x = (S().readingItems || []).find((y) => y.id === b.dataset.oeReadStep);
      if (x) { x.current = Math.min(x.total, x.current + (x.step || 10)); commit(); }
    }));
    q('[data-oe-list]').forEach((l) => l.after(addBar(l.dataset.oeList)));
    q('[data-oe-cw]').forEach((b) => on(b, () => customForm(b.dataset.oeCw)));
    q('[data-oe-cw-step]').forEach((b) => on(b, () => {
      const [id, dir] = b.dataset.oeCwStep.split(':');
      const w = (S().customWidgets || []).find((x) => x.id === id);
      if (w) { w.value = Math.max(0, Math.round((w.value + Number(dir) * w.step) * 100) / 100); commit(); }
    }));

    /* Zivotni oblasti a dovednosti */
    const vis = block('visual');
    if (vis) {
      const active = st.areas.find((a) => a.id === st.selectedArea) || st.areas[0];
      const sisy = vis.querySelector('.os-sisy-grid');
      if (sisy) {
        Array.from(sisy.querySelectorAll('[data-os-area]')).forEach((n) => attach(n, 'areas', n.dataset.osArea, null, { group: 'areas-sisy' }));
        sisy.after(addBar('areas'));
      } else {
        const d = h('<details class="oe-details"' + (mem.areasOpen ? ' open' : '') + '><summary>Životní oblasti (' + st.areas.length + ')</summary></details>');
        d.addEventListener('toggle', () => { if (d.isConnected) mem.areasOpen = d.open; });
        d.appendChild(areaList(st, 'visual'));
        d.appendChild(addBar('areas'));
        vis.querySelector('.os-svg-scene').after(d);
      }
      const skillInp = vis.querySelector('#os-new-skill-txt');
      if (skillInp && active) {
        const panel = skillInp.parentElement.parentElement;
        const head = panel.querySelector('.os-card-head');
        if (head) {
          head.appendChild(on(btn('⋯', 'oe-more', 'aria-label="Upravit oblast ' + esc(active.label) + '"'), () => editItem('areas', active.id)));
          if (active.nextGoal) head.after(h('<p class="os-meta oe-next">Další cíl: ' + esc(active.nextGoal) + '</p>'));
        }
        panel.querySelectorAll(':scope > .os-row').forEach((row, ri) => {
          if (row.contains(skillInp)) return;
          row.classList.add('oe-skills');
          Array.from(row.querySelectorAll('[data-os-cycle-skill]')).forEach((chip) => {
            const [aId, sId] = chip.dataset.osCycleSkill.split(':');
            attach(chip, 'skills', sId, aId, { group: 'skills-' + ri });
          });
        });
        skillInp.parentElement.replaceWith(addBar('skills', active.id));
      }
    }
    const now = block('now');
    if (now) {
      q('[data-os-now-act]').forEach((n) => {
        const [, aId, id] = n.dataset.osNowAct.split(':');
        attach(n, 'skills', id, aId, { group: 'now-' + aId });
      });
      const active = st.areas.find((a) => a.id === st.selectedArea) || st.areas[0];
      if (active) now.appendChild(addBar('skills', active.id));
    }

    /* Energy Mode plan */
    if (sec === 'dnes') {
      const cards = q('.os-grid-equal > .os-card');
      q('[data-os-plan-done]').forEach((n) => attach(n.closest('.os-check-row'), 'planner', n.dataset.osPlanDone, null, { group: 'plan-today' }));
      q('[data-os-move$=":today"]').forEach((b) => attach(b.closest('.os-check-row'), 'planner', b.dataset.osMove.slice(0, -6), null, { group: 'plan-tomorrow' }));
      ['today', 'tomorrow'].forEach((dest, i) => {
        if (cards[i]) cards[i].appendChild(addBar('planner', null, { done: (cur, id) => { cur.manualMove = cur.manualMove || {}; cur.manualMove[id] = dest; } }));
      });
    }
    /* Zkousky a odkazy */
    if (sec === 'studium') {
      const cards = q('.os-grid-equal > .os-card');
      q('[data-os-exam]').forEach((n) => attach(n, 'exams', n.dataset.osExam));
      q('[data-oe-page]').forEach((n) => attach(n, 'pages', n.dataset.oePage));
      if (cards[0]) cards[0].appendChild(addBar('exams'));
      if (cards[1]) cards[1].appendChild(addBar('pages', null, { preset: ui.catalogFilter && ui.catalogFilter !== 'Vše' ? { cat: ui.catalogFilter } : {} }));
    }
    /* Historie review */
    if (sec === 'review') {
      const search = screen.querySelector('#os-hist-search');
      if (search) {
        q('[data-os-open-rev-date]').forEach((n) => attach(n, 'reviews', n.dataset.osOpenRevDate));
        search.closest('.os-card').appendChild(addBar('reviews'));
      }
    }
  }

  /* Historie smazanych navyku se zapocita i do vypoctu tydenni historie */
  function patchHistory() {
    const d = data();
    if (!d || !d.habitsPctOnDate || d.habitsPctOnDate.oeWrapped) return;
    const orig = d.habitsPctOnDate;
    const wrapped = (st, day) => {
      const arch = (st.habitArchive || []).filter((a) => a.deletedAt && day < a.deletedAt);
      if (!arch.length) return orig(st, day);
      return orig(Object.assign({}, st, { habits: (st.habits || []).concat(arch) }), day);
    };
    wrapped.oeWrapped = true;
    d.habitsPctOnDate = wrapped;
  }

  function enhance(el, state) {
    screen = el;
    ui = state;
    if (g) { clearTimeout(g.timer); g = null; }
    rows.clear();
    openRow = null;
    bindGlobal(el);
    el.classList.toggle('oe-editing', Boolean(ui.editMode));
    enhanceLists();
    if (el.querySelector('[data-oe-block], [data-os-set-theme]')) enhanceWidgets();
    if (document.getElementById('oe-host')) host();
  }
  patchHistory();
  root.OS2027Edit = { enhance, isOwnBlock, renderOwnBlock };
})(window);
