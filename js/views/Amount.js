import { html, useState, useEffect, navigate, replaceNav, goBack, enc, dateKey, timeKey, dateLabel, Eye, TopBar } from '../ui.js';
import * as state from '../state.js';
import { nutrientsFor, portionsFor, parseQty, looksWrong } from '../foods.js';
import { fmt } from '../nutrients.js';
import { NutrientTable } from './NutrientTable.js';

const SOURCE = { usda: 'USDA', 'usda-branded': 'USDA branded foods', off: 'Open Food Facts', mine: 'your label entry' };

// Choose how much. Used for both a new entry (foodId) and an existing one (entryId).
export function Amount({ foodId, entryId, date }) {
  const entry = entryId ? state.getEntry(entryId) : null;
  const food = state.getFood(entry ? entry.foodId : foodId);
  const gone = !food;
  useEffect(() => { if (gone) replaceNav('/'); }, [gone]); // e.g. reloaded mid-way, or just deleted
  const portions = food ? portionsFor(food) : [];
  const last = entry || (food && state.lastEntryFor(food.id));
  const known = last && portions.some(([l]) => l === last.portion);
  const [portion, setPortion] = useState(known ? last.portion : portions[0]?.[0]);
  const [qty, setQty] = useState(known ? String(last.qty) : ['g', 'ml'].includes(portions[0]?.[0]) ? '100' : '1');
  const [eyeballed, setEyeballed] = useState(!!entry?.eyeballed);
  // Today's new entries follow the clock until a time is picked; past days start blank.
  const [time, setTime] = useState(entry ? entry.time || '' : null);
  const now = !entry && date === dateKey() ? timeKey() : '';
  if (gone) return null;

  // The label can change underneath when the food's numbers are corrected.
  const [label, size] = portions.find(([l]) => l === portion) || portions[0];
  const q = parseQty(qty);
  const amount = q ? q * size : 0;
  const n = nutrientsFor(food, amount);
  const save = () => {
    const fields = { qty: q, portion: label, amount, time: time ?? now, eyeballed };
    if (entry) { state.updateEntry(entry.id, fields); goBack('/'); return; }
    state.addEntry({ date, foodId: food.id, ...fields });
    navigate(date === dateKey() ? '/' : `/today/${date}`);
  };
  const pick = (l) => {
    const small = (x) => ['g', 'ml'].includes(x);
    if (small(l) !== small(label)) setQty(small(l) ? String(Math.round(amount) || 100) : '1');
    setPortion(l);
  };
  const editTo = `/label/${entry ? entry.date : date}/${enc(food.id)}`;
  return html`
    <${TopBar} title=${entry ? 'Edit' : `Add to ${dateLabel(date)}`} back="/" />
    <div class="screen">
      <div class="foodhead"><div class="name">${food.name}</div>
        <div class="sub">${food.brand ? `${food.brand} · ` : ''}${SOURCE[food.source]}${food.corrected ? ', corrected by you' : ''}</div></div>
      ${!food.corrected && food.source !== 'mine' && looksWrong(food) && html`<p class="note warn">These numbers don't add up. Check them against the package, and tap “Fix the numbers” if they're off.</p>`}
      <div class="card">
        <label class="field">How many<input class="qty" inputmode="decimal" value=${qty} onFocus=${(e) => e.target.select()} onInput=${(e) => setQty(e.target.value)} /></label>
        <label class="field">Of what<select value=${label} onChange=${(e) => pick(e.target.value)}>
          ${portions.map(([l, s]) => html`<option value=${l} selected=${l === label}>${l}${food.per.unit === 'serving' || s === 1 || /\d\s*(g|ml)\b/i.test(l) ? '' : ` (${fmt(s)} ${food.per.unit})`}</option>`)}</select></label>
        <label class="field">Time eaten${entry || now ? '' : ' (optional)'}<input type="time" value=${time ?? now} onInput=${(e) => setTime(e.target.value.slice(0, 5))} /></label>
        <button class=${`eyeball ${eyeballed ? 'on' : ''}`} role="switch" aria-checked=${String(eyeballed)} onClick=${() => setEyeballed(!eyeballed)}>
          <${Eye} /><span class="grow">Eyeballed<small>${eyeballed ? 'Marked as a guess, not measured' : 'Tap if this is a guess, not measured'}</small></span><span class="knob"></span></button>
      </div>
      <div class="card">
        <div class="bigkcal"><b>${fmt(Math.round(n.kcal || 0))}</b> <span>calories</span></div>
        <div class="macros">${['protein', 'carbs', 'fat'].map((k) => html`<div class=${k}><b>${n[k] == null ? '–' : `${fmt(n[k])} g`}</b><span>${k}</span></div>`)}</div>
      </div>
      <button class="btn-solid" disabled=${!q} onClick=${save}>${entry ? 'Save' : 'Add'}</button>
      <div class="row">
        <button class="grow" onClick=${() => navigate(editTo)}>Fix the numbers</button>
        ${entry && html`<button class="grow danger" onClick=${() => { state.deleteEntry(entry.id); goBack('/'); }}>Delete entry</button>`}
      </div>
      <${NutrientTable} n=${n} hideEmpty />
    </div>`;
}
