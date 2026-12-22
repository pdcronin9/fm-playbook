/* Stores the whole app on the device so it opens with no signal. VERSION changes whenever any app file does.
   updates.json changes daily, so it is fetched fresh when there is signal and the last copy is used when there isn't. */
const VERSION = "fm-playbook-73688130a78c", NEWS = "fm-news";
const FILES = ["./", "index.html", "styles.css", "content.js", "app.js", "manifest.webmanifest", "fonts/plex-400.woff2", "fonts/plex-500.woff2", "fonts/plex-600.woff2", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"})))).then(() => news(new Request("updates.json")).catch(() => {})).then(() => self.skipWaiting())
));
async function news(r) {
  const c = await caches.open(NEWS);
  try {
    const f = await fetch(new Request(r, {cache: "no-cache"}), {signal: AbortSignal.timeout(8000)});
    if (!f.ok) throw 0;
    await c.put("updates.json", f.clone());
    return f;
  } catch { return await c.match("updates.json") || Response.error(); }
}
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("fm-playbook-") && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (new URL(r.url).pathname.endsWith("/updates.json")) return e.respondWith(news(r));
  e.respondWith(caches.open(VERSION).then(async c =>
    await c.match(r.mode === "navigate" ? "index.html" : r, {ignoreSearch: true}) || fetch(r)));
});
