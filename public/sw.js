// Daktarly service worker: keeps pictures and the site's own files in the browser so pages open faster,
// and still open when the connection is slow or gone.
//
// It only touches two kinds of requests:
//   1. pictures from Cloudinary  -> shown from the cache at once, refreshed quietly in the background
//   2. the site's own files      -> built files (hashed, never change) from the cache; pages network first
// Everything else (Firebase sign in, Firestore data, reviews, appointments) goes straight to the network
// and is never stored here, so patient data is never kept in this cache.

const VERSION = "v1";
const STATIC = `daktarly-static-${VERSION}`;
const IMAGES = `daktarly-images-${VERSION}`;
const MAX_IMAGES = 150;

const isImageHost = (url) => url.hostname === "res.cloudinary.com";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Remove caches from older versions.
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== STATIC && n !== IMAGES && n.startsWith("daktarly-")).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

// Keep the cache from growing for ever: drop the oldest entries.
const trim = async (cache, max) => {
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
};

const store = async (cacheName, request, response, max) => {
  // Only complete, successful answers are kept (not errors, not opaque cross-site answers).
  if (!response || !response.ok) return;
  const cache = await caches.open(cacheName);
  await cache.put(request, response.clone());
  if (max) await trim(cache, max);
};

// Cached copy at once; a fresh copy is fetched behind the scenes for next time.
const staleWhileRevalidate = async (event, cacheName, max) => {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request)
    .then(async (response) => {
      await store(cacheName, event.request, response, max);
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) || Response.error();
};

// Files with a hash in their name never change, so the cache is always right.
const cacheFirst = async (event, cacheName) => {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  await store(cacheName, event.request, response);
  return response;
};

// Pages: the newest version when online, the last one seen when offline.
const networkFirst = async (event, cacheName) => {
  try {
    const response = await fetch(event.request);
    await store(cacheName, event.request, response);
    return response;
  } catch {
    const cache = await caches.open(cacheName);
    return (await cache.match(event.request)) || (await cache.match(new URL("./", self.location).href)) || Response.error();
  }
};

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (isImageHost(url)) {
    event.respondWith(staleWhileRevalidate(event, IMAGES, MAX_IMAGES));
    return;
  }

  if (url.origin !== self.location.origin) return; // Firebase, Google and everything else: untouched

  if (request.mode === "navigate") event.respondWith(networkFirst(event, STATIC));
  else if (url.pathname.includes("/assets/")) event.respondWith(cacheFirst(event, STATIC));
  else event.respondWith(staleWhileRevalidate(event, STATIC, 80));
});
