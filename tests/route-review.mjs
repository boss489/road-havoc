import {selectCourse} from './race-course.mjs';
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const output=process.env.OUTPUT_DIR||'artifacts/improvements/route-variety/browser';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true}),cdp=await page.context().newCDPSession(page);
const report={routes:[],corners:[],checks:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))report.warnings.push(m.text());});
async function setup(corner=false){
  return page.evaluate(async corner=>{
    const h=window.__havoc,r=h.race,s=h.scene,t=r.track,{createBody}=await import('/src/physics.ts');
    r.paused=true;r.countdown=0;r.time=4;r.hazards=[];s.controls.clear();h.profile.settings.autoThrottle=false;h.profile.settings.shake=false;
    const bend=t.samples.reduce((a,b)=>Math.abs(a.curvature)>Math.abs(b.curvature)?a:b),p=corner?t.at(bend.s-100):t.shortcut[0];
    const b=r.player.body;Object.assign(b,createBody(b.spec,b.upgrades,p.x,p.y,p.heading));b.invincible=0;b.forwardSpeed=corner?210:300;b.vx=Math.cos(p.heading)*b.forwardSpeed;b.vy=Math.sin(p.heading)*b.forwardSpeed;
    Object.assign(r.player,{s:p.s,previousS:p.s,progress:p.s,gate:Math.floor(p.s/t.length*t.gates)+1,hint:-1,hits:0});
    const last=t.shortcut.at(-1);window.routeReview={done:false,start:{x:b.x,y:b.y,heading:b.heading},target:Math.hypot(last.x-p.x,last.y-p.y)-60,peak:0,events:[],frames:[]};
    const original=window.routeEvent??=s.onEvent;s.onEvent=e=>{if(e.type==='jump')window.routeReview.events.push(e.text);original(e);};
    s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);s.drawTrackObjects();s.onFrame(r,60);s.renderer.render(s.world,s.camera);
    return {turn:Math.sign(bend.curvature),name:document.querySelector('#section-name').textContent};
  },corner);
}
async function drive(seconds,stopAtExit=false){
  await page.evaluate(({seconds,stopAtExit})=>{
    const h=window.__havoc,r=h.race,s=h.scene,b=r.player.body,q=window.routeReview,end=r.time+seconds;let last=0;q.done=false;
    s.renderer.setAnimationLoop(time=>{s.update(time);if(r.paused)return;if(last)q.frames.push(time-last);last=time;q.peak=Math.max(q.peak,b.z);
      const travel=(b.x-q.start.x)*Math.cos(q.start.heading)+(b.y-q.start.y)*Math.sin(q.start.heading);
      if(r.time>=end||stopAtExit&&travel>=q.target){r.paused=true;q.done=true;}
    });r.paused=false;
  },{seconds,stopAtExit});
  await page.waitForFunction(()=>window.routeReview.done,null,{timeout:20000});
}
try{
  await page.goto(process.env.BASE_URL||'http://localhost:5178');await page.waitForFunction(()=>window.__havoc);
  await page.getByRole('button',{name:'CHAMPIONSHIP',exact:true}).click();
  assert.equal(await page.locator('.route-character').count(),11);
  await page.screenshot({path:`${output}/tour-desktop.webp`,type:'webp',quality:80,fullPage:true});
  for(let region=0;region<11;region++){
    await page.evaluate(()=>window.__havoc.home());await page.getByRole('button',{name:'빠른 경기',exact:true}).click();
    await selectCourse(page,region);assert(await page.locator('.track-preview .route-tip').innerText());
    await page.locator('[data-mode="time"]').click();await page.getByRole('button',{name:'출발선으로'}).click();
    await page.waitForFunction(region=>window.__havoc.race?.track.region===region,region);
    await setup();await page.waitForFunction(()=>window.__havoc.scene.views[0].body.getObjectByName('painted-car').material.map.image?.complete);
    await page.screenshot({path:`${output}/region-${region}-entry.webp`,type:'webp',quality:80});
    await page.keyboard.down('w');await drive(8,true);await page.keyboard.up('w');
    const state=await page.evaluate(async()=>{
      const h=window.__havoc,r=h.race,b=r.player.body,q=window.routeReview,{CIRCUITS}=await import('/src/circuits.ts'),t=q.frames.slice(3).sort((a,b)=>a-b);
      return {region:r.track.region,length:r.track.length,speed:b.forwardSpeed,hits:r.player.hits,z:b.z,peak:q.peak,events:q.events,frameP95:t[Math.floor(t.length*.95)],drawCalls:h.scene.renderer.info.render.calls,travel:(b.x-q.start.x)*Math.cos(q.start.heading)+(b.y-q.start.y)*Math.sin(q.start.heading),target:q.target,jumpName:CIRCUITS[r.track.region].sections[3]};
    });
    report.routes.push(state);console.log(JSON.stringify(state));
    assert(state.travel>=state.target&&state.speed>120,'Native throttle must clear the route');
    assert(state.events.includes(state.jumpName)&&state.events.includes('CLEAN LANDING')&&state.z===0,'Jump and landing must remain usable');
    assert.equal(state.hits,0,'Shortcut must not snag a rail');
    await page.screenshot({path:`${output}/region-${region}-exit.webp`,type:'webp',quality:80});
    if([1,4,9].includes(region)){
      await page.setViewportSize({width:region===4?800:390,height:region===4?1280:844});const {turn}=await setup(true);
      const x=turn<0?8:(region===4?800:390)-8,y=380;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
      await page.keyboard.down('w');await drive(.45);await page.keyboard.up('w');
      const corner=await page.evaluate(()=>({region:window.__havoc.race.track.region,input:window.__havoc.race.player.input.steer,yaw:window.__havoc.race.player.body.angularVelocity}));
      assert.equal(corner.input,turn);assert(corner.yaw*turn>.2);report.corners.push(corner);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await drive(.5);
      assert(Math.abs(await page.evaluate(()=>window.__havoc.race.player.body.steeringAngle))<.01);
      await page.screenshot({path:`${output}/region-${region}-touch-corner.webp`,type:'webp',quality:80});await page.setViewportSize({width:1280,height:800});
    }
  }
  await page.evaluate(()=>window.__havoc.race.paused=false);await page.keyboard.press('Escape');await page.locator('[data-action="restart"]').click();
  await page.waitForFunction(region=>window.__havoc.race.track.region===region&&window.__havoc.race.time===0&&window.__havoc.race.countdown>0,report.routes.at(-1).region);
  await page.evaluate(()=>{window.__havoc.race.paused=true;window.__havoc.home();});
  for(const viewport of [{width:390,height:844},{width:800,height:1280}]){
    await page.setViewportSize(viewport);await page.getByRole('button',{name:'CHAMPIONSHIP',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
    await page.screenshot({path:`${output}/tour-${viewport.width}.webp`,type:'webp',quality:80,fullPage:true});
    await page.locator('[data-slide="9"]').click();
    await page.locator('[data-action="free-region"][data-region="9"]').click();assert(await page.locator('.track-preview').innerText().then(t=>t.includes('최상급')));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);await page.locator('[data-action="close-modal"]').click();await page.evaluate(()=>window.__havoc.home());
  }
  const ghosts=await page.evaluate(async()=>{
    const {loadGhost,saveGhost,loadProfile}=await import('/src/storage.ts');await loadProfile();
    const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('road-havoc',1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
    const old={region:5,time:90,car:'viper',frames:[[0,1,2,3]]};
    await new Promise(resolve=>{const tx=db.transaction('save','readwrite');tx.objectStore('save').put(old,'ghost-5');tx.oncomplete=resolve;});
    const before=await loadGhost(5);await saveGhost({...old,time:110,frames:[[0,4,5,6]]});const current=await loadGhost(5);
    const preserved=await new Promise(resolve=>{const q=db.transaction('save').objectStore('save').get('ghost-5');q.onsuccess=()=>resolve(q.result);});db.close();return {before,current,preserved};
  });
  assert.equal(ghosts.before,undefined);assert.equal(ghosts.current.time,110);assert.equal(ghosts.preserved.time,90);
  report.checks.push('11 Quick Race carousel selections, shortcut approaches, real jump/landing/exit runs with no wall hits','Native phone/tablet edge steering, centering, pause/restart, responsive route descriptions','Old-layout ghost remains stored; current layout uses its own recording');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
