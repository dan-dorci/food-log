import { html, useState, useEffect, useMemo, useRef, navigate, enc, TopBar } from '../ui.js';
import { loadCommon, search } from '../foods.js';
import { searchOnline } from '../lookup.js';
import { myFoods, recentFoods, offer, getFood, getDoc } from '../state.js';
import { fmt } from '../nutrients.js';

let kept = ''; // the typed text survives Back from the amount screen

function Row({ food, date }) {
  const [label, size] = food.portions[0] || (food.per.unit === 'serving' ? ['serving', 1] : [`100 ${food.per.unit}`, 100]);
  return html`
    <button class="card item" onClick=${() => { offer(food); navigate(`/food/${enc(food.id)}/${date}`); }}>
      <div class="grow"><div class="name">${food.name}</div><div class="sub">${food.brand ? `${food.brand} · ` : ''}${label}</div></div>
      <div class="kcal">${fmt(Math.round((food.n.kcal * size) / food.per.qty))}</div>
    </button>`;
}

export function AddFood({ date }) {
  const [q, setQ] = useState(kept);
  const [common, setCommon] = useState([]);
  const [listError, setListError] = useState(false);
  const [online, setOnline] = useState(null); // null | 'busy' | 'error' | food[]
  const input = useRef(null);
  const asked = useRef('');
  useEffect(() => {
    loadCommon().then(setCommon, () => setListError(true));
    input.current?.focus();
  }, []);
  const type = (v) => { kept = v; asked.current = ''; setQ(v); setOnline(null); };
  const text = q.trim();
  const mine = useMemo(() => (text ? search(myFoods(), text, 8) : recentFoods()), [text]);
  const basics = useMemo(() => {
    const have = new Set(mine.map((f) => f.id));
    return text ? search(common, text, 30).map((f) => getFood(f.id) || f).filter((f) => !have.has(f.id)) : [];
  }, [text, common, mine]);
  const goOnline = async () => {
    asked.current = text;
    setOnline('busy');
    let r;
    try { r = await searchOnline(text, getDoc().settings.usdaKey); } catch { r = 'error'; }
    if (asked.current === text) setOnline(r); // ignore answers to an older question
  };
  return html`
    <${TopBar} title="Add food" back="/" />
    <div class="screen">
      <input ref=${input} class="search" type="search" placeholder="banana, chicken breast, …" autocomplete="off" autocorrect="off"
        value=${q} onInput=${(e) => type(e.target.value)} />
      ${listError && html`<p class="note bad">The food list didn't load. Close and reopen the app while online.</p>`}
      ${mine.length > 0 && html`<h2>${text ? 'Your foods' : 'Recent'}</h2>`}
      ${mine.map((f) => html`<${Row} key=${f.id} food=${f} date=${date} />`)}
      ${basics.length > 0 && html`<h2>Common foods</h2>`}
      ${basics.map((f) => html`<${Row} key=${f.id} food=${f} date=${date} />`)}
      ${text && !mine.length && !basics.length && common.length > 0 && html`<p class="note">No common food matches “${text}”.</p>`}
      ${text && html`<h2>Packaged foods</h2>`}
      ${text && !Array.isArray(online) && html`<button class="btn-quiet wide" disabled=${online === 'busy'} onClick=${goOnline}>
        ${online === 'busy' ? 'Searching…' : `Search brands online for “${text}”`}</button>`}
      ${online === 'error' && html`<p class="note bad">Couldn't search online. Check your connection, wait a minute and try again.</p>`}
      ${Array.isArray(online) && !online.length && html`<p class="note">No packaged foods found.</p>`}
      ${Array.isArray(online) && online.map((f) => html`<${Row} key=${f.id} food=${getFood(f.id) || f} date=${date} />`)}
      <button class="btn-quiet wide" onClick=${() => navigate(`/label/${date}`)}>Enter a food by hand</button>
    </div>`;
}
