// ============================================
// BIOLAUNCH - SERVICE WORKER
// ============================================

const CACHE_NAME = "biolaunch-v1.0.0";

const APP_FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./manifest.json"
];

// ============================================
// INSTALL - SIMPAN FAIL APLIKASI
// ============================================

self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_NAME)
            .then(cache => {

                return cache.addAll(APP_FILES);

            })
            .then(() => self.skipWaiting())

    );

});

// ============================================
// ACTIVATE - BUANG CACHE VERSI LAMA
// ============================================

self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys()
            .then(keys => {

                return Promise.all(

                    keys
                        .filter(key =>
                            key.startsWith("biolaunch-") &&
                            key !== CACHE_NAME
                        )
                        .map(key => caches.delete(key))

                );

            })
            .then(() => self.clients.claim())

    );

});

// ============================================
// FETCH - ONLINE DAN OFFLINE
// ============================================

self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    if (url.origin !== self.location.origin) return;

    event.respondWith(

        caches.match(event.request)
            .then(cachedResponse => {

                if (cachedResponse) {

                    return cachedResponse;

                }

                return fetch(event.request)
                    .then(response => {

                        if (!response.ok) {

                            return response;

                        }

                        const responseClone =
                            response.clone();

                        caches.open(CACHE_NAME)
                            .then(cache => {

                                cache.put(
                                    event.request,
                                    responseClone
                                );

                            });

                        return response;

                    })
                    .catch(() => {

                        if (
                            event.request.mode === "navigate"
                        ) {

                            return caches.match(
                                "./index.html"
                            );

                        }

                        return Response.error();

                    });

            })

    );

});