// The "share with AI" export, in two forms built from the same three tables:
//   json — the shared file: flat records, so json.load + DataFrame just works
//   text — for pasting into a chat: the same tables as CSV, which is much shorter
// Foods are listed once with full nutrients and referenced from the log by food_id.
import { NUTRIENTS, byKey } from './nutrients.js';
import { nutrientsFor, totals, byTime } from './foods.js';

const round = (v) => (v == null ? null : Number(v.toPrecision(4)));
const cell = (v) => {
  if (v == null) return '';
  if (Array.isArray(v)) return v.join(' ');
  if (typeof v === 'number') return String(v);
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
const csv = (cols, rows) => '```csv\n' + [cols, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n```';
// One record per line keeps the file readable and easy to search.
const records = (cols, rows) => (rows.length ? `[\n    ${rows.map((r) => JSON.stringify(Object.fromEntries(cols.map((c, i) => [c, r[i]])))).join(',\n    ')}\n  ]` : '[]');
const col = (x) => (x.key === 'kcal' ? 'calories_kcal' : `${x.key}_${x.unit}`);
const COLS = NUTRIENTS.map(col);
const SOURCES = { usda: 'USDA', 'usda-branded': 'USDA branded', off: 'Open Food Facts', mine: 'entered from label' };
const DAILY = ['date', 'day_complete', 'entries', 'eyeballed_calories_kcal', ...COLS, 'not_reported_by_all_foods'];
const LOG = ['date', 'time', 'food_id', 'food', 'eyeballed', 'portion', 'amount', 'amount_unit', 'calories_kcal', 'protein_g', 'carbs_g', 'fat_g'];
const FOODS = ['food_id', 'food', 'brand', 'source', 'per_amount', 'per_unit', ...COLS];

// from: first date to include ("YYYY-MM-DD") or null for everything.
export function buildAIExport(doc, { from = null, today }) {
  const entries = doc.entries.filter((e) => !from || e.date >= from)
    .map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || byTime(a, b) || i - j).map(([e]) => e);
  const dates = [...new Set(entries.map((e) => e.date))];
  const ids = [...new Set(entries.map((e) => e.foodId))];
  const short = new Map(ids.map((id, i) => [id, `F${i + 1}`]));

  const daily = dates.map((date) => {
    const items = entries.filter((e) => e.date === date).map((e) => ({ food: doc.foods[e.foodId], amount: e.amount }));
    const { sum, missing } = totals(items);
    const guessed = entries.reduce((s, e) => s + (e.date === date && e.eyeballed ? nutrientsFor(doc.foods[e.foodId], e.amount).kcal || 0 : 0), 0);
    return [date, !!doc.completed?.[date], items.length, round(guessed), ...NUTRIENTS.map((x) => round(sum[x.key])), NUTRIENTS.filter((x) => missing[x.key]).map(col)];
  });
  const log = entries.map((e) => {
    const f = doc.foods[e.foodId], n = nutrientsFor(f, e.amount);
    return [e.date, e.time || null, short.get(e.foodId), f.name, !!e.eyeballed, `${round(e.qty)} x ${e.portion}`, round(e.amount), f.per.unit, round(n.kcal), round(n.protein), round(n.carbs), round(n.fat)];
  });
  const foods = ids.map((id) => {
    const f = doc.foods[id];
    return [short.get(id), f.name, f.brand || null, SOURCES[f.source] + (f.corrected ? ' (corrected by me)' : ''), f.per.qty, f.per.unit, ...NUTRIENTS.map((x) => round(f.n[x.key]))];
  });
  const goals = Object.entries(doc.settings.goals).filter(([, v]) => v);
  const summary = dates.length
    ? `Covers ${dates[0]} to ${dates[dates.length - 1]}: ${dates.length} logged days (${dates.filter((d) => doc.completed?.[d]).length} marked complete), ${entries.length} entries, ${ids.length} different foods.`
    : 'No entries in this period.';
  const notes = (blank) => [
    'Three tables: daily_totals, food_log, and foods (each food once, with full nutrients). Units are in the column names.',
    `Dates and times are my local time. time is when I ate, as best I recorded it: it starts as the moment I logged the food and I can correct it, so treat it as approximate. A ${blank} time is unknown.`,
    'A date with no row was not logged. It does not mean I ate nothing. Leave those days out of averages.',
    'day_complete true means I explicitly marked that day as fully logged. false means I did not: it may be missing food, or I may have forgotten to mark it. Prefer complete days for averages and trends, and say so if you use the others.',
    `A ${blank} nutrient means the source did not report it, not zero. In daily_totals, not_reported_by_all_foods names nutrients that at least one food that day did not report, so the real total for those may be higher. Packaged foods often report only what is on the label.`,
    'eyeballed true means I guessed the food or the amount, for example at a restaurant, with no barcode or food scale. Treat those numbers as rough. false means I did not mark it as a guess. In daily_totals, eyeballed_calories_kcal is how many of that day\'s calories came from eyeballed entries: the higher it is, the less exact the whole day is.',
    'To get any nutrient for one log entry: join food_log to foods on food_id, then nutrient x amount / per_amount.',
  ];

  const text = `# My food log

Exported ${today}. ${summary}

## How to read this
${notes('blank').map((n) => `- ${n}`).join('\n')}
- My daily goals: ${goals.length ? goals.map(([k, v]) => `${byKey[k].label} ${v} ${byKey[k].unit}`).join(', ') : 'none set'}.

## daily_totals
${csv(DAILY, daily)}

## food_log
${csv(LOG, log)}

## foods (nutrients per per_amount)
${csv(FOODS, foods)}
`;
  const json = `{
  "about": ${JSON.stringify(`My personal food log. ${summary}`)},
  "exported": ${JSON.stringify(today)},
  "how_to_read": ${JSON.stringify(notes('null'))},
  "daily_goals": ${JSON.stringify(Object.fromEntries(goals.map(([k, v]) => [col(byKey[k]), v])))},
  "daily_totals": ${records(DAILY, daily)},
  "food_log": ${records(LOG, log)},
  "foods": ${records(FOODS, foods)}
}
`;
  return { text, json, days: dates.length, entries: entries.length };
}
