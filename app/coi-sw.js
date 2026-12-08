// Cross-origin isolation for static hosts that cannot set headers (GitHub Pages): this service worker adds
// COOP/COEP to every same-origin response, so the page gets SharedArrayBuffer and onnxruntime-web can use several
// threads (measured on a 6-core laptop: about 0.7 s per photo instead of 2.1 s, same labels at every point).
// Same idea as the MIT "coi-serviceworker" by Guido Zuidhof, written here in a few lines.
//
// Offline: every same-origin file the app loads is also kept in a cache. The network is always tried first, so a
// new version is picked up as soon as there is a connection; the cached copy is used only when the fetch fails,
// so the app opens again without internet (the models are cached separately by js/worker.js).
const SHELL_CACHE = "reefscan-shell-v1";

// files the page loads late (images further down the home page) or not at all on a first visit
const SHELL_PRELOAD = ["./", "index.html", "img/favicon.svg", "img/hero_val_101.jpg", "img/how_area_101.jpg"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_PRELOAD)).catch(() => {}));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("reefscan-shell-") && name !== SHELL_CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

function isolate(response) {
  if (response.status === 0) return response;
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    // only whole, successful GET responses are kept (a video range request gives 206 and is skipped)
    if (request.method === "GET" && response.status === 200) {
      const copy = response.clone();
      caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
    }
    return isolate(response);
  } catch (error) {
    const cached = await caches.match(request, { cacheName: SHELL_CACHE, ignoreSearch: true });
    if (cached) return isolate(cached);
    // an address the cache does not hold, opened offline: fall back to the app page itself
    if (request.mode === "navigate") {
      const page = await caches.match("./", { cacheName: SHELL_CACHE }) || await caches.match("index.html", { cacheName: SHELL_CACHE });
      if (page) return isolate(page);
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.cache === "only-if-cached" && request.mode !== "same-origin") return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
