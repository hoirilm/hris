// Minimal PWA Service Worker for KaryaHR
// Security guarantee: NEVER cache authenticated HTML, JSON, payroll, or private attachments.
const STATIC_CACHE = 'karyahr-static-v1';
const STATIC_ASSETS = [
    '/manifest.webmanifest',
    '/favicon.svg',
    '/icon-192.svg',
    '/icon-512.svg',
    '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(STATIC_CACHE)
            .then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== STATIC_CACHE)
                        .map((key) => caches.delete(key)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Only cache static public icons/manifest; always go to network for app routes & sensitive data
    if (STATIC_ASSETS.includes(url.pathname)) {
        event.respondWith(
            caches
                .match(request)
                .then((cached) => cached || fetch(request)),
        );
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(
                () =>
                    new Response(
                        '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — KaryaHR</title><style>body{font-family:system-ui,sans-serif;display:flex;min-height:100svh;align-items:center;justify-content:center;margin:0;background:#18202c;color:#eef2f7;padding:24px;text-align:center}button{margin-top:16px;padding:10px 18px;border:0;border-radius:10px;background:#14b8a6;color:#0f172a;font-weight:600;cursor:pointer}</style></head><body><div><h1>Koneksi Terputus</h1><p>Periksa internet Anda lalu coba muat ulang untuk melanjutkan absensi atau membuka data HRIS.</p><button onclick="location.reload()">Coba Lagi</button></div></body></html>',
                        {
                            status: 503,
                            headers: { 'Content-Type': 'text/html; charset=utf-8' },
                        },
                    ),
            ),
        );
    }
});
