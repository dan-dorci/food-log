// Every nutrient the app tracks, in the fixed order used by
// data/common-foods.json (rebuild it if you reorder or add).
//   usda = USDA nutrient number · off = Open Food Facts name
//   dv = FDA daily value for adults (caffeine: the FDA's suggested upper limit)
// A nutrient missing from a food means "not reported", never zero.

const n = (key, label, unit, group, usda, off, dv) => ({ key, label, unit, group, usda, off, dv });

export const NUTRIENTS = [
  n('kcal', 'Calories', 'kcal', 'main', '208', 'energy-kcal', null),
  n('protein', 'Protein', 'g', 'main', '203', 'proteins', 50),
  n('carbs', 'Carbs', 'g', 'main', '205', 'carbohydrates', 275),
  n('fat', 'Fat', 'g', 'main', '204', 'fat', 78),
  n('fiber', 'Fiber', 'g', 'detail', '291', 'fiber', 28),
  n('sugar', 'Sugars', 'g', 'detail', '269', 'sugars', null),
  n('added_sugar', 'Added sugars', 'g', 'detail', '539', 'added-sugars', 50),
  n('sat_fat', 'Saturated fat', 'g', 'detail', '606', 'saturated-fat', 20),
  n('mono_fat', 'Monounsaturated', 'g', 'detail', '645', 'monounsaturated-fat', null),
  n('poly_fat', 'Polyunsaturated', 'g', 'detail', '646', 'polyunsaturated-fat', null),
  n('trans_fat', 'Trans fat', 'g', 'detail', '605', 'trans-fat', null),
  n('cholesterol', 'Cholesterol', 'mg', 'detail', '601', 'cholesterol', 300),
  n('sodium', 'Sodium', 'mg', 'mineral', '307', 'sodium', 2300),
  n('potassium', 'Potassium', 'mg', 'mineral', '306', 'potassium', 4700),
  n('calcium', 'Calcium', 'mg', 'mineral', '301', 'calcium', 1300),
  n('iron', 'Iron', 'mg', 'mineral', '303', 'iron', 18),
  n('magnesium', 'Magnesium', 'mg', 'mineral', '304', 'magnesium', 420),
  n('phosphorus', 'Phosphorus', 'mg', 'mineral', '305', 'phosphorus', 1250),
  n('zinc', 'Zinc', 'mg', 'mineral', '309', 'zinc', 11),
  n('copper', 'Copper', 'mg', 'mineral', '312', 'copper', 0.9),
  n('manganese', 'Manganese', 'mg', 'mineral', '315', 'manganese', 2.3),
  n('selenium', 'Selenium', 'mcg', 'mineral', '317', 'selenium', 55),
  n('vitamin_a', 'Vitamin A', 'mcg', 'vitamin', '320', 'vitamin-a', 900),
  n('vitamin_c', 'Vitamin C', 'mg', 'vitamin', '401', 'vitamin-c', 90),
  n('vitamin_d', 'Vitamin D', 'mcg', 'vitamin', '328', 'vitamin-d', 20),
  n('vitamin_e', 'Vitamin E', 'mg', 'vitamin', '323', 'vitamin-e', 15),
  n('vitamin_k', 'Vitamin K', 'mcg', 'vitamin', '430', 'vitamin-k', 120),
  n('vitamin_b1', 'B1 (thiamin)', 'mg', 'vitamin', '404', 'vitamin-b1', 1.2),
  n('vitamin_b2', 'B2 (riboflavin)', 'mg', 'vitamin', '405', 'vitamin-b2', 1.3),
  n('vitamin_b3', 'B3 (niacin)', 'mg', 'vitamin', '406', 'vitamin-pp', 16),
  n('vitamin_b5', 'B5 (pantothenic)', 'mg', 'vitamin', '410', 'pantothenic-acid', 5),
  n('vitamin_b6', 'B6', 'mg', 'vitamin', '415', 'vitamin-b6', 1.7),
  n('folate', 'Folate', 'mcg', 'vitamin', '435', 'vitamin-b9', 400),
  n('vitamin_b12', 'B12', 'mcg', 'vitamin', '418', 'vitamin-b12', 2.4),
  n('choline', 'Choline', 'mg', 'vitamin', '421', 'choline', 550),
  n('caffeine', 'Caffeine', 'mg', 'other', '262', 'caffeine', 400),
  n('alcohol', 'Alcohol', 'g', 'other', '221', null, null),
];

export const KEYS = NUTRIENTS.map((x) => x.key);
export const byKey = Object.fromEntries(NUTRIENTS.map((x) => [x.key, x]));
export const GROUPS = [
  ['main', 'Calories and macros'], ['detail', 'Carb and fat detail'],
  ['mineral', 'Minerals'], ['vitamin', 'Vitamins'], ['other', 'Other'],
];

// How the nutrient table is laid out: [key, indent level]. Level 0 is the section's
// own total and takes the place of its heading.
export const SECTIONS = [
  { title: 'Fat', rows: [['fat', 0], ['sat_fat', 1], ['trans_fat', 1], ['mono_fat', 1], ['poly_fat', 1], ['cholesterol', 1]] },
  { title: 'Carbs', rows: [['carbs', 0], ['fiber', 1], ['sugar', 1], ['added_sugar', 2]] },
  { title: 'Protein', rows: [['protein', 0]] },
  { title: 'Minerals', rows: NUTRIENTS.filter((x) => x.group === 'mineral').map((x) => [x.key, 1]) },
  { title: 'Vitamins', rows: NUTRIENTS.filter((x) => x.group === 'vitamin').map((x) => [x.key, 1]) },
  { title: 'Other', rows: [['caffeine', 1], ['alcohol', 1]] },
];

// 'limit' = try not to go over, 'aim' = try to reach, null = neither.
const LIMIT = new Set(['sat_fat', 'trans_fat', 'cholesterol', 'added_sugar', 'sodium', 'caffeine', 'alcohol']);
const AIM = new Set(['protein', 'fiber', ...NUTRIENTS.filter((x) => ['mineral', 'vitamin'].includes(x.group) && x.key !== 'sodium').map((x) => x.key)]);
// Upper limits (US National Academies UL, adults 19+; calcium drops to 2,000 after 50).
// Left out on purpose: magnesium, B3, folate, vitamin A and vitamin E. Their limits count
// only supplement or added forms, which food data can't tell apart from the natural kind.
export const UPPER = {
  calcium: 2500, iron: 45, phosphorus: 4000, zinc: 40, copper: 10, manganese: 11, selenium: 400,
  vitamin_c: 2000, vitamin_d: 100, vitamin_b6: 100, choline: 3500,
};
export const daily = (k, goals = {}) => ({
  kind: LIMIT.has(k) ? 'limit' : AIM.has(k) ? 'aim' : null, amount: goals[k] || byKey[k].dv, upper: UPPER[k] ?? null,
});
// 'over' (bad: past a limit), 'met' (good: target reached) or '' (gray)
export function standing(k, v, goals) {
  const { kind, amount, upper } = daily(k, goals);
  if (v == null) return '';
  if ((kind === 'limit' && amount && v > amount) || (upper && v > upper)) return 'over';
  return kind === 'aim' && amount && v >= amount ? 'met' : '';
}

// "1,234", "12.3", "0.45" — enough digits to be useful, no more.
export function fmt(v) {
  if (v == null) return '–';
  const a = Math.abs(v);
  const d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
  return Number(v.toFixed(d)).toLocaleString('en-US');
}
