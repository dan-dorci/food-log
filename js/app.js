import { html, render, useState, useEffect, parseRoute, dateKey } from './ui.js';
import * as state from './state.js';
import { needsBackup, backupNow } from './backup.js';
import { Today } from './views/Today.js';
import { AddFood } from './views/AddFood.js';
import { Scan } from './views/Scan.js';
import { Amount } from './views/Amount.js';
import { Label } from './views/Label.js';
import { DayNutrients } from './views/DayNutrients.js';
import { History } from './views/History.js';
import { Settings } from './views/Settings.js';

function App() {
  const [, bump] = useState(0);
  const [status, setStatus] = useState('loading');
  const [route, setRoute] = useState(parseRoute());
  const [hideBanner, setHideBanner] = useState(false);

  useEffect(() => {
    const redraw = () => bump((n) => n + 1);
    const onHash = () => setRoute(parseRoute());
    const onShow = () => { if (!document.hidden) redraw(); }; // a new day may have started
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onShow);
    const off = state.subscribe(redraw);
    state.init().then(() => setStatus('ready'), (e) => { console.error(e); setStatus('error'); });
    return () => { off(); window.removeEventListener('hashchange', onHash); document.removeEventListener('visibilitychange', onShow); };
  }, []);

  if (status === 'loading') return html`<div class="empty">Loading…</div>`;
  if (status === 'error') return html`<div class="empty">Your saved data couldn't be opened. Nothing was changed. Close the app fully and open it again.</div>`;

  const { name, args: [a, b] } = route;
  const today = dateKey();
  const screens = {
    today: () => html`<${Today} key=${a || today} date=${a || today} />`,
    add: () => html`<${AddFood} date=${a || today} />`,
    scan: () => html`<${Scan} date=${a || today} />`,
    food: () => html`<${Amount} key=${a} foodId=${a} date=${b || today} />`,
    entry: () => html`<${Amount} key=${a} entryId=${a} />`,
    label: () => html`<${Label} key=${`${a}/${b}`} date=${a || today} from=${b} />`,
    nutrients: () => html`<${DayNutrients} date=${a || today} />`,
    history: () => html`<${History} />`,
    settings: () => html`<${Settings} />`,
  };
  const home = !screens[name] || name === 'today';
  return html`
    ${state.didSaveFail() && html`<div class="banner bad"><div class="grow">Your last change couldn't be saved. The phone's storage may be full. Save a backup from Settings.</div></div>`}
    ${home && !hideBanner && needsBackup() && html`
      <div class="banner"><div class="grow">Save a backup of your log to Files.</div>
        <button onClick=${async () => { if (await backupNow() !== 'cancelled') setHideBanner(true); }}>Back up</button>
        <button aria-label="Dismiss" onClick=${() => setHideBanner(true)}>✕</button></div>`}
    ${(screens[name] || screens.today)()}`;
}

render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker failed', e));
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage('check-cache'));
}
window.addEventListener('pointerdown', () => { navigator.storage?.persist?.(); }, { once: true });
