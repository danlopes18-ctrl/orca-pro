/**
 * ORÇA.PRO — Service Worker Offline-First (Zero Backend / GitHub Pages Ready)
 * Cacheia 100% dos assets locais do micro-app, incluindo bundles offline jsPDF e QR Code.
 */

const CACHE_NAME = 'orcapro-pwa-v1';

const PRECACHE_ASSETS = [
  './manifest.webmanifest',
  './app/index.html',
  './app/styles.css',
  './app/app.js',
  './app/src/core.js',
  './app/src/pix-brcode.js',
  './app/src/qrcode-svg.js',
  './app/src/pdf-generator.js',
  './app/vendor/qrcode.min.js',
  './app/vendor/jspdf.umd.min.js',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache individual para resiliência (não falha todo o SW se um ícone opcional ainda não existir)
      await Promise.allSettled(
        PRECACHE_ASSETS.map((assetPath) =>
          cache.add(new Request(assetPath, { cache: 'reload' })).catch(() => {})
        )
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Ignora esquemas não-HTTP (ex.: chrome-extension)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Para assets da mesma origem: Cache-First com atualização em background (Stale-While-Revalidate)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const networkResponse = await networkPromise;
        if (networkResponse) return networkResponse;

        // Fallback offline para navegação dentro do /app/
        if (request.mode === 'navigate') {
          const appFallback = await cache.match('./app/index.html');
          if (appFallback) return appFallback;
        }
        return new Response('Você está offline.', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  // Para fontes Google Fonts: Cache-First opcional sem nunca bloquear o app offline
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const resp = await fetch(request);
          if (resp && resp.ok) {
            cache.put(request, resp.clone()).catch(() => {});
          }
          return resp;
        } catch {
          return new Response('', { status: 204 });
        }
      })
    );
  }
});
