// Renders icons/*.png with Playwright's Chromium: node tools/make-icons.cjs
const { chromium } = require('playwright');
const bars = [14, 6, 10, 18, 6, 14, 8, 6, 16, 6, 10];
let x = 0; const rects = bars.map((w) => { const r = `<rect x="${x}" width="${w}" height="190" rx="2"/>`; x += w + 11; return r; }).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%"><rect width="512" height="512" fill="#5cc98a"/>
<path d="M256 118c-34-26-92-22-118 18-34 54-6 158 44 214 24 27 46 24 74 14 28 10 50 13 74-14 50-56 78-160 44-214-26-40-84-44-118-18z" fill="#fff"/>
<path d="M258 108c-2-34 18-58 54-62 2 36-18 60-54 62z" fill="#12613a"/>
<g transform="translate(${256 - (x - 11) / 2} 0)"><svg y="172" width="${x}" height="120" overflow="hidden"><g fill="#111114">${rects}</g></svg></g></svg>`;
(async () => {
  const b = await chromium.launch();
  for (const [n, s] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) {
    const p = await b.newPage({ viewport: { width: s, height: s } });
    await p.setContent(`<body style="margin:0">${svg}</body>`);
    await p.screenshot({ path: `${__dirname}/../icons/${n}.png` });
  }
  await b.close();
})();
