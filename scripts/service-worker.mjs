import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
async function files(dir){const all=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=`${dir}/${entry.name}`;if(entry.isDirectory()){if(entry.name!=='source')all.push(...await files(path));}else if(entry.name!=='sw.js')all.push(path);}return all;}
// Keep legacy atlases on the host for open 2D clients, outside the new 3D offline cache.
const legacy=new Set(['dist/assets/cars.png','dist/assets/cars.json','dist/assets/environment.png']);
const paths=(await files('dist')).filter(path=>!legacy.has(path)),hash=createHash('sha256');for(const p of paths)hash.update(await readFile(p));const version='road-havoc-'+hash.digest('hex').slice(0,12),urls=paths.map(p=>'./'+p.slice(5));
await writeFile('dist/sw.js',`const CACHE=${JSON.stringify(version)};const FILES=${JSON.stringify(urls)};
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('road-havoc-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).catch(()=>event.request.mode==='navigate'?caches.match('./index.html'):Response.error())));});
`);console.log('Offline cache generated:',urls.length,'files');
