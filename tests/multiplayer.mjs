import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const region=Number(process.env.REGION||0);
const directory=process.env.OUTPUT_DIR||'artifacts/multiplayer';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const report={browser:browser.version(),transport:'Public PeerJS signaling + real WebRTC data channels, four isolated Chrome contexts',errors:[],checks:[]};const pages=[];
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:30000});
try{
  for(let i=0;i<5;i++){
    const mobile=i===1,context=await browser.newContext({viewport:mobile?{width:390,height:844}:i===0?{width:1280,height:800}:{width:640,height:480},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));pages.push(page);
    await page.goto(process.env.BASE_URL||'http://127.0.0.1:5178');await wait(page,()=>window.__havoc);
    await page.evaluate(()=>{const h=window.__havoc;h.profile.settings.quality='low';h.profile.settings.autoThrottle=false;h.profile.settings.controls='buttons';});
    await page.getByRole('button',{name:'친구와 온라인 · 2–4인'}).click();await page.locator('#online-car').selectOption(['viper','volt','bulldog','raptor','drift'][i]);
  }
  const [host,guest,third,fourth,extra]=pages;
  await host.getByRole('button',{name:'새 방 만들기'}).click();await wait(host,()=>window.__havoc.room?.status==='lobby');const code=await host.evaluate(()=>window.__havoc.room.code);
  for(const p of pages.slice(1,4)){await p.locator('#online-code').fill(code);await p.getByRole('button',{name:'방 참가하기'}).click();await wait(p,()=>window.__havoc.room?.status==='lobby');await p.getByRole('button',{name:'준비 완료',exact:true}).click();}
  await wait(host,()=>window.__havoc.room.members.length===4&&window.__havoc.room.members.every(m=>m.ready));
  if(region){await host.locator('#online-region').selectOption(String(region));for(const p of pages.slice(1,4)){await wait(p,region=>window.__havoc.room.region===region,region);await p.getByRole('button',{name:'준비 완료',exact:true}).click();}await wait(host,()=>window.__havoc.room.members.every(m=>m.ready));report.checks.push('Host course selection resets ready state and synchronizes the selected region');}
  await host.screenshot({path:`${directory}/lobby-desktop.png`});await guest.screenshot({path:`${directory}/lobby-mobile.png`});
  assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await extra.locator('#online-code').fill(code);await extra.getByRole('button',{name:'방 참가하기'}).click();await extra.getByText('방이 가득 찼습니다.',{exact:true}).waitFor({timeout:20000});report.checks.push('Four drivers join and ready; fifth driver rejected; mobile lobby fits');
  await host.getByRole('button',{name:'경기 시작'}).click();for(const p of pages.slice(0,4))await wait(p,()=>window.__havoc.room?.status==='racing'&&window.__havoc.race.countdown<=0);
  const ids=await Promise.all(pages.slice(0,4).map(p=>p.evaluate(()=>window.__havoc.race.localId)));assert.deepEqual(ids,[0,1,2,3]);for(const p of pages.slice(0,4))assert.equal(await p.evaluate(()=>window.__havoc.race.track.region),region);
  const cdp=await guest.context().newCDPSession(guest),box=await guest.locator('[data-control="throttle"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
  await wait(host,()=>window.__havoc.race.racers[1].body.forwardSpeed>120);await wait(guest,()=>window.__havoc.race.player.body.forwardSpeed>120);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.equal(await host.evaluate(()=>window.__havoc.race.player.input.throttle),0);await wait(host,()=>window.__havoc.race.racers[1].input.throttle===0);
  await host.keyboard.down('w');await wait(host,()=>window.__havoc.race.player.input.throttle===1);await wait(guest,()=>window.__havoc.race.racers[0].body.forwardSpeed>100);await host.keyboard.up('w');
  report.checks.push('Native mobile gas moves only DRIVER 2 on host; native host keyboard moves DRIVER 1 on guests');
  await host.evaluate(async()=>{const track=window.__havoc.race.track,{createBody}=await import('/src/physics.ts'),r=window.__havoc.race.racers[1],p=track.at(track.length*.035);Object.assign(r.body,createBody(r.body.spec,r.body.upgrades,p.x,p.y,p.heading));r.hint=-1;});
  const brake=await guest.locator('[data-control="drift"]').boundingBox(),reverseTouch={id:1,x:brake.x+brake.width/2,y:brake.y+brake.height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[reverseTouch]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[reverseTouch]});
  await wait(host,()=>window.__havoc.race.racers[1].body.forwardSpeed< -40);await wait(guest,()=>window.__havoc.race.player.body.forwardSpeed< -40);
  assert.equal(await guest.locator('#drive-direction').textContent(),'R · KM/H');
  const right=await guest.locator('[data-control="right"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[reverseTouch,{id:2,x:right.x+right.width/2,y:right.y+right.height/2}]});
  await wait(host,()=>window.__havoc.race.racers[1].body.angularVelocity< -.3);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await wait(host,()=>window.__havoc.race.racers[1].body.reverseTime===0);await wait(guest,()=>window.__havoc.race.player.body.reverseTime===0);
  report.checks.push('Native guest drift double-tap and hold reverses on host and guest; R indicator, reverse steering and cancellation synchronize');
  for(const p of [host,guest])await p.evaluate(()=>{const s=window.__havoc.scene,original=s.onEvent;window.onlineImpacts=[];s.onEvent=e=>{if(e.type==='collision'&&[e.racer,e.other].includes(0)&&[e.racer,e.other].includes(1))window.onlineImpacts.push({other:e.other,racer:e.racer,shake:s.shake});original(e);};});
  await host.evaluate(async()=>{const race=window.__havoc.race,track=race.track,p=track.at(track.length*.035);for(const r of race.racers.slice(0,2)){const b=r.body,d=r.id===0?0:90,speed=r.id===0?600:0;b.x=b.px=p.x+Math.cos(p.heading)*d;b.y=b.py=p.y+Math.sin(p.heading)*d;b.heading=b.previousHeading=p.heading;b.vx=Math.cos(p.heading)*speed;b.vy=Math.sin(p.heading)*speed;b.forwardSpeed=speed;b.z=b.vz=b.angularVelocity=b.steeringAngle=b.wallCooldown=b.invincible=0;b.hp=b.maxHp;r.hint=-1;}});
  await host.keyboard.down('w');for(const p of [host,guest]){await wait(p,()=>window.onlineImpacts.length>0);assert((await p.evaluate(()=>window.onlineImpacts[0].shake))>0,'Both peers receive their collision response');}await host.keyboard.up('w');
  report.checks.push('One real car contact delivers both participant IDs and impact feedback to host and guest');
  await host.evaluate(()=>{const r=window.__havoc.race.racers[1];r.body.hp=25;r.item='repair';r.itemCooldown=0;});await wait(guest,()=>window.__havoc.race.player.item==='repair');await guest.keyboard.press('e');
  await wait(host,()=>window.__havoc.race.racers[1].item===null&&window.__havoc.race.racers[1].body.hp>=80);await wait(guest,()=>window.__havoc.race.player.item===null&&window.__havoc.race.player.body.hp>=80);report.checks.push('Guest native E consumes host-owned repair and synchronizes HP and effect');
  await guest.keyboard.press('r');await wait(host,()=>window.__havoc.race.racers[1].respawns===1);await wait(guest,()=>window.__havoc.race.player.respawns===1);
  await host.evaluate(()=>window.__havoc.room.hold(true));await wait(guest,()=>window.__havoc.race.paused);const paused=await host.evaluate(()=>window.__havoc.race.time);await host.waitForTimeout(200);assert.equal(await host.evaluate(()=>window.__havoc.race.time),paused);await host.evaluate(()=>window.__havoc.room.hold(false));await wait(guest,()=>!window.__havoc.race.paused&&window.__havoc.race.time>0);report.checks.push('Reset is authoritative; host background hold and resume propagate');
  await guest.screenshot({path:`${directory}/race-mobile.png`});
  // Place each human before the final checkpoint; cross it through real networked gas input.
  await host.evaluate(async()=>{const race=window.__havoc.race,track=race.track;race.time=100;for(const r of race.racers.slice(0,4)){const s=track.length-45-r.id*85,p=track.at(s),b=r.body,lane=r.id%2?-50:50;b.x=b.px=p.x-Math.sin(p.heading)*lane;b.y=b.py=p.y+Math.cos(p.heading)*lane;b.heading=b.previousHeading=p.heading;b.vx=Math.cos(p.heading)*180;b.vy=Math.sin(p.heading)*180;b.hp=b.maxHp;b.z=b.vz=b.angularVelocity=b.steeringAngle=0;r.destroyed=0;r.s=r.previousS=s;r.progress=track.length*2+s;r.gate=48;r.lap=3;r.laps=[38,38];r.lastLap=80;r.hint=-1;}});
  for(const p of pages.slice(0,4))await p.keyboard.down('w');for(const p of pages.slice(0,4))await p.getByRole('heading',{name:'RACE COMPLETE.'}).waitFor({timeout:30000});
  const orders=await Promise.all(pages.slice(0,4).map(p=>p.evaluate(()=>window.__havoc.race.standings.map(r=>r.id))));for(const order of orders)assert.deepEqual(order,orders[0]);
  for(const p of pages.slice(0,4)){await p.keyboard.up('w');assert.equal(await p.evaluate(()=>window.__havoc.profile.credits),2500);}
  await guest.screenshot({path:`${directory}/results-mobile.png`});report.checks.push('Four real checkpoint crossings finish; all clients agree on final order; saved credits unchanged');
  await host.getByRole('button',{name:'같은 방에서 재경기'}).click();for(const p of pages.slice(1,4)){await p.getByRole('button',{name:'준비 완료',exact:true}).click();}
  await host.getByRole('button',{name:'경기 시작'}).click();for(const p of pages.slice(0,4))await wait(p,()=>window.__havoc.room?.match===2&&window.__havoc.room?.status==='racing');
  await fourth.close();await wait(host,()=>!window.__havoc.race.humanIds.has(3));await wait(guest,()=>!window.__havoc.race.humanIds.has(3));await wait(host,()=>window.__havoc.race.racers[3].input.throttle>0);
  report.checks.push('Rematch rebuilds the grid; departing guest becomes AI for every peer');
  report.pingMs=await guest.evaluate(()=>window.__havoc.room.ping);await host.close();await guest.getByText('호스트가 방을 나갔습니다. 새 방에서 다시 만나요.',{exact:true}).waitFor({timeout:10000});report.checks.push('Host departure closes guests cleanly');
  assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}catch(error){console.error(error);for(const p of pages){if(!p.isClosed())console.error(await p.evaluate(()=>({page:document.body.innerText.slice(-200),race:window.__havoc?.race&&{time:window.__havoc.race.time,over:window.__havoc.race.matchOver,paused:window.__havoc.race.paused,cars:window.__havoc.race.racers.slice(0,4).map(r=>({id:r.id,gate:r.gate,s:r.s,progress:r.progress,finished:r.finished,speed:r.body.forwardSpeed}))}})).catch(()=>null));}throw error;}finally{await writeFile(`${directory}/report.json`,JSON.stringify(report,null,2));for(const p of pages)if(!p.isClosed())await p.evaluate(()=>window.__havoc?.room?.close()).catch(()=>{});await browser.close();}
