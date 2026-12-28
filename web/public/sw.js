// BürgerBus Wehr: Fahrplan auch ohne Netz.
// Seiten: erst Netz (höchstens 4 s warten), sonst gespeicherte Fassung. /_next/static: gespeichert zuerst (Namen ändern sich mit jedem Stand).
// 3D-Welt, Karten und Wetter laufen über den normalen Browser-Speicher.
const SEITEN = "seiten-v1", STATISCH = "statisch-v1";

async function hole() {
  const r = await fetch("/", { cache: "no-store" });
  if (!r.ok) return;
  const html = await r.clone().text();
  await (await caches.open(SEITEN)).put("/", r);
  const dateien = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  const c = await caches.open(STATISCH);
  await Promise.all(dateien.map(async (d) => (await c.match(d)) || c.add(d).catch(() => {})));
}
self.addEventListener("install", (e) => e.waitUntil(hole().catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (![SEITEN, STATISCH].includes(k)) await caches.delete(k);
      const c = await caches.open(STATISCH), alt = await c.keys();
      for (const r of alt.slice(0, Math.max(0, alt.length - 120))) await c.delete(r);
      await self.clients.claim();
    })(),
  ),
);
async function seite(req) {
  const c = await caches.open(SEITEN);
  const netz = fetch(req).then((r) => {
    if (r.ok && new URL(req.url).pathname === "/") c.put("/", r.clone());
    return r;
  });
  const lager = () => c.match("/");
  try {
    const r = await Promise.race([netz, new Promise((f) => setTimeout(f, 4000))]);
    return r || (await lager()) || (await netz);
  } catch {
    return (await lager()) || Response.error();
  }
}
async function statisch(req) {
  const c = await caches.open(STATISCH), da = await c.match(req);
  if (da) return da;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") return e.respondWith(seite(e.request));
  if (u.pathname.startsWith("/_next/static/") || /^\/(icon|apple)/.test(u.pathname)) e.respondWith(statisch(e.request));
});
