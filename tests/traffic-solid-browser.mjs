import {selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.ROAD_DEV_URL||'http://127.0.0.1:5178/',out=process.env.TRAFFIC_OUTPUT||'test-results/traffic-solid';
await mkdir(out,{recursive:true});const report={runs:[],errors:[]};
for(const [width,height,kind] of [[390,844,'rear'],[844,390,'head'],[390,844,'cross']].filter(run=>!process.env.TRAFFIC_CASE||run[2]===process.env.TRAFFIC_CASE)){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--single-process','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']});
 try{
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage(),cdp=await context.newCDPSession(page);
 page.on('pageerror',e=>report.errors.push(e.message));
 // Stop only racing RAF so trusted touch and actual renderer frames are deterministic.
 await page.addInitScript(()=>{const native=requestAnimationFrame.bind(window);let queue=[],clock=0;window.requestAnimationFrame=f=>document.body?.classList.contains('racing')?queue.push(f):native(f);window.advanceRace=n=>{for(let j=0;j<n;j++){const current=queue;queue=[];clock+=100;for(const fn of current)fn(clock);}};window.touches=[];addEventListener('pointerdown',e=>window.touches.push({trusted:e.isTrusted,action:e.target.closest('[data-control]')?.dataset.control}),true);});
 const tap=a=>page.locator('[data-action='+a+']').first().tap();await page.goto(base);await page.waitForSelector('.hero-cta');await tap('race-menu');await selectCourse(page,4);await tap('start');await page.waitForSelector('.race-ui',{timeout:60000});
 const before=await page.evaluate(kind=>{const h=window.__havoc,r=h.race,b=r.player.body,t=r.traffic;r.countdown=0;
   const c=kind==='cross'?t.cars[0]:t.lanes.find(c=>kind==='rear'?c.speed>0:c.speed<0);r.time=c.point?.first??c.route.first;t.sync(r.time);
   for(const ai of r.racers.slice(1)){ai.finished=999;ai.body.x=-10000;ai.body.y=-10000;}
   const s=c.point?.s??c.s,p=r.track.at(s),heading=kind==='cross'?Math.PI/2:kind==='rear'?c.heading:c.heading+Math.PI,fx=Math.cos(heading),fy=Math.sin(heading),half=(kind==='cross'?c.width:c.length)/2+b.spec.length/2;
   Object.assign(b,{x:c.x-(half+65)*fx,y:c.y-(half+65)*fy,px:c.x-(half+65)*fx,py:c.y-(half+65)*fy,heading,previousHeading:heading,vx:480*fx,vy:480*fy,forwardSpeed:480,lateralSpeed:0,invincible:0,hp:b.maxHp});r.player.s=s-70;r.player.previousS=s-70;r.player.hint=-1;r.player.gate=Math.floor(s/r.track.length*r.track.gates)+1;r.player.progress=s-70;r.events=[];window.advanceRace(1);return {speed:Math.hypot(b.vx,b.vy),hp:b.hp};},kind);
 await page.screenshot({path:out+'/'+kind+'-before.png',timeout:60000});const boost=await page.locator('.boost-button').boundingBox();await page.touchscreen.tap(boost.x+boost.width/2,boost.y+boost.height/2);
 await page.evaluate(()=>window.advanceRace(4));
 const after=await page.evaluate(kind=>{const h=window.__havoc,r=h.race,b=r.player.body,t=r.traffic,c=kind==='cross'?t.cars[0]:t.lanes.find(c=>kind==='rear'?c.speed>0:c.speed<0);return {speed:Math.hypot(b.vx,b.vy),hp:b.hp,hits:r.player.hits,notice:document.querySelector('#race-notice')?.textContent,health:document.querySelector('#health-fill')?.style.width,touches:window.touches,audio:h.audio,visual:{kick:Math.hypot(h.scene.impactX,h.scene.impactY),particles:h.scene.particles.length,chips:h.scene.chips.count}};},kind);
 assert(after.hp<before.hp,JSON.stringify({before,after}));assert(after.hits>0);assert(after.speed<before.speed);assert(after.touches.some(t=>t.trusted&&t.action==='boost'));const cues=after.audio.cues;assert.equal((cues['traffic-heavy']??0)+(cues['traffic-crash']??0)+(cues['traffic-scrape']??0),1,JSON.stringify(cues));assert(after.visual.kick>0&&after.visual.particles>0,JSON.stringify(after.visual));await page.screenshot({path:out+'/'+kind+'-impact.png',timeout:60000});
 // Verify the existing touch user can steer and release after contact.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:width-12,y:height*.45}]});await page.evaluate(()=>window.advanceRace(7));await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.evaluate(()=>window.advanceRace(4));
 const release=await page.evaluate(()=>({steer:window.__havoc.race.player.input.steer,speed:Number(document.querySelector('#speed')?.textContent),hits:window.__havoc.race.player.hits,health:parseFloat(document.querySelector('#health-fill')?.style.width)}));assert.equal(release.steer,0);assert(Number.isFinite(release.speed));report.runs.push({kind,width,height,before,after,release});console.log(kind,JSON.stringify({before,after:{speed:after.speed,hp:after.hp,notice:after.notice,visual:after.visual,cues:after.audio.cues},release}));await context.close();
 }finally{await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
}
assert.deepEqual(report.errors,[]);report.passed=true;await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
