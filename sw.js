/* VIC-SOUND Listener service worker. Creator service workers are separate. */
const VERSION = "1.1.0";
const SHELL_CACHE_PREFIX = "vic-sound-shell-";
const SHELL_CACHE = `${SHELL_CACHE_PREFIX}${VERSION}`;
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./download-engine/download-engine.js",
  "./monetization-engine/monetization.js",
  "./manifest.json",
  "./icon.svg",
  "./vinyl.svg"
];
let updateRequired = false;
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const existing = await caches.keys();
    const oldCaches = existing.filter(name => name.startsWith(SHELL_CACHE_PREFIX));
    updateRequired = oldCaches.length > 0 && !oldCaches.includes(SHELL_CACHE);
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(APP_SHELL.map(async path => {
      try {
        const request = new Request(path, { cache: "reload" });
        const response = await fetch(request);
        if (response.ok && (response.type === "basic" || response.type === "cors")) await cache.put(request, response);
      } catch (_) { /* Optional shell asset failure must not block installation. */ }
    }));
    if (!updateRequired) await self.skipWaiting();
    else {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      clients.forEach(client => client.postMessage({ type: "VIC_SOUND_UPDATE_AVAILABLE", version: VERSION }));
    }
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map(name => name.startsWith(SHELL_CACHE_PREFIX) && name !== SHELL_CACHE ? caches.delete(name) : Promise.resolve(false)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", event => {
  const message = event.data || {};
  if (message.type === "CHECK_UPDATE_STATUS") event.waitUntil((async () => {
    const names = await caches.keys();
    updateRequired = names.some(name => name.startsWith(SHELL_CACHE_PREFIX) && name !== SHELL_CACHE);
    const reply = { type: "VIC_SOUND_UPDATE_STATUS", version: VERSION, updateRequired };
    if (event.ports?.[0]) event.ports[0].postMessage(reply); else event.source?.postMessage(reply);
  })());
  if (message.type === "SKIP_WAITING" && updateRequired) self.skipWaiting();
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const isShellFile = APP_SHELL.some(path => new URL(path, self.location.href).pathname === url.pathname);
  if (!isShellFile) return;
  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    try {
      const response = await fetch(request, { cache: "no-store" });
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === "navigate") { const fallback = await cache.match("./index.html"); if (fallback) return fallback; }
      throw error;
    }
  })());
});
