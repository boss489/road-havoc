// Production, mobile Chromium, native touch and wall clock. No injection
// of race state, car positions, timers or internal controls.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import assert from 'node:assert/strict';
import {defaults,validateProfile} from '../src/storage.ts';
import {exportBackup} from '../src/save-backup.ts';
const out=process.env.OUTPUT_DIR||'test-results/traffic-advice';
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith('/road-havoc/')){res.writeHead(404).end();return;}
  const file=path.slice('/road-havoc/'.length)||'index.html';
  try{const data=await readFile('dist/'+file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}
  catch{res.writeHead(404).end();}
});
await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port+'/road-havoc/';
const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']}:undefined);
const report={browser:browser.version(),touches:0,checks:[],samples:[],errors:[]};
try{
  const context=await browser.newContext({isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
  const p=await context.newPage(),cdp=await context.newCDPSession(p);
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await p.exposeFunction('observeTap',(type,trusted)=>{assert.equal(type,'touch');assert.equal(trusted,true);report.touches++;});
  await p.addInitScript(()=>addEventListener('pointerdown',e=>window.observeTap(e.pointerType,e.isTrusted),true));
  const tap=async selector=>{const target=p.locator(selector).first();await target.waitFor();const b=await target.boundingBox();assert(b.width>=44&&b.height>=44,selector);await target.tap();};
  const action=name=>tap('[data-action='+name+']:enabled');
  const profile=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('road-havoc-backup')).profile);
  const shot=name=>p.screenshot({path:out+'/'+name+'.png'});
  const until=seconds=>p.waitForFunction(seconds=>{
    const text=document.querySelector('#timer')?.textContent;if(!text)return false;const [m,s]=text.split(':').map(Number);return m*60+s>=seconds;
  },seconds);
  const read=async name=>{
    const sample=await p.evaluate(()=>{
      const guide=document.querySelector('#guide'),b=guide.getBoundingClientRect();
      const conflicts=[...document.querySelectorAll('.position,.lap-panel>strong,#minimap,.minimap-panel button,.touch-controls button,.speedometer,.item-status')].filter(other=>{
        const a=other.getBoundingClientRect();return a.width&&a.height&&b.left<a.right&&a.left<b.right&&b.top<a.bottom&&a.top<b.bottom;
      }).map(e=>e.className||e.id);
      return {time:document.querySelector('#timer').textContent,hp:parseFloat(document.querySelector('#health-fill').style.width),guide:guide.textContent,safe:guide.classList.contains('rock-safe'),urgent:guide.classList.contains('rock-urgent'),notice:document.querySelector('#race-notice').textContent,success:document.querySelector('#race-notice').classList.contains('rock-safe-notice'),conflicts};
    });
    report.samples.push({name,viewport:p.viewportSize(),...sample});console.log(name,JSON.stringify(sample));return sample;
  };
  await p.goto(base);await p.waitForSelector('.hero-cta');assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');
  const legacy=defaults();delete legacy.sectors;legacy.credits=3500;legacy.races=3;legacy.selectedRegion=6;legacy.settings.quality='low';
  await action('settings');await p.locator('#backup-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exportBackup(legacy)))});
  await action('backup-confirm');await p.waitForSelector('[data-action=backup-confirm]',{state:'detached'});await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),validateProfile(legacy));report.checks.push('legacy save restored');
  await action('race-menu');await tap('[data-mode=classic]');await action('start');await p.waitForSelector('.race-ui');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('버스')&&document.querySelector('#guide')?.textContent.includes('감속'));
  const danger=await read('crossing-warning-portrait');assert.match(danger.guide,/버스 .*초 · 감속/);assert(!danger.safe);assert.deepEqual(danger.conflicts,[]);await shot('crossing-warning-portrait');
  await p.setViewportSize({width:844,height:390});await action('resume');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('버스'));
  const wide=await read('crossing-warning-landscape');assert.deepEqual(wide.conflicts,[]);await shot('crossing-warning-landscape');
  // No braking on this first run: the opening bus is solid.
  await p.waitForFunction(()=>document.querySelector('#race-notice')?.textContent.includes('버스 접촉'));
  const hit=await read('collision');assert(hit.hp<100);await shot('collision');
  await action('pause');await action('quit');await action('home');await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),validateProfile(legacy));
  // Same road and timetable in the real market challenge. First allow the
  // unbraked failure, then use touch brake and boost to yield and finish.
  await p.setViewportSize({width:390,height:844});await action('sectors');await tap('[data-action=sector-select][data-sector=market]');await action('sector-start');await p.waitForSelector('.sector-ui');
  await p.waitForSelector('.sector-result');assert.match(await p.locator('.sector-result').innerText(),/버스가 지나가기 전에/);await shot('market-fail');
  assert.deepEqual(await profile(),validateProfile(legacy));
  await action('restart');await p.waitForSelector('.sector-ui');
  await p.waitForFunction(()=>{const s=document.querySelector('#guide')?.textContent;return s?.includes('지금 BRAKE');});
  const brake=await p.locator('[data-control=brake]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:brake.x+brake.width/2,y:brake.y+brake.height/2}]});
  assert.equal(await p.locator('[data-control=brake].pressed').count(),1);await shot('market-braking');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('통행 가능'));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await tap('[data-control=boost]');
  await p.waitForSelector('.sector-result');await shot('market-retry');assert((await profile()).sectors.market?.split>0);
  assert.equal((await profile()).credits,3800);report.checks.push('market fail and native brake/boost retry clear');
  await action('home');await p.waitForSelector('.hero-cta');const marketSaved=await profile();
  await p.setViewportSize({width:390,height:844});
  await action('offline');await tap('[data-offline=prepare]');await p.waitForSelector('[data-state=ready]');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await action('close-modal');await context.setOffline(true);const response=await p.reload();assert(response.fromServiceWorker());await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),marketSaved);
  // Independent existing driving sector succeeds offline, proving no progress
  // or control regression from the new map-only feedback.
  await action('sectors');await tap('[data-action=sector-select][data-sector=jump]');await action('sector-start');await p.waitForSelector('.sector-ui');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 NITRO')&&Number(document.querySelector('#speed')?.textContent)>=125);
  await tap('[data-control=boost]');await p.waitForSelector('.sector-result');await shot('offline-jump');
  const saved=await profile();assert(saved.sectors.jump?.split>0);assert.equal(saved.credits,4200);assert.equal(saved.races,3);
  await action('home');await p.reload();await p.waitForSelector('.hero-cta');assert.deepEqual(await profile(),saved);
  report.checks.push('offline sector reward and reload intact');await shot('offline-home');
  assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();server.close();}
