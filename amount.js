/* Jednotky množství v listu jídla. Čisté funkce, bez DOM a bez sítě.
   Deník ukládá gramy. Tahle vrstva jen skládá předvolbu a počet. */
(function (root) {
  function num(value) {
    if (typeof value === 'number') return value;
    if (value == null || value === '') return NaN;
    const text = String(value).trim().replace(/\s/g, '').replace(',', '.');
    if (!text) return NaN;
    return Number(text);
  }

  function round(n, digits) {
    const p = 10 ** (digits ?? 0);
    return Math.round(Number(n) * p) / p;
  }

  function positive(value) {
    const n = num(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  function sameGrams(a, b) {
    if (a == null || b == null) return false;
    return Math.abs(a - b) < 0.001;
  }

  function formatAmount(value) {
    const n = round(num(value), 2);
    if (!Number.isFinite(n)) return '';
    return n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  }

  function unitsFor(food) {
    const piece = food && positive(food.piece_g);
    const pack = food && positive(food.package_g);
    const serving = food && positive(food.default_serving_g);
    const options = [];
    if (piece) options.push({ id: 'piece', grams: piece, label: `1 kus (${formatAmount(piece)} g)` });
    if (pack) options.push({ id: 'package', grams: pack, label: `Celé balení (${formatAmount(pack)} g)` });
    if (serving && !sameGrams(serving, piece) && !sameGrams(serving, pack) && !sameGrams(serving, 100) && !sameGrams(serving, 1)) {
      options.push({ id: 'serving', grams: serving, label: `Porce (${formatAmount(serving)} g)` });
    }
    options.push({ id: 'g100', grams: 100, label: '100 g' });
    options.push({ id: 'g1', grams: 1, label: '1 g' });
    return options;
  }

  function defaultUnitId(food, options) {
    const list = options || unitsFor(food);
    if (food && positive(food.piece_g) && list.some((item) => item.id === 'piece')) return 'piece';
    const serving = food && positive(food.default_serving_g);
    if (serving) {
      const match = list.find((item) => sameGrams(item.grams, serving));
      if (match) return match.id;
    }
    return 'g100';
  }

  function exactMultiple(grams, unitG) {
    if (!(unitG > 0) || !(grams > 0)) return null;
    const raw = grams / unitG;
    const count = round(raw, 2);
    if (!(count >= 0.25) || count > 9999) return null;
    if (Math.abs(raw - count) > 1e-4) return null;
    if (round(count * unitG, 1) !== round(grams, 1)) return null;
    return count;
  }

  function integerMultiple(grams, unitG) {
    const count = exactMultiple(grams, unitG);
    if (count == null || count < 1) return null;
    if (Math.abs(count - Math.round(count)) > 1e-9) return null;
    return count;
  }

  function reconstruct(grams, food) {
    const options = unitsFor(food);
    const g = num(grams);
    if (!Number.isFinite(g) || g <= 0) {
      return { unitId: defaultUnitId(food, options), count: 1, options };
    }
    const piece = options.find((item) => item.id === 'piece');
    const pack = options.find((item) => item.id === 'package');
    const serving = options.find((item) => item.id === 'serving');
    const pieceCount = piece && exactMultiple(g, piece.grams);
    if (pieceCount != null) return { unitId: 'piece', count: pieceCount, options };
    const packCount = pack && integerMultiple(g, pack.grams);
    if (packCount != null) return { unitId: 'package', count: packCount, options };
    const servingCount = serving && exactMultiple(g, serving.grams);
    if (servingCount != null) return { unitId: 'serving', count: servingCount, options };
    const hundred = integerMultiple(g, 100);
    if (hundred != null) return { unitId: 'g100', count: hundred, options };
    return { unitId: 'g1', count: round(g, 1), options };
  }

  function totalGrams(unitG, count) {
    const grams = round(num(unitG) * num(count), 1);
    if (!Number.isFinite(grams) || grams <= 0) return null;
    return grams;
  }

  const api = {
    unitsFor,
    defaultUnitId,
    reconstruct,
    totalGrams,
    formatAmount,
    exactMultiple,
  };
  root.KcalAmount = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
