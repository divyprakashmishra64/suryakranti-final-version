importScripts("/ota-build.js");

const PREFIX = "suryakanti-shell-";
const CACHE = `${PREFIX}v2-${self.SURYAKRANTI_BUILD_ID}`;
const SHELL_ASSETS = [
  "/manifest.webmanifest", "/icons/suryakanti-192.png", "/icons/suryakanti-512.png",
  "/heritage/rumi-darwaza.webp", "/fonts/dm-sans.woff2", "/fonts/instrument-serif.woff2",
];
const SHELL_PAGES = ["/offline", "/dashboard/wallet"];

function installRequest(path) {
  return new Request(path, { cache: "reload", credentials: "omit", signal: AbortSignal.timeout(6000) });
}

function cacheableHtml(response) {
  return response.ok && !response.redirected && response.headers.get("content-type")?.includes("text/html")
    && !/\b(?:private|no-store)\b/i.test(response.headers.get("cache-control") ?? "");
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL_ASSETS.map(installRequest));
    for (const page of SHELL_PAGES) {
      try {
        const response = await fetch(installRequest(page));
        if (!cacheableHtml(response)) {
          if (page === "/offline") throw new Error("Offline shell not available");
          continue;
        }
        await cache.put(page, response.clone());
        const html = await response.text();
        const assets = new Set(Array.from(
          html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), (item) => item[1],
        ));
        await Promise.allSettled([...assets].map((file) => cache.add(installRequest(file))));
      } catch (error) {
        if (page === "/offline") throw error;
      }
    }
    // The first install activates normally. A replacement waits for consent.
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "APPLY_UPDATE") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && !url.pathname.startsWith("/admin")) {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        const cache = await caches.open(CACHE);
        return (SHELL_PAGES.includes(url.pathname) && await cache.match(url.pathname))
          || await cache.match("/offline") || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || SHELL_ASSETS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const stored = await cache.match(request);
      if (stored) return stored;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    })());
  }
});
