// Run after npm run build. The second release changes the document, then runs
// the real worker generator. No request routing or service-worker mocks.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright';
import {selectCourse} from './race-course.mjs';

const out=process.env.OUTPUT_DIR||'test-results/pwa';
await mkdir(out,{recursive:true});
const run=await mkdtemp(out+'/run-'), next=run+'/dist';
await cp('dist',next,{recursive:true});
await writeFile(next+'/index.html',(await readFile(next+'/index.html','utf8')).replace('<title>','<title>Updated '));
execFileSync(process.execPath,[resolve('scripts/service-worker.mjs')],{cwd:run});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf'};
let release='dist', corrupt='', disconnected=false;
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(disconnected){res.destroy();return;}
  if(!path.startsWith('/road-havoc/')||path.endsWith('/api')){res.end('network only');return;}
  const file=path.slice('/road-havoc/'.length)||'index.html';
  try{
    const data=file===corrupt?'stale bytes':await readFile(release+'/'+file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404);res.end();}
});
await new Promise((done,fail)=>server.once('error',fail).listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+'/road-havoc/';
const report={checks:[],errors:[],audio:[]};
let context,p;
async function launch(offline=false) {
  context=await chromium.launchPersistentContext(run+'/profile',{isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce',offline});
  context.setDefaultTimeout(30000);
  context.on('weberror',e=>report.errors.push(e.error().message));
  context.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  p=context.pages()[0];
  await context.addInitScript(()=>{
    window.played=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const result=start.call(this,...args);
      if(this.buffer)window.played.push(this.buffer.duration);
      return result;
    };
  });
  p.on('response',r=>{if(r.url().endsWith('.mp3'))report.audio.push([r.url().split('/').pop(),r.status(),r.fromServiceWorker()]);});
}
const shot=name=>p.screenshot({path:out+'/'+name+'.png'});
const tap=action=>p.locator('[data-action='+action+']').first().tap();
const download=action=>p.locator('[data-offline='+action+']:enabled').tap();
const profile=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('road-havoc-backup')).profile);
const enter=async()=>{
  await p.goto(base+'?launch=home');await p.waitForSelector('.hero-cta');
  assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');
};
const ready=()=>p.waitForSelector('[data-action=offline][data-state=ready]',{timeout:8000});
const update=()=>p.waitForSelector('[data-action=offline][data-state=update]');
const check=label=>{report.checks.push(label);console.log(label);};
try{
  await launch();
  await enter();
  assert.equal(await p.evaluate(async()=>!!await navigator.serviceWorker.getRegistration()),false);
  const cdp=await context.newCDPSession(p);
  report.manifest=(await cdp.send('Page.getAppManifest')).errors;
  assert.deepEqual(report.manifest,[]);
  report.installability=(await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
  assert.deepEqual(report.installability,[]);
  for(const [width,height] of [[320,568],[568,320],[360,640],[844,390],[390,844]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>document.fonts.ready);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('.home-footer button')].every(el=>el.offsetWidth>=44&&el.offsetHeight>=44)));
    await shot('home-'+width);
    await p.locator('[data-action=offline]').focus();await p.keyboard.press('Enter');
    await p.waitForSelector('.offline-dialog');await shot('prepare-'+width);
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'offline');
  }
  check('No automatic download, manifest, mobile footer targets, keyboard dialog return');
  await tap('offline');
  await p.evaluate(()=>{
    window.progress=[];
    navigator.serviceWorker.addEventListener('message',e=>window.progress.push(e.data.done));
    return caches.open('road-havoc-other-app');
  });
  const quota=quotaSize=>cdp.send('Storage.overrideQuotaForOrigin',{origin:new URL(base).origin,quotaSize});
  await quota(1024*1024);
  await download('prepare');
  await p.waitForFunction(()=>document.querySelector('#download-notice')?.textContent.includes('저장하지 못'));
  assert.deepEqual(await p.evaluate(()=>caches.keys()),['road-havoc-other-app']);
  await tap('close-modal');await tap('race-menu');
  assert.equal(await p.locator('.race-course article').count(),11);
  await tap('close-modal');await tap('offline');
  await quota(128*1024*1024);
  check('Limited quota leaves all courses available online');
  corrupt='assets/tour/velocity.webp';
  await download('prepare');
  await p.waitForFunction(()=>document.querySelector('#download-notice')?.textContent.includes('저장하지 못'));
  assert.deepEqual(await p.evaluate(()=>caches.keys()),['road-havoc-other-app']);
  await shot('failed');
  corrupt='';
  await download('prepare');await ready();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert(await p.evaluate(()=>window.progress.includes(42)));
  assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.ready).scope),base);
  await shot('ready');
  const cache=await p.evaluate(async()=>(await caches.keys()).find(k=>k.startsWith('road-havoc:')));
  const files=()=>p.evaluate(async name=>(await (await caches.open(name)).keys()).map(k=>k.url),cache);
  assert.equal((await files()).length,42);
  for(const path of ['../other/assets/music/map-0.mp3','api']){
    const [response]=await Promise.all([p.waitForResponse(new URL(path,base).href),p.evaluate(path=>fetch(path).then(r=>r.text()),path)]);
    assert(!response.fromServiceWorker());
  }
  assert((await files()).every(key=>key.startsWith(base)));
  check('Failed hash discarded, explicit retry with progress, exact scope, API and sibling bypass');
  await p.evaluate(async name=>(await caches.open(name)).delete('./icon.svg'),cache);
  await tap('close-modal');await tap('offline');await download('prepare');await ready();
  assert.equal((await files()).length,42);
  // Disable the actual server as well as browser networking. No recorded
  // map track or HTTP cache can satisfy this race's request.
  disconnected=true;
  await context.setOffline(true);await enter();await ready();
  await tap('race-menu');await selectCourse(p,0);await tap('start');
  await p.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>30);
  report.fallbackAudio=report.audio.slice();
  assert(report.audio.some(([key,status,sw])=>key==='map-0.mp3'&&status===204&&sw));
  assert(report.audio.some(([key,status,sw])=>key==='sprint.mp3'&&status===200&&sw));
  await shot('fallback');
  disconnected=false;
  await context.setOffline(false);await enter();await ready();await tap('offline');
  check('Core-only offline race starts with the original fallback score');
  await quota(15*1024*1024);
  await download('music');
  await p.waitForFunction(()=>document.querySelector('#download-notice')?.textContent.includes('저장하지 못'));
  assert.equal((await files()).length,42);
  await quota(128*1024*1024);
  await download('music');
  await p.waitForFunction(()=>document.querySelector('#themes b')?.textContent.includes('11 / 11'));
  assert.equal((await files()).length,53);
  await shot('music');await tap('close-modal');
  check('Missing file detected and repaired, all eleven optional themes saved');
  const other=await context.newPage();await other.goto(base);await other.waitForSelector('.hero-cta');
  await tap('settings');await p.selectOption('[name=quality]','low');await p.locator('#settings-form [type=submit]').tap();
  await p.waitForFunction(()=>!document.querySelector('.modal'));
  const saved=await profile();assert.equal(saved.settings.quality,'low');
  // Check the primary transaction even without the mirror as an early warning.
  await other.evaluate(()=>{
    const get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){return key==='road-havoc-backup'?null:get.call(this,key);};
  });
  await other.locator('[data-action=settings]').tap();await other.locator('#settings-form [type=submit]').tap();
  await other.getByText(/다른 탭에 더 최근/).waitFor();
  assert.deepEqual(await profile(),saved);
  check('Stale tab cannot overwrite a newer save or display a false settings success');
  release=next;corrupt='index.html';
  await tap('offline');await download('check');
  await p.waitForFunction(()=>document.querySelector('#download-notice')?.textContent.includes('저장하지 못'));
  assert.equal((await files()).length,53);
  assert.equal((await p.evaluate(()=>caches.keys())).length,2);
  await context.setOffline(true);await enter();await ready();
  assert.deepEqual(await profile(),saved);
  check('Broken release preserves previous offline boot, score and settings');
  corrupt='';await context.setOffline(false);
  await tap('race-menu');await selectCourse(p,0);await tap('start');
  await p.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>30);
  const stamp=await p.evaluate(()=>performance.timeOrigin);
  await other.reload();await other.waitForSelector('[data-action=offline]');
  await other.evaluate(async()=>{const r=await navigator.serviceWorker.ready;if(!r.waiting)await r.update();});
  await other.waitForSelector('[data-action=offline][data-state=update]');
  await other.locator('[data-action=offline]').tap();await other.locator('[data-offline=apply]').tap();
  await other.getByText(/다른 ROAD HAVOC/).waitFor();
  assert.equal(await p.evaluate(()=>performance.timeOrigin),stamp);
  assert.equal(await p.locator('#speed').count(),1);
  await other.close();await p.bringToFront();
  if(!await p.locator('.pause-dialog').count())await p.keyboard.press('Escape');
  await tap('quit');await tap('home');await update();
  disconnected=true;
  await context.setOffline(true);await tap('offline');await shot('waiting');
  await Promise.all([p.waitForEvent('load'),download('apply')]);
  await ready();assert.match(await p.title(),/^Updated/);
  assert.deepEqual(await profile(),saved);
  const keys=await p.evaluate(()=>caches.keys());assert(!keys.includes(cache)&&keys.includes('road-havoc-other-app'));
  await tap('offline');await p.getByText(/11 \/ 11곡/).waitFor();await shot('updated');
  check('Live race survives update, second tab blocked, explicit offline activation retains music and save');
  await context.close();
  await launch(true);await enter();await ready();assert.deepEqual(await profile(),saved);
  report.audio=[];
  await p.setViewportSize({width:844,height:390});await tap('sectors');
  await p.locator('[data-sector=ice][data-action=sector-select]').tap();await tap('sector-start');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 BRAKE'));
  await p.keyboard.down('s');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('정차 완료'));
  await p.keyboard.up('s');
  await p.waitForSelector('.sector-result');await shot('offline-result');
  const after=await profile();
  assert(after.sectors.ice?.split>0);assert.deepEqual(after,{...saved,credits:saved.credits+450,sectors:{ice:after.sectors.ice}});
  report.ice=after.sectors.ice;
  report.played=await p.evaluate(()=>window.played);
  assert(report.played.some(seconds=>seconds>30)&&report.played.some(seconds=>Math.abs(seconds-2.22)<.005));
  for(const file of ['map-5.mp3','rev.mp3','roadbed.mp3','drive.mp3'])assert(report.audio.some(([key,status,sw])=>key===file&&sw&&status===200));
  await p.reload();await ready();assert.deepEqual(await profile(),after);
  check('Cold Chromium restart with server disconnected, actual ice finish, audio sources and reward survive offline reload');
  // Use the live render clock and a trusted tap inside the displayed blue
  // band. No routing, debug hooks, car state or synthetic frame advancement.
  await p.setViewportSize({width:390,height:844});
  await tap('sectors');await p.locator('[data-sector=jump][data-action=sector-select]').tap();
  await tap('sector-start');await p.waitForSelector('.sector-ui');
  const button=await p.locator('[data-control=boost]').boundingBox();
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 NITRO')&&
    Number(document.querySelector('#speed')?.textContent)>=125);
  await p.touchscreen.tap(button.x+button.width/2,button.y+button.height/2);
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('체공 중'));
  await shot('offline-air');
  await p.waitForSelector('.sector-result');await shot('offline-jump');
  const landed=await profile();
  assert(landed.sectors.jump?.split>0);
  assert.deepEqual(landed,{...after,credits:after.credits+400,sectors:{...after.sectors,jump:landed.sectors.jump}});
  assert(report.audio.some(([key,status,sw])=>key==='map-4.mp3'&&sw&&status===200));
  report.jump=landed.sectors.jump;
  report.jumpAudio=await p.evaluate(()=>window.played);
  assert(report.jumpAudio.some(seconds=>seconds>30)&&report.jumpAudio.includes(2.22));
  await p.reload();await ready();assert.deepEqual(await profile(),landed);
  check('Offline Cliff Edge real-time touch landing, course music and saved result');
  disconnected=false;await context.setOffline(false);
  await tap('offline');await download('clear');await download('clear');
  await p.getByText(/다운로드를 삭제했습니다/).waitFor();
  await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await p.evaluate(()=>caches.keys()),['road-havoc-other-app']);
  assert.deepEqual(await profile(),landed);
  check('Explicit clear preserves unrelated cache, new sector best and settings');
  assert.deepEqual(report.errors,[]);
  report.passed=true;
 }catch(error){
  console.log(await p.evaluate(async()=>({text:document.body.innerText,progress:window.progress,keys:await caches.keys(),regs:(await navigator.serviceWorker.getRegistrations()).map(r=>[r.installing?.state,r.active?.state,r.waiting?.state])})).catch(String));
  throw error;
}finally{
  await context?.close();server.close();
  await rm(run,{recursive:true,force:true});
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));
}
