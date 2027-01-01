// PDF engine: thin layer over PDFium (WebAssembly) that edits the real objects inside a PDF.
import { init } from './pdfium.js';

let P, M, R, ready;
const mal = n => M.wasmExports.malloc(n), free = p => M.wasmExports.free(p);
const F = i => M.getValue(R + i * 4, 'float'), I = i => M.getValue(R + i * 4, 'i32');
const wstr = s => { const n = s.length * 2 + 2, p = mal(n); M.stringToUTF16(s, p, n); return p; };
const withStr = (s, f) => { const p = wstr(s); try { return f(p); } finally { free(p); } };
const readW = f => { const n = f(0, 0); if (n <= 2) return ''; const p = mal(n + 2); f(p, n); const s = M.UTF16ToString(p); free(p); return s; };
const putBytes = b => { const p = mal(b.length); M.HEAPU8.set(b, p); return p; };

// matrices are [a,b,c,d,e,f]; mul(m,n) applies m, then n
export const mul = (m, n) => [m[0]*n[0]+m[1]*n[2], m[0]*n[1]+m[1]*n[3], m[2]*n[0]+m[3]*n[2], m[2]*n[1]+m[3]*n[3], m[4]*n[0]+m[5]*n[2]+n[4], m[4]*n[1]+m[5]*n[3]+n[5]];
export const inv = m => { const d = m[0]*m[3]-m[1]*m[2]; return [m[3]/d, -m[1]/d, -m[2]/d, m[0]/d, (m[2]*m[5]-m[3]*m[4])/d, (m[1]*m[4]-m[0]*m[5])/d]; };
export const at = (m, x, y) => [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];

export function load() {
  return ready ||= (async () => {
    P = await init({ locateFile: () => new URL('pdfium.wasm', import.meta.url).href });
    M = P.pdfium; P.PDFiumExt_Init(); R = mal(128);
  })();
}

const getM = o => { P.FPDFPageObj_GetMatrix(o, R); return [0,1,2,3,4,5].map(F); };
const setM = (o, m) => { m.forEach((v, i) => M.setValue(R + i * 4, v, 'float')); P.FPDFPageObj_SetMatrix(o, R); };
const bounds = o => P.FPDFPageObj_GetBounds(o, R, R+4, R+8, R+12) ? [F(0), F(1), F(2), F(3)] : null;
const color = (o, stroke) => (stroke ? P.FPDFPageObj_GetStrokeColor : P.FPDFPageObj_GetFillColor)(o, R, R+4, R+8, R+12) ? [I(0), I(1), I(2), I(3)] : [0,0,0,255];
const fontName = f => { const n = P.FPDFFont_GetBaseFontName(f, 0, 0); if (!n) return ''; const p = mal(n + 1); P.FPDFFont_GetBaseFontName(f, p, n); const s = M.UTF8ToString(p); free(p); return s; };
export const hex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

const CP1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export const basic = s => [...s].every(c => { const n = c.charCodeAt(0); return n >= 32 && n < 127 || n >= 160 && n < 256 || CP1252.includes(c); });
const STD = { sans: ['Helvetica','Helvetica-Bold','Helvetica-Oblique','Helvetica-BoldOblique'], serif: ['Times-Roman','Times-Bold','Times-Italic','Times-BoldItalic'], mono: ['Courier','Courier-Bold','Courier-Oblique','Courier-BoldOblique'] };
export const family = n => /cour|mono|consol|menlo/i.test(n) ? 'mono' : /times|serif|roman|georgia|garamond|cambria|minion|palat|book|cmr|charter/i.test(n) && !/sans/i.test(n) ? 'serif' : 'sans';

const wide = {};           // TTF bytes for letters the standard fonts lack
export async function needFont(text, bold) {
  if (basic(text.replace(/\n/g, ''))) return;
  const k = bold ? 'Bold' : 'Regular';
  wide[k] ||= new Uint8Array(await (await fetch(new URL(`fonts/LiberationSans-${k}.ttf`, import.meta.url))).arrayBuffer());
}

export class Doc {
  constructor(bytes, pwd = '') {
    this.pwd = pwd;
    this.pwd = pwd; this.ptr = putBytes(bytes);
    this.d = P.FPDF_LoadMemDocument(this.ptr, bytes.length, pwd);
    if (!this.d) { const e = P.FPDF_GetLastError(); free(this.ptr); throw Object.assign(new Error(e === 4 ? 'password' : 'bad'), { code: e }); }
    this.info = P.PDFiumExt_OpenFormFillInfo(); this.form = P.PDFiumExt_InitFormFillEnvironment(this.d, this.info);
    if (this.form) { P.FPDF_SetFormFieldHighlightColor(this.form, 0, 0xffb49d); P.FPDF_SetFormFieldHighlightAlpha(this.form, 70); }
    this.solid = new Set(); this.fonts = {}; this.n = P.FPDF_GetPageCount(this.d); this.pages = Array.from({ length: this.n }, (_, i) => this.sizeOf(i));
  }
  static blank() {
    const d = P.FPDF_CreateNewDocument(); P.FPDF_ClosePage(P.FPDFPage_New(d, 0, 612, 792));
    const b = bytesOf(d); P.FPDF_CloseDocument(d); return b;
  }
  // Builds a new document out of pages of other documents and pictures. What is left out is really gone.
  // parts: { doc, from, n } for pages as they are, or { w, h, jpg, lines } for a picture with hidden words.
  static plain(b, pwd) { const d = new Doc(b, pwd); try { if (P.FPDF_GetFormType(d.d) < 1) return b; d.flatten(); return d.unlocked(); } finally { d.close(); } } // pages with form fields cannot be copied as they are, so their fields become part of the page
  static compose(parts) {
    const flat = new Map(); for (const p of parts) if (p.doc && P.FPDF_GetFormType(p.doc.d) > 0) { if (!flat.has(p.doc)) flat.set(p.doc, new Doc(Doc.plain(p.doc.unlockedCopy()))); p.doc = flat.get(p.doc); } try { return Doc.build(parts); } finally { flat.forEach(d => d.close()); }
  }
  unlockedCopy() { const b = this.bytes(), d = new Doc(b, this.pwd); try { return d.unlocked(); } finally { d.close(); } }
  static build(parts) {
    const d = P.FPDF_CreateNewDocument(); let at = 0; const pics = [];
    for (const p of parts) { if (p.doc) { p.doc.closePages(); if (!P.FPDF_ImportPages(d, p.doc.d, `${p.from + 1}-${p.from + p.n}`, at)) { P.FPDF_CloseDocument(d); throw new Error('import'); } at += p.n; } else { P.FPDF_ClosePage(P.FPDFPage_New(d, at, p.w, p.h)); pics.push([at, p]); at++; } }
    let b = bytesOf(d); P.FPDF_CloseDocument(d); if (pics.length) { const t = new Doc(b); try { for (const [i, p] of pics) { t.addImage(i, p.jpg, !!p.png, 0, 0, p.w, p.h); if (p.lines?.length) t.addHidden(i, p.lines, 1); } b = t.bytes(); } finally { t.close(); } } return b;
  }
  lines(i) { return this.items(i).filter(t => t.kind === 'text').map(t => { const q = this.box(i, t); return { text: t.text.trim(), x0: q.x, y0: q.y, x1: q.x + q.w, y1: q.y + q.h, h: q.h, size: t.size, col: t.col, bold: /bold|black|heavy|semib|demi/i.test(fontName(t.font)), it: /ital|obliq/i.test(fontName(t.font)), fam: family(fontName(t.font)), flat: Math.abs(t.ang) < .02 }; }); }
  stamp(i, str, cx, cy, size, { angle = 0, col = [120, 120, 120], alpha = 255, b = true, fam = 'sans' } = {}) { const o = this.putText(i, str, 0, 0, size, { fam, b, col }); if (!o) return; const q = this.box(i, { objs: [o] }), c = Math.cos(angle), s = Math.sin(angle); this.move(i, { objs: [o] }, mul([1, 0, 0, 1, -(q.x + q.w / 2), -(q.y + q.h / 2)], [c, s, -s, c, cx, cy])); P.FPDFPageObj_SetFillColor(o, ...col, alpha); this.touch(this.page(i)); return { kind: 'text', objs: [o] }; }
  widthOf(str, size) { const o = P.FPDFPageObj_CreateTextObj(this.d, this.std('sans', true, false, str), size); withStr(str, q => P.FPDFText_SetText(o, q)); const q = bounds(o); P.FPDFPageObj_Destroy(o); return q ? q[2] - q[0] : 0; }
  arrange(order) { this.closePages(); const n = order.length, p = mal(n * 4); order.forEach((v, k) => M.setValue(p + k * 4, v, 'i32')); const ok = P.FPDF_MovePages(this.d, p, n, 0); free(p); return ok; }
  trim(i, [t, r, b, l]) { const p = this.page(i), a = [at(p.toPage, l, t), at(p.toPage, p.W - r, p.H - b)]; P.FPDFPage_SetCropBox(p.h, Math.min(a[0][0], a[1][0]), Math.min(a[0][1], a[1][1]), Math.max(a[0][0], a[1][0]), Math.max(a[0][1], a[1][1])); p.dirty = true; }
  locked(pwd) { for (const p of this.pages) if (p.h && p.dirty) { P.FPDFPage_GenerateContent(p.h); p.dirty = false; } const own = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(36)).join(''); if (!P.EPDF_SetEncryption(this.d, pwd, own, -4)) throw new Error('lock'); return bytesOf(this.d); }
  unlocked() { P.EPDF_RemoveEncryption(this.d); return this.bytes(); }
  static sized(list) { const d = P.FPDF_CreateNewDocument(); list.forEach(([w, h], i) => P.FPDF_ClosePage(P.FPDFPage_New(d, i, w, h))); const b = bytesOf(d); P.FPDF_CloseDocument(d); return new Doc(b); }
  // Places one run of text with its baseline at x,y (page-view points), squeezed or stretched to the given width.
  putText(i, str, x, y, size, { fam = 'sans', b, it, col = [0, 0, 0] }, want) {
    const p = this.page(i), o = P.FPDFPageObj_CreateTextObj(this.d, this.std(fam, b, it, str), size); if (!withStr(str, q => P.FPDFText_SetText(o, q))) { P.FPDFPageObj_Destroy(o); return 0; }
    const q = bounds(o), w = q ? q[2] - q[0] : 0, k = want && w > 1 ? Math.max(.6, Math.min(1.5, want / w)) : 1; setM(o, mul([k, 0, 0, -1, x - (q ? q[0] * k : 0), y], p.toPage)); P.FPDFPageObj_SetFillColor(o, ...col, 255); P.FPDFPage_InsertObject(p.h, o); p.dirty = true; return o;
  }
  addHidden(i, lines, k) { for (const l of lines) { const h = (l.h || l.y1 - l.y0) * k, o = this.putText(i, l.text.replace(/[^\x20-\x7e\u00a0-\u00ff€‘’“”–—•…™]/g, '') || ' ', l.x0 * k, (l.base ?? l.y1 - (l.h || 0) * .2) * k, Math.max(4, h * .86), { col: [0, 0, 0] }, (l.x1 - l.x0) * k); if (o) P.FPDFTextObj_SetTextRenderMode(o, 3); } this.touch(this.page(i)); }
  sizeOf(i) { const ok = P.FPDF_GetPageSizeByIndexF(this.d, i, R); return { i, W: ok ? F(0) : 612, H: ok ? F(1) : 792, h: 0 }; }
  page(i) {
    const p = this.pages[i];
    if (!p.h) {
      p.h = P.FPDF_LoadPage(this.d, i); if (this.form) P.FORM_OnAfterLoadPage(p.h, this.form);
      const pt = (x, y) => { P.FPDF_DeviceToPage(p.h, 0, 0, 10000, 10000, 0, x, y, R, R+8); return [M.getValue(R, 'double'), M.getValue(R+8, 'double')]; };
      const o = pt(0, 0), x = pt(10000, 0), y = pt(0, 10000);
      p.toPage = [(x[0]-o[0])/p.W, (x[1]-o[1])/p.W, (y[0]-o[0])/p.H, (y[1]-o[1])/p.H, o[0], o[1]]; p.toView = inv(p.toPage);
      p.items = null; p.dirty = false;
    }
    return p;
  }
  unload(i) { const p = this.pages[i]; if (p.h && !p.dirty) { if (this.form) P.FORM_OnBeforeClosePage(p.h, this.form); P.FPDF_ClosePage(p.h); p.h = 0; p.items = null; } }
  close() {
    this.pages.forEach(p => { p.dirty = false; this.unload(p.i); });
    if (this.form) P.PDFiumExt_ExitFormFillEnvironment(this.form); P.PDFiumExt_CloseFormFillInfo(this.info);
    P.FPDF_CloseDocument(this.d); free(this.ptr);
  }
  bytes() { for (const p of this.pages) if (p.h && p.dirty) { P.FPDFPage_GenerateContent(p.h); p.dirty = false; } return bytesOf(this.d); }
  render(i, w, h) {
    const p = this.page(i), bmp = P.FPDFBitmap_CreateEx(w, h, 4, 0, 0);
    P.FPDFBitmap_FillRect(bmp, 0, 0, w, h, 0xffffffff);
    P.FPDF_RenderPageBitmap(bmp, p.h, 0, 0, w, h, 0, 0x11);
    if (this.form) P.FPDF_FFLDraw(this.form, bmp, p.h, 0, 0, w, h, 0, 0x11);
    const b = P.FPDFBitmap_GetBuffer(bmp), img = new ImageData(new Uint8ClampedArray(M.HEAPU8.slice(b, b + w * h * 4).buffer), w, h);
    P.FPDFBitmap_Destroy(bmp); return img;
  }

  // ---- what is on the page -------------------------------------------------
  items(i) {
    const p = this.page(i); if (p.items) return p.items;
    const out = [], tp = P.FPDFText_LoadPage(p.h), n = P.FPDFPage_CountObjects(p.h); let g = null; p.chars = new Map();
    for (let k = 0; k < n; k++) {
      const o = P.FPDFPage_GetObject(p.h, k), t = P.FPDFPageObj_GetType(o), b = bounds(o); if (!b) continue;
      if (t !== 1) { g = null; if (t === 2 || t === 3 || t === 5) out.push({ kind: t === 2 ? 'path' : t === 3 ? 'image' : 'form', objs: [o], b }); continue; }
      const s = readW((q, len) => P.FPDFTextObj_GetText(o, tp, q, len)).replace(/[\r\n\u0000]/g, ''), font = P.FPDFTextObj_GetFont(o);
      if (!p.chars.has(font)) p.chars.set(font, new Set()); for (const c of s) p.chars.get(font).add(c);
      const m = getM(o); P.FPDFTextObj_GetFontSize(o, R); const fs = F(0), size = Math.abs(fs) * Math.hypot(m[2], m[3]), col = color(o), ang = Math.atan2(m[1], m[0]);
      const c = Math.cos(ang), sn = Math.sin(ang), us = [[b[0],b[1]],[b[2],b[3]],[b[0],b[3]],[b[2],b[1]]].map(q => q[0]*c + q[1]*sn), l = Math.min(...us), r = Math.max(...us), v = -m[4]*sn + m[5]*c;
      const gap = g ? l - g.r : 0, mode = P.FPDFTextObj_GetTextRenderMode(o);
      if (g && !s.trim()) { g.objs.push(o); if (!/\s$/.test(g.text)) g.text += ' '; continue; }
      if (g && g.font === font && Math.abs(g.size - size) < .1 && String(g.col) === String(col) && Math.abs(g.ang - ang) < .01 && Math.abs(g.v - v) < size * .15 && gap > -size * .4 && gap < size * .9) {
        g.text += (gap > size * .17 && !/\s$/.test(g.text) && !/^\s/.test(s) ? ' ' : '') + s; g.objs.push(o); g.r = r;
        g.b = [Math.min(g.b[0], b[0]), Math.min(g.b[1], b[1]), Math.max(g.b[2], b[2]), Math.max(g.b[3], b[3])]; continue;
      }
      if (!s.trim()) continue;
      out.push(g = { kind: 'text', objs: [o], b, text: s, font, fs, size, col, ang, v, l, r, m, mode });
    }
    P.FPDFText_ClosePage(tp);
    const na = P.FPDFPage_GetAnnotCount(p.h);
    for (let k = 0; k < na; k++) {
      const a = P.FPDFPage_GetAnnot(p.h, k), st = P.FPDFAnnot_GetSubtype(a);
      if (st !== 2 && st !== 16 && P.FPDFAnnot_GetRect(a, R)) {
        const b = [F(0), F(3), F(2), F(1)], it = { kind: st === 20 ? 'field' : 'annot', objs: [], ai: k, b: [Math.min(b[0],b[2]), Math.min(b[1],b[3]), Math.max(b[0],b[2]), Math.max(b[1],b[3])] };
        if (st === 20) {
          it.type = P.FPDFAnnot_GetFormFieldType(this.form, a); it.text = readW((q, l) => P.FPDFAnnot_GetFormFieldValue(this.form, a, q, l)); it.ro = P.FPDFAnnot_GetFormFieldFlags(this.form, a) & 1;
          if (it.type === 4 || it.type === 5) it.opts = Array.from({ length: Math.max(0, P.FPDFAnnot_GetOptionCount(this.form, a)) }, (_, j) => readW((q, l) => P.FPDFAnnot_GetOptionLabel(this.form, a, j, q, l)));
        }
        out.push(it);
      }
      P.FPDFPage_CloseAnnot(a);
    }
    return p.items = out;
  }
  box(i, it) {
    const p = this.page(i), bs = it.objs.length ? it.objs.map(bounds).filter(Boolean) : [it.b]; if (!bs.length) return null;
    const pts = bs.flatMap(b => [[b[0],b[1]],[b[2],b[3]],[b[0],b[3]],[b[2],b[1]]]).map(q => at(p.toView, ...q)), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  hit(i, x, y, slop = 4) {
    const all = this.items(i).map(it => ({ it, q: this.box(i, it) })).filter(o => o.q), inside = (q, s) => x >= q.x - s && x <= q.x + q.w + s && y >= q.y - s && y <= q.y + q.h + s;
    const pick = (k, s) => all.filter(o => k.includes(o.it.kind) && inside(o.q, s)).reverse();
    const f = pick(['field'], 1)[0] || pick(['annot'], 2)[0]; if (f) return f.it;
    const t = pick(['text'], 1)[0] || pick(['text'], slop).sort((a, b) => Math.abs(y-a.q.y-a.q.h/2) - Math.abs(y-b.q.y-b.q.h/2))[0]; if (t) return t.it;
    const r = pick(['image', 'path', 'form'], 3).filter(o => !(o.it.kind === 'image' && o.q.w * o.q.h > this.pages[i].W * this.pages[i].H * .92 && all.some(t => t.it.mode === 3))).sort((a, b) => a.q.w*a.q.h - b.q.w*b.q.h)[0]; if (!r) return null;
    if (r.it.kind === 'form' && this.explode(i, r.it)) return this.hit(i, x, y, slop);
    return r.it;
  }
  // Groups (form XObjects) are opened up so that their contents can be edited. Undone if the page would look different.
  explode(i, it) {
    const p = this.page(i), form = it.objs[0], w = 400, h = Math.max(1, Math.round(400 * p.H / p.W)), before = this.render(i, w, h).data, m = getM(form), kids = [];
    if (this.solid.has(i + ':' + this.index(p, form)) || P.FPDFFormObj_CountObjects(form) < 1) return false;
    let idx = this.index(p, form); const first = idx;
    while (P.FPDFFormObj_CountObjects(form) > 0) { const k = P.FPDFFormObj_GetObject(form, 0); if (!P.FPDFFormObj_RemoveObject(form, k)) break; kids.push(k); }
    for (const k of kids) { P.FPDFPageObj_Transform(k, ...m); P.FPDFPageObj_TransformClipPath(k, ...m); P.FPDFPage_InsertObjectAtIndex(p.h, k, idx++); }
    P.FPDFPage_RemoveObject(p.h, form);
    const after = this.render(i, w, h).data; let diff = 0; for (let k = 0; k < after.length; k += 4) if (Math.abs(after[k] - before[k]) + Math.abs(after[k+1] - before[k+1]) + Math.abs(after[k+2] - before[k+2]) > 90) diff++;
    if (diff > w * h * .002) { kids.forEach(k => { P.FPDFPage_RemoveObject(p.h, k); P.FPDFPageObj_Destroy(k); }); p.dirty = false; throw Object.assign(new Error('regroup'), { solid: i + ':' + first }); }
    P.FPDFPageObj_Destroy(form); this.touch(p); return true;
  }
  index(p, o) { for (let k = 0, n = P.FPDFPage_CountObjects(p.h); k < n; k++) if (P.FPDFPage_GetObject(p.h, k) === o) return k; return P.FPDFPage_CountObjects(p.h); }
  touch(p) { p.dirty = true; p.items = null; }

  // ---- changing things -----------------------------------------------------
  std(fam, b, it, text) {
    if (!basic(text)) { const k = b ? 'Bold' : 'Regular', key = 'w' + k; if (wide[k]) { if (!this.fonts[key]) { const q = putBytes(wide[k]); this.fonts[key] = P.FPDFText_LoadFont(this.d, q, wide[k].length, 2, true); free(q); } return this.fonts[key]; } }
    const n = STD[fam][(b ? 1 : 0) + (it ? 2 : 0)]; return this.fonts[n] ||= P.FPDFText_LoadStandardFont(this.d, n);
  }
  editText(i, it) {        // start an editing session on a run of text
    const p = this.page(i), nm = fontName(it.font);
    const line = this.items(i).filter(o => o.kind === 'text' && o !== it && Math.abs(o.ang - it.ang) < .01 && Math.abs(o.v - it.v) < it.size * .2 && o.l > it.r - it.size * .4).sort((a, b) => a.l - b.l), follow = []; let r = it.r;
    for (const o of line) { if (o.l - r > it.size * 1.2) break; follow.push(...o.objs.map(q => [q, getM(q)])); r = o.r; }
    return { p, it, objs: it.objs, m: it.m, fs: it.fs, font: it.font, keep: P.FPDFPageObj_CreateTextObj(this.d, it.font, 1), chars: p.chars.get(it.font) || new Set(), fam: family(nm), fb: /bold|black|heavy|semib|demi/i.test(nm), fi: /ital|obliq/i.test(nm), follow, r: it.r, hidden: it.mode === 3, area: it.b,
      idx: this.index(p, it.objs[0]), style: { text: it.text, size: it.size, col: it.col, fam: 'orig', b: /bold|black|heavy|semib|demi/i.test(nm), i: /ital|obliq/i.test(nm) } };
  }
  endText(s) { if (s.keep) P.FPDFPageObj_Destroy(s.keep); s.keep = 0; }
  known(s, text) {
    const miss = [...text].filter(c => c !== '\n' && !s.chars.has(c)); if (!miss.length) return true;
    if (!P.FPDFFont_GetIsEmbedded(s.font) && STD[s.fam].includes(fontName(s.font))) return basic(text);
    if (!s.scanned) { s.scanned = true; for (let k = 0; k < Math.min(this.n, 30); k++) { const had = this.pages[k].h; this.items(k); for (const c of this.pages[k].chars.get(s.font) || []) s.chars.add(c); if (!had) this.unload(k); } }
    return miss.every(c => s.chars.has(c) || c === ' ');
  }
  applyText(s) {           // writes s.style into the page; returns true if a look-alike font was needed
    const { p, style: y } = s, scale = Math.hypot(s.m[2], s.m[3]) || 1, fs = y.size / scale, lines = y.text.split('\n'), fresh = [];
    if (s.hidden) { const b = s.area, pad = (b[3] - b[1]) * .22, c = s.paper || [255, 255, 255], o = P.FPDFPageObj_CreateNewPath(b[0] - 1, b[1] - pad); for (const [x, yy] of [[b[2] + 1, b[1] - pad], [b[2] + 1, b[3] + pad], [b[0] - 1, b[3] + pad]]) P.FPDFPath_LineTo(o, x, yy); P.FPDFPath_Close(o); P.FPDFPath_SetDrawMode(o, 1, false); P.FPDFPageObj_SetFillColor(o, ...c, 255); P.FPDFPage_InsertObjectAtIndex(p.h, o, s.idx++); s.hidden = false; s.follow = []; } // a word from a scan: the picture of it is covered first
    const own = y.fam === 'orig' && y.b === s.fb && y.i === s.fi && this.known(s, y.text);
    const put = own => lines.map((t, k) => {
      if (!t) return 0; const f = own ? s.font : this.std(y.fam === 'orig' ? s.fam : y.fam, y.b, y.i, t), o = P.FPDFPageObj_CreateTextObj(this.d, f, fs);
      if (!withStr(t, q => P.FPDFText_SetText(o, q))) { P.FPDFPageObj_Destroy(o); return -1; }
      const L = fs * 1.2 * k; setM(o, [s.m[0], s.m[1], s.m[2], s.m[3], s.m[4] - s.m[2] * L, s.m[5] - s.m[3] * L]); P.FPDFPageObj_SetFillColor(o, ...y.col); return o;
    });
    let res = put(own), used = own; if (own && res.includes(-1)) { res.forEach(o => o > 0 && P.FPDFPageObj_Destroy(o)); res = put(false); used = false; }
    let k = s.idx; for (const o of res) if (o > 0) { P.FPDFPage_InsertObjectAtIndex(p.h, o, k++); fresh.push(o); }
    for (const o of s.objs) { P.FPDFPage_RemoveObject(p.h, o); P.FPDFPageObj_Destroy(o); } s.objs = fresh;
    if (s.follow.length && fresh.length) {
      const a = Math.atan2(s.m[1], s.m[0]), c = Math.cos(a), n = Math.sin(a), b = bounds(fresh[0]), rr = Math.max(...[[b[0],b[1]],[b[2],b[3]],[b[0],b[3]],[b[2],b[1]]].map(q => q[0]*c + q[1]*n)), dx = rr - s.r;
      for (const [o, m] of s.follow) setM(o, [m[0], m[1], m[2], m[3], m[4] + dx * c, m[5] + dx * n]);
    }
    this.touch(p); return !used && y.fam === 'orig' && !s.isNew && y.b === s.fb && y.i === s.fi;
  }
  newText(i, x, y, size = 14) {
    const p = this.page(i), m = mul([1, 0, 0, -1, x, y], p.toPage);
    return { p, it: { kind: 'text' }, objs: [], m, fs: size, font: 0, keep: 0, chars: new Set(), fam: 'sans', fb: false, fi: false, follow: [], r: 0, idx: P.FPDFPage_CountObjects(p.h), isNew: true, style: { text: '', size, col: [16, 19, 28, 255], fam: 'sans', b: false, i: false } };
  }
  move(i, sel, view) {     // view: matrix in page-view points
    const p = this.page(i), t = mul(mul(p.toView, view), p.toPage);
    if (sel.kind === 'annot') {
      const q = [at(t, sel.b[0], sel.b[1]), at(t, sel.b[2], sel.b[3])]; sel.b = [Math.min(q[0][0],q[1][0]), Math.min(q[0][1],q[1][1]), Math.max(q[0][0],q[1][0]), Math.max(q[0][1],q[1][1])];
      const a = P.FPDFPage_GetAnnot(p.h, sel.ai); [sel.b[0], sel.b[3], sel.b[2], sel.b[1]].forEach((v, k) => M.setValue(R + k*4, v, 'float')); P.FPDFAnnot_SetRect(a, R); P.FPDFPage_CloseAnnot(a);
    }
    for (const o of sel.objs) { P.FPDFPageObj_Transform(o, ...t); P.FPDFPageObj_TransformClipPath(o, ...t); }
    if (sel.edit) { sel.edit.m = mul(sel.edit.m, t); sel.edit.follow = []; }
    this.touch(p);
  }
  remove(i, sel) {
    const p = this.page(i); if (sel.ai !== undefined) P.FPDFPage_RemoveAnnot(p.h, sel.ai);
    for (const o of sel.objs) { P.FPDFPage_RemoveObject(p.h, o); P.FPDFPageObj_Destroy(o); } this.touch(p);
  }
  setImage(o, blob, png) { const q = putBytes(blob); M.setValue(R, 0, 'i32'); const ok = (png ? P.EPDFImageObj_SetPng : P.EPDFImageObj_SetJpeg)(0, 0, o, q, blob.length); free(q); return ok; }
  addImage(i, bytes, png, x, y, w, h) {
    const p = this.page(i), o = P.FPDFPageObj_NewImageObj(this.d); if (!this.setImage(o, bytes, png)) { P.FPDFPageObj_Destroy(o); return null; }
    setM(o, mul([w, 0, 0, -h, x, y + h], p.toPage)); P.FPDFPage_InsertObject(p.h, o); this.touch(p); return { kind: 'image', objs: [o] };
  }
  swapImage(i, sel, bytes, png, ratio) { const o = sel.objs[0], m = getM(o); if (!this.setImage(o, bytes, png)) return false; const w = Math.hypot(m[0], m[1]), h = Math.hypot(m[2], m[3]), k = w / ratio / h; setM(o, [m[0], m[1], m[2]*k, m[3]*k, m[4] + m[2]*(1-k), m[5] + m[3]*(1-k)]); this.touch(this.page(i)); return true; }
  addPath(i, lines, { stroke, fill, width = 2, multiply, close, alpha = 255 }) { // lines: lists of view points
    const p = this.page(i); let o = 0;
    for (const l of lines) l.forEach((q, k) => { const [x, y] = at(p.toPage, ...q); if (!o) o = P.FPDFPageObj_CreateNewPath(x, y); else if (!k) P.FPDFPath_MoveTo(o, x, y); else P.FPDFPath_LineTo(o, x, y); });
    if (close) P.FPDFPath_Close(o); P.FPDFPath_SetDrawMode(o, fill ? 1 : 0, !!stroke); P.FPDFPageObj_SetLineCap(o, 1); P.FPDFPageObj_SetLineJoin(o, 1);
    if (stroke) { P.FPDFPageObj_SetStrokeColor(o, ...stroke, alpha); P.FPDFPageObj_SetStrokeWidth(o, width); } if (fill) P.FPDFPageObj_SetFillColor(o, ...fill, alpha);
    if (multiply) P.FPDFPageObj_SetBlendMode(o, 'Multiply'); P.FPDFPage_InsertObject(p.h, o); this.touch(p); return { kind: 'path', objs: [o] };
  }
  pathStyle(o) { P.FPDFPath_GetDrawMode(o, R, R+4); const fill = I(0) > 0, stroke = I(1) > 0; P.FPDFPageObj_GetStrokeWidth(o, R); return { fill, stroke, width: F(0), col: color(o, !fill) }; }
  setPath(i, o, c, width) { const s = this.pathStyle(o); if (c) { if (s.fill) P.FPDFPageObj_SetFillColor(o, ...c, color(o)[3]); else P.FPDFPageObj_SetStrokeColor(o, ...c, color(o, true)[3]); } if (width) P.FPDFPageObj_SetStrokeWidth(o, width); this.touch(this.page(i)); }
  field(i, it, act) {
    const p = this.page(i), x = (it.b[0] + it.b[2]) / 2, y = (it.b[1] + it.b[3]) / 2, f = this.form;
    if (act.click) { P.FORM_OnMouseMove(f, p.h, 0, x, y); P.FORM_OnLButtonDown(f, p.h, 0, x, y); P.FORM_OnLButtonUp(f, p.h, 0, x, y); }
    else { P.FORM_OnFocus(f, p.h, 0, x, y); if (act.index !== undefined) P.FORM_SetIndexSelected(f, p.h, act.index, true); else { P.FORM_SelectAllText(f, p.h); withStr(act.text, q => P.FORM_ReplaceSelection(f, p.h, q)); } }
    P.FORM_ForceToKillFocus(f); p.items = null;
  }
  // ---- notes, links, form fields --------------------------------------------
  make(i, st, q, f) { const p = this.page(i), a = P.EPDFPage_CreateAnnot(p.h, st); if (!a) return false; this.rect(a, p, q); P.FPDFAnnot_SetFlags(a, 4); f?.(a); P.FPDFPage_CloseAnnot(a); this.touch(p); return true; }
  rect(a, p, q) { const u = at(p.toPage, q.x, q.y), v = at(p.toPage, q.x + q.w, q.y + q.h); [Math.min(u[0], v[0]), Math.max(u[1], v[1]), Math.max(u[0], v[0]), Math.min(u[1], v[1])].forEach((n, k) => M.setValue(R + k * 4, n, 'float')); P.FPDFAnnot_SetRect(a, R); }
  note(i, x, y, text, by) { return this.make(i, 1, { x, y, w: 20, h: 20 }, a => { withStr(text, q => P.FPDFAnnot_SetStringValue(a, 'Contents', q)); withStr(by || 'Me', q => P.FPDFAnnot_SetStringValue(a, 'T', q)); withStr('D:' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + 'Z', q => P.FPDFAnnot_SetStringValue(a, 'M', q)); P.EPDFAnnot_SetColor(a, 0, 255, 211, 77); }); }
  annots(i) { const p = this.page(i), o = []; for (let k = 0, n = P.FPDFPage_GetAnnotCount(p.h); k < n; k++) { const a = P.FPDFPage_GetAnnot(p.h, k), st = P.FPDFAnnot_GetSubtype(a), str = key => readW((q, l) => P.FPDFAnnot_GetStringValue(a, key, q, l)); if (st !== 20 && P.FPDFAnnot_GetRect(a, R)) { const b = [F(0), F(3), F(2), F(1)], it = { ai: k, st, objs: [], b: [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])] }; it.text = st === 2 ? '' : str('Contents'); it.by = str('T'); if (st === 2) { const l = P.FPDFAnnot_GetLink(a), c = l && P.FPDFLink_GetAction(l); if (c) { const n = P.FPDFAction_GetURIPath(this.d, c, 0, 0); if (n > 1) { const q = mal(n + 1); P.FPDFAction_GetURIPath(this.d, c, q, n); it.url = M.UTF8ToString(q); free(q); } } const ds = l && P.FPDFLink_GetDest(this.d, l); if (ds) it.page = P.FPDFDest_GetDestPageIndex(this.d, ds); } it.q = this.box(i, it); o.push(it); } P.FPDFPage_CloseAnnot(a); } return o; }
  setNote(i, ai, text) { const p = this.page(i), a = P.FPDFPage_GetAnnot(p.h, ai); withStr(text, q => P.FPDFAnnot_SetStringValue(a, 'Contents', q)); P.FPDFPage_CloseAnnot(a); this.touch(p); }
  link(i, q, url) { return this.make(i, 2, q, a => { const s = putBytes(new Uint8Array([...new TextEncoder().encode(url), 0])); P.FPDFAnnot_SetURI(a, s); free(s); P.FPDFAnnot_SetBorder(a, 0, 0, 0); }); }
  addField(i, type, q, name, opts) { // 2 tick box, 4 drop-down, 6 text
    const p = this.page(i), a = withStr(name, s => P.EPDFPage_CreateFormField(p.h, this.form, type, s)); if (!a) return false; this.rect(a, p, q); P.FPDFAnnot_SetFlags(a, 4); P.EPDFAnnot_SetMKColor(a, 0, 110, 120, 140); P.EPDFAnnot_SetMKColor(a, 1, 238, 243, 255); P.EPDFAnnot_SetBorderStyle(a, 0, 1); P.EPDFAnnot_SetDefaultAppearance(a, type === 2 ? 13 : 4, type === 2 ? 0 : Math.max(7, Math.min(12, q.h * .62)), 0, 0, 0); if (opts) { const ps = opts.map(wstr), l = mal(ps.length * 4); ps.forEach((v, k) => M.setValue(l + k * 4, v, 'i32')); P.EPDFAnnot_SetFormFieldOptions(this.form, a, l, ps.length); ps.forEach(free); free(l); } if (opts === 0) P.FPDFAnnot_SetFormFieldFlags(this.form, a, 4096); P.EPDFAnnot_GenerateFormFieldAP(a); P.FPDFPage_CloseAnnot(a); this.touch(p); return true;
  }
  flatten() { let n = 0; for (let i = 0; i < this.n; i++) { const p = this.page(i); if (p.dirty) P.FPDFPage_GenerateContent(p.h); if (P.FPDFPage_Flatten(p.h, 0) === 1) n++; p.dirty = false; p.items = null; } return n; }
  background(i, col) { const p = this.page(i), q = [[0, 0], [p.W, 0], [p.W, p.H], [0, p.H]].map(v => at(p.toPage, ...v)), o = P.FPDFPageObj_CreateNewPath(...q[0]); q.slice(1).forEach(v => P.FPDFPath_LineTo(o, ...v)); P.FPDFPath_Close(o); P.FPDFPath_SetDrawMode(o, 1, false); P.FPDFPageObj_SetFillColor(o, ...col, 255); P.FPDFPage_InsertObjectAtIndex(p.h, o, 0); this.touch(p); }
  marks() { const o = [], walk = (b, lv) => { for (let k = 0; b && k < 800; k++, b = P.FPDFBookmark_GetNextSibling(this.d, b)) { const d = P.FPDFBookmark_GetDest(this.d, b); let pg = d ? P.FPDFDest_GetDestPageIndex(this.d, d) : -1; if (!d) { const a = P.FPDFBookmark_GetAction(b), e = a && P.FPDFAction_GetDest(this.d, a); if (e) pg = P.FPDFDest_GetDestPageIndex(this.d, e); } o.push({ t: readW((q, l) => P.FPDFBookmark_GetTitle(b, q, l)), page: pg, lv, b }); if (lv < 6) walk(P.FPDFBookmark_GetFirstChild(this.d, b), lv + 1); } }; walk(P.FPDFBookmark_GetFirstChild(this.d, 0), 0); return o; }
  addMark(i, title) { const p = this.page(i), b = withStr(title, q => P.EPDFBookmark_Create(this.d, q)); if (!b) return false; const d = P.EPDFDest_CreateXYZ(p.h, true, 0, true, p.H, false, 0); return !!P.EPDFBookmark_SetDest(this.d, b, d); }
  dropMark(b) { return P.EPDFBookmark_Delete(this.d, b); }
  details(set) { const K = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer']; if (set) { for (const k of Object.keys(set)) withStr(set[k], q => P.EPDF_SetMetaText(this.d, k, q)); return; } return Object.fromEntries(K.map(k => [k, readW((q, l) => P.FPDF_GetMetaText(this.d, k, q, l))])); }
  nup(w, h, x, y) { const d = P.FPDF_ImportNPagesToOne(this.d, w, h, x, y); if (!d) return null; const b = bytesOf(d); P.FPDF_CloseDocument(d); return b; }
  // ---- whole pages ----------------------------------------------------------
  closePages() { this.pages.forEach(p => { if (p.h && p.dirty) P.FPDFPage_GenerateContent(p.h); p.dirty = false; this.unload(p.i); }); }
  pageOp(op, i, arg) {
    this.closePages();
    if (op === 'del') P.FPDFPage_Delete(this.d, i);
    if (op === 'add') { const s = this.pages[i]; P.FPDF_ClosePage(P.FPDFPage_New(this.d, i + 1, s.W, s.H)); }
    if (op === 'rot') { const h = P.FPDF_LoadPage(this.d, i); P.FPDFPage_SetRotation(h, (P.FPDFPage_GetRotation(h) + 1) % 4); P.FPDF_ClosePage(h); }
    if (op === 'move') { M.setValue(R, i, 'i32'); P.FPDF_MovePages(this.d, R, 1, arg); }
    if (op === 'join') { const { b = arg, at = this.n, range = '', pwd = '' } = arg.b ? arg : {}, pb = Doc.plain(b, pwd), q = putBytes(pb), s = P.FPDF_LoadMemDocument(q, pb.length, pb === b ? pwd : ''); const ok = s && P.FPDF_ImportPages(this.d, s, range, at); if (s) P.FPDF_CloseDocument(s); free(q); if (!ok) throw new Error('join'); }
  }
}
function bytesOf(d) {
  const w = P.PDFiumExt_OpenFileWriter(); P.PDFiumExt_SaveAsCopy(d, w); const n = P.PDFiumExt_GetFileWriterSize(w), q = mal(n);
  P.PDFiumExt_GetFileWriterData(w, q, n); const b = M.HEAPU8.slice(q, q + n); free(q); P.PDFiumExt_CloseFileWriter(w); return b;
}
