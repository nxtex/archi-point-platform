const CACHE_NAME = "archipoint-pwa-v4";
const LEGACY_CACHES = ["archipoint-pwa-v1", "archipoint-pwa-v2", "archipoint-pwa-v3"];
const APP_SHELL = ["/", "/manifest.webmanifest", "/favicon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("archipoint-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Laisser les navigations à TanStack Start/Vercel : les routes applicatives
  // nécessitent leur réponse serveur et ne doivent pas être remplacées par "/".
  if (request.mode === "navigate") return;

  // Ne jamais intercepter les appels API, les données dynamiques ou les probes.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_build/") ||
    url.pathname === "/exports" ||
    url.searchParams.has("__connectivity")
  ) return;

  // Seuls les fichiers statiques versionnés (JS, CSS, images, polices) sont mis en cache.
  const isStaticAsset = /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|webmanifest)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
