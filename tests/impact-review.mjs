import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',directory=`artifacts/improvements/cycle-04/${phase}`;
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),page=await browser.newPage({viewport:{width:1440,height:900}}),report={runs:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='warning')report.warnings.push(m.text());});
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  for(const localId of [0,1])for(const speed of [100,600]){
    await page.evaluate(async({localId,speed})=>{
      const h=window.__havoc,{Race}=await import('/src/race.ts'),{CARS,emptyUpgrades}=await import('/src/data.ts'),{createBody}=await import('/src/physics.ts'),{track}=await import('/src/track.ts');
      const r=new Race('viper',emptyUpgrades(),'classic',1,2),p=track.at(.035*track.length);r.localId=localId;r.humanIds=new Set([0,1]);r.paused=true;r.countdown=0;r.time=4;
      for(const racer of r.racers){const d=racer.id===localId?0:90;racer.name=`DRIVER ${racer.id+1}`;racer.body=createBody(CARS[0],emptyUpgrades(),p.x+Math.cos(p.heading)*d,p.y+Math.sin(p.heading)*d,p.heading);racer.body.invincible=0;racer.hint=-1;}
      const b=r.player.body;b.vx=Math.cos(b.heading)*speed;b.vy=Math.sin(b.heading)*speed;b.forwardSpeed=speed;h.profile.settings.autoThrottle=false;await h.start(r);
      const s=h.scene;s.shake=0;s.controls.clear();s.cameraAngle=-p.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);window.impactReview={done:false,events:[]};window.originalEffect??=s.effect.bind(s);
      s.effect=e=>{const count=s.particles.length;window.originalEffect(e);if(e.type==='collision')window.impactReview.events.push({event:e,shake:s.shake,particles:s.particles.length-count,time:r.time});};
      s.renderer.setAnimationLoop(time=>{s.update(time);const check=window.impactReview;if(check.events.length&&r.time>=check.events[0].time+.05){r.paused=true;check.done=true;}});
    },{localId,speed});
    await page.waitForFunction(()=>window.__havoc.scene.views.every(v=>v.body.getObjectByName('painted-car').material.map.image?.complete));
    await page.keyboard.down('w');await page.evaluate(()=>window.__havoc.race.paused=false);await page.waitForFunction(()=>window.impactReview.done,null,{timeout:10000});await page.keyboard.up('w');
    const run=await page.evaluate(()=>({events:window.impactReview.events,hp:window.__havoc.race.player.body.hp,collisions:window.__havoc.race.collisionCount}));
    assert(run.hp<115&&run.events.length===1,'Live input must produce one damaging car contact');
    await page.screenshot({path:`${directory}/driver-${localId}-${speed}.webp`,type:'webp',quality:85});report.runs.push({localId,speed,...run});
    if(phase!=='before'){assert(run.events[0].shake>0);assert.deepEqual([run.events[0].event.racer,run.events[0].event.other].sort(),[0,1]);}
  }
  if(phase!=='before')for(const localId of [0,1]){const [weak,strong]=report.runs.filter(r=>r.localId===localId);assert(strong.events[0].shake>weak.events[0].shake*2);assert(strong.events[0].particles>weak.events[0].particles);}
  if(phase!=='before'){
    report.settings=await page.evaluate(async()=>{const h=window.__havoc,s=h.scene;h.profile.settings.shake=false;s.shake=0;s.updateCamera(0,1,true);const position=s.camera.position.clone();s.shake=1;s.updateCamera(0,1,true);const disabledMovement=position.distanceTo(s.camera.position);h.profile.settings.shake=true;await h.start();h.race.paused=true;return {disabledMovement,restartShake:s.shake};});
    assert.equal(report.settings.disabledMovement,0);assert.equal(report.settings.restartShake,0);
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
