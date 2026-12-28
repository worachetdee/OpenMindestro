// Called with the build-time inventory embedded in the service worker.
// A failed upgrade leaves the previous cache and its running pages intact.
export function offlineWorker({ entries, routes, version }) {
  const prefix = "om-shell-v1-",
    name = prefix + version;
  const assets = new Set(entries.map(([path]) => path));
  self.addEventListener("message", (event) => {
    if (event.data === "om-shell-version")
      event.ports[0]?.postMessage({ name, version, total: entries.length });
  });
  self.addEventListener("install", (event) => {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(name);
        const queue = entries.slice();
        const copy = async () => {
          while (queue.length) {
            const [path, hash] = queue.shift();
            const response = await fetch(path, {
              cache: "no-store",
              redirect: "error",
              credentials: "omit",
            });
            if (!response.ok) throw Error("Missing local file " + path);
            const bytes = await response.arrayBuffer();
            const digest = await crypto.subtle.digest("SHA-256", bytes);
            const calculated = Array.from(new Uint8Array(digest), (b) =>
              b.toString(16).padStart(2, "0"),
            ).join("");
            if (calculated !== hash) throw Error("Local build changed while updating");
            await cache.put(path, new Response(bytes, { headers: response.headers }));
          }
        };
        try {
          await Promise.all(Array.from({ length: 8 }, copy));
        } catch (error) {
          await caches.delete(name);
          throw error;
        }
      })(),
    );
  });
  self.addEventListener("activate", (event) =>
    event.waitUntil(
      (async () => {
        for (const key of await caches.keys())
          if (key.startsWith(prefix) && key !== name) await caches.delete(key);
        await self.clients.claim();
      })(),
    ),
  );
  self.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || request.method !== "GET") return;
    const path = url.pathname;
    const view =
      request.mode === "navigate" &&
      (routes.includes(path) || /^\/(?:write|notes|settings)\/[a-zA-Z0-9_-]+$/.test(path));
    if (!view && !assets.has(path)) return;
    event.respondWith(
      (async () => {
        const cached = await (await caches.open(name)).match(view ? "/index.html" : path);
        if (cached) return cached;
        return fetch(request);
      })(),
    );
  });
}
