// PDF editor. Lives in its own shadow tree so that several PDFs can be open at once.
import { el, icon, toast, touch, pickFile, fileBytes, form, unb64, ribbon } from './ui.js';
import { pickSignature } from './sign.js';
let E; const engine = () => import('./engine.js').then(async m => { await m.load(); return E = m; });
const CSS = `:host{display:flex;flex-direction:column;container-type:inline-size;height:100%;width:100%;--blue:var(--kf)}*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}button,input,select,textarea{font:inherit;color:inherit}button{min-height:44px;border:0;border-radius:8px;background:var(--pale);padding:0 14px;cursor:pointer;font-weight:550}button:disabled{opacity:.35}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #ffb300;outline-offset:1px}svg.i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block;flex:none}main{flex:1;overflow:auto;position:relative;overscroll-behavior:contain;background:var(--desk);min-height:0}
#tools{display:flex;gap:4px;padding:6px 10px;border-bottom:1px solid var(--line);flex:none;justify-content:center}
#tools button{display:flex;align-items:center;gap:7px;background:none;padding:0 12px;font-size:15px}
#tools button:hover{background:var(--pale)}#tools button.on{background:var(--blue);color:#fff}
#more{display:none!important}
#panel{min-height:61px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:8px 12px;background:var(--pale);border-bottom:1px solid var(--line);flex:none}
#panel textarea{flex:1 1 260px;max-width:620px;min-height:44px;max-height:120px;resize:none;border:2px solid var(--act);border-radius:8px;background:var(--bg);padding:8px 10px;line-height:1.5;field-sizing:content}
#panel select,#panel button{background:var(--bg);border:1px solid var(--line);border-radius:8px;min-height:44px}
#panel select{padding:0 8px;max-width:150px}#panel button{padding:0 12px;display:flex;align-items:center;gap:6px}#panel button.on{background:var(--blue);color:#fff}
#panel .del{color:var(--red)}#panel .row{display:flex;gap:6px;align-items:center}#panel .size{min-width:42px;text-align:center;font-variant-numeric:tabular-nums}
.sw{width:34px;min-height:34px!important;padding:0!important;border-radius:50%!important;border:2px solid var(--bg)!important;box-shadow:0 0 0 1px var(--line)}
.sw.on{box-shadow:0 0 0 3px var(--act)}
#panel input[type=color]{width:38px;height:38px;border:0;padding:0;background:none;cursor:pointer}
#hint{font-size:15px;color:var(--mut)}
@container(max-width:1480px){#tools{gap:0}#tools .asw button{flex-direction:row!important}#tools button{flex-direction:column;gap:1px;justify-content:center;font-size:13px;padding:5px 9px;min-height:54px;white-space:nowrap;flex:0 1 auto}}
@container(max-width:760px){
#tools{order:9;border:0;border-top:1px solid var(--line);display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:4px 6px calc(4px + env(safe-area-inset-bottom,0px));gap:2px}
#tools button{flex-direction:column;gap:2px;font-size:13px;padding:6px 0;justify-content:center;min-height:54px}
#more{display:flex!important}#tools:not(.open) .x{display:none}
#panel button{padding:0 10px;font-size:15px}#panel{padding:8px;justify-content:flex-start}}
#tools .asw{display:flex;flex:none}#tools .asw button{min-height:38px}@container(max-width:1120px){#tools .asw{display:none}}#tools .gap{width:1px;background:var(--line);margin:6px 4px}#tools .sm{padding:0 9px}#tools #file{background:var(--kf);color:#fff;padding:0 14px}
@container(max-width:760px){#tools .sm{grid-row:1;display:none}#tools .gap{display:none}#tools{position:relative}#tools #file,#tools #undo,#tools #redo{display:flex}#tools{grid-template-columns:repeat(8,minmax(0,1fr))!important}#tools #file{font-size:13px;padding:0}}
#pages{padding:14px 12px 40px;width:max-content;min-width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;transform-origin:0 0}
.pg{position:relative;background:#fff;box-shadow:0 2px 14px #0a154033;touch-action:pan-x pan-y}
.pg canvas{position:absolute;inset:0;width:100%;height:100%}
.pg.draw{touch-action:none;cursor:crosshair}
.bar{display:flex;align-items:center;gap:2px;font-size:14px;color:var(--mut);margin-bottom:12px}
.bar button{background:none;color:var(--ink);padding:0 11px}.bar button:hover{background:var(--bg)}
#box{position:absolute;border:2px solid #1240e0;background:#1240e012;cursor:move;touch-action:none;border-radius:2px;z-index:3}
#box i{position:absolute;right:-22px;bottom:-22px;width:44px;height:44px;cursor:nwse-resize;touch-action:none}
#box i::after{content:"";position:absolute;inset:13px;border-radius:50%;background:#1240e0;border:2px solid #fff;box-shadow:0 1px 4px #0006}
.blackout{position:absolute;background:#000c;border:2px solid #c4210f;padding:0;min-height:0;border-radius:0;z-index:3}.fnd{position:absolute;background:#ffd34d77;border-bottom:2px solid #e0a400;pointer-events:none;z-index:2}.fnd.now{background:#ff8a3d88}#fb{position:absolute;right:16px;top:8px;z-index:9;display:flex;gap:4px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:5px;box-shadow:0 4px 16px #0003;max-width:calc(100% - 32px)}#fb input{height:38px;border:1px solid var(--line);border-radius:6px;padding:0 10px;background:var(--bg);color:inherit;min-width:0;width:190px;font-size:16px}#fb span{font-size:13px;color:var(--mut);min-width:56px;text-align:center}#fb button{min-width:38px;min-height:38px;display:grid;place-items:center;background:none}#main{position:relative}
#row{flex:1;display:flex;min-height:0;position:relative}#side{width:210px;flex:none;border-right:1px solid var(--line);background:var(--bg);display:flex;flex-direction:column;min-height:0}#side .st{display:flex;gap:2px;padding:6px;border-bottom:1px solid var(--line)}#side .st button{min-height:36px;padding:0 9px;background:none;font-size:14px}#side .st button.on{background:var(--pale);font-weight:700}#side .sl{overflow:auto;flex:1;padding:8px;display:flex;flex-direction:column;gap:6px}#side .sl>button{flex:none;background:none;text-align:start;min-height:36px;padding:6px 8px;font-weight:450;font-size:14.5px;line-height:1.35;display:block;width:100%}#side .sl>button:hover{background:var(--pale)}#side .sl>button.th{display:grid;justify-items:center;gap:4px;font-size:13px}#side .sl>button.th canvas{max-width:130px;max-height:170px;background:#fff;box-shadow:0 1px 5px #0004}#side .sl>button.th.on canvas{outline:3px solid var(--act)}#side p{font-size:14.5px;color:var(--mut);margin:4px}#side .sl small{display:block;color:var(--mut);font-size:13px}@container(max-width:760px){#side{position:absolute;inset:0 auto 0 0;z-index:8;width:min(270px,82%);box-shadow:4px 0 18px #0004}}
.nt{position:absolute;width:26px;height:26px;min-height:0;padding:0;background:none;z-index:2}.nt:hover{background:#ffd34d55}.lk{position:absolute;border:1.5px dashed #1240e088;z-index:1;pointer-events:none}.pw{display:flex;flex-direction:column;align-items:center;gap:8px}#pages.two{display:grid!important;grid-template-columns:auto auto;justify-content:center;align-items:start;gap:8px 16px}.night .pg canvas{filter:invert(.92) hue-rotate(180deg)}.night .pg{background:#1c1c1c}.nobar .bar{display:none}.nobar #pages{gap:16px}
@container(min-width:761px){#tools{display:none}#panel{min-height:54px;padding:5px 12px;background:var(--bg)}#panel select,#panel button{min-height:38px}#panel textarea{min-height:38px;padding:5px 10px}}@container(max-width:760px){#tools{grid-template-columns:repeat(5,minmax(0,1fr))!important}}
#live{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2}
`;
const MARK = `<nav id="tools" aria-label="Tools"></nav><section id="panel" aria-label="Options"></section><div id="row"><aside id="side" hidden></aside><main id="main" class="doc"><div id="pages"></div></main></div>`;

export async function mount(host) {
const shade = host.root.attachShadow ? host.root.appendChild(el('div', { className: 'pdfhost', style: { flex: 1, minHeight: 0 } })).attachShadow({ mode: 'open' }) : null; shade.innerHTML = '<style>' + CSS + '</style>' + MARK;
const $ = id => shade.getElementById(id);
let doc, bytes, pwd = '', hist = [], hi = 0, tool = 'edit', sel = null, zoom = 1, els = [], pen = { draw: '#1240e0', hi: '#ffe14d', box: '#c4210f', line: '#c4210f', arrow: '#c4210f', oval: '#c4210f', under: '#c4210f', strike: '#c4210f' }, width = { draw: 2.5, box: 2, line: 2, arrow: 2.5, oval: 2, under: 1.6, strike: 1.6 }, black = [];
setTimeout(() => doc && !sel && panel(), 900);
async function open(b) {
  await engine(); let d, p = '', t = 'This PDF has a password';
  while (!d) try { d = new E.Doc(b, p); } catch (e) { if (e.code !== 4) throw e; const r = await form(t, [{ id: 'p', l: 'Password', type: 'password' }], 'Open'); if (!r) throw Object.assign(new Error('cancel'), { code: 'cancel' }); p = r.p; t = 'That password did not work'; }
  doc = d; bytes = b; pwd = p; hist = [b]; hi = 0; build(); setTool('edit'); buttons();
}
const keep = () => host.changed();

// ---------- pages on screen ----------
let two = false; const fit = () => Math.min(1.6, (Math.min($('main').clientWidth, two ? 1900 : 1100) - 24 - (two ? 16 : 0)) / Math.max(...doc.pages.map(p => p.W)) / (two ? 2 : 1));
let io;
function build() {
  io?.disconnect(); const top = $('main').scrollTop, z = fit() * zoom;
  io = new IntersectionObserver(l => l.forEach(x => { const o = els[x.target.dataset.i]; if (!o || o.pg !== x.target) return; o.near = x.isIntersecting; if (o.near) paint(o.i); else { o.cv.width = 0; if (sel?.i !== o.i && doc?.pages[o.i]?.h) doc.unload(o.i); } }), { root: $('main'), rootMargin: '500px' });
  els = doc.pages.map(p => {
    const cv = el('canvas'), pg = el('div', { className: 'pg' }, cv), b = (ic, t, f, off) => { const x = el('button', { title: t, ariaLabel: t, onclick: f, disabled: !!off }, icon(ic)); return x; };
    pg.dataset.i = p.i; pg.style.width = p.W * z + 'px'; pg.style.height = p.H * z + 'px'; pointer(pg, p.i);
    return { i: p.i, pg, cv, bar: el('div', { className: 'bar' }, el('span', { textContent: `Page ${p.i + 1} of ${doc.n}` }), b('rot', 'Turn page', () => pageOp('rot', p.i)), b('up', 'Move page up', () => pageOp('move', p.i, p.i - 1), !p.i), b('down', 'Move page down', () => pageOp('move', p.i, p.i + 1), p.i === doc.n - 1), b('plus', 'Add blank page after this', () => pageOp('add', p.i)), b('join', 'Add pages from another PDF', () => { addPages(); }), b('del', 'Delete page', () => pageOp('del', p.i), doc.n < 2)) };
  });
  $('pages').replaceChildren(...els.map(o => el('div', { className: 'pw' }, o.pg, o.bar))); side?.(); els.forEach(o => io.observe(o.pg)); $('main').scrollTop = top;
}
let cost = 20;
function paint(i) {
  const o = els[i]; if (!o || !doc || !$('main').clientWidth) return; const t = performance.now(), p = doc.pages[i], r = Math.min(devicePixelRatio || 1, 3) * fit() * zoom, k = Math.min(r, Math.sqrt((touch ? 6e6 : 14e6) / (p.W * p.H))), w = Math.round(p.W * k), h = Math.round(p.H * k);
  const img = doc.render(i, w, h); o.cv.width = w; o.cv.height = h; o.cv.getContext('2d').putImageData(img, 0, 0); cost = performance.now() - t; pins(i);
}
let side = null, showLinks = false;
function pins(i) { const o = els[i], s = scale(); o.pg.querySelectorAll('.nt,.lk').forEach(x => x.remove()); for (const a of doc.annots(i)) { if (!a.q) continue; if (a.st === 1) { const b = el('button', { className: 'nt', title: a.text || 'Note', ariaLabel: 'Note: ' + a.text, onclick: e => { e.stopPropagation(); more3('editNote', i, a); } }); b.style.cssText = `left:${a.q.x * s}px;top:${a.q.y * s}px;width:${Math.max(20, a.q.w * s)}px;height:${Math.max(20, a.q.h * s)}px`; o.pg.append(b); } else if (a.st === 2 && (showLinks || tool === 'linkt')) { const d = el('div', { className: 'lk' }); d.style.cssText = `left:${a.q.x * s}px;top:${a.q.y * s}px;width:${a.q.w * s}px;height:${a.q.h * s}px`; o.pg.append(d); } } }
let raf = 0; const repaint = i => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { paint(i); frame(); }); };
const scale = () => fit() * zoom;
function setZoom(z) { const m = $('main'), fx = (m.scrollLeft + m.clientWidth / 2) / m.scrollWidth, fy = (m.scrollTop + m.clientHeight / 2) / m.scrollHeight; zoom = Math.max(.5, Math.min(5, z)); const s = scale(); els.forEach(o => { const p = doc.pages[o.i]; o.pg.style.width = p.W * s + 'px'; o.pg.style.height = p.H * s + 'px'; if (o.near) paint(o.i); else o.pg.querySelectorAll('.nt,.lk').forEach(x => x.remove()); }); m.scrollLeft = fx * m.scrollWidth - m.clientWidth / 2; m.scrollTop = fy * m.scrollHeight - m.clientHeight / 2; frame(); }
let pinch = 0, pz = 1; const dist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
$('main').addEventListener('touchstart', e => { if (doc && e.touches.length === 2) { pinch = dist(e); pz = 1; } }, { passive: true });
$('main').addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); pz = dist(e) / pinch; $('pages').style.transform = `scale(${pz})`; } }, { passive: false });
$('main').addEventListener('touchend', e => { if (pinch && e.touches.length < 2) { pinch = 0; $('pages').style.transform = ''; setZoom(zoom * pz); } });
$('main').addEventListener('wheel', e => { if (doc && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY / 300)); } }, { passive: false });
let rw = 0;
const current = () => { const m = $('main').getBoundingClientRect(), y = m.top + m.height / 2; let best = 0, d = 1e9; els.forEach(o => { const r = o.pg.getBoundingClientRect(), q = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (q < d) { d = q; best = o.i; } }); return best; };
const middle = i => { const m = $('main').getBoundingClientRect(), r = els[i].pg.getBoundingClientRect(), p = doc.pages[i], s = scale(), c = (a, b, lo, hi) => (Math.max(a, lo) + Math.min(b, hi)) / 2; return [(c(m.left, m.right, r.left, r.right) - r.left) / s, Math.min(p.H - 20, Math.max(20, (c(m.top, m.bottom, r.top, r.bottom) - r.top) / s))]; };

// ---------- undo, saving ----------
let pend = 0, stale = false;
const changed = () => { stale = true; clearTimeout(pend); pend = setTimeout(commit, 700); buttons(); };
function commit() {
  clearTimeout(pend); if (!stale || !doc) return; stale = false; bytes = doc.bytes(); hist.length = hi + 1; hist.push(bytes); hi++;
  let sum = hist.reduce((a, b) => a + b.length, 0); while (hist.length > 2 && (sum > 15e7 || hist.length > 60)) { sum -= hist.shift().length; hi--; }
  keep(); buttons();
}
function buttons() { bar?.refresh(); }
function reload(b) { const solid = doc.solid; sel = null; doc.close(); bytes = b; doc = new E.Doc(b, pwd); doc.solid = solid; }
function step(d) { select(null); commit(); if (!hist[hi + d]) return; hi += d; const n = doc.n; reload(hist[hi]); if (doc.n !== n || doc.pages.some((p, i) => Math.abs(p.W * scale() - parseFloat(els[i].pg.style.width)) > 2)) build(); else els.forEach(o => o.near && paint(o.i)); keep(); buttons(); }
function pageOp(op, i, arg) { select(null); commit(); try { doc.pageOp(op, i, arg); } catch { return toast('Those pages could not be added.'); } const b = doc.bytes(); hist.length = hi + 1; hist.push(b); hi++; reload(b); build(); keep(); buttons(); if (op === 'move') els[arg].pg.scrollIntoView({ block: 'center' }); if (op === 'del') toast('Page deleted. Undo brings it back.'); }
async function addPages(at) { if (at !== undefined) { const f = await pickFile('.pdf'); if (f) { const n = doc.n; pageOp('join', 0, { b: await fileBytes(f), at: at + 1 }); if (doc.n > n) { toast(`${doc.n - n} page${doc.n - n > 1 ? 's' : ''} added after page ${at + 1}.`); els[at + 1].pg.scrollIntoView({ block: 'start' }); } } return; } const f = await pickFile('.pdf'); if (f) { const n = doc.n; pageOp('join', 0, await fileBytes(f)); if (doc.n > n) toast(`${doc.n - n} page${doc.n - n > 1 ? 's' : ''} added at the end.`); } }
// ---------- tools ----------
const TOOLS = [['edit', 'Edit', 'edit'], ['text', 'Text', 'text'], ['sign', 'Sign', 'sign'], ['draw', 'Draw', 'draw'], ['hi', 'Highlight', 'hi'], ['scan', 'Scan', 'scan', 1], ['photo', 'Picture', 'photo', 1], ['check', 'Check', 'check', 1], ['x', 'Cross', 'x', 1], ['box', 'Box', 'box', 1], ['line', 'Line', 'line', 1], ['arrow', 'Arrow', 'right', 1], ['oval', 'Circle', 'pie', 1], ['under', 'Underline', 'under', 1], ['strike', 'Cross out', 'strike', 1], ['cover', 'Cover up', 'cover', 1]];
$('tools').append(...TOOLS.slice(0, 5).map(mk));
function mk([id, label, ic, x]) { const b = el('button', { onclick: () => useTool(id), className: x ? 'x' : '' }, icon(ic), label); b.dataset.t = id; return b; }
const HINT = { text: 'Tap where the new text should go.', draw: 'Draw on the page with a finger, pen or mouse.', hi: 'Drag across what you want to highlight.', check: 'Tap where the check mark should go.', x: 'Tap where the cross should go.', box: 'Drag to draw a box.', line: 'Drag to draw a line.', arrow: 'Drag from the tail of the arrow to its point.', oval: 'Drag to draw a circle or oval.', under: 'Drag along the words to underline.', strike: 'Drag along the words to cross out.', ftext: 'Drag where people should type. Each box becomes a field they can fill in.', fdrop: 'Drag where the drop-down list should go.', fcheck: 'Tap where the tick box should go.', fsign: 'Drag where people should sign.', linkt: 'Drag over the words or picture that should open a web page.', note: 'Tap where the note should go.', dot: 'Tap where the dot should go.', measure: 'Drag from one point to another to see how far apart they are.', redact: 'Drag over what must disappear. It is removed from the file for good, not only covered. You can mark several places.', cover: 'Drag over an area to paint it over. What is under it stays in the file; to remove it for good, tap it with Edit and delete it.' };
const TAP = ['edit', 'text', 'check', 'x', 'dot', 'note', 'fcheck'];
function useTool(t) { if (t === 'sign') return openSign(); if (t === 'photo') return choose(); if (t === 'scan') return scanIn(); setTool(t); }
function setTool(t) { if (tool === 'redact' && t !== 'redact' && black.length) { black = []; shade.querySelectorAll('.blackout').forEach(x => x.remove()); } const links = tool === 'linkt' || t === 'linkt'; select(null); tool = t; bar?.refresh(); if (links) els.forEach(o => o.near && pins(o.i)); for (const b of $('tools').querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === t); els.forEach(o => o.pg.classList.toggle('draw', !TAP.includes(t))); panel(); }

// ---------- selecting ----------
function select(s) {
  if (sel?.edit) { const e = sel.edit, i = sel.i; if (e.isNew && !e.style.text.trim()) { doc.remove(i, { objs: e.objs }); } doc.endText(e); }
  const was = sel; sel = s; if (was && !s) commit(); frame(); panel();
}
function frame() {
  $('box')?.remove(); if (!sel || !doc) return; const q = sel.kind === 'text' && !sel.objs.length ? sel.spot : doc.box(sel.i, sel); if (!q) return;
  const s = scale(), b = el('div', { id: 'box' }); b.style.cssText = `left:${q.x * s - 5}px;top:${q.y * s - 5}px;width:${q.w * s + 10}px;height:${q.h * s + 10}px`; if (sel.kind !== 'field' && sel.objs.length + (sel.kind === 'annot')) { b.append(el('i')); } grab(b); els[sel.i].pg.append(b);
}
function pick(i, x, y) {
  let it; try { it = doc.hit(i, x, y, touch ? 9 : 5); } catch (e) { if (!e.solid) throw e; const s = doc.solid; s.add(e.solid); reload(bytes); it = doc.hit(i, x, y, touch ? 9 : 5); }
  if (!it) return null; const s = { ...it, i, objs: [...it.objs] }; if (it.kind === 'text') { s.edit = doc.editText(i, it); if (s.edit.hidden) tint(i, s); } return s;
}
function tint(i, s) { // a word from a scan: take the paper and ink colors from the picture
  const c = els[i].cv, k = c.width / doc.pages[i].W, q = doc.box(i, s), x = Math.max(0, Math.floor(q.x * k) - 3), y = Math.max(0, Math.floor(q.y * k) - 3), w = Math.max(2, Math.min(c.width - x, Math.ceil(q.w * k) + 6)), h = Math.max(2, Math.min(c.height - y, Math.ceil(q.h * k) + 6)), d = c.getContext('2d').getImageData(x, y, w, h).data, l = []; for (let n = 0; n < d.length; n += 4) l.push([d[n] + d[n+1] + d[n+2], n]); l.sort((a, b) => a[0] - b[0]); const at = f => { const n = l[Math.floor(l.length * f)][1]; return [d[n], d[n+1], d[n+2]]; }; s.edit.paper = at(.85); s.edit.style.col = [...at(.03), 255];
}
const reveal = () => { if (sel?.edit?.hidden) { doc.applyText(sel.edit); sel.objs = sel.edit.objs; } };
async function readPages() { // finds the words in scanned pages that have none yet
  const { readWords } = await import('./scan.js'), todo = []; select(null); commit(); for (let i = 0; i < doc.n; i++) { const had = doc.pages[i].h; if (!doc.items(i).some(t => t.kind === 'text') && doc.items(i).some(t => t.kind === 'image')) todo.push(i); if (!had) doc.unload(i); } if (!todo.length) return toast('These pages already have text you can edit.'); let n = 0;
  try { for (const i of todo) { const p = doc.pages[i], k = 2000 / Math.max(p.W, p.H), img = doc.render(i, Math.round(p.W * k), Math.round(p.H * k)), c = el('canvas', { width: img.width, height: img.height }); c.getContext('2d').putImageData(img, 0, 0); const l = await readWords(c, t => toast(todo.length > 1 ? `${t.replace('…', '')}, ${++n} of ${todo.length}…` : t, 120000)); if (!doc) return; doc.page(i); doc.addHidden(i, l, 1 / k); } stale = true; commit(); panel(); toast('Done. Tap any line of text to change it.'); } catch (e) { console.warn(e); toast(navigator.onLine ? 'The text could not be read.' : 'The text reader is not on this device yet. Connect once and try again.'); }
}
async function scanIn() { const r = await (await import('./scan.js')).scan({ single: true }); if (r) { const n = doc.n; pageOp('join', 0, r[0].bytes); els[n]?.pg.scrollIntoView({ block: 'start' }); } }
function grab(b) {
  b.onpointerdown = e => { if (sel.kind === 'field') return; e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); drag(b, e, e.target.tagName === 'I'); };
}
function drag(target, e0, resize) {
  const s = scale(), i = sel.i, q0 = doc.box(i, sel) || sel.spot, live = cost < 45; let px = e0.clientX, py = e0.clientY, moved = false, k0 = 1, acc = [1, 0, 0, 1, 0, 0];
  const mv = e => {
    if (!moved && Math.hypot(e.clientX - e0.clientX, e.clientY - e0.clientY) < 4) return; if (!moved) reveal(); moved = true; let t;
    if (resize) { const free = sel.kind === 'path' || sel.kind === 'annot', r = els[i].pg.getBoundingClientRect(), x = (e.clientX - r.left) / s - q0.x, y = (e.clientY - r.top) / s - q0.y; let kx = Math.max(.05, x / (q0.w || 1)), ky = Math.max(.05, y / (q0.h || 1)); if (!free) kx = ky = Math.max(6 / Math.max(q0.w, q0.h), (kx * q0.w + ky * q0.h) / (q0.w + q0.h)); else { if (q0.w < 3) kx = 1; if (q0.h < 3) ky = 1; }
      const want = [kx, 0, 0, ky, q0.x * (1 - kx), q0.y * (1 - ky)]; t = E.mul(E.inv(acc), want); acc = want; }
    else { t = [1, 0, 0, 1, (e.clientX - px) / s, (e.clientY - py) / s]; px = e.clientX; py = e.clientY; acc = E.mul(acc, t); }
    if (live) { doc.move(i, sel, t); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { paint(i); place(); }); } else place();
  };
  const place = () => { const b = $('box'); if (!b) return; const a = E.at(acc, q0.x, q0.y), c = E.at(acc, q0.x + q0.w, q0.y + q0.h); b.style.left = a[0] * s - 5 + 'px'; b.style.top = a[1] * s - 5 + 'px'; b.style.width = (c[0] - a[0]) * s + 10 + 'px'; b.style.height = (c[1] - a[1]) * s + 10 + 'px'; };
  const up = () => { target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up);
    if (!moved) { $('words')?.focus(); return; } if (!live) doc.move(i, sel, acc); if (sel.edit) { if (resize) { sel.edit.style.size *= acc[3]; } sel.edit.r = Infinity; } cancelAnimationFrame(raf); paint(i); changed(); panel(); frame(); };
  target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
}

// ---------- pointer on a page ----------
function pointer(pg, i) {
  const pos = e => { const r = pg.getBoundingClientRect(), s = scale(); return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; };
  let down = null;
  pg.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('#box')) return; const [x, y] = pos(e);
    if (pg.classList.contains('draw')) { if (!e.isPrimary) return; e.preventDefault(); pg.setPointerCapture(e.pointerId); return ink(pg, i, e, pos); }
    down = [e.clientX, e.clientY];
    if (tool === 'edit' && e.pointerType === 'mouse') { const s = pick(i, x, y); select(s); down = null; if (s && s.kind !== 'field') { pg.setPointerCapture(e.pointerId); drag(pg, e, false); } else if (s) useField(s); }
  });
  pg.addEventListener('click', e => { // click, not pointerup: on touch screens the options bar must not appear under the finger mid-tap
    if (!down || e.target.closest('#box') || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9) return; down = null; const [x, y] = pos(e);
    if (tool === 'edit') { const s = pick(i, x, y); select(s); if (s?.kind === 'field') useField(s); }
    else if (tool === 'text') startText(i, x, y);
    else if (tool === 'note') more3('addNote', i, x, y); else if (tool === 'fcheck') more3('field', 'fcheck', i, { x: x - 7, y: y - 7, w: 14, h: 14 }); else if (tool === 'dot') { doc.addPath(i, [Array.from({ length: 33 }, (_, k) => [x + 4 * Math.cos(k / 16 * Math.PI), y + 4 * Math.sin(k / 16 * Math.PI)])], { fill: [16, 19, 28], close: 1 }); paint(i); changed(); }
    else if (tool === 'check' || tool === 'x') { const r = 8, o = doc.addPath(i, tool === 'x' ? [[[x - r, y - r], [x + r, y + r]], [[x + r, y - r], [x - r, y + r]]] : [[[x - r, y], [x - r * .25, y + r * .8], [x + r, y - r * .8]]], { stroke: [16, 19, 28], width: 2.4 }); paint(i); changed(); setTool('edit'); select({ ...o, i }); }
  });
}
function startText(i, x, y, text = '') {
  setTool('edit'); const edit = doc.newText(i, x, y + 5); edit.style.text = text; if (text) doc.applyText(edit); select({ kind: 'text', i, objs: edit.objs, edit, spot: { x, y: y - 9, w: 60, h: 18 } }); if (text) { paint(i); frame(); changed(); } else $('words')?.focus();
}
function shape(t, a, b, i) { // the lines of a shape between two points
  if (t === 'oval') { const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, w = Math.abs(a[0] - b[0]) / 2, h = Math.abs(a[1] - b[1]) / 2; return [Array.from({ length: 65 }, (_, k) => [x + w * Math.cos(k / 32 * Math.PI), y + h * Math.sin(k / 32 * Math.PI)])]; }
  if (t === 'arrow') { const g = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.min(22, 8 + width.arrow * 3); return [[a, b], [[b[0] - n * Math.cos(g - .5), b[1] - n * Math.sin(g - .5)], b, [b[0] - n * Math.cos(g + .5), b[1] - n * Math.sin(g + .5)]]]; }
  const top = Math.min(a[1], b[1]), low = Math.max(a[1], b[1]), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), on = doc.lines(i).filter(l => l.flat && l.x1 > x0 && l.x0 < x1 && l.y1 > top - 2 && l.y0 < low + 2); if (!on.length) return [[[x0, a[1]], [x1, a[1]]]]; const many = low - top > on[0].h * 1.6; return on.map(l => { const y = t === 'under' ? l.y1 + 1.2 : (l.y0 + l.y1) / 2 + l.h * .06; return [[many ? l.x0 : Math.max(l.x0, x0), y], [many ? l.x1 : Math.min(l.x1, x1), y]]; });
}
function marks() { shade.querySelectorAll('.blackout').forEach(x => x.remove()); const s = scale(); black.forEach((q, n) => { const d = el('button', { className: 'blackout', title: 'Take this mark away', ariaLabel: 'Take this mark away', onclick: e => { e.stopPropagation(); black.splice(n, 1); marks(); } }); d.style.cssText = `left:${q.x * s}px;top:${q.y * s}px;width:${q.w * s}px;height:${q.h * s}px`; els[q.i]?.pg.append(d); }); panel(); }
function ink(pg, i, e0, pos) {
  const s = scale(), cv = el('canvas', { id: 'live' }), r = devicePixelRatio || 1, W = pg.clientWidth, H = pg.clientHeight, k = Math.min(r, 4000 / Math.max(W, H)); cv.width = W * k; cv.height = H * k; pg.append(cv); const g = cv.getContext('2d'), pts = [pos(e0)], t = tool, zone = ['ftext', 'fdrop', 'fsign', 'linkt'].includes(t), area = zone || ['hi', 'box', 'cover', 'redact'].includes(t), col = pen[t] || '#1240e0';
  let fill = '#ffffff'; if (t === 'cover') { const c = els[i].cv, q = c.width / doc.pages[i].W, d = c.getContext('2d').getImageData(Math.max(0, Math.min(c.width - 1, pts[0][0] * q)), Math.max(0, Math.min(c.height - 1, pts[0][1] * q)), 1, 1).data; fill = E.hex([...d]); }
  const mv = e => { for (const q of (e.getCoalescedEvents?.() || [e]).concat(e)) if (t === 'draw') { const p = pos(q), l = pts.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) > .7) pts.push(p); } else pts[1] = pos(q);
    g.setTransform(k * s, 0, 0, k * s, 0, 0); g.clearRect(0, 0, 9e3, 9e3); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = width[t] || 2; const [a, b] = [pts[0], pts.at(-1)];
    if (t === 'arrow' || t === 'oval' || t === 'under' || t === 'strike') { for (const l of shape(t, a, b, i)) { g.beginPath(); l.forEach((p, n) => n ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); } } else if (area) { if (t === 'redact') fill = '#000000'; if (zone) fill = '#9db4ff'; g.globalAlpha = zone ? .45 : t === 'hi' ? .5 : t === 'cover' ? .9 : 1; g.fillStyle = t === 'hi' ? col : fill; g.beginPath(); g.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); t === 'box' ? g.stroke() : (g.fill(), t === 'cover' && (g.strokeStyle = '#1240e0', g.lineWidth = 1 / s, g.stroke())); } else { g.beginPath(); pts.forEach((p, n) => n ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); } };
  const up = () => { pg.removeEventListener('pointermove', mv); pg.removeEventListener('pointerup', up); pg.removeEventListener('pointercancel', up); cv.remove(); const a = pts[0], b = pts.at(-1); if (t !== 'draw' && Math.hypot(a[0] - b[0], a[1] - b[1]) < 4) return; if (pts.length < 2) pts.push([a[0] + .1, a[1]]);
    if (t === 'measure') { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) / 72; return toast(`${d.toFixed(2)} inches, or ${(d * 2.54).toFixed(1)} centimeters.`, 6000); } if (zone) { const q = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.max(12, Math.abs(a[0] - b[0])), h: Math.max(12, Math.abs(a[1] - b[1])) }; return t === 'linkt' ? more3('addLink', i, q) : more3('field', t, i, q); }
    const c = E.rgb(col), rect = [[a, [b[0], a[1]], b, [a[0], b[1]]]]; if (t === 'draw' && pts.length > 2) for (let n = 1; n < pts.length - 1; n++) pts[n] = [(pts[n-1][0] + 2 * pts[n][0] + pts[n+1][0]) / 4, (pts[n-1][1] + 2 * pts[n][1] + pts[n+1][1]) / 4];
    if (t === 'redact') { const q = { i, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; black.push(q); return marks(); } const o = ['arrow', 'oval', 'under', 'strike'].includes(t) ? doc.addPath(i, shape(t, a, b, i), { stroke: c, width: width[t] }) : t === 'hi' ? doc.addPath(i, rect, { fill: c, close: 1, multiply: 1 }) : t === 'cover' ? doc.addPath(i, rect, { fill: E.rgb(fill), close: 1 }) : t === 'box' ? doc.addPath(i, rect, { stroke: c, close: 1, width: width.box }) : doc.addPath(i, [pts], { stroke: c, width: width[t] });
    paint(i); changed(); if (t === 'box' || t === 'line' || t === 'arrow' || t === 'oval') { setTool('edit'); select({ ...o, i }); } };
  pg.addEventListener('pointermove', mv); pg.addEventListener('pointerup', up); pg.addEventListener('pointercancel', up);
}

// ---------- form fields ----------
function useField(s) {
  if (s.ro) return toast('This form field is locked.'); if (s.type === 7) { const q = doc.box(s.i, s); select(null); return openSign({ i: s.i, ...q }); }
  if (s.type === 2 || s.type === 3) { doc.field(s.i, s, { click: 1 }); const i = s.i; select(null); paint(i); changed(); }
  else if (s.type === 6 || s.type === 4 || s.type === 5) setTimeout(() => $('words')?.focus()); else select(null);
}

// ---------- the options bar ----------
const COLS = ['#10131c', '#1240e0', '#c4210f', '#0a7a3d'], HI = ['#ffe14d', '#9df08a', '#8fd8ff', '#ffb3d1'];
const swatches = (cur, f, list = COLS) => { const r = el('div', { className: 'row' }); r.append(...list.map(c => { const b = el('button', { className: 'sw' + (c === cur ? ' on' : ''), title: 'Color', ariaLabel: 'Color ' + c, onclick: () => { f(c); r.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); } }); b.style.background = c; return b; })); const p = el('input', { type: 'color', value: cur, title: 'Any color', ariaLabel: 'Any color', oninput: () => { f(p.value); r.querySelectorAll('.sw').forEach(x => x.classList.remove('on')); } }); r.append(p); return r; };
const stepper = (v, f, lo, hi, by = 1, lab = 'Size') => { const n = el('span', { className: 'size', textContent: +v.toFixed(1) }), go = d => { v = Math.max(lo, Math.min(hi, Math.round((v + d) * 10) / 10)); n.textContent = v; f(v); }; return el('div', { className: 'row' }, el('button', { title: 'Smaller', ariaLabel: lab + ' smaller', onclick: () => go(-by) }, icon('minus')), n, el('button', { title: 'Larger', ariaLabel: lab + ' larger', onclick: () => go(by) }, icon('plus'))); };
const delBtn = () => el('button', { className: 'del', onclick: del }, icon('del'), 'Delete'), doneBtn = () => el('button', { onclick: () => select(null), textContent: 'Done' });
function del() { if (!sel || sel.kind === 'field') return; reveal(); const s = sel, i = s.i; if (s.edit) { s.objs = s.edit.objs; doc.endText(s.edit); s.edit = null; } sel = null; doc.remove(i, s); paint(i); changed(); commit(); frame(); panel(); }
let subst = false;
function panel() {
  const p = $('panel'), out = [], m = $('main'), top = m.offsetTop; p.hidden = !doc; if (!doc) return;
  if (!sel) {
    if (HINT[tool]) out.push(el('span', { id: 'hint', textContent: HINT[tool] })); if (pen[tool]) out.push(swatches(pen[tool], c => pen[tool] = c, tool === 'hi' ? HI : COLS)); if (width[tool]) out.push(stepper(width[tool], v => width[tool] = v, .5, 20, .5, 'Thickness'));
    if (tool === 'redact' && black.length) out.push(el('button', { className: 'go2', onclick: () => more('redact', black) }, icon('check'), `Remove ${black.length === 1 ? 'it' : 'all ' + black.length} for good`));
    if (HINT[tool]) out.push(el('button', { textContent: 'Done', onclick: () => setTool('edit') })); if (!out.length) out.push(el('span', { id: 'hint', textContent: 'Tap anything on the page to change it.' })), els.length && (() => { const i = current(), l = doc.pages[i].h ? doc.items(i) : []; return l.some(t => t.kind === 'image') && !l.some(t => t.kind === 'text'); })() && out.push(el('button', { className: 'go2', onclick: readPages }, icon('text'), 'Read the text in this scan'));
  } else if (sel.kind === 'text') {
    const e = sel.edit, y = e.style, i = sel.i, run = async () => { await E.needFont(y.text, y.b).catch(() => {}); if (sel?.edit !== e) return; const sub = doc.applyText(e); sel.objs = e.objs; if (sub && !subst) { subst = true; toast('This PDF’s own font is missing a letter you typed, so a matching font is used here.', 6000); } changed(); repaint(i); };
    const w = el('textarea', { id: 'words', value: y.text, rows: 1, placeholder: 'Type here', ariaLabel: 'Text', oninput: () => { y.text = w.value; run(); } });
    const tog = (k, t, css) => { const b = el('button', { textContent: t, title: k === 'b' ? 'Bold' : 'Italic', ariaLabel: k === 'b' ? 'Bold' : 'Italic', className: y[k] ? 'on' : '', onclick: () => { y[k] = !y[k]; b.classList.toggle('on', y[k]); run(); } }); b.style.cssText = css; return b; };
    const f = el('select', { id: 'face', ariaLabel: 'Font', onchange: () => { y.fam = f.value; run(); } }, ...[...(e.isNew ? [] : [['orig', 'Original font']]), ['sans', 'Plain'], ['serif', 'Book'], ['mono', 'Typewriter']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === y.fam })));
    out.push(w, f, stepper(y.size, v => { y.size = v; run(); }, 2, 300), el('div', { className: 'row' }, tog('b', 'B', 'font-weight:800'), tog('i', 'I', 'font-style:italic')), swatches(E.hex(y.col), c => { y.col = [...E.rgb(c), 255]; run(); }), delBtn(), doneBtn());
  } else if (sel.kind === 'field') {
    const s = sel; if (s.type === 6) { const w = el('textarea', { id: 'words', value: s.text, rows: 1, placeholder: 'Fill in this field', ariaLabel: 'Field text', oninput: () => { doc.field(s.i, s, { text: w.value }); paint(s.i); changed(); } }); out.push(w, doneBtn()); }
    else if (s.opts) { const f = el('select', { id: 'words', ariaLabel: 'Choose', onchange: () => { doc.field(s.i, s, { index: f.selectedIndex }); paint(s.i); changed(); } }, ...s.opts.map(t => el('option', { textContent: t, selected: t === s.text }))); out.push(f, doneBtn()); }
  } else {
    if (sel.kind === 'path') { const o = sel.objs[0], st = doc.pathStyle(o), i = sel.i; out.push(swatches(E.hex(st.col), c => { doc.setPath(i, o, E.rgb(c)); paint(i); changed(); })); if (st.stroke) out.push(stepper(st.width || 1, v => { doc.setPath(i, o, null, v); paint(i); changed(); }, .5, 40, .5, 'Thickness')); }
    if (sel.kind === 'image') out.push(el('button', { onclick: () => more('picture') }, icon('photo'), 'Edit')), out.push(el('button', { onclick: () => { swapping = true; choose(); } }, icon('photo'), 'Replace'));
    if (sel.kind !== 'annot') out.push(el('button', { onclick: () => { const q = doc.box(sel.i, sel), x = q.x + q.w / 2, y = q.y + q.h / 2; doc.move(sel.i, sel, [0, 1, -1, 0, x + y, y - x]); paint(sel.i); changed(); frame(); } }, icon('rot'), 'Turn')); out.push(delBtn(), doneBtn());
  }
  p.replaceChildren(...out); m.scrollTop += m.offsetTop - top; // keep the page still while this bar grows or shrinks
  const b = $('box'); if (b) { const r = b.getBoundingClientRect(), t = m.getBoundingClientRect(); if (r.top < t.top + 10) m.scrollTop -= t.top + 10 - r.top; }
}

// ---------- pictures ----------
let swapping = false;
async function toBlob(src, max, type, q) { const b = await createImageBitmap(src, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(b.width, b.height)), c = el('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const o = await new Promise(r => c.toBlob(r, type, q)); return { data: new Uint8Array(await o.arrayBuffer()), w: c.width, h: c.height }; }
async function placeImage(f) {
  try {
    const png = f.type === 'image/png', m = await toBlob(f, 2200, png ? 'image/png' : 'image/jpeg', .9);
    if (swapping && sel?.kind === 'image') { swapping = false; doc.swapImage(sel.i, sel, m.data, png, m.w / m.h); paint(sel.i); frame(); return changed(); }
    drop(m.data, png, m.w, m.h, .5);
  } catch { toast('That picture could not be used.'); }
}
function drop(data, png, w, h, part, spot) {
  setTool('edit'); const i = spot ? spot.i : current(), p = doc.pages[i]; let W = p.W * part, H = W * h / w; if (H > p.H * part) { H = p.H * part; W = H * w / h; } let [x, y] = spot ? [spot.x + spot.w / 2, spot.y + spot.h / 2] : middle(i);
  if (spot) { const k = Math.min(spot.w / w, spot.h / h); W = w * k; H = h * k; } const s = doc.addImage(i, data, png, x - W / 2, y - H / 2, W, H); if (!s) return toast('That picture could not be used.'); paint(i); changed(); select({ ...s, i });
}
async function choose() { const f = await pickFile('image/*'); if (f) placeImage(f); else swapping = false; }

// ---------- signatures ----------
function useSig(s, spot, at) { if (at) { const o = els.find(o => { const q = o.pg.getBoundingClientRect(); return at.x > q.left && at.x < q.right && at.y > q.top && at.y < q.bottom; }); if (o) { const q = o.pg.getBoundingClientRect(), z = scale(), p = doc.pages[o.i], W = p.W * (s.w / s.h > 2 ? .3 : .22), H = W * s.h / s.w; spot = { i: o.i, x: (at.x - q.left) / z - W / 2, y: (at.y - q.top) / z - H / 2, w: W, h: H }; } }  drop(unb64(s.img), true, s.w, s.h, s.w / s.h > 2 ? .3 : .22, spot); toast('Drag it into place. Pull the corner to resize.'); }
function openSign(where = null) { pickSignature((s, at) => useSig(s, where, at), [["Add today's date", () => { const i = current(), [x, y] = middle(i); startText(i, x - 30, y, new Date().toLocaleDateString()); toast('Drag the date into place.'); }]]); }

// ---------- more tools, loaded when first used ----------
const X = { host, shade, $, get doc() { return doc; }, get E() { return E; }, get sel() { return sel; }, get els() { return els; }, get bytes() { return bytes; }, select, commit, changed, paint, current, middle, scale, setTool, swapImage: (d, png, r) => { doc.swapImage(sel.i, sel, d, png, r); paint(sel.i); frame(); changed(); }, drop, read: () => readPages(), lock: () => pwd,
  all() { select(null); commit(); }, replace(b) { select(null); hist.length = hi + 1; hist.push(b); hi++; pwd = ''; reload(b); build(); keep(); buttons(); }, pageOp, pins, startText, refit() { rw = $('main').clientWidth; setZoom(zoom); }, get tool() { return tool; }, set side(f) { side = f; }, black(l) { setTool('redact'); black.push(...l); marks(); }, refreshAll() { els.forEach(o => o.near && paint(o.i)); frame(); }, unload(i) { if (!els[i]?.near && doc.pages[i].h) doc.unload(i); } };
const more = (n, ...a) => import('./pdf2.js').then(m => m[n](X, ...a)).catch(e => { console.error(e); toast('That did not work on this PDF.'); });
const more3 = (n, ...a) => import('./pdf3.js').then(m => m[n](X, ...a)).catch(e => { console.error(e); toast('That did not work on this PDF.'); });
const art = (n, ...a) => import('./art.js').then(m => m[n](...a)), place = r => r && drop(unb64(r.url), true, r.w * 2, r.h * 2, Math.min(.6, r.w * .75 / doc.pages[current()].W));
const T = (id, l, i) => ({ i, l, f: () => tool === id ? setTool('edit') : useTool(id), on: () => tool === id }), M2 = (i, l, n, ...a) => ({ i, l, f: () => more(n, ...a) }), M3 = (i, l, n, ...a) => ({ i, l, f: () => more3(n, ...a) }), say = async () => { const w = await api.words(); host.extras().then(x => x.readAloud(w.text, w.mark)); };
const ribHost = el('div'); host.root.prepend(ribHost);
const bar = ribbon(ribHost, [
  { t: 'Home', key: 'H', groups: [{ g: 'Change', big: [T('edit', 'Edit', 'edit'), T('text', 'Add text', 'text'), { i: 'photo', l: 'Picture', f: choose }] }, { g: 'Sign', big: [{ i: 'sign', l: 'Sign', f: () => openSign() }, { i: 'date', l: "Today's date", f: () => { const i = current(), [x, y] = middle(i); startText(i, x - 30, y, new Date().toLocaleDateString()); } }] }, { g: 'Mark', big: [T('hi', 'Highlight', 'hi'), T('draw', 'Draw', 'draw'), T('note', 'Note', 'note')] }, { g: 'Scan', big: [{ i: 'scan', l: 'Scan pages', f: scanIn }, { i: 'text', l: 'Read a scan', f: readPages }] }, { g: 'Find', rows: [[{ i: 'find', l: 'Find', txt: 1, k: 'Ctrl+F', f: () => more('find') }], [{ i: 'swap', l: 'Replace', txt: 1, k: 'Ctrl+H', f: () => more3('swap') }]] }, { g: 'This page', rows: [[{ i: 'rot', l: 'Turn', txt: 1, f: () => pageOp('rot', current()) }, { i: 'plus', l: 'Blank page', txt: 1, f: () => pageOp('add', current()) }], [{ i: 'del', l: 'Delete', txt: 1, off: () => !doc || doc.n < 2, f: () => pageOp('del', current()) }, { i: 'dup', l: 'Copy page', txt: 1, f: () => more3('duplicate') }]] }] },
  { t: 'Insert', key: 'N', groups: [{ g: 'Text', big: [T('text', 'Text box', 'text'), { i: 'omega', l: 'Equation', f: () => art('equationDlg').then(place) }, { i: 'color', l: 'Fancy text', f: () => art('fancyDlg').then(place) }] }, { g: 'Pictures', big: [{ i: 'photo', l: 'Picture', f: choose }, { i: 'shapes', l: 'Shapes', f: b => art('pickShape', b, k => art('shapeDlg', { shape: k }).then(place)) }, { i: 'star', l: 'Icons', f: () => art('iconDlg').then(place) }, { i: 'chart', l: 'Chart', f: () => art('chartPic', host.docs).then(place) }, { i: 'layout', l: 'Diagram', menu: () => [['Steps in a row', 'steps'], ['Cycle', 'cycle'], ['Timeline', 'time'], ['Pyramid', 'pyr'], ['Who reports to whom', 'org'], ['Two sides', 'vs'], ['Four boxes', 'quad'], ['Numbered list', 'list']].map(([l, k]) => ({ l, f: () => art('diagramPic', k, l).then(place) })) }] }, { g: 'Links', big: [T('linkt', 'Link', 'link'), M3('toc', 'Bookmark', 'bookmark')] }, { g: 'On every page', big: [M3('head', 'Header and footer', 'headfoot'), M2('hash', 'Page numbers', 'numbers'), M2('text', 'Watermark', 'watermark'), M3('fill', 'Background', 'background')] }, { g: 'Stamps', big: [M2('check', 'Stamp', 'stamp')] }] },
  { t: 'Pages', key: 'P', groups: [{ g: 'Organize', big: [M2('sorter', 'Arrange pages', 'arrange'), M2('split', 'Take out or split', 'arrange', 1), { i: 'dup', l: 'Copy page', f: () => more3('duplicate') }, M3('swap', 'Reverse order', 'reverse')] }, { g: 'Add', big: [{ i: 'plus', l: 'Blank page', f: () => pageOp('add', current()) }, { i: 'join', l: 'Another PDF', menu: () => [{ l: 'At the end', f: () => addPages() }, { l: 'After this page', f: () => addPages(current()) }, { l: 'Before the first page', f: () => addPages(-1) }] }, M2('photo', 'Pictures as pages', 'pictures'), { i: 'scan', l: 'Scan pages', f: scanIn }] }, { g: 'Turn', big: [{ i: 'rot', l: 'Turn this page', f: () => pageOp('rot', current()) }, M3('recalc', 'Turn all pages', 'turnAll')] }, { g: 'Shape', big: [M2('crop', 'Cut the edges', 'trim'), M3('size', 'Page size', 'resize'), M3('grid', 'Pages per sheet', 'nup')] }, { g: 'Remove', big: [{ i: 'del', l: 'Delete this page', off: () => !doc || doc.n < 2, f: () => pageOp('del', current()) }, M3('rem', 'Delete several', 'delSome')] }] },
  { t: 'Comment', key: 'C', groups: [{ g: 'Notes', big: [T('note', 'Add note', 'note'), M3('notes', 'Show notes', 'pane', 'notes')] }, { g: 'Text', big: [T('hi', 'Highlight', 'hi'), T('under', 'Underline', 'under'), T('strike', 'Cross out', 'strike')] }, { g: 'Draw', big: [T('draw', 'Pen', 'draw'), T('arrow', 'Arrow', 'right'), T('line', 'Line', 'line'), T('box', 'Box', 'box'), T('oval', 'Circle', 'pie')] }, { g: 'Stamps', big: [M2('star', 'Stamp', 'stamp')] }, { g: 'Measure', big: [T('measure', 'Measure', 'ruler')] }, { g: 'Finish', big: [M3('lock', 'Make marks permanent', 'flatten')] }] },
  { t: 'Forms', key: 'F', groups: [{ g: 'Fill in', big: [T('edit', 'Fill in fields', 'edit'), T('text', 'Type anywhere', 'text'), T('check', 'Check mark', 'check'), T('x', 'Cross', 'x'), T('dot', 'Dot', 'rec')] }, { g: 'Sign', big: [{ i: 'sign', l: 'Signature', f: () => openSign() }, { i: 'date', l: "Today's date", f: () => { const i = current(), [x, y] = middle(i); startText(i, x - 30, y, new Date().toLocaleDateString()); } }] }, { g: 'Make a form', big: [T('ftext', 'Text field', 'text'), T('fcheck', 'Tick box', 'check'), T('fdrop', 'Drop-down', 'down'), T('fsign', 'Sign here', 'sign')] }, { g: 'The whole form', big: [M3('clear', 'Empty the form', 'clearForm'), M3('table', 'List the answers', 'answers'), M3('lock', 'Lock the answers', 'flatten')] }] },
  { t: 'Convert', key: 'V', groups: [{ g: 'Turn into', big: [M2('doc', 'Write document', 'toWord'), M3('table', 'Spreadsheet', 'toSheet'), M3('slide', 'Slides', 'toSlides'), M2('para', 'Plain text', 'toText'), { i: 'photo', l: 'Pictures', f: async () => { select(null); commit(); (await host.extras()).asPictures(bytes, host.doc.name); } }] }, { g: 'Scans', big: [{ i: 'text', l: 'Read the text', f: readPages }] }, { g: 'File', big: [M2('shrink', 'Make smaller', 'smaller'), M2('split', 'Split', 'arrange', 1)] }] },
  { t: 'Protect', key: 'R', groups: [{ g: 'Password', big: [M2('lock', 'Set a password', 'lock'), { i: 'lock', l: 'Remove password', off: () => !pwd, f: () => more('unlock') }] }, { g: 'Remove for good', big: [T('redact', 'Black out', 'cover'), M3('find', 'Black out a word', 'blackWord'), M3('user', 'Hidden details', 'scrub')] }, { g: 'Lock', big: [M3('check', 'Lock everything', 'flatten')] }, { g: 'Cover', big: [T('cover', 'Paint over', 'fill')] }] },
  { t: 'View', key: 'W', groups: [{ g: 'Show', big: [M3('sorter', 'Page pictures', 'pane', 'pages'), M3('toc', 'Bookmarks', 'pane', 'marks'), M3('notes', 'Notes', 'pane', 'notes'), { i: 'link', l: 'Links', f: () => { showLinks = !showLinks; els.forEach(o => o.near && pins(o.i)); }, on: () => showLinks }] }, { g: 'Layout', big: [{ i: 'doc', l: 'One page', f: () => lay(false), on: () => !two }, { i: 'book', l: 'Two pages', f: () => lay(true), on: () => two }, { i: 'theme', l: 'Night reading', f: () => $('main').classList.toggle('night'), on: () => $('main').classList.contains('night') }, { i: 'minus', l: 'Hide page buttons', f: () => $('main').classList.toggle('nobar'), on: () => $('main').classList.contains('nobar') }] }, { g: 'Zoom', big: [{ i: 'plus', l: 'Zoom in', k: 'Ctrl++', f: () => setZoom(zoom * 1.25) }, { i: 'minus', l: 'Zoom out', k: 'Ctrl+-', f: () => setZoom(zoom / 1.25) }, { i: 'size', l: 'Page width', k: 'Ctrl+0', f: () => setZoom(1) }, { i: 'grid', l: 'Whole page', f: () => setZoom(($('main').clientHeight - 30) / (doc.pages[current()].H * fit())) }] }, { g: 'Go', big: [M3('right', 'Go to page', 'goTo'), { i: 'play', l: 'Read aloud', f: say }] }, host.windows()] }, host.help()
], host.quick([{ i: 'undo', l: 'Undo', k: 'Ctrl+Z', f: () => step(-1), off: () => !hi && !stale }, { i: 'redo', l: 'Redo', k: 'Ctrl+Y', f: () => step(1), off: () => stale || hi >= hist.length - 1 }]), host.file);
if (innerWidth < 760) bar.toggle();
function lay(v) { two = v; $('pages').classList.toggle('two', v); setZoom(1); bar.refresh(); }
// ---------- what the app around it can ask for ----------
function key(e, k) {
  if (!doc) return; const a = shade.activeElement, typing = /TEXTAREA|INPUT|SELECT/.test(a?.tagName);
  if (k === 'Ctrl+F') return more('find'), true; if (k === 'Ctrl+H') return more3('swap'), true; if (k === 'Ctrl+G') return more3('goTo'), true; if (k === 'Ctrl+Z' && !typing) return step(-1), true; if ((k === 'Ctrl+Y' || k === 'Ctrl+Shift+Z') && !typing) return step(1), true;
  if (k === 'Escape') return sel ? select(null) : setTool('edit'), true; if (k === 'Ctrl+=' || k === 'Ctrl++') return setZoom(zoom * 1.25), true; if (k === 'Ctrl+-') return setZoom(zoom / 1.25), true; if (k === 'Ctrl+0') return setZoom(1), true;
  if (!typing && sel && (k === 'Delete' || k === 'Backspace')) return del(), true;
  if (!typing && sel && sel.kind !== 'field' && e.key.startsWith('Arrow')) { const d = e.shiftKey ? 10 : 1; doc.move(sel.i, sel, [1, 0, 0, 1, e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0]); repaint(sel.i); changed(); return true; }
}
const api = {
  formats: [['pdf', 'PDF (.pdf)']], load: open, restore: open, blank: async () => { await engine(); await open(E.Doc.blank()); },
  snapshot: async () => { if (stale) commit(); return bytes; }, save: async () => { select(null); commit(); return bytes; }, key, image: placeImage,
  resize() { const w = $('main').clientWidth; if (doc && w && w !== rw) { rw = w; setZoom(zoom); } }, destroy() { io?.disconnect(); clearTimeout(pend); if (doc) { sel = null; doc.close(); doc = null; } },
  ribbon: bar,
  async words() { const from = current(), t = [], w = []; for (let i = from; i < doc.n; i++) { const l = doc.lines(i).filter(x => x.flat).sort((a, b) => Math.abs(a.y0 - b.y0) < 3 ? a.x0 - b.x0 : a.y0 - b.y0).map(x => x.text).join(' '); X.unload(i); if (l) { t.push(l); w.push(i); } } return { text: t, mark: n => n >= 0 && els[w[n]]?.pg.scrollIntoView({ block: 'nearest' }) }; },
  back() { if (sel) select(null); else if (tool !== 'edit') setTool('edit'); else return false; return true; },
  keys: { PDF: [['Ctrl+F', 'Find words'], ['Ctrl+H', 'Replace words'], ['Ctrl+G', 'Go to a page'], ['Delete', 'Delete what is selected'], ['Arrows', 'Nudge what is selected'], ['Shift+Arrows', 'Nudge further'], ['Ctrl+Z', 'Undo'], ['Ctrl+Y', 'Redo'], ['Ctrl++ / Ctrl+-', 'Zoom'], ['Esc', 'Let go']] }
};
return api;
}
