// Updates. The website compares its own version.json with the one online. The Windows, Mac, Linux
// and Android apps ask the project's GitHub releases.
import { el, toast, dialog } from './ui.js';
import { native, inClaude, repo } from './sync.js';
const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const json = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status }); return r.json(); };
export const canUpdate = !inClaude; export let found = null; let mine; const told = new Set(); export const onfound = f => told.add(f);
export const version = () => mine ||= json('version.json').then(j => j.version).catch(() => '');
export async function check() { // the newer version, null when up to date; throws when it cannot tell
  const v = await version(); let n = null;
  if (native?.desktop) n = await native.checkUpdate();
  else if (native) { if (!repo()) throw new Error('repo'); let j; try { j = await json(`https://api.github.com/repos/${repo()}/releases/latest`); } catch (e) { if (e.status !== 404) throw e; } const a = j?.assets?.find(x => x.name === 'Hearth-Office.apk'), m = /<!-- android ([\d.]+) -->/.exec(j?.body || ''); if (a && m && newer(m[1], v)) n = { version: m[1], notes: j.body.replace(/<!--[^]*?-->/g, '').trim().slice(0, 600), url: a.browser_download_url }; }
  else { const j = await json('version.json?now=' + Date.now(), { cache: 'no-store' }); if (v && newer(j.version, v)) n = { version: j.version, notes: j.notes || '' }; }
  found = n; told.forEach(f => f()); return n;
}
export async function install(before) {
  if (!found) return; if (await dialog('Update to version ' + found.version, el('div', {}, found.notes && el('p', { textContent: found.notes, style: { whiteSpace: 'pre-line' } }), el('p', { textContent: 'Your documents and signatures stay as they are.' })), [['Later', ''], ['Update', 'ok', 1]]) !== 'ok') return;
  await before();
  if (native?.desktop) {
    window.onUpdateProgress = p => toast(`Downloading the update… ${p}%`, 60000); toast('Downloading the update…', 60000);
    try { const r = await native.installUpdate(); toast(''); if (r === 'restart') toast('Restarting…', 20000); if (r === 'mac') dialog('Almost done', el('p', { textContent: 'The new version is open in Finder. Quit Hearth Office, then drag it onto Applications and choose Replace.' })); if (r === 'deb') dialog('Almost done', el('p', { textContent: 'The new version is in your Downloads folder and should now be open in your software installer. Choose Install there, then start Hearth Office again.' })); }
    catch (e) { console.warn(e); toast('The update could not be downloaded. Please try again later.', 6000); } return;
  }
  if (native) { native.openUrl(found.url); return toast('Your browser is downloading the update. Open it when it is ready, then choose Update.', 9000); }
  toast('Updating…', 20000); try { const r = await navigator.serviceWorker?.getRegistration(); await r?.unregister(); for (const k of await caches.keys()) if (/^hearth-/.test(k)) await caches.delete(k); } catch { /* no stored copy */ } location.reload();
}
