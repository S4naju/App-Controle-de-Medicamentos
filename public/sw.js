// Service worker simples do Care Sync (PWA).
// Guarda a "casca" do app para abrir mais rapido; dados da API nunca sao guardados.
const CACHE = "caresync-v2";
const CASCA = ["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-32.png", "/icon-maskable-512.png"];

self.addEventListener("install", evento => {
  evento.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CASCA)));
  self.skipWaiting();
});

self.addEventListener("activate", evento => {
  evento.waitUntil(
    caches.keys().then(chaves => Promise.all(chaves.filter(c => c !== CACHE).map(c => caches.delete(c))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", evento => {
  const req = evento.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // API e fontes: direto na rede

  if (req.mode === "navigate") {
    // Paginas: rede primeiro, cache se estiver offline.
    evento.respondWith(fetch(req).catch(() => caches.match("/index.html")));
    return;
  }

  // Arquivos estaticos (JS/CSS com hash): cache primeiro.
  evento.respondWith(
    caches.match(req).then(
      salvo =>
        salvo ||
        fetch(req).then(resp => {
          if (resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE).then(cache => cache.put(req, copia));
          }
          return resp;
        })
    )
  );
});
