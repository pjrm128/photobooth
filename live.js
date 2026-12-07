/* Live layer over the camera preview, shared by the desktop booth and the phone/tablet booth.
   Shows what the photo will look like while guests pose: the green screen already replaced
   (and face props, when PBProps is loaded). A canvas sits exactly on top of the camera element,
   copying its size, position, mirroring and fit. With AI removal the person is cut out a few times a
   second (MediaPipe, shared with the photos through PBCore.segment) and the newest cut-out is reused in between.
   PBLive.start(getSource, getSettings, { segBase, onToggle }) / PBLive.stop().
   A round button on screen turns the live background on and off (S.livePreview; onToggle saves it). */
(function () {
  'use strict';
  var cv = null, ctx = null, raf = 0, getSrc = null, getS = null, bgSig = '', bgData = null, bgImg = null, bgImgSrc = '';
  var MAXW = 640, opts = {}, btn = null, mask = null, segBusy = false, segAt = 0, segFail = 0, person = null, pctx = null, bgc = null, bgcSig = '';
  function bgOn(S) { return S.bgMode === 'green' || S.bgMode === 'ai'; }
  function wants(S) { return (bgOn(S) && S.livePreview !== false) || !!(window.PBProps && PBProps.active(S)); }
  function ensureCanvas(src) {
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'pb-live'; ctx = cv.getContext('2d', { willReadFrequently: true }); }
    if (cv.parentNode !== src.parentNode || cv.previousSibling !== src) src.parentNode.insertBefore(cv, src.nextSibling);
  }
  function copyLook(src) {
    var cs = getComputedStyle(src), st = cv.style;
    st.position = cs.position; st.left = cs.left; st.top = cs.top; st.right = cs.right; st.bottom = cs.bottom;
    st.width = cs.width; st.height = cs.height; st.objectFit = cs.objectFit; st.transform = cs.transform; st.filter = cs.filter;
    st.zIndex = cs.zIndex; st.pointerEvents = 'none'; st.background = 'transparent'; st.display = '';
  }
  // The background picture (or colour), drawn once per size as cover.
  function background(S, w, h) {
    var sig = w + 'x' + h + '|' + (S.bgImage ? S.bgImage.length + S.bgImage.slice(-40) : S.bgColor);
    if (sig === bgSig && bgData) return bgData;
    if (S.bgImage && bgImgSrc !== S.bgImage) { bgImgSrc = S.bgImage; bgImg = new Image(); bgImg.onload = function () { bgSig = ''; }; bgImg.src = S.bgImage; }
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
    if (S.bgImage && bgImg && bgImg.complete && bgImg.naturalWidth) PBCore.drawCover(x, bgImg, 0, 0, w, h);
    else { x.fillStyle = S.bgColor || '#ffffff'; x.fillRect(0, 0, w, h); }
    bgData = x.getImageData(0, 0, w, h).data; bgSig = sig; return bgData;
  }
  // Same keying as the photos (PBCore greenMask): strength tol, spill removed, soft edge.
  function key(d, bg, tol) {
    var hi = Math.min(200, Math.max(8, 2025 / Math.max(10, tol | 0))), lo = hi * 0.45, span = hi - lo;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2], m = r > b ? r : b, gr = g - m;
      if (gr <= lo) { if (gr > 0) d[i + 1] = m; continue; }
      var a = gr >= hi ? 0 : 1 - (gr - lo) / span, ia = 1 - a;
      d[i] = r * a + bg[i] * ia; d[i + 1] = m * a + bg[i + 1] * ia; d[i + 2] = b * a + bg[i + 2] * ia;
    }
  }
  // The background as a canvas (for the AI path, drawn with canvas ops instead of per pixel).
  function bgCanvas(S, w, h) {
    var sig = w + 'x' + h + '|' + (S.bgImage ? S.bgImage.length + S.bgImage.slice(-40) : S.bgColor) + (bgImg && bgImg.complete ? 1 : 0);
    if (bgc && sig === bgcSig) return bgc;
    if (S.bgImage && bgImgSrc !== S.bgImage) { bgImgSrc = S.bgImage; bgImg = new Image(); bgImg.onload = function () { bgSig = ''; bgcSig = ''; }; bgImg.src = S.bgImage; }
    bgc = bgc || document.createElement('canvas'); bgc.width = w; bgc.height = h; var x = bgc.getContext('2d');
    if (S.bgImage && bgImg && bgImg.complete && bgImg.naturalWidth) PBCore.drawCover(x, bgImg, 0, 0, w, h);
    else { x.fillStyle = S.bgColor || '#ffffff'; x.fillRect(0, 0, w, h); }
    bgcSig = sig; return bgc;
  }
  // AI: ask for a new cut-out about 6 times a second; until the first one arrives, show the plain camera.
  function aiLayer(src, w, h, S) {
    var now = performance.now();
    if (!segBusy && now - segAt > 160 && segFail < 3 && window.PBCore && PBCore.segment) {
      segBusy = true; segAt = now;
      var sw = 256, sh = Math.round(sw * h / w), small = document.createElement('canvas'); small.width = sw; small.height = sh;
      small.getContext('2d').drawImage(src, 0, 0, sw, sh);
      PBCore.segment(small, opts.segBase || '', sw, sh).then(function (m) { mask = m; segFail = 0; }, function (e) { segFail++; console.warn('Live AI background:', e && e.message); })
        .then(function () { segBusy = false; });
    }
    if (!mask) return;
    if (!person) { person = document.createElement('canvas'); pctx = person.getContext('2d'); }
    if (person.width !== w || person.height !== h) { person.width = w; person.height = h; }
    pctx.globalCompositeOperation = 'source-over'; pctx.clearRect(0, 0, w, h);
    pctx.filter = 'blur(2px)'; pctx.drawImage(mask, 0, 0, w, h); pctx.filter = 'none';
    pctx.globalCompositeOperation = 'source-in'; pctx.drawImage(src, 0, 0, w, h);
    ctx.drawImage(bgCanvas(S, w, h), 0, 0); ctx.drawImage(person, 0, 0);
  }
  // The on-screen switch: shown whenever a background mode is on.
  function button(S, show) {
    if (!btn) {
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pb-livebtn';
      btn.onclick = function () { var s = getS && getS(); if (!s) return; s.livePreview = s.livePreview === false; if (opts.onToggle) opts.onToggle(s.livePreview); paint(s); };
      document.body.appendChild(btn);
    }
    btn.classList.toggle('hidden', !show);
    if (!show) return;
    paint(S);
    // opts.anchor(): the element showing the camera on this layout; the switch sits in its top-right corner
    var a = opts.anchor && opts.anchor(), r = a && a.offsetWidth ? a.getBoundingClientRect() : null;
    btn.style.top = r ? Math.round(r.top + 12) + 'px' : ''; btn.style.right = r ? Math.round(innerWidth - r.right + 12) + 'px' : '';
  }
  function paint(S) {
    var on = S.livePreview !== false, t = (on ? 'Live background: on' : 'Live background: off');
    if (btn.dataset.on !== String(on)) { btn.dataset.on = on; btn.setAttribute('aria-pressed', on); btn.innerHTML = '<i></i><span>' + t + '</span>'; btn.title = on ? 'Show the real camera picture' : 'Show the new background live'; }
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    var S = getS && getS(), src = getSrc && getSrc();
    var sw = src && (src.videoWidth || src.width), sh = src && (src.videoHeight || src.height);
    var visible = S && src && !src.classList.contains('hidden') && src.offsetWidth;
    button(S || {}, !!(visible && bgOn(S) && !opts.noButton));
    if (!S || !src || !sw || !wants(S) || !visible) { if (cv) cv.style.display = 'none'; return; }
    ensureCanvas(src);
    var w = Math.min(MAXW, sw), h = Math.round(w * sh / sw);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    ctx.drawImage(src, 0, 0, w, h);
    if (S.bgMode === 'green' && S.livePreview !== false) {
      var im = ctx.getImageData(0, 0, w, h); key(im.data, background(S, w, h), S.greenTol); ctx.putImageData(im, 0, 0);
    } else if (S.bgMode === 'ai' && S.livePreview !== false) aiLayer(src, w, h, S);
    if (window.PBProps && PBProps.active(S)) PBProps.drawLive(ctx, src, w, h, S);
    copyLook(src);
  }
  function start(getSource, getSettings, o) { getSrc = getSource; getS = getSettings; if (o) opts = o; if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { cancelAnimationFrame(raf); raf = 0; if (cv) cv.style.display = 'none'; if (btn) btn.classList.add('hidden'); mask = null; }
  function setButton(show) { opts.noButton = !show; }
  window.PBLive = { start: start, stop: stop, setButton: setButton };
})();
