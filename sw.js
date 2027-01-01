// Keeps the whole app on the device, so it opens at once and works offline.
// People get a new version when the number in version.json goes up (config.js is always fetched fresh).
const V = 'hearth-5';
const CORE = ['./', 'index.html', 'shell.js', 'ui.js', 'store.js', 'sync.js', 'sign.js', 'lock.js', 'rich.js', 'word.js', 'ink.js', 'sheet.js', 'formula.js', 'chart.js', 'slides.js', 'pdf.js', 'update.js', 'version.json', 'config.js', 'vendor/formulajs.js', 'vendor/ssf.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/ui.woff2', 'fonts/sig1.woff2', 'fonts/sig2.woff2', 'fonts/sig3.woff2'];
const REST = ['engine.js', 'pdfium.js', 'pdfium.wasm', 'pdfout.js', 'docx.js', 'xlsx.js', 'pptx.js', 'scan.js', 'extras.js', 'word2.js', 'sheet2.js', 'slides2.js', 'pdf2.js', 'word3.js', 'sheet3.js', 'slides3.js', 'pdf3.js', 'art.js', 'help.js', 'vendor/jszip.min.js', 'vendor/exceljs.min.js', 'vendor/pptxgen.js', 'vendor/tesseract.js', 'vendor/tesseract-worker.js', 'vendor/tesseract-core.js', 'vendor/eng.bin', 'fonts/LiberationSans-Regular.ttf', 'fonts/LiberationSans-Bold.ttf'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(hearth|pdf)-/.test(x) && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'rest') e.waitUntil(caches.open(V).then(async c => { for (const f of REST) if (!await c.match(f)) await c.add(f).catch(() => {}); })); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('now') || /\.(apk|exe|dmg|deb|AppImage)$/.test(u.pathname)) return;
  e.respondWith(caches.open(V).then(async c => {
    const key = u.origin + u.pathname, hit = await c.match(key), net = () => fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(r => { if (r.ok && r.status === 200) c.put(key, r.clone()); return r; });
    if (u.pathname.endsWith('/config.js')) return Promise.race([net(), new Promise((_, no) => setTimeout(no, 1500))]).catch(() => hit || net());
    return hit || net();
  }));
});
