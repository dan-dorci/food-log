// Online lookups. Open Food Facts first, USDA branded foods second. Only the
// barcode or the typed words are ever sent.
import { NUTRIENTS } from './nutrients.js';
import { normalizeBarcode } from './foods.js';

const OFF = 'https://world.openfoodfacts.org';
const FDC = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,product_quantity,product_quantity_unit,nutrition_data_per,nutriments';
const PER_GRAM = { g: 1, mg: 1e3, mcg: 1e6 };
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function getJSON(url, okStatuses = []) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok && !okStatuses.includes(res.status)) {
      const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e;
    }
    return await res.json();
  } finally { clearTimeout(t); }
}

// Open Food Facts stores every nutrient in grams (energy in kcal).
export function fromOFF(p) {
  const raw = p.nutriments || {};
  const read = (suffix) => {
    const n = {};
    for (const x of NUTRIENTS) {
      if (!x.off) continue;
      let v = num(raw[`${x.off}_${suffix}`]);
      if (x.key === 'kcal') { if (v == null) { const kj = num(raw[`energy-kj_${suffix}`]); v = kj == null ? null : kj / 4.184; } }
      else if (v != null) v *= PER_GRAM[x.unit];
      if (v != null) n[x.key] = v;
    }
    return n;
  };
  const sq = num(p.serving_quantity) || null;
  const sizeText = clean(p.serving_size);
  let n = read('100g'), per, portions = [];
  if (n.kcal == null && read('serving').kcal != null) {
    n = read('serving'); per = { qty: 1, unit: 'serving' };
    portions = [[sizeText ? `serving (${sizeText})` : 'serving', 1]];
  } else {
    const unit = p.serving_quantity_unit === 'ml' || p.nutrition_data_per === '100ml' ? 'ml' : 'g';
    per = { qty: 100, unit };
    if (sq) portions.push([sizeText ? `serving (${sizeText})` : `serving (${sq} ${unit})`, sq]);
    const pack = num(p.product_quantity);
    if (pack && pack !== sq && (p.product_quantity_unit || 'g') === unit) portions.push([`whole package (${Math.round(pack)} ${unit})`, pack]);
  }
  const barcode = normalizeBarcode(p.code || '', 'EAN13') || clean(p.code) || null;
  return { id: `off:${barcode}`, source: 'off', name: clean(p.product_name) || 'Unnamed product', brand: clean(p.brands).split(',')[0], barcode, per, n, portions };
}

export function fromFDC(f) {
  const got = {};
  for (const x of f.foodNutrients || []) got[x.nutrientNumber] = num(x.value);
  const n = {};
  for (const x of NUTRIENTS) if (x.usda && got[x.usda] != null) n[x.key] = got[x.usda];
  if (n.vitamin_d == null && got['324'] != null) n.vitamin_d = got['324'] / 40; // IU → mcg
  const unit = /^ml/i.test(f.servingSizeUnit || '') ? 'ml' : 'g';
  const sq = num(f.servingSize);
  const text = clean(f.householdServingFullText);
  const barcode = normalizeBarcode(f.gtinUpc || '', 'EAN13');
  const title = clean(f.description).toLowerCase().replace(/(^|[\s(-])[a-z]/g, (m) => m.toUpperCase());
  return {
    id: `usdab:${barcode || f.fdcId}`, source: 'usda-branded', name: title, brand: clean(f.brandName || f.brandOwner), barcode,
    per: { qty: 100, unit }, n, portions: sq ? [[`serving (${text ? `${text}, ` : ''}${sq} ${unit})`, sq]] : [],
  };
}

// → { food } | { partial } (product known, calories missing) | {} (not found).
// Throws Error('offline') when neither database could be reached.
export async function lookupBarcode(code, usdaKey) {
  let partial = null, failed = 0;
  try {
    const d = await getJSON(`${OFF}/api/v2/product/${code}.json?fields=${FIELDS}`, [404]);
    if (d.product) {
      const food = fromOFF({ ...d.product, code });
      if (food.n.kcal != null) return { food };
      partial = food;
    }
  } catch { failed++; }
  try {
    const d = await getJSON(`${FDC}?api_key=${encodeURIComponent(usdaKey || 'DEMO_KEY')}&dataType=Branded&pageSize=10&query=${code.replace(/^0+/, '')}`);
    const hit = (d.foods || []).find((f) => normalizeBarcode(f.gtinUpc || '', 'EAN13') === code);
    if (hit) { const food = fromFDC(hit); if (food.n.kcal != null) return { food }; }
  } catch { failed++; }
  if (partial) return { partial };
  if (failed === 2) throw new Error('offline');
  return { incomplete: failed > 0 };
}

// Brand search. Open Food Facts' search is often overloaded, so USDA covers for it.
export async function searchOnline(text, usdaKey) {
  const usable = (list) => list.filter((f) => f.n.kcal != null && f.barcode);
  const q = encodeURIComponent(text);
  let off = null;
  try {
    off = usable(((await getJSON(`${OFF}/cgi/search.pl?json=1&page_size=25&search_terms=${q}&fields=${FIELDS}`)).products || []).map(fromOFF));
    if (off.length) return off;
  } catch { /* try USDA */ }
  try {
    const d = await getJSON(`${FDC}?api_key=${encodeURIComponent(usdaKey || 'DEMO_KEY')}&dataType=Branded&pageSize=25&query=${q}`);
    return usable((d.foods || []).map(fromFDC));
  } catch (e) { if (off) return off; throw e; }
}
