/* Stranky a databaze (jako Notion) pro Osobni aplikaci 2027: datovy model, slucovani, zaloha, cisteni vstupu.
   Cista logika bez DOM, pouzitelna v prohlizeci i v node:test. */
(function (root) {
  const SCHEMA = 1;
  const FORMAT = 'os2027-stranky';

  const BLOCK_TYPES = ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote', 'divider', 'image', 'table', 'chart', 'link', 'pagelink', 'live'];
  const PROP_TYPES = ['title', 'text', 'number', 'select', 'multi', 'status', 'date', 'checkbox', 'url'];
  const VIEW_TYPES = ['table', 'board', 'calendar', 'gallery'];
  const LIVE_SOURCES = ['kcal', 'fitko', 'review'];
  const CHART_KINDS = ['bar', 'line'];
  const FILTER_OPS = ['eq', 'neq', 'contains', 'empty', 'notempty', 'gt', 'lt', 'before', 'after', 'checked', 'unchecked'];
  const COLORS = ['gray', 'orange', 'blue', 'green', 'red', 'purple', 'yellow'];

  let seq = 0;
  function newId(prefix) {
    seq += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + seq.toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
  function str(v, max) { const s = v == null ? '' : String(v); return max ? s.slice(0, max) : s; }
  function ts(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }

  /* ---------- Cisteni vstupu ---------- */
  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if (/^\/\//.test(s)) return '';
    const full = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
    try {
      const p = new URL(full);
      if (p.protocol === 'http:' || p.protocol === 'https:' || p.protocol === 'mailto:') return p.href;
      return '';
    } catch (_e) { return ''; }
  }

  function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k === 'amp') return '&';
      if (k === 'lt') return '<';
      if (k === 'gt') return '>';
      if (k === 'quot') return '"';
      if (k === 'apos') return "'";
      if (k === 'nbsp') return ' ';
      const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
      try { return String.fromCodePoint(code); } catch (_e) { return ''; }
    });
  }

  // Vlozeny text: HTML se prevede na holy text, skripty a styly se zahodi.
  function sanitizeText(input, max) {
    let s = String(input == null ? '' : input);
    if (/<[a-z!/][^>]*>/i.test(s)) {
      s = s.replace(/<(script|style|iframe|object|embed|noscript|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '');
      s = s.replace(/<!--[\s\S]*?-->/g, '');
      s = s.replace(/<br\s*\/?>/gi, '\n');
      s = s.replace(/<\/(p|div|li|h[1-6]|tr|blockquote|pre)\s*>/gi, '\n');
      s = s.replace(/<li\b[^>]*>/gi, '');
      s = s.replace(/<[^>]*>/g, '');
      s = decodeEntities(s);
    }
    s = s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    s = s.replace(/\n{3,}/g, '\n\n');
    return max ? s.slice(0, max) : s;
  }

  function sanitizeInline(input, max) {
    return sanitizeText(input, max).replace(/\s*\n\s*/g, ' ').trim();
  }

  /* ---------- Vychozi struktury ---------- */
  function createDoc() {
    return { schema: SCHEMA, pages: {}, blocks: {}, databases: {}, templates: {}, updatedAt: 0 };
  }

  function createPage(fields, now) {
    const t = now || Date.now();
    const f = fields || {};
    return {
      id: f.id || newId('pg'),
      parentId: f.parentId || null,
      kind: f.kind === 'database' || f.kind === 'row' ? f.kind : 'page',
      databaseId: f.databaseId || null,
      title: sanitizeInline(f.title || '', 300),
      icon: sanitizeInline(f.icon || '', 8),
      pos: Number.isFinite(Number(f.pos)) ? Number(f.pos) : t,
      props: isObj(f.props) ? clone(f.props) : {},
      favorite: Boolean(f.favorite),
      createdAt: t, updatedAt: t, deletedAt: null,
    };
  }

  function createBlock(pageId, type, fields, now) {
    const t = now || Date.now();
    const f = fields || {};
    const b = {
      id: f.id || newId('bl'),
      pageId,
      type: BLOCK_TYPES.includes(type) ? type : 'text',
      text: sanitizeText(f.text || '', 20000),
      pos: Number.isFinite(Number(f.pos)) ? Number(f.pos) : t,
      createdAt: t, updatedAt: t, deletedAt: null,
    };
    if (b.type === 'todo') b.checked = Boolean(f.checked);
    if (b.type === 'image') { b.imageId = f.imageId || null; b.caption = sanitizeInline(f.caption || '', 300); }
    if (b.type === 'table') b.rows = normalizeRows(f.rows || [['', ''], ['', '']]);
    if (b.type === 'chart') {
      b.chart = normalizeChart(f.chart);
    }
    if (b.type === 'link') { b.url = safeUrl(f.url || ''); }
    if (b.type === 'pagelink') b.targetId = f.targetId || null;
    if (b.type === 'live') b.source = LIVE_SOURCES.includes(f.source) ? f.source : 'kcal';
    return b;
  }

  function normalizeRows(rows) {
    if (!Array.isArray(rows)) return [['', ''], ['', '']];
    const out = rows.slice(0, 200).map((r) => (Array.isArray(r) ? r.slice(0, 20).map((c) => sanitizeInline(c, 500)) : ['']));
    const cols = Math.max(1, ...out.map((r) => r.length));
    out.forEach((r) => { while (r.length < cols) r.push(''); });
    return out.length ? out : [['']];
  }

  function normalizeChart(c) {
    c = isObj(c) ? c : {};
    const labels = Array.isArray(c.labels) ? c.labels.slice(0, 60).map((x) => sanitizeInline(x, 60)) : ['A', 'B', 'C'];
    const values = Array.isArray(c.values) ? c.values.slice(0, 60).map((x) => { const n = Number(String(x).replace(',', '.')); return Number.isFinite(n) ? n : 0; }) : [3, 5, 2];
    while (values.length < labels.length) values.push(0);
    while (labels.length < values.length) labels.push('');
    return { kind: CHART_KINDS.includes(c.kind) ? c.kind : 'bar', labels, values, sourceBlockId: c.sourceBlockId || null };
  }

  function createProperty(name, type, options) {
    return {
      id: newId('pr'),
      name: sanitizeInline(name || 'Vlastnost', 80),
      type: PROP_TYPES.includes(type) ? type : 'text',
      options: Array.isArray(options) ? options.map((o, i) => ({ id: o.id || newId('op'), name: sanitizeInline(o.name || '', 60), color: COLORS.includes(o.color) ? o.color : COLORS[i % COLORS.length] })) : [],
    };
  }

  function createView(type, name, db) {
    const t = VIEW_TYPES.includes(type) ? type : 'table';
    const props = db && Array.isArray(db.properties) ? db.properties : [];
    const sel = props.find((p) => p.type === 'select' || p.type === 'status');
    const date = props.find((p) => p.type === 'date');
    const names = { table: 'Tabulka', board: 'Nástěnka', calendar: 'Kalendář', gallery: 'Galerie' };
    return {
      id: newId('vw'),
      name: sanitizeInline(name || names[t], 60),
      type: t,
      sorts: [],
      filters: [],
      groupBy: t === 'board' && sel ? sel.id : null,
      dateProp: (t === 'calendar' || t === 'gallery') && date ? date.id : null,
    };
  }

  function createDatabase(pageId, now) {
    const t = now || Date.now();
    const title = createProperty('Název', 'title');
    const status = createProperty('Stav', 'status', [{ name: 'Nezačato', color: 'gray' }, { name: 'Probíhá', color: 'blue' }, { name: 'Hotovo', color: 'green' }]);
    const date = createProperty('Datum', 'date');
    const db = {
      id: newId('db'), pageId,
      properties: [title, status, date],
      views: [], activeViewId: null,
      createdAt: t, updatedAt: t, deletedAt: null,
    };
    db.views = [createView('table', 'Tabulka', db), createView('board', 'Nástěnka', db), createView('calendar', 'Kalendář', db), createView('gallery', 'Galerie', db)];
    db.activeViewId = db.views[0].id;
    return db;
  }

  /* ---------- Normalizace a migrace ---------- */
  function normalizeProperty(p) {
    if (!isObj(p) || !p.id) return null;
    return {
      id: str(p.id, 80),
      name: sanitizeInline(p.name || '', 80),
      type: PROP_TYPES.includes(p.type) ? p.type : 'text',
      options: Array.isArray(p.options) ? p.options.filter((o) => isObj(o) && o.id).map((o) => ({ id: str(o.id, 80), name: sanitizeInline(o.name || '', 60), color: COLORS.includes(o.color) ? o.color : 'gray' })) : [],
    };
  }

  function normalizeView(v) {
    if (!isObj(v) || !v.id) return null;
    return {
      id: str(v.id, 80),
      name: sanitizeInline(v.name || '', 60),
      type: VIEW_TYPES.includes(v.type) ? v.type : 'table',
      sorts: Array.isArray(v.sorts) ? v.sorts.filter((s) => isObj(s) && s.propId).map((s) => ({ propId: str(s.propId, 80), dir: s.dir === 'desc' ? 'desc' : 'asc' })) : [],
      filters: Array.isArray(v.filters) ? v.filters.filter((f) => isObj(f) && f.propId).map((f) => ({ propId: str(f.propId, 80), op: FILTER_OPS.includes(f.op) ? f.op : 'contains', value: sanitizeInline(f.value == null ? '' : f.value, 200) })) : [],
      groupBy: v.groupBy ? str(v.groupBy, 80) : null,
      dateProp: v.dateProp ? str(v.dateProp, 80) : null,
    };
  }

  function normalizePropValue(v) {
    if (v == null) return null;
    if (typeof v === 'boolean' || typeof v === 'number') return v;
    if (Array.isArray(v)) return v.slice(0, 50).map((x) => sanitizeInline(x, 80));
    return sanitizeText(v, 5000);
  }

  function normalizePage(p) {
    if (!isObj(p) || !p.id) return null;
    const props = {};
    if (isObj(p.props)) Object.keys(p.props).forEach((k) => { props[k] = normalizePropValue(p.props[k]); });
    return {
      id: str(p.id, 80),
      parentId: p.parentId ? str(p.parentId, 80) : null,
      kind: p.kind === 'database' || p.kind === 'row' ? p.kind : 'page',
      databaseId: p.databaseId ? str(p.databaseId, 80) : null,
      title: sanitizeInline(p.title || '', 300),
      icon: sanitizeInline(p.icon || '', 8),
      pos: Number.isFinite(Number(p.pos)) ? Number(p.pos) : 0,
      props,
      favorite: Boolean(p.favorite),
      createdAt: ts(p.createdAt), updatedAt: ts(p.updatedAt) || ts(p.createdAt), deletedAt: p.deletedAt ? ts(p.deletedAt) : null,
    };
  }

  function normalizeBlock(b) {
    if (!isObj(b) || !b.id || !b.pageId) return null;
    const out = {
      id: str(b.id, 80),
      pageId: str(b.pageId, 80),
      type: BLOCK_TYPES.includes(b.type) ? b.type : 'text',
      text: sanitizeText(b.text || '', 20000),
      pos: Number.isFinite(Number(b.pos)) ? Number(b.pos) : 0,
      createdAt: ts(b.createdAt), updatedAt: ts(b.updatedAt) || ts(b.createdAt), deletedAt: b.deletedAt ? ts(b.deletedAt) : null,
    };
    if (out.type === 'todo') out.checked = Boolean(b.checked);
    if (out.type === 'image') { out.imageId = b.imageId ? str(b.imageId, 80) : null; out.caption = sanitizeInline(b.caption || '', 300); }
    if (out.type === 'table') out.rows = normalizeRows(b.rows);
    if (out.type === 'chart') out.chart = normalizeChart(b.chart);
    if (out.type === 'link') out.url = safeUrl(b.url || '');
    if (out.type === 'pagelink') out.targetId = b.targetId ? str(b.targetId, 80) : null;
    if (out.type === 'live') out.source = LIVE_SOURCES.includes(b.source) ? b.source : 'kcal';
    return out;
  }

  function normalizeDatabase(d) {
    if (!isObj(d) || !d.id || !d.pageId) return null;
    const props = Array.isArray(d.properties) ? d.properties.map(normalizeProperty).filter(Boolean) : [];
    if (!props.some((p) => p.type === 'title')) props.unshift(createProperty('Název', 'title'));
    const views = Array.isArray(d.views) ? d.views.map(normalizeView).filter(Boolean) : [];
    if (!views.length) views.push({ id: newId('vw'), name: 'Tabulka', type: 'table', sorts: [], filters: [], groupBy: null, dateProp: null });
    return {
      id: str(d.id, 80), pageId: str(d.pageId, 80),
      properties: props, views,
      activeViewId: views.some((v) => v.id === d.activeViewId) ? d.activeViewId : views[0].id,
      createdAt: ts(d.createdAt), updatedAt: ts(d.updatedAt) || ts(d.createdAt), deletedAt: d.deletedAt ? ts(d.deletedAt) : null,
    };
  }

  function normalizeTemplate(t) {
    if (!isObj(t) || !t.id || !isObj(t.snapshot)) return null;
    const snap = t.snapshot;
    return {
      id: str(t.id, 80),
      name: sanitizeInline(t.name || 'Šablona', 120),
      icon: sanitizeInline(t.icon || '', 8),
      snapshot: {
        pages: (Array.isArray(snap.pages) ? snap.pages : []).map(normalizePage).filter(Boolean),
        blocks: (Array.isArray(snap.blocks) ? snap.blocks : []).map(normalizeBlock).filter(Boolean),
        databases: (Array.isArray(snap.databases) ? snap.databases : []).map(normalizeDatabase).filter(Boolean),
      },
      createdAt: ts(t.createdAt), updatedAt: ts(t.updatedAt) || ts(t.createdAt), deletedAt: t.deletedAt ? ts(t.deletedAt) : null,
    };
  }

  // Prevede libovolny ulozeny nebo importovany dokument na aktualni schema. Neznama pole zahodi.
  function normalizeDoc(input) {
    if (!isObj(input)) throw new Error('Neplatná data stránek.');
    let src = input;
    const version = Number(src.schema) || 0;
    if (version > SCHEMA) throw new Error('Data pocházejí z novější verze aplikace.');
    // schema 0 (bez cisla) ma stejny tvar jako 1
    const doc = createDoc();
    const maps = [['pages', normalizePage], ['blocks', normalizeBlock], ['databases', normalizeDatabase], ['templates', normalizeTemplate]];
    maps.forEach(([key, fn]) => {
      const m = src[key];
      const list = Array.isArray(m) ? m : isObj(m) ? Object.values(m) : [];
      list.forEach((x) => { const n = fn(x); if (n) doc[key][n.id] = n; });
    });
    doc.updatedAt = ts(src.updatedAt);
    return doc;
  }

  /* ---------- Dotazy ---------- */
  const alive = (x) => Boolean(x) && !x.deletedAt;
  function byPos(a, b) { return (a.pos - b.pos) || (a.createdAt - b.createdAt) || String(a.id).localeCompare(String(b.id)); }

  function getPage(doc, id) { const p = doc.pages[id]; return alive(p) ? p : null; }

  function isVisible(doc, page) {
    // stranka je videt, jen kdyz nejsou smazani ani jeji predci
    let cur = page, guard = 0;
    while (cur && guard++ < 200) {
      if (cur.deletedAt) return false;
      if (!cur.parentId) return true;
      const parent = doc.pages[cur.parentId];
      if (!parent) return true;
      cur = parent;
    }
    return true;
  }

  function children(doc, parentId) {
    return Object.values(doc.pages).filter((p) => alive(p) && p.kind !== 'row' && (p.parentId || null) === (parentId || null)).sort(byPos);
  }

  function subpages(doc, parentId) {
    return Object.values(doc.pages).filter((p) => alive(p) && (p.parentId || null) === (parentId || null)).sort(byPos);
  }

  function blocksOf(doc, pageId) {
    return Object.values(doc.blocks).filter((b) => alive(b) && b.pageId === pageId).sort(byPos);
  }

  function ancestors(doc, id) {
    const out = [];
    let cur = doc.pages[id];
    let guard = 0;
    while (cur && cur.parentId && guard++ < 200) {
      const p = doc.pages[cur.parentId];
      if (!p) break;
      out.unshift(p);
      cur = p;
    }
    return out;
  }

  function descendants(doc, id) {
    const out = [];
    const stack = [id];
    let guard = 0;
    while (stack.length && guard++ < 10000) {
      const cur = stack.pop();
      Object.values(doc.pages).forEach((p) => { if (p.parentId === cur && p.id !== id) { out.push(p); stack.push(p.id); } });
    }
    return out;
  }

  function databaseForPage(doc, pageId) {
    return Object.values(doc.databases).find((d) => alive(d) && d.pageId === pageId) || null;
  }

  function rowsOf(doc, db) {
    return Object.values(doc.pages).filter((p) => alive(p) && p.kind === 'row' && p.databaseId === db.id && isVisible(doc, p)).sort(byPos);
  }

  function titleProp(db) { return db.properties.find((p) => p.type === 'title') || db.properties[0]; }

  function posBetween(a, b) {
    if (a == null && b == null) return Date.now();
    if (a == null) return b - 1;
    if (b == null) return a + 1;
    return (a + b) / 2;
  }

  /* ---------- Zmeny stranek ---------- */
  function addPage(doc, fields, now) {
    const t = now || Date.now();
    const sibs = subpages(doc, fields && fields.parentId);
    const f = Object.assign({}, fields);
    if (f.pos == null) f.pos = sibs.length ? sibs[sibs.length - 1].pos + 1 : 1;
    const p = createPage(f, t);
    doc.pages[p.id] = p;
    doc.updatedAt = t;
    return p;
  }

  function touch(doc, rec, now) { rec.updatedAt = now || Date.now(); doc.updatedAt = rec.updatedAt; }

  function updatePage(doc, id, patch, now) {
    const p = doc.pages[id];
    if (!p) return null;
    if ('title' in patch) p.title = sanitizeInline(patch.title, 300);
    if ('icon' in patch) p.icon = sanitizeInline(patch.icon, 8);
    if ('favorite' in patch) p.favorite = Boolean(patch.favorite);
    touch(doc, p, now);
    return p;
  }

  function canMove(doc, id, newParentId) {
    if (!doc.pages[id]) return false;
    if (!newParentId) return true;
    if (newParentId === id) return false;
    const np = doc.pages[newParentId];
    if (!alive(np) || np.kind === 'database') return false;
    return !descendants(doc, id).some((d) => d.id === newParentId);
  }

  function movePage(doc, id, newParentId, index, now) {
    const p = doc.pages[id];
    if (!p || !canMove(doc, id, newParentId)) return false;
    if (p.kind === 'row' && newParentId !== p.parentId) return false;
    const sibs = subpages(doc, newParentId).filter((x) => x.id !== id);
    const i = index == null ? sibs.length : Math.max(0, Math.min(sibs.length, index));
    p.parentId = newParentId || null;
    p.pos = posBetween(i > 0 ? sibs[i - 1].pos : null, i < sibs.length ? sibs[i].pos : null);
    if (i === 0 && !sibs.length) p.pos = 1;
    touch(doc, p, now);
    return true;
  }

  // Smaze stranku i podstranky, bloky a databaze. Vraci zaznam pro vraceni zpet.
  function deletePage(doc, id, now) {
    const t = now || Date.now();
    const p = doc.pages[id];
    if (!p || p.deletedAt) return null;
    const undo = { at: t, pages: [], blocks: [], databases: [] };
    const all = [p, ...descendants(doc, id)];
    all.forEach((pg) => {
      if (pg.deletedAt) return;
      pg.deletedAt = t; pg.updatedAt = t; undo.pages.push(pg.id);
      Object.values(doc.blocks).forEach((b) => { if (b.pageId === pg.id && !b.deletedAt) { b.deletedAt = t; b.updatedAt = t; undo.blocks.push(b.id); } });
      Object.values(doc.databases).forEach((d) => {
        if (d.pageId === pg.id && !d.deletedAt) {
          d.deletedAt = t; d.updatedAt = t; undo.databases.push(d.id);
          // radky databaze jsou podstranky jeji stranky, uz jsou v all; radky s jinym rodicem oznacime take
          Object.values(doc.pages).forEach((r) => {
            if (r.kind === 'row' && r.databaseId === d.id && !r.deletedAt) {
              [r, ...descendants(doc, r.id)].forEach((x) => {
                if (!x.deletedAt) { x.deletedAt = t; x.updatedAt = t; undo.pages.push(x.id); }
                Object.values(doc.blocks).forEach((b) => { if (b.pageId === x.id && !b.deletedAt) { b.deletedAt = t; b.updatedAt = t; undo.blocks.push(b.id); } });
              });
            }
          });
        }
      });
    });
    doc.updatedAt = t;
    return undo;
  }

  function restoreDeleted(doc, undo, now) {
    if (!undo) return false;
    const t = now || Date.now();
    (undo.pages || []).forEach((id) => { const p = doc.pages[id]; if (p && p.deletedAt === undo.at) { p.deletedAt = null; p.updatedAt = t; } });
    (undo.blocks || []).forEach((id) => { const b = doc.blocks[id]; if (b && b.deletedAt === undo.at) { b.deletedAt = null; b.updatedAt = t; } });
    (undo.databases || []).forEach((id) => { const d = doc.databases[id]; if (d && d.deletedAt === undo.at) { d.deletedAt = null; d.updatedAt = t; } });
    doc.updatedAt = t;
    return true;
  }

  /* ---------- Zmeny bloku ---------- */
  function addBlock(doc, pageId, type, fields, index, now) {
    const t = now || Date.now();
    const list = blocksOf(doc, pageId);
    const f = Object.assign({}, fields);
    const i = index == null ? list.length : Math.max(0, Math.min(list.length, index));
    f.pos = posBetween(i > 0 ? list[i - 1].pos : null, i < list.length ? list[i].pos : null);
    if (!list.length) f.pos = 1;
    const b = createBlock(pageId, type, f, t);
    doc.blocks[b.id] = b;
    doc.updatedAt = t;
    return b;
  }

  function updateBlock(doc, id, patch, now) {
    const b = doc.blocks[id];
    if (!b) return null;
    if ('text' in patch) b.text = sanitizeText(patch.text, 20000);
    if ('checked' in patch && b.type === 'todo') b.checked = Boolean(patch.checked);
    if ('caption' in patch && b.type === 'image') b.caption = sanitizeInline(patch.caption, 300);
    if ('imageId' in patch && b.type === 'image') b.imageId = patch.imageId || null;
    if ('rows' in patch && b.type === 'table') b.rows = normalizeRows(patch.rows);
    if ('chart' in patch && b.type === 'chart') b.chart = normalizeChart(Object.assign({}, b.chart, patch.chart));
    if ('url' in patch && b.type === 'link') b.url = safeUrl(patch.url);
    if ('targetId' in patch && b.type === 'pagelink') b.targetId = patch.targetId || null;
    if ('source' in patch && b.type === 'live' && LIVE_SOURCES.includes(patch.source)) b.source = patch.source;
    touch(doc, b, now);
    return b;
  }

  function turnInto(doc, id, type, extra, now) {
    const b = doc.blocks[id];
    if (!b || !BLOCK_TYPES.includes(type)) return null;
    const fresh = createBlock(b.pageId, type, Object.assign({ text: b.text }, extra || {}), b.createdAt);
    fresh.id = b.id; fresh.pos = b.pos; fresh.updatedAt = now || Date.now();
    if (type === 'todo' && b.type === 'todo') fresh.checked = b.checked;
    doc.blocks[id] = fresh;
    doc.updatedAt = fresh.updatedAt;
    return fresh;
  }

  function deleteBlock(doc, id, now) {
    const t = now || Date.now();
    const b = doc.blocks[id];
    if (!b || b.deletedAt) return null;
    b.deletedAt = t; b.updatedAt = t;
    doc.updatedAt = t;
    return { at: t, pages: [], blocks: [id], databases: [] };
  }

  function moveBlock(doc, id, toIndex, toPageId, now) {
    const b = doc.blocks[id];
    if (!b) return false;
    const pageId = toPageId || b.pageId;
    const list = blocksOf(doc, pageId).filter((x) => x.id !== id);
    const i = Math.max(0, Math.min(list.length, toIndex == null ? list.length : toIndex));
    b.pageId = pageId;
    b.pos = list.length ? posBetween(i > 0 ? list[i - 1].pos : null, i < list.length ? list[i].pos : null) : 1;
    touch(doc, b, now);
    return true;
  }

  function duplicateBlock(doc, id, now) {
    const b = doc.blocks[id];
    if (!b) return null;
    const list = blocksOf(doc, b.pageId);
    const i = list.findIndex((x) => x.id === id);
    const copy = clone(b);
    copy.id = newId('bl');
    const nb = addBlock(doc, b.pageId, b.type, copy, i + 1, now);
    return nb;
  }

  /* ---------- Databaze ---------- */
  function addDatabase(doc, parentId, title, now) {
    const t = now || Date.now();
    const page = addPage(doc, { parentId: parentId || null, kind: 'database', title: title || 'Nová databáze', icon: '🗂️' }, t);
    const db = createDatabase(page.id, t);
    page.databaseId = db.id;
    doc.databases[db.id] = db;
    return { page, db };
  }

  function addRow(doc, dbId, values, now) {
    const t = now || Date.now();
    const db = doc.databases[dbId];
    if (!db) return null;
    const props = {};
    if (isObj(values)) Object.keys(values).forEach((k) => { props[k] = normalizePropValue(values[k]); });
    const tp = titleProp(db);
    const row = addPage(doc, { parentId: db.pageId, kind: 'row', databaseId: db.id, title: tp && props[tp.id] ? String(props[tp.id]) : '', icon: '', props }, t);
    return row;
  }

  function setRowValue(doc, rowId, propId, value, now) {
    const r = doc.pages[rowId];
    if (!r) return null;
    r.props = isObj(r.props) ? r.props : {};
    r.props[propId] = normalizePropValue(value);
    const db = doc.databases[r.databaseId];
    if (db) { const tp = titleProp(db); if (tp && tp.id === propId) r.title = sanitizeInline(value == null ? '' : value, 300); }
    touch(doc, r, now);
    return r;
  }

  function touchDb(doc, db, now) { touch(doc, db, now); }

  function addProperty(doc, dbId, name, type, options, now) {
    const db = doc.databases[dbId];
    if (!db) return null;
    const p = createProperty(name, type === 'title' ? 'text' : type, options);
    db.properties.push(p);
    touchDb(doc, db, now);
    return p;
  }

  function updateProperty(doc, dbId, propId, patch, now) {
    const db = doc.databases[dbId];
    const p = db && db.properties.find((x) => x.id === propId);
    if (!p) return null;
    if ('name' in patch) p.name = sanitizeInline(patch.name, 80);
    if ('type' in patch && p.type !== 'title' && PROP_TYPES.includes(patch.type) && patch.type !== 'title') p.type = patch.type;
    if ('options' in patch && Array.isArray(patch.options)) {
      p.options = patch.options.filter((o) => isObj(o)).map((o, i) => ({ id: o.id || newId('op'), name: sanitizeInline(o.name || '', 60), color: COLORS.includes(o.color) ? o.color : COLORS[i % COLORS.length] }));
    }
    touchDb(doc, db, now);
    return p;
  }

  function deleteProperty(doc, dbId, propId, now) {
    const db = doc.databases[dbId];
    const p = db && db.properties.find((x) => x.id === propId);
    if (!p || p.type === 'title') return null;
    const idx = db.properties.indexOf(p);
    const snapshot = { dbId, prop: clone(p), index: idx, values: {}, views: clone(db.views) };
    db.properties.splice(idx, 1);
    Object.values(doc.pages).forEach((r) => {
      if (r.kind === 'row' && r.databaseId === dbId && r.props && propId in r.props) { snapshot.values[r.id] = r.props[propId]; delete r.props[propId]; }
    });
    db.views.forEach((v) => {
      v.sorts = v.sorts.filter((s) => s.propId !== propId);
      v.filters = v.filters.filter((f) => f.propId !== propId);
      if (v.groupBy === propId) v.groupBy = null;
      if (v.dateProp === propId) v.dateProp = null;
    });
    touchDb(doc, db, now);
    return snapshot;
  }

  function restoreProperty(doc, snap, now) {
    const db = snap && doc.databases[snap.dbId];
    if (!db || db.properties.some((p) => p.id === snap.prop.id)) return false;
    db.properties.splice(Math.min(snap.index, db.properties.length), 0, clone(snap.prop));
    Object.keys(snap.values).forEach((rid) => { const r = doc.pages[rid]; if (r) { r.props = r.props || {}; r.props[snap.prop.id] = snap.values[rid]; } });
    db.views = clone(snap.views);
    touchDb(doc, db, now);
    return true;
  }

  function addView(doc, dbId, type, name, now) {
    const db = doc.databases[dbId];
    if (!db) return null;
    const v = createView(type, name, db);
    db.views.push(v);
    db.activeViewId = v.id;
    touchDb(doc, db, now);
    return v;
  }

  function updateView(doc, dbId, viewId, patch, now) {
    const db = doc.databases[dbId];
    const v = db && db.views.find((x) => x.id === viewId);
    if (!v) return null;
    const n = normalizeView(Object.assign({}, clone(v), patch, { id: v.id }));
    Object.assign(v, n);
    touchDb(doc, db, now);
    return v;
  }

  function deleteView(doc, dbId, viewId, now) {
    const db = doc.databases[dbId];
    if (!db || db.views.length <= 1) return null;
    const i = db.views.findIndex((x) => x.id === viewId);
    if (i < 0) return null;
    const [v] = db.views.splice(i, 1);
    if (db.activeViewId === viewId) db.activeViewId = db.views[0].id;
    touchDb(doc, db, now);
    return { dbId, view: v, index: i };
  }

  function restoreView(doc, snap, now) {
    const db = snap && doc.databases[snap.dbId];
    if (!db) return false;
    db.views.splice(Math.min(snap.index, db.views.length), 0, clone(snap.view));
    touchDb(doc, db, now);
    return true;
  }

  function propValue(db, row, prop) {
    if (!prop) return null;
    if (prop.type === 'title') return row.title || '';
    const v = row.props ? row.props[prop.id] : null;
    return v == null ? (prop.type === 'checkbox' ? false : prop.type === 'multi' ? [] : '') : v;
  }

  function optionName(prop, id) {
    const o = prop && prop.options.find((x) => x.id === id);
    return o ? o.name : '';
  }

  function displayValue(db, row, prop) {
    const v = propValue(db, row, prop);
    if (!prop) return '';
    if (prop.type === 'select' || prop.type === 'status') return optionName(prop, v);
    if (prop.type === 'multi') return (Array.isArray(v) ? v : []).map((x) => optionName(prop, x)).filter(Boolean).join(', ');
    if (prop.type === 'checkbox') return v ? 'Ano' : 'Ne';
    return v == null ? '' : String(v);
  }

  function matchesFilter(db, row, f) {
    const prop = db.properties.find((p) => p.id === f.propId);
    if (!prop) return true;
    const raw = propValue(db, row, prop);
    const text = displayValue(db, row, prop).toLowerCase();
    const val = String(f.value == null ? '' : f.value).toLowerCase();
    const empty = prop.type === 'checkbox' ? false : Array.isArray(raw) ? !raw.length : raw === '' || raw == null;
    switch (f.op) {
      case 'empty': return empty;
      case 'notempty': return !empty;
      case 'eq':
        if (prop.type === 'select' || prop.type === 'status') return raw === f.value || text === val;
        if (prop.type === 'multi') return (Array.isArray(raw) ? raw : []).includes(f.value) || text.split(', ').includes(val);
        if (prop.type === 'number') return Number(raw) === Number(String(f.value).replace(',', '.'));
        return text === val;
      case 'neq': return !matchesFilter(db, row, Object.assign({}, f, { op: 'eq' }));
      case 'contains': return text.includes(val);
      case 'gt': return Number(raw) > Number(String(f.value).replace(',', '.'));
      case 'lt': return Number(raw) < Number(String(f.value).replace(',', '.'));
      case 'before': return Boolean(raw) && String(raw) < String(f.value);
      case 'after': return Boolean(raw) && String(raw) > String(f.value);
      case 'checked': return Boolean(raw) === true;
      case 'unchecked': return !raw;
      default: return true;
    }
  }

  function compareBy(db, prop, a, b) {
    const va = propValue(db, a, prop), vb = propValue(db, b, prop);
    if (prop.type === 'number') {
      const na = va === '' || va == null ? Infinity : Number(va), nb = vb === '' || vb == null ? Infinity : Number(vb);
      return na - nb;
    }
    if (prop.type === 'checkbox') return (va ? 1 : 0) - (vb ? 1 : 0);
    const ta = displayValue(db, a, prop), tb = displayValue(db, b, prop);
    if (!ta && tb) return 1;
    if (ta && !tb) return -1;
    return ta.localeCompare(tb, 'cs', { numeric: true, sensitivity: 'base' });
  }

  function applyView(doc, db, view) {
    let rows = rowsOf(doc, db);
    if (view && Array.isArray(view.filters)) rows = rows.filter((r) => view.filters.every((f) => matchesFilter(db, r, f)));
    if (view && Array.isArray(view.sorts) && view.sorts.length) {
      const sorts = view.sorts.map((s) => ({ dir: s.dir, prop: db.properties.find((p) => p.id === s.propId) })).filter((s) => s.prop);
      rows = rows.slice().sort((a, b) => {
        for (const s of sorts) {
          const c = compareBy(db, s.prop, a, b);
          if (c) return s.dir === 'desc' ? -c : c;
        }
        return byPos(a, b);
      });
    }
    return rows;
  }

  /* ---------- Sablony ---------- */
  function snapshotPage(doc, pageId) {
    const root = doc.pages[pageId];
    if (!root) return null;
    const pages = [root, ...descendants(doc, pageId)].filter(alive);
    const ids = new Set(pages.map((p) => p.id));
    // radky databazi jsou potomci, takze uz jsou zahrnute
    const blocks = Object.values(doc.blocks).filter((b) => alive(b) && ids.has(b.pageId));
    const databases = Object.values(doc.databases).filter((d) => alive(d) && ids.has(d.pageId));
    return { pages: clone(pages), blocks: clone(blocks), databases: clone(databases) };
  }

  function saveTemplate(doc, pageId, name, now) {
    const t = now || Date.now();
    const snap = snapshotPage(doc, pageId);
    if (!snap) return null;
    const tpl = { id: newId('tp'), name: sanitizeInline(name || doc.pages[pageId].title || 'Šablona', 120), icon: doc.pages[pageId].icon || '', snapshot: snap, createdAt: t, updatedAt: t, deletedAt: null };
    doc.templates[tpl.id] = tpl;
    doc.updatedAt = t;
    return tpl;
  }

  function deleteTemplate(doc, id, now) {
    const t = now || Date.now();
    const tp = doc.templates[id];
    if (!tp || tp.deletedAt) return false;
    tp.deletedAt = t; tp.updatedAt = t;
    return true;
  }

  // Vlozi kopii sablony s novymi ID pod zvolenou stranku. Vraci novou korenovou stranku.
  function instantiateSnapshot(doc, snap, parentId, now) {
    const t = now || Date.now();
    if (!snap || !Array.isArray(snap.pages) || !snap.pages.length) return null;
    const map = {};
    snap.pages.forEach((p) => { map[p.id] = newId('pg'); });
    snap.databases.forEach((d) => { map[d.id] = newId('db'); });
    snap.blocks.forEach((b) => { map[b.id] = newId('bl'); });
    const rootOld = snap.pages[0];
    const sibs = subpages(doc, parentId);
    let first = null;
    snap.pages.forEach((p) => {
      const c = clone(p);
      c.id = map[p.id];
      c.parentId = p.id === rootOld.id ? (parentId || null) : (map[p.parentId] || null);
      c.databaseId = p.databaseId ? (map[p.databaseId] || null) : null;
      if (p.id === rootOld.id) c.pos = sibs.length ? sibs[sibs.length - 1].pos + 1 : 1;
      c.createdAt = t; c.updatedAt = t; c.deletedAt = null;
      doc.pages[c.id] = c;
      if (p.id === rootOld.id) first = c;
    });
    snap.databases.forEach((d) => {
      const c = clone(d);
      c.id = map[d.id];
      c.pageId = map[d.pageId];
      c.createdAt = t; c.updatedAt = t; c.deletedAt = null;
      doc.databases[c.id] = c;
    });
    snap.blocks.forEach((b) => {
      const c = clone(b);
      c.id = map[b.id];
      c.pageId = map[b.pageId];
      if (c.type === 'pagelink' && c.targetId) c.targetId = map[c.targetId] || c.targetId;
      if (c.type === 'chart' && c.chart && c.chart.sourceBlockId) c.chart.sourceBlockId = map[c.chart.sourceBlockId] || null;
      c.createdAt = t; c.updatedAt = t; c.deletedAt = null;
      doc.blocks[c.id] = c;
    });
    doc.updatedAt = t;
    return first;
  }

  function instantiateTemplate(doc, templateId, parentId, now) {
    const tp = doc.templates[templateId];
    if (!tp || tp.deletedAt) return null;
    return instantiateSnapshot(doc, tp.snapshot, parentId, now);
  }

  // Vestavene sablony s obecnym obsahem.
  function builtInTemplates() {
    const mk = (name, icon, build) => {
      const d = createDoc();
      const root = build(d);
      return { id: 'builtin-' + name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-'), name, icon, snapshot: snapshotPage(d, root.id), builtin: true };
    };
    return [
      mk('Poznámky ze schůzky', '📝', (d) => {
        const p = addPage(d, { title: 'Poznámky ze schůzky', icon: '📝' }, 1);
        addBlock(d, p.id, 'h2', { text: 'Program' }, null, 1);
        addBlock(d, p.id, 'bullet', { text: '' }, null, 1);
        addBlock(d, p.id, 'h2', { text: 'Poznámky' }, null, 1);
        addBlock(d, p.id, 'text', { text: '' }, null, 1);
        addBlock(d, p.id, 'h2', { text: 'Úkoly' }, null, 1);
        addBlock(d, p.id, 'todo', { text: '' }, null, 1);
        return p;
      }),
      mk('Týdenní plán', '🗓️', (d) => {
        const p = addPage(d, { title: 'Týdenní plán', icon: '🗓️' }, 1);
        ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle'].forEach((day) => {
          addBlock(d, p.id, 'h3', { text: day }, null, 1);
          addBlock(d, p.id, 'todo', { text: '' }, null, 1);
        });
        return p;
      }),
      mk('Přehled dne', '📊', (d) => {
        const p = addPage(d, { title: 'Přehled dne', icon: '📊' }, 1);
        addBlock(d, p.id, 'live', { source: 'kcal' }, null, 1);
        addBlock(d, p.id, 'live', { source: 'fitko' }, null, 1);
        addBlock(d, p.id, 'live', { source: 'review' }, null, 1);
        addBlock(d, p.id, 'h2', { text: 'Poznámky' }, null, 1);
        addBlock(d, p.id, 'text', { text: '' }, null, 1);
        return p;
      }),
    ];
  }

  /* ---------- Odkazy mezi strankami ---------- */
  function backlinks(doc, pageId) {
    const out = [];
    Object.values(doc.blocks).forEach((b) => {
      if (alive(b) && b.type === 'pagelink' && b.targetId === pageId) {
        const p = doc.pages[b.pageId];
        if (alive(p) && isVisible(doc, p) && !out.includes(p)) out.push(p);
      }
    });
    return out;
  }

  function searchPages(doc, query) {
    const q = String(query || '').trim().toLowerCase();
    return Object.values(doc.pages)
      .filter((p) => alive(p) && isVisible(doc, p) && (!q || (p.title || '').toLowerCase().includes(q)))
      .sort((a, b) => (b.updatedAt - a.updatedAt))
      .slice(0, 50);
  }

  /* ---------- Slucovani mezi zarizenimi ---------- */
  function stableJson(v) {
    if (v === undefined) return undefined;
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
    return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
  }

  // Kazdy zaznam se slucuje zvlast: vyhrava novejsi updatedAt. Pri shode casu vyhrava smazany zaznam,
  // jinak zaznam s vetsim stabilnim JSON (deterministicky, stejne na obou zarizenich).
  function pickRecord(a, b) {
    if (!a) return b;
    if (!b) return a;
    const ta = ts(a.updatedAt), tb = ts(b.updatedAt);
    if (ta !== tb) return ta > tb ? a : b;
    const da = a.deletedAt ? 1 : 0, db = b.deletedAt ? 1 : 0;
    if (da !== db) return da > db ? a : b;
    return stableJson(a) >= stableJson(b) ? a : b;
  }

  function mergeDocs(local, remote) {
    const L = normalizeDoc(local || createDoc());
    const R = normalizeDoc(remote || createDoc());
    const out = createDoc();
    ['pages', 'blocks', 'databases', 'templates'].forEach((key) => {
      const ids = new Set([...Object.keys(L[key]), ...Object.keys(R[key])]);
      ids.forEach((id) => { out[key][id] = clone(pickRecord(L[key][id], R[key][id])); });
    });
    out.updatedAt = Math.max(L.updatedAt, R.updatedAt);
    repair(out);
    return out;
  }

  // Opravi odkazy po slouceni: cykly v rodicich, chybejici databaze.
  function repair(doc) {
    Object.values(doc.pages).forEach((p) => {
      const seen = new Set([p.id]);
      let cur = p;
      while (cur && cur.parentId) {
        if (seen.has(cur.parentId)) { cur.parentId = null; break; }
        seen.add(cur.parentId);
        cur = doc.pages[cur.parentId];
      }
    });
    return doc;
  }

  /* ---------- Zaloha ---------- */
  function exportBackup(doc, images, now) {
    return {
      format: FORMAT,
      schema: SCHEMA,
      exportedAt: new Date(now || Date.now()).toISOString(),
      doc: normalizeDoc(doc),
      images: images || {},
    };
  }

  function parseBackup(input) {
    let raw = input;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (_e) { throw new Error('Soubor není platný JSON.'); }
    }
    if (!isObj(raw) || raw.format !== FORMAT) throw new Error('Soubor není záloha stránek.');
    const doc = normalizeDoc(raw.doc);
    const images = {};
    if (isObj(raw.images)) {
      Object.keys(raw.images).forEach((k) => {
        const im = raw.images[k];
        if (isObj(im) && typeof im.data === 'string' && /^image\/(png|jpeg|webp|gif)$/.test(String(im.type))) images[k] = { type: im.type, data: im.data };
      });
    }
    return { doc, images, schema: Number(raw.schema) || 0 };
  }

  function importBackup(current, input, mode) {
    const parsed = parseBackup(input);
    const doc = mode === 'replace' ? parsed.doc : mergeDocs(current || createDoc(), parsed.doc);
    return { doc, images: parsed.images };
  }

  function stats(doc) {
    return {
      pages: Object.values(doc.pages).filter((p) => alive(p) && isVisible(doc, p)).length,
      blocks: Object.values(doc.blocks).filter(alive).length,
      databases: Object.values(doc.databases).filter(alive).length,
      templates: Object.values(doc.templates).filter(alive).length,
    };
  }

  const api = {
    SCHEMA, FORMAT, BLOCK_TYPES, PROP_TYPES, VIEW_TYPES, LIVE_SOURCES, COLORS, FILTER_OPS,
    newId, clone, safeUrl, sanitizeText, sanitizeInline,
    createDoc, createPage, createBlock, createProperty, createView, createDatabase, normalizeDoc, normalizeRows,
    getPage, isVisible, children, subpages, blocksOf, ancestors, descendants, databaseForPage, rowsOf, titleProp, byPos,
    addPage, updatePage, canMove, movePage, deletePage, restoreDeleted,
    addBlock, updateBlock, turnInto, deleteBlock, moveBlock, duplicateBlock,
    addDatabase, addRow, setRowValue, addProperty, updateProperty, deleteProperty, restoreProperty,
    addView, updateView, deleteView, restoreView, propValue, displayValue, optionName, applyView,
    snapshotPage, saveTemplate, deleteTemplate, instantiateSnapshot, instantiateTemplate, builtInTemplates,
    backlinks, searchPages,
    mergeDocs, repair, exportBackup, parseBackup, importBackup, stats,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OS2027PagesCore = api;
})(typeof window !== 'undefined' ? window : null);
