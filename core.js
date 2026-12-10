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
const FONTS = ['PB Grotesk', 'PB Serif', 'PB DM', 'PB Groovy', 'PB Neon', 'PB Marker', 'PB Sans', 'Helvetica Neue', 'Arial Black', 'Georgia', 'Futura', 'Avenir Next', 'Didot', 'Courier New', 'Brush Script MT', 'Impact', 'Trebuchet MS', 'Times New Roman', 'Marker Felt', 'Segoe UI', 'Verdana'];

const uid = () => Math.random().toString(36).slice(2, 10);
const txt = (text, x, y, size, extra) => Object.assign({ id: uid(), type: 'text', text, x, y, size, color: '#222222', font: 'Helvetica Neue', align: 'center', bold: true, italic: false }, extra || {});
const slot = (x, y, w, h, shot, r, rot) => Object.assign({ id: uid(), type: 'slot', x, y, w, h, shot, r: r || 0 }, rot ? { rot } : {});
const qrLayer = (x, y, s) => ({ id: uid(), type: 'qr', x, y, w: s, h: s });
const artSlots = (k) => PBArt.L[k].map((s) => slot(s.x, s.y, s.w, s.h, s.shot, s.r, s.rot));

const XMAS_TXT = { color: '#fffdf8', font: 'Georgia', italic: true };
const PRESETS = {
  strip: { label: 'Classic strip (2\u00d76, 4 photos)', make: () => ({ name: 'Classic strip', w: 600, h: 1800, bg: '#ffffff',
    layers: [slot(40, 40, 520, 330, 1), slot(40, 400, 520, 330, 2), slot(40, 760, 520, 330, 3), slot(40, 1120, 520, 330, 4),
      txt('{event}', 300, 1560, 56), txt('{date}', 300, 1650, 32, { bold: false, color: '#666666' })] }) },
  double: { label: 'Two strips on 4\u00d76 (cut in half)', make: () => {
    const L = [];
    [0, 600].forEach((ox) => {
      [40, 400, 760, 1120].forEach((y, i) => L.push(slot(ox + 40, y, 520, 330, i + 1)));
      L.push(txt('{event}', ox + 300, 1560, 56), txt('{date}', ox + 300, 1650, 32, { bold: false, color: '#666666' }));
    });
    return { name: 'Double strip', w: 1200, h: 1800, bg: '#ffffff', half: true, layers: L }; // prints both, guests get one
  } },
  // Katapult Digital Christmas Party: maroon strip (left) + black strip (right) on one 4R; guests get the left strip
  kdXmas: { label: 'Katapult Christmas (2 strips on 4\u00d76)', make: () => ({ name: 'Katapult Christmas', w: 1200, h: 1800, bg: '#2a0b0b',
    bgImage: window.PBKDXmas || null, half: true,
    layers: [0, 600].reduce((L, ox) => L.concat([40, 385, 730, 1075].map((y, i) => slot(ox + 40, y, 520, 325, i + 1, 6))), [])
      .concat([qrLayer(434, 1620, 130), qrLayer(636, 1620, 130)]) }) },
  grid: { label: '2\u00d72 grid (4\u00d76, 4 photos)', make: () => ({ name: '2\u00d72 grid', w: 1200, h: 1800, bg: '#ffffff',
    layers: [slot(50, 50, 535, 690, 1), slot(615, 50, 535, 690, 2), slot(50, 770, 535, 690, 3), slot(615, 770, 535, 690, 4),
      txt('{event}', 600, 1610, 84), txt('{date}', 600, 1715, 44, { bold: false, color: '#666666' })] }) },
  single: { label: 'Single photo (6\u00d74)', make: () => ({ name: 'Single photo', w: 1800, h: 1200, bg: '#ffffff',
    layers: [slot(50, 50, 1700, 960, 1), txt('{event}', 900, 1110, 72), txt('{date}', 1720, 1110, 40, { align: 'right', bold: false, color: '#666666' })] }) },
  duo: { label: 'Two-photo strip (2\u00d76, 2 photos)', make: () => ({ name: 'Two-photo strip', w: 600, h: 1800, bg: '#ffffff',
    layers: [slot(40, 40, 520, 685, 1), slot(40, 755, 520, 685, 2),
      txt('{event}', 300, 1560, 56), txt('{date}', 300, 1650, 32, { bold: false, color: '#666666' })] }) },
  trio: { label: 'One big + two small (6\u00d74, 3 photos)', make: () => ({ name: 'Big + two', w: 1800, h: 1200, bg: '#111111',
    layers: [slot(50, 50, 1100, 1100, 1, 20), slot(1190, 50, 560, 400, 2, 20), slot(1190, 480, 560, 400, 3, 20),
      txt('{event}', 1470, 1010, 64, { color: '#ffffff' }), txt('{date}', 1470, 1100, 38, { color: '#bbbbbb', bold: false })] }) },
  polaroid: { label: 'Polaroid (4\u00d74, 1 photo)', make: () => ({ name: 'Polaroid', w: 1200, h: 1200, bg: '#fbfaf7',
    layers: [slot(80, 80, 1040, 860, 1), txt('{event}', 600, 1070, 72, { font: 'Marker Felt', bold: false })] }) },
  xmasStrip: { label: 'Christmas strip (2\u00d76, 4 photos)', make: () => ({ name: 'Christmas strip', w: 600, h: 1800, bg: '#0f3b2c',
    bgImage: 'art:xmasStrip',
    layers: [slot(55, 60, 490, 310, 1), slot(55, 390, 490, 310, 2), slot(55, 720, 490, 310, 3), slot(55, 1050, 490, 310, 4),
      txt('Merry Christmas', 300, 1470, 62, XMAS_TXT), txt('{event}', 300, 1560, 38, { color: '#f3d27a', font: 'Georgia' }),
      txt('{date}', 300, 1720, 28, { color: '#e8dcc6', bold: false, font: 'Georgia' })] }) },
  xmasCard: { label: 'Christmas card (6\u00d74, 1 photo)', make: () => ({ name: 'Christmas card', w: 1800, h: 1200, bg: '#0f3b2c',
    bgImage: 'art:xmasCard',
    layers: [slot(70, 70, 1660, 900, 1, 12),
      txt('Merry Christmas', 900, 1070, 86, XMAS_TXT), txt('{event}  \u00b7  {date}', 900, 1148, 38, { color: '#f3d27a', bold: false, font: 'Georgia' })] }) },
  film: { label: 'Film strip (2\u00d76, 4 photos)', make: () => ({ name: 'Film strip', w: 600, h: 1800, bg: '#151515', bgImage: 'art:film', overlay: 'art:film-ov',
    layers: artSlots('film').concat([txt('{event}', 300, 1520, 46, { color: '#ffffff', font: 'PB Grotesk', spacing: 0.06 }), txt('{date}', 300, 1585, 26, { color: '#a8a29a', font: 'PB Grotesk', bold: false, spacing: 0.12 }),
      txt('\u25c2  SAFETY FILM 400  \u25b8', 300, 1700, 22, { color: '#e8923a', font: 'Courier New' })]) }) },
  confetti: { label: 'Confetti party (4\u00d76, 4 photos)', make: () => ({ name: 'Confetti party', w: 1200, h: 1800, bg: '#fffaf3', bgImage: 'art:confetti', overlay: 'art:confetti-ov',
    layers: artSlots('confetti').concat([txt('LET\u2019S CELEBRATE', 600, 1560, 26, { color: '#ff6b6b', font: 'PB Grotesk', spacing: 0.3 }),
      txt('{event}', 600, 1645, 92, { color: '#2b2620', font: 'PB Groovy', bold: false }), txt('{date}', 600, 1735, 34, { color: '#8a8178', font: 'PB Grotesk', bold: false, spacing: 0.15 })]) }) },
  polaroidStack: { label: 'Polaroid stack (6\u00d74, 3 photos)', make: () => ({ name: 'Polaroid stack', w: 1800, h: 1200, bg: '#c39a6b', bgImage: 'art:polaroid', overlay: 'art:polaroid-ov',
    layers: artSlots('polaroid').concat([txt('{event}', 900, 1030, 84, { color: '#3b2a1a', font: 'PB Marker', bold: false }), txt('{date}', 900, 1140, 40, { color: '#4a3524', font: 'PB Marker', bold: false })]) }) },
  gala: { label: 'Art deco gala (2\u00d76, 4 photos)', make: () => ({ name: 'Art deco gala', w: 600, h: 1800, bg: '#0d0d0d', bgImage: 'art:gala',
    layers: artSlots('gala').concat([txt('{event}', 300, 1450, 52, { color: '#e2c27a', font: 'PB Serif' }), txt('A NIGHT TO REMEMBER', 300, 1510, 17, { color: '#c9a24a', font: 'PB DM', spacing: 0.35 }),
      txt('{date}', 300, 1553, 24, { color: '#e8dcc6', font: 'PB DM', bold: false, spacing: 0.1 })]) }) },
  neon: { label: 'Neon night (2\u00d76, 4 photos)', make: () => ({ name: 'Neon night', w: 600, h: 1800, bg: '#0b0820', bgImage: 'art:neon',
    layers: artSlots('neon').concat([txt('{event}', 300, 1455, 50, { color: '#ff3df2', font: 'PB Neon', bold: false, glow: true }), txt('{date}', 300, 1525, 28, { color: '#22e8ff', font: 'PB Grotesk', glow: true, spacing: 0.15 })]) }) },
  retro: { label: 'Retro sunburst (4\u00d76, 1 photo)', make: () => ({ name: 'Retro sunburst', w: 1200, h: 1800, bg: '#f6e6c6', bgImage: 'art:retro', overlay: 'art:retro-ov',
    layers: artSlots('retro').concat([txt('{event}', 600, 1422, 74, { color: '#fdf1dc', font: 'PB Groovy', bold: false }), txt('{date}', 600, 1575, 38, { color: '#5a2e1a', font: 'PB Grotesk', spacing: 0.12 }),
      txt('good times', 600, 1690, 70, { color: '#c8553d', font: 'PB Groovy', bold: false })]) }) },
  magazine: { label: 'Magazine cover (4\u00d76, 1 photo)', make: () => ({ name: 'Magazine cover', w: 1200, h: 1800, bg: '#222222', overlay: 'art:magazine-ov',
    layers: artSlots('magazine').concat([txt('SNAPSHOT', 600, 192, 200, { color: '#ffffff', font: 'PB Serif' }),
      txt('The faces of the night', 70, 1450, 40, { color: '#f7c531', font: 'PB Grotesk', align: 'left' }),
      txt('{event}', 70, 1560, 100, { color: '#ffffff', font: 'PB Serif', italic: true, bold: false, align: 'left', maxW: 880 }),
      txt('{date}', 70, 1680, 32, { color: '#ffffff', font: 'PB Grotesk', bold: false, align: 'left', spacing: 0.15 })]) }) },
  comic: { label: 'Comic pop (4\u00d76, 3 photos)', make: () => ({ name: 'Comic pop', w: 1200, h: 1800, bg: '#ffd84d', bgImage: 'art:comic', overlay: 'art:comic-ov',
    layers: artSlots('comic').concat([txt('{event}', 600, 1668, 66, { color: '#ffffff', font: 'PB Grotesk', maxW: 900 }), txt('{date}', 600, 1775, 28, { color: '#141414', font: 'PB Grotesk', spacing: 0.15 })]) }) },
  gallery: { label: 'Clean gallery (6\u00d74, 1 photo)', make: () => ({ name: 'Clean gallery', w: 1800, h: 1200, bg: '#fbfaf7', bgImage: 'art:gallery',
    layers: artSlots('gallery').concat([txt('{event}', 90, 1090, 52, { color: '#151515', font: 'PB DM', align: 'left', maxW: 1150 }),
      txt('Photograph \u00b7 booth series', 90, 1142, 26, { color: '#8b877f', font: 'PB DM', bold: false, align: 'left' }),
      txt('{date}', 1710, 1090, 30, { color: '#8b877f', font: 'PB DM', bold: false, align: 'right', spacing: 0.12 })]) }) },
  brand: { label: 'Brand bar (2\u00d76, 4 photos, booth colour)', make: (accent) => ({ name: 'Brand bar', w: 600, h: 1800, bg: '#ffffff', bgImage: 'art:brand:' + (/^#[\da-f]{6}$/i.test(accent || '') ? accent : '#e4572e'),
    layers: artSlots('brand').concat([txt('{event}', 300, 1600, 46, { color: '#ffffff', font: 'PB Grotesk', spacing: 0.02 }), txt('{date}', 300, 1655, 26, { color: '#ffffff', font: 'PB DM', bold: false, spacing: 0.15 })]) }) },
  blank: { label: 'Blank canvas', make: () => ({ name: 'New frame', w: 1200, h: 1800, bg: '#ffffff', layers: [slot(100, 100, 1000, 1000, 1)] }) },
};

// Built-in designs carry a version; frames saved from an older version are rebuilt (keeping id, name, on/off and filter).
const DESIGN_V = 2, ART_KEY = { film: 'film', confetti: 'confetti', polaroid: 'polaroidStack', gala: 'gala', neon: 'neon', retro: 'retro', magazine: 'magazine', comic: 'comic', gallery: 'gallery', brand: 'brand' };
Object.keys(ART_KEY).forEach((n) => { const p = PRESETS[ART_KEY[n]], mk = p.make; p.make = (a) => Object.assign(mk(a), { v: DESIGN_V }); });
function upgradeFrames(list, accent) {
  let changed = false;
  const out = list.map((f) => {
    const src = [f.bgImage, f.overlay].find((s) => typeof s === 'string' && s.indexOf('art:') === 0); if (!src || (f.v || 0) >= DESIGN_V) return f;
    const [, name, arg] = src.split(':'), k = ART_KEY[name.replace(/-ov$/, '')]; if (!k) return f;
    changed = true; return Object.assign(PRESETS[k].make(arg || accent), { id: f.id, name: f.name, enabled: f.enabled, filter: f.filter });
  });
  return changed ? out : null;
}
// QR tile: white rounded square with the code (q = qrcode() object), or a stand-in pattern when q is null (editor preview)
function drawQrTile(ctx, x, y, s, q) {
  const pad = Math.round(s * 0.07), n = q ? q.getModuleCount() : 25, cell = (s - pad * 2) / n;
  ctx.fillStyle = '#ffffff'; roundRect(ctx, x, y, s, s, Math.round(s * 0.08)); ctx.fill();
  ctx.fillStyle = '#000000';
  const dark = q ? (r, k) => q.isDark(r, k) : (r, k) => {
    const eye = (a, b) => r >= a && r < a + 7 && k >= b && k < b + 7 && (r === a || r === a + 6 || k === b || k === b + 6 || (r >= a + 2 && r <= a + 4 && k >= b + 2 && k <= b + 4));
    if ((r < 8 && k < 8) || (r < 8 && k >= n - 8) || (r >= n - 8 && k < 8)) return eye(0, 0) || eye(0, n - 7) || eye(n - 7, 0);
    return ((r * 7 + k * 13 + r * k) % 5) < 2;
  };
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (dark(r, k)) ctx.fillRect(Math.floor(x + pad + k * cell), Math.floor(y + pad + r * cell), Math.ceil(cell), Math.ceil(cell));
}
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
  const art = (src) => (PBArt.isArt(src) ? PBArt.get(src, f.w, f.h) : hooks.getImg(src));
  const bgi = art(f.bgImage); if (bgi) ctx.drawImage(bgi, 0, 0, f.w, f.h);
  const textLayers = [];
  for (const L of f.layers) {
    if (L.type === 'text') { textLayers.push(L); continue; }
    if (L.type === 'qr') continue; // printed only (drawn by the desktop booth at print time)
    ctx.save();
    if (L.rot) { ctx.translate(L.x + L.w / 2, L.y + L.h / 2); ctx.rotate(L.rot * Math.PI / 180); ctx.translate(-(L.x + L.w / 2), -(L.y + L.h / 2)); }
    roundRect(ctx, L.x, L.y, L.w, L.h, L.r); ctx.clip();
    const img = shots && shots[L.shot - 1];
    if (img) drawCover(ctx, filteredShot(img, (FILTERS[opts.filter && opts.filter !== 'frame' ? opts.filter : f.filter] || FILTERS.none).css), L.x, L.y, L.w, L.h);
    else {
      ctx.fillStyle = PH_COLORS[(L.shot - 1) % PH_COLORS.length]; ctx.fillRect(L.x, L.y, L.w, L.h);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.min(L.w, L.h) * 0.4}px Helvetica, Arial`; ctx.fillText(String(L.shot), L.x + L.w / 2, L.y + L.h / 2);
    }
    ctx.restore();
  }
  const ov = art(f.overlay); if (ov) ctx.drawImage(ov, 0, 0, f.w, f.h);
  if (opts.qrPreview) for (const L of f.layers) if (L.type === 'qr') drawQrTile(ctx, L.x, L.y, L.w, null);
  // text is drawn last so it sits above the overlay, but keeps its own order among texts
  for (const T of textLayers) {
    const str = hooks.fillTokens(T.text), pad = Math.min(f.w, f.h) * 0.04;
    const room = T.align === 'left' ? f.w - T.x - pad : T.align === 'right' ? T.x - pad : 2 * Math.min(T.x, f.w - T.x) - 2 * pad;
    const fit = Math.min(room, T.maxW || Infinity), ls = 'letterSpacing' in ctx;
    if (ls) ctx.letterSpacing = T.spacing ? `${T.spacing * T.size}px` : '0px';
    ctx.font = fontOf(T); const tw = ctx.measureText(str).width;
    if (fit > 0 && tw > fit) { const k = fit / tw; ctx.font = fontOf(Object.assign({}, T, { size: T.size * k })); if (ls && T.spacing) ctx.letterSpacing = `${T.spacing * T.size * k}px`; } // long event names shrink to fit
    ctx.fillStyle = T.color; ctx.textAlign = T.align; ctx.textBaseline = 'middle';
    if (T.glow) { ctx.save(); ctx.shadowColor = T.color; ctx.shadowBlur = T.size * 0.5; ctx.fillText(str, T.x, T.y); ctx.shadowBlur = T.size * 0.2; ctx.fillText(str, T.x, T.y); ctx.restore(); }
    ctx.fillText(str, T.x, T.y);
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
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
  if (window.PBProps && PBProps.active(S)) c = await PBProps.applyToPhoto(c, S).catch((e) => { console.warn('Face props:', e); return c; });
  return c;
}
const filtered = (src, css) => PBFilter.apply(src, css);
// Filtered copies of each shot, kept so switching filters back and forth in the editor stays quick.
const shotCache = new WeakMap();
// The session's photos as a GIF flipbook, shaped like the frame's first photo spot and with the same colour filter.
// Guest links. Servers that say guestPage get links to the web booth's p.html, which fetches the photo from the
// server: Google's own page fails ("Sorry, unable to open the file") on phones signed into several Google accounts.
const GUEST_PAGE = 'https://pjrm128.github.io/photobooth/p.html';
const KATAPULT_URL = 'https://script.google.com/macros/s/AKfycbxGlbuy95DONCoT1pp3tugtV_gi_wd9I1NtX1OdGJ3KUoEH8jnLSQSxlBzDgAeSpaqS9w/exec';
function guestLink(server, query, page) {
  const m = /\/macros\/s\/([\w-]+)\/exec/.exec(server || '');
  if (!page || !m) return server + (server.includes('?') ? '&' : '?') + query;
  return GUEST_PAGE + '?' + (m[1] === KATAPULT_URL.split('/')[5] ? '' : 's=' + m[1] + '&') + query;
}
// Each photo of the session for the guest's page: JPEG base64, at most 1600 px on the long side.
function guestShots(shots) {
  return (shots || []).filter(Boolean).map((s) => {
    const w = s.width || s.videoWidth, h = s.height || s.videoHeight, k = Math.min(1, 1600 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(s, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', 0.9); return d.slice(d.indexOf(',') + 1);
  });
}
function sessionGif(f, shots, filterId, o) {
  if (!window.PBGif || !shots || shots.length < 2) return null;
  const l = f.layers.find((x) => x.type === 'slot' && x.shot === 1);
  const css = (FILTERS[filterId && filterId !== 'frame' ? filterId : f.filter] || FILTERS.none).css;
  return PBGif.fromShots(shots, Object.assign({ aspect: l ? l.w / l.h : 0, filter: (c) => (css && css !== 'none' ? PBFilter.apply(c, css) : c) }, o || {}));
}
// The session's photos as a short clip: an MP4 where the browser can make one, else a GIF.
// -> Promise<{ type: 'mp4'|'gif', mime, ext, blob, dataUrl }> or null
async function sessionClip(f, shots, filterId, o) {
  if (!window.PBGif || !shots || shots.length < 2) return null;
  const l = f.layers.find((x) => x.type === 'slot' && x.shot === 1);
  const css = (FILTERS[filterId && filterId !== 'frame' ? filterId : f.filter] || FILTERS.none).css;
  const opts = Object.assign({ aspect: l ? l.w / l.h : 0, filter: (c) => (css && css !== 'none' ? PBFilter.apply(c, css) : c) }, o || {});
  const toUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  if (window.PBVideo && await PBVideo.supported().catch(() => false)) {
    try {
      const blob = await PBVideo.fromFrames(PBGif.frames(shots, opts, 720), { hold: 0.45, minLength: 5 });
      return { type: 'mp4', mime: 'video/mp4', ext: '.mp4', blob, dataUrl: await toUrl(blob) };
    } catch (e) { console.warn('Video: falling back to a GIF:', e); }
  }
  const dataUrl = PBGif.fromShots(shots, opts);
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { type: 'gif', mime: 'image/gif', ext: '.gif', blob: new Blob([bytes], { type: 'image/gif' }), dataUrl };
}
function filteredShot(img, css) {
  if (!css || css === 'none') return img;
  if (img instanceof HTMLVideoElement) return PBFilter.apply(img, css);
  let m = shotCache.get(img); if (!m) { m = {}; shotCache.set(img, m); }
  return m[css] || (m[css] = PBFilter.apply(img, css));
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
    // smooth skin score from the Cb/Cr box (77\u2013127, 133\u2013173), softened at the edges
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
  // tol is the "strength" slider (10-120, default 45): higher removes more green. hi = how much greener than red/blue a pixel must be to vanish fully.
  const hi = Math.min(200, Math.max(8, 2025 / Math.max(10, tol | 0))), lo = hi * 0.45;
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
// The person mask for src, drawn at w x h. One at a time: the live preview and the photos share the model.
let segChain = Promise.resolve();
function segment(src, base, w, h) {
  const run = segChain.then(() => loadSegmenter(base)).then((seg) => new Promise((res) => {
    seg.onResults((r) => { const m = document.createElement('canvas'); m.width = w; m.height = h; m.getContext('2d').drawImage(r.segmentationMask, 0, 0, w, h); res(m); });
    seg.send({ image: src });
  }));
  segChain = run.catch(() => {});
  return run;
}
async function aiMask(src, base) {
  const raw = await segment(src, base, src.width, src.height);
  const m = document.createElement('canvas'); m.width = src.width; m.height = src.height;
  m.getContext('2d').drawImage(PBFilter.apply(raw, `blur(${Math.max(1, Math.round(src.width / 900))}px)`), 0, 0);
  return m;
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
PBArt.fontsReady.then(() => hooks.onFonts && hooks.onFonts());
window.PBCore = { qrLayer, drawQrTile, guestShots, guestLink, KATAPULT_URL, sessionClip, sessionGif, upgradeFrames, hooks, FILTERS, FONTS, PRESETS, uid, txt, slot, shotsNeeded, fontOf, roundRect, drawCover, compose, lookCss, processShot, loadSegmenter, segment, segLoaded: () => !!segmenter };
})();
