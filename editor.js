// Guest photo customizing: filters, stickers, captions and drawing.
// Runs on the booth screen and on the phone/tablet controller. Edits are kept as a "spec" in
// frame-relative units (0..1), so the booth can redraw them on the full-size photo for printing.
(function () {
  'use strict';
  const COLORS = ['#ffffff', '#2b2620', 'accent', '#f2b134', '#ff5fa2', '#2f9bff', '#3fbf6f'];
  const FILTER_LIST = [
    { id: 'frame', label: 'Original' }, { id: 'bw', label: 'B & W' }, { id: 'warm', label: 'Warm' },
    { id: 'vintage', label: 'Vintage' }, { id: 'cool', label: 'Cool' }, { id: 'vivid', label: 'Vivid' },
  ];
  const FILTER_CSS = {
    frame: 'none', none: 'none', bw: 'grayscale(1) contrast(1.12)', warm: 'sepia(.22) saturate(1.2) brightness(1.03)',
    vintage: 'sepia(.5) contrast(.92) brightness(1.06) saturate(.9)', cool: 'saturate(.9) hue-rotate(-12deg) brightness(1.05)',
    vivid: 'brightness(1.06) contrast(1.08) saturate(1.3)',
  };
  const emptySpec = () => ({ filter: 'frame', items: [], strokes: [] });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isLight = (hex) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); if (!m) return false; const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 150; };

  // ---------------------------------------------------------------- final drawing (booth, full size)
  // stickers: { id: HTMLImageElement }, font: CSS font-family list for captions, accent: hex
  function drawEdits(ctx, W, H, spec, stickers, font, accent, weight) {
    if (!spec) return;
    const col = (c) => (c === 'accent' ? accent : c);
    for (const s of spec.strokes || []) {
      if (!s.pts.length) continue;
      ctx.save(); ctx.strokeStyle = col(s.color); ctx.lineWidth = s.w * W; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(s.pts[0][0] * W, s.pts[0][1] * H);
      for (const p of s.pts.slice(1)) ctx.lineTo(p[0] * W, p[1] * H);
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * W + 0.1, s.pts[0][1] * H);
      ctx.stroke(); ctx.restore();
    }
    for (const it of spec.items || []) {
      ctx.save(); ctx.translate(it.x * W, it.y * H); ctx.rotate(it.r || 0);
      if (it.kind === 'sticker') {
        const img = stickers[it.id]; if (!img) { ctx.restore(); continue; }
        const w = it.s * W, h = w * (img.naturalHeight || img.height) / (img.naturalWidth || img.width);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      } else {
        const size = it.s * W, c = col(it.color);
        ctx.font = `${weight || 400} ${size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = isLight(c) ? 'rgba(20,16,12,.85)' : 'rgba(255,255,255,.95)';
        ctx.strokeText(it.text, 0, 0); ctx.fillStyle = c; ctx.fillText(it.text, 0, 0);
      }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- interactive editor
  // opts: { w, h, base, thumb, tools: {filters, stickers, caption, draw}, stickers: [{id, src, label}],
  //         captions: [string], accent, font, onChange(spec), onFilter(id), onDone(spec), onActivity() }
  function Editor(root) {
    this.root = root;
    root.innerHTML = '';
    root.classList.add('ed');
    const stage = el('div', 'ed-stage'), wrap = el('div', 'ed-wrap');
    this.base = el('img', 'ed-base'); this.base.alt = 'Your photo'; this.base.draggable = false;
    this.draw = el('canvas', 'ed-draw'); this.layer = el('div', 'ed-items');
    const clip = el('div', 'ed-clip'); clip.append(this.base, this.draw, this.layer);
    this.ctrl = el('div', 'ed-ctrl'); // selection box + buttons, outside the clipped photo so they never get cut off
    wrap.append(clip, this.ctrl); stage.appendChild(wrap);
    const side = el('div', 'ed-side');
    this.title = el('h2', 'marker ed-title', 'Make it yours!');
    this.tabs = el('div', 'ed-tabs'); this.panel = el('div', 'ed-panel');
    this.lockMsg = el('p', 'ed-lock hidden');
    const actions = el('div', 'ed-actions');
    this.doneBtn = el('button', 'pill accent ed-done', 'Done'); this.resetBtn = el('button', 'pill cream ed-reset', 'Start over');
    this.undoBtn = el('button', 'pill cream ed-undo', '<span aria-hidden="true">↶</span> Undo'); this.undoBtn.disabled = true;
    actions.append(this.undoBtn, this.resetBtn, this.doneBtn);
    this.timer = el('div', 'ed-timer hidden', '<div></div>');
    side.append(this.title, this.tabs, this.panel, this.lockMsg, actions, this.timer);
    root.append(stage, side);
    this.stage = stage; this.wrap = wrap; this.side = side; this.actions = actions;
    this.spec = emptySpec(); this.sel = null; this.tool = null; this.drawColor = '#ffffff'; this.drawSize = 0.012; this.textColor = '#ffffff';
    this.locked = false; this.opts = {};
    new ResizeObserver(() => this.layout()).observe(stage);
    this.doneBtn.onclick = () => { this.act(); if (this.opts.onDone) this.opts.onDone(clone(this.spec)); };
    this.resetBtn.onclick = () => { this.act(); const f = this.spec.filter; if (f === 'frame' && !this.spec.items.length && !this.spec.strokes.length) return; this.snap(); this.spec = emptySpec(); this.sel = null; if (f !== 'frame' && this.opts.onFilter) this.opts.onFilter('frame'); this.renderAll(); this.markFilter(); this.changed(); };
    this.undoBtn.onclick = () => { this.act(); this.undo(); };
    this.hist = [];
    this.bindStage();
  }
  Editor.prototype.act = function () { if (this.opts.onActivity) this.opts.onActivity(); };
  Editor.prototype.changed = function () { if (this.opts.onChange) this.opts.onChange(clone(this.spec)); };
  // Undo: a snapshot of the edits is kept before every change.
  Editor.prototype.snap = function () { this.hist.push(clone(this.spec)); if (this.hist.length > 60) this.hist.shift(); this.undoBtn.disabled = false; };
  Editor.prototype.unsnap = function () { this.hist.pop(); this.undoBtn.disabled = !this.hist.length; };
  Editor.prototype.undo = function () {
    const prev = this.hist.pop(); this.undoBtn.disabled = !this.hist.length; if (!prev) return;
    const f = this.spec.filter; this.spec = prev; this.sel = null;
    if (prev.filter !== f && this.opts.onFilter) this.opts.onFilter(prev.filter);
    this.renderAll(); this.markFilter(); this.changed();
  };
  Editor.prototype.open = function (opts) {
    this.opts = opts; this.spec = opts.spec ? clone(opts.spec) : emptySpec(); this.sel = null; this.hist = []; this.undoBtn.disabled = true;
    this.stickerMap = {}; (opts.stickers || []).forEach((s) => { this.stickerMap[s.id] = s; });
    this.wrap.style.aspectRatio = `${opts.w} / ${opts.h}`;
    this.base.src = opts.base;
    this.root.style.setProperty('--ed-font', opts.font || 'sans-serif');
    this.root.style.setProperty('--ed-weight', opts.fontWeight || 400);
    this.timer.classList.toggle('hidden', !opts.timer);
    const tools = [['filters', 'Filters'], ['stickers', 'Stickers'], ['caption', 'Caption'], ['draw', 'Draw']].filter(([k]) => opts.tools[k]);
    this.tabs.innerHTML = '';
    tools.forEach(([k, label]) => { const b = el('button', 'ed-tab', label); b.dataset.tool = k; b.onclick = () => { this.act(); this.setTool(k); }; this.tabs.appendChild(b); });
    this.tabs.classList.toggle('hidden', tools.length < 2);
    this.setTool(tools.length ? tools[0][0] : null);
    this.setLocked(!!opts.locked, opts.lockText);
    this.renderAll();
  };
  Editor.prototype.setBase = function (url) { this.base.src = url; };
  Editor.prototype.setTimer = function (frac) { this.timer.firstChild.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; };
  Editor.prototype.setSpec = function (spec) { this.spec = clone(spec); if (this.sel != null && !this.spec.items[this.sel]) this.sel = null; this.renderAll(); this.markFilter(); };
  Editor.prototype.setLocked = function (on, text) {
    this.locked = on;
    this.root.classList.toggle('ed-locked', on);
    this.lockMsg.textContent = text || ''; this.lockMsg.classList.toggle('hidden', !on);
    [this.tabs, this.panel, this.actions].forEach((x) => x.classList.toggle('hidden', on));
    if (on) this.sel = null;
    this.renderItems();
  };
  Editor.prototype.setTool = function (k) {
    this.tool = k;
    this.tabs.querySelectorAll('.ed-tab').forEach((b) => b.classList.toggle('on', b.dataset.tool === k));
    this.root.classList.toggle('ed-drawing', k === 'draw');
    if (k === 'draw') this.sel = null;
    const p = this.panel; p.innerHTML = '';
    const o = this.opts;
    if (k === 'filters') {
      const g = el('div', 'ed-grid ed-filters');
      FILTER_LIST.forEach((f) => {
        const b = el('button', 'ed-filter'); b.dataset.f = f.id;
        const im = el('img'); im.src = o.thumb || o.base; im.style.filter = f.id === 'frame' ? (o.frameFilterCss || 'none') : FILTER_CSS[f.id]; im.alt = '';
        b.append(im, el('span', '', esc(f.label)));
        b.onclick = () => { this.act(); if (this.spec.filter === f.id) return; this.snap(); this.spec.filter = f.id; this.markFilter(); if (o.onFilter) o.onFilter(f.id); this.changed(); };
        g.appendChild(b);
      });
      p.appendChild(g); this.markFilter();
    } else if (k === 'stickers') {
      const g = el('div', 'ed-grid ed-stickers');
      (o.stickers || []).forEach((s) => {
        const b = el('button', 'ed-sticker'); const im = el('img'); im.src = s.src; im.alt = s.label || ''; b.appendChild(im);
        b.onclick = () => { this.act(); this.addItem({ kind: 'sticker', id: s.id, s: o.w < o.h * 0.6 ? 0.3 : 0.2 }); };
        g.appendChild(b);
      });
      p.append(el('p', 'ed-hint', 'Tap a sticker, then drag it. Pinch or use the corner handle to resize and turn it.'), g);
    } else if (k === 'caption') {
      const row = el('div', 'ed-row');
      const inp = el('input', 'ed-input'); inp.maxLength = 40; inp.placeholder = 'Type a message'; inp.enterKeyHint = 'done';
      const add = el('button', 'pill accent ed-add', 'Add');
      const addText = (t) => { t = String(t || '').trim(); if (!t) return; this.act(); this.addItem({ kind: 'text', text: t, s: this.captionSize(t), color: this.textColor }); };
      add.onclick = () => { addText(inp.value); inp.value = ''; };
      inp.onkeydown = (e) => { if (e.key === 'Enter') add.onclick(); this.act(); };
      row.append(inp, add);
      const chips = el('div', 'ed-chips');
      (o.captions || []).forEach((c) => { const b = el('button', 'ed-chip', esc(c)); b.onclick = () => addText(c); chips.appendChild(b); });
      p.append(row, chips, this.colorRow((c) => { this.textColor = c; const it = this.spec.items[this.sel]; if (it && it.kind === 'text' && it.color !== c) { this.snap(); it.color = c; this.renderItems(); this.changed(); } }, () => this.textColor));
    } else if (k === 'draw') {
      const sizes = el('div', 'ed-row');
      [['Thin', 0.007], ['Medium', 0.012], ['Thick', 0.022]].forEach(([lab, v]) => {
        const b = el('button', 'ed-chip' + (this.drawSize === v ? ' on' : ''), lab);
        b.onclick = () => { this.act(); this.drawSize = v; sizes.querySelectorAll('.ed-chip').forEach((x) => x.classList.toggle('on', x === b)); };
        sizes.appendChild(b);
      });
      const tools = el('div', 'ed-row');
      const clear = el('button', 'ed-chip', 'Clear drawing');
      clear.onclick = () => { this.act(); if (!this.spec.strokes.length) return; this.snap(); this.spec.strokes = []; this.renderStrokes(); this.changed(); };
      tools.append(clear);
      p.append(el('p', 'ed-hint', 'Draw on your photo with your finger.'), this.colorRow((c) => { this.drawColor = c; }, () => this.drawColor), sizes, tools);
    }
    this.renderItems();
  };
  // Start a caption at a size that fits: at most 80% of the photo's width and not too tall.
  Editor.prototype.captionSize = function (t) {
    const cs = getComputedStyle(this.root), font = cs.getPropertyValue('--ed-font') || 'sans-serif', wt = cs.getPropertyValue('--ed-weight') || 400;
    const c = (this._mc = this._mc || document.createElement('canvas').getContext('2d'));
    c.font = `${wt} 100px ${font}`;
    const ratio = Math.max(0.3, c.measureText(t).width / 100);
    const W = this.wrap.clientWidth || 1, H = this.wrap.clientHeight || W;
    return Math.max(0.03, Math.min(0.72 / ratio, 0.12, 0.09 * H / W));
  };
  Editor.prototype.colorRow = function (pick, current) {
    const row = el('div', 'ed-colors');
    COLORS.forEach((c) => {
      const b = el('button', 'ed-color'); b.style.background = c === 'accent' ? this.opts.accent : c; b.setAttribute('aria-label', 'Colour');
      if (current() === c) b.classList.add('on');
      b.onclick = () => { this.act(); pick(c); row.querySelectorAll('.ed-color').forEach((x) => x.classList.toggle('on', x === b)); };
      row.appendChild(b);
    });
    return row;
  };
  Editor.prototype.markFilter = function () { this.panel.querySelectorAll('.ed-filter').forEach((b) => b.classList.toggle('on', b.dataset.f === this.spec.filter)); };
  Editor.prototype.addItem = function (it) {
    const n = this.spec.items.length;
    Object.assign(it, { x: 0.5 + [0, 1, -1, 2, -2][n % 5] * (it.kind === 'text' ? 0.02 : 0.06), y: 0.45 + [0, 1, -1][n % 3] * 0.07, r: 0 }); // first one centred, later ones fanned out
    this.snap(); this.spec.items.push(it); this.sel = this.spec.items.length - 1;
    this.renderItems(); this.changed();
  };

  // ---------------------------------------------------------------- rendering
  Editor.prototype.layout = function () {
    const r = this.stage.getBoundingClientRect(); if (!r.width || !this.opts.w) return;
    const pad = 2 * (parseFloat(getComputedStyle(this.stage).getPropertyValue('--ed-pad')) || 0);
    const k = Math.min((r.width - pad) / this.opts.w, (r.height - pad) / this.opts.h);
    this.wrap.style.width = this.opts.w * k + 'px'; this.wrap.style.height = this.opts.h * k + 'px';
    this.renderAll();
  };
  Editor.prototype.renderAll = function () { this.renderStrokes(); this.renderItems(); };
  Editor.prototype.renderStrokes = function () {
    const W = this.wrap.clientWidth, H = this.wrap.clientHeight; if (!W) return;
    const dpr = window.devicePixelRatio || 1, c = this.draw;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    drawEdits(ctx, W, H, { strokes: this.spec.strokes, items: [] }, {}, '', this.opts.accent);
  };
  Editor.prototype.renderItems = function () {
    const W = this.wrap.clientWidth; if (!W) return;
    this.layer.innerHTML = '';
    this.spec.items.forEach((it, i) => {
      const d = el('div', 'ed-item' + (i === this.sel && !this.locked ? ' sel' : ''));
      d.style.left = it.x * 100 + '%'; d.style.top = it.y * 100 + '%';
      d.style.transform = `translate(-50%, -50%) rotate(${it.r || 0}rad)`;
      if (it.kind === 'sticker') {
        const s = this.stickerMap[it.id]; const im = el('img'); im.src = s ? s.src : ''; im.draggable = false; im.style.width = it.s * W + 'px'; d.appendChild(im);
      } else {
        const c = it.color === 'accent' ? this.opts.accent : it.color;
        const t = el('span', 'ed-text'); t.textContent = it.text; t.style.fontSize = it.s * W + 'px'; t.style.color = c;
        t.style.setProperty('--outline', isLight(c) ? 'rgba(20,16,12,.85)' : 'rgba(255,255,255,.95)');
        d.appendChild(t);
      }
      d.dataset.i = i;
      this.layer.appendChild(d);
    });
    this.renderCtrl();
  };
  // The dashed box with the remove (×) and resize/turn handles for the selected sticker or caption.
  Editor.prototype.renderCtrl = function () {
    this.ctrl.innerHTML = '';
    const it = this.spec.items[this.sel], d = this.layer.children[this.sel];
    if (!it || !d || this.locked) return;
    const box = el('div', 'ed-box');
    const x = el('button', 'ed-x', '×'); x.setAttribute('aria-label', 'Remove');
    x.onpointerdown = (e) => { e.stopPropagation(); this.act(); this.snap(); this.spec.items.splice(this.sel, 1); this.sel = null; this.renderItems(); this.changed(); };
    const h = el('span', 'ed-h'); h.dataset.handle = '1'; h.setAttribute('aria-label', 'Resize or turn');
    box.append(x, h); this.ctrl.appendChild(box); this.box = box;
    this.placeBox();
  };
  Editor.prototype.placeBox = function () {
    const it = this.spec.items[this.sel], d = this.layer.children[this.sel], b = this.box;
    if (!it || !d || !b || !b.isConnected) return;
    b.style.left = it.x * 100 + '%'; b.style.top = it.y * 100 + '%';
    b.style.width = d.offsetWidth + 'px'; b.style.height = d.offsetHeight + 'px';
    b.style.transform = `translate(-50%, -50%) rotate(${it.r || 0}rad)`;
  };

  // ---------------------------------------------------------------- touch / mouse
  Editor.prototype.bindStage = function () {
    const pts = new Map(); let g = null, stroke = null;
    const rel = (e) => { const r = this.wrap.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const start = () => {
      const it = this.spec.items[this.sel]; if (!it) { g = null; return; }
      const arr = [...pts.values()];
      g = { it, x: it.x, y: it.y, s: it.s, r: it.r || 0, p0: arr.map((p) => p.slice()), handle: g && g.handle };
      if (arr.length === 2) { g.d0 = Math.hypot(arr[1][0] - arr[0][0], (arr[1][1] - arr[0][1]) * this.opts.h / this.opts.w); g.a0 = Math.atan2((arr[1][1] - arr[0][1]) * this.opts.h, (arr[1][0] - arr[0][0]) * this.opts.w); }
    };
    this.wrap.addEventListener('pointerdown', (e) => {
      if (this.locked) return;
      this.act();
      const p = rel(e);
      if (this.tool === 'draw') {
        this.wrap.setPointerCapture(e.pointerId);
        stroke = { color: this.drawColor, w: this.drawSize, pts: [p.map((v) => +v.toFixed(4))] };
        this.snap(); this.spec.strokes.push(stroke); this.renderStrokes(); return;
      }
      const itemEl = e.target.closest('.ed-item');
      const handle = e.target.dataset && e.target.dataset.handle;
      const onBox = !!e.target.closest('.ed-box');
      if (itemEl && !onBox) {
        const i = +itemEl.dataset.i;
        if (i !== this.sel) { this.sel = i; this.renderItems(); }
      } else if (!onBox && !pts.size) { if (this.sel != null) { this.sel = null; this.renderItems(); } return; }
      if (!pts.size) { this.snap(); this.gestureFrom = JSON.stringify(this.spec); }
      e.preventDefault();
      this.wrap.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, p);
      g = { handle: !!handle };
      start();
      if (g) g.handle = !!handle && pts.size === 1;
    });
    this.wrap.addEventListener('pointermove', (e) => {
      if (stroke) { const p = rel(e); stroke.pts.push(p.map((v) => +v.toFixed(4))); this.renderStrokes(); return; }
      if (!pts.has(e.pointerId) || !g || !g.it) return;
      pts.set(e.pointerId, rel(e));
      const arr = [...pts.values()], it = g.it, A = this.opts.w, B = this.opts.h;
      if (g.handle) { // corner handle: scale + rotate around the centre
        const p = arr[0], q = g.p0[0];
        const d = Math.hypot((p[0] - g.x) * A, (p[1] - g.y) * B), d0 = Math.hypot((q[0] - g.x) * A, (q[1] - g.y) * B) || 1;
        const a = Math.atan2((p[1] - g.y) * B, (p[0] - g.x) * A), a0 = Math.atan2((q[1] - g.y) * B, (q[0] - g.x) * A);
        it.s = Math.max(0.03, Math.min(1.6, g.s * d / d0)); it.r = g.r + a - a0;
      } else if (arr.length === 1) {
        it.x = Math.max(0, Math.min(1, g.x + arr[0][0] - g.p0[0][0])); it.y = Math.max(0, Math.min(1, g.y + arr[0][1] - g.p0[0][1]));
      } else if (arr.length === 2 && g.d0) {
        const d = Math.hypot(arr[1][0] - arr[0][0], (arr[1][1] - arr[0][1]) * B / A), a = Math.atan2((arr[1][1] - arr[0][1]) * B, (arr[1][0] - arr[0][0]) * A);
        it.s = Math.max(0.03, Math.min(1.6, g.s * d / (g.d0 || 1))); it.r = g.r + a - g.a0;
      }
      const d = this.layer.children[this.sel];
      if (d) { d.style.left = it.x * 100 + '%'; d.style.top = it.y * 100 + '%'; d.style.transform = `translate(-50%, -50%) rotate(${it.r}rad)`;
        const W = this.wrap.clientWidth, im = d.querySelector('img'), t = d.querySelector('.ed-text'); if (im) im.style.width = it.s * W + 'px'; if (t) t.style.fontSize = it.s * W + 'px'; }
      this.placeBox();
    });
    const end = (e) => {
      if (stroke) { stroke = null; this.changed(); return; }
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) { g = { handle: false }; start(); }
      else { g = null; if (this.gestureFrom === JSON.stringify(this.spec)) this.unsnap(); this.gestureFrom = null; this.changed(); }
    };
    this.wrap.addEventListener('pointerup', end); this.wrap.addEventListener('pointercancel', end);
  };

  window.PBEdit = { Editor, drawEdits, FILTER_LIST, FILTER_CSS, emptySpec };
})();
