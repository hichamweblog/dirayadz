/* Diraya service worker: cache versioned static assets only, never private pages or API results. */
const VERSION = 'diraya-v5'
const STATIC_CACHE = `${VERSION}-static`
const OFFLINE_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دِراية — بلا اتصال</title><body style="font-family:system-ui;padding:24px;text-align:center;color:#122D52;background:#FBF7EE"><h1 style="color:#2F55E0">لا يوجد اتصال</h1><p>تحقّق من الإنترنت ثم أعد تحميل الصفحة. أبقِ علامة التبويب مفتوحة للاحتفاظ بمسوداتك.</p></body></html>'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        cache.addAll([
          '/manifest.webmanifest',
          '/brand-logo.svg',
          '/brand-mark.svg',
          '/favicon.svg',
          '/icons/icon-192.png',
          '/icons/icon-512.png',
          '/icons/apple-touch-icon.png',
        ]),
      ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_serverFn/')) return

  if (request.mode === 'navigate') {
    // Route HTML may contain authenticated or post-submission content: never persist it.
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }),
      ),
    )
    return
  }

  const isCacheableStatic =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/brand-logo.svg' ||
    url.pathname === '/brand-mark.svg' ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/favicon.png'
  if (!isCacheableStatic) return

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok) {
        const copy = response.clone()
        void caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy))
      }
      return response
    }),
  )
})
