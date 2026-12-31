// Walks the real app in jsdom with a fake database. node tests/test-render.mjs
import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const dom = new JSDOM('<!DOCTYPE html><div id="app"></div>', { url: 'http://localhost/' });
for (const k of ['window', 'document', 'location', 'localStorage']) globalThis[k] = k === 'window' ? dom.window : dom.window[k];
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = clearTimeout;
globalThis.confirm = () => true;
let product = null;
globalThis.fetch = async (u) => {
  if (!String(u).startsWith('http')) return new Response(readFileSync(new URL(u, root)));
  if (String(u).includes('openfoodfacts')) return new Response(JSON.stringify(product ? { product } : { status: 0 }), { status: product ? 200 : 404 });
  return new Response('{"foods":[]}');
};
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error('FAIL:', m, '\n  ', document.body.textContent.slice(0, 300)); } };
const sleep = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const $$ = (s) => [...document.querySelectorAll(s)];
const text = () => document.getElementById('app').textContent;
const tap = async (label, sel = 'button') => { const b = $$(sel).find((x) => x.textContent.trim().startsWith(label)); if (!b) return ok(false, `no button "${label}"`); b.click(); await sleep(); };
const type = async (el, v, ev = 'input') => { el.value = v; el.dispatchEvent(new dom.window.Event(ev, { bubbles: true })); await sleep(); };
const field = (label) => $$('.field').find((f) => f.textContent.startsWith(label)).querySelector('input,select');

await import('../js/app.js');
const S = await import('../js/state.js');
await sleep(200);
ok(text().includes('Nothing logged yet today'), 'empty start');
ok($$('.done input')[0].disabled, 'an empty day cannot be marked done');

await tap('Type a food'); await sleep(200);
await type($$('.search')[0], 'banana');
ok($$('.item .name')[0].textContent === 'Banana', 'banana is first');
await tap('Banana', '.item');
await type(field('Of what'), $$('option').find((o) => o.value.startsWith('large')).value, 'change');
await tap('Add');
ok(text().includes('121') && text().includes('Banana'), 'banana logged at 121');
await tap('Vitamins'); ok(text().includes('Potassium487 mg≥ 4,700 mg10%'), 'micros for the day');
ok(text().includes('≥ 18 mg≤ 45 mg'), 'upper limit shown');
ok($$('.nrow.is-limit').some((r) => r.textContent.startsWith('Saturated fat')), 'limits marked');
await tap('‹ Back'); await sleep(100);

await tap('Banana', '.item'); await type(field('How many'), '2'); await tap('Save'); await sleep(100);
ok(text().includes('242'), 'edit entry');
ok(/^\d\d:\d\d$/.test(S.getDoc().entries[0].time), 'time filled in');
await tap('Banana', '.item'); await type(field('Time eaten'), '07:05'); await tap('Save'); await sleep(100);
ok(S.getDoc().entries[0].time === '07:05' && text().includes('7:05'), 'time changed and shown');
ok(!$$('.item .eye').length, 'not eyeballed by default');
await tap('Banana', '.item'); await tap('Eyeballed'); await tap('Save'); await sleep(100);
ok(S.getDoc().entries[0].eyeballed === true && $$('.item .eye').length === 1, 'eyeballed saved and shown');
location.hash = `/food/${encodeURIComponent(S.getDoc().entries[0].foodId)}/2020-01-01`; await sleep();
ok($$('.eyeball')[0].getAttribute('aria-checked') === 'false', 'a new entry starts unmarked');
ok(field('Time eaten').value === '', 'past day starts without a time'); await type(field('Time eaten'), '19:30'); await tap('Add');
ok(S.entriesOn('2020-01-01')[0]?.time === '19:30', 'past day time saved');
S.deleteEntry(S.entriesOn('2020-01-01')[0].id); location.hash = '/'; await sleep(100);

product = { product_name: 'Test Bar', brands: 'Acme', serving_size: '40 g', serving_quantity: 40, serving_quantity_unit: 'g', nutriments: { 'energy-kcal_100g': 400, proteins_100g: 20, carbohydrates_100g: 50, fat_100g: 13 } };
await tap('Scan barcode');
ok(text().includes("camera couldn't start"), 'no camera message');
await type($$('input[inputmode=numeric]')[0], '049000028912'); await tap('Look up');
ok(text().includes("isn't a valid barcode"), 'bad digits');
await type($$('input[inputmode=numeric]')[0], '049000028911'); await tap('Look up');
ok(text().includes('Test Bar') && text().includes('160'), 'barcode found, one serving');
await tap('Add'); ok(text().includes('402'), 'day total with bar');

await tap('Test Bar', '.item'); await tap('Fix the numbers');
ok(field('Calories').value === '160', 'label form is per serving');
await type(field('Calories'), '200'); await type(field('Serving size'), '50'); await tap('Save'); await sleep(100);
ok(text().includes('200') && text().includes('corrected by you'), 'correction shown');
await tap('Save'); await sleep(100); ok(text().includes('442'), 'past entry follows correction');

product = null;
await tap('Scan barcode'); await type($$('input[inputmode=numeric]')[0], '3017620422003'); await tap('Look up');
ok(text().includes("isn't in either database"), 'missing product'); await tap('Enter the label');
await type(field('Name'), 'Spread'); await tap('Save'); ok(text().includes('Enter the calories'), 'calories required');
await type(field('Calories'), '80'); await tap('Save');
ok(text().includes('Spread') && text().includes('80'), 'label saved'); await tap('Add');
ok(S.foodByBarcode('3017620422003')?.name === 'Spread', 'barcode remembered');
await tap('Scan barcode'); await type($$('input[inputmode=numeric]')[0], '3017620422003'); await tap('Look up');
ok(text().includes('Spread'), 'remembered on rescan'); await tap('‹ Back'); await sleep(100);

await tap('Spread', '.item'); await tap('Delete entry'); await sleep(100);
ok(!text().includes('Spread') && text().includes('442'), 'entry deleted');

const day = (await import('../js/ui.js')).dateKey();
const box = () => $$('.done input')[0];
box().click(); await sleep(); ok(box().checked && S.isComplete(day), 'day marked');
box().click(); await sleep(); ok(!box().checked && !S.isComplete(day), 'unmarked'); box().click(); await sleep();
await tap('Settings'); ok(text().includes('1 day, 2 entries'), 'export summary');
await type(field('Protein'), '150', 'change'); ok(S.getDoc().settings.goals.protein === 150, 'goal saved');
await type(field('Carbs'), '200', 'change'); await type(field('Fat'), '60', 'change');
ok(S.getDoc().settings.goals.kcal === 1940 && field('Calories').value === '1940' && field('Calories').disabled, 'calories calculated');
await type(field('Fat'), '', 'change'); ok(!field('Calories').disabled && field('Calories').value === '1940', 'editable again without all macros');
await type(field('Fat'), '60', 'change');
const B = await import('../js/backup.js');
const snap = JSON.parse(JSON.stringify(S.getDoc()));
let threw = ''; try { B.parseBackup('{"schemaVersion":1,"days":[]}'); } catch (e) { threw = e.message; }
ok(threw.includes('not a Food Log'), 'foreign backup refused');
S.deleteEntry(S.getDoc().entries[0].id); S.deleteEntry(S.getDoc().entries[0].id);
ok(!S.isComplete(day), 'empty day is not complete');
const before = S.getDoc().rev;
B.restore(B.parseBackup(JSON.stringify(snap)));
ok(S.getDoc().entries.length === 2 && S.getDoc().rev > before, 'restore wins'); ok(S.isComplete(day), 'completion is backed up');
const older = JSON.parse(JSON.stringify(snap)); delete older.completed; B.restore(older); ok(!S.isComplete(day), 'older backup restores'); B.restore(snap); await sleep(150);
const db = await import('../js/db.js');
ok((await db.load()).entries.length === 2, 'persisted');
localStorage.removeItem('food-log-doc'); ok((await db.load()).entries.length === 2, 'IndexedDB alone is enough');
for (const r of ['history', 'nutrients/2020-01-01', 'today/2020-01-01', 'entry/none', 'food/none/2026-01-01']) { location.hash = `/${r}`; await sleep(); ok(text().length > 20, `route ${r}`); }
console.log(`render: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
