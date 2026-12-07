/* Boomerang: a short burst of frames played forward then back, saved as an animated GIF (plays on every phone).
   Shared by the desktop booth and the phone/tablet booth. ASCII only.
   PBGif.grab(src, mirror)            one frame from the camera, cropped to the boomerang shape (4:5, 480x600)
   PBGif.record(src, mirror, n, ms, stopped)  n frames, ms apart
   PBGif.make(frames, { event, accent, font })  ping-pong + name bar -> 'data:image/gif;base64,...' */
(function () {
  'use strict';
  var W = 480, H = 600, ASPECT = W / H;
  function grab(src, mirror) {
    var sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
    var c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d');
    var cw = sw, ch = sw / ASPECT; if (ch > sh) { ch = sh; cw = sh * ASPECT; }
    if (mirror) { x.translate(W, 0); x.scale(-1, 1); }
    x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
    return c;
  }
  function record(src, mirror, n, ms, stopped) {
    return new Promise(function (resolve, reject) {
      var out = [], t0 = performance.now();
      (function tick() {
        if (stopped && stopped()) return reject(new Error('stopped'));
        out.push(grab(src, mirror));
        if (out.length >= n) return resolve(out);
        setTimeout(tick, Math.max(0, t0 + out.length * ms - performance.now()));
      })();
    });
  }
  function brand(c, o) {
    var x = c.getContext('2d'), bh = 64;
    x.fillStyle = o.accent || '#e4572e'; x.fillRect(0, H - bh, W, bh);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var size = 30; x.font = size + 'px ' + (o.font || 'sans-serif');
    while (size > 14 && x.measureText(o.event || '').width > W - 40) { size -= 2; x.font = size + 'px ' + (o.font || 'sans-serif'); }
    x.fillText(o.event || '', W / 2, H - bh / 2 + 1);
  }
  // ---- palette: median cut over pixels sampled from every frame
  function palette(datas) {
    var px = [];
    datas.forEach(function (d) { for (var i = 0; i < d.length; i += 4 * 7) px.push([d[i], d[i + 1], d[i + 2]]); });
    var boxes = [px];
    while (boxes.length < 256) {
      var bi = -1, best = -1, ch = 0;
      boxes.forEach(function (b, k) {
        if (b.length < 2) return;
        for (var c = 0; c < 3; c++) {
          var lo = 255, hi = 0; for (var j = 0; j < b.length; j++) { var v = b[j][c]; if (v < lo) lo = v; if (v > hi) hi = v; }
          var score = (hi - lo) * Math.log(b.length + 1); if (score > best) { best = score; bi = k; ch = c; }
        }
      });
      if (bi < 0 || best <= 0) break;
      var box = boxes[bi]; box.sort(function (a, b) { return a[ch] - b[ch]; });
      var mid = box.length >> 1; boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
    }
    var pal = new Uint8Array(768);
    boxes.forEach(function (b, k) { var r = 0, g = 0, bl = 0; b.forEach(function (p) { r += p[0]; g += p[1]; bl += p[2]; }); var n = b.length || 1; pal[k * 3] = r / n; pal[k * 3 + 1] = g / n; pal[k * 3 + 2] = bl / n; });
    return pal;
  }
  function indexer(pal) {
    var cache = new Int16Array(32768).fill(-1);
    return function (r, g, b) {
      var key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), v = cache[key];
      if (v >= 0) return v;
      var best = 0, bd = 1e9;
      for (var k = 0; k < 256; k++) { var dr = pal[k * 3] - r, dg = pal[k * 3 + 1] - g, db = pal[k * 3 + 2] - b, d = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (d < bd) { bd = d; best = k; } }
      cache[key] = best; return best;
    };
  }
  // ---- GIF LZW (variable code size, 8-bit pixels)
  function lzw(px, out) {
    var MIN = 8, CLEAR = 256, EOI = 257, size = 9, next = 258, clearing = false, dict = new Map(), acc = 0, bits = 0, block = [];
    function byte(b) { block.push(b); if (block.length === 255) { out.push(255); for (var i = 0; i < 255; i++) out.push(block[i]); block = []; } }
    function emit(code) {
      acc |= code << bits; bits += size;
      while (bits >= 8) { byte(acc & 255); acc >>= 8; bits -= 8; }
      if (clearing) { size = MIN + 1; clearing = false; } else if (next > (1 << size) - 1 && size < 12) size++;
    }
    out.push(MIN); emit(CLEAR);
    var prefix = px[0];
    for (var i = 1; i < px.length; i++) {
      var k = px[i], key = prefix * 256 + k, c = dict.get(key);
      if (c !== undefined) { prefix = c; continue; }
      emit(prefix);
      if (next < 4096) dict.set(key, next++); else { dict.clear(); next = 258; clearing = true; emit(CLEAR); }
      prefix = k;
    }
    emit(prefix); emit(EOI);
    if (bits > 0) byte(acc & 255);
    if (block.length) { out.push(block.length); for (var j = 0; j < block.length; j++) out.push(block[j]); }
    out.push(0);
  }
  function encode(canvases, delayCs) {
    var w = canvases[0].width, h = canvases[0].height;
    var datas = canvases.map(function (c) { return c.getContext('2d').getImageData(0, 0, w, h).data; });
    var pal = palette(datas), idx = indexer(pal), out = [];
    var str = function (s) { for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); }, u16 = function (v) { out.push(v & 255, (v >> 8) & 255); };
    str('GIF89a'); u16(w); u16(h); out.push(0xF7, 0, 0); for (var p = 0; p < 768; p++) out.push(pal[p]);
    out.push(0x21, 0xFF, 11); str('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0); // loop forever
    datas.forEach(function (d) {
      out.push(0x21, 0xF9, 4, 0); u16(delayCs); out.push(0, 0);
      out.push(0x2C); u16(0); u16(0); u16(w); u16(h); out.push(0);
      var px = new Uint8Array(w * h);
      for (var i = 0, j = 0; i < d.length; i += 4, j++) px[j] = idx(d[i], d[i + 1], d[i + 2]);
      lzw(px, out);
    });
    out.push(0x3B);
    return new Uint8Array(out);
  }
  function toDataUrl(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return 'data:image/gif;base64,' + btoa(s);
  }
  function make(frames, o) {
    o = o || {};
    frames.forEach(function (c) { brand(c, o); });
    var seq = frames.concat(frames.slice(1, -1).reverse()); // forward, then back
    return toDataUrl(encode(seq, 8));
  }
  window.PBGif = { W: W, H: H, ASPECT: ASPECT, grab: grab, record: record, make: make, encode: encode };
})();
