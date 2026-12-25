/* Muslim Cave PWA Service Worker — Offline App Shell, Catalog SWR & Saved Audio */
const VERSION = 'v2';
const STATIC_CACHE = `mc-static-${VERSION}`;
const PAGES_CACHE = `mc-pages-${VERSION}`;
const API_CACHE = `mc-api-${VERSION}`;
const OFFLINE_AUDIO_CACHE = 'mc-offline-audio-v1';

const SHARE_DB_NAME = 'mc_share_target_db';
const SHARE_STORE_NAME = 'pending';

function openShareDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePendingShare(payload) {
  const db = await openShareDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
    tx.objectStore(SHARE_STORE_NAME).put(payload, 'latest');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const PRECACHE_URLS = [
  '/',
  '/surahs',
  '/explore',
  '/library',
  '/music-free',
  '/browse',
  '/share-target',
  '/site.webmanifest',
  '/favicon-192x192.png',
  '/android-chrome-512x512.png',
  '/apple-touch-icon.png',
];

const CACHEABLE_API_PREFIXES = [
  '/api/quran/',
  '/api/categories',
  '/api/creators',
  '/api/series',
  '/api/browse',
  '/api/audio-items',
  '/api/radio-stations',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGES_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetch(url, { credentials: 'same-origin' })
            .then((res) => {
              if (res && res.ok) return cache.put(url, res);
            })
            .catch(() => {})
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([STATIC_CACHE, PAGES_CACHE, API_CACHE, OFFLINE_AUDIO_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (!keep.has(key)) return caches.delete(key);
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 0. Android PWA Web Share Target POST handler (multipart/form-data)
  if (request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData();
          const title = String(formData.get('title') || '').trim();
          const text = String(formData.get('text') || '').trim();
          const rawUrl = String(formData.get('url') || '').trim();
          const mediaEntries = formData.getAll('media');

          const files = [];
          for (const entry of mediaEntries) {
            if (entry && typeof entry === 'object' && typeof entry.arrayBuffer === 'function' && entry.size > 0) {
              files.push({
                name: entry.name || 'shared-media',
                type: entry.type || 'application/octet-stream',
                size: entry.size,
                blob: entry,
              });
            }
          }

          await savePendingShare({
            title,
            text,
            url: rawUrl,
            files,
            receivedAt: Date.now(),
          });

          return Response.redirect('/share-target?source=sw', 303);
        } catch {
          return Response.redirect('/share-target?error=invalid_payload', 303);
        }
      })()
    );
    return;
  }

  if (request.method !== 'GET') return;

  // Never intercept SW script itself
  if (url.pathname === '/sw.js') return;

  // 1. Saved Offline Audio Streams: serve from offline audio cache if saved; otherwise pass-through for Range support
  if (url.pathname.startsWith('/api/stream/')) {
    event.respondWith(
      caches.open(OFFLINE_AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(url.pathname);
        if (cached) return cached;
        return fetch(request);
      })
    );
    return;
  }

  // 2. Never cache auth, admin, music-free mutations/jobs, or insights
  if (
    url.pathname.startsWith('/api/auth/') ||
    url.pathname.startsWith('/api/admin/') ||
    url.pathname.startsWith('/api/music-free/') ||
    url.pathname.startsWith('/api/insights/')
  ) {
    return;
  }

  // 3. Static assets (_next/static, brand, artwork, images, icons): Cache-First
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.startsWith('/artwork/') ||
    url.pathname.startsWith('/images/') ||
    /\.(png|jpg|jpeg|webp|svg|ico|woff2?|css|js|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const res = await fetch(request);
          if (res && res.ok) {
            cache.put(request, res.clone());
          }
          return res;
        } catch (err) {
          if (cached) return cached;
          throw err;
        }
      })
    );
    return;
  }

  // 4. Read-only Public Catalog API: Stale-While-Revalidate
  if (CACHEABLE_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkRes = await networkPromise;
        if (networkRes) return networkRes;

        return new Response(
          JSON.stringify({ success: false, offline: true, data: [] }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );
    return;
  }

  // 5. Page Navigations (HTML): Network-First with Cache Fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(PAGES_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res && res.ok) {
            cache.put(request, res.clone());
          }
          return res;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          const libraryFallback = await cache.match('/library');
          if (libraryFallback && url.pathname.startsWith('/library')) return libraryFallback;
          const homeFallback = await cache.match('/');
          if (homeFallback) return homeFallback;
          return new Response(
            '<!doctype html><html><body style="background:#121212;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px"><div><h2>You are offline</h2><p style="color:#a3a3a3">Open your Saved Offline songs in Library once connected, or reconnect to load this page.</p></div></body></html>',
            { status: 200, headers: { 'Content-Type': 'text/html' } }
          );
        }
      })
    );
  }
});
