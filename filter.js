/* Photo filters on a canvas that work in every browser.
   Chrome and Edge support canvas `ctx.filter`; Safari (iPhone/iPad/Mac) ignores it, so the photo stayed unfiltered there.
   Where it isn't supported, colour filters are applied to the pixels with the same maths as CSS, and blur is approximated. */
(function () {
  'use strict';
  const native = (() => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.filter = 'grayscale(1)'; x.fillStyle = '#ff0000'; x.fillRect(0, 0, 1, 1);
      const d = x.getImageData(0, 0, 1, 1).data; return Math.abs(d[0] - d[1]) < 12;
    } catch (_) { return false; }
  })();

  // CSS filter functions as 3x4 colour matrices (Filter Effects spec), multiplied together in order.
  const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0); return r; };
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  function op(name, v) {
    switch (name) {
      case 'brightness': return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
      case 'contrast': { const o = (0.5 - 0.5 * v) * 255; return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o]; }
      case 'grayscale': { const a = 1 - Math.min(1, v); return [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0, 0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0, 0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a, 0]; }
      case 'sepia': { const a = 1 - Math.min(1, v); return [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0, 0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0, 0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0]; }
      case 'saturate': return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
      case 'hue-rotate': { const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        return [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
          0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0,
          0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0]; }
    }
    return null;
  }
  function parse(css) {
    const out = []; const re = /([a-z-]+)\(\s*(-?[\d.]+)(%|deg|px)?\s*\)/g; let m;
    while ((m = re.exec(css || ''))) { let v = parseFloat(m[2]); if (m[3] === '%') v /= 100; out.push([m[1], v]); }
    return out;
  }
  function blurCanvas(src, px) { // downscale and back up: a soft blur, close enough for skin smoothing and mask edges
    const w = src.width, h = src.height, k = Math.max(1, px * 1.6), sw = Math.max(1, Math.round(w / k)), sh = Math.max(1, Math.round(h / k));
    const s = document.createElement('canvas'); s.width = sw; s.height = sh; const sx = s.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(src, 0, 0, sw, sh);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(s, 0, 0, w, h);
    return c;
  }
  // Returns a new canvas: `src` (image, video or canvas) with the CSS filter applied.
  function apply(src, css, pixelsOnly) { // pixelsOnly: test the Safari path in other browsers
    const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!css || css === 'none') { x.drawImage(src, 0, 0, w, h); return c; }
    if (native && !pixelsOnly) { x.filter = css; x.drawImage(src, 0, 0, w, h); x.filter = 'none'; return c; }
    x.drawImage(src, 0, 0, w, h);
    let M = null, cur = c;
    const flush = () => {
      if (!M) return; const cx = cur.getContext('2d', { willReadFrequently: true }); const im = cx.getImageData(0, 0, w, h), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = M[0] * r + M[1] * g + M[2] * b + M[3]; d[i + 1] = M[4] * r + M[5] * g + M[6] * b + M[7]; d[i + 2] = M[8] * r + M[9] * g + M[10] * b + M[11];
      }
      cx.putImageData(im, 0, 0); M = null;
    };
    for (const [name, v] of parse(css)) {
      if (name === 'blur') { flush(); cur = blurCanvas(cur, v); continue; }
      const m = op(name, v); if (m) M = mul(m, M || ID);
    }
    flush();
    return cur;
  }
  window.PBFilter = { native, apply };
})();
