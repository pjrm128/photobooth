/* Stand-alone photo decorating on any phone or tablet.
   #src=<image or server data URL>  opens a guest's booth photo; otherwise the guest picks one from the camera roll.
   #t=<theme> #a=<accent> #e=<event name> set the look and the ready-made captions. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const hp = new URLSearchParams(location.hash.slice(1));
const theme = hp.get('t') || localStorage.getItem('pb-edit-theme') || 'scrapbook';
const accent = hp.get('a') ? '#' + hp.get('a').replace('#', '') : PBWeb.THEME_ACCENTS[theme];
const event = hp.get('e') || '';
PBWeb.applyTheme(theme, accent);
const date = new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
const captions = ['Best night ever!', event ? `Cheers to ${event}!` : 'Cheers!', 'Squad goals', 'Making memories', date];
const stickers = window.PB_STICKERS || [];
let photo = null, spec = null, editor = null, out = null;

function show(id) { ['pick', 'loading', 'editor', 'done'].forEach((s) => $(s).classList.toggle('hidden', s !== id)); }
function base(filter) {
  const c = PBWeb.toCanvas(photo, 1400);
  if (filter && filter !== 'frame' && filter !== 'none') { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const x = d.getContext('2d'); x.filter = PBWeb.FILTER_CSS[filter]; x.drawImage(c, 0, 0); return d.toDataURL('image/jpeg', 0.88); }
  return c.toDataURL('image/jpeg', 0.88);
}
function thumb() {
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const w = photo.naturalWidth, h = photo.naturalHeight, s = Math.min(w, h);
  c.getContext('2d').drawImage(photo, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 160, 160); return c.toDataURL('image/jpeg', 0.8);
}
function openEditor() {
  if (!editor) editor = new PBEdit.Editor($('edRoot'));
  const [font, fontWeight] = PBWeb.CAPTION_FONT[theme] || PBWeb.CAPTION_FONT.scrapbook;
  editor.open({ w: photo.naturalWidth, h: photo.naturalHeight, base: base(spec && spec.filter), thumb: thumb(), accent, font, fontWeight,
    tools: { filters: true, stickers: true, caption: true, draw: true }, stickers, captions, spec,
    onChange: (s) => { spec = s; }, onFilter: (id) => editor.setBase(base(id)), onDone: (s) => { spec = s; finish(); } });
  show('editor');
}
async function finish() {
  show('loading'); $('loadMsg').textContent = 'Putting it together';
  const c = PBWeb.toCanvas(photo, 3000);
  if (spec.filter && PBWeb.FILTER_CSS[spec.filter]) { const x = c.getContext('2d'); const copy = PBWeb.toCanvas(c); x.filter = PBWeb.FILTER_CSS[spec.filter]; x.drawImage(copy, 0, 0); x.filter = 'none'; }
  await PBWeb.drawSpec(c, spec, stickers, theme, accent);
  out = c; $('outImg').src = c.toDataURL('image/jpeg', 0.9);
  $('doneMsg').textContent = 'Tap Save to keep it on your phone.';
  show('done');
}
async function useSrc(src) {
  show('loading');
  try {
    let url = src;
    if (/[?&]d=/.test(src)) { // photobooth server: returns the photo as base64
      const r = await (await fetch(src)).json();
      if (!r.ok) throw new Error(r.error || 'Photo not found');
      url = 'data:image/jpeg;base64,' + r.data;
    }
    photo = await PBWeb.loadImage(url); spec = null; openEditor();
  } catch (e) { show('pick'); $('pickErr').textContent = (e.message || 'Could not open the photo') + '. You can pick one from your phone instead.'; }
}
async function useFile(file) {
  if (!file) return;
  show('loading');
  try { photo = await PBWeb.loadImage(await PBWeb.readFile(file)); spec = null; openEditor(); }
  catch (e) { show('pick'); $('pickErr').textContent = 'That photo could not be opened. Try a JPEG or PNG.'; }
}
$('choose').onclick = () => $('fileIn').click();
$('snap').onclick = () => $('camIn').click();
$('fileIn').onchange = (e) => { useFile(e.target.files[0]); e.target.value = ''; };
$('camIn').onchange = (e) => { useFile(e.target.files[0]); e.target.value = ''; };
$('save').onclick = async () => { const r = await PBWeb.saveImage(out, `photobooth-${PBWeb.stamp()}.jpg`); if (r !== 'cancelled') $('doneMsg').textContent = r === 'shared' ? 'Done ✓' : 'Saved to your downloads ✓'; };
$('again').onclick = openEditor;
$('another').onclick = () => { photo = null; spec = null; history.replaceState(null, '', location.pathname + (theme !== 'scrapbook' ? '#t=' + theme : '')); show('pick'); };
if (hp.get('src')) useSrc(hp.get('src')); else show('pick');
})();
