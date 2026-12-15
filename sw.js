const CACHE_NAME = 'dkb-client-portal-v1';
const STATIC_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './logo.png'
];

// Install immediately without waiting for old tabs/PWAs to close
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
    );
});

// Clean old caches and take control of all open clients immediately
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

// Network-First for HTML navigations; Stale-While-Revalidate for local static assets
self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    // Let Firebase / external CDNs handle their own caching
    if (url.origin !== self.location.origin) return;

    const isHtmlNavigation =
        req.mode === 'navigate' ||
        (req.headers.get('accept') || '').includes('text/html');

    if (isHtmlNavigation) {
        event.respondWith(
            fetch(req)
                .then((networkRes) => {
                    const copy = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                    return networkRes;
                })
                .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((networkRes) => {
                    if (networkRes && networkRes.status === 200) {
                        const copy = networkRes.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                    }
                    return networkRes;
                })
                .catch(() => cached);

            return cached || networkFetch;
        })
    );
});
