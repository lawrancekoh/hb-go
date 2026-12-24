import { precacheAndRoute } from 'workbox-precaching';

// Precache assets injected by vite-plugin-pwa
precacheAndRoute(self.__WB_MANIFEST || []);

const DB_NAME = 'hb_go_db';
const DB_VERSION = 2;
const ORT_RUNTIME_CACHE = 'hb-go-ort-runtime-v1';

const ensureStores = (db) => {
  if (!db.objectStoreNames.contains('transactions')) {
    db.createObjectStore('transactions', { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains('images')) {
    db.createObjectStore('images');
  }
  if (!db.objectStoreNames.contains('settings')) {
    db.createObjectStore('settings');
  }
  if (!db.objectStoreNames.contains('cache')) {
    db.createObjectStore('cache');
  }
  if (!db.objectStoreNames.contains('payeeMemory')) {
    db.createObjectStore('payeeMemory');
  }
};

// Listen for fetch events
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Cache ONNX Runtime Web WASM assets from jsDelivr for offline PaddleOCR
  if (
    event.request.method === 'GET' &&
    url.hostname === 'cdn.jsdelivr.net' &&
    url.pathname.includes('/onnxruntime-web@')
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ORT_RUNTIME_CACHE);
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response.ok) {
          cache.put(event.request, response.clone());
        }
        return response;
      })()
    );
    return;
  }

  // Intercept the Web Share Target POST request
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const file = formData.get('image');

          if (file) {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            await new Promise((resolve, reject) => {
              request.onupgradeneeded = (e) => {
                ensureStores(e.target.result);
              };
              request.onsuccess = (e) => {
                const db = e.target.result;
                const transaction = db.transaction(['cache'], 'readwrite');
                const store = transaction.objectStore('cache');

                const putRequest = store.put(file, 'shared_image');

                putRequest.onsuccess = () => {
                  db.close();
                  resolve();
                };
                putRequest.onerror = () => {
                  db.close();
                  reject(putRequest.error);
                };
              };
              request.onerror = () => reject(request.error);
            });
          }

          // Redirect back to the app with a query param to trigger the Editor
          return Response.redirect('/hb-go/#/editor/new?shared=true', 303);
        } catch (error) {
          console.error('Error handling share target POST:', error);
          return Response.redirect('/hb-go/', 303);
        }
      })()
    );
  }
});

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
