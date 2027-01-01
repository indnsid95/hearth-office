// Saved signatures. Kept on the device, and synced through either
//  - Google Drive's hidden app folder (your own website and the Android app), or
//  - the private per-person store of the page on claude.ai.
const KEY = 'sigs', TOK = 'gtoken', DRIVE = 'https://www.googleapis.com/';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const native = window.Android || window.HearthDesktop || null;
// The GitHub project this copy came from, as owner/name.
export const repo = () => { const r = native?.repo?.() || window.APP_CONFIG?.repo || '', m = /^([\w-]+)\.github\.io$/.exec(location.hostname); return r || (m ? m[1] + '/' + (location.pathname.split('/')[1]?.replace(/^index\.html$/, '') || location.hostname) : ''); };
const siteOf = r => { if (!r) return ''; const [o, n] = r.split('/'); return `https://${o.toLowerCase()}.github.io/${n.toLowerCase() === o.toLowerCase() + '.github.io' ? '' : n + '/'}`; };
export const inClaude = !native && !!window.claude?.use;
const clientId = () => window.APP_CONFIG?.googleClientId?.trim() || '';

export const sync = { sigs: inClaude ? [] : get(KEY, []), mode: 'local', email: '', busy: false, error: '', onchange() {} };
const gone = () => get('gone', []);
const changed = () => { if (!inClaude || sync.mode === 'local') put(KEY, sync.sigs); sync.onchange(); };
const okEnc = e => e?.v === 1 && ['salt', 'iv', 'data'].every(k => typeof e[k] === 'string' && /^[A-Za-z0-9+/=]+$/.test(e[k])) && Number.isInteger(e.it) && e.it >= 1e5 && e.it <= 5e6;
const okImg = s => okEnc(s?.enc) || typeof s?.img === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.img);

// ---------- claude.ai ----------
let db, base;
async function startClaude() {
  const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]); const id = await u?.id?.();
  if (!d || !id) { sync.sigs = get(KEY, []); sync.onchange(); return; }
  db = d; base = 'data/users/' + id;
  db.collection(base).onSnapshot(s => {
    sync.mode = 'claude'; sync.sigs = s.docs.map(x => ({ id: x.id, ...x.data() })).filter(okImg).sort((a, b) => a.t - b.t); sync.onchange();
  }, () => { sync.error = 'Could not reach your account'; sync.onchange(); });
}

// ---------- Google ----------
const tok = () => { const t = get(TOK, null); return t && t.exp > Date.now() + 60000 ? t.v : ''; };
export const wasSignedIn = () => !!get('gmail', '');
const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
function goGoogle(state, silent) {
  const q = new URLSearchParams({ client_id: clientId(), redirect_uri: location.origin + location.pathname, response_type: 'token', scope: 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file', state, include_granted_scopes: 'true' });
  const mail = get('gmail', ''); if (mail) q.set('login_hint', mail); if (silent) q.set('prompt', 'none');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
export function signIn(silent) {            // returns what is missing, if anything
  const n = rnd(); put('gstate', n);
  if (native) { const site = get('site', '') || siteOf(repo()); if (!site) return 'site'; if (native.desktop) { native.loopback().then(p => native.openUrl(site + '?desk=' + n + '.' + p), () => { sync.error = 'Sign-in could not start. Please try again.'; sync.onchange(); }); return ''; } native.openUrl(site + '?app=' + n); return ''; }
  if (!clientId()) return 'setup';
  goGoogle(n, silent); return '';
}
export const setSite = s => put('site', s);
export function signOut() {
  const t = tok(); if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => {});
  put(TOK, null); put('gmail', null); put('gone', null); sync.sigs = []; sync.mode = 'local'; sync.email = ''; changed();
}
function accept(v, secs, state) {
  if (!state || state !== get('gstate', '')) { sync.error = 'Sign-in could not be confirmed. Please try again.'; sync.onchange(); return; }
  put('gstate', null); put(TOK, { v, exp: Date.now() + (+secs || 3600) * 1000 }); pull(true);
}
window.onGoogleToken = accept;              // called by the Android app
const api = async (path, o = {}) => {
  const r = await fetch(DRIVE + path, { ...o, headers: { Authorization: 'Bearer ' + tok(), ...o.headers } });
  if (r.status === 401) put(TOK, null); if (!r.ok && !(o.method === 'DELETE' && r.status === 404)) throw new Error('drive ' + r.status); return r;
};
async function upload(s) {
  const B = 'sig' + rnd(), meta = { name: `sig-${s.id}.json`, parents: ['appDataFolder'] }, { synced, file, ...data } = s;
  const r = await api('upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + B }, body: `--${B}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n--${B}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${B}--` });
  s.file = (await r.json()).id; s.synced = true;
}
let last = 0;
export async function pull(force) {
  if (inClaude || sync.busy || !tok() || (!force && Date.now() - last < 15000)) return;
  sync.busy = true; sync.error = ''; sync.onchange();
  try {
    if (!get('gmail', '')) put('gmail', (await (await api('drive/v3/about?fields=user(emailAddress)')).json()).user?.emailAddress || 'Google');
    sync.email = get('gmail', ''); sync.mode = 'google';
    const { files = [] } = await (await api('drive/v3/files?spaces=appDataFolder&pageSize=200&fields=files(id,name)')).json();
    const dead = gone(), remote = files.filter(f => /^sig-.+\.json$/.test(f.name)).map(f => ({ file: f.id, id: f.name.slice(4, -5) }));
    for (const f of remote.filter(f => dead.includes(f.id))) await api('drive/v3/files/' + f.file, { method: 'DELETE' }); put('gone', null);
    const live = remote.filter(f => !dead.includes(f.id)), ids = live.map(f => f.id);
    sync.sigs = sync.sigs.filter(s => !s.synced || ids.includes(s.id));
    for (const f of live) if (!sync.sigs.some(s => s.id === f.id)) { const s = await (await api(`drive/v3/files/${f.file}?alt=media`)).json(); if (okImg(s)) sync.sigs.push({ ...s, id: f.id, file: f.file, synced: true }); }
    for (const s of sync.sigs) if (!s.synced) await upload(s);
    sync.sigs.sort((a, b) => a.t - b.t); last = Date.now();
  } catch (e) { sync.error = navigator.onLine ? 'Could not sync. Please try again.' : 'Offline. Will sync later.'; }
  sync.busy = false; changed();
}
export const configured = () => !!native || !!clientId();
export const needsRenew = () => !inClaude && wasSignedIn() && !tok();

// Documents in Google Drive. The app only sees files that it saved there itself.
export const driveReady = () => !inClaude && !!tok();
const FOLDER = 'Hearth Office', J = { 'Content-Type': 'application/json' };
async function folder() {
  const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`), { files = [] } = await (await api(`drive/v3/files?q=${q}&fields=files(id)`)).json();
  return files[0]?.id || (await (await api('drive/v3/files?fields=id', { method: 'POST', headers: J, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
}
export async function driveSave(id, name, mime, bytes) {
  const meta = JSON.stringify(id ? { name } : { name, parents: [await folder()] }), B = 'doc' + rnd(), body = new Blob([`--${B}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${B}\r\nContent-Type: ${mime}\r\n\r\n`, bytes, `\r\n--${B}--`]);
  try { return (await (await api(`upload/drive/v3/files${id ? '/' + id : ''}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + B }, body })).json()).id; }
  catch (e) { if (id && /404/.test(e.message)) return driveSave('', name, mime, bytes); throw e; }
}
export const driveList = async () => (await (await api(`drive/v3/files?q=${encodeURIComponent("trashed=false and mimeType!='application/vnd.google-apps.folder'")}&orderBy=modifiedTime desc&pageSize=60&fields=files(id,name,modifiedTime)`)).json()).files || [];
export const driveGet = async id => new Uint8Array(await (await api(`drive/v3/files/${id}?alt=media`)).arrayBuffer());

// ---------- shared ----------
export async function add(s) {
  s = { id: rnd().slice(0, 12), t: Date.now(), ...s };
  if (db) { await db.doc(base + '/' + s.id).set(s); return s; }
  sync.sigs.push(s); changed(); pull(true); return s;
}
// Puts other versions in place of saved signatures, used when the lock goes on or off. The old ones are deleted everywhere.
export async function swapAll(list) { // list: [{ old, now }], where now holds either img, w, h or enc
  if (db) { for (const { old, now } of list) await db.doc(base + '/' + old.id).set({ id: old.id, t: old.t, ...now }); return; }
  const dead = list.filter(x => x.old.synced).map(x => x.old.id); if (dead.length) put('gone', [...gone(), ...dead]);
  for (const { old, now } of list) { const i = sync.sigs.findIndex(s => s.id === old.id); if (i >= 0) sync.sigs[i] = { id: rnd().slice(0, 12), t: old.t, ...now }; } changed(); last = 0; await pull(true);
}
export async function remove(s) {
  if (db) return db.doc(base + '/' + s.id).delete();
  sync.sigs = sync.sigs.filter(x => x.id !== s.id); if (s.synced) put('gone', [...gone(), s.id]); changed(); pull(true);
}
export function start() {                   // returns true when the page is about to leave for Google
  if (inClaude) { startClaude(); return false; }
  const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search), app = q.get('app'), desk = q.get('desk');
  if (desk && /^[0-9a-f]{32}\.\d{4,5}$/.test(desk) && !native) { if (clientId()) { goGoogle('desk.' + desk); return true; } sync.error = 'Add your Google Client ID to config.js first.'; }
  if (app && /^[0-9a-f]{32}$/.test(app) && !native) { if (clientId()) { goGoogle('app.' + app); return true; } sync.error = 'Add your Google Client ID to config.js first.'; }
  if (h.get('state')) {
    const st = h.get('state'); history.replaceState(null, '', location.pathname);
    const dk = /^desk\.([0-9a-f]{32})\.(\d{4,5})$/.exec(st); if (dk && h.get('access_token')) { location.replace(`http://127.0.0.1:${dk[2]}/#` + new URLSearchParams({ token: h.get('access_token'), exp: h.get('expires_in') || '', state: dk[1] })); return true; } // back to the app on this computer
    if (st.startsWith('app.') && h.get('access_token')) {
      sync.toApp = `intent://token#Intent;scheme=mypdfeditor;package=app.mypdfeditor;S.token=${encodeURIComponent(h.get('access_token'))};S.exp=${encodeURIComponent(h.get('expires_in') || '')};S.state=${encodeURIComponent(st.slice(4))};end`;
      return false;
    }
    if (h.get('access_token')) accept(h.get('access_token'), h.get('expires_in'), st); else if (h.get('error')) { put('gtried', Date.now()); if (!/interaction|login|consent|account/.test(h.get('error'))) sync.error = 'Google sign-in was not finished.'; }
  } else if (tok()) pull(true);
  else if (!native && wasSignedIn() && clientId() && navigator.onLine && !(navigator.standalone) && Date.now() - get('gtried', 0) > 6e5) { put('gtried', Date.now()); signIn(true); return true; }
  sync.email = get('gmail', ''); if (sync.email) sync.mode = 'google';
  document.addEventListener('visibilitychange', () => document.hidden || pull());
  return false;
}
