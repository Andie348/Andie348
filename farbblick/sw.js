importScripts("./version.js");
const CACHE_NAME = COLORFUL_CACHE_NAME;
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./version.js",
  "./color.js",
  "./app.js",
  "./cvd-worker.js",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon-32x32.png",
  "./favicon-16x16.png",
  "./favicon.ico",
  "./fonts/atkinson-hyperlegible-400-latin.woff2",
  "./fonts/atkinson-hyperlegible-400-latin-ext.woff2",
  "./fonts/atkinson-hyperlegible-700-latin.woff2",
  "./fonts/atkinson-hyperlegible-700-latin-ext.woff2",
  "./fonts/plus-jakarta-sans-latin.woff2",
  "./fonts/plus-jakarta-sans-latin-ext.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const fresh = await networkFetch;
      if (fresh) return fresh;

      if (request.mode === "navigate") {
        const fallback = await cache.match("./index.html");
        if (fallback) return fallback;
      }

      return Response.error();
    })
  );
});
