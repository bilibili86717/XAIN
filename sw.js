/* Service Worker：离线优先的运行时缓存。
 * - 页面导航：网络优先，断网回退到缓存的 index.html
 * - 同源静态资源（带 hash 的 JS/CSS/图标）：缓存优先，后台更新
 * 发新版时把 VERSION 加一即可让旧缓存失效。 */
const VERSION = "v10";
const PREFIX = "dxf-outline-";
const CACHE = PREFIX + VERSION;
const SHELL = ["./", "./index.html", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);

      if (req.mode === "navigate") {
        const res = await network;
        if (res) return res;
        return (
          (await cache.match(req)) ||
          (await cache.match("./index.html")) ||
          (await cache.match("./")) ||
          Response.error()
        );
      }

      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const res = await network;
      if (res) return res;
      return new Response("", { status: 504, statusText: "offline" });
    })(),
  );
});
