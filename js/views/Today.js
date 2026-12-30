import { html, navigate, enc, dateKey, shiftDate, dateLabel, timeLabel, Eye, TopBar } from '../ui.js';
import { getDoc, entriesOn, getFood, totalsOn, isComplete, setComplete } from '../state.js';
import { nutrientsFor } from '../foods.js';
import { byKey, fmt } from '../nutrients.js';

export function Meter({ k, value, goal }) {
  const pct = goal ? Math.min(100, ((value || 0) / goal) * 100) : 0;
  return html`
    <div class="meter ${k}">
      <div class="row"><span class="grow">${byKey[k].label}</span>
        <span><b>${fmt(value || 0)}</b>${goal ? ` / ${fmt(goal)}` : ''} ${byKey[k].unit}</span></div>
      ${goal ? html`<div class="track"><div style=${`width:${pct}%`}></div></div>` : ''}
    </div>`;
}

export function Today({ date }) {
  const { goals } = getDoc().settings;
  const entries = entriesOn(date);
  const { sum } = totalsOn(date);
  const today = dateKey();
  const kcal = sum.kcal || 0;
  const left = goals.kcal ? Math.round(goals.kcal - kcal) : null;
  const go = (d) => navigate(d === today ? '/' : `/today/${d}`);
  return html`
    <${TopBar} title="Food Log"
      right=${html`<button aria-label="Settings" onClick=${() => navigate('/settings')}>Settings</button>`} />
    <div class="screen with-dock">
      <div class="datenav">
        <button aria-label="Previous day" onClick=${() => go(shiftDate(date, -1))}>‹</button>
        <button class="grow day" onClick=${() => navigate('/history')}>${dateLabel(date)}</button>
        <button aria-label="Next day" disabled=${date >= today} onClick=${() => go(shiftDate(date, 1))}>›</button>
      </div>
      <div class="card">
        <div class="bigkcal"><b>${fmt(Math.round(kcal))}</b> <span>calories</span>
          ${left != null && html`<span class="left">${left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`}</span>`}</div>
        ${goals.kcal ? html`<div class="track big"><div style=${`width:${Math.min(100, (kcal / goals.kcal) * 100)}%`}></div></div>` : ''}
        ${['protein', 'carbs', 'fat'].map((k) => html`<${Meter} k=${k} value=${sum[k]} goal=${goals[k]} />`)}
        ${entries.length > 0 && html`<button class="link" onClick=${() => navigate(`/nutrients/${date}`)}>Vitamins, minerals and more ›</button>`}
      </div>
      ${entries.length === 0 && html`<div class="empty">Nothing logged ${date === today ? 'yet today' : 'this day'}.</div>`}
      ${entries.map((e) => {
        const f = getFood(e.foodId);
        const n = nutrientsFor(f, e.amount);
        return html`
          <button key=${e.id} class="card item" onClick=${() => navigate(`/entry/${enc(e.id)}`)}>
            <div class="grow"><div class="name">${f.name}</div>
              <div class="sub">${e.time ? `${timeLabel(e.time)} · ` : ''}${fmt(e.qty)} × ${e.portion}${f.brand ? ` · ${f.brand}` : ''}</div></div>
            ${e.eyeballed && html`<${Eye} label="Eyeballed" />`}
            <div class="kcal">${fmt(Math.round(n.kcal || 0))}</div>
          </button>`;
      })}
      ${entries.length > 0 && (isComplete(date)
        ? html`<div class="row donebar"><span class="grow">✓ Day complete</span><button onClick=${() => setComplete(date, false)}>Undo</button></div>`
        : html`<button class="btn-quiet wide" onClick=${() => setComplete(date, true)}>Mark day complete</button>`)}
    </div>
    <div class="dock">
      <button class="btn-solid" onClick=${() => navigate(`/scan/${date}`)}>Scan barcode</button>
      <button class="btn-solid alt" onClick=${() => navigate(`/add/${date}`)}>Type a food</button>
    </div>`;
}
