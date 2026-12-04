// Service worker: tiene l'app in cache per usarla offline.
const CACHE = "stanza-rossa-v7";
const SHARE_CACHE = "vocali-ricevuti"; // nome diverso: non viene cancellato agli aggiornamenti
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./whisper-worker.js", "./icon-192.png", "./icon-512.png"];
// Oltre ai file dell'app, salvo la libreria di trascrizione e i font.
// I file del modello vocale (huggingface) li salva già la libreria: qui non li tocco.
const EXTRA_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("stanza-rossa-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);

  // Vocale condiviso da un'altra app (es. WhatsApp → Condividi → questa app)
  if (e.request.method === "POST" && url.origin === self.location.origin && url.pathname.endsWith("/share-target")) {
    e.respondWith((async () => {
      try {
        const form = await e.request.formData();
        const file = form.getAll("audio").find(f => f && f.size) || null;
        if (file) {
          const c = await caches.open(SHARE_CACHE);
          await c.put("shared-audio", new Response(file, { headers: { "content-type": file.type || "audio/ogg", "x-name": encodeURIComponent(file.name || "") } }));
        }
      } catch {}
      return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
    })());
    return;
  }

  if (e.request.method !== "GET") return;
  const same = url.origin === self.location.origin;
  if (!same && !EXTRA_HOSTS.includes(url.hostname)) return; // tutto il resto passa normale

  if (same) {
    // file dell'app: prima la rete (così gli aggiornamenti arrivano), poi la cache se sei offline
    e.respondWith(
      fetch(e.request)
        .then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./index.html")))
    );
  } else {
    // librerie e font: versioni fisse, quindi prima la cache
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
        if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      }))
    );
  }
});
