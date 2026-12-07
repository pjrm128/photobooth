/* Hidden helper page for PBProps: loads MediaPipe face detection and answers {id, image} with {id, detections}. */
(function () {
  'use strict';
  var base = decodeURIComponent(location.hash.slice(1)), det = null, queue = [], current = null;
  function reply(msg) { parent.postMessage(Object.assign({ pbFace: true }, msg), '*'); }
  function next() {
    if (current || !queue.length || !det) return;
    current = queue.shift();
    var im = current.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
    det.send({ image: c }).catch(function (e) { done([]); });
  }
  function done(dets) {
    var c = current; current = null; if (!c) return;
    try { c.image.close && c.image.close(); } catch (e) {}
    reply({ id: c.id, detections: (dets || []).map(function (d) { return { landmarks: (d.landmarks || []).map(function (p) { return { x: p.x, y: p.y }; }) }; }) });
    next();
  }
  var sc = document.createElement('script'); sc.src = base + 'face_detection.js';
  sc.onload = function () {
    try {
      var d = new FaceDetection({ locateFile: function (f) { return base + f; } });
      d.setOptions({ model: 'full', minDetectionConfidence: 0.5 });
      d.onResults(function (r) { done(r.detections); });
      d.initialize().then(function () { det = d; reply({ ready: true }); next(); }, function (e) { reply({ error: String(e && e.message || e) }); });
    } catch (e) { reply({ error: String(e && e.message || e) }); }
  };
  sc.onerror = function () { reply({ error: 'could not load the face model' }); };
  document.head.appendChild(sc);
  window.addEventListener('message', function (e) {
    var m = e.data; if (!m || !m.pbFaceReq) return;
    queue = queue.filter(function (q) { if (q.live && m.live) { try { q.image.close(); } catch (x) {} reply({ id: q.id, detections: null }); return false; } return true; }); // only the newest live frame waits
    queue.push(m); next();
  });
})();
