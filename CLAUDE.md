# Food Log

Offline-first PWA for one person: scan a barcode or type a food, log calories, macros and
micronutrients, and export everything in a form AI models read easily. Installed on iPhone via
Safari → Add to Home Screen; hosted on GitHub Pages. Same architecture as lifting-notes and barre-practice.

## Rules
- **No build step.** Preact + htm come from `vendor/standalone.mjs`; files ship as written.
- **Bump `CACHE` in `sw.js` with every change**, and add any new file to `ASSETS`.
- Relative URLs only (`./`) — the site lives under `/food-log/`. The sibling apps share its origin:
  keep every cache, database and localStorage name prefixed `food-log`.
- **Missing is not zero.** A nutrient a source didn't report is absent from `food.n`, shown as "+" on totals,
  blank in the export. Never default it to 0.
- Only the barcode or typed words may be sent to other sites. No keys in the repo.
- Run `npm test` before committing (`npm install` once for the test tools).

## Layout
- `js/nutrients.js` — tracked nutrients with USDA numbers, Open Food Facts names, daily values. Its order is the
  column order of `data/common-foods.json`: rebuild that file after any change.
- `js/foods.js` — pure logic: amounts, totals, search ranking, barcode normalising, "numbers look wrong" check.
- `js/lookup.js` — Open Food Facts, then USDA branded. `js/scanner.js` — camera + ZXing WebAssembly.
  The camera stream is paused and reused between scans because iOS asks for permission on every new one.
- `js/aiexport.js` — the self-describing AI export: JSON file to share, Markdown + CSV text to paste. `js/backup.js` — share sheet, backup, restore.
- `js/state.js` / `js/db.js` — one JSON document; IndexedDB plus a localStorage copy while small; higher `rev` wins.
- `js/views/` — screens (`NutrientTable.js` is shared; its layout and aim/limit rules are in `nutrients.js`); `js/app.js` — router.
- `tools/build-common-foods.py`, `tools/everyday.txt` (friendly names shown first), `tools/make-icons.cjs`.

## Data
Entries can be `eyeballed` (a guess, not measured): eye icon on the day, exported per entry and as calories per day.
`completed` maps a date to when the user marked it fully logged; exported as `day_complete`.
Entries reference foods by id and store the amount, so correcting a food corrects its history. Saved foods are never
refetched. Data sources: USDA SR Legacy (bundled), USDA FoodData Central API, Open Food Facts (ODbL, credit in Settings).
