// Persistence: the whole app is one JSON document. IndexedDB is the primary
// copy; localStorage is a second copy while the log is small (the sibling apps
// share the same localStorage allowance, so it must not fill it). The higher `rev` wins on load.
const MIRROR_MAX = 1_500_000; // characters
const DB = 'food-log', STORE = 'doc', KEY = 'main', LS = 'food-log-doc';

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result ?? null);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

// Throws if IndexedDB failed and there is no second copy: starting a blank log
// over unreadable data would destroy it.
export async function load() {
  let main = null, mirror = null, failure = null;
  try { main = await run('readonly', (s) => s.get(KEY)); } catch (e) { failure = e; }
  try { mirror = JSON.parse(localStorage.getItem(LS) || 'null'); } catch { /* unreadable mirror */ }
  if (main && mirror) return mirror.rev > main.rev ? mirror : main;
  if (!main && !mirror && failure) throw failure;
  return main || mirror;
}

// Resolves true if at least one copy was written.
export async function save(doc) {
  let ok = false;
  try {
    const json = JSON.stringify(doc);
    if (json.length <= MIRROR_MAX) { localStorage.setItem(LS, json); ok = true; }
  } catch { /* over quota */ }
  try { await run('readwrite', (s) => s.put(doc, KEY)); ok = true; } catch (e) { console.warn('IndexedDB save failed', e); }
  return ok;
}
