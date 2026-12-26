"""Build data/common-foods.json from USDA SR Legacy (public domain).

usage: python3 tools/build-common-foods.py FoodData_Central_sr_legacy_food_json_2018-04.zip
Source: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip

Row: [fdcId, name, [nutrients per 100 g in js/nutrients.js order, null = not reported],
      [[portion label, grams], ...], everydayRank or 0]
"""
import json, os, re, subprocess, sys, zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
NUMS = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import{NUTRIENTS}from './js/nutrients.js';console.log(JSON.stringify(NUTRIENTS.map(n=>n.usda)))"], cwd=ROOT))
z = zipfile.ZipFile(sys.argv[1])
foods = json.loads(z.read(z.namelist()[0]))['SRLegacyFoods']
everyday = {}
for i, line in enumerate(open(os.path.join(ROOT, 'tools/everyday.txt')), 1):
    friendly, desc = line.rstrip('\n').split('|')
    everyday[desc.lower()] = (friendly, i)


def num(v):
    return None if v is None else float(f'{v:.4g}') if v % 1 else int(v)


rows, seen = [], set()
for f in foods:
    amounts = {x['nutrient']['number']: x.get('amount') for x in f['foodNutrients'] if 'nutrient' in x}
    portions, labels = [], set()
    for p in sorted(f.get('foodPortions', []), key=lambda p: p.get('sequenceNumber', 0)):
        label = re.sub(r'\s+', ' ', (p.get('modifier') or p.get('portionDescription') or '').strip())
        grams, amt = p.get('gramWeight'), p.get('amount') or 1
        label = re.sub(r'(?i)^NLEA serving$', 'serving', label)
        if not label or not grams or label.lower() in labels or label.lower() in ('oz', 'g', 'lb'):
            continue
        labels.add(label.lower())
        portions.append([label, num(round(grams / amt, 3))])
    # The first portion is what the app offers by default: prefer one whole medium item (large for eggs).
    portions.sort(key=lambda p: 0 if p[0].lower() == 'large' and f['description'].startswith('Egg,') else 1 if p[0].lower().startswith('medium') else 2 if p[0].lower() == 'large' else 3)
    desc = re.sub(r"\s*\(Includes foods for USDA's Food Distribution Program\)", '', f['description'])
    friendly, rank = everyday.get(desc.lower(), (desc, 0))
    seen.add(desc.lower())
    rows.append([f['fdcId'], friendly, [num(amounts.get(n)) if n else None for n in NUMS], portions, rank])

missing = [d for d in everyday if d not in seen]
if missing:
    for d in missing:
        words = re.findall(r'\w+', d.lower())[:3]
        print('MISSING', d, '->', [f['description'] for f in foods if all(w in f['description'].lower() for w in words)][:12])
    sys.exit(1)
out = os.path.join(ROOT, 'data/common-foods.json')
json.dump(rows, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'foods,', os.path.getsize(out) // 1024, 'KB')
