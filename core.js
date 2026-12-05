/* Shared by the desktop booth and the phone/tablet web booth: frame presets, compositing, photo look. */
(function () {
'use strict';
const hooks = { getImg: () => null, fillTokens: (s) => s };
const FILTERS = {
  none: { label: 'None', css: 'none' },
  bw: { label: 'Black & white', css: 'grayscale(1) contrast(1.12)' },
  warm: { label: 'Warm', css: 'sepia(.22) saturate(1.2) brightness(1.03)' },
  vintage: { label: 'Vintage', css: 'sepia(.5) contrast(.92) brightness(1.06) saturate(.9)' },
  cool: { label: 'Cool', css: 'saturate(.9) hue-rotate(-12deg) brightness(1.05)' },
  vivid: { label: 'Vivid', css: 'brightness(1.06) contrast(1.08) saturate(1.3)' },
};
const FONTS = ['Helvetica Neue', 'Arial Black', 'Georgia', 'Futura', 'Avenir Next', 'Didot', 'Courier New', 'Brush Script MT', 'Impact', 'Trebuchet MS', 'Times New Roman', 'Marker Felt', 'Segoe UI', 'Verdana'];

const uid = () => Math.random().toString(36).slice(2, 10);
const txt = (text, x, y, size, extra) => Object.assign({ id: uid(), type: 'text', text, x, y, size, color: '#222222', font: 'Helvetica Neue', align: 'center', bold: true, italic: false }, extra || {});
const slot = (x, y, w, h, shot, r) => ({ id: uid(), type: 'slot', x, y, w, h, shot, r: r || 0 });

const PRESETS = {
  strip: { label: 'Classic strip (2×6, 4 photos)', make: () => ({ name: 'Classic strip', w: 600, h: 1800, bg: '#ffffff',
    layers: [slot(40, 40, 520, 330, 1), slot(40, 400, 520, 330, 2), slot(40, 760, 520, 330, 3), slot(40, 1120, 520, 330, 4),
      txt('{event}', 300, 1560, 56), txt('{date}', 300, 1650, 32, { bold: false, color: '#666666' })] }) },
  double: { label: 'Two strips on 4×6 (cut in half)', make: () => {
    const L = [];
    [0, 600].forEach((ox) => {
      [40, 400, 760, 1120].forEach((y, i) => L.push(slot(ox + 40, y, 520, 330, i + 1)));
      L.push(txt('{event}', ox + 300, 1560, 56), txt('{date}', ox + 300, 1650, 32, { bold: false, color: '#666666' }));
    });
    return { name: 'Double strip', w: 1200, h: 1800, bg: '#ffffff', layers: L };
  } },
  grid: { label: '2×2 grid (4×6, 4 photos)', make: () => ({ name: '2×2 grid', w: 1200, h: 1800, bg: '#ffffff',
    layers: [slot(50, 50, 535, 690, 1), slot(615, 50, 535, 690, 2), slot(50, 770, 535, 690, 3), slot(615, 770, 535, 690, 4),
      txt('{event}', 600, 1610, 84), txt('{date}', 600, 1715, 44, { bold: false, color: '#666666' })] }) },
  single: { label: 'Single photo (6×4)', make: () => ({ name: 'Single photo', w: 1800, h: 1200, bg: '#ffffff',
    layers: [slot(50, 50, 1700, 960, 1), txt('{event}', 900, 1110, 72), txt('{date}', 1720, 1110, 40, { align: 'right', bold: false, color: '#666666' })] }) },
  trio: { label: 'One big + two small (6×4, 3 photos)', make: () => ({ name: 'Big + two', w: 1800, h: 1200, bg: '#111111',
    layers: [slot(50, 50, 1100, 1100, 1, 20), slot(1190, 50, 560, 400, 2, 20), slot(1190, 480, 560, 400, 3, 20),
      txt('{event}', 1470, 1010, 64, { color: '#ffffff' }), txt('{date}', 1470, 1100, 38, { color: '#bbbbbb', bold: false })] }) },
  polaroid: { label: 'Polaroid (4×4, 1 photo)', make: () => ({ name: 'Polaroid', w: 1200, h: 1200, bg: '#fbfaf7',
    layers: [slot(80, 80, 1040, 860, 1), txt('{event}', 600, 1070, 72, { font: 'Marker Felt', bold: false })] }) },
  blank: { label: 'Blank canvas', make: () => ({ name: 'New frame', w: 1200, h: 1800, bg: '#ffffff', layers: [slot(100, 100, 1000, 1000, 1)] }) },
};

const shotsNeeded = (f) => Math.max(1, ...f.layers.filter((l) => l.type === 'slot').map((l) => l.shot | 0));
const fontOf = (t) => `${t.italic ? 'italic ' : ''}${t.bold ? '700 ' : '400 '}${t.size}px "${t.font}", Helvetica, Arial, sans-serif`;
function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawCover(ctx, img, x, y, w, h) {
  const iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}
const PH_COLORS = ['#6d5dfc', '#f59e0b', '#10b981', '#ef4444', '#0ea5e9', '#ec4899', '#84cc16', '#a855f7'];
// shots: array of images/canvases (index = shot-1). If missing, placeholders are drawn.
function compose(f, shots, scale, opts) {
  opts = opts || {};
  const c = opts.canvas || document.createElement('canvas');
  c.width = Math.round(f.w * scale); c.height = Math.round(f.h * scale);
  const ctx = c.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = f.bg || '#ffffff'; ctx.fillRect(0, 0, f.w, f.h);
  const bgi = hooks.getImg(f.bgImage); if (bgi) ctx.drawImage(bgi, 0, 0, f.w, f.h);
  const textLayers = [];
  for (const L of f.layers) {
    if (L.type === 'text') { textLayers.push(L); continue; }
    ctx.save(); roundRect(ctx, L.x, L.y, L.w, L.h, L.r); ctx.clip();
    const img = shots && shots[L.shot - 1];
    if (img) { ctx.filter = (FILTERS[opts.filter && opts.filter !== 'frame' ? opts.filter : f.filter] || FILTERS.none).css; drawCover(ctx, img, L.x, L.y, L.w, L.h); ctx.filter = 'none'; }
    else {
      ctx.fillStyle = PH_COLORS[(L.shot - 1) % PH_COLORS.length]; ctx.fillRect(L.x, L.y, L.w, L.h);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.min(L.w, L.h) * 0.4}px Helvetica, Arial`; ctx.fillText(String(L.shot), L.x + L.w / 2, L.y + L.h / 2);
    }
    ctx.restore();
  }
  const ov = hooks.getImg(f.overlay); if (ov) ctx.drawImage(ov, 0, 0, f.w, f.h);
  // text is drawn last so it sits above the overlay, but keeps its own order among texts
  for (const T of textLayers) {
    ctx.font = fontOf(T); ctx.fillStyle = T.color; ctx.textAlign = T.align; ctx.textBaseline = 'middle';
    ctx.fillText(hooks.fillTokens(T.text), T.x, T.y);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
// ---------------------------------------------------------------- photo look
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const lookCss = (S) => (S.lookBright !== 100 || S.lookContrast !== 100 || S.lookSat !== 100)
  ? `brightness(${S.lookBright}%) contrast(${S.lookContrast}%) saturate(${S.lookSat}%)` : 'none';
const BEAUTY = { low: [0.35, 0.004], med: [0.55, 0.006], high: [0.75, 0.009] };
async function processShot(src, S, segBase) {
  let c = src;
  const css = lookCss(S);
  if (css !== 'none') c = filtered(c, css);
  if (BEAUTY[S.beauty]) c = softSkin(c, ...BEAUTY[S.beauty]);
  if (S.bgMode === 'green') c = await replaceBg(c, greenMask(c, S.greenTol), S);
  else if (S.bgMode === 'ai') { const m = await aiMask(c, segBase).catch((e) => { console.warn('AI background:', e); return null; }); if (m) c = await replaceBg(c, m, S); }
  return c;
}
function filtered(src, css) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d'); ctx.filter = css; ctx.drawImage(src, 0, 0); return c;
}
// Soft skin: blend a blurred copy back in, only where the colour looks like skin.
function softSkin(src, amount, radius) {
  const w = src.width, h = src.height;
  const blur = filtered(src, `blur(${Math.max(2, Math.round(w * radius))}px)`);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.drawImage(src, 0, 0);
  const o = ctx.getImageData(0, 0, w, h), b = blur.getContext('2d').getImageData(0, 0, w, h), d = o.data, bd = b.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], bl = d[i + 2];
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * bl, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * bl;
    // smooth skin score from the Cb/Cr box (77–127, 133–173), softened at the edges
    const sCb = Math.min(1, Math.max(0, Math.min(cb - 72, 132 - cb) / 10)), sCr = Math.min(1, Math.max(0, Math.min(cr - 128, 178 - cr) / 10));
    const a = amount * sCb * sCr;
    if (a <= 0) continue;
    d[i] = r + (bd[i] - r) * a; d[i + 1] = g + (bd[i + 1] - g) * a; d[i + 2] = bl + (bd[i + 2] - bl) * a;
    // a touch of glow
    d[i] = Math.min(255, d[i] + 6 * a); d[i + 1] = Math.min(255, d[i + 1] + 4 * a); d[i + 2] = Math.min(255, d[i + 2] + 4 * a);
  }
  ctx.putImageData(o, 0, 0);
  return c;
}
// Green screen: alpha mask (canvas, white = keep) plus spill removal on the source.
function greenMask(src, tol) {
  const w = src.width, h = src.height, ctx = src.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const m = document.createElement('canvas'); m.width = w; m.height = h;
  const mctx = m.getContext('2d'), mi = mctx.createImageData(w, h), md = mi.data;
  const hi = Math.max(10, tol | 0), lo = hi * 0.45;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], gr = g - Math.max(r, b);
    const a = gr <= lo ? 1 : gr >= hi ? 0 : 1 - (gr - lo) / (hi - lo);
    md[i] = md[i + 1] = md[i + 2] = 255; md[i + 3] = a * 255;
    if (gr > 0) d[i + 1] = Math.max(r, b); // spill: no pixel stays greener than its red/blue
  }
  ctx.putImageData(img, 0, 0); mctx.putImageData(mi, 0, 0);
  return m;
}
// AI: MediaPipe selfie segmentation, bundled with the app (works offline).
let segmenter = null, segReady = null;
function loadSegmenter(base) {
  if (segReady) return segReady;
  segReady = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = base + 'selfie_segmentation.js';
    sc.onload = async () => {
      try {
        /* global SelfieSegmentation */
        segmenter = new SelfieSegmentation({ locateFile: (f) => base + f });
        segmenter.setOptions({ modelSelection: 0 });
        await segmenter.initialize();
        res(segmenter);
      } catch (e) { rej(e); }
    };
    sc.onerror = () => rej(new Error('could not load the AI model'));
    document.head.appendChild(sc);
  });
  segReady.catch(() => { segReady = null; });
  return segReady;
}
async function aiMask(src, base) {
  const seg = await loadSegmenter(base);
  const mask = await new Promise((res) => {
    seg.onResults((r) => {
      const m = document.createElement('canvas'); m.width = src.width; m.height = src.height;
      const ctx = m.getContext('2d'); ctx.filter = `blur(${Math.max(1, Math.round(src.width / 900))}px)`;
      ctx.drawImage(r.segmentationMask, 0, 0, m.width, m.height);
      res(m);
    });
    seg.send({ image: src });
  });
  return mask;
}
async function replaceBg(src, mask, S) {
  const w = src.width, h = src.height;
  const person = document.createElement('canvas'); person.width = w; person.height = h;
  const pctx = person.getContext('2d');
  pctx.drawImage(mask, 0, 0, w, h); pctx.globalCompositeOperation = 'source-in'; pctx.drawImage(src, 0, 0);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const bg = S.bgImage ? await loadImg(S.bgImage).catch(() => null) : null;
  if (bg) drawCover(ctx, bg, 0, 0, w, h); else { ctx.fillStyle = S.bgColor || '#ffffff'; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(person, 0, 0);
  return c;
}
window.PBCore = { hooks, FILTERS, FONTS, PRESETS, uid, txt, slot, shotsNeeded, fontOf, roundRect, drawCover, compose, lookCss, processShot, loadSegmenter, segLoaded: () => !!segmenter };
})();
