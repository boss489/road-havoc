// Production, mobile Chromium, native touch and wall clock. No injection
// of race state, car positions, timers or internal controls.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import assert from 'node:assert/strict';
import {defaults,validateProfile} from '../src/storage.ts';
import {exportBackup} from '../src/save-backup.ts';
const out=process.env.OUTPUT_DIR||'test-results/magma-sector';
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
  const legacy=defaults();legacy.sectors.market={time:8.4,split:6.6};legacy.credits=3500;legacy.races=3;legacy.selectedRegion=10;legacy.settings.quality='low';
  await action('settings');await p.locator('#backup-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exportBackup(legacy)))});
  await action('backup-confirm');await p.waitForSelector('[data-action=backup-confirm]',{state:'detached'});await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),validateProfile(legacy));report.checks.push('legacy save restored');
  const select=async()=>{
    await action('sectors');assert.equal(await p.locator('.sector-list button').count(),10);
    await tap('[data-action=sector-select][data-sector=magma]');
    assert.match(await p.locator('.sector-banner').innerText(),/화산암 회피/);
    assert.match(await p.locator('.sector-banner p').innerText(),/기본 VIPER GT · 무료/);
    await shot('sector-menu-'+p.viewportSize().width);
    await action('sector-start');await p.waitForSelector('.sector-ui');
  };
  // Every choice and the start control must fit at common compact sizes.
  for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
    await p.setViewportSize({width,height});
    await action('sectors');await tap('[data-action=sector-select][data-sector=magma]');
    const layout=await p.evaluate(()=>{
      const issues=[];for(const el of document.querySelectorAll('.sector-dialog button')){
        const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        if(b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+1||b.width<44||b.height<44||!el.contains(hit))issues.push([el.textContent,b.toJSON(),el.scrollWidth,el.clientWidth]);
      }return issues;
    });
    assert.deepEqual(layout,[],JSON.stringify({width,height,layout}));await shot('layout-'+width);
    await action('close-modal');
  }
  await select();
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('오른쪽 낙석')&&document.querySelector('#guide')?.textContent.includes('← 회피'));
  const warning=await read('magma-warning');assert(!warning.safe);assert.deepEqual(warning.conflicts,[]);
  await p.locator('#guide').screenshot({path:out+'/warning-crop.png'});
  // Stock auto throttle, intentionally no steering: the real falling rock hits.
  await p.waitForSelector('.sector-result');assert.match(await p.locator('.sector-result').innerText(),/화산암에 맞았어요/);
  await shot('magma-fail');assert.deepEqual(await profile(),validateProfile(legacy));
  await action('restart');await p.waitForSelector('.sector-ui');await p.setViewportSize({width:844,height:390});await action('resume');
  const remaining=sec=>p.waitForFunction(sec=>{const m=document.querySelector('#guide')?.textContent.match(/(\d+\.\d+)초/);return m&&Number(m[1])<=sec;},sec);
  for(const [dir,start,end] of [['left',1.8,1.6],['right',1.1,.9]]){
    await remaining(start);const v=p.viewportSize();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:2,x:dir==='left'?20:v.width-20,y:v.height*.51}]});
    assert.equal(await p.locator('[data-control='+dir+'].pressed').count(),1);
    await remaining(end);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await p.waitForFunction(()=>document.querySelector('#guide')?.classList.contains('rock-safe'));
  const safe=await read('magma-safe-lane');assert.match(safe.guide,/← 유지/);assert(safe.safe);assert.deepEqual(safe.conflicts,[]);
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('회피 성공 ·'));
  const dodge=await read('magma-dodge');assert.equal(dodge.hp,100);await shot('magma-dodge');
  await p.waitForSelector('.sector-result');await shot('magma-success');
  const result=await p.locator('.sector-result').innerText();assert.match(result,/GOLD|SILVER|BRONZE/);
  const magmaSaved=await profile();assert(magmaSaved.sectors.magma?.split>0);assert.equal(magmaSaved.credits,4050);
  assert.deepEqual(magmaSaved.sectors.market,legacy.sectors.market);report.checks.push('magma fail and actual retry free clear: '+result);
  await action('home');await p.waitForSelector('.hero-cta');
  await p.reload();await p.waitForSelector('.hero-cta');assert.deepEqual(await profile(),magmaSaved);
  await p.setViewportSize({width:390,height:844});
  await action('offline');await tap('[data-offline=prepare]');await p.waitForSelector('[data-state=ready]');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await action('close-modal');await context.setOffline(true);const response=await p.reload();assert(response.fromServiceWorker());await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),magmaSaved);
  // Independent existing driving sector succeeds offline, proving no progress
  // or control regression from the new map-only feedback.
  await action('sectors');await tap('[data-action=sector-select][data-sector=jump]');await action('sector-start');await p.waitForSelector('.sector-ui');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 NITRO')&&Number(document.querySelector('#speed')?.textContent)>=125);
  await tap('[data-control=boost]');await p.waitForSelector('.sector-result');await shot('offline-jump');
  const saved=await profile();assert(saved.sectors.jump?.split>0);assert.equal(saved.credits,4450);assert.equal(saved.races,3);
  await action('home');await p.reload();await p.waitForSelector('.hero-cta');assert.deepEqual(await profile(),saved);
  report.checks.push('offline sector reward and reload intact');await shot('offline-home');
  assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();server.close();}
