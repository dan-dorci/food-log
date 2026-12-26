import { html, useState, useEffect, useRef, replaceNav, enc, TopBar } from '../ui.js';
import { startScan, readPhoto } from '../scanner.js';
import { lookupBarcode } from '../lookup.js';
import { normalizeBarcode } from '../foods.js';
import { foodByBarcode, offer, getDoc } from '../state.js';

export function Scan({ date }) {
  const video = useRef(null);
  const alive = useRef(true);
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState({ is: 'starting' });
  const [typed, setTyped] = useState('');

  const found = async (code) => {
    const known = foodByBarcode(code);
    if (known) return replaceNav(`/food/${enc(known.id)}/${date}`);
    setPhase({ is: 'looking', code });
    let next;
    try {
      const r = await lookupBarcode(code, getDoc().settings.usdaKey);
      if (r.food) next = () => replaceNav(`/food/${enc(offer(r.food))}/${date}`);
      else if (r.partial) next = () => { offer(r.partial); setPhase({ is: 'partial', code, food: r.partial }); };
      else next = () => setPhase({ is: 'missing', code, incomplete: r.incomplete });
    } catch { next = () => setPhase({ is: 'offline', code }); }
    if (alive.current) next();
  };

  useEffect(() => {
    let stop = null, gone = false;
    alive.current = true;
    setPhase({ is: 'starting' });
    startScan(video.current, found).then(
      (s) => { if (gone) s(); else { stop = s; setPhase((p) => (p.is === 'starting' ? { is: 'scanning' } : p)); } },
      (e) => { console.warn('camera', e); if (!gone) setPhase({ is: 'nocamera', denied: e.name === 'NotAllowedError' }); },
    );
    // iOS freezes the camera when the app is backgrounded: restart on return.
    const vis = () => { if (document.hidden) { stop?.(); stop = null; } else setRun((n) => n + 1); };
    document.addEventListener('visibilitychange', vis);
    return () => { gone = true; alive.current = false; stop?.(); document.removeEventListener('visibilitychange', vis); };
  }, [run]);

  const submit = (e) => {
    e.preventDefault();
    const code = normalizeBarcode(typed);
    if (code) found(code); else setPhase({ ...phase, badDigits: true });
  };
  const photo = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let code = null;
    try { code = await readPhoto(file); } catch (err) { console.warn('photo', err); }
    if (code) found(code); else setPhase({ ...phase, badPhoto: true });
  };
  const { is, code } = phase;
  const camera = is === 'starting' || is === 'scanning';
  return html`
    <${TopBar} title="Scan barcode" back="/" />
    <div class="screen">
      <div class="camera" style=${camera ? '' : 'display:none'}><video ref=${video} playsinline muted></video><div class="aim"></div></div>
      ${is === 'starting' && html`<p class="note center">Starting the camera…</p>`}
      ${is === 'scanning' && html`<p class="note center">Hold the barcode inside the box, about a hand's length away.</p>`}
      ${is === 'looking' && html`<div class="empty">Looking up ${code}…</div>`}
      ${is === 'nocamera' && html`<p class="note bad">${phase.denied
        ? 'The camera is blocked for this app. Close and reopen the app, then choose Allow when asked.' : "The camera couldn't start."} You can take a photo or type the digits instead.</p>`}
      ${is === 'offline' && html`<p class="note bad">Couldn't reach the food databases for ${code}. Check your connection.</p>
        <button class="btn-solid" onClick=${() => found(code)}>Try again</button>`}
      ${is === 'missing' && html`<p class="note">${phase.incomplete
          ? `Not found, but one of the two databases didn't answer (${code}).` : `This product isn't in either database (${code}).`} Enter its label once and the app will remember it.</p>
        <button class="btn-solid" onClick=${() => replaceNav(`/label/${date}/${code}`)}>Enter the label</button>`}
      ${is === 'partial' && html`<p class="note">Found “${phase.food.name}”, but its calories are missing. Fill them in once and the app will remember.</p>
        <button class="btn-solid" onClick=${() => replaceNav(`/label/${date}/${enc(phase.food.id)}`)}>Enter the label</button>`}
      ${!camera && is !== 'looking' && html`<button class="btn-quiet wide" onClick=${() => setRun(run + 1)}>Scan again</button>`}
      ${is !== 'looking' && html`
        <label class="btn-quiet wide">Take a photo of the barcode<input type="file" accept="image/*" capture="environment" hidden onChange=${photo} /></label>
        ${phase.badPhoto && html`<p class="note bad">No barcode found in that photo. Try closer, with good light.</p>`}
        <form class="row" onSubmit=${submit}>
          <input class="grow" inputmode="numeric" aria-label="Barcode digits" placeholder="Or type the digits" value=${typed} onInput=${(e) => setTyped(e.target.value)} />
          <button class="btn-quiet">Look up</button>
        </form>
        ${phase.badDigits && html`<p class="note bad">That isn't a valid barcode number. Check for a missed or mistyped digit.</p>`}`}
    </div>`;
}
