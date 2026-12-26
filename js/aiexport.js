// The "share with AI" file: one Markdown document that explains itself, then
// three CSV tables. Foods are listed once with full nutrients and referenced
// from the log, so nothing is lost and the file stays small enough for a chat.
import { NUTRIENTS, byKey } from './nutrients.js';
import { nutrientsFor, totals } from './foods.js';

const cell = (v) => {
  if (v == null) return '';
  if (typeof v === 'number') return String(Number(v.toPrecision(4)));
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
const csv = (head, rows) => '```csv\n' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n```';
const col = (x) => (x.key === 'kcal' ? 'calories_kcal' : `${x.key}_${x.unit}`);
const COLS = NUTRIENTS.map(col);
const SOURCES = { usda: 'USDA', 'usda-branded': 'USDA branded', off: 'Open Food Facts', mine: 'entered from label' };

// from: first date to include ("YYYY-MM-DD") or null for everything.
export function buildAIExport(doc, { from = null, today }) {
  const entries = doc.entries.filter((e) => !from || e.date >= from)
    .map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || i - j).map(([e]) => e);
  const dates = [...new Set(entries.map((e) => e.date))];
  const ids = [...new Set(entries.map((e) => e.foodId))];
  const short = new Map(ids.map((id, i) => [id, `F${i + 1}`]));

  const daily = dates.map((date) => {
    const items = entries.filter((e) => e.date === date).map((e) => ({ food: doc.foods[e.foodId], amount: e.amount }));
    const { sum, missing } = totals(items);
    return [date, items.length, ...NUTRIENTS.map((x) => sum[x.key]), NUTRIENTS.filter((x) => missing[x.key]).map((x) => x.key).join(' ')];
  });
  const log = entries.map((e) => {
    const f = doc.foods[e.foodId], n = nutrientsFor(f, e.amount);
    return [e.date, e.time || '', short.get(e.foodId), f.name, `${cell(e.qty)} x ${e.portion}`, e.amount, f.per.unit, n.kcal, n.protein, n.carbs, n.fat];
  });
  const foods = ids.map((id) => {
    const f = doc.foods[id];
    return [short.get(id), f.name, f.brand || '', SOURCES[f.source] + (f.corrected ? ' (corrected by me)' : ''), f.per.qty, f.per.unit, ...NUTRIENTS.map((x) => f.n[x.key])];
  });
  const goals = Object.entries(doc.settings.goals).filter(([, v]) => v).map(([k, v]) => `${byKey[k].label} ${v} ${byKey[k].unit}`);

  const text = `# My food log

Exported ${today}. ${dates.length ? `Covers ${dates[0]} to ${dates[dates.length - 1]}: ${dates.length} logged days, ${entries.length} entries, ${ids.length} different foods.` : 'No entries in this period.'}

## How to read this
- Three CSV tables follow: daily totals, the food log, and the foods with full nutrients. Units are in the column names.
- Dates and times are my local time. A blank time means I logged it on a later day.
- **A date with no row was not logged.** It does not mean I ate nothing. Leave those days out of averages.
- **${today} may be incomplete**, because the day may not be over.
- **A blank nutrient means the source did not report it, not zero.** In daily totals, \`not_reported_by_all_foods\` names nutrients that at least one food that day did not report, so the real total for those may be higher. Packaged foods often report only what is on the label.
- To get any nutrient for one log entry: find its food_id in the foods table, then value x amount / per_amount.
- My daily goals: ${goals.length ? goals.join(', ') : 'none set'}.

## Daily totals
${csv(['date', 'entries', ...COLS, 'not_reported_by_all_foods'], daily)}

## Food log
${csv(['date', 'time', 'food_id', 'food', 'portion', 'amount', 'amount_unit', 'calories_kcal', 'protein_g', 'carbs_g', 'fat_g'], log)}

## Foods (nutrients per per_amount)
${csv(['food_id', 'food', 'brand', 'source', 'per_amount', 'per_unit', ...COLS], foods)}
`;
  return { text, days: dates.length, entries: entries.length };
}
