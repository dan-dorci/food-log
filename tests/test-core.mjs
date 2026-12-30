// Pure logic: search, amounts, barcodes, lookups, AI export. node tests/test-core.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
globalThis.fetch = async (u) => new Response(readFileSync(new URL(u, root)));
const F = await import('../js/foods.js');
const L = await import('../js/lookup.js');
const { buildAIExport } = await import('../js/aiexport.js');
const { KEYS, SECTIONS, daily, standing } = await import('../js/nutrients.js');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.error('FAIL:', name, '\n ', e.message); } };
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} !~ ${b}`);

const common = await F.loadCommon();
const top = (q) => F.search(common, q)[0]?.name;
for (const [q, want] of [['banana', 'Banana'], ['bananas', 'Banana'], ['egg', 'Egg, whole, raw'], ['eggs', 'Egg, whole, raw'], ['coffee', 'Coffee, black'],
  ['strawberry', 'Strawberries'], ['tomatoes', 'Tomato'], ['white rice', 'Rice, white, cooked'], ['apple', 'Apple'], ['milk', 'Milk, whole'],
  ['chicken', 'Chicken breast, cooked, no skin'], ['peanut butter', 'Peanut butter'], ['ban', 'Banana'], ['pizza', 'Pizza, cheese'], ['avocado', 'Avocado'], ['oatmeal', 'Oatmeal, cooked'], ['butter', 'Butter'], ['cheese', 'Cheese, cheddar'], ['bread', 'Bread, white'], ['olive oil', 'Olive oil'], ['potato', 'Potato, baked, with skin']])
  await t(`search ${q}`, () => assert.equal(top(q), want));
await t('nonsense finds nothing', () => assert.equal(F.search(common, 'zzqx').length, 0));

const banana = F.search(common, 'banana')[0];
await t('defaults to a medium banana, a large egg', () => { assert.match(banana.portions[0][0], /^medium/); assert.equal(F.search(common, 'egg')[0].portions[0][0], 'large'); });
await t('banana numbers and micros', () => { const n = F.nutrientsFor(banana, 136); near(n.kcal, 121.04); near(n.potassium, 358 * 1.36, 1); near(n.vitamin_c, 8.7 * 1.36, 0.1); });
await t('every row has all columns', () => common.forEach((c) => c.food.portions.forEach(([l, g]) => assert.ok(l && g > 0))));
await t('qty parsing', () => { assert.deepEqual(['1.5', '1,5', '1/2', '1 1/2', '', 'x', '0', '-1', '1/0'].map(F.parseQty), [1.5, 1.5, 0.5, 1.5, null, null, null, null, null]); });
await t('missing is counted, not zeroed', () => {
  const f = { per: { qty: 100, unit: 'g' }, n: { kcal: 50 }, portions: [] };
  const { sum, missing } = F.totals([{ food: banana, amount: 100 }, { food: f, amount: 100 }]);
  near(sum.kcal, 139); assert.equal(missing.iron, 1); assert.ok(!missing.kcal);
});
await t('nutrient table covers everything once', () => {
  assert.deepEqual(SECTIONS.flatMap((s) => s.rows.map(([k]) => k)).sort(), KEYS.filter((k) => k !== 'kcal').sort());
  assert.deepEqual(['fiber', 'sodium', 'iron', 'sat_fat', 'fat'].map((k) => daily(k).kind), ['aim', 'limit', 'aim', 'limit', null]);
  assert.equal(daily('protein', { protein: 150 }).amount, 150); assert.equal(daily('protein').amount, 50);
});
await t('bars: gray, then green at the target, red past a limit', () => {
  assert.deepEqual([17, 18, 45, 46].map((v) => standing('iron', v)), ['', 'met', 'met', 'over']);
  assert.deepEqual([2300, 2301].map((v) => standing('sodium', v)), ['', 'over']);
  assert.equal(standing('vitamin_a', 9000), 'met'); assert.equal(standing('fat', 500), ''); assert.equal(standing('iron', undefined), '');
});
await t('calorie goal follows macros', () => {
  assert.equal(F.withCalories({ kcal: 2000, protein: 150, carbs: 200, fat: 60 }).kcal, 1940);
  assert.equal(F.withCalories({ kcal: 2000, protein: 150, carbs: null, fat: 60 }).kcal, 2000);
});
await t('barcodes', () => {
  assert.equal(F.normalizeBarcode('049000028911'), '0049000028911');
  assert.equal(F.normalizeBarcode('3017620422003'), '3017620422003');
  assert.equal(F.normalizeBarcode('3017620422004'), null);
  assert.equal(F.normalizeBarcode('04252614'), '0042100005264'); // UPC-E → UPC-A 042100005264
  assert.equal(F.normalizeBarcode('96385074'), '96385074'); // EAN-8
  assert.equal(F.normalizeBarcode('123'), null);
});

// Shapes captured from the live API
const oats = { code: '030000010402', product_name: 'Quaker\tOld Fashioned Oats', brands: 'Quaker Oats', serving_size: '0.5 cup dry (40 g)', serving_quantity: 40, serving_quantity_unit: 'g', product_quantity: 1190.68, product_quantity_unit: 'g', nutrition_data_per: '100g',
  nutriments: { 'energy-kcal_100g': 375, proteins_100g: 12.5, carbohydrates_100g: 67.5, fat_100g: 7.5, fiber_100g: 10, iron_100g: 0.00375, sodium_100g: 0, potassium_100g: 0.375, 'vitamin-d_100g': 0 } };
await t('Open Food Facts units', () => {
  const f = L.fromOFF(oats), n = F.nutrientsFor(f, f.portions[0][1]);
  assert.equal(f.name, 'Quaker Old Fashioned Oats'); assert.equal(f.barcode, '0030000010402');
  near(n.kcal, 150); near(n.iron, 1.5); near(n.potassium, 150); assert.equal(n.sodium, 0); assert.equal(n.zinc, undefined);
  assert.equal(F.looksWrong(f), false);
});
await t('drinks use ml, kJ converts, per-serving-only works', () => {
  const d = L.fromOFF({ code: '049000028911', product_name: 'Cola', serving_size: '1 can (354.9 mL)', serving_quantity: 354.9, serving_quantity_unit: 'ml', nutrition_data_per: '100ml', nutriments: { 'energy-kj_100g': 180, caffeine_100g: 0.01296 } });
  assert.equal(d.per.unit, 'ml'); near(d.n.kcal, 43.02); near(F.nutrientsFor(d, 354.9).caffeine, 46, 0.1);
  const s = L.fromOFF({ code: '3017620422003', nutriments: { 'energy-kcal_serving': 90, proteins_serving: 3 } });
  assert.equal(s.per.unit, 'serving'); assert.equal(F.nutrientsFor(s, 2).kcal, 180);
});
await t('wrong numbers are flagged', () => {
  const mk = (kcal, protein, carbs, fat) => ({ per: { qty: 100, unit: 'g' }, n: { kcal, protein, carbs, fat } });
  assert.equal(F.looksWrong(mk(1500, 6, 57, 31)), true); assert.equal(F.looksWrong(mk(539, 6.3, 57.5, 30.9)), false);
  assert.equal(F.looksWrong(mk(20, 6, 57, 31)), true); assert.equal(F.looksWrong(mk(89, 1, 23, 0.3)), false);
});
const fdc = { fdcId: 9, description: 'OATS, WHOLE', gtinUpc: '030000010402', brandOwner: 'Q', servingSize: 40, servingSizeUnit: 'g', householdServingFullText: '0.5 cup', foodNutrients: [{ nutrientNumber: '208', value: 375 }, { nutrientNumber: '303', value: 3.75 }, { nutrientNumber: '324', value: 80 }] };
const net = (routes) => { globalThis.fetch = async (u) => { const h = new URL(u).host; const r = routes[h]; if (!r) throw new TypeError('offline'); return new Response(JSON.stringify(r[1]), { status: r[0] }); }; };
const O = 'world.openfoodfacts.org', U = 'api.nal.usda.gov';
await t('lookup order and failures', async () => {
  const code = '0030000010402';
  net({ [O]: [200, { product: oats }] }); assert.equal((await L.lookupBarcode(code)).food.source, 'off');
  net({ [O]: [404, { status: 0 }], [U]: [200, { foods: [{ gtinUpc: '1' }, fdc] }] });
  const u = (await L.lookupBarcode(code)).food; assert.equal(u.source, 'usda-branded'); assert.equal(u.n.vitamin_d, 2); assert.equal(u.name, 'Oats, Whole');
  net({ [O]: [404, {}], [U]: [200, { foods: [] }] }); assert.deepEqual(await L.lookupBarcode(code), { incomplete: false });
  net({ [O]: [404, {}], [U]: [429, {}] }); assert.deepEqual(await L.lookupBarcode(code), { incomplete: true });
  net({ [O]: [200, { product: { ...oats, nutriments: {} } }], [U]: [429, {}] }); assert.ok((await L.lookupBarcode(code)).partial);
  net({}); await assert.rejects(L.lookupBarcode(code), /offline/);
});

await t('brand search falls back to USDA', async () => {
  net({ [O]: [503, {}], [U]: [200, { foods: [fdc] }] }); assert.equal((await L.searchOnline('oats'))[0].source, 'usda-branded');
  net({ [O]: [200, { products: [oats] }] }); assert.equal((await L.searchOnline('oats'))[0].source, 'off');
  net({}); await assert.rejects(L.searchOnline('oats'));
});

await t('AI export is complete and parseable', () => {
  const odd = { ...L.fromOFF(oats), name: 'Oats, "old" style' };
  const doc = { completed: { '2026-01-01': 'x' }, settings: { goals: { kcal: 2000, protein: 150 } }, foods: { [banana.id]: banana, [odd.id]: odd }, entries: [
    { id: 'c', date: '2026-01-03', time: '08:00', foodId: odd.id, qty: 1, portion: 'serving, big', amount: 40 },
    { id: 'a', date: '2026-01-01', time: '', foodId: odd.id, qty: 2, portion: 'serving', amount: 80 },
    { id: 'b', date: '2026-01-01', time: '09:05', foodId: banana.id, qty: 1, portion: 'large', amount: 136, eyeballed: true }] };
  const { text, json, days, entries } = buildAIExport(doc, { today: '2026-01-03' });
  assert.equal(days, 2); assert.equal(entries, 3);
  const tables = [...text.matchAll(/```csv\n([\s\S]*?)\n```/g)].map((m) => m[1].split('\n').map((l) => [...`${l},`.matchAll(/("(?:[^"]|"")*"|[^,]*),/g)].map((x) => x[1])));
  assert.equal(tables.length, 3);
  for (const rows of tables) for (const r of rows) assert.equal(r.length, rows[0].length, r.join('|'));
  const [daily, log, foods] = tables, at = (rows, r, c) => rows[r][rows[0].indexOf(c)];
  assert.equal(daily.length, 3); assert.equal(log.length, 4); assert.equal(foods.length, 3);
  near(+at(daily, 1, 'calories_kcal'), 421, 0.1); near(+at(daily, 1, 'iron_mg'), 3 + 0.26 * 1.36, 0.01);
  assert.match(at(daily, 1, 'not_reported_by_all_foods'), /zinc/);
  assert.equal(at(daily, 2, 'zinc_mg'), ''); assert.equal(at(log, 1, 'food'), 'Banana');
  for (const k of KEYS) assert.ok(daily[0].some((c) => c.startsWith(k === 'kcal' ? 'calories' : `${k}_`)), k);
  const j = JSON.parse(json);
  assert.deepEqual([j.daily_totals.length, j.food_log.length, j.foods.length], [2, 3, 2]);
  assert.equal(j.daily_goals.calories_kcal, 2000); assert.equal(j.daily_totals[1].zinc_mg, null);
  assert.ok(j.daily_totals[0].not_reported_by_all_foods.includes('zinc_mg'));
  assert.deepEqual(j.daily_totals.map((d) => d.day_complete), [true, false]); assert.equal(at(daily, 1, 'day_complete'), 'true'); assert.match(j.about, /1 marked complete/);
  assert.ok(j.food_log.some((e) => e.time === null)); assert.equal(j.foods[1].food, 'Oats, "old" style');
  assert.deepEqual(j.food_log.map((e) => e.time), ['09:05', null, '08:00']);
  assert.deepEqual(j.food_log.map((e) => e.eyeballed), [true, false, false]);
  near(j.daily_totals[0].eyeballed_calories_kcal, 121); assert.equal(j.daily_totals[1].eyeballed_calories_kcal, 0);
  // the documented join reproduces the daily total
  const food = Object.fromEntries(j.foods.map((f) => [f.food_id, f]));
  near(j.food_log.filter((e) => e.date === '2026-01-01').reduce((s, e) => s + (food[e.food_id].potassium_mg * e.amount) / food[e.food_id].per_amount, 0), j.daily_totals[0].potassium_mg, 0.5);
  JSON.parse(buildAIExport({ ...doc, entries: [] }, { today: '2026-01-03' }).json);
  assert.equal(buildAIExport(doc, { from: '2026-01-02', today: '2026-01-03' }).entries, 1);
});

await t('service worker lists every shipped file', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = [...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  for (const f of listed) assert.ok(existsSync(new URL(f, root)), `missing ${f}`);
  for (const d of ['js', 'js/views', 'css', 'data', 'icons']) for (const f of readdirSync(new URL(d, root))) if (f.includes('.')) assert.ok(listed.includes(`${d}/${f}`), `not precached: ${d}/${f}`);
});
console.log(`core: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
