import { html, useState, navigate, dateLabel, TopBar } from '../ui.js';
import { loggedDates, totalsOn, isComplete } from '../state.js';
import { fmt } from '../nutrients.js';

export function History() {
  const [show, setShow] = useState(60);
  const dates = loggedDates();
  return html`
    <${TopBar} title="Days" back="/" />
    <div class="screen">
      ${!dates.length && html`<div class="empty">Days you log will show up here.</div>`}
      ${dates.slice(0, show).map((d) => {
        const { sum } = totalsOn(d);
        return html`<button key=${d} class="card item" onClick=${() => navigate(`/today/${d}`)}>
          <div class="grow"><div class="name">${dateLabel(d)}${isComplete(d) ? html`<span class="tick"> ✓ complete</span>` : ''}</div>
            <div class="sub">${['protein', 'carbs', 'fat'].map((k) => `${k} ${fmt(Math.round(sum[k] || 0))} g`).join(' · ')}</div></div>
          <div class="kcal">${fmt(Math.round(sum.kcal || 0))}</div></button>`;
      })}
      ${dates.length > show && html`<button class="btn-quiet wide" onClick=${() => setShow(show + 60)}>Show older days</button>`}
    </div>`;
}
