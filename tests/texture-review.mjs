import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',directory=`artifacts/improvements/cycle-03/${phase}`;
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1440,height:900}}),report={warnings:{},errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='warning')report.warnings[m.text()]=(report.warnings[m.text()]||0)+1;if(m.type()==='error')report.errors.push(m.text());});
try{
  // Expose the first-load state instead of hiding it with a warm image cache.
  await page.route('**/assets/environment-details.webp',async route=>{await new Promise(resolve=>setTimeout(resolve,2500));await route.continue();});
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.evaluate(async()=>{const h=window.__havoc;await h.start();h.race.paused=true;h.race.countdown=0;h.race.time=4;h.goto(.035);const s=h.scene;s.cameraAngle=-h.race.player.body.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);for(const r of h.race.racers)s.drawCar(r,0,1);s.drawTrackObjects();s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);});
  await page.screenshot({path:`${directory}/loading.webp`,type:'webp',quality:85});
  await page.waitForFunction(()=>window.__havoc.scene.world.children.filter(o=>o.name==='painted-scenery').every(o=>o.material.map.image?.width>1));
  await page.evaluate(()=>{const s=window.__havoc.scene;s.renderer.render(s.world,s.camera);});await page.screenshot({path:`${directory}/ready.webp`,type:'webp',quality:85});
  report.atlas=await page.evaluate(()=>{const s=window.__havoc.scene,frames=s.world.children.filter(o=>o.name==='painted-scenery'&&o.material.map.image.src?.includes('environment-details.webp'));return {frames:frames.length,sources:new Set(frames.map(f=>f.material.map.source.uuid)).size,ready:frames.every(f=>f.material.map.image.complete),calls:s.renderer.info.render.calls};});
  assert.equal(report.atlas.frames,8);assert.equal(report.atlas.sources,1);assert(report.atlas.ready);
  // Native cruise after the deferred upload, then inspect errors and resource reuse.
  await page.evaluate(()=>{window.__havoc.goto(.015);window.__havoc.race.paused=false;});await page.keyboard.down('w');await page.waitForFunction(()=>window.__havoc.race.player.body.forwardSpeed>480);await page.keyboard.up('w');await page.evaluate(()=>window.__havoc.race.paused=true);
  report.resources=await page.evaluate(async()=>{const h=window.__havoc,s=h.scene;await h.start();h.race.paused=true;await new Promise(resolve=>setTimeout(resolve,200));s.renderer.render(s.world,s.camera);const before={...s.renderer.info.memory};for(let i=0;i<6;i++){await h.start();h.race.paused=true;s.renderer.render(s.world,s.camera);}return {before,after:{...s.renderer.info.memory}};});
  assert(report.resources.after.geometries<=report.resources.before.geometries+2&&report.resources.after.textures<=report.resources.before.textures+2);
  if(phase!=='before')assert.deepEqual(report.warnings,{});
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
