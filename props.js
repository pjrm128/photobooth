/* Face props: hats, glasses, noses... placed on every face, live on screen and in the photos.
   Uses MediaPipe face detection (bundled, runs offline): six points per face (eyes, nose, mouth, ears).
   Shared by the desktop booth and the phone/tablet booth. ASCII only.
   PBProps.init(base) / active(S) / drawLive(ctx, src, w, h, S) / applyToPhoto(canvas, S) -> canvas
   PBProps.picker(el, current, onPick): the guests' row of prop choices on the start screen (S.faceProps holds the pick). */
(function () {
  'use strict';
  // where: 'eyes' (centre between the eyes), 'nose', 'lip' (between nose and mouth), 'chin';
  // w = width in eye-distances; y = offset down (eye-distances); anchor 'bottom' puts the art's bottom edge there.
  var P = {
    partyhat: { id: 'partyhat', where: 'eyes', w: 1.5, y: -1.05, anchor: 'bottom', dx: 0.25 },
    shades: { id: 'shades', where: 'eyes', w: 2.5, y: 0.05 },
    glasses: { id: 'glasses', where: 'eyes', w: 2.4, y: 0.02 },
    mustache: { id: 'mustache', where: 'lip', w: 1.35, y: 0 },
    crown: { id: 'crown', where: 'eyes', w: 2.0, y: -1.05, anchor: 'bottom' },
    santahat: { id: 'santahat', where: 'eyes', w: 2.9, y: -0.7, anchor: 'bottom', dx: 0.2 },
    antlers: { id: 'antlers', where: 'eyes', w: 3.6, y: -0.95, anchor: 'bottom' },
    rednose: { id: 'rednose', where: 'nose', w: 0.62, y: 0 },
    ears: { id: 'ears', where: 'eyes', w: 2.6, y: -1.0, anchor: 'bottom' },
    bowtie: { id: 'bowtie', where: 'chin', w: 1.4, y: 0.25 }
  };
  var SETS = {
    party: [P.partyhat, P.shades], specs: [P.glasses, P.mustache], royal: [P.crown], santa: [P.santahat, P.rednose],
    reindeer: [P.antlers, P.rednose], bunny: [P.ears, P.bowtie]
  };
  var MIX = ['party', 'santa', 'specs', 'reindeer', 'royal', 'bunny'];
  var base = '', ready = null, imgs = {}, live = [], liveAt = 0, busy = false;
  function init(b) { base = b; }
  function active(S) { return !!(S && S.faceProps && S.faceProps !== 'off'); }
  function art(id) {
    var e = imgs[id]; if (e) return e.ok ? e : null;
    var st = (window.PB_STICKERS || []).filter(function (s) { return s.id === id; })[0]; if (!st) return null;
    var vb = /viewBox="([\d.\s-]+)"/.exec(decodeURIComponent(st.src)), d = vb ? vb[1].trim().split(/\s+/).map(Number) : [0, 0, 100, 100];
    e = imgs[id] = new Image(); e.ar = d[2] / d[3]; e.loaded = new Promise(function (r) { e.onload = function () { e.ok = true; r(); }; e.onerror = r; }); e.src = st.src; return null;
  }
  // Waits until the art for the chosen props has loaded (photos are drawn once, so nothing may be missing).
  function artReady(S) {
    var ids = []; (S.faceProps === 'mix' ? MIX : [S.faceProps]).forEach(function (k) { (SETS[k] || []).forEach(function (p) { ids.push(p.id); }); });
    return Promise.all(ids.map(function (id) { art(id); var e = imgs[id]; return e && !e.ok ? e.loaded : null; }));
  }
  // The detector runs in a hidden page (face-frame.html): its code needs 'unsafe-eval', which the booth page doesn't allow.
  var frame = null, seq = 0, waiting = {};
  function load() {
    if (ready) return ready;
    ready = new Promise(function (res, rej) {
      frame = document.createElement('iframe'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0;pointer-events:none';
      var t = setTimeout(function () { rej(new Error('face model timed out')); }, 30000);
      window.addEventListener('message', function (e) {
        var m = e.data; if (!m || !m.pbFace || e.source !== frame.contentWindow) return;
        if (m.ready) { clearTimeout(t); res(true); }
        else if (m.error) { clearTimeout(t); console.warn('Face props:', m.error); rej(new Error(m.error)); }
        else if (waiting[m.id]) { var cb = waiting[m.id]; delete waiting[m.id]; cb(m.detections); }
      });
      frame.src = 'face-frame.html#' + encodeURIComponent(base);
      document.body.appendChild(frame);
    });
    ready.catch(function () { ready = null; if (frame) { frame.remove(); frame = null; } });
    return ready;
  }
  // Resolves with the faces, or null when a newer live frame replaced this one.
  function detect(image, isLive) {
    if (window.PBProps.fake) return Promise.resolve(window.PBProps.fake); // tests
    return load().then(function () {
      return createImageBitmap(image).then(function (bmp) {
        return new Promise(function (res) {
          var id = ++seq; waiting[id] = res;
          frame.contentWindow.postMessage({ pbFaceReq: true, id: id, image: bmp, live: !!isLive }, '*', [bmp]);
          setTimeout(function () { if (waiting[id]) { delete waiting[id]; res([]); } }, 5000);
        });
      });
    }, function () { return []; });
  }
  // Six points in pixels: 0 right eye, 1 left eye, 2 nose tip, 3 mouth, 4/5 ears (MediaPipe order).
  function faces(dets, w, h, minU) {
    return dets.map(function (d) {
      var k = (d.landmarks || []).map(function (p) { return { x: p.x * w, y: p.y * h }; });
      if (k.length < 4) return null;
      var a = k[0].x < k[1].x ? k[0] : k[1], b = a === k[0] ? k[1] : k[0];
      var u = Math.hypot(b.x - a.x, b.y - a.y); if (u < (minU || 0)) return null;
      return { eyes: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, nose: k[2], mouth: k[3], u: u, ang: Math.atan2(b.y - a.y, b.x - a.x) };
    }).filter(Boolean).sort(function (p, q) { return p.eyes.x - q.eyes.x; });
  }
  function setFor(S, i) { var k = S.faceProps === 'mix' ? MIX[i % MIX.length] : S.faceProps; return SETS[k] || []; }
  function draw(ctx, fs, S) {
    fs.forEach(function (f, i) {
      setFor(S, i).forEach(function (p) {
        var im = art(p.id); if (!im) return;
        var o = p.where === 'nose' ? f.nose : p.where === 'lip' ? { x: f.nose.x + (f.mouth.x - f.nose.x) * 0.5, y: f.nose.y + (f.mouth.y - f.nose.y) * 0.5 }
          : p.where === 'chin' ? { x: f.mouth.x + (f.mouth.x - f.nose.x) * 1.6, y: f.mouth.y + (f.mouth.y - f.nose.y) * 1.6 } : f.eyes;
        var w = p.w * f.u, h = w / im.ar;
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(f.ang); ctx.translate((p.dx || 0) * f.u, p.y * f.u);
        ctx.drawImage(im, -w / 2, p.anchor === 'bottom' ? -h : -h / 2, w, h);
        ctx.restore();
      });
    });
  }
  // Live: detect about 8 times a second on the camera element, ease toward the newest positions.
  function drawLive(ctx, src, w, h, S) {
    var now = performance.now();
    if (!busy && now - liveAt > 120) {
      busy = true; liveAt = now;
      detect(src, true).then(function (d) {
        if (!d) return;
        var fs = faces(d, 1, 1); // normalized, scaled when drawn
        live = fs.map(function (f, i) { var old = live[i]; if (!old || Math.abs(old.eyes.x - f.eyes.x) > 0.15) return f;
          var m = function (a, b) { return { x: a.x + (b.x - a.x) * 0.6, y: a.y + (b.y - a.y) * 0.6 }; };
          return { eyes: m(old.eyes, f.eyes), nose: m(old.nose, f.nose), mouth: m(old.mouth, f.mouth), u: old.u + (f.u - old.u) * 0.6, ang: old.ang + (f.ang - old.ang) * 0.6, n: 1 }; });
      }).then(function () { busy = false; }, function () { busy = false; });
    }
    // positions are in 0..1 of the frame; eye distance in units of width
    var sc = live.map(function (f) { var s = function (p) { return { x: p.x * w, y: p.y * h }; };
      return { eyes: s(f.eyes), nose: s(f.nose), mouth: s(f.mouth), u: Math.hypot((f.u * Math.cos(f.ang)) * w, (f.u * Math.sin(f.ang)) * h), ang: Math.atan2(Math.sin(f.ang) * h, Math.cos(f.ang) * w) }; });
    draw(ctx, sc, S);
  }
  function applyToPhoto(c, S) {
    return Promise.all([detect(c), artReady(S)]).then(function (r) {
      var d = r[0], fs = faces(d || [], c.width, c.height, 6); if (!fs.length) return c;
      var out = document.createElement('canvas'); out.width = c.width; out.height = c.height;
      var x = out.getContext('2d'); x.drawImage(c, 0, 0); draw(x, fs, S); return out;
    });
  }
  // Guests choose: a row of round buttons, each showing its set's main prop.
  var CHOICES = [['off', 'None', ''], ['party', 'Party', 'partyhat'], ['santa', 'Santa', 'santahat'], ['reindeer', 'Reindeer', 'antlers'],
    ['specs', 'Specs', 'glasses'], ['royal', 'Royal', 'crown'], ['bunny', 'Bunny', 'ears'], ['mix', 'Mix', 'shades']];
  function picker(el, current, onPick) {
    var src = function (id) { var st = (window.PB_STICKERS || []).filter(function (s) { return s.id === id; })[0]; return st ? st.src : ''; };
    el.classList.add('pb-props');
    el.innerHTML = '<span class="pb-props-lbl">Props</span>' + CHOICES.map(function (c) {
      return '<button type="button" class="pb-prop' + (c[0] === (current || 'off') ? ' on' : '') + '" data-id="' + c[0] + '" aria-pressed="' + (c[0] === (current || 'off')) + '">' +
        '<i>' + (c[2] ? '<img alt="" src="' + src(c[2]) + '">' : '<b>\u2715</b>') + '</i><span>' + c[1] + '</span></button>';
    }).join('');
    el.onclick = function (e) {
      var b = e.target.closest('.pb-prop'); if (!b) return;
      [].forEach.call(el.querySelectorAll('.pb-prop'), function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      onPick(b.dataset.id);
    };
  }
  function setPicked(el, id) { [].forEach.call(el.querySelectorAll('.pb-prop'), function (x) { var on = x.dataset.id === (id || 'off'); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); }
  // warm() loads the model ahead of the first photo
  function warm() { var c = document.createElement('canvas'); c.width = c.height = 64; return detect(c).catch(function () {}); }
  window.PBProps = { init: init, active: active, drawLive: drawLive, applyToPhoto: applyToPhoto, warm: warm, picker: picker, setPicked: setPicked, CHOICES: CHOICES, art: art, SETS: SETS, fake: null };
})();
