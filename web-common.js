/* Helpers shared by the phone/tablet pages (web booth, photo editor). No laptop needed. */
(function () {
  'use strict';
  const CAPTION_FONT = {
    scrapbook: ['"PB Marker", "Marker Felt", cursive', 400], neon: ['"PB Grotesk", "Arial Black", sans-serif', 700],
    gala: ['"PB Serif", Georgia, serif', 600], retro: ['"PB Groovy", "Cooper Black", serif', 400], minimal: ['"PB DM", Helvetica, sans-serif', 700],
    christmas: ['"PB Serif", Georgia, serif', 600],
  };
  const THEME_ACCENTS = { scrapbook: '#e4572e', neon: '#ff3df2', gala: '#c9a24a', retro: '#b4472f', minimal: '#2f5bff', christmas: '#c62f2f' };
  const FILTER_CSS = { none: 'none', bw: 'grayscale(1) contrast(1.12)', warm: 'sepia(.22) saturate(1.2) brightness(1.03)',
    vintage: 'sepia(.5) contrast(.92) brightness(1.06) saturate(.9)', cool: 'saturate(.9) hue-rotate(-12deg) brightness(1.05)', vivid: 'brightness(1.06) contrast(1.08) saturate(1.3)' };

  function pbAccent(c) { const st = document.documentElement.style, m = /^#?([\da-f]{6})$/i.exec(c || ''), n = m ? parseInt(m[1], 16) : 0xe4572e; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; const L = 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255), cw = 1.05 / (L + 0.05); st.setProperty('--accent', m ? '#' + m[1] : '#e4572e'); st.setProperty('--on-accent', cw >= 4.5 || cw >= (L + 0.05) / 0.0575 ? '#fff' : '#151515'); st.setProperty('--on-accent-lg', cw >= 3 ? '#fff' : '#151515'); }
  function applyTheme(theme, accent) {
    document.documentElement.dataset.theme = theme || 'scrapbook';
    pbAccent(accent || THEME_ACCENTS[theme] || '#e4572e');
  }
  const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open that picture')); i.src = src; });
  const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  function toCanvas(img, max) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, (max || 1e9) / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  function stickerImgs(list) {
    return Promise.all(list.map((s) => loadImage(s.src).then((im) => [s.id, im], () => [s.id, null])))
      .then((pairs) => Object.fromEntries(pairs.filter((p) => p[1])));
  }
  // Draw the guest's edits onto a full-size canvas (same maths as the desktop booth).
  async function drawSpec(canvas, spec, stickers, theme, accent) {
    if (!spec || (!spec.items.length && !spec.strokes.length)) return canvas;
    const [font, weight] = CAPTION_FONT[theme] || CAPTION_FONT.scrapbook;
    try { await document.fonts.load(`${weight} 40px ${font}`); } catch (_) {}
    const imgs = await stickerImgs(stickers.filter((s) => spec.items.some((i) => i.kind === 'sticker' && i.id === s.id)));
    PBEdit.drawEdits(canvas.getContext('2d'), canvas.width, canvas.height, spec, imgs, font, accent || THEME_ACCENTS[theme], weight);
    return canvas;
  }
  // Save to the device: the share sheet where there is one (phones: "Save Image"), otherwise a download.
  async function saveImage(canvas, name, more) { // canvas or Blob; more = [{ blob, name }] shared along with it (the GIF)
    const blob = canvas instanceof Blob ? canvas : await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    const all = [{ blob, name }].concat(more || []);
    const files = all.map((x) => new File([x.blob], x.name, { type: x.blob.type || 'image/jpeg' }));
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    all.forEach((x, i) => setTimeout(() => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(x.blob); a.download = x.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }, i * 400));
    return 'downloaded';
  }
  // Print one photo at its real size through the device's print dialog (AirPrint, Android print, etc.).
  function printImage(dataUrl, wIn, hIn) {
    let box = document.getElementById('pbPrint');
    if (!box) { box = document.createElement('div'); box.id = 'pbPrint'; document.body.appendChild(box); }
    let st = document.getElementById('pbPrintCss');
    if (!st) { st = document.createElement('style'); st.id = 'pbPrintCss'; document.head.appendChild(st); }
    st.textContent = `@media print { @page { size: ${wIn}in ${hIn}in; margin: 0; } body > *:not(#pbPrint) { display: none !important; }
      #pbPrint { display: block !important; } #pbPrint img { width: ${wIn}in; height: ${hIn}in; display: block; } }
      #pbPrint { display: none; }`;
    box.innerHTML = ''; const im = new Image(); im.src = dataUrl; box.appendChild(im);
    im.onload = () => setTimeout(() => window.print(), 50);
  }
  const stamp = () => { const d = new Date(), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  function toast(msg, ms) {
    let t = document.getElementById('pbToast');
    if (!t) { t = document.createElement('div'); t.id = 'pbToast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms || 3500);
  }
  // Apps Script server calls: plain-text POST, so the browser sends it without a preflight.
  async function serverPost(url, body) {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify(body) });
    return r.json();
  }
  window.PBWeb = { CAPTION_FONT, THEME_ACCENTS, FILTER_CSS, applyTheme, loadImage, readFile, toCanvas, drawSpec, saveImage, printImage, stamp, toast, serverPost };
})();
