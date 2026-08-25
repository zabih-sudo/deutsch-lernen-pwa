const CACHE_NAME = "deutsch-lernen-v5";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/css/style.css",
  "./assets/js/app.js",
  "./data/verben.json",
  "./data/nomen.json",
  "./data/adjektive.json",
  "./data/verben_praesens_irregular.json",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/ui/coin-counter-frame.png",
  "./assets/ui/level-progress-frame.png",
];

// Beim Installieren nur Kern-Assets vor-cachen; der Rest läuft Network-First.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

// Aktivieren: ALLE alten Caches löschen (kein veralteter Stand mehr).
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-First für App-Code und Daten, damit efter jeder Änderung die frische
// Version geliefert wird. Nur bei Offline-Fehler auf den Cache zurückfallen.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
