// 離線支援：只管 /SsCard/ 底下的檔案與辨識模型，不影響同網域的其他網站
const APP = "sscard-app-v14", LIB = "sscard-lib-v1", KEEP = [APP, LIB, "sscard-models-v1"];
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("sscard-") && !KEEP.includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
const put = async (name, req, res) => { try { const c = await caches.open(name); await c.put(req, res); } catch {} };
self.addEventListener("fetch", e => {
  const { request: q } = e; if (q.method !== "GET" || q.headers.has("range")) return;
  const u = new URL(q.url), mine = u.origin === self.location.origin && u.pathname.startsWith(new URL(self.registration.scope).pathname);
  if (mine) {
    if (u.pathname.includes("/models/")) return;   // 模型由辨識程式自己快取
    const fixed = u.search.startsWith("?v=") || /\/(fonts|icons)\//.test(u.pathname);   // 有版本號的檔案內容不會變
    e.respondWith((async () => {
      if (fixed) { const hit = await caches.match(q, { cacheName: APP }); if (hit) return hit; }
      try { const r = await fetch(q); if (r.ok && r.status === 200) e.waitUntil(put(APP, fixed ? q : u.origin + u.pathname, r.clone())); return r; }
      catch (err) { const hit = (await caches.match(q, { cacheName: APP })) || (await caches.match(u.origin + u.pathname, { cacheName: APP })) || (q.mode === "navigate" && (await caches.match(self.registration.scope, { cacheName: APP }))); if (hit) return hit; throw err; }
    })());
  } else if (u.hostname === "cdn.jsdelivr.net" && u.pathname.startsWith("/npm/@mediapipe/")) {
    e.respondWith((async () => { const hit = await caches.match(q.url, { cacheName: LIB }); if (hit) return hit; const r = await fetch(q.url, { mode: "cors", credentials: "omit" }); if (r.ok) e.waitUntil(put(LIB, q.url, r.clone())); return r; })().catch(() => fetch(q)));
  }
});
