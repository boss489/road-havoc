import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',directory=`artifacts/improvements/cycle-02/${phase}`;
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADFUL!=='1',channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1440,height:900}}),report={runs:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).click();await page.locator('[data-mode="time"]').click();await page.getByRole('button',{name:'출발선으로'}).click();
  await page.waitForFunction(()=>window.__havoc.scene?.views[0]?.body.getObjectByName('painted-car').material.map.image?.complete);
  for(const rate of [30,60]){
    await page.evaluate(async rate=>{
      const h=window.__havoc,s=h.scene,{createBody}=await import('/src/physics.ts');await h.start();h.race.paused=true;h.race.countdown=0;h.race.time=4;h.profile.settings.autoThrottle=false;h.profile.settings.shake=false;h.goto(.29);
      const b=h.race.player.body;Object.assign(b,createBody(b.spec,b.upgrades,b.x,b.y,b.heading));b.vx=Math.cos(b.heading)*350;b.vy=Math.sin(b.heading)*350;b.forwardSpeed=350;s.controls.clear();s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(h.race.player,0,1);
      window.driftReview={done:false,frames:0,smoke:0,charge:0,elapsed:0};
      let last=0;s.renderer.setAnimationLoop(time=>{if(time-last>=1000/rate-.5){last=time;s.update(time);if(!h.race.paused){const check=window.driftReview;check.frames++;check.smoke=Math.max(check.smoke,s.particles.filter(p=>p.smoke).length);check.charge=Math.max(check.charge,b.driftCharge);check.elapsed=h.race.time-4;if(h.race.time>=5){h.race.paused=true;check.done=true;}}}});
    },rate);
    await page.keyboard.down('w');await page.keyboard.down('d');await page.keyboard.down('Space');await page.evaluate(()=>window.__havoc.race.paused=false);
    await page.waitForFunction(()=>window.driftReview.done,null,{timeout:10000});
    await page.screenshot({path:`${directory}/drift-${rate}fps.webp`,type:'webp',quality:90});
    const run=await page.evaluate(()=>{
      const s=window.__havoc.scene,marks=[];
      for(let i=0;i<s.skidMesh.count;i++){const m=s.matrix.matrix.clone();s.skidMesh.getMatrixAt(i,m);const e=m.elements;marks.push({back:[e[12]+e[8]/2,e[14]+e[10]/2],front:[e[12]-e[8]/2,e[14]-e[10]/2]});}
      const gaps=marks.slice(2).map((p,i)=>Math.hypot(p.back[0]-marks[i].front[0],p.back[1]-marks[i].front[1]));
      return {...window.driftReview,marks:marks.length,maximumGap:Math.max(...gaps),averageGap:gaps.reduce((s,n)=>s+n,0)/gaps.length,drawCalls:s.renderer.info.render.calls,particles:s.particles.length};
    });
    console.log(JSON.stringify({rate,...run}));
    assert(run.charge>.4&&run.marks>10,'Native corner drift must earn a release boost');
    if(phase!=='before')assert(run.maximumGap<.05,`Broken tire trail at ${rate} fps: ${run.maximumGap}`);
    await page.keyboard.up('d');await page.keyboard.up('Space');
    await page.evaluate(()=>{const h=window.__havoc;h.scene.renderer.setAnimationLoop(t=>h.scene.update(t));h.race.paused=false;});
    await page.waitForFunction(()=>window.__havoc.race.player.body.miniBoost>0);await page.keyboard.up('w');
    await page.evaluate(()=>window.__havoc.race.paused=true);
    run.reward=await page.evaluate(()=>({miniBoost:window.__havoc.race.player.body.miniBoost,nitro:window.__havoc.race.player.body.nitro}));
    // Teleports, landings and restarts must not join distant locations with a tire stripe.
    if(phase!=='before'){
      const reset=await page.evaluate(()=>{const h=window.__havoc,s=h.scene,b=h.race.player.body;let count=s.skidCount;b.z=10;s.drawCar(h.race.player,1/30,1);const airborne=s.skidCount-count;b.z=0;b.x+=500;b.px=b.x;b.drifting=true;b.lateralSpeed=60;s.drawCar(h.race.player,1/30,1);return {airborne,teleport:s.skidCount-count};});
      assert.equal(reset.airborne,0);assert.equal(reset.teleport,0);
    }
    report.runs.push({rate,...run});
  }
  if(phase!=='before')assert(Math.abs(report.runs[0].smoke-report.runs[1].smoke)<=8,'Smoke density must remain steady between 30 and 60 fps');
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
