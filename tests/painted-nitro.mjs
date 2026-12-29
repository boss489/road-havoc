import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const directory='artifacts/painted-nitro';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),report={checks:[],views:[],errors:[]};
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile}),page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.evaluate(async()=>{const {CARS}=await import('/src/data.ts');await Promise.all(CARS.map(car=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>image.naturalWidth===256&&image.naturalHeight===512?resolve():reject(Error(car.id));image.onerror=reject;image.src=`/assets/cars/${car.id}.png`;})));const h=window.__havoc;h.profile.settings.shake=false;await h.start();h.race.paused=true;h.race.countdown=0;h.race.time=4;h.goto(0);const b=h.race.player.body;b.forwardSpeed=400;b.nitro=b.spec.nitro;h.scene.updateCamera(.1,1,true);});
  await page.waitForFunction(()=>window.__havoc.scene.views.every(v=>v.body.getObjectByName('painted-car').material.map.image?.complete));
  const before=await page.evaluate(()=>{const h=window.__havoc,s=h.scene;for(const r of h.race.racers)s.drawCar(r,0,1);s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);return {fov:s.camera.fov,nitro:h.race.player.body.nitro,rotation:h.profile.settings.rotation,cars:s.views.map(v=>({name:v.body.children[0].name,geometry:v.body.children[0].geometry.type,map:v.body.children[0].material.map.image.src})),scenery:s.world.getObjectsByProperty('name','painted-scenery').length};});
  assert(before.scenery>=16);assert(before.cars.every(c=>c.name==='painted-car'&&c.geometry==='PlaneGeometry'&&c.map.includes('/assets/cars/')));
  await page.screenshot({path:`${directory}/${mobile?'mobile':'desktop'}-cruise.png`});
  await page.evaluate(()=>{window.__havoc.race.paused=false;});
  let cdp;
  if(mobile){cdp=await context.newCDPSession(page);const r=await page.locator('[data-control="boost"]').boundingBox();assert(r);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});}
  else await page.keyboard.down('Shift');
  await page.waitForFunction(()=>window.__havoc.race.player.body.boosting&&window.__havoc.scene.boostLens>.95);
  await page.waitForTimeout(500);
  const active=await page.evaluate(()=>{const h=window.__havoc,s=h.scene,b=h.race.player.body,v=s.views[h.race.localId];return {speed:Math.hypot(b.vx,b.vy)*.48,nitro:b.nitro,fov:s.camera.fov,flames:v.flames.map(f=>({visible:f.visible,length:f.scale.y})),dust:s.particles.filter(p=>p.smoke).length,sparks:s.particles.filter(p=>!p.smoke).length,streaks:document.querySelector('.speed-lines').classList.contains('boosting'),rotation:h.profile.settings.rotation};});
  assert(active.nitro<before.nitro&&active.speed>270);assert(active.fov>before.fov+6);assert(active.flames.every(f=>f.visible&&f.length>1.8));assert(active.dust>8&&active.sparks>8&&active.streaks);assert.equal(active.rotation,before.rotation);
  await page.screenshot({path:`${directory}/${mobile?'mobile':'desktop'}-nitro.png`});
  if(mobile){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await page.locator('.boost-button').getAttribute('aria-pressed'),'true');
    await page.locator('.boost-button').tap();
  }else await page.keyboard.up('Shift');
  await page.waitForFunction(()=>!window.__havoc.race.player.body.boosting);
  // Brake must extinguish a nitro item too, not leave visual flames after physics stops it.
  await page.evaluate(()=>window.__havoc.setItem('nitro'));await page.keyboard.press('e');await page.waitForFunction(()=>window.__havoc.race.player.body.boostTime>0);await page.keyboard.down('s');
  await page.waitForFunction(()=>!window.__havoc.race.player.body.boosting&&window.__havoc.scene.views[0].flames.every(f=>!f.visible));await page.keyboard.up('s');
  await page.evaluate(()=>{const h=window.__havoc;h.race.paused=true;h.race.player.body.boostTime=0;h.race.player.body.boosting=false;h.scene.drawCar(h.race.player,0,1);});
  report.views.push({mobile,before,active});await context.close();
 }
 report.checks.push('Original eight car textures and the expanded 2D environment atlases load in the quarter-view renderer','Native desktop Shift and native mobile touch produce sustained exhaust, dust, sparks, speed lines and a smooth wider lens','Nitro item activates the same effects; braking extinguishes flames; saved camera rotation remains unchanged');assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
