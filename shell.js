// The app around the editors: start screen, tabs, windows, split screen, files and sign-in.
import { el, icon, toast, menu, form, confirm, dialog, debounce, combo, touch, pickFile, fileBytes, isMac } from './ui.js';
import { check, install, onfound, version, canUpdate } from './update.js';
import * as U from './update.js';
const extras = () => import('./extras.js');
import { repo, sync, pull, native, inClaude, start as startSync, driveReady, driveSave, driveList, driveGet, configured } from './sync.js';
import * as S from './store.js';
import { watch, shelf, account, login, hooks, pad, padFile, closeSignatures } from './sign.js';

const $ = id => document.getElementById(id), LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
export const KINDS = {
  word: { n: 'Document', c: 'Write', ext: 'docx', col: '#1d4ed8', dark: '#8fb0ff', blank: 'Blank document', load: () => import('./word.js') },
  sheet: { n: 'Spreadsheet', c: 'Sheets', ext: 'xlsx', col: '#15803d', dark: '#6fdc94', blank: 'Blank spreadsheet', load: () => import('./sheet.js') },
  slides: { n: 'Presentation', c: 'Slides', ext: 'pptx', col: '#c2410c', dark: '#ffa67a', blank: 'Blank presentation', load: () => import('./slides.js') },
  pdf: { n: 'PDF', c: 'PDF', ext: 'pdf', col: '#b91c1c', dark: '#ff9d9d', blank: 'Blank PDF', load: () => import('./pdf.js') } };
const EXT = { docx: 'word', txt: 'word', html: 'word', htm: 'word', md: 'word', xlsx: 'sheet', csv: 'sheet', tsv: 'sheet', pptx: 'slides', pdf: 'pdf' }, ACCEPT = Object.keys(EXT).map(e => '.' + e).join(',');
const opts = Object.assign({ mode: 'tabs', theme: 'auto' }, LS('opts') || {}), docs = new Map(), only = new URLSearchParams(location.search).get('doc');
let panes = ['home'], ap = 0, dir = 'v', ratio = .5, z = 10, seq = 0;
const leaving = startSync(), narrow = () => innerWidth < 760, active = () => docs.get(panes[ap]), windows = () => opts.mode === 'windows' && !narrow();
const glyph = k => { const g = el('span', { className: 'glyph', textContent: k === 'pdf' ? 'P' : { word: 'W', sheet: 'S', slides: 'S' }[k] }); g.style.background = KINDS[k].col; g.replaceChildren(icon({ word: 'doc', sheet: 'table', slides: 'slide', pdf: 'sign' }[k])); return g; };

// ---------- documents ----------
function add(d) {
  d.view = el('section', { className: 'view k-' + d.kind, ariaLabel: d.name }); d.view.style.setProperty('--k', `light-dark(${KINDS[d.kind].col},${KINDS[d.kind].dark})`); d.view.style.setProperty('--kf', KINDS[d.kind].col);
  d.bar = el('div', { className: 'wbar' }, glyph(d.kind), d.wt = el('span', { textContent: d.name }), ...[['minus', 'Minimize', () => { d.min = true; panes[ap] === d.id && (panes[ap] = 'home'); const n = [...docs.values()].filter(x => !x.min).sort((a, b) => b.z - a.z)[0]; n ? show(n.id) : layout(); }], ['max', 'Maximize', () => { d.max = !d.max; layout(); }], ['x', 'Close', () => close(d)]].map(([i, l, f]) => el('button', { title: l, ariaLabel: l + ' window', onclick: f }, icon(i)))); dragWin(d);
  d.root = el('div', { className: 'ed' }); d.grip = el('i', { className: 'grip' }); gripWin(d); d.view.append(d.bar, d.root, d.grip);
  d.view.addEventListener('pointerdown', () => { if (panes[ap] !== d.id) { const p = panes.indexOf(d.id); if (p >= 0 && !windows()) { ap = p; focus(); } else if (windows()) show(d.id, true); } }, true);
  docs.set(d.id, d); $('stage').append(d.view); return d;
}
const nextName = k => { const b = KINDS[k].n; let n = 1; while ([...docs.values()].some(d => d.name === b + n)) n++; return b + n; };
const create = (kind, name, o = {}) => show(add({ id: Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6), kind, name: name || nextName(kind), t: Date.now(), ...o }).id);
async function ready(d) {                    // the editor itself is loaded the first time a tab is shown
  return d.ready ||= (async () => {
    const wait = setTimeout(() => d.root.classList.add('wait'), 150);
    try {
      const m = await KINDS[d.kind].load(), host = { root: d.root, doc: d, changed: () => { if (!d.dirty && d.ed) S.getDoc(d.id).then(x => { d.base = x || null; }).catch(() => {}); d.dirty = true; d.rev = (d.rev || 0) + 1; auto(d); mark(d); if (d.as) { asState(d, 'wait'); d.asRun ||= { flush() { if (!d.ast) return; clearTimeout(d.ast); d.ast = 0; autosave(d); } }; clearTimeout(d.ast); d.ast = setTimeout(() => idle(() => d.asRun.flush()), Math.max(2000, Math.min(30000, (d.ascost || 0) * 10))); } }, file: () => fileMenu(d), save: () => save(d), extras, docs, quick: x => [{ node: asSwitch(d) }, { i: 'save', l: 'Save', k: 'Ctrl+S', f: () => save(d) }, ...x], autosave: () => asSwitch(d), help: () => helpTab(d), windows: () => winGroup(d), print: () => print(d), print2pdf: () => toPdf(d), saveAs: () => saveAs(d), undoBtn: () => {}, rename: n => rename(d, n), newDoc: (k, n, o) => create(k, n, o) };
      const ed = await m.mount(host); let data;
      if (d.bytes) { const big = d.bytes.length > 1e6; await ed.load(d.bytes, d.ext || KINDS[d.kind].ext); d.bytes = null; d.ed = ed; big ? setTimeout(() => idle(() => d.kept || persist(d)), 1200) : persist(d); }
      else if (!d.fresh && (data = await S.getDoc(d.id))) { await ed.restore(data); d.ed = ed; extras().then(async x => { const l = await x.versions(d.id); if (!l.length || d.t > l[0].t + 6e4) await x.keepVersion(d, data); }).catch(() => {}); } else { await ed.blank?.(d.seed); d.ed = ed; if (d.seed) { d.seed = null; persist(d); } }
    } catch (e) { console.error(e); d.root.replaceChildren(el('div', { className: 'fail' }, el('p', { textContent: e?.code === 'cancel' ? 'This file was not opened.' : navigator.onLine ? 'This file could not be opened. It may be damaged or in an older format.' : 'This part of the app is not on the device yet. Connect once and try again.' }), el('button', { textContent: 'Close', onclick: () => close(d, true) }))); d.broken = true; }
    clearTimeout(wait); d.root.classList.remove('wait'); if (panes[ap] === d.id) focus();
  })();
}
const meta = d => ({ id: d.id, kind: d.kind, name: d.name, t: d.t, drive: d.drive || '', as: !!d.as && !!(d.drive || d.handle || d.uri), handle: d.handle || null, uri: d.uri || '', original: !!d.original, okd: !!d.okd, saved: !!d.saved, lossy: !!d.lossy, dirty: !!d.dirty, opened: !!d.opened });
async function persist(d) { if (!d.ed || d.gone) return; const rev = d.rev; d.t = Date.now(); try { const a = performance.now(), data = await d.ed.snapshot(), put = S.putDoc(meta(d), data); d.cost = performance.now() - a; await put; if (rev === d.rev) d.kept = true; if (d.rev && Date.now() - (d.vt || 0) > 3e5) { d.vt = Date.now(); extras().then(x => x.keepVersion(d, data)).catch(() => {}); } } catch (e) { console.warn(e); if (!d.warned) { d.warned = true; toast('This device has no room for automatic saving. Save your work to a file.', 7000); } } }
const idle = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f);
const auto = d => { d.auto ||= { flush() { if (!d.at) return; clearTimeout(d.at); d.at = 0; persist(d); } }; clearTimeout(d.at); d.at = setTimeout(() => idle(() => d.auto.flush()), Math.max(900, Math.min(12000, (d.cost || 0) * 30))); };
const flush = () => { for (const d of docs.values()) { d.auto?.flush(); d.asRun?.flush(); } };
hooks.beforeLeave = async () => { for (const d of docs.values()) if (d.dirty) await persist(d); session(); };
function rename(d, n) { d.name = n; d.wt.textContent = n; mark(d); S.putDoc(meta(d)).catch(() => {}); tabs(); }
function mark(d) { const t = $('tabs').querySelector(`[data-id="${d.id}"]`); t?.classList.toggle('dirty', !!d.dirty); document.title = (active()?.name || 'Hearth Office') + (active() ? ' - Hearth Office' : ''); }
async function leave(d) { // true when the document may be closed
  if (!d.dirty || !d.ed || d.as && canWrite(d)) return true; show(d.id);
  const kept = !!(d.handle || d.uri || d.drive || d.saved), v = await dialog(`Save changes to “${d.name}”?`, el('p', { textContent: kept ? 'If you don’t save, the file stays the way it was before your latest changes.' : 'If you don’t save, this document is thrown away. Save puts it on your device as a file.' }), [['Cancel', ''], ['Don’t save', 'no'], ['Save', 'yes', 1]]);
  if (v === 'yes') { await save(d); return !d.dirty; } if (v !== 'no') return false;
  d.auto?.flush(); d.drop = true; if (kept && d.base) { const m = { ...meta(d), dirty: false }; d.gone = true; await S.putDoc(m, d.base); } else { d.gone = true; await S.dropDoc(d.id); extras().then(x => x.dropVersions(d.id)).catch(() => {}); } return true;
}
async function close(d, now) {
  if (!now && !await leave(d)) return false;
  if (!now && d.ed && !d.drop) { if (d.as && d.dirty && canWrite(d)) await autosave(d); await persist(d); } // closing never loses work: it stays under Recent
  d.gone = true; docs.delete(d.id); d.ed?.destroy?.(); d.view.remove();
  panes = panes.map(p => p === d.id ? null : p); const left = [...docs.keys()].filter(i => !panes.includes(i) && !docs.get(i).min); panes = panes.map(p => p || left.pop() || 'home'); if (panes.length > 1 && panes[0] === panes[1]) panes = [panes[0]]; ap = Math.min(ap, panes.length - 1); if (only && !docs.size) return window.close(); layout(); focus();
}

// ---------- files ----------
const split = n => { const m = /^(.*)\.([^.]+)$/.exec(n); return m ? [m[1], m[2].toLowerCase()] : [n, '']; };
export async function openBytes(bytes, filename, o = {}) {
  const [name, ext] = split(filename), kind = EXT[ext]; if (!kind) return toast(/^(doc|xls|ppt)$/.test(ext) ? `Old .${ext} files cannot be opened. Save it as .${ext}x first.` : 'This kind of file cannot be opened here.', 6000);
  create(kind, name, { bytes, ext, lossy: kind !== 'pdf', opened: true, ...o });
}
async function scanNew() { const r = await (await import('./scan.js')).scan(); if (!r) return; for (const x of r) await create('pdf', x.name, { bytes: x.bytes, ext: 'pdf' }); if (r.length > 1) toast(`${r.length} PDFs are open, each in its own tab.`, 5000); }
async function openFile() {
  if (S.canPick()) { try { const hs = await showOpenFilePicker({ multiple: true, types: [{ description: 'Documents', accept: { 'application/octet-stream': Object.keys(EXT).map(e => '.' + e) } }] }); for (const h of hs) { const f = await h.getFile(); openBytes(await fileBytes(f), f.name, { handle: h, original: true }); } return; } catch (e) { if (e.name === 'AbortError') return; } }
  if (native?.openDoc) return native.openDoc(); const f = await pickFile(ACCEPT); if (f) openBytes(await fileBytes(f), f.name);
}
async function bytesFor(d, ext) { await ready(d); toast('Saving…', 30000); try { const b = await d.ed.save(ext); toast(''); return b; } catch (e) { console.error(e); toast('This document could not be saved in that format.'); return null; } }
const done = d => { d.dirty = false; d.base = null; d.saved = true; mark(d); persist(d); };
// Writes a document back to where it came from: a file on this device or Google Drive.
const canWrite = d => d.drive ? driveReady() : !!(d.handle || d.uri);
async function writeBack(d, b) {
  const ext = KINDS[d.kind].ext;
  if (d.drive) { d.drive = await driveSave(d.drive === 'new' ? '' : d.drive, d.name + '.' + ext, S.MIME[ext], b); drive = null; return; }
  if (d.uri) return S.nativeWrite(d.uri, b); await S.writeHandle(d.handle, b);
}
async function lossOk(d) { // once per file: a file from another program may hold things this app cannot keep
  if (!d.original || !d.lossy || d.okd) return true;
  const v = await dialog('Save over the original file?', el('p', { textContent: 'This file came from another program. Advanced features that this app does not have, such as macros, animations or live charts, would be lost from it.' }), [['Cancel', ''], ['Save a copy', 'copy'], ['Save over it', 'over', 1]]);
  if (v === 'copy') { d.handle = null; d.uri = ''; d.original = false; } else if (v) d.okd = true; return !!v;
}
async function pickPlace(d) { // asks where the file should live; false when nothing was chosen
  const ext = KINDS[d.kind].ext; if (S.canPick()) { try { d.handle = await S.pickSave(d.name, ext); d.original = false; rename(d, split(d.handle.name)[0]); return true; } catch { return false; } } return false;
}
async function save(d) {
  if (d.drive) return toDrive(d); const ext = KINDS[d.kind].ext;
  if (S.canPick() || d.uri) {
    if (!await lossOk(d)) return; if (d.handle && !d.handle.name.toLowerCase().endsWith('.' + ext)) d.handle = null; if (d.uri && d.ext && d.ext !== ext) d.uri = '';
    if (!d.handle && !d.uri && S.canPick() && !await pickPlace(d)) return;
    if (d.handle || d.uri) { const b = await bytesFor(d, ext); if (!b) return; try { await writeBack(d, b); done(d); return toast('Saved.'); } catch (e) { console.warn(e); d.handle = null; d.uri = ''; } }
  }
  const b = await bytesFor(d, ext); if (b && await S.deliver(b, d.name, ext, u => { d.uri = u; d.original = false; done(d); })) done(d);
}

// ---------- AutoSave ----------
function asSwitch(d) {
  const k = el('i', { style: { width: '30px', height: '16px', borderRadius: '9px', position: 'relative', display: 'inline-block', flex: 'none', boxSizing: 'border-box' } }, el('i', { style: { position: 'absolute', top: '2px', width: '10px', height: '10px', borderRadius: '50%' } })), t = el('span'), b = el('button', { role: 'switch', style: { display: 'flex', alignItems: 'center', gap: '7px', width: 'auto', minWidth: '0', padding: '0 9px', background: 'none', whiteSpace: 'nowrap', fontSize: '13px' }, onmousedown: e => e.preventDefault(), onclick: () => toggleAS(d, b) }, 'AutoSave', k, t);
  b.show = () => { const on = !!d.as, c = on ? 'var(--kf)' : 'var(--mut)'; b.ariaChecked = on; k.style.background = on ? c : 'none'; k.style.border = '2px solid ' + c; k.firstChild.style.cssText += `;left:${on ? 15 : 1}px;top:1px;background:${on ? '#fff' : c}`; t.textContent = on ? { wait: 'Saving…', bad: 'Not saved', ok: 'Saved' }[d.asS] || 'On' : 'Off'; b.title = on ? 'Changes are saved to ' + (d.drive ? 'Google Drive' : 'the file on this device') + ' as you work' : 'Turn on to save changes back to the file as you work'; }; (d.sw ||= []).push(b); b.show(); return b;
}
const asState = (d, s) => { d.asS = s; d.sw?.forEach(b => b.show()); };
async function toggleAS(d, b) {
  if (d.as) { await (d.dirty ? autosave(d) : null); d.as = false; asState(d); return persist(d); }
  if (d.drive || d.handle || d.uri) { if (d.drive && !driveReady()) return toDrive(d); if (!await lossOk(d)) return; if (canWrite(d)) return turnOn(d); }
  const own = S.canPick() || native; menu(b, [{ h: 'Where should it save to?' }, !inClaude && { l: 'Google Drive', i: 'cloud', f: () => toDrive(d, true) }, own && { l: 'A file on this device', i: 'save', f: async () => { if (S.canPick()) { if (await pickPlace(d)) turnOn(d); } else { const x = await bytesFor(d, KINDS[d.kind].ext); if (x) S.deliver(x, d.name, KINDS[d.kind].ext, u => { d.uri = u; d.original = false; done(d); turnOn(d); }); } } }, !own && el('p', { style: { margin: '4px 10px 8px', maxWidth: '250px', fontSize: '13px', color: 'var(--mut)' }, textContent: inClaude ? 'Your work is already kept here as you type. AutoSave to a file or to Google Drive works in your own web version and the Android app.' : 'This browser does not let websites write to your files, so AutoSave here works with Google Drive. Your work is also kept in the app as you type.' })]);
}
async function turnOn(d) { d.as = true; asState(d, 'wait'); await autosave(d, true); persist(d); }
async function autosave(d, force) {
  if (!d.as || d.gone || !d.ed || !d.dirty && !force) return; if (d.asBusy || d.ed.busy) return void setTimeout(() => autosave(d, force), 1500); if (!canWrite(d)) return asState(d, 'bad');
  if (d.handle && await d.handle.queryPermission?.({ mode: 'readwrite' }) !== 'granted' && !force) { asState(d, 'bad'); return; } // asked for again at the next Save
  d.asBusy = true; const rev = d.rev, a0 = performance.now(); try { const by = d.kind === 'pdf' ? await d.ed.snapshot() : await d.ed.save(KINDS[d.kind].ext); d.ascost = performance.now() - a0; await writeBack(d, by); if (rev === d.rev) { d.dirty = false; d.saved = true; mark(d); asState(d, 'ok'); } } catch (e) { console.warn(e); asState(d, 'bad'); if (!d.asTold) { d.asTold = true; toast('AutoSave could not write the file. Your work is safe in the app. Press Save to try again.', 6000); } } finally { d.asBusy = false; }
}
async function saveAs(d, ext = KINDS[d.kind].ext) { const r = await form('Save as', [{ id: 'n', l: 'File name', v: d.name }, { id: 'e', l: 'File type', v: ext, opts: [...(d.ed?.formats || [[ext, '.' + ext]])] }], 'Save'); if (!r) return; if (r.n.trim()) rename(d, r.n.trim()); const b = await bytesFor(d, r.e); if (!b) return; if (await S.deliver(b, d.name, r.e) && r.e === KINDS[d.kind].ext) { d.handle = null; done(d); } }
async function toDrive(d, keep) {
  if (inClaude) return toast('Google Drive works in your own web version and the Android app.');
  if (!driveReady()) { if (sync.mode !== 'google' && !await confirm('Save to Google Drive', 'Sign in with Google to save there. This is optional: you can always save to this device instead.', 'Sign in')) return; await persist(d); try { sessionStorage.setItem('after', d.id); } catch {} return login(); }
  const ext = KINDS[d.kind].ext, b = await bytesFor(d, ext); if (!b) return; toast('Saving to Google Drive…', 60000); try { const first = !d.drive; d.drive = await driveSave(d.drive, d.name + '.' + ext, S.MIME[ext], b); drive = null; if (first) { d.original = false; d.handle = null; d.uri = ''; } done(d); if (first || keep) { d.as = true; } asState(d, d.as ? 'ok' : ''); toast(d.as ? 'Saved to Google Drive. AutoSave is on.' : 'Saved to Google Drive.'); } catch { toast(navigator.onLine ? 'Google Drive did not accept the file. Please try again.' : 'You are offline. Your work is kept on this device.'); }
}
async function toPdf(d) { const b = await bytesFor(d, 'pdf'); if (b) create('pdf', d.name, { bytes: b, ext: 'pdf' }); }
async function print(d) {
  const b = await bytesFor(d, 'pdf'); if (!b) return; if (native?.desktop) return printPages(b); if (native || inClaude || touch) { if (d.kind !== 'pdf') create('pdf', d.name, { bytes: b, ext: 'pdf' }); return toast(d.kind === 'pdf' ? 'Save the PDF, then print it from your device.' : 'Here is the print version. Save it to print from your device.'); }
  const u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })), f = el('iframe', { src: u, style: { position: 'fixed', width: '1px', height: '1px', opacity: 0, right: 0, bottom: 0 } }); f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { window.open(u); } }, 200); document.body.append(f); setTimeout(() => { f.remove(); URL.revokeObjectURL(u); }, 3e5);
}
const pictures = async d => { const b = await bytesFor(d, 'pdf'); if (b) (await extras()).asPictures(b, d.name).catch(e => { console.warn(e); toast('The pictures could not be made.'); }); };
const history = async d => { await persist(d); const x = await extras(); x.history(d, { restore: async v => { await x.keepVersion(d, await d.ed.snapshot()); await d.ed.restore(v.data); d.dirty = true; d.rev = (d.rev || 0) + 1; mark(d); await persist(d); if (d.as) autosave(d); toast('This is the version from before. The one you had is under Earlier versions too.', 6000); }, copy: async v => { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m = { id, kind: d.kind, name: v.name + ' (earlier)', t: Date.now() }; await S.putDoc(m, v.data); show(add(m).id); } }); };
const readOut = async d => { const x = await extras(), t = await d.ed.words?.(); t ? x.readAloud(t.text, t.mark) : toast('There is no text to read here.'); };
const fromTemplate = async k => (await extras()).templates(k, t => create(t[0], t[1], { fresh: true, seed: t[3] }));
async function findCommand() {
  const d = active(), x = await extras(), app = [{ l: 'New document', i: 'doc', f: () => create('word', '', { fresh: true }) }, { l: 'New spreadsheet', i: 'table', f: () => create('sheet', '', { fresh: true }) }, { l: 'New presentation', i: 'slide', f: () => create('slides', '', { fresh: true }) }, { l: 'New PDF', i: 'sign', f: () => create('pdf', '', { fresh: true }) }, { l: 'Start from a template', i: 'layout', f: () => fromTemplate() }, { l: 'Split screen', i: 'split', f: () => toggleSplit($('splitB')) }, { l: 'Dark look', i: 'theme', f: () => { opts.theme = 'dark'; LS('opts', opts); applyTheme(); } }, { l: 'Light look', i: 'theme', f: () => { opts.theme = 'light'; LS('opts', opts); applyTheme(); } }];
  const file = d ? fileMenu(d).filter(o => o && o.l).map(o => ({ ...o, p: 'File' })) : [{ l: 'Open a file', i: 'open', k: 'Ctrl+O', f: openFile }, { l: 'Scan a document', i: 'scan', f: scanNew }, { l: 'Settings', i: 'gear', f: settings }]; x.search($('cmdB'), [...(d?.ed?.ribbon?.items() || d?.ed?.commands?.() || []), ...file, ...app.map(o => ({ ...o, p: 'The app' }))]);
}
async function printPages(b) { // the desktop app prints pictures of the pages, sharp enough for small text
  toast('Getting the pages ready…', 60000); const E = await import('./engine.js'); await E.load(); const doc = new E.Doc(b), f = el('iframe', { style: { position: 'fixed', width: '1px', height: '1px', opacity: 0, right: 0, bottom: 0 } }); document.body.append(f); const D = f.contentDocument, p0 = doc.pages[0];
  D.head.append(Object.assign(D.createElement('style'), { textContent: `@page{size:${p0.W}pt ${p0.H}pt;margin:0}body{margin:0}img{display:block;width:100vw;max-height:100vh;object-fit:contain;break-after:page}img:last-child{break-after:auto}` }));
  for (let i = 0; i < doc.n; i++) { const p = doc.pages[i], k = Math.min(200 / 72, 3400 / Math.max(p.W, p.H)), im = doc.render(i, Math.round(p.W * k), Math.round(p.H * k)), c = el('canvas', { width: im.width, height: im.height }); c.getContext('2d').putImageData(im, 0, 0); const g = D.createElement('img'); g.src = c.toDataURL('image/png'); D.body.append(g); await g.decode().catch(() => {}); }
  doc.close(); toast(''); f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 6e4);
}
function fileMenu(d) {
  return [{ h: 'New' }, ...Object.entries(KINDS).map(([k, v]) => ({ l: v.blank, i: { word: 'doc', sheet: 'table', slides: 'slide', pdf: 'sign' }[k], k: k === d.kind ? 'Alt+N' : '', f: () => create(k, '', { fresh: true }) })), '-', { l: 'Scan a document', i: 'scan', f: scanNew }, { l: 'Open', i: 'open', k: 'Ctrl+O', f: openFile }, { l: 'Save', i: 'save', k: 'Ctrl+S', f: () => save(d) }, { l: 'Save as', i: 'save', k: 'F12', f: () => saveAs(d) }, { l: 'Save to Google Drive', i: 'cloud', f: () => toDrive(d) }, d.kind !== 'pdf' && { l: 'Make a PDF', i: 'sign', f: () => toPdf(d) }, { l: 'Save as pictures', i: 'photo', f: () => pictures(d) }, { l: 'Print', i: 'print', k: 'Ctrl+P', f: () => print(d) }, '-', { l: 'Read aloud', i: 'play', f: () => readOut(d) }, { l: 'Earlier versions', i: 'history', f: () => history(d) }, { l: 'AutoSave', i: 'recalc', on: d.as, f: () => toggleAS(d, d.view.querySelector('.filetab') || d.view) }, { l: 'Rename', i: 'edit', f: () => ask(d) }, (!native || native.desktop) && !inClaude && { l: 'Move to its own window', i: 'win', f: () => popOut(d) }, { l: 'Keyboard shortcuts', i: 'keys', k: 'F1', f: keysHelp }, { l: 'Settings', i: 'gear', f: settings }, { l: 'Close', i: 'x', k: 'Alt+W', f: () => close(d) }];
}
async function ask(d) { const r = await form('Rename', [{ id: 'n', l: 'Name', v: d.name }], 'Rename'); if (r?.n.trim()) { rename(d, r.n.trim()); } }
async function popOut(d) { await persist(d); const w = window.open(location.pathname + '?doc=' + d.id, '_blank', 'width=1100,height=800'); if (!w) return toast('The browser blocked the new window. Allow pop-ups for this site.'); close(d, true); }
async function reopen(m) { const had = docs.get(m.id); if (had) { had.min = false; return show(m.id); } show(add({ ...m, dirty: m.dirty ?? !(m.saved || m.handle || m.uri || m.drive) }).id); }

// ---------- what is on screen ----------
export function show(id, keep) {
  const d = docs.get(id); if (d) { d.min = false; d.z = ++z; }
  if (windows()) { panes = [id]; ap = 0; } else { const p = panes.indexOf(id); if (p >= 0) ap = p; else panes[ap] = id; }
  if (!keep || !d) layout(); else place(); tabs(); focus(); session(); return d;
}
const home = () => $('home');
function layout() {
  const w = windows(); document.body.classList.toggle('windows', w); document.body.classList.toggle('split', !w && panes.length > 1);
  if (w && panes.length > 1) { panes = [panes[ap]]; ap = 0; } place(); tabs(); for (const d of docs.values()) if (on(d)) { ready(d); d.ed?.resize?.(); } if (panes.includes('home') || w) drawHome(); session();
}
const on = d => windows() ? !d.min : panes.includes(d.id);
const pct = n => n * 100 + '%';
function place() {
  const w = windows(), two = panes.length > 1;
  const rect = i => !two ? [0, 0, 1, 1] : dir === 'v' ? i ? [ratio, 0, 1 - ratio, 1] : [0, 0, ratio, 1] : i ? [0, ratio, 1, 1 - ratio] : [0, 0, 1, ratio], put = (e, r) => { e.style.left = pct(r[0]); e.style.top = pct(r[1]); e.style.width = pct(r[2]); e.style.height = pct(r[3]); };
  const h = panes.indexOf('home'); home().hidden = !w && h < 0; if (!home().hidden) put(home(), w ? [0, 0, 1, 1] : rect(h)); home().classList.toggle('act', two && ap === h);
  let n = 0; for (const d of docs.values()) {
    const v = d.view; v.hidden = !on(d); v.classList.toggle('act', panes[ap] === d.id); v.style.zIndex = w ? d.z || 1 : 1; if (v.hidden) continue;
    if (w) { d.r ||= [.05 + .04 * (n % 6), .03 + .05 * (n % 6), .7, .82]; n++; put(v, d.max ? [0, 0, 1, 1] : d.r); v.classList.toggle('maxed', !!d.max); } else put(v, rect(panes.indexOf(d.id)));
  }
  $('divider').hidden = w || !two; $('divider').className = dir; $('divider').style.cssText = dir === 'v' ? `left:${pct(ratio)}` : `top:${pct(ratio)}`; $('splitB').classList.toggle('on', two);
}
const resized = debounce(() => { for (const d of docs.values()) if (on(d)) d.ed?.resize?.(); }, 60);
function focus() { const d = active(); for (const x of docs.values()) x.view.classList.toggle('act', x === d); tabs(); mark(d || {}); if (d?.ed && !document.querySelector('dialog[open]') && !touch) d.ed.focus?.(); }
function tabs() {
  const t = $('tabs'); t.replaceChildren(...[...docs.values()].map(d => { const b = el('div', { className: 'tab' + (panes.includes(d.id) ? ' on' : '') + (panes[ap] === d.id ? ' cur' : '') + (d.dirty ? ' dirty' : ''), data: { id: d.id }, draggable: !touch, title: d.name }, el('button', { className: 'tn', role: 'tab', ariaSelected: panes[ap] === d.id, onclick: () => windows() && panes[ap] === d.id && !d.min ? (d.min = true, panes = ['home'], layout()) : show(d.id) }, glyph(d.kind), el('span', { textContent: d.name })), el('button', { className: 'tc', ariaLabel: 'Close ' + d.name, title: 'Close', onclick: () => close(d) }, icon('x')));
    b.onauxclick = e => e.button === 1 && close(d); b.oncontextmenu = e => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [{ l: 'Show on the other side', i: 'split', off: windows() || narrow(), f: () => beside(d.id) }, (!native || native.desktop) && !inClaude && { l: 'Move to its own window', i: 'win', f: () => popOut(d) }, { l: 'Rename', i: 'edit', f: () => ask(d) }, { l: 'Close others', i: 'x', f: async () => { for (const o of [...docs.values()]) if (o !== d && await close(o) === false) break; } }, { l: 'Close', i: 'x', f: () => close(d) }]); };
    b.ondragstart = e => e.dataTransfer.setData('text/hearth', d.id); b.ondragover = e => e.preventDefault(); b.ondrop = e => { const id = e.dataTransfer.getData('text/hearth'); if (!id || id === d.id) return; e.preventDefault(); e.stopPropagation(); const l = [...docs.entries()].filter(([k]) => k !== id), n = l.findIndex(([k]) => k === d.id); l.splice(n, 0, [id, docs.get(id)]); docs.clear(); l.forEach(([k, v]) => docs.set(k, v)); tabs(); session(); }; return b; }));
  t.querySelector('.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); $('homeB').classList.toggle('on', panes.includes('home') && !windows());
}
function beside(id) { const cur = panes[ap]; if (cur === id) { const o = [...docs.keys()].filter(k => k !== id).pop() || 'home'; panes = [id, o]; } else panes = [cur, id]; ap = 1; layout(); focus(); }
function toggleSplit(b) {
  if (windows()) { const l = [...docs.values()].filter(d => !d.min).sort((a, b) => b.z - a.z).slice(0, 2); if (l.length < 2) return toast('Open two documents to place them side by side.'); l[0].r = [0, 0, .5, 1]; l[1].r = [.5, 0, .5, 1]; l.forEach(d => d.max = false); return layout(); }
  const cur = panes[ap], others = [...docs.values()].filter(d => d.id !== cur);
  menu(b, [{ h: 'Split screen' }, { l: 'Side by side', i: 'split', on: panes.length > 1 && dir === 'v', f: () => go('v') }, { l: 'One above the other', i: 'splith', on: panes.length > 1 && dir === 'h', f: () => go('h') }, panes.length > 1 && { l: 'Swap sides', i: 'swap', f: () => { panes.reverse(); ap = 1 - ap; layout(); } }, panes.length > 1 && { l: 'Back to one', i: 'max', f: () => { panes = [panes[ap]]; ap = 0; layout(); focus(); } }, others.length > 0 && { h: 'Put beside this one' }, ...others.map(d => ({ l: d.name, i: { word: 'doc', sheet: 'table', slides: 'slide', pdf: 'sign' }[d.kind], f: () => beside(d.id) }))]);
  const go = v => { dir = v; if (panes.length < 2) { const o = others.at(-1)?.id || (cur === 'home' ? null : 'home'); if (!o) return toast('Open a document first.'); panes = [cur, o]; } layout(); };
}
$('divider').onpointerdown = e => { e.preventDefault(); const s = $('stage').getBoundingClientRect(), d = $('divider'); d.setPointerCapture(e.pointerId); d.onpointermove = m => { ratio = Math.max(.2, Math.min(.8, dir === 'v' ? (m.clientX - s.left) / s.width : (m.clientY - s.top) / s.height)); place(); resized(); }; d.onpointerup = d.onpointercancel = () => { d.onpointermove = null; session(); }; };
function dragWin(d) { d.bar.addEventListener('pointerdown', e => { if (e.target.closest('button') || d.max) return; e.preventDefault(); const s = $('stage').getBoundingClientRect(), x = e.clientX, y = e.clientY, r = [...d.r]; d.bar.setPointerCapture(e.pointerId); d.bar.onpointermove = m => { d.r = [Math.max(-r[2] + .08, Math.min(.95, r[0] + (m.clientX - x) / s.width)), Math.max(0, Math.min(.94, r[1] + (m.clientY - y) / s.height)), r[2], r[3]]; place(); }; d.bar.onpointerup = d.bar.onpointercancel = m => { d.bar.onpointermove = null; const px = (m.clientX - s.left) / s.width; if (px < .01) { d.r = [0, 0, .5, 1]; } else if (px > .99) { d.r = [.5, 0, .5, 1]; } else if (m.clientY <= s.top + 2) d.max = true; else return; layout(); }; }); d.bar.ondblclick = () => { d.max = !d.max; layout(); }; }
function gripWin(d) { d.grip.onpointerdown = e => { e.preventDefault(); const s = $('stage').getBoundingClientRect(), x = e.clientX, y = e.clientY, r = [...d.r]; d.grip.setPointerCapture(e.pointerId); d.grip.onpointermove = m => { d.r = [r[0], r[1], Math.max(320 / s.width, r[2] + (m.clientX - x) / s.width), Math.max(240 / s.height, r[3] + (m.clientY - y) / s.height)]; place(); resized(); }; d.grip.onpointerup = () => d.grip.onpointermove = null; }; }
function session() { if (!only) LS('open', { ids: [...docs.keys()], panes, ap, dir, ratio }); }

// ---------- start screen ----------
const THUMB = { word: '<path fill="#fff" d="M0 0h120v84H0z"/><path fill="#1d4ed8" d="M22 16h40v7H22z"/><path fill="#c6d0e6" d="M22 32h76v4H22zM22 41h76v4H22zM22 50h60v4H22zM22 64h76v4H22z"/>', sheet: '<path fill="#fff" d="M0 0h120v84H0z"/><path fill="#15803d" d="M0 0h120v13H0z"/><path fill="#d3ecdb" d="M0 13h22v71H0z"/><path stroke="#b9cfc0" d="M22 13v71M55 13v71M88 13v71M0 31h120M0 49h120M0 67h120"/><path fill="none" stroke="#15803d" stroke-width="2.500" d="M55 31h33v18H55z"/>', slides: '<path fill="#fff" d="M0 0h120v84H0z"/><path fill="#c2410c" d="M0 0h46v84H0z"/><path fill="#ffb489" d="M0 52 46 30v54H0z"/><path fill="#33261f" d="M56 26h50v8H56z"/><path fill="#d9ccc4" d="M56 42h50v4H56zM56 51h36v4H56z"/>', pdf: '<path fill="#fff" d="M0 0h120v84H0z"/><path fill="#d6d3d8" d="M22 16h76v4H22zM22 25h76v4H22zM22 34h50v4H22z"/><path fill="none" stroke="#b91c1c" stroke-width="3" stroke-linecap="round" d="M26 62c10-3 16-20 12-21s-9 18-4 20 9-10 13-9-2 9 3 9 8-9 11-8-1 9 4 8 10-5 16-7"/><path stroke="#55505a" d="M22 68h62"/>' };
let drive = null;
async function drawHome() {
  const q = $('find').value.trim().toLowerCase(), l = (await S.listDocs()).filter(m => m.name.toLowerCase().includes(q)), when = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  const where = m => m.drive ? ['cloud', 'Google Drive'] : m.handle || m.uri ? ['save', m.dirty ? 'On this device, with unsaved changes' : 'On this device'] : m.saved && !m.dirty ? ['save', 'Saved as a file'] : m.opened && !m.dirty ? ['open', 'Copy of a file you opened'] : ['doc', 'Only in the app'], wipe = async m => { const d = docs.get(m.id); if (d) await close(d, true); await S.dropDoc(m.id); extras().then(x => x.dropVersions(m.id)).catch(() => {}); };
  $('recent').replaceChildren(...l.slice(0, 60).map(m => { const [wi, wt] = where(m), file = wt !== 'Only in the app', del = async () => { if (!await confirm(file ? `Take “${m.name}” off this list?` : `Delete “${m.name}”?`, file ? 'Your saved file stays where it is. Only the copy inside the app is removed.' : 'It was never saved as a file, so this deletes it for good.', file ? 'Take it off' : 'Delete')) return; await wipe(m); drawHome(); }; const row = el('div', { className: 'rec' }, el('button', { className: 'ro', onclick: () => reopen(m) }, glyph(m.kind), el('b', { textContent: m.name }), el('span', { className: 'wh' }, icon(wi), wt), el('span', { textContent: when(m.t) })), el('button', { ariaLabel: 'Delete ' + m.name, title: file ? 'Take off this list' : 'Delete', onclick: del }, icon('del'), el('span', { className: 'dl', textContent: 'Delete' }))); row.oncontextmenu = e => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [{ l: 'Open', i: 'open', f: () => reopen(m) }, { l: file ? 'Take off this list' : 'Delete', i: 'del', f: del }]); }; return row; }));
  $('tidyB').hidden = l.length < 2; $('tidyB').onclick = e => menu(e.currentTarget, [{ l: 'Delete everything that is only in the app', i: 'del', off: !l.some(m => where(m)[1] === 'Only in the app'), f: async () => { const x = l.filter(m => where(m)[1] === 'Only in the app'); if (!await confirm(`Delete ${x.length} document${x.length > 1 ? 's' : ''}?`, 'These were never saved as files, so this deletes them for good: ' + x.slice(0, 6).map(m => m.name).join(', ') + (x.length > 6 ? ' and more.' : '.'), 'Delete')) return; for (const m of x) await wipe(m); drawHome(); } }, { l: 'Clear the list of saved files', i: 'clear', off: !l.some(m => where(m)[1] !== 'Only in the app'), f: async () => { const x = l.filter(m => where(m)[1] !== 'Only in the app' && !m.dirty); if (!await confirm(`Take ${x.length} off this list?`, 'The files themselves stay where they are. Files with unsaved changes stay on the list.', 'Clear')) return; for (const m of x) await wipe(m); drawHome(); } }]);
  $('none').hidden = l.length > 0; $('none').textContent = q ? 'Nothing here matches that.' : 'Documents you work on appear here, saved as you type.'; $('sigs').replaceChildren(...shelf()); $('acct').replaceChildren(account());
  $('driveBox').hidden = !driveReady(); if (driveReady() && !drive) { drive = []; loadDrive(); }
}
async function loadDrive() { try { drive = await driveList(); } catch { drive = null; return; } $('drive').replaceChildren(...drive.filter(f => EXT[split(f.name)[1]]).map(f => el('div', { className: 'rec' }, el('button', { className: 'ro', onclick: async () => { const d = [...docs.values()].find(x => x.drive === f.id); if (d) return show(d.id); toast('Opening from Google Drive…', 60000); try { const b = await driveGet(f.id); toast(''); openBytes(b, f.name, { drive: f.id, lossy: false, as: EXT[split(f.name)[1]] && split(f.name)[1] === KINDS[EXT[split(f.name)[1]]].ext }); } catch { toast('This file could not be read from Google Drive.'); } } }, glyph(EXT[split(f.name)[1]]), el('b', { textContent: f.name }), el('span', { textContent: new Date(f.modifiedTime).toLocaleDateString() }))))); if (!$('drive').children.length) $('drive').append(el('p', { textContent: 'Files you save to Google Drive from this app appear here.' })); }
$('new').replaceChildren(...Object.entries(KINDS).map(([k, v]) => { const b = el('button', { className: 'tile', data: { k }, onclick: () => create(k, '', { fresh: true }) }); b.innerHTML = `<svg viewBox="0 0 120 84" aria-hidden="true">${THUMB[k]}</svg>`; b.append(el('b', { textContent: v.c }), el('span', { textContent: v.blank })); return b; }));
$('openB').onclick = openFile; $('homeB').onclick = () => { if (windows()) { for (const d of docs.values()) d.min = true; panes = ['home']; layout(); } else show('home'); }; $('plusB').onclick = e => menu(e.currentTarget, [...Object.entries(KINDS).map(([k, v]) => ({ l: v.blank, i: { word: 'doc', sheet: 'table', slides: 'slide', pdf: 'sign' }[k], f: () => create(k, '', { fresh: true }) })), { l: 'From a template', i: 'layout', f: () => fromTemplate() }, '-', { l: 'Scan a document', i: 'scan', f: scanNew }, { l: 'Open a file', i: 'open', k: 'Ctrl+O', f: openFile }]); $('scanB').onclick = scanNew; $('splitB').onclick = e => toggleSplit(e.currentTarget); $('gearB').onclick = settings; $('cmdB').onclick = findCommand; $('tplB').onclick = () => fromTemplate(); $('find').oninput = debounce(drawHome, 120);
watch(() => { if (!$('home').hidden) drawHome(); }); home().addEventListener('pointerdown', () => { const p = panes.indexOf('home'); if (p >= 0 && p !== ap) { ap = p; place(); tabs(); } }, true);

// ---------- settings and help ----------
const applyTheme = () => { if (!inClaude) opts.theme === 'auto' ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = opts.theme; }; applyTheme();
async function settings() {
  const box = el('div'), radio = (k, v, t, s, off) => el('label', { className: 'opt' }, el('input', { type: 'radio', name: k, checked: opts[k] === v, disabled: !!off, onchange: () => { opts[k] = v; LS('opts', opts); k === 'theme' ? applyTheme() : (panes = [panes[ap]], ap = 0, layout()); } }), el('span', {}, el('b', { textContent: t }), s && el('small', { textContent: s }))), stop = watch(() => box.replaceChildren(account()));
  await dialog('Settings', el('div', { className: 'set' }, el('h3', { textContent: 'How documents open' }), radio('mode', 'tabs', 'Tabs', 'Everything in one window, with a tab for each document.'), radio('mode', 'windows', 'Windows', 'Each document gets its own window that you can move and resize.' + (narrow() ? ' This needs a wider screen, so you see tabs here for now.' : '')), (!native || native.desktop) && !inClaude && el('p', { className: 'sm', textContent: 'On a computer, “Move to its own window” in the File menu opens a document in a separate window, for a second screen.' }), !inClaude && el('h3', { textContent: 'Look' }), !inClaude && radio('theme', 'auto', 'Same as my device'), !inClaude && radio('theme', 'light', 'Light'), !inClaude && radio('theme', 'dark', 'Dark'), el('h3', { textContent: 'Account (optional)' }), box, canUpdate && el('h3', { textContent: 'Updates' }), canUpdate && updBox(), !native && !inClaude && repo() && el('p', { className: 'sm' }, el('a', { href: `https://github.com/${repo()}/releases/latest`, target: '_blank', rel: 'noopener', textContent: 'Get the app for Windows, Mac, Linux or Android' }))), [['Done', 'ok', 1]]); stop();
}
function updBox() {
  const t = el('span'), b = el('button', { type: 'button' }), row = el('div', { className: 'acct' }, t, b), idle = () => version().then(v => { t.textContent = U.found ? `Version ${U.found.version} is ready. You have ${v}.` : `You have version ${v}.`; b.textContent = U.found ? 'Update' : 'Check for updates'; b.disabled = false; }); idle();
  b.onclick = async () => { if (U.found) return install(window.onQuit); b.disabled = true; t.textContent = 'Checking…'; try { const n = await check(); await idle(); if (!n) t.textContent = `You have the newest version (${await version()}).`; } catch (e) { await idle(); t.textContent = e.message === 'repo' ? 'This copy did not come from a GitHub download, so it cannot look for updates.' : 'Could not check right now. Please try again later.'; } };
  return row;
}
const helpTab = d => ({ t: 'Help', key: 'Y', groups: [{ g: 'Help', big: [{ i: 'find', l: 'Find a command', k: 'Alt+Q', f: findCommand }, { i: 'book', l: 'How do I…?', f: () => import('./help.js').then(m => m.howTo(d.kind)) }, { i: 'keys', l: 'Keyboard shortcuts', k: 'F1', f: keysHelp }] }, { g: 'The app', big: [{ i: 'gear', l: 'Settings', f: settings }, { i: 'recalc', l: canUpdate ? 'Updates' : 'About', f: async () => dialog('About this app', el('div', {}, el('p', { textContent: 'Hearth Office: documents, spreadsheets, presentations and PDFs in one place. Your files stay on your device unless you save them somewhere else.' }), canUpdate ? updBox() : null), [['Close', 'ok', 1]]) }] }] });
const winGroup = d => ({ g: 'Window', big: [{ i: 'split', l: 'Split screen', f: b => toggleSplit(b) }, ...((!native || native.desktop) && !inClaude ? [{ i: 'win', l: 'Own window', f: () => popOut(d) }] : []), { i: 'swap', l: 'Switch to', menu: () => [...docs.values()].map(x => ({ l: x.name, on: x === d, f: () => show(x.id) })) }] });
function keysHelp() {
  const d = active(), m = d?.ed?.keys || {}, all = { ...m, 'The app': [['Ctrl+O', 'Open a file'], ['Ctrl+S', 'Save'], ['F12', 'Save as'], ['Ctrl+P', 'Print'], ['Alt+N', 'New document of this kind'], ['Alt+W', 'Close document'], ['Ctrl+F6', 'Next document'], ['Alt+Q', 'Find any command'], ['Alt', 'Show letters for the ribbon tabs'], ['Ctrl+F1', 'Hide or show the ribbon'], ['F1', 'This list']] };
  dialog('Keyboard shortcuts', el('div', { className: 'keys' }, Object.entries(all).map(([h, l]) => el('section', {}, el('h3', { textContent: h }), l.map(([k, t]) => el('div', {}, el('kbd', { textContent: isMac ? k.replaceAll('Ctrl', '⌘').replaceAll('Alt', '⌥') : k }), el('span', { textContent: t })))))), [['Close', 'ok', 1]], 'wide');
}

// ---------- keyboard ----------
let altAlone = false, tipsOn = false;
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return; const k = combo(e), d = active(); altAlone = e.key === 'Alt' && !e.repeat;
  if (tipsOn && e.key !== 'Alt') { tipsOn = false; if (e.key.length === 1 && d?.ed?.ribbon) { e.preventDefault(); e.stopPropagation(); e.key.toUpperCase() === 'F' ? (d.ed.ribbon.tip('~'), d.ed.ribbon.fileMenu()) : d.ed.ribbon.tip(e.key); return; } d?.ed?.ribbon?.tip('~'); }
  const go = f => { e.preventDefault(); e.stopPropagation(); f(); };
  if (native?.desktop && k === 'Ctrl+N') return go(() => create(d?.kind || 'word', '', { fresh: true })); if (native?.desktop && k === 'Ctrl+W' && d) return go(() => close(d)); if (k === 'Ctrl+O') return go(openFile); if (k === 'F1') return go(keysHelp); if (k === 'Alt+Q') return go(findCommand);
  if (k === 'Ctrl+F6' || k === 'Ctrl+Shift+F6') return go(() => { const l = [...docs.keys()]; if (l.length) show(l[(l.indexOf(panes[ap]) + (e.shiftKey ? l.length - 1 : 1)) % l.length]); });
  if (!d) return; if (k === 'Ctrl+S') return go(() => save(d)); if (k === 'F12' || k === 'Ctrl+Shift+S') return go(() => saveAs(d)); if (k === 'Ctrl+P') return go(() => print(d)); if (k === 'Alt+N') return go(() => create(d.kind, '', { fresh: true })); if (k === 'Alt+W' || k === 'Ctrl+F4') return go(() => close(d)); if (k === 'Ctrl+F1') return go(() => d.ed?.ribbon?.toggle());
  if (d.ed?.key?.(e, k)) { e.preventDefault(); e.stopPropagation(); }
}, true);
addEventListener('keyup', e => { if (e.key === 'Alt' && altAlone && active()?.ed?.ribbon && !document.querySelector('dialog[open]')) { e.preventDefault(); tipsOn = active().ed.ribbon.tips(); } });
addEventListener('pointerdown', () => { altAlone = false; if (tipsOn) { tipsOn = false; active()?.ed?.ribbon?.tip('~'); } }, true);

// ---------- dropping files, other apps, leaving ----------
let dd = 0; const files = e => [...(e.dataTransfer?.types || [])].includes('Files'); addEventListener('dragenter', e => { if (files(e)) { e.preventDefault(); dd++; $('drop').hidden = false; } }); addEventListener('dragleave', e => { if (files(e) && --dd <= 0) { dd = 0; $('drop').hidden = true; } }); addEventListener('dragover', e => { if (files(e)) e.preventDefault(); });
addEventListener('drop', async e => { if (!files(e)) return; e.preventDefault(); dd = 0; $('drop').hidden = true; for (const f of e.dataTransfer.files) if (/^image\//.test(f.type) && padFile(f)) return; else if (/^image\//.test(f.type) && !active()) return pad(null, f); else if (/^image\//.test(f.type) && active()?.ed?.image) active().ed.image(f); else { const uri = native?.pathOf?.(f) || ''; openBytes(await fileBytes(f), f.name, { uri, original: !!uri }); } });
window.onQuit = async () => { flush(); await Promise.all([...docs.values()].filter(d => d.ed).map(persist)); for (const d of docs.values()) { const idle = async () => { for (let i = 0; d.asBusy && i < 40; i++) await new Promise(r => setTimeout(r, 100)); }; await idle(); if (d.as && d.dirty) await autosave(d); await idle(); } };
window.openIncoming = async (n, uri, id) => openBytes(new Uint8Array(await (await fetch('/__incoming?' + (id || Date.now()))).arrayBuffer()), n || 'Document.pdf', { uri: uri || '', original: !!uri });
window.launchQueue?.setConsumer?.(async p => { for (const h of p.files || []) { const f = await h.getFile(); openBytes(await fileBytes(f), f.name, { handle: h, original: true }); } });
window.onBack = () => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); if (d) { d.onback ? d.onback() : d.close(''); return true; } if (document.querySelector('.pop')) { dispatchEvent(new Event('resize')); return true; } const a = active(); if (a?.ed?.back?.()) return true; if (panes[ap] !== 'home') { show('home'); return true; } flush(); return false; };
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => document.hidden ? flush() : pull());
let nw = narrow(); addEventListener('resize', debounce(() => { if (nw !== narrow()) { nw = narrow(); layout(); } else resized(); }, 80));

// ---------- start ----------
if (sync.toApp) { dialog('Signed in', el('div', {}, el('p', { textContent: 'Go back to the app to finish.' }), el('a', { href: sync.toApp, textContent: 'Return to the app', style: { fontWeight: 600, fontSize: '19px' } }))); location.href = sync.toApp; }
if (!leaving) (async () => {
  let s = LS('open'); if (only) s = { ids: [only], panes: [only], ap: 0 };
  if (s?.ids?.length) { const ms = (await Promise.all(s.ids.map(i => S.getMeta(i).catch(() => null)))).filter(Boolean); ms.forEach(m => { if (!docs.has(m.id)) add({ ...m, dirty: m.dirty ?? !(m.saved || m.handle || m.uri || m.drive) }); }); if (panes[0] === 'home' && panes.length === 1) { panes = (s.panes || []).filter(p => p === 'home' || docs.has(p)); if (!panes.length) panes = ['home']; ap = Math.min(s.ap || 0, panes.length - 1); dir = s.dir || 'v'; ratio = s.ratio || .5; } }
  layout(); focus(); if (native?.incoming) { const n = native.incoming(); if (n) window.openIncoming(n, native.incomingUri?.()); } native?.started?.();
  if (canUpdate) { onfound(() => $('updB').hidden = !U.found); $('updB').onclick = () => install(window.onQuit); const look = () => navigator.onLine && check().catch(() => {}); setTimeout(look, 3000); setInterval(look, 216e5); }
  let after; try { after = sessionStorage.getItem('after'); sessionStorage.removeItem('after'); } catch {} if (after && driveReady() && docs.has(after)) { show(after); await ready(docs.get(after)); toDrive(docs.get(after)); }
  if (!native && !inClaude && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => setTimeout(() => r.active?.postMessage('rest'), 4000)).catch(() => {});
  // Warm up the editors once the page is idle, so the first click opens at once.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 800)); idle(() => Promise.all(Object.values(KINDS).map(k => k.load().catch(() => {}))));
})();
window.hearth = { docs, show, openBytes, create, autosave };
