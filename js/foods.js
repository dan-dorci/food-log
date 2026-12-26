// Pure food logic: amounts, totals, search, barcode normalising.
//
// Food:  { id, source: 'usda'|'usda-branded'|'off'|'mine', name, brand, barcode,
//          per: { qty, unit: 'g'|'ml'|'serving' }, n: { nutrientKey: amount per `per` },
//          portions: [[label, amount in per.unit], ...] }
// Entry: { id, date, time, foodId, qty, portion, amount }   amount = total in per.unit
// A key absent from `n` means "not reported" — never treat it as zero.
import { KEYS } from './nutrients.js';

// By time of day; entries without a time come last, in the order they were added.
export const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99');

export function nutrientsFor(food, amount) {
  const out = {};
  for (const k of KEYS) if (food.n[k] != null) out[k] = (food.n[k] * amount) / food.per.qty;
  return out;
}

// { sum: {key: total}, missing: {key: how many foods didn't report it} }
export function totals(items) {
  const sum = {}, missing = {};
  for (const { food, amount } of items) {
    const n = nutrientsFor(food, amount);
    for (const k of KEYS) {
      if (n[k] == null) missing[k] = (missing[k] || 0) + 1;
      else sum[k] = (sum[k] || 0) + n[k];
    }
  }
  return { sum, missing };
}

export function portionsFor(food) {
  const extra = { g: [['g', 1], ['oz', 28.35]], ml: [['ml', 1], ['fl oz', 29.574]], serving: [] }[food.per.unit];
  const own = food.portions.filter(([l]) => !extra.some(([x]) => x === l));
  return [...own, ...extra];
}

// With all three macro goals set, the calorie goal follows from them (4/4/9 kcal per gram).
export const macrosSet = (g) => !!(g.protein && g.carbs && g.fat);
export const withCalories = (g) => (macrosSet(g) ? { ...g, kcal: Math.round(4 * g.protein + 4 * g.carbs + 9 * g.fat) } : g);

// "1.5", "1,5", "1/2", "1 1/2" → number, or null
export function parseQty(s) {
  const t = String(s).trim().replace(',', '.');
  const f = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  const v = f ? Number(f[1] || 0) + f[2] / f[3] : t === '' ? NaN : Number(t);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// Crowdsourced numbers are sometimes wrong. True when calories don't roughly
// match the macros, or exceed what is physically possible.
export function looksWrong(food) {
  const { kcal, protein, carbs, fat } = food.n;
  if (food.per.unit !== 'serving' && kcal / food.per.qty > 9.1) return true;
  if ([kcal, protein, carbs, fat].some((v) => v == null)) return false;
  const est = 4 * protein + 4 * carbs + 9 * fat;
  const low = est - 4 * carbs; // fibre and sugar alcohols can count for ~nothing
  const slack = Math.max(food.per.qty * 0.3, est * 0.25, 10);
  return kcal > est + slack && !food.n.alcohol ? true : kcal < low - slack;
}

// ---------- the built-in USDA list ----------
let common = null;
export async function loadCommon() {
  if (!common) {
    const res = await fetch('./data/common-foods.json');
    if (!res.ok) throw new Error('food list unavailable');
    common = (await res.json()).map(([id, name, vals, portions, rank]) => ({
      rank,
      words: name.toLowerCase().match(/[a-z0-9%]+/g) || [],
      food: {
        id: `usda:${id}`, source: 'usda', name, brand: '', barcode: null, per: { qty: 100, unit: 'g' },
        n: Object.fromEntries(KEYS.map((k, i) => [k, vals[i]]).filter(([, v]) => v != null)), portions,
      },
    }));
  }
  return common;
}

const stem = (w) => {
  if (w.length <= 3 || w.endsWith('ss')) return w;
  if (w.endsWith('ies')) return w.slice(0, -3);
  if (w.endsWith('oes')) return w.slice(0, -2);
  if (w.endsWith('s') || w.endsWith('y')) return w.slice(0, -1);
  return w;
};

// Lower is better; null = no match. Whole words beat prefixes ("egg" before "eggplant").
function score(words, q) {
  let s = 0;
  for (const w of q) {
    const st = stem(w);
    const i = words.findIndex((x) => stem(x) === st);
    if (i >= 0) { s += Math.min(i, 5); continue; }
    const j = words.findIndex((x) => x.startsWith(w) || x.startsWith(st));
    if (j < 0) return null;
    s += 10 + Math.min(j, 5);
  }
  return s;
}

export function search(list, query, limit = 30) {
  const q = query.toLowerCase().match(/[a-z0-9%]+/g);
  if (!q) return [];
  const hits = [];
  for (const it of list) {
    const s = score(it.words, q);
    if (s == null) continue;
    const bonus = it.rank ? -40 : (it.words.includes('raw') ? -2 : 0) + it.words.length * 0.3;
    hits.push([s + bonus, it.rank || 999, it.food]);
  }
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map((h) => h[2]);
}

export const indexFood = (food) => ({
  rank: 0, food, words: `${food.name} ${food.brand || ''}`.toLowerCase().match(/[a-z0-9%]+/g) || [],
});

// ---------- barcodes ----------
export function checkDigitOk(code) {
  const d = [...code].map(Number).reverse();
  return d.reduce((s, v, i) => s + v * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

function expandUpcE(c) { // 8 digits: number system, 6 digits, check
  const [s, a, b, x, y, z, t, chk] = c;
  const body = t <= '2' ? a + b + t + '0000' + x + y + z
    : t === '3' ? a + b + x + '00000' + y + z
    : t === '4' ? a + b + x + y + '00000' + z
    : a + b + x + y + z + '0000' + t;
  return s + body + chk;
}

// → 13 digits (or 8 for EAN-8), or null if it isn't a valid product barcode.
export function normalizeBarcode(raw, format = '') {
  let c = String(raw).replace(/\D/g, '');
  if (c.length === 8 && (/UPC-?E/i.test(format) || (!format && /^[01]/.test(c)))) {
    const full = expandUpcE(c);
    if (checkDigitOk(full)) c = full;
  }
  if (c.length === 14 && c[0] === '0') c = c.slice(1);
  if (![8, 12, 13].includes(c.length) || !checkDigitOk(c)) return null;
  return c.length === 12 ? `0${c}` : c;
}
