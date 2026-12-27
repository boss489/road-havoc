import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const url=process.env.BASE_URL||'http://127.0.0.1:5178';
const phase=process.env.REVIEW_PHASE||'after',output=process.env.OUTPUT_DIR||`artifacts/improvements/tap-reverse/${phase}`;
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
const cdp=await page.context().newCDPSession(page),report={phase,runs:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))report.warnings.push(m.text());});
const point=async(action,id=1)=>{const r=await page.locator(`[data-control="${action}"]`).boundingBox();return {id,x:r.x+r.width/2,y:r.y+r.height/2};};
const touch=async(type,touchPoints)=>{await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});await page.waitForTimeout(100);};
async function setup(fraction,speed,wall=false){
  await page.evaluate(async({fraction,speed,wall})=>{
    const h=window.__havoc,{Race}=await import('/src/race.ts'),{createBody}=await import('/src/physics.ts'),{track}=await import('/src/track.ts');
    h.profile.settings.controls='buttons';h.profile.settings.autoThrottle=true;h.profile.settings.shake=false;
    await h.start(new Race(h.profile.selected,h.profile.upgrades[h.profile.selected],'time',42));
    h.race.paused=true;h.race.countdown=0;h.race.time=4;h.goto(fraction);
    const b=h.race.player.body,s=h.scene;Object.assign(b,createBody(b.spec,b.upgrades,b.x,b.y,b.heading));
    if(wall){
      const rail=track.barriers.reduce((a,c)=>Math.hypot(c.x-b.x,c.y-b.y)<Math.hypot(a.x-b.x,a.y-b.y)?c:a);
      const dx=b.x-rail.x,dy=b.y-rail.y,side=Math.sign(-dx*Math.sin(rail.heading)+dy*Math.cos(rail.heading));
      b.heading=rail.heading-side*Math.PI/2;b.previousHeading=b.heading;
      const gap=b.spec.length/2+rail.width/2+2;
      b.x=b.px=rail.x-Math.cos(b.heading)*gap;b.y=b.py=rail.y-Math.sin(b.heading)*gap;
    }
    b.vx=Math.cos(b.heading)*speed;b.vy=Math.sin(b.heading)*speed;b.forwardSpeed=speed;
    s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(h.race.player,0,1);s.drawTrackObjects();s.onFrame(h.race,s.fps);s.renderer.render(s.world,s.camera);s.controls.clear();
    window.tapReview={done:false,charge:0,collisions:0,start:{x:b.x,y:b.y,heading:b.heading},frameTimes:[]};
    const original=window.reviewOnEvent??=s.onEvent;s.onEvent=e=>{if(e.type==='collision')window.tapReview.collisions++;original(e);};
  },{fraction,speed,wall});
}
async function drive(seconds){
  await page.evaluate(seconds=>{
    const h=window.__havoc,s=h.scene,end=h.race.time+seconds;let last=0;
    s.renderer.setAnimationLoop(time=>{s.update(time);if(!h.race.paused){const q=window.tapReview;
      q.charge=Math.max(q.charge,h.race.player.body.driftCharge);if(last)q.frameTimes.push(time-last);last=time;
      if(h.race.time>=end){h.race.paused=true;q.done=true;}
    }});window.tapReview.done=false;h.race.paused=false;
  },seconds);
  await page.waitForFunction(()=>window.tapReview.done,null,{timeout:10000});
}
const state=()=>page.evaluate(()=>{
  const h=window.__havoc,b=h.race.player.body,q=window.tapReview,t=q.frameTimes.slice(4).sort((a,b)=>a-b);
  return {input:h.scene.controls.read(h.profile.settings),speed:b.forwardSpeed*.48,headingDelta:b.heading-q.start.heading,
    distance:(b.x-q.start.x)*Math.cos(q.start.heading)+(b.y-q.start.y)*Math.sin(q.start.heading),reverseTime:b.reverseTime,
    steering:b.steeringAngle,charge:q.charge,miniBoost:b.miniBoost,boosting:b.boosting,collisions:q.collisions,frameP95:t[Math.floor(t.length*.95)],
    gear:document.querySelector('#drive-direction')?.textContent};
});
try{
  await page.goto(url);await page.waitForFunction(()=>!!window.__havoc);
  report.defaultControl=await page.evaluate(()=>window.__havoc.profile.settings.controls);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).tap();await page.locator('[data-mode="time"]').tap();await page.getByRole('button',{name:'출발선으로'}).tap();
  await page.waitForFunction(()=>window.__havoc.scene?.views[0]?.body.getObjectByName('painted-car').material.map.image?.complete);
  for(const viewport of [{width:390,height:844},{width:844,height:390},{width:800,height:1280},{width:1280,height:800}]){
    await page.setViewportSize(viewport);await setup(.29,350);
    const size=await page.locator('[data-control="left"]').boundingBox();
    await page.screenshot({path:`${output}/${viewport.width}-ready.jpg`,type:'jpeg',quality:80});
    const right=await point('right'),drift=await point('drift',2);
    await touch('touchStart',[right,drift]);await drive(1);const corner=await state();
    assert(corner.charge>.4&&corner.input.steer===1&&corner.input.drift,'Held Tap to Steer + drift earns a corner reward');
    await page.screenshot({path:`${output}/${viewport.width}-corner.jpg`,type:'jpeg',quality:80});
    const boost=await point('boost',2);await touch('touchMove',[right,boost]);await drive(.12);const exit=await state();
    assert(exit.boosting&&!exit.input.drift&&exit.miniBoost>0,'Two-thumb drift to nitro');
    await touch('touchEnd',[]);await drive(.25);assert(Math.abs((await state()).steering)<.01);

    await setup(.14,0,true);await page.screenshot({path:`${output}/${viewport.width}-wall.jpg`,type:'jpeg',quality:80});
    const brake=await point('drift');await touch('touchStart',[brake]);await touch('touchEnd',[]);await touch('touchStart',[brake]);await drive(.2);assert.equal((await state()).speed,0,'Short brake holds still');
    await drive(1.5);const reverse=await state();await page.screenshot({path:`${output}/${viewport.width}-reverse.jpg`,type:'jpeg',quality:80});
    if(phase!=='before'){
      assert(reverse.speed<-20&&reverse.speed>=-48&&reverse.distance<-60,'Holding brake backs away from the wall');
      assert.equal(reverse.gear,'R · KM/H');assert.equal(reverse.boosting,false);
      const steer=await point('right',2);await touch('touchStart',[brake,steer]);await drive(.4);
      const turning=await state();assert(turning.headingDelta<reverse.headingDelta-.08,'Reverse right turns the nose left');
      await touch('touchCancel',[]);await drive(.45);const forward=await state();assert(forward.speed>0&&forward.reverseTime===0,'Release returns to automatic forward drive');
      await page.locator('[data-action="pause"]').tap();await page.locator('[data-action="resume"]').tap();
      assert.equal((await state()).input.brake,false);
      await page.keyboard.press('r');assert.equal((await state()).reverseTime,0);
    }else await touch('touchEnd',[]);
    report.runs.push({viewport,size,corner,exit,reverse});console.log(JSON.stringify(report.runs.at(-1)));
  }
  if(phase!=='before')assert.equal(report.defaultControl,'buttons');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
