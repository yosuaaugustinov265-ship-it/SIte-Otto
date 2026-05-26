// Service Worker pentru OTTO Mobilier — versiunea 1.0
// Offline support + cache pentru navigare rapidă

const CACHE_NAME = 'otto-v2';
const STATIC_CACHE = 'otto-static-v2';
const IMAGE_CACHE = 'otto-images-v2';
const FONT_CACHE = 'otto-fonts-v2';

// Resurse esențiale pre-cached la instalare
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/otto-logo-v4.png',
  '/favicon.png',
  '/favicon-32.png',
  '/favicon-64.png',
  '/favicon-128.png',
  '/catalog/index.html',
  '/catalog/style.css',
  '/catalog/search-data.js',
  '/contact.html',
  '/furnizori.html',
  '/formular-cote.html',
  '/404.html',
  '/confidentialitate.html',
  '/termeni.html'
];

// Install: precache resources
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS).catch(() => null))
      .then(() => self.skipWaiting())
  );
});

// Activate: cleanup old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => ![CACHE_NAME, STATIC_CACHE, IMAGE_CACHE, FONT_CACHE].includes(key))
            .map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch strategy per resource type
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;
  
  // Skip cross-origin POST/analytics
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  
  // Strategy 1: Google Fonts — Cache First (rarely change)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(event.request, FONT_CACHE));
    return;
  }
  
  // Strategy 2: FeroShop CDN images — Cache First with stale-while-revalidate
  if (url.hostname === 'c.cdnmp.net') {
    event.respondWith(cacheFirst(event.request, IMAGE_CACHE));
    return;
  }
  
  // Strategy 3: Own images (png/jpg/svg) — Cache First
  if (/\.(png|jpg|jpeg|svg|webp|gif|ico)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(event.request, IMAGE_CACHE));
    return;
  }
  
  // Strategy 4: HTML pages — Network First, fallback to cache, then to 404
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(networkFirstWithFallback(event.request));
    return;
  }
  
  // Strategy 5: CSS/JS — Network First (catch updates)
  if (/\.(css|js)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(event.request, STATIC_CACHE));
    return;
  }
  
  // Default: Network only
});

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    return new Response('', { status: 404 });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = await caches.match(request);
    return cached || new Response('', { status: 404 });
  }
}

async function networkFirstWithFallback(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    const cached = await caches.match(request);
    if (cached) return cached;
    // Last resort: return offline 404
    const offline404 = await caches.match('/404.html');
    return offline404 || new Response('Offline — verifică conexiunea', { 
      status: 503, 
      headers: { 'Content-Type': 'text/plain; charset=utf-8' } 
    });
  }
}
