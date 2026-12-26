// In-memory store over the one JSON document. Every change: mutate → rev++ →
// save → notify.
import * as db from './db.js';
import { totals, indexFood, withCalories, byTime } from './foods.js';

const blank = () => ({
  app: 'food-log', schemaVersion: 1, rev: 0,
  settings: { goals: { kcal: 2000, protein: null, carbs: null, fat: null }, usdaKey: '' },
  foods: {}, entries: [],
  completed: {}, // date → when I marked that day as fully logged
});

let doc = null;
let saveFailed = false;
const subs = new Set();
const drafts = new Map(); // foods looked at but not logged yet
export const uid = () => crypto.randomUUID().slice(0, 13);

export const getDoc = () => doc;
export const didSaveFail = () => saveFailed;
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const notify = () => subs.forEach((f) => f());

function mutate(fn) {
  fn(doc);
  doc.rev++;
  db.save(doc).then((ok) => { if (saveFailed === ok) { saveFailed = !ok; notify(); } });
  notify();
}

export async function init() {
  doc = await db.load();
  if (!doc) { doc = blank(); await db.save(doc); }
  doc.completed ??= {}; // logs from before days could be marked complete
  doc.settings.goals = withCalories(doc.settings.goals); // goals saved before calories were calculated
  notify();
}

// Restore. rev moves past both copies so the restored data always wins on load.
export function replaceDoc(next) {
  const rev = Math.max(doc?.rev || 0, next.rev || 0);
  mutate(() => { doc = { ...blank(), ...next, settings: { ...blank().settings, ...next.settings }, rev }; doc.settings.goals = withCalories(doc.settings.goals); });
}

export const setGoals = (goals) => mutate((d) => { d.settings.goals = withCalories({ ...d.settings.goals, ...goals }); });
export const setUsdaKey = (k) => mutate((d) => { d.settings.usdaKey = k.trim(); });

// ---------- foods ----------
export const getFood = (id) => doc.foods[id] || drafts.get(id) || null;
// Keep a looked-up food at hand; an already saved (maybe corrected) one wins.
export function offer(food) { if (!doc.foods[food.id]) drafts.set(food.id, food); return food.id; }
export const foodByBarcode = (code) => Object.values(doc.foods).find((f) => f.barcode === code) || null;
export const myFoods = () => Object.values(doc.foods).map(indexFood);

// Save a hand-entered or corrected food. Its first portion is "one serving";
// past entries logged in servings follow the correction.
export function saveFood(food) {
  mutate((d) => {
    const old = d.foods[food.id];
    d.foods[food.id] = food;
    if (!old?.portions[0] || !food.portions[0]) return;
    const [was] = old.portions[0], [now, size] = food.portions[0];
    for (const e of d.entries) if (e.foodId === food.id && e.portion === was) { e.portion = now; e.amount = e.qty * size; }
  });
}

// ---------- entries ----------
export const getEntry = (id) => doc.entries.find((e) => e.id === id) || null;
export const entriesOn = (date) => doc.entries.filter((e) => e.date === date).sort(byTime);
export const itemsOn = (date) => entriesOn(date).map((e) => ({ food: doc.foods[e.foodId], amount: e.amount }));
export const totalsOn = (date) => totals(itemsOn(date));
export const loggedDates = () => [...new Set(doc.entries.map((e) => e.date))].sort().reverse();

export function addEntry(entry) {
  const food = getFood(entry.foodId);
  mutate((d) => { d.foods[food.id] = food; d.entries.push({ id: uid(), ...entry }); });
  drafts.delete(food.id);
}
export const updateEntry = (id, patch) => mutate((d) => Object.assign(d.entries.find((e) => e.id === id), patch));
export const deleteEntry = (id) => mutate((d) => {
  const gone = d.entries.find((e) => e.id === id);
  d.entries = d.entries.filter((e) => e.id !== id);
  if (gone && !d.entries.some((e) => e.date === gone.date)) delete d.completed[gone.date]; // nothing left to vouch for
});
export const isComplete = (date) => !!doc.completed[date];
export const setComplete = (date, on) => mutate((d) => { if (on) d.completed[date] = new Date().toISOString(); else delete d.completed[date]; });
export const lastEntryFor = (foodId) => doc.entries.findLast((e) => e.foodId === foodId) || null;

// Most recently used first; foods used often in the last 60 entries float up.
export function recentFoods(limit = 25) {
  const s = new Map();
  doc.entries.slice(-300).reverse().forEach((e, i) => s.set(e.foodId, (s.get(e.foodId) || 0) + 1 / (i + 3)));
  return [...s].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => doc.foods[id]);
}
