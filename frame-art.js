/* Artwork for the built-in frame designs. Frames point at it with bgImage/overlay = "art:<name>" (or "art:<name>:<hex colour>"),
   and it is drawn here on demand, at the frame's real size, so saved frames stay small and prints are sharp.
   PBArt.L holds each design's photo slots, shared by the art (mats, outlines, shadows) and the frame presets. */
(function () {
  'use strict';
  const cache = new Map();
  const TAU = Math.PI * 2;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const rr = (x, X, Y, W, H, r) => { r = Math.min(r || 0, W / 2, H / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); };
  const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const S = (x, y, w, h, shot, r, rot) => ({ x, y, w, h, shot, r: r || 0, rot: rot || 0 });
  const font = (wt, px, fam, it) => `${it ? 'italic ' : ''}${wt} ${px}px ${fam}`;

  // Photo slots per design (frame units = pixels at 300 dpi).
  const polaroidCards = [[340, 540, -7], [900, 505, 3], [1460, 545, 8]];
  const L = {
    film: [S(80, 70, 440, 315, 1, 10), S(80, 405, 440, 315, 2, 10), S(80, 740, 440, 315, 3, 10), S(80, 1075, 440, 315, 4, 10)],
    confetti: [S(70, 70, 515, 680, 1, 20), S(615, 70, 515, 680, 2, 20), S(70, 785, 515, 680, 3, 20), S(615, 785, 515, 680, 4, 20)],
    polaroid: polaroidCards.map(([cx, cy, deg], i) => { const t = deg * Math.PI / 180; // photo sits 60 above the card's centre
      return S(Math.round(cx + 60 * Math.sin(t) - 220), Math.round(cy - 60 * Math.cos(t) - 220), 440, 440, i + 1, 0, deg); }),
    gala: [S(85, 95, 430, 290, 1), S(85, 415, 430, 290, 2), S(85, 735, 430, 290, 3), S(85, 1055, 430, 290, 4)],
    neon: [S(70, 70, 460, 300, 1, 14), S(70, 395, 460, 300, 2, 14), S(70, 720, 460, 300, 3, 14), S(70, 1045, 460, 300, 4, 14)],
    retro: [S(90, 90, 1020, 1160, 1, 70)],
    magazine: [S(0, 0, 1200, 1800, 1)],
    comic: [S(60, 60, 1080, 800, 1), S(60, 900, 520, 660, 2), S(620, 900, 520, 660, 3)],
    gallery: [S(130, 120, 1540, 820, 1)],
    brand: [S(40, 40, 520, 318, 1, 12), S(40, 378, 520, 318, 2, 12), S(40, 716, 520, 318, 3, 12), S(40, 1054, 520, 318, 4, 12)],
  };

  // ---------------------------------------------------------------- shared touches
  function grain(x, w, h, amt, seed) { // fine paper/film grain
    const r = seeded(seed || 3), n = Math.round(w * h / 55);
    for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${amt * r()})` : `rgba(255,255,255,${amt * r()})`; x.fillRect(r() * w, r() * h, 1.6, 1.6); }
  }
  function vignette(x, w, h, a) { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  function shadowBox(x, X, Y, W, H, r, fill, blur, dy, a) { x.save(); x.shadowColor = `rgba(0,0,0,${a})`; x.shadowBlur = blur; x.shadowOffsetY = dy; rr(x, X, Y, W, H, r); x.fillStyle = fill; x.fill(); x.restore(); }
  function goldGrad(x, x0, y0, x1, y1) { const g = x.createLinearGradient(x0, y0, x1, y1); [['#8a6a2a', 0], ['#e9cf8a', 0.22], ['#b08d3e', 0.45], ['#f6e3a6', 0.68], ['#9c7a33', 1]].forEach(([c, o]) => g.addColorStop(o, c)); return g; }
  function sparkle(x, cx, cy, r, col) { x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r); x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fillStyle = col; x.fill(); }
  const inBox = (X, Y, b) => X > b[0] && X < b[0] + b[2] && Y > b[1] && Y < b[1] + b[3];

  const ART = {
    // ------------------------------------------------------------ Film strip
    film(w, h) {
      const [c, x] = mk(w, h);
      const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0d0d0d'); g.addColorStop(0.5, '#1c1b1a'); g.addColorStop(1, '#0d0d0d'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      grain(x, w, h, 0.25, 11);
      for (let y = 26; y < h - 30; y += 60) { [22, w - 52].forEach((X) => { rr(x, X, y, 30, 40, 7); x.fillStyle = '#f2ead8'; x.fill(); rr(x, X, y, 30, 6, 3); x.fillStyle = 'rgba(0,0,0,.18)'; x.fill(); }); }
      x.fillStyle = '#e8923a'; x.font = font(700, 19, '"Courier New", monospace'); x.textAlign = 'center'; x.textBaseline = 'middle';
      L.film.forEach((s, i) => {
        x.save(); x.translate(66, s.y + s.h / 2); x.rotate(-Math.PI / 2); x.fillText(`\u25b8 ${12 + i * 2}`, -90, 0); x.fillText(`${12 + i * 2}A`, 90, 0); x.restore();
        x.save(); x.translate(w - 66, s.y + s.h / 2); x.rotate(Math.PI / 2); x.fillText('KATAPULT 400', 0, 0); x.restore();
        rr(x, s.x - 7, s.y - 7, s.w + 14, s.h + 14, s.r + 5); x.fillStyle = '#060606'; x.fill();
      });
      x.strokeStyle = 'rgba(232,146,58,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(150, 1455); x.lineTo(450, 1455); x.moveTo(150, 1650); x.lineTo(450, 1650); x.stroke();
      return c;
    },
    'film-ov'(w, h) { // warm light leaks that just kiss the photo edges
      const [c, x] = mk(w, h); x.globalCompositeOperation = 'screen';
      const leak = (cx, cy, r, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
      leak(w + 40, 60, 420, 'rgba(255,120,40,.45)'); leak(-60, 1180, 380, 'rgba(255,70,60,.30)'); leak(w + 20, 820, 260, 'rgba(255,190,80,.22)');
      return c;
    },

    // ------------------------------------------------------------ Confetti party
    confetti(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#fffaf3'; x.fillRect(0, 0, w, h); grain(x, w, h, 0.05, 4);
      confettiBits(x, w, h, 11, 260, false);
      L.confetti.forEach((s) => shadowBox(x, s.x - 14, s.y - 14, s.w + 28, s.h + 28, s.r + 10, '#ffffff', 26, 10, 0.16));
      return c;
    },
    'confetti-ov'(w, h) { const [c, x] = mk(w, h); confettiBits(x, w, h, 23, 30, true); return c; },

    // ------------------------------------------------------------ Polaroid stack
    polaroid(w, h) {
      const [c, x] = mk(w, h);
      const g = x.createRadialGradient(w / 2, h * 0.45, 100, w / 2, h / 2, w * 0.7); g.addColorStop(0, '#d6b386'); g.addColorStop(1, '#b48a5a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const r = seeded(5); x.lineCap = 'round';
      for (let i = 0; i < 2600; i++) { const X = r() * w, Y = r() * h, a = r() * TAU, l = 6 + r() * 22; x.strokeStyle = r() < 0.6 ? 'rgba(90,58,28,.16)' : 'rgba(255,240,215,.22)'; x.lineWidth = 1 + r() * 1.4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); }
      grain(x, w, h, 0.12, 9); vignette(x, w, h, 0.28);
      polaroidCards.forEach(([cx, cy, deg]) => {
        x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180);
        x.shadowColor = 'rgba(40,22,5,.38)'; x.shadowBlur = 34; x.shadowOffsetY = 16;
        const pg = x.createLinearGradient(0, -310, 0, 330); pg.addColorStop(0, '#fffefa'); pg.addColorStop(1, '#f3eee2'); x.fillStyle = pg; x.fillRect(-260, -310, 520, 640);
        x.shadowColor = 'transparent'; x.fillStyle = '#1d1b18'; x.fillRect(-222, -282, 444, 444);
        x.restore();
      });
      // white-marker doodles around the title
      x.strokeStyle = 'rgba(255,253,245,.9)'; x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); for (let X = 640; X <= 1160; X += 4) { const Y = 1082 + Math.sin(X / 26) * 6; X === 640 ? x.moveTo(X, Y) : x.lineTo(X, Y); } x.stroke();
      [[455, 1010, 24], [1350, 1045, 20], [1318, 972, 12]].forEach(([X, Y, s]) => { x.beginPath(); for (let i = 0; i <= 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? s * 0.45 : s; i ? x.lineTo(X + Math.cos(t) * q, Y + Math.sin(t) * q) : x.moveTo(X + Math.cos(t) * q, Y + Math.sin(t) * q); } x.closePath(); x.stroke(); });
      return c;
    },
    'polaroid-ov'(w, h) {
      const [c, x] = mk(w, h), words = ['best night!', 'us \u2665', 'cheers!'], tapes = ['rgba(240,170,160,.82)', 'rgba(170,210,200,.82)', 'rgba(245,215,140,.85)'];
      polaroidCards.forEach(([cx, cy, deg], i) => {
        x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180);
        x.fillStyle = '#3b2a1a'; x.font = font(400, 50, '"PB Marker", "Marker Felt", cursive'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(words[i], 0, 248);
        x.translate(0, -310); x.rotate((i % 2 ? 5 : -6) * Math.PI / 180); // washi tape with torn ends
        x.beginPath(); x.moveTo(-90, -24); for (let k = 0; k <= 6; k++) x.lineTo(90 + (k % 2 ? 5 : -2), -24 + k * 8); for (let k = 0; k <= 6; k++) x.lineTo(-90 + (k % 2 ? -5 : 2), 24 - k * 8); x.closePath();
        x.fillStyle = tapes[i]; x.fill(); x.save(); x.clip(); x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = -100; k < 100; k += 18) x.fillRect(k, -24, 6, 48); x.restore();
        x.restore();
      });
      return c;
    },

    // ------------------------------------------------------------ Art deco gala
    gala(w, h) {
      const [c, x] = mk(w, h);
      const bg = x.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, h * 0.7); bg.addColorStop(0, '#1a1712'); bg.addColorStop(1, '#070707'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
      grain(x, w, h, 0.12, 21);
      const G = goldGrad(x, 0, 0, w, h); x.strokeStyle = G; x.fillStyle = G;
      x.lineWidth = 3; x.strokeRect(22, 22, w - 44, h - 44); x.lineWidth = 1.2; x.strokeRect(34, 34, w - 68, h - 68);
      // stepped deco corners
      [[34, 34, 1, 1], [w - 34, 34, -1, 1], [34, h - 34, 1, -1], [w - 34, h - 34, -1, -1]].forEach(([cx, cy, sx, sy]) => {
        x.save(); x.translate(cx, cy); x.scale(sx, sy); x.lineWidth = 2;
        for (let k = 0; k < 3; k++) { const o = 10 + k * 9; x.beginPath(); x.moveTo(o, 46 - k * 4); x.lineTo(o, o); x.lineTo(46 - k * 4, o); x.stroke(); }
        x.beginPath(); x.arc(0, 0, 62, 0, Math.PI / 2); x.stroke();
        x.restore();
      });
      L.gala.forEach((s, i) => {
        x.lineWidth = 2; x.strokeRect(s.x - 12, s.y - 12, s.w + 24, s.h + 24); x.lineWidth = 1; x.strokeRect(s.x - 6, s.y - 6, s.w + 12, s.h + 12);
        if (i < 3) { const y = s.y + s.h + 25; x.beginPath(); x.moveTo(300, y - 8); x.lineTo(308, y); x.lineTo(300, y + 8); x.lineTo(292, y); x.closePath(); x.fill();
          x.lineWidth = 1.5; x.beginPath(); x.moveTo(170, y); x.lineTo(284, y); x.moveTo(316, y); x.lineTo(430, y); x.stroke(); }
      });
      // sunburst fan under the title
      x.save(); x.translate(300, 1748); x.lineWidth = 1.4; x.globalAlpha = 0.6;
      for (let i = 0; i <= 26; i++) { const t = Math.PI + (i / 26) * Math.PI; x.beginPath(); x.moveTo(Math.cos(t) * 70, Math.sin(t) * 70); x.lineTo(Math.cos(t) * 160, Math.sin(t) * 160); x.stroke(); }
      x.globalAlpha = 1; x.lineWidth = 2; [64, 168].forEach((r) => { x.beginPath(); x.arc(0, 0, r, Math.PI, TAU); x.stroke(); });
      x.beginPath(); x.arc(0, 0, 40, Math.PI, TAU); x.closePath(); x.fill(); x.restore();
      x.lineWidth = 1.5; x.beginPath(); x.moveTo(90, 1748); x.lineTo(510, 1748); x.stroke();
      return c;
    },

    // ------------------------------------------------------------ Neon night (synthwave)
    neon(w, h) {
      const [c, x] = mk(w, h);
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b0820'); g.addColorStop(0.65, '#1d0b35'); g.addColorStop(1, '#2a0a3d'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const r = seeded(13); for (let i = 0; i < 260; i++) { x.globalAlpha = 0.2 + r() * 0.6; x.fillStyle = '#fff'; x.beginPath(); x.arc(r() * w, r() * 1600, 0.8 + r() * 1.8, 0, TAU); x.fill(); } x.globalAlpha = 1;
      const H = 1712; // horizon
      const sg = x.createLinearGradient(0, 1560, 0, H); sg.addColorStop(0, '#ffd34f'); sg.addColorStop(0.55, '#ff4f9a'); sg.addColorStop(1, '#a12cff');
      x.save(); x.shadowColor = '#ff4f9a'; x.shadowBlur = 60; x.beginPath(); x.arc(300, H, 150, Math.PI, TAU); x.closePath(); x.fillStyle = sg; x.fill(); x.restore();
      x.fillStyle = g; [[1650, 5], [1668, 7], [1684, 9], [1699, 11]].forEach(([y, t]) => x.fillRect(140, y, 320, t));
      x.fillStyle = '#12061f'; x.fillRect(0, H, w, h - H);
      x.save(); x.beginPath(); x.rect(0, H, w, h - H); x.clip(); x.strokeStyle = '#ff2fb4'; x.lineWidth = 2.5; x.shadowColor = '#ff2fb4'; x.shadowBlur = 10;
      for (let k = -10; k <= 10; k++) { x.beginPath(); x.moveTo(300 + k * 14, H); x.lineTo(300 + k * 120, h); x.stroke(); }
      for (let i = 0; i < 7; i++) { const y = H + (h - H) * Math.pow(i / 6, 1.8); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
      x.restore();
      x.save(); x.shadowColor = '#22e8ff'; x.shadowBlur = 14; x.strokeStyle = '#22e8ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H); x.lineTo(w, H); x.stroke(); x.restore();
      L.neon.forEach((s, i) => glowRect(x, s, i % 2 ? '#22e8ff' : '#ff3df2'));
      return c;
    },

    // ------------------------------------------------------------ Retro sunburst
    retro(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#f6e6c6'; x.fillRect(0, 0, w, h);
      x.save(); x.translate(w / 2, h + 140);
      for (let a = 0; a < 40; a++) { const t0 = (a / 40) * TAU, t1 = ((a + 1) / 40) * TAU; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 2700, t0, t1); x.closePath(); x.fillStyle = a % 2 ? 'rgba(242,177,52,.42)' : 'rgba(232,131,58,.16)'; x.fill(); }
      x.restore();
      const glow = x.createRadialGradient(w / 2, h, 0, w / 2, h, 900); glow.addColorStop(0, 'rgba(255,247,225,.85)'); glow.addColorStop(1, 'rgba(255,247,225,0)'); x.fillStyle = glow; x.fillRect(0, 0, w, h);
      grain(x, w, h, 0.09, 17);
      [['#c8553d', 54], ['#e8833a', 38], ['#f2b134', 22]].forEach(([col, off]) => { rr(x, 90 - off + 14, 90 - off + 26, 1020 + off * 2 - 28, 1160 + off * 2 - 28, 90); x.strokeStyle = col; x.lineWidth = 16; x.stroke(); });
      const s = L.retro[0]; rr(x, s.x + 18, s.y + 18, s.w, s.h, s.r); x.fillStyle = '#5a2e1a'; x.fill();
      rr(x, 162, 1352, 900, 150, 75); x.fillStyle = '#5a2e1a'; x.fill(); // pill shadow
      rr(x, 150, 1340, 900, 150, 75); x.fillStyle = '#c8553d'; x.fill(); x.lineWidth = 8; x.strokeStyle = '#5a2e1a'; x.stroke();
      [[110, 1530, 26], [1090, 1520, 30], [180, 1700, 16], [1010, 1720, 20]].forEach(([X, Y, r]) => sparkle(x, X, Y, r, '#c8553d'));
      return c;
    },
    'retro-ov'(w, h) {
      const [c, x] = mk(w, h), s = L.retro[0]; rr(x, s.x, s.y, s.w, s.h, s.r); x.lineWidth = 14; x.strokeStyle = '#5a2e1a'; x.stroke();
      daisy(x, 1075, 125, 78, 0.2); daisy(x, 125, 1215, 62, 0.6); daisy(x, 990, 70, 34, 1.1);
      return c;
    },

    // ------------------------------------------------------------ Magazine cover
    'magazine-ov'(w, h) {
      const [c, x] = mk(w, h);
      let g = x.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, 560);
      g = x.createLinearGradient(0, h - 760, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.78)'); x.fillStyle = g; x.fillRect(0, h - 760, w, 760);
      x.fillStyle = '#e4322b'; x.fillRect(60, 60, w - 120, 14); x.fillRect(60, 300, w - 120, 6);
      x.fillStyle = '#fff'; x.font = font(700, 28, '"PB Grotesk", Helvetica, sans-serif'); x.textBaseline = 'middle';
      x.textAlign = 'left'; x.fillText('ISSUE No. 01  \u00b7  SPECIAL EDITION', 64, 340); x.textAlign = 'right'; x.fillText('PRICELESS', w - 64, 340);
      // side cover lines
      x.textAlign = 'left'; x.fillStyle = '#e4322b'; rr(x, 64, 700, 196, 46, 4); x.fill();
      x.fillStyle = '#fff'; x.font = font(700, 26, '"PB Grotesk", Helvetica, sans-serif'); x.fillText('EXCLUSIVE', 84, 724);
      x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 14; x.shadowOffsetY = 2;
      x.font = font(700, 44, '"PB Grotesk", Helvetica, sans-serif'); x.fillText('Behind', 64, 800); x.fillText('the lens', 64, 850);
      x.font = font(400, 28, '"PB Grotesk", Helvetica, sans-serif'); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText('Every pose,', 64, 900); x.fillText('every laugh', 64, 936); x.restore();
      x.save(); x.translate(985, 540); x.rotate(-0.18); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18; x.shadowOffsetY = 6; x.fillStyle = '#f7c531'; x.beginPath();
      for (let i = 0; i < 28; i++) { const r = i % 2 ? 122 : 142, t = i * Math.PI / 14; x.lineTo(Math.cos(t) * r, Math.sin(t) * r); } x.closePath(); x.fill(); x.shadowColor = 'transparent';
      x.fillStyle = '#2b1a00'; x.textAlign = 'center'; x.font = font(700, 26, '"PB Grotesk", sans-serif'); x.fillText('TONIGHT\u2019S', 0, -46);
      x.font = font(700, 50, '"PB Grotesk", "Arial Black", sans-serif'); x.fillText('COVER', 0, -2); x.fillText('STAR!', 0, 48); x.restore();
      // barcode
      x.fillStyle = '#fff'; x.fillRect(w - 214, h - 196, 150, 116); x.fillStyle = '#111'; const r = seeded(31); let bx = w - 202;
      while (bx < w - 78) { const bw = 2 + Math.floor(r() * 4); x.fillRect(bx, h - 186, bw, 74); bx += bw + 2 + Math.floor(r() * 3); }
      x.font = font(400, 15, '"Courier New", monospace'); x.textAlign = 'center'; x.fillText('0 12026 00001 9', w - 139, h - 98);
      return c;
    },

    // ------------------------------------------------------------ Comic pop
    comic(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#ffd84d'; x.fillRect(0, 0, w, h);
      x.save(); x.translate(w / 2, 460); for (let a = 0; a < 44; a += 2) { const t0 = a / 44 * TAU, t1 = (a + 1) / 44 * TAU; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 1500, t0, t1); x.closePath(); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill(); } x.restore();
      x.fillStyle = '#f39a1b'; for (let y = 0; y < h; y += 20) for (let X = (y / 20) % 2 ? 10 : 0; X < w; X += 20) { const rad = 1.2 + 5 * (y / h); x.beginPath(); x.arc(X, y, rad, 0, TAU); x.fill(); }
      x.fillStyle = '#141414'; L.comic.forEach((s) => x.fillRect(s.x + 14, s.y + 14, s.w, s.h)); // offset panel shadows
      return c;
    },
    'comic-ov'(w, h) {
      const [c, x] = mk(w, h); x.lineJoin = 'round';
      L.comic.forEach((s) => { x.lineWidth = 12; x.strokeStyle = '#141414'; x.strokeRect(s.x, s.y, s.w, s.h); });
      // caption box
      x.fillStyle = '#fff3a8'; x.fillRect(66, 66, 520, 70); x.lineWidth = 6; x.strokeRect(66, 66, 520, 70);
      x.fillStyle = '#141414'; x.font = font(700, 30, '"PB Grotesk", "Arial Black", sans-serif'); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('MEANWHILE, AT THE PARTY\u2026', 86, 102);
      x.save(); x.translate(915, 210); x.fillStyle = '#fff'; x.strokeStyle = '#141414'; x.lineWidth = 9; // speech bubble
      x.beginPath(); x.ellipse(0, 0, 190, 110, 0, 0, TAU); x.moveTo(-80, 90); x.lineTo(-150, 190); x.lineTo(-20, 105); x.fill(); x.stroke();
      x.beginPath(); x.ellipse(0, 0, 186, 106, 0, 0, TAU); x.fill();
      x.fillStyle = '#141414'; x.textAlign = 'center'; x.font = font(700, 96, '"PB Grotesk", "Arial Black", Impact, sans-serif'); x.fillText('WOW!', 0, 6); x.restore();
      x.save(); x.translate(130, 955); x.rotate(-0.2); burst(x, 0, 0, 120, 82, '#e4322b'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = font(700, 58, '"PB Grotesk", "Arial Black", Impact, sans-serif'); x.fillText('POW', 0, 4); x.restore();
      x.save(); x.translate(1085, 1510); x.rotate(0.18); burst(x, 0, 0, 92, 62, '#2f7bff'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = font(700, 44, '"PB Grotesk", "Arial Black", Impact, sans-serif'); x.fillText('BAM!', 0, 3); x.restore();
      // banner with folded tails
      x.fillStyle = '#a81d17'; x.strokeStyle = '#141414'; x.lineWidth = 8;
      [[1, 40], [-1, 1160]].forEach(([d, X]) => { x.beginPath(); x.moveTo(X, 1640); x.lineTo(X + d * 110, 1640); x.lineTo(X + d * 110, 1745); x.lineTo(X, 1745); x.lineTo(X + d * 40, 1692); x.closePath(); x.fill(); x.stroke(); });
      x.beginPath(); x.moveTo(110, 1612); x.lineTo(1090, 1612); x.lineTo(1090, 1722); x.lineTo(110, 1722); x.closePath(); x.fillStyle = '#e4322b'; x.fill(); x.stroke();
      return c;
    },

    // ------------------------------------------------------------ Clean gallery
    gallery(w, h) {
      const [c, x] = mk(w, h); x.fillStyle = '#fbfaf7'; x.fillRect(0, 0, w, h); grain(x, w, h, 0.035, 8);
      x.strokeStyle = '#dedad2'; x.lineWidth = 2; x.strokeRect(36, 36, w - 72, h - 72);
      const s = L.gallery[0];
      shadowBox(x, s.x - 40, s.y - 40, s.w + 80, s.h + 80, 0, '#ffffff', 30, 8, 0.10); // mat
      x.strokeStyle = '#e6e2da'; x.lineWidth = 2; x.strokeRect(s.x - 40, s.y - 40, s.w + 80, s.h + 80);
      x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3; x.strokeRect(s.x - 2, s.y - 2, s.w + 4, s.h + 4); // bevel
      x.fillStyle = '#151515'; x.fillRect(90, 1040, 60, 4);
      return c;
    },

    // ------------------------------------------------------------ Brand bar
    brand(w, h, col) {
      const [c, x] = mk(w, h); col = /^#[\da-f]{6}$/i.test(col || '') ? col : '#e4572e';
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      L.brand.forEach((s) => shadowBox(x, s.x, s.y, s.w, s.h, s.r, '#eeeeee', 14, 4, 0.14));
      const top = 1420; x.beginPath(); x.moveTo(0, top + 18); for (let X = 0; X <= w; X += 10) x.lineTo(X, top + 18 - Math.sin(X / w * TAU) * 16); x.lineTo(w, h); x.lineTo(0, h); x.closePath();
      x.fillStyle = col; x.fill(); x.save(); x.clip();
      const sh = x.createLinearGradient(0, top, 0, h); sh.addColorStop(0, 'rgba(255,255,255,.14)'); sh.addColorStop(1, 'rgba(0,0,0,.16)'); x.fillStyle = sh; x.fillRect(0, top - 20, w, h);
      x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 14; for (let k = -h; k < w + h; k += 44) { x.beginPath(); x.moveTo(k, top - 40); x.lineTo(k + 420, h); x.stroke(); }
      x.restore();
      // camera badge
      x.save(); x.shadowColor = 'rgba(0,0,0,.2)'; x.shadowBlur = 12; x.shadowOffsetY = 4; x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, 1505, 44, 0, TAU); x.fill(); x.restore();
      x.fillStyle = col; rr(x, w / 2 - 25, 1490, 50, 34, 8); x.fill(); rr(x, w / 2 - 10, 1483, 20, 10, 3); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, 1507, 11, 0, TAU); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(w / 2, 1507, 6, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(220, 1700, 160, 2);
      return c;
    },
    xmasStrip(w, h) { return xmas(w, h, [[95, 1640, 0.9, false], [505, 1640, 0.9, true]]); },
    xmasCard(w, h) { return xmas(w, h, [[150, 1090, 1.1, false], [1650, 1090, 1.1, true]]); },
  };

  function confettiBits(x, w, h, seed, n, onEdges) {
    const r = seeded(seed), cols = ['#ff6b6b', '#f7b32b', '#2ec4b6', '#9b5de5', '#f15bb5', '#4d96ff'], textBox = [170, 1520, 860, 260];
    for (let i = 0; i < n; i++) {
      let X = r() * w, Y = r() * h;
      if (onEdges) { const s = L.confetti[i % 4]; const side = Math.floor(r() * 4); X = side < 2 ? s.x + r() * s.w : s.x + (side === 2 ? 0 : s.w) + (r() - .5) * 50; Y = side < 2 ? s.y + (side === 0 ? 0 : s.h) + (r() - .5) * 50 : s.y + r() * s.h; }
      else if (inBox(X, Y, textBox)) continue;
      x.save(); x.translate(X, Y); x.rotate(r() * Math.PI); const col = cols[Math.floor(r() * cols.length)]; x.fillStyle = col;
      const k = r(), z = 0.7 + r() * 0.7;
      if (k < 0.3) { x.beginPath(); x.arc(0, 0, 8 * z, 0, TAU); x.fill(); }
      else if (k < 0.62) { rr(x, -15 * z, -6 * z, 30 * z, 12 * z, 3); x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(-15 * z, -6 * z, 30 * z, 4 * z); }
      else if (k < 0.85) { x.lineWidth = 6 * z; x.lineCap = 'round'; x.strokeStyle = col; x.beginPath(); x.moveTo(-22 * z, 0); x.bezierCurveTo(-8 * z, -16 * z, 8 * z, 16 * z, 22 * z, 0); x.stroke(); }
      else sparkle(x, 0, 0, 14 * z, '#f7b32b');
      x.restore();
    }
  }
  function daisy(x, cx, cy, r, rot) {
    x.save(); x.translate(cx, cy); x.rotate(rot); x.shadowColor = 'rgba(90,46,26,.25)'; x.shadowBlur = 8; x.shadowOffsetY = 3;
    for (let i = 0; i < 10; i++) { x.save(); x.rotate(i * TAU / 10); x.beginPath(); x.ellipse(r * 0.55, 0, r * 0.45, r * 0.17, 0, 0, TAU); x.fillStyle = '#fffaf0'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#5a2e1a'; x.stroke(); x.restore(); }
    x.shadowColor = 'transparent'; x.beginPath(); x.arc(0, 0, r * 0.26, 0, TAU); x.fillStyle = '#f2b134'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#5a2e1a'; x.stroke(); x.restore();
  }
  function glowRect(x, s, col) { x.save(); x.shadowColor = col; x.strokeStyle = col; for (const [b, lw] of [[36, 8], [16, 6], [4, 3]]) { x.shadowBlur = b; x.lineWidth = lw; rr(x, s.x - 10, s.y - 10, s.w + 20, s.h + 20, s.r + 8); x.stroke(); } x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.5; x.shadowBlur = 0; rr(x, s.x - 10, s.y - 10, s.w + 20, s.h + 20, s.r + 8); x.stroke(); x.restore(); }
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

  // "art:name" or "art:name:#rrggbb" \u2192 a canvas at the frame's size (cached).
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
