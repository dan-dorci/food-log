import { html, dateLabel, TopBar } from '../ui.js';
import { totalsOn } from '../state.js';
import { NUTRIENTS, GROUPS, fmt } from '../nutrients.js';

export function DayNutrients({ date }) {
  const { sum, missing } = totalsOn(date);
  return html`
    <${TopBar} title=${`Nutrients · ${dateLabel(date)}`} back="/" />
    <div class="screen">
      <p class="note">A <b>+</b> means at least one food didn't report that nutrient, so the real total may be higher. Percentages are of the FDA daily value for adults.</p>
      ${GROUPS.map(([g, title]) => html`<h2>${title}</h2><div class="card">
        ${NUTRIENTS.filter((x) => x.group === g).map((x) => html`<div class="line" key=${x.key}><span class="grow">${x.label}</span>
          ${sum[x.key] == null ? html`<span class="sub">no data</span>` : html`<span>${fmt(sum[x.key])}${missing[x.key] ? '+' : ''} ${x.unit}</span>
            <span class="dv">${x.dv ? `${Math.round((sum[x.key] / x.dv) * 100)}%` : ''}</span>`}</div>`)}</div>`)}
    </div>`;
}
