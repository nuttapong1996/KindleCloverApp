import type { Application } from "@kindle-clover/shared";
import { pwaAssets } from "./manifest.ts";
import { offlineDocument } from "./offline.ts";

// Bump when changing cache rules or the set of public offline assets.
const cacheVersion = "v1";

export function serviceWorkerScript(application: Application): string {
  const settings = {
    cachePrefix: `kindle-clover-${application}-static-`,
    cacheVersion,
    assets: pwaAssets,
    offlineHtml: offlineDocument(application),
  };
  return `const SETTINGS = ${JSON.stringify(settings)};\n` + String.raw`
const CACHE_NAME = SETTINGS.cachePrefix + SETTINGS.cacheVersion;
const MAX_BUILD_ASSETS = 128;
const publicAssets = new Map(SETTINGS.assets.map(asset => [asset.path, asset.contentType]));
const buildTypes = new Map([
  ['js', ['application/javascript', 'text/javascript']],
  ['css', ['text/css']],
  ['woff2', ['font/woff2', 'application/font-woff', 'application/octet-stream']],
  ['woff', ['font/woff', 'application/font-woff', 'application/octet-stream']],
  ['png', ['image/png']],
  ['jpg', ['image/jpeg']],
  ['jpeg', ['image/jpeg']],
  ['webp', ['image/webp']],
  ['avif', ['image/avif']],
  ['svg', ['image/svg+xml']],
  ['gif', ['image/gif']]
]);

function allowedTypes(url) {
  if (url.origin !== self.location.origin || url.search) return null;
  const publicType = publicAssets.get(url.pathname);
  if (publicType) return [publicType];
  if (!url.pathname.startsWith('/_next/static/')) return null;
  return buildTypes.get(url.pathname.split('.').pop()) || null;
}

function staticRequest(url) {
  // Same-origin credentials let a Cloudflare Access session reach public static files.
  // Only explicitly public, validated responses can enter cache storage.
  return new Request(url, { credentials: 'same-origin', cache: 'no-store', redirect: 'error' });
}

function cacheable(response, url, types) {
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const cacheControl = response.headers.get('cache-control') || '';
  const vary = response.headers.get('vary') || '';
  return response.status === 200 && response.type === 'basic' && !response.redirected &&
    response.url === url && types.includes(contentType) &&
    /\bpublic\b/i.test(cacheControl) && !/\b(private|no-store|no-cache)\b/i.test(cacheControl) &&
    !/(^|,)\s*(cookie|authorization|\*)\s*(,|$)/i.test(vary);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    let cache;
    try { cache = await caches.open(CACHE_NAME); } catch { return; }
    await Promise.allSettled(SETTINGS.assets.map(async asset => {
      const url = new URL(asset.path, self.location.origin).href;
      const request = staticRequest(url);
      const response = await fetch(request);
      if (cacheable(response, url, [asset.contentType])) await cache.put(request, response);
    }));
  })());
  // A replacement worker activates once clients of the previous version close.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith(SETTINGS.cachePrefix) && name !== CACHE_NAME)
        .map(name => caches.delete(name)));
    } catch { /* Activation can proceed without cache storage. */ }
    await self.clients.claim();
  })());
});

async function trimBuildAssets(cache) {
  const keys = (await cache.keys()).filter(request => new URL(request.url).pathname.startsWith('/_next/static/'));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_BUILD_ASSETS)).map(request => cache.delete(request)));
}

async function serveStatic(url, types) {
  const request = staticRequest(url);
  let cache;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached && cacheable(cached, url, types)) return cached;
  } catch { /* Cache storage may be unavailable or full. */ }
  const response = await fetch(request);
  if (cache && cacheable(response, url, types)) {
    try {
      await cache.put(request, response.clone());
      await trimBuildAssets(cache);
    } catch { /* Return the network response even when cache storage fails. */ }
  }
  return response;
}

async function offlineResponse() {
  let html = SETTINGS.offlineHtml;
  try {
    const cache = await caches.open(CACHE_NAME);
    const url = new URL('/offline.html', self.location.origin).href;
    const cached = await cache.match(staticRequest(url));
    if (cached && cacheable(cached, url, ['text/html'])) html = await cached.text();
  } catch { /* The embedded public document is also available without storage. */ }
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const types = allowedTypes(url);
  const isRsc = request.headers.has('rsc') || request.headers.has('next-router-state-tree') ||
    request.headers.has('next-router-prefetch') || request.headers.has('next-router-segment-prefetch') ||
    url.searchParams.has('_rsc');
  const isPrivateRequest = request.headers.has('authorization') || request.headers.has('range') || isRsc;
  if (types && !isPrivateRequest) {
    event.respondWith(serveStatic(url.href, types));
    return;
  }

  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
  const isInternal = url.pathname === '/_next' || url.pathname.startsWith('/_next/');
  if (request.mode === 'navigate' && !isApi && !isInternal && !isPrivateRequest) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => offlineResponse()));
    return;
  }

  // API, RSC, images generated by the server, and other dynamic GETs use only the network.
  event.respondWith(fetch(request, { cache: 'no-store' }));
});
`;
}
