// Service worker mínimo para permitir instalação PWA sem cachear dados fiscais ou sessões.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through direto para a rede — nunca armazena respostas autenticadas ou XMLs em cache.
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});
