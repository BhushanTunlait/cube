/**
 * Service Worker for Rubik's Cube Solver
 * Enables offline functionality by caching app resources
 */

const CACHE_NAME = 'rubiks-cube-solver-v2';
const ASSETS_TO_CACHE = [
  './index.html',
  './styles.css',
  './app.js',
  './cube.js',
  './solver.js',
  './visualization.js',
  './camera.js',
  './service-worker.js',
  './manifest.json',
  './cube-icon-192.svg',
  './cube-icon-512.svg'
];

// Install event - cache assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Cache opened');
        return cache.addAll(ASSETS_TO_CACHE);
      })
      .then(() => self.skipWaiting())
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            // Delete old caches
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event - serve from cache or network
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle same-origin GET requests; let the browser handle others.
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return; // Do not call respondWith for non-eligible requests
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }

      // Fetch from network and cache the successful, same-origin, basic response
      return fetch(request).then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseClone);
          });
        }
        return networkResponse;
      });
    })
  );
});