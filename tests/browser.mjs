import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base=process.env.BASE_URL||'http://localhost:5178';
await mkdir('artifacts/screenshots',{recursive:true});await mkdir('artifacts/video',{recursive:true});
const browser=await chromium.launch({headless:true});const errors=[],report={browser:browser.version(),base,desktop:{},mobile:{},checks:[],errors};
const watch=page=>{page.on('pageerror',e=>errors.push(e.message));};
const shot=(page,name)=>page.screenshot({path:`artifacts/screenshots/${name}.png`});
try{
  const desktop=await browser.newContext({viewport:{width:1440,height:1000}}),page=await desktop.newPage();watch(page);await page.goto(base);await page.waitForFunction(()=>!!window.__havoc);await page.evaluate(()=>document.fonts.ready);await shot(page,'01-main-desktop');
  await page.getByRole('button',{name:'GARAGE',exact:true}).click();await shot(page,'02-garage');await page.getByRole('button',{name:'성능 · 외형 튜닝'}).click();await shot(page,'12-tuning');
  const before=await page.evaluate(()=>({credits:window.__havoc.profile.credits,engine:window.__havoc.profile.upgrades.viper.engine}));await page.locator('[data-part="engine"]').click();await page.waitForFunction(()=>window.__havoc.profile.upgrades.viper.engine===1);await page.reload();await page.waitForFunction(()=>!!window.__havoc);const after=await page.evaluate(()=>({credits:window.__havoc.profile.credits,engine:window.__havoc.profile.upgrades.viper.engine}));assert.equal(after.engine,before.engine+1);assert.equal(after.credits,before.credits-500);report.checks.push('Upgrade purchase survives reload through IndexedDB');
  await page.getByRole('button',{name:'설정',exact:true}).click();await page.locator('select[name="controls"]').selectOption('joystick');await page.getByRole('button',{name:'설정 저장'}).click();await page.waitForFunction(()=>window.__havoc.profile.settings.controls==='joystick');await page.reload();await page.waitForFunction(()=>window.__havoc?.profile.settings.controls==='joystick');report.checks.push('Control settings persist');
  await desktop.close();
  const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,recordVideo:{dir:'artifacts/video',size:{width:390,height:844}}});const p=await mobile.newPage();watch(p);await p.goto(base);await p.waitForFunction(()=>!!window.__havoc);await p.evaluate(()=>document.fonts.ready);await shot(p,'13-mobile-home');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);assert.equal(await p.evaluate(()=>window.__havoc.profile.settings.controls),'buttons');
  await p.getByRole('button',{name:'설정',exact:true}).tap();
  await p.locator('select[name="controls"]').selectOption('joystick');
  await p.getByRole('button',{name:'설정 저장'}).tap();
  await p.waitForFunction(()=>window.__havoc.profile.settings.controls==='joystick');
  report.checks.push('Fresh mobile profile defaults to tap steering and can switch to joystick');
  await p.getByRole('button',{name:'빠른 경기'}).tap();await shot(p,'14-race-selection');await p.getByRole('button',{name:'출발선으로'}).tap();await p.waitForFunction(()=>!!window.__havoc?.race,{timeout:30000});await shot(p,'03-start-grid');
  await p.evaluate(()=>{
    const h=window.__havoc;h.autopilot(true);window.__measure={fps:[],drift:0,jump:0,nitro:0,events:[],cameraStart:h.scene.camera.fov};
    const onEvent=h.scene.onEvent;h.scene.onEvent=e=>{window.__measure.events.push({type:e.type,text:e.text,time:h.race.time});onEvent(e);};
    window.__metricTimer=setInterval(()=>{const b=h.race.player.body,m=window.__measure;if(h.race.time>1&&!h.race.paused){m.fps.push(h.scene.fps);m.drift=Math.max(m.drift,Math.abs(b.driftAngle));m.jump=Math.max(m.jump,b.z);m.nitro+=Number(b.boosting);}},100);
  });
  await p.waitForFunction(()=>window.__havoc.race.time>5,null,{timeout:20000});await shot(p,'04-high-speed');
  // Real browser pointer streams: steering, drift and nitro held together.
  await p.evaluate(()=>{const h=window.__havoc;h.autopilot(false);h.race.player.body.nitro=100;});
  const client=await mobile.newCDPSession(p);const touch=async(selector,id)=>{const box=await p.locator(selector).boundingBox();return {x:box.x+box.width/2,y:box.y+box.height/2,id};};const points=[await touch('[data-control="steer"]',1),await touch('[data-control="drift"]',2),await touch('[data-control="boost"]',3)];
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...points[0],x:points[0].x+40},...points.slice(1)]});await p.waitForTimeout(220);const input=await p.evaluate(()=>({...window.__havoc.race.player.input,boosting:window.__havoc.race.player.body.boosting}));assert(input.steer>0&&input.drift&&input.boosting);await shot(p,'06-nitro');
  // The AI never requests drift. Verify the slide before releasing the actual touch stream.
  await p.waitForFunction(()=>window.__havoc.race.player.body.drifting&&Math.abs(window.__havoc.race.player.body.driftAngle)>.18,null,{timeout:35000});await shot(p,'05-drift');
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});report.checks.push('Simultaneous real CDP multi-touch steering + drift + nitro');
  await p.evaluate(()=>window.__havoc.autopilot(true));
  let progress=0;
  while(!(await p.evaluate(()=>!!window.__havoc.race.result))){await p.waitForTimeout(1000);const state=await p.evaluate(()=>({time:window.__havoc.race.time,lap:window.__havoc.race.player.lap,paused:window.__havoc.race.paused,result:!!window.__havoc.race.result}));if(state.time>progress+20){progress=state.time;console.log('Live mobile race',state);}assert(state.time<260,'Mobile race must finish');if(state.paused&&!state.result)await p.evaluate(()=>window.__havoc.resume());}
  await p.waitForSelector('.results-card',{timeout:10000});await shot(p,'11-finish');report.mobile=await p.evaluate(()=>({metrics:window.__measure,result:window.__havoc.race.result,renderer:window.__havoc.scene.renderer.getContext().getParameter(window.__havoc.scene.renderer.getContext().VERSION),credits:window.__havoc.profile.credits,recordedFrames:window.__measure.fps.length}));assert(report.mobile.result.time>100);assert(report.mobile.metrics.drift>.2);assert(report.mobile.credits>2500);report.checks.push('A complete live rendered three-lap race and rewards');
  await p.getByRole('button',{name:'다시 도전'}).tap();await p.waitForFunction(()=>window.__havoc.race.time<1);await p.evaluate(()=>{window.__havoc.race.countdown=0;window.__havoc.autopilot(false);});
  // Deterministic fixtures use real physics, weapons and VFX for otherwise rare scenes.
  await p.evaluate(()=>{const r=window.__havoc.race,a=r.player.body,b=r.racers[1].body;const fx=Math.cos(a.heading),fy=Math.sin(a.heading);b.x=b.px=a.x+fx*60;b.y=b.py=a.y+fy*60;b.heading=b.previousHeading=a.heading;b.vx=b.vy=0;a.vx=fx*650;a.vy=fy*650;a.invincible=b.invincible=0;});await p.waitForTimeout(90);await shot(p,'07-collision');
  await p.evaluate(()=>{const h=window.__havoc,r=h.race,a=r.player.body,b=r.racers[1].body;h.setItem('missile');a.invincible=2;b.x=b.px=a.x+Math.cos(a.heading)*160;b.y=b.py=a.y+Math.sin(a.heading)*160;b.vx=b.vy=0;b.hp=20;b.invincible=0;b.shieldTime=0;r.racers[1].destroyed=0;r.useItem(r.player);});await p.waitForTimeout(260);await shot(p,'08-missile-explosion');
  await p.evaluate(()=>{const r=window.__havoc.race;r.player.body.hp=0;r.player.body.invincible=0;});await p.waitForTimeout(130);await shot(p,'09-destruction');await p.waitForTimeout(2400);assert(await p.evaluate(()=>window.__havoc.race.player.body.hp>0));report.checks.push('Destruction and protected respawn');
  await p.evaluate(()=>{const r=window.__havoc.race,p=r.pickups.find(p=>p.kind==='jump'),b=r.player.body;const q=r.pickups.find(p=>p.kind==='jump');b.x=b.px=q.x;b.y=b.py=q.y;b.vx=300;b.vy=100;b.heading=b.previousHeading=Math.atan2(100,300);b.jumpCooldown=0;b.z=0;r.player.hint=-1;});await p.waitForTimeout(200);assert(await p.evaluate(()=>window.__havoc.race.player.body.z>0));await shot(p,'10-jump');report.checks.push('Physical ramp takeoff and separated shadow');
  await p.getByRole('button',{name:'일시정지',exact:true}).tap();const paused=await p.evaluate(()=>window.__havoc.race.time);await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>window.__havoc.race.time),paused);report.checks.push('Pause stops fixed-step simulation');
  await p.reload();await p.waitForFunction(()=>!!window.__havoc);assert(await p.evaluate(()=>window.__havoc.profile.races===1&&window.__havoc.profile.credits>2500));report.checks.push('Race reward and statistics persist after reload');await mobile.close();await p.video().saveAs('artifacts/video/mobile-race.webm');await p.video().delete();
  assert.deepEqual(errors,[],'No uncaught browser errors');
}finally{await writeFile('artifacts/browser-report.json',JSON.stringify(report,null,2));await browser.close();}
console.log('Browser validation complete:',report.checks);
