/* Photobooth on a phone or tablet, no laptop: camera (own, USB or another phone), frames, countdown,
   guest customizing, photo look, then save/share, print or QR. Settings stay on this device. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const DPI = 300, SEG_BASE = 'mediapipe/';
PBProps.init('mediapipe-face/');
const { compose, shotsNeeded, PRESETS, FILTERS, uid } = PBCore;

// ---------------------------------------------------------------- settings
const DEFAULTS = {
  event: 'Company Party 2026', welcome: 'Strike a pose!', subtitle: 'Pick a frame, then tap start', theme: 'scrapbook', accent: '#e4572e', pin: '',
  camera: 'user', mirror: true, mirrorSaved: false, countdown: 3, between: 1.5, returnAfter: 20,
  reviewShots: true, customize: true, edFilters: true, edStickers: true, edCaption: true, edDraw: true, editTime: 60,
  captions: 'Best night ever!\nCheers to {event}!\nSquad goals\n{date}', builtinStickers: true, myStickers: [],
  lookBright: 100, lookContrast: 100, lookSat: 100, beauty: 'off', bgMode: 'off', bgImage: null, bgColor: '#ffffff', greenTol: 45, livePreview: true, boomerang: true, guestShots: true, faceProps: 'off', propsPick: true,
  allowSave: true, allowPrint: false, qr: false, uploadUrl: '', uploadKey: '', driveFolder: '', keepLocal: false,
  room: Math.random().toString(36).slice(2, 10), running: false,
};
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
let S = Object.assign({}, DEFAULTS, load('pbweb', {}));
S.faceProps = 'off'; // guests pick props each session
const newFrame = (k) => Object.assign({ id: uid(), enabled: true, filter: 'none', bgImage: null, overlay: null }, PRESETS[k].make(S.accent));
const DESIGNS = ['film', 'confetti', 'polaroidStack', 'gala', 'neon', 'retro', 'magazine', 'comic', 'gallery', 'brand', 'xmasStrip', 'xmasCard'];
const extraFrames = () => DESIGNS.map((k) => Object.assign(newFrame(k), { enabled: false }));
let frames = load('pbweb-frames', null) || ['strip', 'grid', 'duo', 'single', 'polaroid'].map(newFrame).concat(extraFrames());
const firstRun = !localStorage.getItem('pbweb-frames');
{ const up = PBCore.upgradeFrames(frames, S.accent); if (up) { frames = up; setTimeout(persist, 0); } }
if (!firstRun && !localStorage.getItem('pbweb-designs')) { // add the built-in designs once to an existing booth, skipping any it already has
  const have = new Set(frames.map((f) => f.name)); frames = frames.concat(extraFrames().filter((f) => !have.has(f.name))); setTimeout(persist, 0);
}
localStorage.setItem('pbweb-designs', '1');
if (!firstRun && !localStorage.getItem('pbweb-duo-strip') && !frames.some((f) => f.name === 'Two-photo strip')) { frames.push(newFrame('duo')); setTimeout(persist, 0); } // 2-photo frame added once
localStorage.setItem('pbweb-duo-strip', '1');
let currentFrameId = null;
function persist() {
  try { localStorage.setItem('pbweb', JSON.stringify(S)); localStorage.setItem('pbweb-frames', JSON.stringify(frames)); }
  catch (e) { PBWeb.toast('This device is out of space for settings. Remove big stickers or the background picture.'); }
}
// Settings sent from the desktop app's QR (#setup=…): event, theme, photo server, customizing, look.
(function readSetupLink() {
  const m = location.hash.match(/setup=([\w-]+)/);
  if (!m) return;
  try {
    const json = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
    const cfg = JSON.parse(json);
    Object.keys(cfg).forEach((k) => { if (k in DEFAULTS && k !== 'room' && k !== 'running') S[k] = cfg[k]; });
    if (cfg.uploadUrl) S.qr = true;
    S.running = false; persist();
    history.replaceState(null, '', location.pathname);
    setTimeout(() => { $('setupNote').textContent = 'Settings loaded from the desktop booth ✓ Check the camera, then tap Start booth.'; $('setupNote').classList.remove('hidden'); }, 0);
  } catch (_) {}
})();
function fillTokens(s) {
  const d = new Date();
  return String(s || '').replace(/\{event\}/gi, S.event || '')
    .replace(/\{date\}/gi, d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }))
    .replace(/\{time\}/gi, d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
}
const imgCache = new Map();
function getImg(src) {
  if (!src || PBArt.isArt(src)) return null;
  let e = imgCache.get(src);
  if (!e) { e = new Image(); e.onload = () => renderFrames(); e.src = src; imgCache.set(src, e); }
  return e.complete && e.naturalWidth ? e : null;
}
const imgsReady = (f) => Promise.all([f.bgImage, f.overlay].filter((s) => s && !PBArt.isArt(s)).map((src) => { getImg(src); const e = imgCache.get(src); return e.complete ? null : new Promise((r) => { e.onload = r; e.onerror = r; }); }));
PBCore.hooks.getImg = getImg; PBCore.hooks.fillTokens = fillTokens; PBCore.hooks.onFonts = () => renderFrames();

// ---------------------------------------------------------------- screens
const SCREENS = ['setup', 'attract', 'shoot', 'edit', 'result'];
let screen = 'setup';
// tells the camera phone whether to offer its "Take photos" button (only on the start screen)
function cameraStart() {
  const no = (reason) => rtc && rtc.send({ type: 'startReply', ok: false, reason });
  if (busy || screen === 'shoot') return no('Already taking photos.');
  if (screen === 'setup') return no('The booth is in setup. Tap "Start booth" on the tablet first.');
  if (screen !== 'attract' && screen !== 'result') return no('The last guest is still finishing their photo.');
  if (screen === 'result') clearInterval(retT);
  if (rtc) rtc.send({ type: 'startReply', ok: true });
  startSession();
}
function camIdle() { if (rtc) rtc.send({ type: 'idle', on: screen === 'attract' && !busy, shooting: screen === 'shoot' && busy }); }
function show(name) {
  if (name === 'attract' && screen === 'result') S.faceProps = 'off'; // the next guests start without props
  screen = name;
  SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== name));
  setTimeout(camIdle, 0);
  if (name === 'attract' || name === 'shoot') placeVideo(name === 'attract' ? $('previewWrap') : $('shootWrap'));
  else $('cam').classList.add('hidden');
  if (name === 'attract') guideFor(null, 1); else if (name !== 'shoot') PBGuide.hide();
  if (name === 'attract' || name === 'shoot') PBLive.start(() => video, () => S, { segBase: SEG_BASE, onToggle: () => persist(), anchor: () => document.querySelector('.r-screen:not(.hidden) .preview-wrap') }); else PBLive.stop();
  if (name === 'attract') { applyBranding(); renderFrames(); }
  if (name === 'setup') fillSetup();
}
function applyBranding() {
  PBWeb.applyTheme(S.theme, S.accent);
  $('title').textContent = S.welcome; $('sub').textContent = S.subtitle;
  if (!S.propsPick) S.faceProps = 'off';
  $('propsRow').classList.toggle('hidden', !S.propsPick); PBProps.setPicked($('propsRow'), S.faceProps);
  const css = PBCore.lookCss(S); $('cam').style.filter = css === 'none' ? '' : css;
}
const enabledFrames = () => frames.filter((f) => f.enabled);
function renderFrames() {
  const list = enabledFrames(), box = $('frames');
  if (!list.find((f) => f.id === currentFrameId)) currentFrameId = list[0] ? list[0].id : null;
  box.innerHTML = '';
  if (list.length < 2) return;
  list.forEach((f) => {
    const b = document.createElement('button'); b.className = 'frame' + (f.id === currentFrameId ? ' on' : '');
    b.innerHTML = '<span class="tape"></span>'; b.appendChild(compose(f, null, 220 / Math.max(f.w, f.h)));
    const s = document.createElement('span'); s.textContent = f.name; b.appendChild(s);
    b.onclick = () => { currentFrameId = f.id; renderFrames(); guideFor(null, 1); };
    box.appendChild(b);
  });
}

// ---------------------------------------------------------------- camera
const video = $('cam');
let stream = null, rtc = null, camReady = false;
function placeVideo(where) { if (video.parentNode !== where) where.prepend(video); video.classList.remove('hidden'); video.classList.toggle('mirror', !!S.mirror); }
function camError(msg) { $('camErr').textContent = msg || ''; $('camErr').classList.toggle('hidden', !msg); }
async function startCamera() {
  camReady = false; camError('');
  if (stream && S.camera !== 'wireless') stream.getTracks().forEach((t) => t.stop());
  if (S.camera === 'wireless') return startWireless();
  if (rtc) { rtc.stop(); rtc = null; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camError('This browser can’t use the camera. Open the booth link in Safari (iPhone/iPad) or Chrome (Android).'); return; }
  const v = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  if (S.camera === 'user' || S.camera === 'environment') v.facingMode = { ideal: S.camera };
  else if (S.camera.indexOf('dev:') === 0) v.deviceId = { exact: S.camera.slice(4) };
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: v }); }
  catch (e) {
    if (v.deviceId) { camError('That camera isn’t connected. Using the front camera.'); S.camera = 'user'; return startCamera(); }
    camError('Camera blocked: allow camera access for this page in the browser settings, then reload.'); return;
  }
  video.srcObject = stream; await video.play().catch(() => {});
  camReady = true; fillCameraList();
}
function startWireless() {
  if (!S.uploadUrl || !S.uploadKey) { camError('“Another phone” needs the photo server (setup → After the photo). Using this device’s camera for now.'); return; }
  if (rtc) return;
  rtc = PBRtc.host({ url: S.uploadUrl, key: S.uploadKey, room: S.room,
    onMessage: (m) => { if (m.type === 'start') cameraStart(); else if (m.type === 'stop' && screen === 'shoot' && busy) { stopNow = true; PBCheck.act('stop'); } },
    onStream: (st) => { stream = st; video.srcObject = st; video.play().catch(() => {}); camReady = true; camError(''); },
    onState: (t) => {
      const msg = { waiting: 'Waiting for the camera phone…', connecting: 'Connecting…', connected: 'Camera phone connected ✓', lost: 'Camera phone disconnected. Reopen the camera page on it.' }[t] || (t.indexOf('error:') === 0 ? 'Photo server: ' + t.slice(6) : t);
      $('pairState').textContent = msg;
      if (t === 'lost') camReady = false;
      if (t === 'connected') setTimeout(camIdle, 300);
      if (screen === 'attract') camError(t === 'connected' ? '' : msg);
    } });
}
async function fillCameraList() {
  const sel = $('camSel'); if (!sel) return;
  let devs = [];
  try { devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch (_) {}
  const opts = [['user', 'This device: front (selfie) camera'], ['environment', 'This device: back camera']];
  devs.forEach((d, i) => { if (d.label) opts.push(['dev:' + d.deviceId, d.label]); else if (i > 1) opts.push(['dev:' + d.deviceId, 'Camera ' + (i + 1)]); });
  opts.push(['wireless', 'Another phone as the camera (wireless)']);
  sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  sel.value = S.camera; if (sel.value !== S.camera) sel.value = 'user';
  updateWirelessUi();
}
function updateWirelessUi() {
  const on = S.camera === 'wireless';
  $('wirelessBox').classList.toggle('hidden', !on);
  if (!on) return;
  if (!S.uploadUrl || !S.uploadKey) { $('pairQr').innerHTML = ''; $('pairState').textContent = 'Fill in the photo server under “After the photo” first.'; return; }
  const camUrl = new URL('cam.html', location.href).href.split('#')[0] + '#' + new URLSearchParams({ u: S.uploadUrl, k: S.uploadKey, r: S.room, t: S.theme, a: S.accent.slice(1) });
  $('pairQr').innerHTML = qrSvg(camUrl);
  startWireless();
}
async function grabShot() {
  if (S.camera === 'wireless' && rtc && rtc.ready()) {
    const id = uid(); rtc.send({ type: 'flash' });
    const blob = await rtc.capture(id);
    if (blob) { const bmp = await createImageBitmap(blob); return copy(bmp, S.mirrorSaved); }
  }
  if (!video.videoWidth) return null;
  return copy(video, S.mirrorSaved);
}
function copy(src, mirror) {
  const w = src.videoWidth || src.width, h = src.videoHeight || src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (mirror) { x.translate(w, 0); x.scale(-1, 1); } x.drawImage(src, 0, 0, w, h); return c;
}

// ---------------------------------------------------------------- guest flow
let busy = false, shots = [], last = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let actx;
function beep(f, d) { try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.value = 0.15; o.connect(g); g.connect(actx.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d); o.stop(actx.currentTime + d); } catch (_) {} }
function flash() { const f = $('flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); }
// Stop button: any wait during the countdown ends at once.
const STOP = new Error('stopped'); let stopNow = false;
async function wait(ms) { const end = Date.now() + ms; while (Date.now() < end) { if (stopNow) throw STOP; await sleep(Math.min(100, end - Date.now())); } if (stopNow) throw STOP; }
async function shootOne(i, n, retake, f) {
  guideFor(f, i + 1);
  const label = retake ? `Retake: photo ${i + 1}` : n > 1 ? `Photo ${i + 1} of ${n}` : 'Get ready!';
  $('label').textContent = label;
  for (let s = Math.max(1, S.countdown | 0); s > 0; s--) {
    $('count').textContent = s;
    if (rtc) rtc.send({ type: 'tick', n: s, label });
    beep(s === 1 ? 880 : 660, 0.15); await wait(1000);
  }
  $('count').textContent = ''; if (rtc) rtc.send({ type: 'tick', n: 0, label });
  const raw = await grabShot(); flash(); beep(1400, 0.08);
  if (!raw) throw new Error('camera');
  $('label').textContent = 'Nice!';
  return PBCore.processShot(raw, S, SEG_BASE);
}
// Print guide on the live view: what part of the camera picture lands in photo spot `shot` of frame f.
function guideFor(f, shot) {
  f = f || frames.find((x) => x.id === currentFrameId) || enabledFrames()[0];
  const l = f && f.layers.find((x) => x.type === 'slot' && x.shot === shot);
  if (l) PBGuide.show(() => video, l.w / l.h); else PBGuide.hide();
}
const slotAspects = (f, n) => Array.from({ length: n }, (_, i) => { const l = f.layers.find((x) => x.type === 'slot' && x.shot === i + 1); return l ? l.w / l.h : null; });
async function startSession() {
  if (busy) return;
  const f = frames.find((x) => x.id === currentFrameId) || enabledFrames()[0];
  if (!f) { PBWeb.toast('No frames are ticked in setup.'); return; }
  if (!camReady || (!video.videoWidth && S.camera !== 'wireless')) { await startCamera(); if (!camReady) { PBWeb.toast('The camera isn’t ready yet.'); return; } }
  busy = true; stopNow = false; shots = []; show('shoot'); $('stopShoot').classList.remove('hidden');
  const n = shotsNeeded(f);
  try {
    for (let i = 0; i < n; i++) { shots[i] = await shootOne(i, n, false, f); if (i < n - 1) await wait(Math.max(300, S.between * 1000)); }
    if (S.reviewShots) for (;;) { // guests check the photos and retake any of them
      $('label').textContent = ''; PBGuide.hide(); await wait(250);
      const redo = await PBCheck.open({ root: $('shoot'), shots, aspects: slotAspects(f, n), seconds: 30 });
      if (redo === 'stop') throw STOP;
      if (!redo.length) break;
      try { for (const i of redo) { shots[i] = await shootOne(i, n, true, f); await wait(600); } }
      catch (e) { if (e !== STOP) throw e; stopNow = false; } // Stop during a retake: back to the check, old photo kept
    }
    $('stopShoot').classList.add('hidden');
    await imgsReady(f);
    const tools = ['filters', 'stickers', 'caption', 'draw'].filter((t) => S['ed' + t[0].toUpperCase() + t.slice(1)]);
    const spec = S.customize && tools.length ? await customize(f, tools) : null;
    await showResult(f, spec);
  } catch (e) {
    PBCheck.close(); $('count').textContent = ''; if (rtc) rtc.send({ type: 'tick', n: 0, label: '' });
    if (e === STOP) { PBWeb.toast('Stopped. Tap Start when you’re ready.'); show('attract'); }
    else { console.error(e); PBWeb.toast('Something went wrong with the camera. Try again.'); show('attract'); }
  } finally { busy = false; stopNow = false; $('stopShoot').classList.add('hidden'); camIdle(); }
}
$('stopShoot').onclick = () => { stopNow = true; PBCheck.act('stop'); };
const allStickers = () => (S.builtinStickers ? window.PB_STICKERS || [] : []).concat(S.myStickers || []);
let editor = null;
function customize(f, tools) {
  return new Promise((resolve) => {
    const k = Math.min(1, 1100 / Math.max(f.w, f.h));
    const base = (filter) => compose(f, shots, k, { filter }).toDataURL('image/jpeg', 0.85);
    const s0 = shots[0], th = document.createElement('canvas'); th.width = th.height = 160;
    const side = Math.min(s0.width, s0.height); th.getContext('2d').drawImage(s0, (s0.width - side) / 2, (s0.height - side) / 2, side, side, 0, 0, 160, 160);
    const [font, fontWeight] = PBWeb.CAPTION_FONT[S.theme] || PBWeb.CAPTION_FONT.scrapbook;
    let spec = PBEdit.emptySpec(), lastTap = Date.now(), done = false;
    const total = Math.max(15, S.editTime | 0) * 1000;
    const finish = (sp) => { if (done) return; done = true; clearInterval(t); resolve(sp || spec); };
    if (!editor) editor = new PBEdit.Editor($('edRoot'));
    editor.open({ w: f.w, h: f.h, base: base('frame'), thumb: th.toDataURL('image/jpeg', 0.8), accent: S.accent, font, fontWeight, timer: true,
      tools: Object.fromEntries(tools.map((x) => [x, true])), stickers: allStickers(),
      captions: String(S.captions || '').split('\n').map((x) => fillTokens(x).trim()).filter(Boolean).slice(0, 12),
      frameFilterCss: (FILTERS[f.filter] || FILTERS.none).css,
      onChange: (sp) => { spec = sp; }, onFilter: (id) => editor.setBase(base(id)), onDone: finish, onActivity: () => { lastTap = Date.now(); } });
    show('edit');
    const t = setInterval(() => { const left = total - (Date.now() - lastTap); editor.setTimer(left / total); if (left <= 0) finish(); }, 200);
  });
}
async function showResult(f, spec) {
  const c = compose(f, shots, 1, { filter: spec && spec.filter });
  if (spec) await PBWeb.drawSpec(c, spec, allStickers(), S.theme, S.accent);
  const dataUrl = c.toDataURL('image/jpeg', 0.92);
  last = { f, canvas: c, dataUrl, name: `photobooth-${PBWeb.stamp()}.jpg`, shots };
  $('resultImg').src = dataUrl; $('status').textContent = '';
  $('saveBtn').classList.toggle('hidden', !S.allowSave);
  $('printBtn').classList.toggle('hidden', !S.allowPrint);
  $('qr').classList.add('hidden');
  show('result'); resetTimer();
  makeGif(f, spec, last);
  if (S.keepLocal) savedLocal(last).catch(() => {});
  if (S.qr && S.uploadUrl) upload(last);
}
// The session's photos as a short video (MP4, or a GIF where the browser can't make one), shown next to the strip
// (made just after the result shows, so that isn't held up).
function makeGif(f, spec, mine) {
  $('gifMount').classList.add('hidden'); $('result').classList.remove('has-gif');
  if (!S.boomerang || shots.length < 2) { mine.gifReady = Promise.resolve(null); return; }
  const [font] = PBWeb.CAPTION_FONT[S.theme] || PBWeb.CAPTION_FONT.scrapbook, list = shots.slice();
  mine.gifReady = new Promise((res) => setTimeout(async () => {
    try {
      const clip = await PBCore.sessionClip(f, list, spec && spec.filter, { event: fillTokens('{event}'), accent: S.accent, font });
      if (!clip) { res(null); return; }
      mine.gif = { type: clip.type, dataUrl: clip.dataUrl, blob: clip.blob, name: mine.name.replace(/\.jpg$/, clip.ext) };
      if (last === mine) { PBVideo.show($('gifMount'), { type: clip.type, url: clip.dataUrl }); $('gifMount').classList.remove('hidden'); $('result').classList.add('has-gif'); }
      res(mine.gif);
    } catch (e) { console.warn('Session video:', e); res(null); }
  }, 80));
}
async function upload(mine) {
  $('qr').classList.remove('hidden');
  // Booth-made link: the QR shows at once and keeps working offline; the photo is sent when the internet is back.
  const code = await serverTakesCodes(S.uploadUrl) ? (mine.code = mine.code || randomCode()) : '';
  const page = code && await serverHasPage(S.uploadUrl);
  if (code) { $('qrImg').innerHTML = qrSvg(PBCore.guestLink(S.uploadUrl, 'g=' + code, page)); $('qrText').textContent = 'Scan to get your photo'; }
  else { $('qrImg').innerHTML = '<p>Uploading…</p>'; $('qrText').textContent = 'Getting your QR code…'; }
  const job = { code, url: S.uploadUrl, body: { key: S.uploadKey, event: S.event, folderId: folderId(), name: mine.name, code: code || undefined, data: mine.dataUrl.split(',')[1] } };
  const r = await sendPhoto(job);
  if (r.offline && code) { await queuePut(job).catch(() => {}); showQueue(); }
  if (code) mine.gifReady.then(async (g) => { // the video goes up too, linked to the photo so the guest's page shows both
    if (!g || (g.type === 'mp4' && !await serverTakesVideos(S.uploadUrl))) return;
    const gc = randomCode(), gj = { code: gc, url: S.uploadUrl, body: { key: S.uploadKey, event: S.event, folderId: folderId(), name: g.name, code: gc, pair: code, data: g.dataUrl.split(',')[1] } };
    return sendPhoto(gj).then((x) => { if (x.offline) return queuePut(gj).then(showQueue); });
  }).catch(() => {});
  // each photo on its own goes up too, linked to the photo, so the guest's page offers them
  if (code && S.guestShots && mine.shots && mine.shots.length > 1 && await serverTakesShots(S.uploadUrl)) {
    const sc = randomCode(), sj = { code: sc, url: S.uploadUrl, body: { key: S.uploadKey, event: S.event, folderId: folderId(), name: mine.name, code: sc, pair: code, shots: PBCore.guestShots(mine.shots) } };
    sendPhoto(sj).then((x) => { if (x.offline) return queuePut(sj).then(showQueue); }).catch(() => {});
  }
  if (last !== mine) return;
  if (r.ok && r.url) { if (!code) { $('qrImg').innerHTML = qrSvg(r.id && await serverHasPage(S.uploadUrl) ? PBCore.guestLink(S.uploadUrl, 'p=' + r.id, true) : r.url); $('qrText').textContent = 'Scan to get your photo'; } }
  else if (r.offline && code) $('qrText').textContent = 'Scan to get your photo. It will appear on that page as soon as this booth is back online.';
  else { $('qrImg').innerHTML = '<p>No QR right now</p>'; $('qrText').textContent = r.error || 'Upload failed'; }
}
const OFFLINE = 'No internet right now, so no QR code this time.';
async function sendPhoto(job) {
  let res;
  try { res = await fetch(job.url, { method: 'POST', body: JSON.stringify(job.body), signal: AbortSignal.timeout(60000) }); }
  catch (e) { return { ok: false, offline: true, error: OFFLINE }; }
  if (res.status >= 500) return { ok: false, offline: true, error: OFFLINE };
  try { const r = await res.json(); if (r && r.guestLinks) codeServers.add(job.url); if (r && r.videos) videoServers.add(job.url); if (r && r.guestPage) pageServers.add(job.url); if (r && r.shots) shotServers.add(job.url); return r || {}; }
  catch (e) { return { ok: false, error: 'Photo server not ready (it needs its one-time Google approval, or the URL is wrong).' }; }
}
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('');
const KATAPULT_SERVER_URL = 'https://script.google.com/macros/s/AKfycbxGlbuy95DONCoT1pp3tugtV_gi_wd9I1NtX1OdGJ3KUoEH8jnLSQSxlBzDgAeSpaqS9w/exec'; // takes booth-made links (?g=)
const codeServers = new Set([KATAPULT_SERVER_URL, ...JSON.parse(localStorage.getItem('pbweb-guest-link-servers') || '[]')]);
codeServers.add = ((add) => function (u) { add.call(this, u); localStorage.setItem('pbweb-guest-link-servers', JSON.stringify([...this])); return this; })(codeServers.add);
// Servers that store the session video as an MP4 (older ones would file it as a photo, so it isn't sent to them).
const videoServers = new Set(JSON.parse(localStorage.getItem('pbweb-video-servers') || '[]'));
videoServers.add = ((add) => function (u) { add.call(this, u); localStorage.setItem('pbweb-video-servers', JSON.stringify([...this])); return this; })(videoServers.add);
async function serverTakesVideos(url) {
  if (!url) return false;
  if (videoServers.has(url)) return true;
  try { const r = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'caps=1', { signal: AbortSignal.timeout(4000) })).json(); if (r && r.videos) { videoServers.add(url); return true; } } catch (e) {}
  return false;
}
// Servers that serve the guest page's data (p.html); the Katapult one does.
const pageServers = new Set([PBCore.KATAPULT_URL, ...JSON.parse(localStorage.getItem('pbweb-page-servers') || '[]')]);
pageServers.add = ((add) => function (u) { add.call(this, u); localStorage.setItem('pbweb-page-servers', JSON.stringify([...this])); return this; })(pageServers.add);
// Servers that keep each photo of a session for the guest's page.
const shotServers = new Set([PBCore.KATAPULT_URL, ...JSON.parse(localStorage.getItem('pbweb-shot-servers') || '[]')]);
shotServers.add = ((add) => function (u) { add.call(this, u); localStorage.setItem('pbweb-shot-servers', JSON.stringify([...this])); return this; })(shotServers.add);
async function serverTakesShots(url) {
  if (!url) return false;
  if (shotServers.has(url)) return true;
  try { const r = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'caps=1', { signal: AbortSignal.timeout(4000) })).json(); if (r && r.shots) { shotServers.add(url); return true; } } catch (e) {}
  return false;
}
async function serverHasPage(url) {
  if (!url) return false;
  if (pageServers.has(url)) return true;
  try { const r = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'caps=1', { signal: AbortSignal.timeout(4000) })).json(); if (r && r.guestPage) { pageServers.add(url); return true; } } catch (e) {}
  return false;
}
async function serverTakesCodes(url) {
  if (!url) return false;
  if (codeServers.has(url)) return true;
  try { const r = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'caps=1', { signal: AbortSignal.timeout(4000) })).json(); if (r && r.guestLinks) { codeServers.add(url); return true; } } catch (e) {}
  return false;
}
// Photos waiting for the internet, kept in IndexedDB (store 'uploads') and sent every 30 s or when the connection returns.
const queuePut = async (job) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('uploads', 'readwrite'); t.objectStore('uploads').put(Object.assign({ at: Date.now() }, job)); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
const queueAll = async () => { const d = await db(); return new Promise((res) => { const r = d.transaction('uploads').objectStore('uploads').getAll(); r.onsuccess = () => res((r.result || []).sort((a, b) => a.at - b.at)); r.onerror = () => res([]); }); };
const queueDel = async (code) => { const d = await db(); return new Promise((res) => { const t = d.transaction('uploads', 'readwrite'); t.objectStore('uploads').delete(code); t.oncomplete = res; t.onerror = res; }); };
let draining = false;
async function drainQueue() {
  if (draining) return; draining = true;
  try {
    for (const job of await queueAll()) {
      const r = await sendPhoto(job);
      if (r.offline) break;
      job.tries = (job.tries || 0) + 1;
      if (r.ok || job.tries >= 5) await queueDel(job.code); else await queuePut(job);
    }
  } catch (e) {} finally { draining = false; showQueue(); }
}
async function showQueue() { const n = (await queueAll().catch(() => [])).length, el = $('upQueue'); if (el) { el.textContent = n ? `${n} photo${n > 1 ? 's' : ''} waiting for internet. They upload by themselves; guests' QR codes already work.` : ''; } }
setInterval(drainQueue, 30000); window.addEventListener('online', () => setTimeout(drainQueue, 2000)); setTimeout(drainQueue, 3000);
function folderId() {
  const v = String(S.driveFolder || '').trim(); if (!v) return '';
  const m = v.match(/\/folders\/([\w-]{10,})/) || v.match(/[?&]id=([\w-]{10,})/) || v.match(/^([\w-]{10,})$/);
  return m ? m[1] : 'invalid';
}
function qrSvg(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
let retT, retStart;
function resetTimer() {
  clearInterval(retT); retStart = Date.now();
  const total = Math.max(5, S.returnAfter | 0) * 1000;
  retT = setInterval(() => { const left = total - (Date.now() - retStart); $('timerBar').style.width = Math.max(0, left / total * 100) + '%'; if (left <= 0) { clearInterval(retT); if (screen === 'result') show('attract'); } }, 100);
}
$('start').onclick = () => startSession();
$('retake').onclick = () => { clearInterval(retT); startSession(); };
PBProps.picker($('propsRow'), S.faceProps, (id) => { S.faceProps = id; if (id !== 'off') PBProps.warm(); });
$('done').onclick = () => { clearInterval(retT); show('attract'); };
$('result').addEventListener('pointerdown', resetTimer);
$('saveBtn').onclick = async () => { resetTimer(); const r = await PBWeb.saveImage(last.canvas, last.name, last.gif ? [{ blob: last.gif.blob, name: last.gif.name }] : []); if (r !== 'cancelled') $('status').textContent = r === 'shared' ? 'Shared ✓' : 'Saved ✓'; resetTimer(); };
$('printBtn').onclick = () => { resetTimer(); PBWeb.printImage(last.dataUrl, last.f.w / DPI, last.f.h / DPI); };

// ---------------------------------------------------------------- photos kept on this device (IndexedDB)
const db = () => new Promise((res, rej) => { const r = indexedDB.open('pbweb', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'name' }); if (!d.objectStoreNames.contains('uploads')) d.createObjectStore('uploads', { keyPath: 'code' }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function savedLocal(item) {
  const blob = item.canvas instanceof Blob ? item.canvas : await new Promise((r) => item.canvas.toBlob(r, 'image/jpeg', 0.92));
  const d = await db(); await new Promise((res, rej) => { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').put({ name: item.name, blob }); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
async function allLocal() { const d = await db(); return new Promise((res) => { const r = d.transaction('photos').objectStore('photos').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); }
async function countLocal() { $('localCount').textContent = (await allLocal().catch(() => [])).length; }
$('exportAll').onclick = async () => {
  const items = await allLocal(); if (!items.length) { PBWeb.toast('No photos kept on this device yet.'); return; }
  const files = items.map((i) => new File([i.blob], i.name, { type: i.blob.type || 'image/jpeg' }));
  if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); await sleep(400); }
};
$('clearAll').onclick = async () => {
  const n = (await allLocal()).length; if (!n) return;
  if (!confirm(`Delete the ${n} photos kept on this device? Save them first if you need them. This can't be undone.`)) return;
  const d = await db(); d.transaction('photos', 'readwrite').objectStore('photos').clear().onsuccess = countLocal;
};

// ---------------------------------------------------------------- setup screen
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function fillSetup() {
  PBWeb.applyTheme(S.theme, S.accent);
  document.querySelectorAll('[data-k]').forEach((el) => { const k = el.dataset.k; if (el.type === 'checkbox') el.checked = !!S[k]; else if (k !== 'camera') el.value = S[k] == null ? '' : S[k]; });
  renderFrameList(); renderMyStickers(); updateUi(); fillCameraList(); countLocal();
}
function updateUi() {
  ['lookBright', 'lookContrast', 'lookSat'].forEach((k) => { $('v-' + k).textContent = S[k] + '%'; }); $('v-greenTol').textContent = S.greenTol;
  document.querySelector('.cust-on').classList.toggle('hidden', !S.customize);
  document.querySelector('.bg-on').classList.toggle('hidden', S.bgMode === 'off');
  document.querySelectorAll('.green-on').forEach((e) => e.classList.toggle('hidden', S.bgMode !== 'green'));
  document.querySelector('.qr-on').classList.toggle('hidden', !S.qr && S.camera !== 'wireless');
  $('bgThumb').classList.toggle('hidden', !S.bgImage); if (S.bgImage) $('bgThumb').src = S.bgImage;
  $('toEdit').href = 'edit.html#' + new URLSearchParams({ t: S.theme, a: S.accent.slice(1), e: S.event });
}
document.querySelectorAll('[data-k]').forEach((el) => {
  el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'color' ? 'change' : 'input', () => {
    const k = el.dataset.k;
    S[k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' || el.type === 'range') ? Number(el.value) : el.value;
    if (k === 'theme') { S.accent = PBWeb.THEME_ACCENTS[S.theme]; document.querySelector('[data-k=accent]').value = S.accent; }
    if (k === 'theme' || k === 'accent') PBWeb.applyTheme(S.theme, S.accent);
    if (k === 'camera') { startCamera(); updateWirelessUi(); }
    if (k === 'uploadUrl' || k === 'uploadKey') updateWirelessUi();
    updateUi(); persist();
  });
});
function renderFrameList() {
  const box = $('frameList'); box.innerHTML = '';
  frames.forEach((f) => {
    const l = document.createElement('label'); l.className = 'frame-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = f.enabled; cb.onchange = () => { f.enabled = cb.checked; persist(); };
    l.append(cb, compose(f, null, 90 / Math.max(f.w, f.h)), document.createTextNode(f.name));
    box.appendChild(l);
  });
}
$('importFrames').onclick = () => $('framesFile').click();
$('framesFile').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.frames;
    if (!Array.isArray(list) || !list.length || !list[0].layers) throw new Error();
    frames = list.map((f) => Object.assign({}, f, { id: uid(), enabled: f.enabled !== false }));
    persist(); renderFrameList(); PBWeb.toast(`${frames.length} frames imported ✓`);
  } catch (_) { PBWeb.toast('That isn’t a frames file from the Photobooth app.'); }
};
$('resetFrames').onclick = () => { frames = ['strip', 'grid', 'duo', 'single', 'polaroid'].map(newFrame).concat(extraFrames()); persist(); renderFrameList(); };
$('camRefresh').onclick = async () => { if (!camReady) await startCamera(); fillCameraList(); };
function renderMyStickers() {
  const box = $('myStickers'); box.innerHTML = '';
  (S.myStickers || []).forEach((st, i) => {
    const d = document.createElement('div'); d.innerHTML = '<img alt=""><button title="Remove">×</button>';
    d.querySelector('img').src = st.src; d.querySelector('button').onclick = () => { S.myStickers.splice(i, 1); persist(); renderMyStickers(); };
    box.appendChild(d);
  });
}
async function shrink(file, max, type) { const c = PBWeb.toCanvas(await PBWeb.loadImage(await PBWeb.readFile(file)), max); return c.toDataURL(type, 0.88); }
$('addSticker').onclick = () => $('stickerFile').click();
$('stickerFile').onchange = async (e) => {
  for (const file of e.target.files) { try { S.myStickers.push({ id: 'my-' + uid(), src: await shrink(file, 400, 'image/png'), label: file.name }); } catch (_) {} }
  e.target.value = ''; persist(); renderMyStickers();
};
$('bgPick').onclick = () => $('bgFile').click();
$('bgFile').onchange = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; S.bgImage = await shrink(file, 1600, 'image/jpeg'); persist(); updateUi(); };
$('bgClear').onclick = () => { S.bgImage = null; persist(); updateUi(); };
$('lookReset').onclick = () => { Object.assign(S, { lookBright: 100, lookContrast: 100, lookSat: 100, beauty: 'off', bgMode: 'off' }); persist(); fillSetup(); };
$('lookTest').onclick = async () => {
  if (!camReady) await startCamera();
  const raw = await grabShot(); if (!raw) { $('lookNote').textContent = 'No camera picture yet.'; return; }
  $('lookNote').textContent = S.bgMode === 'ai' && !PBCore.segLoaded() ? 'Loading the AI model (first time only)…' : 'Working…';
  const t0 = performance.now(); const out = await PBCore.processShot(raw, S, SEG_BASE);
  $('lookImg').src = out.toDataURL('image/jpeg', 0.85); $('lookImg').classList.remove('hidden');
  $('lookNote').textContent = `Done in ${((performance.now() - t0) / 1000).toFixed(1)} s.` + (S.bgMode === 'ai' && !PBCore.segLoaded() ? ' The AI model didn’t load (it needs internet the first time).' : '');
};
$('testServer').onclick = async () => {
  if (!S.uploadUrl) { $('serverNote').textContent = 'Fill in the server URL first.'; return; }
  $('serverNote').textContent = 'Testing…';
  try { const r = await PBWeb.serverPost(S.uploadUrl, { key: S.uploadKey, event: S.event, folderId: folderId(), name: 'ping' }); $('serverNote').textContent = r.ok ? `Connected ✓ Photos go to "${r.folder}".` : 'Not working: ' + r.error; }
  catch (_) { $('serverNote').textContent = 'Can’t reach the server. Check the URL and the internet connection.'; }
};
$('startBooth').onclick = () => {
  S.running = true; persist();
  const de = document.documentElement; if (de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(() => {});
  if (!camReady) startCamera();
  show('attract');
};
$('gear').onclick = () => { if (!S.pin) { S.running = false; persist(); show('setup'); return; } $('pinIn').value = ''; $('pinBox').classList.remove('hidden'); $('pinIn').focus(); };
$('pinCancel').onclick = () => $('pinBox').classList.add('hidden');
$('pinOk').onclick = () => { if ($('pinIn').value === S.pin) { $('pinBox').classList.add('hidden'); S.running = false; persist(); show('setup'); } else { $('pinIn').value = ''; $('pinIn').placeholder = 'Wrong PIN'; } };
$('pinIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('pinOk').click(); });
// keep the screen on while the booth runs
let wake = null;
async function keepAwake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (_) {} }
document.addEventListener('pointerdown', keepAwake);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

window.__web = { applyBranding, S: () => S, frames: () => frames, show, startSession, grabShot }; // for testing
if (S.running) { startCamera(); show('attract'); } else { show('setup'); startCamera(); }
})();
