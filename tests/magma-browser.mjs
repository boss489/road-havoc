import {currentCourse,selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import {build} from 'vite';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const phase=process.argv[2]??'first',prod=phase.startsWith('production'),mobile=phase.startsWith('mobile')||prod;
const out='artifacts/improvements/magma-rift/'+phase,root=prod?'dist':'test-results/magma-rift/'+phase;
const base='http://127.0.0.1:46371/road-havoc/';
await mkdir(out,{recursive:true});
if(!prod)await build({logLevel:'error',define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},build:{outDir:root}});
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1160,height:704},isMobile:mobile,hasTouch:true,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'});
const p=await context.newPage(),report={phase,base,browser:browser.version(),errors:[],runs:[]};
p.setDefaultTimeout(14000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,700));});
await context.route('**/*',r=>r.request().url().startsWith(base)?r.fulfill({path:root+'/'+(r.request().url().slice(base.length).split('?')[0]||'index.html')}):r.abort());
await p.addInitScript(()=>{
 window.keys=[];
 for(const type of ['pointerdown','pointerup','keydown','keyup'])addEventListener(type,e=>{
  const key=e.code||e.target.closest('[data-control]')?.dataset.control;
  if(key)window.keys.push([type,key,e.isTrusted,window.__havoc?.race?.time??document.querySelector("#timer")?.textContent??null]);
 },true);
});
const click=a=>p.locator('[data-action='+a+']').first().click();
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:92});
async function start(id=10,mode='time',preview=false){
 await p.goto(base);await p.waitForSelector('.hero-cta');await click('race-menu');
 assert.equal(await p.locator('.race-course article').count(),11);
 await selectCourse(p,id);await p.locator('[data-mode='+mode+']').click();
 if(preview){await p.locator('.track-preview').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('preview');}
 await click('start');await p.waitForSelector('.race-ui');
}
const wait=t=>p.waitForFunction(t=>window.__havoc.race.time>=t,t);
const sample=()=>p.evaluate(()=>{
 const {race:r,scene:s}=window.__havoc,b=r.player.body,site=r.rockfall?.sites[0];
 const marker=s.rockMarkers[0]?.root,cell=marker?.position.clone().project(s.camera);
 const nodes=['#guide','.speedometer','#minimap','.item-status','[data-action=pause]','.boost-button','.drift-button','.item-button','#section-name','#race-mode','.lap-panel>strong','.position'];
 const boxes=nodes.map(id=>[id,document.querySelector(id)?.getBoundingClientRect()]).filter(([,v])=>v?.width);
 const conflicts=[];
 for(const [id,a] of boxes){
  if(a.left<0||a.top<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)conflicts.push('clip '+id);
  for(const [other,h] of boxes)if(id<other&&Math.min(a.right,h.right)>Math.max(a.left,h.left)+1&&Math.min(a.bottom,h.bottom)>Math.max(a.top,h.top)+1)conflicts.push([id,other]);
 }
 return {time:r.time,x:b.x,y:b.y,hp:b.hp,hits:r.player.hits,speed:b.forwardSpeed,warning:document.querySelector('#guide').textContent,
  site,range:site&&Math.hypot(b.x-site.x,b.y-site.y),marker:marker?.visible,stone:marker?.children[1]?.visible,screen:cell&&[(cell.x+1)*innerWidth/2,(1-cell.y)*innerHeight/2],
  conflicts,particles:s.particles.length,draws:s.renderer.info.render.calls,triangles:s.renderer.info.render.triangles};
});
const cdp=await context.newCDPSession(p);
async function steer(dir,on){
 if(!mobile)return on?p.keyboard.down(dir==='left'?'a':'d'):p.keyboard.up(dir==='left'?'a':'d');
 const viewport=p.viewportSize(),x=dir==='left'?20:viewport.width-20,y=viewport.height*.51;
 await cdp.send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',touchPoints:on?[{id:2,x,y}]:[]});
}
// Freeze only while Chromium copies the frame. No time or car position is injected.
async function captureAt(time,name){
 await p.waitForFunction(time=>{const r=window.__havoc.race;if(r.time<time)return false;r.paused=true;return true;},time);
 const state=await sample();
 await shot(name);
 await p.evaluate(()=>{window.__havoc.scene.lastTime=0;window.__havoc.race.paused=false;});
 return state;
}
async function grid(width,height){
 await p.setViewportSize({width,height});await start(10,'classic');
 await p.waitForSelector('#guide.rock-alert');
 const state=await captureAt(3.55,width+'-grid');
 assert(await p.locator('.item-button').isVisible());
 state.controls=await p.evaluate(()=>[...document.querySelectorAll('.touch-controls button,[data-action=pause]')].filter(el=>el.offsetWidth).map(el=>{
  const a=el.getBoundingClientRect();
  return [el.dataset.control||el.dataset.action,el.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))];
 }));
 console.log(width,state.controls,state.conflicts);
 report.grids.push({width,height,...state});
}
async function drive(avoid,width,height){
 const title=(width?width+'-':'')+(avoid?'avoid':'hit');
 if(width)await p.setViewportSize({width,height});
 await start(10,'time',report.runs.length===0);
 const run={title};report.runs.push(run);
 await p.waitForSelector('#guide.rock-alert');
 run.first=await sample();
 await wait(2.92);run.warning=await sample();
 if(avoid&&mobile){
  // Freeze on input boundaries to exclude CDP round trip time on software-rendered phones.
  // Real trusted touches control every simulation tick. Never modify car coordinates.
  for(const [dir,on] of [['left',true],['left',false],['right',true],['right',false]]){
    await p.waitForFunction(([dir,on])=>{
      const r=window.__havoc.race,b=r.player.body;
      const ready=dir==='left'?(on||b.heading< -1.68):on?(b.x<1475||r.time>3.94):b.heading> -1.68;
      if(ready)r.paused=true;
      return ready;
    },[dir,on]);
    await steer(dir,on);
    await p.evaluate(()=>{window.__havoc.scene.lastTime=0;window.__havoc.race.paused=false;});
  }
 }else if(avoid){
  await steer('left',true);
  await p.waitForFunction(()=>window.__havoc.race.player.body.heading< -1.66);
  await steer('left',false);
  await p.waitForFunction(()=>window.__havoc.race.player.body.x<1475||window.__havoc.race.time>3.94);
  await steer('right',true);
  await p.waitForFunction(()=>window.__havoc.race.player.body.heading> -1.67);
  await steer('right',false);
 }else run.ring=await captureAt(3.91,title+'-warning');
 run.fall=await captureAt(4.38,title+'-fall');
 run.impact=await captureAt(4.82,title+'-impact');
 await wait(5.2);run.after=await sample();
 run.keys=await p.evaluate(()=>window.keys);
 console.log(title,run.warning.warning,run.fall.screen,run.impact.hp,run.impact.range,run.after.hp,run.fall.conflicts,run.keys);
}
try{
 const bundle=p.waitForResponse(res=>res.url().includes('/assets/index-')&&res.url().endsWith('.js'));
 await p.goto(base);await p.waitForSelector('.hero-cta');
 const res=await bundle,bytes=await res.body();report.build=res.url();
 assert(bytes.equals(await readFile(root+'/'+res.url().slice(base.length))));
 report.sha256=createHash('sha256').update(bytes).digest('hex');assert.equal(await p.evaluate(()=>!!window.__havoc),!prod);
 if(phase.startsWith('saves')){
  // Only the isolated Playwright context has this database. No persistent browser profile.
  const state=()=>p.evaluate(async()=>{
   const db=await new Promise(resolve=>{const open=indexedDB.open('road-havoc');open.onsuccess=()=>resolve(open.result);});
   const store=db.transaction('save').objectStore('save');
   const entries=await new Promise(resolve=>{
    const list={},req=store.openCursor();req.onsuccess=()=>{
     const cursor=req.result;if(!cursor)return resolve(list);
     if(cursor.key.startsWith('ghost')){
      const g=cursor.value;
      list[cursor.key]=g.region===10?{time:g.time,frames:g.frames.length}:g;
     }
     cursor.continue();
    };
   });
   db.close();return {profile:window.__havoc.profile,ghosts:entries};
  });
  await p.evaluate(async()=>{
   const h=window.__havoc,old=h.profile;
   old.tour=old.tour.slice(0,10);old.owned.push('bulldog');old.upgrades.bulldog={...old.upgrades.viper,turbo:3};
   old.selectedRegion=9;old.races=48;old.credits=32003;old.bossWon=true;old.upgrades.viper.engine=4;
   old.cosmetics.bulldog=['armor','bumper'];old.paints.bulldog='#123456';
   old.tour.forEach((entry,i)=>Object.assign(entry,{best:40+i,boss:true,events:[1,1,1]}));
   old.tour[1].archivedBests={1:59,2:44};old.tour[1].previousBest=44;
   await h.save();
   const db=await new Promise(resolve=>{const open=indexedDB.open('road-havoc');open.onsuccess=()=>resolve(open.result);});
   const tx=db.transaction('save','readwrite');
   for(let i=0;i<10;i++)tx.objectStore('save').put({region:i,car:'viper',time:180+i,frames:[[0,1500,4200,0],[.1,1501+i,4199,0]]},i?'ghost-'+i+'-v3':'ghost');
   await new Promise(resolve=>tx.oncomplete=resolve);db.close();
  });
  report.before=await state();const old=report.before.profile;
  const reload=async()=>{await p.reload();await p.waitForSelector('.hero-cta');assert.match(await p.locator('.hero-description').innerText(),/월드 챔피언/);};
  await reload();
  const verify=({profile,ghosts})=>{
   assert.deepEqual(profile.tour.slice(0,10),old.tour);
   assert.equal(profile.tour.length,11);
   for(const k of ['owned','selected','paints','upgrades','cosmetics','bossWon','settings'])assert.deepEqual(profile[k],old[k]);
   for(const [k,v] of Object.entries(report.before.ghosts))assert.deepEqual(ghosts[k],v);
  };
  report.migrated=await state();verify(report.migrated);
  assert.equal(report.migrated.profile.credits,old.credits);
  assert.equal(Object.keys(report.migrated.ghosts).length,10);
  await click('championship');await p.waitForSelector('.championship-main');
  assert.match(await p.locator('.championship-main .page-heading').innerText(),/1050 POINTS · 10 \/ 10/);
  await p.locator('[data-slide="10"]').click();
  const free=p.locator('[data-action=free-region][data-region="10"]');
  await free.scrollIntoViewIfNeeded();await shot('bonus');
  await free.click();await p.waitForSelector('.race-course');
  assert.equal(await currentCourse(p),'10');
  await p.locator('.mode-card[data-mode=time]').click();await click('start');await p.waitForSelector('.race-ui');
  assert(await p.evaluate(()=>!window.__havoc.scene.ghost));
  await p.waitForSelector('#guide.rock-alert');await p.keyboard.press('Escape');
  await p.waitForSelector('.pause-dialog');
  report.paused=await sample();await p.waitForTimeout(400);
  const still=await sample();assert.equal(still.time,report.paused.time);assert.equal(still.site.remaining,report.paused.site.remaining);
  await click('resume');await wait(still.time+.15);
  await p.locator('.boost-button').tap();await p.waitForSelector('.boost-button.active');
  await p.keyboard.press('Escape');await click('restart');
  await p.waitForFunction(()=>window.__havoc.race.countdown>0&&document.querySelector('.race-ui'));
  report.fresh=await sample();
  assert(report.fresh.time===0&&!report.fresh.warning&&!report.fresh.marker&&report.fresh.site.remaining===570);
  assert.equal(await p.locator('.boost-button').getAttribute('aria-pressed'),'false');
  await shot('restart');
  report.simulated=await p.evaluate(()=>{
   const h=window.__havoc,r=h.race;h.autopilot();
   while(!r.result&&r.time<260){r.update();r.events.length=0;}
   return r.result;
  });
  await p.waitForSelector('.results-card');await shot('result');await reload();
  report.after=await state();verify(report.after);
  assert.equal(report.after.profile.credits,old.credits+report.simulated.total);
  assert.equal(report.after.profile.tour[10].best,report.simulated.bestLap);
  assert.equal(report.after.ghosts['ghost-10-v1'].time,report.simulated.time);
  await click('race-menu');assert.equal(await currentCourse(p),'10');
  await p.locator('[data-mode=time]').click();await click('start');await p.waitForSelector('.race-ui');
  assert.equal(await p.evaluate(()=>window.__havoc.scene.ghost?.time),report.simulated.time);
  console.log('PASS champion, bonus time, restart, reward, 11 records and ghosts',report.simulated.time);
 }else if(phase.startsWith('sites')){
  // Fast-forward complete fixed physics ticks between views. No position writes.
  await p.evaluate(async()=>{
   const h=window.__havoc;h.profile.selected='volt';h.profile.owned.push('volt');
   h.profile.upgrades.volt={...h.profile.upgrades.viper};await h.save();
  });
  await start();await p.evaluate(()=>window.__havoc.autopilot());
  report.sites=[];
  for(const [index,t] of [[1,47.35],[4,71.42],[0,80.92],[2,99.25],[3,104.29]]){
   await p.evaluate(t=>{
    const r=window.__havoc.race;
    while(r.time<t-1.2&&!r.result){r.update();r.events.length=0;}
   },t);
   await p.waitForFunction(t=>{const r=window.__havoc.race;if(r.time<t)return false;r.paused=true;return true;},t);
   const s=await p.evaluate(i=>{
    const {scene,race:r}=window.__havoc,a=r.rockfall.sites[i],o=scene.rockMarkers[i].root,v=o.position.clone().project(scene.camera);
    return {index:i,time:r.time,car:r.player.body.spec.id,gates:r.player.gate,site:a,visible:o.visible,position:o.position.toArray(),centre:[v.x,v.y],distance:a.s-r.player.s,hud:document.querySelector('#guide').textContent};
   },index);
   report.sites.push(s);
   await shot('site-'+(index+1));
   await p.evaluate(()=>{window.__havoc.scene.lastTime=0;window.__havoc.race.paused=false;});
  }
  for(const s of report.sites){
   assert(s.visible&&s.centre.every(n=>Math.abs(n)<.85)&&s.hud.includes('낙석'),JSON.stringify(s));
   assert(s.distance>0&&s.distance<300&&s.site.remaining>0&&s.site.remaining<=300);
   assert(Math.abs(s.position[0]/s.site.x-s.position[2]/s.site.y)<1e-8);
  }
  console.log('5/5 approach views',report.sites.map(s=>[s.index,s.hud,s.distance]));
 }else if(phase.startsWith('production-drive')){
  // Production controls only. Read the visible lap timer, never slow down or pause the race.
  await start();await p.waitForSelector('#guide.rock-alert');
  const read=()=>p.evaluate(()=>({time:document.querySelector('#timer').textContent,
    hp:parseFloat(document.querySelector('#health-fill').style.width),warning:document.querySelector('#guide').textContent,
    notice:document.querySelector('#race-notice').textContent,speed:document.querySelector('#speed').textContent}));
  report.alert=await read();
  const until=seconds=>p.waitForFunction(sec=>parseFloat(document.querySelector('#timer').textContent.split(':')[1])>=sec,seconds);
  for(const [dir,t,end] of [['left',2.76,3.02],['right',3.66,3.91]]){
   await until(t);await steer(dir,true);await until(end);await steer(dir,false);
  }
  await until(4.35);report.fall=await read();await shot('pass');
  await until(4.8);report.after=await read();report.keys=await p.evaluate(()=>window.keys);await shot('exit');
  console.log(report.alert,report.fall,report.after,report.keys);
  assert(report.alert.warning.includes('낙석'));
  assert.deepEqual(report.keys.map(k=>k[1]),['left','left','right','right']);
  assert(report.keys.every(k=>k[2]));
  assert.equal(report.after.hp,100);assert(!report.after.notice.includes('피격'));
 }else if(prod){
  await start(10,'time',true);await p.waitForSelector('#guide.rock-alert');
  const hud=()=>p.evaluate(()=>({
    warning:document.querySelector('#guide').textContent,notice:document.querySelector('#race-notice').textContent,
    time:document.querySelector('#timer').textContent,health:parseFloat(document.querySelector('#health-fill').style.width),
    nitro:document.querySelector('.boost-button').getAttribute('aria-pressed'),fuel:document.querySelector('#nitro-value').textContent
  }));
  report.warning=await hud();assert.equal(report.warning.health,100);
  await p.waitForFunction(()=>document.querySelector('#guide').textContent.includes('0.8초')||document.querySelector('#guide').textContent.includes('0.9초'));
  await shot('warning');
  await p.waitForFunction(()=>document.querySelector('#race-notice').textContent.includes('화산암 피격'));
  report.hit=await hud();assert(Math.abs(report.hit.health-89/115*100)<.001);
  await shot('impact');
  await p.keyboard.press('Escape');await click('restart');await p.waitForSelector('#guide.rock-alert');
  report.restart=await hud();assert.equal(report.restart.health,100);
  await steer('left',true);await p.waitForSelector('[data-control=left].pressed');await steer('left',false);
  await p.locator('.boost-button').tap();await p.waitForSelector('.boost-button.active');report.nitroOn=await hud();await shot('touch');
  await p.locator('.boost-button').tap();await p.waitForSelector('.boost-button[aria-pressed=false]');
  report.nitroOff=await hud();
  assert(report.nitroOn.nitro==='true'&&report.nitroOff.nitro==='false');
  report.keys=await p.evaluate(()=>window.keys);
  assert.deepEqual(report.keys.filter(k=>k[0]==='pointerdown').map(k=>k[1]),['left','boost','boost']);
  assert(report.keys.length>=8&&report.keys.every(k=>k[2]));
 }else if(phase.startsWith('mobile-grid')){
  report.grids=[];
  for(const [w,h] of [[320,568],[568,320],[390,844],[844,390]])await grid(w,h);
  for(const state of report.grids){assert.deepEqual(state.conflicts,[]);assert(state.controls.every(c=>c[1]));}
 }else if(mobile){
  for(const [w,h] of [[844,390],[320,568],[568,320],[390,844]])await drive(true,w,h);
 }else{
  await drive(false);await drive(true);
  await start(7);await wait(3.6);await shot('ember');
 }
 assert.deepEqual(report.errors,[]);
 for(const run of report.runs){
  assert(run.warning.warning.includes('낙석')&&run.warning.hp===115);
  assert(run.fall.marker&&run.fall.stone);
  assert.equal(run.impact.hp,run.title.includes('avoid')?115:89);
  assert.equal(run.after.hp,run.impact.hp);
  if(run.title.includes('avoid'))assert(run.keys.length>=4&&run.keys.every(k=>k[2]));
  assert.deepEqual(run.fall.conflicts,[]);
 }
 report.passed=true;
}finally{await writeFile(out+'/browser.json',JSON.stringify(report,null,2));await browser.close()}
