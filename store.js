// Documents kept on this device, and the ways a file can leave the app.
import { toast, touch, el, b64 } from './ui.js';
import { native, inClaude } from './sync.js';
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const o = indexedDB.open('office', 1); o.onupgradeneeded = () => { o.result.createObjectStore('docs', { keyPath: 'id' }); o.result.createObjectStore('meta', { keyPath: 'id' }); }; o.onsuccess = () => ok(o.result); o.onerror = no; });
const run = async (s, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(s, mode), r = f(...s.map(n => t.objectStore(n))); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const putDoc = (meta, data) => run(['docs', 'meta'], 'readwrite', (d, m) => { if (data !== undefined) d.put({ id: meta.id, data }); m.put(meta); });
export const getDoc = id => run(['docs'], 'readonly', d => d.get(id)).then(r => r?.data);
export const getMeta = id => run(['meta'], 'readonly', m => m.get(id));
export const listDocs = () => run(['meta'], 'readonly', m => m.getAll()).then(l => l.sort((a, b) => b.t - a.t)).catch(() => []);
export const dropDoc = id => run(['docs', 'meta'], 'readwrite', (d, m) => { d.delete(id); m.delete(id); });
export const MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf: 'application/pdf', csv: 'text/csv', txt: 'text/plain', html: 'text/html', png: 'image/png', zip: 'application/zip' };
const clean = s => s.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Document';
export const canPick = () => !native && !inClaude && 'showSaveFilePicker' in window;
export async function pickSave(name, ext) { return showSaveFilePicker({ suggestedName: clean(name) + '.' + ext, types: [{ accept: { [MIME[ext]]: ['.' + ext] } }] }); }
export async function writeHandle(h, bytes) { if (await h.queryPermission?.({ mode: 'readwrite' }) !== 'granted' && await h.requestPermission?.({ mode: 'readwrite' }) !== 'granted') throw new Error('denied'); const w = await h.createWritable(); await w.write(bytes); await w.close(); }
let after = null; window.onNativeSave = (ok, uri) => { toast(ok ? 'Saved.' : 'Not saved.'); const f = after; after = null; if (ok && uri) f?.(uri); };
const send = bytes => { for (let i = 0; i < bytes.length; i += 393216) native.saveChunk(b64(bytes.subarray(i, i + 393216))); };
export async function nativeWrite(uri, bytes) { native.saveStart('x'); send(bytes); if (!native.saveTo(uri)) throw new Error('write'); }
export async function deliver(bytes, name, ext, then) { // true when the file was handed over
  const fn = clean(name) + '.' + ext, blob = new Blob([bytes], { type: MIME[ext] });
  try {
    if (native) { after = then; native.saveStart(fn); send(bytes); native.saveEnd(); return false; }
    if (inClaude) { const d = await claude.use('downloads'); if (!d) { toast('Saving files is not available in this view. Open the page in a browser.'); return false; } await d.save({ filename: fn, data: blob }); toast('Saved.'); return true; }
    const file = new File([blob], fn, { type: blob.type }); if (touch && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; }
    const a = el('a', { href: URL.createObjectURL(blob), download: fn }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); toast('Saved to your downloads.'); return true;
  } catch (e) { if (e.name !== 'AbortError' && e.code !== 'declined') toast(e.code === 'host_unavailable' ? 'This app cannot save files. Open the page in a browser to save.' : 'The file was not saved. Please try again.'); return false; }
}
