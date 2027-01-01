// Hearth Office for Windows, Mac and Linux: a window around the same app as the website,
// with real files, double-click to open, and updates from this project's GitHub releases.
const { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, session, Menu, systemPreferences } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const META = require('./package.json'), WWW = fs.existsSync(path.join(__dirname, 'www')) ? path.join(__dirname, 'www') : path.join(__dirname, '..'), ORIGIN = 'app://hearth', HOME = ORIGIN + '/index.html';
const EXT = ['docx', 'xlsx', 'pptx', 'pdf', 'csv', 'tsv', 'txt', 'html', 'htm'], TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', wasm: 'application/wasm', png: 'image/png', woff2: 'font/woff2', ttf: 'font/ttf', webmanifest: 'application/manifest+json' };
const REPO = /^[\w.-]+\/[\w.-]+$/.test(process.env.HEARTH_REPO && !app.isPackaged ? process.env.HEARTH_REPO : META.repo || '') ? (!app.isPackaged && process.env.HEARTH_REPO || META.repo) : '';
const API = !app.isPackaged && process.env.HEARTH_API || 'https://api.github.com', FILES = !app.isPackaged && process.env.HEARTH_API || 'https://github.com';
if (!app.isPackaged && process.env.HEARTH_DATA) app.setPath('userData', process.env.HEARTH_DATA);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

// ---------- files the person chose: only these can be read or written ----------
const LIST = () => path.join(app.getPath('userData'), 'files.json'); let allowed = new Set();
const allow = p => { p = path.resolve(p); allowed.delete(p); allowed.add(p); allowed = new Set([...allowed].slice(-500)); try { fs.writeFileSync(LIST(), JSON.stringify([...allowed])); } catch { /* only matters for the next start */ } return p; };
const isDoc = p => EXT.includes(path.extname(p).slice(1).toLowerCase());
function write(p, bytes) { // through a second file, so a crash half way cannot damage the original
  const t = p + '.' + process.pid + '.tmp';
  try { let m; try { m = fs.statSync(p).mode; p = fs.realpathSync(p); } catch { /* a new file */ } fs.writeFileSync(t, bytes, m ? { mode: m } : {}); fs.renameSync(t, p); }
  catch { try { fs.unlinkSync(t); } catch { /* never made */ } fs.writeFileSync(p, bytes); }
}
const fromArgs = a => a.slice(1).filter(x => !x.startsWith('-') && isDoc(x) && fs.existsSync(x)).map(x => path.resolve(x));
const coming = new Map(); let waiting = [], started = false, n = 0;
const js = (w, code) => w && !w.isDestroyed() && w.webContents.executeJavaScript(code, true).catch(() => {});
function give(w, list) { for (const p of list) { const id = String(++n); coming.set(id, allow(p)); js(w, `openIncoming(${JSON.stringify(path.basename(p))},${JSON.stringify(path.resolve(p))},${JSON.stringify(id)})`); } }
const front = () => BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
function openFiles(list) { if (!started) return void waiting.push(...list); let w = front(); if (!w) { waiting.push(...list); started = false; return makeWindow(); } if (w.isMinimized()) w.restore(); w.focus(); give(w, list); }

// ---------- windows ----------
const PREFS = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true };
function setUp(w) {
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(ORIGIN + '/')) return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 800, backgroundColor: '#123fe0', icon: path.join(__dirname, 'icon.png'), webPreferences: PREFS } }; if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (url.startsWith(ORIGIN + '/')) return; e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); });
  w.webContents.on('context-menu', (e, p) => { if (!p.misspelledWord) return; Menu.buildFromTemplate([...p.dictionarySuggestions.slice(0, 5).map(s => ({ label: s, click: () => w.webContents.replaceMisspelling(s) })), { type: 'separator' }, { label: 'Add to dictionary', click: () => session.defaultSession.addWordToSpellCheckerDictionary(p.misspelledWord) }]).popup({ window: w }); });
  let ok = false; w.on('close', e => { if (ok) return; e.preventDefault(); if (w.closing) return; w.closing = true; Promise.race([js(w, 'window.onQuit?.()'), new Promise(r => setTimeout(r, 5000))]).finally(() => { ok = true; if (!w.isDestroyed()) w.close(); if (quitting) app.quit(); }); });
}
let quitting = false; app.on('before-quit', () => { quitting = true; });
app.on('browser-window-created', (e, w) => setUp(w));
const SIZE = () => path.join(app.getPath('userData'), 'window.json');
function makeWindow() {
  let s = {}; try { s = JSON.parse(fs.readFileSync(SIZE())); } catch { /* first start */ }
  const w = new BrowserWindow({ width: s.width || 1280, height: s.height || 840, minWidth: 380, minHeight: 420, show: false, backgroundColor: '#123fe0', icon: path.join(__dirname, 'icon.png'), webPreferences: PREFS });
  if (s.max) w.maximize(); w.once('ready-to-show', () => w.show()); w.loadURL(HOME);
  w.on('close', () => { try { fs.writeFileSync(SIZE(), JSON.stringify({ ...w.getNormalBounds(), max: w.isMaximized() })); } catch { /* not important */ } });
}
app.on('second-instance', (e, argv) => { const l = fromArgs(argv); if (l.length) openFiles(l); else if (front()) { const w = front(); if (w.isMinimized()) w.restore(); w.focus(); } else makeWindow(); });
app.on('open-file', (e, p) => { e.preventDefault(); if (isDoc(p)) openFiles([p]); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin' || quitting) app.quit(); });
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) { started = false; makeWindow(); } });

app.whenReady().then(() => {
  try { allowed = new Set(JSON.parse(fs.readFileSync(LIST()))); } catch { /* first start */ }
  protocol.handle('app', async r => {
    const u = new URL(r.url), no = new Response('', { status: 404 }); if (u.host !== 'hearth') return no;
    if (u.pathname === '/__incoming') { const p = coming.get(u.search.slice(1)); coming.delete(u.search.slice(1)); return p ? new Response(await fs.promises.readFile(p)) : no; }
    const p = path.normalize(path.join(WWW, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname))); if (!p.startsWith(WWW + path.sep)) return no;
    try { return new Response(await fs.promises.readFile(p), { headers: { 'content-type': TYPES[path.extname(p).slice(1)] || 'application/octet-stream' } }); } catch { return no; }
  });
  const S = session.defaultSession, MAY = ['media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'storage-access'];
  S.setPermissionRequestHandler(async (wc, what, done) => { if (!wc.getURL().startsWith(ORIGIN + '/') || !MAY.includes(what)) return done(false); if (what === 'media' && process.platform === 'darwin') return done(await systemPreferences.askForMediaAccess('camera')); done(true); });
  S.setPermissionCheckHandler((wc, what, from) => from.startsWith(ORIGIN) && MAY.includes(what));
  // Google Drive answers websites only; this lets the app's own pages read the answers too.
  S.webRequest.onHeadersReceived({ urls: ['https://www.googleapis.com/*'] }, (d, done) => { const h = Object.fromEntries(Object.entries(d.responseHeaders || {}).filter(([k]) => !/^access-control-/i.test(k))); done({ responseHeaders: { ...h, 'access-control-allow-origin': [ORIGIN], 'access-control-allow-headers': ['authorization, content-type'], 'access-control-allow-methods': ['GET, POST, PATCH, PUT, DELETE'] }, ...(d.method === 'OPTIONS' ? { statusLine: 'HTTP/1.1 200 OK' } : {}) }); });
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }] }]) : null);
  waiting.unshift(...fromArgs(process.argv)); makeWindow();
});

// ---------- what the pages can ask for ----------
const mine = e => e.senderFrame?.url.startsWith(ORIGIN + '/'), win = e => BrowserWindow.fromWebContents(e.sender), answer = (n, f) => ipcMain.on(n, (e, ...a) => { let r = false; try { if (mine(e)) r = f(e, ...a); } catch (x) { console.error(n, x.message); } e.returnValue = r ?? true; });
const saves = new Map();
answer('repo', () => REPO); answer('allow', (e, p) => isDoc(p) && fs.existsSync(p) && !!allow(p));
answer('start', (e, name) => { saves.set(e.sender.id, { name: path.basename(name), parts: [] }); }); answer('chunk', (e, b) => { saves.get(e.sender.id).parts.push(Buffer.from(b, 'base64')); });
const take = e => { const s = saves.get(e.sender.id); saves.delete(e.sender.id); return { name: s.name, bytes: Buffer.concat(s.parts) }; };
answer('to', (e, p) => { const s = take(e); if (!allowed.has(path.resolve(p))) return false; write(path.resolve(p), s.bytes); return true; });
ipcMain.on('end', async e => {
  if (!mine(e)) return; const s = take(e), w = win(e), x = path.extname(s.name).slice(1), r = await dialog.showSaveDialog(w, { defaultPath: path.join(app.getPath('documents'), s.name), filters: [{ name: x.toUpperCase(), extensions: [x] }] }); let ok = false, p = '';
  if (!r.canceled && r.filePath) try { p = r.filePath; write(p, s.bytes); p = allow(p); ok = true; } catch (err) { dialog.showErrorBox('The file was not saved', err.message); }
  js(w, `onNativeSave(${ok},${JSON.stringify(ok ? p : '')})`);
});
ipcMain.on('open', async e => { if (!mine(e)) return; const r = await dialog.showOpenDialog(win(e), { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Documents', extensions: EXT }, { name: 'All files', extensions: ['*'] }] }); if (!r.canceled) give(win(e), r.filePaths); });
ipcMain.on('started', e => { if (!mine(e) || started) return; started = true; give(win(e), waiting); waiting = []; });
ipcMain.on('url', (e, u) => { if (mine(e) && /^https:\/\//.test(u)) shell.openExternal(u); });
// Google sign-in happens in the normal browser and comes back to this computer only, on a one-time address.
ipcMain.handle('loopback', e => new Promise((done, no) => {
  if (!mine(e)) return no(new Error('no')); const w = win(e), stop = () => { srv.close(); srv.closeAllConnections?.(); }, srv = http.createServer((q, r) => {
    if (q.method === 'POST' && q.url === '/done' && q.headers['sec-fetch-site'] !== 'cross-site') { let b = ''; q.on('data', c => { b += c; if (b.length > 20000) q.destroy(); }); q.on('end', () => { const h = new URLSearchParams(b); js(w, `window.onGoogleToken?.(${JSON.stringify(h.get('token') || '')},${JSON.stringify(h.get('exp') || '')},${JSON.stringify(h.get('state') || '')})`); r.end('ok'); if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } setTimeout(stop, 500); }); return; }
    r.setHeader('content-type', 'text/html; charset=utf-8'); r.end('<!doctype html><meta name="viewport" content="width=device-width"><title>Hearth Office</title><body style="font:20px system-ui;display:grid;place-items:center;height:90vh;text-align:center"><p id="p">Finishing…</p><script>const h=location.hash.slice(1);history.replaceState(null,"","/");fetch("/done",{method:"POST",body:h}).then(()=>p.textContent="You are signed in. You can close this page and go back to Hearth Office.",()=>p.textContent="Please go back to Hearth Office and try again.")</script>');
  }); srv.on('error', no); srv.listen(0, '127.0.0.1', () => done(srv.address().port)); setTimeout(stop, 6e5).unref();
}));

// ---------- updates ----------
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const FILE = () => process.platform === 'win32' ? 'Hearth-Office-Windows.exe' : process.platform === 'darwin' ? 'Hearth-Office-Mac.dmg' : process.env.APPIMAGE ? 'Hearth-Office-Linux.AppImage' : 'Hearth-Office-Linux.deb';
async function latest() {
  if (!REPO) return null; const r = await net.fetch(`${API}/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } }); if (r.status === 404) return null; if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const j = await r.json(), v = String(j.tag_name || '').replace(/^v/, ''), a = (j.assets || []).find(x => x.name === FILE());
  return /^\d+(\.\d+){0,2}$/.test(v) && newer(v, app.getVersion()) && a && a.browser_download_url.startsWith(`${FILES}/${REPO}/releases/download/`) ? { version: v, notes: String(j.body || '').replace(/<!--[^]*?-->/g, '').trim().slice(0, 600), url: a.browser_download_url, size: a.size, digest: a.digest || '' } : null;
}
ipcMain.handle('check', async e => { if (!mine(e)) return null; const u = await latest(); return u && { version: u.version, notes: u.notes }; });
ipcMain.handle('install', async e => {
  if (!mine(e)) return ''; const w = win(e), u = await latest(); if (!u) return 'none'; const r = await net.fetch(u.url); if (!r.ok) throw new Error('download ' + r.status);
  const ai = process.env.APPIMAGE, dir = process.platform === 'win32' ? fs.mkdtempSync(path.join(app.getPath('temp'), 'hearth-')) : app.getPath('downloads'), to = ai && process.platform === 'linux' ? ai + '.new' : path.join(dir, FILE()), out = fs.createWriteStream(to), sum = crypto.createHash('sha256'); let got = 0, last = -1;
  for await (const c of r.body) { const b = Buffer.from(c); sum.update(b); got += b.length; if (!out.write(b)) await new Promise(f => out.once('drain', f)); const p = Math.floor(got / u.size * 100); if (p !== last) js(w, `window.onUpdateProgress?.(${last = p})`); }
  await new Promise((f, no) => { out.on('error', no); out.end(f); }); const d = sum.digest('hex'); if (got !== u.size || u.digest && u.digest !== 'sha256:' + d) { fs.unlinkSync(to); throw new Error('The download was damaged'); }
  const leave = () => setTimeout(() => app.quit(), 600);
  if (process.platform === 'win32') { await Promise.all(BrowserWindow.getAllWindows().map(x => js(x, 'window.onQuit?.()'))); spawn(to, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref(); leave(); return 'restart'; }
  if (to.endsWith('.new')) { await Promise.all(BrowserWindow.getAllWindows().map(x => js(x, 'window.onQuit?.()'))); fs.chmodSync(to, 0o755); fs.renameSync(to, ai); app.releaseSingleInstanceLock(); spawn(ai, [], { detached: true, stdio: 'ignore', env: { ...process.env, APPIMAGE: undefined, APPDIR: undefined } }).unref(); leave(); return 'restart'; }
  await shell.openPath(to); return process.platform === 'darwin' ? 'mac' : 'deb';
});
