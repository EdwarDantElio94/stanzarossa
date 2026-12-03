// Service worker: tiene l'app in cache per usarla offline.
const CACHE = "stanza-rossa-v4";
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
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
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
