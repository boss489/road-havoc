// VERSION and ASSETS are embedded by service-worker.mjs. Every build installs
// separately, even when the only change is in the worker itself.
const scope = self.registration.scope;
const prefix = 'road-havoc:' + scope + ':';
const name = prefix + VERSION;
const url = path => new URL(path, scope).href;
const tracks = Object.keys(ASSETS).filter(path => /^assets\/music\/map-\d+\.mp3$/.test(path));
const core = Object.keys(ASSETS).filter(path => !tracks.includes(path));
const boot = core.filter(path => /\.(js|css)$/.test(path));
const paths = new Map(Object.keys(ASSETS).map(path => [url(path), path]));

async function previousCaches() {
  const previous = [];
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== name) previous.push(key);
    // The original worker used origin-wide names. Only migrate this scope's cache.
    if (/^road-havoc-[0-9a-f]{12}$/.test(key) && await caches.match(url('index.html'), {cacheName:key})) previous.push(key);
  }
  return previous;
}

async function verified(response, path) {
  if (!response || response.status !== 200 || response.redirected) return false;
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('') === ASSETS[path].sha256;
}

// Leave headroom for game saves. The estimate is advisory, cache writes can
// still fail and must never be treated as a successful installation.
async function spaceFor(bytes) {
  try {
    const {quota, usage} = await navigator.storage.estimate();
    return !(quota - usage < bytes + 512 * 1024);
  } catch { return true; }
}

async function download(cache, path, previous) {
  for (const cacheName of previous) {
    const hit = await caches.match(url(path), {cacheName});
    if (await verified(hit, path)) return cache.put(url(path), hit);
  }
  const response = await fetch(url(path), {cache:'reload', redirect:'error'});
  if (!await verified(response, path)) throw Error('Incomplete release');
  await cache.put(url(path), response);
}

const windowsInScope = async () => (await self.clients.matchAll({type:'window', includeUncontrolled:true}))
  .filter(client => client.url.startsWith(scope));

async function prepare(files, previous = []) {
  const cache = await caches.open(name);
  const clients = await windowsInScope();
  const stored = new Set((await cache.keys()).map(key => key.url));
  const required = files.reduce((total, path) => total + (stored.has(url(path)) ? 0 : ASSETS[path].bytes), 0);
  if (required && !await spaceFor(required)) throw Error('Insufficient space');
  for (let i = 0; i < files.length; i += 4) {
    // Settle the whole batch before removing a failed installation.
    const batch = files.slice(i, i+4);
    const results = await Promise.allSettled(batch.map(async path => {
      if (stored.has(url(path)) && await verified(await cache.match(url(path)), path)) return;
      await download(cache, path, previous);
    }));
    if (results.some(result => result.status === 'rejected')) throw Error('Download failed');
    for (const client of clients) client.postMessage({type:'road-progress', done:i+batch.length, total:files.length});
  }
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const previous = await previousCaches();
  try {
    await prepare(core, previous);
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
  // Carry over unchanged tracks without spending data or blocking a core update on quota.
  try {
    const cache = await caches.open(name);
    for (const path of tracks) {
      for (const cacheName of previous) {
        const hit = await caches.match(url(path), {cacheName});
        if (await verified(hit, path)) {
          if (!await spaceFor(ASSETS[path].bytes)) return;
          await cache.put(url(path), hit);
          break;
        }
      }
    }
  } catch { /* The default score is in core. */ }
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  try {
    for (const key of await previousCaches()) await caches.delete(key);
  } catch { /* Storage may have been revoked. Keep online play available. */ }
})()));

async function status() {
  const stored = new Set((await (await caches.open(name)).keys()).map(request => request.url));
  return {version:VERSION, ready:core.every(path => stored.has(url(path))),
    music:tracks.filter(path => stored.has(url(path))).length, total:tracks.length};
}

let downloading = false;
async function command(action, client) {
  if (action === 'status') return status();
  if (downloading) return {error:'busy'};
  if (action === 'apply' || action === 'clear') {
    if ((await windowsInScope()).some(other => other.id !== client.id)) return {error:'tabs'};
    if (action === 'apply') {
      if (!(await status()).ready) return {error:'incomplete'};
      await self.skipWaiting();
    } else {
      if (self.registration.installing || self.registration.waiting) return {error:'busy'};
      await self.registration.unregister();
      await caches.delete(name);
    }
    return {};
  }
  if (action === 'music' || action === 'repair') {
    downloading = true;
    try { await prepare(action === 'music' ? tracks : core); }
    finally { downloading = false; }
    return status();
  }
}

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port || !event.source?.url.startsWith(scope)) return;
  event.waitUntil(command(event.data, event.source).then(
    value => port.postMessage(value), () => port.postMessage({error:'storage'})
  ));
});

async function serve(request, path) {
  try {
    const cached = await caches.match(url(path), {cacheName:name});
    if (cached) {
      // A partially evicted shell must not keep pointing online users at
      // obsolete bundle names after the next deployment.
      if (path !== 'index.html') return cached;
      const files = new Set((await (await caches.open(name)).keys()).map(key => key.url));
      if (boot.every(asset => files.has(url(asset)))) return cached;
    }
  } catch { /* Cache unavailable. */ }
  if (!tracks.includes(path)) return fetch(request);
  // A missing theme is optional. Let MusicDirector choose its bundled fallback.
  try {
    const response = await fetch(request);
    if (!await verified(response, path)) return new Response(null, {status:204});
    try {
      const cache = await caches.open(name);
      if (!downloading && await cache.match(url('index.html')) && await spaceFor(ASSETS[path].bytes)) {
        await cache.put(request, response.clone());
        const saved = (await cache.keys()).filter(key => tracks.includes(paths.get(key.url)));
        if (saved.length < tracks.length) {
          while (saved.length > 3) await cache.delete(saved.shift());
        }
      }
    } catch { /* Quota cannot block playback. */ }
    return response;
  } catch { return new Response(null, {status:204}); }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const target = new URL(request.url);
  if (request.mode === 'navigate') target.search = '';
  const path = target.href === scope && request.mode === 'navigate' ? 'index.html' : paths.get(target.href);
  if (path) event.respondWith(serve(request, path));
});
