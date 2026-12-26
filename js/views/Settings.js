import { html, useState, useMemo, dateKey, shiftDate, TopBar } from '../ui.js';
import { getDoc, setGoals, setUsdaKey } from '../state.js';
import { buildAIExport } from '../aiexport.js';
import { shareFile, backupNow, lastBackup, parseBackup, restore } from '../backup.js';
import { macrosSet } from '../foods.js';
import { byKey, fmt } from '../nutrients.js';

const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'Everything']];

function ShareWithAI() {
  const [range, setRange] = useState('all');
  const [msg, setMsg] = useState('');
  const doc = getDoc(), today = dateKey();
  const out = useMemo(() => buildAIExport(doc, { from: range === 'all' ? null : shiftDate(today, 1 - Number(range)), today }), [doc.rev, range, today]);
  const share = async () => {
    const r = await shareFile(out.json, `food-log-${today}.json`, 'application/json');
    setMsg(r === 'cancelled' ? '' : r === 'shared' ? 'Shared.' : 'Downloaded.');
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(out.text); setMsg('Copied. Paste it into your AI chat.'); } catch { setMsg("Couldn't copy. Use Share data file instead."); }
  };
  return html`
    <h2>Share with AI</h2>
    <div class="card">
      <p class="sub">Every day, every food and all nutrients, with notes that tell the AI how to read it. Share the data file when your AI accepts files. Copy the text to paste into a chat.</p>
      <label class="field">Include<select value=${range} onChange=${(e) => { setRange(e.target.value); setMsg(''); }}>${RANGES.map(([v, l]) => html`<option value=${v} selected=${v === range}>${l}</option>`)}</select></label>
      <p class="sub">${out.days} ${out.days === 1 ? 'day' : 'days'}, ${out.entries} entries, ${Math.max(1, Math.round(out.json.length / 1024))} KB</p>
      <button class="btn-solid" disabled=${!out.entries} onClick=${share}>Share data file</button>
      <button class="btn-quiet wide" disabled=${!out.entries} onClick=${copy}>Copy as text</button>
      ${msg && html`<p class="note">${msg}</p>`}
    </div>`;
}

export function Settings() {
  const { goals, usdaKey } = getDoc().settings;
  const [msg, setMsg] = useState('');
  const auto = macrosSet(goals);
  const { at, rev } = lastBackup();
  const goal = (k) => (e) => {
    const t = e.target.value.trim().replace(',', '.');
    const v = Number(t);
    if (t === '' || v === 0) setGoals({ [k]: null });
    else if (v > 0 && Number.isFinite(v)) setGoals({ [k]: v });
    else e.target.value = goals[k] ?? '';
  };
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const d = parseBackup(await file.text());
      const days = new Set(d.entries.map((x) => x.date)).size;
      if (!confirm(`Replace everything in the app with this backup (${days} days, ${d.entries.length} entries)?`)) return;
      restore(d);
      setMsg('Backup restored.');
    } catch (err) { setMsg(err.message); }
  };
  return html`
    <${TopBar} title="Settings" back="/" />
    <div class="screen">
      <${ShareWithAI} />
      <h2>Daily goals</h2>
      <div class="card">
        ${['kcal', 'protein', 'carbs', 'fat'].map((k) => html`<label class="field" key=${k}>${byKey[k].label}
          <span class="unit"><input inputmode="decimal" placeholder="none" value=${goals[k] ?? ''} disabled=${k === 'kcal' && auto} onChange=${goal(k)} />${byKey[k].unit}</span></label>`)}
        <p class="sub">${auto ? 'Calories are calculated from your macros: 4 per gram of protein and carbs, 9 per gram of fat. Clear a macro to set them yourself.' : 'Fill in protein, carbs and fat and the calorie goal is calculated for you.'}</p>
      </div>
      <h2>Backup</h2>
      <div class="card">
        <p class="sub">Your log lives only on this phone. Save a backup to Files now and then.
          ${at ? ` Last backup ${at.toLocaleDateString()}${rev === getDoc().rev ? ', up to date' : ', changes since'}.` : ' No backup yet.'}</p>
        <button class="btn-quiet wide" onClick=${async () => setMsg((await backupNow()) === 'cancelled' ? '' : 'Backup saved.')}>Save a backup</button>
        <label class="btn-quiet wide">Restore a backup<input type="file" accept=".json,application/json,text/plain" hidden onChange=${pick} /></label>
        ${msg && html`<p class="note">${msg}</p>`}
      </div>
      <h2>Barcode lookups</h2>
      <div class="card">
        <p class="sub">Barcodes are checked in Open Food Facts, then in USDA's branded foods. USDA allows only a few lookups an hour without a key. A free key from fdc.nal.usda.gov raises that. It stays on this phone.</p>
        <label class="field">USDA key<input autocomplete="off" autocapitalize="off" placeholder="optional" value=${usdaKey} onChange=${(e) => setUsdaKey(e.target.value)} /></label>
      </div>
      <p class="sub center">Packaged food data © Open Food Facts contributors, Open Database License. Common foods from USDA FoodData Central.</p>
    </div>`;
}
