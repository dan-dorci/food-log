// Camera barcode reading. iPhone Safari has no usable built-in detector, so
// this runs ZXing (WebAssembly, bundled in vendor/) on frames from the camera.
import { normalizeBarcode } from './foods.js';

let zx = null;
async function reader() {
  if (!zx) {
    const m = await import('../vendor/zxing/reader/index.js');
    m.prepareZXingModule({ overrides: { locateFile: (f) => new URL(`../vendor/zxing/reader/${f}`, import.meta.url).href } });
    zx = m;
  }
  return zx;
}

async function readFrom(input) {
  const { readBarcodes } = await reader();
  const found = await readBarcodes(input, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 4 });
  for (const r of found) {
    const code = normalizeBarcode(r.text, r.format);
    if (code) return code;
  }
  return null;
}

export const readPhoto = (file) => readFrom(file);

// ---------- holding on to the camera ----------
// iOS never remembers camera permission for home screen apps (WebKit bug 327237) and asks on
// each getUserMedia call. So the stream is paused between scans, not closed, and reused.
const HOLD_MS = 5 * 60 * 1000;
let held = null, pending = null, letGo = 0;
let owner = 0; // the latest scan; an older one finishing late must not touch the camera
const usable = () => held?.getVideoTracks()[0]?.readyState === 'live';

function closeCamera() {
  clearTimeout(letGo);
  held?.getTracks().forEach((t) => t.stop());
  held = null;
}
function pauseCamera() {
  held?.getTracks().forEach((t) => { t.enabled = false; });
  clearTimeout(letGo);
  letGo = setTimeout(closeCamera, HOLD_MS);
}
async function openCamera() {
  clearTimeout(letGo);
  if (usable()) { held.getTracks().forEach((t) => { t.enabled = true; }); return held; }
  pending ??= navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  }).finally(() => { pending = null; });
  held = await pending;
  return held;
}
// Is the picture moving? A stream can come back frozen after the app was in the background.
async function flowing(video) {
  const from = video.currentTime;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (video.currentTime !== from && video.videoWidth) return true;
  }
  return false;
}

// Starts the camera in `video`; calls onCode once the same code is read twice
// in a row (guards against one-frame misreads). Returns a stop function.
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
  const loading = reader();
  loading.catch(() => {});
  const reused = usable(), me = ++owner;
  let live = true, last = null, timer = 0;
  const stop = () => { if (!live) return; live = false; clearTimeout(timer); video.srcObject = null; if (me === owner) pauseCamera(); };
  try {
    video.srcObject = await openCamera();
    const playing = video.play();
    if (reused) {
      playing.catch(() => {});
      if (!(await flowing(video)) && me === owner) { closeCamera(); video.srcObject = await openCamera(); await video.play(); }
    } else await playing;
    await loading;
  } catch (e) { stop(); if (me === owner) closeCamera(); throw e; }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (!live) return;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      const w = Math.min(1280, vw), h = Math.round((w * vh) / vw);
      canvas.width = w; canvas.height = h;
      ctx.drawImage(video, 0, 0, w, h);
      let code = null;
      try { code = await readFrom(ctx.getImageData(0, 0, w, h)); } catch (e) { console.warn('frame read failed', e); }
      if (!live) return;
      if (code && code === last) { stop(); onCode(code); return; }
      if (code) last = code;
    }
    timer = setTimeout(tick, 90);
  };
  tick();
  return stop;
}
