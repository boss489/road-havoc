import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

const phase=process.env.REVIEW_PHASE||'after',directory=process.env.OUTPUT_DIR||`artifacts/improvements/cycle-01/${phase}`;
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADFUL!=='1',channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1440,height:900}}),report={checks:[],runs:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='warning'&&!report.warnings.includes(m.text()))report.warnings.push(m.text());});
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).click();
  await page.locator('[data-mode="time"]').click();await page.getByRole('button',{name:'출발선으로'}).click();
  await page.waitForFunction(()=>window.__havoc.scene?.views.every(v=>v.body.getObjectByName('painted-car').material.map.image?.complete));
  for(const speed of [450,850]){
    await page.evaluate(speed=>{
      window.reviewSpeed=speed;
    },speed);
    await page.evaluate(async()=>{
      const h=window.__havoc,{track}=await import('/src/track.ts'),{createBody}=await import('/src/physics.ts'),r=h.race,b=r.player.body,s=h.scene;
      r.paused=true;r.countdown=0;r.time=4;r.playerAutopilot=false;h.profile.settings.autoThrottle=false;h.profile.settings.shake=false;s.controls.clear();
      // The same visible guardrail segment, camera and approach angle in both builds.
      const a=track.samples[27],end=track.samples[36],edge=a.width/2+29;
      const ax=a.x-Math.sin(a.heading)*edge,ay=a.y+Math.cos(a.heading)*edge,bx=end.x-Math.sin(end.heading)*edge,by=end.y+Math.cos(end.heading)*edge;
      const angle=Math.atan2(by-ay,bx-ax),nx=-Math.sin(angle),ny=Math.cos(angle),cx=(ax+bx)/2,cy=(ay+by)/2;
      Object.assign(b,createBody(b.spec,b.upgrades,cx-nx*110,cy-ny*110,angle+Math.PI/4));
      b.vx=Math.cos(b.heading)*window.reviewSpeed;b.vy=Math.sin(b.heading)*window.reviewSpeed;b.forwardSpeed=window.reviewSpeed;b.invincible=0;r.player.hint=-1;r.player.hits=0;
      s.cameraAngle=-angle-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);s.drawTrackObjects();s.onFrame(r,s.fps);s.renderer.render(s.world,s.camera);
      window.review={done:false,samples:[],events:[],camera:{position:s.camera.position.clone(),quaternion:s.camera.quaternion.clone(),fov:s.camera.fov},wall:{cx,cy,nx,ny}};
      window.reviewOnEvent??=s.onEvent;s.onEvent=e=>{if(e.type==='collision')window.review.events.push({...e});window.reviewOnEvent(e);};
    });
    await page.screenshot({path:`${directory}/wall-${speed}-approach.webp`,type:'webp',quality:85});
    await page.keyboard.down('w');
    await page.evaluate(()=>{
      const h=window.__havoc,r=h.race,b=r.player.body,s=h.scene,check=window.review,{cx,cy,nx,ny}=check.wall;r.paused=false;
      function sample(){
        const extent=Math.abs(Math.cos(b.heading)*nx+Math.sin(b.heading)*ny)*b.spec.length/2+Math.abs(-Math.sin(b.heading)*nx+Math.cos(b.heading)*ny)*b.spec.width/2;
        check.samples.push({time:r.time,penetration:(b.x-cx)*nx+(b.y-cy)*ny+extent+2.8,speed:Math.hypot(b.vx,b.vy)*.48,x:b.x,y:b.y});
        if(r.time>=4.65){r.paused=true;s.camera.position.copy(check.camera.position);s.camera.quaternion.copy(check.camera.quaternion);s.camera.fov=check.camera.fov;s.camera.updateProjectionMatrix();s.drawCar(r.player,0,1);s.onFrame(r,s.fps);s.renderer.render(s.world,s.camera);check.done=true;return;}
        requestAnimationFrame(sample);
      }requestAnimationFrame(sample);
    });
    await page.waitForFunction(()=>window.review.done,null,{timeout:10000});await page.keyboard.up('w');
    await page.screenshot({path:`${directory}/wall-${speed}-contact.webp`,type:'webp',quality:85});
    const run=await page.evaluate(()=>({speed:window.reviewSpeed,peakPenetration:Math.max(...window.review.samples.map(s=>s.penetration)),samples:window.review.samples,events:window.review.events,hp:window.__havoc.race.player.body.hp,drawCalls:window.__havoc.scene.renderer.info.render.calls}));
    if(phase!=='before')assert(run.peakPenetration<1,`guardrail penetration at ${speed}: ${run.peakPenetration}`);
    assert(run.events.length>0,'Real driving must hit the barrier');report.runs.push(run);
  }
  // Normal driving, braking, corner entry, pause and restart use native browser input.
  await page.evaluate(async()=>{const h=window.__havoc,{createBody}=await import('/src/physics.ts');h.goto(.015);const b=h.race.player.body;Object.assign(b,createBody(b.spec,b.upgrades,b.x,b.y,b.heading));h.race.paused=false;h.race.countdown=0;h.race.time=4;});
  await page.keyboard.down('w');await page.waitForFunction(()=>window.__havoc.race.player.body.forwardSpeed>270);
  const acceleration=await page.evaluate(()=>window.__havoc.race.player.body.forwardSpeed);
  await page.keyboard.down('d');await page.waitForFunction(()=>window.__havoc.race.player.body.angularVelocity>.7);
  await page.keyboard.up('d');await page.waitForTimeout(500);
  assert(Math.abs(await page.evaluate(()=>window.__havoc.race.player.body.angularVelocity))<.05,'Steering must settle after release');
  await page.keyboard.down('s');await page.waitForFunction(()=>window.__havoc.race.player.body.forwardSpeed===0);if(phase!=='before'){await page.waitForFunction(()=>window.__havoc.race.player.body.forwardSpeed< -40);assert.equal(await page.locator('#drive-direction').textContent(),'R · KM/H');}await page.keyboard.up('s');if(phase!=='before')await page.waitForFunction(()=>window.__havoc.race.player.body.forwardSpeed>40);await page.keyboard.up('w');
  await page.keyboard.press('Escape');await page.locator('.pause-dialog').waitFor();
  await page.locator('[data-action="restart"]').click();await page.waitForFunction(()=>window.__havoc.race.time===0&&window.__havoc.race.countdown>1);
  assert.equal(await page.evaluate(()=>window.__havoc.race.player.body.hp===window.__havoc.race.player.body.maxHp),true);
  await page.screenshot({path:`${directory}/restart.webp`,type:'webp',quality:85});
  report.checks.push(`Native W accelerates above ${Math.round(acceleration*.48)} km/h; D turns and settles on release; S stops then reverses despite W held; releasing S resumes forward; Escape and restart restore the grid`,'Two live guardrail approaches share the same section, camera, initial speed and angle');
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({...report,runs:report.runs.map(({samples,...r})=>({...r,frames:samples.length}))},null,2));
