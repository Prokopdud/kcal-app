const assert = require('assert');
const amount = require('./amount.js');

const fit = { piece_g: 41.5, package_g: 250, default_serving_g: 41.5 };
const bread = { piece_g: 45, package_g: 500, default_serving_g: 50 };
const egg = { piece_g: 60, package_g: 600, default_serving_g: 60 };
const chicken = { package_g: 500, default_serving_g: 150 };
const oats = { package_g: 500, default_serving_g: 60 };
const scoop = { piece_g: 7.6 };

function ids(food) {
  return amount.unitsFor(food).map((item) => item.id);
}

assert.deepStrictEqual(ids(fit), ['piece', 'package', 'g100', 'g1']);
assert.strictEqual(amount.unitsFor(fit)[0].label, '1 kus (41,5 g)');
assert.strictEqual(amount.unitsFor(fit)[1].label, 'Celé balení (250 g)');
assert.strictEqual(amount.defaultUnitId(fit), 'piece');

assert.deepStrictEqual(ids(bread), ['piece', 'package', 'serving', 'g100', 'g1']);
assert.strictEqual(amount.unitsFor(bread).find((item) => item.id === 'serving').label, 'Porce (50 g)');

assert.deepStrictEqual(ids(oats), ['package', 'serving', 'g100', 'g1']);
assert.strictEqual(amount.defaultUnitId(oats), 'serving');
assert.strictEqual(amount.defaultUnitId({ default_serving_g: 100 }), 'g100');
assert.strictEqual(amount.defaultUnitId(null), 'g100');
assert.deepStrictEqual(ids({}), ['g100', 'g1']);
assert.deepStrictEqual(ids({ piece_g: null, package_g: 0 }), ['g100', 'g1']);

assert.strictEqual(amount.unitsFor(scoop)[0].label, '1 kus (7,6 g)');

const fit230 = amount.reconstruct(230, fit);
assert.strictEqual(fit230.unitId, 'g1');
assert.strictEqual(fit230.count, 230);

const scoop230 = amount.reconstruct(230, scoop);
assert.strictEqual(scoop230.unitId, 'g1');
assert.strictEqual(scoop230.count, 230);
assert.strictEqual(amount.reconstruct(15.2, scoop).unitId, 'piece');
assert.strictEqual(amount.reconstruct(15.2, scoop).count, 2);
assert.strictEqual(amount.reconstruct(22.8, scoop).count, 3);

assert.strictEqual(amount.reconstruct(83, fit).unitId, 'piece');
assert.strictEqual(amount.reconstruct(83, fit).count, 2);
assert.strictEqual(amount.reconstruct(41.5, fit).count, 1);
assert.strictEqual(amount.reconstruct(250, fit).unitId, 'package');
assert.strictEqual(amount.reconstruct(250, fit).count, 1);

assert.strictEqual(amount.reconstruct(50, bread).unitId, 'serving');
assert.strictEqual(amount.reconstruct(50, bread).count, 1);
assert.strictEqual(amount.reconstruct(500, bread).unitId, 'package');
assert.strictEqual(amount.reconstruct(90, bread).unitId, 'piece');
assert.strictEqual(amount.reconstruct(90, bread).count, 2);

assert.strictEqual(amount.reconstruct(120, egg).unitId, 'piece');
assert.strictEqual(amount.reconstruct(120, egg).count, 2);
assert.strictEqual(amount.reconstruct(90, egg).count, 1.5);

assert.strictEqual(amount.reconstruct(150, chicken).unitId, 'serving');
assert.strictEqual(amount.reconstruct(500, chicken).unitId, 'package');
assert.strictEqual(amount.reconstruct(200, chicken).unitId, 'g100');
assert.strictEqual(amount.reconstruct(200, chicken).count, 2);
assert.strictEqual(amount.reconstruct(230, chicken).unitId, 'g1');
assert.strictEqual(amount.reconstruct(230, chicken).count, 230);

assert.strictEqual(amount.totalGrams(1, 230), 230);
assert.strictEqual(amount.totalGrams(1, '230'), 230);
assert.strictEqual(amount.totalGrams(1, '230,5'), 230.5);
assert.strictEqual(amount.totalGrams(41.5, '1,5'), 62.3);
assert.strictEqual(amount.totalGrams(7.6, 30), 228);
assert.strictEqual(amount.totalGrams(45, 0), null);
assert.strictEqual(amount.totalGrams(45, ''), null);

console.log('amount.test.js ok');
