/* "Check your photos" step, shared by the desktop booth and the phone/tablet booth.
   After the last photo, guests see every shot, tap the ones they want to retake, and carry on.
   PBCheck.open({ root, shots, aspects, seconds, onActivity }) resolves with:
     []          keep them all (also when the timer runs out, so an unattended booth never stalls)
     [i, j, ...] indexes to retake
     'stop'      guest pressed Stop */
(function () {
  'use strict';
  let current = null;
  function thumb(src, aspect) {
    const w = 420, h = Math.round(w / (aspect || src.width / src.height));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const iw = src.width, ih = src.height, s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
    x.drawImage(src, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h); return c;
  }
  function open(o) {
    close();
    return new Promise((resolve) => {
      const n = o.shots.length, pick = new Set(), total = Math.max(10, o.seconds || 30) * 1000;
      const el = document.createElement('div'); el.className = 'pb-check';
      el.innerHTML = `<div class="pb-check-card paper">
        <h1 class="marker">Check your photos</h1>
        <p class="sub">${n > 1 ? 'Tap any photo you want to retake.' : 'Happy with it? Tap the photo to retake it.'}</p>
        <div class="pb-check-grid"></div>
        <div class="pb-check-btns"><button class="pill cream pb-check-retake" disabled>Retake</button><button class="pill accent pb-check-ok">Looks good!</button></div>
        <div class="timer"><div class="pb-check-bar"></div></div></div>`;
      const grid = el.querySelector('.pb-check-grid'), btnRe = el.querySelector('.pb-check-retake'), btnOk = el.querySelector('.pb-check-ok'), bar = el.querySelector('.pb-check-bar');
      grid.style.setProperty('--cols', n <= 1 ? 1 : n === 2 || n === 4 ? 2 : 3);
      grid.style.setProperty('--lcols', n <= 4 ? n : Math.ceil(n / 2)); // wide screens: one row
      let last = Date.now();
      const touch = () => { last = Date.now(); if (o.onActivity) o.onActivity(); };
      const sync = () => {
        btnRe.disabled = !pick.size;
        btnRe.textContent = pick.size ? `Retake ${pick.size > 1 ? pick.size + ' photos' : 'photo ' + ([...pick][0] + 1)}` : 'Retake';
        btnOk.textContent = pick.size ? 'Keep all' : 'Looks good!';
        [...grid.children].forEach((b, i) => { b.classList.toggle('on', pick.has(i)); b.setAttribute('aria-pressed', pick.has(i)); });
      };
      o.shots.forEach((s, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'pb-check-shot';
        b.appendChild(thumb(s, o.aspects && o.aspects[i]));
        const tag = document.createElement('span'); tag.className = 'pb-check-num'; tag.textContent = i + 1; b.appendChild(tag);
        const re = document.createElement('span'); re.className = 'pb-check-tag'; re.textContent = '↻ Retake'; b.appendChild(re);
        b.onclick = () => { touch(); pick.has(i) ? pick.delete(i) : pick.add(i); sync(); };
        grid.appendChild(b);
      });
      const finish = (v) => { if (!current || current.el !== el) return; close(); resolve(v); };
      btnRe.onclick = () => finish([...pick].sort((a, b) => a - b));
      btnOk.onclick = () => finish([]);
      el.addEventListener('pointerdown', touch);
      const t = setInterval(() => { const left = total - (Date.now() - last); bar.style.width = Math.max(0, left / total * 100) + '%'; if (left <= 0) finish([]); }, 150);
      current = { el, t, finish, toggle: (i) => { if (i >= 0 && i < n) { touch(); pick.has(i) ? pick.delete(i) : pick.add(i); sync(); } } };
      (o.root || document.body).appendChild(el); sync();
    });
  }
  function close() { if (!current) return; clearInterval(current.t); current.el.remove(); current = null; }
  // Keyboard / remote: toggle photo i, retake the picked ones, keep all, or stop.
  const act = (a, i) => { if (!current) return false;
    if (a === 'toggle') current.toggle(i);
    else if (a === 'retake') current.el.querySelector('.pb-check-retake').click();
    else if (a === 'ok') current.finish([]);
    else if (a === 'stop') current.finish('stop');
    return true; };
  window.PBCheck = { open, close, act, isOpen: () => !!current };
})();

/* Print guide over the live camera view: a frame around the part of the picture that will be printed in the current photo spot
   (each photo is cropped to fill its spot), with the rest dimmed. PBGuide.show(getSource, aspect, label) / PBGuide.hide(). */
(function () {
  'use strict';
  let el = null, timer = null, src = null, aspect = 0, shown = null;
  function place() {
    const v = src && src(); if (!v || !el) return;
    const sw = v.videoWidth || v.width, sh = v.videoHeight || v.height, par = v.parentNode;
    if (!sw || !sh || !aspect || v.classList.contains('hidden') || !v.offsetWidth) { el.style.display = 'none'; return; }
    if (el.parentNode !== par) par.insertBefore(el, v.nextSibling);
    const r = v.getBoundingClientRect(), pr = par === document.body ? { left: 0, top: 0 } : par.getBoundingClientRect();
    if (!v.classList.contains('pb-fit')) { if (shown && shown !== v) shown.classList.remove('pb-fit'); v.classList.add('pb-fit'); shown = v; } // show the whole camera picture
    const k = Math.min(r.width / sw, r.height / sh), ox = r.left + (r.width - sw * k) / 2, oy = r.top + (r.height - sh * k) / 2; // object-fit: contain
    let cw = sw, ch = sw / aspect; if (ch > sh) { ch = sh; cw = sh * aspect; } // the crop drawCover makes
    let L = ox + (sw - cw) / 2 * k, T = oy + (sh - ch) / 2 * k, R = L + cw * k, B = T + ch * k;
    L = Math.max(L, r.left); T = Math.max(T, r.top); R = Math.min(R, r.right); B = Math.min(B, r.bottom);
    const all = Math.abs(cw - sw) < 2 && Math.abs(ch - sh) < 2; // the photo spot has the camera's shape: nothing is cut off
    el.style.display = all ? 'none' : '';
    Object.assign(el.style, { left: (L - pr.left) + 'px', top: (T - pr.top) + 'px', width: (R - L) + 'px', height: (B - T) + 'px' });
  }
  function show(getSource, a, label) {
    src = getSource; aspect = a || 0;
    if (!el) { el = document.createElement('div'); el.className = 'pb-guide'; el.innerHTML = '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span></span>'; }
    el.querySelector('span').textContent = label || 'Inside the lines gets printed';
    place(); if (!timer) timer = setInterval(place, 300);
  }
  function hide() { clearInterval(timer); timer = null; if (el) el.remove(); if (shown) shown.classList.remove('pb-fit'); shown = null; }
  window.PBGuide = { show, hide };
})();
