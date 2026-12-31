// Vendored preact+htm plus small navigation/date helpers shared by the views.
export { html, render, useState, useEffect, useMemo, useRef } from '../vendor/standalone.mjs';
import { html } from '../vendor/standalone.mjs';

// ---------- navigation (hash router) ----------
let depth = 0;
let popping = false;
let replacing = false;
window.addEventListener('hashchange', () => {
  if (popping) { popping = false; depth = Math.max(0, depth - 1); }
  else if (replacing) replacing = false;
  else depth++;
});

export const navigate = (path) => { location.hash = path; };
export function replaceNav(path) { replacing = true; location.replace(`#${path}`); }
export function goBack(fallback = '/') {
  if (depth > 0) { popping = true; window.history.back(); } else navigate(fallback);
}
export const parseRoute = () => {
  const [name = 'today', ...args] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { name, args };
};
export const enc = encodeURIComponent;

// ---------- dates: always the phone's local calendar day, "YYYY-MM-DD" ----------
const p2 = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const timeKey = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export function timeLabel(t) { // "13:05" → "1:05 PM", in the phone's own style
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function shiftDate(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}
export function dateLabel(key) {
  if (key === dateKey()) return 'Today';
  if (key === shiftDate(dateKey(), -1)) return 'Yesterday';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// Marks an entry whose amount was a guess, not measured.
export const Eye = ({ label }) => html`
  <svg class="eye" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
    role=${label ? 'img' : null} aria-label=${label} aria-hidden=${label ? null : 'true'}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>`;

export function TopBar({ title, back, left, right }) {
  return html`
    <div class="topbar">
      <div class="side">${back != null && html`<button onClick=${() => goBack(back)}>‹ Back</button>`}${left}</div>
      <h1>${title}</h1>
      <div class="side right">${right}</div>
    </div>`;
}
