import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
async function files(dir){const all=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=`${dir}/${entry.name}`;if(entry.isDirectory()){if(entry.name!=='source')all.push(...await files(path));}else if(entry.name!=='sw.js')all.push(path);}return all.sort();}
const legacy=new Set(['dist/assets/cars.png','dist/assets/cars.json','dist/assets/night-drive.wav']);
const paths=(await files('dist')).filter(path=>!legacy.has(path)),hash=createHash('sha256');for(const p of paths)hash.update(await readFile(p));const version='road-havoc-'+hash.digest('hex').slice(0,12),mapPattern=/\/assets\/music\/map-(?:[0-9]|10)\.mp3$/;
// Keep the entire previous offline experience and standard music as fallback. New
// map themes are cached on demand, not downloaded on first launch; only three are retained.
const urls=paths.filter(p=>!mapPattern.test('/'+p)).map(p=>'./'+p.slice(5));
await writeFile('dist/sw.js',`const CACHE=${JSON.stringify(version)};const FILES=${JSON.stringify(urls)};const MAP=${mapPattern.toString()};const MAP_LIMIT=3;
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('road-havoc-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;const isMap=MAP.test(new URL(event.request.url).pathname);event.respondWith((async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(event.request);if(hit)return hit;try{const response=await fetch(event.request);if(isMap&&response.ok){try{await cache.put(event.request,response.clone());const mapKeys=(await cache.keys()).filter(r=>MAP.test(new URL(r.url).pathname));while(mapKeys.length>MAP_LIMIT)await cache.delete(mapKeys.shift());}catch{/* full quota must not block audio */}}return response;}catch{return event.request.mode==='navigate'?(await cache.match('./index.html')||Response.error()):Response.error();}})());});
`);console.log('Offline cache generated:',urls.length,'core files; map music cached on demand');
