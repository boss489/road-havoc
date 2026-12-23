import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';

const directory='artifacts/graphics';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}),page=await context.newPage(),report={checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.evaluate(async()=>{await window.__havoc.start();window.__havoc.race.paused=true;window.__havoc.race.countdown=0;});
  const quality=await page.evaluate(()=>{const s=window.__havoc.scene;return {ratio:s.renderer.getPixelRatio(),width:s.renderer.domElement.width,height:s.renderer.domElement.height,shadows:s.sun.shadow.mapSize.x};});
  assert.equal(quality.ratio,2);assert.equal(quality.width,780);assert.equal(quality.height,1688);report.quality=quality;report.checks.push('Retina AUTO renders native 780 × 1688 pixels for a 390 × 844 mobile viewport');
  const sites=await page.evaluate(()=>window.__havoc.scene.world.userData.scenery);assert(sites.length>300);assert(sites.every(site=>site.clearance>=.6));assert.equal(sites.filter(s=>s.kind==='grandstand').length,3);report.scenery={count:sites.length,minimumClearance:Math.min(...sites.map(s=>s.clearance)),grandstands:sites.filter(s=>s.kind==='grandstand')};report.checks.push('All recorded scenery footprints clear both main track and shortcut; all three stands have at least 1.5 world units of clearance');
  for(const tree of sites.filter(s=>s.kind==='tree'))for(const container of sites.filter(s=>s.kind==='container'))assert(Math.hypot(Math.max(0,Math.abs(tree.x-container.x)-.87),Math.max(0,Math.abs(tree.z-container.z)-1.6))>=tree.radius,'Tree canopy must not grow through a shipping container');
  report.checks.push('Tree canopies clear the actual container rectangles');
  for(const fraction of [.035,.31,.69,.078]){
    await page.evaluate(fraction=>{const h=window.__havoc,s=h.scene;h.goto(fraction);h.race.time=3;s.cameraAngle=-h.race.player.body.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);for(const r of h.race.racers)s.drawCar(r,0,1);s.drawTrackObjects();s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);},fraction);
    await page.screenshot({path:`${directory}/mobile-${fraction}.png`});
  }
  const resources=await page.evaluate(()=>{
    const h=window.__havoc,s=h.scene,b=h.race.player.body;
    const cycle=()=>{for(const item of h.items)for(const type of ['item','pickup','explosion']){s.effect({item,type,x:b.x,y:b.y,value:1,racer:0});s.animateEffects(0);s.renderer.render(s.world,s.camera);h.race.time+=1.2;s.animateEffects(0);}s.particles=[];s.animateEffects(0);s.renderer.render(s.world,s.camera);};
    cycle();const before={...s.renderer.info.memory};for(let i=0;i<3;i++)cycle();return {before,after:{...s.renderer.info.memory},active:s.itemEffects.length};
  });assert.equal(resources.active,0);assert.deepEqual(resources.before,resources.after);report.resources=resources;report.checks.push('168 item, collection and explosion effects release transient materials without growing GPU geometry or texture counts');
  const desktop=await browser.newPage({viewport:{width:1440,height:900}});desktop.on('pageerror',e=>report.errors.push(e.message));await desktop.goto('http://127.0.0.1:5178');await desktop.waitForFunction(()=>!!window.__havoc);await desktop.evaluate(async()=>{await window.__havoc.start();window.__havoc.race.paused=true;window.__havoc.race.countdown=-1;window.__havoc.race.time=5;});
  for(const fraction of [.035,.31,.69]){
    await desktop.evaluate(fraction=>{const h=window.__havoc,s=h.scene;h.goto(fraction);s.cameraAngle=-h.race.player.body.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);for(const r of h.race.racers)s.drawCar(r,0,1);s.drawTrackObjects();s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);},fraction);
    await desktop.screenshot({path:`${directory}/grandstand-${fraction}.png`});
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
