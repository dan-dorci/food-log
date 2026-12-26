// Getting data out and back in. iOS only lets a web app save a file from a tap,
// through the share sheet; elsewhere it downloads.
import { getDoc, replaceDoc } from './state.js';

const PROMPT_AFTER = 7 * 24 * 3600 * 1000;

export function lastBackup() {
  const at = localStorage.getItem('food-log-backup-at');
  return { at: at ? new Date(at) : null, rev: Number(localStorage.getItem('food-log-backup-rev') ?? -1) };
}
export function needsBackup() {
  const d = getDoc(), { at, rev } = lastBackup();
  if (d.entries.length < 10 || rev === d.rev) return false;
  return !at || Date.now() - at > PROMPT_AFTER;
}
function mark() {
  localStorage.setItem('food-log-backup-at', new Date().toISOString());
  localStorage.setItem('food-log-backup-rev', String(getDoc().rev));
}

// → 'shared' | 'downloaded' | 'cancelled'. Call directly from a tap.
export async function shareFile(text, name, type) {
  for (const t of [type, 'text/plain']) {
    const file = new File([text], name, { type: t });
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) continue;
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; break; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'downloaded';
}

export async function backupNow() {
  // The USDA key stays on the phone; everything else goes in the file.
  const d = getDoc();
  const r = await shareFile(JSON.stringify({ ...d, settings: { ...d.settings, usdaKey: '' } }), 'food-log-backup.json', 'application/json');
  if (r !== 'cancelled') mark();
  return r;
}

export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('That file is not a backup (not valid JSON).'); }
  if (d?.app !== 'food-log' || !Array.isArray(d.entries) || typeof d.foods !== 'object' || !d.foods) throw new Error('That is not a Food Log backup file.');
  if (d.schemaVersion !== 1) throw new Error('That backup is from a newer version of the app. Update the app first.');
  if (d.entries.some((e) => !d.foods[e.foodId])) throw new Error('That backup is damaged: some entries have no food.');
  return d;
}
export function restore(d) {
  const key = getDoc().settings.usdaKey;
  replaceDoc({ ...d, settings: { ...d.settings, usdaKey: key } });
  mark();
}
