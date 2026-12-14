/* Čtení frontmatteru denní poznámky. Desetinná čárka není platné YAML číslo,
   proto se pole čtou jako text. spanek je desetinné hodiny: „9,5“ i „9.5“
   znamenají 9,5 h (9 h 30 min). „9,30“ je 9,3 h, ne 9 h 30 min. */

function stripComment(raw) {
  let quote = null;
  const text = String(raw ?? '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') return text.slice(0, i).trim();
  }
  return text.trim();
}

function unquote(raw) {
  const text = String(raw ?? '').trim();
  if (text.length >= 2) {
    const a = text[0];
    const b = text[text.length - 1];
    if ((a === '"' && b === '"') || (a === "'" && b === "'")) return text.slice(1, -1);
  }
  return text;
}

function parseFrontmatter(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  if (!src.startsWith('---')) return null;
  const end = src.indexOf('\n---', 3);
  if (end < 0) return null;
  const block = src.slice(src.indexOf('\n') + 1, end);
  const out = {};
  block.split(/\r?\n/).forEach((line) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const match = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!match) return;
    out[match[1]] = unquote(stripComment(match[2]));
  });
  return out;
}

function parseDecimal(raw) {
  if (raw == null) return null;
  const text = unquote(raw).trim().replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/** Desetinné hodiny. 9,5 a 9.5 → 9.5. Mimo 0–24 vrací null. */
function parseSleepHours(raw) {
  const n = parseDecimal(raw);
  if (n == null || n < 0 || n > 24) return null;
  return Math.round(n * 100) / 100;
}

function parseScale(raw) {
  const n = parseDecimal(raw);
  if (n == null) return null;
  const i = Math.round(n);
  if (i < 1 || i > 10) return null;
  return i;
}

function parseSteps(raw) {
  const n = parseDecimal(raw);
  if (n == null || n < 0 || n > 200000) return null;
  return Math.round(n);
}

function parseFlag(raw) {
  const text = unquote(raw).trim().toLowerCase();
  if (text === '1' || text === 'true' || text === 'ano') return 1;
  if (text === '0' || text === 'false' || text === 'ne') return 0;
  return null;
}

function fieldsFromFrontmatter(fm) {
  const src = fm || {};
  return {
    sleep_hours: parseSleepHours(src.spanek),
    energy: parseScale(src.energie),
    mood: parseScale(src.nalada),
    stress: parseScale(src.stres),
    trained_manual: parseFlag(src.trenink),
    steps: parseSteps(src.kroky),
  };
}

const api = {
  stripComment,
  unquote,
  parseFrontmatter,
  parseDecimal,
  parseSleepHours,
  parseScale,
  parseSteps,
  parseFlag,
  fieldsFromFrontmatter,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
