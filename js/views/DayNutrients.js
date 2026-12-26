import { html, dateLabel, TopBar } from '../ui.js';
import { totalsOn } from '../state.js';
import { NutrientTable } from './NutrientTable.js';

export function DayNutrients({ date }) {
  const { sum, missing } = totalsOn(date);
  return html`
    <${TopBar} title=${`Nutrients · ${dateLabel(date)}`} back="/" />
    <div class="screen">
      ${Object.keys(missing).length > 0 && html`<p class="note">A <b>+</b> means at least one food didn't report that nutrient, so the real total may be higher.</p>`}
      <${NutrientTable} n=${sum} missing=${missing} />
    </div>`;
}
