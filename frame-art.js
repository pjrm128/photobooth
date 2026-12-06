/* Artwork for the built-in frame designs. Frames point at it with bgImage/overlay = "art:<name>" (or "art:<name>:<hex colour>"),
   and it is drawn here on demand, at the frame's real size, so saved frames stay small and prints are sharp.
   PBArt.L holds each design's photo slots, shared by the art (outlines, shadows) and the frame presets. */
(function () {
  'use strict';
  const cache = new Map();
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const rr = (x, X, Y, W, H, r) => { r = Math.min(r || 0, W / 2, H / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); };
  const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const S = (x, y, w, h, shot, r, rot) => ({ x, y, w, h, shot, r: r || 0, rot: rot || 0 });

  // Photo slots per design (frame units = pixels at 300 dpi).
  const polaroidCards = [[340, 540, -7], [900, 505, 3], [1460, 545, 8]];
  const L = {
    film: [S(80, 70, 440, 315, 1), S(80, 405, 440, 315, 2), S(80, 740, 440, 315, 3), S(80, 1075, 440, 315, 4)],
    confetti: [S(60, 60, 525, 690, 1, 18), S(615, 60, 525, 690, 2, 18), S(60, 780, 525, 690, 3, 18), S(615, 780, 525, 690, 4, 18)],
    polaroid: polaroidCards.map(([cx, cy, deg], i) => { const t = deg * Math.PI / 180, ox = 0, oy = -60; // photo sits above the card's centre
      return S(Math.round(cx + ox * Math.cos(t) - oy * Math.sin(t) - 220), Math.round(cy + ox * Math.sin(t) + oy * Math.cos(t) - 220), 440, 440, i + 1, 0, deg); }),
    gala: [S(85, 95, 430, 290, 1), S(85, 415, 430, 290, 2), S(85, 735, 430, 290, 3), S(85, 1055, 430, 290, 4)],
    neon: [S(70, 70, 460, 310, 1, 14), S(70, 405, 460, 310, 2, 14), S(70, 740, 460, 310, 3, 14), S(70, 1075, 460, 310, 4, 14)],
    retro: [S(90, 90, 1020, 1160, 1, 70)],
    magazine: [S(0, 0, 1200, 1800, 1)],
    comic: [S(60, 60, 1080, 800, 1), S(60, 900, 520, 660, 2), S(620, 900, 520, 660, 3)],
    gallery: [S(90, 90, 1620, 880, 1)],
    brand: [S(40, 40, 520, 318, 1), S(40, 378, 520, 318, 2), S(40, 716, 520, 318, 3), S(40, 1054, 520, 318, 4)],
  };

  const ART = {
    film(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#151515'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#efe9dc';
      for (let y = 30; y < h - 20; y += 62) { rr(x, 22, y, 30, 38, 6); x.fill(); rr(x, w - 52, y, 30, 38, 6); x.fill(); }
      x.fillStyle = '#e89a3c'; x.font = '700 20px "Courier New", monospace'; x.textAlign = 'center';
      L.film.forEach((s, i) => { x.save(); x.translate(66, s.y + s.h / 2); x.rotate(-Math.PI / 2); x.fillText(`${12 + i * 2}  \u25b8  ${12 + i * 2}A`, 0, 0); x.restore(); });
      x.fillStyle = '#2a2a2a'; L.film.forEach((s) => x.fillRect(s.x - 6, s.y - 6, s.w + 12, s.h + 12));
      return c;
    },
    confetti(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); confettiBits(x, w, h, 11, 170, false); return c;
    },
    'confetti-ov'(w, h) { const [c, x] = mk(w, h); confettiBits(x, w, h, 23, 34, true); return c; },
    polaroid(w, h) {
      const [c, x] = mk(w, h);
      x.fillStyle = '#c9a57b'; x.fillRect(0, 0, w, h);
      const r = seeded(5); x.fillStyle = 'rgba(90,60,30,.13)'; for (let i = 0; i < w * h / 160; i++) { x.fillRect(r() * w, r() * h, 2.2, 2.2); }
      polaroidCards.forEach(([cx, cy, deg]) => {
        x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180);
        x.shadowColor = 'rgba(0,0,0,.32)'; x.shadowBlur = 28; x.shadowOffsetY = 12; x.fillStyle = '#fffdf8'; x.fillRect(-260, -310, 520, 640);
        x.restore();
      });
      return c;
    },
    'polaroid-ov'(w, h) {
      const [c, x] = mk(w, h);
      polaroidCards.forEach(([cx, cy, deg], i) => {
        x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180); x.translate(0, -310); x.rotate((i % 2 ? 4 : -5) * Math.PI / 180);
        x.fillStyle = 'rgba(246,239,226,.88)'; x.fillRect(-80, -22, 160, 44);
        x.fillStyle = 'rgba(228,87,46,.28)'; for (let k = -80; k < 80; k += 14) { x.beginPath(); x.moveTo(k, -22); x.lineTo(k + 7, -22); x.lineTo(k + 7 - 30, 22); x.lineTo(k - 30, 22); x.closePath(); x.fill(); }
        x.restore();
      });
      return c;
    },
    gala(w, h) {
      const [c, x] = mk(w, h), gold = '#c9a24a'; x.fillStyle = '#0d0d0d'; x.fillRect(0, 0, w, h);
      x.strokeStyle = gold; x.lineWidth = 3; x.strokeRect(24, 24, w - 48, h - 48); x.lineWidth = 1.5; x.strokeRect(38, 38, w - 76, h - 76);
      [[38, 38, 1, 1], [w - 38, 38, -1, 1], [38, h - 38, 1, -1], [w - 38, h - 38, -1, -1]].forEach(([cx, cy, sx, sy]) => { // corner fans
        x.save(); x.translate(cx, cy); x.scale(sx, sy); x.lineWidth = 2;
        for (let r = 18; r <= 54; r += 12) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI / 2); x.stroke(); }
        for (let a = 0; a <= 4; a++) { const t = a * Math.PI / 8; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(t) * 54, Math.sin(t) * 54); x.stroke(); }
        x.restore();
      });
      x.lineWidth = 2; L.gala.forEach((s) => x.strokeRect(s.x - 10, s.y - 10, s.w + 20, s.h + 20));
      const cy = 1650; x.lineWidth = 2.5; // chevrons + diamond under the title
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(170 - i * 16, cy - 10 + i * 12); x.lineTo(300, cy - 50 + i * 12); x.lineTo(430 + i * 16, cy - 10 + i * 12); x.stroke(); }
      x.fillStyle = gold; x.beginPath(); x.moveTo(300, 1695); x.lineTo(314, 1712); x.lineTo(300, 1729); x.lineTo(286, 1712); x.closePath(); x.fill();
      return c;
    },
    neon(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#120f26'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(34,232,255,.08)'; x.lineWidth = 2; for (let y = 0; y < h; y += 40) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
      x.strokeStyle = 'rgba(255,61,242,.08)'; for (let X = 0; X < w; X += 40) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }
      L.neon.forEach((s, i) => glowRect(x, s, i % 2 ? '#22e8ff' : '#ff3df2'));
      glowLine(x, 120, 1560, 480, 1560, '#ff3df2'); glowLine(x, 180, 1700, 420, 1700, '#22e8ff');
      return c;
    },
    retro(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#f4e3c1'; x.fillRect(0, 0, w, h);
      x.save(); x.translate(w / 2, h + 120); x.fillStyle = 'rgba(242,177,52,.55)';
      for (let a = 0; a < 36; a++) { if (a % 2) continue; const t0 = (a / 36) * Math.PI * 2, t1 = ((a + 1) / 36) * Math.PI * 2; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 2600, t0, t1); x.closePath(); x.fill(); }
      x.restore();
      [['#c8553d', 54], ['#e8833a', 38], ['#f2b134', 22]].forEach(([col, off]) => { rr(x, 90 - off + 14, 90 - off + 26, 1020 + off * 2 - 28, 1160 + off * 2 - 28, 90); x.strokeStyle = col; x.lineWidth = 16; x.stroke(); });
      const s = L.retro[0]; rr(x, s.x + 16, s.y + 16, s.w, s.h, s.r); x.fillStyle = '#e8833a'; x.fill();
      rr(x, 150, 1340, 900, 150, 75); x.fillStyle = '#c8553d'; x.fill(); x.lineWidth = 8; x.strokeStyle = '#5a2e1a'; x.stroke();
      return c;
    },
    'retro-ov'(w, h) { const [c, x] = mk(w, h), s = L.retro[0]; rr(x, s.x, s.y, s.w, s.h, s.r); x.lineWidth = 14; x.strokeStyle = '#5a2e1a'; x.stroke(); return c; },
    'magazine-ov'(w, h) {
      const [c, x] = mk(w, h);
      let g = x.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, 520);
      g = x.createLinearGradient(0, h - 700, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); x.fillStyle = g; x.fillRect(0, h - 700, w, 700);
      x.fillStyle = '#e4322b'; x.fillRect(60, 60, w - 120, 16); x.fillRect(60, 300, w - 120, 8);
      x.save(); x.translate(980, 520); x.rotate(-0.18); x.fillStyle = '#f7c531'; x.beginPath();
      for (let i = 0; i < 24; i++) { const r = i % 2 ? 118 : 140, t = i * Math.PI / 12; x.lineTo(Math.cos(t) * r, Math.sin(t) * r); } x.closePath(); x.fill();
      x.fillStyle = '#2b1a00'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 44px "PB Grotesk", "Arial Black", sans-serif'; x.fillText('COVER', 0, -22); x.fillText('STAR!', 0, 28);
      x.restore();
      x.fillStyle = '#fff'; x.font = '700 30px "PB Grotesk", Helvetica, sans-serif'; x.textAlign = 'left'; x.fillText('ISSUE No. 1  \u00b7  SPECIAL EDITION', 64, 345);
      return c;
    },
    comic(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#ffd34d'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#f3a21b'; for (let y = 0; y < h; y += 22) for (let X = (y / 22) % 2 ? 11 : 0; X < w; X += 22) { x.beginPath(); x.arc(X, y, 5.5, 0, 7); x.fill(); }
      x.save(); x.translate(w / 2, 430); x.fillStyle = 'rgba(255,255,255,.55)';
      for (let a = 0; a < 40; a += 2) { const t0 = a / 40 * Math.PI * 2, t1 = (a + 1) / 40 * Math.PI * 2; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 1400, t0, t1); x.closePath(); x.fill(); }
      x.restore(); x.fillStyle = '#ffd34d'; x.fillRect(0, 1580, w, 220); x.fillStyle = '#f3a21b';
      for (let y = 1580; y < h; y += 22) for (let X = (y / 22) % 2 ? 11 : 0; X < w; X += 22) { x.beginPath(); x.arc(X, y, 5.5, 0, 7); x.fill(); }
      return c;
    },
    'comic-ov'(w, h) {
      const [c, x] = mk(w, h); x.lineJoin = 'round';
      L.comic.forEach((s) => { x.lineWidth = 14; x.strokeStyle = '#141414'; x.strokeRect(s.x, s.y, s.w, s.h); });
      x.save(); x.translate(900, 200); x.fillStyle = '#fff'; x.strokeStyle = '#141414'; x.lineWidth = 9; // speech bubble
      x.beginPath(); x.ellipse(0, 0, 190, 110, 0, 0, Math.PI * 2); x.moveTo(-80, 90); x.lineTo(-150, 190); x.lineTo(-20, 105); x.fill(); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 186, 106, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#141414'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 96px "PB Grotesk", "Arial Black", Impact, sans-serif'; x.fillText('WOW!', 0, 6); x.restore();
      x.save(); x.translate(130, 950); x.rotate(-0.2); burst(x, 0, 0, 120, 82, '#e4322b'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 58px "PB Grotesk", "Arial Black", Impact, sans-serif'; x.fillText('POW', 0, 4); x.restore();
      x.beginPath(); x.moveTo(90, 1610); x.lineTo(1110, 1610); x.lineTo(1080, 1735); x.lineTo(120, 1735); x.closePath();
      x.fillStyle = '#e4322b'; x.fill(); x.lineWidth = 10; x.strokeStyle = '#141414'; x.stroke();
      return c;
    },
    gallery(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#e4e2dc'; x.lineWidth = 3; x.strokeRect(30, 30, w - 60, h - 60);
      const s = L.gallery[0]; x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(s.x + 6, s.y + 10, s.w, s.h);
      x.strokeStyle = '#151515'; x.lineWidth = 2; x.beginPath(); x.moveTo(90, 1015); x.lineTo(w - 90, 1015); x.stroke();
      return c;
    },
    brand(w, h, col) {
      const [c, x] = mk(w, h); col = /^#[\da-f]{6}$/i.test(col || '') ? col : '#e4572e';
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = col; x.fillRect(0, 1400, w, h - 1400);
      x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 1400, w, 10);
      x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(w / 2, 1478, 42, 0, 7); x.fill();
      x.fillStyle = col; rr(x, w / 2 - 24, 1462, 48, 34, 6); x.fill(); x.fillRect(w / 2 - 10, 1455, 20, 10);
      x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, 1479, 10, 0, 7); x.fill();
      return c;
    },
    xmasStrip(w, h) { return xmas(w, h, [[95, 1640, 0.9, false], [505, 1640, 0.9, true]]); },
    xmasCard(w, h) { return xmas(w, h, [[150, 1090, 1.1, false], [1650, 1090, 1.1, true]]); },
  };

  function confettiBits(x, w, h, seed, n, onEdges) {
    const r = seeded(seed), cols = ['#e24b4a', '#378add', '#ef9f27', '#1d9e75', '#d4537e', '#7f77dd', '#f7c531'];
    for (let i = 0; i < n; i++) {
      let X = r() * w, Y = r() * h;
      if (onEdges) { const s = L.confetti[i % 4]; const side = Math.floor(r() * 4); X = side < 2 ? s.x + r() * s.w : s.x + (side === 2 ? 0 : s.w) + (r() - .5) * 40; Y = side < 2 ? s.y + (side === 0 ? 0 : s.h) + (r() - .5) * 40 : s.y + r() * s.h; }
      x.save(); x.translate(X, Y); x.rotate(r() * Math.PI); x.fillStyle = cols[Math.floor(r() * cols.length)];
      const k = r(); if (k < 0.4) { x.beginPath(); x.arc(0, 0, 7 + r() * 7, 0, 7); x.fill(); } else if (k < 0.8) x.fillRect(-14, -6, 28, 12);
      else { x.lineWidth = 6; x.strokeStyle = x.fillStyle; x.beginPath(); x.moveTo(-18, 0); x.bezierCurveTo(-6, -14, 6, 14, 18, 0); x.stroke(); }
      x.restore();
    }
  }
  function glowRect(x, s, col) { x.save(); x.shadowColor = col; x.lineWidth = 6; x.strokeStyle = col; for (const b of [30, 12]) { x.shadowBlur = b; rr(x, s.x - 9, s.y - 9, s.w + 18, s.h + 18, s.r + 8); x.stroke(); } x.restore(); }
  function glowLine(x, a, b, c2, d, col) { x.save(); x.shadowColor = col; x.shadowBlur = 20; x.strokeStyle = col; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); x.restore(); }
  function burst(x, cx, cy, ro, ri, col) { x.beginPath(); for (let i = 0; i < 22; i++) { const r = i % 2 ? ri : ro, t = i * Math.PI / 11; x.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); } x.closePath(); x.fillStyle = col; x.fill(); x.lineWidth = 8; x.strokeStyle = '#141414'; x.stroke(); }
  function xmas(w, h, holly) {
    const [c, x] = mk(w, h);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#11442f'); g.addColorStop(1, '#0a2a1f'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const rnd = seeded(7);
    for (let i = 0, n = Math.round(w * h / 2600); i < n; i++) { x.globalAlpha = 0.18 + rnd() * 0.5; x.fillStyle = '#fff'; x.beginPath(); x.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 4.5, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    const b = Math.round(Math.min(w, h) * 0.024), m = Math.round(b * 0.6);
    x.save(); x.beginPath(); x.rect(m, m, w - 2 * m, h - 2 * m); x.rect(m + b, m + b, w - 2 * (m + b), h - 2 * (m + b)); x.clip('evenodd');
    x.fillStyle = '#fffdf8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c62f2f'; x.lineWidth = b * 0.75;
    for (let t = -h; t < w + h; t += b * 1.6) { x.beginPath(); x.moveTo(t, 0); x.lineTo(t + h, h); x.stroke(); }
    x.restore();
    holly.forEach(([cx, cy, k, flip]) => {
      x.save(); x.translate(cx, cy); x.scale(flip ? -k : k, k);
      const leaf = (rot) => { x.save(); x.rotate(rot); x.beginPath(); x.moveTo(0, 0);
        [[22, -16], [40, -6], [58, -18], [76, -4], [96, 0]].forEach(([px, py], i) => x.quadraticCurveTo(px - 8, py + (i % 2 ? -10 : 6), px, py));
        [[76, 6], [58, 18], [40, 8], [22, 16]].forEach(([px, py]) => x.quadraticCurveTo(px + 8, py - 8, px, py)); x.quadraticCurveTo(8, 8, 0, 0);
        x.fillStyle = '#2e8b4a'; x.fill(); x.strokeStyle = '#1b5e31'; x.lineWidth = 3; x.stroke();
        x.beginPath(); x.moveTo(4, 0); x.lineTo(90, 0); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.stroke(); x.restore(); };
      leaf(-0.5); leaf(-2.7);
      [[-6, -4], [8, 6], [-10, 12]].forEach(([bx, by]) => { x.beginPath(); x.arc(bx, by, 11, 0, 7); x.fillStyle = '#d6302e'; x.fill(); x.strokeStyle = '#8e1b1b'; x.lineWidth = 2; x.stroke();
        x.beginPath(); x.arc(bx - 3.5, by - 3.5, 3.2, 0, 7); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill(); });
      x.restore();
    });
    return c;
  }

  // "art:name" or "art:name:#rrggbb" → a canvas at the frame's size (cached).
  function get(src, w, h) {
    const [, name, arg] = String(src).split(':'); const fn = ART[name]; if (!fn || !w || !h) return null;
    const key = `${src}@${w}x${h}`; let c = cache.get(key);
    if (!c) { c = fn(w, h, arg); cache.set(key, c); if (cache.size > 40) cache.delete(cache.keys().next().value); }
    return c;
  }
  const isArt = (src) => typeof src === 'string' && src.indexOf('art:') === 0;
  // Fonts the designs use: load them up front so the first frame drawn already has them.
  const FONT_SPECS = ['400 40px "PB Marker"', '700 40px "PB Grotesk"', '500 40px "PB Grotesk"', '600 40px "PB Serif"', 'italic 500 40px "PB Serif"', '400 40px "PB Groovy"', '400 40px "PB Neon"', '700 40px "PB DM"', '400 40px "PB DM"', '800 40px "PB Sans"'];
  const fontsReady = (document.fonts && document.fonts.load ? Promise.all(FONT_SPECS.map((f) => document.fonts.load(f).catch(() => null))) : Promise.resolve())
    .then(() => { cache.clear(); });
  window.PBArt = { L, get, isArt, fontsReady };
})();
