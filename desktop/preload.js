// The small set of things the pages may ask the desktop app to do.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const now = (n, ...a) => ipcRenderer.sendSync(n, ...a), ask = (n, ...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('HearthDesktop', {
  desktop: true, os: process.platform,
  repo: () => now('repo'), incoming: () => '', openDoc: () => ipcRenderer.send('open'), started: () => ipcRenderer.send('started'),
  openUrl: u => ipcRenderer.send('url', String(u)), loopback: () => ask('loopback'),
  saveStart: n => now('start', String(n)), saveChunk: b => now('chunk', String(b)), saveEnd: () => ipcRenderer.send('end'), saveTo: p => now('to', String(p)),
  pathOf: f => { try { const p = webUtils.getPathForFile(f); return p && now('allow', p) ? p : ''; } catch { return ''; } },
  checkUpdate: () => ask('check'), installUpdate: () => ask('install')
});
