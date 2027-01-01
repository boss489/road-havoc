import {selectCourse} from './race-course.mjs';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const output=process.env.OUTPUT_DIR||'artifacts',region=Number(process.env.REGION||0);await mkdir(output,{recursive:true});
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav','.ttf':'font/ttf'};
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),relative=decodeURIComponent(url.pathname).replace(/^\/road-havoc\//,'');const file=resolve(root,relative||'index.html');if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(content);}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(4179,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto('http://127.0.0.1:4179/road-havoc/');await page.getByRole('button',{name:'빠른 경기'}).waitFor();
  await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const cachesBefore=await page.evaluate(async()=>{const keys=await caches.keys();return Promise.all(keys.map(async key=>({key,files:(await (await caches.open(key)).keys()).length})));});
  const cachedArt=await page.evaluate(async()=>{const cache=await caches.open((await caches.keys())[0]);return Promise.all(['environment.png','environment-details.webp',...['viper','bulldog','phantom','drift','rhino','volt','raptor','nightfall'].map(id=>`cars/${id}.png`)].map(file=>cache.match(`./assets/${file}`).then(Boolean)));});assert(cachedArt.every(Boolean),'All painted art is available offline');
  // Read the installed cache before visiting Tour, so on-demand loads cannot hide a missing poster.
  const art=await page.evaluate(async()=>{
    const cache=await caches.open((await caches.keys())[0]);
    const posters=(await cache.keys()).filter(r=>r.url.includes('/assets/tour/'));
    return Promise.all(posters.map(async r=>({
      file:r.url.split('/').at(-1),bytes:(await (await cache.match(r)).arrayBuffer()).byteLength
    })));
  });
  assert.equal(art.length,11);
  for(const {file,bytes} of art)assert.equal(bytes,(await readFile(resolve(root,'assets/tour',file))).length);
  const posterBytes=art.reduce((total,a)=>total+a.bytes,0);
  assert(posterBytes>0&&posterBytes<600*1024);
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero-cta');
  const reopened=await context.newPage();
  reopened.on('pageerror',e=>errors.push(e.message));
  await reopened.goto(page.url());
  await reopened.locator('[data-action=championship]').tap();
  const images=await reopened.locator('.course-poster img').evaluateAll(images=>Promise.all(images.map(async image=>{
    await image.decode();
    return image.src.split('/').at(-1);
  })));
  assert.deepEqual(images.sort(),art.map(a=>a.file).sort());
  await reopened.locator('[data-slide="10"]').tap();
  await reopened.locator('.region:not([inert]) .region-drive').waitFor();
  await reopened.evaluate(()=>Promise.all(document.querySelector('.regions').getAnimations().map(a=>a.finished)));
  await reopened.screenshot({path:output+'/offline-tour.png'});
  await reopened.close();
  await page.getByRole('button',{name:'빠른 경기'}).click();await selectCourse(page,region);
  const quickArt=await page.locator('.race-course img').evaluateAll(images=>Promise.all(images.map(async img=>{
    await img.decode();
    return img.src.split('/').pop();
  })));
  assert.deepEqual(quickArt.sort(),images);
  await page.getByRole('button',{name:'출발선으로'}).click();await page.locator('#speed').waitFor({timeout:30000});await page.waitForTimeout(1500);await page.screenshot({path:`${output}/offline-production.png`});
  assert.equal(await page.evaluate(()=>typeof window.__havoc),'undefined');assert.equal(errors.length,0);assert(cachesBefore[0].files>=21);
  await writeFile(`${output}/pwa-report.json`,JSON.stringify({browser:browser.version(),path:'/road-havoc/',offlineReload:true,offlineReopen:true,art,posterBytes,offlineRaceBoot:true,region,productionDebugHooks:false,caches:cachesBefore,errors},null,2));console.log('Production subdirectory + offline reload + offline race boot passed.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
