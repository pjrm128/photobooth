/* Session video: every photo of the session, one after another, saved as an MP4 (H.264) that plays on any phone.
   Uses the browser's own encoder (WebCodecs) and writes the MP4 file itself, so nothing is downloaded.
   Shared by the desktop booth and the phone/tablet booth. ASCII only.
   PBVideo.supported() -> Promise<bool>
   PBVideo.fromFrames(canvases, { hold, minLength, fps }) -> Promise<Blob video/mp4>
     hold: seconds per photo (0.45); the photos repeat until the clip is at least minLength seconds (5).
   PBVideo.show(mount, clip): puts the clip ({ type: 'mp4'|'gif', url }) in the mount, as a looping video or an image. */
(function () {
  'use strict';
  var CODECS = ['avc1.42001f', 'avc1.4d0028', 'avc1.640028'], picked = null;
  function config(codec, w, h, fps) { return { codec: codec, width: w, height: h, bitrate: 1500000, framerate: fps, avc: { format: 'avc' } }; }
  function pick(w, h, fps) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return Promise.resolve(null);
    var i = 0;
    function next() {
      if (i >= CODECS.length) return null;
      var c = CODECS[i++];
      return VideoEncoder.isConfigSupported(config(c, w, h, fps)).then(function (r) { return r && r.supported ? c : next(); }, next);
    }
    return Promise.resolve(next());
  }
  function supported() { if (!picked) picked = pick(560, 840, 30).then(function (c) { return !!c; }, function () { return false; }); return picked; }

  // ---- MP4 writer: one H.264 track, all samples in one chunk, index (moov) before the data so it streams
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function u16(n) { return [(n >>> 8) & 255, n & 255]; }
  function str(s) { var a = []; for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i) & 255); return a; }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function cat(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
    return out;
  }
  function box(type) {
    var parts = [].slice.call(arguments, 1).map(function (p) { return p instanceof Uint8Array ? p : new Uint8Array(p); });
    var body = cat(parts);
    return cat([new Uint8Array(u32(body.length + 8).concat(str(type))), body]);
  }
  function full(type, version, flags) { return box.apply(null, [type, [version].concat(u32(flags).slice(1))].concat([].slice.call(arguments, 3))); }
  var MATRIX = [].concat(u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000));
  function mp4(samples, desc, w, h, fps) {
    var TS = fps * 1000, delta = 1000, n = samples.length, dur = n * delta, msDur = Math.round(n * 1000 / fps);
    var keys = []; samples.forEach(function (s, i) { if (s.key) keys.push(i + 1); });
    function moov(offset) {
      var avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(0x18), u16(0xffff), box('avcC', desc));
      var stbl = box('stbl',
        full('stsd', 0, 0, u32(1), avc1),
        full('stts', 0, 0, u32(1), u32(n), u32(delta)),
        full('stss', 0, 0, u32(keys.length), [].concat.apply([], keys.map(u32))),
        full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
        full('stsz', 0, 0, u32(0), u32(n), [].concat.apply([], samples.map(function (s) { return u32(s.data.length); }))),
        full('stco', 0, 0, u32(1), u32(offset)));
      var minf = box('minf', full('vmhd', 0, 1, zeros(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl);
      var mdia = box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(TS), u32(dur), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), str('vide'), zeros(12), str('Video'), [0]), minf);
      var tkhd = full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(msDur), zeros(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(w * 65536), u32(h * 65536));
      var mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(msDur), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2));
      return box('moov', mvhd, box('trak', tkhd, mdia));
    }
    var ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));
    var size = moov(0).length, head = ftyp.length + size + 8;
    var data = cat(samples.map(function (s) { return s.data; }));
    return new Blob([ftyp, moov(head), new Uint8Array(u32(data.length + 8).concat(str('mdat'))), data], { type: 'video/mp4' });
  }

  function fromFrames(frames, o) {
    o = o || {};
    var fps = o.fps || 30, hold = o.hold || 0.45, minLen = o.minLength == null ? 5 : o.minLength;
    var w = frames[0].width & ~1, h = frames[0].height & ~1; // H.264 wants even sizes
    var per = Math.max(1, Math.round(hold * fps)), loops = Math.max(1, Math.ceil(minLen / (frames.length * per / fps)));
    return pick(w, h, fps).then(function (codec) {
      if (!codec) throw new Error('This browser cannot make MP4 videos');
      return new Promise(function (res, rej) {
        var samples = [], desc = null, failed = null;
        var enc = new VideoEncoder({
          output: function (chunk, meta) {
            if (meta && meta.decoderConfig && meta.decoderConfig.description && !desc) desc = new Uint8Array(meta.decoderConfig.description.buffer || meta.decoderConfig.description).slice();
            var d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); samples.push({ data: d, key: chunk.type === 'key' });
          },
          error: function (e) { failed = e; }
        });
        enc.configure(config(codec, w, h, fps));
        var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
        var t = 0, us = 1e6 / fps;
        (function step(loop, i, k) {
          if (failed) return rej(failed);
          if (loop >= loops) {
            return enc.flush().then(function () {
              enc.close();
              if (failed) throw failed;
              if (!desc || !samples.length) throw new Error('The video encoder gave nothing back');
              res(mp4(samples, desc, w, h, fps));
            }).catch(rej);
          }
          if (k === 0) x.drawImage(frames[i], 0, 0, w, h);
          var vf = new VideoFrame(c, { timestamp: Math.round(t * us), duration: Math.round(us) }); t++;
          enc.encode(vf, { keyFrame: k === 0 }); vf.close();
          var nk = k + 1, ni = i, nl = loop;
          if (nk >= per) { nk = 0; ni++; if (ni >= frames.length) { ni = 0; nl++; } }
          if (enc.encodeQueueSize > 8) setTimeout(function () { step(nl, ni, nk); }, 5); else step(nl, ni, nk);
        })(0, 0, 0);
      });
    });
  }

  function show(mount, clip) {
    var img = mount.querySelector('img'), vid = mount.querySelector('video');
    var isVid = clip && clip.type === 'mp4';
    if (isVid && !vid) {
      vid = document.createElement('video'); vid.muted = true; vid.loop = true; vid.autoplay = true; vid.playsInline = true;
      vid.setAttribute('muted', ''); vid.setAttribute('playsinline', ''); vid.setAttribute('aria-label', img ? img.alt : 'Your photos as a video');
      if (img) img.after(vid); else mount.appendChild(vid);
    }
    if (img) { img.classList.toggle('hidden', !clip || isVid); if (clip && !isVid) img.src = clip.url; }
    if (vid) {
      vid.classList.toggle('hidden', !isVid);
      if (isVid) { if (vid.src !== clip.url) vid.src = clip.url; var p = vid.play(); if (p && p.catch) p.catch(function () {}); }
      else { vid.pause(); vid.removeAttribute('src'); vid.load(); }
    }
  }
  window.PBVideo = { supported: supported, fromFrames: fromFrames, show: show };
})();
