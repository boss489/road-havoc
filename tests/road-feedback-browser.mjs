// Production, mobile Chromium, native touch and clock. Start with npm run build.
// CHROMIUM can point at the installed executable on cloud hosts.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import assert from 'node:assert/strict';
import {defaults,validateProfile} from '../src/storage.ts';
import {exportBackup} from '../src/save-backup.ts';
const out=process.env.OUTPUT_DIR||'test-results/road-feedback';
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
const report={browser:browser.version(),touches:0,cues:[],checks:[],errors:[]};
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
  const waitTime=seconds=>p.waitForFunction(seconds=>{if(document.querySelector('.sector-result'))return true;const v=document.querySelector('#timer')?.textContent;if(!v)return false;const [m,s]=v.split(':').map(Number);return m*60+s>=seconds;},seconds);
  const cue=async (name,visible=true)=>{
    const result=await p.locator('#section-name').evaluate(el=>{
      const b=el.getBoundingClientRect();
      const conflicts=[...document.querySelectorAll('.position,.lap-panel,#minimap,.touch-controls button')].filter(other=>{const a=other.getBoundingClientRect();return a.width&&a.height&&b.left<a.right&&a.left<b.right&&b.top<a.bottom&&a.top<b.bottom;}).map(e=>e.className||e.id);
      return {text:el.innerText,tone:el.dataset.tone,grip:el.dataset.grip,visible:!!(b.width&&b.height),conflicts};
    });
    report.cues.push({name,viewport:p.viewportSize(),...result});
    assert.equal(result.visible,visible,name+' visibility');assert.equal(result.conflicts.length,0,name+' overlap '+result.conflicts);
    await shot(name);return result;
  };
  const enter=async id=>{await action('sectors');await tap('[data-action=sector-select][data-sector='+id+']');await action('sector-start');await p.waitForSelector('.sector-ui');};
  await p.goto(base);await p.waitForSelector('.hero-cta');assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');
  const legacy=defaults();delete legacy.sectors;legacy.credits=3500;legacy.races=3;legacy.selectedRegion=6;legacy.settings.quality='low';
  await action('settings');await p.locator('#backup-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exportBackup(legacy)))});
  await action('backup-confirm');await p.waitForSelector('[data-action=backup-confirm]',{state:'detached'});await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),validateProfile(legacy));report.checks.push('legacy save intact');
  if(process.env.ROAD_PHASE!=='jump'){
  await action('race-menu');await tap('[data-mode=time]');await action('start');await p.waitForSelector('.race-ui');
  await p.waitForFunction(()=>document.querySelector('#section-name')?.dataset.tone==='slippery');
  const wet=await cue('wet-portrait');assert.match(wet.text,/젖은 도로|얕은 물/);
  await p.setViewportSize({width:844,height:390});await action('resume');
  await p.waitForSelector('#section-name[data-tone=slippery]');await cue('wet-landscape');
  await action('pause');await action('quit');await action('home');await p.waitForSelector('.hero-cta');
  await p.setViewportSize({width:390,height:844});
  await enter('ice');await p.waitForFunction(()=>document.querySelector('#section-name')?.dataset.tone==='slippery');const ice=await cue('ice-coach',false);assert.match(ice.text,/빙판/);assert.equal(ice.tone,'slippery');assert(Number(ice.grip)<=65);
  await p.waitForSelector('.sector-result');assert.match(await p.locator('.sector-result').innerText(),/다시 도전/);await shot('failed-stop');
  await action('restart');await p.waitForSelector('.sector-ui');await p.setViewportSize({width:844,height:390});await action('resume');await p.waitForFunction(()=>document.querySelector('#section-name')?.dataset.tone==='slippery');await cue('ice-landscape-coach',false);
  // The ice trial has a fair no-brake failure; the retry exercises the enabled
  // controls, then the next trial verifies a successful native touch finish.
  await waitTime(2.2);
  const brake=await p.locator('[data-control=brake]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:brake.x+brake.width/2,y:brake.y+brake.height/2}]});
  assert.equal(await p.locator('[data-control=brake].pressed').count(),1);
  await waitTime(4.4);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});if(!await p.locator('.sector-result').count())await tap('[data-control=boost]');
  await p.waitForSelector('.sector-result');await shot('ice-retry');report.checks.push('ice retry: '+await p.locator('.sector-result h1').innerText());
  await action('home');await p.waitForSelector('.hero-cta');
  }
  await p.setViewportSize({width:390,height:844});await enter('jump');
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 NITRO')&&Number(document.querySelector('#speed')?.textContent)>=125);
  await tap('[data-control=boost]');
  await p.waitForFunction(()=>document.querySelector('#section-name')?.dataset.tone==='air');
  const air=await cue('air',false);assert.match(air.text,/체공 중/);assert.equal(air.grip,'');
  await p.waitForSelector('.sector-result');await shot('jump-success');
  assert((await profile()).sectors.jump?.split>0);report.checks.push('jump cleared through trusted touches');
  await action('home');const saved=await profile();assert.equal(saved.races,3);assert(saved.credits>=3900);
  await action('offline');await tap('[data-offline=prepare]');await p.waitForSelector('[data-state=ready]');await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await action('close-modal');await context.setOffline(true);const response=await p.reload();assert(response.fromServiceWorker());await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),saved);report.checks.push('offline reload retains legacy save and new record');
  await shot('offline-home');assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();server.close();}
