import { html, useState, replaceNav, goBack, enc, TopBar } from '../ui.js';
import * as state from '../state.js';
import { NUTRIENTS, GROUPS, byKey } from '../nutrients.js';

const trim = (v) => String(Number(v.toPrecision(4)));

// Type in a nutrition label, or correct a food. All numbers are per serving,
// the way a label shows them. `from` is a barcode, a food id, or nothing.
export function Label({ date, from }) {
  const isCode = /^\d+$/.test(from || '');
  const old = from && !isCode ? state.getFood(from) : null;
  const saved = old && !!state.getDoc().foods[old.id];
  const weighed = old && old.per.unit !== 'serving';
  const size0 = old ? old.portions[0]?.[1] ?? old.per.qty : null;
  const [f, setF] = useState(() => ({
    name: old?.name || '', brand: old?.brand || '',
    size: weighed ? trim(size0) : '', unit: weighed ? old.per.unit : 'g',
    n: Object.fromEntries(NUTRIENTS.map((x) => [x.key, old?.n[x.key] != null ? trim((old.n[x.key] * size0) / old.per.qty) : ''])),
  }));
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const setN = (k) => (e) => setF((p) => ({ ...p, n: { ...p.n, [k]: e.target.value } }));

  const save = () => {
    const read = (s) => (String(s).trim() === '' ? null : Number(String(s).trim().replace(',', '.')));
    const n = {};
    for (const x of NUTRIENTS) {
      const v = read(f.n[x.key]);
      if (v == null) continue;
      if (!(v >= 0) || !Number.isFinite(v)) return setError(`${x.label} needs to be a number.`);
      n[x.key] = v;
    }
    const size = read(f.size);
    if (!f.name.trim()) return setError('Give it a name.');
    if (n.kcal == null) return setError('Enter the calories.');
    if (size != null && !(size > 0 && Number.isFinite(size))) return setError('The serving size needs to be a number.');
    if (weighed && size == null) return setError(`Enter the serving size in ${old.per.unit}.`);
    const id = old ? old.id : isCode ? `mine:${from}` : `mine:${state.uid()}`;
    // Keep the other known portions (cup, slice…): their weights are still right.
    const others = weighed ? old.portions.slice(1) : [];
    const oldLabel = old?.portions[0]?.[0];
    const label = oldLabel && size === Number(trim(size0)) ? oldLabel : size != null ? `serving (${size} ${f.unit})` : 'serving';
    state.saveFood({
      id, source: old ? old.source : 'mine', corrected: !!old && old.source !== 'mine',
      name: f.name.trim(), brand: f.brand.trim(), barcode: isCode ? from : old?.barcode || null,
      per: size != null ? { qty: size, unit: f.unit } : { qty: 1, unit: 'serving' }, n, portions: [[label, size ?? 1], ...others],
    });
    if (saved) goBack('/'); else replaceNav(`/food/${enc(id)}/${date}`);
  };
  const field = (x) => html`<label class="field" key=${x.key}>${x.label}
    <span class="unit"><input inputmode="decimal" value=${f.n[x.key]} onInput=${setN(x.key)} />${x.unit}</span></label>`;
  return html`
    <${TopBar} title=${old ? 'Fix the numbers' : 'Enter a food'} back="/" />
    <div class="screen">
      ${saved && html`<p class="note">Changes also apply to past entries of this food.</p>`}
      <div class="card">
        <label class="field">Name<input value=${f.name} onInput=${set('name')} /></label>
        <label class="field">Brand (optional)<input value=${f.brand} onInput=${set('brand')} /></label>
        <label class="field">Serving size${weighed ? '' : ' (optional)'}
          <span class="unit"><input inputmode="decimal" value=${f.size} onInput=${set('size')} />
            ${weighed ? f.unit : html`<select aria-label="Unit" value=${f.unit} onChange=${set('unit')}><option>g</option><option>ml</option></select>`}</span></label>
      </div>
      <h2>Per serving</h2>
      <div class="card">
        ${['kcal', 'protein', 'carbs', 'fat'].map((k) => field(byKey[k]))}
      </div>
      ${!more && html`<button class="btn-quiet wide" onClick=${() => setMore(true)}>Add fiber, sodium, vitamins…</button>`}
      ${more && GROUPS.slice(1).map(([g, title]) => html`<h2>${title}</h2><div class="card">${NUTRIENTS.filter((x) => x.group === g).map(field)}</div>`)}
      ${more && html`<p class="note">Leave anything the label doesn't show blank. Blank means unknown, not zero.</p>`}
      ${error && html`<p class="note bad">${error}</p>`}
      <button class="btn-solid" onClick=${save}>Save</button>
    </div>`;
}
