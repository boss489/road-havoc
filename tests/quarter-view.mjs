import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
const directory='artifacts/quarter-view';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}}),report={sections:[],checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
try{
 await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);await page.evaluate(async()=>{await window.__havoc.start();window.__havoc.race.paused=true;window.__havoc.race.countdown=0;window.__havoc.race.time=5;});
 for(const [width,height] of [[1440,900],[390,844],[844,390]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>window.__havoc.scene.resize());
  for(const fraction of [0,.18,.33,.46,.62,.76,.9]){
   const state=await page.evaluate(fraction=>{const h=window.__havoc,s=h.scene;h.goto(fraction);s.cameraAngle=-h.race.player.body.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);for(const r of h.race.racers)s.drawCar(r,0,1);s.drawTrackObjects();s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);const point=s.views[0].body.position.clone().project(s.camera);return {position:point.toArray(),calls:s.renderer.info.render.calls,triangles:s.renderer.info.render.triangles};},fraction);
   assert(Math.abs(state.position[0])<.6&&Math.abs(state.position[1])<.55,'Player stays inside the driving area');assert(state.triangles>1000&&state.calls<400);report.sections.push({width,height,fraction,...state});await page.screenshot({path:`${directory}/${width}-${fraction}.png`});
  }
 }
 const pausedResize=await page.evaluate(()=>{const s=window.__havoc.scene,before=s.renderer.info.render.frame;s.resize();return s.renderer.info.render.frame>before;});assert(pausedResize);report.checks.push('Paused viewport resize redraws the 3D scene');
 report.checks.push('21 section/viewport renders: player framing, finite projection, bounded draw calls');
 const restart=await page.evaluate(async()=>{const h=window.__havoc,s=h.scene;await h.start();h.race.paused=true;s.renderer.render(s.world,s.camera);const before={...s.renderer.info.memory};for(let i=0;i<6;i++){await h.start();h.race.paused=true;s.renderer.render(s.world,s.camera);}return {before,after:{...s.renderer.info.memory},cars:s.views.length,pickups:s.pickupViews.length};});assert(restart.after.geometries<=restart.before.geometries+2&&restart.after.textures<=restart.before.textures+2,'Restarts release GPU geometry and textures');report.restart=restart;report.checks.push('Six race restarts release old meshes and textures');
 const low=await page.evaluate(()=>{const s=window.__havoc.scene;s.profile.settings.quality='low';s.resize();return {shadow:s.renderer.shadowMap.enabled,ratio:s.renderer.getPixelRatio()};});assert(!low.shadow&&low.ratio===.8);report.checks.push('LOW reduces resolution and disables shadow rendering');assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
