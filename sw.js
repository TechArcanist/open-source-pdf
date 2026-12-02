/* Open Source PDF service worker: offline app shell + cached CDN libraries */
const VERSION = 'osp-v12';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/core.js', 'js/i18n.js', 'js/icons.js', 'js/tools.js', 'js/tools2.js', 'js/tools3.js', 'js/tools4.js', 'js/tools5.js', 'js/tools6.js', 'js/tools7.js', 'js/app.js', 'js/cloud.js', 'manifest.json', 'icon.svg'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), same = url.origin === location.origin;
  const cdn = /(^|\.)jsdelivr\.net$|tessdata\.projectnaptha\.com$|unpkg\.com$/.test(url.hostname);
  if (!same && !cdn) return;
  if (same) { // network first so deploys show up immediately; fall back to cache offline
    const fresh = req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' });   // always revalidate with the server (cheap 304) so updates show at once
    e.respondWith(fetch(fresh).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return r; }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
  } else { // versioned CDN files never change: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; })));
  }
});
