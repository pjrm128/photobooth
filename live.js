/* Live layer over the camera preview, shared by the desktop booth and the phone/tablet booth.
   Shows what the photo will look like while guests pose: the green screen already replaced
   (and face props, when PBProps is loaded). A canvas sits exactly on top of the camera element,
   copying its size, position, mirroring and fit. PBLive.start(getSource, getSettings) / PBLive.stop(). */
(function () {
  'use strict';
  var cv = null, ctx = null, raf = 0, getSrc = null, getS = null, bgSig = '', bgData = null, bgImg = null, bgImgSrc = '';
  var MAXW = 640;
  function wants(S) { return (S.bgMode === 'green' && S.livePreview !== false) || !!(window.PBProps && PBProps.active(S)); }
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
  function frame() {
    raf = requestAnimationFrame(frame);
    var S = getS && getS(), src = getSrc && getSrc();
    var sw = src && (src.videoWidth || src.width), sh = src && (src.videoHeight || src.height);
    if (!S || !src || !sw || !wants(S) || src.classList.contains('hidden') || !src.offsetWidth) { if (cv) cv.style.display = 'none'; return; }
    ensureCanvas(src);
    var w = Math.min(MAXW, sw), h = Math.round(w * sh / sw);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    ctx.drawImage(src, 0, 0, w, h);
    if (S.bgMode === 'green' && S.livePreview !== false) {
      var im = ctx.getImageData(0, 0, w, h); key(im.data, background(S, w, h), S.greenTol); ctx.putImageData(im, 0, 0);
    }
    if (window.PBProps && PBProps.active(S)) PBProps.drawLive(ctx, src, w, h, S);
    copyLook(src);
  }
  function start(getSource, getSettings) { getSrc = getSource; getS = getSettings; if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { cancelAnimationFrame(raf); raf = 0; if (cv) cv.style.display = 'none'; }
  window.PBLive = { start: start, stop: stop };
})();
