// Turns what is on screen into a real PDF with selectable text.
import * as E from './engine.js';
import { el, unb64 } from './ui.js';
const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number); return a < .05 ? null : [r, g, b].map(v => Math.round(v * a + 255 * (1 - a))); };
const cv = document.createElement('canvas').getContext('2d'), okText = s => [...s].every(c => E.basic(c) || /[\u0100-\u024f\u0370-\u03ff\u0400-\u04ff\u2000-\u22ff\u25a0-\u25ff]/.test(c));
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function raster(src, w, h) { const i = typeof src === 'string' ? await load(src) : src, k = Math.min(3, 2600 / Math.max(w, h)), c = el('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return unb64(c.toDataURL('image/png')); }
// pages: [{ el, w, h, bg, top }] in CSS pixels; content of el between top and top+h lands on that page
export async function toPdf(pages) {
  await E.load(); const K = .75, doc = E.Doc.sized(pages.map(p => [p.w * K, p.h * K]));
  try {
    for (let n = 0; n < pages.length; n++) for (const layer of pages[n].layers || [pages[n]]) {
      const pg = pages[n], root = layer.el, rr = root.getBoundingClientRect(), z = rr.width / (layer.ow || root.offsetWidth || rr.width) || 1, top = layer.top || 0, X = v => (v - rr.left) / z, Y = v => (v - rr.top) / z - top, made = [];
      if (layer.bg) doc.addPath(n, [[[0, 0], [pg.w * K, 0], [pg.w * K, pg.h * K], [0, pg.h * K]]], { fill: layer.bg, close: 1 });
      const vis = r => r.width > .2 && r.height > .2 && Y(r.top) < pg.h && Y(r.bottom) > 0 && Y((r.top + r.bottom) / 2) >= 0 && Y((r.top + r.bottom) / 2) < pg.h;
      const box = (r, col) => made.push(doc.addPath(n, [[[X(r.left) * K, Y(r.top) * K], [X(r.right) * K, Y(r.top) * K], [X(r.right) * K, Y(r.bottom) * K], [X(r.left) * K, Y(r.bottom) * K]]], { fill: col, close: 1 }).objs[0]);
      const text = async (s, r, cs, deco) => {
        if (!s.trim()) return; const fs = parseFloat(cs.fontSize), fam = E.family(cs.fontFamily.split(',')[0].replace(/["']/g, '')), b = +cs.fontWeight >= 600, it = cs.fontStyle !== 'normal', col = parse(cs.color) || [0, 0, 0]; if (/transparent|rgba\([^)]*, 0\)/.test(cs.color)) return;
        cv.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`; const m = cv.measureText('Hg'), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent, rh = r.height / z, base = Y(r.top) + a * rh / (a + d); if (cs.textTransform === 'uppercase') s = s.toUpperCase();
        if (okText(s)) { await E.needFont(s, b).catch(() => {}); const lead = s.length - s.trimStart().length, mm = cv.measureText(s.slice(0, lead)).width, core = s.trim(), wm = cv.measureText(core), ink = (wm.actualBoundingBoxRight + wm.actualBoundingBoxLeft) * (r.width / z) / (cv.measureText(s).width || 1); const o = doc.putText(n, core, (X(r.left) + mm - wm.actualBoundingBoxLeft) * K, base * K, fs * K, { fam, b, it, col }, ink * K); if (o) made.push(o); }
        else { const w = r.width / z, h = rh, c = el('canvas', { width: Math.ceil(w * 3), height: Math.ceil(h * 3) }), g = c.getContext('2d'); g.scale(3, 3); g.font = cv.font; g.fillStyle = cs.color; g.textBaseline = 'alphabetic'; g.fillText(s, 0, a * rh / (a + d)); const q = doc.addImage(n, unb64(c.toDataURL('image/png')), true, X(r.left) * K, Y(r.top) * K, w * K, h * K); if (q) made.push(q.objs[0]); }
        const y = base * K, x0 = X(r.left) * K, x1 = X(r.right) * K, ln = yy => made.push(doc.addPath(n, [[[x0, yy], [x1, yy]]], { stroke: col, width: Math.max(.5, fs * K / 16) }).objs[0]); if (/underline/.test(deco)) ln(y + fs * K * .12); if (/line-through/.test(deco)) ln(y - fs * K * .28);
      };
      const walk = async (node, deco) => {
        if (node.nodeType === 3) {
          const s = node.data; if (!s.trim()) return; const cs = getComputedStyle(node.parentElement), rg = document.createRange(); let run = null; const put = async () => { if (run && vis(run.r)) await text(s.slice(run.a, run.b), run.r, cs, deco); };
          const re = /\s+|[^\s]+/g; let m; while (m = re.exec(s)) { rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length); const l = rg.getClientRects(); if (!l.length) continue; if (l.length > 1 && m[0].trim()) { for (let k = m.index; k < m.index + m[0].length; k++) { rg.setStart(node, k); rg.setEnd(node, k + 1); const q = rg.getClientRects()[0]; if (q) await add(q, k, k + 1); } } else await add(l[0], m.index, m.index + m[0].length); }
          async function add(r, a, b) { if (run && Math.abs(r.top - run.r.top) < 2 && r.left >= run.r.left - 1) { run.b = b; run.r = new DOMRect(run.r.left, run.r.top, Math.max(run.r.right, r.right) - run.r.left, run.r.height); } else { await put(); run = { a, b, r }; } }
          return put();
        }
        if (node.nodeType !== 1 || node.dataset.nopdf !== undefined) return; const cs = getComputedStyle(node); if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const rot = +node.dataset.rot || 0, from = made.length; let was; if (rot) { was = node.style.transform; node.style.transform = 'none'; } const r = node.getBoundingClientRect(), seen = vis(r), part = r.width > 0 && Y(r.top) < pg.h && Y(r.bottom) > 0; deco = deco + ' ' + cs.textDecorationLine;
        if (/^(img|svg|canvas)$/i.test(node.tagName)) { if (seen) try { const src = node.tagName === 'IMG' ? node : node.tagName === 'CANVAS' ? node : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(node)); const q = doc.addImage(n, await raster(src, r.width / z, r.height / z), true, X(r.left) * K, Y(r.top) * K, r.width / z * K, r.height / z * K); if (q) made.push(q.objs[0]); } catch (e) { console.warn(e); } }
        else {
          const bg = parse(cs.backgroundColor); if (bg && part && node !== root) { if (cs.display === 'inline') { for (const q of node.getClientRects()) if (vis(q)) box(q, bg); } else { const t = Math.max(r.top, rr.top + top * z), b = Math.min(r.bottom, rr.top + (top + pg.h) * z), bt = parseFloat(cs.backgroundClip === 'padding-box' ? cs.borderTopWidth : 0) * z; box(new DOMRect(r.left, t + bt, r.width, b - t - bt), bg); } }
          if (part && node !== root) for (const [s, a, b, c, d] of [['Top', r.left, r.top, r.right, r.top], ['Bottom', r.left, r.bottom, r.right, r.bottom], ['Left', r.left, r.top, r.left, r.bottom], ['Right', r.right, r.top, r.right, r.bottom]]) { const w = parseFloat(cs[`border${s}Width`]), col = parse(cs[`border${s}Color`]); if (w && col && cs[`border${s}Style`] !== 'none' && Y(b) >= -1 && Y(d) <= pg.h + 1) made.push(doc.addPath(n, [[[X(a) * K, Y(b) * K], [X(c) * K, Y(d) * K]]], { stroke: col, width: Math.max(.4, w * K) }).objs[0]); }
          if (node.tagName === 'LI' && seen | part && cs.listStyleType !== 'none') { const f = document.createRange(); f.selectNodeContents(node); const q = [...f.getClientRects()].find(q => q.width > 0) || r, ord = node.parentElement.tagName === 'OL', lv = (() => { let k = 0, p = node.parentElement; while (p = p.parentElement?.closest('ol,ul')) k++; return k; })(); let i = 1; if (ord) { i = +node.parentElement.getAttribute('start') || 1; for (let p = node; p = p.previousElementSibling;) if (p.tagName === 'LI') i++; } const rom = v => [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((s, [a, b]) => { while (v >= a) { s += b; v -= a; } return s; }, ''), t = ord ? (/alpha|latin/.test(cs.listStyleType) ? String.fromCharCode(96 + (i - 1) % 26 + 1) : /roman/.test(cs.listStyleType) ? rom(i) : i) + '.' : '•', fs = parseFloat(cs.fontSize), w = fs * (t.length * .5 + .15); cv.font = `${fs}px sans-serif`; const qq = new DOMRect(r.left - (w + fs * .45) * z, q.top, w * z, q.height); if (vis(qq)) await text(t, qq, cs, ''); void lv; }
          if (/^(INPUT|TEXTAREA)$/.test(node.tagName)) return; for (const c of node.childNodes) await walk(c, deco);
        }
        if (rot) { node.style.transform = was; const cx = X((r.left + r.right) / 2) * K, cy = Y((r.top + r.bottom) / 2) * K, a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); doc.move(n, { kind: 'path', objs: made.slice(from) }, [c, s, -s, c, cx - cx * c + cy * s, cy - cx * s - cy * c]); }
      };
      await walk(root, '');
    }
    return doc.bytes();
  } finally { doc.close(); }
}
