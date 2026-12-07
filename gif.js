/* Photo flipbook: every photo of the session, one after another, saved as an animated GIF (plays on every phone).
   Shared by the desktop booth and the phone/tablet booth. ASCII only.
   PBGif.fromShots(shots, { aspect, filter(canvas)->canvas, event, accent, font, hold }) -> 'data:image/gif;base64,...'
     aspect: shape of the GIF (default: the first photo's); hold: hundredths of a second per photo */
(function () {
  'use strict';
  var MAX = 560;
  function fit(src, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var sw = src.width, sh = src.height, k = Math.max(w / sw, h / sh), cw = w / k, ch = h / k;
    c.getContext('2d').drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h); return c;
  }
  function brand(c, o) {
    if (!o.event) return;
    var W = c.width, H = c.height, x = c.getContext('2d'), bh = Math.round(Math.min(W, H) * 0.11);
    x.fillStyle = o.accent || '#e4572e'; x.fillRect(0, H - bh, W, bh);
    var m = /^#?([\da-f]{6})$/i.exec(o.accent || ''), n = m ? parseInt(m[1], 16) : 0xe4572e;
    var lin = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    var L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); // white text unless dark reads better
    x.fillStyle = 1.05 / (L + 0.05) >= (L + 0.05) / 0.0575 ? '#ffffff' : '#151515'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var size = Math.round(bh * 0.48); x.font = size + 'px ' + (o.font || 'sans-serif');
    while (size > 12 && x.measureText(o.event).width > W - 32) { size -= 2; x.font = size + 'px ' + (o.font || 'sans-serif'); }
    x.fillText(o.event, W / 2, H - bh / 2 + 1);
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
  // The session's photos cropped to one shape (even sizes, longest side max), filtered and branded; also used for the MP4.
  function frames(shots, o, max) {
    o = o || {}; max = max || MAX;
    var a = o.aspect || shots[0].width / shots[0].height; a = Math.max(0.6, Math.min(1.8, a));
    var w = (a >= 1 ? max : Math.round(max * a)) & ~1, h = (a >= 1 ? Math.round(max / a) : max) & ~1;
    return shots.map(function (s) { var c = fit(s, w, h); if (o.filter) c = o.filter(c) || c; if (c.width !== w || c.height !== h) c = fit(c, w, h); brand(c, o); return c; });
  }
  function fromShots(shots, o) { o = o || {}; return toDataUrl(encode(frames(shots, o), o.hold || 45)); }
  window.PBGif = { fromShots: fromShots, frames: frames, encode: encode };
})();
