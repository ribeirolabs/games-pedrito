/*
 * The game without internet. vite.config.ts puts BUILD = { id, page, files } above this: the first page and the files it needs.
 * It comes with every build, so a new one replaces the old one whole: page and files always belong together.
 */
const CACHE = `pedrito-${BUILD.id}`;

self.addEventListener('install', (e) => {
  // An open page has all it needs in memory, so nobody has to wait for it to close.
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(BUILD.files)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e, { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  // The page always comes from the server when there is one: it must match the rooms there.
  if (request.mode === 'navigate' && pathname === '/') e.respondWith(fetch(request).catch(() => new Response(BUILD.page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
  // Another content has another name, so these never go stale. What keeps its name, such as the icons, is left alone, and so is /api.
  else if (BUILD.files.includes(pathname)) e.respondWith(caches.match(request, { cacheName: CACHE, ignoreVary: true }).then((kept) => kept ?? fetch(request)));
});
