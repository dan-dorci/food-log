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

// Starts the camera in `video`; calls onCode once the same code is read twice
// in a row (guards against one-frame misreads). Returns a stop function.
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
  const loading = reader();
  loading.catch(() => {});
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  let live = true, last = null, timer = 0;
  const stop = () => { live = false; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  try {
    video.srcObject = stream;
    await video.play();
    await loading;
  } catch (e) { stop(); throw e; }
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
