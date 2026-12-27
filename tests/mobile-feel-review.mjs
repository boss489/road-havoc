import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',output=`artifacts/improvements/mobile-feel/${phase}`;
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADFUL!=='1',channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
const cdp=await page.context().newCDPSession(page),report={phase,runs:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))report.warnings.push(m.text());});
const point=async(action,id=1)=>{const r=await page.locator(`[data-control="${action}"]`).boundingBox();return {id,x:r.x+r.width/2,y:r.y+r.height/2};};
const touch=async(type,touchPoints)=>{await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});await page.waitForTimeout(100);};
async function setup(fraction,speed){
  await page.evaluate(async({fraction,speed})=>{
    const h=window.__havoc,{Race}=await import('/src/race.ts'),{createBody}=await import('/src/physics.ts');
    h.profile.settings.controls='joystick';h.profile.settings.autoThrottle=true;h.profile.settings.shake=false;
    await h.start(new Race(h.profile.selected,h.profile.upgrades[h.profile.selected],'time',42));
    h.race.paused=true;h.race.countdown=0;h.race.time=4;h.goto(fraction);
    const b=h.race.player.body,s=h.scene;Object.assign(b,createBody(b.spec,b.upgrades,b.x,b.y,b.heading));
    b.vx=Math.cos(b.heading)*speed;b.vy=Math.sin(b.heading)*speed;b.forwardSpeed=speed;
    s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(h.race.player,0,1);
    s.controls.clear();window.mobileReview={done:false,frames:0,maxOffset:0,collisions:0,charge:0,frameTimes:[]};
    const original=window.reviewOnEvent??=s.onEvent;s.onEvent=e=>{if(e.type==='collision')window.mobileReview.collisions++;original(e);};
  },{fraction,speed});
}
async function drive(seconds){
  await page.evaluate(async seconds=>{
    const h=window.__havoc,s=h.scene,{track}=await import('/src/track.ts'),end=h.race.time+seconds;let last=0;
    s.renderer.setAnimationLoop(time=>{
      s.update(time);
      if(!h.race.paused){const q=window.mobileReview,b=h.race.player.body,p=track.nearest(b.x,b.y);
        q.frames++;q.maxOffset=Math.max(q.maxOffset,Math.abs(-(b.x-p.x)*Math.sin(p.heading)+(b.y-p.y)*Math.cos(p.heading)));
        q.charge=Math.max(q.charge,b.driftCharge);if(last)q.frameTimes.push(time-last);last=time;
        if(h.race.time>=end){h.race.paused=true;q.done=true;}
      }
    });window.mobileReview.done=false;h.race.paused=false;
  },seconds);
  await page.waitForFunction(()=>window.mobileReview.done,null,{timeout:10000});
}
const state=async()=>page.evaluate(()=>{
  const h=window.__havoc,b=h.race.player.body,q=window.mobileReview,times=q.frameTimes.slice(4).sort((a,b)=>a-b);
  return {input:h.scene.controls.read(h.profile.settings),steeringAngle:b.steeringAngle,speed:Math.hypot(b.vx,b.vy)*.48,heading:b.heading,maxOffset:q.maxOffset,charge:q.charge,miniBoost:b.miniBoost,collisions:q.collisions,frames:q.frames,frameP95:times[Math.floor(times.length*.95)]};
});
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).tap();await page.locator('[data-mode="time"]').tap();await page.getByRole('button',{name:'출발선으로'}).tap();
  await page.waitForFunction(()=>window.__havoc.scene?.views[0]?.body.getObjectByName('painted-car').material.map.image?.complete);
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
    await page.setViewportSize(viewport);await page.waitForTimeout(150);
    await setup(.14,550);
    const steer=await point('steer');await touch('touchStart',[steer]);await touch('touchMove',[{...steer,x:steer.x+12}]);
    await drive(1.2);const gentle=await state();await page.screenshot({path:`${output}/${viewport.width}-gentle.webp`,type:'webp',quality:85});
    await touch('touchEnd',[]);assert.equal((await state()).input.steer,0);
    await drive(.2);assert(Math.abs((await state()).steeringAngle)<.01,'Steering releases promptly');

    await setup(.29,350);
    const left=await point('steer'),right=await point('drift',2),lock={...left,x:left.x+45};
    await touch('touchStart',[left,right]);await touch('touchMove',[lock,right]);await drive(1);
    const drift=await state();assert(drift.charge>.4,'Two-thumb corner earns drift reward');
    const nitro=await point('boost',2);await touch('touchMove',[lock,nitro]);const slide=await state();
    await drive(.12);const exit=await state();
    await page.screenshot({path:`${output}/${viewport.width}-drift-exit.webp`,type:'webp',quality:85});
    await touch('touchEnd',[nitro]);const brake=await point('drift',2);await touch('touchStart',[lock,brake]);await touch('touchEnd',[brake]);await touch('touchStart',[lock,brake]);const braking=await state();
    await drive(.25);const braked=await state();
    const slot=await page.locator('.item-status').boundingBox(),item={id:2,x:slot.x+slot.width/2,y:slot.y+slot.height/2};await touch('touchMove',[lock,item]);const crossingItem=await state();
    await touch('touchCancel',[]);const neutral=await state();
    assert.equal(neutral.input.steer,0);assert.equal(neutral.input.drift,false);assert.equal(neutral.input.boost,false);assert.equal(neutral.input.brake,false);
    const run={viewport,gentle,drift,slide,exit,braking,braked,crossingItem,brakeOnRight:brake.x>viewport.width/2};
    if(phase!=='before'){
      assert(gentle.maxOffset<20,'Small corrections stay near the road center');
      assert(run.brakeOnRight,'Brake must be reachable with the action thumb');
      assert(slide.input.boost&&!slide.input.drift&&slide.input.steer===1,'Slide drift to nitro with steering held');
      assert(exit.miniBoost>0,'Sliding off drift releases the earned boost');
      assert(braking.input.brake&&!braking.input.boost&&!braking.input.drift,'Double-tap drift to brake');
      assert(braked.speed<exit.speed-25,'Brake slows the car while steering stays held');
      assert(!crossingItem.input.item&&!crossingItem.input.brake&&!crossingItem.input.boost,'Crossing the passive inventory display does not activate an item or keep braking');
      assert.equal(drift.collisions,0);
    }
    report.runs.push(run);console.log(JSON.stringify({viewport,gentle,brakeOnRight:run.brakeOnRight,slide:slide.input,braking:braking.input}));
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(`${phase} mobile driving review passed`);
