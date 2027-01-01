// Rich text editing shared by the word processor and the slides: formatting, undo, clean paste, find.
import { el } from './ui.js';
export const FONTS = ['Calibri', 'Aptos', 'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Cambria', 'Garamond', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Century Gothic', 'Segoe UI', 'Impact', 'Comic Sans MS', 'Courier New', 'Consolas'];
export const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 96];
const BLOCK = 'P,H1,H2,H3,H4,H5,H6,LI,BLOCKQUOTE,PRE,TD,TH,DIV';
const fix = f => /serif|mono|,/.test(f) ? f : `"${f}", ${/times|georgia|cambria|garamond/i.test(f) ? 'serif' : /courier|consolas/i.test(f) ? 'monospace' : f === 'Calibri' ? 'Carlito, Candara, "Segoe UI", sans-serif' : 'sans-serif'}`;
export const hexOf = c => { const m = /(\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?/.exec(c || ''); return !m || m[4] === '0' ? '' : '#' + [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, '0')).join(''); };

const TAGS = new Set('P H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE TABLE THEAD TBODY TFOOT TR TD TH COLGROUP COL B STRONG I EM U S STRIKE DEL SUB SUP SPAN FONT A BR IMG DIV HR CODE MARK SMALL'.split(' ')), DROP = new Set('SCRIPT STYLE META LINK TITLE HEAD IFRAME OBJECT EMBED SVG MATH TEMPLATE NOSCRIPT INPUT BUTTON SELECT TEXTAREA FORM XML'.split(' '));
const PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color', 'text-decoration-line', 'text-align', 'text-indent', 'line-height', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'vertical-align', 'width', 'height', 'float', 'text-transform', 'list-style-type', 'border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'padding-left', 'letter-spacing'];
const CLS = /^(title|subtitle|nospace|pbreak|toc|toc[123]|quote|sigimg|check|noborder|cmt|cols|dropc|fn|tins|tdel|ink|cite|bib)$/;
export function clean(html, own) { // returns safe markup made only of known tags and styles
  const doc = new DOMParser().parseFromString(html, 'text/html'), walk = n => {
    if (n.nodeType === 3) return own ? n.data : n.data.replace(/[\r\n]+/g, ' '); if (n.nodeType !== 1) return null; const t = n.tagName.toUpperCase(); if (DROP.has(t)) return null;
    const kids = [...n.childNodes].map(walk).flat().filter(k => k !== null); if (!TAGS.has(t)) { if (/^(SECTION|ARTICLE|MAIN|HEADER|FOOTER|CENTER|ADDRESS|DD|DT|FIGURE)$/.test(t)) return el('p', {}, kids); return kids; }
    const e = document.createElement(/^(STRIKE|DEL)$/.test(t) ? 's' : t === 'FONT' ? 'span' : t === 'DIV' && !/pbreak|toc|cols|bib/.test(n.className) ? (n.querySelector('p,div,table,ul,ol,h1,h2,h3,h4,h5,h6') ? 'div' : 'p') : t);
    for (const p of PROPS) { const v = n.style.getPropertyValue(p); if (v && !/url|expression|var\(|windowtext/i.test(v) && !(p === 'background-color' && v === 'transparent')) { if (!own && /^(width|height)$/.test(p) && !/^(TD|TH|TABLE|IMG|COL)$/.test(t)) continue; e.style.setProperty(p, v); } }
    if (t === 'FONT') { if (n.color) e.style.color = n.color; if (n.face) e.style.fontFamily = n.face; }
    for (const a of ['colspan', 'rowspan', 'start', 'span']) if (n.hasAttribute(a)) e.setAttribute(a, parseInt(n.getAttribute(a)) || 1); for (const a of ['width', 'height']) if (n.hasAttribute(a) && /^(IMG|TD|TH|TABLE|COL)$/.test(t)) { const v = parseFloat(n.getAttribute(a)); if (v && !e.style[a]) e.style[a] = v + (/%/.test(n.getAttribute(a)) ? '%' : 'px'); }
    for (const c of n.classList) if (CLS.test(c)) e.classList.add(c); if (e.classList.contains('pbreak')) { e.contentEditable = 'false'; return e; }
    if (t === 'A') { const h = n.getAttribute('href') || ''; if (/^(https?:|mailto:|tel:|#)/i.test(h)) e.setAttribute('href', h); if (own && n.id) e.id = n.id; } if (own && /^(H[1-6]|P)$/.test(t) && n.id) e.id = n.id; if (own) for (const k of ['f', 'n', 'by', 't', 's']) if (n.dataset[k]) e.dataset[k] = n.dataset[k]; if (!own) for (const k of ['fn', 'tins', 'tdel', 'ink', 'cite', 'cols', 'bib']) e.classList.remove(k); if (own && t === 'SPAN' && /^\d+$/.test(n.dataset.c || '')) e.dataset.c = n.dataset.c; else if (!own) e.classList.remove('cmt');
    if (t === 'IMG') { const s = n.getAttribute('src') || ''; if (!/^data:image\/(png|jpe?g|gif|webp);/i.test(s) && !(own && /^blob:/.test(s))) return null; e.src = s; e.alt = n.alt || ''; if (own) { if (n.dataset.d) e.dataset.d = n.dataset.d; for (const k of ['left', 'top']) if (n.style[k]) e.style[k] = n.style[k]; } }
    e.append(...kids); return e;
  };
  const box = el('div'); box.append(...[...doc.body.childNodes].map(walk).flat().filter(k => k !== null));
  for (const d of [...box.querySelectorAll('div:not(.pbreak):not(.toc):not(.cols):not(.bib)')]) d.replaceWith(...d.childNodes); return box;
}

export class Rich {
  constructor(root, { changed, state }) {
    this.root = root; this.onchange = changed || (() => {}); this.onstate = state || (() => {}); this.stack = []; this.pos = -1; this.range = null;
    this.sc = () => { const s = getSelection(); if (s.rangeCount && root.contains(s.anchorNode) && root.contains(s.focusNode)) { this.range = s.getRangeAt(0).cloneRange(); this.onstate(); } }; document.addEventListener('selectionchange', this.sc);
    root.addEventListener('input', e => { this.sync(); this.tidy(); this.touch(/^insert(Text|Composition)/.test(e.inputType) || /^delete/.test(e.inputType) ? 'type' : 'x', true); });
    root.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); } if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); } });
    root.addEventListener('paste', e => this.paste(e)); root.addEventListener('drop', e => { if (e.dataTransfer.types.includes('Files')) return; const h = e.dataTransfer.getData('text/html'); if (h && !this.own) { } });
  }
  destroy() { document.removeEventListener('selectionchange', this.sc); clearTimeout(this.tm); }
  reset() { this.stack = [this.snap()]; this.pos = 0; }
  sync() { const s = getSelection(); if (s.rangeCount && document.activeElement === this.root && this.root.contains(s.anchorNode) && this.root.contains(s.focusNode)) this.range = s.getRangeAt(0).cloneRange(); }
  focus() { if (!this.root.isContentEditable) return; this.root.focus({ preventScroll: true }); if (this.range && this.root.contains(this.range.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(this.range); } }
  get inside() { return this.range && this.root.contains(this.range.startContainer); }
  // ---- undo ----
  path(n) { const p = []; while (n && n !== this.root) { p.unshift([...n.parentNode.childNodes].indexOf(n)); n = n.parentNode; } return p; }
  snap() { this.sync(); const r = this.range; return { html: this.root.innerHTML, sel: r && this.inside ? [this.path(r.startContainer), r.startOffset, this.path(r.endContainer), r.endOffset] : null }; }
  touch(kind = 'x', quick) { this.onchange(kind === 'type' || quick); clearTimeout(this.tm); this.pending = true; if (kind !== 'type') this.commit(); else this.tm = setTimeout(() => this.commit(), 450); }
  commit() { clearTimeout(this.tm); if (!this.pending) return; this.pending = false; const s = this.snap(); if (this.stack[this.pos]?.html === s.html) return; this.stack.length = this.pos + 1; this.stack.push(s); let size = this.stack.reduce((a, x) => a + x.html.length, 0); while (this.stack.length > 2 && (this.stack.length > 120 || size > 3e7)) size -= this.stack.shift().html.length; this.pos = this.stack.length - 1; }
  go(d) { this.commit(); const s = this.stack[this.pos + d]; if (!s) return false; this.pos += d; this.root.innerHTML = s.html; const at = p => p.reduce((n, i) => n?.childNodes[i] || n, this.root); if (s.sel) try { const r = document.createRange(); r.setStart(at(s.sel[0]), s.sel[1]); r.setEnd(at(s.sel[2]), s.sel[3]); this.range = r; this.focus(); } catch {} this.onchange(); this.onstate(); return true; }
  undo() { return this.go(-1); } redo() { return this.go(1); }
  get canUndo() { return this.pos > 0 || this.pending; } get canRedo() { return this.pos < this.stack.length - 1 && !this.pending; }
  // ---- formatting ----
  cmd(c, v) { this.sync(); this.focus(); document.execCommand('styleWithCSS', false, c !== 'createLink'); document.execCommand(c, false, v); this.tidy(); this.touch(); this.onstate(); }
  is(c) { try { return this.inside && document.queryCommandState(c); } catch { return false; } }
  tidy() { if (!this.px) return; for (const e of this.root.querySelectorAll('[style*="xxx-large"],font[size="7"]')) { e.removeAttribute('size'); e.style.fontSize = this.px; } }
  size(pt) { pt = Math.max(1, Math.min(400, +pt || 11)); this.px = pt + 'pt'; this.cmd('fontSize', 7); }
  font(f) { this.cmd('fontName', f); for (const e of this.root.querySelectorAll('font[face]')) { e.style.fontFamily = e.getAttribute('face'); e.removeAttribute('face'); } }
  here() { const n = this.range?.startContainer; if (!n || !this.inside) return this.root; if (!this.range.collapsed && n.nodeType === 3 && this.range.startOffset === n.data.length) { const w = document.createTreeWalker(this.root, 4); w.currentNode = n; const t = w.nextNode(); if (t) return t.parentElement; } return n.nodeType === 1 ? (n.childNodes[this.range.startOffset]?.nodeType === 1 && !/IMG|BR/.test(n.childNodes[this.range.startOffset].tagName) ? n.childNodes[this.range.startOffset] : n) : n.parentElement; }
  cs() { return getComputedStyle(this.here()); }
  get curSize() { try { if (this.range?.collapsed && this.px && /7/.test(document.queryCommandValue('fontSize')) && parseFloat(this.cs().fontSize) * .75 !== parseFloat(this.px)) return parseFloat(this.px); } catch {} return Math.round(parseFloat(this.cs().fontSize) * 7.5) / 10; }
  get curFont() { let v = ''; try { v = this.range?.collapsed && document.activeElement === this.root ? document.queryCommandValue('fontName') : ''; } catch {} return (v || this.cs().fontFamily).split(',')[0].replace(/["']/g, '').trim(); }
  step(d) { const s = this.curSize, l = SIZES; this.size(d > 0 ? l.find(x => x > s) || s + 10 : [...l].reverse().find(x => x < s) || Math.max(1, s - 1)); }
  blocks() {
    if (!this.inside) return []; const r = this.range, out = []; let a = r.startContainer; while (a !== this.root && !(a.nodeType === 1 && a.matches(BLOCK))) a = a.parentNode;
    if (r.collapsed) return a === this.root ? [] : [a]; for (const b of this.root.querySelectorAll(BLOCK)) if (r.intersectsNode(b) && ![...b.children].some(c => c.matches(BLOCK) && !/^(UL|OL)$/.test(c.tagName))) out.push(b);
    if (out.length > 1) { const e = document.createRange(); e.selectNodeContents(out.at(-1)); e.collapse(true); if (r.comparePoint(e.startContainer, e.startOffset) === 0 && r.endOffset === 0 && r.compareBoundaryPoints(Range.END_TO_END, e) === 0) out.pop(); } return out.length ? out : a === this.root ? [] : [a];
  }
  style(f) { this.sync(); this.focus(); this.wrap(); for (const b of this.blocks()) f(b); this.touch(); this.onstate(); }
  wrap() { if (this.inside && !this.blocks().length) document.execCommand('formatBlock', false, 'p'); }
  insert(html) { this.sync(); this.focus(); document.execCommand('insertHTML', false, html); this.touch(); }
  text(t) { this.sync(); this.focus(); document.execCommand('insertText', false, t); this.touch(); }
  paste(e) {
    e.preventDefault(); const d = e.clipboardData, h = d.getData('text/html'), f = [...d.files].find(x => /^image\//.test(x.type)); if (f && !h) return this.onimage?.(f); if (h && !this.plain) { const b = clean(h); this.onpaste?.(b); this.insert(b.innerHTML); } else { const t = d.getData('text/plain'); this.plain = false; if (/\n/.test(t)) this.insert(t.replace(/\r/g, '').split('\n').map(l => `<p>${el('i', { textContent: l }).innerHTML || '<br>'}</p>`).join('')); else this.text(t); }
  }
  // ---- format painter ----
  pick() { const c = this.cs(), b = this.blocks()[0]; this.brush = { css: { fontFamily: c.fontFamily, fontSize: parseFloat(c.fontSize) * .75 + 'pt', fontWeight: c.fontWeight, fontStyle: c.fontStyle, color: c.color, textDecorationLine: this.is('underline') ? 'underline' : 'none', backgroundColor: c.backgroundColor }, tag: b?.tagName, cls: b?.className, align: b && getComputedStyle(b).textAlign }; }
  brushOn() { if (!this.brush || !this.inside) return; this.focus(); if (this.range.collapsed) this.word(); if (this.range.collapsed) return; this.span(this.brush.css); }
  span(css) { const mark = 'rgb(1, 2, 3)'; document.execCommand('styleWithCSS', false, true); document.execCommand('removeFormat'); document.execCommand('foreColor', false, mark); for (const e of this.root.querySelectorAll('[style*="rgb(1, 2, 3)"],font[color="#010203"]')) { e.removeAttribute('color'); Object.assign(e.style, css); } this.touch(); }
  word() { const s = getSelection(); s.modify?.('move', 'backward', 'word'); s.modify?.('extend', 'forward', 'word'); while (/\s$/.test(s.toString()) && s.toString().length) s.modify('extend', 'backward', 'character'); if (s.rangeCount) this.range = s.getRangeAt(0).cloneRange(); }
  changeCase(k) { this.sync(); this.focus(); if (this.range.collapsed) this.word(); const t = this.range.toString(); if (!t) return; const m = k || (t === t.toUpperCase() ? 'lower' : t === t.toLowerCase() ? 'title' : 'upper'), w = document.createTreeWalker(this.range.commonAncestorContainer.nodeType === 3 ? this.range.commonAncestorContainer.parentNode : this.range.commonAncestorContainer, 4), r = this.range, todo = []; while (w.nextNode()) if (r.intersectsNode(w.currentNode)) todo.push(w.currentNode);
    const [sn, so, en, eo] = [r.startContainer, r.startOffset, r.endContainer, r.endOffset]; let start = true; for (const n of todo) { const a = n === sn ? so : 0, b = n === en ? eo : n.data.length; let s = n.data.slice(a, b); if (m === 'upper') s = s.toUpperCase(); else if (m === 'lower') s = s.toLowerCase(); else if (m === 'title') s = s.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (x, p, c) => p + c.toUpperCase()); else if (m === 'toggle') s = [...s].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''); else if (m === 'sentence') s = s.toLowerCase().replace(start ? /(^\s*|[.!?]\s+)(\p{L})/gu : /([.!?]\s+)(\p{L})/gu, (x, p, c) => p + c.toUpperCase()); start = false; n.replaceData(a, b - a, s); }
    try { const q = document.createRange(); q.setStart(sn, so); q.setEnd(en, Math.min(eo, en.length ?? eo)); this.range = q; this.focus(); } catch {} this.touch(); }
  // ---- find ----
  find(q, { cs, whole } = {}) { const out = []; if (!q) return out; const n = cs ? q : q.toLowerCase(); for (const b of this.root.querySelectorAll(BLOCK)) { if ([...b.children].some(c => c.matches(BLOCK + ',UL,OL,TABLE') && b.tagName !== 'LI')) continue; const w = document.createTreeWalker(b, 4, { acceptNode: t => t.parentElement.closest(BLOCK) === b ? 1 : 2 }), parts = []; let s = ''; while (w.nextNode()) { parts.push([s.length, w.currentNode]); s += w.currentNode.data; } const h = cs ? s : s.toLowerCase(); let i = -1; while ((i = h.indexOf(n, i + 1)) >= 0) { if (whole && (/[\p{L}\p{N}]/u.test(s[i - 1] || '') || /[\p{L}\p{N}]/u.test(s[i + n.length] || ''))) continue; const at = k => { let p = parts[0]; for (const x of parts) if (x[0] <= k) p = x; else break; return [p[1], k - p[0]]; }, r = document.createRange(), e = at(i + n.length - 1); r.setStart(...at(i)); r.setEnd(e[0], e[1] + 1); out.push(r); i += n.length - 1; } } return out; }
  select(r) { this.range = r.cloneRange(); this.focus(); }
  static mark(name, ranges) { if (!CSS.highlights) return; ranges.length ? CSS.highlights.set(name, new Highlight(...ranges)) : CSS.highlights.delete(name); }
}
export const fontStack = fix;
// The ribbon groups for fonts and paragraphs are the same in both programs.
export function fontGroup(R, extra = {}) {
  return { g: 'Font', rows: [[{ combo: FONTS, css: 1, w: 122, l: 'Font', v: () => R.curFont, f: v => R.font(fix(v)) }, { combo: SIZES, w: 40, l: 'Font size', v: () => R.curSize, f: v => R.size(v) }, { i: 'grow', l: 'Increase font size', k: 'Ctrl+Shift+>', f: () => R.step(1) }, { i: 'shrink', l: 'Decrease font size', k: 'Ctrl+Shift+<', f: () => R.step(-1) }, { i: 'acase', l: 'Change case', k: 'Shift+F3', menu: () => [['sentence', 'Sentence case.'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Capitalize Each Word'], ['toggle', 'tOGGLE cASE']].map(([k, l]) => ({ l, f: () => R.changeCase(k) })) }, { i: 'clear', l: 'Clear formatting', k: 'Ctrl+Space', f: () => R.cmd('removeFormat') }],
    [{ i: 'bold', l: 'Bold', k: 'Ctrl+B', f: () => R.cmd('bold'), on: () => R.is('bold') }, { i: 'italic', l: 'Italic', k: 'Ctrl+I', f: () => R.cmd('italic'), on: () => R.is('italic') }, { i: 'under', l: 'Underline', k: 'Ctrl+U', f: () => R.cmd('underline'), on: () => R.is('underline') }, { i: 'strike', l: 'Strikethrough', f: () => R.cmd('strikeThrough'), on: () => R.is('strikeThrough') }, { i: 'sub', l: 'Subscript', k: 'Ctrl+=', f: () => R.cmd('subscript'), on: () => R.is('subscript') }, { i: 'sup', l: 'Superscript', k: 'Ctrl+Shift++', f: () => R.cmd('superscript'), on: () => R.is('superscript') }, { i: 'hi', l: 'Highlight', col: '#ffff00', none: 'No highlight', f: c => R.cmd('hiliteColor', c || 'transparent') }, { i: 'color', l: 'Font color', col: '#c00000', none: 'Automatic', f: c => R.cmd('foreColor', c || extra.auto || '#000000') }]] };
}
export function richKey(R, k) { // shortcuts that are the same in both programs
  const m = { 'Ctrl+B': ['bold'], 'Ctrl+I': ['italic'], 'Ctrl+U': ['underline'], 'Ctrl+=': ['subscript'], 'Ctrl+Shift++': ['superscript'], 'Ctrl+Shift+=': ['superscript'], 'Ctrl+L': ['justifyLeft'], 'Ctrl+E': ['justifyCenter'], 'Ctrl+R': ['justifyRight'], 'Ctrl+J': ['justifyFull'], 'Ctrl+ ': ['removeFormat'] }[k]; if (m) return R.cmd(...m), true;
  if (k === 'Ctrl+Z') return R.undo(), true; if (k === 'Ctrl+Y' || k === 'Ctrl+Shift+Z') return R.redo(), true; if (/^Ctrl\+Shift\+[>.]$/.test(k)) return R.step(1), true; if (/^Ctrl\+Shift\+[<,]$/.test(k)) return R.step(-1), true;
  if (k === 'Ctrl+]') return R.size(R.curSize + 1), true; if (k === 'Ctrl+[') return R.size(R.curSize - 1), true; if (k === 'Shift+F3') return R.changeCase(), true; if (k === 'Ctrl+Shift+A') return R.changeCase(R.range?.toString() === R.range?.toString().toUpperCase() ? 'lower' : 'upper'), true;
  if (k === 'Ctrl+Shift+C') return R.pick(), true; if (k === 'Ctrl+Alt+V' || k === 'Ctrl+Shift+V') { if (R.brush && k === 'Ctrl+Shift+V') return R.brushOn(), true; R.plain = true; return false; } return false;
}
