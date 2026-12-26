import { html } from '../ui.js';
import { getDoc } from '../state.js';
import { SECTIONS, byKey, daily, standing, fmt } from '../nutrients.js';

const ref = (d, unit) => (d.amount == null ? (d.kind === 'limit' ? 'minimal' : '') : `${{ aim: '≥ ', limit: '≤ ' }[d.kind] || ''}${fmt(d.amount)} ${unit}`);

function Row({ k, level, n, missing, goals }) {
  const x = byKey[k], v = n[k], d = daily(k, goals);
  const pct = v != null && d.amount ? Math.round((v / d.amount) * 100) : null;
  return html`
    <div class=${`nrow l${level} ${d.kind ? `is-${d.kind}` : ''} ${standing(k, v, goals)}`}>
      <span class="nl">${x.label}</span>
      <span class="nv">${v == null ? html`<span class="sub">no data</span>` : `${fmt(v)}${missing?.[k] ? '+' : ''} ${x.unit}`}</span>
      <span class="nd">${ref(d, x.unit)}${d.upper && html`<span class="max">≤ ${fmt(d.upper)} ${x.unit}</span>`}</span>
      <span class="np">${pct == null ? '' : `${pct}%`}</span>
      ${pct != null && html`<div class="nbar"><div style=${`width:${Math.min(100, pct)}%`}></div></div>`}
    </div>`;
}

// n: amounts by key. missing (day totals only): keys some food didn't report.
// hideEmpty drops unreported nutrients and names them at the end instead.
export function NutrientTable({ n, missing, hideEmpty }) {
  const { goals } = getDoc().settings;
  const show = (k) => !hideEmpty || n[k] != null;
  const absent = SECTIONS.flatMap((s) => s.rows.map(([k]) => k)).filter((k) => n[k] == null);
  return html`
    <div class="ntable">
      <p class="legend"><span class="good">≥ Aim to reach</span><span class="limit">≤ Stay under</span><span>% of daily</span></p>
      ${SECTIONS.map((s) => {
        const rows = s.rows.filter(([k]) => show(k));
        return rows.length > 0 && html`
          <div class="card" key=${s.title}>
            ${s.rows[0][1] > 0 && html`<h3>${s.title}</h3>`}
            ${rows.map(([k, level]) => html`<${Row} key=${k} k=${k} level=${level} n=${n} missing=${missing} goals=${goals} />`)}
          </div>`;
      })}
      ${hideEmpty && absent.length > 0 && html`<p class="note">Not reported for this food: ${absent.map((k) => byKey[k].label).join(', ')}.</p>`}
      <p class="note">Daily amounts are FDA daily values for adults, or your own goals for protein, carbs and fat. Caffeine is the FDA's suggested upper limit. Where a vitamin or mineral also shows ≤, that is the safe upper limit for adults. After age 50, calcium's is 2,000 mg.</p>
      <p class="note">Magnesium, B3, folate and vitamins A and E have upper limits too, but only for supplements and added forms, so they aren't tracked here.</p>
    </div>`;
}
